-- Dum Darbar v3: Deccan Empire Schema, Tiers 1–10, New Dishes, Contracts, Feedback & Branch Links

-- 1. Expand shops tier check (1..5 -> 1..10) safely
do $$
declare
  v_con text;
begin
  for v_con in
    select conname
    from pg_constraint
    where conrelid = 'public.shops'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) like '%tier%'
  loop
    execute format('alter table public.shops drop constraint if exists %I', v_con);
  end loop;
end $$;

alter table public.shops
  add constraint shops_tier_check check (tier between 1 and 10);

-- 2. Expand shop_equipment level check (0..5 -> 0..10) safely
do $$
declare
  v_con text;
begin
  for v_con in
    select conname
    from pg_constraint
    where conrelid = 'public.shop_equipment'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) like '%level%'
  loop
    execute format('alter table public.shop_equipment drop constraint if exists %I', v_con);
  end loop;
end $$;

alter table public.shop_equipment
  add constraint shop_equipment_level_check check (level between 0 and 10);

-- 3. Add v3 Empire, Open Kitchen, Quick Start, Decor, Streak & Smart Chotu columns to public.shops
alter table public.shops
  add column if not exists is_public boolean not null default false,
  add column if not exists is_quick_start boolean not null default false,
  add column if not exists parent_shop_id uuid references public.shops(id) on delete set null,
  add column if not exists branch_slot smallint check (branch_slot between 1 and 3),
  add column if not exists branch_city text,
  add column if not exists handover_status text not null default 'none'
    check (handover_status in ('none', 'owner_run', 'pending_handover', 'handed_over')),
  add column if not exists royalty_earned bigint not null default 0 check (royalty_earned >= 0),
  add column if not exists royalty_paid_out bigint not null default 0 check (royalty_paid_out >= 0),
  add column if not exists decor jsonb not null default '{"awning":"saffron","lantern":"gold","rug":"royal_teal"}'::jsonb,
  add column if not exists streak_days integer not null default 0 check (streak_days >= 0),
  add column if not exists last_streak_date date,
  add column if not exists chotu_perm_level smallint not null default 0 check (chotu_perm_level between 0 and 3);

create index if not exists shops_parent_shop_id_idx on public.shops(parent_shop_id);
create unique index if not exists shops_parent_branch_slot_uidx
  on public.shops(parent_shop_id, branch_slot)
  where parent_shop_id is not null and branch_slot is not null;
create index if not exists shops_public_idx on public.shops(is_public) where is_public = true;

-- 4. Expand shop_leaderboard with Empire metadata
alter table public.shop_leaderboard
  add column if not exists is_parent_house boolean not null default false,
  add column if not exists branch_count integer not null default 0,
  add column if not exists royalty_earned bigint not null default 0;

-- 5. Daily Catering Contracts table
create table if not exists public.shop_contracts (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  contract_date date not null,
  title text not null,
  recipe_key text not null references public.catalog_recipes(key),
  target_qty integer not null check (target_qty > 0),
  progress_qty integer not null default 0 check (progress_qty >= 0),
  reward_rupees integer not null check (reward_rupees > 0),
  reward_xp integer not null check (reward_xp > 0),
  claimed boolean not null default false,
  created_at timestamptz not null default now(),
  unique (shop_id, contract_date)
);

create index if not exists shop_contracts_shop_date_idx on public.shop_contracts(shop_id, contract_date desc);
create index if not exists shop_contracts_recipe_key_idx on public.shop_contracts(recipe_key);

alter table public.shop_contracts enable row level security;
grant select on table public.shop_contracts to authenticated;

drop policy if exists "members read shop_contracts" on public.shop_contracts;
create policy "members read shop_contracts"
  on public.shop_contracts for select to authenticated
  using (private.is_shop_member(shop_id));

-- 6. In-game Player Feedback table (INSERT-only from clients; admin reads in Supabase Dashboard)
create table if not exists public.player_feedback (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid references public.shops(id) on delete set null,
  player_id uuid not null references auth.users(id) on delete cascade,
  category text not null default 'idea' check (category in ('bug', 'idea', 'balance', 'praise')),
  message text not null check (char_length(btrim(message)) between 5 and 600),
  app_version text not null default 'v3',
  created_at timestamptz not null default now()
);

create index if not exists player_feedback_shop_idx on public.player_feedback(shop_id);
create index if not exists player_feedback_player_idx on public.player_feedback(player_id);

alter table public.player_feedback enable row level security;
grant insert on table public.player_feedback to authenticated;

drop policy if exists "players submit own feedback" on public.player_feedback;
create policy "players submit own feedback"
  on public.player_feedback for insert to authenticated
  with check ((select auth.uid()) = player_id);

-- 7. Seed 3 iconic new Hyderabadi ingredients & 3 new dishes
insert into public.catalog_ingredients (key, name, category, unit_price, bulk_qty, icon_key, unlock_tier, sort_order) values
  ('stone_spices',  'Kalpasi & Potli Masala', 'spice', 42, 6, 'ing_stone_spices', 3, 18),
  ('peanut_sesame', 'Til & Peanut Paste',     'spice', 26, 8, 'ing_peanut',       3, 19),
  ('apricot',       'Khubani & Malai',        'dairy', 38, 6, 'ing_apricot',      4, 20)
on conflict (key) do update set
  name = excluded.name,
  unit_price = excluded.unit_price,
  bulk_qty = excluded.bulk_qty,
  unlock_tier = excluded.unlock_tier;

insert into public.catalog_recipes (
  key, name, short_name, station_type, ingredients,
  base_cook_seconds, rush_cook_seconds, portions, base_price,
  heritage_xp, unlock_tier, festival_only, icon_key, sort_order
) values
  (
    'mirchi_salan',
    'Hyderabadi Mirchi ka Salan',
    'Mirchi Salan',
    'handi',
    '{"mirchi":2,"peanut_sesame":1,"curd":1,"ghee":1,"masala":1}'::jsonb,
    55, 22, 4, 195, 28, 3, null, 'dish_mirchi_salan', 7
  ),
  (
    'pathar_gosht',
    'Charcoal Pathar ka Gosht',
    'Pathar Gosht',
    'handi',
    '{"mutton":2,"stone_spices":2,"ghee":1,"birista":1,"charcoal":2}'::jsonb,
    90, 32, 4, 360, 52, 4, null, 'dish_pathar_gosht', 8
  ),
  (
    'qubani_meetha',
    'Shahi Qubani ka Meetha',
    'Qubani Meetha',
    'dessert',
    '{"apricot":2,"saffron":1,"ghee":1}'::jsonb,
    50, 20, 3, 225, 34, 5, null, 'dish_qubani_meetha', 9
  )
on conflict (key) do update set
  name = excluded.name,
  short_name = excluded.short_name,
  ingredients = excluded.ingredients,
  base_cook_seconds = excluded.base_cook_seconds,
  rush_cook_seconds = excluded.rush_cook_seconds,
  portions = excluded.portions,
  base_price = excluded.base_price,
  heritage_xp = excluded.heritage_xp,
  unlock_tier = excluded.unlock_tier;

-- Backfill new ingredient rows into all existing shops so older kitchens can cook them immediately
insert into public.shop_inventory (shop_id, item_key, qty, capacity, freshness_pct)
select s.id, i.key, 6, 40, 100
from public.shops s
cross join public.catalog_ingredients i
where i.key in ('stone_spices', 'peanut_sesame', 'apricot')
on conflict (shop_id, item_key) do nothing;

-- 8. Expand equipment upgrade caps for Tiers 6–10 progression
-- First drop the old max_level check constraint on catalog_equipment
do $$
declare
  v_con text;
begin
  for v_con in
    select conname
    from pg_constraint
    where conrelid = 'public.catalog_equipment'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) like '%max_level%'
  loop
    execute format('alter table public.catalog_equipment drop constraint if exists %I', v_con);
  end loop;
end $$;

alter table public.catalog_equipment
  add constraint catalog_equipment_max_level_check check (max_level between 1 and 10);

-- Keep handi_slots at 4 (6 visible handi burners) and farm_planters at 5 (6 visible plots)
update public.catalog_equipment set max_level = 10 where key in ('bhatti_heat', 'spice_grinder', 'pantry_rack', 'dining_tables', 'fanoos_lights', 'chai_samovar');
update public.catalog_equipment set max_level = 8 where key in ('auto_parda', 'cold_chiller', 'broker_deal', 'dabba_counter', 'scooter_fleet', 'irrigation');
