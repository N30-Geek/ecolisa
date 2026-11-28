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
  FileText,
  Award,
  Shield,
  Calendar,
  Send,
  X,
  FolderOpen,
  TrendingUp,
  Clock,
  Check,
  Ban,
} from 'lucide-react';
import { lanRequest } from '../lanClient';
import { MobileSelect, MobileSelectOption } from '../components/MobileSelect';

export type TeacherSection =
  | 'dashboard'
  | 'attendance'
  | 'grades'
  | 'bulletins'
  | 'documents'
  | 'permissions';

interface TeacherClass {
  id: string;
  nom: string;
  cycle_id: string;
  option_code: string;
  salle: string;
  professeur_titulaire?: string;
}

interface TeacherSubject {
  id: string;
  code: string;
  nom: string;
  maxScore: number;
  cycleCode: string;
}

interface StudentItem {
  id: string;
  registration_number: string;
  prenom: string;
  nom: string;
  postnom: string;
  sexe: string;
  nom_parent?: string;
  contact_parent?: string;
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

interface BulletinData {
  school: { schoolName: string; activeSchoolYear: { id: string; nom: string } | null };
  eleve: { id: string; matricule: string; nomComplet: string; sexe: string };
  classe: { id: string; nom: string; salle?: string };
  lines: Array<{
    matiereId: string;
    nom: string;
    code: string;
    p1: number | null;
    p2: number | null;
    ex1: number | null;
    p3: number | null;
    p4: number | null;
    ex2: number | null;
    totalObtenu: number;
    totalMax: number;
  }>;
  summary: { grandTotal: number; grandMax: number; percentage: number; mention: string };
}

interface DocumentsData {
  classe: { id: string; nom: string; salle?: string };
  studentsCount: number;
  studentsList: StudentItem[];
  studentDocuments: Array<{
    id: string;
    eleveNom: string;
    original_name: string;
    category: string;
    size_bytes: number;
    created_at: string;
  }>;
}

interface Props {
  activeSection: TeacherSection;
  onNavigate: (section: TeacherSection) => void;
  userRole: string;
}

const PERIODES: MobileSelectOption[] = [
  { value: '1ERE_PERIODE', label: '1ère Période', badge: 'P1' },
  { value: '2EME_PERIODE', label: '2ème Période', badge: 'P2' },
  { value: 'EXAMEN_S1', label: 'Examen Semestre 1', badge: 'EX1' },
  { value: '3EME_PERIODE', label: '3ème Période', badge: 'P3' },
  { value: '4EME_PERIODE', label: '4ème Période', badge: 'P4' },
  { value: 'EXAMEN_S2', label: 'Examen Semestre 2', badge: 'EX2' },
];

export const TeacherMobileView: React.FC<Props> = ({ activeSection, onNavigate, userRole }) => {
  const [classes, setClasses] = useState<TeacherClass[]>([]);
  const [subjects, setSubjects] = useState<TeacherSubject[]>([]);
  const [students, setStudents] = useState<StudentItem[]>([]);
  const [allCotes, setAllCotes] = useState<CoteItem[]>([]);
  const [permissions, setPermissions] = useState<PermissionItem[]>([]);
  const [assignedOnly, setAssignedOnly] = useState(false);
  const [pendingUnlocksCount, setPendingUnlocksCount] = useState(0);

  const [selectedClassId, setSelectedClassId] = useState('');
  const [selectedSubjectId, setSelectedSubjectId] = useState('');
  const [selectedPeriode, setSelectedPeriode] = useState('1ERE_PERIODE');
  const [today, setToday] = useState(() => new Date().toISOString().slice(0, 10));

  // Présences réalistes
  const [presenceMap, setPresenceMap] = useState<Record<string, 'PRESENT' | 'ABSENT' | 'RETARD' | 'EXCUSE'>>({});
  const [presenceMotifs, setPresenceMotifs] = useState<Record<string, string>>({});
  const [attendanceFilter, setAttendanceFilter] = useState<'ALL' | 'ABSENT'>('ALL');

  // Cotes réalistes
  const [gradeDrafts, setGradeDrafts] = useState<Record<string, string>>({});
  const [unlockModal, setUnlockModal] = useState<{
    coteId: string;
    studentName: string;
    currentScore: number;
    draftScore: string;
    reason: string;
  } | null>(null);

  // Bulletins & Documents
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [bulletin, setBulletin] = useState<BulletinData | null>(null);
  const [bulletinLoading, setBulletinLoading] = useState(false);
  const [docsData, setDocsData] = useState<DocumentsData | null>(null);
  const [showRosterPreview, setShowRosterPreview] = useState(false);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const isDirection = ['PROMOTEUR_ADMIN', 'PREFET_DIRECTEUR', 'DIRECTEUR_ECOLE', 'DIRECTEUR_ETUDES'].includes(userRole);

  const draftStorageKey = useMemo(
    () => `ecolisa_mob_grades_${selectedClassId}_${selectedSubjectId}_${selectedPeriode}`,
    [selectedClassId, selectedSubjectId, selectedPeriode]
  );

  const loadContext = useCallback(async (clsId = selectedClassId) => {
    setLoading(true);
    setFeedback(null);
    try {
      const qs = new URLSearchParams({ date: today });
      if (clsId) qs.set('classId', clsId);
      const res = await lanRequest<{
        assignedOnly: boolean;
        selectedClassId: string;
        classes: TeacherClass[];
        subjects: TeacherSubject[];
        students: StudentItem[];
        todayPresences: PresenceItem[];
        existingCotes: CoteItem[];
        pendingUnlocksCount: number;
        permissions: PermissionItem[];
      }>(`/api/lan/teacher/context?${qs.toString()}`);

      setClasses(res.classes || []);
      setSubjects(res.subjects || []);
      setStudents(res.students || []);
      setAllCotes(res.existingCotes || []);
      setAssignedOnly(Boolean(res.assignedOnly));
      setPendingUnlocksCount(res.pendingUnlocksCount || 0);
      setPermissions(res.permissions || []);

      if (res.selectedClassId && res.selectedClassId !== selectedClassId) {
        setSelectedClassId(res.selectedClassId);
      }
      if ((!selectedSubjectId || !res.subjects.some((s) => s.id === selectedSubjectId)) && res.subjects?.length) {
        setSelectedSubjectId(res.subjects[0].id);
      }
      if ((!selectedStudentId || !res.students.some((s) => s.id === selectedStudentId)) && res.students?.length) {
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
    } catch (e: any) {
      setFeedback({ type: 'err', text: e?.message || 'Erreur de chargement.' });
    } finally {
      setLoading(false);
    }
  }, [selectedClassId, selectedSubjectId, selectedStudentId, today]);

  useEffect(() => {
    loadContext(selectedClassId);
  }, [selectedClassId, today]);

  // Cotes verrouillées pour la matière + période active
  const lockedCoteMap = useMemo(() => {
    const map: Record<string, CoteItem> = {};
    for (const c of allCotes) {
      if (c.matiere_id === selectedSubjectId && c.periode === selectedPeriode) {
        map[c.eleve_id] = c;
      }
    }
    return map;
  }, [allCotes, selectedSubjectId, selectedPeriode]);

  // Restaurer brouillon auto local
  useEffect(() => {
    if (!selectedClassId || !selectedSubjectId) return;
    try {
      const saved = localStorage.getItem(draftStorageKey);
      if (saved) {
        setGradeDrafts(JSON.parse(saved));
        return;
      }
    } catch {}
    const init: Record<string, string> = {};
    for (const [elId, c] of Object.entries(lockedCoteMap)) {
      init[elId] = String(c.score);
    }
    setGradeDrafts(init);
  }, [draftStorageKey, lockedCoteMap]);

  // Charger bulletin si onglet Bulletins actif
  useEffect(() => {
    if (activeSection !== 'bulletins' || !selectedClassId || !selectedStudentId) return;
    setBulletinLoading(true);
    lanRequest<BulletinData>(
      `/api/lan/teacher/bulletin?classId=${encodeURIComponent(selectedClassId)}&eleveId=${encodeURIComponent(selectedStudentId)}`
    )
      .then(setBulletin)
      .catch(() => setBulletin(null))
      .finally(() => setBulletinLoading(false));
  }, [activeSection, selectedClassId, selectedStudentId]);

  // Charger documents si onglet Documents actif
  useEffect(() => {
    if (activeSection !== 'documents' || !selectedClassId) return;
    lanRequest<DocumentsData>(`/api/lan/teacher/documents?classId=${encodeURIComponent(selectedClassId)}`)
      .then(setDocsData)
      .catch(() => setDocsData(null));
  }, [activeSection, selectedClassId]);

  const currentClass = classes.find((c) => c.id === selectedClassId);
  const currentSubject = subjects.find((s) => s.id === selectedSubjectId);
  const maxScore = currentSubject?.maxScore || 20;

  // Options pour MobileSelect
  const classOptions: MobileSelectOption[] = useMemo(
    () =>
      classes.map((c) => ({
        value: c.id,
        label: c.nom,
        subtitle: [c.cycle_id, c.option_code, c.salle].filter(Boolean).join(' · '),
        badge: c.salle || undefined,
      })),
    [classes]
  );

  const subjectOptions: MobileSelectOption[] = useMemo(
    () =>
      subjects.map((s) => ({
        value: s.id,
        label: s.nom,
        subtitle: s.code,
        badge: `/${s.maxScore}`,
      })),
    [subjects]
  );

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

  // Statistiques temps réel présence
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

  // Statistiques temps réel grille de cotes
  const gradeStats = useMemo(() => {
    const vals = students
      .map((s) => gradeDrafts[s.id])
      .filter((v) => v !== undefined && v !== '' && !Number.isNaN(Number(v)))
      .map(Number);
    if (vals.length === 0) return { count: 0, avg: 0, passRate: 0, max: 0, min: 0 };
    const sum = vals.reduce((a, b) => a + b, 0);
    const passed = vals.filter((v) => v >= maxScore / 2).length;
    return {
      count: vals.length,
      avg: Math.round((sum / vals.length) * 10) / 10,
      passRate: Math.round((passed / vals.length) * 100),
      max: Math.max(...vals),
      min: Math.min(...vals),
    };
  }, [students, gradeDrafts, maxScore]);

  const handleGradeChange = (eleveId: string, val: string) => {
    setGradeDrafts((prev) => {
      const next = { ...prev, [eleveId]: val };
      try {
        localStorage.setItem(draftStorageKey, JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const handleSaveAttendance = async () => {
    if (!selectedClassId || students.length === 0) return;
    setSaving(true);
    setFeedback(null);
    try {
      const items = students.map((s) => ({
        eleveId: s.id,
        statut: presenceMap[s.id] || 'PRESENT',
        motif: presenceMotifs[s.id] || undefined,
      }));
      const res = await lanRequest<{ saved: number; presents: number; absents: number }>(
        '/api/lan/teacher/presences',
        {
          method: 'POST',
          body: JSON.stringify({ classId: selectedClassId, date: today, items }),
        }
      );
      setFeedback({
        type: 'ok',
        text: `Registre synchronisé : ${res.presents} présent(s), ${res.absents} absent(s).`,
      });
    } catch (e: any) {
      setFeedback({ type: 'err', text: e?.message || 'Échec de l’enregistrement.' });
    } finally {
      setSaving(false);
    }
  };

  const handleSaveGrades = async () => {
    if (!selectedClassId || !selectedSubjectId) return;
    setSaving(true);
    setFeedback(null);
    try {
      const entries = Object.entries(gradeDrafts)
        .filter(([, v]) => v !== '' && !Number.isNaN(Number(v)))
        .map(([eleveId, score]) => ({ eleveId, score: Number(score) }));

      if (entries.length === 0) {
        setFeedback({ type: 'err', text: 'Saisissez au moins une cote avant de synchroniser.' });
        setSaving(false);
        return;
      }

      const res = await lanRequest<{ savedCount: number; lockedSkipped: number }>(
        '/api/lan/teacher/grades',
        {
          method: 'POST',
          body: JSON.stringify({
            classId: selectedClassId,
            matiereId: selectedSubjectId,
            periode: selectedPeriode,
            type: selectedPeriode.startsWith('EXAMEN') ? 'EXAMEN' : 'INTERROGATION',
            maxScore,
            entries,
          }),
        }
      );

      try {
        localStorage.removeItem(draftStorageKey);
      } catch {}

      setFeedback({
        type: 'ok',
        text: `${res.savedCount} cote(s) enregistrée(s) sur le PC central${
          res.lockedSkipped > 0 ? ` (${res.lockedSkipped} verrouillée(s) ignorée(s))` : ''
        }.`,
      });
      await loadContext(selectedClassId);
    } catch (e: any) {
      setFeedback({ type: 'err', text: e?.message || 'Erreur lors de la synchronisation.' });
    } finally {
      setSaving(false);
    }
  };

  const handleSubmitUnlockRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!unlockModal) return;
    setSaving(true);
    try {
      await lanRequest('/api/lan/teacher/request-unlock', {
        method: 'POST',
        body: JSON.stringify({
          coteId: unlockModal.coteId,
          studentName: unlockModal.studentName,
          subjectName: currentSubject?.nom || 'Matière',
          draftScore: Number(unlockModal.draftScore),
          reason: unlockModal.reason,
        }),
      });
      setUnlockModal(null);
      setFeedback({
        type: 'ok',
        text: 'Demande de modification envoyée à la Direction pour approbation.',
      });
      await loadContext(selectedClassId);
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Échec de l’envoi.' });
    } finally {
      setSaving(false);
    }
  };

  // ═══════════════════════════════════════════════════════════════════════════
  // BARRE DE CONTEXTE SALLE COMPACTE (COMMUNE)
  // ═══════════════════════════════════════════════════════════════════════════
  const ClassBar = (
    <div className="p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="text-[10px] font-black uppercase tracking-wider text-slate-500">
            {assignedOnly ? 'Ma salle affectée' : 'Classe / Salle'}
          </span>
          {assignedOnly && (
            <span className="px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 text-[9px] font-bold">
              Filtré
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
  );

  return (
    <div className="p-3.5 pb-24 max-w-3xl mx-auto space-y-3.5">
      {ClassBar}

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

      {/* ════════════════════════════════════════════════════════════════════ */}
      {/* 1. DASHBOARD ENSEIGNANT                                             */}
      {/* ════════════════════════════════════════════════════════════════════ */}
      {activeSection === 'dashboard' && (
        <div className="space-y-3.5">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
              <p className="text-[10px] font-bold uppercase text-slate-500">Effectif salle</p>
              <p className="text-2xl font-black text-slate-900 dark:text-white mt-0.5">{students.length}</p>
              <p className="text-[10px] text-slate-400 truncate">{currentClass?.salle || currentClass?.nom || '—'}</p>
            </div>
            <div className="p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
              <p className="text-[10px] font-bold uppercase text-slate-500">Présents jour</p>
              <p className="text-2xl font-black text-emerald-600 mt-0.5">
                {attendanceStats.present}/{attendanceStats.total}
              </p>
              <p className="text-[10px] text-slate-400">{attendanceStats.absent} absent(s)</p>
            </div>
            <div className="p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
              <p className="text-[10px] font-bold uppercase text-slate-500">Cotes saisies</p>
              <p className="text-2xl font-black text-indigo-600 mt-0.5">{allCotes.length}</p>
              <p className="text-[10px] text-slate-400">{subjects.length} matière(s)</p>
            </div>
            <div className="p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
              <p className="text-[10px] font-bold uppercase text-slate-500">Approbations</p>
              <p className="text-2xl font-black text-amber-600 mt-0.5">{pendingUnlocksCount}</p>
              <p className="text-[10px] text-slate-400">En attente Direction</p>
            </div>
          </div>

          {/* Actions rapides */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => onNavigate('attendance')}
              className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-left space-y-1.5 active:scale-[0.98] transition"
            >
              <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 flex items-center justify-center">
                <UserCheck className="w-5 h-5" />
              </div>
              <p className="text-xs font-black text-slate-900 dark:text-white">Registre de présence</p>
              <p className="text-[10px] text-slate-500">Faire l'appel du jour</p>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('grades')}
              className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-left space-y-1.5 active:scale-[0.98] transition"
            >
              <div className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 flex items-center justify-center">
                <BookOpen className="w-5 h-5" />
              </div>
              <p className="text-xs font-black text-slate-900 dark:text-white">Grille de cotes</p>
              <p className="text-[10px] text-slate-500">Saisir & consulter notes</p>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('bulletins')}
              className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-left space-y-1.5 active:scale-[0.98] transition"
            >
              <div className="w-9 h-9 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 flex items-center justify-center">
                <Award className="w-5 h-5" />
              </div>
              <p className="text-xs font-black text-slate-900 dark:text-white">Bulletins scolaires</p>
              <p className="text-[10px] text-slate-500">Relevés & moyennes élèves</p>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('documents')}
              className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-left space-y-1.5 active:scale-[0.98] transition"
            >
              <div className="w-9 h-9 rounded-xl bg-sky-50 dark:bg-sky-950/60 text-sky-600 flex items-center justify-center">
                <FolderOpen className="w-5 h-5" />
              </div>
              <p className="text-xs font-black text-slate-900 dark:text-white">Documents & Fiches</p>
              <p className="text-[10px] text-slate-500">Liste classe & dossiers</p>
            </button>
          </div>
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════════ */}
      {/* 2. GRILLE DE POINTAGE DE PRÉSENCE RÉALISTE                          */}
      {/* ════════════════════════════════════════════════════════════════════ */}
      {activeSection === 'attendance' && (
        <div className="space-y-3">
          {/* Barre Date + Compteurs + Filtres */}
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
                onClick={() => {
                  const all: Record<string, 'PRESENT'> = {};
                  students.forEach((s) => (all[s.id] = 'PRESENT'));
                  setPresenceMap(all);
                }}
                className="px-2.5 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold"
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

          {/* Grille registre d'appel */}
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
                              onClick={() => setPresenceMap((p) => ({ ...p, [st.id]: status }))}
                              className={`w-8 h-8 rounded-lg font-black text-[11px] transition active:scale-95 ${cls}`}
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
                        placeholder="Motif optionnel (maladie, retard transport...)"
                        className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px]"
                      />
                    )}
                  </div>
                );
              })}
          </div>

          <button
            type="button"
            disabled={saving || students.length === 0}
            onClick={handleSaveAttendance}
            className="w-full py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-lg shadow-indigo-600/20 flex items-center justify-center gap-2 disabled:opacity-50"
          >
            <UserCheck className="w-4 h-4" />
            <span>{saving ? 'Synchronisation...' : 'Enregistrer le registre sur le PC central'}</span>
          </button>
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════════ */}
      {/* 3. GRILLE DE POINTS RÉALISTE (CAHIER DE COTES EPST)                 */}
      {/* ════════════════════════════════════════════════════════════════════ */}
      {activeSection === 'grades' && (
        <div className="space-y-3">
          {/* Sélecteurs compacts Matière & Période */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <MobileSelect
              label="Matière"
              value={selectedSubjectId}
              options={subjectOptions}
              onChange={setSelectedSubjectId}
              placeholder="Choisir une matière..."
              compact
              icon={<BookOpen className="w-3.5 h-3.5" />}
            />
            <MobileSelect
              label="Période / Examen"
              value={selectedPeriode}
              options={PERIODES}
              onChange={setSelectedPeriode}
              placeholder="Période..."
              compact
              icon={<Clock className="w-3.5 h-3.5" />}
            />
          </div>

          {/* Barre de statistiques temps réel de la grille */}
          <div className="grid grid-cols-4 gap-1.5 text-center">
            <div className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
              <p className="text-xs font-black text-indigo-600">{gradeStats.avg}/{maxScore}</p>
              <p className="text-[9px] font-bold uppercase text-slate-400">Moyenne</p>
            </div>
            <div className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
              <p className="text-xs font-black text-emerald-600">{gradeStats.passRate}%</p>
              <p className="text-[9px] font-bold uppercase text-slate-400">Réussite</p>
            </div>
            <div className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
              <p className="text-xs font-black text-slate-800 dark:text-white">{gradeStats.max} / {gradeStats.min}</p>
              <p className="text-[9px] font-bold uppercase text-slate-400">Max / Min</p>
            </div>
            <div className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
              <p className="text-xs font-black text-slate-800 dark:text-white">{gradeStats.count}/{students.length}</p>
              <p className="text-[9px] font-bold uppercase text-slate-400">Saisies</p>
            </div>
          </div>

          {/* Grille réaliste de cotation */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 overflow-hidden divide-y divide-slate-100 dark:divide-slate-800">
            <div className="px-3 py-2 bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-slate-500">
              <span>N° · Élève (Brouillon auto actif)</span>
              <span>Cote /{maxScore}</span>
            </div>
            {students.map((st, idx) => {
              const locked = lockedCoteMap[st.id];
              const isLockedForTeacher = Boolean(locked && !isDirection);
              const val = gradeDrafts[st.id] ?? '';
              const numVal = val !== '' ? Number(val) : null;
              const pct = numVal !== null && maxScore > 0 ? Math.min(100, Math.max(0, (numVal / maxScore) * 100)) : 0;
              const isFail = numVal !== null && numVal < maxScore / 2;

              return (
                <div key={st.id} className="px-3 py-2.5 flex items-center justify-between gap-2.5">
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                      <span className="text-slate-400 mr-1.5">{idx + 1}.</span>
                      {st.nom} {st.postnom || ''} {st.prenom}
                    </p>
                    <div className="flex items-center gap-2">
                      <div className="flex-1 h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden max-w-[120px]">
                        <div
                          className={`h-full rounded-full transition-all ${
                            numVal === null ? 'bg-transparent' : isFail ? 'bg-rose-500' : 'bg-emerald-500'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      {isLockedForTeacher && (
                        <button
                          type="button"
                          onClick={() =>
                            setUnlockModal({
                              coteId: locked.id,
                              studentName: `${st.nom} ${st.prenom}`.trim(),
                              currentScore: locked.score,
                              draftScore: String(locked.score),
                              reason: '',
                            })
                          }
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 text-[9px] font-bold"
                        >
                          <Lock className="w-2.5 h-2.5" />
                          <span>Demander modif.</span>
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <input
                      type="number"
                      inputMode="decimal"
                      min={0}
                      max={maxScore}
                      step="0.5"
                      disabled={isLockedForTeacher}
                      placeholder="—"
                      value={val}
                      onChange={(e) => handleGradeChange(st.id, e.target.value)}
                      className={`w-16 h-9 px-2 text-center rounded-xl border font-black text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500 ${
                        isLockedForTeacher
                          ? 'bg-slate-100 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700 text-slate-500'
                          : isFail
                          ? 'bg-rose-50/50 dark:bg-rose-950/20 border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300'
                          : 'bg-slate-50 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white'
                      }`}
                    />
                    <span className="text-[10px] font-bold text-slate-400">/{maxScore}</span>
                  </div>
                </div>
              );
            })}
          </div>

          <button
            type="button"
            disabled={saving || students.length === 0}
            onClick={handleSaveGrades}
            className="w-full py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-lg shadow-indigo-600/20 flex items-center justify-center gap-2 disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Synchronisation...' : 'Synchroniser la grille vers le PC central'}</span>
          </button>
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════════ */}
      {/* 4. BULLETINS SCOLAIRES DE LA CLASSE                                 */}
      {/* ════════════════════════════════════════════════════════════════════ */}
      {activeSection === 'bulletins' && (
        <div className="space-y-3">
          <MobileSelect
            label="Sélectionner un élève de la salle"
            value={selectedStudentId}
            options={studentOptions}
            onChange={setSelectedStudentId}
            placeholder="Choisir un élève..."
            searchable
            compact={false}
            icon={<Award className="w-4 h-4" />}
          />

          {bulletinLoading ? (
            <div className="p-6 text-center text-xs text-slate-500">Chargement du bulletin...</div>
          ) : !bulletin ? (
            <div className="p-6 text-center text-xs text-slate-500 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              Sélectionnez un élève pour afficher son bulletin.
            </div>
          ) : (
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm">
              <div className="p-4 bg-indigo-600 text-white flex items-center justify-between gap-2">
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-indigo-100 font-bold">
                    {bulletin.school.schoolName} · {bulletin.school.activeSchoolYear?.nom || ''}
                  </p>
                  <p className="text-sm font-black mt-0.5">{bulletin.eleve.nomComplet}</p>
                  <p className="text-[11px] text-indigo-100">
                    {bulletin.classe.nom} · {bulletin.eleve.matricule || 'Sans matricule'}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-2xl font-black">{bulletin.summary.percentage}%</p>
                  <span className="px-2 py-0.5 rounded-full bg-white/20 text-[10px] font-bold">
                    {bulletin.summary.mention}
                  </span>
                </div>
              </div>

              {bulletin.lines.length === 0 ? (
                <p className="p-6 text-center text-xs text-slate-500">Aucune cote enregistrée pour cet élève.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="bg-slate-50 dark:bg-slate-800/60 text-[10px] uppercase text-slate-500 border-b border-slate-100 dark:border-slate-800">
                        <th className="py-2 px-3 text-left font-black">Matière</th>
                        <th className="py-2 px-1.5 text-center font-black">P1</th>
                        <th className="py-2 px-1.5 text-center font-black">P2</th>
                        <th className="py-2 px-1.5 text-center font-black">Ex1</th>
                        <th className="py-2 px-3 text-right font-black">Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {bulletin.lines.map((l) => (
                        <tr key={l.matiereId}>
                          <td className="py-2 px-3 font-semibold text-slate-800 dark:text-slate-100">{l.nom}</td>
                          <td className="py-2 px-1.5 text-center text-slate-600 dark:text-slate-300">{l.p1 ?? '—'}</td>
                          <td className="py-2 px-1.5 text-center text-slate-600 dark:text-slate-300">{l.p2 ?? '—'}</td>
                          <td className="py-2 px-1.5 text-center text-slate-600 dark:text-slate-300">{l.ex1 ?? '—'}</td>
                          <td className="py-2 px-3 text-right font-black text-indigo-600 dark:text-indigo-400">
                            {l.totalObtenu}/{l.totalMax}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════════ */}
      {/* 5. DOCUMENTS & FICHES DE LA CLASSE                                  */}
      {/* ════════════════════════════════════════════════════════════════════ */}
      {activeSection === 'documents' && (
        <div className="space-y-3">
          <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-2.5">
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 text-indigo-600" />
              <span>Fiches officielles de la salle ({currentClass?.nom || 'Classe'})</span>
            </h3>
            <button
              type="button"
              onClick={() => setShowRosterPreview((v) => !v)}
              className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex items-center justify-between text-left"
            >
              <div>
                <p className="text-xs font-bold text-slate-900 dark:text-white">Liste nominative & contacts parents</p>
                <p className="text-[10px] text-slate-500">{docsData?.studentsCount ?? students.length} élève(s) actifs</p>
              </div>
              <span className="px-2.5 py-1 rounded-lg bg-indigo-600 text-white text-[10px] font-bold">
                {showRosterPreview ? 'Masquer' : 'Ouvrir'}
              </span>
            </button>

            {showRosterPreview && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-700 divide-y divide-slate-100 dark:divide-slate-800 max-h-72 overflow-y-auto">
                {(docsData?.studentsList || students).map((s, i) => (
                  <div key={s.id} className="px-3 py-2 flex items-center justify-between text-xs">
                    <div className="min-w-0">
                      <p className="font-bold text-slate-900 dark:text-white truncate">
                        {i + 1}. {s.nom} {s.postnom || ''} {s.prenom}
                      </p>
                      <p className="text-[10px] text-slate-500 truncate">
                        {s.registration_number || '—'} · Parent : {s.nom_parent || '—'}
                      </p>
                    </div>
                    <span className="text-[10px] font-mono text-indigo-600 shrink-0">{s.contact_parent || ''}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-2">
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-500">
              Dossiers numériques élèves ({docsData?.studentDocuments.length || 0})
            </h3>
            {!docsData?.studentDocuments.length ? (
              <p className="text-xs text-slate-400 py-3 text-center">Aucun document numérisé attaché à cette salle.</p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {docsData.studentDocuments.map((d) => (
                  <div key={d.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <p className="font-bold text-slate-800 dark:text-slate-100 truncate">{d.original_name}</p>
                      <p className="text-[10px] text-slate-500 truncate">
                        {d.eleveNom} · {d.category || 'Document'}
                      </p>
                    </div>
                    <span className="text-[10px] text-slate-400 shrink-0">
                      {Math.max(1, Math.round((d.size_bytes || 0) / 1024))} Ko
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════════ */}
      {/* 6. DROITS D'ACCÈS ENSEIGNANT                                        */}
      {/* ════════════════════════════════════════════════════════════════════ */}
      {activeSection === 'permissions' && (
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-3">
          <div className="flex items-center gap-2">
            <Shield className="w-4 h-4 text-indigo-600" />
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-white">
              Droits d'accès actifs ({userRole.replace(/_/g, ' ')})
            </h3>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {permissions.map((perm) => (
              <div key={perm.key} className="py-2.5 flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-200">{perm.label}</span>
                {perm.allowed ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold shrink-0">
                    <Check className="w-3 h-3" /> Autorisé
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 text-[10px] font-bold shrink-0">
                    <Ban className="w-3 h-3" /> Restreint
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* MODALE DEMANDE DE MODIFICATION DE COTE VERROUILLÉE */}
      {unlockModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={handleSubmitUnlockRequest}
            className="w-full sm:max-w-md bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-2xl p-5 space-y-3.5 shadow-2xl safe-bottom"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h4 className="text-sm font-black text-slate-900 dark:text-white">Demander modification de cote</h4>
                <p className="text-xs text-slate-500 mt-0.5">
                  {unlockModal.studentName} · Cote actuelle : <strong>{unlockModal.currentScore}/{maxScore}</strong>
                </p>
              </div>
              <button type="button" onClick={() => setUnlockModal(null)} className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Nouvelle cote proposée (/{maxScore})</label>
              <input
                type="number"
                inputMode="decimal"
                step="0.5"
                min={0}
                max={maxScore}
                required
                value={unlockModal.draftScore}
                onChange={(e) => setUnlockModal((m) => (m ? { ...m, draftScore: e.target.value } : null))}
                className="mt-1 w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-sm font-black"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Motif pour la Direction</label>
              <textarea
                rows={2}
                required
                value={unlockModal.reason}
                onChange={(e) => setUnlockModal((m) => (m ? { ...m, reason: e.target.value } : null))}
                placeholder="Ex: Erreur de transcription sur la copie d'interrogation..."
                className="mt-1 w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs"
              />
            </div>
            <button
              type="submit"
              disabled={saving}
              className="w-full py-3 rounded-xl bg-indigo-600 text-white font-bold text-xs flex items-center justify-center gap-1.5"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Envoyer la demande à la Direction</span>
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
