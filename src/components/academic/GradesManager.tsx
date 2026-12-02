import React, { useEffect, useMemo, useState, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  Award,
  Calendar,
  Download,
  Edit3,
  GraduationCap,
  Plus,
  Save,
  Search,
  Trash2,
  Users,
  X,
  TrendingUp,
  FileText,
  Printer,
  Sparkles,
  Calculator,
  Layers,
  CheckCircle2,
  Filter,
  Check,
  RotateCcw,
  BookOpen,
  FileSpreadsheet,
  HelpCircle,
  BarChart3,
  UserCheck,
  Home,
  ChevronRight,
  ChevronLeft,
  Send,
  Maximize2,
  Minimize2,
  ChevronUp,
  ChevronDown,
  SlidersHorizontal,
  Lock,
  Unlock,
  ShieldAlert,
  Eye,
} from 'lucide-react';
import { LocalDatabaseService, UserSession } from '../../services/localDatabase';
import type { AnneeScolaireConfig, Cote, ClasseScolaire, Discipline, Eleve, MembrePersonnel, StatutCote, TypeEvaluation } from '../../types';
import { normalizeNiveau, EPST_SECTIONS_OPTIONS, getCoursesForContext } from '../../data/referentielEpstData';
import {
  getAllowedOptionsForClass,
  getAvailableSubjectsForContext,
  getMissingEpstCoursesForContext,
  dedupeClassesByName,
  getClassCycle,
  CYCLE_HUMANITES,
  formatClassSelectOptions,
  formatSubjectSelectOptions,
  isTeacherAllowedForSubject,
} from '../../utils/academicContext';
import { getGradeAccess, TEACHING_ROLES, SUPERVISOR_ROLES, GradeUnlockRequest, ProposedGradeChange } from '../../utils/gradePermissions';
import { showToast } from '../common/ToastNotification';
import { useSchoolConfig } from '../../hooks/useSchoolConfig';
import { getOptionLabel } from '../../utils/options';
import { CustomSelect } from '../common/CustomSelect';
import { NumberInput } from '../common/NumberInput';
import { Pagination } from '../common/Pagination';
import { usePagination } from '../../hooks/usePagination';
import { PrintableGradeSheetModal } from './PrintableGradeSheetModal';
import { BulletinCTBEModal } from './BulletinCTBEModal';
import { BulletinElementaireSpecialModal } from './BulletinElementaireSpecialModal';
import { EpreuvesManagerModal, EpreuveItem } from './EpreuvesManagerModal';
import {
  getElementaryBulletinType,
  loadElementaryBulletinType,
  setElementaryBulletinType,
  isElementaryDegreeClass,
  ELEMENTARY_BULLETIN_CHANGE_EVENT,
  type ElementaryBulletinType,
} from '../../utils/elementaryBulletinConfig';

const uuid = () => {
  if (typeof window !== 'undefined' && (window as any).crypto?.randomUUID) {
    return (window as any).crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
};

const CYCLES_LIST = [
  { value: 'ALL', label: 'Tous les Cycles Scolaires' },
  { value: 'MATERNELLE', label: 'Cycle Maternelle / Éveil (Petite, Moyenne, Grande Section)' },
  { value: 'PRIMAIRE', label: 'Cycle Primaire (1ère à 6ème Année)' },
  { value: 'SECONDAIRE_CTEB', label: 'Cycle CTEB (7ème & 8ème Éducation de Base)' },
  { value: 'HUMANITES', label: 'Cycle Humanités (Générales & Techniques)' },
];

interface PeriodDef { value: string; label: string; isExam?: boolean }

// La structure des périodes de cotation dépend du cycle : la Maternelle
// fonctionne en 3 trimestres (sans examen), tandis que le Primaire, le CTEB
// et les Humanités fonctionnent en 2 semestres de 2 périodes + 1 examen chacun.
const PERIODS_MATERNELLE: PeriodDef[] = [
  { value: 'T1', label: '1er Trimestre' },
  { value: 'T2', label: '2ème Trimestre' },
  { value: 'T3', label: '3ème Trimestre' },
];
const PERIODS_DEFAULT: PeriodDef[] = [
  { value: 'P1', label: '1ère Période' },
  { value: 'P2', label: '2ème Période' },
  { value: 'EX1', label: 'Examen 1er Semestre', isExam: true },
  { value: 'P3', label: '3ème Période' },
  { value: 'P4', label: '4ème Période' },
  { value: 'EX2', label: 'Examen 2ème Semestre', isExam: true },
];

const isMaternelleCycle = (cycleId?: string) => (cycleId || '').toUpperCase() === 'MATERNELLE';
const getPeriodsForCycle = (cycleId?: string): PeriodDef[] => isMaternelleCycle(cycleId) ? PERIODS_MATERNELLE : PERIODS_DEFAULT;

const parseCalendarDate = (value: string | undefined, schoolYearStart: string): Date | null => {
  if (!value) return null;
  const isoDate = new Date(value);
  if (!Number.isNaN(isoDate.getTime()) && /^\d{4}-\d{2}-\d{2}/.test(value)) return isoDate;
  const numeric = value.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (numeric) return new Date(Number(numeric[3]), Number(numeric[2]) - 1, Number(numeric[1]));
  const months: Record<string, number> = { jan: 0, fev: 1, mar: 2, avr: 3, mai: 4, juin: 5, juil: 6, aou: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
  const text = value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const match = text.match(/(\d{1,2})\s+([a-z]+)(?:\s+(\d{4}))?/);
  if (!match) return null;
  const month = months[match[2].slice(0, 3)];
  if (month === undefined) return null;
  const explicitYear = match[3] ? Number(match[3]) : null;
  const startYearMatch = schoolYearStart.match(/(20\d{2})/);
  const parsedStart = new Date(schoolYearStart);
  const startYear = startYearMatch
    ? Number(startYearMatch[1])
    : !Number.isNaN(parsedStart.getTime()) ? parsedStart.getFullYear() : new Date().getFullYear();
  const year = explicitYear ?? (month >= 7 ? startYear : startYear + 1);
  return new Date(year, month, Number(match[1]));
};

const getMention = (pct: number) => {
  if (pct >= 90) return { code: 'PGD', label: 'Plus Grande Distinction', color: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30' };
  if (pct >= 80) return { code: 'GD', label: 'Grande Distinction', color: 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border-indigo-500/30' };
  if (pct >= 70) return { code: 'D', label: 'Distinction', color: 'bg-sky-500/15 text-sky-600 dark:text-sky-400 border-sky-500/30' };
  if (pct >= 60) return { code: 'S', label: 'Satisfaction', color: 'bg-teal-500/15 text-teal-600 dark:text-teal-400 border-teal-500/30' };
  if (pct >= 50) return { code: 'P', label: 'Passable', color: 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30' };
  return { code: 'A', label: 'Ajourné / Insuffisant', color: 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30' };
};

interface GradesManagerProps {
  activeSchoolYear?: string;
}

/**
 * Cellule de saisie d'une cote.
 * - Une cellule vide reste vide (undefined) : elle n'est jamais convertie en 0.
 * - Accepte la virgule comme séparateur décimal (12,5).
 * - Une valeur supérieure au maximum est refusée et signalée.
 */
interface GradeCellInputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> {
  value: number | undefined;
  max: number;
  onCommit: (value: number | undefined) => void;
  locked?: boolean;
}

const formatScore = (v: number | undefined) => (v === undefined || v === null || Number.isNaN(v) ? '' : String(v).replace('.', ','));

const GradeCellInput: React.FC<GradeCellInputProps> = ({ value, max, onCommit, locked, className = '', ...rest }) => {
  const [raw, setRaw] = useState<string>(formatScore(value));
  const [invalid, setInvalid] = useState(false);

  useEffect(() => {
    const parsed = raw.trim() === '' ? undefined : Number(raw.replace(',', '.'));
    if (parsed !== value) setRaw(formatScore(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const next = e.target.value.replace(/\s/g, '');
    if (next !== '' && !/^\d{0,3}([.,]\d{0,2})?$/.test(next)) return;
    setRaw(next);
    if (next === '') {
      setInvalid(false);
      onCommit(undefined);
      return;
    }
    const parsed = Number(next.replace(',', '.'));
    if (Number.isNaN(parsed)) return;
    if (parsed > max) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    onCommit(parsed);
  };

  const handleBlur = () => {
    if (invalid) {
      showToast('Cote refusée', `La valeur saisie dépasse le maximum autorisé (${max}).`, 'warning');
      setRaw(formatScore(value));
      setInvalid(false);
    }
  };

  return (
    <input
      {...rest}
      type="text"
      inputMode="decimal"
      autoComplete="off"
      value={raw}
      readOnly={locked || rest.readOnly}
      onChange={handleChange}
      onBlur={handleBlur}
      onFocus={(e) => e.currentTarget.select()}
      aria-invalid={invalid}
      className={`${className} ${invalid ? '!border-rose-500 !text-rose-600 ring-1 ring-rose-500' : ''}`}
    />
  );
};

export const GradesManager: React.FC<GradesManagerProps> = ({ activeSchoolYear }) => {
  const [activeTab, setActiveTab] = useState<'matrix' | 'bulletins'>('matrix');
  const [classes, setClasses] = useState<ClasseScolaire[]>([]);
  const [subjects, setSubjects] = useState<Discipline[]>([]);
  const [students, setStudents] = useState<Eleve[]>([]);
  const [allCotes, setAllCotes] = useState<Cote[]>([]);
  const [epreuvesList, setEpreuvesList] = useState<EpreuveItem[]>([]);
  const [schoolYear, setSchoolYear] = useState<AnneeScolaireConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);

  // Workflow cotes
  const [currentUser, setCurrentUser] = useState<UserSession | null>(null);
  const [currentStaff, setCurrentStaff] = useState<MembrePersonnel | null>(null);
  const [staffList, setStaffList] = useState<MembrePersonnel[]>([]);

  // ── SELECTIONS EN CASCADE PAR ÉTAPES ──
  // 1. Cycle
  const [selectedCycle, setSelectedCycle] = useState<string>('ALL');

  // Options de cycle adaptées au profil et aux attributions de l'utilisateur (Préfet, Directeur, Enseignant...)
  const availableCycleOptions = useMemo(() => {
    if (!currentUser || currentUser.role === 'PROMOTEUR_ADMIN') {
      return CYCLES_LIST;
    }
    if (
      currentUser.role === 'PREFET_DIRECTEUR' ||
      currentUser.role === 'DIRECTEUR_ETUDES' ||
      currentUser.role === 'CENSEUR' ||
      currentUser.role === 'DIRECTEUR_DISCIPLINE'
    ) {
      return [
        { value: 'ALL', label: 'Tout le Secondaire (CTEB & Humanités)' },
        { value: 'SECONDAIRE_CTEB', label: 'Cycle CTEB (7ème & 8ème Éducation de Base)' },
        { value: 'HUMANITES', label: 'Cycle Humanités (Générales & Techniques)' },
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
        return [{ value: 'MATERNELLE', label: 'Cycle Maternelle / Éveil (Petite Enfance)' }];
      }
      return [{ value: 'PRIMAIRE', label: 'Cycle Primaire (1ère à 6ème Année)' }];
    }
    // Pour enseignants : cycles présents dans leurs classes
    const classCycles = new Set(classes.map(c => c.cycleId).filter(Boolean));
    const matched = CYCLES_LIST.filter(c => c.value === 'ALL' || classCycles.has(c.value));
    return matched.length > 1 ? matched : CYCLES_LIST;
  }, [currentUser, classes]);

  useEffect(() => {
    if (availableCycleOptions.length > 0 && !availableCycleOptions.some(c => c.value === selectedCycle)) {
      setSelectedCycle(availableCycleOptions[0].value);
    }
  }, [availableCycleOptions, selectedCycle]);
  // 2. Classe
  const [selectedClassId, setSelectedClassId] = useState<string>('');
  // 3. Salle Physique
  const [selectedSalle, setSelectedSalle] = useState<string>('ALL');
  // 4. Cours / Matière
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>('ALL');
  // Option locale de la classe (décroche du DB si l'update fail)
  const [selectedClassOption, setSelectedClassOption] = useState<string>('');

  // Clés de contexte déjà provisionnées automatiquement
  const seededContexts = useRef(new Set<string>());

  // Recherche Élève
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Grille complète de saisie des cotes pour le cours sélectionné :
  // code de période (P1, P2, EX1, P3, P4, EX2) -> eleveId -> score
  const [scoresByPeriod, setScoresByPeriod] = useState<Record<string, Record<string, number>>>({});
  const [editedScoreCells, setEditedScoreCells] = useState<Set<string>>(new Set());
  const [remarksMap, setRemarksMap] = useState<Record<string, string>>({});
  const [editedRemarkStudents, setEditedRemarkStudents] = useState<Set<string>>(new Set());

  // Modales & Affichage Plein Écran
  const [printableModalOpen, setPrintableModalOpen] = useState(false);
  const [bulletinModalOpen, setBulletinModalOpen] = useState(false);
  const [epreuvesModalOpen, setEpreuvesModalOpen] = useState(false);
  const [selectedStudentForBulletin, setSelectedStudentForBulletin] = useState<Eleve | null>(null);
  const [elementaryBulletinType, setElementaryBulletinTypeState] = useState<ElementaryBulletinType>(() =>
    getElementaryBulletinType()
  );

  useEffect(() => {
    void loadElementaryBulletinType().then(setElementaryBulletinTypeState);
    const onTypeChange = (ev: Event) => {
      const detail = (ev as CustomEvent).detail;
      if (detail === 'STANDARD' || detail === 'ENSEIGNEMENT_SPECIAL') {
        setElementaryBulletinTypeState(detail);
      } else {
        setElementaryBulletinTypeState(getElementaryBulletinType());
      }
    };
    window.addEventListener(ELEMENTARY_BULLETIN_CHANGE_EVENT, onTypeChange);
    return () => window.removeEventListener(ELEMENTARY_BULLETIN_CHANGE_EVENT, onTypeChange);
  }, []);

  // Gestion des espaces et Plein Écran (Focus Mode)
  const [isFilterCollapsed, setIsFilterCollapsed] = useState<boolean>(false);
  const [isTableFullscreen, setIsTableFullscreen] = useState<boolean>(false);
  const [rowDensity, setRowDensity] = useState<'normal' | 'compact'>('normal');

  // Protection des cotes enregistrées : mode correction avec motif obligatoire + demandes d'autorisation aux supérieurs
  const [correctionMode, setCorrectionMode] = useState(false);
  const [draftProposalMode, setDraftProposalMode] = useState(false);
  const [correctionMotif, setCorrectionMotif] = useState('');
  const [motifModalOpen, setMotifModalOpen] = useState(false);
  const [motifModalMode, setMotifModalMode] = useState<'DIRECT_CORRECTION' | 'REQUEST_AUTHORIZATION'>('DIRECT_CORRECTION');
  const [motifDraft, setMotifDraft] = useState('');
  const [unlockRequests, setUnlockRequests] = useState<GradeUnlockRequest[]>([]);
  const [draftSavedAt, setDraftSavedAt] = useState<string | null>(null);
  const { config: schoolConfig } = useSchoolConfig();

  const draftStorageKey = useMemo(
    () => (selectedClassId && selectedSubjectId && selectedSubjectId !== 'ALL'
      ? `ecolisa_grade_draft_${selectedClassId}_${selectedSubjectId}`
      : null),
    [selectedClassId, selectedSubjectId]
  );

  const persistDraftSnapshot = (
    key: string | null,
    nextScores: Record<string, Record<string, number>>,
    nextEditedScores: Set<string>,
    nextRemarks: Record<string, string>,
    nextEditedRemarks: Set<string>
  ) => {
    if (!key || typeof window === 'undefined' || !window.localStorage) return;
    if (nextEditedScores.size === 0 && nextEditedRemarks.size === 0) {
      window.localStorage.removeItem(key);
      setDraftSavedAt(null);
      return;
    }
    try {
      const scoreEntries: Record<string, number | null> = {};
      nextEditedScores.forEach(cellKey => {
        const [pCode, stId] = cellKey.split(':');
        const v = nextScores[pCode]?.[stId];
        scoreEntries[cellKey] = v === undefined ? null : v;
      });
      const remarkEntries: Record<string, string> = {};
      nextEditedRemarks.forEach(stId => {
        remarkEntries[stId] = nextRemarks[stId] || '';
      });
      const savedIso = new Date().toISOString();
      window.localStorage.setItem(
        key,
        JSON.stringify({ scores: scoreEntries, remarks: remarkEntries, savedAt: savedIso })
      );
      setDraftSavedAt(new Date(savedIso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
    } catch {
      // ignore quota errors
    }
  };

  const clearCurrentDraft = () => {
    if (draftStorageKey && typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(draftStorageKey);
    }
    setDraftSavedAt(null);
    setEditedScoreCells(new Set());
    setEditedRemarkStudents(new Set());
    setDraftProposalMode(false);
  };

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

  // Charger les données SQLite
  const loadData = async () => {
    setLoading(true);
    try {
      const [cls, subs, allSt, cots, staffList, schoolYears, savedUnlockReqs] = await Promise.all([
        LocalDatabaseService.getClasses(),
        LocalDatabaseService.getSubjects(),
        LocalDatabaseService.getEleves(),
        LocalDatabaseService.getCotes(),
        LocalDatabaseService.getStaff().catch(() => []),
        LocalDatabaseService.getSchoolYears(),
        LocalDatabaseService.getConfig('grade_unlock_requests').catch(() => []),
      ]);
      setUnlockRequests(Array.isArray(savedUnlockReqs) ? savedUnlockReqs : []);
      setSchoolYear(
        schoolYears.find(year => year.id === activeSchoolYear || year.nom === activeSchoolYear) ||
        schoolYears.find(year => year.statut === 'EN_COURS') ||
        null
      );

      const user = LocalDatabaseService.getCurrentUser();
      setCurrentUser(user);
      if (user) {
        const userFullName = (user.nom || '').toLowerCase().trim();
        const match = (staffList || []).find((s: MembrePersonnel) =>
          (s.email && s.email.toLowerCase() === user.email?.toLowerCase()) ||
          (userFullName &&
            (userFullName === `${(s.prenom || '').toLowerCase().trim()} ${(s.nom || '').toLowerCase().trim()}`.trim() ||
             userFullName === (s.nom || '').toLowerCase().trim()))
        );
        setCurrentStaff(match || null);
      }
      setStaffList(staffList || []);

      const userAssigned = await LocalDatabaseService.getCurrentUserAssignedClasses();

      let filteredCls = cls || [];
      let filteredSt = allSt || [];

      if (userAssigned !== null) {
        // Enseignant / Titulaire : Filtrage strict (correspondance exacte) par classes assignées
        const assignedExact = new Set(userAssigned.map(ac => ac.toLowerCase().trim()).filter(Boolean));
        filteredCls = (cls || []).filter(c =>
          assignedExact.has(c.id.toLowerCase().trim()) ||
          assignedExact.has(c.nom.toLowerCase().trim()) ||
          (c.salle && assignedExact.has(c.salle.toLowerCase().trim()))
        );
        const allowedClsIds = new Set(filteredCls.map(c => c.id));
        const allowedClsNames = new Set(filteredCls.map(c => c.nom.toLowerCase().trim()));
        filteredSt = (allSt || []).filter(s => {
          const cid = (s as any).classId || (s as any).classeId || (s as any).class_id || '';
          const sc = (s.nomClasse || (s as any).classe || (s as any).salle || '').toLowerCase().trim();
          return allowedClsIds.has(cid) || (sc && allowedClsNames.has(sc));
        });
      }

      setClasses(dedupeClassesByName(filteredCls));
      setSubjects(subs || []);
      setStudents(filteredSt);
      setAllCotes(cots || []);

      if (filteredCls.length > 0) {
        setSelectedClassId(prev => (prev && filteredCls.some(c => c.id === prev) ? prev : filteredCls[0].id));
      }
    } catch (e) {
      console.error("Erreur chargement cotes:", e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [activeSchoolYear]);

  // 1. FILTRAGE DES CLASSES PAR CYCLE SELECTIONNE
  const filteredClasses = useMemo(() => {
    if (selectedCycle === 'ALL') return classes;
    return classes.filter(c => c.cycleId === selectedCycle || c.nom.toUpperCase().includes(selectedCycle));
  }, [classes, selectedCycle]);

  // Si le cycle change et la classe actuelle n'appartient plus à ce cycle, sélectionner automatiquement la 1ère
  useEffect(() => {
    if (filteredClasses.length > 0) {
      const isValid = filteredClasses.some(c => c.id === selectedClassId);
      if (!isValid) {
        setSelectedClassId(filteredClasses[0].id);
      }
    } else {
      setSelectedClassId('');
    }
  }, [filteredClasses]);

  // Objet classe actuellement sélectionnée
  const currentClassObj = useMemo(() => classes.find(c => c.id === selectedClassId), [classes, selectedClassId]);

  // Synchronise l'option locale et réinitialise la salle au chargement / changement de classe
  useEffect(() => {
    setSelectedSalle('ALL');
    if (!currentClassObj) {
      setSelectedClassOption('');
      return;
    }
    const opt = currentClassObj.optionCode;
    setSelectedClassOption(opt && opt !== 'TRONC_COMMUN' ? opt : '');
  }, [currentClassObj?.id]);

  // Mise à jour de l'option pour les classes d'Humanités
  const handleClassOptionChange = async (optionCode: string) => {
    if (!currentClassObj || !currentClassObj.id) return;
    try {
      const updated = await LocalDatabaseService.updateClass(currentClassObj.id, { optionCode });
      if (updated) {
        setClasses(prev => prev.map(c => (c.id === currentClassObj.id ? updated : c)));
      }
    } catch (err) {
      console.error('[GradesManager] Erreur mise à jour option de classe :', err);
    }
  };

  // 2. SALLES PHYSIQUES DISPONIBLES POUR LA CLASSE SELECTIONNEE
  const salleOptions = useMemo(() => {
    if (!currentClassObj) return [{ value: 'ALL', label: 'Toutes les salles' }];
    const mainSalle = currentClassObj.salle || 'Salle Principale';
    const otherSalles = currentClassObj.salles || [];
    const setS = new Set([mainSalle, ...otherSalles]);

    return [
      { value: 'ALL', label: `Toutes les salles (${setS.size})` },
      ...Array.from(setS).map(s => ({ value: s, label: `Local / ${s}` }))
    ];
  }, [currentClassObj]);

  const isTeacherUser = currentUser?.role === 'ENSEIGNANT' || currentUser?.role === 'TITULAIRE';

  // 3. FILTRAGE RIGOUREUX DES MATIÈRES / COURS ENSEIGNÉS DANS CETTE CLASSE ET SALLE
  const availableSubjects = useMemo(() => {
    if (!currentClassObj) return subjects;
    return getAvailableSubjectsForContext(
      subjects,
      currentClassObj,
      selectedClassOption,
      isTeacherUser ? currentStaff : null,
      classes
    );
  }, [subjects, currentClassObj, selectedClassOption, currentUser, currentStaff, classes]);

  // Si la liste des matières disponibles change, réinitialiser la matière si elle n'y figure plus
  useEffect(() => {
    if (availableSubjects.length > 0 && selectedSubjectId !== 'ALL') {
      const isValid = availableSubjects.some(s => s.id === selectedSubjectId);
      if (!isValid) {
        setSelectedSubjectId('ALL');
      }
    }
  }, [availableSubjects]);

  // Auto-chargement des cours officiels EPST manquants pour le contexte.
  // On complète même si certains cours existent déjà : c'est indispensable pour
  // la Maternelle, dont les 12 activités officielles doivent toutes être
  // présentes dans la liste de cotation.
  useEffect(() => {
    if (loading || !currentClassObj) return;

    const classCycle = currentClassObj.cycleId;
    const classNiveau = normalizeNiveau(currentClassObj.nom);
    const isHumanite = (classCycle || '').toUpperCase() === 'HUMANITES';
    const activeOption = isHumanite ? selectedClassOption : (currentClassObj.optionCode || 'TRONC_COMMUN');

    if (isHumanite && !activeOption) return;

    const key = `${classCycle}-${activeOption}-${classNiveau || ''}`;
    if (seededContexts.current.has(key)) return;

    const missing = getMissingEpstCoursesForContext(subjects, currentClassObj, activeOption);
    if (missing.length === 0) {
      seededContexts.current.add(key);
      return;
    }

    (async () => {
      try {
        for (const c of missing) {
          await LocalDatabaseService.addSubject({
            id: `epst-${c.code.toLowerCase()}`,
            code: c.code,
            nom: c.nom,
            categorie: c.categorie,
            maxScore: c.maxScore,
            maxExamen: c.maxExamen,
            maxSemestre: c.maxSemestre,
            maxAnnuel: c.maxAnnuel,
            coefficient: c.coefficient,
            volumeHoraire: c.volumeHoraire,
            cycleCode: c.cycleCode,
            optionCode: c.optionCode || 'TRONC_COMMUN',
            niveau: c.niveau,
            groupeMaternelle: c.groupeMaternelle,
            isOptionMajora: c.isOptionMajora,
            ordre: c.ordre,
          } as Discipline);
        }
        seededContexts.current.add(key);
        await loadData();
      } catch (err) {
        console.error('[GradesManager] Erreur auto-chargement EPST :', err);
      }
    })();
  }, [loading, currentClassObj, availableSubjects, subjects, selectedClassOption]);

  // Matière sélectionnée actuelle
  const currentSubject = useMemo(() => {
    return subjects.find(s => s.id === selectedSubjectId);
  }, [subjects, selectedSubjectId]);

  const effectiveTeacherName = useMemo(() => {
    if (currentSubject?.enseignantNom) return currentSubject.enseignantNom;
    if (currentSubject?.enseignantId) {
      const match = staffList.find(s => s.id === currentSubject.enseignantId);
      if (match) return `${match.prenom || ''} ${match.nom || ''}`.trim();
    }
    if (isTeacherUser && currentStaff) {
      return `${currentStaff.prenom || ''} ${currentStaff.nom || ''}`.trim();
    }
    if (currentClassObj?.professeurTitulaire) return currentClassObj.professeurTitulaire;
    return 'Enseignant Titulaire';
  }, [currentSubject, staffList, isTeacherUser, currentStaff, currentClassObj]);

  // 4. ÉLÈVES FILTRÉS POUR LA CLASSE ET LA SALLE SÉLECTIONNÉES
  const classStudents = useMemo(() => {
    if (!selectedClassId) return [];
    let list = students.filter(e => e.classId === selectedClassId || (currentClassObj && e.nomClasse === currentClassObj.nom));
    if (selectedSalle !== 'ALL') {
      list = list.filter(e => (e as any).salle === selectedSalle || (e as any).salleCode === selectedSalle);
    }
    return list;
  }, [selectedClassId, selectedSalle, students, currentClassObj]);

  // Structure des périodes de cotation adaptée au cycle de la classe
  // sélectionnée : 3 trimestres (Maternelle) ou 2 semestres de 2 périodes +
  // 1 examen (Primaire, CTEB, Humanités).
  const activePeriods = useMemo(() => getPeriodsForCycle(currentClassObj?.cycleId), [currentClassObj]);
  const activePeriodCodes = useMemo(() => activePeriods.map(p => p.value), [activePeriods]);
  const isMaternelle = isMaternelleCycle(currentClassObj?.cycleId);

  const periodStartDates = useMemo(() => {
    const result: Record<string, Date | null> = {};
    const configured = schoolYear?.periodes || [];
    const indexByCode: Record<string, number> = isMaternelle
      ? { T1: 0, T2: 1, T3: 2 }
      : { P1: 0, P2: 1, EX1: 1, P3: 2, P4: 3, EX2: 3 };
    activePeriodCodes.forEach(code => {
      const index = indexByCode[code];
      const period = configured[index];
      result[code] = parseCalendarDate(period?.debut, `${schoolYear?.debut || ''} ${schoolYear?.nom || ''}`);
    });
    return result;
  }, [activePeriodCodes, isMaternelle, schoolYear]);

  const isPeriodOpen = (periodCode: string) => {
    if (!schoolYear) return true;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const firstPeriodCode = activePeriodCodes[0];
    if (periodCode === firstPeriodCode) return true;
    const start = periodStartDates[periodCode];
    if (!start) return false;
    return today >= start;
  };
  const hasOpenPeriods = activePeriodCodes.some(isPeriodOpen);

  // MAX POINTS PAR COLONNE DE PÉRIODE, SELON LA MATIÈRE SÉLECTIONNÉE
  // (avec valeurs de repli défensives pour éviter tout NaN si la matière n'a
  // pas de maxScore/maxExamen défini).
  const maxScoreForPeriod = (periodCode: string): number => {
    const isExam = activePeriods.find(p => p.value === periodCode)?.isExam || false;
    const baseMax = (currentSubject?.maxScore && !isNaN(currentSubject.maxScore)) ? currentSubject.maxScore : 20;
    if (currentSubject) {
      const examMax = (currentSubject.maxExamen && !isNaN(currentSubject.maxExamen)) ? currentSubject.maxExamen : baseMax * 2;
      return isExam ? examMax : baseMax;
    }
    return isExam ? 40 : 20;
  };

  // Synchronisation des cotes existantes : on charge toutes les périodes du
  // cycle en une fois pour afficher la grille complète (comme la fiche de
  // cotation papier), au lieu de ne montrer qu'une seule période à la fois.
  useEffect(() => {
    if (!selectedClassId || selectedSubjectId === 'ALL') {
      setScoresByPeriod({});
      setRemarksMap({});
      return;
    }
    const byPeriod: Record<string, Record<string, number>> = {};
    const hydratedRemarks: Record<string, string> = {};
    const automatic = new Map<string, Cote[]>();
    const manual = new Map<string, Cote>();
    activePeriodCodes.forEach(code => { byPeriod[code] = {}; });
    for (const cote of allCotes) {
      if (
        cote.classeId !== selectedClassId ||
        cote.matiereId !== selectedSubjectId ||
        !activePeriodCodes.includes(cote.periode) ||
        !cote.eleveId
      ) continue;
      if (cote.observation && !hydratedRemarks[cote.eleveId]) {
        hydratedRemarks[cote.eleveId] = cote.observation;
      }
      const key = `${cote.periode}:${cote.eleveId}`;
      if (cote.evaluationId && cote.statut === 'VALIDE_DE') automatic.set(key, [...(automatic.get(key) || []), cote]);
      else if (!cote.evaluationId && !manual.has(key)) manual.set(key, cote);
    }
    activePeriodCodes.forEach(periodCode => {
      classStudents.forEach(student => {
        const key = `${periodCode}:${student.id}`;
        const manualCote = manual.get(key);
        if (manualCote) {
          byPeriod[periodCode][student.id] = manualCote.score;
          if (manualCote.observation && !hydratedRemarks[student.id]) {
            hydratedRemarks[student.id] = manualCote.observation;
          }
          return;
        }
        const evaluations = automatic.get(key) || [];
        const totalMax = evaluations.reduce((sum, cote) => sum + Math.max(cote.maxScore || 0, 0), 0);
        if (totalMax > 0) {
          const totalScore = evaluations.reduce((sum, cote) => sum + Math.max(cote.score || 0, 0), 0);
          byPeriod[periodCode][student.id] = Number(((totalScore / totalMax) * maxScoreForPeriod(periodCode)).toFixed(2));
        }
      });
    });
    // Restauration automatique du brouillon persistant (si l'utilisateur avait saisi des notes sans cliquer sur Enregistrer)
    const restoredEditedScores = new Set<string>();
    const restoredEditedRemarks = new Set<string>();
    let restoredTime: string | null = null;
    if (draftStorageKey && typeof window !== 'undefined' && window.localStorage) {
      try {
        const rawDraft = window.localStorage.getItem(draftStorageKey);
        if (rawDraft) {
          const parsed = JSON.parse(rawDraft);
          if (parsed?.scores && typeof parsed.scores === 'object') {
            Object.entries(parsed.scores).forEach(([cellKey, val]) => {
              const [pCode, stId] = cellKey.split(':');
              if (!pCode || !stId || !activePeriodCodes.includes(pCode)) return;
              if (!byPeriod[pCode]) byPeriod[pCode] = {};
              if (val === null || val === undefined) {
                delete byPeriod[pCode][stId];
              } else if (typeof val === 'number' && !Number.isNaN(val)) {
                byPeriod[pCode][stId] = val;
              }
              restoredEditedScores.add(cellKey);
            });
          }
          if (parsed?.remarks && typeof parsed.remarks === 'object') {
            Object.entries(parsed.remarks).forEach(([stId, txt]) => {
              if (typeof txt === 'string') {
                hydratedRemarks[stId] = txt;
                restoredEditedRemarks.add(stId);
              }
            });
          }
          if (parsed?.savedAt && (restoredEditedScores.size > 0 || restoredEditedRemarks.size > 0)) {
            restoredTime = new Date(parsed.savedAt).toLocaleTimeString('fr-FR', {
              hour: '2-digit',
              minute: '2-digit',
              second: '2-digit',
            });
          }
        }
      } catch {
        // ignore corrupted draft
      }
    }

    setScoresByPeriod(byPeriod);
    setRemarksMap(hydratedRemarks);
    setEditedScoreCells(restoredEditedScores);
    setEditedRemarkStudents(restoredEditedRemarks);
    setDraftSavedAt(restoredTime);
  }, [selectedClassId, selectedSubjectId, allCotes, activePeriodCodes, classStudents, currentSubject, draftStorageKey]);

  // FILTRAGE PAR RECHERCHE ET PAGINATION
  const filteredStudents = useMemo(() => {
    if (!searchQuery.trim()) return classStudents;
    const q = searchQuery.toLowerCase();
    return classStudents.filter(e =>
      `${e.prenom} ${e.nom} ${e.postnom || ''} ${e.registrationNumber}`.toLowerCase().includes(q)
    );
  }, [classStudents, searchQuery]);

  const { paginated: paginatedStudents, ...studentsPagination } = usePagination(filteredStudents, { defaultPageSize: 10 });

  // Totaux d'un élève pour la matière sélectionnée.
  // - Cycles à 2 semestres : T.S1 (P1+P2+EX1), T.S2 (P3+P4+EX2), T.GE = T.S1+T.S2.
  // - Maternelle (3 trimestres) : T.GE = T1+T2+T3, pas de sous-total semestriel.
  const getStudentTotals = (studentId: string) => {
    const val = (code: string) => scoresByPeriod[code]?.[studentId];

    if (isMaternelle) {
      const t1 = val('T1'), t2 = val('T2'), t3 = val('T3');
      const has = t1 !== undefined || t2 !== undefined || t3 !== undefined;
      const tge = has ? (t1 || 0) + (t2 || 0) + (t3 || 0) : undefined;
      return { t1, t2, t3, tge };
    }

    const p1 = val('P1'), p2 = val('P2'), ex1 = val('EX1');
    const p3 = val('P3'), p4 = val('P4'), ex2 = val('EX2');
    const hasS1 = p1 !== undefined || p2 !== undefined || ex1 !== undefined;
    const hasS2 = p3 !== undefined || p4 !== undefined || ex2 !== undefined;
    const ts1 = hasS1 ? (p1 || 0) + (p2 || 0) + (ex1 || 0) : undefined;
    const ts2 = hasS2 ? (p3 || 0) + (p4 || 0) + (ex2 || 0) : undefined;
    const tge = (hasS1 || hasS2) ? (ts1 || 0) + (ts2 || 0) : undefined;
    return { p1, p2, ex1, ts1, p3, p4, ex2, ts2, tge };
  };

  // Maximum annuel (T.GE) pour la matière sélectionnée : somme des maxima de
  // toutes les colonnes actives pour le cycle de la classe.
  const maxAnnuel = useMemo(() => {
    return activePeriodCodes.reduce((sum, code) => sum + maxScoreForPeriod(code), 0);
  }, [currentSubject, activePeriodCodes]);

  // STATISTIQUES EN TEMPS RÉEL (basées sur le total général annuel T.GE)
  const stats = useMemo(() => {
    const totalCount = classStudents.length;
    let sumScores = 0;
    let ratedCount = 0;
    let passCount = 0;
    let maxObtained = 0;

    classStudents.forEach(st => {
      const { tge } = getStudentTotals(st.id);
      if (tge !== undefined && !isNaN(tge)) {
        sumScores += tge;
        ratedCount++;
        if (tge > maxObtained) maxObtained = tge;
        const pct = maxAnnuel > 0 ? (tge / maxAnnuel) * 100 : 0;
        if (pct >= 50) passCount++;
      }
    });

    const average = ratedCount > 0 ? sumScores / ratedCount : 0;
    const successRate = ratedCount > 0 ? Math.round((passCount / ratedCount) * 100) : 0;

    return {
      totalCount,
      ratedCount,
      average: Math.round(average * 10) / 10,
      successRate,
      maxObtained,
    };
  }, [classStudents, scoresByPeriod, maxAnnuel]);

  // Statut du workflow pour la sélection actuelle (classe + matière)
  const workflowStatus = useMemo<Cote['statut']>(() => {
    const cotes = allCotes.filter(c =>
      c.classeId === selectedClassId &&
      c.matiereId === selectedSubjectId &&
      activePeriodCodes.includes(c.periode)
    );
    if (!cotes.length) return undefined;
    const set = new Set(cotes.map(c => c.statut || 'BROUILLON'));
    if (set.size === 1) return Array.from(set)[0];
    // Si plusieurs statuts, retourne le plus avancé
    const order: StatutCote[] = ['BROUILLON', 'SOUMIS', 'VALIDE_TITULAIRE', 'VALIDE_DE', 'REJETE_TITULAIRE', 'REJETE_DE'];
    for (const s of order) if (set.has(s)) return s;
    return 'BROUILLON';
  }, [allCotes, selectedClassId, selectedSubjectId, activePeriodCodes]);

  const userRole = currentUser?.role;
  const canSubmit = userRole === 'ENSEIGNANT' && (workflowStatus === 'BROUILLON' || !workflowStatus);
  const canValidateTitulaire = userRole === 'TITULAIRE' && (workflowStatus === 'SOUMIS');
  const canRejectTitulaire = userRole === 'TITULAIRE' && (workflowStatus === 'SOUMIS' || workflowStatus === 'BROUILLON');
  const canValidateDE = (userRole === 'DIRECTEUR_ETUDES' || userRole === 'PREFET_DIRECTEUR' || userRole === 'DIRECTEUR_ECOLE' || userRole === 'PROMOTEUR_ADMIN') && (workflowStatus === 'VALIDE_TITULAIRE');
  const canRejectDE = (userRole === 'DIRECTEUR_ETUDES' || userRole === 'PREFET_DIRECTEUR' || userRole === 'DIRECTEUR_ECOLE' || userRole === 'PROMOTEUR_ADMIN') && (workflowStatus === 'VALIDE_TITULAIRE' || workflowStatus === 'SOUMIS');
  const canModifyScores = !workflowStatus || workflowStatus === 'BROUILLON' || workflowStatus === 'REJETE_TITULAIRE' || workflowStatus === 'REJETE_DE';

  // ── DROITS D'ACCÈS FINS À LA SAISIE & AUTORISATION HIÉRARCHIQUE ANTI-FRAUDE ──
  const isSupervisor = SUPERVISOR_ROLES.includes((userRole || '') as any);
  const isTeacherRole = TEACHING_ROLES.includes((userRole || '') as any);

  const isSubjectOwner = useMemo(() => {
    if (!currentSubject) return false;
    if (!isTeacherRole) return true;
    if (!currentStaff) return false;
    return isTeacherAllowedForSubject(currentStaff, currentSubject, currentClassObj, classes);
  }, [currentSubject, currentStaff, currentClassObj, classes, isTeacherRole]);

  const approvedUnlockRequest = useMemo(
    () =>
      unlockRequests.find(
        r => r.classeId === selectedClassId && r.matiereId === selectedSubjectId && r.statut === 'AUTORISEE'
      ),
    [unlockRequests, selectedClassId, selectedSubjectId]
  );

  const pendingUnlockRequest = useMemo(
    () =>
      unlockRequests.find(
        r => r.classeId === selectedClassId && r.matiereId === selectedSubjectId && r.statut === 'EN_ATTENTE'
      ),
    [unlockRequests, selectedClassId, selectedSubjectId]
  );

  const allPendingUnlockRequests = useMemo(
    () => unlockRequests.filter(r => r.statut === 'EN_ATTENTE'),
    [unlockRequests]
  );

  const gradeAccess = useMemo(
    () =>
      getGradeAccess({
        role: userRole,
        workflowStatus,
        isSubjectOwner,
        hasSuperiorApproval: Boolean(approvedUnlockRequest),
      }),
    [userRole, workflowStatus, isSubjectOwner, approvedUnlockRequest]
  );

  const saveUnlockRequestsList = async (nextList: GradeUnlockRequest[]) => {
    setUnlockRequests(nextList);
    await LocalDatabaseService.setConfig('grade_unlock_requests', nextList);
  };

  const handleDecideUnlockRequest = async (reqId: string, decision: 'AUTORISEE' | 'REFUSEE') => {
    const targetReq = unlockRequests.find(r => r.id === reqId);
    const deciderName = currentStaff
      ? `${currentStaff.prenom || ''} ${currentStaff.nom || ''}`.trim()
      : currentUser?.nom || 'Direction';
    const now = new Date().toISOString();

    let appliedChangesCount = 0;
    let finalStatut: GradeUnlockRequest['statut'] = decision;

    // Si la demande approuvée contient des cotes modifiées en brouillon par l'enseignant,
    // on les applique directement dans SQLite avec historique complet !
    if (decision === 'AUTORISEE' && targetReq?.proposedChanges && targetReq.proposedChanges.length > 0) {
      for (const ch of targetReq.proposedChanges) {
        try {
          const existing = allCotes.find(c => c.id === ch.coteId);
          const historyEntry = {
            date: now,
            parId: currentStaff?.id || currentUser?.id,
            parNom: `${targetReq.teacherNom} (approuvé par ${deciderName})`,
            ancien: ch.oldScore,
            nouveau: ch.newScore,
            motif: targetReq.motif,
          };
          await LocalDatabaseService.updateCote(ch.coteId, {
            score: ch.newScore,
            maxScore: ch.maxScore,
            modifieLe: now,
            modifieParNom: `${targetReq.teacherNom} / ${deciderName}`,
            correctionMotif: targetReq.motif,
            historique: [...(existing?.historique || []), historyEntry],
          });
          appliedChangesCount++;
        } catch {
          // continue les autres cotes
        }
      }
      if (appliedChangesCount > 0) {
        finalStatut = 'CONSOMMEE';
        if (typeof window !== 'undefined' && window.localStorage) {
          window.localStorage.removeItem(`ecolisa_grade_draft_${targetReq.classeId}_${targetReq.matiereId}`);
        }
      }
    }

    const nextList = unlockRequests.map(r =>
      r.id === reqId
        ? { ...r, statut: finalStatut, decidedByNom: deciderName, decidedAt: now }
        : r
    );
    await saveUnlockRequestsList(nextList);
    await LocalDatabaseService.addAuditEntry({
      userId: currentUser?.id,
      userNom: deciderName,
      userRole: currentUser?.role,
      action: decision === 'AUTORISEE' ? 'APPROBATION_DEVERROUILLAGE_NOTES' : 'REFUS_DEVERROUILLAGE_NOTES',
      module: 'PEDAGOGIE',
      entite: 'GradeUnlockRequest',
      entiteId: reqId,
      details: { decision, finalStatut, deciderName, requestId: reqId, appliedChangesCount },
    });

    if (appliedChangesCount > 0) {
      await loadData();
    }

    showToast(
      decision === 'AUTORISEE'
        ? (appliedChangesCount > 0 ? 'Modifications approuvées et appliquées' : 'Autorisation accordée')
        : 'Demande refusée',
      decision === 'AUTORISEE'
        ? (appliedChangesCount > 0
            ? `${appliedChangesCount} cote(s) modifiée(s) en brouillon ont été validées et enregistrées officiellement.`
            : "L'enseignant est maintenant autorisé à corriger les cotes de cette fiche.")
        : "La demande de modification a été refusée. Les cotes officielles restent inchangées.",
      decision === 'AUTORISEE' ? 'success' : 'warning'
    );
  };

  // Cotes manuelles déjà enregistrées (clé période:élève) et cellules calculées
  // automatiquement à partir des évaluations validées (toujours en lecture seule).
  const { savedCotesByKey, autoCellKeys } = useMemo(() => {
    const saved = new Map<string, Cote>();
    const auto = new Set<string>();
    if (!selectedClassId || selectedSubjectId === 'ALL') return { savedCotesByKey: saved, autoCellKeys: auto };
    for (const c of allCotes) {
      if (c.classeId !== selectedClassId || c.matiereId !== selectedSubjectId || !activePeriodCodes.includes(c.periode)) continue;
      const key = `${c.periode}:${c.eleveId}`;
      if (c.evaluationId) {
        if (c.statut === 'VALIDE_DE') auto.add(key);
      } else if (!saved.has(key)) {
        saved.set(key, c);
      }
    }
    saved.forEach((_, key) => auto.delete(key));
    return { savedCotesByKey: saved, autoCellKeys: auto };
  }, [allCotes, selectedClassId, selectedSubjectId, activePeriodCodes]);

  type CellState = 'editable' | 'locked' | 'auto' | 'closed' | 'readonly';
  const getCellState = (periodCode: string, eleveId: string): CellState => {
    const key = `${periodCode}:${eleveId}`;
    if (autoCellKeys.has(key)) return 'auto';
    if (gradeAccess.level === 'READ' || gradeAccess.level === 'NONE') return 'readonly';
    const isSaved = savedCotesByKey.has(key);
    if (isSaved) {
      if (correctionMode && gradeAccess.canCorrectSaved) return 'editable';
      if (draftProposalMode && isTeacherRole && isSubjectOwner) return 'editable';
      return 'locked';
    }
    if (!isPeriodOpen(periodCode)) return 'closed';
    return gradeAccess.canEnterNew ? 'editable' : 'readonly';
  };

  // Liste des modifications en brouillon portant sur des cotes déjà enregistrées (soumises à approbation)
  const pendingDraftProposedChanges = useMemo<ProposedGradeChange[]>(() => {
    const changes: ProposedGradeChange[] = [];
    editedScoreCells.forEach(cellKey => {
      const existing = savedCotesByKey.get(cellKey);
      if (!existing) return;
      const [periodCode, eleveId] = cellKey.split(':');
      const nextVal = scoresByPeriod[periodCode]?.[eleveId];
      if (nextVal === undefined || nextVal === existing.score) return;
      const st = classStudents.find(e => e.id === eleveId);
      const eleveNom = st ? `${st.prenom} ${st.nom}`.trim() : eleveId;
      changes.push({
        coteId: existing.id,
        periodCode,
        eleveId,
        eleveNom,
        oldScore: existing.score,
        newScore: nextVal,
        maxScore: maxScoreForPeriod(periodCode),
      });
    });
    return changes;
  }, [editedScoreCells, savedCotesByKey, scoresByPeriod, classStudents]);

  // Sauvegarde automatique instantanée dans le brouillon persistant dès la moindre saisie
  useEffect(() => {
    if (!draftStorageKey) return;
    if (editedScoreCells.size === 0 && editedRemarkStudents.size === 0) return;
    const timer = window.setTimeout(() => {
      persistDraftSnapshot(draftStorageKey, scoresByPeriod, editedScoreCells, remarksMap, editedRemarkStudents);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [draftStorageKey, scoresByPeriod, editedScoreCells, remarksMap, editedRemarkStudents]);

  const hasUnsavedChanges = editedScoreCells.size > 0 || editedRemarkStudents.size > 0;

  // Changement de contexte fluide : le brouillon est automatiquement sauvegardé avant de basculer
  const guardedSetClassId = (v: string) => {
    if (v === selectedClassId) return;
    if (hasUnsavedChanges) {
      persistDraftSnapshot(draftStorageKey, scoresByPeriod, editedScoreCells, remarksMap, editedRemarkStudents);
    }
    setSelectedClassId(v);
  };
  const guardedSetSubjectId = (v: string) => {
    if (v === selectedSubjectId) return;
    if (hasUnsavedChanges) {
      persistDraftSnapshot(draftStorageKey, scoresByPeriod, editedScoreCells, remarksMap, editedRemarkStudents);
    }
    setSelectedSubjectId(v);
  };

  // Quitter le mode correction quand le contexte change
  useEffect(() => {
    setCorrectionMode(false);
    setDraftProposalMode(false);
    setCorrectionMotif('');
  }, [selectedClassId, selectedSubjectId]);

  const requestCorrectionMode = () => {
    if (correctionMode) {
      setCorrectionMode(false);
      setCorrectionMotif('');
      return;
    }
    // Si l'enseignant n'a pas encore reçu l'autorisation de son supérieur, ouvrir en mode Demande d'autorisation
    if (isTeacherRole && !gradeAccess.canCorrectSaved) {
      setMotifModalMode('REQUEST_AUTHORIZATION');
      setMotifDraft('');
      setMotifModalOpen(true);
      return;
    }
    if (!gradeAccess.canCorrectSaved) {
      showToast('Correction impossible', gradeAccess.reason || "Vous n'avez pas le droit de corriger ces cotes.", 'warning');
      return;
    }
    setMotifModalMode('DIRECT_CORRECTION');
    setMotifDraft(approvedUnlockRequest?.motif || '');
    setMotifModalOpen(true);
  };

  const confirmCorrectionMode = async () => {
    const motif = motifDraft.trim();
    if (motif.length < 5) {
      showToast('Motif requis', 'Indiquez un motif précis (au moins 5 caractères).', 'warning');
      return;
    }

    if (motifModalMode === 'REQUEST_AUTHORIZATION') {
      const teacherName = currentStaff
        ? `${currentStaff.prenom || ''} ${currentStaff.nom || ''}`.trim()
        : currentUser?.nom || 'Enseignant';
      const newReq: GradeUnlockRequest = {
        id: uuid(),
        classeId: selectedClassId,
        classeNom: currentClassObj?.nom || selectedClassId,
        matiereId: selectedSubjectId,
        matiereNom: currentSubject?.nom || selectedSubjectId,
        teacherId: currentStaff?.id || currentUser?.id || '',
        teacherNom: teacherName,
        motif,
        statut: 'EN_ATTENTE',
        createdAt: new Date().toISOString(),
        proposedChanges: pendingDraftProposedChanges.length > 0 ? pendingDraftProposedChanges : undefined,
      };
      const filtered = unlockRequests.filter(
        r => !(r.classeId === selectedClassId && r.matiereId === selectedSubjectId && r.statut === 'EN_ATTENTE')
      );
      await saveUnlockRequestsList([newReq, ...filtered]);
      // Conserver le brouillon en attente d'approbation
      if (hasUnsavedChanges) {
        persistDraftSnapshot(draftStorageKey, scoresByPeriod, editedScoreCells, remarksMap, editedRemarkStudents);
      }
      setDraftProposalMode(false);
      await LocalDatabaseService.addAuditEntry({
        userId: currentUser?.id,
        userNom: teacherName,
        userRole: currentUser?.role,
        action: 'DEMANDE_DEVERROUILLAGE_NOTES',
        module: 'PEDAGOGIE',
        entite: 'GradeUnlockRequest',
        entiteId: newReq.id,
        details: {
          classeId: selectedClassId,
          classeNom: currentClassObj?.nom,
          matiereId: selectedSubjectId,
          matiereNom: currentSubject?.nom,
          motif,
          proposedChangesCount: pendingDraftProposedChanges.length,
        },
      });
      setMotifModalOpen(false);
      showToast(
        'Demande envoyée à la Direction',
        pendingDraftProposedChanges.length > 0
          ? `${pendingDraftProposedChanges.length} modification(s) enregistrée(s) en brouillon et soumise(s) pour approbation.`
          : 'Votre demande d’autorisation de modification a été transmise au Directeur des Études / Préfet.',
        'info'
      );
      return;
    }

    setCorrectionMotif(motif);
    setCorrectionMode(true);
    setMotifModalOpen(false);
    showToast('Mode correction activé', 'Les cotes enregistrées sont déverrouillées. Chaque modification sera journalisée.', 'info');
  };

  const statusLabel: Record<string, string> = {
    BROUILLON: 'Brouillon',
    SOUMIS: 'Soumis au titulaire',
    VALIDE_TITULAIRE: 'Validé par le titulaire',
    REJETE_TITULAIRE: 'Rejeté par le titulaire',
    VALIDE_DE: 'Validé par le Directeur des Études',
    REJETE_DE: 'Rejeté par le DE',
  };

  // Saisie d'une cote : contrôle des droits de la cellule et du maximum.
  // `undefined` = cellule vidée (jamais convertie en 0).
  const handleScoreInput = (periodCode: string, eleveId: string, inputVal: number | undefined) => {
    if (getCellState(periodCode, eleveId) !== 'editable') return;
    let val = inputVal;
    if (val !== undefined) {
      if (Number.isNaN(val) || val < 0) val = 0;
      const max = maxScoreForPeriod(periodCode);
      if (val > max) val = max;
      val = Math.round(val * 100) / 100;
    }

    setScoresByPeriod(prev => {
      const col = { ...(prev[periodCode] || {}) };
      if (val === undefined) delete col[eleveId];
      else col[eleveId] = val;
      return { ...prev, [periodCode]: col };
    });
    setEditedScoreCells(prev => new Set(prev).add(`${periodCode}:${eleveId}`));
  };

  // Enregistrement différentiel dans SQLite :
  // - création des nouvelles cotes saisies,
  // - mise à jour des cotes existantes UNIQUEMENT si elles ont été modifiées,
  //   en mode correction, avec motif et journalisation (historique),
  // - le statut du workflow d'une cote existante est conservé (une correction
  //   de la direction ne remet pas une fiche validée en brouillon).
  const handleSaveGrades = async (nextStatus?: StatutCote) => {
    if (!selectedClassId) return showToast('Classe requise', 'Veuillez choisir une classe.', 'warning');
    if (selectedSubjectId === 'ALL') return showToast('Cours requis', 'Veuillez choisir un cours / une discipline.', 'warning');
    if (gradeAccess.level === 'READ' || gradeAccess.level === 'NONE') {
      return showToast('Accès en lecture seule', gradeAccess.reason || "Vous ne pouvez pas enregistrer de cotes.", 'warning');
    }
    setSaving(true);
    try {
      const now = new Date().toISOString();
      const authorName = currentStaff ? `${currentStaff.prenom || ''} ${currentStaff.nom || ''}`.trim() : (currentUser?.nom || 'Utilisateur');
      let created = 0, corrected = 0, deleted = 0, skippedLocked = 0;

      for (const student of classStudents) {
        const studentObservation = remarksMap[student.id]?.trim() || undefined;
        const remarkEdited = editedRemarkStudents.has(student.id);

        for (const periodCode of activePeriodCodes) {
          const key = `${periodCode}:${student.id}`;
          if (autoCellKeys.has(key)) continue;
          const scoreVal = scoresByPeriod[periodCode]?.[student.id];
          const existing = savedCotesByKey.get(key);
          const scoreEdited = editedScoreCells.has(key);

          if (existing) {
            const scoreChanged = scoreEdited && scoreVal !== existing.score;
            if (scoreChanged) {
              if (!(correctionMode && gradeAccess.canCorrectSaved && correctionMotif)) {
                skippedLocked++;
                continue;
              }
              const historyEntry = {
                date: now,
                parId: currentStaff?.id,
                parNom: authorName,
                ancien: existing.score,
                nouveau: scoreVal ?? null,
                motif: correctionMotif,
              };
              if (scoreVal === undefined) {
                await LocalDatabaseService.deleteCote(existing.id);
                deleted++;
                continue;
              }
              await LocalDatabaseService.updateCote(existing.id, {
                score: scoreVal,
                maxScore: maxScoreForPeriod(periodCode),
                observation: remarkEdited ? studentObservation : existing.observation,
                modifieLe: now,
                modifieParNom: authorName,
                correctionMotif,
                historique: [...(existing.historique || []), historyEntry],
              });
              corrected++;
            } else if (remarkEdited && studentObservation !== existing.observation) {
              await LocalDatabaseService.updateCote(existing.id, { observation: studentObservation });
            }
            continue;
          }

          // Nouvelle cote
          if (scoreVal === undefined || !scoreEdited) continue;
          if (getCellState(periodCode, student.id) !== 'editable') { skippedLocked++; continue; }
          const periodDef = activePeriods.find(p => p.value === periodCode);
          await LocalDatabaseService.addCote({
            id: uuid(),
            eleveId: student.id,
            classeId: selectedClassId,
            matiereId: selectedSubjectId,
            anneeScolaireId: currentClassObj?.schoolYearId || schoolYear?.id,
            optionCode: currentClassObj?.optionCode,
            enseignantId: currentStaff?.id,
            periode: periodCode,
            type: (periodDef?.isExam ? 'EXAMEN' : 'INTERROGATION') as TypeEvaluation,
            score: scoreVal,
            maxScore: maxScoreForPeriod(periodCode),
            dateCote: now.split('T')[0],
            titre: `${currentSubject?.nom || 'Matière'} - ${periodDef?.label || periodCode}`,
            statut: nextStatus || 'BROUILLON',
            observation: studentObservation,
            saisiLe: now,
            saisiParId: currentStaff?.id,
            saisiParNom: authorName,
            soumisLe: nextStatus === 'SOUMIS' ? now : undefined,
          } as Cote);
          created++;
        }
      }

      if (nextStatus) {
        const contextCotes = await LocalDatabaseService.getCotes({ classeId: selectedClassId, matiereId: selectedSubjectId });
        await Promise.all(
          contextCotes
            .filter(cote => !cote.evaluationId && activePeriodCodes.includes(cote.periode))
            .map(cote => LocalDatabaseService.updateCote(cote.id, {
              statut: nextStatus,
              soumisLe: nextStatus === 'SOUMIS' ? (cote.soumisLe || now) : cote.soumisLe,
              observation: remarksMap[cote.eleveId]?.trim() || cote.observation,
            }))
        );
      }

      // Si l'enseignant a utilisé une autorisation de modification accordée par un supérieur, la consommer et reverrouiller les notes
      if (isTeacherRole && approvedUnlockRequest && (corrected > 0 || deleted > 0)) {
        const nextReqs = unlockRequests.map(r =>
          r.id === approvedUnlockRequest.id ? { ...r, statut: 'CONSOMMEE' as const } : r
        );
        await saveUnlockRequestsList(nextReqs);
        setCorrectionMode(false);
        setCorrectionMotif('');
      } else if (isTeacherRole && created > 0) {
        setCorrectionMode(false);
        setCorrectionMotif('');
      }

      // Enregistrement dans le journal d'audit système
      if (created > 0 || corrected > 0 || deleted > 0 || nextStatus) {
        await LocalDatabaseService.addAuditEntry({
          userId: currentUser?.id,
          userNom: authorName,
          userRole: currentUser?.role,
          action: nextStatus === 'SOUMIS' ? 'SOUMISSION_NOTES' : (corrected > 0 ? 'MODIFICATION_NOTES' : 'SAISIE_NOTES'),
          module: 'PEDAGOGIE',
          entite: 'Cote',
          entiteId: `${selectedClassId}_${selectedSubjectId}`,
          details: {
            classeId: selectedClassId,
            classeNom: currentClassObj?.nom,
            matiereId: selectedSubjectId,
            matiereNom: currentSubject?.nom,
            created,
            corrected,
            deleted,
            statut: nextStatus || 'BROUILLON',
            isTeacherRole,
            consumedUnlockRequestId: approvedUnlockRequest?.id,
          },
        });
      }

      const parts = [
        created ? `${created} nouvelle(s) cote(s) enregistrée(s) et verrouillée(s)` : '',
        corrected ? `${corrected} correction(s) journalisée(s)` : '',
        deleted ? `${deleted} suppression(s)` : '',
      ].filter(Boolean);
      if (skippedLocked) {
        showToast('Cotes protégées conservées en brouillon', `${skippedLocked} modification(s) de cote(s) déjà enregistrée(s) restent dans votre brouillon en attente d'approbation de la Direction.`, 'warning', 5500);
      } else {
        clearCurrentDraft();
      }
      showToast(
        nextStatus === 'SOUMIS' ? 'Fiche soumise' : 'Cotes enregistrées et verrouillées',
        parts.length ? parts.join(' · ') : 'Aucune modification à enregistrer.',
        'success'
      );
      if (!skippedLocked) {
        setEditedScoreCells(new Set());
        setEditedRemarkStudents(new Set());
      }
      await loadData();
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3000);
    } catch (e) {
      console.error(e);
      alert('Erreur lors de la sauvegarde des cotes.');
    } finally {
      setSaving(false);
    }
  };

  // ── RACCOURCI CLAVIER GLOBAL : Ctrl+S / Cmd+S POUR ENREGISTRER INSTANTANÉMENT ──
  const handleSaveGradesRef = useRef(handleSaveGrades);
  handleSaveGradesRef.current = handleSaveGrades;

  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleSaveGradesRef.current();
      }
    };
    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, []);

  // ── WORKFLOW COTES → TITULAIRE → DIRECTEUR DES ÉTUDES ──
  const handleWorkflowAction = async (action: 'SOUMIS' | 'VALIDE_TITULAIRE' | 'REJETE_TITULAIRE' | 'VALIDE_DE' | 'REJETE_DE') => {
    if (!selectedClassId || selectedSubjectId === 'ALL') return alert('Veuillez choisir une classe et une matière.');

    const targetCotes = allCotes.filter(c =>
      c.classeId === selectedClassId &&
      c.matiereId === selectedSubjectId &&
      activePeriodCodes.includes(c.periode)
    );
    if (targetCotes.length === 0) return alert('Aucune cote enregistrée pour ce cours.');

    const now = new Date().toISOString();
    const updates: Partial<Cote> = { statut: action };
    if (action === 'SOUMIS') updates.soumisLe = now;
    if (action === 'VALIDE_TITULAIRE') {
      updates.valideTitulaireLe = now;
      updates.valideParTitulaireId = currentStaff?.id;
    }
    if (action === 'REJETE_TITULAIRE') {
      updates.commentaireValidation = `Rejeté par le titulaire le ${now}`;
    }
    if (action === 'VALIDE_DE') {
      updates.valideDELe = now;
      updates.valideParDEId = currentStaff?.id;
    }
    if (action === 'REJETE_DE') {
      updates.commentaireValidation = `Rejeté par le DE le ${now}`;
    }

    setSaving(true);
    try {
      for (const c of targetCotes) {
        await LocalDatabaseService.updateCote(c.id, updates);
      }
      await loadData();
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3000);
    } catch (e) {
      console.error(e);
      alert('Erreur lors du changement de statut.');
    } finally {
      setSaving(false);
    }
  };

  // ── BULLETINS : moyenne générale annuelle et classement par élève ──
  // Calcule le total général annuel (toutes disciplines confondues) et le
  // maximum correspondant pour un élève, à partir de toutes ses cotes de la
  // classe sélectionnée. Fonctionne pour tous les cycles (Maternelle en
  // trimestres, ou Primaire/CTEB/Humanités en semestres) puisqu'on se base
  // directement sur le maximum annuel déjà calculé par matière (Discipline.maxAnnuel).
  const ALL_KNOWN_PERIOD_CODES = useMemo(
    () => new Set([...PERIODS_MATERNELLE, ...PERIODS_DEFAULT].map(p => p.value)),
    []
  );
  const getAnnualSummaryForStudent = (studentId: string) => {
    const cotesEleve = allCotes.filter(c => c.eleveId === studentId && c.classeId === selectedClassId);
    const byMatiere = new Map<string, number>();
    cotesEleve.forEach(c => {
      if (!c.matiereId || !ALL_KNOWN_PERIOD_CODES.has(c.periode) || c.score === undefined) return;
      byMatiere.set(c.matiereId, (byMatiere.get(c.matiereId) || 0) + c.score);
    });

    let totalObtenu = 0;
    let totalMax = 0;
    let matieresNotees = 0;

    byMatiere.forEach((sumScore, matiereId) => {
      const subject = subjects.find(s => s.id === matiereId);
      const maxScore = subject?.maxScore || 20;
      const maxAnnuelMatiere = subject?.maxAnnuel || (isMaternelleCycle(subject?.cycleCode) ? maxScore * 3 : maxScore * 8);
      totalObtenu += sumScore;
      totalMax += maxAnnuelMatiere;
      matieresNotees++;
    });

    return { totalObtenu, totalMax, matieresNotees, pct: totalMax > 0 ? (totalObtenu / totalMax) * 100 : 0 };
  };

  // Classement de la classe (par pourcentage général décroissant)
  const bulletinRows = useMemo(() => {
    const rows = classStudents.map(st => ({ student: st, summary: getAnnualSummaryForStudent(st.id) }));
    const ranked = [...rows]
      .filter(r => r.summary.matieresNotees > 0)
      .sort((a, b) => b.summary.pct - a.summary.pct);
    const rankMap = new Map(ranked.map((r, i) => [r.student.id, i + 1]));
    return rows
      .map(r => ({ ...r, rang: rankMap.get(r.student.id) || null }))
      .sort((a, b) => (a.rang || 999) - (b.rang || 999));
  }, [classStudents, allCotes, subjects, selectedClassId]);

  const filteredBulletinRows = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return bulletinRows;
    return bulletinRows.filter(({ student }) =>
      `${student.nom} ${student.postnom || ''} ${student.prenom} ${student.registrationNumber || ''}`
        .toLowerCase()
        .includes(query)
    );
  }, [bulletinRows, searchQuery]);

  const bulletinStats = useMemo(() => {
    const completed = bulletinRows.filter(row => row.summary.matieresNotees > 0);
    const successful = completed.filter(row => row.summary.pct >= 50);
    return {
      total: bulletinRows.length,
      completed: completed.length,
      average: completed.length ? completed.reduce((sum, row) => sum + row.summary.pct, 0) / completed.length : 0,
      successRate: completed.length ? (successful.length / completed.length) * 100 : 0,
    };
  }, [bulletinRows]);

  // ── BARRE D'ÉTAT DES DROITS ET DE LA PROTECTION DES COTES ──
  const renderAccessBar = () => {
    if (selectedSubjectId === 'ALL') return null;
    const savedCount = savedCotesByKey.size;
    const isReadOnly = gradeAccess.level === 'READ' || gradeAccess.level === 'NONE';
    const tone = correctionMode
      ? { bg: 'rgba(245, 158, 11, 0.08)', border: 'rgba(245, 158, 11, 0.35)', text: 'text-amber-700 dark:text-amber-300' }
      : isReadOnly
      ? { bg: 'rgba(100, 116, 139, 0.08)', border: 'var(--border)', text: 'text-slate-600 dark:text-slate-300' }
      : { bg: 'var(--bg-surface)', border: 'var(--border)', text: 'text-slate-600 dark:text-slate-300' };

    return (
      <div className="divide-y" style={{ borderColor: 'var(--border)' }}>
        {/* Bannière Supérieur Hiérarchique : Demandes d'autorisation de modification en attente */}
        {isSupervisor && allPendingUnlockRequests.length > 0 && (
          <div className="px-3 py-2 bg-amber-500/10 text-amber-800 dark:text-amber-200 text-xs space-y-1.5">
            <div className="font-black flex items-center gap-1.5">
              <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0" />
              <span>
                {allPendingUnlockRequests.length} demande(s) d'autorisation de modification de points enregistrés soumise(s) par les enseignants :
              </span>
            </div>
            <div className="space-y-1">
              {allPendingUnlockRequests.map(req => (
                <div key={req.id} className="flex flex-wrap items-center justify-between gap-2 p-2 rounded border bg-white/70 dark:bg-slate-900/60" style={{ borderColor: 'var(--border)' }}>
                  <div className="min-w-0 space-y-1">
                    <div>
                      <span className="font-bold text-slate-900 dark:text-white">{req.teacherNom}</span>
                      <span className="mx-1.5 text-slate-400">·</span>
                      <span className="font-bold" style={{ color: 'var(--brand-600, #4f46e5)' }}>{req.matiereNom} ({req.classeNom})</span>
                      <span className="mx-1.5 text-slate-400">·</span>
                      <span className="italic text-slate-600 dark:text-slate-300">Motif : « {req.motif} »</span>
                    </div>
                    {req.proposedChanges && req.proposedChanges.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        {req.proposedChanges.map((ch, idx) => (
                          <span
                            key={`${ch.coteId}_${idx}`}
                            className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold rounded bg-amber-500/15 text-amber-800 dark:text-amber-200 border border-amber-500/30"
                          >
                            <span>{ch.eleveNom} ({ch.periodCode}) :</span>
                            <span className="line-through opacity-70">{ch.oldScore}</span>
                            <span>→</span>
                            <span className="text-emerald-700 dark:text-emerald-300 font-black">{ch.newScore}/{ch.maxScore}</span>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedClassId(req.classeId);
                        setSelectedSubjectId(req.matiereId);
                      }}
                      className="px-2 py-1 border text-[10px] font-bold hover:bg-slate-500/10 cursor-pointer"
                      style={{ borderColor: 'var(--border)', color: 'var(--text-primary)' }}
                    >
                      Voir la fiche
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDecideUnlockRequest(req.id, 'AUTORISEE')}
                      className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-black cursor-pointer flex items-center gap-1"
                    >
                      <Unlock className="w-3 h-3" /> {req.proposedChanges?.length ? 'Approuver & Appliquer' : 'Autoriser la modification'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDecideUnlockRequest(req.id, 'REFUSEE')}
                      className="px-2 py-1 bg-rose-600 hover:bg-rose-700 text-white text-[10px] font-bold cursor-pointer"
                    >
                      Refuser
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div
          className={`px-3 py-1.5 border-b flex flex-wrap items-center justify-between gap-2 text-[11px] ${tone.text}`}
          style={{ background: tone.bg, borderColor: tone.border }}
        >
          <div className="flex items-center gap-3 min-w-0 flex-wrap">
            <span className="inline-flex items-center gap-1.5 font-bold">
              {isReadOnly ? <Eye className="w-3.5 h-3.5" /> : correctionMode ? <ShieldAlert className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
              {isReadOnly
                ? 'Consultation uniquement'
                : correctionMode
                ? `Mode correction — motif : « ${correctionMotif} »`
                : gradeAccess.canEnterNew
                ? 'Saisie ouverte · toute cote enregistrée est immédiatement verrouillée'
                : 'Saisie fermée'}
            </span>
            {gradeAccess.reason && !correctionMode && (
              <span className="text-slate-500 dark:text-slate-400 truncate">{gradeAccess.reason}</span>
            )}
            <span className="inline-flex items-center gap-3 text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 border bg-slate-100 dark:bg-slate-800" style={{ borderColor: 'var(--border)' }} />{savedCount} enregistrée(s)</span>
              {editedScoreCells.size > 0 && (
                <span className="inline-flex items-center gap-1.5 font-bold text-amber-600 dark:text-amber-400">
                  <span className="w-2.5 h-2.5 border border-amber-400 bg-amber-50 dark:bg-amber-950/40" />
                  <span>
                    {editedScoreCells.size} en brouillon{draftSavedAt ? ` (auto-sauvé à ${draftSavedAt})` : ''}
                  </span>
                </span>
              )}
              {draftSavedAt && (
                <button
                  type="button"
                  onClick={() => {
                    clearCurrentDraft();
                    loadData();
                  }}
                  className="text-[10px] underline text-slate-500 hover:text-rose-600 cursor-pointer"
                  title="Annuler les notes en brouillon et recharger les cotes officielles"
                >
                  Effacer brouillon
                </button>
              )}
              {autoCellKeys.size > 0 && (
                <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 border bg-sky-50 dark:bg-sky-950/40" style={{ borderColor: 'var(--border)' }} />{autoCellKeys.size} calculée(s)</span>
              )}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {/* Si enseignant avec cotes enregistrées mais sans autorisation du supérieur */}
            {isTeacherRole && isSubjectOwner && savedCount > 0 && !gradeAccess.canCorrectSaved && (
              pendingUnlockRequest ? (
                <span className="px-2.5 py-1 border border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300 font-bold flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5" />
                  {pendingUnlockRequest.proposedChanges?.length
                    ? `${pendingUnlockRequest.proposedChanges.length} modif(s) en brouillon en attente d'approbation`
                    : 'Autorisation de modification en attente (Direction)'}
                </span>
              ) : draftProposalMode ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={requestCorrectionMode}
                    disabled={pendingDraftProposedChanges.length === 0}
                    className="px-2.5 py-1 bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white font-black flex items-center gap-1.5 cursor-pointer"
                  >
                    <ShieldAlert className="w-3.5 h-3.5" />
                    Soumettre ({pendingDraftProposedChanges.length}) pour approbation
                  </button>
                  <button
                    type="button"
                    onClick={() => setDraftProposalMode(false)}
                    className="px-2 py-1 border font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-500/10 cursor-pointer"
                    style={{ borderColor: 'var(--border)' }}
                  >
                    Terminer
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setDraftProposalMode(true);
                    showToast(
                      'Mode brouillon de modification activé',
                      'Modifiez les cotes souhaitées dans le tableau (elles restent en brouillon), puis cliquez sur « Soumettre pour approbation ».',
                      'info',
                      5000
                    );
                  }}
                  className="px-2.5 py-1 border font-bold flex items-center gap-1.5 cursor-pointer transition-colors hover:bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/40"
                  title="Modifiez les cotes en brouillon puis soumettez-les pour approbation à la Direction"
                >
                  <Lock className="w-3.5 h-3.5" />
                  Modifier en brouillon (Approbation Direction)
                </button>
              )
            )}

            {/* Si superviseur OU enseignant ayant obtenu l'autorisation de son supérieur */}
            {gradeAccess.canCorrectSaved && savedCount > 0 && (
              <button
                type="button"
                onClick={requestCorrectionMode}
                className={`px-2.5 py-1 border font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                  correctionMode
                    ? 'bg-amber-600 border-amber-600 text-white hover:bg-amber-700'
                    : isTeacherRole
                    ? 'bg-emerald-600 border-emerald-600 text-white hover:bg-emerald-700'
                    : 'hover:bg-slate-500/10'
                }`}
                style={correctionMode || isTeacherRole ? undefined : { borderColor: 'var(--border)', color: 'var(--text-primary)', background: 'var(--bg-surface)' }}
                title={correctionMode ? 'Reverrouiller les cotes enregistrées' : 'Déverrouiller les cotes enregistrées avec un motif (journalisé)'}
              >
                {correctionMode ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                {correctionMode
                  ? 'Terminer la correction'
                  : isTeacherRole
                  ? 'Activer la modification autorisée par la Direction'
                  : 'Corriger des cotes enregistrées'}
              </button>
            )}
          </div>
        </div>
      </div>
    );
  };

  // ── RENDU DE LA TABLE DE COTES (RÉUTILISABLE NORMAL & PLEIN ÉCRAN) ──
  const renderGradeTable = (studentsList: Eleve[], isFullscreen: boolean = false, pageStartIndex: number = 0) => {
    const isCompact = isFullscreen && rowDensity === 'compact';
    const thPadding = isCompact ? 'py-1 px-1.5 text-[9px]' : 'p-2 text-[10px]';
    const tdPadding = isCompact ? 'py-1 px-1.5 text-[11px]' : 'p-2';
    const avatarSize = isCompact ? 'w-5 h-5 text-[9px]' : 'w-7 h-7 text-xs';

    const maxCols = isMaternelle ? 3 : 6;
    const maxRows = studentsList.length;

    // Navigation 2D au clavier entre cellules (Enter = bas / élève suivant, Shift+Enter / Haut = élève précédent, Tab / Droite = colonne suivante)
    const navigateGradeCell = (
      currentRow: number,
      currentCol: number,
      dRow: number,
      dCol: number
    ) => {
      let targetRow = currentRow + dRow;
      let targetCol = currentCol + dCol;

      // Si on descend avec Entrée et qu'on atteint la fin des élèves, passer automatiquement à la période suivante au 1er élève
      if (dRow > 0 && targetRow >= maxRows && targetCol + 1 < maxCols) {
        targetRow = 0;
        targetCol = targetCol + 1;
      } else if (dRow < 0 && targetRow < 0 && targetCol > 0) {
        targetRow = maxRows - 1;
        targetCol = targetCol - 1;
      }

      targetRow = Math.max(0, Math.min(maxRows - 1, targetRow));
      targetCol = Math.max(0, Math.min(maxCols - 1, targetCol));

      const scopePrefix = isFullscreen ? 'fullscreen' : 'normal';
      const findCell = (r: number, c: number) =>
        document.querySelector<HTMLInputElement>(`input[data-grade-cell="${scopePrefix}"][data-row="${r}"][data-col="${c}"]`);
      let targetEl = findCell(targetRow, targetCol);

      // Sauter les cellules verrouillées (cotes enregistrées, périodes fermées, lecture seule)
      let guard = maxRows * maxCols;
      while (targetEl && targetEl.dataset.locked === 'true' && guard-- > 0) {
        const stepRow = dRow !== 0 ? Math.sign(dRow) : 0;
        const stepCol = dCol !== 0 ? Math.sign(dCol) : 0;
        let nr = targetRow + stepRow;
        let nc = targetCol + stepCol;
        if (stepRow > 0 && nr >= maxRows) { nr = 0; nc = targetCol + 1; }
        if (stepRow < 0 && nr < 0) { nr = maxRows - 1; nc = targetCol - 1; }
        if (stepCol > 0 && nc >= maxCols) { nc = 0; nr = targetRow + 1; }
        if (stepCol < 0 && nc < 0) { nc = maxCols - 1; nr = targetRow - 1; }
        if (nr < 0 || nr >= maxRows || nc < 0 || nc >= maxCols) { targetEl = null; break; }
        targetRow = nr;
        targetCol = nc;
        targetEl = findCell(targetRow, targetCol);
      }

      if (targetEl && !targetEl.disabled && targetEl.dataset.locked !== 'true') {
        targetEl.focus();
        targetEl.select();
      }
    };

    return (
      <div className={`overflow-x-auto ${isFullscreen ? 'flex-1 h-full' : 'max-h-[62vh]'}`}>
        <table className="w-full text-left border-collapse">
          <thead className="sticky top-0 z-20 shadow-xs">
            {isMaternelle ? (
              <tr className={`border-b ${thPadding} font-semibold uppercase text-slate-500`} style={{ borderColor: 'var(--border)', background: 'var(--bg-sunken)' }}>
                <th className={`${thPadding} w-10 text-center align-bottom`}>N°</th>
                <th className={`${thPadding} min-w-[200px] align-bottom`}>Élève (Nom &amp; Prénoms)</th>
                <th className={`${thPadding} w-20 text-center border-x bg-indigo-500/10 text-indigo-700 dark:text-indigo-300`} style={{ borderColor: 'var(--border)' }}>T1 <span className="font-mono text-slate-400">/{maxScoreForPeriod('T1')}</span></th>
                <th className={`${thPadding} w-20 text-center bg-indigo-500/10 text-indigo-700 dark:text-indigo-300`}>T2 <span className="font-mono text-slate-400">/{maxScoreForPeriod('T2')}</span></th>
                <th className={`${thPadding} w-20 text-center bg-indigo-500/10 text-indigo-700 dark:text-indigo-300`}>T3 <span className="font-mono text-slate-400">/{maxScoreForPeriod('T3')}</span></th>
                <th className={`${thPadding} w-16 text-center align-bottom bg-emerald-500/20 text-emerald-800 dark:text-emerald-200`}>T.GE</th>
                <th className={`${thPadding} w-24 text-center align-bottom`}>Mention</th>
                <th className={`${thPadding} min-w-[140px] align-bottom`}>Observations</th>
              </tr>
            ) : (
            <>
              <tr className={`border-b ${thPadding} font-semibold uppercase text-slate-500`} style={{ borderColor: 'var(--border)', background: 'var(--bg-sunken)' }}>
                <th rowSpan={2} className={`${thPadding} w-10 text-center align-bottom`}>N°</th>
                <th rowSpan={2} className={`${thPadding} min-w-[200px] align-bottom`}>Élève (Nom &amp; Prénoms)</th>
                <th colSpan={3} className={`${thPadding} text-center border-x bg-indigo-500/10 text-indigo-700 dark:text-indigo-300`} style={{ borderColor: 'var(--border)' }}>1er Semestre</th>
                <th rowSpan={2} className={`${thPadding} w-16 text-center align-bottom bg-indigo-500/20 text-indigo-800 dark:text-indigo-200`}>T.S1</th>
                <th colSpan={3} className={`${thPadding} text-center border-x bg-violet-500/10 text-violet-700 dark:text-violet-300`} style={{ borderColor: 'var(--border)' }}>2ème Semestre</th>
                <th rowSpan={2} className={`${thPadding} w-16 text-center align-bottom bg-violet-500/20 text-violet-800 dark:text-violet-200`}>T.S2</th>
                <th rowSpan={2} className={`${thPadding} w-16 text-center align-bottom bg-emerald-500/20 text-emerald-800 dark:text-emerald-200`}>T.GE</th>
                <th rowSpan={2} className={`${thPadding} w-24 text-center align-bottom`}>Mention</th>
                <th rowSpan={2} className={`${thPadding} min-w-[140px] align-bottom`}>Observations</th>
              </tr>
              <tr className={`border-b ${thPadding} font-semibold uppercase text-slate-500`} style={{ borderColor: 'var(--border)', background: 'var(--bg-sunken)' }}>
                <th className={`${thPadding} w-16 text-center border-x`} style={{ borderColor: 'var(--border)' }}>P1 <span className="font-mono text-slate-400">/{maxScoreForPeriod('P1')}</span></th>
                <th className={`${thPadding} w-16 text-center`}>P2 <span className="font-mono text-slate-400">/{maxScoreForPeriod('P2')}</span></th>
                <th className={`${thPadding} w-16 text-center`}>Exam <span className="font-mono text-slate-400">/{maxScoreForPeriod('EX1')}</span></th>
                <th className={`${thPadding} w-16 text-center border-x`} style={{ borderColor: 'var(--border)' }}>P3 <span className="font-mono text-slate-400">/{maxScoreForPeriod('P3')}</span></th>
                <th className={`${thPadding} w-16 text-center`}>P4 <span className="font-mono text-slate-400">/{maxScoreForPeriod('P4')}</span></th>
                <th className={`${thPadding} w-16 text-center`}>Exam <span className="font-mono text-slate-400">/{maxScoreForPeriod('EX2')}</span></th>
              </tr>
            </>
            )}
          </thead>
          <tbody className={`divide-y ${isCompact ? 'text-[11px]' : 'text-xs'} font-medium`} style={{ borderColor: 'var(--border)' }}>
            {studentsList.length === 0 ? (
              <tr>
                <td colSpan={12} className="p-12 text-center text-slate-400">
                  Aucun élève trouvé pour la salle et le filtre sélectionnés.
                </td>
              </tr>
            ) : (
              studentsList.map((student, index) => {
                const totals = getStudentTotals(student.id);
                const pct = maxAnnuel > 0 && totals.tge !== undefined ? (totals.tge / maxAnnuel) * 100 : 0;
                const mention = totals.tge !== undefined ? getMention(pct) : null;
                const absoluteIndex = pageStartIndex + index + 1;

                const renderScoreCell = (
                  periodCode: string,
                  value: number | undefined,
                  rowIndex: number,
                  colIndex: number,
                  borderX?: boolean
                ) => {
                  const cellKey = `${periodCode}:${student.id}`;
                  const cellState = getCellState(periodCode, student.id);
                  const saved = savedCotesByKey.get(cellKey);
                  const isEdited = editedScoreCells.has(cellKey);
                  const max = maxScoreForPeriod(periodCode);
                  const isFailing = value !== undefined && max > 0 && value < max / 2;
                  const locked = cellState !== 'editable';
                  const cellTitle =
                    cellState === 'locked' && saved
                      ? `Cote enregistrée${saved.saisiParNom ? ` par ${saved.saisiParNom}` : ''}${saved.dateCote ? ` le ${new Date(saved.dateCote).toLocaleDateString('fr-CD')}` : ''} — verrouillée.${gradeAccess.canCorrectSaved ? ' Activez le mode correction pour la modifier.' : ''}${saved.historique?.length ? ` (${saved.historique.length} correction(s))` : ''}`
                      : cellState === 'auto'
                      ? 'Cote calculée automatiquement à partir des évaluations validées.'
                      : cellState === 'closed'
                      ? periodStartDates[periodCode]
                        ? `Saisie disponible à partir du ${periodStartDates[periodCode]!.toLocaleDateString('fr-CD')}`
                        : 'Période non encore ouverte.'
                      : cellState === 'readonly'
                      ? gradeAccess.reason || 'Lecture seule.'
                      : `Saisir une cote sur ${max}`;

                  return (
                    <td className={`${isCompact ? 'p-0.5' : 'p-1'} text-center ${borderX ? 'border-x' : ''}`} style={borderX ? { borderColor: 'var(--border)' } : undefined}>
                      <div className="relative inline-flex">
                        <GradeCellInput
                          value={value}
                          max={max}
                          onCommit={v => handleScoreInput(periodCode, student.id, v)}
                          locked={locked}
                          tabIndex={locked ? -1 : 0}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              navigateGradeCell(rowIndex, colIndex, e.shiftKey ? -1 : 1, 0);
                            } else if (e.key === 'ArrowDown') {
                              e.preventDefault();
                              navigateGradeCell(rowIndex, colIndex, 1, 0);
                            } else if (e.key === 'ArrowUp') {
                              e.preventDefault();
                              navigateGradeCell(rowIndex, colIndex, -1, 0);
                            } else if (e.key === 'Tab') {
                              e.preventDefault();
                              navigateGradeCell(rowIndex, colIndex, 0, e.shiftKey ? -1 : 1);
                            } else if (e.key === 'ArrowRight' && e.currentTarget.selectionStart === e.currentTarget.value.length) {
                              e.preventDefault();
                              navigateGradeCell(rowIndex, colIndex, 0, 1);
                            } else if (e.key === 'ArrowLeft' && e.currentTarget.selectionStart === 0) {
                              e.preventDefault();
                              navigateGradeCell(rowIndex, colIndex, 0, -1);
                            } else if (e.key === 'Escape' && isFullscreen) {
                              setIsTableFullscreen(false);
                            }
                          }}
                          title={cellTitle}
                          placeholder={cellState === 'editable' ? '–' : ''}
                          data-grade-cell={isFullscreen ? 'fullscreen' : 'normal'}
                          data-row={rowIndex}
                          data-col={colIndex}
                          data-locked={locked ? 'true' : 'false'}
                          className={`${isCompact ? 'w-12 h-6.5 py-0.5 text-[11px]' : 'w-14 h-7 py-1 text-xs'} text-center rounded-none border font-semibold font-mono focus:outline-none focus:ring-1 focus:ring-indigo-500 focus:border-indigo-500 transition-colors ${
                            cellState === 'editable'
                              ? isEdited
                                ? 'bg-amber-50 dark:bg-amber-950/30 border-amber-400'
                                : 'bg-white dark:bg-slate-900'
                              : cellState === 'locked'
                              ? 'bg-slate-50 dark:bg-slate-800/60 cursor-default'
                              : cellState === 'auto'
                              ? 'bg-sky-50 dark:bg-sky-950/30 cursor-default'
                              : 'bg-slate-100 dark:bg-slate-800 opacity-50 cursor-not-allowed'
                          } ${isFailing ? '!text-rose-600 dark:!text-rose-400' : ''}`}
                          style={{ borderColor: cellState === 'editable' && isEdited ? undefined : 'var(--border)', color: 'var(--text-primary)' }}
                        />
                        {cellState === 'locked' && value !== undefined && (
                          <Lock className="w-2.5 h-2.5 absolute -top-1 -right-1 text-slate-400 bg-[var(--bg-surface)] pointer-events-none" aria-hidden />
                        )}
                        {saved?.historique?.length ? (
                          <span className="absolute -bottom-1 -right-1 w-1.5 h-1.5 bg-amber-500 pointer-events-none" aria-label="Cote corrigée" />
                        ) : null}
                      </div>
                    </td>
                  );
                };

                return (
                  <tr key={student.id} className="hover:bg-slate-500/5 transition-colors">
                    {/* N° */}
                    <td className={`${tdPadding} text-center font-mono font-bold text-slate-400`}>{absoluteIndex}</td>

                    {/* NOM & PRÉNOMS */}
                    <td className={`${tdPadding} font-bold ${isFullscreen ? 'sticky left-0 bg-white dark:bg-slate-950 z-10 border-r shadow-xs' : ''}`} style={{ color: 'var(--text-primary)', borderColor: 'var(--border)' }}>
                      <div className="flex items-center gap-2">
                        <div className={`${avatarSize} rounded-none bg-indigo-600/15 text-indigo-600 dark:text-indigo-400 font-semibold flex items-center justify-center shrink-0`}>
                          {student.prenom[0]}{student.nom[0]}
                        </div>
                        <div className="truncate">
                          <div>{student.nom} {student.postnom} {student.prenom}</div>
                          <div className="text-[10px] text-slate-400 font-mono">{student.registrationNumber}</div>
                        </div>
                      </div>
                    </td>

                    {isMaternelle ? (
                      <>
                        {renderScoreCell('T1', (totals as any).t1, index, 0, true)}
                        {renderScoreCell('T2', (totals as any).t2, index, 1)}
                        {renderScoreCell('T3', (totals as any).t3, index, 2)}
                      </>
                    ) : (
                      <>
                        {/* SEMESTRE 1 : P1, P2, EX1 */}
                        {renderScoreCell('P1', (totals as any).p1, index, 0, true)}
                        {renderScoreCell('P2', (totals as any).p2, index, 1)}
                        {renderScoreCell('EX1', (totals as any).ex1, index, 2)}

                        {/* T.S1 */}
                        <td className="p-2 text-center font-mono font-semibold bg-indigo-500/5 text-indigo-700 dark:text-indigo-300">
                          {(totals as any).ts1 !== undefined ? (totals as any).ts1.toFixed(1) : '-'}
                        </td>

                        {/* SEMESTRE 2 : P3, P4, EX2 */}
                        {renderScoreCell('P3', (totals as any).p3, index, 3, true)}
                        {renderScoreCell('P4', (totals as any).p4, index, 4)}
                        {renderScoreCell('EX2', (totals as any).ex2, index, 5)}

                        {/* T.S2 */}
                        <td className="p-2 text-center font-mono font-semibold bg-violet-500/5 text-violet-700 dark:text-violet-300">
                          {(totals as any).ts2 !== undefined ? (totals as any).ts2.toFixed(1) : '-'}
                        </td>
                      </>
                    )}

                    {/* T.GE */}
                    <td className="p-2 text-center font-mono font-semibold bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
                      {totals.tge !== undefined ? totals.tge.toFixed(1) : '-'}
                    </td>

                    {/* MENTION */}
                    <td className="p-2 text-center">
                      {mention ? (
                        <span className={`px-2 py-0.5 rounded-none text-[9px] font-semibold border ${mention.color}`}>
                          {mention.code}
                        </span>
                      ) : (
                        <span className="text-[10px] text-slate-400 italic">-</span>
                      )}
                    </td>

                    {/* REMARQUES */}
                    <td className="p-1">
                      <input
                        type="text"
                        placeholder={gradeAccess.canEnterNew || correctionMode ? 'Observation...' : ''}
                        value={remarksMap[student.id] || ''}
                        readOnly={!(gradeAccess.canEnterNew || (correctionMode && gradeAccess.canCorrectSaved))}
                        onChange={(e) => {
                          const val = e.target.value;
                          setRemarksMap(prev => ({ ...prev, [student.id]: val }));
                          setEditedRemarkStudents(prev => new Set(prev).add(student.id));
                        }}
                        className="w-full px-2 py-1 rounded-none border text-xs bg-slate-500/10 focus:outline-none read-only:opacity-60 read-only:cursor-default"
                        style={{ borderColor: 'var(--border)', color: 'var(--text-primary)' }}
                      />
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    );
  };

  return (
    <div className="space-y-4 animate-fade-in">
      {/* BARRE EN-TÊTE DU MODULE */}
      <div
        className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 sm:p-4 rounded-none border shadow-xs"
        style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}
      >
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-none bg-indigo-600/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center border border-indigo-500/20 shrink-0">
            <Calculator className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base sm:text-lg font-semibold tracking-tight" style={{ color: 'var(--text-primary)' }}>
              Cotes, Grilles & Bulletins EPST RDC
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Sélection en cascade (Cycle → Classe → Salle → Cours → Épreuve) & Calculs automatiques
            </p>
          </div>
        </div>

        {/* SWAP ONGLET */}
        <div className="grid grid-cols-2 gap-1 rounded-none p-1 min-w-full sm:min-w-[340px]" style={{ background: 'var(--bg-sunken)' }}>
          <button
            onClick={() => setActiveTab('matrix')}
            className={`min-h-9 px-3 rounded-none text-xs font-semibold transition-all duration-200 flex items-center justify-center gap-2 cursor-pointer ${
              activeTab === 'matrix' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-500 hover:bg-indigo-500/10 hover:text-indigo-600'
            }`}
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span className="text-left leading-tight">Saisir les cotes</span>
          </button>
          <button
            onClick={() => setActiveTab('bulletins')}
            className={`min-h-9 px-3 rounded-none text-xs font-semibold transition-all duration-200 flex items-center justify-center gap-2 cursor-pointer ${
              activeTab === 'bulletins' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-500 hover:bg-indigo-500/10 hover:text-indigo-600'
            }`}
          >
            <Award className="w-3.5 h-3.5" />
            <span className="text-left leading-tight">Consulter les bulletins</span>
          </button>
        </div>
      </div>

      {activeTab === 'matrix' && (
        <div className="space-y-3.5">
          {/* GESTION INTELLIGENTE DE L'ESPACE : BANDEAU COMPACT OU PANNEAU COMPLET */}
          {isFilterCollapsed ? (
            /* BANDEAU DE COMMANDE ULTRA-COMPACT (GAIN D'ESPACE DE >200PX) */
            <div
              className="p-2 sm:p-2.5 rounded-none border shadow-xs flex flex-wrap items-center justify-between gap-2.5"
              style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}
            >
              {/* Gauche : Bouton Déplier + Badges de contexte actif */}
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  onClick={() => setIsFilterCollapsed(false)}
                  className="px-2.5 py-1 text-xs font-semibold rounded-none bg-indigo-600/10 hover:bg-indigo-600/20 text-indigo-600 dark:text-indigo-400 border border-indigo-500/30 flex items-center gap-1 cursor-pointer transition-colors"
                  title="Déplier tous les sélecteurs de filtre en cascade"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>Filtres</span>
                  <ChevronDown className="w-3 h-3 ml-0.5" />
                </button>

                <div className="flex items-center gap-1.5 text-xs font-semibold">
                  <span className="px-2 py-0.5 rounded-none bg-slate-500/10 text-slate-700 dark:text-slate-300 border" style={{ borderColor: 'var(--border)' }}>
                    {currentClassObj?.nom || 'Classe non choisie'}
                  </span>
                  {selectedSalle !== 'ALL' && (
                    <span className="px-2 py-0.5 rounded-none bg-slate-500/10 text-slate-700 dark:text-slate-300 border" style={{ borderColor: 'var(--border)' }}>
                      Salle: {selectedSalle}
                    </span>
                  )}
                  <span className="px-2 py-0.5 rounded-none bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border border-indigo-500/20 font-bold truncate max-w-[240px]">
                    {currentSubject ? `${currentSubject.nom} (${maxAnnuel} pts)` : 'Aucun cours'}
                  </span>
                </div>
              </div>

              {/* Milieu : Recherche rapide en ligne (fluide plein conteneur) */}
              <div className="relative flex-1 min-w-[180px] max-w-md">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Recherche élève..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-8 pr-7 py-1 rounded-none border text-xs focus:outline-none focus:border-indigo-500 font-medium transition-colors"
                  style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
                />
                {searchQuery && (
                  <button
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>

              {/* Indicateurs inline compacts */}
              <div className="hidden lg:flex items-center gap-2 text-xs font-mono">
                <span className="px-2 py-0.5 rounded-none bg-slate-500/10 text-slate-600 dark:text-slate-300 border" style={{ borderColor: 'var(--border)' }}>
                  Cotés: <strong className="text-indigo-600 dark:text-indigo-400">{stats.ratedCount}/{stats.totalCount}</strong>
                </span>
                <span className="px-2 py-0.5 rounded-none bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20">
                  Moy: <strong>{stats.average}/{maxAnnuel}</strong>
                </span>
                <span className="px-2 py-0.5 rounded-none bg-purple-500/10 text-purple-700 dark:text-purple-300 border border-purple-500/20">
                  Réussite: <strong>{stats.successRate}%</strong>
                </span>
              </div>

              {/* Droite : Actions rapides & Plein écran */}
              <div className="flex items-center gap-2">
                {workflowStatus && (
                  <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-none border ${
                    workflowStatus === 'VALIDE_DE' ? 'bg-emerald-500/15 text-emerald-700 border-emerald-500/30' :
                    workflowStatus === 'VALIDE_TITULAIRE' ? 'bg-indigo-500/15 text-indigo-700 border-indigo-500/30' :
                    workflowStatus === 'SOUMIS' ? 'bg-amber-500/15 text-amber-700 border-amber-500/30' :
                    workflowStatus?.startsWith('REJETE') ? 'bg-rose-500/15 text-rose-700 border-rose-500/30' :
                    'bg-slate-500/15 text-slate-700 border-slate-500/30'
                  }`}>
                    {statusLabel[workflowStatus] || workflowStatus}
                  </span>
                )}

                <button
                  onClick={() => setPrintableModalOpen(true)}
                  disabled={selectedSubjectId === 'ALL'}
                  className="px-2.5 py-1 rounded-none bg-slate-700 hover:bg-slate-600 text-white font-bold text-xs flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                  title="Fiche de cotation imprimable (PDF)"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">PDF</span>
                </button>

                <button
                  onClick={() => handleSaveGrades()}
                  disabled={saving || selectedSubjectId === 'ALL' || !(gradeAccess.canEnterNew || (correctionMode && gradeAccess.canCorrectSaved)) || (!hasOpenPeriods && !correctionMode)}
                  className={`px-3 py-1 rounded-none text-white font-bold text-xs shadow-xs flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                    saveSuccess ? 'bg-emerald-600' : 'bg-indigo-600 hover:bg-indigo-500'
                  }`}
                >
                  {saving ? (
                    <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  ) : saveSuccess ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Enregistré</span>
                    </>
                  ) : (
                    <>
                      <Save className="w-3.5 h-3.5" />
                      <span>Enregistrer</span>
                    </>
                  )}
                </button>

                <button
                  onClick={() => setIsTableFullscreen(true)}
                  className="px-2.5 py-1 rounded-none bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 transition-all shadow-xs cursor-pointer"
                  title="Ouvrir la fiche de cotation en plein écran séparé (Focus Saisie)"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                  <span>Plein Écran</span>
                </button>
              </div>
            </div>
          ) : (
            /* PANNEAU DE SÉLECTION EN CASCADE COMPLET DÉPLIÉ */
            <div
              className="p-3.5 sm:p-4 rounded-none border space-y-3.5 shadow-xs"
              style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}
            >
              <div className="flex items-center justify-between border-b pb-2.5" style={{ borderColor: 'var(--border)' }}>
                <div className="flex items-center gap-2 text-indigo-600 dark:text-indigo-400 font-semibold text-xs uppercase tracking-wider">
                  <Filter className="w-3.5 h-3.5" />
                  <span>Sélection en Cascade par Étapes (Cycle → Classe → Salle → Cours → Épreuve)</span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setIsFilterCollapsed(true)}
                    className="px-2.5 py-1 rounded-none border text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer hover:bg-slate-500/10 text-slate-600 dark:text-slate-300"
                    style={{ borderColor: 'var(--border)' }}
                    title="Réduire les filtres pour agrandir la hauteur du tableau"
                  >
                    <ChevronUp className="w-3.5 h-3.5" />
                    <span>Réduire les filtres (Gain d'espace)</span>
                  </button>
                  <button
                    onClick={() => setEpreuvesModalOpen(true)}
                    className="px-2.5 py-1 rounded-none bg-indigo-600/10 hover:bg-indigo-600/20 text-indigo-600 dark:text-indigo-300 text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer border border-indigo-500/20"
                  >
                    <Plus className="w-3.5 h-3.5" /> Gérer les Épreuves / Examens
                  </button>
                </div>
              </div>

              {/* SÉLECTEURS EN CASCADE EN GRILLE RESPONSIVE */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                {/* 1. CYCLE */}
                <div>
                  <label className="text-[11px] font-bold text-slate-500 mb-1 flex items-center gap-1">
                    <span className="w-3.5 h-3.5 rounded-none bg-indigo-600 text-white text-[9px] flex items-center justify-center font-semibold">1</span>
                    Cycle Scolaire
                  </label>
                  <CustomSelect
                    value={selectedCycle}
                    onChange={(v) => setSelectedCycle(v)}
                    options={availableCycleOptions}
                  />
                </div>

                {/* 2. CLASSE / PROMOTION */}
                <div>
                  <label className="text-[11px] font-bold text-slate-500 mb-1 flex items-center gap-1">
                    <span className="w-3.5 h-3.5 rounded-none bg-indigo-600 text-white text-[9px] flex items-center justify-center font-semibold">2</span>
                    Classe / Promotion
                  </label>
                  <CustomSelect
                    value={selectedClassId}
                    onChange={(v) => guardedSetClassId(v)}
                    options={formatClassSelectOptions(filteredClasses)}
                    placeholder="Sélectionner une classe..."
                  />
                </div>

                {/* 3. SALLE PHYSIQUE / LOCAL */}
                <div>
                  <label className="text-[11px] font-bold text-slate-500 mb-1 flex items-center gap-1">
                    <span className="w-3.5 h-3.5 rounded-none bg-indigo-600 text-white text-[9px] flex items-center justify-center font-semibold">3</span>
                    Salle / Local
                  </label>
                  <CustomSelect
                    value={selectedSalle}
                    onChange={(v) => setSelectedSalle(v)}
                    options={salleOptions}
                  />
                </div>

                {/* 3b. OPTION (obligatoire pour les Humanités) */}
                {getClassCycle(currentClassObj) === CYCLE_HUMANITES && (
                  <div>
                    <label className="text-[11px] font-bold text-slate-500 mb-1 flex items-center gap-1">
                      <span className="w-3.5 h-3.5 rounded-none bg-rose-500 text-white text-[9px] flex items-center justify-center font-semibold">3b</span>
                      Option / Section
                    </label>
                    <CustomSelect
                      value={selectedClassOption}
                      onChange={(v) => {
                        if (v) {
                          setSelectedClassOption(v);
                          handleClassOptionChange(v);
                        }
                      }}
                      options={[
                        { value: '', label: '— Choisir une option —' },
                        ...getAllowedOptionsForClass(currentClassObj, classes, isTeacherUser ? currentStaff : null)
                      ]}
                      placeholder="Sélectionner l'option..."
                    />
                    {!selectedClassOption && (
                      <p className="text-[10px] text-rose-500 mt-1">Choisir une option pour voir les cours.</p>
                    )}
                  </div>
                )}

                {/* 4. COURS / MATIÈRE */}
                <div>
                  <label className="text-[11px] font-bold text-slate-500 mb-1 flex items-center gap-1">
                    <span className="w-3.5 h-3.5 rounded-none bg-indigo-600 text-white text-[9px] flex items-center justify-center font-semibold">4</span>
                    Cours / Discipline ({availableSubjects.length})
                  </label>
                  <CustomSelect
                    value={selectedSubjectId}
                    onChange={(v) => guardedSetSubjectId(v)}
                    options={[
                      { value: 'ALL', label: 'Sélectionner un cours...' },
                      ...formatSubjectSelectOptions(availableSubjects)
                    ]}
                  />
                </div>
              </div>

              {/* BARRE D'ACTIONS ET RECHERCHE ÉLÈVE STYLISÉE */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2.5 border-t" style={{ borderColor: 'var(--border)' }}>
                <div className="flex items-center gap-3 flex-1 min-w-[260px]">
                  <div className="relative flex-1 min-w-[200px]">
                    <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
                    <input
                      type="text"
                      placeholder="Recherche élève (Nom, matricule)..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full pl-9 pr-8 py-1.5 rounded-none border text-xs bg-slate-500/10 focus:outline-none focus:border-indigo-500 font-medium"
                      style={{ borderColor: 'var(--border)', color: 'var(--text-primary)' }}
                    />
                    {searchQuery && (
                      <button
                        onClick={() => setSearchQuery('')}
                        className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>

                  <div className="text-xs font-bold text-indigo-600 dark:text-indigo-400 bg-indigo-500/10 px-3 py-1.5 rounded-none border border-indigo-500/20 shrink-0 hidden sm:block">
                    <span>Total Général Annuel Max: </span>
                    <strong className="font-mono text-sm">{maxAnnuel} pts</strong>
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  {workflowStatus && (
                    <span className={`text-[10px] font-semibold px-2.5 py-1 rounded-none border ${
                      workflowStatus === 'VALIDE_DE' ? 'bg-emerald-500/15 text-emerald-700 border-emerald-500/30' :
                      workflowStatus === 'VALIDE_TITULAIRE' ? 'bg-indigo-500/15 text-indigo-700 border-indigo-500/30' :
                      workflowStatus === 'SOUMIS' ? 'bg-amber-500/15 text-amber-700 border-amber-500/30' :
                      workflowStatus?.startsWith('REJETE') ? 'bg-rose-500/15 text-rose-700 border-rose-500/30' :
                      'bg-slate-500/15 text-slate-700 border-slate-500/30'
                    }`}>
                      {statusLabel[workflowStatus] || workflowStatus}
                    </span>
                  )}

                  <button
                    onClick={() => setPrintableModalOpen(true)}
                    disabled={selectedSubjectId === 'ALL'}
                    className="px-3 py-1.5 rounded-none bg-slate-700 hover:bg-slate-600 text-white font-bold text-xs shadow-xs flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                    title="Fiche de cotation imprimable (PDF)"
                  >
                    <Printer className="w-3.5 h-3.5" /> Fiche (PDF)
                  </button>

                  <button
                    onClick={() => handleSaveGrades()}
                    disabled={saving || selectedSubjectId === 'ALL' || !(gradeAccess.canEnterNew || (correctionMode && gradeAccess.canCorrectSaved)) || (!hasOpenPeriods && !correctionMode)}
                    title={!hasOpenPeriods
                      ? 'La saisie sera disponible au début de la première période du calendrier scolaire.'
                      : gradeAccess.reason}
                    className={`px-4 py-1.5 rounded-none text-white font-bold text-xs shadow-xs flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                      saveSuccess
                        ? 'bg-emerald-600'
                        : 'bg-indigo-600 hover:bg-indigo-500'
                    }`}
                  >
                    {saving ? (
                      <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    ) : saveSuccess ? (
                      <>
                        <Check className="w-3.5 h-3.5" /> Enregistré !
                      </>
                    ) : (
                      <>
                        <Save className="w-3.5 h-3.5" /> Enregistrer
                      </>
                    )}
                  </button>

                  <button
                    onClick={() => setIsTableFullscreen(true)}
                    className="px-3 py-1.5 rounded-none bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 transition-all shadow-xs cursor-pointer"
                    title="Plein Écran Table (Focus Saisie)"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                    <span>Plein Écran Table</span>
                  </button>

                  {canSubmit && (
                    <button
                      onClick={() => handleSaveGrades('SOUMIS')}
                      disabled={saving || selectedSubjectId === 'ALL'}
                      className="px-3 py-1.5 rounded-none bg-amber-600 hover:bg-amber-500 text-white font-bold text-xs shadow-xs flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-40"
                    >
                      <Send className="w-3.5 h-3.5" /> Soumettre
                    </button>
                  )}

                  {canValidateTitulaire && (
                    <button
                      onClick={() => handleWorkflowAction('VALIDE_TITULAIRE')}
                      disabled={saving}
                      className="px-3 py-1.5 rounded-none bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs shadow-xs flex items-center gap-1.5 transition-all cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" /> Valider (titulaire)
                    </button>
                  )}

                  {canRejectTitulaire && (
                    <button
                      onClick={() => handleWorkflowAction('REJETE_TITULAIRE')}
                      disabled={saving}
                      className="px-3 py-1.5 rounded-none bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs shadow-xs flex items-center gap-1.5 transition-all cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" /> Rejeter
                    </button>
                  )}

                  {canValidateDE && (
                    <button
                      onClick={() => handleWorkflowAction('VALIDE_DE')}
                      disabled={saving}
                      className="px-3 py-1.5 rounded-none bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-xs flex items-center gap-1.5 transition-all cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Valider (DE)
                    </button>
                  )}

                  {canRejectDE && (
                    <button
                      onClick={() => handleWorkflowAction('REJETE_DE')}
                      disabled={saving}
                      className="px-3 py-1.5 rounded-none bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs shadow-xs flex items-center gap-1.5 transition-all cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" /> Rejeter
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* INDICATEURS DE PERFORMANCE DE LA SALLE (AFFICHÉS SEULEMENT QUAND LES FILTRES SONT DÉPLIÉS POUR MAXIMISER L'ESPACE) */}
          {!isFilterCollapsed && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="p-3 rounded-none border flex items-center gap-3" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}>
                <div className="w-8 h-8 rounded-none bg-indigo-500/15 text-indigo-600 flex items-center justify-center shrink-0">
                  <Users className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-[10px] text-slate-400 font-bold uppercase">Effectif Salle</p>
                  <p className="text-sm font-semibold font-mono" style={{ color: 'var(--text-primary)' }}>{stats.totalCount} élèves</p>
                </div>
              </div>

              <div className="p-3 rounded-none border flex items-center gap-3" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}>
                <div className="w-8 h-8 rounded-none bg-sky-500/15 text-sky-600 flex items-center justify-center shrink-0">
                  <UserCheck className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-[10px] text-slate-400 font-bold uppercase">Élèves Cotés</p>
                  <p className="text-sm font-semibold font-mono" style={{ color: 'var(--text-primary)' }}>{stats.ratedCount} / {stats.totalCount}</p>
                </div>
              </div>

              <div className="p-3 rounded-none border flex items-center gap-3" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}>
                <div className="w-8 h-8 rounded-none bg-emerald-500/15 text-emerald-600 flex items-center justify-center shrink-0">
                  <BarChart3 className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-[10px] text-slate-400 font-bold uppercase">Moyenne Classe</p>
                  <p className="text-sm font-semibold font-mono text-emerald-600 dark:text-emerald-400">{stats.average} / {maxAnnuel}</p>
                </div>
              </div>

              <div className="p-3 rounded-none border flex items-center gap-3" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}>
                <div className="w-8 h-8 rounded-none bg-purple-500/15 text-purple-600 flex items-center justify-center shrink-0">
                  <TrendingUp className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-[10px] text-slate-400 font-bold uppercase">Taux Réussite</p>
                  <p className="text-sm font-semibold font-mono text-purple-600 dark:text-purple-400">{stats.successRate}%</p>
                </div>
              </div>
            </div>
          )}

          {/* TABLEAU RÉPARTITION ET SAISIE DES COTES */}
          <div
            className="rounded-none border overflow-hidden shadow-xs"
            style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}
          >
            <div className="p-3 sm:p-3.5 border-b flex items-center justify-between" style={{ borderColor: 'var(--border)', background: 'var(--bg-sunken)' }}>
              <h3 className="font-semibold text-xs uppercase tracking-wider truncate mr-2" style={{ color: 'var(--text-primary)' }}>
                Fiche de Cotation · {currentClassObj?.nom || 'Classe'} · {selectedSalle !== 'ALL' ? `Salle: ${selectedSalle}` : 'Toutes les salles'} · {currentSubject?.nom || 'Aucun cours sélectionné'}
              </h3>
              <div className="flex items-center gap-2 flex-wrap justify-end shrink-0">
                {activePeriodCodes.some(code => !isPeriodOpen(code)) && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-none bg-amber-500/10 text-amber-700 dark:text-amber-300 text-[10px] font-bold border border-amber-500/20">
                    <Calendar className="w-3 h-3" />
                    Périodes futures verrouillées
                  </span>
                )}
                <span className="text-xs text-slate-400 font-medium hidden sm:inline">
                  Saisie <kbd className="px-1.5 py-0.5 rounded-none bg-slate-700 text-white font-mono text-[10px]">Entrée</kbd>
                </span>
                <button
                  onClick={() => setIsTableFullscreen(true)}
                  className="px-2.5 py-1 rounded-none bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 transition-all shadow-xs cursor-pointer"
                  title="Afficher la fiche de cotation en plein écran séparé (Focus Saisie)"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                  <span>Plein Écran Table</span>
                </button>
              </div>
            </div>

            {renderAccessBar()}

            {selectedSubjectId === 'ALL' ? (
              <div className="p-12 text-center text-slate-400 text-sm">
                Sélectionnez un cours / une discipline (étape 4) pour afficher la fiche de cotation complète.
              </div>
            ) : (
              renderGradeTable(paginatedStudents, false, (studentsPagination.page - 1) * studentsPagination.pageSize)
            )}

            {/* PAGINATION ÉLÈVES */}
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
          </div>
        </div>
      )}

      {/* ================= MODALE / SOUS-FENÊTRE PLEIN ÉCRAN DÉDIÉE (FOCUS TABLEAU) ================= */}
      {isTableFullscreen && createPortal(
        <div
          className={`fixed inset-0 z-[99999] flex flex-col font-sans animate-fade-in ${typeof document !== 'undefined' && document.documentElement.classList.contains('dark') ? 'dark' : 'light'}`}
          style={{ background: 'var(--bg-surface)', color: 'var(--text-primary)' }}
        >
          {/* LIGNE 1 : EN-TÊTE PRINCIPAL (TITRE, RECHERCHE RAPIDE FLUIDE, ACTIONS GLOBALES) */}
          <div
            className="h-12 px-4 border-b flex items-center justify-between gap-3 shrink-0 shadow-xs"
            style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
          >
            <div className="flex items-center gap-2.5 shrink-0">
              <div className="w-7 h-7 rounded-none bg-indigo-600 text-white flex items-center justify-center font-semibold shrink-0">
                <Calculator className="w-4 h-4" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-xs sm:text-sm font-semibold uppercase tracking-wider" style={{ color: 'var(--text-primary)' }}>
                    Fiche de Cotation · Saisie Plein Écran
                  </h2>
                  {workflowStatus && (
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-none border" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)', color: 'var(--text-muted)' }}>
                      {statusLabel[workflowStatus] || workflowStatus}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Zone centrale : Recherche rapide fluide + Métriques inline */}
            <div className="flex items-center gap-3 flex-1 mx-4 min-w-[220px]">
              <div className="relative flex-1 min-w-[180px]">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Recherche élève (Nom, matricule)..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-8 pr-7 py-1 rounded-none border text-xs focus:outline-none focus:border-indigo-500 font-medium transition-colors"
                  style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
                />
                {searchQuery && (
                  <button
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>

              <div className="hidden xl:flex items-center gap-2 text-xs font-mono shrink-0">
                <span className="px-2 py-0.5 rounded-none border" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)', color: 'var(--text-muted)' }}>
                  Cotés: <strong className="text-indigo-600 dark:text-indigo-400">{stats.ratedCount}/{stats.totalCount}</strong>
                </span>
                <span className="px-2 py-0.5 rounded-none border" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)', color: 'var(--text-muted)' }}>
                  Moy: <strong className="text-emerald-500">{stats.average}/{maxAnnuel}</strong>
                </span>
                <span className="px-2 py-0.5 rounded-none border" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)', color: 'var(--text-muted)' }}>
                  Réussite: <strong className="text-purple-500">{stats.successRate}%</strong>
                </span>
              </div>
            </div>

            {/* Zone droite : Actions (PDF, Enregistrer, Soumettre, Quitter) */}
            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={() => setPrintableModalOpen(true)}
                disabled={selectedSubjectId === 'ALL'}
                className="px-2.5 py-1 rounded-none border font-bold text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-40 hover:bg-slate-500/10 transition-colors"
                style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
                title="Fiche de cotation imprimable (PDF)"
              >
                <Printer className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">PDF</span>
              </button>

              <button
                onClick={() => handleSaveGrades()}
                disabled={saving || selectedSubjectId === 'ALL' || !(gradeAccess.canEnterNew || (correctionMode && gradeAccess.canCorrectSaved)) || (!hasOpenPeriods && !correctionMode)}
                className={`px-3 py-1 rounded-none text-white font-bold text-xs shadow-xs flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                  saveSuccess ? 'bg-emerald-600' : 'bg-indigo-600 hover:bg-indigo-500'
                }`}
              >
                {saving ? (
                  <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                ) : saveSuccess ? (
                  <>
                    <Check className="w-3.5 h-3.5" /> Enregistré !
                  </>
                ) : (
                  <>
                    <Save className="w-3.5 h-3.5" /> Enregistrer
                  </>
                )}
              </button>

              {canSubmit && (
                <button
                  onClick={() => handleSaveGrades('SOUMIS')}
                  disabled={saving || selectedSubjectId === 'ALL'}
                  className="px-2.5 py-1 rounded-none bg-amber-600 hover:bg-amber-500 text-white font-bold text-xs flex items-center gap-1 cursor-pointer disabled:opacity-40"
                >
                  <Send className="w-3.5 h-3.5" /> Soumettre
                </button>
              )}

              <button
                onClick={() => setIsTableFullscreen(false)}
                className="px-3 py-1 rounded-none border font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer hover:bg-rose-500/10 hover:text-rose-600 hover:border-rose-500/30"
                style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
                title="Fermer la sous-fenêtre plein écran (Échap)"
              >
                <Minimize2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Quitter (Échap)</span>
              </button>
            </div>
          </div>

          {/* LIGNE 2 : BARRE D'OUTILS DE SÉLECTION DIRECTE SANS QUITTER LE PLEIN ÉCRAN */}
          <div
            className="min-h-10 px-4 py-1.5 border-b flex flex-wrap items-center justify-between gap-2.5 shrink-0"
            style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
          >
            <div className="flex flex-wrap items-center gap-2 text-xs">
              {/* Sélecteur Classe */}
              <div className="flex items-center gap-1.5 border px-2 py-0.5 rounded-none min-w-[210px] max-w-[290px]" style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)' }}>
                <GraduationCap className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                <span className="text-[10px] uppercase font-bold text-slate-400 shrink-0">Classe :</span>
                <div className="flex-1 min-w-0">
                  <CustomSelect
                    size="sm"
                    value={selectedClassId}
                    onChange={(v) => guardedSetClassId(v)}
                    options={formatClassSelectOptions(filteredClasses)}
                    placeholder="Choisir une classe..."
                    buttonClassName="border-0 bg-transparent h-6 text-xs font-bold p-0 shadow-none hover:bg-transparent"
                    minMenuWidth={320}
                  />
                </div>
              </div>

              {/* Sélecteur Salle */}
              <div className="flex items-center gap-1.5 border px-2 py-0.5 rounded-none min-w-[150px] max-w-[220px]" style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)' }}>
                <Home className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                <span className="text-[10px] uppercase font-bold text-slate-400 shrink-0">Salle :</span>
                <div className="flex-1 min-w-0">
                  <CustomSelect
                    size="sm"
                    value={selectedSalle}
                    onChange={(v) => setSelectedSalle(v)}
                    options={salleOptions}
                    placeholder="Toutes les salles"
                    buttonClassName="border-0 bg-transparent h-6 text-xs font-bold p-0 shadow-none hover:bg-transparent"
                    minMenuWidth={220}
                  />
                </div>
              </div>

              {/* Sélecteur Option (si Humanités) */}
              {getClassCycle(currentClassObj) === CYCLE_HUMANITES && (
                <div className="flex items-center gap-1.5 border px-2 py-0.5 rounded-none min-w-[190px] max-w-[270px]" style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)' }}>
                  <Layers className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                  <span className="text-[10px] uppercase font-bold text-slate-400 shrink-0">Option :</span>
                  <div className="flex-1 min-w-0">
                    <CustomSelect
                      size="sm"
                      value={selectedClassOption}
                      onChange={(v) => {
                        setSelectedClassOption(v);
                        handleClassOptionChange(v);
                      }}
                      options={[
                        { value: '', label: '— Choisir une option —' },
                        ...getAllowedOptionsForClass(currentClassObj, classes, isTeacherUser ? currentStaff : null)
                      ]}
                      placeholder="Option..."
                      buttonClassName="border-0 bg-transparent h-6 text-xs font-bold p-0 shadow-none hover:bg-transparent"
                      minMenuWidth={260}
                    />
                  </div>
                </div>
              )}

              {/* Sélecteur Cours / Matière */}
              <div className="flex items-center gap-1.5 border px-2 py-0.5 rounded-none min-w-[230px] max-w-[340px]" style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)' }}>
                <BookOpen className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                <span className="text-[10px] uppercase font-bold text-slate-400 shrink-0">Cours :</span>
                <div className="flex-1 min-w-0">
                  <CustomSelect
                    size="sm"
                    value={selectedSubjectId}
                    onChange={(v) => guardedSetSubjectId(v)}
                    options={[
                      { value: 'ALL', label: '-- Sélectionner un cours --' },
                      ...formatSubjectSelectOptions(availableSubjects)
                    ]}
                    placeholder="Choisir un cours..."
                    buttonClassName="border-0 bg-transparent h-6 text-xs font-bold p-0 shadow-none hover:bg-transparent"
                    minMenuWidth={320}
                  />
                </div>
              </div>
            </div>

            {/* Côté droit : Densité du tableau + Compteur */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setRowDensity((d) => (d === 'compact' ? 'normal' : 'compact'))}
                className="px-2.5 py-1 border text-xs font-bold flex items-center gap-1.5 cursor-pointer rounded-none transition-colors hover:bg-slate-500/10"
                style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
                title="Basculer entre vue standard et vue compacte (haute densité)"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-indigo-500" />
                <span>Densité : {rowDensity === 'compact' ? 'Compacte' : 'Normale'}</span>
              </button>

              <span className="text-[11px] font-mono px-2 py-1 border" style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)', color: 'var(--text-muted)' }}>
                {filteredStudents.length} élèves · Max : {maxAnnuel} pts
              </span>
            </div>
          </div>

          {/* BARRE DE DROITS ET PROTECTION DES COTES EN PLEIN ÉCRAN */}
          {renderAccessBar()}

          {/* CORPS DE LA SOUS-FENÊTRE : TABLE PLEINE HAUTEUR (TOUS LES ÉLÈVES VISIBLES EN DÉFILEMENT CONTINU) */}
          <div className="flex-1 overflow-auto p-3" style={{ background: 'var(--bg-surface)' }}>
            {selectedSubjectId === 'ALL' ? (
              <div className="p-12 text-center text-slate-400 text-sm">
                Sélectionnez un cours pour saisir les cotes.
              </div>
            ) : (
              renderGradeTable(filteredStudents, true, 0)
            )}
          </div>

          {/* PIED DE LA SOUS-FENÊTRE PLEIN ÉCRAN */}
          <div
            className="h-9 px-4 border-t flex items-center justify-between text-xs shrink-0"
            style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)', color: 'var(--text-muted)' }}
          >
            <div className="flex items-center gap-4 text-[11px]">
              <span>Raccourcis : <kbd className="px-1.5 py-0.5 rounded-none font-mono text-[10px] border" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}>Entrée</kbd> ou <kbd className="px-1.5 py-0.5 rounded-none font-mono text-[10px] border" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}>↓</kbd> pour passer à la ligne suivante</span>
              <span className="hidden sm:inline"><kbd className="px-1.5 py-0.5 rounded-none font-mono text-[10px] border" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}>Échap</kbd> pour quitter le plein écran</span>
            </div>
            <div className="font-semibold text-[11px]" style={{ color: 'var(--text-secondary)' }}>
              Total : {filteredStudents.length} élèves affichés
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* ================= ONGLET BULLETINS EPST RDC ================= */}
      {activeTab === 'bulletins' && (
        <div className="space-y-4">
          <div className="p-5 rounded-none shadow-xs space-y-4" style={{ background: 'var(--bg-surface)' }}>
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <Award className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                  <h3 className="text-base font-semibold" style={{ color: 'var(--text-primary)' }}>Bulletins scolaires officiels</h3>
                </div>
                <p className="text-xs text-slate-400">Sélectionnez le contexte, contrôlez les résultats puis ouvrez le bulletin de l’élève.</p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full lg:w-auto lg:min-w-[520px]">
                <div>
                  <label className="block mb-1 text-[11px] font-bold text-slate-500">1. Cycle scolaire</label>
                  <CustomSelect value={selectedCycle} onChange={setSelectedCycle} options={availableCycleOptions} />
                </div>
                <div>
                  <label className="block mb-1 text-[11px] font-bold text-slate-500">2. Classe / promotion</label>
                  <CustomSelect
                    value={selectedClassId}
                    onChange={setSelectedClassId}
                    options={formatClassSelectOptions(filteredClasses)}
                    placeholder="Sélectionner une classe..."
                  />
                </div>
              </div>
            </div>

            {currentClassObj && isElementaryDegreeClass(currentClassObj.nom, currentClassObj.cycleId) && (
              <div
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3 py-2 border"
                style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)' }}
              >
                <div className="text-[11px] font-bold" style={{ color: 'var(--text-primary)' }}>
                  Format de bulletin Degré Élémentaire ({currentClassObj.nom}) :
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setElementaryBulletinTypeState('STANDARD');
                      void setElementaryBulletinType('STANDARD');
                    }}
                    className={`px-2.5 py-1 text-[11px] font-bold border transition-colors cursor-pointer ${
                      elementaryBulletinType === 'STANDARD'
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'text-slate-600 dark:text-slate-300 border-slate-500/30 hover:bg-slate-500/10'
                    }`}
                  >
                    Standard (IGE/P.S/004)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setElementaryBulletinTypeState('ENSEIGNEMENT_SPECIAL');
                      void setElementaryBulletinType('ENSEIGNEMENT_SPECIAL');
                    }}
                    className={`px-2.5 py-1 text-[11px] font-bold border transition-colors cursor-pointer ${
                      elementaryBulletinType === 'ENSEIGNEMENT_SPECIAL'
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'text-slate-600 dark:text-slate-300 border-slate-500/30 hover:bg-slate-500/10'
                    }`}
                  >
                    Enseignement Spécial (IGE/P.S/001)
                  </button>
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              {[
                { label: 'Élèves', value: bulletinStats.total, icon: Users, tone: 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400' },
                { label: 'Bulletins calculés', value: `${bulletinStats.completed}/${bulletinStats.total}`, icon: FileText, tone: 'bg-sky-500/10 text-sky-600 dark:text-sky-400' },
                { label: 'Moyenne de classe', value: `${bulletinStats.average.toFixed(1)}%`, icon: BarChart3, tone: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400' },
                { label: 'Taux de réussite', value: `${bulletinStats.successRate.toFixed(1)}%`, icon: TrendingUp, tone: 'bg-violet-500/10 text-violet-600 dark:text-violet-400' },
              ].map(({ label, value, icon: StatIcon, tone }) => (
                <div key={label} className="flex items-center gap-3 rounded-none border px-3 py-2.5" style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)' }}>
                  <div className={`w-8 h-8 rounded-none flex items-center justify-center ${tone}`}>
                    <StatIcon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400 truncate">{label}</p>
                    <p className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>{value}</p>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative flex-1 min-w-[240px]">
                <Search className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
                <input
                  type="text"
                  placeholder="Rechercher par nom ou matricule..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full h-10 pl-9 pr-9 rounded-none border text-xs font-medium focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
                />
                {searchQuery && (
                  <button onClick={() => setSearchQuery('')} className="absolute right-3 top-3 text-slate-400 hover:text-indigo-600">
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
              <p className="text-xs font-semibold text-slate-400">{filteredBulletinRows.length} élève{filteredBulletinRows.length > 1 ? 's' : ''} affiché{filteredBulletinRows.length > 1 ? 's' : ''}</p>
            </div>

            <div className="overflow-x-auto rounded-none">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="text-[11px] font-semibold uppercase text-slate-500" style={{ background: 'var(--bg-sunken)' }}>
                    <th className="p-3 w-16 text-center">Rang</th>
                    <th className="p-3 min-w-[220px]">Élève</th>
                    <th className="p-3 w-36">Matricule</th>
                    <th className="p-3 w-36 text-center">Résultat annuel</th>
                    <th className="p-3 w-32 text-center">Mention</th>
                    <th className="p-3 w-36 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y text-xs font-medium" style={{ borderColor: 'var(--border)' }}>
                  {filteredBulletinRows.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-12 text-center text-slate-400">
                        {searchQuery ? 'Aucun élève ne correspond à la recherche.' : 'Aucun élève dans cette classe.'}
                      </td>
                    </tr>
                  ) : filteredBulletinRows.map(({ student, summary, rang }) => {
                    const mention = getMention(summary.pct);
                    return (
                      <tr key={student.id} className="hover:bg-indigo-500/5 transition-colors">
                        <td className="p-3 text-center font-mono font-semibold text-slate-500">{rang ? `${rang}${rang === 1 ? 'er' : 'ème'}` : '—'}</td>
                        <td className="p-3 font-bold" style={{ color: 'var(--text-primary)' }}>
                          <div className="flex items-center gap-2.5">
                            <div className="w-8 h-8 rounded-none bg-indigo-600/10 text-indigo-600 dark:text-indigo-400 font-semibold text-xs flex items-center justify-center shrink-0">
                              {student.prenom[0]}{student.nom[0]}
                            </div>
                            <div className="truncate">{student.nom} {student.postnom} {student.prenom}</div>
                          </div>
                        </td>
                        <td className="p-3 font-mono text-[11px] text-slate-500">{student.registrationNumber || '—'}</td>
                        <td className="p-3 text-center">
                          <p className="font-mono font-semibold text-indigo-600 dark:text-indigo-400">{summary.matieresNotees > 0 ? `${summary.pct.toFixed(1)}%` : '—'}</p>
                          <p className="text-[10px] text-slate-400">{summary.matieresNotees > 0 ? `${summary.totalObtenu.toFixed(1)} / ${summary.totalMax} pts` : 'Non calculé'}</p>
                        </td>
                        <td className="p-3 text-center">
                          {summary.matieresNotees > 0 ? <span className={`inline-flex px-2 py-1 rounded-none text-[10px] font-semibold ${mention.color}`}>{mention.label}</span> : <span className="text-slate-400">—</span>}
                        </td>
                        <td className="p-3 text-right">
                          <button
                            onClick={() => { setSelectedStudentForBulletin(student); setBulletinModalOpen(true); }}
                            disabled={summary.matieresNotees === 0}
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-none bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs shadow-xs transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                          >
                            <FileText className="w-3.5 h-3.5" /> Ouvrir
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* MODALE D'IMPRESSION FEUILLE DE COTATION OFFICIELLE EPST RDC */}
      {printableModalOpen && (
        <PrintableGradeSheetModal
          isOpen={printableModalOpen}
          onClose={() => setPrintableModalOpen(false)}
          className={currentClassObj?.nom || 'Classe'}
          salleName={selectedSalle !== 'ALL' ? selectedSalle : currentClassObj?.salle || undefined}
          cycleId={currentClassObj?.cycleId}
          isMaternelle={isMaternelle}
          disciplineName={currentSubject?.nom || 'Branche'}
          disciplineCode={currentSubject?.code}
          domaineName={currentSubject?.categorie || (isMaternelle ? 'Activités de Développement' : 'Domaine Général / EPST RDC')}
          teacherName={effectiveTeacherName}
          anneeScolaire={schoolYear?.nom || '2025 - 2026'}
          students={classStudents}
          remarksMap={remarksMap}
          schoolConfig={schoolConfig}
          fullGradesMap={Object.fromEntries(
            classStudents.map(st => [
              st.id,
              activePeriodCodes.reduce((acc, code) => {
                const v = scoresByPeriod[code]?.[st.id];
                if (v !== undefined) acc[code] = v;
                return acc;
              }, {} as Record<string, number>),
            ])
          )}
          maxima={{
            T1: maxScoreForPeriod('T1'),
            T2: maxScoreForPeriod('T2'),
            T3: maxScoreForPeriod('T3'),
            P1: maxScoreForPeriod('P1'),
            P2: maxScoreForPeriod('P2'),
            EX1: maxScoreForPeriod('EX1'),
            P3: maxScoreForPeriod('P3'),
            P4: maxScoreForPeriod('P4'),
            EX2: maxScoreForPeriod('EX2'),
          }}
        />
      )}

      {/* MODALE JUSTIFICATIF / DEMANDE D'AUTORISATION DE MODIFICATION DE COTES */}
      {motifModalOpen && createPortal(
        <div className="fixed inset-0 z-[99999] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-fade-in">
          <div className="w-full max-w-lg rounded-none border shadow-2xl p-5 bg-[var(--bg-surface)] text-[var(--text-primary)]" style={{ borderColor: 'var(--border)' }}>
            <div className="flex items-center gap-3 mb-3 border-b pb-3" style={{ borderColor: 'var(--border)' }}>
              <div className="p-2 bg-amber-500/15 text-amber-600 rounded-none shrink-0">
                <ShieldAlert className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="font-semibold text-sm uppercase tracking-wide">
                  {motifModalMode === 'REQUEST_AUTHORIZATION'
                    ? 'Demande d’Autorisation à la Direction'
                    : 'Déverrouillage · Correction de Cotes'}
                </h3>
                <p className="text-[11px] text-slate-400">
                  {motifModalMode === 'REQUEST_AUTHORIZATION'
                    ? 'Protection anti-fraude : toute modification de cotes enregistrées nécessite l’accord d’un supérieur'
                    : 'Protection des cotes enregistrées contre les modifications non autorisées'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMotifModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div className="p-3 bg-amber-500/10 border border-amber-500/20 text-[11.5px] text-amber-800 dark:text-amber-200 space-y-1">
                <p className="font-bold flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5" />
                  {motifModalMode === 'REQUEST_AUTHORIZATION'
                    ? 'Validation obligatoire par vos supérieurs (Directeur des Études / Préfet)'
                    : 'Traçabilité et audit des modifications'}
                </p>
                <p className="leading-relaxed">
                  {motifModalMode === 'REQUEST_AUTHORIZATION'
                    ? 'Une fois enregistrées dans votre compte, les notes sont verrouillées pour garantir l’intégrité académique. Indiquez le motif de votre demande : la Direction pourra déverrouiller temporairement votre fiche.'
                    : "Toute modification de cote déjà enregistrée sera tracée avec votre nom, la date, l'ancienne valeur, la nouvelle valeur et le motif justificatif que vous indiquez ci-dessous."}
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase mb-1.5 text-slate-500">
                  Motif justificatif de la {motifModalMode === 'REQUEST_AUTHORIZATION' ? 'demande d’autorisation' : 'correction'} *
                </label>
                <textarea
                  rows={3}
                  value={motifDraft}
                  onChange={(e) => setMotifDraft(e.target.value)}
                  placeholder="Ex : Rectification suite à erreur de frappe lors de la saisie, réclamation vérifiée sur la copie de l'élève..."
                  className="w-full p-2.5 rounded-none border text-xs bg-[var(--bg-sunken)] focus:outline-none focus:ring-1 focus:ring-amber-500 font-medium"
                  style={{ borderColor: 'var(--border)', color: 'var(--text-primary)' }}
                />
                <p className="text-[10px] text-slate-400 mt-1">
                  Minimum 5 caractères ({motifDraft.trim().length}/5)
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 mt-4 pt-3 border-t" style={{ borderColor: 'var(--border)' }}>
              <button
                type="button"
                onClick={() => setMotifModalOpen(false)}
                className="px-3 py-1.5 rounded-none border text-xs font-bold hover:bg-slate-500/10 transition-colors cursor-pointer"
                style={{ borderColor: 'var(--border)' }}
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={confirmCorrectionMode}
                disabled={motifDraft.trim().length < 5}
                className="px-4 py-1.5 rounded-none bg-amber-600 hover:bg-amber-700 disabled:opacity-40 text-white text-xs font-bold transition-all shadow-xs flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed"
              >
                {motifModalMode === 'REQUEST_AUTHORIZATION' ? <Send className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                <span>
                  {motifModalMode === 'REQUEST_AUTHORIZATION'
                    ? 'Transmettre la Demande aux Supérieurs'
                    : 'Déverrouiller et Activer la Correction'}
                </span>
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* MODALE GESTIONNAIRE D'ÉPREUVES */}
      {epreuvesModalOpen && (
        <EpreuvesManagerModal
          isOpen={epreuvesModalOpen}
          onClose={() => setEpreuvesModalOpen(false)}
          epreuves={epreuvesList}
          onSaveEpreuves={(newList) => setEpreuvesList(newList)}
          selectedClassName={currentClassObj?.nom || 'Classe'}
          selectedDisciplineName={currentSubject?.nom || 'Matière'}
        />
      )}

      {/* MODALE BULLETIN CTBE / EPST RDC OU ENSEIGNEMENT SPÉCIAL (IGE/P.S/001) */}
      {bulletinModalOpen && selectedStudentForBulletin && (() => {
        const studentClass = classes.find((c) => c.id === selectedStudentForBulletin.classId) || currentClassObj;
        const useSpecialElementary =
          elementaryBulletinType === 'ENSEIGNEMENT_SPECIAL' &&
          isElementaryDegreeClass(studentClass?.nom, studentClass?.cycleId);

        if (useSpecialElementary) {
          return (
            <BulletinElementaireSpecialModal
              isOpen={bulletinModalOpen}
              onClose={() => setBulletinModalOpen(false)}
              student={selectedStudentForBulletin}
              studentsList={activeTab === 'bulletins' ? filteredBulletinRows.map(r => r.student) : filteredStudents}
              onSelectStudent={(st) => setSelectedStudentForBulletin(st)}
              onSwitchToStandard={() => {
                setElementaryBulletinTypeState('STANDARD');
                void setElementaryBulletinType('STANDARD');
              }}
            />
          );
        }

        return (
          <BulletinCTBEModal
            isOpen={bulletinModalOpen}
            onClose={() => setBulletinModalOpen(false)}
            student={selectedStudentForBulletin}
            studentsList={activeTab === 'bulletins' ? filteredBulletinRows.map(r => r.student) : filteredStudents}
            onSelectStudent={(st) => setSelectedStudentForBulletin(st)}
          />
        );
      })()}
    </div>
  );
};
