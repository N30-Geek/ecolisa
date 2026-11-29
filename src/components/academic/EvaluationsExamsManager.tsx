import React, { useEffect, useMemo, useState, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  Award, Calendar, Download, Edit3, GraduationCap, Plus, Save, Search,
  Trash2, Users, X, TrendingUp, FileText, BarChart3, BookOpen,
  CheckCircle2, AlertCircle, Clock, Sparkles, User, ClipboardList,
  Target, Layers, ArrowRight, RefreshCw, CheckCircle, Minus, Filter,
  ShieldCheck, AlertTriangle, Bell, Send, Check, ChevronRight, Eye,
  CalendarDays, UserCheck, UserX, HelpCircle, Info, ListOrdered
} from 'lucide-react';
import { LocalDatabaseService, UserSession } from '../../services/localDatabase';
import type { Cote, ClasseScolaire, Discipline, Eleve, TypeEvaluation, MembrePersonnel, EpreuveScolaire } from '../../types';
import { getAllowedOptionsForClass, getAvailableSubjectsForContext, formatClassSelectOptions, formatSubjectSelectOptions } from '../../utils/academicContext';
import { EPST_SECTIONS_OPTIONS } from '../../data/referentielEpstData';
import { getOptionLabel } from '../../utils/options';
import { CustomSelect } from '../common/CustomSelect';
import { CustomDatePicker } from '../common/CustomDatePicker';
import { NumberInput } from '../common/NumberInput';
import { Pagination } from '../common/Pagination';
import { usePagination } from '../../hooks/usePagination';

const uuid = () => {
  if (typeof window !== 'undefined' && (window as any).crypto?.randomUUID)
    return (window as any).crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
};

// ── CONSTANTS ─────────────────────────────────────────────────────────────────

type StatutEvaluation = 'PLANIFIEE' | 'EN_COURS' | 'CORRIGEE' | 'PUBLIEE';

const EVAL_TYPES: { value: TypeEvaluation; label: string; color: string; icon: string; abbr: string }[] = [
  { value: 'INTERROGATION',     label: 'Interrogation',         color: '#6366f1', icon: 'INT', abbr: 'INT' },
  { value: 'EXERCICE_CONTROLE', label: 'Exercice de Contrôle',  color: '#10b981', icon: 'EC',  abbr: 'EC'  },
  { value: 'DEVOIR',            label: 'Devoir à Domicile',     color: '#8b5cf6', icon: 'DD',  abbr: 'DD'  },
  { value: 'PRATIQUE',          label: 'Travaux Pratiques',     color: '#06b6d4', icon: 'TP',  abbr: 'TP'  },
  { value: 'EXAMEN',            label: 'Examen',                color: '#f59e0b', icon: 'EX',  abbr: 'EX'  },
  { value: 'EXAMEN_BLANC',      label: 'Examen Blanc',          color: '#ef4444', icon: 'EB',  abbr: 'EB'  },
  { value: 'PROJET',            label: 'Projet',                color: '#ec4899', icon: 'PRJ', abbr: 'PRJ' },
  { value: 'COMPOSITION',       label: 'Composition',           color: '#84cc16', icon: 'CO',  abbr: 'CO'  },
];

const PERIODS = [
  { value: 'P1',  label: '1ère Période'           },
  { value: 'P2',  label: '2ème Période'           },
  { value: 'EX1', label: 'Examen 1er Semestre'    },
  { value: 'P3',  label: '3ème Période'           },
  { value: 'P4',  label: '4ème Période'           },
  { value: 'EX2', label: 'Examen 2ème Semestre'   },
  { value: 'EXETAT', label: "Examen d'État (EXETAT)" },
  { value: 'RATTRAPAGE', label: 'Session de Rattrapage'  },
];

const STATUTS: { value: StatutEvaluation; label: string; color: string; bg: string }[] = [
  { value: 'PLANIFIEE', label: 'Planifiée', color: '#6366f1', bg: 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border-indigo-500/30'   },
  { value: 'EN_COURS',  label: 'En cours',  color: '#f59e0b', bg: 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30'       },
  { value: 'CORRIGEE',  label: 'Corrigée',  color: '#10b981', bg: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30'},
  { value: 'PUBLIEE',   label: 'Publiée',   color: '#8b5cf6', bg: 'bg-violet-500/15 text-violet-600 dark:text-violet-400 border-violet-500/30'    },
];

// ── INTERFACES ────────────────────────────────────────────────────────────────

interface EpreuveEnrichi {
  id: string; titre: string; type: TypeEvaluation; periode: string;
  classeId: string; nomClasse: string; matiereId: string; nomMatiere: string;
  optionCode?: string; professeurId?: string; nomProfesseur?: string; dateEvaluation: string;
  dateEmission?: string; dateRemise?: string; dateDerogation?: string;
  baremeMax: number; statut: StatutEvaluation; remarques?: string; cotes: Cote[];
  moyenne: number; moyennePct: number; nbParticipants: number;
  nbReussi: number; nbEchoue: number; tauxReussite: number;
  validationStatut?: EpreuveScolaire['validationStatut'];
  valideParNom?: string;
  integreeRegistre?: boolean;
}

// ── HELPERS ───────────────────────────────────────────────────────────────────

const typeInfo  = (t: TypeEvaluation)    => EVAL_TYPES.find(e => e.value === t) || EVAL_TYPES[0];
const statutInfo = (s: StatutEvaluation) => STATUTS.find(x => x.value === s)    || STATUTS[0];

const perfBadge = (score: number, max: number) => {
  if (max <= 0) return { label: '—', cls: 'bg-slate-100 dark:bg-slate-800 text-slate-400 border-slate-200 dark:border-slate-700' };
  const pct = (score / max) * 100;
  if (pct >= 80) return { label: 'Excellent',   cls: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30' };
  if (pct >= 60) return { label: 'Bien',         cls: 'bg-sky-500/15 text-sky-600 dark:text-sky-400 border-sky-500/30'                };
  if (pct >= 50) return { label: 'Passable',     cls: 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30'         };
  return            { label: 'Insuffisant', cls: 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30'               };
};

const getRelativeDateLabel = (dateStr: string) => {
  if (!dateStr) return { text: 'Date non définie', cls: 'text-slate-400 bg-slate-500/10 border-slate-500/20' };
  const d = new Date(dateStr + 'T00:00:00');
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  const diffDays = Math.round((d.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));

  if (diffDays === 0) return { text: "Aujourd'hui", cls: 'text-amber-500 bg-amber-500/15 border-amber-500/30 font-black animate-pulse' };
  if (diffDays === 1) return { text: 'Demain', cls: 'text-indigo-500 bg-indigo-500/15 border-indigo-500/30 font-bold' };
  if (diffDays === -1) return { text: 'Hier', cls: 'text-rose-500 bg-rose-500/15 border-rose-500/30 font-bold' };
  if (diffDays > 1 && diffDays <= 7) return { text: `Dans ${diffDays} jours`, cls: 'text-sky-500 bg-sky-500/15 border-sky-500/30 font-semibold' };
  if (diffDays > 7) return { text: `Dans ${Math.round(diffDays / 7)} sem.`, cls: 'text-slate-500 bg-slate-500/10 border-slate-500/20' };
  return { text: `Passée il y a ${Math.abs(diffDays)} jours`, cls: 'text-rose-500 bg-rose-500/10 border-rose-500/20 font-bold' };
};

const AVATAR_COLORS = ['#6366f1','#10b981','#f59e0b','#ef4444','#8b5cf6','#06b6d4'];

const buildEpreuves = (
  savedEpreuves: EpreuveScolaire[], cotes: Cote[], classes: ClasseScolaire[], subjects: Discipline[], teachers: MembrePersonnel[]
): EpreuveEnrichi[] => {
  const map = new Map<string, EpreuveEnrichi>();
  for (const ep of savedEpreuves) {
    map.set(ep.id, {
      id: ep.id,
      titre: ep.titre,
      type: ep.type === 'TRAVAIL_PRATIQUE' ? 'PRATIQUE' : ep.type,
      periode: ep.periode,
      classeId: ep.classeId,
      nomClasse: ep.nomClasse,
      matiereId: ep.matiereId,
      nomMatiere: ep.nomMatiere,
      optionCode: ep.optionCode,
      professeurId: ep.professeurId,
      nomProfesseur: ep.nomProfesseur,
      dateEvaluation: ep.dateEpreuve,
      dateEmission: ep.dateEmission || ep.dateEpreuve,
      dateRemise: ep.dateRemise,
      dateDerogation: ep.dateDerogation,
      baremeMax: ep.maxPoints,
      statut: ep.statut === 'PROGRAMMEE' ? 'PLANIFIEE' : ep.statut,
      remarques: ep.remarques,
      cotes: [], moyenne: 0, moyennePct: 0, nbParticipants: 0, nbReussi: 0, nbEchoue: 0, tauxReussite: 0,
      validationStatut: ep.validationStatut,
      valideParNom: ep.valideParNom,
      integreeRegistre: ep.integreeRegistre,
    });
  }
  for (const c of cotes) {
    const evId = c.evaluationId || `ev-${c.type}-${c.classeId}-${c.matiereId}-${c.periode}-${c.dateCote}`;
    let g = map.get(evId);
    if (!g) {
      const cls  = classes.find(x => x.id === c.classeId);
      const subj = subjects.find(x => x.id === c.matiereId);
      const raw  = c as any;
      const profId = raw.professeurId || '';
      const prof = teachers.find(t => t.id === profId);
      g = {
        id: evId, titre: c.titre || typeInfo(c.type).label, type: c.type, periode: c.periode,
        classeId: c.classeId || '', nomClasse: cls?.nom || c.classeId || '—',
        matiereId: c.matiereId || '', nomMatiere: subj?.nom || c.matiereId || '—',
        optionCode: c.optionCode || cls?.optionCode || raw.optionCode || '',
        professeurId: profId,
        nomProfesseur: prof ? `${prof.prenom} ${prof.nom}` : (raw.nomProfesseur || ''),
        dateEvaluation: c.dateCote || '', baremeMax: c.maxScore,
        statut: raw.statut === 'VALIDE_DE' ? 'PUBLIEE' : raw.statut === 'SOUMIS' ? 'CORRIGEE' : 'PLANIFIEE',
        remarques: raw.remarques || '',
        cotes: [], moyenne: 0, moyennePct: 0, nbParticipants: 0, nbReussi: 0, nbEchoue: 0, tauxReussite: 0,
        validationStatut: raw.statut === 'VALIDE_DE' ? 'VALIDEE' : 'EN_ATTENTE',
        integreeRegistre: raw.statut === 'VALIDE_DE',
      };
      map.set(evId, g);
    }
    g.cotes.push(c);
  }
  for (const g of map.values()) {
    const total = g.cotes.reduce((a, c) => a + (c.score || 0), 0);
    g.nbParticipants = g.cotes.length;
    g.moyenne        = g.nbParticipants > 0 ? total / g.nbParticipants : 0;
    g.moyennePct     = g.baremeMax > 0 ? Math.round((g.moyenne / g.baremeMax) * 100) : 0;
    g.nbReussi       = g.cotes.filter(c => c.score >= c.maxScore * 0.5).length;
    g.nbEchoue       = g.nbParticipants - g.nbReussi;
    g.tauxReussite   = g.nbParticipants > 0 ? Math.round((g.nbReussi / g.nbParticipants) * 100) : 0;
  }
  return Array.from(map.values()).sort((a, b) => (b.dateEvaluation || '').localeCompare(a.dateEvaluation || ''));
};

// ── UI ATOMS ──────────────────────────────────────────────────────────────────

const TypeBadge: React.FC<{ type: TypeEvaluation; size?: 'sm' | 'md' }> = ({ type, size = 'md' }) => {
  const info = typeInfo(type);
  return (
    <span
      className={`inline-flex items-center gap-1 font-black rounded-lg border ${size === 'sm' ? 'px-2 py-0.5 text-[10px]' : 'px-2.5 py-1 text-[11px]'}`}
      style={{ background: `${info.color}12`, color: info.color, borderColor: `${info.color}30` }}
    >
      <span>{info.icon}</span><span>{size === 'sm' ? info.abbr : info.label}</span>
    </span>
  );
};

const StatutPill: React.FC<{ statut: StatutEvaluation }> = ({ statut }) => {
  const info = statutInfo(statut);
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-black border ${info.bg}`}>
      {statut === 'PLANIFIEE' && <Clock className="w-2.5 h-2.5" />}
      {statut === 'EN_COURS'  && <RefreshCw className="w-2.5 h-2.5" />}
      {statut === 'CORRIGEE'  && <CheckCircle className="w-2.5 h-2.5" />}
      {statut === 'PUBLIEE'   && <Sparkles className="w-2.5 h-2.5" />}
      {info.label}
    </span>
  );
};

const ScoreBar: React.FC<{ pct: number; color?: string }> = ({ pct, color = '#6366f1' }) => (
  <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
    <div className="h-full rounded-full transition-all duration-500" style={{ width: `${Math.min(100, Math.max(0, pct))}%`, background: color }} />
  </div>
);

const EmptyStateBlock: React.FC<{ icon: React.FC<any>; title: string; desc?: string; action?: React.ReactNode }> = ({ icon: Icon, title, desc, action }) => (
  <div className="p-14 text-center rounded-2xl border space-y-4" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}>
    <div className="w-16 h-16 rounded-2xl bg-indigo-500/10 flex items-center justify-center mx-auto">
      <Icon className="w-8 h-8 text-indigo-500" />
    </div>
    <h3 className="text-base font-black" style={{ color: 'var(--text-primary)' }}>{title}</h3>
    {desc && <p className="text-xs text-slate-400 max-w-sm mx-auto">{desc}</p>}
    {action}
  </div>
);

const LoadingBlock = () => (
  <div className="p-12 text-center rounded-2xl border" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}>
    <div className="w-8 h-8 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
    <p className="text-xs text-slate-400 font-bold">Chargement des données...</p>
  </div>
);

// ── MODAL CRÉATION / ÉDITION ──────────────────────────────────────────────────

interface EvalModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (data: Partial<EpreuveEnrichi> & { scoreMap: Record<string, number> }) => Promise<void>;
  initialEval?: EpreuveEnrichi | null;
  classes: ClasseScolaire[];
  subjects: Discipline[];
  teachers: MembrePersonnel[];
  students: Eleve[];
  saving: boolean;
  currentUser?: UserSession | null;
  currentStaff?: MembrePersonnel | null;
  presets?: {
    teacherId?: string;
    classId?: string;
    subjectId?: string;
    period?: string;
    type?: TypeEvaluation;
  };
}

const EvalModal: React.FC<EvalModalProps> = ({
  isOpen, onClose, onSave, initialEval, classes, subjects, teachers, students,
  saving, currentUser, currentStaff, presets
}) => {
  const [titre,        setTitre]        = useState('');
  const [type,         setType]         = useState<TypeEvaluation>('INTERROGATION');
  const [periode,      setPeriode]      = useState('P1');
  const [classeId,     setClasseId]     = useState('');
  const [optionCode,   setOptionCode]   = useState<string>('');
  const [matiereId,    setMatiereId]    = useState('');
  const [professeurId, setProfesseurId] = useState('');
  const [dateEval,     setDateEval]     = useState(new Date().toISOString().split('T')[0]);
  const [dateEmission, setDateEmission] = useState(new Date().toISOString().split('T')[0]);
  const [dateRemise,   setDateRemise]   = useState('');
  const [dateDerogation, setDateDerogation] = useState('');
  const [baremeMax,    setBaremeMax]    = useState(10);
  const [statut,       setStatut]       = useState<StatutEvaluation>('PLANIFIEE');
  const [remarques,    setRemarques]    = useState('');
  const [scoreMap,     setScoreMap]     = useState<Record<string, number | 'ABS'>>({});
  const [error,        setError]        = useState('');

  const classStudents = useMemo(() => {
    if (!classeId) return [];
    const cls = classes.find(c => c.id === classeId);
    return students
      .filter(e => e.classId === classeId || (cls && e.nomClasse === cls.nom))
      .sort((a, b) => a.nom.localeCompare(b.nom));
  }, [classeId, students, classes]);

  const isTeacher = currentUser?.role === 'ENSEIGNANT' || currentUser?.role === 'TITULAIRE';

  const selectedClassObj = useMemo(() => classes.find(c => c.id === classeId), [classes, classeId]);

  const optionOptions = useMemo(() => {
    const base = [{ value: '', label: '— Tronc commun / Toutes options —' }];
    const opts = selectedClassObj
      ? getAllowedOptionsForClass(selectedClassObj, classes, isTeacher ? currentStaff : null)
      : [];
    return [...base, ...opts];
  }, [selectedClassObj, classes, currentStaff, isTeacher]);

  const availableSubjects = useMemo(() => {
    if (!selectedClassObj) return subjects;
    return getAvailableSubjectsForContext(subjects, selectedClassObj, optionCode || 'TRONC_COMMUN', isTeacher ? currentStaff : null, classes);
  }, [subjects, selectedClassObj, optionCode, currentStaff, isTeacher, classes]);

  useEffect(() => {
    if (!isOpen) return;
    if (initialEval) {
      setTitre(initialEval.titre); setType(initialEval.type); setPeriode(initialEval.periode);
      setClasseId(initialEval.classeId);
      setOptionCode(initialEval.optionCode || '');
      setMatiereId(initialEval.matiereId);
      setProfesseurId(initialEval.professeurId || (isTeacher ? currentStaff?.id || '' : ''));
      setDateEval(initialEval.dateEvaluation || new Date().toISOString().split('T')[0]);
      setDateEmission(initialEval.dateEmission || initialEval.dateEvaluation || new Date().toISOString().split('T')[0]);
      setDateRemise(initialEval.dateRemise || '');
      setDateDerogation(initialEval.dateDerogation || '');
      setBaremeMax(initialEval.baremeMax); setStatut(initialEval.statut);
      setRemarques(initialEval.remarques || '');
      const sm: Record<string, number | 'ABS'> = {};
      for (const c of initialEval.cotes) sm[c.eleveId] = c.score;
      setScoreMap(sm);
    } else {
      const targetClass = (presets?.classId && classes.find(c => c.id === presets.classId)) || classes[0];
      setTitre('');
      setType(presets?.type || 'INTERROGATION');
      setPeriode(presets?.period || 'P1');
      setClasseId(targetClass?.id || '');
      setOptionCode(targetClass?.optionCode && targetClass.optionCode !== 'TRONC_COMMUN' ? targetClass.optionCode : '');
      setMatiereId(presets?.subjectId || '');
      setProfesseurId(presets?.teacherId || (isTeacher ? currentStaff?.id || '' : ''));
      const today = new Date().toISOString().split('T')[0];
      setDateEval(today);
      setDateEmission(today);
      setDateRemise('');
      setDateDerogation('');
      setBaremeMax(10);
      setStatut('PLANIFIEE');
      setRemarques('');
      setScoreMap({});
    }
    setError('');
  }, [isOpen, initialEval, classes, isTeacher, currentStaff, presets]);

  useEffect(() => {
    if (!isOpen) return;
    if (selectedClassObj) {
      const classOpt = selectedClassObj.optionCode && selectedClassObj.optionCode !== 'TRONC_COMMUN' ? selectedClassObj.optionCode : '';
      setOptionCode(prev => prev || classOpt || '');
    }
    if (!availableSubjects.some(s => s.id === matiereId)) {
      setMatiereId(availableSubjects[0]?.id || '');
    }
  }, [classeId, selectedClassObj, availableSubjects, isOpen]);

  useEffect(() => {
    if (!matiereId) return;
    const subj = availableSubjects.find(s => s.id === matiereId);
    if (!subj) return;
    if (type === 'EXAMEN' || type === 'EXAMEN_BLANC' || type === 'COMPOSITION')
      setBaremeMax(subj.maxExamen || subj.maxScore * 2);
    else setBaremeMax(subj.maxScore);
  }, [type, matiereId, availableSubjects]);

  const avgScore = useMemo(() => {
    const vals = classStudents.map(s => scoreMap[s.id]).filter((v): v is number => typeof v === 'number');
    return vals.length > 0 ? vals.reduce((a, b) => a + b, 0) / vals.length : 0;
  }, [scoreMap, classStudents]);

  // Élèves dont les points ont déjà été enregistrés pour cette épreuve (verrouillés pour l'enseignant)
  const lockedSavedStudentIds = useMemo(() => {
    if (!isTeacher || !initialEval || !initialEval.cotes) return new Set<string>();
    return new Set(initialEval.cotes.filter(c => typeof c.score === 'number').map(c => c.eleveId));
  }, [isTeacher, initialEval]);

  const handleSubmit = async () => {
    const effectiveTitle = titre.trim() || `${typeInfo(type).label} - ${availableSubjects.find(s => s.id === matiereId)?.nom || 'Cours'} (${periode})`;
    if (!classeId)     { setError('Veuillez sélectionner une classe.'); return; }
    if (!matiereId)    { setError('Veuillez sélectionner une matière.'); return; }
    const sm: Record<string, number> = {};
    for (const [k, v] of Object.entries(scoreMap))
      sm[k] = v === 'ABS' ? 0 : Math.min(baremeMax, Math.max(0, Number(v) || 0));
    await onSave({
      titre: effectiveTitle,
      type,
      periode,
      classeId,
      optionCode,
      matiereId,
      professeurId,
      dateEvaluation: dateEval,
      dateEmission: dateEmission || undefined,
      dateRemise: dateRemise || undefined,
      dateDerogation: dateDerogation || undefined,
      baremeMax,
      statut,
      remarques,
      scoreMap: sm,
    });
  };

  if (!isOpen) return null;

  const classOpts   = classes.map(c  => ({ value: c.id,    label: c.nom }));
  const subjectOpts = [{ value: '', label: '— Choisir un cours —' }, ...availableSubjects.map(s => ({ value: s.id, label: `${s.nom} (max ${s.maxScore})` }))];
  const teacherOpts = isTeacher
    ? [{ value: currentStaff?.id || '', label: `${currentStaff?.prenom || ''} ${currentStaff?.nom || ''}`.trim() || '— Moi —' }]
    : [{ value: '', label: '— Non assigné —' }, ...teachers.map(t => ({ value: t.id, label: `${t.prenom} ${t.nom}` }))];
  const periodOpts  = PERIODS.map(p  => ({ value: p.value, label: p.label }));
  const typeOpts    = EVAL_TYPES.map(t => ({ value: t.value,  label: `[${t.abbr}] ${t.label}` }));
  const statutOpts  = STATUTS.map(s  => ({ value: s.value, label: s.label }));

  return createPortal(
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-5 bg-slate-950/75 backdrop-blur-[2px] animate-fade-in"
      onClick={onClose}>
      <div className="w-full max-w-4xl max-h-[92vh] flex flex-col rounded-2xl border shadow-2xl overflow-hidden animate-scale-in"
        style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}
        onClick={e => e.stopPropagation()}>

        {/* Modal Header */}
        <div className="p-4 sm:p-5 border-b flex items-center justify-between shrink-0"
          style={{ borderColor: 'var(--border)', background: 'var(--bg-sunken)' }}>
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-indigo-500/15 text-indigo-600 dark:text-indigo-400">
              <Award className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-black tracking-tight" style={{ color: 'var(--text-primary)' }}>
                {initialEval ? "Modifier l'Évaluation" : "Créer / Programmer une Évaluation"}
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                {isTeacher ? 'Définissez les détails et saisissez directement les cotes.' : 'Contrôle direction : paramétrez ou ajustez les évaluations de l’établissement.'}
              </p>
            </div>
          </div>
          <button onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-500/10 transition-all cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {error && (
            <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 text-xs font-bold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Section 1: Informations Générales */}
          <div className="space-y-4">
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-400">Paramètres de l'épreuve</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold mb-1.5" style={{ color: 'var(--text-primary)' }}>
                  Intitulé de l'évaluation <span className="text-slate-400 font-normal">(optionnel, auto-généré si vide)</span>
                </label>
                <input value={titre} onChange={e => setTitre(e.target.value)}
                  placeholder="Ex : Interrogation n°1 d'Algèbre, Devoir de Français..."
                  className="w-full h-10 px-3.5 rounded-xl border text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)', color: 'var(--text-primary)' }} />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1.5" style={{ color: 'var(--text-primary)' }}>Type</label>
                <CustomSelect options={typeOpts} value={type} onChange={v => setType(v as TypeEvaluation)} />
              </div>
            </div>

            {/* Classe + Option + Matière + Professeur */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-bold mb-1.5" style={{ color: 'var(--text-primary)' }}>Classe <span className="text-rose-500">*</span></label>
                <CustomSelect options={classOpts} value={classeId} onChange={setClasseId} placeholder="Sélectionner..." />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1.5" style={{ color: 'var(--text-primary)' }}>Option</label>
                <CustomSelect options={optionOptions} value={optionCode} onChange={setOptionCode} placeholder="Option..." />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1.5" style={{ color: 'var(--text-primary)' }}>Matière <span className="text-rose-500">*</span> <span className="text-[10px] text-slate-400 font-normal">({availableSubjects.length})</span></label>
                <CustomSelect options={subjectOpts} value={matiereId} onChange={setMatiereId} placeholder="Sélectionner..." />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1.5" style={{ color: 'var(--text-primary)' }}>Professeur Évaluateur</label>
                <CustomSelect options={teacherOpts} value={professeurId} onChange={setProfesseurId} placeholder="Non assigné" disabled={isTeacher} />
              </div>
            </div>

            {/* Période + Barème + Statut */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-bold mb-1.5" style={{ color: 'var(--text-primary)' }}>Période</label>
                <CustomSelect options={periodOpts} value={periode} onChange={setPeriode} placeholder="Période" />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1.5" style={{ color: 'var(--text-primary)' }}>Barème (Max)</label>
                <NumberInput value={baremeMax} onChange={setBaremeMax} min={1} max={500} integer placeholder="Max"
                  className="w-full px-3.5 py-2.5 rounded-lg border text-xs font-bold focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)', color: 'var(--text-primary)' }} />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1.5" style={{ color: 'var(--text-primary)' }}>Statut</label>
                <CustomSelect options={statutOpts} value={statut} onChange={v => setStatut(v as StatutEvaluation)} />
              </div>
            </div>

            {/* Cycle et Calendrier des Dates (Émission, Passation, Remise, Dérogation) */}
            <div className="p-3.5 rounded-xl border space-y-2.5" style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)' }}>
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-black uppercase tracking-wider text-indigo-500 flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5" /> Calendrier et Cycle des Dates de l'Épreuve
                </span>
                <span className="text-[10px] text-slate-400">Traçabilité & Rattrapages</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[11px] font-bold mb-1" style={{ color: 'var(--text-primary)' }}>
                    Date d'émission / Définition <span className="text-slate-400 font-normal">(Sujet)</span>
                  </label>
                  <CustomDatePicker value={dateEmission} onChange={setDateEmission} placeholder="Émission" className="w-full" />
                </div>
                <div>
                  <label className="block text-[11px] font-bold mb-1" style={{ color: 'var(--text-primary)' }}>
                    Date de l'épreuve / Passation <span className="text-rose-500">*</span>
                  </label>
                  <CustomDatePicker value={dateEval} onChange={setDateEval} placeholder="Passation" className="w-full" />
                </div>
                <div>
                  <label className="block text-[11px] font-bold mb-1" style={{ color: 'var(--text-primary)' }}>
                    Date limite de remise <span className="text-slate-400 font-normal">(Devoirs/Copies)</span>
                  </label>
                  <CustomDatePicker value={dateRemise} onChange={setDateRemise} placeholder="Optionnelle" className="w-full" />
                </div>
                <div>
                  <label className="block text-[11px] font-bold mb-1" style={{ color: 'var(--text-primary)' }}>
                    Date de dérogation / Rattrapage
                  </label>
                  <CustomDatePicker value={dateDerogation} onChange={setDateDerogation} placeholder="Optionnelle" className="w-full" />
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold mb-1.5" style={{ color: 'var(--text-primary)' }}>Remarques / Instructions de passation</label>
              <textarea value={remarques} onChange={e => setRemarques(e.target.value)} rows={2}
                placeholder="Consignes particulières, critères de notation, chapitres couverts..."
                className="w-full px-3.5 py-2 rounded-xl border text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 resize-none"
                style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)', color: 'var(--text-primary)' }} />
            </div>
          </div>

          {/* Section 2: Grille de Saisie des Cotes */}
          <div className="border-t pt-5" style={{ borderColor: 'var(--border)' }}>
            <div className="flex items-center justify-between mb-3">
              <div>
                <h3 className="text-xs font-black uppercase tracking-wider text-slate-400">
                  Cotation des Élèves ({classStudents.length})
                </h3>
                <p className="text-[10px] text-slate-400">
                  Saisie des notes · Barème max : <span className="font-bold text-indigo-500">{baremeMax} pts</span>.
                  {isTeacher && lockedSavedStudentIds.size > 0 && (
                    <span className="ml-2 text-amber-600 dark:text-amber-400 font-bold">
                      ({lockedSavedStudentIds.size} note(s) déjà enregistrée(s) et verrouillée(s) · modification soumise à autorisation de la Direction)
                    </span>
                  )}
                </p>
              </div>
              {classStudents.length > 0 && (
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-slate-400">Moyenne classe :</span>
                  <span className="font-black text-indigo-500">{avgScore.toFixed(1)} / {baremeMax}</span>
                </div>
              )}
            </div>

            {!classeId ? (
              <div className="p-8 text-center rounded-xl border text-xs text-slate-400" style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)' }}>
                Sélectionnez une classe pour afficher la liste des élèves et saisir les notes.
              </div>
            ) : classStudents.length === 0 ? (
              <div className="p-8 text-center rounded-xl border text-xs text-slate-400" style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)' }}>
                Aucun élève trouvé dans cette classe.
              </div>
            ) : (
              <div className="rounded-xl border overflow-hidden" style={{ borderColor: 'var(--border)' }}>
                <div className="grid grid-cols-12 gap-2 px-3 py-2 text-[10px] font-black uppercase tracking-wider text-slate-400 border-b"
                  style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)' }}>
                  <span className="col-span-5">Élève</span>
                  <span className="col-span-3 text-center">Matricule</span>
                  <span className="col-span-2 text-center">Note /{baremeMax}</span>
                  <span className="col-span-2 text-center">Appréciation</span>
                </div>
                <div className="max-h-60 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                  {classStudents.map((st, idx) => {
                    const rawVal = scoreMap[st.id];
                    const isAbs = rawVal === 'ABS';
                    const numVal = typeof rawVal === 'number' ? rawVal : 0;
                    const perf = !isAbs && typeof rawVal === 'number' ? perfBadge(numVal, baremeMax) : null;
                    const isLockedSaved = lockedSavedStudentIds.has(st.id);
                    return (
                      <div key={st.id} className="grid grid-cols-12 gap-2 px-3 py-2 items-center hover:bg-slate-500/5 transition-colors">
                        <div className="col-span-5 flex items-center gap-2 min-w-0">
                          <span className="text-[10px] font-mono text-slate-400 w-5">{idx + 1}.</span>
                          <span className="text-xs font-bold truncate" style={{ color: 'var(--text-primary)' }}>{st.nom} {st.prenom}</span>
                        </div>
                        <span className="col-span-3 text-[10px] font-mono text-slate-400 text-center truncate">{st.registrationNumber || '—'}</span>
                        <div className="col-span-2 flex items-center gap-1.5 justify-center">
                          {isLockedSaved ? (
                            <span
                              className="px-2.5 py-1 rounded-lg border text-xs font-black font-mono bg-slate-500/10 text-slate-600 dark:text-slate-300 cursor-not-allowed"
                              style={{ borderColor: 'var(--border)' }}
                              title="Note déjà enregistrée et verrouillée. Demandez l'autorisation de modification à la Direction dans le module Saisie des Cotes."
                            >
                              {numVal} / {baremeMax}
                            </span>
                          ) : (
                            <>
                              {!isAbs && (
                                <NumberInput value={numVal} onChange={v => setScoreMap(prev => ({ ...prev, [st.id]: v }))}
                                  min={0} max={baremeMax} id={`score-${st.id}`} placeholder="0"
                                  className="w-16 text-center px-2 py-1 rounded-lg border text-xs font-black outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
                                  style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)', color: 'var(--text-primary)' }} />
                              )}
                              <button type="button" title={isAbs ? 'Marquer présent' : 'Marquer absent'}
                                onClick={() => setScoreMap(prev => ({ ...prev, [st.id]: isAbs ? 0 : 'ABS' }))}
                                className={`px-1.5 py-1 rounded-lg border text-[10px] font-black transition-all cursor-pointer ${isAbs ? 'bg-rose-500/15 text-rose-600 border-rose-500/30' : 'bg-slate-500/10 text-slate-400 border-transparent hover:border-slate-300'}`}>
                                {isAbs ? 'ABS' : <Minus className="w-3 h-3" />}
                              </button>
                            </>
                          )}
                        </div>
                        <div className="col-span-2 flex justify-center">
                          {isAbs
                            ? <span className="px-2 py-0.5 rounded-full text-[9px] font-black bg-rose-500/15 text-rose-600 border border-rose-500/30">Absent</span>
                            : perf ? <span className={`px-2 py-0.5 rounded-full text-[9px] font-black border ${perf.cls}`}>{perf.label}</span>
                            : <span className="text-slate-300 text-[10px]">—</span>
                          }
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Modal Footer */}
        <div className="p-4 border-t flex items-center justify-end gap-3 shrink-0"
          style={{ borderColor: 'var(--border)', background: 'var(--bg-sunken)' }}>
          <button onClick={onClose}
            className="px-4 py-2.5 rounded-xl border text-xs font-black hover:bg-slate-500/10 transition-all cursor-pointer"
            style={{ borderColor: 'var(--border)', color: 'var(--text-primary)' }}>
            Annuler
          </button>
          <button onClick={handleSubmit} disabled={saving}
            className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black shadow-md shadow-indigo-500/25 flex items-center gap-2 transition-all disabled:opacity-60 cursor-pointer">
            <Save className={`w-4 h-4 ${saving ? 'animate-spin' : ''}`} />
            {saving ? 'Enregistrement...' : initialEval ? 'Enregistrer les modifications' : "Créer l'évaluation"}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};

// ── COMPOSANT PRINCIPAL ───────────────────────────────────────────────────────

type Tab = 'supervision' | 'evaluations' | 'overview' | 'byclass' | 'analytics';
type SupervisionSubView = 'agenda' | 'teachers' | 'quotas';
type AgendaScope = 'ALL' | 'LATE' | 'TODAY' | 'WEEK' | 'UPCOMING';
type ScopeType = 'ALL' | 'INTERROGATION' | 'EXAMEN' | 'DEVOIR';

export const EvaluationsExamsManager: React.FC = () => {
  const [classes,  setClasses]  = useState<ClasseScolaire[]>([]);
  const [subjects, setSubjects] = useState<Discipline[]>([]);
  const [students, setStudents] = useState<Eleve[]>([]);
  const [teachers, setTeachers] = useState<MembrePersonnel[]>([]);
  const [allCotes, setAllCotes] = useState<Cote[]>([]);
  const [savedEpreuves, setSavedEpreuves] = useState<EpreuveScolaire[]>([]);
  const [loading,  setLoading]  = useState(true);
  const [saving,   setSaving]   = useState(false);
  const [currentUser, setCurrentUser] = useState<UserSession | null>(null);
  const [currentStaff, setCurrentStaff] = useState<MembrePersonnel | null>(null);

  // Onglet et vues
  const [activeTab,        setActiveTab]        = useState<Tab>('supervision');
  const [supervisionView,  setSupervisionView]  = useState<SupervisionSubView>('agenda');
  const [agendaScope,      setAgendaScope]      = useState<AgendaScope>('ALL');
  const [scopeType,        setScopeType]        = useState<ScopeType>('ALL');
  const [quickEvalType,    setQuickEvalType]    = useState<string>('');

  // Modals & Presets
  const [showModal,        setShowModal]        = useState(false);
  const [editingEval,      setEditingEval]      = useState<EpreuveEnrichi | null>(null);
  const [deleteId,         setDeleteId]         = useState<string | null>(null);
  const [modalPresets,     setModalPresets]     = useState<{ teacherId?: string; classId?: string; subjectId?: string; period?: string; type?: TypeEvaluation }>({});

  // Replanification rapide (Direction)
  const [rescheduleEval,   setRescheduleEval]   = useState<EpreuveEnrichi | null>(null);
  const [rescheduleDate,   setRescheduleDate]   = useState<string>('');
  const [rescheduleReason, setRescheduleReason] = useState<string>('');
  const [rescheduling,     setRescheduling]     = useState<boolean>(false);

  // Quotas view
  const [quotaClassId,     setQuotaClassId]     = useState<string>('');
  const [quotaPeriod,      setQuotaPeriod]      = useState<string>('P1');

  // Toast feedback
  const [toastMsg,         setToastMsg]         = useState<{ message: string; type: 'success' | 'info' | 'warning' } | null>(null);

  // Filtres standards
  const [classFilter,    setClassFilter]    = useState('');
  const [subjectFilter,  setSubjectFilter]  = useState('');
  const [periodFilter,   setPeriodFilter]   = useState('');
  const [typeFilter,     setTypeFilter]     = useState('');
  const [statutFilter,   setStatutFilter]   = useState('');
  const [profFilter,     setProfFilter]     = useState('');
  const [optionFilter,   setOptionFilter]   = useState('');
  const [roomFilter,     setRoomFilter]     = useState('');
  const [registerFilter, setRegisterFilter] = useState('');
  const [dateFilter,     setDateFilter]     = useState('');
  const [search,         setSearch]         = useState('');
  const [byClassId,      setByClassId]      = useState('');

  const showToast = (message: string, type: 'success' | 'info' | 'warning' = 'success') => {
    setToastMsg({ message, type });
    setTimeout(() => setToastMsg(null), 4000);
  };

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [cls, subs, sts, stf, cots, userAssigned, storedEpreuves] = await Promise.all([
        LocalDatabaseService.getClasses(),
        LocalDatabaseService.getSubjects(),
        LocalDatabaseService.getEleves(),
        LocalDatabaseService.getStaff(),
        LocalDatabaseService.getCotes(),
        LocalDatabaseService.getCurrentUserAssignedClasses(),
        LocalDatabaseService.getEpreuves(),
      ]);

      const user = LocalDatabaseService.getCurrentUser();
      setCurrentUser(user);
      let staffMatch: MembrePersonnel | null = null;
      if (user) {
        const userFullName = (user.nom || '').toLowerCase().trim();
        staffMatch = (stf || []).find(s =>
          (s.email && s.email.toLowerCase() === user.email?.toLowerCase()) ||
          (userFullName === `${(s.prenom || '').toLowerCase().trim()} ${(s.nom || '').toLowerCase().trim()}`.trim() ||
           userFullName === (s.nom || '').toLowerCase().trim())
        ) || null;
      }
      setCurrentStaff(staffMatch);

      const isTeacher = user?.role === 'ENSEIGNANT' || user?.role === 'TITULAIRE';
      if (isTeacher) {
        setActiveTab(prev => prev === 'supervision' ? 'evaluations' : prev);
      }

      let filteredCls = cls || [];
      let filteredSts = sts || [];

      if (userAssigned !== null) {
        filteredCls = (cls || []).filter(c =>
          userAssigned.some(ac =>
            ac.toLowerCase().trim() === c.nom.toLowerCase().trim() ||
            c.nom.toLowerCase().includes(ac.toLowerCase().trim()) ||
            ac.toLowerCase().includes(c.nom.toLowerCase().trim())
          )
        );
        filteredSts = (sts || []).filter(s => {
          const sc = (s.nomClasse || (s as any).classe || (s as any).salle || '').toLowerCase().trim();
          return userAssigned.some(ac => {
            const acLower = ac.toLowerCase().trim();
            return sc === acLower || sc.includes(acLower) || acLower.includes(sc);
          });
        });
      }

      let filteredCots = cots || [];
      if (userAssigned !== null) {
        filteredCots = (cots || []).filter(c =>
          filteredCls.some(fc => fc.id === c.classeId || (c.classeId && fc.id === c.classeId)) &&
          (!isTeacher || !staffMatch || c.enseignantId === staffMatch.id)
        );
      }

      setClasses(filteredCls);
      setSubjects(subs || []);
      setStudents(filteredSts);
      setTeachers(stf || []);
      setAllCotes(filteredCots);
      setSavedEpreuves(isTeacher
        ? (storedEpreuves || []).filter(ep =>
            (staffMatch && ep.professeurId === staffMatch.id) ||
            (user?.id && ep.professeurId === user.id) ||
            filteredCls.some(fc => fc.id === ep.classeId)
          )
        : (storedEpreuves || []));

      if (filteredCls.length > 0) {
        setQuotaClassId(prev => prev || filteredCls[0].id);
      }
    } catch (err) { console.error('[EvaluationsExamsManager] load error:', err); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  // Synchronisation automatique en temps réel depuis Ecolisa Mobile (LAN)
  useEffect(() => {
    const api = (window as any)?.electronAPI;
    if (!api?.onLanDataChanged) return;
    const unsub = api.onLanDataChanged((ev: { entity?: string }) => {
      if (ev?.entity === 'epreuves' || ev?.entity === 'cotes') {
        load();
      }
    });
    return () => { if (typeof unsub === 'function') unsub(); };
  }, [load]);

  const isTeacherView = currentUser?.role === 'ENSEIGNANT' || currentUser?.role === 'TITULAIRE';
  const isAdminView = !isTeacherView;
  const isLeadership = [
    'PROMOTEUR_ADMIN',
    'PREFET_DIRECTEUR',
    'DIRECTEUR_ECOLE',
    'DIRECTEUR_ETUDES',
    'DIRECTEUR_DISCIPLINE',
    'CENSEUR',
  ].includes(currentUser?.role || '') || isAdminView;

  const todayStr = useMemo(() => new Date().toISOString().split('T')[0], []);
  const in7DaysStr = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    return d.toISOString().split('T')[0];
  }, []);

  const epreuves = useMemo(() => buildEpreuves(savedEpreuves, allCotes, classes, subjects, teachers), [savedEpreuves, allCotes, classes, subjects, teachers]);

  // Données enrichies de supervision
  const supervisionData = useMemo(() => {
    const interrogations = epreuves.filter(e => e.type === 'INTERROGATION');

    // Retard de cotation : date passée mais cotes vides ou statut encore planifiée
    const lateEvals = epreuves.filter(e =>
      e.dateEvaluation &&
      e.dateEvaluation < todayStr &&
      (e.cotes.length === 0 || e.statut === 'PLANIFIEE')
    );

    const todayEvals = epreuves.filter(e => e.dateEvaluation === todayStr);
    const weekEvals = epreuves.filter(e => e.dateEvaluation > todayStr && e.dateEvaluation <= in7DaysStr);
    const upcomingEvals = epreuves.filter(e => e.dateEvaluation > in7DaysStr);
    const completedPastEvals = epreuves.filter(e =>
      e.dateEvaluation &&
      e.dateEvaluation < todayStr &&
      e.cotes.length > 0 &&
      e.statut !== 'PLANIFIEE'
    );

    // Monitoring du corps enseignant
    const teacherStats = teachers.map(teacher => {
      const profEvals = epreuves.filter(e => e.professeurId === teacher.id);
      const profInterrogations = profEvals.filter(e => e.type === 'INTERROGATION');
      const profLate = profEvals.filter(e =>
        e.dateEvaluation &&
        e.dateEvaluation < todayStr &&
        (e.cotes.length === 0 || e.statut === 'PLANIFIEE')
      );
      const profCompleted = profEvals.filter(e => e.cotes.length > 0 || e.statut === 'CORRIGEE' || e.statut === 'PUBLIEE');
      const classesCovered = Array.from(new Set(profEvals.map(e => e.nomClasse).filter(Boolean)));
      const subjectsCovered = Array.from(new Set(profEvals.map(e => e.nomMatiere).filter(Boolean)));

      const totalExpected = profEvals.reduce((acc, ev) => {
        const cls = classes.find(c => c.id === ev.classeId);
        const count = students.filter(s => s.classId === ev.classeId || (cls && s.nomClasse === cls.nom)).length;
        return acc + (count || 1);
      }, 0);
      const totalGrades = profEvals.reduce((acc, ev) => acc + ev.cotes.length, 0);
      const completionRate = totalExpected > 0 ? Math.min(100, Math.round((totalGrades / totalExpected) * 100)) : 100;

      let status: 'A_JOUR' | 'RETARD' | 'AUCUNE' = 'A_JOUR';
      if (profLate.length > 0) status = 'RETARD';
      else if (profEvals.length === 0) status = 'AUCUNE';

      const lastDate = profEvals.map(e => e.dateEvaluation).filter(Boolean).sort().reverse()[0] || null;

      return {
        teacher,
        totalEvals: profEvals.length,
        interrogationsCount: profInterrogations.length,
        lateCount: profLate.length,
        completedCount: profCompleted.length,
        classesCovered,
        subjectsCovered,
        completionRate,
        status,
        lastDate,
      };
    });

    const teachersWithEvals = teacherStats.filter(t => t.totalEvals > 0).length;
    const teachersWithLate = teacherStats.filter(t => t.lateCount > 0).length;
    const totalCompletedEvals = epreuves.filter(e => e.statut === 'CORRIGEE' || e.statut === 'PUBLIEE').length;
    const totalValidatedEvals = epreuves.filter(e => e.integreeRegistre || e.validationStatut === 'VALIDEE').length;

    return {
      interrogations,
      lateEvals,
      todayEvals,
      weekEvals,
      upcomingEvals,
      completedPastEvals,
      teacherStats,
      teachersWithEvals,
      teachersWithLate,
      totalCompletedEvals,
      totalValidatedEvals,
    };
  }, [epreuves, todayStr, in7DaysStr, teachers, classes, students]);

  // Agenda filtré pour le volet échéancier
  const filteredAgendaEvals = useMemo(() => {
    return epreuves.filter(ev => {
      if (scopeType === 'INTERROGATION' && ev.type !== 'INTERROGATION') return false;
      if (scopeType === 'EXAMEN' && ev.type !== 'EXAMEN' && ev.type !== 'EXAMEN_BLANC' && ev.type !== 'COMPOSITION') return false;
      if (scopeType === 'DEVOIR' && ev.type !== 'DEVOIR' && ev.type !== 'PRATIQUE' && ev.type !== 'EXERCICE_CONTROLE') return false;

      const isLate = ev.dateEvaluation && ev.dateEvaluation < todayStr && (ev.cotes.length === 0 || ev.statut === 'PLANIFIEE');
      const isToday = ev.dateEvaluation === todayStr;
      const isWeek = ev.dateEvaluation > todayStr && ev.dateEvaluation <= in7DaysStr;
      const isUpcoming = ev.dateEvaluation > in7DaysStr;

      if (agendaScope === 'LATE' && !isLate) return false;
      if (agendaScope === 'TODAY' && !isToday) return false;
      if (agendaScope === 'WEEK' && !isWeek) return false;
      if (agendaScope === 'UPCOMING' && !isUpcoming) return false;

      if (profFilter && ev.professeurId !== profFilter) return false;
      if (classFilter && ev.classeId !== classFilter) return false;
      if (periodFilter && ev.periode !== periodFilter) return false;

      if (search) {
        const q = search.toLowerCase();
        if (!ev.titre.toLowerCase().includes(q) &&
            !ev.nomClasse.toLowerCase().includes(q) &&
            !ev.nomMatiere.toLowerCase().includes(q) &&
            !(ev.nomProfesseur || '').toLowerCase().includes(q)) return false;
      }
      return true;
    });
  }, [epreuves, scopeType, agendaScope, todayStr, in7DaysStr, profFilter, classFilter, periodFilter, search]);

  // Filtre classique de la liste générale
  const filteredEpreuves = useMemo(() => epreuves.filter(ev => {
    if (quickEvalType === 'INTERROGATION' && ev.type !== 'INTERROGATION') return false;
    if (quickEvalType === 'EXAMEN' && ev.type !== 'EXAMEN' && ev.type !== 'EXAMEN_BLANC' && ev.type !== 'COMPOSITION') return false;
    if (quickEvalType === 'DEVOIR' && ev.type !== 'DEVOIR' && ev.type !== 'PRATIQUE' && ev.type !== 'EXERCICE_CONTROLE') return false;
    if (quickEvalType === 'LATE' && !(ev.dateEvaluation && ev.dateEvaluation < todayStr && (ev.cotes.length === 0 || ev.statut === 'PLANIFIEE'))) return false;
    if (quickEvalType === 'UNVALIDATED' && ev.integreeRegistre) return false;

    if (classFilter   && ev.classeId    !== classFilter)   return false;
    if (subjectFilter && ev.matiereId   !== subjectFilter) return false;
    if (periodFilter  && ev.periode     !== periodFilter)  return false;
    if (typeFilter    && ev.type        !== typeFilter)    return false;
    if (statutFilter  && ev.statut      !== statutFilter)  return false;
    if (profFilter    && ev.professeurId !== profFilter)   return false;
    if (optionFilter  && ev.optionCode !== optionFilter)   return false;
    const evaluationClass = classes.find(c => c.id === ev.classeId);
    if (roomFilter && evaluationClass?.salle !== roomFilter && !(evaluationClass?.salles || []).includes(roomFilter)) return false;
    if (registerFilter === 'INTEGRE' && !ev.integreeRegistre) return false;
    if (registerFilter === 'NON_INTEGRE' && ev.integreeRegistre) return false;
    if (dateFilter && ev.dateEvaluation !== dateFilter) return false;
    if (search) {
      const q = search.toLowerCase();
      if (!ev.titre.toLowerCase().includes(q) &&
          !ev.nomClasse.toLowerCase().includes(q) &&
          !ev.nomMatiere.toLowerCase().includes(q) &&
          !(ev.nomProfesseur || '').toLowerCase().includes(q)) return false;
    }
    return true;
  }), [epreuves, classes, classFilter, subjectFilter, periodFilter, typeFilter, statutFilter, profFilter, optionFilter, roomFilter, registerFilter, dateFilter, search, quickEvalType, todayStr]);

  const { paginated, ...pagination } = usePagination(filteredEpreuves, { defaultPageSize: 12 });

  // Quotas EPST par classe
  const selectedQuotaClass = useMemo(() => classes.find(c => c.id === quotaClassId) || classes[0] || null, [classes, quotaClassId]);

  const classSubjectsWithQuotas = useMemo(() => {
    if (!selectedQuotaClass) return [];
    const classSubjects = getAvailableSubjectsForContext(subjects, selectedQuotaClass, selectedQuotaClass.optionCode || 'TRONC_COMMUN', null, classes);

    return classSubjects.map(subj => {
      const evals = epreuves.filter(e =>
        e.classeId === selectedQuotaClass.id &&
        e.matiereId === subj.id &&
        e.periode === quotaPeriod
      );
      const interrogations = evals.filter(e => e.type === 'INTERROGATION');
      const exams = evals.filter(e => e.type === 'EXAMEN' || e.type === 'EXAMEN_BLANC' || e.type === 'COMPOSITION');
      const otherEvals = evals.filter(e => e.type !== 'INTERROGATION' && e.type !== 'EXAMEN' && e.type !== 'EXAMEN_BLANC' && e.type !== 'COMPOSITION');

      const assignedProfId = evals.find(e => e.professeurId)?.professeurId ||
        teachers.find(t => `${t.prenom} ${t.nom}` === selectedQuotaClass.professeurTitulaire || t.id === selectedQuotaClass.professeurTitulaire)?.id || '';
      const prof = teachers.find(t => t.id === assignedProfId);

      const requiredMin = 2; // Norme EPST RDC
      const isCompliant = interrogations.length >= requiredMin;
      const isWarning = interrogations.length === 1;
      const isAlert = interrogations.length === 0;

      return {
        subject: subj,
        prof,
        totalEvals: evals.length,
        interrogationsCount: interrogations.length,
        examsCount: exams.length,
        otherCount: otherEvals.length,
        requiredMin,
        isCompliant,
        isWarning,
        isAlert,
        evals,
      };
    });
  }, [selectedQuotaClass, subjects, classes, epreuves, quotaPeriod, teachers]);

  const globalStats = useMemo(() => {
    const totalEvals   = epreuves.length;
    const totalCotes   = epreuves.reduce((a, e) => a + e.nbParticipants, 0);
    const avgPct       = epreuves.length > 0 ? Math.round(epreuves.reduce((a, e) => a + e.moyennePct, 0) / epreuves.length) : 0;
    const tauxReussite = epreuves.length > 0 ? Math.round(epreuves.reduce((a, e) => a + e.tauxReussite, 0) / epreuves.length) : 0;
    const byType    = EVAL_TYPES.map(t => ({ ...t, count: epreuves.filter(e => e.type === t.value).length })).filter(t => t.count > 0);
    const byPeriode = PERIODS.map(p => {
      const pe = epreuves.filter(e => e.periode === p.value);
      return { ...p, count: pe.length, avgPct: pe.length > 0 ? Math.round(pe.reduce((a, e) => a + e.moyennePct, 0) / pe.length) : 0 };
    }).filter(p => p.count > 0);
    return { totalEvals, totalCotes, avgPct, tauxReussite, byType, byPeriode };
  }, [epreuves]);

  const handleSave = async (data: Partial<EpreuveEnrichi> & { scoreMap: Record<string, number> }) => {
    setSaving(true);
    try {
      const evId = editingEval?.id || uuid();
      if (editingEval) {
        const existing = await LocalDatabaseService.getCotes({ evaluationId: evId });
        await Promise.all(existing.map(c => LocalDatabaseService.deleteCote(c.id)));
      }
      const cls = classes.find(c => c.id === data.classeId);
      const classStudents = students.filter(s => s.classId === data.classeId || (cls && s.nomClasse === cls.nom));
      const prof = teachers.find(t => t.id === data.professeurId);
      const hasScores = classStudents.some(st => data.scoreMap[st.id] !== undefined);
      const evaluationStatus: StatutEvaluation = hasScores ? 'CORRIGEE' : (data.statut || 'PLANIFIEE');
      const storedEvaluation: EpreuveScolaire = {
        id: evId,
        titre: data.titre || '',
        type: data.type === 'PRATIQUE' ? 'TRAVAIL_PRATIQUE' : (data.type || 'INTERROGATION') as EpreuveScolaire['type'],
        cible: data.type === 'EXAMEN' || data.type === 'EXAMEN_BLANC' || data.type === 'COMPOSITION' ? 'EXAMEN' : 'PERIODE',
        periode: (data.periode || 'P1') as EpreuveScolaire['periode'],
        cycleId: cls?.cycleId || '',
        classeId: data.classeId || '',
        nomClasse: cls?.nom || 'Classe',
        optionCode: data.optionCode || cls?.optionCode,
        matiereId: data.matiereId || '',
        nomMatiere: subjects.find(s => s.id === data.matiereId)?.nom || 'Cours',
        professeurId: data.professeurId || '',
        nomProfesseur: prof ? `${prof.prenom} ${prof.nom}` : '',
        schoolYearId: cls?.schoolYearId,
        dateEpreuve: data.dateEvaluation || new Date().toISOString().split('T')[0],
        dateEmission: data.dateEmission || data.dateEvaluation || new Date().toISOString().split('T')[0],
        dateRemise: data.dateRemise,
        dateDerogation: data.dateDerogation,
        maxPoints: data.baremeMax || 10,
        statut: evaluationStatus === 'PLANIFIEE' ? 'PROGRAMMEE' : evaluationStatus,
        validationStatut: hasScores ? 'EN_ATTENTE' : editingEval?.validationStatut,
        integreeRegistre: hasScores ? false : (editingEval?.integreeRegistre || false),
        remarques: data.remarques,
      };
      if (editingEval && savedEpreuves.some(ep => ep.id === evId)) await LocalDatabaseService.updateEpreuve(evId, storedEvaluation);
      else await LocalDatabaseService.addEpreuve(storedEvaluation);
      const toSave: Cote[] = classStudents
        .filter(st => data.scoreMap[st.id] !== undefined)
        .map(st => ({
          id: uuid(), evaluationId: evId, eleveId: st.id, anneeScolaireId: st.schoolYearId,
          matiereId: data.matiereId || '', classeId: data.classeId || '',
          enseignantId: data.professeurId || '', optionCode: data.optionCode || cls?.optionCode || '',
          periode: data.periode || 'P1', type: data.type || 'INTERROGATION',
          score: Math.min(data.baremeMax || 10, Math.max(0, data.scoreMap[st.id])),
          maxScore: data.baremeMax || 10,
          dateCote: data.dateEvaluation || new Date().toISOString().split('T')[0],
          titre: data.titre || '', libelle: data.titre || '',
          statut: 'SOUMIS',
        }));
      await Promise.all(toSave.map(c => LocalDatabaseService.addCote(c)));
      const currentUser = LocalDatabaseService.getCurrentUser();
      await LocalDatabaseService.addAuditEntry({
        userId: currentUser?.id,
        userNom: currentUser?.nom || 'Utilisateur',
        userRole: currentUser?.role,
        action: editingEval ? 'MODIFICATION_EVALUATION' : 'CREATION_EVALUATION',
        module: 'PEDAGOGIE',
        entite: 'EpreuveScolaire',
        entiteId: evId,
        details: {
          titre: storedEvaluation.titre,
          type: storedEvaluation.type,
          classeNom: storedEvaluation.nomClasse,
          matiereNom: storedEvaluation.nomMatiere,
          dateEpreuve: storedEvaluation.dateEpreuve,
          dateEmission: storedEvaluation.dateEmission,
          dateRemise: storedEvaluation.dateRemise,
          dateDerogation: storedEvaluation.dateDerogation,
          nombreCotesSaisies: toSave.length,
          baremeMax: storedEvaluation.maxPoints,
        },
      });
      showToast(editingEval ? "Évaluation mise à jour avec succès" : "Nouvelle évaluation enregistrée");
      setShowModal(false); setEditingEval(null); await load();
    } catch (err) { console.error('[handleSave]', err); }
    finally { setSaving(false); }
  };

  const handleDelete = async (id: string) => {
    const cotes = await LocalDatabaseService.getCotes({ evaluationId: id });
    await Promise.all(cotes.map(c => LocalDatabaseService.deleteCote(c.id)));
    if (savedEpreuves.some(ep => ep.id === id)) await LocalDatabaseService.deleteEpreuve(id);
    showToast("Évaluation supprimée avec succès");
    setDeleteId(null); await load();
  };

  const handleValidate = async (ev: EpreuveEnrichi, approved: boolean) => {
    if (!isAdminView) return;
    const now = new Date().toISOString();
    const stored = savedEpreuves.find(ep => ep.id === ev.id);
    if (stored) {
      await LocalDatabaseService.updateEpreuve(ev.id, approved ? {
        statut: 'PUBLIEE', validationStatut: 'VALIDEE', integreeRegistre: true,
        valideParId: currentUser?.id, valideParNom: currentUser?.nom || 'Administration', valideLe: now,
      } : {
        statut: 'CORRIGEE', validationStatut: 'REJETEE', integreeRegistre: false,
        valideParId: currentUser?.id, valideParNom: currentUser?.nom || 'Administration', valideLe: now,
      });
    }
    await Promise.all(ev.cotes.map(cote => LocalDatabaseService.updateCote(cote.id, {
      statut: approved ? 'VALIDE_DE' : 'REJETE_DE',
      valideDELe: approved ? now : undefined,
      valideParDEId: approved ? currentUser?.id : undefined,
    })));
    showToast(approved ? `Épreuve "${ev.titre}" validée et intégrée au registre` : `Épreuve "${ev.titre}" rejetée pour révision`);
    await load();
  };

  const handleQuickReschedule = async () => {
    if (!rescheduleEval || !rescheduleDate) return;
    setRescheduling(true);
    try {
      const updatedRemarques = rescheduleReason
        ? `${rescheduleEval.remarques ? rescheduleEval.remarques + ' | ' : ''}Replanifiée au ${new Date(rescheduleDate + 'T00:00:00').toLocaleDateString('fr-CD')} : ${rescheduleReason}`
        : rescheduleEval.remarques;

      await LocalDatabaseService.updateEpreuve(rescheduleEval.id, {
        dateEpreuve: rescheduleDate,
        remarques: updatedRemarques,
      });

      if (rescheduleEval.cotes.length > 0) {
        await Promise.all(rescheduleEval.cotes.map(c =>
          LocalDatabaseService.updateCote(c.id, { dateCote: rescheduleDate })
        ));
      }

      LocalDatabaseService.logAction('MODIFICATION', 'ACADEMIQUE', 'EpreuveScolaire', rescheduleEval.id, {
        action: 'REPLANIFICATION',
        ancienneDate: rescheduleEval.dateEvaluation,
        nouvelleDate: rescheduleDate,
        motif: rescheduleReason,
      });

      showToast(`Épreuve reportée au ${new Date(rescheduleDate + 'T00:00:00').toLocaleDateString('fr-CD')}`);
      setRescheduleEval(null);
      setRescheduleDate('');
      setRescheduleReason('');
      await load();
    } catch (err) {
      console.error('[handleQuickReschedule]', err);
      showToast("Erreur lors du report de date", 'warning');
    } finally {
      setRescheduling(false);
    }
  };

  const handleRemindTeacher = (teacher: MembrePersonnel, lateCount: number) => {
    LocalDatabaseService.logAction('NOTIFICATION', 'ACADEMIQUE', 'MembrePersonnel', teacher.id, {
      action: 'RAPPEL_COTATION',
      enseignant: `${teacher.prenom} ${teacher.nom}`,
      retards: lateCount,
      date: new Date().toISOString(),
    });
    showToast(`Rappel officiel transmis à ${teacher.prenom} ${teacher.nom} (${lateCount > 0 ? `${lateCount} épreuve(s) en retard` : 'Planification requise'}).`, 'info');
  };

  const openCreate = (presets?: { teacherId?: string; classId?: string; subjectId?: string; period?: string; type?: TypeEvaluation }) => {
    setEditingEval(null);
    setModalPresets(presets || {});
    setShowModal(true);
  };

  const openEdit = (ev: EpreuveEnrichi) => {
    setEditingEval(ev);
    setShowModal(true);
  };

  const exportPDF = async () => {
    const { jsPDF } = await import('jspdf');
    const autoTableModule = await import('jspdf-autotable');
    const autoTable = (autoTableModule as any).default || autoTableModule;
    const doc = new jsPDF('landscape', 'mm', 'a4');
    doc.setFont('helvetica', 'bold'); doc.setFontSize(15);
    doc.text('Répertoire des évaluations et examens', 14, 16);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9);
    doc.text(`Généré le ${new Date().toLocaleDateString('fr-CD')} · ${filteredEpreuves.length} évaluation(s)`, 14, 23);
    autoTable(doc, {
      startY: 29,
      head: [['Évaluation', 'Classe / Option', 'Cours', 'Professeur', 'Date', 'Période', 'Participants', 'Performance', 'Statut', 'Registre']],
      body: filteredEpreuves.map(ev => [ev.titre, `${ev.nomClasse}${ev.optionCode ? ` · ${getOptionLabel(ev.optionCode)}` : ''}`, ev.nomMatiere, ev.nomProfesseur || '—', ev.dateEvaluation, ev.periode, ev.nbParticipants, `${ev.moyennePct}%`, statutInfo(ev.statut).label, ev.integreeRegistre ? 'Intégrée' : 'Non intégrée']),
      theme: 'grid', styles: { fontSize: 8, cellPadding: 2.4 }, headStyles: { fillColor: [67, 56, 202], textColor: 255 },
    });
    doc.save(`Evaluations_ECOLISA_${new Date().toISOString().slice(0, 10)}.pdf`);
  };

  const exportCSV = () => {
    let csv = 'Evaluation,Type,Classe,Matière,Période,Professeur,Date,Élève,Matricule,Score,Bareme,Pct\n';
    for (const ev of epreuves) {
      for (const c of ev.cotes) {
        const st  = students.find(s => s.id === c.eleveId);
        const pct = ev.baremeMax > 0 ? Math.round((c.score / ev.baremeMax) * 100) : 0;
        csv += `"${ev.titre}","${typeInfo(ev.type).label}","${ev.nomClasse}","${ev.nomMatiere}","${ev.periode}","${ev.nomProfesseur || '—'}","${ev.dateEvaluation}","${st ? `${st.nom} ${st.prenom}` : c.eleveId}","${st?.registrationNumber || ''}",${c.score},${ev.baremeMax},${pct}%\n`;
      }
    }
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a   = document.createElement('a');
    a.href = url; a.download = `evaluations-ecolisa-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click(); URL.revokeObjectURL(url);
  };

  const smartFilterOptions = useMemo(() => {
    const roomClassIds = new Set(classes.filter(c => !roomFilter || c.salle === roomFilter || (c.salles || []).includes(roomFilter)).map(c => c.id));
    const byRoom = roomFilter ? epreuves.filter(ev => roomClassIds.has(ev.classeId)) : epreuves;
    const byTeacher = profFilter ? byRoom.filter(ev => ev.professeurId === profFilter) : byRoom;
    const byOption = optionFilter ? byTeacher.filter(ev => ev.optionCode === optionFilter) : byTeacher;
    const byClass = classFilter ? byOption.filter(ev => ev.classeId === classFilter) : byOption;
    const bySubject = subjectFilter ? byClass.filter(ev => ev.matiereId === subjectFilter) : byClass;
    const byPeriod = periodFilter ? bySubject.filter(ev => ev.periode === periodFilter) : bySubject;
    const availableClassIds = new Set(byOption.map(ev => ev.classeId));
    const availableSubjectIds = new Set(byClass.map(ev => ev.matiereId));
    const availableTeacherIds = new Set((classFilter || optionFilter || subjectFilter ? epreuves.filter(ev =>
      (!classFilter || ev.classeId === classFilter) &&
      (!optionFilter || ev.optionCode === optionFilter) &&
      (!subjectFilter || ev.matiereId === subjectFilter)
    ) : epreuves).map(ev => ev.professeurId).filter(Boolean));
    const availableOptions = new Set((classFilter ? epreuves.filter(ev => ev.classeId === classFilter) : byTeacher).map(ev => ev.optionCode).filter(Boolean) as string[]);
    const availablePeriods = new Set(bySubject.map(ev => ev.periode));
    const availableDates = Array.from(new Set(byPeriod.map(ev => ev.dateEvaluation).filter(Boolean))).sort().reverse();
    const contextualClassIds = Array.from(availableClassIds);

    return {
      classes: [{ value: '', label: 'Toutes les classes' }, ...formatClassSelectOptions(classes.filter(c => availableClassIds.has(c.id)))],
      subjects: [{ value: '', label: 'Tous les cours' }, ...formatSubjectSelectOptions(subjects.filter(s => availableSubjectIds.has(s.id)))],
      periods: [{ value: '', label: 'Toutes les périodes' }, ...PERIODS.filter(p => availablePeriods.has(p.value)).map(p => ({ value: p.value, label: p.label }))],
      teachers: [{ value: '', label: 'Tous les enseignants' }, ...teachers.filter(t => availableTeacherIds.has(t.id)).map(t => ({ value: t.id, label: `${t.prenom} ${t.nom}` }))],
      options: [{ value: '', label: 'Toutes les options' }, ...Array.from(availableOptions).map(value => ({ value, label: getOptionLabel(value) }))],
      rooms: [{ value: '', label: 'Toutes les salles' }, ...Array.from(new Set(classes.map(c => c.salle).filter(Boolean))).map(value => ({ value: value as string, label: `Salle ${value}` }))],
      dates: [{ value: '', label: 'Toutes les dates' }, ...availableDates.map(value => ({ value, label: new Date(`${value}T00:00:00`).toLocaleDateString('fr-CD') }))],
      classIds: contextualClassIds,
    };
  }, [epreuves, classes, subjects, teachers, profFilter, optionFilter, roomFilter, classFilter, subjectFilter, periodFilter]);

  const classOpts = smartFilterOptions.classes;
  const subjectOpts = smartFilterOptions.subjects;
  const periodOpts = smartFilterOptions.periods;
  const profOpts = smartFilterOptions.teachers;
  const optionOpts = smartFilterOptions.options;
  const roomOpts = smartFilterOptions.rooms;
  const dateOpts = smartFilterOptions.dates;
  const typeOpts = [{ value: '', label: 'Tous les types' }, ...EVAL_TYPES.map(t => ({ value: t.value, label: `[${t.abbr}] ${t.label}` }))];
  const statutOpts = [{ value: '', label: 'Tous les statuts' }, ...STATUTS.map(s => ({ value: s.value, label: s.label }))];
  const registerOpts = [{ value: '', label: 'Tous les registres' }, { value: 'INTEGRE', label: 'Intégrées au registre' }, { value: 'NON_INTEGRE', label: 'Non intégrées' }];

  useEffect(() => {
    if (classFilter && !classOpts.some(option => option.value === classFilter)) setClassFilter('');
    if (subjectFilter && !subjectOpts.some(option => option.value === subjectFilter)) setSubjectFilter('');
    if (periodFilter && !periodOpts.some(option => option.value === periodFilter)) setPeriodFilter('');
    if (profFilter && !profOpts.some(option => option.value === profFilter)) setProfFilter('');
    if (optionFilter && !optionOpts.some(option => option.value === optionFilter)) setOptionFilter('');
    if (roomFilter && !roomOpts.some(option => option.value === roomFilter)) setRoomFilter('');
    if (dateFilter && !dateOpts.some(option => option.value === dateFilter)) setDateFilter('');
  }, [classFilter, subjectFilter, periodFilter, profFilter, optionFilter, roomFilter, dateFilter, classOpts, subjectOpts, periodOpts, profOpts, optionOpts, roomOpts, dateOpts]);

  const byClassEpreuves = useMemo(() => byClassId ? epreuves.filter(e => e.classeId === byClassId) : [], [epreuves, byClassId]);
  const byClassStudents = useMemo(() => {
    if (!byClassId) return [];
    const cls = classes.find(c => c.id === byClassId);
    return students
      .filter(s => s.classId === byClassId || (cls && s.nomClasse === cls.nom))
      .sort((a, b) => a.nom.localeCompare(b.nom));
  }, [byClassId, students, classes]);

  const TABS: { id: Tab; label: string; icon: React.FC<any> }[] = useMemo(() => {
    if (isAdminView) {
      return [
        { id: 'supervision', label: 'Supervision & Pilotage', icon: ShieldCheck  },
        { id: 'evaluations', label: 'Toutes les Évaluations', icon: ClipboardList },
        { id: 'overview',    label: "Vue d'ensemble",         icon: BarChart3     },
        { id: 'byclass',     label: 'Par Classe',             icon: GraduationCap },
        { id: 'analytics',   label: 'Analyses & Performances', icon: TrendingUp   },
      ];
    }
    return [
      { id: 'evaluations', label: 'Mes Évaluations & Interrogations', icon: ClipboardList },
      { id: 'overview',    label: "Vue d'ensemble",                   icon: BarChart3     },
      { id: 'byclass',     label: 'Par Classe',                       icon: GraduationCap },
      { id: 'analytics',   label: 'Mes Analyses',                     icon: TrendingUp    },
    ];
  }, [isAdminView]);

  const clearFilters = () => {
    setClassFilter(''); setSubjectFilter(''); setPeriodFilter('');
    setTypeFilter(''); setStatutFilter(''); setProfFilter(''); setOptionFilter('');
    setRoomFilter(''); setRegisterFilter(''); setDateFilter(''); setSearch('');
    setQuickEvalType('');
  };
  const hasFilters = !!(classFilter || subjectFilter || periodFilter || typeFilter || statutFilter || profFilter || optionFilter || roomFilter || registerFilter || dateFilter || search || quickEvalType);

  // ── RENDER ─────────────────────────────────────────────────────────────────
  return (
    <div className="space-y-5 animate-fade-in">

      {/* ═══ HEADER ═══ */}
      <div className="p-5 rounded-2xl border shadow-md" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}>
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-3 rounded-2xl bg-gradient-to-tr from-indigo-600 to-violet-600 text-white shadow-md shadow-indigo-500/30">
              {isAdminView ? <ShieldCheck className="w-6 h-6" /> : <Award className="w-6 h-6" />}
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-xl font-black tracking-tight" style={{ color: 'var(--text-primary)' }}>
                  {isTeacherView ? 'Mes Évaluations & Examens' : 'Pilotage & Supervision des Évaluations'}
                </h1>
                {isAdminView && (
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border border-indigo-500/30">
                    Direction & Pilotage
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {isTeacherView
                  ? 'Créer, planifier, corriger et transmettre mes interrogations et devoirs.'
                  : 'Supervision pédagogique, contrôle des interrogations programmées par les enseignants et gestion du registre.'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <button onClick={exportPDF}
              className="px-3.5 py-2.5 rounded-xl bg-slate-700 hover:bg-slate-600 text-white text-xs font-black flex items-center gap-1.5 transition-all cursor-pointer">
              <FileText className="w-3.5 h-3.5" /> Exporter PDF
            </button>
            <button onClick={exportCSV}
              className="px-3.5 py-2.5 rounded-xl border text-xs font-black flex items-center gap-1.5 hover:bg-slate-500/10 transition-all cursor-pointer"
              style={{ borderColor: 'var(--border)', color: 'var(--text-primary)' }}>
              <Download className="w-3.5 h-3.5" /> CSV
            </button>
            <button onClick={() => openCreate({ type: 'INTERROGATION' })}
              className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 active:scale-[0.97] text-white text-xs font-black shadow-md shadow-indigo-500/25 flex items-center gap-1.5 transition-all cursor-pointer">
              <Plus className="w-4 h-4" /> Programmer une Interrogation
            </button>
            <button onClick={() => openCreate()} disabled={isTeacherView && !currentStaff}
              title={isTeacherView && !currentStaff ? 'Aucun dossier enseignant lié à ce compte.' : undefined}
              className="px-3.5 py-2.5 rounded-xl border text-xs font-black flex items-center gap-1.5 hover:bg-slate-500/10 transition-all cursor-pointer disabled:opacity-40"
              style={{ borderColor: 'var(--border)', color: 'var(--text-primary)' }}>
              <ClipboardList className="w-3.5 h-3.5" /> Autre Épreuve
            </button>
          </div>
        </div>

        {/* Global Stats Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-5 pt-5 border-t border-slate-100 dark:border-slate-800/40">
          {[
            { label: 'Évaluations créées', val: globalStats.totalEvals,         color: '#6366f1', icon: ClipboardList, sub: `${classes.length} classe(s)` },
            { label: 'Cotes saisies',       val: globalStats.totalCotes,         color: '#10b981', icon: FileText,      sub: `${students.length} élèves` },
            { label: 'Moyenne générale',    val: `${globalStats.avgPct}%`,       color: '#f59e0b', icon: TrendingUp,    sub: 'Sur toutes périodes' },
            { label: 'Taux de réussite',    val: `${globalStats.tauxReussite}%`, color: '#8b5cf6', icon: CheckCircle2,  sub: 'Score ≥ 50%' },
          ].map(s => (
            <div key={s.label} className="p-4 rounded-xl hover:shadow-md transition-all" style={{ background: 'var(--bg-sunken)' }}>
              <div className="flex items-center justify-between mb-2">
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">{s.label}</span>
                <div className="w-8 h-8 rounded-lg flex items-center justify-center" style={{ background: `${s.color}15` }}>
                  <s.icon className="w-4 h-4" style={{ color: s.color }} />
                </div>
              </div>
              <p className="text-2xl font-black" style={{ color: s.color }}>{s.val}</p>
              <p className="text-[10.5px] text-slate-400 font-medium mt-0.5">{s.sub}</p>
            </div>
          ))}
        </div>
      </div>

      {/* ═══ ONGLETS PRINCIPAUX ═══ */}
      <div className="flex items-center gap-1.5 p-1.5 rounded-2xl border shadow-xs overflow-x-auto"
        style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}>
        {TABS.map(tab => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button key={tab.id} onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-black whitespace-nowrap transition-all duration-200 cursor-pointer
                ${isActive ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-md shadow-indigo-500/25'
                           : 'text-slate-500 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-slate-500/10'}`}>
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
              {tab.id === 'supervision' && supervisionData.lateEvals.length > 0 && (
                <span className={`px-1.5 py-0.2 rounded-full text-[9px] font-mono ${isActive ? 'bg-rose-500 text-white' : 'bg-rose-500/20 text-rose-500'}`}>
                  {supervisionData.lateEvals.length}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* ═══ ONGLET SUPERVISION & PILOTAGE (ADMIN / DIRECTION) ═══ */}
      {activeTab === 'supervision' && isAdminView && (
        <div className="space-y-5 animate-fade-in">
          {/* Supervision KPIs */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <div onClick={() => { setSupervisionView('agenda'); setScopeType('INTERROGATION'); setAgendaScope('ALL'); }}
              className="p-4 rounded-xl border hover:shadow-md transition-all cursor-pointer group"
              style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}>
              <div className="flex items-center justify-between mb-2">
                <span className="text-[10px] font-black uppercase text-indigo-500">Interrogations</span>
                <ClipboardList className="w-4 h-4 text-indigo-500" />
              </div>
              <p className="text-2xl font-black" style={{ color: 'var(--text-primary)' }}>{supervisionData.interrogations.length}</p>
              <p className="text-[10.5px] text-slate-400 mt-1">
                {supervisionData.todayEvals.length} auj. · {supervisionData.weekEvals.length} cette sem.
              </p>
            </div>

            <div onClick={() => { setSupervisionView('agenda'); setAgendaScope('LATE'); }}
              className={`p-4 rounded-xl border hover:shadow-md transition-all cursor-pointer group ${supervisionData.lateEvals.length > 0 ? 'bg-rose-500/5 border-rose-500/30' : ''}`}
              style={{ background: supervisionData.lateEvals.length > 0 ? undefined : 'var(--bg-surface)', borderColor: supervisionData.lateEvals.length > 0 ? undefined : 'var(--border)' }}>
              <div className="flex items-center justify-between mb-2">
                <span className={`text-[10px] font-black uppercase ${supervisionData.lateEvals.length > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-400'}`}>
                  Retards Cotation
                </span>
                <AlertTriangle className={`w-4 h-4 ${supervisionData.lateEvals.length > 0 ? 'text-rose-500 animate-pulse' : 'text-slate-400'}`} />
              </div>
              <p className={`text-2xl font-black ${supervisionData.lateEvals.length > 0 ? 'text-rose-600 dark:text-rose-400' : ''}`} style={{ color: supervisionData.lateEvals.length === 0 ? 'var(--text-primary)' : undefined }}>
                {supervisionData.lateEvals.length}
              </p>
              <p className="text-[10.5px] text-slate-400 mt-1">
                {supervisionData.lateEvals.length > 0 ? 'Dates passées sans notes' : 'Toutes cotations à jour'}
              </p>
            </div>

            <div className="p-4 rounded-xl border hover:shadow-md transition-all"
              style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}>
              <div className="flex items-center justify-between mb-2">
                <span className="text-[10px] font-black uppercase text-emerald-500">Taux de Cotation</span>
                <CheckCircle2 className="w-4 h-4 text-emerald-500" />
              </div>
              <p className="text-2xl font-black text-emerald-500">
                {epreuves.length > 0 ? Math.round((supervisionData.totalCompletedEvals / epreuves.length) * 100) : 0}%
              </p>
              <p className="text-[10.5px] text-slate-400 mt-1">
                {supervisionData.totalCompletedEvals} / {epreuves.length} épreuves cotées
              </p>
            </div>

            <div onClick={() => setSupervisionView('teachers')}
              className="p-4 rounded-xl border hover:shadow-md transition-all cursor-pointer group"
              style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}>
              <div className="flex items-center justify-between mb-2">
                <span className="text-[10px] font-black uppercase text-sky-500">Profs Actifs</span>
                <Users className="w-4 h-4 text-sky-500" />
              </div>
              <p className="text-2xl font-black" style={{ color: 'var(--text-primary)' }}>
                {supervisionData.teachersWithEvals} <span className="text-xs text-slate-400 font-bold">/ {teachers.length}</span>
              </p>
              <p className="text-[10.5px] text-slate-400 mt-1">
                {teachers.length - supervisionData.teachersWithEvals} sans épreuve
              </p>
            </div>

            <div className="p-4 rounded-xl border hover:shadow-md transition-all"
              style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}>
              <div className="flex items-center justify-between mb-2">
                <span className="text-[10px] font-black uppercase text-violet-500">Visas Registre</span>
                <ShieldCheck className="w-4 h-4 text-violet-500" />
              </div>
              <p className="text-2xl font-black text-violet-500">{supervisionData.totalValidatedEvals}</p>
              <p className="text-[10.5px] text-slate-400 mt-1">
                {epreuves.length - supervisionData.totalValidatedEvals} en attente de visa
              </p>
            </div>
          </div>

          {/* Sub-view switcher bar */}
          <div className="p-3 rounded-2xl border shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-3"
            style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}>
            <div className="flex items-center gap-1.5 p-1 rounded-xl border"
              style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)' }}>
              <button onClick={() => setSupervisionView('agenda')}
                className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-black transition-all cursor-pointer ${supervisionView === 'agenda' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-500 hover:text-indigo-500'}`}>
                <CalendarDays className="w-3.5 h-3.5" /> Échéancier des Interrogations
              </button>
              <button onClick={() => setSupervisionView('teachers')}
                className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-black transition-all cursor-pointer ${supervisionView === 'teachers' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-500 hover:text-indigo-500'}`}>
                <Users className="w-3.5 h-3.5" /> Suivi par Enseignant
                {supervisionData.teachersWithLate > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full text-[9px] bg-rose-500 text-white font-mono">
                    {supervisionData.teachersWithLate}
                  </span>
                )}
              </button>
              <button onClick={() => setSupervisionView('quotas')}
                className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-black transition-all cursor-pointer ${supervisionView === 'quotas' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-500 hover:text-indigo-500'}`}>
                <ClipboardList className="w-3.5 h-3.5" /> Quotas EPST par Classe
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button onClick={() => openCreate({ type: 'INTERROGATION' })}
                className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 text-white text-xs font-black shadow-sm flex items-center gap-1.5 cursor-pointer">
                <Plus className="w-3.5 h-3.5" /> Programmer une Interrogation
              </button>
            </div>
          </div>

          {/* ═══ VOLET 1 : ÉCHÉANCIER & AGENDA DES INTERROGATIONS ═══ */}
          {supervisionView === 'agenda' && (
            <div className="space-y-4 animate-fade-in">
              {/* Chips filtres d'échéance et de type */}
              <div className="p-4 rounded-2xl border shadow-xs space-y-3" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[10px] font-black uppercase text-slate-400 mr-1">Échéance :</span>
                    {[
                      { id: 'ALL', label: `Toutes (${epreuves.length})` },
                      { id: 'LATE', label: `En retard (${supervisionData.lateEvals.length})`, alert: supervisionData.lateEvals.length > 0 },
                      { id: 'TODAY', label: `Aujourd'hui (${supervisionData.todayEvals.length})` },
                      { id: 'WEEK', label: `Cette semaine (${supervisionData.weekEvals.length})` },
                      { id: 'UPCOMING', label: `À venir (${supervisionData.upcomingEvals.length})` },
                    ].map(f => (
                      <button key={f.id} onClick={() => setAgendaScope(f.id as AgendaScope)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-black transition-all cursor-pointer border ${agendaScope === f.id
                          ? (f.alert ? 'bg-rose-600 text-white border-rose-600 shadow-xs' : 'bg-indigo-600 text-white border-indigo-600 shadow-xs')
                          : (f.alert ? 'bg-rose-500/10 text-rose-600 border-rose-500/30' : 'border-slate-200 dark:border-slate-800 text-slate-500 hover:bg-slate-500/10')}`}>
                        {f.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[10px] font-black uppercase text-slate-400 mr-1">Type :</span>
                    {[
                      { id: 'ALL', label: 'Tous' },
                      { id: 'INTERROGATION', label: '[INT] Interrogations' },
                      { id: 'EXAMEN', label: '[EX] Examens' },
                      { id: 'DEVOIR', label: '[DD/TP] Devoirs/TP' },
                    ].map(st => (
                      <button key={st.id} onClick={() => setScopeType(st.id as ScopeType)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-black transition-all cursor-pointer border ${scopeType === st.id
                          ? 'bg-slate-800 dark:bg-slate-200 text-white dark:text-slate-900 border-transparent'
                          : 'border-slate-200 dark:border-slate-800 text-slate-500 hover:bg-slate-500/10'}`}>
                        {st.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t" style={{ borderColor: 'var(--border)' }}>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 mb-1">Filtrer par enseignant</label>
                    <CustomSelect options={profOpts} value={profFilter} onChange={setProfFilter} searchable placeholder="Tous les enseignants" />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 mb-1">Filtrer par classe</label>
                    <CustomSelect options={classOpts} value={classFilter} onChange={setClassFilter} placeholder="Toutes les classes" />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 mb-1">Recherche rapide</label>
                    <div className="relative">
                      <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
                      <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Titre, cours, classe..."
                        className="w-full h-10 pl-9 pr-3.5 rounded-xl border text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                        style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)', color: 'var(--text-primary)' }} />
                    </div>
                  </div>
                </div>
              </div>

              {/* Liste des épreuves de l'agenda */}
              {filteredAgendaEvals.length === 0 ? (
                <EmptyStateBlock icon={CalendarDays} title="Aucune interrogation trouvée pour ces critères"
                  desc="Modifiez les filtres de calendrier ou planifiez une nouvelle interrogation pour les enseignants."
                  action={
                    <button onClick={() => openCreate({ type: 'INTERROGATION' })}
                      className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black shadow-md inline-flex items-center gap-2 cursor-pointer">
                      <Plus className="w-4 h-4" /> Programmer une Interrogation
                    </button>
                  }
                />
              ) : (
                <div className="space-y-3">
                  {filteredAgendaEvals.map(ev => {
                    const info = typeInfo(ev.type);
                    const relDate = getRelativeDateLabel(ev.dateEvaluation);
                    const clsObj = classes.find(c => c.id === ev.classeId);
                    const totalStudents = students.filter(s => s.classId === ev.classeId || (clsObj && s.nomClasse === clsObj.nom)).length;
                    const cotesCount = ev.cotes.length;
                    const pctCotes = totalStudents > 0 ? Math.round((cotesCount / totalStudents) * 100) : 100;
                    const isLate = ev.dateEvaluation && ev.dateEvaluation < todayStr && (cotesCount === 0 || ev.statut === 'PLANIFIEE');

                    return (
                      <div key={ev.id} className={`p-4 rounded-2xl border transition-all duration-200 ${isLate ? 'border-rose-500/40 bg-rose-500/[0.02]' : 'hover:border-indigo-500/30'}`}
                        style={{ background: isLate ? undefined : 'var(--bg-surface)', borderColor: isLate ? undefined : 'var(--border)' }}>
                        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                          <div className="flex items-start gap-3.5 min-w-0">
                            <div className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0 font-black text-xs border"
                              style={{ background: `${info.color}15`, color: info.color, borderColor: `${info.color}30` }}>
                              {info.abbr}
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 flex-wrap mb-1">
                                <h3 className="text-sm font-black truncate" style={{ color: 'var(--text-primary)' }}>{ev.titre}</h3>
                                <span className={`px-2 py-0.5 rounded-md text-[10px] font-black border ${relDate.cls}`}>
                                  {relDate.text}
                                </span>
                                <StatutPill statut={ev.statut} />
                                {ev.integreeRegistre ? (
                                  <span className="px-2 py-0.5 rounded-md text-[9px] font-black bg-emerald-500/15 text-emerald-600 border border-emerald-500/30 flex items-center gap-1">
                                    <Check className="w-2.5 h-2.5" /> Registre
                                  </span>
                                ) : (
                                  <span className="px-2 py-0.5 rounded-md text-[9px] font-black bg-amber-500/15 text-amber-600 border border-amber-500/30">
                                    Hors registre
                                  </span>
                                )}
                              </div>

                              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-400 font-medium">
                                <span className="flex items-center gap-1 font-bold text-slate-600 dark:text-slate-300">
                                  <BookOpen className="w-3 h-3 text-indigo-400" /> {ev.nomClasse}
                                </span>
                                <span className="flex items-center gap-1">
                                  <Target className="w-3 h-3 text-violet-400" /> {ev.nomMatiere}
                                </span>
                                <span className="flex items-center gap-1">
                                  <Calendar className="w-3 h-3 text-sky-400" /> {ev.periode}
                                </span>
                                <span className="flex items-center gap-1 text-indigo-500 font-semibold">
                                  <User className="w-3 h-3" /> {ev.nomProfesseur || 'Non assigné'}
                                </span>
                                <span className="font-mono text-slate-500">
                                  Barème : {ev.baremeMax} pts
                                </span>
                                {ev.dateEmission && ev.dateEmission !== ev.dateEvaluation && (
                                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] bg-slate-500/10 text-slate-500 font-semibold" title="Date d'émission / définition du sujet">
                                    Émission : {ev.dateEmission}
                                  </span>
                                )}
                                {ev.dateRemise && (
                                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] bg-blue-500/10 text-blue-600 dark:text-blue-400 font-bold" title="Date limite de remise des devoirs/copies">
                                    Remise : {ev.dateRemise}
                                  </span>
                                )}
                                {ev.dateDerogation && (
                                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] bg-amber-500/10 text-amber-600 dark:text-amber-400 font-bold" title="Date de dérogation programmée / session de rattrapage">
                                    Rattrapage : {ev.dateDerogation}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          {/* Avancement cotes + Actions direction */}
                          <div className="flex items-center gap-4 flex-wrap justify-between lg:justify-end">
                            <div className="min-w-[140px]">
                              <div className="flex items-center justify-between text-[10px] font-bold mb-1">
                                <span className="text-slate-400">Cotation :</span>
                                <span className={cotesCount === 0 && isLate ? 'text-rose-500 font-black' : 'text-slate-500'}>
                                  {cotesCount} / {totalStudents} ({pctCotes}%)
                                </span>
                              </div>
                              <ScoreBar pct={pctCotes} color={pctCotes === 100 ? '#10b981' : isLate ? '#ef4444' : '#6366f1'} />
                            </div>

                            {/* Boutons d'action direction */}
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <button onClick={() => openEdit(ev)}
                                className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black shadow-xs flex items-center gap-1 cursor-pointer"
                                title="Saisir ou réviser les notes de cette épreuve">
                                <Edit3 className="w-3.5 h-3.5" /> Saisir cotes
                              </button>

                              <button onClick={() => { setRescheduleEval(ev); setRescheduleDate(ev.dateEvaluation || todayStr); setRescheduleReason(''); }}
                                className="px-2.5 py-1.5 rounded-xl border text-xs font-bold hover:bg-slate-500/10 transition-all flex items-center gap-1 cursor-pointer"
                                style={{ borderColor: 'var(--border)', color: 'var(--text-primary)' }}
                                title="Replanifier la date de cette épreuve">
                                <CalendarDays className="w-3.5 h-3.5 text-amber-500" /> Replanifier
                              </button>

                              {ev.statut === 'CORRIGEE' && !ev.integreeRegistre && (
                                <button onClick={() => handleValidate(ev, true)}
                                  className="px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black flex items-center gap-1 cursor-pointer"
                                  title="Valider et intégrer officiellement au registre scolaire">
                                  <CheckCircle2 className="w-3.5 h-3.5" /> Valider
                                </button>
                              )}

                              <button onClick={() => setDeleteId(ev.id)}
                                className="p-2 rounded-xl text-rose-500 hover:bg-rose-500/10 transition-all cursor-pointer"
                                title="Supprimer l'évaluation">
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ═══ VOLET 2 : SUIVI PAR ENSEIGNANT ═══ */}
          {supervisionView === 'teachers' && (
            <div className="space-y-4 animate-fade-in">
              <div className="p-4 rounded-2xl border shadow-xs" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}>
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <h3 className="text-xs font-black uppercase tracking-wider" style={{ color: 'var(--text-primary)' }}>
                      Contrôle & Activité Pédagogique par Enseignant ({supervisionData.teacherStats.length})
                    </h3>
                    <p className="text-[10px] text-slate-400">
                      Vérifiez qui a programmé des épreuves, le respect des délais de saisie et relancez les professeurs en retard.
                    </p>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="modern-table w-full">
                    <thead>
                      <tr className="table-sticky-header">
                        <th className="text-left font-black">Enseignant</th>
                        <th className="text-left font-black">Classes & Cours</th>
                        <th className="text-center font-black">Interrogations</th>
                        <th className="text-center font-black">Complétude Notes</th>
                        <th className="text-center font-black">Statut Ponctualité</th>
                        <th className="text-center font-black">Dernière Éval.</th>
                        <th className="text-right font-black">Actions Direction</th>
                      </tr>
                    </thead>
                    <tbody>
                      {supervisionData.teacherStats.map((t, idx) => {
                        const aColor = AVATAR_COLORS[idx % AVATAR_COLORS.length];
                        return (
                          <tr key={t.teacher.id} className="hover:bg-slate-500/5 transition-colors">
                            <td>
                              <div className="flex items-center gap-2.5">
                                <div className="w-8 h-8 rounded-lg flex items-center justify-center text-white text-[10px] font-black shrink-0 shadow-xs"
                                  style={{ background: aColor }}>
                                  {(t.teacher.prenom[0] || '').toUpperCase()}{(t.teacher.nom[0] || '').toUpperCase()}
                                </div>
                                <div>
                                  <p className="font-bold text-xs" style={{ color: 'var(--text-primary)' }}>
                                    {t.teacher.prenom} {t.teacher.nom}
                                  </p>
                                  <p className="text-[10px] text-slate-400 font-mono">{t.teacher.matricule || t.teacher.email || 'Personnel'}</p>
                                </div>
                              </div>
                            </td>
                            <td>
                              <div className="max-w-xs">
                                <div className="flex items-center gap-1 flex-wrap">
                                  {t.classesCovered.slice(0, 2).map(c => (
                                    <span key={c} className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-slate-500/10 text-slate-500">
                                      {c}
                                    </span>
                                  ))}
                                  {t.classesCovered.length > 2 && (
                                    <span className="text-[9px] text-slate-400">+{t.classesCovered.length - 2}</span>
                                  )}
                                  {t.classesCovered.length === 0 && <span className="text-[10px] text-slate-400">—</span>}
                                </div>
                              </div>
                            </td>
                            <td className="text-center">
                              <span className="font-black text-xs text-indigo-500">{t.interrogationsCount}</span>
                              <span className="text-[10px] text-slate-400 font-medium"> / {t.totalEvals}</span>
                            </td>
                            <td className="text-center">
                              <div className="w-24 mx-auto">
                                <div className="flex items-center justify-between text-[10px] font-bold mb-0.5">
                                  <span className="text-slate-400">{t.completionRate}%</span>
                                  <span className="text-slate-500">{t.completedCount}/{t.totalEvals}</span>
                                </div>
                                <ScoreBar pct={t.completionRate} color={t.completionRate === 100 ? '#10b981' : t.lateCount > 0 ? '#ef4444' : '#6366f1'} />
                              </div>
                            </td>
                            <td className="text-center">
                              {t.status === 'RETARD' ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-black bg-rose-500/15 text-rose-600 border border-rose-500/30">
                                  <AlertTriangle className="w-2.5 h-2.5" /> {t.lateCount} retard(s)
                                </span>
                              ) : t.status === 'AUCUNE' ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-black bg-amber-500/15 text-amber-600 border border-amber-500/30">
                                  <Clock className="w-2.5 h-2.5" /> 0 planifiée
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-black bg-emerald-500/15 text-emerald-600 border border-emerald-500/30">
                                  <CheckCircle2 className="w-2.5 h-2.5" /> À jour
                                </span>
                              )}
                            </td>
                            <td className="text-center text-[10px] font-mono text-slate-400">
                              {t.lastDate ? new Date(`${t.lastDate}T00:00:00`).toLocaleDateString('fr-CD') : '—'}
                            </td>
                            <td className="text-right">
                              <div className="flex items-center justify-end gap-1.5">
                                <button onClick={() => { setProfFilter(t.teacher.id); setActiveTab('evaluations'); }}
                                  className="px-2 py-1 rounded-lg border text-[10px] font-bold hover:bg-slate-500/10 cursor-pointer"
                                  style={{ borderColor: 'var(--border)', color: 'var(--text-primary)' }}
                                  title="Voir toutes les épreuves de cet enseignant">
                                  Épreuves
                                </button>
                                <button onClick={() => openCreate({ teacherId: t.teacher.id, type: 'INTERROGATION' })}
                                  className="px-2 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[10px] font-bold cursor-pointer"
                                  title="Programmer une interrogation au nom de cet enseignant">
                                  + Planifier
                                </button>
                                <button onClick={() => handleRemindTeacher(t.teacher, t.lateCount)}
                                  className="p-1 rounded-lg text-amber-500 hover:bg-amber-500/10 cursor-pointer"
                                  title="Envoyer un rappel de saisie officiel">
                                  <Bell className="w-3.5 h-3.5" />
                                </button>
                              </div>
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

          {/* ═══ VOLET 3 : QUOTAS EPST PAR CLASSE ═══ */}
          {supervisionView === 'quotas' && (
            <div className="space-y-4 animate-fade-in">
              <div className="p-4 rounded-2xl border shadow-xs" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
                  <div>
                    <h3 className="text-xs font-black uppercase tracking-wider" style={{ color: 'var(--text-primary)' }}>
                      Contrôle de Conformité aux Quotas EPST (RDC)
                    </h3>
                    <p className="text-[10px] text-slate-400">
                      Chaque cours doit comporter un minimum de 2 interrogations par période pour valider la moyenne semestrielle.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="w-44">
                      <CustomSelect options={classOpts} value={quotaClassId} onChange={setQuotaClassId} placeholder="Choisir une classe" />
                    </div>
                    <div className="w-36">
                      <CustomSelect options={periodOpts} value={quotaPeriod} onChange={setQuotaPeriod} placeholder="Période" />
                    </div>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="modern-table w-full">
                    <thead>
                      <tr className="table-sticky-header">
                        <th className="text-left font-black">Cours / Discipline</th>
                        <th className="text-left font-black">Professeur Titulaire</th>
                        <th className="text-center font-black">Interrogations ({quotaPeriod})</th>
                        <th className="text-center font-black">Quota Requis</th>
                        <th className="text-center font-black">État Conformité</th>
                        <th className="text-right font-black">Action Rapide</th>
                      </tr>
                    </thead>
                    <tbody>
                      {classSubjectsWithQuotas.map(cq => (
                        <tr key={cq.subject.id} className="hover:bg-slate-500/5 transition-colors">
                          <td>
                            <div className="flex items-center gap-2">
                              <BookOpen className="w-3.5 h-3.5 text-indigo-500" />
                              <span className="font-bold text-xs" style={{ color: 'var(--text-primary)' }}>{cq.subject.nom}</span>
                            </div>
                          </td>
                          <td>
                            <span className="text-xs text-slate-500 dark:text-slate-400">
                              {cq.prof ? `${cq.prof.prenom} ${cq.prof.nom}` : 'Non assigné'}
                            </span>
                          </td>
                          <td className="text-center">
                            <span className="font-black text-sm" style={{ color: cq.isCompliant ? '#10b981' : cq.isWarning ? '#f59e0b' : '#ef4444' }}>
                              {cq.interrogationsCount}
                            </span>
                          </td>
                          <td className="text-center text-xs font-mono text-slate-400">
                            min. {cq.requiredMin} épreuves
                          </td>
                          <td className="text-center">
                            {cq.isCompliant ? (
                              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-emerald-500/15 text-emerald-600 border border-emerald-500/30">
                                Quota conforme
                              </span>
                            ) : cq.isWarning ? (
                              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-amber-500/15 text-amber-600 border border-amber-500/30">
                                1 épreuve manquante
                              </span>
                            ) : (
                              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-rose-500/15 text-rose-600 border border-rose-500/30">
                                Aucune interrogation
                              </span>
                            )}
                          </td>
                          <td className="text-right">
                            <button onClick={() => openCreate({
                              classId: selectedQuotaClass?.id,
                              subjectId: cq.subject.id,
                              teacherId: cq.prof?.id,
                              period: quotaPeriod,
                              type: 'INTERROGATION'
                            })}
                              className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[10px] font-black cursor-pointer inline-flex items-center gap-1">
                              <Plus className="w-3 h-3" /> Programmer
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ═══ ONGLET ÉVALUATIONS (LISTE GÉNÉRALE & FILTRES INTELLIGENTS) ═══ */}
      {activeTab === 'evaluations' && (
        <div className="space-y-4 animate-fade-in">
          {/* Chips filtres rapides */}
          <div className="flex items-center gap-1.5 flex-wrap">
            {[
              { id: '', label: `Toutes (${epreuves.length})` },
              { id: 'INTERROGATION', label: `Interrogations (${supervisionData.interrogations.length})` },
              { id: 'EXAMEN', label: 'Examens & Compositions' },
              { id: 'DEVOIR', label: 'Devoirs & TP' },
              { id: 'LATE', label: `En retard de saisie (${supervisionData.lateEvals.length})`, alert: supervisionData.lateEvals.length > 0 },
              { id: 'UNVALIDATED', label: `En attente de visa (${epreuves.filter(e => !e.integreeRegistre).length})` },
            ].map(c => (
              <button key={c.id} onClick={() => setQuickEvalType(c.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer border ${quickEvalType === c.id
                  ? (c.alert ? 'bg-rose-600 text-white border-rose-600 shadow-xs' : 'bg-indigo-600 text-white border-indigo-600 shadow-xs')
                  : (c.alert ? 'bg-rose-500/10 text-rose-600 border-rose-500/30' : 'border-slate-200 dark:border-slate-800 text-slate-500 hover:bg-slate-500/10')}`}>
                {c.label}
              </button>
            ))}
          </div>

          {/* Grille filtres contextuels */}
          <div className="p-4 rounded-2xl border shadow-xs" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}>
            <div className="flex items-center gap-2 mb-3">
              <Filter className="w-4 h-4 text-indigo-500" />
              <div>
                <h3 className="text-xs font-black uppercase tracking-wider" style={{ color: 'var(--text-primary)' }}>Filtres contextuels intelligents</h3>
                <p className="text-[10px] text-slate-400">Chaque sélection adapte automatiquement les listes suivantes.</p>
              </div>
            </div>
            <div className={`grid grid-cols-1 sm:grid-cols-2 gap-3 ${isAdminView ? 'xl:grid-cols-4' : 'xl:grid-cols-2'}`}>
              <div><label className="block text-[10px] font-bold text-slate-400 mb-1">1. Classe</label><CustomSelect options={classOpts} value={classFilter} onChange={setClassFilter} /></div>
              {isAdminView && <div><label className="block text-[10px] font-bold text-slate-400 mb-1">2. Option</label><CustomSelect options={optionOpts} value={optionFilter} onChange={setOptionFilter} /></div>}
              {isAdminView && <div><label className="block text-[10px] font-bold text-slate-400 mb-1">3. Enseignant</label><CustomSelect options={profOpts} value={profFilter} onChange={setProfFilter} searchable /></div>}
              {isAdminView && <div><label className="block text-[10px] font-bold text-slate-400 mb-1">4. Salle</label><CustomSelect options={roomOpts} value={roomFilter} onChange={setRoomFilter} /></div>}
              <div><label className="block text-[10px] font-bold text-slate-400 mb-1">{isAdminView ? '5' : '2'}. Cours</label><CustomSelect options={subjectOpts} value={subjectFilter} onChange={setSubjectFilter} searchable /></div>
              <div><label className="block text-[10px] font-bold text-slate-400 mb-1">{isAdminView ? '6' : '3'}. Période</label><CustomSelect options={periodOpts} value={periodFilter} onChange={setPeriodFilter} /></div>
              <div><label className="block text-[10px] font-bold text-slate-400 mb-1">{isAdminView ? '7' : '4'}. Date</label><CustomSelect options={dateOpts} value={dateFilter} onChange={setDateFilter} /></div>
              <div><label className="block text-[10px] font-bold text-slate-400 mb-1">Type</label><CustomSelect options={typeOpts} value={typeFilter} onChange={setTypeFilter} /></div>
              <div><label className="block text-[10px] font-bold text-slate-400 mb-1">Statut</label><CustomSelect options={statutOpts} value={statutFilter} onChange={setStatutFilter} /></div>
              {isAdminView && <div><label className="block text-[10px] font-bold text-slate-400 mb-1">Registre de cotation</label><CustomSelect options={registerOpts} value={registerFilter} onChange={setRegisterFilter} /></div>}
              <div className={isAdminView ? 'xl:col-span-2' : ''}>
                <label className="block text-[10px] font-bold text-slate-400 mb-1">Recherche libre</label>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
                  <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Titre, classe, cours ou enseignant..."
                    className="w-full h-10 pl-9 pr-3.5 rounded-xl border text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                    style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)', color: 'var(--text-primary)' }} />
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2 mt-2.5 pt-2.5 border-t" style={{ borderColor: 'var(--border)' }}>
              <span className="text-[11px] font-semibold text-slate-400">
                {filteredEpreuves.length} évaluation{filteredEpreuves.length !== 1 ? 's' : ''} trouvée{filteredEpreuves.length !== 1 ? 's' : ''}
              </span>
              {hasFilters && (
                <button onClick={clearFilters} className="text-[11px] font-bold text-indigo-500 hover:text-indigo-600 flex items-center gap-1 cursor-pointer">
                  <X className="w-3 h-3" /> Effacer les filtres
                </button>
              )}
            </div>
          </div>

          {/* Liste des évaluations */}
          {loading ? <LoadingBlock /> : filteredEpreuves.length === 0 ? (
            <EmptyStateBlock icon={FileText} title="Aucune évaluation trouvée"
              desc="Créez la première évaluation ou modifiez vos filtres de recherche."
              action={
                <button onClick={() => openCreate({ type: 'INTERROGATION' })} className="px-5 py-2.5 rounded-xl bg-indigo-600 text-white text-xs font-black shadow-md inline-flex items-center gap-2 cursor-pointer hover:bg-indigo-700">
                  <Plus className="w-4 h-4" /> Nouvelle évaluation
                </button>
              }
            />
          ) : (
            <div className="space-y-3">
              {paginated.map(ev => {
                const info = typeInfo(ev.type);
                const perfColor = ev.moyennePct >= 70 ? '#10b981' : ev.moyennePct >= 50 ? '#f59e0b' : '#ef4444';
                return (
                  <div key={ev.id} className="p-4 rounded-2xl border hover:border-indigo-500/30 hover:shadow-md transition-all duration-200"
                    style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}>
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <div className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0 text-xs font-black border"
                          style={{ background: `${info.color}12`, color: info.color, borderColor: `${info.color}30` }}>
                          {info.abbr}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap mb-1">
                            <h3 className="text-sm font-black" style={{ color: 'var(--text-primary)' }}>{ev.titre}</h3>
                            <TypeBadge type={ev.type} size="sm" />
                            <StatutPill statut={ev.statut} />
                          </div>
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-400 font-medium">
                            <span className="flex items-center gap-1"><BookOpen className="w-3 h-3 text-indigo-400" />{ev.nomClasse}</span>
                            <span className="flex items-center gap-1"><Target className="w-3 h-3 text-violet-400" />{ev.nomMatiere}</span>
                            <span className="flex items-center gap-1"><Calendar className="w-3 h-3 text-sky-400" />{ev.periode}</span>
                            {ev.nomProfesseur && <span className="flex items-center gap-1"><User className="w-3 h-3 text-emerald-400" />{ev.nomProfesseur}</span>}
                            {ev.dateEvaluation && <span className="flex items-center gap-1" title="Date de passation"><Clock className="w-3 h-3 text-amber-400" />{ev.dateEvaluation}</span>}
                            {ev.dateEmission && ev.dateEmission !== ev.dateEvaluation && (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] bg-slate-500/10 text-slate-500 font-semibold" title="Date d'émission / définition du sujet">
                                Émission : {ev.dateEmission}
                              </span>
                            )}
                            {ev.dateRemise && (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] bg-blue-500/10 text-blue-600 dark:text-blue-400 font-bold" title="Date limite de remise des devoirs/copies">
                                Remise : {ev.dateRemise}
                              </span>
                            )}
                            {ev.dateDerogation && (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] bg-amber-500/10 text-amber-600 dark:text-amber-400 font-bold" title="Date de dérogation programmée / session de rattrapage">
                                Rattrapage : {ev.dateDerogation}
                              </span>
                            )}
                            <span className={`flex items-center gap-1 font-bold ${ev.integreeRegistre ? 'text-emerald-500' : 'text-amber-500'}`}>
                              <FileText className="w-3 h-3" />{ev.integreeRegistre ? 'Au registre' : 'Hors registre'}
                            </span>
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-4 flex-wrap">
                        <div className="text-right">
                          <p className="text-[10px] font-black uppercase text-slate-400">Participants</p>
                          <p className="text-sm font-black flex items-center gap-1 justify-end" style={{ color: 'var(--text-primary)' }}>
                            <Users className="w-3.5 h-3.5 text-indigo-400" />{ev.nbParticipants}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="text-[10px] font-black uppercase text-slate-400">Moyenne</p>
                          <p className="text-sm font-black" style={{ color: perfColor }}>
                            {ev.moyenne.toFixed(1)}<span className="text-[10px] text-slate-400 font-medium">/{ev.baremeMax}</span>
                          </p>
                        </div>
                        <div className="text-right hidden sm:block">
                          <p className="text-[10px] font-black uppercase text-slate-400">Réussite</p>
                          <p className="text-sm font-black" style={{ color: ev.tauxReussite >= 50 ? '#10b981' : '#ef4444' }}>{ev.tauxReussite}%</p>
                        </div>
                        <div className="flex items-center gap-1.5">
                          {isAdminView && ev.statut === 'CORRIGEE' && !ev.integreeRegistre && (
                            <>
                              <button onClick={() => handleValidate(ev, true)} className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-black flex items-center gap-1" title="Valider et intégrer au registre">
                                <CheckCircle2 className="w-3.5 h-3.5" /> Valider
                              </button>
                              <button onClick={() => handleValidate(ev, false)} className="p-2 rounded-xl text-rose-500 hover:bg-rose-500/10" title="Rejeter l’évaluation">
                                <X className="w-4 h-4" />
                              </button>
                            </>
                          )}
                          <button onClick={() => openEdit(ev)} className="p-2 rounded-xl text-indigo-500 hover:bg-indigo-500/10 active:scale-[0.95] transition-all cursor-pointer" title={isAdminView ? 'Consulter ou modifier' : 'Modifier'}>
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button onClick={() => setDeleteId(ev.id)} className="p-2 rounded-xl text-rose-500 hover:bg-rose-500/10 active:scale-[0.95] transition-all cursor-pointer" title="Supprimer">
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                    <div className="mt-3 pt-3 border-t" style={{ borderColor: 'var(--border)' }}>
                      <div className="flex items-center gap-3">
                        <ScoreBar pct={ev.moyennePct} color={perfColor} />
                        <span className="text-[11px] font-black shrink-0" style={{ color: perfColor }}>{ev.moyennePct}%</span>
                        <span className="text-[10px] text-slate-400 shrink-0">{ev.nbReussi} réussi / {ev.nbEchoue} insuffisant</span>
                      </div>
                    </div>
                  </div>
                );
              })}
              {!loading && filteredEpreuves.length > 0 && (
                <Pagination currentPage={pagination.page} totalPages={pagination.totalPages} total={pagination.total}
                  pageSize={pagination.pageSize} start={pagination.start} end={pagination.end}
                  onPageChange={pagination.setPage} onPageSizeChange={pagination.setPageSize} />
              )}
            </div>
          )}
        </div>
      )}

      {/* ═══ ONGLET VUE D'ENSEMBLE ═══ */}
      {activeTab === 'overview' && (
        <div className="space-y-5 animate-fade-in">
          {loading ? <LoadingBlock /> : epreuves.length === 0 ? (
            <EmptyStateBlock icon={ClipboardList} title="Aucune évaluation encore créée"
              desc="Commencez par créer la première évaluation de votre établissement."
              action={
                <button onClick={() => openCreate({ type: 'INTERROGATION' })} className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black shadow-md inline-flex items-center gap-2 cursor-pointer">
                  <Plus className="w-4 h-4" /> Créer la première évaluation
                </button>
              }
            />
          ) : (
            <>
              {/* Par type */}
              <div className="p-5 rounded-2xl border shadow-xs" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}>
                <h3 className="text-sm font-black mb-4 flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
                  <Layers className="w-4 h-4 text-indigo-500" /> Répartition par Type d'Évaluation
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {globalStats.byType.map(t => (
                    <div key={t.value} className="p-3.5 rounded-xl border" style={{ background: 'var(--bg-sunken)', borderColor: `${t.color}20` }}>
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-xs font-black font-mono text-slate-400">[{t.abbr}]</span>
                        <span className="text-xl font-black" style={{ color: t.color }}>{t.count}</span>
                      </div>
                      <p className="text-xs font-bold truncate" style={{ color: 'var(--text-primary)' }}>{t.label}</p>
                      <ScoreBar pct={(t.count / Math.max(1, globalStats.totalEvals)) * 100} color={t.color} />
                    </div>
                  ))}
                </div>
              </div>

              {/* Par période */}
              <div className="p-5 rounded-2xl border shadow-xs" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}>
                <h3 className="text-sm font-black mb-4 flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
                  <Calendar className="w-4 h-4 text-indigo-500" /> Progression par Période Scolaire
                </h3>
                {globalStats.byPeriode.length === 0 ? (
                  <p className="text-xs text-slate-400 text-center py-4">Aucune donnée</p>
                ) : (
                  <div className="space-y-3">
                    {globalStats.byPeriode.map(p => (
                      <div key={p.value} className="flex items-center gap-3">
                        <span className="text-[11px] font-bold text-slate-500 w-44 shrink-0 truncate">{p.label}</span>
                        <div className="flex-1"><ScoreBar pct={p.avgPct} color={p.avgPct >= 50 ? '#10b981' : '#ef4444'} /></div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-[11px] font-black" style={{ color: p.avgPct >= 50 ? '#10b981' : '#ef4444' }}>{p.avgPct}%</span>
                          <span className="text-[10px] text-slate-400">({p.count} éval.)</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Récentes */}
              <div className="p-5 rounded-2xl border shadow-xs" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}>
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-sm font-black flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
                    <Clock className="w-4 h-4 text-indigo-500" /> Évaluations Récentes
                  </h3>
                  <button onClick={() => setActiveTab('evaluations')} className="text-xs font-bold text-indigo-500 hover:text-indigo-600 flex items-center gap-1 cursor-pointer">
                    Voir tout <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="space-y-2.5">
                  {epreuves.slice(0, 5).map(ev => {
                    const info = typeInfo(ev.type);
                    return (
                      <div key={ev.id} className="flex items-center justify-between p-3 rounded-xl hover:shadow-xs transition-all" style={{ background: 'var(--bg-sunken)' }}>
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 text-xs font-black border"
                            style={{ background: `${info.color}15`, color: info.color, borderColor: `${info.color}30` }}>
                            {info.abbr}
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-bold truncate" style={{ color: 'var(--text-primary)' }}>{ev.titre}</p>
                            <p className="text-[10.5px] text-slate-400">{ev.nomClasse} · {ev.nomMatiere} · {ev.periode}</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-3 shrink-0">
                          <span className="text-sm font-black" style={{ color: ev.moyennePct >= 50 ? '#10b981' : '#ef4444' }}>{ev.moyennePct}%</span>
                          <StatutPill statut={ev.statut} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* ═══ ONGLET PAR CLASSE ═══ */}
      {activeTab === 'byclass' && (
        <div className="space-y-4 animate-fade-in">
          <div className="p-4 rounded-2xl border shadow-xs" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}>
            <div className="flex items-center gap-3">
              <div className="flex-1 max-w-xs">
                <CustomSelect
                  options={[{ value: '', label: 'Sélectionner une classe...' }, ...formatClassSelectOptions(classes)]}
                  value={byClassId} onChange={setByClassId} placeholder="Choisir une classe" />
              </div>
              {byClassId && (
                <div className="flex items-center gap-3 text-xs text-slate-400">
                  <span className="font-bold"><span className="text-indigo-500">{byClassEpreuves.length}</span> évaluations</span>
                  <span className="font-bold"><span className="text-emerald-500">{byClassStudents.length}</span> élèves</span>
                </div>
              )}
            </div>
          </div>

          {!byClassId ? (
            <EmptyStateBlock icon={GraduationCap} title="Sélectionnez une classe" desc="Visualisez toutes les évaluations et performances des élèves." />
          ) : byClassEpreuves.length === 0 ? (
            <EmptyStateBlock icon={ClipboardList} title="Aucune évaluation pour cette classe"
              action={
                <button onClick={() => openCreate({ classId: byClassId, type: 'INTERROGATION' })}
                  className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer hover:bg-indigo-700">
                  <Plus className="w-3.5 h-3.5" /> Créer une évaluation
                </button>
              }
            />
          ) : (
            <div className="modern-table-container rounded-2xl border shadow-xs overflow-hidden" style={{ borderColor: 'var(--border)' }}>
              <div className="overflow-x-auto">
                <table className="modern-table w-full">
                  <thead>
                    <tr className="table-sticky-header">
                      <th className="text-left font-black sticky left-0 z-10" style={{ minWidth: '180px' }}>Élève & Matricule</th>
                      {byClassEpreuves.map(ev => (
                        <th key={ev.id} className="text-center font-black" style={{ minWidth: '90px' }}>
                          <div className="flex flex-col items-center gap-1">
                            <TypeBadge type={ev.type} size="sm" />
                            <span className="text-[10px] text-slate-400 max-w-[80px] truncate">{ev.nomMatiere}</span>
                            <span className="text-[10px] font-mono text-slate-400">/{ev.baremeMax}</span>
                          </div>
                        </th>
                      ))}
                      <th className="text-center font-black" style={{ minWidth: '80px' }}>Moyenne</th>
                    </tr>
                  </thead>
                  <tbody>
                    {byClassStudents.map((st, idx) => {
                      const scores = byClassEpreuves.map(ev => {
                        const cote = ev.cotes.find(c => c.eleveId === st.id);
                        return cote ? { score: cote.score, max: ev.baremeMax } : null;
                      });
                      const valid  = scores.filter((s): s is { score: number; max: number } => s !== null);
                      const avgRaw = valid.length > 0 ? valid.reduce((a, s) => a + (s.score / s.max), 0) / valid.length * 100 : 0;
                      const avgColor = avgRaw >= 70 ? '#10b981' : avgRaw >= 50 ? '#f59e0b' : '#ef4444';
                      const aColor   = AVATAR_COLORS[idx % AVATAR_COLORS.length];
                      return (
                        <tr key={st.id} className="group">
                          <td className="sticky left-0 z-10" style={{ background: 'var(--bg-surface)' }}>
                            <div className="flex items-center gap-2">
                              <div className="w-8 h-8 rounded-lg flex items-center justify-center text-white text-[10px] font-black shrink-0 shadow-xs"
                                style={{ background: aColor }}>
                                {(st.prenom[0] || '').toUpperCase()}{(st.nom[0] || '').toUpperCase()}
                              </div>
                              <div>
                                <p className="font-bold text-xs truncate max-w-[144px] group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors" style={{ color: 'var(--text-primary)' }}>{st.nom} {st.prenom}</p>
                                <p className="text-[10px] text-slate-400 font-mono">{st.registrationNumber}</p>
                              </div>
                            </div>
                          </td>
                          {scores.map((s, i) => {
                            if (!s) return <td key={i} className="text-center text-slate-300 dark:text-slate-600 font-mono">—</td>;
                            const pct  = s.max > 0 ? (s.score / s.max) * 100 : 0;
                            const perf = perfBadge(s.score, s.max);
                            return (
                              <td key={i} className="text-center">
                                <div className="flex flex-col items-center gap-1">
                                  <span className="font-black text-xs" style={{ color: pct >= 50 ? '#10b981' : '#ef4444' }}>{s.score}</span>
                                  <span className={`px-1.5 py-0.5 rounded-md text-[9px] font-black border ${perf.cls}`}>{perf.label}</span>
                                </div>
                              </td>
                            );
                          })}
                          <td className="text-center">
                            <div className="flex flex-col items-center gap-1">
                              <span className="text-xs font-black" style={{ color: avgColor }}>{Math.round(avgRaw)}%</span>
                              <ScoreBar pct={avgRaw} color={avgColor} />
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ═══ ONGLET ANALYSES ═══ */}
      {activeTab === 'analytics' && (
        <div className="space-y-5 animate-fade-in">
          {epreuves.length === 0 ? (
            <EmptyStateBlock icon={BarChart3} title="Pas encore de données analytiques"
              desc="Créez des évaluations et saisissez des cotes pour voir les analyses." />
          ) : (
            <>
              {/* Performances par classe */}
              <div className="p-5 rounded-2xl border shadow-xs" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}>
                <h3 className="text-sm font-black mb-4 flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
                  <GraduationCap className="w-4 h-4 text-indigo-500" /> Performances par Classe
                </h3>
                <div className="space-y-3">
                  {classes.map(cls => {
                    const ce  = epreuves.filter(e => e.classeId === cls.id);
                    const avg = ce.length > 0 ? Math.round(ce.reduce((a, e) => a + e.moyennePct, 0) / ce.length) : 0;
                    if (ce.length === 0) return null;
                    return (
                      <div key={cls.id} className="flex items-center gap-3">
                        <div className="flex items-center gap-2 w-48 shrink-0">
                          <div className="w-6 h-6 rounded-lg flex items-center justify-center text-white text-[9px] font-black shrink-0"
                            style={{ background: avg >= 70 ? '#10b981' : avg >= 50 ? '#f59e0b' : '#ef4444' }}>
                            {avg >= 70 ? 'Exc' : avg >= 50 ? 'B' : 'Ins'}
                          </div>
                          <span className="text-xs font-bold truncate" style={{ color: 'var(--text-primary)' }}>{cls.nom}</span>
                        </div>
                        <div className="flex-1"><ScoreBar pct={avg} color={avg >= 70 ? '#10b981' : avg >= 50 ? '#f59e0b' : '#ef4444'} /></div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-sm font-black" style={{ color: avg >= 70 ? '#10b981' : avg >= 50 ? '#f59e0b' : '#ef4444' }}>{avg}%</span>
                          <span className="text-[10px] text-slate-400">({ce.length} éval.)</span>
                        </div>
                      </div>
                    );
                  }).filter(Boolean)}
                </div>
              </div>

              {/* Top / Flop Matières */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                {[
                  { title: 'Meilleures Matières',  top: true  },
                  { title: 'Matières à Renforcer', top: false },
                ].map(({ title, top }) => {
                  const bySubject = subjects
                    .map(s => {
                      const evals = epreuves.filter(e => e.matiereId === s.id);
                      const avg   = evals.length > 0 ? Math.round(evals.reduce((a, e) => a + e.moyennePct, 0) / evals.length) : 0;
                      return { subj: s, avg, count: evals.length };
                    })
                    .filter(x => x.count > 0)
                    .sort((a, b) => top ? b.avg - a.avg : a.avg - b.avg)
                    .slice(0, 5);
                  return (
                    <div key={title} className="p-5 rounded-2xl border shadow-xs" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}>
                      <h3 className="text-sm font-black mb-4" style={{ color: 'var(--text-primary)' }}>{title}</h3>
                      <div className="space-y-2.5">
                        {bySubject.length === 0 ? <p className="text-xs text-slate-400 text-center py-3">Aucune donnée</p> :
                          bySubject.map(({ subj, avg }, rank) => (
                            <div key={subj.id} className="flex items-center gap-3">
                              <span className="text-[11px] font-black text-slate-400 w-5 shrink-0">#{rank + 1}</span>
                              <span className="text-[11px] font-bold flex-1 truncate" style={{ color: 'var(--text-primary)' }}>{subj.nom}</span>
                              <ScoreBar pct={avg} color={top ? '#10b981' : '#ef4444'} />
                              <span className="text-[11px] font-black shrink-0" style={{ color: top ? '#10b981' : '#ef4444' }}>{avg}%</span>
                            </div>
                          ))
                        }
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Distribution */}
              <div className="p-5 rounded-2xl border shadow-xs" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}>
                <h3 className="text-sm font-black mb-4 flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
                  <BarChart3 className="w-4 h-4 text-indigo-500" /> Distribution des Performances
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                  {[
                    { label: 'Excellent (≥80%)',  min: 80, max: 100, color: '#10b981', bg: 'bg-emerald-500/10' },
                    { label: 'Bien (60-79%)',      min: 60, max: 79,  color: '#6366f1', bg: 'bg-indigo-500/10'  },
                    { label: 'Passable (50-59%)',  min: 50, max: 59,  color: '#f59e0b', bg: 'bg-amber-500/10'   },
                    { label: 'Insuffisant (<50%)', min: 0,  max: 49,  color: '#ef4444', bg: 'bg-rose-500/10'    },
                  ].map(range => {
                    const count = epreuves.filter(e => e.moyennePct >= range.min && e.moyennePct <= range.max).length;
                    const pct   = epreuves.length > 0 ? Math.round((count / epreuves.length) * 100) : 0;
                    return (
                      <div key={range.label} className={`p-4 rounded-xl ${range.bg} border`} style={{ borderColor: `${range.color}20` }}>
                        <p className="text-2xl font-black" style={{ color: range.color }}>{count}</p>
                        <p className="text-[11px] font-bold mt-1 mb-2" style={{ color: 'var(--text-primary)' }}>{range.label}</p>
                        <ScoreBar pct={pct} color={range.color} />
                        <p className="text-[10px] text-slate-400 mt-1">{pct}% des évaluations</p>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* ═══ MODAL CRÉATION / ÉDITION ═══ */}
      <EvalModal
        isOpen={showModal}
        onClose={() => { setShowModal(false); setEditingEval(null); setModalPresets({}); }}
        onSave={handleSave}
        initialEval={editingEval}
        classes={classes} subjects={subjects} teachers={teachers} students={students}
        saving={saving}
        currentUser={currentUser}
        currentStaff={currentStaff}
        presets={modalPresets}
      />

      {/* ═══ MODAL REPLANIFICATION RAPIDE (DIRECTION) ═══ */}
      {rescheduleEval && createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-[2px] animate-fade-in"
          onClick={() => !rescheduling && setRescheduleEval(null)}>
          <div className="w-full max-w-lg rounded-2xl border p-6 space-y-5 animate-scale-in"
            style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)', boxShadow: 'var(--shadow-2xl)' }}
            onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between pb-3 border-b" style={{ borderColor: 'var(--border)' }}>
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-indigo-500/15 text-indigo-500">
                  <CalendarDays className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-black" style={{ color: 'var(--text-primary)' }}>
                    Replanifier l'Interrogation / Épreuve
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Ajustement de la date officielle par la direction
                  </p>
                </div>
              </div>
              <button onClick={() => !rescheduling && setRescheduleEval(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-500/10 transition-all cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3.5 rounded-xl border space-y-1.5 text-xs" style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)' }}>
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-500 dark:text-slate-400">Épreuve :</span>
                <span className="font-black" style={{ color: 'var(--text-primary)' }}>{rescheduleEval.titre}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-500 dark:text-slate-400">Classe & Cours :</span>
                <span className="font-semibold">{rescheduleEval.nomClasse} · {rescheduleEval.nomMatiere}</span>
              </div>
              {rescheduleEval.nomProfesseur && (
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-500 dark:text-slate-400">Professeur :</span>
                  <span className="font-semibold text-indigo-500">{rescheduleEval.nomProfesseur}</span>
                </div>
              )}
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-500 dark:text-slate-400">Date actuelle :</span>
                <span className="font-mono font-bold text-amber-500">{rescheduleEval.dateEvaluation || 'Non définie'}</span>
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold mb-1.5" style={{ color: 'var(--text-primary)' }}>
                  Nouvelle date d'évaluation <span className="text-rose-500">*</span>
                </label>
                <CustomDatePicker
                  value={rescheduleDate}
                  onChange={setRescheduleDate}
                  placeholder="Choisir une date..."
                  className="w-full"
                />
              </div>

              <div>
                <label className="block text-xs font-bold mb-1.5" style={{ color: 'var(--text-primary)' }}>
                  Motif du report / Remarque administrative (optionnel)
                </label>
                <input
                  type="text"
                  value={rescheduleReason}
                  onChange={e => setRescheduleReason(e.target.value)}
                  placeholder="Ex : Réaménagement d'horaire, intempéries, mission pédagogique..."
                  className="w-full h-10 px-3.5 rounded-xl border text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t" style={{ borderColor: 'var(--border)' }}>
              <button
                onClick={() => setRescheduleEval(null)}
                disabled={rescheduling}
                className="px-4 py-2.5 rounded-xl border text-xs font-bold hover:bg-slate-500/10 transition-all cursor-pointer disabled:opacity-50"
                style={{ borderColor: 'var(--border)', color: 'var(--text-primary)' }}>
                Annuler
              </button>
              <button
                onClick={handleQuickReschedule}
                disabled={rescheduling || !rescheduleDate}
                className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black shadow-md flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-50">
                <Calendar className="w-3.5 h-3.5" />
                {rescheduling ? 'Enregistrement...' : 'Confirmer la date'}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* ═══ CONFIRMATION SUPPRESSION ═══ */}
      {deleteId && createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-[2px] animate-fade-in"
          onClick={() => setDeleteId(null)}>
          <div className="w-full max-w-lg rounded-2xl border p-6 space-y-5 animate-scale-in"
            style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-strong)', boxShadow: 'var(--shadow-2xl)' }}
            onClick={e => e.stopPropagation()}>
            <div className="flex items-center gap-3">
              <div className="p-3 rounded-xl bg-rose-500/15 text-rose-500"><AlertCircle className="w-5 h-5" /></div>
              <div>
                <h3 className="text-base font-bold" style={{ color: 'var(--text-primary)' }}>Supprimer l'évaluation ?</h3>
                <p className="text-xs text-slate-400 mt-0.5">Toutes les cotes associées seront supprimées définitivement.</p>
              </div>
            </div>
            <div className="flex justify-end gap-3 pt-2 border-t" style={{ borderColor: 'var(--border)' }}>
              <button onClick={() => setDeleteId(null)}
                className="px-4 py-2 rounded-xl border text-xs font-bold hover:bg-slate-500/10 transition-all cursor-pointer"
                style={{ borderColor: 'var(--border)', color: 'var(--text-primary)' }}>
                Annuler
              </button>
              <button onClick={() => handleDelete(deleteId!)}
                className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-xs flex items-center gap-1.5 transition-all cursor-pointer">
                <Trash2 className="w-3.5 h-3.5" /> Supprimer définitivement
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* ═══ NOTIFICATION TOAST FEEDBACK ═══ */}
      {toastMsg && createPortal(
        <div className="fixed bottom-6 right-6 z-[99999] flex items-center gap-3 px-4 py-3 rounded-xl border shadow-xl animate-fade-in"
          style={{
            background: 'var(--bg-surface)',
            borderColor: toastMsg.type === 'warning' ? '#f59e0b' : toastMsg.type === 'info' ? '#3b82f6' : '#10b981',
            color: 'var(--text-primary)',
          }}>
          {toastMsg.type === 'warning' ? <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0" />
            : toastMsg.type === 'info' ? <Info className="w-5 h-5 text-sky-500 shrink-0" />
            : <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />}
          <span className="text-xs font-bold">{toastMsg.message}</span>
          <button onClick={() => setToastMsg(null)} className="p-1 rounded-lg hover:bg-slate-500/10 text-slate-400 cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>,
        document.body
      )}
    </div>
  );
};
