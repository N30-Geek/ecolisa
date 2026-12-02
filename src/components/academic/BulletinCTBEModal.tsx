import React, { useEffect, useMemo, useState, useCallback } from 'react';
import {
  X,
  Printer,
  Download,
  FileText,
  CheckCircle2,
  Loader2,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Minimize2,
  Award,
  Calendar,
  User,
  GraduationCap,
} from 'lucide-react';
import { DocumentViewerModal } from '../common/DocumentViewerModal';
import { Eleve, Discipline, ClasseScolaire, Cote, AnneeScolaireConfig, GroupeActiviteMaternelle } from '../../types';
import { LocalDatabaseService } from '../../services/localDatabase';
import { normalizeNiveau, GROUPE_MATERNELLE_LABELS, OFFICIAL_EPST_COURSES, BAREME_QUALITATIF_MATERNELLE } from '../../data/referentielEpstData';
import { filterSubjectsByContext } from '../../utils/academicContext';
import { computeStudentAnnualResult, getDecisionLabel, DEFAULT_DELIBERATION_RULES, type DeliberationRules, type TypeDecisionDeliberation } from '../../utils/deliberation';
import { useSchoolConfig } from '../../hooks/useSchoolConfig';

// ─── Images officielles EPST / RDC ─────────────────────────────────
import { FLAG_RDC_BASE64 } from '../../assets/flagRDCData';
import { LOGO_EPST_RDC_BASE64 } from '../../assets/logoEPSTData';
import { ARMOIRIE_CENTRAL_WATERMARK_BASE64 } from '../../assets/centralWatermarkData';
import { GUILLOCHIS_WATERMARK_BASE64, GUILLOCHIS_WATERMARK_PNG_BASE64 } from '../../assets/guillochisWatermarkData';
import { AGENCYB_FONT_BASE64 } from '../../assets/agencyFontData';

// ─── Types ─────────────────────────────────────────────────────────────────

export interface BulletinCTBEModalProps {
  isOpen: boolean;
  onClose: () => void;
  student: Eleve;
  anneeScolaire?: string;
  periode?: string;
  studentsList?: Eleve[];
  onSelectStudent?: (student: Eleve) => void;
}

// ─── Spécification officielle du Bulletin Primaire EPST (IGE/P.S/004) ──────
export interface PrimaryBranchSpec {
  key: string;
  nom: string;
  domain: string;
  category?: string;
  isSousTotal?: boolean;
  subjectCode: string;
  subjectId: string;
  maxPer: number;
  maxEx: number;
  maxTrim: number;
  maxAnnuel: number;
  searchKeys: string[];
}

export const PRIMARY_BULLETIN_STRUCTURE: PrimaryBranchSpec[] = [
  // ── I. DOMAINE DES LANGUES ──
  // Langues Congolaises
  {
    key: 'lang_cg_oral',
    nom: 'Expression Orale',
    domain: 'DOMAINE DES LANGUES',
    category: 'LANGUES CONGOLAISES',
    subjectCode: 'PR-LANG-01',
    subjectId: 'epst-pr-lang-01',
    maxPer: 20,
    maxEx: 40,
    maxTrim: 80,
    maxAnnuel: 240,
    searchKeys: ['pr-lang-01', 'expression orale (langues congolaises)', 'expression orale congolaise', 'langues congolaises oral'],
  },
  {
    key: 'lang_cg_ecrit',
    nom: 'Expression Ecrite',
    domain: 'DOMAINE DES LANGUES',
    category: 'LANGUES CONGOLAISES',
    subjectCode: 'PR-LANG-02',
    subjectId: 'epst-pr-lang-02',
    maxPer: 20,
    maxEx: 40,
    maxTrim: 80,
    maxAnnuel: 240,
    searchKeys: ['pr-lang-02', 'expression écrite (langues congolaises)', 'expression ecrite (langues congolaises)', 'langues congolaises ecrit'],
  },
  // Français
  {
    key: 'fr_vocab',
    nom: 'Vocabulaire',
    domain: 'DOMAINE DES LANGUES',
    category: 'FRANÇAIS',
    subjectCode: 'PR-FR-01',
    subjectId: 'epst-pr-fr-01',
    maxPer: 10,
    maxEx: 20,
    maxTrim: 40,
    maxAnnuel: 120,
    searchKeys: ['pr-fr-01', 'vocabulaire (français)', 'vocabulaire (francais)', 'vocabulaire'],
  },
  {
    key: 'fr_oral',
    nom: 'Expression Orale',
    domain: 'DOMAINE DES LANGUES',
    category: 'FRANÇAIS',
    subjectCode: 'PR-FR-02',
    subjectId: 'epst-pr-fr-02',
    maxPer: 20,
    maxEx: 40,
    maxTrim: 80,
    maxAnnuel: 240,
    searchKeys: ['pr-fr-02', 'expression orale (français)', 'expression orale (francais)', 'français expression orale'],
  },
  // Lect. - Ecriture
  {
    key: 'lect_ecrit_cg',
    nom: 'LECT. – ECRITURE EN LANGUES CONGOLAISES',
    domain: 'DOMAINE DES LANGUES',
    subjectCode: 'PR-LECT-01',
    subjectId: 'epst-pr-lect-01',
    maxPer: 30,
    maxEx: 60,
    maxTrim: 120,
    maxAnnuel: 360,
    searchKeys: ['pr-lect-01', 'lect. – écriture en langues congolaises', 'lect. - ecriture en langues congolaises', 'lect. – ecriture', 'lecture écriture'],
  },

  // ── II. DOMAINE DES MATHEMATIQUES, SCIENCES ET TECHNOLOGIE ──
  // Mathématiques
  {
    key: 'math_mesures',
    nom: 'Mesures des grandeurs',
    domain: 'DOMAINE DES MATHEMATIQUES, SCIENCES ET TECHNOLOGIE',
    category: 'MATHEMATIQUES',
    subjectCode: 'PR-MATH-01',
    subjectId: 'epst-pr-math-01',
    maxPer: 10,
    maxEx: 20,
    maxTrim: 40,
    maxAnnuel: 120,
    searchKeys: ['pr-math-01', 'mesures des grandeurs', 'mesure des grandeurs', 'mesures'],
  },
  {
    key: 'math_formes',
    nom: 'Formes géométriques',
    domain: 'DOMAINE DES MATHEMATIQUES, SCIENCES ET TECHNOLOGIE',
    category: 'MATHEMATIQUES',
    subjectCode: 'PR-MATH-02',
    subjectId: 'epst-pr-math-02',
    maxPer: 10,
    maxEx: 20,
    maxTrim: 40,
    maxAnnuel: 120,
    searchKeys: ['pr-math-02', 'formes géométriques', 'formes geometriques'],
  },
  {
    key: 'math_numeration',
    nom: 'Numération',
    domain: 'DOMAINE DES MATHEMATIQUES, SCIENCES ET TECHNOLOGIE',
    category: 'MATHEMATIQUES',
    subjectCode: 'PR-MATH-03',
    subjectId: 'epst-pr-math-03',
    maxPer: 20,
    maxEx: 40,
    maxTrim: 80,
    maxAnnuel: 240,
    searchKeys: ['pr-math-03', 'numération', 'numeration'],
  },
  {
    key: 'math_operations',
    nom: 'Opérations',
    domain: 'DOMAINE DES MATHEMATIQUES, SCIENCES ET TECHNOLOGIE',
    category: 'MATHEMATIQUES',
    subjectCode: 'PR-MATH-04',
    subjectId: 'epst-pr-math-04',
    maxPer: 20,
    maxEx: 40,
    maxTrim: 80,
    maxAnnuel: 240,
    searchKeys: ['pr-math-04', 'opérations', 'operations'],
  },
  {
    key: 'math_problemes',
    nom: 'Problèmes',
    domain: 'DOMAINE DES MATHEMATIQUES, SCIENCES ET TECHNOLOGIE',
    category: 'MATHEMATIQUES',
    subjectCode: 'PR-MATH-05',
    subjectId: 'epst-pr-math-05',
    maxPer: 20,
    maxEx: 40,
    maxTrim: 80,
    maxAnnuel: 240,
    searchKeys: ['pr-math-05', 'problèmes', 'problemes'],
  },
  // Sciences
  {
    key: 'sc_eveil',
    nom: "Sciences d'éveil",
    domain: 'DOMAINE DES MATHEMATIQUES, SCIENCES ET TECHNOLOGIE',
    category: 'SCIENCES',
    subjectCode: 'PR-SC-01',
    subjectId: 'epst-pr-sc-01',
    maxPer: 20,
    maxEx: 40,
    maxTrim: 80,
    maxAnnuel: 240,
    searchKeys: ['pr-sc-01', "sciences d'éveil", "sciences d'eveil", 'sciences éveil', 'éveil scientifique'],
  },
  // Technologie
  {
    key: 'sc_techno',
    nom: 'Technologie',
    domain: 'DOMAINE DES MATHEMATIQUES, SCIENCES ET TECHNOLOGIE',
    category: 'TECHNOLOGIE',
    subjectCode: 'PR-TECH-01',
    subjectId: 'epst-pr-tech-01',
    maxPer: 10,
    maxEx: 20,
    maxTrim: 40,
    maxAnnuel: 120,
    searchKeys: ['pr-tech-01', 'technologie', 'techno'],
  },

  // ── III. DOMAINE DE L'UNIVERS SOCIAL ET ENVIRONNEMENT ──
  {
    key: 'soc_civique',
    nom: 'Ed. Civ. & Morale',
    domain: "DOMAINE DE L'UNIVERS SOCIAL ET ENVIRONNEMENT",
    subjectCode: 'PR-SOC-01',
    subjectId: 'epst-pr-soc-01',
    maxPer: 10,
    maxEx: 20,
    maxTrim: 40,
    maxAnnuel: 120,
    searchKeys: ['pr-soc-01', 'ed. civ. & morale', 'education civique & morale', 'civique & morale'],
  },
  {
    key: 'soc_sante_env',
    nom: 'Ed. Santé & Env.',
    domain: "DOMAINE DE L'UNIVERS SOCIAL ET ENVIRONNEMENT",
    subjectCode: 'PR-SOC-02',
    subjectId: 'epst-pr-soc-02',
    maxPer: 10,
    maxEx: 20,
    maxTrim: 40,
    maxAnnuel: 120,
    searchKeys: ['pr-soc-02', 'ed. santé & env.', 'education sante & environnement', 'santé & environnement'],
  },

  // ── IV. DOMAINE DES ARTS ──
  {
    key: 'art_plastiques',
    nom: 'Arts plastiques',
    domain: 'DOMAINE DES ARTS',
    category: 'EDUCATION ARTISTIQUE',
    subjectCode: 'PR-ART-01',
    subjectId: 'epst-pr-art-01',
    maxPer: 10,
    maxEx: 20,
    maxTrim: 40,
    maxAnnuel: 120,
    searchKeys: ['pr-art-01', 'arts plastiques', 'art plastique'],
  },
  {
    key: 'art_dramatiques',
    nom: 'Arts dramatiques',
    domain: 'DOMAINE DES ARTS',
    category: 'EDUCATION ARTISTIQUE',
    subjectCode: 'PR-ART-02',
    subjectId: 'epst-pr-art-02',
    maxPer: 10,
    maxEx: 20,
    maxTrim: 40,
    maxAnnuel: 120,
    searchKeys: ['pr-art-02', 'arts dramatiques', 'art dramatique'],
  },

  // ── V. DOMAINE DU DEVELOPPEMENT PERSONNEL ──
  {
    key: 'dev_eps',
    nom: 'Ed. phys. & sportive',
    domain: 'DOMAINE DU DEVELOPPEMENT PERSONNEL',
    subjectCode: 'PR-DEV-01',
    subjectId: 'epst-pr-dev-01',
    maxPer: 10,
    maxEx: 20,
    maxTrim: 40,
    maxAnnuel: 120,
    searchKeys: ['pr-dev-01', 'ed. phys. & sportive', 'education physique et sportive'],
  },
  {
    key: 'dev_trav_prod',
    nom: 'Init. Trav. Prod.',
    domain: 'DOMAINE DU DEVELOPPEMENT PERSONNEL',
    subjectCode: 'PR-DEV-02',
    subjectId: 'epst-pr-dev-02',
    maxPer: 10,
    maxEx: 20,
    maxTrim: 40,
    maxAnnuel: 120,
    searchKeys: ['pr-dev-02', 'init. trav. prod.', 'initiation aux travaux productifs', 'travaux productifs'],
  },
  {
    key: 'dev_religion',
    nom: 'Religion (1)',
    domain: 'DOMAINE DU DEVELOPPEMENT PERSONNEL',
    subjectCode: 'PR-DEV-03',
    subjectId: 'epst-pr-dev-03',
    maxPer: 10,
    maxEx: 20,
    maxTrim: 40,
    maxAnnuel: 120,
    searchKeys: ['pr-dev-03', 'religion', 'religion (1)', 'morale religieuse'],
  },
];

interface BulletinRow {
  subject: Discipline;
  scores: Record<string, number | undefined>;
  earned: number;
  possible: number;
  percent: number | null;
  maxP1: number;
  maxP2: number;
  maxEX1: number;
  s1: number;
  s1Max: number;
  maxP3: number;
  maxP4: number;
  maxEX2: number;
  s2: number;
  s2Max: number;
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

const getMention = (pct: number) => {
  if (pct >= 90) return { code: 'PGD', label: 'Plus Grande Distinction', color: 'text-emerald-700 dark:text-emerald-400', hex: '#047857' };
  if (pct >= 80) return { code: 'GD', label: 'Grande Distinction', color: 'text-indigo-700 dark:text-indigo-400', hex: '#4338ca' };
  if (pct >= 70) return { code: 'D', label: 'Distinction', color: 'text-sky-700 dark:text-sky-400', hex: '#0369a1' };
  if (pct >= 60) return { code: 'S', label: 'Satisfaction', color: 'text-teal-700 dark:text-teal-400', hex: '#0f766e' };
  if (pct >= 50) return { code: 'P', label: 'Passable', color: 'text-amber-700 dark:text-amber-400', hex: '#b45309' };
  return { code: 'A', label: 'Ajourné / Insuffisant', color: 'text-rose-700 dark:text-rose-400', hex: '#be123c' };
};

/**
 * Conversion qualitative officielle Maternelle (bas du bulletin IGE/PS.001) :
 * 100-80 → E / JAUNE · 79-60 → TB / BLEU · 59-50 → B / VERT · 49-40 → AB / NOIR · 39-0 → M / ROUGE
 */
const getAppreciationMaternelle = (earned: number, possible: number) => {
  if (!possible || possible <= 0) return { qualite: '', couleur: '', bg: 'transparent' };
  const pct = (earned / possible) * 100;
  const tranche = BAREME_QUALITATIF_MATERNELLE.find((t) => pct >= t.min);
  if (!tranche) return { qualite: '', couleur: '', bg: 'transparent' };
  return { qualite: tranche.qualite, couleur: tranche.couleur, bg: tranche.hex };
};

const getPeriodsForCycle = (cycleCode?: string) => {
  if ((cycleCode || '').toUpperCase() === 'MATERNELLE') {
    return ['T1', 'T2', 'T3'];
  }
  return ['P1', 'P2', 'EX1', 'P3', 'P4', 'EX2'];
};

const getMaxForPeriod = (period: string, subject: Discipline) => {
  if (period.startsWith('EX')) return subject.maxExamen || ((subject as any).maxima || subject.maxScore || 20) * 2;
  return subject.maxScore || (subject as any).maxima || 20;
};

// ─── Cellule de tableau stable pour impression et PDF ───────────────────────
const BulletinCell: React.FC<{ style?: React.CSSProperties } & React.TdHTMLAttributes<HTMLTableCellElement>> = ({
  style,
  children,
  ...rest
}) => {
  const cellStyle: React.CSSProperties = { ...style, padding: '4px 6px' };
  if (style?.paddingLeft) cellStyle.paddingLeft = style.paddingLeft;
  if (style?.paddingRight) cellStyle.paddingRight = style.paddingRight;
  if (style?.paddingTop) cellStyle.paddingTop = style.paddingTop;
  if (style?.paddingBottom) cellStyle.paddingBottom = style.paddingBottom;
  return <td {...rest} style={cellStyle}>{children}</td>;
};

export const BulletinCTBEModal: React.FC<BulletinCTBEModalProps> = ({
  isOpen,
  onClose,
  student,
  anneeScolaire,
  periode,
  studentsList = [],
  onSelectStudent,
}) => {
  const { config } = useSchoolConfig();
  const [cotes, setCotes] = useState<Cote[]>([]);
  const [subjects, setSubjects] = useState<Discipline[]>([]);
  const [classes, setClasses] = useState<ClasseScolaire[]>([]);
  const [schoolYears, setSchoolYears] = useState<AnneeScolaireConfig[]>([]);
  const [savedRules, setSavedRules] = useState<DeliberationRules>(DEFAULT_DELIBERATION_RULES);
  const [savedOverrides, setSavedOverrides] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [zoom, setZoom] = useState(1);
  const [showRibbon, setShowRibbon] = useState(!!periode);
  const [ribbonPeriod, setRibbonPeriod] = useState(periode || 'BROUILLON');
  const [templateMode, setTemplateMode] = useState<'AUTO' | 'PRIMAIRE' | 'MATERNELLE' | 'SECONDAIRE'>('AUTO');

  // Détection du thème sombre actif
  const isDarkMode = typeof document !== 'undefined' && document.documentElement.classList.contains('dark');

  // Navigation élève précédent / suivant
  const currentStudentIndex = useMemo(() => {
    if (!studentsList.length || !student?.id) return -1;
    return studentsList.findIndex(s => s.id === student.id);
  }, [studentsList, student?.id]);

  const handlePrevStudent = useCallback(() => {
    if (currentStudentIndex > 0 && onSelectStudent) {
      onSelectStudent(studentsList[currentStudentIndex - 1]);
    }
  }, [currentStudentIndex, studentsList, onSelectStudent]);

  const handleNextStudent = useCallback(() => {
    if (currentStudentIndex >= 0 && currentStudentIndex < studentsList.length - 1 && onSelectStudent) {
      onSelectStudent(studentsList[currentStudentIndex + 1]);
    }
  }, [currentStudentIndex, studentsList, onSelectStudent]);

  // Raccourcis clavier : Échap pour fermer, Flèches gauche/droite pour naviguer
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowLeft' && e.altKey) {
        handlePrevStudent();
      } else if (e.key === 'ArrowRight' && e.altKey) {
        handleNextStudent();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose, handlePrevStudent, handleNextStudent]);

  useEffect(() => {
    if (periode) {
      setShowRibbon(true);
      setRibbonPeriod(periode);
    }
  }, [periode]);

  useEffect(() => {
    if (!isOpen || !student.id) return;
    (async () => {
      setLoading(true);
      try {
        const [c, s, cl, y, delibs] = await Promise.all([
          LocalDatabaseService.getCotes({ eleveId: student.id }),
          LocalDatabaseService.getSubjects(),
          LocalDatabaseService.getClasses(),
          LocalDatabaseService.getSchoolYears(),
          student.classId ? LocalDatabaseService.getDeliberations({ classId: student.classId }) : Promise.resolve([]),
        ]);
        setCotes(c || []);
        setSubjects(s || []);
        setClasses(cl || []);
        setSchoolYears(y || []);
        const latestSession = (delibs || [])[0];
        if (latestSession?.rules) {
          const r: any = latestSession.rules;
          setSavedRules({
            passThreshold: r.passThreshold ?? r.seuilAdmission ?? DEFAULT_DELIBERATION_RULES.passThreshold,
            repechageThreshold: r.repechageThreshold ?? r.seuilRepechage ?? DEFAULT_DELIBERATION_RULES.repechageThreshold,
            redoublementThreshold: r.redoublementThreshold ?? r.seuilRepechage ?? DEFAULT_DELIBERATION_RULES.redoublementThreshold,
            maxMinorFailsForRepechage: r.maxMinorFailsForRepechage ?? r.maxEchecsLegers ?? DEFAULT_DELIBERATION_RULES.maxMinorFailsForRepechage,
            majorSubjectThreshold: r.majorSubjectThreshold ?? r.seuilEchecGrave ?? DEFAULT_DELIBERATION_RULES.majorSubjectThreshold,
          });
        } else {
          setSavedRules(DEFAULT_DELIBERATION_RULES);
        }
        setSavedOverrides((latestSession?.overrides as Record<string, string>) || {});
      } catch (err) {
        console.error('[BulletinCTBEModal] Erreur chargement :', err);
      } finally {
        setLoading(false);
      }
    })();
  }, [isOpen, student.id, student.classId]);

  if (!isOpen) return null;

  const currentClass = classes.find((c) => c.id === student.classId) || null;
  const cycle = (currentClass?.cycleId || 'PRIMAIRE').toUpperCase();
  const classNameLower = (currentClass?.nom || '').toLowerCase();
  const optionCode = currentClass?.optionCode;

  const isMaternelle = cycle === 'MATERNELLE' || cycle === 'PRESCHOOL' || classNameLower.includes('maternelle');
  const isPrimaire = !isMaternelle && (
    cycle === 'PRIMAIRE' ||
    classNameLower.includes('primaire') ||
    classNameLower.includes('1ère année') ||
    classNameLower.includes('2ème année') ||
    classNameLower.includes('3ème année') ||
    classNameLower.includes('4ème année') ||
    classNameLower.includes('5ème année') ||
    classNameLower.includes('6ème année')
  );

  const effectiveTemplate = templateMode === 'AUTO'
    ? (isMaternelle ? 'MATERNELLE' : isPrimaire ? 'PRIMAIRE' : 'SECONDAIRE')
    : templateMode;

  const activeYear =
    schoolYears.find((y) => y.id === student.schoolYearId) ||
    schoolYears.find((y) => y.statut === 'EN_COURS') ||
    schoolYears[0];
  const yearLabel = anneeScolaire || activeYear?.nom || '2025-2026';

  const cotesMap: Record<string, Record<string, number>> = {};
  const cotesDetailMap: Record<string, Record<string, { score: number; maxScore: number }>> = {};
  (cotes || []).forEach((c) => {
    const matiereId = c.matiereId || 'unknown';
    if (!cotesMap[matiereId]) cotesMap[matiereId] = {};
    if (!cotesDetailMap[matiereId]) cotesDetailMap[matiereId] = {};
    const scoreVal = Number(c.score);
    const maxVal = Number(c.maxScore || (c as any).max_score || 0);
    const pKey = (c.periode || '').toUpperCase();
    cotesMap[matiereId][pKey] = scoreVal;
    cotesDetailMap[matiereId][pKey] = { score: scoreVal, maxScore: maxVal };
  });

  const relevantSubjects = (() => {
    if (!currentClass) return subjects.filter((s) => (s.cycleCode || '').toUpperCase() === cycle).sort((a, b) => (a.ordre || 0) - (b.ordre || 0));
    return filterSubjectsByContext(subjects, currentClass, optionCode).sort((a, b) => (a.ordre || 0) - (b.ordre || 0));
  })();

  const periods = getPeriodsForCycle(cycle);
  const hasTwoSemesters = !isMaternelle;

  // ─── Calculs spécifiques au Bulletin Primaire EPST (IGE/P.S/004) ───────────
  const primaryData = useMemo(() => {
    if (effectiveTemplate !== 'PRIMAIRE') return null;

    // Aliases de recherche de périodes
    const ALIAS_P1 = ['P1', '1ERE P', '1ERE_P', 'P.1', '1ERE PERIOD', '1ERE PERIODE', 'T1_P1'];
    const ALIAS_P2 = ['P2', '2EME P', '2EME_P', 'P.2', '2EME PERIOD', '2EME PERIODE', 'T1_P2'];
    const ALIAS_EX1 = ['EX1', 'EXAM1', 'EXAMEN1', 'EX_1', 'EXAMEN 1', 'T1_EX', 'EX_T1'];
    const ALIAS_P3 = ['P3', '3EME P', '3EME_P', 'P.3', '3EME PERIOD', '3EME PERIODE', 'T2_P1'];
    const ALIAS_P4 = ['P4', '4EME P', '4EME_P', 'P.4', '4EME PERIOD', '4EME PERIODE', 'T2_P2'];
    const ALIAS_EX2 = ['EX2', 'EXAM2', 'EXAMEN2', 'EX_2', 'EXAMEN 2', 'T2_EX', 'EX_T2'];
    const ALIAS_P5 = ['P5', '5EME P', '5EME_P', 'P.5', '5EME PERIOD', '5EME PERIODE', 'T3_P1'];
    const ALIAS_P6 = ['P6', '6EME P', '6EME_P', 'P.6', '6EME PERIOD', '6EME PERIODE', 'T3_P2'];
    const ALIAS_EX3 = ['EX3', 'EXAM3', 'EXAMEN3', 'EX_3', 'EXAMEN 3', 'T3_EX', 'EX_T3'];

    const normalizeAndClamp = (rawScore: number | undefined, maxFromCote: number | undefined, maxAllowed: number): number | undefined => {
      if (rawScore === undefined || rawScore === null || isNaN(rawScore)) return undefined;
      let s = Number(rawScore);
      const m = Number(maxFromCote || 0);
      if (m > 0 && m !== maxAllowed) {
        s = (s / m) * maxAllowed;
      }
      return Math.max(0, Math.min(maxAllowed, Math.round(s * 10) / 10));
    };

    const findScore = (spec: PrimaryBranchSpec, aliases: string[], maxAllowed: number): number | undefined => {
      // 1. Chercher d'abord le sujet exact par son ID ou code officiel
      const matched =
        relevantSubjects.find((s) => s.id === spec.subjectId || (s.code && s.code.toUpperCase() === spec.subjectCode.toUpperCase())) ||
        subjects.find((s) => s.id === spec.subjectId || (s.code && s.code.toUpperCase() === spec.subjectCode.toUpperCase())) ||
        relevantSubjects.find((s) => {
          const nom = (s.nom || '').toLowerCase();
          const code = (s.code || '').toLowerCase();
          return spec.searchKeys.some((k) => nom === k || code === k || nom.includes(k) || code.includes(k));
        }) ||
        subjects.find((s) => {
          const nom = (s.nom || '').toLowerCase();
          const code = (s.code || '').toLowerCase();
          return spec.searchKeys.some((k) => nom === k || code === k || nom.includes(k) || code.includes(k));
        });

      if (matched) {
        const detail = cotesDetailMap[matched.id];
        if (detail) {
          for (const a of aliases) {
            const entry = detail[a];
            if (entry !== undefined && entry.score !== undefined) {
              return normalizeAndClamp(entry.score, entry.maxScore, maxAllowed);
            }
          }
        }
        const subjectScores = cotesMap[matched.id];
        if (subjectScores) {
          for (const a of aliases) {
            if (subjectScores[a] !== undefined) {
              return normalizeAndClamp(subjectScores[a], matched.maxScore, maxAllowed);
            }
          }
        }
      }

      // 2. Recherche par cote directe si non indexée
      for (const cote of cotes) {
        const p = (cote.periode || '').toUpperCase();
        if (aliases.includes(p)) {
          if (cote.matiereId === spec.subjectId) {
            return normalizeAndClamp(cote.score, cote.maxScore || (cote as any).max_score, maxAllowed);
          }
          const subj = subjects.find((s) => s.id === cote.matiereId);
          if (subj) {
            const code = (subj.code || '').toUpperCase();
            if (code === spec.subjectCode.toUpperCase()) {
              return normalizeAndClamp(cote.score, cote.maxScore || (cote as any).max_score, maxAllowed);
            }
            const nom = (subj.nom || '').toLowerCase();
            if (spec.searchKeys.some((k) => nom === k || nom.includes(k))) {
              return normalizeAndClamp(cote.score, cote.maxScore || (cote as any).max_score, maxAllowed);
            }
          }
        }
      }

      return undefined;
    };

    // Calcul des lignes individuelles
    const branchRows = PRIMARY_BULLETIN_STRUCTURE.map((spec) => {
      const p1 = findScore(spec, ALIAS_P1, spec.maxPer);
      const p2 = findScore(spec, ALIAS_P2, spec.maxPer);
      const ex1 = findScore(spec, ALIAS_EX1, spec.maxEx);
      const hasT1 = p1 !== undefined || p2 !== undefined || ex1 !== undefined;
      const ptsTrim1 = hasT1 ? Math.min(spec.maxTrim, (p1 || 0) + (p2 || 0) + (ex1 || 0)) : undefined;

      const p3 = findScore(spec, ALIAS_P3, spec.maxPer);
      const p4 = findScore(spec, ALIAS_P4, spec.maxPer);
      const ex2 = findScore(spec, ALIAS_EX2, spec.maxEx);
      const hasT2 = p3 !== undefined || p4 !== undefined || ex2 !== undefined;
      const ptsTrim2 = hasT2 ? Math.min(spec.maxTrim, (p3 || 0) + (p4 || 0) + (ex2 || 0)) : undefined;

      const p5 = findScore(spec, ALIAS_P5, spec.maxPer);
      const p6 = findScore(spec, ALIAS_P6, spec.maxPer);
      const ex3 = findScore(spec, ALIAS_EX3, spec.maxEx);
      const hasT3 = p5 !== undefined || p6 !== undefined || ex3 !== undefined;
      const ptsTrim3 = hasT3 ? Math.min(spec.maxTrim, (p5 || 0) + (p6 || 0) + (ex3 || 0)) : undefined;

      const hasAnnual = ptsTrim1 !== undefined || ptsTrim2 !== undefined || ptsTrim3 !== undefined;
      const ptsTotal = hasAnnual ? Math.min(spec.maxAnnuel, (ptsTrim1 || 0) + (ptsTrim2 || 0) + (ptsTrim3 || 0)) : undefined;

      return {
        ...spec,
        p1,
        p2,
        ex1,
        ptsTrim1,
        p3,
        p4,
        ex2,
        ptsTrim2,
        p5,
        p6,
        ex3,
        ptsTrim3,
        ptsTotal,
      };
    });

    // Helper pour sommer un sous-groupe de clés
    const sumGroup = (keys: string[]) => {
      const items = branchRows.filter((r) => keys.includes(r.key));
      const p1 = items.some((i) => i.p1 !== undefined) ? items.reduce((s, i) => s + (i.p1 || 0), 0) : undefined;
      const p2 = items.some((i) => i.p2 !== undefined) ? items.reduce((s, i) => s + (i.p2 || 0), 0) : undefined;
      const ex1 = items.some((i) => i.ex1 !== undefined) ? items.reduce((s, i) => s + (i.ex1 || 0), 0) : undefined;
      const ptsTrim1 = items.some((i) => i.ptsTrim1 !== undefined) ? items.reduce((s, i) => s + (i.ptsTrim1 || 0), 0) : undefined;

      const p3 = items.some((i) => i.p3 !== undefined) ? items.reduce((s, i) => s + (i.p3 || 0), 0) : undefined;
      const p4 = items.some((i) => i.p4 !== undefined) ? items.reduce((s, i) => s + (i.p4 || 0), 0) : undefined;
      const ex2 = items.some((i) => i.ex2 !== undefined) ? items.reduce((s, i) => s + (i.ex2 || 0), 0) : undefined;
      const ptsTrim2 = items.some((i) => i.ptsTrim2 !== undefined) ? items.reduce((s, i) => s + (i.ptsTrim2 || 0), 0) : undefined;

      const p5 = items.some((i) => i.p5 !== undefined) ? items.reduce((s, i) => s + (i.p5 || 0), 0) : undefined;
      const p6 = items.some((i) => i.p6 !== undefined) ? items.reduce((s, i) => s + (i.p6 || 0), 0) : undefined;
      const ex3 = items.some((i) => i.ex3 !== undefined) ? items.reduce((s, i) => s + (i.ex3 || 0), 0) : undefined;
      const ptsTrim3 = items.some((i) => i.ptsTrim3 !== undefined) ? items.reduce((s, i) => s + (i.ptsTrim3 || 0), 0) : undefined;

      const ptsTotal = items.some((i) => i.ptsTotal !== undefined) ? items.reduce((s, i) => s + (i.ptsTotal || 0), 0) : undefined;

      const maxPer = items.reduce((s, i) => s + i.maxPer, 0);
      const maxEx = items.reduce((s, i) => s + i.maxEx, 0);
      const maxTrim = items.reduce((s, i) => s + i.maxTrim, 0);
      const maxAnnuel = items.reduce((s, i) => s + i.maxAnnuel, 0);

      return { p1, p2, ex1, ptsTrim1, p3, p4, ex2, ptsTrim2, p5, p6, ex3, ptsTrim3, ptsTotal, maxPer, maxEx, maxTrim, maxAnnuel };
    };

    // Sous-totaux officiels selon l'image
    const subLanguesCongolaises = sumGroup(['lang_cg_oral', 'lang_cg_ecrit']);
    const subFrancais = sumGroup(['fr_vocab', 'fr_oral']);
    const subMathScTechno = sumGroup([
      'math_mesures', 'math_formes', 'math_numeration', 'math_operations', 'math_problemes',
      'sc_eveil', 'sc_techno'
    ]);
    const subSocialEnv = sumGroup(['soc_civique', 'soc_sante_env']);
    const subArts = sumGroup(['art_plastiques', 'art_dramatiques']);
    const subDevPerso = sumGroup(['dev_eps', 'dev_trav_prod', 'dev_religion']);

    // Maxima généraux & Sommes globales
    const allKeys = branchRows.map((r) => r.key);
    const globalTotals = sumGroup(allKeys);

    // Calcul des pourcentages officiels pour chaque période / épreuve (strictement bornés à 100%)
    const pct = {
      p1: globalTotals.p1 !== undefined ? Math.min(100, Math.round(((globalTotals.p1 / 280) * 1000)) / 10) : null,
      p2: globalTotals.p2 !== undefined ? Math.min(100, Math.round(((globalTotals.p2 / 280) * 1000)) / 10) : null,
      ex1: globalTotals.ex1 !== undefined ? Math.min(100, Math.round(((globalTotals.ex1 / 560) * 1000)) / 10) : null,
      trim1: globalTotals.ptsTrim1 !== undefined ? Math.min(100, Math.round(((globalTotals.ptsTrim1 / 1120) * 1000)) / 10) : null,
      p3: globalTotals.p3 !== undefined ? Math.min(100, Math.round(((globalTotals.p3 / 280) * 1000)) / 10) : null,
      p4: globalTotals.p4 !== undefined ? Math.min(100, Math.round(((globalTotals.p4 / 280) * 1000)) / 10) : null,
      ex2: globalTotals.ex2 !== undefined ? Math.min(100, Math.round(((globalTotals.ex2 / 560) * 1000)) / 10) : null,
      trim2: globalTotals.ptsTrim2 !== undefined ? Math.min(100, Math.round(((globalTotals.ptsTrim2 / 1120) * 1000)) / 10) : null,
      p5: globalTotals.p5 !== undefined ? Math.min(100, Math.round(((globalTotals.p5 / 280) * 1000)) / 10) : null,
      p6: globalTotals.p6 !== undefined ? Math.min(100, Math.round(((globalTotals.p6 / 280) * 1000)) / 10) : null,
      ex3: globalTotals.ex3 !== undefined ? Math.min(100, Math.round(((globalTotals.ex3 / 560) * 1000)) / 10) : null,
      trim3: globalTotals.ptsTrim3 !== undefined ? Math.min(100, Math.round(((globalTotals.ptsTrim3 / 1120) * 1000)) / 10) : null,
      total: globalTotals.ptsTotal !== undefined ? Math.min(100, Math.round(((globalTotals.ptsTotal / 3360) * 1000)) / 10) : null,
    };

    return {
      branchRows,
      subLanguesCongolaises,
      subFrancais,
      subMathScTechno,
      subSocialEnv,
      subArts,
      subDevPerso,
      globalTotals,
      pct,
    };
  }, [effectiveTemplate, relevantSubjects, subjects, cotesMap, cotesDetailMap, cotes]);

  const rows: BulletinRow[] = relevantSubjects.map((subject) => {
    const scores: Record<string, number | undefined> = {};
    let earned = 0;
    let possible = 0;
    let s1 = 0;
    let s1Max = 0;
    let s2 = 0;
    let s2Max = 0;

    const maxP1 = getMaxForPeriod('P1', subject);
    const maxP2 = getMaxForPeriod('P2', subject);
    const maxEX1 = getMaxForPeriod('EX1', subject);
    const maxP3 = getMaxForPeriod('P3', subject);
    const maxP4 = getMaxForPeriod('P4', subject);
    const maxEX2 = getMaxForPeriod('EX2', subject);

    periods.forEach((p) => {
      const rawScore = cotesMap[subject.id]?.[p];
      const maxP = getMaxForPeriod(p, subject);
      if (rawScore !== undefined) {
        const clamped = Math.max(0, Math.min(maxP, rawScore));
        scores[p] = clamped;
        earned += clamped;
      }
      possible += maxP;

      if (hasTwoSemesters) {
        if (p === 'P1' || p === 'P2' || p === 'EX1') {
          if (rawScore !== undefined) s1 += Math.max(0, Math.min(maxP, rawScore));
          s1Max += maxP;
        } else if (p === 'P3' || p === 'P4' || p === 'EX2') {
          if (rawScore !== undefined) s2 += Math.max(0, Math.min(maxP, rawScore));
          s2Max += maxP;
        }
      }
    });

    const percent = possible > 0 ? Math.min(100, Math.round((earned / possible) * 1000) / 10) : null;
    return { subject, scores, earned, possible, percent, maxP1, maxP2, maxEX1, s1, s1Max, maxP3, maxP4, maxEX2, s2, s2Max };
  });

  const totalEarned = rows.reduce((sum, r) => sum + r.earned, 0);
  const totalPossible = rows.reduce((sum, r) => sum + r.possible, 0);
  const totalPercent = totalPossible > 0 ? Math.round((totalEarned / totalPossible) * 1000) / 10 : 0;
  const mention = getMention(totalPercent);

  const deliberationResult = (() => {
    if (!currentClass || !relevantSubjects.length) return null;
    const base = computeStudentAnnualResult(student, cotes, relevantSubjects, savedRules);
    const rawOverride = savedOverrides[student.id];
    if (!rawOverride) return base;
    const mapOverride: Record<string, TypeDecisionDeliberation> = {
      ADMIS: 'ADMIS',
      ADMIS_DISTINCTION: 'ADMIS_DISTINCTION',
      ADMIS_REPECHAGE: 'REPECHAGE',
      REPECHAGE: 'REPECHAGE',
      DOUBLE: 'REDOUBLEMENT',
      AJOURNE: 'REDOUBLEMENT',
      REDOUBLEMENT: 'REDOUBLEMENT',
      EXCLU: 'EXCLUSION',
      EXCLUSION: 'EXCLUSION',
    };
    const forcedDecision = mapOverride[rawOverride] || base.decision;
    return {
      ...base,
      decision: forcedDecision,
      reason: `Décision du jury : ${base.reason}`,
    };
  })();

  // ── Regroupement officiel EPST Primaire / Secondaire / CTEB / Humanités ──
  const categorizedGroups = (() => {
    if (isMaternelle || !rows.length) return [];

    const getGroupKey = (subject: Discipline): string => {
      const cat = (subject.categorie || '').toUpperCase();
      const nom = (subject.nom || '').toLowerCase();
      const code = (subject.code || '').toLowerCase();

      if (
        cat === 'LANGUES' ||
        /français|francais|anglais|english|lingala|swahili|kikongo|tshiluba|latin|grec|lettre|lecture|grammaire|orthographe|vocabulaire|expression|redaction|conjugaison/.test(nom) ||
        /fr|ang|ling|swa|kik|tsh|lat/.test(code)
      ) {
        return 'GROUPE_I';
      }

      if (
        cat === 'SCIENCES_EXACTES' ||
        cat === 'TECHNIQUE_PROF' ||
        /math|arithm|geomet|physique|chimie|biologie|svt|science|informatique|tic|techno|dessin tech|electricite|mecanique|anat|botan|zool/.test(nom) ||
        /math|phys|chim|bio|info|sc/.test(code)
      ) {
        return 'GROUPE_II';
      }

      if (
        cat === 'SCIENCES_HUMAINES' ||
        cat === 'CULTURE_GENERALE' ||
        /histoire|géo|geo|civique|morale|philosophie|philo|socio|psycho|econ|droit|ecm/.test(nom) ||
        /hist|geo|ecm|civ|phil/.test(code)
      ) {
        return 'GROUPE_III';
      }

      return 'GROUPE_IV';
    };

    const defs = [
      { key: 'GROUPE_I', title: 'I. LANGUES & LETTRES (FRANÇAIS, ANGLAIS & LANGUES NATIONALES)', rows: [] as BulletinRow[] },
      { key: 'GROUPE_II', title: 'II. SCIENCES & TECHNOLOGIES (MATHÉMATIQUES, SCIENCES & TIC)', rows: [] as BulletinRow[] },
      { key: 'GROUPE_III', title: 'III. SCIENCES HUMAINES & SOCIALES (HISTOIRE, GÉOGRAPHIE & ÉDUCATION CIVIQUE)', rows: [] as BulletinRow[] },
      { key: 'GROUPE_IV', title: 'IV. ACTIVITÉS PRATIQUES, ARTS & ÉDUCATION PHYSIQUE', rows: [] as BulletinRow[] },
    ];

    rows.forEach(r => {
      const k = getGroupKey(r.subject);
      const g = defs.find(d => d.key === k) || defs[3];
      g.rows.push(r);
    });

    return defs
      .filter(d => d.rows.length > 0)
      .map(d => {
        const totalEarned = d.rows.reduce((sum, r) => sum + r.earned, 0);
        const totalPossible = d.rows.reduce((sum, r) => sum + r.possible, 0);
        const s1Earned = d.rows.reduce((sum, r) => sum + r.s1, 0);
        const s1Possible = d.rows.reduce((sum, r) => sum + r.s1Max, 0);
        const s2Earned = d.rows.reduce((sum, r) => sum + r.s2, 0);
        const s2Possible = d.rows.reduce((sum, r) => sum + r.s2Max, 0);
        const percent = totalPossible > 0 ? Math.round((totalEarned / totalPossible) * 1000) / 10 : null;
        return {
          ...d,
          totalEarned,
          totalPossible,
          s1Earned,
          s1Possible,
          s2Earned,
          s2Possible,
          percent,
        };
      });
  })();

  // ─── Calculs spécifiques au Bulletin Maternelle EPST (IGE/PS.001) ───────────
  const maternelleData = useMemo(() => {
    if (effectiveTemplate !== 'MATERNELLE') return null;

    const ALIAS_T1 = ['T1', '1ER_TRIMESTRE', '1ER TRIMESTRE', '1ER_TRIM', '1ER TRIM', 'TRIM1', 'TRIMESTRE 1', 'TRIMESTRE1', 'P1', '1ERE P'];
    const ALIAS_T2 = ['T2', '2EME_TRIMESTRE', '2EME TRIMESTRE', '2EME_TRIM', '2EME TRIM', 'TRIM2', 'TRIMESTRE 2', 'TRIMESTRE2', 'P3', '3EME P'];
    const ALIAS_T3 = ['T3', '3EME_TRIMESTRE', '3EME TRIMESTRE', '3EME_TRIM', '3EME TRIM', 'TRIM3', 'TRIMESTRE 3', 'TRIMESTRE3', 'P5', '5EME P'];

    const getScore = (subjCode: string, subjId: string, aliases: string[]): number | undefined => {
      const idsToCheck = [subjId, subjCode, `epst-${subjCode.toLowerCase()}`];
      for (const id of idsToCheck) {
        const detail = cotesDetailMap[id];
        if (detail) {
          for (const a of aliases) {
            if (detail[a]?.score !== undefined) {
              return Math.max(0, Math.min(4, Math.round(Number(detail[a].score) * 10) / 10));
            }
          }
        }
        const sc = cotesMap[id];
        if (sc) {
          for (const a of aliases) {
            if (sc[a] !== undefined) {
              return Math.max(0, Math.min(4, Math.round(Number(sc[a]) * 10) / 10));
            }
          }
        }
      }
      for (const cote of cotes) {
        const p = (cote.periode || '').toUpperCase();
        if (aliases.includes(p)) {
          if (idsToCheck.includes(cote.matiereId || '')) {
            return Math.max(0, Math.min(4, Math.round(Number(cote.score) * 10) / 10));
          }
        }
      }
      return undefined;
    };

    const GROUPS = [
      {
        key: 'GROUPE_I',
        label: 'GROUPE I : EDUCATION SENSORIELLE',
        bullet: '•',
        maxTrim: 8,
        maxAnnuel: 24,
        activities: [
          { num: 1, code: 'MAT-ACT-01', id: 'epst-mat-act-01', nom: 'Activités sensorielles' },
          { num: 2, code: 'MAT-ACT-02', id: 'epst-mat-act-02', nom: 'Activités musicales' },
        ],
      },
      {
        key: 'GROUPE_II',
        label: 'GROUPE II : EDUCATION MOTRICE',
        bullet: '•',
        maxTrim: 12,
        maxAnnuel: 36,
        activities: [
          { num: 3, code: 'MAT-ACT-03', id: 'epst-mat-act-03', nom: 'Activités Psychomotrices' },
          { num: 4, code: 'MAT-ACT-04', id: 'epst-mat-act-04', nom: 'Activités physiques' },
          { num: 5, code: 'MAT-ACT-05', id: 'epst-mat-act-05', nom: "Activités d'arts plastiques" },
        ],
      },
      {
        key: 'GROUPE_III',
        label: 'GROUPE III : EDUCATION SOCIALE',
        bullet: '•',
        maxTrim: 12,
        maxAnnuel: 36,
        activities: [
          { num: 6, code: 'MAT-ACT-06', id: 'epst-mat-act-06', nom: 'Activités de comportement' },
          { num: 7, code: 'MAT-ACT-07', id: 'epst-mat-act-07', nom: 'Activités de vie pratique' },
          { num: 8, code: 'MAT-ACT-08', id: 'epst-mat-act-08', nom: 'Activités de promotion de la santé' },
        ],
      },
      {
        key: 'GROUPE_IV',
        label: 'GROUPE IV : EDUCATION INTELLECTUELLE',
        bullet: '•',
        maxTrim: 16,
        maxAnnuel: 48,
        activities: [
          { num: 9, code: 'MAT-ACT-09', id: 'epst-mat-act-09', nom: 'Activités exploratoires' },
          { num: 10, code: 'MAT-ACT-10', id: 'epst-mat-act-10', nom: 'Activités de langage' },
          { num: 11, code: 'MAT-ACT-11', id: 'epst-mat-act-11', nom: 'Activités mathématiques' },
          { num: 12, code: 'MAT-ACT-12', id: 'epst-mat-act-12', nom: 'Activités libres' },
        ],
      },
    ];

    let grandT1 = 0;
    let grandT2 = 0;
    let grandT3 = 0;
    let hasAnyT1 = false;
    let hasAnyT2 = false;
    let hasAnyT3 = false;

    const groupRows = GROUPS.map((g) => {
      let subT1 = 0;
      let subT2 = 0;
      let subT3 = 0;
      let hasSubT1 = false;
      let hasSubT2 = false;
      let hasSubT3 = false;

      const items = g.activities.map((a) => {
        const t1 = getScore(a.code, a.id, ALIAS_T1);
        const t2 = getScore(a.code, a.id, ALIAS_T2);
        const t3 = getScore(a.code, a.id, ALIAS_T3);
        const hasScores = t1 !== undefined || t2 !== undefined || t3 !== undefined;
        const total = hasScores ? (t1 || 0) + (t2 || 0) + (t3 || 0) : undefined;
        const enteredCount = [t1, t2, t3].filter((v) => v !== undefined).length;
        const appr = enteredCount > 0
          ? getAppreciationMaternelle(total || 0, 4 * enteredCount)
          : { qualite: '', couleur: '', bg: 'transparent' };

        if (t1 !== undefined) { subT1 += t1; hasSubT1 = true; grandT1 += t1; hasAnyT1 = true; }
        if (t2 !== undefined) { subT2 += t2; hasSubT2 = true; grandT2 += t2; hasAnyT2 = true; }
        if (t3 !== undefined) { subT3 += t3; hasSubT3 = true; grandT3 += t3; hasAnyT3 = true; }

        return { ...a, t1, t2, t3, total, appr };
      });

      const subHasScores = hasSubT1 || hasSubT2 || hasSubT3;
      const subTotal = subHasScores ? (hasSubT1 ? subT1 : 0) + (hasSubT2 ? subT2 : 0) + (hasSubT3 ? subT3 : 0) : undefined;
      const subEnteredCount = (hasSubT1 ? 1 : 0) + (hasSubT2 ? 1 : 0) + (hasSubT3 ? 1 : 0);
      const subAppr = subEnteredCount > 0
        ? getAppreciationMaternelle(subTotal || 0, g.maxTrim * subEnteredCount)
        : { qualite: '', couleur: '', bg: 'transparent' };

      return {
        ...g,
        items,
        sub: {
          t1: hasSubT1 ? subT1 : undefined,
          t2: hasSubT2 ? subT2 : undefined,
          t3: hasSubT3 ? subT3 : undefined,
          total: subTotal,
          appr: subAppr,
        },
      };
    });

    const hasGrandTotal = hasAnyT1 || hasAnyT2 || hasAnyT3;
    const grandTotal = hasGrandTotal ? (hasAnyT1 ? grandT1 : 0) + (hasAnyT2 ? grandT2 : 0) + (hasAnyT3 ? grandT3 : 0) : undefined;
    const grandEnteredCount = (hasAnyT1 ? 1 : 0) + (hasAnyT2 ? 1 : 0) + (hasAnyT3 ? 1 : 0);

    const apprT1 = hasAnyT1 ? getAppreciationMaternelle(grandT1, 48) : { qualite: '', couleur: '', bg: 'transparent' };
    const apprT2 = hasAnyT2 ? getAppreciationMaternelle(grandT2, 48) : { qualite: '', couleur: '', bg: 'transparent' };
    const apprT3 = hasAnyT3 ? getAppreciationMaternelle(grandT3, 48) : { qualite: '', couleur: '', bg: 'transparent' };
    const apprGrandTotal = grandEnteredCount > 0
      ? getAppreciationMaternelle(grandTotal || 0, 48 * grandEnteredCount)
      : { qualite: '', couleur: '', bg: 'transparent' };

    return {
      groupRows,
      grandTotals: {
        t1: hasAnyT1 ? grandT1 : undefined,
        t2: hasAnyT2 ? grandT2 : undefined,
        t3: hasAnyT3 ? grandT3 : undefined,
        total: grandTotal,
      },
      hasAnyT1,
      hasAnyT2,
      hasAnyT3,
      hasGrandTotal,
      apprT1,
      apprT2,
      apprT3,
      apprGrandTotal,
    };
  }, [effectiveTemplate, cotesMap, cotesDetailMap, cotes]);

  // ── Export PDF vectoriel ──
  const handlePDF = () => {
    const el = document.getElementById('bulletin-epst-content');
    if (!el) return;

    const clone = el.cloneNode(true) as HTMLElement;
    clone.style.minHeight = '297mm';
    clone.style.height = 'auto';
    clone.style.boxSizing = 'border-box';
    clone.setAttribute('id', 'bulletin-epst-content-pdf-clone');

    const hiddenHost = document.createElement('div');
    hiddenHost.style.position = 'fixed';
    hiddenHost.style.top = '-9999px';
    hiddenHost.style.left = '-9999px';
    hiddenHost.style.width = '210mm';
    hiddenHost.appendChild(clone);
    document.body.appendChild(hiddenHost);

    import('html2pdf.js')
      .then((mod) => {
        const html2pdf = (mod as any).default || mod;
        html2pdf()
          .set({
            margin: [2, 2, 2, 2],
            filename: `Bulletin_${student.nom}_${student.prenom || ''}_${yearLabel}.pdf`.replace(/\s+/g, '_'),
            image: { type: 'jpeg', quality: 0.98 },
            html2canvas: { scale: 2, useCORS: true, letterRendering: true },
            jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
          })
          .from(clone)
          .save()
          .then(() => {
            document.body.removeChild(hiddenHost);
          })
          .catch((err: any) => {
            document.body.removeChild(hiddenHost);
            console.error('[BulletinCTBEModal] Erreur PDF :', err);
            alert('Erreur lors de la génération du PDF.');
          });
      })
      .catch((err) => {
        document.body.removeChild(hiddenHost);
        console.error('[BulletinCTBEModal] Erreur PDF :', err);
        alert('Erreur lors de la génération du PDF.');
      });
  };

  // ── Impression instantanée ──
  const handlePrint = () => {
    const el = document.getElementById('bulletin-epst-content');
    if (!el) return;
    const printWin = window.open('', '_blank', 'width=950,height=1100');
    if (printWin) {
      printWin.document.write(`<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Bulletin EPST - ${student.nom} ${student.prenom || ''}</title>
  <style>
    @font-face {
      font-family: 'Agency FB';
      src: url('${AGENCYB_FONT_BASE64}') format('truetype');
      font-weight: 100 900;
      font-style: normal;
    }
    @font-face {
      font-family: 'AgencyFB';
      src: url('${AGENCYB_FONT_BASE64}') format('truetype');
      font-weight: 100 900;
      font-style: normal;
    }
    @page { size: A4 portrait; margin: 3mm; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    html, body { margin: 0; padding: 0; background: #ffffff; color: #000000; font-family: -apple-system, Arial, sans-serif; }
    .epst-table { border-collapse: collapse !important; width: 100% !important; }
    .epst-table td, .epst-table th { border: 1px solid #000000 !important; }
  </style>
</head>
<body>
  ${el.outerHTML}
</body>
</html>`);
      printWin.document.close();
      printWin.focus();
      setTimeout(() => {
        printWin.print();
        printWin.close();
      }, 350);
      return;
    }

    window.print();
  };

  const schoolName = config?.schoolName || 'COMPLEXE SCOLAIRE ZELDA TECH';
  const schoolProvince = (config as any)?.provinceEducative || config?.province || 'KINSHASA - MONT AMBA';
  const schoolSubDivision = config?.subDivision || (config as any)?.ville || 'LIMETE / KINSHASA';
  const schoolVille = (config as any)?.ville || (schoolSubDivision.includes('/') ? schoolSubDivision.split('/')[1]?.trim() : schoolProvince.split('-')[0]?.trim()) || 'KINSHASA';
  const schoolCommune = (config as any)?.commune || (schoolSubDivision.includes('/') ? schoolSubDivision.split('/')[0]?.trim() : 'LIMETE');
  const schoolAddress = config?.address || 'Avenue de la Paix, n°14';
  const schoolSecope = ((config as any)?.codeEPST || (config as any)?.codeSecope || '') as string;
  const schoolArrete = (config as any)?.arreteAgrement || (config as any)?.arreteMinisteriel || 'MINEPST/CABMIN/042/2022';
  const schoolCodeDigits = schoolSecope.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  const studentPermDigits = (((student as any).numeroPermanent || (student as any).matriculeEPST || '') as string)
    .replace(/[^A-Za-z0-9]/g, '')
    .toUpperCase();

  return (
    <DocumentViewerModal
      isOpen={isOpen}
      onClose={onClose}
      title="Bulletin Scolaire EPST RDC"
      subtitle={
        <span>
          Élève : <strong>{student.nom} {student.postnom} {student.prenom}</strong> • Classe : <strong>{currentClass?.nom || '—'}</strong> • Matricule : <strong>{student.registrationNumber || '—'}</strong>
        </span>
      }
      badge={effectiveTemplate === 'MATERNELLE' ? 'Maternelle (IGE/PS.001)' : effectiveTemplate === 'PRIMAIRE' ? 'Primaire (IGE/P.S/004)' : 'CTEB / Humanités'}
      icon={Award}
      defaultOrientation="portrait"
      allowOrientationChange={false}
      paperFormat="a4"
      printMargin="3mm 4mm"
      documentTitleForExport={`Bulletin_${student.nom}_${student.postnom || ''}_${student.prenom || ''}_${yearLabel}`}
      onPrint={handlePrint}
      onExportPdf={handlePDF}
      pagination={
        studentsList.length > 1
          ? {
              current: currentStudentIndex + 1,
              total: studentsList.length,
              label: `${currentStudentIndex + 1} / ${studentsList.length}`,
              onPrev: handlePrevStudent,
              onNext: handleNextStudent,
            }
          : undefined
      }
      extraActions={
        <div className="flex items-center gap-2">
          {/* Sélecteur de gabarit officiel EPST */}
          <div
            className="flex items-center border rounded-none h-7 px-1.5"
            style={{ borderColor: 'var(--border)', background: 'var(--bg-surface)' }}
          >
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 mr-1.5 hidden lg:inline">Modèle :</span>
            <select
              value={templateMode}
              onChange={(e) => setTemplateMode(e.target.value as any)}
              className="text-[11px] font-bold bg-transparent text-slate-800 dark:text-slate-100 focus:outline-none cursor-pointer max-w-[170px]"
              title="Changer le modèle officiel EPST"
            >
              <option value="AUTO" className="text-slate-900 bg-white dark:bg-slate-900 dark:text-white">
                Auto ({isMaternelle ? 'Maternelle' : isPrimaire ? 'Primaire (IGE/P.S/004)' : 'Secondaire'})
              </option>
              <option value="PRIMAIRE" className="text-slate-900 bg-white dark:bg-slate-900 dark:text-white">
                Primaire (IGE/P.S/004)
              </option>
              <option value="MATERNELLE" className="text-slate-900 bg-white dark:bg-slate-900 dark:text-white">
                Maternelle (IGE/PS.001)
              </option>
              <option value="SECONDAIRE" className="text-slate-900 bg-white dark:bg-slate-900 dark:text-white">
                Secondaire / CTEB / Humanités
              </option>
            </select>
          </div>

          {/* Ruban Brouillon / Période */}
          <div
            className={`flex items-center gap-1.5 border px-2 h-7 rounded-none transition-colors ${
              showRibbon ? 'bg-amber-500/10 border-amber-500/40 text-amber-900 dark:text-amber-200' : ''
            }`}
            style={{
              borderColor: showRibbon ? undefined : 'var(--border)',
              background: showRibbon ? undefined : 'var(--bg-surface)',
            }}
          >
            <label className="flex items-center gap-1.5 text-[11px] font-black cursor-pointer select-none">
              <input
                type="checkbox"
                checked={showRibbon}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setShowRibbon(checked);
                  if (checked && !ribbonPeriod) {
                    setRibbonPeriod('BROUILLON');
                  }
                }}
                className="w-3.5 h-3.5 rounded-none border text-indigo-600 focus:ring-indigo-500 cursor-pointer"
              />
              <span>Ruban Brouillon</span>
            </label>
            {showRibbon && (
              <select
                value={ribbonPeriod}
                onChange={(e) => setRibbonPeriod(e.target.value)}
                className="text-[11px] font-black rounded-none border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 py-0.5 px-1.5 focus:outline-none cursor-pointer"
              >
                <option value="BROUILLON">BROUILLON</option>
                <option value="SPÉCIMEN">SPÉCIMEN</option>
                <option value="PROVISOIRE">PROVISOIRE</option>
                <option value="1ère Période">1ère Période</option>
                <option value="2ème Période">2ème Période</option>
                <option value="1er Trimestre">1er Trimestre</option>
                <option value="3ème Période">3ème Période</option>
                <option value="4ème Période">4ème Période</option>
                <option value="2ème Trimestre">2ème Trimestre</option>
                <option value="5ème Période">5ème Période</option>
                <option value="6ème Période">6ème Période</option>
                <option value="3ème Trimestre">3ème Trimestre</option>
                <option value="Examen 1er Semestre">Examen 1er Semestre</option>
                <option value="Examen 2ème Semestre">Examen 2ème Semestre</option>
              </select>
            )}
          </div>
        </div>
      }
    >
      {loading ? (
        <div className="flex flex-col items-center justify-center h-64 text-slate-400 gap-2 m-auto">
          <Loader2 className="w-8 h-8 animate-spin text-indigo-500" />
          <p className="text-xs font-semibold">Génération du bulletin conforme EPST...</p>
        </div>
      ) : (
        <div
          id="bulletin-epst-content"
          className="bg-white text-black shadow-2xl print:shadow-none print:m-0"
          style={{
            position: 'relative',
            fontFamily: '"Times New Roman", Times, Georgia, serif',
            fontSize: '9.5px',
            lineHeight: 1.35,
            width: '210mm',
            minHeight: '297mm',
            padding: '3mm 4mm',
            boxSizing: 'border-box',
            background: '#ffffff',
            color: '#000000',
            overflow: 'hidden',
          }}
        >
          {/* Définition locale de la police Agency FB pour le bulletin */}
          <style>{`
            @font-face {
              font-family: 'Agency FB';
              src: url('${AGENCYB_FONT_BASE64}') format('truetype');
              font-weight: 100 900;
              font-style: normal;
            }
            @font-face {
              font-family: 'AgencyFB';
              src: url('${AGENCYB_FONT_BASE64}') format('truetype');
              font-weight: 100 900;
              font-style: normal;
            }
          `}</style>

          {/* Ruban officiel / Brouillon en coin supérieur droit */}
          {showRibbon && ribbonPeriod && (
            <div
              style={{
                position: 'absolute',
                top: '22px',
                right: '-36px',
                width: '180px',
                height: '26px',
                background: ribbonPeriod.includes('BROUILLON') || ribbonPeriod.includes('SPÉCIMEN') || ribbonPeriod.includes('PROVISOIRE')
                  ? 'linear-gradient(135deg, #dc2626 0%, #991b1b 100%)'
                  : 'linear-gradient(135deg, #1e293b 0%, #0f172a 100%)',
                color: '#ffffff',
                fontSize: '9.5px',
                fontWeight: 900,
                fontFamily: "'Agency FB', 'AgencyFB', sans-serif",
                textAlign: 'center',
                lineHeight: '26px',
                whiteSpace: 'nowrap',
                transform: 'rotate(45deg)',
                zIndex: 50,
                letterSpacing: '1.2px',
                boxShadow: '0 3px 8px rgba(0,0,0,0.3)',
                borderTop: '1px dashed rgba(255,255,255,0.45)',
                borderBottom: '1px dashed rgba(255,255,255,0.45)',
                textShadow: '0 1px 2px rgba(0,0,0,0.5)',
                pointerEvents: 'none',
              }}
            >
              {ribbonPeriod.toUpperCase()}
            </div>
          )}

                {effectiveTemplate === 'MATERNELLE' ? (
                  /* ═══════════════════════════════════════════════════════════════════
                     GABARIT OFFICIEL — BULLETIN DE L'ENFANT DE LA MATERNELLE (IGE/PS.001)
                     1ère, 2ème & 3ème Sections (Format A4 Conforme Images 1, 2, 3)
                     ═══════════════════════════════════════════════════════════════════ */
                  (() => {
                    if (!maternelleData) return null;
                    const bd = '1px solid #000000';
                    const bdHeavy = '1.5px solid #000000';
                    const { groupRows, grandTotals, hasAnyT1, hasAnyT2, hasAnyT3, hasGrandTotal, apprT1, apprT2, apprT3, apprGrandTotal } = maternelleData;

                    // Polices officielles EPST
                    const FONT_AGENCY = "'Agency FB', 'AgencyFB', sans-serif";
                    const FONT_ROCKWELL = "'Rockwell', 'Georgia', 'Times New Roman', serif";
                    const FONT_SERIF = '"Times New Roman", Times, Georgia, serif';

                    // Hachures officielles noir et blanc vertical (lignes d'évaluation / sécurisées)
                    const hatchedStyle: React.CSSProperties = {
                      border: bd,
                      background: 'repeating-linear-gradient(90deg, #000000 0px, #000000 1.5px, #ffffff 1.5px, #ffffff 3.5px)',
                      padding: 0,
                    };

                    // Styles de cellules compactes et nettes en noir foncé #000000
                    const cellM: React.CSSProperties = {
                      border: bd,
                      padding: '1px 3px',
                      textAlign: 'center',
                      fontSize: '8px',
                      fontFamily: FONT_SERIF,
                      lineHeight: 1.15,
                      height: '15.5px',
                      color: '#000000',
                    };
                    const cellMLeft: React.CSSProperties = {
                      ...cellM,
                      textAlign: 'left',
                      paddingLeft: '6px',
                      fontSize: '8px',
                      fontFamily: FONT_SERIF,
                      color: '#000000',
                    };
                    const cellMBold: React.CSSProperties = {
                      ...cellM,
                      fontWeight: 900,
                      color: '#000000',
                    };
                    const cellMMax: React.CSSProperties = {
                      ...cellM,
                      fontWeight: 900,
                      fontFamily: FONT_SERIF,
                      fontSize: '8.5px',
                      color: '#000000',
                    };

                    // Formatage des cotes Maternelle en Times New Roman (conforme media_1794826281352_cd6bab7c.jpg)
                    const renderScore = (score: number | undefined, max: number = 4) => {
                      if (score === undefined || score === null) return '\u00A0';
                      const isFail = score < max / 2;
                      return (
                        <span style={{ color: isFail ? '#dc2626' : '#000000', fontWeight: isFail ? 900 : 700, fontFamily: FONT_SERIF, fontSize: '9.5px' }}>
                          {score}
                        </span>
                      );
                    };

                    // Formatage sous-total et total (/8, /12, /16, /48, etc.) en Times New Roman
                    const renderSubTotal = (earned: number | undefined, max: number) => {
                      if (earned === undefined || earned === null) {
                        return <span style={{ color: '#000000', fontWeight: 700, fontFamily: FONT_SERIF, fontSize: '9px' }}>/{max}</span>;
                      }
                      const isFail = earned < max / 2;
                      return (
                        <span style={{ color: isFail ? '#dc2626' : '#000000', fontWeight: 900, fontFamily: FONT_SERIF, fontSize: '9px' }}>
                          {earned} /{max}
                        </span>
                      );
                    };


                    // Générateur des rayures / lignes de sécurité officielles (occupe 100% de l'espace de la cellule sans marge)
                    const renderBarcodeSvg = (heightCss: string = '100%', minHeightPx: number = 19) => (
                      <div style={{ width: '100%', height: heightCss, minHeight: `${minHeightPx}px`, display: 'block', overflow: 'hidden' }}>
                        <svg viewBox="0 0 70 30" preserveAspectRatio="none" style={{ width: '100%', height: '100%', minHeight: `${minHeightPx}px`, display: 'block' }}>
                          <rect x="0" y="0" width="2" height="30" fill="#000" />
                          <rect x="3" y="0" width="1.5" height="30" fill="#000" />
                          <rect x="5.5" y="0" width="2" height="30" fill="#000" />
                          <rect x="8.5" y="0" width="1" height="30" fill="#000" />
                          <rect x="10.5" y="0" width="2.5" height="30" fill="#000" />
                          <rect x="14" y="0" width="1.5" height="30" fill="#000" />
                          <rect x="16.5" y="0" width="2" height="30" fill="#000" />
                          <rect x="19.5" y="0" width="1" height="30" fill="#000" />
                          <rect x="21.5" y="0" width="2.5" height="30" fill="#000" />
                          <rect x="25" y="0" width="1.5" height="30" fill="#000" />
                          <rect x="27.5" y="0" width="2" height="30" fill="#000" />
                          <rect x="30.5" y="0" width="1" height="30" fill="#000" />
                          <rect x="32.5" y="0" width="3" height="30" fill="#000" />
                          <rect x="36.5" y="0" width="1.5" height="30" fill="#000" />
                          <rect x="39" y="0" width="2" height="30" fill="#000" />
                          <rect x="42" y="0" width="1" height="30" fill="#000" />
                          <rect x="44" y="0" width="2.5" height="30" fill="#000" />
                          <rect x="47.5" y="0" width="1.5" height="30" fill="#000" />
                          <rect x="50" y="0" width="2" height="30" fill="#000" />
                          <rect x="53" y="0" width="1" height="30" fill="#000" />
                          <rect x="55" y="0" width="3" height="30" fill="#000" />
                          <rect x="59" y="0" width="1.5" height="30" fill="#000" />
                          <rect x="61.5" y="0" width="2" height="30" fill="#000" />
                          <rect x="64.5" y="0" width="1.5" height="30" fill="#000" />
                          <rect x="67" y="0" width="3" height="30" fill="#000" />
                        </svg>
                      </div>
                    );

                    // Titre officiel de section maternelle en gras intégral
                    const sectionTitle = (() => {
                      const cName = (currentClass?.nom || '').toLowerCase();
                      if (cName.includes('2') || cName.includes('deuxième')) {
                        return (
                          <span>
                            <strong>BULLETIN DE L'ENFANT DE LA MATERNELLE</strong> (1<sup>ère</sup>, <strong>2<sup>ème</sup></strong>, 3<sup>ème(1)</sup>)
                          </span>
                        );
                      }
                      if (cName.includes('3') || cName.includes('troisième')) {
                        return (
                          <span>
                            <strong>BULLETIN DE L'ENFANT DE LA MATERNELLE</strong> (1<sup>ère</sup>, 2<sup>ème</sup>, <strong>3<sup>ème(1)</sup></strong>)
                          </span>
                        );
                      }
                      return (
                        <span>
                          <strong>BULLETIN DE L'ENFANT DE LA MATERNELLE</strong> (<strong>1<sup>ère</sup></strong>, 2<sup>ème</sup>, 3<sup>ème(1)</sup>)
                        </span>
                      );
                    })();

                    // Numéro d'identification national réel de l'élève (sans génération automatique)
                    const officialNationalId = (((student as any).idNational || (student as any).matriculeNational || '') as string)
                      .replace(/[^A-Za-z0-9]/g, '')
                      .toUpperCase();

                    return (
                      <div
                        style={{
                          position: 'relative',
                          border: '2px solid #000000',
                          background: '#ffffff',
                          color: '#000000',
                          fontFamily: FONT_SERIF,
                          width: 'calc(100% - 10mm)',
                          margin: '5mm auto',
                          boxSizing: 'border-box',
                          display: 'flex',
                          flexDirection: 'column',
                          overflow: 'hidden',
                        }}
                      >
                        {/* ═══════════════════════════════════════════════════════════════
                           1. SECTION SUPÉRIEURE AVEC FILIGRANE GUILLOCHIS (LIGNE 1 À LIGNE 3 INCLUSE)
                           - Opacité filigrane réduite à 0.18 (très subtil et doux)
                           - Lignes compactées et texte noir profond #000000
                           ═══════════════════════════════════════════════════════════════ */}
                        <div style={{ position: 'relative', borderBottom: bdHeavy, overflow: 'hidden' }}>
                          {/* Filigrane Guillochis haute discrétion (opacité 0.18) */}
                          <div
                            className="bulletin-guillochis-header-bg"
                            style={{
                              position: 'absolute',
                              inset: 0,
                              pointerEvents: 'none',
                              zIndex: 0,
                              overflow: 'hidden',
                            }}
                          >
                            <img
                              src={GUILLOCHIS_WATERMARK_PNG_BASE64}
                              alt=""
                              style={{
                                position: 'absolute',
                                top: 0,
                                left: 0,
                                width: '100%',
                                height: '100%',
                                objectFit: 'cover',
                                opacity: 0.18,
                                pointerEvents: 'none',
                                display: 'block',
                              }}
                            />
                          </div>

                          {/* Ligne 1 : Drapeau RDC | Ministère | Sceau Officiel EPST (Compact) */}
                          <div style={{ position: 'relative', zIndex: 1, display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '3px 10px', borderBottom: '1px solid #000000' }}>
                            <img
                              src={FLAG_RDC_BASE64}
                              alt="Drapeau RDC"
                              style={{ height: '32px', width: '48px', objectFit: 'cover', border: 'none', flexShrink: 0 }}
                            />
                            <div style={{ textAlign: 'center', fontWeight: 900, lineHeight: 1.2, flex: 1, fontFamily: FONT_SERIF, padding: '0 6px', color: '#000000' }}>
                              <div style={{ fontSize: '11px', letterSpacing: '0.4px' }}>REPUBLIQUE DEMOCRATIQUE DU CONGO</div>
                              <div style={{ fontSize: '9.5px', letterSpacing: '0.3px', marginTop: '1px' }}>MINISTERE DE L'EDUCATION NATIONALE</div>
                              <div style={{ fontSize: '9.5px', letterSpacing: '0.3px', marginTop: '1px' }}>ET NOUVELLE CITOYENNETE</div>
                            </div>
                            <img
                              src={LOGO_EPST_RDC_BASE64}
                              alt="Sceau officiel"
                              style={{ height: '38px', width: '38px', objectFit: 'contain', flexShrink: 0 }}
                            />
                          </div>

                          {/* Ligne 2 : N° ID. avec 24 cases réelles (Compact) */}
                          <div style={{ position: 'relative', zIndex: 1, display: 'flex', alignItems: 'center', padding: '2px 10px', borderBottom: '1px solid #000000', minHeight: '20px' }}>
                            <span style={{ fontWeight: 900, fontSize: '9px', flexShrink: 0, marginRight: '10px', fontFamily: FONT_SERIF, letterSpacing: '0.4px', color: '#000000' }}>
                              N° ID.
                            </span>
                            <div style={{ display: 'flex', flex: 1, height: '15px', border: '1px solid #000000', background: 'transparent' }}>
                              {Array.from({ length: 24 }).map((_, i) => (
                                <span
                                  key={i}
                                  style={{
                                    flex: 1,
                                    height: '100%',
                                    borderRight: i < 23 ? '1px solid #000000' : 'none',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    fontSize: '8px',
                                    fontWeight: 700,
                                    fontFamily: 'monospace',
                                    lineHeight: '15px',
                                    background: 'transparent',
                                    color: '#000000',
                                  }}
                                >
                                  {officialNationalId[i] || '\u00A0'}
                                </span>
                              ))}
                            </div>
                          </div>

                          {/* Ligne 3 : PROVINCE EDUCATIONNELLE (Compact, fin du filigrane de l'en-tête) */}
                          <div style={{ position: 'relative', zIndex: 1, padding: '2px 10px', fontWeight: 700, fontSize: '8.5px', letterSpacing: '0.3px', background: 'transparent', color: '#000000' }}>
                            <span style={{ fontWeight: 900 }}>PROVINCE EDUCATIONNELLE :</span>{' '}
                            <span style={{ textTransform: 'uppercase' }}>{schoolProvince}</span>
                          </div>
                        </div>

                        {/* ═══════════════════════════════════════════════════════════════
                           GRILLE D'IDENTIFICATION ÉCOLE & ÉLÈVE (FOND BLANC PUR, HAUTEUR COMPACTÉE)
                           ═══════════════════════════════════════════════════════════════ */}
                        <div style={{ position: 'relative', zIndex: 1, display: 'grid', gridTemplateColumns: '1.15fr 1fr', fontSize: '8px', lineHeight: 1.35, borderBottom: bdHeavy, background: '#ffffff', color: '#000000' }}>
                          {/* Colonne Gauche : Établissement */}
                          <div style={{ padding: '3px 8px', borderRight: bdHeavy, display: 'flex', flexDirection: 'column', gap: '1.5px' }}>
                            <div>
                              <b>VILLE :</b> <span style={{ textTransform: 'uppercase' }}>{schoolVille}</span>
                            </div>
                            <div>
                              <b>TERRITOIRE / COMMUNE :</b> <span style={{ textTransform: 'uppercase' }}>{schoolCommune}</span>
                            </div>
                            <div>
                              <b>ECOLE :</b> <strong style={{ textTransform: 'uppercase' }}>{schoolName}</strong>
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '1px' }}>
                              <b>CODE :</b>
                              <div style={{ display: 'inline-flex', border: '1px solid #000000', height: '13px' }}>
                                {Array.from({ length: 8 }).map((_, i) => {
                                  const chars = schoolCodeDigits.padEnd(8, ' ').slice(0, 8);
                                  return (
                                    <span
                                      key={i}
                                      style={{
                                        width: '13px',
                                        height: '100%',
                                        borderRight: i < 7 ? '1px solid #000000' : 'none',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        fontSize: '7.5px',
                                        fontWeight: 700,
                                        fontFamily: 'monospace',
                                        lineHeight: '13px',
                                        color: '#000000',
                                      }}
                                    >
                                      {chars[i] === ' ' ? '\u00A0' : chars[i]}
                                    </span>
                                  );
                                })}
                              </div>
                            </div>
                          </div>

                          {/* Colonne Droite : Élève */}
                          <div style={{ padding: '3px 8px', display: 'flex', flexDirection: 'column', gap: '1.5px' }}>
                            <div>
                              <b>NOM :</b> <span style={{ textTransform: 'uppercase', fontWeight: 900 }}>{student.nom}</span>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                              <div>
                                <b>POSTNOM :</b> <span style={{ textTransform: 'uppercase', fontWeight: 700 }}>{student.postnom}</span>
                              </div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                                <b>SEXE</b>
                                <span
                                  style={{
                                    border: '1px solid #000000',
                                    minWidth: '24px',
                                    height: '13px',
                                    padding: '0 4px',
                                    fontWeight: 900,
                                    lineHeight: '13px',
                                    fontSize: '7.5px',
                                    textAlign: 'center',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    color: '#000000',
                                    background: '#ffffff',
                                  }}
                                >
                                  {student.sexe || '\u00A0'}
                                </span>
                              </div>
                            </div>
                            <div>
                              <b>PRENOM :</b> <span style={{ textTransform: 'uppercase', fontWeight: 700 }}>{student.prenom}</span>
                            </div>
                            <div>
                              <b>NE(E) A :</b> {student.lieuNaissance || '\u00A0'}&nbsp;&nbsp;&nbsp;&nbsp;<b>LE</b> {student.dateNaissance || '......./......./.......'}
                            </div>
                            <div>
                              <b>CLASSE :</b> <strong style={{ textTransform: 'uppercase' }}>{currentClass?.nom || 'Section Maternelle'}</strong>
                            </div>
                            <div>
                              <b>MATRICULE :</b> <span style={{ fontFamily: 'monospace', fontSize: '8px', color: '#000000' }}>{student.registrationNumber || '\u00A0'}</span>
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                              <b>N° PERM. :</b>
                              <div style={{ display: 'inline-flex', border: '1px solid #000000', height: '13px' }}>
                                {Array.from({ length: 14 }).map((_, i) => {
                                  const permChars = studentPermDigits.padEnd(14, ' ').slice(0, 14);
                                  return (
                                    <span
                                      key={i}
                                      style={{
                                        width: '12px',
                                        height: '100%',
                                        borderRight: i < 13 ? '1px solid #000000' : 'none',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        fontSize: '7px',
                                        fontWeight: 700,
                                        fontFamily: 'monospace',
                                        lineHeight: '13px',
                                        color: '#000000',
                                      }}
                                    >
                                      {permChars[i] === ' ' ? '\u00A0' : permChars[i]}
                                    </span>
                                  );
                                })}
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* ═══════════════════════════════════════════════════════════════
                           2. BANDEAU TITRE DU BULLETIN MATERNELLE
                           Exact conforme media_1794826281352_cd6bab7c.jpg
                           ═══════════════════════════════════════════════════════════════ */}
                        <div
                          style={{
                            position: 'relative',
                            zIndex: 1,
                            padding: '4px 14px',
                            borderBottom: '2px solid #000000',
                            fontWeight: 900,
                            fontSize: '10.5px',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '32px',
                            background: '#ffffff',
                            fontFamily: FONT_SERIF,
                            letterSpacing: '0.3px',
                            color: '#000000',
                          }}
                        >
                          <div>
                            <strong>BULLETIN DE L'ENFANT DE LA MATERNELLE (1<sup>ère</sup>, 2<sup>ème</sup>, 3<sup>ème (1)</sup>)</strong>
                          </div>
                          <div>
                            <strong>ANNEE SCOLAIRE &nbsp; {yearLabel}</strong>
                          </div>
                        </div>

                        {/* ═══════════════════════════════════════════════════════════════
                           3. TABLEAU OFFICIEL DES 12 ACTIVITÉS MATERNELLES
                           Exact conforme media_1794826281352_cd6bab7c.jpg
                           ═══════════════════════════════════════════════════════════════ */}
                        <div style={{ position: 'relative', zIndex: 1 }}>
                          {/* Filigrane Armoirie RDC au centre exact du tableau (conforme image utilisateur) */}
                          <div
                            style={{
                              position: 'absolute',
                              top: '50%',
                              left: '50%',
                              transform: 'translate(-50%, -50%)',
                              width: '420px',
                              height: '420px',
                              maxWidth: '82%',
                              maxHeight: '88%',
                              opacity: 0.22,
                              pointerEvents: 'none',
                              zIndex: 0,
                            }}
                          >
                            <img
                              src={ARMOIRIE_CENTRAL_WATERMARK_BASE64}
                              alt=""
                              style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                            />
                          </div>

                          <table style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed', position: 'relative', zIndex: 1 }}>
                            <colgroup>
                              <col style={{ width: '4%' }} />    {/* Col 1 : Numéro / Puce * */}
                              <col style={{ width: '20%' }} />   {/* Col 2A : Appréciation générale */}
                              <col style={{ width: '25%' }} />   {/* Col 2B : Libellé Total / Qualitative / Couleurs */}
                              {/* Col 2A + 2B = 45% (TRIMESTRES & Activités) */}
                              <col style={{ width: '8.5%' }} />  {/* Col 3 : TRIM 1 */}
                              <col style={{ width: '8.5%' }} />  {/* Col 4 : TRIM 2 */}
                              <col style={{ width: '8.5%' }} />  {/* Col 5 : TRIM 3 */}
                              <col style={{ width: '10.5%' }} /> {/* Col 6 : TOTAL */}
                              <col style={{ width: '7.5%' }} />  {/* Col 7 : QUAL. */}
                              <col style={{ width: '7.5%' }} />  {/* Col 8 : COUL. */}
                            </colgroup>
                            <thead>
                              {/* Ligne 1 : En-têtes */}
                              <tr style={{ background: '#ffffff', fontWeight: 900, height: '22px' }}>
                                <th style={{ ...cellMBold, fontFamily: FONT_SERIF, fontSize: '10px' }}>*</th>
                                <th colSpan={2} style={{ ...cellMBold, fontFamily: FONT_SERIF, fontSize: '10px', textAlign: 'left', paddingLeft: '8px', letterSpacing: '0.4px' }}>
                                  TRIMESTRES
                                </th>
                                <th style={{ ...cellMBold, fontFamily: FONT_SERIF, fontSize: '9.5px' }}>TRIM 1</th>
                                <th style={{ ...cellMBold, fontFamily: FONT_SERIF, fontSize: '9.5px' }}>TRIM 2</th>
                                <th style={{ ...cellMBold, fontFamily: FONT_SERIF, fontSize: '9.5px' }}>TRIM 3</th>
                                <th style={{ ...cellMBold, fontFamily: FONT_SERIF, fontSize: '9.5px' }}>TOTAL</th>
                                <th style={{ ...cellMBold, fontFamily: FONT_SERIF, fontSize: '9.5px' }}>QUAL.</th>
                                <th style={{ ...cellMBold, fontFamily: FONT_SERIF, fontSize: '9.5px' }}>COUL.</th>
                              </tr>
                              {/* Ligne 2 : MAXIMA */}
                              <tr style={{ background: '#ffffff', height: '20px' }}>
                                <td style={cellM} />
                                <td colSpan={2} style={{ ...cellMLeft, fontWeight: 900, fontFamily: FONT_SERIF, fontSize: '9.5px', letterSpacing: '0.4px', paddingLeft: '8px' }}>
                                  MAXIMA
                                </td>
                                <td style={{ ...cellM, fontWeight: 900, fontFamily: FONT_SERIF, fontSize: '9.5px' }}>4</td>
                                <td style={{ ...cellM, fontWeight: 900, fontFamily: FONT_SERIF, fontSize: '9.5px' }}>4</td>
                                <td style={{ ...cellM, fontWeight: 900, fontFamily: FONT_SERIF, fontSize: '9.5px' }}>4</td>
                                <td style={{ ...cellM, fontWeight: 900, fontFamily: FONT_SERIF, fontSize: '9.5px' }}>12</td>
                                <td style={{ ...cellM, background: '#cbd5e1' }} />
                                <td style={{ ...cellM, background: '#cbd5e1' }} />
                              </tr>
                            </thead>
                            <tbody>
                              {groupRows.map((g) => (
                                <React.Fragment key={g.key}>
                                  {/* En-tête du groupe (Bandeau teinté bleu/gris pleine largeur) */}
                                  <tr style={{ background: '#d8e2ec', height: '20px' }}>
                                    <td style={{ ...cellM, fontWeight: 900, fontSize: '11px', fontFamily: FONT_SERIF, background: '#d8e2ec' }}>{g.bullet}</td>
                                    <td
                                      colSpan={8}
                                      style={{
                                        ...cellMLeft,
                                        fontWeight: 900,
                                        fontSize: '9px',
                                        fontFamily: FONT_SERIF,
                                        letterSpacing: '0.4px',
                                        paddingLeft: '8px',
                                        background: '#d8e2ec',
                                      }}
                                    >
                                      {g.label}
                                    </td>
                                  </tr>

                                  {/* Les activités du groupe */}
                                  {g.items.map((a) => (
                                    <tr key={a.id} style={{ height: '19px' }}>
                                      <td style={{ ...cellM, fontFamily: FONT_SERIF, fontSize: '9.5px', fontWeight: 700 }}>{a.num}</td>
                                      <td colSpan={2} style={{ ...cellMLeft, fontFamily: FONT_SERIF, fontSize: '9px', paddingLeft: '8px' }}>{a.nom}</td>
                                      <td style={cellM}>{renderScore(a.t1)}</td>
                                      <td style={cellM}>{renderScore(a.t2)}</td>
                                      <td style={cellM}>{renderScore(a.t3)}</td>
                                      <td style={cellM}>{renderScore(a.total, 12)}</td>
                                      <td style={{ ...cellM, fontWeight: 900, fontFamily: FONT_SERIF, fontSize: '9.5px', color: (a.appr.qualite === 'AB' || a.appr.qualite === 'M') ? '#dc2626' : 'inherit' }}>
                                        {a.appr.qualite || '\u00A0'}
                                      </td>
                                      <td style={{ ...cellM, fontWeight: 700, fontFamily: FONT_SERIF, fontSize: '8.5px', color: (a.appr.qualite === 'AB' || a.appr.qualite === 'M') ? '#dc2626' : 'inherit' }}>
                                        {a.appr.couleur || '\u00A0'}
                                      </td>
                                    </tr>
                                  ))}

                                  {/* Sous-total du groupe */}
                                  <tr style={{ background: '#ffffff', fontWeight: 900, height: '20px' }}>
                                    {g.key === 'GROUPE_IV' ? (
                                      <td colSpan={3} style={{ ...cellMLeft, fontWeight: 900, fontFamily: FONT_SERIF, fontSize: '8.5px', letterSpacing: '0.4px', paddingLeft: '8px' }}>
                                        SOUS - TOTAL
                                      </td>
                                    ) : (
                                      <>
                                        <td style={{ ...cellM, fontWeight: 900, fontFamily: FONT_SERIF, fontSize: '10px' }}>*</td>
                                        <td colSpan={2} style={{ ...cellMLeft, fontWeight: 900, fontFamily: FONT_SERIF, fontSize: '8.5px', letterSpacing: '0.4px', paddingLeft: '8px' }}>
                                          {g.key === 'GROUPE_III' ? 'SOUS - TOTAL' : 'SOUS-TOTAL'}
                                        </td>
                                      </>
                                    )}
                                    <td style={cellM}>{renderSubTotal(g.sub.t1, g.maxTrim)}</td>
                                    <td style={cellM}>{renderSubTotal(g.sub.t2, g.maxTrim)}</td>
                                    <td style={cellM}>{renderSubTotal(g.sub.t3, g.maxTrim)}</td>
                                    <td style={cellM}>{renderSubTotal(g.sub.total, g.maxAnnuel)}</td>
                                    <td style={cellM} />
                                    <td style={cellM} />
                                  </tr>
                                </React.Fragment>
                              ))}

                              {/* ── APPRÉCIATION GÉNÉRALE (3 LIGNES AVEC CODE-BARRES ÉCHELONNÉ CONFORME media_1794830739625_64c5ca07.png) ── */}
                              <tr style={{ height: '20px' }}>
                                <td
                                  colSpan={2}
                                  rowSpan={3}
                                  style={{
                                    border: bd,
                                    fontWeight: 900,
                                    fontSize: '9px',
                                    textAlign: 'center',
                                    verticalAlign: 'middle',
                                    fontFamily: FONT_SERIF,
                                    background: '#ffffff',
                                    lineHeight: 1.25,
                                    letterSpacing: '0.4px',
                                    padding: '2px 4px',
                                  }}
                                >
                                  APPRECIATION<br />GENERALE
                                </td>
                                <td style={{ ...cellMLeft, fontWeight: 900, fontFamily: FONT_SERIF, fontSize: '9px', letterSpacing: '0.3px', paddingLeft: '8px' }}>
                                  TOTAL
                                </td>
                                <td style={cellM}>{renderSubTotal(grandTotals.t1, 48)}</td>
                                <td style={cellM}>{renderSubTotal(grandTotals.t2, 48)}</td>
                                <td style={cellM}>{renderSubTotal(grandTotals.t3, 48)}</td>
                                <td style={cellM}>{renderSubTotal(grandTotals.total, 144)}</td>
                                {/* QUAL. en ligne 1 : BLOC DE RAYURES officiel prenant tout l'espace de la cellule */}
                                <td style={{ ...cellM, padding: 0, background: '#ffffff', verticalAlign: 'middle', overflow: 'hidden' }}>
                                  {renderBarcodeSvg('100%', 19)}
                                </td>
                                {/* COUL. en ligne 1 : DERNIÈRE CELLULE DU TOTAL AVEC RAYURES (demandé expressément par l'utilisateur) prenant tout l'espace */}
                                <td style={{ ...cellM, padding: 0, background: '#ffffff', verticalAlign: 'middle', overflow: 'hidden' }}>
                                  {renderBarcodeSvg('100%', 19)}
                                </td>
                              </tr>
                              <tr style={{ height: '19px' }}>
                                <td style={{ ...cellMLeft, fontWeight: 900, fontFamily: FONT_SERIF, fontSize: '8px', letterSpacing: '0.2px', paddingLeft: '8px' }}>
                                  CONVERSION QUALITATIVE
                                </td>
                                <td style={{ ...cellM, fontWeight: 900, fontFamily: FONT_SERIF, fontSize: '9.5px', color: (apprT1.qualite === 'AB' || apprT1.qualite === 'M') ? '#dc2626' : 'inherit' }}>
                                  {apprT1.qualite || '\u00A0'}
                                </td>
                                <td style={{ ...cellM, fontWeight: 900, fontFamily: FONT_SERIF, fontSize: '9.5px', color: (apprT2.qualite === 'AB' || apprT2.qualite === 'M') ? '#dc2626' : 'inherit' }}>
                                  {apprT2.qualite || '\u00A0'}
                                </td>
                                <td style={{ ...cellM, fontWeight: 900, fontFamily: FONT_SERIF, fontSize: '9.5px', color: (apprT3.qualite === 'AB' || apprT3.qualite === 'M') ? '#dc2626' : 'inherit' }}>
                                  {apprT3.qualite || '\u00A0'}
                                </td>
                                {/* Colonne TOTAL : BLOC DE RAYURES vertical rowSpan={2} couvrant lignes 2 et 3, prenant tout l'espace */}
                                <td rowSpan={2} style={{ ...cellM, padding: 0, background: '#ffffff', verticalAlign: 'middle', overflow: 'hidden', height: '38px' }}>
                                  {renderBarcodeSvg('100%', 38)}
                                </td>
                                {/* Colonne QUAL. : CELLULE BLANCHE ÉDITABLE pour l'appréciation annuelle globale (ex: TB) */}
                                <td style={{ ...cellM, fontWeight: 900, fontFamily: FONT_SERIF, fontSize: '9.5px', color: (apprGrandTotal.qualite === 'AB' || apprGrandTotal.qualite === 'M') ? '#dc2626' : 'inherit' }}>
                                  {apprGrandTotal.qualite || '\u00A0'}
                                </td>
                                {/* Colonne COUL. : BLOC DE RAYURES officiel ligne 2, prenant tout l'espace */}
                                <td style={{ ...cellM, padding: 0, background: '#ffffff', verticalAlign: 'middle', overflow: 'hidden' }}>
                                  {renderBarcodeSvg('100%', 19)}
                                </td>
                              </tr>
                              <tr style={{ height: '19px' }}>
                                <td style={{ ...cellMLeft, fontWeight: 900, fontFamily: FONT_SERIF, fontSize: '8.5px', letterSpacing: '0.3px', paddingLeft: '8px' }}>
                                  COULEURS
                                </td>
                                <td style={{ ...cellM, fontWeight: 700, fontFamily: FONT_SERIF, fontSize: '8.5px', color: (apprT1.qualite === 'AB' || apprT1.qualite === 'M') ? '#dc2626' : 'inherit' }}>
                                  {apprT1.couleur || '\u00A0'}
                                </td>
                                <td style={{ ...cellM, fontWeight: 700, fontFamily: FONT_SERIF, fontSize: '8.5px', color: (apprT2.qualite === 'AB' || apprT2.qualite === 'M') ? '#dc2626' : 'inherit' }}>
                                  {apprT2.couleur || '\u00A0'}
                                </td>
                                <td style={{ ...cellM, fontWeight: 700, fontFamily: FONT_SERIF, fontSize: '8.5px', color: (apprT3.qualite === 'AB' || apprT3.qualite === 'M') ? '#dc2626' : 'inherit' }}>
                                  {apprT3.couleur || '\u00A0'}
                                </td>
                                {/* Colonne TOTAL est couverte par le rowSpan={2} ci-dessus */}
                                {/* Colonne QUAL. : BLOC DE RAYURES officiel ligne 3, prenant tout l'espace */}
                                <td style={{ ...cellM, padding: 0, background: '#ffffff', verticalAlign: 'middle', overflow: 'hidden' }}>
                                  {renderBarcodeSvg('100%', 19)}
                                </td>
                                {/* Colonne COUL. : CELLULE BLANCHE ÉDITABLE pour la couleur annuelle globale (ex: BLEU) */}
                                <td style={{ ...cellM, fontWeight: 700, fontFamily: FONT_SERIF, fontSize: '8.5px', color: (apprGrandTotal.qualite === 'AB' || apprGrandTotal.qualite === 'M') ? '#dc2626' : 'inherit' }}>
                                  {apprGrandTotal.couleur || '\u00A0'}
                                </td>
                              </tr>
                            </tbody>
                          </table>
                        </div>

                        {/* ═══════════════════════════════════════════════════════════════
                           4. SECTION SIGNATURES, DATE & SCEAU DIRECTION (EXACT MEDIA 1794837194774_3ea6e7bb.png)
                           - Gauche (48%) : Table complète des signatures (Ligne 1: * | SIGNATURES, Ligne 2: TRIMESTRES, Lignes 3-5: 1er, 2e, 3e TRIMESTRE)
                           - Droite (52%) : Cellule UNIQUE FUSIONNÉE sur toute la hauteur avec :
                                            - En haut : Date "Fait à..., le ..." (taille augmentée 9.5px)
                                            - Centré : "Sceau de l'Ecole" & "Le (la) Directeur (trice)" reliés l'un sous l'autre (taille augmentée 10px)
                                            - En bas : Grand espace ouvert pour cachet et signature
                           ═══════════════════════════════════════════════════════════════ */}
                        {/* ═══════════════════════════════════════════════════════════════
                           4. SECTION SIGNATURES, DATE & SCEAU DIRECTION (CONFORME media_1794837194774_3ea6e7bb.png)
                           - Haut gauche : Petite case étroite '*' (width: 22px, fond blanc pur #ffffff, pas de fond gris)
                           - Ligne signature : 'SIGNATURES' reliée DIRECTEMENT avec la date 'Fait à..., le ...' sans séparateur vertical
                           - Gauche (48%) : Sous la ligne de signatures, table des trimestres (TRIMESTRES | INSTITUTEUR (TRICE) | PARENT, 1er, 2e, 3e Trimestre) tout en fond blanc pur
                           - Droite (52%) : Bloc unifié ouvert avec la date en haut, Sceau de l'École & Le (la) Directeur (trice) au centre, grand espace pour cachet
                           ═══════════════════════════════════════════════════════════════ */}
                        <div style={{ position: 'relative', zIndex: 1, borderTop: bdHeavy, color: '#000000', background: '#ffffff', display: 'flex' }}>
                          {/* Colonne Gauche (48%) */}
                          <div style={{ width: '48%', display: 'flex', flexDirection: 'column' }}>
                            {/* Ligne 1 : * | SIGNATURES (fond blanc pur, reliée sans séparateur vertical vers la droite) */}
                            <div style={{ display: 'flex', height: '18px', borderBottom: bd }}>
                              {/* Case '*' : compacte, étroite (22px), fond blanc pur (aucun gris) */}
                              <div
                                style={{
                                  width: '22px',
                                  minWidth: '22px',
                                  borderRight: bd,
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  fontWeight: 900,
                                  fontSize: '9px',
                                  fontFamily: FONT_SERIF,
                                  color: '#000000',
                                  background: '#ffffff',
                                }}
                              >
                                *
                              </div>
                              {/* Case SIGNATURES : fond blanc pur (aucun gris), reliée directement sans séparateur à la date */}
                              <div
                                style={{
                                  flex: 1,
                                  display: 'flex',
                                  alignItems: 'center',
                                  padding: '0 6px',
                                  fontWeight: 900,
                                  fontSize: '8.5px',
                                  fontFamily: FONT_SERIF,
                                  letterSpacing: '0.4px',
                                  color: '#000000',
                                  background: '#ffffff',
                                }}
                              >
                                SIGNATURES
                              </div>
                            </div>

                            {/* Lignes 2-5 : Table des trimestres (avec borderRight: bdHeavy pour délimiter le bloc sceau à droite) */}
                            <div style={{ flex: 1, borderRight: bdHeavy }}>
                              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'center', fontSize: '7.5px', background: '#ffffff' }}>
                                <thead>
                                  <tr style={{ background: '#ffffff', fontWeight: 900, height: '17px' }}>
                                    <th style={{ borderBottom: bd, borderRight: bd, padding: '1px 2px', width: '36%', fontFamily: FONT_SERIF, fontSize: '7.5px', color: '#000000' }}>TRIMESTRES</th>
                                    <th style={{ borderBottom: bd, borderRight: bd, padding: '1px 2px', width: '36%', fontFamily: FONT_SERIF, fontSize: '7.5px', color: '#000000' }}>INSTITUTEUR (TRICE)</th>
                                    <th style={{ borderBottom: bd, padding: '1px 2px', width: '28%', fontFamily: FONT_SERIF, fontSize: '7.5px', color: '#000000' }}>PARENT</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  <tr style={{ height: '17px', background: '#ffffff' }}>
                                    <td style={{ borderBottom: bd, borderRight: bd, padding: '1px 4px', fontWeight: 700, fontSize: '7px', fontFamily: FONT_SERIF, color: '#000000', textAlign: 'left' }}>1<sup>er</sup> TRIMESTRE</td>
                                    <td style={{ borderBottom: bd, borderRight: bd, height: '17px' }}></td>
                                    <td style={{ borderBottom: bd }}></td>
                                  </tr>
                                  <tr style={{ height: '16px', background: '#ffffff' }}>
                                    <td style={{ borderBottom: bd, borderRight: bd, padding: '1px 4px', fontWeight: 700, fontSize: '7px', fontFamily: FONT_SERIF, color: '#000000', textAlign: 'left' }}>2<sup>e</sup> TRIMESTRE</td>
                                    <td style={{ borderBottom: bd, borderRight: bd, height: '16px' }}></td>
                                    <td style={{ borderBottom: bd }}></td>
                                  </tr>
                                  <tr style={{ height: '16px', background: '#ffffff' }}>
                                    <td style={{ borderRight: bd, padding: '1px 4px', fontWeight: 700, fontSize: '7px', fontFamily: FONT_SERIF, color: '#000000', textAlign: 'left' }}>3<sup>e</sup> TRIMESTRE</td>
                                    <td style={{ borderRight: bd, height: '16px' }}></td>
                                    <td></td>
                                  </tr>
                                </tbody>
                              </table>
                            </div>
                          </div>

                          {/* Colonne Droite (52%) : Bloc unifié ouvert relié sans séparateur avec la ligne de signature */}
                          <div
                            style={{
                              width: '52%',
                              display: 'flex',
                              flexDirection: 'column',
                              justifyContent: 'flex-start',
                              alignItems: 'center',
                              textAlign: 'center',
                              color: '#000000',
                              background: '#ffffff',
                            }}
                          >
                            {/* Ligne Date : parfaitement alignée au même niveau / axe central que Sceau et Directeur */}
                            <div
                              style={{
                                height: '18px',
                                width: '100%',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                textAlign: 'center',
                                fontSize: '9px',
                                fontFamily: FONT_SERIF,
                                color: '#000000',
                                letterSpacing: '0.2px',
                                background: '#ffffff',
                              }}
                            >
                              Fait à.................................................., le ........./........./20.....
                            </div>

                            {/* Bloc Sceau et Directeur unifié (aligné au même niveau que la date) */}
                            <div style={{ textAlign: 'center', marginTop: '6px', width: '100%' }}>
                              <div style={{ fontWeight: 900, fontSize: '10px', fontFamily: FONT_SERIF, color: '#000000', letterSpacing: '0.3px' }}>
                                Sceau de l'Ecole
                              </div>
                              <div style={{ fontWeight: 900, fontSize: '10px', fontFamily: FONT_SERIF, marginTop: '3px', color: '#000000', letterSpacing: '0.3px' }}>
                                Le (la) Directeur (trice)
                              </div>
                            </div>

                            {/* Grand espace blanc ouvert pour l'apposition du cachet et de la signature */}
                            <div style={{ flex: 1, minHeight: '38px', width: '100%' }}></div>
                          </div>
                        </div>

                        {/* ═══════════════════════════════════════════════════════════════
                           5. CONTENEUR INFÉRIEUR AVEC FILIGRANE GUILLOCHIS GLOBAL
                           Englobe dès la LÉGENDE jusqu'au BANDEAU LÉGAL d'interdiction
                           (Conforme demande utilisateur : le filigrane commence de l'interdiction jusqu'aux légendes)
                           ═══════════════════════════════════════════════════════════════ */}
                        <div style={{ position: 'relative', borderTop: bdHeavy, overflow: 'hidden' }}>
                          {/* Filigrane Guillochis sur toute la zone inférieure (opacité 0.18) */}
                          <div
                            className="bulletin-guillochis-footer-bg"
                            style={{
                              position: 'absolute',
                              inset: 0,
                              pointerEvents: 'none',
                              zIndex: 0,
                              overflow: 'hidden',
                            }}
                          >
                            <img
                              src={GUILLOCHIS_WATERMARK_PNG_BASE64}
                              alt=""
                              style={{
                                position: 'absolute',
                                top: 0,
                                left: 0,
                                width: '100%',
                                height: '100%',
                                objectFit: 'cover',
                                opacity: 0.18,
                                pointerEvents: 'none',
                                display: 'block',
                              }}
                            />
                          </div>

                          {/* A. TABLEAU DE LA LÉGENDE (Pourcentages, Qualité, Couleurs) */}
                          <div style={{ position: 'relative', zIndex: 1 }}>
                            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'center', fontSize: '8px', background: 'transparent' }}>
                              <colgroup>
                                <col style={{ width: '17.28%' }} />
                                <col style={{ width: '30.72%' }} />
                                <col style={{ width: '10.4%' }} />
                                <col style={{ width: '10.4%' }} />
                                <col style={{ width: '10.4%' }} />
                                <col style={{ width: '10.4%' }} />
                                <col style={{ width: '10.4%' }} />
                              </colgroup>
                              <tbody>
                                <tr style={{ height: '15.5px' }}>
                                  <td
                                    rowSpan={3}
                                    style={{
                                      borderRight: bd,
                                      borderBottom: bd,
                                      fontWeight: 900,
                                      fontSize: '9px',
                                      verticalAlign: 'middle',
                                      fontFamily: FONT_SERIF,
                                      background: 'transparent',
                                      letterSpacing: '0.5px',
                                      color: '#000000',
                                    }}
                                  >
                                    LEGENDE
                                  </td>
                                  <td style={{ borderRight: bdHeavy, borderBottom: bd, padding: '2px 6px', fontWeight: 700, textAlign: 'left', fontFamily: FONT_SERIF, color: '#000000', background: 'transparent' }}>
                                    Pourcentages
                                  </td>
                                  <td style={{ borderRight: bd, borderBottom: bd, padding: '1px 4px', fontWeight: 700, fontFamily: FONT_SERIF, fontSize: '8.5px', color: '#000000', background: 'transparent' }}>100-80</td>
                                  <td style={{ borderRight: bd, borderBottom: bd, padding: '1px 4px', fontWeight: 700, fontFamily: FONT_SERIF, fontSize: '8.5px', color: '#000000', background: 'transparent' }}>79-60</td>
                                  <td style={{ borderRight: bd, borderBottom: bd, padding: '1px 4px', fontWeight: 700, fontFamily: FONT_SERIF, fontSize: '8.5px', color: '#000000', background: 'transparent' }}>59-50</td>
                                  <td style={{ borderRight: bd, borderBottom: bd, padding: '1px 4px', fontWeight: 700, fontFamily: FONT_SERIF, fontSize: '8.5px', color: '#000000', background: 'transparent' }}>49-40</td>
                                  <td style={{ borderBottom: bd, padding: '1px 4px', fontWeight: 700, fontFamily: FONT_SERIF, fontSize: '8.5px', color: '#000000', background: 'transparent' }}>39-0</td>
                                </tr>
                                <tr style={{ height: '15.5px' }}>
                                  <td style={{ borderRight: bdHeavy, borderBottom: bd, padding: '2px 6px', fontWeight: 700, textAlign: 'left', fontFamily: FONT_SERIF, color: '#000000', background: 'transparent' }}>
                                    Qualité
                                  </td>
                                  <td style={{ borderRight: bd, borderBottom: bd, padding: '1px 4px', fontWeight: 900, fontFamily: FONT_SERIF, fontSize: '9px', color: '#000000', background: 'transparent' }}>E</td>
                                  <td style={{ borderRight: bd, borderBottom: bd, padding: '1px 4px', fontWeight: 900, fontFamily: FONT_SERIF, fontSize: '9px', color: '#000000', background: 'transparent' }}>TB</td>
                                  <td style={{ borderRight: bd, borderBottom: bd, padding: '1px 4px', fontWeight: 900, fontFamily: FONT_SERIF, fontSize: '9px', color: '#000000', background: 'transparent' }}>B</td>
                                  <td style={{ borderRight: bd, borderBottom: bd, padding: '1px 4px', fontWeight: 900, fontFamily: FONT_SERIF, fontSize: '9px', color: '#000000', background: 'transparent' }}>AB</td>
                                  <td style={{ borderBottom: bd, padding: '1px 4px', fontWeight: 900, fontFamily: FONT_SERIF, fontSize: '9px', color: '#dc2626', background: 'transparent' }}>M</td>
                                </tr>
                                <tr style={{ height: '15.5px' }}>
                                  <td style={{ borderRight: bdHeavy, padding: '2px 6px', fontWeight: 700, textAlign: 'left', fontFamily: FONT_SERIF, color: '#000000', background: 'transparent' }}>
                                    Couleurs
                                  </td>
                                  <td style={{ borderRight: bd, padding: '1px 4px', fontWeight: 900, color: '#000000', fontFamily: FONT_SERIF, fontSize: '8px', background: 'rgba(254, 240, 138, 0.35)' }}>JAUNE</td>
                                  <td style={{ borderRight: bd, padding: '1px 4px', fontWeight: 900, color: '#000000', fontFamily: FONT_SERIF, fontSize: '8px', background: 'rgba(191, 219, 254, 0.35)' }}>BLEU</td>
                                  <td style={{ borderRight: bd, padding: '1px 4px', fontWeight: 900, color: '#000000', fontFamily: FONT_SERIF, fontSize: '8px', background: 'rgba(187, 247, 208, 0.35)' }}>VERT</td>
                                  <td style={{ borderRight: bd, padding: '1px 4px', fontWeight: 900, color: '#000000', fontFamily: FONT_SERIF, fontSize: '8px', background: 'rgba(226, 232, 240, 0.35)' }}>NOIR</td>
                                  <td style={{ padding: '1px 4px', fontWeight: 900, color: '#991b1b', fontFamily: FONT_SERIF, fontSize: '8px', background: 'rgba(254, 202, 202, 0.35)' }}>ROUGE</td>
                                </tr>
                              </tbody>
                            </table>
                          </div>

                          {/* B. SECTION OBSERVATIONS & PIED DE BULLETIN */}
                          <div style={{ position: 'relative', zIndex: 1, display: 'grid', gridTemplateColumns: '1.15fr 1fr', borderTop: bdHeavy, minHeight: '44px', color: '#000000' }}>
                            {/* Bloc Gauche : Observations & Mentions légales */}
                            <div style={{ borderRight: bdHeavy, padding: '3px 8px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', background: 'transparent', color: '#000000' }}>
                              <div style={{ fontWeight: 900, fontSize: '8.5px', fontFamily: FONT_SERIF, color: '#000000' }}>
                                Observations :
                              </div>
                              <div style={{ fontSize: '7px', lineHeight: 1.25, color: '#000000', marginTop: '6px' }}>
                                <div>(1) Biffer la mention inutile</div>
                                <div style={{ fontWeight: 600 }}>Note importante : le bulletin est sans valeur s'il est raturé ou surchargé.</div>
                              </div>
                            </div>

                            {/* Bloc Droit : Sceau / Directeur & Référence IGE/PS.001 reliés */}
                            <div style={{ padding: '3px 8px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', background: 'transparent', color: '#000000' }}>
                              <div style={{ display: 'flex', justifyContent: 'space-around', alignItems: 'flex-start', paddingTop: '2px' }}>
                                <div style={{ fontWeight: 900, fontSize: '9px', fontFamily: FONT_SERIF, color: '#000000' }}>Sceau de l'Ecole</div>
                                <div style={{ fontWeight: 900, fontSize: '9px', fontFamily: FONT_SERIF, color: '#000000' }}>Le (la) Directeur (trice)</div>
                              </div>
                              <div style={{ textAlign: 'right', fontStyle: 'italic', fontWeight: 900, fontSize: '8.5px', fontFamily: FONT_SERIF, paddingRight: '4px', color: '#000000' }}>
                                IGE/PS.001
                              </div>
                            </div>
                          </div>

                          {/* C. BANDEAU INFÉRIEUR LÉGAL AVEC FILIGRANE */}
                          <div
                            style={{
                              position: 'relative',
                              zIndex: 1,
                              borderTop: bdHeavy,
                              textAlign: 'center',
                              fontStyle: 'italic',
                              fontWeight: 900,
                              fontSize: '7.5px',
                              lineHeight: 1.2,
                              padding: '2px 0',
                              letterSpacing: '0.2px',
                              background: 'transparent',
                              fontFamily: FONT_SERIF,
                              color: '#000000',
                            }}
                          >
                            Interdiction formelle de reproduire ce bulletin sous peine des sanctions prévues par la loi.
                          </div>
                        </div>
                      </div>
                    );
                  })()
                ) : effectiveTemplate === 'PRIMAIRE' ? (
                  /* ═══════════════════════════════════════════════════════════════════
                     GABARIT OFFICIEL — BULLETIN DE L'ÉLÈVE DEGRÉ ÉLÉMENTAIRE (IGE/P.S/004)
                     1ère & 2ème Année Primaire (Modèle Officiel EPST RDC)
                     ═══════════════════════════════════════════════════════════════════ */
                  (() => {
                    if (!primaryData) return null;
                    const bd = '1px solid #000000';
                    const bdHeavy = '1.5px solid #000000';
                    const { branchRows, subLanguesCongolaises, subFrancais, subMathScTechno, subSocialEnv, subArts, subDevPerso, globalTotals, pct } = primaryData;

                    // Polices de caractères officielles EPST (Agency FB & Rockwell / Serif)
                    const FONT_AGENCY = "'Agency FB', 'AgencyFB', sans-serif";
                    const FONT_ROCKWELL = "'Rockwell', 'Georgia', 'Times New Roman', serif";
                    const FONT_SERIF = '"Times New Roman", Times, Georgia, serif';
                    const FONT_GOTHIC = FONT_AGENCY;

                    // Styles de cellules spécifiques (confinement strict anti-débordement + rendu fidèle au modèle officiel)
                    const cellP: React.CSSProperties = {
                      border: bd,
                      padding: '1px 1px',
                      textAlign: 'center',
                      fontSize: '7.8px',
                      fontFamily: FONT_SERIF,
                      lineHeight: 1.1,
                      height: '13.5px',
                      background: 'transparent',
                      overflow: 'hidden',
                      whiteSpace: 'nowrap',
                      textOverflow: 'clip',
                      boxSizing: 'border-box',
                      maxWidth: 0,
                      fontVariantNumeric: 'tabular-nums',
                    };
                    const cellPLeft: React.CSSProperties = {
                      ...cellP,
                      textAlign: 'left',
                      paddingLeft: '4px',
                      paddingRight: '2px',
                      fontSize: '7.8px',
                      fontFamily: FONT_SERIF,
                      textOverflow: 'ellipsis',
                    };
                    const cellPBold: React.CSSProperties = {
                      ...cellP,
                      fontWeight: 700,
                    };
                    const cellPMax: React.CSSProperties = {
                      ...cellP,
                      fontWeight: 400,
                      fontFamily: FONT_SERIF,
                    };
                    const cellPSubTotal: React.CSSProperties = {
                      ...cellP,
                      fontWeight: 700,
                      fontFamily: FONT_SERIF,
                      background: 'transparent',
                    };
                    const cellPct: React.CSSProperties = {
                      ...cellP,
                      fontWeight: 700,
                      fontSize: '6.7px',
                      letterSpacing: '-0.3px',
                      padding: '0 0.5px',
                      height: '15px',
                    };
                    const cellEval: React.CSSProperties = {
                      ...cellP,
                      fontSize: '7.2px',
                      letterSpacing: '-0.2px',
                      padding: '0 0.5px',
                      height: '15px',
                    };
                    const cellHeaderGothic: React.CSSProperties = {
                      ...cellP,
                      fontFamily: FONT_AGENCY,
                      fontWeight: 900,
                      fontSize: '6.8px',
                      color: '#000000',
                      background: '#ffffff',
                      padding: '1px 0',
                      lineHeight: 1.05,
                    };

                    // Formateurs compacts anti-débordement pour les cellules du bulletin
                    const formatScoreCell = (val: number | undefined | null): string => {
                      if (val === undefined || val === null || isNaN(val)) return '';
                      const rounded = Math.round(val * 10) / 10;
                      return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
                    };

                    const formatPctCell = (val: number | null): string => {
                      if (val === null || val === undefined || isNaN(val)) return '';
                      const rounded = Math.round(val * 10) / 10;
                      return `${Number.isInteger(rounded) ? rounded : rounded.toFixed(1)}%`;
                    };

                    const formatMentionCode = (val: string | undefined | null): string => {
                      if (!val) return '';
                      const clean = String(val).trim();
                      if (clean.length <= 3) return clean;
                      const low = clean.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
                      if (low.includes('excel')) return 'E';
                      if (low.includes('tres bien') || low === 'tb') return 'TB';
                      if (low.includes('assez bien') || low === 'ab') return 'AB';
                      if (low.includes('bien')) return 'B';
                      if (low.includes('mediocre')) return 'M';
                      if (low.includes('mauvais')) return 'Ma';
                      return clean.slice(0, 3);
                    };

                    const renderBranchLabel = (label: string) => {
                      if (label.endsWith('(1)')) {
                        const base = label.slice(0, -3).trimEnd();
                        return (
                          <>
                            {base}{' '}
                            <sup style={{ fontSize: '5.8px' }}>(1)</sup>
                          </>
                        );
                      }
                      return label;
                    };

                    // Helper pour colorer en rouge (#dc2626) les points / pourcentages en échec (< 50%)
                    const getScoreStyle = (score: number | undefined | null, max: number, baseStyle: React.CSSProperties, isPct = false): React.CSSProperties => {
                      if (score === undefined || score === null || isNaN(score) || !max || max <= 0) return baseStyle;
                      const isFail = isPct ? score < 50 : score < max / 2;
                      if (!isFail) return baseStyle;
                      return {
                        ...baseStyle,
                        color: '#dc2626',
                        fontWeight: 800,
                      };
                    };

                    const renderPrimaryRow = (r: (typeof branchRows)[0]) => (
                      <tr key={r.key}>
                        <td style={cellPLeft} title={r.nom}>{renderBranchLabel(r.nom)}</td>
                        <td style={cellPMax}>{r.maxPer}</td>
                        <td style={getScoreStyle(r.p1, r.maxPer, cellP)}>{formatScoreCell(r.p1)}</td>
                        <td style={getScoreStyle(r.p2, r.maxPer, cellP)}>{formatScoreCell(r.p2)}</td>
                        <td style={cellPMax}>{r.maxEx}</td>
                        <td style={getScoreStyle(r.ex1, r.maxEx, cellP)}>{formatScoreCell(r.ex1)}</td>
                        <td style={cellPMax}>{r.maxTrim}</td>
                        <td style={getScoreStyle(r.ptsTrim1, r.maxTrim, cellPBold)}>{formatScoreCell(r.ptsTrim1)}</td>
                        <td style={getScoreStyle(r.p3, r.maxPer, cellP)}>{formatScoreCell(r.p3)}</td>
                        <td style={getScoreStyle(r.p4, r.maxPer, cellP)}>{formatScoreCell(r.p4)}</td>
                        <td style={cellPMax}>{r.maxEx}</td>
                        <td style={getScoreStyle(r.ex2, r.maxEx, cellP)}>{formatScoreCell(r.ex2)}</td>
                        <td style={cellPMax}>{r.maxTrim}</td>
                        <td style={getScoreStyle(r.ptsTrim2, r.maxTrim, cellPBold)}>{formatScoreCell(r.ptsTrim2)}</td>
                        <td style={getScoreStyle(r.p5, r.maxPer, cellP)}>{formatScoreCell(r.p5)}</td>
                        <td style={getScoreStyle(r.p6, r.maxPer, cellP)}>{formatScoreCell(r.p6)}</td>
                        <td style={cellPMax}>{r.maxEx}</td>
                        <td style={getScoreStyle(r.ex3, r.maxEx, cellP)}>{formatScoreCell(r.ex3)}</td>
                        <td style={cellPMax}>{r.maxTrim}</td>
                        <td style={getScoreStyle(r.ptsTrim3, r.maxTrim, cellPBold)}>{formatScoreCell(r.ptsTrim3)}</td>
                        <td style={cellPMax}>{r.maxAnnuel}</td>
                        <td style={getScoreStyle(r.ptsTotal, r.maxAnnuel, cellPBold)}>{formatScoreCell(r.ptsTotal)}</td>
                      </tr>
                    );

                    const renderSubTotalRow = (label: string, sub: typeof subLanguesCongolaises) => (
                      <tr style={{ background: 'transparent' }}>
                        <td style={{ ...cellPLeft, fontWeight: 700 }}>{label}</td>
                        <td style={cellPSubTotal}>{sub.maxPer}</td>
                        <td style={getScoreStyle(sub.p1, sub.maxPer, cellPSubTotal)}>{formatScoreCell(sub.p1)}</td>
                        <td style={getScoreStyle(sub.p2, sub.maxPer, cellPSubTotal)}>{formatScoreCell(sub.p2)}</td>
                        <td style={cellPSubTotal}>{sub.maxEx}</td>
                        <td style={getScoreStyle(sub.ex1, sub.maxEx, cellPSubTotal)}>{formatScoreCell(sub.ex1)}</td>
                        <td style={cellPSubTotal}>{sub.maxTrim}</td>
                        <td style={getScoreStyle(sub.ptsTrim1, sub.maxTrim, { ...cellPSubTotal, fontWeight: 900 })}>{formatScoreCell(sub.ptsTrim1)}</td>
                        <td style={getScoreStyle(sub.p3, sub.maxPer, cellPSubTotal)}>{formatScoreCell(sub.p3)}</td>
                        <td style={getScoreStyle(sub.p4, sub.maxPer, cellPSubTotal)}>{formatScoreCell(sub.p4)}</td>
                        <td style={cellPSubTotal}>{sub.maxEx}</td>
                        <td style={getScoreStyle(sub.ex2, sub.maxEx, cellPSubTotal)}>{formatScoreCell(sub.ex2)}</td>
                        <td style={cellPSubTotal}>{sub.maxTrim}</td>
                        <td style={getScoreStyle(sub.ptsTrim2, sub.maxTrim, { ...cellPSubTotal, fontWeight: 900 })}>{formatScoreCell(sub.ptsTrim2)}</td>
                        <td style={getScoreStyle(sub.p5, sub.maxPer, cellPSubTotal)}>{formatScoreCell(sub.p5)}</td>
                        <td style={getScoreStyle(sub.p6, sub.maxPer, cellPSubTotal)}>{formatScoreCell(sub.p6)}</td>
                        <td style={cellPSubTotal}>{sub.maxEx}</td>
                        <td style={getScoreStyle(sub.ex3, sub.maxEx, cellPSubTotal)}>{formatScoreCell(sub.ex3)}</td>
                        <td style={cellPSubTotal}>{sub.maxTrim}</td>
                        <td style={getScoreStyle(sub.ptsTrim3, sub.maxTrim, { ...cellPSubTotal, fontWeight: 900 })}>{formatScoreCell(sub.ptsTrim3)}</td>
                        <td style={cellPSubTotal}>{sub.maxAnnuel}</td>
                        <td style={getScoreStyle(sub.ptsTotal, sub.maxAnnuel, { ...cellPSubTotal, fontWeight: 900 })}>{formatScoreCell(sub.ptsTotal)}</td>
                      </tr>
                    );

                    // Hachures officielles noir et blanc vertical encadrées (exactement conformes au modèle officiel)
                    const hatchedStyle: React.CSSProperties = {
                      border: bd,
                      padding: '2px 2px',
                      backgroundColor: '#ffffff',
                      backgroundImage: 'repeating-linear-gradient(90deg, #000000 0px, #000000 1.6px, #ffffff 1.6px, #ffffff 3.2px)',
                      backgroundClip: 'content-box',
                      boxSizing: 'border-box',
                    };

                    // Décision délibération
                    const isAdmis = deliberationResult?.decision === 'ADMIS' || deliberationResult?.decision === 'ADMIS_DISTINCTION';
                    const isDouble = deliberationResult?.decision === 'REDOUBLEMENT';

                    // Degré primaire avec exposants fidèles au bulletin officiel
                    const degreTitle = (() => {
                      const cName = (currentClass?.nom || '').toLowerCase();
                      if (cName.includes('3') || cName.includes('4') || cName.includes('moyen')) {
                        return (
                          <span>
                            BULLETIN DE L'ELEVE DEGRE MOYEN (3<sup>e</sup>, 4<sup>e</sup> ANNEE) <sup>(1)</sup>
                          </span>
                        );
                      }
                      if (cName.includes('5') || cName.includes('6') || cName.includes('terminal')) {
                        return (
                          <span>
                            BULLETIN DE L'ELEVE DEGRE TERMINAL (5<sup>e</sup>, 6<sup>e</sup> ANNEE) <sup>(1)</sup>
                          </span>
                        );
                      }
                      return (
                        <span>
                          BULLETIN DE L'ELEVE DEGRE ELEMENTAIRE (1<sup>ère</sup>, 2<sup>e</sup> ANNEE) <sup>(1)</sup>
                        </span>
                      );
                    })();

                    // Numéro d'identification national réel de l'élève (sans génération automatique)
                    const officialNationalId = (((student as any).idNational || (student as any).matriculeNational || '') as string)
    .replace(/[^A-Za-z0-9]/g, '')
    .toUpperCase();

                    return (
                      <div
                        style={{
                          position: 'relative',
                          border: '2px solid #000000',
                          background: '#ffffff',
                          color: '#000000',
                          fontFamily: FONT_SERIF,
                          overflow: 'hidden',
                        }}
                      >
                        {/* ── EN-TÊTE SUPÉRIEUR SÉCURISÉ AVEC FILIGRANE GUILLOCHIS (2 PREMIÈRES LIGNES) ── */}
                        <div style={{ position: 'relative', borderBottom: bdHeavy, overflow: 'hidden' }}>
                          {/* Filigrane Guillochis uniquement sur les 2 premières lignes */}
                          <div
                            className="bulletin-guillochis-header-bg"
                            style={{
                              position: 'absolute',
                              inset: 0,
                              pointerEvents: 'none',
                              zIndex: 0,
                              overflow: 'hidden',
                            }}
                          >
                            <img
                              src={GUILLOCHIS_WATERMARK_PNG_BASE64}
                              alt=""
                              style={{
                                position: 'absolute',
                                top: '50%',
                                left: '50%',
                                transform: 'translate(-50%, -50%)',
                                width: '100%',
                                height: '100%',
                                objectFit: 'fill',
                                opacity: 0.44,
                                pointerEvents: 'none',
                                display: 'block',
                              }}
                            />
                          </div>

                          {/* Ligne 1 : Drapeau RDC (sans bordure) + Titre agrandi + Sceau officiel agrandi */}
                          <div style={{ position: 'relative', zIndex: 1, display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '6px 14px', borderBottom: '1.5px solid #000000' }}>
                            <img
                              src={FLAG_RDC_BASE64}
                              alt="Drapeau RDC"
                              style={{ height: '44px', width: '68px', objectFit: 'cover', border: 'none', flexShrink: 0 }}
                            />
                            <div style={{ textAlign: 'center', fontWeight: 900, lineHeight: 1.25, flex: 1, fontFamily: FONT_SERIF, padding: '0 8px' }}>
                              <div style={{ fontSize: '14px', letterSpacing: '0.6px' }}>REPUBLIQUE DEMOCRATIQUE DU CONGO</div>
                              <div style={{ fontSize: '11.5px', letterSpacing: '0.4px', marginTop: '2px' }}>MINISTERE DE L'EDUCATION NATIONALE</div>
                              <div style={{ fontSize: '11.5px', letterSpacing: '0.4px', marginTop: '2px' }}>ET NOUVELLE CITOYENNETE</div>
                            </div>
                            <img
                              src={LOGO_EPST_RDC_BASE64}
                              alt="Sceau officiel"
                              style={{ height: '54px', width: '54px', objectFit: 'contain', flexShrink: 0 }}
                            />
                          </div>

                          {/* Ligne 2 : N° ID. aéré avec 24 cases réelles et marges gauche/droite généreuses */}
                          <div style={{ position: 'relative', zIndex: 1, display: 'flex', alignItems: 'center', padding: '6px 36px', minHeight: '28px' }}>
                            <span style={{ fontWeight: 900, fontSize: '11px', flexShrink: 0, marginRight: '18px', fontFamily: FONT_SERIF, letterSpacing: '0.5px' }}>
                              N° ID.
                            </span>
                            <div style={{ display: 'flex', flex: 1, height: '21px', border: '1px solid #000000', marginRight: '18px', background: 'transparent' }}>
                              {Array.from({ length: 24 }).map((_, i) => (
                                <span
                                  key={i}
                                  style={{
                                    flex: 1,
                                    height: '100%',
                                    borderRight: i < 23 ? '1px solid #000000' : 'none',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    fontSize: '9.5px',
                                    fontWeight: 700,
                                    fontFamily: 'monospace',
                                    lineHeight: '21px',
                                    background: 'transparent',
                                  }}
                                >
                                  {officialNationalId[i] || '\u00A0'}
                                </span>
                              ))}
                            </div>
                          </div>
                        </div>

                        {/* ── GRILLE D'IDENTIFICATION ÉCOLE & ÉLÈVE (2 COLONNES AÉRÉES) ─────── */}
                        <div style={{ position: 'relative', zIndex: 1, display: 'grid', gridTemplateColumns: '1.15fr 1fr', borderBottom: bdHeavy, fontSize: '9px', lineHeight: 1.6 }}>
                          {/* Colonne Gauche : Établissement */}
                          <div style={{ padding: '6px 12px', borderRight: bdHeavy, display: 'flex', flexDirection: 'column', gap: '3px' }}>
                            <div>
                              <b>PROVINCE EDUCATIONNELLE :</b> <span style={{ textTransform: 'uppercase' }}>{schoolProvince}</span>
                            </div>
                            <div>
                              <b>VILLE :</b> <span style={{ textTransform: 'uppercase' }}>{schoolVille}</span>
                            </div>
                            <div>
                              <b>COMMUNE / TER. (1) :</b> <span style={{ textTransform: 'uppercase' }}>{schoolCommune}</span>
                            </div>
                            <div>
                              <b>ECOLE :</b> <strong style={{ textTransform: 'uppercase' }}>{schoolName}</strong>
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '2px' }}>
                              <b>CODE :</b>
                              <div style={{ display: 'inline-flex', border: '1px solid #000000', height: '16px' }}>
                                {Array.from({ length: 10 }).map((_, i) => {
                                  const chars = schoolCodeDigits.padEnd(10, ' ').slice(0, 10);
                                  return (
                                    <span
                                      key={i}
                                      style={{
                                        width: '16px',
                                        height: '100%',
                                        borderRight: i < 9 ? '1px solid #000000' : 'none',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        fontSize: '8.5px',
                                        fontWeight: 700,
                                        fontFamily: 'monospace',
                                        lineHeight: '16px',
                                      }}
                                    >
                                      {chars[i] === ' ' ? '\u00A0' : chars[i]}
                                    </span>
                                  );
                                })}
                              </div>
                            </div>
                          </div>

                          {/* Colonne Droite : Élève */}
                          <div style={{ padding: '6px 12px', display: 'flex', flexDirection: 'column', gap: '3px' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                              <div>
                                <b>ELEVE :</b> <span style={{ textTransform: 'uppercase', fontWeight: 900 }}>{student.nom} {student.postnom} {student.prenom}</span>
                              </div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                                <b>SEXE :</b> <span style={{ border: '1px solid #000', padding: '0 6px', fontWeight: 900, lineHeight: '15px', display: 'inline-block' }}>{student.sexe || '—'}</span>
                              </div>
                            </div>
                            <div>
                              <b>NE(E) A :</b> {student.lieuNaissance || '—'}&nbsp;&nbsp;&nbsp;&nbsp;<b>LE :</b> {student.dateNaissance || '—'}
                            </div>
                            <div>
                              <b>CLASSE :</b> <strong style={{ textTransform: 'uppercase' }}>{currentClass?.nom || '1ère Année Primaire'}</strong>
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '2px' }}>
                              <b>N° PERM. :</b>
                              <div style={{ display: 'inline-flex', border: '1px solid #000000', height: '16px' }}>
                                {Array.from({ length: 12 }).map((_, i) => {
                                  const chars = studentPermDigits.padEnd(12, ' ').slice(0, 12);
                                  return (
                                    <span
                                      key={i}
                                      style={{
                                        width: '16px',
                                        height: '100%',
                                        borderRight: i < 11 ? '1px solid #000000' : 'none',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        fontSize: '8.5px',
                                        fontWeight: 700,
                                        fontFamily: 'monospace',
                                        lineHeight: '16px',
                                      }}
                                    >
                                      {chars[i] === ' ' ? '\u00A0' : chars[i]}
                                    </span>
                                  );
                                })}
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* ── BANDEAU TITRE DU BULLETIN AVEC EXPOSANTS ET TITRES RAPPROCHÉS ──── */}
                        <div style={{ position: 'relative', zIndex: 1, display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '50px', padding: '5px 12px', borderBottom: bdHeavy, fontWeight: 900, fontSize: '9.5px', background: '#ffffff', fontFamily: FONT_SERIF }}>
                          <div style={{ letterSpacing: '0.3px', whiteSpace: 'nowrap' }}>{degreTitle}</div>
                          <div style={{ letterSpacing: '0.3px', whiteSpace: 'nowrap' }}>ANNEE SCOLAIRE {yearLabel}</div>
                        </div>

                        {/* ── TABLEAU OFFICIEL DES NOTES À 22 COLONNES AVEC FILIGRANE CENTRAL ── */}
                        <div style={{ position: 'relative' }}>
                          {/* Filigrane central officiel Armoirie Ministère Edu-NC RDC agrandi */}
                          <div
                            style={{
                              position: 'absolute',
                              top: '50%',
                              left: '50%',
                              transform: 'translate(-50%, -50%)',
                              width: '450px',
                              height: '450px',
                              maxWidth: '82%',
                              maxHeight: '88%',
                              opacity: 0.34,
                              pointerEvents: 'none',
                              zIndex: 0,
                            }}
                          >
                            <img
                              src={ARMOIRIE_CENTRAL_WATERMARK_BASE64}
                              alt=""
                              style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                            />
                          </div>

                          <table style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed', position: 'relative', zIndex: 1 }}>
                            <colgroup>
                              <col style={{ width: '21.0%' }} />  {/* Branches */}
                              {/* PREMIER TRIMESTRE (7 cols = 25.9%) */}
                              <col style={{ width: '3.6%' }} /> {/* MAX per */}
                              <col style={{ width: '3.5%' }} /> {/* 1ère P. */}
                              <col style={{ width: '3.5%' }} /> {/* 2e P. */}
                              <col style={{ width: '3.6%' }} /> {/* MAX EX */}
                              <col style={{ width: '3.7%' }} /> {/* PTS OBT. */}
                              <col style={{ width: '4.0%' }} /> {/* MAX TRIM. */}
                              <col style={{ width: '4.0%' }} /> {/* PTS OBT. */}
                              {/* DEUXIEME TRIMESTRE (6 cols = 22.3%) */}
                              <col style={{ width: '3.5%' }} /> {/* 3e P. */}
                              <col style={{ width: '3.5%' }} /> {/* 4e P. */}
                              <col style={{ width: '3.6%' }} /> {/* MAX EX */}
                              <col style={{ width: '3.7%' }} /> {/* PTS OBT. */}
                              <col style={{ width: '4.0%' }} /> {/* MAX TRIM. */}
                              <col style={{ width: '4.0%' }} /> {/* PTS OBT. */}
                              {/* TROISIEME TRIMESTRE (6 cols = 22.3%) */}
                              <col style={{ width: '3.5%' }} /> {/* 5e P. */}
                              <col style={{ width: '3.5%' }} /> {/* 6e P. */}
                              <col style={{ width: '3.6%' }} /> {/* MAX EX */}
                              <col style={{ width: '3.7%' }} /> {/* PTS OBT. */}
                              <col style={{ width: '4.0%' }} /> {/* MAX TRIM. */}
                              <col style={{ width: '4.0%' }} /> {/* PTS OBT. */}
                              {/* TOTAL (2 cols = 8.5%) */}
                              <col style={{ width: '4.2%' }} /> {/* MAX. */}
                              <col style={{ width: '4.3%' }} /> {/* PTS OBT. */}
                            </colgroup>
                            <thead>
                              {/* LIGNE 1 D'EN-TÊTE : TRIMESTRES (STYLE OFFICIEL VERSION B) */}
                              <tr style={{ background: '#ffffff', fontWeight: 900, color: '#000000' }}>
                                <th style={{ ...cellP, textAlign: 'center', verticalAlign: 'middle', background: '#ffffff', color: '#000000', padding: '2px 4px' }} rowSpan={2}>
                                  <div style={{ letterSpacing: '0.5px', fontFamily: FONT_AGENCY, fontWeight: 900, fontSize: '11px', color: '#000000' }}>
                                    BRANCHES
                                  </div>
                                </th>
                                <th style={{ ...cellHeaderGothic, fontSize: '8.5px', letterSpacing: '0.4px', background: '#ffffff', color: '#000000' }} colSpan={7}>PREMIER TRIMESTRE</th>
                                <th style={{ ...cellHeaderGothic, fontSize: '8.5px', letterSpacing: '0.4px', background: '#ffffff', color: '#000000' }} colSpan={6}>DEUXIEME TRIMESTRE</th>
                                <th style={{ ...cellHeaderGothic, fontSize: '8.5px', letterSpacing: '0.4px', background: '#ffffff', color: '#000000' }} colSpan={6}>TROISIEME TRIMESTRE</th>
                                <th style={{ ...cellHeaderGothic, fontSize: '8.5px', letterSpacing: '0.4px', background: '#ffffff', color: '#000000' }} colSpan={2}>TOTAL</th>
                              </tr>
                              {/* LIGNE 2 D'EN-TÊTE : SOUS-COLONNES (PETIT & CONDENSÉ AGENCY FB) */}
                              <tr style={{ background: '#ffffff', fontWeight: 900, color: '#000000' }}>
                                {/* Premier Trimestre */}
                                <th style={cellHeaderGothic}>MAX<br />per</th>
                                <th style={cellHeaderGothic}>1<sup>ère</sup>P.</th>
                                <th style={cellHeaderGothic}>2<sup>e</sup>P.</th>
                                <th style={cellHeaderGothic}>MAX<br />EX.</th>
                                <th style={cellHeaderGothic}>PTS<br />OBT.</th>
                                <th style={cellHeaderGothic}>MAX.<br />TRIM.</th>
                                <th style={cellHeaderGothic}>PTS<br />OBT.</th>
                                {/* Deuxième Trimestre */}
                                <th style={cellHeaderGothic}>3<sup>e</sup>P.</th>
                                <th style={cellHeaderGothic}>4<sup>e</sup>P.</th>
                                <th style={cellHeaderGothic}>MAX<br />EX.</th>
                                <th style={cellHeaderGothic}>PTS<br />OBT.</th>
                                <th style={cellHeaderGothic}>MAX.<br />TRIM.</th>
                                <th style={cellHeaderGothic}>PTS<br />OBT.</th>
                                {/* Troisième Trimestre */}
                                <th style={cellHeaderGothic}>5<sup>e</sup>P.</th>
                                <th style={cellHeaderGothic}>6<sup>e</sup>P.</th>
                                <th style={cellHeaderGothic}>MAX<br />EX.</th>
                                <th style={cellHeaderGothic}>PTS<br />OBT.</th>
                                <th style={cellHeaderGothic}>MAX.<br />TRIM.</th>
                                <th style={cellHeaderGothic}>PTS<br />OBT.</th>
                                {/* Total */}
                                <th style={cellHeaderGothic}>MAX.</th>
                                <th style={cellHeaderGothic}>PTS<br />OBT.</th>
                              </tr>
                            </thead>
                          <tbody>
                            {/* ── 1. DOMAINE DES LANGUES ────────────────────────────────────── */}
                            <tr style={{ background: '#ffffff', fontWeight: 900, textAlign: 'center', height: '14px' }}>
                              <td colSpan={22} style={{ border: bd, padding: '1px 0', letterSpacing: '0.4px', fontFamily: FONT_SERIF, fontWeight: 900, fontSize: '9px', color: '#000000', height: '14px' }}>
                                DOMAINE DES LANGUES
                              </td>
                            </tr>
                            {/* Catégorie : LANGUES CONGOLAISES (Bande grise pleine sans séparateur interne, en Times) */}
                            <tr style={{ background: '#cbd5e1', height: '13px' }}>
                              <td
                                colSpan={22}
                                style={{
                                  border: bd,
                                  background: '#cbd5e1',
                                  textAlign: 'left',
                                  paddingLeft: '4px',
                                  fontFamily: FONT_SERIF,
                                  fontWeight: 900,
                                  fontSize: '8.5px',
                                  letterSpacing: '0.3px',
                                  color: '#000000',
                                  height: '13px',
                                }}
                              >
                                LANGUES CONGOLAISES
                              </td>
                            </tr>
                            {/* Expression Orale & Expression Écrite */}
                            {renderPrimaryRow(branchRows.find((b) => b.key === 'lang_cg_oral')!)}
                            {renderPrimaryRow(branchRows.find((b) => b.key === 'lang_cg_ecrit')!)}
                            {/* Sous-total Langues Congolaises */}
                            {renderSubTotalRow('Sous-total', subLanguesCongolaises)}

                            {/* Catégorie : FRANÇAIS (Bande grise pleine sans séparateur interne, en Times) */}
                            <tr style={{ background: '#cbd5e1', height: '13px' }}>
                              <td
                                colSpan={22}
                                style={{
                                  border: bd,
                                  background: '#cbd5e1',
                                  textAlign: 'left',
                                  paddingLeft: '4px',
                                  fontFamily: FONT_SERIF,
                                  fontWeight: 900,
                                  fontSize: '8.5px',
                                  letterSpacing: '0.3px',
                                  color: '#000000',
                                  height: '13px',
                                }}
                              >
                                FRANÇAIS
                              </td>
                            </tr>
                            {/* Vocabulaire & Expression Orale Français */}
                            {renderPrimaryRow(branchRows.find((b) => b.key === 'fr_vocab')!)}
                            {renderPrimaryRow(branchRows.find((b) => b.key === 'fr_oral')!)}
                            {/* Sous-total Français */}
                            {renderSubTotalRow('Sous-total', subFrancais)}

                            {/* LECT. – ECRITURE EN LANGUES CONGOLAISES (Ligne unifiée avec 2 lignes de texte dans la cellule titre, sans ligne séparatrice ni bande vide au-dessus) */}
                            {(() => {
                              const r = branchRows.find((b) => b.key === 'lect_ecrit_cg')!;
                              return (
                                <tr key={r.key} style={{ height: '20px' }}>
                                  <td
                                    style={{
                                      ...cellPLeft,
                                      height: '20px',
                                      fontWeight: 900,
                                      background: '#cbd5e1',
                                      fontFamily: FONT_AGENCY,
                                      letterSpacing: '0.4px',
                                      fontSize: '7.8px',
                                      padding: '1px 4px',
                                      lineHeight: 1.15,
                                      border: bd,
                                    }}
                                  >
                                    <div>LECT. – ECRITURE EN</div>
                                    <div>LANGUES CONGOLAISES</div>
                                  </td>
                                  <td style={{ ...cellPMax, height: '20px' }}>{r.maxPer}</td>
                                  <td style={getScoreStyle(r.p1, r.maxPer, { ...cellP, height: '20px' })}>{formatScoreCell(r.p1)}</td>
                                  <td style={getScoreStyle(r.p2, r.maxPer, { ...cellP, height: '20px' })}>{formatScoreCell(r.p2)}</td>
                                  <td style={{ ...cellPMax, height: '20px' }}>{r.maxEx}</td>
                                  <td style={getScoreStyle(r.ex1, r.maxEx, { ...cellP, height: '20px' })}>{formatScoreCell(r.ex1)}</td>
                                  <td style={{ ...cellPMax, height: '20px' }}>{r.maxTrim}</td>
                                  <td style={getScoreStyle(r.ptsTrim1, r.maxTrim, { ...cellPBold, height: '20px' })}>{formatScoreCell(r.ptsTrim1)}</td>
                                  <td style={getScoreStyle(r.p3, r.maxPer, { ...cellP, height: '20px' })}>{formatScoreCell(r.p3)}</td>
                                  <td style={getScoreStyle(r.p4, r.maxPer, { ...cellP, height: '20px' })}>{formatScoreCell(r.p4)}</td>
                                  <td style={{ ...cellPMax, height: '20px' }}>{r.maxEx}</td>
                                  <td style={getScoreStyle(r.ex2, r.maxEx, { ...cellP, height: '20px' })}>{formatScoreCell(r.ex2)}</td>
                                  <td style={{ ...cellPMax, height: '20px' }}>{r.maxTrim}</td>
                                  <td style={getScoreStyle(r.ptsTrim2, r.maxTrim, { ...cellPBold, height: '20px' })}>{formatScoreCell(r.ptsTrim2)}</td>
                                  <td style={getScoreStyle(r.p5, r.maxPer, { ...cellP, height: '20px' })}>{formatScoreCell(r.p5)}</td>
                                  <td style={getScoreStyle(r.p6, r.maxPer, { ...cellP, height: '20px' })}>{formatScoreCell(r.p6)}</td>
                                  <td style={{ ...cellPMax, height: '20px' }}>{r.maxEx}</td>
                                  <td style={getScoreStyle(r.ex3, r.maxEx, { ...cellP, height: '20px' })}>{formatScoreCell(r.ex3)}</td>
                                  <td style={{ ...cellPMax, height: '20px' }}>{r.maxTrim}</td>
                                  <td style={getScoreStyle(r.ptsTrim3, r.maxTrim, { ...cellPBold, height: '20px' })}>{formatScoreCell(r.ptsTrim3)}</td>
                                  <td style={{ ...cellPMax, height: '20px' }}>{r.maxAnnuel}</td>
                                  <td style={getScoreStyle(r.ptsTotal, r.maxAnnuel, { ...cellPBold, height: '20px' })}>{formatScoreCell(r.ptsTotal)}</td>
                                </tr>
                              );
                            })()}

                            {/* ── 2. DOMAINE DES MATHÉMATIQUES, SCIENCES ET TECHNOLOGIE ───────── */}
                            <tr style={{ background: '#ffffff', fontWeight: 900, textAlign: 'center', height: '14px' }}>
                              <td colSpan={22} style={{ border: bd, padding: '1px 0', letterSpacing: '0.4px', fontFamily: FONT_SERIF, fontWeight: 900, fontSize: '9px', color: '#000000', height: '14px' }}>
                                DOMAINE DES MATHEMATIQUES, SCIENCES ET TECHNOLOGIE
                              </td>
                            </tr>
                            {/* MATHEMATIQUES (Bande grise pleine sans séparateur interne, en Times) */}
                            <tr style={{ background: '#cbd5e1', height: '13px' }}>
                              <td
                                colSpan={22}
                                style={{
                                  border: bd,
                                  background: '#cbd5e1',
                                  textAlign: 'left',
                                  paddingLeft: '4px',
                                  fontFamily: FONT_SERIF,
                                  fontWeight: 900,
                                  fontSize: '8.5px',
                                  letterSpacing: '0.3px',
                                  color: '#000000',
                                  height: '13px',
                                }}
                              >
                                MATHEMATIQUES
                              </td>
                            </tr>
                            {['math_mesures', 'math_formes', 'math_numeration', 'math_operations', 'math_problemes'].map((k) =>
                              renderPrimaryRow(branchRows.find((b) => b.key === k)!)
                            )}
                            {/* SCIENCES (Bande grise pleine sans séparateur interne, en Times) */}
                            <tr style={{ background: '#cbd5e1', height: '13px' }}>
                              <td
                                colSpan={22}
                                style={{
                                  border: bd,
                                  background: '#cbd5e1',
                                  textAlign: 'left',
                                  paddingLeft: '4px',
                                  fontFamily: FONT_SERIF,
                                  fontWeight: 900,
                                  fontSize: '8.5px',
                                  letterSpacing: '0.3px',
                                  color: '#000000',
                                  height: '13px',
                                }}
                              >
                                SCIENCES
                              </td>
                            </tr>
                            {renderPrimaryRow(branchRows.find((b) => b.key === 'sc_eveil')!)}
                            {/* TECHNOLOGIE (Bande grise pleine sans séparateur interne, en Times) */}
                            <tr style={{ background: '#cbd5e1', height: '13px' }}>
                              <td
                                colSpan={22}
                                style={{
                                  border: bd,
                                  background: '#cbd5e1',
                                  textAlign: 'left',
                                  paddingLeft: '4px',
                                  fontFamily: FONT_SERIF,
                                  fontWeight: 900,
                                  fontSize: '8.5px',
                                  letterSpacing: '0.3px',
                                  color: '#000000',
                                  height: '13px',
                                }}
                              >
                                TECHNOLOGIE
                              </td>
                            </tr>
                            {renderPrimaryRow(branchRows.find((b) => b.key === 'sc_techno')!)}
                            {/* Sous-total Math + Sciences + Technologie */}
                            {renderSubTotalRow('Sous-total', subMathScTechno)}

                            {/* ── 3. DOMAINE DE L'UNIVERS SOCIAL ET ENVIRONNEMENT ─────────────── */}
                            <tr style={{ background: '#ffffff', fontWeight: 900, textAlign: 'center', height: '14px' }}>
                              <td colSpan={22} style={{ border: bd, padding: '1px 0', letterSpacing: '0.4px', fontFamily: FONT_SERIF, fontWeight: 900, fontSize: '9px', color: '#000000', height: '14px' }}>
                                DOMAINE DE L'UNIVERS SOCIAL ET ENVIRONNEMENT
                              </td>
                            </tr>
                            {['soc_civique', 'soc_sante_env'].map((k) =>
                              renderPrimaryRow(branchRows.find((b) => b.key === k)!)
                            )}
                            {/* Sous-total Univers Social */}
                            {renderSubTotalRow('Sous-total', subSocialEnv)}

                            {/* ── 4. DOMAINE DES ARTS ───────────────────────────────────────── */}
                            <tr style={{ background: '#ffffff', fontWeight: 900, textAlign: 'center', height: '14px' }}>
                              <td colSpan={22} style={{ border: bd, padding: '1px 0', letterSpacing: '0.4px', fontFamily: FONT_SERIF, fontWeight: 900, fontSize: '9px', color: '#000000', height: '14px' }}>
                                DOMAINE DES ARTS
                              </td>
                            </tr>
                            {/* EDUCATION ARTISTIQUE (Bande grise pleine sans séparateur interne, en Times) */}
                            <tr style={{ background: '#cbd5e1', height: '13px' }}>
                              <td
                                colSpan={22}
                                style={{
                                  border: bd,
                                  background: '#cbd5e1',
                                  textAlign: 'left',
                                  paddingLeft: '4px',
                                  fontFamily: FONT_SERIF,
                                  fontWeight: 900,
                                  fontSize: '8.5px',
                                  letterSpacing: '0.3px',
                                  color: '#000000',
                                  height: '13px',
                                }}
                              >
                                EDUCATION ARTISTIQUE
                              </td>
                            </tr>
                            {['art_plastiques', 'art_dramatiques'].map((k) =>
                              renderPrimaryRow(branchRows.find((b) => b.key === k)!)
                            )}
                            {/* Sous-total Arts */}
                            {renderSubTotalRow('Sous-total', subArts)}

                            {/* ── 5. DOMAINE DU DÉVELOPPEMENT PERSONNEL ───────────────────────── */}
                            <tr style={{ background: 'transparent', fontWeight: 900, textAlign: 'center', height: '14px' }}>
                              <td colSpan={22} style={{ border: bd, borderBottom: bdHeavy, padding: '1px 0', letterSpacing: '0.4px', fontFamily: FONT_SERIF, fontWeight: 900, fontSize: '9px', color: '#000000', height: '14px', background: 'transparent' }}>
                                DOMAINE DU DEVELOPPEMENT PERSONNEL
                              </td>
                            </tr>
                            {['dev_eps', 'dev_trav_prod', 'dev_religion'].map((k) =>
                              renderPrimaryRow(branchRows.find((b) => b.key === k)!)
                            )}
                            {/* Sous-total Développement Personnel */}
                            {renderSubTotalRow('Sous-total', subDevPerso)}

                            {/* ── MAXIMA GÉNÉRAUX ────────────────────────────────────────────── */}
                            <tr style={{ background: 'transparent', fontWeight: 900, height: '15px' }}>
                              <td style={{ ...cellPLeft, fontWeight: 900, fontSize: '8.2px', height: '15px' }}>Maxima généraux</td>
                              <td style={{ ...cellPSubTotal, fontWeight: 900, height: '15px' }}>{globalTotals.maxPer}</td>
                              <td style={getScoreStyle(globalTotals.p1, globalTotals.maxPer, { ...cellPSubTotal, height: '15px' })}>{formatScoreCell(globalTotals.p1)}</td>
                              <td style={getScoreStyle(globalTotals.p2, globalTotals.maxPer, { ...cellPSubTotal, height: '15px' })}>{formatScoreCell(globalTotals.p2)}</td>
                              <td style={{ ...cellPSubTotal, fontWeight: 900, height: '15px' }}>{globalTotals.maxEx}</td>
                              <td style={getScoreStyle(globalTotals.ex1, globalTotals.maxEx, { ...cellPSubTotal, height: '15px' })}>{formatScoreCell(globalTotals.ex1)}</td>
                              <td style={{ ...cellPSubTotal, fontWeight: 900, height: '15px' }}>{globalTotals.maxTrim}</td>
                              <td style={getScoreStyle(globalTotals.ptsTrim1, globalTotals.maxTrim, { ...cellPSubTotal, fontWeight: 900, height: '15px' })}>{formatScoreCell(globalTotals.ptsTrim1)}</td>
                              <td style={getScoreStyle(globalTotals.p3, globalTotals.maxPer, { ...cellPSubTotal, height: '15px' })}>{formatScoreCell(globalTotals.p3)}</td>
                              <td style={getScoreStyle(globalTotals.p4, globalTotals.maxPer, { ...cellPSubTotal, height: '15px' })}>{formatScoreCell(globalTotals.p4)}</td>
                              <td style={{ ...cellPSubTotal, fontWeight: 900, height: '15px' }}>{globalTotals.maxEx}</td>
                              <td style={getScoreStyle(globalTotals.ex2, globalTotals.maxEx, { ...cellPSubTotal, height: '15px' })}>{formatScoreCell(globalTotals.ex2)}</td>
                              <td style={{ ...cellPSubTotal, fontWeight: 900, height: '15px' }}>{globalTotals.maxTrim}</td>
                              <td style={getScoreStyle(globalTotals.ptsTrim2, globalTotals.maxTrim, { ...cellPSubTotal, fontWeight: 900, height: '15px' })}>{formatScoreCell(globalTotals.ptsTrim2)}</td>
                              <td style={getScoreStyle(globalTotals.p5, globalTotals.maxPer, { ...cellPSubTotal, height: '15px' })}>{formatScoreCell(globalTotals.p5)}</td>
                              <td style={getScoreStyle(globalTotals.p6, globalTotals.maxPer, { ...cellPSubTotal, height: '15px' })}>{formatScoreCell(globalTotals.p6)}</td>
                              <td style={{ ...cellPSubTotal, fontWeight: 900, height: '15px' }}>{globalTotals.maxEx}</td>
                              <td style={getScoreStyle(globalTotals.ex3, globalTotals.maxEx, { ...cellPSubTotal, height: '15px' })}>{formatScoreCell(globalTotals.ex3)}</td>
                              <td style={{ ...cellPSubTotal, fontWeight: 900, height: '15px' }}>{globalTotals.maxTrim}</td>
                              <td style={getScoreStyle(globalTotals.ptsTrim3, globalTotals.maxTrim, { ...cellPSubTotal, fontWeight: 900, height: '15px' })}>{formatScoreCell(globalTotals.ptsTrim3)}</td>
                              <td style={{ ...cellPSubTotal, fontWeight: 900, height: '15px' }}>{globalTotals.maxAnnuel}</td>
                              <td style={getScoreStyle(globalTotals.ptsTotal, globalTotals.maxAnnuel, { ...cellPSubTotal, fontWeight: 900, height: '15px' })}>{formatScoreCell(globalTotals.ptsTotal)}</td>
                            </tr>

                            {/* ── LIGNES D'ÉVALUATION & CONDUITE (HACHURES VERTICALES ENCADRÉES CONFORMES AU MODÈLE) ── */}
                            {/* 1. POURCENTAGE */}
                            <tr style={{ height: '15px' }}>
                              <td style={{ ...cellPLeft, fontWeight: 900, fontSize: '7.4px', height: '15px' }}>POURCENTAGE</td>
                              <td rowSpan={7} style={hatchedStyle} />
                              <td style={getScoreStyle(pct.p1, 100, cellPct, true)}>{formatPctCell(pct.p1)}</td>
                              <td style={getScoreStyle(pct.p2, 100, cellPct, true)}>{formatPctCell(pct.p2)}</td>
                              <td rowSpan={7} style={hatchedStyle} />
                              <td style={getScoreStyle(pct.ex1, 100, cellPct, true)}>{formatPctCell(pct.ex1)}</td>
                              <td rowSpan={7} style={hatchedStyle} />
                              <td style={getScoreStyle(pct.trim1, 100, { ...cellPct, fontWeight: 900 }, true)}>{formatPctCell(pct.trim1)}</td>
                              <td style={getScoreStyle(pct.p3, 100, cellPct, true)}>{formatPctCell(pct.p3)}</td>
                              <td style={getScoreStyle(pct.p4, 100, cellPct, true)}>{formatPctCell(pct.p4)}</td>
                              <td rowSpan={7} style={hatchedStyle} />
                              <td style={getScoreStyle(pct.ex2, 100, cellPct, true)}>{formatPctCell(pct.ex2)}</td>
                              <td rowSpan={7} style={hatchedStyle} />
                              <td style={getScoreStyle(pct.trim2, 100, { ...cellPct, fontWeight: 900 }, true)}>{formatPctCell(pct.trim2)}</td>
                              <td style={getScoreStyle(pct.p5, 100, cellPct, true)}>{formatPctCell(pct.p5)}</td>
                              <td style={getScoreStyle(pct.p6, 100, cellPct, true)}>{formatPctCell(pct.p6)}</td>
                              <td rowSpan={7} style={hatchedStyle} />
                              <td style={getScoreStyle(pct.ex3, 100, cellPct, true)}>{formatPctCell(pct.ex3)}</td>
                              <td rowSpan={7} style={hatchedStyle} />
                              <td style={getScoreStyle(pct.trim3, 100, { ...cellPct, fontWeight: 900 }, true)}>{formatPctCell(pct.trim3)}</td>
                              <td rowSpan={7} style={hatchedStyle} />
                              <td style={getScoreStyle(pct.total, 100, { ...cellPct, fontWeight: 900 }, true)}>
                                {formatPctCell(pct.total)}
                              </td>
                            </tr>

                            {/* 2. PLACE */}
                            <tr style={{ height: '15px' }}>
                              <td style={{ ...cellPLeft, fontWeight: 700, fontSize: '7.4px', height: '15px' }}>PLACE</td>
                              <td style={cellEval}>{(student as any).rangP1 || ''}</td>
                              <td style={cellEval}>{(student as any).rangP2 || ''}</td>
                              <td style={cellEval}>{(student as any).rangEx1 || ''}</td>
                              <td style={{ ...cellEval, fontWeight: 700 }}>{(student as any).rangT1 || ''}</td>
                              <td style={cellEval}>{(student as any).rangP3 || ''}</td>
                              <td style={cellEval}>{(student as any).rangP4 || ''}</td>
                              <td style={cellEval}>{(student as any).rangEx2 || ''}</td>
                              <td style={{ ...cellEval, fontWeight: 700 }}>{(student as any).rangT2 || ''}</td>
                              <td style={cellEval}>{(student as any).rangP5 || ''}</td>
                              <td style={cellEval}>{(student as any).rangP6 || ''}</td>
                              <td style={cellEval}>{(student as any).rangEx3 || ''}</td>
                              <td style={{ ...cellEval, fontWeight: 700 }}>{(student as any).rangT3 || ''}</td>
                              <td style={{ ...cellEval, fontWeight: 700 }}>{(student as any).rang ? `${(student as any).rang}e` : ''}</td>
                            </tr>

                            {/* 3. NBRE D'ELEVES */}
                            {(() => {
                              const eff = currentClass?.nombreEleves || studentsList.length || '';
                              return (
                                <tr style={{ height: '15px' }}>
                                  <td style={{ ...cellPLeft, fontWeight: 700, fontSize: '7.3px', height: '15px' }}>NBRE D&apos;ELEVES</td>
                                  <td style={cellEval}>{eff || ''}</td>
                                  <td style={cellEval}>{eff || ''}</td>
                                  <td style={cellEval}>{eff || ''}</td>
                                  <td style={{ ...cellEval, fontWeight: 700 }}>{eff || ''}</td>
                                  <td style={cellEval}>{eff || ''}</td>
                                  <td style={cellEval}>{eff || ''}</td>
                                  <td style={cellEval}>{eff || ''}</td>
                                  <td style={{ ...cellEval, fontWeight: 700 }}>{eff || ''}</td>
                                  <td style={cellEval}>{eff || ''}</td>
                                  <td style={cellEval}>{eff || ''}</td>
                                  <td style={cellEval}>{eff || ''}</td>
                                  <td style={{ ...cellEval, fontWeight: 700 }}>{eff || ''}</td>
                                  <td style={{ ...cellEval, fontWeight: 700 }}>{eff || ''}</td>
                                </tr>
                              );
                            })()}

                            {/* 4. APPLICATION */}
                            <tr style={{ height: '15px' }}>
                              <td style={{ ...cellPLeft, fontWeight: 700, fontSize: '7.3px', height: '15px' }}>APPLICATION</td>
                              <td style={cellEval}>{formatMentionCode((student as any).applicationP1)}</td>
                              <td style={cellEval}>{formatMentionCode((student as any).applicationP2)}</td>
                              <td style={cellEval}>{formatMentionCode((student as any).applicationEx1)}</td>
                              <td style={{ ...cellEval, fontWeight: 700 }}>{formatMentionCode((student as any).applicationT1)}</td>
                              <td style={cellEval}>{formatMentionCode((student as any).applicationP3)}</td>
                              <td style={cellEval}>{formatMentionCode((student as any).applicationP4)}</td>
                              <td style={cellEval}>{formatMentionCode((student as any).applicationEx2)}</td>
                              <td style={{ ...cellEval, fontWeight: 700 }}>{formatMentionCode((student as any).applicationT2)}</td>
                              <td style={cellEval}>{formatMentionCode((student as any).applicationP5)}</td>
                              <td style={cellEval}>{formatMentionCode((student as any).applicationP6)}</td>
                              <td style={cellEval}>{formatMentionCode((student as any).applicationEx3)}</td>
                              <td style={{ ...cellEval, fontWeight: 700 }}>{formatMentionCode((student as any).applicationT3)}</td>
                              <td style={{ ...cellEval, fontWeight: 700 }}>{formatMentionCode((student as any).applicationTotal || (student as any).application)}</td>
                            </tr>

                            {/* 5. CONDUITE */}
                            <tr style={{ height: '15px' }}>
                              <td style={{ ...cellPLeft, fontWeight: 700, fontSize: '7.3px', height: '15px' }}>CONDUITE</td>
                              <td style={cellEval}>{formatMentionCode((student as any).conduiteP1)}</td>
                              <td style={cellEval}>{formatMentionCode((student as any).conduiteP2)}</td>
                              <td style={cellEval}>{formatMentionCode((student as any).conduiteEx1)}</td>
                              <td style={{ ...cellEval, fontWeight: 700 }}>{formatMentionCode((student as any).conduiteT1)}</td>
                              <td style={cellEval}>{formatMentionCode((student as any).conduiteP3)}</td>
                              <td style={cellEval}>{formatMentionCode((student as any).conduiteP4)}</td>
                              <td style={cellEval}>{formatMentionCode((student as any).conduiteEx2)}</td>
                              <td style={{ ...cellEval, fontWeight: 700 }}>{formatMentionCode((student as any).conduiteT2)}</td>
                              <td style={cellEval}>{formatMentionCode((student as any).conduiteP5)}</td>
                              <td style={cellEval}>{formatMentionCode((student as any).conduiteP6)}</td>
                              <td style={cellEval}>{formatMentionCode((student as any).conduiteEx3)}</td>
                              <td style={{ ...cellEval, fontWeight: 700 }}>{formatMentionCode((student as any).conduiteT3)}</td>
                              <td style={{ ...cellEval, fontWeight: 700 }}>{formatMentionCode((student as any).conduiteTotal || (student as any).conduite)}</td>
                            </tr>

                            {/* 6. SIGNAT. DE L'INST. */}
                            <tr style={{ height: '15px' }}>
                              <td style={{ ...cellPLeft, fontWeight: 700, fontSize: '6.6px', height: '15px' }}>SIGNAT. DE L&apos;INST.</td>
                              <td style={cellEval} />
                              <td style={cellEval} />
                              <td style={cellEval} />
                              <td style={cellEval} />
                              <td style={cellEval} />
                              <td style={cellEval} />
                              <td style={cellEval} />
                              <td style={cellEval} />
                              <td style={cellEval} />
                              <td style={cellEval} />
                              <td style={cellEval} />
                              <td style={cellEval} />
                              <td style={cellEval} />
                            </tr>

                            {/* 7. SIGNAT. DU RESP. */}
                            <tr style={{ height: '15px' }}>
                              <td style={{ ...cellPLeft, fontWeight: 700, fontSize: '6.6px', height: '15px' }}>SIGNAT. DU RESP.</td>
                              <td style={cellEval} />
                              <td style={cellEval} />
                              <td style={cellEval} />
                              <td style={cellEval} />
                              <td style={cellEval} />
                              <td style={cellEval} />
                              <td style={cellEval} />
                              <td style={cellEval} />
                              <td style={cellEval} />
                              <td style={cellEval} />
                              <td style={cellEval} />
                              <td style={cellEval} />
                              <td style={cellEval} />
                            </tr>
                          </tbody>
                        </table>
                      </div>

                      {/* ── PIED DE PAGE : DÉCISION DU JURY, SCEAU ET SIGNATURES AVEC FILIGRANE GUILLOCHIS ── */}
                      <div style={{ position: 'relative', borderTop: bdHeavy, overflow: 'hidden' }}>
                        {/* Filigrane Guillochis en arrière-plan du pied de page */}
                        <div
                          className="bulletin-guillochis-footer-bg"
                          style={{
                            position: 'absolute',
                            inset: 0,
                            pointerEvents: 'none',
                            zIndex: 0,
                            overflow: 'hidden',
                          }}
                        >
                          <img
                            src={GUILLOCHIS_WATERMARK_PNG_BASE64}
                            alt=""
                            style={{
                              position: 'absolute',
                              top: '50%',
                              left: '50%',
                              transform: 'translate(-50%, -50%)',
                              width: '100%',
                              height: '100%',
                              objectFit: 'fill',
                              opacity: 0.42,
                              pointerEvents: 'none',
                              display: 'block',
                            }}
                          />
                        </div>

                        <div style={{ position: 'relative', zIndex: 1, padding: '6px 14px 4px 14px', fontSize: '8.5px', lineHeight: 1.35, fontFamily: FONT_SERIF }}>
                          {/* Ligne 1 : Délibération à gauche & Fait à ... le ... à droite */}
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                            <div style={{ fontSize: '8.5px', lineHeight: 1.35 }}>
                              <div style={{ textDecoration: isDouble ? 'line-through' : 'none', fontWeight: isAdmis ? 900 : 400 }}>
                                - L'élève passe dans la classe supérieure (1)
                              </div>
                              <div style={{ textDecoration: isAdmis ? 'line-through' : 'none', fontWeight: isDouble ? 900 : 400 }}>
                                - L'élève double la classe (1)
                              </div>
                            </div>
                            <div style={{ fontSize: '8.5px', paddingRight: '8px' }}>
                              Fait à ..................................................le ......... / ........... / ................
                            </div>
                          </div>

                          {/* Ligne 2 : Signatures & Sceau centré */}
                          <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr 1.2fr', alignItems: 'flex-start', marginTop: '10px' }}>
                            {/* Gauche : Signature de l'élève */}
                            <div>
                              <div style={{ fontWeight: 900, fontSize: '9.5px' }}>Signature de l'élève</div>
                              <div style={{ height: '32px' }} />
                            </div>

                            {/* Centre : Sceau de l'École centré sans cercle ni cadre */}
                            <div style={{ textAlign: 'center' }}>
                              <div style={{ fontWeight: 900, fontSize: '9.5px', textAlign: 'center' }}>
                                Sceau de l'Ecole
                              </div>
                              <div style={{ height: '32px' }} />
                            </div>

                            {/* Droite : Chef d'Etablissement décalé vers l'intérieur, Noms & Signature alignés au centre */}
                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', paddingRight: '28px' }}>
                              <div style={{ fontWeight: 900, fontSize: '9.5px', textAlign: 'center' }}>Chef d'Etablissement</div>
                              <div style={{ fontWeight: 900, fontSize: '9px', marginTop: '8px', textAlign: 'center' }}>Noms &amp; Signature</div>
                              <div style={{ height: '24px' }} />
                            </div>
                          </div>

                          {/* Ligne 3 : (1) Biffer la mention inutile & NOTE IMPORTANTE à gauche, IGE/P.S/004 à droite (SANS LIGNE DE SÉPARATION) */}
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginTop: '2px', fontSize: '7.5px' }}>
                            <div style={{ lineHeight: 1.35 }}>
                              <div style={{ fontStyle: 'normal' }}>(1) Biffer la mention inutile.</div>
                              <div>
                                <strong style={{ fontWeight: 900 }}>NOTE IMPORTANTE :</strong> Le bulletin est sans valeur s'il est raturé ou surchargé.
                              </div>
                            </div>
                            <div style={{ fontWeight: 900, fontStyle: 'italic', fontSize: '8px', paddingRight: '6px' }}>
                              IGE/P.S/004
                            </div>
                          </div>

                          {/* Ligne 4 : Interdiction formelle centrée au tout bas */}
                          <div style={{ textAlign: 'center', fontWeight: 900, fontStyle: 'italic', fontSize: '8px', marginTop: '3px', paddingBottom: '1px' }}>
                            Interdiction formelle de reproduire ce bulletin sous peine des sanctions prévues par la loi.
                          </div>
                        </div>
                      </div>
                      </div>
                    );
                  })()
                ) : (
                  /* ═══════════════════════════════════════════════════════════════════
                     GABARIT OFFICIEL — BULLETIN PRIMAIRE, CTEB ET HUMANITÉS EPST RDC
                     ═══════════════════════════════════════════════════════════════════ */
                  <div style={{ position: 'relative', border: '2px solid #000000', background: '#ffffff', color: '#000000', overflow: 'hidden' }}>
                    {/* ── TEXTURE FILIGRANE GUILLOCHIS (IMAGE OFFICIELLE PNG EN ARRIÈRE-PLAN) ── */}
                    <div
                      className="bulletin-guillochis-bg"
                      style={{
                        position: 'absolute',
                        inset: 0,
                        pointerEvents: 'none',
                        zIndex: 0,
                        overflow: 'hidden',
                      }}
                    >
                      <img
                        src={GUILLOCHIS_WATERMARK_PNG_BASE64}
                        alt=""
                        style={{
                          position: 'absolute',
                          top: 0,
                          left: 0,
                          width: '100%',
                          height: '50%',
                          objectFit: 'cover',
                          opacity: 0.45,
                          pointerEvents: 'none',
                          display: 'block',
                        }}
                      />
                      <img
                        src={GUILLOCHIS_WATERMARK_PNG_BASE64}
                        alt=""
                        style={{
                          position: 'absolute',
                          top: '50%',
                          left: 0,
                          width: '100%',
                          height: '50%',
                          objectFit: 'cover',
                          opacity: 0.45,
                          pointerEvents: 'none',
                          display: 'block',
                        }}
                      />
                    </div>
                    {/* EN-TÊTE OFFICIEL DE LA RÉPUBLIQUE */}
                    <div style={{ position: 'relative', zIndex: 1, borderBottom: '2px solid #000000', padding: '6px 10px', background: 'transparent' }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', paddingBottom: '4px' }}>
                        <img src={FLAG_RDC_BASE64} alt="Drapeau RDC" style={{ height: '46px', width: 'auto', border: '0.5px solid #000' }} />
                        <div style={{ textAlign: 'center', fontWeight: 900, lineHeight: 1.35, flex: 1, fontFamily: 'Arial, sans-serif' }}>
                          <div style={{ fontSize: '11px', letterSpacing: '0.5px' }}>RÉPUBLIQUE DÉMOCRATIQUE DU CONGO</div>
                          <div style={{ fontSize: '10px' }}>MINISTÈRE DE L'ÉDUCATION NATIONALE ET NOUVELLE CITOYENNETÉ</div>
                          <div style={{ fontSize: '8.5px', fontWeight: 700, color: '#334155' }}>SECRETARIAT GÉNÉRAL À L'ENSEIGNEMENT PRIMAIRE, SECONDAIRE ET TECHNIQUE (EPST)</div>
                          <div style={{ fontSize: '12px', fontWeight: 900, marginTop: '2px', textTransform: 'uppercase', letterSpacing: '1px' }}>
                            {schoolName}
                          </div>
                        </div>
                        <img src={LOGO_EPST_RDC_BASE64} alt="Logo EPST RDC" style={{ height: '48px', width: 'auto' }} />
                      </div>

                      {/* CASES D'IDENTIFICATION N.ID. & PROVINCE */}
                      <div style={{ borderTop: '1.5px solid #000000', borderBottom: '1.5px solid #000000', padding: '3px 0', marginTop: '2px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <span style={{ fontWeight: 900, fontSize: '9px', width: '35px' }}>N.ID. :</span>
                          <div style={{ display: 'flex', flex: 1, gap: '1px' }}>
                            {Array.from({ length: 28 }).map((_, i) => {
                              const secNationalId = (((student as any).idNational || (student as any).matriculeNational || '') as string)
                                .replace(/[^A-Za-z0-9]/g, '')
                                .toUpperCase();
                              const chars = secNationalId.padEnd(28, ' ').slice(0, 28);
                              return (
                                <div key={i} style={{ flex: 1, height: '14px', border: '1px solid #000', textAlign: 'center', fontSize: '8px', fontWeight: 700, lineHeight: '13px' }}>
                                  {chars[i] === ' ' ? '\u00A0' : chars[i]}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      </div>

                      {/* IDENTITÉ DE L'ÉTABLISSEMENT ET DE L'ÉLÈVE */}
                      <div style={{ display: 'grid', gridTemplateColumns: '1.05fr 1.25fr', borderBottom: '1.5px solid #000000', fontSize: '9px' }}>
                        <div style={{ padding: '4px 6px', borderRight: '1px solid #000000', lineHeight: 1.4 }}>
                          <div><b>PROVINCE ÉDUCATIVE :</b> {schoolProvince}</div>
                          <div><b>SOUS-DIVISION :</b> {schoolSubDivision}</div>
                          <div><b>CODE SECOPE :</b> <strong>{schoolSecope}</strong> · <b>AGRÉMENT :</b> {schoolArrete}</div>
                          <div><b>ADRESSE :</b> {schoolAddress}</div>
                        </div>
                        <div style={{ padding: '4px 6px', lineHeight: 1.4 }}>
                          <div><b>NOM :</b> <span style={{ textTransform: 'uppercase', fontWeight: 900 }}>{student.nom}</span></div>
                          <div><b>POST-NOM &amp; PRÉNOM :</b> {student.postnom} {student.prenom} · <b>SEXE :</b> <span style={{ border: '1px solid #000', padding: '0 4px', fontWeight: 900 }}>{student.sexe || '—'}</span></div>
                          <div><b>NÉ(E) À :</b> {student.lieuNaissance || '—'}, <b>LE :</b> {student.dateNaissance || '—'}</div>
                          <div><b>CLASSE :</b> <strong>{currentClass?.nom}</strong> {optionCode && optionCode !== 'TRONC_COMMUN' ? `(${optionCode})` : ''} · <b>ANNÉE :</b> {yearLabel}</div>
                        </div>
                      </div>

                      {/* TITRE PRINCIPAL DU BULLETIN */}
                      <div style={{ padding: '3px 0', textAlign: 'center', fontWeight: 900, fontSize: '10.5px', textTransform: 'uppercase', letterSpacing: '0.5px', background: '#f8fafc' }}>
                        BULLETIN OFFICIEL DE NOTES — {cycle === 'PRIMAIRE' ? 'CYCLE PRIMAIRE' : cycle === 'SECONDAIRE_CTEB' ? 'CYCLE DE L\'ÉDUCATION DE BASE (CTEB)' : 'CYCLE DES HUMANITÉS'}
                      </div>
                    </div>

                    {/* TABLEAU DES NOTES OFFICIEL À 2 SEMESTRES */}
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '8.5px', lineHeight: 1.25 }}>
                      <thead>
                        {/* Ligne 1 des en-têtes */}
                        <tr style={{ background: '#e2e8f0', color: '#0f172a', fontWeight: 900 }}>
                          <th style={{ border: '1px solid #000', padding: '3px 2px', textAlign: 'center', width: '20px' }} rowSpan={2}>N°</th>
                          <th style={{ border: '1px solid #000', padding: '3px 4px', textAlign: 'left', minWidth: '130px' }} rowSpan={2}>BRANCHES / DISCIPLINES</th>
                          <th style={{ border: '1px solid #000', padding: '3px 2px', textAlign: 'center', width: '28px' }} rowSpan={2}>COEF</th>
                          <th style={{ border: '1px solid #000', padding: '3px 4px', textAlign: 'center' }} colSpan={4}>PREMIER SEMESTRE</th>
                          <th style={{ border: '1px solid #000', padding: '3px 4px', textAlign: 'center' }} colSpan={4}>DEUXIÈME SEMESTRE</th>
                          <th style={{ border: '1px solid #000', padding: '3px 4px', textAlign: 'center' }} colSpan={3}>RÉSULTATS ANNUELS</th>
                        </tr>
                        {/* Ligne 2 des sous-en-têtes */}
                        <tr style={{ background: '#f1f5f9', color: '#0f172a', fontWeight: 900 }}>
                          <th style={{ border: '1px solid #000', padding: '2px', textAlign: 'center', width: '26px' }}>P1</th>
                          <th style={{ border: '1px solid #000', padding: '2px', textAlign: 'center', width: '26px' }}>P2</th>
                          <th style={{ border: '1px solid #000', padding: '2px', textAlign: 'center', width: '28px' }}>EX1</th>
                          <th style={{ border: '1px solid #000', padding: '2px', textAlign: 'center', width: '32px', background: '#e2e8f0' }}>T.S1</th>
                          <th style={{ border: '1px solid #000', padding: '2px', textAlign: 'center', width: '26px' }}>P3</th>
                          <th style={{ border: '1px solid #000', padding: '2px', textAlign: 'center', width: '26px' }}>P4</th>
                          <th style={{ border: '1px solid #000', padding: '2px', textAlign: 'center', width: '28px' }}>EX2</th>
                          <th style={{ border: '1px solid #000', padding: '2px', textAlign: 'center', width: '32px', background: '#e2e8f0' }}>T.S2</th>
                          <th style={{ border: '1px solid #000', padding: '2px', textAlign: 'center', width: '36px', background: '#cbd5e1' }}>T.GE</th>
                          <th style={{ border: '1px solid #000', padding: '2px', textAlign: 'center', width: '30px' }}>%</th>
                          <th style={{ border: '1px solid #000', padding: '2px', textAlign: 'center', width: '34px' }}>MENTION</th>
                        </tr>
                        {/* Ligne 3 officielle : LIGNE DES MAXIMA GÉNÉRAUX */}
                        <tr style={{ background: '#334155', color: '#ffffff', fontWeight: 900 }}>
                          <td style={{ border: '1px solid #000', padding: '2px', textAlign: 'center' }}>*</td>
                          <td style={{ border: '1px solid #000', padding: '2px 4px', textAlign: 'left', letterSpacing: '0.5px' }}>MAXIMA DE LA BRANCHE</td>
                          <td style={{ border: '1px solid #000', padding: '2px', textAlign: 'center' }}>–</td>
                          <td style={{ border: '1px solid #000', padding: '2px', textAlign: 'center' }}>20</td>
                          <td style={{ border: '1px solid #000', padding: '2px', textAlign: 'center' }}>20</td>
                          <td style={{ border: '1px solid #000', padding: '2px', textAlign: 'center' }}>40</td>
                          <td style={{ border: '1px solid #000', padding: '2px', textAlign: 'center', background: '#1e293b' }}>80</td>
                          <td style={{ border: '1px solid #000', padding: '2px', textAlign: 'center' }}>20</td>
                          <td style={{ border: '1px solid #000', padding: '2px', textAlign: 'center' }}>20</td>
                          <td style={{ border: '1px solid #000', padding: '2px', textAlign: 'center' }}>40</td>
                          <td style={{ border: '1px solid #000', padding: '2px', textAlign: 'center', background: '#1e293b' }}>80</td>
                          <td style={{ border: '1px solid #000', padding: '2px', textAlign: 'center', background: '#0f172a' }}>160</td>
                          <td style={{ border: '1px solid #000', padding: '2px', textAlign: 'center' }}>100%</td>
                          <td style={{ border: '1px solid #000', padding: '2px', textAlign: 'center' }}>&gt;=50%</td>
                        </tr>
                      </thead>
                      <tbody>
                        {categorizedGroups.map((group) => (
                          <React.Fragment key={group.key}>
                            {/* Titre de catégorie disciplinaire */}
                            <tr style={{ background: '#e2e8f0', color: '#0f172a' }}>
                              <td
                                colSpan={14}
                                style={{ border: '1px solid #000', padding: '3px 6px', fontWeight: 900, fontSize: '8.5px', letterSpacing: '0.5px' }}
                              >
                                {group.title}
                              </td>
                            </tr>

                            {/* Disciplines du groupe */}
                            {group.rows.map((row, idx) => {
                              const rowMention = row.percent !== null ? getMention(row.percent) : null;
                              const isP1Fail = row.scores['P1'] !== undefined && row.scores['P1'] < row.maxP1 / 2;
                              const isP2Fail = row.scores['P2'] !== undefined && row.scores['P2'] < row.maxP2 / 2;
                              const isEX1Fail = row.scores['EX1'] !== undefined && row.scores['EX1'] < row.maxEX1 / 2;
                              const isS1Fail = row.s1Max > 0 && row.s1 < row.s1Max / 2;
                              const isP3Fail = row.scores['P3'] !== undefined && row.scores['P3'] < row.maxP3 / 2;
                              const isP4Fail = row.scores['P4'] !== undefined && row.scores['P4'] < row.maxP4 / 2;
                              const isEX2Fail = row.scores['EX2'] !== undefined && row.scores['EX2'] < row.maxEX2 / 2;
                              const isS2Fail = row.s2Max > 0 && row.s2 < row.s2Max / 2;
                              const isEarnedFail = row.possible > 0 && row.earned < row.possible / 2;
                              const isPctFail = row.percent !== null && row.percent < 50;

                              return (
                                <tr key={row.subject.id} style={{ background: idx % 2 === 0 ? '#ffffff' : '#f8fafc' }}>
                                  <td style={{ border: '1px solid #000', padding: '2px', textAlign: 'center' }}>{idx + 1}</td>
                                  <td style={{ border: '1px solid #000', padding: '2px 4px', fontWeight: 700 }}>{row.subject.nom}</td>
                                  <td style={{ border: '1px solid #000', padding: '2px', textAlign: 'center' }}>{row.subject.coefficient || 1}</td>
                                  <td style={{ border: '1px solid #000', padding: '2px', textAlign: 'center', color: isP1Fail ? '#dc2626' : 'inherit', fontWeight: isP1Fail ? 800 : 'inherit' }}>
                                    {row.scores['P1'] !== undefined ? row.scores['P1'] : '—'}
                                  </td>
                                  <td style={{ border: '1px solid #000', padding: '2px', textAlign: 'center', color: isP2Fail ? '#dc2626' : 'inherit', fontWeight: isP2Fail ? 800 : 'inherit' }}>
                                    {row.scores['P2'] !== undefined ? row.scores['P2'] : '—'}
                                  </td>
                                  <td style={{ border: '1px solid #000', padding: '2px', textAlign: 'center', color: isEX1Fail ? '#dc2626' : 'inherit', fontWeight: isEX1Fail ? 800 : 'inherit' }}>
                                    {row.scores['EX1'] !== undefined ? row.scores['EX1'] : '—'}
                                  </td>
                                  <td style={{ border: '1px solid #000', padding: '2px', textAlign: 'center', fontWeight: 700, background: '#f1f5f9', color: isS1Fail ? '#dc2626' : 'inherit' }}>
                                    {row.s1 > 0 ? row.s1 : (row.scores['P1'] !== undefined || row.scores['P2'] !== undefined ? row.s1 : '—')}
                                  </td>
                                  <td style={{ border: '1px solid #000', padding: '2px', textAlign: 'center', color: isP3Fail ? '#dc2626' : 'inherit', fontWeight: isP3Fail ? 800 : 'inherit' }}>
                                    {row.scores['P3'] !== undefined ? row.scores['P3'] : '—'}
                                  </td>
                                  <td style={{ border: '1px solid #000', padding: '2px', textAlign: 'center', color: isP4Fail ? '#dc2626' : 'inherit', fontWeight: isP4Fail ? 800 : 'inherit' }}>
                                    {row.scores['P4'] !== undefined ? row.scores['P4'] : '—'}
                                  </td>
                                  <td style={{ border: '1px solid #000', padding: '2px', textAlign: 'center', color: isEX2Fail ? '#dc2626' : 'inherit', fontWeight: isEX2Fail ? 800 : 'inherit' }}>
                                    {row.scores['EX2'] !== undefined ? row.scores['EX2'] : '—'}
                                  </td>
                                  <td style={{ border: '1px solid #000', padding: '2px', textAlign: 'center', fontWeight: 700, background: '#f1f5f9', color: isS2Fail ? '#dc2626' : 'inherit' }}>
                                    {row.s2 > 0 ? row.s2 : (row.scores['P3'] !== undefined || row.scores['P4'] !== undefined ? row.s2 : '—')}
                                  </td>
                                  <td style={{ border: '1px solid #000', padding: '2px', textAlign: 'center', fontWeight: 900, background: '#e2e8f0', color: isEarnedFail ? '#dc2626' : 'inherit' }}>
                                    {row.earned > 0 ? `${row.earned}` : '—'}
                                  </td>
                                  <td style={{ border: '1px solid #000', padding: '2px', textAlign: 'center', fontWeight: 700, color: isPctFail ? '#dc2626' : 'inherit' }}>
                                    {row.percent !== null ? `${row.percent.toFixed(1)}%` : '—'}
                                  </td>
                                  <td style={{ border: '1px solid #000', padding: '2px', textAlign: 'center', fontWeight: 900, color: rowMention ? rowMention.hex : 'inherit' }}>
                                    {rowMention ? rowMention.code : '—'}
                                  </td>
                                </tr>
                              );
                            })}

                            {/* Sous-total du groupe */}
                            <tr style={{ background: '#f1f5f9', fontWeight: 800 }}>
                              <td style={{ border: '1px solid #000', padding: '2px 4px', textAlign: 'right' }} colSpan={3}>
                                SOUS-TOTAL {group.title.split('(')[0].trim()}
                              </td>
                              <td style={{ border: '1px solid #000', padding: '2px', textAlign: 'center', fontWeight: 700 }}>
                                {group.rows.reduce((s, r) => s + (r.scores['P1'] || 0), 0) || '—'}
                              </td>
                              <td style={{ border: '1px solid #000', padding: '2px', textAlign: 'center', fontWeight: 700 }}>
                                {group.rows.reduce((s, r) => s + (r.scores['P2'] || 0), 0) || '—'}
                              </td>
                              <td style={{ border: '1px solid #000', padding: '2px', textAlign: 'center', fontWeight: 700 }}>
                                {group.rows.reduce((s, r) => s + (r.scores['EX1'] || 0), 0) || '—'}
                              </td>
                              <td style={{ border: '1px solid #000', padding: '2px', textAlign: 'center', fontWeight: 800, background: '#e2e8f0', color: group.s1Earned < group.s1Possible / 2 ? '#dc2626' : 'inherit' }}>
                                {group.s1Earned > 0 ? group.s1Earned : '—'}
                              </td>
                              <td style={{ border: '1px solid #000', padding: '2px', textAlign: 'center', fontWeight: 700 }}>
                                {group.rows.reduce((s, r) => s + (r.scores['P3'] || 0), 0) || '—'}
                              </td>
                              <td style={{ border: '1px solid #000', padding: '2px', textAlign: 'center', fontWeight: 700 }}>
                                {group.rows.reduce((s, r) => s + (r.scores['P4'] || 0), 0) || '—'}
                              </td>
                              <td style={{ border: '1px solid #000', padding: '2px', textAlign: 'center', fontWeight: 700 }}>
                                {group.rows.reduce((s, r) => s + (r.scores['EX2'] || 0), 0) || '—'}
                              </td>
                              <td style={{ border: '1px solid #000', padding: '2px', textAlign: 'center', fontWeight: 800, background: '#e2e8f0', color: group.s2Earned < group.s2Possible / 2 ? '#dc2626' : 'inherit' }}>
                                {group.s2Earned > 0 ? group.s2Earned : '—'}
                              </td>
                              <td style={{ border: '1px solid #000', padding: '2px', textAlign: 'center', fontWeight: 900, background: '#cbd5e1', color: group.totalEarned < group.totalPossible / 2 ? '#dc2626' : 'inherit' }}>
                                {group.totalEarned > 0 ? `${group.totalEarned} / ${group.totalPossible}` : '—'}
                              </td>
                              <td style={{ border: '1px solid #000', padding: '2px', textAlign: 'center', fontWeight: 800, color: group.percent !== null && group.percent < 50 ? '#dc2626' : 'inherit' }}>
                                {group.percent !== null ? `${group.percent.toFixed(1)}%` : '—'}
                              </td>
                              <td style={{ border: '1px solid #000', padding: '2px', textAlign: 'center', fontWeight: 900 }}>
                                {group.percent !== null ? getMention(group.percent).code : '—'}
                              </td>
                            </tr>
                          </React.Fragment>
                        ))}

                        {/* TOTAL GÉNÉRAL ANNUEL */}
                        <tr style={{ background: '#0f172a', color: '#ffffff', fontWeight: 900, fontSize: '9px' }}>
                          <td style={{ border: '1px solid #000', padding: '4px 6px', textAlign: 'right', letterSpacing: '0.5px' }} colSpan={11}>
                            TOTAL GÉNÉRAL ANNUEL
                          </td>
                          <td style={{ border: '1px solid #000', padding: '4px 2px', textAlign: 'center', background: '#1e293b', color: totalEarned < totalPossible / 2 ? '#ef4444' : '#ffffff' }}>
                            {totalPossible > 0 ? `${totalEarned} / ${totalPossible}` : '—'}
                          </td>
                          <td style={{ border: '1px solid #000', padding: '4px 2px', textAlign: 'center', fontSize: '10px', color: totalPercent < 50 ? '#ef4444' : '#ffffff' }}>
                            {totalPercent.toFixed(1)}%
                          </td>
                          <td style={{ border: '1px solid #000', padding: '4px 2px', textAlign: 'center', color: '#38bdf8' }}>
                            {mention.code}
                          </td>
                        </tr>
                      </tbody>
                    </table>

                    {/* CONDUITE, ASSIDUITÉ, DÉCISION DU JURY ET SIGNATURES */}
                    <div style={{ position: 'relative', zIndex: 1, borderTop: '2px solid #000000', padding: '6px 8px', fontSize: '9px', background: 'transparent', lineHeight: 1.35 }}>
                      {/* Ligne Conduite et Assiduité */}
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginBottom: '6px' }}>
                        {/* Conduite / Discipline */}
                        <div style={{ border: '1px solid #000000', padding: '4px' }}>
                          <div style={{ fontWeight: 900, textTransform: 'uppercase', marginBottom: '3px', borderBottom: '1px solid #000', paddingBottom: '1px' }}>
                            I. CONDUITE &amp; APPLICATION
                          </div>
                          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'center', fontSize: '8.5px' }}>
                            <thead>
                              <tr style={{ background: '#f1f5f9' }}>
                                <th style={{ border: '1px solid #000', padding: '1px' }}>P1</th>
                                <th style={{ border: '1px solid #000', padding: '1px' }}>P2</th>
                                <th style={{ border: '1px solid #000', padding: '1px' }}>P3</th>
                                <th style={{ border: '1px solid #000', padding: '1px' }}>P4</th>
                                <th style={{ border: '1px solid #000', padding: '1px', background: '#e2e8f0' }}>ANNUEL</th>
                              </tr>
                            </thead>
                            <tbody>
                              <tr>
                                <td style={{ border: '1px solid #000', padding: '2px', fontWeight: 700 }}>TB</td>
                                <td style={{ border: '1px solid #000', padding: '2px', fontWeight: 700 }}>TB</td>
                                <td style={{ border: '1px solid #000', padding: '2px', fontWeight: 700 }}>TB</td>
                                <td style={{ border: '1px solid #000', padding: '2px', fontWeight: 700 }}>TB</td>
                                <td style={{ border: '1px solid #000', padding: '2px', fontWeight: 900, color: '#047857' }}>TB</td>
                              </tr>
                            </tbody>
                          </table>
                        </div>

                        {/* Assiduité / Présences */}
                        <div style={{ border: '1px solid #000000', padding: '4px' }}>
                          <div style={{ fontWeight: 900, textTransform: 'uppercase', marginBottom: '3px', borderBottom: '1px solid #000', paddingBottom: '1px' }}>
                            II. ASSIDUITÉ &amp; PRÉSENCES
                          </div>
                          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'center', fontSize: '8.5px' }}>
                            <thead>
                              <tr style={{ background: '#f1f5f9' }}>
                                <th style={{ border: '1px solid #000', padding: '1px' }}>Abs. Justifiées</th>
                                <th style={{ border: '1px solid #000', padding: '1px' }}>Abs. Non-Justifiées</th>
                                <th style={{ border: '1px solid #000', padding: '1px' }}>Retards</th>
                                <th style={{ border: '1px solid #000', padding: '1px', background: '#e2e8f0' }}>Total Heures</th>
                              </tr>
                            </thead>
                            <tbody>
                              <tr>
                                <td style={{ border: '1px solid #000', padding: '2px', fontWeight: 700 }}>0</td>
                                <td style={{ border: '1px solid #000', padding: '2px', fontWeight: 700 }}>0</td>
                                <td style={{ border: '1px solid #000', padding: '2px', fontWeight: 700 }}>0</td>
                                <td style={{ border: '1px solid #000', padding: '2px', fontWeight: 900 }}>0 h</td>
                              </tr>
                            </tbody>
                          </table>
                        </div>
                      </div>

                      {/* Résumé : Classement, Pourcentage, Mention */}
                      <div style={{ border: '1px solid #000000', padding: '4px 8px', marginBottom: '6px', background: '#f8fafc', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <div>
                          <b>RANG / CLASSEMENT :</b> <span style={{ fontWeight: 900, fontSize: '10px' }}>{(student as any).rang ? `${(student as any).rang}${(student as any).rang === 1 ? 'er' : 'ème'}` : '—'}</span> sur {currentClass?.nombreEleves || studentsList.length || '—'} élèves
                        </div>
                        <div>
                          <b>POURCENTAGE ANNUEL :</b> <span style={{ fontWeight: 900, fontSize: '11px', color: totalPercent >= 50 ? '#047857' : '#be123c' }}>{totalPercent.toFixed(1)}%</span>
                        </div>
                        <div>
                          <b>MENTION :</b> <span style={{ fontWeight: 900, color: mention.hex }}>{mention.label} ({mention.code})</span>
                        </div>
                      </div>

                      {/* Décision du conseil de délibération */}
                      <div style={{ border: '1px solid #000000', padding: '4px 8px', marginBottom: '8px' }}>
                        <div style={{ fontWeight: 900, textTransform: 'uppercase', marginBottom: '3px' }}>
                          III. DÉCISION DU CONSEIL DE DÉLIBÉRATION (JURY SCOLAIRE)
                        </div>
                        <div style={{ display: 'flex', gap: '20px', flexWrap: 'wrap', marginBottom: '4px' }}>
                          <label style={{ display: 'flex', alignItems: 'center', gap: '4px', fontWeight: deliberationResult?.decision === 'ADMIS' || deliberationResult?.decision === 'ADMIS_DISTINCTION' ? 900 : 400 }}>
                            <input
                              type="checkbox"
                              readOnly
                              checked={deliberationResult?.decision === 'ADMIS' || deliberationResult?.decision === 'ADMIS_DISTINCTION'}
                              style={{ accentColor: '#047857' }}
                            />
                            <span>Est admis(e) dans la classe supérieure</span>
                          </label>
                          <label style={{ display: 'flex', alignItems: 'center', gap: '4px', fontWeight: deliberationResult?.decision === 'REPECHAGE' ? 900 : 400 }}>
                            <input
                              type="checkbox"
                              readOnly
                              checked={deliberationResult?.decision === 'REPECHAGE'}
                              style={{ accentColor: '#b45309' }}
                            />
                            <span>Est admis(e) avec épreuve de repêchage</span>
                          </label>
                          <label style={{ display: 'flex', alignItems: 'center', gap: '4px', fontWeight: deliberationResult?.decision === 'REDOUBLEMENT' ? 900 : 400 }}>
                            <input
                              type="checkbox"
                              readOnly
                              checked={deliberationResult?.decision === 'REDOUBLEMENT'}
                              style={{ accentColor: '#be123c' }}
                            />
                            <span>Doit redoubler la classe</span>
                          </label>
                        </div>
                        {deliberationResult && (
                          <div style={{ fontSize: '8.5px', color: '#334155', fontStyle: 'italic' }}>
                            Motif jury : {deliberationResult.reason}
                            {deliberationResult.failedMajorSubjects.length > 0 && (
                              <span style={{ color: '#be123c', fontWeight: 700, marginLeft: '6px' }}>
                                (Échec branches majeures : {deliberationResult.failedMajorSubjects.map(f => f.subject.nom).join(', ')})
                              </span>
                            )}
                          </div>
                        )}
                      </div>

                      {/* BLOC DE SIGNATURES OFFICIELLES À 3 VOLETS */}
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.2fr 1fr', textAlign: 'center', gap: '10px', marginTop: '10px' }}>
                        <div>
                          <div style={{ fontWeight: 900, fontSize: '9px' }}>Le Professeur Titulaire</div>
                          <div style={{ fontSize: '8px', color: '#64748b' }}>(Signature &amp; Paraphe)</div>
                          <div style={{ height: '35px' }}></div>
                          <div style={{ width: '110px', height: '1px', background: '#000000', margin: '0 auto' }}></div>
                        </div>

                        <div>
                          <div style={{ fontSize: '8.5px', marginBottom: '2px' }}>
                            Fait à <strong>{schoolProvince.split('-')[0].trim()}</strong>, le {new Date().toLocaleDateString('fr-FR')}
                          </div>
                          <div style={{ fontWeight: 900, fontSize: '9.5px' }}>Le Chef d'Établissement</div>
                          <div style={{ fontSize: '8px', color: '#64748b' }}>(Sceau Officiel de l'École &amp; Signature)</div>
                          <div style={{ height: '24px' }}></div>
                          <div style={{ width: '130px', height: '1px', background: '#000000', margin: '0 auto' }}></div>
                        </div>

                        <div>
                          <div style={{ fontWeight: 900, fontSize: '9px' }}>Le Parent / Tuteur Légal</div>
                          <div style={{ fontSize: '8px', color: '#64748b' }}>(Visa &amp; Signature)</div>
                          <div style={{ height: '35px' }}></div>
                          <div style={{ width: '110px', height: '1px', background: '#000000', margin: '0 auto' }}></div>
                        </div>
                      </div>

                      {/* AVERTISSEMENT LÉGAL OFFICIEL */}
                      <div style={{ marginTop: '8px', textAlign: 'center', fontSize: '7.5px', color: '#64748b', fontStyle: 'italic', borderTop: '0.75px solid #cbd5e1', paddingTop: '2px' }}>
                        Note importante : Le présent bulletin est délivré par le Ministère de l'EPST RDC. Tout faux, rature ou surcharge l'annule de plein droit et expose son auteur à des poursuites judiciaires.
                      </div>
                    </div>
                  </div>
                )}
              </div>
          )}
      </DocumentViewerModal>
  );
};
