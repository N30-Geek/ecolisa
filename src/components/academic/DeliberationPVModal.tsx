import React from 'react';
import { FileCheck } from 'lucide-react';
import type { ClasseScolaire } from '../../types';
import { useSchoolConfig } from '../../hooks/useSchoolConfig';
import { FLAG_RDC_BASE64 } from '../../assets/flagRDCData';
import { LOGO_EPST_RDC_BASE64 } from '../../assets/logoEPSTData';
import type { StudentDeliberationResult, ClassDeliberationStats } from '../../utils/deliberation';
import { getDecisionLabel } from '../../utils/deliberation';
import { DocumentViewerModal } from '../common/DocumentViewerModal';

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

  if (!isOpen) return null;

  const schoolName = config?.schoolName || 'COMPLEXE SCOLAIRE ZELDA TECH';
  const provinceEducative = (config as any)?.provinceEducative || config?.province || 'KINSHASA - MONT AMBA';
  const codeEPST = (config as any)?.codeEPST || (config as any)?.arreteMinisteriel || 'EPST/RDC/AGR-2025';
  const today = new Date().toLocaleDateString('fr-FR');

  return (
    <DocumentViewerModal
      isOpen={isOpen}
      onClose={onClose}
      title="Procès-Verbal Officiel de Délibération EPST RDC"
      subtitle={`Classe : ${currentClass?.nom || '—'} · Année : ${yearName || '—'} · ${results.length} élèves évalués`}
      badge="EPST RDC"
      icon={FileCheck}
      defaultOrientation="landscape"
      allowOrientationChange={true}
      paperFormat="a4"
      documentTitleForExport={`PV_Deliberation_${currentClass?.nom || 'Classe'}_${yearName || ''}`}
    >
      {() => (
        <div
          className="p-8 w-full"
          style={{
            fontFamily: '"Times New Roman", Times, Georgia, serif',
            boxSizing: 'border-box',
            color: '#000',
          }}
        >
          <div className="header">
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: '8px', borderBottom: '2px solid #000', paddingBottom: '6px' }}>
                  <img src={FLAG_RDC_BASE64} alt="Drapeau RDC" style={{ height: '44px', width: 'auto', border: '0.5px solid #000' }} />
                  <div style={{ textAlign: 'center', flex: 1, padding: '0 12px', fontFamily: 'Arial, sans-serif' }}>
                    <div className="text-[11px] font-black uppercase tracking-wide">RÉPUBLIQUE DÉMOCRATIQUE DU CONGO</div>
                    <div className="text-[10px] font-bold uppercase">MINISTÈRE DE L'ÉDUCATION NATIONALE ET NOUVELLE CITOYENNETÉ — EPST</div>
                    <div className="text-[9.5px] font-semibold mt-0.5">Province Éducationnelle : <strong>{provinceEducative}</strong></div>
                    <div className="uppercase text-sm font-black mt-0.5">{schoolName}</div>
                    <div className="text-[9px] font-mono">Code / Agrément EPST : <strong>{codeEPST}</strong></div>
                  </div>
                  <img src={LOGO_EPST_RDC_BASE64} alt="Logo EPST RDC" style={{ height: '48px', width: 'auto' }} />
                </div>

                <h2 style={{ margin: '6px 0 2px', fontSize: '13px', fontWeight: 900, textTransform: 'uppercase', textAlign: 'center', letterSpacing: '0.5px', textDecoration: 'underline' }}>
                  Procès-Verbal Officiel de Délibération {pvNumero ? `N° ${pvNumero}` : "de Fin d'Année"}
                </h2>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10px', marginTop: '4px', borderBottom: '1px solid #000', paddingBottom: '4px' }}>
                  <span>Année scolaire : <strong>{yearName || '2025-2026'}</strong></span>
                  <span>Classe : <strong>{currentClass?.nom || '—'}</strong></span>
                  <span>Titulaire : <strong>{currentClass?.professeurTitulaire || '—'}</strong></span>
                  <span>Date du jury : <strong>{today}</strong></span>
                </div>
              </div>

              {/* Bilan statistique de classe */}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '14px', margin: '8px 0', fontSize: '9.5px', padding: '5px 8px', border: '1px solid #000', background: '#f8fafc' }}>
                {stats && (
                  <>
                    <div>Inscrits : <strong>{stats.inscrits}</strong></div>
                    <div>Participants : <strong>{stats.participants}</strong></div>
                    <div>Admis : <strong style={{ color: '#047857' }}>{stats.admis + stats.admisDistinction}</strong></div>
                    <div>Repêchage : <strong style={{ color: '#b45309' }}>{stats.repechage}</strong></div>
                    <div>Redoublement : <strong style={{ color: '#be123c' }}>{stats.redoublement}</strong></div>
                    <div>Exclusion : <strong>{stats.exclusion}</strong></div>
                    <div>Taux de réussite : <strong style={{ color: '#047857' }}>{stats.tauxReussite}%</strong></div>
                  </>
                )}
              </div>

              {/* Tableau matriciel des résultats et décisions */}
              <table style={{ width: '100%', borderCollapse: 'collapse', marginTop: '6px', fontSize: '9px' }}>
                <thead>
                  <tr style={{ background: '#e2e8f0', fontWeight: 900 }}>
                    <th style={{ border: '1px solid #000', padding: '3px 4px', textAlign: 'center', width: '28px' }}>RANG</th>
                    <th style={{ border: '1px solid #000', padding: '3px 6px', textAlign: 'left', width: '90px' }}>MATRICULE</th>
                    <th style={{ border: '1px solid #000', padding: '3px 6px', textAlign: 'left' }}>NOM, POST-NOM ET PRÉNOM</th>
                    <th style={{ border: '1px solid #000', padding: '3px 4px', textAlign: 'center', width: '32px' }}>SEXE</th>
                    <th style={{ border: '1px solid #000', padding: '3px 6px', textAlign: 'center', width: '60px' }}>% GÉNÉRAL</th>
                    <th style={{ border: '1px solid #000', padding: '3px 6px', textAlign: 'center', width: '80px' }}>MENTION</th>
                    <th style={{ border: '1px solid #000', padding: '3px 6px', textAlign: 'center', width: '120px' }}>DÉCISION DU CONSEIL</th>
                    <th style={{ border: '1px solid #000', padding: '3px 6px', textAlign: 'left' }}>OBSERVATIONS DU JURY</th>
                  </tr>
                </thead>
                <tbody>
                  {results.map((r, idx) => (
                    <tr key={r.eleve.id} style={{ background: idx % 2 === 0 ? '#fff' : '#f8fafc' }}>
                      <td style={{ border: '1px solid #000', padding: '2.5px 4px', textAlign: 'center', fontWeight: 900 }}>{r.rank}</td>
                      <td style={{ border: '1px solid #000', padding: '2.5px 6px', fontFamily: 'monospace' }}>{r.eleve.registrationNumber || '—'}</td>
                      <td style={{ border: '1px solid #000', padding: '2.5px 6px', fontWeight: 700 }}>{r.eleve.nom} {r.eleve.postnom || ''} {r.eleve.prenom}</td>
                      <td style={{ border: '1px solid #000', padding: '2.5px 4px', textAlign: 'center' }}>{r.eleve.sexe || '—'}</td>
                      <td style={{ border: '1px solid #000', padding: '2.5px 6px', textAlign: 'center', fontWeight: 900, color: r.generalPercent >= 50 ? '#047857' : '#be123c' }}>
                        {r.generalPercent.toFixed(1)}%
                      </td>
                      <td style={{ border: '1px solid #000', padding: '2.5px 6px', textAlign: 'center', fontWeight: 700 }}>{r.mention.label}</td>
                      <td style={{ border: '1px solid #000', padding: '2.5px 6px', textAlign: 'center', fontWeight: 900, color: r.decision === 'ADMIS' || r.decision === 'ADMIS_DISTINCTION' ? '#047857' : r.decision === 'REPECHAGE' ? '#b45309' : '#be123c' }}>
                        {getDecisionLabel(r.decision)}
                      </td>
                      <td style={{ border: '1px solid #000', padding: '2.5px 6px', fontStyle: 'italic', fontSize: '8.5px' }}>{r.reason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {/* Signatures à 4 volets */}
              <div style={{ marginTop: '20px', display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', textAlign: 'center', fontSize: '9px', gap: '8px' }}>
                <div>
                  <div style={{ fontWeight: 900, marginBottom: '25px' }}>Le Président du Jury</div>
                  <div style={{ width: '100px', borderBottom: '1px solid #000', margin: '0 auto' }} />
                </div>
                <div>
                  <div style={{ fontWeight: 900, marginBottom: '25px' }}>Le Titulaire de Classe</div>
                  <div style={{ width: '100px', borderBottom: '1px solid #000', margin: '0 auto' }} />
                </div>
                <div>
                  <div style={{ fontWeight: 900, marginBottom: '25px' }}>Le Directeur des Études</div>
                  <div style={{ width: '100px', borderBottom: '1px solid #000', margin: '0 auto' }} />
                </div>
                <div>
                  <div style={{ fontWeight: 900, marginBottom: '25px' }}>Le Chef d'Établissement (Sceau)</div>
                  <div style={{ width: '100px', borderBottom: '1px solid #000', margin: '0 auto' }} />
                </div>
              </div>
            </div>
      )}
    </DocumentViewerModal>
  );
};
