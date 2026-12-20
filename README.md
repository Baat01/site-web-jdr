# Archives de Shining Diamond — Site Web JDR (Style ORV)

Application web modulaire inspirée des fenêtres système de *Omniscient Reader's Viewpoint* (ORV), conçue pour être hébergée gratuitement sur **GitHub Pages** avec **Supabase** (Auth, PostgreSQL + RLS, Realtime et Storage).

---

## 1. Tester immédiatement en Mode Aperçu Local

Si aucun fichier `.env.local` n'est encore configuré, l'application bascule automatiquement en **Mode Aperçu Local** :
- Les 55 élèves de *Shining Diamond* s'affichent avec leur **divinité inconnue** par défaut (zéro spoiler MJ embarqué dans le bundle).
- Les 10 Puissances de la Stèle, un échantillon de PNJ révélés et des relations publiques sont prêts à tester.
- Un sélecteur dans la barre supérieure permet de simuler les **4 rôles** :
  - **Visiteur**
  - **Joueur** (lecture du Bingo Book, saisie de divinités supposées sur les fiches élèves, ajout de PNJ/relations publiques)
  - **Joueur (Bingo Book)** (édition du Bingo Book débloquée — ou testez le code démo `ORV-BINGO-DEMO`)
  - **MJ (ADMIN)** (console Tokens, révélation Top 10 / PNJ, confirmation de divinité, bascule Réseau MJ complet)

```powershell
npm install
npm run dev
```

*(Note Windows PowerShell : si `npm` est bloqué par la stratégie d'exécution, utilisez `npm.cmd run dev`.)*

---

## 2. Brancher ou mettre à jour votre projet Supabase

### Nouvelle installation (base vierge)
1. Créez un projet gratuit sur [Supabase](https://supabase.com).
2. Ouvrez **SQL Editor** → **New query**, collez l'intégralité de [`supabase/schema.sql`](supabase/schema.sql) puis cliquez sur **Run**.

### Mise à jour depuis la v1, v2 ou v3
1. Exécutez dans l'ordre les migrations manquantes (`migration_v2.sql`, `migration_v3.sql`, puis [`supabase/migration_v4.sql`](supabase/migration_v4.sql)) et cliquez sur **Run**.
   - **`migration_v4.sql`** (idempotent) ajoute :
     - la visibilité MJ vs joueurs sur les tournois (`tournaments.is_visible_to_players` + RLS sur `tournaments`, `tournament_participants`, `tournament_draft_picks`, `tournament_matches`),
     - les colonnes d'arbres natifs (`status`, `forfeit_side`, `match_note`, `round_label`, `tournament_participants.npc_id`),
     - les **Bingo Books personnels** (`public.bingo_books` + `codex_entries.bingo_book_id` et `codex_entries.npc_id` avec RLS par propriétaire).

### Configuration des clés locales
Dans **Project Settings → API**, récupérez :
- **Project URL** → `VITE_SUPABASE_URL`
- **anon public key** → `VITE_SUPABASE_ANON_KEY`
- **service_role secret key** → `SUPABASE_SERVICE_ROLE_KEY` *(uniquement dans `.env.local` pour l'import local, jamais côté frontend ni dans GitHub Secrets !)*

Copiez `.env.example` vers `.env.local` et complétez ces 3 variables.

---

## 3. Importer / Ré-importer les images et les données

1. *(Si besoin)* Convertir les PNG du Top 10 en WebP léger (`public/images/top10/`) :
   ```powershell
   npm run optimize:images
   ```
2. Générer les portraits WebP locaux (compatibles Aperçu Local & GitHub Pages, `public/images/portraits/`), puis importer vers Supabase Storage (`jdr-media`) et `character_image_registry` :
   ```powershell
   npm.cmd run import:images -- --local-only --cache-blocked
   npm.cmd run import:images
   ```
3. Importer les brackets Challonge vers des **arbres 100 % natifs ORV** (aucun iframe) :
   ```powershell
   npm.cmd run import:challonge
   ```
   *(Challonge étant protégé par Cloudflare contre les requêtes automatiques, enregistrez chaque page via `Ctrl+S` → « Page Web, HTML uniquement » dans `data-import/challonge/<id>.html`, puis relancez `npm.cmd run import:challonge -- --push`.)*
4. Vérifier le parsing à blanc puis injecter ou mettre à jour les données dans Supabase :
   ```powershell
   npm.cmd run seed -- --dry-run
   npm.cmd run seed
   ```
   *(Les divinités déjà confirmées en jeu, portraits uploadés, notes joueurs et PNJ/organisations/Puissances déjà révélés sont préservés lors d'un re-seed.)*

---

## 4. Passer votre compte MJ en `ADMIN`

1. Lancez le site, cliquez sur **Connexion → Inscription** et créez votre compte (pseudo + e-mail + mot de passe).
2. Dans **Supabase → SQL Editor**, exécutez la requête suivante en remplaçant l'e-mail par le vôtre :

```sql
UPDATE public.profiles
SET role = 'ADMIN'
WHERE id = (
  SELECT id
  FROM auth.users
  WHERE email = 'votre-email@exemple.com'
);
```

3. Rechargez le site : le badge **MJ** et l'onglet **MJ · Tokens** apparaissent.

---

## 5. Tokens d'accès Bingo Book & Fonctionnalités MJ

- **Tokens Bingo Book :** depuis l'onglet **MJ · Tokens**, générez des codes (ex: `ORV-BINGO-XXXXXX`) avec limite d'utilisations et date d'expiration, ou activez directement `can_edit_bingo_book` sur un joueur inscrit. Un joueur connecté peut saisir le code dans l'onglet **Bingo Book** pour débloquer la création et l'édition de ses fiches.
- **Divinités élèves :** cachées par défaut (`Inconnue`). Les joueurs peuvent noter leurs suppositions (`Supposée / Joueur`) et le MJ peut révéler/confirmer la divinité officielle en un clic depuis les *Archives Secrètes MJ*.
- **Glossaire & Codex unifié (PNJ, Organisations, Relations) :** annuaire regroupant `Organisations`, `PNJ`, `Élèves` et `Top 10`, avec auto-résolution de portrait par nom (`lookup_character_portrait` sans exposer la liste secrète des PNJ), badges d'organisations cliquables, et graphe interactif (`Carte des Relations`) avec bascule **Réseau Joueurs / Réseau MJ complet**.
- **Bingo Books personnels (`/codex`) :** chaque joueur qui active un token MJ obtient son propre espace **« Créer mon Bingo Book »** (privé ou partagé en lecture avec le groupe), avec fiches reliables aux élèves, PNJ et Top 10. Le MJ peut consulter tous les carnets avec mention claire du propriétaire.
- **Tournois & Arbres Natifs ORV (`/tournaments`) :** aucun iframe Challonge. Les 4 tournois (`Classe A`, `Classe A vs Classe K`, `Tournoi Interclasse`, `Tournoi Intercontinental`) utilisent des arbres natifs interactifs avec portraits cliquables (ouvrant directement `StudentModal` ou `NpcModal`), badges forfait/absent, édition MJ des matchs, interrupteur **Visible / Masqué** et sélecteur de statut (`À venir` / `En cours` / `Terminé`).
- **Fiches de Personnage — Mode Vue Skill Sheet (`/character-sheet`) :** rendu fidèle en lecture seule (modes page & livre plein écran, tous les thèmes) des exports `.json` individuels de *Skill Sheet*. Le MJ peut importer, ré-importer (sans perdre l'attribution) et attribuer chaque fiche à un compte joueur précis ; chaque joueur ne voit strictement que sa propre fiche via RLS.
- **Visionneuse de Portraits (`/portraits`) :** recherche avec autocomplétion différenciée MJ / Joueurs :
  - **MJ (`ADMIN`)** : accès à tous les élèves, PNJ (y compris cachés), Top 10 et registre d'images complet (`character_image_registry`) avec miniatures.
  - **Joueurs / Visiteurs** : suggestions strictement limitées aux entités visibles (élèves, PNJ révélés/joueurs, Top 10 avec silhouettes si non révélés). La validation d'un nom complet exact interroge la RPC anti-spoiler `lookup_character_portrait(nom)`.
  - **Lightbox plein écran** : clic sur le portrait pour agrandir au maximum, zoom `100% / 150% / 200%`, navigation tactile mobile et fermeture via `Échap` ou le bouton dédié.

### Mise à jour v9 — Complétude des personnages (MJ uniquement, sans migration SQL)
Ordre exact d'exécution (après `supabase/migration_v8.sql`, avec `SUPABASE_SERVICE_ROLE_KEY` dans `.env.local`) :
```bash
npm.cmd run audit:characters
npm.cmd run sync:gm -- --dry-run --baseline data-import/audit/characters-baseline.json
npm.cmd run sync:gm
```
- Capture **100 % des personnages** présents dans `Personnages ...md` (**302** au total côté MJ : 53 élèves, 10 Top 10, 239 PNJ dédupliqués — avec ou sans portrait), incluant la Famille Astares (5), `Renji` (Arène), `Erivan` (Patron of Villain Big 7) et les 30 nouvelles divinités nommées du Panthéon.
- Corrige le faux positif `Gold` et fusionne le doublon `Rael` → `Rael Leukos` (uniquement si aucun lien joueur/visibilité n'existe).
- Tous les nouveaux PNJ sont insérés **strictement cachés** (`is_revealed = false`, `revealed_to_user_ids = '{}'`, `race = NULL`, secrets dans `npc_gm_notes`, liens `gm_only`). Aucun portrait Top 10 n'est associé aux PNJ.
- **Zéro écrasement** des données joueurs ni de la visibilité des PNJ déjà révélés.

### Mise à jour v8 (Migration `supabase/migration_v8.sql` — Brackets officiels Classe A & Classe A vs K)
1. Exécutez [`supabase/migration_v8.sql`](supabase/migration_v8.sql) dans le SQL Editor de Supabase (idempotente) pour remplacer intégralement les participants, seeds, matchs, scores et notes des deux tournois historiques :
   - **Tournoi de la Classe A** : 19 participants, 18 matchs (Tour 1 de 3 barrages alignés face aux matchs #9/#10/#11 du Tour 2, victoire finale de **Stath** 1–0 face à **Kath**).
   - **Tournoi Classe A vs Classe K** (Session 2) : 16 participants, 15 matchs (double forfait `Admond Traphine` vs `Reinhold` en DF, victoire finale par forfait de **Kayn**).
   - Anti-spoiler : `Rael Leukos` y figure sans `student_id`, sans `npc_id` et sans portrait (aucun lien vers `Illisio`). Le Tournoi Interclasse, le Tournoi Intercontinental et les données joueurs ne sont pas touchés.

### Mise à jour v7 (Migration `supabase/migration_v7.sql` — Visibilité ciblée par joueur & Connaissances jouées)
Ordre exact d'exécution après la v6 :
1. Exécutez [`supabase/migration_v7.sql`](supabase/migration_v7.sql) dans le SQL Editor de Supabase (idempotente) pour :
   - ajouter `revealed_to_user_ids UUID[] NOT NULL DEFAULT '{}'` (+ index GIN) sur `public.npcs` et `public.organizations`,
   - installer les triggers anti-élévation `protect_npc_visibility` et `protect_organization_visibility` (`ADMIN` uniquement),
   - mettre à jour les politiques RLS de `public.npcs`, `public.organizations` et `public.organization_members` (chaque joueur ne voit que les fiches publiques `is_revealed = true`, celles qui lui sont explicitement ciblées, ou celles qu'il a créées),
   - renommer `Cassiopée (Cassie) Selmore` en **`Cassie Selmore`** côté public.
2. Pré-remplissez les connaissances vécues en jeu (Sessions 1 à 4.5, **zéro écrasement** des notes/éditions joueurs, `students.race` et `students.deity` intouchés) :
   ```bash
   npm.cmd run seed:knowledge -- --dry-run
   npm.cmd run seed:knowledge
   ```
   - Renseigne les résumés publics (`1A`), révèle les PNJ/organisations connus de tout le groupe (`1B/1C`), attribue les PNJ/organisations ciblés par joueur (`Illisio`, `Kayn`, `Lios` et duo `Illisio + Kayn`), et insère les notes/relations privées (`is_private = true` / `visibility = 'private'`).
   - Dans l'interface, le MJ (`ADMIN`) peut ajuster à tout moment la visibilité (**Tous**, **MJ seul**, ou par joueur individuel) depuis `NpcModal` et `OrganizationModal`.

### Mise à jour v6 (Migration `supabase/migration_v6.sql` — Races anti-spoiler, Illisio, Zingai & Stèle Top 10)
Ordre exact d'exécution après la v5 :
1. Exécutez [`supabase/migration_v6.sql`](supabase/migration_v6.sql) dans le SQL Editor de Supabase (idempotente) pour :
   - ajouter `race_confirmed` sur `students` / `npcs` (avec triggers anti-élévation côté serveur) et `gm_race` sur `student_gm_notes` / `npc_gm_notes`,
   - activer **Supabase Realtime** sur `public.npcs`,
   - renommer publiquement `Illisio Leukos` en **`Illisio`** (sans « Leukos »),
   - retirer **`Baku`** et **`Lilin` (`Linlin`)** de `students` vers `npcs` (catégorie `Zingai`, `gm_race = 'Zingai'`, `race = NULL`) en re-pointant toutes leurs relations/notes/codex,
   - archiver les anciennes descriptions/prouesses de la Stèle Top 10 dans `top10_gm_secrets` et installer les **10 légendes publiques officielles**.
2. Lancez ensuite :
   ```bash
   npm.cmd run sync:gm -- --dry-run
   npm.cmd run sync:gm
   ```
   - Applique la révélation initiale des **32 élèves** (`Kayn` forcé publiquement à `Gobelin`, sa vraie nature `Mi-Gobelin / Mi-Aasimar` reste strictement dans `student_gm_notes.gm_race`), et laisse tous les autres élèves et tous les PNJ à `Inconnue` (`race = NULL`, `race_confirmed = false`).
3. Vérifiez `npm.cmd run seed:players -- --dry-run` puis `npm.cmd run seed:players` si nécessaire (idempotent, zéro écrasement).

### Mise à jour v5 (Migration `supabase/migration_v5.sql`, Comptes Joueurs, Notes Privées & Bingo Book d'Illisio)
Exécutez ces 3 étapes **dans l'ordre exact** :
1. **Schéma SQL** : exécutez [`supabase/migration_v5.sql`](supabase/migration_v5.sql) dans le SQL Editor de Supabase (idempotente) pour :
   - autoriser `students.rank >= 0` (pour le rang secret `#0` d'**Isana**),
   - ajouter `student_gm_notes.gm_rank`,
   - activer **Supabase Realtime** sur `public.students` et `public.entity_notes`,
   - créer la table **`public.entity_notes`** (notes partagées par défaut avec option `is_private`),
   - étendre `public.entity_relations` pour supporter la visibilité `'private'`.
2. **Synchronisation MJ (zéro écrasement joueurs)** :
   ```bash
   npm.cmd run sync:gm -- --dry-run
   npm.cmd run sync:gm
   ```
   - Applique les renommages canoniques (`Bellenephia` #2, `Astrelya` #8, `Admond Traphine` #2, `Illisio Leukos` #5, `Isana` avec `rank` public `NULL`, `Okada`, `John Smith`, `Kim Nak-Oh`, `Hélène`, `Armée Révolutionnaire de Krirjas`), exclut `Thorsfin Claudo`, fusionne `Toshin → Tobi` et `Kratos → Kaelen Pegnory`, conserve `Sairen` (prof) ≠ `Seren`/`Fern` (KuroHoshi), et insère les nouveaux PNJ, organisations, membres et relations **strictement côté MJ** (`is_revealed = false` / `gm_only`).
3. **Comptes joueurs officiels (`Illisio`, `Kayn`, `Lios`) & Bingo Book privé d'Illisio** :
   ```bash
   npm.cmd run seed:players -- --dry-run
   npm.cmd run seed:players
   ```
   - Crée/met à jour les 3 comptes joueurs (`Illisio` avec `can_edit_bingo_book = true`, `Kayn`, `Lios`) avec connexion simplifiée sans mot de passe depuis l'onglet **Joueur** de la fenêtre de connexion (le compte **MJ (`ADMIN`)** garde son vrai mot de passe secret dans l'onglet **Accès MJ**).
   - Crée le **`Bingo Book d'Illisio`** (`is_shared = false`, visible uniquement par Illisio et le MJ) pré-rempli avec ses **9 fiches** reliées aux élèves (`Admond Traphine`, `Stath`, `Etsuko`, `Isana`, `Midori`, `Yugo`, `Gojelion`, `Yuron`, `Tobi`) sans modifier `students.deity`.
   - Variable optionnelle : `VITE_PLAYER_AUTH_KEY` (clé technique interne dédiée uniquement aux 3 comptes joueurs `USER` ; valeur par défaut documentée dans `.env.example` — si vous la personnalisez, pensez à l'ajouter aussi dans les **GitHub Secrets**).
- Ne modifie jamais `player_notes`, `deity` / `deity_tier` saisis par les joueurs, `avatar_url` personnalisés, PNJ créés par des joueurs, relations `public`, `bingo_books`, `codex_entries` ni `character_sheets`.

### Mise à jour v9 (Aperçu MJ « Voir en tant que… », discrétion Bingo Book, seeds Interclasse & menus portails)
1. **Migration SQL (`supabase/migration_v9.sql`)** : exécutez [`supabase/migration_v9.sql`](supabase/migration_v9.sql) dans le SQL Editor de Supabase (100 % idempotente) **avant de pousser sur `main`** :
   - met à jour `public.submit_tournament_draft_pick` avec l'ordre exact des seeds Challonge : `1v16, 8v9, 4v13, 5v12, 2v15, 7v10, 3v14, 6v11` ;
   - aligne les 4 capitaines du `tournoi-interclasse` (en préservant `assigned_user_id`) : **Baptiste (MJ)** `[1,7,12,14]`, **Kylian (Illisio)** `[2,5,11,16]`, **Elliot (Kayn)** `[3,8,10,13]`, **Paul (Lios)** `[4,6,9,15]` ;
   - ré-aligne les matchs Round 1 déjà seedés sans toucher aux tours suivants ni aux données joueurs.
2. **Mode MJ « Voir en tant que… »** (connecté à Supabase en tant qu'`ADMIN`, menu œil dans la barre de navigation PC/mobile) :
   - simule exactement la vue d'un **Visiteur** ou de n'importe quel compte `USER` (`Illisio`, `Kayn`, `Lios`, etc.) sans déconnecter la vraie session MJ ;
   - stocke la cible uniquement en `sessionStorage` et bloque toute écriture en base (**lecture seule** garantie côté `dataService.ts` et dans l'UI) ;
   - applique strictement les filtres équivalents aux politiques RLS sur tous les modules (Classement, Stèle, Glossaire/Organisations/Relations, Codex/Bingo Book, Tournois, Fiches de personnages, Portraits).
3. **Bingo Book discret** : les badges/mentions « Bingo Book » ont été retirés de l'interface joueur (`AuthModal`, `Navbar`, `HomePage`, `playerAccounts`) et ne subsistent que sous forme de pastille discrète `BB` dans le menu MJ « Voir en tant que… ».

### Mise à jour v10 (Module « Chroniques » — Bibliothèque POV, Liseuse littéraire & Studio `.md`)
1. **Migration SQL (`supabase/migration_v10.sql`)** : exécutez [`supabase/migration_v10.sql`](supabase/migration_v10.sql) dans le SQL Editor de Supabase (100 % idempotente) **avant de pousser sur `main`** :
   - crée les tables `public.chronicle_books` et `public.chronicle_chapters` (avec triggers `updated_at`, index et contrainte `UNIQUE (book_id, chapter_number)`) ;
   - active **RLS stricte** (`gm_only` / `targeted` via `revealed_to_user_ids` / `players` / `public`, chapitres `is_published = true` pour les non-admins) ;
   - crée les RPC `get_chronicle_book_by_share_link(p_slug, p_token)` (accessible à `anon` et `authenticated` pour lire un livre partagé sans compte) et `reorder_chronicle_chapters(p_book_id, p_ordered_ids)` (`ADMIN` uniquement) ;
   - active Supabase Realtime sur les deux tables.
2. **Nouvel onglet « Chroniques »** (`/chroniques`, `/chroniques/:slug`, `/chroniques/:slug/chapitre/:chapterNumber` et variantes `/partage/:token`) :
   - **Studio MJ** : création/configuration de livres, couvertures WebP (`jdr-media/book-covers/`) ou typographiques automatiques, import multi-chapitres `.md` (drag & drop, tri naturel, extraction `# H1`, gestion conflits remplacer/ajouter), réordonnancement, édition Markdown en ligne avec aperçu en direct, liens de partage secrets.
   - **Liseuse littéraire** : 5 thèmes (*Papier*, *Sépia*, *Nuit*, *Encre OLED*, *Système ORV*), 4 polices (*Newsreader*, *EB Garamond*, *Inter*, *Atkinson Hyperlegible*), **mode Défilement continu ou Livre paginé** (1 page sur mobile/tablette, option **Double page** avec ombre de reliure centrale sur grand écran ≥ 1100 px, swipe tactile & flèches `←`/`→`), taille/interligne/largeur/alignement justifié/lettrine, barre de progression, mode Zen auto-masquant, marque-pages locaux, reprise automatique (`localStorage`) et raccourcis clavier (`←`/`→`, `T`, `A`, `H`).
   - **Export EPUB 3 côté client** : bouton **« Télécharger en EPUB »** sur la page de garde du livre (si `allow_epub_export = true`), généré directement dans le navigateur avec `jszip` (couverture image ou SVG typographique de fallback si CORS, chapitres XHTML, `nav.xhtml`, `toc.ncx`, `content.opf`).
   - Compatible à 100 % avec le Mode Aperçu Local (1 livre démo fictif neutre) et le mode MJ **« Voir en tant que… »**.

### Mise à jour v11 (Tournoi A vs K corrigé, LCQ ouvert à tous & Fiches Smash post-draft)
1. **Migration SQL (`supabase/migration_v11.sql`)** : exécutez [`supabase/migration_v11.sql`](supabase/migration_v11.sql) dans le SQL Editor de Supabase (100 % idempotente) **après `migration_v10.sql`** :
   - corrige la fin du **Tournoi Classe A vs Classe K** (QF #1 double élimination `Goro` / `Admond Traphine`, DF #1 `Yataro` 1–0 `Reinhold`, DF #2 `Kayn` Bye, Finale `Kayn` 1–0 `Yataro` avec mention publique de l'interruption par un chat ; `Rael Leukos` reste strictement isolé sans lien ni portrait) ;
   - ajoute `entered_at_stage_order` et `is_lcq_wildcard` sur `public.tournament_participants`, vide `smash_info` et met à jour les règles du **LCQ Kirby Air Riders** (ouvert à tous, éliminés Épreuves 1 & 2 + candidats hors Top 32) ;
   - crée la table `public.tournament_smash_loadouts` avec **RLS stricte** (**0 ligne** visible par les joueurs/visiteurs tant que les **16 picks** de draft ne sont pas placés), active Supabase Realtime, et seed uniquement les **15 fiches Smash validées** (12 Top 32 + 3 hors Top 32 : `Mahiru Hiruma`, `Akifumi`, `Alexander` — **`Illisio`, `Kayn` et `Lios` volontairement laissés vides** pour ajout manuel MJ).
2. **Synchronisation optionnelle des scripts** : `npm.cmd run seed` est également aligné (non destructif) avec `migration_v11.sql`.

---

## 6. Déploiement gratuit sur GitHub Pages

Le workflow [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) déploie automatiquement le site à chaque push sur `main`.

1. Dans votre dépôt GitHub (`Baat01/site-web-jdr`) :
   - **Settings → Pages → Source** : sélectionnez **GitHub Actions**.
   - **Settings → Secrets and variables → Actions** : ajoutez `VITE_SUPABASE_URL` et `VITE_SUPABASE_ANON_KEY` *(jamais `SUPABASE_SERVICE_ROLE_KEY`)* .
2. Poussez vos modifications sur `main` : le site sera publié sur `https://baat01.github.io/site-web-jdr/`.
