-- Dum Darbar: Triggers, Leaderboard Sync, Broadcast Helper & Server-Authoritative RPCs

-- ---------------------------------------------------------------------------
-- HELPER: Tier calculation from Heritage XP
-- ---------------------------------------------------------------------------
create or replace function private.compute_shop_tier(p_xp bigint)
returns smallint
language sql
immutable
set search_path = ''
as $$
  select case
    when p_xp >= 6500 then 5::smallint
    when p_xp >= 2500 then 4::smallint
    when p_xp >= 900  then 3::smallint
    when p_xp >= 250  then 2::smallint
    else 1::smallint
  end;
$$;

-- ---------------------------------------------------------------------------
-- HELPER: Safe private broadcast notification
-- ---------------------------------------------------------------------------
create or replace function private.notify_shop(p_shop_id uuid, p_event text, p_payload jsonb default '{}'::jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform realtime.send(
    p_payload || jsonb_build_object('shop_id', p_shop_id, 'ts', now()),
    p_event,
    'shop:' || p_shop_id::text || ':live',
    true
  );
exception when others then
  -- Never fail a committed gameplay transaction due to realtime broadcast hiccup
  null;
end;
$$;

revoke all on function private.notify_shop(uuid, text, jsonb) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- TRIGGER: Sync public.shop_leaderboard whenever shops or shop_members change
-- ---------------------------------------------------------------------------
create or replace function private.sync_shop_leaderboard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_shop_id uuid;
  v_member_count integer;
begin
  v_shop_id := coalesce(NEW.id, OLD.id);

  select count(*)::int into v_member_count
  from public.shop_members
  where shop_id = v_shop_id;

  insert into public.shop_leaderboard (
    shop_id, shop_code, name, tagline, emblem, tier, heritage_xp,
    total_revenue, rating_avg, rush_streak, best_rush_streak,
    plates_served, member_count, season_points, updated_at
  )
  select
    s.id,
    s.shop_code,
    s.name,
    s.tagline,
    s.emblem,
    s.tier,
    s.heritage_xp,
    s.total_revenue,
    least(5.00, greatest(1.00, round((s.rating_sum / greatest(1, s.rating_count))::numeric, 2))),
    s.rush_streak,
    s.best_rush_streak,
    s.plates_served,
    greatest(1, v_member_count),
    s.season_points,
    now()
  from public.shops s
  where s.id = v_shop_id
  on conflict (shop_id) do update set
    name = excluded.name,
    tagline = excluded.tagline,
    emblem = excluded.emblem,
    tier = excluded.tier,
    heritage_xp = excluded.heritage_xp,
    total_revenue = excluded.total_revenue,
    rating_avg = excluded.rating_avg,
    rush_streak = excluded.rush_streak,
    best_rush_streak = excluded.best_rush_streak,
    plates_served = excluded.plates_served,
    member_count = excluded.member_count,
    season_points = excluded.season_points,
    updated_at = now();

  return NEW;
end;
$$;

create or replace function private.sync_leaderboard_on_member()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_shop_id uuid;
  v_cnt integer;
begin
  v_shop_id := coalesce(NEW.shop_id, OLD.shop_id);
  select count(*)::int into v_cnt from public.shop_members where shop_id = v_shop_id;
  update public.shop_leaderboard
  set member_count = greatest(1, v_cnt), updated_at = now()
  where shop_id = v_shop_id;
  return coalesce(NEW, OLD);
end;
$$;

drop trigger if exists trg_shops_sync_leaderboard on public.shops;
create trigger trg_shops_sync_leaderboard
  after insert or update of name, tagline, emblem, tier, heritage_xp, total_revenue, rating_sum, rating_count, rush_streak, best_rush_streak, plates_served, season_points
  on public.shops
  for each row execute function private.sync_shop_leaderboard();

drop trigger if exists trg_members_sync_leaderboard on public.shop_members;
create trigger trg_members_sync_leaderboard
  after insert or delete on public.shop_members
  for each row execute function private.sync_leaderboard_on_member();

-- ---------------------------------------------------------------------------
-- HELPER: Fetch active festival (if any)
-- ---------------------------------------------------------------------------
create or replace function private.active_festival()
returns public.festivals
language sql
stable
set search_path = ''
as $$
  select f.*
  from public.festivals f
  where now() between f.starts_at and f.ends_at
  order by f.starts_at desc
  limit 1;
$$;

-- ---------------------------------------------------------------------------
-- HELPER: Recompute equipment level lookup
-- ---------------------------------------------------------------------------
create or replace function private.equip_level(p_shop_id uuid, p_key text)
returns integer
language sql
stable
set search_path = ''
as $$
  select coalesce(
    (select max(level)::int from public.shop_equipment where shop_id = p_shop_id and equipment_key = p_key),
    1
  );
$$;

-- ---------------------------------------------------------------------------
-- HELPER: Update Jugalbandi Co-op Combo on shop row (caller holds FOR UPDATE)
-- ---------------------------------------------------------------------------
create or replace function private.bump_combo(p_shop_id uuid, p_actor uuid, p_base_gain integer)
returns smallint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_shop public.shops;
  v_new_combo integer;
begin
  select * into v_shop from public.shops where id = p_shop_id;
  if v_shop.combo_expires_at is not null and v_shop.combo_expires_at > now() then
    v_new_combo := v_shop.combo_meter + p_base_gain + case when v_shop.last_action_by is distinct from p_actor then 14 else 0 end;
  else
    v_new_combo := p_base_gain;
  end if;
  v_new_combo := least(100, greatest(0, v_new_combo));

  update public.shops
  set combo_meter = v_new_combo::smallint,
      combo_expires_at = now() + interval '18 seconds',
      last_action_by = p_actor,
      last_action_at = now(),
      updated_at = now()
  where id = p_shop_id;

  return v_new_combo::smallint;
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC 1: List My Shops (fast dashboard cards for signed-in user)
-- ---------------------------------------------------------------------------
create or replace function public.get_my_shops()
returns table (
  shop_id uuid,
  shop_code text,
  name text,
  tagline text,
  emblem text,
  tier smallint,
  rupees bigint,
  rating_avg numeric,
  plates_served bigint,
  role text,
  member_count integer,
  active_rush boolean,
  last_seen_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    s.id,
    s.shop_code,
    s.name,
    s.tagline,
    s.emblem,
    s.tier,
    s.rupees,
    least(5.00, greatest(1.00, round((s.rating_sum / greatest(1, s.rating_count))::numeric, 2))),
    s.plates_served,
    sm.role,
    coalesce(lb.member_count, 1),
    (s.active_rush_until is not null and s.active_rush_until > now()),
    sm.last_seen_at
  from public.shop_members sm
  join public.shops s on s.id = sm.shop_id
  left join public.shop_leaderboard lb on lb.shop_id = s.id
  where sm.player_id = (select auth.uid())
  order by sm.last_seen_at desc
  limit 12;
$$;

-- ---------------------------------------------------------------------------
-- RPC 2: Sync Shop Timers (advances completed dum jobs cleanly; offline NEVER burns!)
-- ---------------------------------------------------------------------------
create or replace function public.sync_shop_state(p_shop_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_ready_count integer := 0;
  v_expired_count integer := 0;
  v_shop public.shops;
  v_fest public.festivals;
  v_waiting integer := 0;
  v_max_slots integer := 3;
begin
  if v_uid is null or not private.is_shop_member(p_shop_id) then
    raise exception 'Not authorized for this shop' using errcode = '42501';
  end if;

  update public.shop_members
  set last_seen_at = now()
  where shop_id = p_shop_id and player_id = v_uid;

  -- Advance finished dum jobs to READY
  update public.cooking_jobs
  set stage = 'ready',
      updated_at = now()
  where shop_id = p_shop_id
    and stage = 'dum'
    and completes_at is not null
    and completes_at <= now();
  get diagnostics v_ready_count = row_count;

  -- Burn ONLY rush batches left past overcook_at during an active online rush
  update public.cooking_jobs
  set stage = 'burnt',
      updated_at = now()
  where shop_id = p_shop_id
    and stage = 'ready'
    and is_rush_batch = true
    and overcook_at is not null
    and overcook_at <= now();

  -- Expire timed-out orders cleanly
  update public.customer_orders
  set status = 'expired'
  where shop_id = p_shop_id
    and status = 'waiting'
    and expires_at <= now();
  get diagnostics v_expired_count = row_count;

  if v_expired_count > 0 then
    update public.shops
    set rush_streak = 0,
        rating_sum = greatest(1, rating_sum - 0.15 * v_expired_count),
        rating_count = rating_count + case when v_expired_count > 0 then 1 else 0 end,
        updated_at = now()
    where id = p_shop_id;
  end if;

  -- Maintain cozy ambient random customers (up to dining table capacity)
  select * into v_shop from public.shops where id = p_shop_id;
  v_max_slots := least(6, 2 + private.equip_level(p_shop_id, 'dining_tables'));

  select count(*)::int into v_waiting
  from public.customer_orders
  where shop_id = p_shop_id and status = 'waiting';

  if v_waiting < least(3, v_max_slots) then
    select * into v_fest from private.active_festival();
    perform private.spawn_ambient_order(p_shop_id, v_shop.tier, v_fest.bonus_recipe_key);
  end if;

  if v_ready_count > 0 or v_expired_count > 0 then
    perform private.notify_shop(p_shop_id, 'state_changed', jsonb_build_object('reason', 'sync', 'ready', v_ready_count));
  end if;

  return jsonb_build_object('ready', v_ready_count, 'expired', v_expired_count);
end;
$$;

-- Helper: spawn one random ambient customer order
create or replace function private.spawn_ambient_order(p_shop_id uuid, p_tier smallint, p_fest_recipe text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_archetypes text[] := array['regular', 'foodie', 'chai_squad', 'tourist', 'rider'];
  v_names text[] := array[
    'Farhan', 'Sana', 'Arjun', 'Ananya', 'Imran', 'Meera', 'Zoya',
    'Karthik', 'Nadia', 'Rohan', 'Aisha', 'Vikram', 'Salman', 'Priya',
    'Bilal', 'Kavya', 'Tariq', 'Sneha'
  ];
  v_biryani_mods text[] := array['Extra Spicy','Double Raita','No Onions','Zafrani Pinch','Crispy Birista','Extra Lemon'];
  v_chai_mods text[] := array['Extra Cardamom','Crispy Osmania','Less Sugar','Extra Malai','Hot Piping'];
  v_arch text;
  v_name text;
  v_mod text;
  v_recipe_key text;
  v_recipe public.catalog_recipes;
  v_items jsonb;
  v_order_type text := 'dine_in';
  v_qty integer := 1;
  v_reward integer;
  v_bonus integer;
  v_patience integer := 210;
  v_table_slot smallint;
  v_id uuid;
  v_roll float := random();
  v_fanoos integer := private.equip_level(p_shop_id, 'fanoos_lights');
  v_dabba integer := private.equip_level(p_shop_id, 'dabba_counter');
  v_scooter integer := private.equip_level(p_shop_id, 'scooter_fleet');
begin
  -- Pick archetype weighted by tier
  if v_roll < 0.09 and p_tier >= 1 then
    v_arch := 'critic';
    v_order_type := 'critic';
    v_patience := 180;
  elsif v_roll < 0.16 and p_tier >= 2 then
    v_arch := 'caterer';
    v_order_type := 'catering';
    v_qty := 3;
    v_patience := 260;
  else
    v_arch := v_archetypes[1 + floor(random() * array_length(v_archetypes, 1))::int];
    if v_arch = 'rider' then
      v_order_type := 'takeaway';
    end if;
  end if;

  v_name := v_names[1 + floor(random() * array_length(v_names, 1))::int];
  if v_recipe.station_type = 'chai' then
    v_mod := v_chai_mods[1 + floor(random() * array_length(v_chai_mods, 1))::int];
  else
    v_mod := v_biryani_mods[1 + floor(random() * array_length(v_biryani_mods, 1))::int];
  end if;

  -- Choose unlocked recipe
  if v_arch = 'chai_squad' then
    v_recipe_key := 'irani_chai';
    v_qty := 2;
  else
    select r.key into v_recipe_key
    from public.catalog_recipes r
    where r.unlock_tier <= p_tier
      and (r.festival_only is null or r.key = p_fest_recipe)
    order by random()
    limit 1;
  end if;

  if v_recipe_key is null then
    v_recipe_key := 'chicken_dum';
  end if;

  select * into v_recipe from public.catalog_recipes where key = v_recipe_key;
  v_items := jsonb_build_array(jsonb_build_object('recipe_key', v_recipe.key, 'qty', v_qty, 'name', v_recipe.short_name));

  -- Optional Irani Chai pairing for foodie / tourist
  if v_arch in ('foodie', 'tourist') and random() < 0.45 then
    v_items := v_items || jsonb_build_array(jsonb_build_object('recipe_key', 'irani_chai', 'qty', 1, 'name', 'Irani Chai'));
  end if;

  v_reward := v_recipe.base_price * v_qty;
  if jsonb_array_length(v_items) > 1 then
    v_reward := v_reward + 85;
  end if;
  if v_order_type = 'takeaway' then
    v_reward := round(v_reward * (1 + 0.12 * greatest(0, v_dabba - 1) + 0.10 * greatest(0, v_scooter - 1)));
  elsif v_order_type = 'catering' then
    v_reward := round(v_reward * 1.25);
  end if;

  v_bonus := round(v_reward * (0.12 + 0.08 * greatest(0, v_fanoos - 1)));
  v_patience := v_patience + 25 * greatest(0, v_fanoos - 1);

  -- Pick free slot
  select s into v_table_slot
  from generate_series(0, 5) s
  where not exists (
    select 1 from public.customer_orders co
    where co.shop_id = p_shop_id and co.status = 'waiting' and co.table_slot = s
  )
  limit 1;

  insert into public.customer_orders (
    shop_id, order_type, customer_archetype, customer_name,
    items, modifiers, reward_rupees, bonus_tip, table_slot,
    status, is_rush, expires_at
  ) values (
    p_shop_id, v_order_type, v_arch, v_name,
    v_items, jsonb_build_array(v_mod), v_reward, v_bonus, coalesce(v_table_slot, 0),
    'waiting', false, now() + make_interval(secs => v_patience)
  ) returning id into v_id;

  return v_id;
end;
$$;

revoke all on function private.spawn_ambient_order(uuid, smallint, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- RPC 3: Start Cooking Job (deducts ingredients atomically from shop inventory)
-- ---------------------------------------------------------------------------
create or replace function public.start_cooking(
  p_shop_id uuid,
  p_station_slot smallint,
  p_recipe_key text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_shop public.shops;
  v_recipe public.catalog_recipes;
  v_member public.shop_members;
  v_max_slots integer;
  v_ing record;
  v_curr_qty numeric;
  v_fresh_avg numeric := 95;
  v_grinder_lvl integer;
  v_chiller_lvl integer;
  v_auto_parda integer;
  v_quality numeric;
  v_batch smallint;
  v_stage text;
  v_completes timestamptz := null;
  v_bhatti_lvl integer;
  v_samovar_lvl integer;
  v_cook_secs integer;
  v_is_rush boolean;
  v_fest public.festivals;
  v_job_id uuid;
begin
  if v_uid is null or not private.is_shop_member(p_shop_id) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;

  select * into v_shop from public.shops where id = p_shop_id for update;
  select * into v_member from public.shop_members where shop_id = p_shop_id and player_id = v_uid;
  select * into v_recipe from public.catalog_recipes where key = p_recipe_key;

  if v_recipe.key is null then
    raise exception 'Unknown recipe';
  end if;
  if v_recipe.unlock_tier > v_shop.tier then
    raise exception 'Requires Tier % shop', v_recipe.unlock_tier;
  end if;

  select * into v_fest from private.active_festival();
  if v_recipe.festival_only is not null and (v_fest.bonus_recipe_key is distinct from v_recipe.key) then
    raise exception 'This dish is only available during its festival';
  end if;

  v_max_slots := least(6, 1 + private.equip_level(p_shop_id, 'handi_slots'));
  -- Chai slot uses 6, Dessert slot uses 7
  if v_recipe.station_type = 'handi' and (p_station_slot < 0 or p_station_slot >= v_max_slots) then
    raise exception 'Handi slot not unlocked yet';
  end if;

  if exists (
    select 1 from public.cooking_jobs
    where shop_id = p_shop_id and station_slot = p_station_slot and stage not in ('served', 'burnt')
  ) then
    raise exception 'Station slot is already busy';
  end if;

  -- Clear any stale burnt job in this slot
  delete from public.cooking_jobs
  where shop_id = p_shop_id and station_slot = p_station_slot and stage = 'burnt';

  -- Lock & validate all required ingredients
  for v_ing in
    select key, (value)::numeric as req_qty from jsonb_each_text(v_recipe.ingredients)
  loop
    select qty into v_curr_qty
    from public.shop_inventory
    where shop_id = p_shop_id and item_key = v_ing.key
    for update;

    if coalesce(v_curr_qty, 0) < v_ing.req_qty then
      raise exception 'Not enough % (need %)', v_ing.key, v_ing.req_qty;
    end if;
  end loop;

  -- Deduct ingredients
  for v_ing in
    select key, (value)::numeric as req_qty from jsonb_each_text(v_recipe.ingredients)
  loop
    update public.shop_inventory
    set qty = qty - v_ing.req_qty, updated_at = now()
    where shop_id = p_shop_id and item_key = v_ing.key;
  end loop;

  v_grinder_lvl := private.equip_level(p_shop_id, 'spice_grinder');
  v_chiller_lvl := private.equip_level(p_shop_id, 'cold_chiller');
  v_auto_parda := private.equip_level(p_shop_id, 'auto_parda');
  v_bhatti_lvl := private.equip_level(p_shop_id, 'bhatti_heat');
  v_samovar_lvl := private.equip_level(p_shop_id, 'chai_samovar');
  v_is_rush := (v_shop.active_rush_until is not null and v_shop.active_rush_until > now());

  select coalesce(avg(freshness_pct), 95) into v_fresh_avg
  from public.shop_inventory where shop_id = p_shop_id;

  v_quality := least(5.0, 3.85 + 0.15 * v_grinder_lvl + 0.06 * v_chiller_lvl + (v_fresh_avg - 80) * 0.01);
  if v_member.role = 'prep_chef' then
    v_quality := least(5.0, v_quality + 0.15);
  end if;

  v_batch := v_recipe.portions + case when v_recipe.station_type = 'handi' then floor(v_auto_parda / 2.0)::smallint else 0 end;

  if v_recipe.station_type = 'handi' then
    -- Interactive Parda Seal step before dum timer begins!
    v_stage := 'seal_needed';
  else
    v_stage := 'dum';
    v_cook_secs := case when v_is_rush then v_recipe.rush_cook_seconds else v_recipe.base_cook_seconds end;
    if v_recipe.station_type = 'chai' then
      v_cook_secs := greatest(6, round(v_cook_secs * power(0.85, greatest(0, v_samovar_lvl - 1)))::int);
    else
      v_cook_secs := greatest(10, round(v_cook_secs * power(0.88, greatest(0, v_bhatti_lvl - 1)))::int);
    end if;
    v_completes := now() + make_interval(secs => v_cook_secs);
  end if;

  insert into public.cooking_jobs (
    shop_id, station_slot, recipe_key, batch_size, portions_left,
    quality_score, stage, started_by, started_at, completes_at, is_rush_batch
  ) values (
    p_shop_id, p_station_slot, p_recipe_key, v_batch, v_batch,
    round(v_quality, 2), v_stage, v_uid, now(), v_completes, v_is_rush
  ) returning id into v_job_id;

  perform private.bump_combo(p_shop_id, v_uid, 8);
  perform private.notify_shop(p_shop_id, 'state_changed', jsonb_build_object(
    'reason', 'cooking_started', 'slot', p_station_slot, 'actor', v_member.display_name, 'recipe', v_recipe.short_name
  ));

  return jsonb_build_object('job_id', v_job_id, 'stage', v_stage, 'batch_size', v_batch);
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC 4: Seal Handi with Wheat Dough (Parda) → Starts Dum Woodfire Timer
-- ---------------------------------------------------------------------------
create or replace function public.seal_handi(p_shop_id uuid, p_job_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_shop public.shops;
  v_job public.cooking_jobs;
  v_recipe public.catalog_recipes;
  v_member public.shop_members;
  v_bhatti_lvl integer;
  v_cook_secs integer;
  v_overcook timestamptz := null;
begin
  if v_uid is null or not private.is_shop_member(p_shop_id) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;

  select * into v_shop from public.shops where id = p_shop_id for update;
  select * into v_job from public.cooking_jobs where id = p_job_id and shop_id = p_shop_id for update;
  if v_job.id is null or v_job.stage <> 'seal_needed' then
    raise exception 'Handi does not need sealing';
  end if;

  select * into v_recipe from public.catalog_recipes where key = v_job.recipe_key;
  select * into v_member from public.shop_members where shop_id = p_shop_id and player_id = v_uid;

  v_bhatti_lvl := private.equip_level(p_shop_id, 'bhatti_heat');
  v_cook_secs := case when v_job.is_rush_batch then v_recipe.rush_cook_seconds else v_recipe.base_cook_seconds end;
  v_cook_secs := greatest(8, round(v_cook_secs * power(0.88, greatest(0, v_bhatti_lvl - 1)))::int);
  if v_member.role = 'dum_master' then
    v_cook_secs := greatest(6, round(v_cook_secs * 0.90)::int);
  end if;

  -- Over-dum risk ONLY during active rush waves (cozy offline recovery!)
  if v_job.is_rush_batch then
    v_overcook := now() + make_interval(secs => v_cook_secs + 75);
  end if;

  update public.cooking_jobs
  set stage = 'dum',
      sealed_by = v_uid,
      completes_at = now() + make_interval(secs => v_cook_secs),
      overcook_at = v_overcook,
      quality_score = least(5.0, quality_score + case when v_member.role = 'dum_master' then 0.2 else 0.08 end),
      updated_at = now()
  where id = p_job_id;

  update public.shop_members
  set handis_sealed = handis_sealed + 1, last_seen_at = now()
  where shop_id = p_shop_id and player_id = v_uid;

  perform private.bump_combo(p_shop_id, v_uid, 12);
  perform private.notify_shop(p_shop_id, 'parda_sealed', jsonb_build_object(
    'slot', v_job.station_slot, 'actor', v_member.display_name, 'cook_secs', v_cook_secs
  ));

  return jsonb_build_object('cook_secs', v_cook_secs, 'stage', 'dum');
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC 5: Fan the Coals (+12% speed boost per fan, 2s cooldown)
-- ---------------------------------------------------------------------------
create or replace function public.fan_coals(p_shop_id uuid, p_job_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_job public.cooking_jobs;
  v_member public.shop_members;
  v_remaining numeric;
  v_cut numeric;
  v_new_completes timestamptz;
  v_new_stage text := 'dum';
begin
  if v_uid is null or not private.is_shop_member(p_shop_id) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;

  perform 1 from public.shops where id = p_shop_id for update;
  select * into v_job from public.cooking_jobs where id = p_job_id and shop_id = p_shop_id for update;
  if v_job.id is null or v_job.stage <> 'dum' then
    raise exception 'Handi is not on dum fire';
  end if;

  if v_job.last_fanned_at is not null and now() - v_job.last_fanned_at < interval '2 seconds' then
    return jsonb_build_object('cooldown', true, 'stage', v_job.stage);
  end if;

  select * into v_member from public.shop_members where shop_id = p_shop_id and player_id = v_uid;

  v_remaining := greatest(0, extract(epoch from (v_job.completes_at - now())));
  v_cut := greatest(6, v_remaining * case when v_member.role = 'dum_master' then 0.25 else 0.16 end);
  v_new_completes := v_job.completes_at - make_interval(secs => v_cut);

  if v_new_completes <= now() then
    v_new_stage := 'ready';
    v_new_completes := now();
  end if;

  update public.cooking_jobs
  set completes_at = v_new_completes,
      stage = v_new_stage,
      fan_count = fan_count + 1,
      last_fanned_at = now(),
      updated_at = now()
  where id = p_job_id;

  update public.shop_members
  set coals_fanned = coals_fanned + 1, last_seen_at = now()
  where shop_id = p_shop_id and player_id = v_uid;

  perform private.bump_combo(p_shop_id, v_uid, 6);
  perform private.notify_shop(p_shop_id, 'fan_burst', jsonb_build_object(
    'slot', v_job.station_slot, 'actor', v_member.display_name, 'stage', v_new_stage
  ));

  return jsonb_build_object('stage', v_new_stage, 'cut_secs', round(v_cut), 'fan_count', v_job.fan_count + 1);
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC 6: Saffron Pinch Boost (+Taste Star & Value)
-- ---------------------------------------------------------------------------
create or replace function public.add_saffron_boost(p_shop_id uuid, p_job_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_job public.cooking_jobs;
  v_qty numeric;
begin
  if v_uid is null or not private.is_shop_member(p_shop_id) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;

  perform 1 from public.shops where id = p_shop_id for update;
  select * into v_job from public.cooking_jobs where id = p_job_id and shop_id = p_shop_id for update;
  if v_job.id is null or v_job.saffron_boosted or v_job.stage not in ('dum', 'seal_needed') then
    raise exception 'Cannot add saffron right now';
  end if;

  select qty into v_qty from public.shop_inventory
  where shop_id = p_shop_id and item_key = 'saffron' for update;
  if coalesce(v_qty, 0) < 1 then
    raise exception 'Need 1 Kashmiri Kesar';
  end if;

  update public.shop_inventory set qty = qty - 1, updated_at = now()
  where shop_id = p_shop_id and item_key = 'saffron';

  update public.cooking_jobs
  set saffron_boosted = true,
      quality_score = least(5.0, quality_score + 0.45),
      updated_at = now()
  where id = p_job_id;

  perform private.notify_shop(p_shop_id, 'state_changed', jsonb_build_object('reason', 'saffron_boost', 'slot', v_job.station_slot));
  return jsonb_build_object('boosted', true);
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC 7: Serve Customer Order (consumes portions from READY jobs atomically)
-- ---------------------------------------------------------------------------
create or replace function public.serve_order(p_shop_id uuid, p_order_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_shop public.shops;
  v_order public.customer_orders;
  v_member public.shop_members;
  v_fest public.festivals;
  v_item jsonb;
  v_req_recipe text;
  v_req_qty integer;
  v_needed integer;
  v_job record;
  v_take integer;
  v_quality_sum numeric := 0;
  v_quality_cnt integer := 0;
  v_avg_q numeric := 4.3;
  v_combo_mult numeric := 1.0;
  v_fest_tip_mult numeric := 1.0;
  v_fest_xp_mult numeric := 1.0;
  v_role_mult numeric := 1.0;
  v_total_payout integer;
  v_tip integer;
  v_plates integer := 0;
  v_xp_gain integer;
  v_season_gain integer;
  v_new_tier smallint;
  v_tiered_up boolean := false;
  v_new_streak integer;
  v_new_combo smallint;
begin
  if v_uid is null or not private.is_shop_member(p_shop_id) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;

  select * into v_shop from public.shops where id = p_shop_id for update;
  select * into v_order from public.customer_orders where id = p_order_id and shop_id = p_shop_id for update;
  if v_order.id is null or v_order.status <> 'waiting' then
    raise exception 'Order already served or expired';
  end if;

  select * into v_member from public.shop_members where shop_id = p_shop_id and player_id = v_uid;
  select * into v_fest from private.active_festival();

  -- Promote any just-finished jobs first
  update public.cooking_jobs
  set stage = 'ready', updated_at = now()
  where shop_id = p_shop_id and stage = 'dum' and completes_at <= now();

  -- Verify & deduct required portions for every item in the order
  for v_item in select * from jsonb_array_elements(v_order.items)
  loop
    v_req_recipe := v_item->>'recipe_key';
    v_req_qty := greatest(1, (v_item->>'qty')::int);
    v_needed := v_req_qty;
    v_plates := v_plates + v_req_qty;

    for v_job in
      select id, portions_left, quality_score
      from public.cooking_jobs
      where shop_id = p_shop_id and recipe_key = v_req_recipe and stage = 'ready' and portions_left > 0
      order by completes_at asc
      for update
    loop
      exit when v_needed <= 0;
      v_take := least(v_needed, v_job.portions_left);
      v_needed := v_needed - v_take;
      v_quality_sum := v_quality_sum + v_job.quality_score * v_take;
      v_quality_cnt := v_quality_cnt + v_take;

      update public.cooking_jobs
      set portions_left = portions_left - v_take,
          stage = case when portions_left - v_take <= 0 then 'served' else 'ready' end,
          updated_at = now()
      where id = v_job.id;
    end loop;

    if v_needed > 0 then
      raise exception 'Need % more ready portions of %', v_needed, v_req_recipe;
    end if;
  end loop;

  if v_quality_cnt > 0 then
    v_avg_q := least(5.0, v_quality_sum / v_quality_cnt);
  end if;

  -- Multipliers: Jugalbandi Combo, Role, Festival, Quality
  if v_shop.combo_expires_at is not null and v_shop.combo_expires_at > now() then
    if v_shop.combo_meter >= 75 then v_combo_mult := 2.0;
    elsif v_shop.combo_meter >= 40 then v_combo_mult := 1.5;
    end if;
  end if;

  if v_member.role = 'runner' then
    v_role_mult := 1.12;
  end if;
  if v_fest.id is not null then
    v_fest_tip_mult := 1 + (v_fest.tip_bonus_pct / 100.0);
    v_fest_xp_mult := v_fest.xp_multiplier;
  end if;

  v_tip := round(v_order.bonus_tip * v_combo_mult * v_fest_tip_mult * v_role_mult * (0.7 + 0.1 * v_avg_q));
  v_total_payout := v_order.reward_rupees + v_tip;

  v_xp_gain := round((18 * v_plates + case when v_order.order_type = 'vip' then 60 when v_order.order_type = 'critic' then 45 when v_order.order_type = 'catering' then 50 else 0 end) * v_fest_xp_mult);
  v_season_gain := round(v_xp_gain + v_total_payout * 0.22 + case when v_order.is_rush then 25 else 0 end);
  v_new_streak := v_shop.rush_streak + 1;
  v_new_tier := private.compute_shop_tier(v_shop.heritage_xp + v_xp_gain);
  v_tiered_up := v_new_tier > v_shop.tier;

  update public.customer_orders
  set status = 'served', served_by = v_uid, served_at = now()
  where id = p_order_id;

  update public.shops
  set rupees = rupees + v_total_payout,
      total_revenue = total_revenue + v_total_payout,
      heritage_xp = heritage_xp + v_xp_gain,
      tier = v_new_tier,
      rating_sum = rating_sum + v_avg_q * case when v_order.order_type = 'critic' then 3 else 1 end,
      rating_count = rating_count + case when v_order.order_type = 'critic' then 3 else 1 end,
      plates_served = plates_served + v_plates,
      rush_streak = v_new_streak,
      best_rush_streak = greatest(best_rush_streak, v_new_streak),
      season_points = season_points + v_season_gain,
      updated_at = now()
  where id = p_shop_id;

  v_new_combo := private.bump_combo(p_shop_id, v_uid, 16);

  update public.shop_members
  set plates_served = plates_served + v_plates,
      orders_delivered = orders_delivered + case when v_order.order_type in ('takeaway', 'catering') then 1 else 0 end,
      chai_poured = chai_poured + case when exists (select 1 from jsonb_array_elements(v_order.items) e where e->>'recipe_key' = 'irani_chai') then 1 else 0 end,
      rupees_earned = rupees_earned + v_total_payout,
      last_seen_at = now()
  where shop_id = p_shop_id and player_id = v_uid;

  insert into public.shop_ledger (shop_id, actor_id, actor_name, event_type, amount_rupees, description)
  values (
    p_shop_id, v_uid, v_member.display_name, 'sale', v_total_payout,
    format('Served %s (%s) • %s★', v_order.customer_name, v_order.order_type, round(v_avg_q, 1))
  );

  perform private.notify_shop(p_shop_id, 'order_served', jsonb_build_object(
    'order_id', p_order_id,
    'slot', v_order.table_slot,
    'payout', v_total_payout,
    'tip', v_tip,
    'rating', round(v_avg_q, 1),
    'combo_mult', v_combo_mult,
    'actor', v_member.display_name,
    'tiered_up', v_tiered_up,
    'new_tier', v_new_tier
  ));

  return jsonb_build_object(
    'payout', v_total_payout,
    'tip', v_tip,
    'rating', round(v_avg_q, 1),
    'combo_meter', v_new_combo,
    'combo_mult', v_combo_mult,
    'xp_gain', v_xp_gain,
    'tiered_up', v_tiered_up,
    'new_tier', v_new_tier
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC 8: Buy Inventory Pack (wholesale discount from broker_deal equipment)
-- ---------------------------------------------------------------------------
create or replace function public.buy_inventory(p_shop_id uuid, p_item_key text, p_packs integer default 1)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_shop public.shops;
  v_ing public.catalog_ingredients;
  v_member public.shop_members;
  v_broker integer;
  v_pantry integer;
  v_packs integer := greatest(1, least(5, p_packs));
  v_total_cost integer;
  v_add_qty numeric;
  v_cap numeric;
  v_new_qty numeric;
begin
  if v_uid is null or not private.is_shop_member(p_shop_id) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;

  select * into v_shop from public.shops where id = p_shop_id for update;
  select * into v_ing from public.catalog_ingredients where key = p_item_key;
  if v_ing.key is null then
    raise exception 'Unknown ingredient';
  end if;

  select * into v_member from public.shop_members where shop_id = p_shop_id and player_id = v_uid;
  v_broker := private.equip_level(p_shop_id, 'broker_deal');
  v_pantry := private.equip_level(p_shop_id, 'pantry_rack');
  v_cap := 40 + 25 * greatest(0, v_pantry - 1);

  v_total_cost := greatest(10, round(v_ing.unit_price * v_ing.bulk_qty * v_packs * power(0.93, greatest(0, v_broker - 1)) * case when v_member.role = 'buyer' then 0.92 else 1.0 end)::int);
  v_add_qty := v_ing.bulk_qty * v_packs;

  if v_shop.rupees < v_total_cost then
    raise exception 'Need ₹% in shop treasury', v_total_cost;
  end if;

  update public.shops set rupees = rupees - v_total_cost, updated_at = now() where id = p_shop_id;

  insert into public.shop_inventory (shop_id, item_key, qty, capacity, freshness_pct, updated_at)
  values (p_shop_id, p_item_key, least(v_cap, v_add_qty), v_cap, 100, now())
  on conflict (shop_id, item_key) do update set
    qty = least(v_cap, public.shop_inventory.qty + v_add_qty),
    capacity = v_cap,
    freshness_pct = 100,
    updated_at = now()
  returning qty into v_new_qty;

  update public.shop_members
  set rupees_spent = rupees_spent + v_total_cost, last_seen_at = now()
  where shop_id = p_shop_id and player_id = v_uid;

  insert into public.shop_ledger (shop_id, actor_id, actor_name, event_type, amount_rupees, description)
  values (p_shop_id, v_uid, v_member.display_name, 'restock', -v_total_cost, format('Bought %s ×%s', v_ing.name, v_add_qty));

  perform private.notify_shop(p_shop_id, 'state_changed', jsonb_build_object('reason', 'restock', 'item', p_item_key));
  return jsonb_build_object('cost', v_total_cost, 'qty', v_new_qty, 'capacity', v_cap);
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC 9: Upgrade Equipment Across Any of the 5 Sectors
-- ---------------------------------------------------------------------------
create or replace function public.upgrade_equipment(p_shop_id uuid, p_equipment_key text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_shop public.shops;
  v_cat public.catalog_equipment;
  v_member public.shop_members;
  v_curr_lvl smallint;
  v_next_lvl smallint;
  v_cost integer;
  v_new_xp bigint;
  v_new_tier smallint;
  v_tiered_up boolean;
begin
  if v_uid is null or not private.is_shop_member(p_shop_id) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;

  select * into v_shop from public.shops where id = p_shop_id for update;
  select * into v_cat from public.catalog_equipment where key = p_equipment_key;
  if v_cat.key is null then
    raise exception 'Unknown equipment';
  end if;

  select * into v_member from public.shop_members where shop_id = p_shop_id and player_id = v_uid;

  select coalesce(level, 1) into v_curr_lvl
  from public.shop_equipment
  where shop_id = p_shop_id and equipment_key = p_equipment_key and slot_index = 0
  for update;
  v_curr_lvl := coalesce(v_curr_lvl, 1);

  if v_curr_lvl >= v_cat.max_level then
    raise exception 'Already at max level!';
  end if;

  v_next_lvl := v_curr_lvl + 1;
  v_cost := round(v_cat.base_cost * power(v_cat.cost_multiplier, greatest(0, v_curr_lvl - 1)))::int;

  if v_shop.rupees < v_cost then
    raise exception 'Need ₹% in shared treasury', v_cost;
  end if;

  v_new_xp := v_shop.heritage_xp + v_cat.heritage_per_level;
  v_new_tier := private.compute_shop_tier(v_new_xp);
  v_tiered_up := v_new_tier > v_shop.tier;

  update public.shops
  set rupees = rupees - v_cost,
      heritage_xp = v_new_xp,
      season_points = season_points + v_cat.heritage_per_level * 2,
      tier = v_new_tier,
      updated_at = now()
  where id = p_shop_id;

  insert into public.shop_equipment (shop_id, sector_key, equipment_key, slot_index, level, updated_at)
  values (p_shop_id, v_cat.sector_key, p_equipment_key, 0, v_next_lvl, now())
  on conflict (shop_id, equipment_key, slot_index) do update set
    level = v_next_lvl,
    updated_at = now();

  -- Sync sector aggregate level & pantry capacity
  update public.shop_sectors
  set level = least(10, level + 1)
  where shop_id = p_shop_id and sector_key = v_cat.sector_key;

  if p_equipment_key = 'pantry_rack' then
    update public.shop_inventory
    set capacity = 40 + 25 * (v_next_lvl - 1), updated_at = now()
    where shop_id = p_shop_id;
  end if;

  update public.shop_members
  set rupees_spent = rupees_spent + v_cost, last_seen_at = now()
  where shop_id = p_shop_id and player_id = v_uid;

  insert into public.shop_ledger (shop_id, actor_id, actor_name, event_type, amount_rupees, description)
  values (p_shop_id, v_uid, v_member.display_name, 'upgrade', -v_cost, format('Upgraded %s to Lv.%s', v_cat.name, v_next_lvl));

  perform private.notify_shop(p_shop_id, 'equipment_upgraded', jsonb_build_object(
    'equipment_key', p_equipment_key,
    'sector_key', v_cat.sector_key,
    'level', v_next_lvl,
    'actor', v_member.display_name,
    'tiered_up', v_tiered_up,
    'new_tier', v_new_tier
  ));

  return jsonb_build_object('level', v_next_lvl, 'cost', v_cost, 'tiered_up', v_tiered_up, 'new_tier', v_new_tier);
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC 10: Deccan Farm Plots (Plant, Water/Boost, Harvest)
-- ---------------------------------------------------------------------------
create or replace function public.plant_crop(p_shop_id uuid, p_plot_index smallint, p_crop_key text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_shop public.shops;
  v_crop public.catalog_crops;
  v_planter_lvl integer;
  v_max_plots integer;
  v_grow_secs integer;
begin
  if v_uid is null or not private.is_shop_member(p_shop_id) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;

  select * into v_shop from public.shops where id = p_shop_id for update;
  select * into v_crop from public.catalog_crops where key = p_crop_key;
  if v_crop.key is null then raise exception 'Unknown crop'; end if;
  if v_crop.unlock_tier > v_shop.tier then raise exception 'Unlocks at Tier %', v_crop.unlock_tier; end if;

  v_planter_lvl := private.equip_level(p_shop_id, 'farm_planters');
  v_max_plots := least(6, 2 + v_planter_lvl);
  if p_plot_index < 0 or p_plot_index >= v_max_plots then
    raise exception 'Upgrade Heritage Herb Terrace to unlock this plot';
  end if;

  if v_crop.plant_cost > 0 then
    if v_shop.rupees < v_crop.plant_cost then raise exception 'Not enough rupees'; end if;
    update public.shops set rupees = rupees - v_crop.plant_cost where id = p_shop_id;
  end if;

  v_grow_secs := greatest(20, round(v_crop.grow_seconds * power(0.90, greatest(0, v_planter_lvl - 1)))::int);

  insert into public.farm_plots (shop_id, plot_index, crop_key, planted_by, planted_at, completes_at, watered_count)
  values (p_shop_id, p_plot_index, p_crop_key, v_uid, now(), now() + make_interval(secs => v_grow_secs), 0)
  on conflict (shop_id, plot_index) do update set
    crop_key = p_crop_key,
    planted_by = v_uid,
    planted_at = now(),
    completes_at = now() + make_interval(secs => v_grow_secs),
    watered_count = 0,
    last_watered_at = null;

  perform private.notify_shop(p_shop_id, 'state_changed', jsonb_build_object('reason', 'crop_planted', 'plot', p_plot_index));
  return jsonb_build_object('grow_secs', v_grow_secs);
end;
$$;

create or replace function public.water_crop(p_shop_id uuid, p_plot_index smallint)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_plot public.farm_plots;
  v_remaining numeric;
  v_new_completes timestamptz;
begin
  if v_uid is null or not private.is_shop_member(p_shop_id) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;

  select * into v_plot from public.farm_plots
  where shop_id = p_shop_id and plot_index = p_plot_index for update;

  if v_plot.crop_key is null or v_plot.completes_at is null or v_plot.completes_at <= now() then
    return jsonb_build_object('ready', true);
  end if;
  if v_plot.last_watered_at is not null and now() - v_plot.last_watered_at < interval '10 seconds' then
    return jsonb_build_object('cooldown', true);
  end if;

  v_remaining := extract(epoch from (v_plot.completes_at - now()));
  v_new_completes := v_plot.completes_at - make_interval(secs => greatest(15, v_remaining * 0.25));

  update public.farm_plots
  set completes_at = greatest(now(), v_new_completes),
      watered_count = watered_count + 1,
      last_watered_at = now()
  where shop_id = p_shop_id and plot_index = p_plot_index;

  perform private.notify_shop(p_shop_id, 'state_changed', jsonb_build_object('reason', 'crop_watered', 'plot', p_plot_index));
  return jsonb_build_object('watered', true);
end;
$$;

create or replace function public.harvest_crop(p_shop_id uuid, p_plot_index smallint)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_plot public.farm_plots;
  v_crop public.catalog_crops;
  v_drip integer;
  v_pantry integer;
  v_yield integer;
  v_cap numeric;
begin
  if v_uid is null or not private.is_shop_member(p_shop_id) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;

  select * into v_plot from public.farm_plots
  where shop_id = p_shop_id and plot_index = p_plot_index for update;

  if v_plot.crop_key is null or v_plot.completes_at is null or v_plot.completes_at > now() then
    raise exception 'Crop is not ready yet';
  end if;

  select * into v_crop from public.catalog_crops where key = v_plot.crop_key;
  v_drip := private.equip_level(p_shop_id, 'irrigation');
  v_pantry := private.equip_level(p_shop_id, 'pantry_rack');
  v_yield := v_crop.yield_qty + greatest(0, v_drip - 1);
  v_cap := 40 + 25 * greatest(0, v_pantry - 1);

  insert into public.shop_inventory (shop_id, item_key, qty, capacity, freshness_pct, updated_at)
  values (p_shop_id, v_crop.ingredient_key, least(v_cap, v_yield), v_cap, 100, now())
  on conflict (shop_id, item_key) do update set
    qty = least(v_cap, public.shop_inventory.qty + v_yield),
    freshness_pct = 100,
    updated_at = now();

  update public.farm_plots
  set crop_key = null, planted_by = null, planted_at = null, completes_at = null, watered_count = 0, last_watered_at = null
  where shop_id = p_shop_id and plot_index = p_plot_index;

  update public.shops
  set heritage_xp = heritage_xp + 10, season_points = season_points + 12, updated_at = now()
  where id = p_shop_id;

  update public.shop_members
  set crops_harvested = crops_harvested + 1, last_seen_at = now()
  where shop_id = p_shop_id and player_id = v_uid;

  perform private.notify_shop(p_shop_id, 'state_changed', jsonb_build_object('reason', 'harvest', 'item', v_crop.ingredient_key, 'qty', v_yield));
  return jsonb_build_object('item', v_crop.ingredient_key, 'yield', v_yield);
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC 11: Crew Coordination (Role Assign, Task Board, Hire Chotu Apprentice)
-- ---------------------------------------------------------------------------
create or replace function public.set_member_role(p_shop_id uuid, p_target_player uuid, p_role text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null or not private.is_shop_owner(p_shop_id) then
    raise exception 'Only the Head Chef (owner) can change roles' using errcode = '42501';
  end if;
  if p_role not in ('dum_master', 'prep_chef', 'runner', 'buyer') then
    raise exception 'Invalid role';
  end if;

  update public.shop_members
  set role = p_role
  where shop_id = p_shop_id and player_id = p_target_player and role <> 'owner';

  perform private.notify_shop(p_shop_id, 'state_changed', jsonb_build_object('reason', 'role_updated'));
end;
$$;

create or replace function public.add_task(p_shop_id uuid, p_task_type text, p_note text, p_priority smallint default 2)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_id uuid;
begin
  if v_uid is null or not private.is_shop_member(p_shop_id) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;

  insert into public.task_board (shop_id, task_type, note, priority, created_by)
  values (p_shop_id, p_task_type, left(trim(p_note), 80), least(3, greatest(1, p_priority)), v_uid)
  returning id into v_id;

  perform private.notify_shop(p_shop_id, 'state_changed', jsonb_build_object('reason', 'task_added'));
  return v_id;
end;
$$;

create or replace function public.update_task_status(p_shop_id uuid, p_task_id uuid, p_status text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null or not private.is_shop_member(p_shop_id) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  if p_status not in ('open', 'claimed', 'done') then
    raise exception 'Invalid status';
  end if;

  update public.task_board
  set status = p_status,
      claimed_by = case when p_status = 'claimed' then v_uid when p_status = 'open' then null else claimed_by end,
      updated_at = now()
  where id = p_task_id and shop_id = p_shop_id;

  perform private.notify_shop(p_shop_id, 'state_changed', jsonb_build_object('reason', 'task_updated'));
end;
$$;

create or replace function public.hire_chotu(p_shop_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_shop public.shops;
  v_cost constant integer := 120;
begin
  if v_uid is null or not private.is_shop_member(p_shop_id) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;

  select * into v_shop from public.shops where id = p_shop_id for update;
  if v_shop.rupees < v_cost then
    raise exception 'Need ₹% to hire Chotu for a shift', v_cost;
  end if;

  update public.shops
  set rupees = rupees - v_cost,
      chotu_until = greatest(now(), coalesce(chotu_until, now())) + interval '10 minutes',
      updated_at = now()
  where id = p_shop_id;

  perform private.notify_shop(p_shop_id, 'state_changed', jsonb_build_object('reason', 'chotu_hired'));
  return jsonb_build_object('chotu_until', greatest(now(), coalesce(v_shop.chotu_until, now())) + interval '10 minutes');
end;
$$;

create or replace function public.chotu_assist(p_shop_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_shop public.shops;
  v_job public.cooking_jobs;
  v_cut numeric := 6;
begin
  if v_uid is null or not private.is_shop_member(p_shop_id) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  select * into v_shop from public.shops where id = p_shop_id;
  if v_shop.chotu_until is null or v_shop.chotu_until <= now() then
    return jsonb_build_object('active', false);
  end if;

  -- Chotu fans the slowest active dum handi
  select * into v_job from public.cooking_jobs
  where shop_id = p_shop_id and stage = 'dum' and completes_at > now()
  order by completes_at desc limit 1 for update;

  if v_job.id is not null then
    update public.cooking_jobs
    set completes_at = greatest(now(), completes_at - make_interval(secs => v_cut)),
        stage = case when completes_at - make_interval(secs => v_cut) <= now() then 'ready' else 'dum' end,
        updated_at = now()
    where id = v_job.id;
    return jsonb_build_object('active', true, 'fanned_slot', v_job.station_slot);
  end if;

  return jsonb_build_object('active', true, 'fanned_slot', null);
end;
$$;

-- ---------------------------------------------------------------------------
-- GRANT EXECUTE ON GAME RPCs ONLY TO AUTHENTICATED (NEVER PUBLIC/ANON)
-- ---------------------------------------------------------------------------
do $$
declare
  fn text;
  fns text[] := array[
    'public.get_my_shops()',
    'public.sync_shop_state(uuid)',
    'public.start_cooking(uuid, smallint, text)',
    'public.seal_handi(uuid, uuid)',
    'public.fan_coals(uuid, uuid)',
    'public.add_saffron_boost(uuid, uuid)',
    'public.serve_order(uuid, uuid)',
    'public.buy_inventory(uuid, text, integer)',
    'public.upgrade_equipment(uuid, text)',
    'public.plant_crop(uuid, smallint, text)',
    'public.water_crop(uuid, smallint)',
    'public.harvest_crop(uuid, smallint)',
    'public.set_member_role(uuid, uuid, text)',
    'public.add_task(uuid, text, text, smallint)',
    'public.update_task_status(uuid, uuid, text)',
    'public.hire_chotu(uuid)',
    'public.chotu_assist(uuid)'
  ];
begin
  foreach fn in array fns loop
    execute 'revoke all on function ' || fn || ' from public, anon';
    execute 'grant execute on function ' || fn || ' to authenticated';
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- SERVICE-ROLE ONLY HELPERS FOR private.shop_secrets (PostgREST never exposes private schema)
-- ---------------------------------------------------------------------------
create or replace function public.internal_set_shop_secret(p_shop_id uuid, p_salt text, p_hash text)
returns void language sql security definer set search_path = '' as $$
  insert into private.shop_secrets (shop_id, passkey_salt, passkey_hash, failed_attempts, locked_until, updated_at)
  values (p_shop_id, p_salt, p_hash, 0, null, now())
  on conflict (shop_id) do update set
    passkey_salt = excluded.passkey_salt,
    passkey_hash = excluded.passkey_hash,
    failed_attempts = 0,
    locked_until = null,
    updated_at = now();
$$;

create or replace function public.internal_get_shop_secret(p_shop_id uuid)
returns table (passkey_salt text, passkey_hash text, failed_attempts integer, locked_until timestamptz)
language sql stable security definer set search_path = '' as $$
  select s.passkey_salt, s.passkey_hash, s.failed_attempts, s.locked_until
  from private.shop_secrets s where s.shop_id = p_shop_id;
$$;

create or replace function public.internal_update_shop_secret_attempts(p_shop_id uuid, p_failed_attempts integer, p_locked_until timestamptz)
returns void language sql security definer set search_path = '' as $$
  update private.shop_secrets
  set failed_attempts = p_failed_attempts, locked_until = p_locked_until, updated_at = now()
  where shop_id = p_shop_id;
$$;

revoke all on function public.internal_set_shop_secret(uuid, text, text) from public, anon, authenticated;
revoke all on function public.internal_get_shop_secret(uuid) from public, anon, authenticated;
revoke all on function public.internal_update_shop_secret_attempts(uuid, integer, timestamptz) from public, anon, authenticated;
grant execute on function public.internal_set_shop_secret(uuid, text, text) to service_role;
grant execute on function public.internal_get_shop_secret(uuid) to service_role;
grant execute on function public.internal_update_shop_secret_attempts(uuid, integer, timestamptz) to service_role;
