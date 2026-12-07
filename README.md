# TryOn — essayage virtuel pour boutique de vêtements

Application mobile (Expo / React Native) qui numérise le catalogue d'une boutique physique et
permet au client d'**essayer virtuellement un vêtement sur son corps** avec la caméra du
téléphone. L'essayage superpose une image 2D détourée du vêtement, placée grâce à la détection
des points du corps (épaules, hanches, tête) : aucun modèle 3D n'est nécessaire.

Projet Personnel — Master 2 Ingénierie de Développement Mobile (équipe de 5, Scrum).

## Fonctionnalités

**Client**
- Catalogue, recherche, filtres, fiche produit, couleurs et tailles avec disponibilité
- Essayage en direct (caméra) ou sur photo, changement de vêtement pendant l'essayage
- Hauts, bas et accessoires ; favoris
- Studio : détection de la silhouette et fond studio (détourage sur l'appareil)

**Responsable de boutique** (onglet Admin, compte Supabase)
- Gestion des produits, variantes et stock
- Détourage automatique de la photo du vêtement sur le téléphone (gratuit, sans serveur)
- Éditeur pour corriger un détourage, placement des points d'ancrage
- Tableau de bord (essayages, produits populaires, stock)

## Stack technique

| Domaine | Choix |
|---|---|
| App | Expo SDK 58, React Native 0.88 (New Architecture), React 19, TypeScript strict |
| Navigation | Expo Router (`src/app`) |
| Vision | `expo-mediapipe-pose` (pose), module local `modules/tryon-cutout` (ML Kit sur Android, Vision sur iOS 17+), Skia (éditeur) |
| Backend | Supabase : Auth, Postgres + RLS (`supabase/migrations`), Storage, Edge Function `remove-background` |
| Validation | zod |
| Build / mises à jour | EAS Build, EAS Update |
| Tests | Jest (`src/**/__tests__`), `node --test` pour les Edge Functions |

## Organisation du code

```
src/app/          écrans (Expo Router)
src/components/   composants d'interface
src/features/     logique métier pure, testée
src/services/     accès Supabase, caméra, fichiers, modules natifs
src/types/        types et schémas zod
modules/          module natif local de détourage
plugins/          plugins de configuration Expo
supabase/         migrations SQL et Edge Functions
```

## Démarrer

1. `npm install`
2. Copier `.env.example` en `.env.local` et renseigner l'URL et la clé « anon » Supabase.
3. Base de données : exécuter `supabase/setup-complet.sql` (ou les migrations dans l'ordre).
4. L'app utilise des modules natifs : il faut un **development build** (pas Expo Go).
   `npx eas-cli@latest build --platform android --profile development`, puis `npx expo start`.

## Vérifications

```bash
npm run typecheck
npm run lint
npm test
npm run test:functions
```

## Build et mises à jour

- APK de test : `build-preview-apk.bat` (profil EAS `preview`).
- Mise à jour sans rebuild (code JS uniquement) : `publier-mise-a-jour.bat`.
- Le build Android ne cible que `arm64-v8a` et limite Gradle à 2 tâches parallèles
  (`plugins/with-gradle-workers.js`) pour tenir dans la mémoire des serveurs EAS gratuits.
