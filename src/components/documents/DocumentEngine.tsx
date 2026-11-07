import React, { useState } from 'react';
import {
  GraduationCap,
  Wallet,
  Building2,
  HeartPulse,
  Users,
  FileText,
  Award,
  TrendingUp,
  Receipt,
  Banknote,
  BookOpen,
  UserCheck,
  CalendarDays,
  ShieldCheck,
  Stethoscope,
  FileOutput,
  ClipboardCheck,
  PackageCheck,
  FileSpreadsheet,
} from 'lucide-react';
import type { OfficialDocumentTemplateCode } from '../../types';
import { DocumentGeneratorModal, StudentReportTemplate } from './DocumentGeneratorModal';

type TabKey = 'pedagogie' | 'finances' | 'administration' | 'vie-scolaire';

interface DocumentCard {
  id: string;
  title: string;
  description: string;
  icon: React.ElementType;
  template: OfficialDocumentTemplateCode;
  badge?: string;
}

const documentGroups: Record<TabKey, DocumentCard[]> = {
  pedagogie: [
    {
      id: 'liste-eleves',
      title: 'Liste des élèves',
      description: 'Liste officielle filtrée par classe, année, sexe et statut. Export PDF, Word et Excel.',
      icon: Users,
      template: 'LISTE_ELEVES',
      badge: 'EPST',
    },
    {
      id: 'registre-matricule',
      title: 'Registre matricule officiel EPST',
      description: 'Registre matricule complet avec identité, filiation, origine et numéro matricule EPST.',
      icon: FileSpreadsheet,
      template: 'REGISTRE_MATRICULE',
      badge: 'EPST',
    },
    {
      id: 'bulletin',
      title: 'Bulletin scolaire / Relevé de cotes',
      description: 'Synthèse périodique et annuelle des cotes, moyennes et appréciations par élève.',
      icon: GraduationCap,
      template: 'BULLETIN_SCOLAIRE',
      badge: 'EPST',
    },
    {
      id: 'certificat',
      title: 'Certificat de scolarité officiel',
      description: 'Attestation officielle de fréquentation scolaire prête à signer par le Chef d’établissement.',
      icon: Award,
      template: 'CERTIFICAT_SCOLARITE',
      badge: 'Officiel',
    },
    {
      id: 'palmares',
      title: 'Palmarès annuel officiel EPST',
      description: 'Classement général des élèves par ordre de mérite, pourcentage et mention.',
      icon: TrendingUp,
      template: 'PALMARES_ANNUEL',
      badge: 'EPST',
    },
    {
      id: 'proces-verbal',
      title: 'Procès-verbal de délibération',
      description: 'Compte rendu officiel du jury de délibération, statistiques de réussite et décisions.',
      icon: BookOpen,
      template: 'PV_DELIBERATION',
      badge: 'Jury',
    },
  ],
  finances: [
    {
      id: 'recu-paiement',
      title: 'Carnet / Reçus de paiement',
      description: 'Bordereau et reçus officiels des encaissements de frais scolaires multi-devises.',
      icon: Receipt,
      template: 'RECU_PAIEMENT',
      badge: 'Caisse',
    },
    {
      id: 'facture',
      title: 'Facturier des frais scolaires',
      description: 'État détaillé des factures par élève, montants payés, soldes et échéances.',
      icon: Banknote,
      template: 'FACTURE_FRAIS',
      badge: 'Facturation',
    },
    {
      id: 'journal-caisse',
      title: 'Livre / Journal de caisse',
      description: 'Relevé chronologique des entrées et sorties de caisse converti dans la devise active.',
      icon: Wallet,
      template: 'JOURNAL_CAISSE',
      badge: 'Trésorerie',
    },
    {
      id: 'etat-financier',
      title: 'État financier & recouvrement',
      description: 'Synthèse globale du recouvrement par classe, recettes, dépenses et solde net.',
      icon: TrendingUp,
      template: 'ETAT_FINANCIER',
      badge: 'Bilan',
    },
  ],
  administration: [
    {
      id: 'cahier-visites',
      title: 'Cahier des visites pédagogiques (Inspection EPST)',
      description: 'Registre officiel des visites de classes (Inspecteurs EPST, Préfet, Directeur) avec saisie directe.',
      icon: ClipboardCheck,
      template: 'CAHIER_VISITES',
      badge: 'Inspection EPST',
    },
    {
      id: 'inventaire-scolaire',
      title: 'Registre d’inventaire du patrimoine & matériel',
      description: 'Inventaire officiel du mobilier, parc informatique, laboratoire et manuels scolaires.',
      icon: PackageCheck,
      template: 'INVENTAIRE_SCOLAIRE',
      badge: 'Patrimoine',
    },
    {
      id: 'attestation',
      title: 'Attestation de service / administrative',
      description: 'Attestation officielle de fonction et de service pour les membres du personnel.',
      icon: Building2,
      template: 'ATTESTATION_ADMIN',
      badge: 'RH',
    },
    {
      id: 'contrat-enseignant',
      title: 'Contrat & Fiche d’affectation du personnel',
      description: 'Tableau officiel du personnel, qualifications, affectations, contrats et barèmes.',
      icon: UserCheck,
      template: 'CONTRAT_ENSEIGNANT',
      badge: 'RH',
    },
    {
      id: 'planning',
      title: 'Grille horaire & Emploi du temps',
      description: 'Planning hebdomadaire officiel des cours par classe, enseignant, jour et salle.',
      icon: CalendarDays,
      template: 'EMPLOI_DU_TEMPS',
      badge: 'Horaire',
    },
  ],
  'vie-scolaire': [
    {
      id: 'fiche-presence',
      title: 'Registre d’appel & Fiche de présence',
      description: 'Registre officiel de pointage des présences, absences et retards des élèves.',
      icon: CalendarDays,
      template: 'FICHE_PRESENCE',
      badge: 'Appel',
    },
    {
      id: 'fiche-conduite',
      title: 'Cahier de discipline & Fiche de conduite',
      description: 'Suivi comportemental, absences non justifiées, observations et cotes de conduite.',
      icon: ShieldCheck,
      template: 'FICHE_CONDUITE',
      badge: 'Discipline',
    },
    {
      id: 'autorisation-sortie',
      title: 'Billet d’autorisation de sortie / Convocation',
      description: 'Formulaire officiel d’autorisation de sortie d’élève et convocation des parents/tuteurs.',
      icon: FileOutput,
      template: 'AUTORISATION_SORTIE',
      badge: 'Vie scolaire',
    },
    {
      id: 'fiche-medical',
      title: 'Registre de santé & Infirmerie',
      description: 'Dossier médical des élèves : groupe sanguin, allergies, aptitudes et contacts d’urgence.',
      icon: Stethoscope,
      template: 'FICHE_MEDICALE',
      badge: 'Santé',
    },
  ],
};

const tabs: { key: TabKey; label: string; icon: React.ElementType }[] = [
  { key: 'pedagogie', label: 'Pédagogique & Élèves', icon: GraduationCap },
  { key: 'finances', label: 'Finances & Caisse', icon: Wallet },
  { key: 'administration', label: 'Administration & Inspection EPST', icon: Building2 },
  { key: 'vie-scolaire', label: 'Vie scolaire & Santé', icon: HeartPulse },
];

export const DocumentEngine: React.FC = () => {
  const [activeTab, setActiveTab] = useState<TabKey>('pedagogie');
  const [modalTemplate, setModalTemplate] = useState<StudentReportTemplate | null>(null);

  return (
    <div className="space-y-5 animate-fade-in w-full pb-8 p-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-black" style={{ color: 'var(--text-primary)' }}>Moteur de Documents Officiels EPST</h2>
          <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
            Générez et exportez en PDF, Word (.docx) et Excel (.xlsx) tous les registres officiels EPST, financiers, administratifs et pédagogiques.
          </p>
        </div>
      </div>

      <div className="p-2 rounded-2xl border" style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)' }}>
        <div className="flex flex-wrap gap-1">
          {tabs.map(t => (
            <button
              key={t.key}
              onClick={() => setActiveTab(t.key)}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-[12px] font-black transition-all ${
                activeTab === t.key
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'hover:bg-slate-200/50 dark:hover:bg-slate-700/50'
              }`}
              style={{ color: activeTab === t.key ? '#fff' : 'var(--text-muted)' }}
            >
              <t.icon className="w-4 h-4" /> {t.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {documentGroups[activeTab].map(card => (
          <div key={card.id} className="p-4 rounded-2xl border section-card flex flex-col justify-between" style={{ borderColor: 'var(--border)' }}>
            <div>
              <div className="flex items-center justify-between mb-3">
                <div className="w-10 h-10 rounded-xl flex items-center justify-center bg-indigo-500/15 text-indigo-500">
                  <card.icon className="w-5 h-5" />
                </div>
                {card.badge && (
                  <span className="text-[9px] font-black px-2 py-0.5 rounded-lg bg-emerald-500/15 text-emerald-600 uppercase tracking-wider">
                    {card.badge}
                  </span>
                )}
              </div>
              <h3 className="text-sm font-black mb-1" style={{ color: 'var(--text-primary)' }}>{card.title}</h3>
              <p className="text-[11px] mb-4" style={{ color: 'var(--text-muted)' }}>{card.description}</p>
            </div>
            <button
              onClick={() => setModalTemplate(card.template)}
              className="w-full btn-primary flex items-center justify-center gap-2"
              style={{ fontSize: '12px' }}
            >
              <FileText className="w-3.5 h-3.5" /> Générer
            </button>
          </div>
        ))}
      </div>

      {modalTemplate && (
        <DocumentGeneratorModal
          template={modalTemplate}
          onClose={() => setModalTemplate(null)}
        />
      )}
    </div>
  );
};

