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

-- ---------------------------------------------------------------------------
-- US17 : essais enregistrés (un par essai réel, au premier placement du vêtement)
-- ---------------------------------------------------------------------------
create table if not exists public.tryon_events (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  mode text not null check (mode in ('live', 'photo')),
  created_at timestamptz not null default now()
);

create index if not exists tryon_events_product_created_idx
  on public.tryon_events (product_id, created_at);

alter table public.tryon_events enable row level security;

-- Les clients n'ont pas de compte : tout le monde peut enregistrer un essai…
drop policy if exists "essais : enregistrement par tous" on public.tryon_events;
create policy "essais : enregistrement par tous"
  on public.tryon_events for insert
  with check (true);

-- … mais seul le responsable peut les lire.
drop policy if exists "essais : lecture responsable" on public.tryon_events;
create policy "essais : lecture responsable"
  on public.tryon_events for select
  using (public.is_admin());

-- ---------------------------------------------------------------------------
-- US17 : chiffres du tableau de bord, calculés côté serveur en un seul appel
-- ---------------------------------------------------------------------------
create or replace function public.admin_dashboard_stats()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  result jsonb;
begin
  if not public.is_admin() then
    raise exception 'Accès réservé au responsable.' using errcode = '42501';
  end if;

  select jsonb_build_object(
    'active_products', (select count(*) from products where is_active),
    'inactive_products', (select count(*) from products where not is_active),
    'tryable_products', (
      select count(*) from products p
      where p.is_active
        and exists (select 1 from product_tryon_images t where t.product_id = p.id)
    ),
    'total_stock', (select coalesce(sum(stock), 0) from product_variants),
    'out_of_stock_variants', (select count(*) from product_variants where stock = 0),
    'low_stock_variants', (select count(*) from product_variants where stock between 1 and 3),
    'stock_value', (
      select coalesce(sum(p.price * v.stock), 0)
      from product_variants v
      join products p on p.id = v.product_id
    ),
    'by_category', (
      select coalesce(
        jsonb_agg(
          jsonb_build_object('category', c.category, 'products', c.products, 'stock', c.stock)
          order by c.category
        ),
        '[]'::jsonb
      )
      from (
        select p.category, count(*) as products, coalesce(sum(s.stock), 0) as stock
        from products p
        left join (
          select product_id, sum(stock) as stock from product_variants group by product_id
        ) s on s.product_id = p.id
        group by p.category
      ) c
    ),
    'top_tried', (
      select coalesce(
        jsonb_agg(
          jsonb_build_object('product_id', t.product_id, 'name', t.name, 'tries', t.tries)
          order by t.tries desc, t.name
        ),
        '[]'::jsonb
      )
      from (
        select e.product_id, p.name, count(*) as tries
        from tryon_events e
        join products p on p.id = e.product_id
        where e.created_at >= now() - interval '30 days'
        group by e.product_id, p.name
        order by count(*) desc, p.name
        limit 5
      ) t
    )
  ) into result;

  return result;
end;
$$;

revoke all on function public.admin_dashboard_stats() from public, anon;
grant execute on function public.admin_dashboard_stats() to authenticated;
