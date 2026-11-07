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
  sexe: string;
  statut: string;
  search: string;
}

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
  LISTE_ELEVES: 'LISTE OFFICIELLE DES ÉLÈVES',
  REGISTRE_MATRICULE: 'REGISTRE MATRICULE OFFICIEL EPST',
  BULLETIN_SCOLAIRE: 'RELEVÉ DE COTES & SYNTHÈSE DES BULLETINS',
  CERTIFICAT_SCOLARITE: 'CERTIFICAT DE SCOLARITÉ OFFICIEL',
  PALMARES_ANNUEL: 'PALMARÈS ANNUEL OFFICIEL EPST',
  PV_DELIBERATION: 'PROCÈS-VERBAL OFFICIEL DE DÉLIBÉRATION',
  RECU_PAIEMENT: 'BORDEREAU & CARNET DES REÇUS DE PAIEMENT',
  FACTURE_FRAIS: 'FACTURIER OFFICIEL DES FRAIS SCOLAIRES',
  JOURNAL_CAISSE: 'LIVRE / JOURNAL OFFICIEL DE CAISSE',
  ETAT_FINANCIER: 'ÉTAT FINANCIER & BILAN DE RECOUVREMENT',
  CAHIER_VISITES: 'CAHIER OFFICIEL DES VISITES PÉDAGOGIQUES (INSPECTION EPST)',
  INVENTAIRE_SCOLAIRE: 'REGISTRE D’INVENTAIRE DU PATRIMOINE & MATÉRIEL SCOLAIRE',
  ATTESTATION_ADMIN: 'ATTESTATION ADMINISTRATIVE DE SERVICE',
  CONTRAT_ENSEIGNANT: 'REGISTRE DES CONTRATS & AFFECTATIONS DU PERSONNEL',
  EMPLOI_DU_TEMPS: 'GRILLE HORAIRE & EMPLOI DU TEMPS OFFICIEL',
  FICHE_PRESENCE: 'REGISTRE D’APPEL & FICHE DE PRÉSENCE',
  FICHE_CONDUITE: 'CAHIER DE DISCIPLINE & FICHE DE CONDUITE',
  AUTORISATION_SORTIE: 'BILLET OFFICIEL D’AUTORISATION DE SORTIE & CONVOCATION',
  FICHE_MEDICALE: 'REGISTRE DE SANTÉ & INFIRMERIE SCOLAIRE',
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
  const [documentTemplate, setDocumentTemplate] = useState<DocumentTemplate>({ ...DEFAULT_DOCUMENT_TEMPLATE });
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
    sexe: '',
    statut: '',
    search: '',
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
        setDocumentTemplate(resolveDocumentTemplatesConfig(stored).active);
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
    () => [{ value: '', label: 'Toutes les classes' }, ...classes.map(c => ({ value: c.id, label: c.nom }))],
    [classes]
  );

  const yearOptions = useMemo(
    () => [{ value: '', label: 'Toutes les années' }, ...years.map(y => ({ value: y.id, label: y.nom }))],
    [years]
  );

  const filteredStudents = useMemo(() => {
    return students.filter(s => {
      if (filters.yearId && s.schoolYearId && s.schoolYearId !== filters.yearId) return false;
      if (filters.classId && s.classId !== filters.classId) return false;
      if (filters.sexe && s.sexe !== filters.sexe) return false;
      if (filters.statut && s.statut !== filters.statut) return false;
      if (filters.search) {
        const q = filters.search.toLowerCase();
        const name = `${s.prenom} ${s.nom} ${s.postnom || ''}`.toLowerCase();
        const mat = (s.registrationNumber || '').toLowerCase();
        const cls = (s.nomClasse || '').toLowerCase();
        if (!name.includes(q) && !mat.includes(q) && !cls.includes(q)) return false;
      }
      return true;
    });
  }, [students, filters]);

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
        const list = filteredStudents.length
          ? filteredStudents
          : ([
              {
                id: 'demo_cert',
                registrationNumber: 'MAT-EPST-001',
                prenom: 'Élève',
                nom: 'Inscrit',
                postnom: '',
                sexe: 'M',
                dateNaissance: new Date().toISOString().split('T')[0],
                lieuNaissance: lieu,
                statut: 'ACTIF',
                schoolYearId: filters.yearId,
                classId: filters.classId,
                nomClasse: selectedClass,
                nomParent: 'Parent / Tuteur',
                telephoneParent: '',
              },
            ] as Eleve[]);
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
          isCertificate: true,
          subtitle: `Certificat officiel de scolarité — Année : ${selectedYear}`,
          countLabel: `${list.length} certificat(s) officiel(s)`,
          headers,
          rows,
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
          if (q) {
            const hay = `${slot.nomClasse} ${slot.nomMatiere} ${slot.nomProfesseur} ${slot.jour} ${slot.salle}`.toLowerCase();
            if (!hay.includes(q)) return false;
          }
          return true;
        });
        const headers = ['JOUR', 'CRÉNEAU HORAIRE', 'VACATION', 'CLASSE', 'DISCIPLINE / COURS', 'ENSEIGNANT', 'SALLE'];
        const rows = filteredSlots.map(slot => [
          slot.jour,
          `${slot.heureDebut} - ${slot.heureFin}`,
          slot.vacation || 'MATIN',
          slot.nomClasse || '—',
          slot.nomMatiere || '—',
          slot.nomProfesseur || '—',
          slot.salle || '—',
        ]);
        return {
          isCertificate: false,
          subtitle: `Grille Horaire & Emploi du Temps Officiel — Classe : ${selectedClass} | Séances : ${filteredSlots.length}`,
          countLabel: `${filteredSlots.length} créneau(x) horaire(s)`,
          headers,
          rows: rows.length
            ? rows
            : [['Lundi', '07:30 - 08:20', 'MATIN', selectedClass, 'Cours selon grille EPST', 'Titulaire', 'Salle principale']],
          certificates: [] as string[][],
        };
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
        const list = filteredStudents.length
          ? filteredStudents
          : ([
              {
                id: 'demo_sortie',
                registrationNumber: 'MAT-EPST-001',
                prenom: 'Élève',
                nom: 'Autorisé',
                sexe: 'M',
                dateNaissance: new Date().toISOString().split('T')[0],
                lieuNaissance: lieu,
                statut: 'ACTIF',
                schoolYearId: filters.yearId,
                classId: filters.classId,
                nomClasse: selectedClass,
                nomParent: 'Parent / Tuteur légal',
                telephoneParent: '—',
              },
            ] as Eleve[]);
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
          isCertificate: true,
          subtitle: `Billet Officiel d’Autorisation de Sortie — Classe : ${selectedClass}`,
          countLabel: `${list.length} billet(s) d’autorisation`,
          headers,
          rows,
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
    if (height - top - bottom < 45)
      throw new Error('En-tête ou pied de page trop long : réduisez les textes ou les marges.');
    const logo = await loadLogo(documentTemplate.showLogo ? logoUrl : undefined);
    const doc = new jsPDF({ orientation, unit: 'mm', format: 'a4' });
    const tableMargin = { top, bottom, left: margin, right: margin };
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
        styles: { font: font.pdf, fontSize: 7.5, cellPadding: 1.5, overflow: 'linebreak' },
        headStyles: { fillColor: documentTemplate.accent, textColor: '#ffffff', fontStyle: 'bold' },
        alternateRowStyles: { fillColor: documentTemplate.tableStyle === 'striped' ? '#f1f5f9' : '#ffffff' },
      });
    }
    const count = doc.getNumberOfPages();
    for (let page = 1; page <= count; page++) {
      doc.setPage(page);
      doc.setFont(font.pdf, 'normal');
      doc.setFontSize(9);
      doc.setTextColor('#0f172a');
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
      let y = height - bottom + 5;
      signature.forEach(line => {
        doc.text(line, width - margin, y, { align: 'right' });
        y += 4.5;
      });
      if (signature.length) y += 15;
      footer.forEach(line => {
        doc.text(line, width / 2, y, { align: 'center' });
        y += 4.5;
      });
      if (documentTemplate.showPagination) doc.text(`Page ${page} / ${count}`, width - margin, y + 1, { align: 'right' });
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
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-7xl max-h-[96vh] overflow-hidden rounded-3xl border shadow-2xl flex flex-col"
        onClick={e => e.stopPropagation()}
        style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
      >
        {/* Header */}
        <div
          className="flex items-center justify-between p-4 border-b"
          style={{ borderColor: 'var(--border)', background: 'var(--bg-sunken)' }}
        >
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-indigo-500/15 text-indigo-500">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-lg font-black">Générateur de Documents Officiels EPST</h3>
              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                {title}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setOrientation('portrait')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-black transition-all ${
                orientation === 'portrait' ? 'bg-indigo-600 text-white' : 'hover:bg-slate-200/50'
              }`}
            >
              <Square className="w-3.5 h-3.5" /> Portrait
            </button>
            <button
              onClick={() => setOrientation('landscape')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-black transition-all ${
                orientation === 'landscape' ? 'bg-indigo-600 text-white' : 'hover:bg-slate-200/50'
              }`}
            >
              <Columns className="w-3.5 h-3.5" /> Paysage
            </button>
            <button
              onClick={onClose}
              className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-slate-200/50"
              style={{ background: 'var(--bg-surface)' }}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Filters */}
        <div className="p-4 border-b" style={{ borderColor: 'var(--border)' }}>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div>
              <label
                className="block text-[10px] font-black uppercase tracking-wider mb-1.5"
                style={{ color: 'var(--text-muted)' }}
              >
                Année scolaire
              </label>
              <CustomSelect options={yearOptions} value={filters.yearId} onChange={v => setFilters(f => ({ ...f, yearId: v }))} />
            </div>
            <div>
              <label
                className="block text-[10px] font-black uppercase tracking-wider mb-1.5"
                style={{ color: 'var(--text-muted)' }}
              >
                Classe
              </label>
              <CustomSelect
                options={classOptions}
                value={filters.classId}
                onChange={v => setFilters(f => ({ ...f, classId: v }))}
              />
            </div>
            <div>
              <label
                className="block text-[10px] font-black uppercase tracking-wider mb-1.5"
                style={{ color: 'var(--text-muted)' }}
              >
                Sexe
              </label>
              <CustomSelect options={sexeOptions} value={filters.sexe} onChange={v => setFilters(f => ({ ...f, sexe: v }))} />
            </div>
            <div>
              <label
                className="block text-[10px] font-black uppercase tracking-wider mb-1.5"
                style={{ color: 'var(--text-muted)' }}
              >
                Statut
              </label>
              <CustomSelect
                options={statutOptions}
                value={filters.statut}
                onChange={v => setFilters(f => ({ ...f, statut: v }))}
              />
            </div>
            <div>
              <label
                className="block text-[10px] font-black uppercase tracking-wider mb-1.5"
                style={{ color: 'var(--text-muted)' }}
              >
                Recherche
              </label>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4" style={{ color: 'var(--text-muted)' }} />
                <input
                  value={filters.search}
                  onChange={e => setFilters(f => ({ ...f, search: e.target.value }))}
                  placeholder="Nom, matricule, référence..."
                  className="input w-full pl-9 text-sm"
                />
              </div>
            </div>
          </div>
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
                className="flex items-center gap-1 p-1 rounded-xl border"
                style={{ borderColor: 'var(--border)', background: 'var(--bg-surface)' }}
              >
                <button
                  onClick={() => setZoom(z => Math.max(0.5, +(z - 0.1).toFixed(1)))}
                  className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-slate-200/50"
                  title="Zoom arrière"
                >
                  <ZoomOut className="w-4 h-4" />
                </button>
                <span className="text-[10px] font-black w-10 text-center">{Math.round(zoom * 100)}%</span>
                <button
                  onClick={() => setZoom(z => Math.min(1.5, +(z + 0.1).toFixed(1)))}
                  className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-slate-200/50"
                  title="Zoom avant"
                >
                  <ZoomIn className="w-4 h-4" />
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
              Aperçu PDF paginé identique à l’export officiel EPST. Tous les montants financiers sont convertis dans la devise d’affichage active ({currency}).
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
                  className="w-full border-0 rounded-lg"
                  style={{ height: '65vh', minHeight: 450 }}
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
