import React, { useEffect, useState, useCallback } from 'react';
import {
  Wifi,
  Smartphone,
  Monitor,
  RefreshCw,
  ShieldCheck,
  ShieldOff,
  LogOut,
  Activity,
  Bell,
  Radio,
  ArrowLeftRight,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  Info,
} from 'lucide-react';
import { showToast } from '../common/ToastNotification';

interface LanPeerInfo {
  nodeId: string;
  hostname: string;
  ip: string;
  port: number;
  schoolName: string;
  lastSeenIso: string;
  online: boolean;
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

interface LanNotifItem {
  id: string;
  createdAt: string;
  severity: 'info' | 'success' | 'warning' | 'danger';
  category: string;
  title: string;
  message: string;
  actorNom?: string;
}

interface LanFullInfo {
  running: boolean;
  port: number;
  primaryUrl: string;
  ips: Array<{ address: string; interface: string; isHotspot: boolean }>;
  activeSessionsCount: number;
  activeSessions: LanSessionInfo[];
  pairedDevices?: PairedDeviceInfo[];
  peers?: LanPeerInfo[];
  notifications?: LanNotifItem[];
  startedAt: string | null;
}

export const NetworkSessionsPanel: React.FC<{ onOpenLanSettings?: () => void }> = ({ onOpenLanSettings }) => {
  const [info, setInfo] = useState<LanFullInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncingIp, setSyncingIp] = useState<string | null>(null);
  const [manualPeerIp, setManualPeerIp] = useState('');

  const getApi = () => (window as any)?.electronAPI;

  const loadInfo = useCallback(async () => {
    setLoading(true);
    try {
      const api = getApi();
      if (api?.getLanInfo) {
        const res = await api.getLanInfo();
        setInfo(res);
      }
    } catch {
      setInfo(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadInfo();
    const timer = setInterval(loadInfo, 12000);
    const api = getApi();
    const unsub = api?.onLanDataChanged?.((ev: { entity?: string }) => {
      if (ev?.entity === 'lan' || ev?.entity === 'notifications' || ev?.entity === 'cotes' || ev?.entity === 'epreuves' || ev?.entity === 'presences') {
        loadInfo();
      }
    });
    return () => {
      clearInterval(timer);
      if (typeof unsub === 'function') unsub();
    };
  }, [loadInfo]);

  const handleSyncPeer = async (ip: string, port = 47821) => {
    const cleanIp = ip.trim();
    if (!cleanIp) return;
    setSyncingIp(cleanIp);
    try {
      const res = await getApi()?.syncLanPeer?.({ ip: cleanIp, port });
      if (res?.ok) {
        showToast(
          'Synchronisation terminée',
          `${res.mergedCount ?? 0} élément(s) synchronisé(s) depuis ${res.peerHost || cleanIp}.`,
          'success'
        );
        loadInfo();
      } else {
        showToast('Synchronisation échouée', res?.error || 'Poste distant injoignable.', 'error');
      }
    } catch {
      showToast('Erreur', 'Impossible de contacter le poste distant.', 'error');
    } finally {
      setSyncingIp(null);
    }
  };

  const handleRevoke = async (deviceId: string, name: string) => {
    await getApi()?.revokeLanDevice?.(deviceId);
    showToast('Appareil bloqué', `${name} a été révoqué.`, 'info');
    loadInfo();
  };

  const handleDelete = async (deviceId: string) => {
    await getApi()?.deleteLanDevice?.(deviceId);
    loadInfo();
  };

  const handleDisconnectAll = async () => {
    await getApi()?.disconnectLanAll?.();
    showToast('Sessions fermées', 'Toutes les sessions mobiles ont été déconnectées.', 'info');
    loadInfo();
  };

  const peers = info?.peers || [];
  const sessions = info?.activeSessions || [];
  const devices = info?.pairedDevices || [];
  const notifications = info?.notifications || [];

  return (
    <div className="space-y-4">
      {/* En-tête de supervision réseau */}
      <div
        className="p-4 border flex flex-wrap items-center justify-between gap-3"
        style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}
      >
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 flex items-center justify-center bg-indigo-500/12 text-indigo-600">
            <Radio className="w-4.5 h-4.5" />
          </div>
          <div>
            <h3 className="text-sm font-bold flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
              <span>Supervision Réseau, Sessions & Postes Desktop</span>
              {info?.running && (
                <span className="px-2 py-0.5 text-[10px] font-bold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                  Serveur LAN actif
                </span>
              )}
            </h3>
            <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              Interface locale : <span className="font-mono font-semibold">{info?.primaryUrl || '—'}</span> · Écoute temps réel des téléphones et ordinateurs Ecolisa du même Wi-Fi.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {onOpenLanSettings && (
            <button
              type="button"
              onClick={onOpenLanSettings}
              className="px-3 py-1.5 text-xs font-semibold border hover:border-indigo-500 cursor-pointer"
              style={{ borderColor: 'var(--border)', color: 'var(--text-primary)' }}
            >
              QR d’appairage
            </button>
          )}
          <button
            type="button"
            onClick={loadInfo}
            className="px-3 py-1.5 text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Actualiser</span>
          </button>
        </div>
      </div>

      {/* KPIs Réseau */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 tabular-nums">
        <div className="p-3.5 border" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}>
          <p className="text-[10px] font-semibold uppercase" style={{ color: 'var(--text-muted)' }}>Postes Desktop LAN</p>
          <p className="text-2xl font-bold text-indigo-600 mt-1">{peers.length}</p>
          <p className="text-[10px]" style={{ color: 'var(--text-muted)' }}>Autres ordinateurs détectés</p>
        </div>
        <div className="p-3.5 border" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}>
          <p className="text-[10px] font-semibold uppercase" style={{ color: 'var(--text-muted)' }}>Sessions actives</p>
          <p className="text-2xl font-bold text-emerald-600 mt-1">{sessions.length}</p>
          <p className="text-[10px]" style={{ color: 'var(--text-muted)' }}>Connectés en ce moment</p>
        </div>
        <div className="p-3.5 border" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}>
          <p className="text-[10px] font-semibold uppercase" style={{ color: 'var(--text-muted)' }}>Appareils autorisés</p>
          <p className="text-2xl font-bold mt-1" style={{ color: 'var(--text-primary)' }}>
            {devices.filter((d) => d.status === 'ACTIVE').length}
          </p>
          <p className="text-[10px]" style={{ color: 'var(--text-muted)' }}>{devices.length} enregistré(s) au total</p>
        </div>
        <div className="p-3.5 border" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}>
          <p className="text-[10px] font-semibold uppercase" style={{ color: 'var(--text-muted)' }}>Alertes temps réel</p>
          <p className="text-2xl font-bold text-amber-600 mt-1">{notifications.length}</p>
          <p className="text-[10px]" style={{ color: 'var(--text-muted)' }}>Événements réseau récents</p>
        </div>
      </div>

      {/* Grille 2 colonnes : Postes Desktop LAN + Sessions Mobiles */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* 1. Autres ordinateurs Ecolisa Desktop sur le réseau */}
        <div className="p-4 border space-y-3" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Monitor className="w-4 h-4 text-indigo-600" />
              <h4 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-primary)' }}>
                Autres postes Desktop Ecolisa ({peers.length})
              </h4>
            </div>
            <span className="text-[10px] px-2 py-0.5 bg-indigo-500/10 text-indigo-600 font-semibold">
              Découverte auto
            </span>
          </div>

          {peers.length === 0 ? (
            <div className="p-4 border text-center text-xs" style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)', color: 'var(--text-muted)' }}>
              Aucun autre PC Ecolisa Desktop détecté pour le moment sur ce Wi-Fi. Lancez Ecolisa sur un second ordinateur du même réseau pour échanger automatiquement les données.
            </div>
          ) : (
            <div className="divide-y border" style={{ borderColor: 'var(--border)' }}>
              {peers.map((p) => (
                <div key={p.nodeId} className="p-3 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <p className="font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                      {p.hostname} <span className="text-[10px] font-normal text-emerald-600">· En ligne</span>
                    </p>
                    <p className="text-[10px] font-mono" style={{ color: 'var(--text-muted)' }}>
                      {p.ip}:{p.port} · {p.schoolName}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={syncingIp === p.ip}
                    onClick={() => handleSyncPeer(p.ip, p.port)}
                    className="px-2.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-semibold flex items-center gap-1.5 shrink-0 disabled:opacity-50 cursor-pointer"
                  >
                    <ArrowLeftRight className={`w-3.5 h-3.5 ${syncingIp === p.ip ? 'animate-spin' : ''}`} />
                    <span>{syncingIp === p.ip ? 'Synchro...' : 'Synchroniser'}</span>
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Synchronisation directe par IP d'un autre poste Desktop */}
          <div className="flex gap-2 pt-1">
            <input
              type="text"
              value={manualPeerIp}
              onChange={(e) => setManualPeerIp(e.target.value)}
              placeholder="IP d’un autre poste Desktop (ex: 192.168.1.25)"
              className="flex-1 px-2.5 py-1.5 border text-xs font-mono"
              style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
            />
            <button
              type="button"
              disabled={!manualPeerIp.trim() || syncingIp !== null}
              onClick={() => handleSyncPeer(manualPeerIp)}
              className="px-3 py-1.5 border text-xs font-semibold hover:border-indigo-500 disabled:opacity-40 cursor-pointer"
              style={{ borderColor: 'var(--border)', color: 'var(--text-primary)' }}
            >
              Relier PC
            </button>
          </div>
        </div>

        {/* 2. Sessions actives & appareils autorisés */}
        <div className="p-4 border space-y-3" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Smartphone className="w-4 h-4 text-emerald-600" />
              <h4 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-primary)' }}>
                Sessions mobiles actives ({sessions.length})
              </h4>
            </div>
            {sessions.length > 0 && (
              <button
                type="button"
                onClick={handleDisconnectAll}
                className="text-[11px] font-semibold text-rose-600 hover:text-rose-700 flex items-center gap-1 cursor-pointer"
              >
                <LogOut className="w-3 h-3" />
                <span>Tout déconnecter</span>
              </button>
            )}
          </div>

          {sessions.length === 0 ? (
            <div className="p-3 border text-center text-xs" style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)', color: 'var(--text-muted)' }}>
              Aucune session mobile active en ce moment.
            </div>
          ) : (
            <div className="divide-y border" style={{ borderColor: 'var(--border)' }}>
              {sessions.map((s, i) => (
                <div key={`${s.ip}-${i}`} className="p-2.5 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <p className="font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                      {s.userNom}{' '}
                      <span className="text-[10px] font-semibold px-1.5 py-0.5 bg-indigo-500/10 text-indigo-600">
                        {s.userRole.replace(/_/g, ' ')}
                      </span>
                    </p>
                    <p className="text-[10px] font-mono" style={{ color: 'var(--text-muted)' }}>
                      {s.deviceName} · {s.ip}
                    </p>
                  </div>
                  <span className="text-[10px] text-emerald-600 font-semibold shrink-0">Actif</span>
                </div>
              ))}
            </div>
          )}

          {/* Appareils enrôlés */}
          <div className="pt-2 border-t space-y-2" style={{ borderColor: 'var(--border)' }}>
            <p className="text-[11px] font-bold flex items-center gap-1.5" style={{ color: 'var(--text-secondary)' }}>
              <ShieldCheck className="w-3.5 h-3.5 text-indigo-600" />
              <span>Appareils reconnus ({devices.length})</span>
            </p>
            {devices.length === 0 ? (
              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Aucun téléphone enrôlé via QR code.
              </p>
            ) : (
              <div className="divide-y border max-h-48 overflow-y-auto" style={{ borderColor: 'var(--border)' }}>
                {devices.map((dev) => (
                  <div key={dev.deviceId} className="px-2.5 py-2 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <p className="font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                        {dev.deviceName}{' '}
                        <span className={`text-[9px] px-1 py-0.5 font-bold ${dev.status === 'ACTIVE' ? 'bg-emerald-500/15 text-emerald-600' : 'bg-rose-500/15 text-rose-600'}`}>
                          {dev.status === 'ACTIVE' ? 'Autorisé' : 'Révoqué'}
                        </span>
                      </p>
                      <p className="text-[10px] truncate" style={{ color: 'var(--text-muted)' }}>
                        {dev.lastUser || 'Non connecté'} · {dev.lastIp || '—'}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {dev.status === 'ACTIVE' && (
                        <button
                          type="button"
                          onClick={() => handleRevoke(dev.deviceId, dev.deviceName)}
                          className="px-1.5 py-1 text-[10px] font-semibold border border-amber-500/40 text-amber-600 hover:bg-amber-500/10 flex items-center gap-1 cursor-pointer"
                        >
                          <ShieldOff className="w-3 h-3" />
                          <span>Révoquer</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDelete(dev.deviceId)}
                        className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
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
      </div>

      {/* 3. Flux d'alertes & activités réseau en temps réel */}
      <div className="p-4 border space-y-3" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Bell className="w-4 h-4 text-amber-500" />
            <h4 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-primary)' }}>
              Notifications & activités réseau en temps réel
            </h4>
          </div>
          <span className="text-[10px] px-2 py-0.5 bg-emerald-500/10 text-emerald-600 font-semibold flex items-center gap-1">
            <Activity className="w-3 h-3" /> En direct
          </span>
        </div>

        {notifications.length === 0 ? (
          <p className="text-xs text-center py-4" style={{ color: 'var(--text-muted)' }}>
            Aucune notification réseau récente. Les connexions mobiles, saisies d’épreuves, demandes de correction et synchronisations Desktop apparaîtront ici en temps réel.
          </p>
        ) : (
          <div className="divide-y border max-h-72 overflow-y-auto" style={{ borderColor: 'var(--border)' }}>
            {notifications.slice(0, 20).map((n) => (
              <div key={n.id} className="p-2.5 flex items-start justify-between gap-3 text-xs">
                <div className="flex items-start gap-2.5 min-w-0">
                  {n.severity === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                  ) : n.severity === 'warning' || n.severity === 'danger' ? (
                    <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                  ) : (
                    <Info className="w-4 h-4 text-indigo-500 shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0">
                    <p className="font-semibold" style={{ color: 'var(--text-primary)' }}>{n.title}</p>
                    <p className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>{n.message}</p>
                  </div>
                </div>
                <span className="text-[10px] font-mono shrink-0" style={{ color: 'var(--text-muted)' }}>
                  {new Date(n.createdAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
