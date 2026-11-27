import React, { useEffect, useState, useCallback } from 'react';
import {
  Search,
  Wallet,
  CheckCircle2,
  RefreshCw,
  CreditCard,
  Receipt,
  X,
  AlertCircle,
} from 'lucide-react';
import { lanRequest } from '../lanClient';

interface StudentBalance {
  id: string;
  matricule: string;
  nomComplet: string;
  classe: string;
  cycle: string;
  totalDu: number;
  totalPaye: number;
  solde: number;
  openInvoiceId: string | null;
}

interface PaymentEntry {
  id: string;
  eleveNom: string;
  montant: number;
  methode: string;
  recuNumero: string;
  datePaiement: string;
  encaissePar: string;
}

interface FinanceOverview {
  school: { schoolName: string; devise: string; tauxChangeCdf: number };
  today: string;
  todayTotal: number;
  todayCount: number;
  todayPayments: PaymentEntry[];
  students: StudentBalance[];
}

interface ReceiptResult {
  recuNumero: string;
  eleveNom: string;
  montantBase: number;
  deviseBase: string;
  montantSaisi: number;
  deviseSaisie: string;
  methode: string;
}

interface Props {
  activeSection: 'collect' | 'history';
}

export const FinanceMobileView: React.FC<Props> = ({ activeSection }) => {
  const [data, setData] = useState<FinanceOverview | null>(null);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Bottom sheet encaissement
  const [selectedStudent, setSelectedStudent] = useState<StudentBalance | null>(null);
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState<'USD' | 'CDF'>('USD');
  const [method, setMethod] = useState<'CASH' | 'MOBILE_MONEY' | 'BANQUE'>('CASH');
  const [submitting, setSubmitting] = useState(false);
  const [lastReceipt, setLastReceipt] = useState<ReceiptResult | null>(null);

  const load = useCallback(async (search = query) => {
    setLoading(true);
    setError('');
    try {
      const qs = search.trim() ? `?q=${encodeURIComponent(search.trim())}` : '';
      const res = await lanRequest<FinanceOverview>(`/api/lan/finance/overview${qs}`);
      setData(res);
    } catch (e: any) {
      setError(e?.message || 'Erreur de chargement financier.');
    } finally {
      setLoading(false);
    }
  }, [query]);

  useEffect(() => {
    const timer = setTimeout(() => load(query), 220);
    return () => clearTimeout(timer);
  }, [query]);

  const dev = data?.school?.devise || 'USD';
  const rate = data?.school?.tauxChangeCdf || 2850;
  const fmt = (v: number) => `${v.toLocaleString('fr-FR', { maximumFractionDigits: 2 })} ${dev}`;

  const convertedPreview = (() => {
    const n = Number(amount);
    if (!n || Number.isNaN(n)) return null;
    if (currency === 'CDF' && dev === 'USD') {
      return `≈ ${(n / rate).toFixed(2)} USD (taux 1 USD = ${rate} CDF)`;
    }
    if (currency === 'USD' && dev === 'CDF') {
      return `≈ ${Math.round(n * rate).toLocaleString('fr-FR')} CDF`;
    }
    return null;
  })();

  const handlePay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStudent) return;
    const num = Number(amount);
    if (!num || num <= 0) return;

    setSubmitting(true);
    setError('');
    try {
      const res = await lanRequest<{ receipt: ReceiptResult }>('/api/lan/finance/pay', {
        method: 'POST',
        body: JSON.stringify({
          eleveId: selectedStudent.id,
          invoiceId: selectedStudent.openInvoiceId,
          montant: num,
          devise: currency,
          methode: method,
        }),
      });
      setLastReceipt(res.receipt);
      setSelectedStudent(null);
      setAmount('');
      await load(query);
    } catch (err: any) {
      setError(err?.message || 'Échec de l’encaissement.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="p-4 pb-24 max-w-3xl mx-auto space-y-4">
      {/* Carte Caisse du jour */}
      <div className="p-4 rounded-2xl bg-indigo-600 text-white shadow-lg shadow-indigo-600/20 flex items-center justify-between">
        <div>
          <p className="text-[11px] uppercase tracking-wider text-indigo-100 font-semibold">
            Encaissements du jour
          </p>
          <p className="text-2xl font-black mt-0.5">{fmt(data?.todayTotal || 0)}</p>
          <p className="text-xs text-indigo-100 mt-0.5">
            {data?.todayCount || 0} reçu(s) · Taux : 1 USD = {rate.toLocaleString('fr-FR')} CDF
          </p>
        </div>
        <button
          type="button"
          onClick={() => load(query)}
          className="p-2.5 rounded-xl bg-white/15 hover:bg-white/25 transition"
          aria-label="Actualiser"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-semibold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {lastReceipt && (
        <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 space-y-1.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300 font-bold text-xs">
              <CheckCircle2 className="w-4 h-4" />
              <span>Paiement enregistré — {lastReceipt.recuNumero}</span>
            </div>
            <button type="button" onClick={() => setLastReceipt(null)} className="text-emerald-600">
              <X className="w-4 h-4" />
            </button>
          </div>
          <p className="text-xs text-slate-700 dark:text-slate-200">
            <strong>{lastReceipt.eleveNom}</strong> · {lastReceipt.montantSaisi} {lastReceipt.deviseSaisie} ({lastReceipt.methode})
          </p>
        </div>
      )}

      {activeSection === 'collect' ? (
        <>
          {/* Recherche rapide élève */}
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Rechercher élève (nom, matricule, classe)..."
              className="w-full pl-10 pr-4 py-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          {/* Liste des élèves & soldes */}
          <div className="space-y-2.5">
            {(data?.students || []).map((st) => (
              <div
                key={st.id}
                className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-900 dark:text-white truncate">{st.nomComplet}</p>
                  <p className="text-[11px] text-slate-500 truncate">
                    {st.classe} · {st.matricule || 'Sans matricule'}
                  </p>
                  <div className="flex items-center gap-2 mt-1 text-[11px]">
                    <span className="text-emerald-600 font-semibold">Payé : {fmt(st.totalPaye)}</span>
                    <span className="text-slate-300">·</span>
                    <span className={st.solde > 0 ? 'text-amber-600 font-bold' : 'text-emerald-600 font-bold'}>
                      {st.solde > 0 ? `Reste : ${fmt(st.solde)}` : 'Soldé'}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setSelectedStudent(st);
                    setAmount(st.solde > 0 ? String(st.solde) : '');
                    setCurrency('USD');
                  }}
                  className="px-3.5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shrink-0 flex items-center gap-1.5 active:scale-95 transition"
                >
                  <CreditCard className="w-3.5 h-3.5" />
                  <span>Encaisser</span>
                </button>
              </div>
            ))}
          </div>
        </>
      ) : (
        /* Historique des encaissements du jour */
        <div className="space-y-2.5">
          {(data?.todayPayments || []).length === 0 ? (
            <div className="p-8 text-center rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm text-slate-500">
              Aucun encaissement enregistré aujourd'hui.
            </div>
          ) : (
            (data?.todayPayments || []).map((p) => (
              <div
                key={p.id}
                className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950 text-emerald-600 flex items-center justify-center shrink-0">
                    <Receipt className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                      {p.eleveNom || p.recuNumero || 'Paiement'}
                    </p>
                    <p className="text-[11px] text-slate-500 truncate">
                      {p.recuNumero} · {p.methode} · {p.encaissePar}
                    </p>
                  </div>
                </div>
                <span className="text-sm font-black text-emerald-600 shrink-0">{fmt(p.montant)}</span>
              </div>
            ))
          )}
        </div>
      )}

      {/* MODALE / BOTTOM SHEET D'ENCAISSEMENT */}
      {selectedStudent && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={handlePay}
            className="w-full sm:max-w-md bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl p-5 space-y-4 shadow-2xl safe-bottom"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-black text-slate-900 dark:text-white">Encaisser un paiement</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {selectedStudent.nomComplet} · {selectedStudent.classe}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedStudent(null)}
                className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {(['USD', 'CDF'] as const).map((cur) => (
                <button
                  key={cur}
                  type="button"
                  onClick={() => setCurrency(cur)}
                  className={`py-2.5 rounded-xl text-xs font-black border transition ${
                    currency === cur
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  Devise : {cur}
                </button>
              ))}
            </div>

            <div>
              <label className="text-xs font-bold text-slate-600 dark:text-slate-300">
                Montant reçu ({currency})
              </label>
              <input
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0.01"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder={currency === 'USD' ? 'Ex: 50' : 'Ex: 142500'}
                className="mt-1 w-full px-4 py-3 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-lg font-black text-slate-900 dark:text-white"
              />
              {convertedPreview && (
                <p className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 mt-1">
                  {convertedPreview}
                </p>
              )}
            </div>

            <div className="grid grid-cols-3 gap-2">
              {(['CASH', 'MOBILE_MONEY', 'BANQUE'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMethod(m)}
                  className={`py-2 rounded-xl text-[11px] font-bold border ${
                    method === m
                      ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-transparent'
                      : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {m === 'CASH' ? 'Espèces' : m === 'MOBILE_MONEY' ? 'Mobile Money' : 'Banque'}
                </button>
              ))}
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <Wallet className="w-4 h-4" />
              <span>{submitting ? 'Enregistrement...' : 'Valider le paiement'}</span>
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
