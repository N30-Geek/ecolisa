import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Printer, Download, FileText, Loader2, CheckCircle2 } from 'lucide-react';
import { LocalDatabaseService } from '../../services/localDatabase';
import type {
  AnneeScolaireConfig,
  ClasseScolaire,
  OptionConfig,
  SalleConfig,
} from '../../types';

export type SchoolYearPvType = 'PV_CLOTURE' | 'PV_OUVERTURE' | 'CALENDRIER_EPST' | 'TABLEAU_SALLES';

interface SchoolYearPvModalProps {
  isOpen: boolean;
  docType: SchoolYearPvType | null;
  onClose: () => void;
  year: AnneeScolaireConfig;
  schoolName: string;
  schoolProvince?: string;
  schoolAddress?: string;
  studentsCount: number;
  classes: ClasseScolaire[];
  options: OptionConfig[];
  salles: SalleConfig[];
  financialSummary: {
    totalFacture: number;
    totalEncaisse: number;
    tauxRecouvrement: number;
    currency: string;
  };
}

const DOC_META: Record<SchoolYearPvType, { title: string; refPrefix: string; subtitle: string }> = {
  PV_CLOTURE: {
    title: "PROCÈS-VERBAL OFFICIEL DE CLÔTURE D'ANNÉE SCOLAIRE",
    refPrefix: 'PV-CLOT',
    subtitle: 'Bilan pédagogique, administratif, infrastructurel et financier de fin d’exercice',
  },
  PV_OUVERTURE: {
    title: "PROCÈS-VERBAL D'OUVERTURE & STRUCTURATION EPST",
    refPrefix: 'PV-OUV',
    subtitle: 'Arrêté des cycles organisés, options agréées, classes et capacités d’accueil',
  },
  CALENDRIER_EPST: {
    title: 'CALENDRIER OFFICIEL DES SEMESTRES & PÉRIODES',
    refPrefix: 'CAL-EPST',
    subtitle: 'Découpage chronologique des périodes d’évaluation et sessions d’examens',
  },
  TABLEAU_SALLES: {
    title: 'TABLEAU RÉCAPITULATIF DES LOCAUX PHYSIQUES',
    refPrefix: 'LOC-EPST',
    subtitle: 'Inventaire des salles d’études, capacités d’accueil et répartition par cycle',
  },
};

export const SchoolYearPvModal: React.FC<SchoolYearPvModalProps> = ({
  isOpen,
  docType,
  onClose,
  year,
  schoolName,
  schoolProvince,
  schoolAddress,
  studentsCount,
  classes,
  options,
  salles,
  financialSummary,
}) => {
  const [exporting, setExporting] = useState(false);
  const [exportDone, setExportDone] = useState(false);

  if (!isOpen || !docType) return null;

  const meta = DOC_META[docType];
  const todayFr = new Date().toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' });
  const refCode = `${meta.refPrefix}-${String(year.nom || 'ANNEE').replace(/[^0-9A-Za-z]/g, '')}`;
  const cycles = Array.isArray(year.cycles) ? year.cycles : [];
  const semestres = Array.isArray(year.semestres) ? year.semestres : [];
  const periodes = Array.isArray(year.periodes) ? year.periodes : [];
  const totalCapacity = salles.reduce((sum, s) => sum + (Number(s?.capacite) || 0), 0);

  const logAudit = async (action: 'EXPORT' | 'IMPRESSION') => {
    try {
      const curUser = LocalDatabaseService.getCurrentUser();
      await LocalDatabaseService.addAuditEntry({
        userId: curUser?.id,
        userNom: curUser?.nom || 'Direction',
        userRole: curUser?.role,
        action,
        module: 'ACADEMIQUE',
        entite: meta.title,
        entiteId: year.id,
        details: { annee: year.nom, reference: refCode, docType },
      });
    } catch {
      // non bloquant
    }
  };

  const handleDownloadPdf = async () => {
    setExporting(true);
    setExportDone(false);
    try {
      const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([
        import('jspdf'),
        import('jspdf-autotable'),
      ]);
      const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      const pageWidth = doc.internal.pageSize.getWidth();

      // En-tête officiel RDC / EPST
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(71, 85, 105);
      doc.text('RÉPUBLIQUE DÉMOCRATIQUE DU CONGO — MINISTÈRE DE L’EPST', pageWidth / 2, 14, { align: 'center' });

      doc.setFontSize(13);
      doc.setTextColor(15, 23, 42);
      doc.text(schoolName || 'ÉTABLISSEMENT SCOLAIRE', pageWidth / 2, 21, { align: 'center' });

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(100, 116, 139);
      doc.text(
        [schoolProvince, schoolAddress].filter(Boolean).join(' · ') || `Année Scolaire ${year.nom}`,
        pageWidth / 2,
        26,
        { align: 'center' }
      );

      doc.setDrawColor(79, 70, 229);
      doc.setLineWidth(0.6);
      doc.line(14, 30, pageWidth - 14, 30);

      // Titre du PV
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12);
      doc.setTextColor(30, 41, 59);
      doc.text(meta.title, pageWidth / 2, 38, { align: 'center' });

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(71, 85, 105);
      doc.text(`Année Scolaire : ${year.nom}   |   Réf : ${refCode}   |   Édité le ${todayFr}`, pageWidth / 2, 44, { align: 'center' });

      let cursorY = 51;

      if (docType === 'PV_CLOTURE' || docType === 'PV_OUVERTURE') {
        autoTable(doc, {
          startY: cursorY,
          head: [['Indicateur Institutionnel', 'Valeur Constatée']],
          body: [
            ['Année Scolaire', `${year.nom} (${year.debut} au ${year.fin})`],
            ['Statut Officiel', year.statut === 'EN_COURS' ? 'EN COURS' : year.statut === 'CLOTUREE' ? 'CLÔTURÉE' : 'PLANIFIÉE'],
            ['Effectif Total Inscrit', `${studentsCount} élève(s)`],
            ['Cycles Organisés', cycles.map(c => c.nom).join(', ') || 'Aucun'],
            ['Options & Filières', `${options.length} option(s)`],
            ['Classes Ouvertes', `${classes.length} classe(s)`],
            ['Locaux Physiques', `${salles.length} salle(s) — Capacité totale : ${totalCapacity} places`],
            ...(docType === 'PV_CLOTURE'
              ? [
                  ['Recouvrement Financier', `${financialSummary.tauxRecouvrement.toFixed(1)} % (${financialSummary.totalEncaisse.toLocaleString('fr-FR')} / ${financialSummary.totalFacture.toLocaleString('fr-FR')} ${financialSummary.currency})`],
                ]
              : []),
          ],
          styles: { fontSize: 8.5, cellPadding: 2.5 },
          headStyles: { fillColor: [30, 41, 59], textColor: 255, fontStyle: 'bold' },
          alternateRowStyles: { fillColor: [248, 250, 252] },
          margin: { left: 14, right: 14 },
        });
        cursorY = ((doc as any).lastAutoTable?.finalY || cursorY + 40) + 8;

        if (options.length > 0) {
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(9.5);
          doc.setTextColor(30, 41, 59);
          doc.text('Options & Filières Organisées', 14, cursorY);
          autoTable(doc, {
            startY: cursorY + 3,
            head: [['Code', 'Intitulé de l’Option', 'Cycle']],
            body: options.map(o => [o.code, o.nom, o.cycleCode]),
            styles: { fontSize: 8, cellPadding: 2 },
            headStyles: { fillColor: [79, 70, 229], textColor: 255 },
            margin: { left: 14, right: 14 },
          });
          cursorY = ((doc as any).lastAutoTable?.finalY || cursorY + 30) + 10;
        }
      } else if (docType === 'CALENDRIER_EPST') {
        autoTable(doc, {
          startY: cursorY,
          head: [['Semestre', 'Statut', 'Date de Clôture']],
          body: semestres.map(s => [s.nom, s.statut, s.fin]),
          styles: { fontSize: 8.5, cellPadding: 2.5 },
          headStyles: { fillColor: [30, 41, 59], textColor: 255 },
          margin: { left: 14, right: 14 },
        });
        cursorY = ((doc as any).lastAutoTable?.finalY || cursorY + 25) + 8;

        autoTable(doc, {
          startY: cursorY,
          head: [['Période / Session', 'Type', 'Début', 'Fin']],
          body: periodes.map(p => [p.nom, p.type === 'EXAM' ? 'Session Examens' : 'Période de Cours', p.debut, p.fin]),
          styles: { fontSize: 8.5, cellPadding: 2.5 },
          headStyles: { fillColor: [79, 70, 229], textColor: 255 },
          margin: { left: 14, right: 14 },
        });
        cursorY = ((doc as any).lastAutoTable?.finalY || cursorY + 35) + 10;
      } else if (docType === 'TABLEAU_SALLES') {
        autoTable(doc, {
          startY: cursorY,
          head: [['Code', 'Désignation de la Salle', 'Cycle', 'Capacité', 'Statut']],
          body: salles.length > 0
            ? salles.map(s => [s.codeSalle, s.nomSalle, s.cycleCode, `${s.capacite} places`, s.statut || 'DISPONIBLE'])
            : [['—', 'Aucune salle enregistrée', '—', '0', '—']],
          styles: { fontSize: 8.5, cellPadding: 2.5 },
          headStyles: { fillColor: [30, 41, 59], textColor: 255 },
          margin: { left: 14, right: 14 },
        });
        cursorY = ((doc as any).lastAutoTable?.finalY || cursorY + 35) + 10;
      }

      // Zone de signatures
      const sigY = Math.min(262, Math.max(cursorY + 8, 225));
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(30, 41, 59);
      doc.text('Le Secrétaire Administratif', 24, sigY);
      doc.text('Le Directeur / Préfet des Études', pageWidth / 2, sigY, { align: 'center' });
      doc.text('Le Promoteur / Comité de Gestion', pageWidth - 24, sigY, { align: 'right' });

      doc.setFont('helvetica', 'italic');
      doc.setFontSize(7.5);
      doc.setTextColor(148, 163, 184);
      doc.text(`Document officiel généré par Ecolisa ERP — ${refCode}`, pageWidth / 2, 288, { align: 'center' });

      doc.save(`${refCode}.pdf`);
      await logAudit('EXPORT');
      setExportDone(true);
      setTimeout(() => setExportDone(false), 2500);
    } catch (err) {
      console.error('Erreur export PDF PV :', err);
    } finally {
      setExporting(false);
    }
  };

  const handlePrint = async () => {
    const contentEl = document.getElementById('school-year-pv-printable');
    if (!contentEl) {
      window.print();
      return;
    }
    const win = window.open('', '_blank', 'width=900,height=1100');
    if (!win) {
      window.print();
      return;
    }
    win.document.write(`<!doctype html>
      <html lang="fr">
        <head>
          <meta charset="utf-8" />
          <title>${meta.title} — ${year.nom}</title>
          <style>
            @page { size: A4 portrait; margin: 14mm; }
            body { font-family: 'Segoe UI', Arial, sans-serif; color: #0f172a; margin: 0; padding: 0; font-size: 12px; }
            table { width: 100%; border-collapse: collapse; margin-top: 10px; }
            th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; }
            th { background: #f1f5f9; font-weight: 700; text-transform: uppercase; font-size: 10px; }
            .pv-header { text-align: center; border-bottom: 2px solid #4f46e5; padding-bottom: 10px; margin-bottom: 14px; }
            .pv-title { font-size: 15px; font-weight: 800; margin: 8px 0 4px; text-align: center; }
            .pv-meta { font-size: 11px; color: #475569; text-align: center; margin-bottom: 14px; }
            .pv-sigs { display: flex; justify-content: space-between; margin-top: 44px; font-weight: 700; font-size: 11px; }
          </style>
        </head>
        <body>${contentEl.innerHTML}</body>
      </html>`);
    win.document.close();
    win.focus();
    setTimeout(() => {
      win.print();
      win.close();
    }, 250);
    await logAudit('IMPRESSION');
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[10050] bg-slate-950/70 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5 overflow-y-auto animate-fade-in"
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div
        className="w-full max-w-4xl max-h-[92vh] flex flex-col border shadow-2xl overflow-hidden animate-scale-in"
        style={{
          background: 'var(--bg-surface)',
          borderColor: 'var(--border)',
          borderRadius: 'var(--radius-lg, 12px)',
        }}
      >
        {/* Top bar */}
        <div
          className="flex items-center justify-between gap-3 px-5 py-3.5 border-b shrink-0 flex-wrap"
          style={{ borderColor: 'var(--border)', background: 'var(--bg-sunken)' }}
        >
          <div className="flex items-center gap-2.5">
            <FileText className="w-5 h-5 text-indigo-600" />
            <div>
              <h3 className="text-xs font-black uppercase tracking-wide" style={{ color: 'var(--text-primary)' }}>
                {meta.title}
              </h3>
              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Référence {refCode} · Année {year.nom}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button type="button" onClick={handlePrint} className="btn-secondary">
              <Printer className="w-3.5 h-3.5" />
              <span>Imprimer</span>
            </button>
            <button type="button" onClick={handleDownloadPdf} disabled={exporting} className="btn-primary">
              {exporting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : exportDone ? (
                <CheckCircle2 className="w-3.5 h-3.5" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              <span>{exportDone ? 'PDF téléchargé' : 'Exporter PDF'}</span>
            </button>
            <button type="button" onClick={onClose} className="btn-secondary !p-2" title="Fermer">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Aperçu A4 */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-7" style={{ background: 'var(--bg-sunken)' }}>
          <div
            id="school-year-pv-printable"
            className="mx-auto max-w-[760px] bg-white text-slate-900 p-8 shadow-md border border-slate-200 space-y-5"
          >
            <div className="pv-header text-center border-b-2 border-indigo-600 pb-3">
              <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500">
                République Démocratique du Congo — Ministère de l’EPST
              </p>
              <h1 className="text-lg font-black tracking-tight text-slate-900 mt-1">
                {schoolName || 'ÉTABLISSEMENT SCOLAIRE'}
              </h1>
              {(schoolProvince || schoolAddress) && (
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {[schoolProvince, schoolAddress].filter(Boolean).join(' · ')}
                </p>
              )}
            </div>

            <div className="text-center space-y-1">
              <h2 className="pv-title text-sm font-black uppercase tracking-wide text-slate-900">
                {meta.title}
              </h2>
              <p className="pv-meta text-[11px] text-slate-500">
                Année Scolaire <strong>{year.nom}</strong> ({year.debut} au {year.fin}) · Réf. <code>{refCode}</code> · Fait le {todayFr}
              </p>
            </div>

            {(docType === 'PV_CLOTURE' || docType === 'PV_OUVERTURE') && (
              <>
                <p className="text-xs leading-relaxed text-slate-700">
                  {docType === 'PV_CLOTURE'
                    ? `En date du ${todayFr}, la Direction de l’établissement « ${schoolName} » dresse le présent procès-verbal constatant la clôture officielle des activités pédagogiques, administratives et financières de l’année scolaire ${year.nom}.`
                    : `En date du ${todayFr}, la Direction de l’établissement « ${schoolName} » arrête la structuration officielle des cycles, options, classes et capacités d’accueil pour l’année scolaire ${year.nom}.`}
                </p>

                <table className="w-full text-xs border-collapse border border-slate-300">
                  <thead>
                    <tr className="bg-slate-100 text-[10px] uppercase tracking-wider text-slate-600">
                      <th className="border border-slate-300 px-3 py-2 text-left">Indicateur Institutionnel</th>
                      <th className="border border-slate-300 px-3 py-2 text-left">Valeur Officielle</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="border border-slate-300 px-3 py-1.5 font-semibold">Statut de l'année</td>
                      <td className="border border-slate-300 px-3 py-1.5 font-bold">{year.statut}</td>
                    </tr>
                    <tr>
                      <td className="border border-slate-300 px-3 py-1.5 font-semibold">Effectif total inscrit</td>
                      <td className="border border-slate-300 px-3 py-1.5">{studentsCount} élève(s)</td>
                    </tr>
                    <tr>
                      <td className="border border-slate-300 px-3 py-1.5 font-semibold">Cycles activés ({cycles.length})</td>
                      <td className="border border-slate-300 px-3 py-1.5">{cycles.map(c => c.nom).join(', ') || 'Aucun'}</td>
                    </tr>
                    <tr>
                      <td className="border border-slate-300 px-3 py-1.5 font-semibold">Options & filières</td>
                      <td className="border border-slate-300 px-3 py-1.5">{options.length} option(s)</td>
                    </tr>
                    <tr>
                      <td className="border border-slate-300 px-3 py-1.5 font-semibold">Classes configurées</td>
                      <td className="border border-slate-300 px-3 py-1.5">{classes.length} classe(s)</td>
                    </tr>
                    <tr>
                      <td className="border border-slate-300 px-3 py-1.5 font-semibold">Salles physiques</td>
                      <td className="border border-slate-300 px-3 py-1.5">{salles.length} salle(s) ({totalCapacity} places)</td>
                    </tr>
                    {docType === 'PV_CLOTURE' && (
                      <tr>
                        <td className="border border-slate-300 px-3 py-1.5 font-semibold">Bilan financier (Recouvrement)</td>
                        <td className="border border-slate-300 px-3 py-1.5 font-bold">
                          {financialSummary.tauxRecouvrement.toFixed(1)} % — {financialSummary.totalEncaisse.toLocaleString('fr-FR')} / {financialSummary.totalFacture.toLocaleString('fr-FR')} {financialSummary.currency}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>

                {options.length > 0 && (
                  <div className="space-y-1.5">
                    <h4 className="text-[11px] font-black uppercase tracking-wider text-slate-700">
                      Détail des Options & Filières ({options.length})
                    </h4>
                    <table className="w-full text-xs border-collapse border border-slate-300">
                      <thead>
                        <tr className="bg-slate-100 text-[10px] uppercase text-slate-600">
                          <th className="border border-slate-300 px-2.5 py-1.5 text-left">Code</th>
                          <th className="border border-slate-300 px-2.5 py-1.5 text-left">Option</th>
                          <th className="border border-slate-300 px-2.5 py-1.5 text-left">Cycle</th>
                        </tr>
                      </thead>
                      <tbody>
                        {options.map((o, idx) => (
                          <tr key={o.id || o.code || idx}>
                            <td className="border border-slate-300 px-2.5 py-1 font-mono font-bold">{o.code}</td>
                            <td className="border border-slate-300 px-2.5 py-1">{o.nom}</td>
                            <td className="border border-slate-300 px-2.5 py-1">{o.cycleCode}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </>
            )}

            {docType === 'CALENDRIER_EPST' && (
              <div className="space-y-4">
                <div>
                  <h4 className="text-[11px] font-black uppercase tracking-wider text-slate-700 mb-1.5">Semestres</h4>
                  <table className="w-full text-xs border-collapse border border-slate-300">
                    <thead>
                      <tr className="bg-slate-100 text-[10px] uppercase text-slate-600">
                        <th className="border border-slate-300 px-3 py-1.5 text-left">Semestre</th>
                        <th className="border border-slate-300 px-3 py-1.5 text-left">Statut</th>
                        <th className="border border-slate-300 px-3 py-1.5 text-left">Date de clôture</th>
                      </tr>
                    </thead>
                    <tbody>
                      {semestres.map((s, idx) => (
                        <tr key={s.id || idx}>
                          <td className="border border-slate-300 px-3 py-1.5 font-semibold">{s.nom}</td>
                          <td className="border border-slate-300 px-3 py-1.5">{s.statut}</td>
                          <td className="border border-slate-300 px-3 py-1.5 font-mono">{s.fin}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div>
                  <h4 className="text-[11px] font-black uppercase tracking-wider text-slate-700 mb-1.5">Périodes & Examens</h4>
                  <table className="w-full text-xs border-collapse border border-slate-300">
                    <thead>
                      <tr className="bg-slate-100 text-[10px] uppercase text-slate-600">
                        <th className="border border-slate-300 px-3 py-1.5 text-left">Intitulé</th>
                        <th className="border border-slate-300 px-3 py-1.5 text-left">Type</th>
                        <th className="border border-slate-300 px-3 py-1.5 text-left">Début</th>
                        <th className="border border-slate-300 px-3 py-1.5 text-left">Fin</th>
                      </tr>
                    </thead>
                    <tbody>
                      {periodes.map((p, idx) => (
                        <tr key={p.id || idx}>
                          <td className="border border-slate-300 px-3 py-1.5 font-semibold">{p.nom}</td>
                          <td className="border border-slate-300 px-3 py-1.5">{p.type === 'EXAM' ? 'Session Examens' : 'Période'}</td>
                          <td className="border border-slate-300 px-3 py-1.5 font-mono">{p.debut}</td>
                          <td className="border border-slate-300 px-3 py-1.5 font-mono">{p.fin}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {docType === 'TABLEAU_SALLES' && (
              <table className="w-full text-xs border-collapse border border-slate-300">
                <thead>
                  <tr className="bg-slate-100 text-[10px] uppercase text-slate-600">
                    <th className="border border-slate-300 px-3 py-1.5 text-left">Code</th>
                    <th className="border border-slate-300 px-3 py-1.5 text-left">Salle</th>
                    <th className="border border-slate-300 px-3 py-1.5 text-left">Cycle</th>
                    <th className="border border-slate-300 px-3 py-1.5 text-right">Capacité</th>
                  </tr>
                </thead>
                <tbody>
                  {salles.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="border border-slate-300 px-3 py-4 text-center text-slate-400">
                        Aucune salle physique enregistrée.
                      </td>
                    </tr>
                  ) : (
                    salles.map((s, idx) => (
                      <tr key={s.id || s.codeSalle || idx}>
                        <td className="border border-slate-300 px-3 py-1.5 font-mono font-bold">{s.codeSalle}</td>
                        <td className="border border-slate-300 px-3 py-1.5">{s.nomSalle}</td>
                        <td className="border border-slate-300 px-3 py-1.5">{s.cycleCode}</td>
                        <td className="border border-slate-300 px-3 py-1.5 text-right font-bold">{s.capacite} places</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            )}

            {/* Signatures */}
            <div className="pv-sigs grid grid-cols-3 gap-4 pt-10 text-center text-[11px] font-bold text-slate-800">
              <div className="space-y-10">
                <p>Le Secrétaire Administratif</p>
                <div className="border-t border-slate-400 mx-4 pt-1 text-[10px] font-normal text-slate-500">Signature & Cachet</div>
              </div>
              <div className="space-y-10">
                <p>Le Directeur / Préfet des Études</p>
                <div className="border-t border-slate-400 mx-4 pt-1 text-[10px] font-normal text-slate-500">Signature & Cachet</div>
              </div>
              <div className="space-y-10">
                <p>Le Promoteur / COGES</p>
                <div className="border-t border-slate-400 mx-4 pt-1 text-[10px] font-normal text-slate-500">Visa & Approbation</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
