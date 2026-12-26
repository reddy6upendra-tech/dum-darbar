-- Dum Darbar: Row Level Security, Explicit Grants, Private Helpers & Realtime Auth

-- ---------------------------------------------------------------------------
-- PRIVATE SECURITY DEFINER HELPERS (Unexposed schema, strict search_path)
-- ---------------------------------------------------------------------------
create or replace function private.is_shop_member(p_shop_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.shop_members sm
    where sm.shop_id = p_shop_id
      and sm.player_id = (select auth.uid())
  );
$$;

create or replace function private.is_shop_owner(p_shop_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.shops s
    where s.id = p_shop_id
      and s.owner_id = (select auth.uid())
  );
$$;

create or replace function private.is_shop_topic_member(p_topic text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.shop_members sm
    where ('shop:' || sm.shop_id::text || ':live') = p_topic
      and sm.player_id = (select auth.uid())
  );
$$;

revoke all on function private.is_shop_member(uuid) from public, anon;
revoke all on function private.is_shop_owner(uuid) from public, anon;
revoke all on function private.is_shop_topic_member(text) from public, anon;
grant execute on function private.is_shop_member(uuid) to authenticated, service_role;
grant execute on function private.is_shop_owner(uuid) to authenticated, service_role;
grant execute on function private.is_shop_topic_member(text) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- ENABLE RLS ON EVERY PUBLIC TABLE
-- ---------------------------------------------------------------------------
alter table public.catalog_ingredients enable row level security;
alter table public.catalog_recipes enable row level security;
alter table public.catalog_equipment enable row level security;
alter table public.catalog_crops enable row level security;
alter table public.festivals enable row level security;
alter table public.shop_leaderboard enable row level security;
alter table public.players enable row level security;
alter table public.shops enable row level security;
alter table public.shop_members enable row level security;
alter table public.shop_sectors enable row level security;
alter table public.shop_equipment enable row level security;
alter table public.shop_inventory enable row level security;
alter table public.cooking_jobs enable row level security;
alter table public.farm_plots enable row level security;
alter table public.customer_orders enable row level security;
alter table public.task_board enable row level security;
alter table public.shop_ledger enable row level security;

-- ---------------------------------------------------------------------------
-- EXPLICIT GRANTS (Least Privilege)
-- ---------------------------------------------------------------------------
revoke all on all tables in schema public from public, anon, authenticated;

-- Public read-only catalogs, festivals, and leaderboard summary
grant select on table public.catalog_ingredients to anon, authenticated;
grant select on table public.catalog_recipes to anon, authenticated;
grant select on table public.catalog_equipment to anon, authenticated;
grant select on table public.catalog_crops to anon, authenticated;
grant select on table public.festivals to anon, authenticated;
grant select on table public.shop_leaderboard to anon, authenticated;

-- Player profile (own row)
grant select, insert, update on table public.players to authenticated;

-- Shop gameplay tables (read-only direct access for members; writes go via atomic RPCs / Edge Functions)
grant select on table public.shops to authenticated;
grant select on table public.shop_members to authenticated;
grant select on table public.shop_sectors to authenticated;
grant select on table public.shop_equipment to authenticated;
grant select on table public.shop_inventory to authenticated;
grant select on table public.cooking_jobs to authenticated;
grant select on table public.farm_plots to authenticated;
grant select on table public.customer_orders to authenticated;
grant select on table public.task_board to authenticated;
grant select on table public.shop_ledger to authenticated;

-- Service role full access for Edge Functions & admin maintenance
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;

-- ---------------------------------------------------------------------------
-- RLS POLICIES: CATALOGS, FESTIVALS & PUBLIC LEADERBOARD
-- ---------------------------------------------------------------------------
create policy "public read catalog_ingredients"
  on public.catalog_ingredients for select to anon, authenticated using (true);
create policy "public read catalog_recipes"
  on public.catalog_recipes for select to anon, authenticated using (true);
create policy "public read catalog_equipment"
  on public.catalog_equipment for select to anon, authenticated using (true);
create policy "public read catalog_crops"
  on public.catalog_crops for select to anon, authenticated using (true);
create policy "public read festivals"
  on public.festivals for select to anon, authenticated using (true);
create policy "public read shop_leaderboard"
  on public.shop_leaderboard for select to anon, authenticated using (true);

-- ---------------------------------------------------------------------------
-- RLS POLICIES: PLAYERS
-- ---------------------------------------------------------------------------
create policy "players read own"
  on public.players for select to authenticated
  using ((select auth.uid()) = id);

create policy "players insert own"
  on public.players for insert to authenticated
  with check ((select auth.uid()) = id);

create policy "players update own"
  on public.players for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- ---------------------------------------------------------------------------
-- RLS POLICIES: SHOP-SCOPED TABLES (Strictly members only)
-- ---------------------------------------------------------------------------
create policy "members read shops"
  on public.shops for select to authenticated
  using ((select private.is_shop_member(id)));

create policy "members read shop_members"
  on public.shop_members for select to authenticated
  using ((select private.is_shop_member(shop_id)));

create policy "members read shop_sectors"
  on public.shop_sectors for select to authenticated
  using ((select private.is_shop_member(shop_id)));

create policy "members read shop_equipment"
  on public.shop_equipment for select to authenticated
  using ((select private.is_shop_member(shop_id)));

create policy "members read shop_inventory"
  on public.shop_inventory for select to authenticated
  using ((select private.is_shop_member(shop_id)));

create policy "members read cooking_jobs"
  on public.cooking_jobs for select to authenticated
  using ((select private.is_shop_member(shop_id)));

create policy "members read farm_plots"
  on public.farm_plots for select to authenticated
  using ((select private.is_shop_member(shop_id)));

create policy "members read customer_orders"
  on public.customer_orders for select to authenticated
  using ((select private.is_shop_member(shop_id)));

create policy "members read task_board"
  on public.task_board for select to authenticated
  using ((select private.is_shop_member(shop_id)));

create policy "members read shop_ledger"
  on public.shop_ledger for select to authenticated
  using ((select private.is_shop_member(shop_id)));

-- ---------------------------------------------------------------------------
-- REALTIME AUTHORIZATION (DO NOT run ALTER TABLE realtime.messages ENABLE RLS!)
-- ---------------------------------------------------------------------------
create policy "shop members can receive broadcast and presence"
  on realtime.messages for select to authenticated
  using (
    realtime.messages.extension in ('broadcast', 'presence')
    and (
      (select realtime.topic()) = 'global:leaderboard'
      or (select private.is_shop_topic_member((select realtime.topic())))
    )
  );

create policy "shop members can send broadcast and presence"
  on realtime.messages for insert to authenticated
  with check (
    realtime.messages.extension in ('broadcast', 'presence')
    and (select private.is_shop_topic_member((select realtime.topic())))
  );
