import React, { useEffect, useState, useCallback, useMemo } from 'react';
import {
  CheckCircle2,
  Save,
  RefreshCw,
  UserCheck,
  AlertCircle,
  BookOpen,
  Users,
  Lock,
  Unlock,
  FileText,
  Shield,
  ShieldAlert,
  Calendar,
  Send,
  X,
  FolderOpen,
  Check,
  UserCircle,
  Mail,
  Phone,
  MoveHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Plus,
  Edit3,
  Clock,
  MapPin,
} from 'lucide-react';
import { lanRequest } from '../lanClient';
import {
  saveOfflineTeacherContext,
  loadOfflineTeacherContext,
  saveOfflineEvaluations,
  loadOfflineEvaluations,
  enqueueOfflineAction,
} from '../offlineStore';
import { MobileSelect, MobileSelectOption } from '../components/MobileSelect';

export type TeacherSection =
  | 'dashboard'
  | 'schedule'
  | 'evaluations'
  | 'attendance'
  | 'grades'
  | 'documents'
  | 'profile'
  | 'permissions';

interface TeacherProfile {
  id: string;
  nomComplet: string;
  email: string;
  telephone: string;
  role: string;
  matricule: string;
  specialite: string;
  classesAttribuees: string[];
  matieresAttribuees: string[];
}

interface TeacherClass {
  id: string;
  nom: string;
  cycle_id: string;
  option_code: string;
  salle: string;
  professeur_titulaire?: string;
  isTitulaire?: boolean;
  nombre_eleves?: number;
}

interface StudentSheetData {
  classe: { id: string; nom: string; salle?: string };
  eleve: {
    id: string;
    matricule: string;
    nomComplet: string;
    sexe: string;
    dateNaissance: string;
    lieuNaissance: string;
    statut: string;
  };
  attendanceSummary: { total: number; presents: number; absents: number; retards: number; excuses: number };
  academicSummary: { gradesCount: number; totObtenu: number; totMax: number; avgPct: number | null };
}

interface TeacherSubject {
  id: string;
  code: string;
  nom: string;
  categorie?: string;
  ordre?: number;
  maxScore: number;
  maxExamen?: number;
  cycleCode: string;
}

interface StudentItem {
  id: string;
  registration_number: string;
  prenom: string;
  nom: string;
  postnom: string;
  sexe: string;
}

interface PresenceItem {
  eleve_id: string;
  statut: 'PRESENT' | 'ABSENT' | 'RETARD' | 'EXCUSE';
  motif?: string;
  heure_arrivee?: string;
}

interface CoteItem {
  id: string;
  eleve_id: string;
  matiere_id: string;
  periode: string;
  type: string;
  score: number;
  max_score: number;
}

interface PermissionItem {
  key: string;
  label: string;
  allowed: boolean;
}

interface DocumentsData {
  classe: { id: string; nom: string; salle?: string };
  studentsCount: number;
  studentsList: StudentItem[];
}

type EvalCategory =
  | 'INTERROGATION'
  | 'EXERCICE_CONTROLE'
  | 'DEVOIR'
  | 'PRATIQUE'
  | 'EXAMEN'
  | 'EXAMEN_BLANC'
  | 'PROJET'
  | 'COMPOSITION';

type EvalStatut = 'PLANIFIEE' | 'EN_COURS' | 'CORRIGEE' | 'PUBLIEE';

interface EvaluationItem {
  id: string;
  classeId: string;
  matiereId: string;
  nomMatiere: string;
  titre: string;
  type: EvalCategory;
  periode: string;
  dateEmission?: string;
  dateEpreuve: string;
  dateRemise?: string;
  dateDerogation?: string;
  maxPoints: number;
  statut: EvalStatut;
  integreeRegistre?: boolean;
  validationStatut?: 'EN_ATTENTE' | 'VALIDEE' | 'REFUSEE' | null;
  remarques?: string;
  notes: Record<string, number>;
  stats: {
    gradedCount: number;
    passCount: number;
    passRate: number | null;
    avgScore: number | null;
  };
}

const EVAL_CATEGORIES: Array<{ id: EvalCategory; label: string; abbr: string; cls: string }> = [
  { id: 'INTERROGATION', label: 'Interrogation', abbr: 'INT', cls: 'bg-indigo-500/10 text-indigo-700 dark:text-indigo-300' },
  { id: 'EXERCICE_CONTROLE', label: 'Exercice de Contrôle', abbr: 'EC', cls: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' },
  { id: 'DEVOIR', label: 'Devoir à Domicile', abbr: 'DD', cls: 'bg-violet-500/10 text-violet-700 dark:text-violet-300' },
  { id: 'PRATIQUE', label: 'Travaux Pratiques', abbr: 'TP', cls: 'bg-cyan-500/10 text-cyan-700 dark:text-cyan-300' },
  { id: 'EXAMEN', label: 'Examen', abbr: 'EX', cls: 'bg-amber-500/12 text-amber-700 dark:text-amber-300' },
  { id: 'EXAMEN_BLANC', label: 'Examen Blanc', abbr: 'EB', cls: 'bg-rose-500/10 text-rose-700 dark:text-rose-300' },
  { id: 'PROJET', label: 'Projet', abbr: 'PRJ', cls: 'bg-pink-500/10 text-pink-700 dark:text-pink-300' },
  { id: 'COMPOSITION', label: 'Composition', abbr: 'CO', cls: 'bg-lime-500/12 text-lime-700 dark:text-lime-300' },
];

const EVAL_STATUTS: Array<{ id: EvalStatut; label: string; cls: string }> = [
  { id: 'PLANIFIEE', label: 'Planifiée', cls: 'bg-indigo-500/10 text-indigo-700 dark:text-indigo-300' },
  { id: 'EN_COURS', label: 'En cours', cls: 'bg-amber-500/12 text-amber-700 dark:text-amber-300' },
  { id: 'CORRIGEE', label: 'Corrigée', cls: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300' },
  { id: 'PUBLIEE', label: 'Publiée', cls: 'bg-violet-500/12 text-violet-700 dark:text-violet-300' },
];

interface ScheduleSlot {
  id: string;
  classeId: string;
  classeNom: string;
  matiereId: string;
  matiereNom: string;
  salle: string;
  jour: string;
  heureDebut: string;
  heureFin: string;
  vacation: string;
  isToday: boolean;
  isNow: boolean;
}

interface ScheduleCheckin {
  slotId: string;
  statut: 'PRESENT' | 'RETARD' | 'JUSTIFIE_RETARD' | 'EMPECHEMENT';
  motif?: string;
  delayMinutes?: number;
  checkedAt: string;
}

interface AttendanceWindow {
  allowed: boolean;
  reason: string;
  currentSlot: ScheduleSlot | null;
  nextSlot: ScheduleSlot | null;
  todaySlotsCount: number;
}

interface Props {
  activeSection: TeacherSection;
  onNavigate: (section: TeacherSection) => void;
  userRole: string;
  isOffline?: boolean;
  onQueueChange?: () => void;
}

interface PeriodDef {
  code: string;
  label: string;
  isExam?: boolean;
  sem: 1 | 2;
}

const PERIODS_MATERNELLE: PeriodDef[] = [
  { code: 'T1', label: 'T1', sem: 1 },
  { code: 'T2', label: 'T2', sem: 1 },
  { code: 'T3', label: 'T3', sem: 1 },
];

const PERIODS_EPST: PeriodDef[] = [
  { code: 'P1', label: 'P1', sem: 1 },
  { code: 'P2', label: 'P2', sem: 1 },
  { code: 'EX1', label: 'EX1', isExam: true, sem: 1 },
  { code: 'P3', label: 'P3', sem: 2 },
  { code: 'P4', label: 'P4', sem: 2 },
  { code: 'EX2', label: 'EX2', isExam: true, sem: 2 },
];

function getMention(pct: number) {
  if (pct >= 90) return { code: 'PGD', cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' };
  if (pct >= 80) return { code: 'GD', cls: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300' };
  if (pct >= 70) return { code: 'D', cls: 'bg-sky-500/15 text-sky-700 dark:text-sky-300' };
  if (pct >= 60) return { code: 'S', cls: 'bg-teal-500/15 text-teal-700 dark:text-teal-300' };
  if (pct >= 50) return { code: 'P', cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300' };
  return { code: 'A', cls: 'bg-rose-500/15 text-rose-700 dark:text-rose-300' };
}

function normalizePeriodCode(raw: string): string {
  const p = String(raw || '').toUpperCase();
  if (p === '1ERE_PERIODE') return 'P1';
  if (p === '2EME_PERIODE') return 'P2';
  if (p === 'EXAMEN_S1') return 'EX1';
  if (p === '3EME_PERIODE') return 'P3';
  if (p === '4EME_PERIODE') return 'P4';
  if (p === 'EXAMEN_S2') return 'EX2';
  return p;
}

export const TeacherMobileView: React.FC<Props> = ({ activeSection, onNavigate, userRole, isOffline = false, onQueueChange }) => {
  const [classes, setClasses] = useState<TeacherClass[]>([]);
  const [subjects, setSubjects] = useState<TeacherSubject[]>([]);
  const [students, setStudents] = useState<StudentItem[]>([]);
  const [allCotes, setAllCotes] = useState<CoteItem[]>([]);
  const [permissions, setPermissions] = useState<PermissionItem[]>([]);
  const [assignedOnly, setAssignedOnly] = useState(false);
  const [isTitulaireOfClass, setIsTitulaireOfClass] = useState(false);
  const [teacherProfile, setTeacherProfile] = useState<TeacherProfile | null>(null);
  const [teacherSchedule, setTeacherSchedule] = useState<ScheduleSlot[]>([]);
  const [todayCheckins, setTodayCheckins] = useState<Record<string, ScheduleCheckin>>({});
  const [scheduleDayFilter, setScheduleDayFilter] = useState<string>('ALL');
  const [scheduleViewMode, setScheduleViewMode] = useState<'TABLE' | 'LIST'>('TABLE');
  const [justifySlot, setJustifySlot] = useState<ScheduleSlot | null>(null);
  const [justifyType, setJustifyType] = useState<'JUSTIFIE_RETARD' | 'EMPECHEMENT'>('JUSTIFIE_RETARD');
  const [justifyMotif, setJustifyMotif] = useState('');
  const [nowMinutesTick, setNowMinutesTick] = useState(() => {
    const d = new Date();
    return d.getHours() * 60 + d.getMinutes();
  });
  const notifiedSlotsRef = React.useRef<Set<string>>(new Set());
  const [attendanceWindow, setAttendanceWindow] = useState<AttendanceWindow>({
    allowed: true,
    reason: '',
    currentSlot: null,
    nextSlot: null,
    todaySlotsCount: 0,
  });
  const [pendingUnlocksCount, setPendingUnlocksCount] = useState(0);
  const [activePeriodCodes, setActivePeriodCodes] = useState<string[]>(['P1']);

  const [selectedClassId, setSelectedClassId] = useState('');
  const [selectedSubjectId, setSelectedSubjectId] = useState('');
  const [semesterView, setSemesterView] = useState<'ALL' | 'S1' | 'S2'>('ALL');
  const [gradeEntryMode, setGradeEntryMode] = useState<'BY_SUBJECT' | 'BY_STUDENT'>('BY_SUBJECT');
  const [compactNames, setCompactNames] = useState(false);
  const [today, setToday] = useState(() => new Date().toISOString().slice(0, 10));

  // Évaluations par catégorie (1:1 Desktop)
  const [evaluations, setEvaluations] = useState<EvaluationItem[]>([]);
  const [evalsLoading, setEvalsLoading] = useState(false);
  const [evalFilter, setEvalFilter] = useState<'ALL' | EvalCategory>('ALL');
  const [showNewEvalModal, setShowNewEvalModal] = useState(false);
  const [editingEvalId, setEditingEvalId] = useState<string | null>(null);
  const [newEvalTitre, setNewEvalTitre] = useState('');
  const [newEvalType, setNewEvalType] = useState<EvalCategory>('INTERROGATION');
  const [newEvalPeriode, setNewEvalPeriode] = useState('P1');
  const [newEvalStatut, setNewEvalStatut] = useState<EvalStatut>('PLANIFIEE');
  const [newEvalMatiereId, setNewEvalMatiereId] = useState('');
  const [newEvalDateEmission, setNewEvalDateEmission] = useState(() => new Date().toISOString().slice(0, 10));
  const [newEvalDate, setNewEvalDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [newEvalDateRemise, setNewEvalDateRemise] = useState('');
  const [newEvalDateDerogation, setNewEvalDateDerogation] = useState('');
  const [newEvalMax, setNewEvalMax] = useState('10');
  const [newEvalRemarques, setNewEvalRemarques] = useState('');
  const [gradingEval, setGradingEval] = useState<EvaluationItem | null>(null);
  const [evalScoreDrafts, setEvalScoreDrafts] = useState<Record<string, string>>({});

  // Présences réalistes
  const [presenceMap, setPresenceMap] = useState<Record<string, 'PRESENT' | 'ABSENT' | 'RETARD' | 'EXCUSE'>>({});
  const [presenceMotifs, setPresenceMotifs] = useState<Record<string, string>>({});
  const [attendanceFilter, setAttendanceFilter] = useState<'ALL' | 'ABSENT'>('ALL');

  // Grille de cotes EPST (identique Desktop)
  const [newCellDrafts, setNewCellDrafts] = useState<Record<string, string>>({});
  const [correctionMode, setCorrectionMode] = useState(false);
  const [correctionDrafts, setCorrectionDrafts] = useState<Record<string, string>>({});
  const [correctionMotif, setCorrectionMotif] = useState('');
  const [showSubmitCorrectionModal, setShowSubmitCorrectionModal] = useState(false);

  // Fiche Élève & Documents
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [docsData, setDocsData] = useState<DocumentsData | null>(null);
  const [showRosterPreview, setShowRosterPreview] = useState(true);
  const [showAttendanceSheet, setShowAttendanceSheet] = useState(false);
  const [studentSheet, setStudentSheet] = useState<StudentSheetData | null>(null);
  const [sheetLoading, setSheetLoading] = useState(false);

  const openStudentSheet = async (eleveId: string) => {
    if (!isTitulaireOfClass || !selectedClassId) return;
    setSheetLoading(true);
    try {
      const res = await lanRequest<StudentSheetData>(
        `/api/lan/teacher/student-sheet?classId=${encodeURIComponent(selectedClassId)}&eleveId=${encodeURIComponent(eleveId)}`
      );
      setStudentSheet(res);
    } catch (e: any) {
      setFeedback({ type: 'err', text: e?.message || 'Impossible de charger la fiche élève.' });
    } finally {
      setSheetLoading(false);
    }
  };

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const isDirection = ['PROMOTEUR_ADMIN', 'PREFET_DIRECTEUR', 'DIRECTEUR_ECOLE', 'DIRECTEUR_ETUDES', 'CENSEUR'].includes(userRole);

  const draftStorageKey = useMemo(
    () => `ecolisa_epst_grid_v2_draft_${selectedClassId}`,
    [selectedClassId]
  );

  const applyContextData = useCallback((res: any) => {
    setClasses(res.classes || []);
    setSubjects(res.subjects || []);
    setStudents(res.students || []);
    setAllCotes(res.existingCotes || []);
    setAssignedOnly(Boolean(res.assignedOnly));
    setIsTitulaireOfClass(Boolean(res.isTitulaireOfClass));
    if (Array.isArray(res.activePeriodCodes) && res.activePeriodCodes.length > 0) {
      setActivePeriodCodes(res.activePeriodCodes);
    }
    if (res.teacherProfile) setTeacherProfile(res.teacherProfile);
    if (Array.isArray(res.teacherSchedule)) setTeacherSchedule(res.teacherSchedule);
    if (res.todayCheckins && typeof res.todayCheckins === 'object') setTodayCheckins(res.todayCheckins);
    if (res.attendanceWindow) setAttendanceWindow(res.attendanceWindow);
    setPendingUnlocksCount(res.pendingUnlocksCount || 0);
    setPermissions(res.permissions || []);

    if (res.selectedClassId && res.selectedClassId !== selectedClassId) {
      setSelectedClassId(res.selectedClassId || '');
    }
    if ((!selectedSubjectId || !(res.subjects || []).some((s: any) => s.id === selectedSubjectId)) && res.subjects?.length) {
      setSelectedSubjectId(res.subjects[0].id);
    }
    if ((!selectedStudentId || !(res.students || []).some((s: any) => s.id === selectedStudentId)) && res.students?.length) {
      setSelectedStudentId(res.students[0].id);
    }

    const pMap: Record<string, 'PRESENT' | 'ABSENT' | 'RETARD' | 'EXCUSE'> = {};
    const mMap: Record<string, string> = {};
    for (const s of res.students || []) pMap[s.id] = 'PRESENT';
    for (const p of res.todayPresences || []) {
      pMap[p.eleve_id] = p.statut || 'PRESENT';
      if (p.motif) mMap[p.eleve_id] = p.motif;
    }
    setPresenceMap(pMap);
    setPresenceMotifs(mMap);
  }, [selectedClassId, selectedSubjectId, selectedStudentId]);

  const loadContext = useCallback(async (clsId = selectedClassId) => {
    setLoading(true);
    setFeedback(null);
    try {
      if (isOffline) {
        const cached = loadOfflineTeacherContext(clsId);
        if (cached) {
          applyContextData(cached);
        } else {
          setFeedback({ type: 'err', text: 'Aucune donnée locale en cache pour cette classe.' });
        }
        return;
      }

      const qs = new URLSearchParams({ date: today });
      if (clsId) qs.set('classId', clsId);
      const res = await lanRequest<{
        assignedOnly: boolean;
        isTitulaireOfClass: boolean;
        selectedClassId: string;
        activePeriodCodes?: string[];
        teacherProfile?: TeacherProfile;
        classes: TeacherClass[];
        subjects: TeacherSubject[];
        students: StudentItem[];
        todayPresences: PresenceItem[];
        existingCotes: CoteItem[];
        pendingUnlocksCount: number;
        permissions: PermissionItem[];
      }>(`/api/lan/teacher/context?${qs.toString()}`);

      saveOfflineTeacherContext(res.selectedClassId || clsId, res);
      applyContextData(res);
    } catch (e: any) {
      const cached = loadOfflineTeacherContext(clsId);
      if (cached) {
        applyContextData(cached);
      } else {
        setFeedback({ type: 'err', text: e?.message || 'Erreur de chargement.' });
      }
    } finally {
      setLoading(false);
    }
  }, [selectedClassId, today, isOffline, applyContextData]);

  useEffect(() => {
    loadContext(selectedClassId);
  }, [selectedClassId, today]);

  // Restaurer le brouillon auto persistant des nouvelles cellules
  useEffect(() => {
    if (!selectedClassId || !selectedSubjectId) return;
    try {
      const saved = localStorage.getItem(draftStorageKey);
      setNewCellDrafts(saved ? JSON.parse(saved) : {});
    } catch {
      setNewCellDrafts({});
    }
    setCorrectionMode(false);
    setCorrectionDrafts({});
  }, [draftStorageKey]);

  // Charger documents (les bulletins ne sont pas chargés sur l'interface enseignant mobile)
  useEffect(() => {
    if (activeSection !== 'documents' || !selectedClassId) return;
    lanRequest<DocumentsData>(`/api/lan/teacher/documents?classId=${encodeURIComponent(selectedClassId)}`)
      .then(setDocsData)
      .catch(() => setDocsData(null));
  }, [activeSection, selectedClassId]);

  const loadEvaluations = useCallback(async (clsId = selectedClassId) => {
    if (!clsId) return;
    setEvalsLoading(true);
    try {
      if (isOffline) {
        setEvaluations(loadOfflineEvaluations(clsId));
        return;
      }
      const res = await lanRequest<{ evaluations: EvaluationItem[] }>(
        `/api/lan/teacher/evaluations?classId=${encodeURIComponent(clsId)}`
      );
      const list = res.evaluations || [];
      setEvaluations(list);
      saveOfflineEvaluations(clsId, list);
    } catch {
      setEvaluations(loadOfflineEvaluations(clsId));
    } finally {
      setEvalsLoading(false);
    }
  }, [selectedClassId, isOffline]);

  const loadTeacherSchedule = useCallback(async () => {
    if (isOffline) return;
    try {
      const qs = new URLSearchParams({ date: today });
      if (selectedClassId) qs.set('classId', selectedClassId);
      const res = await lanRequest<{
        teacherSchedule?: ScheduleSlot[];
        todayCheckins?: Record<string, ScheduleCheckin>;
        attendanceWindow?: AttendanceWindow;
      }>(`/api/lan/teacher/schedule?${qs.toString()}`);
      if (Array.isArray(res.teacherSchedule)) setTeacherSchedule(res.teacherSchedule);
      if (res.todayCheckins && typeof res.todayCheckins === 'object') setTodayCheckins(res.todayCheckins);
      if (res.attendanceWindow) setAttendanceWindow(res.attendanceWindow);
    } catch {
      // Repli silencieux sur loadContext si ancien serveur
      loadContext(selectedClassId);
    }
  }, [isOffline, today, selectedClassId, loadContext]);

  useEffect(() => {
    if (activeSection === 'schedule') {
      loadTeacherSchedule();
    }
  }, [activeSection, loadTeacherSchedule]);

  useEffect(() => {
    if (activeSection === 'evaluations' && selectedClassId) {
      loadEvaluations(selectedClassId);
    }
  }, [activeSection, selectedClassId, loadEvaluations]);

  const openEditEvalModal = (e: React.MouseEvent, ev: EvaluationItem) => {
    e.stopPropagation();
    setEditingEvalId(ev.id);
    setNewEvalTitre(ev.titre);
    setNewEvalType(ev.type);
    setNewEvalMatiereId(ev.matiereId);
    setNewEvalPeriode(ev.periode);
    setNewEvalStatut(ev.statut);
    setNewEvalDateEmission(ev.dateEmission || ev.dateEpreuve || today);
    setNewEvalDate(ev.dateEpreuve || today);
    setNewEvalDateRemise(ev.dateRemise || '');
    setNewEvalDateDerogation(ev.dateDerogation || '');
    setNewEvalMax(String(ev.maxPoints || 10));
    setNewEvalRemarques(ev.remarques || '');
    setShowNewEvalModal(true);
  };

  const handleCreateEvaluation = async (e: React.FormEvent) => {
    e.preventDefault();
    const matId = newEvalMatiereId || selectedSubjectId || subjects[0]?.id || '';
    if (!selectedClassId || !matId || !newEvalTitre.trim()) return;
    setSaving(true);
    setFeedback(null);
    const payload = {
      ...(editingEvalId ? { evaluationId: editingEvalId } : {}),
      classId: selectedClassId,
      matiereId: matId,
      titre: newEvalTitre.trim(),
      type: newEvalType,
      periode: newEvalPeriode || activePeriodCodes[0] || (isMaternelle ? 'T1' : 'P1'),
      statut: newEvalStatut,
      dateEmission: newEvalDateEmission || newEvalDate,
      dateEpreuve: newEvalDate,
      dateRemise: newEvalDateRemise || undefined,
      dateDerogation: newEvalDateDerogation || undefined,
      maxPoints: Number(newEvalMax) || 10,
      remarques: newEvalRemarques.trim(),
    };
    const endpoint = editingEvalId ? '/api/lan/teacher/evaluations/update' : '/api/lan/teacher/evaluations';

    const queueOfflineEval = () => {
      enqueueOfflineAction(endpoint, payload, `${editingEvalId ? 'Modif.' : 'Épreuve'} : ${payload.titre}`);
      const subObj = subjects.find((s) => s.id === matId);
      const updated = editingEvalId
        ? evaluations.map((ev) =>
            ev.id === editingEvalId
              ? {
                  ...ev,
                  titre: payload.titre,
                  type: payload.type,
                  periode: payload.periode,
                  statut: payload.statut,
                  dateEmission: payload.dateEmission,
                  dateEpreuve: payload.dateEpreuve,
                  dateRemise: payload.dateRemise,
                  dateDerogation: payload.dateDerogation,
                  maxPoints: payload.maxPoints,
                  remarques: payload.remarques,
                }
              : ev
          )
        : [
            {
              id: `local_epr_${Date.now()}`,
              classeId: selectedClassId,
              matiereId: matId,
              nomMatiere: subObj?.nom || 'Matière',
              titre: payload.titre,
              type: payload.type,
              periode: payload.periode,
              dateEmission: payload.dateEmission,
              dateEpreuve: payload.dateEpreuve,
              dateRemise: payload.dateRemise,
              dateDerogation: payload.dateDerogation,
              maxPoints: payload.maxPoints,
              statut: payload.statut,
              remarques: payload.remarques,
              notes: {},
              stats: { gradedCount: 0, passCount: 0, passRate: null, avgScore: null },
            } as EvaluationItem,
            ...evaluations,
          ];
      setEvaluations(updated);
      saveOfflineEvaluations(selectedClassId, updated);
      onQueueChange?.();
      setShowNewEvalModal(false);
      setEditingEvalId(null);
      setNewEvalTitre('');
      setNewEvalDateRemise('');
      setNewEvalDateDerogation('');
      setNewEvalRemarques('');
      setFeedback({ type: 'ok', text: 'Épreuve enregistrée en local — synchronisation automatique dès reconnexion à l’école.' });
    };

    try {
      if (isOffline) {
        queueOfflineEval();
        return;
      }
      await lanRequest(endpoint, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setShowNewEvalModal(false);
      setEditingEvalId(null);
      setNewEvalTitre('');
      setNewEvalDateRemise('');
      setNewEvalDateDerogation('');
      setNewEvalRemarques('');
      setFeedback({
        type: 'ok',
        text: editingEvalId
          ? 'Évaluation mise à jour et synchronisée avec le PC central.'
          : 'Évaluation enregistrée et synchronisée avec le PC central.',
      });
      await loadEvaluations(selectedClassId);
    } catch (err: any) {
      const msg = String(err?.message || '');
      if (/fetch|network|abort|timeout|OFFLINE/i.test(msg)) {
        queueOfflineEval();
      } else {
        setFeedback({
          type: 'err',
          text: /route introuvable|404/i.test(msg)
            ? 'Redémarrez Ecolisa Desktop sur le PC central pour activer la synchronisation des évaluations.'
            : msg || 'Impossible d’enregistrer l’évaluation.',
        });
      }
    } finally {
      setSaving(false);
    }
  };

  const handleToggleEvalPeriod = async (e: React.MouseEvent, ev: EvaluationItem) => {
    e.stopPropagation();
    const nextVal = !ev.integreeRegistre;
    const payload = {
      evaluationId: ev.id,
      includeInPeriod: nextVal,
      targetPeriod: ev.periode,
    };
    // Mise à jour optimiste immédiate
    const updated = evaluations.map((item) =>
      item.id === ev.id ? { ...item, integreeRegistre: nextVal } : item
    );
    setEvaluations(updated);
    saveOfflineEvaluations(selectedClassId, updated);

    try {
      if (isOffline) {
        enqueueOfflineAction('/api/lan/teacher/evaluations/toggle-period', payload, `Période ${ev.periode} · ${ev.titre}`);
        onQueueChange?.();
        setFeedback({
          type: 'ok',
          text: nextVal
            ? `Évaluation retenue pour ${ev.periode} (synchronisation auto dès retour à l’école).`
            : `Évaluation retirée du calcul de ${ev.periode} (en local).`,
        });
        return;
      }
      const res = await lanRequest<{ attributedCount?: number; skippedExisting?: number; validationStatut?: string }>(
        '/api/lan/teacher/evaluations/toggle-period',
        {
          method: 'POST',
          body: JSON.stringify(payload),
        }
      );
      const nextValStatut = (res.validationStatut as any) || (nextVal ? (isDirection ? 'VALIDEE' : 'EN_ATTENTE') : null);
      setEvaluations((prev) =>
        prev.map((item) =>
          item.id === ev.id ? { ...item, integreeRegistre: nextVal, validationStatut: nextValStatut } : item
        )
      );
      const attrMsg =
        res.attributedCount && res.attributedCount > 0
          ? ` — ${res.attributedCount} note(s) attribuée(s) automatiquement dans la grille ${ev.periode}${
              res.skippedExisting ? ` (${res.skippedExisting} déjà remplie(s) préservée(s))` : ''
            }.`
          : !isDirection && nextVal
          ? ' — en attente d’approbation par la Direction / Préfet.'
          : '.';
      setFeedback({
        type: 'ok',
        text: nextVal
          ? `« ${ev.titre} » proposée pour la période ${ev.periode}${attrMsg}`
          : `« ${ev.titre} » retirée de la période ${ev.periode}.`,
      });
      if (res.attributedCount && res.attributedCount > 0) {
        await loadContext(selectedClassId);
      }
    } catch (err: any) {
      if (/fetch|network|abort|timeout|OFFLINE/i.test(String(err?.message || ''))) {
        enqueueOfflineAction('/api/lan/teacher/evaluations/toggle-period', payload, `Période ${ev.periode} · ${ev.titre}`);
        onQueueChange?.();
      } else {
        setFeedback({ type: 'err', text: err?.message || 'Impossible de modifier la prise en compte.' });
      }
    }
  };

  const openEvalGrading = (ev: EvaluationItem) => {
    const drafts: Record<string, string> = {};
    for (const st of students) {
      const existing = ev.notes?.[st.id];
      drafts[st.id] = existing !== undefined && existing !== null ? String(existing) : '';
    }
    setEvalScoreDrafts(drafts);
    setGradingEval(ev);
  };

  const handleSaveEvalScores = async () => {
    if (!gradingEval) return;
    setSaving(true);
    setFeedback(null);
    try {
      const notesPayload: Record<string, number> = {};
      for (const [elId, val] of Object.entries(evalScoreDrafts)) {
        if (val !== '' && !Number.isNaN(Number(val))) {
          notesPayload[elId] = Number(val);
        }
      }
      const res = await lanRequest<{ saved: number; attributedCount?: number; skippedExisting?: number }>(
        '/api/lan/teacher/evaluations/scores',
        {
          method: 'POST',
          body: JSON.stringify({
            evaluationId: gradingEval.id,
            notes: notesPayload,
          }),
        }
      );
      setGradingEval(null);
      const attrText =
        res.attributedCount && res.attributedCount > 0
          ? ` · ${res.attributedCount} attribuée(s) automatiquement dans la grille ${gradingEval.periode}${
              res.skippedExisting ? ` (${res.skippedExisting} déjà remplie(s) préservée(s))` : ''
            }`
          : '';
      setFeedback({ type: 'ok', text: `${res.saved} note(s) enregistrée(s) et verrouillée(s)${attrText}.` });
      await loadEvaluations(selectedClassId);
      if (res.attributedCount && res.attributedCount > 0) {
        await loadContext(selectedClassId);
      }
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Échec de l’enregistrement des notes.' });
    } finally {
      setSaving(false);
    }
  };

  const currentClass = classes.find((c) => c.id === selectedClassId);
  const currentSubject = subjects.find((s) => s.id === selectedSubjectId);
  const isMaternelle = (currentClass?.cycle_id || '').toUpperCase() === 'MATERNELLE';
  const baseMax = currentSubject?.maxScore || 20;
  const examMax = currentSubject?.maxExamen || baseMax * 2;
  const allPeriods = isMaternelle ? PERIODS_MATERNELLE : PERIODS_EPST;

  const visiblePeriods = useMemo(() => {
    if (isMaternelle || semesterView === 'ALL') return allPeriods;
    return allPeriods.filter((p) => (semesterView === 'S1' ? p.sem === 1 : p.sem === 2));
  }, [allPeriods, isMaternelle, semesterView]);

  // Map complète des cotes enregistrées en SQLite : `${eleveId}::${matiereId}::${periodCode}` -> CoteItem
  const savedGridMap = useMemo(() => {
    const map: Record<string, CoteItem> = {};
    for (const c of allCotes) {
      if (!c.matiere_id) continue;
      const pCode = normalizePeriodCode(c.periode);
      map[`${c.eleve_id}::${c.matiere_id}::${pCode}`] = c;
    }
    return map;
  }, [allCotes]);

  const getMaxForPeriod = (p: PeriodDef, subj?: TeacherSubject | null) => {
    const s = subj || currentSubject;
    const bm = s?.maxScore || 20;
    const em = s?.maxExamen || bm * 2;
    return p.isExam ? em : bm;
  };

  const isPeriodOpen = useCallback(
    (code: string) => isDirection || activePeriodCodes.includes(code),
    [isDirection, activePeriodCodes]
  );

  const handleCellEdit = (eleveId: string, matiereId: string, period: PeriodDef, raw: string, subj?: TeacherSubject | null) => {
    const clean = raw.replace(/\s/g, '').replace(',', '.');
    if (clean !== '' && !/^\d{0,3}(\.\d{0,2})?$/.test(clean)) return;
    const max = getMaxForPeriod(period, subj);
    if (clean !== '' && Number(clean) > max) return;

    const key = `${eleveId}::${matiereId}::${period.code}`;
    const saved = savedGridMap[key];

    if (saved && !isDirection) {
      // Cellule verrouillée : uniquement modifiable dans le brouillon de correction
      if (!correctionMode) return;
      setCorrectionDrafts((prev) => {
        const next = { ...prev };
        if (clean === '' || Number(clean) === Number(saved.score)) {
          delete next[key];
        } else {
          next[key] = clean;
        }
        return next;
      });
      return;
    }

    // Interdire la saisie sur une période qui n'est pas en cours
    if (!saved && !isPeriodOpen(period.code)) return;

    setNewCellDrafts((prev) => {
      const next = { ...prev, [key]: clean };
      if (clean === '') delete next[key];
      try {
        localStorage.setItem(draftStorageKey, JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  // Nombre de nouvelles saisies en brouillon
  const pendingNewCount = Object.keys(newCellDrafts).length;
  // Nombre de propositions de correction en brouillon
  const pendingCorrectionCount = Object.keys(correctionDrafts).length;

  // ── SURVEILLANCE TEMPS RÉEL DES HORAIRES (RAPPEL 15 MIN + ALERTE RETARD + NOTIF TÉLÉPHONE) ──
  const parseHHMM = (hhmm: string) => {
    const m = String(hhmm || '').match(/^(\d{1,2}):(\d{2})/);
    return m ? Number(m[1]) * 60 + Number(m[2]) : -1;
  };

  const sendPhoneAlert = useCallback((title: string, body: string, idNum: number) => {
    try {
      const cap = (window as any)?.Capacitor;
      const plugin = cap?.Plugins?.EcolisaDiscovery;
      if (plugin && typeof plugin.sendLocalNotification === 'function') {
        plugin.sendLocalNotification({ title, body, id: idNum }).catch(() => {});
        return;
      }
      if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        new Notification(title, { body });
      }
    } catch {}
  }, []);

  useEffect(() => {
    const t = setInterval(() => {
      const d = new Date();
      setNowMinutesTick(d.getHours() * 60 + d.getMinutes());
    }, 30000);
    return () => clearInterval(t);
  }, []);

  const liveScheduleAlerts = useMemo(() => {
    const todaySlots = teacherSchedule.filter((s) => s.isToday);
    let upcomingSoon: { slot: ScheduleSlot; minsLeft: number } | null = null;
    let lateSlot: { slot: ScheduleSlot; delayMins: number } | null = null;
    let activeSlot: ScheduleSlot | null = null;

    for (const sl of todaySlots) {
      const st = parseHHMM(sl.heureDebut);
      const en = parseHHMM(sl.heureFin);
      if (st < 0 || en <= st) continue;
      const diffToStart = st - nowMinutesTick;
      if (diffToStart > 0 && diffToStart <= 15 && !upcomingSoon) {
        upcomingSoon = { slot: sl, minsLeft: diffToStart };
      }
      if (nowMinutesTick >= st && nowMinutesTick <= en) {
        activeSlot = sl;
        const delay = nowMinutesTick - st;
        if (delay >= 5 && !todayCheckins[sl.id] && !lateSlot) {
          lateSlot = { slot: sl, delayMins: delay };
        }
      }
    }
    return { todaySlots, upcomingSoon, lateSlot, activeSlot };
  }, [teacherSchedule, nowMinutesTick, todayCheckins]);

  useEffect(() => {
    if (liveScheduleAlerts.upcomingSoon) {
      const { slot, minsLeft } = liveScheduleAlerts.upcomingSoon;
      const k = `soon::${today}::${slot.id}`;
      if (!notifiedSlotsRef.current.has(k)) {
        notifiedSlotsRef.current.add(k);
        sendPhoneAlert(
          `Cours dans ${minsLeft} min · ${slot.matiereNom}`,
          `${slot.classeNom}${slot.salle ? ` (${slot.salle})` : ''} commence à ${slot.heureDebut}.`,
          1001
        );
      }
    }
    if (liveScheduleAlerts.lateSlot) {
      const { slot, delayMins } = liveScheduleAlerts.lateSlot;
      const k = `late::${today}::${slot.id}`;
      if (!notifiedSlotsRef.current.has(k)) {
        notifiedSlotsRef.current.add(k);
        sendPhoneAlert(
          `Retard détecté (+${delayMins} min) · ${slot.matiereNom}`,
          `Votre cours en ${slot.classeNom} a commencé à ${slot.heureDebut}. Confirmez votre arrivée ou justifiez depuis l'application.`,
          1002
        );
      }
    }
  }, [liveScheduleAlerts, today, sendPhoneAlert]);

  const handleScheduleCheckin = async (
    slot: ScheduleSlot,
    statut: 'PRESENT' | 'RETARD' | 'JUSTIFIE_RETARD' | 'EMPECHEMENT',
    motifText = ''
  ) => {
    setSaving(true);
    setFeedback(null);
    const st = parseHHMM(slot.heureDebut);
    const delayMinutes = st >= 0 ? Math.max(0, nowMinutesTick - st) : 0;
    const effectiveStatut = statut === 'PRESENT' && delayMinutes >= 5 ? 'RETARD' : statut;
    const payload = {
      slotId: slot.id,
      date: today,
      statut: effectiveStatut,
      motif: motifText.trim() || undefined,
      delayMinutes,
      matiereNom: slot.matiereNom,
      classeNom: slot.classeNom,
      heureDebut: slot.heureDebut,
    };

    const applyLocal = () => {
      setTodayCheckins((prev) => ({
        ...prev,
        [slot.id]: {
          slotId: slot.id,
          statut: effectiveStatut,
          motif: motifText.trim() || undefined,
          delayMinutes,
          checkedAt: new Date().toISOString(),
        },
      }));
    };

    try {
      if (isOffline) {
        enqueueOfflineAction('/api/lan/teacher/schedule/checkin', payload, `Horaire · ${slot.matiereNom}`);
        applyLocal();
        onQueueChange?.();
        setJustifySlot(null);
        setJustifyMotif('');
        setFeedback({ type: 'ok', text: 'Enregistré en local — sera transmis à la Direction dès reconnexion.' });
        return;
      }
      await lanRequest('/api/lan/teacher/schedule/checkin', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      applyLocal();
      setJustifySlot(null);
      setJustifyMotif('');
      setFeedback({
        type: 'ok',
        text:
          effectiveStatut === 'PRESENT'
            ? `Présence confirmée pour ${slot.matiereNom} (${slot.classeNom}).`
            : effectiveStatut === 'EMPECHEMENT'
            ? `Empêchement transmis à la Direction pour ${slot.matiereNom}.`
            : `Justification de retard (+${delayMinutes} min) transmise à la Direction.`,
      });
    } catch (e: any) {
      if (/fetch|network|abort|timeout|OFFLINE/i.test(String(e?.message || ''))) {
        enqueueOfflineAction('/api/lan/teacher/schedule/checkin', payload, `Horaire · ${slot.matiereNom}`);
        applyLocal();
        onQueueChange?.();
        setJustifySlot(null);
        setJustifyMotif('');
        setFeedback({ type: 'ok', text: 'Enregistré en local — sera transmis à la Direction dès reconnexion.' });
      } else {
        setFeedback({ type: 'err', text: e?.message || 'Impossible d’enregistrer le pointage.' });
      }
    } finally {
      setSaving(false);
    }
  };

  // Options MobileSelect (uniquement les classes rattachées à une salle physique lorsqu'elles existent)
  const selectableClasses = useMemo(() => {
    const withRoom = classes.filter((c) => Boolean(c.salle && c.salle.trim()));
    return withRoom.length > 0 ? withRoom : classes;
  }, [classes]);

  const classOptions: MobileSelectOption[] = useMemo(
    () =>
      selectableClasses.map((c) => ({
        value: c.id,
        label: c.salle ? `${c.nom} · ${c.salle}` : c.nom,
        subtitle: [c.cycle_id, c.option_code, c.isTitulaire ? 'Titulaire' : 'Cours'].filter(Boolean).join(' · '),
        badge: c.salle || undefined,
      })),
    [selectableClasses]
  );

  const subjectOptions: MobileSelectOption[] = useMemo(() => {
    const catLabels: Record<string, string> = {
      LANGUES: 'Domaine des Langues',
      SCIENCES_EXACTES: 'Mathématiques, Sciences & Technologie',
      SCIENCES_HUMAINES: 'Univers Social & Environnement',
      EVEIL_ART: 'Arts & Éveil',
      PRATIQUE: 'Développement Personnel & Pratique',
      RELIGIEUSE: 'Éducation Religieuse',
      GENERAL: 'Cours Généraux',
    };
    const cotesCountBySubj: Record<string, number> = {};
    for (const c of allCotes) {
      if (c.matiere_id) cotesCountBySubj[c.matiere_id] = (cotesCountBySubj[c.matiere_id] || 0) + 1;
    }
    return subjects.map((s) => {
      const cnt = cotesCountBySubj[s.id] || 0;
      return {
        value: s.id,
        label: s.nom,
        subtitle: cnt > 0 ? `${s.code} · ${cnt} cote(s) chargée(s)` : s.code,
        badge: `/${s.maxScore}`,
        group: catLabels[String(s.categorie || '').toUpperCase()] || 'Autres matières',
      };
    });
  }, [subjects, allCotes]);

  const studentOptions: MobileSelectOption[] = useMemo(
    () =>
      students.map((s, i) => ({
        value: s.id,
        label: `${i + 1}. ${s.nom} ${s.postnom || ''} ${s.prenom}`.replace(/\s+/g, ' ').trim(),
        subtitle: s.registration_number || 'Sans matricule',
        badge: s.sexe || 'M',
      })),
    [students]
  );

  // Statistiques présence
  const attendanceStats = useMemo(() => {
    let present = 0, absent = 0, retard = 0, excuse = 0;
    for (const s of students) {
      const v = presenceMap[s.id] || 'PRESENT';
      if (v === 'PRESENT') present++;
      else if (v === 'ABSENT') absent++;
      else if (v === 'RETARD') retard++;
      else excuse++;
    }
    return { present, absent, retard, excuse, total: students.length };
  }, [students, presenceMap]);

  // Calcul des totaux d'une ligne (eleveId + matiereId)
  const computeRowTotals = (eleveId: string, matiereId: string, subj?: TeacherSubject | null) => {
    const getVal = (pCode: string): number | null => {
      const key = `${eleveId}::${matiereId}::${pCode}`;
      if (correctionDrafts[key] !== undefined) return Number(correctionDrafts[key]);
      if (newCellDrafts[key] !== undefined && newCellDrafts[key] !== '') return Number(newCellDrafts[key]);
      if (savedGridMap[key]) return Number(savedGridMap[key].score);
      return null;
    };

    let s1 = 0, s1Max = 0, s2 = 0, s2Max = 0, total = 0, totalMax = 0;
    for (const p of allPeriods) {
      const v = getVal(p.code);
      if (v !== null && !Number.isNaN(v)) {
        const mx = getMaxForPeriod(p, subj);
        total += v;
        totalMax += mx;
        if (p.sem === 1) { s1 += v; s1Max += mx; }
        else { s2 += v; s2Max += mx; }
      }
    }
    const pct = totalMax > 0 ? Math.round((total / totalMax) * 1000) / 10 : null;
    return { s1, s1Max, s2, s2Max, total, totalMax, pct };
  };

  const handleSaveAttendance = async () => {
    if (!selectedClassId || students.length === 0) return;
    setSaving(true);
    setFeedback(null);
    const items = students.map((s) => ({
      eleveId: s.id,
      statut: presenceMap[s.id] || 'PRESENT',
      motif: presenceMotifs[s.id] || undefined,
    }));
    const payload = { classId: selectedClassId, date: today, items };

    const queueOffline = () => {
      enqueueOfflineAction('/api/lan/teacher/presences', payload, `Appel du ${today}`);
      onQueueChange?.();
      setFeedback({
        type: 'ok',
        text: 'Appel enregistré en local — synchronisation automatique dès retour sur le Wi-Fi de l’école.',
      });
    };

    try {
      if (isOffline) {
        queueOffline();
        return;
      }
      const res = await lanRequest<{ saved: number; presents: number; absents: number }>(
        '/api/lan/teacher/presences',
        {
          method: 'POST',
          body: JSON.stringify(payload),
        }
      );
      setFeedback({
        type: 'ok',
        text: `Registre synchronisé : ${res.presents} présent(s), ${res.absents} absent(s).`,
      });
    } catch (e: any) {
      if (/fetch|network|abort|timeout|OFFLINE/i.test(String(e?.message || ''))) {
        queueOffline();
      } else {
        setFeedback({ type: 'err', text: e?.message || 'Échec de l’enregistrement.' });
      }
    } finally {
      setSaving(false);
    }
  };

  const handleSaveNewGrades = async () => {
    if (!selectedClassId || pendingNewCount === 0) return;
    setSaving(true);
    setFeedback(null);
    const entries = Object.entries(newCellDrafts)
      .filter(([, v]) => v !== '' && !Number.isNaN(Number(v)))
      .map(([key, v]) => {
        const [eleveId, matiereId, periode] = key.split('::');
        const subjObj = subjects.find((s) => s.id === matiereId);
        const pDef = allPeriods.find((p) => p.code === periode);
        return {
          eleveId,
          matiereId,
          periode,
          score: Number(v),
          maxScore: pDef ? getMaxForPeriod(pDef, subjObj) : (subjObj?.maxScore || 20),
        };
      });
    const payload = {
      classId: selectedClassId,
      matiereId: selectedSubjectId,
      entries,
    };

    const queueOffline = () => {
      enqueueOfflineAction('/api/lan/teacher/grades', payload, `${entries.length} cote(s)`);
      // Mettre à jour l'affichage local immédiatement
      const optimistic: CoteItem[] = entries.map((en) => ({
        id: `local_cote_${Date.now()}_${en.eleveId}_${en.periode}`,
        eleve_id: en.eleveId,
        matiere_id: en.matiereId,
        periode: en.periode,
        type: en.periode.startsWith('EX') ? 'EXAMEN' : 'INTERROGATION',
        score: en.score,
        max_score: en.maxScore,
      }));
      setAllCotes((prev) => [...prev, ...optimistic]);
      try {
        localStorage.removeItem(draftStorageKey);
      } catch {}
      setNewCellDrafts({});
      onQueueChange?.();
      setFeedback({
        type: 'ok',
        text: `${entries.length} cote(s) enregistrée(s) en local — synchronisation automatique dès reconnexion à l’école.`,
      });
    };

    try {
      if (isOffline) {
        queueOffline();
        return;
      }
      const res = await lanRequest<{ savedCount: number; lockedSkipped: number }>(
        '/api/lan/teacher/grades',
        {
          method: 'POST',
          body: JSON.stringify(payload),
        }
      );

      try {
        localStorage.removeItem(draftStorageKey);
      } catch {}
      setNewCellDrafts({});

      setFeedback({
        type: 'ok',
        text: `${res.savedCount} nouvelle(s) cote(s) enregistrée(s) et verrouillée(s) sur le PC central${
          res.lockedSkipped > 0 ? ` (${res.lockedSkipped} cellule(s) verrouillée(s) protégée(s))` : ''
        }.`,
      });
      await loadContext(selectedClassId);
    } catch (e: any) {
      if (/fetch|network|abort|timeout|OFFLINE/i.test(String(e?.message || ''))) {
        queueOffline();
      } else {
        setFeedback({ type: 'err', text: e?.message || 'Erreur lors de la synchronisation.' });
      }
    } finally {
      setSaving(false);
    }
  };

  const handleSubmitCorrections = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!correctionMotif.trim() || pendingCorrectionCount === 0) return;
    setSaving(true);
    setFeedback(null);
    try {
      const proposedChanges = Object.entries(correctionDrafts)
        .map(([key, newVal]) => {
          const [eleveId, matiereId, periodCode] = key.split('::');
          const saved = savedGridMap[key];
          const st = students.find((s) => s.id === eleveId);
          const subjObj = subjects.find((s) => s.id === matiereId);
          const pDef = allPeriods.find((p) => p.code === periodCode);
          if (!saved) return null;
          return {
            coteId: saved.id,
            periodCode,
            eleveId,
            eleveNom: st ? `${st.nom} ${st.prenom}${subjObj ? ` · ${subjObj.nom}` : ''}`.trim() : 'Élève',
            oldScore: Number(saved.score),
            newScore: Number(newVal),
            maxScore: pDef ? getMaxForPeriod(pDef, subjObj) : (subjObj?.maxScore || 20),
          };
        })
        .filter(Boolean);

      await lanRequest('/api/lan/teacher/request-unlock', {
        method: 'POST',
        body: JSON.stringify({
          classeId: selectedClassId,
          classeNom: currentClass?.nom || '',
          matiereId: selectedSubjectId,
          matiereNom: currentSubject?.nom || '',
          motif: correctionMotif.trim(),
          proposedChanges,
        }),
      });

      setCorrectionDrafts({});
      setCorrectionMotif('');
      setCorrectionMode(false);
      setShowSubmitCorrectionModal(false);
      setFeedback({
        type: 'ok',
        text: `${proposedChanges.length} proposition(s) de correction envoyée(s) à la Direction pour approbation.`,
      });
      await loadContext(selectedClassId);
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Échec de l’envoi de la demande.' });
    } finally {
      setSaving(false);
    }
  };

  // ═══════════════════════════════════════════════════════════════════════════
  // PROTECTION STRICTE : ENSEIGNANT SANS SALLE ATTRIBUÉE
  // ═══════════════════════════════════════════════════════════════════════════
  if (!loading && classes.length === 0) {
    return (
      <div className="p-4 max-w-xl mx-auto">
        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-800/70 shadow-sm space-y-3 text-center">
          <div className="w-12 h-12 rounded-2xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 flex items-center justify-center mx-auto">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <h3 className="text-sm font-black text-slate-900 dark:text-white">
            Accès strictement réservé à vos salles
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            Aucune classe ni aucun cours ne vous est encore attribué dans le système central. Par mesure de confidentialité, seuls les élèves de vos classes affectées sont visibles. Contactez la Direction pour lier votre profil à vos salles.
          </p>
          <button
            type="button"
            onClick={() => loadContext('')}
            className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold inline-flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Vérifier mes affectations</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="p-3.5 pb-24 max-w-4xl mx-auto space-y-3">
      {/* Barre de sélection compacte de la salle affectée */}
      <div className="eco-card p-3 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-500">
              {assignedOnly ? 'Ma salle affectée' : 'Classe / Salle'}
            </span>
            {assignedOnly && (
              <span className="px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 text-[9px] font-bold">
                Accès filtré
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => loadContext(selectedClassId)}
            className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 flex items-center gap-1"
          >
            <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
            <span>Sync</span>
          </button>
        </div>
        <MobileSelect
          value={selectedClassId}
          options={classOptions}
          onChange={setSelectedClassId}
          placeholder="Choisir une classe..."
          compact
          icon={<Users className="w-3.5 h-3.5" />}
        />
      </div>

      {feedback && (
        <div
          className={`p-3 rounded-xl text-xs font-semibold flex items-center gap-2 border ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
              : 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800'
          }`}
        >
          {feedback.type === 'ok' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
          <span className="flex-1">{feedback.text}</span>
        </div>
      )}

      {/* 1. DASHBOARD ENSEIGNANT */}
      {activeSection === 'dashboard' && (
        <div className="space-y-3">
          {/* Alerte temps réel d'horaire sur le Tableau de bord (Rappel 15 min / Retard / Cours en cours) */}
          {liveScheduleAlerts.lateSlot ? (
            <div className="eco-card p-3.5 border-l-[3px] border-l-rose-500 bg-rose-500/5 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-rose-600">
                    Retard détecté (+{liveScheduleAlerts.lateSlot.delayMins} min)
                  </p>
                  <p className="text-xs font-bold mt-0.5 truncate" style={{ color: 'var(--text-primary)' }}>
                    {liveScheduleAlerts.lateSlot.slot.matiereNom} · {liveScheduleAlerts.lateSlot.slot.classeNom}
                  </p>
                  <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    Début prévu : {liveScheduleAlerts.lateSlot.slot.heureDebut}
                    {liveScheduleAlerts.lateSlot.slot.salle ? ` · ${liveScheduleAlerts.lateSlot.slot.salle}` : ''}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleScheduleCheckin(liveScheduleAlerts.lateSlot!.slot, 'PRESENT')}
                  className="flex-1 py-2 rounded-lg bg-emerald-600 text-white text-[11px] font-semibold"
                >
                  Je suis arrivé
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setJustifySlot(liveScheduleAlerts.lateSlot!.slot);
                    setJustifyType('JUSTIFIE_RETARD');
                    setJustifyMotif('');
                  }}
                  className="flex-1 py-2 rounded-lg bg-rose-600 text-white text-[11px] font-semibold"
                >
                  Justifier retard
                </button>
              </div>
            </div>
          ) : liveScheduleAlerts.upcomingSoon ? (
            <div className="eco-card p-3.5 border-l-[3px] border-l-indigo-600 bg-indigo-500/5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-wider text-indigo-600">
                  Cours dans {liveScheduleAlerts.upcomingSoon.minsLeft} minute(s)
                </p>
                <p className="text-xs font-bold mt-0.5 truncate" style={{ color: 'var(--text-primary)' }}>
                  {liveScheduleAlerts.upcomingSoon.slot.matiereNom} · {liveScheduleAlerts.upcomingSoon.slot.classeNom}
                </p>
                <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  {liveScheduleAlerts.upcomingSoon.slot.heureDebut}–{liveScheduleAlerts.upcomingSoon.slot.heureFin}
                  {liveScheduleAlerts.upcomingSoon.slot.salle ? ` · ${liveScheduleAlerts.upcomingSoon.slot.salle}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('schedule')}
                className="px-2.5 py-1.5 rounded-lg bg-indigo-600 text-white text-[10px] font-semibold shrink-0"
              >
                Horaire
              </button>
            </div>
          ) : liveScheduleAlerts.activeSlot ? (
            <div className="eco-card p-3.5 border-l-[3px] border-l-emerald-500 bg-emerald-500/5 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-600">Cours en cours</p>
                <p className="text-xs font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                  {liveScheduleAlerts.activeSlot.matiereNom} · {liveScheduleAlerts.activeSlot.classeNom}
                </p>
                <p className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                  {liveScheduleAlerts.activeSlot.heureDebut}–{liveScheduleAlerts.activeSlot.heureFin}
                </p>
              </div>
              {todayCheckins[liveScheduleAlerts.activeSlot.id] ? (
                <span className="px-2 py-1 rounded-md bg-emerald-500/15 text-emerald-700 text-[10px] font-semibold shrink-0">
                  Confirmé
                </span>
              ) : (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleScheduleCheckin(liveScheduleAlerts.activeSlot!, 'PRESENT')}
                  className="px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white text-[10px] font-semibold shrink-0"
                >
                  Confirmer présence
                </button>
              )}
            </div>
          ) : null}

          {/* Carte Profil Enseignant sobre style Ecolisa Desktop */}
          {teacherProfile && (
            <button
              type="button"
              onClick={() => onNavigate('profile')}
              className="w-full eco-card p-3.5 border-l-[3px] border-l-indigo-600 flex items-center justify-between gap-3 text-left active:scale-[0.99] transition"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center font-bold text-sm shrink-0">
                  {teacherProfile.nomComplet
                    .split(' ')
                    .filter(Boolean)
                    .slice(0, 2)
                    .map((w) => w[0]?.toUpperCase())
                    .join('') || 'EN'}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                    {teacherProfile.nomComplet}
                  </p>
                  <p className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
                    {teacherProfile.specialite} · {classes.length} salle(s)
                  </p>
                </div>
              </div>
              <span className="px-2 py-0.5 rounded-md bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 text-[10px] font-semibold shrink-0">
                {isTitulaireOfClass ? 'Titulaire' : 'Enseignant'}
              </span>
            </button>
          )}

          {/* Mes salles / classes affectées directement sur le Tableau de bord */}
          <div className="eco-card p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                Mes salles & classes ({classes.length})
              </p>
              <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                Période active : {activePeriodCodes.join(', ')}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {selectableClasses.map((cls) => {
                const isActive = cls.id === selectedClassId;
                return (
                  <button
                    key={cls.id}
                    type="button"
                    onClick={() => setSelectedClassId(cls.id)}
                    className={`p-3 rounded-lg border text-left transition flex items-center justify-between gap-2 ${
                      isActive
                        ? 'bg-indigo-500/8 border-indigo-500/60'
                        : 'border-slate-200 dark:border-slate-800 hover:border-indigo-300'
                    }`}
                    style={!isActive ? { backgroundColor: 'var(--bg-sunken)' } : undefined}
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                        {cls.nom}
                      </p>
                      <p className="text-[10px] truncate mt-0.5 flex items-center gap-1" style={{ color: 'var(--text-muted)' }}>
                        <MapPin className="w-3 h-3 text-indigo-500 shrink-0" />
                        <span className="truncate">{cls.salle || 'Salle non définie'} · {cls.nombre_eleves ?? 0} élève(s)</span>
                      </p>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-semibold shrink-0 ${
                        cls.isTitulaire
                          ? 'bg-indigo-600 text-white'
                          : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {cls.isTitulaire ? 'Titulaire' : 'Cours'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 tabular-nums">
            <div className="eco-card p-3">
              <p className="text-[10px] font-semibold uppercase" style={{ color: 'var(--text-muted)' }}>Élèves</p>
              <p className="text-xl font-bold mt-0.5" style={{ color: 'var(--text-primary)' }}>{students.length}</p>
              <p className="text-[10px] truncate" style={{ color: 'var(--text-muted)' }}>{currentClass?.salle || currentClass?.nom || '—'}</p>
            </div>
            <div className="eco-card p-3">
              <p className="text-[10px] font-semibold uppercase" style={{ color: 'var(--text-muted)' }}>Présents</p>
              <p className="text-xl font-bold text-emerald-600 mt-0.5">
                {attendanceStats.present}/{attendanceStats.total}
              </p>
              <p className="text-[10px]" style={{ color: 'var(--text-muted)' }}>{attendanceStats.absent} absent(s)</p>
            </div>
            <div className="eco-card p-3">
              <p className="text-[10px] font-semibold uppercase" style={{ color: 'var(--text-muted)' }}>Cotes</p>
              <p className="text-xl font-bold text-indigo-600 mt-0.5">{allCotes.length}</p>
              <p className="text-[10px]" style={{ color: 'var(--text-muted)' }}>{subjects.length} matière(s)</p>
            </div>
            <div className="eco-card p-3">
              <p className="text-[10px] font-semibold uppercase" style={{ color: 'var(--text-muted)' }}>En attente</p>
              <p className="text-xl font-bold text-amber-600 mt-0.5">{pendingUnlocksCount}</p>
              <p className="text-[10px]" style={{ color: 'var(--text-muted)' }}>Validations Direction</p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => onNavigate('schedule')}
              className="eco-card p-3.5 text-left space-y-1.5 active:scale-[0.98] transition"
            >
              <div className="w-8 h-8 rounded-lg bg-violet-500/12 text-violet-600 flex items-center justify-center">
                <Clock className="w-4 h-4" />
              </div>
              <p className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>Mes horaires</p>
              <p className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                {liveScheduleAlerts.todaySlots.length} cours aujourd’hui
              </p>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('evaluations')}
              className="eco-card p-3.5 text-left space-y-1.5 active:scale-[0.98] transition"
            >
              <div className="w-8 h-8 rounded-lg bg-amber-500/12 text-amber-600 flex items-center justify-center">
                <ClipboardList className="w-4 h-4" />
              </div>
              <p className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>Évaluations</p>
              <p className="text-[10px]" style={{ color: 'var(--text-muted)' }}>Interros, devoirs, pratiques</p>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('attendance')}
              className="eco-card p-3.5 text-left space-y-1.5 active:scale-[0.98] transition"
            >
              <div className="w-8 h-8 rounded-lg bg-emerald-500/12 text-emerald-600 flex items-center justify-center">
                <UserCheck className="w-4 h-4" />
              </div>
              <p className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>Registre de présence</p>
              <p className="text-[10px]" style={{ color: 'var(--text-muted)' }}>Appel quotidien de la salle</p>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('grades')}
              className="eco-card p-3.5 text-left space-y-1.5 active:scale-[0.98] transition"
            >
              <div className="w-8 h-8 rounded-lg bg-indigo-500/12 text-indigo-600 flex items-center justify-center">
                <BookOpen className="w-4 h-4" />
              </div>
              <p className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>Grille de cotes EPST</p>
              <p className="text-[10px]" style={{ color: 'var(--text-muted)' }}>P1 · P2 · EX1 · P3 · P4 · EX2</p>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('documents')}
              className="eco-card p-3.5 text-left space-y-1.5 active:scale-[0.98] transition"
            >
              <div className="w-8 h-8 rounded-lg bg-sky-500/12 text-sky-600 flex items-center justify-center">
                <FolderOpen className="w-4 h-4" />
              </div>
              <p className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>Fiches & Liste</p>
              <p className="text-[10px]" style={{ color: 'var(--text-muted)' }}>Élèves et suivi de la salle</p>
            </button>
          </div>
        </div>
      )}

      {/* 1a. GESTION DES HORAIRES DE COURS (TABLEAU HEBDOMADAIRE + LISTE + JUSTIFICATIFS) */}
      {activeSection === 'schedule' && (
        <div className="space-y-3">
          <div className="eco-card p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                  Mes horaires de cours
                </h3>
                <p className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                  {teacherSchedule.length} créneau(x) assigné(s) · Rappel auto 15 min avant chaque cours
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => loadTeacherSchedule()}
                  className="p-1.5 rounded-lg border text-indigo-600 dark:text-indigo-400"
                  style={{ backgroundColor: 'var(--bg-sunken)', borderColor: 'var(--border)' }}
                  aria-label="Actualiser les horaires"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                </button>
                <div
                  className="inline-flex rounded-lg p-0.5 border shrink-0"
                  style={{ backgroundColor: 'var(--bg-sunken)', borderColor: 'var(--border)' }}
                >
                  <button
                    type="button"
                    onClick={() => setScheduleViewMode('TABLE')}
                    className={`px-2 py-1 rounded-md text-[10px] font-semibold transition ${
                      scheduleViewMode === 'TABLE' ? 'bg-indigo-600 text-white' : 'text-slate-500'
                    }`}
                  >
                    Tableau
                  </button>
                  <button
                    type="button"
                    onClick={() => setScheduleViewMode('LIST')}
                    className={`px-2 py-1 rounded-md text-[10px] font-semibold transition ${
                      scheduleViewMode === 'LIST' ? 'bg-indigo-600 text-white' : 'text-slate-500'
                    }`}
                  >
                    Liste
                  </button>
                </div>
              </div>
            </div>

            {scheduleViewMode === 'LIST' && (
              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                {[
                  { id: 'ALL', label: `Semaine (${teacherSchedule.length})` },
                  { id: 'TODAY', label: `Aujourd’hui (${liveScheduleAlerts.todaySlots.length})` },
                  { id: 'Lundi', label: 'Lun' },
                  { id: 'Mardi', label: 'Mar' },
                  { id: 'Mercredi', label: 'Mer' },
                  { id: 'Jeudi', label: 'Jeu' },
                  { id: 'Vendredi', label: 'Ven' },
                  { id: 'Samedi', label: 'Sam' },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setScheduleDayFilter(tab.id)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold shrink-0 transition ${
                      scheduleDayFilter === tab.id
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {scheduleViewMode === 'TABLE' ? (
            teacherSchedule.length === 0 ? (
              <div className="eco-card p-6 text-center space-y-1.5">
                <Clock className="w-7 h-7 mx-auto text-slate-400" />
                <p className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                  Aucun horaire encodé pour votre profil
                </p>
                <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  Votre emploi du temps apparaîtra ici dès que la Direction aura publié vos créneaux.
                </p>
              </div>
            ) : (
              (() => {
                const days = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
                const uniqueRanges = Array.from(
                  new Set(teacherSchedule.map((s) => `${s.heureDebut}–${s.heureFin}`))
                ).sort((a, b) => parseHHMM(a.split('–')[0]) - parseHHMM(b.split('–')[0]));

                return (
                  <div className="eco-card overflow-hidden">
                    <div
                      className="px-3 py-1.5 bg-indigo-500/8 border-b flex items-center justify-between text-[10px] font-semibold text-indigo-700 dark:text-indigo-300"
                      style={{ borderColor: 'var(--border)' }}
                    >
                      <span className="flex items-center gap-1">
                        <MoveHorizontal className="w-3.5 h-3.5" />
                        Tableau hebdomadaire (glissez horizontalement)
                      </span>
                      <span>Lecture seule</span>
                    </div>
                    <div className="overflow-auto max-h-[65vh]" style={{ WebkitOverflowScrolling: 'touch', touchAction: 'pan-x pan-y' }}>
                      <table className="w-full min-w-[680px] text-[11px] border-collapse">
                        <thead className="sticky top-0 z-20">
                          <tr
                            className="text-[10px] uppercase tracking-wider border-b"
                            style={{ backgroundColor: 'var(--bg-sunken)', borderColor: 'var(--border)', color: 'var(--text-secondary)' }}
                          >
                            <th
                              className="sticky left-0 z-30 py-2 px-2 text-left font-bold border-r w-[86px] min-w-[86px]"
                              style={{ backgroundColor: 'var(--bg-sunken)', borderColor: 'var(--border)' }}
                            >
                              Horaire
                            </th>
                            {days.map((d) => {
                              const isTodayCol = teacherSchedule.some((s) => s.jour.toLowerCase() === d.toLowerCase() && s.isToday);
                              return (
                                <th
                                  key={d}
                                  className={`py-2 px-2 text-left font-bold min-w-[105px] ${
                                    isTodayCol ? 'text-indigo-600 dark:text-indigo-400 bg-indigo-500/8' : ''
                                  }`}
                                >
                                  {d}
                                </th>
                              );
                            })}
                          </tr>
                        </thead>
                        <tbody className="divide-y" style={{ borderColor: 'var(--border)' }}>
                          {uniqueRanges.map((range) => (
                            <tr key={range}>
                              <td
                                className="sticky left-0 z-10 py-2 px-2 font-mono text-[10px] font-bold border-r whitespace-nowrap"
                                style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
                              >
                                {range}
                              </td>
                              {days.map((d) => {
                                const match = teacherSchedule.find(
                                  (s) => s.jour.toLowerCase() === d.toLowerCase() && `${s.heureDebut}–${s.heureFin}` === range
                                );
                                if (!match) {
                                  return (
                                    <td key={d} className="p-1.5 text-center text-slate-300 dark:text-slate-700">
                                      —
                                    </td>
                                  );
                                }
                                const ck = todayCheckins[match.id];
                                return (
                                  <td key={d} className="p-1.5 align-top">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setScheduleDayFilter(match.jour);
                                        setScheduleViewMode('LIST');
                                      }}
                                      className={`w-full text-left p-1.5 rounded-lg border transition ${
                                        match.isNow
                                          ? 'bg-emerald-500/12 border-emerald-500/40'
                                          : match.isToday
                                          ? 'bg-indigo-500/10 border-indigo-500/35'
                                          : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700'
                                      }`}
                                    >
                                      <p className="font-bold text-[10px] leading-tight line-clamp-2" style={{ color: 'var(--text-primary)' }}>
                                        {match.matiereNom}
                                      </p>
                                      <p className="text-[9px] truncate mt-0.5" style={{ color: 'var(--text-muted)' }}>
                                        {match.classeNom}
                                      </p>
                                      {match.salle && (
                                        <p className="text-[9px] truncate text-indigo-600 dark:text-indigo-400">
                                          {match.salle}
                                        </p>
                                      )}
                                      {ck && (
                                        <span className="inline-block mt-0.5 text-[8px] font-bold text-emerald-600">
                                          {ck.statut === 'PRESENT' ? 'Confirmé' : 'Justifié'}
                                        </span>
                                      )}
                                    </button>
                                  </td>
                                );
                              })}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })()
            )
          ) : (() => {
            const visibleSlots = teacherSchedule.filter((sl) => {
              if (scheduleDayFilter === 'TODAY') return sl.isToday;
              if (scheduleDayFilter === 'ALL') return true;
              return sl.jour.toLowerCase() === scheduleDayFilter.toLowerCase();
            });
            if (visibleSlots.length === 0) {
              return (
                <div className="eco-card p-6 text-center space-y-1.5">
                  <Clock className="w-7 h-7 mx-auto text-slate-400" />
                  <p className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                    Aucun cours programmé sur ce filtre
                  </p>
                  <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    Consultez « Semaine » pour voir l’ensemble de votre emploi du temps assigné par la Direction.
                  </p>
                </div>
              );
            }
            return (
              <div className="space-y-2.5">
                {visibleSlots.map((sl) => {
                  const ck = todayCheckins[sl.id];
                  const stMin = parseHHMM(sl.heureDebut);
                  const enMin = parseHHMM(sl.heureFin);
                  const minsLeft = sl.isToday && stMin >= 0 ? stMin - nowMinutesTick : null;
                  const delayMins = sl.isToday && stMin >= 0 && enMin > stMin && nowMinutesTick >= stMin + 5 && nowMinutesTick <= enMin && !ck
                    ? nowMinutesTick - stMin
                    : 0;

                  return (
                    <div
                      key={sl.id}
                      className={`eco-card p-3.5 space-y-2.5 ${
                        delayMins > 0
                          ? 'border-l-[3px] border-l-rose-500'
                          : sl.isNow
                          ? 'border-l-[3px] border-l-emerald-500'
                          : minsLeft !== null && minsLeft > 0 && minsLeft <= 15
                          ? 'border-l-[3px] border-l-indigo-600'
                          : ''
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="px-1.5 py-0.5 rounded bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 text-[10px] font-semibold">
                              {sl.jour}
                            </span>
                            <span className="font-mono text-[11px] font-bold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                              {sl.heureDebut}–{sl.heureFin}
                            </span>
                            {delayMins > 0 && (
                              <span className="px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-600 text-[10px] font-bold">
                                Retard +{delayMins} min
                              </span>
                            )}
                            {minsLeft !== null && minsLeft > 0 && minsLeft <= 15 && (
                              <span className="px-1.5 py-0.5 rounded bg-indigo-600 text-white text-[10px] font-bold">
                                Dans {minsLeft} min
                              </span>
                            )}
                            {sl.isNow && delayMins === 0 && (
                              <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 text-[10px] font-bold">
                                En cours
                              </span>
                            )}
                          </div>
                          <p className="text-xs font-bold mt-1 truncate" style={{ color: 'var(--text-primary)' }}>
                            {sl.matiereNom}
                          </p>
                          <p className="text-[11px] truncate flex items-center gap-1" style={{ color: 'var(--text-muted)' }}>
                            <MapPin className="w-3 h-3 text-indigo-500 shrink-0" />
                            <span>{sl.classeNom}{sl.salle ? ` · ${sl.salle}` : ''}</span>
                          </p>
                        </div>

                        {ck && (
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-semibold shrink-0 ${
                              ck.statut === 'PRESENT'
                                ? 'bg-emerald-500/12 text-emerald-700'
                                : ck.statut === 'EMPECHEMENT'
                                ? 'bg-rose-500/12 text-rose-700'
                                : 'bg-amber-500/12 text-amber-700'
                            }`}
                          >
                            {ck.statut === 'PRESENT' ? 'En classe' : ck.statut === 'EMPECHEMENT' ? 'Empêchement' : 'Justifié'}
                          </span>
                        )}
                      </div>

                      {ck?.motif && (
                        <p className="text-[11px] px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800/60" style={{ color: 'var(--text-secondary)' }}>
                          Motif transmis : {ck.motif}
                        </p>
                      )}

                      {sl.isToday && !ck && (
                        <div className="pt-2 border-t flex items-center gap-2" style={{ borderColor: 'var(--border)' }}>
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => handleScheduleCheckin(sl, 'PRESENT')}
                            className="flex-1 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold"
                          >
                            Confirmer présence
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setJustifySlot(sl);
                              setJustifyType(delayMins > 0 ? 'JUSTIFIE_RETARD' : 'EMPECHEMENT');
                              setJustifyMotif('');
                            }}
                            className="flex-1 py-1.5 rounded-lg border text-[11px] font-semibold"
                            style={{ borderColor: 'var(--border)', color: 'var(--text-primary)' }}
                          >
                            Justifier retard / empêchement
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            );
          })()}
        </div>
      )}

      {/* 1b. GESTION DES ÉVALUATIONS PAR CATÉGORIE */}
      {activeSection === 'evaluations' && (
        <div className="space-y-3">
          <div className="eco-card p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                  Évaluations · {currentClass?.nom || 'Classe'}
                </h3>
                <p className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                  Période ouverte : {activePeriodCodes.join(', ')} · {evaluations.length} évaluation(s)
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditingEvalId(null);
                  setNewEvalTitre('');
                  setNewEvalMatiereId(selectedSubjectId || subjects[0]?.id || '');
                  setNewEvalPeriode(activePeriodCodes[0] || (isMaternelle ? 'T1' : 'P1'));
                  setNewEvalStatut('PLANIFIEE');
                  setShowNewEvalModal(true);
                }}
                className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-semibold flex items-center gap-1 shadow-xs active:scale-95 transition"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Nouvelle</span>
              </button>
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              <button
                type="button"
                onClick={() => setEvalFilter('ALL')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold shrink-0 transition ${
                  evalFilter === 'ALL'
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                Toutes ({evaluations.length})
              </button>
              {EVAL_CATEGORIES.map((cat) => {
                const cnt = evaluations.filter((e) => e.type === cat.id).length;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setEvalFilter(cat.id)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold shrink-0 transition ${
                      evalFilter === cat.id
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {cat.abbr} ({cnt})
                  </button>
                );
              })}
            </div>
          </div>

          {evalsLoading ? (
            <div className="eco-card p-6 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
              Chargement des évaluations...
            </div>
          ) : (
            (() => {
              const filtered = evaluations.filter((ev) => evalFilter === 'ALL' || ev.type === evalFilter);
              if (filtered.length === 0) {
                return (
                  <div className="eco-card p-6 text-center space-y-2">
                    <ClipboardList className="w-7 h-7 mx-auto text-slate-400" />
                    <p className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                      Aucune évaluation dans cette catégorie
                    </p>
                    <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      Créez une interrogation, un exercice de contrôle, un devoir, un TP ou un projet pour suivre la réussite des élèves.
                    </p>
                  </div>
                );
              }
              return (
                <div className="space-y-2.5">
                  {filtered.map((ev) => {
                    const catMeta = EVAL_CATEGORIES.find((c) => c.id === ev.type) || EVAL_CATEGORIES[0];
                    const statMeta = EVAL_STATUTS.find((s) => s.id === ev.statut) || EVAL_STATUTS[0];
                    const passRate = ev.stats?.passRate;
                    return (
                      <button
                        key={ev.id}
                        type="button"
                        onClick={() => openEvalGrading(ev)}
                        className="w-full eco-card p-3.5 text-left space-y-2.5 active:scale-[0.99] transition"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${catMeta.cls}`}>
                                {catMeta.abbr} · {catMeta.label}
                              </span>
                              <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                                {ev.periode}
                              </span>
                            </div>
                            <p className="text-xs font-bold mt-1 truncate" style={{ color: 'var(--text-primary)' }}>
                              {ev.titre}
                            </p>
                            <p className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
                              {ev.nomMatiere} · Sur {ev.maxPoints} pts · Épreuve : {ev.dateEpreuve || '—'}
                            </p>
                            {(ev.dateRemise || ev.dateDerogation) && (
                              <p className="text-[10px] truncate mt-0.5" style={{ color: 'var(--text-muted)' }}>
                                {ev.dateRemise ? `Remise : ${ev.dateRemise}` : ''}
                                {ev.dateRemise && ev.dateDerogation ? ' · ' : ''}
                                {ev.dateDerogation ? `Rattrapage : ${ev.dateDerogation}` : ''}
                              </p>
                            )}
                          </div>
                          <span className={`px-2 py-0.5 rounded text-[10px] font-semibold shrink-0 ${statMeta.cls}`}>
                            {statMeta.label}
                          </span>
                        </div>

                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-[11px] tabular-nums">
                            <span style={{ color: 'var(--text-secondary)' }}>
                              Notés : <strong>{ev.stats.gradedCount}/{students.length}</strong>
                              {ev.stats.avgScore !== null && (
                                <> · Moy. <strong>{ev.stats.avgScore}/{ev.maxPoints}</strong></>
                              )}
                            </span>
                            <span
                              className={`font-bold ${
                                passRate === null
                                  ? 'text-slate-400'
                                  : passRate >= 50
                                  ? 'text-emerald-600'
                                  : 'text-rose-600'
                              }`}
                            >
                              {passRate !== null ? `Réussite ${passRate}%` : 'Non corrigée'}
                            </span>
                          </div>
                          {passRate !== null && (
                            <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                              <div
                                className={`h-full rounded-full ${passRate >= 50 ? 'bg-emerald-500' : 'bg-rose-500'}`}
                                style={{ width: `${Math.min(100, Math.max(0, passRate))}%` }}
                              />
                            </div>
                          )}
                        </div>

                        <div className="pt-2 border-t flex items-center justify-between gap-2" style={{ borderColor: 'var(--border)' }}>
                          {ev.statut !== 'CORRIGEE' && ev.statut !== 'PUBLIEE' && ev.stats.gradedCount === 0 ? (
                            <span
                              role="button"
                              tabIndex={0}
                              onClick={(e) => openEditEvalModal(e, ev)}
                              className="px-2 py-1 rounded-md text-[10px] font-semibold border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 inline-flex items-center gap-1"
                            >
                              <Edit3 className="w-3 h-3" />
                              <span>Modifier</span>
                            </span>
                          ) : (
                            <span className="text-[10px] text-slate-400 inline-flex items-center gap-1">
                              <Lock className="w-3 h-3" />
                              <span>Verrouillée</span>
                            </span>
                          )}
                          <span
                            role="button"
                            tabIndex={0}
                            onClick={(e) => handleToggleEvalPeriod(e, ev)}
                            className={`px-2.5 py-1 rounded-md text-[10px] font-semibold border transition inline-flex items-center gap-1 ${
                              ev.integreeRegistre && ev.validationStatut === 'VALIDEE'
                                ? 'bg-emerald-500/12 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                                : ev.integreeRegistre && ev.validationStatut === 'EN_ATTENTE'
                                ? 'bg-amber-500/12 border-amber-500/40 text-amber-700 dark:text-amber-300'
                                : ev.validationStatut === 'REFUSEE'
                                ? 'bg-rose-500/10 border-rose-500/35 text-rose-600 dark:text-rose-300'
                                : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            {ev.integreeRegistre && ev.validationStatut === 'VALIDEE' && <Check className="w-3 h-3" />}
                            <span>
                              {ev.integreeRegistre && ev.validationStatut === 'VALIDEE'
                                ? `Approuvée (${ev.periode})`
                                : ev.integreeRegistre && ev.validationStatut === 'EN_ATTENTE'
                                ? `En attente (${ev.periode})`
                                : ev.validationStatut === 'REFUSEE'
                                ? `Refusée · Reproposer`
                                : `Proposer pour ${ev.periode}`}
                            </span>
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              );
            })()
          )}
        </div>
      )}

      {/* 2. REGISTRE DE PRÉSENCE (ACTIF UNIQUEMENT PENDANT LES HEURES DE COURS) */}
      {activeSection === 'attendance' && (
        <div className="space-y-3">
          {/* Bandeau plage horaire de pointage */}
          <div
            className={`px-3 py-2.5 rounded-xl border text-xs flex items-start gap-2 ${
              attendanceWindow.allowed
                ? 'bg-emerald-500/8 border-emerald-500/25 text-emerald-700 dark:text-emerald-300'
                : 'bg-amber-500/10 border-amber-500/30 text-amber-800 dark:text-amber-300'
            }`}
          >
            {attendanceWindow.allowed ? (
              <Clock className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
            ) : (
              <Lock className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
            )}
            <div className="min-w-0">
              <p className="font-semibold">
                {attendanceWindow.allowed ? 'Pointage autorisé (temps de cours actif)' : 'Pointage désactivé hors temps de cours'}
              </p>
              {attendanceWindow.reason && (
                <p className="text-[11px] opacity-90 mt-0.5">{attendanceWindow.reason}</p>
              )}
            </div>
          </div>

          <div className="p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-indigo-600" />
                <input
                  type="date"
                  value={today}
                  onChange={(e) => setToday(e.target.value)}
                  className="px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold"
                />
              </div>
              <button
                type="button"
                disabled={!attendanceWindow.allowed}
                onClick={() => {
                  const all: Record<string, 'PRESENT'> = {};
                  students.forEach((s) => (all[s.id] = 'PRESENT'));
                  setPresenceMap(all);
                }}
                className="px-2.5 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold disabled:opacity-40"
              >
                Tous présents
              </button>
            </div>

            <div className="grid grid-cols-4 gap-1.5 text-center">
              <div className="p-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40">
                <p className="text-sm font-black text-emerald-700 dark:text-emerald-300">{attendanceStats.present}</p>
                <p className="text-[9px] font-bold uppercase text-emerald-600">Présents</p>
              </div>
              <div className="p-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/40">
                <p className="text-sm font-black text-rose-700 dark:text-rose-300">{attendanceStats.absent}</p>
                <p className="text-[9px] font-bold uppercase text-rose-600">Absents</p>
              </div>
              <div className="p-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/40">
                <p className="text-sm font-black text-amber-700 dark:text-amber-300">{attendanceStats.retard}</p>
                <p className="text-[9px] font-bold uppercase text-amber-600">Retards</p>
              </div>
              <div className="p-1.5 rounded-xl bg-sky-50 dark:bg-sky-950/40">
                <p className="text-sm font-black text-sky-700 dark:text-sky-300">{attendanceStats.excuse}</p>
                <p className="text-[9px] font-bold uppercase text-sky-600">Excusés</p>
              </div>
            </div>

            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => setAttendanceFilter('ALL')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold ${
                  attendanceFilter === 'ALL'
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                Tous ({students.length})
              </button>
              <button
                type="button"
                onClick={() => setAttendanceFilter('ABSENT')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold ${
                  attendanceFilter === 'ABSENT'
                    ? 'bg-rose-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                Non-présents ({attendanceStats.absent + attendanceStats.retard + attendanceStats.excuse})
              </button>
            </div>
          </div>

          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 overflow-hidden divide-y divide-slate-100 dark:divide-slate-800">
            <div className="px-3 py-2 bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-slate-500">
              <span>N° · Élève</span>
              <span>Statut (P / A / R / E)</span>
            </div>
            {students
              .filter((s) => attendanceFilter === 'ALL' || (presenceMap[s.id] || 'PRESENT') !== 'PRESENT')
              .map((st, idx) => {
                const stVal = presenceMap[st.id] || 'PRESENT';
                return (
                  <div key={st.id} className="px-3 py-2.5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                          <span className="text-slate-400 mr-1.5">{idx + 1}.</span>
                          {st.nom} {st.postnom || ''} {st.prenom}
                        </p>
                        <p className="text-[10px] text-slate-400">{st.registration_number || '—'} · {st.sexe}</p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {(['PRESENT', 'ABSENT', 'RETARD', 'EXCUSE'] as const).map((status) => {
                          const active = stVal === status;
                          const label = status === 'PRESENT' ? 'P' : status === 'ABSENT' ? 'A' : status === 'RETARD' ? 'R' : 'E';
                          const cls =
                            status === 'PRESENT'
                              ? active ? 'bg-emerald-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                              : status === 'ABSENT'
                              ? active ? 'bg-rose-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                              : status === 'RETARD'
                              ? active ? 'bg-amber-500 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                              : active ? 'bg-sky-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-500';
                          return (
                            <button
                              key={status}
                              type="button"
                              disabled={!attendanceWindow.allowed}
                              onClick={() => setPresenceMap((p) => ({ ...p, [st.id]: status }))}
                              className={`w-8 h-8 rounded-lg font-black text-[11px] transition active:scale-95 disabled:opacity-45 disabled:cursor-not-allowed ${cls}`}
                            >
                              {label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                    {stVal !== 'PRESENT' && (
                      <input
                        type="text"
                        value={presenceMotifs[st.id] || ''}
                        onChange={(e) => setPresenceMotifs((m) => ({ ...m, [st.id]: e.target.value }))}
                        placeholder="Motif optionnel (maladie, retard...)"
                        className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px]"
                      />
                    )}
                  </div>
                );
              })}
          </div>

          {/* Bouton flottant d'enregistrement de l'appel (actif uniquement pendant le cours) */}
          {attendanceWindow.allowed && (
            <button
              type="button"
              disabled={saving || students.length === 0}
              onClick={handleSaveAttendance}
              className="fixed bottom-[74px] right-4 z-30 px-4 py-3 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs shadow-lg shadow-indigo-600/30 flex items-center gap-2 disabled:opacity-50 active:scale-95 transition"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'Enregistrement...' : 'Enregistrer l’appel'}</span>
            </button>
          )}
        </div>
      )}

      {/* 3. GRILLE DE POINTS EPST (PAR MATIÈRE OU PAR ÉLÈVE · SCROLL 2D + NOMS REPLIABLES) */}
      {activeSection === 'grades' && (
        <div className="space-y-2.5">
          {/* Barre de contrôle : Mode Par Matière / Par Élève + Sélecteur + Semestre */}
          <div className="eco-card p-3 space-y-2.5">
            {/* Switcher Par Matière / Par Élève */}
            <div className="flex items-center justify-between gap-2">
              <div
                className="inline-flex rounded-lg p-0.5 border"
                style={{ backgroundColor: 'var(--bg-sunken)', borderColor: 'var(--border)' }}
              >
                <button
                  type="button"
                  onClick={() => setGradeEntryMode('BY_SUBJECT')}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition ${
                    gradeEntryMode === 'BY_SUBJECT'
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  Par Matière
                </button>
                <button
                  type="button"
                  onClick={() => setGradeEntryMode('BY_STUDENT')}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition ${
                    gradeEntryMode === 'BY_STUDENT'
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  Par Élève (Toutes matières)
                </button>
              </div>

              {/* Replier / Déplier la colonne des noms */}
              <button
                type="button"
                onClick={() => setCompactNames((c) => !c)}
                className="px-2 py-1 rounded-lg border text-[10px] font-bold flex items-center gap-1 transition shrink-0"
                style={{
                  backgroundColor: compactNames ? 'rgba(99,102,241,0.12)' : 'var(--bg-sunken)',
                  borderColor: compactNames ? 'rgba(99,102,241,0.35)' : 'var(--border)',
                  color: compactNames ? '#4f46e5' : 'var(--text-secondary)',
                }}
                title={compactNames ? 'Déplier la colonne des noms' : 'Replier la colonne des noms'}
              >
                {compactNames ? <PanelLeftOpen className="w-3.5 h-3.5" /> : <PanelLeftClose className="w-3.5 h-3.5" />}
                <span>{compactNames ? 'Déplier' : 'Replier'}</span>
              </button>
            </div>

            {/* Sélecteur selon le mode actif */}
            {gradeEntryMode === 'BY_SUBJECT' ? (
              <MobileSelect
                label="Cours / Matière"
                value={selectedSubjectId}
                options={subjectOptions}
                onChange={setSelectedSubjectId}
                placeholder="Choisir une matière..."
                compact
                icon={<BookOpen className="w-3.5 h-3.5" />}
              />
            ) : (
              <div className="space-y-1">
                <span
                  className="block text-[10px] font-semibold uppercase tracking-wider"
                  style={{ color: 'var(--text-muted)' }}
                >
                  Élève sélectionné ({students.findIndex((s) => s.id === selectedStudentId) + 1}/{students.length})
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={students.length <= 1}
                    onClick={() => {
                      const idx = students.findIndex((s) => s.id === selectedStudentId);
                      const prevIdx = idx <= 0 ? students.length - 1 : idx - 1;
                      if (students[prevIdx]) setSelectedStudentId(students[prevIdx].id);
                    }}
                    className="p-2 rounded-lg border shrink-0 disabled:opacity-40"
                    style={{ backgroundColor: 'var(--bg-sunken)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
                    aria-label="Élève précédent"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <div className="flex-1 min-w-0">
                    <MobileSelect
                      value={selectedStudentId}
                      options={studentOptions}
                      onChange={setSelectedStudentId}
                      placeholder="Choisir un élève..."
                      searchable
                      compact
                      icon={<Users className="w-3.5 h-3.5" />}
                    />
                  </div>
                  <button
                    type="button"
                    disabled={students.length <= 1}
                    onClick={() => {
                      const idx = students.findIndex((s) => s.id === selectedStudentId);
                      const nextIdx = idx < 0 || idx >= students.length - 1 ? 0 : idx + 1;
                      if (students[nextIdx]) setSelectedStudentId(students[nextIdx].id);
                    }}
                    className="p-2 rounded-lg border shrink-0 disabled:opacity-40"
                    style={{ backgroundColor: 'var(--bg-sunken)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
                    aria-label="Élève suivant"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
              {!isMaternelle ? (
                <div
                  className="inline-flex rounded-lg p-0.5 border"
                  style={{ backgroundColor: 'var(--bg-sunken)', borderColor: 'var(--border)' }}
                >
                  {(
                    [
                      { id: 'ALL', label: 'Grille complète' },
                      { id: 'S1', label: '1er Sem.' },
                      { id: 'S2', label: '2ème Sem.' },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setSemesterView(tab.id)}
                      className={`px-2 py-1 rounded-md text-[10px] font-bold transition ${
                        semesterView === tab.id
                          ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              ) : (
                <span className="text-[11px] font-bold text-indigo-600">Maternelle · 3 Trimestres (T1, T2, T3)</span>
              )}

              {/* Bouton Mode Proposition de Correction (Protection des cotes enregistrées) */}
              {!isDirection && (
                <button
                  type="button"
                  onClick={() => {
                    setCorrectionMode((m) => !m);
                    if (correctionMode) setCorrectionDrafts({});
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-bold flex items-center gap-1 border transition ${
                    correctionMode
                      ? 'bg-amber-500 text-white border-amber-500'
                      : 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30'
                  }`}
                >
                  {correctionMode ? <Unlock className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                  <span>{correctionMode ? 'Quitter modif.' : 'Proposer modif.'}</span>
                </button>
              )}
            </div>

            {/* Bandeau de protection explicite */}
            <div
              className={`px-2.5 py-1.5 rounded-lg text-[10px] font-medium flex items-center gap-2 ${
                correctionMode
                  ? 'bg-amber-500/12 text-amber-800 dark:text-amber-300 border border-amber-500/30'
                  : 'eco-card-sunken'
              }`}
              style={!correctionMode ? { color: 'var(--text-secondary)' } : undefined}
            >
              <Lock className="w-3 h-3 shrink-0 text-amber-600" />
              <span>
                {correctionMode
                  ? 'Mode correction : modifiez une cote verrouillée puis soumettez le motif au Préfet / Directeur des Études.'
                  : `Période ouverte : ${activePeriodCodes.join(', ')}. Les autres périodes et les cotes enregistrées sont verrouillées.`}
              </span>
            </div>
          </div>

          {/* TABLEAU GRILLE EPST — SCROLL VERTICAL ET HORIZONTAL FLUIDE (pan-x pan-y) */}
          <div className="eco-card overflow-hidden">
            <div
              className="px-3 py-1.5 bg-indigo-500/8 border-b flex items-center justify-between text-[10px] font-semibold text-indigo-700 dark:text-indigo-300"
              style={{ borderColor: 'var(--border)' }}
            >
              <span className="flex items-center gap-1 truncate">
                <MoveHorizontal className="w-3.5 h-3.5 shrink-0" />
                Scroll vertical & horizontal libre
              </span>
              <span className="tabular-nums shrink-0">
                {gradeEntryMode === 'BY_SUBJECT' ? `${students.length} élève(s)` : `${subjects.length} matière(s)`}
              </span>
            </div>
            <div
              className="overflow-auto max-h-[65vh]"
              style={{ WebkitOverflowScrolling: 'touch', touchAction: 'pan-x pan-y' }}
            >
              <table
                className={`w-full text-xs border-collapse tabular-nums ${
                  !isMaternelle && semesterView === 'ALL'
                    ? compactNames ? 'min-w-[700px]' : 'min-w-[800px]'
                    : compactNames ? 'min-w-[390px]' : 'min-w-[460px]'
                }`}
              >
                <thead className="sticky top-0 z-20">
                  <tr
                    className="text-[10px] uppercase tracking-wider border-b"
                    style={{
                      backgroundColor: 'var(--bg-sunken)',
                      borderColor: 'var(--border)',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    <th
                      className={`sticky left-0 z-30 py-2 px-2 text-left font-bold border-r ${
                        compactNames ? 'w-[68px] min-w-[68px] max-w-[68px]' : 'min-w-[140px]'
                      }`}
                      style={{ backgroundColor: 'var(--bg-sunken)', borderColor: 'var(--border)' }}
                    >
                      {compactNames
                        ? (gradeEntryMode === 'BY_SUBJECT' ? 'Él.' : 'Mat.')
                        : (gradeEntryMode === 'BY_SUBJECT' ? 'N° · Élève' : 'Matière (Barème)')}
                    </th>
                    {visiblePeriods.map((p) => {
                      const open = isPeriodOpen(p.code);
                      return (
                        <React.Fragment key={p.code}>
                          <th
                            className={`py-2 px-1 text-center font-bold min-w-[56px] ${
                              open ? 'text-indigo-600 dark:text-indigo-400' : 'opacity-65'
                            }`}
                          >
                            <div className="inline-flex items-center gap-0.5">
                              <span>{p.label}</span>
                              {open ? (
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                              ) : (
                                <Lock className="w-2.5 h-2.5 text-slate-400" />
                              )}
                            </div>
                            {gradeEntryMode === 'BY_SUBJECT' && (
                              <div className="text-[9px] font-medium" style={{ color: 'var(--text-muted)' }}>
                                /{getMaxForPeriod(p)}
                              </div>
                            )}
                          </th>
                          {!isMaternelle && p.code === 'EX1' && (
                            <th className="py-2 px-1.5 text-center font-bold min-w-[50px] bg-slate-500/10">
                              <div>S1</div>
                            </th>
                          )}
                          {!isMaternelle && p.code === 'EX2' && (
                            <th className="py-2 px-1.5 text-center font-bold min-w-[50px] bg-slate-500/10">
                              <div>S2</div>
                            </th>
                          )}
                        </React.Fragment>
                      );
                    })}
                    <th className="py-2 px-2 text-center font-bold min-w-[58px] bg-indigo-500/10 text-indigo-600 dark:text-indigo-300">
                      TOT
                    </th>
                    <th className="py-2 px-1.5 text-center font-bold min-w-[46px]">%</th>
                    <th className="py-2 px-1.5 text-center font-bold min-w-[42px]">M.</th>
                  </tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: 'var(--border)' }}>
                  {/* MODE 1 : PAR MATIÈRE (LIGNES = ÉLÈVES) */}
                  {gradeEntryMode === 'BY_SUBJECT' &&
                    students.map((st, idx) => {
                      const totals = computeRowTotals(st.id, selectedSubjectId, currentSubject);
                      const mention = totals.pct !== null ? getMention(totals.pct) : null;
                      const shortName = `${idx + 1}. ${st.nom.slice(0, 4).toUpperCase()}`;

                      return (
                        <tr key={st.id} className="hover:bg-slate-500/5">
                          <td
                            className={`sticky left-0 z-10 py-1.5 px-2 border-r ${
                              compactNames ? 'w-[68px] min-w-[68px] max-w-[68px]' : 'min-w-[140px]'
                            }`}
                            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border)' }}
                          >
                            {compactNames ? (
                              <p className="text-[10px] font-bold truncate" style={{ color: 'var(--text-primary)' }} title={`${st.nom} ${st.prenom}`}>
                                {shortName}
                              </p>
                            ) : (
                              <>
                                <p className="font-semibold truncate max-w-[138px]" style={{ color: 'var(--text-primary)' }}>
                                  <span style={{ color: 'var(--text-muted)' }} className="mr-1">{idx + 1}.</span>
                                  {st.nom} {st.prenom}
                                </p>
                                <p className="text-[9px] font-mono truncate" style={{ color: 'var(--text-muted)' }}>
                                  {st.registration_number || '—'}
                                </p>
                              </>
                            )}
                          </td>

                          {visiblePeriods.map((p) => {
                            const key = `${st.id}::${selectedSubjectId}::${p.code}`;
                            const saved = savedGridMap[key];
                            const periodClosed = !isPeriodOpen(p.code);
                            const isLocked = Boolean(saved && !isDirection);
                            const isDisabled = (isLocked && !correctionMode) || (!saved && periodClosed);
                            const isProposed = correctionDrafts[key] !== undefined;
                            const displayVal = isProposed
                              ? correctionDrafts[key]
                              : newCellDrafts[key] !== undefined
                              ? newCellDrafts[key]
                              : saved
                              ? String(saved.score)
                              : '';

                            const max = getMaxForPeriod(p, currentSubject);
                            const num = displayVal !== '' ? Number(displayVal) : null;
                            const isFail = num !== null && num < max / 2;

                            return (
                              <React.Fragment key={p.code}>
                                <td className="py-1.5 px-1 text-center">
                                  <div className="relative inline-flex items-center justify-center">
                                    <input
                                      type="text"
                                      inputMode="decimal"
                                      disabled={isDisabled}
                                      value={displayVal}
                                      placeholder={periodClosed && !saved ? '·' : '—'}
                                      onChange={(e) => handleCellEdit(st.id, selectedSubjectId, p, e.target.value, currentSubject)}
                                      className={`w-12 h-8 text-center rounded-md border text-xs font-bold focus:outline-none focus:ring-2 focus:ring-indigo-500/50 ${
                                        isProposed
                                          ? 'bg-amber-500/15 border-amber-500 text-amber-700 dark:text-amber-200'
                                          : !saved && periodClosed
                                          ? 'bg-slate-100/70 dark:bg-slate-800/40 border-slate-200/70 dark:border-slate-800 text-slate-300 dark:text-slate-600 cursor-not-allowed'
                                          : isLocked
                                          ? 'bg-slate-500/10 border-slate-300/60 dark:border-slate-700 text-slate-500'
                                          : newCellDrafts[key] !== undefined
                                          ? 'bg-indigo-500/10 border-indigo-400 text-indigo-700 dark:text-indigo-200'
                                          : isFail
                                          ? 'bg-rose-500/10 border-rose-400/60 text-rose-600'
                                          : 'border-slate-300 dark:border-slate-700'
                                      }`}
                                      style={!isProposed && !isLocked && !periodClosed && newCellDrafts[key] === undefined && !isFail ? { backgroundColor: 'var(--bg-surface)', color: 'var(--text-primary)' } : undefined}
                                    />
                                    {isLocked && !correctionMode && (
                                      <Lock className="w-2.5 h-2.5 text-slate-400 absolute -top-1 -right-1 rounded-full" style={{ backgroundColor: 'var(--bg-surface)' }} />
                                    )}
                                  </div>
                                </td>
                                {!isMaternelle && p.code === 'EX1' && (
                                  <td className="py-1.5 px-1 text-center font-bold bg-slate-500/5" style={{ color: 'var(--text-secondary)' }}>
                                    {totals.s1Max > 0 ? totals.s1 : '—'}
                                  </td>
                                )}
                                {!isMaternelle && p.code === 'EX2' && (
                                  <td className="py-1.5 px-1 text-center font-bold bg-slate-500/5" style={{ color: 'var(--text-secondary)' }}>
                                    {totals.s2Max > 0 ? totals.s2 : '—'}
                                  </td>
                                )}
                              </React.Fragment>
                            );
                          })}

                          <td className="py-1.5 px-1.5 text-center font-bold bg-indigo-500/5" style={{ color: 'var(--text-primary)' }}>
                            {totals.totalMax > 0 ? (
                              <span>
                                {totals.total}
                                <span className="text-[9px] font-normal" style={{ color: 'var(--text-muted)' }}>/{totals.totalMax}</span>
                              </span>
                            ) : '—'}
                          </td>
                          <td className={`py-1.5 px-1.5 text-center font-bold ${totals.pct === null ? 'text-slate-400' : totals.pct < 50 ? 'text-rose-600' : 'text-emerald-600'}`}>
                            {totals.pct !== null ? `${totals.pct}%` : '—'}
                          </td>
                          <td className="py-1.5 px-1 text-center">
                            {mention ? (
                              <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${mention.cls}`}>
                                {mention.code}
                              </span>
                            ) : <span className="text-slate-400">—</span>}
                          </td>
                        </tr>
                      );
                    })}

                  {/* MODE 2 : PAR ÉLÈVE (LIGNES = TOUTES LES MATIÈRES DE L'ÉLÈVE) */}
                  {gradeEntryMode === 'BY_STUDENT' &&
                    selectedStudentId &&
                    subjects.map((sub, idx) => {
                      const totals = computeRowTotals(selectedStudentId, sub.id, sub);
                      const mention = totals.pct !== null ? getMention(totals.pct) : null;
                      const shortSub = `${idx + 1}. ${sub.nom.slice(0, 5)}`;

                      return (
                        <tr key={sub.id} className="hover:bg-slate-500/5">
                          <td
                            className={`sticky left-0 z-10 py-1.5 px-2 border-r ${
                              compactNames ? 'w-[68px] min-w-[68px] max-w-[68px]' : 'min-w-[140px]'
                            }`}
                            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border)' }}
                          >
                            {compactNames ? (
                              <p className="text-[10px] font-bold truncate" style={{ color: 'var(--text-primary)' }} title={sub.nom}>
                                {shortSub}
                              </p>
                            ) : (
                              <>
                                <p className="font-semibold truncate max-w-[145px]" style={{ color: 'var(--text-primary)' }}>
                                  {sub.nom}
                                </p>
                                <p className="text-[9px] font-mono" style={{ color: 'var(--text-muted)' }}>
                                  Pér. /{sub.maxScore} · Ex. /{sub.maxExamen || sub.maxScore * 2}
                                </p>
                              </>
                            )}
                          </td>

                          {visiblePeriods.map((p) => {
                            const key = `${selectedStudentId}::${sub.id}::${p.code}`;
                            const saved = savedGridMap[key];
                            const periodClosed = !isPeriodOpen(p.code);
                            const isLocked = Boolean(saved && !isDirection);
                            const isDisabled = (isLocked && !correctionMode) || (!saved && periodClosed);
                            const isProposed = correctionDrafts[key] !== undefined;
                            const displayVal = isProposed
                              ? correctionDrafts[key]
                              : newCellDrafts[key] !== undefined
                              ? newCellDrafts[key]
                              : saved
                              ? String(saved.score)
                              : '';

                            const max = getMaxForPeriod(p, sub);
                            const num = displayVal !== '' ? Number(displayVal) : null;
                            const isFail = num !== null && num < max / 2;

                            return (
                              <React.Fragment key={p.code}>
                                <td className="py-1.5 px-1 text-center">
                                  <div className="relative inline-flex items-center justify-center">
                                    <input
                                      type="text"
                                      inputMode="decimal"
                                      disabled={isDisabled}
                                      value={displayVal}
                                      placeholder={periodClosed && !saved ? '·' : `/${max}`}
                                      onChange={(e) => handleCellEdit(selectedStudentId, sub.id, p, e.target.value, sub)}
                                      className={`w-12 h-8 text-center rounded-md border text-xs font-bold focus:outline-none focus:ring-2 focus:ring-indigo-500/50 ${
                                        isProposed
                                          ? 'bg-amber-500/15 border-amber-500 text-amber-700 dark:text-amber-200'
                                          : !saved && periodClosed
                                          ? 'bg-slate-100/70 dark:bg-slate-800/40 border-slate-200/70 dark:border-slate-800 text-slate-300 dark:text-slate-600 cursor-not-allowed'
                                          : isLocked
                                          ? 'bg-slate-500/10 border-slate-300/60 dark:border-slate-700 text-slate-500'
                                          : newCellDrafts[key] !== undefined
                                          ? 'bg-indigo-500/10 border-indigo-400 text-indigo-700 dark:text-indigo-200'
                                          : isFail
                                          ? 'bg-rose-500/10 border-rose-400/60 text-rose-600'
                                          : 'border-slate-300 dark:border-slate-700'
                                      }`}
                                      style={!isProposed && !isLocked && !periodClosed && newCellDrafts[key] === undefined && !isFail ? { backgroundColor: 'var(--bg-surface)', color: 'var(--text-primary)' } : undefined}
                                    />
                                    {isLocked && !correctionMode && (
                                      <Lock className="w-2.5 h-2.5 text-slate-400 absolute -top-1 -right-1 rounded-full" style={{ backgroundColor: 'var(--bg-surface)' }} />
                                    )}
                                  </div>
                                </td>
                                {!isMaternelle && p.code === 'EX1' && (
                                  <td className="py-1.5 px-1 text-center font-bold bg-slate-500/5" style={{ color: 'var(--text-secondary)' }}>
                                    {totals.s1Max > 0 ? totals.s1 : '—'}
                                  </td>
                                )}
                                {!isMaternelle && p.code === 'EX2' && (
                                  <td className="py-1.5 px-1 text-center font-bold bg-slate-500/5" style={{ color: 'var(--text-secondary)' }}>
                                    {totals.s2Max > 0 ? totals.s2 : '—'}
                                  </td>
                                )}
                              </React.Fragment>
                            );
                          })}

                          <td className="py-1.5 px-1.5 text-center font-bold bg-indigo-500/5" style={{ color: 'var(--text-primary)' }}>
                            {totals.totalMax > 0 ? (
                              <span>
                                {totals.total}
                                <span className="text-[9px] font-normal" style={{ color: 'var(--text-muted)' }}>/{totals.totalMax}</span>
                              </span>
                            ) : '—'}
                          </td>
                          <td className={`py-1.5 px-1.5 text-center font-bold ${totals.pct === null ? 'text-slate-400' : totals.pct < 50 ? 'text-rose-600' : 'text-emerald-600'}`}>
                            {totals.pct !== null ? `${totals.pct}%` : '—'}
                          </td>
                          <td className="py-1.5 px-1 text-center">
                            {mention ? (
                              <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${mention.cls}`}>
                                {mention.code}
                              </span>
                            ) : <span className="text-slate-400">—</span>}
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Boutons flottants d'enregistrement / soumission de corrections */}
          {(pendingNewCount > 0 || pendingCorrectionCount > 0) && (
            <div className="fixed bottom-[74px] right-4 z-30 flex flex-col items-end gap-2">
              {pendingNewCount > 0 && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSaveNewGrades}
                  className="px-4 py-3 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs shadow-lg shadow-indigo-600/30 flex items-center gap-2 disabled:opacity-50 active:scale-95 transition"
                >
                  <Save className="w-4 h-4" />
                  <span>{saving ? 'Enregistrement...' : `Enregistrer (${pendingNewCount})`}</span>
                </button>
              )}
              {pendingCorrectionCount > 0 && (
                <button
                  type="button"
                  onClick={() => setShowSubmitCorrectionModal(true)}
                  className="px-4 py-3 rounded-full bg-amber-500 hover:bg-amber-600 text-white font-semibold text-xs shadow-lg shadow-amber-500/30 flex items-center gap-2 active:scale-95 transition"
                >
                  <Send className="w-4 h-4" />
                  <span>Soumettre modif. ({pendingCorrectionCount})</span>
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* 5. DOCUMENTS & FICHES */}
      {activeSection === 'documents' && (
        <div className="space-y-3">
          <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-2.5">
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 text-indigo-600" />
              <span>Fiches officielles ({currentClass?.nom || 'Classe'})</span>
            </h3>
            <button
              type="button"
              onClick={() => setShowRosterPreview((v) => !v)}
              className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex items-center justify-between text-left"
            >
              <div>
                <p className="text-xs font-bold text-slate-900 dark:text-white">
                  Liste nominative {isTitulaireOfClass ? '& fiches élèves' : 'de la classe'}
                </p>
                <p className="text-[10px] text-slate-500">
                  {docsData?.studentsCount ?? students.length} élève(s) ·{' '}
                  {isTitulaireOfClass ? 'Touchez un élève pour sa fiche' : 'Consultation nominative uniquement'}
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-lg bg-indigo-600 text-white text-[10px] font-bold">
                {showRosterPreview ? 'Masquer' : 'Ouvrir'}
              </span>
            </button>

            {showRosterPreview && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-700 divide-y divide-slate-100 dark:divide-slate-800 max-h-72 overflow-y-auto">
                {(docsData?.studentsList || students).map((s, i) => (
                  <div
                    key={s.id}
                    onClick={() => isTitulaireOfClass && openStudentSheet(s.id)}
                    className={`px-3 py-2 flex items-center justify-between text-xs ${
                      isTitulaireOfClass ? 'cursor-pointer hover:bg-indigo-50/50 dark:hover:bg-indigo-950/30' : ''
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-slate-900 dark:text-white truncate">
                        {i + 1}. {s.nom} {s.postnom || ''} {s.prenom}
                      </p>
                      <p className="text-[10px] text-slate-500 truncate">
                        {s.registration_number || '—'} · {s.sexe}
                      </p>
                    </div>
                    {isTitulaireOfClass && (
                      <span className="px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-300 text-[10px] font-bold shrink-0">
                        Fiche
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowAttendanceSheet((v) => !v)}
              className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex items-center justify-between text-left"
            >
              <div>
                <p className="text-xs font-bold text-slate-900 dark:text-white">Fiche d'assiduité du jour ({today})</p>
                <p className="text-[10px] text-slate-500">
                  {attendanceStats.present} présent(s) · {attendanceStats.absent} absent(s) · {attendanceStats.retard} retard(s)
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-lg bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-[10px] font-bold">
                {showAttendanceSheet ? 'Masquer' : 'Voir'}
              </span>
            </button>

            {showAttendanceSheet && (
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 grid grid-cols-4 gap-2 text-center text-xs">
                <div><p className="font-bold text-emerald-600">{attendanceStats.present}</p><p className="text-[9px] text-slate-500">Présents</p></div>
                <div><p className="font-bold text-rose-600">{attendanceStats.absent}</p><p className="text-[9px] text-slate-500">Absents</p></div>
                <div><p className="font-bold text-amber-600">{attendanceStats.retard}</p><p className="text-[9px] text-slate-500">Retards</p></div>
                <div><p className="font-bold text-sky-600">{attendanceStats.excuse}</p><p className="text-[9px] text-slate-500">Excusés</p></div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 5b. MON PROFIL ENSEIGNANT */}
      {activeSection === 'profile' && teacherProfile && (
        <div className="space-y-3">
          <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-14 h-14 rounded-2xl bg-indigo-600 text-white flex items-center justify-center font-black text-lg shrink-0">
                {teacherProfile.nomComplet
                  .split(' ')
                  .filter(Boolean)
                  .slice(0, 2)
                  .map((w) => w[0]?.toUpperCase())
                  .join('') || 'EN'}
              </div>
              <div className="min-w-0">
                <h3 className="text-base font-black text-slate-900 dark:text-white truncate">
                  {teacherProfile.nomComplet}
                </h3>
                <p className="text-xs font-bold text-indigo-600 dark:text-indigo-400">
                  {teacherProfile.role.replace(/_/g, ' ')} · {teacherProfile.specialite}
                </p>
                {teacherProfile.matricule && (
                  <p className="text-[11px] font-mono text-slate-400 mt-0.5">
                    Matricule : {teacherProfile.matricule}
                  </p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 flex items-center gap-2 text-xs">
                <Mail className="w-4 h-4 text-indigo-500 shrink-0" />
                <span className="truncate text-slate-700 dark:text-slate-200">{teacherProfile.email || '—'}</span>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 flex items-center gap-2 text-xs">
                <Phone className="w-4 h-4 text-emerald-500 shrink-0" />
                <span className="truncate text-slate-700 dark:text-slate-200">{teacherProfile.telephone || '—'}</span>
              </div>
            </div>

            <div className="space-y-1.5">
              <p className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                Mes salles attribuées ({classes.length})
              </p>
              <div className="flex flex-wrap gap-1.5">
                {classes.map((c) => (
                  <span
                    key={c.id}
                    className={`px-2.5 py-1 rounded-xl text-xs font-bold border ${
                      c.isTitulaire
                        ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800'
                        : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {c.nom} {c.isTitulaire ? '· Titulaire principal' : ''}
                  </span>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Matières accessibles dans {currentClass?.nom || 'la salle'} ({subjects.length})
              </p>
              <div className="flex flex-wrap gap-1.5">
                {subjects.map((s) => (
                  <span
                    key={s.id}
                    className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px] font-semibold text-slate-700 dark:text-slate-200"
                  >
                    {s.nom} (/{s.maxScore})
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* MON HORAIRE DE COURS HEBDOMADAIRE */}
          <div className="eco-card p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-indigo-600" />
                <h4 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-primary)' }}>
                  Mon horaire de cours ({teacherSchedule.length} créneau{teacherSchedule.length > 1 ? 'x' : ''})
                </h4>
              </div>
            </div>

            {teacherSchedule.length === 0 ? (
              <p className="text-xs text-center py-4" style={{ color: 'var(--text-muted)' }}>
                Aucun créneau horaire individuel encodé pour votre profil.
              </p>
            ) : (
              <div className="space-y-2.5">
                {(['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'] as const).map((day) => {
                  const daySlots = teacherSchedule.filter(
                    (sl) => sl.jour.toLowerCase() === day.toLowerCase()
                  );
                  if (daySlots.length === 0) return null;
                  const isTodayDay = daySlots.some((sl) => sl.isToday);
                  return (
                    <div key={day} className="space-y-1">
                      <p className={`text-[10px] font-bold uppercase tracking-wider flex items-center gap-1.5 ${isTodayDay ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-500'}`}>
                        <span>{day}</span>
                        {isTodayDay && (
                          <span className="px-1.5 py-0.5 rounded bg-indigo-500/10 text-[9px]">Aujourd’hui</span>
                        )}
                      </p>
                      <div className="divide-y rounded-xl border overflow-hidden" style={{ borderColor: 'var(--border)' }}>
                        {daySlots.map((sl) => (
                          <div
                            key={sl.id}
                            className={`px-3 py-2 flex items-center justify-between gap-2 text-xs ${
                              sl.isNow ? 'bg-emerald-500/8' : ''
                            }`}
                          >
                            <div className="min-w-0">
                              <p className="font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                                {sl.matiereNom}
                              </p>
                              <p className="text-[10px] truncate" style={{ color: 'var(--text-muted)' }}>
                                {sl.classeNom}{sl.salle ? ` · ${sl.salle}` : ''}
                              </p>
                            </div>
                            <div className="text-right shrink-0">
                              <p className="font-mono text-[11px] font-bold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                                {sl.heureDebut}–{sl.heureFin}
                              </p>
                              {sl.isNow && (
                                <span className="text-[9px] font-bold text-emerald-600">En cours</span>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => onNavigate('permissions')}
            className="w-full py-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-bold text-indigo-600 dark:text-indigo-400 flex items-center justify-center gap-2"
          >
            <UserCircle className="w-4 h-4" />
            <span>Voir le détail de mes droits d'accès</span>
          </button>
        </div>
      )}

      {/* 6. AUTORISATIONS ACTIVES */}
      {activeSection === 'permissions' && (
        <div className="eco-card p-4 space-y-3">
          <div className="flex items-center gap-2">
            <Shield className="w-4 h-4 text-indigo-600" />
            <h3 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-primary)' }}>
              Autorisations actives ({userRole.replace(/_/g, ' ')})
            </h3>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {permissions
              .filter((p) => p.allowed)
              .map((perm) => (
                <div key={perm.key} className="py-2.5 flex items-center justify-between gap-2">
                  <span className="text-xs font-medium" style={{ color: 'var(--text-primary)' }}>{perm.label}</span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-[10px] font-semibold shrink-0">
                    <Check className="w-3 h-3" /> Actif
                  </span>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* MODALE FICHE ÉLÈVE (IDENTITÉ & SUIVI SCOLAIRE UNIQUEMENT) */}
      {(studentSheet || sheetLoading) && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setStudentSheet(null)}
        >
          <div
            className="w-full sm:max-w-md bg-white dark:bg-slate-900 rounded-t-2xl sm:rounded-2xl p-5 space-y-4 shadow-2xl safe-bottom max-h-[85vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            {sheetLoading || !studentSheet ? (
              <p className="py-8 text-center text-xs text-slate-500">Chargement de la fiche élève...</p>
            ) : (
              <>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="px-2 py-0.5 rounded bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 text-[10px] font-semibold uppercase">
                      {studentSheet.classe.nom}
                    </span>
                    <h4 className="text-base font-bold text-slate-900 dark:text-white mt-1">
                      {studentSheet.eleve.nomComplet}
                    </h4>
                    <p className="text-xs text-slate-500">
                      Matricule : {studentSheet.eleve.matricule} · Sexe : {studentSheet.eleve.sexe}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setStudentSheet(null)}
                    className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60">
                    <p className="text-[10px] font-semibold text-slate-400 uppercase">Naissance</p>
                    <p className="font-semibold text-slate-800 dark:text-slate-100 mt-0.5">
                      {studentSheet.eleve.dateNaissance}
                    </p>
                    <p className="text-[10px] text-slate-500 truncate">{studentSheet.eleve.lieuNaissance}</p>
                  </div>
                  <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60">
                    <p className="text-[10px] font-semibold text-slate-400 uppercase">Statut scolaire</p>
                    <p className="font-semibold text-slate-800 dark:text-slate-100 mt-0.5">
                      {studentSheet.eleve.statut}
                    </p>
                    <p className="text-[10px] text-slate-500 truncate">{studentSheet.classe.salle || studentSheet.classe.nom}</p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs tabular-nums">
                  <div className="p-3 rounded-lg bg-emerald-500/8 border border-emerald-500/20">
                    <p className="text-[10px] font-semibold uppercase text-emerald-700 dark:text-emerald-300">Assiduité</p>
                    <p className="text-sm font-bold text-emerald-700 dark:text-emerald-300 mt-0.5">
                      {studentSheet.attendanceSummary.presents} P · {studentSheet.attendanceSummary.absents} A
                    </p>
                    <p className="text-[10px] text-emerald-600/80">
                      {studentSheet.attendanceSummary.retards} retard(s) · {studentSheet.attendanceSummary.total} séances
                    </p>
                  </div>
                  <div className="p-3 rounded-lg bg-indigo-500/8 border border-indigo-500/20">
                    <p className="text-[10px] font-semibold uppercase text-indigo-700 dark:text-indigo-300">Académique</p>
                    <p className="text-sm font-bold text-indigo-700 dark:text-indigo-300 mt-0.5">
                      {studentSheet.academicSummary.avgPct !== null ? `${studentSheet.academicSummary.avgPct}%` : '—'}
                    </p>
                    <p className="text-[10px] text-indigo-600/80">
                      {studentSheet.academicSummary.gradesCount} cote(s)
                    </p>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* MODALE NOUVELLE ÉVALUATION (TOUS LES CHAMPS DESKTOP) */}
      {showNewEvalModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setShowNewEvalModal(false)}
        >
          <form
            onSubmit={handleCreateEvaluation}
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md bg-white dark:bg-slate-900 rounded-t-2xl sm:rounded-2xl p-5 space-y-3.5 shadow-2xl safe-bottom max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                {editingEvalId ? 'Modifier l’évaluation' : 'Nouvelle évaluation'}
              </h4>
              <button
                type="button"
                onClick={() => { setShowNewEvalModal(false); setEditingEvalId(null); }}
                className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <MobileSelect
              label="Type d’épreuve"
              value={newEvalType}
              options={EVAL_CATEGORIES.map((cat) => ({
                value: cat.id,
                label: `${cat.abbr} — ${cat.label}`,
                badge: cat.abbr,
              }))}
              onChange={(val) => setNewEvalType(val as EvalCategory)}
              placeholder="Choisir le type..."
              compact
            />

            <div>
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">Titre de l’épreuve</label>
              <input
                type="text"
                required
                value={newEvalTitre}
                onChange={(e) => setNewEvalTitre(e.target.value)}
                placeholder="Ex: Interrogation n°1 — Fractions"
                className="mt-1 w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
              />
            </div>

            <MobileSelect
              label="Matière"
              value={newEvalMatiereId || selectedSubjectId}
              options={subjectOptions}
              onChange={setNewEvalMatiereId}
              placeholder="Choisir une matière..."
              compact
            />

            <div className="grid grid-cols-2 gap-2.5">
              <MobileSelect
                label="Période concernée"
                value={newEvalPeriode}
                options={(isDirection ? allPeriods : allPeriods.filter((p) => activePeriodCodes.includes(p.code))).map((p) => ({
                  value: p.code,
                  label: p.label,
                }))}
                onChange={setNewEvalPeriode}
                placeholder="Période..."
                compact
              />
              <div>
                <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">Barème max (pts)</label>
                <input
                  type="number"
                  min={1}
                  max={200}
                  value={newEvalMax}
                  onChange={(e) => setNewEvalMax(e.target.value)}
                  className="mt-1 w-full px-2.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                />
              </div>
            </div>

            <div>
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">Statut de l’épreuve</label>
              <div className="grid grid-cols-4 gap-1.5 mt-1">
                {EVAL_STATUTS.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setNewEvalStatut(st.id)}
                    className={`py-1.5 px-1.5 rounded-lg border text-[10px] font-semibold transition ${
                      newEvalStatut === st.id
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Calendrier & cycle des dates */}
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/80 space-y-2.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-indigo-600" />
                <span>Calendrier & cycle des dates</span>
              </p>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] font-semibold text-slate-500">Date d’émission</label>
                  <input
                    type="date"
                    value={newEvalDateEmission}
                    onChange={(e) => setNewEvalDateEmission(e.target.value)}
                    className="mt-0.5 w-full px-2 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px]"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-semibold text-slate-500">Date de l’épreuve</label>
                  <input
                    type="date"
                    required
                    value={newEvalDate}
                    onChange={(e) => setNewEvalDate(e.target.value)}
                    className="mt-0.5 w-full px-2 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px]"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-semibold text-slate-500">Limite de remise</label>
                  <input
                    type="date"
                    value={newEvalDateRemise}
                    onChange={(e) => setNewEvalDateRemise(e.target.value)}
                    className="mt-0.5 w-full px-2 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px]"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-semibold text-slate-500">Dérogation / Rattrapage</label>
                  <input
                    type="date"
                    value={newEvalDateDerogation}
                    onChange={(e) => setNewEvalDateDerogation(e.target.value)}
                    className="mt-0.5 w-full px-2 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px]"
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">Remarques / Consignes</label>
              <textarea
                rows={2}
                value={newEvalRemarques}
                onChange={(e) => setNewEvalRemarques(e.target.value)}
                placeholder="Chapitres couverts, modalités de remise..."
                className="mt-1 w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
              />
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs disabled:opacity-50"
            >
              {saving ? 'Synchronisation...' : 'Enregistrer et synchroniser l’épreuve'}
            </button>
          </form>
        </div>
      )}

      {/* MODALE CORRECTION & SUIVI RÉUSSITE D'UNE ÉVALUATION */}
      {gradingEval && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setGradingEval(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-lg bg-white dark:bg-slate-900 rounded-t-2xl sm:rounded-2xl shadow-2xl flex flex-col max-h-[88vh] safe-bottom"
          >
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{gradingEval.titre}</p>
                <p className="text-[11px] text-slate-500 truncate">
                  {gradingEval.nomMatiere} · Sur {gradingEval.maxPoints} pts · {gradingEval.periode}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setGradingEval(null)}
                className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Résumé en direct du taux de réussite */}
            {(() => {
              const vals = Object.values(evalScoreDrafts)
                .filter((v) => v !== '' && !Number.isNaN(Number(v)))
                .map(Number);
              const passed = vals.filter((v) => v >= gradingEval.maxPoints / 2).length;
              const rate = vals.length > 0 ? Math.round((passed / vals.length) * 100) : null;
              const avg = vals.length > 0 ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10 : null;
              return (
                <div className="px-4 py-2 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-[11px] tabular-nums">
                  <span className="text-slate-600 dark:text-slate-300">
                    Notés : <strong>{vals.length}/{students.length}</strong>
                    {avg !== null && <> · Moy. <strong>{avg}/{gradingEval.maxPoints}</strong></>}
                  </span>
                  <span className={`font-bold ${rate === null ? 'text-slate-400' : rate >= 50 ? 'text-emerald-600' : 'text-rose-600'}`}>
                    {rate !== null ? `Réussite : ${rate}% (${passed}/${vals.length})` : 'Saisir les notes'}
                  </span>
                </div>
              );
            })()}

            <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 px-4">
              {(() => {
                const isEvalLocked =
                  !isDirection &&
                  (gradingEval.statut === 'CORRIGEE' || gradingEval.statut === 'PUBLIEE') &&
                  gradingEval.stats.gradedCount > 0;
                return (
                  <>
                    {isEvalLocked && (
                      <div className="my-2 px-3 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px] text-slate-600 dark:text-slate-300 flex items-center gap-2">
                        <Lock className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                        <span>Évaluation déjà corrigée et verrouillée (consultation uniquement).</span>
                      </div>
                    )}
                    {students.map((st, idx) => {
                      const raw = evalScoreDrafts[st.id] ?? '';
                      const num = raw !== '' ? Number(raw) : null;
                      const fail = num !== null && num < gradingEval.maxPoints / 2;
                      return (
                        <div key={st.id} className="py-2 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                              <span className="text-slate-400 mr-1">{idx + 1}.</span>
                              {st.nom} {st.prenom}
                            </p>
                            <p className="text-[10px] font-mono text-slate-400">{st.registration_number || '—'}</p>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <input
                              type="text"
                              inputMode="decimal"
                              disabled={isEvalLocked}
                              value={raw}
                              placeholder="—"
                              onChange={(e) => {
                                if (isEvalLocked) return;
                                const clean = e.target.value.replace(/\s/g, '').replace(',', '.');
                                if (clean !== '' && !/^\d{0,3}(\.\d{0,2})?$/.test(clean)) return;
                                if (clean !== '' && Number(clean) > gradingEval.maxPoints) return;
                                setEvalScoreDrafts((prev) => ({ ...prev, [st.id]: clean }));
                              }}
                              className={`w-14 h-8 text-center rounded-md border text-xs font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-500/40 ${
                                isEvalLocked
                                  ? 'bg-slate-100 dark:bg-slate-800/60 border-slate-200 dark:border-slate-800 text-slate-500 cursor-not-allowed'
                                  : fail
                                  ? 'bg-rose-500/10 border-rose-400 text-rose-600'
                                  : 'bg-slate-50 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white'
                              }`}
                            />
                            <span className="text-[10px] text-slate-400 w-7">/{gradingEval.maxPoints}</span>
                          </div>
                        </div>
                      );
                    })}
                  </>
                );
              })()}
            </div>

            {!(!isDirection && (gradingEval.statut === 'CORRIGEE' || gradingEval.statut === 'PUBLIEE') && gradingEval.stats.gradedCount > 0) && (
              <div className="p-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSaveEvalScores}
                  className="w-full py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  <Save className="w-4 h-4" />
                  <span>{saving ? 'Enregistrement...' : 'Enregistrer et verrouiller la correction'}</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODALE JUSTIFICATION DE RETARD / EMPÊCHEMENT DE COURS */}
      {justifySlot && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setJustifySlot(null)}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!justifyMotif.trim()) return;
              handleScheduleCheckin(justifySlot, justifyType, justifyMotif);
            }}
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md bg-white dark:bg-slate-900 rounded-t-2xl sm:rounded-2xl p-5 space-y-3.5 shadow-2xl safe-bottom"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                  Justifier un retard ou un empêchement
                </h4>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {justifySlot.matiereNom} · {justifySlot.classeNom} ({justifySlot.heureDebut}–{justifySlot.heureFin})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setJustifySlot(null)}
                className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setJustifyType('JUSTIFIE_RETARD')}
                className={`py-2 px-3 rounded-lg border text-xs font-semibold ${
                  justifyType === 'JUSTIFIE_RETARD'
                    ? 'bg-amber-500 text-white border-amber-500'
                    : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                }`}
              >
                Retard justifié
              </button>
              <button
                type="button"
                onClick={() => setJustifyType('EMPECHEMENT')}
                className={`py-2 px-3 rounded-lg border text-xs font-semibold ${
                  justifyType === 'EMPECHEMENT'
                    ? 'bg-rose-600 text-white border-rose-600'
                    : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                }`}
              >
                Empêchement / Absence
              </button>
            </div>

            <div>
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                Motif transmis à la Direction / Préfet
              </label>
              <textarea
                rows={3}
                required
                value={justifyMotif}
                onChange={(e) => setJustifyMotif(e.target.value)}
                placeholder="Ex: Embouteillage, rendez-vous médical, réunion pédagogique..."
                className="mt-1 w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs"
              />
            </div>

            <button
              type="submit"
              disabled={saving || !justifyMotif.trim()}
              className="w-full py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{saving ? 'Envoi...' : 'Transmettre à la Direction'}</span>
            </button>
          </form>
        </div>
      )}

      {/* MODALE DE SOUMISSION DES CORRECTIONS EN BROUILLON À LA DIRECTION */}
      {showSubmitCorrectionModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={handleSubmitCorrections}
            className="w-full sm:max-w-md bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-2xl p-5 space-y-3.5 shadow-2xl safe-bottom"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h4 className="text-sm font-black text-slate-900 dark:text-white">
                  Soumettre {pendingCorrectionCount} correction(s) à la Direction
                </h4>
                <p className="text-xs text-slate-500 mt-0.5">
                  Les cotes officielles restent protégées tant que le Préfet / Directeur des Études n'a pas approuvé.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowSubmitCorrectionModal(false)}
                className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="max-h-36 overflow-y-auto space-y-1 bg-amber-50 dark:bg-amber-950/30 p-2.5 rounded-xl border border-amber-200 dark:border-amber-900">
              {Object.entries(correctionDrafts).map(([key, newVal]) => {
                const [eleveId, matiereId, periodCode] = key.split('::');
                const saved = savedGridMap[key];
                const st = students.find((s) => s.id === eleveId);
                const subj = subjects.find((s) => s.id === matiereId);
                return (
                  <div key={key} className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                      {st ? `${st.nom} ${st.prenom}` : 'Élève'} · {subj?.nom || ''} ({periodCode})
                    </span>
                    <span className="font-black text-amber-700 dark:text-amber-300 shrink-0 ml-2">
                      {saved?.score} → {newVal}
                    </span>
                  </div>
                );
              })}
            </div>

            <div>
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                Motif justificatif obligatoire
              </label>
              <textarea
                rows={2}
                required
                value={correctionMotif}
                onChange={(e) => setCorrectionMotif(e.target.value)}
                placeholder="Ex: Erreur de report sur la feuille d'interrogation..."
                className="mt-1 w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs"
              />
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{saving ? 'Envoi en cours...' : 'Envoyer pour approbation'}</span>
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
