/**
 * ECOLISA LocalDatabaseService — MOTEUR DE STOCKAGE SQLITE EXCLUSIF
 * ─────────────────────────────────────────────────────────────────────────────
 * En production (Electron), toutes les données métier sont persistées
 * EXCLUSIVEMENT dans la base SQLite locale via IPC (better-sqlite3).
 * Aucun `localStorage` JavaScript n'est utilisé pour stocker des données métier.
 */

import {
  Eleve,
  ClasseScolaire,
  Discipline,
  FactureEleve,
  TransactionPaiement,
  OperationCaisse,
  TypeFraisScolaire,
  CompteComptable,
  JournalComptable,
  EcritureComptable,
  BudgetPrevisionnel,
  NoteFraisProfessionnel,
  HistoriqueEnvoiFacture,
  DocumentScolaire,
  MembrePersonnel,
  FichePaie,
  LicenceOffline,
  StatutSynchro,
  RôleSystème,
  AnneeScolaireConfig,
  UserAccount,
  RolePermissions,
  Cote,
  EpreuveScolaire,
  Presence,
  SchoolEvent,
  ScheduleSlot,
  HoraireCreneau,
  SalleConfig,
  AuditLogEntry,
  ParentTuteur,
  LigneFacture,
  BackupEntry,
  BackupConfig,
  AppSettings,
  CongePersonnel,
  DeliberationSession,
  VisitePedagogiqueEPST,
  ArticleInventaireScolaire,
} from '../types';
import { isFeeTypeApplicable } from '../utils/feeFilters';
import { convertCurrency, roundMoney } from '../utils/currency';
import { getInvoicePaid, getInvoiceStatus, getInvoiceTotal, round2 } from '../utils/financeCalculations';
import { getNextUnpaidDueTranche, getTranchesForFee } from '../utils/feeTranches';
import { normalizeAccessCycle, normalizeRole, expandMaternellePrimaireScope, canAccessMaternelleAndPrimaire, canEditPersonalInfo, canManageCashExpense } from '../utils/permissions';
import { OFFICIAL_EPST_COURSES } from '../data/referentielEpstData';
import { normalizeOptionCode, getStudentOption, hydrateCustomOptionLabels } from '../utils/options';

export type DepenseCaisse = OperationCaisse;

const uuid = () => {
  if (typeof window !== 'undefined' && (window as any).crypto?.randomUUID) {
    return (window as any).crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
};

export interface UserSession {
  id: string;
  email: string;
  nom: string;
  role: RôleSystème;
  token: string;
  pinCode?: string;
  telephone?: string;
  /** Cycle de travail sélectionné lors de la connexion (Maternelle/Primaire/Secondaire). */
  cycle?: string;
  /** Cycles assignés au compte (contexte enrichi du personnel lié). */
  cyclesAssignes?: string[];
  classesAssignees?: string[];
  sallesAssignees?: string[];
}

const CYCLE_LABELS: Record<string, string> = {
  MATERNELLE: 'Maternelle',
  PRIMAIRE: 'Primaire',
  SECONDAIRE_CTEB: 'Secondaire / CTEB',
  HUMANITES: 'Humanités',
};

// ─────────────────────────────────────────────────────────────────────────────
//  Acces a l'API Electron IPC SQLite
// ─────────────────────────────────────────────────────────────────────────────
const api = () => (window as any).electronAPI as Record<string, (...args: any[]) => Promise<any>> | undefined;
const isElectron = () => !!(window as any).electronAPI?.isElectron;

let syncingInvoices = false;
let lastInvoiceSyncAt = 0;
let schoolYearsCache: { data: AnneeScolaireConfig[]; ts: number } | null = null;
const SCHOOL_YEARS_CACHE_TTL_MS = 2500;
const INVOICE_SYNC_COOLDOWN_MS = 20000;

export function invalidateSchoolYearsCache() {
  schoolYearsCache = null;
}

export function invalidateInvoiceSyncCooldown() {
  lastInvoiceSyncAt = 0;
}

export function emitDataChanged(entity: string) {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('ecolisa:data-changed', { detail: { entity, at: Date.now() } }));
  }
}

// ─────────────────────────────────────────────────────────────────────────────
//  MOTEUR SQLITE VIRTUELE EN MÉMOIRE (pour mode Web Preview hors Electron)
//  Aucune utilisation de localStorage pour les collections métier.
// ─────────────────────────────────────────────────────────────────────────────
const memoryDb: Record<string, any[]> = {
  schoolYears: [],
  epreuves: [],
  classes: [],
  eleves: [],
  invoices: [],
  payments: [],
  expenses: [],
  feeTypes: [],
  cashOperations: [],
  comptes: [],
  journaux: [],
  ecritures: [],
  staff: [],
  cotes: [],
  presences: [],
  schoolEvents: [],
  schedules: [],
  scheduleTimeSlots: [],
  subjects: [],
  users: [],
  salles: [],
  auditLog: [],
  parents: [],
  fichesPaie: [],
  budgets: [],
  staffExpenseNotes: [],
  invoiceSendingHistory: [],
  staffLeaves: [],
  deliberations: [],
  pedagogicalVisits: [],
  schoolInventory: [],
};

const loadFallbackStorage = (key: string): any[] => {
  // En Electron, le localStorage n'est jamais utilisé comme source de données.
  // La base SQLite est l'unique source de vérité. Seul le mode Web Preview
  // (hors Electron) utilise localStorage comme fallback.
  if (typeof window === 'undefined' || isElectron()) return [];
  try {
    const raw = localStorage.getItem('ecolisa_db_' + key);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
};

const saveFallbackStorage = (key: string, data: any[]) => {
  if (typeof window === 'undefined' || isElectron()) return;
  try {
    localStorage.setItem('ecolisa_db_' + key, JSON.stringify(data));
  } catch {}
};

const memGet = <T>(key: string): T[] => {
  if (!memoryDb[key] || memoryDb[key].length === 0) {
    memoryDb[key] = loadFallbackStorage(key);
  }
  return (memoryDb[key] as T[]) || [];
};

const memAdd = <T extends { id: string }>(key: string, item: T): T => {
  if (!memoryDb[key] || memoryDb[key].length === 0) {
    memoryDb[key] = loadFallbackStorage(key);
  }
  const idx = memoryDb[key].findIndex((i) => i.id === item.id);
  if (idx === -1) memoryDb[key].push(item);
  else memoryDb[key][idx] = item;
  saveFallbackStorage(key, memoryDb[key]);
  return item;
};

const memUpdate = <T extends { id: string }>(key: string, id: string, updates: Partial<T>): T | null => {
  if (!memoryDb[key] || memoryDb[key].length === 0) {
    memoryDb[key] = loadFallbackStorage(key);
  }
  const idx = memoryDb[key].findIndex((i) => i.id === id);
  if (idx === -1) return null;
  memoryDb[key][idx] = { ...memoryDb[key][idx], ...updates };
  saveFallbackStorage(key, memoryDb[key]);
  return memoryDb[key][idx];
};

const memDelete = (key: string, id: string): void => {
  if (!memoryDb[key] || memoryDb[key].length === 0) {
    memoryDb[key] = loadFallbackStorage(key);
  }
  memoryDb[key] = memoryDb[key].filter((i) => i.id !== id);
  saveFallbackStorage(key, memoryDb[key]);
};

const memFilter = <T>(items: T[], filters?: Record<string, any>): T[] => {
  if (!filters) return items;
  return items.filter((item: any) => {
    for (const [k, v] of Object.entries(filters)) {
      if (v === undefined || v === null) continue;
      if (item[k] !== v) return false;
    }
    return true;
  });
};

const safeElectronCall = async <T>(call: (() => any) | undefined, fallbackKey?: string): Promise<T> => {
  if (isElectron() && call) {
    try {
      const res = await call();
      if (res !== undefined && res !== null) {
        if (fallbackKey && Array.isArray(res)) {
          memoryDb[fallbackKey] = res;
          saveFallbackStorage(fallbackKey, res);
        }
        return res as T;
      }
    } catch (e) {
      console.warn('[DB SQLite] Échec IPC Electron :', e);
    }
  }

  if (fallbackKey) {
    if (!memoryDb[fallbackKey] || memoryDb[fallbackKey].length === 0) {
      memoryDb[fallbackKey] = loadFallbackStorage(fallbackKey);
    }
    return (memoryDb[fallbackKey] || []) as unknown as T;
  }
  return null as unknown as T;
};

// ─────────────────────────────────────────────────────────────────────────────
//  PERMISSIONS PAR ROLE
// ─────────────────────────────────────────────────────────────────────────────
const PERMISSIONS_MAP: Record<string, RolePermissions> = {
  PROMOTEUR_ADMIN: {
    role: 'PROMOTEUR_ADMIN' as RôleSystème,
    label: 'Promoteur & Administrateur Général',
    description: "Accès sans restriction à l'ensemble du logiciel, finances, personnel et paramètres système. Vue multi-établissements.",
    allowedTabs: ['dashboard','students','apprenants','classes','subjects','years','teachers','schedule','grades','examens','invoices','payroll','expenses','fees','cash','accounting','reports','analytics','discipline','hr','leaves','infirmerie','cantine','ressources','transport','library','documents','messages','license','settings','users','audit'],
    canEditConfig: true, canManageUsers: true, canManageFinance: true, canManagePedagogy: true, canEnterGrades: true
  },
  PREFET_DIRECTEUR: {
    role: 'PREFET_DIRECTEUR' as RôleSystème,
    label: 'Préfet des Études',
    description: 'Pilotage pédagogique, rapports officiels, suivi des élèves, effectifs et personnel. Valide les emplois du temps et les bulletins.',
    allowedTabs: ['dashboard','students','apprenants','classes','subjects','years','teachers','schedule','grades','examens','discipline','hr','leaves','infirmerie','cantine','transport','library','documents','messages','invoices'],
    canEditConfig: false, canManageUsers: false, canManageFinance: false, canManagePedagogy: true, canEnterGrades: true
  },
  DIRECTEUR_ECOLE: {
    role: 'DIRECTEUR_ECOLE' as RôleSystème,
    label: 'Directeur d’école (Primaire / Maternelle)',
    description: 'Pilotage pédagogique et administratif du cycle maternelle / primaire.',
    allowedTabs: ['dashboard','students','apprenants','classes','subjects','years','teachers','schedule','grades','examens','discipline','hr','leaves','infirmerie','cantine','transport','library','documents','messages','invoices'],
    canEditConfig: false, canManageUsers: false, canManageFinance: false, canManagePedagogy: true, canEnterGrades: true
  },
  DIRECTEUR_ETUDES: {
    role: 'DIRECTEUR_ETUDES' as RôleSystème,
    label: 'Directeur des Études (DE)',
    description: "Gestion des programmes, grille d'horaires, cotes, bulletins et examens. Supervise les enseignants pédagogiquement.",
    allowedTabs: ['dashboard','students','apprenants','classes','subjects','years','schedule','grades','examens','documents'],
    canEditConfig: false, canManageUsers: false, canManageFinance: false, canManagePedagogy: true, canEnterGrades: true
  },
  DIRECTEUR_DISCIPLINE: {
    role: 'DIRECTEUR_DISCIPLINE' as RôleSystème,
    label: 'Directeur de Discipline (DD)',
    description: 'Registre de discipline, suivi du comportement, autorisations de sortie et gestion des absences et retenues.',
    allowedTabs: ['dashboard','students','discipline','schedule','documents'],
    canEditConfig: false, canManageUsers: false, canManageFinance: false, canManagePedagogy: false, canEnterGrades: false
  },
  COMPTABLE: {
    role: 'COMPTABLE' as RôleSystème,
    label: 'Comptable Intendant Général',
    description: 'Gestion complète de la caisse, encaissements, facturation, paie du personnel, dépenses et états financiers.',
    allowedTabs: ['dashboard','invoices','payroll','expenses','fees','cash','accounting','reports','analytics','documents','students','apprenants'],
    canEditConfig: false, canManageUsers: false, canManageFinance: true, canManagePedagogy: false, canEnterGrades: false
  },
  SECRETAIRE: {
    role: 'SECRETAIRE' as RôleSystème,
    label: 'Secrétariat & Inscriptions',
    description: "Gestion des inscriptions et réinscriptions, constitution des dossiers élèves, production de documents administratifs (attestations, certificats). Enregistrement des paiements et génération des reçus.",
    allowedTabs: ['dashboard','students','apprenants','classes','years','invoices','cash','documents'],
    canEditConfig: false, canManageUsers: false, canManageFinance: false, canManagePedagogy: false, canEnterGrades: false
  },
  INTENDANT: {
    role: 'INTENDANT' as RôleSystème,
    label: 'Intendant Financier',
    description: "Opérateur caisse : enregistre les paiements de frais scolaires, génère les reçus et gère les remises et échéanciers. Accès limité aux finances sans modification des types de frais.",
    allowedTabs: ['dashboard','invoices','cash','students','apprenants','documents'],
    canEditConfig: false, canManageUsers: false, canManageFinance: false, canManagePedagogy: false, canEnterGrades: false
  },
  CENSEUR: {
    role: 'CENSEUR' as RôleSystème,
    label: 'Censeur des Études',
    description: "Assiste le Préfet dans le suivi pédagogique des enseignants et la supervision des programmes et du journal de classe.",
    allowedTabs: ['dashboard','students','apprenants','classes','subjects','schedule','grades','examens','discipline','documents'],
    canEditConfig: false, canManageUsers: false, canManageFinance: false, canManagePedagogy: true, canEnterGrades: false
  },
  TITULAIRE: {
    role: 'TITULAIRE' as RôleSystème,
    label: 'Enseignant Titulaire de Classe',
    description: "Saisie des cotes de sa promotion, présences, journal de classe et préparation des bulletins de sa classe.",
    allowedTabs: ['dashboard','students','grades','schedule','classes'],
    canEditConfig: false, canManageUsers: false, canManageFinance: false, canManagePedagogy: false, canEnterGrades: true
  },
  ENSEIGNANT: {
    role: 'ENSEIGNANT' as RôleSystème,
    label: 'Enseignant / Professeur de Cours',
    description: "Saisie des notes d'interrogations et d'examens pour ses matières attribuées. Consultation de l'emploi du temps et des présences.",
    allowedTabs: ['dashboard','grades','schedule'],
    canEditConfig: false, canManageUsers: false, canManageFinance: false, canManagePedagogy: false, canEnterGrades: true
  },
  PARENT_ELEVE: {
    role: 'PARENT_ELEVE' as RôleSystème,
    label: 'Espace Parent & Tuteur',
    description: 'Consultation du bulletin numérique, suivi des paiements de scolarité et communications de la direction.',
    allowedTabs: ['dashboard','grades','invoices'],
    canEditConfig: false, canManageUsers: false, canManageFinance: false, canManagePedagogy: false, canEnterGrades: false
  }
};


// ─────────────────────────────────────────────────────────────────────────────
//  SERVICE PRINCIPAL SQLITE EXCLUSIF
// ─────────────────────────────────────────────────────────────────────────────
export class LocalDatabaseService {
  private static _currentUser: UserSession | null = null;

  private static async getRawStaff(): Promise<MembrePersonnel[]> {
    return safeElectronCall<MembrePersonnel[]>(() => api()?.getStaff(), 'staff');
  }

  /**
   * Détermine les cycles normalisés d'un membre du personnel en combinant :
   * - cyclesAssignes (normalisés)
   * - cyclePrincipal (si cyclesAssignes vide ou invalide)
   * - classes/salles/titularisation (déduction via la table classes)
   */
  public static resolveStaffCycles(staff: MembrePersonnel, classes: ClasseScolaire[] = []): string[] {
    const fromList = (staff.cyclesAssignes || [])
      .map(normalizeAccessCycle)
      .filter(Boolean);

    const fromPrincipal = staff.cyclePrincipal
      ? [normalizeAccessCycle(staff.cyclePrincipal)].filter(Boolean)
      : [];

    const explicit = fromList.length ? fromList : fromPrincipal;

    const assignmentValues = new Set(
      [
        ...(staff.classesAssignees || []),
        ...(staff.classesTitularisees || []),
        ...(staff.sallesAssignees || []),
        staff.classeTitulaireId,
        staff.salleUniqueId,
      ]
        .filter(Boolean)
        .map((value) => String(value).toLowerCase().trim())
    );

    const inferred = classes
      .filter((classe) =>
        assignmentValues.has(classe.id.toLowerCase()) ||
        assignmentValues.has(classe.nom.toLowerCase().trim()) ||
        (!!classe.salle && assignmentValues.has(classe.salle.toLowerCase().trim()))
      )
      .map((classe) => normalizeAccessCycle(classe.cycleId || classe.cycleCode || classe.nom))
      .filter(Boolean);

    const resolved = new Set([...explicit, ...inferred]);

    // Déduction par fonction / rôle / titre si rien d'autre n'est explicite
    if (resolved.size === 0) {
      const text = `${staff.role || ''} ${staff.titreOfficiel || ''} ${staff.qualification || ''}`.toLowerCase();
      if (text.includes('matern') || text.includes('jardin')) resolved.add('MATERNELLE');
      else if (text.includes('primair') || text.includes('instituteur')) resolved.add('PRIMAIRE');
      else if (text.includes('prefet') || text.includes('second') || text.includes('cteb') || text.includes('humanit') || text.includes('professeur') || text.includes('censeur')) resolved.add('SECONDAIRE');
    }

    return Array.from(resolved);
  }

  /**
   * Fait correspondre un utilisateur connecté avec son dossier personnel RH.
   */
  private static matchStaffForUser(user: UserSession | null, staffList: MembrePersonnel[]): MembrePersonnel | undefined {
    if (!user) return undefined;
    const emailLower = (user.email || '').toLowerCase().trim();
    const nameLower = (user.nom || '').toLowerCase().trim();
    return staffList.find((s) => {
      if (s.email && s.email.toLowerCase().trim() === emailLower) return true;
      if (s.id === user.id || `usr_${s.id}` === user.id) return true;
      const staffFullName = `${s.prenom || ''} ${s.nom || ''}`.toLowerCase().trim();
      if (staffFullName && staffFullName === nameLower) return true;
      return false;
    });
  }

  /**
   * Retourne le ou les cycles de périmètre de l'utilisateur connecté.
   * - Promoteur/Admin -> null (accès global).
   * - Préfet des études & cadres secondaire -> strictement ['SECONDAIRE'].
   * - Directeur d'école primaire -> strictement ['PRIMAIRE'].
   * - Directrice / responsable maternelle -> strictement ['MATERNELLE'].
   * - Enseignants / Titulaires -> cycles déduits de leurs affectations.
   */
  public static async getCurrentUserCycleScope(classes: ClasseScolaire[] = []): Promise<string[] | null> {
    const user = this.getCurrentUser();
    if (!user || user.role === 'PROMOTEUR_ADMIN') return null;

    // 1. Cadres de direction du Secondaire (Préfet des études, DE, Censeur, DD) -> strictement SECONDAIRE
    if (
      user.role === 'PREFET_DIRECTEUR' ||
      user.role === 'DIRECTEUR_ETUDES' ||
      user.role === 'CENSEUR' ||
      user.role === 'DIRECTEUR_DISCIPLINE'
    ) {
      return ['SECONDAIRE'];
    }

    // 2. Directeur d'école / Directrice maternelle (JAMAIS accès au Secondaire)
    if (user.role === 'DIRECTEUR_ECOLE') {
      const userCycleNorm = user.cycle ? normalizeAccessCycle(user.cycle) : '';
      const emailLower = (user.email || '').toLowerCase();
      const nomLower = (user.nom || '').toLowerCase();
      const isMaternelle =
        userCycleNorm === 'MATERNELLE' ||
        (user.cyclesAssignes || []).some(c => normalizeAccessCycle(c) === 'MATERNELLE') ||
        emailLower.includes('maternelle') ||
        nomLower.includes('maternelle');

      if (isMaternelle) {
        return ['MATERNELLE'];
      }
      return ['PRIMAIRE'];
    }

    let scope: string[] = [];
    if (user.cycle) {
      const norm = normalizeAccessCycle(user.cycle);
      if (norm) scope = [norm];
    } else if (user.cyclesAssignes?.length) {
      scope = user.cyclesAssignes.map(normalizeAccessCycle).filter(Boolean);
    } else {
      const staff = this.matchStaffForUser(user, await this.getRawStaff());
      if (staff) {
        scope = this.resolveStaffCycles(staff, classes);
      }
    }

    return scope.length > 0 ? scope : [];
  }

  public static async verifyAdminPassword(inputPassword: string): Promise<boolean> {
    const clean = inputPassword.trim();
    const user = this.getCurrentUser();
    if (!clean || !user || user.role !== 'PROMOTEUR_ADMIN') return false;
    const verified = await this.verifyCredentials(user.email || user.id, clean);
    return verified?.role === 'PROMOTEUR_ADMIN';
  }

  public static async init(): Promise<void> {
    // 1. Purger toutes les clés de données métier historiques du localStorage
    try {
      const keysToRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith('ecolisa_') && !k.startsWith('ecolisa_config_') && k !== 'ecolisa_theme') {
          keysToRemove.push(k);
        }
      }
      keysToRemove.forEach(k => localStorage.removeItem(k));
      if (keysToRemove.length > 0) {
        console.log(`[DB SQLite] Purge effectuee de ${keysToRemove.length} anciennes cles localStorage.`);
      }
    } catch (e) {}

    // 2. Initialiser les structures mémoire vides (mode Web hors Electron uniquement)
    if (!isElectron()) {
      this.seedMemoryStore();
    }

    // 3. Restaurer la session depuis SQLite si Electron disponible et migrer fontScale si nécessaire
    if (isElectron()) {
      try {
        const sess = await api()!.getCurrentSession();
        if (sess) this._currentUser = sess;

        const cfg = await api()!.getConfig('app_settings');
        if (cfg && cfg.themeConfig && (cfg.themeConfig.fontScale === 'small' || !cfg.themeConfig.fontScale)) {
          cfg.themeConfig.fontScale = 'auto';
          await api()!.setConfig('app_settings', cfg);
        }
      } catch (e) {
        console.warn('[DB SQLite] Erreur de restauration de la session :', e);
      }
    }
  }

  public static seedMemoryStore(): void {
    console.log('[ECOLISA] Base propre initialisée — aucune donnée de démonstration.');

    // Base 100% vide — toutes les collections initialisées à zéro
    memoryDb.schoolYears = [];
    memoryDb.classes = [];
    memoryDb.salles = [];
    memoryDb.subjects = [];
    memoryDb.staff = [];
    memoryDb.eleves = [];
    memoryDb.invoices = [];
    memoryDb.payments = [];
    memoryDb.cotes = [];
    memoryDb.presences = [];
    memoryDb.expenses = [];
    memoryDb.schedules = [];
    memoryDb.scheduleTimeSlots = [];
    console.log('[ECOLISA] [OK] Base de données initialisée à propre (0 élève, 0 enseignant, 0 classes).');
  }

  public static async resetDatabase(): Promise<void> {
    if (isElectron()) {
      await api()?.setCurrentSession(null);
      await api()?.deleteConfig('onboarding_completed');
      await api()?.deleteConfig('school_config');
    }
    localStorage.removeItem('ecolisa_theme');
    this._currentUser = null;
  }

  // ── CONFIG (onboarding, school_config) ────────────────────────────────────
  public static async getConfig(key: string): Promise<any> {
    if (isElectron()) {
      try {
        return await api()?.getConfig(key);
      } catch (e) {
        console.warn(`[DB SQLite] Erreur getConfig (${key}) :`, e);
        return null;
      }
    }
    try {
      const raw = localStorage.getItem(`ecolisa_config_${key}`);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  public static async setConfig(key: string, value: any, strict = false): Promise<void> {
    if (isElectron()) {
      try {
        const saved = await api()?.setConfig(key, value);
        if (strict && saved !== true) throw new Error('Enregistrement indisponible.');
      } catch (e) {
        if (strict) throw e;
        console.warn(`[DB SQLite] Erreur setConfig (${key}) :`, e);
      }
      return;
    }
    try {
      localStorage.setItem(`ecolisa_config_${key}`, JSON.stringify(value));
    } catch (e) {
      if (strict) throw e;
      console.warn(`[DB Web] Erreur setConfig (${key}) :`, e);
    }
  }

  // ── SAUVEGARDES LOCALES (ELECTRON) ────────────────────────────────────────
  public static async getDbPath(): Promise<string> {
    return safeElectronCall<string>(() => api()?.getDbPath?.()) || '';
  }

  public static async listBackups(): Promise<BackupEntry[]> {
    return safeElectronCall<BackupEntry[]>(() => api()?.listBackups?.(), 'backups') || [];
  }

  public static async createBackup(
    type: 'MANUAL' | 'AUTO' | 'ON_EXIT' = 'MANUAL',
    compress = false
  ): Promise<BackupEntry | null> {
    return safeElectronCall<BackupEntry | null>(() => api()?.createBackup?.(type, compress)) || null;
  }

  public static async restoreBackup(backupId: string): Promise<boolean> {
    return safeElectronCall<boolean>(() => api()?.restoreBackup?.(backupId)) || false;
  }

  public static async deleteBackup(backupId: string): Promise<boolean> {
    return safeElectronCall<boolean>(() => api()?.deleteBackup?.(backupId)) || false;
  }

  public static async selectBackupDirectory(): Promise<{ canceled: boolean; path?: string }> {
    return (await safeElectronCall<{ canceled: boolean; path?: string }>(() => api()?.selectBackupDir?.())) || { canceled: true };
  }

  public static async getBackupDirectory(): Promise<string> {
    return (await safeElectronCall<string>(() => api()?.getBackupDir?.())) || '';
  }

  public static async setBackupDirectory(dir: string | null): Promise<{ success: boolean; path: string }> {
    return (await safeElectronCall<{ success: boolean; path: string }>(() => api()?.setBackupDir?.(dir))) || { success: false, path: '' };
  }

  public static async openBackupDirectory(): Promise<boolean> {
    const res = await safeElectronCall<{ success: boolean }>(() => api()?.openBackupFolder?.());
    return !!res?.success;
  }

  public static async cleanupOldBackups(maxBackups: number): Promise<void> {
    const all = await this.listBackups();
    if (all.length <= maxBackups) return;
    const excess = all.length - maxBackups;
    const byAgeAsc = [...all].sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1));
    const autoQueue = byAgeAsc.filter((e) => e.type === 'AUTO');
    const manualQueue = byAgeAsc.filter((e) => e.type === 'MANUAL');
    const otherQueue = byAgeAsc.filter((e) => e.type !== 'AUTO' && e.type !== 'MANUAL');
    const toDelete: string[] = [];
    let remaining = excess;
    for (const queue of [autoQueue, manualQueue, otherQueue]) {
      for (const e of queue) {
        if (remaining <= 0) break;
        toDelete.push(e.id);
        remaining--;
      }
    }
    await Promise.all(toDelete.map((id) => this.deleteBackup(id)));
  }

  public static async maybeAutoBackup(): Promise<BackupEntry | null> {
    const appSettings = await this.getConfig('app_settings');
    const cfg: BackupConfig | undefined = appSettings?.backupConfig;
    if (!cfg?.autoBackup) return null;

    const interval = cfg.autoBackupIntervalMinutes || 60;
    const last = cfg.lastAutoBackup ? new Date(cfg.lastAutoBackup).getTime() : 0;
    const now = Date.now();
    if (last && now - last < interval * 60 * 1000) return null;

    const backup = await this.createBackup('AUTO', cfg.compressBackups ?? true);
    if (backup) {
      const nextApp: AppSettings = {
        ...appSettings,
        backupConfig: { ...cfg, lastAutoBackup: new Date().toISOString() },
      };
      await this.setConfig('app_settings', nextApp);
      try {
        window.dispatchEvent(new Event('ecolisa:config:change'));
      } catch {}
      if (cfg.maxBackups) {
        await this.cleanupOldBackups(cfg.maxBackups);
      }
    }
    return backup;
  }

  // ── SESSION UTILISATEUR ───────────────────────────────────────────────────
  public static getCurrentUser(): UserSession | null {
    return this._currentUser;
  }

  public static async setCurrentUser(user: UserSession | null): Promise<void> {
    this._currentUser = user;
    if (isElectron()) {
      await api()?.setCurrentSession(user);
    }
  }

  public static async logout(): Promise<void> {
    await this.setCurrentUser(null);
  }

  /**
   * Retourne la liste des noms/id/salles de classes accessibles à l'utilisateur connecté.
   * - Promoteur/Admin -> null (accès global).
   * - Autres rôles -> classes du cycle de la session / cycles assignés.
   * - Enseignant/Titulaire -> ses classes spécifiques, ou toutes les classes du cycle si aucune.
   */
  public static async getCurrentUserAssignedClasses(): Promise<string[] | null> {
    const user = this.getCurrentUser();
    if (!user) return null;

    // Seuls les enseignants et professeurs titulaires ont un périmètre restreint par classes et cours assignés.
    const isTeacher = user.role === 'ENSEIGNANT' || user.role === 'TITULAIRE';
    if (!isTeacher) return null;

    const [classes, staffList, subjects, schedules] = await Promise.all([
      this.getClasses(),
      this.getRawStaff(),
      safeElectronCall<Discipline[]>(() => api()?.getSubjects(), 'subjects').catch(() => []),
      safeElectronCall<ScheduleSlot[]>(() => api()?.getSchedules(), 'schedules').catch(() => []),
    ]);
    const staff = this.matchStaffForUser(user, staffList);

    const assignedSet = new Set<string>();
    const addToken = (val?: string) => {
      if (!val) return;
      const clean = val.trim();
      if (!clean) return;
      assignedSet.add(clean);
      // Si format "Matière (Classe)", extraire la classe entre parenthèses
      const parenMatch = clean.match(/\(([^)]+)\)$/);
      if (parenMatch && parenMatch[1]) {
        assignedSet.add(parenMatch[1].trim());
      }
    };

    (user.classesAssignees || []).forEach(addToken);
    (user.sallesAssignees || []).forEach(addToken);

    if (staff) {
      (staff.classesAssignees || []).forEach(addToken);
      (staff.classesTitularisees || []).forEach(addToken);
      (staff.coursAttribues || []).forEach(addToken);
      if (staff.classeTitulaireId) addToken(staff.classeTitulaireId);
      if (staff.salleUniqueId) addToken(staff.salleUniqueId);

      const staffFullName = `${staff.prenom || ''} ${staff.nom || ''}`.toLowerCase().trim();
      const staffRevName = `${staff.nom || ''} ${staff.prenom || ''}`.toLowerCase().trim();
      const staffLastName = (staff.nom || '').toLowerCase().trim();

      // 1. Classes dont l'enseignant est le Professeur Titulaire
      classes.forEach(classe => {
        const titulaire = (classe.professeurTitulaire || (classe as any).professeur_titulaire || '').toLowerCase().trim();
        if (titulaire && (titulaire.includes(staffFullName) || titulaire.includes(staffRevName) || (staffLastName.length >= 3 && titulaire.includes(staffLastName)))) {
          assignedSet.add(classe.id);
          assignedSet.add(classe.nom);
        }
      });

      // 2. Classes liées aux Cours dont l'enseignant est Titulaire du cours (subjects.enseignantId)
      (subjects || []).forEach(sub => {
        const subTeacherName = (sub.enseignantNom || '').toLowerCase().trim();
        const isMySubject =
          (sub.enseignantId && sub.enseignantId === staff.id) ||
          (subTeacherName && (subTeacherName === staffFullName || subTeacherName === staffRevName || (staffLastName.length >= 3 && subTeacherName.includes(staffLastName))));

        if (isMySubject) {
          if (sub.classeIds && sub.classeIds.length > 0) {
            sub.classeIds.forEach(cid => addToken(cid));
          } else {
            // Rattacher les classes correspondant au cycle/option/niveau de ce cours titularisé
            classes.forEach(cls => {
              const clsCycle = cls.cycleId || cls.cycleCode || '';
              if (sub.cycleCode && clsCycle && sub.cycleCode !== clsCycle) return;
              if (sub.optionCode && sub.optionCode !== 'TRONC_COMMUN' && cls.optionCode && cls.optionCode !== sub.optionCode) return;
              assignedSet.add(cls.id);
              assignedSet.add(cls.nom);
            });
          }
        }
      });

      // 3. Classes où l'enseignant intervient dans l'emploi du temps (schedules)
      (schedules || []).forEach(slot => {
        const slotProfName = (slot.nomProfesseur || '').toLowerCase().trim();
        const isMySlot =
          (slot.professeurId && slot.professeurId === staff.id) ||
          (slotProfName && (slotProfName === staffFullName || slotProfName === staffRevName || (staffLastName.length >= 3 && slotProfName.includes(staffLastName))));
        if (isMySlot) {
          if (slot.classeId) assignedSet.add(slot.classeId);
          if (slot.nomClasse) assignedSet.add(slot.nomClasse);
        }
      });
    }

    // Réconcilier de manière insensible à la casse les identifiants et les noms lisibles de classes
    const lowerTokens = new Set(Array.from(assignedSet).map(t => t.toLowerCase().trim()));
    const finalSet = new Set<string>();
    classes.forEach(classe => {
      const cIdLower = (classe.id || '').toLowerCase().trim();
      const cNomLower = (classe.nom || '').toLowerCase().trim();
      const cSalleLower = (classe.salle || '').toLowerCase().trim();
      if (
        lowerTokens.has(cIdLower) ||
        lowerTokens.has(cNomLower) ||
        (cSalleLower && lowerTokens.has(cSalleLower))
      ) {
        finalSet.add(classe.id);
        finalSet.add(classe.nom);
      }
    });

    return Array.from(finalSet);
  }

  /**
   * Vérifie si un élève est accessible par l'utilisateur connecté.
   */
  public static async isStudentAccessibleForCurrentUser(student: Eleve): Promise<boolean> {
    const assignedClasses = await this.getCurrentUserAssignedClasses();
    if (assignedClasses === null) return true;
    if (assignedClasses.length === 0) return false;

    const studentClass = (student.nomClasse || (student as any).classe || (student as any).salle || '').toLowerCase().trim();
    return assignedClasses.some(c => {
      const cLower = c.toLowerCase().trim();
      return studentClass === cLower || studentClass.includes(cLower) || cLower.includes(studentClass);
    });
  }

  // ── UTILISATEURS (CRUD SQLITE + ENRICHISSEMENT RH) ───────────────────────
  public static async getUsers(): Promise<UserAccount[]> {
    const [rawUsers, staffList, classes] = await Promise.all([
      safeElectronCall<UserAccount[]>(() => api()?.getUsers(), 'users'),
      this.getRawStaff().catch(() => []),
      safeElectronCall<ClasseScolaire[]>(() => api()?.getClasses(), 'classes').catch(() => []),
    ]);

    // Map canonique indexée par ID uniquement (source de vérité : table users)
    const usersById = new Map<string, UserAccount>();

    // 1. Charger UNIQUEMENT les vrais comptes créés dans la table users
    (rawUsers || []).forEach((u) => {
      usersById.set(u.id, {
        ...u,
        role: normalizeRole(u.role),
      });
    });

    // 2. Enrichir les comptes existants avec les photos/avatars et matricules RH correspondants
    usersById.forEach((u, uid) => {
      const normalizeIdentity = (value: string | undefined) => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
      const emailLower = (u.email || '').toLowerCase().trim();
      const userNames = new Set([normalizeIdentity(u.nom), normalizeIdentity(`${u.prenom || ''} ${u.nom || ''}`), normalizeIdentity(`${u.nom || ''} ${u.prenom || ''}`)].filter(Boolean));
      const userPhone = (u.telephone || '').replace(/\D/g, '');
      const staffMatch = (staffList || []).find((s) => {
        const staffNames = [s.nom, `${s.prenom || ''} ${s.nom || ''}`, `${s.nom || ''} ${s.prenom || ''}`, `${s.prenom || ''} ${s.postnom || ''} ${s.nom || ''}`].map(normalizeIdentity).filter(Boolean);
        return (s.id && (s.id === u.id || `usr_${s.id}` === u.id)) ||
          (s.email && emailLower && s.email.toLowerCase().trim() === emailLower) ||
          (!!userPhone && (s.telephone || '').replace(/\D/g, '') === userPhone) ||
          staffNames.some(name => userNames.has(name));
      });

      if (staffMatch) {
        const accountCycles = this.resolveStaffCycles(staffMatch, classes);
        usersById.set(uid, {
          ...u,
          avatarUrl: u.avatarUrl || staffMatch.avatarUrl || staffMatch.photoUrl,
          telephone: u.telephone || staffMatch.telephone || '',
          usernameGenerated: u.usernameGenerated || (staffMatch.matricule ? staffMatch.matricule.toLowerCase() : undefined),
          staffId: staffMatch.id,
          cyclesAssignes: accountCycles,
          classesAssignees: staffMatch.classesAssignees || staffMatch.classesTitularisees || [],
          sallesAssignees: staffMatch.sallesAssignees || (staffMatch.salleUniqueId ? [staffMatch.salleUniqueId] : []),
          optionsAssignees: staffMatch.optionsAssignees || (staffMatch.optionTitulaireCode ? [staffMatch.optionTitulaireCode] : []),
          statut: staffMatch.statut === 'SUSPENDU' ? 'SUSPENDU' : u.statut,
        });
      }
    });

    return Array.from(usersById.values());
  }

  public static async getUserByStaff(staff: { id?: string; email?: string; nom?: string; prenom?: string }): Promise<UserAccount | null> {
    if (!staff) return null;
    const users = await this.getUsers();
    const emailClean = (staff.email || '').toLowerCase().trim();
    const nomClean = (staff.nom || '').toLowerCase().trim();
    const prenomClean = (staff.prenom || '').toLowerCase().trim();

    return users.find((u) =>
      (staff.id && (u.staffId === staff.id || u.id === staff.id || u.id === `usr_${staff.id}`)) ||
      (emailClean && u.email && u.email.toLowerCase().trim() === emailClean) ||
      (nomClean && u.nom && u.nom.toLowerCase().trim() === nomClean &&
       prenomClean && u.prenom && u.prenom.toLowerCase().trim() === prenomClean)
    ) || null;
  }

  public static async getUserByEmail(email: string): Promise<UserAccount | null> {
    if (!email) return null;
    const clean = email.toLowerCase().trim();
    const users = await this.getUsers();
    return users.find((u) =>
      (u.email || '').toLowerCase().trim() === clean ||
      (u.usernameGenerated && u.usernameGenerated.toLowerCase().trim() === clean) ||
      (u.telephone && u.telephone.replace(/[^0-9]/g, '') === clean.replace(/[^0-9]/g, ''))
    ) || null;
  }

  public static async verifyCredentials(identifier: string, password: string): Promise<UserAccount | null> {
    const cleanId = (identifier || '').trim();
    const cleanPwd = (password || '').trim();
    if (!cleanId) return null;

    // 1. Essai IPC natif si Electron disponible
    if (isElectron() && api()?.verifyCredentials) {
      try {
        const u = await api()!.verifyCredentials(cleanId, cleanPwd);
        if (u) {
          const normalizedUser = {
            ...u,
            role: normalizeRole(u.role),
            derniereConnexion: new Date().toISOString(),
          };
          this.addAuditEntry({
            userId: normalizedUser.id,
            userNom: `${normalizedUser.prenom || ''} ${normalizedUser.nom || ''}`.trim() || normalizedUser.email,
            userRole: normalizedUser.role,
            action: 'CONNEXION',
            module: 'SYSTEME',
            entite: 'Session',
            entiteId: normalizedUser.id,
            details: { methode: 'IPC_SQLITE', identifiant: cleanId },
          }).catch(() => {});
          return normalizedUser;
        }
      } catch (e) {
        console.warn('[DB SQLite] verifyCredentials IPC error:', e);
      }
    }

    // 2. Recherche multi-critères dans le registre unifié (Web / fallback)
    const users = await this.getUsers();
    const cleanIdLower = cleanId.toLowerCase();
    const cleanIdDigits = cleanId.replace(/[^0-9]/g, '');

    const matchedUser = users.find((u: any) => {
      if (u.statut === 'SUSPENDU') return false;
      const userEmail = (u.email || '').toLowerCase().trim();
      const userUsername = (u.usernameGenerated || '').toLowerCase().trim();
      const userTelDigits = (u.telephone || '').replace(/[^0-9]/g, '');
      const userFullName = `${u.prenom || ''} ${u.nom || ''}`.toLowerCase().trim();
      const userNom = (u.nom || '').toLowerCase().trim();
      const userId = (u.id || '').toLowerCase().trim();

      if (userEmail === cleanIdLower) return true;
      if (userUsername && userUsername === cleanIdLower) return true;
      if (userId === cleanIdLower) return true;
      if (cleanIdDigits.length >= 6 && userTelDigits.includes(cleanIdDigits)) return true;
      if (userFullName === cleanIdLower || userNom === cleanIdLower) return true;
      return false;
    });

    if (!matchedUser) return null;

    // 3. Vérification sécurisée du mot de passe / code PIN
    const userPass = (matchedUser as any).password || (matchedUser as any).generatedPassword || (matchedUser as any).motDePasse || '';
    const userPin = matchedUser.pinCode || '';

    const isMatch =
      cleanPwd !== '' && (userPass === cleanPwd || userPin === cleanPwd || (userPass === '' && userPin === cleanPwd));

    if (isMatch) {
      const nowIso = new Date().toISOString();
      memUpdate<UserAccount>('users', matchedUser.id, { derniereConnexion: nowIso });
      const normalizedUser = {
        ...matchedUser,
        role: normalizeRole(matchedUser.role),
        derniereConnexion: nowIso,
      };
      this.addAuditEntry({
        userId: normalizedUser.id,
        userNom: `${normalizedUser.prenom || ''} ${normalizedUser.nom || ''}`.trim() || normalizedUser.email,
        userRole: normalizedUser.role,
        action: 'CONNEXION',
        module: 'SYSTEME',
        entite: 'Session',
        entiteId: normalizedUser.id,
        details: { methode: 'WEB_MOBILE_LOCAL', identifiant: cleanId },
      }).catch(() => {});
      return normalizedUser;
    }

    return null;
  }

  public static async addUser(user: UserAccount & { password?: string }): Promise<UserAccount | null> {
    const normalizedRole = normalizeRole(user.role);
    const toSave = { ...user, role: normalizedRole };
    const fromDb = await safeElectronCall<UserAccount | null>(() => api()?.addUser(toSave));
    return memAdd('users', fromDb || toSave);
  }

  public static async updateUser(id: string, updates: Partial<UserAccount & { password?: string }>): Promise<UserAccount | null> {
    const normalizedUpdates = updates.role ? { ...updates, role: normalizeRole(updates.role) } : updates;
    const fromDb = await safeElectronCall<UserAccount | null>(() => api()?.updateUser(id, normalizedUpdates));
    if (fromDb) return memUpdate<UserAccount>('users', id, fromDb);
    return memUpdate<UserAccount>('users', id, normalizedUpdates);
  }

  public static async deleteUser(id: string): Promise<void> {
    await safeElectronCall(() => api()?.deleteUser(id));
    memDelete('users', id);
  }

  public static async authenticateUser(email: string, credential?: string): Promise<UserAccount | null> {
    if (!email) return null;
    return this.verifyCredentials(email, credential || '');
  }

  // ── ANNEES SCOLAIRES (SQLITE EXCLUSIF) ────────────────────────────────────
  public static async getSchoolYears(forceRefresh = false): Promise<AnneeScolaireConfig[]> {
    if (!forceRefresh && schoolYearsCache && Date.now() - schoolYearsCache.ts < SCHOOL_YEARS_CACHE_TTL_MS) {
      return schoolYearsCache.data;
    }
    const raw = await safeElectronCall<AnneeScolaireConfig[]>(() => api()?.getSchoolYears(), 'schoolYears');
    const safeParseArrayProp = (val: any) => {
      if (Array.isArray(val)) return val;
      if (typeof val === 'string') {
        try {
          const p = JSON.parse(val);
          return Array.isArray(p) ? p : [];
        } catch {
          return [];
        }
      }
      return [];
    };
    const parsed = (Array.isArray(raw) ? raw : []).map(y => ({
      ...y,
      cycles: safeParseArrayProp(y.cycles),
      options: safeParseArrayProp(y.options),
      salles: safeParseArrayProp(y.salles),
      semestres: safeParseArrayProp(y.semestres),
      periodes: safeParseArrayProp(y.periodes),
      fraisAnnexes: safeParseArrayProp(y.fraisAnnexes),
    }));
    parsed.forEach(y => hydrateCustomOptionLabels(y.options));
    schoolYearsCache = { data: parsed, ts: Date.now() };
    return parsed;
  }

  public static async addSchoolYear(year: AnneeScolaireConfig): Promise<AnneeScolaireConfig | null> {
    const fromDb = await safeElectronCall<AnneeScolaireConfig | null>(() => api()?.addSchoolYear(year));
    const stored = fromDb || year;
    invalidateSchoolYearsCache();
    emitDataChanged('schoolYears');
    return memAdd('schoolYears', stored);
  }

  public static async updateSchoolYear(id: string, updates: Partial<AnneeScolaireConfig>): Promise<AnneeScolaireConfig | null> {
    const fromDb = await safeElectronCall<AnneeScolaireConfig | null>(() => api()?.updateSchoolYear(id, updates));
    invalidateSchoolYearsCache();
    emitDataChanged('schoolYears');
    if (fromDb) return memUpdate<AnneeScolaireConfig>('schoolYears', id, fromDb);
    return memUpdate<AnneeScolaireConfig>('schoolYears', id, updates);
  }

  public static async deleteSchoolYear(id: string): Promise<void> {
    await safeElectronCall(() => api()?.deleteSchoolYear(id));
    memDelete('schoolYears', id);
    invalidateSchoolYearsCache();
    invalidateInvoiceSyncCooldown();
    emitDataChanged('schoolYears');

    // ── PURGE RELATIONNELLE EN CASCADE DANS SQLITE ──
    const classes = memGet<ClasseScolaire>('classes');
    classes.filter(c => c.schoolYearId === id).forEach(c => memDelete('classes', c.id));

    const eleves = memGet<Eleve>('eleves');
    eleves.filter(e => e.schoolYearId === id || (e as any).anneeScolaireId === id).forEach(e => memDelete('eleves', e.id));

    const invoices = memGet<FactureEleve>('invoices');
    const invoicesToDelete = invoices.filter(inv => inv.anneeScolaireId === id || inv.anneeScolaire === id);
    invoicesToDelete.forEach(inv => memDelete('invoices', inv.id));

    const payments = memGet<TransactionPaiement>('payments');
    payments.filter(p => p.anneeScolaireId === id || invoicesToDelete.some(inv => inv.id === p.invoiceId)).forEach(p => memDelete('payments', p.id));

    const cotes = memGet<Cote>('cotes');
    cotes.filter(c => c.anneeScolaireId === id).forEach(c => memDelete('cotes', c.id));

    const presences = memGet<Presence>('presences');
    presences.filter(p => p.anneeScolaireId === id).forEach(p => memDelete('presences', p.id));
  }

  // ── CLASSES (SQLITE EXCLUSIF) ─────────────────────────────────────────────
  public static async getClasses(yearId?: string): Promise<ClasseScolaire[]> {
    const merged = await safeElectronCall<ClasseScolaire[]>(() => api()?.getClasses(yearId), 'classes');
    const years = await this.getSchoolYears();
    if (years.length === 0) return []; // Aucune année scolaire -> 0 classe

    const validYearIds = new Set(years.map(y => y.id));
    let validMerged = merged.filter(c => !c.schoolYearId || validYearIds.has(c.schoolYearId));

    // Filtrer par le cycle de l'utilisateur connecté (sauf Promoteur/Admin)
    const user = this.getCurrentUser();
    if (user && user.role !== 'PROMOTEUR_ADMIN') {
      const scope = await this.getCurrentUserCycleScope(validMerged);
      if (scope) {
        const cycleSet = new Set(scope);
        validMerged = validMerged.filter(c => cycleSet.has(normalizeAccessCycle(c.cycleId || c.cycleCode || c.nom)));
      }
    }

    return yearId ? memFilter(validMerged, { schoolYearId: yearId }) : validMerged;
  }

  public static async addClass(cls: ClasseScolaire): Promise<ClasseScolaire | null> {
    const fromDb = await safeElectronCall<ClasseScolaire | null>(() => api()?.addClass(cls));
    const stored = fromDb || cls;
    return memAdd('classes', stored);
  }

  public static async updateClass(id: string, updates: Partial<ClasseScolaire>): Promise<ClasseScolaire | null> {
    const fromDb = await safeElectronCall<ClasseScolaire | null>(() => api()?.updateClass(id, updates));
    if (fromDb) return memUpdate<ClasseScolaire>('classes', id, fromDb);
    return memUpdate<ClasseScolaire>('classes', id, updates);
  }

  public static async deleteClass(id: string): Promise<void> {
    await safeElectronCall(() => api()?.deleteClass(id));
    memDelete('classes', id);
  }

  // ── SALLES PHYSIQUES (SQLITE EXCLUSIF) ────────────────────────────────────
  public static async getSalles(cycleCode?: string): Promise<SalleConfig[]> {
    const merged = await safeElectronCall<SalleConfig[]>(() => api()?.getSalles?.(cycleCode), 'salles');
    let result = cycleCode ? memFilter(merged, { cycleCode }) : merged;

    // Filtrer par cycle de l'utilisateur connecté (sauf Promoteur/Admin)
    const user = this.getCurrentUser();
    if (user && user.role !== 'PROMOTEUR_ADMIN') {
      const classes = await this.getClasses();
      const allowedCycles = new Set(classes.map(c => normalizeAccessCycle(c.cycleId || c.cycleCode)).filter(Boolean));
      if (allowedCycles.size > 0) {
        result = result.filter(s => allowedCycles.has(normalizeAccessCycle(s.cycleCode)));
      } else {
        result = [];
      }
    }

    return result;
  }

  public static async addSalle(salle: SalleConfig): Promise<SalleConfig | null> {
    const fromDb = await safeElectronCall<SalleConfig | null>(() => api()?.addSalle?.(salle));
    const stored = fromDb || salle;
    return memAdd('salles', stored);
  }

  public static async updateSalle(id: string, updates: Partial<SalleConfig>): Promise<SalleConfig | null> {
    const fromDb = await safeElectronCall<SalleConfig | null>(() => api()?.updateSalle?.(id, updates));
    if (fromDb) return memUpdate<SalleConfig>('salles', id, fromDb);
    return memUpdate<SalleConfig>('salles', id, updates);
  }

  public static async deleteSalle(id: string): Promise<void> {
    await safeElectronCall(() => api()?.deleteSalle?.(id));
    memDelete('salles', id);
  }

  // ── MATIERES (SQLITE EXCLUSIF) ────────────────────────────────────────────
  public static async getSubjects(): Promise<Discipline[]> {
    let list = await safeElectronCall<Discipline[]>(() => api()?.getSubjects(), 'subjects');
    const hasOfficial = (list || []).some(s => (s as any).cycleCode || (s as any).niveau || (s.code || '').startsWith('epst-'));
    if (!list || list.length === 0 || !hasOfficial) {
      list = await this.seedOfficialEPSTSubjects();
    }

    // Filtrer par cycle utilisateur (sauf Promoteur/Admin)
    const user = this.getCurrentUser();
    if (user && user.role !== 'PROMOTEUR_ADMIN') {
      const classes = await this.getClasses();
      const allowedCycles = new Set(classes.map(c => normalizeAccessCycle(c.cycleId || c.cycleCode)).filter(Boolean));
      if (allowedCycles.size > 0) {
        list = list.filter(s => allowedCycles.has(normalizeAccessCycle(s.cycleCode || s.niveau)));
      } else {
        list = [];
      }
    }

    return list;
  }

  public static async seedOfficialEPSTSubjects(): Promise<Discipline[]> {
    const existing = await safeElectronCall<Discipline[]>(() => api()?.getSubjects(), 'subjects') || [];
    const existingCodes = new Set(existing.map((s) => s.code));

    for (const item of OFFICIAL_EPST_COURSES) {
      if (!existingCodes.has(item.code)) {
        const sub: Discipline = {
          id: `epst-${item.code.toLowerCase()}`,
          code: item.code,
          nom: item.nom,
          categorie: item.categorie,
          maxScore: item.maxScore,
          maxExamen: item.maxExamen,
          maxSemestre: item.maxSemestre,
          maxAnnuel: item.maxAnnuel,
          coefficient: item.coefficient,
          volumeHoraire: item.volumeHoraire,
          cycleCode: item.cycleCode,
          optionCode: item.optionCode || 'TRONC_COMMUN',
          niveau: item.niveau,
          groupeMaternelle: item.groupeMaternelle,
          isOptionMajora: item.isOptionMajora,
          ordre: item.ordre,
        };
        await this.addSubject(sub);
      }
    }
    return safeElectronCall<Discipline[]>(() => api()?.getSubjects(), 'subjects') || [];
  }

  public static async addSubject(s: Discipline): Promise<Discipline | null> {
    const fromDb = await safeElectronCall<Discipline | null>(() => api()?.addSubject(s));
    return memAdd('subjects', fromDb || s);
  }

  public static async updateSubject(id: string, updates: Partial<Discipline>): Promise<Discipline | null> {
    const fromDb = await safeElectronCall<Discipline | null>(() => api()?.updateSubject?.(id, updates));
    if (fromDb) return memUpdate<Discipline>('subjects', id, fromDb);
    return memUpdate<Discipline>('subjects', id, updates);
  }

  public static async deleteSubject(id: string): Promise<void> {
    await safeElectronCall(() => api()?.deleteSubject(id));
    memDelete('subjects', id);
  }

  // ── COTES & EVALUATIONS (SQLITE EXCLUSIF) ─────────────────────────────────
  public static async getGrades(studentId?: string): Promise<any[]> {
    return safeElectronCall<any[]>(() => api()?.getGrades?.(studentId), 'grades');
  }

  public static async addGrade(g: any): Promise<any | null> {
    const fromDb = await safeElectronCall<any | null>(() => api()?.addGrade?.(g));
    return memAdd('grades', fromDb || g);
  }

  public static async saveCotes(cotes: Cote[]): Promise<void> {
    for (const c of cotes) {
      await safeElectronCall(() => api()?.addGrade?.(c));
      memAdd('grades', c);
    }
  }

  // ── ELEVES (SQLITE EXCLUSIF) ──────────────────────────────────────────────
  public static async getEleves(filters?: { classId?: string; schoolYearId?: string }): Promise<Eleve[]> {
    const merged = await safeElectronCall<Eleve[]>(() => api()?.getEleves(filters), 'eleves');
    const normalized = (merged || []).map(e => ({
      ...e,
      optionCode: normalizeOptionCode(e.optionCode || e.optionEPST),
      optionEPST: normalizeOptionCode(e.optionEPST) || e.optionEPST,
    }));
    const years = await this.getSchoolYears();
    const activeYear = years.find(y => y.statut === 'EN_COURS') || years[0];
    const targetYearId = filters?.schoolYearId;

    let result = normalized;
    if (targetYearId && targetYearId !== 'ALL') {
      result = result.filter(e => {
        if (!e.schoolYearId) return true;
        if (e.schoolYearId === targetYearId) return true;
        if (activeYear && (e.schoolYearId === activeYear.nom || e.schoolYearId === activeYear.id)) return true;
        const targetYearConfig = years.find(y => y.id === targetYearId || y.nom === targetYearId);
        if (targetYearConfig && (e.schoolYearId === targetYearConfig.id || e.schoolYearId === targetYearConfig.nom)) return true;
        return false;
      });
    }

    if (filters?.classId) {
      result = result.filter(e => e.classId === filters.classId || e.nomClasse === filters.classId);
    }

    const user = this.getCurrentUser();
    if (user && user.role !== 'PROMOTEUR_ADMIN') {
      // 1. Parent / Élève : accès strictement restreint à son propre dossier élève
      if (user.role === 'PARENT_ELEVE') {
        const parents = await this.getParents();
        const userEmail = (user.email || '').toLowerCase().trim();
        const userPhone = (user.telephone || '').trim();
        const myParent = parents.find(p =>
          p.id === user.id ||
          (userPhone && p.telephone === userPhone) ||
          (userEmail && p.email?.toLowerCase().trim() === userEmail)
        );
        const childIds = new Set<string>(myParent?.enfantsIds || []);
        result = result.filter(student =>
          student.id === user.id ||
          childIds.has(student.id) ||
          (user.email && student.registrationNumber?.toLowerCase() === userEmail)
        );
        return result;
      }

      // 2. Enseignant / Titulaire : restreint à ses classes assignées
      const assignedClasses = await this.getCurrentUserAssignedClasses();
      if (assignedClasses !== null) {
        const normalizedAssignments = new Set(assignedClasses.map(value => value.toLowerCase().trim()));
        result = result.filter(student => {
          const values = [student.classId, student.nomClasse, (student as any).classe, (student as any).salle]
            .filter(Boolean)
            .map(value => String(value).toLowerCase().trim());
          return values.some(value => normalizedAssignments.has(value));
        });
        return result;
      }

      // 3. Direction et encadrement par cycle (Préfet -> Secondaire, Directeur Primaire -> Primaire, etc.)
      const allowedClasses = await this.getClasses();
      const allowedClassIds = new Set(allowedClasses.map(c => c.id.toLowerCase()));
      const allowedClassNames = new Set(allowedClasses.map(c => c.nom.toLowerCase().trim()));
      const scope = await this.getCurrentUserCycleScope(allowedClasses);
      const userCycles = new Set(scope || []);

      result = result.filter(student => {
        const cId = (student.classId || '').toLowerCase().trim();
        const cNom = (student.nomClasse || (student as any).classe || '').toLowerCase().trim();
        if (cId && allowedClassIds.has(cId)) return true;
        if (cNom && allowedClassNames.has(cNom)) return true;
        // Permettre aux directeurs de voir aussi les élèves de leur cycle non encore affectés à une classe
        if (!cId && !cNom && student.cycleCode && userCycles.has(normalizeAccessCycle(student.cycleCode))) return true;
        return false;
      });
    }

    return result;
  }

  public static async addEleve(eleve: Eleve): Promise<Eleve | null> {
    const user = this.getCurrentUser();
    if (user && !canEditPersonalInfo(user.role)) throw new Error('Accès refusé : seuls les chefs d\'établissement peuvent inscrire un élève.');
    const years = await this.getSchoolYears();
    const activeYear = years.find(y => y.statut === 'EN_COURS') || years[0];
    if (activeYear && !eleve.schoolYearId) {
      eleve.schoolYearId = activeYear.id;
    }
    if (!eleve.id) {
      eleve.id = `student_${Date.now()}`;
    }
    const code = normalizeOptionCode(eleve.optionCode || eleve.optionEPST);
    eleve.optionCode = code;
    if (code) eleve.optionEPST = code;
    try {
      const fromDb = await safeElectronCall<Eleve | null>(() => api()?.addEleve(eleve));
      invalidateInvoiceSyncCooldown();
      emitDataChanged('eleves');
      if (!fromDb && isElectron()) {
        console.error('[LocalDatabaseService.addEleve] Échec persistance SQLite :', eleve);
        throw new Error("L'enregistrement de l'élève a échoué en base de données.");
      }
      const stored = fromDb || eleve;
      return memAdd('eleves', stored);
    } catch (err) {
      console.error('[LocalDatabaseService.addEleve] Exception:', err);
      throw err;
    }
  }

  public static async addStudent(eleve: Eleve): Promise<Eleve | null> {
    return this.addEleve(eleve);
  }

  public static async updateEleve(id: string, updates: Partial<Eleve>): Promise<Eleve | null> {
    const user = this.getCurrentUser();
    if (user && !canEditPersonalInfo(user.role)) throw new Error('Accès refusé : seuls les chefs d\'établissement peuvent modifier les informations d\'un élève.');
    if (updates.optionEPST !== undefined || updates.optionCode !== undefined) {
      const code = normalizeOptionCode(updates.optionCode || updates.optionEPST);
      updates.optionCode = code;
      updates.optionEPST = code || updates.optionEPST;
    }
    const fromDb = await safeElectronCall<Eleve | null>(() => api()?.updateEleve(id, updates));
    if (fromDb) return memUpdate<Eleve>('eleves', id, fromDb);
    if (isElectron()) throw new Error("La mise à jour de l'élève en base de données a échoué.");
    return memUpdate<Eleve>('eleves', id, updates);
  }

  public static async updateStudent(id: string, updates: Partial<Eleve>): Promise<Eleve | null> {
    return this.updateEleve(id, updates);
  }

  public static async deleteEleve(id: string): Promise<void> {
    const user = this.getCurrentUser();
    if (user && !canEditPersonalInfo(user.role)) throw new Error('Accès refusé : seuls les chefs d\'établissement peuvent retirer un élève.');
    await safeElectronCall(() => api()?.deleteEleve(id));
    memDelete('eleves', id);
  }

  // ── FINANCES (SQLITE EXCLUSIF) ────────────────────────────────────────────

  private static compteProduitForCategorie(categorie?: string): string {
    if (categorie === 'FRAIS_MINERVAL') return 'cpt_minerval';
    if (categorie === 'FRAIS_INSCRIPTION' || categorie === 'FRAIS_REINSCRIPTION') return 'cpt_inscript';
    if (categorie === 'FRAIS_CONNEXES' || categorie === 'FRAIS_KITS_EQUIPEMENTS') return 'cpt_frais_ks';
    return 'cpt_produit';
  }

  public static async syncStudentInvoices(): Promise<FactureEleve[]> {
    if (syncingInvoices) {
      // Éviter les appels parallèles qui créent des factures en double
      return await safeElectronCall<FactureEleve[]>(() => api()?.getInvoices(), 'invoices');
    }
    syncingInvoices = true;

    try {
      const [eleves, invoices, feeTypes, years, classes] = await Promise.all([
        this.getEleves(),
        safeElectronCall<FactureEleve[]>(() => api()?.getInvoices(), 'invoices'),
        this.getFeeTypes(),
        this.getSchoolYears(),
        this.getClasses(),
      ]);

      const activeYear = years.find(y => y.statut === 'EN_COURS') || years[0];
      const yearId = activeYear?.id || 'default_year';

      // Pré-filtrage des frais automatiques une seule fois (O(F))
      const activeAutoFees = feeTypes.filter(
        ft => ft.actif !== false && (ft.obligatoire !== false || ft.payeALInscription === true)
      );
      if (activeAutoFees.length === 0) {
        lastInvoiceSyncAt = Date.now();
        return invoices;
      }

      // Index O(1) des classes par ID et par nom
      const classById = new Map<string, ClasseScolaire>();
      const classByName = new Map<string, ClasseScolaire>();
      for (const c of classes) {
        if (c?.id) classById.set(c.id, c);
        if (c?.nom) classByName.set(c.nom, c);
      }

      // Index O(1) des factures de l'année active par élève (réduit O(E * I) -> O(E + I))
      const invoicesByStudent = new Map<string, FactureEleve[]>();
      for (const inv of invoices) {
        if (
          inv.anneeScolaireId === yearId ||
          inv.schoolYearId === yearId ||
          (activeYear?.nom && inv.anneeScolaire === activeYear.nom)
        ) {
          const sid = inv.eleveId || inv.studentId;
          if (!sid) continue;
          const bucket = invoicesByStudent.get(sid);
          if (bucket) bucket.push(inv);
          else invoicesByStudent.set(sid, [inv]);
        }
      }

      let createdAny = false;
      for (const eleve of eleves) {
        // Ignorer les élèves non rattachés à l'année active
        if (eleve.schoolYearId && eleve.schoolYearId !== yearId) continue;

        const cls = (eleve.classId ? classById.get(eleve.classId) : undefined)
          || (eleve.nomClasse ? classByName.get(eleve.nomClasse) : undefined);
        const option = getStudentOption(eleve, cls ? [cls] as any : []);

        // Frais automatiques applicables à cet élève
        const autoFees = activeAutoFees.filter(ft => isFeeTypeApplicable(ft, {
          schoolYearId: yearId,
          classId: cls?.id || eleve.classId,
          className: cls?.nom || eleve.nomClasse,
          cycleId: cls?.cycleId,
          option,
          salleId: eleve.salleId,
          regime: eleve.regime,
        }, CYCLE_LABELS));

        if (autoFees.length === 0) continue;

        let studentInvoices = invoicesByStudent.get(eleve.id);
        if (!studentInvoices) {
          studentInvoices = [];
          invoicesByStudent.set(eleve.id, studentInvoices);
        }

        for (const ft of autoFees) {
          // Génère une facture uniquement pour la prochaine tranche dûe
          const next = getNextUnpaidDueTranche(
            ft,
            studentInvoices,
            activeYear?.debut,
            activeYear?.fin,
            new Date(),
            true
          );
          if (!next.tranche || next.alreadyInvoiced) continue;

          const t = next.tranche;
          const line: LigneFacture = {
            id: `l_${uuid()}_${ft.id}_${t.id}`,
            invoiceId: '',
            feeTypeId: ft.id,
            trancheId: t.id,
            nom: t.nom === 'Paiement unique' ? ft.nom : `${ft.nom} — ${t.nom}`,
            montant: t.montant,
            devise: t.devise,
            categorie: ft.categorie,
          };

          const newInv: FactureEleve = {
            id: `inv_${eleve.id}_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
            numeroFacture: `FAC-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
            studentId: eleve.id,
            eleveId: eleve.id,
            nomEleve: `${eleve.prenom} ${eleve.nom}`,
            anneeScolaireId: yearId,
            anneeScolaire: activeYear?.nom || '2025-2026',
            nomClasse: eleve.nomClasse || cls?.nom || 'Non spécifiée',
            statut: 'NON_PAYE',
            devise: t.devise || ft.devise || 'USD',
            montantTotal: line.montant,
            montantPaye: 0,
            dateEcheance: t.dateEcheance || new Date().toISOString().split('T')[0],
            lignes: [line],
          };

          const saved = await this.addInvoice(newInv);
          if (saved) {
            invoices.push(saved);
            studentInvoices.push(saved);
            createdAny = true;
          }
        }
      }

      lastInvoiceSyncAt = Date.now();
      return createdAny
        ? safeElectronCall<FactureEleve[]>(() => api()?.getInvoices(), 'invoices')
        : invoices;
  } finally {
    syncingInvoices = false;
  }
}

  /**
   * Génère des factures pour un type de frais donné, pour tous les élèves de
   * l'année cible auxquels ce frais s'applique. Ignore les élèves qui ont déjà
   * une facture avec ce frais pour l'année.
   */
  public static async generateInvoicesForFeeType(
    feeTypeId: string,
    targetYearId?: string
  ): Promise<{ success: boolean; created: number; skipped: number; error?: string }> {
    try {
      const [feeTypes, eleves, classes, years, allInvoices] = await Promise.all([
        this.getFeeTypes(),
        this.getEleves(),
        this.getClasses(),
        this.getSchoolYears(),
        safeElectronCall<FactureEleve[]>(() => api()?.getInvoices(), 'invoices'),
      ]);

      const activeYear = years.find(y => y.statut === 'EN_COURS') || years[0];
      const yearId = targetYearId || activeYear?.id || 'default_year';
      const yearNom = activeYear?.nom || 'Année scolaire';

      const ft = feeTypes.find(f => f.id === feeTypeId);
      if (!ft) return { success: false, created: 0, skipped: 0, error: 'Type de frais introuvable.' };
      if (ft.actif === false) return { success: false, created: 0, skipped: 0, error: 'Ce frais est inactif.' };

      let created = 0;
      let skipped = 0;

      for (const eleve of eleves) {
        if (eleve.schoolYearId && eleve.schoolYearId !== yearId) {
          skipped++;
          continue;
        }

        const cls = classes.find(c => c.id === eleve.classId || c.nom === eleve.nomClasse);
        const option = getStudentOption(eleve, [cls].filter(Boolean) as any);

        if (!isFeeTypeApplicable(ft, {
          schoolYearId: yearId,
          classId: cls?.id || eleve.classId,
          className: cls?.nom || eleve.nomClasse,
          cycleId: cls?.cycleId,
          option,
          salleId: eleve.salleId,
          regime: eleve.regime,
        }, CYCLE_LABELS)) {
          skipped++;
          continue;
        }

        const studentInvoices = allInvoices.filter(inv =>
          (inv.eleveId === eleve.id || inv.studentId === eleve.id) &&
          (inv.anneeScolaireId === yearId || inv.schoolYearId === yearId || inv.anneeScolaire === yearNom)
        );

        const next = getNextUnpaidDueTranche(
          ft,
          studentInvoices,
          activeYear?.debut,
          activeYear?.fin,
          new Date(),
          true
        );
        if (!next.tranche || next.alreadyInvoiced) {
          skipped++;
          continue;
        }

        const t = next.tranche;
        const lignes: LigneFacture[] = [{
          id: `l_${uuid()}_${ft.id}_${t.id}`,
          invoiceId: '',
          feeTypeId: ft.id,
          trancheId: t.id,
          nom: t.nom === 'Paiement unique' ? ft.nom : `${ft.nom} — ${t.nom}`,
          montant: t.montant,
          devise: t.devise,
          categorie: ft.categorie,
        }];

        const invDevise = t.devise || ft.devise || 'USD';
        const montantTotal = round2(lignes.reduce((a, l) => a + convertCurrency(l.montant || 0, l.devise || invDevise, invDevise), 0));
        const newInv: FactureEleve = {
          id: `inv_${eleve.id}_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
          numeroFacture: `FAC-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          studentId: eleve.id,
          eleveId: eleve.id,
          nomEleve: `${eleve.prenom} ${eleve.nom}`,
          anneeScolaireId: yearId,
          anneeScolaire: yearNom,
          nomClasse: eleve.nomClasse || cls?.nom || 'Non spécifiée',
          statut: 'NON_PAYE',
          devise: t.devise || ft.devise || 'USD',
          montantTotal,
          montantPaye: 0,
          dateEcheance: t.dateEcheance || new Date().toISOString().split('T')[0],
          lignes,
        };

        const saved = await this.addInvoice(newInv);
        if (saved) {
          created++;
          allInvoices.push(saved);
        } else {
          skipped++;
        }
      }

      return { success: true, created, skipped };
    } catch (err: any) {
      console.error('[LocalDatabaseService] generateInvoicesForFeeType :', err);
      return { success: false, created: 0, skipped: 0, error: err.message || 'Erreur inattendue.' };
    }
  }

  public static async getInvoices(yearId?: string): Promise<FactureEleve[]> {
    const years = await this.getSchoolYears();
    if (years.length === 0) return [];

    const targetYearId = yearId;
    // Récupérer toutes les factures : le filtre SQL par school_year_id est parfois
    // inopérant sur les anciennes données (colonne null), on filtre en JS.
    const normalizeInvoices = (list: FactureEleve[]): FactureEleve[] =>
      (Array.isArray(list) ? list : []).map(inv => {
        let lignes = inv.lignes;
        if (typeof lignes === 'string') {
          try { lignes = JSON.parse(lignes); } catch { lignes = []; }
        }
        return {
          ...inv,
          lignes: Array.isArray(lignes) ? lignes : [],
        };
      });

    let rawInvoices = await safeElectronCall<FactureEleve[]>(() => api()?.getInvoices(), 'invoices');
    let invoices: FactureEleve[] = normalizeInvoices(rawInvoices || []);

    const eleves = await this.getEleves();
    const activeYear = years.find(y => y.statut === 'EN_COURS') || years[0];
    const resolvedTargetYear = targetYearId
      ? years.find(y => y.id === targetYearId || y.nom === targetYearId)
      : undefined;
    const isQueryingActiveYear = !targetYearId || resolvedTargetYear?.id === activeYear?.id;

    if (isQueryingActiveYear && !syncingInvoices && Date.now() - lastInvoiceSyncAt > INVOICE_SYNC_COOLDOWN_MS) {
      const activeYearInvoices = invoices.filter(inv =>
        inv.anneeScolaireId === activeYear?.id ||
        inv.schoolYearId === activeYear?.id ||
        (activeYear?.nom && inv.anneeScolaire === activeYear.nom)
      );
      const existingStudentIds = new Set(activeYearInvoices.map(i => i.eleveId || i.studentId).filter(Boolean));
      const activeYearStudents = eleves.filter(e => !e.schoolYearId || e.schoolYearId === activeYear?.id);
      const hasMissingInvoices = activeYearStudents.some(e => !existingStudentIds.has(e.id));
      if (hasMissingInvoices) {
        const synced = await this.syncStudentInvoices();
        invoices = normalizeInvoices(synced || []);
      } else {
        lastInvoiceSyncAt = Date.now();
      }
    }

    const user = this.getCurrentUser();
    if (user && user.role !== 'PROMOTEUR_ADMIN') {
      const accessibleStudentIds = new Set(eleves.map(e => e.id));
      invoices = invoices.filter(inv => {
        const studentId = inv.eleveId || inv.studentId;
        return !!studentId && accessibleStudentIds.has(studentId);
      });
    }

    if (!targetYearId) return invoices;
    const matchId = resolvedTargetYear?.id || targetYearId;
    const matchNom = resolvedTargetYear?.nom || targetYearId;
    return invoices.filter(inv =>
      inv.anneeScolaireId === matchId ||
      inv.schoolYearId === matchId ||
      inv.anneeScolaire === matchNom ||
      inv.anneeScolaire === matchId
    );
  }

  public static async addInvoice(inv: FactureEleve): Promise<FactureEleve | null> {
    const years = await this.getSchoolYears();
    const activeYear = years.find(y => y.statut === 'EN_COURS') || years[0];
    if (activeYear && !inv.anneeScolaireId) {
      inv.anneeScolaireId = activeYear.id;
      inv.anneeScolaire = activeYear.nom;
    }
    // schoolYearId est utilisé par SQLite pour la colonne school_year_id
    inv.schoolYearId = inv.anneeScolaireId || activeYear?.id || inv.schoolYearId || 'default_year';
    inv.eleveId = inv.eleveId || inv.studentId || undefined;
    inv.lignes = Array.isArray(inv.lignes) ? inv.lignes : [];
    inv.devise = inv.devise || inv.lignes?.[0]?.devise || 'USD';
    if (!inv.montantTotal && inv.lignes.length) {
      inv.montantTotal = roundMoney(getInvoiceTotal(inv, inv.devise), inv.devise);
    }
    inv.montantPaye = inv.montantPaye || 0;
    inv.statut = inv.statut || 'NON_PAYE';
    inv.numeroFacture = inv.numeroFacture || `F-${uuid()}`;
    const fromDb = await safeElectronCall<FactureEleve | null>(() => api()?.addInvoice(inv));
    if (isElectron() && !fromDb) {
      console.error('[LocalDatabaseService] addInvoice: échec de persistance IPC.');
      return null;
    }
    const stored = memAdd('invoices', fromDb || inv);

    if (!isElectron()) {
      const lignesEcriture: any[] = [];
      for (const l of (inv.lignes || [])) {
        const compteProduit = this.compteProduitForCategorie(l.categorie || 'PRODUIT');
        lignesEcriture.push({ compteId: 'cpt_client', debit: l.montant, credit: 0, devise: inv.devise || 'USD' });
        lignesEcriture.push({ compteId: compteProduit, debit: 0, credit: l.montant, devise: inv.devise || 'USD' });
      }
      if (lignesEcriture.length) {
        await this.addEcriture({
          id: uuid(),
          journalCode: 'JV',
          date: inv.dateEcheance || new Date().toISOString(),
          reference: inv.id,
          libelle: `Facture ${inv.numeroFacture}`,
          devise: inv.devise || 'USD',
          lignes: lignesEcriture,
        } as EcritureComptable);
      }
    }
    return stored;
  }

  public static async updateInvoice(id: string, updates: Partial<FactureEleve>): Promise<FactureEleve | null> {
    const fromDb = await safeElectronCall<FactureEleve | null>(() => api()?.updateInvoice(id, updates));
    if (fromDb) return memUpdate<FactureEleve>('invoices', id, fromDb);
    return memUpdate<FactureEleve>('invoices', id, updates);
  }

  public static async deleteInvoice(id: string): Promise<void> {
    const apiRef = api();
    if (!apiRef?.deleteInvoice) {
      throw new Error('[deleteInvoice] Le pont Electron n\'est pas chargé. Relance l\'application pour charger le nouveau preload.');
    }
    await safeElectronCall(() => apiRef.deleteInvoice(id));
    memDelete('invoices', id);
    // Supprimer en mémoire les paiements et opérations liées pour éviter les données fantômes jusqu'au prochain rechargement
    const payments = memGet<TransactionPaiement>('payments');
    const toDeletePayments = payments.filter(p => p.invoiceId === id).map(p => p.id);
    toDeletePayments.forEach(pid => memDelete('payments', pid));
    const cashOps = memGet<OperationCaisse>('cashOperations');
    cashOps.filter(c => c.origine === 'PAYMENT' && toDeletePayments.includes(c.origineId || '')).forEach(c => memDelete('cashOperations', c.id));
    const ecritures = memGet<EcritureComptable>('ecritures');
    ecritures.filter(e => toDeletePayments.includes(e.reference || '')).forEach(e => memDelete('ecritures', e.id));
  }

  public static async cleanupDuplicateInvoices(): Promise<number> {
    return await safeElectronCall<number>(() => api()?.cleanupDuplicateInvoices?.(), 'invoices') || 0;
  }

  public static async cleanupDefaultInvoices(): Promise<number> {
    return await safeElectronCall<number>(() => api()?.cleanupDefaultInvoices?.(), 'invoices') || 0;
  }

  public static async cleanupDuplicateFeeTypes(): Promise<number> {
    return await safeElectronCall<number>(() => api()?.cleanupDuplicateFeeTypes?.(), 'feeTypes') || 0;
  }

  public static async resetFinancialData(scope?: { invoices?: boolean; payments?: boolean; cash?: boolean; accounting?: boolean; expenses?: boolean; payroll?: boolean }): Promise<{ ok: boolean; error?: string }> {
    return await safeElectronCall<{ ok: boolean; error?: string }>(() => api()?.resetFinancialData?.(scope)) || { ok: false, error: 'Pont IPC indisponible' };
  }

  public static async getPayments(invoiceId?: string): Promise<TransactionPaiement[]> {
    let rawItems = await safeElectronCall<TransactionPaiement[]>(() => api()?.getPayments(invoiceId), 'payments');
    let items: TransactionPaiement[] = (Array.isArray(rawItems) ? rawItems : []).map(p => {
      let allocations = p.allocations;
      if (typeof allocations === 'string') {
        try { allocations = JSON.parse(allocations); } catch { allocations = []; }
      }
      return {
        ...p,
        allocations: Array.isArray(allocations) ? allocations : [],
      };
    });
    const assignedClasses = await this.getCurrentUserAssignedClasses();
    if (invoiceId) {
      const invoicePayments = items.filter(p => p.invoiceId === invoiceId);
      if (assignedClasses === null) return invoicePayments;
      const invoices = await safeElectronCall<FactureEleve[]>(() => api()?.getInvoices(), 'invoices');
      const invoice = invoices.find(item => item.id === invoiceId);
      const accessibleStudentIds = new Set((await this.getEleves()).map(student => student.id));
      const studentId = invoice?.eleveId || invoice?.studentId;
      return studentId && accessibleStudentIds.has(studentId) ? invoicePayments : [];
    }
    if (assignedClasses !== null) {
      const accessibleInvoices = await this.getInvoices();
      const invoiceIds = new Set(accessibleInvoices.map(inv => inv.id));
      const studentIds = new Set((await this.getEleves()).map(student => student.id));
      items = items.filter(payment => invoiceIds.has(payment.invoiceId) || (!!payment.eleveId && studentIds.has(payment.eleveId)) || (!!payment.studentId && studentIds.has(payment.studentId)));
    }
    return items;
  }

  public static async addPayment(p: TransactionPaiement): Promise<TransactionPaiement | null> {
    const years = await this.getSchoolYears();
    const activeYear = years.find(y => y.statut === 'EN_COURS') || years[0];
    if (activeYear && !p.anneeScolaireId) p.anneeScolaireId = activeYear.id;
    p.numeroRecu = p.numeroRecu || `R-${uuid()}`;
    p.jetonQrCode = p.jetonQrCode || p.id;
    p.montantPaye = p.montantPaye || 0;
    p.reference = p.reference || '';
    p.moyenPaiement = p.moyenPaiement || 'CASH';
    const fromDb = await safeElectronCall<TransactionPaiement | null>(() => api()?.addPayment(p));
    if (isElectron() && !fromDb) {
      console.error('[LocalDatabaseService] addPayment: échec de persistance IPC.');
      return null;
    }
    const stored = fromDb || p;

    // Recalculer montantPaye/statut de la facture depuis les vrais paiements
    // pour éviter les statuts incohérents (PAYE alors qu'il reste un solde, etc.)
    let inv: FactureEleve | undefined;
    if (p.invoiceId) {
      inv = (await this.getInvoices()).find(i => i.id === p.invoiceId);
      if (inv) {
        const allPayments = await this.getPayments(p.invoiceId);
        const paid = roundMoney(getInvoicePaid(inv, allPayments, inv.devise), inv.devise);
        const statut = getInvoiceStatus(inv, allPayments, inv.devise);
        await this.updateInvoice(p.invoiceId, { montantPaye: paid, statut });
      }
    }

    if (!isElectron()) {
      const defaultAlloc = [{ feeTypeId: '', montant: p.montantPaye }];
      const allocations = p.allocations?.length ? p.allocations : defaultAlloc;

      // Récupération des catégories de frais pour la comptabilité par type
      const feeTypes = await this.getFeeTypes(p.anneeScolaireId);
      const feeCategories = allocations
        .map(a => feeTypes.find(f => f.id === a.feeTypeId)?.categorie)
        .filter(Boolean) as string[];
      const cashCategorie = feeCategories[0] || 'PAIEMENT';

      const cash: OperationCaisse = {
        id: uuid(),
        date: p.dateCreation || new Date().toISOString(),
        libelle: `Encaissement ${p.nomEleve} — ${p.numeroRecu}`.trim(),
        montant: p.montantPaye,
        devise: p.devise || 'USD',
        type: 'ENTREE',
        categorie: cashCategorie,
        modePaiement: p.moyenPaiement,
        reference: p.numeroRecu,
        caissier: p.nomCaissier,
        schoolYearId: p.anneeScolaireId,
        origine: 'PAYMENT',
        origineId: p.id,
      };
      await this.addCashOperation(cash);

      const lignesEcriture: any[] = [];
      for (const alloc of allocations) {
        const lineDevise = p.devise || 'USD';
        if (inv) {
          // Paiement d'une facture : caisse vs créance client
          lignesEcriture.push({ compteId: 'cpt_caisse', debit: alloc.montant, credit: 0, devise: lineDevise });
          lignesEcriture.push({ compteId: 'cpt_client', debit: 0, credit: alloc.montant, devise: lineDevise });
        } else {
          // Encaissement direct : caisse vs produit par catégorie de frais
          const ft = feeTypes.find(f => f.id === alloc.feeTypeId);
          const compteProduit = this.compteProduitForCategorie(ft?.categorie || 'PRODUIT');
          lignesEcriture.push({ compteId: 'cpt_caisse', debit: alloc.montant, credit: 0, devise: lineDevise });
          lignesEcriture.push({ compteId: compteProduit, debit: 0, credit: alloc.montant, devise: lineDevise });
        }
      }
      await this.addEcriture({
        id: uuid(),
        journalId: 'jnl_caisse',
        journalCode: 'JC',
        date: cash.date,
        reference: p.numeroRecu,
        libelle: `Encaissement ${p.nomEleve || ''}`.trim(),
        devise: cash.devise,
        lignes: lignesEcriture,
      } as EcritureComptable);
    }
    return memAdd('payments', stored);
  }

  public static async getExpenses(): Promise<DepenseCaisse[]> {
    const items = await safeElectronCall<DepenseCaisse[]>(() => api()?.getExpenses(), 'expenses');
    const assignedClasses = await this.getCurrentUserAssignedClasses();
    if (assignedClasses === null) return items;
    const assignments = new Set(assignedClasses.map(value => value.toLowerCase().trim()));
    const classes = await this.getClasses();
    const classIds = new Set(classes.filter(classe => assignments.has(classe.id.toLowerCase()) || assignments.has(classe.nom.toLowerCase().trim()) || (classe.salle && assignments.has(classe.salle.toLowerCase().trim()))).map(classe => classe.id));
    const cycleIds = new Set(classes.filter(classe => classIds.has(classe.id)).map(classe => normalizeAccessCycle(classe.cycleId || classe.cycleCode)));
    return items.filter(expense =>
      (!!expense.classId && classIds.has(expense.classId)) ||
      (!!expense.cycleId && cycleIds.has(normalizeAccessCycle(expense.cycleId)))
    );
  }

  public static async addExpense(e: DepenseCaisse): Promise<DepenseCaisse | null> {
    e.montant = e.montant || 0;
    e.devise = e.devise || 'USD';
    if (!e.cycleId) {
      const assignedClasses = await this.getCurrentUserAssignedClasses();
      if (assignedClasses !== null) {
        const assignments = new Set(assignedClasses.map(value => value.toLowerCase().trim()));
        const cycles = Array.from(new Set((await this.getClasses()).filter(classe => assignments.has(classe.id.toLowerCase()) || assignments.has(classe.nom.toLowerCase().trim())).map(classe => normalizeAccessCycle(classe.cycleId || classe.cycleCode)).filter(Boolean)));
        if (cycles.length === 1) e.cycleId = cycles[0];
      }
    }
    e.categorie = e.categorie || 'GENERAL';
    e.modePaiement = e.modePaiement || 'CASH';
    e.date = e.date || new Date().toISOString();
    e.libelle = e.libelle || e.motif || '';
    e.caissier = e.caissier || e.validePar || '';
    const fromDb = await safeElectronCall<DepenseCaisse | null>(() => api()?.addExpense(e));
    const stored = fromDb || e;

    if (!isElectron()) {
      const cash: OperationCaisse = {
        id: uuid(),
        date: e.date,
        libelle: e.libelle,
        montant: e.montant,
        devise: e.devise,
        type: 'SORTIE',
        categorie: e.categorie,
        modePaiement: e.modePaiement,
        reference: e.reference,
        caissier: e.caissier,
        beneficiaire: e.beneficiaire,
        pieceJustificative: e.pieceJustificative,
        schoolYearId: e.schoolYearId || e.anneeScolaireId,
        origine: 'EXPENSE',
        origineId: e.id,
      };
      await this.addCashOperation(cash);
      const compteCharge = e.categorie === 'SALAIRES' ? 'cpt_salaire' : e.categorie === 'FOURNITURES' ? 'cpt_fournit' : 'cpt_charge_e';
      const expenseDevise = e.devise || cash.devise || 'USD';
      await this.addEcriture({
        id: uuid(),
        journalId: 'jnl_od',
        journalCode: 'JO',
        date: e.date,
        reference: e.id,
        libelle: e.libelle,
        devise: expenseDevise,
        lignes: [
          { compteId: compteCharge, debit: e.montant, credit: 0, devise: expenseDevise },
          { compteId: 'cpt_caisse', debit: 0, credit: e.montant, devise: expenseDevise },
        ],
      } as EcritureComptable);
    }
    return memAdd('expenses', stored);
  }

  public static async deleteExpense(id: string): Promise<void> {
    await safeElectronCall(() => api()?.deleteExpense(id));
    memDelete('expenses', id);
    const cashOps = memGet<OperationCaisse>('cashOperations');
    const toDelete = cashOps.filter(c => c.origine === 'EXPENSE' && c.origineId === id).map(c => c.id);
    toDelete.forEach(cid => memDelete('cashOperations', cid));
    const ecritures = memGet<EcritureComptable>('ecritures');
    const toDeleteE = ecritures.filter(ee => ee.reference === id).map(ee => ee.id);
    toDeleteE.forEach(eid => memDelete('ecritures', eid));
  }

  // ── TYPES DE FRAIS ────────────────────────────────────────────────────────
  public static async getFeeTypes(yearId?: string): Promise<TypeFraisScolaire[]> {
    const rawItems = await safeElectronCall<TypeFraisScolaire[]>(() => api()?.getFeeTypes(yearId), 'feeTypes');
    const items = (Array.isArray(rawItems) ? rawItems : []).map(f => {
      let tranches = f.tranches;
      if (typeof tranches === 'string') {
        try { tranches = JSON.parse(tranches); } catch { tranches = undefined; }
      }
      return {
        ...f,
        tranches: Array.isArray(tranches) ? tranches : undefined,
      };
    });
    return yearId ? items.filter(f => f.anneeScolaireId === yearId || f.schoolYearId === yearId) : items;
  }

  public static async addFeeType(ft: TypeFraisScolaire): Promise<TypeFraisScolaire | null> {
    ft.id = ft.id || uuid();
    const fromDb = await safeElectronCall<TypeFraisScolaire | null>(() => api()?.addFeeType(ft));
    invalidateInvoiceSyncCooldown();
    emitDataChanged('feeTypes');
    return memAdd('feeTypes', fromDb || ft);
  }

  public static async updateFeeType(
    id: string,
    updates: Partial<TypeFraisScolaire>,
    options?: { syncInvoices?: boolean }
  ): Promise<{ feeType: TypeFraisScolaire | null; updatedCount: number; lockedCount: number }> {
    const fromDb = await safeElectronCall<TypeFraisScolaire | null>(() => api()?.updateFeeType(id, updates));
    const targetFee = fromDb || (updates as TypeFraisScolaire);
    let syncRes = { updatedCount: 0, lockedCount: 0 };
    if (fromDb) {
      memUpdate<TypeFraisScolaire>('feeTypes', id, fromDb);
    } else {
      memUpdate<TypeFraisScolaire>('feeTypes', id, updates);
    }
    if (options?.syncInvoices !== false && targetFee) {
      syncRes = await this.syncUnpaidInvoicesForFeeType(targetFee).catch(() => ({ updatedCount: 0, lockedCount: 0 }));
    }
    return { feeType: fromDb || (updates as TypeFraisScolaire), ...syncRes };
  }

  // Met à jour automatiquement les factures non soldées quand le montant/tranches d'un frais change
  public static async syncUnpaidInvoicesForFeeType(ft: TypeFraisScolaire): Promise<{ updatedCount: number; lockedCount: number }> {
    try {
      const years = await this.getSchoolYears();
      const activeYear = years.find(y => y.id === ft.schoolYearId) || years.find(y => y.statut === 'EN_COURS') || years[0];

      // Récupérer toutes les factures scolaires de l'établissement
      const invoices = await this.getInvoices();
      let updatedCount = 0;
      let lockedCount = 0;

      for (const inv of invoices) {
        const lignes = inv.lignes || [];
        const hasFee = lignes.some(l => l.feeTypeId === ft.id);
        if (!hasFee) continue;

        const invoiceTotal = roundMoney(getInvoiceTotal(inv, inv.devise), inv.devise);
        const paid = roundMoney(inv.montantPaye || 0, inv.devise);

        // Si la quittance est déjà intégralement payée (soldée), elle est scellée (règle OHADA / conformité caisse)
        if (paid >= invoiceTotal - 0.001) {
          lockedCount++;
          continue;
        }

        const tranches = (ft.tranches && ft.tranches.length > 0)
          ? ft.tranches
          : getTranchesForFee(ft, activeYear?.debut, activeYear?.fin);
        let changed = false;

        for (const l of lignes) {
          if (l.feeTypeId !== ft.id) continue;

          const tranche = l.trancheId ? tranches.find(t => t.id === l.trancheId) : null;
          let targetMontant = ft.montant;
          let targetDevise = ft.devise;
          let targetNom = ft.nom;

          if (tranche) {
            targetMontant = tranche.montant;
            targetDevise = tranche.devise || ft.devise;
            targetNom = tranche.nom ? `${ft.nom} — ${tranche.nom}` : ft.nom;
          } else if (tranches.length === 1) {
            targetMontant = tranches[0].montant;
            targetDevise = tranches[0].devise || ft.devise;
            targetNom = tranches[0].nom ? `${ft.nom} — ${tranches[0].nom}` : ft.nom;
          }

          if (
            Math.abs((l.montant || 0) - targetMontant) > 0.001 ||
            l.devise !== targetDevise ||
            l.nom !== targetNom
          ) {
            l.montant = targetMontant;
            l.devise = targetDevise;
            l.nom = targetNom;
            changed = true;
          }
        }

        const newTotal = roundMoney(getInvoiceTotal(inv, inv.devise), inv.devise);
        if (Math.abs(newTotal - (inv.montantTotal || 0)) > 0.001) {
          changed = true;
        }

        if (changed) {
          let newStatut: 'NON_PAYE' | 'PARTIEL' | 'PAYE' = 'NON_PAYE';
          if (paid >= newTotal - 0.001) newStatut = 'PAYE';
          else if (paid > 0.001) newStatut = 'PARTIEL';
          await this.updateInvoice(inv.id, { montantTotal: newTotal, statut: newStatut, lignes });
          updatedCount++;
        }
      }

      return { updatedCount, lockedCount };
    } catch (err: any) {
      console.error('[LocalDatabaseService] syncUnpaidInvoicesForFeeType :', err);
      return { updatedCount: 0, lockedCount: 0 };
    }
  }

  public static async deleteFeeType(id: string): Promise<void> {
    await safeElectronCall(() => api()?.deleteFeeType(id));
    memDelete('feeTypes', id);
  }

  // ── CAISSE ────────────────────────────────────────────────────────────────
  public static async getCashOperations(filters?: { yearId?: string; type?: 'ENTREE' | 'SORTIE' | 'TRANSFERT' }): Promise<OperationCaisse[]> {
    let items = await safeElectronCall<OperationCaisse[]>(() => api()?.getCashOperations(filters), 'cashOperations');
    const assignedClasses = await this.getCurrentUserAssignedClasses();
    if (assignedClasses !== null) {
      const assignments = new Set(assignedClasses.map(value => value.toLowerCase().trim()));
      const classes = await this.getClasses();
      const accessibleClasses = classes.filter(classe => assignments.has(classe.id.toLowerCase()) || assignments.has(classe.nom.toLowerCase().trim()) || (classe.salle && assignments.has(classe.salle.toLowerCase().trim())));
      const classIds = new Set(accessibleClasses.map(classe => classe.id));
      const cycleIds = new Set(accessibleClasses.map(classe => (classe.cycleId || classe.cycleCode || '').toUpperCase()));
      const paymentIds = new Set((await this.getPayments()).map(payment => payment.id));
      items = items.filter(operation =>
        (operation.origine === 'PAYMENT' && !!operation.origineId && paymentIds.has(operation.origineId)) ||
        (!!operation.classId && classIds.has(operation.classId)) ||
        (!!operation.cycleId && (cycleIds.has(operation.cycleId.toUpperCase()) || (operation.cycleId.toUpperCase() === 'SECONDAIRE' && Array.from(cycleIds).some(cycle => cycle === 'SECONDAIRE_CTEB' || cycle === 'CTEB' || cycle === 'HUMANITES'))))
      );
    }
    if (!filters) return items;
    return items.filter(op => {
      if (filters.yearId && op.schoolYearId !== filters.yearId && op.anneeScolaireId !== filters.yearId) return false;
      if (filters.type && op.type !== filters.type) return false;
      return true;
    });
  }

  public static async addCashOperation(op: OperationCaisse): Promise<OperationCaisse | null> {
    const user = this.getCurrentUser();
    if (op.type === 'SORTIE' && !canManageCashExpense(user?.role)) {
      throw new Error('Accès refusé : seuls le Comptable, l\'Intendant ou le Promoteur peuvent enregistrer une dépense.');
    }
    op.id = op.id || uuid();
    op.devise = op.devise || 'USD';
    op.schoolYearId = op.schoolYearId || op.anneeScolaireId;
    if (!op.cycleId) {
      const assignedClasses = await this.getCurrentUserAssignedClasses();
      if (assignedClasses !== null) {
        const assignments = new Set(assignedClasses.map(value => value.toLowerCase().trim()));
        const classes = (await this.getClasses()).filter(classe => assignments.has(classe.id.toLowerCase()) || assignments.has(classe.nom.toLowerCase().trim()));
        const cycles = Array.from(new Set(classes.map(classe => classe.cycleId || classe.cycleCode).filter(Boolean)));
        if (cycles.length === 1) op.cycleId = cycles[0];
      }
    }
    const fromDb = await safeElectronCall<OperationCaisse | null>(() => api()?.addCashOperation(op));
    return memAdd('cashOperations', fromDb || op);
  }

  public static async deleteCashOperation(id: string): Promise<void> {
    const user = this.getCurrentUser();
    if (!canManageCashExpense(user?.role)) throw new Error('Accès refusé : suppression de caisse réservée au Comptable / Intendant.');
    await safeElectronCall(() => api()?.deleteCashOperation(id));
    memDelete('cashOperations', id);
    const ecritures = memGet<EcritureComptable>('ecritures');
    const toDelete = ecritures.filter(e => e.piece === id).map(e => e.id);
    toDelete.forEach(eid => memDelete('ecritures', eid));
  }

  // ── PLAN COMPTABLE ────────────────────────────────────────────────────────
  public static async getComptes(): Promise<CompteComptable[]> {
    return safeElectronCall<CompteComptable[]>(() => api()?.getComptes(), 'comptes');
  }

  public static async addCompte(c: CompteComptable): Promise<CompteComptable | null> {
    const fromDb = await safeElectronCall<CompteComptable | null>(() => api()?.addCompte(c));
    return memAdd('comptes', fromDb || c);
  }

  public static async updateCompte(id: string, updates: Partial<CompteComptable>): Promise<CompteComptable | null> {
    const fromDb = await safeElectronCall<CompteComptable | null>(() => api()?.updateCompte(id, updates));
    if (fromDb) return memUpdate<CompteComptable>('comptes', id, fromDb);
    return memUpdate<CompteComptable>('comptes', id, updates);
  }

  public static async deleteCompte(id: string): Promise<void> {
    await safeElectronCall(() => api()?.deleteCompte(id));
    memDelete('comptes', id);
  }

  // ── JOURNAUX ──────────────────────────────────────────────────────────────
  public static async getJournaux(): Promise<JournalComptable[]> {
    return safeElectronCall<JournalComptable[]>(() => api()?.getJournaux(), 'journaux');
  }

  public static async addJournal(j: JournalComptable): Promise<JournalComptable | null> {
    const fromDb = await safeElectronCall<JournalComptable | null>(() => api()?.addJournal(j));
    return memAdd('journaux', fromDb || j);
  }

  public static async updateJournal(id: string, updates: Partial<JournalComptable>): Promise<JournalComptable | null> {
    const fromDb = await safeElectronCall<JournalComptable | null>(() => api()?.updateJournal(id, updates));
    if (fromDb) return memUpdate<JournalComptable>('journaux', id, fromDb);
    return memUpdate<JournalComptable>('journaux', id, updates);
  }

  public static async deleteJournal(id: string): Promise<void> {
    await safeElectronCall(() => api()?.deleteJournal(id));
    memDelete('journaux', id);
  }

  // ── ÉCRITURES COMPTABLES ──────────────────────────────────────────────────
  public static async getEcritures(filters?: { compteId?: string; journalId?: string; dateFrom?: string; dateTo?: string }): Promise<EcritureComptable[]> {
    const raw = await safeElectronCall<EcritureComptable[]>(() => api()?.getEcritures(filters), 'ecritures');
    return (Array.isArray(raw) ? raw : []).map(e => {
      let lignes = e.lignes;
      if (typeof lignes === 'string') {
        try { lignes = JSON.parse(lignes); } catch { lignes = []; }
      }
      return {
        ...e,
        lignes: Array.isArray(lignes) ? lignes : [],
      };
    });
  }

  public static async addEcriture(e: EcritureComptable): Promise<EcritureComptable | null> {
    e.id = e.id || uuid();
    e.lignes = e.lignes || [];
    e.lignes.forEach(l => { l.id = l.id || uuid(); l.ecritureId = e.id; });
    const fromDb = await safeElectronCall<EcritureComptable | null>(() => api()?.addEcriture(e));
    const stored = (fromDb && typeof fromDb === 'object') ? fromDb : e;
    return memAdd('ecritures', stored);
  }

  public static async deleteEcriture(ecritureId: string): Promise<void> {
    await safeElectronCall(() => api()?.deleteEcriture(ecritureId));
    memDelete('ecritures', ecritureId);
  }

  // ── BUDGETS PRÉVISIONNELS ─────────────────────────────────────────────────
  public static async getBudgets(filters?: { schoolYearId?: string; periode?: string; type?: 'REVENU' | 'DEPENSE' }): Promise<BudgetPrevisionnel[]> {
    return safeElectronCall<BudgetPrevisionnel[]>(() => api()?.getBudgets(filters), 'budgets');
  }

  public static async addBudget(b: BudgetPrevisionnel): Promise<BudgetPrevisionnel | null> {
    b.id = b.id || uuid();
    const fromDb = await safeElectronCall<BudgetPrevisionnel | null>(() => api()?.addBudget(b));
    const stored = (fromDb && typeof fromDb === 'object') ? fromDb : b;
    return memAdd('budgets', stored);
  }

  public static async updateBudget(id: string, upd: Partial<BudgetPrevisionnel>): Promise<BudgetPrevisionnel | null> {
    const fromDb = await safeElectronCall<BudgetPrevisionnel | null>(() => api()?.updateBudget(id, upd));
    const existing = memGet<BudgetPrevisionnel>('budgets');
    const current = existing.find(x => x.id === id);
    const stored = (fromDb && typeof fromDb === 'object') ? fromDb : (current ? { ...current, ...upd } : null);
    if (!stored) return null;
    return memAdd('budgets', stored as BudgetPrevisionnel);
  }

  public static async deleteBudget(id: string): Promise<void> {
    await safeElectronCall(() => api()?.deleteBudget(id));
    memDelete('budgets', id);
  }

  // ── NOTES DE FRAIS PROFESSIONNELS ─────────────────────────────────────────
  public static async getStaffExpenseNotes(filters?: { schoolYearId?: string; staffId?: string; statut?: string }): Promise<NoteFraisProfessionnel[]> {
    return safeElectronCall<NoteFraisProfessionnel[]>(() => api()?.getStaffExpenseNotes(filters), 'staffExpenseNotes');
  }

  public static async addStaffExpenseNote(n: NoteFraisProfessionnel): Promise<NoteFraisProfessionnel | null> {
    n.id = n.id || uuid();
    n.statut = n.statut || 'SOUMIS';
    n.dateCreation = n.dateCreation || new Date().toISOString();
    const fromDb = await safeElectronCall<NoteFraisProfessionnel | null>(() => api()?.addStaffExpenseNote(n));
    const stored = (fromDb && typeof fromDb === 'object') ? fromDb : n;
    return memAdd('staffExpenseNotes', stored);
  }

  public static async updateStaffExpenseNote(id: string, upd: Partial<NoteFraisProfessionnel>): Promise<NoteFraisProfessionnel | null> {
    const fromDb = await safeElectronCall<NoteFraisProfessionnel | null>(() => api()?.updateStaffExpenseNote(id, upd));
    const existing = memGet<NoteFraisProfessionnel>('staffExpenseNotes');
    const current = existing.find(x => x.id === id);
    const stored = (fromDb && typeof fromDb === 'object') ? fromDb : (current ? { ...current, ...upd } : null);
    if (!stored) return null;
    return memAdd('staffExpenseNotes', stored as NoteFraisProfessionnel);
  }

  public static async deleteStaffExpenseNote(id: string): Promise<void> {
    await safeElectronCall(() => api()?.deleteStaffExpenseNote(id));
    memDelete('staffExpenseNotes', id);
  }

  public static async reimburseStaffExpenseNote(id: string, data: { montantRembourse?: number; devise?: string; dateRemboursement?: string; modeRemboursement?: string; referenceRemboursement?: string; validePar?: string }): Promise<NoteFraisProfessionnel | null> {
    const fromDb = await safeElectronCall<NoteFraisProfessionnel | null>(() => api()?.reimburseStaffExpenseNote(id, data));
    const existing = memGet<NoteFraisProfessionnel>('staffExpenseNotes');
    const current = existing.find(x => x.id === id);
    const stored = (fromDb && typeof fromDb === 'object') ? fromDb : (current ? { ...current, ...data, statut: 'REMBOURSE' } : null);
    if (!stored) return null;
    return memAdd('staffExpenseNotes', stored as NoteFraisProfessionnel);
  }

  // ── HISTORIQUE D'ENVOI DE FACTURES ────────────────────────────────────────
  public static async getInvoiceSendingHistory(filters?: { invoiceId?: string; methode?: string }): Promise<HistoriqueEnvoiFacture[]> {
    return safeElectronCall<HistoriqueEnvoiFacture[]>(() => api()?.getInvoiceSendingHistory(filters), 'invoiceSendingHistory');
  }

  public static async addInvoiceSendingHistory(h: HistoriqueEnvoiFacture): Promise<HistoriqueEnvoiFacture | null> {
    h.id = h.id || uuid();
    h.dateEnvoi = h.dateEnvoi || new Date().toISOString();
    const fromDb = await safeElectronCall<HistoriqueEnvoiFacture | null>(() => api()?.addInvoiceSendingHistory(h));
    const stored = (fromDb && typeof fromDb === 'object') ? fromDb : h;
    return memAdd('invoiceSendingHistory', stored as HistoriqueEnvoiFacture);
  }

  public static async deleteInvoiceSendingHistory(id: string): Promise<void> {
    await safeElectronCall(() => api()?.deleteInvoiceSendingHistory(id));
    memDelete('invoiceSendingHistory', id);
  }

  // ── PERSONNEL & ENSEIGNANTS (SQLITE EXCLUSIF) ──────────────────────────────
  public static async getStaff(): Promise<MembrePersonnel[]> {
    const list = await this.getRawStaff();
    
    // Auto-sync du Promoteur / Admin dans le dossier du personnel RH si absent
    const hasAdmin = list.some(s => s.role === 'PROMOTEUR_ADMIN');
    if (!hasAdmin) {
      const cfg = await this.getConfig('school_config');
      const users = await safeElectronCall<UserAccount[]>(() => api()?.getUsers(), 'users');
      const adminUser = users.find(u => normalizeRole(u.role) === 'PROMOTEUR_ADMIN');
      if (adminUser || cfg?.promoterName) {
        const promoterName = cfg?.promoterName || `${adminUser?.prenom || ''} ${adminUser?.nom || ''}`.trim() || 'Promoteur Administrateur';
        const [prenom, ...restNom] = promoterName.trim().split(' ');
        const nomFamille = restNom.join(' ') || prenom;
        const prenomAdmin = restNom.length > 0 ? prenom : '';
        const adminStaff: MembrePersonnel = {
          id: `staff_admin_auto`,
          matricule: 'ADM-001',
          nom: nomFamille,
          prenom: prenomAdmin,
          email: adminUser?.email || cfg?.promoterEmail || 'admin@ecolisa.cd',
          telephone: adminUser?.telephone || cfg?.promoterPhone2FA || '+243 81 000 0000',
          role: 'PROMOTEUR_ADMIN',
          titreOfficiel: 'Promoteur & Administrateur Général',
          qualification: 'Administration & Direction Scolaire',
          statut: 'ACTIF',
          typeContrat: 'PERMANENT',
          dateEmbauche: new Date().toISOString().split('T')[0],
          createdAt: new Date().toISOString(),
        } as any;
        await safeElectronCall(() => api()?.addStaff(adminStaff));
        memAdd('staff', adminStaff);
        list.push(adminStaff);
      }
    }
    const user = this.getCurrentUser();
    if (!user || user.role === 'PROMOTEUR_ADMIN') return list;
    const classes = await this.getClasses();
    const scope = await this.getCurrentUserCycleScope(classes);
    if (!scope || scope.length === 0) return [];
    const userCycles = new Set(scope);
    return list.filter(member => {
      if (member.role === 'PROMOTEUR_ADMIN') return false;
      const memberCycles = this.resolveStaffCycles(member, classes);
      return memberCycles.some(cycle => userCycles.has(cycle));
    });
  }

  public static async addStaff(p: MembrePersonnel): Promise<MembrePersonnel | null> {
    const user = this.getCurrentUser();
    if (user && !canEditPersonalInfo(user.role)) throw new Error('Accès refusé : seuls les chefs d\'établissement peuvent ajouter du personnel.');
    const fromDb = await safeElectronCall<MembrePersonnel | null>(() => api()?.addStaff(p));
    return memAdd('staff', fromDb || p);
  }

  public static async updateStaff(id: string, updates: Partial<MembrePersonnel>): Promise<MembrePersonnel | null> {
    const user = this.getCurrentUser();
    if (user && !canEditPersonalInfo(user.role)) throw new Error('Accès refusé : seuls les chefs d\'établissement peuvent modifier les informations personnelles.');
    if (!id) return null;
    
    // S'assurer que le tableau staff en mémoire est initialisé
    if (!memoryDb['staff'] || memoryDb['staff'].length === 0) {
      await this.getStaff();
    }

    const fromDb = await safeElectronCall<MembrePersonnel | null>(() => api()?.updateStaff(id, updates));
    
    if (!memoryDb['staff']) memoryDb['staff'] = [];
    const idx = memoryDb['staff'].findIndex((s: any) => s.id === id || (s.id && s.id.toString() === id.toString()));
    
    if (idx !== -1) {
      const merged = { ...memoryDb['staff'][idx], ...(fromDb || {}), ...updates };
      memoryDb['staff'][idx] = merged;
      return merged;
    }

    const fallback = { id, ...updates } as MembrePersonnel;
    memoryDb['staff'].push(fallback);
    return fallback;
  }

  public static async deleteStaff(id: string): Promise<void> {
    const user = this.getCurrentUser();
    if (user && !canEditPersonalInfo(user.role)) throw new Error('Accès refusé : seuls les chefs d\'établissement peuvent retirer du personnel.');
    await safeElectronCall(() => api()?.deleteStaff(id));
    memDelete('staff', id);
  }

  // ── FICHES DE PAIE (PERSONNEL) ────────────────────────────────────────────
  public static async getFichesPaie(filters?: { staffId?: string; periode?: string; schoolYearId?: string; statut?: FichePaie['statut'] }): Promise<FichePaie[]> {
    const items = await safeElectronCall<FichePaie[]>(() => api()?.getFichesPaie?.(filters), 'fichesPaie');
    return memFilter(items, filters);
  }

  public static async addFichePaie(fiche: FichePaie): Promise<FichePaie | null> {
    const fromDb = await safeElectronCall<FichePaie | null>(() => api()?.addFichePaie?.(fiche));
    return memAdd('fichesPaie', fromDb || fiche);
  }

  public static async updateFichePaie(id: string, updates: Partial<FichePaie>): Promise<FichePaie | null> {
    const fromDb = await safeElectronCall<FichePaie | null>(() => api()?.updateFichePaie?.(id, updates));
    if (fromDb) return memUpdate<FichePaie>('fichesPaie', id, fromDb);
    return memUpdate<FichePaie>('fichesPaie', id, updates);
  }

  public static async deleteFichePaie(id: string): Promise<void> {
    await safeElectronCall(() => api()?.deleteFichePaie?.(id));
    memDelete('fichesPaie', id);
  }
  public static async getEpreuves(filters?: { classeId?: string; matiereId?: string; professeurId?: string; periode?: string; statut?: string; schoolYearId?: string }): Promise<EpreuveScolaire[]> {
    const items = filters
      ? memFilter(await safeElectronCall<EpreuveScolaire[]>(() => api()?.getEpreuves?.(filters), 'epreuves'), filters)
      : await safeElectronCall<EpreuveScolaire[]>(() => api()?.getEpreuves?.(filters), 'epreuves');
    const assignedClasses = await this.getCurrentUserAssignedClasses();
    if (assignedClasses === null) return items;
    const assignments = new Set(assignedClasses.map(value => value.toLowerCase().trim()));
    const classes = await this.getClasses();
    const accessibleIds = new Set(classes.filter(classe =>
      assignments.has(classe.id.toLowerCase()) ||
      assignments.has(classe.nom.toLowerCase().trim()) ||
      (classe.salle && assignments.has(classe.salle.toLowerCase().trim()))
    ).map(classe => classe.id));
    const user = this.getCurrentUser();
    if (user?.role === 'ENSEIGNANT') {
      const staff = (await this.getStaff()).find(member => member.id === user.id || `usr_${member.id}` === user.id || member.email?.toLowerCase().trim() === user.email?.toLowerCase().trim());
      return items.filter(epreuve => accessibleIds.has(epreuve.classeId) && !!staff && epreuve.professeurId === staff.id);
    }
    return items.filter(epreuve => accessibleIds.has(epreuve.classeId));
  }

  public static async addEpreuve(epreuve: EpreuveScolaire): Promise<EpreuveScolaire | null> {
    const fromDb = await safeElectronCall<EpreuveScolaire | null>(() => api()?.addEpreuve?.(epreuve));
    return memAdd('epreuves', fromDb || epreuve);
  }

  public static async updateEpreuve(id: string, updates: Partial<EpreuveScolaire>): Promise<EpreuveScolaire | null> {
    const fromDb = await safeElectronCall<EpreuveScolaire | null>(() => api()?.updateEpreuve?.(id, updates));
    if (fromDb) return memUpdate<EpreuveScolaire>('epreuves', id, fromDb);
    return memUpdate<EpreuveScolaire>('epreuves', id, updates);
  }

  public static async deleteEpreuve(id: string): Promise<void> {
    await safeElectronCall(() => api()?.deleteEpreuve?.(id));
    memDelete('epreuves', id);
  }

  // ── COTES & BULLETINS (SQLITE EXCLUSIF) ───────────────────────────────────
  public static async getCotes(filters?: { eleveId?: string; classeId?: string; matiereId?: string; periode?: string; type?: string; statut?: Cote['statut']; evaluationId?: string }): Promise<Cote[]> {
    const items = memFilter(await safeElectronCall<Cote[]>(() => api()?.getCotes(filters), 'cotes'), filters);
    const user = this.getCurrentUser();
    if (!user || user.role === 'PROMOTEUR_ADMIN') return items;

    // 1. Parent / Élève : uniquement les cotes de son dossier élève
    if (user.role === 'PARENT_ELEVE') {
      const allowedStudents = await this.getEleves();
      const allowedStudentIds = new Set(allowedStudents.map(e => e.id));
      return items.filter(cote => cote.eleveId && allowedStudentIds.has(cote.eleveId));
    }

    // 2. Enseignant / Titulaire : restreint à ses classes assignées
    const assignedClasses = await this.getCurrentUserAssignedClasses();
    if (assignedClasses !== null) {
      const assignments = new Set(assignedClasses.map(value => value.toLowerCase().trim()));
      const classes = await this.getClasses();
      const accessibleClassIds = new Set(classes.filter(classe =>
        assignments.has(classe.id.toLowerCase()) || assignments.has(classe.nom.toLowerCase().trim()) || (classe.salle && assignments.has(classe.salle.toLowerCase().trim()))
      ).map(classe => classe.id));
      if (user.role === 'ENSEIGNANT') {
        const staff = (await this.getStaff()).find(member => member.id === user.id || `usr_${member.id}` === user.id || member.email?.toLowerCase().trim() === user.email?.toLowerCase().trim());
        return items.filter(cote => !!cote.classeId && accessibleClassIds.has(cote.classeId) && !!staff && (cote.enseignantId === staff.id || (cote as any).professeurId === staff.id));
      }
      return items.filter(cote => !!cote.classeId && accessibleClassIds.has(cote.classeId));
    }

    // 3. Direction par cycle (Préfet Secondaire, Directeur Primaire / Maternelle)
    const accessibleClasses = await this.getClasses();
    const accessibleClassIds = new Set(accessibleClasses.map(classe => classe.id));
    return items.filter(cote => !!cote.classeId && accessibleClassIds.has(cote.classeId));
  }

  public static async addCote(cote: Cote): Promise<Cote | null> {
    const fromDb = await safeElectronCall<Cote | null>(() => api()?.addCote(cote));
    return memAdd('cotes', fromDb || cote);
  }

  public static async updateCote(id: string, updates: Partial<Cote>): Promise<Cote | null> {
    const fromDb = await safeElectronCall<Cote | null>(() => api()?.updateCote?.(id, updates));
    if (fromDb) return memUpdate<Cote>('cotes', id, fromDb);
    return memUpdate<Cote>('cotes', id, updates);
  }

  public static async deleteCote(id: string): Promise<void> {
    await safeElectronCall(() => api()?.deleteCote(id));
    memDelete('cotes', id);
  }

  // ── PRESENCES & REGISTRE (SQLITE EXCLUSIF) ────────────────────────────────
  public static async getPresences(filters?: { eleveId?: string; classeId?: string; anneeScolaireId?: string; dateJour?: string; dateDebut?: string; dateFin?: string; session?: string; statut?: string }): Promise<Presence[]> {
    const items = (await safeElectronCall<Presence[]>(() => api()?.getPresences(filters), 'presences')) || [];
    if (!filters) return items;
    return items.filter((item) => {
      if (filters.eleveId && item.eleveId !== filters.eleveId) return false;
      if (filters.classeId && item.classeId !== filters.classeId) return false;
      if (filters.anneeScolaireId && item.anneeScolaireId && item.anneeScolaireId !== filters.anneeScolaireId) return false;
      if (filters.dateJour && item.dateJour !== filters.dateJour) return false;
      if (filters.dateDebut && item.dateJour < filters.dateDebut) return false;
      if (filters.dateFin && item.dateJour > filters.dateFin) return false;
      if (filters.session && (item.session || 'JOURNEE') !== filters.session) return false;
      if (filters.statut && item.statut !== filters.statut) return false;
      return true;
    });
  }

  public static async addPresence(presence: Presence, skipAudit = false): Promise<Presence | null> {
    const p: Presence = {
      ...presence,
      id: presence.id || uuid(),
      session: presence.session || 'JOURNEE',
    };
    const fromDb = await safeElectronCall<Presence | null>(() => api()?.addPresence(p));
    const stored = memAdd('presences', fromDb || p);
    if (!skipAudit) {
      this.logAction('ASSIDUITE', 'ASSIDUITE', 'Presence', stored.id, {
        eleveId: stored.eleveId,
        classeId: stored.classeId,
        dateJour: stored.dateJour,
        statut: stored.statut,
        session: stored.session,
        motif: (stored as any).motif,
      });
    }
    return stored;
  }

  public static async bulkAddPresences(presences: Presence[]): Promise<Presence[]> {
    if (!presences || presences.length === 0) return [];
    const prepared = presences.map((p) => ({
      ...p,
      id: p.id || uuid(),
      session: p.session || 'JOURNEE',
    }));
    const summarizeAndLog = (items: Presence[]) => {
      const counts: Record<string, number> = {};
      items.forEach(it => {
        const st = it.statut || 'PRESENT';
        counts[st] = (counts[st] || 0) + 1;
      });
      this.logAction('ASSIDUITE', 'ASSIDUITE', 'Appel / Présences', items[0]?.classeId || 'LOT', {
        totalEleves: items.length,
        dateJour: items[0]?.dateJour,
        session: items[0]?.session || 'JOURNEE',
        repartition: counts,
      });
    };

    const fromDb = await safeElectronCall<Presence[] | null>(() => api()?.addPresence(prepared as any));
    if (Array.isArray(fromDb) && fromDb.length > 0) {
      fromDb.forEach((item) => memAdd('presences', item));
      summarizeAndLog(fromDb);
      return fromDb;
    }
    const results: Presence[] = [];
    for (const p of prepared) {
      const r = await this.addPresence(p, true);
      if (r) results.push(r);
    }
    if (results.length > 0) summarizeAndLog(results);
    return results;
  }

  public static async updatePresence(id: string, updates: Partial<Presence>): Promise<Presence | null> {
    const existing = (await this.getPresences()).find(p => p.id === id);
    if (!existing) return null;
    const merged = { ...existing, ...updates, id } as Presence;
    return this.addPresence(merged);
  }

  public static async deletePresence(id: string): Promise<void> {
    await safeElectronCall(() => api()?.deletePresence(id));
    memDelete('presences', id);
  }

  // ── CALENDRIER & ÉVÉNEMENTS (SQLITE EXCLUSIF) ──────────────────────────────
  public static async getSchoolEvents(): Promise<SchoolEvent[]> {
    return safeElectronCall<SchoolEvent[]>(() => api()?.getSchoolEvents(), 'schoolEvents');
  }

  public static async addSchoolEvent(ev: SchoolEvent): Promise<SchoolEvent | null> {
    const fromDb = await safeElectronCall<SchoolEvent | null>(() => api()?.addSchoolEvent(ev));
    return memAdd('schoolEvents', fromDb || ev);
  }

  public static async deleteSchoolEvent(id: string): Promise<void> {
    await safeElectronCall(() => api()?.deleteSchoolEvent(id));
    memDelete('schoolEvents', id);
  }

  // ── EMPLOI DU TEMPS (SQLITE EXCLUSIF) ────────────────────────────────────
  public static async getScheduleTimeSlots(filters?: Partial<{ schoolYearId: string; vacation: string }>): Promise<HoraireCreneau[]> {
    return safeElectronCall<HoraireCreneau[]>(() => api()?.getScheduleTimeSlots(filters || {}), 'scheduleTimeSlots');
  }

  public static async addScheduleTimeSlot(ts: HoraireCreneau): Promise<HoraireCreneau | null> {
    const fromDb = await safeElectronCall<HoraireCreneau | null>(() => api()?.addScheduleTimeSlot(ts));
    return memAdd('scheduleTimeSlots', fromDb || ts);
  }

  public static async deleteScheduleTimeSlot(id: string): Promise<void> {
    await safeElectronCall(() => api()?.deleteScheduleTimeSlot(id));
    memDelete('scheduleTimeSlots', id);
  }

  public static async getSchedules(filters?: Partial<{ schoolYearId: string; classId: string; teacherId: string; vacation: string }>): Promise<ScheduleSlot[]> {
    const items = await safeElectronCall<ScheduleSlot[]>(() => api()?.getSchedules(filters || {}), 'schedules');

    // Filtrer par classes accessibles (sauf Promoteur/Admin)
    const assignedClasses = await this.getCurrentUserAssignedClasses();
    if (assignedClasses !== null) {
      const classes = await this.getClasses();
      const allowedClassIds = new Set(classes
        .filter(classe =>
          assignedClasses.includes(classe.id) ||
          assignedClasses.includes(classe.nom) ||
          (!!classe.salle && assignedClasses.includes(classe.salle))
        )
        .map(classe => classe.id));
      return items.filter(slot => !slot.classeId || allowedClassIds.has(slot.classeId));
    }

    return items;
  }

  public static async addSchedule(s: ScheduleSlot): Promise<ScheduleSlot | null> {
    const fromDb = await safeElectronCall<ScheduleSlot | null>(() => api()?.addSchedule(s));
    return memAdd('schedules', fromDb || s);
  }

  public static async updateSchedule(id: string, updates: Partial<ScheduleSlot>): Promise<ScheduleSlot | null> {
    const existing = (await this.getSchedules()).find(s => s.id === id);
    if (!existing) return null;
    const merged = { ...existing, ...updates, id } as ScheduleSlot;
    return this.addSchedule(merged);
  }

  public static async deleteSchedule(id: string): Promise<void> {
    await safeElectronCall(() => api()?.deleteSchedule(id));
    memDelete('schedules', id);
  }

  // ── DOCUMENTS ENSEIGNANT / PERSONNEL ─────────────────────────────────────
  public static async getStaffDocuments(staffId: string): Promise<DocumentScolaire[]> {
    if (isElectron() && api()?.getStaffDocuments) {
      const docs = await api()?.getStaffDocuments?.(staffId);
      if (docs && docs.length > 0) return docs;
    }
    const memDocs = memGet<DocumentScolaire>('documents') || [];
    return memDocs.filter((d: any) => d.ownerId === staffId || d.staffId === staffId || d.eleveId === staffId);
  }

  public static async uploadStaffDocument(doc: DocumentScolaire & { fileData?: string }): Promise<DocumentScolaire | null> {
    if (isElectron() && api()?.uploadStaffDocument) return (await api()?.uploadStaffDocument?.(doc)) || null;
    return memAdd('documents', doc);
  }

  public static async deleteStaffDocument(ownerId: string, id?: string): Promise<void> {
    const targetId = id || ownerId;
    if (isElectron() && api()?.deleteStaffDocument) { await api()?.deleteStaffDocument?.(targetId); }
    memDelete('documents', targetId);
  }

  public static async readStaffDocument(id: string): Promise<any> {
    if (isElectron() && api()?.readStaffDocument) return (await api()?.readStaffDocument?.(id)) || (await api()?.readStudentDocument?.(id)) || null;
    const memDocs = memGet<DocumentScolaire>('documents') || [];
    const found: any = memDocs.find((d: any) => d.id === id);
    if (found?.base64Content || found?.fileData) {
      return { data: found.base64Content || found.fileData, dataUrl: found.base64Content || found.fileData, mimeType: found.mimeType || 'image/jpeg', originalName: found.originalName || found.nomFichier || 'document', isArchive: false };
    }
    return null;
  }

  public static async renameStaffDocument(id: string, newName: string): Promise<DocumentScolaire | null> {
    if (isElectron() && api()?.renameStaffDocument) return (await api()?.renameStaffDocument?.(id, newName)) || (await api()?.renameStudentDocument?.(id, newName)) || null;
    return memUpdate<DocumentScolaire>('documents', id, { originalName: newName, nomFichier: newName } as any);
  }

  public static async importStaffDocuments(staffId: string, category?: string): Promise<DocumentScolaire[]> {
    if (isElectron() && api()?.importStaffDocuments) return (await api()?.importStaffDocuments?.(staffId, category)) || (await api()?.importStudentDocuments?.(staffId, category)) || [];
    return [];
  }

  public static async importStaffFolder(staffId: string, category?: string): Promise<DocumentScolaire[]> {
    if (isElectron() && api()?.importStaffFolder) return (await api()?.importStaffFolder?.(staffId, category)) || (await api()?.importStudentFolder?.(staffId, category)) || [];
    return [];
  }

  public static async importStaffImage(staffId: string, name?: string, base64?: string): Promise<DocumentScolaire | null> {
    if (isElectron() && api()?.importStaffImage) {
      const res = await api()?.importStaffImage?.(staffId, name, base64);
      if (res) return res;
    }
    const newDoc: DocumentScolaire = {
      id: uuid(),
      originalName: name || 'document_scan.jpg',
      nomFichier: name || 'document_scan.jpg',
      size: base64 ? Math.round((base64.length * 3) / 4) : 1024,
      category: 'PJ',
      mimeType: base64?.split(';')[0]?.replace('data:', '') || 'image/jpeg',
      dateAjout: new Date().toISOString(),
      ownerId: staffId,
      base64Content: base64,
    } as any;
    return memAdd('documents', newDoc);
  }

  public static async compressStaffDocuments(staffId: string, ids?: string[]): Promise<DocumentScolaire | null> {
    if (isElectron() && api()?.compressStaffDocuments) return (await api()?.compressStaffDocuments?.(staffId, ids)) || (await api()?.compressStudentDocuments?.(staffId, ids)) || null;
    return null;
  }

  // ── DOCUMENTS ÉLÈVES (SQLITE EXCLUSIF) ───────────────────────────────────
  public static async getStudentDocuments(eleveId: string): Promise<DocumentScolaire[]> {
    if (isElectron() && api()?.getStudentDocuments) {
      const docs = await api()?.getStudentDocuments?.(eleveId);
      if (docs && docs.length > 0) return docs;
    }
    const memDocs = memGet<DocumentScolaire>('documents') || [];
    return memDocs.filter((d: any) => d.ownerId === eleveId || d.eleveId === eleveId || d.studentId === eleveId);
  }

  public static async uploadStudentDocument(doc: DocumentScolaire & { fileData?: string }): Promise<DocumentScolaire | null> {
    if (isElectron() && api()?.uploadStudentDocument) return (await api()?.uploadStudentDocument(doc)) || null;
    return memAdd('documents', doc);
  }

  public static async importStudentDocuments(eleveId: string, category?: string): Promise<DocumentScolaire[]> {
    if (isElectron() && api()?.importStudentDocuments) return (await api()?.importStudentDocuments(eleveId, category)) || [];
    return [];
  }

  public static async importStudentFolder(eleveId: string, category?: string): Promise<DocumentScolaire[]> {
    if (isElectron() && api()?.importStudentFolder) return (await api()?.importStudentFolder(eleveId, category)) || [];
    return [];
  }

  public static async importStudentImage(eleveId: string, name?: string, base64?: string): Promise<DocumentScolaire | null> {
    if (isElectron() && api()?.importStudentImage) {
      const res = await api()?.importStudentImage(eleveId, name, base64);
      if (res) return res;
    }
    const newDoc: DocumentScolaire = {
      id: uuid(),
      originalName: name || 'document_scan.jpg',
      nomFichier: name || 'document_scan.jpg',
      size: base64 ? Math.round((base64.length * 3) / 4) : 1024,
      category: 'PJ',
      mimeType: base64?.split(';')[0]?.replace('data:', '') || 'image/jpeg',
      dateAjout: new Date().toISOString(),
      ownerId: eleveId,
      base64Content: base64,
    } as any;
    return memAdd('documents', newDoc);
  }

  public static async compressStudentDocuments(eleveId: string, ids?: string[]): Promise<DocumentScolaire | null> {
    if (isElectron() && api()?.compressStudentDocuments) return (await api()?.compressStudentDocuments(eleveId, ids)) || null;
    return null;
  }

  public static async deleteStudentDocument(idOrOwnerId: string, id?: string): Promise<void> {
    const targetId = id || idOrOwnerId;
    if (isElectron() && api()?.deleteStudentDocument) { await api()?.deleteStudentDocument(targetId); }
    memDelete('documents', targetId);
  }

  public static async readStudentDocument(id: string): Promise<any> {
    if (isElectron() && api()?.readStudentDocument) return (await api()?.readStudentDocument(id)) || null;
    const memDocs = memGet<DocumentScolaire>('documents') || [];
    const found: any = memDocs.find((d: any) => d.id === id);
    if (found?.base64Content || found?.fileData) {
      return { data: found.base64Content || found.fileData, dataUrl: found.base64Content || found.fileData, mimeType: found.mimeType || 'image/jpeg', originalName: found.originalName || found.nomFichier || 'document', isArchive: false };
    }
    return null;
  }

  public static async renameStudentDocument(id: string, newName: string): Promise<DocumentScolaire | null> {
    if (isElectron() && api()?.renameStudentDocument) return (await api()?.renameStudentDocument(id, newName)) || null;
    return memUpdate<DocumentScolaire>('documents', id, { originalName: newName, nomFichier: newName } as any);
  }

  public static async wiaScan(entityId?: string, category?: string, entityType: 'STUDENT' | 'STAFF' = 'STUDENT'): Promise<{ success: boolean; canceled?: boolean; base64?: string; mimeType?: string; error?: string } | null> {
    if (isElectron()) return (await api()?.wiaScan?.(entityId, category, entityType)) || null;
    return null;
  }

  public static async seedDatabase(): Promise<{ success: boolean; count?: number; error?: string }> {
    if (isElectron() && (window as any).electronAPI?.ipcRenderer) {
      try {
        return await (window as any).electronAPI.ipcRenderer.invoke('db:seed-data');
      } catch (err: any) {
        return { success: false, error: err.message };
      }
    }
    return { success: false, error: 'Environnement Electron requis.' };
  }

  public static async cleanMockData(): Promise<{ success: boolean; message?: string; error?: string }> {
    if (isElectron() && (window as any).electronAPI?.cleanMockData) {
      try {
        return await (window as any).electronAPI.cleanMockData();
      } catch (err: any) {
        return { success: false, error: err.message };
      }
    }
    // Mode Web / Mémoire
    memoryDb.eleves = [];
    memoryDb.staff = [];
    memoryDb.invoices = [];
    memoryDb.payments = [];
    memoryDb.cotes = [];
    memoryDb.presences = [];
    memoryDb.expenses = [];
    memoryDb.auditLog = [];
    memoryDb.pedagogicalVisits = [];
    memoryDb.schoolInventory = [];
    memoryDb.classes.forEach(c => c.nombreEleves = 0);
    memoryDb.schoolYears.forEach(y => y.nombreElevesTotal = 0);
    try {
      const appSettings = (await LocalDatabaseService.getConfig('app_settings')) || {};
      appSettings.themeConfig = {
        ...(appSettings.themeConfig || {}),
        density: 'compact',
        borderRadius: 'sharp',
        fontScale: 'auto',
        accentColor: '#0284c7',
      };
      await LocalDatabaseService.setConfig('app_settings', appSettings);
    } catch {}
    return { success: true, message: 'Base de données nettoyée avec succès (0 élève, données factices purgées).' };
  }

  // ── RÔLES & PERMISSIONS SYSTEME ───────────────────────────────────────
  public static getPermissionsForRole(role: RôleSystème): RolePermissions {
    return PERMISSIONS_MAP[role] || PERMISSIONS_MAP['ENSEIGNANT'];
  }

  // ── JOURNAL D'AUDIT ─────────────────────────────────────────────────────
  public static async addAuditEntry(entry: Omit<AuditLogEntry, 'id' | 'createdAt'>): Promise<void> {
    const full: AuditLogEntry = {
      ...entry,
      id: typeof crypto !== 'undefined' && (crypto as any).randomUUID ? (crypto as any).randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      createdAt: new Date().toISOString(),
    };
    // Best-effort — never blocks the UI
    try {
      if (isElectron()) {
        await api()?.addAuditEntry(full);
      } else {
        memAdd('auditLog', full);
      }
    } catch (_) {}
  }

  public static async getAuditLog(filters?: { userId?: string; module?: string; action?: string; dateFrom?: string; dateTo?: string }): Promise<AuditLogEntry[]> {
    const items = await safeElectronCall<AuditLogEntry[]>(() => api()?.getAuditLog(filters), 'auditLog');
    if (!filters) return items;
    return items.filter(e => {
      if (filters.userId && e.userId !== filters.userId) return false;
      if (filters.module && e.module !== filters.module) return false;
      if (filters.action && e.action !== filters.action) return false;
      return true;
    });
  }

  /**
   * Wrapper utilitaire — loggue une action en arrière-plan sans bloquer l'UI.
   * Usage: LocalDatabaseService.logAction('PAIEMENT', 'FINANCE', 'TransactionPaiement', id, { montant: 500 })
   */
  public static logAction(
    action: string,
    module: string,
    entite?: string,
    entiteId?: string,
    details?: Record<string, any>
  ): void {
    const user = this._currentUser;
    this.addAuditEntry({
      userId: user?.id,
      userNom: user ? `${user.nom}` : undefined,
      userRole: user?.role,
      action,
      module,
      entite,
      entiteId,
      details,
    }).catch(() => {});
  }

  // ── PARENTS & TUTEURS (CRUD) ──────────────────────────────────────────────
  public static async getParents(): Promise<ParentTuteur[]> {
    return safeElectronCall<ParentTuteur[]>(() => api()?.getParents?.(), 'parents');
  }

  public static async addParent(parent: Omit<ParentTuteur, 'id' | 'creeLe'>): Promise<ParentTuteur> {
    const newParent: ParentTuteur = {
      ...parent,
      id: uuid(),
      enfantsIds: parent.enfantsIds ?? [],
      creeLe: new Date().toISOString(),
    };
    await safeElectronCall(() => api()?.addParent?.(newParent));
    return memAdd<ParentTuteur>('parents', newParent);
  }

  public static async updateParent(id: string, updates: Partial<ParentTuteur>): Promise<ParentTuteur | null> {
    const fromDb = await safeElectronCall<ParentTuteur | null>(() => api()?.updateParent?.(id, updates));
    if (fromDb) return memUpdate<ParentTuteur>('parents', id, fromDb);
    return memUpdate<ParentTuteur>('parents', id, updates);
  }

  public static async deleteParent(id: string): Promise<void> {
    await safeElectronCall(() => api()?.deleteParent?.(id));
    memDelete('parents', id);
  }

  /**
   * Lie un élève à un parent : ajoute l'ID de l'élève dans enfantsIds du parent,
   * et met à jour le champ parentId de l'élève.
   */
  public static async lierEleveParent(eleveId: string, parentId: string): Promise<void> {
    const parents = memGet<ParentTuteur>('parents');
    const parent = parents.find((p) => p.id === parentId);
    if (parent) {
      const ids = Array.from(new Set([...(parent.enfantsIds ?? []), eleveId]));
      await this.updateParent(parentId, { enfantsIds: ids });
    }
    await this.updateEleve(eleveId, { parentId } as any);
  }

  /**
   * Dé-lie un élève d'un parent (lors de changement de parent ou suppression).
   */
  public static async delierEleveParent(eleveId: string, parentId: string): Promise<void> {
    const parents = memGet<ParentTuteur>('parents');
    const parent = parents.find((p) => p.id === parentId);
    if (parent) {
      const ids = (parent.enfantsIds ?? []).filter((id) => id !== eleveId);
      await this.updateParent(parentId, { enfantsIds: ids });
    }
  }

  // ── RETENUE ABSENCES NON APPROUVÉES ──────────────────────────────────────
  /**
   * Calcule la retenue sur salaire pour les absences REFUSÉES (non justifiées)
   * d'un membre du personnel pour un mois donné.
   * @param staffId  ID du personnel
   * @param mois     Mois ciblé ex: "2026-03" (YYYY-MM)
   * @param leaves   Liste des congés/absences (passée pour éviter double fetch)
   * @param membre   Données du personnel (salaire, taux)
   * @returns { joursAbsents: number, montantRetenue: number }
   */
  public static calculerRetenueAbsences(
    staffId: string,
    mois: string,
    leaves: Array<{ staffId: string; statut: string; impactePaie?: boolean; dateDebut: string; dateFin: string; nombreJours: number }>,
    membre: Pick<MembrePersonnel, 'salaireBase' | 'modeRemuneration' | 'tauxHoraireBase' | 'volumeHoraireHebdo'>
  ): { joursAbsents: number; montantRetenue: number } {
    const absencesRefusees = leaves.filter((l) => {
      if (l.staffId !== staffId) return false;
      if (l.statut !== 'REFUSE') return false;
      if (l.impactePaie === false) return false; // exclues manuellement
      // Vérifie si l'absence est dans le mois ciblé
      const debut = l.dateDebut.slice(0, 7);
      const fin = l.dateFin.slice(0, 7);
      return debut <= mois && fin >= mois;
    });

    const joursAbsents = absencesRefusees.reduce((sum, l) => sum + (l.nombreJours || 1), 0);

    let montantRetenue = 0;
    if (membre.modeRemuneration === 'TAUX_HORAIRE' && membre.tauxHoraireBase) {
      const heuresParJour = membre.volumeHoraireHebdo ? Math.round(membre.volumeHoraireHebdo / 5) : 6;
      montantRetenue = membre.tauxHoraireBase * heuresParJour * joursAbsents;
    } else {
      montantRetenue = (membre.salaireBase / 30) * joursAbsents;
    }

    return { joursAbsents, montantRetenue: Math.round(montantRetenue * 100) / 100 };
  }

  public static async clearAuditLog(): Promise<boolean> {
    if (isElectron()) {
      return Boolean(await api()?.clearAuditLog?.());
    }
    memoryDb.auditLog = [];
    saveFallbackStorage('auditLog', []);
    return true;
  }

  // ── CONGÉS & ABSENCES DU PERSONNEL (SQLITE + MIGRATION TRANSPARENTE) ──────
  public static async getStaffLeaves(filters?: {
    staffId?: string;
    statut?: string;
    type?: string;
    schoolYearId?: string;
  }): Promise<CongePersonnel[]> {
    let items = await safeElectronCall<CongePersonnel[]>(
      () => api()?.getStaffLeaves?.(filters),
      'staffLeaves'
    );

    // Migration transparente si `app_config` contient encore `staff_leaves`
    if ((!items || items.length === 0) && (!filters || Object.keys(filters).length === 0)) {
      try {
        const legacy = await this.getConfig('staff_leaves');
        if (Array.isArray(legacy) && legacy.length > 0) {
          const migrated: CongePersonnel[] = [];
          for (const raw of legacy) {
            if (!raw || !raw.id) continue;
            const saved = await this.saveStaffLeave(raw);
            if (saved) migrated.push(saved);
          }
          items = migrated;
        }
      } catch (e) {
        console.warn('[LocalDatabaseService.getStaffLeaves] Migration legacy staff_leaves:', e);
      }
    }

    const list = items || [];
    if (!filters) return list;
    return list.filter((l) => {
      if (filters.staffId && l.staffId !== filters.staffId) return false;
      if (filters.statut && filters.statut !== 'ALL' && l.statut !== filters.statut) return false;
      if (filters.type && (l.typeConge || l.type) !== filters.type) return false;
      if (filters.schoolYearId && l.schoolYearId && l.schoolYearId !== filters.schoolYearId) return false;
      return true;
    });
  }

  public static async saveStaffLeave(leave: Partial<CongePersonnel> & { staffId: string }): Promise<CongePersonnel> {
    const normalized: CongePersonnel = {
      id: leave.id || `leave_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      staffId: leave.staffId,
      nomPersonnel: leave.nomPersonnel || leave.staffName || 'Personnel',
      staffName: leave.staffName || leave.nomPersonnel || 'Personnel',
      rolePersonnel: leave.rolePersonnel || leave.staffRole || 'ENSEIGNANT',
      staffRole: leave.staffRole || leave.rolePersonnel || 'ENSEIGNANT',
      typeConge: (leave.typeConge || leave.type || 'ANNUEL') as CongePersonnel['typeConge'],
      type: leave.type || leave.typeConge || 'ANNUEL',
      dateDebut: leave.dateDebut || new Date().toISOString().split('T')[0],
      dateFin: leave.dateFin || leave.dateDebut || new Date().toISOString().split('T')[0],
      nombreJours: leave.nombreJours ?? leave.nbJours ?? 1,
      nbJours: leave.nbJours ?? leave.nombreJours ?? 1,
      motif: leave.motif || '',
      statut: leave.statut || 'EN_ATTENTE',
      remplacant: leave.remplacant,
      commentaireAdmin: leave.commentaireAdmin,
      approuvePar: leave.approuvePar,
      dateDemande: leave.dateDemande || new Date().toISOString().split('T')[0],
      schoolYearId: leave.schoolYearId,
      documentJustificatifUrl: leave.documentJustificatifUrl,
      documentJustificatifNom: leave.documentJustificatifNom,
      impactePaie: leave.impactePaie,
    };
    const fromDb = await safeElectronCall<CongePersonnel | null>(() => api()?.saveStaffLeave?.(normalized));
    const stored = fromDb || normalized;
    return memAdd<CongePersonnel>('staffLeaves', stored);
  }

  public static async deleteStaffLeave(id: string): Promise<void> {
    await safeElectronCall(() => api()?.deleteStaffLeave?.(id));
    memDelete('staffLeaves', id);
  }

  // ── SESSIONS DE DÉLIBÉRATION OFFICIELLES EPST ─────────────────────────────
  public static async getDeliberations(filters?: {
    schoolYearId?: string;
    classId?: string;
    periode?: string;
    statut?: string;
  }): Promise<DeliberationSession[]> {
    const items = await safeElectronCall<DeliberationSession[]>(
      () => api()?.getDeliberations?.(filters),
      'deliberations'
    );
    const list = items || [];
    if (!filters) return list;
    return list.filter((d) => {
      if (filters.schoolYearId && d.schoolYearId !== filters.schoolYearId) return false;
      if (filters.classId && d.classId !== filters.classId) return false;
      if (filters.periode && d.periode !== filters.periode) return false;
      if (filters.statut && d.statut !== filters.statut) return false;
      return true;
    });
  }

  public static async saveDeliberation(session: DeliberationSession): Promise<DeliberationSession> {
    const existingList = memGet<DeliberationSession>('deliberations');
    const match = existingList.find(
      (d) =>
        d.schoolYearId === session.schoolYearId &&
        d.classId === session.classId &&
        d.periode === (session.periode || 'ANNUEL')
    );
    const payload: DeliberationSession = {
      ...session,
      id: match?.id || session.id || `delib_${Date.now()}`,
      periode: session.periode || 'ANNUEL',
      updatedAt: new Date().toISOString(),
    };
    const fromDb = await safeElectronCall<DeliberationSession | null>(() => api()?.saveDeliberation?.(payload));
    const stored = fromDb || payload;
    return memAdd<DeliberationSession>('deliberations', stored);
  }

  public static async deleteDeliberation(id: string): Promise<void> {
    await safeElectronCall(() => api()?.deleteDeliberation?.(id));
    memDelete('deliberations', id);
  }

  // ── CAHIER DES VISITES PÉDAGOGIQUES & INSPECTION EPST ─────────────────────
  public static async getPedagogicalVisits(filters?: {
    schoolYearId?: string;
    enseignantId?: string;
    classeId?: string;
    typeVisiteur?: string;
  }): Promise<VisitePedagogiqueEPST[]> {
    const items = await safeElectronCall<VisitePedagogiqueEPST[]>(
      () => api()?.getPedagogicalVisits?.(filters),
      'pedagogicalVisits'
    );
    const list = items || [];
    if (!filters) return list;
    return list.filter((v) => {
      if (filters.schoolYearId && v.schoolYearId && v.schoolYearId !== filters.schoolYearId) return false;
      if (filters.enseignantId && v.enseignantId !== filters.enseignantId) return false;
      if (filters.classeId && v.classeId !== filters.classeId) return false;
      if (filters.typeVisiteur && v.typeVisiteur !== filters.typeVisiteur) return false;
      return true;
    });
  }

  public static async savePedagogicalVisit(visit: VisitePedagogiqueEPST): Promise<VisitePedagogiqueEPST> {
    const payload: VisitePedagogiqueEPST = {
      ...visit,
      id: visit.id || `visite_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      dateVisite: visit.dateVisite || new Date().toISOString().split('T')[0],
      typeVisiteur: visit.typeVisiteur || 'CHEF_ETABLISSEMENT',
      appreciationGlobale: visit.appreciationGlobale || 'BIEN',
    };
    const fromDb = await safeElectronCall<VisitePedagogiqueEPST | null>(() =>
      api()?.savePedagogicalVisit?.(payload)
    );
    const stored = fromDb || payload;
    return memAdd<VisitePedagogiqueEPST>('pedagogicalVisits', stored);
  }

  public static async deletePedagogicalVisit(id: string): Promise<void> {
    await safeElectronCall(() => api()?.deletePedagogicalVisit?.(id));
    memDelete('pedagogicalVisits', id);
  }

  // ── REGISTRE D'INVENTAIRE DU MATÉRIEL & MOBILIER SCOLAIRE ─────────────────
  public static async getSchoolInventory(filters?: {
    schoolYearId?: string;
    categorie?: string;
    etat?: string;
  }): Promise<ArticleInventaireScolaire[]> {
    const items = await safeElectronCall<ArticleInventaireScolaire[]>(
      () => api()?.getSchoolInventory?.(filters),
      'schoolInventory'
    );
    const list = items || [];
    if (!filters) return list;
    return list.filter((i) => {
      if (filters.schoolYearId && i.schoolYearId && i.schoolYearId !== filters.schoolYearId) return false;
      if (filters.categorie && i.categorie !== filters.categorie) return false;
      if (filters.etat && i.etat !== filters.etat) return false;
      return true;
    });
  }

  public static async saveInventoryItem(item: ArticleInventaireScolaire): Promise<ArticleInventaireScolaire> {
    const id = item.id || `inv_item_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const payload: ArticleInventaireScolaire = {
      ...item,
      id,
      codeInventaire: item.codeInventaire || `INV-${id.slice(-6).toUpperCase()}`,
      categorie: item.categorie || 'MOBILIER',
      quantite: Number(item.quantite) || 1,
      etat: item.etat || 'BON',
      valeurUnitaire: Number(item.valeurUnitaire) || 0,
      devise: item.devise || 'USD',
    };
    const fromDb = await safeElectronCall<ArticleInventaireScolaire | null>(() =>
      api()?.saveInventoryItem?.(payload)
    );
    const stored = fromDb || payload;
    return memAdd<ArticleInventaireScolaire>('schoolInventory', stored);
  }

  public static async deleteInventoryItem(id: string): Promise<void> {
    await safeElectronCall(() => api()?.deleteInventoryItem?.(id));
    memDelete('schoolInventory', id);
  }
}

