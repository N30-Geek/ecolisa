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
  deviceName: string;
  lastSeen: string;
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
  startedAt: string | null;
  lastError: string | null;
}

export const LanMobilePanel: React.FC = () => {
  const [info, setInfo] = useState<LanServerInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  const loadInfo = useCallback(async () => {
    setLoading(true);
    try {
      const api = (window as unknown as { electronAPI?: { getLanInfo?: () => Promise<LanServerInfo> } }).electronAPI;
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
    const timer = setInterval(loadInfo, 10000);
    return () => clearInterval(timer);
  }, [loadInfo]);

  const handleCopy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      showToast('Copié', 'Adresse du serveur local copiée.', 'success');
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  };

  const handleDisconnectAll = async () => {
    try {
      const api = (window as unknown as { electronAPI?: { disconnectLanAll?: () => Promise<{ ok: boolean }> } }).electronAPI;
      if (api?.disconnectLanAll) {
        await api.disconnectLanAll();
        showToast('Sessions révoquées', 'Tous les appareils mobiles ont été déconnectés.', 'info');
        loadInfo();
      }
    } catch {}
  };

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
                  <Radio className="w-3 h-3" /> Actif
                </span>
              )}
            </h4>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              Connectez les téléphones et tablettes (Promoteur, Enseignants, Comptables) via le même Wi-Fi ou un simple point d'accès Android.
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
        <div className="grid grid-cols-1 md:grid-cols-[160px_1fr] gap-4 items-start">
          {/* QR Code de connexion instantanée */}
          <div className="flex flex-col items-center p-3 bg-white border" style={{ borderColor: 'var(--border)' }}>
            <QRCode value={info.primaryUrl} size={132} />
            <span className="text-[10px] font-bold text-slate-600 mt-2 text-center">
              Scanner depuis Ecolisa Mobile
            </span>
          </div>

          {/* Informations réseau + domaine local DNS + sécurité */}
          <div className="space-y-3">
            {info.domainUrl && (
              <div className="p-3 border bg-indigo-500/10 flex flex-wrap items-center justify-between gap-2" style={{ borderColor: 'rgba(99,102,241,0.35)' }}>
                <div>
                  <p className="text-[10px] uppercase font-bold text-indigo-600 dark:text-indigo-400 tracking-wider flex items-center gap-1.5">
                    <span>Nom de domaine local automatique (DNS / mDNS)</span>
                    {info.mdnsActive && (
                      <span className="px-1.5 py-0.5 text-[9px] bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                        Synchronisé Wi-Fi
                      </span>
                    )}
                  </p>
                  <p className="font-mono text-sm font-black text-indigo-700 dark:text-indigo-300 mt-0.5">
                    {info.domainUrl}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy(info.domainUrl!)}
                  className="px-3 py-1.5 text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white flex items-center gap-1.5 cursor-pointer"
                >
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? 'Copié' : 'Copier'}</span>
                </button>
              </div>
            )}

            <div className="p-3 border bg-white dark:bg-slate-900 flex flex-wrap items-center justify-between gap-2" style={{ borderColor: 'var(--border)' }}>
              <div>
                <p className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                  Adresse IP actuelle (Wi-Fi / Hotspot Android)
                </p>
                <p className="font-mono text-xs font-bold text-slate-700 dark:text-slate-300 mt-0.5">
                  {info.primaryUrl}
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleCopy(info.primaryUrl)}
                className="px-2.5 py-1 text-[11px] font-bold border hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1 cursor-pointer"
                style={{ borderColor: 'var(--border)' }}
              >
                <Copy className="w-3 h-3" />
                <span>IP</span>
              </button>
            </div>

            {info.ips.length > 1 && (
              <div className="flex flex-wrap gap-1.5">
                {info.ips.map((ip) => (
                  <button
                    key={ip.address}
                    type="button"
                    onClick={() => handleCopy(`http://${ip.address}:${info.port}`)}
                    className="px-2 py-1 text-[11px] font-mono border bg-white dark:bg-slate-900 hover:border-indigo-500 flex items-center gap-1.5 cursor-pointer"
                    style={{ borderColor: 'var(--border)' }}
                  >
                    <Wifi className="w-3 h-3 text-indigo-500" />
                    <span>{ip.address}:{info.port}</span>
                    {ip.isHotspot && (
                      <span className="text-[9px] font-bold px-1 bg-amber-500/15 text-amber-600">Hotspot</span>
                    )}
                  </button>
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 border bg-emerald-500/5 text-[11px] text-slate-600 dark:text-slate-300" style={{ borderColor: 'rgba(16,185,129,0.25)' }}>
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
                <span>
                  Authentification obligatoire à chaque connexion/reconnexion · Jetons éphémères HMAC-SHA256 (30 min) · Audit complet.
                </span>
              </div>
            </div>

            {/* Appareils connectés */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                  Appareils mobiles connectés ({info.activeSessionsCount})
                </span>
                {info.activeSessionsCount > 0 && (
                  <button
                    type="button"
                    onClick={handleDisconnectAll}
                    className="text-[11px] font-bold text-rose-600 hover:text-rose-700 flex items-center gap-1 cursor-pointer"
                  >
                    <LogOut className="w-3 h-3" />
                    <span>Déconnecter tous</span>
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
      )}
    </div>
  );
};
