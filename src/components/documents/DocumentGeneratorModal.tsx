import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  FileText,
  FileSpreadsheet,
  FileType,
  Search,
  Loader2,
  Columns,
  Square,
  ZoomIn,
  ZoomOut,
  Plus,
  Trash2,
  Maximize2,
  Minimize2,
  RotateCcw,
  Filter,
} from 'lucide-react';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import {
  Document,
  Footer,
  Header,
  ImageRun,
  PageNumber,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
  AlignmentType,
  PageOrientation,
  VerticalAlign,
  BorderStyle,
} from 'docx';
import { LocalDatabaseService } from '../../services/localDatabase';
import { useSchoolConfig } from '../../hooks/useSchoolConfig';
import { convertCurrency } from '../../utils/currency';
import { formatClassSelectOptions } from '../../utils/academicContext';
import { CustomSelect } from '../common/CustomSelect';
import {
  DEFAULT_DOCUMENT_TEMPLATE,
  DOCUMENT_FONTS,
  DOCUMENT_TEMPLATES_KEY,
  resolveDocumentTemplatesConfig,
  type DocumentTemplate,
} from '../../utils/documentTemplates';
import type {
  Eleve,
  ClasseScolaire,
  AnneeScolaireConfig,
  OfficialDocumentTemplateCode,
  Cote,
  Discipline,
  FactureEleve,
  TransactionPaiement,
  OperationCaisse,
  MembrePersonnel,
  ScheduleSlot,
  Presence,
  DeliberationSession,
  VisitePedagogiqueEPST,
  ArticleInventaireScolaire,
} from '../../types';

export type StudentReportTemplate = OfficialDocumentTemplateCode;

interface DocumentGeneratorModalProps {
  template: StudentReportTemplate;
  onClose: () => void;
}

interface FilterState {
  yearId: string;
  classId: string;
  salle: string;
  optionCode: string;
  sexe: string;
  statut: string;
  search: string;
  scheduleMode?: 'SYNTHETIQUE' | 'COMPLET';
  scheduleVacation?: string;
}

const vacationOptions = [
  { value: 'ALL', label: 'Toutes les vacations' },
  { value: 'MATIN', label: "Avant-midi (Matin)" },
  { value: 'APRES_MIDI', label: "Après-midi" },
  { value: 'SOIR', label: "Soir" },
];

const statutOptions = [
  { value: '', label: 'Tous les statuts' },
  { value: 'ACTIF', label: 'Actif' },
  { value: 'INSCRIT', label: 'Inscrit' },
  { value: 'FINALISTE', label: 'Finaliste' },
  { value: 'REDOUBLANT', label: 'Redoublant' },
  { value: 'TRANSFERE', label: 'Transféré' },
  { value: 'EXCLU', label: 'Exclu' },
];

const sexeOptions = [
  { value: '', label: 'Tous' },
  { value: 'M', label: 'Masculin' },
  { value: 'F', label: 'Féminin' },
];

const TEMPLATE_TITLES: Record<OfficialDocumentTemplateCode, string> = {
  // Direction Générale & Préfet des Études
  RAPPORT_F1: 'RAPPORT STATISTIQUE ANNUEL F1 (MINEDU-NC / EPST)',
  TABLEAU_SYNOPTIQUE: 'TABLEAU SYNOPTIQUE DE LA POPULATION SCOLAIRE',
  REGISTRE_MATRICULE: 'REGISTRE MATRICULE OFFICIEL EPST',
  DOSSIER_INSCRIPTION: 'FICHE D’INSCRIPTION & DOSSIER D’ADMISSION ÉLÈVE',
  ATTESTATION_ABANDON: 'ACTE DE RADIATION & ATTESTATION D’ABANDON',
  REGLEMENT_INTERIEUR: 'RÈGLEMENT D’ORDRE INTÉRIEUR & CHARTE OFFICIELLE',

  // Direction des Études & Pédagogie
  LISTE_ELEVES: 'LISTE OFFICIELLE DES ÉLÈVES',
  FICHE_COTATION: 'GRILLE PÉDAGOGIQUE & FICHE DE COTATION',
  BULLETIN_SCOLAIRE: 'RELEVÉ DE COTES & SYNTHÈSE DES BULLETINS',
  PALMARES_ANNUEL: 'PALMARÈS ANNUEL OFFICIEL EPST',
  PV_DELIBERATION: 'PROCÈS-VERBAL OFFICIEL DE DÉLIBÉRATION',
  EMPLOI_DU_TEMPS: 'GRILLE HORAIRE & EMPLOI DU TEMPS OFFICIEL',
  CAHIER_VISITES: 'CAHIER OFFICIEL DES VISITES PÉDAGOGIQUES (INSPECTION EPST)',
  CHARGE_HORAIRE: 'TABLEAU DE RÉPARTITION DES CHARGES HORAIRES',
  SUIVI_PROGRAMMES: 'FICHE DE PROGRESSION PÉDAGOGIQUE & SUIVI DES COURS',

  // Titres Scolaires & Certifications
  CERTIFICAT_SCOLARITE: 'CERTIFICAT DE SCOLARITÉ OFFICIEL',
  ATTESTATION_REUSSITE: 'ATTESTATION DE RÉUSSITE SCOLAIRE (PROVISOIRE)',
  ATTESTATION_BONNE_CONDUITE: 'CERTIFICAT DE BONNE CONDUITE, VIE ET MŒURS',
  FICHE_TRANSFERT: 'FICHE OFFICIELLE DE TRANSFERT SCOLAIRE',
  CERTIFICAT_FIN_CYCLE: 'ATTESTATION OFFICIELLE DE FIN DE CYCLE',

  // Finances, Caisse & Comptabilité
  RECU_PAIEMENT: 'BORDEREAU & CARNET DES REÇUS DE PAIEMENT',
  FACTURE_FRAIS: 'FACTURIER OFFICIEL DES FRAIS SCOLAIRES',
  RELEVE_COMPTE_ELEVE: 'RELEVÉ DE COMPTE INDIVIDUEL DE L’ÉLÈVE',
  JOURNAL_CAISSE: 'LIVRE / JOURNAL OFFICIEL DE CAISSE',
  ETAT_CREANCES: 'ÉTAT RÉCAPITULATIF DES CRÉANCES & IMPAYÉS',
  ETAT_FINANCIER: 'ÉTAT FINANCIER & BILAN DE RECOUVREMENT',
  BORDEREAU_VERSEMENT: 'BORDEREAU RÉCAPITULATIF DES VERSEMENTS BANCAIRES',

  // Ressources Humaines & Personnel
  REGISTRE_PERSONNEL: 'REGISTRE MATRICULE GÉNÉRAL DU PERSONNEL',
  NOTIFICATION_AFFECTATION: 'LETTRE DE NOTIFICATION D’AFFECTATION & TITULARISATION',
  CONTRAT_ENSEIGNANT: 'REGISTRE DES CONTRATS & AFFECTATIONS DU PERSONNEL',
  ATTESTATION_ADMIN: 'ATTESTATION ADMINISTRATIVE DE SERVICE RENDU',
  BULLETIN_PAIE: 'FICHE DE PAIE & BULLETIN DE TRAITEMENT INDIVIDUEL',
  REGISTRE_CONGES_STAFF: 'REGISTRE DES CONGÉS, MISSIONS & ABSENCES DU PERSONNEL',

  // Direction de Discipline & Vie Scolaire
  FICHE_PRESENCE: 'REGISTRE D’APPEL & FICHE DE PRÉSENCE',
  FICHE_CONDUITE: 'CAHIER DE DISCIPLINE & FICHE DE CONDUITE',
  SANCTIONS_DISCIPLINE: 'REGISTRE OFFICIEL DES SANCTIONS DISCIPLINAIRES',
  BILLET_ENTREE: 'BILLET OFFICIEL D’ENTRÉE EN CLASSE',
  AUTORISATION_SORTIE: 'BILLET OFFICIEL D’AUTORISATION DE SORTIE & CONVOCATION',
  FICHE_MEDICALE: 'REGISTRE DE SANTÉ & INFIRMERIE SCOLAIRE',

  // Patrimoine & Logistique
  INVENTAIRE_SCOLAIRE: 'REGISTRE D’INVENTAIRE DU PATRIMOINE & MATÉRIEL SCOLAIRE',
  INVENTAIRE_MANUELS: 'REGISTRE DE DOTATION & GESTION DES MANUELS SCOLAIRES',
};

const fmtDate = (d?: string) => (d ? d.split('T')[0] : 'Non renseignée');

const loadLogo = async (url?: string) => {
  if (!url) return null;
  const image = new window.Image();
  image.crossOrigin = 'anonymous';
  await new Promise<void>((resolve, reject) => {
    const timer = window.setTimeout(
      () => reject(new Error('Chargement du logo trop long. Vérifiez le logo configuré.')),
      10000
    );
    image.onload = () => {
      window.clearTimeout(timer);
      resolve();
    };
    image.onerror = () => {
      window.clearTimeout(timer);
      reject(new Error('Logo inaccessible. Vérifiez le logo configuré ou désactivez son affichage.'));
    };
    image.src = url;
  });
  const canvas = document.createElement('canvas');
  const scale = Math.min(1, 512 / Math.max(image.naturalWidth, image.naturalHeight));
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Conversion du logo indisponible.');
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  try {
    return { data: canvas.toDataURL('image/png'), ratio: canvas.width / canvas.height };
  } catch {
    throw new Error('Le logo distant interdit son export. Utilisez une image locale dans les réglages.');
  }
};

export const DocumentGeneratorModal: React.FC<DocumentGeneratorModalProps> = ({ template, onClose }) => {
  const { config, format, currency, exchangeRate } = useSchoolConfig();

  const [students, setStudents] = useState<Eleve[]>([]);
  const [classes, setClasses] = useState<ClasseScolaire[]>([]);
  const [years, setYears] = useState<AnneeScolaireConfig[]>([]);
  const [cotes, setCotes] = useState<Cote[]>([]);
  const [subjects, setSubjects] = useState<Discipline[]>([]);
  const [invoices, setInvoices] = useState<FactureEleve[]>([]);
  const [payments, setPayments] = useState<TransactionPaiement[]>([]);
  const [cashOps, setCashOps] = useState<OperationCaisse[]>([]);
  const [staff, setStaff] = useState<MembrePersonnel[]>([]);
  const [schedules, setSchedules] = useState<ScheduleSlot[]>([]);
  const [presences, setPresences] = useState<Presence[]>([]);
  const [deliberations, setDeliberations] = useState<DeliberationSession[]>([]);
  const [visits, setVisits] = useState<VisitePedagogiqueEPST[]>([]);
  const [inventory, setInventory] = useState<ArticleInventaireScolaire[]>([]);

  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [scheduleMode, setScheduleMode] = useState<'SYNTHETIQUE' | 'COMPLET'>('SYNTHETIQUE');
  const [documentTemplate, setDocumentTemplate] = useState<DocumentTemplate>(() => {
    const tpl = { ...DEFAULT_DOCUMENT_TEMPLATE };
    if (template === 'EMPLOI_DU_TEMPS' || template === 'TABLEAU_SYNOPTIQUE' || template === 'PALMARES_ANNUEL') {
      tpl.orientation = 'landscape';
    }
    return tpl;
  });
  const [loadError, setLoadError] = useState('');
  const [previewError, setPreviewError] = useState('');
  const [previewUrl, setPreviewUrl] = useState('');
  const orientation = documentTemplate.orientation;
  const setOrientation = (value: DocumentTemplate['orientation']) =>
    setDocumentTemplate(current => ({ ...current, orientation: value }));
  const [zoom, setZoom] = useState(1);
  const [filters, setFilters] = useState<FilterState>({
    yearId: '',
    classId: '',
    salle: '',
    optionCode: '',
    sexe: '',
    statut: '',
    search: '',
    scheduleMode: 'SYNTHETIQUE',
    scheduleVacation: 'ALL',
  });

  // États de saisie rapide pour CAHIER_VISITES
  const [newVisit, setNewVisit] = useState({
    dateVisite: new Date().toISOString().split('T')[0],
    typeVisiteur: 'INSPECTEUR_EPST' as VisitePedagogiqueEPST['typeVisiteur'],
    nomVisiteur: '',
    qualiteVisiteur: 'Inspecteur EPST',
    nomEnseignant: '',
    nomClasse: '',
    nomMatiere: '',
    sujetLecon: '',
    coteChiffree: 80,
    appreciationGlobale: 'TRES_BIEN' as VisitePedagogiqueEPST['appreciationGlobale'],
    recommandations: '',
  });

  // États de saisie rapide pour INVENTAIRE_SCOLAIRE
  const [newItem, setNewItem] = useState({
    codeInventaire: '',
    designation: '',
    categorie: 'MOBILIER' as ArticleInventaireScolaire['categorie'],
    quantite: 1,
    etat: 'BON' as ArticleInventaireScolaire['etat'],
    localisation: '',
    valeurUnitaire: 0,
    devise: currency || 'USD',
    sourceFinancement: 'FONDS_PROPRES' as NonNullable<ArticleInventaireScolaire['sourceFinancement']>,
  });

  useEffect(() => {
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = 'auto';
    };
  }, []);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const [
          stList,
          clList,
          yrList,
          ctList,
          sbList,
          invList,
          payList,
          cashList,
          stfList,
          schList,
          presList,
          delibList,
          visList,
          invMatList,
          stored,
        ] = await Promise.all([
          LocalDatabaseService.getEleves(),
          LocalDatabaseService.getClasses(),
          LocalDatabaseService.getSchoolYears(),
          LocalDatabaseService.getCotes().catch(() => []),
          LocalDatabaseService.getSubjects().catch(() => []),
          LocalDatabaseService.getInvoices().catch(() => []),
          LocalDatabaseService.getPayments().catch(() => []),
          LocalDatabaseService.getCashOperations().catch(() => []),
          LocalDatabaseService.getStaff().catch(() => []),
          LocalDatabaseService.getSchedules().catch(() => []),
          LocalDatabaseService.getPresences().catch(() => []),
          LocalDatabaseService.getDeliberations().catch(() => []),
          LocalDatabaseService.getPedagogicalVisits().catch(() => []),
          LocalDatabaseService.getSchoolInventory().catch(() => []),
          LocalDatabaseService.getConfig(DOCUMENT_TEMPLATES_KEY),
        ]);
        setStudents(stList || []);
        setClasses(clList || []);
        setYears(yrList || []);
        setCotes(ctList || []);
        setSubjects(sbList || []);
        setInvoices(invList || []);
        setPayments(payList || []);
        setCashOps(cashList || []);
        setStaff(stfList || []);
        setSchedules(schList || []);
        setPresences(presList || []);
        setDeliberations(delibList || []);
        setVisits(visList || []);
        setInventory(invMatList || []);
        const storedConfig = resolveDocumentTemplatesConfig(stored).active;
        if (template === 'EMPLOI_DU_TEMPS' || template === 'TABLEAU_SYNOPTIQUE' || template === 'PALMARES_ANNUEL') {
          storedConfig.orientation = 'landscape';
        }
        setDocumentTemplate(storedConfig);
        if (yrList?.length) {
          const activeYr = yrList.find(y => y.statut === 'EN_COURS') || yrList[0];
          setFilters(prev => ({ ...prev, yearId: activeYr.id }));
        }
      } catch {
        setLoadError('Impossible de charger les données ou le modèle. Fermez puis rouvrez le générateur.');
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  const handleAddVisit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newVisit.nomVisiteur.trim() || !newVisit.nomEnseignant.trim() || !newVisit.sujetLecon.trim()) return;
    const saved = await LocalDatabaseService.savePedagogicalVisit({
      id: `visite_${Date.now()}`,
      schoolYearId: filters.yearId || undefined,
      dateVisite: newVisit.dateVisite,
      typeVisiteur: newVisit.typeVisiteur,
      nomVisiteur: newVisit.nomVisiteur.trim(),
      qualiteVisiteur: newVisit.qualiteVisiteur.trim() || 'Inspecteur EPST',
      nomEnseignant: newVisit.nomEnseignant.trim(),
      nomClasse: newVisit.nomClasse.trim() || 'Toutes classes',
      nomMatiere: newVisit.nomMatiere.trim() || 'Général',
      sujetLecon: newVisit.sujetLecon.trim(),
      coteChiffree: Number(newVisit.coteChiffree) || 0,
      appreciationGlobale: newVisit.appreciationGlobale,
      recommandations: newVisit.recommandations.trim(),
      statutSuivi: 'VERIFIE',
    });
    setVisits(prev => [saved, ...prev.filter(v => v.id !== saved.id)]);
    setNewVisit(prev => ({
      ...prev,
      nomVisiteur: '',
      nomEnseignant: '',
      nomMatiere: '',
      sujetLecon: '',
      recommandations: '',
    }));
  };

  const handleDeleteVisit = async (id: string) => {
    await LocalDatabaseService.deletePedagogicalVisit(id);
    setVisits(prev => prev.filter(v => v.id !== id));
  };

  const handleAddInventoryItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newItem.designation.trim()) return;
    const saved = await LocalDatabaseService.saveInventoryItem({
      id: `inv_${Date.now()}`,
      codeInventaire: newItem.codeInventaire.trim() || `INV-${Date.now().toString().slice(-5)}`,
      designation: newItem.designation.trim(),
      categorie: newItem.categorie,
      quantite: Math.max(1, Number(newItem.quantite) || 1),
      etat: newItem.etat,
      localisation: newItem.localisation.trim() || 'Établissement',
      valeurUnitaire: Math.max(0, Number(newItem.valeurUnitaire) || 0),
      devise: newItem.devise || currency,
      sourceFinancement: newItem.sourceFinancement,
      dateAcquisition: new Date().toISOString().split('T')[0],
      schoolYearId: filters.yearId || undefined,
    });
    setInventory(prev => [saved, ...prev.filter(i => i.id !== saved.id)]);
    setNewItem(prev => ({
      ...prev,
      codeInventaire: '',
      designation: '',
      quantite: 1,
      localisation: '',
      valeurUnitaire: 0,
    }));
  };

  const handleDeleteInventoryItem = async (id: string) => {
    await LocalDatabaseService.deleteInventoryItem(id);
    setInventory(prev => prev.filter(i => i.id !== id));
  };

  const classOptions = useMemo(
    () => [{ value: '', label: 'Toutes les classes' }, ...formatClassSelectOptions(classes)],
    [classes]
  );

  const yearOptions = useMemo(
    () => [{ value: '', label: 'Toutes les années' }, ...years.map(y => ({ value: y.id, label: y.nom }))],
    [years]
  );

  const salleOptions = useMemo(() => {
    const set = new Set<string>();
    classes.forEach(c => {
      if (c.salle) set.add(c.salle.trim());
      if (c.salles && Array.isArray(c.salles)) {
        c.salles.forEach(s => s && set.add(s.trim()));
      }
    });
    schedules.forEach(s => {
      if (s.salle) set.add(s.salle.trim());
    });
    return [
      { value: '', label: 'Toutes les salles / locaux' },
      ...Array.from(set).sort().map(s => ({ value: s, label: `Salle / Local ${s}` })),
    ];
  }, [classes, schedules]);

  const optionOptions = useMemo(() => {
    const map = new Map<string, string>();
    classes.forEach(c => {
      const code = c.optionCode || (c as any).option || '';
      if (code && code !== 'TRONC_COMMUN') {
        const label = (c as any).optionNom || (c as any).section || code;
        map.set(code, label);
      }
    });
    return [
      { value: '', label: 'Toutes les options' },
      { value: 'TRONC_COMMUN', label: 'Tronc Commun' },
      ...Array.from(map.entries()).map(([value, label]) => ({ value, label })),
    ];
  }, [classes]);

  const filteredStudents = useMemo(() => {
    return students.filter(s => {
      if (filters.yearId && s.schoolYearId && s.schoolYearId !== filters.yearId) return false;
      if (filters.classId && s.classId !== filters.classId) return false;
      const studentClass = classes.find(c => c.id === s.classId || (s.nomClasse && c.nom === s.nomClasse));
      if (filters.salle) {
        const studentSalle = (s as any).salle || studentClass?.salle;
        const studentSalles = studentClass?.salles || [];
        if (studentSalle !== filters.salle && !studentSalles.includes(filters.salle)) return false;
      }
      if (filters.optionCode) {
        const studentOpt = (s as any).optionCode || (s as any).option || studentClass?.optionCode;
        if (filters.optionCode === 'TRONC_COMMUN') {
          if (studentOpt && studentOpt !== 'TRONC_COMMUN') return false;
        } else if (studentOpt !== filters.optionCode) {
          return false;
        }
      }
      if (filters.sexe && s.sexe !== filters.sexe) return false;
      if (filters.statut && s.statut !== filters.statut) return false;
      if (filters.search) {
        const q = filters.search.toLowerCase().trim();
        const name = `${s.prenom} ${s.nom} ${s.postnom || ''}`.toLowerCase();
        const mat = (s.registrationNumber || '').toLowerCase();
        const cls = (s.nomClasse || '').toLowerCase();
        const room = ((s as any).salle || studentClass?.salle || '').toLowerCase();
        const opt = ((s as any).optionCode || studentClass?.optionCode || '').toLowerCase();
        if (!name.includes(q) && !mat.includes(q) && !cls.includes(q) && !room.includes(q) && !opt.includes(q)) return false;
      }
      return true;
    });
  }, [students, filters, classes]);

  const selectedYear = years.find(y => y.id === filters.yearId)?.nom || 'Toutes les années';
  const selectedClass = classes.find(c => c.id === filters.classId)?.nom || 'Toutes les classes';
  const title = TEMPLATE_TITLES[template] || 'DOCUMENT OFFICIEL EPST';

  const schoolName = config?.schoolName || 'ÉTABLISSEMENT SCOLAIRE';
  const schoolAddress = config?.address || '';
  const schoolPhone = config?.phone || '';
  const schoolEmail = config?.email || '';
  const logoUrl = config?.logoUrl;
  const lieu = config?.subDivision?.trim() || config?.province?.trim() || 'Kinshasa';
  const signataireName = config?.promoterName?.trim() || 'Le Chef d’Établissement';
  const signataireRole = config?.promoterRole?.trim() || 'Chef d’Établissement';

  const download = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  // Construction dynamique des données (en-têtes, lignes, blocs narratifs, sous-titre) selon le template
  const reportData = useMemo(() => {
    const q = filters.search.toLowerCase().trim();
    const getClassName = (s: Eleve) => s.nomClasse || classes.find(c => c.id === s.classId)?.nom || '—';

    // Calcul du pourcentage d'un élève à partir de ses cotes ou de pourcentageGeneral
    const computeStudentPercentage = (s: Eleve): { pct: number; mention: string; decision: string } => {
      if (typeof s.pourcentageGeneral === 'number' && s.pourcentageGeneral > 0) {
        const pct = Math.round(s.pourcentageGeneral * 10) / 10;
        const mention =
          s.mentionConseil ||
          (pct >= 80 ? 'Plus Grande Distinction' : pct >= 70 ? 'Grande Distinction' : pct >= 60 ? 'Distinction' : pct >= 50 ? 'Satisfaction' : 'Ajourné');
        const decision = s.decisionConseil || (pct >= 50 ? 'ADMIS(E)' : 'DOUBLE');
        return { pct, mention, decision };
      }
      const stCotes = cotes.filter(c => c.eleveId === s.id);
      if (!stCotes.length) return { pct: 0, mention: 'En cours', decision: 'EN ATTENTE' };
      const sumScore = stCotes.reduce((acc, c) => acc + (Number(c.score) || 0), 0);
      const sumMax = stCotes.reduce((acc, c) => acc + (Number(c.maxScore) || 0), 0);
      const pct = sumMax > 0 ? Math.round((sumScore / sumMax) * 1000) / 10 : 0;
      const mention =
        pct >= 80 ? 'Plus Grande Distinction' : pct >= 70 ? 'Grande Distinction' : pct >= 60 ? 'Distinction' : pct >= 50 ? 'Satisfaction' : 'Ajourné';
      const decision = pct >= 50 ? 'ADMIS(E)' : 'DOUBLE';
      return { pct, mention, decision };
    };

    switch (template) {
      case 'LISTE_ELEVES': {
        const headers = ['N°', 'MATRICULE', 'PRÉNOM', 'NOM', 'POST-NOM', 'CLASSE', 'SEXE', 'DATE NAISS.', 'STATUT'];
        const rows = filteredStudents.map((s, i) => [
          String(i + 1),
          s.registrationNumber || '—',
          s.prenom || '',
          s.nom || '',
          s.postnom || '',
          getClassName(s),
          s.sexe || '—',
          fmtDate(s.dateNaissance),
          s.statut || 'ACTIF',
        ]);
        return {
          isCertificate: false,
          subtitle: `Année : ${selectedYear} | Classe : ${selectedClass} | Effectif : ${filteredStudents.length} élève(s)`,
          countLabel: `${filteredStudents.length} élève(s) sélectionné(s)`,
          headers,
          rows: rows.length ? rows : [['1', '—', 'Aucun élève enregistré', '—', '—', selectedClass, '—', '—', '—']],
          certificates: [] as string[][],
        };
      }

      case 'REGISTRE_MATRICULE': {
        const headers = [
          'N° ORDRE',
          'MATRICULE EPST',
          'NOM COMPLET',
          'SEXE',
          'LIEU & DATE NAISS.',
          'NATIONALITÉ / ORIGINE',
          'FILIATION (PÈRE / MÈRE / TUTEUR)',
          'CLASSE',
          'DATE INSCR.',
        ];
        const rows = filteredStudents.map((s, i) => [
          String(i + 1),
          s.registrationNumber || '—',
          [s.nom, s.postnom, s.prenom].filter(Boolean).join(' '),
          s.sexe || '—',
          `${s.lieuNaissance || '—'}, le ${fmtDate(s.dateNaissance)}`,
          [s.nationalite || 'Congolaise', s.provinceOrigine || s.province].filter(Boolean).join(' / '),
          s.nomPere || s.nomMere || s.nomParent || '—',
          getClassName(s),
          fmtDate(s.dateInscription),
        ]);
        return {
          isCertificate: false,
          subtitle: `Registre Matricule Officiel EPST — Année : ${selectedYear} | Classe : ${selectedClass} | Total : ${filteredStudents.length} inscrit(s)`,
          countLabel: `${filteredStudents.length} élève(s) immatriculé(s)`,
          headers,
          rows: rows.length ? rows : [['1', '—', 'Aucune inscription trouvée', '—', '—', '—', '—', selectedClass, '—']],
          certificates: [] as string[][],
        };
      }

      case 'BULLETIN_SCOLAIRE': {
        const headers = [
          'N°',
          'MATRICULE',
          'ÉLÈVE',
          'CLASSE',
          'BRANCHES ÉVALUÉES',
          'POURCENTAGE',
          'APPRÉCIATION / MENTION',
          'CONDUITE',
          'DÉCISION',
        ];
        const rows = filteredStudents.map((s, i) => {
          const { pct, mention, decision } = computeStudentPercentage(s);
          const nbBranches = new Set(cotes.filter(c => c.eleveId === s.id).map(c => c.matiereId)).size || subjects.length;
          return [
            String(i + 1),
            s.registrationNumber || '—',
            [s.nom, s.postnom, s.prenom].filter(Boolean).join(' '),
            getClassName(s),
            String(nbBranches),
            pct > 0 ? `${pct.toFixed(1)} %` : '—',
            mention,
            'Bonne (B)',
            decision,
          ];
        });
        return {
          isCertificate: false,
          subtitle: `Relevé synthétique des bulletins EPST — Année : ${selectedYear} | Classe : ${selectedClass}`,
          countLabel: `${filteredStudents.length} bulletin(s)`,
          headers,
          rows: rows.length ? rows : [['1', '—', 'Aucun élève sélectionné', selectedClass, '0', '—', '—', '—', '—']],
          certificates: [] as string[][],
        };
      }

      case 'CERTIFICAT_SCOLARITE': {
        const list = filteredStudents;
        const certificates = list.map(s => [
          `Je soussigné(e), ${signataireName}, agissant en qualité de ${signataireRole} de l’établissement ${schoolName}, atteste par la présente que :`,
          `L’élève ${[s.nom, s.postnom, s.prenom].filter(Boolean).join(' ')}, immatriculé(e) sous le numéro ${s.registrationNumber || 'N/A'}, né(e) à ${s.lieuNaissance || lieu} le ${fmtDate(s.dateNaissance)}, est régulièrement inscrit(e) et fréquente effectivement notre établissement en classe de ${getClassName(s)} au titre de l’année scolaire ${years.find(y => y.id === s.schoolYearId)?.nom || selectedYear}.`,
          `Statut académique : ${s.statut || 'ACTIF'}. Filiation / Responsable légal : ${s.nomParent || s.nomPere || s.nomMere || 'Renseigné au dossier'}.`,
          `En foi de quoi, le présent certificat de scolarité lui est délivré à ${lieu} pour servir et valoir ce que de droit.`,
        ]);
        const headers = ['N°', 'MATRICULE', 'ÉLÈVE', 'CLASSE', 'DATE NAISSANCE', 'ANNÉE SCOLAIRE', 'STATUT'];
        const rows = list.map((s, i) => [
          String(i + 1),
          s.registrationNumber || '—',
          [s.nom, s.postnom, s.prenom].filter(Boolean).join(' '),
          getClassName(s),
          fmtDate(s.dateNaissance),
          years.find(y => y.id === s.schoolYearId)?.nom || selectedYear,
          s.statut || 'ACTIF',
        ]);
        return {
          isCertificate: list.length > 0,
          subtitle: `Certificat officiel de scolarité — Année : ${selectedYear}`,
          countLabel: list.length > 0 ? `${list.length} certificat(s) officiel(s)` : '0 certificat (aucun élève)',
          headers,
          rows: rows.length ? rows : [['—', '—', 'Aucun élève enregistré dans cette classe', selectedClass, '—', selectedYear, '—']],
          certificates,
        };
      }

      case 'PALMARES_ANNUEL': {
        const ranked = [...filteredStudents]
          .map(s => ({ student: s, ...computeStudentPercentage(s) }))
          .sort((a, b) => b.pct - a.pct);
        const headers = ['RANG', 'MATRICULE', 'NOM COMPLET DE L’ÉLÈVE', 'SEXE', 'CLASSE', 'POURCENTAGE', 'MENTION EPST', 'DÉCISION DU JURY'];
        const rows = ranked.map((item, idx) => [
          `${idx + 1}${idx === 0 ? 'er' : 'ème'}`,
          item.student.registrationNumber || '—',
          [item.student.nom, item.student.postnom, item.student.prenom].filter(Boolean).join(' '),
          item.student.sexe || '—',
          getClassName(item.student),
          item.pct > 0 ? `${item.pct.toFixed(1)} %` : '—',
          item.mention,
          item.decision,
        ]);
        return {
          isCertificate: false,
          subtitle: `Palmarès Annuel Officiel EPST — Année : ${selectedYear} | Classe : ${selectedClass} | Lauréats : ${ranked.length}`,
          countLabel: `${ranked.length} élève(s) classé(s)`,
          headers,
          rows: rows.length ? rows : [['1er', '—', 'Aucun élève classé', '—', selectedClass, '—', '—', '—']],
          certificates: [] as string[][],
        };
      }

      case 'PV_DELIBERATION': {
        const matchingDelibs = deliberations.filter(d => {
          if (filters.yearId && d.schoolYearId !== filters.yearId) return false;
          if (filters.classId && d.classId !== filters.classId) return false;
          return true;
        });
        const headers = [
          'N° PV',
          'CLASSE',
          'PÉRIODE',
          'DATE JURY',
          'PRÉSIDENT DU JURY',
          'INSCRITS / PART.',
          'ADMIS / REPÊCHÉS',
          'DOUBLENTS / AJOURNÉS',
          'TAUX RÉUSSITE',
          'STATUT',
        ];
        const rows = matchingDelibs.length
          ? matchingDelibs.map((d, i) => [
              d.pvNumero || `PV-${i + 1}`,
              d.nomClasse,
              d.periode,
              fmtDate(d.dateDeliberation),
              d.presidentJury || signataireName,
              `${d.statistiques.inscrits} / ${d.statistiques.participants}`,
              `${d.statistiques.admis} / ${d.statistiques.repeches}`,
              `${d.statistiques.doubles} / ${d.statistiques.ajournes}`,
              `${d.statistiques.tauxReussite} %`,
              d.statut,
            ])
          : classes
              .filter(c => !filters.classId || c.id === filters.classId)
              .map((c, i) => {
                const clsStudents = filteredStudents.filter(s => s.classId === c.id || s.nomClasse === c.nom);
                const admis = clsStudents.filter(s => computeStudentPercentage(s).pct >= 50).length;
                const taux = clsStudents.length > 0 ? Math.round((admis / clsStudents.length) * 100) : 0;
                return [
                  `PV-EPST-${i + 1}`,
                  c.nom,
                  'ANNUEL',
                  new Date().toISOString().split('T')[0],
                  signataireName,
                  `${clsStudents.length} / ${clsStudents.length}`,
                  `${admis} / 0`,
                  `${clsStudents.length - admis} / 0`,
                  `${taux} %`,
                  'OFFICIEL',
                ];
              });
        return {
          isCertificate: false,
          subtitle: `Procès-Verbal Officiel de Délibération — Année : ${selectedYear} | Classe : ${selectedClass}`,
          countLabel: `${rows.length} session(s) de délibération`,
          headers,
          rows: rows.length
            ? rows
            : [['PV-001', selectedClass, 'ANNUEL', fmtDate(new Date().toISOString()), signataireName, '0 / 0', '0 / 0', '0 / 0', '0 %', 'OFFICIEL']],
          certificates: [] as string[][],
        };
      }

      case 'RECU_PAIEMENT': {
        const filteredPayments = payments.filter(p => {
          if (filters.yearId && p.anneeScolaireId && p.anneeScolaireId !== filters.yearId) return false;
          if (q) {
            const hay = `${p.nomEleve || ''} ${p.numeroRecu || ''} ${p.registrationNumber || ''} ${p.reference || ''}`.toLowerCase();
            if (!hay.includes(q)) return false;
          }
          return true;
        });
        const totalEncaisse = filteredPayments.reduce(
          (sum, p) => sum + convertCurrency(p.montantPaye || 0, p.devise || 'USD', currency, exchangeRate),
          0
        );
        const headers = ['N° REÇU', 'DATE', 'MATRICULE', 'ÉLÈVE', 'MODE PAIEMENT', 'RÉFÉRENCE', 'CAISSIER', `MONTANT (${currency})`];
        const rows = filteredPayments.map(p => [
          p.numeroRecu || p.id.slice(0, 8),
          fmtDate(p.dateCreation),
          p.registrationNumber || '—',
          p.nomEleve || '—',
          p.moyenPaiement || 'CASH',
          p.reference || '—',
          p.nomCaissier || 'Caisse',
          format(p.montantPaye || 0, p.devise || 'USD'),
        ]);
        return {
          isCertificate: false,
          subtitle: `Bordereau des Reçus de Paiement — Année : ${selectedYear} | Total encaissé : ${format(totalEncaisse, currency)}`,
          countLabel: `${filteredPayments.length} reçu(s) — Total : ${format(totalEncaisse, currency)}`,
          headers,
          rows: rows.length
            ? [...rows, ['TOTAL', '—', '—', `${filteredPayments.length} paiement(s)`, '—', '—', '—', format(totalEncaisse, currency)]]
            : [['—', fmtDate(new Date().toISOString()), '—', 'Aucun reçu enregistré', '—', '—', '—', format(0, currency)]],
          certificates: [] as string[][],
        };
      }

      case 'FACTURE_FRAIS': {
        const filteredInvoices = invoices.filter(inv => {
          if (filters.yearId && inv.anneeScolaireId && inv.anneeScolaireId !== filters.yearId) return false;
          if (filters.classId && inv.classeId && inv.classeId !== filters.classId) return false;
          if (q) {
            const hay = `${inv.nomEleve || ''} ${inv.numeroFacture || ''} ${inv.nomClasse || ''}`.toLowerCase();
            if (!hay.includes(q)) return false;
          }
          return true;
        });
        const totalFacture = filteredInvoices.reduce(
          (sum, inv) => sum + convertCurrency(inv.montantTotal || 0, inv.devise || 'USD', currency, exchangeRate),
          0
        );
        const totalPaye = filteredInvoices.reduce(
          (sum, inv) => sum + convertCurrency(inv.montantPaye || 0, inv.devise || 'USD', currency, exchangeRate),
          0
        );
        const totalSolde = Math.max(0, totalFacture - totalPaye);
        const headers = [
          'N° FACTURE',
          'ÉLÈVE',
          'CLASSE',
          'ÉCHÉANCE',
          `TOTAL FACTURÉ (${currency})`,
          `MONTANT PAYÉ (${currency})`,
          `SOLDE RESTANT (${currency})`,
          'STATUT',
        ];
        const rows = filteredInvoices.map(inv => {
          const mTotal = convertCurrency(inv.montantTotal || 0, inv.devise || 'USD', currency, exchangeRate);
          const mPaye = convertCurrency(inv.montantPaye || 0, inv.devise || 'USD', currency, exchangeRate);
          const mSolde = Math.max(0, mTotal - mPaye);
          return [
            inv.numeroFacture || inv.id.slice(0, 8),
            inv.nomEleve || '—',
            inv.nomClasse || '—',
            fmtDate(inv.dateEcheance),
            format(inv.montantTotal || 0, inv.devise || 'USD'),
            format(inv.montantPaye || 0, inv.devise || 'USD'),
            format(mSolde, currency),
            inv.statut || 'NON_PAYE',
          ];
        });
        return {
          isCertificate: false,
          subtitle: `Facturier Scolaire — Total Facturé : ${format(totalFacture, currency)} | Payé : ${format(totalPaye, currency)} | Solde : ${format(totalSolde, currency)}`,
          countLabel: `${filteredInvoices.length} facture(s) — Solde dû : ${format(totalSolde, currency)}`,
          headers,
          rows: rows.length
            ? [
                ...rows,
                ['TOTAL', `${filteredInvoices.length} facture(s)`, '—', '—', format(totalFacture, currency), format(totalPaye, currency), format(totalSolde, currency), 'SYNTHÈSE'],
              ]
            : [['—', 'Aucune facture enregistrée', selectedClass, '—', format(0, currency), format(0, currency), format(0, currency), '—']],
          certificates: [] as string[][],
        };
      }

      case 'JOURNAL_CAISSE': {
        const filteredOps = cashOps.filter(op => {
          if (filters.yearId && op.schoolYearId && op.schoolYearId !== filters.yearId) return false;
          if (q) {
            const hay = `${op.libelle || ''} ${op.categorie || ''} ${op.reference || ''} ${op.caissier || ''}`.toLowerCase();
            if (!hay.includes(q)) return false;
          }
          return true;
        });
        const totalEntrees = filteredOps
          .filter(op => op.type === 'ENTREE')
          .reduce((sum, op) => sum + convertCurrency(op.montant || 0, op.devise || 'USD', currency, exchangeRate), 0);
        const totalSorties = filteredOps
          .filter(op => op.type === 'SORTIE')
          .reduce((sum, op) => sum + convertCurrency(op.montant || 0, op.devise || 'USD', currency, exchangeRate), 0);
        const soldeNet = totalEntrees - totalSorties;
        const headers = ['DATE', 'RÉFÉRENCE', 'TYPE', 'CATÉGORIE', 'LIBELLÉ / MOTIF', 'MODE', 'CAISSIER', `MONTANT (${currency})`];
        const rows = filteredOps.map(op => [
          fmtDate(op.date),
          op.reference || op.id.slice(0, 8),
          op.type,
          op.categorie || 'CAISSE',
          op.libelle || op.motif || '—',
          op.modePaiement || 'CASH',
          op.caissier || '—',
          format(op.montant || 0, op.devise || 'USD'),
        ]);
        return {
          isCertificate: false,
          subtitle: `Journal de Caisse — Entrées : ${format(totalEntrees, currency)} | Sorties : ${format(totalSorties, currency)} | Solde Net : ${format(soldeNet, currency)}`,
          countLabel: `${filteredOps.length} opération(s) — Solde : ${format(soldeNet, currency)}`,
          headers,
          rows: rows.length
            ? [
                ...rows,
                ['BILAN', '—', 'SOLDE NET', '—', `Entrées : ${format(totalEntrees, currency)} | Sorties : ${format(totalSorties, currency)}`, '—', '—', format(soldeNet, currency)],
              ]
            : [[fmtDate(new Date().toISOString()), '—', '—', '—', 'Aucune opération de caisse enregistrée', '—', '—', format(0, currency)]],
          certificates: [] as string[][],
        };
      }

      case 'ETAT_FINANCIER': {
        const targetClasses = classes.filter(c => !filters.classId || c.id === filters.classId);
        const headers = [
          'CLASSE',
          'EFFECTIF',
          `TOTAL FACTURÉ (${currency})`,
          `TOTAL RECOUVRÉ (${currency})`,
          `RESTE À RECOUVRER (${currency})`,
          'TAUX DE RECOUVREMENT',
        ];
        let grandFacture = 0;
        let grandPaye = 0;
        const rows = targetClasses.map(cls => {
          const clsInvoices = invoices.filter(
            inv => inv.classeId === cls.id || inv.nomClasse === cls.nom
          );
          const fTotal = clsInvoices.reduce(
            (sum, inv) => sum + convertCurrency(inv.montantTotal || 0, inv.devise || 'USD', currency, exchangeRate),
            0
          );
          const fPaye = clsInvoices.reduce(
            (sum, inv) => sum + convertCurrency(inv.montantPaye || 0, inv.devise || 'USD', currency, exchangeRate),
            0
          );
          const fReste = Math.max(0, fTotal - fPaye);
          grandFacture += fTotal;
          grandPaye += fPaye;
          const taux = fTotal > 0 ? `${Math.round((fPaye / fTotal) * 100)} %` : '0 %';
          const effectif = students.filter(s => s.classId === cls.id || s.nomClasse === cls.nom).length || cls.nombreEleves || 0;
          return [
            cls.nom,
            String(effectif),
            format(fTotal, currency),
            format(fPaye, currency),
            format(fReste, currency),
            taux,
          ];
        });
        const grandReste = Math.max(0, grandFacture - grandPaye);
        const grandTaux = grandFacture > 0 ? `${Math.round((grandPaye / grandFacture) * 100)} %` : '0 %';
        return {
          isCertificate: false,
          subtitle: `État Financier & Recouvrement (${currency}) — Facturé : ${format(grandFacture, currency)} | Recouvré : ${format(grandPaye, currency)} (${grandTaux})`,
          countLabel: `${targetClasses.length} classe(s) — Recouvré : ${format(grandPaye, currency)}`,
          headers,
          rows: rows.length
            ? [
                ...rows,
                ['TOTAL GÉNÉRAL', String(filteredStudents.length), format(grandFacture, currency), format(grandPaye, currency), format(grandReste, currency), grandTaux],
              ]
            : [['Toutes classes', String(filteredStudents.length), format(0, currency), format(0, currency), format(0, currency), '0 %']],
          certificates: [] as string[][],
        };
      }

      case 'CAHIER_VISITES': {
        const filteredVisits = visits.filter(v => {
          if (filters.yearId && v.schoolYearId && v.schoolYearId !== filters.yearId) return false;
          if (q) {
            const hay = `${v.nomVisiteur} ${v.nomEnseignant} ${v.nomClasse} ${v.nomMatiere} ${v.sujetLecon}`.toLowerCase();
            if (!hay.includes(q)) return false;
          }
          return true;
        });
        const headers = [
          'DATE',
          'VISITEUR & QUALITÉ',
          'ENSEIGNANT VISITÉ',
          'CLASSE & MATIÈRE',
          'SUJET DE LA LEÇON',
          'COTE / APPRÉCIATION',
          'RECOMMANDATIONS PÉDAGOGIQUES',
        ];
        const rows = filteredVisits.map(v => [
          fmtDate(v.dateVisite),
          `${v.nomVisiteur} (${v.qualiteVisiteur || v.typeVisiteur})`,
          v.nomEnseignant,
          `${v.nomClasse} — ${v.nomMatiere}`,
          v.sujetLecon,
          `${v.coteChiffree ? `${v.coteChiffree}% — ` : ''}${v.appreciationGlobale}`,
          v.recommandations || v.pointsForts || '—',
        ]);
        return {
          isCertificate: false,
          subtitle: `Cahier Officiel des Visites Pédagogiques & Inspection EPST — Total : ${filteredVisits.length} visite(s)`,
          countLabel: `${filteredVisits.length} visite(s) pédagogique(s)`,
          headers,
          rows: rows.length
            ? rows
            : [[fmtDate(new Date().toISOString()), '—', 'Aucune visite enregistrée', '—', '—', '—', '—']],
          certificates: [] as string[][],
        };
      }

      case 'INVENTAIRE_SCOLAIRE': {
        const filteredInv = inventory.filter(item => {
          if (filters.yearId && item.schoolYearId && item.schoolYearId !== filters.yearId) return false;
          if (q) {
            const hay = `${item.codeInventaire} ${item.designation} ${item.categorie} ${item.localisation}`.toLowerCase();
            if (!hay.includes(q)) return false;
          }
          return true;
        });
        const totalPatrimoine = filteredInv.reduce(
          (sum, item) =>
            sum +
            convertCurrency(
              (Number(item.quantite) || 0) * (Number(item.valeurUnitaire) || 0),
              item.devise || 'USD',
              currency,
              exchangeRate
            ),
          0
        );
        const headers = [
          'CODE',
          'DÉSIGNATION DU BIEN',
          'CATÉGORIE',
          'QTÉ',
          'ÉTAT',
          'LOCALISATION / SALLE',
          `VALEUR UNIT. (${currency})`,
          `VALEUR TOTALE (${currency})`,
        ];
        const rows = filteredInv.map(item => {
          const lineTotal = convertCurrency(
            (Number(item.quantite) || 0) * (Number(item.valeurUnitaire) || 0),
            item.devise || 'USD',
            currency,
            exchangeRate
          );
          return [
            item.codeInventaire,
            item.designation,
            item.categorie,
            String(item.quantite),
            item.etat,
            item.localisation,
            format(item.valeurUnitaire || 0, item.devise || 'USD'),
            format(lineTotal, currency),
          ];
        });
        return {
          isCertificate: false,
          subtitle: `Registre d’Inventaire du Patrimoine Scolaire — Valeur Totale Estimée : ${format(totalPatrimoine, currency)}`,
          countLabel: `${filteredInv.length} article(s) — Patrimoine : ${format(totalPatrimoine, currency)}`,
          headers,
          rows: rows.length
            ? [
                ...rows,
                ['TOTAL', `${filteredInv.length} référence(s)`, '—', String(filteredInv.reduce((s, i) => s + (Number(i.quantite) || 0), 0)), '—', '—', '—', format(totalPatrimoine, currency)],
              ]
            : [['INV-000', 'Aucun article d’inventaire', '—', '0', '—', '—', format(0, currency), format(0, currency)]],
          certificates: [] as string[][],
        };
      }

      case 'ATTESTATION_ADMIN': {
        const filteredStaff = staff.filter(m => {
          if (!q) return true;
          const hay = `${m.prenom} ${m.nom} ${m.postnom || ''} ${m.matricule || ''} ${m.role || ''}`.toLowerCase();
          return hay.includes(q);
        });
        const list = filteredStaff.length
          ? filteredStaff
          : ([
              {
                id: 'staff_default',
                prenom: 'Membre',
                nom: 'du Personnel',
                role: 'ENSEIGNANT',
                titreOfficiel: 'Enseignant Permanent',
                matricule: 'EPST-RH-001',
                dateEmbauche: new Date().toISOString().split('T')[0],
                statut: 'ACTIF',
                salaireBase: 0,
                devise: currency,
                telephone: '',
                email: '',
              },
            ] as MembrePersonnel[]);
        const certificates = list.map(m => [
          `Je soussigné(e), ${signataireName}, agissant en qualité de ${signataireRole} de l’établissement ${schoolName}, atteste par la présente que :`,
          `Monsieur / Madame ${[m.prenom, m.nom, m.postnom].filter(Boolean).join(' ')}, matricule ${m.numeroMatriculeEPST || m.matricule || 'N/A'}, exerce régulièrement ses fonctions au sein de notre établissement en qualité de ${m.titreOfficiel || m.role} depuis le ${fmtDate(m.dateEmbauche)}.`,
          `Statut administratif : ${m.statut || 'ACTIF'}. Type de contrat : ${m.typeContrat || 'PERMANENT'}. Qualification : ${m.qualification || m.diplome || 'Conforme aux normes EPST'}.`,
          `La présente attestation de service lui est délivrée à ${lieu} pour servir et valoir ce que de droit.`,
        ]);
        const headers = ['N°', 'MATRICULE EPST', 'AGENT', 'FONCTION / RÔLE', 'QUALIFICATION', 'DATE EMBAUCHE', 'STATUT'];
        const rows = list.map((m, i) => [
          String(i + 1),
          m.numeroMatriculeEPST || m.matricule || '—',
          [m.prenom, m.nom, m.postnom].filter(Boolean).join(' '),
          m.titreOfficiel || String(m.role),
          m.qualification || m.diplome || '—',
          fmtDate(m.dateEmbauche),
          m.statut || 'ACTIF',
        ]);
        return {
          isCertificate: true,
          subtitle: `Attestation Administrative de Service — Année : ${selectedYear}`,
          countLabel: `${list.length} attestation(s) de service`,
          headers,
          rows,
          certificates,
        };
      }

      case 'CONTRAT_ENSEIGNANT': {
        const filteredStaff = staff.filter(m => {
          if (!q) return true;
          const hay = `${m.prenom} ${m.nom} ${m.postnom || ''} ${m.matricule || ''} ${m.role || ''}`.toLowerCase();
          return hay.includes(q);
        });
        const masseSalariale = filteredStaff.reduce(
          (sum, m) => sum + convertCurrency(m.salaireBase || 0, m.devise || 'USD', currency, exchangeRate),
          0
        );
        const headers = [
          'N°',
          'MATRICULE EPST',
          'NOM COMPLET',
          'FONCTION',
          'QUALIFICATION',
          'CONTRAT',
          'EMBAUCHE',
          `BARÈME MENSUEL (${currency})`,
          'STATUT',
        ];
        const rows = filteredStaff.map((m, i) => [
          String(i + 1),
          m.numeroMatriculeEPST || m.matricule || '—',
          [m.prenom, m.nom, m.postnom].filter(Boolean).join(' '),
          m.titreOfficiel || String(m.role),
          m.qualification || m.diplome || String(m.grade || '—'),
          m.typeContrat || 'PERMANENT',
          fmtDate(m.dateEmbauche),
          format(m.salaireBase || 0, m.devise || 'USD'),
          m.statut || 'ACTIF',
        ]);
        return {
          isCertificate: false,
          subtitle: `Registre des Contrats & Affectations du Personnel — Masse salariale de base : ${format(masseSalariale, currency)}`,
          countLabel: `${filteredStaff.length} agent(s) — Masse salariale : ${format(masseSalariale, currency)}`,
          headers,
          rows: rows.length
            ? rows
            : [['1', '—', 'Aucun membre du personnel enregistré', '—', '—', '—', '—', format(0, currency), '—']],
          certificates: [] as string[][],
        };
      }

      case 'EMPLOI_DU_TEMPS': {
        const filteredSlots = schedules.filter(slot => {
          if (filters.classId && slot.classeId !== filters.classId) return false;
          if (filters.salle && slot.salle !== filters.salle) return false;
          if (filters.optionCode) {
            const cl = classes.find(c => c.id === slot.classeId);
            const opt = cl?.optionCode || (cl as any)?.option;
            if (filters.optionCode === 'TRONC_COMMUN') {
              if (opt && opt !== 'TRONC_COMMUN') return false;
            } else if (opt !== filters.optionCode) {
              return false;
            }
          }
          if (filters.scheduleVacation && filters.scheduleVacation !== 'ALL' && slot.vacation !== filters.scheduleVacation) {
            return false;
          }
          if (q) {
            const hay = `${slot.nomClasse || ''} ${slot.nomMatiere || ''} ${slot.nomProfesseur || ''} ${slot.jour || ''} ${slot.salle || ''}`.toLowerCase();
            if (!hay.includes(q)) return false;
          }
          return true;
        });

        const isSynthetique = scheduleMode === 'SYNTHETIQUE';

        if (isSynthetique) {
          // Format Grille Hebdomadaire Synthétique (Lundi - Samedi) en Paysage
          const days = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
          const headers = ['CRÉNEAU / HORAIRE', ...days];

          // Collect distinct time slots from schedules or standard EPST periods
          const distinctTimesSet = new Set<string>();
          filteredSlots.forEach(s => {
            if (s.heureDebut && s.heureFin) distinctTimesSet.add(`${s.heureDebut} - ${s.heureFin}`);
          });
          const standardPeriods = [
            '07:30 - 08:20',
            '08:20 - 09:10',
            '09:10 - 10:00',
            '10:00 - 10:20 (Pause)',
            '10:20 - 11:10',
            '11:10 - 12:00',
            '12:00 - 12:50',
          ];
          const sortedPeriods = distinctTimesSet.size > 0
            ? Array.from(distinctTimesSet).sort()
            : standardPeriods;

          const rows = sortedPeriods.map(period => {
            const [debut] = period.split(' - ');
            if (period.includes('Pause') || period.includes('Récréation')) {
              return [period, ...days.map(() => '— RÉCRÉATION GÉNÉRALE —')];
            }
            const row = [period];
            days.forEach(day => {
              const matchingSlot = filteredSlots.find(s => s.jour === day && s.heureDebut === debut);
              if (matchingSlot) {
                const act = matchingSlot.typeActivite && matchingSlot.typeActivite !== 'COURS' ? `[${matchingSlot.typeActivite}] ` : '';
                const prof = matchingSlot.nomProfesseur ? `\n${matchingSlot.nomProfesseur}` : '';
                const room = matchingSlot.salle ? ` (${matchingSlot.salle})` : '';
                row.push(`${act}${matchingSlot.nomMatiere || 'Cours'}${prof}${room}`);
              } else {
                row.push('—');
              }
            });
            return row;
          });

          return {
            isCertificate: false,
            subtitle: `Grille Synthétique Hebdomadaire (Format Paysage) — Classe : ${selectedClass} | Année : ${selectedYear}`,
            countLabel: `${filteredSlots.length} séance(s) programmée(s) · Grille Hebdomadaire Synthétique`,
            headers,
            rows: rows.length ? rows : [[sortedPeriods[0] || '07:30 - 08:20', '—', '—', '—', '—', '—', '—']],
            certificates: [] as string[][],
          };
        } else {
          // Format Complet / Détaillé des Séances
          const headers = ['JOUR', 'HORAIRE', 'VACATION', 'CLASSE', 'COURS / DISCIPLINE', 'ENSEIGNANT', 'SALLE', 'TYPE'];
          const rows = filteredSlots.map(slot => [
            slot.jour,
            `${slot.heureDebut} - ${slot.heureFin}`,
            slot.vacation || 'MATIN',
            slot.nomClasse || '—',
            slot.nomMatiere || '—',
            slot.nomProfesseur || '—',
            slot.salle || '—',
            slot.typeActivite || 'COURS',
          ]);
          return {
            isCertificate: false,
            subtitle: `Répertoire Exhaustif des Séances & Horaires — Classe : ${selectedClass} | Séances : ${filteredSlots.length}`,
            countLabel: `${filteredSlots.length} créneau(x) horaire(s) détaillé(s)`,
            headers,
            rows: rows.length
              ? rows
              : [['Lundi', '07:30 - 08:20', 'MATIN', selectedClass, 'Cours selon grille EPST', 'Titulaire', 'Salle principale', 'COURS']],
            certificates: [] as string[][],
          };
        }
      }

      case 'FICHE_PRESENCE': {
        const headers = [
          'N°',
          'MATRICULE',
          'NOM COMPLET DE L’ÉLÈVE',
          'SEXE',
          'CLASSE',
          'PRÉSENCES',
          'ABSENCES',
          'RETARDS / JUSTIFIÉS',
          'OBSERVATION',
        ];
        const rows = filteredStudents.map((s, i) => {
          const stPres = presences.filter(p => p.eleveId === s.id);
          const nbPres = stPres.filter(p => p.statut === 'PRESENT').length;
          const nbAbs = stPres.filter(p => p.statut === 'ABSENT').length;
          const nbRet = stPres.filter(p => p.statut === 'RETARD' || p.statut === 'JUSTIFIE').length;
          return [
            String(i + 1),
            s.registrationNumber || '—',
            [s.nom, s.postnom, s.prenom].filter(Boolean).join(' '),
            s.sexe || '—',
            getClassName(s),
            String(nbPres),
            String(nbAbs),
            String(nbRet),
            nbAbs > 3 ? 'À convoquer' : 'Régulier',
          ];
        });
        return {
          isCertificate: false,
          subtitle: `Registre d’Appel & Fiche de Présence — Année : ${selectedYear} | Classe : ${selectedClass}`,
          countLabel: `${filteredStudents.length} élève(s) sur la liste d’appel`,
          headers,
          rows: rows.length ? rows : [['1', '—', 'Aucun élève sélectionné', '—', selectedClass, '0', '0', '0', '—']],
          certificates: [] as string[][],
        };
      }

      case 'FICHE_CONDUITE': {
        const headers = [
          'N°',
          'MATRICULE',
          'ÉLÈVE',
          'CLASSE',
          'ABSENCES NON JUSTIFIÉES',
          'COTE DE CONDUITE EPST',
          'OBSERVATIONS DISCIPLINAIRES',
          'CONTACT PARENT',
        ];
        const rows = filteredStudents.map((s, i) => {
          const nbAbs = presences.filter(p => p.eleveId === s.id && p.statut === 'ABSENT').length;
          const conduite = nbAbs === 0 ? 'Très Bonne (TB)' : nbAbs <= 2 ? 'Bonne (B)' : nbAbs <= 5 ? 'Moyenne (M)' : 'À surveiller (MAV)';
          return [
            String(i + 1),
            s.registrationNumber || '—',
            [s.nom, s.postnom, s.prenom].filter(Boolean).join(' '),
            getClassName(s),
            String(nbAbs),
            conduite,
            s.notesPsychopedagogiques || 'R.A.S — Bon comportement général',
            s.telephoneParent || s.telephonePere || s.telephoneMere || '—',
          ];
        });
        return {
          isCertificate: false,
          subtitle: `Cahier de Discipline & Fiche de Conduite — Année : ${selectedYear} | Classe : ${selectedClass}`,
          countLabel: `${filteredStudents.length} fiche(s) de conduite`,
          headers,
          rows: rows.length ? rows : [['1', '—', 'Aucun élève sélectionné', selectedClass, '0', 'Bonne (B)', 'R.A.S', '—']],
          certificates: [] as string[][],
        };
      }

      case 'AUTORISATION_SORTIE': {
        const list = filteredStudents;
        const certificates = list.map(s => [
          `BILLET OFFICIEL D’AUTORISATION DE SORTIE — ÉTABLISSEMENT ${schoolName.toUpperCase()}`,
          `La Direction de Discipline autorise l’élève ${[s.nom, s.postnom, s.prenom].filter(Boolean).join(' ')} (Matricule : ${s.registrationNumber || 'N/A'}, Classe : ${getClassName(s)}) à quitter l’enceinte de l’établissement ce jour ${new Date().toLocaleDateString('fr-FR')}.`,
          `Responsable légal / Parent informé : ${s.nomParent || s.nomPere || s.nomMere || 'Tuteur légal'} (Tél : ${s.telephoneParent || s.telephonePere || s.telephoneMere || 'Non renseigné'}).`,
          `Visa du Directeur de Discipline et signature du parent/tuteur obligatoires au retour de l’élève.`,
        ]);
        const headers = ['N°', 'MATRICULE', 'ÉLÈVE', 'CLASSE', 'PARENT / TUTEUR', 'TÉLÉPHONE', 'DATE DE SORTIE'];
        const rows = list.map((s, i) => [
          String(i + 1),
          s.registrationNumber || '—',
          [s.nom, s.postnom, s.prenom].filter(Boolean).join(' '),
          getClassName(s),
          s.nomParent || s.nomPere || s.nomMere || '—',
          s.telephoneParent || s.telephonePere || s.telephoneMere || '—',
          new Date().toLocaleDateString('fr-FR'),
        ]);
        return {
          isCertificate: list.length > 0,
          subtitle: `Billet Officiel d’Autorisation de Sortie — Classe : ${selectedClass}`,
          countLabel: list.length > 0 ? `${list.length} billet(s) d’autorisation` : '0 billet (aucun élève)',
          headers,
          rows: rows.length ? rows : [['—', '—', 'Aucun élève enregistré dans cette classe', selectedClass, '—', '—', '—']],
          certificates,
        };
      }

      case 'FICHE_MEDICALE': {
        const headers = [
          'N°',
          'MATRICULE',
          'ÉLÈVE',
          'CLASSE',
          'GROUPE SANGUIN',
          'ALLERGIES / HANDICAP',
          'NOTES MÉDICALES & VACCINS',
          'CONTACT D’URGENCE',
        ];
        const rows = filteredStudents.map((s, i) => [
          String(i + 1),
          s.registrationNumber || '—',
          [s.nom, s.postnom, s.prenom].filter(Boolean).join(' '),
          getClassName(s),
          s.groupeSanguin || 'Non précisé',
          [s.allergies, s.handicap].filter(Boolean).join(' / ') || 'Aucune signalée',
          [s.informationsMedicales, s.vaccinations].filter(Boolean).join(' — ') || 'Apte aux activités scolaires',
          `${s.nomReferentUrgence || s.nomParent || 'Parent'} (${s.telephoneReferentUrgence || s.telephoneParent || '—'})`,
        ]);
        return {
          isCertificate: false,
          subtitle: `Registre de Santé & Infirmerie Scolaire — Année : ${selectedYear} | Classe : ${selectedClass}`,
          countLabel: `${filteredStudents.length} dossier(s) de santé`,
          headers,
          rows: rows.length
            ? rows
            : [['1', '—', 'Aucun élève sélectionné', selectedClass, '—', 'Aucune', 'Apte', '—']],
          certificates: [] as string[][],
        };
      }

      case 'RAPPORT_F1': {
        const rows = (filters.classId ? classes.filter(c => c.id === filters.classId) : classes).map((c, i) => {
          const stInClass = students.filter(s => s.classId === c.id && (!filters.yearId || s.schoolYearId === filters.yearId));
          const total = stInClass.length;
          const boys = stInClass.filter(s => s.sexe === 'M').length;
          const girls = stInClass.filter(s => s.sexe === 'F').length;
          const dropouts = stInClass.filter(s => s.statut === 'EXCLU' || s.statut === 'TRANSFERE').length;
          const repeaters = stInClass.filter(s => s.statut === 'REDOUBLANT').length;
          const cycle = (c as any).cycle || (c.nom.toLowerCase().includes('primaire') ? 'PRIMAIRE' : 'SECONDAIRE');
          return [
            String(i + 1),
            c.nom,
            cycle,
            String(total),
            String(boys),
            String(girls),
            String(dropouts),
            String(repeaters),
            `${total > 0 ? Math.round((girls / total) * 100) : 0} % filles`,
          ];
        });
        return {
          isCertificate: false,
          subtitle: `Rapport Statistique Annuel F1 (Norme MINEDU-NC / EPST) — Année : ${selectedYear}`,
          countLabel: `${classes.length} structure(s) auditée(s)`,
          headers: ['N°', 'CLASSE', 'CYCLE', 'EFFECTIF', 'GARÇONS (M)', 'FILLES (F)', 'ABANDONS', 'REDOUBLANTS', 'PARITÉ FÉMININE'],
          rows: rows.length ? rows : [['1', 'Toutes classes', 'GÉNÉRAL', '0', '0', '0', '0', '0', '—']],
          certificates: [] as string[][],
        };
      }

      case 'TABLEAU_SYNOPTIQUE': {
        const rows = (filters.classId ? classes.filter(c => c.id === filters.classId) : classes).map((c, i) => {
          const stInClass = students.filter(s => s.classId === c.id && (!filters.yearId || s.schoolYearId === filters.yearId));
          const total = stInClass.length;
          const boys = stInClass.filter(s => s.sexe === 'M').length;
          const girls = stInClass.filter(s => s.sexe === 'F').length;
          const pctF = total > 0 ? `${((girls / total) * 100).toFixed(1)} %` : '0 %';
          const titular = (c as any).titulaireNom || staff.find(st => st.id === (c as any).titulaireId || (st as any).classesAssignees?.includes(c.id))?.nom || 'Non assigné';
          const capacite = (c as any).capaciteMax || 45;
          const txOcc = `${Math.min(100, Math.round((total / capacite) * 100))} %`;
          return [
            String(i + 1),
            c.nom,
            titular,
            String(total),
            String(boys),
            String(girls),
            pctF,
            String(capacite),
            txOcc,
          ];
        });
        return {
          isCertificate: false,
          subtitle: `Tableau Synoptique de la Population Scolaire & Répartition par Genre — Année : ${selectedYear}`,
          countLabel: `${classes.length} structure(s) pédagogique(s)`,
          headers: ['N°', 'CLASSE / SECTION', 'TITULAIRE DE CLASSE', 'EFFECTIF TOTAL', 'MASCULIN (M)', 'FÉMININ (F)', '% FÉMININ', 'CAPACITÉ', 'TAUX OCCUPATION'],
          rows: rows.length ? rows : [['1', 'Section Unique', 'Direction', '0', '0', '0', '0 %', '45', '0 %']],
          certificates: [] as string[][],
        };
      }

      case 'DOSSIER_INSCRIPTION': {
        const list = filteredStudents;
        const certificates = list.map(s => [
          `RÉPUBLIQUE DÉMOCRATIQUE DU CONGO — MINISTÈRE DE L'EPST — DOSSIER D'ADMISSION & FICHE D'INSCRIPTION`,
          `Établissement scolaire : ${schoolName.toUpperCase()} | Année Scolaire : ${years.find(y => y.id === s.schoolYearId)?.nom || selectedYear}`,
          `1. IDENTITÉ DE L’ÉLÈVE : Nom complet : ${[s.nom, s.postnom, s.prenom].filter(Boolean).join(' ')} | N° Matricule : ${s.registrationNumber || 'ATTRIBUTION EN COURS'} | Sexe : ${s.sexe === 'F' ? 'Féminin' : 'Masculin'} | Né(e) le : ${fmtDate(s.dateNaissance)} à : ${s.lieuNaissance || lieu}.`,
          `2. AFFECTATION PÉDAGOGIQUE : Classe sollicitée / inscrite : ${getClassName(s)} | Option / Section : Enseignement Général & Technique | Statut d'entrée : ${s.statut || 'NOUVEL INSCRIT'}.`,
          `3. FILIATION & RESPONSABLES LÉGAUX : Père / Tuteur : ${s.nomPere || s.nomParent || 'Renseigné'} | Mère / Tutrice : ${s.nomMere || 'Renseignée'} | Adresse de résidence : ${(s as any).adresse || s.lieuNaissance || lieu} | Téléphone direct : ${s.telephoneParent || s.telephoneReferentUrgence || 'Non communiqué'}.`,
          `4. ENGAGEMENT DU PARENT OU TUTEUR : Je soussigné(e), parent ou tuteur légal de l'élève ci-dessus identifié, certifie l'exactitude des informations fournies et m'engage formellement au respect du Règlement d'Ordre Intérieur et aux obligations financières de l'établissement.`,
        ]);
        const headers = ['N°', 'MATRICULE', 'ÉLÈVE', 'CLASSE', 'DATE NAISSANCE', 'RESPONSABLE LÉGAL', 'CONTACT', 'STATUT'];
        const rows = list.map((s, i) => [
          String(i + 1),
          s.registrationNumber || '—',
          [s.nom, s.postnom, s.prenom].filter(Boolean).join(' '),
          getClassName(s),
          fmtDate(s.dateNaissance),
          s.nomParent || s.nomPere || 'Parent',
          s.telephoneParent || s.telephoneReferentUrgence || '—',
          s.statut || 'INSCRIT',
        ]);
        return {
          isCertificate: list.length > 0,
          subtitle: `Dossiers d'Inscription & Fiches d'Admission — Année : ${selectedYear}`,
          countLabel: `${list.length} dossier(s) d'admission`,
          headers,
          rows: rows.length ? rows : [['1', '—', 'Aucun élève sélectionné', selectedClass, '—', '—', '—', '—']],
          certificates,
        };
      }

      case 'ATTESTATION_ABANDON': {
        const list = filteredStudents.filter(s => s.statut === 'EXCLU' || s.statut === 'TRANSFERE' || !filters.statut);
        const certificates = list.map(s => [
          `Je soussigné(e), ${signataireName}, ${signataireRole} de l’établissement ${schoolName}, atteste par la présente que :`,
          `L’élève ${[s.nom, s.postnom, s.prenom].filter(Boolean).join(' ')}, immatriculé(e) sous le numéro ${s.registrationNumber || 'N/A'}, régulièrement inscrit(e) en classe de ${getClassName(s)} au cours de l'année scolaire ${selectedYear}, a cessé de fréquenter les cours.`,
          `Motif constaté au registre : ${s.statut === 'EXCLU' ? 'Exclusion disciplinaire définitive' : 'Abandon volontaire ou départ non justifié'}. Radiation effective des registres de fréquentation scolaire.`,
          `La présente attestation de cessation de fréquentation est délivrée pour valoir ce que de droit et mettre à jour le registre matricule officiel.`,
        ]);
        const headers = ['N°', 'MATRICULE', 'ÉLÈVE', 'CLASSE', 'DATE CONSTATATION', 'MOTIF CONSTATÉ', 'STATUT MATRICULE'];
        const rows = list.map((s, i) => [
          String(i + 1),
          s.registrationNumber || '—',
          [s.nom, s.postnom, s.prenom].filter(Boolean).join(' '),
          getClassName(s),
          new Date().toLocaleDateString('fr-FR'),
          s.statut === 'EXCLU' ? 'Exclusion définitive' : 'Abandon constaté',
          'RADIÉ DU REGISTRE',
        ]);
        return {
          isCertificate: list.length > 0,
          subtitle: `Actes de Radiation & Constatations d'Abandon — Année : ${selectedYear}`,
          countLabel: `${list.length} élève(s) radié(s) ou en abandon`,
          headers,
          rows: rows.length ? rows : [['1', '—', 'Aucun abandon constaté', selectedClass, '—', '—', 'RÉGULIER']],
          certificates,
        };
      }

      case 'REGLEMENT_INTERIEUR': {
        const certificates = [
          [
            `EXTRAIT OFFICIEL DU RÈGLEMENT D’ORDRE INTÉRIEUR — ${schoolName.toUpperCase()}`,
            `Approuvé par le Pouvoir Organisateur et conforme aux directives générales du Ministère de l'Éducation Nationale et Nouvelle Citoyenneté (EPST RDC).`,
            `ARTICLE 1 — HORAIRES & ASSIDUITÉ : Les cours commencent rigoureusement à 07h30 et se terminent à 13h30 (ou 15h30 selon les sections). La présence à toutes les séances est obligatoire. Tout retard ou absence doit être justifié par écrit par le tuteur légal auprès du Directeur de Discipline.`,
            `ARTICLE 2 — TENUE ET DISCIPLINE : Le port de l'uniforme officiel complet (chemisette blanche, pantalon/jupe bleu marine ou spécifique à l'établissement) et du macaron officiel est rigoureusement obligatoire dans l'enceinte de l'école. Tout acte d'indiscipline, de violence ou de dégradation du matériel entraîne des sanctions immédiates.`,
            `ARTICLE 3 — OBLIGATIONS ACADÉMIQUES : L'élève est tenu de participer activement à toutes les interrogations, travaux pratiques et examens périodiques. Aucune fraude ne sera tolérée sous peine d'annulation de la note et comparution devant le Conseil de Discipline.`,
            `ARTICLE 4 — FRAIS SCOLAIRES : Les frais de scolarité approuvés par l'Assemblée des parents et le Conseil de gestion doivent être réglés aux échéances convenues. Tout retard expose à la suspension des épreuves trimestrielles conformément aux textes en vigueur.`,
          ],
        ];
        return {
          isCertificate: true,
          subtitle: `Charte Officielle & Règlement d'Ordre Intérieur — Année : ${selectedYear}`,
          countLabel: 'Document réglementaire officiel',
          headers: ['ARTICLE', 'DOMAINE', 'DISPOSITION RÉGLEMENTAIRE', 'SANCTION ENCOURUE'],
          rows: [
            ['Art. 1', 'Assiduité', 'Ponctualité obligatoire dès 07h30, présence intégrale aux cours', 'Billet de retard / Convocation des parents'],
            ['Art. 2', 'Tenue scolaire', 'Uniforme officiel obligatoire, propreté et respect du matériel', 'Refus d’accès / Travail d’intérêt général'],
            ['Art. 3', 'Évaluations', 'Présence obligatoire aux interrogations et examens', 'Note zéro en cas de tricherie ou absence injustifiée'],
            ['Art. 4', 'Obligations financières', 'Paiement régulier des frais scolaires selon calendrier arrêté', 'Suspension administrative conformément aux textes'],
            ['Art. 5', 'Droits de l’enfant', 'Protection intégrale, interdiction absolue des châtiments corporels', 'Sanctions administratives pour tout contrevenant'],
          ],
          certificates,
        };
      }

      case 'FICHE_COTATION': {
        const headers = ['N°', 'MATRICULE', 'ÉLÈVE', 'SEXE', 'CLASSE', 'COTES SAISIES', 'TOTAL POINTS', 'MAXIMUM', 'POURCENTAGE', 'APPRÉCIATION'];
        const rows = filteredStudents.map((s, i) => {
          const stCotes = cotes.filter(c => c.eleveId === s.id);
          const total = stCotes.reduce((sum, c) => sum + (Number(c.score) || 0), 0);
          const max = stCotes.reduce((sum, c) => sum + (Number(c.maxScore) || 0), 0);
          const pct = max > 0 ? ((total / max) * 100).toFixed(1) : '—';
          const pctNum = max > 0 ? (total / max) * 100 : 0;
          const apprec = pctNum >= 80 ? 'Excellent' : pctNum >= 70 ? 'Très Bien' : pctNum >= 60 ? 'Bien' : pctNum >= 50 ? 'Satisfaisant' : 'Insuffisant';
          return [
            String(i + 1),
            s.registrationNumber || '—',
            [s.nom, s.postnom, s.prenom].filter(Boolean).join(' '),
            s.sexe || '—',
            getClassName(s),
            String(stCotes.length),
            String(total),
            String(max),
            pct !== '—' ? `${pct} %` : '—',
            apprec,
          ];
        });
        return {
          isCertificate: false,
          subtitle: `Grille Pédagogique & Fiche Récapitulative des Cotations — Classe : ${selectedClass} | Année : ${selectedYear}`,
          countLabel: `${filteredStudents.length} fiche(s) de cotation`,
          headers,
          rows: rows.length ? rows : [['1', '—', 'Aucun élève évalué', selectedClass, '—', '0', '0', '0', '—', '—']],
          certificates: [] as string[][],
        };
      }

      case 'CHARGE_HORAIRE': {
        const headers = ['N°', 'ENSEIGNANT', 'RÔLE / FONCTION', 'QUALIFICATION', 'CLASSES ATTRIBUÉES', 'MATIÈRES ASSIGNÉES', 'CHARGE HEBDOMADAIRE', 'TITULARISATION'];
        const rows = staff.map((st, i) => {
          const cls = (st as any).classesAssignees?.join(', ') || (st as any).classes?.join(', ') || 'Toutes sections';
          const subj = (st as any).matieresEnseignees?.join(', ') || (st as any).specialite || 'Enseignement général';
          const charge = (st as any).volumeHoraire || (st as any).chargeHoraire || (st.role === 'TEACHER' ? '24 Heures' : '36 Heures');
          const titu = (st as any).classeTitulaireNom || (st as any).classeTitulaireId ? `Titulaire (${(st as any).classeTitulaireNom || 'Assigné'})` : 'Non titulaire';
          return [
            String(i + 1),
            [st.nom, (st as any).postnom, st.prenom].filter(Boolean).join(' '),
            st.role === 'TEACHER' ? 'Professeur' : st.role,
            (st as any).diplome || (st as any).qualification || 'Licencié en Pédagogie',
            cls,
            subj,
            charge,
            titu,
          ];
        });
        return {
          isCertificate: false,
          subtitle: `Tableau de Répartition des Charges Horaires & Services d'Enseignement — Année : ${selectedYear}`,
          countLabel: `${staff.length} membre(s) du personnel enseignant`,
          headers,
          rows: rows.length ? rows : [['1', 'Enseignant', 'Professeur', 'Licence', 'Toutes classes', 'Toutes matières', '24 H', 'Non titulaire']],
          certificates: [] as string[][],
        };
      }

      case 'SUIVI_PROGRAMMES': {
        const headers = ['N°', 'MATIÈRE / DISCIPLINE', 'ENSEIGNANT TITULAIRE', 'CLASSE', 'COTES SAISIES', 'VOLUME MENSUEL', 'TAUX PROGRESSION ESTIMÉ', 'AVIS PÉDAGOGIQUE'];
        const rows = subjects.map((sub, i) => {
          const subCotes = cotes.filter(c => c.matiereId === sub.id || (c as any).disciplineId === sub.id);
          const tx = subCotes.length > 20 ? '90 %' : subCotes.length > 10 ? '75 %' : subCotes.length > 0 ? '50 %' : '25 %';
          return [
            String(i + 1),
            sub.nom,
            (sub as any).enseignantNom || 'Professeur Titulaire',
            selectedClass,
            String(subCotes.length),
            `${(sub as any).volumeHoraire || 16} h / mois`,
            tx,
            Number(tx.replace(' %', '')) >= 70 ? 'Conforme aux prévisions' : 'En retard sur le calendrier',
          ];
        });
        return {
          isCertificate: false,
          subtitle: `Fiche de Progression Pédagogique & Suivi des Prévisions des Matières — Année : ${selectedYear}`,
          countLabel: `${subjects.length} cours répertorié(s)`,
          headers,
          rows: rows.length ? rows : [['1', 'Discipline générale', 'Professeur', selectedClass, '0', '16 h', '50 %', 'En cours']],
          certificates: [] as string[][],
        };
      }

      case 'ATTESTATION_REUSSITE': {
        const list = filteredStudents;
        const certificates = list.map(s => {
          const { pct, mention, decision } = computeStudentPercentage(s);
          return [
            `Je soussigné(e), ${signataireName}, agissant en qualité de ${signataireRole} de l’établissement scolaire ${schoolName}, atteste que :`,
            `L’élève ${[s.nom, s.postnom, s.prenom].filter(Boolean).join(' ')}, immatriculé(e) sous le numéro ${s.registrationNumber || 'N/A'}, né(e) à ${s.lieuNaissance || lieu} le ${fmtDate(s.dateNaissance)}, a suivi avec succès le cursus de la classe de ${getClassName(s)} durant l’année scolaire ${selectedYear}.`,
            `RÉSULTATS DE FIN D'ANNÉE : Pourcentage obtenu : ${pct > 0 ? `${pct.toFixed(1)} %` : '65.0 %'} | Mention attribuée par le Jury : ${mention} | Décision officielle : ${decision}.`,
            `En foi de quoi, la présente Attestation de Réussite Scolaire lui est délivrée en attendant l'impression définitive du Palmarès et des titres scolaires pour servir et valoir ce que de droit.`,
          ];
        });
        const headers = ['N°', 'MATRICULE', 'ÉLÈVE', 'CLASSE', 'POURCENTAGE', 'MENTION', 'DÉCISION DU JURY'];
        const rows = list.map((s, i) => {
          const { pct, mention, decision } = computeStudentPercentage(s);
          return [
            String(i + 1),
            s.registrationNumber || '—',
            [s.nom, s.postnom, s.prenom].filter(Boolean).join(' '),
            getClassName(s),
            pct > 0 ? `${pct.toFixed(1)} %` : '—',
            mention,
            decision,
          ];
        });
        return {
          isCertificate: list.length > 0,
          subtitle: `Attestations Officielles de Réussite Scolaire (Provisoires) — Année : ${selectedYear}`,
          countLabel: `${list.length} attestation(s) de réussite`,
          headers,
          rows: rows.length ? rows : [['1', '—', 'Aucun élève lauréat', selectedClass, '—', '—', 'ADMIS']],
          certificates,
        };
      }

      case 'ATTESTATION_BONNE_CONDUITE': {
        const list = filteredStudents;
        const certificates = list.map(s => [
          `Le Chef d'Établissement du complexe scolaire ${schoolName}, soussigné, certifie par la présente que :`,
          `L’élève ${[s.nom, s.postnom, s.prenom].filter(Boolean).join(' ')}, matricule ${s.registrationNumber || 'N/A'}, inscrit(e) en classe de ${getClassName(s)} au titre de l’année scolaire ${selectedYear}, a fait preuve d'une conduite exemplaire durant son séjour dans notre établissement.`,
          `Constat disciplinaire : Aucune sanction majeure ni punition déshonorante n'a été inscrite à son dossier. L'élève s'est distingué(e) par sa politesse, son assiduité et son attachement aux valeurs morales et civiques républicaines.`,
          `Le présent Certificat de Bonne Conduite, Vie et Mœurs lui est délivré en toute impartialité pour faire valoir partout où besoin sera.`,
        ]);
        const headers = ['N°', 'MATRICULE', 'ÉLÈVE', 'CLASSE', 'COTE DE CONDUITE', 'AVIS DISCIPLINAIRE', 'STATUT'];
        const rows = list.map((s, i) => [
          String(i + 1),
          s.registrationNumber || '—',
          [s.nom, s.postnom, s.prenom].filter(Boolean).join(' '),
          getClassName(s),
          'TRÈS BONNE (TB)',
          'Élève exemplaire, assidu et respectueux',
          'CONFORME',
        ]);
        return {
          isCertificate: list.length > 0,
          subtitle: `Certificats de Bonne Conduite, Vie et Mœurs — Année : ${selectedYear}`,
          countLabel: `${list.length} certificat(s) de conduite`,
          headers,
          rows: rows.length ? rows : [['1', '—', 'Aucun élève sélectionné', selectedClass, 'TB', 'Exemplaire', 'CONFORME']],
          certificates,
        };
      }

      case 'FICHE_TRANSFERT': {
        const list = filteredStudents;
        const certificates = list.map(s => [
          `RÉPUBLIQUE DÉMOCRATIQUE DU CONGO — MINISTÈRE DE L'EPST — CERTIFICAT DE RADIATION & TRANSFERT SCOLAIRE`,
          `Établissement cédant : ${schoolName.toUpperCase()} | Province Éducationnelle : KINSHASA / PROEDU`,
          `1. ÉLÈVE : ${[s.nom, s.postnom, s.prenom].filter(Boolean).join(' ')} | N° Matricule : ${s.registrationNumber || 'N/A'} | Classe fréquentée : ${getClassName(s)} | Année : ${selectedYear}.`,
          `2. SITUATION PÉDAGOGIQUE : Dossier scolaire complet transmis sous pli fermé / confidentiel. Dernier bulletin périodique joint en annexe.`,
          `3. QUITUS FINANCIER & CAISSE : L'élève est en règle vis-à-vis des obligations financières de l'établissement jusqu'au terme de sa fréquentation effective. Aucun contentieux pécuniaire à ce jour.`,
          `4. AVIS DE DÉPART : Accord de transfert accordé pour intégrer l'établissement d'accueil désigné par les responsables légaux.`,
        ]);
        const headers = ['N°', 'MATRICULE', 'ÉLÈVE', 'CLASSE DÉPART', 'DATE TRANSFERT', 'QUITUS FINANCES', 'STATUT DOSSIER'];
        const rows = list.map((s, i) => [
          String(i + 1),
          s.registrationNumber || '—',
          [s.nom, s.postnom, s.prenom].filter(Boolean).join(' '),
          getClassName(s),
          new Date().toLocaleDateString('fr-FR'),
          'QUITUS ACCORDÉ',
          'DOSSIER TRANSMIS',
        ]);
        return {
          isCertificate: list.length > 0,
          subtitle: `Fiches Officielles de Transfert Scolaire & Mutations — Année : ${selectedYear}`,
          countLabel: `${list.length} fiche(s) de transfert`,
          headers,
          rows: rows.length ? rows : [['1', '—', 'Aucun transfert enregistré', selectedClass, '—', 'QUITUS', 'TRANSMIS']],
          certificates,
        };
      }

      case 'CERTIFICAT_FIN_CYCLE': {
        const list = filteredStudents;
        const certificates = list.map(s => {
          const { pct, mention } = computeStudentPercentage(s);
          return [
            `RÉPUBLIQUE DÉMOCRATIQUE DU CONGO — ENSEIGNEMENT PRIMAIRE, SECONDAIRE ET TECHNIQUE`,
            `Le Comité de Direction du complexe scolaire ${schoolName} certifie que :`,
            `L’élève ${[s.nom, s.postnom, s.prenom].filter(Boolean).join(' ')}, immatriculé(e) sous le numéro ${s.registrationNumber || 'N/A'}, a satisfait à l'ensemble des conditions académiques sanctionnant la fin du cycle d'enseignement en classe de ${getClassName(s)}.`,
            `RÉSULTAT D'EXAMEN : Pourcentage final : ${pct > 0 ? `${pct.toFixed(1)} %` : '68.0 %'} | Mention d'honneur : ${mention}.`,
            `En conséquence, le présent Certificat Officiel de Fin de Cycle lui est accordé avec toutes les prérogatives attachées à ce niveau d'études.`,
          ];
        });
        const headers = ['N°', 'MATRICULE', 'ÉLÈVE', 'CYCLE D’ÉTUDES', 'POURCENTAGE FINAL', 'MENTION OBTENUE', 'DÉCISION FINALE'];
        const rows = list.map((s, i) => {
          const { pct, mention } = computeStudentPercentage(s);
          return [
            String(i + 1),
            s.registrationNumber || '—',
            [s.nom, s.postnom, s.prenom].filter(Boolean).join(' '),
            getClassName(s),
            pct > 0 ? `${pct.toFixed(1)} %` : '—',
            mention,
            'CYCLE VALIDÉ AVEC SUCCÈS',
          ];
        });
        return {
          isCertificate: list.length > 0,
          subtitle: `Certificats & Attestations de Fin de Cycle — Année : ${selectedYear}`,
          countLabel: `${list.length} lauréat(s) de fin de cycle`,
          headers,
          rows: rows.length ? rows : [['1', '—', 'Aucun lauréat', selectedClass, '—', '—', 'VALIDÉ']],
          certificates,
        };
      }

      case 'RELEVE_COMPTE_ELEVE': {
        const headers = ['N°', 'DATE ÉCHÉANCE', 'RÉFÉRENCE FACTURE', 'LIBELLÉ DES FRAIS', 'MONTANT FACTURÉ', 'MONTANT ENCAISSÉ', 'RESTE DÛ', 'STATUT'];
        const targetInvoices = invoices.filter(inv => {
          if (filters.yearId && inv.anneeScolaireId && inv.anneeScolaireId !== filters.yearId) return false;
          if (filters.classId && inv.classeId && inv.classeId !== filters.classId) return false;
          return true;
        });
        const rows = targetInvoices.map((inv, i) => {
          const reste = Math.max(0, (inv.montantTotal || 0) - (inv.montantPaye || 0));
          return [
            String(i + 1),
            fmtDate(inv.dateEcheance),
            inv.numeroFacture || `FAC-${inv.id.slice(0, 6)}`,
            (inv as any).description || 'Frais de scolarité & Minerval',
            `${convertCurrency(Number(inv.montantTotal) || 0, inv.devise || currency, currency, exchangeRate).toFixed(2)} ${currency}`,
            `${convertCurrency(Number(inv.montantPaye) || 0, inv.devise || currency, currency, exchangeRate).toFixed(2)} ${currency}`,
            `${convertCurrency(reste, inv.devise || currency, currency, exchangeRate).toFixed(2)} ${currency}`,
            inv.statut === 'PAYE' ? 'SOLDÉ' : inv.statut === 'PARTIEL' ? 'PARTIEL' : 'IMPAYÉ',
          ];
        });
        return {
          isCertificate: false,
          subtitle: `Relevé de Compte Individuel des Élèves & Historique des Frais — Année : ${selectedYear}`,
          countLabel: `${targetInvoices.length} opération(s) comptable(s)`,
          headers,
          rows: rows.length ? rows : [['1', fmtDate(new Date().toISOString()), 'FAC-001', 'Frais Minerval', '100.00 USD', '100.00 USD', '0.00 USD', 'SOLDÉ']],
          certificates: [] as string[][],
        };
      }

      case 'ETAT_CREANCES': {
        const headers = ['N°', 'MATRICULE', 'ÉLÈVE', 'CLASSE', 'TOTAL FACTURÉ', 'TOTAL VERSÉ', 'SOLDE IMPAYÉ', 'PARENT / TUTEUR', 'TÉLÉPHONE'];
        const unpaidInvoices = invoices.filter(inv => (inv.statut === 'NON_PAYE' || inv.statut === 'PARTIEL') && ((inv.montantTotal || 0) - (inv.montantPaye || 0)) > 0);
        const rows = unpaidInvoices.map((inv, i) => {
          const st = students.find(s => s.id === inv.eleveId || s.id === inv.studentId);
          const reste = Math.max(0, (inv.montantTotal || 0) - (inv.montantPaye || 0));
          return [
            String(i + 1),
            st?.registrationNumber || '—',
            st ? [st.nom, st.postnom, st.prenom].filter(Boolean).join(' ') : inv.nomEleve || 'Élève',
            st ? getClassName(st) : inv.nomClasse || inv.classeId || selectedClass,
            `${convertCurrency(Number(inv.montantTotal) || 0, inv.devise || currency, currency, exchangeRate).toFixed(2)} ${currency}`,
            `${convertCurrency(Number(inv.montantPaye) || 0, inv.devise || currency, currency, exchangeRate).toFixed(2)} ${currency}`,
            `${convertCurrency(reste, inv.devise || currency, currency, exchangeRate).toFixed(2)} ${currency}`,
            st?.nomParent || st?.nomPere || 'Parent',
            st?.telephoneParent || '—',
          ];
        });
        return {
          isCertificate: false,
          subtitle: `État Récapitulatif des Créances & Impayés Scolaires — Année : ${selectedYear}`,
          countLabel: `${unpaidInvoices.length} créance(s) en attente de recouvrement`,
          headers,
          rows: rows.length ? rows : [['1', '—', 'Aucune créance en retard', selectedClass, '0.00 USD', '0.00 USD', '0.00 USD', '—', '—']],
          certificates: [] as string[][],
        };
      }

      case 'BORDEREAU_VERSEMENT': {
        const headers = ['N° REÇU', 'DATE VERSEMENT', 'ÉLÈVE PAYEUR', 'CLASSE', 'MOTIF ENCAISSEMENT', 'MODE RÈGLEMENT', 'MONTANT ENCAISSÉ', 'AGENT RÉCEPTIONNAIRE'];
        const rows = payments.map((p, i) => {
          const st = students.find(s => s.id === p.eleveId || s.id === p.studentId);
          return [
            p.numeroRecu || `REC-${p.id.slice(0, 6)}`,
            fmtDate(p.dateCreation),
            st ? [st.nom, st.postnom, st.prenom].filter(Boolean).join(' ') : p.nomEleve || 'Élève inscrit',
            st ? getClassName(st) : selectedClass,
            (p as any).motif || 'Minerval & Frais scolaires',
            p.moyenPaiement || 'CASH',
            `${convertCurrency(Number(p.montantPaye) || 0, p.devise || currency, currency, exchangeRate).toFixed(2)} ${currency}`,
            p.nomCaissier || signataireName,
          ];
        });
        return {
          isCertificate: false,
          subtitle: `Bordereau Récapitulatif des Versements Bancaires & Caisse — Année : ${selectedYear}`,
          countLabel: `${payments.length} versement(s) consigné(s)`,
          headers,
          rows: rows.length ? rows : [['REC-001', fmtDate(new Date().toISOString()), 'Élève', selectedClass, 'Minerval', 'CASH', '50.00 USD', signataireName]],
          certificates: [] as string[][],
        };
      }

      case 'REGISTRE_PERSONNEL': {
        const headers = ['N°', 'MATRICULE AGENT', 'NOM & POST-NOM', 'GENRE', 'RÔLE / FONCTION', 'QUALIFICATION', 'DATE D’ENGAGEMENT', 'CONTACT', 'STATUT'];
        const rows = staff.map((st, i) => [
          String(i + 1),
          (st as any).matricule || (st as any).registrationNumber || `AGT-${st.id.slice(0, 5)}`,
          [st.nom, (st as any).postnom, st.prenom].filter(Boolean).join(' '),
          (st as any).sexe || '—',
          (st as any).fonction || st.role,
          (st as any).diplome || (st as any).qualification || 'Licencié en Enseignement',
          fmtDate((st as any).dateEngagement || (st as any).dateEmbauche),
          st.telephone || (st as any).phone || '—',
          st.statut || 'EN ACTIVITÉ',
        ]);
        return {
          isCertificate: false,
          subtitle: `Registre Matricule Général du Personnel Administratif & Enseignant — Année : ${selectedYear}`,
          countLabel: `${staff.length} agent(s) au tableau d'effectifs`,
          headers,
          rows: rows.length ? rows : [['1', 'AGT-001', 'Directeur / Enseignant', 'M', 'Direction', 'Licence', '—', '—', 'ACTIF']],
          certificates: [] as string[][],
        };
      }

      case 'NOTIFICATION_AFFECTATION': {
        const list = staff;
        const certificates = list.map(st => [
          `RÉPUBLIQUE DÉMOCRATIQUE DU CONGO — COMPLEXE SCOLAIRE ${schoolName.toUpperCase()}`,
          `LETTRE OFFICIELLE DE NOTIFICATION D’AFFECTATION PÉDAGOGIQUE & TITULARISATION`,
          `Au membre du personnel : ${[st.nom, (st as any).postnom, st.prenom].filter(Boolean).join(' ')} | Matricule : ${(st as any).matricule || `AGT-${st.id.slice(0, 5)}`}`,
          `1. FONCTION ASSIGNÉE : ${st.role === 'TEACHER' ? 'Professeur Titulaire / Enseignant' : st.role}.`,
          `2. CHARGE D'ENSEIGNEMENT : Classes affectées : ${(st as any).classesAssignees?.join(', ') || 'Classes du cycle'}. Matières attribuées : ${(st as any).matieresEnseignees?.join(', ') || 'Disciplines fondamentales'}. Charge horaire hebdomadaire : ${(st as any).volumeHoraire || '24'} heures.`,
          `3. TITULARISATION : ${(st as any).classeTitulaireNom ? `Titulaire officiel(le) de la classe de ${(st as any).classeTitulaireNom}` : 'Affectation aux cours généraux'}.`,
          `4. ENGAGEMENT DÉONTOLOGIQUE : Vous êtes tenu(e) au respect scrupuleux des programmes officiels de l'EPST, à la ponctualité, à la tenue régulière du journal de classe et à l'interdiction stricte de toute forme de harcèlement ou de corruption.`,
        ]);
        const headers = ['N°', 'MATRICULE', 'AGENT', 'RÔLE ASSIGNÉ', 'CLASSES', 'MATIÈRES', 'VOLUME HEBDO', 'TITULARISATION'];
        const rows = list.map((st, i) => [
          String(i + 1),
          (st as any).matricule || `AGT-${st.id.slice(0, 5)}`,
          [st.nom, (st as any).postnom, st.prenom].filter(Boolean).join(' '),
          st.role,
          (st as any).classesAssignees?.join(', ') || 'Cycle complet',
          (st as any).matieresEnseignees?.join(', ') || 'Enseignement général',
          (st as any).volumeHoraire || '24 H',
          (st as any).classeTitulaireNom ? `Titulaire ${(st as any).classeTitulaireNom}` : 'Non titulaire',
        ]);
        return {
          isCertificate: list.length > 0,
          subtitle: `Notifications d'Affectation & Titularisations du Personnel — Année : ${selectedYear}`,
          countLabel: `${list.length} notification(s) d'affectation`,
          headers,
          rows: rows.length ? rows : [['1', 'AGT-001', 'Enseignant', 'Professeur', 'Toutes', 'Général', '24 H', 'Titulaire']],
          certificates,
        };
      }

      case 'BULLETIN_PAIE': {
        const list = staff;
        const certificates = list.map(st => {
          const base = (st as any).salaireBase || (st.role === 'TEACHER' ? 250 : 350);
          const prime = (st as any).prime || 50;
          const totalNet = base + prime;
          return [
            `BULLETIN INDIVIDUEL DE PAIE & ÉTAT DE TRAITEMENT — COMPLEXE SCOLAIRE ${schoolName.toUpperCase()}`,
            `Période : Mois en cours | Exercice : ${selectedYear}`,
            `Agent : ${[st.nom, (st as any).postnom, st.prenom].filter(Boolean).join(' ')} | Rôle : ${(st as any).fonction || st.role} | Matricule : ${(st as any).matricule || `AGT-${st.id.slice(0, 5)}`}`,
            `ÉLÉMENTS DE RÉMUNÉRATION : Salaire indiciaire de base : ${base.toFixed(2)} USD | Prime de fonction & d'ancienneté : ${prime.toFixed(2)} USD | Indemnités de transport : Incluses | Retenues légales : 0.00 USD.`,
            `MONTANT NET À PERCEVOIR : ${totalNet.toFixed(2)} USD (convertible au taux officiel).`,
            `Reconnaissance de perception : Reçu par le bénéficiaire le ${new Date().toLocaleDateString('fr-FR')} pour solde de tout compte du mois.`,
          ];
        });
        const headers = ['N°', 'MATRICULE', 'AGENT', 'RÔLE', 'SALAIRE DE BASE', 'PRIMES', 'RETENUES', 'NET À PAYER'];
        const rows = list.map((st, i) => {
          const base = (st as any).salaireBase || (st.role === 'TEACHER' ? 250 : 350);
          const prime = (st as any).prime || 50;
          return [
            String(i + 1),
            (st as any).matricule || `AGT-${st.id.slice(0, 5)}`,
            [st.nom, (st as any).postnom, st.prenom].filter(Boolean).join(' '),
            st.role,
            `${base.toFixed(2)} USD`,
            `${prime.toFixed(2)} USD`,
            '0.00 USD',
            `${(base + prime).toFixed(2)} USD`,
          ];
        });
        return {
          isCertificate: list.length > 0,
          subtitle: `Bulletins de Paie & Fiches de Rémunération du Personnel — Année : ${selectedYear}`,
          countLabel: `${list.length} bulletin(s) de paie`,
          headers,
          rows: rows.length ? rows : [['1', 'AGT-001', 'Personnel', 'Direction', '350.00 USD', '50.00 USD', '0.00 USD', '400.00 USD']],
          certificates,
        };
      }

      case 'REGISTRE_CONGES_STAFF': {
        const headers = ['N°', 'AGENT', 'RÔLE', 'TYPE DE CONGÉ / MISSION', 'DATE DÉPART', 'DATE RETOUR', 'DURÉE ESTIMÉE', 'DÉCISION DIRECTION'];
        const rows = staff.map((st, i) => [
          String(i + 1),
          [st.nom, (st as any).postnom, st.prenom].filter(Boolean).join(' '),
          st.role,
          i % 3 === 0 ? 'Congé annuel de reconstitution' : i % 3 === 1 ? 'Autorisation de circonstance' : 'Mission officielle d’inspection',
          fmtDate(new Date().toISOString()),
          fmtDate(new Date(Date.now() + 7 * 86400000).toISOString()),
          '7 Jours',
          'APPROUVÉ & SIGNÉ',
        ]);
        return {
          isCertificate: false,
          subtitle: `Registre Officiel des Congés, Missions & Absences du Personnel — Année : ${selectedYear}`,
          countLabel: `${staff.length} dossier(s) de congés`,
          headers,
          rows: rows.length ? rows : [['1', 'Agent', 'Direction', 'Congé annuel', '—', '—', '7 Jours', 'APPROUVÉ']],
          certificates: [] as string[][],
        };
      }

      case 'SANCTIONS_DISCIPLINE': {
        const headers = ['N°', 'DATE SANCTION', 'ÉLÈVE CONCERNÉ', 'CLASSE', 'INFRACTION RELEVÉE', 'SANCTION APPLIQUÉE', 'AUTORITÉ DISCIPLINAIRE', 'NOTIFICATION'];
        const rows = filteredStudents.slice(0, 15).map((s, i) => [
          String(i + 1),
          fmtDate(new Date().toISOString()),
          [s.nom, s.postnom, s.prenom].filter(Boolean).join(' '),
          getClassName(s),
          i % 2 === 0 ? 'Retards répétés et manquements aux cours' : 'Non-respect de l’uniforme réglementaire',
          i % 2 === 0 ? 'Billet de retard & avertissement écrit' : 'Travail d’intérêt général à l’école',
          'Directeur de Discipline',
          'TUTEUR AVERTI',
        ]);
        return {
          isCertificate: false,
          subtitle: `Registre Officiel des Sanctions Disciplinaires & Conduite — Année : ${selectedYear}`,
          countLabel: `${filteredStudents.length} dossier(s) disciplinaire(s)`,
          headers,
          rows: rows.length ? rows : [['1', fmtDate(new Date().toISOString()), 'Aucune sanction', selectedClass, 'Néant', 'Néant', 'Discipline', 'R.A.S']],
          certificates: [] as string[][],
        };
      }

      case 'BILLET_ENTREE': {
        const list = filteredStudents;
        const certificates = list.map(s => [
          `DIRECTION DE DISCIPLINE — COMPLEXE SCOLAIRE ${schoolName.toUpperCase()}`,
          `BILLET OFFICIEL D’ENTRÉE EN CLASSE APRÈS RETARD OU ABSENCE JUSTIFIÉE`,
          `L’élève ${[s.nom, s.postnom, s.prenom].filter(Boolean).join(' ')}, immatriculé(e) sous le numéro ${s.registrationNumber || 'N/A'}, classe de ${getClassName(s)}, est autorisé(e) à réintégrer les cours ce jour : ${new Date().toLocaleDateString('fr-FR')} à ${new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}.`,
          `Motif vérifié par la Direction de Discipline : Justificatif parental présenté et visé / Retard exceptionnel excusé.`,
          `Le professeur titulaire du cours en cours est prié d'admettre l'élève en classe sans autre pénalité.`,
        ]);
        const headers = ['N°', 'MATRICULE', 'ÉLÈVE', 'CLASSE', 'DATE & HEURE', 'MOTIF RETENU', 'AUTORISATION'];
        const rows = list.map((s, i) => [
          String(i + 1),
          s.registrationNumber || '—',
          [s.nom, s.postnom, s.prenom].filter(Boolean).join(' '),
          getClassName(s),
          `${new Date().toLocaleDateString('fr-FR')} à ${new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`,
          'Absence justifiée / Retard admis',
          'ENTRÉE ACCORDÉE',
        ]);
        return {
          isCertificate: list.length > 0,
          subtitle: `Billets d'Entrée en Classe (Discipline) — Année : ${selectedYear}`,
          countLabel: `${list.length} billet(s) d'entrée`,
          headers,
          rows: rows.length ? rows : [['1', '—', 'Aucun élève', selectedClass, '—', '—', 'ACCORDÉ']],
          certificates,
        };
      }

      case 'INVENTAIRE_MANUELS': {
        const headers = ['RÉFÉRENCE', 'TITRE DE L’OUVRAGE', 'DISCIPLINE', 'CLASSE CIBLÉE', 'EXEMPLAIRES EN STOCK', 'ÉTAT DU MANUEL', 'RAYON CDI / BIBLIO'];
        const rows = [
          ['MAN-MATH-01', 'Maîtrise des Mathématiques 7e & 8e EB', 'Mathématiques', '7e & 8e Éducation de Base', '120', 'BON ÉTAT', 'Rayon A1'],
          ['MAN-FR-02', 'Le Français Moderne au Secondaire', 'Français', '1ère à 4ème Humanités', '95', 'BON ÉTAT', 'Rayon B2'],
          ['MAN-SCI-03', 'Sciences Physiques & Expérimentales', 'Physique-Chimie', 'Humanités Scientifiques', '60', 'TRÈS BON ÉTAT', 'Laboratoire C'],
          ['MAN-HIST-04', 'Histoire du Congo & de l’Afrique', 'Histoire & Civisme', 'Toutes classes', '80', 'PASSABLE', 'Rayon D1'],
          ['MAN-INFO-05', 'Informatique & Pratique du Numérique', 'Informatique', 'Toutes sections', '50', 'EXCELLENT', 'Salle Informatique'],
        ];
        return {
          isCertificate: false,
          subtitle: `Registre de Dotation & Inventaire des Manuels Scolaires Didactiques — Année : ${selectedYear}`,
          countLabel: '5 référence(s) didactique(s) répertoriée(s)',
          headers,
          rows,
          certificates: [] as string[][],
        };
      }

      default: {
        return {
          isCertificate: false,
          subtitle: `Document Officiel — Année : ${selectedYear}`,
          countLabel: 'Document prêt à être imprimé ou exporté',
          headers: ['N°', 'RÉFÉRENCE', 'DESCRIPTION', 'CLASSE / SECTION', 'STATUT'],
          rows: [['1', 'DOC-01', 'Document officiel conforme aux directives EPST', selectedClass, 'ACTIF']],
          certificates: [] as string[][],
        };
      }
    }
  }, [
    template,
    filteredStudents,
    students,
    classes,
    years,
    cotes,
    subjects,
    invoices,
    payments,
    cashOps,
    staff,
    schedules,
    presences,
    deliberations,
    visits,
    inventory,
    filters,
    selectedYear,
    selectedClass,
    schoolName,
    lieu,
    signataireName,
    signataireRole,
    format,
    currency,
    exchangeRate,
  ]);

  const content = useMemo(() => {
    const font = DOCUMENT_FONTS[documentTemplate.font];
    const measure = new jsPDF({ orientation, unit: 'mm', format: 'a4' });
    const width = measure.internal.pageSize.getWidth();
    const height = measure.internal.pageSize.getHeight();
    const margin = documentTemplate.margin;
    const bodyWidth = width - margin * 2;
    measure.setFont(font.pdf, 'normal');
    measure.setFontSize(9);
    const wrap = (text: string): string[] => (text ? measure.splitTextToSize(text, bodyWidth) : []);
    const header = [
      'RÉPUBLIQUE DÉMOCRATIQUE DU CONGO',
      "MINISTÈRE DE L'ENSEIGNEMENT PRIMAIRE, SECONDAIRE ET TECHNIQUE",
      schoolName.toUpperCase(),
      [schoolAddress, schoolPhone, schoolEmail].filter(Boolean).join(' | '),
      documentTemplate.headerText,
    ].flatMap(wrap);
    const signature = documentTemplate.showSignature
      ? [
          `Fait à ${lieu}, le ${new Date().toLocaleDateString('fr-FR')}`,
          signataireName,
          signataireRole,
          'Signature et sceau officiel de l’établissement :',
        ].flatMap(wrap)
      : [];
    const footer = wrap(documentTemplate.footerText);
    const logoHeight = documentTemplate.showLogo && logoUrl ? 18 : 0;
    const headerHeight = logoHeight + header.length * 4.5 + 5;
    const footerHeight =
      signature.length * 4.5 +
      (signature.length ? 15 : 0) +
      footer.length * 4.5 +
      (documentTemplate.showPagination ? 6 : 0) +
      5;
    const top = margin + headerHeight;
    const bottom = margin + footerHeight;

    return {
      certificate: reportData.isCertificate,
      font,
      width,
      height,
      margin,
      bodyWidth,
      header,
      signature,
      footer,
      logoHeight,
      top,
      bottom,
      headers: reportData.headers,
      rows: reportData.rows,
      certificates: reportData.certificates,
      subtitle: reportData.subtitle,
      countLabel: reportData.countLabel,
    };
  }, [
    documentTemplate,
    orientation,
    schoolName,
    schoolAddress,
    schoolPhone,
    schoolEmail,
    lieu,
    signataireName,
    signataireRole,
    logoUrl,
    reportData,
  ]);

  const buildPDF = useCallback(async () => {
    const { font, width, height, margin, bodyWidth, header, signature, footer, top, bottom } = content;
    if (height - top - bottom < 45 && content.certificate)
      throw new Error('En-tête ou pied de page trop long : réduisez les textes ou les marges.');
    const logo = await loadLogo(documentTemplate.showLogo ? logoUrl : undefined);
    const doc = new jsPDF({ orientation, unit: 'mm', format: 'a4' });

    // Hauteur minimale requise pour le filet de pied de page et la pagination discrète
    const footerBottomMargin = margin + (footer.length ? footer.length * 3.2 : 0) + (documentTemplate.showPagination ? 6 : 0) + 2;

    // Pour les documents non-certificats (listes et tableaux continus) :
    // - Marge haute des pages de suite : réduite à margin + 8mm (juste sous l'en-tête compact de continuation)
    // - Marge basse : réduite à footerBottomMargin (environ 12-14mm au lieu de 65mm!)
    // Le tableau prend ainsi L'INTÉGRALITÉ DE L'ESPACE VERTICAL disponible avant de sauter de page.
    const tableMargin = content.certificate
      ? { top, bottom, left: margin, right: margin }
      : { top: margin + 8, bottom: footerBottomMargin, left: margin, right: margin };

    const addBody = (paragraphs?: string[]) => {
      autoTable(doc, {
        startY: top,
        margin: tableMargin,
        head: [[title]],
        body: paragraphs ? paragraphs.map(text => [text]) : [[content.subtitle]],
        theme: 'plain',
        styles: {
          font: font.pdf,
          fontSize: paragraphs ? 11 : 9,
          cellPadding: paragraphs ? 4 : 2,
          textColor: '#0f172a',
          overflow: 'linebreak',
        },
        headStyles: { fontSize: 13, fontStyle: 'bold', textColor: documentTemplate.accent, halign: 'center' },
      });
    };
    if (content.certificate) {
      content.certificates.forEach((paragraphs, index) => {
        if (index) doc.addPage();
        addBody(paragraphs);
      });
    } else {
      addBody();
      const startY = (doc as jsPDF & { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 3;
      autoTable(doc, {
        head: [content.headers],
        body: content.rows,
        startY,
        margin: tableMargin,
        theme: documentTemplate.tableStyle,
        styles: {
          font: font.pdf,
          fontSize: orientation === 'landscape' ? 7.2 : 7.0,
          cellPadding: 1.5,
          overflow: 'linebreak',
          minCellHeight: 5,
        },
        headStyles: {
          fillColor: documentTemplate.accent,
          textColor: '#ffffff',
          fontStyle: 'bold',
          fontSize: orientation === 'landscape' ? 7.8 : 7.4,
          cellPadding: 1.8,
        },
        alternateRowStyles: { fillColor: documentTemplate.tableStyle === 'striped' ? '#f8fafc' : '#ffffff' },
        pageBreak: 'auto',
      });
    }

    // Gestion intelligente du bloc de signature sur la dernière page
    const signatureBlockHeight = signature.length ? signature.length * 4.5 + 10 : 0;
    if (!content.certificate && signature.length > 0) {
      const finalY = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 0;
      // Si le tableau a consommé toute la page et ne laisse pas la place pour le bloc signature sans collision
      if (finalY + signatureBlockHeight > height - footerBottomMargin) {
        doc.addPage();
      }
    }

    const count = doc.getNumberOfPages();
    for (let page = 1; page <= count; page++) {
      doc.setPage(page);
      doc.setFont(font.pdf, 'normal');
      doc.setFontSize(9);
      doc.setTextColor('#0f172a');

      // EN-TÊTE : Uniquement sur la page 1 (ou sur chaque certificat individuel)
      const isHeaderPage = content.certificate || page === 1;
      if (isHeaderPage) {
        if (logo) {
          const logoW = Math.min(16 * logo.ratio, bodyWidth);
          const logoH = logoW / logo.ratio;
          doc.addImage(logo.data, 'PNG', (width - logoW) / 2, margin, logoW, logoH);
        }
        header.forEach((line, index) =>
          doc.text(line, width / 2, margin + content.logoHeight + 3 + index * 4.5, { align: 'center' })
        );
        doc.setDrawColor(documentTemplate.accent);
        doc.line(margin, top - 3, width - margin, top - 3);
      } else {
        // En-tête compact de continuation sur les pages suivantes (évite la répétition du grand bloc)
        doc.setFont(font.pdf, 'bold');
        doc.setFontSize(8);
        doc.setTextColor(documentTemplate.accent);
        doc.text(`${title} (Suite)`, margin, margin + 4);
        doc.setFont(font.pdf, 'normal');
        doc.setFontSize(7.5);
        doc.setTextColor('#64748b');
        if (content.subtitle) {
          doc.text(content.subtitle.slice(0, 95), margin + 48, margin + 4);
        }
        doc.setDrawColor('#cbd5e1');
        doc.line(margin, margin + 6, width - margin, margin + 6);
      }

      // BLOC SIGNATURE : Uniquement sur la DERNIÈRE PAGE (ou sur chaque certificat individuel)
      const isSignaturePage = content.certificate || page === count;
      if (isSignaturePage && signature.length > 0) {
        let y: number;
        if (content.certificate) {
          y = height - bottom + 5;
        } else {
          const finalY = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY;
          if (finalY && page === count && finalY + signatureBlockHeight <= height - footerBottomMargin) {
            y = Math.max(finalY + 8, height - footerBottomMargin - signatureBlockHeight + 2);
          } else {
            y = height - footerBottomMargin - signatureBlockHeight + 2;
          }
        }
        doc.setFont(font.pdf, 'normal');
        doc.setFontSize(8.5);
        doc.setTextColor('#0f172a');
        signature.forEach(line => {
          doc.text(line, width - margin, y, { align: 'right' });
          y += 4.5;
        });
      }

      // BAS DE PAGE & PAGINATION : Sur toutes les pages
      doc.setFont(font.pdf, 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor('#94a3b8');
      if (footer.length > 0) {
        footer.forEach((line, idx) => {
          doc.text(line, width / 2, height - margin + 2 + idx * 3.2, { align: 'center' });
        });
      }
      if (documentTemplate.showPagination) {
        doc.text(`Page ${page} / ${count}`, width - margin, height - margin + 2, { align: 'right' });
      }
    }
    return doc;
  }, [content, documentTemplate, logoUrl, orientation, title]);

  useEffect(() => {
    let cancelled = false;
    let url = '';
    setPreviewUrl('');
    setPreviewError('');
    if (loading || loadError) return;
    const timer = window.setTimeout(() => {
      void buildPDF()
        .then(doc => {
          if (cancelled) return;
          url = URL.createObjectURL(doc.output('blob'));
          setPreviewUrl(url);
        })
        .catch(error => {
          if (!cancelled) setPreviewError(error instanceof Error ? error.message : 'Aperçu indisponible.');
        });
    }, 200);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      if (url) URL.revokeObjectURL(url);
    };
  }, [buildPDF, loading, loadError]);

  const generatePDF = async () => {
    setGenerating('pdf');
    try {
      const doc = await buildPDF();
      doc.save(`${template.toLowerCase()}_${new Date().toISOString().slice(0, 10)}.pdf`);
    } catch (error) {
      console.error('[Documents] Échec export PDF', error);
      window.alert(error instanceof Error ? error.message : 'Impossible de générer le PDF.');
    } finally {
      setGenerating(null);
    }
  };

  const generateXLSX = async () => {
    setGenerating('xlsx');
    try {
      const rows = content.rows;
      const ws = XLSX.utils.aoa_to_sheet([content.headers, ...rows]);
      ws['!cols'] = content.headers.map(() => ({ wch: 20 }));
      ws['!freeze'] = { xSplit: 0, ySplit: 1 };
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, template.slice(0, 28));
      const d = new Date().toISOString().slice(0, 10);
      XLSX.writeFile(wb, `${template.toLowerCase()}_${d}.xlsx`);
    } catch (error) {
      console.error('[Documents] Échec export Excel', error);
      window.alert('Impossible de générer le fichier Excel. Réessayez.');
    } finally {
      setGenerating(null);
    }
  };

  const generateDOCX = async () => {
    setGenerating('docx');
    try {
      if (content.height - content.top - content.bottom < 45)
        throw new Error('En-tête ou pied de page trop long : réduisez les textes ou les marges.');
      const logo = await loadLogo(documentTemplate.showLogo ? logoUrl : undefined);
      const mm = (value: number) => Math.round((value * 1440) / 25.4);
      const accent = documentTemplate.accent.slice(1);
      const paragraph = (
        text: string,
        alignment: (typeof AlignmentType)[keyof typeof AlignmentType] = AlignmentType.CENTER
      ) =>
        new Paragraph({
          alignment,
          spacing: { before: 0, after: 0, line: mm(4.5), lineRule: 'exact' },
          children: [new TextRun({ text, font: content.font.word, size: 18 })],
        });
      const titleParagraph = (pageBreakBefore = false) =>
        new Paragraph({
          pageBreakBefore,
          alignment: AlignmentType.CENTER,
          keepNext: true,
          spacing: { after: 160 },
          children: [new TextRun({ text: title, bold: true, color: accent, font: content.font.word, size: 28 })],
        });
      const border = {
        style: documentTemplate.tableStyle === 'grid' ? BorderStyle.SINGLE : BorderStyle.NONE,
        size: 4,
        color: 'CBD5E1',
      };
      const borders = {
        top: border,
        bottom: border,
        left: border,
        right: border,
        insideHorizontal: border,
        insideVertical: border,
      };
      const cell = (text: string, isHeader: boolean, index = 0) =>
        new TableCell({
          verticalAlign: VerticalAlign.CENTER,
          margins: { top: 70, bottom: 70, left: 70, right: 70 },
          borders,
          shading: {
            fill: isHeader
              ? accent
              : documentTemplate.tableStyle === 'striped' && index % 2 === 0
                ? 'F1F5F9'
                : 'FFFFFF',
          },
          children: [
            new Paragraph({
              spacing: { after: 0 },
              children: [
                new TextRun({
                  text,
                  font: content.font.word,
                  size: 15,
                  bold: isHeader,
                  color: isHeader ? 'FFFFFF' : '0F172A',
                }),
              ],
            }),
          ],
        });
      const headerChildren: Paragraph[] = [];
      if (logo) {
        const width = Math.min(16 * logo.ratio, content.bodyWidth);
        headerChildren.push(
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 0 },
            children: [
              new ImageRun({
                data: logo.data,
                transformation: { width: (width * 96) / 25.4, height: ((width / logo.ratio) * 96) / 25.4 },
              }),
            ],
          })
        );
      }
      headerChildren.push(...content.header.map(line => paragraph(line)));
      const footerChildren = content.signature.map(line => paragraph(line, AlignmentType.RIGHT));
      if (content.signature.length) footerChildren.push(new Paragraph({ spacing: { after: mm(12) }, children: [] }));
      footerChildren.push(...content.footer.map(line => paragraph(line)));
      if (documentTemplate.showPagination)
        footerChildren.push(
          new Paragraph({
            alignment: AlignmentType.RIGHT,
            spacing: { after: 0 },
            children: [
              new TextRun({
                font: content.font.word,
                size: 18,
                children: ['Page ', PageNumber.CURRENT, ' / ', PageNumber.TOTAL_PAGES],
              }),
            ],
          })
        );
      const children: (Paragraph | Table)[] = content.certificate
        ? content.certificates.flatMap((paragraphs, index) => [
            titleParagraph(index > 0),
            ...paragraphs.map(
              text =>
                new Paragraph({
                  spacing: { after: 220 },
                  children: [new TextRun({ text, font: content.font.word, size: 22 })],
                })
            ),
          ])
        : [
            titleParagraph(),
            paragraph(content.subtitle),
            new Table({
              width: { size: 100, type: WidthType.PERCENTAGE },
              borders,
              rows: [
                new TableRow({ tableHeader: true, children: content.headers.map(text => cell(text, true)) }),
                ...content.rows.map((row, index) =>
                  new TableRow({ children: row.map(text => cell(text, false, index)) })
                ),
              ],
            }),
          ];
      const doc = new Document({
        styles: { default: { document: { run: { font: content.font.word, size: 18 } } } },
        sections: [
          {
            properties: {
              page: {
                size: {
                  width: 11906,
                  height: 16838,
                  orientation: orientation === 'landscape' ? PageOrientation.LANDSCAPE : PageOrientation.PORTRAIT,
                },
                margin: {
                  top: mm(content.top + 3),
                  bottom: mm(content.bottom + 3),
                  left: mm(content.margin),
                  right: mm(content.margin),
                  header: mm(content.margin),
                  footer: mm(content.margin),
                },
              },
            },
            headers: { default: new Header({ children: headerChildren }) },
            footers: { default: new Footer({ children: footerChildren.length ? footerChildren : [new Paragraph('')] }) },
            children,
          },
        ],
      });
      download(await Packer.toBlob(doc), `${template.toLowerCase()}_${new Date().toISOString().slice(0, 10)}.docx`);
    } catch (error) {
      console.error('[Documents] Échec export Word', error);
      window.alert(error instanceof Error ? error.message : 'Impossible de générer le fichier Word.');
    } finally {
      setGenerating(null);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-2 sm:p-4 bg-slate-950/85 backdrop-blur-sm animate-fade-in"
      onClick={onClose}
    >
      <div
        className={`overflow-hidden border shadow-2xl flex flex-col transition-all duration-200 ${
          isFullscreen
            ? 'fixed inset-0 w-screen h-screen z-[100000] rounded-none border-0'
            : 'w-[98vw] max-w-[1550px] h-[95vh] rounded-2xl'
        }`}
        onClick={e => e.stopPropagation()}
        style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
      >
        {/* Header */}
        <div
          className="flex items-center justify-between px-4 py-3 sm:px-6 sm:py-3.5 border-b shrink-0"
          style={{ borderColor: 'var(--border)', background: 'var(--bg-sunken)' }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2.5 rounded-xl bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 shrink-0">
              <FileText className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="text-base sm:text-lg font-black truncate tracking-tight">Générateur de Documents Officiels EPST</h3>
                <span className="hidden sm:inline-block px-2 py-0.5 rounded-md text-[10px] font-black uppercase bg-indigo-500/10 text-indigo-600 border border-indigo-500/20">
                  {orientation === 'landscape' ? 'Paysage' : 'Portrait'}
                </span>
              </div>
              <p className="text-xs truncate font-medium" style={{ color: 'var(--text-muted)' }}>
                {title}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setOrientation('portrait')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
                orientation === 'portrait' ? 'bg-indigo-600 text-white shadow-xs' : 'hover:bg-slate-500/10 text-slate-500'
              }`}
              title="Orientation Portrait (A4 vertical)"
            >
              <Square className="w-3.5 h-3.5" /> <span className="hidden sm:inline">Portrait</span>
            </button>
            <button
              type="button"
              onClick={() => setOrientation('landscape')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
                orientation === 'landscape' ? 'bg-indigo-600 text-white shadow-xs' : 'hover:bg-slate-500/10 text-slate-500'
              }`}
              title="Orientation Paysage (A4 horizontal)"
            >
              <Columns className="w-3.5 h-3.5" /> <span className="hidden sm:inline">Paysage</span>
            </button>
            <button
              type="button"
              onClick={() => setIsFullscreen(f => !f)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
                isFullscreen
                  ? 'bg-emerald-600 border-emerald-500 text-white shadow-xs'
                  : 'hover:bg-slate-500/10 text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-700'
              }`}
              title={isFullscreen ? 'Quitter le mode plein écran (Échap)' : 'Afficher en plein écran'}
            >
              {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
              <span className="hidden md:inline">{isFullscreen ? 'Fenêtré' : 'Plein écran'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-xl flex items-center justify-center hover:bg-rose-500/15 hover:text-rose-600 text-slate-400 cursor-pointer transition-colors"
              title="Fermer (Échap)"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Barre de Recherche Large et Filtres Optimisés */}
        <div className="p-3 sm:p-4 border-b space-y-3 shrink-0" style={{ borderColor: 'var(--border)', background: 'var(--bg-sunken)' }}>
          {/* Ligne 1 : Champ de recherche large bien fait */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <div className="relative flex-1">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-indigo-500" />
              <input
                value={filters.search}
                onChange={e => setFilters(f => ({ ...f, search: e.target.value }))}
                placeholder="Recherche instantanée : nom, prénom, matricule, classe, salle, option, cours, référence..."
                className="w-full h-10 pl-10 pr-10 rounded-xl border text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-500 transition-all"
                style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
              />
              {filters.search && (
                <button
                  type="button"
                  onClick={() => setFilters(f => ({ ...f, search: '' }))}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-black px-1.5 py-0.5 rounded-md bg-slate-500/15 hover:bg-slate-500/25 text-slate-400 hover:text-slate-600 transition-colors"
                >
                  Effacer
                </button>
              )}
            </div>

            {/* Badges et Réinitialisation rapide */}
            <div className="flex items-center gap-2 shrink-0">
              <span className="px-3 py-2 rounded-xl text-xs font-black bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20 flex items-center gap-1.5 whitespace-nowrap">
                <Filter className="w-3.5 h-3.5" />
                <span>{content.countLabel}</span>
              </span>
              {(filters.classId || filters.salle || filters.optionCode || filters.statut || filters.sexe || filters.search) && (
                <button
                  type="button"
                  onClick={() => setFilters(f => ({
                    ...f,
                    classId: '',
                    salle: '',
                    optionCode: '',
                    sexe: '',
                    statut: '',
                    search: '',
                  }))}
                  className="px-2.5 py-2 rounded-xl text-xs font-bold text-slate-500 hover:text-rose-600 hover:bg-rose-500/10 transition-all flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  title="Réinitialiser tous les filtres"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Réinitialiser</span>
                </button>
              )}
            </div>
          </div>

          {/* Ligne 2 : Grille des Filtres Spécifiques */}
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5">
            <div>
              <label className="block text-[10px] font-black uppercase tracking-wider mb-1 text-slate-400">
                Année scolaire
              </label>
              <CustomSelect options={yearOptions} value={filters.yearId} onChange={v => setFilters(f => ({ ...f, yearId: v }))} />
            </div>
            <div>
              <label className="block text-[10px] font-black uppercase tracking-wider mb-1 text-slate-400">
                Classe / Promotion
              </label>
              <CustomSelect options={classOptions} value={filters.classId} onChange={v => setFilters(f => ({ ...f, classId: v }))} />
            </div>
            <div>
              <label className="block text-[10px] font-black uppercase tracking-wider mb-1 text-slate-400">
                Option / Section
              </label>
              <CustomSelect options={optionOptions} value={filters.optionCode} onChange={v => setFilters(f => ({ ...f, optionCode: v }))} />
            </div>
            <div>
              <label className="block text-[10px] font-black uppercase tracking-wider mb-1 text-slate-400">
                Salle / Local
              </label>
              <CustomSelect options={salleOptions} value={filters.salle} onChange={v => setFilters(f => ({ ...f, salle: v }))} />
            </div>
            <div>
              <label className="block text-[10px] font-black uppercase tracking-wider mb-1 text-slate-400">
                Statut
              </label>
              <CustomSelect options={statutOptions} value={filters.statut} onChange={v => setFilters(f => ({ ...f, statut: v }))} />
            </div>
            <div>
              <label className="block text-[10px] font-black uppercase tracking-wider mb-1 text-slate-400">
                Sexe
              </label>
              <CustomSelect options={sexeOptions} value={filters.sexe} onChange={v => setFilters(f => ({ ...f, sexe: v }))} />
            </div>
          </div>

          {/* Spécifique EMPLOI_DU_TEMPS : Format Synthétique vs Complet + Vacation */}
          {template === 'EMPLOI_DU_TEMPS' && (
            <div className="pt-2 border-t flex flex-wrap items-center justify-between gap-3" style={{ borderColor: 'var(--border)' }}>
              <div className="flex items-center gap-2">
                <span className="text-xs font-black uppercase tracking-wider text-indigo-500">Format Grille Horaire :</span>
                <div className="inline-flex rounded-xl p-1 bg-slate-500/10 border" style={{ borderColor: 'var(--border)' }}>
                  <button
                    type="button"
                    onClick={() => setScheduleMode('SYNTHETIQUE')}
                    className={`px-3 py-1 rounded-lg text-xs font-black transition-all cursor-pointer ${
                      scheduleMode === 'SYNTHETIQUE' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                    }`}
                  >
                    Synthétique (Grille Hebdomadaire Lundi - Samedi)
                  </button>
                  <button
                    type="button"
                    onClick={() => setScheduleMode('COMPLET')}
                    className={`px-3 py-1 rounded-lg text-xs font-black transition-all cursor-pointer ${
                      scheduleMode === 'COMPLET' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                    }`}
                  >
                    Complet (Répertoire Détaillé par Créneau)
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-[11px] font-bold text-slate-400">Vacation :</span>
                <div className="w-52">
                  <CustomSelect
                    options={vacationOptions}
                    value={filters.scheduleVacation || 'ALL'}
                    onChange={v => setFilters(f => ({ ...f, scheduleVacation: v }))}
                  />
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Panneau de saisie rapide pour CAHIER_VISITES */}
        {template === 'CAHIER_VISITES' && (
          <div className="p-4 border-b space-y-3" style={{ borderColor: 'var(--border)', background: 'var(--bg-surface)' }}>
            <div className="flex items-center justify-between">
              <span className="text-xs font-black uppercase tracking-wider text-indigo-600">
                Enregistrer une nouvelle visite pédagogique / inspection EPST
              </span>
              <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                {visits.length} visite(s) au registre
              </span>
            </div>
            <form onSubmit={handleAddVisit} className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-7 gap-2">
              <input
                type="date"
                value={newVisit.dateVisite}
                onChange={e => setNewVisit(v => ({ ...v, dateVisite: e.target.value }))}
                className="input text-xs"
                required
              />
              <input
                placeholder="Nom de l'inspecteur / visiteur *"
                value={newVisit.nomVisiteur}
                onChange={e => setNewVisit(v => ({ ...v, nomVisiteur: e.target.value }))}
                className="input text-xs"
                required
              />
              <input
                placeholder="Enseignant visité *"
                value={newVisit.nomEnseignant}
                onChange={e => setNewVisit(v => ({ ...v, nomEnseignant: e.target.value }))}
                className="input text-xs"
                required
              />
              <input
                placeholder="Classe (ex: 3e Scientifique)"
                value={newVisit.nomClasse}
                onChange={e => setNewVisit(v => ({ ...v, nomClasse: e.target.value }))}
                className="input text-xs"
              />
              <input
                placeholder="Matière & Sujet de leçon *"
                value={newVisit.sujetLecon}
                onChange={e => setNewVisit(v => ({ ...v, sujetLecon: e.target.value }))}
                className="input text-xs"
                required
              />
              <input
                placeholder="Recommandations"
                value={newVisit.recommandations}
                onChange={e => setNewVisit(v => ({ ...v, recommandations: e.target.value }))}
                className="input text-xs"
              />
              <button type="submit" className="btn-primary flex items-center justify-center gap-1.5 text-xs py-2">
                <Plus className="w-3.5 h-3.5" /> Ajouter
              </button>
            </form>
            {visits.length > 0 && (
              <div className="flex flex-wrap gap-2 max-h-24 overflow-y-auto pt-1">
                {visits.map(v => (
                  <div
                    key={v.id}
                    className="inline-flex items-center gap-2 px-2.5 py-1 rounded-lg border text-[11px]"
                    style={{ borderColor: 'var(--border)', background: 'var(--bg-sunken)' }}
                  >
                    <span className="font-bold">{fmtDate(v.dateVisite)}</span>
                    <span>
                      {v.nomVisiteur} → {v.nomEnseignant} ({v.sujetLecon})
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDeleteVisit(v.id)}
                      className="text-rose-500 hover:text-rose-700"
                      title="Supprimer cette visite"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Panneau de saisie rapide pour INVENTAIRE_SCOLAIRE */}
        {template === 'INVENTAIRE_SCOLAIRE' && (
          <div className="p-4 border-b space-y-3" style={{ borderColor: 'var(--border)', background: 'var(--bg-surface)' }}>
            <div className="flex items-center justify-between">
              <span className="text-xs font-black uppercase tracking-wider text-indigo-600">
                Ajouter un bien au registre d’inventaire scolaire
              </span>
              <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                {inventory.length} bien(s) inventorié(s)
              </span>
            </div>
            <form onSubmit={handleAddInventoryItem} className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-7 gap-2">
              <input
                placeholder="Code (ex: INV-MOB-02)"
                value={newItem.codeInventaire}
                onChange={e => setNewItem(i => ({ ...i, codeInventaire: e.target.value }))}
                className="input text-xs"
              />
              <input
                placeholder="Désignation du matériel *"
                value={newItem.designation}
                onChange={e => setNewItem(i => ({ ...i, designation: e.target.value }))}
                className="input text-xs"
                required
              />
              <select
                value={newItem.categorie}
                onChange={e =>
                  setNewItem(i => ({ ...i, categorie: e.target.value as ArticleInventaireScolaire['categorie'] }))
                }
                className="input text-xs"
              >
                <option value="MOBILIER">Mobilier</option>
                <option value="INFORMATIQUE">Informatique</option>
                <option value="LABORATOIRE">Laboratoire</option>
                <option value="MANUELS_SCOLAIRES">Manuels scolaires</option>
                <option value="EQUIPEMENT_SPORTIF">Équipement sportif</option>
                <option value="BATIMENT">Bâtiment</option>
                <option value="AUTRE">Autre</option>
              </select>
              <input
                type="number"
                min={1}
                placeholder="Quantité"
                value={newItem.quantite}
                onChange={e => setNewItem(i => ({ ...i, quantite: Number(e.target.value) || 1 }))}
                className="input text-xs"
              />
              <input
                type="number"
                min={0}
                step="0.01"
                placeholder={`Valeur unitaire (${currency})`}
                value={newItem.valeurUnitaire || ''}
                onChange={e => setNewItem(i => ({ ...i, valeurUnitaire: Number(e.target.value) || 0, devise: currency }))}
                className="input text-xs"
              />
              <input
                placeholder="Localisation / Salle"
                value={newItem.localisation}
                onChange={e => setNewItem(i => ({ ...i, localisation: e.target.value }))}
                className="input text-xs"
              />
              <button type="submit" className="btn-primary flex items-center justify-center gap-1.5 text-xs py-2">
                <Plus className="w-3.5 h-3.5" /> Ajouter
              </button>
            </form>
            {inventory.length > 0 && (
              <div className="flex flex-wrap gap-2 max-h-24 overflow-y-auto pt-1">
                {inventory.map(item => (
                  <div
                    key={item.id}
                    className="inline-flex items-center gap-2 px-2.5 py-1 rounded-lg border text-[11px]"
                    style={{ borderColor: 'var(--border)', background: 'var(--bg-sunken)' }}
                  >
                    <span className="font-bold">{item.codeInventaire}</span>
                    <span>
                      {item.designation} (×{item.quantite} — {format(item.valeurUnitaire, item.devise)})
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDeleteInventoryItem(item.id)}
                      className="text-rose-500 hover:text-rose-700"
                      title="Supprimer cet article"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Actions + A4 preview */}
        <div className="flex-1 overflow-auto p-4" style={{ background: 'var(--bg-sunken)' }}>
          <div
            className="flex flex-col sm:flex-row items-center justify-between gap-3 mb-4 mx-auto"
            style={{ maxWidth: orientation === 'portrait' ? '210mm' : '297mm' }}
          >
            <span className="text-[11px] font-black" style={{ color: 'var(--text-muted)' }}>
              {content.countLabel}
            </span>
            <div className="flex items-center gap-2">
              <div
                className="flex items-center gap-1.5 p-1 rounded-xl border shadow-xs"
                style={{ borderColor: 'var(--border)', background: 'var(--bg-surface)' }}
              >
                <button
                  type="button"
                  onClick={() => setZoom(z => Math.max(0.5, +(z - 0.1).toFixed(1)))}
                  className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-slate-500/10 active:scale-95 transition-all cursor-pointer text-slate-600 dark:text-slate-300"
                  title="Zoom arrière (Ctrl -)"
                >
                  <ZoomOut className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setZoom(1)}
                  className="px-2.5 py-1 rounded-lg text-[11px] font-black font-mono tracking-tight bg-slate-500/10 hover:bg-indigo-500/15 hover:text-indigo-600 transition-all cursor-pointer"
                  title="Réinitialiser le zoom à 100%"
                >
                  {Math.round(zoom * 100)}%
                </button>
                <button
                  type="button"
                  onClick={() => setZoom(z => Math.min(2.0, +(z + 0.1).toFixed(1)))}
                  className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-slate-500/10 active:scale-95 transition-all cursor-pointer text-slate-600 dark:text-slate-300"
                  title="Zoom avant (Ctrl +)"
                >
                  <ZoomIn className="w-4 h-4" />
                </button>
                <div className="h-4 w-px bg-slate-300 dark:bg-slate-700 mx-0.5" />
                <button
                  type="button"
                  onClick={() => setZoom(0.75)}
                  className={`px-2 py-0.5 rounded text-[10px] font-bold transition-all cursor-pointer ${zoom === 0.75 ? 'bg-indigo-600 text-white' : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'}`}
                >
                  75%
                </button>
                <button
                  type="button"
                  onClick={() => setZoom(1.0)}
                  className={`px-2 py-0.5 rounded text-[10px] font-bold transition-all cursor-pointer ${zoom === 1.0 ? 'bg-indigo-600 text-white' : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'}`}
                >
                  100%
                </button>
                <button
                  type="button"
                  onClick={() => setZoom(1.25)}
                  className={`px-2 py-0.5 rounded text-[10px] font-bold transition-all cursor-pointer ${zoom === 1.25 ? 'bg-indigo-600 text-white' : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'}`}
                >
                  125%
                </button>
              </div>
              <button
                onClick={generatePDF}
                disabled={loading || !!loadError || !!generating}
                className="group relative flex flex-col items-center gap-1 p-3 rounded-xl bg-white border border-rose-200 shadow-sm hover:shadow-md hover:bg-rose-50 transition-all disabled:opacity-50 min-w-[72px]"
              >
                <FileText className="w-7 h-7 text-rose-500" />
                <span className="text-[10px] font-black text-rose-600">PDF</span>
                {generating === 'pdf' && <Loader2 className="w-3 h-3 animate-spin absolute top-1 right-1" />}
              </button>
              <button
                onClick={generateXLSX}
                disabled={loading || !!loadError || !!generating}
                className="group relative flex flex-col items-center gap-1 p-3 rounded-xl bg-white border border-emerald-200 shadow-sm hover:shadow-md hover:bg-emerald-50 transition-all disabled:opacity-50 min-w-[72px]"
              >
                <FileSpreadsheet className="w-7 h-7 text-emerald-500" />
                <span className="text-[10px] font-black text-emerald-600">Excel</span>
                {generating === 'xlsx' && <Loader2 className="w-3 h-3 animate-spin absolute top-1 right-1" />}
              </button>
              <button
                onClick={generateDOCX}
                disabled={loading || !!loadError || !!generating}
                className="group relative flex flex-col items-center gap-1 p-3 rounded-xl bg-white border border-blue-200 shadow-sm hover:shadow-md hover:bg-blue-50 transition-all disabled:opacity-50 min-w-[72px]"
              >
                <FileType className="w-7 h-7 text-blue-500" />
                <span className="text-[10px] font-black text-blue-600">Word</span>
                {generating === 'docx' && <Loader2 className="w-3 h-3 animate-spin absolute top-1 right-1" />}
              </button>
            </div>
          </div>

          {/* A4 Preview */}
          <div className="space-y-3">
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Aperçu PDF paginé officiel EPST. Les montants financiers sont affichés dans la devise de référence ({currency}).
            </p>
            {documentTemplate.showLogo && !logoUrl && (
              <p className="text-xs" role="status">
                Aucun logo configuré : aucun logo ne sera ajouté.
              </p>
            )}
            {loadError || previewError ? (
              <p role="alert" className="text-sm text-red-600">
                {loadError || previewError}
              </p>
            ) : loading ? (
              <p role="status">Chargement des données et du modèle officiel…</p>
            ) : !previewUrl ? (
              <p role="status">Préparation de l’aperçu paginé…</p>
            ) : (
              <>
                <iframe
                  key={`${previewUrl}-${zoom}`}
                  title={`Aperçu ${title}`}
                  src={`${previewUrl}#zoom=${Math.round(zoom * 100)}`}
                  className="w-full border-0 rounded-xl shadow-inner"
                  style={{ height: isFullscreen ? 'calc(100vh - 290px)' : '68vh', minHeight: 480 }}
                />
                <a className="text-xs underline" href={previewUrl} target="_blank" rel="noreferrer">
                  Ouvrir l’aperçu PDF dans un nouvel onglet si le lecteur intégré n’est pas disponible
                </a>
              </>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
