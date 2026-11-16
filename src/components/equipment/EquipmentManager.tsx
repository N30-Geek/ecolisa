import React, { useState, useEffect, useMemo } from 'react';
import {
  Smartphone,
  Laptop,
  Monitor,
  Tablet,
  Gamepad2,
  Headphones,
  HelpCircle,
  Plus,
  Search,
  Filter,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Wrench,
  Package,
  Printer,
  Trash2,
  Calendar,
  User,
  Phone,
  FileText,
  Camera,
  Layers,
  ArrowRight,
  ExternalLink,
} from 'lucide-react';
import { DeviceIntakeModal, DeviceIntakeData } from './DeviceIntakeModal';
import { showToast } from '../common/ToastNotification';
import { LocalDatabaseService } from '../../services/localDatabase';

/* =========================================================================
   GESTIONNAIRE DU PARC D'ÉQUIPEMENTS & ATELIER DE RÉPARATION
   Interface moderne, humanisée, adaptée aux résolutions multiples.
   ========================================================================= */

const STORAGE_KEY = 'ecolisa_equipment_records';

const MOCK_INITIAL_DEVICES: DeviceIntakeData[] = [
  {
    id: 'dev_1',
    reference: 'REF-YAWZ-MLGN-JUN8',
    dateDepot: new Date(Date.now() - 3600000 * 24 * 2).toISOString(),
    clientNom: 'Kabamba Mukendi Jean',
    clientTelephone: '+243 81 234 5678',
    isDepotGroupe: false,
    categorie: 'Smartphone',
    marque: 'Samsung',
    modele: 'Galaxy S21 Ultra',
    numeroSerieIMEI: '354892019485721',
    codePinSchema: '1234',
    etatEsthetique: 'Micro-rayures sur coque arrière, écran intact',
    accessoires: 'Chargeur 25W, câble USB-C d\'origine',
    panneConstatee: 'Le téléphone redémarre en boucle après mise à jour. Connecteur de charge légèrement lâche.',
    statut: 'DIAGNOSTIC',
  },
  {
    id: 'dev_2',
    reference: 'REF-HP94-DK32-L7X1',
    dateDepot: new Date(Date.now() - 3600000 * 24 * 4).toISOString(),
    clientNom: 'Secrétariat Général Collège',
    clientTelephone: '+243 99 876 5432',
    isDepotGroupe: true,
    categorie: 'PC Portable',
    marque: 'HP',
    modele: 'ProBook 450 G8',
    numeroSerieIMEI: 'CND12498TY',
    codePinSchema: 'admin2026',
    etatEsthetique: 'Charnière gauche un peu dure, coque propre',
    accessoires: 'Bloc alimentation secteur 65W, sacoche',
    panneConstatee: 'Remplacement du ventilateur CPU défectueux et nettoyage pâte thermique.',
    statut: 'EN_ATTENTE_PIECE',
  },
  {
    id: 'dev_3',
    reference: 'REF-TAB8-PL99-Q2M4',
    dateDepot: new Date(Date.now() - 3600000 * 12).toISOString(),
    clientNom: 'Mbuyi Kalonji Chantal',
    clientTelephone: '+243 85 432 1098',
    isDepotGroupe: false,
    categorie: 'Tablette',
    marque: 'Apple',
    modele: 'iPad 9e Génération',
    numeroSerieIMEI: 'DMPG8294N9HP',
    codePinSchema: 'Schéma en Z',
    etatEsthetique: 'Vitre tactile fissurée coin supérieur droit',
    accessoires: 'Étui de protection antichoc bleu',
    panneConstatee: 'Vitre tactile cassée après chute, LCD fonctionnel sans taches.',
    statut: 'ATELIER',
  },
];

export const EquipmentManager: React.FC = () => {
  const [devices, setDevices] = useState<DeviceIntakeData[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) return JSON.parse(saved);
    } catch {}
    return MOCK_INITIAL_DEVICES;
  });

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedDeviceForEdit, setSelectedDeviceForEdit] = useState<DeviceIntakeData | undefined>(undefined);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState('TOUS');
  const [selectedStatusFilter, setSelectedStatusFilter] = useState('TOUS');

  // Sauvegarde persistante locale
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(devices));
    } catch {}
  }, [devices]);

  // Statistiques d'atelier
  const stats = useMemo(() => {
    const total = devices.length;
    const atelier = devices.filter((d) => d.statut === 'ATELIER').length;
    const diagnostic = devices.filter((d) => d.statut === 'DIAGNOSTIC').length;
    const pieces = devices.filter((d) => d.statut === 'EN_ATTENTE_PIECE').length;
    const termines = devices.filter((d) => d.statut === 'TERMINE').length;
    const restitues = devices.filter((d) => d.statut === 'RESTITUE').length;
    return { total, atelier, diagnostic, pieces, termines, restitues };
  }, [devices]);

  // Liste filtrée
  const filteredDevices = useMemo(() => {
    return devices.filter((d) => {
      if (selectedCategoryFilter !== 'TOUS' && d.categorie !== selectedCategoryFilter) return false;
      if (selectedStatusFilter !== 'TOUS' && d.statut !== selectedStatusFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          d.reference.toLowerCase().includes(q) ||
          d.clientNom.toLowerCase().includes(q) ||
          d.marque.toLowerCase().includes(q) ||
          d.modele.toLowerCase().includes(q) ||
          d.numeroSerieIMEI.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [devices, selectedCategoryFilter, selectedStatusFilter, searchQuery]);

  const handleSaveDevice = (data: DeviceIntakeData) => {
    setDevices((prev) => {
      const idx = prev.findIndex((d) => d.id === data.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = data;
        return copy;
      }
      return [data, ...prev];
    });
  };

  const handleDeleteDevice = (id: string, refName: string) => {
    if (window.confirm(`Confirmez-vous la suppression du dossier ${refName} ? Cette action est définitive.`)) {
      setDevices((prev) => prev.filter((d) => d.id !== id));
      showToast(
        'Dossier supprimé',
        `Le dossier ${refName} a été retiré.`,
        'info'
      );
    }
  };

  const handleStatusChange = (id: string, newStatut: DeviceIntakeData['statut']) => {
    setDevices((prev) =>
      prev.map((d) => (d.id === id ? { ...d, statut: newStatut } : d))
    );
    showToast(
      'Statut actualisé',
      `Appareil passé au statut : ${newStatut}`,
      'success'
    );
  };

  const getStatusBadge = (statut: DeviceIntakeData['statut']) => {
    switch (statut) {
      case 'ATELIER':
        return { label: 'En Atelier', color: 'bg-amber-500/10 text-amber-600 border-amber-500/30' };
      case 'DIAGNOSTIC':
        return { label: 'En Diagnostic', color: 'bg-indigo-500/10 text-indigo-600 border-indigo-500/30' };
      case 'EN_ATTENTE_PIECE':
        return { label: 'Attente Pièces', color: 'bg-rose-500/10 text-rose-600 border-rose-500/30' };
      case 'TERMINE':
        return { label: 'Prêt / Réparé', color: 'bg-teal-500/10 text-teal-600 border-teal-500/30' };
      case 'RESTITUE':
        return { label: 'Restitué au Client', color: 'bg-slate-500/10 text-slate-600 border-slate-500/30' };
      default:
        return { label: statut, color: 'bg-slate-500/10 text-slate-600 border-slate-500/30' };
    }
  };

  const getCategoryIcon = (cat: string) => {
    switch (cat) {
      case 'Smartphone': return Smartphone;
      case 'PC Portable': return Laptop;
      case 'PC Tour / Fixe': return Monitor;
      case 'Tablette': return Tablet;
      case 'Console de Jeu': return Gamepad2;
      case 'Audio / Hi-Fi': return Headphones;
      default: return HelpCircle;
    }
  };

  return (
    <div className="space-y-5 animate-fade-in pb-12">
      {/* ── EN-TÊTE PRINCIPAL DE LA SECTION ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 bg-[var(--bg-surface)] border border-[var(--border)] rounded-none">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="w-2.5 h-2.5 bg-teal-500 rounded-none shrink-0" />
            <span className="text-xs font-bold uppercase tracking-wider text-teal-600 dark:text-teal-400">
              Module Atelier & Ressources
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            Prise en Charge & Maintenance des Équipements
          </h1>
          <p className="text-xs sm:text-sm font-medium text-[var(--text-muted)] mt-0.5">
            Suivi des dépôts, constats d'état des lieux, diagnostics de pannes et restitution du matériel.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setSelectedDeviceForEdit(undefined);
            setIsModalOpen(true);
          }}
          className="h-11 px-5 rounded-none bg-teal-600 hover:bg-teal-700 active:bg-teal-800 text-white font-bold text-sm flex items-center justify-center gap-2.5 shadow-xs transition-colors cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Prendre en charge un appareil</span>
        </button>
      </div>

      {/* ── BARRE DE STATISTIQUES ATELIER (KPIs) ── */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <div className="p-4 bg-[var(--bg-surface)] border border-[var(--border)] rounded-none">
          <span className="text-xs font-bold text-[var(--text-muted)] uppercase tracking-wider block">
            Total en Atelier
          </span>
          <div className="text-2xl font-black text-[var(--text-primary)] mt-1">
            {stats.total}
          </div>
          <span className="text-[11px] font-medium text-slate-500 mt-0.5 block">
            Dossiers enregistrés
          </span>
        </div>

        <div className="p-4 bg-[var(--bg-surface)] border border-[var(--border)] rounded-none">
          <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400 uppercase tracking-wider block">
            En Diagnostic
          </span>
          <div className="text-2xl font-black text-indigo-600 dark:text-indigo-400 mt-1">
            {stats.diagnostic}
          </div>
          <span className="text-[11px] font-medium text-slate-500 mt-0.5 block">
            Tests techniques en cours
          </span>
        </div>

        <div className="p-4 bg-[var(--bg-surface)] border border-[var(--border)] rounded-none">
          <span className="text-xs font-bold text-rose-600 dark:text-rose-400 uppercase tracking-wider block">
            Attente Pièces
          </span>
          <div className="text-2xl font-black text-rose-600 dark:text-rose-400 mt-1">
            {stats.pieces}
          </div>
          <span className="text-[11px] font-medium text-slate-500 mt-0.5 block">
            Composants commandés
          </span>
        </div>

        <div className="p-4 bg-[var(--bg-surface)] border border-[var(--border)] rounded-none">
          <span className="text-xs font-bold text-teal-600 dark:text-teal-400 uppercase tracking-wider block">
            Prêts / Réparés
          </span>
          <div className="text-2xl font-black text-teal-600 dark:text-teal-400 mt-1">
            {stats.termines}
          </div>
          <span className="text-[11px] font-medium text-slate-500 mt-0.5 block">
            À restituer au client
          </span>
        </div>

        <div className="p-4 bg-[var(--bg-surface)] border border-[var(--border)] rounded-none col-span-2 sm:col-span-1">
          <span className="text-xs font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider block">
            Restitués
          </span>
          <div className="text-2xl font-black text-slate-600 dark:text-slate-400 mt-1">
            {stats.restitues}
          </div>
          <span className="text-[11px] font-medium text-slate-500 mt-0.5 block">
            Dossiers clôturés
          </span>
        </div>
      </div>

      {/* ── BARRE D'OUTILS : RECHERCHE & FILTRES ── */}
      <div className="p-4 bg-[var(--bg-surface)] border border-[var(--border)] rounded-none flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        {/* Champ de recherche */}
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            type="text"
            placeholder="Rechercher par référence, client, marque, modèle ou IMEI..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full h-10 pl-10 pr-3.5 text-sm font-medium rounded-none border border-[var(--border-strong)] bg-[var(--bg-base)] text-[var(--text-primary)] placeholder-[var(--text-muted)] outline-none focus:border-teal-500"
          />
        </div>

        {/* Filtre Catégorie */}
        <div className="flex items-center gap-2 overflow-x-auto">
          {['TOUS', 'Smartphone', 'PC Portable', 'Tablette'].map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategoryFilter(cat)}
              className={`h-9 px-3 rounded-none text-xs font-bold transition-colors cursor-pointer border whitespace-nowrap ${
                selectedCategoryFilter === cat
                  ? 'border-teal-500 bg-teal-500/10 text-teal-600 dark:text-teal-400'
                  : 'border-[var(--border)] bg-[var(--bg-base)] text-[var(--text-secondary)] hover:border-slate-400'
              }`}
            >
              {cat === 'TOUS' ? 'Toutes Catégories' : cat}
            </button>
          ))}
        </div>
      </div>

      {/* ── LISTE DES DOSSIERS D'APPAREILS ── */}
      {filteredDevices.length === 0 ? (
        <div className="p-12 text-center bg-[var(--bg-surface)] border border-[var(--border)] rounded-none">
          <div className="w-16 h-16 mx-auto mb-4 bg-teal-500/10 text-teal-600 flex items-center justify-center border border-teal-500/20">
            <Smartphone className="w-8 h-8" />
          </div>
          <h3 className="text-lg font-bold text-[var(--text-primary)] mb-1">
            Aucun appareil trouvé
          </h3>
          <p className="text-sm font-medium text-[var(--text-muted)] max-w-md mx-auto mb-5">
            {searchQuery
              ? 'Aucun dossier ne correspond à votre recherche actuelle. Essayez d\'autres termes ou réinitialisez les filtres.'
              : 'Aucun appareil n\'est actuellement enregistré en atelier. Cliquez sur le bouton ci-dessous pour créer votre première fiche de prise en charge.'}
          </p>
          <button
            type="button"
            onClick={() => {
              setSelectedDeviceForEdit(undefined);
              setIsModalOpen(true);
            }}
            className="h-10 px-5 rounded-none bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs inline-flex items-center gap-2 cursor-pointer transition-colors shadow-xs"
          >
            <Plus className="w-4 h-4" />
            <span>Enregistrer un appareil</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredDevices.map((d) => {
            const CatIcon = getCategoryIcon(d.categorie);
            const statusInfo = getStatusBadge(d.statut);
            return (
              <div
                key={d.id}
                className="bg-[var(--bg-surface)] border border-[var(--border-strong)] p-5 rounded-none hover:border-teal-500/50 transition-colors flex flex-col justify-between shadow-xs relative group"
              >
                <div>
                  {/* Ligne 1 : Badges et Référence */}
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <span className="font-mono text-xs font-bold text-teal-600 dark:text-teal-400 bg-teal-500/10 px-2.5 py-0.5 border border-teal-500/30">
                      {d.reference}
                    </span>

                    <span className={`text-xs font-bold px-2 py-0.5 border rounded-none ${statusInfo.color}`}>
                      {statusInfo.label}
                    </span>
                  </div>

                  {/* Ligne 2 : Titre de l'appareil & Catégorie */}
                  <div className="flex items-start gap-3 mb-3">
                    <div className="w-10 h-10 rounded-none bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center shrink-0 text-teal-600 dark:text-teal-400">
                      <CatIcon className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <h4 className="text-base font-bold text-[var(--text-primary)] truncate">
                        {d.marque} {d.modele}
                      </h4>
                      <p className="text-xs font-semibold text-[var(--text-muted)] truncate">
                        {d.categorie} {d.numeroSerieIMEI ? `· S/N: ${d.numeroSerieIMEI}` : ''}
                      </p>
                    </div>
                  </div>

                  {/* Ligne 3 : Client / Propriétaire */}
                  <div className="p-2.5 bg-[var(--bg-base)] border border-[var(--border)] mb-3 text-xs space-y-1">
                    <div className="flex items-center gap-2 text-[var(--text-primary)] font-semibold">
                      <User className="w-3.5 h-3.5 text-teal-500 shrink-0" />
                      <span className="truncate">{d.clientNom}</span>
                    </div>
                    {d.clientTelephone && (
                      <div className="flex items-center gap-2 text-[var(--text-muted)] font-medium">
                        <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span>{d.clientTelephone}</span>
                      </div>
                    )}
                  </div>

                  {/* Ligne 4 : Panne constatée */}
                  <div className="mb-3">
                    <span className="text-[11px] font-bold text-[var(--text-muted)] uppercase tracking-wide block mb-0.5">
                      Symptômes déclarés :
                    </span>
                    <p className="text-xs font-medium text-[var(--text-secondary)] line-clamp-2 leading-relaxed">
                      {d.panneConstatee}
                    </p>
                  </div>

                  {/* Ligne 5 : Accessoires & État */}
                  {(d.accessoires || d.etatEsthetique) && (
                    <div className="text-[11px] text-[var(--text-muted)] pt-2 border-t border-[var(--border)] space-y-0.5">
                      {d.etatEsthetique && (
                        <p className="truncate">
                          <strong className="text-[var(--text-secondary)]">État :</strong> {d.etatEsthetique}
                        </p>
                      )}
                      {d.accessoires && (
                        <p className="truncate">
                          <strong className="text-[var(--text-secondary)]">Accessoires :</strong> {d.accessoires}
                        </p>
                      )}
                    </div>
                  )}
                </div>

                {/* ── Actions du bas de carte ── */}
                <div className="pt-3 mt-3 border-t border-[var(--border)] flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1">
                    {/* Changer Statut Rapide */}
                    <select
                      value={d.statut}
                      onChange={(e) => handleStatusChange(d.id, e.target.value as DeviceIntakeData['statut'])}
                      className="h-8 px-2 text-xs font-semibold rounded-none border border-[var(--border)] bg-[var(--bg-base)] text-[var(--text-primary)] outline-none cursor-pointer"
                    >
                      <option value="ATELIER">Atelier</option>
                      <option value="DIAGNOSTIC">Diagnostic</option>
                      <option value="EN_ATTENTE_PIECE">Attente Pièces</option>
                      <option value="TERMINE">Prêt / Réparé</option>
                      <option value="RESTITUE">Restitué</option>
                    </select>

                    <button
                      type="button"
                      onClick={() => {
                        window.print();
                      }}
                      className="h-8 px-2.5 rounded-none border border-[var(--border)] hover:bg-[var(--bg-elevated)] text-[var(--text-secondary)] text-xs font-semibold flex items-center gap-1 cursor-pointer transition-colors"
                      title="Imprimer la fiche de prise en charge"
                    >
                      <Printer className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedDeviceForEdit(d);
                        setIsModalOpen(true);
                      }}
                      className="h-8 px-3 rounded-none border border-teal-500/40 bg-teal-500/10 text-teal-600 dark:text-teal-400 hover:bg-teal-500/20 text-xs font-bold cursor-pointer transition-colors"
                    >
                      Modifier
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDeleteDevice(d.id, d.reference)}
                      className="h-8 w-8 rounded-none border border-rose-300 dark:border-rose-900/40 text-rose-500 hover:bg-rose-500/10 flex items-center justify-center cursor-pointer transition-colors"
                      title="Supprimer ce dossier"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ── MODALE DE PRISE EN CHARGE ── */}
      <DeviceIntakeModal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setSelectedDeviceForEdit(undefined);
        }}
        onSave={handleSaveDevice}
        initialData={selectedDeviceForEdit}
      />
    </div>
  );
};

export default EquipmentManager;
