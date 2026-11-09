import React, { useState, useEffect, useRef } from 'react';
import { 
  Building2, 
  GraduationCap, 
  Wallet, 
  ShieldCheck, 
  CheckCircle2, 
  ArrowRight, 
  ArrowLeft, 
  Sparkles,
  Check,
  Cpu,
  MapPin,
  School,
  Lock,
  Key,
  UserCheck,
  Phone,
  Mail,
  DollarSign,
  Layers,
  Award,
  Globe,
  FileCheck,
  Building,
  Image as ImageIcon,
  Plus,
  Trash2,
  Smartphone,
  Eye,
  EyeOff,
  FolderOpen,
  CreditCard,
  CheckSquare,
  Sun,
  Moon,
  HardDrive
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { CustomSelect, SelectOption } from '../common/CustomSelect';
import { Currency } from '../../utils/currency';
import { PhoneInput } from '../common/PhoneInput';
import { PROVINCES_RDC, NATIONAL_EPST_OPTIONS } from '../../data/referentielEPST';
import { LocalDatabaseService } from '../../services/localDatabase';

export interface CardFieldOverride {
  fields: string[];
  legalMention: string;
  validityPeriod: string;
  contactPhone: string;
  contactEmail: string;
  showCoatOfArms: boolean;
  showCountryFlag: boolean;
  showFiligree: boolean;
  showMiniLogos: boolean;
  cardTheme: 'blue' | 'indigo' | 'emerald' | 'gold';
  cardLayout: 'portrait' | 'landscape';
  filigreeType: 'pattern' | 'text' | 'shape' | 'image';
  filigreeText: string;
  filigreeShape: 'circles' | 'lines' | 'dots' | 'diamonds' | 'cross' | 'waves' | 'stars';
  filigreeImage: string;
  filigreeOpacity: number;
  filigreeDensity: 'low' | 'medium' | 'high';
  headerAlign: 'left' | 'center' | 'right';
  photoPosition: 'left' | 'right';
  fieldsLayout: 'list' | 'grid' | 'compact';
  textAlign: 'left' | 'center' | 'right';
  showQR: boolean;
  showTricolor: boolean;
  showSchoolSeal: boolean;
}

export interface CardCustomization {
  /** champs affichés sur le recto (parmi les champs Eleve) */
  selectedFields: string[];
  legalMention: string;
  validityPeriod: string;
  contactPhone: string;
  contactEmail: string;
  showCoatOfArms: boolean;
  showCountryFlag: boolean;
  showFiligree: boolean;
  showMiniLogos: boolean;
  cardTheme: 'blue' | 'indigo' | 'emerald' | 'gold' | 'burgundy' | 'violet' | 'light_rdc';
  cardLayout: 'portrait' | 'landscape';
  /** personnalisation par cycle (PRIMAIRE, CTEB, HUMANITES, ...) */
  byCycle?: Record<string, Partial<Omit<CardCustomization, 'byCycle' | 'selectedFields'>> & Partial<Omit<CardFieldOverride, 'cardTheme' | 'filigreeType'>>>;
  rendererModel?: 'rdc_epst' | 'custom';
  templateId?: 'rdc_classic' | 'modern' | 'prestige' | 'minimal';
  headerTitle?: string;
  headerSubtitle?: string;
  footerText?: string;
  photoShape?: 'square' | 'rounded' | 'circle';
  borderStyle?: 'none' | 'solid' | 'double';
  borderColor?: string;
  cornerRadius?: number;
  fontFamily?: 'sans' | 'serif' | 'mono';
  filigreeType: 'pattern' | 'text' | 'shape' | 'image' | 'guilloche' | 'mesh_grid' | 'epst_seal_repeating';
  filigreeText: string;
  filigreeShape: 'circles' | 'lines' | 'dots' | 'diamonds' | 'cross' | 'waves' | 'stars';
  filigreeImage: string;
  filigreeOpacity: number;
  filigreeDensity: 'low' | 'medium' | 'high';
  headerAlign: 'left' | 'center' | 'right';
  photoPosition: 'left' | 'right';
  fieldsLayout: 'list' | 'grid' | 'compact';
  textAlign: 'left' | 'center' | 'right';
  showQR: boolean;
  showTricolor: boolean;
  showSchoolSeal: boolean;
  showOfficialEpstLogo?: boolean;
  showSchoolLogo?: boolean;
  headerBgColor?: string;
  cardBgColor?: string;
}

export interface NumberFormatConfig {
  thousandsSeparator: ',' | ' ' | '.' | '';
  decimalSeparator: '.' | ',';
  decimalPlaces: number;
  showCurrencySymbol: boolean;
  currencyPosition: 'before' | 'after';
  preset?: 'US' | 'FR' | 'DE' | 'NONE' | 'CUSTOM';
}

export interface SchoolConfig {
  schoolName: string;
  secopeCode: string;
  schoolType: string;
  schoolStatus: string;
  regime: string;
  arreteAgrement: string;
  province: string;
  subDivision: string;
  address: string;
  phone: string;
  email: string;
  motto: string;
  logoUrl: string;
  selectedCycles: string[];
  selectedOptions: string[];
  customOptions?: { code: string; label: string; cite: string; category: string }[];
  /** @deprecated utilisez currencies/referenceCurrency/displayCurrency */
  currency: string;
  /** @deprecated remplacé par les taux dans currencies */
  exchangeRate: number;
  currencies?: Currency[];
  referenceCurrency?: string;
  displayCurrency?: string;
  subscriptionPlan: 'MENSUEL' | 'ANNUEL' | 'PERPETUEL';
  paymentMethod: 'MOBILE_MONEY' | 'VIREMENT_BANCAIRE';
  promoterName: string;
  promoterRole: string;
  promoterEmail: string;
  promoterPhone2FA: string;
  promoterPinCode: string;
  activeSchoolYear: string;
  hwid: string;
  cardCustomization?: CardCustomization;
  thermalPrinterName?: string;
  a4PrinterName?: string;
  directSilentPrint?: boolean;
  numberFormat?: NumberFormatConfig;
}

interface OnboardingWizardProps {
  onComplete: (config: SchoolConfig) => void;
  onSkip?: () => void;
  isDarkMode?: boolean;
  toggleTheme?: () => void;
}

const PROVINCE_OPTIONS: SelectOption[] = PROVINCES_RDC.map((p) => ({
  value: p,
  label: `Province de ${p}`,
}));

const SCHOOL_TYPE_OPTIONS: SelectOption[] = [
  { value: 'COMPLEXE_SCOLAIRE', label: 'Complexe Scolaire (Maternelle, Primaire & Secondaire)' },
  { value: 'COLLEGE', label: 'Collège d\'Enseignement Général' },
  { value: 'LYCEE', label: 'Lycée d\'Enseignement Secondaire' },
  { value: 'POLYVALENT', label: 'Polyvalent (Général, Technique & Commercial)' },
  { value: 'GENERAL', label: 'Enseignement Général (Maternelle, Primaire, Humanités)' },
  { value: 'TECHNIQUE', label: 'Institut Technique & Professionnel (ITI / ITP / ITC / ITA)' },
  { value: 'MEDICAL', label: 'Institut Technique Médical (ITM / IEM)' },
  { value: 'ECOLE_PRIMAIRE', label: 'École Primaire Autonome (EPA)' },
  { value: 'ECOLE_MATERNELLE', label: 'École Maternelle & Jardin d\'Enfants' },
  { value: 'CENTRE_METIERS', label: 'Centre d\'Apprentissage Professionnel & Métiers (CAP)' },
  { value: 'INTERNATIONAL', label: 'Établissement International & Bilingue' },
];

const SCHOOL_STATUS_OPTIONS: SelectOption[] = [
  { value: 'PRIVE_AGREE', label: 'Privé Agréé (Établissement Privé)' },
  { value: 'PUBLIC_ETAT', label: 'Public / Étatique (École Publique Non Conventionnée)' },
  { value: 'CONVENTIONNE_CATHOLIQUE', label: 'Conventionné Catholique (ECP)' },
  { value: 'CONVENTIONNE_PROTESTANT', label: 'Conventionné Protestant (ECC)' },
  { value: 'CONVENTIONNE_KIMBANGUISTE', label: 'Conventionné Kimbanguiste' },
  { value: 'CONVENTIONNE_ISLAMIQUE', label: 'Conventionné Islamique (COMICO)' },
  { value: 'CONVENTIONNE_SALUTISTE', label: 'Conventionné Salutiste (Armée du Salut)' },
  { value: 'CONVENTIONNE_FRATERNITE', label: 'Conventionné Églises de Réveil / Fraternité' },
  { value: 'AUTRE', label: 'Autre Régime / Réseau Consulaire' },
];

const MANUAL_CATEGORY_OPTIONS: SelectOption[] = [
  { value: 'Technique', label: 'Technique Industrielle & Bâtiment' },
  { value: 'Commercial', label: 'Commerciale, Économie & Gestion' },
  { value: 'Sciences', label: 'Sciences Exactes & Technologies (STEM)' },
  { value: 'Pédagogie', label: 'Pédagogie & Sciences de l\'Éducation' },
  { value: 'Santé', label: 'Santé, Médicale & Sciences Infirmières' },
  { value: 'Agricole', label: 'Agro-Pastoral, Élevage & Forêt' },
  { value: 'Arts & Métiers', label: 'Arts & Métiers, Coupe-Couture, Hôtellerie' },
  { value: 'Social', label: 'Sciences Sociales & Économie Familiale' },
  { value: 'Générales', label: 'Lettres, Langues & Humanités Générales' },
  { value: 'Professionnel', label: 'Professionnel & Cycle Court (CAP)' },
  { value: 'Autre', label: 'Autre Filière Spécialisée' },
];

const REGIME_TEACHING_OPTIONS: SelectOption[] = [
  { value: 'EXTERNE', label: 'Externe (Demi-journée)' },
  { value: 'SEMI_INTERNE', label: 'Semi-Interne (Cantine & Repas Midi)' },
  { value: 'INTERNAT', label: 'Internat Complet (Pensionnat Établissement)' },
];

const ROLE_OPTIONS: SelectOption[] = [
  { value: 'PROMOTEUR_ADMIN', label: 'Promoteur & Fondateur Général' },
  { value: 'PREFET_DIRECTEUR', label: 'Préfet des Études' },
  { value: 'DIRECTEUR_ECOLE', label: 'Directeur d’école (Primaire / Maternelle)' },
  { value: 'DIRECTEUR_ETUDES', label: 'Directeur des Études (DE)' },
  { value: 'COMPTABLE', label: 'Comptable Intendant Général' },
];

export const OnboardingWizard: React.FC<OnboardingWizardProps> = ({ 
  onComplete, 
  onSkip,
  isDarkMode = false,
  toggleTheme
}) => {
  const [currentStep, setCurrentStep] = useState(1);
  const [hwid, setHwid] = useState('HWID-ED25519-RDC-LOCAL-OFFLINE');
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Étape 1 : Identité Établissement (VIDE POUR MODE LOCAL-FIRST CHERCHÉ PAR L'UTILISATEUR)
  const [schoolName, setSchoolName] = useState('');
  const [secopeCode, setSecopeCode] = useState('');
  const [schoolType, setSchoolType] = useState('POLYVALENT');
  const [schoolStatus, setSchoolStatus] = useState('PRIVE_AGREE');
  const [regime, setRegime] = useState('EXTERNE');
  const [arreteAgrement, setArreteAgrement] = useState('');
  const [province, setProvince] = useState('Kinshasa');
  const [subDivision, setSubDivision] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [motto, setMotto] = useState('');
  const [logoUrl, setLogoUrl] = useState('');

  // Étape 2 : Cycles & Options EPST
  const [selectedCycles, setSelectedCycles] = useState<string[]>(['PRIMAIRE', 'CTEB', 'HUMANITES']);
  const [selectedOptions, setSelectedOptions] = useState<string[]>([]);
  const [dropdownOptionToAdd, setDropdownOptionToAdd] = useState<string>('SCIENTIFIQUE');

  // Options personnalisées / manuelles créées par l'établissement
  const [customOptions, setCustomOptions] = useState<{ code: string; label: string; cite: string; category: string }[]>([]);
  const [showManualOptionModal, setShowManualOptionModal] = useState<boolean>(false);
  const [manualOptionName, setManualOptionName] = useState<string>('');
  const [manualOptionCode, setManualOptionCode] = useState<string>('');
  const [manualOptionCategory, setManualOptionCategory] = useState<string>('Technique');

  // Étape 3 : Promoteur (VIDE SANS ACCÈS CLOUD OBLIGATOIRE - PURE LOCAL)
  const [promoterName, setPromoterName] = useState('');
  const [promoterRole, setPromoterRole] = useState('PROMOTEUR_ADMIN');
  const [promoterEmail, setPromoterEmail] = useState('');
  const [promoterPhone2FA, setPromoterPhone2FA] = useState('');
  const [promoterPassword, setPromoterPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [promoterPinCode, setPromoterPinCode] = useState('');

  // Toggle Visibility State pour Mot de passe & PIN
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [showPinCode, setShowPinCode] = useState(false);

  // Étape 4 : Licence du Logiciel, Abonnement & Monnaie (Local-First)
  const [subscriptionPlan, setSubscriptionPlan] = useState<'MENSUEL' | 'ANNUEL' | 'PERPETUEL'>('ANNUEL');
  const [paymentMethod, setPaymentMethod] = useState<'MOBILE_MONEY' | 'VIREMENT_BANCAIRE'>('MOBILE_MONEY');
  const [currency, setCurrency] = useState<string>('USD');
  const [exchangeRate, setExchangeRate] = useState<number>(2850);
  const [activeSchoolYear, setActiveSchoolYear] = useState<string>('2025–2026');

  // Validation State & Submitting State
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [existingAdminUser, setExistingAdminUser] = useState<any>(null);

  useEffect(() => {
    if (window.electronAPI?.getHwid) {
      window.electronAPI.getHwid().then((h) => {
        if (h) setHwid(h);
      });
    }

    // Détecter un compte administrateur existant
    LocalDatabaseService.getUsers().then((users) => {
      const admin = (users || []).find((u) => u.role === 'PROMOTEUR_ADMIN');
      if (admin) {
        setExistingAdminUser(admin);
        if (admin.nom) {
          setPromoterName(admin.prenom ? `${admin.prenom} ${admin.nom}` : admin.nom);
        }
        if (admin.email) setPromoterEmail(admin.email);
        if (admin.telephone) setPromoterPhone2FA(admin.telephone);
        if (admin.pinCode) setPromoterPinCode(admin.pinCode);
      }
    }).catch(() => {});

    // Charger la configuration existante si déjà créée (pour édition)
    LocalDatabaseService.getConfig('school_config').then((existing: SchoolConfig | null) => {

      if (existing) {
        if (existing.schoolName) setSchoolName(existing.schoolName);
        if (existing.secopeCode) setSecopeCode(existing.secopeCode);
        if (existing.schoolType) setSchoolType(existing.schoolType);
        if (existing.schoolStatus) setSchoolStatus(existing.schoolStatus);
        if (existing.regime) setRegime(existing.regime);
        if (existing.arreteAgrement) setArreteAgrement(existing.arreteAgrement);
        if (existing.province) setProvince(existing.province);
        if (existing.subDivision) setSubDivision(existing.subDivision);
        if (existing.address) setAddress(existing.address);
        if (existing.phone) setPhone(existing.phone);
        if (existing.email) setEmail(existing.email);
        if (existing.motto) setMotto(existing.motto);
        if (existing.logoUrl) setLogoUrl(existing.logoUrl);
        if (existing.selectedCycles) setSelectedCycles(existing.selectedCycles);
        if (existing.selectedOptions) setSelectedOptions(existing.selectedOptions);
        if (existing.customOptions) setCustomOptions(existing.customOptions);
        if (existing.promoterName) setPromoterName(existing.promoterName);
        if (existing.promoterRole) setPromoterRole(existing.promoterRole);
        if (existing.promoterEmail) setPromoterEmail(existing.promoterEmail);
        if (existing.promoterPhone2FA) setPromoterPhone2FA(existing.promoterPhone2FA);
        if (existing.promoterPinCode) setPromoterPinCode(existing.promoterPinCode);
        if (existing.currency) setCurrency(existing.currency);
        if (existing.exchangeRate) setExchangeRate(existing.exchangeRate);
        if (existing.subscriptionPlan) setSubscriptionPlan(existing.subscriptionPlan);
        if (existing.activeSchoolYear) setActiveSchoolYear(existing.activeSchoolYear);
      }
    });
  }, []);

  const handleLogoFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        if (event.target?.result) {
          setLogoUrl(event.target.result as string);
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const steps = [
    { number: 1, title: 'Établissement & Logo', icon: Building2 },
    { number: 2, title: 'Cycles & Options EPST', icon: GraduationCap },
    { number: 3, title: 'Promoteur & 2FA', icon: ShieldCheck },
    { number: 4, title: 'Licence & Abonnement', icon: CreditCard },
    { number: 5, title: 'Validation', icon: Sparkles },
  ];

  const toggleCycle = (code: string) => {
    setSelectedCycles((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]
    );
  };

  const allAvailableOptions = [
    ...NATIONAL_EPST_OPTIONS,
    ...customOptions,
  ];

  const nationalOptionsDropdown: SelectOption[] = allAvailableOptions.map((o) => ({
    value: o.code,
    label: `${o.label} [${o.category}]`,
  }));

  const addOptionFromDropdown = () => {
    if (dropdownOptionToAdd && !selectedOptions.includes(dropdownOptionToAdd)) {
      setSelectedOptions((prev) => [...prev, dropdownOptionToAdd]);
    }
  };

  const handleAddManualOption = () => {
    const cleanName = manualOptionName.trim();
    if (!cleanName) {
      setErrorMsg("Veuillez renseigner le nom ou l'intitulé de l'option personnalisée.");
      return;
    }

    const code = manualOptionCode.trim()
      ? manualOptionCode.trim().toUpperCase().replace(/[^A-Z0-9_]/g, '_')
      : cleanName.toUpperCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Z0-9]/g, '_').slice(0, 18);

    if (selectedOptions.includes(code)) {
      setErrorMsg(`L'option "${cleanName}" (${code}) est déjà présente dans les options activées.`);
      return;
    }

    const newOpt = {
      code,
      label: cleanName,
      cite: 'CUSTOM',
      category: manualOptionCategory || 'Sur-Mesure',
    };

    setCustomOptions((prev) => [...prev, newOpt]);
    setSelectedOptions((prev) => [...prev, code]);
    setManualOptionName('');
    setManualOptionCode('');
    setShowManualOptionModal(false);
    setErrorMsg(null);
  };

  const removeOption = (optCode: string) => {
    setSelectedOptions((prev) => prev.filter((o) => o !== optCode));
  };

  const validateStep = (step: number): boolean => {
    setErrorMsg(null);
    if (step === 1) {
      if (!schoolName.trim()) {
        setErrorMsg("Le nom officiel de l'école est obligatoire.");
        return false;
      }
      if (!province.trim()) {
        setErrorMsg('Veuillez sélectionner la Province Éducative.');
        return false;
      }
    } else if (step === 2) {
      if (selectedCycles.length === 0) {
        setErrorMsg("Veuillez sélectionner au moins un cycle d'enseignement.");
        return false;
      }
    } else if (step === 3) {
      if (!promoterName.trim()) {
        setErrorMsg('Le nom du Promoteur / Fondateur est obligatoire.');
        return false;
      }
      if (!promoterEmail.trim() || !promoterEmail.includes('@')) {
        setErrorMsg('Un email de connexion valide est requis.');
        return false;
      }
      if (!promoterPhone2FA.trim()) {
        setErrorMsg('Le numéro de téléphone pour la validation 2FA est obligatoire.');
        return false;
      }
      if (!existingAdminUser && !promoterPassword) {
        setErrorMsg('Le mot de passe de connexion est obligatoire.');
        return false;
      }
      if (promoterPassword && promoterPassword !== confirmPassword) {
        setErrorMsg('La confirmation du mot de passe ne correspond pas.');
        return false;
      }
      if (!existingAdminUser && promoterPinCode.length < 4) {
        setErrorMsg('Le code PIN de sécurité doit contenir au moins 4 chiffres.');
        return false;
      }
    }
    return true;
  };

  const handleNext = () => {
    if (validateStep(currentStep)) {
      setCurrentStep((prev) => Math.min(5, prev + 1));
    }
  };

  const handlePrev = () => {
    setErrorMsg(null);
    setCurrentStep((prev) => Math.max(1, prev - 1));
  };

  const handleFinish = async () => {
    // 1. Validation ordonnée de chaque étape avec redirection automatique
    if (!validateStep(1)) {
      setCurrentStep(1);
      return;
    }
    if (!validateStep(2)) {
      setCurrentStep(2);
      return;
    }
    if (!validateStep(3)) {
      setCurrentStep(3);
      return;
    }

    setIsSubmitting(true);
    setErrorMsg(null);

    try {
      try {
        confetti({
          particleCount: 120,
          spread: 80,
          origin: { y: 0.55 },
        });
      } catch {}

      // Construire le tableau de devises complété avec le taux de change configuré
      const configuredCurrencies: Currency[] = [
        { code: 'USD', name: 'Dollar américain', symbol: '$', rateToReference: 1, isReference: currency === 'USD' },
        { code: 'CDF', name: 'Franc congolais', symbol: 'Fc', rateToReference: exchangeRate || 2850, isReference: currency === 'CDF' },
        { code: 'XAF', name: 'Franc CFA BEAC', symbol: 'FCFA', rateToReference: 600 },
        { code: 'FCFA', name: 'Franc CFA BCEAO', symbol: 'FCFA', rateToReference: 655 },
        { code: 'EUR', name: 'Euro', symbol: '€', rateToReference: 0.92 },
      ];

      const fullConfig: SchoolConfig = {
        schoolName: schoolName.trim(),
        secopeCode: secopeCode.trim(),
        schoolType,
        schoolStatus,
        regime,
        arreteAgrement: arreteAgrement.trim(),
        province,
        subDivision: subDivision.trim(),
        address: address.trim(),
        phone: phone.trim(),
        email: email.trim(),
        motto: motto.trim(),
        logoUrl,
        selectedCycles,
        selectedOptions,
        customOptions,
        currency,
        exchangeRate: exchangeRate || 2850,
        currencies: configuredCurrencies,
        referenceCurrency: currency || 'USD',
        displayCurrency: currency || 'USD',
        subscriptionPlan,
        paymentMethod,
        promoterName: promoterName.trim(),
        promoterRole,
        promoterEmail: promoterEmail.trim(),
        promoterPhone2FA: promoterPhone2FA.trim(),
        promoterPinCode: promoterPinCode.trim(),
        activeSchoolYear,
        hwid,
      };

      const [prenom, ...restNom] = promoterName.trim().split(' ');
      const nomFamille = restNom.join(' ') || prenom;
      const prenomAdmin = restNom.length > 0 ? prenom : '';

      // 1. Sauvegarder la config dans SQLite via IPC en premier (PRIORITÉ ABSOLUE)
      await LocalDatabaseService.setConfig('school_config', fullConfig);
      await LocalDatabaseService.setConfig('onboarding_completed', true);
      await LocalDatabaseService.setConfig('user_display_currency', currency || 'USD');

      // 2. Créer / Mettre à jour l'utilisateur administrateur dans SQLite
      try {
        const existingUsers = await LocalDatabaseService.getUsers();
        const existingAdmin = existingUsers.find(u => u.role === 'PROMOTEUR_ADMIN');

        if (existingAdmin) {
          await LocalDatabaseService.updateUser(existingAdmin.id, {
            email:     promoterEmail.trim(),
            nom:       nomFamille,
            prenom:    prenomAdmin,
            pinCode:   promoterPinCode.trim() || existingAdmin.pinCode || '1234',
            telephone: promoterPhone2FA.trim(),
            ...(promoterPassword ? { password: promoterPassword, generatedPassword: promoterPassword } : {}),
          } as any);
        } else {
          await LocalDatabaseService.addUser({
            id:        `usr_admin_${Date.now()}`,
            email:     promoterEmail.trim(),
            nom:       nomFamille,
            prenom:    prenomAdmin,
            role:      promoterRole as any,
            pinCode:   promoterPinCode.trim() || '1234',
            statut:    'ACTIF',
            telephone: promoterPhone2FA.trim(),
            password:  promoterPassword || 'admin123',
          } as any);
        }
      } catch (userErr) {
        console.warn('[Onboarding] Note création utilisateur admin:', userErr);
      }

      // 3. Synchroniser avec le personnel RH
      try {
        const existingStaff = await LocalDatabaseService.getStaff();
        const existingAdminStaff = existingStaff.find(s => s.role === 'PROMOTEUR_ADMIN' || s.email === promoterEmail.trim());

        if (existingAdminStaff) {
          await LocalDatabaseService.updateStaff(existingAdminStaff.id, {
            nom: nomFamille,
            prenom: prenomAdmin,
            email: promoterEmail.trim(),
            telephone: promoterPhone2FA.trim(),
            titreOfficiel: 'Promoteur & Administrateur Général',
          });
        } else {
          await LocalDatabaseService.addStaff({
            id: `staff_admin_${Date.now()}`,
            matricule: `ADM-${Math.floor(100 + Math.random() * 900)}`,
            nom: nomFamille,
            prenom: prenomAdmin,
            email: promoterEmail.trim(),
            telephone: promoterPhone2FA.trim(),
            role: promoterRole,
            titreOfficiel: 'Promoteur & Administrateur Général',
            qualification: 'Administration Scolaire & Direction',
            statut: 'ACTIF',
            typeContrat: 'PERMANENT',
            dateEmbauche: new Date().toISOString().split('T')[0],
            createdAt: new Date().toISOString(),
          } as any);
        }
      } catch (staffErr) {
        console.warn('[Onboarding] Note synchronisation RH:', staffErr);
      }

      // 4. Déclencher les événements globaux de synchronisation
      try {
        window.dispatchEvent(new Event('ecolisa:config:change'));
        window.dispatchEvent(new Event('ecolisa:currency:change'));
      } catch {}

      // 5. Finaliser l'onboarding et basculer vers l'écran suivant
      onComplete(fullConfig);
    } catch (err: any) {
      console.error('[Onboarding] Erreur validation finale:', err);
      setErrorMsg(`Erreur lors de la validation : ${err?.message || 'Une erreur inattendue est survenue.'}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="h-full w-full flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 animate-fade-in select-none overflow-hidden">
      {/* HEADER SUPÉRIEUR AVEC HAUTE LISIBILITÉ ET BADGE LOCAL-FIRST */}
      <header className="px-6 py-3.5 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0 shadow-xs">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-none bg-gradient-to-br from-indigo-600 to-indigo-800 flex items-center justify-center text-white shadow-lg shadow-indigo-500/25 shrink-0">
            <School className="w-6 h-6 text-white" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-black tracking-widest text-indigo-600 dark:text-indigo-400 uppercase">
                ECOLISA ENTERPRISE ERP
              </span>
              <span className="px-2 py-0.5 rounded-none text-[9.5px] font-black bg-emerald-100 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700 flex items-center gap-1">
                <HardDrive className="w-3 h-3" />
                LOCAL-FIRST (SANS INTERNET)
              </span>
            </div>
            <h1 className="text-lg font-black tracking-tight text-slate-900 dark:text-white leading-tight">
              Assistant d'Initialisation de l'Établissement
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {/* BOUTON BASCULE THÈME CLAIR / SOMBRE */}
          {toggleTheme && (
            <button
              onClick={toggleTheme}
              className="w-10 h-10 rounded-none border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:text-indigo-600 transition-all cursor-pointer shadow-sm flex items-center justify-center"
              title="Basculer entre Mode Clair et Mode Sombre"
            >
              {isDarkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-indigo-600" />}
            </button>
          )}

          {onSkip && (
            <button
              onClick={onSkip}
              className="text-sm font-black px-5 py-2.5 rounded-none border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:bg-slate-200 transition-all cursor-pointer"
            >
              Passer
            </button>
          )}
        </div>
      </header>

      {/* BARRE D'INDICATEURS D'ÉTAPES EN HAUT */}
      <div className="px-6 py-3 bg-white dark:bg-slate-900/80 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
        {steps.map((s) => {
          const isActive = currentStep === s.number;
          const isDone = currentStep > s.number;
          return (
            <div key={s.number} className="flex items-center gap-2.5">
              <div
                className={`w-10 h-10 rounded-none flex items-center justify-center text-sm font-black transition-all ${
                  isDone
                    ? 'bg-emerald-600 text-white shadow-lg shadow-emerald-500/25'
                    : isActive
                    ? 'bg-indigo-600 text-white ring-4 ring-indigo-500/20 shadow-lg shadow-indigo-500/25'
                    : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700'
                }`}
              >
                {isDone ? <Check className="w-4 h-4" /> : s.number}
              </div>
              <div className="hidden sm:flex flex-col">
                <span className="text-[10px] uppercase tracking-wider font-black text-slate-500 dark:text-slate-400">Étape 0{s.number}</span>
                <span
                  className={`text-sm font-black ${
                    isActive ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-800 dark:text-slate-200'
                  }`}
                >
                  {s.title}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* MESSAGE D'ERREUR */}
      {errorMsg && (
        <div className="mx-6 mt-3 p-3.5 rounded-none bg-red-500/10 border border-red-500/30 text-red-700 dark:text-red-400 text-xs font-black flex items-center gap-2.5">
          <span>⚠️</span>
          <span>{errorMsg}</span>
        </div>
      )}

      {/* CORPS PRINCIPAL DE L'ÉTAPE COURANTE - HAUTE LISIBILITÉ & AUTO-SCROLL */}
      <main className="flex-1 overflow-y-auto p-6 sm:p-8 sidebar-scroll min-h-0 space-y-6">
        {/* ── ÉTAPE 1 : IDENTITÉ, LOGO (LOCAL-FIRST) & STATUT ── */}
        {currentStep === 1 && (
          <div className="space-y-6 animate-fade-in max-w-5xl mx-auto">
            <div>
              <h3 className="text-xl font-black tracking-tight text-slate-900 dark:text-white">
                1. Identité Officielle, Logo Local & Agrément Juridique
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 font-medium">
                Sélectionnez le logo depuis vos fichiers locaux et renseignez l'identité légale de votre établissement.
              </p>
            </div>

            {/* SÉLECTION DU LOGO DEPUIS L'EXPLORATEUR DE FICHIERS (LOCAL-FIRST) */}
            <div className="p-5 rounded-none border flex flex-col sm:flex-row items-center gap-5" style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)' }}>
              <div className="w-24 h-24 rounded-none overflow-hidden border-2 border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 flex items-center justify-center shrink-0 shadow-xs">
                {logoUrl ? (
                  <img src={logoUrl} alt="Logo École" className="w-full h-full object-cover" />
                ) : (
                  <School className="w-10 h-10 text-slate-400" />
                )}
              </div>

              <div className="space-y-2 flex-1 text-center sm:text-left">
                <label className="text-xs font-black uppercase text-indigo-700 dark:text-indigo-400 tracking-wider">
                  Logo Officiel de l'Établissement (Fichier Local)
                </label>
                <p className="text-xs text-slate-600 dark:text-slate-300 font-medium">
                  Formats supportés : PNG, JPG, WebP. Fichier chargé localement et sauvegardé sur votre disque sans dépendance cloud.
                </p>

                {/* INPUT CACHÉ FICHIER */}
                <input
                  type="file"
                  ref={fileInputRef}
                  accept="image/*"
                  onChange={handleLogoFileChange}
                  className="hidden"
                />

                <div className="flex flex-wrap gap-2 justify-center sm:justify-start pt-1">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="px-5 py-2.5 rounded-none bg-indigo-600 hover:bg-indigo-700 text-white font-black text-sm shadow-lg shadow-indigo-500/25 flex items-center gap-2 transition-all cursor-pointer"
                  >
                    <FolderOpen className="w-4 h-4" />
                    <span>Choisir depuis l'explorateur de fichiers...</span>
                  </button>

                  {logoUrl && (
                    <button
                      type="button"
                      onClick={() => setLogoUrl('')}
                      className="px-4 py-2.5 text-sm font-black rounded-none border border-red-300 dark:border-red-900/40 bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 hover:bg-red-100 transition-all cursor-pointer"
                    >
                      Effacer le logo
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
                <div className="sm:col-span-8 space-y-1.5">
                  <label className="text-xs font-extrabold uppercase text-slate-800 dark:text-slate-200 tracking-wide">
                    Nom Officiel de l'Établissement <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={schoolName}
                    onChange={(e) => setSchoolName(e.target.value)}
                    placeholder="Saisissez le nom officiel de l'école (ex: Complexe Scolaire ACADEMIA)"
                    className="w-full px-4 py-2.5 rounded-none border font-bold text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                    style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
                  />
                </div>

                <div className="sm:col-span-4 space-y-1.5">
                  <label className="text-xs font-extrabold uppercase text-slate-800 dark:text-slate-200 tracking-wide">
                    Code SECOPE / EPST
                  </label>
                  <input
                    type="text"
                    value={secopeCode}
                    onChange={(e) => setSecopeCode(e.target.value)}
                    placeholder="ex: SECOPE-99201-KIN"
                    className="w-full px-4 py-2.5 rounded-none border font-mono font-bold text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                    style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-extrabold uppercase text-slate-800 dark:text-slate-200 tracking-wide">
                    Type d'Établissement
                  </label>
                  <CustomSelect
                    options={SCHOOL_TYPE_OPTIONS}
                    value={schoolType}
                    onChange={(val) => setSchoolType(val)}
                    className="w-full"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-extrabold uppercase text-slate-800 dark:text-slate-200 tracking-wide">
                    Statut Juridique / Régime
                  </label>
                  <CustomSelect
                    options={SCHOOL_STATUS_OPTIONS}
                    value={schoolStatus}
                    onChange={(val) => setSchoolStatus(val)}
                    className="w-full"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-extrabold uppercase text-slate-800 dark:text-slate-200 tracking-wide">
                    Régime d'Enseignement
                  </label>
                  <CustomSelect
                    options={REGIME_TEACHING_OPTIONS}
                    value={regime}
                    onChange={(val) => setRegime(val)}
                    className="w-full"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-extrabold uppercase text-slate-800 dark:text-slate-200 tracking-wide">
                    N° Arrêté d'Agrément EPST
                  </label>
                  <input
                    type="text"
                    value={arreteAgrement}
                    onChange={(e) => setArreteAgrement(e.target.value)}
                    placeholder="ex: Arrêté MINEPST/N°0451/2022"
                    className="w-full px-4 py-2.5 rounded-none border font-bold text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                    style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-extrabold uppercase text-slate-800 dark:text-slate-200 tracking-wide">
                    Province Éducative RDC <span className="text-red-500">*</span>
                  </label>
                  <CustomSelect
                    options={PROVINCE_OPTIONS}
                    value={province}
                    onChange={(val) => setProvince(val)}
                    className="w-full"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-extrabold uppercase text-slate-800 dark:text-slate-200 tracking-wide">
                    Sous-Division / Commune
                  </label>
                  <input
                    type="text"
                    value={subDivision}
                    onChange={(e) => setSubDivision(e.target.value)}
                    placeholder="ex: Kinshasa-Lukunga / Gombe"
                    className="w-full px-4 py-2.5 rounded-none border font-bold text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                    style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-extrabold uppercase text-slate-800 dark:text-slate-200 tracking-wide">
                  Adresse Physique Complète
                </label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="ex: 12, Avenue de la Justice, Q. Golf, C. Gombe, Kinshasa"
                  className="w-full px-4 py-2.5 rounded-none border font-bold text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                  style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-extrabold uppercase text-slate-800 dark:text-slate-200 tracking-wide">
                    Téléphone Secrétariat
                  </label>
                  <PhoneInput
                    value={phone}
                    onChange={setPhone}
                    className="w-full"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-extrabold uppercase text-slate-800 dark:text-slate-200 tracking-wide">
                    Email Officiel École
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="contact@votre-ecole.cd"
                    className="w-full px-4 py-2.5 rounded-none border font-bold text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                    style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-extrabold uppercase text-slate-800 dark:text-slate-200 tracking-wide">
                    Devise de l'École
                  </label>
                  <input
                    type="text"
                    value={motto}
                    onChange={(e) => setMotto(e.target.value)}
                    placeholder="ex: Discipline - Travail - Excellence"
                    className="w-full px-4 py-2.5 rounded-none border font-bold text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                    style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ── ÉTAPE 2 : CYCLES & SÉLECTION DÉROULANTE DES OPTIONS EPST ── */}
        {currentStep === 2 && (
          <div className="space-y-6 animate-fade-in max-w-5xl mx-auto">
            <div>
              <h3 className="text-xl font-black tracking-tight text-slate-900 dark:text-white">
                2. Cycles Scolaires & Liste des Options EPST RDC
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 font-medium">
                Activez les cycles organisés et sélectionnez ou créez sur-mesure vos options et filières.
              </p>
            </div>

            <div className="space-y-3">
              <label className="text-xs font-extrabold uppercase text-slate-800 dark:text-slate-200 tracking-wide">
                Cycles Scolaires Officiels Organisés
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {[
                  { code: 'PRESCHOOL', label: 'École Maternelle & Éveil', cite: 'CITE 020', desc: 'Petite, Moyenne & Grande Section' },
                  { code: 'PRIMAIRE', label: 'Éducation de Base / Primaire', cite: 'CITE 100', desc: '1ère à 6ème Année Primaire' },
                  { code: 'CTEB', label: 'Cycle Terminal CTEB (7e & 8e)', cite: 'CITE 244', desc: '7ème & 8ème Année Éducation de Base' },
                  { code: 'HUMANITES', label: 'Humanités Générales & Scientifiques', cite: 'CITE 344', desc: '1ère à 4ème Humanités (Général & STEM)' },
                  { code: 'TECHNIQUES', label: 'Humanités Techniques & Industrielles', cite: 'CITE 354', desc: 'Commerciale, ITI, Bâtiment, Agricole, ITM' },
                  { code: 'PROFESSIONNELLES', label: 'Cycle Court & Métiers (CAP)', cite: 'CITE 354', desc: 'Formations Métiers & Cycle Accéléré' },
                  { code: 'CUSTOM', label: 'Mode International / Sur-Mesure', cite: 'CUSTOM', desc: 'Programmes bilingues, consulaires ou spécialisés' },
                ].map((c) => {
                  const isSelected = selectedCycles.includes(c.code);
                  return (
                    <button
                      key={c.code}
                      type="button"
                      onClick={() => toggleCycle(c.code)}
                      className={`p-3.5 rounded-none border text-left flex items-start justify-between transition-all cursor-pointer ${
                        isSelected
                          ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/60 text-slate-900 dark:text-indigo-200 font-bold ring-1 ring-indigo-500/30'
                          : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <div className="space-y-1">
                        <div className="text-xs font-black flex items-center gap-1.5 flex-wrap">
                          <span>{c.label}</span>
                          <span className="px-1.5 py-0.5 text-[9px] font-mono bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 border border-indigo-500/30">
                            {c.cite}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-600 dark:text-slate-400 font-medium">{c.desc}</p>
                      </div>
                      <div
                        className={`w-4 h-4 rounded-none border flex items-center justify-center shrink-0 mt-0.5 ${
                          isSelected
                            ? 'bg-indigo-600 border-indigo-600 text-white'
                            : 'border-slate-300 dark:border-slate-700'
                        }`}
                      >
                        {isSelected && <Check className="w-3 h-3" />}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* SÉLECTEUR ET AJOUT DES OPTIONS EPST */}
            {selectedCycles.some((c) => ['HUMANITES', 'TECHNIQUES', 'PROFESSIONNELLES', 'CUSTOM'].includes(c)) && (
              <div className="space-y-4 pt-4 border-t" style={{ borderColor: 'var(--border)' }}>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <label className="text-xs font-black uppercase text-indigo-700 dark:text-indigo-400 tracking-wider flex items-center gap-2">
                    <Award className="w-4 h-4" /> Options & Filières Organisées (Répertoire National & Sur-Mesure)
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowManualOptionModal(!showManualOptionModal)}
                    className="px-3.5 py-1.5 rounded-none border border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-xs font-bold hover:bg-emerald-100 dark:hover:bg-emerald-900/50 flex items-center gap-1.5 cursor-pointer shrink-0 transition-all"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>+ Créer une Option Manuelle (Sur-Mesure)</span>
                  </button>
                </div>

                {/* MODAL / FORMULAIRE EN LIGNE D'AJOUT MANUEL D'OPTION */}
                {showManualOptionModal && (
                  <div className="p-4 rounded-none border border-emerald-500/40 bg-emerald-50/50 dark:bg-emerald-950/20 space-y-3">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-black text-emerald-800 dark:text-emerald-200 uppercase tracking-wide flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                        Nouvelle Option Manuelle Spécialisée
                      </h4>
                      <button
                        type="button"
                        onClick={() => setShowManualOptionModal(false)}
                        className="text-slate-500 hover:text-slate-700 text-xs font-bold cursor-pointer"
                      >
                        ✕ Fermer
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                      <div className="sm:col-span-5 space-y-1">
                        <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                          Intitulé de l'option <span className="text-red-500">*</span>
                        </label>
                        <input
                          type="text"
                          value={manualOptionName}
                          onChange={(e) => setManualOptionName(e.target.value)}
                          placeholder="ex: Électromécanique Industrielle"
                          className="w-full px-3 py-2 rounded-none border font-semibold text-xs focus:outline-none focus:ring-1 focus:ring-emerald-500"
                          style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
                        />
                      </div>

                      <div className="sm:col-span-3 space-y-1">
                        <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                          Code court (sigle)
                        </label>
                        <input
                          type="text"
                          value={manualOptionCode}
                          onChange={(e) => setManualOptionCode(e.target.value)}
                          placeholder="ex: ELEC_IND"
                          className="w-full px-3 py-2 rounded-none border font-mono font-semibold text-xs uppercase focus:outline-none focus:ring-1 focus:ring-emerald-500"
                          style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
                        />
                      </div>

                      <div className="sm:col-span-4 space-y-1">
                        <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                          Domaine / Catégorie
                        </label>
                        <CustomSelect
                          options={MANUAL_CATEGORY_OPTIONS}
                          value={manualOptionCategory}
                          onChange={(val) => setManualOptionCategory(val)}
                          className="w-full"
                        />
                      </div>
                    </div>

                    <div className="flex justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setShowManualOptionModal(false)}
                        className="px-3.5 py-1.5 rounded-none border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-xs font-bold hover:bg-slate-200/50 cursor-pointer"
                      >
                        Annuler
                      </button>
                      <button
                        type="button"
                        onClick={handleAddManualOption}
                        className="px-4 py-1.5 rounded-none bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Enregistrer & Activer cette Option</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* SÉLECTEUR DEPUIS LE RÉFÉRENTIEL NATIONAL EPST (50+ OPTIONS) */}
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                  <div className="flex-1">
                    <CustomSelect
                      options={nationalOptionsDropdown}
                      value={dropdownOptionToAdd}
                      onChange={(val) => setDropdownOptionToAdd(val)}
                      className="w-full"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={addOptionFromDropdown}
                    className="px-4 py-2.5 rounded-none bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black flex items-center justify-center gap-2 transition-all cursor-pointer shrink-0"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Ajouter l'Option</span>
                  </button>
                </div>

                {/* LISTE DES OPTIONS ACTIVES */}
                <div className="space-y-2 pt-2">
                  <p className="text-[11px] font-extrabold text-slate-700 dark:text-slate-300 uppercase tracking-wider flex items-center justify-between">
                    <span>Options Activées ({selectedOptions.length}) :</span>
                    {selectedOptions.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setSelectedOptions([])}
                        className="text-[10px] text-red-500 hover:underline lowercase font-medium cursor-pointer"
                      >
                        tout effacer
                      </button>
                    )}
                  </p>
                  {selectedOptions.length === 0 ? (
                    <div className="p-4 rounded-none border border-dashed border-slate-300 dark:border-slate-700 text-center text-xs text-slate-500 dark:text-slate-400">
                      Aucune option sélectionnée. Choisissez une option dans le répertoire national ci-dessus ou cliquez sur "+ Créer une Option Manuelle".
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {selectedOptions.map((optCode) => {
                        const optDetail = allAvailableOptions.find((o) => o.code === optCode);
                        const isCustom = customOptions.some((c) => c.code === optCode);
                        return (
                          <div
                            key={optCode}
                            className={`flex items-center gap-2 px-3 py-1.5 rounded-none border text-xs font-bold ${
                              isCustom
                                ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-400 dark:border-emerald-700 text-emerald-800 dark:text-emerald-200'
                                : 'bg-indigo-50 dark:bg-indigo-950/60 border-indigo-300 dark:border-indigo-800 text-indigo-800 dark:text-indigo-300'
                            }`}
                          >
                            <span>{optDetail ? optDetail.label : optCode}</span>
                            {optDetail?.category && (
                              <span className="px-1.5 py-0.5 text-[9px] uppercase font-mono rounded-none bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                                {optDetail.category}
                              </span>
                            )}
                            {isCustom && (
                              <span className="px-1.5 py-0.5 text-[8.5px] uppercase font-black rounded-none bg-emerald-600 text-white">
                                Sur-Mesure
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => removeOption(optCode)}
                              title="Retirer cette option"
                              className="text-slate-400 hover:text-red-500 transition-colors cursor-pointer ml-1"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ── ÉTAPE 3 : PROMOTEUR & AUTH 2FA LOCAL ── */}
        {currentStep === 3 && (
          <div className="space-y-6 animate-fade-in max-w-5xl mx-auto">
            <div>
              <h3 className="text-xl font-black tracking-tight text-slate-900 dark:text-white">
                3. Compte du Promoteur, Mot de Passe & Validation 2FA
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 font-medium">
                Créez vos identifiants d'accès Super-Admin stockés localement avec affichage/masquage du mot de passe.
              </p>
            </div>

            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-extrabold uppercase text-slate-800 dark:text-slate-200 tracking-wide">
                    Nom & Prénom du Promoteur / Fondateur <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={promoterName}
                    onChange={(e) => setPromoterName(e.target.value)}
                    placeholder="ex: Dr. Jean-Baptiste KABANGE"
                    className="w-full px-4 py-2.5 rounded-none border font-bold text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                    style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-extrabold uppercase text-slate-800 dark:text-slate-200 tracking-wide">
                    Rôle / Fonction Officielle
                  </label>
                  <CustomSelect
                    options={ROLE_OPTIONS}
                    value={promoterRole}
                    onChange={(val) => setPromoterRole(val)}
                    className="w-full"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-extrabold uppercase text-slate-800 dark:text-slate-200 tracking-wide">
                    Email de Connexion (Login) <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="email"
                    value={promoterEmail}
                    onChange={(e) => setPromoterEmail(e.target.value)}
                    placeholder="admin@votre-ecole.cd"
                    className="w-full px-4 py-2.5 rounded-none border font-bold text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                    style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-extrabold uppercase text-slate-800 dark:text-slate-200 tracking-wide flex items-center gap-1.5">
                    <Smartphone className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                    Téléphone Validation 2FA (SMS / OTP) <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={promoterPhone2FA}
                    onChange={(e) => setPromoterPhone2FA(e.target.value)}
                    placeholder="+243 81 000 0000"
                    className="w-full px-4 py-2.5 rounded-none border font-bold text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                    style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
                  />
                </div>
              </div>

              {/* MOT DE PASSE ET CONFIRMATION AVEC BOUTON ŒIL (SHOW/HIDE) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-extrabold uppercase text-slate-800 dark:text-slate-200 tracking-wide">
                    Mot de Passe Sécurisé <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={promoterPassword}
                      onChange={(e) => setPromoterPassword(e.target.value)}
                      placeholder="••••••••••••"
                      className="w-full pl-4 pr-10 py-2.5 rounded-none border font-bold text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                      style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-extrabold uppercase text-slate-800 dark:text-slate-200 tracking-wide">
                    Confirmer le Mot de Passe <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <input
                      type={showConfirmPassword ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="••••••••••••"
                      className={`w-full pl-4 pr-10 py-2.5 rounded-none border font-bold text-xs sm:text-sm focus:outline-none focus:ring-2 ${
                        confirmPassword && confirmPassword !== promoterPassword
                          ? 'border-red-500 focus:ring-red-500/40'
                          : 'focus:ring-indigo-500/40'
                      }`}
                      style={{ background: 'var(--bg-sunken)', borderColor: confirmPassword && confirmPassword !== promoterPassword ? '#ef4444' : 'var(--border)', color: 'var(--text-primary)' }}
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors cursor-pointer"
                    >
                      {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
                <div className="sm:col-span-6 space-y-1.5">
                  <label className="text-xs font-extrabold uppercase text-indigo-700 dark:text-indigo-400 tracking-wide flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5" /> Code PIN d'Autorisation Caisse (6 chiffres)
                  </label>
                  <div className="relative">
                    <input
                      type={showPinCode ? 'text' : 'password'}
                      maxLength={6}
                      value={promoterPinCode}
                      onChange={(e) => setPromoterPinCode(e.target.value)}
                      placeholder="6 chiffres"
                      className="w-full pl-4 pr-10 py-2.5 rounded-none border font-mono font-black text-center text-sm tracking-widest focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                      style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPinCode(!showPinCode)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors cursor-pointer"
                    >
                      {showPinCode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div className="sm:col-span-6 p-3.5 rounded-none border bg-indigo-50 dark:bg-indigo-950/40 border-indigo-200 dark:border-indigo-800 space-y-1">
                  <div className="flex items-center gap-2 text-xs font-bold text-indigo-700 dark:text-indigo-400">
                    <Cpu className="w-4 h-4" /> Empreinte HWID Matérielle Détectée
                  </div>
                  <p className="font-mono text-[10.5px] font-bold text-indigo-600 dark:text-indigo-300 truncate">{hwid}</p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ── ÉTAPE 4 : INFORMATIONS LICENCE LOGICIEL & ABONNEMENT SAAS ── */}
        {currentStep === 4 && (
          <div className="space-y-6 animate-fade-in max-w-5xl mx-auto">
            <div>
              <h3 className="text-xl font-black tracking-tight text-slate-900 dark:text-white">
                4. Licence du Logiciel, Formule d'Abonnement & Monnaie
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 font-medium">
                Sélectionnez le mode de licence Ecolisa Enterprise et la devise principale de votre caisse locale.
              </p>
            </div>

            <div className="space-y-5">
              {/* FORMULES D'ABONNEMENT LOGICIEL */}
              <div className="space-y-2">
                <label className="text-xs font-extrabold uppercase text-slate-800 dark:text-slate-200 tracking-wide">
                  Formule de Licence Logicielle Choisie
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  {[
                    { id: 'MENSUEL', title: 'Mensuel Enterprise', price: '$25 / mois', desc: 'Facturation mobile money mensuelle sans engagement' },
                    { id: 'ANNUEL', title: 'Annuel Pro (-20%)', price: '$240 / an', desc: 'Recommandé · Économisez $60 par an + Support 24/7' },
                    { id: 'PERPETUEL', title: 'Licence Off-Line', price: '$450 unique', desc: 'Achat définitif · Clé hors-ligne Ed25519 illimitée' },
                  ].map((p) => {
                    const isSelected = subscriptionPlan === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setSubscriptionPlan(p.id as any)}
                        className={`p-4 rounded-none border text-left transition-all cursor-pointer ${
                          isSelected
                            ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/60 text-slate-900 dark:text-white ring-2 ring-indigo-500/30 shadow-xs'
                            : 'border-slate-300 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex justify-between items-start">
                          <h4 className="text-xs font-black">{p.title}</h4>
                          {isSelected && <CheckSquare className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />}
                        </div>
                        <div className="text-base font-black text-indigo-600 dark:text-indigo-400 mt-2">{p.price}</div>
                        <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-1 font-medium">{p.desc}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* DEVISE PRINCIPALE CAISSE */}
              <div className="space-y-2">
                <label className="text-xs font-extrabold uppercase text-slate-800 dark:text-slate-200 tracking-wide">
                  Devise Principale de Comptabilité
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setCurrency('USD')}
                    className={`p-4 rounded-none border text-center transition-all cursor-pointer ${
                      currency === 'USD'
                        ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 font-bold ring-1 ring-emerald-500/30'
                        : 'border-slate-300 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <div className="text-sm font-black">Dollar Américain (USD $)</div>
                    <p className="text-[10.5px] text-slate-600 dark:text-slate-400 mt-0.5 font-medium">Standard Minerval RDC</p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setCurrency('CDF')}
                    className={`p-4 rounded-none border text-center transition-all cursor-pointer ${
                      currency === 'CDF'
                        ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 font-bold ring-1 ring-emerald-500/30'
                        : 'border-slate-300 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <div className="text-sm font-black">Franc Congolais (CDF FC)</div>
                    <p className="text-[10.5px] text-slate-600 dark:text-slate-400 mt-0.5 font-medium">Devise Nationale RDC</p>
                  </button>
                </div>
              </div>

              <div className="p-4 rounded-none border bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800 text-xs font-bold text-emerald-800 dark:text-emerald-300 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span>Validation automatique FlexPay Mobile Money (M-Pesa, Orange, Airtel)</span>
                </div>
                <span className="px-2.5 py-1 rounded-none bg-emerald-600 text-white text-[10px] uppercase font-black">
                  Intégré RDC
                </span>
              </div>
            </div>
          </div>
        )}

        {/* ── ÉTAPE 5 : RECAPITULATIF & VALIDATION PERSISTANTE ── */}
        {currentStep === 5 && (
          <div className="space-y-6 animate-fade-in text-center py-4 max-w-5xl mx-auto">
            <div className="w-16 h-16 rounded-none bg-emerald-500/20 text-emerald-500 border border-emerald-500/30 flex items-center justify-center mx-auto shadow-xs">
              <Sparkles className="w-8 h-8 text-emerald-500" />
            </div>

            <div>
              <h3 className="text-xl font-black tracking-tight text-slate-900 dark:text-white">
                Initialisation Prête à être Lancée !
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 max-w-md mx-auto font-medium">
                L'établissement <strong className="text-indigo-600 dark:text-indigo-400">{schoolName || 'Votre Établissement'}</strong> ({province}) est pré-configuré dans la base locale hors-ligne.
              </p>
            </div>

            {errorMsg && (
              <div className="p-4 rounded-none bg-red-500/15 border-2 border-red-500 text-red-700 dark:text-red-300 text-xs font-black max-w-xl mx-auto flex items-center gap-2 text-left">
                <span>⚠️</span>
                <span>{errorMsg}</span>
              </div>
            )}

            <div className="p-6 rounded-none border text-left text-xs space-y-3 font-semibold max-w-xl mx-auto shadow-xs" style={{ background: 'var(--bg-sunken)', borderColor: 'var(--border)' }}>
              <div className="flex justify-between border-b pb-2" style={{ borderColor: 'var(--border)' }}>
                <span className="text-slate-500 dark:text-slate-400 uppercase font-black text-[10px]">Établissement :</span>
                <span className="font-black text-indigo-600 dark:text-indigo-400 text-sm">{schoolName || 'N/A'}</span>
              </div>
              <div className="flex justify-between border-b pb-2" style={{ borderColor: 'var(--border)' }}>
                <span className="text-slate-500 dark:text-slate-400 uppercase font-black text-[10px]">Type & Agrément MINEPST :</span>
                <span className="font-bold text-slate-800 dark:text-slate-200">{schoolType} · {arreteAgrement || 'Non spécifié'}</span>
              </div>
              <div className="flex justify-between border-b pb-2" style={{ borderColor: 'var(--border)' }}>
                <span className="text-slate-500 dark:text-slate-400 uppercase font-black text-[10px]">Cycles scolaires activés :</span>
                <span className="font-bold text-slate-800 dark:text-slate-200">{selectedCycles.join(', ')}</span>
              </div>
              <div className="flex justify-between border-b pb-2" style={{ borderColor: 'var(--border)' }}>
                <span className="text-slate-500 dark:text-slate-400 uppercase font-black text-[10px]">Options & Filières ({selectedOptions.length}) :</span>
                <span className="font-bold text-emerald-700 dark:text-emerald-400">
                  {selectedOptions.length > 0
                    ? `${selectedOptions.length} option(s) configurée(s)${customOptions.length > 0 ? ` (dont ${customOptions.length} sur-mesure)` : ''}`
                    : 'Aucune (Tronc commun standard)'}
                </span>
              </div>
              <div className="flex justify-between border-b pb-2" style={{ borderColor: 'var(--border)' }}>
                <span className="text-slate-500 dark:text-slate-400 uppercase font-black text-[10px]">Promoteur Racine & 2FA :</span>
                <span className="font-bold text-slate-900 dark:text-slate-100">{promoterName || 'Promoteur'} ({promoterPhone2FA || '2FA'})</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-slate-400 uppercase font-black text-[10px]">Licence & Formule :</span>
                <span className="font-bold text-indigo-600 dark:text-indigo-400">{subscriptionPlan} · Devise : {currency}</span>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* FOOTER AVEC BOUTONS DE NAVIGATION ET METADATAS ECOLISA */}
      <footer className="px-8 py-3.5 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0 z-20 shadow-lg">
        {/* GAUCHE : METADATAS ECOLISA (VERSION, EMAIL, SITE WEB & LOCAL-FIRST BADGE) */}
        <div className="hidden sm:flex items-center gap-3 text-[11px] font-medium text-slate-600 dark:text-slate-400">
          <span className="font-bold text-slate-900 dark:text-slate-100">ECOLISA ERP Enterprise v1.0.4</span>
          <span>•</span>
          <span className="text-indigo-600 dark:text-indigo-400 font-bold">ecolisa@contact.com</span>
          <span>•</span>
          <span className="text-indigo-600 dark:text-indigo-400 font-bold">www.ecolisa.com</span>
        </div>

        {/* DROITE : BOUTONS DE NAVIGATION AVEC CONTRASTE ÉLEVÉ */}
        <div className="flex items-center gap-3 ml-auto">
          {currentStep > 1 && (
            <button
              type="button"
              onClick={handlePrev}
              className="px-6 py-3 rounded-none text-sm font-black border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 transition-all cursor-pointer flex items-center gap-2"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Précédent</span>
            </button>
          )}

          {currentStep < 5 ? (
            <button
              type="button"
              onClick={handleNext}
              className="px-7 py-3 rounded-none bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-black shadow-lg shadow-indigo-500/25 flex items-center gap-2 transition-all cursor-pointer"
            >
              <span>Continuer l'Assistant</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              disabled={isSubmitting}
              onClick={handleFinish}
              className="px-8 py-3 rounded-none bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-black shadow-lg shadow-emerald-500/25 flex items-center gap-2 transition-all cursor-pointer disabled:opacity-50"
            >
              <CheckCircle2 className="w-5 h-5" />
              <span>{isSubmitting ? 'Validation en cours...' : 'Valider & Aller à la Connexion'}</span>
            </button>
          )}
        </div>
      </footer>
    </div>
  );
};
