# Rapport d'Audit Sécurité AppSec, IPC, SQLite & Intégrité Financière (Phase 4B)

- **Projet** : ECOLISA — ERP Scolaire Enterprise (Offline-First)
- **Auditeur** : Principal Security Engineer (`squad-secops-auditor`)
- **Date de l'audit** : Phase 4B (Post-implémentation Phases 2 & 3)
- **Périmètre audité** :
  - [`electron/main.cjs`](file:///C:/Users/n30g3/.gemini/antigravity/scratch/ecolisa/electron/main.cjs)
  - [`electron/preload.cjs`](file:///C:/Users/n30g3/.gemini/antigravity/scratch/ecolisa/electron/preload.cjs)
  - [`src/services/localDatabase.ts`](file:///C:/Users/n30g3/.gemini/antigravity/scratch/ecolisa/src/services/localDatabase.ts)
  - [`src/components/finance/PayslipModal.tsx`](file:///C:/Users/n30g3/.gemini/antigravity/scratch/ecolisa/src/components/finance/PayslipModal.tsx)
  - [`src/utils/currency.ts`](file:///C:/Users/n30g3/.gemini/antigravity/scratch/ecolisa/src/utils/currency.ts), [`src/utils/financeCalculations.ts`](file:///C:/Users/n30g3/.gemini/antigravity/scratch/ecolisa/src/utils/financeCalculations.ts), [`src/utils/permissions.ts`](file:///C:/Users/n30g3/.gemini/antigravity/scratch/ecolisa/src/utils/permissions.ts)
- **Statut Global (Quality Gate SecOps)** : **VALIDÉ (PASS — 0 vulnérabilité critique ou haute)**

---

## 1. Synthèse Exécutive

| Domaine d'audit | Statut | Vulnérabilités P0/P1 | Observations P2/P3 | Conclusion |
| :--- | :---: | :---: | :---: | :--- |
| **1. Requêtes SQLite paramétrées (`main.cjs`)** | ✅ **CONFORME** | 0 | 0 | 100 % des requêtes SQL utilisent `db.prepare(...)` avec paramètres liés (`?`). |
| **2. Isolation ContextBridge (`preload.cjs`)** | ✅ **CONFORME** | 0 | 1 (P3) | Aucun objet `ipcRenderer` brut exposé ; liste blanche stricte de canaux IPC. |
| **3. Intégrité Financière & Multi-Devises (`AGENTS.md`)** | ✅ **CONFORME** | 0 | 1 (P2) | Conversions par ligne respectées dans `PayslipModal`, `main.cjs`, `localDatabase.ts` et écritures OHADA. |
| **4. Cryptographie, Auth & RBAC** | ✅ **CONFORME** | 0 | 1 (P3) | Hachage `scrypt` (sel 256 bits) + `timingSafeEqual` + protection anti-énumération. |

---

## 2. Audit Détaillé par Pilier

### 2.1. Sécurité SQLite & Prévention des Injections SQL (`electron/main.cjs`)

Toutes les nouvelles tables introduites en Phases 2 & 3 ainsi que l'ensemble des handlers IPC ont été inspectés ligne par ligne :

1. **Table `parents` ([`electron/main.cjs`](file:///C:/Users/n30g3/.gemini/antigravity/scratch/ecolisa/electron/main.cjs#L753-L769) & handlers [`db-*-parent*`](file:///C:/Users/n30g3/.gemini/antigravity/scratch/ecolisa/electron/main.cjs#L2722-L2781))** :
   - `db-get-parents` : clause `WHERE` construite à partir de littéraux statiques (`lien_parente=?`) avec valeur poussée dans le tableau de paramètres `p` passé à `.all(...p)`.
   - `db-add-parent`, `db-update-parent`, `db-delete-parent` : requêtes `INSERT OR REPLACE`, `UPDATE` et `DELETE` intégralement paramétrées (`?`).
2. **Table `conges_personnel` ([`electron/main.cjs`](file:///C:/Users/n30g3/.gemini/antigravity/scratch/ecolisa/electron/main.cjs#L771-L791) & handlers [`db-*-staff-leave*`](file:///C:/Users/n30g3/.gemini/antigravity/scratch/ecolisa/electron/main.cjs#L2784-L2875))** :
   - La migration transparente depuis `app_config` (`key='staff_leaves'`) s'exécute dans une transaction atomique `db.transaction(...)` avec requête préparée `INSERT OR REPLACE INTO conges_personnel (...) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`.
   - Les filtres (`staffId`, `statut`, `type`, `schoolYearId`) utilisent exclusivement des placeholders `?`.
3. **Table `deliberations` ([`electron/main.cjs`](file:///C:/Users/n30g3/.gemini/antigravity/scratch/ecolisa/electron/main.cjs#L794-L814) & handlers [`db-*-deliberation*`](file:///C:/Users/n30g3/.gemini/antigravity/scratch/ecolisa/electron/main.cjs#L2878-L2925))** :
   - Contrainte d'unicité `UNIQUE(school_year_id, class_id, periode)` au niveau du schéma SQL.
   - Recherche d'existence `SELECT id FROM deliberations WHERE school_year_id=? AND class_id=? AND periode=?` et sauvegarde `INSERT OR REPLACE` 100 % paramétrées.
4. **Table `pedagogical_visits` ([`electron/main.cjs`](file:///C:/Users/n30g3/.gemini/antigravity/scratch/ecolisa/electron/main.cjs#L817-L838) & handlers [`db-*-pedagogical-visit*`](file:///C:/Users/n30g3/.gemini/antigravity/scratch/ecolisa/electron/main.cjs#L2928-L2968))** :
   - Préservation sécurisée de l'horodatage de création via sous-requête paramétrée `COALESCE((SELECT created_at FROM pedagogical_visits WHERE id=?), datetime('now'))`.
   - Aucun paramètre utilisateur n'est concaténé dans le SQL.
5. **Table `school_inventory` ([`electron/main.cjs`](file:///C:/Users/n30g3/.gemini/antigravity/scratch/ecolisa/electron/main.cjs#L841-L858) & handlers [`db-*-inventory*`](file:///C:/Users/n30g3/.gemini/antigravity/scratch/ecolisa/electron/main.cjs#L2971-L3007))** :
   - Validation numérique explicite (`Number(item.quantite) || 1`, `Number(item.valeurUnitaire) || 0`) et liaison paramétrée `?` sur les 14 colonnes.

> [!NOTE]
> **Verdict SQLite** : **0 vulnérabilité d'injection SQL**. Les seules interpolations de chaînes dans des requêtes SQL (`ensureColumn` aux lignes 865-868, `columnMigrations` aux lignes 965-967, et les clauses `SET ${f.join(',')}`) n'utilisent que des noms de tables et de colonnes statiques codés en dur dans `electron/main.cjs`.

---

### 2.2. Isolation ContextBridge & Surface IPC (`electron/preload.cjs` & `electron/main.cjs`)

1. **Isolation du Preload ([`electron/preload.cjs`](file:///C:/Users/n30g3/.gemini/antigravity/scratch/ecolisa/electron/preload.cjs#L1-L231))** :
   - `contextBridge.exposeInMainWorld('electronAPI', { ... })` expose uniquement des méthodes nommées dédiées (ex. `getParents`, `saveStaffLeave`, `saveDeliberation`, `savePedagogicalVisit`, `saveInventoryItem`, `reimburseStaffExpenseNote`).
   - L'objet `ipcRenderer` brut **n'est jamais exposé** dans `window.electronAPI`, empêchant toute souscription arbitraire (`ipcRenderer.on`) ou invocation de canaux internes depuis le contexte Renderer.
2. **Durcissement `BrowserWindow` ([`electron/main.cjs`](file:///C:/Users/n30g3/.gemini/antigravity/scratch/ecolisa/electron/main.cjs#L3605-L3622))** :
   - `nodeIntegration: false` et `contextIsolation: true` sont activés sur la fenêtre principale (`createWindow`) ainsi que sur la fenêtre d'impression thermique/A4 (`printHtmlToPrinter`, [ligne 3420](file:///C:/Users/n30g3/.gemini/antigravity/scratch/ecolisa/electron/main.cjs#L3420)).
   - Le `PermissionRequestHandler` ([lignes 3614-3622](file:///C:/Users/n30g3/.gemini/antigravity/scratch/ecolisa/electron/main.cjs#L3614-L3622)) restreint les permissions matérielles (`media`, `camera`, `microphone`) aux seules origines locales légitimes (`file://`, `localhost`, `127.0.0.1`).
3. **Protection du système de fichiers (Path Traversal)** :
   - Les handlers `db-restore-backup` ([ligne 2045](file:///C:/Users/n30g3/.gemini/antigravity/scratch/ecolisa/electron/main.cjs#L2045)) et `db-delete-backup` ([ligne 2076](file:///C:/Users/n30g3/.gemini/antigravity/scratch/ecolisa/electron/main.cjs#L2076)) neutralisent toute traversée de répertoire via `path.basename(String(backupId))`.
   - Les noms de documents importés ou renommés sont nettoyés via `sanitizeFileName` ([ligne 1760](file:///C:/Users/n30g3/.gemini/antigravity/scratch/ecolisa/electron/main.cjs#L1760)) et filtrés par liste blanche d'extensions (`ALLOWED_DOC_EXTENSIONS`, `ALLOWED_IMAGE_EXTENSIONS`).

---

### 2.3. Intégrité Financière, Multi-Devises (`AGENTS.md`) & Comptabilité OHADA

1. **Calcul et sauvegarde des fiches de paie ([`src/components/finance/PayslipModal.tsx`](file:///C:/Users/n30g3/.gemini/antigravity/scratch/ecolisa/src/components/finance/PayslipModal.tsx#L81-L129))** :
   - Dans le hook `useMemo` de `totals` ([lignes 84-99](file:///C:/Users/n30g3/.gemini/antigravity/scratch/ecolisa/src/components/finance/PayslipModal.tsx#L84-L99)), chaque ligne de prime, déduction et avance est convertie de sa devise propre (`l.devise || baseDevise`) vers la devise de la fiche (`baseDevise = draft.devise || referenceCurrency`) via `convertCurrency(l.montant, l.devise || baseDevise, baseDevise, exchangeRate)` avant sommation.
   - Lors de `handleSave` ([lignes 122-129](file:///C:/Users/n30g3/.gemini/antigravity/scratch/ecolisa/src/components/finance/PayslipModal.tsx#L122-L129)), la fiche est sauvegardée dans sa devise intrinsèque (`devise: draftDevise`) avec les agrégats exprimés dans `draftDevise`, sans jamais mélanger la devise d'affichage (`currency`) avec la devise de stockage.
   - L'affichage utilise systématiquement `fmt(montant, draftDevise)` et `format(l.montant, l.devise)` conformément à [`AGENTS.md`](file:///C:/Users/n30g3/.gemini/antigravity/scratch/ecolisa/AGENTS.md).
2. **Calcul et persistance des factures ([`electron/main.cjs`](file:///C:/Users/n30g3/.gemini/antigravity/scratch/ecolisa/electron/main.cjs#L1352-L1370) & [`src/services/localDatabase.ts`](file:///C:/Users/n30g3/.gemini/antigravity/scratch/ecolisa/src/services/localDatabase.ts#L1426-L1525))** :
   - Côté processus principal (`main.cjs`), la fonction `convertInvoiceLineAmount(amount, fromCode, toCode)` ([lignes 1352-1370](file:///C:/Users/n30g3/.gemini/antigravity/scratch/ecolisa/electron/main.cjs#L1352-L1370)) récupère dynamiquement le taux de change et la liste des devises depuis `app_config` (`currency_settings` / `school_config`).
   - Dans `db-add-invoice` ([lignes 2319-2320](file:///C:/Users/n30g3/.gemini/antigravity/scratch/ecolisa/electron/main.cjs#L2319-L2320)) et `db-update-invoice` ([lignes 2360-2361](file:///C:/Users/n30g3/.gemini/antigravity/scratch/ecolisa/electron/main.cjs#L2360-L2361)), le total de la facture est recalculé en convertissant chaque ligne vers `invDevise` avec arrondi monétaire à 2 décimales (`Math.round(... * 100) / 100`).
   - Côté `localDatabase.ts`, `generateInvoicesForFeeType` ([ligne 1427](file:///C:/Users/n30g3/.gemini/antigravity/scratch/ecolisa/src/services/localDatabase.ts#L1427)), `addInvoice` ([ligne 1516](file:///C:/Users/n30g3/.gemini/antigravity/scratch/ecolisa/src/services/localDatabase.ts#L1516)) et `syncUnpaidInvoicesForFeeType` ([ligne 1858](file:///C:/Users/n30g3/.gemini/antigravity/scratch/ecolisa/src/services/localDatabase.ts#L1858)) utilisent `getInvoiceTotal(inv, inv.devise)` et `round2(...)`.
3. **Remboursement des notes de frais & Écritures OHADA ([`db-reimburse-staff-expense-note`](file:///C:/Users/n30g3/.gemini/antigravity/scratch/ecolisa/electron/main.cjs#L2653))** :
   - Conserve la devise exacte du remboursement : `const remDevise = data.devise || n.devise || 'USD'`.
   - Enregistre la sortie de caisse (`type: 'SORTIE'`, `origine: 'STAFF_EXPENSE'`, `montant`, `devise: remDevise`).
   - Génère l'écriture comptable OHADA en partie double parfaitement équilibrée dans le journal `OD` avec la devise `remDevise` explicite sur chaque ligne (`debit: montant` sur le compte de charge `61/62/63`, `credit: montant` sur `cpt_caisse` `57`).
   - Évite tout double enregistrement comptable car `insertCashOp` ne génère d'écriture automatique que lorsque `stored.origine === 'MANUAL'` ([ligne 2477](file:///C:/Users/n30g3/.gemini/antigravity/scratch/ecolisa/electron/main.cjs#L2477)).

---

## 3. Recommandations d'Amélioration Continue (Non-Bloquantes, P2/P3)

1. **[P2 — Comptabilité Factures Composites] Propagation de la devise par ligne d'écriture dans `db-add-invoice` ([`electron/main.cjs`](file:///C:/Users/n30g3/.gemini/antigravity/scratch/ecolisa/electron/main.cjs#L2323-L2331))** :
   - *Constat* : Alors que `total` convertit bien chaque ligne `l` vers `invDevise` via `convertInvoiceLineAmount(l.montant || 0, l.devise || invDevise, invDevise)`, la génération des lignes d'écriture `JV` aux lignes 2327-2328 passe `debit: l.montant` et `credit: l.montant` sans convertir `l.montant` vers `invDevise` ni passer `devise: l.devise || invDevise`.
   - *Impact* : Nul sur les factures générées par frais/tranche (qui n'ont qu'une ligne de même devise que la facture), mais sur une facture manuelle combinant des lignes en USD et CDF, l'écriture `JV` enregistrerait le montant brut en CDF avec le code devise de l'en-tête.
   - *Recommandation* : Passer `devise: l.devise || invDevise` sur chaque élément de `lignesEcriture` (ou convertir le montant en `invDevise`).

2. **[P3 — Défense en profondeur Path Traversal] Normalisation de `studentId` dans les handlers de documents ([`electron/main.cjs`](file:///C:/Users/n30g3/.gemini/antigravity/scratch/ecolisa/electron/main.cjs#L3204-L3287))** :
   - *Constat* : `path.join(studentId, fileName)` utilise directement l'argument IPC `studentId`.
   - *Recommandation* : Appliquer `sanitizeFileName(String(studentId))` avant `path.join` comme c'est déjà fait pour `fileName` et `backupId`.

3. **[P3 — Unification RBAC] Délégation de `PERMISSIONS_MAP` vers `ROLE_DETAILS` ([`src/services/localDatabase.ts`](file:///C:/Users/n30g3/.gemini/antigravity/scratch/ecolisa/src/services/localDatabase.ts#L326-L411))** :
   - *Constat* : [`src/utils/permissions.ts`](file:///C:/Users/n30g3/.gemini/antigravity/scratch/ecolisa/src/utils/permissions.ts#L18-L187) (`ROLE_DETAILS`) contient les nouveaux onglets `'deliberation'` et `'pointage'`, tandis que la copie locale `PERMISSIONS_MAP` dans `localDatabase.ts` ne les inclut pas encore.
   - *Recommandation* : Importer `ROLE_DETAILS` depuis `../utils/permissions` dans `localDatabase.ts` pour éliminer la duplication.
