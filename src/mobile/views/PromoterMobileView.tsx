import React, { useEffect, useState, useCallback } from 'react';
import {
  Users,
  Wallet,
  TrendingUp,
  CheckCircle2,
  XCircle,
  Clock,
  RefreshCw,
  ShieldAlert,
  Activity,
  Layers,
} from 'lucide-react';
import { lanRequest } from '../lanClient';

interface PromoterData {
  school: { schoolName: string; devise: string; activeSchoolYear: { id: string; nom: string } | null };
  kpis: {
    totalStudents: number;
    boys: number;
    girls: number;
    totalClasses: number;
    totalExpected: number;
    totalCollected: number;
    totalRemaining: number;
    recoveryRate: number;
    unpaidInvoices: number;
    todayRevenue: number;
    monthRevenue: number;
    monthExpenses: number;
    attendanceRate: number | null;
    todayPresenceCount: number;
  };
  cycleBreakdown: Array<{
    cycle: string;
    eleves: number;
    attendu: number;
    encaisse: number;
    reste: number;
  }>;
  pendingUnlockRequests: Array<{
    id: string;
    classeNom?: string;
    matiereNom?: string;
    teacherNom?: string;
    motif?: string;
    proposedChanges?: Array<{
      coteId: string;
      periodCode: string;
      eleveNom: string;
      oldScore: number;
      newScore: number;
      maxScore: number;
    }>;
    studentName?: string;
    subjectName?: string;
    requestedBy?: string;
    currentScore?: number;
    draftScore?: number;
    reason?: string;
    createdAt?: string;
  }>;
  recentAudit: Array<{
    id: string;
    user_nom: string;
    user_role: string;
    action: string;
    module: string;
    created_at: string;
  }>;
}

interface Props {
  activeSection: 'overview' | 'cycles' | 'approvals' | 'audit';
}

export const PromoterMobileView: React.FC<Props> = ({ activeSection }) => {
  const [data, setData] = useState<PromoterData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [processingId, setProcessingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await lanRequest<PromoterData>('/api/lan/promoter/dashboard');
      setData(res);
    } catch (e: any) {
      setError(e?.message || 'Impossible de charger les indicateurs.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleDecision = async (requestId: string, decision: 'APPROVED' | 'REJECTED') => {
    setProcessingId(requestId);
    try {
      await lanRequest('/api/lan/promoter/unlock-decision', {
        method: 'POST',
        body: JSON.stringify({ requestId, decision }),
      });
      await load();
    } catch (e: any) {
      setError(e?.message || 'Erreur lors de la validation.');
    } finally {
      setProcessingId(null);
    }
  };

  if (loading && !data) {
    return (
      <div className="p-6 flex flex-col items-center justify-center gap-3 text-slate-500">
        <RefreshCw className="w-6 h-6 animate-spin text-indigo-600" />
        <span className="text-sm font-medium">Chargement du tableau de bord...</span>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="p-4">
        <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-sm space-y-2">
          <p className="font-semibold">{error}</p>
          <button
            type="button"
            onClick={load}
            className="px-3 py-1.5 rounded-xl bg-rose-600 text-white text-xs font-bold"
          >
            Réessayer
          </button>
        </div>
      </div>
    );
  }

  if (!data) return null;

  const dev = data.school.devise || 'USD';
  const fmt = (v: number) => `${v.toLocaleString('fr-FR', { maximumFractionDigits: 2 })} ${dev}`;

  return (
    <div className="p-4 pb-24 max-w-4xl mx-auto space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            {activeSection === 'overview' && 'Vue exécutive'}
            {activeSection === 'cycles' && 'Finances par cycle'}
            {activeSection === 'approvals' && 'Approbations en attente'}
            {activeSection === 'audit' && 'Journal d’audit récent'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {data.school.activeSchoolYear?.nom || 'Année scolaire active'}
          </p>
        </div>
        <button
          type="button"
          onClick={load}
          className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 active:scale-95 transition"
          aria-label="Actualiser"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* SECTION 1 : VUE EXÉCUTIVE */}
      {activeSection === 'overview' && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm">
              <div className="flex items-center justify-between text-indigo-600 dark:text-indigo-400 mb-1.5">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Effectif</span>
                <Users className="w-4 h-4" />
              </div>
              <p className="text-2xl font-black text-slate-900 dark:text-white">{data.kpis.totalStudents}</p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {data.kpis.girls} F · {data.kpis.boys} G · {data.kpis.totalClasses} cl.
              </p>
            </div>

            <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm">
              <div className="flex items-center justify-between text-emerald-600 dark:text-emerald-400 mb-1.5">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Recouvrement</span>
                <TrendingUp className="w-4 h-4" />
              </div>
              <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400">{data.kpis.recoveryRate}%</p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {data.kpis.unpaidInvoices} dossiers ouverts
              </p>
            </div>

            <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm">
              <div className="flex items-center justify-between text-amber-600 dark:text-amber-400 mb-1.5">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Caisse du jour</span>
                <Wallet className="w-4 h-4" />
              </div>
              <p className="text-lg font-black text-slate-900 dark:text-white truncate">{fmt(data.kpis.todayRevenue)}</p>
              <p className="text-[11px] text-slate-500 mt-0.5 truncate">Mois : {fmt(data.kpis.monthRevenue)}</p>
            </div>

            <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm">
              <div className="flex items-center justify-between text-sky-600 dark:text-sky-400 mb-1.5">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Assiduité</span>
                <Activity className="w-4 h-4" />
              </div>
              <p className="text-2xl font-black text-slate-900 dark:text-white">
                {data.kpis.attendanceRate !== null ? `${data.kpis.attendanceRate}%` : '—'}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {data.kpis.todayPresenceCount} pointages aujourd'hui
              </p>
            </div>
          </div>

          {/* Synthèse trésorerie */}
          <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Trésorerie Globale</span>
              <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400">{data.kpis.recoveryRate}% encaissé</span>
            </div>
            <div className="w-full h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full rounded-full bg-indigo-600 transition-all"
                style={{ width: `${Math.min(100, data.kpis.recoveryRate)}%` }}
              />
            </div>
            <div className="grid grid-cols-3 gap-2 pt-1 text-center">
              <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                <p className="text-[10px] font-semibold text-slate-500">Attendu</p>
                <p className="text-xs font-black text-slate-800 dark:text-slate-100 mt-0.5">{fmt(data.kpis.totalExpected)}</p>
              </div>
              <div className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40">
                <p className="text-[10px] font-semibold text-emerald-600">Encaissé</p>
                <p className="text-xs font-black text-emerald-700 dark:text-emerald-300 mt-0.5">{fmt(data.kpis.totalCollected)}</p>
              </div>
              <div className="p-2 rounded-xl bg-amber-50 dark:bg-amber-950/40">
                <p className="text-[10px] font-semibold text-amber-600">Solde dû</p>
                <p className="text-xs font-black text-amber-700 dark:text-amber-300 mt-0.5">{fmt(data.kpis.totalRemaining)}</p>
              </div>
            </div>
          </div>

          {/* Alerte approbations en attente */}
          {data.pendingUnlockRequests.length > 0 && (
            <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0" />
                <div>
                  <p className="text-xs font-bold text-amber-900 dark:text-amber-200">
                    {data.pendingUnlockRequests.length} demande(s) de modification de cote en attente
                  </p>
                  <p className="text-[11px] text-amber-700 dark:text-amber-300">
                    Ouvrez l'onglet Approbations pour valider ou rejeter.
                  </p>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* SECTION 2 : VENTILATION PAR CYCLE */}
      {activeSection === 'cycles' && (
        <div className="space-y-3">
          {data.cycleBreakdown.length === 0 ? (
            <div className="p-6 text-center text-sm text-slate-500 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
              Aucune donnée de cycle disponible.
            </div>
          ) : (
            data.cycleBreakdown.map((c) => {
              const rate = c.attendu > 0 ? Math.round((c.encaisse / c.attendu) * 100) : 0;
              return (
                <div
                  key={c.cycle}
                  className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-2.5"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Layers className="w-4 h-4 text-indigo-600" />
                      <span className="text-sm font-bold text-slate-900 dark:text-white">{c.cycle}</span>
                    </div>
                    <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300">
                      {c.eleves} élèves · {rate}%
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div className="h-full rounded-full bg-indigo-600" style={{ width: `${Math.min(100, rate)}%` }} />
                  </div>
                  <div className="flex justify-between text-xs text-slate-600 dark:text-slate-400">
                    <span>Encaissé : <strong className="text-emerald-600">{fmt(c.encaisse)}</strong></span>
                    <span>Reste : <strong className="text-amber-600">{fmt(c.reste)}</strong></span>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* SECTION 3 : APPROBATIONS DE MODIFICATION DE COTES */}
      {activeSection === 'approvals' && (
        <div className="space-y-3">
          {data.pendingUnlockRequests.length === 0 ? (
            <div className="p-8 text-center rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
              <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto" />
              <p className="text-sm font-bold text-slate-800 dark:text-white">Aucune demande en attente</p>
              <p className="text-xs text-slate-500">Toutes les demandes de modification de cotes ont été traitées.</p>
            </div>
          ) : (
            data.pendingUnlockRequests.map((req) => (
              <div
                key={req.id}
                className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold text-slate-900 dark:text-white">
                      {req.matiereNom || req.subjectName || 'Matière'}
                      {req.classeNom ? ` — ${req.classeNom}` : req.studentName ? ` — ${req.studentName}` : ''}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Demandé par {req.teacherNom || req.requestedBy || 'Enseignant'}
                    </p>
                  </div>
                  {!req.proposedChanges?.length && (
                    <span className="px-2 py-1 rounded-lg bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300 text-xs font-black">
                      {req.currentScore ?? '—'} → {req.draftScore ?? '—'}
                    </span>
                  )}
                </div>
                {req.proposedChanges && req.proposedChanges.length > 0 && (
                  <div className="space-y-1 bg-amber-50/70 dark:bg-amber-950/30 p-2.5 rounded-xl border border-amber-200/70 dark:border-amber-900">
                    {req.proposedChanges.map((ch, i) => (
                      <div key={`${ch.coteId}-${i}`} className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                          {ch.eleveNom} ({ch.periodCode})
                        </span>
                        <span className="font-black text-amber-700 dark:text-amber-300 shrink-0 ml-2">
                          {ch.oldScore} → {ch.newScore}/{ch.maxScore}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
                {(req.motif || req.reason) && (
                  <p className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/60 p-2.5 rounded-xl">
                    Motif : {req.motif || req.reason}
                  </p>
                )}
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={processingId === req.id}
                    onClick={() => handleDecision(req.id, 'APPROVED')}
                    className="py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Approuver</span>
                  </button>
                  <button
                    type="button"
                    disabled={processingId === req.id}
                    onClick={() => handleDecision(req.id, 'REJECTED')}
                    className="py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-50"
                  >
                    <XCircle className="w-4 h-4" />
                    <span>Rejeter</span>
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* SECTION 4 : JOURNAL D'AUDIT RÉCENT */}
      {activeSection === 'audit' && (
        <div className="space-y-2">
          {data.recentAudit.length === 0 ? (
            <div className="p-6 text-center text-sm text-slate-500 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
              Aucune activité récente enregistrée.
            </div>
          ) : (
            data.recentAudit.map((entry) => (
              <div
                key={entry.id}
                className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 flex items-start justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-black text-indigo-600 dark:text-indigo-400">{entry.action}</span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold">
                      {entry.module || 'SYSTÈME'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-700 dark:text-slate-200 font-medium mt-1 truncate">
                    {entry.user_nom} ({entry.user_role || 'Utilisateur'})
                  </p>
                </div>
                <span className="text-[10px] text-slate-400 shrink-0 flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  {String(entry.created_at || '').slice(11, 16) || String(entry.created_at || '').slice(0, 10)}
                </span>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};
