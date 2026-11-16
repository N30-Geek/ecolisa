import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  Lock, Mail, ShieldCheck, ArrowRight, School, RefreshCw, Eye, EyeOff,
  Sun, Moon, AlertCircle, Sparkles, BadgeCheck, Shield, ChevronRight,
  UserCircle2, X, User, Users, Crown, Key, KeyRound, Building2, CheckCircle2,
  Search, GraduationCap, Wallet, UserCheck, Phone, ArrowLeft, Laptop, Monitor
} from 'lucide-react';
import { RôleSystème, UserAccount, WorkstationAssignment, WorkstationMode } from '../../types';
import { LocalDatabaseService, UserSession } from '../../services/localDatabase';
import { SchoolConfig } from '../onboarding/OnboardingWizard';
import { normalizeAccessCycle, canAccessMaternelleAndPrimaire, expandMaternellePrimaireScope } from '../../utils/permissions';
import { WorkstationAssignModal } from './WorkstationAssignModal';

interface LoginScreenProps {
  onLoginSuccess: (user: UserSession) => void;
  onResetAndReconfigure: () => void;
  isDarkMode?: boolean;
  toggleTheme?: () => void;
  lockedUser?: UserSession; // Utilisateur dont la session vient d'être verrouillée
}

const ROLE_LABELS: Record<RôleSystème, string> = {
  PROMOTEUR_ADMIN:      'Promoteur / Admin',
  PREFET_DIRECTEUR:     'Préfet des Études',
  DIRECTEUR_ECOLE:      'Directeur d’école (P/M)',
  DIRECTEUR_ETUDES:     'Dir. des Études',
  DIRECTEUR_DISCIPLINE: 'Dir. de Discipline',
  COMPTABLE:            'Comptable Intendant',
  SECRETAIRE:           'Secrétariat',
  INTENDANT:            'Intendant Financier',
  CENSEUR:              'Censeur des Études',
  TITULAIRE:            'Enseignant Titulaire',
  ENSEIGNANT:           'Professeur / Enseignant',
  PARENT_ELEVE:         'Parent & Élève',
};

export const DIRECTION_ROLES: RôleSystème[] = [
  'PROMOTEUR_ADMIN',
  'PREFET_DIRECTEUR',
  'DIRECTEUR_ECOLE',
  'DIRECTEUR_ETUDES',
  'DIRECTEUR_DISCIPLINE',
  'CENSEUR',
  'SECRETAIRE',
];

const ROLE_COLORS: Record<RôleSystème, string> = {
  PROMOTEUR_ADMIN:      'from-violet-600 to-purple-700 text-white',
  PREFET_DIRECTEUR:     'from-indigo-600 to-blue-700 text-white',
  DIRECTEUR_ECOLE:      'from-blue-600 to-sky-700 text-white',
  DIRECTEUR_ETUDES:     'from-blue-600 to-cyan-700 text-white',
  DIRECTEUR_DISCIPLINE: 'from-amber-600 to-orange-700 text-white',
  COMPTABLE:            'from-emerald-600 to-teal-700 text-white',
  SECRETAIRE:           'from-pink-600 to-rose-700 text-white',
  INTENDANT:            'from-teal-600 to-emerald-700 text-white',
  CENSEUR:              'from-slate-600 to-slate-800 text-white',
  TITULAIRE:            'from-sky-600 to-indigo-700 text-white',
  ENSEIGNANT:           'from-teal-600 to-cyan-700 text-white',
  PARENT_ELEVE:         'from-rose-500 to-pink-700 text-white',
};

type CategoryFilter = 'ALL' | 'DIRECTION' | 'PEDAGOGIE' | 'FINANCES' | 'PARENTS' | 'MANUAL';
type LoginCycle = 'MATERNELLE' | 'PRIMAIRE' | 'SECONDAIRE';

const LOGIN_CYCLES: { id: LoginCycle; label: string; description: string; icon: React.ElementType; color: string }[] = [
  { id: 'MATERNELLE', label: 'Maternelle', description: 'Personnel administratif et pédagogique du cycle maternel', icon: UserCheck, color: 'from-pink-500 to-rose-500' },
  { id: 'PRIMAIRE', label: 'Primaire', description: 'Direction, instituteurs, secrétariat et comptabilité du primaire', icon: GraduationCap, color: 'from-sky-500 to-blue-600' },
  { id: 'SECONDAIRE', label: 'Secondaire', description: 'CTEB, Humanités, options et administration secondaire', icon: Building2, color: 'from-indigo-500 to-violet-600' },
];

export const LoginScreen: React.FC<LoginScreenProps> = ({
  onLoginSuccess,
  onResetAndReconfigure,
  isDarkMode = false,
  toggleTheme,
  lockedUser,
}) => {
  const [schoolConfig, setSchoolConfig] = useState<SchoolConfig | null>(null);
  const [standardProfiles, setStandardProfiles] = useState<UserAccount[]>([]);
  const [adminUser, setAdminUser]               = useState<UserAccount | null>(null);
  const [loadingProfiles, setLoadingProfiles]   = useState(true);

  // Signalisation & Attribution du Poste de Travail
  const [workstationAssignment, setWorkstationAssignment] = useState<WorkstationAssignment | null>(() => {
    try {
      const cached = localStorage.getItem('ecolisa_workstation_assignment');
      return cached ? JSON.parse(cached) : null;
    } catch {
      return null;
    }
  });
  const [isAssignModalOpen, setIsAssignModalOpen] = useState(false);
  const [isDirectionOverrideMode, setIsDirectionOverrideMode] = useState(false);

  // Mode "Verrouillage Rapide"
  const isLockScreen = !!lockedUser;

  const [activeCategory, setActiveCategory] = useState<CategoryFilter>('ALL');
  const [selectedCycle, setSelectedCycle] = useState<LoginCycle | null>(null);
  const [searchQuery, setSearchQuery]       = useState('');

  const [selectedUser, setSelectedUser] = useState<UserAccount | null>(null);
  const [identifier, setIdentifier]     = useState('');
  const [password, setPassword]         = useState('');
  const [pinCode, setPinCode]           = useState('');
  const [authMethod, setAuthMethod]     = useState<'PASSWORD' | 'PIN'>('PASSWORD');
  const [isAdminMode, setIsAdminMode]   = useState(false);

  const [showPassword, setShowPassword] = useState(false);
  const [showPinCode, setShowPinCode]   = useState(false);
  const [errorMsg, setErrorMsg]         = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showForm, setShowForm]         = useState(isLockScreen);

  // Références d'accessibilité & auto-tabulation entre champs
  const identifierInputRef = useRef<HTMLInputElement>(null);
  const passwordInputRef = useRef<HTMLInputElement>(null);
  const pinInputRef = useRef<HTMLInputElement>(null);

  // Auto-focus fluide à l'ouverture du formulaire
  useEffect(() => {
    if (showForm) {
      const timer = setTimeout(() => {
        if (!identifier.trim()) {
          identifierInputRef.current?.focus();
          identifierInputRef.current?.select();
        } else if (authMethod === 'PIN') {
          pinInputRef.current?.focus();
          pinInputRef.current?.select();
        } else {
          passwordInputRef.current?.focus();
          passwordInputRef.current?.select();
        }
      }, 50);
      return () => clearTimeout(timer);
    }
  }, [showForm, authMethod, identifier]);

  const GENERIC_AUTH_ERROR = 'Identifiants incorrects. Vérifiez votre identifiant et votre mot de passe.';

  useEffect(() => {
    // Charger config école depuis SQLite (source de vérité)
    LocalDatabaseService.getConfig('school_config').then((cfg: any) => {
      if (cfg) setSchoolConfig(cfg);
    });

    // Charger l'attribution du poste depuis SQLite
    LocalDatabaseService.getConfig('workstation_assignment').then((assign: any) => {
      if (assign) {
        setWorkstationAssignment(assign);
        localStorage.setItem('ecolisa_workstation_assignment', JSON.stringify(assign));
      }
    });

    // Charger les comptes utilisateurs réels
    LocalDatabaseService.getUsers().then((users) => {
      const activeUsers = (users || []).filter(u => u.statut !== 'SUSPENDU');
      const admin = activeUsers.find(u => u.role === 'PROMOTEUR_ADMIN') || null;
      const standard = activeUsers.filter(u => u.role !== 'PROMOTEUR_ADMIN');
      setAdminUser(admin);
      setStandardProfiles(standard);

      // Si le poste est dédié à un utilisateur spécifique et non en lock-screen
      const currentAssign = (function() {
        try {
          const cached = localStorage.getItem('ecolisa_workstation_assignment');
          return cached ? JSON.parse(cached) : null;
        } catch { return null; }
      })();

      if (!lockedUser && currentAssign?.mode === 'DEDICATED_USER' && currentAssign?.assignedUserId) {
        const dedicated = activeUsers.find(u => u.id === currentAssign.assignedUserId);
        if (dedicated) {
          setSelectedUser(dedicated);
          setIdentifier(dedicated.email || dedicated.usernameGenerated || dedicated.id);
          setShowForm(true);
          if (dedicated.cyclesAssignes && dedicated.cyclesAssignes.length > 0) {
            setSelectedCycle(normalizeAccessCycle(dedicated.cyclesAssignes[0]) as LoginCycle);
          }
        }
      }

      // En mode lock-screen, pré-sélectionner automatiquement le dernier utilisateur
      if (lockedUser) {
        const match = activeUsers.find(u =>
          u.id === lockedUser.id ||
          (u.email && lockedUser.email && u.email.toLowerCase() === lockedUser.email.toLowerCase())
        );
        if (match) {
          setSelectedUser(match);
          setIdentifier(match.email || match.usernameGenerated || match.id);
        } else {
          setIdentifier(lockedUser.email || '');
        }
      }

      setLoadingProfiles(false);
    }).catch(() => setLoadingProfiles(false));
  }, [lockedUser]);

  const allUsers = useMemo(() => {
    return [adminUser, ...standardProfiles].filter(Boolean) as UserAccount[];
  }, [adminUser, standardProfiles]);

  const handleSaveWorkstationAssignment = useCallback(async (assignment: WorkstationAssignment) => {
    await LocalDatabaseService.setConfig('workstation_assignment', assignment);
    localStorage.setItem('ecolisa_workstation_assignment', JSON.stringify(assignment));
    setWorkstationAssignment(assignment);
    setIsAssignModalOpen(false);

    if (assignment.mode === 'DEDICATED_USER' && assignment.assignedUserId) {
      const target = allUsers.find(u => u.id === assignment.assignedUserId);
      if (target) {
        setSelectedUser(target);
        setIdentifier(target.email || target.usernameGenerated || target.id);
        setShowForm(true);
        setIsDirectionOverrideMode(false);
        if (target.cyclesAssignes && target.cyclesAssignes.length > 0) {
          setSelectedCycle(normalizeAccessCycle(target.cyclesAssignes[0]) as LoginCycle);
        }
      }
    } else if (assignment.mode === 'DIRECTION_ONLY') {
      setIsDirectionOverrideMode(false);
      setActiveCategory('DIRECTION');
      setShowForm(false);
      setSelectedUser(null);
    } else {
      setIsDirectionOverrideMode(false);
      setShowForm(false);
      setSelectedUser(null);
    }
  }, [allUsers]);

  const handleSelectStandardUser = useCallback((profile: UserAccount) => {
    setSelectedUser(profile);
    setIdentifier(profile.email || profile.usernameGenerated || profile.id);
    setPassword('');
    setPinCode('');
    setAuthMethod('PASSWORD');
    setIsAdminMode(false);
    setShowForm(true);
    setErrorMsg(null);
  }, []);

  const handleOpenAdminLogin = useCallback(() => {
    setSelectedUser(adminUser);
    setIdentifier(adminUser?.email || 'admin@ecolisa.cd');
    setPassword('');
    setPinCode('');
    setAuthMethod('PASSWORD');
    setIsAdminMode(true);
    setShowForm(true);
    setErrorMsg(null);
  }, [adminUser]);

  const handleOpenManualLogin = useCallback(() => {
    setSelectedUser(null);
    setIdentifier('');
    setPassword('');
    setPinCode('');
    setAuthMethod('PASSWORD');
    setIsAdminMode(false);
    setShowForm(true);
    setErrorMsg(null);
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const targetIdentifier = identifier.trim();

    if (!targetIdentifier) {
      setErrorMsg('Veuillez saisir votre e-mail, téléphone, matricule ou identifiant.');
      return;
    }

    const credentialToVerify = authMethod === 'PIN' ? pinCode.trim() : password.trim();
    if (!credentialToVerify) {
      setErrorMsg(authMethod === 'PIN' ? 'Veuillez saisir votre code PIN.' : 'Veuillez saisir votre mot de passe.');
      return;
    }

    setIsSubmitting(true);
    await new Promise(res => setTimeout(res, 200));

    try {
      // Authentifier avec le mot de passe (ou code PIN de secours)
      const existingUser = await LocalDatabaseService.verifyCredentials(
        targetIdentifier,
        credentialToVerify
      );

      if (!existingUser) {
        setIsSubmitting(false);
        setErrorMsg(GENERIC_AUTH_ERROR);
        return;
      }

      if (isAdminMode && existingUser.role !== 'PROMOTEUR_ADMIN') {
        setIsSubmitting(false);
        setErrorMsg('Ce formulaire est réservé au Promoteur/Admin général.');
        return;
      }
      const authenticatedProfile = selectedUser || standardProfiles.find(profile => profile.id === existingUser.id || profile.email?.toLowerCase() === existingUser.email?.toLowerCase()) || existingUser;
      let effectiveCycle = selectedCycle;
      if (existingUser.role !== 'PROMOTEUR_ADMIN' && !isLockScreen) {
        let cycles: string[] = (authenticatedProfile.cyclesAssignes || []).map(normalizeAccessCycle).filter(Boolean);
        if (canAccessMaternelleAndPrimaire(existingUser.role)) {
          cycles = expandMaternellePrimaireScope(cycles);
        }
        if (!effectiveCycle && cycles.length > 0) {
          effectiveCycle = cycles[0] as LoginCycle;
        }
        if (!effectiveCycle && cycles.length > 0) {
          setIsSubmitting(false);
          setErrorMsg('Sélectionnez d’abord votre cycle d’affectation.');
          return;
        }
        if (effectiveCycle && cycles.length > 0 && !cycles.includes(effectiveCycle)) {
          setIsSubmitting(false);
          setErrorMsg('Ce compte n’est pas affecté au cycle sélectionné. Contactez le Promoteur/Admin.');
          return;
        }
      }

      // Consigner la connexion dans le journal d'audit
      await LocalDatabaseService.logAction('CONNEXION', 'SYSTEME', 'UserAccount', existingUser.id, {
        email: existingUser.email,
        role: existingUser.role,
        authMethod,
        timestamp: new Date().toISOString(),
      });

      // Préparer la session utilisateur avec le cycle de travail sélectionné
      const userSession: UserSession = {
        id:      existingUser.id,
        email:   existingUser.email,
        nom:     `${existingUser.prenom || ''} ${existingUser.nom}`.trim(),
        role:    existingUser.role,
        token:   `token_${crypto.randomUUID()}`,
        pinCode: existingUser.pinCode || undefined,
        telephone: existingUser.telephone,
        cycle:   isLockScreen
          ? (lockedUser?.cycle || undefined)
          : (existingUser.role === 'PROMOTEUR_ADMIN' ? undefined : (effectiveCycle || undefined)),
        cyclesAssignes: authenticatedProfile.cyclesAssignes,
      };

      setIsSubmitting(false);
      onLoginSuccess(userSession);
    } catch {
      setIsSubmitting(false);
      setErrorMsg(GENERIC_AUTH_ERROR);
    }
  };

  const getInitials = (u: UserAccount) =>
    `${(u.prenom || '').charAt(0)}${u.nom.charAt(0)}`.toUpperCase();

  // Filtrage des comptes selon l'attribution du poste et les filtres
  const filteredProfiles = useMemo(() => {
    // Mode Direction Uniquement sur la machine
    if (workstationAssignment?.mode === 'DIRECTION_ONLY') {
      return standardProfiles.filter(profile => {
        if (!DIRECTION_ROLES.includes(profile.role)) return false;
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase().trim();
          const fullName = `${profile.prenom || ''} ${profile.nom || ''}`.toLowerCase();
          const roleLabel = (ROLE_LABELS[profile.role] || profile.role).toLowerCase();
          const email = (profile.email || '').toLowerCase();
          return fullName.includes(q) || roleLabel.includes(q) || email.includes(q);
        }
        return true;
      });
    }

    // Mode Accès Exceptionnel Direction sur poste dédié
    if (isDirectionOverrideMode) {
      return standardProfiles.filter(profile => {
        if (!DIRECTION_ROLES.includes(profile.role)) return false;
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase().trim();
          const fullName = `${profile.prenom || ''} ${profile.nom || ''}`.toLowerCase();
          const roleLabel = (ROLE_LABELS[profile.role] || profile.role).toLowerCase();
          return fullName.includes(q) || roleLabel.includes(q);
        }
        return true;
      });
    }

    // Mode Poste Dédié avec masquage des autres comptes
    if (workstationAssignment?.mode === 'DEDICATED_USER' && workstationAssignment.hideOtherAccounts && workstationAssignment.assignedUserId) {
      return standardProfiles.filter(p => p.id === workstationAssignment.assignedUserId);
    }

    // Filtrage standard par cycle et catégorie
    return standardProfiles.filter(profile => {
      if (!selectedCycle) return false;
      let cycles: string[] = (profile.cyclesAssignes || []).map(normalizeAccessCycle).filter(Boolean);
      if (canAccessMaternelleAndPrimaire(profile.role)) {
        cycles = expandMaternellePrimaireScope(cycles);
      }
      if (cycles.length > 0 && !cycles.includes(selectedCycle)) return false;

      // Filtre catégorie
      if (activeCategory === 'DIRECTION') {
        if (!DIRECTION_ROLES.includes(profile.role)) return false;
      } else if (activeCategory === 'PEDAGOGIE') {
        if (!['ENSEIGNANT', 'TITULAIRE', 'DIRECTEUR_ETUDES', 'CENSEUR'].includes(profile.role)) return false;
      } else if (activeCategory === 'FINANCES') {
        if (!['COMPTABLE', 'INTENDANT'].includes(profile.role)) return false;
      } else if (activeCategory === 'PARENTS') {
        if (profile.role !== 'PARENT_ELEVE') return false;
      }

      // Recherche
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const fullName = `${profile.prenom || ''} ${profile.nom || ''}`.toLowerCase();
        const roleLabel = (ROLE_LABELS[profile.role] || profile.role).toLowerCase();
        const email = (profile.email || '').toLowerCase();
        const phone = (profile.telephone || '').replace(/[^0-9]/g, '');
        return fullName.includes(q) || roleLabel.includes(q) || email.includes(q) || phone.includes(q);
      }

      return true;
    });
  }, [standardProfiles, selectedCycle, activeCategory, searchQuery, workstationAssignment, isDirectionOverrideMode]);

  // Styles adaptatifs Desktop ERP
  const bg        = isDarkMode ? 'bg-slate-950 text-slate-100' : 'bg-slate-100 text-slate-900';
  const cardBg    = isDarkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-300';
  const panelBg   = isDarkMode ? 'bg-slate-950/80 border-slate-800' : 'bg-slate-50 border-slate-200';
  const innerBg   = isDarkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-300';
  const textPri   = isDarkMode ? 'text-slate-100' : 'text-slate-900';
  const textSec   = isDarkMode ? 'text-slate-400' : 'text-slate-600';
  const textMut   = isDarkMode ? 'text-slate-500' : 'text-slate-400';
  const divider   = isDarkMode ? 'border-slate-800' : 'border-slate-200';
  const badgePill = isDarkMode ? 'bg-indigo-500/15 text-indigo-400 border-indigo-500/30' : 'bg-indigo-50 text-indigo-700 border-indigo-200';
  const badgeBox  = isDarkMode ? 'bg-slate-950/60 border-slate-800' : 'bg-slate-50 border-slate-300';
  const errorBox  = isDarkMode ? 'bg-rose-500/10 border-rose-500/30 text-rose-300' : 'bg-rose-50 border-rose-300 text-rose-700';
  const itemHover = isDarkMode ? 'hover:bg-slate-800/80 border-slate-800 hover:border-indigo-500/50' : 'hover:bg-slate-50 border-slate-300 hover:border-indigo-400';
  const inputBase = isDarkMode ? 'bg-slate-950 border-slate-700 text-slate-100 placeholder:text-slate-500' : 'bg-white border-slate-300 text-slate-900 placeholder:text-slate-400';

  return (
    <div className={`min-h-screen w-full flex flex-col select-none font-sans relative overflow-hidden transition-colors duration-150 ${bg}`}>

      {/* GRAND LOGO EN ARRIÈRE-PLAN GLOBAL DE LA FENÊTRE DE CONNEXION */}
      {schoolConfig?.logoUrl && (
        <div className="absolute inset-0 pointer-events-none flex items-center justify-center overflow-hidden z-0 select-none">
          <img
            src={schoolConfig.logoUrl}
            alt=""
            className="w-[550px] h-[550px] sm:w-[820px] sm:h-[820px] object-contain opacity-[0.05] dark:opacity-[0.038] filter blur-[0.4px] scale-110 pointer-events-none"
          />
        </div>
      )}

      {/* ── BARRE SUPÉRIEURE DESKTOP ERP (WORKSTATION TOP HEADER) ── */}
      <header
        className="w-full h-11 border-b flex items-center justify-between px-3 sm:px-6 shrink-0 relative z-30 transition-colors shadow-2xs"
        style={{
          background: isDarkMode ? 'rgba(15, 23, 42, 0.90)' : 'rgba(255, 255, 255, 0.90)',
          borderColor: isDarkMode ? 'rgba(51, 65, 85, 0.8)' : 'rgba(203, 213, 225, 0.8)',
          backdropFilter: 'blur(10px)',
        }}
      >
        {/* Gauche: Marque & Contexte Établissement */}
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <div className="w-6 h-6 rounded-none bg-indigo-600 text-white flex items-center justify-center font-bold text-xs shadow-xs shrink-0">
            E
          </div>
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-bold text-xs sm:text-sm tracking-wide text-slate-900 dark:text-slate-100 shrink-0">
              ECOLISA ERP
            </span>
            <span className="h-4 w-px bg-slate-300 dark:bg-slate-700 hidden sm:block shrink-0" />
            <span className="text-[11px] font-semibold tracking-wider uppercase text-slate-500 dark:text-slate-400 hidden sm:inline truncate">
              Station de Travail · EPST RDC
            </span>
          </div>

          {schoolConfig?.schoolName && (
            <div className="hidden lg:flex items-center gap-1.5 px-2.5 py-0.5 rounded-none bg-indigo-500/10 border border-indigo-500/25 text-indigo-700 dark:text-indigo-300 text-xs font-semibold truncate max-w-[260px]">
              <School className="w-3.5 h-3.5 shrink-0 text-indigo-500" />
              <span className="truncate">{schoolConfig.schoolName}</span>
            </div>
          )}
        </div>

        {/* Droite: Widgets d'état, Réinitialisation & Thème */}
        <div className="flex items-center gap-2 shrink-0">
          {/* Signalisation Ordinateur / Attribution du Poste */}
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-none border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 text-xs font-semibold shadow-2xs">
            <Laptop className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
            <span className="truncate max-w-[130px] sm:max-w-[180px] lg:max-w-[220px]">
              {workstationAssignment?.mode === 'DEDICATED_USER' && workstationAssignment.assignedUserName
                ? `Poste : ${workstationAssignment.assignedUserName}`
                : workstationAssignment?.mode === 'DIRECTION_ONLY'
                ? 'Poste Direction'
                : workstationAssignment?.stationName || 'Poste Multi-Utilisateurs'}
            </span>
            <button
              type="button"
              onClick={() => setIsAssignModalOpen(true)}
              className="ml-1 text-[10px] text-indigo-600 dark:text-indigo-400 hover:underline font-bold cursor-pointer shrink-0"
              title="Configurer l'appartenance et la visibilité des comptes sur cette machine"
            >
              Attribution
            </button>
          </div>

          {/* Badge SQLite local */}
          <div className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-none border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 text-xs font-semibold shadow-2xs">
            <ShieldCheck className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
            <span>SQLite Offline</span>
          </div>

          {/* Bouton Reconfigurer (Onboarding / Setup) */}
          {onResetAndReconfigure && (
            <button
              type="button"
              onClick={onResetAndReconfigure}
              className="h-8 px-2.5 rounded-none border border-slate-300 dark:border-slate-700 hover:border-indigo-500 hover:text-indigo-600 dark:hover:text-indigo-400 text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-900 text-xs font-medium transition-colors cursor-pointer flex items-center gap-1.5 shadow-2xs"
              title="Relancer l'assistant de configuration initiale de l'école"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Configuration</span>
            </button>
          )}

          {/* Bascule Thème Clair / Sombre */}
          {toggleTheme && (
            <button
              type="button"
              onClick={toggleTheme}
              className="h-8 px-2.5 rounded-none border border-slate-300 dark:border-slate-700 hover:border-indigo-500 text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 transition-colors cursor-pointer flex items-center gap-1.5 shadow-2xs text-xs font-medium"
              title={isDarkMode ? 'Passer en mode clair' : 'Passer en mode sombre'}
            >
              {isDarkMode ? (
                <>
                  <Sun className="w-3.5 h-3.5 text-amber-400" />
                  <span className="hidden sm:inline">Mode Clair</span>
                </>
              ) : (
                <>
                  <Moon className="w-3.5 h-3.5 text-indigo-600" />
                  <span className="hidden sm:inline">Mode Sombre</span>
                </>
              )}
            </button>
          )}
        </div>
      </header>

      {/* CONTENEUR DE LA CARTE DE CONNEXION AU CENTRE */}
      <div className="flex-1 w-full flex items-center justify-center p-3 sm:p-6 overflow-y-auto relative z-10">
        <div
          className={`w-full max-w-5xl rounded-none border overflow-hidden grid grid-cols-1 lg:grid-cols-12 relative z-10 transition-all ${cardBg}`}
          style={{ boxShadow: 'var(--shadow-lg)' }}
        >
        
        {/* COLONNE GAUCHE (5 COLS) : BRANDING & ÉTABLISSEMENT */}
        <div
          className="lg:col-span-5 p-6 sm:p-8 text-white flex flex-col justify-between relative overflow-hidden border-b lg:border-b-0 lg:border-r"
          style={{ background: 'linear-gradient(150deg, #0d111d 0%, #151b2c 60%, #1a2238 100%)', borderColor: 'rgba(255,255,255,0.10)' }}
        >
          {/* Logo en filigrane discret dans la colonne gauche */}
          {schoolConfig?.logoUrl && (
            <div className="absolute -bottom-10 -right-10 pointer-events-none overflow-hidden z-0 select-none">
              <img
                src={schoolConfig.logoUrl}
                alt=""
                className="w-64 h-64 object-contain opacity-[0.08] filter blur-[0.2px] pointer-events-none"
              />
            </div>
          )}

          <div className="space-y-6 relative z-10">
            {/* LOGO ÉCOLE / ÉCOLISA */}
            <div className="flex items-center gap-3.5">
              {schoolConfig?.logoUrl ? (
                <img
                  src={schoolConfig.logoUrl}
                  alt="Logo"
                  className="w-12 h-12 rounded-none object-contain border border-white/20 bg-white/5 p-1"
                />
              ) : (
                <div className="w-12 h-12 rounded-none border border-white/20 flex items-center justify-center bg-indigo-600">
                  <School className="w-6 h-6 text-white" />
                </div>
              )}
              <div>
                <h1 className="text-base font-bold tracking-tight leading-tight line-clamp-1">
                  {schoolConfig?.schoolName || 'ÉCOLISA ENTERPRISE'}
                </h1>
                <p className="text-xs text-indigo-300 tracking-wider uppercase font-semibold mt-0.5">
                  {schoolConfig?.province ? `${schoolConfig.province} · RDC` : 'Système de Gestion Scolaire EPST'}
                </p>
              </div>
            </div>

            <div className="space-y-3 pt-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-none text-xs font-semibold border" style={{ background: 'rgba(255,255,255,0.06)', borderColor: 'rgba(255,255,255,0.12)' }}>
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                <span>Station de Travail Sécurisée (Offline-First)</span>
              </span>
              <p className="text-xs sm:text-sm text-indigo-200/90 leading-relaxed font-normal">
                Authentification locale par mot de passe ou code PIN opérateur. Données persistées en SQLite local.
              </p>
            </div>
          </div>

          <div className="pt-4 relative z-10 space-y-3">
            {/* CARTE DE SIGNALISATION DU POSTE DE TRAVAIL */}
            <div className="p-3.5 rounded-none border space-y-2" style={{ background: 'rgba(255,255,255,0.06)', borderColor: 'rgba(255,255,255,0.14)' }}>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Laptop className="w-4 h-4 text-indigo-400" />
                  <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-300">
                    Identification du Poste
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setIsAssignModalOpen(true)}
                  className="text-[11px] font-semibold text-indigo-300 hover:text-white underline cursor-pointer"
                  title="Modifier l'attribution de cette machine"
                >
                  Modifier
                </button>
              </div>

              <div>
                <p className="font-bold text-white text-xs truncate">
                  {workstationAssignment?.stationName || 'Poste de Travail ECOLISA'}
                </p>
                <div className="mt-1">
                  {workstationAssignment?.mode === 'DEDICATED_USER' ? (
                    <div className="space-y-0.5">
                      <span className="inline-flex items-center gap-1.5 text-emerald-400 font-semibold text-[11px]">
                        <UserCheck className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">Dédié : {workstationAssignment.assignedUserName || 'Collaborateur'}</span>
                      </span>
                      <p className="text-[10px] text-slate-400 truncate">
                        {ROLE_LABELS[workstationAssignment.assignedUserRole as RôleSystème] || workstationAssignment.assignedUserRole}
                        {workstationAssignment.hideOtherAccounts ? ' · Confidentialité active' : ''}
                      </p>
                    </div>
                  ) : workstationAssignment?.mode === 'DIRECTION_ONLY' ? (
                    <span className="inline-flex items-center gap-1.5 text-amber-300 font-semibold text-[11px]">
                      <Crown className="w-3.5 h-3.5 shrink-0" />
                      Poste réservé Direction & Préfet
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-slate-300 text-[11px]">
                      <Monitor className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                      Poste Partagé (Multi-Utilisateurs)
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="p-3 rounded-none border space-y-1" style={{ background: 'rgba(255,255,255,0.03)', borderColor: 'rgba(255,255,255,0.06)' }}>
              <p className="text-[10px] text-indigo-300 uppercase tracking-wider font-semibold">Contrôle d'accès RBAC</p>
              <p className="text-[11px] text-slate-300 font-normal leading-relaxed">
                Chaque profil accède strictement à son périmètre pédagogique, financier ou administratif.
              </p>
            </div>
          </div>
        </div>

        {/* COLONNE DROITE (7 COLS) : FORMULAIRE OU GRILLE AVEC GRAND LOGO EN FOND */}
        <div className="lg:col-span-7 flex flex-col justify-between min-h-[500px] relative overflow-hidden">
          
          {/* GRAND LOGO EN ARRIÈRE-PLAN DE LA SECTION DE CONNEXION (FILIGRANE MAJESTUEUX) */}
          {schoolConfig?.logoUrl && (
            <div className="absolute inset-0 pointer-events-none flex items-center justify-center overflow-hidden z-0 select-none">
              <img
                src={schoolConfig.logoUrl}
                alt=""
                className="w-80 h-80 sm:w-[480px] sm:h-[480px] object-contain opacity-[0.08] dark:opacity-[0.055] filter blur-[0.2px] scale-105 pointer-events-none"
              />
            </div>
          )}

          {/* VUE 1 : GRILLE DES PROFILS & ACCÈS */}
          {!showForm && (
            <div className="p-5 sm:p-6 flex flex-col justify-between flex-1 space-y-4 animate-fade-in relative z-10">
              <div className="space-y-3.5">
                {/* TOOLBAR DU HEADER DU PANNEAU DE CONNEXION */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-2.5 border-b border-slate-200 dark:border-slate-800">
                  <div className="min-w-0">
                    {selectedCycle ? (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => { setSelectedCycle(null); setActiveCategory('ALL'); setSearchQuery(''); }}
                          className="h-8 px-2.5 rounded-none border border-slate-300 dark:border-slate-700 hover:border-indigo-500 text-indigo-600 dark:text-indigo-400 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer bg-white dark:bg-slate-900 shadow-2xs"
                          title="Revenir au choix du cycle scolaire"
                        >
                          <ArrowLeft className="w-3.5 h-3.5" />
                          <span>Cycles</span>
                        </button>
                        <span className="text-slate-400 text-xs font-bold">/</span>
                        <div>
                          <h2 className={`text-xs sm:text-sm font-bold tracking-tight ${textPri}`}>
                            Comptes · {LOGIN_CYCLES.find(c => c.id === selectedCycle)?.label}
                          </h2>
                          <p className={`text-[11px] ${textSec}`}>Sélectionnez votre compte pour vous connecter</p>
                        </div>
                      </div>
                    ) : (
                      <div>
                        <h2 className={`text-sm sm:text-base font-bold tracking-tight ${textPri}`}>
                          Portail de Connexion ÉCOLISA
                        </h2>
                        <p className={`text-[11px] sm:text-xs ${textSec} mt-0.5`}>
                          Sélectionnez votre cycle ou accédez directement par profil
                        </p>
                      </div>
                    )}
                  </div>

                  {/* GROUPE DE BOUTONS D'ACCÈS RAPIDE (HEADER TOOLS) */}
                  <div className="inline-flex items-center rounded-none border border-slate-300 dark:border-slate-700 divide-x divide-slate-300 dark:divide-slate-700 shrink-0 bg-white dark:bg-slate-900 shadow-2xs h-8">
                    <button
                      type="button"
                      onClick={handleOpenManualLogin}
                      className="h-8 px-3 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-slate-500/10 flex items-center gap-1.5 transition-colors cursor-pointer"
                      title="Connexion manuelle directe par identifiant et mot de passe"
                    >
                      <KeyRound className="w-3.5 h-3.5 text-indigo-500" />
                      <span>Saisie directe</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleOpenAdminLogin}
                      className="h-8 px-2.5 text-xs font-semibold text-violet-700 dark:text-violet-300 hover:bg-violet-500/10 flex items-center gap-1.5 transition-colors cursor-pointer"
                      title="Accès Administrateur Général (Promoteur / Admin)"
                    >
                      <Crown className="w-3.5 h-3.5 text-amber-500" />
                      <span className="hidden sm:inline">Admin</span>
                    </button>
                  </div>
                </div>

                {/* SI LE POSTE EST DÉDIÉ ET QUE LES AUTRES COMPTES SONT MASQUÉS (SANS OVERRIDE DIRECTION) */}
                {workstationAssignment?.mode === 'DEDICATED_USER' && workstationAssignment.hideOtherAccounts && !isDirectionOverrideMode ? (
                  <div className="p-6 text-center space-y-4 my-auto border bg-slate-500/5" style={{ borderColor: 'var(--border)' }}>
                    <div className="w-14 h-14 mx-auto bg-indigo-600/10 border border-indigo-500/30 flex items-center justify-center text-indigo-500 shadow-xs">
                      <Laptop className="w-7 h-7" />
                    </div>
                    <div>
                      <span className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-800">
                        Poste Dédié à un Collaborateur
                      </span>
                      <h3 className={`text-base font-bold mt-2 ${textPri}`}>
                        {workstationAssignment.assignedUserName || 'Collaborateur Assigné'}
                      </h3>
                      <p className={`text-xs mt-0.5 ${textSec}`}>
                        {ROLE_LABELS[workstationAssignment.assignedUserRole as RôleSystème] || workstationAssignment.assignedUserRole} · {workstationAssignment.stationName}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-2 max-w-sm mx-auto leading-relaxed">
                        Ce poste de travail est configuré pour ce compte. Par mesure de sécurité et de confidentialité, les autres comptes du personnel sont masqués sur cet ordinateur.
                      </p>
                    </div>

                    <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-2.5 max-w-md mx-auto">
                      <button
                        type="button"
                        onClick={() => {
                          const target = allUsers.find(u => u.id === workstationAssignment.assignedUserId);
                          if (target) {
                            handleSelectStandardUser(target);
                          } else {
                            setShowForm(true);
                          }
                        }}
                        className="w-full sm:w-auto h-9 px-4 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs flex items-center justify-center gap-2 cursor-pointer shadow-xs"
                      >
                        <UserCheck className="w-4 h-4" />
                        <span>Se connecter à ce poste</span>
                      </button>

                      {workstationAssignment.allowDirectionOverride && (
                        <button
                          type="button"
                          onClick={() => {
                            setIsDirectionOverrideMode(true);
                            setActiveCategory('DIRECTION');
                          }}
                          className="w-full sm:w-auto h-9 px-4 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-amber-700 dark:text-amber-400 border border-amber-300 dark:border-amber-700 font-semibold text-xs flex items-center justify-center gap-2 cursor-pointer shadow-xs"
                          title="Permettre au Préfet ou au Directeur de déverrouiller ce poste"
                        >
                          <Crown className="w-4 h-4 text-amber-500" />
                          <span>Accès Direction (Préfet / Dir)</span>
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <>
                    {/* BANNIÈRE ACCÈS EXCEPTIONNEL DIRECTION */}
                    {isDirectionOverrideMode && (
                      <div className="p-3 rounded-none border border-amber-500/40 bg-amber-500/10 flex items-center justify-between">
                        <div className="flex items-center gap-2 min-w-0">
                          <Crown className="w-4 h-4 text-amber-500 shrink-0" />
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-amber-800 dark:text-amber-200">Mode Accès Exceptionnel Direction</p>
                            <p className="text-[11px] text-amber-700 dark:text-amber-300 truncate">Seuls les comptes Préfet, Direction et Administrateur sont affichés.</p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setIsDirectionOverrideMode(false);
                            if (workstationAssignment?.mode === 'DEDICATED_USER' && workstationAssignment.assignedUserId) {
                              const target = allUsers.find(u => u.id === workstationAssignment.assignedUserId);
                              if (target) {
                                handleSelectStandardUser(target);
                              }
                            }
                          }}
                          className="h-7 px-2.5 text-[11px] font-bold rounded-none bg-amber-600 hover:bg-amber-700 text-white cursor-pointer shrink-0"
                        >
                          ← Revenir au titulaire
                        </button>
                      </div>
                    )}

                    {(!selectedCycle && !isDirectionOverrideMode && workstationAssignment?.mode !== 'DIRECTION_ONLY') ? (
                      <div className="space-y-3 pt-1">
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                          {LOGIN_CYCLES.map(cycle => {
                            const CycleIcon = cycle.icon;
                            const count = standardProfiles.filter(profile => {
                              const assigned = (profile.cyclesAssignes || []).map(normalizeAccessCycle).filter(Boolean);
                              return assigned.length === 0 || assigned.includes(cycle.id);
                            }).length;
                            return (
                              <button
                                key={cycle.id}
                                type="button"
                                onClick={() => { setSelectedCycle(cycle.id); setActiveCategory('ALL'); setSearchQuery(''); }}
                                className={`group p-3 rounded-none border text-left transition-all cursor-pointer ${innerBg} hover:border-indigo-500/60 shadow-2xs hover:-translate-y-0.5`}
                              >
                                <div className="w-7 h-7 rounded-none bg-indigo-600 text-white flex items-center justify-center mb-2"><CycleIcon className="w-4 h-4" /></div>
                                <p className={`text-xs font-semibold ${textPri}`}>{cycle.label}</p>
                                <p className={`text-[11px] mt-0.5 line-clamp-2 ${textMut}`}>{cycle.description}</p>
                                <div className="flex items-center justify-between mt-2.5 pt-1.5 border-t border-slate-200 dark:border-slate-800">
                                  <span className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400">{count} compte{count > 1 ? 's' : ''}</span>
                                  <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-indigo-500 group-hover:translate-x-0.5 transition-transform" />
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ) : (
                      <>
                        {/* FILTRES PAR CATÉGORIES (Desktop Segmented Bar Connecté) */}
                        <div className="inline-flex items-center border border-slate-300 dark:border-slate-700 divide-x divide-slate-300 dark:divide-slate-700 rounded-none overflow-x-auto shadow-2xs bg-white dark:bg-slate-900 w-full sm:w-auto h-8">
                          {[
                            { id: 'ALL', label: 'Tous', icon: Users },
                            { id: 'DIRECTION', label: 'Direction', icon: Crown },
                            { id: 'PEDAGOGIE', label: 'Profs', icon: GraduationCap },
                            { id: 'FINANCES', label: 'Finances', icon: Wallet },
                            { id: 'PARENTS', label: 'Parents', icon: UserCheck },
                          ].map((cat) => {
                            const CatIcon = cat.icon;
                            const isActive = activeCategory === cat.id;
                            return (
                              <button
                                key={cat.id}
                                type="button"
                                onClick={() => setActiveCategory(cat.id as CategoryFilter)}
                                className={`flex items-center gap-1.5 px-2.5 h-8 text-xs font-semibold transition-colors shrink-0 cursor-pointer ${
                                  isActive
                                    ? 'bg-indigo-600 text-white'
                                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-500/10'
                                }`}
                              >
                                <CatIcon className="w-3 h-3" />
                                <span>{cat.label}</span>
                              </button>
                            );
                          })}
                        </div>

                        {/* BARRE DE RECHERCHE FLUIDE AVEC EFFACEMENT */}
                        <div className="relative w-full">
                          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
                          <input
                            type="text"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder="Filtrer par nom, rôle ou matricule..."
                            className={`w-full h-8 pl-8.5 pr-8 rounded-none border text-xs font-normal focus:outline-none focus:ring-1 focus:ring-indigo-500/50 focus:border-indigo-500 transition-colors ${inputBase}`}
                          />
                          {searchQuery && (
                            <button
                              type="button"
                              onClick={() => setSearchQuery('')}
                              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer p-0.5"
                              title="Effacer la recherche"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>

                        {/* LISTE DES PROFILS HAUTE DENSITÉ */}
                        {loadingProfiles ? (
                          <div className="flex flex-col items-center justify-center h-44 gap-2">
                            <span className="w-5 h-5 border-2 border-indigo-500/30 border-t-indigo-500 rounded-none animate-spin" />
                            <span className="text-xs font-normal text-slate-400">Chargement des comptes...</span>
                          </div>
                        ) : filteredProfiles.length === 0 ? (
                          <div className="p-4 text-center border rounded-none space-y-1.5" style={{ borderColor: 'var(--border)', background: 'var(--bg-sunken)' }}>
                            <Users className="w-6 h-6 mx-auto text-slate-400" />
                            <p className={`text-xs font-semibold ${textPri}`}>Aucun profil trouvé</p>
                            <p className="text-[11px] text-slate-400">
                              {searchQuery ? 'Essayez un autre mot-clé ou' : 'Connectez-vous via la saisie directe.'}
                            </p>
                            <button
                              onClick={handleOpenManualLogin}
                              className="h-7.5 px-3 rounded-none bg-indigo-600 hover:bg-indigo-700 text-white font-medium text-xs cursor-pointer inline-flex items-center justify-center mt-0.5 transition-colors"
                            >
                              Saisie manuelle
                            </button>
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-64 overflow-y-auto pr-1 sidebar-scroll">
                            {filteredProfiles.map((profile) => {
                              return (
                                <button
                                  key={profile.id}
                                  onClick={() => handleSelectStandardUser(profile)}
                                  className={`group flex items-center gap-2.5 p-2 rounded-none border transition-colors cursor-pointer text-left ${itemHover}`}
                                  style={{ background: 'var(--bg-surface)' }}
                                >
                                  <div className="w-7.5 h-7.5 rounded-none bg-indigo-600 text-white flex items-center justify-center font-semibold text-xs shrink-0 overflow-hidden shadow-2xs">
                                    {profile.avatarUrl ? (
                                      <img src={profile.avatarUrl} alt="" className="w-full h-full object-cover" />
                                    ) : (
                                      <span>{getInitials(profile)}</span>
                                    )}
                                  </div>
                                  <div className="min-w-0 flex-1">
                                    <p className={`text-xs font-semibold truncate ${textPri}`}>
                                      {profile.prenom ? `${profile.prenom} ` : ''}{profile.nom}
                                    </p>
                                    <p className="text-[10.5px] text-indigo-600 dark:text-indigo-400 font-normal truncate mt-0.5">
                                      {ROLE_LABELS[profile.role] || profile.role}
                                    </p>
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </>
                    )}
                  </>
                )}
              </div>

              {/* BOUTON ADMIN PROÉMINENT */}
              <div className={`pt-2.5 border-t space-y-1.5 ${divider}`}>
                <button
                  type="button"
                  onClick={handleOpenAdminLogin}
                  className="w-full h-9 px-3 rounded-none border text-xs font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer text-violet-700 dark:text-violet-300 hover:bg-violet-500/10 shadow-xs"
                  style={{ background: 'rgba(139,92,246,0.06)', borderColor: 'rgba(139,92,246,0.25)' }}
                >
                  <Crown className="w-4 h-4 text-amber-500" />
                  <span>Accès Administrateur Général (Promoteur / Admin)</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* VUE 2 : FORMULAIRE FOCUS D'AUTHENTIFICATION AVEC MOT DE PASSE */}
          {showForm && (
            <div className="p-5 sm:p-6 flex flex-col justify-between flex-1 animate-fade-in relative z-10">
              <div>
                {/* BANDEAU VERROUILLAGE DE SESSION */}
                {isLockScreen && (
                  <div className={`mb-3.5 flex items-center gap-2 p-2.5 rounded-none border ${
                    isDarkMode
                      ? 'bg-amber-500/10 border-amber-500/30 text-amber-300'
                      : 'bg-amber-50 border-amber-300 text-amber-800'
                  }`}>
                    <Lock className="w-4 h-4 text-amber-500 shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-semibold">Session Verrouillée</p>
                      <p className="text-[11px] opacity-80 mt-0.5">
                        Saisissez votre mot de passe pour reprendre le travail.
                      </p>
                    </div>
                  </div>
                )}

                {/* HEADER DU FORMULAIRE FOCUS */}
                <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800 mb-3.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <button
                      type="button"
                      onClick={() => { setShowForm(false); setSelectedUser(null); setErrorMsg(null); }}
                      className="h-8 px-2.5 rounded-none border border-slate-300 dark:border-slate-700 hover:border-indigo-500 text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors cursor-pointer flex items-center gap-1 text-xs font-semibold shrink-0 bg-white dark:bg-slate-900 shadow-2xs"
                      title="Retour à la liste des profils"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Retour</span>
                    </button>
                    <div className="min-w-0">
                      <span className={`px-2 py-0.5 rounded-none font-semibold text-[10px] border uppercase tracking-wider inline-block ${badgePill}`}>
                        {isAdminMode ? 'ACCÈS PROMOTEUR / ADMIN' : selectedUser ? 'AUTHENTIFICATION PROFIL' : 'CONNEXION DIRECTE'}
                      </span>
                      <h2 className={`text-xs sm:text-sm font-bold tracking-tight truncate mt-0.5 ${textPri}`}>
                        {selectedUser ? `${selectedUser.prenom || ''} ${selectedUser.nom}` : 'Ouvrir ma Session'}
                      </h2>
                    </div>
                  </div>

                  {/* BASCULE SEGMENTÉE MOT DE PASSE / CODE PIN */}
                  <div className="inline-flex items-center rounded-none border border-slate-300 dark:border-slate-700 divide-x divide-slate-300 dark:divide-slate-700 shrink-0 bg-white dark:bg-slate-900 shadow-2xs h-8">
                    <button
                      type="button"
                      onClick={() => setAuthMethod('PASSWORD')}
                      className={`h-8 px-2.5 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                        authMethod === 'PASSWORD'
                          ? 'bg-indigo-600 text-white'
                          : 'text-slate-600 dark:text-slate-400 hover:bg-slate-500/10'
                      }`}
                      title="Authentification par mot de passe"
                    >
                      <Lock className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Mot de passe</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setAuthMethod('PIN')}
                      className={`h-8 px-2.5 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                        authMethod === 'PIN'
                          ? 'bg-indigo-600 text-white'
                          : 'text-slate-600 dark:text-slate-400 hover:bg-slate-500/10'
                      }`}
                      title="Authentification par code PIN rapide"
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Code PIN</span>
                    </button>
                  </div>
                </div>

                <form id="login-auth-form" onSubmit={handleSubmit} className="space-y-3.5">
                  {errorMsg && (
                    <div className={`p-2.5 rounded-none border text-xs font-normal flex items-start gap-2 animate-fade-in ${errorBox}`}>
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span className="leading-relaxed">{errorMsg}</span>
                    </div>
                  )}

                  {/* IDENTIFIANT */}
                  {(!selectedUser || !selectedUser.id) && (
                    <div className="space-y-1">
                      <label htmlFor="login-identifier-input" className={`text-[11px] font-semibold uppercase tracking-wider flex items-center gap-1.5 ${textMut}`}>
                        <User className="w-3.5 h-3.5 text-indigo-500" />
                        Identifiant / E-mail / Téléphone *
                      </label>
                      <input
                        ref={identifierInputRef}
                        id="login-identifier-input"
                        type="text"
                        value={identifier}
                        onChange={(e) => setIdentifier(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            if (authMethod === 'PIN') {
                              pinInputRef.current?.focus();
                              pinInputRef.current?.select();
                            } else {
                              passwordInputRef.current?.focus();
                              passwordInputRef.current?.select();
                            }
                          }
                        }}
                        placeholder="Ex: jean.dupont@ecolisa.cd ou 0812345678"
                        required
                        autoComplete="username"
                        className={`w-full h-8.5 px-3 rounded-none border font-normal text-xs focus:ring-1 focus:ring-indigo-500/50 focus:border-indigo-500 transition-colors ${inputBase}`}
                      />
                    </div>
                  )}

                  {/* RAPPEL DU RÔLE */}
                  {selectedUser && (
                    <div className={`flex items-center gap-3 px-3 py-2 rounded-none border ${badgeBox}`}>
                      <div className="w-7 h-7 rounded-none bg-indigo-600 text-white flex items-center justify-center shrink-0">
                        <BadgeCheck className="w-3.5 h-3.5" />
                      </div>
                      <div>
                        <p className="text-[10px] font-semibold text-indigo-500 uppercase tracking-wider">Espace de Travail</p>
                        <p className={`text-xs font-semibold ${textPri}`}>
                          {ROLE_LABELS[selectedUser.role] || selectedUser.role}
                        </p>
                      </div>
                    </div>
                  )}

                  {/* MOT DE PASSE (MÉTHODE PRINCIPALE ET PAR DÉFAUT) */}
                  {authMethod === 'PASSWORD' ? (
                    <div className="space-y-1 animate-fade-in">
                      <div className="flex items-center justify-between">
                        <label htmlFor="login-password-input" className={`text-[11px] font-semibold uppercase tracking-wider flex items-center gap-1.5 ${textMut}`}>
                          <Lock className="w-3.5 h-3.5 text-indigo-500" />
                          Mot de Passe de Connexion *
                        </label>
                        <button
                          type="button"
                          onClick={() => setAuthMethod('PIN')}
                          className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer flex items-center gap-1"
                        >
                          <KeyRound className="w-3.5 h-3.5" />
                          <span>Code PIN</span>
                        </button>
                      </div>
                      <div className="relative">
                        <input
                          ref={passwordInputRef}
                          id="login-password-input"
                          type={showPassword ? 'text' : 'password'}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Saisissez votre mot de passe..."
                          required
                          autoComplete="current-password"
                          className={`w-full h-8.5 pl-3 pr-10 rounded-none border font-normal text-xs focus:ring-1 focus:ring-indigo-500/50 focus:border-indigo-500 transition-colors ${inputBase}`}
                        />
                        <button
                          type="button"
                          tabIndex={-1}
                          aria-label="Afficher ou masquer le mot de passe"
                          onClick={() => setShowPassword((v) => !v)}
                          className={`absolute right-3 top-1/2 -translate-y-1/2 transition-colors cursor-pointer ${textSec} hover:text-indigo-500`}
                        >
                          {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </div>
                  ) : (
                    /* CODE PIN RAPIDE (MÉTHODE ALTERNATIVE) */
                    <div className="space-y-1 animate-fade-in">
                      <div className="flex items-center justify-between">
                        <label htmlFor="login-pin-input" className="text-[11px] font-semibold uppercase text-indigo-600 dark:text-indigo-400 tracking-wider flex items-center gap-1.5">
                          <KeyRound className="w-3.5 h-3.5" />
                          Code PIN Rapide (4 à 6 chiffres) *
                        </label>
                        <button
                          type="button"
                          onClick={() => setAuthMethod('PASSWORD')}
                          className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer flex items-center gap-1"
                        >
                          <Lock className="w-3.5 h-3.5" />
                          <span>Mot de passe</span>
                        </button>
                      </div>
                      <div className="relative">
                        <input
                          ref={pinInputRef}
                          id="login-pin-input"
                          type={showPinCode ? 'text' : 'password'}
                          maxLength={6}
                          value={pinCode}
                          onChange={(e) => {
                            const val = e.target.value.replace(/[^0-9]/g, '');
                            setPinCode(val);
                            // Auto-soumission lorsque la longueur atteint 4 chiffres (ou 6 selon configuration)
                            if (val.length === 4 || val.length === 6) {
                              setTimeout(() => {
                                const formEl = document.getElementById('login-auth-form') as HTMLFormElement;
                                formEl?.requestSubmit();
                              }, 60);
                            }
                          }}
                          placeholder="••••"
                          required
                          autoComplete="one-time-code"
                          className={`w-full h-8.5 pl-3 pr-10 rounded-none border font-mono font-bold text-center text-sm tracking-widest focus:ring-1 focus:ring-indigo-500/50 focus:border-indigo-500 ${inputBase}`}
                        />
                        <button
                          type="button"
                          tabIndex={-1}
                          aria-label="Afficher ou masquer le code PIN"
                          onClick={() => setShowPinCode((v) => !v)}
                          className={`absolute right-3 top-1/2 -translate-y-1/2 transition-colors cursor-pointer ${textSec} hover:text-indigo-500`}
                        >
                          {showPinCode ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </div>
                  )}

                  {/* BOUTON SOUMETTRE (Desktop Solid Primary Button) */}
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full h-8.5 min-h-[34px] rounded-none bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 text-white font-semibold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60 border border-indigo-700/60 shadow-xs mt-2"
                  >
                    {isSubmitting ? (
                      <>
                        <span className="w-3.5 h-3.5 border-2 border-white/40 border-t-white rounded-none animate-spin" />
                        <span>Vérification...</span>
                      </>
                    ) : (
                      <>
                        <ShieldCheck className="w-3.5 h-3.5 text-emerald-300" />
                        <span>Se connecter à {selectedUser ? (ROLE_LABELS[selectedUser.role] || '').toLowerCase() : 'ECOLISA'}</span>
                        <ArrowRight className="w-3.5 h-3.5 ml-0.5" />
                      </>
                    )}
                  </button>
                </form>
              </div>

              {/* PIED DU FORMULAIRE */}
              <div className={`mt-5 pt-3 border-t flex items-center justify-between ${divider}`}>
                <span className={`text-xs font-medium tracking-tight ${textSec}`}>
                  {workstationAssignment?.stationName || 'ECOLISA Desktop ERP · RDC'}
                </span>
                <div className="flex items-center gap-3">
                  {workstationAssignment?.mode === 'DEDICATED_USER' && workstationAssignment.allowDirectionOverride && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsDirectionOverrideMode(true);
                        setShowForm(false);
                        setSelectedUser(null);
                        setActiveCategory('DIRECTION');
                      }}
                      className="text-xs font-semibold text-amber-600 dark:text-amber-400 hover:underline cursor-pointer flex items-center gap-1"
                      title="Accès exceptionnel pour le Préfet ou le Directeur sur ce poste dédié"
                    >
                      <Crown className="w-3.5 h-3.5 text-amber-500" />
                      <span>Accès Direction</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => { setShowForm(false); setSelectedUser(null); setErrorMsg(null); }}
                    className="text-xs sm:text-[13px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                  >
                    ← Changer de profil
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>

    {/* MODAL ATTRIBUTION DU POSTE DE TRAVAIL */}
    <WorkstationAssignModal
      isOpen={isAssignModalOpen}
      onClose={() => setIsAssignModalOpen(false)}
      users={allUsers}
      currentAssignment={workstationAssignment}
      onSave={handleSaveWorkstationAssignment}
    />
  </div>
);
};
