# Courses Chauffeurs : guide d'installation

Application web installable (PWA) pour iPhone et Android. **Coût : 0 $.**

## Ce qui est prêt (phase 1)

- Connexion avec un nom d'utilisateur et un code. Le chauffeur reste connecté.
- **En service / Hors service**. Entrer une course met le chauffeur en service automatiquement. Chaque changement est enregistré dans un historique.
- Saisie d'une course : montant + type (Comptant, Interac, Coupon gouvernement, Coupon Loyal, Postes Canada, STO, TAL, TAD). Modifier ou supprimer.
- Sommaire de la semaine (lundi 00 h → dimanche minuit) : **total brut** et **total net** (−10 % sur TAD, TAL, Coupons gouvernement, Postes Canada). Semaines passées. **PDF**.
- Gestionnaire : créer, désactiver ou réactiver les chauffeurs, voir les sommaires de chacun ou de tous, supprimer une course, PDF.
- Robot gratuit qui empêche la base de données de se mettre en pause.

**À venir :** phase 2 (notes, notifications, messages, avis) et phase 3 (cartes, chemin le plus court, voitures en direct).

---

## Étape 1 : créer la base de données (gratuit, sans carte de crédit)

1. Allez sur **supabase.com** et créez un compte.
2. Cliquez sur **New project**.
   - Nom : `courses-chauffeurs`
   - Mot de passe de la base : choisissez-en un et **gardez-le**.
   - Région : **Canada (Central)**.
   - Plan : **Free**.
3. Attendez environ 2 minutes que le projet soit prêt.

## Étape 2 : créer les tables

1. Dans Supabase, menu de gauche : **SQL Editor** → **New query**.
2. Ouvrez le fichier `supabase/schema.sql` de ce dossier, copiez **tout** le texte et collez-le.
3. Cliquez sur **Run**. Le message « Success » doit apparaître.

## Étape 3 : créer votre compte gestionnaire

1. Menu de gauche : **Authentication** → **Users** → **Add user** → **Create new user**.
   - Email : `votrenom@chauffeurs.invalid` (remplacez `votrenom`, en minuscules, sans accent ni espace)
   - Password : votre code (6 chiffres ou plus)
   - Cochez **Auto Confirm User**
2. Retournez dans **SQL Editor** → **New query**, collez ceci en remplaçant les deux `votrenom` et `Votre Nom`, puis **Run** :

```sql
insert into public.profiles (id, name, username, role)
select id, 'Votre Nom', 'votrenom', 'manager'
from auth.users where email = 'votrenom@chauffeurs.invalid';
```

Pour vous connecter dans l'application : nom d'utilisateur `votrenom`, et votre code.

## Étape 4 : installer la fonction « créer un chauffeur »

1. Menu de gauche : **Edge Functions** → **Deploy a new function** → **Via Editor**.
2. Nom de la fonction : `create-driver` (exactement).
3. Effacez le code d'exemple, collez tout le contenu de `supabase/functions/create-driver/index.ts`.
4. Cliquez sur **Deploy function**.

## Étape 5 : relier l'application à la base de données

1. Dans Supabase : **Project Settings** → **API**. Copiez :
   - **Project URL**
   - la clé **anon public**
2. Dans ce dossier, copiez le fichier `.env.example` et nommez la copie `.env`.
3. Ouvrez `.env` avec le Bloc-notes et collez les deux valeurs.

> La clé **anon public** peut être dans l'application : la sécurité est assurée par les règles de la base de données. Ne mettez **jamais** la clé `service_role` dans l'application.

### Essayer sur votre ordinateur

```powershell
npm install
```

```powershell
npm run dev
```

Ouvrez l'adresse affichée (par exemple http://localhost:5173).

---

## Étape 6 : mettre l'application en ligne (gratuit)

### 6a. Mettre le projet sur GitHub (privé)

1. Créez un compte sur **github.com**.
2. Installez **GitHub Desktop** (desktop.github.com).
3. Dans GitHub Desktop : **File → Add local repository** → choisissez ce dossier → **create a repository**.
4. Cliquez sur **Publish repository** et laissez **Keep this code private** coché.

Le fichier `.env` n'est **pas** envoyé sur GitHub (il est ignoré exprès).

### 6b. Publier avec Cloudflare Pages

1. Créez un compte sur **dash.cloudflare.com** (gratuit).
2. **Workers & Pages** → **Create** → **Pages** → **Connect to Git** → choisissez votre projet GitHub.
3. Réglages :
   - Framework preset : **Vite**
   - Build command : `npm run build`
   - Build output directory : `dist`
   - **Environment variables** : ajoutez `VITE_SUPABASE_URL` et `VITE_SUPABASE_ANON_KEY` avec les mêmes valeurs que dans `.env`.
4. **Save and Deploy**. Vous obtenez une adresse comme `https://courses-chauffeurs.pages.dev`.

Chaque fois que vous publiez une modification dans GitHub Desktop, le site se met à jour tout seul.

## Étape 7 : activer le robot qui garde la base éveillée

Le robot est déjà dans le projet (`.github/workflows/garder-base-eveillee.yml`). Il réveille la base de données chaque jour vers 5 h du matin.

1. Sur github.com, ouvrez votre projet → **Settings** → **Secrets and variables** → **Actions** → **New repository secret**.
2. Ajoutez deux secrets :
   - `SUPABASE_URL` = votre Project URL
   - `SUPABASE_ANON_KEY` = votre clé anon public
3. Onglet **Actions** → **Garder la base de données éveillée** → **Run workflow** pour tester. Une coche verte = ça marche.

**À savoir :** GitHub met en pause les robots d'un projet qui n'a reçu **aucune modification pendant 60 jours**. Il vous envoie alors un courriel : cliquez sur **Enable workflow** dans l'onglet Actions. *(Option de secours gratuite : cron-job.org, avec la même adresse que le robot.)*

### Si la base de données est quand même en pause

1. Allez sur **supabase.com** et ouvrez votre projet.
2. Cliquez sur **Restore project**.
3. Attendez quelques minutes. Les données sont intactes.

---

## Étape 8 : donner l'application aux chauffeurs

1. Dans l'application, onglet **Équipe** → **Ajouter un chauffeur** : nom, nom d'utilisateur et code.
2. Envoyez au chauffeur : **l'adresse du site**, **son nom d'utilisateur** et **son code**.
3. Le chauffeur installe l'application :
   - **iPhone :** ouvrir l'adresse dans **Safari** → bouton **Partager** → **Sur l'écran d'accueil**.
   - **Android :** ouvrir l'adresse dans **Chrome** → menu **⋮** → **Installer l'application** (ou **Ajouter à l'écran d'accueil**).
4. Il ouvre l'icône **Courses** et se connecte une seule fois.

## Structure du projet

| Dossier ou fichier | Contenu |
|---|---|
| `src/screens/` | Les écrans (connexion, course, sommaire, équipe) |
| `src/lib/config.js` | Types de paiement et règle du 10 % |
| `src/lib/week.js` | Calcul de la semaine et des totaux |
| `src/lib/pdf.js` | Création du PDF |
| `supabase/schema.sql` | Tables et règles de sécurité |
| `supabase/functions/create-driver/` | Création des comptes chauffeurs |
| `.github/workflows/` | Le robot |
