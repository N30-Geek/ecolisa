import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Smartphone,
  Laptop,
  Monitor,
  Tablet,
  Gamepad2,
  Headphones,
  HelpCircle,
  Plus,
  User,
  Check,
  Layers,
  ChevronDown,
} from 'lucide-react';
import {
  FormLabel,
  ModernInput,
  ModernTextarea,
  ModernToggle,
  SegmentedCards,
  SegmentedItem,
  PhotoUploadZone,
} from '../common/ModernFormComponents';
import { showToast } from '../common/ToastNotification';
import { LocalDatabaseService } from '../../services/localDatabase';

/* =========================================================================
   PRISE EN CHARGE D'UN NOUVEL APPAREIL / ÉQUIPEMENT
   Fidèle au design de référence moderne & humanisé :
   - Élimination des patterns génériques d'IA
   - Typographie haute lisibilité et champs confortables
   - Sélection par cartes segmentées
   - Double option d'importation de photos (disque / téléphone)
   ========================================================================= */

export interface DeviceIntakeData {
  id: string;
  reference: string;
  dateDepot: string;
  clientNom: string;
  clientTelephone: string;
  isDepotGroupe: boolean;
  categorie: string;
  marque: string;
  modele: string;
  numeroSerieIMEI: string;
  codePinSchema: string;
  etatEsthetique: string;
  accessoires: string;
  panneConstatee: string;
  photoFaceAvant?: string | null;
  photoDosTranche?: string | null;
  photoPanneDetail?: string | null;
  statut: 'ATELIER' | 'DIAGNOSTIC' | 'EN_ATTENTE_PIECE' | 'TERMINE' | 'RESTITUE';
}

interface DeviceIntakeModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave?: (data: DeviceIntakeData) => void;
  initialData?: Partial<DeviceIntakeData>;
}

const CATEGORIES_EQUIPEMENT: SegmentedItem[] = [
  { id: 'Smartphone', label: 'Smartphone', icon: Smartphone },
  { id: 'PC Portable', label: 'PC Portable', icon: Laptop },
  { id: 'PC Tour / Fixe', label: 'PC Tour / Fixe', icon: Monitor },
  { id: 'Tablette', label: 'Tablette', icon: Tablet },
  { id: 'Console de Jeu', label: 'Console de Jeu', icon: Gamepad2 },
  { id: 'Audio / Hi-Fi', label: 'Audio / Hi-Fi', icon: Headphones },
  { id: 'Autre Équipement', label: 'Autre Équipement', icon: HelpCircle },
];

// Suggestions intelligentes de marques selon la catégorie
const BRANDS_BY_CATEGORY: Record<string, string[]> = {
  Smartphone: ['Apple', 'Samsung', 'Tecno', 'Infinix', 'Xiaomi', 'Huawei', 'Oppo', 'Google Pixel', 'Realme'],
  'PC Portable': ['HP', 'Dell', 'Lenovo', 'Apple (MacBook)', 'Asus', 'Acer', 'MSI', 'Toshiba'],
  'PC Tour / Fixe': ['HP', 'Dell', 'Lenovo', 'Tour Assemblée (Custom)', 'Apple (iMac)'],
  Tablette: ['Apple (iPad)', 'Samsung', 'Lenovo', 'Huawei', 'Amazon Fire'],
  'Console de Jeu': ['Sony (PlayStation)', 'Microsoft (Xbox)', 'Nintendo'],
  'Audio / Hi-Fi': ['JBL', 'Sony', 'Bose', 'Marshall', 'Sennheiser', 'Harman Kardon'],
  'Autre Équipement': ['Epson', 'Canon', 'Brother', 'APC', 'Starlink', 'TP-Link'],
};

// Suggestions de modèles selon la marque
const POPULAR_MODELS: Record<string, string[]> = {
  Apple: ['iPhone 16 Pro Max', 'iPhone 16 Pro', 'iPhone 15 Pro', 'iPhone 15', 'iPhone 14 Pro', 'iPhone 13', 'iPhone 12', 'iPhone 11', 'iPhone XR', 'iPhone X'],
  'Apple (MacBook)': ['MacBook Pro 14" (M3)', 'MacBook Pro 16"', 'MacBook Air 13" (M2)', 'MacBook Air 13" (M1)', 'MacBook Pro 13"'],
  'Apple (iPad)': ['iPad Pro 11"', 'iPad Pro 12.9"', 'iPad Air 5', 'iPad 10e génération', 'iPad Mini 6'],
  Samsung: ['Galaxy S24 Ultra', 'Galaxy S24', 'Galaxy S23', 'Galaxy A55', 'Galaxy A35', 'Galaxy A15', 'Galaxy Note 20 Ultra', 'Galaxy S21 FE'],
  Tecno: ['Camon 30 Pro', 'Camon 20', 'Spark 20 Pro', 'Spark 10', 'Pova 6 Pro', 'Phantom X2'],
  Infinix: ['Note 40 Pro', 'Note 30', 'Hot 40 Pro', 'Hot 30', 'Zero 30', 'Smart 8'],
  HP: ['EliteBook 840 G8', 'ProBook 450 G8', 'Pavilion 15', 'Envy 13', 'Victus 16'],
  Dell: ['Latitude 5420', 'Latitude 7490', 'XPS 13', 'XPS 15', 'Inspiron 15 3000', 'OptiPlex 7080'],
  Lenovo: ['ThinkPad T14', 'ThinkPad X1 Carbon', 'IdeaPad 3', 'Legion 5', 'ThinkBook 15'],
  'Sony (PlayStation)': ['PlayStation 5 (Standard)', 'PlayStation 5 Digital', 'PlayStation 4 Pro', 'PlayStation 4 Slim'],
  'Microsoft (Xbox)': ['Xbox Series X', 'Xbox Series S', 'Xbox One X', 'Xbox One S'],
  Nintendo: ['Nintendo Switch OLED', 'Nintendo Switch Standard', 'Nintendo Switch Lite'],
};

function generateDossierReference(): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  const seg = (len: number) =>
    Array.from({ length: len }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
  return `REF-${seg(4)}-${seg(4)}-${seg(4)}`;
}

export const DeviceIntakeModal: React.FC<DeviceIntakeModalProps> = ({
  isOpen,
  onClose,
  onSave,
  initialData,
}) => {
  const [reference, setReference] = useState<string>(() => initialData?.reference || generateDossierReference());
  const [clientNom, setClientNom] = useState<string>(initialData?.clientNom || '');
  const [clientTelephone, setClientTelephone] = useState<string>(initialData?.clientTelephone || '');
  const [isDepotGroupe, setIsDepotGroupe] = useState<boolean>(initialData?.isDepotGroupe || false);
  const [categorie, setCategorie] = useState<string>(initialData?.categorie || 'Smartphone');
  const [marque, setMarque] = useState<string>(initialData?.marque || '');
  const [modele, setModele] = useState<string>(initialData?.modele || '');
  const [numeroSerieIMEI, setNumeroSerieIMEI] = useState<string>(initialData?.numeroSerieIMEI || '');
  const [codePinSchema, setCodePinSchema] = useState<string>(initialData?.codePinSchema || '');
  const [etatEsthetique, setEtatEsthetique] = useState<string>(initialData?.etatEsthetique || '');
  const [accessoires, setAccessoires] = useState<string>(initialData?.accessoires || '');
  const [panneConstatee, setPanneConstatee] = useState<string>(initialData?.panneConstatee || '');

  // Photos
  const [photoFaceAvant, setPhotoFaceAvant] = useState<string | null>(initialData?.photoFaceAvant || null);
  const [photoDosTranche, setPhotoDosTranche] = useState<string | null>(initialData?.photoDosTranche || null);
  const [photoPanneDetail, setPhotoPanneDetail] = useState<string | null>(initialData?.photoPanneDetail || null);

  // Suggestions clients
  const [knownClients, setKnownClients] = useState<{ nom: string; telephone: string }[]>([]);
  const [showClientDropdown, setShowClientDropdown] = useState<boolean>(false);
  const [showNewClientForm, setShowNewClientForm] = useState<boolean>(false);

  // Erreurs de validation
  const [errors, setErrors] = useState<Record<string, string>>({});

  // Charger les clients récents depuis SQLite ou élèves
  useEffect(() => {
    if (!isOpen) return;
    const loadClients = async () => {
      try {
        const users = await LocalDatabaseService.getUsers();
        const clientsList: { nom: string; telephone: string }[] = [];
        if (users && users.length > 0) {
          users.forEach(u => {
            if (u.nom) clientsList.push({ nom: u.nom, telephone: u.telephone || '' });
          });
        }
        // Ajouter quelques suggestions par défaut si vide
        if (clientsList.length === 0) {
          clientsList.push(
            { nom: 'Zelda Tech Clientèle', telephone: '+243 81 000 0001' },
            { nom: 'Cabinet Juridique Maître Kabila', telephone: '+243 99 876 5432' },
            { nom: 'Entreprise Horizon SARL', telephone: '+243 82 123 4567' }
          );
        }
        setKnownClients(clientsList);
      } catch (e) {
        console.warn('Erreur chargement clients:', e);
      }
    };
    loadClients();
  }, [isOpen]);

  // Génération de référence au montage si nouveau
  useEffect(() => {
    if (isOpen && !initialData?.reference) {
      setReference(generateDossierReference());
    }
  }, [isOpen, initialData]);

  // Suggestions de marques et modèles dynamiques
  const brandSuggestions = useMemo(() => {
    return BRANDS_BY_CATEGORY[categorie] || [];
  }, [categorie]);

  const modelSuggestions = useMemo(() => {
    return POPULAR_MODELS[marque] || [];
  }, [marque]);

  const CurrentCatIcon = useMemo(() => {
    return CATEGORIES_EQUIPEMENT.find(c => c.id === categorie)?.icon || Smartphone;
  }, [categorie]);

  if (!isOpen) return null;

  const validate = (): boolean => {
    const errs: Record<string, string> = {};
    if (!clientNom.trim()) {
      errs.clientNom = 'Veuillez renseigner le nom du propriétaire ou client.';
    }
    if (!marque.trim()) {
      errs.marque = 'La marque est obligatoire (ex: Apple, Samsung, Dell, HP).';
    }
    if (!modele.trim()) {
      errs.modele = 'Le modèle est obligatoire (ex: iPhone 13, Galaxy S22).';
    }
    if (!panneConstatee.trim()) {
      errs.panneConstatee = 'Décrivez le problème constaté ou déclaré pour orienter le diagnostic.';
    }
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) {
      showToast(
        'Champs obligatoires manquants',
        'Veuillez compléter les informations indispensables marquées d\'un astérisque rouge.',
        'warning'
      );
      return;
    }

    const payload: DeviceIntakeData = {
      id: initialData?.id || `dev_${Date.now()}`,
      reference,
      dateDepot: initialData?.dateDepot || new Date().toISOString(),
      clientNom: clientNom.trim(),
      clientTelephone: clientTelephone.trim(),
      isDepotGroupe,
      categorie,
      marque: marque.trim(),
      modele: modele.trim(),
      numeroSerieIMEI: numeroSerieIMEI.trim(),
      codePinSchema: codePinSchema.trim(),
      etatEsthetique: etatEsthetique.trim(),
      accessoires: accessoires.trim(),
      panneConstatee: panneConstatee.trim(),
      photoFaceAvant,
      photoDosTranche,
      photoPanneDetail,
      statut: initialData?.statut || 'ATELIER',
    };

    if (onSave) {
      onSave(payload);
    }

    showToast(
      'Appareil enregistré avec succès',
      `Dossier ${reference} pris en charge en atelier.`,
      'success'
    );

    onClose();
  };

  const filteredClients = knownClients.filter(c =>
    c.nom.toLowerCase().includes(clientNom.toLowerCase())
  );

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/60 backdrop-blur-xs overflow-y-auto animate-fade-in">
      <div
        className="w-full max-w-4xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 shadow-2xl rounded-none my-auto flex flex-col max-h-[94vh] overflow-hidden"
        onClick={(e) => {
          e.stopPropagation();
          setShowClientDropdown(false);
        }}
      >
        {/* ── EN-TÊTE MODALE CONFORME À LA RÉFÉRENCE ── */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between bg-slate-50/70 dark:bg-slate-800/60 shrink-0">
          <div>
            <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
              Prise en Charge d'un Nouvel Appareil
            </h2>
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mt-0.5">
              Dossier Référence : <span className="font-mono text-teal-600 dark:text-teal-400 font-bold">{reference}</span>
            </p>

            {/* Badges d'état sous le titre */}
            <div className="flex items-center gap-2 mt-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-none text-xs font-bold border border-teal-500/50 bg-teal-500/10 text-teal-700 dark:text-teal-300">
                <CurrentCatIcon className="w-3.5 h-3.5" />
                {categorie}
              </span>
              <span className="inline-flex items-center px-2 py-0.5 rounded-none text-xs font-mono font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700">
                {reference}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-none text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-500/10 transition-colors cursor-pointer"
            title="Fermer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* ── CONTENU DÉFILANT DU FORMULAIRE ── */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* SECTION 1: PROPRIÉTAIRE DE L'ÉQUIPEMENT */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <FormLabel label="Propriétaire de l'équipement" required />
              <button
                type="button"
                onClick={() => setShowNewClientForm(!showNewClientForm)}
                className="text-xs font-bold text-teal-700 dark:text-teal-300 border border-teal-400/80 bg-teal-50/50 dark:bg-teal-950/20 hover:bg-teal-100/60 dark:hover:bg-teal-900/40 px-3 py-1 rounded-none transition-colors cursor-pointer flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Nouveau Client</span>
              </button>
            </div>

            {/* Champ de recherche Client avec dropdown */}
            <div className="relative">
              <div className="relative w-full">
                <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none">
                  <User className="w-4 h-4" />
                </div>
                <input
                  type="text"
                  placeholder="Rechercher ou sélectionner un client..."
                  value={clientNom}
                  onFocus={() => setShowClientDropdown(true)}
                  onChange={(e) => {
                    setClientNom(e.target.value);
                    setShowClientDropdown(true);
                  }}
                  className={`w-full h-10.5 pl-10 pr-10 text-sm font-medium rounded-none border transition-colors outline-none
                  bg-slate-50/80 dark:bg-slate-900/60 text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500
                  ${errors.clientNom ? 'border-rose-500 focus:border-rose-600 ring-1 ring-rose-500' : 'border-slate-300 dark:border-slate-700 focus:border-teal-500 dark:focus:border-teal-400 focus:ring-1 focus:ring-teal-500'}`}
                />
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setShowClientDropdown(!showClientDropdown);
                  }}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                >
                  <ChevronDown className="w-4 h-4" />
                </button>
              </div>

              {errors.clientNom && (
                <p className="mt-1 text-xs font-semibold text-rose-500">{errors.clientNom}</p>
              )}

              {/* Menu déroulant de sélection rapide de client */}
              {showClientDropdown && (
                <div
                  className="absolute left-0 right-0 top-full mt-1 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 shadow-lg z-30 max-h-48 overflow-y-auto"
                  onClick={(e) => e.stopPropagation()}
                >
                  {filteredClients.length > 0 ? (
                    filteredClients.map((c, i) => (
                      <div
                        key={i}
                        onClick={() => {
                          setClientNom(c.nom);
                          setClientTelephone(c.telephone);
                          setShowClientDropdown(false);
                        }}
                        className="px-3.5 py-2.5 hover:bg-teal-50 dark:hover:bg-slate-700 cursor-pointer border-b border-slate-100 dark:border-slate-700/50 flex items-center justify-between"
                      >
                        <span className="text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-200">{c.nom}</span>
                        {c.telephone && (
                          <span className="text-xs font-mono text-slate-500 dark:text-slate-400">{c.telephone}</span>
                        )}
                      </div>
                    ))
                  ) : (
                    <div className="p-3 text-xs text-slate-500 text-center">
                      Aucun client trouvé pour « {clientNom} ». Saisie libre acceptée.
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Formulaire Nouveau Client étendu si requis */}
            {showNewClientForm && (
              <div className="p-3 bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-2 animate-fade-in">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-300">Coordonnées du nouveau client :</span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <ModernInput
                    placeholder="Téléphone / WhatsApp..."
                    value={clientTelephone}
                    onChange={(e) => setClientTelephone(e.target.value)}
                  />
                  <div className="flex items-center text-xs text-slate-500">
                    Ce numéro sera utilisé pour l'envoi de SMS / WhatsApp à la fin de la réparation.
                  </div>
                </div>
              </div>
            )}

            {/* Toggle Dépôt groupé avec icône Layers et toggle à droite */}
            <div className="pt-0.5">
              <ModernToggle
                checked={isDepotGroupe}
                onChange={setIsDepotGroupe}
                icon={Layers}
                label="Dépôt groupé — le client dépose plusieurs appareils"
              />
            </div>
          </div>

          {/* SECTION 2: CATÉGORIE D'ÉQUIPEMENT */}
          <div className="space-y-3 pt-3 border-t border-slate-200 dark:border-slate-800">
            <FormLabel label="Catégorie d'équipement" required />
            <SegmentedCards
              items={CATEGORIES_EQUIPEMENT}
              selectedId={categorie}
              onSelect={(cat) => {
                setCategorie(cat);
                setMarque('');
                setModele('');
              }}
            />

            {/* Grille 4 colonnes fidèle à la référence : Marque, Modèle, N° Série, Code PIN */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2">
              <div>
                <FormLabel label="Marque" required />
                <input
                  list="brand-options"
                  placeholder="Saisissez ou sélectionnez une marque"
                  value={marque}
                  onChange={(e) => {
                    setMarque(e.target.value);
                    setModele('');
                  }}
                  className={`w-full h-10.5 px-3.5 text-sm font-medium rounded-none border transition-colors outline-none
                  bg-slate-50/80 dark:bg-slate-900/60 text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500
                  ${errors.marque ? 'border-rose-500 focus:border-rose-600 ring-1 ring-rose-500' : 'border-slate-300 dark:border-slate-700 focus:border-teal-500 dark:focus:border-teal-400 focus:ring-1 focus:ring-teal-500'}`}
                />
                <datalist id="brand-options">
                  {brandSuggestions.map((b) => (
                    <option key={b} value={b} />
                  ))}
                </datalist>
                {errors.marque && (
                  <p className="mt-1 text-xs font-semibold text-rose-500">{errors.marque}</p>
                )}
              </div>

              <div>
                <FormLabel label="Modèle exact" required />
                <input
                  list="model-options"
                  placeholder={marque ? "Sélectionnez ou saisissez le modèle" : "Sélectionnez d'abord une marque"}
                  value={modele}
                  onChange={(e) => setModele(e.target.value)}
                  className={`w-full h-10.5 px-3.5 text-sm font-medium rounded-none border transition-colors outline-none
                  bg-slate-50/80 dark:bg-slate-900/60 text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500
                  ${errors.modele ? 'border-rose-500 focus:border-rose-600 ring-1 ring-rose-500' : 'border-slate-300 dark:border-slate-700 focus:border-teal-500 dark:focus:border-teal-400 focus:ring-1 focus:ring-teal-500'}`}
                />
                <datalist id="model-options">
                  {modelSuggestions.map((m) => (
                    <option key={m} value={m} />
                  ))}
                </datalist>
                {errors.modele && (
                  <p className="mt-1 text-xs font-semibold text-rose-500">{errors.modele}</p>
                )}
              </div>

              <div>
                <FormLabel label="Numéro de Série / IMEI" />
                <ModernInput
                  placeholder="S/N ou IMEI à 15 chiffres"
                  value={numeroSerieIMEI}
                  onChange={(e) => setNumeroSerieIMEI(e.target.value)}
                />
              </div>

              <div>
                <FormLabel label="Code PIN / Schéma (tests)" />
                <ModernInput
                  placeholder="ex: 123456 ou Schéma en L"
                  value={codePinSchema}
                  onChange={(e) => setCodePinSchema(e.target.value)}
                />
              </div>
            </div>

            {/* Grille 2 colonnes : État esthétique & Accessoires */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div>
                <FormLabel label="État esthétique initial à l'entrée" />
                <ModernInput
                  placeholder="ex: Micro-rayures sur coque, vitre intacte..."
                  value={etatEsthetique}
                  onChange={(e) => setEtatEsthetique(e.target.value)}
                />
              </div>

              <div>
                <FormLabel label="Accessoires déposés avec l'appareil" />
                <ModernInput
                  placeholder="ex: Chargeur secteur, Housse, Sans carte SIM..."
                  value={accessoires}
                  onChange={(e) => setAccessoires(e.target.value)}
                />
              </div>
            </div>

            {/* Pleine largeur : Panne constatée */}
            <div className="pt-1">
              <FormLabel label="Panne constatée / Problème déclaré par le client" required />
              <ModernTextarea
                rows={3}
                placeholder="Décrivez précisément les symptômes constatés (ex: L'écran ne s'allume plus après une chute, le tactile répond de façon aléatoire, connecteur de charge instable...)"
                value={panneConstatee}
                onChange={(e) => setPanneConstatee(e.target.value)}
                error={errors.panneConstatee}
              />
            </div>
          </div>

          {/* SECTION 3: PHOTOS DE PRISE EN CHARGE */}
          <div className="space-y-3 pt-3 border-t border-slate-200 dark:border-slate-800">
            <div>
              <FormLabel label="PHOTOS DE PRISE EN CHARGE" />
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400 -mt-1 mb-2.5">
                Preuve de l'état initial — disque ou caméra du téléphone, par emplacement.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <PhotoUploadZone
                title="Photo Face Avant"
                imageUri={photoFaceAvant}
                onImageChange={setPhotoFaceAvant}
              />
              <PhotoUploadZone
                title="Photo Dos & Tranche"
                imageUri={photoDosTranche}
                onImageChange={setPhotoDosTranche}
              />
              <PhotoUploadZone
                title="Photo Panne / Détail"
                imageUri={photoPanneDetail}
                onImageChange={setPhotoPanneDetail}
              />
            </div>
          </div>

          {/* ── PIED DE PAGE ACTIONS FIDÈLE À LA RÉFÉRENCE ── */}
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="h-10 px-5 text-sm font-semibold rounded-none border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700/60 transition-colors cursor-pointer"
            >
              Annuler
            </button>

            <button
              type="submit"
              className="h-10 px-6 text-sm font-bold rounded-none bg-teal-600 hover:bg-teal-700 active:bg-teal-800 text-white flex items-center gap-2 shadow-sm transition-colors cursor-pointer"
            >
              <Check className="w-4 h-4 stroke-[2.5]" />
              <span>Enregistrer l'appareil en atelier</span>
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
};

export default DeviceIntakeModal;
