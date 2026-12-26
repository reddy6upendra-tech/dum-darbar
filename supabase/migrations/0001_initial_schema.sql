-- Dum Darbar: Initial Schema (private + public)
-- Hardened multi-tenant schema for passkey-protected co-op Hyderabadi Biryani shops

create extension if not exists pgcrypto with schema extensions;

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- PRIVATE: Passkey secrets (NEVER exposed through Data API / PostgREST)
-- ---------------------------------------------------------------------------
create table if not exists private.shop_secrets (
  shop_id uuid primary key,
  passkey_salt text not null,
  passkey_hash text not null,
  failed_attempts integer not null default 0 check (failed_attempts >= 0),
  locked_until timestamptz,
  updated_at timestamptz not null default now()
);

alter table private.shop_secrets enable row level security;
revoke all on table private.shop_secrets from public, anon, authenticated;
grant select, insert, update, delete on table private.shop_secrets to service_role;

-- ---------------------------------------------------------------------------
-- PUBLIC CATALOG TABLES (Single source of truth for RPCs & Client)
-- ---------------------------------------------------------------------------
create table if not exists public.catalog_ingredients (
  key text primary key,
  name text not null,
  category text not null check (category in ('grain', 'protein', 'spice', 'dairy', 'fresh', 'fuel', 'chai')),
  unit_price integer not null check (unit_price > 0),
  bulk_qty integer not null check (bulk_qty > 0),
  icon_key text not null,
  unlock_tier smallint not null default 1 check (unlock_tier between 1 and 5),
  sort_order smallint not null default 0
);

create table if not exists public.catalog_recipes (
  key text primary key,
  name text not null,
  short_name text not null,
  station_type text not null check (station_type in ('handi', 'chai', 'dessert')),
  ingredients jsonb not null,
  base_cook_seconds integer not null check (base_cook_seconds > 0),
  rush_cook_seconds integer not null check (rush_cook_seconds > 0),
  portions smallint not null check (portions > 0),
  base_price integer not null check (base_price > 0),
  heritage_xp integer not null default 15,
  unlock_tier smallint not null default 1 check (unlock_tier between 1 and 5),
  festival_only text,
  icon_key text not null,
  sort_order smallint not null default 0
);

create table if not exists public.catalog_equipment (
  key text primary key,
  sector_key text not null check (sector_key in ('kitchen', 'pantry', 'dining', 'delivery', 'farm')),
  name text not null,
  description text not null,
  max_level smallint not null check (max_level between 1 and 5),
  base_cost integer not null check (base_cost > 0),
  cost_multiplier numeric not null default 1.75,
  heritage_per_level integer not null default 50,
  effect_label text not null,
  icon_key text not null,
  sort_order smallint not null default 0
);

create table if not exists public.catalog_crops (
  key text primary key,
  name text not null,
  ingredient_key text not null references public.catalog_ingredients(key),
  grow_seconds integer not null check (grow_seconds > 0),
  yield_qty integer not null check (yield_qty > 0),
  plant_cost integer not null default 0 check (plant_cost >= 0),
  unlock_tier smallint not null default 1 check (unlock_tier between 1 and 5),
  icon_key text not null
);

create table if not exists public.festivals (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  subtitle text not null,
  theme_key text not null check (theme_key in ('ramzan', 'wedding', 'monsoon', 'bonalu', 'classic')),
  demand_multiplier numeric not null default 1.5,
  tip_bonus_pct integer not null default 20,
  xp_multiplier numeric not null default 1.25,
  bonus_recipe_key text references public.catalog_recipes(key),
  starts_at timestamptz not null,
  ends_at timestamptz not null
);

-- ---------------------------------------------------------------------------
-- CORE PLAYER & SHOP TABLES
-- ---------------------------------------------------------------------------
create table if not exists public.players (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(trim(display_name)) between 2 and 24),
  avatar_variant smallint not null default 1 check (avatar_variant between 1 and 5),
  last_shop_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.shops (
  id uuid primary key default gen_random_uuid(),
  shop_code text not null unique check (shop_code ~ '^[A-Z0-9]{4}-[A-Z0-9]{2}$'),
  name text not null check (char_length(trim(name)) between 3 and 36),
  tagline text not null default 'Fresh Kacchi Dum, Sealed with Love' check (char_length(tagline) <= 72),
  emblem text not null default 'handi' check (emblem in ('handi', 'charminar', 'teapot', 'crown', 'peacock', 'crescent')),
  owner_id uuid not null references auth.users(id),
  tier smallint not null default 1 check (tier between 1 and 5),
  rupees bigint not null default 1200 check (rupees >= 0),
  total_revenue bigint not null default 0 check (total_revenue >= 0),
  heritage_xp bigint not null default 0 check (heritage_xp >= 0),
  rating_sum numeric not null default 24 check (rating_sum >= 0),
  rating_count integer not null default 5 check (rating_count >= 1),
  rush_streak integer not null default 0 check (rush_streak >= 0),
  best_rush_streak integer not null default 0 check (best_rush_streak >= 0),
  plates_served bigint not null default 0 check (plates_served >= 0),
  season_points bigint not null default 0 check (season_points >= 0),
  combo_meter smallint not null default 0 check (combo_meter between 0 and 100),
  combo_expires_at timestamptz,
  last_action_by uuid,
  last_action_at timestamptz,
  active_rush_until timestamptz,
  active_rush_wave integer not null default 0,
  chotu_until timestamptz,
  invite_locked boolean not null default false,
  settings jsonb not null default '{"soundPreset":"classic","autoAmbient":true}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table private.shop_secrets
  add constraint shop_secrets_shop_id_fkey
  foreign key (shop_id) references public.shops(id) on delete cascade;

create table if not exists public.shop_members (
  shop_id uuid not null references public.shops(id) on delete cascade,
  player_id uuid not null references auth.users(id) on delete cascade,
  display_name text not null,
  avatar_variant smallint not null default 1 check (avatar_variant between 1 and 5),
  role text not null default 'prep_chef' check (role in ('owner', 'dum_master', 'prep_chef', 'runner', 'buyer')),
  plates_served bigint not null default 0,
  handis_sealed bigint not null default 0,
  orders_delivered bigint not null default 0,
  coals_fanned bigint not null default 0,
  chai_poured bigint not null default 0,
  crops_harvested bigint not null default 0,
  rupees_earned bigint not null default 0,
  rupees_spent bigint not null default 0,
  last_seen_at timestamptz not null default now(),
  joined_at timestamptz not null default now(),
  primary key (shop_id, player_id)
);

create index if not exists shop_members_player_id_idx on public.shop_members(player_id);

create table if not exists public.shop_sectors (
  shop_id uuid not null references public.shops(id) on delete cascade,
  sector_key text not null check (sector_key in ('kitchen', 'pantry', 'dining', 'delivery', 'farm')),
  level smallint not null default 1 check (level between 1 and 10),
  unlocked_at timestamptz not null default now(),
  primary key (shop_id, sector_key)
);

create table if not exists public.shop_equipment (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  sector_key text not null check (sector_key in ('kitchen', 'pantry', 'dining', 'delivery', 'farm')),
  equipment_key text not null references public.catalog_equipment(key),
  slot_index smallint not null default 0,
  level smallint not null default 1 check (level between 0 and 5),
  updated_at timestamptz not null default now(),
  unique (shop_id, equipment_key, slot_index)
);

create index if not exists shop_equipment_shop_id_idx on public.shop_equipment(shop_id);

create table if not exists public.shop_inventory (
  shop_id uuid not null references public.shops(id) on delete cascade,
  item_key text not null references public.catalog_ingredients(key),
  qty numeric not null default 0 check (qty >= 0),
  capacity numeric not null default 40 check (capacity > 0),
  freshness_pct numeric not null default 100 check (freshness_pct between 10 and 100),
  updated_at timestamptz not null default now(),
  primary key (shop_id, item_key)
);

create table if not exists public.cooking_jobs (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  station_slot smallint not null check (station_slot between 0 and 7),
  recipe_key text not null references public.catalog_recipes(key),
  batch_size smallint not null default 4 check (batch_size > 0),
  portions_left smallint not null default 0 check (portions_left >= 0),
  quality_score numeric not null default 4.2 check (quality_score between 1 and 5.5),
  stage text not null check (stage in ('marinate', 'seal_needed', 'dum', 'ready', 'burnt', 'served')),
  started_by uuid references auth.users(id),
  sealed_by uuid references auth.users(id),
  started_at timestamptz not null default now(),
  completes_at timestamptz,
  overcook_at timestamptz,
  fan_count smallint not null default 0,
  last_fanned_at timestamptz,
  saffron_boosted boolean not null default false,
  is_rush_batch boolean not null default false,
  updated_at timestamptz not null default now()
);

create index if not exists cooking_jobs_active_idx
  on public.cooking_jobs(shop_id, station_slot)
  where stage <> 'served';

create table if not exists public.farm_plots (
  shop_id uuid not null references public.shops(id) on delete cascade,
  plot_index smallint not null check (plot_index between 0 and 5),
  crop_key text references public.catalog_crops(key),
  planted_by uuid references auth.users(id),
  planted_at timestamptz,
  completes_at timestamptz,
  watered_count smallint not null default 0,
  last_watered_at timestamptz,
  primary key (shop_id, plot_index)
);

create table if not exists public.customer_orders (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  order_type text not null check (order_type in ('dine_in', 'takeaway', 'catering', 'vip', 'critic')),
  customer_archetype text not null check (customer_archetype in ('regular', 'foodie', 'chai_squad', 'tourist', 'critic', 'caterer', 'rider', 'nizam_vip')),
  customer_name text not null,
  items jsonb not null,
  modifiers jsonb not null default '[]'::jsonb,
  reward_rupees integer not null check (reward_rupees > 0),
  bonus_tip integer not null default 0 check (bonus_tip >= 0),
  table_slot smallint not null default 0,
  status text not null default 'waiting' check (status in ('waiting', 'served', 'expired')),
  is_rush boolean not null default false,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  served_by uuid references auth.users(id),
  served_at timestamptz
);

create index if not exists customer_orders_waiting_idx
  on public.customer_orders(shop_id, status, expires_at)
  where status = 'waiting';

create table if not exists public.task_board (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  task_type text not null check (task_type in ('cook', 'restock', 'fan', 'serve', 'chai', 'harvest', 'upgrade', 'custom')),
  note text not null check (char_length(trim(note)) between 1 and 80),
  priority smallint not null default 2 check (priority between 1 and 3),
  created_by uuid references auth.users(id),
  claimed_by uuid references auth.users(id),
  status text not null default 'open' check (status in ('open', 'claimed', 'done')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists task_board_open_idx
  on public.task_board(shop_id, status, priority)
  where status <> 'done';

create table if not exists public.shop_ledger (
  id bigint generated always as identity primary key,
  shop_id uuid not null references public.shops(id) on delete cascade,
  actor_id uuid references auth.users(id),
  actor_name text not null default 'Shop',
  event_type text not null,
  amount_rupees bigint not null default 0,
  description text not null,
  created_at timestamptz not null default now()
);

create index if not exists shop_ledger_recent_idx
  on public.shop_ledger(shop_id, created_at desc);

-- ---------------------------------------------------------------------------
-- PUBLIC LEADERBOARD PROJECTION (No private data, zero passkey exposure)
-- ---------------------------------------------------------------------------
create table if not exists public.shop_leaderboard (
  shop_id uuid primary key references public.shops(id) on delete cascade,
  shop_code text not null unique,
  name text not null,
  tagline text not null,
  emblem text not null,
  tier smallint not null default 1,
  heritage_xp bigint not null default 0,
  total_revenue bigint not null default 0,
  rating_avg numeric(3,2) not null default 4.80,
  rush_streak integer not null default 0,
  best_rush_streak integer not null default 0,
  plates_served bigint not null default 0,
  member_count integer not null default 1,
  season_points bigint not null default 0,
  updated_at timestamptz not null default now()
);

create index if not exists shop_lb_season_idx on public.shop_leaderboard(season_points desc, heritage_xp desc);
create index if not exists shop_lb_revenue_idx on public.shop_leaderboard(total_revenue desc);
create index if not exists shop_lb_rating_idx on public.shop_leaderboard(rating_avg desc, plates_served desc);
create index if not exists shop_lb_rush_idx on public.shop_leaderboard(best_rush_streak desc, plates_served desc);
