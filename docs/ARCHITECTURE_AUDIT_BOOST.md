# ARCHITECTURE AUDIT & BOOST PLAN — ECOLISA (PHASE 1)

**Auteur :** CTO & Principal System Architect (`cto-architect`)  
**Date :** 2026-11-07  
**Périmètre :**
1. Audit global & amélioration complète (Architecture, UI/UX, multi-devises, persistance SQLite)
2. Scolarité & Académique (Bulletins EPST, Délibérations, Palmarès, Horaires, Réinscriptions)
3. Finances, Facturation, Caisse & Paie RH (Conformité multi-devises stricte selon `AGENTS.md`, reçus, budgets, impayés)
4. Moteur de Documents Officiels EPST (Registres réglementaires, PV, Cahier des visites, Inventaire)

---

## 1. Vue d'Ensemble de l'Architecture & Flux de Données Cible

```mermaid
flowchart TD
  subgraph Renderer["Renderer Process (React 19 + TypeScript)"]
    UI_ACAD["Modules Académiques\n(Students, Grades, Deliberation, Schedule, BulletinCTBE)"]
    UI_FIN["Modules Financiers & RH\n(Fees, Invoices, Cash, Payroll, Budget, ExpenseNotes, Accounting)"]
    UI_DOC["Moteur de Documents EPST\n(DocumentEngine, DocumentGeneratorModal, Registres EPST)"]
    HOOK_CFG["useSchoolConfig()\n(currency, referenceCurrency, exchangeRate, format, convert)"]
    UTIL_CUR["currency.ts & financeCalculations.ts\n(convertCurrency, formatCurrency, getInvoiceTotal, getInvoicePaid)"]
    LDB["LocalDatabaseService\n(src/services/localDatabase.ts)"]
  end

  subgraph Bridge["ContextBridge (electron/preload.cjs)"]
    PRELOAD["window.electronAPI\n(Canaux IPC typés & sécurisés)"]
  end

  subgraph Main["Main Process (electron/main.cjs)"]
    IPC["ipcMain.handle('db-*')\nTransactions atomiques SQLite + OHADA"]
    SQLITE[("SQLite (better-sqlite3)\necolisa.db (WAL, FK=ON)")]
  end

  UI_ACAD --> HOOK_CFG
  UI_FIN --> HOOK_CFG
  UI_DOC --> HOOK_CFG
  HOOK_CFG --> UTIL_CUR
  UI_ACAD --> LDB
  UI_FIN --> LDB
  UI_DOC --> LDB
  LDB <--> PRELOAD
  PRELOAD <--> IPC
  IPC <--> SQLITE
```

---

## 2. Audit Exhaustif des Écarts Critiques (Fichiers & Lignes Exactes)

### 2.1. Chantier 1 — Persistance SQLite & Pont IPC (`electron/main.cjs` ↔ `preload.cjs` ↔ `localDatabase.ts`)

| ID | Sévérité | Fichier & Lignes | Description précise de l'anomalie | Impact Métier |
| :--- | :---: | :--- | :--- | :--- |
| **DB-01** | **CRITIQUE (P0)** | `electron/preload.cjs#L50-L54`<br>`electron/main.cjs#L1969`<br>`src/services/localDatabase.ts#L1000-L1007` | `main.cjs:1969` déclare `ipcMain.handle('db-update-subject')` et `localDatabase.ts:1002` appelle `api()?.updateSubject?.(id, updates)`, mais **`updateSubject` est totalement absent de `preload.cjs:50-54`** (seuls `getSubjects`, `addSubject`, `deleteSubject` sont exposés). | Toute modification d'une matière (attribution d'enseignant, modification des maxima EPST ou coefficients) n'est écrite que dans `memoryDb` et **disparaît au redémarrage d'Electron**. |
| **DB-02** | **CRITIQUE (P0)** | `electron/preload.cjs#L196-L197`<br>`electron/main.cjs#L2448-L2460`<br>`src/services/localDatabase.ts#L2452-L2478` | `main.cjs:2448` et `2456` définissent `db-add-audit-entry` et `db-clear-audit-log`, mais **`preload.cjs:196-197` n'expose que `getAuditLog`** (`addAuditEntry` et `clearAuditLog` manquent). | **Aucune entrée du journal d'audit (`audit_log`) n'est jamais enregistrée dans SQLite** en production Electron. |
| **DB-03** | **CRITIQUE (P0)** | `src/services/localDatabase.ts#L2507-L2531`<br>`electron/main.cjs#L334-L535`<br>`electron/preload.cjs#L1-L202` | `localDatabase.ts:2507-2531` appelle `api()?.getParents`, `addParent`, `updateParent`, `deleteParent`. **Il n'existe ni table `parents` dans `main.cjs` ni handlers IPC dans `main.cjs`/`preload.cjs`**. | Les fiches Parents/Tuteurs (`ParentTuteur`) sont stockées uniquement en mémoire volatile (`memoryDb`) et perdues à la fermeture. |
| **DB-04** | **CRITIQUE (P0)** | `electron/main.cjs#L2169-L2172` | Dans `db-reset-financial-data` (`main.cjs:2150-2175`), la ligne `2169` exécute `DELETE FROM depenses` (alors que la table SQLite s'appelle `expenses` à la ligne `407`) et la ligne `2172` exécute `DELETE FROM fiche_paie` (alors que la table s'appelle `fiches_paie` à la ligne `432`). | **Crash SQLite (`SqliteError: no such table: depenses`)** lors de la réinitialisation des données financières. |
| **DB-05** | **CRITIQUE (P0)** | `electron/main.cjs#L2194`<br>`electron/main.cjs#L2390` | Dans `db-reimburse-staff-expense-note` (`main.cjs:2390`), `insertEcriture({ date:dateRemboursement, reference:id, ... })` est appelée avec **un objet unique** alors que `function insertEcriture(journalCode, date, reference, libelle, lignes, devise)` (`main.cjs:2194`) attend **6 arguments positionnels**. | `lignes` vaut `undefined`, `insertEcriture` retourne `null` silencieusement : **aucune écriture comptable OHADA n'est générée lors du remboursement d'une note de frais**. |
| **DB-06** | **MAJEUR (P1)** | `src/services/localDatabase.ts#L2272-L2339`<br>`electron/preload.cjs#L164-L174`<br>`electron/main.cjs#L471-L482` | `localDatabase.ts:2272-2339` appelle `getStaffDocuments`, `uploadStaffDocument`, `deleteStaffDocument`, `readStaffDocument`, `renameStaffDocument`, `importStaffDocuments`, `importStaffFolder`, `importStaffImage`, `compressStaffDocuments`. **Aucun de ces canaux n'existe dans `preload.cjs` ni `main.cjs`**. | La GED du personnel (CV, diplômes, contrats scannés) ne fonctionne pas en mode Electron. |
| **DB-07** | **MAJEUR (P1)** | `src/components/administration/LeavesManager.tsx#L69-L100` | Les congés et absences RH (`CongePersonnel`) sont stockés sous forme d'un tableau JSON monolithique dans `app_config` (`key = 'staff_leaves'`). | Pas d'intégrité référentielle, pas de filtrage SQLite par `staff_id` ou période, et non synchronisé avec le calcul automatique des retenues sur paie (`calculerRetenueAbsences` qui lit `presences_personnel`). |
| **DB-08** | **MAJEUR (P1)** | `src/components/academic/DeliberationManager.tsx#L94-L95`<br>`src/components/academic/DeliberationManager.tsx#L220-L250` | Les règles de délibération (`DeliberationRules`), les repêchages manuels (`manualOverrides`) et les PV de jury ne disposent d'aucune table SQLite dédiée (`deliberations`). Seul l'état final de chaque élève est écrasé dans `eleves.data_json`. | Si l'utilisateur quitte l'onglet Délibérations avant d'appliquer ou souhaite rééditer un PV officiel archivé avec la composition du jury et les règles appliquées, l'historique de session est perdu. |
| **DB-09** | **MODÉRÉ (P2)** | `src/services/offlineStorage.ts#L3-L105`<br>`src/components/finance/ReportsTab.tsx#L596-L613` | Utilisation directe de `localStorage.getItem/setItem` pour `ecolisa_licence_offline`, `ecolisa_file_attente`, et `ecolisa_financial_notifications` au lieu de SQLite (`app_config` ou table dédiée). | Données non sauvegardées lors d'un backup du fichier `ecolisa.db` (`backupDatabase`). |

---

### 2.2. Chantier 2 — Conformité Multi-Devises Stricte (`AGENTS.md`)

| ID | Sévérité | Fichier & Lignes | Violation Multi-Devises Identifiée | Correction Requise |
| :--- | :---: | :--- | :--- | :--- |
| **CUR-01** | **CRITIQUE (P0)** | `src/components/finance/PayslipModal.tsx#L82-L90`<br>`src/components/finance/PayslipModal.tsx#L113-L119` | `totals` (lignes 82–90) convertit `draft.salaireBase` et `draft.lignes` vers `currency` (la devise d'affichage active), puis `handleSave` (lignes 113–118) écrase `salaireBrut`, `totalPrimes`, `totalDeductions`, `totalAvances`, `salaireNet` dans `draft` **sans changer `draft.devise`** ! Si `draft.devise === 'USD'` et que l'utilisateur affiche l'interface en `CDF` (taux 2800), enregistrer la fiche stocke `salaireNet = 1 400 000` avec `devise = 'USD'` ! | Calculer les totaux de sauvegarde dans la devise intrinsèque de la fiche (`draft.devise`) : `convertCurrency(l.montant, l.devise, draft.devise, exchangeRate)`, et utiliser `fmt(val, draft.devise)` pour l'affichage dans l'UI. |
| **CUR-02** | **CRITIQUE (P0)** | `electron/main.cjs#L2300-L2305` | Dans `db-add-expense`, la requête `INSERT OR REPLACE INTO expenses (id,motif,montant,categorie,valide_par,date_depense,mode_paiement,piece_justificative)` **omet la colonne `devise`** (qui prend alors la valeur par défaut `'USD'` définie ligne 411), alors que l'écriture OHADA ligne 2309 utilise bien `e.devise || 'USD'`. | Inclure `devise` dans le `INSERT OR REPLACE INTO expenses` (`e.devise || 'USD'`) et dans `db-update-expense`. |
| **CUR-03** | **CRITIQUE (P0)** | `electron/main.cjs#L2058`<br>`electron/main.cjs#L2098`<br>`src/services/localDatabase.ts#L1321` | Dans `db-add-invoice` (`main.cjs:2058`), `db-update-invoice` (`main.cjs:2098`) et `generateInvoicesForFeeType` (`localDatabase.ts:1321`), le total de la facture est calculé par `lignes.reduce((a, l) => a + (l.montant || 0), 0)` **sans convertir `l.devise` vers `inv.devise`**. | Convertir chaque ligne dans la devise de la facture (`inv.devise`) via le taux de change configuré (`getConfiguredExchangeRate(db)`) avant d'additionner `montant_total`. |
| **CUR-04** | **MAJEUR (P1)** | `src/components/finance/InvoiceTab.tsx#L208`<br>`src/components/finance/InvoiceTab.tsx#L224-L226` | À la ligne `208` (`inv.montantTotal >= amountMin`) et aux lignes `224-226` (tri sur `montantTotal`), `inv.montantTotal` est comparé directement sans `getInvoiceTotal(inv, currency)`, mélangeant des factures en `USD` et en `CDF`. | Utiliser `const invTotal = getInvoiceTotal(inv, currency);` pour le filtre `amountMin`/`amountMax` et pour le tri `case 'montantTotal'`. |
| **CUR-05** | **MAJEUR (P1)** | `src/components/finance/CashTab.tsx#L195-L196` | Tri par montant dans le journal de caisse : `case 'montant': res = a.montant - b.montant;` compare des montants bruts sans convertir `a.devise` et `b.devise` vers `currency`. | Remplacer par `convertCurrency(a.montant, a.devise, currency, exchangeRate) - convertCurrency(b.montant, b.devise, currency, exchangeRate)`. |
| **CUR-06** | **MAJEUR (P1)** | `src/components/academic/AcademicManager.tsx#L1381-L1439`<br>`src/components/academic/AcademicManager.tsx#L1662-L1663` | Symboles `$` codés en dur dans l'assistant de création d'année scolaire : `Frais d'Inscription ($)`, `Frais Connexion ($)`, `Frais de Réinscription ($)` (L1402), `Frais Carte d'Élève ($)` (L1413), `Montant en $` (L1438) et affichage brut `Inscription : $${newFraisInscription}` (L1662-1663). | Utiliser `currency` et `fmt(newFraisInscription, currency)` de `useSchoolConfig()`. |
| **CUR-07** | **MAJEUR (P1)** | `src/components/administration/TeacherManager.tsx#L91` | `const totalPayroll = staff.reduce((acc, s) => acc + (s.salaireBase || 0), 0);` additionne tous les salaires de base sans convertir `s.devise` vers `currency` (alors que `PayrollTab.tsx:136` utilise bien `convertCurrency`). | Utiliser `useSchoolConfig()` et `staff.reduce((acc, s) => acc + convertCurrency(s.salaireBase || 0, s.devise || 'USD', currency, exchangeRate), 0)`. |
| **CUR-08** | **MAJEUR (P1)** | `src/services/localDatabase.ts#L2569-L2596` | `calculerRetenueAbsences(staffId, mois)` retourne un `number` calculé dans la devise du membre (`membre.devise`), sans retourner la devise ni convertir vers la devise de la fiche de paie. | Faire retourner `{ montant: number; devise: string; joursAbsents: number; heuresManquees: number }` par `calculerRetenueAbsences`. |

---

### 2.3. Chantier 3 — Scolarité & Académique (Bulletins EPST, Délibérations, Palmarès, Horaires, Réinscriptions)

1. **Code mort & doublons dans `AcademicManager.tsx`** :
   - `src/components/academic/AcademicManager.tsx#L222-L1879` contient ~1 650 lignes de composants internes obsolètes (`StudentsTab`, `ClassesTab`, `SubjectsTab`, `LegacySchoolYearsTab`, `TeachersTab`, `ScheduleTab`, `GradesTab`) qui ne sont plus jamais rendus par `renderTab()` (lignes 1903–1916).
2. **Réinscriptions & Promotion de Cohorte (`StudentsManager.tsx` & `DeliberationManager.tsx`)** :
   - Il manque un workflow transactionnel de Réinscription / Passage de classe permettant de promouvoir en lot ou individuellement les élèves admis vers la classe supérieure (`targetClassId`) et la nouvelle année scolaire (`targetSchoolYearId`), tout en archivant l'entrée dans `historiqueInscriptions` et en générant optionnellement la facture de frais de réinscription.
3. **Palmarès Officiel EPST & Bulletins (`GradesManager.tsx`, `DeliberationManager.tsx`, `BulletinCTBEModal.tsx`)** :
   - `BulletinCTBEModal.tsx:214-217` calcule `deliberationResult` avec `DEFAULT_DELIBERATION_RULES` codé en dur au lieu de charger les règles de délibération sauvegardées pour l'année/classe.
   - Le Palmarès annuel officiel EPST (classement par pourcentage décroissant, mentions EPST, statistiques Filles/Garçons) doit pouvoir être généré en PDF/Impression officielle.

---

### 2.4. Chantier 4 — Moteur de Documents Officiels EPST (`DocumentEngine.tsx`, `DocumentGeneratorModal.tsx`, `documentTemplates.ts`)

1. **15 documents sur 16 bloqués en `comingSoon: true` dans `DocumentEngine.tsx`** :
   - Dans `src/components/documents/DocumentEngine.tsx#L33-L58`, seule la carte `liste-eleves` (`LISTE_ELEVES`) est active !
   - Même `CERTIFICAT_SCOLARITE`, pourtant déjà codé dans `DocumentGeneratorModal.tsx`, est resté bloqué avec `comingSoon: true`.
2. **Registres Réglementaires EPST à activer et persister** :
   - **Registre Matricule des Élèves** (`REGISTRE_MATRICULE`)
   - **Procès-Verbal de Délibération & Palmarès Officiel** (`PV_DELIBERATION`, `PALMARES_ANNUEL`)
   - **Cahier des Visites Pédagogiques & Inspection** (`CAHIER_VISITES`, table SQLite `pedagogical_visits`)
   - **Registre d'Inventaire du Matériel & Mobilier Scolaire** (`INVENTAIRE_SCOLAIRE`, table SQLite `school_inventory`)
   - **Documents Financiers, RH & Vie Scolaire** (`RECU_PAIEMENT`, `FACTURE_FRAIS`, `JOURNAL_CAISSE`, `ETAT_FINANCIER`, `CONTRAT_ENSEIGNANT`, `ATTESTATION_ADMIN`, `FICHE_PRESENCE`, `FICHE_CONDUITE`, `AUTORISATION_SORTIE`, `FICHE_MEDICALE`).

---

## 3. Contrats d'Architecture (Types, Schéma SQLite & Canaux IPC)

### 3.1. Nouveaux Contrats TypeScript à ajouter dans `src/types/index.ts`

```typescript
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
```
