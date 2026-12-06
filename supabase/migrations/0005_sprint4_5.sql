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

-- ---------------------------------------------------------------------------
-- US10 : essayer d'autres catégories (bas, accessoires)
-- ---------------------------------------------------------------------------
-- Partie du corps sur laquelle l'article s'ajuste :
--   shoulders = épaules (haut, robe, veste), hips = hanches (bas), head = oreilles (accessoire).
alter table public.product_tryon_images
  add column if not exists anchor_kind text not null default 'shoulders'
  check (anchor_kind in ('shoulders', 'hips', 'head'));

-- Les 4 colonnes anchor_*_shoulder_* sont conservées (pas de renommage, l'app déjà
-- installée continue de fonctionner) et se lisent désormais comme « point A / point B » :
-- point A = à gauche de l'écran, point B = à droite, quelle que soit la partie du corps.
comment on column public.product_tryon_images.anchor_kind is
  'Partie du corps : shoulders (épaules), hips (hanches) ou head (oreilles).';
comment on column public.product_tryon_images.anchor_left_shoulder_x is
  'Point A (gauche de l''écran), x normalisé 0..1 : épaule, hanche ou oreille selon anchor_kind.';
comment on column public.product_tryon_images.anchor_left_shoulder_y is
  'Point A (gauche de l''écran), y normalisé 0..1.';
comment on column public.product_tryon_images.anchor_right_shoulder_x is
  'Point B (droite de l''écran), x normalisé 0..1 : épaule, hanche ou oreille selon anchor_kind.';
comment on column public.product_tryon_images.anchor_right_shoulder_y is
  'Point B (droite de l''écran), y normalisé 0..1.';
