# 🚕 Courses Chauffeurs

Application mobile **gratuite** pour une équipe de chauffeurs : saisie des courses, totaux de la semaine (brut et net), notes avec rappels, messages, cartes des zones et voitures en direct.

- **iPhone et Android**, installable depuis le navigateur (PWA), sans App Store ni Google Play
- **Coût : 0 $** : Supabase, Cloudflare Pages, OpenRouteService et OpenFreeMap en version gratuite
- En ligne : **https://courseschauffeurs.pages.dev**

---

## Sommaire
1. [Fonctions](#fonctions)
2. [Règles de calcul](#règles-de-calcul)
3. [Technologies](#technologies)
4. [Structure du projet](#structure-du-projet)
5. [Installation complète](#installation-complète)
6. [Mise en ligne et mises à jour](#mise-en-ligne-et-mises-à-jour)
7. [Installer l'application sur un téléphone](#installer-lapplication-sur-un-téléphone)
8. [Entretien](#entretien)
9. [Limites de la version gratuite](#limites-de-la-version-gratuite)

---

## Fonctions

### Chauffeur
| Onglet | Ce qu'il fait |
|---|---|
| **Course** | Montant + type de paiement en deux touches. Bouton **En service / Hors service**. Liste des courses du jour. |
| **Semaine** | Total **brut** et total **net**, semaines passées, **PDF** à partager. Liste de **toutes les courses jour par jour**, modifiables (montant, type, date) ou supprimables. |
| **Carte** | **Carte Loyal** (commune) ou **sa propre carte** (zones dessinées au doigt). « Vous êtes dans : Zone X ». **Y aller avec Google Maps** vers l'entrée la plus proche de la zone. Trajet et guidage vocal aussi possibles dans l'application. |
| **Notes** | Rappels « telle heure, telle zone » : une fois, tous les jours, du lundi au vendredi ou jours choisis. Notification avant l'heure. |
| **Messages** | Messages du gestionnaire, avec pastille rouge pour les non lus. |
| **Réglages** | Notifications (activer, délai de 0 à 15 min, vibration), formulaire **Améliorer l'application**, déconnexion. |

Le chauffeur se connecte **une seule fois** (nom d'utilisateur + code) et reste connecté.

### Gestionnaire
| Onglet | Ce qu'il fait |
|---|---|
| **Équipe** | Créer, désactiver ou réactiver un chauffeur. Totaux de la semaine par chauffeur. |
| **Sommaires** | Brut / net par chauffeur ou pour tous, tableau par chauffeur, PDF, correction de n'importe quelle course. |
| **Carte** | **Voitures en direct** (seulement les chauffeurs en service, mise à jour toutes les 10 s, « Position perdue » si l'application est fermée). **Cartes des zones** : carte Loyal, carte de chaque chauffeur, **import KML** depuis Google My Maps. |
| **Notes** | Notes et rappels de chaque chauffeur. |
| **Envoyer** | Notification à un chauffeur ou à tous, tout de suite ou à une heure fixée. |
| **Avis** | Commentaires des chauffeurs, à marquer comme lus ou réalisés. |

### Règles automatiques
- Entrer une course met le chauffeur **en service**.
- Chaque passage en service ou hors service est **enregistré dans un historique**.
- Hors service ou compte désactivé : la position est **effacée** et n'est plus partagée.
- Désactiver un chauffeur le met hors service et l'inscrit dans l'historique.

---

## Règles de calcul

La semaine va du **lundi 0 h 00 au dimanche minuit**.

Les déductions sont **datées** dans [`src/lib/config.js`](src/lib/config.js) (`RULES`). Chaque course suit la règle en vigueur **à sa date** : les anciennes semaines gardent leur ancien calcul.

| Période | Pourcentage | Frais fixes par course |
|---|---|---|
| Avant le 16 novembre 2026 | 10 % sur TAD, TAL, Coupon gouvernement, Postes Canada | — |
| **Depuis le 16 novembre 2026** | **20 %** Postes Canada · **10 %** TAD, TAL, STO, Coupon gouvernement | **1,05 $** sur TAD, TAL et STO |

Comptant, Interac et Coupon Loyal : aucune déduction. STO : aucune déduction avant le 16 novembre 2026.

**Changer les règles :** ajouter une nouvelle ligne à la fin de `RULES` avec la date de début (`from`). Ne pas modifier les anciennes lignes.

---

## Technologies

| Rôle | Outil (gratuit) |
|---|---|
| Interface | React 18 + Vite, application installable (PWA) |
| Base de données, comptes, sécurité | Supabase (PostgreSQL + Row Level Security) |
| Fonctions serveur | Supabase Edge Functions (Deno) |
| Horloge (chaque minute) | `pg_cron` + `pg_net` dans Supabase |
| Notifications | Web Push (clés VAPID) |
| Cartes | MapLibre GL + fonds OpenFreeMap / OpenStreetMap |
| Calcul de trajet | OpenRouteService (2 000 trajets par jour) |
| Navigation | Application Google Maps du téléphone (Plans d'Apple en secours) |
| PDF | jsPDF, créé sur le téléphone |
| Hébergement | Cloudflare Pages (mise à jour automatique depuis GitHub) |
| Base toujours éveillée | GitHub Actions (robot quotidien) + horloge Supabase |

---

## Structure du projet

```
├── src/
│   ├── App.jsx                  Connexion, choix chauffeur / gestionnaire
│   ├── lib/
│   │   ├── config.js            Types de paiement et RÈGLES de déduction
│   │   ├── week.js              Semaine, totaux brut / net
│   │   ├── pdf.js               Création du PDF
│   │   ├── data.js              Lecture des courses
│   │   ├── push.js              Notifications
│   │   ├── location.js          GPS et partage de position (en service seulement)
│   │   ├── geo.js               Zones, point d'entrée, import KML
│   │   └── zones.js             Zones, trajet, ouverture de Google Maps
│   └── screens/                 Tous les écrans
├── public/
│   ├── sw.js                    Service worker (installation, notifications, cache)
│   └── manifest.webmanifest     Nom et icônes de l'application
├── supabase/
│   ├── schema.sql               Phase 1 : profils, courses, historique, sécurité
│   ├── phase2.sql               Phase 2 : notes, messages, avis, notifications, horloge
│   ├── phase3.sql               Phase 3 : zones, positions en direct
│   ├── phase4.sql               Phase 4 : sécurité renforcée, historique de désactivation
│   └── functions/
│       ├── create-driver/       Création d'un compte chauffeur (gestionnaire)
│       ├── dispatch/            Envoi des notifications (appelée chaque minute)
│       └── route/               Calcul du plus court chemin
├── .github/workflows/
│   └── garder-base-eveillee.yml Robot quotidien
├── .env.example                 Modèle de configuration locale
└── .env.production              Configuration publique de la version en ligne
```

---

## Installation complète

> À faire **une seule fois**. Dans Supabase, le code se colle dans **SQL Editor → New query → Run**, et les fonctions dans **Edge Functions → Deploy a new function → Via Editor**.

### 1. Base de données (Supabase, gratuit)
1. Créer un projet sur **supabase.com** (plan Free).
2. Exécuter, **dans l'ordre** : `schema.sql`, `phase2.sql`, `phase3.sql`, `phase4.sql`.
   - `phase2.sql` contient l'adresse du projet dans l'horloge (`cron.schedule`) : la remplacer si le projet change.
3. **Authentication → Sign In / Providers** : désactiver **« Allow new users to sign up »**. Seul le gestionnaire crée les comptes.

### 2. Compte gestionnaire
1. **Authentication → Users → Add user** : email `votrenom@chauffeurs.invalid`, mot de passe = votre code (6 chiffres ou plus), cocher **Auto Confirm User**.
2. Dans le SQL Editor (remplacer `votrenom` et `Votre Nom`) :
   ```sql
   insert into public.profiles (id, name, username, role)
   select id, 'Votre Nom', 'votrenom', 'manager'
   from auth.users where email = 'votrenom@chauffeurs.invalid';
   ```

### 3. Fonctions serveur
Déployer les 3 dossiers de `supabase/functions/` sous leur nom exact (`create-driver`, `dispatch`, `route`). Pour **chacune**, dans **Settings**, **désactiver « Verify JWT with legacy secret »** : les fonctions vérifient elles-mêmes la connexion.

### 4. Secrets (Edge Functions → Secrets)
| Nom | Valeur |
|---|---|
| `VAPID_PRIVATE_KEY` | Clé privée des notifications (dans votre `.env` local, jamais sur GitHub) |
| `ORS_API_KEY` | Clé gratuite d'OpenRouteService (**account.heigit.org → API Key**), une seule ligne qui commence par `ey` |

> La **clé publique** VAPID est dans `.env.production` et dans `supabase/functions/dispatch/index.ts`. Si vous générez une nouvelle paire de clés, changez les deux endroits **et** le secret.

### 5. Configuration de l'application
- **`.env.production`** (sur GitHub) : adresse Supabase, clé **publiable** (`sb_publishable_…`) et clé publique VAPID. Ces valeurs sont publiques par conception.
- **`.env`** (seulement sur votre ordinateur) : copie de `.env.example` pour tester localement.

⛔ Ne jamais mettre la clé **secrète** de Supabase (`sb_secret_…` / `service_role`) dans le code ou sur GitHub.

### 6. Tester sur l'ordinateur
```powershell
npm install
```
```powershell
npm run dev
```
Puis ouvrir http://localhost:5173.

---

## Mise en ligne et mises à jour

- **Cloudflare Pages** est relié à ce dépôt GitHub (branche `main`) : commande `npm run build`, dossier `dist`.
- **Chaque envoi sur GitHub** (GitHub Desktop → Push) remet l'application en ligne en 1 à 2 minutes.
- Les téléphones reçoivent la nouvelle version quand on **ferme complètement** l'application et qu'on la rouvre.
- Les fichiers de `supabase/` ne se déploient **pas** tout seuls : coller le nouveau code dans Supabase (fonction → **Code** → **Deploy updates**, ou SQL Editor).

### Carte Loyal (Google My Maps)
Dans l'application : **Carte → Cartes des zones → Importer la carte Loyal**.
Dans My Maps, exporter avec : **Toute la carte** · ❌ décocher « Garder les données à jour avec un lien réseau KML » · ✅ cocher « Exporter au format .KML ».
Les lignes fermées dessinées dans My Maps deviennent automatiquement des zones.

---

## Installer l'application sur un téléphone

1. Le gestionnaire crée le compte dans **Équipe** et envoie : le lien, le nom d'utilisateur et le code.
2. **iPhone** : ouvrir le lien dans **Safari** (pas Chrome) → **Partager** → **Sur l'écran d'accueil** → ouvrir l'icône **Courses**.
   **Android** : ouvrir dans **Chrome** → **⋮** → **Installer l'application**.
3. Se connecter, puis **Réglages → Activer** les notifications et **autoriser la localisation**.

Un cadre jaune explique ces étapes quand l'application est ouverte dans le navigateur au lieu de l'icône.

> Sur iPhone, les notifications ne fonctionnent **que** dans l'application installée depuis Safari (iOS 16.4 ou plus récent).

---

## Entretien

| Sujet | Quoi faire |
|---|---|
| **Base en pause** (7 jours sans activité, plan gratuit) | L'horloge (chaque minute) et le robot GitHub la gardent éveillée. Si elle est en pause : supabase.com → projet → **Restore project**. |
| **Robot GitHub en pause** (60 jours sans modification du dépôt) | GitHub envoie un courriel : onglet **Actions** → **Enable workflow**. Secrets requis : `SUPABASE_URL`, `SUPABASE_ANON_KEY` (clé publiable). |
| **« Trajet introuvable »** | Lire le message rouge : clé `ORS_API_KEY` refusée, quota dépassé, ou point trop loin d'une route. HeiGIT remplace progressivement `api.openrouteservice.org` par `api.heigit.org` : changer l'adresse dans `supabase/functions/route/index.ts` si le service s'arrête. |
| **Notifications absentes** | Vérifier que l'application est installée depuis Safari, puis **Réglages → Activer**. Le secret `VAPID_PRIVATE_KEY` doit exister. |
| **Nouveau taux de déduction** | Ajouter une ligne datée dans `RULES` (`src/lib/config.js`). |

---

## Limites de la version gratuite

- La position en direct est envoyée **seulement quand l'application est ouverte** à l'écran (limite des applications web sur iPhone).
- Le calcul de trajet **dans l'application** ne connaît pas le trafic. Le bouton **Google Maps**, lui, en tient compte.
- L'application n'est pas dans l'App Store ni dans Google Play. Une vraie application de store est possible plus tard (99 $ US par an chez Apple, 25 $ US une fois chez Google), en réutilisant ce code.
- Loi 25 (Québec) : informer les chauffeurs que leur position est partagée **seulement en service**, pour le suivi des voitures.
