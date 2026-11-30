import React, { useEffect, useState, useCallback } from 'react';
import QRCode from 'react-qr-code';
import {
  Wifi,
  Smartphone,
  RefreshCw,
  ShieldCheck,
  Copy,
  Check,
  LogOut,
  Radio,
  QrCode,
  ShieldOff,
  Trash2,
  KeyRound,
  ZoomIn,
  X,
} from 'lucide-react';
import { showToast } from '../common/ToastNotification';

interface LanIpInfo {
  address: string;
  interface: string;
  isHotspot: boolean;
}

interface LanSessionInfo {
  userNom: string;
  userRole: string;
  ip: string;
  deviceId?: string;
  deviceName: string;
  lastSeen: string;
}

interface PairedDeviceInfo {
  deviceId: string;
  deviceName: string;
  platform: string;
  pairedAt: string;
  lastSeen: string;
  lastIp: string;
  lastUser: string;
  status: 'ACTIVE' | 'REVOKED';
}

interface PairingInfo {
  token: string;
  code: string;
  expiresAt: string;
  qrPayload: string;
}

interface LanServerInfo {
  running: boolean;
  port: number;
  domain?: string;
  domainUrl?: string;
  mdnsActive?: boolean;
  primaryUrl: string;
  ips: LanIpInfo[];
  activeSessionsCount: number;
  activeSessions: LanSessionInfo[];
  pairedDevices?: PairedDeviceInfo[];
  pairing?: PairingInfo | null;
  startedAt: string | null;
  lastError: string | null;
}

interface LanElectronApi {
  getLanInfo?: () => Promise<LanServerInfo>;
  disconnectLanAll?: () => Promise<{ ok: boolean }>;
  createLanPairing?: () => Promise<PairingInfo | null>;
  revokeLanDevice?: (deviceId: string) => Promise<{ ok: boolean }>;
  deleteLanDevice?: (deviceId: string) => Promise<{ ok: boolean }>;
  onLanDataChanged?: (cb: (ev: { entity?: string; action?: string }) => void) => () => void;
}

export const LanMobilePanel: React.FC = () => {
  const [info, setInfo] = useState<LanServerInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);
  const [qrZoomOpen, setQrZoomOpen] = useState(false);

  const getApi = (): LanElectronApi | undefined =>
    (window as unknown as { electronAPI?: LanElectronApi }).electronAPI;

  const loadInfo = useCallback(async () => {
    setLoading(true);
    try {
      const api = getApi();
      if (api?.getLanInfo) {
        const res = await api.getLanInfo();
        setInfo(res);
      } else {
        setInfo(null);
      }
    } catch {
      setInfo(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadInfo();
    const timer = setInterval(loadInfo, 15000);
    const api = getApi();
    const unsub = api?.onLanDataChanged?.((ev) => {
      if (ev?.entity === 'lan') {
        loadInfo();
      }
    });
    return () => {
      clearInterval(timer);
      if (typeof unsub === 'function') unsub();
    };
  }, [loadInfo]);

  const handleCopy = async (text: string, label = 'Copié dans le presse-papiers.') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      showToast('Copié', label, 'success');
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  };

  const handleRotatePairing = async () => {
    try {
      const api = getApi();
      if (api?.createLanPairing) {
        await api.createLanPairing();
        showToast('Nouveau QR généré', 'Valable 5 minutes pour autoriser un nouvel appareil.', 'success');
        loadInfo();
      }
    } catch {}
  };

  const handleRevokeDevice = async (deviceId: string, deviceName: string) => {
    try {
      const api = getApi();
      if (api?.revokeLanDevice) {
        await api.revokeLanDevice(deviceId);
        showToast('Appareil révoqué', `${deviceName} ne peut plus se connecter au serveur.`, 'info');
        loadInfo();
      }
    } catch {}
  };

  const handleDeleteDevice = async (deviceId: string) => {
    try {
      const api = getApi();
      if (api?.deleteLanDevice) {
        await api.deleteLanDevice(deviceId);
        loadInfo();
      }
    } catch {}
  };

  const handleDisconnectAll = async () => {
    try {
      const api = getApi();
      if (api?.disconnectLanAll) {
        await api.disconnectLanAll();
        showToast('Sessions fermées', 'Tous les appareils mobiles ont été déconnectés.', 'info');
        loadInfo();
      }
    } catch {}
  };

  const pairedDevices = info?.pairedDevices || [];
  const activeDevicesCount = pairedDevices.filter((d) => d.status === 'ACTIVE').length;

  return (
    <div
      className="p-4 rounded-none border space-y-4"
      style={{
        background: 'rgba(var(--brand-600-rgb, 79, 70, 229), 0.04)',
        borderColor: 'var(--border)',
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="p-2 bg-indigo-500/15 text-indigo-500">
            <Smartphone className="w-5 h-5" />
          </div>
          <div>
            <h4 className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-white flex items-center gap-2">
              <span>Ecolisa Mobile (APK & Réseau Local)</span>
              {info?.running && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                  <Radio className="w-3 h-3" /> En écoute auto
                </span>
              )}
            </h4>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              Synchronisation automatique des réseaux Wi-Fi / Hotspot. Seuls les appareils autorisés par QR code peuvent se connecter.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={loadInfo}
          className="px-3 py-1.5 text-xs font-bold border bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5 cursor-pointer"
          style={{ borderColor: 'var(--border)' }}
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Actualiser</span>
        </button>
      </div>

      {!info ? (
        <div className="p-3 border text-xs text-slate-500 dark:text-slate-400" style={{ borderColor: 'var(--border)' }}>
          Le serveur réseau local démarre automatiquement dans l'application Desktop Electron (port 47821).
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-[200px_1fr] gap-4 items-start">
            {/* QR Code d'appairage sécurisé (obligatoire pour chaque nouvel appareil) */}
            <div className="flex flex-col items-center p-3.5 bg-white border space-y-2" style={{ borderColor: 'var(--border)' }}>
              <div className="flex items-center justify-between w-full">
                <span className="flex items-center gap-1 text-[10px] font-black uppercase tracking-wider text-indigo-600">
                  <QrCode className="w-3.5 h-3.5" />
                  <span>QR d'autorisation</span>
                </span>
                <button
                  type="button"
                  onClick={() => setQrZoomOpen(true)}
                  className="px-1.5 py-0.5 text-[10px] font-bold bg-indigo-50 hover:bg-indigo-100 text-indigo-600 flex items-center gap-1 cursor-pointer"
                  title="Agrandir le QR code pour faciliter le scan"
                >
                  <ZoomIn className="w-3 h-3" />
                  <span>Zoom</span>
                </button>
              </div>
              <button
                type="button"
                onClick={() => setQrZoomOpen(true)}
                className="p-2.5 bg-white border border-slate-100 hover:border-indigo-300 transition cursor-pointer"
                title="Cliquer pour agrandir le QR code"
              >
                <QRCode value={info.pairing?.qrPayload || info.primaryUrl} size={160} level="M" />
              </button>
              {info.pairing?.code ? (
                <button
                  type="button"
                  onClick={() => handleCopy(info.pairing!.code, 'Code d’appairage à 6 chiffres copié.')}
                  className="w-full py-2 px-2.5 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 flex flex-col items-center justify-center gap-0.5 cursor-pointer"
                  title="Cliquer pour copier le code d'appairage (valable 5 min)"
                >
                  <span className="text-[9px] font-bold uppercase tracking-wider text-indigo-500 flex items-center gap-1">
                    <KeyRound className="w-3 h-3" /> Code 6 chiffres
                  </span>
                  <span className="font-mono text-lg font-black tracking-[0.18em]">
                    {info.pairing.code}
                  </span>
                </button>
              ) : (
                <p className="text-[10px] text-amber-600 text-center font-semibold">
                  Redémarrez Ecolisa Desktop pour activer le code à 6 chiffres.
                </p>
              )}
              <button
                type="button"
                onClick={handleRotatePairing}
                className="w-full py-1.5 text-[10px] font-bold bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer"
              >
                Générer un nouveau QR
              </button>
            </div>

            {/* État réseau auto-actualisé & sécurité */}
            <div className="space-y-3">
              <div className="p-3 border bg-white dark:bg-slate-900 flex flex-wrap items-center justify-between gap-2" style={{ borderColor: 'var(--border)' }}>
                <div>
                  <p className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                    Interface réseau active (mise à jour automatique)
                  </p>
                  <p className="font-mono text-xs font-bold text-slate-700 dark:text-slate-300 mt-0.5">
                    {info.primaryUrl}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy(info.primaryUrl, 'Adresse locale copiée.')}
                  className="px-2.5 py-1 text-[11px] font-bold border hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1 cursor-pointer"
                  style={{ borderColor: 'var(--border)' }}
                >
                  {copied ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                  <span>Copier IP</span>
                </button>
              </div>

              {info.ips.length > 1 && (
                <div className="flex flex-wrap gap-1.5">
                  {info.ips.map((ip) => (
                    <span
                      key={ip.address}
                      className="px-2 py-1 text-[11px] font-mono border bg-white dark:bg-slate-900 flex items-center gap-1.5"
                      style={{ borderColor: 'var(--border)' }}
                    >
                      <Wifi className="w-3 h-3 text-indigo-500" />
                      <span>{ip.address}:{info.port}</span>
                      {ip.isHotspot && (
                        <span className="text-[9px] font-bold px-1 bg-amber-500/15 text-amber-600">Hotspot</span>
                      )}
                    </span>
                  ))}
                </div>
              )}

              <div className="p-2.5 border bg-emerald-500/5 text-[11px] text-slate-600 dark:text-slate-300 flex items-start gap-2" style={{ borderColor: 'rgba(16,185,129,0.25)' }}>
                <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                <span>
                  Contrôle strict par appareil enrôlé (QR code à usage temporaire 5 min) · Clé cryptographique par téléphone · Mode hors-ligne avec synchronisation automatique dès retour sur le Wi-Fi de l'école.
                </span>
              </div>

              {/* Sessions actives */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                    Sessions actives en ce moment ({info.activeSessionsCount})
                  </span>
                  {info.activeSessionsCount > 0 && (
                    <button
                      type="button"
                      onClick={handleDisconnectAll}
                      className="text-[11px] font-bold text-rose-600 hover:text-rose-700 flex items-center gap-1 cursor-pointer"
                    >
                      <LogOut className="w-3 h-3" />
                      <span>Fermer toutes les sessions</span>
                    </button>
                  )}
                </div>
                {info.activeSessions.length > 0 && (
                  <div className="divide-y border bg-white dark:bg-slate-900" style={{ borderColor: 'var(--border)' }}>
                    {info.activeSessions.map((sess, idx) => (
                      <div key={`${sess.ip}-${idx}`} className="px-3 py-2 flex items-center justify-between text-xs">
                        <div>
                          <span className="font-bold text-slate-800 dark:text-slate-100">{sess.userNom}</span>
                          <span className="ml-2 text-[10px] px-1.5 py-0.5 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 font-bold">
                            {sess.userRole}
                          </span>
                        </div>
                        <span className="font-mono text-[11px] text-slate-500">
                          {sess.deviceName} · {sess.ip}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Liste des appareils reconnus / autorisés */}
          <div className="space-y-2 pt-2 border-t" style={{ borderColor: 'var(--border)' }}>
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-black uppercase tracking-wider text-slate-600 dark:text-slate-300">
                Appareils reconnus & autorisés ({activeDevicesCount} actif(s) / {pairedDevices.length})
              </span>
            </div>
            {pairedDevices.length === 0 ? (
              <p className="text-xs text-slate-400 py-2">
                Aucun appareil mobile enrôlé. Scannez le QR code ci-dessus depuis Ecolisa Mobile pour autoriser un téléphone.
              </p>
            ) : (
              <div className="divide-y border bg-white dark:bg-slate-900" style={{ borderColor: 'var(--border)' }}>
                {pairedDevices.map((dev) => (
                  <div key={dev.deviceId} className="px-3 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-800 dark:text-slate-100">{dev.deviceName}</span>
                        <span
                          className={`text-[10px] px-1.5 py-0.5 font-bold ${
                            dev.status === 'ACTIVE'
                              ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                              : 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {dev.status === 'ACTIVE' ? 'Autorisé' : 'Révoqué'}
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-500 mt-0.5">
                        {dev.lastUser ? `Dernier compte : ${dev.lastUser} · ` : ''}
                        IP : {dev.lastIp || '—'} · Enrôlé le {new Date(dev.pairedAt).toLocaleDateString('fr-FR')}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {dev.status === 'ACTIVE' && (
                        <button
                          type="button"
                          onClick={() => handleRevokeDevice(dev.deviceId, dev.deviceName)}
                          className="px-2 py-1 text-[10px] font-bold border border-amber-500/40 text-amber-600 hover:bg-amber-500/10 flex items-center gap-1 cursor-pointer"
                        >
                          <ShieldOff className="w-3 h-3" />
                          <span>Révoquer</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDeleteDevice(dev.deviceId)}
                        className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                        title="Supprimer cet appareil"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
      {/* Modale Zoom Plein Écran du QR Code d'appairage */}
      {qrZoomOpen && info && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setQrZoomOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl p-6 max-w-sm w-full shadow-2xl flex flex-col items-center space-y-4"
          >
            <div className="w-full flex items-center justify-between">
              <div>
                <h4 className="text-sm font-black text-slate-900">Scanner avec Ecolisa Mobile</h4>
                <p className="text-[11px] text-slate-500">Maintenez le téléphone à 15–25 cm de l'écran</p>
              </div>
              <button
                type="button"
                onClick={() => setQrZoomOpen(false)}
                className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 bg-white border-2 border-slate-200 rounded-xl">
              <QRCode value={info.pairing?.qrPayload || info.primaryUrl} size={280} level="M" />
            </div>
            {info.pairing?.code && (
              <div className="w-full py-2.5 px-4 rounded-xl bg-indigo-50 border border-indigo-200 text-center">
                <p className="text-[10px] font-bold uppercase tracking-wider text-indigo-500">Code à 6 chiffres</p>
                <p className="font-mono text-2xl font-black tracking-[0.22em] text-indigo-700 mt-0.5">
                  {info.pairing.code}
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
