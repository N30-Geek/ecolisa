# PRD & Roadmap d'Amélioration Complète — ECOLISA (Conformité EPST RDC)

**Version** : 2.0 (Phase 1 — Cadrage & Contrats)  
**Auteur** : VP Product & Lead Product Manager  
**Statut** : Prêt pour Phase 2 (`data-db-engineer`) & Phase 3 (`backend-engineer` / `frontend-engineer`)  
**Référentiels métier** :
- `docs/EPST_DOCUMENTS_REFERENCE.md`
- `plan_du_projet_ecolisa.txt`
- `AGENTS.md` (Règles strictes Multi-Devises)

---

## 1. Synthèse Exécutive & Diagnostic Global (Chantier 1)

L'audit approfondi du code source actuel d'**Ecolisa** révèle une base fonctionnelle riche (base SQLite locale via IPC Electron, architecture hors-ligne, gestion multi-cycles Maternelle/Primaire/CTEB/Humanités), mais freinée par **4 catégories critiques de dettes fonctionnelles** :

1. **Ruptures de persistance (États React volatils non sauvegardés en SQLite)** :
   - Les **observations/remarques par élève** (`remarksMap`) et les **épreuves détaillées** (`epreuvesList`) dans `GradesManager.tsx` sont stockées uniquement en mémoire React et perdues au rechargement.
   - Les **dérogations manuelles de délibération** (`manualOverrides`) dans `DeliberationManager.tsx` sont perdues au changement de classe si l'utilisateur ne clique pas immédiatement sur « Appliquer ».
2. **Coquilles / Modules « Coming Soon » dans le Moteur de Documents & Navigation** :
   - Dans `DocumentEngine.tsx`, **15 cartes sur 16** sont bloquées avec `comingSoon: true` (un seul modèle `LISTE_ELEVES` est actif, alors même que `CERTIFICAT_SCOLARITE` est codé dans `DocumentGeneratorModal.tsx` et que 8 rapports financiers complets existent déjà dans `FinancialReportsGeneratorModal.tsx`).
   - Dans `App.tsx`, les modules `discipline`, `infirmerie`, `ressources` (Patrimoine/Inventaire), `cantine`, `transport`, `library`, `messages` affichent un placeholder `<ComingSoonModule />`, empêchant de produire les registres EPST de Catégories 1, 2, 3 et 4.
3. **Violations de conformité Multi-Devises (`AGENTS.md`) & Fonctions Simulées en Finance** :
   - Tri et filtrage sur montants bruts non convertis dans `CashTab.tsx` et `InvoiceTab.tsx`.
   - Nom d'école hardcodé `'ECOLISA ENTERPRISE'`, sélecteur de devise hardcodé `USD/CDF`, écrasement des totaux dans la devise d'affichage sans changer `draft.devise`, et bouton PDF inopérant (`onExportPDF={() => {}}`) dans `PayslipModal.tsx` et `PayrollTab.tsx`.
4. **Écarts réglementaires EPST (Scolarité)** :
   - Les délibérations et bulletins incluent par défaut les notes en statut `BROUILLON` (`onlyValidated = false` dans `deliberation.ts`).
   - Les cases `CODE ECOLE` et `N° PERM.` du `BulletinCTBEModal.tsx` sont rendues vides au lieu d'injecter les données de l'école et de l'élève, et les lignes **Place/Rang**, **Application**, **Conduite** et **Absences** manquent sur le bulletin Primaire/Secondaire.

---

## 2. User Stories Priorisées (P0 / P1) & Critères d'Acceptation (`Given / When / Then`)

### Chantier 2 — Scolarité & Académique

#### US-ACAD-01 [P0] : Persistance SQLite des Observations d'Élèves et des Épreuves Détaillées dans `GradesManager`
- **Given** un enseignant connecté sur `GradesManager.tsx` ayant sélectionné une classe et un cours,
- **When** il saisit une observation pour un élève, clique sur « Enregistrer », puis recharge l'application,
- **Then** l'observation est chargée depuis SQLite et affichée dans la colonne Observation de l'élève.

#### US-ACAD-02 [P0] : Conformité Officielle du Bulletin EPST (`BulletinCTBEModal`)
- **Given** une école configurée avec `schoolCode` et un élève avec `numeroPermanent` / `registrationNumber`,
- **When** j'ouvre `BulletinCTBEModal.tsx`,
- **Then** les cases `CODE ECOLE` et `N° PERM.` affichent caractère par caractère les chiffres configurés, `getMaxForPeriod` utilise `maxima * 2` en fallback pour les examens, et le bulletin affiche les règles de délibération sauvegardées de la classe.

#### US-ACAD-03 [P0] : Délibération Officielle Sécurisée, Persistance SQLite & Palmarès Annuel
- **Given** une classe en cours de délibération dans `DeliberationManager.tsx`,
- **When** l'utilisateur configure les seuils ou applique des dérogations manuelles (`manualOverrides`) et clique sur « Sauvegarder la session / Appliquer »,
- **Then** la session (`DeliberationSession`) est persistée dans la table SQLite `deliberations`, et le PV de délibération ainsi que le Palmarès Annuel peuvent être générés et exportés.

#### US-ACAD-04 [P1] : Détection de Conflits Horaires & Calcul Réel du Volume Horaire (`ScheduleManager`)
- **Given** un enseignant ou une salle déjà affecté(e) sur un créneau dans une autre classe,
- **When** on tente d'enregistrer un créneau chevauchant dans `ScheduleManager.tsx`,
- **Then** une alerte de conflit explicite bloque ou signale le chevauchement, et le volume horaire est calculé sur la durée réelle des créneaux.

#### US-ACAD-05 [P1] : Promotion Automatique N+1 & Contrôle des Impayés lors de la Réinscription (`ReinscriptionPage`)
- **Given** un élève admis (`PASS`) sélectionné dans `ReinscriptionPage.tsx`,
- **When** il passe à l'étape académique,
- **Then** la classe de niveau supérieur (`N+1`) est suggérée automatiquement et le nom réel de l'opérateur connecté est utilisé sur le reçu.

---

### Chantier 3 — Finances, Facturation, Caisse & Paie RH

#### US-FIN-01 [P0] : Conformité Stricte Multi-Devises (`AGENTS.md`) sur les Tris, Filtres, Factures, Dépenses et Fiches de Paie
- **Given** des montants en `USD` et `CDF` dans `PayslipModal.tsx`, `InvoiceTab.tsx`, `CashTab.tsx`, `TeacherManager.tsx`, `electron/main.cjs` et `localDatabase.ts`,
- **When** l'utilisateur trie, filtre, additionne ou sauvegarde un montant,
- **Then** chaque montant est converti via `convertCurrency` dans la devise cible appropriée (`draft.devise` pour la sauvegarde d'une fiche de paie, `inv.devise` pour le total d'une facture, `currency` d'affichage pour les tris/filtres/KPIs) et affiché via `formatCurrency` / `format()`.

#### US-FIN-02 [P0] : Fiche de Paie Officielle Dynamique & Export PDF Réel (`PayrollTab` & `PayslipModal`)
- **Given** une fiche de paie ouverte dans `PayslipModal.tsx` ou exportée depuis `PayrollTab.tsx`,
- **When** l'utilisateur l'affiche ou clique sur « Exporter PDF »,
- **Then** le nom de l'établissement provient de `useSchoolConfig().config.nom`, la liste des devises provient de `currencies`, et l'export PDF génère un véritable document PDF.

---

### Chantier 4 — Moteur de Documents Officiels EPST (`DocumentEngine` & `DocumentGeneratorModal`)

#### US-DOC-01 [P0] : Activation Complète des 16+ Cartes Documentaires dans `DocumentEngine.tsx`
- **Given** l'utilisateur sur `DocumentEngine.tsx` (onglets `Pédagogie`, `Finances`, `Administration & RH`, `Vie Scolaire`),
- **When** il consulte et clique sur n'importe quelle carte documentaire (`LISTE_ELEVES`, `BULLETIN_SCOLAIRE`, `CERTIFICAT_SCOLARITE`, `PALMARES_ANNUEL`, `PV_DELIBERATION`, `CAHIER_VISITES`, `EMPLOI_DU_TEMPS`, `RECU_PAIEMENT`, `FACTURE_FRAIS`, `JOURNAL_CAISSE`, `ETAT_FINANCIER`, `REGISTRE_MATRICULE`, `INVENTAIRE_SCOLAIRE`, `ATTESTATION_ADMIN`, `CONTRAT_ENSEIGNANT`, `FICHE_PRESENCE`, `FICHE_CONDUITE`, `AUTORISATION_SORTIE`, `FICHE_MEDICALE`),
- **Then** aucune carte n'est bloquée en `comingSoon: true` ; chaque carte ouvre le générateur correspondant connecté aux données SQLite réelles avec aperçu A4 et export PDF, Word (`.docx`) et Excel (`.xlsx`), ainsi qu'un gestionnaire CRUD intégré pour le **Cahier des Visites Pédagogiques** et le **Registre d'Inventaire Scolaire**.
