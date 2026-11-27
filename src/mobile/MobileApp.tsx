import React, { useEffect, useState, useRef, useCallback } from 'react';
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
  Server,
} from 'lucide-react';
import {
  discoverLanServer,
  lanLogin,
  lanLogout,
  clearSessionToken,
  setOnUnauthorized,
  getSavedServerUrl,
  DiscoveredServer,
  MobileUser,
  SchoolSummary,
} from './lanClient';
import { PromoterMobileView } from './views/PromoterMobileView';
import { TeacherMobileView } from './views/TeacherMobileView';
import { FinanceMobileView } from './views/FinanceMobileView';

const PROMOTER_ROLES = new Set([
  'PROMOTEUR_ADMIN',
  'PREFET_DIRECTEUR',
  'DIRECTEUR_ECOLE',
  'DIRECTEUR_ETUDES',
  'DIRECTEUR_DISCIPLINE',
]);

const FINANCE_ROLES = new Set(['COMPTABLE', 'INTENDANT', 'SECRETAIRE']);

const IDLE_LOCK_MS = 15 * 60 * 1000; // 15 min en arrière-plan => ré-authentification obligatoire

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

  // État découverte LAN
  const [discovering, setDiscovering] = useState(true);
  const [server, setServer] = useState<DiscoveredServer | null>(null);
  const [manualIp, setManualIp] = useState(() => getSavedServerUrl());
  const [showManualIp, setShowManualIp] = useState(false);

  // État authentification (JAMAIS persisté : requis à chaque connexion / reconnexion)
  const [user, setUser] = useState<MobileUser | null>(null);
  const [school, setSchool] = useState<SchoolSummary | null>(null);
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');
  const [lockNotice, setLockNotice] = useState('');

  // Navigation basse par rôle
  const [promoterTab, setPromoterTab] = useState<'overview' | 'cycles' | 'approvals' | 'audit'>('overview');
  const [teacherTab, setTeacherTab] = useState<'attendance' | 'grades'>('attendance');
  const [financeTab, setFinanceTab] = useState<'collect' | 'history'>('collect');

  const hiddenSinceRef = useRef<number | null>(null);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    try {
      localStorage.setItem('ecolisa_mobile_theme', darkMode ? 'dark' : 'light');
    } catch {}
  }, [darkMode]);

  const forceRelogin = useCallback((reason: string) => {
    clearSessionToken();
    setUser(null);
    setPassword('');
    setLockNotice(reason);
  }, []);

  // Callback 401 + détection perte réseau / retour d'arrière-plan
  useEffect(() => {
    setOnUnauthorized(() => {
      forceRelogin('Session expirée. Veuillez vous ré-authentifier.');
    });

    const handleOffline = () => {
      if (user) {
        forceRelogin('Réseau local interrompu. Reconnectez-vous au Wi-Fi puis authentifiez-vous.');
      }
    };

    const handleVisibility = () => {
      if (document.hidden) {
        hiddenSinceRef.current = Date.now();
      } else if (hiddenSinceRef.current && user) {
        if (Date.now() - hiddenSinceRef.current > IDLE_LOCK_MS) {
          forceRelogin('Verrouillage de sécurité après inactivité. Authentifiez-vous à nouveau.');
        }
        hiddenSinceRef.current = null;
      }
    };

    window.addEventListener('offline', handleOffline);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      setOnUnauthorized(null);
      window.removeEventListener('offline', handleOffline);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [user, forceRelogin]);

  const runDiscovery = useCallback(async (customUrl?: string) => {
    setDiscovering(true);
    setAuthError('');
    const found = await discoverLanServer(customUrl);
    setServer(found);
    if (found) {
      setManualIp(found.baseUrl);
      setShowManualIp(false);
    } else if (!customUrl) {
      setShowManualIp(true);
    } else {
      setAuthError('Serveur Ecolisa introuvable à cette adresse. Vérifiez le Wi-Fi / point d’accès.');
    }
    setDiscovering(false);
  }, []);

  useEffect(() => {
    runDiscovery();
  }, [runDiscovery]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetUrl = server?.baseUrl || manualIp.trim();
    if (!targetUrl) {
      setAuthError('Adresse du PC serveur Ecolisa requise.');
      return;
    }
    setAuthLoading(true);
    setAuthError('');
    setLockNotice('');
    try {
      const res = await lanLogin(targetUrl, identifier.trim(), password);
      setUser(res.user);
      setSchool(res.school);
      setPassword('');
    } catch (err: any) {
      setAuthError(err?.message || 'Identifiants invalides.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = async () => {
    await lanLogout();
    setUser(null);
    setPassword('');
    setLockNotice('Vous avez été déconnecté en toute sécurité.');
  };

  // ═══════════════════════════════════════════════════════════════════════════
  // ÉCRAN DE CONNEXION & DÉCOUVERTE LAN
  // ═══════════════════════════════════════════════════════════════════════════
  if (!user) {
    return (
      <div className="min-h-screen flex flex-col justify-between bg-slate-50 dark:bg-slate-950 p-4 safe-top safe-bottom">
        <div className="flex items-center justify-between max-w-md w-full mx-auto pt-2">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center font-black text-sm shadow-md shadow-indigo-600/30">
              EC
            </div>
            <div>
              <h1 className="text-sm font-black tracking-tight text-slate-900 dark:text-white leading-none">
                ECOLISA MOBILE
              </h1>
              <p className="text-[11px] text-slate-500">Client Réseau Local Sécurisé</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setDarkMode((d) => !d)}
            className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300"
            aria-label="Changer de thème"
          >
            {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>

        <div className="max-w-md w-full mx-auto my-6 space-y-4">
          {/* Statut détection automatique du PC central */}
          <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                {discovering ? (
                  <RefreshCw className="w-4 h-4 text-indigo-600 animate-spin shrink-0" />
                ) : server ? (
                  <Wifi className="w-4 h-4 text-emerald-500 shrink-0" />
                ) : (
                  <WifiOff className="w-4 h-4 text-amber-500 shrink-0" />
                )}
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                    {discovering
                      ? 'Recherche du PC Ecolisa sur le réseau...'
                      : server
                      ? server.schoolName
                      : 'PC serveur Ecolisa non détecté'}
                  </p>
                  <p className="text-[11px] text-slate-500 font-mono truncate">
                    {server ? `${server.baseUrl} · ${server.hostname}` : 'Connectez-vous au même Wi-Fi / Hotspot'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => runDiscovery()}
                disabled={discovering}
                className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 shrink-0"
              >
                Scanner
              </button>
            </div>

            {(showManualIp || !server) && (
              <div className="flex gap-2 pt-1">
                <input
                  type="text"
                  value={manualIp}
                  onChange={(e) => setManualIp(e.target.value)}
                  placeholder="IP du PC (ex: 192.168.43.105)"
                  className="flex-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono"
                />
                <button
                  type="button"
                  onClick={() => runDiscovery(manualIp)}
                  className="px-3 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold"
                >
                  Tester
                </button>
              </div>
            )}

            {server && !showManualIp && (
              <button
                type="button"
                onClick={() => setShowManualIp(true)}
                className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 flex items-center gap-1"
              >
                <Server className="w-3 h-3" />
                <span>Changer l’adresse IP du PC</span>
              </button>
            )}
          </div>

          {/* Formulaire d'authentification obligatoire */}
          <form
            onSubmit={handleLogin}
            className="p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl shadow-slate-900/5 space-y-4"
          >
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-indigo-600 dark:text-indigo-400">
                <Lock className="w-4 h-4" />
                <span className="text-xs font-black uppercase tracking-wider">Authentification requise</span>
              </div>
              <p className="text-xs text-slate-500">
                Connectez-vous avec votre compte Ecolisa (Promoteur, Enseignant ou Comptable).
              </p>
            </div>

            {lockNotice && (
              <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 text-xs font-medium">
                {lockNotice}
              </div>
            )}

            {authError && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-semibold">
                {authError}
              </div>
            )}

            <div className="space-y-3">
              <div>
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Identifiant (Email, Nom ou Téléphone)
                </label>
                <input
                  type="text"
                  required
                  autoComplete="username"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="ex: directeur@ecole.cd"
                  className="mt-1 w-full px-3.5 py-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Mot de passe ou Code PIN
                </label>
                <input
                  type="password"
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="mt-1 w-full px-3.5 py-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={authLoading || (!server && !manualIp.trim())}
              className="w-full py-3.5 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm shadow-lg shadow-indigo-600/25 disabled:opacity-50 transition active:scale-[0.99]"
            >
              {authLoading ? 'Vérification en cours...' : 'Se connecter au PC central'}
            </button>
          </form>
        </div>

        <div className="max-w-md w-full mx-auto text-center pb-2">
          <p className="text-[11px] text-slate-400 flex items-center justify-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
            <span>Session éphémère en mémoire · Audit centralisé</span>
          </p>
        </div>
      </div>
    );
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // ESPACE AUTHENTIFIÉ PAR RÔLE
  // ═══════════════════════════════════════════════════════════════════════════
  const workspace = resolveWorkspace(user.role);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col">
      {/* En-tête mobile/tablette fixe */}
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-b border-slate-200 dark:border-slate-800 safe-top">
        <div className="max-w-4xl mx-auto px-4 h-14 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center font-black text-xs shrink-0">
              EC
            </div>
            <div className="min-w-0">
              <p className="text-xs font-black text-slate-900 dark:text-white truncate">
                {school?.schoolName || server?.schoolName || 'Ecolisa'}
              </p>
              <p className="text-[10px] text-slate-500 truncate">
                {user.prenom} {user.nom} · {user.role.replace(/_/g, ' ')}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Thème"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="px-2.5 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 text-xs font-bold flex items-center gap-1"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Quitter</span>
            </button>
          </div>
        </div>
      </header>

      {/* Contenu principal selon le rôle */}
      <main className="flex-1">
        {workspace === 'promoter' && <PromoterMobileView activeSection={promoterTab} />}
        {workspace === 'teacher' && <TeacherMobileView activeSection={teacherTab} />}
        {workspace === 'finance' && <FinanceMobileView activeSection={financeTab} />}
      </main>

      {/* Barre de navigation inférieure responsive */}
      <nav className="fixed bottom-0 inset-x-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-t border-slate-200 dark:border-slate-800 safe-bottom">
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
              <NavBtn active={teacherTab === 'attendance'} onClick={() => setTeacherTab('attendance')} icon={UserCheck} label="Assiduité" />
              <NavBtn active={teacherTab === 'grades'} onClick={() => setTeacherTab('grades')} icon={BookOpen} label="Cotes" />
            </>
          )}
          {workspace === 'finance' && (
            <>
              <NavBtn active={financeTab === 'collect'} onClick={() => setFinanceTab('collect')} icon={Wallet} label="Encaisser" />
              <NavBtn active={financeTab === 'history'} onClick={() => setFinanceTab('history')} icon={Receipt} label="Caisse du jour" />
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
    className={`flex flex-col items-center justify-center gap-0.5 px-3 py-1.5 rounded-xl min-w-[68px] transition ${
      active
        ? 'text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/50 font-bold'
        : 'text-slate-500 dark:text-slate-400 font-medium'
    }`}
  >
    <Icon className="w-5 h-5" />
    <span className="text-[10px]">{label}</span>
  </button>
);
