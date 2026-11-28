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
  Menu,
  X,
  Award,
  FolderOpen,
  Shield,
  Globe,
  UserCircle,
  ClipboardList,
} from 'lucide-react';
import {
  discoverLanServer,
  lanLogin,
  lanLogout,
  clearSessionToken,
  setOnUnauthorized,
  getSavedServerUrl,
  LAN_DOMAIN,
  LAN_DOMAIN_URL,
  DiscoveredServer,
  MobileUser,
  SchoolSummary,
} from './lanClient';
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

  // Découverte automatique via domaine local DNS (ecolisa.local) + fallback IP
  const [discovering, setDiscovering] = useState(true);
  const [server, setServer] = useState<DiscoveredServer | null>(null);
  const [manualHost, setManualHost] = useState(() => getSavedServerUrl() || LAN_DOMAIN_URL);
  const [showAdvancedHost, setShowAdvancedHost] = useState(false);

  // Authentification (RAM uniquement — requise à chaque connexion / reconnexion)
  const [user, setUser] = useState<MobileUser | null>(null);
  const [school, setSchool] = useState<SchoolSummary | null>(null);
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');
  const [lockNotice, setLockNotice] = useState('');

  // Menu Hamburger (tiroir latéral)
  const [drawerOpen, setDrawerOpen] = useState(false);

  // Sections actives par rôle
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

  const forceRelogin = useCallback((reason: string) => {
    clearSessionToken();
    setUser(null);
    setPassword('');
    setDrawerOpen(false);
    setLockNotice(reason);
  }, []);

  useEffect(() => {
    setOnUnauthorized(() => {
      forceRelogin('Session expirée. Veuillez vous ré-authentifier.');
    });

    const handleOffline = () => {
      if (user) {
        forceRelogin('Réseau local interrompu. Reconnectez-vous au Wi-Fi puis authentifiez-vous.');
      }
    };

    const handleOnline = () => {
      // Auto-re-détection immédiate dès que le Wi-Fi revient
      runDiscovery();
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
    window.addEventListener('online', handleOnline);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      setOnUnauthorized(null);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [user, forceRelogin]);

  const runDiscovery = useCallback(async (customUrl?: string) => {
    setDiscovering(true);
    setAuthError('');
    const found = await discoverLanServer(customUrl);
    setServer(found);
    if (found) {
      setManualHost(found.baseUrl);
      setShowAdvancedHost(false);
    } else if (customUrl) {
      setAuthError('Serveur Ecolisa introuvable. Vérifiez que le PC Admin est sur le même Wi-Fi.');
    }
    setDiscovering(false);
  }, []);

  useEffect(() => {
    runDiscovery();
  }, [runDiscovery]);

  // Recherche automatique continue (toutes les 8s) tant que le serveur ecolisa.local n'est pas encore trouvé
  useEffect(() => {
    if (user || server || discovering) return;
    const timer = setInterval(() => {
      runDiscovery();
    }, 8000);
    return () => clearInterval(timer);
  }, [user, server, discovering, runDiscovery]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetUrl = server?.baseUrl || manualHost.trim() || LAN_DOMAIN_URL;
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
    setDrawerOpen(false);
    setLockNotice('Vous avez été déconnecté en toute sécurité.');
  };

  // ═══════════════════════════════════════════════════════════════════════════
  // ÉCRAN DE CONNEXION (DOMAINE UNIQUE ecolisa.local + AUTO-DÉTECTION)
  // ═══════════════════════════════════════════════════════════════════════════
  if (!user) {
    return (
      <div
        className="min-h-screen flex flex-col justify-between p-4 safe-top safe-bottom"
        style={{ backgroundColor: 'var(--bg-base)' }}
      >
        <div className="flex items-center justify-between max-w-md w-full mx-auto pt-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-indigo-600 text-white flex items-center justify-center font-black text-sm shadow-md shadow-indigo-600/25">
              EC
            </div>
            <div>
              <h1 className="text-sm font-bold tracking-tight leading-none" style={{ color: 'var(--text-primary)' }}>
                ECOLISA MOBILE
              </h1>
              <p className="text-[11px] flex items-center gap-1 mt-0.5" style={{ color: 'var(--text-muted)' }}>
                <Globe className="w-3 h-3 text-indigo-500" />
                <span>{server?.domain || LAN_DOMAIN}</span>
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
          {/* Bandeau statut connexion automatique DNS local */}
          <div className="eco-card p-3.5 space-y-2.5">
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
                  <p className="text-xs font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                    {discovering
                      ? `Connexion automatique à ${LAN_DOMAIN}...`
                      : server
                      ? `${server.schoolName} · Connecté`
                      : `En attente du serveur ${LAN_DOMAIN}`}
                  </p>
                  <p className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
                    {server
                      ? `Domaine : ${server.domain} (${server.activeSchoolYear?.nom || 'Serveur prêt'})`
                      : 'Placez le téléphone sur le même Wi-Fi / Hotspot que le PC'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => runDiscovery()}
                disabled={discovering}
                className="px-2.5 py-1.5 rounded-lg bg-indigo-500/10 text-xs font-bold text-indigo-600 dark:text-indigo-400 shrink-0"
              >
                Auto
              </button>
            </div>

            {showAdvancedHost ? (
              <div className="flex gap-2 pt-1">
                <input
                  type="text"
                  value={manualHost}
                  onChange={(e) => setManualHost(e.target.value)}
                  placeholder="ecolisa.local ou IP du PC"
                  className="flex-1 px-3 py-2 rounded-lg border text-xs font-mono"
                  style={{ backgroundColor: 'var(--bg-sunken)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
                />
                <button
                  type="button"
                  onClick={() => runDiscovery(manualHost)}
                  className="px-3 py-2 rounded-lg bg-indigo-600 text-white text-xs font-bold"
                >
                  Relier
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setShowAdvancedHost(true)}
                className="text-[11px] font-medium hover:text-indigo-600 flex items-center gap-1"
                style={{ color: 'var(--text-muted)' }}
              >
                <Server className="w-3 h-3" />
                <span>Saisie manuelle (secours)</span>
              </button>
            )}
          </div>

          {/* Formulaire de connexion style Ecolisa Desktop */}
          <form onSubmit={handleLogin} className="eco-card p-5 space-y-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-indigo-600 dark:text-indigo-400">
                <Lock className="w-4 h-4" />
                <span className="text-[11px] font-bold uppercase tracking-wider">Connexion sécurisée</span>
              </div>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Authentifiez-vous avec votre compte Ecolisa (Promoteur, Enseignant ou Comptable).
              </p>
            </div>

            {lockNotice && (
              <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/25 text-amber-700 dark:text-amber-300 text-xs font-medium">
                {lockNotice}
              </div>
            )}

            {authError && (
              <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/25 text-rose-600 dark:text-rose-300 text-xs font-semibold">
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
                  placeholder="ex: prof.kavira@ecolisa.edu"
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
              className="w-full py-3 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-sm shadow-md shadow-indigo-600/20 disabled:opacity-50 transition active:scale-[0.99]"
            >
              {authLoading ? 'Connexion en cours...' : 'Se connecter'}
            </button>
          </form>
        </div>

        <div className="max-w-md w-full mx-auto text-center pb-2">
          <p className="text-[11px] flex items-center justify-center gap-1.5" style={{ color: 'var(--text-muted)' }}>
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
            <span>Domaine local automatique · Session éphémère sécurisée</span>
          </p>
        </div>
      </div>
    );
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // ESPACE AUTHENTIFIÉ AVEC MENU HAMBURGER + NAVIGATION BASSE
  // ═══════════════════════════════════════════════════════════════════════════
  const workspace = resolveWorkspace(user.role);

  const teacherMenuItems: Array<{ id: TeacherSection; label: string; icon: React.FC<{ className?: string }> }> = [
    { id: 'dashboard', label: 'Tableau de bord', icon: LayoutDashboard },
    { id: 'evaluations', label: 'Évaluations', icon: ClipboardList },
    { id: 'attendance', label: 'Registre de présence', icon: UserCheck },
    { id: 'grades', label: 'Grille de cotes EPST', icon: BookOpen },
    { id: 'documents', label: 'Documents & Fiches', icon: FolderOpen },
    { id: 'profile', label: 'Mon profil enseignant', icon: UserCircle },
    { id: 'permissions', label: 'Mes autorisations', icon: Shield },
  ];

  return (
    <div className="min-h-screen flex flex-col" style={{ backgroundColor: 'var(--bg-base)' }}>
      {/* En-tête fixe style Ecolisa Desktop */}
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
            <span className="hidden sm:inline-flex items-center gap-1 px-2 py-1 rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-[10px] font-semibold">
              <Wifi className="w-3 h-3" />
              {server?.domain || LAN_DOMAIN}
            </span>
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
                  <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center font-black text-xs">
                    EC
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-black text-slate-900 dark:text-white truncate">
                      {user.prenom} {user.nom}
                    </p>
                    <p className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400">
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

              <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200/70 dark:border-emerald-900 flex items-center gap-2 text-[11px] text-emerald-700 dark:text-emerald-300 font-semibold">
                <Wifi className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Connecté · {server?.domain || LAN_DOMAIN}</span>
              </div>

              {/* Navigation par rôle dans le menu hamburger */}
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
                        className={`w-full px-3 py-2.5 rounded-xl flex items-center gap-3 text-xs font-bold transition ${
                          active
                            ? 'bg-indigo-600 text-white shadow-sm'
                            : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}

                {workspace === 'promoter' && (
                  <>
                    {(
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
                          className={`w-full px-3 py-2.5 rounded-xl flex items-center gap-3 text-xs font-bold transition ${
                            active
                              ? 'bg-indigo-600 text-white shadow-sm'
                              : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                          }`}
                        >
                          <Icon className="w-4 h-4 shrink-0" />
                          <span>{item.label}</span>
                        </button>
                      );
                    })}
                  </>
                )}

                {workspace === 'finance' && (
                  <>
                    {(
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
                          className={`w-full px-3 py-2.5 rounded-xl flex items-center gap-3 text-xs font-bold transition ${
                            active
                              ? 'bg-indigo-600 text-white shadow-sm'
                              : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                          }`}
                        >
                          <Icon className="w-4 h-4 shrink-0" />
                          <span>{item.label}</span>
                        </button>
                      );
                    })}
                  </>
                )}
              </div>
            </div>

            <div className="p-4 border-t border-slate-100 dark:border-slate-800 space-y-2">
              <button
                type="button"
                onClick={handleLogout}
                className="w-full py-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 text-xs font-bold flex items-center justify-center gap-2"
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
          />
        )}
        {workspace === 'finance' && <FinanceMobileView activeSection={financeTab} />}
      </main>

      {/* Barre de navigation inférieure style Ecolisa */}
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
