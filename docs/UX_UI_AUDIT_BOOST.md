# Audit UI/UX, Conformité Multi-Devises (`AGENTS.md`) & Architecture d'Impression/PDF — Ecolisa ERP

> **Phase 1 — Rapport d'Audit & Spécifications Design System**
> **Auteur** : Lead UI/UX & Design System Architect (`ui-ux-designer`)
> **Périmètre** : `AGENTS.md`, `src/index.css`, `tailwind.config.js`, `src/components/dashboard/*.tsx`, `src/components/academic/*.tsx`, `src/components/finance/*.tsx`, `src/components/documents/*.tsx`

---

## 1. Chantier 1 — Chasse Exhaustive aux Violations UI de `AGENTS.md` (Multi-Devises & Calculs Financiers)

L'inspection intégrale des composants `.tsx` révèle **11 violations directes** des règles d'or de `AGENTS.md` (symboles `$` / `FC` / `USD` / `CDF` codés en dur, additions/tris/filtres sans conversion préalable via `convertCurrency`, et listes de devises figées au lieu de `useSchoolConfig()`).

### 1.1 Tableau Récapitulatif Exhaustif des Violations `AGENTS.md`

| # | Sévérité | Fichier & Lignes | Code Actuel (Violation) | Impact Métier / UI | Correctif Requis (Phase 3) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **V1** | **P0 (Critique)** | `src/components/academic/AcademicManager.tsx#L996-L1004` | `Inscription` → `${y.fraisInscription}` (L996)<br>`Connexion` → `${y.fraisConnexion}` (L1000)<br>`Réinscription` → `${y.fraisReinscription}` (L1004) | Symbole `$` codé en dur sans conversion vers la devise d'affichage active. | Utiliser `format(y.fraisInscription)` issu de `useSchoolConfig()` ou supprimer le code mort. |
| **V2** | **P0 (Critique)** | `src/components/academic/AcademicManager.tsx#L1380-L1438` & `L1662-L1663` | Labels `($)` (L1380, L1391, L1402, L1413), `placeholder="Montant en $"` (L1438), et récapitulatif `$${newFraisInscription} · Connexion : $${newFraisConnexion}` (L1662–1663). | Viole l'interdiction stricte des symboles `$` codés en dur dans les formulaires et résumés. | Injecter dynamiquement `symbol` / `currency` et formater via `format(...)`. |
| **V3** | **P0 (Critique)** | `src/components/finance/CashTab.tsx#L196` | `if (sortField === 'montant') res = a.montant - b.montant;` | **Tri multi-devises faussé** : compare des montants bruts (`CDF` vs `USD`) sans conversion préalable. | Convertir chaque terme avant comparaison : `convertCurrency(a.montant, a.devise, currency, exchangeRate) - convertCurrency(b.montant, b.devise, currency, exchangeRate)`. |
| **V4** | **P0 (Critique)** | `src/components/finance/InvoiceTab.tsx#L208` & `L225` | Filtre min/max : `inv.montantTotal >= amountMin` (L208)<br>Tri : `res = (a.montantTotal \|\| 0) - (b.montantTotal \|\| 0)` (L225) | **Filtre et tri multi-devises faussés** : compare `inv.montantTotal` brut sans utiliser `getInvoiceTotal(inv, currency)` déjà défini ligne 175. | Remplacer `inv.montantTotal` par `getInvoiceTotal(inv, currency)` dans le filtre (L208) et le tri (L225). |
| **V5** | **P0 (Critique)** | `src/components/finance/InvoiceTab.tsx#L352` & `L370` | Dans `exportCSV` (L352) et `exportExcel` (L370) : les montants `total`, `paid`, `reste` sont convertis en `currency`, mais la colonne `Devise` affiche `${i.devise}` (devise d'origine). | **Corruption comptable des exports** : une facture créée en `CDF` et convertie en `100` (`USD`) est exportée avec `100` et `Devise = CDF` ! | Afficher `currency` dans la colonne `Devise`. |
| **V6** | **P0 (Critique)** | `src/components/finance/AccountingTab.tsx#L858-L859` & `L1026-L1082` | `EcriturePreviewModal` (L858–859) additionne `l.debit` / `l.credit` sans convertir `l.devise`.<br>`EcritureModal` (L1082) affiche `Debit: {totalDebit} / Credit: {totalCredit}` sans `format()`. | Somme brute hétérogène dans l'aperçu d'écriture OHADA et nombres bruts non formatés dans la modale de saisie. | Convertir vers `ecriture.devise` / `form.devise` et afficher avec `format(totalDebit, form.devise)`. |
| **V7** | **P0 (Critique)** | `src/components/finance/ReportsTab.tsx#L797-L803` & `L457` | `balanceByCompte` (L797–803) : `map.set(l.compteId, cur + (l.debit \|\| 0) - (l.credit \|\| 0))` sans conversion de `l.devise`.<br>`payrollMass` (L457) : fallback `'USD'` codé en dur au lieu de `referenceCurrency`. | **Bilan OHADA (Actif/Passif) erroné** dès qu'une écriture comptable est saisie dans une devise secondaire (`CDF`, `EUR`). | Convertir chaque ligne d'écriture via `convertCurrencyFromList(l.debit, l.devise \|\| e.devise \|\| referenceCurrency, currency, currencies)` avant agrégation. |
| **V8** | **P0 (Critique)** | `src/components/dashboard/ExecutiveDashboard.tsx#L1267` & `L898` | L1267 : `value: format(paid * 0.35)` pour la carte KPI « Dépenses & Paie du Mois » du rôle `COMPTABLE`/`INTENDANT`.<br>L898 : `totalUnpaid` somme uniquement `stats.topUnpaidInvoices` au lieu de `stats.totalUnpaid`. | **Donnée financière fictive (`paid * 0.35`)** affichée au comptable au lieu des dépenses réelles (`stats.totalExpenses`). | Remplacer `format(paid * 0.35)` par `format(stats.totalExpenses)` et utiliser `stats.totalUnpaid` ligne 898. |
| **V9** | **P1 (Majeur)** | `src/components/finance/CashTab.tsx#L680-L681`, `InvoiceTab.tsx#L662`, `PayslipModal.tsx#L244-L251` | Sélecteurs de devises figés sur `USD` et `CDF` uniquement. | Ignore toute 3e devise configurée dans les paramètres de l'établissement (`EUR`, `XAF`). | Peupler tous les sélecteurs via `currencies` issu de `useSchoolConfig()`. |
| **V10** | **P1 (Majeur)** | `src/components/finance/FinancialChartsTab.tsx#L308,L368,L392` & `ReportsTab.tsx#L97-L99` | `tickFormatter={v => \`${(v / 1000).toFixed(0)}K\`}` et `compactAmount(total)` sans symbole de devise. | Axes Y et centres de Donuts muets sur la devise active. | Créer un helper `formatCompactCurrency(val, symbol)` adaptatif. |
| **V11** | **P2 (Mineur)** | `src/components/academic/SchoolYearOnboardingWizard.tsx#L81` & `L221` | `devise: (fa.devise as string) \|\| 'USD'` (L81) et `useState<string>('USD')` (L221). | Fallback `'USD'` codé en dur au lieu de `referenceCurrency` issu de `useSchoolConfig()`. | Initialiser avec `referenceCurrency \|\| 'USD'`. |

---

## 2. Problèmes d'Impression A4 & UI/UX Identifiés

1. **`BulletinCTBEModal.tsx` (L331)** : `handlePrint()` appelle `window.print()` alors que la modale est dans `.print:hidden`, produisant une page blanche. Ouvrir une fenêtre d'impression dédiée avec le contenu HTML stylé de `#bulletin-epst-content`.
2. **`FinancialReportsGeneratorModal.tsx` (L856-869)** : Double en-tête et double pied de page lors de `handlePrint()` car `printRef.current.innerHTML` contient déjà l'en-tête et le pied de page.
3. **`StudentFullFileModal.tsx` (L184, L231, L401, L522)** : Année scolaire codée en dur `2025-2026` et assiduité codée en dur `100%`. Dynamiser avec l'année active et `LocalDatabaseService.getPresences`.
4. **`ReinscriptionPage.tsx` (L726) & `ExecutiveDashboard.tsx` (L2420)** : Classes Tailwind dynamiques interpolées (`bg-${color}-500/10`) non compilées par Tailwind JIT. Remplacer par des maps statiques de classes.
5. **`PayslipModal.tsx` & `PayrollTab.tsx`** : `'ECOLISA ENTERPRISE'` codé en dur au lieu de `config.nom`, et `onExportPDF={() => {}}` vide.
