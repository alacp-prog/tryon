-- Sprint 4 et 5 : détourage automatique (US19), essayage d'autres catégories (US10),
-- tableau de bord du responsable (US17) et correction du détourage (US20).
-- À exécuter dans Supabase > SQL Editor APRÈS 0001 à 0004. Réexécutable.
-- Les favoris (US09) sont stockés sur le téléphone : aucune table côté serveur.

-- ---------------------------------------------------------------------------
-- US19 + US20 : photo d'origine d'un détourage automatique
-- ---------------------------------------------------------------------------
-- Renseignée quand l'image d'essayage vient de l'Edge Function remove-background,
-- null pour un PNG importé à la main. Sert à l'outil « Restaurer » (US20).
alter table public.product_tryon_images
  add column if not exists source_image_url text;
