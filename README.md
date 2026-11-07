# 🎓 ECOLISA — ERP Scolaire Offline-First (Normes EPST RDC & Comptabilité OHADA)

**Ecolisa** est une plateforme progicielle de gestion intégrée (ERP) Desktop **Offline-First**, spécialement conçue pour les établissements d'enseignement maternel, primaire, secondaire (CTEB / Éducation de Base & Humanités Générales, Pédagogiques et Techniques) en **République Démocratique du Congo (RDC)**.

Propulsée par **Electron**, **React 18**, **TypeScript**, **Tailwind CSS** et **SQLite (`better-sqlite3` en mode WAL)**, l'application garantit une autonomie opérationnelle complète sans dépendance réseau, une conformité réglementaire stricte avec les directives du **Ministère de l'EPST (Enseignement Primaire, Secondaire et Technique)**, ainsi qu'une rigueur financière et comptable alignée sur le **référentiel SYSCOHADA révisé** en environnement multi-devises (**USD**, **CDF**, **EUR**, **FCFA/XAF**).

---

## 🏗️ Architecture Système & Flux de Données

Ecolisa repose sur une architecture **Desktop Isolée à 3 Niveaux** (Renderer UI ↔ Pont IPC Sécurisé `contextBridge` ↔ Processus Principal Electron & Moteur Relationnel SQLite), complétée par une couche d'abstraction asynchrone (`storageService` / `useSchoolConfig`) assurant la réactivité temps réel de l'interface.

```mermaid
flowchart TB
    subgraph Renderer["🖥️ Processus Renderer (React 18 + TypeScript + Tailwind CSS)"]
        UI_Acad["📚 Pôle Académique & EPST\n(Bulletins, Cotes, Délibérations, Horaires)"]
        UI_Fin["💰 Pôle Finances, Paie RH & OHADA\n(Facturation, Caisse, Paie, Grand Livre)"]
        UI_Docs["📄 Moteur Documentaire EPST\n(19 Modèles & Registres Officiels)"]
        CurrencyEngine["💱 Moteur Multi-Devises Strict\n(formatCurrency / convertCurrency)"]
        StorageFacade["🔄 Couche d'Accès Unifiée\n(storageService.ts & Contextes React)"]
    end

    subgraph IPCBridge["🔒 Isolation ContextBridge (electron/preload.cjs)"]
        ElectronAPI["window.electronAPI\n(Canaux IPC Typés & Sécurisés)"]
    end

    subgraph MainProcess["⚙️ Processus Principal Electron (electron/main.cjs)"]
        IPCHandlers["Contrôleurs IPC & Validation Métier"]
        AuthCrypto["🔐 Sécurité & Cryptographie\n(scrypt + Sel Aléatoire + HWID)"]
        PrintScan["🖨️ Périphériques Locaux\n(Imprimantes A4/Thermiques 80mm & Scanner WIA)"]
        ExportEngine["📦 Générateurs Multi-Formats\n(PDF html2pdf/jsPDF, Word .docx, Excel .xlsx)"]
    end

    subgraph Persistence["🗄️ Persistance Locale SQLite (better-sqlite3 — Mode WAL)"]
        DB_Core[("Base SQLite : ecolisa.db\n• Scolarité (eleves, classes, cotes, deliberations)\n• Finances (invoices, payments, cash_operations)\n• Comptabilité OHADA (comptes, journaux, ecritures)\n• RH (staff, fiches_paie, staff_leaves)\n• Réglementaire EPST (pedagogical_visits, school_inventory)\n• Sécurité (users, audit_log, backups)")]
    end

    UI_Acad --> CurrencyEngine
    UI_Fin --> CurrencyEngine
    UI_Docs --> CurrencyEngine
    UI_Acad --> StorageFacade
    UI_Fin --> StorageFacade
    UI_Docs --> StorageFacade

    StorageFacade <==>|"Appels IPC Asynchrones (ipcRenderer.invoke)"| ElectronAPI
    ElectronAPI <==>|"Canaux db-* / print:* / documents-*"| IPCHandlers

    IPCHandlers --> AuthCrypto
    IPCHandlers --> PrintScan
    IPCHandlers --> ExportEngine
    IPCHandlers <==>|"Transactions ACID Synchrones"| DB_Core
```

---

## 🚀 Les 4 Piliers Fonctionnels d'Ecolisa

### 1. 📚 Scolarité & Académique conforme EPST RDC
Gestion intégrale du cycle de vie académique des élèves, de l'inscription initiale à la diplomation, selon les grilles horaires et pondérations officielles de l'EPST :
- **Bulletins Scolaires Officiels Multi-Cycles** :
  - **Maternelle** : Évaluation qualitative et appréciations par domaine d'éveil.
  - **Primaire & CTEB (7e / 8e Éducation de Base)** : Calcul automatisé des moyennes par période (1ère à 4ème période), examens semestriels et totaux généraux pondérés.
  - **Humanités (Secondaire Général, Pédagogique & Technique)** : Prise en charge des maxima spécifiques par branche (10, 20, 40, 50, 100 pts), calcul des pourcentages, mention automatique (*Élite, Distinction, Satisfaction, Ajourné, Refusé*) et génération de **QR Codes de vérification infalsifiables**.
- **Délibérations Officielles & Procès-Verbaux (PV)** :
  - Simulation et application des règles de jury (repêchage par seuil de tolérance, décision en réunion plénière).
  - **Persistance SQLite dédiée (`deliberations`)** : Verrouillage des sessions de délibération validées, historisation des décisions par élève et génération du **Procès-Verbal Officiel de Délibération** prêt pour signature par le jury et le Chef d'Établissement.
- **Saisie des Cotes & Observations Pédagogiques** :
  - Grille de saisie rapide par épreuve (`epreuves`, `cotes`) avec contrôle temps réel de dépassement du maximum de la branche.
  - **Persistance des observations individuelles (`observation`)** par cote et par élève directement dans SQLite.
- **Emploi du Temps & Détection de Conflits Horaires** :
  - Planification hebdomadaire par classe, enseignant et salle physique (`schedules`, `schedule_time_slots`, `salles`).
  - **Algorithme de détection proactive de conflits** empêchant la double affectation d'un même enseignant ou d'une même salle sur un créneau simultané.
- **Réinscriptions Intelligentes N+1** :
  - Assistant de passage de classe automatisé vers l'année scolaire suivante ($N+1$) basé sur les décisions de délibération (*Admis* → promotion en classe supérieure, *Ajourné* → redoublement dans le même niveau), avec contrôle des arriérés financiers.

---

### 2. 💰 Finances, Facturation, Caisse, Paie RH & Comptabilité OHADA
Un moteur financier de classe entreprise conçu pour la réalité économique multi-devises de la RDC :
- **Conformité Stricte Multi-Devises (`AGENTS.md`)** :
  - **Zéro symbole monétaire codé en dur** : Tous les montants passent exclusivement par `formatCurrency(montant, deviseCible, deviseSource)` et `convertCurrency(montant, source, cible)` (`src/utils/currency.ts`) pilotés par `useSchoolConfig()`.
  - Tous les totaux, soldes, ratios de recouvrement, bilans de caisse et agrégats budgétaires convertissent individuellement chaque ligne vers la devise d'affichage active (**USD**, **CDF**, **EUR**, **FCFA**) avant sommation.
- **Facturation Scolaire, Recouvrement & Caisse** :
  - Frais scolaires paramétrables par cycle/classe et par tranche (`fee_types`, `invoices`, `payments`).
  - Reçus de paiement normalisés pour imprimantes thermiques **80mm (POS)** et **A4**, journal de caisse quotidien (`cash_operations`) et suivi des notes de frais du personnel (`staff_expense_notes`).
- **Paie RH Multi-Devises & Gestion des Congés SQLite** :
  - Génération des **Fiches de Paie (`fiches_paie`)** intégrant salaire de base, primes (transport, logement, ancienneté, fonction), retenues sociales/fiscales (**CNSS / INSS**, **IPR**, avances sur salaire) et **export PDF individuel ou groupé** avec conversion multi-devises automatique.
  - **Gestion complète des Congés & Absences du Personnel (`staff_leaves`)** persistée dans SQLite (congé annuel, maladie, maternité, circonstance) avec workflow de validation et décompte des jours.
- **Comptabilité Générale SYSCOHADA** :
  - Plan comptable OHADA complet (`comptes` classes 1 à 8), journaux auxiliaires (`journaux` : Caisse, Banque, Opérations Diverses, Scolarité), saisie d'écritures en partie double équilibrée (`ecritures`), Grand Livre, Balance Générale et suivi d'exécution budgétaire (`budgets`).

---

### 3. 📄 Moteur de Documents Officiels EPST (19 Modèles & Registres Réglementaires)
Ecolisa embarque un centre d'édition réglementaire couvrant **19 documents et registres officiels de l'EPST**, alimentés dynamiquement par la base SQLite et exportables en **PDF Haute Définition**, **Word (`.docx`)** et **Excel (`.xlsx`)** :

| Catégorie Réglementaire | Documents & Registres Officiels Actifs (19) | Persistance & Exports |
| :--- | :--- | :--- |
| **1. Dossiers & Attestations Élèves (8)** | • Certificat de Scolarité / Fréquentation<br>• Attestation de Réussite<br>• Attestation de Bonne Conduite & Mœurs<br>• Billet d'Entrée / Sortie & Autorisation<br>• Fiche Individuelle d'Inscription<br>• Carte d'Élève Officielle (avec QR Code)<br>• Bulletin de Transfert / Exeat<br>• Relevé Historique des Cotes | Données élèves/cotes temps réel<br>Exports **PDF, DOCX, XLSX** |
| **2. Rapports Académiques & Jurys (4)** | • Palmarès Officiel de Fin d'Année<br>• Procès-Verbal (PV) de Délibération<br>• Tableau Synoptique des Résultats par Classe<br>• Statistiques Genre & Effectifs (Filles/Garçons) | Lié aux tables `deliberations`, `cotes`, `eleves`<br>Exports **PDF, DOCX, XLSX** |
| **3. Registres Administratifs EPST (4)** | • **Registre Matricule des Élèves** (officiel EPST)<br>• **Registre d'Appel Journalier & Assiduité**<br>• **Cahier des Visites Pédagogiques** (Chef d'établissement / Inspecteurs)<br>• **Inventaire du Mobilier & Matériel Scolaire** | Tables SQLite dédiées (`pedagogical_visits`, `school_inventory`, `presences`)<br>Exports **PDF, DOCX, XLSX** |
| **4. Gestion RH & Finances Réglementaires (3)** | • Attestation de Service / Travail (Personnel)<br>• Ordre de Mission Officiel<br>• État Récapitulatif de Paie & Cotisations (CNSS/IPR) | Lié aux tables `staff`, `fiches_paie`<br>Exports **PDF, DOCX, XLSX** |

---

### 4. 🔐 Persistance SQLite & Sécurité Applicative
- **Moteur SQLite Relationnel (`better-sqlite3`)** :
  - Exécution locale ultra-rapide en mode `WAL` (*Write-Ahead Logging*) avec contraintes d'intégrité et migrations automatiques non destructives au démarrage (`electron/main.cjs`).
  - Plus de **25 tables relationnelles** couvrant 100 % du périmètre métier (aucune donnée critique volatile en mémoire).
- **Cryptographie des Mots de Passe (`scrypt`)** :
  - Les identifiants utilisateurs (`users`) sont protégés par hachage cryptographique **`crypto.scryptSync`** (clé de 64 octets + sel aléatoire de 16 octets unique par compte) et comparaison en temps constant (`crypto.timingSafeEqual`) contre les attaques temporelles.
  - Migration transparente à la volée des anciens comptes vers le format haché dès la première authentification réussie.
- **Journal d'Audit Inaltérable (`audit_log`) & Sauvegardes (`backups`)** :
  - Traçabilité complète des actions sensibles (connexions, modifications de cotes, opérations financières, suppressions, délibérations).
  - Système intégré de sauvegarde locale instantanée et de restauration de la base `ecolisa.db`.

---

## ⚡ Guide de Démarrage Rapide & Exploitation

### Prérequis Système
- **OS** : Windows 10 / 11 (64-bit) — *compatible macOS / Linux en mode développement*
- **Node.js** : `v20.x` ou `v22.x` LTS recommandé
- **Outils de compilation natifs** : Requis uniquement lors de l'installation initiale de `better-sqlite3`

### 1. Installation des dépendances
Depuis la racine du projet (`C:\Users\n30g3\.gemini\antigravity\scratch\ecolisa`) :
```powershell
npm.cmd install
```

### 2. Lancement en mode Développement (Electron + Vite HMR)
Démarre simultanément le serveur Vite (`http://localhost:3000`) et le processus Electron connecté à la base SQLite locale :
```powershell
npm.cmd run electron:dev
```

### 3. Vérification du Typage TypeScript (Qualité & Conformité)
Vérifie l'intégrité stricte du typage sur l'ensemble du code source sans émettre de fichiers :
```powershell
npx.cmd tsc --noEmit
```

### 4. Build de Production (Bundle Web & Application)
Compile le TypeScript et génère le bundle optimisé dans le dossier `dist/` :
```powershell
npm.cmd run build
```
Pour générer l'installateur exécutable Windows complet via `electron-builder` :
```powershell
npm.cmd run electron:build
```

---

## 📂 Structure Principale du Projet

```text
ecolisa/
├── electron/
│   ├── main.cjs                 # Processus principal Electron, schéma SQLite, migrations & handlers IPC
│   └── preload.cjs              # Pont sécurisé contextBridge (window.electronAPI)
├── src/
│   ├── components/              # Composants UI modulaires (Bulletins, Modales, Impression, Layout)
│   ├── contexts/                # Contextes React (AuthContext, SchoolConfigContext, ThemeContext)
│   ├── pages/                   # Pages métiers (Élèves, Cotes, Délibérations, Finances, Comptabilité, RH, Documents EPST)
│   ├── services/
│   │   └── storageService.ts    # Façade asynchrone unifiant les appels IPC vers SQLite
│   ├── types/                   # Contrats TypeScript partagés (Scolarité, Finances, OHADA, EPST)
│   └── utils/
│       ├── currency.ts          # Moteur centralisé de formatage et conversion multi-devises (AGENTS.md)
│       └── epstDocumentGenerator.ts # Générateur officiel des 19 documents EPST (PDF, DOCX, XLSX)
├── AGENTS.md                    # Règles strictes d'ingénierie monétaire multi-devises
├── package.json                 # Dépendances et scripts d'automatisation
└── README.md                    # Documentation technique et d'architecture de référence
```
