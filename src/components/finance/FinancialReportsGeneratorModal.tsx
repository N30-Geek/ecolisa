import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  X, FileText, FileSpreadsheet, FileType, Printer,
  Search, Columns, Loader2, Maximize2, Minimize2, ZoomIn, ZoomOut,
  Receipt, ArrowDownCircle, ArrowUpCircle, Building2, Landmark,
  BookOpen, Users, Package, Target, BarChart3, Scale, FolderOpen,
} from 'lucide-react';
import { useSchoolConfig } from '../../hooks/useSchoolConfig';
import { LocalDatabaseService } from '../../services/localDatabase';
import { convertCurrency, formatCurrency } from '../../utils/currency';
import { getInvoiceTotal, getInvoicePaid, getInvoiceStatus, round2 } from '../../utils/financeCalculations';
import { getOptionLabel, normalizeOptionCode } from '../../utils/options';
import { normalizeAccessCycle } from '../../utils/permissions';
import { formatClassSelectOptions } from '../../utils/academicContext';
import { CustomSelect } from '../common/CustomSelect';
import { CustomDatePicker } from '../common/CustomDatePicker';
import type {
  FactureEleve, TransactionPaiement, OperationCaisse, Eleve,
  ClasseScolaire, TypeFraisScolaire, AnneeScolaireConfig, BudgetPrevisionnel,
  CompteComptable, JournalComptable, EcritureComptable, FichePaie,
  MembrePersonnel, NoteFraisProfessionnel, ArticleInventaireScolaire,
} from '../../types';

export type FinancialReportTemplate =
  // 1. Pièces justificatives (Documents de base)
  | 'CARNET_RECUS'
  | 'BON_ENTREE_CAISSE'
  | 'BON_SORTIE_CAISSE'
  | 'FACTURES_FOURNISSEURS'
  | 'BORDEREAUX_BANCAIRES'
  | 'FACTURIER'
  // 2. Livres et registres comptables (Documents de suivi)
  | 'LIVRE_CAISSE'
  | 'LIVRE_BANQUE'
  | 'CAHIER_PERCEPTION'
  | 'LIVRE_JOURNAL_SYSCOHADA'
  | 'GRAND_LIVRE_SYSCOHADA'
  // 3. Personnel et patrimoine
  | 'REGISTRE_PAIE'
  | 'REGISTRE_INVENTAIRE'
  // 4. Synthèse et prévision
  | 'FICHE_PREVISION_BUDGETAIRE'
  | 'RAPPORT_FINANCIER_PERIODIQUE'
  | 'BALANCE_COMPTES_SYSCOHADA'
  | 'BILAN_COMPTABLE_SYSCOHADA'
  // Rétrocompatibilité
  | 'BON_DECAISSEMENT'
  | 'CAHIER_RECETTES_AUTOFINANCEMENT';

interface FinancialReportsGeneratorModalProps {
  onClose: () => void;
  activeSchoolYear?: string;
  initialTemplate?: FinancialReportTemplate;
}

interface ColumnDef {
  key: string;
  label: string;
  align?: 'left' | 'right' | 'center';
  width?: number;
  format?: 'text' | 'currency' | 'date' | 'number';
  currencySource?: string;
}

interface ReportRow {
  [key: string]: any;
}

interface ReportData {
  title: string;
  subtitle: string;
  columns: ColumnDef[];
  rows: ReportRow[];
  totals?: ReportRow;
  signatures?: string[];
}

interface FilterState {
  yearId: string;
  dateFrom: string;
  dateTo: string;
  classId: string;
  cycleId: string;
  salleId: string;
  optionId: string;
  feeCategory: string;
  paymentMethod: string;
  invoiceStatus: string;
  search: string;
}

const TEMPLATE_GROUPS: {
  id: string;
  title: string;
  items: { value: FinancialReportTemplate; label: string; icon: React.ElementType }[];
}[] = [
  {
    id: 'PIECES_JUSTIFICATIVES',
    title: '1. Pièces justificatives',
    items: [
      { value: 'CARNET_RECUS', label: 'Carnet de reçus (quittances)', icon: Receipt },
      { value: 'BON_ENTREE_CAISSE', label: "Bons d'entrée en caisse", icon: ArrowDownCircle },
      { value: 'BON_SORTIE_CAISSE', label: 'Bons de sortie de caisse', icon: ArrowUpCircle },
      { value: 'FACTURES_FOURNISSEURS', label: 'Factures & reçus fournisseurs', icon: FileText },
      { value: 'BORDEREAUX_BANCAIRES', label: 'Bordereaux bancaires', icon: Landmark },
      { value: 'FACTURIER', label: 'Facturier scolaire', icon: FileText },
    ],
  },
  {
    id: 'LIVRES_REGISTRES',
    title: '2. Livres & registres comptables',
    items: [
      { value: 'LIVRE_CAISSE', label: 'Livre de caisse (journal)', icon: BookOpen },
      { value: 'LIVRE_BANQUE', label: 'Livre de banque', icon: Landmark },
      { value: 'CAHIER_PERCEPTION', label: 'Registre de perception frais', icon: FileSpreadsheet },
      { value: 'LIVRE_JOURNAL_SYSCOHADA', label: 'Livre-journal (SYSCOHADA)', icon: Building2 },
      { value: 'GRAND_LIVRE_SYSCOHADA', label: 'Grand Livre (SYSCOHADA)', icon: BookOpen },
    ],
  },
  {
    id: 'PERSONNEL_PATRIMOINE',
    title: '3. Personnel & patrimoine',
    items: [
      { value: 'REGISTRE_PAIE', label: 'Fiche & registre de paie', icon: Users },
      { value: 'REGISTRE_INVENTAIRE', label: "Registre d'inventaire / stock", icon: Package },
    ],
  },
  {
    id: 'SYNTHESE_PREVISION',
    title: '4. Synthèse & prévision',
    items: [
      { value: 'FICHE_PREVISION_BUDGETAIRE', label: 'Prévisions budgétaires', icon: Target },
      { value: 'RAPPORT_FINANCIER_PERIODIQUE', label: 'Rapport financier périodique', icon: BarChart3 },
      { value: 'BALANCE_COMPTES_SYSCOHADA', label: 'Balance des comptes', icon: Scale },
      { value: 'BILAN_COMPTABLE_SYSCOHADA', label: 'Bilan comptable (Actif/Passif)', icon: Building2 },
    ],
  },
];

const isBankMethod = (m?: string) => {
  const code = (m || '').toUpperCase().trim();
  return ['BANK', 'BANQUE', 'CHEQUE', 'VIREMENT', 'CARTE_BANCAIRE', 'FLUTTERWAVE_CARTE', 'FLEXPAY_CARTE'].includes(code);
};

const isCashMethod = (m?: string) => {
  const code = (m || '').toUpperCase().trim();
  return !code || ['CASH', 'ESPECES', 'CAISSE'].includes(code);
};

const FEE_CATEGORY_LABELS: Record<string, string> = {
  FRAIS_INSCRIPTION: 'Inscription', FRAIS_REINSCRIPTION: 'Réinscription',
  FRAIS_MINERVAL: 'Minerval', FRAIS_CONNEXES: 'Frais connexes',
  FRAIS_CARTE: 'Carte scolaire', FRAIS_EXAMEN: 'Examens',
  FRAIS_KITS_EQUIPEMENTS: 'Kits & équipements', FRAIS_UNIFORME: 'Uniforme',
  FRAIS_BUS: 'Transport', FRAIS_ACTIVITE: 'Activités', FRAIS_CANTINE: 'Cantine',
  FRAIS_INTERNAT: 'Internat', AUTRE: 'Autres',
};

const PAYMENT_METHOD_LABELS: Record<string, string> = {
  CASH: 'Espèces', ESPECES: 'Espèces', BANK: 'Virement bancaire',
  BANQUE: 'Virement bancaire', CHEQUE: 'Chèque', MOBILE_MONEY: 'Mobile Money',
  MPESA: 'M-Pesa', FLEXPAY_MPESA: 'M-Pesa', FLEXPAY_ORANGE: 'Orange Money',
  FLEXPAY_AIRTEL: 'Airtel Money', FLEXPAY_CARTE: 'Carte bancaire',
  ORANGE_MONEY: 'Orange Money', AIRTEL_MONEY: 'Airtel Money',
  CARTE_BANCAIRE: 'Carte bancaire',
};

const EXPENSE_CATEGORY_LABELS: Record<string, string> = {
  SALAIRES: 'Salaires & primes', SALAIRE: 'Salaires & primes',
  FOURNITURES: 'Fournitures', MAINTENANCE: 'Maintenance', LOYER: 'Loyer',
  TRANSPORT: 'Transport', ENERGIE: 'Eau & électricité', TAXES: 'Taxes & impôts',
  FORMATION: 'Formation', EVENEMENT: 'Événements', AUTRE: 'Autres',
};

const humanizeCode = (code: string, dictionary: Record<string, string>): string =>
  dictionary[code?.toUpperCase().trim()] || (code ? code.replace(/_/g, ' ').toLowerCase().replace(/^\w/, c => c.toUpperCase()) : '—');

const fmtDate = (d?: string | Date) => {
  if (!d) return '—';
  try {
    return new Date(d).toLocaleDateString('fr-FR');
  } catch { return '—'; }
};

export const FinancialReportsGeneratorModal: React.FC<FinancialReportsGeneratorModalProps> = ({
  onClose, activeSchoolYear, initialTemplate,
}) => {
  const { currency, exchangeRate, config } = useSchoolConfig();

  const [template, setTemplate] = useState<FinancialReportTemplate>(initialTemplate || 'CAHIER_PERCEPTION');
  const [orientation, setOrientation] = useState<'portrait' | 'landscape'>('landscape');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [zoom, setZoom] = useState(100);
  const [generating, setGenerating] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState<FilterState>({
    yearId: activeSchoolYear || '', dateFrom: '', dateTo: '', classId: '', cycleId: '',
    salleId: '', optionId: '', feeCategory: '', paymentMethod: '', invoiceStatus: '', search: '',
  });

  useEffect(() => {
    if (initialTemplate) setTemplate(initialTemplate);
  }, [initialTemplate]);

  const [invoices, setInvoices] = useState<FactureEleve[]>([]);
  const [payments, setPayments] = useState<TransactionPaiement[]>([]);
  const [cashOps, setCashOps] = useState<OperationCaisse[]>([]);
  const [students, setStudents] = useState<Eleve[]>([]);
  const [classes, setClasses] = useState<ClasseScolaire[]>([]);
  const [feeTypes, setFeeTypes] = useState<TypeFraisScolaire[]>([]);
  const [years, setYears] = useState<AnneeScolaireConfig[]>([]);
  const [budgets, setBudgets] = useState<BudgetPrevisionnel[]>([]);
  const [comptes, setComptes] = useState<CompteComptable[]>([]);
  const [journaux, setJournaux] = useState<JournalComptable[]>([]);
  const [ecritures, setEcritures] = useState<EcritureComptable[]>([]);
  const [fichesPaie, setFichesPaie] = useState<FichePaie[]>([]);
  const [staff, setStaff] = useState<MembrePersonnel[]>([]);
  const [expenseNotes, setExpenseNotes] = useState<NoteFraisProfessionnel[]>([]);
  const [inventory, setInventory] = useState<ArticleInventaireScolaire[]>([]);

  const printRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = 'auto'; };
  }, []);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      const [inv, pmt, cash, el, cl, ft, yrs, bud, cpt, jrn, ecr, paie, stf, notes, invt] = await Promise.all([
        LocalDatabaseService.getInvoices().catch(() => [] as FactureEleve[]),
        LocalDatabaseService.getPayments().catch(() => [] as TransactionPaiement[]),
        LocalDatabaseService.getCashOperations().catch(() => [] as OperationCaisse[]),
        LocalDatabaseService.getEleves().catch(() => [] as Eleve[]),
        LocalDatabaseService.getClasses().catch(() => [] as ClasseScolaire[]),
        LocalDatabaseService.getFeeTypes().catch(() => [] as TypeFraisScolaire[]),
        LocalDatabaseService.getSchoolYears().catch(() => [] as AnneeScolaireConfig[]),
        LocalDatabaseService.getBudgets().catch(() => [] as BudgetPrevisionnel[]),
        LocalDatabaseService.getComptes().catch(() => [] as CompteComptable[]),
        LocalDatabaseService.getJournaux().catch(() => [] as JournalComptable[]),
        LocalDatabaseService.getEcritures().catch(() => [] as EcritureComptable[]),
        LocalDatabaseService.getFichesPaie().catch(() => [] as FichePaie[]),
        LocalDatabaseService.getStaff().catch(() => [] as MembrePersonnel[]),
        LocalDatabaseService.getStaffExpenseNotes().catch(() => [] as NoteFraisProfessionnel[]),
        LocalDatabaseService.getSchoolInventory().catch(() => [] as ArticleInventaireScolaire[]),
      ]);
      setInvoices(Array.isArray(inv) ? inv : []);
      setPayments(Array.isArray(pmt) ? pmt : []);
      setCashOps(Array.isArray(cash) ? cash : []);
      setStudents(Array.isArray(el) ? el : []);
      setClasses(Array.isArray(cl) ? cl : []);
      setFeeTypes(Array.isArray(ft) ? ft : []);
      setYears(Array.isArray(yrs) ? yrs : []);
      setBudgets(Array.isArray(bud) ? bud : []);
      setComptes(Array.isArray(cpt) ? cpt : []);
      setJournaux(Array.isArray(jrn) ? jrn : []);
      setEcritures(Array.isArray(ecr) ? ecr : []);
      setFichesPaie(Array.isArray(paie) ? paie : []);
      setStaff(Array.isArray(stf) ? stf : []);
      setExpenseNotes(Array.isArray(notes) ? notes : []);
      setInventory(Array.isArray(invt) ? invt : []);
      if (!filters.yearId && Array.isArray(yrs) && yrs.length) {
        const active = yrs.find(y => y.statut === 'EN_COURS') || yrs[0];
        setFilters(prev => ({ ...prev, yearId: active?.id || '' }));
      }
      setLoading(false);
    };
    load();
  }, []);

  const activeYear = useMemo(() =>
    years.find(y => y.id === filters.yearId) || years.find(y => y.statut === 'EN_COURS') || years[0],
  [years, filters.yearId]);

  const inDateRange = (d?: string) => {
    if (!d) return false;
    const day = d.split('T')[0];
    if (filters.dateFrom && day < filters.dateFrom) return false;
    if (filters.dateTo && day > filters.dateTo) return false;
    return true;
  };

  const yearMatches = (item: { anneeScolaireId?: string; schoolYearId?: string }) =>
    !filters.yearId || item.anneeScolaireId === filters.yearId || item.schoolYearId === filters.yearId;

  const getClassOfStudent = (s?: Eleve) => classes.find(c => c.id === s?.classId);

  const getStudentName = (s?: Eleve) => s ? `${s.prenom || ''} ${s.nom || ''}`.trim() : '—';

  const getStudentFilterData = (studentId?: string) => {
    const stu = students.find(s => s.id === studentId || s.registrationNumber === studentId);
    const cls = stu ? getClassOfStudent(stu) : undefined;
    const cycle = normalizeAccessCycle(cls?.cycleId || cls?.cycleCode) || '';
    const option = normalizeOptionCode(stu?.optionCode || stu?.optionEPST || cls?.optionCode) || '';
    const salle = (cls?.salle || (stu as any)?.salle || stu?.salleId || '').trim();
    return { classId: stu?.classId || '', cycle, option, salle };
  };

  const getClassFilterData = (classId?: string) => {
    const cls = classes.find(c => c.id === classId);
    const cycle = normalizeAccessCycle(cls?.cycleId || cls?.cycleCode) || '';
    const option = normalizeOptionCode(cls?.optionCode) || '';
    const salle = (cls?.salle || '').trim();
    return { classId: cls?.id || '', cycle, option, salle };
  };

  const paymentMatchesFeeCategory = (p: TransactionPaiement) => {
    if (!filters.feeCategory) return true;
    if (!p.allocations?.length) return false;
    return p.allocations.some(a => {
      const ft = feeTypes.find(f => f.id === a.feeTypeId);
      return ft?.categorie === filters.feeCategory;
    });
  };

  const filteredPayments = useMemo(() => payments.filter(p => {
    if (!yearMatches(p)) return false;
    if (!inDateRange(p.dateCreation)) return false;
    if (filters.paymentMethod && p.moyenPaiement !== filters.paymentMethod) return false;
    if (filters.feeCategory && !paymentMatchesFeeCategory(p)) return false;
    const ctx = getStudentFilterData(p.eleveId || p.studentId);
    if (filters.classId && ctx.classId !== filters.classId) return false;
    if (filters.cycleId && ctx.cycle !== filters.cycleId) return false;
    if (filters.salleId && ctx.salle !== filters.salleId) return false;
    if (filters.optionId && ctx.option !== filters.optionId) return false;
    if (filters.search) {
      const q = filters.search.toLowerCase();
      const hay = [
        p.nomEleve, p.studentId, p.registrationNumber, p.numeroRecu,
        p.invoiceId, p.reference,
      ].filter(Boolean).join(' ').toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  }), [payments, filters, feeTypes, students, classes]);

  const invoiceMatchesFeeCategory = (i: FactureEleve) => {
    if (!filters.feeCategory) return true;
    if (i.lignes?.length) return i.lignes.some(l => l.categorie === filters.feeCategory);
    return false;
  };

  const filteredInvoices = useMemo(() => invoices.filter(i => {
    if (!yearMatches(i)) return false;
    if (!inDateRange(i.dateEcheance)) return false;
    if (filters.invoiceStatus) {
      const status = getInvoiceStatus(i, payments, currency);
      if (status !== filters.invoiceStatus) return false;
    }
    if (filters.feeCategory && !invoiceMatchesFeeCategory(i)) return false;
    const ctx = i.classeId ? getClassFilterData(i.classeId) : getStudentFilterData(i.eleveId || i.studentId);
    if (filters.classId && ctx.classId !== filters.classId) return false;
    if (filters.cycleId && ctx.cycle !== filters.cycleId) return false;
    if (filters.salleId && ctx.salle !== filters.salleId) return false;
    if (filters.optionId && ctx.option !== filters.optionId) return false;
    if (filters.search) {
      const q = filters.search.toLowerCase();
      const hay = [
        i.nomEleve, i.numeroFacture, i.studentId, i.nomClasse,
      ].filter(Boolean).join(' ').toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  }), [invoices, filters, students, classes, payments, currency, feeTypes]);

  const filteredCash = useMemo(() => cashOps.filter(o => {
    if (!yearMatches(o)) return false;
    if (!inDateRange(o.date)) return false;
    if (filters.paymentMethod && o.modePaiement !== filters.paymentMethod) return false;
    if (filters.classId && o.classId !== filters.classId) return false;
    if (filters.cycleId) {
      const opCycle = normalizeAccessCycle(o.cycleId) || '';
      if (opCycle !== filters.cycleId) return false;
    }
    if (filters.salleId) {
      const cls = o.classId ? classes.find(c => c.id === o.classId) : undefined;
      const opSalle = (cls?.salle || o.salleId || '').trim();
      if (opSalle !== filters.salleId) return false;
    }
    if (filters.optionId) {
      const opOpt = normalizeOptionCode(o.optionCode) || '';
      if (opOpt !== filters.optionId) return false;
    }
    if (filters.search) {
      const q = filters.search.toLowerCase();
      const hay = [
        o.libelle, o.reference, o.beneficiaire, o.caissier, o.motif,
      ].filter(Boolean).join(' ').toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  }), [cashOps, filters, classes]);

  const filteredBudgets = useMemo(() => budgets.filter(b => {
    if (filters.yearId && b.schoolYearId !== filters.yearId) return false;
    if (filters.feeCategory && b.categorie !== filters.feeCategory) return false;
    return true;
  }), [budgets, filters]);

  const cahierPerception = useMemo((): ReportData => {
    const rows: ReportRow[] = [];
    for (const p of filteredPayments) {
      const stu = students.find(s => s.id === p.eleveId || s.id === p.studentId);
      const cls = getClassOfStudent(stu);
      if (p.allocations?.length) {
        p.allocations.forEach(a => {
          const ft = feeTypes.find(f => f.id === a.feeTypeId);
          rows.push({
            date: fmtDate(p.dateCreation),
            recu: p.numeroRecu,
            matricule: p.studentId || p.registrationNumber || '—',
            eleve: p.nomEleve || getStudentName(stu),
            classe: cls?.nom || stu?.nomClasse || '—',
            frais: ft?.nom || 'Frais scolaires',
            montant: a.montant,
            devise: p.devise,
            mode: humanizeCode(p.moyenPaiement, PAYMENT_METHOD_LABELS),
            caissier: p.nomCaissier || '—',
          });
        });
      } else {
        rows.push({
          date: fmtDate(p.dateCreation),
          recu: p.numeroRecu,
          matricule: p.studentId || p.registrationNumber || '—',
          eleve: p.nomEleve || getStudentName(stu),
          classe: cls?.nom || stu?.nomClasse || '—',
          frais: 'Règlement global',
          montant: p.montantPaye,
          devise: p.devise,
          mode: humanizeCode(p.moyenPaiement, PAYMENT_METHOD_LABELS),
          caissier: p.nomCaissier || '—',
        });
      }
    }
    const total = round2(rows.reduce((s, r) => s + convertCurrency(r.montant, r.devise, currency, exchangeRate), 0));
    return {
      title: 'CAHIER DE PERCEPTION',
      subtitle: `Du ${filters.dateFrom || '—'} au ${filters.dateTo || '—'} — Année ${activeYear?.nom || '—'}`,
      columns: [
        { key: 'date', label: 'Date', width: 22 },
        { key: 'recu', label: 'N° Reçu', width: 30 },
        { key: 'matricule', label: 'Matricule', width: 30 },
        { key: 'eleve', label: 'Élève', width: 45 },
        { key: 'classe', label: 'Classe', width: 35 },
        { key: 'frais', label: 'Frais', width: 50 },
        { key: 'montant', label: 'Montant', align: 'right', format: 'currency', currencySource: 'devise', width: 28 },
        { key: 'devise', label: 'Dev.', align: 'center', width: 15 },
        { key: 'mode', label: 'Mode', width: 35 },
        { key: 'caissier', label: 'Percepteur', width: 35 },
      ],
      rows,
      totals: { date: 'TOTAL', montant: total, devise: currency, mode: '', caissier: '' },
    };
  }, [filteredPayments, feeTypes, students, classes, currency, exchangeRate, filters, activeYear]);

  const livreCaisse = useMemo((): ReportData => {
    const sorted = [...filteredCash].sort((a, b) => new Date(a.date || '').getTime() - new Date(b.date || '').getTime());
    let balance = 0;
    const rows = sorted.map(o => {
      const val = convertCurrency(o.montant || 0, o.devise, currency, exchangeRate);
      if (o.type === 'ENTREE') balance += val;
      else if (o.type === 'SORTIE') balance -= val;
      return {
        date: fmtDate(o.date),
        reference: o.reference || o.id,
        type: o.type === 'ENTREE' ? 'Entrée' : o.type === 'SORTIE' ? 'Sortie' : 'Transfert',
        categorie: humanizeCode(o.categorie, EXPENSE_CATEGORY_LABELS),
        libelle: o.libelle,
        entrees: o.type === 'ENTREE' ? o.montant : 0,
        sorties: o.type === 'SORTIE' ? o.montant : 0,
        devise: o.devise,
        solde: balance,
      };
    });
    const totalEntrees = round2(sorted.filter(o => o.type === 'ENTREE').reduce((s, o) => s + convertCurrency(o.montant, o.devise, currency, exchangeRate), 0));
    const totalSorties = round2(sorted.filter(o => o.type === 'SORTIE').reduce((s, o) => s + convertCurrency(o.montant, o.devise, currency, exchangeRate), 0));
    return {
      title: 'LIVRE DE CAISSE',
      subtitle: `Registre chronologique des entrées et sorties — ${activeYear?.nom || ''}`,
      columns: [
        { key: 'date', label: 'Date', width: 22 },
        { key: 'reference', label: 'Référence', width: 30 },
        { key: 'type', label: 'Type', width: 25 },
        { key: 'categorie', label: 'Catégorie', width: 45 },
        { key: 'libelle', label: 'Libellé', width: 60 },
        { key: 'entrees', label: 'Entrées', align: 'right', format: 'currency', currencySource: 'devise', width: 28 },
        { key: 'sorties', label: 'Sorties', align: 'right', format: 'currency', currencySource: 'devise', width: 28 },
        { key: 'solde', label: `Solde (${currency})`, align: 'right', format: 'currency', width: 30 },
      ],
      rows,
      totals: { date: 'TOTAL', entrees: totalEntrees, sorties: totalSorties, solde: round2(totalEntrees - totalSorties), devise: currency, reference: '', type: '', categorie: '', libelle: '' },
    };
  }, [filteredCash, currency, exchangeRate, activeYear]);

  const carnetRecus = useMemo((): ReportData => {
    const rows = filteredPayments.map(p => {
      const stu = students.find(s => s.id === p.eleveId || s.id === p.studentId);
      const cls = getClassOfStudent(stu);
      return {
        recu: p.numeroRecu,
        date: fmtDate(p.dateCreation),
        matricule: p.studentId || p.registrationNumber || '—',
        eleve: p.nomEleve || getStudentName(stu),
        classe: cls?.nom || stu?.nomClasse || '—',
        montant: p.montantPaye,
        devise: p.devise,
        mode: humanizeCode(p.moyenPaiement, PAYMENT_METHOD_LABELS),
        reference: p.reference || '—',
        caissier: p.nomCaissier || '—',
        facture: p.invoiceId || '—',
      };
    });
    const total = round2(rows.reduce((s, r) => s + convertCurrency(r.montant, r.devise, currency, exchangeRate), 0));
    return {
      title: 'CARNET DE REÇUS',
      subtitle: `Souche des reçus émis — ${activeYear?.nom || ''}`,
      columns: [
        { key: 'recu', label: 'N° Reçu', width: 30 },
        { key: 'date', label: 'Date', width: 22 },
        { key: 'matricule', label: 'Matricule', width: 30 },
        { key: 'eleve', label: 'Élève', width: 50 },
        { key: 'classe', label: 'Classe', width: 35 },
        { key: 'montant', label: 'Montant', align: 'right', format: 'currency', currencySource: 'devise', width: 28 },
        { key: 'devise', label: 'Dev.', align: 'center', width: 15 },
        { key: 'mode', label: 'Mode', width: 35 },
        { key: 'reference', label: 'Référence', width: 35 },
        { key: 'caissier', label: 'Caissier', width: 35 },
      ],
      rows,
      totals: { recu: 'TOTAL', montant: total, devise: currency, date: '', mode: '', reference: '', caissier: '', matricule: '', classe: '', facture: '' },
    };
  }, [filteredPayments, students, classes, currency, exchangeRate, activeYear]);

  const facturier = useMemo((): ReportData => {
    const rows = filteredInvoices.map(i => {
      const total = getInvoiceTotal(i, currency);
      const paye = getInvoicePaid(i, payments, currency);
      const solde = Math.max(0, total - paye);
      const stu = students.find(s => s.id === i.eleveId || s.id === i.studentId);
      const rawStatus = getInvoiceStatus(i, payments, currency);
      const statutLabel = rawStatus === 'PAYE' ? 'Soldé' : rawStatus === 'PARTIEL' ? 'Partiel' : 'Impayé';
      return {
        facture: i.numeroFacture,
        date: fmtDate(i.dateEcheance),
        matricule: i.studentId || '—',
        eleve: i.nomEleve || getStudentName(stu),
        classe: i.nomClasse || stu?.nomClasse || '—',
        total,
        paye,
        solde,
        statut: statutLabel,
      };
    });
    const total = round2(rows.reduce((s, r) => s + r.total, 0));
    const paye = round2(rows.reduce((s, r) => s + r.paye, 0));
    const solde = round2(total - paye);
    return {
      title: 'FACTURIER',
      subtitle: `Classement des factures émises — ${activeYear?.nom || ''}`,
      columns: [
        { key: 'facture', label: 'N° Facture', width: 35 },
        { key: 'date', label: 'Date', width: 22 },
        { key: 'matricule', label: 'Matricule', width: 30 },
        { key: 'eleve', label: 'Élève', width: 50 },
        { key: 'classe', label: 'Classe', width: 40 },
        { key: 'total', label: 'Total', align: 'right', format: 'currency', width: 30 },
        { key: 'paye', label: 'Payé', align: 'right', format: 'currency', width: 30 },
        { key: 'solde', label: 'Solde', align: 'right', format: 'currency', width: 30 },
        { key: 'statut', label: 'Statut', width: 25 },
      ],
      rows,
      totals: { facture: 'TOTAL', total, paye, solde, statut: '', date: '', matricule: '', eleve: '', classe: '' },
    };
  }, [filteredInvoices, payments, students, currency, activeYear]);

  const bonDecaissement = useMemo((): ReportData => {
    const rows = filteredCash
      .filter(o => o.type === 'SORTIE')
      .map(o => ({
        date: fmtDate(o.date),
        reference: o.reference || o.id,
        beneficiaire: o.beneficiaire || '—',
        libelle: o.libelle,
        categorie: humanizeCode(o.categorie, EXPENSE_CATEGORY_LABELS),
        montant: o.montant,
        devise: o.devise,
        mode: humanizeCode(o.modePaiement, PAYMENT_METHOD_LABELS),
        caissier: o.caissier || '—',
      }));
    const total = round2(rows.reduce((s, r) => s + convertCurrency(r.montant, r.devise, currency, exchangeRate), 0));
    return {
      title: 'BON DE DÉCAISSEMENT',
      subtitle: `Sorties de caisse autorisées — ${activeYear?.nom || ''}`,
      columns: [
        { key: 'date', label: 'Date', width: 22 },
        { key: 'reference', label: 'Référence', width: 30 },
        { key: 'beneficiaire', label: 'Bénéficiaire', width: 50 },
        { key: 'libelle', label: 'Motif / Libellé', width: 60 },
        { key: 'categorie', label: 'Catégorie', width: 45 },
        { key: 'montant', label: 'Montant', align: 'right', format: 'currency', currencySource: 'devise', width: 28 },
        { key: 'devise', label: 'Dev.', align: 'center', width: 15 },
        { key: 'mode', label: 'Mode', width: 35 },
        { key: 'caissier', label: 'Caissier', width: 35 },
      ],
      rows,
      totals: { date: 'TOTAL', montant: total, devise: currency, reference: '', beneficiaire: '', libelle: '', categorie: '', mode: '', caissier: '' },
    };
  }, [filteredCash, currency, exchangeRate, activeYear]);

  const cahierRecettesAutofinancement = useMemo((): ReportData => {
    const rows = filteredCash
      .filter(o => o.type === 'ENTREE' && o.origine !== 'PAYMENT')
      .map(o => ({
        date: fmtDate(o.date),
        reference: o.reference || o.id,
        source: o.origine || 'Interne',
        categorie: humanizeCode(o.categorie, EXPENSE_CATEGORY_LABELS),
        libelle: o.libelle,
        montant: o.montant,
        devise: o.devise,
        caissier: o.caissier || '—',
      }));
    const total = round2(rows.reduce((s, r) => s + convertCurrency(r.montant, r.devise, currency, exchangeRate), 0));
    return {
      title: "CAHIER DES RECETTES D'AUTOFINANCEMENT",
      subtitle: `Recettes hors frais scolaires (dons, activités, contributions) — ${activeYear?.nom || ''}`,
      columns: [
        { key: 'date', label: 'Date', width: 22 },
        { key: 'reference', label: 'Référence', width: 30 },
        { key: 'source', label: 'Source', width: 35 },
        { key: 'categorie', label: 'Catégorie', width: 45 },
        { key: 'libelle', label: 'Libellé', width: 60 },
        { key: 'montant', label: 'Montant', align: 'right', format: 'currency', currencySource: 'devise', width: 28 },
        { key: 'devise', label: 'Dev.', align: 'center', width: 15 },
        { key: 'caissier', label: 'Caissier', width: 35 },
      ],
      rows,
      totals: { date: 'TOTAL', montant: total, devise: currency, reference: '', source: '', categorie: '', libelle: '', caissier: '' },
    };
  }, [filteredCash, currency, exchangeRate, activeYear]);

  const fichePrevisionBudgetaire = useMemo((): ReportData => {
    const actuals = new Map<string, { prevu: number; realise: number; type: 'REVENU' | 'DEPENSE' }>();
    for (const b of filteredBudgets) {
      const key = `${b.type}||${b.categorie}`;
      const cur = actuals.get(key) || { prevu: 0, realise: 0, type: b.type };
      cur.prevu += convertCurrency(b.montant, b.devise, currency, exchangeRate);
      actuals.set(key, cur);
    }
    // Réalisé : revenus = paiements par catégorie de frais, dépenses = sorties de caisse
    for (const p of filteredPayments) {
      const cats = p.allocations?.length
        ? p.allocations.map(a => feeTypes.find(f => f.id === a.feeTypeId)?.categorie).filter(Boolean) as string[]
        : ['PAIEMENT'];
      const amount = convertCurrency(p.montantPaye, p.devise, currency, exchangeRate);
      for (const c of [...new Set(cats)]) {
        const key = `REVENU||${c}`;
        const cur = actuals.get(key) || { prevu: 0, realise: 0, type: 'REVENU' as const };
        cur.realise += amount / cats.length;
        actuals.set(key, cur);
      }
    }
    for (const o of filteredCash.filter(x => x.type === 'SORTIE')) {
      const key = `DEPENSE||${o.categorie}`;
      const cur = actuals.get(key) || { prevu: 0, realise: 0, type: 'DEPENSE' as const };
      cur.realise += convertCurrency(o.montant, o.devise, currency, exchangeRate);
      actuals.set(key, cur);
    }
    const rows = Array.from(actuals.entries()).map(([key, v]) => {
      const [, categorie] = key.split('||');
      const ecart = round2(v.realise - v.prevu);
      return {
        type: v.type,
        categorie: humanizeCode(categorie, { ...FEE_CATEGORY_LABELS, ...EXPENSE_CATEGORY_LABELS }),
        prevu: v.prevu,
        realise: v.realise,
        ecart,
        taux: v.prevu > 0 ? `${round2((v.realise / v.prevu) * 100)}%` : '—',
      };
    }).filter(r => r.prevu > 0.001 || r.realise > 0.001)
      .sort((a, b) => b.realise - a.realise);
    const prevuTotal = round2(rows.filter(r => r.type === 'REVENU').reduce((s, r) => s + r.prevu, 0) - rows.filter(r => r.type === 'DEPENSE').reduce((s, r) => s + r.prevu, 0));
    const realiseTotal = round2(rows.filter(r => r.type === 'REVENU').reduce((s, r) => s + r.realise, 0) - rows.filter(r => r.type === 'DEPENSE').reduce((s, r) => s + r.realise, 0));
    return {
      title: 'FICHE DE PRÉVISION BUDGÉTAIRE',
      subtitle: `Prévisions vs réalisations — ${activeYear?.nom || ''} — du ${filters.dateFrom || '—'} au ${filters.dateTo || '—'}`,
      columns: [
        { key: 'type', label: 'Type', width: 20 },
        { key: 'categorie', label: 'Catégorie', width: 50 },
        { key: 'prevu', label: 'Prévu', align: 'right', format: 'currency', width: 30 },
        { key: 'realise', label: 'Réalisé', align: 'right', format: 'currency', width: 30 },
        { key: 'ecart', label: 'Écart', align: 'right', format: 'currency', width: 30 },
        { key: 'taux', label: '% Réal.', align: 'center', width: 22 },
      ],
      rows,
      totals: { type: 'SOLDE', categorie: 'Résultat prévisionnel', prevu: prevuTotal, realise: realiseTotal, ecart: round2(realiseTotal - prevuTotal), taux: '' },
    };
  }, [filteredBudgets, filteredPayments, filteredCash, feeTypes, currency, exchangeRate, activeYear, filters]);

  const rapportFinancierPeriodique = useMemo((): ReportData => {
    const totalBilled = filteredInvoices.reduce((s, i) => s + getInvoiceTotal(i, currency), 0);
    const totalPaid = filteredInvoices.reduce((s, i) => s + getInvoicePaid(i, payments, currency), 0);
    const totalUnpaid = Math.max(0, totalBilled - totalPaid);
    const totalEntrees = filteredCash.filter(o => o.type === 'ENTREE').reduce((s, o) => s + convertCurrency(o.montant, o.devise, currency, exchangeRate), 0);
    const totalSorties = filteredCash.filter(o => o.type === 'SORTIE').reduce((s, o) => s + convertCurrency(o.montant, o.devise, currency, exchangeRate), 0);
    const netCash = totalEntrees - totalSorties;
    const recoveryRate = totalBilled > 0 ? round2((totalPaid / totalBilled) * 100) : 0;
    const rows: ReportRow[] = [
      { rubrique: 'Total facturé', montant: totalBilled, commentaire: 'Montants facturés sur la période' },
      { rubrique: 'Total encaissé', montant: totalPaid, commentaire: 'Paiements reçus et validés' },
      { rubrique: 'Reste à payer', montant: totalUnpaid, commentaire: `Taux de recouvrement : ${recoveryRate}%` },
      { rubrique: 'Total entrées caisse', montant: totalEntrees, commentaire: 'Recettes de trésorerie' },
      { rubrique: 'Total sorties caisse', montant: totalSorties, commentaire: 'Dépenses de trésorerie' },
      { rubrique: 'Solde caisse', montant: netCash, commentaire: netCash >= 0 ? 'Excédent de trésorerie' : 'Déficit de trésorerie' },
    ];
    return {
      title: 'RAPPORT FINANCIER PÉRIODIQUE',
      subtitle: `Synthèse de trésorerie et recouvrement — ${activeYear?.nom || ''} — du ${filters.dateFrom || '—'} au ${filters.dateTo || '—'}`,
      columns: [
        { key: 'rubrique', label: 'Rubrique', width: 70 },
        { key: 'montant', label: 'Montant', align: 'right', format: 'currency', width: 40 },
        { key: 'commentaire', label: 'Commentaire', width: 90 },
      ],
      rows,
    };
  }, [filteredInvoices, filteredCash, payments, currency, exchangeRate, activeYear, filters]);

  // ── 1. BONS D'ENTRÉE EN CAISSE ──────────────────────────────────────────────
  const bonEntreeCaisse = useMemo((): ReportData => {
    const rows: ReportRow[] = [];
    const cashEntries = filteredCash.filter(o => o.type === 'ENTREE');
    cashEntries.forEach((o, idx) => {
      rows.push({
        numero: o.reference || `BEC-${String(idx + 1).padStart(4, '0')}`,
        date: fmtDate(o.date),
        origine: o.origine === 'PAYMENT' ? 'Frais scolaires' : o.origine === 'MANUAL' ? 'Subvention / Don / Autre' : (o.origine || 'Recette caisse'),
        partie: o.beneficiaire || o.caissier || '—',
        libelle: o.libelle || o.motif || 'Entrée en caisse',
        categorie: humanizeCode(o.categorie, { ...FEE_CATEGORY_LABELS, ...EXPENSE_CATEGORY_LABELS }),
        mode: humanizeCode(o.modePaiement, PAYMENT_METHOD_LABELS),
        montant: o.montant,
        devise: o.devise,
        caissier: o.caissier || '—',
      });
    });
    // Compléter avec les paiements non déjà enregistrés dans cashOps
    const linkedIds = new Set(cashEntries.map(o => o.origineId).filter(Boolean));
    filteredPayments.forEach(p => {
      if (linkedIds.has(p.id)) return;
      rows.push({
        numero: p.numeroRecu || `BEC-${p.id.slice(-5).toUpperCase()}`,
        date: fmtDate(p.dateCreation),
        origine: 'Paiement frais scolaires',
        partie: p.nomEleve || p.studentId || '—',
        libelle: `Encaissement frais (${p.numeroRecu || 'Reçu'})`,
        categorie: 'Frais scolaires',
        mode: humanizeCode(p.moyenPaiement, PAYMENT_METHOD_LABELS),
        montant: p.montantPaye,
        devise: p.devise,
        caissier: p.nomCaissier || '—',
      });
    });
    const total = round2(rows.reduce((s, r) => s + convertCurrency(r.montant, r.devise, currency, exchangeRate), 0));
    return {
      title: "BONS D'ENTRÉE EN CAISSE",
      subtitle: `Pièces justificatives des recettes encaissées (frais, subventions, dons) — ${activeYear?.nom || ''}`,
      columns: [
        { key: 'numero', label: 'N° Bon', width: 28 },
        { key: 'date', label: 'Date', width: 22 },
        { key: 'origine', label: 'Origine', width: 38 },
        { key: 'partie', label: 'Versant / Source', width: 42 },
        { key: 'libelle', label: 'Libellé', width: 55 },
        { key: 'mode', label: 'Mode', width: 28 },
        { key: 'montant', label: 'Montant', align: 'right', format: 'currency', currencySource: 'devise', width: 28 },
        { key: 'devise', label: 'Dev.', align: 'center', width: 14 },
        { key: 'caissier', label: 'Caissier', width: 32 },
      ],
      rows,
      totals: { numero: 'TOTAL', date: '', origine: `${rows.length} bon(s)`, partie: '', libelle: '', mode: '', montant: total, devise: currency, caissier: '' },
      signatures: ['Le Caissier / Intendant', "Le Chef d'Établissement (Préfet / Directeur)"],
    };
  }, [filteredCash, filteredPayments, currency, exchangeRate, activeYear]);

  // ── 2. BONS DE SORTIE DE CAISSE ─────────────────────────────────────────────
  const bonSortieCaisse = useMemo((): ReportData => {
    const rows: ReportRow[] = filteredCash
      .filter(o => o.type === 'SORTIE')
      .map((o, idx) => ({
        numero: o.reference || `BSC-${String(idx + 1).padStart(4, '0')}`,
        date: fmtDate(o.date),
        beneficiaire: o.beneficiaire || '—',
        libelle: o.libelle || o.motif || 'Sortie de caisse',
        categorie: humanizeCode(o.categorie, EXPENSE_CATEGORY_LABELS),
        mode: humanizeCode(o.modePaiement, PAYMENT_METHOD_LABELS),
        montant: o.montant,
        devise: o.devise,
        visa: o.validePar || 'Chef Étab.',
        signature: '................',
      }));
    const total = round2(rows.reduce((s, r) => s + convertCurrency(r.montant, r.devise, currency, exchangeRate), 0));
    return {
      title: 'BONS DE SORTIE DE CAISSE',
      subtitle: `Justificatifs des dépenses autorisées (fournitures, entretien, primes) — ${activeYear?.nom || ''}`,
      columns: [
        { key: 'numero', label: 'N° Bon', width: 26 },
        { key: 'date', label: 'Date', width: 22 },
        { key: 'beneficiaire', label: 'Bénéficiaire', width: 42 },
        { key: 'libelle', label: 'Motif / Dépense', width: 55 },
        { key: 'categorie', label: 'Catégorie', width: 34 },
        { key: 'mode', label: 'Mode', width: 26 },
        { key: 'montant', label: 'Montant', align: 'right', format: 'currency', currencySource: 'devise', width: 28 },
        { key: 'devise', label: 'Dev.', align: 'center', width: 14 },
        { key: 'visa', label: 'Visa Direction', width: 28 },
        { key: 'signature', label: 'Signature Bénéf.', align: 'center', width: 30 },
      ],
      rows,
      totals: { numero: 'TOTAL', date: '', beneficiaire: `${rows.length} bon(s)`, libelle: '', categorie: '', mode: '', montant: total, devise: currency, visa: '', signature: '' },
      signatures: ['Le Bénéficiaire', 'Le Caissier / Intendant', "Le Chef d'Établissement (Préfet / Directeur)"],
    };
  }, [filteredCash, currency, exchangeRate, activeYear]);

  // ── 3. FACTURES ET REÇUS DES FOURNISSEURS ───────────────────────────────────
  const facturesFournisseurs = useMemo((): ReportData => {
    const rows: ReportRow[] = [];
    filteredCash
      .filter(o => o.type === 'SORTIE' && o.origine !== 'PAYROLL')
      .forEach((o, idx) => {
        rows.push({
          date: fmtDate(o.date),
          piece: o.pieceJustificative || o.reference || `FF-${String(idx + 1).padStart(4, '0')}`,
          fournisseur: o.beneficiaire || 'Fournisseur divers',
          designation: o.libelle || o.motif || 'Achat de biens / services',
          categorie: humanizeCode(o.categorie, EXPENSE_CATEGORY_LABELS),
          mode: humanizeCode(o.modePaiement, PAYMENT_METHOD_LABELS),
          montant: o.montant,
          devise: o.devise,
          statut: 'Payée',
        });
      });
    expenseNotes
      .filter(n => (!filters.yearId || !n.schoolYearId || n.schoolYearId === filters.yearId) && (!filters.dateFrom || !n.dateNote || n.dateNote.split('T')[0] >= filters.dateFrom) && (!filters.dateTo || !n.dateNote || n.dateNote.split('T')[0] <= filters.dateTo))
      .forEach(n => {
        if (filters.search) {
          const hay = `${n.staffName || ''} ${n.description || ''} ${n.justificatif || ''} ${n.categorie || ''}`.toLowerCase();
          if (!hay.includes(filters.search.toLowerCase())) return;
        }
        rows.push({
          date: fmtDate(n.dateNote),
          piece: n.justificatif || n.referenceRemboursement || `NF-${n.id.slice(-5).toUpperCase()}`,
          fournisseur: n.staffName || 'Note de frais',
          designation: n.description || humanizeCode(n.categorie, EXPENSE_CATEGORY_LABELS),
          categorie: humanizeCode(n.categorie, EXPENSE_CATEGORY_LABELS),
          mode: humanizeCode(n.modeRemboursement || 'CASH', PAYMENT_METHOD_LABELS),
          montant: n.montant,
          devise: n.devise,
          statut: n.statut === 'REMBOURSE' ? 'Remboursée' : n.statut === 'VALIDE' ? 'Validée' : n.statut,
        });
      });
    const total = round2(rows.reduce((s, r) => s + convertCurrency(r.montant, r.devise, currency, exchangeRate), 0));
    return {
      title: 'REGISTRE DES FACTURES & REÇUS FOURNISSEURS',
      subtitle: `Preuves d'achats de biens, fournitures et services — ${activeYear?.nom || ''}`,
      columns: [
        { key: 'date', label: 'Date', width: 22 },
        { key: 'piece', label: 'N° Facture / Pièce', width: 32 },
        { key: 'fournisseur', label: 'Fournisseur / Tiers', width: 45 },
        { key: 'designation', label: 'Désignation biens / services', width: 60 },
        { key: 'categorie', label: 'Catégorie', width: 34 },
        { key: 'mode', label: 'Règlement', width: 28 },
        { key: 'montant', label: 'Montant', align: 'right', format: 'currency', currencySource: 'devise', width: 28 },
        { key: 'devise', label: 'Dev.', align: 'center', width: 14 },
        { key: 'statut', label: 'Statut', align: 'center', width: 24 },
      ],
      rows,
      totals: { date: 'TOTAL', piece: `${rows.length} pièce(s)`, fournisseur: '', designation: '', categorie: '', mode: '', montant: total, devise: currency, statut: '' },
      signatures: ['Le Comptable / Intendant', "Le Chef d'Établissement"],
    };
  }, [filteredCash, expenseNotes, filters, currency, exchangeRate, activeYear]);

  // ── 4. BORDEREAUX BANCAIRES ─────────────────────────────────────────────────
  const bordereauxBancaires = useMemo((): ReportData => {
    const rows: ReportRow[] = [];
    const bankCash = filteredCash.filter(o => isBankMethod(o.modePaiement));
    const linkedIds = new Set(bankCash.map(o => o.origineId).filter(Boolean));
    bankCash.forEach((o, idx) => {
      rows.push({
        date: fmtDate(o.date),
        bordereau: o.reference || `BDR-${String(idx + 1).padStart(4, '0')}`,
        nature: o.type === 'ENTREE' ? 'Avis de Crédit / Versement' : o.type === 'SORTIE' ? 'Avis de Débit / Virement' : 'Transfert Bancaire',
        tiers: o.beneficiaire || o.libelle || '—',
        motif: o.libelle || o.motif || '—',
        credit: o.type === 'ENTREE' ? o.montant : 0,
        debit: o.type === 'SORTIE' ? o.montant : 0,
        devise: o.devise,
        operateur: o.caissier || '—',
      });
    });
    filteredPayments
      .filter(p => isBankMethod(p.moyenPaiement) && !linkedIds.has(p.id))
      .forEach(p => {
        rows.push({
          date: fmtDate(p.dateCreation),
          bordereau: p.reference || p.numeroRecu || '—',
          nature: 'Bordereau de Versement',
          tiers: p.nomEleve || p.studentId || '—',
          motif: `Versement frais scolaires (${p.numeroRecu || ''})`,
          credit: p.montantPaye,
          debit: 0,
          devise: p.devise,
          operateur: p.nomCaissier || '—',
        });
      });
    const totalCredit = round2(rows.reduce((s, r) => s + convertCurrency(r.credit || 0, r.devise, currency, exchangeRate), 0));
    const totalDebit = round2(rows.reduce((s, r) => s + convertCurrency(r.debit || 0, r.devise, currency, exchangeRate), 0));
    return {
      title: 'RELEVÉ DES BORDEREAUX BANCAIRES',
      subtitle: `Bordereaux de versement, avis de crédit et avis de débit — ${activeYear?.nom || ''}`,
      columns: [
        { key: 'date', label: 'Date', width: 22 },
        { key: 'bordereau', label: 'N° Bordereau / Réf.', width: 34 },
        { key: 'nature', label: 'Nature', width: 42 },
        { key: 'tiers', label: 'Tiers / Élève', width: 42 },
        { key: 'motif', label: 'Libellé', width: 52 },
        { key: 'credit', label: 'Crédit (Entrée)', align: 'right', format: 'currency', currencySource: 'devise', width: 28 },
        { key: 'debit', label: 'Débit (Sortie)', align: 'right', format: 'currency', currencySource: 'devise', width: 28 },
        { key: 'devise', label: 'Dev.', align: 'center', width: 14 },
        { key: 'operateur', label: 'Opérateur', width: 28 },
      ],
      rows,
      totals: { date: 'TOTAL', bordereau: `${rows.length} pièce(s)`, nature: '', tiers: '', motif: '', credit: totalCredit, debit: totalDebit, devise: currency, operateur: '' },
      signatures: ['Le Trésorier / Comptable', "Le Chef d'Établissement"],
    };
  }, [filteredCash, filteredPayments, currency, exchangeRate, activeYear]);

  // ── 5. LIVRE DE BANQUE ──────────────────────────────────────────────────────
  const livreBanque = useMemo((): ReportData => {
    const combined: { date: string; reference: string; mode: string; libelle: string; entree: number; sortie: number; devise: string }[] = [];
    const bankCash = filteredCash.filter(o => !isCashMethod(o.modePaiement));
    const linkedIds = new Set(bankCash.map(o => o.origineId).filter(Boolean));
    bankCash.forEach(o => {
      combined.push({
        date: o.date,
        reference: o.reference || o.id.slice(-6).toUpperCase(),
        mode: humanizeCode(o.modePaiement, PAYMENT_METHOD_LABELS),
        libelle: o.libelle || o.motif || 'Opération bancaire',
        entree: o.type === 'ENTREE' ? o.montant : 0,
        sortie: o.type === 'SORTIE' ? o.montant : 0,
        devise: o.devise,
      });
    });
    filteredPayments
      .filter(p => !isCashMethod(p.moyenPaiement) && !linkedIds.has(p.id))
      .forEach(p => {
        combined.push({
          date: p.dateCreation,
          reference: p.reference || p.numeroRecu || '—',
          mode: humanizeCode(p.moyenPaiement, PAYMENT_METHOD_LABELS),
          libelle: `Paiement ${p.nomEleve || ''} (${p.numeroRecu || ''})`,
          entree: p.montantPaye,
          sortie: 0,
          devise: p.devise,
        });
      });
    combined.sort((a, b) => new Date(a.date || '').getTime() - new Date(b.date || '').getTime());
    let solde = 0;
    const rows = combined.map(item => {
      solde += convertCurrency(item.entree, item.devise, currency, exchangeRate) - convertCurrency(item.sortie, item.devise, currency, exchangeRate);
      return {
        date: fmtDate(item.date),
        reference: item.reference,
        mode: item.mode,
        libelle: item.libelle,
        entree: item.entree,
        sortie: item.sortie,
        devise: item.devise,
        solde: round2(solde),
      };
    });
    const totalEntrees = round2(combined.reduce((s, r) => s + convertCurrency(r.entree, r.devise, currency, exchangeRate), 0));
    const totalSorties = round2(combined.reduce((s, r) => s + convertCurrency(r.sortie, r.devise, currency, exchangeRate), 0));
    return {
      title: 'LIVRE DE BANQUE',
      subtitle: `Suivi chronologique des virements, chèques et paiements électroniques — ${activeYear?.nom || ''}`,
      columns: [
        { key: 'date', label: 'Date', width: 22 },
        { key: 'reference', label: 'Référence / Chèque', width: 32 },
        { key: 'mode', label: 'Canal', width: 30 },
        { key: 'libelle', label: 'Libellé de l\'opération', width: 65 },
        { key: 'entree', label: 'Crédit (Entrée)', align: 'right', format: 'currency', currencySource: 'devise', width: 28 },
        { key: 'sortie', label: 'Débit (Sortie)', align: 'right', format: 'currency', currencySource: 'devise', width: 28 },
        { key: 'solde', label: `Solde (${currency})`, align: 'right', format: 'currency', width: 32 },
      ],
      rows,
      totals: { date: 'TOTAL', reference: '', mode: '', libelle: `${rows.length} mouvement(s)`, entree: totalEntrees, sortie: totalSorties, devise: currency, solde: round2(totalEntrees - totalSorties) },
      signatures: ['Le Comptable', "Le Chef d'Établissement"],
    };
  }, [filteredCash, filteredPayments, currency, exchangeRate, activeYear]);

  // ── HELPER SYSCOHADA : LIGNES COMPTABLES (RÉELLES OU SYNTHÉTISÉES) ──────────
  const syscohadaEntries = useMemo(() => {
    const compteMap = new Map(comptes.map(c => [c.id, c]));
    const journalMap = new Map(journaux.map(j => [j.id, j]));
    const flat: {
      date: string; journal: string; piece: string; compteCode: string; compteNom: string;
      libelle: string; debit: number; credit: number; devise: string;
    }[] = [];

    const filteredEcr = ecritures.filter(e => {
      if (filters.dateFrom && e.date && e.date.split('T')[0] < filters.dateFrom) return false;
      if (filters.dateTo && e.date && e.date.split('T')[0] > filters.dateTo) return false;
      if (filters.search) {
        const hay = `${e.reference} ${e.libelle} ${e.piece || ''} ${e.journalCode || ''}`.toLowerCase();
        if (!hay.includes(filters.search.toLowerCase())) return false;
      }
      return true;
    });

    if (filteredEcr.length > 0) {
      filteredEcr.forEach(e => {
        const jCode = e.journalCode || journalMap.get(e.journalId)?.code || 'OD';
        (e.lignes || []).forEach(l => {
          const cpt = compteMap.get(l.compteId);
          flat.push({
            date: e.date,
            journal: jCode,
            piece: e.piece || e.reference || '—',
            compteCode: l.compteCode || cpt?.code || '471',
            compteNom: l.compteNom || cpt?.nom || 'Compte comptable',
            libelle: l.libelle || e.libelle,
            debit: convertCurrency(l.debit || 0, l.devise || e.devise || currency, currency, exchangeRate),
            credit: convertCurrency(l.credit || 0, l.devise || e.devise || currency, currency, exchangeRate),
            devise: currency,
          });
        });
      });
    } else {
      // Synthèse automatique en partie double SYSCOHADA à partir des encaissements et opérations de caisse
      filteredPayments.forEach(p => {
        const amt = convertCurrency(p.montantPaye, p.devise, currency, exchangeRate);
        const isBank = !isCashMethod(p.moyenPaiement);
        const tresoCode = isBank ? '521' : '571';
        const tresoNom = isBank ? 'Banques locales / Mobile Money' : 'Caisse établissement';
        const jCode = isBank ? 'BQ' : 'CA';
        const lib = `Encaissement frais — ${p.nomEleve || p.studentId || 'Élève'}`;
        flat.push({ date: p.dateCreation, journal: jCode, piece: p.numeroRecu || '—', compteCode: tresoCode, compteNom: tresoNom, libelle: lib, debit: amt, credit: 0, devise: currency });
        flat.push({ date: p.dateCreation, journal: jCode, piece: p.numeroRecu || '—', compteCode: '706', compteNom: 'Services vendus (Frais scolaires)', libelle: lib, debit: 0, credit: amt, devise: currency });
      });
      filteredCash.filter(o => o.origine !== 'PAYMENT').forEach(o => {
        const amt = convertCurrency(o.montant, o.devise, currency, exchangeRate);
        const isBank = !isCashMethod(o.modePaiement);
        const tresoCode = isBank ? '521' : '571';
        const tresoNom = isBank ? 'Banques locales' : 'Caisse établissement';
        const jCode = isBank ? 'BQ' : 'CA';
        if (o.type === 'SORTIE') {
          const chargeCode = o.categorie === 'SALAIRES' || o.categorie === 'SALAIRE' ? '661'
            : o.categorie === 'FOURNITURES' ? '604'
            : o.categorie === 'MAINTENANCE' ? '624'
            : o.categorie === 'ENERGIE' ? '605'
            : o.categorie === 'LOYER' ? '622' : '638';
          const chargeNom = humanizeCode(o.categorie, EXPENSE_CATEGORY_LABELS);
          flat.push({ date: o.date, journal: jCode, piece: o.reference || '—', compteCode: chargeCode, compteNom: `Charges — ${chargeNom}`, libelle: o.libelle, debit: amt, credit: 0, devise: currency });
          flat.push({ date: o.date, journal: jCode, piece: o.reference || '—', compteCode: tresoCode, compteNom: tresoNom, libelle: o.libelle, debit: 0, credit: amt, devise: currency });
        } else if (o.type === 'ENTREE') {
          flat.push({ date: o.date, journal: jCode, piece: o.reference || '—', compteCode: tresoCode, compteNom: tresoNom, libelle: o.libelle, debit: amt, credit: 0, devise: currency });
          flat.push({ date: o.date, journal: jCode, piece: o.reference || '—', compteCode: '758', compteNom: 'Produits divers / Subventions & Dons', libelle: o.libelle, debit: 0, credit: amt, devise: currency });
        }
      });
    }
    return flat.sort((a, b) => new Date(a.date || '').getTime() - new Date(b.date || '').getTime());
  }, [ecritures, comptes, journaux, filteredPayments, filteredCash, filters, currency, exchangeRate]);

  // ── 6. LIVRE-JOURNAL SYSCOHADA ──────────────────────────────────────────────
  const livreJournalSyscohada = useMemo((): ReportData => {
    const rows = syscohadaEntries.map(e => ({
      date: fmtDate(e.date),
      journal: e.journal,
      piece: e.piece,
      compte: e.compteCode,
      intitule: e.compteNom,
      libelle: e.libelle,
      debit: round2(e.debit),
      credit: round2(e.credit),
    }));
    const totalDebit = round2(rows.reduce((s, r) => s + r.debit, 0));
    const totalCredit = round2(rows.reduce((s, r) => s + r.credit, 0));
    return {
      title: 'LIVRE-JOURNAL COMPTABLE (SYSCOHADA)',
      subtitle: `Enregistrement chronologique en partie double — ${activeYear?.nom || ''}`,
      columns: [
        { key: 'date', label: 'Date', width: 22 },
        { key: 'journal', label: 'Jnl', align: 'center', width: 14 },
        { key: 'piece', label: 'N° Pièce', width: 28 },
        { key: 'compte', label: 'Compte', align: 'center', width: 20 },
        { key: 'intitule', label: 'Intitulé du compte', width: 48 },
        { key: 'libelle', label: 'Libellé de l\'écriture', width: 58 },
        { key: 'debit', label: `Débit (${currency})`, align: 'right', format: 'currency', width: 28 },
        { key: 'credit', label: `Crédit (${currency})`, align: 'right', format: 'currency', width: 28 },
      ],
      rows,
      totals: { date: 'TOTAL', journal: '', piece: '', compte: '', intitule: `${rows.length} ligne(s)`, libelle: Math.abs(totalDebit - totalCredit) < 0.05 ? 'Journal équilibré' : 'Écart détecté', debit: totalDebit, credit: totalCredit },
      signatures: ['Le Chef Comptable', "Le Chef d'Établissement"],
    };
  }, [syscohadaEntries, currency, activeYear]);

  // ── 7. GRAND LIVRE SYSCOHADA ────────────────────────────────────────────────
  const grandLivreSyscohada = useMemo((): ReportData => {
    const sorted = [...syscohadaEntries].sort((a, b) => a.compteCode.localeCompare(b.compteCode) || new Date(a.date || '').getTime() - new Date(b.date || '').getTime());
    const runningByAccount = new Map<string, number>();
    const rows = sorted.map(e => {
      const prev = runningByAccount.get(e.compteCode) || 0;
      const next = round2(prev + e.debit - e.credit);
      runningByAccount.set(e.compteCode, next);
      return {
        compte: `${e.compteCode} — ${e.compteNom}`,
        date: fmtDate(e.date),
        journal: e.journal,
        piece: e.piece,
        libelle: e.libelle,
        debit: round2(e.debit),
        credit: round2(e.credit),
        solde: next,
      };
    });
    const totalDebit = round2(rows.reduce((s, r) => s + r.debit, 0));
    const totalCredit = round2(rows.reduce((s, r) => s + r.credit, 0));
    return {
      title: 'GRAND LIVRE DES COMPTES (SYSCOHADA)',
      subtitle: `Détail des mouvements regroupés par compte comptable — ${activeYear?.nom || ''}`,
      columns: [
        { key: 'compte', label: 'Compte & Intitulé', width: 55 },
        { key: 'date', label: 'Date', width: 22 },
        { key: 'journal', label: 'Jnl', align: 'center', width: 14 },
        { key: 'piece', label: 'Pièce', width: 26 },
        { key: 'libelle', label: 'Libellé', width: 52 },
        { key: 'debit', label: `Débit (${currency})`, align: 'right', format: 'currency', width: 26 },
        { key: 'credit', label: `Crédit (${currency})`, align: 'right', format: 'currency', width: 26 },
        { key: 'solde', label: `Solde (${currency})`, align: 'right', format: 'currency', width: 28 },
      ],
      rows,
      totals: { compte: 'TOTAL GÉNÉRAL', date: '', journal: '', piece: '', libelle: `${runningByAccount.size} compte(s)`, debit: totalDebit, credit: totalCredit, solde: round2(totalDebit - totalCredit) },
      signatures: ['Le Chef Comptable', "Le Chef d'Établissement"],
    };
  }, [syscohadaEntries, currency, activeYear]);

  // ── 8. FICHE / REGISTRE DE PAIE DU PERSONNEL ────────────────────────────────
  const registrePaie = useMemo((): ReportData => {
    const filteredFiches = fichesPaie.filter(f => {
      if (filters.yearId && f.schoolYearId && f.schoolYearId !== filters.yearId) return false;
      if (filters.dateFrom && f.datePaiement && f.datePaiement.split('T')[0] < filters.dateFrom) return false;
      if (filters.dateTo && f.datePaiement && f.datePaiement.split('T')[0] > filters.dateTo) return false;
      if (filters.search) {
        const hay = `${f.staffName} ${f.staffMatricule || ''} ${f.staffFunction || ''} ${f.periode}`.toLowerCase();
        if (!hay.includes(filters.search.toLowerCase())) return false;
      }
      return true;
    });

    const rows: ReportRow[] = filteredFiches.length > 0
      ? filteredFiches.map(f => ({
          numero: f.numeroFiche || f.id.slice(-6).toUpperCase(),
          matricule: f.staffMatricule || '—',
          agent: f.staffName,
          fonction: f.staffFunction || f.staffRole || 'Personnel',
          periode: f.periode,
          base: f.salaireBase,
          primes: f.totalPrimes || 0,
          retenues: (f.totalDeductions || 0) + (f.totalAvances || 0),
          net: f.salaireNet,
          devise: f.devise,
          statut: f.statut === 'PAYE' ? 'Payé' : f.statut === 'VALIDE' ? 'Validé' : 'Brouillon',
          signature: '................',
        }))
      : staff.filter(s => {
          if (!filters.search) return true;
          return `${s.prenom} ${s.nom} ${s.matricule || ''} ${(s as any).fonction || (s as any).poste || s.role || ''}`.toLowerCase().includes(filters.search.toLowerCase());
        }).map((s, idx) => ({
          numero: `PAIE-${String(idx + 1).padStart(3, '0')}`,
          matricule: s.matricule || '—',
          agent: `${s.prenom || ''} ${s.nom || ''}`.trim(),
          fonction: (s as any).fonction || (s as any).poste || s.role || 'Personnel',
          periode: new Date().toISOString().slice(0, 7),
          base: Number((s as any).salaireBase || 0),
          primes: Number((s as any).primeLocale || 0),
          retenues: 0,
          net: Number((s as any).salaireBase || 0) + Number((s as any).primeLocale || 0),
          devise: currency,
          statut: 'Prévisionnel',
          signature: '................',
        }));

    const totalBase = round2(rows.reduce((s, r) => s + convertCurrency(r.base, r.devise, currency, exchangeRate), 0));
    const totalPrimes = round2(rows.reduce((s, r) => s + convertCurrency(r.primes, r.devise, currency, exchangeRate), 0));
    const totalRetenues = round2(rows.reduce((s, r) => s + convertCurrency(r.retenues, r.devise, currency, exchangeRate), 0));
    const totalNet = round2(rows.reduce((s, r) => s + convertCurrency(r.net, r.devise, currency, exchangeRate), 0));

    return {
      title: 'REGISTRE & ÉTAT DE PAIE DU PERSONNEL',
      subtitle: `Salaires, primes locales de motivation, retenues et émargement — ${activeYear?.nom || ''}`,
      columns: [
        { key: 'numero', label: 'N° Fiche', width: 24 },
        { key: 'matricule', label: 'Matricule', width: 24 },
        { key: 'agent', label: 'Nom & Prénom', width: 45 },
        { key: 'fonction', label: 'Fonction', width: 35 },
        { key: 'periode', label: 'Période', align: 'center', width: 22 },
        { key: 'base', label: 'Salaire Base', align: 'right', format: 'currency', currencySource: 'devise', width: 26 },
        { key: 'primes', label: 'Primes Loc.', align: 'right', format: 'currency', currencySource: 'devise', width: 24 },
        { key: 'retenues', label: 'Retenues', align: 'right', format: 'currency', currencySource: 'devise', width: 24 },
        { key: 'net', label: 'Net à Payer', align: 'right', format: 'currency', currencySource: 'devise', width: 28 },
        { key: 'statut', label: 'Statut', align: 'center', width: 22 },
        { key: 'signature', label: 'Émargement', align: 'center', width: 30 },
      ],
      rows,
      totals: { numero: 'TOTAL', matricule: '', agent: `${rows.length} agent(s)`, fonction: '', periode: '', base: totalBase, primes: totalPrimes, retenues: totalRetenues, net: totalNet, devise: currency, statut: '', signature: '' },
      signatures: ['Le Comptable / Paie', "Le Chef d'Établissement (Préfet / Directeur)"],
    };
  }, [fichesPaie, staff, filters, currency, exchangeRate, activeYear]);

  // ── 9. REGISTRE D'INVENTAIRE & FICHE DE STOCK ───────────────────────────────
  const registreInventaire = useMemo((): ReportData => {
    const filteredInv = inventory.filter(item => {
      if (filters.yearId && item.schoolYearId && item.schoolYearId !== filters.yearId) return false;
      if (filters.search) {
        const hay = `${item.codeInventaire} ${item.designation} ${item.categorie} ${item.localisation}`.toLowerCase();
        if (!hay.includes(filters.search.toLowerCase())) return false;
      }
      return true;
    });
    const rows = filteredInv.map(item => ({
      code: item.codeInventaire || '—',
      designation: item.designation,
      categorie: item.categorie.replace(/_/g, ' '),
      localisation: item.localisation || '—',
      quantite: item.quantite,
      etat: item.etat.replace(/_/g, ' '),
      valeurUnit: item.valeurUnitaire,
      valeurTotale: round2(item.quantite * item.valeurUnitaire),
      devise: item.devise || currency,
      source: (item.sourceFinancement || 'FONDS_PROPRES').replace(/_/g, ' '),
      dateAcq: fmtDate(item.dateAcquisition),
    }));
    const totalQte = rows.reduce((s, r) => s + (Number(r.quantite) || 0), 0);
    const totalVal = round2(rows.reduce((s, r) => s + convertCurrency(r.valeurTotale, r.devise, currency, exchangeRate), 0));
    return {
      title: "REGISTRE D'INVENTAIRE & PATRIMOINE SCOLAIRE",
      subtitle: `Recensement des biens mobiliers, immobiliers, manuels et fournitures — ${activeYear?.nom || ''}`,
      columns: [
        { key: 'code', label: 'Code Inv.', width: 26 },
        { key: 'designation', label: 'Désignation du bien / stock', width: 55 },
        { key: 'categorie', label: 'Catégorie', width: 32 },
        { key: 'localisation', label: 'Localisation', width: 34 },
        { key: 'quantite', label: 'Qté', align: 'center', width: 16 },
        { key: 'etat', label: 'État', align: 'center', width: 22 },
        { key: 'valeurUnit', label: 'Valeur Unit.', align: 'right', format: 'currency', currencySource: 'devise', width: 26 },
        { key: 'valeurTotale', label: 'Valeur Totale', align: 'right', format: 'currency', currencySource: 'devise', width: 28 },
        { key: 'source', label: 'Financement', width: 30 },
        { key: 'dateAcq', label: 'Acquisition', width: 22 },
      ],
      rows,
      totals: { code: 'TOTAL', designation: `${rows.length} référence(s)`, categorie: '', localisation: '', quantite: totalQte, etat: '', valeurUnit: '', valeurTotale: totalVal, devise: currency, source: '', dateAcq: '' },
      signatures: ["L'Intendant / Gestionnaire Patrimoine", "Le Chef d'Établissement"],
    };
  }, [inventory, filters, currency, exchangeRate, activeYear]);

  // ── 10. BALANCE GÉNÉRALE DES COMPTES (SYSCOHADA) ────────────────────────────
  const balanceComptesSyscohada = useMemo((): ReportData => {
    const map = new Map<string, { code: string; nom: string; debit: number; credit: number }>();
    syscohadaEntries.forEach(e => {
      const cur = map.get(e.compteCode) || { code: e.compteCode, nom: e.compteNom, debit: 0, credit: 0 };
      cur.debit += e.debit;
      cur.credit += e.credit;
      map.set(e.compteCode, cur);
    });
    const rows = Array.from(map.values())
      .sort((a, b) => a.code.localeCompare(b.code))
      .map(c => {
        const diff = round2(c.debit - c.credit);
        return {
          compte: c.code,
          intitule: c.nom,
          totalDebit: round2(c.debit),
          totalCredit: round2(c.credit),
          soldeDebiteur: diff > 0 ? diff : 0,
          soldeCrediteur: diff < 0 ? Math.abs(diff) : 0,
        };
      });
    const sumD = round2(rows.reduce((s, r) => s + r.totalDebit, 0));
    const sumC = round2(rows.reduce((s, r) => s + r.totalCredit, 0));
    const sumSD = round2(rows.reduce((s, r) => s + r.soldeDebiteur, 0));
    const sumSC = round2(rows.reduce((s, r) => s + r.soldeCrediteur, 0));
    return {
      title: 'BALANCE GÉNÉRALE DES COMPTES (SYSCOHADA)',
      subtitle: `Contrôle des masses et soldes comptables — ${activeYear?.nom || ''}`,
      columns: [
        { key: 'compte', label: 'N° Compte', align: 'center', width: 24 },
        { key: 'intitule', label: 'Intitulé du compte', width: 70 },
        { key: 'totalDebit', label: `Mvt Débit (${currency})`, align: 'right', format: 'currency', width: 32 },
        { key: 'totalCredit', label: `Mvt Crédit (${currency})`, align: 'right', format: 'currency', width: 32 },
        { key: 'soldeDebiteur', label: `Solde Débiteur`, align: 'right', format: 'currency', width: 32 },
        { key: 'soldeCrediteur', label: `Solde Créditeur`, align: 'right', format: 'currency', width: 32 },
      ],
      rows,
      totals: { compte: 'TOTAL', intitule: `${rows.length} compte(s)`, totalDebit: sumD, totalCredit: sumC, soldeDebiteur: sumSD, soldeCrediteur: sumSC },
      signatures: ['Le Chef Comptable', "Le Chef d'Établissement / Promoteur"],
    };
  }, [syscohadaEntries, currency, activeYear]);

  // ── 11. BILAN COMPTABLE DE FIN D'EXERCICE (ACTIF / PASSIF SYSCOHADA) ────────
  const bilanComptableSyscohada = useMemo((): ReportData => {
    const valPatrimoine = round2(inventory.reduce((s, i) => s + convertCurrency(i.quantite * i.valeurUnitaire, i.devise || currency, currency, exchangeRate), 0));
    const creancesEleves = round2(filteredInvoices.reduce((s, i) => s + Math.max(0, getInvoiceTotal(i, currency) - getInvoicePaid(i, payments, currency)), 0));
    const entreesCash = filteredCash.filter(o => o.type === 'ENTREE' && isCashMethod(o.modePaiement)).reduce((s, o) => s + convertCurrency(o.montant, o.devise, currency, exchangeRate), 0);
    const sortiesCash = filteredCash.filter(o => o.type === 'SORTIE' && isCashMethod(o.modePaiement)).reduce((s, o) => s + convertCurrency(o.montant, o.devise, currency, exchangeRate), 0);
    const entreesBanque = filteredCash.filter(o => o.type === 'ENTREE' && !isCashMethod(o.modePaiement)).reduce((s, o) => s + convertCurrency(o.montant, o.devise, currency, exchangeRate), 0);
    const sortiesBanque = filteredCash.filter(o => o.type === 'SORTIE' && !isCashMethod(o.modePaiement)).reduce((s, o) => s + convertCurrency(o.montant, o.devise, currency, exchangeRate), 0);
    const tresoCaisse = round2(Math.max(0, entreesCash - sortiesCash));
    const tresoBanque = round2(Math.max(0, entreesBanque - sortiesBanque));
    const totalActif = round2(valPatrimoine + creancesEleves + tresoCaisse + tresoBanque);

    const dettesSalaires = round2(fichesPaie.filter(f => f.statut !== 'PAYE').reduce((s, f) => s + convertCurrency(f.salaireNet, f.devise, currency, exchangeRate), 0));
    const dettesNotes = round2(expenseNotes.filter(n => n.statut === 'SOUMIS' || n.statut === 'VALIDE').reduce((s, n) => s + convertCurrency(n.montant, n.devise, currency, exchangeRate), 0));
    const totalDettes = round2(dettesSalaires + dettesNotes);
    const capitauxEtResultat = round2(totalActif - totalDettes);

    const rows: ReportRow[] = [
      { section: 'ACTIF', classe: 'Classe 2', poste: 'Actif Immobilisé & Patrimoine (Inventaire scolaire)', montant: valPatrimoine, part: totalActif > 0 ? `${round2((valPatrimoine / totalActif) * 100)}%` : '0%' },
      { section: 'ACTIF', classe: 'Classe 4', poste: 'Créances sur Élèves & Familles (Frais impayés)', montant: creancesEleves, part: totalActif > 0 ? `${round2((creancesEleves / totalActif) * 100)}%` : '0%' },
      { section: 'ACTIF', classe: 'Classe 5 (571)', poste: 'Trésorerie — Disponibilités en Caisse', montant: tresoCaisse, part: totalActif > 0 ? `${round2((tresoCaisse / totalActif) * 100)}%` : '0%' },
      { section: 'ACTIF', classe: 'Classe 5 (521)', poste: 'Trésorerie — Banques & Mobile Money', montant: tresoBanque, part: totalActif > 0 ? `${round2((tresoBanque / totalActif) * 100)}%` : '0%' },
      { section: 'PASSIF', classe: 'Classe 1', poste: 'Capitaux Propres, Dotations & Résultat Net de l\'Exercice', montant: capitauxEtResultat, part: totalActif > 0 ? `${round2((capitauxEtResultat / totalActif) * 100)}%` : '0%' },
      { section: 'PASSIF', classe: 'Classe 4 (422)', poste: 'Dettes Sociales & Rémunérations dues au Personnel', montant: dettesSalaires, part: totalActif > 0 ? `${round2((dettesSalaires / totalActif) * 100)}%` : '0%' },
      { section: 'PASSIF', classe: 'Classe 4 (401)', poste: 'Dettes Fournisseurs & Notes de Frais à Rembourser', montant: dettesNotes, part: totalActif > 0 ? `${round2((dettesNotes / totalActif) * 100)}%` : '0%' },
    ];

    return {
      title: "BILAN COMPTABLE DE FIN D'EXERCICE (SYSCOHADA)",
      subtitle: `Situation patrimoniale Actif / Passif arrêtée au ${new Date().toLocaleDateString('fr-FR')} — ${activeYear?.nom || ''}`,
      columns: [
        { key: 'section', label: 'Masse', align: 'center', width: 22 },
        { key: 'classe', label: 'Réf. SYSCOHADA', width: 32 },
        { key: 'poste', label: 'Poste du Bilan', width: 95 },
        { key: 'montant', label: `Montant Net (${currency})`, align: 'right', format: 'currency', width: 36 },
        { key: 'part', label: '% Total', align: 'center', width: 20 },
      ],
      rows,
      totals: { section: 'ÉQUILIBRE', classe: 'ACTIF = PASSIF', poste: `Total Actif : ${formatCurrency(totalActif, currency, currency, exchangeRate)}  |  Total Passif : ${formatCurrency(round2(capitauxEtResultat + totalDettes), currency, currency, exchangeRate)}`, montant: totalActif, part: '100%' },
      signatures: ['Le Chef Comptable', "Le Promoteur / Chef d'Établissement"],
    };
  }, [inventory, filteredInvoices, payments, filteredCash, fichesPaie, expenseNotes, currency, exchangeRate, activeYear]);

  const reportData = useMemo<ReportData>(() => {
    switch (template) {
      case 'CAHIER_PERCEPTION': return cahierPerception;
      case 'LIVRE_CAISSE': return livreCaisse;
      case 'LIVRE_BANQUE': return livreBanque;
      case 'CARNET_RECUS': return carnetRecus;
      case 'FACTURIER': return facturier;
      case 'BON_ENTREE_CAISSE': return bonEntreeCaisse;
      case 'BON_SORTIE_CAISSE': return bonSortieCaisse;
      case 'BON_DECAISSEMENT': return bonDecaissement;
      case 'FACTURES_FOURNISSEURS': return facturesFournisseurs;
      case 'BORDEREAUX_BANCAIRES': return bordereauxBancaires;
      case 'LIVRE_JOURNAL_SYSCOHADA': return livreJournalSyscohada;
      case 'GRAND_LIVRE_SYSCOHADA': return grandLivreSyscohada;
      case 'REGISTRE_PAIE': return registrePaie;
      case 'REGISTRE_INVENTAIRE': return registreInventaire;
      case 'FICHE_PREVISION_BUDGETAIRE': return fichePrevisionBudgetaire;
      case 'CAHIER_RECETTES_AUTOFINANCEMENT': return cahierRecettesAutofinancement;
      case 'RAPPORT_FINANCIER_PERIODIQUE': return rapportFinancierPeriodique;
      case 'BALANCE_COMPTES_SYSCOHADA': return balanceComptesSyscohada;
      case 'BILAN_COMPTABLE_SYSCOHADA': return bilanComptableSyscohada;
    }
  }, [
    template, cahierPerception, livreCaisse, livreBanque, carnetRecus, facturier,
    bonEntreeCaisse, bonSortieCaisse, bonDecaissement, facturesFournisseurs, bordereauxBancaires,
    livreJournalSyscohada, grandLivreSyscohada, registrePaie, registreInventaire,
    fichePrevisionBudgetaire, cahierRecettesAutofinancement, rapportFinancierPeriodique,
    balanceComptesSyscohada, bilanComptableSyscohada,
  ]);

  const schoolName = config?.schoolName || 'ÉTABLISSEMENT SCOLAIRE';
  const schoolAddress = config?.address || '';
  const schoolPhone = config?.phone || '';
  const schoolEmail = config?.email || '';
  const lieu = config?.subDivision?.trim() || config?.province?.trim() || 'Lieu à configurer';
  const signataireName = config?.promoterName?.trim() || '................................';
  const signataireRole = config?.promoterRole?.trim() || "Chef d'Établissement";

  const downloadBlob = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const headerText = [
    'RÉPUBLIQUE DÉMOCRATIQUE DU CONGO',
    "MINISTÈRE DE L'ENSEIGNEMENT PRIMAIRE, SECONDAIRE ET TECHNIQUE",
    schoolName.toUpperCase(),
    [schoolAddress, [schoolPhone, schoolEmail].filter(Boolean).join(' — ')].filter(Boolean).join('  |  '),
  ].filter(Boolean);

  const getCellTone = (row: ReportRow | undefined | null, col: ColumnDef): 'danger' | 'success' | 'warning' | 'neutral' => {
    if (!row) return 'neutral';
    const raw = row[col.key];
    if (col.key === 'statut') {
      const s = String(raw || '').toUpperCase();
      if (s.includes('NON_PAYE') || s.includes('IMPAY') || s.includes('INSOLVABLE') || s.includes('RETARD')) return 'danger';
      if (s.includes('PARTIEL') || s.includes('BROUILLON') || s.includes('ATTENTE')) return 'warning';
      if (s.includes('PAYE') || s.includes('SOLD') || s.includes('REMBOURS') || s.includes('VALID') || s.includes('ORDRE')) return 'success';
    }
    if (col.key === 'solde' && template === 'FACTURIER') {
      if (typeof raw === 'number' && raw > 0.005) return 'danger';
      if (typeof raw === 'number' && raw <= 0.005) return 'success';
    }
    if ((col.key === 'solde' || col.key === 'ecart') && typeof raw === 'number' && raw < -0.005) return 'danger';
    if ((col.key === 'sorties' || col.key === 'sortie' || col.key === 'retenues') && typeof raw === 'number' && raw > 0.005) return 'danger';
    if ((col.key === 'paye' || col.key === 'entrees' || col.key === 'entree') && typeof raw === 'number' && raw > 0.005) return 'success';
    if (col.key === 'montant' && template === 'RAPPORT_FINANCIER_PERIODIQUE') {
      const rub = String(row.rubrique || '').toLowerCase();
      if (rub.includes('reste') || rub.includes('sortie') || (typeof raw === 'number' && raw < 0)) return 'danger';
      if (rub.includes('encaiss') || rub.includes('entr') || (rub.includes('solde') && typeof raw === 'number' && raw >= 0)) return 'success';
    }
    return 'neutral';
  };

  const formatCell = (row: ReportRow | undefined | null, col: ColumnDef) => {
    if (!row) return '—';
    const raw = row[col.key];
    if (raw === undefined || raw === null) return '—';
    if (col.format === 'currency') {
      const src = col.currencySource ? (row[col.currencySource] || currency) : currency;
      return formatCurrency(raw, currency, src, exchangeRate);
    }
    if (col.format === 'date') return fmtDate(raw);
    if (col.format === 'number') return typeof raw === 'number' ? raw.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : String(raw);
    return String(raw);
  };

  const exportPDF = async () => {
    setGenerating('pdf');
    try {
      const { jsPDF } = await import('jspdf');
      const autoTableModule = await import('jspdf-autotable');
      const autoTable = (autoTableModule as any).default || autoTableModule;
      const doc = new jsPDF({ orientation, unit: 'mm', format: 'a4' });
      const pageW = doc.internal.pageSize.getWidth();
      const marge = 8;

      let y = 7;
      doc.setFontSize(6.8);
      doc.setFont('helvetica', 'normal');
      doc.text(headerText[0] || '', pageW / 2, y, { align: 'center' });
      y += 3.2;
      if (headerText[1]) { doc.text(headerText[1], pageW / 2, y, { align: 'center' }); y += 3.2; }
      if (headerText[2]) { doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.text(headerText[2], pageW / 2, y, { align: 'center' }); y += 4; }
      doc.setFont('helvetica', 'normal'); doc.setFontSize(6.8);
      if (headerText[3]) { doc.text(headerText[3], pageW / 2, y, { align: 'center' }); y += 3.8; }

      doc.setFontSize(11); doc.setFont('helvetica', 'bold');
      doc.text(reportData.title, pageW / 2, y, { align: 'center' });
      y += 4.2;
      doc.setFontSize(7.5); doc.setFont('helvetica', 'normal');
      doc.text(reportData.subtitle, pageW / 2, y, { align: 'center' });
      y += 5;

      const head = [reportData.columns.map(c => c.label)];
      const body = reportData.rows.map(row => reportData.columns.map(c => formatCell(row, c)));
      if (reportData.totals) {
        body.push(reportData.columns.map(c => formatCell(reportData.totals, c)));
      }

      autoTable(doc, {
        head,
        body,
        startY: y,
        margin: { top: 10, left: marge, right: marge, bottom: 20 },
        styles: { font: 'helvetica', fontSize: 6.6, cellPadding: 0.9, lineColor: [185, 185, 185], lineWidth: 0.1, halign: 'left' },
        headStyles: { fillColor: [30, 41, 59], textColor: 255, fontStyle: 'bold', halign: 'center', cellPadding: 1.1 },
        bodyStyles: { textColor: [15, 23, 42], halign: 'left' },
        alternateRowStyles: { fillColor: [248, 250, 252] },
        columnStyles: reportData.columns.reduce((acc, c, i) => {
          acc[i] = { halign: c.align || 'left', cellWidth: c.width ? c.width / 5.4 : 'auto' };
          return acc;
        }, {} as any),
        theme: 'grid',
        showHead: 'everyPage',
        rowPageBreak: 'avoid',
        didParseCell: (data: any) => {
          if (data.section === 'body') {
            const isTotal = data.row.index === body.length - 1 && !!reportData.totals;
            const rowObj = isTotal ? reportData.totals : reportData.rows[data.row.index];
            const colObj = reportData.columns[data.column.index];
            if (isTotal) {
              data.cell.styles.fontStyle = 'bold';
              data.cell.styles.fillColor = [241, 245, 249];
            }
            if (colObj) {
              const tone = getCellTone(rowObj, colObj);
              if (tone === 'danger') {
                data.cell.styles.textColor = [220, 38, 38];
                data.cell.styles.fontStyle = 'bold';
              } else if (tone === 'success') {
                data.cell.styles.textColor = [5, 150, 105];
                data.cell.styles.fontStyle = 'bold';
              } else if (tone === 'warning') {
                data.cell.styles.textColor = [217, 119, 6];
                data.cell.styles.fontStyle = 'bold';
              }
            }
          }
        },
      });

      const pages = doc.getNumberOfPages();
      const pageH = doc.internal.pageSize.getHeight();
      const sigs = reportData.signatures?.length ? reportData.signatures : [signataireRole];
      for (let i = 1; i <= pages; i++) {
        doc.setPage(i);
        doc.setFontSize(7);
        doc.setFont('helvetica', 'normal');
        doc.text(`Page ${i} / ${pages}`, pageW - 14, pageH - 5, { align: 'right' });
        if (i === pages) {
          doc.text(`Fait à ${lieu}, le ${new Date().toLocaleDateString('fr-FR')}`, pageW - 14, pageH - 22, { align: 'right' });
          const usableW = pageW - marge * 2;
          const colW = usableW / sigs.length;
          sigs.forEach((sigLabel, idx) => {
            const cx = marge + colW * idx + colW / 2;
            doc.setFont('helvetica', 'bold');
            doc.text(sigLabel, cx, pageH - 16, { align: 'center' });
            doc.setDrawColor(60, 60, 60);
            doc.setLineWidth(0.2);
            doc.line(cx - 24, pageH - 10, cx + 24, pageH - 10);
            if (idx === sigs.length - 1 && sigs.length === 1) {
              doc.setFont('helvetica', 'normal');
              doc.text(signataireName, cx, pageH - 7, { align: 'center' });
            }
          });
        }
      }

      const d = new Date().toISOString().slice(0, 10);
      doc.save(`${reportData.title.toLowerCase().replace(/\s+/g, '_').replace(/[']/g, '')}_${d}.pdf`);
    } finally { setGenerating(null); }
  };

  const exportXLSX = async () => {
    setGenerating('xlsx');
    try {
      const XLSX = await import('xlsx');
      const headers = reportData.columns.map(c => c.label);
      const rows = reportData.rows.map(row => reportData.columns.map(c => formatCell(row, c)));
      if (reportData.totals) rows.push(reportData.columns.map(c => formatCell(reportData.totals, c)));
      const contact = [schoolAddress, [schoolPhone, schoolEmail].filter(Boolean).join(' — ')].filter(Boolean).join(' | ');
      const ws = XLSX.utils.aoa_to_sheet([
        [schoolName.toUpperCase()],
        [contact],
        [reportData.title],
        [reportData.subtitle],
        [],
        headers,
        ...rows,
      ]);
      const colCount = headers.length;
      ws['!merges'] = [0, 1, 2, 3].map(r => ({ s: { r, c: 0 }, e: { r, c: colCount - 1 } }));
      ws['!cols'] = reportData.columns.map(c => ({ wch: (c.width || 20) / 2.2 }));
      ws['!autofilter'] = { ref: `A6:${String.fromCharCode(64 + colCount)}${6 + rows.length}` };
      ws['!freeze'] = { xSplit: 0, ySplit: 6 };
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Document');
      const d = new Date().toISOString().slice(0, 10);
      XLSX.writeFile(wb, `${reportData.title.toLowerCase().replace(/\s+/g, '_').replace(/[']/g, '')}_${d}.xlsx`);
    } finally { setGenerating(null); }
  };

  const exportDOCX = async () => {
    setGenerating('docx');
    try {
      const docx = await import('docx');
      const { Document, Packer, Paragraph, Table, TableRow, TableCell, TextRun, WidthType, AlignmentType, PageOrientation, BorderStyle, VerticalAlign } = docx;
      const cell = (text: string, bold = false, header = false) => new TableCell({
        verticalAlign: VerticalAlign.CENTER,
        margins: { top: 60, bottom: 60, left: 80, right: 80 },
        children: [new Paragraph({
          alignment: header ? AlignmentType.CENTER : AlignmentType.LEFT,
          spacing: { after: 0, line: 240, lineRule: 'auto' },
          children: [new TextRun({ text, font: 'Arial', size: header ? 16 : 14, bold: bold || header, color: header ? 'FFFFFF' : '000000' })],
        })],
        shading: header ? { fill: '1E293B' } : undefined,
      });
      const headerRows = [
        new TableRow({ children: [new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: 'RÉPUBLIQUE DÉMOCRATIQUE DU CONGO', bold: true, size: 18, font: 'Arial' })], alignment: AlignmentType.CENTER })] })] }),
      ];
      const bodyRows = [
        new TableRow({ tableHeader: true, children: reportData.columns.map(c => cell(c.label, true, true)) }),
        ...reportData.rows.map(row => new TableRow({
          children: reportData.columns.map(c => cell(formatCell(row, c))),
        })),
      ];
      if (reportData.totals) {
        bodyRows.push(new TableRow({
          children: reportData.columns.map(c => cell(formatCell(reportData.totals, c), true)),
        }));
      }
      const doc = new Document({
        sections: [{
          properties: {
            page: {
              size: { width: orientation === 'landscape' ? 16838 : 11906, height: orientation === 'landscape' ? 11906 : 16838, orientation: orientation === 'landscape' ? PageOrientation.LANDSCAPE : PageOrientation.PORTRAIT },
              margin: { top: 720, right: 720, bottom: 1100, left: 720 },
            },
          },
          children: [
            new Paragraph({ children: [new TextRun({ text: schoolName.toUpperCase(), bold: true, size: 24, font: 'Arial' })], alignment: AlignmentType.CENTER }),
            new Paragraph({ children: [new TextRun({ text: [schoolAddress, [schoolPhone, schoolEmail].filter(Boolean).join(' — ')].filter(Boolean).join('  |  '), size: 16, font: 'Arial' })], alignment: AlignmentType.CENTER }),
            new Paragraph({ children: [new TextRun({ text: reportData.title, bold: true, size: 28, font: 'Arial' })], alignment: AlignmentType.CENTER, spacing: { after: 0 } }),
            new Paragraph({ children: [new TextRun({ text: reportData.subtitle, size: 16, font: 'Arial' })], alignment: AlignmentType.CENTER, spacing: { after: 200 } }),
            new Table({
              width: { size: 100, type: WidthType.PERCENTAGE },
              rows: bodyRows,
              borders: { top: { style: BorderStyle.SINGLE, size: 8, color: '000000' }, bottom: { style: BorderStyle.SINGLE, size: 8, color: '000000' }, left: { style: BorderStyle.SINGLE, size: 8, color: '000000' }, right: { style: BorderStyle.SINGLE, size: 8, color: '000000' }, insideHorizontal: { style: BorderStyle.SINGLE, size: 4, color: 'CCCCCC' }, insideVertical: { style: BorderStyle.SINGLE, size: 4, color: 'CCCCCC' } },
            }),
          ],
        }],
      });
      const blob = await Packer.toBlob(doc);
      const d = new Date().toISOString().slice(0, 10);
      downloadBlob(blob, `${reportData.title.toLowerCase().replace(/\s+/g, '_').replace(/[']/g, '')}_${d}.docx`);
    } finally { setGenerating(null); }
  };

  const handlePrint = () => {
    if (!printRef.current) return;
    const content = printRef.current.innerHTML;
    const win = window.open('', '_blank');
    if (!win) return;
    win.document.write(`
      <html>
        <head>
          <title>${reportData.title}</title>
          <style>
            @page { size: ${orientation}; margin: 10mm; }
            body { font-family: Arial, sans-serif; font-size: 8.5pt; color: #0f172a; margin: 0; }
            table { width: 100%; border-collapse: collapse; }
            thead { display: table-header-group; }
            th, td { border: 0.5pt solid #94a3b8; padding: 2.5pt 4pt; font-size: 7.8pt; vertical-align: middle; line-height: 1.25; }
            th { background: #1e293b; color: #fff; font-weight: bold; }
            tr { page-break-inside: avoid; }
            .text-rose-600 { color: #dc2626 !important; font-weight: 700 !important; }
            .text-emerald-700 { color: #059669 !important; font-weight: 700 !important; }
            .text-amber-600 { color: #d97706 !important; font-weight: 700 !important; }
          </style>
        </head>
        <body>
          ${content}
        </body>
      </html>
    `);
    win.document.close();
    win.focus();
    setTimeout(() => win.print(), 300);
  };

  const applyPeriodPreset = (preset: string) => {
    const now = new Date();
    const today = now.toISOString().split('T')[0];
    let from = ''; let to = today;
    switch (preset) {
      case 'today': from = today; break;
      case 'this_week': { const s = new Date(now); s.setDate(now.getDate() - ((now.getDay() + 6) % 7)); from = s.toISOString().split('T')[0]; break; }
      case 'this_month': from = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().split('T')[0]; break;
      case 'last_month': { from = new Date(now.getFullYear(), now.getMonth() - 1, 1).toISOString().split('T')[0]; to = new Date(now.getFullYear(), now.getMonth(), 0).toISOString().split('T')[0]; break; }
      case 'this_quarter': { const q = Math.floor(now.getMonth() / 3); from = new Date(now.getFullYear(), q * 3, 1).toISOString().split('T')[0]; break; }
      case 'this_year': from = new Date(now.getFullYear(), 0, 1).toISOString().split('T')[0]; break;
      case 'last_year': { from = new Date(now.getFullYear() - 1, 0, 1).toISOString().split('T')[0]; to = new Date(now.getFullYear() - 1, 11, 31).toISOString().split('T')[0]; break; }
      default: from = ''; to = '';
    }
    setFilters(prev => ({ ...prev, dateFrom: from, dateTo: to }));
  };

  const currentUser = LocalDatabaseService.getCurrentUser();

  const yearOptions = useMemo(() => [{ value: '', label: 'Toutes les années' }, ...years.map(y => ({ value: y.id, label: y.nom }))], [years]);
  const classOptions = useMemo(() => {
    const scoped = filters.cycleId
      ? classes.filter(c => normalizeAccessCycle(c.cycleId || c.cycleCode) === filters.cycleId)
      : classes;
    return [{ value: '', label: 'Toutes les classes' }, ...formatClassSelectOptions(scoped)];
  }, [classes, filters.cycleId]);

  const cycleOptions = useMemo(() => {
    const raw = classes.map(c => normalizeAccessCycle(c.cycleId || c.cycleCode)).filter(Boolean) as ('MATERNELLE' | 'PRIMAIRE' | 'SECONDAIRE')[];
    if (currentUser?.role === 'PROMOTEUR_ADMIN' || currentUser?.role === 'DIRECTEUR_ECOLE') {
      raw.push('MATERNELLE', 'PRIMAIRE');
    }
    const unique = Array.from(new Set(raw)).sort();
    const labels: Record<string, string> = { MATERNELLE: 'Maternelle', PRIMAIRE: 'Primaire', SECONDAIRE: 'Secondaire' };
    return [{ value: '', label: 'Tous cycles' }, ...unique.map(c => ({ value: c, label: labels[c] || c }))];
  }, [classes, currentUser?.role]);

  const salleOptions = useMemo(() => {
    const set = new Set<string>();
    classes.forEach(c => {
      if (filters.cycleId && normalizeAccessCycle(c.cycleId || c.cycleCode) !== filters.cycleId) return;
      if (filters.classId && c.id !== filters.classId) return;
      if (c.salle && c.salle.trim() && c.salle.trim() !== '—') set.add(c.salle.trim());
    });
    students.forEach(s => {
      if (filters.classId && s.classId !== filters.classId) return;
      const sal = ((s as any).salle || s.salleId || '').trim();
      if (sal && sal !== '—') set.add(sal);
    });
    const list = Array.from(set).sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }));
    return [{ value: '', label: 'Toutes salles' }, ...list.map(s => ({ value: s, label: `Salle ${s}` }))];
  }, [classes, students, filters.cycleId, filters.classId]);

  const optionOptions = useMemo(() => {
    const codes = new Set<string>();
    classes.forEach(c => {
      if (c.optionCode) codes.add(normalizeOptionCode(c.optionCode) || c.optionCode);
      (c.options || []).forEach(o => { if (o) codes.add(normalizeOptionCode(o) || o); });
    });
    students.forEach(s => {
      if (s.optionCode) codes.add(normalizeOptionCode(s.optionCode) || s.optionCode);
      if (s.optionEPST) codes.add(normalizeOptionCode(s.optionEPST) || s.optionEPST);
    });
    const list = Array.from(codes)
      .filter(Boolean)
      .map(code => ({ value: code, label: getOptionLabel(code) }))
      .sort((a, b) => a.label.localeCompare(b.label));
    return [{ value: '', label: 'Toutes options' }, ...list];
  }, [classes, students]);

  const feeCategoryOptions = useMemo(() => [{ value: '', label: 'Toutes catégories' }, ...Object.entries(FEE_CATEGORY_LABELS).map(([k, v]) => ({ value: k, label: v }))], []);
  const methodOptions = useMemo(() => [{ value: '', label: 'Tous modes' }, ...Object.entries(PAYMENT_METHOD_LABELS).filter(([k]) => !['BANQUE', 'ESPECES', 'MPESA'].includes(k)).map(([k, v]) => ({ value: k, label: v }))], []);
  const statusOptions = useMemo(() => [{ value: '', label: 'Tous statuts' }, { value: 'NON_PAYE', label: 'Impayé' }, { value: 'PARTIEL', label: 'Partiel' }, { value: 'PAYE', label: 'Soldé' }], []);

  const FILTER_FIELDS_BY_TEMPLATE: Record<FinancialReportTemplate, string[]> = {
    CARNET_RECUS: ['year', 'period', 'dateFrom', 'dateTo', 'cycle', 'class', 'salle', 'option', 'feeCategory', 'paymentMethod', 'search'],
    BON_ENTREE_CAISSE: ['year', 'period', 'dateFrom', 'dateTo', 'cycle', 'class', 'salle', 'paymentMethod', 'search'],
    BON_SORTIE_CAISSE: ['year', 'period', 'dateFrom', 'dateTo', 'cycle', 'class', 'salle', 'paymentMethod', 'search'],
    FACTURES_FOURNISSEURS: ['year', 'period', 'dateFrom', 'dateTo', 'paymentMethod', 'search'],
    BORDEREAUX_BANCAIRES: ['year', 'period', 'dateFrom', 'dateTo', 'cycle', 'class', 'salle', 'search'],
    FACTURIER: ['year', 'period', 'dateFrom', 'dateTo', 'cycle', 'class', 'salle', 'option', 'feeCategory', 'status', 'search'],
    LIVRE_CAISSE: ['year', 'period', 'dateFrom', 'dateTo', 'cycle', 'class', 'salle', 'option', 'paymentMethod', 'search'],
    LIVRE_BANQUE: ['year', 'period', 'dateFrom', 'dateTo', 'cycle', 'class', 'salle', 'search'],
    CAHIER_PERCEPTION: ['year', 'period', 'dateFrom', 'dateTo', 'cycle', 'class', 'salle', 'option', 'feeCategory', 'paymentMethod', 'search'],
    LIVRE_JOURNAL_SYSCOHADA: ['year', 'period', 'dateFrom', 'dateTo', 'search'],
    GRAND_LIVRE_SYSCOHADA: ['year', 'period', 'dateFrom', 'dateTo', 'search'],
    REGISTRE_PAIE: ['year', 'period', 'dateFrom', 'dateTo', 'search'],
    REGISTRE_INVENTAIRE: ['year', 'search'],
    FICHE_PREVISION_BUDGETAIRE: ['year', 'feeCategory', 'search'],
    RAPPORT_FINANCIER_PERIODIQUE: ['year', 'period', 'dateFrom', 'dateTo', 'cycle', 'class', 'salle', 'option', 'feeCategory', 'status', 'search'],
    BALANCE_COMPTES_SYSCOHADA: ['year', 'period', 'dateFrom', 'dateTo', 'search'],
    BILAN_COMPTABLE_SYSCOHADA: ['year', 'period', 'dateFrom', 'dateTo'],
    BON_DECAISSEMENT: ['year', 'period', 'dateFrom', 'dateTo', 'cycle', 'class', 'salle', 'paymentMethod', 'search'],
    CAHIER_RECETTES_AUTOFINANCEMENT: ['year', 'period', 'dateFrom', 'dateTo', 'cycle', 'class', 'salle', 'paymentMethod', 'search'],
  };

  const showFilter = (field: string) => (FILTER_FIELDS_BY_TEMPLATE[template] || ['year', 'search']).includes(field);

  const resetFilters = () => setFilters({
    yearId: activeYear?.id || '', dateFrom: '', dateTo: '', classId: '', cycleId: '',
    salleId: '', optionId: '', feeCategory: '', paymentMethod: '', invoiceStatus: '', search: '',
  });

  const activeFilterCount = useMemo(() => Object.entries(filters).filter(([k, v]) => {
    if (k === 'yearId') return false;
    return !!v;
  }).length, [filters]);

  const a4Class = orientation === 'portrait' ? 'w-[210mm] min-h-[297mm]' : 'w-[297mm] min-h-[210mm]';

  return createPortal(
    <div className={`fixed inset-0 z-[100000] flex items-center justify-center bg-slate-950/80 backdrop-blur-sm ${isFullscreen ? 'p-0' : 'p-2 sm:p-4'}`} onClick={onClose}>
      <div
        className={`w-full overflow-hidden border shadow-2xl flex flex-col transition-all ${isFullscreen ? 'h-screen max-w-none rounded-none' : 'max-w-[96vw] h-[95vh] rounded-3xl'}`}
        onClick={e => e.stopPropagation()}
        style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 border-b shrink-0" style={{ borderColor: 'var(--border)', background: 'var(--bg-sunken)' }}>
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-emerald-500/15 text-emerald-600 border border-emerald-500/25">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-black leading-tight">Centre des Documents Comptables & Financiers</h3>
              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>Pièces justificatives, livres comptables SYSCOHADA, paie, patrimoine et synthèses — PDF, Word, Excel & Impression</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {/* Contrôles de zoom propres */}
            <div className="hidden sm:flex items-center gap-1 px-2 py-1 rounded-xl border" style={{ borderColor: 'var(--border)', background: 'var(--bg-surface)' }}>
              <button type="button" onClick={() => setZoom(z => Math.max(60, z - 10))} className="p-1 rounded-lg hover:bg-slate-500/10 cursor-pointer" title="Zoom arrière">
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <button type="button" onClick={() => setZoom(100)} className="px-1.5 text-[11px] font-black font-mono cursor-pointer" title="Réinitialiser le zoom">
                {zoom}%
              </button>
              <button type="button" onClick={() => setZoom(z => Math.min(150, z + 10))} className="p-1 rounded-lg hover:bg-slate-500/10 cursor-pointer" title="Zoom avant">
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
            </div>
            <button
              type="button"
              onClick={() => setOrientation(orientation === 'portrait' ? 'landscape' : 'portrait')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-black transition-all cursor-pointer border ${orientation === 'landscape' ? 'bg-indigo-600 text-white border-indigo-600' : 'hover:bg-slate-500/10'}`}
              style={orientation === 'landscape' ? undefined : { borderColor: 'var(--border)' }}
            >
              <Columns className="w-3.5 h-3.5" /> {orientation === 'landscape' ? 'Paysage' : 'Portrait'}
            </button>
            <button
              type="button"
              onClick={() => setIsFullscreen(f => !f)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-black border hover:bg-slate-500/10 transition-all cursor-pointer"
              style={{ borderColor: 'var(--border)' }}
              title={isFullscreen ? 'Quitter le plein écran' : 'Plein écran'}
            >
              {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
              <span className="hidden md:inline">{isFullscreen ? 'Réduire' : 'Plein écran'}</span>
            </button>
            <button type="button" onClick={onClose} className="w-8 h-8 rounded-xl flex items-center justify-center hover:bg-rose-500/10 hover:text-rose-500 cursor-pointer transition-colors">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex flex-1 overflow-hidden min-h-0">
          {/* Sidebar templates groupés en 4 catégories officielles */}
          <div className="w-72 sm:w-80 border-r overflow-y-auto sidebar-scroll p-3 space-y-4 shrink-0" style={{ borderColor: 'var(--border)', background: 'var(--bg-sunken)' }}>
            {TEMPLATE_GROUPS.map(group => (
              <div key={group.id} className="space-y-1">
                <div className="px-2.5 py-1 flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <FolderOpen className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span className="truncate">{group.title}</span>
                </div>
                <div className="space-y-0.5">
                  {group.items.map(t => {
                    const active = template === t.value;
                    return (
                      <button
                        key={t.value}
                        type="button"
                        onClick={() => setTemplate(t.value)}
                        className={`w-full text-left px-3 py-2 rounded-xl text-[12px] font-bold flex items-center gap-2.5 transition-all cursor-pointer ${
                          active
                            ? 'bg-emerald-600 text-white shadow-sm'
                            : 'hover:bg-slate-500/10'
                        }`}
                      >
                        <t.icon className={`w-4 h-4 shrink-0 ${active ? 'text-white' : 'text-slate-400'}`} />
                        <span className="truncate">{t.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          {/* Main area */}
          <div className="flex-1 flex flex-col min-w-0">
            {/* Filters avancés : Année, Période, Cycle, Classe, Salle, Option, Statut, Mode */}
            <div className="p-2.5 border-b shrink-0" style={{ borderColor: 'var(--border)' }}>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6 gap-2 items-end">
                {showFilter('year') && <CustomSelect variant="boxed" size="sm" options={yearOptions} value={filters.yearId} onChange={v => setFilters(f => ({ ...f, yearId: v }))} />}
                {showFilter('period') && <CustomSelect variant="boxed" size="sm" options={[
                  { value: '', label: 'Période rapide' },
                  { value: 'today', label: "Aujourd'hui" },
                  { value: 'this_week', label: 'Cette semaine' },
                  { value: 'this_month', label: 'Ce mois' },
                  { value: 'last_month', label: 'Mois dernier' },
                  { value: 'this_quarter', label: 'Ce trimestre' },
                  { value: 'this_year', label: 'Cette année' },
                  { value: 'last_year', label: 'Année dernière' },
                ]} value="" onChange={v => v && applyPeriodPreset(v)} />}
                {showFilter('dateFrom') && <CustomDatePicker value={filters.dateFrom} onChange={d => setFilters(f => ({ ...f, dateFrom: d }))} placeholder="Du" />}
                {showFilter('dateTo') && <CustomDatePicker value={filters.dateTo} onChange={d => setFilters(f => ({ ...f, dateTo: d }))} placeholder="Au" />}
                {showFilter('cycle') && <CustomSelect variant="boxed" size="sm" options={cycleOptions} value={filters.cycleId} onChange={v => setFilters(f => ({ ...f, cycleId: v, classId: '', salleId: '' }))} />}
                {showFilter('class') && <CustomSelect variant="boxed" size="sm" options={classOptions} value={filters.classId} onChange={v => setFilters(f => ({ ...f, classId: v, salleId: '' }))} searchable />}
                {showFilter('salle') && <CustomSelect variant="boxed" size="sm" options={salleOptions} value={filters.salleId} onChange={v => setFilters(f => ({ ...f, salleId: v }))} searchable />}
                {showFilter('option') && <CustomSelect variant="boxed" size="sm" options={optionOptions} value={filters.optionId} onChange={v => setFilters(f => ({ ...f, optionId: v }))} searchable />}
                {showFilter('feeCategory') && <CustomSelect variant="boxed" size="sm" options={feeCategoryOptions} value={filters.feeCategory} onChange={v => setFilters(f => ({ ...f, feeCategory: v }))} />}
                {showFilter('paymentMethod') && <CustomSelect variant="boxed" size="sm" options={methodOptions} value={filters.paymentMethod} onChange={v => setFilters(f => ({ ...f, paymentMethod: v }))} />}
                {showFilter('status') && <CustomSelect variant="boxed" size="sm" options={statusOptions} value={filters.invoiceStatus} onChange={v => setFilters(f => ({ ...f, invoiceStatus: v }))} />}
                {showFilter('search') && (
                  <div className="relative xl:col-span-2">
                    <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                    <input
                      value={filters.search}
                      onChange={e => setFilters(f => ({ ...f, search: e.target.value }))}
                      placeholder="Rechercher élève, tiers, compte, référence..."
                      className="w-full h-9 pr-3 border text-xs font-bold outline-none focus:ring-2 focus:ring-emerald-500/30"
                      style={{ paddingLeft: '34px', background: 'var(--bg-surface)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
                    />
                  </div>
                )}
                <button type="button" onClick={resetFilters} className="btn-secondary h-9">
                  Réinitialiser {activeFilterCount > 0 && `(${activeFilterCount})`}
                </button>
              </div>
              {activeFilterCount > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 mt-2">
                  {filters.dateFrom && <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20">Du {fmtDate(filters.dateFrom)}</span>}
                  {filters.dateTo && <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20">Au {fmtDate(filters.dateTo)}</span>}
                  {filters.cycleId && <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20">{cycleOptions.find(o => o.value === filters.cycleId)?.label}</span>}
                  {filters.classId && <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20">{classOptions.find(o => o.value === filters.classId)?.label}</span>}
                  {filters.salleId && <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20">{salleOptions.find(o => o.value === filters.salleId)?.label}</span>}
                  {filters.optionId && <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20">{optionOptions.find(o => o.value === filters.optionId)?.label}</span>}
                  {filters.feeCategory && <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20">{feeCategoryOptions.find(o => o.value === filters.feeCategory)?.label}</span>}
                  {filters.paymentMethod && <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20">{methodOptions.find(o => o.value === filters.paymentMethod)?.label}</span>}
                  {filters.invoiceStatus && <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20">{statusOptions.find(o => o.value === filters.invoiceStatus)?.label}</span>}
                  {filters.search && <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20">Rech. « {filters.search} »</span>}
                </div>
              )}
            </div>

            {/* Preview A4 Compact & Haute Densité */}
            <div className="flex-1 overflow-auto p-3 sm:p-5" style={{ background: 'var(--bg-sunken)' }}>
              <div
                className={`mx-auto bg-white text-slate-900 p-5 shadow-2xl origin-top transition-transform ${a4Class}`}
                style={{ transform: zoom !== 100 ? `scale(${zoom / 100})` : undefined }}
                ref={printRef}
              >
                <div className="text-center border-b border-slate-900 pb-2 mb-2.5">
                  <p className="text-[9px] leading-tight">RÉPUBLIQUE DÉMOCRATIQUE DU CONGO — MINISTÈRE DE L'EPST</p>
                  <h1 className="text-sm font-black uppercase text-slate-900 mt-0.5">{schoolName}</h1>
                  <p className="text-[8.5px] text-slate-500">{[schoolAddress, [schoolPhone, schoolEmail].filter(Boolean).join(' — ')].filter(Boolean).join('  |  ')}</p>
                </div>
                <h2 className="text-center text-sm font-black uppercase tracking-wider mb-0.5">{reportData.title}</h2>
                <p className="text-center text-[9px] text-slate-500 mb-2.5">{reportData.subtitle}</p>
                <table className="w-full border-collapse text-[8.5px] leading-tight">
                  <thead>
                    <tr className="bg-slate-900 text-white">
                      {reportData.columns.map(c => (
                        <th key={c.key} className={`border border-slate-300 px-1.5 py-1 font-bold ${c.align === 'right' ? 'text-right' : c.align === 'center' ? 'text-center' : 'text-left'}`}>{c.label}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {reportData.rows.length === 0 ? (
                      <tr>
                        <td colSpan={reportData.columns.length} className="border border-slate-300 p-4 text-center text-slate-400 italic">
                          Aucune donnée enregistrée pour cette sélection et période.
                        </td>
                      </tr>
                    ) : (
                      reportData.rows.map((row, i) => (
                        <tr key={i} className="even:bg-slate-50">
                          {reportData.columns.map(c => {
                            const tone = getCellTone(row, c);
                            const toneClass = tone === 'danger'
                              ? 'text-rose-600 font-black'
                              : tone === 'success'
                              ? 'text-emerald-700 font-bold'
                              : tone === 'warning'
                              ? 'text-amber-600 font-bold'
                              : '';
                            return (
                              <td key={c.key} className={`border border-slate-300 px-1.5 py-1 ${c.align === 'right' ? 'text-right font-mono font-bold' : c.align === 'center' ? 'text-center' : ''} ${toneClass}`}>
                                {formatCell(row, c)}
                              </td>
                            );
                          })}
                        </tr>
                      ))
                    )}
                    {reportData.totals && (
                      <tr className="bg-slate-200 font-black">
                        {reportData.columns.map(c => {
                          const tone = getCellTone(reportData.totals, c);
                          const toneClass = tone === 'danger'
                            ? 'text-rose-600'
                            : tone === 'success'
                            ? 'text-emerald-700'
                            : '';
                          return (
                            <td key={c.key} className={`border border-slate-300 px-1.5 py-1 ${c.align === 'right' ? 'text-right font-mono' : c.align === 'center' ? 'text-center' : ''} ${toneClass}`}>
                              {formatCell(reportData.totals, c)}
                            </td>
                          );
                        })}
                      </tr>
                    )}
                  </tbody>
                </table>
                <div className="mt-5 text-[9.5px]">
                  <p className="text-right mb-4">Fait à {lieu}, le {new Date().toLocaleDateString('fr-FR')}</p>
                  {reportData.signatures?.length ? (
                    <div className="grid gap-6 text-center" style={{ gridTemplateColumns: `repeat(${reportData.signatures.length}, minmax(0, 1fr))` }}>
                      {reportData.signatures.map((sig, idx) => (
                        <div key={idx} className="space-y-8">
                          <p className="font-black">{sig}</p>
                          <div className="border-t border-slate-400 pt-1 mx-4 text-[9px] text-slate-500">Signature & Cachet</div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-right">
                      <p className="font-black mt-4">{signataireName}</p>
                      <p>{signataireRole}</p>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Actions */}
            <div className="p-3 border-t flex items-center justify-between" style={{ borderColor: 'var(--border)', background: 'var(--bg-sunken)' }}>
              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                {loading ? 'Chargement...' : `${reportData.rows.length} ligne(s) · ${Math.max(1, Math.ceil(reportData.rows.length / (orientation === 'landscape' ? 22 : 36)))} page(s) estimée(s) · ${currency}`}
              </p>
              <div className="flex items-center gap-2">
                <button onClick={handlePrint} disabled={loading} className="btn-secondary flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-black">
                  <Printer className="w-3.5 h-3.5" /> Imprimer
                </button>
                <button onClick={exportDOCX} disabled={loading || generating === 'docx'} className="btn-secondary flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-black">
                  {generating === 'docx' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileType className="w-3.5 h-3.5" />} Word
                </button>
                <button onClick={exportXLSX} disabled={loading || generating === 'xlsx'} className="btn-secondary flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-black">
                  {generating === 'xlsx' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileSpreadsheet className="w-3.5 h-3.5" />} Excel
                </button>
                <button onClick={exportPDF} disabled={loading || generating === 'pdf'} className="btn-primary flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-black bg-emerald-600 hover:bg-emerald-700 text-white">
                  {generating === 'pdf' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileText className="w-3.5 h-3.5" />} PDF
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
