import React, { useState, useMemo } from 'react';
import {
  Folder,
  FolderOpen,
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
  Search,
  ChevronRight,
  ArrowLeft,
  FileCheck2,
  BookMarked,
  Layers,
  Sparkles,
  Printer,
  SlidersHorizontal,
} from 'lucide-react';
import type { OfficialDocumentTemplateCode } from '../../types';
import { DocumentGeneratorModal, StudentReportTemplate } from './DocumentGeneratorModal';
import { LocalDatabaseService } from '../../services/localDatabase';

export type AuthorityFilter =
  | 'ALL'
  | 'PREFET'
  | 'DIRECTEUR_ETUDES'
  | 'GESTIONNAIRE'
  | 'DISCIPLINE'
  | 'RH'
  | 'PATRIMOINE';

export interface DocumentEntry {
  id: string;
  template: OfficialDocumentTemplateCode;
  title: string;
  description: string;
  authority: string;
  authorityKey: AuthorityFilter;
  destination: string;
  badge: string;
  badgeColor: 'emerald' | 'indigo' | 'amber' | 'rose' | 'sky';
  icon: React.ElementType;
  formats: ('PDF' | 'XLSX' | 'DOCX')[];
}

export interface DocumentFolder {
  id: string;
  number: string;
  title: string;
  subtitle: string;
  authority: string;
  authorityKey: AuthorityFilter;
  themeColor: string;
  icon: React.ElementType;
  documents: DocumentEntry[];
}

export const DOCUMENT_FOLDERS: DocumentFolder[] = [
  {
    id: 'prefet-direction',
    number: '01',
    title: 'Direction Générale & Préfet des Études',
    subtitle: 'Réglementation, rapports ministériels EPST, admissions & statistiques',
    authority: 'Préfet des Études / Chef d’établissement',
    authorityKey: 'PREFET',
    themeColor: '#3b82f6',
    icon: Building2,
    documents: [
      {
        id: 'doc-rapport-f1',
        template: 'RAPPORT_F1',
        title: 'Rapport Statistique Annuel F1 (MINEDU-NC / EPST)',
        description: 'Rapport statistique officiel annuel EPST : effectifs par classe, âge, sexe, redoublants et ratios.',
        authority: 'Préfet des Études',
        authorityKey: 'PREFET',
        destination: 'Ministère EPST / Sous-Division PROEDU',
        badge: 'Norme EPST F1',
        badgeColor: 'emerald',
        icon: FileSpreadsheet,
        formats: ['PDF', 'XLSX', 'DOCX'],
      },
      {
        id: 'doc-tableau-synoptique',
        template: 'TABLEAU_SYNOPTIQUE',
        title: 'Tableau Synoptique de la Population Scolaire',
        description: 'Synthèse des effectifs scolaires par cycle, section, titulaire et capacité d’accueil des salles.',
        authority: 'Préfet des Études',
        authorityKey: 'PREFET',
        destination: 'Inspection Provinciale & Direction',
        badge: 'Officiel',
        badgeColor: 'indigo',
        icon: TrendingUp,
        formats: ['PDF', 'XLSX', 'DOCX'],
      },
      {
        id: 'doc-registre-matricule',
        template: 'REGISTRE_MATRICULE',
        title: 'Registre Matricule Général Officiel EPST',
        description: 'Registre matricule permanent obligatoire avec numéro national EPST, filiation et historique complet.',
        authority: 'Chef d’établissement',
        authorityKey: 'PREFET',
        destination: 'Archives Permanentes & Ministère',
        badge: 'Légal Obligatoire',
        badgeColor: 'rose',
        icon: BookMarked,
        formats: ['PDF', 'XLSX', 'DOCX'],
      },
      {
        id: 'doc-dossier-inscription',
        template: 'DOSSIER_INSCRIPTION',
        title: 'Fiche d’Inscription & Dossier d’Admission Élève',
        description: 'Dossier individuel d’admission légale avec engagement parental, filiation et pièces obligatoires.',
        authority: 'Secrétariat & Direction',
        authorityKey: 'PREFET',
        destination: 'Dossier Scolaire Individuel',
        badge: 'Admission',
        badgeColor: 'sky',
        icon: FileCheck2,
        formats: ['PDF', 'DOCX'],
      },
      {
        id: 'doc-attestation-abandon',
        template: 'ATTESTATION_ABANDON',
        title: 'Acte de Radiation & Attestation d’Abandon',
        description: 'Notification officielle de radiation scolaire ou constatation de fin de fréquentation non justifiée.',
        authority: 'Préfet des Études',
        authorityKey: 'PREFET',
        destination: 'Registre Matricule & Sous-Division',
        badge: 'Radiation',
        badgeColor: 'amber',
        icon: FileOutput,
        formats: ['PDF', 'DOCX'],
      },
      {
        id: 'doc-reglement-interieur',
        template: 'REGLEMENT_INTERIEUR',
        title: 'Règlement d’Ordre Intérieur & Charte de l’Établissement',
        description: 'Texte officiel des droits, devoirs, discipline, barèmes de sanctions et engagements solennels.',
        authority: 'Pouvoir Organisateur & Préfet',
        authorityKey: 'PREFET',
        destination: 'Parents, Élèves & Communauté',
        badge: 'Charte Scolaire',
        badgeColor: 'indigo',
        icon: ShieldCheck,
        formats: ['PDF', 'DOCX'],
      },
    ],
  },
  {
    id: 'pedagogie-etudes',
    number: '02',
    title: 'Direction des Études & Pédagogie',
    subtitle: 'Listes de classes, cotations, bulletins, délibérations & inspection',
    authority: 'Directeur des Études',
    authorityKey: 'DIRECTEUR_ETUDES',
    themeColor: '#6366f1',
    icon: GraduationCap,
    documents: [
      {
        id: 'doc-liste-eleves',
        template: 'LISTE_ELEVES',
        title: 'Liste Officielle des Élèves par Classe & Option',
        description: 'Liste nominative officielle ordonnée par classe, cycle, sexe et numéro matricule.',
        authority: 'Directeur des Études',
        authorityKey: 'DIRECTEUR_ETUDES',
        destination: 'Enseignants & Administration',
        badge: 'EPST',
        badgeColor: 'emerald',
        icon: Users,
        formats: ['PDF', 'XLSX', 'DOCX'],
      },
      {
        id: 'doc-fiche-cotation',
        template: 'FICHE_COTATION',
        title: 'Grille Pédagogique & Fiche de Cotation des Enseignants',
        description: 'Grille récapitulative des notes des évaluations formatives, sommatives et périodes scolaires.',
        authority: 'Corps Enseignant & Dir. Études',
        authorityKey: 'DIRECTEUR_ETUDES',
        destination: 'Conseil des Enseignants',
        badge: 'Pédagogique',
        badgeColor: 'sky',
        icon: ClipboardCheck,
        formats: ['PDF', 'XLSX'],
      },
      {
        id: 'doc-bulletin-scolaire',
        template: 'BULLETIN_SCOLAIRE',
        title: 'Bulletin Scolaire & Relevé Périodique de Cotes',
        description: 'Relevé officiel des résultats scolaires périodiques et annuels avec moyennes et appréciations.',
        authority: 'Direction des Études',
        authorityKey: 'DIRECTEUR_ETUDES',
        destination: 'Parents & Tuteurs',
        badge: 'Officiel EPST',
        badgeColor: 'emerald',
        icon: Award,
        formats: ['PDF', 'XLSX', 'DOCX'],
      },
      {
        id: 'doc-palmares-annuel',
        template: 'PALMARES_ANNUEL',
        title: 'Palmarès Scolaire Annuel Officiel EPST',
        description: 'Classement général d’excellence par ordre de mérite, pourcentages et mentions d’honneur.',
        authority: 'Comité de Délibération & Préfet',
        authorityKey: 'DIRECTEUR_ETUDES',
        destination: 'Publication Officielle & Archives',
        badge: 'Palmarès EPST',
        badgeColor: 'amber',
        icon: TrendingUp,
        formats: ['PDF', 'XLSX', 'DOCX'],
      },
      {
        id: 'doc-pv-deliberation',
        template: 'PV_DELIBERATION',
        title: 'Procès-Verbal Officiel de Délibération du Jury',
        description: 'Compte rendu officiel du jury de fin d’année, décisions d’admission, ajournements et doubles.',
        authority: 'Jury de Délibération',
        authorityKey: 'DIRECTEUR_ETUDES',
        destination: 'Inspection & Archives Juridiques',
        badge: 'Jury Officiel',
        badgeColor: 'rose',
        icon: BookOpen,
        formats: ['PDF', 'DOCX', 'XLSX'],
      },
      {
        id: 'doc-emploi-du-temps',
        template: 'EMPLOI_DU_TEMPS',
        title: 'Grille Horaire & Emploi du Temps Officiel',
        description: 'Planning hebdomadaire officiel des cours par classe, enseignant, jour et salle de classe.',
        authority: 'Directeur des Études',
        authorityKey: 'DIRECTEUR_ETUDES',
        destination: 'Classes & Salle des Professeurs',
        badge: 'Planning',
        badgeColor: 'indigo',
        icon: CalendarDays,
        formats: ['PDF', 'XLSX', 'DOCX'],
      },
      {
        id: 'doc-cahier-visites',
        template: 'CAHIER_VISITES',
        title: 'Cahier des Visites Pédagogiques (Inspection EPST)',
        description: 'Registre officiel des visites de classe des inspecteurs pédagogiques et de la direction.',
        authority: 'Inspecteurs EPST & Direction',
        authorityKey: 'DIRECTEUR_ETUDES',
        destination: 'Inspection Pédagogique Provinciale',
        badge: 'Inspection EPST',
        badgeColor: 'rose',
        icon: ClipboardCheck,
        formats: ['PDF', 'DOCX'],
      },
      {
        id: 'doc-charge-horaire',
        template: 'CHARGE_HORAIRE',
        title: 'Tableau de Répartition des Charges Horaires',
        description: 'Attribution hebdomadaire des matières, volumes horaires et titularisations de classe.',
        authority: 'Directeur des Études',
        authorityKey: 'DIRECTEUR_ETUDES',
        destination: 'Direction & Enseignants',
        badge: 'Organisation',
        badgeColor: 'sky',
        icon: UserCheck,
        formats: ['PDF', 'XLSX', 'DOCX'],
      },
      {
        id: 'doc-suivi-programmes',
        template: 'SUIVI_PROGRAMMES',
        title: 'Fiche de Progression Pédagogique & Suivi des Prévisions',
        description: 'Suivi de l’avancement des prévisions de matières par rapport au calendrier scolaire national.',
        authority: 'Directeur des Études',
        authorityKey: 'DIRECTEUR_ETUDES',
        destination: 'Inspection & Conseils Pédagogiques',
        badge: 'Contrôle',
        badgeColor: 'emerald',
        icon: FileSpreadsheet,
        formats: ['PDF', 'XLSX'],
      },
    ],
  },
  {
    id: 'titres-certifications',
    number: '03',
    title: 'Titres Scolaires & Certifications d’Études',
    subtitle: 'Certificats de scolarité, attestations de réussite, bonne conduite & transferts',
    authority: 'Direction & Secrétariat Administratif',
    authorityKey: 'ALL',
    themeColor: '#10b981',
    icon: Award,
    documents: [
      {
        id: 'doc-certificat-scolarite',
        template: 'CERTIFICAT_SCOLARITE',
        title: 'Certificat de Scolarité & Fréquentation Officiel',
        description: 'Attestation solennelle de fréquentation scolaire pour organismes sociaux, ambassades et tuteurs.',
        authority: 'Chef d’établissement',
        authorityKey: 'PREFET',
        destination: 'Familles & Institutions Officielles',
        badge: 'Document Officiel',
        badgeColor: 'emerald',
        icon: Award,
        formats: ['PDF', 'DOCX'],
      },
      {
        id: 'doc-attestation-reussite',
        template: 'ATTESTATION_REUSSITE',
        title: 'Attestation Provisoire de Réussite Scolaire',
        description: 'Document officiel délivré aux lauréats en attente de l’édition des titres académiques finaux.',
        authority: 'Direction des Études & Préfet',
        authorityKey: 'DIRECTEUR_ETUDES',
        destination: 'Élèves Lauréats & Enseignement Supérieur',
        badge: 'Certificatif',
        badgeColor: 'indigo',
        icon: FileCheck2,
        formats: ['PDF', 'DOCX'],
      },
      {
        id: 'doc-attestation-bonne-conduite',
        template: 'ATTESTATION_BONNE_CONDUITE',
        title: 'Certificat de Bonne Conduite, Vie et Mœurs',
        description: 'Attestation de civisme, probité morale et respect des règles scolaires durant la scolarité.',
        authority: 'Directeur de Discipline & Préfet',
        authorityKey: 'DISCIPLINE',
        destination: 'Dossiers de Bourse, Concours & Ambassades',
        badge: 'Civique',
        badgeColor: 'sky',
        icon: ShieldCheck,
        formats: ['PDF', 'DOCX'],
      },
      {
        id: 'doc-fiche-transfert',
        template: 'FICHE_TRANSFERT',
        title: 'Fiche Officielle de Transfert Scolaire / Mutation',
        description: 'Certificat de mutation officiel avec quitus administratif, financier et relevé de fréquentation.',
        authority: 'Chef d’établissement',
        authorityKey: 'PREFET',
        destination: 'Établissement d’Accueil & Sous-Division',
        badge: 'Mutation',
        badgeColor: 'amber',
        icon: FileOutput,
        formats: ['PDF', 'DOCX'],
      },
      {
        id: 'doc-certificat-fin-cycle',
        template: 'CERTIFICAT_FIN_CYCLE',
        title: 'Attestation Officielle de Fin de Cycle (TENASOSP / Primaire)',
        description: 'Sanctionne la réussite intégrale aux épreuves de clôture du cycle fondamental ou primaire.',
        authority: 'Commission d’Évaluation & Préfet',
        authorityKey: 'DIRECTEUR_ETUDES',
        destination: 'Dossier de l’Élève',
        badge: 'Diplôme',
        badgeColor: 'rose',
        icon: Award,
        formats: ['PDF', 'DOCX'],
      },
    ],
  },
  {
    id: 'finances-caisse',
    number: '04',
    title: 'Gestion Financière, Caisse & Comptabilité',
    subtitle: 'Reçus, facturier des frais scolaires, relevés de compte, journal & créances',
    authority: 'Gestionnaire Financier / Économe / Comptable',
    authorityKey: 'GESTIONNAIRE',
    themeColor: '#0ea5e9',
    icon: Wallet,
    documents: [
      {
        id: 'doc-recu-paiement',
        template: 'RECU_PAIEMENT',
        title: 'Carnet & Reçus Officiels d’Encaissement',
        description: 'Bordereau et quittances de paiement des frais scolaires en devises réelles (USD / CDF).',
        authority: 'Caissier & Économe',
        authorityKey: 'GESTIONNAIRE',
        destination: 'Parents d’élèves & Justificatifs',
        badge: 'Caisse',
        badgeColor: 'emerald',
        icon: Receipt,
        formats: ['PDF', 'XLSX', 'DOCX'],
      },
      {
        id: 'doc-facture-frais',
        template: 'FACTURE_FRAIS',
        title: 'Facturier Officiel des Frais Scolaires & Minerval',
        description: 'État récapitulatif détaillé des frais scolaires exigibles, paiements perçus et échéances.',
        authority: 'Comptable Scolaire',
        authorityKey: 'GESTIONNAIRE',
        destination: 'Comptabilité & Conseil de Gestion',
        badge: 'Facturation',
        badgeColor: 'indigo',
        icon: Banknote,
        formats: ['PDF', 'XLSX', 'DOCX'],
      },
      {
        id: 'doc-releve-compte-eleve',
        template: 'RELEVE_COMPTE_ELEVE',
        title: 'Relevé de Compte Individuel de l’Élève',
        description: 'Historique exhaustif de tous les versements, acomptes, factures et soldes pécuniaires.',
        authority: 'Gestionnaire Financier',
        authorityKey: 'GESTIONNAIRE',
        destination: 'Familles & Contentieux',
        badge: 'Compte Client',
        badgeColor: 'sky',
        icon: FileSpreadsheet,
        formats: ['PDF', 'XLSX', 'DOCX'],
      },
      {
        id: 'doc-journal-caisse',
        template: 'JOURNAL_CAISSE',
        title: 'Livre / Journal Chronologique de Caisse',
        description: 'Relevé officiel des recettes et dépenses de caisse avec soldes de clôture audités.',
        authority: 'Trésorier / Économe',
        authorityKey: 'GESTIONNAIRE',
        destination: 'Comité de Gestion & Pouvoir Organisateur',
        badge: 'SYSCOHADA',
        badgeColor: 'amber',
        icon: Wallet,
        formats: ['PDF', 'XLSX', 'DOCX'],
      },
      {
        id: 'doc-etat-creances',
        template: 'ETAT_CREANCES',
        title: 'État Récapitulatif des Créances & Impayés Scolaires',
        description: 'Registre des retards de paiement par classe avec coordonnées des tuteurs pour le recouvrement.',
        authority: 'Responsable Recouvrement',
        authorityKey: 'GESTIONNAIRE',
        destination: 'Direction & Service Recouvrement',
        badge: 'Recouvrement',
        badgeColor: 'rose',
        icon: TrendingUp,
        formats: ['PDF', 'XLSX', 'DOCX'],
      },
      {
        id: 'doc-etat-financier',
        template: 'ETAT_FINANCIER',
        title: 'Bilan Financier Périodique & Taux de Recouvrement',
        description: 'Rapport d’exécution budgétaire, comparaison des recettes et charges, solde net de fonctionnement.',
        authority: 'Gestionnaire / Promoteur',
        authorityKey: 'GESTIONNAIRE',
        destination: 'Assemblée Générale & Tutelle',
        badge: 'Bilan',
        badgeColor: 'indigo',
        icon: TrendingUp,
        formats: ['PDF', 'XLSX', 'DOCX'],
      },
      {
        id: 'doc-bordereau-versement',
        template: 'BORDEREAU_VERSEMENT',
        title: 'Bordereau Récapitulatif des Versements Bancaires',
        description: 'Bordereau officiel d’encaissement guichet et de remise bancaire quotidienne ou hebdomadaire.',
        authority: 'Économe & Banque',
        authorityKey: 'GESTIONNAIRE',
        destination: 'Banque & Registre Comptable',
        badge: 'Banque',
        badgeColor: 'emerald',
        icon: Receipt,
        formats: ['PDF', 'XLSX', 'DOCX'],
      },
    ],
  },
  {
    id: 'ressources-humaines',
    number: '05',
    title: 'Ressources Humaines & Gestion du Personnel',
    subtitle: 'Registre matricule du personnel, affectations, contrats, paie & congés',
    authority: 'Direction & Secrétariat Administratif RH',
    authorityKey: 'RH',
    themeColor: '#8b5cf6',
    icon: Users,
    documents: [
      {
        id: 'doc-registre-personnel',
        template: 'REGISTRE_PERSONNEL',
        title: 'Registre Matricule Général du Personnel',
        description: 'Tableau officiel de l’ensemble des agents enseignants et administratifs en activité.',
        authority: 'Secrétariat RH & Préfet',
        authorityKey: 'RH',
        destination: 'Inspection du Travail & DINACOPE',
        badge: 'Personnel EPST',
        badgeColor: 'emerald',
        icon: Users,
        formats: ['PDF', 'XLSX', 'DOCX'],
      },
      {
        id: 'doc-notification-affectation',
        template: 'NOTIFICATION_AFFECTATION',
        title: 'Notification d’Affectation & Titularisation de Classe',
        description: 'Lettre de notification officielle attribuant la classe titulaire, les cours et le volume horaire.',
        authority: 'Préfet des Études',
        authorityKey: 'PREFET',
        destination: 'Dossier Administratif de l’Enseignant',
        badge: 'Titularisation',
        badgeColor: 'indigo',
        icon: UserCheck,
        formats: ['PDF', 'DOCX'],
      },
      {
        id: 'doc-contrat-enseignant',
        template: 'CONTRAT_ENSEIGNANT',
        title: 'Registre des Contrats de Travail & Engagements',
        description: 'Contrats de travail et arrêtés d’engagement fixant les barèmes et conditions de travail.',
        authority: 'Pouvoir Organisateur & Préfet',
        authorityKey: 'RH',
        destination: 'Archives du Personnel & Agent',
        badge: 'Contrat Légal',
        badgeColor: 'rose',
        icon: UserCheck,
        formats: ['PDF', 'DOCX', 'XLSX'],
      },
      {
        id: 'doc-attestation-admin',
        template: 'ATTESTATION_ADMIN',
        title: 'Attestation de Service Rendu / Certificat de Travail',
        description: 'Certificat officiel attestant de la fonction occupée, de l’ancienneté et de la qualité du service.',
        authority: 'Chef d’établissement',
        authorityKey: 'PREFET',
        destination: 'Usage Administratif & Nouvel Employeur',
        badge: 'Carrière',
        badgeColor: 'sky',
        icon: Building2,
        formats: ['PDF', 'DOCX'],
      },
      {
        id: 'doc-bulletin-paie',
        template: 'BULLETIN_PAIE',
        title: 'Bulletin Individuel de Paie & Traitement',
        description: 'Fiche mensuelle de salaire avec salaire de base, primes, indemnités et solde net versé.',
        authority: 'Gestionnaire RH & Caisse',
        authorityKey: 'RH',
        destination: 'Membre du Personnel',
        badge: 'Rémunération',
        badgeColor: 'amber',
        icon: Banknote,
        formats: ['PDF', 'DOCX', 'XLSX'],
      },
      {
        id: 'doc-registre-conges-staff',
        template: 'REGISTRE_CONGES_STAFF',
        title: 'Registre des Congés, Missions & Absences du Personnel',
        description: 'Suivi officiel des autorisations d’absence, congés de maladie, maternité et ordres de mission.',
        authority: 'Direction des Ressources Humaines',
        authorityKey: 'RH',
        destination: 'Dossier RH & DINACOPE',
        badge: 'Congés & Suivi',
        badgeColor: 'emerald',
        icon: CalendarDays,
        formats: ['PDF', 'XLSX', 'DOCX'],
      },
    ],
  },
  {
    id: 'discipline-vie-scolaire',
    number: '06',
    title: 'Direction de Discipline & Vie Scolaire',
    subtitle: 'Présence, conduite, registre des sanctions, billets d’entrée & infirmerie',
    authority: 'Directeur de Discipline / Éducateur',
    authorityKey: 'DISCIPLINE',
    themeColor: '#f59e0b',
    icon: ShieldCheck,
    documents: [
      {
        id: 'doc-fiche-presence',
        template: 'FICHE_PRESENCE',
        title: 'Registre d’Appel Journalier & Fiche de Présence',
        description: 'Pointage officiel de présence, suivi des absences non motivées, retards et taux d’assiduité.',
        authority: 'Directeur de Discipline & Professeurs',
        authorityKey: 'DISCIPLINE',
        destination: 'Vie Scolaire & Conseil de Discipline',
        badge: 'Assiduité',
        badgeColor: 'emerald',
        icon: CalendarDays,
        formats: ['PDF', 'XLSX', 'DOCX'],
      },
      {
        id: 'doc-fiche-conduite',
        template: 'FICHE_CONDUITE',
        title: 'Cahier de Discipline & Fiche de Conduite',
        description: 'Historique des manquements comportementaux, observations pédagogiques et notes de conduite.',
        authority: 'Directeur de Discipline',
        authorityKey: 'DISCIPLINE',
        destination: 'Conseil de Classe & Bulletins',
        badge: 'Comportement',
        badgeColor: 'amber',
        icon: ShieldCheck,
        formats: ['PDF', 'XLSX', 'DOCX'],
      },
      {
        id: 'doc-sanctions-discipline',
        template: 'SANCTIONS_DISCIPLINE',
        title: 'Registre Officiel des Sanctions Disciplinaires',
        description: 'Consignation légale des punitions, avertissements, retenues et décisions du conseil de discipline.',
        authority: 'Directeur de Discipline & Préfet',
        authorityKey: 'DISCIPLINE',
        destination: 'Dossier Disciplinaire & Parents',
        badge: 'Discipline',
        badgeColor: 'rose',
        icon: ShieldCheck,
        formats: ['PDF', 'XLSX', 'DOCX'],
      },
      {
        id: 'doc-billet-entree',
        template: 'BILLET_ENTREE',
        title: 'Billet Officiel d’Entrée en Classe (Après retard / absence)',
        description: 'Autorisation écrite de réintégration en classe après justification de retard ou d’absence.',
        authority: 'Surveillance & Discipline',
        authorityKey: 'DISCIPLINE',
        destination: 'Enseignant Titulaire du Cours',
        badge: 'Vie Scolaire',
        badgeColor: 'sky',
        icon: FileOutput,
        formats: ['PDF', 'DOCX'],
      },
      {
        id: 'doc-autorisation-sortie',
        template: 'AUTORISATION_SORTIE',
        title: 'Billet d’Autorisation de Sortie & Convocation des Parents',
        description: 'Bon de sortie exceptionnelle de l’enceinte scolaire et lettre de convocation officielle du tuteur.',
        authority: 'Direction de Discipline',
        authorityKey: 'DISCIPLINE',
        destination: 'Parents & Gardien de Sécurité',
        badge: 'Sécurité',
        badgeColor: 'amber',
        icon: FileOutput,
        formats: ['PDF', 'DOCX'],
      },
      {
        id: 'doc-fiche-medicale',
        template: 'FICHE_MEDICALE',
        title: 'Registre de Santé & Infirmerie Scolaire',
        description: 'Fiches sanitaires individuelles : groupe sanguin, allergies, vaccinations et contacts d’urgence.',
        authority: 'Infirmerie & Service Médical',
        authorityKey: 'ALL',
        destination: 'Infirmerie Scolaire & Samu',
        badge: 'Santé',
        badgeColor: 'rose',
        icon: Stethoscope,
        formats: ['PDF', 'XLSX', 'DOCX'],
      },
    ],
  },
  {
    id: 'patrimoine-materiel',
    number: '07',
    title: 'Patrimoine, Équipements & Logistique Scolaire',
    subtitle: 'Inventaire du mobilier, laboratoire, matériel informatique & manuels',
    authority: 'Intendance & Gestion du Patrimoine',
    authorityKey: 'PATRIMOINE',
    themeColor: '#ec4899',
    icon: PackageCheck,
    documents: [
      {
        id: 'doc-inventaire-scolaire',
        template: 'INVENTAIRE_SCOLAIRE',
        title: 'Registre d’Inventaire du Patrimoine & Mobilier Scolaire',
        description: 'Inventaire officiel du mobilier des classes, laboratoires scientifiques et bureaux administratifs.',
        authority: 'Intendant & Gestionnaire',
        authorityKey: 'PATRIMOINE',
        destination: 'Direction & Conseil d’Administration',
        badge: 'Patrimoine',
        badgeColor: 'indigo',
        icon: PackageCheck,
        formats: ['PDF', 'XLSX', 'DOCX'],
      },
      {
        id: 'doc-inventaire-manuels',
        template: 'INVENTAIRE_MANUELS',
        title: 'Registre de Dotation & Gestion des Manuels Scolaires',
        description: 'Inventaire des manuels scolaires au programme national, livres didactiques et matériel de CDI.',
        authority: 'Bibliothécaire & Intendant',
        authorityKey: 'PATRIMOINE',
        destination: 'CDI & Commission Pédagogique',
        badge: 'Bibliothèque',
        badgeColor: 'emerald',
        icon: BookOpen,
        formats: ['PDF', 'XLSX', 'DOCX'],
      },
    ],
  },
];

export const DocumentEngine: React.FC = () => {
  const [activeFolderId, setActiveFolderId] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'folders' | 'all'>('folders');
  const [searchQuery, setSearchQuery] = useState('');
  const [authorityFilter, setAuthorityFilter] = useState<AuthorityFilter>('ALL');
  const [modalTemplate, setModalTemplate] = useState<StudentReportTemplate | null>(null);

  const currentUser = LocalDatabaseService.getCurrentUser();
  const isTeacher = currentUser?.role === 'ENSEIGNANT' || currentUser?.role === 'TITULAIRE';
  const isTitulaire = currentUser?.role === 'TITULAIRE';

  // Filtrage strict des dossiers selon les prérogatives (Cloisonnement & Confidentialité Enseignant)
  const visibleFolders = useMemo(() => {
    if (!isTeacher) return DOCUMENT_FOLDERS;

    return DOCUMENT_FOLDERS
      .map(folder => {
        if (folder.id === 'pedagogie-etudes') {
          return {
            ...folder,
            title: 'Pédagogie & Évaluations',
            subtitle: 'Listes d’élèves, fiches de cotation, relevés de notes et progression',
            documents: folder.documents.filter(doc => {
              // Si non-titulaire, masquer les bulletins et procès-verbaux de délibération
              if (!isTitulaire && (doc.template === 'BULLETIN_SCOLAIRE' || doc.template === 'PV_DELIBERATION' || doc.template === 'PALMARES_ANNUEL')) {
                return false;
              }
              return true;
            }),
          };
        }
        if (folder.id === 'titres-certificats') {
          return {
            ...folder,
            documents: folder.documents.filter(doc =>
              doc.template === 'CERTIFICAT_SCOLARITE' || doc.template === 'ATTESTATION_REUSSITE'
            ),
          };
        }
        if (folder.id === 'personnel-rh') {
          return {
            ...folder,
            title: 'Mon Statut Professionnel Enseignant',
            subtitle: 'Mon contrat de travail et ma fiche d’affectation personnelle',
            documents: folder.documents.filter(doc =>
              doc.template === 'CONTRAT_ENSEIGNANT' || doc.template === 'NOTIFICATION_AFFECTATION' || doc.template === 'ATTESTATION_ADMIN'
            ),
          };
        }
        return null;
      })
      .filter(Boolean) as DocumentFolder[];
  }, [isTeacher, isTitulaire]);

  // Flattened list of all documents
  const allDocuments = useMemo(() => {
    return visibleFolders.flatMap(folder =>
      folder.documents.map(doc => ({
        ...doc,
        folderId: folder.id,
        folderNumber: folder.number,
        folderTitle: folder.title,
        folderThemeColor: folder.themeColor,
      }))
    );
  }, [visibleFolders]);

  // Filtered documents for search and authority
  const filteredAllDocuments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allDocuments.filter(doc => {
      if (authorityFilter !== 'ALL' && doc.authorityKey !== authorityFilter) return false;
      if (!q) return true;
      const hay = `${doc.title} ${doc.description} ${doc.authority} ${doc.destination} ${doc.badge} ${doc.folderTitle}`.toLowerCase();
      return hay.includes(q);
    });
  }, [allDocuments, searchQuery, authorityFilter]);

  // Current active folder
  const currentFolder = useMemo(() => {
    return visibleFolders.find(f => f.id === activeFolderId) || null;
  }, [visibleFolders, activeFolderId]);

  // Documents inside active folder (if any) filtered by search
  const activeFolderFilteredDocs = useMemo(() => {
    if (!currentFolder) return [];
    const q = searchQuery.trim().toLowerCase();
    return currentFolder.documents.filter(doc => {
      if (authorityFilter !== 'ALL' && doc.authorityKey !== authorityFilter) return false;
      if (!q) return true;
      const hay = `${doc.title} ${doc.description} ${doc.authority} ${doc.destination} ${doc.badge}`.toLowerCase();
      return hay.includes(q);
    });
  }, [currentFolder, searchQuery, authorityFilter]);

  const totalDocumentsCount = allDocuments.length;

  return (
    <div className="space-y-6 animate-fade-in w-full pb-12 p-4 max-w-7xl mx-auto">
      {/* En-tête Principal Institutionnel */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b pb-4" style={{ borderColor: 'var(--border)' }}>
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20">
              Système de Gestion Documentaire Scolaire EPST
            </span>
            <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
              RDC & International
            </span>
          </div>
          <h1 className="text-2xl font-black tracking-tight" style={{ color: 'var(--text-primary)' }}>
            Archives & Moteur de Génération de Documents
          </h1>
          <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
            Registres officiels de direction, fiches pédagogiques, actes administratifs, états financiers et attestations d’études.
          </p>
        </div>

        {/* Statistiques clés & Switch de vue */}
        <div className="flex items-center gap-2">
          <div className="hidden sm:flex items-center gap-3 px-3 py-1.5 rounded-xl border text-xs" style={{ borderColor: 'var(--border)', background: 'var(--bg-sunken)' }}>
            <div>
              <span className="font-bold text-indigo-600 block text-center leading-none">{visibleFolders.length}</span>
              <span className="text-[10px] leading-tight" style={{ color: 'var(--text-muted)' }}>Dossiers</span>
            </div>
            <div className="w-px h-6 bg-slate-300 dark:bg-slate-700" />
            <div>
              <span className="font-bold text-emerald-600 block text-center leading-none">{totalDocumentsCount}</span>
              <span className="text-[10px] leading-tight" style={{ color: 'var(--text-muted)' }}>Documents</span>
            </div>
          </div>

          <div className="flex items-center p-1 rounded-xl border text-xs" style={{ borderColor: 'var(--border)', background: 'var(--bg-sunken)' }}>
            <button
              onClick={() => {
                setViewMode('folders');
                setActiveFolderId(null);
              }}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-bold transition-all ${
                viewMode === 'folders'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'hover:bg-slate-200/50 dark:hover:bg-slate-700/50'
              }`}
              style={{ color: viewMode === 'folders' ? '#ffffff' : 'var(--text-muted)' }}
            >
              <Folder className="w-3.5 h-3.5" />
              <span>Dossiers</span>
            </button>
            <button
              onClick={() => {
                setViewMode('all');
                setActiveFolderId(null);
              }}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-bold transition-all ${
                viewMode === 'all'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'hover:bg-slate-200/50 dark:hover:bg-slate-700/50'
              }`}
              style={{ color: viewMode === 'all' ? '#ffffff' : 'var(--text-muted)' }}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Tous ({totalDocumentsCount})</span>
            </button>
          </div>
        </div>
      </div>

      {/* Barre de Recherche Universelle & Filtres d'Autorité */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 p-3 rounded-2xl border" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}>
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--text-muted)' }} />
          <input
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="Rechercher un document officiel (ex: F1, Bulletin, Reçu, Délibération, Matricule, Titularisation)..."
            className="input w-full pl-9 pr-4 py-2 text-xs"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-700"
              style={{ color: 'var(--text-muted)' }}
            >
              Effacer
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <SlidersHorizontal className="w-4 h-4" style={{ color: 'var(--text-muted)' }} />
          <select
            value={authorityFilter}
            onChange={e => setAuthorityFilter(e.target.value as AuthorityFilter)}
            className="input text-xs py-2 px-3"
          >
            <option value="ALL">Toutes les autorités scolaires</option>
            <option value="PREFET">Préfet & Direction Générale</option>
            <option value="DIRECTEUR_ETUDES">Direction des Études & Pédagogie</option>
            <option value="GESTIONNAIRE">Gestionnaire Financier & Caisse</option>
            <option value="DISCIPLINE">Direction de Discipline</option>
            <option value="RH">Secrétariat & Ressources Humaines</option>
            <option value="PATRIMOINE">Intendance & Patrimoine</option>
          </select>
        </div>
      </div>

      {/* CAS 1 : Recherche active globale (quand une recherche est tapée) */}
      {searchQuery.trim().length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <span className="text-xs font-black uppercase tracking-wider text-indigo-600">
              Résultats de la recherche ({filteredAllDocuments.length} document(s) trouvé(s))
            </span>
            <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              Recherche pour : « {searchQuery} »
            </span>
          </div>

          {filteredAllDocuments.length === 0 ? (
            <div className="p-8 text-center rounded-2xl border" style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)' }}>
              <Folder className="w-10 h-10 mx-auto text-slate-400 mb-2" />
              <p className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>Aucun document officiel ne correspond à votre recherche.</p>
              <p className="text-[11px] mt-1" style={{ color: 'var(--text-muted)' }}>Essayez avec un mot-clé plus générique ou effacez le filtre.</p>
            </div>
          ) : (
            <DocumentsTableView
              documents={filteredAllDocuments}
              onGenerate={template => setModalTemplate(template)}
            />
          )}
        </div>
      )}

      {/* CAS 2 : Vue "Tous les documents" (Table complète) */}
      {searchQuery.trim().length === 0 && viewMode === 'all' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <span className="text-xs font-black uppercase tracking-wider text-indigo-600">
              Répertoire Exhaustif des Documents Officiels ({filteredAllDocuments.length})
            </span>
            <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              Conformes aux instructions de l’EPST & Pratiques Scolaires
            </span>
          </div>

          <DocumentsTableView
            documents={filteredAllDocuments}
            showFolderColumn
            onGenerate={template => setModalTemplate(template)}
          />
        </div>
      )}

      {/* CAS 3 : Vue "Dossiers" — Liste des Dossiers (Aucun dossier ouvert) */}
      {searchQuery.trim().length === 0 && viewMode === 'folders' && !activeFolderId && (
        <div className="space-y-4">
          <div className="flex items-center justify-between px-1">
            <span className="text-xs font-black uppercase tracking-wider text-indigo-600">
              Dossiers Institutionnels de l’Établissement ({visibleFolders.length} dossiers d'archives)
            </span>
            <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              Cliquez sur un dossier pour ouvrir son registre officiel
            </span>
          </div>

          {/* Grille des Dossiers Institutionnels */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {visibleFolders.map(folder => {
              const FolderIcon = folder.icon;
              return (
                <div
                  key={folder.id}
                  onClick={() => setActiveFolderId(folder.id)}
                  className="group relative cursor-pointer p-5 rounded-2xl border transition-all duration-200 hover:shadow-md hover:-translate-y-0.5 flex flex-col justify-between"
                  style={{
                    background: 'var(--bg-surface)',
                    borderColor: 'var(--border)',
                  }}
                >
                  <div>
                    {/* En-tête de carte dossier avec grande icône dossier */}
                    <div className="flex items-start justify-between mb-3.5">
                      <div className="flex items-center gap-3">
                        <div
                          className="w-12 h-12 rounded-2xl flex items-center justify-center transition-all duration-200 group-hover:scale-105"
                          style={{
                            background: `${folder.themeColor}15`,
                            color: folder.themeColor,
                            border: `1px solid ${folder.themeColor}30`,
                          }}
                        >
                          <Folder className="w-6 h-6 block group-hover:hidden" />
                          <FolderOpen className="w-6 h-6 hidden group-hover:block" />
                        </div>
                        <div>
                          <span
                            className="text-[10px] font-black uppercase tracking-wider block"
                            style={{ color: folder.themeColor }}
                          >
                            Dossier {folder.number}
                          </span>
                          <span className="text-xs font-black" style={{ color: 'var(--text-primary)' }}>
                            {folder.authority}
                          </span>
                        </div>
                      </div>

                      <span
                        className="text-[10px] font-bold px-2 py-0.5 rounded-full border"
                        style={{
                          background: 'var(--bg-sunken)',
                          borderColor: 'var(--border)',
                          color: 'var(--text-muted)',
                        }}
                      >
                        {folder.documents.length} pièces
                      </span>
                    </div>

                    <h3 className="text-sm font-black mb-1.5 transition-colors group-hover:text-indigo-600" style={{ color: 'var(--text-primary)' }}>
                      {folder.title}
                    </h3>
                    <p className="text-[11px] leading-relaxed line-clamp-2" style={{ color: 'var(--text-muted)' }}>
                      {folder.subtitle}
                    </p>
                  </div>

                  {/* Bas de carte dossier avec prévisualisation des documents */}
                  <div className="mt-4 pt-3 border-t flex items-center justify-between" style={{ borderColor: 'var(--border)' }}>
                    <div className="flex items-center gap-1.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      <FolderIcon className="w-3.5 h-3.5" />
                      <span>Ouvrir la liste</span>
                    </div>
                    <div className="flex items-center gap-1 text-[11px] font-black text-indigo-600 group-hover:translate-x-0.5 transition-transform">
                      <span>Consulter</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* CAS 4 : Vue "Dossiers" — Un dossier est ouvert (Liste professionnelle, PAS de cadres) */}
      {searchQuery.trim().length === 0 && viewMode === 'folders' && currentFolder && (
        <div className="space-y-4 animate-fade-in">
          {/* Fil d'ariane & Bouton retour */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-2xl border" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}>
            <div className="flex items-center gap-2 flex-wrap">
              <button
                onClick={() => setActiveFolderId(null)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold transition-all hover:bg-slate-200/50 dark:hover:bg-slate-700/50"
                style={{ borderColor: 'var(--border)', color: 'var(--text-primary)' }}
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Tous les dossiers</span>
              </button>

              <span className="text-xs" style={{ color: 'var(--text-muted)' }}>/</span>

              <div className="flex items-center gap-2">
                <div
                  className="w-6 h-6 rounded-lg flex items-center justify-center text-xs"
                  style={{ background: `${currentFolder.themeColor}20`, color: currentFolder.themeColor }}
                >
                  <FolderOpen className="w-3.5 h-3.5" />
                </div>
                <span className="text-xs font-black" style={{ color: 'var(--text-primary)' }}>
                  Dossier {currentFolder.number} : {currentFolder.title}
                </span>
                <span
                  className="text-[10px] font-bold px-2 py-0.5 rounded-full"
                  style={{ background: `${currentFolder.themeColor}15`, color: currentFolder.themeColor }}
                >
                  {currentFolder.documents.length} documents officiels
                </span>
              </div>
            </div>

            <div className="text-[11px] font-bold" style={{ color: 'var(--text-muted)' }}>
              Autorité : <span className="font-black" style={{ color: 'var(--text-primary)' }}>{currentFolder.authority}</span>
            </div>
          </div>

          {/* Sélecteur de dossiers en pilules rapides */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs">
            {visibleFolders.map(f => (
              <button
                key={f.id}
                onClick={() => setActiveFolderId(f.id)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-bold whitespace-nowrap transition-all border ${
                  activeFolderId === f.id
                    ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                    : 'border-transparent hover:bg-slate-200/50 dark:hover:bg-slate-800'
                }`}
                style={{ color: activeFolderId === f.id ? '#ffffff' : 'var(--text-muted)' }}
              >
                <Folder className="w-3.5 h-3.5" />
                <span>Dossier {f.number}</span>
              </button>
            ))}
          </div>

          {/* TABLEAU / LISTE PROFESSIONNELLE DU DOSSIER (PAS DE CADRES) */}
          <DocumentsTableView
            documents={activeFolderFilteredDocs}
            onGenerate={template => setModalTemplate(template)}
          />
        </div>
      )}

      {/* Modal de Génération / Export Universel */}
      {modalTemplate && (
        <DocumentGeneratorModal
          template={modalTemplate}
          onClose={() => setModalTemplate(null)}
        />
      )}
    </div>
  );
};

// ─── Composant de Table / Liste Professionnelle Épurée ───
interface DocumentsTableViewProps {
  documents: (DocumentEntry & { folderTitle?: string; folderNumber?: string; folderThemeColor?: string })[];
  showFolderColumn?: boolean;
  onGenerate: (template: OfficialDocumentTemplateCode) => void;
}

const DocumentsTableView: React.FC<DocumentsTableViewProps> = ({
  documents,
  showFolderColumn = false,
  onGenerate,
}) => {
  return (
    <div
      className="overflow-hidden rounded-2xl border shadow-sm"
      style={{
        background: 'var(--bg-surface)',
        borderColor: 'var(--border)',
      }}
    >
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr
              className="border-b text-[11px] font-black uppercase tracking-wider"
              style={{
                borderColor: 'var(--border)',
                background: 'var(--bg-sunken)',
                color: 'var(--text-muted)',
              }}
            >
              <th className="py-3 px-4 w-12 text-center">N°</th>
              <th className="py-3 px-4">Document Officiel & Objet Réglementaire</th>
              {showFolderColumn && <th className="py-3 px-4">Dossier</th>}
              <th className="py-3 px-4">Autorité Signataire</th>
              <th className="py-3 px-4">Destination</th>
              <th className="py-3 px-4 text-center">Formats</th>
              <th className="py-3 px-4 text-right pr-6">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y" style={{ borderColor: 'var(--border)' }}>
            {documents.map((doc, idx) => {
              const DocIcon = doc.icon;
              return (
                <tr
                  key={doc.id}
                  className="transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40 group"
                >
                  {/* N° */}
                  <td className="py-3.5 px-4 text-center font-bold text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    {String(idx + 1).padStart(2, '0')}
                  </td>

                  {/* Document & Description */}
                  <td className="py-3.5 px-4">
                    <div className="flex items-start gap-3">
                      <div className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20">
                        <DocIcon className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-black text-xs group-hover:text-indigo-600 transition-colors" style={{ color: 'var(--text-primary)' }}>
                            {doc.title}
                          </span>
                          <span
                            className={`text-[9px] font-black px-2 py-0.5 rounded-full uppercase tracking-wider ${
                              doc.badgeColor === 'emerald'
                                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                                : doc.badgeColor === 'rose'
                                ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/20'
                                : doc.badgeColor === 'amber'
                                ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/20'
                                : doc.badgeColor === 'sky'
                                ? 'bg-sky-500/15 text-sky-600 dark:text-sky-400 border border-sky-500/20'
                                : 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20'
                            }`}
                          >
                            {doc.badge}
                          </span>
                        </div>
                        <p className="text-[11px] mt-0.5 leading-relaxed line-clamp-1" style={{ color: 'var(--text-muted)' }}>
                          {doc.description}
                        </p>
                      </div>
                    </div>
                  </td>

                  {/* Colonne Dossier (si affichée) */}
                  {showFolderColumn && (
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span
                        className="text-[11px] font-bold px-2 py-1 rounded-lg"
                        style={{
                          background: `${doc.folderThemeColor || '#6366f1'}15`,
                          color: doc.folderThemeColor || '#6366f1',
                        }}
                      >
                        Dossier {doc.folderNumber}
                      </span>
                    </td>
                  )}

                  {/* Autorité */}
                  <td className="py-3.5 px-4 whitespace-nowrap font-bold text-xs" style={{ color: 'var(--text-primary)' }}>
                    {doc.authority}
                  </td>

                  {/* Destination */}
                  <td className="py-3.5 px-4 whitespace-nowrap text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    {doc.destination}
                  </td>

                  {/* Formats supportés */}
                  <td className="py-3.5 px-4 text-center whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      {doc.formats.map(fmt => (
                        <span
                          key={fmt}
                          className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 border"
                          style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}
                        >
                          {fmt}
                        </span>
                      ))}
                    </div>
                  </td>

                  {/* Actions professionnelles */}
                  <td className="py-3.5 px-4 text-right pr-6 whitespace-nowrap">
                    <button
                      onClick={() => onGenerate(doc.template)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-black text-xs transition-all bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm hover:shadow"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>Générer</span>
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
