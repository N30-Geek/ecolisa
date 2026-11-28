import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useContextMenu } from '../common/ContextMenuProvider';
import {
  Receipt,
  Search,
  Plus,
  Download,
  Eye,
  Printer,
  X,
  Trash2,
  Loader2,
  FileText,
  Filter,
  TrendingDown,
  FileDown,
  FileSpreadsheet,
  Calendar,
  RotateCw,
  MoreVertical,
  CreditCard,
  Send,
  MessageCircle,
  CheckCircle2,
  Clock,
  AlertCircle,
  Banknote,
  Building2,
  Smartphone,
  Wallet,
  Maximize2,
  Minimize2,
  ChevronUp,
  ChevronDown,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Copy,
  Check,
} from 'lucide-react';
import { useSchoolConfig } from '../../hooks/useSchoolConfig';
import { useGlobalPageSize } from '../../hooks/usePagination';
import { LocalDatabaseService } from '../../services/localDatabase';
import { formatCurrency, convertCurrency } from '../../utils/currency';
import { isFeeTypeApplicable } from '../../utils/feeFilters';
import { getStudentOption, getOptionLabel } from '../../utils/options';
import { getInvoiceTotal, getInvoicePaid, getPaymentAmount, getInvoiceStatus } from '../../utils/financeCalculations';
import { formatAmountInFrenchWords } from '../../utils/numberWords';
import type { FactureEleve, TransactionPaiement, Eleve, TypeFraisScolaire, LigneFacture, AnneeScolaireConfig, ClasseScolaire } from '../../types';
import { showToast } from '../common/ToastNotification';
import { useSearchTarget } from '../../hooks/useSearchTarget';

const CYCLE_LABELS: Record<string, string> = {
  MATERNELLE: 'Maternelle',
  PRIMAIRE: 'Primaire',
  SECONDAIRE_CTEB: 'Secondaire / CTEB',
  HUMANITES: 'Humanités',
};
import { CustomSelect } from '../common/CustomSelect';
import { DatePicker } from '../common/DatePicker';
import { NumberInput } from '../common/NumberInput';
import { ActionMenu } from '../common/ActionMenu';
import { PaginationBar } from '../common/PaginationBar';
import { SortableTh } from '../common/SortableTh';
import { PayFeesModal } from './PayFeesModal';
import { InvoiceSendModal } from './InvoiceSendModal';
import { ReceiptModal, Barcode128 } from './ReceiptModal';
import { FinancialReportsGeneratorModal, type FinancialReportTemplate } from './FinancialReportsGeneratorModal';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  Legend,
} from 'recharts';

const uuid = () => {
  if (typeof window !== 'undefined' && (window as any).crypto?.randomUUID) {
    return (window as any).crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
};

const invoiceStatusBadge = (statut: string) => {
  if (statut === 'PAYE') {
    return (
      <span className="chip-tonal chip-tonal-emerald flex items-center gap-1 font-bold">
        <CheckCircle2 className="w-3 h-3" />
        <span>Soldé</span>
      </span>
    );
  }
  if (statut === 'PARTIEL') {
    return (
      <span className="chip-tonal chip-tonal-amber flex items-center gap-1 font-bold">
        <Clock className="w-3 h-3" />
        <span>Partiel</span>
      </span>
    );
  }
  return (
    <span className="chip-tonal chip-tonal-rose flex items-center gap-1 font-bold">
      <AlertCircle className="w-3 h-3" />
      <span>Impayé</span>
    </span>
  );
};

interface InvoiceTabProps {
  activeSchoolYear?: string;
  autoOpenCreate?: boolean;
  autoOpenPayment?: boolean;
  onActionConsumed?: () => void;
}

export const InvoiceTab: React.FC<InvoiceTabProps> = ({ activeSchoolYear, autoOpenCreate, autoOpenPayment, onActionConsumed }) => {
  const { openContextMenu } = useContextMenu();
  const { currency, currencies, exchangeRate } = useSchoolConfig();
  const fmt = (n: number, source?: string) => formatCurrency(n, currency, source || currency, exchangeRate);

  const [invoices, setInvoices] = useState<FactureEleve[]>([]);
  const [payments, setPayments] = useState<TransactionPaiement[]>([]);
  const [students, setStudents] = useState<Eleve[]>([]);
  const [feeTypes, setFeeTypes] = useState<TypeFraisScolaire[]>([]);
  const [years, setYears] = useState<AnneeScolaireConfig[]>([]);
  const [classes, setClasses] = useState<ClasseScolaire[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const { apply } = useSearchTarget('invoices');
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [yearFilter, setYearFilter] = useState<string>('');
  const [classFilter, setClassFilter] = useState<string>('');
  const [optionFilter, setOptionFilter] = useState<string>('');
  const [deviseFilter, setDeviseFilter] = useState<string>('');
  const [dateFrom, setDateFrom] = useState<string>('');
  const [dateTo, setDateTo] = useState<string>('');
  const [amountMin, setAmountMin] = useState<number>(0);
  const [amountMax, setAmountMax] = useState<number>(0);
  const [sortBy, setSortBy] = useState<string>('dateEcheance');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [paySortBy, setPaySortBy] = useState<string>('date');
  const [paySortOrder, setPaySortOrder] = useState<'asc' | 'desc'>('desc');
  const [showCreate, setShowCreate] = useState(false);
  const [showExportModal, setShowExportModal] = useState(false);
  const [docModalTemplate, setDocModalTemplate] = useState<FinancialReportTemplate | null>(null);
  const [payInvoice, setPayInvoice] = useState<FactureEleve | null>(null);
  const [viewReceipt, setViewReceipt] = useState<TransactionPaiement | null>(null);
  const [viewInvoice, setViewInvoice] = useState<FactureEleve | null>(null);
  const [viewInvoiceFormat, setViewInvoiceFormat] = useState<'a4' | 'ticket' | 'details'>('a4');
  const [sendInvoice, setSendInvoice] = useState<FactureEleve | null>(null);
  const globalPageSize = useGlobalPageSize();
  const [invPage, setInvPage] = useState(1);
  const [invPageSize, setInvPageSize] = useState(globalPageSize);
  const [payPage, setPayPage] = useState(1);
  const [payPageSize, setPayPageSize] = useState(globalPageSize);
  useEffect(() => { setInvPageSize(globalPageSize); setPayPageSize(globalPageSize); }, [globalPageSize]);
  const [paySearch, setPaySearch] = useState('');
  const [payMethodFilter, setPayMethodFilter] = useState('');
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Espaces et Plein Écran
  const [isFilterCollapsed, setIsFilterCollapsed] = useState(false);
  const [isTableFullscreen, setIsTableFullscreen] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isTableFullscreen) {
        setIsTableFullscreen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isTableFullscreen]);

  useEffect(() => {
    if (!isTableFullscreen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, [isTableFullscreen]);

  const handleSort = (field: string) => {
    if (sortBy === field) {
      setSortOrder(prev => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(field);
      setSortOrder('asc');
    }
  };

  const handlePaySort = (field: string) => {
    if (paySortBy === field) {
      setPaySortOrder(prev => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setPaySortBy(field);
      setPaySortOrder('asc');
    }
  };

  const activeYearId = useMemo(() => years.find(y => y.id === activeSchoolYear || y.nom === activeSchoolYear)?.id, [years, activeSchoolYear]);

  useEffect(() => {
    setYearFilter(activeYearId || '');
  }, [activeYearId]);

  useEffect(() => {
    if (autoOpenCreate) {
      setShowCreate(true);
      onActionConsumed?.();
    }
  }, [autoOpenCreate, onActionConsumed]);

  const loadAll = async () => {
    setLoading(true);
    const [inv, pay, el, ft, yrs, cls] = await Promise.all([
      LocalDatabaseService.getInvoices(),
      LocalDatabaseService.getPayments(),
      LocalDatabaseService.getEleves(),
      LocalDatabaseService.getFeeTypes(),
      LocalDatabaseService.getSchoolYears(),
      LocalDatabaseService.getClasses(),
    ]);
    setInvoices(inv);
    setPayments(pay);
    setStudents(el);
    setFeeTypes(ft);
    setYears(yrs);
    setClasses(cls);
    setLoading(false);
  };

  useEffect(() => { loadAll(); }, []);

  useEffect(() => {
    const target = apply();
    if (target?.name) {
      setSearch(target.name);
    }
  }, [apply]);

  const filteredInvoices = useMemo(() => {
    const lastPaymentByInvoice = new Map<string, string>();
    for (const p of payments) {
      if (!p.invoiceId) continue;
      const current = lastPaymentByInvoice.get(p.invoiceId) || '';
      if ((p.dateCreation || '') > current) {
        lastPaymentByInvoice.set(p.invoiceId, p.dateCreation || '');
      }
    }

    const list = invoices.filter(inv => {
      const matchesSearch = !search || [inv.nomEleve, inv.nomClasse, inv.numeroFacture].some(v => v?.toLowerCase().includes(search.toLowerCase()));
      const invStatus = getInvoiceStatus(inv, payments, currency);
      const matchesStatus = !statusFilter || invStatus === statusFilter;
      const matchesYear = !yearFilter || inv.anneeScolaireId === yearFilter || inv.anneeScolaire === yearFilter;
      const matchesClass = !classFilter || inv.nomClasse === classFilter;
      const st = students.find(s => s.id === inv.eleveId || s.id === inv.studentId);
      const option = getStudentOption(st as any, classes);
      const matchesOption = !optionFilter || option === optionFilter;
      const matchesDevise = !deviseFilter || inv.devise === deviseFilter;
      const matchesDate = (!dateFrom || (inv.dateEcheance && inv.dateEcheance >= dateFrom)) && (!dateTo || (inv.dateEcheance && inv.dateEcheance <= dateTo));
      const invTotal = getInvoiceTotal(inv, currency);
      const matchesAmount = (!amountMin || invTotal >= amountMin) && (!amountMax || invTotal <= amountMax);
      return matchesSearch && matchesStatus && matchesYear && matchesClass && matchesOption && matchesDevise && matchesDate && matchesAmount;
    });

    return [...list].sort((a, b) => {
      let res = 0;
      switch (sortBy) {
        case 'numeroFacture':
          res = (a.numeroFacture || '').localeCompare(b.numeroFacture || '');
          break;
        case 'nomEleve':
          res = (a.nomEleve || '').localeCompare(b.nomEleve || '');
          break;
        case 'nomClasse':
          res = (a.nomClasse || '').localeCompare(b.nomClasse || '');
          break;
        case 'montantTotal':
          res = getInvoiceTotal(a, currency) - getInvoiceTotal(b, currency);
          break;
        case 'montantPaye': {
          const paidA = getInvoicePaid(a, payments, currency);
          const paidB = getInvoicePaid(b, payments, currency);
          res = paidA - paidB;
          break;
        }
        case 'resteDu': {
          const remA = getInvoiceTotal(a, currency) - getInvoicePaid(a, payments, currency);
          const remB = getInvoiceTotal(b, currency) - getInvoicePaid(b, payments, currency);
          res = remA - remB;
          break;
        }
        case 'statut':
          res = (getInvoiceStatus(a, payments, currency) || '').localeCompare(getInvoiceStatus(b, payments, currency) || '');
          break;
        case 'dateEcheance':
        default:
          res = (a.dateEcheance || '').localeCompare(b.dateEcheance || '');
          break;
        case 'dernierEncaissement': {
          const da = lastPaymentByInvoice.get(a.id) || '';
          const db = lastPaymentByInvoice.get(b.id) || '';
          res = da.localeCompare(db);
          break;
        }
      }
      return sortOrder === 'asc' ? res : -res;
    });
  }, [invoices, search, statusFilter, yearFilter, classFilter, optionFilter, classes, deviseFilter, dateFrom, dateTo, amountMin, amountMax, sortBy, sortOrder, payments, currency, exchangeRate]);

  // Reset page when filters change
  useEffect(() => { setInvPage(1); }, [search, statusFilter, yearFilter, classFilter, optionFilter, deviseFilter, dateFrom, dateTo, amountMin, amountMax, sortBy, sortOrder]);

  const paginatedInvoices = useMemo(() => {
    const start = (invPage - 1) * invPageSize;
    return filteredInvoices.slice(start, start + invPageSize);
  }, [filteredInvoices, invPage, invPageSize]);

  const sortedPayments = useMemo(() => {
    return [...payments].sort((a, b) => {
      let res = 0;
      switch (paySortBy) {
        case 'numeroRecu':
          res = (a.numeroRecu || '').localeCompare(b.numeroRecu || '');
          break;
        case 'nomEleve':
          res = (a.nomEleve || '').localeCompare(b.nomEleve || '');
          break;
        case 'moyenPaiement':
          res = (a.moyenPaiement || '').localeCompare(b.moyenPaiement || '');
          break;
        case 'reference':
          res = (a.reference || '').localeCompare(b.reference || '');
          break;
        case 'montant':
          res = getPaymentAmount(a, currency) - getPaymentAmount(b, currency);
          break;
        case 'nomCaissier':
          res = (a.nomCaissier || '').localeCompare(b.nomCaissier || '');
          break;
        case 'date':
        default:
          res = (a.dateCreation || '').localeCompare(b.dateCreation || '');
          break;
      }
      return paySortOrder === 'asc' ? res : -res;
    });
  }, [payments, paySortBy, paySortOrder, currency]);

  const filteredPayments = useMemo(() => {
    return sortedPayments.filter(p => {
      if (payMethodFilter && p.moyenPaiement !== payMethodFilter) return false;
      if (paySearch) {
        const q = paySearch.toLowerCase();
        const haystack = `${p.numeroRecu} ${p.nomEleve} ${p.registrationNumber} ${p.nomCaissier} ${p.reference || ''}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [sortedPayments, paySearch, payMethodFilter]);

  const paginatedPayments = useMemo(() => {
    const start = (payPage - 1) * payPageSize;
    return filteredPayments.slice(start, start + payPageSize);
  }, [filteredPayments, payPage, payPageSize]);

  const stats = useMemo(() => {
    const totalBilled = filteredInvoices.reduce((a, i) => a + getInvoiceTotal(i, currency), 0);
    const invoiceIds = new Set(filteredInvoices.map(i => i.id));
    const totalPaid = payments.filter(p => invoiceIds.has(p.invoiceId || '')).reduce((a, p) => a + getPaymentAmount(p, currency), 0);
    const totalUnpaid = Math.max(0, totalBilled - totalPaid);
    const recoveryRate = totalBilled > 0 ? Math.round((totalPaid / totalBilled) * 100) : 0;
    const byStatus = {
      PAYE: filteredInvoices.filter(i => getInvoiceStatus(i, payments, currency) === 'PAYE').length,
      PARTIEL: filteredInvoices.filter(i => getInvoiceStatus(i, payments, currency) === 'PARTIEL').length,
      NON_PAYE: filteredInvoices.filter(i => getInvoiceStatus(i, payments, currency) === 'NON_PAYE').length,
    };
    const avgInvoice = filteredInvoices.length > 0 ? Math.round(totalBilled / filteredInvoices.length) : 0;
    const topUnpaid = filteredInvoices
      .map(i => ({ ...i, remaining: getInvoiceTotal(i, currency) - getInvoicePaid(i, payments, currency) }))
      .sort((a, b) => b.remaining - a.remaining)[0];
    return { totalBilled, totalPaid, totalUnpaid, count: filteredInvoices.length, recoveryRate, byStatus, avgInvoice, topUnpaid };
  }, [filteredInvoices, payments, currency, exchangeRate]);

  const renderInvoiceTable = (invoicesList: FactureEleve[], isFullscreen: boolean = false) => (
    <div className={`modern-table-container ${isFullscreen ? 'flex-1 h-full overflow-auto' : ''}`}>
      <table className="modern-table w-full">
        <thead className={isFullscreen ? 'sticky top-0 z-20 shadow-xs' : ''}>
          <tr className="table-sticky-header">
            <SortableTh label="N° Facture" field="numeroFacture" currentSortField={sortBy} currentSortOrder={sortOrder} onSort={handleSort} />
            <SortableTh label="Élève & Matricule" field="nomEleve" currentSortField={sortBy} currentSortOrder={sortOrder} onSort={handleSort} />
            <SortableTh label="Classe" field="nomClasse" currentSortField={sortBy} currentSortOrder={sortOrder} onSort={handleSort} />
            <SortableTh label="Montant Total" field="montantTotal" currentSortField={sortBy} currentSortOrder={sortOrder} onSort={handleSort} />
            <SortableTh label="Montant Payé" field="montantPaye" currentSortField={sortBy} currentSortOrder={sortOrder} onSort={handleSort} />
            <SortableTh label="Reste Dû" field="resteDu" currentSortField={sortBy} currentSortOrder={sortOrder} onSort={handleSort} />
            <SortableTh label="Statut" field="statut" currentSortField={sortBy} currentSortOrder={sortOrder} onSort={handleSort} />
            <SortableTh label="Échéance" field="dateEcheance" currentSortField={sortBy} currentSortOrder={sortOrder} onSort={handleSort} />
            <th className="text-right">Actions</th>
          </tr>
        </thead>
        <tbody>
          {invoicesList.map(inv => {
            const invTotal = getInvoiceTotal(inv, currency);
            const invPaid = getInvoicePaid(inv, payments, currency);
            const remaining = Math.max(0, invTotal - invPaid);
            const invStatus = getInvoiceStatus(inv, payments, currency);
            return (
              <tr
                key={inv.id}
                onContextMenu={e => {
                  openContextMenu(
                    e,
                    [
                      ...(invStatus !== 'PAYE'
                        ? [{ id: 'pay', label: `Encaisser / Acquitter (${fmt(remaining)})`, icon: CreditCard, accent: true, onClick: () => setPayInvoice(inv) }]
                        : []),
                      { id: 'preview-a4', label: 'Aperçu Facture A4 (Officiel)', icon: Eye, onClick: () => { setViewInvoice(inv); setViewInvoiceFormat('a4'); } },
                      { id: 'preview-ticket', label: 'Aperçu Ticket POS (80mm)', icon: Receipt, onClick: () => { setViewInvoice(inv); setViewInvoiceFormat('ticket'); } },
                      { id: 'div', divider: true },
                      { id: 'copy-num', label: `Copier n° facture (${inv.numeroFacture})`, icon: Copy, onClick: () => { navigator.clipboard?.writeText(inv.numeroFacture || '').catch(() => {}); } },
                      { id: 'copy-student', label: "Copier le nom de l'élève", icon: Copy, onClick: () => { navigator.clipboard?.writeText(inv.nomEleve || '').catch(() => {}); } },
                    ],
                    `Facture ${inv.numeroFacture}`
                  );
                }}
                className="group"
              >
                <td>
                  <span className="font-mono text-[11px] font-bold text-indigo-600 dark:text-indigo-400 bg-indigo-500/10 px-2 py-0.5 rounded-none border border-indigo-500/20">{inv.numeroFacture}</span>
                </td>
                <td>
                  <p className="font-bold text-xs group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors" style={{ color: 'var(--text-primary)' }}>{inv.nomEleve}</p>
                </td>
                <td className="text-xs font-semibold text-slate-600 dark:text-slate-300">{inv.nomClasse}</td>
                <td className="font-semibold text-xs" style={{ color: 'var(--text-primary)' }}>{fmt(invTotal)}</td>
                <td className="font-bold text-xs text-emerald-600 dark:text-emerald-400">{fmt(invPaid)}</td>
                <td className="font-semibold text-xs" style={{ color: remaining > 0 ? '#ef4444' : '#10b981' }}>{fmt(remaining)}</td>
                <td>{invoiceStatusBadge(invStatus)}</td>
                <td className="text-[11px] font-mono text-slate-400">{inv.dateEcheance?.split('T')[0] || '—'}</td>
                <td className="text-right">
                  <div className="flex items-center justify-end gap-1">
                    <button
                      type="button"
                      onClick={() => { setViewInvoice(inv); setViewInvoiceFormat('a4'); }}
                      className="p-1.5 rounded-none border hover:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/20 transition-all cursor-pointer"
                      title="Aperçu Facture A4 (Format Officiel)"
                    >
                      <Eye className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => { setViewInvoice(inv); setViewInvoiceFormat('ticket'); }}
                      className="p-1.5 rounded-none border hover:bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20 transition-all cursor-pointer"
                      title="Aperçu Ticket POS Thermique (80mm)"
                    >
                      <Receipt className="w-3.5 h-3.5" />
                    </button>
                    {invStatus !== 'PAYE' && (
                      <button
                        type="button"
                        onClick={() => setPayInvoice(inv)}
                        className="p-1.5 rounded-none border hover:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20 transition-all cursor-pointer"
                        title="Encaisser les frais de cette facture"
                      >
                        <CreditCard className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <ActionMenu
                      items={[
                        { label: 'Aperçu Facture A4', icon: FileText, onClick: () => { setViewInvoice(inv); setViewInvoiceFormat('a4'); } },
                        { label: 'Aperçu Facture Ticket POS (80mm)', icon: Receipt, onClick: () => { setViewInvoice(inv); setViewInvoiceFormat('ticket'); } },
                        ...(invStatus !== 'PAYE' ? [{ label: 'Encaisser les frais', icon: CreditCard, onClick: () => setPayInvoice(inv) }] : []),
                        {
                          label: 'Voir reçu de paiement',
                          icon: FileText,
                          onClick: () => {
                            const invPayments = payments.filter(p => p.invoiceId === inv.id);
                            if (invPayments.length > 0) {
                              setViewReceipt(invPayments[invPayments.length - 1]);
                            } else {
                              showToast('Aucun reçu disponible', `Aucun paiement n'a encore été enregistré pour la facture ${inv.numeroFacture}.`, 'info');
                            }
                          },
                        },
                        { label: 'Imprimer / Exporter Facture', icon: Printer, onClick: () => { setViewInvoice(inv); setViewInvoiceFormat('a4'); } },
                        { label: 'Envoyer / Partager', icon: Send, onClick: () => setSendInvoice(inv) },
                        { label: 'Supprimer', icon: Trash2, onClick: () => handleDelete(inv.id), danger: true, separatorBefore: true },
                      ]}
                    />
                  </div>
                </td>
              </tr>
            );
          })}
          {invoicesList.length === 0 && !loading && (
            <tr>
              <td colSpan={9} className="text-center py-10 text-xs font-semibold text-slate-400">
                Aucune facture trouvée pour ces critères.
              </td>
            </tr>
          )}
          {loading && (
            <tr>
              <td colSpan={9} className="text-center py-10">
                <Loader2 className="w-6 h-6 animate-spin mx-auto text-indigo-500" />
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );

  const analytics = useMemo(() => {
    const byClass = new Map<string, { total: number; paid: number; count: number }>();
    filteredInvoices.forEach(inv => {
      const total = getInvoiceTotal(inv, currency);
      const paid = getInvoicePaid(inv, payments, currency);
      const cls = byClass.get(inv.nomClasse) || { total: 0, paid: 0, count: 0 };
      cls.total += total; cls.paid += paid; cls.count += 1;
      byClass.set(inv.nomClasse, cls);
    });
    return {
      byClass: Array.from(byClass.entries()).map(([name, v]) => ({ name, total: v.total, paid: v.paid, count: v.count })).sort((a, b) => b.total - a.total),
    };
  }, [filteredInvoices, payments, currency]);

  const exportCSV = () => {
    const header = '\uFEFFNuméro;Élève;Classe;Total;Payé;Reste;Devise;Statut;Échéance\n';
    const rows = filteredInvoices.map(i => {
      const total = getInvoiceTotal(i, currency);
      const paid = getInvoicePaid(i, payments, currency);
      const reste = Math.max(0, total - paid);
      const statut = getInvoiceStatus(i, payments, currency);
      return `${i.numeroFacture};${i.nomEleve};${i.nomClasse};${total.toFixed(2)};${paid.toFixed(2)};${reste.toFixed(2)};${currency};${statut};${i.dateEcheance?.split('T')[0] || ''}`;
    }).join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `factures-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportExcel = () => {
    const header = '<tr><th>Numéro</th><th>Élève</th><th>Classe</th><th>Total</th><th>Payé</th><th>Reste</th><th>Devise</th><th>Statut</th><th>Échéance</th></tr>';
    const rows = filteredInvoices.map(i => {
      const total = getInvoiceTotal(i, currency);
      const paid = getInvoicePaid(i, payments, currency);
      const reste = Math.max(0, total - paid);
      const statut = getInvoiceStatus(i, payments, currency);
      return `<tr><td>${i.numeroFacture}</td><td>${i.nomEleve}</td><td>${i.nomClasse}</td><td>${total.toFixed(2)}</td><td>${paid.toFixed(2)}</td><td>${reste.toFixed(2)}</td><td>${currency}</td><td>${statut}</td><td>${i.dateEcheance?.split('T')[0] || ''}</td></tr>`;
    }).join('');
    const html = `<table border="1">${header}${rows}</table>`;
    const blob = new Blob(['\uFEFF' + html], { type: 'application/vnd.ms-excel' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `factures-${new Date().toISOString().slice(0, 10)}.xlsx`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const printList = () => {
    window.print();
  };

  const handleSyncInvoices = async () => {
    setLoading(true);
    try {
      await LocalDatabaseService.syncStudentInvoices();
      const removed = await LocalDatabaseService.cleanupDuplicateInvoices();
      const removedFees = await LocalDatabaseService.cleanupDuplicateFeeTypes();
      if (removed > 0 || removedFees > 0) {
        const parts = [];
        if (removed > 0) parts.push(`${removed} facture(s) en double`);
        if (removedFees > 0) parts.push(`${removedFees} type(s) de frais en double`);
        showToast('Nettoyage automatique', `${parts.join(' et ')} supprimé(s).`, 'success');
      }
      await loadAll();
    } catch (e) {
      console.error('[InvoiceTab] Erreur synchro / nettoyage :', e);
      showToast('Erreur', (e as Error)?.message || 'La synchronisation a échoué.', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('Supprimer cette facture et ses paiements ?')) return;
    try {
      await LocalDatabaseService.deleteInvoice(id);
      showToast('Facture supprimée', 'La facture et ses paiements ont été supprimés.', 'success');
      await loadAll();
    } catch (e) {
      console.error('[InvoiceTab] Erreur suppression facture :', e);
      showToast('Erreur de suppression', (e as Error)?.message || 'Impossible de supprimer la facture.', 'error');
    }
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-xl font-bold" style={{ color: 'var(--text-primary)' }}>Factures & Recouvrement</h2>
          <p className="text-sm" style={{ color: 'var(--text-muted)' }}>Gestion, filtres et exports des factures</p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button onClick={handleSyncInvoices} className="btn-secondary flex items-center gap-2" title="Générer les factures impayées pour tous les élèves inscrits">
            <RotateCw className="w-3.5 h-3.5 text-indigo-500" /> Synchro
          </button>
          <button onClick={exportCSV} className="btn-secondary flex items-center gap-2" title="Exporter CSV">
            <FileDown className="w-3.5 h-3.5" /> CSV
          </button>
          <button onClick={exportExcel} className="btn-secondary flex items-center gap-2" title="Exporter Excel">
            <FileSpreadsheet className="w-3.5 h-3.5" /> Excel
          </button>
          <button
            type="button"
            onClick={() => setDocModalTemplate('CARNET_RECUS')}
            className="btn-primary flex items-center gap-2"
            title="Ouvrir le générateur large : Carnet de reçus, Registre de perception, Facturier scolaire et documents comptables"
          >
            <Download className="w-3.5 h-3.5 text-white" /> Exporter Rapport & Documents
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-5 gap-2.5 mb-3">
        {[
          { label: 'Factures', val: String(stats.count), color: '#6366f1', icon: Receipt },
          { label: 'Total facturé', val: fmt(stats.totalBilled), color: '#3b82f6', icon: Eye },
          { label: 'Déjà payé', val: fmt(stats.totalPaid), color: '#10b981', icon: Receipt },
          { label: 'Reste à recouvrer', val: fmt(stats.totalUnpaid), color: stats.totalUnpaid > 0 ? '#ef4444' : '#10b981', icon: TrendingDown },
          { label: 'Taux recouvrement', val: `${stats.recoveryRate}%`, color: stats.recoveryRate >= 80 ? '#10b981' : stats.recoveryRate >= 50 ? '#f59e0b' : '#ef4444', icon: Filter },
        ].map(s => (
          <div key={s.label} className="p-3 rounded-none flex items-center gap-2.5 border shadow-2xs" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}>
            <div className="w-8 h-8 rounded-none flex items-center justify-center shrink-0 border" style={{ background: `${s.color}15`, borderColor: `${s.color}30` }}>
              <s.icon className="w-4 h-4" style={{ color: s.color }} />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold truncate" style={{ color: 'var(--text-primary)' }}>{s.val}</p>
              <p className="text-[10.5px] font-medium truncate" style={{ color: 'var(--text-muted)' }}>{s.label}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 mb-4">
        <div className="p-2.5 rounded-none border shadow-2xs" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}>
          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Soldées</p>
          <p className="text-base font-bold text-emerald-600">{stats.byStatus.PAYE}</p>
        </div>
        <div className="p-2.5 rounded-none border shadow-2xs" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}>
          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Partielles</p>
          <p className="text-base font-bold text-amber-600">{stats.byStatus.PARTIEL}</p>
        </div>
        <div className="p-2.5 rounded-none border shadow-2xs" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}>
          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Impayées</p>
          <p className="text-base font-bold text-rose-600">{stats.byStatus.NON_PAYE}</p>
        </div>
        <div className="p-2.5 rounded-none border shadow-2xs" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}>
          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Moyenne / facture</p>
          <p className="text-base font-bold text-indigo-600">{fmt(stats.avgInvoice)}</p>
          {stats.topUnpaid && (
            <p className="text-[10px] text-slate-500 mt-0.5 truncate" title={stats.topUnpaid.nomEleve}>Max impayé: {fmt(stats.topUnpaid.remaining)}</p>
          )}
        </div>
      </div>

      {filteredInvoices.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 mb-4">
          {/* Graphique barres - Recouvrement par classe (dominant : 8 à 9 colonnes sur 12) */}
          <div className="md:col-span-8 lg:col-span-8 xl:col-span-9 p-3.5 rounded-none border shadow-2xs flex flex-col justify-between" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}>
            <div className="flex items-center gap-2 mb-2">
              <div className="w-7 h-7 rounded-none bg-indigo-500/10 text-indigo-600 flex items-center justify-center border border-indigo-500/20">
                <Filter className="w-3.5 h-3.5" />
              </div>
              <div>
                <h3 className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>Recouvrement par classe</h3>
                <p className="text-[10px] text-slate-400">Facturé vs Payé</p>
              </div>
            </div>
            <div className="h-[225px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={analytics.byClass.slice(0, 10)} margin={{ top: 10, right: 28, left: 8, bottom: 12 }}>
                  <CartesianGrid strokeDasharray="4 4" stroke="var(--border)" opacity={0.4} vertical={false} />
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 10, fill: 'var(--text-muted)' }}
                    axisLine={{ stroke: 'var(--border)' }}
                    tickLine={false}
                    interval={0}
                    angle={analytics.byClass.length > 4 ? 18 : 0}
                    textAnchor={analytics.byClass.length > 4 ? 'start' : 'middle'}
                    height={analytics.byClass.length > 4 ? 48 : 30}
                  />
                  <YAxis
                    tick={{ fontSize: 10, fill: 'var(--text-muted)' }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v: number) => fmt(v)}
                    width={70}
                  />
                  <RechartsTooltip
                    contentStyle={{
                      background: 'var(--bg-surface)',
                      border: '1px solid var(--border)',
                      borderRadius: '0px',
                      fontSize: '11px',
                      boxShadow: 'var(--shadow-sm)',
                      color: 'var(--text-primary)',
                    }}
                    formatter={(v: number) => [fmt(v), '']}
                    labelStyle={{ color: 'var(--text-primary)', fontWeight: 600, marginBottom: '2px' }}
                  />
                  <Legend
                    wrapperStyle={{ fontSize: 11, paddingTop: '2px' }}
                    iconType="rect"
                    verticalAlign="top"
                    align="right"
                    height={22}
                  />
                  <Bar dataKey="total" name="Facturé" fill="#6366f1" radius={[0, 0, 0, 0]} maxBarSize={36} barSize={22} />
                  <Bar dataKey="paid" name="Payé" fill="#10b981" radius={[0, 0, 0, 0]} maxBarSize={36} barSize={22} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Graphique donut compact - Répartition par statut (secondaire et compact : 3 à 4 colonnes sur 12) */}
          <div className="md:col-span-4 lg:col-span-4 xl:col-span-3 p-3.5 rounded-none border shadow-2xs flex flex-col justify-between" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}>
            <div className="flex items-center gap-2 mb-1">
              <div className="w-7 h-7 rounded-none bg-amber-500/10 text-amber-600 flex items-center justify-center border border-amber-500/20">
                <Eye className="w-3.5 h-3.5" />
              </div>
              <div>
                <h3 className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>Répartition par statut</h3>
                <p className="text-[10px] text-slate-400">{filteredInvoices.length} factures au total</p>
              </div>
            </div>
            <div className="h-[140px]">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={[
                      { name: 'Soldée', value: stats.byStatus.PAYE, color: '#10b981' },
                      { name: 'Partielle', value: stats.byStatus.PARTIEL, color: '#f59e0b' },
                      { name: 'Impayée', value: stats.byStatus.NON_PAYE, color: '#ef4444' },
                    ]}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={32}
                    outerRadius={50}
                    cornerRadius={0}
                    paddingAngle={2}
                    stroke="var(--bg-surface)"
                    strokeWidth={2}
                  >
                    {[
                      { name: 'Soldée', value: stats.byStatus.PAYE, color: '#10b981' },
                      { name: 'Partielle', value: stats.byStatus.PARTIEL, color: '#f59e0b' },
                      { name: 'Impayée', value: stats.byStatus.NON_PAYE, color: '#ef4444' },
                    ].map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <RechartsTooltip
                    contentStyle={{
                      background: 'var(--bg-surface)',
                      border: '1px solid var(--border)',
                      borderRadius: '0px',
                      fontSize: '11px',
                      boxShadow: 'var(--shadow-sm)',
                      color: 'var(--text-primary)',
                    }}
                    formatter={(v: number, n: string) => [
                      `${v} (${filteredInvoices.length > 0 ? Math.round((v / filteredInvoices.length) * 100) : 0}%)`,
                      n,
                    ]}
                    labelStyle={{ color: 'var(--text-primary)', fontWeight: 600, marginBottom: '2px' }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>

            {/* Légende compacte 3 colonnes */}
            <div className="grid grid-cols-3 gap-1.5 pt-1">
              {[
                { label: 'Soldée', value: stats.byStatus.PAYE, color: '#10b981', bg: 'bg-emerald-500/10', text: 'text-emerald-600' },
                { label: 'Partielle', value: stats.byStatus.PARTIEL, color: '#f59e0b', bg: 'bg-amber-500/10', text: 'text-amber-600' },
                { label: 'Impayée', value: stats.byStatus.NON_PAYE, color: '#ef4444', bg: 'bg-rose-500/10', text: 'text-rose-600' },
              ].map(s => (
                <div key={s.label} className={`py-1.5 px-2 rounded-none border ${s.bg} flex flex-col items-center gap-0.5`} style={{ borderColor: `${s.color}30` }}>
                  <span className={`text-xs font-bold leading-tight ${s.text}`}>{s.value}</span>
                  <span className="text-[9.5px] font-semibold leading-tight" style={{ color: 'var(--text-muted)' }}>{s.label}</span>
                  <span className="text-[9.5px] font-semibold leading-tight" style={{ color: s.color }}>
                    {filteredInvoices.length > 0 ? Math.round((s.value / filteredInvoices.length) * 100) : 0}%
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <div className="section-card">
        {/* EN-TÊTE DE LA BARRE D'OUTILS ET FILTRES */}
        <div className="p-4 border-b flex flex-wrap items-center justify-between gap-3" style={{ borderColor: 'var(--border)' }}>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setIsFilterCollapsed(!isFilterCollapsed)}
              className="px-3 py-1.5 rounded-none border text-xs font-semibold hover:bg-slate-500/10 flex items-center gap-1.5 transition-all cursor-pointer"
              style={{ borderColor: 'var(--border)', color: 'var(--text-primary)' }}
              title={isFilterCollapsed ? "Déployer les filtres avancés" : "Réduire les filtres pour agrandir la vue tableau"}
            >
              {isFilterCollapsed ? <ChevronDown className="w-3.5 h-3.5 text-indigo-500" /> : <ChevronUp className="w-3.5 h-3.5 text-indigo-500" />}
              <span>{isFilterCollapsed ? 'Afficher Filtres' : 'Réduire Filtres'}</span>
            </button>
            <span className="text-xs font-semibold px-2.5 py-1 rounded-none bg-indigo-500/10 text-indigo-600 border border-indigo-500/20">
              {filteredInvoices.length} facture{filteredInvoices.length > 1 ? 's' : ''}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsTableFullscreen(true)}
              className="px-2.5 py-1.5 rounded-none bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 transition-all shadow-xs cursor-pointer"
              title="Afficher la table de facturation en plein écran (Focus Table)"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span>Plein Écran Table</span>
            </button>
          </div>
        </div>

        {/* FILTRES AVANCÉS */}
        {!isFilterCollapsed && (
          <div className="p-4 border-b flex flex-wrap items-center gap-3 bg-slate-50/50 dark:bg-slate-900/30" style={{ borderColor: 'var(--border)' }}>
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4" style={{ color: 'var(--text-muted)' }} />
              <input
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Rechercher une facture, un eleve..."
                className="w-full pl-9 pr-3 py-2 rounded-none border text-sm outline-none"
                style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
              />
            </div>
            <CustomSelect
              options={[{ value: '', label: 'Tous statuts' }, { value: 'NON_PAYE', label: 'Impayé' }, { value: 'PARTIEL', label: 'Partiel' }, { value: 'PAYE', label: 'Soldé' }]}
              value={statusFilter}
              onChange={setStatusFilter}
              className="w-36"
            />
            <CustomSelect
              options={[{ value: '', label: 'Toutes années' }, ...years.map(y => ({ value: y.id, label: y.nom }))]}
              value={yearFilter}
              onChange={setYearFilter}
              className="w-40"
            />
            <CustomSelect
              options={[{ value: '', label: 'Toutes classes' }, ...Array.from(new Set(invoices.map(i => i.nomClasse).filter(Boolean))).sort().map(c => ({ value: c, label: c }))]}
              value={classFilter}
              onChange={setClassFilter}
              className="w-40"
            />
            <CustomSelect
              options={[{ value: '', label: 'Toutes options' }, ...Array.from(new Set(students.map(s => getStudentOption(s, classes)).filter(Boolean))).sort().map(o => ({ value: o, label: getOptionLabel(o) }))]}
              value={optionFilter}
              onChange={setOptionFilter}
              className="w-36"
            />
            <CustomSelect
              options={[{ value: '', label: 'Toutes devises' }, ...currencies.map(c => ({ value: c.code, label: `${c.code} (${c.symbol || c.code})` }))]}
              value={deviseFilter}
              onChange={setDeviseFilter}
              className="w-36"
            />
            <CustomSelect
              options={[
                { value: 'dateEcheance', label: 'Tri : Échéance' },
                { value: 'dernierEncaissement', label: 'Tri : Dernier encaissement' },
                { value: 'montantTotal', label: 'Tri : Montant total' },
                { value: 'resteDu', label: 'Tri : Reste dû' },
                { value: 'nomEleve', label: 'Tri : Élève' },
              ]}
              value={sortBy}
              onChange={setSortBy}
              className="w-44"
            />
            <div className="flex items-center gap-2">
              <DatePicker value={dateFrom} onChange={setDateFrom} className="w-36" />
              <span className="text-xs text-slate-400">-</span>
              <DatePicker value={dateTo} onChange={setDateTo} className="w-36" />
            </div>
            <div className="flex items-center gap-2">
              <NumberInput value={amountMin} onChange={setAmountMin} min={0} placeholder="Min" className="input text-xs py-2 w-24" />
              <span className="text-xs text-slate-400">-</span>
              <NumberInput value={amountMax} onChange={setAmountMax} min={0} placeholder="Max" className="input text-xs py-2 w-24" />
            </div>
            {(classFilter || optionFilter || statusFilter || yearFilter || search || deviseFilter || dateFrom || dateTo || amountMin || amountMax) && (
              <button
                onClick={() => { setClassFilter(''); setOptionFilter(''); setStatusFilter(''); setSearch(''); setYearFilter(activeSchoolYear || ''); setDeviseFilter(''); setDateFrom(''); setDateTo(''); setAmountMin(0); setAmountMax(0); }}
                className="px-3 py-1.5 rounded-none text-[11px] font-bold border border-rose-500/30 bg-rose-500/10 text-rose-600 hover:bg-rose-500/20 transition-all cursor-pointer"
              >
                Effacer filtres
              </button>
            )}
          </div>
        )}

        {renderInvoiceTable(paginatedInvoices, false)}
        {filteredInvoices.length > 0 && (
          <PaginationBar
            totalItems={filteredInvoices.length}
            currentPage={invPage}
            pageSize={invPageSize}
            onPageChange={setInvPage}
            onPageSizeChange={setInvPageSize}
          />
        )}
      </div>

      {/* ── HISTORIQUE DES ENCAISSEMENTS ── */}
      <div className="rounded-none border shadow-xs transition-colors overflow-hidden mt-5" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}>

        {/* En-tête avec KPIs de synthèse */}
        <div className="p-3 sm:p-3.5 border-b" style={{ borderColor: 'var(--border)' }}>
          <div className="flex flex-wrap items-center justify-between gap-2.5 mb-3">
            <div className="flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-none bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center">
                <Receipt className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              </div>
              <div>
                <h3 className="font-semibold text-xs" style={{ color: 'var(--text-primary)' }}>Encaissements Effectués</h3>
                <p className="text-[10px] text-slate-400">Journal complet des paiements reçus</p>
              </div>
              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-none bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25">
                {payments.length} reçus
              </span>
            </div>

            {/* Mini-KPI bande rapide */}
            <div className="flex items-center gap-2 flex-wrap">
              {[
                {
                  label: 'Total encaissé',
                  value: fmt(payments.reduce((a, p) => a + getPaymentAmount(p, currency), 0), currency),
                  color: 'text-emerald-600 dark:text-emerald-400',
                  bg: 'bg-emerald-500/8 border-emerald-500/20',
                },
                {
                  label: 'Esp. / Caisse',
                  value: payments.filter(p => p.moyenPaiement === 'CASH').length,
                  suffix: 'reçus',
                  color: 'text-amber-600 dark:text-amber-400',
                  bg: 'bg-amber-500/8 border-amber-500/20',
                },
                {
                  label: 'Mobile Money',
                  value: payments.filter(p => ['FLEXPAY_MPESA','FLEXPAY_ORANGE','FLEXPAY_AIRTEL'].includes(p.moyenPaiement)).length,
                  suffix: 'reçus',
                  color: 'text-violet-600 dark:text-violet-400',
                  bg: 'bg-violet-500/8 border-violet-500/20',
                },
              ].map(kpi => (
                <div key={kpi.label} className={`px-2.5 py-1 rounded-none border text-center ${kpi.bg}`} style={{ borderColor: 'var(--border)' }}>
                  <p className={`text-xs font-semibold ${kpi.color}`}>
                    {kpi.value}{kpi.suffix ? ` ${kpi.suffix}` : ''}
                  </p>
                  <p className="text-[9px] font-semibold text-slate-400 uppercase tracking-wider">{kpi.label}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Barre de recherche + tri dédiés à la liste des encaissements */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5" style={{ color: 'var(--text-muted)' }} />
              <input
                placeholder="Rechercher un reçu, élève, caissier..."
                className="w-full h-8 pl-8 pr-3 rounded-none border text-xs outline-none transition-colors"
                style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
                value={paySearch}
                onChange={e => {
                  setPaySearch(e.target.value);
                  setPayPage(1);
                }}
              />
            </div>
            <CustomSelect
              options={[
                { value: '', label: 'Tous les modes' },
                { value: 'CASH', label: 'Espèces' },
                { value: 'BANK', label: 'Virement bancaire' },
                { value: 'FLEXPAY_MPESA', label: 'Vodacom M-Pesa' },
                { value: 'FLEXPAY_ORANGE', label: 'Orange Money' },
                { value: 'FLEXPAY_AIRTEL', label: 'Airtel Money' },
                { value: 'FLUTTERWAVE_CARTE', label: 'Carte bancaire' },
              ]}
              value={payMethodFilter}
              onChange={v => { setPayMethodFilter(v); setPayPage(1); }}
              className="w-44"
              placeholder="Mode de paiement"
            />
            <SortableTh label="" field="date" currentSortField={paySortBy} currentSortOrder={paySortOrder} onSort={handlePaySort} />
          </div>
        </div>

        {/* Liste des encaissements sous forme de lignes riches */}
        <div className="divide-y" style={{ borderColor: 'var(--border)' }}>
          {paginatedPayments.length === 0 && (
            <div className="flex flex-col items-center justify-center py-16 gap-3">
              <div className="p-4 rounded-none bg-slate-500/8 border border-slate-500/15">
                <Receipt className="w-8 h-8 text-slate-400" />
              </div>
              <p className="text-sm font-bold text-slate-400">Aucun encaissement enregistré</p>
              <p className="text-xs text-slate-400">Les encaissements apparaîtront ici après chaque paiement reçu.</p>
            </div>
          )}

          {paginatedPayments.map((p, idx) => {
            const amount = p.devise === currency ? p.montantPaye : getPaymentAmount(p, currency);
            const methodMeta: Record<string, { Icon: any; label: string; color: string; bg: string }> = {
              CASH:              { Icon: Banknote,   label: 'Espèces',         color: 'text-amber-700 dark:text-amber-300',   bg: 'bg-amber-500/10 border-amber-500/20' },
              BANK:              { Icon: Building2,  label: 'Virement',        color: 'text-blue-700 dark:text-blue-300',     bg: 'bg-blue-500/10 border-blue-500/20' },
              FLEXPAY_MPESA:     { Icon: Smartphone, label: 'M-Pesa',          color: 'text-rose-700 dark:text-rose-300',     bg: 'bg-rose-500/10 border-rose-500/20' },
              FLEXPAY_ORANGE:    { Icon: Smartphone, label: 'Orange Money',    color: 'text-orange-700 dark:text-orange-300', bg: 'bg-orange-500/10 border-orange-500/20' },
              FLEXPAY_AIRTEL:    { Icon: Smartphone, label: 'Airtel Money',    color: 'text-red-700 dark:text-red-300',       bg: 'bg-red-500/10 border-red-500/20' },
              FLUTTERWAVE_CARTE: { Icon: CreditCard, label: 'Carte bancaire',  color: 'text-violet-700 dark:text-violet-300', bg: 'bg-violet-500/10 border-violet-500/20' },
            };
            const meta = methodMeta[p.moyenPaiement] || { Icon: Wallet, label: p.moyenPaiement, color: 'text-slate-600', bg: 'bg-slate-500/10 border-slate-500/20' };
            const cashierName = p.nomCaissier || (p as any).encaissePar || (p as any).encaisse_par || 'Caissier';
            const initials = cashierName.split(' ').map((n: string) => n[0]).join('').slice(0, 2).toUpperCase();
            const rawDate = p.dateCreation || (p as any).datePaiement || (p as any).date_paiement;
            const dateStr = rawDate ? new Date(rawDate).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';
            
            // Résolution automatique du nom d'élève pour garantir 0 ligne avec « — » vide
            const invMatch = invoices.find(i => i.id === p.invoiceId);
            const stuMatch = students.find(s => s.id === (p.eleveId || invMatch?.eleveId));
            const studentDisplayName = p.nomEleve && p.nomEleve !== '—'
              ? p.nomEleve
              : invMatch?.nomEleve && invMatch.nomEleve !== '—'
                ? invMatch.nomEleve
                : stuMatch
                  ? `${stuMatch.prenom} ${stuMatch.nom}`
                  : (p.registrationNumber ? `Élève (${p.registrationNumber})` : 'Élève Établissement');
            const studentMatricule = (p.registrationNumber && p.registrationNumber !== '—')
              ? p.registrationNumber
              : (invMatch as any)?.registrationNumber || (invMatch as any)?.matriculeEleve || stuMatch?.registrationNumber || '';

            return (
              <div
                key={p.id}
                className="group flex items-center gap-2.5 px-3 py-1.5 hover:bg-slate-500/5 transition-colors cursor-default border-b border-slate-100 dark:border-slate-800/60"
                style={{ animationDelay: `${idx * 15}ms` }}
              >
                {/* Numéro d'ordre & icône de méthode compacte */}
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="text-[10px] font-mono text-slate-400 tabular-nums w-6 text-right">#{(payPage - 1) * payPageSize + idx + 1}</span>
                  <div className={`p-1 rounded-none border ${meta.bg}`}>
                    <meta.Icon className={`w-3 h-3 ${meta.color}`} />
                  </div>
                </div>

                {/* Numéro de reçu */}
                <div className="min-w-[110px] hidden sm:block shrink-0">
                  <span className="font-mono text-[10px] font-semibold text-emerald-700 dark:text-emerald-400 bg-emerald-500/10 px-1.5 py-0.5 rounded-none border border-emerald-500/25 inline-block">
                    {p.numeroRecu}
                  </span>
                </div>

                {/* Élève & Matricule alignés */}
                <div className="flex-1 min-w-0 flex items-center gap-2">
                  <p className="font-semibold text-xs truncate group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors" style={{ color: 'var(--text-primary)' }}>
                    {studentDisplayName}
                  </p>
                  {studentMatricule && (
                    <span className="text-[10px] font-mono text-slate-400 shrink-0">{studentMatricule}</span>
                  )}
                  {p.reference && (
                    <span className="text-[9px] text-slate-400 bg-slate-500/10 px-1 py-0.2 rounded-none border border-slate-500/20 shrink-0 hidden xl:inline-block">
                      Réf: {p.reference}
                    </span>
                  )}
                </div>

                {/* Badge mode de paiement */}
                <div className="hidden md:flex shrink-0">
                  <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-none border text-[10px] font-medium ${meta.color} ${meta.bg}`}>
                    <meta.Icon className="w-3 h-3" />
                    <span>{meta.label}</span>
                  </span>
                </div>

                {/* Avatar caissier */}
                <div className="hidden lg:flex items-center gap-1.5 shrink-0 min-w-[110px]">
                  <div className="w-5 h-5 rounded-none bg-indigo-500/15 border border-indigo-500/25 flex items-center justify-center">
                    <span className="text-[8.5px] font-bold text-indigo-600 dark:text-indigo-400">{initials}</span>
                  </div>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 max-w-[90px] truncate">{cashierName}</span>
                </div>

                {/* Montant — ancré à droite */}
                <div className="text-right min-w-[95px] shrink-0">
                  <div className="flex items-center justify-end gap-1.5">
                    <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">{fmt(amount, currency)}</span>
                    {p.devise && p.devise !== currency && (
                      <span className="text-[9px] text-slate-400 tabular-nums">
                        (Orig. {formatCurrency(p.montantPaye, p.devise, p.devise, exchangeRate)})
                      </span>
                    )}
                  </div>
                  <p className="text-[9.5px] font-mono text-slate-400 leading-none">{dateStr}</p>
                </div>

                {/* Actions rapides */}
                <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity ml-1 shrink-0">
                  <button
                    onClick={() => setViewReceipt(p)}
                    className="p-1 rounded-none hover:bg-indigo-500/10 text-indigo-500 hover:text-indigo-600 transition-colors cursor-pointer"
                    title="Voir & Imprimer le reçu"
                  >
                    <Printer className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => setViewReceipt(p)}
                    className="p-1 rounded-none hover:bg-emerald-500/10 text-emerald-500 hover:text-emerald-600 transition-colors cursor-pointer"
                    title="Aperçu du ticket"
                  >
                    <FileText className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {filteredPayments.length > 0 && (
          <PaginationBar
            totalItems={filteredPayments.length}
            currentPage={payPage}
            pageSize={payPageSize}
            onPageChange={setPayPage}
            onPageSizeChange={setPayPageSize}
          />
        )}
      </div>

      {showCreate && (
        <CreateInvoiceModal
          students={students}
          feeTypes={feeTypes}
          years={years}
          classes={classes}
          onClose={() => setShowCreate(false)}
          onSaved={loadAll}
        />
      )}
      {payInvoice && (
        <PayFeesModal
          activeSchoolYear={activeYearId}
          initialStudentId={payInvoice.eleveId}
          initialInvoiceId={payInvoice.id}
          onClose={() => setPayInvoice(null)}
          onSaved={() => {
            setPayInvoice(null);
            loadAll();
          }}
        />
      )}

      {docModalTemplate && (
        <FinancialReportsGeneratorModal
          activeSchoolYear={activeYearId}
          initialTemplate={docModalTemplate}
          onClose={() => setDocModalTemplate(null)}
        />
      )}

      {viewReceipt && (
        <ReceiptModal
          isOpen={!!viewReceipt}
          onClose={() => { setViewReceipt(null); loadAll(); }}
          payment={viewReceipt}
          invoice={invoices.find(inv => inv.id === viewReceipt.invoiceId)}
          feeTypes={feeTypes}
        />
      )}

      {viewInvoice && (
        <InvoiceDetailModal
          invoice={viewInvoice}
          payments={payments.filter(p => p.invoiceId === viewInvoice.id)}
          feeTypes={feeTypes}
          initialTab={viewInvoiceFormat}
          onClose={() => setViewInvoice(null)}
          onPay={() => { setPayInvoice(viewInvoice); setViewInvoice(null); }}
          onViewReceipt={setViewReceipt}
        />
      )}

      {sendInvoice && (
        <InvoiceSendModal
          invoice={sendInvoice}
          student={students.find(s => s.id === (sendInvoice.eleveId || sendInvoice.studentId))}
          payments={payments.filter(p => p.invoiceId === sendInvoice.id)}
          feeTypes={feeTypes}
          onClose={() => setSendInvoice(null)}
        />
      )}

      {showExportModal && (
        <InvoiceExportModal
          invoices={invoices}
          payments={payments}
          classes={classes}
          onClose={() => setShowExportModal(false)}
        />
      )}

      {/* ================= MODALE SOUS-FENÊTRE PLEIN ÉCRAN FACTURATION ================= */}
      {isTableFullscreen && createPortal(
        <div
          className="fixed inset-0 z-[99999] flex flex-col font-sans animate-fade-in"
          style={{ background: 'var(--bg-surface)', color: 'var(--text-primary)' }}
        >
          {/* LIGNE 1 : EN-TÊTE NAVIGATION PLEIN ÉCRAN */}
          <div
            className="h-12 px-4 border-b flex items-center justify-between gap-3 shrink-0 shadow-xs"
            style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
          >
            <div className="flex items-center gap-2.5 shrink-0">
              <div className="w-7 h-7 rounded-none bg-indigo-600 text-white flex items-center justify-center font-semibold shrink-0">
                <Receipt className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-xs sm:text-sm font-semibold uppercase tracking-wider" style={{ color: 'var(--text-primary)' }}>
                  Facturation & Écolages · Plein Écran
                </h2>
                <p className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                  {filteredInvoices.length} factures · Facturé: <strong className="font-mono" style={{ color: 'var(--text-primary)' }}>{fmt(stats.totalBilled)}</strong> · Recouvré: <strong className="text-emerald-500 font-mono">{fmt(stats.totalPaid)}</strong> · Reste: <strong className="text-rose-500 font-mono">{fmt(stats.totalUnpaid)}</strong>
                </p>
              </div>
            </div>

            {/* Quick search (fluide plein conteneur) & Filters */}
            <div className="flex items-center gap-2 flex-1 justify-end max-w-3xl">
              <div className="relative flex-1 min-w-[180px]">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Rechercher facture, élève..."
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

              {/* Statut filter */}
              <div className="flex items-center border px-2 py-0.5 rounded-none shrink-0" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="bg-transparent text-xs font-bold focus:outline-none cursor-pointer"
                  style={{ color: 'var(--text-primary)' }}
                >
                  <option value="" style={{ background: 'var(--bg-surface)', color: 'var(--text-primary)' }}>Tous statuts</option>
                  <option value="NON_PAYE" style={{ background: 'var(--bg-surface)', color: 'var(--text-primary)' }}>Impayé ({stats.byStatus.NON_PAYE})</option>
                  <option value="PARTIEL" style={{ background: 'var(--bg-surface)', color: 'var(--text-primary)' }}>Partiel ({stats.byStatus.PARTIEL})</option>
                  <option value="PAYE" style={{ background: 'var(--bg-surface)', color: 'var(--text-primary)' }}>Soldé ({stats.byStatus.PAYE})</option>
                </select>
              </div>

              {/* Classe filter */}
              <div className="flex items-center border px-2 py-0.5 rounded-none shrink-0" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}>
                <select
                  value={classFilter}
                  onChange={(e) => setClassFilter(e.target.value)}
                  className="bg-transparent text-xs font-bold focus:outline-none cursor-pointer max-w-[130px] truncate"
                  style={{ color: 'var(--text-primary)' }}
                >
                  <option value="" style={{ background: 'var(--bg-surface)', color: 'var(--text-primary)' }}>Toutes classes</option>
                  {Array.from(new Set(invoices.map(i => i.nomClasse).filter(Boolean))).sort().map(c => (
                    <option key={c} value={c} style={{ background: 'var(--bg-surface)', color: 'var(--text-primary)' }}>{c}</option>
                  ))}
                </select>
              </div>

              <button
                onClick={() => setShowExportModal(true)}
                className="px-2.5 py-1 rounded-none border text-xs font-bold flex items-center gap-1 cursor-pointer shrink-0 hover:bg-slate-500/10 transition-colors"
                style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
              >
                <Download className="w-3.5 h-3.5" /> Exporter
              </button>

              <button
                onClick={() => setIsTableFullscreen(false)}
                className="px-3 py-1 rounded-none border font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 hover:bg-rose-500/10 hover:text-rose-600 hover:border-rose-500/30"
                style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
                title="Fermer la sous-fenêtre plein écran (Échap)"
              >
                <Minimize2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Quitter (Échap)</span>
              </button>
            </div>
          </div>

          {/* TABLE PLEIN ÉCRAN */}
          <div className="flex-1 overflow-auto p-2" style={{ background: 'var(--bg-surface)' }}>
            {renderInvoiceTable(paginatedInvoices, true)}
          </div>

          {/* PAGINATION EN PLEIN ÉCRAN */}
          <div
            className="px-4 py-2 border-t flex items-center justify-between shrink-0"
            style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)', color: 'var(--text-muted)' }}
          >
            <span className="text-xs font-mono" style={{ color: 'var(--text-muted)' }}>
              Page {invPage} sur {Math.ceil(filteredInvoices.length / invPageSize) || 1} · {filteredInvoices.length} factures
            </span>
            <PaginationBar
              currentPage={invPage}
              pageSize={invPageSize}
              totalItems={filteredInvoices.length}
              onPageChange={setInvPage}
              onPageSizeChange={setInvPageSize}
            />
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};

const InvoiceExportModal: React.FC<{
  invoices: FactureEleve[];
  payments: TransactionPaiement[];
  classes: ClasseScolaire[];
  onClose: () => void;
}> = ({ invoices, payments, classes, onClose }) => {
  const { config, currency, exchangeRate } = useSchoolConfig();
  const fmt = (n: number, src?: string) => formatCurrency(n, currency, src || currency, exchangeRate);

  const [filterStatus, setFilterStatus] = useState<string>('');
  const [filterClass, setFilterClass] = useState<string>('');
  const [filterDateFrom, setFilterDateFrom] = useState<string>('');
  const [filterDateTo, setFilterDateTo] = useState<string>('');
  const [sortBy, setSortBy] = useState<string>('eleve');
  const [isExporting, setIsExporting] = useState(false);
  const printRef = useRef<HTMLDivElement>(null);

  const filtered = useMemo(() => {
    return invoices.filter(inv => {
      const invStatus = getInvoiceStatus(inv, payments, currency);
      if (filterStatus && invStatus !== filterStatus) return false;
      if (filterClass && inv.nomClasse !== filterClass) return false;
      const d = inv.dateEcheance?.split('T')[0];
      if (filterDateFrom && d && d < filterDateFrom) return false;
      if (filterDateTo && d && d > filterDateTo) return false;
      return true;
    }).sort((a, b) => {
      if (sortBy === 'eleve') return a.nomEleve.localeCompare(b.nomEleve);
      if (sortBy === 'reste') {
        const remA = getInvoiceTotal(a, currency) - getInvoicePaid(a, payments, currency);
        const remB = getInvoiceTotal(b, currency) - getInvoicePaid(b, payments, currency);
        return remB - remA;
      }
      return (b.numeroFacture || '').localeCompare(a.numeroFacture || '');
    });
  }, [invoices, payments, filterStatus, filterClass, filterDateFrom, filterDateTo, sortBy, currency]);

  const totals = useMemo(() => {
    let billed = 0;
    let paid = 0;
    filtered.forEach(inv => {
      const t = getInvoiceTotal(inv, currency);
      const p = getInvoicePaid(inv, payments, currency);
      billed += t;
      paid += p;
    });
    return { billed, paid, remaining: Math.max(0, billed - paid) };
  }, [filtered, payments, currency]);

  const handleDownloadPDF = async () => {
    if (!printRef.current) return;
    setIsExporting(true);
    try {
      const html2canvasModule = await import('html2canvas');
      const { jsPDF } = await import('jspdf');
      const html2canvas = (html2canvasModule as any).default || html2canvasModule;

      const canvas = await html2canvas(printRef.current, {
        scale: 2.5,
        useCORS: true,
        logging: false,
        backgroundColor: '#ffffff',
      });
      const imgData = canvas.toDataURL('image/jpeg', 0.95);
      const pdf = new jsPDF('p', 'mm', 'a4');
      const imgWidth = 210;
      const pageHeight = 297;
      const imgHeight = (canvas.height * imgWidth) / canvas.width;
      let heightLeft = imgHeight;
      let position = 0;

      pdf.addImage(imgData, 'JPEG', 0, position, imgWidth, imgHeight);
      heightLeft -= pageHeight;

      while (heightLeft >= 0) {
        position = heightLeft - imgHeight;
        pdf.addPage();
        pdf.addImage(imgData, 'JPEG', 0, position, imgWidth, imgHeight);
        heightLeft -= pageHeight;
      }

      pdf.save(`Rapport_Recouvrement_Factures_${new Date().toISOString().split('T')[0]}.pdf`);
    } catch (err) {
      console.error('Erreur export PDF :', err);
    } finally {
      setIsExporting(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[100000] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-[2px] animate-fade-in">
      <div className="w-full max-w-4xl rounded-none border shadow-2xl overflow-hidden flex flex-col max-h-[92vh]" onClick={e => e.stopPropagation()} style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}>
        <div className="p-4 border-b flex items-center justify-between shrink-0" style={{ borderColor: 'var(--border)' }}>
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-none bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20">
              <Download className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>Exportation Intelligente des Factures en PDF</h3>
              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>Filtrez les données avant la génération du document officiel de recouvrement</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={handleDownloadPDF} disabled={isExporting || filtered.length === 0} className="px-4 py-2 rounded-none bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs flex items-center gap-2 shadow-md transition-all cursor-pointer">
              {isExporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileDown className="w-4 h-4" />}
              <span>Télécharger le Rapport PDF ({filtered.length})</span>
            </button>
            <button onClick={onClose} className="p-2 rounded-none hover:bg-slate-500/10 text-slate-400 hover:text-rose-500 transition-all">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-4 border-b grid grid-cols-1 sm:grid-cols-4 gap-3 shrink-0" style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)' }}>
          <div>
            <label className="text-[10px] font-semibold uppercase text-slate-500 block mb-1">Statut de Paiement</label>
            <CustomSelect
              options={[
                { value: '', label: 'Toutes les factures' },
                { value: 'NON_PAYE', label: 'Factures Impayées' },
                { value: 'PARTIEL', label: 'Paiements Partiels' },
                { value: 'PAYE', label: 'Factures Soldées' },
              ]}
              value={filterStatus}
              onChange={setFilterStatus}
            />
          </div>

          <div>
            <label className="text-[10px] font-semibold uppercase text-slate-500 block mb-1">Classe / Niveau</label>
            <CustomSelect
              options={[
                { value: '', label: 'Toutes les classes' },
                ...classes.map(c => ({ value: c.nom, label: `Classe : ${c.nom}` })),
              ]}
              value={filterClass}
              onChange={setFilterClass}
            />
          </div>

          <div>
            <label className="text-[10px] font-semibold uppercase text-slate-500 block mb-1">Date de début</label>
            <DatePicker value={filterDateFrom} onChange={setFilterDateFrom} placeholder="Du..." />
          </div>

          <div>
            <label className="text-[10px] font-semibold uppercase text-slate-500 block mb-1">Date de fin</label>
            <DatePicker value={filterDateTo} onChange={setFilterDateTo} placeholder="Au..." />
          </div>
        </div>

        <div className="p-6 overflow-y-auto flex-1 bg-slate-900/90 flex justify-center">
          <div ref={printRef} className="bg-white text-black p-8 shadow-2xl rounded-sm w-full max-w-[210mm] min-h-[297mm] font-sans text-xs">
            <div className="flex justify-between items-start border-b-2 border-slate-900 pb-4 mb-6">
              <div>
                <h1 className="text-base font-semibold uppercase tracking-wider text-slate-900">{config?.schoolName || 'ÉCOLISA ENTERPRISE'}</h1>
                <p className="text-[10px] text-slate-600 font-semibold">{[config?.address, config?.subDivision, config?.province].filter(Boolean).join(', ')}</p>
                <p className="text-[10px] text-slate-600 font-semibold">Tél: {config?.phone || '—'} | Email: {config?.email || '—'}</p>
              </div>
              <div className="text-right">
                <span className="inline-block px-3 py-1 bg-slate-900 text-white text-[10px] font-semibold uppercase tracking-widest rounded-sm mb-1">RAPPORT DE RECOUVREMENT</span>
                <p className="text-[10px] font-mono font-bold text-slate-700">Date: {new Date().toLocaleDateString('fr-FR')}</p>
                <p className="text-[10px] text-slate-600 font-semibold">Filtre: {filterStatus ? filterStatus : 'Toutes'} | Classe: {filterClass || 'Toutes'}</p>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-4 mb-6">
              <div className="p-3 bg-slate-100 rounded-sm border border-slate-300">
                <p className="text-[9px] font-semibold text-slate-500 uppercase">TOTAL FACTURÉ</p>
                <p className="text-sm font-semibold text-slate-900 font-mono">{fmt(totals.billed)}</p>
              </div>
              <div className="p-3 bg-emerald-50 rounded-sm border border-emerald-300">
                <p className="text-[9px] font-semibold text-emerald-700 uppercase">DÉJÀ PAYÉ</p>
                <p className="text-sm font-semibold text-emerald-800 font-mono">{fmt(totals.paid)}</p>
              </div>
              <div className="p-3 bg-rose-50 rounded-sm border border-rose-300">
                <p className="text-[9px] font-semibold text-rose-700 uppercase">RESTE À RECOUVRER</p>
                <p className="text-sm font-semibold text-rose-800 font-mono">{fmt(totals.remaining)}</p>
              </div>
            </div>

            <table className="w-full border-collapse text-[10px] mb-8">
              <thead>
                <tr className="bg-slate-900 text-white font-semibold uppercase">
                  <th className="p-2 text-left">N° Facture</th>
                  <th className="p-2 text-left">Élève</th>
                  <th className="p-2 text-left">Classe</th>
                  <th className="p-2 text-right">Facturé</th>
                  <th className="p-2 text-right">Payé</th>
                  <th className="p-2 text-right">Solde</th>
                  <th className="p-2 text-center">Statut</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-300 border-b border-slate-300">
                {filtered.map(inv => {
                  const t = getInvoiceTotal(inv, currency);
                  const p = getInvoicePaid(inv, payments, currency);
                  const r = Math.max(0, t - p);
                  const invStatus = getInvoiceStatus(inv, payments, currency);
                  return (
                    <tr key={inv.id} className="even:bg-slate-50">
                      <td className="p-2 font-mono font-bold">{inv.numeroFacture}</td>
                      <td className="p-2 font-bold">{inv.nomEleve}</td>
                      <td className="p-2">{inv.nomClasse}</td>
                      <td className="p-2 text-right font-mono font-bold">{fmt(t)}</td>
                      <td className="p-2 text-right font-mono text-emerald-700 font-bold">{fmt(p)}</td>
                      <td className="p-2 text-right font-mono font-semibold" style={{ color: r > 0 ? '#b91c1c' : '#047857' }}>{fmt(r)}</td>
                      <td className="p-2 text-center font-bold">{invStatus === 'PAYE' ? 'SOLDÉ' : invStatus === 'PARTIEL' ? 'PARTIEL' : 'IMPAYÉ'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            <div className="flex justify-between items-center mt-12 pt-4 border-t border-slate-300 text-[10px] font-bold text-slate-700">
              <div>
                <p>Le Service de Comptabilité</p>
                <div className="h-12" />
                <p className="text-slate-500 font-normal">Sceau & Signature</p>
              </div>
              <div className="text-right">
                <p>Pour la Direction de l'Établissement</p>
                <div className="h-12" />
                <p className="text-slate-500 font-normal">Sceau & Signature</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};

const CreateInvoiceModal: React.FC<{
  students: Eleve[];
  feeTypes: TypeFraisScolaire[];
  years: AnneeScolaireConfig[];
  classes: ClasseScolaire[];
  onClose: () => void;
  onSaved: () => void;
}> = ({ students, feeTypes, years, classes, onClose, onSaved }) => {
  const { currency, exchangeRate } = useSchoolConfig();
  const fmt = (n: number, source?: string) => formatCurrency(n, currency, source || currency, exchangeRate);

  const [studentId, setStudentId] = useState<string>('');
  const [yearId, setYearId] = useState<string>(years.find(y => y.statut === 'EN_COURS')?.id || '');
  const [dueDate, setDueDate] = useState(() => new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]);
  const [lines, setLines] = useState<{ feeTypeId: string; montant: number }[]>([]);
  const [loading, setLoading] = useState(false);

  const activeYear = years.find(y => y.id === yearId) || years[0];
  const selectedStudent = students.find(s => s.id === studentId);

  const applicableFeeTypes = useMemo(() => {
    if (!selectedStudent) return feeTypes;
    const cls = classes.find(c => c.id === selectedStudent.classId || c.nom === selectedStudent.nomClasse);
    const option = getStudentOption(selectedStudent, cls ? [cls] : []);
    const ctx = {
      schoolYearId: yearId,
      classId: cls?.id || selectedStudent.classId,
      className: cls?.nom || selectedStudent.nomClasse,
      cycleId: cls?.cycleId,
      option,
      salleId: selectedStudent.salleId || cls?.salle,
      regime: selectedStudent.regime,
    };
    return feeTypes.filter(ft => isFeeTypeApplicable(ft, ctx, CYCLE_LABELS));
  }, [feeTypes, selectedStudent, classes, yearId]);

  const toggleFee = (ft: TypeFraisScolaire) => {
    const exists = lines.find(l => l.feeTypeId === ft.id);
    if (exists) {
      setLines(lines.filter(l => l.feeTypeId !== ft.id));
    } else {
      setLines([...lines, { feeTypeId: ft.id, montant: convertCurrency(ft.montant, ft.devise, currency, exchangeRate) }]);
    }
  };

  const total = lines.reduce((a, l) => a + l.montant, 0);

  const handleSubmit = async () => {
    if (!studentId || lines.length === 0) return;
    setLoading(true);
    const invoiceLignes: LigneFacture[] = lines.map(l => {
      const ft = feeTypes.find(f => f.id === l.feeTypeId)!;
      return {
        id: uuid(),
        invoiceId: '',
        feeTypeId: ft.id,
        nom: ft.nom,
        categorie: ft.categorie,
        montant: l.montant,
        devise: (currency as string) || 'USD',
      };
    });
    const invoice: FactureEleve = {
      id: uuid(),
      anneeScolaireId: yearId,
      anneeScolaire: activeYear?.nom,
      numeroFacture: `F-${Date.now()}`,
      eleveId: studentId,
      studentId,
      nomEleve: `${selectedStudent?.prenom || ''} ${selectedStudent?.nom || ''}`.trim() || 'Eleve',
      nomClasse: selectedStudent?.nomClasse || '—',
      montantTotal: total,
      montantPaye: 0,
      devise: (currency as string) || 'USD',
      statut: 'NON_PAYE',
      dateEcheance: dueDate,
      lignes: invoiceLignes,
    };
    await LocalDatabaseService.addInvoice(invoice);
    setLoading(false);
    onSaved();
    onClose();
  };

  const studentOptions = [
    { value: '', label: 'Sélectionner un élève' },
    ...students.map(s => ({ value: s.id, label: `${s.prenom} ${s.nom} · ${s.nomClasse || s.classId}` })),
  ];
  const yearOptions = years.map(y => ({ value: y.id, label: y.nom }));

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, []);

  return createPortal(
    <div className="fixed inset-0 z-[100000] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-[2px] animate-fade-in">
      <div className="w-full max-w-2xl rounded-none border shadow-2xl p-6 max-h-[92vh] overflow-y-auto animate-scale-in" onClick={e => e.stopPropagation()} style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)', color: 'var(--text-primary)', boxShadow: 'var(--shadow-2xl)' }}>
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-none bg-indigo-500/15 text-indigo-600">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-semibold" style={{ color: 'var(--text-primary)' }}>Nouvelle facture</h3>
              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>Sélectionnez l'élève, l'année et les frais à facturer.</p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 rounded-none hover:bg-slate-500/10 text-slate-400 hover:text-rose-500 transition-all">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider mb-1.5" style={{ color: 'var(--text-muted)' }}>Élève</label>
              <CustomSelect options={studentOptions} value={studentId} onChange={setStudentId} searchable />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider mb-1.5" style={{ color: 'var(--text-muted)' }}>Année scolaire</label>
              <CustomSelect options={yearOptions} value={yearId} onChange={setYearId} />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider mb-1.5" style={{ color: 'var(--text-muted)' }}>Date d'échéance</label>
            <DatePicker value={dueDate} onChange={setDueDate} />
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider mb-2" style={{ color: 'var(--text-muted)' }}>Types de frais</label>
            <div className="grid grid-cols-2 gap-2 max-h-64 overflow-y-auto pr-1">
              {applicableFeeTypes.map(ft => {
                const selected = lines.find(l => l.feeTypeId === ft.id);
                return (
                  <button
                    key={ft.id}
                    onClick={() => toggleFee(ft)}
                    className="p-3 rounded-none border text-left transition-all hover:border-indigo-500/30"
                    style={{
                      borderColor: selected ? '#6366f1' : 'var(--border)',
                      background: selected ? 'rgba(99,102,241,0.10)' : 'var(--bg-surface)',
                      borderWidth: selected ? '2px' : '1px',
                    }}
                  >
                    <p className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>{ft.nom}</p>
                    <p className="text-[10px]" style={{ color: 'var(--text-muted)' }}>{ft.categorie.replace(/_/g, ' ')} · {fmt(ft.montant, ft.devise)}</p>
                    {selected && (
                      <NumberInput
                        value={selected.montant}
                        onChange={v => setLines(lines.map(l => l.feeTypeId === ft.id ? { ...l, montant: v } : l))}
                        onClick={e => (e.target as HTMLInputElement).focus()}
                        min={0}
                        placeholder="Montant"
                        className="mt-2 w-full text-sm rounded-none border px-2 py-1.5"
                        style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="p-4 rounded-none flex items-center justify-between" style={{ background: 'var(--bg-sunken)', border: '1px solid var(--border)' }}>
            <span className="text-sm font-bold" style={{ color: 'var(--text-muted)' }}>Total facture</span>
            <span className="text-xl font-semibold" style={{ color: 'var(--text-primary)' }}>{fmt(total)}</span>
          </div>

          <button
            onClick={handleSubmit}
            disabled={loading || !studentId || lines.length === 0}
            className="w-full rounded-none py-3.5 text-sm font-semibold flex items-center justify-center gap-2 transition-all hover:opacity-90"
            style={{ background: '#6366f1', color: 'white', opacity: loading || !studentId || lines.length === 0 ? 0.5 : 1 }}
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
            {loading ? 'Création...' : 'Créer la facture'}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};

// ── MODALE DE PRÉVISUALISATION & DÉTAILS FACTURE (A4, TICKET & ENCAISSEMENTS) ────
export const InvoiceDetailModal: React.FC<{
  invoice: FactureEleve;
  payments: TransactionPaiement[];
  feeTypes: TypeFraisScolaire[];
  initialTab?: 'a4' | 'ticket' | 'details';
  onClose: () => void;
  onPay: () => void;
  onViewReceipt?: (payment: TransactionPaiement) => void;
}> = ({ invoice, payments, feeTypes, initialTab = 'a4', onClose, onPay, onViewReceipt }) => {
  const { config, currency, exchangeRate, format } = useSchoolConfig();
  
  const invoiceLines: LigneFacture[] = useMemo(() => {
    let raw = invoice?.lignes;
    if (typeof raw === 'string') {
      try { raw = JSON.parse(raw); } catch { raw = []; }
    }
    const lines = Array.isArray(raw) ? raw : [];
    if (lines.length > 0) return lines;
    // Ligne de secours si aucune ligne détaillée n'est enregistrée
    if (invoice?.montantTotal && invoice.montantTotal > 0) {
      return [{
        id: `line_fallback_${invoice.id}`,
        invoiceId: invoice.id,
        feeTypeId: '',
        nom: 'Frais Scolaires d\'Écolage',
        montant: invoice.montantTotal,
        devise: invoice.devise || currency,
        categorie: 'FRAIS_MINERVAL',
      }];
    }
    return [];
  }, [invoice?.lignes, invoice?.montantTotal, invoice?.devise, invoice?.id, currency]);

  const invTotal = useMemo(() => {
    if (!invoice) return 0;
    const t = getInvoiceTotal({ ...invoice, lignes: invoiceLines }, currency);
    return Number.isFinite(t) ? t : 0;
  }, [invoice, invoiceLines, currency]);

  const invPaid = useMemo(() => {
    const sum = (Array.isArray(payments) ? payments : []).reduce((a, p) => a + getPaymentAmount(p, currency), 0);
    return Number.isFinite(sum) ? sum : 0;
  }, [payments, currency]);

  const remaining = Math.max(0, invTotal - invPaid);

  const [activeTab, setActiveTab] = useState<'a4' | 'ticket' | 'details'>(initialTab);
  const [zoom, setZoom] = useState<number>(initialTab === 'ticket' ? 1.2 : 1.0);
  const [isPrinting, setIsPrinting] = useState(false);
  const [copied, setCopied] = useState(false);

  const a4PrintRef = useRef<HTMLDivElement>(null);
  const ticketPrintRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  if (!invoice) return null;

  const schoolName = config?.schoolName || (config as any)?.nom || 'COMPLEXE SCOLAIRE';
  const schoolAddress = [config?.address, config?.subDivision, config?.province].filter(Boolean).join(', ') || '';
  const schoolPhone = config?.phone || '';
  const schoolEmail = config?.email || '';

  const dateEcheanceFmt = invoice.dateEcheance?.split('T')[0] || '—';
  const isSolde = remaining <= 0.001;

  const handleCopyNumber = () => {
    navigator.clipboard.writeText(invoice.numeroFacture || '').then(() => {
      setCopied(true);
      showToast('N° de Facture copié !', invoice.numeroFacture, 'info', 2000);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  // Impression A4 Directe
  const handlePrintA4 = async () => {
    if (!a4PrintRef.current) return;
    setIsPrinting(true);
    const electron = (window as any).electronAPI;
    const configuredPrinter = config?.a4PrinterName;
    try {
      if (electron?.printA4) {
        const result = await electron.printA4({
          html: a4PrintRef.current.innerHTML,
          deviceName: configuredPrinter,
          silent: !!configuredPrinter,
        });
        if (result?.success) {
          showToast('Facture imprimée', configuredPrinter || 'Imprimante A4 par défaut', 'success');
          setIsPrinting(false);
          return;
        }
      }
      window.print();
    } catch (err) {
      console.warn('Impression A4 fallback:', err);
      window.print();
    } finally {
      setIsPrinting(false);
    }
  };

  // Impression Ticket Directe
  const handlePrintTicket = async () => {
    const targetRef = ticketPrintRef.current || a4PrintRef.current;
    if (!targetRef) return;
    setIsPrinting(true);
    const electron = (window as any).electronAPI;
    const configuredPrinter = config?.thermalPrinterName;
    try {
      if (electron?.printReceipt) {
        const result = await electron.printReceipt({
          html: targetRef.innerHTML,
          deviceName: configuredPrinter,
          silent: !!configuredPrinter,
        });
        if (result?.success) {
          showToast('Ticket Facture imprimé', configuredPrinter || 'Imprimante thermique par défaut', 'success');
          setIsPrinting(false);
          return;
        }
      }
      window.print();
    } catch (err) {
      console.warn('Impression ticket fallback:', err);
      window.print();
    } finally {
      setIsPrinting(false);
    }
  };

  // Export PDF Haute Définition
  const handleDownloadPDF = async () => {
    const targetEl = activeTab === 'ticket' ? ticketPrintRef.current : a4PrintRef.current;
    if (!targetEl) return;
    setIsPrinting(true);
    try {
      const html2canvasModule = await import('html2canvas');
      const { jsPDF } = await import('jspdf');
      const html2canvas = (html2canvasModule as any).default || html2canvasModule;

      const isTicket = activeTab === 'ticket';
      const canvas = await html2canvas(targetEl, {
        scale: 2.5,
        useCORS: true,
        logging: false,
        backgroundColor: '#ffffff',
      });
      const imgData = canvas.toDataURL('image/jpeg', 0.95);
      const pdf = isTicket
        ? new jsPDF({ orientation: 'p', unit: 'mm', format: [80, 220] })
        : new jsPDF('p', 'mm', 'a4');

      const pdfWidth = isTicket ? 80 : 210;
      const pdfHeight = (canvas.height * pdfWidth) / canvas.width;
      pdf.addImage(imgData, 'JPEG', 0, 0, pdfWidth, pdfHeight);
      pdf.save(`Facture_${invoice.numeroFacture}.pdf`);
      showToast('PDF Téléchargé !', `Facture N° ${invoice.numeroFacture} enregistrée en PDF.`, 'success');
    } catch (err) {
      console.error('Erreur export PDF facture :', err);
      showToast('Erreur export', 'Impossible de générer le fichier PDF.', 'error');
    } finally {
      setIsPrinting(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[100000] flex flex-col items-center justify-start p-3 sm:p-5 bg-slate-950/80 backdrop-blur-[2px] animate-fade-in overflow-y-auto">
      {/* BARRE DE COMMANDES EN-TÊTE AVEC CHOIX DU FORMAT, ZOOM ET IMPRESSION */}
      <div
        className="w-full max-w-5xl mb-4 p-3 rounded-none border flex flex-wrap items-center justify-between gap-3 shadow-xl shrink-0 animate-scale-in"
        onClick={e => e.stopPropagation()}
        style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
      >
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-none bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20">
            <Receipt className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Facture Scolaire {invoice.numeroFacture}
              </h3>
              <button
                type="button"
                onClick={handleCopyNumber}
                className="text-[10px] px-1.5 py-0.5 rounded-none border font-bold text-slate-400 hover:text-indigo-600 transition-colors cursor-pointer"
                style={{ borderColor: 'var(--border)' }}
                title="Copier le N° de facture"
              >
                {copied ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
              </button>
            </div>
            <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              {invoice.nomEleve} · Classe : {invoice.nomClasse} · Année : {invoice.anneeScolaire || 'En cours'}
            </p>
          </div>
        </div>

        {/* ONGLETS FORMAT : A4 / TICKET POS / DÉTAILS */}
        <div className="flex items-center gap-1 p-1 rounded-none border" style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)' }}>
          <button
            type="button"
            onClick={() => { setActiveTab('a4'); setZoom(1.0); }}
            className={`px-3 py-1.5 rounded-none text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
              activeTab === 'a4' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Facture A4</span>
          </button>
          <button
            type="button"
            onClick={() => { setActiveTab('ticket'); setZoom(1.2); }}
            className={`px-3 py-1.5 rounded-none text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
              activeTab === 'ticket' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Receipt className="w-3.5 h-3.5" />
            <span>Ticket POS (80mm)</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('details')}
            className={`px-3 py-1.5 rounded-none text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
              activeTab === 'details' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <CreditCard className="w-3.5 h-3.5" />
            <span>Versements ({payments.length})</span>
          </button>
        </div>

        {/* OUTILS DE ZOOM ET ACTIONS */}
        <div className="flex items-center gap-2 flex-wrap">
          {activeTab !== 'details' && (
            <div className="flex items-center rounded-none border p-0.5 shadow-xs" style={{ borderColor: 'var(--border)', background: 'var(--bg-sunken)' }}>
              <button
                type="button"
                onClick={() => setZoom(z => Math.max(0.6, Math.round((z - 0.1) * 100) / 100))}
                className="p-1 rounded-none text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-500/10 cursor-pointer"
                title="Dézoomer"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <span className="text-[11px] font-mono font-bold px-2 text-center min-w-[42px] select-none text-slate-700 dark:text-slate-300">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setZoom(z => Math.min(1.8, Math.round((z + 0.1) * 100) / 100))}
                className="p-1 rounded-none text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-500/10 cursor-pointer"
                title="Zoomer"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setZoom(activeTab === 'ticket' ? 1.2 : 1.0)}
                className="p-1 rounded-none text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                title="Réinitialiser zoom"
              >
                <RotateCcw className="w-3 h-3" />
              </button>
            </div>
          )}

          {activeTab === 'ticket' ? (
            <button
              type="button"
              onClick={handlePrintTicket}
              disabled={isPrinting}
              className="px-3 py-1.5 rounded-none bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs flex items-center gap-1.5 shadow-xs transition-all cursor-pointer"
            >
              {isPrinting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Printer className="w-3.5 h-3.5" />}
              <span>Imprimer Ticket</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handlePrintA4}
              disabled={isPrinting}
              className="px-3 py-1.5 rounded-none bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs flex items-center gap-1.5 shadow-xs transition-all cursor-pointer"
            >
              {isPrinting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Printer className="w-3.5 h-3.5" />}
              <span>Imprimer Facture A4</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleDownloadPDF}
            disabled={isPrinting}
            className="px-3 py-1.5 rounded-none border font-semibold text-xs flex items-center gap-1.5 transition-all cursor-pointer hover:bg-slate-500/10"
            style={{ borderColor: 'var(--border)', color: 'var(--text-primary)' }}
          >
            <Download className="w-3.5 h-3.5" />
            <span>PDF</span>
          </button>

          {remaining > 0 && (
            <button
              type="button"
              onClick={onPay}
              className="px-3 py-1.5 rounded-none bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs flex items-center gap-1.5 shadow-xs transition-all cursor-pointer"
            >
              <CreditCard className="w-3.5 h-3.5" />
              <span>Encaisser ({format(remaining, currency)})</span>
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-none border text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer"
            style={{ borderColor: 'var(--border)' }}
            title="Fermer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* ZONE D'AFFICHAGE DU DOCUMENT VISUEL */}
      <div className="w-full max-w-5xl flex-1 flex flex-col items-center justify-start pb-8">
        {/* VUE 1 : FACTURE FORMAT A4 OFFICIELLE */}
        {activeTab === 'a4' && (
          <div
            ref={a4PrintRef}
            className="relative bg-white text-slate-900 p-6 w-[210mm] min-h-[297mm] shadow-2xl mx-auto font-sans text-[11px] overflow-hidden border border-slate-200 select-text"
            style={{
              transform: `scale(${zoom})`,
              transformOrigin: 'top center',
              marginBottom: `${Math.max(0, (zoom - 1) * 310)}mm`,
            }}
          >
            {/* LOGO EN FILIGRANE DISCRET ET ÉLÉGANT */}
            {config?.logoUrl && (
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none opacity-[0.05] z-0">
                <img src={config.logoUrl} alt="Filigrane Logo" className="w-[150mm] max-h-[150mm] object-contain filter grayscale" />
              </div>
            )}

            <div className="relative z-10 space-y-3.5">
              {/* EN-TÊTE RÉPUBLIQUE & ÉTABLISSEMENT COMPACT */}
              <div className="flex justify-between items-start border-b-2 border-slate-900 pb-3">
                <div className="flex items-center gap-3">
                  {config?.logoUrl ? (
                    <img src={config.logoUrl} alt="Logo" className="h-12 max-w-[110px] object-contain" />
                  ) : null}
                  <div>
                    <p className="text-[8.5px] font-black tracking-widest text-slate-500 uppercase">RÉPUBLIQUE DÉMOCRATIQUE DU CONGO — MINISTÈRE DE L'EPST</p>
                    <h1 className="text-base font-black uppercase tracking-wider text-slate-900 leading-tight mt-0.5">{schoolName}</h1>
                    {schoolAddress && <p className="text-[9.5px] text-slate-600 font-semibold">{schoolAddress}</p>}
                    {(schoolPhone || schoolEmail) && (
                      <p className="text-[9.5px] text-slate-600 font-semibold">
                        {schoolPhone && <span>Tél: {schoolPhone}</span>} {schoolEmail && <span>| Email: {schoolEmail}</span>}
                      </p>
                    )}
                  </div>
                </div>
                <div className="text-right">
                  <span className={`inline-block px-2.5 py-0.5 text-white text-[9.5px] font-black uppercase tracking-wider mb-1 shadow-xs ${
                    isSolde ? 'bg-emerald-700' : remaining < invTotal ? 'bg-amber-600' : 'bg-rose-600'
                  }`}>
                    {isSolde ? 'FACTURE ACQUITTÉE' : remaining < invTotal ? 'FACTURE PARTIELLE' : 'FACTURE IMPAYÉE'}
                  </span>
                  <p className="text-[11px] font-mono font-black text-slate-900">N° {invoice.numeroFacture}</p>
                  <p className="text-[9.5px] text-slate-600 font-bold">Échéance : {dateEcheanceFmt}</p>
                  <p className={`text-[9px] font-black ${isSolde ? 'text-emerald-700' : remaining < invTotal ? 'text-amber-600' : 'text-rose-600'}`}>
                    Statut : {isSolde ? 'SOLDÉE (100%)' : remaining < invTotal ? 'PARTIELLEMENT RÉGLÉE' : 'IMPAYÉE (À RÉGLER)'}
                  </p>
                </div>
              </div>

              {/* FICHE IDENTITÉ ÉLÈVE & CLASSE COMPACTE */}
              <div className="border border-slate-300 overflow-hidden">
                <table className="w-full text-[10px]">
                  <tbody>
                    <tr className="border-b border-slate-200 bg-slate-50">
                      <td className="px-2 py-1.5 font-black uppercase text-slate-500 w-1/5">Élève :</td>
                      <td className="px-2 py-1.5 font-black text-slate-900 text-xs w-3/10">{invoice.nomEleve}</td>
                      <td className="px-2 py-1.5 font-black uppercase text-slate-500 w-1/5 border-l border-slate-200">Matricule :</td>
                      <td className="px-2 py-1.5 font-mono font-bold text-indigo-700 w-3/10">{invoice.studentId || '—'}</td>
                    </tr>
                    <tr>
                      <td className="px-2 py-1.5 font-black uppercase text-slate-500">Classe :</td>
                      <td className="px-2 py-1.5 font-bold text-slate-800">{invoice.nomClasse || '—'}</td>
                      <td className="px-2 py-1.5 font-black uppercase text-slate-500 border-l border-slate-200">Année :</td>
                      <td className="px-2 py-1.5 font-bold text-slate-800">{invoice.anneeScolaire || '—'}</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* TABLEAU DES LIGNES DE FRAIS COMPACT */}
              <div>
                <h4 className="text-[9.5px] font-black uppercase text-slate-700 tracking-wider mb-1.5">Détail des frais scolaires facturés</h4>
                <table className="w-full border-collapse text-[10px]">
                  <thead>
                    <tr className="bg-slate-900 text-white font-black uppercase tracking-wider text-[9px]">
                      <th className="px-2 py-1.5 text-left">Désignation du Frais</th>
                      <th className="px-2 py-1.5 text-left">Catégorie</th>
                      <th className="px-2 py-1.5 text-right">Montant</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 border-b border-slate-300">
                    {invoiceLines.map((l, idx) => (
                      <tr key={idx} className={idx % 2 === 1 ? 'bg-slate-50' : ''}>
                        <td className="px-2 py-1.5 font-bold text-slate-900">{l.nom}</td>
                        <td className="px-2 py-1.5 text-slate-600 font-medium">{l.categorie?.replace(/_/g, ' ') || 'Frais'}</td>
                        <td className={`px-2 py-1.5 text-right font-mono font-bold ${isSolde ? 'text-emerald-700' : 'text-rose-600'}`}>
                          {format(l.montant, l.devise || invoice.devise || currency)}
                        </td>
                      </tr>
                    ))}
                    {invoiceLines.length === 0 && (
                      <tr>
                        <td colSpan={3} className="p-3 text-center text-slate-400 italic">
                          Frais d'écolage annuel / Minerval standard
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              {/* SYNTHÈSE FINANCIÈRE COMPACTE & COLORATION INTELLIGENTE */}
              <div className="flex justify-end pt-1">
                <div className={`w-72 space-y-1.5 text-[10.5px] p-3 border shadow-xs ${remaining > 0 ? 'bg-rose-50/60 border-rose-300' : 'bg-emerald-50/60 border-emerald-300'}`}>
                  <div className="flex justify-between border-b border-slate-200 pb-1 font-bold text-slate-700">
                    <span>TOTAL FACTURÉ :</span>
                    <span className="font-mono font-black text-slate-900">{format(invTotal, currency)}</span>
                  </div>
                  <div className="flex justify-between border-b border-slate-200 pb-1 font-bold text-emerald-700">
                    <span>TOTAL DÉJÀ VERSÉ :</span>
                    <span className="font-mono font-black text-emerald-700">{format(invPaid, currency)}</span>
                  </div>
                  <div className={`flex justify-between pt-1 font-black text-xs border-t-2 border-slate-900 ${remaining > 0 ? 'text-rose-600' : 'text-emerald-700'}`}>
                    <span>{remaining > 0 ? 'SOLDE IMPAYÉ À RÉGLER :' : 'SOLDE RESTANT DÛ :'}</span>
                    <span className="font-mono text-sm">{format(remaining, currency)}</span>
                  </div>
                </div>
              </div>

              {/* MONTANT EN TOUTES LETTRES CONFORME OHADA / RDC */}
              <div className="px-3 py-2 bg-slate-50 border border-slate-300 text-[10px] italic text-slate-800">
                <span className="font-bold not-italic">Arrêté la présente facture à la somme de : </span>
                <span className={`font-semibold underline ${remaining > 0 ? 'text-rose-700' : 'text-emerald-700'}`}>
                  {formatAmountInFrenchWords(remaining > 0 ? remaining : invTotal, invoice.devise || currency)}
                </span>
              </div>

              {/* CODE BARRE ET SIGNATURES */}
              <div className="pt-5 border-t border-slate-300 flex items-end justify-between text-[9.5px] font-bold text-slate-700">
                <div className="text-center w-1/3">
                  <p className="font-black text-slate-900 uppercase">La Caisse / Recouvrement</p>
                  <div className="h-11 flex items-center justify-center text-[8.5px] text-slate-400 italic">Cachet & Signature</div>
                  <p className="text-slate-500 font-normal">Mention « Pour Acquit »</p>
                </div>

                <div className="text-center px-4 w-1/3">
                  <Barcode128 value={invoice.numeroFacture} height={28} />
                  <span className="text-[9px] font-mono text-slate-500 font-bold block mt-0.5">* {invoice.numeroFacture} *</span>
                </div>

                <div className="text-center w-1/3">
                  <p className="font-black text-slate-900 uppercase">La Direction Scolaire</p>
                  <div className="h-14 flex items-center justify-center text-[9px] text-slate-400 italic">Sceau officiel de l'école</div>
                  <p className="text-slate-500 font-normal">Approbation Direction</p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* VUE 2 : FACTURE FORMAT TICKET THERMIQUE (80MM) */}
        {activeTab === 'ticket' && (
          <div
            ref={ticketPrintRef}
            className="receipt-ticket bg-white text-black p-4 shadow-2xl mx-auto text-[11px] leading-relaxed border border-slate-300 select-text"
            style={{
              width: '100%',
              maxWidth: '76mm',
              fontFamily: 'Calibri, Arial, "Helvetica Neue", sans-serif',
              transform: `scale(${zoom})`,
              transformOrigin: 'top center',
              marginBottom: `${Math.max(0, (zoom - 1) * 200)}mm`,
            }}
          >
            {/* EN-TÊTE TICKET */}
            <div style={{ textAlign: 'center', borderBottom: '2px solid #000', paddingBottom: '6px', marginBottom: '6px' }}>
              <div style={{ fontSize: '9px', fontWeight: 900, textTransform: 'uppercase' }}>RÉPUBLIQUE DÉMOCRATIQUE DU CONGO</div>
              <div style={{ fontSize: '8px', fontWeight: 700, textTransform: 'uppercase' }}>MINISTÈRE DE L'ÉDUCATION NATIONALE</div>
              {config?.logoUrl && (
                <img src={config.logoUrl} alt="Logo" style={{ height: '40px', maxWidth: '140px', objectFit: 'contain', margin: '4px auto', display: 'block' }} />
              )}
              <div style={{ fontSize: '13px', fontWeight: 900, textTransform: 'uppercase' }}>{schoolName}</div>
              {schoolAddress && <div style={{ fontSize: '9.5px', fontWeight: 700 }}>{schoolAddress}</div>}
            </div>

            {/* TITRE TICKET */}
            <div style={{ textAlign: 'center', marginBottom: '6px' }}>
              <div style={{
                display: 'inline-block',
                padding: '3px 8px',
                border: '1.5px solid #000',
                fontSize: '11px',
                fontWeight: 900,
                textTransform: 'uppercase',
              }}>
                {isSolde ? 'FACTURE ACQUITTÉE' : 'NOTE DE DÉBIT / FACTURE'}
              </div>
              <div style={{ fontSize: '11px', fontWeight: 900, marginTop: '4px' }}>N° FACTURE : {invoice.numeroFacture}</div>
              <div style={{ fontSize: '9px', fontWeight: 700 }}>ÉCHÉANCE : {dateEcheanceFmt}</div>
            </div>

            {/* ÉLÈVE INFO */}
            <div style={{ borderTop: '1px dashed #000', borderBottom: '1px dashed #000', padding: '5px 0', marginBottom: '6px', fontSize: '10.5px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '2px' }}>
                <span style={{ fontWeight: 700 }}>ÉLÈVE :</span>
                <span style={{ fontWeight: 900 }}>{invoice.nomEleve}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '2px' }}>
                <span style={{ fontWeight: 700 }}>MATRICULE :</span>
                <span style={{ fontWeight: 900 }}>{invoice.studentId || '—'}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ fontWeight: 700 }}>CLASSE :</span>
                <span style={{ fontWeight: 900 }}>{invoice.nomClasse || '—'}</span>
              </div>
            </div>

            {/* LIGNES DE FRAIS */}
            <div style={{ borderBottom: '1px dashed #000', paddingBottom: '6px', marginBottom: '6px' }}>
              <div style={{ fontSize: '9.5px', fontWeight: 900, textAlign: 'center', marginBottom: '4px' }}>— FRAIS FACTURÉS —</div>
              {invoiceLines.map((l, idx) => (
                <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '2.5px', fontSize: '10.5px' }}>
                  <span style={{ fontWeight: 700, flex: 1, paddingRight: '4px' }}>• {l.nom}</span>
                  <span style={{ fontWeight: 900 }}>{format(l.montant, l.devise || invoice.devise || currency)}</span>
                </div>
              ))}
            </div>

            {/* TOTAUX */}
            <div style={{ borderBottom: '1.5px solid #000', paddingBottom: '6px', marginBottom: '6px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '2px', fontSize: '10px' }}>
                <span style={{ fontWeight: 700 }}>TOTAL FACTURÉ :</span>
                <span style={{ fontWeight: 900 }}>{format(invTotal, currency)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '2px', fontSize: '10px' }}>
                <span style={{ fontWeight: 700 }}>DÉJÀ VERSÉ :</span>
                <span style={{ fontWeight: 900 }}>{format(invPaid, currency)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 6px', border: '1.5px solid #000', marginTop: '4px' }}>
                <span style={{ fontSize: '11px', fontWeight: 900 }}>RESTE DÛ :</span>
                <span style={{ fontSize: '14px', fontWeight: 900 }}>{format(remaining, currency)}</span>
              </div>
              <div style={{ marginTop: '4px', fontSize: '9px', fontStyle: 'italic' }}>
                En lettres : {formatAmountInFrenchWords(remaining > 0 ? remaining : invTotal, invoice.devise || currency)}
              </div>
            </div>

            {/* CODE BARRE */}
            <div style={{ textAlign: 'center', marginBottom: '6px' }}>
              <Barcode128 value={invoice.numeroFacture} height={26} />
            </div>

            {/* SIGNATURES */}
            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '6px', textAlign: 'center', fontSize: '8.5px', fontWeight: 900 }}>
              <div style={{ flex: 1 }}>POUR ACQUIT / LA CAISSE</div>
              <div style={{ flex: 1 }}>LA DIRECTION</div>
            </div>
          </div>
        )}

        {/* VUE 3 : DÉTAILS & HISTORIQUE DES ENCAISSEMENTS */}
        {activeTab === 'details' && (
          <div
            className="w-full max-w-2xl rounded-none border shadow-2xl p-6 space-y-4 animate-scale-in"
            style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
          >
            {/* STATUT + MONTANTS */}
            <div className="grid grid-cols-3 gap-3">
              <div className="p-3.5 rounded-none border shadow-2xs" style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)' }}>
                <p className="text-[10px] font-bold uppercase text-slate-500">Total Facturé</p>
                <p className="text-xl font-bold" style={{ color: 'var(--text-primary)' }}>{format(invTotal, currency)}</p>
              </div>
              <div className="p-3.5 rounded-none border shadow-2xs" style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)' }}>
                <p className="text-[10px] font-bold uppercase text-slate-500">Total Versé</p>
                <p className="text-xl font-bold text-emerald-600 dark:text-emerald-400">{format(invPaid, currency)}</p>
              </div>
              <div className="p-3.5 rounded-none border shadow-2xs" style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)' }}>
                <p className="text-[10px] font-bold uppercase text-slate-500">Reste Dû</p>
                <p className="text-xl font-bold" style={{ color: remaining > 0 ? '#ef4444' : '#10b981' }}>{format(remaining, currency)}</p>
              </div>
            </div>

            {/* LIGNES DE FRAIS */}
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider mb-2 text-slate-500">Lignes de facturation</h4>
              <div className="rounded-none border overflow-hidden divide-y" style={{ borderColor: 'var(--border)' }}>
                {invoiceLines.map((l, idx) => (
                  <div key={idx} className="flex items-center justify-between p-3 text-xs" style={{ background: idx % 2 ? 'var(--bg-sunken)' : 'transparent' }}>
                    <div>
                      <p className="font-bold" style={{ color: 'var(--text-primary)' }}>{l.nom}</p>
                      <p className="text-[10px]" style={{ color: 'var(--text-muted)' }}>{l.categorie?.replace(/_/g, ' ')}</p>
                    </div>
                    <span className="font-mono font-bold" style={{ color: 'var(--text-primary)' }}>{format(l.montant, l.devise || invoice.devise || currency)}</span>
                  </div>
                ))}
                {invoiceLines.length === 0 && (
                  <div className="p-4 text-center text-xs text-slate-400">Aucune ligne détaillée enregistrée.</div>
                )}
              </div>
            </div>

            {/* PAIEMENTS REÇUS */}
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider mb-2 text-slate-500">Paiements & Reçus enregistrés ({payments.length})</h4>
              <div className="rounded-none border overflow-hidden divide-y" style={{ borderColor: 'var(--border)' }}>
                {payments.map((p, idx) => (
                  <div key={p.id} className="flex items-center justify-between p-3 text-xs" style={{ background: idx % 2 ? 'var(--bg-sunken)' : 'transparent' }}>
                    <div>
                      <p className="font-mono font-bold text-emerald-700 dark:text-emerald-400">{p.numeroRecu}</p>
                      <p className="text-[10px] text-slate-500">{p.moyenPaiement} · {p.dateCreation?.split('T')[0]}</p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">{format(getPaymentAmount(p, currency), currency)}</span>
                      {onViewReceipt && (
                        <button
                          type="button"
                          onClick={() => onViewReceipt(p)}
                          className="px-2 py-1 rounded-none border text-[10px] font-bold text-indigo-600 hover:bg-indigo-500/10 cursor-pointer"
                          style={{ borderColor: 'var(--border)' }}
                        >
                          Voir Reçu
                        </button>
                      )}
                    </div>
                  </div>
                ))}
                {payments.length === 0 && (
                  <div className="p-4 text-center text-xs text-slate-400">Aucun paiement enregistré pour cette facture.</div>
                )}
              </div>
            </div>

            {/* BOUTON D'ACTION ENCAISSEMENT */}
            {remaining > 0 && (
              <div className="pt-2">
                <button
                  type="button"
                  onClick={onPay}
                  className="w-full py-3 rounded-none bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-md transition-all cursor-pointer"
                >
                  <CreditCard className="w-4 h-4" />
                  <span>Encaisser le solde restant ({format(remaining, currency)})</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
};
