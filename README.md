# Qaa (قاعة) – Gestion des salles et des locaux universitaires (module R13)

Plateforme universitaire de gestion du patrimoine et de l'occupation des salles (Université Badji Mokhtar – Annaba), module **R13** du PUI v6.0.

## Démarrage rapide

```bash
npm install
cp .env.example .env   # Renseigner VITE_SUPABASE_URL et VITE_SUPABASE_ANON_KEY
npm run dev
```

## Garder le site en marche

`npm run site` lance un superviseur qui vérifie `http://localhost:5173` et relance automatiquement Vite s'il s'arrête ou plante.

```bash
npm run site:start  # démarre le superviseur en arrière-plan
npm run site:stop   # arrête le superviseur et le serveur Vite
npm run site        # superviseur au premier plan (garder la fenêtre ouverte)
```

Les journaux sont écrits dans `logs/dev-server.log` (dossier ignoré par Git).

## Base de données (Supabase)

1. Exécuter `supabase/schema.sql` puis `supabase/seed.sql`.
2. Exécuter les migrations dans l'ordre (`supabase/migrations/002_*.sql` à `015_*.sql`). La migration `012_chef_affectation_cours.sql` crée les fonctions d'affectation des cours par le chef de département ; sans elle, la page « Affectation des cours » affiche une erreur de migration.
3. Exécuter `select public.reset_demo();` pour initialiser le jeu de démonstration.

## Comptes de démonstration (mot de passe : `Demo2026!`)

- **Étudiant :** `etudiant@demo.dz`
- **Enseignant :** `enseignant@demo.dz`
- **Agent ATS :** `ats@demo.dz`
- **Chef de département (Sciences) :** `chef_departement@demo.dz`
- **Chef de département (Médecine générale) :** `chef.medecine@demo.dz`
- **Doyen (Faculté des Sciences) :** `doyen@demo.dz`
- **Doyen (Faculté de Médecine) :** `doyen.medecine@demo.dz`
- **Rectorat :** `rectorat@demo.dz`

## API R13 pour R2 (Emploi du temps) et R6 (Événements) — M5

- **Spécification OpenAPI :** [`docs/openapi.yaml`](docs/openapi.yaml)
  - `AP-01` : `POST /rest/v1/rpc/room_availability`
  - `AP-02` : `POST /rest/v1/rpc/request_booking` (avec contrôle capacité, priorité, zéro double réservation et idempotence `p_idem`)
- **Exécuter le client de test R2/R6 :**

```bash
npm run test:api
```
