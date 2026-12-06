-- Sprint 2 : catalogue (US01), connexion responsable (US11),
-- ajout produit (US12) et image d'essayage (US18).
-- À exécuter dans Supabase > SQL Editor (ou `supabase db push`).

-- ---------------------------------------------------------------------------
-- Rôle administrateur
-- ---------------------------------------------------------------------------
create table if not exists public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.admins enable row level security;

drop policy if exists "admins lisent leur propre ligne" on public.admins;
create policy "admins lisent leur propre ligne"
  on public.admins for select
  using (auth.uid() = user_id);

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

-- ---------------------------------------------------------------------------
-- Produits
-- ---------------------------------------------------------------------------
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 120),
  description text not null default '' check (char_length(description) <= 2000),
  price numeric(10, 2) not null check (price >= 0),
  category text not null check (category in ('haut', 'bas', 'robe', 'veste', 'accessoire')),
  image_url text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists products_active_created_idx
  on public.products (is_active, created_at desc);

alter table public.products enable row level security;

drop policy if exists "catalogue public : produits actifs" on public.products;
create policy "catalogue public : produits actifs"
  on public.products for select
  using (is_active or public.is_admin());

drop policy if exists "admin : création produit" on public.products;
create policy "admin : création produit"
  on public.products for insert
  with check (public.is_admin());

drop policy if exists "admin : modification produit" on public.products;
create policy "admin : modification produit"
  on public.products for update
  using (public.is_admin())
  with check (public.is_admin());

-- ---------------------------------------------------------------------------
-- Image d'essayage (PNG transparent + points d'ancrage normalisés 0..1)
-- ---------------------------------------------------------------------------
create table if not exists public.product_tryon_images (
  product_id uuid primary key references public.products (id) on delete cascade,
  image_url text not null,
  image_width integer not null check (image_width > 0),
  image_height integer not null check (image_height > 0),
  -- Épaules telles qu'on les voit sur l'image (gauche/droite de l'écran).
  anchor_left_shoulder_x real not null check (anchor_left_shoulder_x between 0 and 1),
  anchor_left_shoulder_y real not null check (anchor_left_shoulder_y between 0 and 1),
  anchor_right_shoulder_x real not null check (anchor_right_shoulder_x between 0 and 1),
  anchor_right_shoulder_y real not null check (anchor_right_shoulder_y between 0 and 1),
  updated_at timestamptz not null default now(),
  check (anchor_left_shoulder_x < anchor_right_shoulder_x)
);

alter table public.product_tryon_images enable row level security;

drop policy if exists "lecture publique des images d'essayage" on public.product_tryon_images;
create policy "lecture publique des images d'essayage"
  on public.product_tryon_images for select
  using (true);

drop policy if exists "admin : écriture image d'essayage" on public.product_tryon_images;
create policy "admin : écriture image d'essayage"
  on public.product_tryon_images for all
  using (public.is_admin())
  with check (public.is_admin());

-- ---------------------------------------------------------------------------
-- Stockage des images
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('product-images', 'product-images', true)
on conflict (id) do nothing;

drop policy if exists "lecture publique product-images" on storage.objects;
create policy "lecture publique product-images"
  on storage.objects for select
  using (bucket_id = 'product-images');

drop policy if exists "admin : upload product-images" on storage.objects;
create policy "admin : upload product-images"
  on storage.objects for insert
  with check (bucket_id = 'product-images' and public.is_admin());

drop policy if exists "admin : remplacement product-images" on storage.objects;
create policy "admin : remplacement product-images"
  on storage.objects for update
  using (bucket_id = 'product-images' and public.is_admin());

-- Pour donner le rôle responsable à un compte créé dans Authentication > Users :
-- insert into public.admins (user_id) values ('<uuid-du-compte>');


-- Données de démonstration + rôle responsable. Réexécutable sans doublons.

-- ---------------------------------------------------------------------------
-- Rôle responsable : donné à tous les comptes existants au moment de l'exécution.
-- L'app n'a pas d'inscription client : les seuls comptes sont ceux créés dans
-- Authentication > Users. Désactivez aussi « Allow new users to sign up ».
-- ---------------------------------------------------------------------------
insert into public.admins (user_id)
select id from auth.users
on conflict (user_id) do nothing;

-- ---------------------------------------------------------------------------
-- Catalogue de démonstration
-- ---------------------------------------------------------------------------
insert into public.products (id, name, description, price, category, image_url)
values
  ('00000000-0000-4000-8000-000000000001', 'T-shirt col rond',
   'T-shirt col rond 100 % coton, coupe droite.', 39.90, 'haut',
   'https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?auto=format&fit=crop&w=600&q=80'),
  ('00000000-0000-4000-8000-000000000002', 'T-shirt imprimé',
   'T-shirt écru à grand imprimé bleu.', 29.90, 'haut',
   'https://images.unsplash.com/photo-1576566588028-4147f3842f27?auto=format&fit=crop&w=600&q=80'),
  ('00000000-0000-4000-8000-000000000003', 'Blouson en cuir',
   'Blouson perfecto en cuir noir, zips métalliques.', 149.00, 'veste',
   'https://images.unsplash.com/photo-1551028719-00167b16eac5?auto=format&fit=crop&w=600&q=80'),
  ('00000000-0000-4000-8000-000000000004', 'Jean droit',
   'Jean coupe droite, brut ou délavé.', 119.00, 'bas',
   'https://images.unsplash.com/photo-1542272604-787c3835535d?auto=format&fit=crop&w=600&q=80'),
  ('00000000-0000-4000-8000-000000000005', 'Robe longue rouge',
   'Robe longue fluide pour les grandes occasions.', 135.00, 'robe',
   'https://images.unsplash.com/photo-1595777457583-95e059d581b8?auto=format&fit=crop&w=600&q=80'),
  ('00000000-0000-4000-8000-000000000006', 'T-shirt noir',
   'T-shirt noir avec logo brodé.', 45.00, 'haut',
   'https://images.unsplash.com/photo-1618354691373-d851c5c3a990?auto=format&fit=crop&w=600&q=80')
on conflict (id) do nothing;


-- Tout compte créé devient responsable.
-- PRÉREQUIS DE SÉCURITÉ : inscriptions publiques désactivées
-- (Authentication > Sign In / Providers > « Allow new users to sign up » = off).
-- Les comptes ne peuvent alors être créés que depuis le tableau de bord Supabase.

create or replace function public.grant_admin_to_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.admins (user_id) values (new.id)
  on conflict (user_id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_grant_admin on auth.users;
create trigger on_auth_user_created_grant_admin
  after insert on auth.users
  for each row execute function public.grant_admin_to_new_user();

-- Comptes déjà existants.
insert into public.admins (user_id)
select id from auth.users
on conflict (user_id) do nothing;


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
