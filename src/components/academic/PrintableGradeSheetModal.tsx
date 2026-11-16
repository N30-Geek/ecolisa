import React, { useMemo, useState } from 'react';
import { FileText, SlidersHorizontal, Calculator, Type } from 'lucide-react';
import { Eleve } from '../../types';
import { DocumentViewerModal } from '../common/DocumentViewerModal';

export interface PrintableGradeSheetModalProps {
  isOpen: boolean;
  onClose: () => void;
  className: string;
  salleName?: string;
  cycleId?: string;
  isMaternelle?: boolean;
  disciplineName: string;
  disciplineCode?: string;
  domaineName?: string;
  teacherName?: string;
  anneeScolaire?: string;
  students: Eleve[];
  fullGradesMap?: Record<string, Record<string, number>>;
  remarksMap?: Record<string, string>;
  maxima?: {
    P1?: number;
    P2?: number;
    EX1?: number;
    P3?: number;
    P4?: number;
    EX2?: number;
    T1?: number;
    T2?: number;
    T3?: number;
  };
  schoolConfig?: any;
}

/**
 * Barème officiel des mentions scolaires et académiques en RDC (EPST / ESU) :
 * - >= 90% : Plus Grande Distinction (PGD)
 * - >= 80% : Grande Distinction (GD)
 * - >= 70% : Distinction (D)
 * - >= 60% : Satisfaction (S)
 * - >= 50% : Passable / Réussite simple (P)
 * - < 50%  : Ajourné / Insuffisant (A)
 */
export const getMentionText = (pct: number) => {
  if (pct >= 90) {
    return {
      code: 'PGD',
      label: 'Plus Grande Distinction',
      color: 'text-emerald-700 font-black',
      badge: 'bg-emerald-100 text-emerald-800 border-emerald-300',
    };
  }
  if (pct >= 80) {
    return {
      code: 'GD',
      label: 'Grande Distinction',
      color: 'text-indigo-700 font-black',
      badge: 'bg-indigo-100 text-indigo-800 border-indigo-300',
    };
  }
  if (pct >= 70) {
    return {
      code: 'D',
      label: 'Distinction',
      color: 'text-sky-700 font-black',
      badge: 'bg-sky-100 text-sky-800 border-sky-300',
    };
  }
  if (pct >= 60) {
    return {
      code: 'S',
      label: 'Satisfaction',
      color: 'text-teal-700 font-black',
      badge: 'bg-teal-100 text-teal-800 border-teal-300',
    };
  }
  if (pct >= 50) {
    return {
      code: 'P',
      label: 'Passable',
      color: 'text-amber-700 font-black',
      badge: 'bg-amber-100 text-amber-800 border-amber-300',
    };
  }
  return {
    code: 'A',
    label: 'Ajourné / Insuffisant',
    color: 'text-rose-700 font-black',
    badge: 'bg-rose-100 text-rose-800 border-rose-300',
  };
};

/**
 * Barème qualitatif officiel Maternelle (IGE/PS.001) :
 * - >= 80% : E (Excellent / Jaune)
 * - >= 60% : TB (Très Bon / Bleu)
 * - >= 50% : B (Bon / Vert)
 * - >= 40% : AB (Assez Bon / Noir)
 * - < 40%  : M (Médiocre / Rouge)
 */
export const getMaternelleAppreciation = (pct: number) => {
  if (pct >= 80) return { code: 'E', label: 'Excellent', color: 'text-amber-600' };
  if (pct >= 60) return { code: 'TB', label: 'Très Bon', color: 'text-blue-600' };
  if (pct >= 50) return { code: 'B', label: 'Bon', color: 'text-emerald-600' };
  if (pct >= 40) return { code: 'AB', label: 'Assez Bon', color: 'text-slate-700' };
  return { code: 'M', label: 'Médiocre', color: 'text-rose-600' };
};

export const PrintableGradeSheetModal: React.FC<PrintableGradeSheetModalProps> = ({
  isOpen,
  onClose,
  className,
  salleName,
  cycleId,
  isMaternelle = false,
  disciplineName,
  disciplineCode,
  domaineName,
  teacherName,
  anneeScolaire = '2025 - 2026',
  students,
  fullGradesMap = {},
  remarksMap = {},
  maxima = {},
  schoolConfig,
}) => {
  const [includeBlankRows, setIncludeBlankRows] = useState(false);
  // Options de personnalisation demandées par l'utilisateur
  const [isHeaderLarge, setIsHeaderLarge] = useState(true);
  const [calcBasis, setCalcBasis] = useState<'evaluated' | 'annual'>('evaluated');

  if (!isOpen) return null;

  // Maxima calculés selon le cycle
  const maxT1 = maxima.T1 ?? 20;
  const maxT2 = maxima.T2 ?? 20;
  const maxT3 = maxima.T3 ?? 20;
  const maxAnnuelMaternelle = maxT1 + maxT2 + maxT3;

  const maxP1 = maxima.P1 ?? 10;
  const maxP2 = maxima.P2 ?? 10;
  const maxEX1 = maxima.EX1 ?? 20;
  const maxS1 = maxP1 + maxP2 + maxEX1;

  const maxP3 = maxima.P3 ?? 10;
  const maxP4 = maxima.P4 ?? 10;
  const maxEX2 = maxima.EX2 ?? 20;
  const maxS2 = maxP3 + maxP4 + maxEX2;

  const maxAnnuel = isMaternelle ? maxAnnuelMaternelle : maxS1 + maxS2;

  // Extraction du titre épuré de la discipline pour éviter tout débordement
  const cleanDisciplineTitle = useMemo(() => {
    if (!disciplineName) return 'Discipline Générale';
    const match = disciplineName.match(/^([^(]+)/);
    return match ? match[1].trim() : disciplineName;
  }, [disciplineName]);

  const disciplineDetail = useMemo(() => {
    const match = disciplineName?.match(/\((.*)\)/);
    return match ? match[1].trim() : '';
  }, [disciplineName]);

  const cleanClassName = useMemo(() => {
    if (!className) return 'Classe';
    return className.replace(/\s*\([^)]*\)\s*/g, '').trim();
  }, [className]);

  // Détermination automatique du dénominateur pour les périodes actuellement cotées
  const evaluatedMax = useMemo(() => {
    let sum = 0;
    const hasP1 = students.some((s) => fullGradesMap[s.id]?.P1 !== undefined);
    const hasP2 = students.some((s) => fullGradesMap[s.id]?.P2 !== undefined);
    const hasEX1 = students.some((s) => fullGradesMap[s.id]?.EX1 !== undefined);
    const hasP3 = students.some((s) => fullGradesMap[s.id]?.P3 !== undefined);
    const hasP4 = students.some((s) => fullGradesMap[s.id]?.P4 !== undefined);
    const hasEX2 = students.some((s) => fullGradesMap[s.id]?.EX2 !== undefined);

    if (hasP1) sum += maxP1;
    if (hasP2) sum += maxP2;
    if (hasEX1) sum += maxEX1;
    if (hasP3) sum += maxP3;
    if (hasP4) sum += maxP4;
    if (hasEX2) sum += maxEX2;

    return sum > 0 ? sum : maxAnnuel;
  }, [students, fullGradesMap, maxP1, maxP2, maxEX1, maxP3, maxP4, maxEX2, maxAnnuel]);

  const evaluatedMaxMaternelle = useMemo(() => {
    let sum = 0;
    const hasT1 = students.some((s) => fullGradesMap[s.id]?.T1 !== undefined);
    const hasT2 = students.some((s) => fullGradesMap[s.id]?.T2 !== undefined);
    const hasT3 = students.some((s) => fullGradesMap[s.id]?.T3 !== undefined);

    if (hasT1) sum += maxT1;
    if (hasT2) sum += maxT2;
    if (hasT3) sum += maxT3;

    return sum > 0 ? sum : maxAnnuelMaternelle;
  }, [students, fullGradesMap, maxT1, maxT2, maxT3, maxAnnuelMaternelle]);

  const currentMaxDenominator = isMaternelle
    ? calcBasis === 'annual'
      ? maxAnnuelMaternelle
      : evaluatedMaxMaternelle
    : calcBasis === 'annual'
    ? maxAnnuel
    : evaluatedMax;

  // Rangées d'élèves
  const rowsCount = includeBlankRows ? Math.max(30, students.length + 3) : students.length;
  const rows = Array.from({ length: rowsCount }).map((_, idx) => students[idx] || null);

  // Calcul des statistiques globales de la classe
  const studentStats = students.map((st) => {
    const grades = fullGradesMap[st.id] || {};
    if (isMaternelle) {
      const t1 = grades['T1'];
      const t2 = grades['T2'];
      const t3 = grades['T3'];
      const has = t1 !== undefined || t2 !== undefined || t3 !== undefined;
      const total = has ? (t1 || 0) + (t2 || 0) + (t3 || 0) : undefined;

      let studentPossible = 0;
      if (t1 !== undefined) studentPossible += maxT1;
      if (t2 !== undefined) studentPossible += maxT2;
      if (t3 !== undefined) studentPossible += maxT3;

      const denom =
        calcBasis === 'annual'
          ? maxAnnuelMaternelle
          : studentPossible > 0
          ? studentPossible
          : evaluatedMaxMaternelle;

      const pct = total !== undefined && denom > 0 ? (total / denom) * 100 : undefined;
      return { total, pct, has };
    } else {
      const p1 = grades['P1'];
      const p2 = grades['P2'];
      const ex1 = grades['EX1'];
      const p3 = grades['P3'];
      const p4 = grades['P4'];
      const ex2 = grades['EX2'];
      const hasS1 = p1 !== undefined || p2 !== undefined || ex1 !== undefined;
      const hasS2 = p3 !== undefined || p4 !== undefined || ex2 !== undefined;
      const s1 = hasS1 ? (p1 || 0) + (p2 || 0) + (ex1 || 0) : undefined;
      const s2 = hasS2 ? (p3 || 0) + (p4 || 0) + (ex2 || 0) : undefined;
      const total = hasS1 || hasS2 ? (s1 || 0) + (s2 || 0) : undefined;

      let studentPossible = 0;
      if (p1 !== undefined) studentPossible += maxP1;
      if (p2 !== undefined) studentPossible += maxP2;
      if (ex1 !== undefined) studentPossible += maxEX1;
      if (p3 !== undefined) studentPossible += maxP3;
      if (p4 !== undefined) studentPossible += maxP4;
      if (ex2 !== undefined) studentPossible += maxEX2;

      const denom =
        calcBasis === 'annual'
          ? maxAnnuel
          : studentPossible > 0
          ? studentPossible
          : evaluatedMax;

      const pct = total !== undefined && denom > 0 ? (total / denom) * 100 : undefined;
      return { total, pct, has: hasS1 || hasS2 };
    }
  });

  const ratedStats = studentStats.filter((s) => s.total !== undefined);
  const ratedCount = ratedStats.length;
  const sumScores = ratedStats.reduce((acc, s) => acc + (s.total || 0), 0);
  const classAvg = ratedCount > 0 ? sumScores / ratedCount : 0;
  const classAvgPct = currentMaxDenominator > 0 ? (classAvg / currentMaxDenominator) * 100 : 0;
  const maxObtained = ratedStats.length ? Math.max(...ratedStats.map((s) => s.total || 0)) : 0;
  const minObtained = ratedStats.length ? Math.min(...ratedStats.map((s) => s.total || 0)) : 0;
  const passCount = ratedStats.filter((s) => (s.pct || 0) >= 50).length;
  const successRate = ratedCount > 0 ? (passCount / ratedCount) * 100 : 0;

  const countGarcons = students.filter((s) => s.sexe === 'M').length;
  const countFilles = students.filter((s) => s.sexe === 'F').length;

  const schoolName = schoolConfig?.schoolName || 'COMPLEXE SCOLAIRE ZELDA TECH';
  const schoolProvince = schoolConfig?.province || 'KINSHASA';
  const schoolSubDiv = schoolConfig?.subDivision || 'FUNA';
  const schoolSecope = schoolConfig?.secopeCode || 'E-092834';
  const schoolArrete = schoolConfig?.arreteAgrement || 'N° MINEPST/CABMIN/0842/2021';
  const effectiveTeacher = teacherName || schoolConfig?.promoterName || 'Enseignant Titulaire';
  const effectiveDomaine =
    domaineName || (isMaternelle ? 'Activités de Développement' : 'Domaine Général / EPST RDC');

  const todayStr = new Date().toLocaleDateString('fr-CD', { day: '2-digit', month: 'long', year: 'numeric' });

  return (
    <DocumentViewerModal
      isOpen={isOpen}
      onClose={onClose}
      title="Feuille Officielle de Cotation · EPST RDC"
      subtitle={
        <span>
          {schoolName} • Classe : <strong>{cleanClassName}</strong> {salleName ? `(${salleName})` : ''} • Branche : <strong>{cleanDisciplineTitle}</strong>
        </span>
      }
      badge="EPST RDC"
      icon={FileText}
      defaultOrientation="landscape"
      allowOrientationChange={true}
      paperFormat="a4"
      documentTitleForExport={`Fiche_Cotation_${cleanClassName}_${cleanDisciplineTitle}`}
      extraActions={
        <div className="flex items-center gap-1.5 flex-wrap">
          {/* Bouton pour basculer la taille des infos clés de l'en-tête */}
          <button
            type="button"
            onClick={() => setIsHeaderLarge((v) => !v)}
            className="px-2 py-1 text-[11px] font-bold border rounded-none bg-slate-800 text-slate-200 hover:bg-slate-700 transition-colors flex items-center gap-1 cursor-pointer"
            title="Agrandir ou compacter les informations clés de l'en-tête (Classe, Discipline)"
          >
            <Type className="w-3 h-3 text-indigo-400" />
            <span>Titre : {isHeaderLarge ? 'Grand' : 'Normal'}</span>
          </button>

          {/* Bouton pour basculer le mode de calcul des pourcentages et mentions */}
          <button
            type="button"
            onClick={() => setCalcBasis((b) => (b === 'evaluated' ? 'annual' : 'evaluated'))}
            className="px-2 py-1 text-[11px] font-bold border rounded-none bg-slate-800 text-slate-200 hover:bg-slate-700 transition-colors flex items-center gap-1 cursor-pointer"
            title="Calcul des pourcentages et mentions sur les périodes cotées ou sur l'année entière"
          >
            <Calculator className="w-3 h-3 text-emerald-400" />
            <span>Base % : {calcBasis === 'evaluated' ? 'Pér. cotées' : 'Annuel'}</span>
          </button>

          <label className="flex items-center gap-1.5 text-xs text-slate-300 dark:text-slate-400 cursor-pointer select-none ml-1">
            <input
              type="checkbox"
              checked={includeBlankRows}
              onChange={(e) => setIncludeBlankRows(e.target.checked)}
              className="rounded-none cursor-pointer"
            />
            <span>Lignes vierges</span>
          </label>
        </div>
      }
    >
      {() => (
        <div
          id="printable-feuille-cotation"
          className="px-3 py-2.5 w-full bg-white text-slate-900"
          style={{
            fontFamily: "'Segoe UI', -apple-system, BlinkMacSystemFont, Tahoma, Geneva, Verdana, sans-serif",
            color: '#0f172a',
            boxSizing: 'border-box',
          }}
        >
          {/* CSS D'IMPRESSION RIGOUREUX A4 PAYSAGE HAUTE FIDÉLITÉ */}
          <style
            dangerouslySetInnerHTML={{
              __html: `
            @media print {
              @page {
                size: A4 landscape;
                margin: 3mm 3mm 3mm 3mm;
              }
              body {
                margin: 0 !important;
                padding: 0 !important;
                background: #ffffff !important;
                color: #000000 !important;
                -webkit-print-color-adjust: exact !important;
                print-color-adjust: exact !important;
              }
              .no-print {
                display: none !important;
              }
              #printable-feuille-cotation {
                width: 100% !important;
                max-width: none !important;
                padding: 0 !important;
                margin: 0 !important;
                box-shadow: none !important;
              }
              table {
                page-break-inside: auto;
                border-collapse: collapse !important;
                width: 100% !important;
                table-layout: fixed !important;
              }
              th, td {
                border: 0.5pt solid #64748b !important;
              }
              tr {
                page-break-inside: avoid;
                page-break-after: auto;
              }
              thead {
                display: table-header-group;
              }
              tfoot {
                display: table-footer-group;
              }
            }
          `,
            }}
          />

          {/* ── EN-TÊTE OFFICIEL DE LA RÉPUBLIQUE & ÉTABLISSEMENT AVEC INFOS EN GRAND SANS TRONQUAGE ── */}
          <div className="border-b border-slate-700 pb-1 mb-1.5">
            <div className="flex items-start justify-between gap-2">
              {/* BLOC GAUCHE (32%) : ARMOIRIES ET MINISTÈRE */}
              <div className="w-[32%] text-[7.5px] leading-[1.2] space-y-0.5 text-left shrink-0">
                <p className="font-extrabold text-[8.5px] tracking-wide uppercase text-slate-900">
                  RÉPUBLIQUE DÉMOCRATIQUE DU CONGO
                </p>
                <p className="font-semibold uppercase text-slate-700 text-[7px]">
                  MINISTÈRE DE L'ÉDUCATION NATIONALE ET NOUVELLE CITOYENNETÉ
                </p>
                <p className="text-slate-600">
                  PROVINCE ÉDUCATIONNELLE : <strong className="text-slate-800">{schoolProvince.toUpperCase()}</strong>
                </p>
                <p className="text-slate-600">
                  SOUS-DIVISION : <strong className="text-slate-800">{schoolSubDiv.toUpperCase()}</strong>
                </p>
                <p className="text-slate-600">
                  CODE SECOPE : <strong className="text-slate-800">{schoolSecope}</strong> • AGRÉMENT : <strong className="text-slate-800">{schoolArrete}</strong>
                </p>
              </div>

              {/* BLOC CENTRAL (33%) : ÉTABLISSEMENT ET TITRE DU DOCUMENT */}
              <div className="w-[33%] text-center space-y-0.5 px-1 shrink-0">
                <h1 className="text-sm font-extrabold tracking-wide uppercase text-slate-950 font-serif">
                  {schoolName}
                </h1>
                <div className="inline-block px-2.5 py-0.5 bg-slate-900 text-white font-bold text-[8.5px] uppercase tracking-wider">
                  {isMaternelle ? 'FEUILLE OFFICIELLE DE COTATION TRIMESTRIELLE' : 'FEUILLE OFFICIELLE DE COTATION PAR DISCIPLINE'}
                </div>
                <p className="text-[7.5px] font-semibold text-slate-600 tracking-wide uppercase">
                  {isMaternelle ? 'ÉVEIL ET DÉVELOPPEMENT DE LA PETITE ENFANCE' : 'ENSEIGNEMENT PRIMAIRE & SECONDAIRE GÉNÉRAL ET TECHNIQUE'}
                </p>
              </div>

              {/* BLOC DROIT (35%) : CONTEXTE DU COURS & TITULAIRE (INFOS CLÉS EN GRAND ET SANS DÉBORDEMENT) */}
              <div className="w-[35%] text-[8px] leading-tight space-y-1 text-left pl-3 border-l border-slate-300 shrink-0">
                {/* 1. CLASSE & SALLE EN GRAND */}
                <div className="flex items-baseline gap-1.5 flex-wrap">
                  <span className="text-[7.5px] uppercase font-bold text-slate-500 shrink-0">Classe :</span>
                  <strong className={`${isHeaderLarge ? 'text-[12px]' : 'text-[10px]'} font-black uppercase text-slate-950 tracking-tight truncate`} title={className}>
                    {cleanClassName}
                  </strong>
                  {salleName && (
                    <span className="text-[7.5px] font-mono px-1 py-0.2 rounded-none bg-slate-100 border border-slate-300 text-slate-700 shrink-0">
                      {salleName}
                    </span>
                  )}
                </div>

                {/* 2. DISCIPLINE / BRANCHE EN GRAND */}
                <div className="flex items-baseline gap-1.5 flex-wrap">
                  <span className="text-[7.5px] uppercase font-bold text-slate-500 shrink-0">Discipline :</span>
                  <strong className={`${isHeaderLarge ? 'text-[12px]' : 'text-[10px]'} font-black uppercase text-indigo-900 tracking-tight truncate`} title={disciplineName}>
                    {cleanDisciplineTitle}
                  </strong>
                  {disciplineCode && (
                    <span className="text-[7.5px] font-mono text-slate-500 shrink-0">[{disciplineCode}]</span>
                  )}
                </div>

                {/* 3. DOMAINE & CODE */}
                <div className="text-[7.5px] text-slate-600 truncate">
                  Domaine : <span className="text-slate-800 italic">{effectiveDomaine}</span>
                  {disciplineDetail && <span className="text-slate-500 ml-1">({disciplineDetail})</span>}
                </div>

                {/* 4. ENSEIGNANT & ANNÉE SCOLAIRE */}
                <div className="flex items-center justify-between text-[7.5px] pt-1 border-t border-slate-200">
                  <div className="truncate mr-2">
                    Enseignant(e) : <strong className="text-slate-900">{effectiveTeacher}</strong>
                  </div>
                  <div className="shrink-0 font-mono">
                    Année : <strong className="text-slate-900">{anneeScolaire}</strong>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* ── TABLEAU MATRICIEL DE COTATION AVEC CHIFFRES ARABES, SOUS-TITRES EMPILÉS ET ZÉRO SUPERPOSITION ── */}
          <div className="overflow-x-auto w-full">
            <table className="w-full border-collapse border border-slate-400 text-[8px] leading-tight" style={{ tableLayout: 'fixed' }}>
              {isMaternelle ? (
                /* COLGROUP MATERNELLE (10 COLONNES STRICTEMENT VERROUILLÉES) */
                <colgroup>
                  <col style={{ width: '3%' }} />   {/* N° */}
                  <col style={{ width: '23%' }} />  {/* Noms & Postnoms */}
                  <col style={{ width: '3.5%' }} /> {/* Sexe */}
                  <col style={{ width: '8%' }} />   {/* 1er Trim. (T1) */}
                  <col style={{ width: '8%' }} />   {/* 2ème Trim. (T2) */}
                  <col style={{ width: '8%' }} />   {/* 3ème Trim. (T3) */}
                  <col style={{ width: '9.5%' }} /> {/* Tot. Gén. */}
                  <col style={{ width: '7%' }} />   {/* % */}
                  <col style={{ width: '15%' }} />  {/* Appréciation */}
                  <col style={{ width: '15%' }} />  {/* Observations */}
                </colgroup>
              ) : (
                /* COLGROUP PRIMAIRE, CTEB ET HUMANITÉS (15 COLONNES STRICTEMENT VERROUILLÉES TOTAL = 100%) */
                <colgroup>
                  <col style={{ width: '3%' }} />   {/* 01: N° */}
                  <col style={{ width: '21%' }} />  {/* 02: Noms & Postnoms */}
                  <col style={{ width: '3.5%' }} /> {/* 03: Sexe */}
                  {/* S1 */}
                  <col style={{ width: '5%' }} />   {/* 04: 1ère P. */}
                  <col style={{ width: '5%' }} />   {/* 05: 2ème P. */}
                  <col style={{ width: '5.5%' }} /> {/* 06: Examen 1 */}
                  <col style={{ width: '5.5%' }} /> {/* 07: Tot. S1 */}
                  {/* S2 */}
                  <col style={{ width: '5%' }} />   {/* 08: 3ème P. */}
                  <col style={{ width: '5%' }} />   {/* 09: 4ème P. */}
                  <col style={{ width: '5.5%' }} /> {/* 10: Examen 2 */}
                  <col style={{ width: '5.5%' }} /> {/* 11: Tot. S2 */}
                  {/* Annuel */}
                  <col style={{ width: '6%' }} />   {/* 12: Tot. Gén. */}
                  <col style={{ width: '5%' }} />   {/* 13: % */}
                  <col style={{ width: '5.5%' }} /> {/* 14: Mention */}
                  {/* Observations */}
                  <col style={{ width: '14%' }} />  {/* 15: Observations */}
                </colgroup>
              )}

              <thead>
                {isMaternelle ? (
                  /* EN-TÊTE MATERNELLE (3 TRIMESTRES EN CHIFFRES ARABES) */
                  <>
                    <tr className="bg-slate-200 text-slate-900 font-bold uppercase text-center border-b border-slate-400">
                      <th className="border border-slate-400 py-1 px-0.5 text-center align-middle">N°</th>
                      <th className="border border-slate-400 py-1 px-1.5 text-left align-middle">NOMS, POSTNOMS &amp; PRÉNOMS DE L'ÉLÈVE</th>
                      <th className="border border-slate-400 py-1 px-0.5 text-center align-middle">SEXE</th>
                      <th className="border border-slate-400 py-1 px-0.5 text-center align-middle">
                        <div className="text-[7.5px] font-bold leading-tight">1er Trim.</div>
                        <div className="text-[6.5px] font-mono text-slate-500 font-normal">(T1)</div>
                      </th>
                      <th className="border border-slate-400 py-1 px-0.5 text-center align-middle">
                        <div className="text-[7.5px] font-bold leading-tight">2ème Trim.</div>
                        <div className="text-[6.5px] font-mono text-slate-500 font-normal">(T2)</div>
                      </th>
                      <th className="border border-slate-400 py-1 px-0.5 text-center align-middle">
                        <div className="text-[7.5px] font-bold leading-tight">3ème Trim.</div>
                        <div className="text-[6.5px] font-mono text-slate-500 font-normal">(T3)</div>
                      </th>
                      <th className="border border-slate-400 py-1 px-0.5 text-center align-middle bg-slate-300 font-extrabold">
                        <div className="text-[7.5px] font-black leading-tight text-slate-950">TOTAL GÉN.</div>
                      </th>
                      <th className="border border-slate-400 py-1 px-0.5 text-center align-middle bg-slate-300 font-extrabold">
                        <div className="text-[7.5px] font-black leading-tight text-slate-950">%</div>
                      </th>
                      <th className="border border-slate-400 py-1 px-1 text-center align-middle">APPRÉCIATION</th>
                      <th className="border border-slate-400 py-1 px-1.5 text-left align-middle">OBSERVATIONS</th>
                    </tr>
                    {/* LIGNE DES MAXIMA MATERNELLE HAUTE LISIBILITÉ */}
                    <tr className="border-b border-slate-500 text-center font-bold" style={{ backgroundColor: '#0f172a' }}>
                      <td className="border border-slate-500 py-0.5 px-0.5 text-center align-middle font-mono text-[8.5px]" style={{ backgroundColor: '#0f172a', color: '#ffffff' }}>MAX</td>
                      <td className="border border-slate-500 py-0.5 px-1.5 text-left align-middle font-bold tracking-wider text-[8px]" style={{ backgroundColor: '#0f172a', color: '#ffffff' }}>MAXIMA DES ACTIVITÉS</td>
                      <td className="border border-slate-500 py-0.5 px-0.5 text-center align-middle" style={{ backgroundColor: '#0f172a', color: '#ffffff' }}>–</td>
                      <td className="border border-slate-500 py-0.5 px-0.5 text-center align-middle font-mono text-[8.5px]" style={{ backgroundColor: '#0f172a', color: '#ffffff' }}>{maxT1}</td>
                      <td className="border border-slate-500 py-0.5 px-0.5 text-center align-middle font-mono text-[8.5px]" style={{ backgroundColor: '#0f172a', color: '#ffffff' }}>{maxT2}</td>
                      <td className="border border-slate-500 py-0.5 px-0.5 text-center align-middle font-mono text-[8.5px]" style={{ backgroundColor: '#0f172a', color: '#ffffff' }}>{maxT3}</td>
                      <td className="border border-slate-500 py-0.5 px-0.5 text-center align-middle font-mono text-[9px] font-extrabold" style={{ backgroundColor: '#1e293b', color: '#38bdf8' }}>
                        {calcBasis === 'evaluated' ? evaluatedMaxMaternelle : maxAnnuelMaternelle}
                      </td>
                      <td className="border border-slate-500 py-0.5 px-0.5 text-center align-middle font-mono text-[8.5px] font-extrabold" style={{ backgroundColor: '#1e293b', color: '#38bdf8' }}>100%</td>
                      <td className="border border-slate-500 py-0.5 px-0.5 text-center align-middle text-[7.5px]" style={{ backgroundColor: '#0f172a', color: '#f8fafc' }}>SEUIL 50%</td>
                      <td className="border border-slate-500 py-0.5 px-1.5 text-left align-middle italic font-normal text-[7px]" style={{ backgroundColor: '#0f172a', color: '#94a3b8' }}>
                        {calcBasis === 'evaluated' ? `Base évaluée (${evaluatedMaxMaternelle} pts)` : 'Base annuelle'}
                      </td>
                    </tr>
                  </>
                ) : (
                  /* EN-TÊTE PRIMAIRE, CTEB ET HUMANITÉS (CHIFFRES ARABES, SOUS-COLONNES EMPILÉES) */
                  <>
                    <tr className="bg-slate-200 text-slate-900 font-bold uppercase text-center border-b border-slate-400">
                      <th rowSpan={2} className="border border-slate-400 py-0.5 px-0.5 text-center align-middle text-[8px]">N°</th>
                      <th rowSpan={2} className="border border-slate-400 py-0.5 px-1.5 text-left align-middle text-[8.5px]">NOMS &amp; POSTNOMS DE L'ÉLÈVE</th>
                      <th rowSpan={2} className="border border-slate-400 py-0.5 px-0.5 text-center align-middle text-[8px]">SEXE</th>
                      <th colSpan={4} className="border border-slate-400 py-0.5 px-0.5 bg-slate-300 font-extrabold text-center align-middle text-[8.5px]">PREMIER SEMESTRE</th>
                      <th colSpan={4} className="border border-slate-400 py-0.5 px-0.5 bg-slate-200 font-extrabold text-center align-middle text-[8.5px]">DEUXIÈME SEMESTRE</th>
                      <th colSpan={3} className="border border-slate-400 py-0.5 px-0.5 bg-slate-300 font-extrabold text-center align-middle text-[8.5px]">RÉSULTAT ANNUEL</th>
                      <th rowSpan={2} className="border border-slate-400 py-0.5 px-1 text-left align-middle text-[8px]">OBSERVATIONS</th>
                    </tr>
                    <tr className="bg-slate-100 text-slate-900 uppercase text-center border-b border-slate-400">
                      {/* S1 : CHIFFRES ARABES 1ÈRE ET 2ÈME PÉRIODE */}
                      <th className="border border-slate-400 py-0.5 px-0.5 text-center align-middle">
                        <div className="text-[7px] font-bold leading-tight">1ère P.</div>
                        <div className="text-[6px] font-mono text-slate-500 font-normal">(P1)</div>
                      </th>
                      <th className="border border-slate-400 py-0.5 px-0.5 text-center align-middle">
                        <div className="text-[7px] font-bold leading-tight">2ème P.</div>
                        <div className="text-[6px] font-mono text-slate-500 font-normal">(P2)</div>
                      </th>
                      <th className="border border-slate-400 py-0.5 px-0.5 text-center align-middle">
                        <div className="text-[7px] font-bold leading-tight">Examen</div>
                        <div className="text-[6px] font-mono text-slate-500 font-normal">(EX1)</div>
                      </th>
                      <th className="border border-slate-400 py-0.5 px-0.5 bg-slate-200 text-center align-middle">
                        <div className="text-[7.5px] font-black leading-tight text-slate-900">Tot. S1</div>
                      </th>
                      {/* S2 : CHIFFRES ARABES 3ÈME ET 4ÈME PÉRIODE */}
                      <th className="border border-slate-400 py-0.5 px-0.5 text-center align-middle">
                        <div className="text-[7px] font-bold leading-tight">3ème P.</div>
                        <div className="text-[6px] font-mono text-slate-500 font-normal">(P3)</div>
                      </th>
                      <th className="border border-slate-400 py-0.5 px-0.5 text-center align-middle">
                        <div className="text-[7px] font-bold leading-tight">4ème P.</div>
                        <div className="text-[6px] font-mono text-slate-500 font-normal">(P4)</div>
                      </th>
                      <th className="border border-slate-400 py-0.5 px-0.5 text-center align-middle">
                        <div className="text-[7px] font-bold leading-tight">Examen</div>
                        <div className="text-[6px] font-mono text-slate-500 font-normal">(EX2)</div>
                      </th>
                      <th className="border border-slate-400 py-0.5 px-0.5 bg-slate-200 text-center align-middle">
                        <div className="text-[7.5px] font-black leading-tight text-slate-900">Tot. S2</div>
                      </th>
                      {/* TOTAL ANNUEL */}
                      <th className="border border-slate-400 py-0.5 px-0.5 bg-slate-300 text-center align-middle">
                        <div className="text-[7.5px] font-black leading-tight text-slate-900">Tot. Gén.</div>
                      </th>
                      <th className="border border-slate-400 py-0.5 px-0.5 bg-slate-300 text-center align-middle">
                        <div className="text-[7.5px] font-black leading-tight text-slate-900">%</div>
                      </th>
                      <th className="border border-slate-400 py-0.5 px-0.5 text-center align-middle">
                        <div className="text-[7.5px] font-bold leading-tight text-slate-900">Mention</div>
                      </th>
                    </tr>
                    {/* LIGNE DES MAXIMA GÉNÉRALE HAUTE LISIBILITÉ */}
                    <tr className="border-b border-slate-500 text-center font-bold" style={{ backgroundColor: '#0f172a' }}>
                      <td className="border border-slate-500 py-0.5 px-0.5 text-center align-middle font-mono text-[8px]" style={{ backgroundColor: '#0f172a', color: '#ffffff' }}>MAX</td>
                      <td className="border border-slate-500 py-0.5 px-1.5 text-left align-middle font-bold tracking-wider text-[8px]" style={{ backgroundColor: '#0f172a', color: '#ffffff' }}>MAXIMA DE LA BRANCHE</td>
                      <td className="border border-slate-500 py-0.5 px-0.5 text-center align-middle text-[8px]" style={{ backgroundColor: '#0f172a', color: '#ffffff' }}>–</td>
                      {/* S1 */}
                      <td className="border border-slate-500 py-0.5 px-0.5 font-mono text-[8.5px] text-center align-middle" style={{ backgroundColor: '#0f172a', color: '#ffffff' }}>{maxP1}</td>
                      <td className="border border-slate-500 py-0.5 px-0.5 font-mono text-[8.5px] text-center align-middle" style={{ backgroundColor: '#0f172a', color: '#ffffff' }}>{maxP2}</td>
                      <td className="border border-slate-500 py-0.5 px-0.5 font-mono text-[8.5px] text-center align-middle" style={{ backgroundColor: '#0f172a', color: '#ffffff' }}>{maxEX1}</td>
                      <td className="border border-slate-500 py-0.5 px-0.5 font-mono text-[9px] font-extrabold text-center align-middle" style={{ backgroundColor: '#1e293b', color: '#38bdf8' }}>{maxS1}</td>
                      {/* S2 */}
                      <td className="border border-slate-500 py-0.5 px-0.5 font-mono text-[8.5px] text-center align-middle" style={{ backgroundColor: '#0f172a', color: '#ffffff' }}>{maxP3}</td>
                      <td className="border border-slate-500 py-0.5 px-0.5 font-mono text-[8.5px] text-center align-middle" style={{ backgroundColor: '#0f172a', color: '#ffffff' }}>{maxP4}</td>
                      <td className="border border-slate-500 py-0.5 px-0.5 font-mono text-[8.5px] text-center align-middle" style={{ backgroundColor: '#0f172a', color: '#ffffff' }}>{maxEX2}</td>
                      <td className="border border-slate-500 py-0.5 px-0.5 font-mono text-[9px] font-extrabold text-center align-middle" style={{ backgroundColor: '#1e293b', color: '#38bdf8' }}>{maxS2}</td>
                      {/* ANNUEL */}
                      <td className="border border-slate-500 py-0.5 px-0.5 font-mono text-[9.5px] font-black text-center align-middle" style={{ backgroundColor: '#1e293b', color: '#38bdf8' }}>
                        {calcBasis === 'evaluated' ? evaluatedMax : maxAnnuel}
                      </td>
                      <td className="border border-slate-500 py-0.5 px-0.5 font-mono text-[9px] font-extrabold text-center align-middle" style={{ backgroundColor: '#1e293b', color: '#38bdf8' }}>100%</td>
                      <td className="border border-slate-500 py-0.5 px-0.5 text-[7px] font-bold text-center align-middle" style={{ backgroundColor: '#0f172a', color: '#f8fafc' }}>SEUIL 50%</td>
                      <td className="border border-slate-500 py-0.5 px-1.5 text-left align-middle italic font-normal text-[7px]" style={{ backgroundColor: '#0f172a', color: '#94a3b8' }}>
                        {calcBasis === 'evaluated' ? `Base cotée (${evaluatedMax} pts)` : 'Base annuelle'}
                      </td>
                    </tr>
                  </>
                )}
              </thead>
              <tbody>
                {rows.map((st, idx) => {
                  const num = String(idx + 1).padStart(2, '0');
                  const isBlank = !st;
                  const stGrades = st ? fullGradesMap[st.id] || {} : {};
                  const remark = st ? remarksMap[st.id] || '' : '';

                  if (isMaternelle) {
                    const t1 = stGrades['T1'];
                    const t2 = stGrades['T2'];
                    const t3 = stGrades['T3'];
                    const has = t1 !== undefined || t2 !== undefined || t3 !== undefined;
                    const totGen = has ? (t1 || 0) + (t2 || 0) + (t3 || 0) : undefined;

                    let studentPossible = 0;
                    if (t1 !== undefined) studentPossible += maxT1;
                    if (t2 !== undefined) studentPossible += maxT2;
                    if (t3 !== undefined) studentPossible += maxT3;

                    const denom =
                      calcBasis === 'annual'
                        ? maxAnnuelMaternelle
                        : studentPossible > 0
                        ? studentPossible
                        : evaluatedMaxMaternelle;

                    const pct = totGen !== undefined && denom > 0 ? (totGen / denom) * 100 : undefined;
                    const apprec = pct !== undefined ? getMaternelleAppreciation(pct) : null;

                    return (
                      <tr key={idx} className={`border-b border-slate-300 ${idx % 2 === 1 ? 'bg-slate-50/70' : 'bg-white'}`}>
                        <td className="border-r border-slate-300 py-0.5 px-0.5 font-mono font-semibold text-slate-700 text-center align-middle text-[8.5px]">{num}</td>
                        <td className="border-r border-slate-300 py-0.5 px-1.5 text-left font-semibold text-slate-900 truncate text-[8.5px] align-middle">
                          {st ? `${st.nom.toUpperCase()} ${st.postnom || ''} ${st.prenom}` : ''}
                        </td>
                        <td className="border-r border-slate-300 py-0.5 px-0.5 font-mono font-medium text-slate-800 text-center align-middle text-[8.5px]">{st ? st.sexe || '–' : ''}</td>
                        <td className="border-r border-slate-300 py-0.5 px-0.5 font-mono text-slate-900 text-center align-middle text-[8.5px]">{t1 !== undefined ? t1 : ''}</td>
                        <td className="border-r border-slate-300 py-0.5 px-0.5 font-mono text-slate-900 text-center align-middle text-[8.5px]">{t2 !== undefined ? t2 : ''}</td>
                        <td className="border-r border-slate-300 py-0.5 px-0.5 font-mono text-slate-900 text-center align-middle text-[8.5px]">{t3 !== undefined ? t3 : ''}</td>
                        <td className="border-r border-slate-300 py-0.5 px-0.5 font-mono font-bold text-slate-950 bg-slate-100 text-center align-middle text-[9px]">{totGen !== undefined ? totGen : ''}</td>
                        <td className="border-r border-slate-300 py-0.5 px-0.5 font-mono font-bold text-slate-900 bg-slate-100 text-center align-middle text-[8.5px]">{pct !== undefined ? `${pct.toFixed(1)}%` : ''}</td>
                        <td className="border-r border-slate-300 py-0.5 px-1 font-bold text-[8px] text-center align-middle">
                          {apprec ? <span className={apprec.color}>{apprec.code} — {apprec.label}</span> : ''}
                        </td>
                        <td className="py-0.5 px-1.5 text-left truncate text-slate-600 italic text-[7.5px] align-middle">{remark}</td>
                      </tr>
                    );
                  } else {
                    const p1 = stGrades['P1'];
                    const p2 = stGrades['P2'];
                    const ex1 = stGrades['EX1'];
                    const p3 = stGrades['P3'];
                    const p4 = stGrades['P4'];
                    const ex2 = stGrades['EX2'];

                    const hasS1 = p1 !== undefined || p2 !== undefined || ex1 !== undefined;
                    const hasS2 = p3 !== undefined || p4 !== undefined || ex2 !== undefined;
                    const totS1 = hasS1 ? (p1 || 0) + (p2 || 0) + (ex1 || 0) : undefined;
                    const totS2 = hasS2 ? (p3 || 0) + (p4 || 0) + (ex2 || 0) : undefined;
                    const totGen = hasS1 || hasS2 ? (totS1 || 0) + (totS2 || 0) : undefined;

                    let studentPossible = 0;
                    if (p1 !== undefined) studentPossible += maxP1;
                    if (p2 !== undefined) studentPossible += maxP2;
                    if (ex1 !== undefined) studentPossible += maxEX1;
                    if (p3 !== undefined) studentPossible += maxP3;
                    if (p4 !== undefined) studentPossible += maxP4;
                    if (ex2 !== undefined) studentPossible += maxEX2;

                    const denom =
                      calcBasis === 'annual'
                        ? maxAnnuel
                        : studentPossible > 0
                        ? studentPossible
                        : evaluatedMax;

                    const pct = totGen !== undefined && denom > 0 ? (totGen / denom) * 100 : undefined;
                    const mention = pct !== undefined ? getMentionText(pct) : null;

                    return (
                      <tr key={idx} className={`border-b border-slate-300 ${idx % 2 === 1 ? 'bg-slate-50/70' : 'bg-white'}`}>
                        <td className="border-r border-slate-300 py-0.5 px-0.5 font-mono font-semibold text-slate-700 text-center align-middle text-[8.5px]">{num}</td>
                        <td className="border-r border-slate-300 py-0.5 px-1.5 text-left font-semibold text-slate-900 truncate text-[8.5px] align-middle">
                          {st ? `${st.nom.toUpperCase()} ${st.postnom || ''} ${st.prenom}` : ''}
                        </td>
                        <td className="border-r border-slate-300 py-0.5 px-0.5 font-mono font-medium text-slate-800 text-center align-middle text-[8.5px]">{st ? st.sexe || '–' : ''}</td>
                        {/* S1 */}
                        <td className="border-r border-slate-300 py-0.5 px-0.5 font-mono text-slate-900 text-center align-middle text-[8.5px]">{p1 !== undefined ? p1 : ''}</td>
                        <td className="border-r border-slate-300 py-0.5 px-0.5 font-mono text-slate-900 text-center align-middle text-[8.5px]">{p2 !== undefined ? p2 : ''}</td>
                        <td className="border-r border-slate-300 py-0.5 px-0.5 font-mono text-slate-900 text-center align-middle text-[8.5px]">{ex1 !== undefined ? ex1 : ''}</td>
                        <td className="border-r border-slate-300 py-0.5 px-0.5 font-mono font-bold text-slate-950 bg-slate-100 text-center align-middle text-[9px]">{totS1 !== undefined ? totS1 : ''}</td>
                        {/* S2 */}
                        <td className="border-r border-slate-300 py-0.5 px-0.5 font-mono text-slate-900 text-center align-middle text-[8.5px]">{p3 !== undefined ? p3 : ''}</td>
                        <td className="border-r border-slate-300 py-0.5 px-0.5 font-mono text-slate-900 text-center align-middle text-[8.5px]">{p4 !== undefined ? p4 : ''}</td>
                        <td className="border-r border-slate-300 py-0.5 px-0.5 font-mono text-slate-900 text-center align-middle text-[8.5px]">{ex2 !== undefined ? ex2 : ''}</td>
                        <td className="border-r border-slate-300 py-0.5 px-0.5 font-mono font-bold text-slate-950 bg-slate-100 text-center align-middle text-[9px]">{totS2 !== undefined ? totS2 : ''}</td>
                        {/* ANNUEL */}
                        <td className="border-r border-slate-300 py-0.5 px-0.5 font-mono font-extrabold text-slate-950 bg-slate-200/80 text-center align-middle text-[9.5px]">{totGen !== undefined ? totGen : ''}</td>
                        <td className="border-r border-slate-300 py-0.5 px-0.5 font-mono font-bold text-slate-900 bg-slate-200/80 text-center align-middle text-[8.5px]">
                          {pct !== undefined ? `${pct.toFixed(1)}%` : ''}
                        </td>
                        <td className="border-r border-slate-300 py-0.5 px-0.5 text-center align-middle">
                          {mention ? (
                            <span
                              className={`font-black text-[8px] ${mention.color}`}
                              title={`${mention.code} — ${mention.label} (${pct?.toFixed(1)}%)`}
                            >
                              {mention.code}
                            </span>
                          ) : (
                            <span className="text-slate-300">–</span>
                          )}
                        </td>
                        <td className="py-0.5 px-1.5 text-left truncate text-slate-600 italic text-[7.5px] align-middle">{remark}</td>
                      </tr>
                    );
                  }
                })}
              </tbody>
            </table>
          </div>

          {/* ── STATISTIQUES OFFICIELLES DU COURS ET DE LA SALLE ── */}
          <div className="mt-1.5 p-1 bg-slate-50 border border-slate-300 text-[8px]">
            <div className="grid grid-cols-6 gap-1 text-center divide-x divide-slate-300 font-medium">
              <div>
                <span className="text-slate-500 block uppercase text-[7px] font-bold">Effectif Classe</span>
                <strong className="text-slate-900 font-mono text-[9.5px]">{students.length}</strong> (G: {countGarcons} | F: {countFilles})
              </div>
              <div>
                <span className="text-slate-500 block uppercase text-[7px] font-bold">Élèves Cotés</span>
                <strong className="text-indigo-900 font-mono text-[9.5px]">{ratedCount} / {students.length}</strong>
              </div>
              <div>
                <span className="text-slate-500 block uppercase text-[7px] font-bold">Moyenne Classe</span>
                <strong className="text-emerald-800 font-mono text-[9.5px]">{classAvg.toFixed(1)} / {currentMaxDenominator}</strong> ({classAvgPct.toFixed(1)}%)
              </div>
              <div>
                <span className="text-slate-500 block uppercase text-[7px] font-bold">Note Maximale</span>
                <strong className="text-emerald-800 font-mono text-[9.5px]">{maxObtained} / {currentMaxDenominator}</strong>
              </div>
              <div>
                <span className="text-slate-500 block uppercase text-[7px] font-bold">Note Minimale</span>
                <strong className="text-rose-800 font-mono text-[9.5px]">{minObtained} / {currentMaxDenominator}</strong>
              </div>
              <div>
                <span className="text-slate-500 block uppercase text-[7px] font-bold">Taux de Réussite (&ge;50%)</span>
                <strong className="text-purple-900 font-mono text-[9.5px]">{successRate.toFixed(1)}%</strong> ({passCount} reçus)
              </div>
            </div>
          </div>

          {/* ── BLOC DE SIGNATURES ET SCEAU OFFICIEL ── */}
          <div className="mt-1.5 pt-1 border-t border-slate-400 text-[8px]">
            <div className="flex justify-between items-center mb-1 text-[7.5px]">
              <span className="text-slate-500 italic">Document officiel certifié conforme aux grilles ministérielles de l'EPST RDC.</span>
              <span className="font-semibold text-slate-800">Fait à {schoolProvince}, le {todayStr}</span>
            </div>

            <div className="grid grid-cols-3 gap-4 text-center">
              {/* 1. Titulaire / Enseignant */}
              <div className="border-t border-slate-300 pt-0.5">
                <p className="font-bold uppercase text-[8.5px] text-slate-900">L'Enseignant(e) / Titulaire</p>
                <p className="text-[7.5px] text-slate-600">{effectiveTeacher}</p>
                <div className="h-9 flex items-end justify-center text-[7px] text-slate-400 italic">
                  Signature et date
                </div>
              </div>

              {/* 2. Directeur des Études */}
              <div className="border-t border-slate-300 pt-0.5">
                <p className="font-bold uppercase text-[8.5px] text-slate-900">Le Directeur des Études / Censeur</p>
                <p className="text-[7.5px] text-slate-600">Direction Pédagogique</p>
                <div className="h-9 flex items-end justify-center text-[7px] text-slate-400 italic">
                  Contrôle &amp; Visa
                </div>
              </div>

              {/* 3. Chef d'Établissement */}
              <div className="border-t border-slate-300 pt-0.5">
                <p className="font-bold uppercase text-[8.5px] text-slate-900">Le Chef d'Établissement</p>
                <p className="text-[7.5px] text-slate-600">{isMaternelle ? "Directeur(trice) d'École" : "Le Préfet des Études"}</p>
                <div className="h-9 flex items-end justify-center text-[7px] text-slate-400 italic">
                  Sceau de l'École &amp; Signature
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </DocumentViewerModal>
  );
};
