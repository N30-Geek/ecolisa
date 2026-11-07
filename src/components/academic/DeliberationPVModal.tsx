import React, { useRef } from 'react';
import { createPortal } from 'react-dom';
import { X, Printer, Download } from 'lucide-react';
import type { ClasseScolaire, Eleve } from '../../types';
import { useSchoolConfig } from '../../hooks/useSchoolConfig';
import { FLAG_RDC_BASE64 } from '../../assets/flagRDCData';
import { LOGO_EPST_RDC_BASE64 } from '../../assets/logoEPSTData';
import type { StudentDeliberationResult, ClassDeliberationStats } from '../../utils/deliberation';
import { getDecisionLabel } from '../../utils/deliberation';

interface DeliberationPVModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentClass?: ClasseScolaire | null;
  yearName?: string;
  results: StudentDeliberationResult[];
  stats: ClassDeliberationStats | null;
  presidentJury?: string;
  secretaireJury?: string;
  pvNumero?: string;
}

export const DeliberationPVModal: React.FC<DeliberationPVModalProps> = ({
  isOpen,
  onClose,
  currentClass,
  yearName,
  results,
  stats,
  presidentJury,
  secretaireJury,
  pvNumero,
}) => {
  const { config } = useSchoolConfig();
  const contentRef = useRef<HTMLDivElement>(null);

  const handlePrint = () => {
    if (!contentRef.current) return;
    const printWindow = window.open('', '_blank', 'width=950,height=1100');
    if (printWindow) {
      printWindow.document.write(`
        <html>
          <head>
            <meta charset="utf-8" />
            <title>PV Délibération ${currentClass?.nom || ''}</title>
            <style>
              @page { size: A4 portrait; margin: 10mm; }
              * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
              body { font-family: Arial, sans-serif; margin: 0; padding: 12px; color: #000; background: #fff; }
              table { width: 100%; border-collapse: collapse; margin-top: 16px; font-size: 11px; }
              th, td { border: 1px solid #333; padding: 6px; text-align: left; }
              th { background: #eee; }
              .header { text-align: center; margin-bottom: 18px; }
              .header h2 { margin: 0; font-size: 17px; }
              .stats { display: flex; flex-wrap: wrap; gap: 18px; margin: 14px 0; font-size: 11.5px; padding: 8px 12px; border: 1px solid #ccc; background: #f8fafc; }
              .signatures { margin-top: 36px; display: flex; justify-content: space-between; font-size: 11.5px; }
            </style>
          </head>
          <body>
            ${contentRef.current.innerHTML}
          </body>
        </html>
      `);
      printWindow.document.close();
      printWindow.focus();
      setTimeout(() => {
        printWindow.print();
        printWindow.close();
      }, 300);
      return;
    }

    const host = document.createElement('div');
    host.className = 'printable-document';
    host.appendChild(contentRef.current.cloneNode(true));
    document.body.appendChild(host);
    window.print();
    setTimeout(() => {
      if (document.body.contains(host)) document.body.removeChild(host);
    }, 500);
  };

  const handlePDF = async () => {
    if (!contentRef.current) return;
    try {
      const mod = await import('html2pdf.js');
      const html2pdf = (mod as any).default || mod;
      const opt = {
        margin: [6, 6, 6, 6],
        filename: `PV_Deliberation_${currentClass?.nom || 'Classe'}_${yearName || ''}.pdf`.replace(/\s+/g, '_'),
        image: { type: 'jpeg', quality: 0.98 },
        html2canvas: { scale: 2, useCORS: true },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
      };
      html2pdf().set(opt).from(contentRef.current).save();
    } catch (e) {
      console.error('html2pdf error', e);
    }
  };

  if (!isOpen) return null;

  const schoolName = config?.schoolName || 'Établissement Scolaire';
  const provinceEducative = (config as any)?.provinceEducative || config?.province || (config as any)?.ville || 'KINSHASA-MONT AMBA';
  const codeEPST = (config as any)?.codeEPST || (config as any)?.arreteMinisteriel || 'EPST/RDC/AGR-2025';
  const today = new Date().toLocaleDateString('fr-FR');

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4" style={{ background: 'rgba(0,0,0,0.7)' }}>
      <div className="w-full max-w-5xl max-h-[90vh] flex flex-col rounded-2xl shadow-2xl overflow-hidden" style={{ background: 'var(--bg-surface, #fff)' }}>
        <div className="flex items-center justify-between p-4 border-b" style={{ borderColor: 'var(--border)' }}>
          <h3 className="text-lg font-black" style={{ color: 'var(--text-primary)' }}>Procès-verbal officiel de délibération EPST</h3>
          <div className="flex items-center gap-2">
            <button
              onClick={handlePrint}
              className="px-3 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600 text-slate-800 dark:text-slate-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              title="Imprimer le PV"
            >
              <Printer className="w-4 h-4" />
              <span>Imprimer</span>
            </button>
            <button
              onClick={handlePDF}
              className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              title="Exporter en PDF"
            >
              <Download className="w-4 h-4" />
              <span>Exporter PDF</span>
            </button>
            <button onClick={onClose} className="p-2 rounded-lg hover:bg-slate-200/50 cursor-pointer">
              <X className="w-5 h-5" style={{ color: 'var(--text-muted)' }} />
            </button>
          </div>
        </div>

        <div className="p-4 overflow-y-auto flex-1 bg-slate-100 dark:bg-slate-950">
          <div ref={contentRef} className="bg-white text-black p-6 rounded-xl shadow-sm mx-auto" style={{ maxWidth: '210mm' }}>
            <div className="header">
              <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: '12px', borderBottom: '2px solid #000', paddingBottom: '10px' }}>
                <img src={FLAG_RDC_BASE64} alt="Drapeau RDC" style={{ height: '46px', width: 'auto' }} />
                <div style={{ textAlign: 'center', flex: 1, padding: '0 12px' }}>
                  <div className="text-[11px] font-black uppercase tracking-wide">République Démocratique du Congo</div>
                  <div className="text-[10.5px] font-bold uppercase">Ministère de l'Enseignement Primaire, Secondaire et Technique (EPST)</div>
                  <div className="text-[10.5px] font-semibold mt-0.5">Province Éducationnelle : <strong>{provinceEducative}</strong></div>
                  <div className="uppercase text-sm font-black mt-1">{schoolName}</div>
                  <div className="text-[10px] font-mono">Code / Arrêté EPST : <strong>{codeEPST}</strong></div>
                </div>
                <img src={LOGO_EPST_RDC_BASE64} alt="Logo EPST RDC" style={{ height: '52px', width: 'auto' }} />
              </div>
              <h2 className="mt-2 text-base font-black uppercase underline">
                Procès-verbal de Délibération {pvNumero ? `N° ${pvNumero}` : "de fin d'année"}
              </h2>
              <div className="text-xs mt-1.5 font-bold">Année scolaire : {yearName || '__________'}</div>
              <div className="text-xs">
                Classe : <strong>{currentClass?.nom || '__________'}</strong> — Titulaire : <strong>{currentClass?.professeurTitulaire || '__________'}</strong>
              </div>
              {(presidentJury || secretaireJury) && (
                <div className="text-xs mt-0.5">
                  Président du Jury : <strong>{presidentJury || 'Chef d’Établissement'}</strong> — Secrétaire du Jury : <strong>{secretaireJury || currentClass?.professeurTitulaire || 'Titulaire'}</strong>
                </div>
              )}
              <div className="text-xs mt-0.5">Date du conseil de classe : <strong>{today}</strong></div>
            </div>

            <div className="stats">
              {stats && (
                <>
                  <div>Inscrits : <strong>{stats.inscrits}</strong></div>
                  <div>Participants : <strong>{stats.participants}</strong></div>
                  <div>Admis : <strong>{stats.admis + stats.admisDistinction}</strong></div>
                  <div>Repêchage : <strong>{stats.repechage}</strong></div>
                  <div>Redoublement : <strong>{stats.redoublement}</strong></div>
                  <div>Exclusion : <strong>{stats.exclusion}</strong></div>
                  <div>Taux de réussite : <strong>{stats.tauxReussite}%</strong></div>
                </>
              )}
            </div>

            <table>
              <thead>
                <tr>
                  <th>N°</th>
                  <th>Matricule</th>
                  <th>Nom et prénom</th>
                  <th>Sexe</th>
                  <th>% Général</th>
                  <th>Mention</th>
                  <th>Décision du conseil</th>
                  <th>Observation</th>
                </tr>
              </thead>
              <tbody>
                {results.map((r) => (
                  <tr key={r.eleve.id}>
                    <td>{r.rank}</td>
                    <td>{r.eleve.registrationNumber}</td>
                    <td>{r.eleve.nom} {r.eleve.prenom} {r.eleve.postnom || ''}</td>
                    <td>{r.eleve.sexe}</td>
                    <td>{r.generalPercent.toFixed(1)}%</td>
                    <td>{r.mention.label}</td>
                    <td>{getDecisionLabel(r.decision)}</td>
                    <td>{r.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="signatures">
              <div>
                <div className="font-bold mb-6">Président du Conseil de Classe</div>
                <div className="w-32 border-b border-black h-6" />
              </div>
              <div>
                <div className="font-bold mb-6">Titulaire de Classe</div>
                <div className="w-32 border-b border-black h-6" />
              </div>
              <div>
                <div className="font-bold mb-6">Directeur des Études</div>
                <div className="w-32 border-b border-black h-6" />
              </div>
              <div>
                <div className="font-bold mb-6">Chef d'Établissement</div>
                <div className="w-32 border-b border-black h-6" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
