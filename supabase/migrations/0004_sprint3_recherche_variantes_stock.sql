-- Sprint 3 : recherche (US02), filtres (US03), modification produit (US13),
-- désactivation produit (US14), couleurs/tailles (US15) et stock (US16).
-- À exécuter dans Supabase > SQL Editor APRÈS 0001 à 0003. Réexécutable.

-- ---------------------------------------------------------------------------
-- US02 : recherche rapide sur le nom et la description
-- ---------------------------------------------------------------------------
create extension if not exists pg_trgm;

create index if not exists products_name_trgm_idx
  on public.products using gin (name gin_trgm_ops);

create index if not exists products_description_trgm_idx
  on public.products using gin (description gin_trgm_ops);

-- US03 : filtres par catégorie et prix
create index if not exists products_category_price_idx
  on public.products (category, price);

-- ---------------------------------------------------------------------------
-- US13 : updated_at tenu à jour automatiquement
-- ---------------------------------------------------------------------------
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists products_touch_updated_at on public.products;
create trigger products_touch_updated_at
  before update on public.products
  for each row execute function public.touch_updated_at();

-- US14 : la désactivation passe par is_active (colonne déjà présente).
-- La policy « catalogue public : produits actifs » masque déjà les produits
-- inactifs aux clients ; seul le responsable les voit encore.

-- ---------------------------------------------------------------------------
-- US15 + US16 : variantes couleur × taille avec leur stock
-- ---------------------------------------------------------------------------
create table if not exists public.product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  color text not null check (char_length(trim(color)) between 1 and 40),
  size text not null check (size in ('XS', 'S', 'M', 'L', 'XL', 'XXL', 'TU')),
  stock integer not null default 0 check (stock >= 0 and stock <= 100000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (product_id, color, size)
);

create index if not exists product_variants_product_idx
  on public.product_variants (product_id);

-- Filtres couleur / taille côté client (US03).
create index if not exists product_variants_color_size_idx
  on public.product_variants (lower(color), size)
  where stock > 0;

drop trigger if exists product_variants_touch_updated_at on public.product_variants;
create trigger product_variants_touch_updated_at
  before update on public.product_variants
  for each row execute function public.touch_updated_at();

alter table public.product_variants enable row level security;

drop policy if exists "lecture variantes des produits visibles" on public.product_variants;
create policy "lecture variantes des produits visibles"
  on public.product_variants for select
  using (
    public.is_admin()
    or exists (
      select 1 from public.products p
      where p.id = product_id and p.is_active
    )
  );

drop policy if exists "admin : écriture variantes" on public.product_variants;
create policy "admin : écriture variantes"
  on public.product_variants for all
  using (public.is_admin())
  with check (public.is_admin());

-- ---------------------------------------------------------------------------
-- Données de démonstration : quelques variantes pour le catalogue de démo
-- ---------------------------------------------------------------------------
insert into public.product_variants (product_id, color, size, stock)
select p.id, v.color, v.size, v.stock
from public.products p
join (values
  ('00000000-0000-4000-8000-000000000001'::uuid, 'Blanc', 'S', 8),
  ('00000000-0000-4000-8000-000000000001'::uuid, 'Blanc', 'M', 12),
  ('00000000-0000-4000-8000-000000000001'::uuid, 'Noir', 'L', 5),
  ('00000000-0000-4000-8000-000000000002'::uuid, 'Beige', 'M', 4),
  ('00000000-0000-4000-8000-000000000003'::uuid, 'Noir', 'M', 2),
  ('00000000-0000-4000-8000-000000000003'::uuid, 'Noir', 'L', 0),
  ('00000000-0000-4000-8000-000000000004'::uuid, 'Bleu', 'M', 6),
  ('00000000-0000-4000-8000-000000000004'::uuid, 'Bleu', 'L', 3),
  ('00000000-0000-4000-8000-000000000005'::uuid, 'Rouge', 'S', 3),
  ('00000000-0000-4000-8000-000000000006'::uuid, 'Noir', 'XL', 7)
) as v(product_id, color, size, stock) on v.product_id = p.id
on conflict (product_id, color, size) do nothing;
