// Définition des Types ECOLISA - 100% Français

export type RôleSystème = 
  | 'PROMOTEUR_ADMIN'       // Promoteur — vue globale réseau + admin système
  | 'PREFET_DIRECTEUR'      // Préfet des Études (secondaire)
  | 'DIRECTEUR_ECOLE'       // Directeur d'école (maternelle / primaire)
  | 'DIRECTEUR_ETUDES'      // Directeur des Études — pédagogie & résultats
  | 'DIRECTEUR_DISCIPLINE'  // Directeur de Discipline / Censeur
  | 'COMPTABLE'             // Comptable Intendant Général — finances complètes
  | 'SECRETAIRE'            // Secrétariat — inscriptions, dossiers, documents
  | 'INTENDANT'             // Intendant Financier — caisse, reçus, remises
  | 'TITULAIRE'             // Enseignant Titulaire de classe
  | 'ENSEIGNANT'            // Enseignant / Professeur
  | 'CENSEUR'               // Censeur des études (secondaire)
  | 'PARENT_ELEVE';         // Espace parent & élève (lecture seule)

export type CodeCycle = 'PRESCHOOL' | 'PRIMAIRE' | 'CTEB' | 'HUMANITES' | 'CUSTOM';

export interface CycleScolaire {
  id: string;
  code: CodeCycle;
  nom: string;
  codeCite: string; // ex: "CITE 100", "CITE 244", "CITE 344"
}

export interface OptionConfig {
  id: string;
  code: string;         // ex: "Math-Physique", "Biologie-Chimie", "TRONC_COMMUN"
  nom: string;          // libellé lisible
  cycleCode: 'MATERNELLE' | 'PRIMAIRE' | 'SECONDAIRE_CTEB' | 'HUMANITES';
  filiere?: string;     // ex: "Humanités Générales", "Technique Industrielle", "Pédagogique", "Arts & Métiers"
  promotions?: string[];// ex: ["1ère Humanités", "2ème Humanités", "3ème Humanités", "4ème Humanités"]
  description?: string;
  actif?: boolean;      // Activé pour l'année scolaire
  schoolYearId?: string;// Année scolaire spécifique
}

export interface ClasseScolaire {
  id: string;
  schoolYearId?: string;
  cycleId: string;
  cycleCode?: string;
  nom: string; // ex: "7ème CTEB", "3ème Math-Physique", "6ème Primaire"
  salle: string;
  salleCode?: string;   // code de la salle physique liée
  optionCode?: string;  // option / section (TRONC_COMMUN si pas d'option)
  estPersonnalise?: boolean;
  nombreEleves: number;
  capacite?: number;
  professeurTitulaire: string;
  vacationDefaut?: VacationHoraire;

  // Gestion multi-salles / multi-options / multi-promotions
  salles?: string[];
  options?: string[];
  promotionIds?: string[];

  // Tarification par classe
  fraisInscription?: number;
  fraisMinerval?: number;
  fraisAnnexe?: number;
  devise?: string;
}

// ─── Parent / Tuteur ────────────────────────────────────────────────────────
export type LienParente = 'PERE' | 'MERE' | 'TUTEUR' | 'GRAND_PARENT' | 'ONCLE_TANTE' | 'AUTRE';

export interface ParentTuteur {
  id: string;
  nom: string;
  prenom?: string;
  postnom?: string;
  lienParente: LienParente;
  telephone: string;
  telephoneSecondaire?: string;
  email?: string;
  profession?: string;
  employeur?: string;
  adresse?: string;
  province?: string;
  nationalite?: string;
  photoUrl?: string;
  enfantsIds: string[];   // IDs des élèves scolarisés dans cet établissement
  observations?: string;
  creeLe?: string;
}

export interface Eleve {
  id: string;
  registrationNumber: string; // Matricule ex: "2026-ED-094"
  idNational?: string; // N° Identification National (24 caractères)
  numeroPermanent?: string; // N° Permanent élève EPST (12 caractères)
  prenom: string;
  nom: string;
  postnom?: string;
  sexe: 'M' | 'F';
  dateNaissance: string;
  lieuNaissance: string;
  province?: string;
  provinceOrigine?: string;
  territoireCommune?: string;
  chefferieSecteur?: string;
  groupement?: string;
  village?: string;
  adressePhysique?: string;
  nationalite?: string;
  groupeSanguin?: string;
  allergies?: string;
  informationsMedicales?: string;
  description?: string;
  telephoneEleve?: string;
  emailEleve?: string;
  nomPere?: string;
  telephonePere?: string;
  professionPere?: string;
  emailPere?: string;
  nomMere?: string;
  telephoneMere?: string;
  professionMere?: string;
  emailMere?: string;
  statut: 'ACTIF' | 'TRANSFERE' | 'FINALISTE' | 'REDOUBLANT' | 'EXCLU';
  schoolYearId: string;
  classId: string;
  nomClasse: string;
  /** Cycle d'appartenance de l'élève, utile aux cartes et aux filtres. */
  cycleCode?: 'MATERNELLE' | 'PRESCHOOL' | 'PRIMAIRE' | 'SECONDAIRE_CTEB' | 'CTEB' | 'HUMANITES' | string;
  // Lien Parent/Tuteur
  parentId?: string;           // ID du ParentTuteur principal (père/mère/tuteur)
  nomParent: string;
  telephoneParent: string;
  emailParent?: string;
  notesPsychopedagogiques?: string;
  photoUrl?: string;

  // Scolarité
  regime?: 'EXTERNE' | 'INTERNE' | 'SEMI_INTERNE';
  langue?: string;
  langueInstruction?: string;
  optionEPST?: string;
  optionCode?: string;
  salleId?: string;
  salle?: string;
  groupeEtude?: 'MATIN' | 'APRES_MIDI';

  // Décision du conseil de classe / délibération
  decisionConseil?: string;
  mentionConseil?: string;
  pourcentageGeneral?: number;
  rangClasse?: number;
  branchesEchecMajeur?: number;
  branchesEchecMineur?: number;
  observationsDeliberation?: string;
  dateDeliberation?: string;

  // Dossier complet supplémentaire
  numeroActeNaissance?: string;
  ecoleOrigine?: string;
  religion?: string;
  religionAutre?: string;
  langueMaternelle?: string;
  handicap?: string;
  aptitudes?: string;
  vaccinations?: string;
  medecinTraitant?: string;
  assuranceSante?: string;
  numeroCarteSante?: string;
  nomTuteur?: string;
  telephoneTuteur?: string;
  professionTuteur?: string;
  relationTuteur?: string;
  adresseTuteur?: string;
  nomReferentUrgence?: string;
  telephoneReferentUrgence?: string;
  relationReferentUrgence?: string;
  transportScolaire?: 'AUCUN' | 'BUS' | 'VOITURE' | 'MOTO' | 'PIED';
  cantine?: boolean;
  internat?: boolean;
  boursier?: boolean;
  aideSociale?: boolean;
  anneePrecedente?: string;
  moyenneAnneePrecedente?: number;
  dateInscription?: string;

  // Historique des inscriptions / réinscriptions
  historiqueInscriptions?: HistoriqueInscription[];
}

export interface HistoriqueInscription {
  id: string;
  anneeScolaireId: string;
  anneeScolaireNom?: string;
  ancienneClasseId?: string;
  ancienneClasseNom?: string;
  nouvelleClasseId?: string;
  nouvelleClasseNom?: string;
  decision: 'PASS' | 'REPEAT' | 'EXCLU' | 'TRANSFERE';
  moyenne?: number;
  mention?: string;
  montantFrais?: number;
  deviseFrais?: string;
  date: string;
  fraisFactureId?: string;
  commentaire?: string;
}

export type GroupeActiviteMaternelle = 'GROUPE_I' | 'GROUPE_II' | 'GROUPE_III' | 'GROUPE_IV';
export type AppreciationQualiteMaternelle = 'TB' | 'B' | 'M' | 'MAV'; // Très Bien, Bien, Moyen, Médiocre/À Veiller
export type AppreciationCouleurMaternelle = 'VERT' | 'BLEU' | 'JAUNE' | 'ROUGE';

export interface Discipline {
  id: string;
  nom: string;
  code: string;
  coefficient: number;
  maxScore: number; // Max Période (ou Max Trimestre pour la maternelle)
  maxExamen?: number; // Max Examen = Max Période * 2
  maxSemestre?: number; // Max Semestre = Max Période * 4
  maxAnnuel?: number; // Max Annuel = Max Période * 8 (ou Max Trimestre * 3 pour Maternelle)
  volumeHoraire?: number; // Volume horaire hebdomadaire en heures (ex: 2h, 4h, 8h)
  isOptionMajora?: boolean; // Branche majeure de l'option (seuil minimum 50% obligatoire)
  categorie: 'SCIENCES' | 'SCIENCES_EXACTES' | 'LANGUES' | 'SCIENCES_HUMAINES' | 'CULTURE_GENERALE' | 'TECHNIQUE_PROF' | 'EVEIL_ART' | 'PRATIQUE' | 'OPTION' | string;
  cycleCode?: 'MATERNELLE' | 'PRIMAIRE' | 'SECONDAIRE_CTEB' | 'HUMANITES' | string;
  optionCode?: string; // ex: 'COMMERCIALE', 'SECRETARIAT', 'SCIENTIFIQUE', 'LATIN_PHILO', 'PEDAGOGIE', 'INFORMATIQUE', 'ELECTRICITE', 'COUPE_COUTURE', 'AGRICULTURE', 'TRONC_COMMUN'
  groupeMaternelle?: GroupeActiviteMaternelle; // Groupe officiel pour les activités de maternelle (Groupe I à IV)
  enseignantId?: string; // Professeur titulaire assigné au cours
  enseignantNom?: string; // Nom d'affichage de l'enseignant
  classeIds?: string[]; // Classes ciblées par ce cours
  niveau?: string; // Ex: '7EME', '8EME', '1ERE_HUM', '2EME_HUM', '3EME_HUM', '4EME_HUM'
  ordre?: number;
}

export type TypeEvaluation =
  | 'INTERROGATION'
  | 'DEVOIR'
  | 'EXERCICE_CONTROLE'
  | 'EXAMEN'
  | 'EXAMEN_BLANC'
  | 'PRATIQUE'
  | 'PROJET'
  | 'COMPOSITION';

export type StatutCote =
  | 'BROUILLON'
  | 'SOUMIS'
  | 'VALIDE_TITULAIRE'
  | 'REJETE_TITULAIRE'
  | 'VALIDE_DE'
  | 'REJETE_DE';

export interface EpreuveScolaire {
  id: string;
  titre: string;
  type: 'INTERROGATION' | 'EXAMEN' | 'EXERCICE_CONTROLE' | 'DEVOIR' | 'TRAVAIL_PRATIQUE';
  cible: 'PERIODE' | 'EXAMEN';
  periode: 'P1' | 'P2' | 'EX1' | 'P3' | 'P4' | 'EX2';
  cycleId: string;
  classeId: string;
  nomClasse: string;
  optionCode?: string;
  matiereId: string;
  nomMatiere: string;
  professeurId: string;
  nomProfesseur: string;
  schoolYearId?: string;
  dateEpreuve: string; // Date de passation / administration de l'épreuve
  dateEmission?: string; // Date d'émission / de définition du sujet
  dateRemise?: string; // Date limite de remise des devoirs / copies
  dateDerogation?: string; // Date de dérogation programmée / session de rattrapage
  maxPoints: number;
  statut: 'PROGRAMMEE' | 'EN_COURS' | 'CORRIGEE' | 'PUBLIEE';
  validationStatut?: 'EN_ATTENTE' | 'VALIDEE' | 'REJETEE';
  valideParId?: string;
  valideParNom?: string;
  valideLe?: string;
  integreeRegistre?: boolean;
  remarques?: string;
}

export interface Cote {
  id: string;
  evaluationId?: string;
  eleveId: string;
  anneeScolaireId?: string;
  matiereId?: string;
  classeId?: string;
  optionCode?: string;
  enseignantId?: string;
  periode: string;
  type: TypeEvaluation;
  score: number;
  maxScore: number;
  poids?: number;
  dateCote?: string;
  titre?: string;
  libelle?: string;
  // Workflow cotes → titulaire → directeur des études
  statut?: StatutCote;
  soumisLe?: string;
  valideTitulaireLe?: string;
  valideDELe?: string;
  valideParTitulaireId?: string;
  valideParDEId?: string;
  commentaireValidation?: string;
  observation?: string;
  motifRejet?: string;
  // Traçabilité de la saisie et des corrections
  saisiLe?: string;
  saisiParId?: string;
  saisiParNom?: string;
  modifieLe?: string;
  modifieParNom?: string;
  /** Motif obligatoire lorsqu'une cote déjà enregistrée est corrigée. */
  correctionMotif?: string;
  historique?: { date: string; parId?: string; parNom?: string; ancien?: number | null; nouveau?: number | null; motif?: string }[];
}

export type StatutPresence = 'PRESENT' | 'ABSENT' | 'RETARD' | 'JUSTIFIE';
export type SessionPointage = 'MATIN' | 'APRES_MIDI' | 'JOURNEE';

export interface Presence {
  id: string;
  eleveId: string;
  anneeScolaireId?: string;
  classeId?: string;
  dateJour: string;
  session: SessionPointage;
  heureArrivee?: string;
  statut: StatutPresence;
  motif?: string;
  pointePar?: string;
  justificatif?: string;
}

export interface SchoolEvent {
  id: string;
  anneeScolaireId?: string;
  titre: string;
  subtitre?: string;
  dateDebut: string;
  dateFin?: string;
  categorie: 'RENTRÉE_CLÔTURE' | 'EXAMENS_JURY' | 'VACANCES' | 'FÉRIÉ' | 'AUTRE';
  publicCible: 'TOUS' | 'MATERNELLE' | 'PRIMAIRE' | 'SECONDAIRE' | 'SECONDAIRE_EXETAT';
  highlight?: boolean;
}

export type VacationHoraire = 'MATIN' | 'APRES_MIDI' | 'SOIR' | 'SUR_MESURE';
export type JourSemaine = 'Lundi' | 'Mardi' | 'Mercredi' | 'Jeudi' | 'Vendredi' | 'Samedi';
export type BreakType = 'PAUSE_1' | 'PAUSE_2' | 'PAUSE_3';

export interface HoraireCreneau {
  id: string;
  schoolYearId?: string;
  vacation?: VacationHoraire;
  debut: string;
  fin: string;
  label: string;
  isBreak?: boolean;
  breakType?: BreakType;
  ordre?: number;
}

export type TypeActiviteHoraire = 'COURS' | 'SPORT' | 'TP_LABO' | 'RASSEMBLEMENT' | 'ETUDE' | 'CULTE' | 'AUTRE';

export interface ScheduleSlot {
  id: string;
  schoolYearId?: string;
  classeId: string;
  nomClasse: string;
  vacation: VacationHoraire;
  jour: JourSemaine;
  heureDebut: string;
  heureFin: string;
  matiereId: string;
  nomMatiere: string;
  professeurId?: string;
  nomProfesseur: string;
  salle: string;
  couleurBg?: string;
  typeActivite?: TypeActiviteHoraire;
  remarque?: string;
}

export interface BulletinEleve {
  eleve: Eleve;
  periode: string;
  anneeScolaire: string;
  cotesDisciplines: {
    nomDiscipline: string;
    coefficient: number;
    scoreInterro: number;
    scoreExamen: number;
    total: number;
    maxTotal: number;
    appreciation: string;
  }[];
  pointsTotaux: number;
  pointsMaxTotaux: number;
  pourcentage: number;
  rang: number;
  effectifClasse: number;
  scoreConduite: 'TB' | 'B' | 'M' | 'MAV';
  avisDirecteurEtudes: string;
  signaturePrefet: boolean;
}

export interface TypeFrais {
  id: string;
  titre: string; // Minerval, Frais d'Examen, Bus, Uniforme
  montant: number;
  devise: string;
  tranche: 'MENSUEL' | 'TRIMESTRIEL' | 'ANNUEL';
}

export interface FactureEleve {
  id: string;
  anneeScolaireId?: string;
  schoolYearId?: string;
  numeroFacture: string;
  eleveId?: string;
  studentId: string;
  classeId?: string;
  nomEleve: string;
  nomClasse: string;
  anneeScolaire: string;
  montantTotal: number;
  montantPaye: number;
  devise: string;
  statut: 'NON_PAYE' | 'PARTIEL' | 'PAYE';
  dateEcheance: string;
  lignes?: LigneFacture[];
}

export interface TransactionPaiement {
  id: string;
  anneeScolaireId?: string;
  invoiceId: string;
  eleveId?: string;
  studentId?: string;
  nomEleve: string;
  registrationNumber: string;
  montantPaye: number;
  devise: string;
  moyenPaiement: 'CASH' | 'BANK' | 'FLEXPAY_MPESA' | 'FLEXPAY_ORANGE' | 'FLEXPAY_AIRTEL' | 'FLUTTERWAVE_CARTE';
  reference: string;
  numeroRecu: string;
  dateCreation: string;
  nomCaissier: string;
  jetonQrCode: string;
  allocations?: Array<{ feeTypeId: string; trancheId?: string; montant: number }>;
  /** Traçabilité multi-devises (IAS 21 / SYSCOHADA) : devise et montant réellement saisis au guichet. */
  deviseSaisie?: string;
  montantSaisi?: number;
  /** Taux CDF pour 1 USD appliqué au moment de l'encaissement (figé). */
  tauxChange?: number;
}

export interface UserAccount {
  id: string;
  email: string;
  nom: string;
  prenom?: string;
  role: RôleSystème;
  staffId?: string;
  cyclesAssignes?: string[];
  classesAssignees?: string[];
  sallesAssignees?: string[];
  optionsAssignees?: string[];
  pinCode?: string;
  avatarUrl?: string;
  statut: 'ACTIF' | 'SUSPENDU' | 'INACTIF';
  telephone?: string;
  creeLe: string;
  derniereConnexion?: string;
  usernameGenerated?: string;
  generatedPassword?: string;
}

export interface DocumentScolaire {
  id: string;
  eleveId?: string;
  staffId?: string;
  ownerId?: string;
  anneeScolaireId?: string;
  type?: string;
  nomFichier?: string;
  fileName?: string;
  originalName?: string;
  mimeType?: string;
  category?: string;
  sizeBytes?: number;
  size?: number;
  storagePath?: string;
  url?: string;
  dateAjout?: string;
  taille?: string;
  isArchive?: boolean;
  archiveCount?: number;
  createdAt?: string;
  description?: string;
}

export type GradeEnseignant = 'AGREGE' | 'LICENCIE' | 'GRADUAT' | 'DES' | 'DOCTEUR' | 'AUTRE';
export type TypeContratPersonnel = 'PERMANENT' | 'VACATAIRE' | 'BENEVOLE' | 'INTERIMAIRE';

export interface MembrePersonnel {
  id: string;
  // Identité
  prenom: string;
  postnom?: string;
  nom: string;
  genre?: 'M' | 'F';
  dateNaissance?: string;
  lieuNaissance?: string;
  nationalite?: string;
  adresse?: string;
  // Contact
  telephone: string;
  telephoneSecondaire?: string;
  email: string;
  // Rôle & Fonction
  role: RôleSystème | 'ENSEIGNANT' | 'COMPTABLE' | 'PREFET' | 'SURVEILLANT' | 'DE' | 'ADMIN' | string;
  titreOfficiel?: string;
  // Qualification & Compétences
  grade?: GradeEnseignant;
  diplome?: string;
  specialite?: string;
  disciplines?: string[];          // matières enseignées
  qualitesCompetences?: string[];  // aptitudes & compétences pédagogiques
  // Affectation granulaire par cycle
  cyclePrincipal?: 'MATERNELLE' | 'PRIMAIRE' | 'SECONDAIRE';
  salleUniqueId?: string;           // Pour Maternelle/Primaire (enseignant unique titulaire de sa classe)
  estTitulaire?: boolean;
  classeTitulaireId?: string;
  classesTitularisees?: string[];   // Multi-titularisation possible par enseignant
  optionTitulaireCode?: string;
  coursAttribues?: string[];       // Pour le Secondaire : liste des IDs/noms des cours attribués
  classesAssignees?: string[];     // Classes secondaires où il enseigne
  cyclesAssignes?: string[];       // ex: ['MATERNELLE', 'PRIMAIRE', 'HUMANITES']
  sallesAssignees?: string[];
  optionsAssignees?: string[];      // ex: ['Math-Physique', 'Biologie-Chimie']
  // Contrat
  typeContrat?: TypeContratPersonnel;
  dateEmbauche?: string;
  dateFinContrat?: string;
  // Informations Médicales & Santé
  groupeSanguin?: 'A+' | 'A-' | 'B+' | 'B-' | 'O+' | 'O-' | 'AB+' | 'AB-';
  allergies?: string;
  antecedentsMedicaux?: string;
  medecinTraitant?: string;
  centreSanteRef?: string;
  // Urgences & Personnes de Référence
  contactUrgenceNom?: string;
  contactUrgenceLien?: string;     // ex: Époux/Épouse, Parent, Frère, Proche
  contactUrgenceTelephone?: string;
  contactUrgenceAdresse?: string;
  referenceProfessionnelle?: string;
  referenceContact?: string;       // Téléphone / Email du référent
  referenceOrganisme?: string;     // Établissement / Entreprise du référent
  personnelEnCharge?: string;      // Rôle ou équipe encadrée / Élèves sous responsabilité
  // État Civil Étendu & Famille
  etatCivil?: 'CELIBATAIRE' | 'MARIE' | 'VEUF' | 'DIVORCE';
  nomConjoint?: string;
  nombreEnfantsACharge?: number;
  nombreEnfantsEtablissement?: number;
  nomsEnfantsEtablissement?: string;
  // Coordonnées Bancaires & Mobile Money
  modeVersementSalaire?: 'BANQUE' | 'MOBILE_MONEY' | 'CASH_CAISSE';
  banqueNom?: string;               // ex: Rawbank, Equity BCDC, BOA, TMB
  numeroCompteBancaire?: string;
  mobileMoneyOperateur?: string;    // ex: M-Pesa, Orange Money, Airtel Money
  mobileMoneyNumero?: string;
  // Rémunération & Mode de Paie
  modeRemuneration?: 'SALAIRE_FIXE' | 'TAUX_HORAIRE' | 'MIXTE';
  tauxHoraireBase?: number;         // ex: 6.5 USD / heure
  tauxHoraireParNiveau?: Record<string, number>; // ex: { '7e CTEB': 5, '4e Humanites': 8 }
  volumeHoraireHebdo?: number;      // ex: 18h / semaine
  heuresPresteesMois?: number;       // ex: 72h prestées le mois en cours
  salaireBase: number;
  devise: string;
  // Identifiants officiels
  numeroMatriculeEPST?: string;
  matricule?: string;
  sexe?: 'M' | 'F';
  qualification?: string;
  photoUrl?: string;
  numeroINSS?: string;
  // Statut
  statut: 'ACTIF' | 'EN_CONGE' | 'SUSPENDU' | 'INACTIF';
  // Visuel
  avatarUrl?: string;
  notesBiographiques?: string;
  creeLe?: string;
  motDePasse?: string;
  password?: string;
}

// ─── FICHES DE PAIE (PERSONNEL) ─────────────────────────────────────────────
export interface LigneFichePaie {
  id: string;
  libelle: string;
  montant: number;
  devise: string;
  type: 'PRIME' | 'DEDUCTION' | 'AVANCE';
  categorie?: string;
}

export interface FichePaie {
  id: string;
  staffId: string;
  staffName: string;
  staffMatricule?: string;
  staffRole?: string;
  staffFunction?: string;
  staffBankAccount?: string;
  staffMobileMoney?: string;
  staffPaymentMode?: string;
  periode: string; // MM-YYYY
  schoolYearId?: string;
  anneeScolaire?: string;
  salaireBase: number;
  devise: string;
  heuresPrestees?: number;
  lignes: LigneFichePaie[];
  salaireBrut: number;
  totalPrimes: number;
  totalDeductions: number;
  totalAvances: number;
  salaireNet: number;
  modePaiement: 'CASH' | 'BANQUE' | 'MOBILE_MONEY';
  reference?: string;
  datePaiement?: string;
  caissier: string;
  statut: 'BROUILLON' | 'VALIDE' | 'PAYE';
  numeroFiche?: string;
  notes?: string;
  origineExpenseId?: string;
}

export type StatutAnnéeScolaire = 'EN_COURS' | 'CLOTUREE' | 'PLANIFIEE';

export interface LicenceOffline {
  hwid: string;
  typePlan: 'MENSUEL' | 'TRIMESTRIEL' | 'ANNUEL' | 'ESSAI_30';
  debutLe: string;
  expireLe: string;
  graceJusquAu: string;
  signatureEd25519: string;
  estValide: boolean;
  estEnPeriodeDeGrace: boolean;
  joursRestants: number;
}

export interface StatutSynchro {
  estEnLigne: boolean;
  derniereSynchroA: string;
  nombreEnAttente: number;
  tailleDbLocaleMo: number;
  etatSynchroCloud: 'INACTIF' | 'SYNCHRO_EN_COURS' | 'ERREUR' | 'HORS_LIGNE';
}

// ── SIGNALISATION & ATTRIBUTION DE LA MACHINE (POSTE LOCAL) ──
export type WorkstationMode =
  | 'SHARED'          // Poste partagé (tous les profils peuvent s'afficher)
  | 'DEDICATED_USER'   // Poste assigné à un utilisateur spécifique (masque les autres comptes)
  | 'DIRECTION_ONLY'  // Poste de Direction (Préfet, Directeur, Promoteur)
  | 'ROLE_RESTRICTED';// Restreint à un rôle spécifique

export interface WorkstationAssignment {
  stationId?: string;           // Identifiant machine ou HWID
  stationName?: string;         // Nom convivial ex: "Poste Salle des Profs 02", "Poste Bureau Direction"
  mode: WorkstationMode;
  assignedUserId?: string;      // ID de l'utilisateur assigné si DEDICATED_USER
  assignedUserEmail?: string;
  assignedUserName?: string;
  assignedUserRole?: RôleSystème;
  assignedRole?: RôleSystème;   // Si ROLE_RESTRICTED
  hideOtherAccounts?: boolean;  // Si true, masque les autres comptes sur l'écran de login
  allowDirectionOverride?: boolean; // Permet au Préfet/Directeur/Promoteur d'ouvrir une session direction
  updatedAt?: string;
  configuredBy?: string;
}

export interface ActualiteEnseignant {
  id: string;
  nomAuteur: string;
  roleAuteur: string;
  avatarUrl: string;
  titre: string;
  ilYA: string;
  type: 'SYLLABUS' | 'COTES_SOUMISES' | 'DEMANDE_CONGE';
  necessiteApprobation?: boolean;
}

export interface EvenementScolaire {
  id: string;
  dateJour: string; // ex: "12 OCT"
  titre: string;
  heureLieu: string;
}

// ─── Settings Module Types ────────────────────────────────────────────────────

export interface ConfigEtablissement {
  // Identité
  nomOfficiel: string;
  acronyme: string;
  devise: string; // Slogan/devise
  // Agrément EPST
  numeroAgrement: string;
  numeroIdentificationNationale: string;
  codeEPST: string;
  // Localisation
  province: string;
  territoireCommune: string;
  quartier: string;
  avenue: string;
  numero: string;
  // Contact
  telephone1: string;
  telephone2?: string;
  email: string;
  siteWeb?: string;
  // Direction
  nomPrefetDirecteur: string;
  nomDirecteurEtudes: string;
  nomCenseur?: string;
  nomSecrétaireGeneral?: string;
  // Financier
  deviseLocale: string;
  // Visuel
  logoUrl?: string;
  couleurPrimaire?: string;
  couleurSecondaire?: string;
}

export interface AnneeScolaire {
  id: string;
  libelle: string; // ex: "2025-2026"
  dateDebut: string;
  dateFin: string;
  debutTrimestre1: string;
  finTrimestre1: string;
  debutTrimestre2: string;
  finTrimestre2: string;
  debutTrimestre3: string;
  finTrimestre3: string;
  estActive: boolean;
  estArchivee: boolean;
}

export interface Salle {
  id: string;
  classId: string;
  nomSalle: string; // ex: "Salle 1", "Bloc A - S3"
  capacite: number;
  batiment?: string;
}

export interface OptionSecondaire {
  id: string;
  code: string; // ex: "MATH_PHY"
  nom: string; // ex: "Mathématiques-Physique"
  filiere: 'GENERALES' | 'TECHNIQUES' | 'PROFESSIONNELLES';
  description?: string;
}

export interface MatièreEPST {
  id: string;
  code: string; // ex: "FR", "MATH", "PHYS"
  nom: string;
  categorie: 'GENERALE' | 'SPECIFIQUE' | 'PRATIQUE' | 'RELIGIEUSE';
  optionsApplicables: string[]; // IDs des options ou ['ALL'] pour cours généraux
  coefficientDefaut: number;
  maxScoreDefaut: number;
  isActive: boolean; // L'admin peut la désactiver
}

export interface ClasseConfig {
  id: string;
  cycleId: string;
  optionId?: string; // Seulement pour humanités
  nom: string; // ex: "3ème Math-Physique A"
  effectifMax: number;
  salles: Salle[];
  professeurTitulaireNom?: string;
}

export interface FraisAnnexeConfig {
  id: string;
  intitule: string;
  montant: number;
  devise: string;
  obligatoire: boolean;
  typeFrais: string;
  priorite?: string;
  portee?: string;
  modePaiement?: 'UNIQUE' | 'MENSUEL' | 'TRIMESTRIEL' | 'SEMESTRIEL' | 'PERSONNALISE';
  nombreTranches?: number;
}

export interface SalleConfig {
  id: string;
  codeSalle: string;
  nomSalle: string;
  capacite: number;
  cycleCode: 'MATERNELLE' | 'PRIMAIRE' | 'SECONDAIRE_CTEB' | 'HUMANITES';
  batiment?: string;
  statut?: 'DISPONIBLE' | 'OCCUPEE' | 'MAINTENANCE';
}

export interface CycleConfig {
  id: string;
  code: 'MATERNELLE' | 'PRIMAIRE' | 'SECONDAIRE_CTEB' | 'HUMANITES';
  nom: string;
  actif: boolean;
  classesCount: number;
  sallesCount: number;
}

export interface GroupeEtudesConfig {
  cycleCode: 'MATERNELLE' | 'PRIMAIRE' | 'SECONDAIRE_CTEB' | 'HUMANITES' | string;  // Cycle concerné
  optionId?: string;       // Option (facultatif)
  salleId?: string;        // Salle (facultatif)
  session: 'MATIN' | 'APRES_MIDI';  // Session d'études
}

export interface AnneeScolaireConfig {
  id: string;
  nom: string;
  statut: 'EN_COURS' | 'CLOTUREE' | 'PLANIFIEE';
  debut: string;
  fin: string;
  nombreElevesTotal: number;
  fraisInscription: number;
  fraisConnexion: number;
  fraisReinscription: number;
  fraisCarte: number;
  fraisAnnexes: FraisAnnexeConfig[];
  cycles: CycleConfig[];
  options?: OptionConfig[];
  salles: SalleConfig[];
  groupesEtudes?: GroupeEtudesConfig[];  // Configuration des groupes d'études par cycle/option/salle
  semestres: { id: string; nom: string; statut: string; fin: string }[];
  periodes: { id: string; nom: string; debut: string; fin: string; type: 'PERIOD' | 'EXAM' }[];
}


export interface RolePermissions {
  role: RôleSystème;
  label: string;
  description: string;
  allowedTabs: string[];
  canEditConfig: boolean;
  canManageUsers: boolean;
  canManageFinance: boolean;
  canManagePedagogy: boolean;
  canEnterGrades: boolean;
}

// ─── Finance & Comptabilité ────────────────────────────────────────────────

export type CategorieFrais =
  | 'FRAIS_INSCRIPTION'
  | 'FRAIS_REINSCRIPTION'
  | 'FRAIS_MINERVAL'
  | 'FRAIS_CONNEXES'
  | 'FRAIS_KITS_EQUIPEMENTS'
  | 'FRAIS_BUS'
  | 'FRAIS_UNIFORME'
  | 'FRAIS_EXAMEN'
  | 'FRAIS_CARTE'
  | 'FRAIS_ACTIVITE'
  | 'AUTRE';

export type ModePaiementFrais = 'UNIQUE' | 'MENSUEL' | 'TRIMESTRIEL' | 'SEMESTRIEL' | 'PERSONNALISE';

export interface FraisTranche {
  id: string;
  nom: string;
  montant: number;
  devise: string;
  dateEcheance?: string;
  ordre: number;
}

export interface TypeFraisScolaire {
  id: string;
  code: string;
  nom: string;
  categorie: CategorieFrais;
  montant: number;
  devise: string;
  obligatoire: boolean;
  portee?: 'TOUS' | string;
  anneeScolaireId?: string;
  schoolYearId?: string;
  // Ciblage automatique
  cycleId?: 'TOUS' | 'MATERNELLE' | 'PRIMAIRE' | 'SECONDAIRE_CTEB' | 'HUMANITES' | string;
  classId?: string;       // ID de la classe spécifique (ciblage précis)
  salleId?: string;       // ID de la salle spécifique
  optionCode?: 'TOUS' | 'TRONC_COMMUN' | string;
  regime?: 'TOUS' | 'EXTERNE' | 'INTERNE' | 'SEMI_INTERNE';
  actif?: boolean;
  // Gestion des tranches (RDC : minerval par mois, etc.)
  modePaiement?: ModePaiementFrais;
  nombreTranches?: number;
  tranches?: FraisTranche[];
  priorite?: number;
  acceptePartialite?: boolean;
  payeALInscription?: boolean;
}

export interface LigneFacture {
  id: string;
  invoiceId: string;
  feeTypeId: string;
  trancheId?: string; // pour les frais échelonnés (mensualisés)
  nom: string;
  categorie: CategorieFrais;
  montant: number;
  devise: string;
  montantPaye?: number;
}

export interface OperationCaisse {
  id: string;
  date: string;
  libelle: string;
  motif?: string;
  description?: string;
  montant: number;
  devise: string;
  type: 'ENTREE' | 'SORTIE' | 'TRANSFERT';
  categorie: string;
  modePaiement: 'CASH' | 'BANQUE' | 'MOBILE_MONEY' | string;
  reference?: string;
  caissier: string;
  validePar?: string;
  pieceJustificative?: string;
  beneficiaire?: string;
  anneeScolaireId?: string;
  schoolYearId?: string;
  cycleId?: string;
  classId?: string;
  salleId?: string;
  optionCode?: string;
  origine?: 'PAYMENT' | 'EXPENSE' | 'MANUAL' | 'PAYROLL';
  origineId?: string;
}

export type DepenseCaisse = OperationCaisse;

export type TypeCompteComptable = 'ACTIF' | 'PASSIF' | 'CAPITAUX' | 'CHARGE' | 'PRODUIT';

export interface CompteComptable {
  id: string;
  code: string;
  nom: string;
  type: TypeCompteComptable;
  parentId?: string;
  actif: boolean;
}

export interface JournalComptable {
  id: string;
  code: string;
  nom: string;
  type: 'ACHATS' | 'VENTES' | 'CAISSE' | 'BANQUE' | 'OD' | 'PAYE';
  actif: boolean;
}

export interface LigneEcriture {
  id: string;
  ecritureId?: string;
  compteId: string;
  compteCode?: string;
  compteNom?: string;
  debit: number;
  credit: number;
  devise?: string;
  libelle?: string;
}

export interface EcritureComptable {
  id: string;
  journalId: string;
  journalCode?: string;
  date: string;
  reference: string;
  libelle: string;
  piece?: string;
  devise?: string;
  lignes: LigneEcriture[];
}

export interface BudgetPrevisionnel {
  id: string;
  schoolYearId?: string;
  periode: string; // ex: 2025-01, T1-2025, 2025
  dateDebut?: string;
  dateFin?: string;
  categorie: string;
  type: 'REVENU' | 'DEPENSE';
  /** Précision comptable : revenu, charge fixe ou charge dynamique (variable) */
  nature?: 'REVENU' | 'CHARGE_FIXE' | 'CHARGE_DYNAMIQUE';
  /** Fréquence de la ligne ou du modèle */
  frequence?: 'PONCTUEL' | 'MENSUEL' | 'TRIMESTRIEL' | 'ANNUEL';
  /** True si la ligne/modèle se renouvelle automatiquement d'une période sur l'autre */
  renouvelable?: boolean;
  /** Identifiant de regroupement pour les séries générées automatiquement */
  modeleId?: string;
  /** Index de la période dans une série (0-based) */
  periodeIndex?: number;
  montant: number;
  devise: string;
  note?: string;
}

export interface NoteFraisProfessionnel {
  id: string;
  staffId?: string;
  staffName?: string;
  schoolYearId?: string;
  dateNote: string;
  categorie: string;
  description?: string;
  montant: number;
  devise: string;
  justificatif?: string;
  statut: 'SOUMIS' | 'VALIDE' | 'REJETE' | 'REMBOURSE';
  validePar?: string;
  dateValidation?: string;
  commentaireValidation?: string;
  observation?: string;
  motifRejet?: string;
  montantRembourse?: number;
  dateRemboursement?: string;
  modeRemboursement?: string;
  referenceRemboursement?: string;
  creePar?: string;
  dateCreation?: string;
}

export interface HistoriqueEnvoiFacture {
  id: string;
  invoiceId?: string;
  methode: 'EMAIL' | 'SMS' | 'WHATSAPP' | 'PRINT' | 'DOWNLOAD' | 'SHARE';
  destinataire?: string;
  contact?: string;
  statut?: 'SIMULE' | 'ENVOYE' | 'ERREUR';
  dateEnvoi?: string;
  message?: string;
}

// ─── Audit & Contrôle d'Accès ─────────────────────────────────────────────────

export type ActionAudit =
  | 'CONNEXION'
  | 'DECONNEXION'
  | 'CREATION'
  | 'MODIFICATION'
  | 'SUPPRESSION'
  | 'PAIEMENT'
  | 'EXPORT'
  | 'IMPRESSION'
  | 'CONSULTATION';

export interface AuditLogEntry {
  id: string;
  userId?: string;
  userNom?: string;
  userRole?: string;
  action: ActionAudit | string;
  module?: string;         // ex: 'FINANCE', 'ELEVES', 'FRAIS', 'USERS'
  entite?: string;         // ex: 'FactureEleve', 'TypeFraisScolaire'
  entiteId?: string;       // ID de l'entité concernée
  details?: Record<string, any>;
  createdAt: string;
}

// ─── App Settings, Apparence, Sauvegardes ─────────────────────────────────────

export interface ThemeConfig {
  accentColor: string;                 // ex: '#6366f1'
  appearance: 'light' | 'dark' | 'system';
  fontScale: 'small' | 'medium' | 'large' | 'auto';
  density: 'compact' | 'comfortable';
  fontFamily: 'sans' | 'serif' | 'mono';
  borderRadius?: 'sharp' | 'rounded' | 'extra'; // 'extra' = plus arrondi
  reducedMotion?: boolean;
  highContrast?: boolean;
  customColors?: Record<string, string>;
}

export interface BackupEntry {
  id: string;
  name: string;
  path: string;
  size: number;
  createdAt: string;
  type: 'MANUAL' | 'AUTO' | 'ON_EXIT';
  compressed: boolean;
}

export interface BackupConfig {
  enabled: boolean;
  autoBackup: boolean;
  autoBackupIntervalMinutes: number;
  maxBackups: number;
  compressBackups: boolean;
  backupFolder?: string;
  lastAutoBackup?: string;
  includeDocuments?: boolean;
}

export interface UserPreferences {
  defaultTab?: string;
  compactLists?: boolean;
  defaultPageSize?: number;
  emailNotifications?: boolean;
  sessionTimeoutMinutes?: number;
  landingPage?: string;
  language?: 'fr';
  sidebarCollapsed?: boolean;
}

export interface AppSettings {
  themeConfig?: ThemeConfig;
  backupConfig?: BackupConfig;
  userPreferences?: Record<string, UserPreferences>;
  lastAutoBackup?: string;
}

// ─── Nouveaux Contrats Phase 2 (Délibérations, Visites EPST, Inventaire, Congés, Documents) ───

export type OfficialDocumentTemplateCode =
  // Direction Générale & Préfet des Études
  | 'RAPPORT_F1'
  | 'TABLEAU_SYNOPTIQUE'
  | 'REGISTRE_MATRICULE'
  | 'DOSSIER_INSCRIPTION'
  | 'ATTESTATION_ABANDON'
  | 'REGLEMENT_INTERIEUR'
  // Direction des Études & Pédagogie
  | 'LISTE_ELEVES'
  | 'FICHE_COTATION'
  | 'BULLETIN_SCOLAIRE'
  | 'PALMARES_ANNUEL'
  | 'PV_DELIBERATION'
  | 'EMPLOI_DU_TEMPS'
  | 'CAHIER_VISITES'
  | 'CHARGE_HORAIRE'
  | 'SUIVI_PROGRAMMES'
  // Titres Scolaires & Certifications
  | 'CERTIFICAT_SCOLARITE'
  | 'ATTESTATION_REUSSITE'
  | 'ATTESTATION_BONNE_CONDUITE'
  | 'FICHE_TRANSFERT'
  | 'CERTIFICAT_FIN_CYCLE'
  // Finances, Caisse & Comptabilité
  | 'RECU_PAIEMENT'
  | 'FACTURE_FRAIS'
  | 'RELEVE_COMPTE_ELEVE'
  | 'JOURNAL_CAISSE'
  | 'ETAT_CREANCES'
  | 'ETAT_FINANCIER'
  | 'BORDEREAU_VERSEMENT'
  // Ressources Humaines & Personnel
  | 'REGISTRE_PERSONNEL'
  | 'NOTIFICATION_AFFECTATION'
  | 'CONTRAT_ENSEIGNANT'
  | 'ATTESTATION_ADMIN'
  | 'BULLETIN_PAIE'
  | 'REGISTRE_CONGES_STAFF'
  // Direction de Discipline & Vie Scolaire
  | 'FICHE_PRESENCE'
  | 'FICHE_CONDUITE'
  | 'SANCTIONS_DISCIPLINE'
  | 'BILLET_ENTREE'
  | 'AUTORISATION_SORTIE'
  | 'FICHE_MEDICALE'
  // Patrimoine & Logistique
  | 'INVENTAIRE_SCOLAIRE'
  | 'INVENTAIRE_MANUELS';

export interface CongePersonnel {
  id: string;
  staffId: string;
  nomPersonnel: string;
  staffName?: string;
  rolePersonnel: string;
  staffRole?: string;
  typeConge: 'ANNUEL' | 'MALADIE' | 'MATERNITE' | 'CIRCONSTANCE' | 'ABSENCE_JUSTIFIEE';
  type?: 'ANNUEL' | 'MALADIE' | 'MATERNITE' | 'CIRCONSTANCE' | 'ABSENCE_JUSTIFIEE' | string;
  dateDebut: string;
  dateFin: string;
  nombreJours: number;
  nbJours?: number;
  motif: string;
  statut: 'EN_ATTENTE' | 'APPROUVE' | 'REFUSE';
  remplacant?: string;
  commentaireAdmin?: string;
  approuvePar?: string;
  dateDemande: string;
  schoolYearId?: string;
  documentJustificatifUrl?: string;
  documentJustificatifNom?: string;
  /** true = retenue appliquée sur le salaire (uniquement pour statut REFUSE) */
  impactePaie?: boolean;
}

export interface DeliberationSession {
  id: string;
  schoolYearId: string;
  classId: string;
  nomClasse: string;
  periode: 'ANNUEL' | 'S1' | 'S2' | 'T1' | 'T2' | 'T3';
  dateDeliberation: string;
  presidentJury: string;
  secretaireJury: string;
  membresJury: string[];
  rules: {
    seuilAdmission: number;
    seuilRepechage: number;
    maxEchecsLegers: number;
    seuilEchecGrave: number;
    autoriserEchecGrave: boolean;
  };
  overrides: Record<string, 'ADMIS' | 'ADMIS_REPECHAGE' | 'DOUBLE' | 'AJOURNE' | 'EXCLU'>;
  statistiques: {
    inscrits: number;
    participants: number;
    admis: number;
    repeches: number;
    doubles: number;
    ajournes: number;
    tauxReussite: number;
  };
  statut: 'BROUILLON' | 'VALIDE' | 'CLOTURE';
  pvNumero?: string;
  observations?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface VisitePedagogiqueEPST {
  id: string;
  schoolYearId?: string;
  dateVisite: string;
  heureDebut?: string;
  heureFin?: string;
  typeVisiteur: 'INSPECTEUR_EPST' | 'CHEF_ETABLISSEMENT' | 'CONSEILLER_PEDAGOGIQUE' | 'AUTORITE_TUTELLE' | 'AUTRE';
  nomVisiteur: string;
  qualiteVisiteur: string;
  enseignantId?: string;
  nomEnseignant: string;
  classeId?: string;
  nomClasse: string;
  matiereId?: string;
  nomMatiere: string;
  sujetLecon: string;
  pointsForts?: string;
  pointsAAmeliorer?: string;
  recommandations?: string;
  coteChiffree?: number;
  appreciationGlobale: 'EXCELLENT' | 'TRES_BIEN' | 'BIEN' | 'ASSEZ_BIEN' | 'PASSABLE' | 'INSUFFISANT';
  statutSuivi?: 'EN_ATTENTE' | 'APPLIQUE' | 'VERIFIE';
}

export interface ArticleInventaireScolaire {
  id: string;
  codeInventaire: string;
  designation: string;
  categorie: 'MOBILIER' | 'INFORMATIQUE' | 'LABORATOIRE' | 'MANUELS_SCOLAIRES' | 'EQUIPEMENT_SPORTIF' | 'BATIMENT' | 'AUTRE';
  quantite: number;
  etat: 'NEUF' | 'BON' | 'USAGE' | 'A_REPARER' | 'HORS_SERVICE';
  localisation: string;
  valeurUnitaire: number;
  devise: string;
  dateAcquisition?: string;
  sourceFinancement?: 'FONDS_PROPRES' | 'DOTATION_EPST' | 'DON' | 'SUBVENTION';
  observations?: string;
  schoolYearId?: string;
}
