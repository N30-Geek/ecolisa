import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Layers, Download, ChevronDown, ChevronUp, RefreshCw } from 'lucide-react';
import { LocalDatabaseService } from '../../services/localDatabase';
import { useSchoolConfig } from '../../hooks/useSchoolConfig';
import { getInvoiceTotal, getInvoicePaid } from '../../utils/financeCalculations';
import type { ClasseScolaire, Eleve, FactureEleve, TransactionPaiement } from '../../types';

export type FinanceCycleKey = 'ALL' | 'MATERNELLE' | 'PRIMAIRE' | 'SECONDAIRE_CTEB' | 'HUMANITES';

interface CycleRow {
  code: Exclude<FinanceCycleKey, 'ALL'>;
  label: string;
  color: string;
  studentsCount: number;
  invoicesCount: number;
  invoiced: number;
  paid: number;
  remaining: number;
  recoveryRate: number;
}

const CYCLES_META: { code: Exclude<FinanceCycleKey, 'ALL'>; label: string; color: string }[] = [
  { code: 'MATERNELLE', label: 'Maternelle', color: '#ec4899' },
  { code: 'PRIMAIRE', label: 'Primaire', color: '#10b981' },
  { code: 'SECONDAIRE_CTEB', label: 'Secondaire (7e/8e CTEB)', color: '#0284c7' },
  { code: 'HUMANITES', label: 'Humanités', color: '#6366f1' },
];

function inferCycle(cycleId?: string, className?: string): Exclude<FinanceCycleKey, 'ALL'> {
  const c = `${cycleId || ''} ${className || ''}`.toUpperCase();
  if (c.includes('MATERNELLE') || c.includes('PRESCHOOL') || c.startsWith('MAT')) return 'MATERNELLE';
  if (c.includes('PRIMAIRE') || c.startsWith('PRI')) return 'PRIMAIRE';
  if (c.includes('CTEB') || c.includes('7ÈME') || c.includes('7EME') || c.includes('8ÈME') || c.includes('8EME')) return 'SECONDAIRE_CTEB';
  return 'HUMANITES';
}

interface CycleFinanceBreakdownCardProps {
  activeSchoolYear?: string;
  selectedCycle: FinanceCycleKey;
  onSelectCycle: (cycle: FinanceCycleKey) => void;
}

export const CycleFinanceBreakdownCard: React.FC<CycleFinanceBreakdownCardProps> = ({
  activeSchoolYear,
  selectedCycle,
  onSelectCycle,
}) => {
  const { currency, format } = useSchoolConfig();
  const [expanded, setExpanded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [rows, setRows] = useState<CycleRow[]>([]);

  const loadBreakdown = useCallback(async () => {
    setLoading(true);
    try {
      const [invoices, payments, students, classes] = await Promise.all([
        LocalDatabaseService.getInvoices(activeSchoolYear).catch(() => [] as FactureEleve[]),
        LocalDatabaseService.getPayments().catch(() => [] as TransactionPaiement[]),
        LocalDatabaseService.getEleves().catch(() => [] as Eleve[]),
        LocalDatabaseService.getClasses().catch(() => [] as ClasseScolaire[]),
      ]);

      const classById = new Map<string, ClasseScolaire>();
      (classes || []).forEach(c => { if (c?.id) classById.set(c.id, c); });

      const studentById = new Map<string, Eleve>();
      (students || []).forEach(s => { if (s?.id) studentById.set(s.id, s); });

      const paymentsByInv = new Map<string, TransactionPaiement[]>();
      (payments || []).forEach(p => {
        if (!p?.invoiceId) return;
        const arr = paymentsByInv.get(p.invoiceId);
        if (arr) arr.push(p);
        else paymentsByInv.set(p.invoiceId, [p]);
      });

      const buckets = new Map<Exclude<FinanceCycleKey, 'ALL'>, {
        students: Set<string>;
        invoicesCount: number;
        invoiced: number;
        paid: number;
      }>();
      CYCLES_META.forEach(m => {
        buckets.set(m.code, { students: new Set(), invoicesCount: 0, invoiced: 0, paid: 0 });
      });

      for (const inv of invoices || []) {
        const sid = inv.eleveId || inv.studentId || '';
        const st = sid ? studentById.get(sid) : undefined;
        const cls = st?.classId ? classById.get(st.classId) : undefined;
        const cycle = inferCycle(cls?.cycleId || cls?.cycleCode || st?.cycleCode, inv.nomClasse || cls?.nom || st?.nomClasse);
        const b = buckets.get(cycle)!;
        if (sid) b.students.add(sid);
        b.invoicesCount += 1;
        b.invoiced += getInvoiceTotal(inv, currency);
        b.paid += getInvoicePaid(inv, paymentsByInv.get(inv.id) || [], currency);
      }

      const computed: CycleRow[] = CYCLES_META.map(m => {
        const b = buckets.get(m.code)!;
        const remaining = Math.max(0, b.invoiced - b.paid);
        const recoveryRate = b.invoiced > 0 ? Math.min(100, (b.paid / b.invoiced) * 100) : 0;
        return {
          code: m.code,
          label: m.label,
          color: m.color,
          studentsCount: b.students.size,
          invoicesCount: b.invoicesCount,
          invoiced: b.invoiced,
          paid: b.paid,
          remaining,
          recoveryRate,
        };
      });
      setRows(computed);
    } finally {
      setLoading(false);
    }
  }, [activeSchoolYear, currency]);

  useEffect(() => {
    loadBreakdown();
    const onChanged = () => loadBreakdown();
    window.addEventListener('ecolisa:data-changed', onChanged);
    return () => window.removeEventListener('ecolisa:data-changed', onChanged);
  }, [loadBreakdown]);

  const totals = useMemo(() => {
    const invoiced = rows.reduce((s, r) => s + r.invoiced, 0);
    const paid = rows.reduce((s, r) => s + r.paid, 0);
    const remaining = Math.max(0, invoiced - paid);
    const recoveryRate = invoiced > 0 ? (paid / invoiced) * 100 : 0;
    return { invoiced, paid, remaining, recoveryRate };
  }, [rows]);

  const handleExportCsv = () => {
    const headers = ['Cycle', 'Élèves facturés', 'Factures', `Facturé (${currency})`, `Encaissé (${currency})`, `Impayés (${currency})`, 'Recouvrement (%)'];
    const lines = rows.map(r => [
      r.label,
      r.studentsCount,
      r.invoicesCount,
      r.invoiced.toFixed(2),
      r.paid.toFixed(2),
      r.remaining.toFixed(2),
      r.recoveryRate.toFixed(1),
    ].join(';'));
    lines.push(['TOTAL CONSOLIDÉ', rows.reduce((s, r) => s + r.studentsCount, 0), rows.reduce((s, r) => s + r.invoicesCount, 0), totals.invoiced.toFixed(2), totals.paid.toFixed(2), totals.remaining.toFixed(2), totals.recoveryRate.toFixed(1)].join(';'));
    const csv = [headers.join(';'), ...lines].join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `comptabilite_par_cycle_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div
      className="md3-card overflow-hidden"
      style={{ borderColor: 'var(--border-strong, var(--border))' }}
    >
      <div
        className="px-3.5 py-2.5 flex items-center justify-between gap-2 flex-wrap"
        style={{ background: 'var(--bg-sunken)' }}
      >
        <div className="flex items-center gap-2 flex-wrap">
          <Layers className="w-4 h-4 shrink-0" style={{ color: 'var(--brand-600, #4f46e5)' }} />
          <span className="text-[11px] font-black uppercase tracking-wider" style={{ color: 'var(--text-primary)' }}>
            Comptabilité & Ventilation Multi-Cycles
          </span>
          <div className="flex items-center gap-1 flex-wrap">
            <button
              type="button"
              onClick={() => onSelectCycle('ALL')}
              className={selectedCycle === 'ALL' ? 'btn-primary !py-1 !px-2.5 text-[10.5px]' : 'btn-secondary !py-1 !px-2.5 text-[10.5px]'}
            >
              Tous ({totals.recoveryRate.toFixed(0)}%)
            </button>
            {rows.map(r => (
              <button
                key={r.code}
                type="button"
                onClick={() => {
                  onSelectCycle(r.code);
                  if (!expanded) setExpanded(true);
                }}
                className={selectedCycle === r.code ? 'btn-primary !py-1 !px-2.5 text-[10.5px]' : 'btn-secondary !py-1 !px-2.5 text-[10.5px]'}
              >
                <span>{r.label}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button type="button" onClick={loadBreakdown} className="btn-secondary !p-1.5" title="Actualiser la ventilation">
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button type="button" onClick={handleExportCsv} className="btn-secondary !py-1 !px-2.5 text-[11px]" title="Exporter la ventilation par cycle (CSV)">
            <Download className="w-3.5 h-3.5" />
            <span>CSV Cycles</span>
          </button>
          <button
            type="button"
            onClick={() => setExpanded(v => !v)}
            className="btn-secondary !py-1 !px-2.5 text-[11px]"
          >
            {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            <span>{expanded ? 'Masquer' : 'Détail par cycle'}</span>
          </button>
        </div>
      </div>

      {expanded && (
        <div className="p-3.5 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 animate-fade-in">
          {rows
            .filter(r => selectedCycle === 'ALL' || r.code === selectedCycle)
            .map(r => (
              <div
                key={r.code}
                onClick={() => onSelectCycle(selectedCycle === r.code ? 'ALL' : r.code)}
                className="p-3.5 border cursor-pointer transition-all space-y-2"
                style={{
                  background: 'var(--bg-surface)',
                  borderColor: selectedCycle === r.code ? r.color : 'var(--border)',
                  borderLeftWidth: '3.5px',
                  borderLeftColor: r.color,
                  borderRadius: 'var(--radius-md, 8px)',
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-black" style={{ color: 'var(--text-primary)' }}>{r.label}</span>
                  <span className="text-[10.5px] font-black font-mono" style={{ color: r.color }}>
                    {r.recoveryRate.toFixed(1)}%
                  </span>
                </div>

                <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                  <div className="h-full rounded-full transition-all" style={{ width: `${r.recoveryRate}%`, background: r.color }} />
                </div>

                <div className="space-y-1 text-[11px]">
                  <div className="flex justify-between">
                    <span style={{ color: 'var(--text-muted)' }}>Facturé ({r.studentsCount} él.)</span>
                    <span className="font-bold" style={{ color: 'var(--text-primary)' }}>{format(r.invoiced, currency)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span style={{ color: 'var(--text-muted)' }}>Encaissé</span>
                    <span className="font-black text-emerald-600 dark:text-emerald-400">{format(r.paid, currency)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span style={{ color: 'var(--text-muted)' }}>Impayés</span>
                    <span className="font-black" style={{ color: r.remaining > 0 ? '#e11d48' : '#10b981' }}>
                      {format(r.remaining, currency)}
                    </span>
                  </div>
                </div>
              </div>
            ))}
        </div>
      )}
    </div>
  );
};
