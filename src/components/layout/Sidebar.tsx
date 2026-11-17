import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import ReactDOM from 'react-dom';
import {
  Home,
  Users,
  MessageSquare,
  Trophy,
  Wallet,
  Settings,
  HelpCircle,
  LogOut,
  ChevronDown,
  ChevronRight,
  GraduationCap,
  School,
  Lock,
  Sparkles,
  ShieldCheck,
  UserCheck,
  CreditCard,
  Award,
  BookOpen,
  Calendar,
  Banknote,
  PieChart,
  TrendingUp,
  UserCog,
  Briefcase,
  CalendarOff,
  CalendarCheck,
  FileText,
  History,
  HeartPulse,
  Utensils,
  Bus,
  BookMarked,
  Building2,
  CheckCircle2,
  ClipboardList,
  FileCheck,
  XCircle,
  Sliders,
  Clock,
  Smartphone,
  Sun,
  Moon,
  Plus,
  BarChart3,
  Receipt,
  Calculator,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react';
import { RôleSystème } from '../../types';
import { LocalDatabaseService } from '../../services/localDatabase';
import { useSchoolConfig } from '../../hooks/useSchoolConfig';
import { useThemeConfig } from '../../hooks/useThemeConfig';
import { hasTabAccess } from '../../utils/permissions';

interface SidebarProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  userRole: RôleSystème;
  isOnline: boolean;
  isCollapsed?: boolean;
  toggleSidebar?: () => void;
  isDarkMode?: boolean;
  toggleTheme?: () => void;
  onOpenAccountSwitcher?: () => void;
}

interface SubMenuItem {
  id: string;
  label: string;
  icon: React.ElementType;
  badge?: string | number;
  badgeColor?: string;
}

interface SectionCategory {
  key: string;
  title: string;
  icon: React.ElementType;
  items: SubMenuItem[];
}

interface PopoverState {
  key: string;
  top: number;
  left: number;
}

const roleLabelMap: Record<string, string> = {
  PROMOTEUR_ADMIN: 'Promoteur / Admin',
  PREFET_DIRECTEUR: 'Préfet des Études',
  DIRECTEUR_ECOLE: 'Directeur d’école (Maternelle & Primaire)',
  DIRECTEUR_ETUDES: 'Directeur des Études',
  DIRECTEUR_DISCIPLINE: 'Dir. Discipline',
  COMPTABLE: 'Comptable Général',
  TITULAIRE: 'Enseignant Titulaire',
  ENSEIGNANT: 'Professeur / Enseignant',
  PARENT_ELEVE: 'Parent d\'Élève',
};

/* ── Portail "flyout" en mode réduit avec icônes structurées ── */
const FlyoutPortal: React.FC<{
  popover: PopoverState;
  title: string;
  items: SubMenuItem[];
  icon: React.ElementType;
  color?: string;
  activeTab: string;
  onSelect: (id: string) => void;
  onMouseEnter: () => void;
  onMouseLeave: () => void;
}> = ({ popover, title, items, icon: IconComp, activeTab, onSelect, onMouseEnter, onMouseLeave }) => {
  return ReactDOM.createPortal(
    <div
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      className="p-2 space-y-1 select-none animate-scale-in border border-slate-300 dark:border-slate-700 shadow-2xl bg-white dark:bg-slate-900 transition-all duration-150"
      style={{
        position: 'fixed',
        top: popover.top,
        left: popover.left,
        zIndex: 99999,
        width: 250,
      }}
    >
      <div className="px-3 py-2 flex items-center gap-2.5 border-b border-slate-100 dark:border-slate-800 mb-1">
        <div className="w-6 h-6 flex items-center justify-center shrink-0 bg-indigo-50 dark:bg-indigo-950/70 border border-indigo-200 dark:border-indigo-800 text-indigo-600 dark:text-indigo-400">
          <IconComp className="w-3.5 h-3.5 stroke-[2]" />
        </div>
        <span className="font-bold text-[11.5px] text-slate-800 dark:text-slate-200 tracking-wide uppercase">
          {title}
        </span>
      </div>
      <div className="py-1 space-y-1 max-h-80 overflow-y-auto sidebar-scroll">
        {items.map((sub) => {
          const isActive = activeTab === sub.id;
          const SubIcon = sub.icon;
          return (
            <button
              key={sub.id}
              onClick={() => onSelect(sub.id)}
              className={`group w-full flex items-center gap-2.5 px-3 h-8.5 text-xs transition-all duration-200 cursor-pointer text-left outline-none border-l-2 select-none ${
                isActive
                  ? 'bg-indigo-50 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 font-semibold border-indigo-600 dark:border-indigo-400 pl-2.5 shadow-2xs'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/60 hover:text-slate-950 dark:hover:text-white font-medium border-transparent hover:translate-x-0.5'
              }`}
            >
              <SubIcon className={`w-3.5 h-3.5 shrink-0 transition-transform duration-200 ${isActive ? 'text-indigo-600 dark:text-indigo-400 stroke-[2.2]' : 'text-slate-400 dark:text-slate-500 group-hover:text-indigo-500 stroke-[1.8] group-hover:scale-110'}`} />
              <span className="flex-1 truncate tracking-tight text-[11.5px]">
                {sub.label}
              </span>
              {sub.badge !== undefined && (
                <span className="px-1.5 py-0.5 leading-none font-semibold shrink-0 bg-indigo-100 dark:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300 text-[10px] tabular-nums border border-indigo-200 dark:border-indigo-800/60">
                  {sub.badge}
                </span>
              )}
              {isActive && <span className="w-1.5 h-1.5 rounded-none bg-indigo-600 dark:bg-indigo-400 shrink-0" />}
            </button>
          );
        })}
      </div>
    </div>,
    document.body
  );
};

/* ── Accordéon avec transition de hauteur fluide ── */
const Accordion: React.FC<{ open: boolean; children: React.ReactNode }> = ({ open, children }) => (
  <div
    className="grid transition-[grid-template-rows] duration-250 ease-out"
    style={{ gridTemplateRows: open ? '1fr' : '0fr' }}
  >
    <div className="overflow-hidden min-h-0">
      {children}
    </div>
  </div>
);

/* ── Élément de navigation simple Desktop ERP ── */
const NavItem: React.FC<{
  icon: React.ElementType;
  label: string;
  active: boolean;
  collapsed: boolean;
  onClick: () => void;
}> = ({ icon: Icon, label, active, collapsed, onClick }) => {
  if (collapsed) {
    return (
      <button
        onClick={onClick}
        title={label}
        className={`w-10 h-10 mx-auto flex items-center justify-center transition-all duration-200 outline-none cursor-pointer border ${
          active
            ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
            : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/80 border-transparent hover:border-slate-200 dark:hover:border-slate-700'
        }`}
      >
        <Icon className={`w-4.5 h-4.5 shrink-0 transition-transform duration-200 ${active ? 'stroke-[2.2]' : 'stroke-[1.8] hover:scale-110'}`} />
      </button>
    );
  }
  return (
    <button
      onClick={onClick}
      className={`group w-full flex items-center gap-3 px-3 h-10 text-xs transition-all duration-200 outline-none cursor-pointer text-left border-l-3 select-none ${
        active
          ? 'bg-indigo-50/90 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 font-semibold border-indigo-600 dark:border-indigo-400 shadow-2xs'
          : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100/90 dark:hover:bg-slate-800/70 hover:text-slate-950 dark:hover:text-white font-medium border-transparent'
      }`}
    >
      <div className={`w-6.5 h-6.5 flex items-center justify-center shrink-0 border transition-all duration-200 ${
        active
          ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs'
          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700 group-hover:bg-indigo-50 dark:group-hover:bg-indigo-950/60 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 group-hover:border-indigo-200 dark:group-hover:border-indigo-800 group-hover:scale-105'
      }`}>
        <Icon className="w-3.5 h-3.5 stroke-[2]" />
      </div>
      <span className="flex-1 truncate tracking-tight text-[12px] group-hover:translate-x-0.5 transition-transform duration-200">
        {label}
      </span>
      {active && <span className="w-1.5 h-4 bg-indigo-600 dark:bg-indigo-400 shrink-0 shadow-sm" />}
    </button>
  );
};

/* ── Catégorie avec sous-menu Desktop ERP ── */
const Section: React.FC<{
  section: SectionCategory;
  active: boolean;
  expanded: boolean;
  activeTab: string;
  collapsed: boolean;
  onToggle: () => void;
  onSelect: (id: string) => void;
  onMouseEnter: () => void;
  onMouseLeave: () => void;
  sectionRef: (el: HTMLDivElement | null) => void;
}> = ({
  section,
  active,
  expanded,
  activeTab,
  collapsed,
  onToggle,
  onSelect,
  onMouseEnter,
  onMouseLeave,
  sectionRef,
}) => {
  const SectionIcon = section.icon;
  if (collapsed) {
    return (
      <div
        key={section.key}
        className="relative"
        ref={sectionRef}
        onMouseEnter={onMouseEnter}
        onMouseLeave={onMouseLeave}
      >
        <button
          onClick={onToggle}
          className={`w-10 h-10 mx-auto flex items-center justify-center transition-all duration-200 outline-none cursor-pointer border ${
            active
              ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
              : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/80 border-transparent hover:border-slate-200 dark:hover:border-slate-700'
          }`}
          title={section.title}
        >
          <SectionIcon className={`w-4.5 h-4.5 shrink-0 transition-transform duration-200 ${active ? 'stroke-[2.2]' : 'stroke-[1.8] hover:scale-110'}`} />
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-1">
      <button
        type="button"
        onClick={onToggle}
        className={`group/header w-full flex items-center gap-2.5 px-3 h-9.5 text-left transition-all duration-200 outline-none cursor-pointer border-l-3 select-none ${
          active
            ? 'text-indigo-900 dark:text-indigo-100 font-bold bg-indigo-50/80 dark:bg-indigo-950/50 border-indigo-600 dark:border-indigo-400 shadow-2xs'
            : 'text-slate-800 dark:text-slate-200 hover:bg-slate-100/90 dark:hover:bg-slate-800/70 hover:text-slate-950 dark:hover:text-white font-semibold border-transparent'
        }`}
      >
        <div className={`w-6.5 h-6.5 flex items-center justify-center shrink-0 border transition-all duration-200 ${
          active
            ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs'
            : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 group-hover/header:bg-indigo-50 dark:group-hover/header:bg-indigo-950/60 group-hover/header:text-indigo-600 dark:group-hover/header:text-indigo-400 group-hover/header:border-indigo-200 dark:group-hover/header:border-indigo-800 group-hover/header:scale-105'
        }`}>
          <SectionIcon className="w-3.5 h-3.5 stroke-[2]" />
        </div>
        <span className="flex-1 text-[11px] font-bold tracking-wider truncate uppercase group-hover/header:translate-x-0.5 transition-transform duration-200">
          {section.title}
        </span>

        <div className="w-5 h-5 flex items-center justify-center shrink-0">
          <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-250 ease-out ${expanded ? 'rotate-180 text-indigo-600 dark:text-indigo-400' : 'text-slate-400 group-hover/header:text-slate-600 dark:group-hover/header:text-slate-300'}`} />
        </div>
      </button>

      <Accordion open={expanded}>
        <div className="py-1 space-y-1 border-l-2 border-indigo-100 dark:border-indigo-950/70 ml-4.5 pl-2.5 my-1">
          {section.items.map((sub) => {
            const SubIcon = sub.icon;
            const isActive = activeTab === sub.id;
            return (
              <button
                key={sub.id}
                onClick={() => onSelect(sub.id)}
                className={`group w-full flex items-center gap-2.5 px-2.5 h-8.5 text-xs transition-all duration-200 outline-none cursor-pointer text-left border-l-2 select-none ${
                  isActive
                    ? 'bg-indigo-50 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 font-semibold border-indigo-600 dark:border-indigo-400 pl-2 shadow-2xs'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-white font-medium border-transparent hover:translate-x-0.5'
                }`}
              >
                <SubIcon className={`w-3.5 h-3.5 shrink-0 transition-transform duration-200 ${isActive ? 'text-indigo-600 dark:text-indigo-400 stroke-[2.2]' : 'text-slate-400 dark:text-slate-500 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 stroke-[1.8] group-hover:scale-110'}`} />
                <span className="flex-1 truncate tracking-tight text-[11.5px]">
                  {sub.label}
                </span>
                {sub.badge !== undefined && (
                  <span className={`px-1.5 py-0.5 leading-none font-semibold shrink-0 text-[10px] tabular-nums border ${
                    sub.badgeColor || 'bg-indigo-100 dark:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800/60'
                  }`}>
                    {sub.badge}
                  </span>
                )}
                {isActive && <span className="w-1.5 h-1.5 rounded-none bg-indigo-600 dark:bg-indigo-400 shrink-0 shadow-2xs" />}
              </button>
            );
          })}
        </div>
      </Accordion>
    </div>
  );
};

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  setActiveTab,
  userRole,
  isOnline,
  isCollapsed = false,
  toggleSidebar,
  isDarkMode,
  toggleTheme,
  onOpenAccountSwitcher,
}) => {
  const { config } = useSchoolConfig();
  const { resolvedTheme, toggleTheme: hookToggleTheme } = useThemeConfig();
  const currentTheme = isDarkMode !== undefined ? (isDarkMode ? 'dark' : 'light') : resolvedTheme;
  const handleToggleTheme = toggleTheme || hookToggleTheme;
  const [activePopover, setActivePopover] = useState<PopoverState | null>(null);
  const popoverTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const sectionRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const [expandedSection, setExpandedSection] = useState<string | null>(null);

  const [currentTime, setCurrentTime] = useState<string>(new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));

  const [counts, setCounts] = useState<{ eleves: number; teachers: number; yearName: string; unpaidInvoices: number }>({
    eleves: 0,
    teachers: 0,
    yearName: '2025–2026',
    unpaidInvoices: 0,
  });

  useEffect(() => {
    let isMounted = true;
    const loadCounts = async () => {
      const [eleves, staff, years, invoices] = await Promise.all([
        LocalDatabaseService.getEleves().catch(() => []),
        LocalDatabaseService.getStaff().catch(() => []),
        LocalDatabaseService.getSchoolYears().catch(() => []),
        LocalDatabaseService.getInvoices().catch(() => []),
      ]);
      if (!isMounted) return;
      const activeY = years.find(y => y.statut === 'EN_COURS') || years[0];
      const unpaid = invoices.filter(i => i.statut !== 'PAYE').length;
      setCounts({
        eleves: eleves.length,
        teachers: staff.filter(s => s.role === 'ENSEIGNANT').length,
        yearName: activeY?.nom || '2025–2026',
        unpaidInvoices: unpaid,
      });
    };
    loadCounts();
    return () => { isMounted = false; };
  }, [activeTab]);

  const isTeacherRole = userRole === 'ENSEIGNANT' || userRole === 'TITULAIRE';

  const getSectionForTab = (tab: string): string | null => {
    if (['dashboard'].includes(tab)) return isTeacherRole ? 'mon_enseignement' : null;
    if (['apprenants', 'students', 'classes', 'grades', 'examens', 'schedule', 'subjects'].includes(tab)) return isTeacherRole ? 'mon_enseignement' : 'pedagogie';
    if (['invoices', 'cash', 'payroll', 'fees', 'accounting', 'reports', 'expenses', 'analytics'].includes(tab)) return 'finances';
    if (['deliberation'].includes(tab)) return isTeacherRole ? 'outils_prof' : 'administration';
    if (['teachers', 'hr', 'leaves', 'pointage', 'documents', 'years'].includes(tab)) return isTeacherRole ? 'outils_prof' : 'administration';
    if (['discipline', 'infirmerie', 'cantine', 'transport', 'library', 'ressources'].includes(tab)) return 'services';
    if (['users', 'audit', 'license', 'settings'].includes(tab)) return 'system';
    return null;
  };

  useEffect(() => {
    if (!isCollapsed) setActivePopover(null);
  }, [isCollapsed]);

  const openPopover = useCallback((key: string) => {
    if (popoverTimeoutRef.current) clearTimeout(popoverTimeoutRef.current);
    const el = sectionRefs.current[key];
    if (!el) return;
    const rect = el.getBoundingClientRect();
    setActivePopover({ key, top: rect.top, left: rect.right + 8 });
  }, []);

  const closePopover = useCallback((immediate = false) => {
    if (popoverTimeoutRef.current) clearTimeout(popoverTimeoutRef.current);
    if (immediate) {
      setActivePopover(null);
    } else {
      popoverTimeoutRef.current = setTimeout(() => setActivePopover(null), 180);
    }
  }, []);

  const handleSectionClick = (sectionKey: string) => {
    if (isCollapsed) {
      if (activePopover?.key === sectionKey) closePopover(true);
      else openPopover(sectionKey);
    } else {
      setExpandedSection(prev => (prev === sectionKey ? null : sectionKey));
    }
  };

  const handleMouseEnterSection = (sectionKey: string) => {
    if (isCollapsed) openPopover(sectionKey);
  };

  const handleMouseLeaveSection = () => {
    if (isCollapsed) closePopover();
  };

  const selectSubTab = (tabId: string) => {
    setActiveTab(tabId);
    closePopover(true);
  };

  const activeSection = getSectionForTab(activeTab);

  useEffect(() => {
    setExpandedSection(activeSection);
  }, [activeSection]);

  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const formattedDate = useMemo(() => {
    return new Date().toLocaleDateString('fr-FR', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    });
  }, []);

  const pedagogieItems: SubMenuItem[] = [
    { id: 'students',   label: 'Dossiers Élèves (RDC)', icon: UserCheck, badge: counts.eleves > 0 ? counts.eleves : undefined },
    { id: 'classes',    label: 'Classes & Promotions', icon: School },
    { id: 'grades',     label: 'Cotes & Bulletins', icon: Award },
    { id: 'examens',    label: 'Évaluations & Examens', icon: Sparkles },
    { id: 'schedule',   label: 'Emplois du Temps', icon: Calendar },
    { id: 'subjects',   label: 'Matières & Coefficients', icon: BookOpen },
  ];

  const financesItems: SubMenuItem[] = [
    { id: 'invoices',   label: 'Factures & Recouvrement', icon: Receipt, badge: counts.unpaidInvoices > 0 ? counts.unpaidInvoices : undefined, badgeColor: 'bg-amber-500/15 text-amber-600 dark:text-amber-300 border-amber-500/30' },
    { id: 'cash',       label: 'Caisse & Dépenses',       icon: Wallet },
    { id: 'payroll',    label: 'Paie & Primes',           icon: Banknote },
    { id: 'fees',       label: 'Frais Scolaires',         icon: PieChart },
    { id: 'analytics',  label: 'Analytique Financière',  icon: TrendingUp },
    { id: 'accounting', label: 'Comptabilité',            icon: Calculator },
    { id: 'reports',    label: 'Rapports Financiers',     icon: BarChart3 },
  ];

  const adminItems: SubMenuItem[] = [
    { id: 'deliberation', label: 'Délibérations', icon: FileCheck },
    { id: 'teachers',  label: 'Gestion Enseignants',      icon: UserCog, badge: counts.teachers > 0 ? counts.teachers : undefined },
    { id: 'hr',        label: 'Dossiers Personnel Admin', icon: Users },
    { id: 'leaves',    label: 'Congés & Absences',        icon: CalendarOff },
    { id: 'pointage',  label: 'Pointage & Présence',      icon: CalendarCheck },
    { id: 'documents', label: 'Documents',                icon: FileText },
    { id: 'years',     label: 'Années Scolaires',         icon: History },
  ];

  const servicesItems: SubMenuItem[] = [
    { id: 'discipline',  label: 'Discipline & Conduite', icon: ShieldCheck },
    { id: 'ressources',  label: 'Équipements & Atelier', icon: Smartphone },
    { id: 'infirmerie',  label: 'Infirmerie & Santé', icon: HeartPulse },
    { id: 'cantine',     label: 'Cantine & Garderie', icon: Utensils },
    { id: 'transport',   label: 'Transport Scolaire', icon: Bus },
    { id: 'library',     label: 'Bibliothèque & CDI', icon: BookMarked },
  ];

  const systemItems: SubMenuItem[] = [
    { id: 'users',     label: 'Comptes Utilisateurs',     icon: Lock },
    { id: 'audit',     label: 'Journal d\'Audit',         icon: Sliders },
    { id: 'license',   label: 'Licence & Synchronisation', icon: ShieldCheck },
    { id: 'settings',  label: 'Paramètres Établissement', icon: Settings },
  ];

  // ── Menu spécifique Enseignant / Titulaire ─────────────────────────────────
  const teacherSections: SectionCategory[] = [
    {
      key: 'mon_enseignement',
      title: 'Mon Enseignement',
      icon: GraduationCap,

      items: [
        { id: 'dashboard', label: 'Tableau de Bord', icon: Home },
        { id: 'examens', label: 'Mes Épreuves & Évaluations', icon: ClipboardList },
        { id: 'schedule', label: 'Mon Emploi du Temps', icon: Calendar },
        { id: 'grades', label: 'Mes Cotes & Bulletins', icon: Award },
      ],
    },
    {
      key: 'ma_classe',
      title: 'Ma Classe',
      icon: School,

      items: [
        { id: 'students', label: 'Mes Élèves', icon: UserCheck, badge: isTeacherRole ? counts.eleves : undefined },
        { id: 'classes', label: 'Ma Classe', icon: School },
        { id: 'pointage', label: 'Présences & Pointage', icon: CalendarCheck },
      ],
    },
    {
      key: 'outils_prof',
      title: 'Mes Outils',
      icon: Briefcase,

      items: [
        { id: 'documents', label: 'Documents', icon: FileText },
      ],
    },
  ];

  const adminSections: SectionCategory[] = [
    {
      key: 'pedagogie',
      title: 'Pédagogie & Élèves',
      icon: GraduationCap,
      items: pedagogieItems,
    },
    {
      key: 'finances',
      title: 'Finances & Caisse',
      icon: Wallet,
      items: financesItems,
    },
    {
      key: 'administration',
      title: 'Administration & RH',
      icon: Users,

      items: adminItems,
    },
    {
      key: 'services',
      title: 'Vie Scolaire & Services',
      icon: Trophy,

      items: servicesItems,
    },
    {
      key: 'system',
      title: 'Système & Sécurité',
      icon: Settings,

      items: systemItems,
    },
  ];

  const sections = isTeacherRole ? teacherSections : adminSections;

  const visibleSections = useMemo(() => {
    return sections
      .map(sec => ({
        ...sec,
        items: sec.items.filter(item => hasTabAccess(userRole, item.id)),
      }))
      .filter(sec => sec.items.length > 0);
  }, [userRole, counts, sections]);

  const schoolName = config?.schoolName || 'ECOLISA';

  return (
    <>
      <aside
        className={`h-full flex flex-col select-none shrink-0 z-30 transition-all duration-300 relative border-r overflow-hidden ${
          isCollapsed ? 'w-[64px]' : 'w-[264px]'
        }`}
        style={{
          background: 'var(--sidebar-bg)',
          borderColor: 'var(--sidebar-border)',
          color: 'var(--sidebar-text-title)',
        }}
      >
        {/* HEADER BRAND & LOGO DESKTOP PRO (HAUTE VISIBILITÉ & MISE EN VALEUR DU LOGO) */}
        <div
          className="shrink-0 p-3 border-b relative"
          style={{ borderColor: 'var(--sidebar-border)', background: 'var(--sidebar-header-bg)' }}
        >
          {isCollapsed ? (
            <div className="flex flex-col items-center gap-2 py-1">
              {toggleSidebar && (
                <button
                  type="button"
                  onClick={toggleSidebar}
                  title="Déplier le menu latéral (Ctrl+B)"
                  className="w-10 h-10 flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/70 border border-slate-200 dark:border-slate-800 transition-all duration-200 cursor-pointer"
                >
                  <PanelLeftOpen className="w-4.5 h-4.5 stroke-[2]" />
                </button>
              )}

              <div
                className="w-11 h-11 p-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-center overflow-hidden cursor-pointer group shadow-2xs shrink-0 hover:border-indigo-500 transition-all duration-200"
                onClick={() => setActiveTab('dashboard')}
                title={schoolName}
              >
                {config?.logoUrl ? (
                  <img
                    src={config.logoUrl}
                    alt={schoolName}
                    className="w-full h-full max-w-full max-h-full object-contain block transition-transform duration-200 group-hover:scale-105"
                    style={{ maxWidth: '100%', maxHeight: '100%' }}
                  />
                ) : (
                  <School className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                )}
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-2.5">
              {/* Header Top Action Bar: Titre discret & Bouton Réduire */}
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold tracking-wider uppercase text-slate-400 dark:text-slate-500">
                  Système Scolaire EPST
                </span>

                {toggleSidebar && (
                  <button
                    type="button"
                    onClick={toggleSidebar}
                    title="Réduire le menu latéral (Ctrl+B)"
                    className="w-7 h-7 flex items-center justify-center text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/70 border border-transparent hover:border-indigo-200 dark:hover:border-indigo-800 transition-all duration-200 cursor-pointer shrink-0"
                  >
                    <PanelLeftClose className="w-4 h-4 stroke-[2]" />
                  </button>
                )}
              </div>

              {/* Showcase Box: Logo large et mis en valeur occupant la largeur disponible */}
              <div
                className="group flex flex-col items-center justify-center p-3 bg-white/70 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800/80 hover:border-indigo-400/80 dark:hover:border-indigo-700 shadow-2xs hover:shadow-xs transition-all duration-300 cursor-pointer"
                onClick={() => setActiveTab('dashboard')}
                title="Aller au Tableau de Bord"
              >
                <div className="w-full flex items-center justify-center min-h-[90px] max-h-[115px] py-1 overflow-hidden">
                  {config?.logoUrl ? (
                    <img
                      src={config.logoUrl}
                      alt={schoolName}
                      className="w-auto h-auto max-h-[105px] max-w-[215px] object-contain block transition-transform duration-300 group-hover:scale-105 filter drop-shadow-sm"
                      style={{ maxWidth: '100%', maxHeight: '105px' }}
                    />
                  ) : (
                    <div className="w-16 h-16 bg-indigo-50 dark:bg-indigo-950/80 border border-indigo-200 dark:border-indigo-800 flex items-center justify-center text-indigo-600 dark:text-indigo-400 group-hover:scale-105 transition-transform duration-300">
                      <School className="w-8 h-8" />
                    </div>
                  )}
                </div>

                <h1
                  className="mt-2 text-center font-bold text-xs tracking-tight text-slate-900 dark:text-slate-100 uppercase line-clamp-2 leading-tight group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors"
                  title={schoolName}
                >
                  {schoolName}
                </h1>

                <div className="flex items-center justify-center gap-1.5 mt-1.5">
                  <span className="px-1.5 py-0.5 text-[9.5px] font-bold bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-800/80 uppercase tracking-wide">
                    {counts.yearName}
                  </span>
                  <span className="text-slate-300 dark:text-slate-700">·</span>
                  <span className="text-[9.5px] font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                    RDC EPST
                  </span>
                </div>
              </div>

              {/* Barre sous-titre date / heure aérée */}
              <div className="flex items-center justify-between px-2.5 py-1.5 bg-slate-100/80 dark:bg-slate-900/80 border border-slate-200/80 dark:border-slate-800/80 text-[10.5px]">
                <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400 font-medium">
                  <Clock className="w-3 h-3 text-indigo-500 shrink-0" />
                  <span className="capitalize">{formattedDate}</span>
                </div>
                <span className="font-mono font-semibold text-indigo-600 dark:text-indigo-400 tabular-nums">
                  {currentTime}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Navigation principale */}
        <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-2 sidebar-scroll">
          <NavItem
            icon={Home}
            label="Tableau de Bord"
            active={activeTab === 'dashboard'}
            collapsed={isCollapsed}
            onClick={() => setActiveTab('dashboard')}
          />

          {visibleSections.map((section) => (
            <Section
              key={section.key}
              section={section}
              active={activeSection === section.key}
              expanded={expandedSection === section.key}
              activeTab={activeTab}
              collapsed={isCollapsed}
              onToggle={() => handleSectionClick(section.key)}
              onSelect={selectSubTab}
              onMouseEnter={() => handleMouseEnterSection(section.key)}
              onMouseLeave={handleMouseLeaveSection}
              sectionRef={(el) => { sectionRefs.current[section.key] = el; }}
            />
          ))}
        </nav>

        {/* FOOTER UTILISATEUR & CONTRÔLE RAPIDE (DESKTOP ERP) */}
        <div
          className="shrink-0 p-3 border-t"
          style={{ borderColor: 'var(--sidebar-border)', background: 'var(--sidebar-footer-bg)' }}
        >
          {isCollapsed ? (
            <div className="flex flex-col items-center gap-2 py-1">
              <button
                type="button"
                onClick={handleToggleTheme}
                title={currentTheme === 'dark' ? 'Passer en Mode Clair' : 'Passer en Mode Sombre'}
                className="w-10 h-10 flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 transition-all duration-200 cursor-pointer"
              >
                {currentTheme === 'dark' ? (
                  <Sun className="w-4 h-4 text-amber-400 hover:rotate-45 transition-transform" />
                ) : (
                  <Moon className="w-4 h-4 text-indigo-600 hover:-rotate-12 transition-transform" />
                )}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('settings')}
                title="Paramètres Établissement"
                className="w-10 h-10 flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 transition-all duration-200 cursor-pointer"
              >
                <Settings className="w-4 h-4 hover:rotate-90 transition-transform duration-300" />
              </button>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2">
              {/* Profil Utilisateur / Rôle */}
              <div
                onClick={() => onOpenAccountSwitcher ? onOpenAccountSwitcher() : setActiveTab('users')}
                className="flex items-center gap-2.5 min-w-0 flex-1 p-1.5 bg-white/70 dark:bg-slate-900/70 hover:bg-indigo-50/70 dark:hover:bg-indigo-950/40 border border-slate-200/90 dark:border-slate-800 hover:border-indigo-300 dark:hover:border-indigo-800 transition-all duration-200 cursor-pointer shadow-2xs group"
                title="Cliquer pour changer de compte en toute sécurité"
              >
                <div className="w-8 h-8 bg-indigo-100 dark:bg-indigo-950/80 border border-indigo-200 dark:border-indigo-800 flex items-center justify-center shrink-0 text-indigo-700 dark:text-indigo-300 group-hover:scale-105 transition-transform duration-200">
                  <UserCheck className="w-4 h-4 stroke-[2]" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[11.5px] font-bold text-slate-900 dark:text-slate-100 truncate leading-tight group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                    {roleLabelMap[userRole] || userRole}
                  </p>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    <span className={`w-1.5 h-1.5 rounded-full ${isOnline ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                    <span className="text-[9.5px] text-slate-500 dark:text-slate-400 font-medium truncate">
                      {isOnline ? 'En ligne' : 'SQLite Local'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Boutons rapides Thème & Paramètres */}
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={handleToggleTheme}
                  title={currentTheme === 'dark' ? 'Passer en Mode Clair' : 'Passer en Mode Sombre'}
                  className="w-8 h-8 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 shadow-2xs transition-all duration-200 cursor-pointer"
                >
                  {currentTheme === 'dark' ? (
                    <Sun className="w-4 h-4 text-amber-400 hover:rotate-45 transition-transform" />
                  ) : (
                    <Moon className="w-4 h-4 text-indigo-600 hover:-rotate-12 transition-transform" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('settings')}
                  title="Paramètres Établissement"
                  className="w-8 h-8 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 shadow-2xs transition-all duration-200 cursor-pointer"
                >
                  <Settings className="w-4 h-4 hover:rotate-90 transition-transform duration-300" />
                </button>
              </div>
            </div>
          )}
        </div>

      </aside>

      {/* Flyout Popovers in Collapsed Mode */}
      {isCollapsed && activePopover && (() => {
        const activeSectionData = visibleSections.find(s => s.key === activePopover.key);
        return (
          <FlyoutPortal
            popover={activePopover}
            title={activeSectionData?.title || ''}
            items={activeSectionData?.items || []}
            icon={activeSectionData?.icon || GraduationCap}
            activeTab={activeTab}
            onSelect={selectSubTab}
            onMouseEnter={() => {
              if (popoverTimeoutRef.current) clearTimeout(popoverTimeoutRef.current);
            }}
            onMouseLeave={() => closePopover()}
          />
        );
      })()}
    </>
  );
};