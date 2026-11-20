import React, { useState, useEffect } from 'react';
import { TitleBar } from './components/layout/TitleBar';
import { Sidebar } from './components/layout/Sidebar';
import { Navbar } from './components/layout/Navbar';
import { ExecutiveDashboard } from './components/dashboard/ExecutiveDashboard';
import { TeacherDashboard } from './components/dashboard/TeacherDashboard';
import { HierarchicalRoleDashboard } from './components/dashboard/HierarchicalRoleDashboard';
import { AcademicManager } from './components/academic/AcademicManager';
import { FinanceManager } from './components/finance/FinanceManager';
import { DocumentEngine } from './components/documents/DocumentEngine';
import { LicenseSyncManager } from './components/system/LicenseSyncManager';
import { OnboardingWizard, SchoolConfig } from './components/onboarding/OnboardingWizard';
import { SettingsManager } from './components/settings/SettingsManager';
import { TeacherManager } from './components/administration/TeacherManager';
import { UsersManager } from './components/administration/UsersManager';
import { AuditLogViewer } from './components/administration/AuditLogViewer';
import { CongesAbsencesManager } from './components/administration/CongesAbsencesManager';
import { PointagePresencesManager } from './components/attendance/PointagePresencesManager';
import { LoginScreen } from './components/auth/LoginScreen';
import { AccountSwitcherModal } from './components/auth/AccountSwitcherModal';
import { ToastContainer } from './components/common/ToastNotification';
import { SplashScreen } from './components/common/SplashScreen';
import { RôleSystème } from './types';
import { OfflineStorageService } from './services/offlineStorage';
import { LocalDatabaseService, UserSession } from './services/localDatabase';
import { hasTabAccess, getDefaultTabForRole } from './utils/permissions';
import { useThemeConfig } from './hooks/useThemeConfig';
import { useSchoolConfig } from './hooks/useSchoolConfig';
import { useAdaptiveResolution } from './hooks/useAdaptiveResolution';
import { EquipmentManager } from './components/equipment/EquipmentManager';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { ShieldAlert, Clock } from 'lucide-react';

// ─── Placeholder pour les modules en développement ───────────────────────────
const ComingSoonModule: React.FC<{ title: string; description: string }> = ({
  title, description,
}) => (
  <div className="flex flex-col items-center justify-center min-h-[60vh] text-center px-8 animate-fade-in select-none">
    <div
      className="w-14 h-14 rounded-none flex items-center justify-center text-indigo-500 mb-4 shadow-2xs border border-indigo-500/25 bg-indigo-500/10"
    >
      <Clock className="w-7 h-7 stroke-[1.8]" />
    </div>
    <h2 className="text-lg font-semibold mb-1.5" style={{ color: 'var(--text-primary)' }}>{title}</h2>
    <p className="text-xs max-w-sm leading-relaxed mb-5" style={{ color: 'var(--text-muted)' }}>{description}</p>
    <div className="flex items-center gap-2 px-2.5 py-1 rounded-none text-xs font-semibold bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20">
      <span className="w-1.5 h-1.5 rounded-none bg-indigo-500" />
      <span>Module en cours de déploiement</span>
    </div>
  </div>
);

// ─── Banner pour Accès Restreint ──────────────────────────────────────────────
const AccessDeniedBanner: React.FC<{ role: RôleSystème; onFallback: () => void }> = ({ role, onFallback }) => (
  <div className="flex flex-col items-center justify-center min-h-[60vh] text-center px-8 animate-fade-in select-none">
    <div className="w-14 h-14 rounded-none bg-rose-500/10 text-rose-500 border border-rose-500/25 flex items-center justify-center mb-4 shadow-2xs">
      <ShieldAlert className="w-7 h-7 stroke-[2]" />
    </div>
    <h2 className="text-lg font-semibold mb-1.5 text-rose-600 dark:text-rose-400">Accès Restreint pour ce Rôle</h2>
    <p className="text-xs max-w-md leading-relaxed mb-5" style={{ color: 'var(--text-muted)' }}>
      Votre session active est restreinte au profil <span className="font-semibold text-indigo-600 dark:text-indigo-400">{role}</span>. Ce module requiert une élévation de privilèges.
    </p>
    <button
      onClick={onFallback}
      className="h-8 px-4 rounded-none bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs transition-colors shadow-2xs cursor-pointer"
    >
      Retourner à mon Tableau de Bord
    </button>
  </div>
);

export function App() {
  const [activeTab, setActiveTab] = useState<string>('dashboard');
  const [userRole, setUserRole] = useState<RôleSystème>('PROMOTEUR_ADMIN');
  const [activeSchoolYear, setActiveSchoolYear] = useState<string>('2025–2026');
  const [isOnline, setIsOnline] = useState<boolean>(true);

  // Verification dynamique de permission d'onglet
  useEffect(() => {
    if (!hasTabAccess(userRole, activeTab)) {
      const fallback = getDefaultTabForRole(userRole);
      setActiveTab(fallback);
    }
  }, [userRole, activeTab]);

  // Auth & Onboarding State
  const [isOnboardingCompleted, setIsOnboardingCompleted] = useState<boolean>(false);
  const [currentUser, setCurrentUser] = useState<UserSession | null>(null);
  const [lockedUser, setLockedUser] = useState<UserSession | null>(null); // Dernier utilisateur verrouillé
  const [showOnboardingModal, setShowOnboardingModal] = useState<boolean>(false);
  const [isAccountSwitcherOpen, setIsAccountSwitcherOpen] = useState<boolean>(false);
  const [appLoading, setAppLoading] = useState<boolean>(true);
  const [splashConfig, setSplashConfig] = useState<SchoolConfig | null>(null);

  // Apparence persistée dans app_settings (thème, accent, densité, police...).
  // Le hook applique les variables CSS sur :root et gère appearance === 'system'
  // via matchMedia('(prefers-color-scheme: dark)') + l'événement 'ecolisa:config:change'.
  const { resolvedTheme: theme, toggleTheme } = useThemeConfig();
  const { appSettings } = useSchoolConfig();
  const { isCompact, category: resCategory } = useAdaptiveResolution();

  // Chargement initial depuis SQLite via IPC
  useEffect(() => {
    // Garde-fou absolu : si après 2.5s l'app est encore en loading, débloquer sans faute
    const forceUnlockTimer = setTimeout(() => {
      setAppLoading(false);
    }, 2500);

    const initApp = async () => {
      try {
        await LocalDatabaseService.init();

        // Lire l'onboarding depuis SQLite
        const onboardingDone = await LocalDatabaseService.getConfig('onboarding_completed');
        setIsOnboardingCompleted(!!onboardingDone);

        // Restaurer l'année scolaire active depuis la config établissement
        const savedConfig = await LocalDatabaseService.getConfig('school_config');
        if (savedConfig) {
          setSplashConfig(savedConfig);
          if (savedConfig.activeSchoolYear) {
            setActiveSchoolYear(savedConfig.activeSchoolYear);
          }
        }

        // RE-AUTHENTIFICATION OBLIGATOIRE à chaque lancement.
        await LocalDatabaseService.logout();

        // Sauvegarde automatique si configurée et intervalle dépassé
        try {
          await LocalDatabaseService.maybeAutoBackup();
        } catch (e) {
          console.warn('[App] Auto-backup échoué :', e);
        }
      } catch (err) {
        console.error('[App] Erreur lors de l\'initialisation :', err);
      } finally {
        // Sécurité maximale : débloquer l'écran de chargement quoi qu'il arrive
        setTimeout(() => {
          setAppLoading(false);
        }, 800);
      }
    };

    initApp();

    return () => clearTimeout(forceUnlockTimer);
  }, []);

  const handleSplashLoaded = React.useCallback(() => {
    setAppLoading(false);
  }, []);

  const [pendingQueueCount] = useState<number>(
    OfflineStorageService.getPendingQueue().length
  );

  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(false);

  // Déclencheur pour ouvrir le formulaire d'inscription depuis le dashboard
  const [registrationRequest, setRegistrationRequest] = useState<number>(0);

  const toggleSidebar = () => {
    setIsSidebarCollapsed(prev => !prev);
  };

  // Auto-collapse sidebar sur fenêtres compactes / écrans restreints pour préserver l'espace de travail
  useEffect(() => {
    if (isCompact) {
      setIsSidebarCollapsed(true);
    }
  }, [isCompact]);

  // Applique les préférences utilisateur connecté (onglet par défaut, sidebar, listes compactes)
  useEffect(() => {
    if (!currentUser || !appSettings?.userPreferences) return;
    const prefs = appSettings.userPreferences[currentUser.id];
    if (!prefs) return;

    setIsSidebarCollapsed(prefs.sidebarCollapsed ?? false);

    if (prefs.compactLists) {
      document.body.dataset.listsCompact = 'true';
    } else {
      delete document.body.dataset.listsCompact;
    }
  }, [appSettings, currentUser]);

  const handleCompleteOnboarding = async (config: SchoolConfig) => {
    try {
      // 1. Persister la config établissement dans SQLite (unique source de vérité)
      await LocalDatabaseService.setConfig('onboarding_completed', true);
      await LocalDatabaseService.setConfig('school_config', config);

      // 2. Synchroniser l'année scolaire active dans l'état de l'app
      if (config.activeSchoolYear) {
        setActiveSchoolYear(config.activeSchoolYear);
      }

      // 3. Créer l'année scolaire dans SQLite si elle n'existe pas encore
      try {
        const existingYears = await LocalDatabaseService.getSchoolYears();
        const nomAnnee = config.activeSchoolYear || '2025–2026';
        // Chercher par le champ "nom" (type canonique AnneeScolaireConfig)
        const alreadyExists = existingYears.some(y => y.nom === nomAnnee);
        if (!alreadyExists) {
          const yearParts = nomAnnee.split(/[–-]/);
          const startYear = yearParts[0]?.trim() || new Date().getFullYear().toString();
          const endYear   = yearParts[1]?.trim() || String(parseInt(startYear) + 1);
          await LocalDatabaseService.addSchoolYear({
            id:               `sy_${Date.now()}`,
            nom:              nomAnnee,
            statut:           'EN_COURS',
            debut:            `${startYear}-09-01`,
            fin:              `${endYear}-06-30`,
            nombreElevesTotal: 0,
            fraisInscription:  0,
            fraisConnexion:    0,
            fraisReinscription: 0,
            fraisCarte:        0,
            fraisAnnexes:      [],
            cycles:            [],
            salles:            [],
            semestres:         [],
            periodes:          [],
          });
        } else {
          // S'assurer que l'année existante est marquée EN_COURS
          const target = existingYears.find(y => y.nom === nomAnnee);
          if (target && target.statut !== 'EN_COURS') {
            await LocalDatabaseService.updateSchoolYear(target.id, { statut: 'EN_COURS' });
          }
        }
      } catch (e) {
        console.warn('[Onboarding] Impossible de créer l\'année scolaire :', e);
      }
    } catch (err) {
      console.error('[Onboarding] Erreur dans handleCompleteOnboarding:', err);
    } finally {
      setIsOnboardingCompleted(true);
      setShowOnboardingModal(false);
    }
  };

  const handleLoginSuccess = async (user: UserSession) => {
    await LocalDatabaseService.setCurrentUser(user);
    setCurrentUser(user);
    setLockedUser(null); // Effacer le verrouillage une fois authentifié
    setUserRole(user.role);

    const prefs = appSettings?.userPreferences?.[user.id];
    const targetTab = prefs?.defaultTab && hasTabAccess(user.role, prefs.defaultTab)
      ? prefs.defaultTab
      : getDefaultTabForRole(user.role);
    setActiveTab(targetTab);

    setIsSidebarCollapsed(prefs?.sidebarCollapsed ?? false);
  };

  const handleLogout = async () => {
    // Mémoriser le dernier utilisateur pour l'écran de verrouillage rapide
    if (currentUser) setLockedUser(currentUser);
    // Journaliser le verrouillage avant d'effacer la session
    try {
      await LocalDatabaseService.logAction('DECONNEXION', 'SYSTEME', undefined, undefined, {
        role: userRole,
        action: 'Verrouillage de session',
        timestamp: new Date().toISOString(),
      });
    } catch {}
    await LocalDatabaseService.logout();
    setCurrentUser(null);
    setIsAccountSwitcherOpen(false);
  };

  const handleResetAndReconfigure = async () => {
    if (window.confirm('Etes-vous sur de vouloir reinitialiser la base de donnees et relancer la configuration initiale ?')) {
      await LocalDatabaseService.resetDatabase();
      setCurrentUser(null);
      setIsOnboardingCompleted(false);
      setShowOnboardingModal(true);
    }
  };

  // Écran de chargement ultra-moderne au lancement de l'application
  if (appLoading) {
    return (
      <div className={`h-screen w-screen overflow-hidden flex flex-col font-sans select-none ${theme}`}>
        <TitleBar isOnline={isOnline} />
        <SplashScreen
          isDarkMode={theme === 'dark'}
          schoolConfig={splashConfig}
          onLoaded={handleSplashLoaded}
        />
      </div>
    );
  }

  const renderContent = () => {
    switch (activeTab) {
      case 'dashboard':
        if (userRole === 'ENSEIGNANT' || userRole === 'TITULAIRE') {
          return (
            <TeacherDashboard
              activeSchoolYear={activeSchoolYear}
              onNavigate={setActiveTab}
            />
          );
        }
        if (
          userRole === 'DIRECTEUR_ETUDES' ||
          userRole === 'DIRECTEUR_DISCIPLINE' ||
          userRole === 'CENSEUR' ||
          userRole === 'SECRETAIRE'
        ) {
          return (
            <HierarchicalRoleDashboard
              userRole={userRole}
              activeSchoolYear={activeSchoolYear}
              onNavigate={setActiveTab}
            />
          );
        }
        return (
          <ExecutiveDashboard
            activeSchoolYear={activeSchoolYear}
            onNavigate={setActiveTab}
            onOpenRegistration={() => { setActiveTab('students'); setRegistrationRequest(n => n + 1); }}
            userRole={userRole}
          />
        );

      // ── Gestion Pédagogies ──
      case 'students':
      case 'apprenants':
      case 'years':
      case 'schedule':
      case 'grades':
      case 'examens':
      case 'deliberation':
      case 'classes':
      case 'subjects':
        return <AcademicManager activeSchoolYear={activeSchoolYear} activeSubTab={activeTab} registrationRequest={registrationRequest} />;

      // ── Finances & Caisse ──
      case 'invoices':
      case 'cash':
      case 'payroll':
      case 'expenses':
      case 'fees':
      case 'accounting':
      case 'reports':
      case 'analytics':
        return hasTabAccess(userRole, activeTab)
          ? <FinanceManager activeSchoolYear={activeSchoolYear} activeSubTab={activeTab} />
          : <AccessDeniedBanner role={userRole} onFallback={() => setActiveTab(getDefaultTabForRole(userRole))} />;

      // ── Administration ──
      case 'discipline':
        return <ComingSoonModule title="Discipline & Conduite" description="Registre des retenues, avertissements et cahier de liaison numérique." />;
      case 'teachers':
        return hasTabAccess(userRole, 'teachers')
          ? <TeacherManager activeSchoolYear={activeSchoolYear} targetCategory="ENSEIGNANT" />
          : <AccessDeniedBanner role={userRole} onFallback={() => setActiveTab(getDefaultTabForRole(userRole))} />;
      case 'hr':
        return hasTabAccess(userRole, 'hr')
          ? <TeacherManager activeSchoolYear={activeSchoolYear} targetCategory="STAFF" />
          : <AccessDeniedBanner role={userRole} onFallback={() => setActiveTab(getDefaultTabForRole(userRole))} />;
      case 'users':
        return hasTabAccess(userRole, 'users')
          ? <div className="p-6 animate-fade-in"><UsersManager /></div>
          : <AccessDeniedBanner role={userRole} onFallback={() => setActiveTab(getDefaultTabForRole(userRole))} />;
      case 'audit':
        return hasTabAccess(userRole, 'audit')
          ? <div className="p-6 animate-fade-in"><AuditLogViewer /></div>
          : <AccessDeniedBanner role={userRole} onFallback={() => setActiveTab(getDefaultTabForRole(userRole))} />;
      case 'leaves':
        return hasTabAccess(userRole, 'leaves')
          ? <CongesAbsencesManager activeSchoolYear={activeSchoolYear} />
          : <AccessDeniedBanner role={userRole} onFallback={() => setActiveTab(getDefaultTabForRole(userRole))} />;
      case 'pointage':
        return hasTabAccess(userRole, 'pointage')
          ? <PointagePresencesManager activeSchoolYear={activeSchoolYear} currentUser={currentUser} />
          : <AccessDeniedBanner role={userRole} onFallback={() => setActiveTab(getDefaultTabForRole(userRole))} />;
      // ── Vie Scolaire ──
      case 'infirmerie':
        return <ComingSoonModule title="Santé & Infirmerie Scolaire" description="Registre de passage à l'infirmerie, fiches médicales et urgences." />;
      case 'cantine':
        return <ComingSoonModule title="Cantine & Garderie" description="Inscriptions, menus et contrôle de passage." />;
      case 'ressources':
        return <EquipmentManager />;
      case 'transport':
        return <ComingSoonModule title="Transport Scolaire & Lignes" description="Gestion des circuits, lignes de bus, chauffeurs et arrêts." />;
      case 'library':
        return <ComingSoonModule title="Bibliothèque & CDI" description="Catalogue d'ouvrages, gestion des prêts et retours." />;

      // ── System & Administration ──
      case 'documents':
        return hasTabAccess(userRole, 'documents')
          ? <DocumentEngine />
          : <AccessDeniedBanner role={userRole} onFallback={() => setActiveTab(getDefaultTabForRole(userRole))} />;
      case 'messages':
        return <ComingSoonModule title="Messagerie & Communications" description="Communication sécurisée entre équipes pédagogiques, administratives et parents." />;
      case 'license':
        return hasTabAccess(userRole, 'license')
          ? <LicenseSyncManager />
          : <AccessDeniedBanner role={userRole} onFallback={() => setActiveTab(getDefaultTabForRole(userRole))} />;
      case 'settings':
        return hasTabAccess(userRole, 'settings')
          ? <SettingsManager onOpenOnboarding={() => setShowOnboardingModal(true)} />
          : <AccessDeniedBanner role={userRole} onFallback={() => setActiveTab(getDefaultTabForRole(userRole))} />;

      default:
        return (userRole === 'ENSEIGNANT' || userRole === 'TITULAIRE') ? (
          <TeacherDashboard
            activeSchoolYear={activeSchoolYear}
            onNavigate={setActiveTab}
          />
        ) : (
          <ExecutiveDashboard
            activeSchoolYear={activeSchoolYear}
            onNavigate={setActiveTab}
            onOpenRegistration={() => { setActiveTab('students'); setRegistrationRequest(n => n + 1); }}
            userRole={userRole}
          />
        );
    }
  };

  // PHASES DE RENDU :
  // 1. Si Onboarding pas encore effectué ou réinitialisé -> Afficher l'Onboarding Principal
  if (!isOnboardingCompleted || showOnboardingModal) {
    return (
      <div className={`h-screen w-screen overflow-hidden flex flex-col font-sans select-none ${theme}`}>
        <TitleBar isOnline={isOnline} />
        <div className="flex-1 w-full min-h-0 flex flex-col">
          <OnboardingWizard
            onComplete={handleCompleteOnboarding}
            onSkip={isOnboardingCompleted ? () => setShowOnboardingModal(false) : undefined}
            isDarkMode={theme === 'dark'}
            toggleTheme={toggleTheme}
          />
        </div>
      </div>
    );
  }

  // 2. Si non authentifié -> Afficher l'Écran de Connexion ou de Verrouillage
  if (!currentUser) {
    return (
      <div className={`h-screen w-screen overflow-hidden flex flex-col font-sans select-none ${theme}`}>
        <TitleBar isOnline={isOnline} />
        <LoginScreen
          onLoginSuccess={handleLoginSuccess}
          onResetAndReconfigure={handleResetAndReconfigure}
          isDarkMode={theme === 'dark'}
          toggleTheme={toggleTheme}
          lockedUser={lockedUser ?? undefined}
        />
      </div>
    );
  }

  // 3. Authentification Réussie -> Accès à l'Application Complète
  return (
    <div className={`h-screen w-screen overflow-hidden flex flex-col font-sans select-none ${theme}`}>

      {/* Barre de titre frameless Electron */}
      <TitleBar isOnline={isOnline} />

      {/* Conteneur principal sous la TitleBar (Menu latéral FIXE + Zone de travail) */}
      <div className="flex-1 flex min-h-0 relative">

        {/* Sidebar FIXE */}
        <Sidebar
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          userRole={userRole}
          isOnline={isOnline}
          isCollapsed={isSidebarCollapsed}
          toggleSidebar={toggleSidebar}
          isDarkMode={theme === 'dark'}
          toggleTheme={toggleTheme}
          onOpenAccountSwitcher={() => setIsAccountSwitcherOpen(true)}
        />

        {/* Colonne de droite : Header FIXE + Zone de contenu défilante */}
        <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden" style={{ background: 'var(--bg-base)' }}>

          {/* Navbar FIXE */}
          <Navbar
            userRole={userRole}
            setUserRole={setUserRole}
            activeSchoolYear={activeSchoolYear}
            setActiveSchoolYear={setActiveSchoolYear}
            isOnline={isOnline}
            setIsOnline={setIsOnline}
            pendingQueueCount={pendingQueueCount}
            onOpenOnboarding={() => setShowOnboardingModal(true)}
            activeTab={activeTab}
            onNavigate={setActiveTab}
            isDarkMode={theme === 'dark'}
            toggleTheme={toggleTheme}
            isSidebarCollapsed={isSidebarCollapsed}
            toggleSidebar={toggleSidebar}
            onLogout={handleLogout}
            onOpenAccountSwitcher={() => setIsAccountSwitcherOpen(true)}
          />

          {/* Zone de contenu principale */}
          <main className="flex-1 overflow-y-auto overflow-x-auto min-w-0 p-3 sm:p-4" style={{ background: 'var(--bg-base)' }}>
            <div key={activeTab} className="animate-fade-in w-full min-w-0">
              <ErrorBoundary key={activeTab}>
                {renderContent()}
              </ErrorBoundary>
            </div>
          </main>
        </div>
      </div>
      <AccountSwitcherModal
        isOpen={isAccountSwitcherOpen}
        onClose={() => setIsAccountSwitcherOpen(false)}
        currentUser={currentUser}
        onSwitchUser={handleLoginSuccess}
      />
      <ToastContainer />
    </div>
  );
}

export default App;
