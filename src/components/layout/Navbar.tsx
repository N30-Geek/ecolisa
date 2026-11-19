import React, { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  LayoutDashboard,
  GraduationCap,
  Users,
  School,
  Calendar,
  ClipboardCheck,
  Receipt,
  Banknote,
  Wallet,
  UserCheck,
  CalendarDays,
  Scale,
  HeartPulse,
  Utensils,
  Bus,
  BookOpen,
  FileText,
  MessageSquare,
  Smartphone,
  ShieldCheck,
  Settings,
  ChevronDown,
  Bell,
  RefreshCw,
  WifiOff,
  Sun,
  Moon,
  AlertTriangle,
  PanelLeftClose,
  PanelLeftOpen,
  Sparkles,
  Loader2,
  HelpCircle,
  LogOut,
  User,
  Download,
  Shield,
  LifeBuoy,
  X,
  CheckCircle2,
  Search,
  Command,
  ArrowRight,
  Menu,
  Briefcase,
  Layers,
  HardDrive,
  DollarSign
} from 'lucide-react';
import { RôleSystème } from '../../types';
import { CustomSelect, SelectOption } from '../common/CustomSelect';
import { CommandPalette } from './CommandPalette';
import { LocalDatabaseService } from '../../services/localDatabase';
import { hasTabAccess } from '../../utils/permissions';
import { useSchoolConfig } from '../../hooks/useSchoolConfig';
import { setSearchTarget } from '../../hooks/useSearchTarget';

interface NavbarProps {
  userRole: RôleSystème;
  setUserRole: (role: RôleSystème) => void;
  activeSchoolYear?: string;
  setActiveSchoolYear?: (yr: string) => void;
  isOnline: boolean;
  setIsOnline: (val: boolean) => void;
  pendingQueueCount: number;
  onOpenOnboarding: () => void;
  activeTab?: string;
  onNavigate?: (tab: string) => void;
  isDarkMode: boolean;
  toggleTheme: () => void;
  isSidebarCollapsed?: boolean;
  toggleSidebar?: () => void;
  onLogout?: () => void;
  onOpenAccountSwitcher?: () => void;
}

const roleLabels: Record<RôleSystème, string> = {
  PROMOTEUR_ADMIN: 'Promoteur / Admin',
  PREFET_DIRECTEUR: 'Préfet des Études',
  DIRECTEUR_ECOLE: 'Directeur d’école (P/M)',
  DIRECTEUR_ETUDES: 'Directeur des Études',
  DIRECTEUR_DISCIPLINE: 'Dir. de Discipline',
  COMPTABLE: 'Comptable Intendant',
  SECRETAIRE: 'Secrétariat',
  INTENDANT: 'Intendant Financier',
  CENSEUR: 'Censeur des Études',
  TITULAIRE: 'Titulaire de Classe',
  ENSEIGNANT: 'Enseignant',
  PARENT_ELEVE: 'Parent / Élève',
};

const roleOptions: SelectOption[] = [
  { value: 'PROMOTEUR_ADMIN', label: 'Promoteur / Admin Système', description: 'Accès complet & administration', badge: 'PRO' },
  { value: 'PREFET_DIRECTEUR', label: 'Préfet des Études', description: 'Direction pédagogique et administrative', badge: 'PREF' },
  { value: 'DIRECTEUR_ECOLE', label: 'Directeur d’école (P/M)', description: 'Direction cycle maternel / primaire', badge: 'DIR' },
  { value: 'DIRECTEUR_ETUDES', label: 'Directeur des Études', description: 'Horaires, cotes et délibérations', badge: 'EDU' },
  { value: 'DIRECTEUR_DISCIPLINE', label: 'Dir. de Discipline', description: 'Suivi de la conduite et absences', badge: 'DISC' },
  { value: 'COMPTABLE', label: 'Comptable / Intendant', description: 'Frais scolaires, caisse et paie', badge: 'FIN' },
  { value: 'TITULAIRE', label: 'Titulaire de Classe', description: 'Gestion de la classe attribuée', badge: 'PED' },
  { value: 'ENSEIGNANT', label: 'Enseignant', description: 'Cahier de textes et notes', badge: 'ENS' },
  { value: 'PARENT_ELEVE', label: 'Parent / Élève', description: 'Consultation du portail famille', badge: 'PAR' },
];

function getYearBadge(statut: string): string | undefined {
  switch (statut) {
    case 'EN_COURS': return 'Active';
    case 'CLOTUREE': return 'Archive';
    case 'PLANIFIEE': return 'Futur';
    default: return undefined;
  }
}

const tabBreadcrumbs: Record<string, { label: string; icon: React.ElementType; category: string }> = {
  dashboard:   { label: 'Tableau de Bord Exécutif', icon: LayoutDashboard, category: 'Vue Générale' },
  students:    { label: 'Inscription & Admissions', icon: GraduationCap, category: 'Pédagogie' },
  apprenants:  { label: 'Dossier Apprenant', icon: Users, category: 'Pédagogie' },
  schedule:    { label: 'Horaire & Emplois du Temps', icon: Calendar, category: 'Pédagogie' },
  grades:      { label: 'Cote, Progression & Bulletins', icon: ClipboardCheck, category: 'Pédagogie' },
  examens:     { label: 'Examens & Évaluations EPST', icon: FileText, category: 'Pédagogie' },
  classes:     { label: 'Classe & Promotions', icon: School, category: 'Pédagogie' },
  subjects:    { label: 'Matières & Coefficients', icon: BookOpen, category: 'Pédagogie' },
  library:     { label: 'Bibliothèque & CDI', icon: BookOpen, category: 'Ressources' },
  years:       { label: 'Années Scolaires & Périodes', icon: Calendar, category: 'Administration' },
  invoices:    { label: 'Factures & Recouvrement Minerval', icon: Receipt, category: 'Finances' },
  payroll:     { label: 'Gestion Paie & Primes', icon: Banknote, category: 'Finances' },
  expenses:    { label: 'Gestion Caisse & Dépenses', icon: Wallet, category: 'Finances' },
  discipline:  { label: 'Discipline & Conduites', icon: Scale, category: 'Vie Scolaire' },
  teachers:    { label: 'Gestion Enseignants', icon: Users, category: 'Administration' },
  hr:          { label: 'Dossiers Personnel Scolaire', icon: UserCheck, category: 'Administration' },
  leaves:      { label: 'Congés & Absences', icon: CalendarDays, category: 'Administration' },
  documents:   { label: 'Documents Officiels EPST RDC', icon: FileText, category: 'Administration' },
  messages:    { label: 'Messagerie & Communications', icon: MessageSquare, category: 'Communication' },
  infirmerie:  { label: 'Santé & Infirmerie', icon: HeartPulse, category: 'Services' },
  cantine:     { label: 'Cantine & Garderie', icon: Utensils, category: 'Services' },
  ressources:  { label: 'Équipements & Prise en Charge Atelier', icon: Smartphone, category: 'Ressources & Matériel' },
  transport:   { label: 'Transport Scolaire', icon: Bus, category: 'Services' },
  license:     { label: 'Licence & Synchronisation Offline', icon: ShieldCheck, category: 'Système' },
  settings:    { label: 'Paramètres du Système', icon: Settings, category: 'Système' },
};

// CATEGORIES PRINCIPALES POUR LE MENU STRIP HAUT DE GRANDE CLASSE
const NAV_CATEGORIES = [
  { id: 'dashboard', label: 'Vue Générale', icon: LayoutDashboard, defaultTab: 'dashboard', tabs: ['dashboard'] },
  { id: 'pedagogie', label: 'Pédagogie', icon: GraduationCap, defaultTab: 'apprenants', tabs: ['students', 'apprenants', 'grades', 'classes', 'schedule', 'subjects', 'examens'] },
  { id: 'finances', label: 'Finances & Caisse', icon: Wallet, defaultTab: 'invoices', tabs: ['invoices', 'payroll', 'expenses'] },
  { id: 'admin', label: 'Administration & RH', icon: Briefcase, defaultTab: 'teachers', tabs: ['teachers', 'hr', 'leaves', 'documents', 'years'] },
  { id: 'services', label: 'Vie Scolaire & Services', icon: Layers, defaultTab: 'infirmerie', tabs: ['discipline', 'infirmerie', 'cantine', 'transport', 'ressources', 'library', 'messages'] },
];

export const Navbar: React.FC<NavbarProps> = ({
  userRole,
  setUserRole,
  activeSchoolYear = '2025–2026',
  setActiveSchoolYear,
  isOnline,
  setIsOnline,
  pendingQueueCount,
  onOpenOnboarding,
  activeTab = 'dashboard',
  onNavigate,
  isDarkMode,
  toggleTheme,
  isSidebarCollapsed,
  toggleSidebar,
  onLogout,
  onOpenAccountSwitcher
}) => {
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [showNotifMenu, setShowNotifMenu] = useState(false);
  const [showHelpModal, setShowHelpModal] = useState(false);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [notifFilter, setNotifFilter] = useState<'all' | 'finance' | 'pedagogy' | 'system'>('all');
  const [yearOptions, setYearOptions] = useState<SelectOption[]>([]);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [readNotifIds, setReadNotifIds] = useState<Set<string>>(new Set());

  const { currencies, displayCurrency, setDisplayCurrency } = useSchoolConfig();
  const NOTIF_READ_KEY = 'ecolisa_notifications_read';
  const NOTIF_FINANCE_KEY = 'ecolisa_financial_notifications';
  const profileMenuRef = useRef<HTMLDivElement>(null);
  const notifMenuRef = useRef<HTMLDivElement>(null);

  const isFinanceAllowed = useMemo(() => {
    return hasTabAccess(userRole, 'invoices') || hasTabAccess(userRole, 'cash') || userRole === 'PROMOTEUR_ADMIN' || userRole === 'COMPTABLE';
  }, [userRole]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (profileMenuRef.current && !profileMenuRef.current.contains(e.target as Node)) {
        setShowProfileMenu(false);
      }
      if (notifMenuRef.current && !notifMenuRef.current.contains(e.target as Node)) {
        setShowNotifMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    let isMounted = true;
    const loadYears = async () => {
      const years = await LocalDatabaseService.getSchoolYears();
      if (!isMounted) return;
      const options = years.map(y => ({
        value: y.nom,
        label: y.nom,
        description: `${y.debut} → ${y.fin}`,
        badge: getYearBadge(y.statut),
      }));
      setYearOptions(options);
      if (setActiveSchoolYear) {
        const found = options.find(o => o.value === activeSchoolYear);
        if (!found && options.length > 0) {
          const active = years.find(y => y.statut === 'EN_COURS')?.nom || years[0]?.nom;
          setActiveSchoolYear(active || '');
        }
      }
    };
    loadYears();
    const timer = setInterval(loadYears, 3000);
    return () => { isMounted = false; clearInterval(timer); };
  }, [activeSchoolYear, setActiveSchoolYear]);

  const currentTabInfo = tabBreadcrumbs[activeTab] || {
    label: 'Tableau de Bord',
    icon: LayoutDashboard,
    category: 'Vue Générale',
  };
  const CurrentIcon = currentTabInfo.icon;

  const handleSync = () => {
    setIsSyncing(true);
    // Synchronisation automatique en arrière-plan
    setTimeout(() => {
      setIsSyncing(false);
    }, 1200);
  };

  // Synchronisation automatique en arrière-plan toutes les 60 secondes
  useEffect(() => {
    if (!isOnline) return;
    const interval = setInterval(() => {
      handleSync();
    }, 60000);
    return () => clearInterval(interval);
  }, [isOnline]);

  // Charger les alertes du centre de notifications selon les données réelles
  useEffect(() => {
    const loadRead = () => {
      try {
        const raw = localStorage.getItem(NOTIF_READ_KEY);
        const ids: string[] = raw ? JSON.parse(raw) : [];
        setReadNotifIds(new Set(ids));
      } catch {
        setReadNotifIds(new Set());
      }
    };

    const timeAgo = (dateStr?: string) => {
      if (!dateStr) return 'Récemment';
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return dateStr;
      const diff = Date.now() - d.getTime();
      const minutes = Math.floor(diff / 60000);
      if (minutes < 1) return 'À l\'instant';
      if (minutes < 60) return `Il y a ${minutes} min`;
      const hours = Math.floor(minutes / 60);
      if (hours < 24) return `Il y a ${hours}h`;
      return `Il y a ${Math.floor(hours / 24)}j`;
    };

    const loadNotifs = async () => {
      try {
        const [students, classes, invoices, payments, presences, events, staff] = await Promise.all([
          LocalDatabaseService.getEleves().catch(() => []),
          LocalDatabaseService.getClasses().catch(() => []),
          LocalDatabaseService.getInvoices().catch(() => []),
          LocalDatabaseService.getPayments().catch(() => []),
          LocalDatabaseService.getPresences().catch(() => []),
          LocalDatabaseService.getSchoolEvents().catch(() => []),
          LocalDatabaseService.getStaff().catch(() => []),
        ]);

        const notifs: any[] = [];

        // Impayés (finance)
        if (isFinanceAllowed && invoices.length > 0) {
          const unpaid = invoices.filter((inv: any) => (inv.soldeRestant || 0) > 0);
          if (unpaid.length > 0) {
            const total = unpaid.reduce((sum: number, inv: any) => sum + (inv.soldeRestant || 0), 0);
            notifs.push({
              id: 'fin-unpaid',
              type: 'finance',
              text: `${unpaid.length} impayé${unpaid.length > 1 ? 's' : ''} — ${total.toLocaleString()} CDF à recouvrer`,
              nom: unpaid[0].nomEleve,
              time: 'En direct',
              icon: 'Banknote',
              iconColor: '#ef4444',
              action: 'invoices',
              targetId: unpaid[0].studentId || unpaid[0].id,
              targetType: 'invoice',
            });
          }
        }

        // Dernier paiement (finance)
        if (isFinanceAllowed && payments.length > 0) {
          const last = payments[payments.length - 1];
          notifs.push({
            id: `fin-pay-${last.id}`,
            type: 'finance',
            text: `Paiement reçu : ${(last.montantPaye || 0).toLocaleString()} ${last.devise || 'CDF'}`,
            nom: last.nomEleve,
            time: timeAgo(last.dateCreation),
            icon: 'Banknote',
            iconColor: '#10b981',
            action: 'cash',
            targetId: last.studentId || last.id,
            targetType: 'payment',
          });
        }

        // Nouvelles inscriptions (pédagogie)
        const recentStudents = students.slice(-3);
        recentStudents.forEach((s: any) => {
          notifs.push({
            id: `ped-std-${s.id}`,
            type: 'pedagogy',
            text: `Inscription : ${s.prenom} ${s.nom} (${s.nomClasse || 'Classe'})`,
            nom: `${s.prenom} ${s.nom}`,
            time: timeAgo(s.dateCreation || s.registrationDate),
            icon: 'GraduationCap',
            iconColor: '#6366f1',
            action: 'students',
            targetId: s.id,
            targetType: 'student',
          });
        });

        // Assiduité du jour
        if (presences.length > 0) {
          const today = new Date().toISOString().split('T')[0];
          const todayPresences = presences.filter((p: any) => (p.dateJour || '').startsWith(today));
          if (todayPresences.length > 0) {
            const absents = todayPresences.filter((p: any) => p.statut === 'ABSENT' || p.statut === 'RETARD').length;
            if (absents > 0) {
              notifs.push({
                id: 'ped-presence',
                type: 'pedagogy',
                text: `${absents} élève${absents > 1 ? 's' : ''} absent${absents > 1 ? 's' : ''}/retard aujourd'hui`,
                time: 'Aujourd\'hui',
                icon: 'UserCheck',
                iconColor: '#f59e0b',
                action: 'pointage',
              });
            }
          }
        }

        // Événements à venir
        const upcoming = events.filter((e: any) => new Date(e.dateDebut || '') >= new Date()).slice(0, 2);
        upcoming.forEach((e: any) => {
          notifs.push({
            id: `sys-ev-${e.id}`,
            type: 'system',
            text: `Agenda : ${e.titre}`,
            time: timeAgo(e.dateDebut),
            icon: 'Calendar',
            iconColor: '#8b5cf6',
            action: 'calendar',
          });
        });

        // Personnel manquant de cycles
        const unassignedStaff = staff.filter((p: any) => !(p.cyclesAssignes || []).length);
        if (unassignedStaff.length > 0) {
          notifs.push({
            id: 'sys-staff',
            type: 'system',
            text: `${unassignedStaff.length} membre${unassignedStaff.length > 1 ? 's' : ''} du personnel sans cycle assigné`,
            time: 'À vérifier',
            icon: 'UserCheck',
            iconColor: '#f59e0b',
            action: 'teachers',
          });
        }

        setNotifications(notifs);
      } catch {
        setNotifications([]);
      }
    };

    loadRead();
    loadNotifs();
    const onStorage = (e: StorageEvent) => {
      if (e.key === NOTIF_READ_KEY) loadRead();
    };
    window.addEventListener('storage', onStorage);
    const timer = setInterval(() => { loadNotifs(); loadRead(); }, 60000);
    return () => { window.removeEventListener('storage', onStorage); clearInterval(timer); };
  }, [isFinanceAllowed]);

  const unreadNotifs = useMemo(() => notifications.filter(n => !readNotifIds.has(n.id)), [notifications, readNotifIds]);

  const markAllAsRead = () => {
    const allIds = notifications.map(n => n.id);
    const updated = new Set([...readNotifIds, ...allIds]);
    setReadNotifIds(updated);
    localStorage.setItem(NOTIF_READ_KEY, JSON.stringify(Array.from(updated)));
  };

  const iconMap: Record<string, React.ElementType> = {
    Banknote,
    FileText,
    CheckCircle2,
    AlertTriangle,
    ClipboardCheck,
    UserCheck,
    Calendar,
    BookOpen,
    GraduationCap,
  };

  const filteredNotifs = notifications.filter((n) => {
    if (notifFilter === 'finance') return n.type === 'finance';
    if (notifFilter === 'pedagogy') return n.type === 'pedagogy';
    if (notifFilter === 'system') return n.type === 'system';
    return true;
  });

  const financeCount = useMemo(() => notifications.filter(n => n.type === 'finance' && !readNotifIds.has(n.id)).length, [notifications, readNotifIds]);
  const pedagogyCount = useMemo(() => notifications.filter(n => n.type === 'pedagogy' && !readNotifIds.has(n.id)).length, [notifications, readNotifIds]);
  const systemCount = useMemo(() => notifications.filter(n => n.type === 'system' && !readNotifIds.has(n.id)).length, [notifications, readNotifIds]);

  const currentUser = LocalDatabaseService.getCurrentUser();
  const userName = currentUser?.nom || 'Utilisateur ECOLISA';

  const userInitials = userName.split(' ').map(n => n.charAt(0)).join('').substring(0, 2).toUpperCase() || 'U';

  const filteredNavCategories = useMemo(() => {
    return NAV_CATEGORIES.filter(cat =>
      cat.tabs.some(t => hasTabAccess(userRole, t))
    );
  }, [userRole]);

  return (
    <>
      <header
        className="px-4 py-1.5 border-b flex flex-col justify-center gap-1.5 shrink-0 relative z-30 transition-all duration-200"
        style={{
          background: 'var(--header-bg)',
          borderColor: 'var(--border)',
          backdropFilter: 'blur(12px)',
        }}
      >
        {/* LIGNE SUPÉRIEURE : OUTILS, RECHERCHE ET PROFIL */}
        <div className="flex items-center justify-between gap-3 w-full">
          {/* ===== SECTION GAUCHE: TOGGLE SIDEBAR + PROFIL MODULE COURANT ===== */}
          <div className="flex items-center gap-2.5 min-w-0">
            {toggleSidebar && (
              <button
                onClick={toggleSidebar}
                className="w-8 h-8 rounded-none border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:border-indigo-500 hover:text-indigo-600 dark:hover:text-indigo-400 flex items-center justify-center shrink-0 transition-colors cursor-pointer shadow-2xs"
                title={isSidebarCollapsed ? 'Déplier le menu latéral (Ctrl+B)' : 'Réduire le menu latéral (Ctrl+B)'}
              >
                {isSidebarCollapsed ? (
                  <PanelLeftOpen className="w-4 h-4 stroke-[2]" />
                ) : (
                  <PanelLeftClose className="w-4 h-4 stroke-[2]" />
                )}
              </button>
            )}

            <div className="h-4 w-px bg-slate-300 dark:bg-slate-700 shrink-0 hidden sm:block" />

            {/* Icone & Titre du module courant */}
            <div className="flex items-center gap-2 min-w-0">
              <div
                className="w-8 h-8 rounded-none flex items-center justify-center shrink-0 border shadow-2xs"
                style={{
                  background: 'rgba(99,102,241,0.12)',
                  borderColor: 'rgba(99,102,241,0.25)',
                }}
              >
                <CurrentIcon className="w-4 h-4 text-indigo-500" />
              </div>

              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                    {currentTabInfo.category}
                  </span>
                </div>

                <h1
                  className="text-xs sm:text-sm font-bold tracking-tight truncate leading-tight"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {currentTabInfo.label}
                </h1>
              </div>
            </div>

            <div className="h-4 w-px bg-slate-300 dark:bg-slate-700 shrink-0 hidden xl:block" />

            {/* Selecteur Rapide d'Année Scolaire */}
            <div className="hidden xl:block shrink-0">
              <CustomSelect
                options={yearOptions.length ? yearOptions : [{ value: '', label: 'Aucune année créée', description: 'Créez une année dans Administration > Années' }]}
                value={activeSchoolYear}
                onChange={(val) => setActiveSchoolYear && setActiveSchoolYear(val)}
                placeholder="Aucune année créée"
                icon={Calendar}
                className="w-36 2xl:w-44"
              />
            </div>

            {/* Selecteur de Devise d'Affichage Utilisateur (uniquement rôles financiers) */}
            {isFinanceAllowed && (
              <div className="hidden 2xl:block shrink-0">
                <CustomSelect
                  options={currencies.map((c) => ({ value: c.code, label: `${c.code} (${c.symbol})` }))}
                  value={displayCurrency}
                  onChange={(val) => setDisplayCurrency(val)}
                  placeholder="Devise"
                  icon={DollarSign}
                  className="w-28"
                />
              </div>
            )}
          </div>

          {/* ===== SECTION CENTRALE: RECHERCHE GLOBALE FLUIDE ===== */}
          <div className="hidden md:flex items-center justify-center flex-1 max-w-3xl min-w-[200px] mx-2 lg:mx-4">
            <button
              onClick={() => setIsCommandPaletteOpen(true)}
              className="w-full h-9 flex items-center justify-between gap-3 px-3 rounded-none text-xs font-normal transition-colors cursor-pointer group"
              style={{
                background: 'var(--input-bg)',
                borderTop: 'none',
                borderLeft: 'none',
                borderRight: 'none',
                borderBottom: '1.5px solid var(--input-border-bottom)',
                color: 'var(--input-placeholder, #94a3b8)',
              }}
              onMouseEnter={(e) => {
                (e.currentTarget as HTMLButtonElement).style.background = 'var(--input-bg-hover)';
                (e.currentTarget as HTMLButtonElement).style.borderBottomColor = 'var(--brand-500, #4f46e5)';
              }}
              onMouseLeave={(e) => {
                (e.currentTarget as HTMLButtonElement).style.background = 'var(--input-bg)';
                (e.currentTarget as HTMLButtonElement).style.borderBottomColor = 'var(--input-border-bottom)';
              }}
            >
              <div className="flex items-center gap-2 truncate">
                <Search className="w-3.5 h-3.5 text-indigo-400 transition-colors" />
                <span className="truncate group-hover:text-indigo-500 transition-colors">
                  Rechercher un élève, reçu, classe, personnel...
                </span>
              </div>
              <kbd
                className="hidden sm:inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-none text-[10px] font-mono font-semibold text-indigo-500"
                style={{ background: 'rgba(99,102,241,0.10)', border: '1px solid rgba(99,102,241,0.18)' }}
              >
                <Command className="w-3 h-3" /> K
              </kbd>
            </button>
          </div>

          {/* ===== SECTION DROITE: TOOLBAR MULTI-WIDGETS ERP ===== */}
          <div className="flex items-center gap-2 shrink-0">

            {/* GROUPE 1: SYNCHRO & RÉSEAU + ACTUALISATION RAPIDE */}
            <div className="flex items-center border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 rounded-none overflow-hidden shadow-2xs divide-x divide-slate-200 dark:divide-slate-800 h-8">
              {/* Statut Réseau & File d'attente */}
              <div
                className="hidden lg:flex items-center gap-1.5 px-2.5 text-xs font-semibold select-none"
                title={
                  !isOnline
                    ? 'Mode hors-ligne : Données sécurisées localement en base SQLite'
                    : pendingQueueCount > 0
                    ? `${pendingQueueCount} opération(s) en attente de synchronisation`
                    : 'Système en ligne : Base SQLite locale synchronisée'
                }
              >
                {!isOnline ? (
                  <>
                    <WifiOff className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span className="text-slate-600 dark:text-slate-400 font-medium">Hors-ligne</span>
                  </>
                ) : pendingQueueCount > 0 ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 text-indigo-500 animate-spin shrink-0" />
                    <span className="text-slate-700 dark:text-slate-300 font-semibold">{pendingQueueCount} en attente</span>
                  </>
                ) : (
                  <span className="text-slate-700 dark:text-slate-300 font-medium">Synchro active</span>
                )}
              </div>

              {/* Bouton Actualisation Rapide */}
              <button
                onClick={() => {
                  setIsSyncing(true);
                  handleSync();
                  setTimeout(() => window.location.reload(), 350);
                }}
                disabled={isSyncing}
                className="w-8 h-8 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-slate-500/10 transition-colors cursor-pointer disabled:opacity-70"
                title="Actualiser les données de l'application (F5)"
              >
                {isSyncing ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-500 shrink-0" />
                ) : (
                  <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                )}
              </button>
            </div>

            {/* GROUPE 2: AFFICHAGE (THÈME) & RACCOURCIS */}
            <div className="flex items-center border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 rounded-none overflow-hidden shadow-2xs divide-x divide-slate-200 dark:divide-slate-800 h-8">
              {/* Bascule Thème Clair / Sombre */}
              <button
                onClick={toggleTheme}
                className="w-8 h-8 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-slate-500/10 transition-colors cursor-pointer"
                title={isDarkMode ? 'Passer en Mode Clair' : 'Passer en Mode Sombre'}
              >
                {isDarkMode ? (
                  <Sun className="w-3.5 h-3.5 text-amber-400" />
                ) : (
                  <Moon className="w-3.5 h-3.5 text-indigo-500" />
                )}
              </button>

              {/* Déclencheur Palette de commandes */}
              <button
                onClick={() => setIsCommandPaletteOpen(true)}
                className="w-8 h-8 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-slate-500/10 transition-colors cursor-pointer hidden sm:flex"
                title="Recherche et actions rapides (Ctrl+K)"
              >
                <Command className="w-3.5 h-3.5 text-indigo-500" />
              </button>
            </div>

            {/* GROUPE 3: CENTRE DE NOTIFICATIONS */}
            <div className="relative" ref={notifMenuRef}>
              <button
                onClick={() => {
                  setShowNotifMenu(!showNotifMenu);
                  setShowProfileMenu(false);
                }}
                className="w-8 h-8 rounded-none border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 hover:border-indigo-500 transition-colors cursor-pointer relative shadow-2xs"
                title="Notifications Système"
              >
                <Bell className="w-3.5 h-3.5" style={{ color: 'var(--text-muted)' }} />
                {unreadNotifs.length > 0 && (
                  <span
                    className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-none text-white text-[10px] font-bold flex items-center justify-center shadow-xs"
                    style={{ background: '#ef4444', border: '1px solid var(--bg-surface)' }}
                  >
                    {unreadNotifs.length}
                  </span>
                )}
              </button>

              {/* Popover Notifications */}
              {showNotifMenu && (
                <div
                  className="absolute right-0 top-full mt-1.5 w-80 sm:w-96 rounded-none border shadow-xl z-50 overflow-hidden animate-scale-in"
                  style={{
                    background: 'var(--sidebar-popover-bg)',
                    borderColor: 'var(--border-strong)',
                  }}
                >
                  <div
                    className="p-2.5 border-b flex items-center justify-between"
                    style={{ borderColor: 'var(--border)', background: 'var(--bg-sunken)' }}
                  >
                    <div>
                      <h3 className="font-bold text-sm" style={{ color: 'var(--text-primary)' }}>
                        Notifications Système
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {unreadNotifs.length} non lue{unreadNotifs.length > 1 ? 's' : ''} sur {notifications.length}
                      </p>
                    </div>
                    {unreadNotifs.length > 0 && (
                      <button
                        onClick={markAllAsRead}
                        className="text-xs font-semibold px-2.5 py-1 rounded-none border transition-colors hover:bg-indigo-500/10 cursor-pointer"
                        style={{ borderColor: 'var(--border)', color: 'var(--text-primary)' }}
                        title="Marquer toutes les notifications comme lues"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 inline-block mr-1" />
                        Tout marquer lu
                      </button>
                    )}
                  </div>

                  {/* Filtres de notifications */}
                  <div className="flex items-center gap-1 p-1.5 border-b" style={{ borderColor: 'var(--border)' }}>
                    {(isFinanceAllowed ? [
                      { key: 'all' as const, label: `Toutes (${notifications.length})` },
                      { key: 'finance' as const, label: `Finance (${financeCount})` },
                      { key: 'system' as const, label: `Système (${systemCount})` },
                    ] : [
                      { key: 'all' as const, label: `Toutes (${notifications.length})` },
                      { key: 'pedagogy' as const, label: `Pédagogie (${pedagogyCount})` },
                      { key: 'system' as const, label: `Système (${systemCount})` },
                    ]).map(t => (
                      <button
                        key={t.key}
                        onClick={() => setNotifFilter(t.key)}
                        className="text-xs font-semibold px-2.5 py-1 rounded-none transition-colors cursor-pointer"
                        style={{
                          background: notifFilter === t.key ? 'rgba(99,102,241,0.15)' : 'transparent',
                          color: notifFilter === t.key ? '#6366f1' : 'var(--text-muted)',
                        }}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>

                  <div className="divide-y divide-slate-500/10 max-h-72 overflow-y-auto">
                    {filteredNotifs.map((n) => {
                      const NotifIcon = iconMap[n.icon] || (n.type === 'finance' ? AlertTriangle : n.type === 'pedagogy' ? ClipboardCheck : Bell);
                      const isUnread = !readNotifIds.has(n.id);
                      return (
                        <div
                          key={n.id}
                          onClick={() => {
                            if (n.action && onNavigate) {
                              if (n.targetId || n.targetType || n.text) {
                                setSearchTarget({
                                  tab: n.action,
                                  id: n.targetId,
                                  name: n.nom || n.text,
                                  type: n.targetType,
                                });
                              }
                              onNavigate(n.action);
                            }
                            setReadNotifIds(prev => {
                              const next = new Set(prev);
                              next.add(n.id);
                              localStorage.setItem(NOTIF_READ_KEY, JSON.stringify(Array.from(next)));
                              return next;
                            });
                            setShowNotifMenu(false);
                          }}
                          className="flex items-start gap-2.5 p-2.5 hover:bg-indigo-500/10 cursor-pointer transition-colors relative"
                        >
                          {isUnread && (
                            <span
                              className="absolute left-1 top-1/2 -translate-y-1/2 w-1.5 h-1.5 rounded-none"
                              style={{ background: '#ef4444' }}
                              title="Non lue"
                            />
                          )}
                          <div
                            className="w-6 h-6 rounded-none flex items-center justify-center shrink-0 mt-0.5 border"
                            style={{
                              background: 'rgba(99,102,241,0.1)',
                              borderColor: 'rgba(99,102,241,0.2)',
                            }}
                          >
                            <NotifIcon className="w-3.5 h-3.5" style={{ color: n.iconColor }} />
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-[11px] font-semibold leading-snug" style={{ color: 'var(--text-primary)' }}>
                              {n.text}
                            </p>
                            <p className="text-[9.5px] text-slate-500 dark:text-slate-400 font-medium mt-0.5">{n.time}</p>
                          </div>
                        </div>
                      );
                    })}
                    {filteredNotifs.length === 0 && (
                      <div className="p-5 text-center">
                        <CheckCircle2 className="w-5 h-5 mx-auto mb-1.5 opacity-40" style={{ color: 'var(--text-muted)' }} />
                        <p className="text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
                          Aucune notification {notifFilter !== 'all' ? `dans ${notifFilter === 'finance' ? 'Finance' : notifFilter === 'pedagogy' ? 'Pédagogie' : 'Système'}` : ''}.
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* GROUPE 4: PROFIL OPÉRATEUR & SESSION */}
            <div className="relative" ref={profileMenuRef}>
              <button
                onClick={() => {
                  setShowProfileMenu(!showProfileMenu);
                  setShowNotifMenu(false);
                }}
                className="h-8 flex items-center gap-2 pl-1.5 pr-2 rounded-none border transition-colors hover:border-indigo-500/60 cursor-pointer shadow-2xs"
                style={{
                  background: 'var(--bg-sunken)',
                  borderColor: 'var(--border)',
                }}
                title={`Session opérateur : ${userName} (${roleLabels[userRole]})`}
              >
                <div className="w-5.5 h-5.5 rounded-none bg-indigo-600 flex items-center justify-center font-bold text-xs text-white shrink-0 shadow-2xs">
                  {userInitials}
                </div>
                <div className="text-left hidden md:block leading-tight max-w-[135px]">
                  <p className="text-xs font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                    {userName}
                  </p>
                  <p className="text-[10px] font-semibold text-indigo-600 dark:text-indigo-400 truncate">
                    {roleLabels[userRole]}
                  </p>
                </div>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0 ml-0.5" />
              </button>

              {/* Popover Profil & Actions */}
              {showProfileMenu && (
                <div
                  className="absolute right-0 top-full mt-1.5 w-72 rounded-none border shadow-xl z-50 overflow-hidden animate-scale-in"
                  style={{
                    background: 'var(--sidebar-popover-bg)',
                    borderColor: 'var(--border-strong)',
                  }}
                >
                  <div
                    className="p-3 border-b space-y-2"
                    style={{ borderColor: 'var(--border)', background: 'var(--bg-sunken)' }}
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-none bg-indigo-600 flex items-center justify-center font-bold text-white text-xs">
                        {userInitials}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                          {userName}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{currentUser?.email || '—'}</p>
                        <p className="text-xs font-semibold text-indigo-500 truncate">{roleLabels[userRole]}</p>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-500/10">
                      {currentUser?.role === 'PROMOTEUR_ADMIN' ? (
                        <>
                          <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
                            Simulation de Rôle (Admin) :
                          </label>
                          <CustomSelect
                            options={roleOptions}
                            value={userRole}
                            onChange={(val) => setUserRole(val as RôleSystème)}
                            icon={User}
                            className="w-full"
                          />
                        </>
                      ) : (
                        <div className="flex items-center justify-between px-2.5 py-1.5 rounded-none bg-indigo-500/10 border border-indigo-500/20 text-indigo-600 dark:text-indigo-400">
                          <span className="text-xs font-semibold uppercase tracking-wide flex items-center gap-1.5">
                            <Shield className="w-3.5 h-3.5" /> Accès Réel Verrouillé
                          </span>
                          <span className="text-xs font-bold px-2 py-0.5 rounded-none bg-indigo-600 text-white">
                            {userRole}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="p-1 space-y-0.5 text-xs font-medium">
                    {hasTabAccess(userRole, 'users') && (
                      <button
                        onClick={() => {
                          onNavigate?.('users');
                          setShowProfileMenu(false);
                        }}
                        className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-none hover:bg-slate-500/10 transition-colors text-left cursor-pointer"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        <User className="w-3.5 h-3.5 text-indigo-500" />
                        <span>Comptes utilisateurs & accès</span>
                      </button>
                    )}

                    {hasTabAccess(userRole, 'audit') && (
                      <button
                        onClick={() => {
                          onNavigate?.('audit');
                          setShowProfileMenu(false);
                        }}
                        className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-none hover:bg-slate-500/10 transition-colors text-left cursor-pointer"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        <ShieldCheck className="w-3.5 h-3.5 text-violet-500" />
                        <span>Journal d'audit système</span>
                      </button>
                    )}

                    {hasTabAccess(userRole, 'settings') && (
                      <button
                        onClick={() => {
                          onNavigate?.('settings');
                          setShowProfileMenu(false);
                        }}
                        className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-none hover:bg-slate-500/10 transition-colors text-left cursor-pointer"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        <Settings className="w-3.5 h-3.5 text-slate-500" />
                        <span>Paramètres établissement</span>
                      </button>
                    )}

                    {hasTabAccess(userRole, 'license') && (
                      <button
                        onClick={() => {
                          onNavigate?.('license');
                          setShowProfileMenu(false);
                        }}
                        className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-none hover:bg-slate-500/10 transition-colors text-left cursor-pointer"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                        <span>Licence & synchro offline</span>
                      </button>
                    )}

                    <button
                      onClick={() => {
                        setShowProfileMenu(false);
                        // TODO: brancher la logique de vérification de mise à jour
                      }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-none hover:bg-slate-500/10 transition-colors text-left cursor-pointer"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      <Download className="w-3.5 h-3.5 text-sky-500" />
                      <span>Vérifier les mises à jour</span>
                    </button>

                    <div className="my-1 border-t" style={{ borderColor: 'var(--border)' }} />

                    {onOpenAccountSwitcher && (
                      <button
                        onClick={() => {
                          setShowProfileMenu(false);
                          onOpenAccountSwitcher();
                        }}
                        className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-none font-bold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-500/10 transition-colors text-left cursor-pointer"
                      >
                        <Users className="w-3.5 h-3.5 text-indigo-500" />
                        <span>Changer de Compte</span>
                      </button>
                    )}

                    <button
                      onClick={async () => {
                        setShowProfileMenu(false);
                        try {
                          await LocalDatabaseService.logAction('DECONNEXION', 'SYSTEME', undefined, undefined, { role: userRole });
                        } catch {}
                        if (onLogout) onLogout();
                      }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-none font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 transition-colors text-left cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5 text-rose-500" />
                      <span>Verrouiller la Session</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* LIGNE INFÉRIEURE : BARRE DE NAVIGATION PRINCIPALE DES PÔLES (MENU STRIP DE GRANDE CLASSE) */}
        <div className="flex items-center gap-1 overflow-x-auto sidebar-scroll pt-1.5 border-t" style={{ borderColor: 'var(--border)' }}>
          {filteredNavCategories.map((cat) => {
            const CatIcon = cat.icon;
            const isCatActive = cat.tabs.includes(activeTab);
            return (
              <button
                key={cat.id}
                onClick={() => onNavigate?.(cat.defaultTab)}
                className={`nav-strip-btn ${isCatActive ? 'active' : ''}`}
              >
                <CatIcon className={`w-3.5 h-3.5 shrink-0 ${isCatActive ? 'text-white' : 'text-indigo-400'}`} />
                <span>{cat.label}</span>
              </button>
            );
          })}
        </div>
      </header>

      {/* PALETTE DE COMMANDES (CTRL+K) */}
      <CommandPalette
        isOpen={isCommandPaletteOpen}
        onClose={() => setIsCommandPaletteOpen(false)}
        onNavigate={(tab) => {
          onNavigate?.(tab);
          setIsCommandPaletteOpen(false);
        }}
        userRole={userRole}
      />
    </>
  );
};
