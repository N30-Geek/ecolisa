import React, { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  GraduationCap,
  Users,
  Search,
  Plus,
  Filter,
  Download,
  Eye,
  Edit3,
  Trash2,
  MoreVertical,
  QrCode,
  Printer,
  FileText,
  Check,
  Star,
  BookOpen,
  ArrowLeft,
  Grid,
  List,
  User,
  Phone,
  Mail,
  MapPin,
  Heart,
  BadgeAlert,
  ShieldCheck,
  Sparkles,
  AlertTriangle,
  FileCheck,
  ArrowUpDown,
  X,
  Maximize2,
  Minimize2,
  ChevronUp,
  ChevronDown,
  SlidersHorizontal,
  RefreshCw,
  UserPlus,
  UserCheck,
  Copy
} from 'lucide-react';
import { Eleve, ClasseScolaire } from '../../types';
import { getStudentOption, getOptionLabel } from '../../utils/options';
import { formatClassSelectOptions } from '../../utils/academicContext';
import { LocalDatabaseService } from '../../services/localDatabase';
import { canEditPersonalInfo } from '../../utils/permissions';
import { CustomSelect, SelectOption } from '../common/CustomSelect';
import { SortableTh } from '../common/SortableTh';
import { StudentRegistrationModal } from './StudentRegistrationModal';
import { StudentIdCardModal } from './StudentIdCardModal';
import { StudentFullFileModal } from './StudentFullFileModal';
import { StudentDocumentsModal } from './StudentDocumentsModal';
import { BulkIdCardModal } from './BulkIdCardModal';
import { StudentDetailPage } from './StudentDetailPage';
import { SmartReinscriptionModal } from './SmartReinscriptionModal';
import { PhotoLightboxModal } from '../common/PhotoLightboxModal';
import { Pagination } from '../common/Pagination';
import { useContextMenu } from '../common/ContextMenuProvider';
import { usePagination } from '../../hooks/usePagination';
import { useSearchTarget } from '../../hooks/useSearchTarget';

interface StudentsManagerProps {
  initialClassFilter?: string;
  activeSchoolYear?: string;
  registrationRequest?: number;
}


// ── COMPOSANT MENU ACTIONS ÉLÈVE DROPDOWN (PORTAL INSERÉ HORS CONTENEURS DE DÉFILEMENT) ──
interface StudentActionMenuProps {
  student: Eleve;
  onViewDetail: (student: Eleve) => void;
  onViewQrCard: (student: Eleve) => void;
  onViewDocs: (student: Eleve) => void;
  onEdit: (student: Eleve) => void;
  onDelete: (id: string) => void;
  onZoomPhoto?: (student: Eleve) => void;
  canEdit?: boolean;
}

const StudentActionMenu: React.FC<StudentActionMenuProps> = ({
  student,
  onViewDetail,
  onViewQrCard,
  onViewDocs,
  onEdit,
  onDelete,
  onZoomPhoto,
  canEdit = false,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const computePosition = () => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const menuWidth = 220;
    const menuHeight = 230;

    let left = rect.right - menuWidth;
    left = Math.max(12, Math.min(left, window.innerWidth - menuWidth - 12));

    const openUpwards = rect.bottom + menuHeight + 8 > window.innerHeight;
    const top = openUpwards ? Math.max(12, rect.top - menuHeight - 6) : rect.bottom + 6;

    setPosition({ top, left });
  };

  const toggleMenu = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isOpen) {
      setIsOpen(false);
    } else {
      computePosition();
      setIsOpen(true);
    }
  };

  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (menuRef.current?.contains(target) || triggerRef.current?.contains(target)) return;
      setIsOpen(false);
    };

    const handleReposition = () => setIsOpen(false);

    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('scroll', handleReposition, true);
    window.addEventListener('resize', handleReposition);

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('scroll', handleReposition, true);
      window.removeEventListener('resize', handleReposition);
    };
  }, [isOpen]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={toggleMenu}
        className="p-2 rounded-none text-slate-500 hover:text-indigo-600 dark:text-slate-400 dark:hover:text-indigo-400 hover:bg-indigo-500/10 active:scale-[0.95] transition-all cursor-pointer"
        title="Options & Actions Élève"
      >
        <MoreVertical className="w-4 h-4" />
      </button>

      {isOpen && position && createPortal(
        <div
          ref={menuRef}
          className="fixed w-52 rounded-none border shadow-lg p-1 space-y-0.5 animate-fade-in"
          style={{
            top: position.top,
            left: position.left,
            zIndex: 99999,
            background: 'var(--sidebar-popover-bg, var(--bg-surface))',
            borderColor: 'var(--sidebar-popover-border, var(--border))',
            color: 'var(--text-primary)',
            boxShadow: 'var(--shadow-sm)',
          }}
        >
          <button
            onClick={() => { setIsOpen(false); onViewDetail(student); }}
            className="w-full px-2.5 py-1.5 rounded-none text-xs font-medium flex items-center gap-2 hover:bg-indigo-500/10 text-left transition-colors cursor-pointer"
          >
            <Eye className="w-3.5 h-3.5 text-indigo-500" />
            <span>Voir la Fiche Élève</span>
          </button>

          <button
            onClick={() => { setIsOpen(false); onViewQrCard(student); }}
            className="w-full px-2.5 py-1.5 rounded-none text-xs font-medium flex items-center gap-2 hover:bg-indigo-500/10 text-left transition-colors cursor-pointer"
          >
            <QrCode className="w-3.5 h-3.5 text-indigo-500" />
            <span>Carte QR d'Élève</span>
          </button>

          <button
            onClick={() => { setIsOpen(false); onViewDocs(student); }}
            className="w-full px-2.5 py-1.5 rounded-none text-xs font-medium flex items-center gap-2 hover:bg-indigo-500/10 text-left transition-colors cursor-pointer"
          >
            <FileCheck className="w-3.5 h-3.5 text-indigo-500" />
            <span>Dossier & Pièces (Scans)</span>
          </button>

          {canEdit && (
            <button
              onClick={() => { setIsOpen(false); onEdit(student); }}
              className="w-full px-2.5 py-1.5 rounded-none text-xs font-medium flex items-center gap-2 hover:bg-amber-500/10 text-amber-700 dark:text-amber-300 text-left transition-colors cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5 text-amber-500" />
              <span>Éditer les Informations</span>
            </button>
          )}

          <button
            onClick={() => { setIsOpen(false); onZoomPhoto?.(student); }}
            className="w-full px-2.5 py-1.5 rounded-none text-xs font-medium flex items-center gap-2 hover:bg-indigo-500/10 text-left transition-colors cursor-pointer"
          >
            <Maximize2 className="w-3.5 h-3.5 text-indigo-500" />
            <span>Agrandir la Photo</span>
          </button>

          {canEdit && (
            <>
              <div className="my-1 border-t border-slate-100 dark:border-slate-800/40" />

              <button
                onClick={() => { setIsOpen(false); onDelete(student.id); }}
                className="w-full px-2.5 py-1.5 rounded-none text-xs font-medium flex items-center gap-2 hover:bg-rose-500/10 text-rose-600 dark:text-rose-400 text-left transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5 text-rose-500" />
                <span>Supprimer du Registre</span>
              </button>
            </>
          )}
        </div>,
        document.body
      )}
    </>
  );
};

// ── COMPOSANT PRINCIPAL STUDENTS MANAGER ──
export const StudentsManager: React.FC<StudentsManagerProps> = ({ initialClassFilter = '', activeSchoolYear, registrationRequest }) => {
  const { openContextMenu } = useContextMenu();
  const [students, setStudents] = useState<Eleve[]>([]);
  const [classes, setClasses] = useState<ClasseScolaire[]>([]);
  const [loading, setLoading] = useState(true);

  // Filtres & Tri
  const [search, setSearch] = useState('');
  const [selectedClass, setSelectedClass] = useState(initialClassFilter);
  const [selectedSalle, setSelectedSalle] = useState<string>('ALL');
  const [selectedOption, setSelectedOption] = useState<string>('ALL');
  const [selectedCycle, setSelectedCycle] = useState('ALL');
  const [selectedStatut, setSelectedStatut] = useState('ALL');
  const [selectedSexe, setSelectedSexe] = useState('ALL');
  const [sortBy, setSortBy] = useState<'NAME_ASC' | 'NAME_DESC' | 'DATE_DESC' | 'CLASS'>('NAME_ASC');
  const [tableSortField, setTableSortField] = useState<string>('name');
  const [tableSortOrder, setTableSortOrder] = useState<'asc' | 'desc'>('asc');
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('table');

  const handleTableSort = (field: string) => {
    if (tableSortField === field) {
      setTableSortOrder(prev => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setTableSortField(field);
      setTableSortOrder('asc');
    }
  };

  // Gestion des espaces et Plein Écran (Focus Mode)
  const [isFiltersCollapsed, setIsFiltersCollapsed] = useState(false);
  const [isTableFullscreen, setIsTableFullscreen] = useState(false);

  // Raccourci Échap pour quitter le plein écran
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isTableFullscreen) {
        setIsTableFullscreen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isTableFullscreen]);

  // Bloquer le scroll du document en mode plein écran
  useEffect(() => {
    if (!isTableFullscreen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, [isTableFullscreen]);

  // Modales & Vues Dédiées
  const [selectedStudent, setSelectedStudent] = useState<Eleve | null>(null);
  const [editingStudent, setEditingStudent] = useState<Eleve | null>(null);
  const [showRegisterModal, setShowRegisterModal] = useState(false);
  const [cardModalStudent, setCardModalStudent] = useState<Eleve | null>(null);
  const [docsModalStudent, setDocsModalStudent] = useState<Eleve | null>(null);
  const [showBulkIdCardModal, setShowBulkIdCardModal] = useState(false);
  const [deleteStudentId, setDeleteStudentId] = useState<string | null>(null);
  const [zoomStudent, setZoomStudent] = useState<Eleve | null>(null);
  const [showReinscriptionPage, setShowReinscriptionPage] = useState(false);

  const currentUser = LocalDatabaseService.getCurrentUser();
  const isTeacher = currentUser?.role === 'ENSEIGNANT' || currentUser?.role === 'TITULAIRE';
  const canEditStudent = !isTeacher && canEditPersonalInfo(currentUser?.role);

  const lastRegistrationRequest = useRef(0);

  // Ouvre le formulaire d'inscription lors d'une demande en provenance du dashboard
  useEffect(() => {
    if (registrationRequest && registrationRequest !== lastRegistrationRequest.current && canEditStudent) {
      lastRegistrationRequest.current = registrationRequest;
      setSelectedStudent(null);
      setEditingStudent(null);
      setShowRegisterModal(true);
    }
  }, [registrationRequest, canEditStudent]);

  const [assignedClasses, setAssignedClasses] = useState<string[] | null>(null);

  const { apply } = useSearchTarget('students');

  // Chargement des données SQLite
  const loadData = async () => {
    setLoading(true);
    try {
      const [elvList, clsList, userAssigned] = await Promise.all([
        LocalDatabaseService.getEleves({ schoolYearId: activeSchoolYear }),
        LocalDatabaseService.getClasses(),
        LocalDatabaseService.getCurrentUserAssignedClasses(),
      ]);
      setAssignedClasses(userAssigned);

      if (userAssigned !== null) {
        // Mode Enseignant / Titulaire : Filtrage strict par classes assignées
        const filteredCls = (clsList || []).filter(c =>
          userAssigned.some(ac =>
            ac.toLowerCase().trim() === c.nom.toLowerCase().trim() ||
            c.nom.toLowerCase().includes(ac.toLowerCase().trim()) ||
            ac.toLowerCase().includes(c.nom.toLowerCase().trim())
          )
        );
        const filteredElv = (elvList || []).filter(s => {
          const sc = (s.nomClasse || (s as any).classe || (s as any).salle || '').toLowerCase().trim();
          return userAssigned.some(ac => {
            const acLower = ac.toLowerCase().trim();
            return sc === acLower || sc.includes(acLower) || acLower.includes(sc);
          });
        });
        setStudents(filteredElv);
        setClasses(filteredCls);
      } else {
        setStudents(elvList || []);
        setClasses(clsList || []);
      }
    } catch (err) {
      console.error('[StudentsManager] Erreur chargement :', err);
      setStudents([]);
      setClasses([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [activeSchoolYear]);

  // Synchronisation inter-modules automatique (ex : après réinscription ou migration d'année)
  useEffect(() => {
    const onChanged = (e: Event) => {
      const entity = (e as CustomEvent)?.detail?.entity;
      if (!entity || entity === 'eleves' || entity === 'schoolYears') {
        loadData();
      }
    };
    window.addEventListener('ecolisa:data-changed', onChanged);
    return () => window.removeEventListener('ecolisa:data-changed', onChanged);
  }, [activeSchoolYear]);

  useEffect(() => {
    const target = apply();
    if (target?.name) {
      setSearch(target.name);
    }
  }, [apply]);

  // Sync initial class filter et réinitialisation de salle
  useEffect(() => {
    if (initialClassFilter) setSelectedClass(initialClassFilter);
  }, [initialClassFilter]);

  useEffect(() => {
    setSelectedSalle('ALL');
  }, [selectedClass]);

  // Options pour CustomSelect Classe
  const classOptions = useMemo(() => [
    { value: '', label: `Toutes les classes (${classes.length})` },
    ...formatClassSelectOptions(classes),
  ], [classes]);

  const cycleOptions = useMemo<SelectOption[]>(() => {
    if (!currentUser || currentUser.role === 'PROMOTEUR_ADMIN') {
      return [
        { value: 'ALL', label: 'Tous les Cycles' },
        { value: 'MATERNELLE', label: 'Cycle Maternelle' },
        { value: 'PRIMAIRE', label: 'Cycle Primaire' },
        { value: 'SECONDAIRE_CTEB', label: 'CTEB (7e & 8e)' },
        { value: 'HUMANITES', label: 'Humanités (Scolaires)' },
      ];
    }
    if (
      currentUser.role === 'PREFET_DIRECTEUR' ||
      currentUser.role === 'DIRECTEUR_ETUDES' ||
      currentUser.role === 'CENSEUR' ||
      currentUser.role === 'DIRECTEUR_DISCIPLINE'
    ) {
      return [
        { value: 'ALL', label: 'Tout le Secondaire' },
        { value: 'SECONDAIRE_CTEB', label: 'CTEB (7e & 8e)' },
        { value: 'HUMANITES', label: 'Humanités' },
      ];
    }
    if (currentUser.role === 'DIRECTEUR_ECOLE') {
      const emailLower = (currentUser.email || '').toLowerCase();
      const nomLower = (currentUser.nom || '').toLowerCase();
      const isMaternelle =
        currentUser.cycle === 'MATERNELLE' ||
        emailLower.includes('maternelle') ||
        nomLower.includes('maternelle');
      if (isMaternelle) {
        return [{ value: 'MATERNELLE', label: 'Cycle Maternelle' }];
      }
      return [{ value: 'PRIMAIRE', label: 'Cycle Primaire' }];
    }
    return [
      { value: 'ALL', label: 'Tous les Cycles' },
      { value: 'MATERNELLE', label: 'Cycle Maternelle' },
      { value: 'PRIMAIRE', label: 'Cycle Primaire' },
      { value: 'SECONDAIRE_CTEB', label: 'CTEB (7e & 8e)' },
      { value: 'HUMANITES', label: 'Humanités' },
    ];
  }, [currentUser]);

  const statutOptions: SelectOption[] = [
    { value: 'ALL', label: 'Tous les Statuts' },
    { value: 'ACTIF', label: 'Actifs uniquement' },
    { value: 'TRANSFERE', label: 'Transférés' },
    { value: 'FINALISTE', label: 'Finalistes (EXETAT)' },
    { value: 'EXCLU', label: 'Exclus' },
  ];

  const sexeOptions: SelectOption[] = [
    { value: 'ALL', label: 'Tous les Sexes' },
    { value: 'M', label: 'Masculin (Garçons)' },
    { value: 'F', label: 'Féminin (Filles)' },
  ];

  const optionOptions = useMemo<SelectOption[]>(() => {
    const values = new Set<string>(['ALL']);
    students.forEach(s => values.add(getStudentOption(s, classes)));
    const all = Array.from(values).filter(v => v !== 'ALL').sort();
    return [
      { value: 'ALL', label: 'Toutes les options' },
      ...all.map(value => ({ value, label: getOptionLabel(value) })),
    ];
  }, [students, classes]);

  const salleOptions = useMemo<SelectOption[]>(() => {
    const setS = new Set<string>();
    classes.forEach(c => {
      if (c.salle) setS.add(c.salle);
      (c.salles || []).forEach(s => { if (s) setS.add(s); });
    });
    students.forEach(st => {
      const s = (st as any).salle;
      if (s) setS.add(s);
    });
    return [
      { value: 'ALL', label: 'Toutes les salles' },
      ...Array.from(setS).map(s => ({ value: s, label: `Salle ${s}` })),
    ];
  }, [students, classes]);

  const sortOptions: SelectOption[] = [
    { value: 'NAME_ASC', label: 'Nom (A à Z)' },
    { value: 'NAME_DESC', label: 'Nom (Z à A)' },
    { value: 'DATE_DESC', label: 'Plus Récemment Inscrits' },
    { value: 'CLASS', label: 'Par Classe Scolaire' },
  ];

  // Élèves filtrés et triés
  const filteredStudents = useMemo(() => {
    const classById = new Map(classes.map(c => [c.id, c]));
    let result = students.filter(s => {
      const q = search.toLowerCase().trim();
      const cls = classById.get(s.classId);
      const cycle = cls?.cycleCode || s.nomClasse?.split(' ')[0] || '';
      const hay = [
        s.prenom, s.nom, s.postnom, s.registrationNumber, (s as any).matricule,
        s.nomClasse, cls?.salle, s.salle, s.optionCode, s.optionEPST,
        s.nomParent, s.telephoneParent, s.nomTuteur, s.telephoneTuteur,
        cycle
      ].filter(Boolean).join(' ').toLowerCase();
      const matchesQuery = !q || hay.includes(q);

      const matchesClass = !selectedClass || s.classId === selectedClass || s.nomClasse === classes.find(c => c.id === selectedClass)?.nom;
      const matchesSalle = selectedSalle === 'ALL' || (s as any).salle === selectedSalle || cls?.salle === selectedSalle;
      const matchesOption = selectedOption === 'ALL' || getStudentOption(s, classes) === selectedOption;
      const matchesStatut = selectedStatut === 'ALL' || s.statut === selectedStatut;
      const matchesSexe = selectedSexe === 'ALL' || s.sexe === selectedSexe;

      return matchesQuery && matchesClass && matchesSalle && matchesOption && matchesStatut && matchesSexe;
    });

    // Tri
    result = [...result].sort((a, b) => {
      let res = 0;
      switch (tableSortField) {
        case 'matricule':
          res = (a.registrationNumber || '').localeCompare(b.registrationNumber || '');
          break;
        case 'classe':
          res = (a.nomClasse || '').localeCompare(b.nomClasse || '');
          break;
        case 'option':
          res = (getStudentOption(a, classes) || '').localeCompare(getStudentOption(b, classes) || '');
          break;
        case 'sexe':
          res = (a.sexe || '').localeCompare(b.sexe || '');
          break;
        case 'statut':
          res = (a.statut || '').localeCompare(b.statut || '');
          break;
        case 'parent':
          res = (a.nomTuteur || a.telephoneParent || '').localeCompare(b.nomTuteur || b.telephoneParent || '');
          break;
        case 'name':
        default:
          res = `${a.nom} ${a.prenom}`.localeCompare(`${b.nom} ${b.prenom}`);
          break;
      }
      return tableSortOrder === 'asc' ? res : -res;
    });

    return result;
  }, [students, search, selectedClass, selectedOption, selectedStatut, selectedSexe, tableSortField, tableSortOrder, classes]);

  const { paginated: paginatedStudents, ...studentsPagination } = usePagination(filteredStudents, { defaultPageSize: 10 });

  // Handlers CRUD
  const handleDeleteStudent = async (id: string) => {
    try {
      await LocalDatabaseService.deleteEleve(id);
      await loadData();
    } catch (err) {
      console.error('Erreur suppression élève :', err);
      setStudents(prev => prev.filter(s => s.id !== id));
    } finally {
      setDeleteStudentId(null);
    }
  };

  const handleStudentContextMenu = (e: React.MouseEvent, s: Eleve) => {
    if (isTeacher) return;
    const fullName = `${s.prenom || ''} ${s.nom || ''} ${s.postnom || ''}`.replace(/\s+/g, ' ').trim();
    openContextMenu(
      e,
      [
        { id: 'view', label: 'Ouvrir le dossier complet', icon: Eye, accent: true, onClick: () => setSelectedStudent(s) },
        ...(canEditStudent ? [{ id: 'edit', label: "Modifier la fiche élève", icon: Edit3, onClick: () => setEditingStudent(s) }] : []),
        { id: 'card', label: "Carte d'identité & QR Code", icon: QrCode, onClick: () => setCardModalStudent(s) },
        { id: 'docs', label: 'Documents scolaires', icon: FileText, onClick: () => setDocsModalStudent(s) },
        { id: 'div-copy', divider: true },
        { id: 'copy-name', label: 'Copier le nom complet', icon: Copy, onClick: () => { navigator.clipboard?.writeText(fullName).catch(() => {}); } },
        ...(s.registrationNumber
          ? [{ id: 'copy-mat', label: `Copier le matricule (${s.registrationNumber})`, icon: Copy, onClick: () => { navigator.clipboard?.writeText(s.registrationNumber!).catch(() => {}); } }]
          : []),
        ...(canEditStudent
          ? [
              { id: 'div-del', divider: true },
              { id: 'delete', label: "Supprimer l'élève", icon: Trash2, danger: true, onClick: () => setDeleteStudentId(s.id) },
            ]
          : []),
      ],
      fullName
    );
  };

  // VUE DÉDIÉE : ASSISTANT D'INSCRIPTION / MODIFICATION ÉLÈVE
  if (showRegisterModal || editingStudent) {
    return (
      <StudentRegistrationModal
        initialStudent={editingStudent || undefined}
        onBack={() => {
          setShowRegisterModal(false);
          setEditingStudent(null);
        }}
        onRegister={async (newStudent) => {
          await loadData();
          // La modale reste ouverte : StudentRegistrationModal affiche le popup
          // de continuation / impression avant de fermer via onBack.
        }}
        onUpdate={async (updatedStudent) => {
          // Rafraîchit la liste ET redirige vers la fiche mise à jour
          await loadData();
          setEditingStudent(null);
          setSelectedStudent(updatedStudent);
        }}
      />
    );
  }

  // VUE DÉDIÉE : FICHE DÉTAILLÉE ÉLÈVE
  if (selectedStudent) {
    return (
      <StudentDetailPage
        student={selectedStudent}
        onBack={() => setSelectedStudent(null)}
        onEdit={canEditStudent ? (st) => {
          setSelectedStudent(null);
          setEditingStudent(st);
        } : undefined}
      />
    );
  }


  return (
    <div className="space-y-4 animate-fade-in select-none">
      {/* EN-TÊTE DE SECTION & ACTIONS HAUT DE PAGE */}
      <div
        className="p-3.5 sm:p-4 rounded-none border shadow-xs transition-all duration-300"
        style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="flex items-center gap-3 flex-wrap">
              <div className="w-8 h-8 rounded-none bg-indigo-600 text-white flex items-center justify-center shrink-0 shadow-2xs">
                <GraduationCap className="w-4.5 h-4.5 text-white" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="text-base sm:text-lg font-semibold tracking-tight" style={{ color: 'var(--text-primary)' }}>
                    Dossiers Élèves & Inscriptions
                  </h1>
                  {(currentUser?.role === 'ENSEIGNANT' || currentUser?.role === 'TITULAIRE') && (
                    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-none text-[11px] font-semibold bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20">
                      <ShieldCheck className="w-3.5 h-3.5 text-indigo-500" />
                      <span>Vue Enseignant · {classes.length} classe{classes.length > 1 ? 's' : ''} assignée{classes.length > 1 ? 's' : ''}</span>
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-normal">
                  Répertoire national certifié EPST RDC · Inscription, fiches médicales & cartes QR d'élèves
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={() => setIsFiltersCollapsed(prev => !prev)}
              className="h-8 px-3 rounded-none text-xs font-semibold flex items-center gap-1.5 transition-all duration-150 cursor-pointer border shadow-2xs hover:border-indigo-500/40 hover:bg-indigo-500/5 active:scale-[0.98] text-slate-700 dark:text-slate-200"
              style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}
              title={isFiltersCollapsed ? "Afficher les indicateurs et répartitions" : "Réduire les indicateurs pour maximiser la hauteur du tableau"}
            >
              {isFiltersCollapsed ? (
                <>
                  <SlidersHorizontal className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                  <span>Afficher Indicateurs</span>
                  <ChevronDown className="w-3 h-3 text-slate-400 shrink-0" />
                </>
              ) : (
                <>
                  <ChevronUp className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span>Réduire Indicateurs</span>
                </>
              )}
            </button>

            <button
              onClick={() => setShowBulkIdCardModal(true)}
              className="h-8 px-3 rounded-none text-xs font-semibold flex items-center gap-2 transition-all duration-150 cursor-pointer border shadow-2xs hover:border-indigo-500/40 hover:bg-indigo-500/5 active:scale-[0.98]"
              style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
              title="Générer et imprimer les cartes d'élèves avec QR Code par classe"
            >
              <span className="w-5 h-5 flex items-center justify-center bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 shrink-0">
                <QrCode className="w-3.5 h-3.5" />
              </span>
              <span>Cartes QR par Classe</span>
            </button>

            {canEditStudent && (
              <>
                <button
                  onClick={() => {
                    setEditingStudent(null);
                    setShowRegisterModal(true);
                  }}
                  className="h-8 px-3.5 rounded-none bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-xs hover:shadow-md flex items-center gap-2 transition-all duration-150 active:scale-[0.98] cursor-pointer border border-indigo-700"
                  title="Créer un nouveau dossier élève complet"
                >
                  <UserPlus className="w-3.5 h-3.5 text-white shrink-0" />
                  <span>Nouveau Dossier</span>
                </button>

                <button
                  onClick={() => setShowReinscriptionPage(true)}
                  className="h-8 px-3 rounded-none border border-emerald-500/35 bg-emerald-500/10 hover:bg-emerald-500/20 hover:border-emerald-500/50 text-emerald-700 dark:text-emerald-300 text-xs font-semibold shadow-2xs flex items-center gap-2 transition-all duration-150 active:scale-[0.98] cursor-pointer"
                  title="Réinscrire ou promouvoir un élève pour la nouvelle année scolaire"
                >
                  <UserCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span>Réinscription</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* INDICATEURS EN MODE RÉDUIT (LIGNE COMPACTE DENSE) */}
        {isFiltersCollapsed ? (
          <div className="mt-3 pt-2.5 border-t flex items-center justify-between gap-2 flex-wrap text-xs font-mono" style={{ borderColor: 'var(--border)' }}>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2 py-0.5 rounded-none bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border border-indigo-500/20 font-bold">
                Total Inscrits: {students.length}
              </span>
              <span className="px-2 py-0.5 rounded-none bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20 font-bold">
                Actifs: {students.filter(s => s.statut === 'ACTIF' || !s.statut).length}
              </span>
              <span className="px-2 py-0.5 rounded-none bg-pink-500/10 text-pink-700 dark:text-pink-300 border border-pink-500/20 font-bold">
                Filles: {students.filter(s => s.sexe === 'F').length} · Garçons: {students.filter(s => s.sexe === 'M' || !s.sexe).length}
              </span>
              <span className="px-2 py-0.5 rounded-none bg-purple-500/10 text-purple-700 dark:text-purple-300 border border-purple-500/20 font-bold">
                Finalistes: {students.filter(s => s.statut === 'FINALISTE').length}
              </span>
            </div>
            <div className="text-[11px] text-slate-400 font-sans">
              Espace optimisé pour la saisie et consultation du tableau
            </div>
          </div>
        ) : (
          /* INDICATEURS EN MODE DÉPLIÉ */
          <>
            {/* CARTE STATISTIQUES KPI */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 mt-3 border-t" style={{ borderColor: 'var(--border)' }}>
              <div className="p-3 rounded-none border shadow-2xs space-y-1" style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)' }}>
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Total Inscrits</span>
                <div className="flex items-center justify-between">
                  <span className="text-xl font-semibold text-indigo-600 dark:text-indigo-400">{students.length}</span>
                  <GraduationCap className="w-4 h-4 text-indigo-500/60" />
                </div>
                <p className="text-[10.5px] text-slate-500 dark:text-slate-400 font-medium">Élèves enregistrés</p>
              </div>

              <div className="p-3 rounded-none border shadow-2xs space-y-1" style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)' }}>
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Élèves Actifs</span>
                <div className="flex items-center justify-between">
                  <span className="text-xl font-semibold text-emerald-600 dark:text-emerald-400">{students.filter(s => s.statut === 'ACTIF' || !s.statut).length}</span>
                  <Check className="w-4 h-4 text-emerald-500/60" />
                </div>
                <p className="text-[10.5px] text-slate-500 dark:text-slate-400 font-medium">Fréquentation régulière</p>
              </div>

              <div className="p-3 rounded-none border shadow-2xs space-y-1" style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)' }}>
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Filles & Garçons</span>
                <div className="flex items-center justify-between">
                  <span className="text-xl font-semibold text-pink-600 dark:text-pink-400">{students.filter(s => s.sexe === 'F').length} F</span>
                  <Users className="w-4 h-4 text-pink-500/60" />
                </div>
                <p className="text-[10.5px] text-slate-500 dark:text-slate-400 font-medium">{students.filter(s => s.sexe === 'M' || !s.sexe).length} Garçons</p>
              </div>

              <div className="p-3 rounded-none border shadow-2xs space-y-1" style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)' }}>
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Finalistes EXETAT</span>
                <div className="flex items-center justify-between">
                  <span className="text-xl font-semibold text-purple-600 dark:text-purple-400">{students.filter(s => s.statut === 'FINALISTE').length}</span>
                  <Star className="w-4 h-4 text-purple-500/60" />
                </div>
                <p className="text-[10.5px] text-slate-500 dark:text-slate-400 font-medium">Session d'Examens 2026</p>
              </div>
            </div>

            {/* RÉPARTITION PAR CYCLES SCOLAIRES */}
            <div className="mt-3 pt-2.5 border-t flex items-center gap-2 flex-wrap text-xs" style={{ borderColor: 'var(--border)' }}>
              <span className="font-bold text-slate-400 text-[11px] uppercase tracking-wider">Répartition par Cycle :</span>
              <span className="px-2 py-0.5 rounded-none bg-indigo-500/10 text-indigo-600 dark:text-indigo-300 font-bold border border-indigo-500/20 text-[11px]">
                Maternelle : {students.filter(s => { const c = classes.find(cl => cl.id === s.classId || cl.nom === s.nomClasse); return c?.cycleId === 'MATERNELLE' || s.nomClasse?.toLowerCase().includes('mat'); }).length}
              </span>
              <span className="px-2 py-0.5 rounded-none bg-emerald-500/10 text-emerald-600 dark:text-emerald-300 font-bold border border-emerald-500/20 text-[11px]">
                Primaire : {students.filter(s => { const c = classes.find(cl => cl.id === s.classId || cl.nom === s.nomClasse); return c?.cycleId === 'PRIMAIRE' || s.nomClasse?.toLowerCase().includes('prim'); }).length}
              </span>
              <span className="px-2 py-0.5 rounded-none bg-amber-500/10 text-amber-600 dark:text-amber-300 font-bold border border-amber-500/20 text-[11px]">
                CTEB 7è-8è : {students.filter(s => { const c = classes.find(cl => cl.id === s.classId || cl.nom === s.nomClasse); return c?.cycleId === 'SECONDAIRE_CTEB' || s.nomClasse?.toLowerCase().includes('eb') || s.nomClasse?.toLowerCase().includes('7') || s.nomClasse?.toLowerCase().includes('8'); }).length}
              </span>
              <span className="px-2 py-0.5 rounded-none bg-purple-500/10 text-purple-600 dark:text-purple-300 font-bold border border-purple-500/20 text-[11px]">
                Humanités : {students.filter(s => { const c = classes.find(cl => cl.id === s.classId || cl.nom === s.nomClasse); return c?.cycleId === 'HUMANITES' || s.nomClasse?.toLowerCase().includes('hum'); }).length}
              </span>
            </div>

            {/* RÉPARTITION PAR OPTIONS */}
            {(students.length > 0 && students.some(s => getStudentOption(s, classes) !== 'TRONC_COMMUN')) && (
              <div className="mt-2.5 pt-2 border-t flex items-center gap-2 flex-wrap text-xs" style={{ borderColor: 'var(--border)' }}>
                <span className="font-bold text-slate-400 text-[11px] uppercase tracking-wider">Répartition par Option :</span>
                {Array.from(new Set(students.map(s => getStudentOption(s, classes)))).sort().map(opt => (
                  <span key={opt} className="px-2 py-0.5 rounded-none bg-amber-500/10 text-amber-700 dark:text-amber-300 font-bold border border-amber-500/20 text-[11px]">
                    {getOptionLabel(opt)} : {students.filter(s => getStudentOption(s, classes) === opt).length}
                  </span>
                ))}
              </div>
            )}
          </>
        )}
      </div>

      {/* CADRE UNIQUE GLOBAL : RECHERCHE + FILTRES + TABLEAU ÉLÈVES + PAGINATION */}
      <div
        className="rounded-none border shadow-xs transition-colors overflow-hidden flex flex-col"
        style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}
      >
        {/* EN-TÊTE DU CADRE : DEUX LIGNES (RECHERCHE + FILTRES MULTI-CRITÈRES) */}
        <div className="p-4 sm:p-5 border-b space-y-3.5" style={{ borderColor: 'var(--border)', background: 'var(--bg-surface)' }}>
          {/* LIGNE 1 : RECHERCHE, TRI & TOGGLE DE VUE */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            {/* Champ de Recherche */}
            <div className="relative flex-1">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
              <input
                type="text"
                placeholder="Rechercher par nom, prénom, matricule EPST, téléphone parent..."
                value={search}
                onChange={e => { setSearch(e.target.value); studentsPagination.setPage(1); }}
                className="w-full pl-10 pr-4 py-2 text-xs rounded-none border font-semibold focus:outline-none focus:ring-1 focus:ring-indigo-500 transition-all shadow-xs"
                style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
              />
            </div>

            {/* Tri & Bascule Vue (Tableau Liste par Défaut / Grille) */}
            <div className="flex items-center gap-2.5 shrink-0 flex-wrap sm:flex-nowrap">
              <div className="w-44">
                <CustomSelect
                  options={sortOptions}
                  value={sortBy}
                  onChange={val => setSortBy(val as any)}
                  placeholder="Trier par..."
                />
              </div>

              <div className="flex items-center gap-1 p-1 rounded-none border shadow-xs" style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)' }}>
                <button
                  onClick={() => setViewMode('grid')}
                  className={`p-1.5 rounded-none transition-all cursor-pointer ${
                    viewMode === 'grid' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                  }`}
                  title="Vue en Grille de Cartes"
                >
                  <Grid className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setViewMode('table')}
                  className={`p-1.5 rounded-none transition-all cursor-pointer ${
                    viewMode === 'table' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                  }`}
                  title="Vue en Tableau Liste (Par Défaut)"
                >
                  <List className="w-4 h-4" />
                </button>
              </div>

              <button
                onClick={() => setIsTableFullscreen(true)}
                className="h-8 px-2.5 rounded-none bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer shadow-2xs"
                title="Afficher la liste en plein écran (Sous-fenêtre séparée)"
              >
                <Maximize2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Plein Écran Table</span>
              </button>
            </div>
          </div>

          {/* LIGNE 2 : LES FILTRES DROPDOWNS */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <CustomSelect
              options={classOptions}
              value={selectedClass}
              onChange={val => { setSelectedClass(val); studentsPagination.setPage(1); }}
              placeholder="Filtrer par Classe"
            />

            <CustomSelect
              options={optionOptions}
              value={selectedOption}
              onChange={val => { setSelectedOption(val); studentsPagination.setPage(1); }}
              placeholder="Filtrer par Option"
            />

            <CustomSelect
              options={statutOptions}
              value={selectedStatut}
              onChange={val => { setSelectedStatut(val); studentsPagination.setPage(1); }}
              placeholder="Filtrer par Statut"
            />

            <CustomSelect
              options={sexeOptions}
              value={selectedSexe}
              onChange={val => { setSelectedSexe(val); studentsPagination.setPage(1); }}
              placeholder="Filtrer par Sexe"
            />
          </div>
        </div>

        {/* CORPS DU CADRE : TABLEAU / GRILLE D'ÉLÈVES */}
        <div className="flex-1">
          {loading ? (
            <div className="p-12 text-center">
              <div className="w-8 h-8 border-3 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
              <p className="text-xs text-slate-500 dark:text-slate-400 font-bold">Chargement des dossiers élèves en cours...</p>
            </div>
          ) : filteredStudents.length === 0 ? (
            <div className="p-12 text-center space-y-3">
              <GraduationCap className="w-12 h-12 text-slate-400 mx-auto" />
              <h3 className="text-base font-bold" style={{ color: 'var(--text-primary)' }}>Aucun élève ne correspond à votre recherche</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                Vérifiez l'orthographe du nom ou modifiez les filtres de classe, option et statut sélectionnés.
              </p>
              {canEditStudent && (
                <button
                  onClick={() => {
                    setEditingStudent(null);
                    setShowRegisterModal(true);
                  }}
                  className="px-4 py-2 rounded-none bg-indigo-600 text-white font-bold text-xs inline-flex items-center gap-1.5 shadow-md shadow-indigo-500/25 cursor-pointer"
                >
                  <Plus className="w-4 h-4" /> Inscrire un Élève
                </button>
              )}
            </div>
          ) : viewMode === 'grid' ? (
            /* VUE GRILLE D'ÉLÈVES DANS LE CADRE */
            <div className="p-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {paginatedStudents.map(s => (
                <div
                  key={s.id}
                  onContextMenu={e => handleStudentContextMenu(e, s)}
                  className="p-5 rounded-none border shadow-xs hover:shadow-md transition-all duration-200 flex flex-col justify-between group"
                  style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)' }}
                >
                  <div className="space-y-3.5">
                    {/* Header Carte Élève */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        {s.photoUrl ? (
                          <img
                            src={s.photoUrl}
                            alt={s.prenom}
                            onClick={() => setZoomStudent(s)}
                            className="w-12 h-12 rounded-none object-cover shadow-xs shrink-0 cursor-pointer hover:scale-110 hover:border-2 hover:border-indigo-500 transition-all"
                            title="Cliquer pour voir la photo en grand"
                          />
                        ) : (
                          <div
                            onClick={() => setZoomStudent(s)}
                            className="w-12 h-12 rounded-none flex items-center justify-center text-white text-base font-semibold shrink-0 shadow-xs cursor-pointer hover:scale-110 transition-all"
                            style={{ background: 'linear-gradient(135deg, #4f46e5, #6366f1)' }}
                            title="Cliquer pour voir la photo"
                          >
                            {s.prenom[0]}{s.nom[0]}
                          </div>
                        )}
                        <div className="space-y-0.5 min-w-0">
                          <h3 className="font-extrabold text-sm truncate group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors" style={{ color: 'var(--text-primary)' }}>
                            {s.prenom} {s.nom}
                          </h3>
                          <p className="text-xs font-bold text-slate-500 dark:text-slate-400 truncate">{s.postnom || '—'}</p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="px-2 py-0.5 rounded text-[10px] font-semibold uppercase bg-emerald-500/15 text-emerald-600">
                          {s.statut}
                        </span>
                        <StudentActionMenu
                          student={s}
                          onViewDetail={setSelectedStudent}
                          onViewQrCard={setCardModalStudent}
                          onViewDocs={setDocsModalStudent}
                          onEdit={setEditingStudent}
                          onDelete={setDeleteStudentId}
                          onZoomPhoto={setZoomStudent}
                          canEdit={canEditStudent}
                        />
                      </div>
                    </div>

                    {/* Badges Matricule & Classe */}
                    <div className="flex items-center gap-2 flex-wrap text-xs">
                      <span className="font-mono text-[11px] font-bold px-2.5 py-0.5 rounded-none bg-indigo-500/15 text-indigo-700 dark:text-indigo-300">
                        {s.registrationNumber}
                      </span>
                      <span className="font-bold px-2.5 py-0.5 rounded-none border" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}>
                        {s.nomClasse}
                      </span>
                      <span className="font-bold px-2 py-0.5 rounded-none bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[10.5px]">
                        {getOptionLabel(getStudentOption(s, classes))}
                      </span>
                      <span className={`px-2 py-0.5 rounded text-[10.5px] font-bold ${s.sexe === 'M' ? 'bg-indigo-500/10 text-indigo-500' : 'bg-pink-500/10 text-pink-500'}`}>
                        {s.sexe === 'M' ? 'Garçon' : 'Fille'}
                      </span>
                    </div>

                    {/* Parent Contact */}
                    {!isTeacher && (
                      <div className="p-3 rounded-none border space-y-1 text-xs" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}>
                        <p className="font-bold truncate" style={{ color: 'var(--text-primary)' }}>{s.nomParent || s.nomPere || 'Non renseigné'}</p>
                        <div className="flex items-center gap-2 font-mono text-[11px] font-bold text-indigo-600 dark:text-indigo-400">
                          <Phone className="w-3.5 h-3.5" />
                          <span>{s.telephoneParent || s.telephonePere || 'Non renseigné'}</span>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Actions Footer */}
                  <div className="pt-4 mt-4 border-t flex items-center justify-between gap-2" style={{ borderColor: 'var(--border)' }}>
                    {!isTeacher ? (
                      <button
                        onClick={() => setSelectedStudent(s)}
                        className="w-full py-2 rounded-none bg-indigo-600 hover:bg-indigo-700 active:scale-[0.97] text-white font-bold text-xs shadow-xs flex items-center justify-center gap-1.5 transition-all duration-200 cursor-pointer"
                      >
                        <Eye className="w-4 h-4" />
                        <span>Ouvrir la Fiche Élève</span>
                      </button>
                    ) : (
                      <div className="w-full py-1.5 text-center text-[11px] font-bold text-indigo-600 dark:text-indigo-400 bg-indigo-500/10 border border-indigo-500/20">
                        Élève affecté à votre cours
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            /* VUE TABLEAU MODERNE FLUIDE (Material Design 3) */
            <div className="modern-table-container border-t" style={{ borderColor: 'var(--border)' }}>
              <table className="modern-table w-full">
                <thead>
                  <tr className="table-sticky-header">
                    <SortableTh label="Élève & Identité" field="name" currentSortField={tableSortField} currentSortOrder={tableSortOrder} onSort={handleTableSort} className="w-1/4" />
                    <SortableTh label="Matricule EPST" field="matricule" currentSortField={tableSortField} currentSortOrder={tableSortOrder} onSort={handleTableSort} />
                    <SortableTh label="Classe & Promotion" field="classe" currentSortField={tableSortField} currentSortOrder={tableSortOrder} onSort={handleTableSort} />
                    <SortableTh label="Option / Section" field="option" currentSortField={tableSortField} currentSortOrder={tableSortOrder} onSort={handleTableSort} />
                    <SortableTh label="Sexe" field="sexe" currentSortField={tableSortField} currentSortOrder={tableSortOrder} onSort={handleTableSort} />
                    <SortableTh label="Statut Scolaire" field="statut" currentSortField={tableSortField} currentSortOrder={tableSortOrder} onSort={handleTableSort} />
                    {!isTeacher && (
                      <SortableTh label="Parent / Tuteur" field="parent" currentSortField={tableSortField} currentSortOrder={tableSortOrder} onSort={handleTableSort} />
                    )}
                    <th className="text-right">{isTeacher ? 'Statut' : 'Actions'}</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedStudents.map(s => (
                    <tr
                      key={s.id}
                      onContextMenu={e => handleStudentContextMenu(e, s)}
                      className="group hover:bg-slate-500/5 transition-colors"
                    >
                      <td className="py-1.5 px-2.5">
                        <div className="flex items-center gap-2">
                          {s.photoUrl ? (
                            <img
                              src={s.photoUrl}
                              alt={s.prenom}
                              onClick={() => !isTeacher && setZoomStudent(s)}
                              className={`w-7 h-7 rounded-none object-cover shrink-0 border border-slate-500/20 transition-all ${!isTeacher ? 'cursor-pointer hover:scale-105 hover:border-indigo-500' : ''}`}
                              title={!isTeacher ? "Cliquer pour voir la photo" : undefined}
                            />
                          ) : (
                            <div
                              onClick={() => !isTeacher && setZoomStudent(s)}
                              className={`w-7 h-7 rounded-none flex items-center justify-center text-white text-[10px] font-semibold shrink-0 shadow-2xs transition-all bg-indigo-600 ${!isTeacher ? 'cursor-pointer hover:scale-105' : ''}`}
                              title={!isTeacher ? "Cliquer pour voir la photo" : undefined}
                            >
                              {s.prenom[0]}{s.nom[0]}
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="font-semibold text-xs group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors truncate" style={{ color: 'var(--text-primary)' }}>
                              {s.prenom} {s.nom}
                            </p>
                            <p className="text-[10px] text-slate-400 truncate">{s.postnom || '—'}</p>
                          </div>
                        </div>
                      </td>

                      <td className="py-1.5 px-2.5">
                        <span className="font-mono text-[10.5px] font-medium px-1.5 py-0.5 rounded-none bg-indigo-500/10 text-indigo-600 dark:text-indigo-300 border border-indigo-500/20 inline-block">
                          {s.registrationNumber}
                        </span>
                      </td>
                      <td className="py-1.5 px-2.5 font-medium text-xs" style={{ color: 'var(--text-primary)' }}>{s.nomClasse}</td>
                      <td className="py-1.5 px-2.5">
                        <span className="chip-tonal chip-tonal-amber text-[10.5px] rounded-none py-0.5 px-1.5">
                          {getOptionLabel(getStudentOption(s, classes))}
                        </span>
                      </td>
                      <td className="py-1.5 px-2.5">
                        <span className={`chip-tonal rounded-none text-[10.5px] py-0.5 px-1.5 ${s.sexe === 'M' ? 'chip-tonal-indigo' : 'chip-tonal-rose'}`}>
                          {s.sexe === 'M' ? 'Masculin' : 'Féminin'}
                        </span>
                      </td>
                      <td className="py-1.5 px-2.5">
                        <span className="chip-tonal chip-tonal-emerald rounded-none text-[10.5px] py-0.5 px-1.5">
                          {s.statut}
                        </span>
                      </td>
                      {!isTeacher && (
                        <td className="py-1.5 px-2.5 text-slate-600 dark:text-slate-300 text-xs">
                          <div className="min-w-0">
                            <p className="font-medium text-xs truncate max-w-[150px]">{s.nomParent || s.nomPere || '—'}</p>
                            <p className="text-[10px] font-mono text-slate-400 truncate">{s.telephoneParent || s.telephonePere || '—'}</p>
                          </div>
                        </td>
                      )}
                      <td className="py-1.5 px-2.5 text-right">
                        {!isTeacher ? (
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              onClick={() => setSelectedStudent(s)}
                              className="h-6.5 px-2.5 rounded-none bg-indigo-600 hover:bg-indigo-700 text-white font-medium text-xs cursor-pointer transition-colors shadow-2xs"
                            >
                              Fiche
                            </button>
                            <StudentActionMenu
                              student={s}
                              onViewDetail={setSelectedStudent}
                              onViewQrCard={setCardModalStudent}
                              onViewDocs={setDocsModalStudent}
                              onEdit={setEditingStudent}
                              onDelete={setDeleteStudentId}
                              canEdit={canEditStudent}
                              onZoomPhoto={setZoomStudent}
                            />
                          </div>
                        ) : (
                          <span className="px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-indigo-600 dark:text-indigo-400 bg-indigo-500/10 border border-indigo-500/20">
                            Assigné
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* PIED DU CADRE : CONTRÔLES DE PAGINATION INTÉGRÉS DANS LE MÊME CADRE */}
        {filteredStudents.length > 0 && (
          <Pagination
            currentPage={studentsPagination.page}
            totalPages={studentsPagination.totalPages}
            total={studentsPagination.total}
            pageSize={studentsPagination.pageSize}
            start={studentsPagination.start}
            end={studentsPagination.end}
            onPageChange={studentsPagination.setPage}
            onPageSizeChange={studentsPagination.setPageSize}
          />
        )}
      </div>

      {/* MODALE INDIVIDUELLE CARTE QR */}
      {cardModalStudent && (
        <StudentIdCardModal
          isOpen={!!cardModalStudent}
          onClose={() => setCardModalStudent(null)}
          student={cardModalStudent}
        />
      )}

      {/* MODALE INDIVIDUELLE DOSSIERS & SCANS */}
      {docsModalStudent && (
        <StudentDocumentsModal
          isOpen={!!docsModalStudent}
          onClose={() => {
            setDocsModalStudent(null);
            loadData();
          }}
          student={docsModalStudent}
          mode="student"
        />
      )}

      {/* MODALE BATCH CARTES QR CLASSES */}
      <BulkIdCardModal
        isOpen={showBulkIdCardModal}
        onClose={() => setShowBulkIdCardModal(false)}
        students={students}
      />

      {/* CONFIRMATION DE SUPPRESSION D'ÉLÈVE */}
      {deleteStudentId && createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-[2px] animate-fade-in select-none" onClick={() => setDeleteStudentId(null)}>
          <div
            className="w-full max-w-md rounded-none shadow-2xl border-0 p-6 space-y-4 text-center"
            style={{ background: 'var(--bg-surface)', color: 'var(--text-primary)' }}
            onClick={e => e.stopPropagation()}
          >
            <div className="w-12 h-12 rounded-none bg-rose-500/20 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto border-0 shadow-xs">
              <AlertTriangle className="w-6 h-6" />
            </div>

            <div className="space-y-1">
              <h3 className="text-base font-semibold tracking-tight" style={{ color: 'var(--text-primary)' }}>
                Confirmer la Suppression ?
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                Cette action supprimera définitivement le dossier scolaire, la carte QR et l'historique de l'élève.
              </p>
            </div>

            <div className="flex items-center gap-3 pt-2">
              <button
                onClick={() => setDeleteStudentId(null)}
                className="flex-1 py-2.5 rounded-none font-bold text-xs border-0 shadow-xs hover:bg-slate-500/10 cursor-pointer active:scale-[0.97]"
                style={{ background: 'var(--bg-sunken)', color: 'var(--text-primary)' }}
              >
                Annuler
              </button>
              <button
                onClick={() => handleDeleteStudent(deleteStudentId)}
                className="flex-1 py-2.5 rounded-none font-bold text-xs bg-rose-600 hover:bg-rose-700 text-white shadow-md shadow-rose-500/25 cursor-pointer active:scale-[0.97]"
              >
                Supprimer Définitivement
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* MODALE LIGHTBOX GRAND FORMAT PHOTO ÉLÈVE */}
      <PhotoLightboxModal
        isOpen={!!zoomStudent}
        onClose={() => setZoomStudent(null)}
        photoUrl={zoomStudent?.photoUrl}
        title={zoomStudent ? `${zoomStudent.prenom} ${zoomStudent.nom} ${zoomStudent.postnom || ''}` : ''}
        subtitle={zoomStudent ? `Matricule : ${zoomStudent.registrationNumber} · Classe : ${zoomStudent.nomClasse}` : ''}
        badge={zoomStudent?.statut}
      />

      {/* FENÊTRE DE RÉINSCRIPTION INTELLIGENTE */}
      {showReinscriptionPage && canEditStudent && (
        <SmartReinscriptionModal
          isOpen={showReinscriptionPage}
          onClose={() => setShowReinscriptionPage(false)}
          onCompleted={async () => {
            setShowReinscriptionPage(false);
            await loadData();
          }}
        />
      )}
      {/* SOUS-FENÊTRE PLEIN ÉCRAN TABLE ÉLÈVES */}
      {isTableFullscreen && createPortal(
        <div
          className="fixed inset-0 z-[99999] flex flex-col font-sans animate-fade-in"
          style={{ background: 'var(--bg-surface)', color: 'var(--text-primary)' }}
        >
          {/* Header de la sous-fenêtre */}
          <div
            className="h-13 px-4 border-b flex items-center justify-between gap-3 shrink-0 shadow-xs"
            style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
          >
            <div className="flex items-center gap-3 shrink-0">
              <div className="w-8 h-8 rounded-none bg-indigo-600 text-white flex items-center justify-center font-semibold shrink-0">
                <GraduationCap className="w-4 h-4" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-xs sm:text-sm font-semibold uppercase tracking-wider" style={{ color: 'var(--text-primary)' }}>
                    Répertoire des Élèves · Plein Écran
                  </h2>
                  <span className="text-[11px] px-2 py-0.5 rounded-none font-bold bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 border border-indigo-500/30">
                    {filteredStudents.length} élèves affichés / {students.length} inscrits
                  </span>
                </div>
                <p className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                  Vue haute densité optimisée pour la consultation et le tri des dossiers
                </p>
              </div>
            </div>

            {/* Quick search (fluide plein conteneur) & filters */}
            <div className="flex items-center gap-2 flex-1 justify-end max-w-4xl">
              <div className="relative flex-1 min-w-[180px]">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Recherche nom, prénom, matricule..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full pl-8 pr-7 py-1 rounded-none border text-xs focus:outline-none focus:border-indigo-500 font-medium transition-colors"
                  style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
                />
                {search && (
                  <button
                    onClick={() => setSearch('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>

              <div className="w-36 hidden sm:block shrink-0">
                <CustomSelect
                  options={classOptions}
                  value={selectedClass}
                  onChange={val => setSelectedClass(val)}
                  placeholder="Classe"
                />
              </div>

              <div className="w-36 hidden md:block shrink-0">
                <CustomSelect
                  options={salleOptions}
                  value={selectedSalle}
                  onChange={val => setSelectedSalle(val)}
                  placeholder="Salle"
                />
              </div>

              <div className="w-36 hidden lg:block shrink-0">
                <CustomSelect
                  options={optionOptions}
                  value={selectedOption}
                  onChange={val => setSelectedOption(val)}
                  placeholder="Option"
                />
              </div>

              <button
                onClick={() => setIsTableFullscreen(false)}
                className="px-3 py-1.5 rounded-none border font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 hover:bg-rose-500/10 hover:text-rose-600 hover:border-rose-500/30"
                style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
                title="Fermer la sous-fenêtre plein écran (Échap)"
              >
                <Minimize2 className="w-3.5 h-3.5" />
                <span>Quitter Plein Écran (Échap)</span>
              </button>
            </div>
          </div>

          {/* Fullscreen Table Viewport */}
          <div className="flex-1 overflow-auto p-2 modern-table-container" style={{ background: 'var(--bg-surface)' }}>
            <table className="modern-table w-full">
              <thead>
                <tr className="table-sticky-header">
                  <SortableTh label="Élève & Identité" field="name" currentSortField={tableSortField} currentSortOrder={tableSortOrder} onSort={handleTableSort} className="w-1/4" />
                  <SortableTh label="Matricule EPST" field="matricule" currentSortField={tableSortField} currentSortOrder={tableSortOrder} onSort={handleTableSort} />
                  <SortableTh label="Classe & Promotion" field="classe" currentSortField={tableSortField} currentSortOrder={tableSortOrder} onSort={handleTableSort} />
                  <SortableTh label="Option / Section" field="option" currentSortField={tableSortField} currentSortOrder={tableSortOrder} onSort={handleTableSort} />
                  <SortableTh label="Sexe" field="sexe" currentSortField={tableSortField} currentSortOrder={tableSortOrder} onSort={handleTableSort} />
                  <SortableTh label="Statut Scolaire" field="statut" currentSortField={tableSortField} currentSortOrder={tableSortOrder} onSort={handleTableSort} />
                  {!isTeacher && (
                    <SortableTh label="Parent / Tuteur" field="parent" currentSortField={tableSortField} currentSortOrder={tableSortOrder} onSort={handleTableSort} />
                  )}
                  <th className="text-right">{isTeacher ? 'Statut' : 'Actions'}</th>
                </tr>
              </thead>
              <tbody>
                {filteredStudents.map(s => (
                  <tr key={s.id} className="group hover:bg-slate-500/5 transition-colors">
                    <td className="py-1.5 px-2.5">
                      <div className="flex items-center gap-2">
                        {s.photoUrl ? (
                          <img
                            src={s.photoUrl}
                            alt={s.prenom}
                            onClick={() => !isTeacher && setZoomStudent(s)}
                            className={`w-7 h-7 rounded-none object-cover shrink-0 border border-slate-500/20 transition-all ${!isTeacher ? 'cursor-pointer hover:scale-105 hover:border-indigo-500' : ''}`}
                            title={!isTeacher ? "Cliquer pour voir la photo" : undefined}
                          />
                        ) : (
                          <div
                            onClick={() => !isTeacher && setZoomStudent(s)}
                            className={`w-7 h-7 rounded-none flex items-center justify-center text-white text-[10px] font-semibold shrink-0 shadow-2xs transition-all bg-indigo-600 ${!isTeacher ? 'cursor-pointer hover:scale-105' : ''}`}
                            title={!isTeacher ? "Cliquer pour voir la photo" : undefined}
                          >
                            {s.prenom[0]}{s.nom[0]}
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="font-semibold text-xs group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors truncate" style={{ color: 'var(--text-primary)' }}>
                            {s.prenom} {s.nom}
                          </p>
                          <p className="text-[10px] text-slate-400 truncate">{s.postnom || '—'}</p>
                        </div>
                      </div>
                    </td>

                    <td className="py-1.5 px-2.5">
                      <span className="font-mono text-[10.5px] font-medium px-1.5 py-0.5 rounded-none bg-indigo-500/10 text-indigo-600 dark:text-indigo-300 border border-indigo-500/20 inline-block">
                        {s.registrationNumber}
                      </span>
                    </td>
                    <td className="py-1.5 px-2.5 font-medium text-xs" style={{ color: 'var(--text-primary)' }}>{s.nomClasse}</td>
                    <td className="py-1.5 px-2.5">
                      <span className="chip-tonal chip-tonal-amber text-[10.5px] rounded-none py-0.5 px-1.5">
                        {getOptionLabel(getStudentOption(s, classes))}
                      </span>
                    </td>
                    <td className="py-1.5 px-2.5">
                      <span className={`chip-tonal rounded-none text-[10.5px] py-0.5 px-1.5 ${s.sexe === 'M' ? 'chip-tonal-indigo' : 'chip-tonal-rose'}`}>
                        {s.sexe === 'M' ? 'Masculin' : 'Féminin'}
                      </span>
                    </td>
                    <td className="py-1.5 px-2.5">
                      <span className="chip-tonal chip-tonal-emerald rounded-none text-[10.5px] py-0.5 px-1.5">
                        {s.statut}
                      </span>
                    </td>
                    {!isTeacher && (
                      <td className="py-1.5 px-2.5 text-slate-600 dark:text-slate-300 text-xs">
                        <div className="min-w-0">
                          <p className="font-medium text-xs truncate max-w-[150px]">{s.nomParent || s.nomPere || '—'}</p>
                          <p className="text-[10px] font-mono text-slate-400 truncate">{s.telephoneParent || s.telephonePere || '—'}</p>
                        </div>
                      </td>
                    )}
                    <td className="py-1.5 px-2.5 text-right">
                      {!isTeacher ? (
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => {
                              setSelectedStudent(s);
                              setIsTableFullscreen(false);
                            }}
                            className="h-6.5 px-2.5 rounded-none bg-indigo-600 hover:bg-indigo-700 text-white font-medium text-xs cursor-pointer transition-colors shadow-2xs"
                          >
                            Fiche
                          </button>
                          <StudentActionMenu
                            student={s}
                            onViewDetail={(st) => {
                              setSelectedStudent(st);
                              setIsTableFullscreen(false);
                            }}
                            onViewQrCard={setCardModalStudent}
                            onViewDocs={setDocsModalStudent}
                            onEdit={(st) => {
                              setEditingStudent(st);
                              setIsTableFullscreen(false);
                            }}
                            onDelete={setDeleteStudentId}
                            canEdit={canEditStudent}
                            onZoomPhoto={setZoomStudent}
                          />
                        </div>
                      ) : (
                        <span className="px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-indigo-600 dark:text-indigo-400 bg-indigo-500/10 border border-indigo-500/20">
                          Assigné
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Footer */}
          <div
            className="h-9 px-4 border-t flex items-center justify-between text-xs shrink-0"
            style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)', color: 'var(--text-muted)' }}
          >
            <span className="text-[11px]">Raccourci : <kbd className="px-1.5 py-0.5 rounded-none font-mono text-[10px] border" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}>Échap</kbd> pour fermer le plein écran</span>
            <span className="font-semibold text-[11px]" style={{ color: 'var(--text-secondary)' }}>{filteredStudents.length} élèves affichés</span>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};
