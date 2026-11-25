import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  BookOpen,
  School,
  Users,
  Plus,
  Search,
  Filter,
  Grid,
  List,
  Edit3,
  Trash2,
  Eye,
  ArrowRight,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Building,
  UserCheck,
  UserX,
  Sparkles,
  Printer,
  ChevronRight,
  Layers,
  GraduationCap,
  RefreshCw,
  X,
  ShieldCheck,
  Award,
  Check,
  FileSpreadsheet,
  MoreVertical,
  Maximize2,
  Minimize2,
  Copy,
  CheckSquare,
  Square,
  DollarSign,
  FileText,
  Sliders,
  CalendarDays,
  TrendingUp,
  ToggleLeft,
  ToggleRight,
  ShieldAlert,
  Info
} from 'lucide-react';
import {
  ClasseScolaire,
  SalleConfig,
  MembrePersonnel,
  AnneeScolaireConfig,
  Eleve,
  OptionConfig,
  FactureEleve,
  HistoriqueInscription
} from '../../types';
import { formatClassSelectOptions } from '../../utils/academicContext';
import { LocalDatabaseService } from '../../services/localDatabase';
import { CustomSelect, SelectOption } from '../common/CustomSelect';
import { Pagination } from '../common/Pagination';
import { usePagination } from '../../hooks/usePagination';
import { useSearchTarget } from '../../hooks/useSearchTarget';
import { ClassFormModal } from './ClassFormModal';
import { RoomFormModal } from './RoomFormModal';
import { BulkAddClassesModal } from './BulkAddClassesModal';
import { OptionFormModal } from './OptionFormModal';
import { AddOptionToYearModal } from './AddOptionToYearModal';
import { OPTIONS_EPST } from '../../data/referentielEPST';
import { showToast } from '../common/ToastNotification';
import { uuid } from '../../utils/feeTranches';

interface ClassesPromotionsManagerProps {
  onNavigateToStudents?: (classId?: string) => void;
  activeSchoolYear?: string;
}

const cycleOptions: SelectOption[] = [
  { value: 'ALL', label: 'Tous les Cycles Scolaires' },
  { value: 'MATERNELLE', label: 'Maternelle (Petite, Moyenne, Grande)' },
  { value: 'PRIMAIRE', label: 'Primaire (1ère à 6ème Éducation de Base)' },
  { value: 'SECONDAIRE_CTEB', label: 'CTEB (7ème & 8ème Terminal Base)' },
  { value: 'HUMANITES', label: 'Humanités (Math-Phys, Bio-Chim, Comm, Ped, etc.)' },
];

const optionFilterOptions: SelectOption[] = [
  { value: 'ALL', label: 'Toutes les Options & Sections' },
  { value: 'TRONC_COMMUN', label: 'Tronc Commun / Sans Option' },
  { value: 'Math-Physique', label: 'Math-Physique' },
  { value: 'Biologie-Chimie', label: 'Biologie-Chimie' },
  { value: 'Commerciale', label: 'Commerciale & Gestion' },
  { value: 'Pédagogie', label: 'Pédagogie Générale' },
  { value: 'Littéraire', label: 'Littéraire & Philosophie' },
  { value: 'Electricite', label: 'Électricité Technique' },
  { value: 'Mecanique', label: 'Mécanique Générale' },
];

interface ClassActionsMenuProps {
  classData: ClasseScolaire;
  onView: () => void;
  onEdit: () => void;
  onDelete: () => void;
  isOpen: boolean;
  onToggle: () => void;
  canEdit?: boolean;
}

const ClassActionsMenu: React.FC<ClassActionsMenuProps> = ({
  classData, onView, onEdit, onDelete, isOpen, onToggle, canEdit = true,
}) => {
  const menuRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (!isOpen) return;
    const handleClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onToggle();
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [isOpen, onToggle]);

  return (
    <div className="relative" ref={menuRef}>
      <button
        onClick={onToggle}
        className="p-2 rounded-none text-slate-500 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-slate-500/10 transition-all cursor-pointer"
        title="Options"
      >
        <MoreVertical className="w-4 h-4" />
      </button>
      {isOpen && (
        <div
          className="absolute right-0 top-full mt-2 w-52 p-2 rounded-none border shadow-2xl shadow-slate-950/20 z-50 animate-scale-in overflow-hidden"
          style={{ background: 'var(--sidebar-popover-bg)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
        >
          <div className="px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400 border-b mb-1" style={{ borderColor: 'var(--border)' }}>
            Actions
          </div>
          <button
            onClick={() => { onView(); onToggle(); }}
            className="w-full px-3 py-2 text-left text-xs font-bold rounded-none hover:bg-indigo-500/10 text-slate-700 dark:text-slate-200 flex items-center gap-2.5 transition-all cursor-pointer"
          >
            <div className="w-7 h-7 rounded-none bg-indigo-500/10 flex items-center justify-center">
              <Eye className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            </div>
            Voir les élèves
          </button>
          {canEdit && (
            <>
              <button
                onClick={() => { onEdit(); onToggle(); }}
                className="w-full px-3 py-2 text-left text-xs font-bold rounded-none hover:bg-indigo-500/10 text-slate-700 dark:text-slate-200 flex items-center gap-2.5 transition-all cursor-pointer"
              >
                <div className="w-7 h-7 rounded-none bg-slate-500/10 flex items-center justify-center">
                  <Edit3 className="w-4 h-4 text-slate-600 dark:text-slate-300" />
                </div>
                Modifier
              </button>
              <div className="h-px my-1.5" style={{ background: 'var(--border)' }} />
              <button
                onClick={() => { onDelete(); onToggle(); }}
                className="w-full px-3 py-2 text-left text-xs font-bold rounded-none hover:bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center gap-2.5 transition-all cursor-pointer"
              >
                <div className="w-7 h-7 rounded-none bg-rose-500/10 flex items-center justify-center">
                  <Trash2 className="w-4 h-4 text-rose-600" />
                </div>
                Supprimer
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
};

export const ClassesPromotionsManager: React.FC<ClassesPromotionsManagerProps> = ({ onNavigateToStudents, activeSchoolYear }) => {
  // State principal
  const [classes, setClasses] = useState<ClasseScolaire[]>([]);
  const [salles, setSalles] = useState<SalleConfig[]>([]);
  const [eleves, setEleves] = useState<Eleve[]>([]);
  const [teachers, setTeachers] = useState<MembrePersonnel[]>([]);
  const [schoolYears, setSchoolYears] = useState<AnneeScolaireConfig[]>([]);
  const [loading, setLoading] = useState(true);

  // Année scolaire filtrée
  const [selectedYearId, setSelectedYearId] = useState<string>('ALL');

  // Filtres & Navigation
  const [activeTab, setActiveTab] = useState<'promotions' | 'cycles' | 'passage' | 'locaux'>('promotions');
  const [cycleFilter, setCycleFilter] = useState<string>('ALL');
  const [optionFilter, setOptionFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');

  // Modales & Sélection
  const [isClassModalOpen, setIsClassModalOpen] = useState(false);
  const [isBulkAddModalOpen, setIsBulkAddModalOpen] = useState(false);
  const [editingClass, setEditingClass] = useState<ClasseScolaire | null>(null);
  const [openClassMenuId, setOpenClassMenuId] = useState<string | null>(null);
  const [isRoomModalOpen, setIsRoomModalOpen] = useState(false);
  const [editingRoom, setEditingRoom] = useState<SalleConfig | null>(null);
  const [selectedClassDetail, setSelectedClassDetail] = useState<ClasseScolaire | null>(null);
  const [deleteClassId, setDeleteClassId] = useState<string | null>(null);
  const [deleteRoomId, setDeleteRoomId] = useState<string | null>(null);
  const [isTableFullscreen, setIsTableFullscreen] = useState(false);

  // Modale de reconduction de structure
  const [isReconductModalOpen, setIsReconductModalOpen] = useState(false);
  const [reconductSourceYearId, setReconductSourceYearId] = useState<string>('');
  const [reconductTargetYearId, setReconductTargetYearId] = useState<string>('');
  const [reconductIncludeClasses, setReconductIncludeClasses] = useState(true);
  const [reconductIncludeOptions, setReconductIncludeOptions] = useState(true);
  const [isReconducting, setIsReconducting] = useState(false);

  // Gestion des options (Cycle & Année)
  const [isOptionModalOpen, setIsOptionModalOpen] = useState(false);
  const [isGuidedOptionModalOpen, setIsGuidedOptionModalOpen] = useState(false);
  const [editingOption, setEditingOption] = useState<OptionConfig | null>(null);
  const [selectedCycleForOption, setSelectedCycleForOption] = useState<OptionConfig['cycleCode']>('HUMANITES');
  const [deleteOptionCode, setDeleteOptionCode] = useState<string | null>(null);

  // Assistant de Passage de Promotion & Délibération EPST
  const [passageSourceYearId, setPassageSourceYearId] = useState<string>('');
  const [passageSourceClassId, setPassageSourceClassId] = useState<string>('');
  const [passageTargetYearId, setPassageTargetYearId] = useState<string>('');
  const [passageDefaultTargetClassId, setPassageDefaultTargetClassId] = useState<string>('');
  const [studentDeliberations, setStudentDeliberations] = useState<Record<string, {
    selected: boolean;
    percentage: number;
    decision: 'PASS' | 'REPEAT' | 'REPECHAGE_PASS' | 'EXCLU';
    targetClassId: string;
  }>>({});
  const [passageGenerateInvoice, setPassageGenerateInvoice] = useState(false);
  const [passageInvoiceAmount, setPassageInvoiceAmount] = useState<number>(0);
  const [passageInvoiceCurrency, setPassageInvoiceCurrency] = useState<'USD' | 'CDF'>('USD');
  const [isProcessingPassage, setIsProcessingPassage] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isTableFullscreen) {
        setIsTableFullscreen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isTableFullscreen]);

  useEffect(() => {
    if (isTableFullscreen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isTableFullscreen]);

  const { apply } = useSearchTarget('classes');

  // Chargement des données
  const [assignedClasses, setAssignedClasses] = useState<string[] | null>(null);
  const currentUser = LocalDatabaseService.getCurrentUser();
  const isTeacher = assignedClasses !== null || currentUser?.role === 'ENSEIGNANT' || currentUser?.role === 'TITULAIRE';

  const loadData = async () => {
    setLoading(true);
    try {
      const [cls, sal, elv, stf, yrs, userAssigned] = await Promise.all([
        LocalDatabaseService.getClasses(),
        LocalDatabaseService.getSalles(),
        LocalDatabaseService.getEleves(),
        LocalDatabaseService.getStaff(),
        LocalDatabaseService.getSchoolYears(),
        LocalDatabaseService.getCurrentUserAssignedClasses(),
      ]);
      setAssignedClasses(userAssigned);

      if (userAssigned !== null) {
        // Enseignant / Titulaire : Ne garder que les classes assignées
        const filteredCls = (cls || []).filter(c =>
          userAssigned.some(ac =>
            ac.toLowerCase().trim() === c.nom.toLowerCase().trim() ||
            c.nom.toLowerCase().includes(ac.toLowerCase().trim()) ||
            ac.toLowerCase().includes(c.nom.toLowerCase().trim())
          )
        );
        setClasses(filteredCls);
      } else {
        setClasses(cls || []);
      }

      setSalles(sal || []);
      setEleves(elv || []);
      setTeachers(stf || []);
      setSchoolYears(yrs || []);
    } catch (err) {
      console.error('[ClassesPromotionsManager] Erreur chargement :', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    const target = apply();
    if (target?.name) {
      setSearchQuery(target.name);
      setActiveTab('promotions');
    }
  }, [apply]);

  // Année active / rattachée
  const activeYearId = useMemo(() => {
    if (!activeSchoolYear) return schoolYears[0]?.id || '';
    const byId = schoolYears.find(y => y.id === activeSchoolYear);
    if (byId) return byId.id;
    const byName = schoolYears.find(y => y.nom === activeSchoolYear);
    return byName?.id || schoolYears[0]?.id || '';
  }, [activeSchoolYear, schoolYears]);

  // Synchronisation initiale des sélecteurs d'années
  useEffect(() => {
    if (schoolYears.length > 0) {
      if (!passageSourceYearId) {
        setPassageSourceYearId(activeYearId || schoolYears[0].id);
      }
      if (!passageTargetYearId) {
        // Sélectionne de préférence l'année suivante ou l'active
        const activeIdx = schoolYears.findIndex(y => y.id === activeYearId);
        if (activeIdx !== -1 && activeIdx + 1 < schoolYears.length) {
          setPassageTargetYearId(schoolYears[activeIdx + 1].id);
        } else {
          setPassageTargetYearId(activeYearId || schoolYears[0].id);
        }
      }
      if (!reconductSourceYearId) {
        setReconductSourceYearId(activeYearId || schoolYears[0].id);
      }
      if (!reconductTargetYearId) {
        const nextYear = schoolYears.find(y => y.id !== (activeYearId || schoolYears[0].id));
        if (nextYear) setReconductTargetYearId(nextYear.id);
      }
    }
  }, [schoolYears, activeYearId]);

  // Objet Année Scolaire pour les options
  const activeYearObj = useMemo(() => {
    const targetId = selectedYearId !== 'ALL' ? selectedYearId : activeYearId;
    return schoolYears.find(y => y.id === targetId) || schoolYears.find(y => y.id === activeYearId) || schoolYears[0];
  }, [schoolYears, selectedYearId, activeYearId]);

  const currentYearOptions: OptionConfig[] = useMemo(() => {
    return activeYearObj?.options || [];
  }, [activeYearObj]);

  // Options dynamiques pour le filtre de section/option
  const dynamicOptionFilterOptions: SelectOption[] = useMemo(() => {
    const list: SelectOption[] = [
      { value: 'ALL', label: 'Toutes les Options & Sections' },
      { value: 'TRONC_COMMUN', label: 'Tronc Commun / Sans Option' },
    ];
    const seen = new Set<string>(['ALL', 'TRONC_COMMUN']);
    currentYearOptions.forEach(opt => {
      if (!seen.has(opt.code)) {
        seen.add(opt.code);
        list.push({ value: opt.code, label: `${opt.nom} (${opt.code})` });
      }
    });
    optionFilterOptions.forEach(opt => {
      if (!seen.has(opt.value)) {
        seen.add(opt.value);
        list.push(opt);
      }
    });
    return list;
  }, [currentYearOptions]);

  // Options pour le sélecteur d'année scolaire global
  const schoolYearSelectOptions: SelectOption[] = useMemo(() => {
    const list: SelectOption[] = [
      { value: 'ALL', label: 'Toutes les années scolaires' },
    ];
    schoolYears.forEach(y => {
      const tag = y.statut === 'EN_COURS' ? ' [Active]' : y.statut === 'CLOTUREE' ? ' [Clôturée]' : '';
      list.push({
        value: y.id,
        label: `Année ${y.nom}${tag}`,
      });
    });
    return list;
  }, [schoolYears]);

  // Calcul du nombre réel d'élèves par classe
  const studentCountByClass = useMemo(() => {
    const map: Record<string, number> = {};
    eleves.forEach(e => {
      if (e.classId) {
        map[e.classId] = (map[e.classId] || 0) + 1;
      } else if (e.nomClasse) {
        const foundCls = classes.find(c => c.nom === e.nomClasse);
        if (foundCls) {
          map[foundCls.id] = (map[foundCls.id] || 0) + 1;
        }
      }
    });
    return map;
  }, [eleves, classes]);

  // Classes filtrées
  const filteredClasses = useMemo(() => {
    return classes.filter(c => {
      const matchesSearch = !searchQuery.trim() ||
        c.nom.toLowerCase().includes(searchQuery.toLowerCase()) ||
        c.salle.toLowerCase().includes(searchQuery.toLowerCase()) ||
        c.professeurTitulaire.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (c.optionCode && c.optionCode.toLowerCase().includes(searchQuery.toLowerCase()));

      const matchesCycle = cycleFilter === 'ALL' || c.cycleId === cycleFilter;
      const matchesOption = optionFilter === 'ALL' || (c.optionCode || 'TRONC_COMMUN') === optionFilter;
      const matchesYear = selectedYearId === 'ALL' || !c.schoolYearId || c.schoolYearId === selectedYearId;

      return matchesSearch && matchesCycle && matchesOption && matchesYear;
    });
  }, [classes, searchQuery, cycleFilter, optionFilter, selectedYearId]);

  // Salles filtrées
  const filteredSalles = useMemo(() => {
    return salles.filter(s => {
      const matchesSearch = !searchQuery.trim() ||
        s.nomSalle.toLowerCase().includes(searchQuery.toLowerCase()) ||
        s.codeSalle.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (s.batiment && s.batiment.toLowerCase().includes(searchQuery.toLowerCase()));
      const matchesCycle = cycleFilter === 'ALL' || s.cycleCode === cycleFilter;
      return matchesSearch && matchesCycle;
    });
  }, [salles, searchQuery, cycleFilter]);

  const classesPagination = usePagination(filteredClasses, { defaultPageSize: 12 });
  const sallesPagination = usePagination(filteredSalles, { defaultPageSize: 12 });

  // Statistiques globales adaptées à l'année filtrée
  const totalCapacity = useMemo(() => filteredClasses.reduce((sum, c) => sum + (c.capacite || 45), 0), [filteredClasses]);
  const totalEnrolled = useMemo(() => {
    return filteredClasses.reduce((sum, c) => sum + (studentCountByClass[c.id] || 0), 0);
  }, [filteredClasses, studentCountByClass]);
  const occupancyRate = totalCapacity > 0 ? Math.round((totalEnrolled / totalCapacity) * 100) : 0;
  const unassignedTitulairesCount = useMemo(() => filteredClasses.filter(c => !c.professeurTitulaire || c.professeurTitulaire === 'Non Attribué').length, [filteredClasses]);

  // Handlers CRUD Classe
  const handleSaveClass = async (classData: Partial<ClasseScolaire>) => {
    if (editingClass?.id) {
      await LocalDatabaseService.updateClass(editingClass.id, classData);
      showToast('Classe mise à jour', `La classe "${classData.nom}" a été modifiée avec succès.`, 'success');
    } else {
      await LocalDatabaseService.addClass({
        id: `cls_${Date.now()}`,
        nom: classData.nom || 'Nouvelle Classe',
        cycleId: classData.cycleId || 'HUMANITES',
        optionCode: classData.optionCode || 'TRONC_COMMUN',
        salle: classData.salle || 'Salle d\'étude',
        salleCode: classData.salleCode,
        professeurTitulaire: classData.professeurTitulaire || 'Non Attribué',
        capacite: classData.capacite || 45,
        nombreEleves: 0,
        schoolYearId: classData.schoolYearId || (selectedYearId !== 'ALL' ? selectedYearId : activeYearId),
      });
      showToast('Classe créée', `La classe "${classData.nom}" a été enregistrée avec succès.`, 'success');
    }
    await loadData();
    setIsClassModalOpen(false);
    setEditingClass(null);
  };

  const handleDeleteClass = async (id: string) => {
    await LocalDatabaseService.deleteClass(id);
    setDeleteClassId(null);
    showToast('Classe supprimée', 'La classe a été retirée du registre.', 'info');
    await loadData();
  };

  const handleBulkCreated = async () => {
    await loadData();
  };

  // Handlers CRUD Salle
  const handleSaveRoom = async (roomData: Partial<SalleConfig>) => {
    if (editingRoom?.id) {
      await LocalDatabaseService.updateSalle(editingRoom.id, roomData);
      showToast('Salle modifiée', `La salle "${roomData.nomSalle}" a été mise à jour.`, 'success');
    } else {
      await LocalDatabaseService.addSalle({
        id: `sal_${Date.now()}`,
        nomSalle: roomData.nomSalle || 'Nouvelle Salle',
        codeSalle: roomData.codeSalle || `S-${Date.now().toString().slice(-4)}`,
        capacite: roomData.capacite || 45,
        cycleCode: roomData.cycleCode || 'HUMANITES',
        batiment: roomData.batiment || 'Bâtiment Principal',
        statut: roomData.statut || 'DISPONIBLE',
      });
      showToast('Salle ajoutée', `La salle "${roomData.nomSalle}" a été enregistrée.`, 'success');
    }
    await loadData();
    setIsRoomModalOpen(false);
    setEditingRoom(null);
  };

  const handleDeleteRoom = async (id: string) => {
    await LocalDatabaseService.deleteSalle(id);
    setDeleteRoomId(null);
    showToast('Salle supprimée', 'Le local a été supprimé.', 'info');
    await loadData();
  };

  // ── GESTION DES OPTIONS D'ANNÉE SCOLAIRE ──
  const handleSaveOption = async (option: OptionConfig) => {
    if (!activeYearObj) return;
    const existing = activeYearObj.options || [];
    let updated: OptionConfig[];
    if (editingOption) {
      updated = existing.map(o => (o.code === editingOption.code || o.id === editingOption.id) ? option : o);
    } else {
      updated = [...existing.filter(o => o.code !== option.code), option];
    }
    await LocalDatabaseService.updateSchoolYear(activeYearObj.id, { options: updated });
    showToast('Option enregistrée', `L'option "${option.nom}" est configurée pour l'année ${activeYearObj.nom}.`, 'success');
    setIsOptionModalOpen(false);
    setEditingOption(null);
    await loadData();
  };

  const handleToggleOptionActive = async (optionCode: string) => {
    if (!activeYearObj) return;
    const existing = activeYearObj.options || [];
    const updated = existing.map(o => o.code === optionCode ? { ...o, actif: o.actif === false } : o);
    await LocalDatabaseService.updateSchoolYear(activeYearObj.id, { options: updated });
    showToast('Statut de l\'option', `Le statut a été mis à jour pour l'année ${activeYearObj.nom}.`, 'info');
    await loadData();
  };

  const handleDeleteOption = async (optionCode: string) => {
    if (!activeYearObj) return;
    const existing = activeYearObj.options || [];
    const updated = existing.filter(o => o.code !== optionCode && o.id !== optionCode);
    await LocalDatabaseService.updateSchoolYear(activeYearObj.id, { options: updated });
    showToast('Option retirée', `L'option a été supprimée de l'année scolaire ${activeYearObj.nom}.`, 'info');
    setDeleteOptionCode(null);
    await loadData();
  };

  const handleImportRecommendedEPSTOptions = async () => {
    if (!activeYearObj) return;
    const recommendedCodes = ['MATH_PHY', 'BIO_CHIM', 'COMMERCIAL', 'PEDA_GEN', 'LAT_PHILO', 'ELECTRICITE', 'MECANIQUE_GEN'];
    const epstMatches = OPTIONS_EPST.filter(o => recommendedCodes.includes(o.code));
    const existing = activeYearObj.options || [];
    const newOptions: OptionConfig[] = [...existing];

    epstMatches.forEach(em => {
      if (!newOptions.some(o => o.code === em.code)) {
        newOptions.push({
          id: `opt_${em.code.toLowerCase()}_${Date.now()}`,
          code: em.code,
          nom: em.nom,
          cycleCode: 'HUMANITES',
          filiere: em.filiere === 'TECHNIQUES' ? 'Humanités Techniques' : 'Humanités Générales',
          description: em.description,
          promotions: ['1ère Humanités', '2ème Humanités', '3ème Humanités', '4ème Humanités'],
          actif: true,
          schoolYearId: activeYearObj.id,
        });
      }
    });

    await LocalDatabaseService.updateSchoolYear(activeYearObj.id, { options: newOptions });
    showToast('Catalogue EPST RDC importé', `${epstMatches.length} options officielles EPST ont été ajoutées à ${activeYearObj.nom}.`, 'success');
    await loadData();
  };

  // ── RECONDUCTION DE STRUCTURE SCOLAIRE ──
  const handleExecuteReconduct = async () => {
    if (!reconductSourceYearId || !reconductTargetYearId) return;
    if (reconductSourceYearId === reconductTargetYearId) {
      showToast('Attention', 'Veuillez sélectionner deux années scolaires distinctes.', 'warning');
      return;
    }
    const sourceYear = schoolYears.find(y => y.id === reconductSourceYearId);
    const targetYear = schoolYears.find(y => y.id === reconductTargetYearId);
    if (!targetYear) return;

    setIsReconducting(true);
    try {
      // 1. Cloner les options si demandé
      if (reconductIncludeOptions && sourceYear?.options && sourceYear.options.length > 0) {
        const existingTargetOptions = targetYear.options || [];
        const mergedOptions = [...existingTargetOptions];
        sourceYear.options.forEach(so => {
          if (!mergedOptions.some(mo => mo.code === so.code)) {
            mergedOptions.push({
              ...so,
              id: `opt_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
              schoolYearId: targetYear.id,
            });
          }
        });
        await LocalDatabaseService.updateSchoolYear(targetYear.id, { options: mergedOptions });
      }

      // 2. Cloner les classes si demandé
      let clonedCount = 0;
      if (reconductIncludeClasses) {
        const sourceClasses = classes.filter(c => !c.schoolYearId || c.schoolYearId === reconductSourceYearId);
        const targetClasses = classes.filter(c => c.schoolYearId === reconductTargetYearId);

        for (let i = 0; i < sourceClasses.length; i++) {
          const sc = sourceClasses[i];
          const exists = targetClasses.some(tc => tc.nom.toLowerCase().trim() === sc.nom.toLowerCase().trim());
          if (!exists) {
            await LocalDatabaseService.addClass({
              id: `cls_${Date.now()}_${i}_${Math.random().toString(36).substring(2, 5)}`,
              nom: sc.nom,
              cycleId: sc.cycleId,
              optionCode: sc.optionCode,
              salle: sc.salle,
              salleCode: sc.salleCode,
              professeurTitulaire: sc.professeurTitulaire,
              capacite: sc.capacite || 45,
              nombreEleves: 0,
              schoolYearId: targetYear.id,
            });
            clonedCount++;
          }
        }
      }

      showToast(
        'Reconduction terminée',
        `Structure reconduite avec succès vers "${targetYear.nom}" (${clonedCount} classe(s) créée(s)).`,
        'success'
      );
      setIsReconductModalOpen(false);
      await loadData();
    } catch (err) {
      console.error('Erreur reconduction structure :', err);
      showToast('Erreur', 'Impossible de reconduire la structure scolaire.', 'error');
    } finally {
      setIsReconducting(false);
    }
  };

  // ── LOGIQUE DE PASSAGE DE PROMOTION & DÉLIBÉRATION EPST ──
  // Classes sources disponibles selon l'année source
  const passageSourceClasses = useMemo(() => {
    if (!passageSourceYearId) return classes;
    return classes.filter(c => !c.schoolYearId || c.schoolYearId === passageSourceYearId);
  }, [classes, passageSourceYearId]);

  // Classes cibles disponibles selon l'année destination
  const passageTargetClasses = useMemo(() => {
    if (!passageTargetYearId) return classes;
    return classes.filter(c => !c.schoolYearId || c.schoolYearId === passageTargetYearId);
  }, [classes, passageTargetYearId]);

  // Élèves de la classe source
  const sourceClassStudents = useMemo(() => {
    if (!passageSourceClassId) return [];
    return eleves.filter(e => e.classId === passageSourceClassId || e.nomClasse === classes.find(c => c.id === passageSourceClassId)?.nom);
  }, [eleves, passageSourceClassId, classes]);

  // Suggestion intelligente de la classe supérieure
  useEffect(() => {
    if (!passageSourceClassId || !passageTargetYearId) return;
    const srcClass = classes.find(c => c.id === passageSourceClassId);
    if (!srcClass) return;

    const targetYearClasses = classes.filter(c => !c.schoolYearId || c.schoolYearId === passageTargetYearId);
    if (targetYearClasses.length === 0) return;

    const name = srcClass.nom.toLowerCase();
    let suggested: ClasseScolaire | undefined;

    if (name.includes('1ère') || name.includes('1ere') || name.includes('1 e') || name.includes('1er')) {
      suggested = targetYearClasses.find(c => c.nom.toLowerCase().includes('2ème') || c.nom.toLowerCase().includes('2e'));
    } else if (name.includes('2ème') || name.includes('2eme') || name.includes('2e')) {
      suggested = targetYearClasses.find(c => c.nom.toLowerCase().includes('3ème') || c.nom.toLowerCase().includes('3e'));
    } else if (name.includes('3ème') || name.includes('3eme') || name.includes('3e')) {
      suggested = targetYearClasses.find(c => c.nom.toLowerCase().includes('4ème') || c.nom.toLowerCase().includes('4e'));
    } else if (name.includes('4ème') || name.includes('4eme') || name.includes('4e')) {
      suggested = targetYearClasses.find(c => c.nom.toLowerCase().includes('5ème') || c.nom.toLowerCase().includes('5e'));
    } else if (name.includes('5ème') || name.includes('5eme') || name.includes('5e')) {
      suggested = targetYearClasses.find(c => c.nom.toLowerCase().includes('6ème') || c.nom.toLowerCase().includes('6e'));
    } else if (name.includes('6ème') || name.includes('6eme') || name.includes('6e')) {
      suggested = targetYearClasses.find(c => c.nom.toLowerCase().includes('7ème') || c.nom.toLowerCase().includes('7e') || c.cycleId === 'SECONDAIRE_CTEB');
    } else if (name.includes('7ème') || name.includes('7eme') || name.includes('7e')) {
      suggested = targetYearClasses.find(c => c.nom.toLowerCase().includes('8ème') || c.nom.toLowerCase().includes('8e'));
    } else if (name.includes('8ème') || name.includes('8eme') || name.includes('8e')) {
      suggested = targetYearClasses.find(c => (c.nom.toLowerCase().includes('1ère') || c.nom.toLowerCase().includes('1e')) && c.cycleId === 'HUMANITES');
    }

    if (suggested) {
      setPassageDefaultTargetClassId(suggested.id);
    } else if (targetYearClasses.length > 0) {
      setPassageDefaultTargetClassId(targetYearClasses[0].id);
    }
  }, [passageSourceClassId, passageTargetYearId, classes]);

  // Initialisation des délibérations pour chaque élève de la classe source
  useEffect(() => {
    if (!passageSourceClassId) {
      setStudentDeliberations({});
      return;
    }
    const initialMap: Record<string, {
      selected: boolean;
      percentage: number;
      decision: 'PASS' | 'REPEAT' | 'REPECHAGE_PASS' | 'EXCLU';
      targetClassId: string;
    }> = {};

    sourceClassStudents.forEach(st => {
      const pct = typeof st.pourcentageGeneral === 'number' && st.pourcentageGeneral > 0
        ? st.pourcentageGeneral
        : typeof st.moyenneAnneePrecedente === 'number' && st.moyenneAnneePrecedente > 0
          ? st.moyenneAnneePrecedente
          : 63.5;

      const isPass = pct >= 50;
      const isRepechage = pct >= 45 && pct < 50;
      const autoDecision = isPass ? 'PASS' : isRepechage ? 'REPECHAGE_PASS' : 'REPEAT';

      initialMap[st.id] = {
        selected: isPass || isRepechage,
        percentage: Number(pct.toFixed(1)),
        decision: autoDecision,
        targetClassId: (isPass || isRepechage) ? (passageDefaultTargetClassId || passageSourceClassId) : passageSourceClassId,
      };
    });
    setStudentDeliberations(initialMap);
  }, [passageSourceClassId, passageDefaultTargetClassId, sourceClassStudents]);

  // Compteurs délibération
  const deliberationStats = useMemo(() => {
    const list = Object.values(studentDeliberations);
    const total = list.length;
    const selected = list.filter(d => d.selected).length;
    const admis = list.filter(d => d.percentage >= 50).length;
    const repechables = list.filter(d => d.percentage >= 45 && d.percentage < 50).length;
    const echecs = list.filter(d => d.percentage < 45).length;
    return { total, selected, admis, repechables, echecs };
  }, [studentDeliberations]);

  // Actions de sélection rapide
  const handleSelectAllPassage = (select: boolean) => {
    setStudentDeliberations(prev => {
      const next = { ...prev };
      Object.keys(next).forEach(id => {
        next[id] = { ...next[id], selected: select };
      });
      return next;
    });
  };

  const handleSelectAdmisOnly = () => {
    setStudentDeliberations(prev => {
      const next = { ...prev };
      Object.keys(next).forEach(id => {
        const isAdmisOrRepeche = next[id].percentage >= 45;
        next[id] = { ...next[id], selected: isAdmisOrRepeche };
      });
      return next;
    });
  };

  const handleSelectRepeatersOnly = () => {
    setStudentDeliberations(prev => {
      const next = { ...prev };
      Object.keys(next).forEach(id => {
        const isFail = next[id].percentage < 45;
        next[id] = { ...next[id], selected: isFail };
      });
      return next;
    });
  };

  // Exécution du passage et réinscription en masse
  const handleExecuteBulkPromotion = async () => {
    const selectedIds = Object.keys(studentDeliberations).filter(id => studentDeliberations[id].selected);
    if (selectedIds.length === 0) {
      showToast('Attention', 'Aucun élève sélectionné pour la réinscription.', 'warning');
      return;
    }
    const targetYear = schoolYears.find(y => y.id === passageTargetYearId);
    const sourceClass = classes.find(c => c.id === passageSourceClassId);
    if (!targetYear) {
      showToast('Erreur', 'Veuillez sélectionner une année scolaire de destination.', 'error');
      return;
    }

    setIsProcessingPassage(true);
    let successCount = 0;
    let invoiceCount = 0;

    try {
      for (const studentId of selectedIds) {
        const delib = studentDeliberations[studentId];
        const student = eleves.find(e => e.id === studentId);
        if (!student) continue;

        const resolvedTargetClassId = delib.targetClassId || passageDefaultTargetClassId;
        const targetClass = classes.find(c => c.id === resolvedTargetClassId) || sourceClass;
        if (!targetClass) continue;

        let createdInvoiceId: string | undefined;

        // Facturation optionnelle de réinscription
        if (passageGenerateInvoice && passageInvoiceAmount > 0) {
          const invId = uuid();
          const newInvoice: FactureEleve = {
            id: invId,
            anneeScolaireId: targetYear.id,
            schoolYearId: targetYear.id,
            anneeScolaire: targetYear.nom,
            numeroFacture: `F-REIN-${Date.now()}-${student.registrationNumber || student.id.slice(0, 4)}`,
            eleveId: student.id,
            studentId: student.id,
            nomEleve: `${student.prenom} ${student.nom} ${student.postnom || ''}`.trim(),
            nomClasse: targetClass.nom,
            classeId: targetClass.id,
            montantTotal: passageInvoiceAmount,
            montantPaye: 0,
            devise: passageInvoiceCurrency,
            statut: 'NON_PAYE',
            dateEcheance: new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString().split('T')[0],
            lignes: [{
              id: uuid(),
              invoiceId: invId,
              feeTypeId: 'FEE_REINSCRIPTION',
              nom: `Frais de réinscription annuelle - ${targetYear.nom}`,
              categorie: 'INSCRIPTION' as any,
              montant: passageInvoiceAmount,
              devise: passageInvoiceCurrency,
            }],
          };
          const savedInv = await LocalDatabaseService.addInvoice(newInvoice);
          if (savedInv) {
            createdInvoiceId = savedInv.id;
            invoiceCount++;
          }
        }

        // Entrée dans l'historique d'inscriptions (Conservation conforme EPST)
        const historyDecision: 'PASS' | 'REPEAT' | 'EXCLU' =
          delib.decision === 'REPEAT' ? 'REPEAT' :
          delib.decision === 'EXCLU' ? 'EXCLU' : 'PASS';

        const historyEntry: HistoriqueInscription = {
          id: uuid(),
          anneeScolaireId: targetYear.id,
          anneeScolaireNom: targetYear.nom,
          ancienneClasseId: sourceClass?.id,
          ancienneClasseNom: sourceClass?.nom,
          nouvelleClasseId: targetClass.id,
          nouvelleClasseNom: targetClass.nom,
          decision: historyDecision,
          moyenne: delib.percentage,
          date: new Date().toISOString(),
          fraisFactureId: createdInvoiceId,
          commentaire: delib.decision === 'REPECHAGE_PASS' ? 'Promu après délibération du conseil de classe' : undefined,
        };

        const updatedHistory = [...(student.historiqueInscriptions || []), historyEntry];

        await LocalDatabaseService.updateEleve(student.id, {
          schoolYearId: targetYear.id,
          anneePrecedente: student.schoolYearId || passageSourceYearId,
          moyenneAnneePrecedente: delib.percentage,
          classId: targetClass.id,
          nomClasse: targetClass.nom,
          statut: delib.decision === 'EXCLU' ? 'EXCLU' : delib.decision === 'REPEAT' ? 'REDOUBLANT' : 'ACTIF',
          decisionConseil: delib.decision === 'REPEAT' ? 'Redoublement' : delib.decision === 'REPECHAGE_PASS' ? 'Repêché' : delib.decision === 'EXCLU' ? 'Exclusion' : 'Passage',
          observationsDeliberation: delib.decision === 'REPECHAGE_PASS' ? 'Admis après délibération du conseil de classe' : undefined,
          historiqueInscriptions: updatedHistory,
        });

        successCount++;
      }

      showToast(
        'Réinscription effectuée',
        `${successCount} élève(s) réinscrit(s) avec succès pour l'année ${targetYear.nom}${invoiceCount > 0 ? ` avec ${invoiceCount} facture(s) générée(s)` : ''}.`,
        'success'
      );
      await loadData();
    } catch (err) {
      console.error('Erreur réinscription en bloc :', err);
      showToast('Erreur', 'Une erreur est survenue lors du passage des élèves.', 'error');
    } finally {
      setIsProcessingPassage(false);
    }
  };

  // Helper Couleurs de Cycle
  const getCycleBadge = (cycleId: string) => {
    switch (cycleId) {
      case 'MATERNELLE':
        return { label: 'Maternelle', bg: 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30' };
      case 'PRIMAIRE':
        return { label: 'Primaire', bg: 'bg-sky-500/15 text-sky-600 dark:text-sky-400 border-sky-500/30' };
      case 'SECONDAIRE_CTEB':
        return { label: 'CTEB (7e-8e)', bg: 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border-indigo-500/30' };
      case 'HUMANITES':
        return { label: 'Humanités', bg: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30' };
      default:
        return { label: cycleId, bg: 'bg-slate-500/15 text-slate-600 dark:text-slate-400 border-slate-500/30' };
    }
  };

  const renderClassesTable = (isFullscreen: boolean = false) => (
    <div className={`rounded-none border shadow-xs overflow-hidden ${isFullscreen ? 'flex-1 flex flex-col' : ''}`} style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}>
      <div className={`overflow-x-auto ${isFullscreen ? 'flex-1 overflow-y-auto' : ''}`}>
        <table className="w-full text-left text-xs border-collapse">
          <thead className={isFullscreen ? 'sticky top-0 z-10' : ''}>
            <tr className="border-b uppercase tracking-wider text-[10px] font-bold text-slate-500 dark:text-slate-400" style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)' }}>
              <th className="p-3">Classe / Promotion</th>
              <th className="p-3">Cycle Scolaire</th>
              <th className="p-3">Option / Section</th>
              <th className="p-3">Local Physique</th>
              <th className="p-3">Professeur Titulaire</th>
              <th className="p-3">Effectif / Capacité</th>
              <th className="p-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/40">
            {classesPagination.paginated.map(c => {
              const count = studentCountByClass[c.id] || 0;
              const cap = c.capacite || 45;
              const cycleBadge = getCycleBadge(c.cycleId);
              return (
                <tr key={c.id} className="hover:bg-slate-500/5 transition-colors">
                  <td className="p-3 font-bold" style={{ color: 'var(--text-primary)' }}>
                    <div className="flex items-center gap-2">
                      <School className="w-4 h-4 text-indigo-500 shrink-0" />
                      <span>{c.nom}</span>
                    </div>
                  </td>
                  <td className="p-3">
                    <span className={`px-2.5 py-0.5 rounded-none text-[10px] font-bold uppercase border ${cycleBadge.bg}`}>
                      {cycleBadge.label}
                    </span>
                  </td>
                  <td className="p-3">
                    <span className="font-medium text-slate-600 dark:text-slate-300">
                      {c.optionCode === 'TRONC_COMMUN' ? 'Tronc Commun' : (c.optionCode || 'Tronc Commun')}
                    </span>
                  </td>
                  <td className="p-3">
                    <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                      <Building className="w-3.5 h-3.5" />
                      <span>{c.salle}</span>
                    </div>
                  </td>
                  <td className="p-3">
                    <div className="flex items-center gap-1.5 font-medium" style={{ color: 'var(--text-primary)' }}>
                      <UserCheck className="w-3.5 h-3.5 text-indigo-500" />
                      <span>{c.professeurTitulaire || 'Non Attribué'}</span>
                    </div>
                  </td>
                  <td className="p-3">
                    <div className="flex items-center gap-2">
                      <span className="font-bold font-mono text-indigo-600 dark:text-indigo-400">{count}</span>
                      <span className="text-slate-400">/</span>
                      <span className="text-slate-500 dark:text-slate-400">{cap}</span>
                    </div>
                  </td>
                  <td className="p-3 text-right">
                    <ClassActionsMenu
                      classData={c}
                      onView={() => setSelectedClassDetail(c)}
                      onEdit={() => { setEditingClass(c); setIsClassModalOpen(true); }}
                      onDelete={() => setDeleteClassId(c.id)}
                      isOpen={openClassMenuId === c.id}
                      onToggle={() => setOpenClassMenuId(prev => prev === c.id ? null : c.id)}
                      canEdit={!isTeacher}
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );

  return (
    <div className="space-y-6 animate-fade-in select-none">
      {/* ── EN-TÊTE PRINCIPAL & STATISTIQUES GLOBALES ── */}
      <div
        className="p-5 md3-card space-y-5"
        style={{ borderColor: 'var(--border-strong, var(--border))' }}
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div
              className="w-11 h-11 flex items-center justify-center border shrink-0"
              style={{
                borderRadius: 'var(--radius-md, 8px)',
                background: 'color-mix(in srgb, var(--brand-600, #4f46e5) 12%, transparent)',
                color: 'var(--brand-600, #4f46e5)',
                borderColor: 'color-mix(in srgb, var(--brand-600, #4f46e5) 28%, transparent)',
              }}
            >
              <School className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-black tracking-tight" style={{ color: 'var(--text-primary)' }}>
                Gestion des Classes, Options & Promotions
              </h1>
              <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                Architecture académique EPST RDC · Options & sections par année · Délibération & passage annuel
              </p>
            </div>
          </div>

          {/* Sélecteur d'Année Scolaire & Actions */}
          <div className="flex items-center gap-2 flex-wrap">
            <div className="w-56">
              <CustomSelect
                variant="boxed"
                size="sm"
                options={schoolYearSelectOptions}
                value={selectedYearId}
                onChange={val => setSelectedYearId(val)}
                placeholder="Filtrer par année scolaire"
              />
            </div>

            {!isTeacher && (
              <>
                <button
                  type="button"
                  onClick={() => setIsReconductModalOpen(true)}
                  className="btn-secondary"
                  title="Dupliquer la structure des classes et options vers une nouvelle année"
                >
                  <Copy className="w-3.5 h-3.5" style={{ color: 'var(--brand-600, #4f46e5)' }} />
                  <span>Reconduire</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setEditingClass(null);
                    setIsBulkAddModalOpen(true);
                  }}
                  className="btn-secondary"
                >
                  <Plus className="w-3.5 h-3.5" style={{ color: 'var(--brand-600, #4f46e5)' }} />
                  <span>Créer une Promotion</span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsGuidedOptionModalOpen(true)}
                  className="btn-primary"
                  title="Ajouter une option dans des promotions et salles précises (Humanités, etc.)"
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>Ajouter une Option</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('passage')}
                  className="btn-secondary"
                >
                  <RefreshCw className="w-3.5 h-3.5" style={{ color: 'var(--brand-600, #4f46e5)' }} />
                  <span>Passage</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* BANDEAU DES KPI CARDS */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t" style={{ borderColor: 'var(--border)' }}>
          {/* Card 1: Total Classes */}
          <div
            className="p-3.5 border flex items-start justify-between gap-2"
            style={{
              background: 'var(--bg-sunken)',
              borderColor: 'var(--border)',
              borderRadius: 'var(--radius-md, 8px)',
            }}
          >
            <div className="min-w-0">
              <span className="text-[10px] font-black uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>Total Classes</span>
              <p className="text-xl font-black mt-0.5" style={{ color: 'var(--brand-600, #4f46e5)' }}>{filteredClasses.length}</p>
              <p className="text-[10.5px] truncate" style={{ color: 'var(--text-muted)' }}>
                {selectedYearId === 'ALL' ? 'Toutes les années' : `Année ${activeYearObj?.nom || ''}`}
              </p>
            </div>
            <div
              className="w-8 h-8 flex items-center justify-center shrink-0 border"
              style={{
                borderRadius: 'var(--radius-sm, 6px)',
                background: 'color-mix(in srgb, var(--brand-600, #4f46e5) 11%, transparent)',
                borderColor: 'color-mix(in srgb, var(--brand-600, #4f46e5) 24%, transparent)',
                color: 'var(--brand-600, #4f46e5)',
              }}
            >
              <BookOpen className="w-4 h-4" />
            </div>
          </div>

          {/* Card 2: Effectif Global */}
          <div
            className="p-3.5 border flex items-start justify-between gap-2"
            style={{
              background: 'var(--bg-sunken)',
              borderColor: 'var(--border)',
              borderRadius: 'var(--radius-md, 8px)',
            }}
          >
            <div className="min-w-0">
              <span className="text-[10px] font-black uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>Élèves Inscrits</span>
              <p className="text-xl font-black mt-0.5 text-emerald-600 dark:text-emerald-400">{totalEnrolled}</p>
              <p className="text-[10.5px] truncate" style={{ color: 'var(--text-muted)' }}>Capacité : {totalCapacity} places</p>
            </div>
            <div className="w-8 h-8 flex items-center justify-center shrink-0 border bg-emerald-500/10 border-emerald-500/25 text-emerald-600" style={{ borderRadius: 'var(--radius-sm, 6px)' }}>
              <Users className="w-4 h-4" />
            </div>
          </div>

          {/* Card 3: Taux d'occupation */}
          <div
            className="p-3.5 border space-y-1.5"
            style={{
              background: 'var(--bg-sunken)',
              borderColor: 'var(--border)',
              borderRadius: 'var(--radius-md, 8px)',
            }}
          >
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>Occupation Salles</span>
              <span className="text-sm font-black text-sky-600 dark:text-sky-400">{occupancyRate}%</span>
            </div>
            <div className="w-full bg-slate-200 dark:bg-slate-700 h-1.5 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-500 ${occupancyRate > 90 ? 'bg-amber-500' : 'bg-sky-500'}`}
                style={{ width: `${Math.min(100, occupancyRate)}%` }}
              />
            </div>
            <p className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>{salles.length} salle(s) physique(s)</p>
          </div>

          {/* Card 4: Options Configurées */}
          <div
            className="p-3.5 border flex items-start justify-between gap-2"
            style={{
              background: 'var(--bg-sunken)',
              borderColor: 'var(--border)',
              borderRadius: 'var(--radius-md, 8px)',
            }}
          >
            <div className="min-w-0">
              <span className="text-[10px] font-black uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>Options EPST Actives</span>
              <p className="text-xl font-black mt-0.5" style={{ color: 'var(--brand-600, #4f46e5)' }}>
                {currentYearOptions.filter(o => o.actif !== false).length}
              </p>
              <p className="text-[10.5px] truncate" style={{ color: 'var(--text-muted)' }}>
                Sur {currentYearOptions.length} configurée(s)
              </p>
            </div>
            <div
              className="w-8 h-8 flex items-center justify-center shrink-0 border"
              style={{
                borderRadius: 'var(--radius-sm, 6px)',
                background: 'color-mix(in srgb, var(--brand-600, #4f46e5) 11%, transparent)',
                borderColor: 'color-mix(in srgb, var(--brand-600, #4f46e5) 24%, transparent)',
                color: 'var(--brand-600, #4f46e5)',
              }}
            >
              <Layers className="w-4 h-4" />
            </div>
          </div>
        </div>
      </div>

      {/* ── BARRE DE NAVIGATION INTERNE (SOUS-ONGLETS PRO) & FILTRES DE CYCLES ── */}
      <div
        className="md3-card overflow-hidden"
        style={{ borderColor: 'var(--border-strong, var(--border))' }}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b" style={{ borderColor: 'var(--border)', background: 'var(--bg-surface)' }}>
          {/* Onglets Principaux */}
          <div className="flex items-center overflow-x-auto">
            {(isTeacher
              ? [{ id: 'promotions', label: 'Mes Classes Assignées', icon: School }]
              : [
                  { id: 'promotions', label: 'Classes & Promotions', icon: School },
                  { id: 'cycles', label: 'Cycles & Options EPST', icon: Layers },
                  { id: 'passage', label: 'Passage & Délibération', icon: RefreshCw },
                  { id: 'locaux', label: 'Salles & Locaux', icon: Building },
                ]
            ).map(t => {
              const Icon = t.icon;
              const isActive = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  data-no-radius="true"
                  onClick={() => setActiveTab(t.id as any)}
                  className="px-4 py-3 text-xs font-bold flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap border-b-[2.5px] shrink-0"
                  style={{
                    borderBottomColor: isActive ? 'var(--brand-600, #4f46e5)' : 'transparent',
                    color: isActive ? 'var(--brand-600, #4f46e5)' : 'var(--text-secondary)',
                    background: isActive
                      ? 'color-mix(in srgb, var(--brand-600, #4f46e5) 7%, transparent)'
                      : 'transparent',
                  }}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>

          {/* Mode d'affichage Grille / Tableau pour l'onglet Promotions */}
          {activeTab === 'promotions' && (
            <div className="flex items-center gap-2">
              <div className="flex items-center rounded-none border p-0.5" style={{ borderColor: 'var(--border)' }}>
                <button
                  onClick={() => setViewMode('grid')}
                  className={`p-1.5 rounded-none transition-colors cursor-pointer ${viewMode === 'grid' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-slate-600'}`}
                  title="Vue Grille"
                >
                  <Grid className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setViewMode('table')}
                  className={`p-1.5 rounded-none transition-colors cursor-pointer ${viewMode === 'table' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-slate-600'}`}
                  title="Vue Tableau"
                >
                  <List className="w-4 h-4" />
                </button>
              </div>

              <button
                onClick={() => setIsTableFullscreen(true)}
                className="p-1.5 rounded-none border text-slate-500 hover:text-indigo-600 hover:bg-slate-500/10 transition-colors cursor-pointer"
                style={{ borderColor: 'var(--border)' }}
                title="Plein Écran"
              >
                <Maximize2 className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        {/* Barre de Recherche & Filtres Rapides (Classes & Locaux) */}
        {(activeTab === 'promotions' || activeTab === 'locaux') && (
          <div className="flex flex-col md:flex-row items-center gap-3 pt-2 border-t" style={{ borderColor: 'var(--border)' }}>
            <div className="relative flex-1 w-full">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                placeholder={activeTab === 'promotions' ? 'Rechercher une classe, un titulaire, une option...' : 'Rechercher une salle, un bâtiment...'}
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-4 py-2 rounded-none text-xs border outline-none font-medium transition-colors"
                style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
              />
            </div>

            <div className="w-full md:w-56 shrink-0">
              <CustomSelect
                options={cycleOptions}
                value={cycleFilter}
                onChange={val => setCycleFilter(val)}
                placeholder="Filtrer par cycle"
              />
            </div>

            {activeTab === 'promotions' && (
              <div className="w-full md:w-64 shrink-0">
                <CustomSelect
                  options={dynamicOptionFilterOptions}
                  value={optionFilter}
                  onChange={val => setOptionFilter(val)}
                  placeholder="Filtrer par option"
                />
              </div>
            )}
          </div>
        )}
      </div>

      {/* ── CONTENU DE L'ONGLET 1 : CLASSES & PROMOTIONS ── */}
      {activeTab === 'promotions' && (
        <div className="space-y-4">
          {classesPagination.paginated.length === 0 ? (
            <div className="p-12 text-center rounded-none border space-y-3" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}>
              <School className="w-12 h-12 text-slate-400 mx-auto" />
              <h3 className="text-base font-bold" style={{ color: 'var(--text-primary)' }}>Aucune classe trouvée</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                Aucune classe ne correspond aux filtres appliqués ou pour l'année scolaire sélectionnée.
              </p>
              {!isTeacher && (
                <div className="flex items-center justify-center gap-3 pt-2">
                  <button
                    onClick={() => {
                      setEditingClass(null);
                      setIsClassModalOpen(true);
                    }}
                    className="px-4 py-2 rounded-none bg-indigo-600 text-white font-bold text-xs inline-flex items-center gap-1.5 shadow-md shadow-indigo-500/25 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" /> Ajouter une Classe
                  </button>
                </div>
              )}
            </div>
          ) : viewMode === 'grid' ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {classesPagination.paginated.map(c => {
                const count = studentCountByClass[c.id] || 0;
                const cap = c.capacite || 45;
                const pct = Math.round((count / cap) * 100);
                const cycleBadge = getCycleBadge(c.cycleId);

                return (
                  <div
                    key={c.id}
                    className="p-5 rounded-none border shadow-sm hover:shadow-md hover:border-indigo-500/40 transition-all duration-150 space-y-3.5 group"
                    style={{ background: 'var(--bg-surface)' }}
                  >
                    <div className="flex items-center justify-between">
                      <span className={`px-2.5 py-0.5 rounded-none text-[10px] font-bold uppercase border ${cycleBadge.bg}`}>
                        {cycleBadge.label}
                      </span>
                      <span className="font-mono text-xs font-bold text-indigo-600 dark:text-indigo-400">
                        {count}/{cap} él.
                      </span>
                    </div>

                    <div>
                      <h4 className="text-base font-bold tracking-tight" style={{ color: 'var(--text-primary)' }}>
                        {c.nom}
                      </h4>
                      <p className="text-xs text-slate-400 font-medium mt-0.5">
                        Option : <strong className="text-slate-600 dark:text-slate-300">{c.optionCode === 'TRONC_COMMUN' ? 'Tronc Commun' : (c.optionCode || 'Tronc Commun')}</strong>
                      </p>
                    </div>

                    <div className="space-y-1.5 text-xs text-slate-500 dark:text-slate-400">
                      <div className="flex items-center gap-2">
                        <Building className="w-3.5 h-3.5 text-slate-400" />
                        <span>Local : {c.salle}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <UserCheck className="w-3.5 h-3.5 text-indigo-500" />
                        <span>Titulaire : {c.professeurTitulaire || 'Non Attribué'}</span>
                      </div>
                    </div>

                    {/* Jauge d'occupation */}
                    <div className="w-full bg-slate-200 dark:bg-slate-700 h-1.5 rounded-none overflow-hidden">
                      <div
                        className={`h-full rounded-none transition-all duration-500 ${pct > 95 ? 'bg-rose-500' : pct > 80 ? 'bg-amber-500' : 'bg-emerald-500'}`}
                        style={{ width: `${Math.min(100, pct)}%` }}
                      />
                    </div>

                    <div className="pt-2 border-t flex items-center justify-between gap-2" style={{ borderColor: 'var(--border)' }}>
                      <button
                        onClick={() => setSelectedClassDetail(c)}
                        className="text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Élèves ({count})</span>
                      </button>

                      {!isTeacher && (
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => {
                              setEditingClass(c);
                              setIsClassModalOpen(true);
                            }}
                            className="p-1.5 rounded-none hover:bg-slate-500/10 text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
                            title="Modifier"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => setDeleteClassId(c.id)}
                            className="p-1.5 rounded-none hover:bg-rose-500/10 text-rose-600 dark:text-rose-400 transition-colors cursor-pointer"
                            title="Supprimer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            renderClassesTable(false)
          )}

          {!loading && filteredClasses.length > 0 && (
            <Pagination
              currentPage={classesPagination.page}
              totalPages={classesPagination.totalPages}
              total={classesPagination.total}
              pageSize={classesPagination.pageSize}
              start={classesPagination.start}
              end={classesPagination.end}
              onPageChange={classesPagination.setPage}
              onPageSizeChange={classesPagination.setPageSize}
            />
          )}
        </div>
      )}

      {/* ── CONTENU DE L'ONGLET 2 : STRUCTURE DES CYCLES & OPTIONS EPST ── */}
      {activeTab === 'cycles' && (
        <div className="space-y-6">
          {/* Bandeau d'information EPST */}
          <div className="p-4 rounded-none border border-indigo-500/20 bg-indigo-500/5 flex items-start gap-3">
            <Info className="w-5 h-5 text-indigo-500 shrink-0 mt-0.5" />
            <div className="text-xs space-y-1">
              <span className="font-bold text-indigo-600 dark:text-indigo-400">
                Normes Officielles de l'Éducation Nationale & Nouvelle Citoyenneté (EPST RDC)
              </span>
              <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                Le système scolaire congolais comprend le <strong>Cycle Maternelle (Éveil)</strong>, le <strong>Cycle Primaire (6 ans - ENAFEP)</strong>, le <strong>CTEB (7e & 8e - TENASOSP)</strong> en tronc commun obligatoire, et le <strong>Cycle des Humanités (1ère à 4ème)</strong> avec ses multiples filières scientifiques, pédagogiques, littéraires et techniques.
              </p>
            </div>
          </div>

          {/* Grille des 4 Cycles EPST */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* Cycle Maternelle */}
            <div className="p-6 rounded-none border shadow-sm hover:shadow-md hover:border-indigo-500/40 transition-all duration-150 space-y-3.5" style={{ background: 'var(--bg-surface)' }}>
              <div className="flex items-center justify-between">
                <span className="px-2.5 py-0.5 rounded-none text-[10px] font-semibold uppercase bg-rose-500/15 text-rose-600 dark:text-rose-400">
                  Cycle Maternelle
                </span>
                <span className="text-xs font-bold text-slate-500 dark:text-slate-400">Âge : 3 à 5 ans</span>
              </div>
              <h3 className="text-base font-semibold" style={{ color: 'var(--text-primary)' }}>Éveil & Socialisation Maternelle</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Subdivisé en 3 promotions : Petite Section (PS), Moyenne Section (MS) et Grande Section (GS). Axé sur le développement sensoriel, psychomoteur et la préparation au Primaire.
              </p>
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800/40 flex justify-between text-xs font-bold text-slate-600 dark:text-slate-300">
                <span>Promotions : 3 niveaux</span>
                <span className="text-indigo-600 dark:text-indigo-400">Option : Tronc Commun</span>
              </div>
            </div>

            {/* Cycle Primaire */}
            <div className="p-6 rounded-none border shadow-sm hover:shadow-md hover:border-indigo-500/40 transition-all duration-150 space-y-3.5" style={{ background: 'var(--bg-surface)' }}>
              <div className="flex items-center justify-between">
                <span className="px-2.5 py-0.5 rounded-none text-[10px] font-semibold uppercase bg-sky-500/15 text-sky-600 dark:text-sky-400">
                  Cycle Primaire
                </span>
                <span className="text-xs font-bold text-slate-500 dark:text-slate-400">1ère à 6ème Année</span>
              </div>
              <h3 className="text-base font-semibold" style={{ color: 'var(--text-primary)' }}>Éducation de Base Primaire</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Niveaux 1 à 6 sanctionnés par le Certificat d'Études Primaires (ENAFEP / TENAFEP). Apprentissage fondamental de la lecture, écriture, calcul et éveil scientifique.
              </p>
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800/40 flex justify-between text-xs font-bold text-slate-600 dark:text-slate-300">
                <span>Promotions : 6 niveaux</span>
                <span className="text-indigo-600 dark:text-indigo-400">Option : Tronc Commun</span>
              </div>
            </div>

            {/* Cycle Terminal d'Éducation de Base (CTEB) */}
            <div className="p-6 rounded-none border shadow-sm hover:shadow-md hover:border-indigo-500/40 transition-all duration-150 space-y-3.5" style={{ background: 'var(--bg-surface)' }}>
              <div className="flex items-center justify-between">
                <span className="px-2.5 py-0.5 rounded-none text-[10px] font-semibold uppercase bg-indigo-500/15 text-indigo-600 dark:text-indigo-400">
                  Cycle CTEB (7e & 8e)
                </span>
                <span className="text-xs font-bold text-slate-500 dark:text-slate-400">Tronc Commun Rénové</span>
              </div>
              <h3 className="text-base font-semibold" style={{ color: 'var(--text-primary)' }}>Cycle Terminal d'Éducation de Base</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                7ème et 8ème Année CTEB. Tronc commun obligatoire avant l'examen national du <strong>TENASOSP</strong> pour l'orientation des élèves vers les filières des Humanités.
              </p>
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800/40 flex justify-between text-xs font-bold text-slate-600 dark:text-slate-300">
                <span>Promotions : 2 niveaux</span>
                <span className="text-indigo-600 dark:text-indigo-400">Examen d'Orientation TENASOSP</span>
              </div>
            </div>

            {/* Cycle Humanités Générales & Techniques */}
            <div className="p-6 rounded-none border shadow-sm hover:shadow-md hover:border-indigo-500/40 transition-all duration-150 space-y-3.5" style={{ background: 'var(--bg-surface)' }}>
              <div className="flex items-center justify-between">
                <span className="px-2.5 py-0.5 rounded-none text-[10px] font-semibold uppercase bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                  Humanités Générales & Tech.
                </span>
                <span className="text-xs font-bold text-slate-500 dark:text-slate-400">1ère à 4ème Année</span>
              </div>
              <h3 className="text-base font-semibold" style={{ color: 'var(--text-primary)' }}>Cycle des Humanités EPST</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Filières spécialisées sanctionnées par l'Examen d'État (EXETAT) conférant le Diplôme d'État : Scientifique, Commerciale, Pédagogie, Littéraire, Électricité, Mécanique, etc.
              </p>
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800/40 flex justify-between text-xs font-bold text-slate-600 dark:text-slate-300">
                <span>Promotions : 4 niveaux</span>
                <span className="text-emerald-600 dark:text-emerald-400 font-extrabold">{currentYearOptions.length} option(s) configurée(s)</span>
              </div>
            </div>
          </div>

          {/* ── GESTIONNAIRE D'OPTIONS DE L'ÉTABLISSEMENT POUR L'ANNÉE SCOLAIRE ── */}
          <div
            className="p-6 rounded-none border shadow-md space-y-5"
            style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="text-base font-semibold tracking-tight" style={{ color: 'var(--text-primary)' }}>
                  Options & Sections Configurées ({activeYearObj?.nom || 'Année en cours'})
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Définissez les options officielles offertes aux élèves pour cette année scolaire (Humanités, Techniques & CTEB).
                </p>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                {currentYearOptions.length === 0 && (
                  <button
                    onClick={handleImportRecommendedEPSTOptions}
                    className="px-3.5 py-2 rounded-none border border-indigo-500/30 bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Charger les options officielles EPST</span>
                  </button>
                )}

                <button
                  onClick={() => setIsGuidedOptionModalOpen(true)}
                  className="btn-primary"
                >
                  <Plus className="w-4 h-4" />
                  <span>Ajouter une Option (Promotions & Salles)</span>
                </button>
              </div>
            </div>

            {currentYearOptions.length === 0 ? (
              <div className="p-8 text-center border rounded-none border-dashed space-y-3" style={{ borderColor: 'var(--border)' }}>
                <Layers className="w-10 h-10 text-slate-400 mx-auto" />
                <h4 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                  Aucune option spécifique n'est enregistrée pour l'année {activeYearObj?.nom || ''}
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                  Toutes les classes sont actuellement sous le Tronc Commun. Vous pouvez importer les filières nationales EPST recommandées en 1 clic.
                </p>
                <button
                  onClick={handleImportRecommendedEPSTOptions}
                  className="px-4 py-2 rounded-none bg-indigo-600 text-white text-xs font-bold inline-flex items-center gap-2 shadow-xs cursor-pointer"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>Importer le catalogue d'options EPST</span>
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {currentYearOptions.map(opt => {
                  const isActive = opt.actif !== false;
                  const classesUsingOption = classes.filter(c => c.optionCode === opt.code && (!c.schoolYearId || c.schoolYearId === activeYearObj?.id));

                  return (
                    <div
                      key={opt.code}
                      className={`p-4 rounded-none border space-y-3 transition-all ${
                        isActive ? 'shadow-xs' : 'opacity-60 bg-slate-500/5'
                      }`}
                      style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)' }}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded-none bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20">
                          {opt.code}
                        </span>

                        <button
                          onClick={() => handleToggleOptionActive(opt.code)}
                          className={`px-2 py-0.5 rounded-none text-[10px] font-bold flex items-center gap-1 cursor-pointer transition-colors ${
                            isActive
                              ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                              : 'bg-slate-500/15 text-slate-500'
                          }`}
                          title={isActive ? 'Désactiver pour cette année' : 'Activer'}
                        >
                          {isActive ? <Check className="w-3 h-3" /> : null}
                          <span>{isActive ? 'Active' : 'Inactif'}</span>
                        </button>
                      </div>

                      <div>
                        <h4 className="text-sm font-bold tracking-tight" style={{ color: 'var(--text-primary)' }}>
                          {opt.nom}
                        </h4>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          Filière : {opt.filiere || 'Humanités Générales'}
                        </p>
                      </div>

                      {opt.description && (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed">
                          {opt.description}
                        </p>
                      )}

                      {opt.promotions && opt.promotions.length > 0 && (
                        <div className="flex items-center gap-1 flex-wrap pt-1">
                          {opt.promotions.map((p, idx) => (
                            <span key={idx} className="text-[9.5px] font-medium px-1.5 py-0.5 rounded-none bg-slate-500/10 text-slate-600 dark:text-slate-300">
                              {p}
                            </span>
                          ))}
                        </div>
                      )}

                      <div className="pt-2 border-t flex items-center justify-between text-xs" style={{ borderColor: 'var(--border)' }}>
                        <span className="text-[11px] font-bold text-slate-400">
                          {classesUsingOption.length} classe{classesUsingOption.length > 1 ? 's' : ''} associée{classesUsingOption.length > 1 ? 's' : ''}
                        </span>

                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => {
                              setEditingOption(opt);
                              setSelectedCycleForOption(opt.cycleCode || 'HUMANITES');
                              setIsOptionModalOpen(true);
                            }}
                            className="p-1 rounded-none hover:bg-slate-500/10 text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
                            title="Modifier"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => setDeleteOptionCode(opt.code)}
                            className="p-1 rounded-none hover:bg-rose-500/10 text-rose-600 dark:text-rose-400 transition-colors cursor-pointer"
                            title="Supprimer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── CONTENU DE L'ONGLET 3 : PASSAGE DE PROMOTION & DÉLIBÉRATION EPST ── */}
      {activeTab === 'passage' && (
        <div className="p-6 rounded-none border shadow-md space-y-6" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}>
          <div>
            <h3 className="text-base font-semibold tracking-tight" style={{ color: 'var(--text-primary)' }}>
              Assistant de Délibération & Passage de Promotion EPST
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Promotion en masse conforme aux directives de délibération de l'Éducation Nationale RDC (Seuil de réussite ≥ 50%, repêchage 45-49%, redoublement &lt; 45%).
            </p>
          </div>

          {/* Règle Officielle EPST */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 rounded-none bg-slate-500/5 border" style={{ borderColor: 'var(--border)' }}>
            <div className="flex items-center gap-2 text-xs">
              <span className="w-3 h-3 rounded-none bg-emerald-500 shrink-0" />
              <div>
                <strong className="text-emerald-600 dark:text-emerald-400">Admis / Promu (≥ 50%)</strong>
                <p className="text-[10px] text-slate-400">Passe automatiquement en classe supérieure</p>
              </div>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <span className="w-3 h-3 rounded-none bg-amber-500 shrink-0" />
              <div>
                <strong className="text-amber-600 dark:text-amber-400">Repêchable (45% - 49.9%)</strong>
                <p className="text-[10px] text-slate-400">Délibération ou seconde session autorisée</p>
              </div>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <span className="w-3 h-3 rounded-none bg-rose-500 shrink-0" />
              <div>
                <strong className="text-rose-600 dark:text-rose-400">Redoublant (&lt; 45%)</strong>
                <p className="text-[10px] text-slate-400">Répète l'année dans la même promotion</p>
              </div>
            </div>
          </div>

          {/* Étape 1 : Sélecteurs de Classes & Années Scolaires */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 p-4 rounded-none bg-slate-500/5 border" style={{ borderColor: 'var(--border)' }}>
            {/* 1. Année Source */}
            <div>
              <label className="block text-xs font-bold mb-1.5" style={{ color: 'var(--text-primary)' }}>
                1. Année Scolaire Source
              </label>
              <CustomSelect
                options={schoolYears.map(y => ({ value: y.id, label: `Année ${y.nom}` }))}
                value={passageSourceYearId}
                onChange={val => {
                  setPassageSourceYearId(val);
                  setPassageSourceClassId('');
                }}
                placeholder="Sélectionner l'année source"
              />
            </div>

            {/* 2. Classe Source */}
            <div>
              <label className="block text-xs font-bold mb-1.5" style={{ color: 'var(--text-primary)' }}>
                2. Classe d'Origine
              </label>
              <CustomSelect
                options={formatClassSelectOptions(passageSourceClasses)}
                value={passageSourceClassId}
                onChange={val => setPassageSourceClassId(val)}
                placeholder="Choisir la classe source"
              />
            </div>

            {/* 3. Année Cible */}
            <div>
              <label className="block text-xs font-bold mb-1.5" style={{ color: 'var(--text-primary)' }}>
                3. Année Scolaire Cible
              </label>
              <CustomSelect
                options={schoolYears.map(y => ({ value: y.id, label: `Année ${y.nom}` }))}
                value={passageTargetYearId}
                onChange={val => setPassageTargetYearId(val)}
                placeholder="Sélectionner l'année cible"
              />
            </div>

            {/* 4. Classe Destination par Défaut */}
            <div>
              <label className="block text-xs font-bold mb-1.5" style={{ color: 'var(--text-primary)' }}>
                4. Classe Supérieure Cible (Par défaut)
              </label>
              <CustomSelect
                options={formatClassSelectOptions(passageTargetClasses)}
                value={passageDefaultTargetClassId}
                onChange={val => setPassageDefaultTargetClassId(val)}
                placeholder="Choisir la classe cible"
              />
            </div>
          </div>

          {/* Étape 2 : Tableau interactif des élèves */}
          {passageSourceClassId ? (
            <div className="space-y-4 pt-2">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                    Effectif de la classe : {sourceClassStudents.length} élève(s)
                  </span>
                  <span className="text-slate-300 dark:text-slate-700">·</span>
                  <span className="text-xs text-indigo-600 dark:text-indigo-400 font-bold">
                    {deliberationStats.selected} sélectionné(s)
                  </span>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    onClick={handleSelectAdmisOnly}
                    className="px-2.5 py-1 text-[11px] font-bold rounded-none border border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/20 cursor-pointer"
                  >
                    Sélectionner Admis (≥ 50%)
                  </button>
                  <button
                    onClick={handleSelectRepeatersOnly}
                    className="px-2.5 py-1 text-[11px] font-bold rounded-none border border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400 hover:bg-rose-500/20 cursor-pointer"
                  >
                    Sélectionner Redoublants (&lt; 45%)
                  </button>
                  <button
                    onClick={() => handleSelectAllPassage(true)}
                    className="px-2.5 py-1 text-[11px] font-bold rounded-none border hover:bg-slate-500/10 cursor-pointer"
                    style={{ borderColor: 'var(--border)', color: 'var(--text-primary)' }}
                  >
                    Tout sélectionner
                  </button>
                  <button
                    onClick={() => handleSelectAllPassage(false)}
                    className="px-2.5 py-1 text-[11px] font-bold rounded-none border hover:bg-slate-500/10 cursor-pointer text-slate-400"
                    style={{ borderColor: 'var(--border)' }}
                  >
                    Désélectionner
                  </button>
                </div>
              </div>

              {sourceClassStudents.length === 0 ? (
                <p className="p-6 text-center text-xs text-slate-400 border rounded-none" style={{ borderColor: 'var(--border)' }}>
                  Aucun élève inscrit dans cette classe d'origine.
                </p>
              ) : (
                <div className="rounded-none border overflow-x-auto max-h-96 sidebar-scroll" style={{ borderColor: 'var(--border)', background: 'var(--bg-sunken)' }}>
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="sticky top-0 z-10 uppercase tracking-wider text-[10px] font-bold text-slate-500 dark:text-slate-400" style={{ background: 'var(--bg-surface)' }}>
                      <tr className="border-b" style={{ borderColor: 'var(--border)' }}>
                        <th className="p-3 w-10 text-center">
                          <input
                            type="checkbox"
                            checked={deliberationStats.selected === sourceClassStudents.length && sourceClassStudents.length > 0}
                            onChange={e => handleSelectAllPassage(e.target.checked)}
                            className="cursor-pointer"
                          />
                        </th>
                        <th className="p-3">Matricule & Identité Élève</th>
                        <th className="p-3">Moyenne Annuelle</th>
                        <th className="p-3">Mention EPST</th>
                        <th className="p-3">Décision du Jury</th>
                        <th className="p-3">Classe d'Affectation Cible</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/40">
                      {sourceClassStudents.map(st => {
                        const delib = studentDeliberations[st.id] || {
                          selected: false,
                          percentage: 60,
                          decision: 'PASS',
                          targetClassId: passageDefaultTargetClassId,
                        };

                        const isAdmis = delib.percentage >= 50;
                        const isRepechable = delib.percentage >= 45 && delib.percentage < 50;

                        return (
                          <tr
                            key={st.id}
                            className={`transition-colors ${delib.selected ? 'bg-indigo-500/5' : 'hover:bg-slate-500/5'}`}
                          >
                            <td className="p-3 text-center">
                              <input
                                type="checkbox"
                                checked={delib.selected}
                                onChange={e => {
                                  setStudentDeliberations(prev => ({
                                    ...prev,
                                    [st.id]: { ...delib, selected: e.target.checked },
                                  }));
                                }}
                                className="cursor-pointer"
                              />
                            </td>

                            <td className="p-3">
                              <div className="font-bold" style={{ color: 'var(--text-primary)' }}>
                                {st.prenom} {st.nom} {st.postnom || ''}
                              </div>
                              <div className="font-mono text-[10.5px] text-slate-400 flex items-center gap-2">
                                <span>Mat: {st.registrationNumber}</span>
                                <span>· Sexe: {st.sexe === 'M' ? 'M' : 'F'}</span>
                              </div>
                            </td>

                            <td className="p-3 font-mono font-bold">
                              <input
                                type="number"
                                min={0}
                                max={100}
                                step={0.1}
                                value={delib.percentage}
                                onChange={e => {
                                  const val = parseFloat(e.target.value) || 0;
                                  const newDecision = val >= 50 ? 'PASS' : val >= 45 ? 'REPECHAGE_PASS' : 'REPEAT';
                                  setStudentDeliberations(prev => ({
                                    ...prev,
                                    [st.id]: {
                                      ...delib,
                                      percentage: val,
                                      decision: newDecision,
                                    },
                                  }));
                                }}
                                className="w-16 px-1.5 py-1 text-xs font-bold rounded-none border text-center outline-none"
                                style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
                              />
                              <span className="ml-1 text-[11px] text-slate-400">%</span>
                            </td>

                            <td className="p-3">
                              {isAdmis ? (
                                <span className="px-2 py-0.5 rounded-none text-[10px] font-bold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
                                  {delib.percentage >= 80 ? 'Élite' : delib.percentage >= 70 ? 'Distinction' : delib.percentage >= 60 ? 'Satisfaction' : 'Passe'}
                                </span>
                              ) : isRepechable ? (
                                <span className="px-2 py-0.5 rounded-none text-[10px] font-bold bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30">
                                  Ajourné / Repêchable
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 rounded-none text-[10px] font-bold bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/30">
                                  Échec / Redouble
                                </span>
                              )}
                            </td>

                            <td className="p-3">
                              <select
                                value={delib.decision}
                                onChange={e => {
                                  const dec = e.target.value as any;
                                  setStudentDeliberations(prev => ({
                                    ...prev,
                                    [st.id]: { ...delib, decision: dec },
                                  }));
                                }}
                                className="px-2 py-1 text-xs font-semibold rounded-none border outline-none cursor-pointer"
                                style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
                              >
                                <option value="PASS">Promu (Classe Supérieure)</option>
                                <option value="REPECHAGE_PASS">Repêché par Jury (Promu)</option>
                                <option value="REPEAT">Redoublant (Même promotion)</option>
                                <option value="EXCLU">Exclusion / Démission</option>
                              </select>
                            </td>

                            <td className="p-3 min-w-[200px]">
                              <select
                                value={delib.targetClassId}
                                onChange={e => {
                                  const tCls = e.target.value;
                                  setStudentDeliberations(prev => ({
                                    ...prev,
                                    [st.id]: { ...delib, targetClassId: tCls },
                                  }));
                                }}
                                className="w-full px-2 py-1 text-xs font-medium rounded-none border outline-none cursor-pointer"
                                style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
                              >
                                {passageTargetClasses.map(tc => (
                                  <option key={tc.id} value={tc.id}>
                                    {tc.nom} ({tc.optionCode === 'TRONC_COMMUN' ? 'Tronc Commun' : tc.optionCode})
                                  </option>
                                ))}
                              </select>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Étape 3 : Options financières & Exécution */}
              <div className="p-4 rounded-none border space-y-4" style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)' }}>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <label className="flex items-center gap-2 cursor-pointer text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                      <input
                        type="checkbox"
                        checked={passageGenerateInvoice}
                        onChange={e => setPassageGenerateInvoice(e.target.checked)}
                        className="cursor-pointer"
                      />
                      <span>Générer automatiquement une facture de réinscription / minerval annuel</span>
                    </label>
                    <p className="text-[11px] text-slate-400 pl-5">
                      Crée une créance officielle dans le module de facturation pour chaque élève réinscrit.
                    </p>
                  </div>

                  {passageGenerateInvoice && (
                    <div className="flex items-center gap-2">
                      <div className="w-28">
                        <input
                          type="number"
                          min={0}
                          value={passageInvoiceAmount}
                          onChange={e => setPassageInvoiceAmount(parseFloat(e.target.value) || 0)}
                          placeholder="Montant"
                          className="w-full px-2 py-1 text-xs font-bold rounded-none border text-right outline-none"
                          style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
                        />
                      </div>
                      <select
                        value={passageInvoiceCurrency}
                        onChange={e => setPassageInvoiceCurrency(e.target.value as any)}
                        className="px-2 py-1 text-xs font-bold rounded-none border outline-none cursor-pointer"
                        style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
                      >
                        <option value="USD">USD ($)</option>
                        <option value="CDF">CDF (FC)</option>
                      </select>
                    </div>
                  )}
                </div>

                <div className="pt-3 border-t flex flex-col sm:flex-row sm:items-center justify-between gap-3" style={{ borderColor: 'var(--border)' }}>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    Conservation certifiée de l'historique scolaire de l'élève pour le palmarès officiel.
                  </div>

                  <button
                    disabled={deliberationStats.selected === 0 || isProcessingPassage}
                    onClick={handleExecuteBulkPromotion}
                    className="px-6 py-2.5 rounded-none bg-indigo-600 hover:bg-indigo-700 active:scale-[0.98] text-white font-bold text-xs shadow-md shadow-indigo-500/25 hover:shadow-lg flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className={`w-4 h-4 ${isProcessingPassage ? 'animate-spin' : ''}`} />
                    <span>
                      {isProcessingPassage
                        ? 'Traitement de la réinscription en cours...'
                        : `Valider et Réinscrire ${deliberationStats.selected} Élève(s)`}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <p className="p-8 text-center text-xs text-slate-400 border border-dashed rounded-none" style={{ borderColor: 'var(--border)' }}>
              Veuillez sélectionner une classe source ci-dessus pour lancer la délibération et le passage d'effectif.
            </p>
          )}
        </div>
      )}

      {/* ── CONTENU DE L'ONGLET 4 : SALLES PHYSIQUES ── */}
      {activeTab === 'locaux' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
                Salles & Locaux Physiques ({salles.length})
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Inventaire du patrimoine immobilier et affectation des capacités d'accueil.
              </p>
            </div>
            <button
              onClick={() => {
                setEditingRoom(null);
                setIsRoomModalOpen(true);
              }}
              className="px-4 py-2.5 rounded-none bg-indigo-600 hover:bg-indigo-700 active:scale-[0.97] text-white font-bold text-xs shadow-md shadow-indigo-500/20 hover:shadow-lg hover:shadow-indigo-500/30 flex items-center gap-1.5 transition-all duration-200 cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Ajouter une Salle
            </button>
          </div>

          {sallesPagination.paginated.length === 0 ? (
            <div className="p-12 text-center rounded-none border space-y-3" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}>
              <Building className="w-12 h-12 text-slate-400 mx-auto" />
              <h3 className="text-base font-bold" style={{ color: 'var(--text-primary)' }}>Aucune salle physique enregistrée</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                Ajoutez les salles, amphithéâtres et locaux de votre établissement pour les affecter aux classes.
              </p>
              <button
                onClick={() => {
                  setEditingRoom(null);
                  setIsRoomModalOpen(true);
                }}
                className="px-4 py-2 rounded-none bg-indigo-600 text-white font-bold text-xs inline-flex items-center gap-1.5 shadow-md shadow-indigo-500/25 cursor-pointer"
              >
                <Plus className="w-4 h-4" /> Ajouter une Salle
              </button>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {sallesPagination.paginated.map(s => (
                  <div
                    key={s.id}
                    className="p-5 rounded-none border shadow-sm hover:shadow-md hover:border-indigo-500/40 transition-all duration-150 space-y-3.5"
                    style={{ background: 'var(--bg-surface)' }}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[10px] font-semibold px-2.5 py-0.5 rounded bg-indigo-500/15 text-indigo-700 dark:text-indigo-300">
                        {s.codeSalle}
                      </span>
                      <span className={`px-2.5 py-0.5 rounded text-[10px] font-bold ${s.statut === 'DISPONIBLE' ? 'bg-emerald-500/15 text-emerald-600' : 'bg-amber-500/15 text-amber-600'}`}>
                        {s.statut}
                      </span>
                    </div>

                    <div>
                      <h4 className="text-sm font-extrabold" style={{ color: 'var(--text-primary)' }}>{s.nomSalle}</h4>
                      <p className="text-xs text-slate-400 font-medium mt-0.5">{s.batiment || 'Bâtiment Principal'}</p>
                    </div>

                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800/40 flex justify-between text-xs font-bold">
                      <span className="text-slate-500 dark:text-slate-400">Capacité :</span>
                      <span className="text-indigo-600 dark:text-indigo-400">{s.capacite} places assises</span>
                    </div>

                    <div className="pt-2 flex justify-end gap-1.5">
                      <button
                        onClick={() => {
                          setEditingRoom(s);
                          setIsRoomModalOpen(true);
                        }}
                        className="p-2 rounded-none text-slate-600 dark:text-slate-300 shadow-xs hover:shadow-md hover:bg-slate-500/10 active:scale-[0.95] transition-all duration-200 cursor-pointer"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => setDeleteRoomId(s.id)}
                        className="p-2 rounded-none text-rose-600 dark:text-rose-400 shadow-xs hover:shadow-md hover:bg-rose-500/10 active:scale-[0.95] transition-all duration-200 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
              {!loading && filteredSalles.length > 0 && (
                <Pagination
                  currentPage={sallesPagination.page}
                  totalPages={sallesPagination.totalPages}
                  total={sallesPagination.total}
                  pageSize={sallesPagination.pageSize}
                  start={sallesPagination.start}
                  end={sallesPagination.end}
                  onPageChange={sallesPagination.setPage}
                  onPageSizeChange={sallesPagination.setPageSize}
                />
              )}
            </>
          )}
        </div>
      )}

      {/* ── MODALE DÉTAIL CLASSE : LISTE ÉLÈVES INSCRITS DANS LA PROMOTION ── */}
      {selectedClassDetail && createPortal(
        <div
          className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-[2px] animate-fade-in select-none"
          onClick={() => setSelectedClassDetail(null)}
        >
          <div
            className="w-full max-w-4xl rounded-none border shadow-2xl overflow-hidden animate-scale-in flex flex-col max-h-[85vh] transition-all"
            style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}
            onClick={e => e.stopPropagation()}
          >
            {/* Header */}
            <div
              className="p-5 border-b flex items-center justify-between gap-3 shrink-0"
              style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)' }}
            >
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-none bg-indigo-600 text-white shrink-0">
                  <BookOpen className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-semibold tracking-tight" style={{ color: 'var(--text-primary)' }}>
                    Rôle de la Classe : {selectedClassDetail.nom}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Titulaire : {selectedClassDetail.professeurTitulaire} · Local : {selectedClassDetail.salle}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setSelectedClassDetail(null)}
                className="p-2 rounded-none border border-slate-200 dark:border-slate-800 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Student Roster Table */}
            <div className="p-5 overflow-y-auto flex-1 sidebar-scroll space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                  Total : {eleves.filter(e => e.classId === selectedClassDetail.id || e.nomClasse === selectedClassDetail.nom).length} Élèves Inscrits
                </span>
                <button
                  onClick={() => alert(`Impression du rôle d'appel pour la classe ${selectedClassDetail.nom}...`)}
                  className="px-3 py-1.5 rounded-none border text-xs font-bold flex items-center gap-1.5 hover:bg-slate-500/10 cursor-pointer"
                  style={{ borderColor: 'var(--border)', color: 'var(--text-primary)' }}
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Imprimer le Rôle d'Appel</span>
                </button>
              </div>

              <div className="rounded-none border overflow-hidden" style={{ borderColor: 'var(--border)' }}>
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-slate-500/10 uppercase tracking-wider text-[10px] font-bold text-slate-500 dark:text-slate-400">
                    <tr className="border-b" style={{ borderColor: 'var(--border)' }}>
                      <th className="p-3">Matricule</th>
                      <th className="p-3">Nom, Postnom & Prénom</th>
                      <th className="p-3">Sexe</th>
                      <th className="p-3">Date Naissance</th>
                      <th className="p-3">Contact Responsable</th>
                      <th className="p-3">Statut</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/40">
                    {eleves.filter(e => e.classId === selectedClassDetail.id || e.nomClasse === selectedClassDetail.nom).length === 0 ? (
                      <tr>
                        <td colSpan={6} className="p-8 text-center text-xs text-slate-400">
                          Aucun élève inscrit dans cette classe pour le moment.
                        </td>
                      </tr>
                    ) : (
                      eleves.filter(e => e.classId === selectedClassDetail.id || e.nomClasse === selectedClassDetail.nom).map(s => (
                        <tr key={s.id} className="hover:bg-slate-500/5 transition-colors">
                          <td className="p-3 font-mono font-bold text-indigo-500">{s.registrationNumber}</td>
                          <td className="p-3 font-extrabold" style={{ color: 'var(--text-primary)' }}>
                            {s.prenom} {s.nom} {s.postnom}
                          </td>
                          <td className="p-3 font-bold">{s.sexe === 'M' ? 'M' : 'F'}</td>
                          <td className="p-3 font-medium text-slate-400">{s.dateNaissance}</td>
                          <td className="p-3 font-medium text-slate-400">{s.telephoneParent || s.nomParent}</td>
                          <td className="p-3">
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/15 text-emerald-600 border border-emerald-500/30">
                              {s.statut}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* ── MODALE NOUVELLE CLASSE / MODIFICATION DE CLASSE ── */}
      <ClassFormModal
        isOpen={isClassModalOpen}
        onClose={() => {
          setIsClassModalOpen(false);
          setEditingClass(null);
        }}
        onSave={handleSaveClass}
        initialData={editingClass}
        salles={salles}
        teachers={teachers}
        schoolYears={schoolYears}
        activeSchoolYearId={selectedYearId !== 'ALL' ? selectedYearId : activeYearId}
        availableOptions={currentYearOptions}
      />

      {/* ── MODALE CRÉATION D'OPTION DE CYCLE / ANNÉE ── */}
      <OptionFormModal
        isOpen={isOptionModalOpen}
        onClose={() => {
          setIsOptionModalOpen(false);
          setEditingOption(null);
        }}
        onSave={handleSaveOption}
        initialData={editingOption}
        defaultCycleCode={selectedCycleForOption}
        schoolYearNom={activeYearObj?.nom}
      />

      {/* ── ASSISTANT GUIDÉ AJOUT D'OPTION (OPTION → PROMOTIONS → SALLES PHYSIQUES) ── */}
      {activeYearObj && (
        <AddOptionToYearModal
          isOpen={isGuidedOptionModalOpen}
          onClose={() => setIsGuidedOptionModalOpen(false)}
          year={activeYearObj}
          existingOptions={currentYearOptions}
          existingSalles={salles}
          existingClasses={classes.filter(c => !c.schoolYearId || c.schoolYearId === activeYearObj.id)}
          onSaved={async () => {
            await loadData();
          }}
        />
      )}

      {/* ── MODALE RECONDUCTION DE STRUCTURE SCOLAIRE ── */}
      {isReconductModalOpen && createPortal(
        <div
          className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-[2px] animate-fade-in select-none"
          onClick={() => setIsReconductModalOpen(false)}
        >
          <div
            className="w-full max-w-2xl rounded-none shadow-2xl border p-6 space-y-5 animate-scale-in"
            style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b pb-3" style={{ borderColor: 'var(--border)' }}>
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-none bg-indigo-600 text-white">
                  <Copy className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold" style={{ color: 'var(--text-primary)' }}>
                    Reconduire la Structure Scolaire
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Duplication rapide des classes et options vers une nouvelle année scolaire.
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsReconductModalOpen(false)}
                className="p-1.5 rounded-none text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-bold mb-1.5" style={{ color: 'var(--text-primary)' }}>
                  Année Scolaire d'Origine (Source)
                </label>
                <CustomSelect
                  options={schoolYears.map(y => ({ value: y.id, label: `Année ${y.nom}` }))}
                  value={reconductSourceYearId}
                  onChange={val => setReconductSourceYearId(val)}
                  placeholder="Choisir l'année source"
                />
              </div>

              <div>
                <label className="block text-xs font-bold mb-1.5" style={{ color: 'var(--text-primary)' }}>
                  Année Scolaire de Destination (Cible)
                </label>
                <CustomSelect
                  options={schoolYears.map(y => ({ value: y.id, label: `Année ${y.nom}` }))}
                  value={reconductTargetYearId}
                  onChange={val => setReconductTargetYearId(val)}
                  placeholder="Choisir l'année cible"
                />
              </div>

              <div className="p-3 rounded-none bg-slate-500/10 space-y-2">
                <label className="flex items-center gap-2 cursor-pointer text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                  <input
                    type="checkbox"
                    checked={reconductIncludeClasses}
                    onChange={e => setReconductIncludeClasses(e.target.checked)}
                    className="cursor-pointer"
                  />
                  <span>Reconduire les classes (cycles, locaux, titulaires, effectif à 0)</span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                  <input
                    type="checkbox"
                    checked={reconductIncludeOptions}
                    onChange={e => setReconductIncludeOptions(e.target.checked)}
                    className="cursor-pointer"
                  />
                  <span>Reconduire les options & sections EPST configurées</span>
                </label>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t" style={{ borderColor: 'var(--border)' }}>
              <button
                onClick={() => setIsReconductModalOpen(false)}
                className="px-4 py-2 rounded-none border text-xs font-bold hover:bg-slate-500/10 cursor-pointer"
                style={{ borderColor: 'var(--border)', color: 'var(--text-primary)' }}
              >
                Annuler
              </button>
              <button
                disabled={isReconducting || !reconductSourceYearId || !reconductTargetYearId || reconductSourceYearId === reconductTargetYearId}
                onClick={handleExecuteReconduct}
                className="px-5 py-2 rounded-none bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-2 shadow-xs cursor-pointer disabled:opacity-50"
              >
                <Copy className={`w-4 h-4 ${isReconducting ? 'animate-spin' : ''}`} />
                <span>{isReconducting ? 'Reconduction en cours...' : 'Lancer la Reconduction'}</span>
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* ── MODALE CRÉATION EN BLOC DE CLASSES RDC ── */}
      <BulkAddClassesModal
        isOpen={isBulkAddModalOpen}
        onClose={() => setIsBulkAddModalOpen(false)}
        onCreated={handleBulkCreated}
        schoolYears={schoolYears}
        activeSchoolYearId={selectedYearId !== 'ALL' ? selectedYearId : activeYearId}
        existingClasses={classes}
      />

      {/* ── MODALE SALLE PHYSIQUE ── */}
      <RoomFormModal
        isOpen={isRoomModalOpen}
        onClose={() => {
          setIsRoomModalOpen(false);
          setEditingRoom(null);
        }}
        onSave={handleSaveRoom}
        initialData={editingRoom}
      />

      {/* ── CONFIRMATION SUPPRESSION OPTION ── */}
      {deleteOptionCode && createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-[2px] animate-fade-in select-none" onClick={() => setDeleteOptionCode(null)}>
          <div
            className="w-full max-w-md rounded-none shadow-2xl border p-6 space-y-4 text-center"
            style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
            onClick={e => e.stopPropagation()}
          >
            <div className="w-12 h-12 rounded-none bg-rose-500/20 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto border border-rose-500/30">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-base font-bold" style={{ color: 'var(--text-primary)' }}>Supprimer cette option ?</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Êtes-vous sûr de vouloir supprimer l'option "{deleteOptionCode}" de l'année scolaire ? Les classes déjà enregistrées conserveront leur intitulé.
              </p>
            </div>
            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                onClick={() => setDeleteOptionCode(null)}
                className="px-4 py-2 rounded-none border font-bold text-xs hover:bg-slate-500/20 cursor-pointer"
                style={{ borderColor: 'var(--border)', color: 'var(--text-primary)' }}
              >
                Annuler
              </button>
              <button
                onClick={() => handleDeleteOption(deleteOptionCode)}
                className="px-5 py-2 rounded-none bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs shadow-xs cursor-pointer"
              >
                Confirmer
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* ── CONFIRMATION SUPPRESSION CLASSE ── */}
      {deleteClassId && createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-[2px] animate-fade-in select-none" onClick={() => setDeleteClassId(null)}>
          <div
            className="w-full max-w-md rounded-none shadow-2xl border p-6 space-y-4 text-center"
            style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
            onClick={e => e.stopPropagation()}
          >
            <div className="w-12 h-12 rounded-none bg-rose-500/20 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto border border-rose-500/30">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-base font-bold" style={{ color: 'var(--text-primary)' }}>Supprimer cette classe ?</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Êtes-vous sûr de vouloir supprimer cette classe ? Cette action supprimera sa référence académique.
              </p>
            </div>
            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                onClick={() => setDeleteClassId(null)}
                className="px-4 py-2 rounded-none border font-bold text-xs hover:bg-slate-500/20 cursor-pointer"
                style={{ borderColor: 'var(--border)', color: 'var(--text-primary)' }}
              >
                Annuler
              </button>
              <button
                onClick={() => handleDeleteClass(deleteClassId)}
                className="px-5 py-2 rounded-none bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs shadow-xs cursor-pointer"
              >
                Confirmer
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* ── CONFIRMATION SUPPRESSION SALLE ── */}
      {deleteRoomId && createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-[2px] animate-fade-in select-none" onClick={() => setDeleteRoomId(null)}>
          <div
            className="w-full max-w-md rounded-none shadow-2xl border p-6 space-y-4 text-center"
            style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
            onClick={e => e.stopPropagation()}
          >
            <div className="w-12 h-12 rounded-none bg-rose-500/20 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto border border-rose-500/30">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-base font-bold" style={{ color: 'var(--text-primary)' }}>Supprimer ce local / salle ?</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Êtes-vous sûr de vouloir supprimer cette salle d'étude du registre ?
              </p>
            </div>
            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                onClick={() => setDeleteRoomId(null)}
                className="px-4 py-2 rounded-none border font-bold text-xs hover:bg-slate-500/20 cursor-pointer"
                style={{ borderColor: 'var(--border)', color: 'var(--text-primary)' }}
              >
                Annuler
              </button>
              <button
                onClick={() => handleDeleteRoom(deleteRoomId)}
                className="px-5 py-2 rounded-none bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs shadow-xs cursor-pointer"
              >
                Confirmer
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* ── PLEIN ÉCRAN TABLE DES CLASSES EDGE-TO-EDGE ── */}
      {isTableFullscreen && createPortal(
        <div
          className={`fixed inset-0 z-[99999] flex flex-col font-sans animate-fade-in ${typeof document !== 'undefined' && document.documentElement.classList.contains('dark') ? 'dark' : 'light'}`}
          style={{ background: 'var(--bg-surface)', color: 'var(--text-primary)' }}
        >
          <div
            className="flex-1 flex flex-col overflow-hidden rounded-none"
            style={{ background: 'var(--bg-surface)' }}
          >
            {/* Top Bar Fullscreen */}
            <div
              className="h-12 px-4 border-b flex items-center justify-between gap-3 shrink-0 shadow-xs"
              style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
            >
              <div className="flex items-center gap-3 shrink-0">
                <div className="flex items-center gap-2">
                  <School className="w-4 h-4 text-indigo-500" />
                  <span className="text-xs font-semibold uppercase tracking-wider text-indigo-500">
                    Classes & Promotions (Plein Écran)
                  </span>
                  <span className="px-2 py-0.5 rounded-none text-[10px] font-bold bg-indigo-500/10 text-indigo-500 border border-indigo-500/20">
                    {filteredClasses.length} classe{filteredClasses.length > 1 ? 's' : ''}
                  </span>
                </div>
              </div>

              {/* Quick search & filters */}
              <div className="flex items-center gap-2 flex-1 mx-4 min-w-[200px]">
                <div className="relative flex-1 min-w-[180px]">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
                  <input
                    className="w-full pl-8 pr-3 py-1 rounded-none text-xs border outline-none font-medium transition-colors"
                    style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
                    placeholder="Filtrer en direct..."
                    value={searchQuery}
                    onChange={e => setSearchQuery(e.target.value)}
                  />
                </div>

                <div className="w-44 shrink-0">
                  <CustomSelect
                    options={cycleOptions}
                    value={cycleFilter}
                    onChange={val => setCycleFilter(val)}
                    placeholder="Cycle"
                  />
                </div>

                <div className="w-44 shrink-0">
                  <CustomSelect
                    options={dynamicOptionFilterOptions}
                    value={optionFilter}
                    onChange={val => setOptionFilter(val)}
                    placeholder="Option"
                  />
                </div>

                <button
                  onClick={() => setIsTableFullscreen(false)}
                  className="flex items-center gap-1.5 px-3 py-1 rounded-none border text-xs font-bold shadow-xs cursor-pointer shrink-0 hover:bg-rose-500/10 hover:text-rose-600 hover:border-rose-500/30 transition-colors"
                  style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
                  title="Quitter le plein écran (Échap)"
                >
                  <Minimize2 className="w-3.5 h-3.5" />
                  <span>Quitter Plein Écran (Échap)</span>
                </button>
              </div>
            </div>

            {/* Table */}
            <div className="flex-1 overflow-auto flex flex-col">
              {renderClassesTable(true)}
            </div>

            {/* Pagination footer in fullscreen */}
            <div className="p-2 border-t shrink-0" style={{ borderColor: 'var(--border)', background: 'var(--bg-sunken)' }}>
              <Pagination
                currentPage={classesPagination.page}
                totalPages={classesPagination.totalPages}
                total={classesPagination.total}
                pageSize={classesPagination.pageSize}
                start={classesPagination.start}
                end={classesPagination.end}
                onPageChange={classesPagination.setPage}
                onPageSizeChange={classesPagination.setPageSize}
              />
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};
