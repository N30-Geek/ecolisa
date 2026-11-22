import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  X, Search, CheckCircle2, AlertTriangle, ArrowRight, UserCheck,
  GraduationCap, RefreshCw, ShieldAlert, Wallet, Loader2, Sparkles,
  Filter, Check, Ban,
} from 'lucide-react';
import { LocalDatabaseService, emitDataChanged } from '../../services/localDatabase';
import { useSchoolConfig } from '../../hooks/useSchoolConfig';
import { CustomSelect } from '../common/CustomSelect';
import type {
  AnneeScolaireConfig,
  ClasseScolaire,
  Cote,
  Eleve,
  FactureEleve,
  LigneFacture,
} from '../../types';

export type ReinscriptionDecision = 'ADMIS' | 'REDOUBLANT' | 'FINALISTE';
export type DebtPolicy = 'REPORT_DETTE' | 'AUTORISER_SANS_REPORT' | 'BLOQUER_INSOLVABLES';

interface StudentReinscriptionRow {
  student: Eleve;
  sourceClassName: string;
  sourceOption: string;
  avgPct: number | null;
  gradesCount: number;
  invoiced: number;
  paid: number;
  debt: number;
  alreadyEnrolled: boolean;
  decision: ReinscriptionDecision;
  targetClassId: string;
  targetClassName: string;
  selected: boolean;
}

interface SmartReinscriptionModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultSourceYearId?: string;
  defaultTargetYearId?: string;
  onCompleted?: (summary: { reinscribedCount: number; carriedDebtsCount: number; targetYearName: string }) => void;
}

function normalizeStr(s?: string): string {
  return (s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

/**
 * Calcule le niveau suivant logique selon la nomenclature EPST RDC.
 * Retourne { nextLabel, isGraduating }
 */
function computeNextLevelEPST(className: string): { nextKeywords: string[]; isGraduating: boolean; fallbackName: string } {
  const n = normalizeStr(className);
  const numMatch = n.match(/(\d+)/);
  const num = numMatch ? parseInt(numMatch[1], 10) : 0;

  // Maternelle
  if (n.includes('maternelle') || n.includes('mat')) {
    if (num === 1) return { nextKeywords: ['2', 'maternelle'], isGraduating: false, fallbackName: 'Maternelle 2' };
    if (num === 2) return { nextKeywords: ['3', 'maternelle'], isGraduating: false, fallbackName: 'Maternelle 3' };
    return { nextKeywords: ['1', 'primaire'], isGraduating: false, fallbackName: '1ère Primaire' };
  }

  // Primaire (1 à 6)
  if (n.includes('primaire') || n.includes('prim')) {
    if (num >= 1 && num <= 5) {
      return { nextKeywords: [String(num + 1), 'primaire'], isGraduating: false, fallbackName: `${num + 1}ème Primaire` };
    }
    return { nextKeywords: ['7', 'cteb'], isGraduating: false, fallbackName: '7ème CTEB' };
  }

  // CTEB / Tronc commun (7e & 8e)
  if (n.includes('cteb') || n.includes('tronc') || num === 7 || num === 8) {
    if (num === 7) return { nextKeywords: ['8', 'cteb'], isGraduating: false, fallbackName: '8ème CTEB' };
    return { nextKeywords: ['1', 'humanit'], isGraduating: false, fallbackName: '1ère Humanités' };
  }

  // Humanités (1re à 4e nouveau système ou 3e à 6e ancien système)
  if (num >= 1 && num <= 3) {
    return { nextKeywords: [String(num + 1), 'humanit'], isGraduating: false, fallbackName: `${num + 1}ème Humanités` };
  }
  if (num === 4 || num === 6) {
    return { nextKeywords: [], isGraduating: true, fallbackName: 'Finaliste / Diplômé' };
  }
  if (num === 5) {
    return { nextKeywords: ['6'], isGraduating: false, fallbackName: '6ème Humanités' };
  }

  return { nextKeywords: [], isGraduating: false, fallbackName: className || 'Classe suivante' };
}

function findBestTargetClass(
  decision: ReinscriptionDecision,
  sourceClassName: string,
  sourceOption: string,
  targetClasses: ClasseScolaire[]
): { id: string; nom: string } {
  if (decision === 'FINALISTE') {
    return { id: '', nom: 'Sortant / Diplômé' };
  }

  const optNorm = normalizeStr(sourceOption);
  const srcNorm = normalizeStr(sourceClassName);

  if (decision === 'REDOUBLANT') {
    const exact = targetClasses.find(c => normalizeStr(c.nom) === srcNorm);
    if (exact) return { id: exact.id, nom: exact.nom };
    const partial = targetClasses.find(c => normalizeStr(c.nom).includes(srcNorm) || srcNorm.includes(normalizeStr(c.nom)));
    if (partial) return { id: partial.id, nom: partial.nom };
    return { id: targetClasses[0]?.id || '', nom: targetClasses[0]?.nom || sourceClassName };
  }

  const { nextKeywords, fallbackName } = computeNextLevelEPST(sourceClassName);
  if (nextKeywords.length > 0 && targetClasses.length > 0) {
    // 1. Correspondance niveau + option
    if (optNorm) {
      const withOpt = targetClasses.find(c => {
        const cn = normalizeStr(c.nom);
        const co = normalizeStr(c.optionCode || '');
        const levelMatch = nextKeywords.every(k => cn.includes(k));
        const optMatch = co === optNorm || cn.includes(optNorm);
        return levelMatch && optMatch;
      });
      if (withOpt) return { id: withOpt.id, nom: withOpt.nom };
    }
    // 2. Correspondance niveau seul
    const levelOnly = targetClasses.find(c => {
      const cn = normalizeStr(c.nom);
      return nextKeywords.every(k => cn.includes(k));
    });
    if (levelOnly) return { id: levelOnly.id, nom: levelOnly.nom };
    // 3. Correspondance sur le premier mot-clé (numéro)
    const numOnly = targetClasses.find(c => normalizeStr(c.nom).startsWith(nextKeywords[0]));
    if (numOnly) return { id: numOnly.id, nom: numOnly.nom };
  }

  return { id: targetClasses[0]?.id || '', nom: targetClasses[0]?.nom || fallbackName };
}

export const SmartReinscriptionModal: React.FC<SmartReinscriptionModalProps> = ({
  isOpen,
  onClose,
  defaultSourceYearId,
  defaultTargetYearId,
  onCompleted,
}) => {
  const { config } = useSchoolConfig();
  const currency = (config as any)?.displayCurrency || (config as any)?.currency || 'Fc';

  const [years, setYears] = useState<AnneeScolaireConfig[]>([]);
  const [sourceYearId, setSourceYearId] = useState<string>('');
  const [targetYearId, setTargetYearId] = useState<string>('');
  const [targetClasses, setTargetClasses] = useState<ClasseScolaire[]>([]);
  const [rows, setRows] = useState<StudentReinscriptionRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [executing, setExecuting] = useState(false);

  // Politiques & options
  const [debtPolicy, setDebtPolicy] = useState<DebtPolicy>('REPORT_DETTE');
  const [generateReinscriptionFee, setGenerateReinscriptionFee] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [classFilter, setClassFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ADMIS' | 'REDOUBLANT' | 'FINALISTE' | 'DEBT' | 'CLEAN' | 'ALREADY'>('ALL');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [progressMsg, setProgressMsg] = useState<string | null>(null);

  // Chargement initial des années
  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    setProgressMsg(null);
    (async () => {
      const list = await LocalDatabaseService.getSchoolYears();
      const safe = Array.isArray(list) ? list : [];
      setYears(safe);

      const src = defaultSourceYearId
        || safe.find(y => y.statut === 'EN_COURS')?.id
        || safe[0]?.id
        || '';
      setSourceYearId(src);

      const dst = defaultTargetYearId
        || safe.find(y => y.id !== src && y.statut === 'PLANIFIEE')?.id
        || safe.find(y => y.id !== src)?.id
        || '';
      setTargetYearId(dst);
    })();
  }, [isOpen, defaultSourceYearId, defaultTargetYearId]);

  // Analyse intelligente O(E + I + G + C) quand source/target changent
  useEffect(() => {
    if (!isOpen || !sourceYearId) return;
    let cancelled = false;
    setLoading(true);
    setErrorMsg(null);

    (async () => {
      try {
        const [allStudents, srcClasses, dstClasses, srcInvoices, allCotes] = await Promise.all([
          LocalDatabaseService.getEleves().catch(() => [] as Eleve[]),
          LocalDatabaseService.getClasses(sourceYearId).catch(() => [] as ClasseScolaire[]),
          targetYearId ? LocalDatabaseService.getClasses(targetYearId).catch(() => [] as ClasseScolaire[]) : Promise.resolve([] as ClasseScolaire[]),
          LocalDatabaseService.getInvoices(sourceYearId).catch(() => [] as FactureEleve[]),
          LocalDatabaseService.getCotes().catch(() => [] as Cote[]),
        ]);
        if (cancelled) return;

        const safeStudents = Array.isArray(allStudents) ? allStudents : [];
        const safeSrcClasses = Array.isArray(srcClasses) ? srcClasses : [];
        const safeDstClasses = Array.isArray(dstClasses) ? dstClasses : [];
        const safeInvoices = Array.isArray(srcInvoices) ? srcInvoices : [];
        const safeCotes = Array.isArray(allCotes) ? allCotes : [];

        setTargetClasses(safeDstClasses);

        const srcClassById = new Map<string, ClasseScolaire>();
        safeSrcClasses.forEach(c => { if (c?.id) srcClassById.set(c.id, c); });

        // Élèves de l'année source
        const sourceStudents = safeStudents.filter(
          e => e?.schoolYearId === sourceYearId || (e as any)?.anneeScolaireId === sourceYearId || !e?.schoolYearId
        );

        // Index anti-doublon des élèves déjà inscrits dans l'année cible
        const targetKeys = new Set<string>();
        if (targetYearId) {
          safeStudents
            .filter(e => e?.schoolYearId === targetYearId || (e as any)?.anneeScolaireId === targetYearId)
            .forEach(e => {
              const mat = e.registrationNumber || (e as any).matricule;
              if (mat) targetKeys.add(`m:${normalizeStr(mat)}`);
              targetKeys.add(`n:${normalizeStr(e.nom)}|${normalizeStr(e.prenom)}`);
            });
        }

        // Index O(1) factures par élève
        const financeByStudent = new Map<string, { invoiced: number; paid: number; debt: number }>();
        for (const inv of safeInvoices) {
          const sid = inv.eleveId || inv.studentId;
          if (!sid) continue;
          const total = Number(inv.montantTotal) || 0;
          const paid = Number(inv.montantPaye) || 0;
          const debt = Math.max(0, total - paid);
          const cur = financeByStudent.get(sid) || { invoiced: 0, paid: 0, debt: 0 };
          cur.invoiced += total;
          cur.paid += paid;
          cur.debt += debt;
          financeByStudent.set(sid, cur);
        }

        // Index O(1) cotes par élève (année source)
        const gradesByStudent = new Map<string, { sumPct: number; count: number }>();
        for (const c of safeCotes) {
          if (c.anneeScolaireId && c.anneeScolaireId !== sourceYearId) continue;
          const sid = c.eleveId || (c as any).studentId;
          if (!sid) continue;
          const max = Number(c.maxScore) || 20;
          const pct = max > 0 ? ((Number(c.score) || 0) / max) * 100 : 0;
          const cur = gradesByStudent.get(sid) || { sumPct: 0, count: 0 };
          cur.sumPct += pct;
          cur.count += 1;
          gradesByStudent.set(sid, cur);
        }

        const analyzed: StudentReinscriptionRow[] = sourceStudents.map(st => {
          const cls = st.classId ? srcClassById.get(st.classId) : undefined;
          const sourceClassName = cls?.nom || st.nomClasse || 'Non classé';
          const sourceOption = st.optionCode || st.optionEPST || cls?.optionCode || '';

          const fin = financeByStudent.get(st.id) || { invoiced: 0, paid: 0, debt: 0 };
          const gr = gradesByStudent.get(st.id);
          const avgPct = gr && gr.count > 0 ? Math.round((gr.sumPct / gr.count) * 10) / 10 : null;

          const stMat = st.registrationNumber || (st as any).matricule;
          const alreadyEnrolled =
            (!!stMat && targetKeys.has(`m:${normalizeStr(stMat)}`)) ||
            targetKeys.has(`n:${normalizeStr(st.nom)}|${normalizeStr(st.prenom)}`);

          const progression = computeNextLevelEPST(sourceClassName);
          let decision: ReinscriptionDecision = 'ADMIS';
          if (avgPct !== null && avgPct < 50) {
            decision = 'REDOUBLANT';
          } else if (st.statut === 'REDOUBLANT' && avgPct === null) {
            decision = 'REDOUBLANT';
          } else if (progression.isGraduating) {
            decision = 'FINALISTE';
          }

          const target = findBestTargetClass(decision, sourceClassName, sourceOption, safeDstClasses);
          const eligibleByDefault =
            !alreadyEnrolled &&
            decision !== 'FINALISTE' &&
            st.statut !== 'TRANSFERE' &&
            (debtPolicy !== 'BLOQUER_INSOLVABLES' || fin.debt <= 0);

          return {
            student: st,
            sourceClassName,
            sourceOption,
            avgPct,
            gradesCount: gr?.count || 0,
            invoiced: fin.invoiced,
            paid: fin.paid,
            debt: fin.debt,
            alreadyEnrolled,
            decision,
            targetClassId: target.id,
            targetClassName: target.nom,
            selected: eligibleByDefault,
          };
        });

        analyzed.sort((a, b) =>
          `${a.sourceClassName} ${a.student.nom}`.localeCompare(`${b.sourceClassName} ${b.student.nom}`)
        );
        setRows(analyzed);
      } catch (err: any) {
        if (!cancelled) setErrorMsg(err?.message || "Erreur lors de l'analyse des élèves.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => { cancelled = true; };
  }, [isOpen, sourceYearId, targetYearId, debtPolicy]);

  // Liste des classes source pour le filtre
  const sourceClassOptions = useMemo(() => {
    const names = Array.from(new Set(rows.map(r => r.sourceClassName))).sort();
    return [{ value: 'ALL', label: 'Toutes les classes' }, ...names.map(n => ({ value: n, label: n }))];
  }, [rows]);

  // Filtrage réactif
  const filteredRows = useMemo(() => {
    const q = normalizeStr(searchQuery);
    return rows.filter(r => {
      if (classFilter !== 'ALL' && r.sourceClassName !== classFilter) return false;
      if (statusFilter === 'ADMIS' && r.decision !== 'ADMIS') return false;
      if (statusFilter === 'REDOUBLANT' && r.decision !== 'REDOUBLANT') return false;
      if (statusFilter === 'FINALISTE' && r.decision !== 'FINALISTE') return false;
      if (statusFilter === 'DEBT' && r.debt <= 0) return false;
      if (statusFilter === 'CLEAN' && r.debt > 0) return false;
      if (statusFilter === 'ALREADY' && !r.alreadyEnrolled) return false;
      if (q) {
        const hay = normalizeStr(`${r.student.nom} ${r.student.postnom || ''} ${r.student.prenom} ${r.student.registrationNumber || ''} ${r.sourceClassName}`);
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [rows, searchQuery, classFilter, statusFilter]);

  // Statistiques synthétiques
  const stats = useMemo(() => {
    let admis = 0, redoublants = 0, finalistes = 0, withDebt = 0, totalDebt = 0, selectedCount = 0, already = 0;
    for (const r of rows) {
      if (r.decision === 'ADMIS') admis++;
      else if (r.decision === 'REDOUBLANT') redoublants++;
      else finalistes++;
      if (r.debt > 0) {
        withDebt++;
        totalDebt += r.debt;
      }
      if (r.alreadyEnrolled) already++;
      if (r.selected && !r.alreadyEnrolled && r.decision !== 'FINALISTE') selectedCount++;
    }
    return { total: rows.length, admis, redoublants, finalistes, withDebt, totalDebt, selectedCount, already };
  }, [rows]);

  const updateRowDecision = (studentId: string, nextDecision: ReinscriptionDecision) => {
    setRows(prev =>
      prev.map(r => {
        if (r.student.id !== studentId) return r;
        const target = findBestTargetClass(nextDecision, r.sourceClassName, r.sourceOption, targetClasses);
        return {
          ...r,
          decision: nextDecision,
          targetClassId: target.id,
          targetClassName: target.nom,
          selected: nextDecision === 'FINALISTE' ? false : r.selected,
        };
      })
    );
  };

  const updateRowTargetClass = (studentId: string, nextClassId: string) => {
    const cls = targetClasses.find(c => c.id === nextClassId);
    setRows(prev =>
      prev.map(r =>
        r.student.id === studentId
          ? { ...r, targetClassId: nextClassId, targetClassName: cls?.nom || r.targetClassName }
          : r
      )
    );
  };

  const toggleRowSelected = (studentId: string) => {
    setRows(prev =>
      prev.map(r => {
        if (r.student.id !== studentId) return r;
        if (r.alreadyEnrolled || r.decision === 'FINALISTE') return r;
        if (debtPolicy === 'BLOQUER_INSOLVABLES' && r.debt > 0) return r;
        return { ...r, selected: !r.selected };
      })
    );
  };

  const bulkSelect = (mode: 'ELIGIBLE' | 'CLEAN_ONLY' | 'NONE') => {
    const visibleIds = new Set(filteredRows.map(r => r.student.id));
    setRows(prev =>
      prev.map(r => {
        if (!visibleIds.has(r.student.id)) return r;
        if (mode === 'NONE') return { ...r, selected: false };
        if (r.alreadyEnrolled || r.decision === 'FINALISTE') return { ...r, selected: false };
        if (mode === 'CLEAN_ONLY') return { ...r, selected: r.debt <= 0 };
        if (debtPolicy === 'BLOQUER_INSOLVABLES' && r.debt > 0) return { ...r, selected: false };
        return { ...r, selected: true };
      })
    );
  };

  const handleExecuteReinscription = async () => {
    setErrorMsg(null);
    const sourceYear = years.find(y => y.id === sourceYearId);
    const targetYear = years.find(y => y.id === targetYearId);

    if (!sourceYear || !targetYear) {
      setErrorMsg('Veuillez sélectionner une année source et une année cible distinctes.');
      return;
    }
    if (sourceYear.id === targetYear.id) {
      setErrorMsg("L'année cible doit être différente de l'année source.");
      return;
    }

    const toProcess = rows.filter(
      r =>
        r.selected &&
        !r.alreadyEnrolled &&
        r.decision !== 'FINALISTE' &&
        (debtPolicy !== 'BLOQUER_INSOLVABLES' || r.debt <= 0)
    );

    if (toProcess.length === 0) {
      setErrorMsg('Aucun élève éligible sélectionné pour la réinscription.');
      return;
    }

    setExecuting(true);
    let reinscribedCount = 0;
    let carriedDebtsCount = 0;
    const todayIso = new Date().toISOString().split('T')[0];

    try {
      for (let i = 0; i < toProcess.length; i++) {
        const r = toProcess[i];
        setProgressMsg(`Réinscription ${i + 1} / ${toProcess.length} — ${r.student.prenom} ${r.student.nom}...`);

        const newStudentId = `st_re_${Date.now()}_${i}_${Math.floor(Math.random() * 1000)}`;
        const nextEleve: Eleve = {
          ...r.student,
          id: newStudentId,
          schoolYearId: targetYear.id,
          classId: r.targetClassId || r.student.classId,
          nomClasse: r.targetClassName || r.student.nomClasse,
          statut: r.decision === 'REDOUBLANT' ? 'REDOUBLANT' : 'ACTIF',
          dateInscription: todayIso,
        };

        await LocalDatabaseService.addEleve(nextEleve);
        reinscribedCount++;

        // 1. Report automatique de la dette antérieure si activé
        if (debtPolicy === 'REPORT_DETTE' && r.debt > 0) {
          const line: LigneFacture = {
            id: `l_arr_${Date.now()}_${i}`,
            invoiceId: '',
            feeTypeId: 'fee_arrieres_reportes',
            nom: `Arriérés reportés — Année ${sourceYear.nom}`,
            montant: r.debt,
            devise: currency,
            categorie: 'AUTRE',
          };
          const arrInv: FactureEleve = {
            id: `inv_arr_${newStudentId}`,
            numeroFacture: `ARR-${Date.now()}-${i}`,
            studentId: newStudentId,
            eleveId: newStudentId,
            nomEleve: `${nextEleve.prenom} ${nextEleve.nom}`,
            anneeScolaireId: targetYear.id,
            anneeScolaire: targetYear.nom,
            nomClasse: nextEleve.nomClasse,
            statut: 'NON_PAYE',
            devise: currency,
            montantTotal: r.debt,
            montantPaye: 0,
            dateEcheance: targetYear.debut || todayIso,
            lignes: [line],
          };
          await LocalDatabaseService.addInvoice(arrInv);
          carriedDebtsCount++;
        }

        // 2. Facture de frais de réinscription si configurée sur l'année cible
        if (generateReinscriptionFee && Number(targetYear.fraisReinscription) > 0) {
          const amount = Number(targetYear.fraisReinscription);
          const line: LigneFacture = {
            id: `l_reinsc_${Date.now()}_${i}`,
            invoiceId: '',
            feeTypeId: 'fee_reinscription',
            nom: `Frais de réinscription — ${targetYear.nom}`,
            montant: amount,
            devise: currency,
            categorie: 'FRAIS_REINSCRIPTION',
          };
          const feeInv: FactureEleve = {
            id: `inv_re_${newStudentId}`,
            numeroFacture: `REINSC-${Date.now()}-${i}`,
            studentId: newStudentId,
            eleveId: newStudentId,
            nomEleve: `${nextEleve.prenom} ${nextEleve.nom}`,
            anneeScolaireId: targetYear.id,
            anneeScolaire: targetYear.nom,
            nomClasse: nextEleve.nomClasse,
            statut: 'NON_PAYE',
            devise: currency,
            montantTotal: amount,
            montantPaye: 0,
            dateEcheance: targetYear.debut || todayIso,
            lignes: [line],
          };
          await LocalDatabaseService.addInvoice(feeInv);
        }
      }

      // Trace d'audit
      try {
        const curUser = LocalDatabaseService.getCurrentUser();
        await LocalDatabaseService.addAuditEntry({
          userId: curUser?.id,
          userNom: curUser?.nom || 'Direction',
          userRole: curUser?.role,
          action: 'CREATION',
          module: 'ELEVES',
          entite: 'Réinscription Intelligente en Lot',
          entiteId: targetYear.id,
          details: {
            anneeSource: sourceYear.nom,
            anneeCible: targetYear.nom,
            reinscribedCount,
            carriedDebtsCount,
            debtPolicy,
          },
        });
      } catch {
        // non bloquant
      }

      emitDataChanged('eleves');
      emitDataChanged('invoices');

      if (onCompleted) {
        onCompleted({
          reinscribedCount,
          carriedDebtsCount,
          targetYearName: targetYear.nom,
        });
      }
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Erreur lors de la réinscription.');
    } finally {
      setExecuting(false);
      setProgressMsg(null);
    }
  };

  if (!isOpen) return null;

  const targetClassOptions = targetClasses.map(c => ({ value: c.id, label: c.nom }));

  return createPortal(
    <div
      className="fixed inset-0 z-[10060] bg-slate-950/70 backdrop-blur-[2px] flex items-center justify-center p-2.5 sm:p-4 overflow-y-auto animate-fade-in"
      onClick={e => { if (e.target === e.currentTarget && !executing) onClose(); }}
    >
      <div
        className="w-full max-w-6xl max-h-[94vh] flex flex-col border shadow-2xl overflow-hidden animate-scale-in"
        style={{
          background: 'var(--bg-surface)',
          borderColor: 'var(--border-strong, var(--border))',
          borderRadius: 'var(--radius-lg, 12px)',
        }}
      >
        {/* ── HEADER ── */}
        <div
          className="flex items-center justify-between gap-3 px-5 py-3.5 border-b shrink-0 flex-wrap"
          style={{ borderColor: 'var(--border)', background: 'var(--bg-sunken)' }}
        >
          <div className="flex items-center gap-3">
            <div
              className="w-10 h-10 flex items-center justify-center border shrink-0"
              style={{
                borderRadius: 'var(--radius-md, 8px)',
                background: 'color-mix(in srgb, var(--brand-600, #4f46e5) 12%, transparent)',
                color: 'var(--brand-600, #4f46e5)',
                borderColor: 'color-mix(in srgb, var(--brand-600, #4f46e5) 28%, transparent)',
              }}
            >
              <GraduationCap className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-black tracking-tight" style={{ color: 'var(--text-primary)' }}>
                Réinscription Intelligente & Passage de Classe
              </h2>
              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Analyse automatique des résultats (Admis / Redoublant / Finaliste), vérification des dettes antérieures et anti-doublon.
              </p>
            </div>
          </div>

          <button type="button" onClick={onClose} disabled={executing} className="btn-secondary !p-2" title="Fermer">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* ── BARRE DE PARAMÉTRAGE (ANNÉES + POLITIQUE DETTES) ── */}
        <div
          className="px-5 py-3.5 border-b space-y-3 shrink-0"
          style={{ borderColor: 'var(--border)', background: 'var(--bg-surface)' }}
        >
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
            <div className="md:col-span-3">
              <label className="block text-[10px] font-black uppercase tracking-wider mb-1" style={{ color: 'var(--text-muted)' }}>
                Année source (Origine)
              </label>
              <CustomSelect
                variant="boxed"
                size="sm"
                options={years.map(y => ({ value: y.id, label: `${y.nom} (${y.statut})` }))}
                value={sourceYearId}
                onChange={setSourceYearId}
              />
            </div>

            <div className="md:col-span-1 hidden md:flex items-center justify-center pb-2">
              <ArrowRight className="w-4 h-4" style={{ color: 'var(--brand-600, #4f46e5)' }} />
            </div>

            <div className="md:col-span-3">
              <label className="block text-[10px] font-black uppercase tracking-wider mb-1" style={{ color: 'var(--text-muted)' }}>
                Année cible (Nouvelle année)
              </label>
              <CustomSelect
                variant="boxed"
                size="sm"
                options={years
                  .filter(y => y.id !== sourceYearId)
                  .map(y => ({ value: y.id, label: `${y.nom} (${y.statut})` }))}
                value={targetYearId}
                onChange={setTargetYearId}
              />
            </div>

            <div className="md:col-span-3">
              <label className="block text-[10px] font-black uppercase tracking-wider mb-1" style={{ color: 'var(--text-muted)' }}>
                Politique face aux dettes
              </label>
              <CustomSelect
                variant="boxed"
                size="sm"
                options={[
                  { value: 'REPORT_DETTE', label: 'Autoriser & reporter la dette' },
                  { value: 'AUTORISER_SANS_REPORT', label: 'Autoriser sans report' },
                  { value: 'BLOQUER_INSOLVABLES', label: 'Bloquer les insolvables' },
                ]}
                value={debtPolicy}
                onChange={v => setDebtPolicy(v as DebtPolicy)}
              />
            </div>

            <div className="md:col-span-2 flex items-center">
              <label
                className="flex items-center gap-2 px-2.5 py-2 border text-[11px] font-bold cursor-pointer w-full"
                style={{
                  borderColor: generateReinscriptionFee ? 'var(--brand-600, #4f46e5)' : 'var(--border)',
                  background: generateReinscriptionFee ? 'color-mix(in srgb, var(--brand-600, #4f46e5) 7%, transparent)' : 'var(--bg-sunken)',
                  borderRadius: 'var(--radius-md, 8px)',
                  color: 'var(--text-primary)',
                }}
              >
                <input
                  type="checkbox"
                  checked={generateReinscriptionFee}
                  onChange={e => setGenerateReinscriptionFee(e.target.checked)}
                  style={{ accentColor: 'var(--brand-600, #4f46e5)' }}
                />
                <span className="truncate">Frais réinscr.</span>
              </label>
            </div>
          </div>

          {/* Mini KPIs de vérification */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            {[
              { label: 'Élèves analysés', val: stats.total, color: 'var(--text-primary)' },
              { label: 'Admis (Classe sup.)', val: stats.admis, color: '#10b981' },
              { label: 'Redoublants', val: stats.redoublants, color: '#f59e0b' },
              { label: 'Avec dette impayée', val: `${stats.withDebt} (${stats.totalDebt.toLocaleString('fr-FR')} ${currency})`, color: '#e11d48' },
              { label: 'Prêts à réinscrire', val: stats.selectedCount, color: 'var(--brand-600, #4f46e5)' },
            ].map(k => (
              <div
                key={k.label}
                className="px-3 py-2 border"
                style={{
                  background: 'var(--bg-sunken)',
                  borderColor: 'var(--border)',
                  borderRadius: 'var(--radius-md, 8px)',
                }}
              >
                <p className="text-[9.5px] font-black uppercase tracking-wider truncate" style={{ color: 'var(--text-muted)' }}>
                  {k.label}
                </p>
                <p className="text-xs font-black mt-0.5 truncate" style={{ color: k.color }}>
                  {k.val}
                </p>
              </div>
            ))}
          </div>

          {/* Barre de recherche & filtres */}
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2 flex-wrap flex-1 min-w-[260px]">
              <div className="relative flex-1 min-w-[200px] max-w-sm">
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  placeholder="Rechercher un élève, matricule, classe..."
                  className="input w-full"
                  style={{ paddingLeft: '34px' }}
                />
              </div>
              <div className="w-44">
                <CustomSelect
                  variant="boxed"
                  size="sm"
                  options={sourceClassOptions}
                  value={classFilter}
                  onChange={setClassFilter}
                />
              </div>
              <div className="w-44">
                <CustomSelect
                  variant="boxed"
                  size="sm"
                  options={[
                    { value: 'ALL', label: 'Tous les statuts' },
                    { value: 'ADMIS', label: 'Admis uniquement' },
                    { value: 'REDOUBLANT', label: 'Redoublants uniquement' },
                    { value: 'FINALISTE', label: 'Finalistes / Sortants' },
                    { value: 'DEBT', label: 'Avec dette impayée' },
                    { value: 'CLEAN', label: 'En ordre financièrement' },
                    { value: 'ALREADY', label: 'Déjà réinscrits' },
                  ]}
                  value={statusFilter}
                  onChange={v => setStatusFilter(v as any)}
                />
              </div>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              <button type="button" onClick={() => bulkSelect('ELIGIBLE')} className="btn-secondary !py-1.5 !px-2.5 text-[11px]">
                <Check className="w-3 h-3" /> Tous éligibles
              </button>
              <button type="button" onClick={() => bulkSelect('CLEAN_ONLY')} className="btn-secondary !py-1.5 !px-2.5 text-[11px] text-emerald-600">
                <Wallet className="w-3 h-3" /> En ordre uniquement
              </button>
              <button type="button" onClick={() => bulkSelect('NONE')} className="btn-secondary !py-1.5 !px-2.5 text-[11px]">
                Aucun
              </button>
            </div>
          </div>

          {errorMsg && (
            <div
              className="p-2.5 border border-rose-500/35 bg-rose-500/10 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center gap-2"
              style={{ borderRadius: 'var(--radius-md, 8px)' }}
            >
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}
        </div>

        {/* ── TABLEAU DES ÉLÈVES ANALYSÉS ── */}
        <div className="flex-1 overflow-y-auto">
          {!targetYearId ? (
            <div className="p-10 text-center space-y-2">
              <AlertTriangle className="w-8 h-8 mx-auto text-amber-500" />
              <p className="text-sm font-black" style={{ color: 'var(--text-primary)' }}>
                Aucune année scolaire cible disponible
              </p>
              <p className="text-xs max-w-md mx-auto" style={{ color: 'var(--text-muted)' }}>
                Créez d'abord la nouvelle année scolaire (ex : 2026–2027) dans le menu Années Scolaires pour pouvoir y réinscrire vos élèves.
              </p>
            </div>
          ) : loading ? (
            <div className="p-12 flex flex-col items-center justify-center gap-2 text-xs" style={{ color: 'var(--text-muted)' }}>
              <Loader2 className="w-6 h-6 animate-spin" style={{ color: 'var(--brand-600, #4f46e5)' }} />
              <span>Analyse des résultats scolaires et des soldes financiers en cours...</span>
            </div>
          ) : filteredRows.length === 0 ? (
            <div className="p-10 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
              Aucun élève ne correspond aux filtres actuels.
            </div>
          ) : (
            <table className="w-full text-left text-xs border-collapse">
              <thead className="sticky top-0 z-10">
                <tr
                  className="border-b text-[10px] font-black uppercase tracking-wider"
                  style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)', color: 'var(--text-muted)' }}
                >
                  <th className="py-2.5 px-3 w-10 text-center">Choix</th>
                  <th className="py-2.5 px-3">Élève & Matricule</th>
                  <th className="py-2.5 px-3">Classe Source</th>
                  <th className="py-2.5 px-3 text-center">Moyenne</th>
                  <th className="py-2.5 px-3">Vérif. Financière</th>
                  <th className="py-2.5 px-3">Décision</th>
                  <th className="py-2.5 px-3">Classe Cible</th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: 'var(--border)' }}>
                {filteredRows.map(r => {
                  const isBlockedByDebt = debtPolicy === 'BLOQUER_INSOLVABLES' && r.debt > 0;
                  const disabled = r.alreadyEnrolled || r.decision === 'FINALISTE' || isBlockedByDebt;
                  return (
                    <tr
                      key={r.student.id}
                      className="transition-colors hover:bg-slate-500/5"
                      style={{
                        opacity: disabled ? 0.62 : 1,
                        background: r.selected && !disabled
                          ? 'color-mix(in srgb, var(--brand-600, #4f46e5) 5%, transparent)'
                          : undefined,
                      }}
                    >
                      <td className="py-2 px-3 text-center">
                        <input
                          type="checkbox"
                          checked={r.selected && !disabled}
                          disabled={disabled}
                          onChange={() => toggleRowSelected(r.student.id)}
                          className="w-4 h-4 cursor-pointer"
                          style={{ accentColor: 'var(--brand-600, #4f46e5)' }}
                        />
                      </td>

                      <td className="py-2 px-3">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-black" style={{ color: 'var(--text-primary)' }}>
                            {r.student.nom} {r.student.postnom || ''} {r.student.prenom}
                          </span>
                          {r.alreadyEnrolled && (
                            <span className="text-[9.5px] font-black px-1.5 py-0.5 rounded-full bg-sky-500/15 text-sky-600 dark:text-sky-400">
                              Déjà réinscrit
                            </span>
                          )}
                        </div>
                        <p className="text-[10px] font-mono" style={{ color: 'var(--text-muted)' }}>
                          {r.student.registrationNumber || 'Sans matricule'}
                        </p>
                      </td>

                      <td className="py-2 px-3 font-semibold" style={{ color: 'var(--text-secondary)' }}>
                        {r.sourceClassName}
                      </td>

                      <td className="py-2 px-3 text-center">
                        {r.avgPct !== null ? (
                          <span
                            className={`font-mono font-black px-2 py-0.5 rounded text-[11px] ${
                              r.avgPct >= 50
                                ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                                : 'bg-rose-500/12 text-rose-700 dark:text-rose-300'
                            }`}
                          >
                            {r.avgPct.toFixed(1)} %
                          </span>
                        ) : (
                          <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>Sans cotes</span>
                        )}
                      </td>

                      <td className="py-2 px-3 whitespace-nowrap">
                        {r.debt > 0 ? (
                          <div className="inline-flex items-center gap-1.5 text-rose-600 dark:text-rose-400 font-black">
                            <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                            <span>Dette : {r.debt.toLocaleString('fr-FR')} {currency}</span>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-bold">
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                            <span>En ordre</span>
                          </div>
                        )}
                      </td>

                      <td className="py-2 px-3">
                        <select
                          value={r.decision}
                          disabled={r.alreadyEnrolled}
                          onChange={e => updateRowDecision(r.student.id, e.target.value as ReinscriptionDecision)}
                          className="input !py-1 !px-2 text-[11px] font-bold"
                        >
                          <option value="ADMIS">Admis (Passe)</option>
                          <option value="REDOUBLANT">Redoublant</option>
                          <option value="FINALISTE">Finaliste / Sortant</option>
                        </select>
                      </td>

                      <td className="py-2 px-3">
                        {r.decision === 'FINALISTE' ? (
                          <span className="text-[11px] font-bold" style={{ color: 'var(--text-muted)' }}>
                            Diplômé / Sortant
                          </span>
                        ) : targetClassOptions.length > 0 ? (
                          <select
                            value={r.targetClassId}
                            disabled={r.alreadyEnrolled}
                            onChange={e => updateRowTargetClass(r.student.id, e.target.value)}
                            className="input !py-1 !px-2 text-[11px] font-bold max-w-[190px]"
                          >
                            {targetClassOptions.map(opt => (
                              <option key={opt.value} value={opt.value}>{opt.label}</option>
                            ))}
                          </select>
                        ) : (
                          <span className="text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                            {r.targetClassName}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {/* ── FOOTER ── */}
        <div
          className="flex items-center justify-between gap-3 px-5 py-3.5 border-t shrink-0 flex-wrap"
          style={{ borderColor: 'var(--border)', background: 'var(--bg-sunken)' }}
        >
          <div className="text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
            {progressMsg ? (
              <span className="inline-flex items-center gap-2 font-bold" style={{ color: 'var(--brand-600, #4f46e5)' }}>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                {progressMsg}
              </span>
            ) : (
              <span>
                <strong>{stats.selectedCount}</strong> élève(s) sélectionné(s) ·{' '}
                {debtPolicy === 'REPORT_DETTE'
                  ? 'Dettes reportées automatiquement en facture d’arriérés'
                  : debtPolicy === 'BLOQUER_INSOLVABLES'
                  ? 'Élèves avec dette bloqués'
                  : 'Dettes non reportées'}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button type="button" onClick={onClose} disabled={executing} className="btn-secondary">
              Annuler
            </button>
            <button
              type="button"
              onClick={handleExecuteReinscription}
              disabled={executing || loading || !targetYearId || stats.selectedCount === 0}
              className="btn-primary"
            >
              {executing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Réinscription en cours...</span>
                </>
              ) : (
                <>
                  <UserCheck className="w-4 h-4" />
                  <span>Valider la Réinscription ({stats.selectedCount})</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
