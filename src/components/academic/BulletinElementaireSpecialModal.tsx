import React, { useEffect, useMemo, useState, useCallback } from 'react';
import { Award, Loader2, ArrowLeftRight, SlidersHorizontal, Save } from 'lucide-react';
import { DocumentViewerModal } from '../common/DocumentViewerModal';
import { Eleve, Discipline, ClasseScolaire, Cote, AnneeScolaireConfig } from '../../types';
import { LocalDatabaseService } from '../../services/localDatabase';
import { filterSubjectsByContext } from '../../utils/academicContext';
import {
  computeStudentAnnualResult,
  DEFAULT_DELIBERATION_RULES,
  type DeliberationRules,
  type TypeDecisionDeliberation,
} from '../../utils/deliberation';
import { useSchoolConfig } from '../../hooks/useSchoolConfig';
import {
  ELEMENTARY_BRANCHES_SPEC,
  computeElementaryClassRanks,
  getDefaultApplicationFromPct,
  loadStudentBulletinExtras,
  saveStudentBulletinExtras,
  type ElementaryBranchSpec,
  type StudentBulletinExtras,
} from '../../utils/elementaryBulletinConfig';

// ─── Images officielles EPST / EDU-NC RDC ─────────────────────────────────
import { FLAG_RDC_BASE64 } from '../../assets/flagRDCData';
import { LOGO_EPST_RDC_BASE64 } from '../../assets/logoEPSTData';
import { ARMOIRIE_CENTRAL_WATERMARK_BASE64 } from '../../assets/centralWatermarkData';
import { GUILLOCHIS_WATERMARK_PNG_BASE64 } from '../../assets/guillochisWatermarkData';
import { AGENCYB_FONT_BASE64 } from '../../assets/agencyFontData';

export interface BulletinElementaireSpecialModalProps {
  isOpen: boolean;
  onClose: () => void;
  student: Eleve;
  anneeScolaire?: string;
  periode?: string;
  studentsList?: Eleve[];
  onSelectStudent?: (student: Eleve) => void;
  onSwitchToStandard?: () => void;
}

export const BulletinElementaireSpecialModal: React.FC<BulletinElementaireSpecialModalProps> = ({
  isOpen,
  onClose,
  student,
  anneeScolaire,
  studentsList = [],
  onSelectStudent,
  onSwitchToStandard,
}) => {
  const { config } = useSchoolConfig();
  const [loading, setLoading] = useState(true);
  const [cotes, setCotes] = useState<Cote[]>([]);
  const [classStudents, setClassStudents] = useState<Eleve[]>([]);
  const [classCotes, setClassCotes] = useState<Cote[]>([]);
  const [subjects, setSubjects] = useState<Discipline[]>([]);
  const [classes, setClasses] = useState<ClasseScolaire[]>([]);
  const [schoolYears, setSchoolYears] = useState<AnneeScolaireConfig[]>([]);
  const [savedRules, setSavedRules] = useState<DeliberationRules>(DEFAULT_DELIBERATION_RULES);
  const [savedOverrides, setSavedOverrides] = useState<Record<string, string>>({});
  const [showRibbon, setShowRibbon] = useState(false);
  const [ribbonPeriod, setRibbonPeriod] = useState('BROUILLON');
  const [showExtrasEditor, setShowExtrasEditor] = useState(false);
  const [extras, setExtras] = useState<StudentBulletinExtras>({});

  const currentStudentIndex = useMemo(
    () => studentsList.findIndex((s) => s.id === student.id),
    [studentsList, student.id]
  );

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

  useEffect(() => {
    if (!isOpen) return;
    (async () => {
      setLoading(true);
      try {
        const [c, clsStudents, clsCotes, s, cl, y, delibs] = await Promise.all([
          LocalDatabaseService.getCotes({ eleveId: student.id }),
          student.classId ? LocalDatabaseService.getEleves({ classId: student.classId }).catch(() => []) : Promise.resolve([]),
          student.classId ? LocalDatabaseService.getCotes({ classeId: student.classId }).catch(() => []) : Promise.resolve([]),
          LocalDatabaseService.getSubjects(),
          LocalDatabaseService.getClasses(),
          LocalDatabaseService.getSchoolYears(),
          LocalDatabaseService.getDeliberations({ classId: student.classId }).catch(() => []),
        ]);
        setCotes(c || []);
        setClassStudents(clsStudents || []);
        setClassCotes(clsCotes || []);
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
        console.error('[BulletinElementaireSpecialModal] Erreur chargement :', err);
      } finally {
        setLoading(false);
      }
    })();
  }, [isOpen, student.id, student.classId]);

  const currentClass = useMemo(
    () => classes.find((c) => c.id === student.classId) || null,
    [classes, student.classId]
  );

  const activeYear = useMemo(
    () =>
      schoolYears.find((y) => y.id === student.schoolYearId) ||
      schoolYears.find((y) => y.statut === 'EN_COURS') ||
      schoolYears[0],
    [schoolYears, student.schoolYearId]
  );

  const yearLabel = anneeScolaire || activeYear?.nom || '2025-2026';

  useEffect(() => {
    if (!isOpen) return;
    setExtras(loadStudentBulletinExtras(student.id, yearLabel));
  }, [isOpen, student.id, yearLabel]);

  const updateExtras = (patch: Partial<StudentBulletinExtras>) => {
    setExtras((prev) => {
      const next = { ...prev, ...patch };
      saveStudentBulletinExtras(student.id, yearLabel, next);
      return next;
    });
  };

  const { cotesMap, cotesDetailMap } = useMemo(() => {
    const map: Record<string, Record<string, number>> = {};
    const detailMap: Record<string, Record<string, { score: number; maxScore: number }>> = {};
    (cotes || []).forEach((c) => {
      const matiereId = c.matiereId || 'unknown';
      if (!map[matiereId]) map[matiereId] = {};
      if (!detailMap[matiereId]) detailMap[matiereId] = {};
      const scoreVal = Number(c.score);
      const maxVal = Number(c.maxScore || (c as any).max_score || 0);
      const pKey = (c.periode || '').toUpperCase();
      map[matiereId][pKey] = scoreVal;
      detailMap[matiereId][pKey] = { score: scoreVal, maxScore: maxVal };
    });
    return { cotesMap: map, cotesDetailMap: detailMap };
  }, [cotes]);

  const relevantSubjects = useMemo(() => {
    if (!currentClass) {
      return subjects
        .filter((s) => (s.cycleCode || '').toUpperCase().includes('PRIM'))
        .sort((a, b) => (a.ordre || 0) - (b.ordre || 0));
    }
    return filterSubjectsByContext(subjects, currentClass, currentClass.optionCode).sort(
      (a, b) => (a.ordre || 0) - (b.ordre || 0)
    );
  }, [subjects, currentClass]);

  // ─── Calculs spécifiques au Bulletin Degré Élémentaire / Enseignement Spécial (IGE/P.S/001) ───
  const specialData = useMemo(() => {
    const ALIAS_P1 = ['P1', '1ERE P', '1ERE_P', 'P.1', '1ERE PERIOD', '1ERE PERIODE', 'T1_P1'];
    const ALIAS_P2 = ['P2', '2EME P', '2EME_P', 'P.2', '2EME PERIOD', '2EME PERIODE', 'T1_P2'];
    const ALIAS_EX1 = ['EX1', 'EXAM1', 'EXAMEN1', 'EX_1', 'EXAMEN 1', 'T1_EX', 'EX_T1'];
    const ALIAS_P3 = ['P3', '3EME P', '3EME_P', 'P.3', '3EME PERIOD', '3EME PERIODE', 'T2_P1'];
    const ALIAS_P4 = ['P4', '4EME P', '4EME_P', 'P.4', '4EME PERIOD', '4EME PERIODE', 'T2_P2'];
    const ALIAS_EX2 = ['EX2', 'EXAM2', 'EXAMEN2', 'EX_2', 'EXAMEN 2', 'T2_EX', 'EX_T2'];
    const ALIAS_P5 = ['P5', '5EME P', '5EME_P', 'P.5', '5EME PERIOD', '5EME PERIODE', 'T3_P1'];
    const ALIAS_P6 = ['P6', '6EME P', '6EME_P', 'P.6', '6EME PERIOD', '6EME PERIODE', 'T3_P2'];
    const ALIAS_EX3 = ['EX3', 'EXAM3', 'EXAMEN3', 'EX_3', 'EXAMEN 3', 'T3_EX', 'EX_T3'];

    const normalizeAndClamp = (
      rawScore: number | undefined,
      maxFromCote: number | undefined,
      maxAllowed: number
    ): number | undefined => {
      if (rawScore === undefined || rawScore === null || isNaN(rawScore)) return undefined;
      let s = Number(rawScore);
      const m = Number(maxFromCote || 0);
      if (m > 0 && m !== maxAllowed) {
        s = (s / m) * maxAllowed;
      }
      return Math.max(0, Math.min(maxAllowed, Math.round(s * 10) / 10));
    };

    const findScore = (
      spec: ElementaryBranchSpec,
      aliases: string[],
      maxAllowed: number
    ): number | undefined => {
      const matched =
        relevantSubjects.find(
          (s) => s.id === spec.subjectId || (s.code && s.code.toUpperCase() === spec.subjectCode.toUpperCase())
        ) ||
        subjects.find(
          (s) => s.id === spec.subjectId || (s.code && s.code.toUpperCase() === spec.subjectCode.toUpperCase())
        ) ||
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

    const branchRows = ELEMENTARY_BRANCHES_SPEC.map((spec) => {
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
      const ptsTotal = hasAnnual
        ? Math.min(spec.maxAnnuel, (ptsTrim1 || 0) + (ptsTrim2 || 0) + (ptsTrim3 || 0))
        : undefined;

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

      return {
        maxPer,
        maxEx,
        maxTrim,
        maxAnnuel,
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
    };

    const subLanguesCongolaises = sumGroup(['lang_cg_oral', 'lang_cg_ecrit']);
    const subFrancais = sumGroup(['fr_vocab', 'fr_oral']);
    const subMathScTechno = sumGroup([
      'math_mesures',
      'math_formes',
      'math_numeration',
      'math_operations',
      'math_problemes',
      'sc_eveil',
      'sc_techno',
    ]);
    const subSocialEnv = sumGroup(['soc_civique', 'soc_sante_env']);
    const subArts = sumGroup(['art_plastiques', 'art_dramatiques']);
    const subDevPerso = sumGroup(['dev_eps', 'dev_trav_prod', 'dev_religion']);
    const globalTotals = sumGroup(ELEMENTARY_BRANCHES_SPEC.map((b) => b.key));

    const calcPct = (val: number | undefined, max: number) =>
      val !== undefined && max > 0 ? Math.round((val / max) * 1000) / 10 : null;

    const pct = {
      p1: calcPct(globalTotals.p1, globalTotals.maxPer),
      p2: calcPct(globalTotals.p2, globalTotals.maxPer),
      ex1: calcPct(globalTotals.ex1, globalTotals.maxEx),
      trim1: calcPct(globalTotals.ptsTrim1, globalTotals.maxTrim),
      p3: calcPct(globalTotals.p3, globalTotals.maxPer),
      p4: calcPct(globalTotals.p4, globalTotals.maxPer),
      ex2: calcPct(globalTotals.ex2, globalTotals.maxEx),
      trim2: calcPct(globalTotals.ptsTrim2, globalTotals.maxTrim),
      p5: calcPct(globalTotals.p5, globalTotals.maxPer),
      p6: calcPct(globalTotals.p6, globalTotals.maxPer),
      ex3: calcPct(globalTotals.ex3, globalTotals.maxEx),
      trim3: calcPct(globalTotals.ptsTrim3, globalTotals.maxTrim),
      total: calcPct(globalTotals.ptsTotal, globalTotals.maxAnnuel),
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
  }, [cotes, subjects, relevantSubjects, cotesMap, cotesDetailMap]);

  // Calcul délibération annuelle
  const deliberationResult = useMemo(() => {
    try {
      const result = computeStudentAnnualResult(student, cotes, relevantSubjects, savedRules, false);
      const overrideDecision = savedOverrides[student.id] as TypeDecisionDeliberation | undefined;
      if (overrideDecision) {
        return { ...result, decision: overrideDecision };
      }
      return result;
    } catch {
      return null;
    }
  }, [student, relevantSubjects, cotes, savedRules, savedOverrides]);

  // Calcul automatique des places (rangs réels dans la classe) sur les 13 colonnes
  const classRanks = useMemo(
    () =>
      computeElementaryClassRanks(
        student.id,
        classStudents.length > 0 ? classStudents : studentsList,
        classCotes.length > 0 ? classCotes : cotes,
        subjects,
        relevantSubjects
      ),
    [student.id, classStudents, studentsList, classCotes, cotes, subjects, relevantSubjects]
  );

  if (!isOpen) return null;

  // ── Impression instantanée ──
  const handlePrint = () => {
    const el = document.getElementById('bulletin-elementaire-special-content');
    if (!el) return;
    const printWin = window.open('', '_blank', 'width=950,height=1100');
    if (printWin) {
      printWin.document.write(`<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Bulletin Enseignement Special - ${student.nom} ${student.prenom || ''}</title>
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
    html, body { margin: 0; padding: 0; background: #ffffff; color: #000000; font-family: "Times New Roman", Times, Georgia, serif; }
    table { border-collapse: collapse !important; width: 100% !important; }
    td, th { border: 1px solid #000000 !important; }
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

  // ── Export PDF ──
  const handlePDF = async () => {
    const el = document.getElementById('bulletin-elementaire-special-content');
    if (!el) return;
    try {
      const html2pdfModule = await import('html2pdf.js');
      const html2pdf = html2pdfModule.default || (html2pdfModule as any);
      const clone = el.cloneNode(true) as HTMLElement;
      const hiddenHost = document.createElement('div');
      hiddenHost.style.position = 'fixed';
      hiddenHost.style.left = '-99999px';
      hiddenHost.style.top = '0';
      hiddenHost.style.width = '202mm';
      hiddenHost.style.background = '#ffffff';
      hiddenHost.appendChild(clone);
      document.body.appendChild(hiddenHost);

      const safeName = `${student.nom}_${student.postnom || ''}_${student.prenom || ''}`
        .replace(/[^a-zA-Z0-9_-]/g, '_')
        .replace(/_+/g, '_');

      await html2pdf()
        .set({
          margin: [3, 4, 3, 4],
          filename: `Bulletin_Elementaire_Special_${safeName}_${yearLabel}.pdf`,
          image: { type: 'jpeg', quality: 0.98 },
          html2canvas: { scale: 2, useCORS: true, logging: false },
          jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
        })
        .from(clone)
        .save();

      document.body.removeChild(hiddenHost);
    } catch (err) {
      console.error('[BulletinElementaireSpecialModal] Erreur PDF :', err);
      handlePrint();
    }
  };

  const schoolName = config?.schoolName || 'COMPLEXE SCOLAIRE';
  const schoolProvince = (config as any)?.provinceEducative || config?.province || 'KINSHASA - MONT AMBA';
  const schoolSubDivision = config?.subDivision || (config as any)?.ville || 'LIMETE / KINSHASA';
  const schoolVille =
    (config as any)?.ville ||
    (schoolSubDivision.includes('/') ? schoolSubDivision.split('/')[1]?.trim() : schoolProvince.split('-')[0]?.trim()) ||
    'KINSHASA';
  const schoolCommune =
    (config as any)?.commune || (schoolSubDivision.includes('/') ? schoolSubDivision.split('/')[0]?.trim() : 'LIMETE');
  const schoolSecope = ((config as any)?.codeEPST || (config as any)?.codeSecope || '') as string;
  const schoolCodeDigits = schoolSecope.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  const studentPermDigits = (((student as any).numeroPermanent || (student as any).matriculeEPST || '') as string)
    .replace(/[^A-Za-z0-9]/g, '')
    .toUpperCase();
  const officialNationalId = (((student as any).idNational || (student as any).matriculeNational || '') as string)
    .replace(/[^A-Za-z0-9]/g, '')
    .toUpperCase();

  const bd = '1px solid #000000';
  const bdHeavy = '1.5px solid #000000';
  const FONT_AGENCY = "'Agency FB', 'AgencyFB', sans-serif";
  const FONT_SERIF = '"Times New Roman", Times, Georgia, serif';

  const cellP: React.CSSProperties = {
    border: bd,
    padding: '1px 1px',
    textAlign: 'center',
    fontSize: '7.8px',
    fontFamily: FONT_SERIF,
    lineHeight: 1.1,
    height: '13.5px',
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
    fontWeight: 900,
    fontFamily: FONT_AGENCY,
  };
  const cellPSubTotal: React.CSSProperties = {
    ...cellP,
    fontWeight: 900,
    fontFamily: FONT_SERIF,
    background: '#ffffff',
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
  const hatchedStyle: React.CSSProperties = {
    border: bd,
    padding: '2px 2px',
    background: 'repeating-linear-gradient(90deg, #111111 0px, #111111 1.6px, #ffffff 1.6px, #ffffff 3.2px)',
    backgroundClip: 'content-box',
  };

  const getScoreStyle = (
    score: number | undefined | null,
    max: number,
    baseStyle: React.CSSProperties,
    isPct = false
  ): React.CSSProperties => {
    if (score === undefined || score === null || isNaN(score) || !max || max <= 0) return baseStyle;
    const isFail = isPct ? score < 50 : score < max / 2;
    if (!isFail) return baseStyle;
    return {
      ...baseStyle,
      color: '#dc2626',
      fontWeight: 800,
    };
  };

  const {
    branchRows,
    subLanguesCongolaises,
    subFrancais,
    subMathScTechno,
    subSocialEnv,
    subArts,
    subDevPerso,
    globalTotals,
    pct,
  } = specialData;

  const isAdmis =
    extras.decisionOverride === 'PASSE'
      ? true
      : extras.decisionOverride === 'DOUBLE' || extras.decisionOverride === 'AUCUNE'
        ? false
        : deliberationResult?.decision === 'ADMIS' || deliberationResult?.decision === 'ADMIS_DISTINCTION';
  const isDouble =
    extras.decisionOverride === 'DOUBLE'
      ? true
      : extras.decisionOverride === 'PASSE' || extras.decisionOverride === 'AUCUNE'
        ? false
        : deliberationResult?.decision === 'REDOUBLEMENT';

  const todayFormatted = (() => {
    const d = new Date();
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const yyyy = d.getFullYear();
    return `${dd} / ${mm} / ${yyyy}`;
  })();

  const faitALabel = extras.faitA?.trim() || '';
  const dateEmissionLabel = extras.dateEmission?.trim() || '';
  const chefNomLabel = extras.chefEtablissement?.trim() || '';

  type EvalColKey = 'p1' | 'p2' | 'ex1' | 't1' | 'p3' | 'p4' | 'ex2' | 't2' | 'p5' | 'p6' | 'ex3' | 't3' | 'total';
  const getAppVal = (col: EvalColKey, pctVal: number | null, fallbackField?: string) => {
    const custom = extras.application?.[col];
    if (custom !== undefined && custom !== '') return custom;
    if (fallbackField) return fallbackField;
    return getDefaultApplicationFromPct(pctVal);
  };
  const getCondVal = (col: EvalColKey, hasScore: boolean, fallbackField?: string) => {
    const custom = extras.conduite?.[col];
    if (custom !== undefined && custom !== '') return custom;
    if (fallbackField) return fallbackField;
    return hasScore ? 'B' : '';
  };

  const renderBranchLabel = (label: string) => {
    if (label.endsWith('(1)')) {
      const base = label.slice(0, -3).trimEnd();
      const spaceBefore = label.endsWith(' (1)') ? ' ' : '';
      return (
        <>
          {base}
          {spaceBefore}
          <sup style={{ fontSize: '6px' }}>(1)</sup>
        </>
      );
    }
    return label;
  };

  const renderSpecialRow = (r: (typeof branchRows)[0]) => (
    <tr key={r.key}>
      <td style={cellPLeft}>{renderBranchLabel(r.specialNom)}</td>
      <td style={cellPMax}>{r.maxPer}</td>
      <td style={getScoreStyle(r.p1, r.maxPer, cellP)}>{r.p1 ?? ''}</td>
      <td style={getScoreStyle(r.p2, r.maxPer, cellP)}>{r.p2 ?? ''}</td>
      <td style={cellPMax}>{r.maxEx}</td>
      <td style={getScoreStyle(r.ex1, r.maxEx, cellP)}>{r.ex1 ?? ''}</td>
      <td style={cellPMax}>{r.maxTrim}</td>
      <td style={getScoreStyle(r.ptsTrim1, r.maxTrim, cellPBold)}>{r.ptsTrim1 ?? ''}</td>
      <td style={getScoreStyle(r.p3, r.maxPer, cellP)}>{r.p3 ?? ''}</td>
      <td style={getScoreStyle(r.p4, r.maxPer, cellP)}>{r.p4 ?? ''}</td>
      <td style={cellPMax}>{r.maxEx}</td>
      <td style={getScoreStyle(r.ex2, r.maxEx, cellP)}>{r.ex2 ?? ''}</td>
      <td style={cellPMax}>{r.maxTrim}</td>
      <td style={getScoreStyle(r.ptsTrim2, r.maxTrim, cellPBold)}>{r.ptsTrim2 ?? ''}</td>
      <td style={getScoreStyle(r.p5, r.maxPer, cellP)}>{r.p5 ?? ''}</td>
      <td style={getScoreStyle(r.p6, r.maxPer, cellP)}>{r.p6 ?? ''}</td>
      <td style={cellPMax}>{r.maxEx}</td>
      <td style={getScoreStyle(r.ex3, r.maxEx, cellP)}>{r.ex3 ?? ''}</td>
      <td style={cellPMax}>{r.maxTrim}</td>
      <td style={getScoreStyle(r.ptsTrim3, r.maxTrim, cellPBold)}>{r.ptsTrim3 ?? ''}</td>
      <td style={cellPMax}>{r.maxAnnuel}</td>
      <td style={getScoreStyle(r.ptsTotal, r.maxAnnuel, cellPBold)}>{r.ptsTotal ?? ''}</td>
    </tr>
  );

  const renderSubTotalRow = (label: string, sub: typeof subLanguesCongolaises) => (
    <tr style={{ background: '#ffffff' }}>
      <td style={{ ...cellPLeft, fontWeight: 900 }}>{label}</td>
      <td style={cellPSubTotal}>{sub.maxPer}</td>
      <td style={getScoreStyle(sub.p1, sub.maxPer, cellPSubTotal)}>{sub.p1 ?? ''}</td>
      <td style={getScoreStyle(sub.p2, sub.maxPer, cellPSubTotal)}>{sub.p2 ?? ''}</td>
      <td style={cellPSubTotal}>{sub.maxEx}</td>
      <td style={getScoreStyle(sub.ex1, sub.maxEx, cellPSubTotal)}>{sub.ex1 ?? ''}</td>
      <td style={cellPSubTotal}>{sub.maxTrim}</td>
      <td style={getScoreStyle(sub.ptsTrim1, sub.maxTrim, { ...cellPSubTotal, fontWeight: 900 })}>{sub.ptsTrim1 ?? ''}</td>
      <td style={getScoreStyle(sub.p3, sub.maxPer, cellPSubTotal)}>{sub.p3 ?? ''}</td>
      <td style={getScoreStyle(sub.p4, sub.maxPer, cellPSubTotal)}>{sub.p4 ?? ''}</td>
      <td style={cellPSubTotal}>{sub.maxEx}</td>
      <td style={getScoreStyle(sub.ex2, sub.maxEx, cellPSubTotal)}>{sub.ex2 ?? ''}</td>
      <td style={cellPSubTotal}>{sub.maxTrim}</td>
      <td style={getScoreStyle(sub.ptsTrim2, sub.maxTrim, { ...cellPSubTotal, fontWeight: 900 })}>{sub.ptsTrim2 ?? ''}</td>
      <td style={getScoreStyle(sub.p5, sub.maxPer, cellPSubTotal)}>{sub.p5 ?? ''}</td>
      <td style={getScoreStyle(sub.p6, sub.maxPer, cellPSubTotal)}>{sub.p6 ?? ''}</td>
      <td style={cellPSubTotal}>{sub.maxEx}</td>
      <td style={getScoreStyle(sub.ex3, sub.maxEx, cellPSubTotal)}>{sub.ex3 ?? ''}</td>
      <td style={cellPSubTotal}>{sub.maxTrim}</td>
      <td style={getScoreStyle(sub.ptsTrim3, sub.maxTrim, { ...cellPSubTotal, fontWeight: 900 })}>{sub.ptsTrim3 ?? ''}</td>
      <td style={cellPSubTotal}>{sub.maxAnnuel}</td>
      <td style={getScoreStyle(sub.ptsTotal, sub.maxAnnuel, { ...cellPSubTotal, fontWeight: 900 })}>{sub.ptsTotal ?? ''}</td>
    </tr>
  );

  const renderCategoryBand = (label: string) => (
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
        {label}
      </td>
    </tr>
  );

  const renderDomainBand = (label: string) => (
    <tr style={{ background: '#ffffff', fontWeight: 900, textAlign: 'center', height: '14px' }}>
      <td
        colSpan={22}
        style={{
          border: bd,
          padding: '1px 0',
          letterSpacing: '0.4px',
          fontFamily: FONT_SERIF,
          fontWeight: 900,
          fontSize: '9px',
          color: '#000000',
          height: '14px',
        }}
      >
        {label}
      </td>
    </tr>
  );

  const eff = classRanks.classSize || currentClass?.nombreEleves || studentsList.length || '';

  return (
    <DocumentViewerModal
      isOpen={isOpen}
      onClose={onClose}
      title="Bulletin Scolaire — Degré Élémentaire / Enseignement Spécial"
      subtitle={
        <span>
          Élève : <strong>{student.nom} {student.postnom} {student.prenom}</strong> • Classe :{' '}
          <strong>{currentClass?.nom || '—'}</strong> • Matricule :{' '}
          <strong>{student.registrationNumber || '—'}</strong>
        </span>
      }
      badge="Élémentaire / Ens. Spécial (IGE/P.S/001)"
      icon={Award}
      defaultOrientation="portrait"
      allowOrientationChange={false}
      paperFormat="a4"
      printMargin="3mm 4mm"
      documentTitleForExport={`Bulletin_Elementaire_Special_${student.nom}_${student.postnom || ''}_${student.prenom || ''}_${yearLabel}`}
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
          <button
            type="button"
            onClick={() => setShowExtrasEditor((v) => !v)}
            className={`flex items-center gap-1.5 border px-2 h-7 text-[11px] font-bold transition-colors cursor-pointer ${
              showExtrasEditor
                ? 'bg-indigo-600 text-white border-indigo-600'
                : 'hover:bg-indigo-500/10 text-slate-700 dark:text-slate-200'
            }`}
            style={showExtrasEditor ? undefined : { borderColor: 'var(--border)', background: 'var(--bg-surface)' }}
            title="Compléter Application, Conduite, Lieu/Date et Chef d'Établissement"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Infos Bulletin</span>
          </button>

          {onSwitchToStandard && (
            <button
              type="button"
              onClick={onSwitchToStandard}
              className="flex items-center gap-1.5 border px-2 h-7 text-[11px] font-bold transition-colors cursor-pointer hover:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400"
              style={{ borderColor: 'var(--border)', background: 'var(--bg-surface)' }}
              title="Basculer vers le Bulletin Degré Élémentaire Standard (IGE/P.S/004)"
            >
              <ArrowLeftRight className="w-3.5 h-3.5" />
              <span>Modèle Standard (IGE/P.S/004)</span>
            </button>
          )}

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
                  if (checked && !ribbonPeriod) setRibbonPeriod('BROUILLON');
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
                <option value="1er Trimestre">1er Trimestre</option>
                <option value="2ème Trimestre">2ème Trimestre</option>
                <option value="3ème Trimestre">3ème Trimestre</option>
              </select>
            )}
          </div>
        </div>
      }
    >
      {/* Injection police officielle Agency FB */}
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

      {loading ? (
        <div className="flex flex-col items-center justify-center py-24 text-slate-500 gap-3">
          <Loader2 className="w-8 h-8 animate-spin text-indigo-600" />
          <span className="text-xs font-bold">Chargement du bulletin Enseignement Spécial (IGE/P.S/001)...</span>
        </div>
      ) : (
        <>
          {showExtrasEditor && (
            <div
              className="mb-3 p-3 border text-xs space-y-2.5 print:hidden"
              style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
            >
              <div className="flex items-center justify-between">
                <span className="font-black uppercase tracking-wider text-[11px] text-indigo-600 dark:text-indigo-400">
                  Compléments du bulletin (sauvegardés automatiquement pour cet élève)
                </span>
                <button
                  type="button"
                  onClick={() => setShowExtrasEditor(false)}
                  className="px-2 py-0.5 text-[11px] font-bold bg-indigo-600 text-white cursor-pointer flex items-center gap-1"
                >
                  <Save className="w-3 h-3" />
                  <span>Fermer</span>
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase mb-0.5">Fait à (Ville)</label>
                  <input
                    type="text"
                    value={extras.faitA ?? schoolVille}
                    onChange={(e) => updateExtras({ faitA: e.target.value })}
                    className="w-full px-2 py-1 border text-xs bg-white dark:bg-slate-900"
                    style={{ borderColor: 'var(--border)' }}
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase mb-0.5">Date d&apos;émission</label>
                  <input
                    type="text"
                    value={extras.dateEmission ?? todayFormatted}
                    onChange={(e) => updateExtras({ dateEmission: e.target.value })}
                    placeholder="JJ / MM / AAAA"
                    className="w-full px-2 py-1 border text-xs bg-white dark:bg-slate-900"
                    style={{ borderColor: 'var(--border)' }}
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase mb-0.5">Chef d&apos;Établissement</label>
                  <input
                    type="text"
                    value={extras.chefEtablissement ?? chefNomLabel}
                    onChange={(e) => updateExtras({ chefEtablissement: e.target.value })}
                    placeholder="Nom complet"
                    className="w-full px-2 py-1 border text-xs bg-white dark:bg-slate-900"
                    style={{ borderColor: 'var(--border)' }}
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase mb-0.5">Décision de fin d&apos;année</label>
                  <select
                    value={extras.decisionOverride || 'AUTO'}
                    onChange={(e) => updateExtras({ decisionOverride: e.target.value as StudentBulletinExtras['decisionOverride'] })}
                    className="w-full px-2 py-1 border text-xs bg-white dark:bg-slate-900"
                    style={{ borderColor: 'var(--border)' }}
                  >
                    <option value="AUTO">Automatique (Délibération)</option>
                    <option value="PASSE">Passe dans la classe supérieure</option>
                    <option value="DOUBLE">Double la classe</option>
                    <option value="AUCUNE">Ne rien biffer (vierge)</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase mb-0.5">
                    Application (Annuelle — laisser vide pour calcul auto)
                  </label>
                  <select
                    value={extras.application?.total || ''}
                    onChange={(e) =>
                      updateExtras({ application: { ...(extras.application || {}), total: e.target.value } })
                    }
                    className="w-full px-2 py-1 border text-xs bg-white dark:bg-slate-900"
                    style={{ borderColor: 'var(--border)' }}
                  >
                    <option value="">Auto selon pourcentage (E / TB / B / AB / M)</option>
                    <option value="E">E — Élite</option>
                    <option value="TB">TB — Très Bien</option>
                    <option value="B">B — Bien</option>
                    <option value="AB">AB — Assez Bien</option>
                    <option value="M">M — Médiocre</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase mb-0.5">
                    Conduite (Annuelle)
                  </label>
                  <select
                    value={extras.conduite?.total || ''}
                    onChange={(e) =>
                      updateExtras({ conduite: { ...(extras.conduite || {}), total: e.target.value } })
                    }
                    className="w-full px-2 py-1 border text-xs bg-white dark:bg-slate-900"
                    style={{ borderColor: 'var(--border)' }}
                  >
                    <option value="">Auto (B si cotes présentes)</option>
                    <option value="E">E — Élite</option>
                    <option value="TB">TB — Très Bien</option>
                    <option value="B">B — Bien</option>
                    <option value="AB">AB — Assez Bien</option>
                    <option value="M">M — Médiocre</option>
                  </select>
                </div>
              </div>
            </div>
          )}

        <div
          id="bulletin-elementaire-special-content"
          style={{
            position: 'relative',
            border: '2px solid #000000',
            background: '#ffffff',
            color: '#000000',
            fontFamily: FONT_SERIF,
            overflow: 'hidden',
          }}
        >
          {/* Ruban diagonal optionnel */}
          {showRibbon && (
            <div
              style={{
                position: 'absolute',
                top: '44%',
                left: '50%',
                transform: 'translate(-50%, -50%) rotate(-32deg)',
                fontSize: '58px',
                fontWeight: 900,
                color: 'rgba(220, 38, 38, 0.16)',
                letterSpacing: '8px',
                pointerEvents: 'none',
                zIndex: 20,
                whiteSpace: 'nowrap',
                textTransform: 'uppercase',
              }}
            >
              {ribbonPeriod}
            </div>
          )}

          {/* ── EN-TÊTE SUPÉRIEUR SÉCURISÉ AVEC FILIGRANE GUILLOCHIS ── */}
          <div style={{ position: 'relative', borderBottom: bdHeavy, overflow: 'hidden' }}>
            <div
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

            {/* Ligne 1 : Drapeau RDC + Titre + Sceau */}
            <div
              style={{
                position: 'relative',
                zIndex: 1,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '6px 14px',
                borderBottom: bdHeavy,
              }}
            >
              <img
                src={FLAG_RDC_BASE64}
                alt="Drapeau RDC"
                style={{ height: '44px', width: '68px', objectFit: 'cover', border: 'none', flexShrink: 0 }}
              />
              <div style={{ textAlign: 'center', fontWeight: 900, lineHeight: 1.25, flex: 1, fontFamily: FONT_SERIF, padding: '0 8px' }}>
                <div style={{ fontSize: '14px', letterSpacing: '0.6px' }}>REPUBLIQUE DEMOCRATIQUE DU CONGO</div>
                <div style={{ fontSize: '11.5px', letterSpacing: '0.4px', marginTop: '2px' }}>MINISTERE DE L&apos;EDUCATION NATIONALE</div>
                <div style={{ fontSize: '11.5px', letterSpacing: '0.4px', marginTop: '2px' }}>ET NOUVELLE CITOYENNETE</div>
              </div>
              <img
                src={LOGO_EPST_RDC_BASE64}
                alt="Sceau officiel"
                style={{ height: '54px', width: '54px', objectFit: 'contain', flexShrink: 0 }}
              />
            </div>

            {/* Ligne 2 : N° ID. (24 cases) */}
            <div style={{ position: 'relative', zIndex: 1, display: 'flex', alignItems: 'center', padding: '5px 36px', minHeight: '26px' }}>
              <span style={{ fontWeight: 900, fontSize: '11px', flexShrink: 0, marginRight: '18px', fontFamily: FONT_SERIF, letterSpacing: '0.5px' }}>
                N° ID.
              </span>
              <div style={{ display: 'flex', flex: 1, height: '20px', border: '1px solid #000000', marginRight: '18px', background: 'transparent' }}>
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
                      lineHeight: '20px',
                      background: 'transparent',
                    }}
                  >
                    {officialNationalId[i] || '\u00A0'}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* ── GRILLE D'IDENTIFICATION ÉCOLE & ÉLÈVE ─────── */}
          <div style={{ position: 'relative', zIndex: 1, display: 'grid', gridTemplateColumns: '1.15fr 1fr', borderBottom: bdHeavy, fontSize: '9px', lineHeight: 1.55 }}>
            <div style={{ padding: '5px 12px', borderRight: bdHeavy, display: 'flex', flexDirection: 'column', gap: '2px' }}>
              <div><b>PROVINCE EDUCATIONNELLE :</b> <span style={{ textTransform: 'uppercase' }}>{schoolProvince}</span></div>
              <div><b>VILLE :</b> <span style={{ textTransform: 'uppercase' }}>{schoolVille}</span></div>
              <div><b>COMMUNE / TER. (1) :</b> <span style={{ textTransform: 'uppercase' }}>{schoolCommune}</span></div>
              <div><b>ECOLE :</b> <strong style={{ textTransform: 'uppercase' }}>{schoolName}</strong></div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '2px' }}>
                <b>CODE :</b>
                <div style={{ display: 'inline-flex', border: '1px solid #000000', height: '15px' }}>
                  {Array.from({ length: 10 }).map((_, i) => {
                    const chars = schoolCodeDigits.padEnd(10, ' ').slice(0, 10);
                    return (
                      <span
                        key={i}
                        style={{
                          width: '15px',
                          height: '100%',
                          borderRight: i < 9 ? '1px solid #000000' : 'none',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: '8.5px',
                          fontWeight: 700,
                          fontFamily: 'monospace',
                          lineHeight: '15px',
                        }}
                      >
                        {chars[i] === ' ' ? '\u00A0' : chars[i]}
                      </span>
                    );
                  })}
                </div>
              </div>
            </div>

            <div style={{ padding: '5px 12px', display: 'flex', flexDirection: 'column', gap: '2px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <b>ELEVE :</b> <span style={{ textTransform: 'uppercase', fontWeight: 900 }}>{student.nom} {student.postnom} {student.prenom}</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <b>SEXE :</b>{' '}
                  <span style={{ border: '1px solid #000', padding: '0 6px', fontWeight: 900, lineHeight: '15px', display: 'inline-block' }}>
                    {student.sexe || '—'}
                  </span>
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
                <div style={{ display: 'inline-flex', border: '1px solid #000000', height: '15px' }}>
                  {Array.from({ length: 12 }).map((_, i) => {
                    const chars = studentPermDigits.padEnd(12, ' ').slice(0, 12);
                    return (
                      <span
                        key={i}
                        style={{
                          width: '15px',
                          height: '100%',
                          borderRight: i < 11 ? '1px solid #000000' : 'none',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: '8.5px',
                          fontWeight: 700,
                          fontFamily: 'monospace',
                          lineHeight: '15px',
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

          {/* ── BANDEAU TITRE OFFICIEL ENSEIGNEMENT SPÉCIAL (IGE/P.S/001) ──── */}
          <div
            style={{
              position: 'relative',
              zIndex: 1,
              textAlign: 'center',
              padding: '4px 10px',
              borderBottom: bdHeavy,
              fontWeight: 900,
              background: '#ffffff',
              fontFamily: FONT_SERIF,
              lineHeight: 1.3,
            }}
          >
            <div style={{ fontSize: '9.8px', letterSpacing: '0.35px' }}>
              BULLETIN DE L&apos;ELEVE : DEGRE ELEMENTAIRE / ENSEIGNEMENT SPECIAL (1<sup>ère</sup>, 2<sup>e</sup> ANNEE) <sup>(1)</sup>
            </div>
            <div style={{ fontSize: '9.2px', letterSpacing: '0.4px' }}>
              ANNEE SCOLAIRE {yearLabel}
            </div>
          </div>

          {/* ── TABLEAU OFFICIEL DES NOTES À 22 COLONNES AVEC FILIGRANE CENTRAL ── */}
          <div style={{ position: 'relative' }}>
            <div
              style={{
                position: 'absolute',
                top: '50%',
                left: '50%',
                transform: 'translate(-50%, -50%)',
                width: '440px',
                height: '440px',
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
                <col style={{ width: '21.0%' }} />
                {/* PREMIER TRIMESTRE (7 cols = 25.9%) */}
                <col style={{ width: '3.6%' }} />
                <col style={{ width: '3.5%' }} />
                <col style={{ width: '3.5%' }} />
                <col style={{ width: '3.6%' }} />
                <col style={{ width: '3.7%' }} />
                <col style={{ width: '4.0%' }} />
                <col style={{ width: '4.0%' }} />
                {/* DEUXIEME TRIMESTRE (6 cols = 22.3%) */}
                <col style={{ width: '3.5%' }} />
                <col style={{ width: '3.5%' }} />
                <col style={{ width: '3.6%' }} />
                <col style={{ width: '3.7%' }} />
                <col style={{ width: '4.0%' }} />
                <col style={{ width: '4.0%' }} />
                {/* TROISIEME TRIMESTRE (6 cols = 22.3%) */}
                <col style={{ width: '3.5%' }} />
                <col style={{ width: '3.5%' }} />
                <col style={{ width: '3.6%' }} />
                <col style={{ width: '3.7%' }} />
                <col style={{ width: '4.0%' }} />
                <col style={{ width: '4.0%' }} />
                {/* TOTAL (2 cols = 8.5%) */}
                <col style={{ width: '4.2%' }} />
                <col style={{ width: '4.3%' }} />
              </colgroup>
              <thead>
                <tr style={{ background: '#ffffff', fontWeight: 900, color: '#000000' }}>
                  <th
                    style={{
                      ...cellP,
                      textAlign: 'center',
                      verticalAlign: 'middle',
                      background: '#ffffff',
                      color: '#000000',
                      padding: '2px 4px',
                    }}
                    rowSpan={2}
                  >
                    <div style={{ letterSpacing: '0.6px', fontFamily: FONT_AGENCY, fontWeight: 900, fontSize: '11px', color: '#000000' }}>
                      BRANCHES
                    </div>
                  </th>
                  <th style={{ ...cellHeaderGothic, fontSize: '8.5px', letterSpacing: '0.4px' }} colSpan={7}>
                    PREMIER TRIMESTRE
                  </th>
                  <th style={{ ...cellHeaderGothic, fontSize: '8.5px', letterSpacing: '0.4px' }} colSpan={6}>
                    DEUXIEME TRIMESTRE
                  </th>
                  <th style={{ ...cellHeaderGothic, fontSize: '8.5px', letterSpacing: '0.4px' }} colSpan={6}>
                    TROISIEME TRIMESTRE
                  </th>
                  <th style={{ ...cellHeaderGothic, fontSize: '8.5px', letterSpacing: '0.4px' }} colSpan={2}>
                    TOTAL
                  </th>
                </tr>
                <tr style={{ background: '#ffffff', fontWeight: 900, color: '#000000' }}>
                  <th style={cellHeaderGothic}>MAX<br />per</th>
                  <th style={cellHeaderGothic}>1<sup>ère</sup>P.</th>
                  <th style={cellHeaderGothic}>2<sup>e</sup>P.</th>
                  <th style={cellHeaderGothic}>MAX<br />EX.</th>
                  <th style={cellHeaderGothic}>PTS<br />OBT.</th>
                  <th style={cellHeaderGothic}>MAX.<br />TRIM.</th>
                  <th style={cellHeaderGothic}>PTS<br />OBT.</th>

                  <th style={cellHeaderGothic}>3<sup>e</sup>P.</th>
                  <th style={cellHeaderGothic}>4<sup>e</sup>P.</th>
                  <th style={cellHeaderGothic}>MAX<br />EX.</th>
                  <th style={cellHeaderGothic}>PTS<br />OBT.</th>
                  <th style={cellHeaderGothic}>MAX.<br />TRIM.</th>
                  <th style={cellHeaderGothic}>PTS<br />OBT.</th>

                  <th style={cellHeaderGothic}>5<sup>e</sup>P.</th>
                  <th style={cellHeaderGothic}>6<sup>e</sup>P.</th>
                  <th style={cellHeaderGothic}>MAX<br />EX.</th>
                  <th style={cellHeaderGothic}>PTS<br />OBT.</th>
                  <th style={cellHeaderGothic}>MAX.<br />TRIM.</th>
                  <th style={cellHeaderGothic}>PTS<br />OBT.</th>

                  <th style={cellHeaderGothic}>MAX.</th>
                  <th style={cellHeaderGothic}>PTS<br />OBT.</th>
                </tr>
              </thead>
              <tbody>
                {/* ── 1. DOMAINE DES LANGUES ── */}
                {renderDomainBand('DOMAINE DES LANGUES')}
                {renderCategoryBand('LANGUES CONGOLAISES')}
                {renderSpecialRow(branchRows.find((b) => b.key === 'lang_cg_oral')!)}
                {renderSpecialRow(branchRows.find((b) => b.key === 'lang_cg_ecrit')!)}
                {renderSubTotalRow('Sous-total', subLanguesCongolaises)}

                {renderCategoryBand('FRANÇAIS')}
                {renderSpecialRow(branchRows.find((b) => b.key === 'fr_vocab')!)}
                {renderSpecialRow(branchRows.find((b) => b.key === 'fr_oral')!)}
                {renderSubTotalRow('Sous-total', subFrancais)}

                {/* LECTURE – ECRITURE EN LANGUES CONGOLAISES / LECTURE LABIALE (1) */}
                {(() => {
                  const r = branchRows.find((b) => b.key === 'lect_ecrit_cg')!;
                  return (
                    <tr key={r.key} style={{ height: '24px' }}>
                      <td
                        style={{
                          ...cellPLeft,
                          height: '24px',
                          fontWeight: 900,
                          background: '#cbd5e1',
                          fontFamily: FONT_AGENCY,
                          letterSpacing: '0.35px',
                          fontSize: '7.4px',
                          padding: '1px 4px',
                          lineHeight: 1.12,
                          border: bd,
                        }}
                      >
                        <div>LECTURE – ECRITURE EN</div>
                        <div>LANGUES CONGOLAISES /</div>
                        <div>LECTURE LABIALE <sup>(1)</sup></div>
                      </td>
                      <td style={{ ...cellPMax, height: '24px' }}>{r.maxPer}</td>
                      <td style={getScoreStyle(r.p1, r.maxPer, { ...cellP, height: '24px' })}>{r.p1 ?? ''}</td>
                      <td style={getScoreStyle(r.p2, r.maxPer, { ...cellP, height: '24px' })}>{r.p2 ?? ''}</td>
                      <td style={{ ...cellPMax, height: '24px' }}>{r.maxEx}</td>
                      <td style={getScoreStyle(r.ex1, r.maxEx, { ...cellP, height: '24px' })}>{r.ex1 ?? ''}</td>
                      <td style={{ ...cellPMax, height: '24px' }}>{r.maxTrim}</td>
                      <td style={getScoreStyle(r.ptsTrim1, r.maxTrim, { ...cellPBold, height: '24px' })}>{r.ptsTrim1 ?? ''}</td>
                      <td style={getScoreStyle(r.p3, r.maxPer, { ...cellP, height: '24px' })}>{r.p3 ?? ''}</td>
                      <td style={getScoreStyle(r.p4, r.maxPer, { ...cellP, height: '24px' })}>{r.p4 ?? ''}</td>
                      <td style={{ ...cellPMax, height: '24px' }}>{r.maxEx}</td>
                      <td style={getScoreStyle(r.ex2, r.maxEx, { ...cellP, height: '24px' })}>{r.ex2 ?? ''}</td>
                      <td style={{ ...cellPMax, height: '24px' }}>{r.maxTrim}</td>
                      <td style={getScoreStyle(r.ptsTrim2, r.maxTrim, { ...cellPBold, height: '24px' })}>{r.ptsTrim2 ?? ''}</td>
                      <td style={getScoreStyle(r.p5, r.maxPer, { ...cellP, height: '24px' })}>{r.p5 ?? ''}</td>
                      <td style={getScoreStyle(r.p6, r.maxPer, { ...cellP, height: '24px' })}>{r.p6 ?? ''}</td>
                      <td style={{ ...cellPMax, height: '24px' }}>{r.maxEx}</td>
                      <td style={getScoreStyle(r.ex3, r.maxEx, { ...cellP, height: '24px' })}>{r.ex3 ?? ''}</td>
                      <td style={{ ...cellPMax, height: '24px' }}>{r.maxTrim}</td>
                      <td style={getScoreStyle(r.ptsTrim3, r.maxTrim, { ...cellPBold, height: '24px' })}>{r.ptsTrim3 ?? ''}</td>
                      <td style={{ ...cellPMax, height: '24px' }}>{r.maxAnnuel}</td>
                      <td style={getScoreStyle(r.ptsTotal, r.maxAnnuel, { ...cellPBold, height: '24px' })}>{r.ptsTotal ?? ''}</td>
                    </tr>
                  );
                })()}

                {/* ── 2. DOMAINE DES MATHEMATIQUES, SCIENCES ET TECHNOLOGIE ── */}
                {renderDomainBand('DOMAINE DES MATHEMATIQUES, SCIENCES ET TECHNOLOGIE')}
                {renderCategoryBand('MATHEMATIQUES')}
                {['math_mesures', 'math_formes', 'math_numeration', 'math_operations', 'math_problemes'].map((k) =>
                  renderSpecialRow(branchRows.find((b) => b.key === k)!)
                )}
                {renderCategoryBand('SCIENCES')}
                {renderSpecialRow(branchRows.find((b) => b.key === 'sc_eveil')!)}
                {renderCategoryBand('TECHNOLOGIE')}
                {renderSpecialRow(branchRows.find((b) => b.key === 'sc_techno')!)}
                {renderSubTotalRow('Sous-total', subMathScTechno)}

                {/* ── 3. DOMAINE DE L'UNIVERS SOCIAL ET ENVIRONNEMENT ── */}
                {renderDomainBand("DOMAINE DE L'UNIVERS SOCIAL ET ENVIRONNEMENT")}
                {['soc_civique', 'soc_sante_env'].map((k) =>
                  renderSpecialRow(branchRows.find((b) => b.key === k)!)
                )}
                {renderSubTotalRow('Sous-total', subSocialEnv)}

                {/* ── 4. DOMAINE DES ARTS ── */}
                {renderDomainBand('DOMAINE DES ARTS')}
                {renderCategoryBand('EDUCATION ARTISTIQUE')}
                {['art_plastiques', 'art_dramatiques'].map((k) =>
                  renderSpecialRow(branchRows.find((b) => b.key === k)!)
                )}
                {renderSubTotalRow('Sous-total', subArts)}

                {/* ── 5. DOMAINE DU DEVELOPPEMENT PERSONNEL ── */}
                {renderDomainBand('DOMAINE DU DEVELOPPEMENT PERSONNEL')}
                {['dev_eps', 'dev_trav_prod', 'dev_religion'].map((k) =>
                  renderSpecialRow(branchRows.find((b) => b.key === k)!)
                )}
                {renderSubTotalRow('Sous-total', subDevPerso)}

                {/* ── MAXIMA GÉNÉRAUX (cases MAX vierges conformes au modèle officiel IGE/P.S/001) ── */}
                <tr style={{ background: '#ffffff', fontWeight: 900, height: '16px' }}>
                  <td style={{ ...cellPLeft, paddingLeft: '7px', fontWeight: 900, fontSize: '8.2px', height: '16px' }}>Maxima Généraux</td>
                  <td style={{ ...cellPSubTotal, height: '16px' }} />
                  <td style={getScoreStyle(globalTotals.p1, globalTotals.maxPer, { ...cellPSubTotal, height: '16px' })}>{globalTotals.p1 ?? ''}</td>
                  <td style={getScoreStyle(globalTotals.p2, globalTotals.maxPer, { ...cellPSubTotal, height: '16px' })}>{globalTotals.p2 ?? ''}</td>
                  <td style={{ ...cellPSubTotal, height: '16px' }} />
                  <td style={getScoreStyle(globalTotals.ex1, globalTotals.maxEx, { ...cellPSubTotal, height: '16px' })}>{globalTotals.ex1 ?? ''}</td>
                  <td style={{ ...cellPSubTotal, height: '16px' }} />
                  <td style={getScoreStyle(globalTotals.ptsTrim1, globalTotals.maxTrim, { ...cellPSubTotal, fontWeight: 900, height: '16px' })}>{globalTotals.ptsTrim1 ?? ''}</td>
                  <td style={getScoreStyle(globalTotals.p3, globalTotals.maxPer, { ...cellPSubTotal, height: '16px' })}>{globalTotals.p3 ?? ''}</td>
                  <td style={getScoreStyle(globalTotals.p4, globalTotals.maxPer, { ...cellPSubTotal, height: '16px' })}>{globalTotals.p4 ?? ''}</td>
                  <td style={{ ...cellPSubTotal, height: '16px' }} />
                  <td style={getScoreStyle(globalTotals.ex2, globalTotals.maxEx, { ...cellPSubTotal, height: '16px' })}>{globalTotals.ex2 ?? ''}</td>
                  <td style={{ ...cellPSubTotal, height: '16px' }} />
                  <td style={getScoreStyle(globalTotals.ptsTrim2, globalTotals.maxTrim, { ...cellPSubTotal, fontWeight: 900, height: '16px' })}>{globalTotals.ptsTrim2 ?? ''}</td>
                  <td style={getScoreStyle(globalTotals.p5, globalTotals.maxPer, { ...cellPSubTotal, height: '16px' })}>{globalTotals.p5 ?? ''}</td>
                  <td style={getScoreStyle(globalTotals.p6, globalTotals.maxPer, { ...cellPSubTotal, height: '16px' })}>{globalTotals.p6 ?? ''}</td>
                  <td style={{ ...cellPSubTotal, height: '16px' }} />
                  <td style={getScoreStyle(globalTotals.ex3, globalTotals.maxEx, { ...cellPSubTotal, height: '16px' })}>{globalTotals.ex3 ?? ''}</td>
                  <td style={{ ...cellPSubTotal, height: '16px' }} />
                  <td style={getScoreStyle(globalTotals.ptsTrim3, globalTotals.maxTrim, { ...cellPSubTotal, fontWeight: 900, height: '16px' })}>{globalTotals.ptsTrim3 ?? ''}</td>
                  <td style={{ ...cellPSubTotal, height: '16px' }} />
                  <td style={getScoreStyle(globalTotals.ptsTotal, globalTotals.maxAnnuel, { ...cellPSubTotal, fontWeight: 900, height: '16px' })}>{globalTotals.ptsTotal ?? ''}</td>
                </tr>

                {/* ── LIGNES D'ÉVALUATION & CONDUITE (HACHURES VERTICALES CONFORMES IGE/P.S/001) ── */}
                <tr style={{ height: '14.5px' }}>
                  <td style={{ ...cellPLeft, paddingLeft: '7px', fontWeight: 900, height: '14.5px' }}>POURCENTAGE</td>
                  <td rowSpan={7} style={hatchedStyle} />
                  <td style={getScoreStyle(pct.p1, 100, { ...cellPBold, height: '14.5px' }, true)}>{pct.p1 !== null ? `${pct.p1}%` : ''}</td>
                  <td style={getScoreStyle(pct.p2, 100, { ...cellPBold, height: '14.5px' }, true)}>{pct.p2 !== null ? `${pct.p2}%` : ''}</td>
                  <td rowSpan={7} style={hatchedStyle} />
                  <td style={getScoreStyle(pct.ex1, 100, { ...cellPBold, height: '14.5px' }, true)}>{pct.ex1 !== null ? `${pct.ex1}%` : ''}</td>
                  <td rowSpan={7} style={hatchedStyle} />
                  <td style={getScoreStyle(pct.trim1, 100, { ...cellPBold, fontWeight: 900, height: '14.5px' }, true)}>{pct.trim1 !== null ? `${pct.trim1}%` : ''}</td>
                  <td style={getScoreStyle(pct.p3, 100, { ...cellPBold, height: '14.5px' }, true)}>{pct.p3 !== null ? `${pct.p3}%` : ''}</td>
                  <td style={getScoreStyle(pct.p4, 100, { ...cellPBold, height: '14.5px' }, true)}>{pct.p4 !== null ? `${pct.p4}%` : ''}</td>
                  <td rowSpan={7} style={hatchedStyle} />
                  <td style={getScoreStyle(pct.ex2, 100, { ...cellPBold, height: '14.5px' }, true)}>{pct.ex2 !== null ? `${pct.ex2}%` : ''}</td>
                  <td rowSpan={7} style={hatchedStyle} />
                  <td style={getScoreStyle(pct.trim2, 100, { ...cellPBold, fontWeight: 900, height: '14.5px' }, true)}>{pct.trim2 !== null ? `${pct.trim2}%` : ''}</td>
                  <td style={getScoreStyle(pct.p5, 100, { ...cellPBold, height: '14.5px' }, true)}>{pct.p5 !== null ? `${pct.p5}%` : ''}</td>
                  <td style={getScoreStyle(pct.p6, 100, { ...cellPBold, height: '14.5px' }, true)}>{pct.p6 !== null ? `${pct.p6}%` : ''}</td>
                  <td rowSpan={7} style={hatchedStyle} />
                  <td style={getScoreStyle(pct.ex3, 100, { ...cellPBold, height: '14.5px' }, true)}>{pct.ex3 !== null ? `${pct.ex3}%` : ''}</td>
                  <td rowSpan={7} style={hatchedStyle} />
                  <td style={getScoreStyle(pct.trim3, 100, { ...cellPBold, fontWeight: 900, height: '14.5px' }, true)}>{pct.trim3 !== null ? `${pct.trim3}%` : ''}</td>
                  <td rowSpan={7} style={hatchedStyle} />
                  <td style={getScoreStyle(pct.total, 100, { ...cellPBold, fontWeight: 900, height: '14.5px' }, true)}>
                    {pct.total !== null ? `${pct.total}%` : ''}
                  </td>
                </tr>

                <tr style={{ height: '14.5px' }}>
                  <td style={{ ...cellPLeft, paddingLeft: '7px', fontWeight: 700, height: '14.5px' }}>PLACE</td>
                  <td style={{ ...cellP, height: '14.5px' }}>{classRanks.p1 || (student as any).rangP1 || ''}</td>
                  <td style={{ ...cellP, height: '14.5px' }}>{classRanks.p2 || (student as any).rangP2 || ''}</td>
                  <td style={{ ...cellP, height: '14.5px' }}>{classRanks.ex1 || (student as any).rangEx1 || ''}</td>
                  <td style={{ ...cellPBold, height: '14.5px' }}>{classRanks.t1 || (student as any).rangT1 || ''}</td>
                  <td style={{ ...cellP, height: '14.5px' }}>{classRanks.p3 || (student as any).rangP3 || ''}</td>
                  <td style={{ ...cellP, height: '14.5px' }}>{classRanks.p4 || (student as any).rangP4 || ''}</td>
                  <td style={{ ...cellP, height: '14.5px' }}>{classRanks.ex2 || (student as any).rangEx2 || ''}</td>
                  <td style={{ ...cellPBold, height: '14.5px' }}>{classRanks.t2 || (student as any).rangT2 || ''}</td>
                  <td style={{ ...cellP, height: '14.5px' }}>{classRanks.p5 || (student as any).rangP5 || ''}</td>
                  <td style={{ ...cellP, height: '14.5px' }}>{classRanks.p6 || (student as any).rangP6 || ''}</td>
                  <td style={{ ...cellP, height: '14.5px' }}>{classRanks.ex3 || (student as any).rangEx3 || ''}</td>
                  <td style={{ ...cellPBold, height: '14.5px' }}>{classRanks.t3 || (student as any).rangT3 || ''}</td>
                  <td style={{ ...cellPBold, height: '14.5px' }}>{classRanks.total || ((student as any).rang ? `${(student as any).rang}e` : '')}</td>
                </tr>

                <tr style={{ height: '14.5px' }}>
                  <td style={{ ...cellPLeft, paddingLeft: '7px', fontWeight: 700, height: '14.5px' }}>NBRE D&apos;ELEVES</td>
                  <td style={{ ...cellP, height: '14.5px' }}>{eff || ''}</td>
                  <td style={{ ...cellP, height: '14.5px' }}>{eff || ''}</td>
                  <td style={{ ...cellP, height: '14.5px' }}>{eff || ''}</td>
                  <td style={{ ...cellPBold, height: '14.5px' }}>{eff || ''}</td>
                  <td style={{ ...cellP, height: '14.5px' }}>{eff || ''}</td>
                  <td style={{ ...cellP, height: '14.5px' }}>{eff || ''}</td>
                  <td style={{ ...cellP, height: '14.5px' }}>{eff || ''}</td>
                  <td style={{ ...cellPBold, height: '14.5px' }}>{eff || ''}</td>
                  <td style={{ ...cellP, height: '14.5px' }}>{eff || ''}</td>
                  <td style={{ ...cellP, height: '14.5px' }}>{eff || ''}</td>
                  <td style={{ ...cellP, height: '14.5px' }}>{eff || ''}</td>
                  <td style={{ ...cellPBold, height: '14.5px' }}>{eff || ''}</td>
                  <td style={{ ...cellPBold, height: '14.5px' }}>{eff || ''}</td>
                </tr>

                <tr style={{ height: '14.5px' }}>
                  <td style={{ ...cellPLeft, paddingLeft: '7px', fontWeight: 700, height: '14.5px' }}>APPLICATION</td>
                  <td style={{ ...cellP, height: '14.5px' }}>{getAppVal('p1', pct.p1, (student as any).applicationP1)}</td>
                  <td style={{ ...cellP, height: '14.5px' }}>{getAppVal('p2', pct.p2, (student as any).applicationP2)}</td>
                  <td style={{ ...cellP, height: '14.5px' }}>{getAppVal('ex1', pct.ex1, (student as any).applicationEx1)}</td>
                  <td style={{ ...cellPBold, height: '14.5px' }}>{getAppVal('t1', pct.trim1, (student as any).applicationT1)}</td>
                  <td style={{ ...cellP, height: '14.5px' }}>{getAppVal('p3', pct.p3, (student as any).applicationP3)}</td>
                  <td style={{ ...cellP, height: '14.5px' }}>{getAppVal('p4', pct.p4, (student as any).applicationP4)}</td>
                  <td style={{ ...cellP, height: '14.5px' }}>{getAppVal('ex2', pct.ex2, (student as any).applicationEx2)}</td>
                  <td style={{ ...cellPBold, height: '14.5px' }}>{getAppVal('t2', pct.trim2, (student as any).applicationT2)}</td>
                  <td style={{ ...cellP, height: '14.5px' }}>{getAppVal('p5', pct.p5, (student as any).applicationP5)}</td>
                  <td style={{ ...cellP, height: '14.5px' }}>{getAppVal('p6', pct.p6, (student as any).applicationP6)}</td>
                  <td style={{ ...cellP, height: '14.5px' }}>{getAppVal('ex3', pct.ex3, (student as any).applicationEx3)}</td>
                  <td style={{ ...cellPBold, height: '14.5px' }}>{getAppVal('t3', pct.trim3, (student as any).applicationT3)}</td>
                  <td style={{ ...cellPBold, height: '14.5px' }}>{getAppVal('total', pct.total, (student as any).applicationTotal || (student as any).application)}</td>
                </tr>

                <tr style={{ height: '14.5px' }}>
                  <td style={{ ...cellPLeft, paddingLeft: '7px', fontWeight: 700, height: '14.5px' }}>CONDUITE</td>
                  <td style={{ ...cellP, height: '14.5px' }}>{getCondVal('p1', pct.p1 !== null, (student as any).conduiteP1)}</td>
                  <td style={{ ...cellP, height: '14.5px' }}>{getCondVal('p2', pct.p2 !== null, (student as any).conduiteP2)}</td>
                  <td style={{ ...cellP, height: '14.5px' }}>{getCondVal('ex1', pct.ex1 !== null, (student as any).conduiteEx1)}</td>
                  <td style={{ ...cellPBold, height: '14.5px' }}>{getCondVal('t1', pct.trim1 !== null, (student as any).conduiteT1)}</td>
                  <td style={{ ...cellP, height: '14.5px' }}>{getCondVal('p3', pct.p3 !== null, (student as any).conduiteP3)}</td>
                  <td style={{ ...cellP, height: '14.5px' }}>{getCondVal('p4', pct.p4 !== null, (student as any).conduiteP4)}</td>
                  <td style={{ ...cellP, height: '14.5px' }}>{getCondVal('ex2', pct.ex2 !== null, (student as any).conduiteEx2)}</td>
                  <td style={{ ...cellPBold, height: '14.5px' }}>{getCondVal('t2', pct.trim2 !== null, (student as any).conduiteT2)}</td>
                  <td style={{ ...cellP, height: '14.5px' }}>{getCondVal('p5', pct.p5 !== null, (student as any).conduiteP5)}</td>
                  <td style={{ ...cellP, height: '14.5px' }}>{getCondVal('p6', pct.p6 !== null, (student as any).conduiteP6)}</td>
                  <td style={{ ...cellP, height: '14.5px' }}>{getCondVal('ex3', pct.ex3 !== null, (student as any).conduiteEx3)}</td>
                  <td style={{ ...cellPBold, height: '14.5px' }}>{getCondVal('t3', pct.trim3 !== null, (student as any).conduiteT3)}</td>
                  <td style={{ ...cellPBold, height: '14.5px' }}>{getCondVal('total', pct.total !== null, (student as any).conduiteTotal || (student as any).conduite)}</td>
                </tr>

                <tr style={{ height: '14.5px' }}>
                  <td style={{ ...cellPLeft, paddingLeft: '7px', fontWeight: 700, height: '14.5px' }}>SIGNAT. DE L&apos;INST.</td>
                  <td style={{ ...cellP, height: '14.5px' }} />
                  <td style={{ ...cellP, height: '14.5px' }} />
                  <td style={{ ...cellP, height: '14.5px' }} />
                  <td style={{ ...cellP, height: '14.5px' }} />
                  <td style={{ ...cellP, height: '14.5px' }} />
                  <td style={{ ...cellP, height: '14.5px' }} />
                  <td style={{ ...cellP, height: '14.5px' }} />
                  <td style={{ ...cellP, height: '14.5px' }} />
                  <td style={{ ...cellP, height: '14.5px' }} />
                  <td style={{ ...cellP, height: '14.5px' }} />
                  <td style={{ ...cellP, height: '14.5px' }} />
                  <td style={{ ...cellP, height: '14.5px' }} />
                  <td style={{ ...cellP, height: '14.5px' }} />
                </tr>

                <tr style={{ height: '14.5px' }}>
                  <td style={{ ...cellPLeft, paddingLeft: '7px', fontWeight: 700, height: '14.5px' }}>SIGNAT. DU RESP.</td>
                  <td style={{ ...cellP, height: '14.5px' }} />
                  <td style={{ ...cellP, height: '14.5px' }} />
                  <td style={{ ...cellP, height: '14.5px' }} />
                  <td style={{ ...cellP, height: '14.5px' }} />
                  <td style={{ ...cellP, height: '14.5px' }} />
                  <td style={{ ...cellP, height: '14.5px' }} />
                  <td style={{ ...cellP, height: '14.5px' }} />
                  <td style={{ ...cellP, height: '14.5px' }} />
                  <td style={{ ...cellP, height: '14.5px' }} />
                  <td style={{ ...cellP, height: '14.5px' }} />
                  <td style={{ ...cellP, height: '14.5px' }} />
                  <td style={{ ...cellP, height: '14.5px' }} />
                  <td style={{ ...cellP, height: '14.5px' }} />
                </tr>
              </tbody>
            </table>
          </div>

          {/* ── PIED DE PAGE OFFICIEL IGE/P.S/001 AVEC FILIGRANE GUILLOCHIS ── */}
          <div style={{ position: 'relative', borderTop: bdHeavy, overflow: 'hidden' }}>
            <div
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

            <div style={{ position: 'relative', zIndex: 1, padding: '8px 14px 3px 14px', fontSize: '8.5px', lineHeight: 1.35, fontFamily: FONT_SERIF }}>
              {/* Ligne 1 : Décisions à gauche (légèrement plus bas) & Fait à ... le ... à droite */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div style={{ fontSize: '8.3px', lineHeight: 1.4, paddingLeft: '10px', marginTop: '6px' }}>
                  <div style={{ textDecoration: isDouble ? 'line-through' : 'none', fontWeight: isAdmis ? 700 : 400 }}>
                    - L&apos;élève passe dans la classe supérieure (1)
                  </div>
                  <div style={{ textDecoration: isAdmis ? 'line-through' : 'none', fontWeight: isDouble ? 700 : 400 }}>
                    - L&apos;élève double la classe (1)
                  </div>
                </div>
                <div style={{ fontSize: '8.5px', paddingRight: '52px', whiteSpace: 'nowrap' }}>
                  {faitALabel || dateEmissionLabel ? (
                    <>
                      Fait à <strong style={{ textTransform: 'uppercase' }}>{faitALabel || '................................'}</strong> le{' '}
                      <strong>{dateEmissionLabel || '......... / ........... / ..............'}</strong>
                    </>
                  ) : (
                    <>Fait à ..................................................le ......... / ........... / ................</>
                  )}
                </div>
              </div>

              {/* Ligne 2 : Signature de l'élève | Sceau de l'Ecole | Chef d'Etablissement + Noms & Signature */}
              <div style={{ display: 'grid', gridTemplateColumns: '1.1fr 0.9fr 1.2fr', alignItems: 'flex-start', marginTop: '2px' }}>
                <div style={{ paddingLeft: '44px', marginTop: '12px' }}>
                  <div style={{ fontWeight: 900, fontSize: '9.8px' }}>Signature de l&apos;élève</div>
                  <div style={{ height: '24px' }} />
                </div>

                <div style={{ textAlign: 'center', marginTop: '12px' }}>
                  <div style={{ fontWeight: 900, fontSize: '9.8px', textAlign: 'center' }}>Sceau de l&apos;Ecole</div>
                  <div style={{ height: '24px' }} />
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', paddingRight: '34px', marginTop: '-2px' }}>
                  <div style={{ fontWeight: 900, fontSize: '9.8px', textAlign: 'center' }}>Chef d&apos;Etablissement</div>
                  <div style={{ fontWeight: 900, fontSize: '9.5px', marginTop: '15px', textAlign: 'center' }}>Noms &amp; Signature</div>
                  {chefNomLabel ? (
                    <div style={{ fontWeight: 700, fontSize: '8.5px', textTransform: 'uppercase', textAlign: 'center', marginTop: '4px' }}>
                      {chefNomLabel}
                    </div>
                  ) : (
                    <div style={{ height: '14px' }} />
                  )}
                </div>
              </div>

              {/* Ligne 3 : (1) Biffer la mention inutile + NOTE IMPORTANTE à gauche, IGE/P.S/001 en italique à droite */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginTop: '4px', fontSize: '7.8px' }}>
                <div style={{ lineHeight: 1.4, paddingLeft: '16px' }}>
                  <div>(1) Biffer la mention inutile.</div>
                  <div style={{ paddingLeft: '6px' }}>
                    NOTE IMPORTANTE : Le bulletin est sans valeur s&apos;il est raturé ou surchargé.
                  </div>
                </div>
                <div style={{ fontWeight: 700, fontStyle: 'italic', fontSize: '8.5px', paddingRight: '4px' }}>
                  IGE/P.S/001
                </div>
              </div>

              {/* Ligne 4 : Interdiction formelle centrée au tout bas */}
              <div style={{ textAlign: 'center', fontWeight: 900, fontStyle: 'italic', fontSize: '8.5px', marginTop: '2px', paddingBottom: '1px' }}>
                Interdiction formelle de reproduire ce bulletin sous peine des sanctions prévues par la loi.
              </div>
            </div>
          </div>
        </div>
        </>
      )}
    </DocumentViewerModal>
  );
};
