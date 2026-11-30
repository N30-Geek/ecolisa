import React, { useEffect, useState, useRef, useCallback } from 'react';
import jsQR from 'jsqr';
import {
  Wifi,
  WifiOff,
  Lock,
  LogOut,
  RefreshCw,
  ShieldCheck,
  LayoutDashboard,
  Layers,
  CheckSquare,
  FileSearch,
  UserCheck,
  BookOpen,
  Wallet,
  Receipt,
  Sun,
  Moon,
  Menu,
  X,
  FolderOpen,
  Shield,
  UserCircle,
  ClipboardList,
  QrCode,
  KeyRound,
  CloudOff,
  CheckCircle2,
  Camera,
  Bell,
  Clock,
} from 'lucide-react';
import {
  discoverLanServer,
  lanLogin,
  lanLogout,
  lanRequest,
  enrollDevice,
  isDevicePaired,
  getPairedDevice,
  clearPairedDevice,
  clearSessionToken,
  restoreSavedSession,
  setOnUnauthorized,
  setOnDeviceRevoked,
  flushOfflineQueue,
  DiscoveredServer,
  MobileUser,
  SchoolSummary,
} from './lanClient';
import {
  saveOfflineAuth,
  verifyOfflineLogin,
  getSavedOfflineAuth,
  getOfflineQueueCount,
} from './offlineStore';
import { PromoterMobileView } from './views/PromoterMobileView';
import { TeacherMobileView, TeacherSection } from './views/TeacherMobileView';
import { FinanceMobileView } from './views/FinanceMobileView';

const PROMOTER_ROLES = new Set([
  'PROMOTEUR_ADMIN',
  'PREFET_DIRECTEUR',
  'DIRECTEUR_ECOLE',
  'DIRECTEUR_ETUDES',
  'DIRECTEUR_DISCIPLINE',
]);

const FINANCE_ROLES = new Set(['COMPTABLE', 'INTENDANT', 'SECRETAIRE']);

const IDLE_LOCK_MS = 15 * 60 * 1000;

type RoleWorkspace = 'promoter' | 'finance' | 'teacher';

function resolveWorkspace(role: string): RoleWorkspace {
  if (PROMOTER_ROLES.has(role)) return 'promoter';
  if (FINANCE_ROLES.has(role)) return 'finance';
  return 'teacher';
}

export const MobileApp: React.FC = () => {
  const [darkMode, setDarkMode] = useState(() => {
    try {
      return localStorage.getItem('ecolisa_mobile_theme') === 'dark';
    } catch {
      return false;
    }
  });

  // État d'enrôlement de l'appareil (obligatoire au 1er lancement)
  const [paired, setPaired] = useState(() => isDevicePaired());
  const [pairingCode, setPairingCode] = useState('');
  const [deviceCustomName, setDeviceCustomName] = useState('');
  const [pairingLoading, setPairingLoading] = useState(false);
  const [pairingError, setPairingError] = useState('');
  const [scannerOpen, setScannerOpen] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanTimerRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Découverte automatique silencieuse (zéro exposition de domaine/IP)
  const [discovering, setDiscovering] = useState(true);
  const [server, setServer] = useState<DiscoveredServer | null>(null);

  // Authentification durable (7 jours sur mobile, persistante pour l'Administration)
  const initialRestored = useRef(isDevicePaired() ? restoreSavedSession() : null);
  const [user, setUser] = useState<MobileUser | null>(() => initialRestored.current?.user || null);
  const [school, setSchool] = useState<SchoolSummary | null>(() => initialRestored.current?.school || null);
  const [isOfflineSession, setIsOfflineSession] = useState(false);
  const [offlineQueueCount, setOfflineQueueCount] = useState(() => getOfflineQueueCount());
  const [syncBanner, setSyncBanner] = useState('');
  const [identifier, setIdentifier] = useState(() => getSavedOfflineAuth()?.identifierNorm || '');
  const [password, setPassword] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');
  const [lockNotice, setLockNotice] = useState('');

  // Menu Hamburger, Notifications légères & onglets
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [mobileNotifs, setMobileNotifs] = useState<Array<{
    id: string;
    createdAt: string;
    severity: string;
    title: string;
    message: string;
    read: boolean;
  }>>([]);
  const [unreadNotifs, setUnreadNotifs] = useState(0);
  const lastNotifIdRef = useRef<string>('');
  const [promoterTab, setPromoterTab] = useState<'overview' | 'cycles' | 'approvals' | 'audit'>('overview');
  const [teacherTab, setTeacherTab] = useState<TeacherSection>('dashboard');
  const [financeTab, setFinanceTab] = useState<'collect' | 'history'>('collect');

  const hiddenSinceRef = useRef<number | null>(null);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    try {
      localStorage.setItem('ecolisa_mobile_theme', darkMode ? 'dark' : 'light');
    } catch {}
  }, [darkMode]);

  const stopCamera = useCallback(() => {
    if (scanTimerRef.current !== null) {
      window.clearInterval(scanTimerRef.current);
      scanTimerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setScannerOpen(false);
  }, []);

  const forceRelogin = useCallback((reason: string) => {
    clearSessionToken();
    setUser(null);
    setIsOfflineSession(false);
    setPassword('');
    setDrawerOpen(false);
    setLockNotice(reason);
  }, []);

  const refreshQueueCount = useCallback(() => {
    setOfflineQueueCount(getOfflineQueueCount());
  }, []);

  const runDiscovery = useCallback(async (silent = false) => {
    if (!silent) setDiscovering(true);
    const found = await discoverLanServer();
    setServer(found);
    if (!silent) setDiscovering(false);
    return found;
  }, []);

  useEffect(() => {
    setOnUnauthorized(() => {
      forceRelogin('Session expirée. Veuillez vous reconnecter.');
    });
    setOnDeviceRevoked((reason) => {
      clearSessionToken();
      clearPairedDevice();
      setPaired(false);
      setUser(null);
      setIsOfflineSession(false);
      setPairingError(reason || 'Cet appareil a été révoqué par la Direction.');
    });

    const handleOnline = async () => {
      const found = await runDiscovery(true);
      if (found && user && !isOfflineSession) {
        const res = await flushOfflineQueue();
        refreshQueueCount();
        if (res.synced > 0) {
          setSyncBanner(`${res.synced} modification(s) locale(s) synchronisée(s) avec l'école.`);
          setTimeout(() => setSyncBanner(''), 5000);
        }
      }
    };

    const handleVisibility = () => {
      if (!document.hidden && user) {
        // Re-vérifier silencieusement la connexion serveur au retour sur l'application (session durable 7j / persistante Admin)
        runDiscovery(true);
      }
    };

    window.addEventListener('online', handleOnline);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      setOnUnauthorized(null);
      setOnDeviceRevoked(null);
      window.removeEventListener('online', handleOnline);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [user, isOfflineSession, forceRelogin, runDiscovery, refreshQueueCount]);

  useEffect(() => {
    runDiscovery();
  }, [runDiscovery]);

  // Détection rapide en arrière-plan (toutes les 6s si serveur non encore trouvé, ou 15s si file d'attente hors-ligne)
  useEffect(() => {
    if (server && offlineQueueCount === 0) return;
    const intervalMs = server ? 15000 : 6000;
    const timer = setInterval(async () => {
      const found = await runDiscovery(true);
      if (found && user && !isOfflineSession && getOfflineQueueCount() > 0) {
        const res = await flushOfflineQueue();
        refreshQueueCount();
        if (res.synced > 0) {
          setSyncBanner(`${res.synced} modification(s) locale(s) synchronisée(s) avec l'école.`);
          setTimeout(() => setSyncBanner(''), 5000);
        }
      }
    }, intervalMs);
    return () => clearInterval(timer);
  }, [server, user, isOfflineSession, offlineQueueCount, runDiscovery, refreshQueueCount]);

  // Notifications légères (< 1 Ko, toutes les 25s uniquement quand connecté et visible)
  useEffect(() => {
    if (!user || isOfflineSession) return;
    let active = true;
    const fetchNotifs = async () => {
      if (document.hidden || !active) return;
      try {
        const res = await lanRequest<{
          unreadCount: number;
          notifications: Array<{ id: string; createdAt: string; severity: string; title: string; message: string; read: boolean }>;
        }>('/api/lan/notifications');
        if (!active) return;
        const list = res.notifications || [];
        setMobileNotifs(list);
        setUnreadNotifs(res.unreadCount || 0);
        if (list.length > 0 && !list[0].read && lastNotifIdRef.current && list[0].id !== lastNotifIdRef.current) {
          setSyncBanner(`${list[0].title} — ${list[0].message}`);
          setTimeout(() => setSyncBanner(''), 5500);
        }
        if (list.length > 0) lastNotifIdRef.current = list[0].id;
      } catch {}
    };
    fetchNotifs();
    const timer = setInterval(fetchNotifs, 25000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [user, isOfflineSession]);

  const handleMarkAllNotifsRead = async () => {
    setUnreadNotifs(0);
    setMobileNotifs((prev) => prev.map((n) => ({ ...n, read: true })));
    try {
      await lanRequest('/api/lan/notifications/read', { method: 'POST', body: JSON.stringify({}) });
    } catch {}
  };

  // Traitement d'un QR code scanné (format ultra-compact ECP|url|code|token ou JSON)
  const handleQrPayload = useCallback(async (rawText: string) => {
    stopCamera();
    setPairingLoading(true);
    setPairingError('');
    try {
      const trimmed = String(rawText || '').trim();
      let url = '';
      let token = '';
      let code = '';

      if (trimmed.startsWith('ECP|')) {
        const parts = trimmed.split('|');
        url = parts[1] || '';
        code = parts[2] || '';
        token = parts[3] || '';
      } else {
        let parsed: any = null;
        try {
          parsed = JSON.parse(trimmed);
        } catch {}
        if (parsed?.app === 'ECOLISA_PAIR' && (parsed.token || parsed.code)) {
          url = parsed.url || '';
          token = parsed.token || '';
          code = parsed.code || '';
        }
      }

      if (token || code) {
        const res = await enrollDevice({
          serverUrl: url || undefined,
          pairingToken: token,
          pairingCode: code,
          deviceName: deviceCustomName,
        });
        setPaired(true);
        if (res.server) setServer(res.server);
        setLockNotice('Appareil autorisé et reconnu. Vous pouvez maintenant vous connecter.');
      } else {
        setPairingError('QR code non reconnu. Scannez le QR d’autorisation affiché dans Ecolisa Desktop.');
      }
    } catch (err: any) {
      setPairingError(err?.message || 'Échec de l’enregistrement de l’appareil.');
    } finally {
      setPairingLoading(false);
    }
  }, [deviceCustomName, stopCamera]);

  // Ouverture caméra QR haute précision : recadrage central 480x480 + autofocus continu + jsQR 200ms
  const openQrScanner = async () => {
    setPairingError('');
    try {
      const cap = (window as any)?.Capacitor;
      const plugin = cap?.Plugins?.EcolisaDiscovery;
      if (plugin && typeof plugin.ensureCameraPermission === 'function') {
        const perm = await plugin.ensureCameraPermission();
        if (!perm?.granted) {
          setPairingError('Permission caméra refusée. Autorisez la caméra ou utilisez le code à 6 chiffres.');
          return;
        }
      }

      if (!navigator.mediaDevices?.getUserMedia) {
        setPairingError('Caméra directe indisponible. Utilisez « Photo du QR » ou le code à 6 chiffres.');
        return;
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });
      // Activer l'autofocus continu si supporté par le capteur Android
      try {
        const track = stream.getVideoTracks()[0];
        const caps: any = track?.getCapabilities?.();
        if (caps?.focusMode?.includes?.('continuous')) {
          await track.applyConstraints({ advanced: [{ focusMode: 'continuous' } as any] });
        }
      } catch {}

      streamRef.current = stream;
      setScannerOpen(true);

      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d', { willReadFrequently: true });

      setTimeout(() => {
        if (videoRef.current && streamRef.current) {
          videoRef.current.srcObject = streamRef.current;
          videoRef.current.play().catch(() => {});
        }
      }, 100);

      // Scan haute netteté toutes les 200ms sur la zone centrale visée (480x480)
      scanTimerRef.current = window.setInterval(() => {
        const video = videoRef.current;
        if (!video || !ctx || video.readyState < 2 || video.videoWidth === 0) return;
        const vw = video.videoWidth;
        const vh = video.videoHeight;
        // Recadrer le carré central (72% du plus petit côté) pour maximiser la résolution sur le QR
        const cropSize = Math.round(Math.min(vw, vh) * 0.72);
        const sx = Math.round((vw - cropSize) / 2);
        const sy = Math.round((vh - cropSize) / 2);
        const target = 480;
        if (canvas.width !== target || canvas.height !== target) {
          canvas.width = target;
          canvas.height = target;
        }
        ctx.drawImage(video, sx, sy, cropSize, cropSize, 0, 0, target, target);
        const imgData = ctx.getImageData(0, 0, target, target);
        const decoded = jsQR(imgData.data, target, target, { inversionAttempts: 'attemptBoth' });
        if (decoded?.data) {
          handleQrPayload(decoded.data);
        }
      }, 200);
    } catch {
      setPairingError('Impossible d’ouvrir la caméra en direct. Essayez « Photo du QR » ou saisissez le code à 6 chiffres.');
    }
  };

  // Fallback 100% fiable : décoder un QR depuis l'appareil photo système Android
  const handleQrPhotoCapture = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPairingError('');
    setPairingLoading(true);
    try {
      const imgUrl = URL.createObjectURL(file);
      const img = new Image();
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('Image illisible'));
        img.src = imgUrl;
      });
      URL.revokeObjectURL(imgUrl);

      const maxDim = 900;
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const w = Math.round(img.width * scale);
      const h = Math.round(img.height * scale);
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Décodeur indisponible');
      ctx.drawImage(img, 0, 0, w, h);
      const imgData = ctx.getImageData(0, 0, w, h);
      const decoded = jsQR(imgData.data, w, h, { inversionAttempts: 'attemptBoth' });
      if (!decoded?.data) {
        setPairingError('QR code non détecté sur la photo. Rapprochez-vous de l’écran ou saisissez le code à 6 chiffres.');
        setPairingLoading(false);
        return;
      }
      await handleQrPayload(decoded.data);
    } catch {
      setPairingError('Impossible de lire le QR code. Utilisez le code à 6 chiffres affiché sur Ecolisa Desktop.');
      setPairingLoading(false);
    }
  };

  useEffect(() => () => stopCamera(), [stopCamera]);

  const handleManualCodePair = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pairingCode.trim()) return;
    setPairingLoading(true);
    setPairingError('');
    try {
      const res = await enrollDevice({
        pairingCode: pairingCode.trim(),
        deviceName: deviceCustomName,
      });
      setPaired(true);
      if (res.server) setServer(res.server);
      setPairingCode('');
      setLockNotice('Appareil autorisé et reconnu. Vous pouvez maintenant vous connecter.');
    } catch (err: any) {
      setPairingError(err?.message || 'Code invalide ou serveur de l’école introuvable sur le Wi-Fi.');
    } finally {
      setPairingLoading(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthLoading(true);
    setAuthError('');
    setLockNotice('');

    const attemptLogin = async (srvUrl: string) => {
      const res = await lanLogin(srvUrl, identifier.trim(), password);
      await saveOfflineAuth(identifier.trim(), password, res.user, res.school);
      setUser(res.user);
      setSchool(res.school);
      setIsOfflineSession(false);
      setPassword('');

      // Synchroniser automatiquement les données saisies hors-ligne (à la maison)
      const syncRes = await flushOfflineQueue();
      refreshQueueCount();
      if (syncRes.synced > 0) {
        setSyncBanner(`${syncRes.synced} modification(s) enregistrée(s) hors-ligne synchronisée(s) avec l'école.`);
        setTimeout(() => setSyncBanner(''), 6000);
      }
    };

    try {
      // 1. Tenter la connexion au serveur de l'école (avec redécouverte automatique si l'IP Wi-Fi a changé !)
      let activeSrv = server || (await runDiscovery(true));
      if (activeSrv) {
        try {
          await attemptLogin(activeSrv.baseUrl);
          return;
        } catch (loginErr: any) {
          const errMsg = String(loginErr?.message || '');
          const isNetworkErr =
            loginErr?.name === 'AbortError' ||
            /fetch|network|abort|timeout|failed|load/i.test(errMsg);
          if (!isNetworkErr) {
            // Erreur métier réelle (mot de passe incorrect, compte suspendu, appareil révoqué)
            throw loginErr;
          }
          // L'IP du PC a probablement changé de Wi-Fi : forcer une redécouverte fraîche !
          setServer(null);
          const freshSrv = await runDiscovery(true);
          if (freshSrv) {
            await attemptLogin(freshSrv.baseUrl);
            return;
          }
        }
      }

      // 2. Hors réseau école (ex: enseignant à la maison) -> authentification locale hors-ligne
      const offlineMatch = await verifyOfflineLogin(identifier.trim(), password);
      if (offlineMatch) {
        setUser(offlineMatch.user);
        setSchool(offlineMatch.school);
        setIsOfflineSession(true);
        setPassword('');
        return;
      }

      setAuthError(
        getSavedOfflineAuth()
          ? 'Serveur de l’école hors de portée et identifiants hors-ligne incorrects.'
          : 'Serveur de l’école injoignable sur ce Wi-Fi. Vérifiez que le téléphone et le PC sont sur le même Wi-Fi.'
      );
    } catch (err: any) {
      const raw = String(err?.message || '');
      const isNet = err?.name === 'AbortError' || /fetch|network|abort|timeout/i.test(raw);
      setAuthError(
        isNet
          ? 'Connexion au serveur de l’école impossible. Vérifiez que le téléphone et le PC sont sur le même Wi-Fi.'
          : raw || 'Identifiants invalides.'
      );
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = async () => {
    await lanLogout();
    setUser(null);
    setIsOfflineSession(false);
    setPassword('');
    setDrawerOpen(false);
    setLockNotice('Session fermée en toute sécurité.');
  };

  // ═══════════════════════════════════════════════════════════════════════════
  // 1. ÉCRAN D'APPAIRAGE OBLIGATOIRE AU PREMIER LANCEMENT (QR CODE / CODE 6 CHIFFRES)
  // ═══════════════════════════════════════════════════════════════════════════
  if (!paired) {
    return (
      <div
        className="min-h-screen flex flex-col justify-between p-4 safe-top safe-bottom"
        style={{ backgroundColor: 'var(--bg-base)' }}
      >
        <div className="flex items-center justify-between max-w-md w-full mx-auto pt-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-indigo-600 text-white flex items-center justify-center font-bold text-sm">
              EC
            </div>
            <div>
              <h1 className="text-sm font-bold tracking-tight leading-none" style={{ color: 'var(--text-primary)' }}>
                ECOLISA MOBILE
              </h1>
              <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                Autorisation de l'appareil
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setDarkMode((d) => !d)}
            className="p-2 rounded-lg border"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border)', color: 'var(--text-secondary)' }}
            aria-label="Thème"
          >
            {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>

        <div className="max-w-md w-full mx-auto my-6 space-y-3">
          <div className="eco-card p-5 space-y-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-indigo-600 dark:text-indigo-400">
                <ShieldCheck className="w-4 h-4" />
                <span className="text-[11px] font-bold uppercase tracking-wider">Enregistrement obligatoire</span>
              </div>
              <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                Pour protéger les données de l'établissement, cet appareil doit être reconnu par Ecolisa Desktop avant toute connexion.
              </p>
            </div>

            {pairingError && (
              <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/25 text-rose-600 dark:text-rose-300 text-xs font-medium">
                {pairingError}
              </div>
            )}

            <div>
              <label className="text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                Nom de cet appareil (optionnel)
              </label>
              <input
                type="text"
                value={deviceCustomName}
                onChange={(e) => setDeviceCustomName(e.target.value)}
                placeholder="Ex: Téléphone de Mme Pauline"
                className="mt-1 w-full px-3 py-2 rounded-lg border text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                style={{ backgroundColor: 'var(--bg-sunken)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
              />
            </div>

            {scannerOpen ? (
              <div className="space-y-2">
                <div className="relative rounded-xl overflow-hidden bg-black aspect-square border border-indigo-500/40">
                  <video ref={videoRef} playsInline muted className="w-full h-full object-cover" />
                  <div className="absolute inset-8 border-2 border-indigo-400/80 rounded-xl pointer-events-none" />
                </div>
                <button
                  type="button"
                  onClick={stopCamera}
                  className="w-full py-2 rounded-lg border text-xs font-semibold"
                  style={{ borderColor: 'var(--border)', color: 'var(--text-secondary)' }}
                >
                  Fermer la caméra
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={pairingLoading}
                  onClick={openQrScanner}
                  className="w-full py-3 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs flex items-center justify-center gap-2 shadow-sm disabled:opacity-50"
                >
                  <QrCode className="w-4 h-4" />
                  <span>{pairingLoading ? 'Vérification...' : 'Scanner le QR code'}</span>
                </button>
                <button
                  type="button"
                  disabled={pairingLoading}
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full py-3 rounded-lg border font-semibold text-xs flex items-center justify-center gap-2 disabled:opacity-50"
                  style={{ backgroundColor: 'var(--bg-sunken)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
                >
                  <Camera className="w-4 h-4 text-indigo-600" />
                  <span>Photo du QR</span>
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={handleQrPhotoCapture}
                  className="hidden"
                />
              </div>
            )}

            <div className="relative flex items-center py-1">
              <div className="flex-grow border-t" style={{ borderColor: 'var(--border)' }} />
              <span className="px-2 text-[10px] uppercase font-semibold" style={{ color: 'var(--text-muted)' }}>
                ou code à 6 chiffres
              </span>
              <div className="flex-grow border-t" style={{ borderColor: 'var(--border)' }} />
            </div>

            <form onSubmit={handleManualCodePair} className="flex gap-2">
              <input
                type="text"
                inputMode="numeric"
                value={pairingCode}
                onChange={(e) => setPairingCode(e.target.value)}
                placeholder="ex: 482-915"
                className="flex-1 px-3 py-2 rounded-lg border text-xs font-mono tracking-widest text-center focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                style={{ backgroundColor: 'var(--bg-sunken)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
              />
              <button
                type="submit"
                disabled={pairingLoading || !pairingCode.trim()}
                className="px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-indigo-600 text-white text-xs font-semibold flex items-center gap-1.5 disabled:opacity-40"
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span>Valider</span>
              </button>
            </form>
          </div>
        </div>

        <div className="max-w-md w-full mx-auto text-center pb-2">
          <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
            Demandez le QR code d'autorisation à l'administration (Paramètres → Ecolisa Mobile).
          </p>
        </div>
      </div>
    );
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 2. ÉCRAN DE CONNEXION (ZÉRO INFO RÉSEAU SENSIBLE + SUPPORT HORS-LIGNE)
  // ═══════════════════════════════════════════════════════════════════════════
  const pairedInfo = getPairedDevice();
  const hasOfflineAccount = Boolean(getSavedOfflineAuth());

  if (!user) {
    return (
      <div
        className="min-h-screen flex flex-col justify-between p-4 safe-top safe-bottom"
        style={{ backgroundColor: 'var(--bg-base)' }}
      >
        <div className="flex items-center justify-between max-w-md w-full mx-auto pt-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-indigo-600 text-white flex items-center justify-center font-bold text-sm">
              EC
            </div>
            <div>
              <h1 className="text-sm font-bold tracking-tight leading-none" style={{ color: 'var(--text-primary)' }}>
                {server?.schoolName || pairedInfo?.schoolName || 'ECOLISA MOBILE'}
              </h1>
              <p className="text-[11px] flex items-center gap-1 mt-0.5" style={{ color: 'var(--text-muted)' }}>
                <ShieldCheck className="w-3 h-3 text-emerald-500" />
                <span>Appareil reconnu</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setDarkMode((d) => !d)}
            className="p-2 rounded-lg border transition"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border)', color: 'var(--text-secondary)' }}
            aria-label="Changer de thème"
          >
            {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>

        <div className="max-w-md w-full mx-auto my-6 space-y-3">
          {/* Statut discret de connexion (sans domaine ni IP exposés) */}
          <div className="eco-card p-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              {discovering ? (
                <RefreshCw className="w-4 h-4 text-indigo-600 animate-spin shrink-0" />
              ) : server ? (
                <Wifi className="w-4 h-4 text-emerald-500 shrink-0" />
              ) : (
                <CloudOff className="w-4 h-4 text-amber-500 shrink-0" />
              )}
              <div className="min-w-0">
                <p className="text-xs font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                  {discovering
                    ? 'Recherche du serveur de l’école...'
                    : server
                    ? 'Connecté au serveur de l’école'
                    : hasOfflineAccount
                    ? 'Mode hors-ligne disponible'
                    : 'Hors du réseau de l’école'}
                </p>
                <p className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
                  {server
                    ? server.activeSchoolYear?.nom || 'Synchronisation temps réel active'
                    : hasOfflineAccount
                    ? 'Vos saisies se synchroniseront dès retour à l’école'
                    : 'Connectez-vous au Wi-Fi de l’école'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => runDiscovery()}
              disabled={discovering}
              className="px-2.5 py-1.5 rounded-lg bg-indigo-500/10 text-xs font-semibold text-indigo-600 dark:text-indigo-400 shrink-0"
            >
              Actualiser
            </button>
          </div>

          <form onSubmit={handleLogin} className="eco-card p-5 space-y-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-indigo-600 dark:text-indigo-400">
                <Lock className="w-4 h-4" />
                <span className="text-[11px] font-bold uppercase tracking-wider">Connexion sécurisée</span>
              </div>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Identifiez-vous pour accéder à votre espace personnel.
              </p>
            </div>

            {lockNotice && (
              <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-emerald-700 dark:text-emerald-300 text-xs font-medium">
                {lockNotice}
              </div>
            )}

            {authError && (
              <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/25 text-rose-600 dark:text-rose-300 text-xs font-medium">
                {authError}
              </div>
            )}

            <div className="space-y-3">
              <div>
                <label className="text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                  Identifiant (Email, Nom ou Téléphone)
                </label>
                <input
                  type="text"
                  required
                  autoComplete="username"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="Votre identifiant"
                  className="mt-1 w-full px-3 py-2.5 rounded-lg border text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                  style={{ backgroundColor: 'var(--bg-sunken)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
                />
              </div>

              <div>
                <label className="text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                  Mot de passe ou Code PIN
                </label>
                <input
                  type="password"
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="mt-1 w-full px-3 py-2.5 rounded-lg border text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                  style={{ backgroundColor: 'var(--bg-sunken)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={authLoading}
              className="w-full py-3 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-sm shadow-sm disabled:opacity-50 transition active:scale-[0.99]"
            >
              {authLoading
                ? 'Connexion...'
                : server
                ? 'Se connecter'
                : hasOfflineAccount
                ? 'Ouvrir en mode hors-ligne'
                : 'Se connecter'}
            </button>
          </form>
        </div>

        <div className="max-w-md w-full mx-auto text-center pb-2">
          <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
            Session sécurisée · Synchronisation automatique
          </p>
        </div>
      </div>
    );
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // 3. ESPACE AUTHENTIFIÉ (EN LIGNE OU HORS-LIGNE)
  // ═══════════════════════════════════════════════════════════════════════════
  const workspace = resolveWorkspace(user.role);

  const teacherMenuItems: Array<{ id: TeacherSection; label: string; icon: React.FC<{ className?: string }> }> = [
    { id: 'dashboard', label: 'Tableau de bord', icon: LayoutDashboard },
    { id: 'schedule', label: 'Mes horaires de cours', icon: Clock },
    { id: 'evaluations', label: 'Évaluations', icon: ClipboardList },
    { id: 'attendance', label: 'Registre de présence', icon: UserCheck },
    { id: 'grades', label: 'Grille de cotes EPST', icon: BookOpen },
    { id: 'documents', label: 'Documents & Fiches', icon: FolderOpen },
    { id: 'profile', label: 'Mon profil enseignant', icon: UserCircle },
    { id: 'permissions', label: 'Mes autorisations', icon: Shield },
  ];

  return (
    <div className="min-h-screen flex flex-col" style={{ backgroundColor: 'var(--bg-base)' }}>
      {/* En-tête fixe propre sans exposition de domaine/IP */}
      <header
        className="sticky top-0 z-30 backdrop-blur-md border-b safe-top"
        style={{
          backgroundColor: darkMode ? 'rgba(13, 16, 27, 0.94)' : 'rgba(255, 255, 255, 0.94)',
          borderColor: 'var(--border)',
          boxShadow: '0 1px 8px rgba(15, 23, 42, 0.06)',
        }}
      >
        <div className="max-w-4xl mx-auto px-3.5 h-14 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="p-2 rounded-lg border active:scale-95 transition shrink-0"
              style={{ backgroundColor: 'var(--bg-sunken)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
              aria-label="Ouvrir le menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <p className="text-xs font-bold tracking-tight truncate" style={{ color: 'var(--text-primary)' }}>
                {school?.schoolName || server?.schoolName || 'Ecolisa'}
              </p>
              <p className="text-[10px] truncate" style={{ color: 'var(--text-muted)' }}>
                {user.prenom} {user.nom} · {user.role.replace(/_/g, ' ')}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {isOfflineSession ? (
              <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-amber-500/12 text-amber-700 dark:text-amber-300 text-[10px] font-semibold">
                <WifiOff className="w-3 h-3" />
                <span>Hors-ligne{offlineQueueCount > 0 ? ` (${offlineQueueCount})` : ''}</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-[10px] font-semibold">
                <Wifi className="w-3 h-3" />
                <span>Connecté</span>
              </span>
            )}
            <button
              type="button"
              onClick={() => {
                setNotifOpen((o) => !o);
                if (!notifOpen && unreadNotifs > 0) handleMarkAllNotifsRead();
              }}
              className="relative p-2 rounded-lg border transition"
              style={{ borderColor: 'var(--border)', color: 'var(--text-secondary)' }}
              aria-label="Notifications"
            >
              <Bell className="w-4 h-4" />
              {unreadNotifs > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-white text-[9px] font-bold flex items-center justify-center">
                  {unreadNotifs > 9 ? '9+' : unreadNotifs}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              className="p-2 rounded-lg border transition"
              style={{ borderColor: 'var(--border)', color: 'var(--text-secondary)' }}
              aria-label="Thème"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </header>

      {/* Panneau léger de notifications mobile */}
      {notifOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/40"
          onClick={() => setNotifOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-w-md ml-auto mr-3 mt-16 eco-card p-3 space-y-2 shadow-xl max-h-[70vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between pb-1.5 border-b" style={{ borderColor: 'var(--border)' }}>
              <span className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                Notifications ({mobileNotifs.length})
              </span>
              <button
                type="button"
                onClick={() => setNotifOpen(false)}
                className="p-1 rounded bg-slate-100 dark:bg-slate-800"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            {mobileNotifs.length === 0 ? (
              <p className="text-xs text-center py-4" style={{ color: 'var(--text-muted)' }}>
                Aucune notification récente.
              </p>
            ) : (
              <div className="divide-y" style={{ borderColor: 'var(--border)' }}>
                {mobileNotifs.map((n) => (
                  <div key={n.id} className="py-2 space-y-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold truncate" style={{ color: 'var(--text-primary)' }}>{n.title}</p>
                      <span className="text-[9px] font-mono shrink-0" style={{ color: 'var(--text-muted)' }}>
                        {new Date(n.createdAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                    <p className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>{n.message}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Bandeau de synchronisation automatique */}
      {syncBanner && (
        <div className="max-w-4xl w-full mx-auto px-3.5 pt-2">
          <div className="px-3 py-2 rounded-lg bg-emerald-500/12 border border-emerald-500/25 text-emerald-700 dark:text-emerald-300 text-xs font-semibold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{syncBanner}</span>
          </div>
        </div>
      )}

      {/* Tiroir Latéral (Menu Hamburger) */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex"
          onClick={() => setDrawerOpen(false)}
        >
          <aside
            className="w-72 max-w-[82vw] h-full bg-white dark:bg-slate-900 shadow-2xl flex flex-col justify-between safe-top safe-bottom"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-4 space-y-4 overflow-y-auto">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-lg bg-indigo-600 text-white flex items-center justify-center font-bold text-xs">
                    EC
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                      {user.prenom} {user.nom}
                    </p>
                    <p className="text-[10px] font-semibold text-indigo-600 dark:text-indigo-400">
                      {user.role.replace(/_/g, ' ')}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-500"
                  aria-label="Fermer le menu"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div
                className={`p-2.5 rounded-lg border flex items-center gap-2 text-[11px] font-semibold ${
                  isOfflineSession
                    ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-200/70 dark:border-amber-900 text-amber-700 dark:text-amber-300'
                    : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200/70 dark:border-emerald-900 text-emerald-700 dark:text-emerald-300'
                }`}
              >
                {isOfflineSession ? <CloudOff className="w-3.5 h-3.5 shrink-0" /> : <Wifi className="w-3.5 h-3.5 shrink-0" />}
                <span className="truncate">
                  {isOfflineSession
                    ? `Mode hors-ligne${offlineQueueCount > 0 ? ` · ${offlineQueueCount} en attente` : ''}`
                    : 'Connecté au serveur de l’école'}
                </span>
              </div>

              {/* Navigation par rôle */}
              <div className="space-y-1">
                {workspace === 'teacher' &&
                  teacherMenuItems.map((item) => {
                    const Icon = item.icon;
                    const active = teacherTab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setTeacherTab(item.id);
                          setDrawerOpen(false);
                        }}
                        className={`w-full px-3 py-2.5 rounded-lg flex items-center gap-3 text-xs font-semibold transition ${
                          active
                            ? 'bg-indigo-600 text-white'
                            : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}

                {workspace === 'promoter' &&
                  (
                    [
                      { id: 'overview', label: 'Tableau de bord', icon: LayoutDashboard },
                      { id: 'cycles', label: 'Finances par cycle', icon: Layers },
                      { id: 'approvals', label: 'Approbations cotes', icon: CheckSquare },
                      { id: 'audit', label: 'Journal d’audit', icon: FileSearch },
                    ] as const
                  ).map((item) => {
                    const Icon = item.icon;
                    const active = promoterTab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setPromoterTab(item.id);
                          setDrawerOpen(false);
                        }}
                        className={`w-full px-3 py-2.5 rounded-lg flex items-center gap-3 text-xs font-semibold transition ${
                          active
                            ? 'bg-indigo-600 text-white'
                            : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}

                {workspace === 'finance' &&
                  (
                    [
                      { id: 'collect', label: 'Encaissement frais', icon: Wallet },
                      { id: 'history', label: 'Caisse du jour', icon: Receipt },
                    ] as const
                  ).map((item) => {
                    const Icon = item.icon;
                    const active = financeTab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setFinanceTab(item.id);
                          setDrawerOpen(false);
                        }}
                        className={`w-full px-3 py-2.5 rounded-lg flex items-center gap-3 text-xs font-semibold transition ${
                          active
                            ? 'bg-indigo-600 text-white'
                            : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
              </div>
            </div>

            <div className="p-4 border-t border-slate-100 dark:border-slate-800 space-y-2">
              <button
                type="button"
                onClick={handleLogout}
                className="w-full py-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 text-xs font-semibold flex items-center justify-center gap-2"
              >
                <LogOut className="w-4 h-4" />
                <span>Déconnexion sécurisée</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Contenu principal selon le rôle */}
      <main className="flex-1">
        {workspace === 'promoter' && <PromoterMobileView activeSection={promoterTab} />}
        {workspace === 'teacher' && (
          <TeacherMobileView
            activeSection={teacherTab}
            onNavigate={setTeacherTab}
            userRole={user.role}
            isOffline={isOfflineSession}
            onQueueChange={refreshQueueCount}
          />
        )}
        {workspace === 'finance' && <FinanceMobileView activeSection={financeTab} />}
      </main>

      {/* Barre de navigation inférieure */}
      <nav
        className="fixed bottom-0 inset-x-0 z-30 backdrop-blur-md border-t safe-bottom"
        style={{
          backgroundColor: darkMode ? 'rgba(13, 16, 27, 0.95)' : 'rgba(255, 255, 255, 0.96)',
          borderColor: 'var(--border)',
          boxShadow: '0 -2px 12px rgba(15, 23, 42, 0.06)',
        }}
      >
        <div className="max-w-2xl mx-auto px-2 py-1.5 flex items-center justify-around">
          {workspace === 'promoter' && (
            <>
              <NavBtn active={promoterTab === 'overview'} onClick={() => setPromoterTab('overview')} icon={LayoutDashboard} label="Tableau" />
              <NavBtn active={promoterTab === 'cycles'} onClick={() => setPromoterTab('cycles')} icon={Layers} label="Cycles" />
              <NavBtn active={promoterTab === 'approvals'} onClick={() => setPromoterTab('approvals')} icon={CheckSquare} label="Valider" />
              <NavBtn active={promoterTab === 'audit'} onClick={() => setPromoterTab('audit')} icon={FileSearch} label="Audit" />
            </>
          )}
          {workspace === 'teacher' && (
            <>
              <NavBtn active={teacherTab === 'dashboard'} onClick={() => setTeacherTab('dashboard')} icon={LayoutDashboard} label="Accueil" />
              <NavBtn active={teacherTab === 'evaluations'} onClick={() => setTeacherTab('evaluations')} icon={ClipboardList} label="Éval." />
              <NavBtn active={teacherTab === 'attendance'} onClick={() => setTeacherTab('attendance')} icon={UserCheck} label="Présence" />
              <NavBtn active={teacherTab === 'grades'} onClick={() => setTeacherTab('grades')} icon={BookOpen} label="Cotes" />
              <NavBtn active={teacherTab === 'documents'} onClick={() => setTeacherTab('documents')} icon={FolderOpen} label="Fiches" />
            </>
          )}
          {workspace === 'finance' && (
            <>
              <NavBtn active={financeTab === 'collect'} onClick={() => setFinanceTab('collect')} icon={Wallet} label="Encaisser" />
              <NavBtn active={financeTab === 'history'} onClick={() => setFinanceTab('history')} icon={Receipt} label="Caisse" />
            </>
          )}
        </div>
      </nav>
    </div>
  );
};

interface NavBtnProps {
  active: boolean;
  onClick: () => void;
  icon: React.FC<{ className?: string }>;
  label: string;
}

const NavBtn: React.FC<NavBtnProps> = ({ active, onClick, icon: Icon, label }) => (
  <button
    type="button"
    onClick={onClick}
    className={`flex flex-col items-center justify-center gap-0.5 px-2 py-1.5 rounded-lg min-w-[54px] transition ${
      active
        ? 'text-indigo-600 dark:text-indigo-400 bg-indigo-500/10 font-semibold'
        : 'text-slate-500 dark:text-slate-400 font-medium'
    }`}
  >
    <Icon className="w-[18px] h-[18px]" />
    <span className="text-[10px] leading-tight">{label}</span>
  </button>
);
