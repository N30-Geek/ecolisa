import type { FactureEleve, LigneFacture, TransactionPaiement, TypeFraisScolaire } from '../types';
import { convertCurrency, roundMoney, getCurrencyUnit } from './currency';

export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export const safeParseArray = <T>(val: any): T[] => {
  if (Array.isArray(val)) return val;
  if (typeof val === 'string') {
    try {
      const p = JSON.parse(val);
      return Array.isArray(p) ? p : [];
    } catch {
      return [];
    }
  }
  return [];
};

/**
 * Calcule le montant total d'une facture dans la devise cible.
 * Privilégie le recalcul à partir des lignes si elles existent (plus fiable).
 * Gère les anciennes factures PayFeesModal où la ligne montantPaye === montant
 * indique que le montant est déjà dans la devise de la facture.
 */
export const getInvoiceTotal = (
  invoice: FactureEleve,
  targetCurrency: string
): number => {
  const target = (targetCurrency || 'USD').toUpperCase().trim();
  const safeLignes = safeParseArray<LigneFacture>(invoice.lignes);
  const lignes = safeLignes.filter((l): l is LigneFacture => !!l && typeof l.montant === 'number');
  if (lignes.length > 0) {
    const sum = lignes.reduce((acc, l) => {
      const source = (l.devise || invoice.devise || 'USD').toUpperCase().trim();
      const val = source === target ? l.montant : convertCurrency(l.montant, source, target);
      return acc + val;
    }, 0);
    return roundMoney(sum, target);
  }
  const invDev = (invoice.devise || 'USD').toUpperCase().trim();
  return invDev === target
    ? roundMoney(invoice.montantTotal, target)
    : roundMoney(convertCurrency(invoice.montantTotal, invDev, target), target);
};

/**
 * Calcule le montant déjà payé pour une facture dans la devise cible.
 * Privilégie la somme des allocations si elles existent (plus fiable pour
 * les anciens enregistrements dont le montantPaye global peut être incohérent).
 */
export const getInvoicePaid = (
  invoice: FactureEleve,
  payments: TransactionPaiement[],
  targetCurrency: string
): number => {
  const target = (targetCurrency || 'USD').toUpperCase().trim();
  const safePayments = Array.isArray(payments) ? payments : [];
  const invoicePayments = safePayments.filter(p => p.invoiceId === invoice.id);
  const sum = invoicePayments.reduce((acc, p) => {
    const pDev = (p.devise || invoice.devise || 'USD').toUpperCase().trim();
    const allocs = safeParseArray<any>(p.allocations);
    if (allocs.length > 0) {
      return acc + allocs.reduce((a, alloc) => {
        const val = pDev === target ? alloc.montant : convertCurrency(alloc.montant, pDev, target);
        return a + val;
      }, 0);
    }
    const val = pDev === target ? p.montantPaye : convertCurrency(p.montantPaye, pDev, target);
    return acc + val;
  }, 0);
  return roundMoney(sum, target);
};

/**
 * Calcule le montant réel d'un paiement dans la devise cible.
 * Privilégie les allocations si le montant global est anormalement nul ou incohérent.
 */
export const getPaymentAmount = (
  payment: TransactionPaiement,
  targetCurrency: string
): number => {
  const target = (targetCurrency || 'USD').toUpperCase().trim();
  const source = (payment.devise || 'USD').toUpperCase().trim();
  if (target === source) {
    return roundMoney(payment.montantPaye, target);
  }
  const fromMontantPaye = roundMoney(convertCurrency(payment.montantPaye, source, target), target);
  const allocs = safeParseArray<any>(payment.allocations);
  if (allocs.length > 0) {
    const fromAllocations = roundMoney(
      allocs.reduce((a, alloc) => a + convertCurrency(alloc.montant, source, target), 0),
      target
    );
    if (fromAllocations > getCurrencyUnit(target) / 2 && Math.abs(fromAllocations - fromMontantPaye) > getCurrencyUnit(target)) {
      return fromAllocations;
    }
  }
  return fromMontantPaye;
};

/**
 * Détermine le statut réel d'une facture à partir de ses paiements.
 * Ne se fie pas au champ `statut` stocké, qui peut être périmé.
 * Le calcul est fait dans la devise de la facture (aucune conversion parasite).
 */
export const getInvoiceStatus = (
  invoice: FactureEleve,
  payments: TransactionPaiement[],
  _targetCurrency?: string
): 'PAYE' | 'PARTIEL' | 'NON_PAYE' => {
  const devise = invoice.devise;
  const total = getInvoiceTotal(invoice, devise);
  const paid = getInvoicePaid(invoice, payments, devise);
  const unit = getCurrencyUnit(devise);
  if (total < unit / 2) return paid >= unit / 2 ? 'PAYE' : 'NON_PAYE';
  if (getInvoiceRemaining(invoice, payments, devise) <= 0) return 'PAYE';
  if (paid >= unit / 2) return 'PARTIEL';
  return 'NON_PAYE';
};

/**
 * Calcule le solde restant d'une facture dans la devise cible.
 * Le solde est d'abord établi dans la DEVISE DE LA FACTURE, puis arrondi à
 * son unité (1 Fc / 0,01 $). Une tolérance d'UNE unité absorbe uniquement les
 * écarts d'arrondi des paiements faits dans une autre devise — plus aucune
 * dette réelle (ex. 0,10 $ = 285 Fc) n'est effacée silencieusement.
 */
export const getInvoiceRemaining = (
  invoice: FactureEleve,
  payments: TransactionPaiement[],
  targetCurrency: string
): number => {
  const devise = invoice.devise;
  const total = getInvoiceTotal(invoice, devise);
  const paid = getInvoicePaid(invoice, payments, devise);
  const remainingNative = roundMoney(Math.max(0, total - paid), devise);
  if (remainingNative <= getCurrencyUnit(devise)) return 0;
  return normalizeCode(targetCurrency) === normalizeCode(devise)
    ? remainingNative
    : convertCurrency(remainingNative, devise, targetCurrency);
};

const normalizeCode = (c?: string) => (c || '').toUpperCase().trim();

/**
 * Calcule le total dû pour un élève en évitant de compter les factures en double
 * pour le même frais/tranche. Pour chaque couple frais/tranche, on garde le
 * montant le plus élevé parmi les factures existantes.
 */
export const getStudentTotalDue = (
  invoices: FactureEleve[],
  targetCurrency: string
): number => {
  const byFeeTranche = new Map<string, number>();
  for (const inv of (Array.isArray(invoices) ? invoices : [])) {
    const rawLignes = safeParseArray<LigneFacture>(inv.lignes);
    const lignes = rawLignes.filter((l): l is LigneFacture => !!l && typeof l.montant === 'number');
    if (lignes.length > 0) {
      for (const l of lignes) {
        const key = `${l.feeTypeId}:${l.trancheId || ''}`;
        const lineTotal = convertCurrency(l.montant, l.devise || inv.devise, targetCurrency);
        byFeeTranche.set(key, Math.max(byFeeTranche.get(key) || 0, lineTotal));
      }
    } else {
      const total = convertCurrency(inv.montantTotal, inv.devise, targetCurrency);
      const key = `inv:${inv.id}`;
      byFeeTranche.set(key, Math.max(byFeeTranche.get(key) || 0, total));
    }
  }
  return Array.from(byFeeTranche.values()).reduce((a, b) => a + b, 0);
};

export interface PaymentAllocationSummary {
  feeTypeId: string;
  trancheId?: string;
  montant: number;
  label: string;
  isPartial: boolean;
  total?: number;
  devise?: string;
}

/**
 * Construit un libellé explicite pour chaque allocation d'un paiement,
 * en identifiant le type de frais et la tranche (mois, période, etc.)
 * et en signalant si le montant est partiel.
 */
export const getPaymentAllocationsSummary = (
  payment: TransactionPaiement,
  feeTypes: TypeFraisScolaire[] = [],
  invoice?: FactureEleve
): PaymentAllocationSummary[] => {
  let rawAllocs: any = payment.allocations;
  if (typeof rawAllocs === 'string') {
    try { rawAllocs = JSON.parse(rawAllocs); } catch { rawAllocs = []; }
  }
  const allocs = Array.isArray(rawAllocs) && rawAllocs.length > 0
    ? rawAllocs
    : [{ feeTypeId: '', trancheId: undefined, montant: payment.montantPaye || 0 }];

  const safeFeeTypes = Array.isArray(feeTypes) ? feeTypes : [];

  return allocs.map(a => {
    const feeType = safeFeeTypes.find(f => f.id === a.feeTypeId);
    let rawTranches: any = feeType?.tranches;
    if (typeof rawTranches === 'string') {
      try { rawTranches = JSON.parse(rawTranches); } catch { rawTranches = []; }
    }
    const matchedTranche = Array.isArray(rawTranches)
      ? rawTranches.find((t: any) => t && t.id === a.trancheId)
      : undefined;

    // Recherche dans les lignes de la facture si le type de frais n'a pas été trouvé
    const safeLines = Array.isArray(invoice?.lignes) ? invoice.lignes : [];
    const line = safeLines.find(l =>
      l.feeTypeId === a.feeTypeId &&
      (a.trancheId ? l.trancheId === a.trancheId : !l.trancheId)
    );

    let feeName = feeType?.nom || line?.nom;
    if (!feeName || feeName.startsWith('fee_annexe_') || feeName.startsWith('inv:')) {
      feeName = 'Frais scolaires';
    }

    let trancheName = matchedTranche?.nom;
    if (!trancheName && line?.nom?.includes(' — ')) {
      trancheName = line.nom.split(' — ').pop() as string;
    }

    let label = feeName;
    if (trancheName && trancheName !== feeName) {
      label = `${feeName} — ${trancheName}`;
    }

    const totalReference = (matchedTranche as any)?.montant ?? feeType?.montant ?? line?.montant ?? 0;
    const totalDevise = (matchedTranche as any)?.devise ?? feeType?.devise ?? line?.devise ?? payment.devise;
    const allocInTotalDevise = roundMoney(convertCurrency(a.montant, payment.devise, totalDevise), totalDevise);
    const isPartial = totalReference > 0.001 && allocInTotalDevise < totalReference - getCurrencyUnit(totalDevise);

    return {
      ...a,
      label,
      isPartial,
      total: totalReference,
      devise: totalDevise,
    };
  });
};
