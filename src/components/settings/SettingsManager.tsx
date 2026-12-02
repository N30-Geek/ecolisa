import React, { useState, useEffect } from 'react';
import {
  Building2,
  GraduationCap,
  Wallet,
  ShieldCheck,
  CheckCircle2,
  Lock,
  Cpu,
  RefreshCw,
  Save,
  Award,
  Phone,
  Mail,
  MapPin,
  School,
  DollarSign,
  FileCheck,
  CreditCard,
  Printer,
  SlidersHorizontal,
  Trash2,
  Palette,
  User,
  Sun,
  Moon,
  Monitor,
  RotateCcw,
  DatabaseBackup,
  HardDrive,
  Laptop,
  UserCheck,
  Crown
} from 'lucide-react';
import { CustomSelect, SelectOption } from '../common/CustomSelect';
import { NumberInput } from '../common/NumberInput';
import { showToast } from '../common/ToastNotification';
import { PROVINCES_RDC } from '../../data/referentielEPST';
import { SchoolConfig } from '../onboarding/OnboardingWizard';
import { LocalDatabaseService } from '../../services/localDatabase';
import { CardSettingsPanel } from './CardSettingsPanel';
import { DocumentSettingsPanel } from './DocumentSettingsPanel';
import { CurrencySettingsPanel } from './CurrencySettingsPanel';
import { LanMobilePanel } from './LanMobilePanel';
import { RolePermissionsPanel } from './RolePermissionsPanel';
import { Currency, DEFAULT_CURRENCIES, NumberFormatConfig, DEFAULT_NUMBER_FORMAT } from '../../utils/currency';
import { useSchoolConfig } from '../../hooks/useSchoolConfig';
import { useThemeConfig, contrastOnColor } from '../../hooks/useThemeConfig';
import { getGlobalPageSize, setGlobalPageSize, MIN_TABLE_PAGE_SIZE } from '../../hooks/usePagination';
import { ROLE_DETAILS, getDefaultTabForRole } from '../../utils/permissions';
import { WorkstationAssignModal } from '../auth/WorkstationAssignModal';
import {
  getElementaryBulletinType,
  loadElementaryBulletinType,
  setElementaryBulletinType,
  syncElementarySubjectsToDb,
  type ElementaryBulletinType,
} from '../../utils/elementaryBulletinConfig';
import type { AppSettings, ThemeConfig, BackupConfig, UserPreferences, BackupEntry, RôleSystème, WorkstationAssignment, UserAccount } from '../../types';

const PROVINCE_OPTIONS: SelectOption[] = PROVINCES_RDC.map((p) => ({
  value: p,
  label: `Province de ${p}`,
}));

const SCHOOL_TYPE_OPTIONS: SelectOption[] = [
  { value: 'POLYVALENT', label: 'Polyvalent (Général, Technique & Commercial)' },
  { value: 'GENERAL', label: 'Enseignement Général (Maternelle, Primaire, Scientifique)' },
  { value: 'TECHNIQUE', label: 'Enseignement Technique & Professionnel' },
  { value: 'INTERNATIONAL', label: 'Établissement International & Bilingue' },
];

const SCHOOL_STATUS_OPTIONS: SelectOption[] = [
  { value: 'PRIVE_AGREE', label: 'Privé Agréé (Établissement Privé)' },
  { value: 'PUBLIC_ETAT', label: 'Public / Étatique (École Publique de l\'État)' },
  { value: 'CONVENTIONNE_CATHOLIQUE', label: 'Conventionné Catholique (ECP)' },
  { value: 'CONVENTIONNE_PROTESTANT', label: 'Conventionné Protestant (ECP)' },
  { value: 'CONVENTIONNE_KIMBANGUISTE', label: 'Conventionné Kimbanguiste' },
  { value: 'CONVENTIONNE_ISLAMIQUE', label: 'Conventionné Islamique' },
  { value: 'AUTRE', label: 'Autre Régime / Partenariat' },
];

const REGIME_TEACHING_OPTIONS: SelectOption[] = [
  { value: 'EXTERNE', label: 'Externe (Demi-journée)' },
  { value: 'SEMI_INTERNE', label: 'Semi-Interne (Cantine & Repas Midi)' },
  { value: 'INTERNAT', label: 'Internat Complet (Pensionnat Établissement)' },
];

interface SettingsManagerProps {
  onOpenOnboarding: () => void;
}

type SettingsTab =
  | 'school' | 'cycles' | 'promoter' | 'finance' | 'printer'
  | 'cards' | 'documents' | 'appearance' | 'backup' | 'account' | 'system';

/** Libellés lisibles des onglets principaux de l'application (pour le sélecteur « onglet par défaut »). */
const MAIN_TAB_LABELS: Record<string, string> = {
  dashboard: 'Tableau de Bord',
  students: 'Élèves', apprenants: 'Apprenants', classes: 'Classes',
  subjects: 'Matières', years: 'Années Scolaires', teachers: 'Enseignants',
  schedule: 'Horaires', grades: 'Cotes & Notes', examens: 'Examens',
  deliberation: 'Délibérations', invoices: 'Facturation', payroll: 'Paie',
  expenses: 'Dépenses', fees: 'Frais Scolaires', cash: 'Caisse',
  accounting: 'Comptabilité', reports: 'Rapports', analytics: 'Statistiques',
  discipline: 'Discipline', hr: 'Ressources Humaines', leaves: 'Congés',
  pointage: 'Pointage', infirmerie: 'Infirmerie', cantine: 'Cantine',
  ressources: 'Ressources', transport: 'Transport', library: 'Bibliothèque',
  documents: 'Documents', messages: 'Messages', license: 'Licence',
  settings: 'Paramètres', users: 'Utilisateurs', audit: 'Audit',
};

import { SecurityConfirmModal } from '../common/SecurityConfirmModal';

const ACCENT_PRESETS: { name: string; value: string }[] = [
  { name: 'Indigo Élysée', value: '#6366f1' },
  { name: 'Bleu Royal', value: '#2563eb' },
  { name: 'Bleu Marine Nuit', value: '#1e293b' },
  { name: 'Émeraude Académie', value: '#059669' },
  { name: 'Vert Forêt Sombre', value: '#065f46' },
  { name: 'Bordeaux EPST', value: '#991b1b' },
  { name: 'Ambre Trésorerie', value: '#d97706' },
  { name: 'Cuivre & Bronze', value: '#c2410c' },
  { name: 'Violet Impérial', value: '#7c3aed' },
  { name: 'Graphite & Ardoise', value: '#475569' },
];

export const SettingsManager: React.FC<SettingsManagerProps> = ({ onOpenOnboarding }) => {
  // ── Paramètres applicatifs (thème, sauvegardes, préférences utilisateur) ──
  const { config: hookSchoolConfig, setAppSettings, appSettings } = useSchoolConfig();
  const { themeConfig, resolvedTheme, isDark, applyThemeConfig, setAppearance } = useThemeConfig();
  const currentUser = LocalDatabaseService.getCurrentUser();
  const userRole = (currentUser?.role || 'PROMOTEUR_ADMIN') as RôleSystème;

  // Copie locale synchronisée de app_settings (persistée via setAppSettings / bouton Sauvegarder)
  const [appSettingsLocal, setAppSettingsLocal] = useState<AppSettings>({});
  useEffect(() => {
    if (appSettings) setAppSettingsLocal(appSettings);
  }, [appSettings]);

  const [activeTab, setActiveTab] = useState<SettingsTab>('school');
  const [isSaved, setIsSaved] = useState(false);
  const [isSavingCards, setIsSavingCards] = useState(false);
  const [cardsDirty, setCardsDirty] = useState(false);
  const [systemPrinters, setSystemPrinters] = useState<SelectOption[]>([]);
  const [elementaryBulletinType, setElementaryBulletinTypeState] = useState<ElementaryBulletinType>(() => getElementaryBulletinType());
  const [syncingElementarySubjects, setSyncingElementarySubjects] = useState(false);

  useEffect(() => {
    void loadElementaryBulletinType().then(setElementaryBulletinTypeState);
  }, []);

  const handleSelectElementaryBulletinType = async (mode: ElementaryBulletinType) => {
    setElementaryBulletinTypeState(mode);
    await setElementaryBulletinType(mode);
    showToast(
      mode === 'ENSEIGNEMENT_SPECIAL'
        ? 'Bulletin Degré Élémentaire / Enseignement Spécial (IGE/P.S/001) activé pour la 1ère et 2e Année.'
        : 'Bulletin Degré Élémentaire Standard (IGE/P.S/004) activé pour la 1ère et 2e Année.',
      'success'
    );
  };

  const handleSyncElementarySubjects = async () => {
    setSyncingElementarySubjects(true);
    try {
      const res = await syncElementarySubjectsToDb(elementaryBulletinType);
      showToast(
        `${res.total} branches du Degré Élémentaire synchronisées (${res.updated} mise(s) à jour, ${res.created} ajoutée(s)).`,
        'success'
      );
    } catch (err) {
      console.error(err);
      showToast('Erreur lors de la synchronisation des matières du Degré Élémentaire.', 'error');
    } finally {
      setSyncingElementarySubjects(false);
    }
  };

  // Modale de confirmation de sécurité stricte contre la perte accidentelle
  const [securityModal, setSecurityModal] = useState<{
    isOpen: boolean;
    title: string;
    description: string;
    warningNote?: string;
    confirmKeyword: string;
    confirmButtonText: string;
    isDestructive: boolean;
    createSafetyBackup: boolean;
    onConfirm: () => Promise<void> | void;
  }>({
    isOpen: false,
    title: '',
    description: '',
    confirmKeyword: 'CONFIRMER',
    confirmButtonText: 'Confirmer',
    isDestructive: true,
    createSafetyBackup: true,
    onConfirm: () => {},
  });

  // Onglets visibles selon le rôle de l'utilisateur connecté
  const isAdminRole = !currentUser || userRole === 'PROMOTEUR_ADMIN' || ROLE_DETAILS[userRole]?.canEditConfig === true;
  const isFinanceRole = userRole === 'COMPTABLE' || userRole === 'INTENDANT';
  const visibleTabs: SettingsTab[] = isAdminRole
    ? ['school', 'cycles', 'promoter', 'finance', 'printer', 'cards', 'documents', 'appearance', 'backup', 'account', 'system']
    : isFinanceRole
      ? ['finance', 'printer', 'appearance', 'account']
      : ['appearance', 'account'];

  // Bascule sur le premier onglet visible si l'onglet actif n'est pas accessible au rôle
  useEffect(() => {
    if (!visibleTabs.includes(activeTab)) setActiveTab(visibleTabs[0]);
  }, [activeTab, visibleTabs]);

  // ── Menu latéral de navigation des paramètres ──
  const navGroups = [
    {
      title: 'Configuration de l\'Établissement',
      items: [
        { id: 'school', label: 'Profil & Statut', icon: Building2 },
        { id: 'cycles', label: 'Cycles & Options', icon: GraduationCap },
        { id: 'promoter', label: 'Promoteur & 2FA', icon: ShieldCheck },
        { id: 'finance', label: 'Devise & Caisse', icon: Wallet },
        { id: 'printer', label: 'Imprimantes', icon: Printer },
        { id: 'cards', label: 'Atelier des cartes', icon: CreditCard },
        { id: 'documents', label: 'Modèles de documents', icon: FileCheck },
      ],
    },
    {
      title: 'Personnalisation',
      items: [
        { id: 'appearance', label: 'Apparence', icon: Palette },
        { id: 'account', label: 'Mon Compte', icon: User },
      ],
    },
    {
      title: 'Système',
      items: [
        { id: 'backup', label: 'Sauvegardes', icon: DatabaseBackup },
        { id: 'system', label: 'HWID & Système', icon: Cpu },
      ],
    },
  ].map((g) => ({ ...g, items: g.items.filter((t) => visibleTabs.includes(t.id as SettingsTab)) }))
    .filter((g) => g.items.length > 0);

  const [isRefreshingPrinters, setIsRefreshingPrinters] = useState(false);

  const fetchPrinters = async () => {
    setIsRefreshingPrinters(true);
    const electron = (window as any).electronAPI;
    try {
      if (electron?.getPrinters) {
        const list = await electron.getPrinters();
        if (Array.isArray(list) && list.length > 0) {
          const options = list.map((p: any) => ({
            value: p.name,
            label: `${p.isThermal ? '[Ticket]' : '[A4]'} ${p.displayName || p.name}${p.isDefault ? ' (Par défaut OS)' : ''}`,
          }));
          setSystemPrinters(options);

          const defaultPrinter = list.find((p: any) => p.isDefault);
          const firstThermal = list.find((p: any) => p.isThermal);
          const firstA4 = list.find((p: any) => p.isA4) || defaultPrinter || list[0];

          setConfig(prev => {
            const next = { ...prev };
            if (!prev.thermalPrinterName) {
              next.thermalPrinterName = firstThermal ? firstThermal.name : (defaultPrinter ? defaultPrinter.name : list[0].name);
            }
            if (!prev.a4PrinterName) {
              next.a4PrinterName = firstA4 ? firstA4.name : (defaultPrinter ? defaultPrinter.name : list[0].name);
            }
            return next;
          });
          setIsRefreshingPrinters(false);
          return;
        }
      }
    } catch (e) {
      console.warn('Erreur getPrinters :', e);
    }
    setSystemPrinters([
      { value: '', label: 'Aucune imprimante détectée — dialogue d\'impression par défaut' },
    ]);
    setIsRefreshingPrinters(false);
  };

  const testPrint = async (format: 'thermal' | 'a4') => {
    const electron = (window as any).electronAPI;
    const printer = format === 'thermal' ? config.thermalPrinterName : config.a4PrinterName;
    const fn = format === 'thermal' ? electron?.printThermal : electron?.printA4;
    if (!fn) {
      showToast('Impression indisponible', "L'API d'impression n'est pas accessible.", 'error');
      return;
    }
    const html = format === 'thermal'
      ? `<div style="font-family:Arial,sans-serif;text-align:center;padding:8px"><h3>Test imprimante thermique</h3><p>${new Date().toLocaleString('fr-FR')}</p></div>`
      : `<div style="font-family:Arial,sans-serif;padding:20mm"><h2>Test imprimante A4</h2><p>Imprimante : ${printer || 'Par défaut'}</p><p>${new Date().toLocaleString('fr-FR')}</p></div>`;
    try {
      const result = await fn({ html, deviceName: printer, silent: config.directSilentPrint ?? true });
      if (result?.success) {
        showToast('Test envoyé', `Page test envoyée à ${printer || "l'imprimante par défaut"}`, 'success');
      } else {
        showToast('Échec du test', result?.error || "L'impression de test a échoué.", 'error');
      }
    } catch (err: any) {
      showToast('Erreur de test', err?.message || "Impossible d'envoyer l'impression de test.", 'error');
    }
  };

  useEffect(() => {
    if (activeTab === 'printer' && systemPrinters.length <= 1) {
      fetchPrinters();
    }
  }, [activeTab, systemPrinters.length]);

  // ── Sauvegardes locales (Electron uniquement) ────────────────────────────
  const [dbPath, setDbPath] = useState<string>('');
  const [backupDir, setBackupDir] = useState<string>('');
  const [backups, setBackups] = useState<BackupEntry[]>([]);
  const [isCreatingBackup, setIsCreatingBackup] = useState(false);

  const refreshBackups = async () => {
    try {
      setBackups(await LocalDatabaseService.listBackups());
    } catch {}
  };

  useEffect(() => {
    LocalDatabaseService.getDbPath().then((p) => setDbPath(p || '')).catch(() => {});
    LocalDatabaseService.getBackupDirectory().then((d) => setBackupDir(d || '')).catch(() => {});
    refreshBackups();
  }, []);

  const handleSelectBackupDir = async () => {
    try {
      const res = await LocalDatabaseService.selectBackupDirectory();
      if (!res.canceled && res.path) {
        const updateRes = await LocalDatabaseService.setBackupDirectory(res.path);
        const newPath = updateRes.path || res.path;
        setBackupDir(newPath);
        setBackupConfigLocal({ backupFolder: newPath });
        await refreshBackups();
        showToast('Dossier mis à jour', `Emplacement de sauvegarde défini sur : ${newPath}`, 'success');
      }
    } catch (e: any) {
      showToast('Erreur', e?.message || 'Impossible de changer le dossier.', 'error');
    }
  };

  const handleResetBackupDir = async () => {
    try {
      const res = await LocalDatabaseService.setBackupDirectory(null);
      setBackupDir(res.path || '');
      setBackupConfigLocal({ backupFolder: '' });
      await refreshBackups();
      showToast('Emplacement réinitialisé', 'Le dossier interne par défaut est réactivé.', 'info');
    } catch (e: any) {
      showToast('Erreur', e?.message || 'Impossible de réinitialiser.', 'error');
    }
  };

  const handleOpenBackupDir = async () => {
    try {
      const ok = await LocalDatabaseService.openBackupDirectory();
      if (!ok) {
        showToast('Info', "Impossible d'ouvrir l'explorateur automatiquement.", 'info');
      }
    } catch (e: any) {
      showToast('Erreur', e?.message || "Erreur d'ouverture.", 'error');
    }
  };

  const [currencies, setCurrencies] = useState<Currency[]>(() => DEFAULT_CURRENCIES);
  const [referenceCurrency, setReferenceCurrency] = useState(() => {
    const ref = currencies.find((c) => c.isReference)?.code || currencies[0]?.code || 'USD';
    return ref;
  });
  const [displayCurrency, setDisplayCurrency] = useState(() => referenceCurrency);
  const [numberFormat, setNumberFormat] = useState<NumberFormatConfig>(() => DEFAULT_NUMBER_FORMAT);

  const defaultCardCustomization = {
    selectedFields: ['nom', 'postnom', 'prenom', 'dateNaissance', 'sexe', 'adressePhysique', 'provinceOrigine', 'nomClasse', 'registrationNumber'],
    legalMention: 'Cette carte est strictement personnelle. Toute falsification est punissable par la loi.',
    validityPeriod: '2025–2026',
    contactPhone: '+243 81 555 0192',
    contactEmail: 'contact@ecolisa.cd',
    showCoatOfArms: true,
    showCountryFlag: true,
    showFiligree: true,
    showMiniLogos: true,
    cardTheme: 'blue' as const,
    cardLayout: 'portrait' as const,
    byCycle: {},
    filigreeType: 'pattern' as const,
    filigreeText: 'EPST',
    filigreeShape: 'circles' as const,
    filigreeImage: '',
    filigreeOpacity: 0.18,
    filigreeDensity: 'medium' as const,
    headerAlign: 'center' as const,
    photoPosition: 'right' as const,
    fieldsLayout: 'grid' as const,
    textAlign: 'left' as const,
    showQR: true,
    showTricolor: true,
    showSchoolSeal: true,
  };

  const [config, setConfig] = useState<SchoolConfig>(() => ({
    schoolName: 'Complexe Scolaire ACADEMIA / ECOLISA',
    secopeCode: 'SECOPE-99201-KIN',
    schoolType: 'POLYVALENT',
    schoolStatus: 'PRIVE_AGREE',
    regime: 'EXTERNE',
    arreteAgrement: 'Arrêté MINEPST/N°0451/2022',
    province: 'Kinshasa',
    subDivision: 'Gombe / Lukunga',
    address: '12, Avenue de la Justice, Q. Golf, C. Gombe',
    phone: '+243 81 555 0192',
    email: 'contact@ecolisa.cd',
    motto: 'Discipline - Travail - Excellence',
    logoUrl: 'https://images.unsplash.com/photo-1546410531-bb4caa6b424d?w=150&auto=format&fit=crop&q=80',
    selectedCycles: ['PRIMAIRE', 'CTEB', 'HUMANITES'],
    selectedOptions: ['MATH_PHYS', 'COMMERCE', 'BIO_CHIMIE'],
    currency: 'USD',
    exchangeRate: 2850,
    currencies: DEFAULT_CURRENCIES,
    referenceCurrency: 'USD',
    displayCurrency: 'USD',
    subscriptionPlan: 'ANNUEL',
    paymentMethod: 'MOBILE_MONEY',
    promoterName: 'Dr. Jean-Baptiste KABANGE',
    promoterRole: 'PROMOTEUR_ADMIN',
    promoterEmail: 'admin@ecolisa.cd',
    promoterPhone2FA: '+243 81 234 5678',
    promoterPinCode: '992001',
    activeSchoolYear: '2025–2026',
    hwid: 'HWID-ED25519-RDC-99201-NODE-MAC',
    cardCustomization: defaultCardCustomization,
    thermalPrinterName: '',
    a4PrinterName: '',
    directSilentPrint: true,
  }));

  // Signalisation & Attribution du Poste de Travail
  const [workstationAssignment, setWorkstationAssignment] = useState<WorkstationAssignment | null>(null);
  const [isAssignModalOpen, setIsAssignModalOpen] = useState(false);
  const [systemUsers, setSystemUsers] = useState<UserAccount[]>([]);

  // Charger la config depuis SQLite (unique source de vérité) au montage.
  useEffect(() => {
    LocalDatabaseService.getConfig('school_config').then((raw) => {
      if (!raw) return;
      const parsed = raw as SchoolConfig;
      setConfig({
        ...parsed,
        cardCustomization: { ...defaultCardCustomization, ...parsed.cardCustomization },
      });
      if (parsed.currencies?.length) setCurrencies(parsed.currencies);
      if (parsed.referenceCurrency) setReferenceCurrency(parsed.referenceCurrency);
      if (parsed.displayCurrency) setDisplayCurrency(parsed.displayCurrency);
      if (parsed.numberFormat) setNumberFormat({ ...DEFAULT_NUMBER_FORMAT, ...parsed.numberFormat });
    });

    LocalDatabaseService.getConfig('workstation_assignment').then((assign: any) => {
      if (assign) setWorkstationAssignment(assign);
    });

    LocalDatabaseService.getUsers().then((users) => {
      if (users) setSystemUsers(users.filter(u => u.statut !== 'SUSPENDU'));
    });
  }, []);

  const handleSaveWorkstationAssignment = async (assignment: WorkstationAssignment) => {
    await LocalDatabaseService.setConfig('workstation_assignment', assignment);
    localStorage.setItem('ecolisa_workstation_assignment', JSON.stringify(assignment));
    setWorkstationAssignment(assignment);
    showToast('Poste configuré', `L'attribution de cette machine "${assignment.stationName}" a été enregistrée.`, 'success');
  };

  const handleSave = async () => {
    if (activeTab === 'documents') return;
    if (activeTab === 'cards') {
      if (!isAdminRole || isSavingCards) return;
      setIsSavingCards(true);
      try {
        const latest = await LocalDatabaseService.getConfig('school_config');
        if (!latest) throw new Error('Configuration de l’établissement indisponible.');
        await LocalDatabaseService.setConfig('school_config', { ...latest, cardCustomization: config.cardCustomization }, true);
        setCardsDirty(false);
        setIsSaved(true);
        window.dispatchEvent(new Event('ecolisa:config:change'));
        showToast('Modèle enregistré', 'Les cartes générées utiliseront ces réglages et les exceptions par cycle.', 'success');
      } catch {
        showToast('Enregistrement impossible', 'Vos modifications restent disponibles. Réessayez.', 'error');
      } finally {
        setIsSavingCards(false);
      }
      return;
    }
    const updated = {
      ...config,
      currencies,
      referenceCurrency,
      displayCurrency,
      numberFormat,
      exchangeRate: (currencies.find((c) => c.code === 'CDF')?.rateToReference) || config.exchangeRate || 2850,
    };
    // Source de vérité unique : SQLite. Pas de localStorage.
    await LocalDatabaseService.setConfig('school_config', updated);
    // Persiste aussi les réglages applicatifs (thème, sauvegardes, préférences utilisateur)
    await setAppSettings({ ...(appSettings || {}), ...(appSettingsLocal || {}) });
    try {
      window.dispatchEvent(new Event('ecolisa:config:change'));
    } catch {}
    setIsSaved(true);
    setTimeout(() => setIsSaved(false), 3000);
  };

  const toggleCycle = (code: string) => {
    setConfig((prev) => ({
      ...prev,
      selectedCycles: prev.selectedCycles.includes(code)
        ? prev.selectedCycles.filter((c) => c !== code)
        : [...prev.selectedCycles, code],
    }));
  };

  // ── Helpers pour les nouveaux onglets Apparence / Backup / Compte ──
  const setThemeConfigLocal = (next: Partial<ThemeConfig>) => {
    const merged: ThemeConfig = { ...themeConfig, ...appSettingsLocal?.themeConfig, ...next };
    setAppSettingsLocal((prev) => ({ ...prev, themeConfig: merged }));
    applyThemeConfig(merged);
  };

  const setBackupConfigLocal = (next: Partial<BackupConfig>) => {
    setAppSettingsLocal((prev) => ({
      ...prev,
      backupConfig: { ...defaultBackupConfig, ...prev?.backupConfig, ...next },
    }));
  };

  const setUserPrefsLocal = (next: Partial<UserPreferences>) => {
    if (!currentUser) return;
    setAppSettingsLocal((prev) => {
      const byUser = { ...(prev?.userPreferences || {}) };
      byUser[currentUser.id] = { ...defaultUserPreferences, ...byUser[currentUser.id], ...next };
      return { ...prev, userPreferences: byUser };
    });
  };

  const defaultBackupConfig: BackupConfig = {
    enabled: true,
    autoBackup: false,
    autoBackupIntervalMinutes: 60,
    maxBackups: 10,
    compressBackups: true,
    includeDocuments: false,
  };

  const defaultUserPreferences: UserPreferences = {
    defaultTab: getDefaultTabForRole(userRole),
    compactLists: true,
    emailNotifications: true,
    sessionTimeoutMinutes: 30,
    landingPage: 'dashboard',
    language: 'fr',
    sidebarCollapsed: false,
  };

  const userPrefs: UserPreferences = currentUser
    ? { ...defaultUserPreferences, ...(appSettingsLocal?.userPreferences?.[currentUser.id] || {}) }
    : defaultUserPreferences;

  const backupCfg: BackupConfig = { ...defaultBackupConfig, ...(appSettingsLocal?.backupConfig || {}) };

  const handleCreateBackup = async () => {
    setIsCreatingBackup(true);
    try {
      const b = await LocalDatabaseService.createBackup('MANUAL', backupCfg.compressBackups);
      if (b) {
        showToast('Sauvegarde créée', `Fichier : ${b.name} (${formatSize(b.size)})`, 'success');
        await refreshBackups();
      } else {
        showToast('Échec', 'La sauvegarde n\'a pas pu être créée.', 'error');
      }
    } finally {
      setIsCreatingBackup(false);
    }
  };

  const handleRestoreBackup = (entry: BackupEntry) => {
    setSecurityModal({
      isOpen: true,
      title: 'Restaurer une sauvegarde SQLite',
      description: `Vous vous apprêtez à restaurer l'état de la base "${entry.name}" (${formatSize(entry.size)}) créée le ${new Date(entry.createdAt).toLocaleString('fr-FR')}. Les données actuelles seront remplacées par cette archive.`,
      warningNote: 'Cette opération recharge les tables de la base de données. Un point de restauration automatique de l\'état actuel est créé immédiatement avant pour garantir zéro perte.',
      confirmKeyword: 'RESTAURER',
      confirmButtonText: 'Restaurer la base',
      isDestructive: true,
      createSafetyBackup: true,
      onConfirm: async () => {
        const ok = await LocalDatabaseService.restoreBackup(entry.id);
        if (ok) {
          showToast('Base restaurée avec succès', 'L\'application va être rechargée...', 'success');
          setTimeout(() => window.location.reload(), 1200);
        } else {
          showToast('Échec de la restauration', 'Impossible d\'appliquer la sauvegarde.', 'error');
        }
      },
    });
  };

  const handleDeleteBackup = (entry: BackupEntry) => {
    setSecurityModal({
      isOpen: true,
      title: 'Supprimer une sauvegarde SQLite',
      description: `Confirmez-vous la suppression du fichier de sauvegarde "${entry.name}" (${formatSize(entry.size)}) ?`,
      warningNote: 'Ce fichier de sauvegarde locale sera définitivement retiré du stockage.',
      confirmKeyword: 'SUPPRIMER',
      confirmButtonText: 'Supprimer définitivement',
      isDestructive: true,
      createSafetyBackup: false,
      onConfirm: async () => {
        const ok = await LocalDatabaseService.deleteBackup(entry.id);
        if (ok) {
          showToast('Sauvegarde supprimée', '', 'success');
          await refreshBackups();
        } else {
          showToast('Échec', 'Impossible de supprimer la sauvegarde.', 'error');
        }
      },
    });
  };

  const formatSize = (bytes: number) => {
    if (bytes > 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`;
    if (bytes > 1024) return `${(bytes / 1024).toFixed(1)} Ko`;
    return `${bytes} octets`;
  };

  return (
    <div className="space-y-5 animate-fade-in p-4 sm:p-6 select-none">
      {/* HEADER PARAMÈTRES */}
      <div
        className="p-4 sm:p-5 rounded-none border flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}
      >
        <div className="flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-none border border-indigo-500/30 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
            <School className="w-5 h-5 stroke-[2]" />
          </div>
          <div>
            <h1 className="text-lg sm:text-xl font-semibold tracking-tight" style={{ color: 'var(--text-primary)' }}>
              Paramètres du Système & Configuration Établissement
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-normal">
              Gestion de l'identité scolaire, du statut juridique, des cycles EPST et du compte Promoteur.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={onOpenOnboarding}
            className="px-3.5 h-8.5 rounded-none border border-slate-300 dark:border-slate-700 hover:bg-slate-500/10 text-slate-700 dark:text-slate-300 font-medium text-xs transition-colors flex items-center gap-2 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Relancer l'Onboarding</span>
          </button>
        </div>
      </div>

      {/* CORPS DE L'ONGLET SÉLECTIONNÉ */}
      <div className="grid grid-cols-1 lg:grid-cols-[230px_minmax(0,1fr)] gap-5">
        {/* MENU LATÉRAL DES PARAMÈTRES */}
        <div
          className="p-3.5 rounded-none border h-fit space-y-4"
          style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}
        >
          <div className="px-2 pt-1 border-b border-slate-200 dark:border-slate-800 pb-2.5">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Paramètres ECOLISA
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              Configuration globale & personnalisation
            </p>
          </div>

          <div className="space-y-4">
            {navGroups.map((group) => (
              <div key={group.title} className="space-y-1">
                <p className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  {group.title}
                </p>
                <div className="space-y-1">
                  {group.items.map((t) => {
                    const TabIcon = t.icon;
                    const isActive = activeTab === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setActiveTab(t.id as SettingsTab)}
                        className={`w-full flex items-center gap-2.5 px-2.5 h-9 rounded-none text-xs transition-colors cursor-pointer text-left border-l-3 ${
                          isActive
                            ? 'bg-indigo-50/90 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 font-semibold border-indigo-600 dark:border-indigo-400 shadow-2xs'
                            : 'text-slate-700 dark:text-slate-300 hover:bg-slate-500/10 hover:text-slate-950 dark:hover:text-white font-normal border-transparent'
                        }`}
                      >
                        <TabIcon className={`w-4 h-4 shrink-0 ${isActive ? 'text-indigo-600 dark:text-indigo-400 stroke-[2]' : 'text-slate-400 dark:text-slate-500 stroke-[1.8]'}`} />
                        <span className="truncate flex-1">{t.label}</span>
                        {isActive && (
                          <div className="w-1.5 h-1.5 rounded-none bg-indigo-600 dark:bg-indigo-400 shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
            <button
              onClick={handleSave}
              disabled={isSavingCards || activeTab === 'documents'}
              className="w-full h-8.5 rounded-none bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs flex items-center justify-center gap-2 shadow-2xs cursor-pointer disabled:opacity-60 transition-colors"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{isSavingCards ? 'Enregistrement…' : activeTab === 'documents' ? 'Enregistrer dans l’atelier' : cardsDirty && activeTab === 'cards' ? 'Enregistrer la carte' : isSaved ? 'Enregistré !' : 'Sauvegarder'}</span>
            </button>
          </div>
        </div>

        {/* PANNEAU DE CONTENU */}
        <div
          className="p-5 xl:p-6 rounded-none border space-y-6 min-h-[60vh] min-w-0"
          style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}
        >
        {/* ONGLET 1 : PROFIL & IDENTITÉ COMPLÈTE DE L'ÉTABLISSEMENT */}
        {activeTab === 'school' && (
          <div className="space-y-5 animate-fade-in">
            {/* En-tête de complétude du dossier établissement */}
            {(() => {
              const trackedFields = [
                config.schoolName, config.sigle, config.secopeCode, config.schoolCode,
                config.arreteAgrement, config.province, config.subDivision, config.city,
                config.address, config.phone, config.email, config.motto,
                config.promoterName, config.prefetName || config.directeurName,
                config.nif || config.idNat, config.bankAccount || config.mobileMoneyNumber,
              ];
              const filled = trackedFields.filter(v => String(v || '').trim().length > 0).length;
              const pct = Math.round((filled / trackedFields.length) * 100);
              return (
                <div
                  className="p-4 border flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  style={{
                    background: 'var(--bg-sunken)',
                    borderColor: 'var(--border-strong, var(--border))',
                    borderRadius: 'var(--radius-md, 8px)',
                  }}
                >
                  <div>
                    <h3 className="text-xs font-black uppercase tracking-wider" style={{ color: 'var(--brand-600, #4f46e5)' }}>
                      Fiche Signalétique & Identité Complète de l'Établissement
                    </h3>
                    <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                      Ces informations alimentent automatiquement vos bulletins, PV officiels, factures, reçus et certificats scolaires.
                    </p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <div className="w-28 h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{ width: `${pct}%`, background: 'var(--brand-600, #4f46e5)' }}
                      />
                    </div>
                    <span className="text-xs font-black font-mono" style={{ color: 'var(--brand-600, #4f46e5)' }}>
                      {pct}%
                    </span>
                  </div>
                </div>
              );
            })()}

            {/* BLOC 1 : IDENTITÉ ADMINISTRATIVE & AGRÉMENT EPST */}
            <div
              className="p-4 border space-y-4"
              style={{ borderColor: 'var(--border)', borderRadius: 'var(--radius-md, 8px)' }}
            >
              <h4 className="text-[11px] font-black uppercase tracking-wider pb-2 border-b" style={{ color: 'var(--text-primary)', borderColor: 'var(--border)' }}>
                1. Identité Officielle & Agrément EPST
              </h4>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5">
                <div className="sm:col-span-7 space-y-1">
                  <label className="text-[10.5px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                    Nom Officiel de l'Établissement *
                  </label>
                  <input
                    type="text"
                    value={config.schoolName}
                    onChange={(e) => setConfig({ ...config, schoolName: e.target.value })}
                    placeholder="ex : Complexe Scolaire Zelda Tech"
                    className="input w-full font-bold"
                  />
                </div>

                <div className="sm:col-span-3 space-y-1">
                  <label className="text-[10.5px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                    Sigle / Abréviation
                  </label>
                  <input
                    type="text"
                    value={config.sigle || ''}
                    onChange={(e) => setConfig({ ...config, sigle: e.target.value })}
                    placeholder="ex : C.S. ZELDA"
                    className="input w-full font-mono uppercase font-bold"
                  />
                </div>

                <div className="sm:col-span-2 space-y-1">
                  <label className="text-[10.5px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                    Année Création
                  </label>
                  <input
                    type="text"
                    value={config.foundedYear || ''}
                    onChange={(e) => setConfig({ ...config, foundedYear: e.target.value })}
                    placeholder="ex : 2015"
                    className="input w-full font-mono font-bold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div className="space-y-1">
                  <label className="text-[10.5px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                    Code SECOPE / EPST
                  </label>
                  <input
                    type="text"
                    value={config.secopeCode}
                    onChange={(e) => setConfig({ ...config, secopeCode: e.target.value })}
                    placeholder="ex : SECOPE-99201-KIN"
                    className="input w-full font-mono font-bold"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10.5px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                    Code Matricule École (E-EPST)
                  </label>
                  <input
                    type="text"
                    value={config.schoolCode || ''}
                    onChange={(e) => setConfig({ ...config, schoolCode: e.target.value })}
                    placeholder="ex : 10425-KIN-01"
                    className="input w-full font-mono font-bold"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10.5px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                    Devise de l'École
                  </label>
                  <input
                    type="text"
                    value={config.motto || ''}
                    onChange={(e) => setConfig({ ...config, motto: e.target.value })}
                    placeholder="ex : Discipline · Travail · Excellence"
                    className="input w-full italic font-semibold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                <div className="space-y-1">
                  <label className="text-[10.5px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                    Type d'Établissement
                  </label>
                  <CustomSelect
                    variant="boxed"
                    size="sm"
                    options={SCHOOL_TYPE_OPTIONS}
                    value={config.schoolType || 'POLYVALENT'}
                    onChange={(val) => setConfig({ ...config, schoolType: val })}
                    className="w-full"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10.5px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                    Statut Juridique
                  </label>
                  <CustomSelect
                    variant="boxed"
                    size="sm"
                    options={SCHOOL_STATUS_OPTIONS}
                    value={config.schoolStatus || 'PRIVE_AGREE'}
                    onChange={(val) => setConfig({ ...config, schoolStatus: val })}
                    className="w-full"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10.5px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                    Régime d'Enseignement
                  </label>
                  <CustomSelect
                    variant="boxed"
                    size="sm"
                    options={REGIME_TEACHING_OPTIONS}
                    value={config.regime || 'EXTERNE'}
                    onChange={(val) => setConfig({ ...config, regime: val })}
                    className="w-full"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10.5px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                    Réseau / Coordination
                  </label>
                  <CustomSelect
                    variant="boxed"
                    size="sm"
                    options={[
                      { value: 'PRIVE_AGREE', label: 'École Privée Agréée' },
                      { value: 'NON_CONVENTIONNE', label: 'Officiel (Non Conventionné)' },
                      { value: 'CATHOLIQUE', label: 'Conventionné Catholique' },
                      { value: 'PROTESTANT', label: 'Conventionné Protestant' },
                      { value: 'KIMBANGUISTE', label: 'Conventionné Kimbanguiste' },
                      { value: 'ISLAMIQUE', label: 'Conventionné Islamique' },
                      { value: 'SALUTISTE', label: 'Conventionné Salutiste' },
                      { value: 'AUTRE', label: 'Autre Réseau' },
                    ]}
                    value={config.network || 'PRIVE_AGREE'}
                    onChange={(val) => setConfig({ ...config, network: val })}
                    className="w-full"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5">
                <div className="sm:col-span-8 space-y-1">
                  <label className="text-[10.5px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                    N° Arrêté d'Agrément MINEPST
                  </label>
                  <input
                    type="text"
                    value={config.arreteAgrement || ''}
                    onChange={(e) => setConfig({ ...config, arreteAgrement: e.target.value })}
                    placeholder="Arrêté MINEPST/CABMIN/N°0451/2022"
                    className="input w-full font-bold"
                  />
                </div>

                <div className="sm:col-span-4 space-y-1">
                  <label className="text-[10.5px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                    Date de l'Arrêté d'Agrément
                  </label>
                  <input
                    type="date"
                    value={config.arreteDate || ''}
                    onChange={(e) => setConfig({ ...config, arreteDate: e.target.value })}
                    className="input w-full font-mono"
                  />
                </div>
              </div>
            </div>

            {/* BLOC 2 : LOCALISATION & RATTACHEMENT ADMINISTRATIF */}
            <div
              className="p-4 border space-y-4"
              style={{ borderColor: 'var(--border)', borderRadius: 'var(--radius-md, 8px)' }}
            >
              <h4 className="text-[11px] font-black uppercase tracking-wider pb-2 border-b" style={{ color: 'var(--text-primary)', borderColor: 'var(--border)' }}>
                2. Localisation & Rattachement Administratif (PROVED / Sous-PROVED)
              </h4>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                <div className="space-y-1">
                  <label className="text-[10.5px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                    Province Éducative (PROVED)
                  </label>
                  <CustomSelect
                    variant="boxed"
                    size="sm"
                    options={PROVINCE_OPTIONS}
                    value={config.province}
                    onChange={(val) => setConfig({ ...config, province: val })}
                    className="w-full"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10.5px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                    Sous-Division (Sous-PROVED)
                  </label>
                  <input
                    type="text"
                    value={config.subDivision || ''}
                    onChange={(e) => setConfig({ ...config, subDivision: e.target.value })}
                    placeholder="ex : Kinshasa / Gombe"
                    className="input w-full font-semibold"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10.5px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                    Ville / Territoire
                  </label>
                  <input
                    type="text"
                    value={config.city || ''}
                    onChange={(e) => setConfig({ ...config, city: e.target.value })}
                    placeholder="ex : Kinshasa, Lubumbashi, Goma..."
                    className="input w-full font-semibold"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10.5px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                    Commune / Secteur
                  </label>
                  <input
                    type="text"
                    value={config.commune || ''}
                    onChange={(e) => setConfig({ ...config, commune: e.target.value })}
                    placeholder="ex : Ngaliema, Limete..."
                    className="input w-full font-semibold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5">
                <div className="sm:col-span-9 space-y-1">
                  <label className="text-[10.5px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                    Adresse Physique Complète (Avenue, N°, Quartier)
                  </label>
                  <input
                    type="text"
                    value={config.address || ''}
                    onChange={(e) => setConfig({ ...config, address: e.target.value })}
                    placeholder="ex : N° 24, Avenue de la Libération, Quartier Basoko"
                    className="input w-full font-semibold"
                  />
                </div>

                <div className="sm:col-span-3 space-y-1">
                  <label className="text-[10.5px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                    Boîte Postale (B.P.)
                  </label>
                  <input
                    type="text"
                    value={config.poBox || ''}
                    onChange={(e) => setConfig({ ...config, poBox: e.target.value })}
                    placeholder="ex : B.P. 1420 Kinshasa I"
                    className="input w-full font-mono"
                  />
                </div>
              </div>
            </div>

            {/* BLOC 3 : COORDONNÉES & COMMUNICATION */}
            <div
              className="p-4 border space-y-4"
              style={{ borderColor: 'var(--border)', borderRadius: 'var(--radius-md, 8px)' }}
            >
              <h4 className="text-[11px] font-black uppercase tracking-wider pb-2 border-b" style={{ color: 'var(--text-primary)', borderColor: 'var(--border)' }}>
                3. Coordonnées & Communication Officielle
              </h4>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                <div className="space-y-1">
                  <label className="text-[10.5px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                    Téléphone Principal
                  </label>
                  <input
                    type="tel"
                    value={config.phone || ''}
                    onChange={(e) => setConfig({ ...config, phone: e.target.value })}
                    placeholder="+243 81 000 0000"
                    className="input w-full font-mono font-semibold"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10.5px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                    Téléphone Secondaire / WhatsApp
                  </label>
                  <input
                    type="tel"
                    value={config.phoneSecondary || ''}
                    onChange={(e) => setConfig({ ...config, phoneSecondary: e.target.value })}
                    placeholder="+243 99 000 0000"
                    className="input w-full font-mono font-semibold"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10.5px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                    Adresse Email Officielle
                  </label>
                  <input
                    type="email"
                    value={config.email || ''}
                    onChange={(e) => setConfig({ ...config, email: e.target.value })}
                    placeholder="direction@ecole.cd"
                    className="input w-full font-semibold"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10.5px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                    Site Web / Portail
                  </label>
                  <input
                    type="url"
                    value={config.website || ''}
                    onChange={(e) => setConfig({ ...config, website: e.target.value })}
                    placeholder="https://www.ecole.cd"
                    className="input w-full font-semibold"
                  />
                </div>
              </div>
            </div>

            {/* BLOC 4 : DIRECTION & SIGNATAIRES OFFICIELS */}
            <div
              className="p-4 border space-y-4"
              style={{ borderColor: 'var(--border)', borderRadius: 'var(--radius-md, 8px)' }}
            >
              <h4 className="text-[11px] font-black uppercase tracking-wider pb-2 border-b" style={{ color: 'var(--text-primary)', borderColor: 'var(--border)' }}>
                4. Direction & Signataires Officiels (Bulletins, PV, Attestations)
              </h4>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                <div className="space-y-1">
                  <label className="text-[10.5px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                    Promoteur / Représentant Légal
                  </label>
                  <input
                    type="text"
                    value={config.promoterName || ''}
                    onChange={(e) => setConfig({ ...config, promoterName: e.target.value })}
                    placeholder="Nom complet du Promoteur"
                    className="input w-full font-semibold"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10.5px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                    Préfet des Études (Secondaire)
                  </label>
                  <input
                    type="text"
                    value={config.prefetName || ''}
                    onChange={(e) => setConfig({ ...config, prefetName: e.target.value })}
                    placeholder="Nom complet du Préfet"
                    className="input w-full font-semibold"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10.5px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                    Directeur d'École (Mat. / Primaire)
                  </label>
                  <input
                    type="text"
                    value={config.directeurName || ''}
                    onChange={(e) => setConfig({ ...config, directeurName: e.target.value })}
                    placeholder="Nom complet du Directeur"
                    className="input w-full font-semibold"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10.5px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                    Directeur des Études
                  </label>
                  <input
                    type="text"
                    value={config.directeurEtudesName || ''}
                    onChange={(e) => setConfig({ ...config, directeurEtudesName: e.target.value })}
                    placeholder="Nom du Directeur des Études"
                    className="input w-full font-semibold"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10.5px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                    Comptable / Intendant Général
                  </label>
                  <input
                    type="text"
                    value={config.comptableName || ''}
                    onChange={(e) => setConfig({ ...config, comptableName: e.target.value })}
                    placeholder="Nom du Comptable"
                    className="input w-full font-semibold"
                  />
                </div>
              </div>
            </div>

            {/* BLOC 5 : IDENTIFICATION FISCALE, BANCAIRE & MOBILE MONEY */}
            <div
              className="p-4 border space-y-4"
              style={{ borderColor: 'var(--border)', borderRadius: 'var(--radius-md, 8px)' }}
            >
              <h4 className="text-[11px] font-black uppercase tracking-wider pb-2 border-b" style={{ color: 'var(--text-primary)', borderColor: 'var(--border)' }}>
                5. Identification Fiscale, Bancaire & Paiement (Factures & Reçus)
              </h4>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div className="space-y-1">
                  <label className="text-[10.5px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                    N° Impôt / NIF (DGI)
                  </label>
                  <input
                    type="text"
                    value={config.nif || ''}
                    onChange={(e) => setConfig({ ...config, nif: e.target.value })}
                    placeholder="ex : A0912345X"
                    className="input w-full font-mono uppercase"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10.5px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                    ID. NAT (Identification Nationale)
                  </label>
                  <input
                    type="text"
                    value={config.idNat || ''}
                    onChange={(e) => setConfig({ ...config, idNat: e.target.value })}
                    placeholder="ex : 01-K6500-N12345P"
                    className="input w-full font-mono uppercase"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10.5px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                    N° RCCM (si applicable)
                  </label>
                  <input
                    type="text"
                    value={config.rccm || ''}
                    onChange={(e) => setConfig({ ...config, rccm: e.target.value })}
                    placeholder="ex : CD/KIN/RCCM/22-B-00123"
                    className="input w-full font-mono uppercase"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div className="space-y-1">
                  <label className="text-[10.5px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                    Banque Partenaire
                  </label>
                  <input
                    type="text"
                    value={config.bankName || ''}
                    onChange={(e) => setConfig({ ...config, bankName: e.target.value })}
                    placeholder="ex : Rawbank, Equity BCDC, TMB..."
                    className="input w-full font-semibold"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10.5px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                    N° Compte Bancaire / RIB
                  </label>
                  <input
                    type="text"
                    value={config.bankAccount || ''}
                    onChange={(e) => setConfig({ ...config, bankAccount: e.target.value })}
                    placeholder="ex : 05100-01001234567-89 USD"
                    className="input w-full font-mono"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10.5px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                    Compte Mobile Money (M-Pesa / Airtel / Orange)
                  </label>
                  <input
                    type="text"
                    value={config.mobileMoneyNumber || ''}
                    onChange={(e) => setConfig({ ...config, mobileMoneyNumber: e.target.value })}
                    placeholder="ex : M-Pesa +243 81 000 0000"
                    className="input w-full font-mono"
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ONGLET 2 : CYCLES & OPTIONS */}
        {activeTab === 'cycles' && (
          <div className="space-y-4 animate-fade-in">
            <h3 className="text-xs font-black uppercase text-indigo-400 tracking-wider">
              Cycles d'Enseignement & Options EPST
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {[
                { code: 'PRESCHOOL', label: 'École Maternelle & Éveil', cite: 'CITE 020' },
                { code: 'PRIMAIRE', label: 'Éducation de Base / Primaire', cite: 'CITE 100' },
                { code: 'CTEB', label: 'Cycle Terminal CTEB (7e/8e)', cite: 'CITE 244' },
                { code: 'HUMANITES', label: 'Humanités Générales & Tech.', cite: 'CITE 344' },
                { code: 'CUSTOM', label: 'Mode International Custom', cite: 'CUSTOM' },
              ].map((c) => {
                const isSelected = config.selectedCycles.includes(c.code);
                return (
                  <button
                    key={c.code}
                    type="button"
                    onClick={() => toggleCycle(c.code)}
                    className={`p-3.5 rounded-xl border text-left flex items-center justify-between transition-all cursor-pointer ${
                      isSelected
                        ? 'border-indigo-600 bg-indigo-500/10 text-indigo-400 font-bold ring-1 ring-indigo-500/20'
                        : 'border-slate-500/20 text-slate-400 hover:bg-slate-500/5'
                    }`}
                  >
                    <div>
                      <div className="text-xs font-black">{c.label}</div>
                      <div className="text-[10px] text-slate-400 font-mono mt-0.5">{c.cite}</div>
                    </div>
                    <div
                      className={`w-5 h-5 rounded-lg border flex items-center justify-center shrink-0 ${
                        isSelected ? 'bg-indigo-600 border-indigo-600 text-white' : 'border-slate-500/30'
                      }`}
                    >
                      {isSelected && <CheckCircle2 className="w-3.5 h-3.5" />}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* ── Sélecteur de format de bulletin — Degré Élémentaire (1ère & 2e Année) ── */}
            <div
              className="mt-6 pt-5 border-t space-y-3"
              style={{ borderColor: 'var(--border)' }}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h4 className="text-xs font-black uppercase text-indigo-400 tracking-wider">
                    Bulletin Officiel — Degré Élémentaire (1ère &amp; 2e Année Primaire)
                  </h4>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Choisissez le modèle officiel utilisé par l&apos;établissement pour les classes de 1ère et 2e Année Primaire.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleSyncElementarySubjects}
                  disabled={syncingElementarySubjects}
                  className="px-3 py-1.5 rounded-lg border text-[11px] font-bold flex items-center gap-1.5 transition-all cursor-pointer text-indigo-600 dark:text-indigo-400 hover:bg-indigo-500/10 disabled:opacity-50 shrink-0"
                  style={{ borderColor: 'var(--border)', background: 'var(--bg-sunken)' }}
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncingElementarySubjects ? 'animate-spin' : ''}`} />
                  <span>
                    {syncingElementarySubjects
                      ? 'Actualisation...'
                      : 'Actualiser les matières (19 branches)'}
                  </span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[
                  {
                    value: 'STANDARD' as ElementaryBulletinType,
                    title: 'Degré Élémentaire Standard',
                    code: 'IGE/P.S/004',
                    desc: 'Branches classiques du Degré Élémentaire (1ère, 2e Année) — 280 pts/période.',
                  },
                  {
                    value: 'ENSEIGNEMENT_SPECIAL' as ElementaryBulletinType,
                    title: 'Degré Élémentaire / Enseignement Spécial',
                    code: 'IGE/P.S/001',
                    desc: 'Inclut Langue des Signes, Braille Int., Art & Parole, Lecture Labiale, Mobilité et Act. V.J.',
                  },
                ].map((opt) => {
                  const selected = elementaryBulletinType === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => handleSelectElementaryBulletinType(opt.value)}
                      className={`p-3.5 rounded-xl border text-left flex items-start justify-between gap-3 transition-all cursor-pointer ${
                        selected
                          ? 'border-indigo-600 bg-indigo-500/10 ring-1 ring-indigo-500/20'
                          : 'border-slate-500/20 hover:bg-slate-500/5'
                      }`}
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className={`text-xs font-black ${selected ? 'text-indigo-500 dark:text-indigo-300' : ''}`} style={!selected ? { color: 'var(--text-primary)' } : undefined}>
                            {opt.title}
                          </span>
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-slate-500/15 text-slate-500 dark:text-slate-300">
                            {opt.code}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-400 leading-snug">{opt.desc}</p>
                      </div>
                      <div
                        className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 mt-0.5 ${
                          selected ? 'bg-indigo-600 border-indigo-600 text-white' : 'border-slate-500/30'
                        }`}
                      >
                        {selected && <CheckCircle2 className="w-3.5 h-3.5" />}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* ONGLET 3 : COMPTE PROMOTEUR */}
        {activeTab === 'promoter' && (
          <div className="space-y-4 animate-fade-in">
            <h3 className="text-xs font-black uppercase text-indigo-400 tracking-wider">
              Identité du Promoteur, Téléphone 2FA & Sécurité
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold uppercase text-slate-400 tracking-wider">
                  Nom du Promoteur / Fondateur
                </label>
                <input
                  type="text"
                  value={config.promoterName}
                  onChange={(e) => setConfig({ ...config, promoterName: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-lg border font-bold text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                  style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold uppercase text-slate-400 tracking-wider">
                  Email Racine (Login)
                </label>
                <input
                  type="email"
                  value={config.promoterEmail}
                  onChange={(e) => setConfig({ ...config, promoterEmail: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-lg border font-bold text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                  style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold uppercase text-slate-400 tracking-wider">
                  Téléphone Validation 2FA (SMS / OTP)
                </label>
                <input
                  type="text"
                  value={config.promoterPhone2FA || '+243 81 234 5678'}
                  onChange={(e) => setConfig({ ...config, promoterPhone2FA: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-lg border font-bold text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                  style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold uppercase text-indigo-400 tracking-wider">
                  Code PIN de Sécurité (Caisse & Exercices)
                </label>
                <input
                  type="password"
                  maxLength={6}
                  value={config.promoterPinCode}
                  onChange={(e) => setConfig({ ...config, promoterPinCode: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-lg border font-mono font-black text-center text-sm tracking-widest focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                  style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
                />
              </div>
            </div>
          </div>
        )}

        {/* ONGLET 4 : DEVISE, CAISSE & IMPRIMANTE THERMIQUE */}
        {activeTab === 'finance' && (
          <div className="space-y-6">
            <CurrencySettingsPanel
              currencies={currencies}
              onChange={setCurrencies}
              referenceCurrency={referenceCurrency}
              onReferenceChange={setReferenceCurrency}
              displayCurrency={displayCurrency}
              onDisplayChange={setDisplayCurrency}
              numberFormat={numberFormat}
              onNumberFormatChange={setNumberFormat}
            />

            {/* SECTEUR IMPRESSION THERMIQUE & REÇUS DE CAISSE */}
            <div className="pt-4 border-t space-y-4" style={{ borderColor: 'var(--border)' }}>
              <h3 className="text-xs font-black uppercase text-indigo-400 tracking-wider flex items-center gap-2">
                <Printer className="w-4 h-4" /> Paramètres Imprimante Thermique & Impression Directe
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold uppercase text-slate-400 tracking-wider">
                    Imprimante Thermique (détection automatique OS)
                  </label>
                  <input
                    type="text"
                    value={config.thermalPrinterName || ''}
                    placeholder="Sélectionnée automatiquement depuis l'onglet Imprimante"
                    onChange={(e) => setConfig({ ...config, thermalPrinterName: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-lg border font-mono font-bold text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                    style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
                  />
                </div>

                <div className="space-y-1.5 flex flex-col justify-end">
                  <label className="flex items-center gap-3 p-2.5 rounded-lg border cursor-pointer transition-all" style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)' }}>
                    <input
                      type="checkbox"
                      checked={config.directSilentPrint ?? true}
                      onChange={(e) => setConfig({ ...config, directSilentPrint: e.target.checked })}
                      className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500"
                    />
                    <div>
                      <div className="text-xs font-bold text-slate-200">Impression Directe Silencieuse (Sans Modale OS)</div>
                      <div className="text-[10px] text-slate-400">Envoie le reçu directement à l'imprimante configurée</div>
                    </div>
                  </label>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ONGLET 5 : IMPRIMANTES THERMIQUE & A4 */}
        {activeTab === 'printer' && (
          <div className="space-y-6 animate-fade-in">
            <h3 className="text-xs font-black uppercase text-indigo-400 tracking-wider flex items-center gap-2">
              <Printer className="w-4 h-4" /> Configuration des Imprimantes (Thermique & A4)
            </h3>

            <div className="p-5 rounded-2xl border space-y-5" style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)' }}>
              <p className="text-[11px] text-slate-400">
                ECOLISA détecte automatiquement vos imprimantes. Les imprimantes comportant les mots-clés <b>POS, 80mm, Thermal, XP-80, TM-T, Receipt, Ticket</b> sont classées comme thermiques ; les autres comme A4.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                {/* IMPRIMANTE THERMIQUE / TICKET */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold uppercase text-indigo-400 tracking-wider flex items-center gap-1">
                      <Printer className="w-3 h-3" /> Imprimante Ticket / Thermique (80 mm)
                    </label>
                    <button
                      type="button"
                      onClick={fetchPrinters}
                      disabled={isRefreshingPrinters}
                      className="text-xs font-bold text-indigo-500 hover:text-indigo-400 flex items-center gap-1 cursor-pointer"
                    >
                      <span>{isRefreshingPrinters ? 'Recherche...' : 'Actualiser'}</span>
                    </button>
                  </div>
                  <CustomSelect
                    options={systemPrinters}
                    value={config.thermalPrinterName || systemPrinters[0]?.value || ''}
                    onChange={(val) => setConfig({ ...config, thermalPrinterName: val })}
                    placeholder="Choisir l'imprimante thermique détectée..."
                    searchable
                    creatable
                  />
                  <p className="text-[11px] text-slate-500">
                    Utilisée pour les reçus de caisse, tickets de paiement et petits formats.
                  </p>
                </div>

                {/* IMPRIMANTE A4 */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold uppercase text-indigo-400 tracking-wider flex items-center gap-1">
                    <Printer className="w-3 h-3" /> Imprimante A4 (Documents & Fiches)
                  </label>
                  <CustomSelect
                    options={systemPrinters}
                    value={config.a4PrinterName || systemPrinters[0]?.value || ''}
                    onChange={(val) => setConfig({ ...config, a4PrinterName: val })}
                    placeholder="Choisir l'imprimante A4 détectée..."
                    searchable
                    creatable
                  />
                  <p className="text-[11px] text-slate-500">
                    Utilisée pour les fiches de paie, bulletins, documents officiels et rapports.
                  </p>
                </div>
              </div>

              <div className="pt-4 border-t" style={{ borderColor: 'var(--border)' }}>
                <label className="flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition-all hover:bg-slate-500/5" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}>
                  <input
                    type="checkbox"
                    checked={config.directSilentPrint ?? true}
                    onChange={(e) => setConfig({ ...config, directSilentPrint: e.target.checked })}
                    className="w-4 h-4 mt-0.5 rounded text-indigo-600 focus:ring-indigo-500"
                  />
                  <div>
                    <div className="text-xs font-bold text-slate-200">Impression Directe Silencieuse (Sans Fenêtre OS)</div>
                    <div className="text-[10px] text-slate-400 mt-0.5">
                      Lorsque vous cliquez sur "Imprimer", le document est envoyé directement à l'imprimante configurée sans ouvrir la modale système. Décochez pour afficher le dialogue d'impression Windows.
                    </div>
                  </div>
                </label>
              </div>

              <div className="pt-2 border-t" style={{ borderColor: 'var(--border)' }}>
                <div className="text-xs font-bold text-slate-300 mb-2">Vérifier l'impression</div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => testPrint('thermal')}
                    disabled={!config.thermalPrinterName && (config.directSilentPrint ?? true)}
                    className="px-3 py-1.5 rounded-none text-[10px] font-bold border border-slate-500/30 hover:bg-slate-500/10 disabled:opacity-40 disabled:cursor-not-allowed"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    Test d'impression ticket
                  </button>
                  <button
                    type="button"
                    onClick={() => testPrint('a4')}
                    disabled={!config.a4PrinterName && (config.directSilentPrint ?? true)}
                    className="px-3 py-1.5 rounded-none text-[10px] font-bold border border-slate-500/30 hover:bg-slate-500/10 disabled:opacity-40 disabled:cursor-not-allowed"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    Test d'impression A4
                  </button>
                </div>
                <p className="text-[10px] text-slate-500 mt-1.5">
                  Désactivez "Impression directe silencieuse" si vous voulez choisir l'imprimante via le dialogue Windows.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* ONGLET 6 : CARTES & MODÈLES */}
        {activeTab === 'documents' && isAdminRole && <DocumentSettingsPanel />}
        {activeTab === 'cards' && isAdminRole && (
          <CardSettingsPanel
            value={config.cardCustomization || defaultCardCustomization}
            onChange={(cardCustomization) => { setConfig((prev) => ({ ...prev, cardCustomization })); setCardsDirty(true); setIsSaved(false); }}
            schoolName={config.schoolName}
            schoolPhone={config.phone}
            schoolEmail={config.email}
            schoolAddress={config.address}
            activeSchoolYear={config.activeSchoolYear}
            logoUrl={config.logoUrl}
            secopeCode={config.secopeCode}
          />
        )}

        {/* ONGLET APPARENCE */}
        {activeTab === 'appearance' && (
          <div className="space-y-5 animate-fade-in">
            <div className="space-y-1">
              <h2 className="text-base font-semibold flex items-center gap-2.5" style={{ color: 'var(--text-primary)' }}>
                <span className="p-1.5 rounded-none bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20">
                  <Palette className="w-4 h-4 stroke-[2]" />
                </span>
                <span>Apparence & Personnalisation</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Couleurs d'accentuation, thème clair/sombre, typographie, échelle et accessibilité. Les réglages s'appliquent immédiatement.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {/* COULEUR D'ACCENTUATION */}
              <div
                className="p-4 sm:p-4.5 rounded-none border space-y-3.5"
                style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)' }}
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">Couleur d'accentuation</h3>
                  <span className="font-mono text-[11px] px-1.5 py-0.5 rounded-none border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                    {appSettingsLocal?.themeConfig?.accentColor || themeConfig.accentColor}
                  </span>
                </div>
                <div className="flex flex-wrap gap-2.5">
                  {ACCENT_PRESETS.map((p) => {
                    const active = (appSettingsLocal?.themeConfig?.accentColor || themeConfig.accentColor) === p.value;
                    return (
                      <button
                        key={p.value}
                        type="button"
                        onClick={() => setThemeConfigLocal({ accentColor: p.value })}
                        className={`w-9 h-9 rounded-none flex items-center justify-center shadow-2xs transition-transform hover:scale-105 cursor-pointer border ${
                          active ? 'border-slate-900 dark:border-white ring-2 ring-indigo-500/50' : 'border-transparent'
                        }`}
                        style={{ background: p.value }}
                        title={p.name}
                        aria-pressed={active}
                      >
                        {active && <CheckCircle2 className="w-4 h-4" style={{ color: contrastOnColor(p.value) }} />}
                      </button>
                    );
                  })}
                </div>
                <div className="flex items-center gap-3 pt-2.5 border-t border-slate-200 dark:border-slate-800">
                  <input
                    type="color"
                    value={appSettingsLocal?.themeConfig?.accentColor || themeConfig.accentColor}
                    onChange={(e) => setThemeConfigLocal({ accentColor: e.target.value })}
                    className="w-8 h-8 rounded-none border border-slate-300 dark:border-slate-700 cursor-pointer p-0 bg-transparent"
                  />
                  <div>
                    <p className="text-xs font-medium" style={{ color: 'var(--text-primary)' }}>Palette personnalisée</p>
                    <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400">{appSettingsLocal?.themeConfig?.accentColor || themeConfig.accentColor}</p>
                  </div>
                </div>
              </div>

              {/* MODE D'APPARENCE */}
              <div
                className="p-4 sm:p-4.5 rounded-none border space-y-3.5"
                style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)' }}
              >
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">Mode d'apparence</h3>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'light', label: 'Clair', icon: Sun },
                    { id: 'dark', label: 'Sombre', icon: Moon },
                    { id: 'system', label: 'Système', icon: Monitor },
                  ].map((m) => {
                    const Icon = m.icon;
                    const active = (appSettingsLocal?.themeConfig?.appearance || themeConfig.appearance) === (m.id as any);
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setThemeConfigLocal({ appearance: m.id as any })}
                        className={`p-3 rounded-none border text-xs font-medium flex flex-col items-center gap-1.5 transition-colors cursor-pointer ${
                          active
                            ? 'bg-indigo-500/15 border-indigo-600 text-indigo-700 dark:text-indigo-300 font-semibold shadow-2xs'
                            : 'border-slate-300 dark:border-slate-700 hover:bg-slate-500/10 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        <Icon className="w-5 h-5 stroke-[2]" />
                        <span>{m.label}</span>
                      </button>
                    );
                  })}
                </div>
                <button
                  type="button"
                  onClick={() => setAppearance(isDark ? 'light' : 'dark')}
                  className="w-full h-8.5 rounded-none border border-slate-300 dark:border-slate-700 hover:bg-slate-500/10 text-xs font-medium text-slate-700 dark:text-slate-300 flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  {isDark ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5 text-indigo-500" />}
                  <span>Bascule rapide : {isDark ? 'Passer en clair' : 'Passer en sombre'}</span>
                </button>
              </div>

              {/* TYPOGRAPHIE & DENSITÉ */}
              <div
                className="p-4 sm:p-4.5 rounded-none border space-y-3.5 md:col-span-2 xl:col-span-1"
                style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)' }}
              >
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">Typographie & Densité</h3>

                {[
                  { id: 'fontScale', label: 'Taille de police', options: [
                    { id: 'small', label: 'Compacte (13.5px)' },
                    { id: 'medium', label: 'Normale (14.5px)' },
                    { id: 'large', label: 'Grande (16px)' },
                    { id: 'auto', label: 'Fluide' },
                  ] as any[] },
                  { id: 'fontFamily', label: 'Police', options: [
                    { id: 'sans', label: 'Sans (Standard)' },
                    { id: 'serif', label: 'Serif' },
                    { id: 'mono', label: 'Mono' },
                  ] },
                  { id: 'density', label: 'Densité d’affichage', options: [
                    { id: 'compact', label: 'Haute Densité (Compact)' },
                    { id: 'comfortable', label: 'Confort Bureau (Aéré)' },
                  ] },
                  { id: 'borderRadius', label: 'Rayon des bordures', options: [
                    { id: 'sharp', label: 'Droit (0px)' },
                    { id: 'rounded', label: 'Discret (4px)' },
                    { id: 'extra', label: 'Arrondi (8px)' },
                  ] },
                ].map((row) => (
                  <div key={row.id} className="space-y-1">
                    <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{row.label}</label>
                    <div className="flex border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 p-0.5 rounded-none">
                      {row.options.map((opt: any) => {
                        const active = (appSettingsLocal?.themeConfig?.[row.id as keyof ThemeConfig] || themeConfig[row.id as keyof ThemeConfig]) === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setThemeConfigLocal({ [row.id]: opt.id } as any)}
                            className={`flex-1 h-7 rounded-none text-xs transition-colors cursor-pointer ${
                              active
                                ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 font-semibold shadow-2xs'
                                : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>

              {/* ACCESSIBILITÉ */}
              <div
                className="p-4 sm:p-4.5 rounded-none border space-y-3.5"
                style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)' }}
              >
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">Accessibilité</h3>
                <label className="flex items-start gap-3 p-3 rounded-none border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-850 transition-colors">
                  <input
                    type="checkbox"
                    checked={!!(appSettingsLocal?.themeConfig?.reducedMotion || themeConfig.reducedMotion)}
                    onChange={(e) => setThemeConfigLocal({ reducedMotion: e.target.checked })}
                    className="mt-0.5 rounded-none cursor-pointer"
                  />
                  <div>
                    <div className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>Réduire les animations</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">Désactive les transitions pour un rendu immédiat sans effets.</div>
                  </div>
                </label>
                <label className="flex items-start gap-3 p-3 rounded-none border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-850 transition-colors">
                  <input
                    type="checkbox"
                    checked={!!(appSettingsLocal?.themeConfig?.highContrast || themeConfig.highContrast)}
                    onChange={(e) => setThemeConfigLocal({ highContrast: e.target.checked })}
                    className="mt-0.5 rounded-none cursor-pointer"
                  />
                  <div>
                    <div className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>Contraste élevé</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">Renforce la délimitation des bordures et la clarté des contrastes de texte.</div>
                  </div>
                </label>
              </div>
            </div>
          </div>
        )}

        {/* ONGLET SAUVEGARDES */}
        {activeTab === 'backup' && (
          <div className="space-y-5 animate-fade-in">
            <div className="space-y-1">
              <h2 className="text-base font-semibold flex items-center gap-2.5" style={{ color: 'var(--text-primary)' }}>
                <span className="p-1.5 rounded-none bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20">
                  <DatabaseBackup className="w-4 h-4 stroke-[2]" />
                </span>
                <span>Sauvegardes Locales SQLite</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Sauvegardes et restaurations intégrales de la base relationnelle SQLite.
              </p>
            </div>

            {/* EMPLACEMENT DU DOSSIER DE SAUVEGARDE */}
            <div
              className="p-4 sm:p-4.5 rounded-none border space-y-3"
              style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)' }}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-2">
                    <HardDrive className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                    <span>Emplacement du Dossier de Sauvegarde</span>
                  </h3>
                  <p className="text-[11.5px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Personnalisez le répertoire où sont stockées les archives (clé USB, disque dur externe, dossier partagé).
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleSelectBackupDir}
                    className="px-3 h-8 rounded-none bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs flex items-center gap-1.5 shadow-2xs cursor-pointer transition-colors"
                  >
                    <HardDrive className="w-3.5 h-3.5" />
                    <span>Changer de dossier…</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleOpenBackupDir}
                    title="Ouvrir dans l'Explorateur de fichiers"
                    className="px-2.5 h-8 rounded-none border border-slate-300 dark:border-slate-700 hover:bg-slate-500/10 text-xs font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <span>Ouvrir l'Explorateur</span>
                  </button>
                  {backupDir && !backupDir.includes('AppData') && (
                    <button
                      type="button"
                      onClick={handleResetBackupDir}
                      title="Rétablir l'emplacement système par défaut"
                      className="px-2.5 h-8 rounded-none border border-slate-300 dark:border-slate-700 hover:bg-slate-500/10 text-xs font-medium text-slate-500 hover:text-slate-700 dark:text-slate-400 flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      <span>Rétablir défaut</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="p-2.5 rounded-none border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center gap-2 text-xs">
                <span className="font-semibold text-slate-700 dark:text-slate-300 shrink-0">Dossier actif :</span>
                <span className="font-mono text-indigo-700 dark:text-indigo-300 break-all select-all flex-1">
                  {backupDir || 'Dossier système standard (backups)'}
                </span>
                {backupDir && !backupDir.includes('AppData') ? (
                  <span className="px-2 py-0.5 text-[10px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800 shrink-0">
                    PERSONNALISÉ
                  </span>
                ) : (
                  <span className="px-2 py-0.5 text-[10px] font-bold bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-400 border border-slate-300 dark:border-slate-700 shrink-0">
                    PAR DÉFAUT
                  </span>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <div
                className="p-4 sm:p-4.5 rounded-none border space-y-3.5 lg:col-span-2"
                style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)' }}
              >
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">Sauvegardes disponibles</h3>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={refreshBackups}
                      className="px-2.5 h-8 rounded-none border border-slate-300 dark:border-slate-700 hover:bg-slate-500/10 text-xs font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Actualiser</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleCreateBackup}
                      disabled={isCreatingBackup}
                      className="px-3 h-8 rounded-none bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs flex items-center gap-1.5 shadow-2xs cursor-pointer disabled:opacity-60 transition-colors"
                    >
                      <DatabaseBackup className="w-3.5 h-3.5" />
                      <span>{isCreatingBackup ? 'Sauvegarde…' : 'Créer une sauvegarde'}</span>
                    </button>
                  </div>
                </div>

                {backups.length === 0 ? (
                  <div className="p-8 text-center rounded-none border border-dashed border-slate-300 dark:border-slate-700 text-slate-400">
                    <HardDrive className="w-8 h-8 mx-auto mb-2 text-slate-400" />
                    <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">Aucune sauvegarde locale</p>
                    <p className="text-[11px] mt-0.5">Créez une sauvegarde manuelle pour sécuriser l'établissement.</p>
                  </div>
                ) : (
                  <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                    {backups.map((b) => (
                      <div
                        key={b.id}
                        className="p-3 rounded-none border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center gap-3"
                      >
                        <div className="p-2 rounded-none bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20">
                          <DatabaseBackup className="w-4 h-4" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-semibold truncate" style={{ color: 'var(--text-primary)' }}>{b.name}</p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            {new Date(b.createdAt).toLocaleString('fr-FR')} · {formatSize(b.size)} · {b.type}{b.compressed ? ' · compressé' : ''}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleRestoreBackup(b)}
                            className="px-2.5 py-1 text-xs font-medium rounded-none bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 hover:bg-indigo-100 cursor-pointer"
                          >
                            Restaurer
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteBackup(b)}
                            className="px-2.5 py-1 text-xs font-medium rounded-none bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800 hover:bg-rose-100 cursor-pointer"
                          >
                            Supprimer
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="p-2.5 rounded-none border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-[11px] text-slate-500 dark:text-slate-400">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">Base SQLite active : </span>
                  <span className="font-mono break-all">{dbPath || '—'}</span>
                </div>
              </div>

              <div
                className="p-4 sm:p-4.5 rounded-none border space-y-3.5"
                style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)' }}
              >
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">Paramétrage automatique</h3>

                <label className="flex items-start gap-3 p-3 rounded-none border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-850 transition-colors">
                  <input
                    type="checkbox"
                    checked={backupCfg.autoBackup}
                    onChange={(e) => setBackupConfigLocal({ autoBackup: e.target.checked })}
                    className="mt-0.5 rounded-none cursor-pointer"
                  />
                  <div>
                    <div className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>Sauvegarde automatique</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">Planifiée selon l'intervalle configuré.</div>
                  </div>
                </label>

                <label className="flex items-start gap-3 p-3 rounded-none border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-850 transition-colors">
                  <input
                    type="checkbox"
                    checked={backupCfg.compressBackups}
                    onChange={(e) => setBackupConfigLocal({ compressBackups: e.target.checked })}
                    className="mt-0.5 rounded-none cursor-pointer"
                  />
                  <div>
                    <div className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>Compression gzip</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">Réduit l'empreinte disque de 80%.</div>
                  </div>
                </label>

                <div className="space-y-1">
                  <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Intervalle (minutes)</label>
                  <input
                    type="number"
                    value={backupCfg.autoBackupIntervalMinutes}
                    onChange={(e) => setBackupConfigLocal({ autoBackupIntervalMinutes: Math.max(15, Number(e.target.value) || 60) })}
                    min={15}
                    step={15}
                    className="w-full h-8 px-2.5 rounded-none border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium focus:outline-none focus:ring-1 focus:ring-indigo-500/40"
                    style={{ color: 'var(--text-primary)' }}
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Nombre maximum de sauvegardes</label>
                  <input
                    type="number"
                    value={backupCfg.maxBackups}
                    onChange={(e) => setBackupConfigLocal({ maxBackups: Math.max(3, Number(e.target.value) || 10) })}
                    min={3}
                    step={1}
                    className="w-full h-8 px-2.5 rounded-none border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium focus:outline-none focus:ring-1 focus:ring-indigo-500/40"
                    style={{ color: 'var(--text-primary)' }}
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ONGLET COMPTE */}
        {activeTab === 'account' && (
          <div className="space-y-5 animate-fade-in">
            <h3 className="text-xs font-semibold uppercase text-indigo-600 dark:text-indigo-400 tracking-wider flex items-center gap-2">
              <User className="w-4 h-4" />
              <span>Mon Compte & Préférences</span>
            </h3>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="p-4 rounded-none border space-y-3.5" style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)' }}>
                <h4 className="text-[11px] font-semibold uppercase text-slate-400 tracking-wider">Identité Connectée</h4>
                <div className="space-y-2">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-500">Nom</span>
                    <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>{currentUser?.nom || '—'}</span>
                  </div>
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-500">Email</span>
                    <span className="font-mono text-slate-500 dark:text-slate-400">{currentUser?.email || '—'}</span>
                  </div>
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-500">Rôle</span>
                    <span className="font-semibold text-indigo-600 dark:text-indigo-400">{ROLE_DETAILS[userRole]?.label || userRole}</span>
                  </div>
                </div>
              </div>

              <div className="p-4 rounded-none border space-y-3.5" style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)' }}>
                <h4 className="text-[11px] font-semibold uppercase text-slate-400 tracking-wider">Préférences Utilisateur</h4>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Onglet par défaut au lancement</label>
                  <CustomSelect
                    options={ROLE_DETAILS[userRole].allowedTabs.map((t) => ({ value: t, label: MAIN_TAB_LABELS[t] || t }))}
                    value={userPrefs.defaultTab || getDefaultTabForRole(userRole)}
                    onChange={(v) => setUserPrefsLocal({ defaultTab: v })}
                    className="w-full"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Timeout session (minutes)</label>
                  <NumberInput
                    value={userPrefs.sessionTimeoutMinutes || 30}
                    onChange={(v) => setUserPrefsLocal({ sessionTimeoutMinutes: Math.max(5, Number(v) || 30) })}
                    min={5}
                    step={5}
                    className="w-full"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Éléments affichés par page dans les tableaux (minimum {MIN_TABLE_PAGE_SIZE})
                  </label>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {[25, 50, 100, 200].map((preset) => {
                      const activeSize = userPrefs.defaultPageSize || getGlobalPageSize();
                      const isActive = activeSize === preset;
                      return (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => {
                            const next = setGlobalPageSize(preset);
                            setUserPrefsLocal({ defaultPageSize: next });
                          }}
                          className={`px-2.5 py-1.5 text-xs font-bold border transition cursor-pointer ${
                            isActive
                              ? 'bg-indigo-600 text-white border-indigo-600'
                              : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-indigo-400'
                          }`}
                        >
                          {preset}
                        </button>
                      );
                    })}
                    <div className="w-24">
                      <NumberInput
                        value={userPrefs.defaultPageSize || getGlobalPageSize()}
                        onChange={(v) => {
                          const next = setGlobalPageSize(Number(v) || MIN_TABLE_PAGE_SIZE);
                          setUserPrefsLocal({ defaultPageSize: next });
                        }}
                        min={MIN_TABLE_PAGE_SIZE}
                        max={500}
                        step={5}
                        className="w-full"
                      />
                    </div>
                  </div>
                  <p className="text-[10px] text-slate-500">
                    Appliqué immédiatement à tous les tableaux (Élèves, Cotes, Enseignants, Factures, Caisse, Audit, etc.).
                  </p>
                </div>

                <label className="flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-all" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}>
                  <input
                    type="checkbox"
                    checked={!!userPrefs.compactLists}
                    onChange={(e) => setUserPrefsLocal({ compactLists: e.target.checked })}
                    className="w-4 h-4 mt-0.5 rounded text-indigo-600"
                  />
                  <div>
                    <div className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>Listes compactes</div>
                    <div className="text-[10px] text-slate-500">Réduit l'espacement des lignes dans les tableaux.</div>
                  </div>
                </label>

                <label className="flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-all" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}>
                  <input
                    type="checkbox"
                    checked={!!userPrefs.emailNotifications}
                    onChange={(e) => setUserPrefsLocal({ emailNotifications: e.target.checked })}
                    className="w-4 h-4 mt-0.5 rounded text-indigo-600"
                  />
                  <div>
                    <div className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>Notifications par email</div>
                    <div className="text-[10px] text-slate-500">Active l'envoi de notifications (si SMTP configuré).</div>
                  </div>
                </label>

                <label className="flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-all" style={{ background: 'var(--bg-surface)', borderColor: 'var(--border)' }}>
                  <input
                    type="checkbox"
                    checked={!!userPrefs.sidebarCollapsed}
                    onChange={(e) => setUserPrefsLocal({ sidebarCollapsed: e.target.checked })}
                    className="w-4 h-4 mt-0.5 rounded text-indigo-600"
                  />
                  <div>
                    <div className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>Sidebar repliée par défaut</div>
                    <div className="text-[10px] text-slate-500">Réduit la barre latérale au démarrage.</div>
                  </div>
                </label>
              </div>
            </div>
          </div>
        )}

        {/* ONGLET 6 : LICENCE & SYSTEME */}
        {activeTab === 'system' && (
          <div className="space-y-4 animate-fade-in">
            <h3 className="text-xs font-black uppercase text-indigo-400 tracking-wider">
              Attribution du Poste & Empreinte Matérielle
            </h3>

            {/* Attribution et Signalisation de cette Machine */}
            <div className="p-4 rounded-none border space-y-3" style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)' }}>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-none bg-indigo-600 text-white flex items-center justify-center font-bold text-xs shrink-0">
                    <Laptop className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-primary)' }}>
                      Attribution & Signalisation de cet Ordinateur
                    </h4>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Régulez l'identité du poste de travail et le masquage des comptes tiers sur l'écran de connexion
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setIsAssignModalOpen(true)}
                  className="h-8 px-3 rounded-none bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs transition-colors flex items-center gap-1.5 cursor-pointer shadow-xs"
                >
                  <Laptop className="w-3.5 h-3.5" />
                  <span>Configurer l'attribution</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                <div className="p-2.5 rounded-none border bg-white dark:bg-slate-900" style={{ borderColor: 'var(--border)' }}>
                  <p className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Nom du Poste</p>
                  <p className="text-xs font-bold text-slate-800 dark:text-slate-200 mt-0.5 truncate">
                    {workstationAssignment?.stationName || 'Poste de Travail ECOLISA'}
                  </p>
                </div>

                <div className="p-2.5 rounded-none border bg-white dark:bg-slate-900" style={{ borderColor: 'var(--border)' }}>
                  <p className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Mode de Fonctionnement</p>
                  <div className="text-xs font-bold mt-0.5 truncate">
                    {workstationAssignment?.mode === 'DEDICATED_USER' ? (
                      <span className="text-emerald-600 dark:text-emerald-400 font-bold flex items-center gap-1">
                        <UserCheck className="w-3.5 h-3.5" /> Poste Dédié
                      </span>
                    ) : workstationAssignment?.mode === 'DIRECTION_ONLY' ? (
                      <span className="text-amber-600 dark:text-amber-400 font-bold flex items-center gap-1">
                        <Crown className="w-3.5 h-3.5" /> Direction Uniquement
                      </span>
                    ) : (
                      <span className="text-indigo-600 dark:text-indigo-400 font-bold flex items-center gap-1">
                        <Monitor className="w-3.5 h-3.5" /> Multi-Utilisateurs
                      </span>
                    )}
                  </div>
                </div>

                <div className="p-2.5 rounded-none border bg-white dark:bg-slate-900" style={{ borderColor: 'var(--border)' }}>
                  <p className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Utilisateur / Confidentialité</p>
                  <p className="text-xs font-bold text-slate-800 dark:text-slate-200 mt-0.5 truncate">
                    {workstationAssignment?.mode === 'DEDICATED_USER' && workstationAssignment.assignedUserName ? (
                      <span>{workstationAssignment.assignedUserName} ({workstationAssignment.hideOtherAccounts ? 'Comptes tiers masqués' : 'Visible'})</span>
                    ) : workstationAssignment?.mode === 'DIRECTION_ONLY' ? (
                      <span>Accès réservé Direction & Préfet</span>
                    ) : (
                      <span>Tous les comptes visibles</span>
                    )}
                  </p>
                </div>
              </div>
            </div>

            {/* Connexion Mobile APK & Réseau Local */}
            <LanMobilePanel />

            {/* Matrice de personnalisation des droits d'accès par rôle */}
            {isAdminRole && <RolePermissionsPanel />}

            <div className="p-3.5 rounded-none border bg-slate-500/5 space-y-2" style={{ borderColor: 'var(--border)' }}>
              <div className="flex items-center gap-2 text-xs font-black text-indigo-400">
                <Cpu className="w-4 h-4" /> Empreinte Matérielle HWID (Hardware ID)
              </div>
              <p className="font-mono text-xs font-bold text-slate-300">{config.hwid}</p>
            </div>

            {/* Nettoyage des Données de Test */}
            <div className="p-4 rounded-none border space-y-3" style={{ background: 'rgba(239,68,68,0.06)', borderColor: 'rgba(239,68,68,0.25)' }}>
              <div className="flex items-center gap-2">
                <Trash2 className="w-5 h-5 text-rose-500" />
                <h4 className="text-xs font-black uppercase tracking-wider text-rose-600 dark:text-rose-400">
                  Nettoyage & Remise à Zéro de l'Application (Base Propre)
                </h4>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Supprimez instantanément toutes les données factices (les 1 000+ élèves et enseignants de démonstration). Conserve uniquement la structure propre de votre établissement (les classes EPST, l'année scolaire et le plan comptable).
              </p>
              <button
                type="button"
                onClick={() => {
                  setSecurityModal({
                    isOpen: true,
                    title: 'Nettoyage & Remise à Zéro des Données de Test',
                    description: 'Cette opération va purger l\'ensemble des élèves et enseignants factices de démonstration. La structure académique officielle (classes EPST, options, années scolaires, plan comptable) sera rigoureusement préservée.',
                    warningNote: 'Tous les faux dossiers d\'élèves seront supprimés. Un point de restauration SQLite de secours est créé automatiquement avant l\'exécution pour prévenir toute erreur.',
                    confirmKeyword: 'NETTOYER',
                    confirmButtonText: 'Nettoyer la base de données',
                    isDestructive: true,
                    createSafetyBackup: true,
                    onConfirm: async () => {
                      const res = await LocalDatabaseService.cleanMockData();
                      if (res.success) {
                        showToast('Succès', 'L’application a été entièrement nettoyée.', 'success');
                        setTimeout(() => window.location.reload(), 1000);
                      } else {
                        showToast('Erreur', res.error || 'Impossible de nettoyer la base.', 'error');
                      }
                    },
                  });
                }}
                className="px-4 py-2.5 rounded-none bg-rose-600 hover:bg-rose-700 text-white font-black text-xs shadow-md transition-all flex items-center gap-2 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                <span>Nettoyer la base de données (Supprimer les élèves et enseignants factices)</span>
              </button>

              <div className="pt-3 border-t" style={{ borderColor: 'rgba(239,68,68,0.25)' }}>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed mb-2">
                  Supprimez uniquement les transactions financières (factures, paiements, reçus, caisse, écritures comptables et dépenses) sans toucher aux élèves, classes, personnel ni frais scolaires.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSecurityModal({
                      isOpen: true,
                      title: 'Réinitialisation des Données Financières',
                      description: 'Cette action supprime l\'ensemble des factures, paiements, reçus, opérations de caisse et écritures comptables pour repartir sur une trésorerie neuve sans toucher aux élèves, enseignants ni classes.',
                      warningNote: 'Toutes les factures et reçus émis seront effacés. Un point de sauvegarde de sécurité SQLite est automatiquement créé avant l\'exécution pour garantir zéro perte.',
                      confirmKeyword: 'REINITIALISER',
                      confirmButtonText: 'Réinitialiser la trésorerie',
                      isDestructive: true,
                      createSafetyBackup: true,
                      onConfirm: async () => {
                        const res = await LocalDatabaseService.resetFinancialData();
                        if (res.ok) {
                          showToast('Succès', 'Données financières réinitialisées avec succès.', 'success');
                          setTimeout(() => window.location.reload(), 1000);
                        } else {
                          showToast('Erreur', res.error || 'Impossible de réinitialiser les données financières.', 'error');
                        }
                      },
                    });
                  }}
                  className="px-4 py-2.5 rounded-none bg-rose-500/80 hover:bg-rose-600/80 text-white font-black text-xs shadow-md transition-all flex items-center gap-2 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Réinitialiser les données financières (Factures, Paiements, Caisse, Comptabilité)</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>

    {/* MODAL ATTRIBUTION DU POSTE */}
    <WorkstationAssignModal
      isOpen={isAssignModalOpen}
      onClose={() => setIsAssignModalOpen(false)}
      users={systemUsers}
      currentAssignment={workstationAssignment}
      onSave={handleSaveWorkstationAssignment}
    />

    {/* MODALE DE SÉCURITÉ STRICTE (SUPPRESSION ET RESTAURATION SÉCURISÉES) */}
    <SecurityConfirmModal
      isOpen={securityModal.isOpen}
      onClose={() => setSecurityModal((prev) => ({ ...prev, isOpen: false }))}
      onConfirm={securityModal.onConfirm}
      title={securityModal.title}
      description={securityModal.description}
      warningNote={securityModal.warningNote}
      confirmKeyword={securityModal.confirmKeyword}
      confirmButtonText={securityModal.confirmButtonText}
      isDestructive={securityModal.isDestructive}
      createSafetyBackup={securityModal.createSafetyBackup}
    />
  </div>
);
};
