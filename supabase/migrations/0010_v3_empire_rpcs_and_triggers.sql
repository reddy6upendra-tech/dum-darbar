-- Dum Darbar v3: Tiers 1–10, Open Kitchens, Quick Start Claim, QoL Pack,
-- Contracts, Decor, Streak, Co-op Tips, Smart Chotu, Adjacent Branches & Handover Royalty

-- 1. Tiers 1–10 progression curve
create or replace function private.compute_shop_tier(p_xp bigint)
returns smallint
language sql
immutable
set search_path = ''
as $$
  select case
    when p_xp >= 160000 then 10::smallint
    when p_xp >= 95000  then 9::smallint
    when p_xp >= 55000  then 8::smallint
    when p_xp >= 30000  then 7::smallint
    when p_xp >= 15000  then 6::smallint
    when p_xp >= 6500   then 5::smallint
    when p_xp >= 2500   then 4::smallint
    when p_xp >= 900    then 3::smallint
    when p_xp >= 250    then 2::smallint
    else 1::smallint
  end;
$$;

-- 2. Leaderboard sync trigger: exclude "test", quick-start unclaimed, and 0-plate/0-revenue shops; include Empire fields
create or replace function private.sync_shop_leaderboard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_shop_id uuid;
  v_member_count integer;
  v_branch_count integer;
begin
  v_shop_id := coalesce(NEW.id, OLD.id);

  if lower(btrim(NEW.name)) = 'test'
     or coalesce(NEW.is_quick_start, false) = true
     or coalesce(NEW.plates_served, 0) < 1
     or coalesce(NEW.total_revenue, 0) <= 0 then
    delete from public.shop_leaderboard
    where shop_id = v_shop_id;
    return NEW;
  end if;

  select count(*)::int into v_member_count
  from public.shop_members
  where shop_id = v_shop_id;

  select count(*)::int into v_branch_count
  from public.shops
  where parent_shop_id = v_shop_id;

  insert into public.shop_leaderboard (
    shop_id, shop_code, name, tagline, emblem, tier, heritage_xp,
    total_revenue, rating_avg, rush_streak, best_rush_streak,
    plates_served, member_count, season_points, is_parent_house,
    branch_count, royalty_earned, updated_at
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
    (v_branch_count > 0),
    v_branch_count,
    coalesce(s.royalty_earned, 0),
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
    is_parent_house = excluded.is_parent_house,
    branch_count = excluded.branch_count,
    royalty_earned = excluded.royalty_earned,
    updated_at = now();

  return NEW;
end;
$$;

drop trigger if exists trg_shops_sync_leaderboard on public.shops;
create trigger trg_shops_sync_leaderboard
  after insert or update of name, tagline, emblem, tier, heritage_xp, total_revenue, rating_sum, rating_count, rush_streak, best_rush_streak, plates_served, season_points, is_quick_start, royalty_earned
  on public.shops
  for each row execute function private.sync_shop_leaderboard();

drop policy if exists "public read shop_leaderboard" on public.shop_leaderboard;
create policy "public read shop_leaderboard"
  on public.shop_leaderboard for select to anon, authenticated
  using (
    lower(btrim(name)) <> 'test'
    and plates_served >= 1
    and total_revenue > 0
  );

-- 3. Updated serve_order: adds +25% Co-op Online Tip Bonus, Daily Contract progress & +10% Minted Parent House Royalty
create or replace function public.serve_order(p_shop_id uuid, p_order_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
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
  v_max_relay integer := 0;
  v_relay_bonus_mult numeric := 1.0;
  v_combo_mult numeric := 1.0;
  v_fest_tip_mult numeric := 1.0;
  v_fest_xp_mult numeric := 1.0;
  v_role_mult numeric := 1.0;
  v_coop_online_cnt integer := 1;
  v_coop_tip_mult numeric := 1.0;
  v_total_payout integer;
  v_tip integer;
  v_plates integer := 0;
  v_xp_gain integer;
  v_season_gain integer;
  v_new_tier smallint;
  v_tiered_up boolean := false;
  v_new_streak integer;
  v_new_combo smallint;
  v_royalty_rupees integer := 0;
  v_royalty_xp integer := 0;
  v_parent_xp bigint;
  v_parent_tier smallint;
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

  update public.cooking_jobs
  set stage = 'ready', updated_at = now()
  where shop_id = p_shop_id and stage = 'dum' and completes_at <= now();

  for v_item in select * from jsonb_array_elements(v_order.items) loop
    v_req_recipe := v_item->>'recipe_key';
    v_req_qty := greatest(1, (v_item->>'qty')::int);
    v_needed := v_req_qty;
    v_plates := v_plates + v_req_qty;

    for v_job in
      select id, portions_left, quality_score, relay_count, started_by, last_touched_by
      from public.cooking_jobs
      where shop_id = p_shop_id and recipe_key = v_req_recipe and stage = 'ready' and portions_left > 0
      order by completes_at asc for update
    loop
      exit when v_needed <= 0;
      v_take := least(v_needed, v_job.portions_left);
      v_needed := v_needed - v_take;
      v_quality_sum := v_quality_sum + v_job.quality_score * v_take;
      v_quality_cnt := v_quality_cnt + v_take;
      v_max_relay := greatest(
        v_max_relay,
        coalesce(v_job.relay_count, 0) + case when coalesce(v_job.last_touched_by, v_job.started_by) is distinct from v_uid then 1 else 0 end
      );
      update public.cooking_jobs
      set portions_left = portions_left - v_take,
          stage = case when portions_left - v_take <= 0 then 'served' else 'ready' end,
          updated_at = now()
      where id = v_job.id;
    end loop;

    if v_needed > 0 then
      raise exception 'Need % more ready portions of %', v_needed, v_req_recipe;
    end if;

    -- Advance today's daily catering contract if this recipe matches
    update public.shop_contracts
    set progress_qty = least(target_qty, progress_qty + v_req_qty)
    where shop_id = p_shop_id
      and contract_date = (now() at time zone 'Asia/Kolkata')::date
      and recipe_key = v_req_recipe
      and claimed = false;
  end loop;

  if v_quality_cnt > 0 then v_avg_q := least(5.0, v_quality_sum / v_quality_cnt); end if;
  if v_shop.combo_expires_at is not null and v_shop.combo_expires_at > now() then
    if v_shop.combo_meter >= 75 then v_combo_mult := 2.0; elsif v_shop.combo_meter >= 40 then v_combo_mult := 1.5; end if;
  end if;
  if v_max_relay >= 2 then v_relay_bonus_mult := 1.35; elsif v_max_relay = 1 then v_relay_bonus_mult := 1.18; end if;
  if v_member.role = 'runner' then v_role_mult := 1.12; end if;
  if v_fest.id is not null then
    v_fest_tip_mult := 1 + (v_fest.tip_bonus_pct / 100.0);
    v_fest_xp_mult := v_fest.xp_multiplier;
  end if;

  -- +25% Co-op Tip Bonus whenever 2+ crew members are active!
  select count(*)::int into v_coop_online_cnt
  from public.shop_members
  where shop_id = p_shop_id and last_seen_at > now() - interval '2 minutes';
  if v_coop_online_cnt >= 2 then
    v_coop_tip_mult := 1.25;
  end if;

  v_tip := round(v_order.bonus_tip * v_combo_mult * v_relay_bonus_mult * v_fest_tip_mult * v_role_mult * v_coop_tip_mult * (0.7 + 0.1 * v_avg_q));
  v_total_payout := v_order.reward_rupees + v_tip;
  v_xp_gain := round((18 * v_plates + case when v_max_relay >= 1 then 12 * v_max_relay else 0 end + case when v_order.order_type = 'vip' then 60 when v_order.order_type = 'critic' then 45 when v_order.order_type = 'catering' then 50 else 0 end) * v_fest_xp_mult);
  v_season_gain := round(v_xp_gain + v_total_payout * 0.22 + case when v_order.is_rush then 25 else 0 end);
  v_new_streak := v_shop.rush_streak + 1;
  v_new_tier := private.compute_shop_tier(v_shop.heritage_xp + v_xp_gain);
  v_tiered_up := v_new_tier > v_shop.tier;

  update public.customer_orders set status = 'served', served_by = v_uid, served_at = now() where id = p_order_id;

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

  v_new_combo := private.bump_combo(p_shop_id, v_uid, 16 + case when v_max_relay >= 1 then 10 else 0 end);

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
    format('Served %s • %s★%s%s',
      v_order.customer_name,
      round(v_avg_q, 1),
      case when v_max_relay >= 1 then ' • Relay!' else '' end,
      case when v_coop_online_cnt >= 2 then ' • +25% Co-op Tip!' else '' end
    )
  );

  -- +10% Minted Bonus Parent House Royalty (never deducted from the branch!)
  if v_shop.parent_shop_id is not null then
    v_royalty_rupees := greatest(1, round(v_total_payout * 0.10)::int);
    v_royalty_xp := greatest(1, round(v_xp_gain * 0.10)::int);

    update public.shops
    set royalty_paid_out = royalty_paid_out + v_royalty_rupees
    where id = p_shop_id;

    update public.shops
    set rupees = rupees + v_royalty_rupees,
        heritage_xp = heritage_xp + v_royalty_xp,
        royalty_earned = royalty_earned + v_royalty_rupees,
        season_points = season_points + v_royalty_xp,
        updated_at = now()
    where id = v_shop.parent_shop_id
    returning heritage_xp into v_parent_xp;

    if found then
      v_parent_tier := private.compute_shop_tier(v_parent_xp);
      update public.shops
      set tier = greatest(tier, v_parent_tier)
      where id = v_shop.parent_shop_id;

      insert into public.shop_ledger (shop_id, actor_id, actor_name, event_type, amount_rupees, description)
      values (
        v_shop.parent_shop_id, v_uid, v_shop.name, 'royalty', v_royalty_rupees,
        format('Branch royalty (+10%% bonus) from %s', v_shop.name)
      );
    end if;
  end if;

  perform private.notify_shop(p_shop_id, 'order_served', jsonb_build_object(
    'order_id', p_order_id, 'slot', v_order.table_slot, 'payout', v_total_payout, 'tip', v_tip,
    'rating', round(v_avg_q, 1), 'combo_mult', v_combo_mult, 'relay_count', v_max_relay,
    'coop_bonus', (v_coop_online_cnt >= 2), 'actor', v_member.display_name,
    'tiered_up', v_tiered_up, 'new_tier', v_new_tier
  ));

  return jsonb_build_object(
    'payout', v_total_payout, 'tip', v_tip, 'rating', round(v_avg_q, 1),
    'combo_meter', v_new_combo, 'combo_mult', v_combo_mult, 'relay_count', v_max_relay,
    'coop_bonus', (v_coop_online_cnt >= 2), 'royalty_bonus', v_royalty_rupees,
    'xp_gain', v_xp_gain, 'tiered_up', v_tiered_up, 'new_tier', v_new_tier
  );
end;
$$;

-- 4. Open Kitchen Matchmaking & Visibility
create or replace function public.list_open_kitchens()
returns table (
  shop_id uuid,
  shop_code text,
  name text,
  tagline text,
  emblem text,
  tier smallint,
  plates_served bigint,
  member_count integer,
  online_count integer,
  active_rush boolean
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
    s.plates_served,
    (select count(*)::int from public.shop_members sm where sm.shop_id = s.id),
    (select count(*)::int from public.shop_members sm where sm.shop_id = s.id and sm.last_seen_at > now() - interval '3 minutes'),
    (s.active_rush_until is not null and s.active_rush_until > now())
  from public.shops s
  where s.is_public = true
    and s.invite_locked = false
    and lower(btrim(s.name)) <> 'test'
  order by (select count(*) from public.shop_members sm where sm.shop_id = s.id and sm.last_seen_at > now() - interval '3 minutes') desc,
           s.plates_served desc
  limit 24;
$$;

create or replace function public.join_open_kitchen(
  p_shop_id uuid,
  p_display_name text,
  p_avatar_variant smallint default 2
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_shop public.shops;
  v_name text := left(btrim(coalesce(p_display_name, 'Chef')), 24);
  v_avatar smallint := least(5, greatest(1, coalesce(p_avatar_variant, 2)));
begin
  if v_uid is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  if char_length(v_name) < 2 then raise exception 'Chef name must be at least 2 characters'; end if;

  select * into v_shop from public.shops where id = p_shop_id;
  if v_shop.id is null then raise exception 'Kitchen not found'; end if;
  if not v_shop.is_public or v_shop.invite_locked then
    raise exception 'This kitchen is private — ask the owner for the passkey.';
  end if;

  insert into public.players (id, display_name, avatar_variant, last_shop_id, updated_at)
  values (v_uid, v_name, v_avatar, p_shop_id, now())
  on conflict (id) do update set
    display_name = excluded.display_name,
    avatar_variant = excluded.avatar_variant,
    last_shop_id = excluded.last_shop_id,
    updated_at = now();

  insert into public.shop_members (shop_id, player_id, display_name, avatar_variant, role)
  values (p_shop_id, v_uid, v_name, v_avatar, 'prep_chef')
  on conflict (shop_id, player_id) do update set
    display_name = excluded.display_name,
    avatar_variant = excluded.avatar_variant,
    last_seen_at = now();

  insert into public.shop_ledger (shop_id, actor_id, actor_name, event_type, amount_rupees, description)
  values (p_shop_id, v_uid, v_name, 'crew_joined', 0, format('%s joined via Open Kitchen!', v_name));

  perform private.notify_shop(p_shop_id, 'state_changed', jsonb_build_object('reason', 'open_join', 'actor', v_name));
  return jsonb_build_object('shop_id', p_shop_id, 'name', v_shop.name);
end;
$$;

create or replace function public.set_shop_visibility(p_shop_id uuid, p_is_public boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_shop public.shops;
begin
  if v_uid is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  select * into v_shop from public.shops where id = p_shop_id for update;
  if v_shop.id is null or v_shop.owner_id <> v_uid then
    raise exception 'Only the Head Chef can change kitchen visibility' using errcode = '42501';
  end if;

  update public.shops set is_public = coalesce(p_is_public, false), updated_at = now() where id = p_shop_id;
  perform private.notify_shop(p_shop_id, 'state_changed', jsonb_build_object('reason', 'visibility'));
  return jsonb_build_object('is_public', coalesce(p_is_public, false));
end;
$$;

-- 5. Claim Quick-Start ("Try Now") shop after player serves first plate
create or replace function public.claim_quick_start_shop(
  p_shop_id uuid,
  p_name text,
  p_tagline text default 'Fresh Kacchi Dum, Sealed with Love',
  p_emblem text default 'handi'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_shop public.shops;
  v_name text := btrim(coalesce(p_name, ''));
  v_tagline text := left(btrim(coalesce(p_tagline, 'Fresh Kacchi Dum, Sealed with Love')), 72);
  v_emblem text := case when p_emblem in ('handi', 'charminar', 'teapot', 'crown', 'peacock', 'crescent') then p_emblem else 'handi' end;
begin
  if v_uid is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  select * into v_shop from public.shops where id = p_shop_id for update;
  if v_shop.id is null or v_shop.owner_id <> v_uid then
    raise exception 'Only the shop owner can claim this kitchen' using errcode = '42501';
  end if;
  if char_length(v_name) < 3 or char_length(v_name) > 36 then
    raise exception 'Shop name must be 3–36 characters.';
  end if;

  update public.shops
  set name = v_name,
      tagline = case when v_tagline = '' then tagline else v_tagline end,
      emblem = v_emblem,
      is_quick_start = false,
      updated_at = now()
  where id = p_shop_id;

  perform private.notify_shop(p_shop_id, 'state_changed', jsonb_build_object('reason', 'claimed'));
  return jsonb_build_object('claimed', true, 'name', v_name);
end;
$$;

-- 6. QoL RPCs: Harvest All Ready Crops & Restock Low Pantry Items
create or replace function public.harvest_all_crops(p_shop_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_plot record;
  v_crop public.catalog_crops;
  v_drip integer;
  v_yield integer;
  v_harvested integer := 0;
  v_total_qty integer := 0;
begin
  if v_uid is null or not private.is_shop_member(p_shop_id) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  v_drip := private.equip_level(p_shop_id, 'irrigation');

  for v_plot in
    select * from public.farm_plots
    where shop_id = p_shop_id and crop_key is not null and completes_at <= now()
    for update
  loop
    select * into v_crop from public.catalog_crops where key = v_plot.crop_key;
    v_yield := v_crop.yield_qty + greatest(0, v_drip - 1);

    update public.shop_inventory
    set qty = least(capacity + 25, qty + v_yield),
        freshness_pct = 100,
        updated_at = now()
    where shop_id = p_shop_id and item_key = v_crop.ingredient_key;

    update public.farm_plots
    set crop_key = null, planted_by = null, planted_at = null, completes_at = null, watered_count = 0
    where shop_id = p_shop_id and plot_index = v_plot.plot_index;

    v_harvested := v_harvested + 1;
    v_total_qty := v_total_qty + v_yield;
  end loop;

  if v_harvested > 0 then
    update public.shop_members
    set crops_harvested = crops_harvested + v_harvested, last_seen_at = now()
    where shop_id = p_shop_id and player_id = v_uid;

    perform private.notify_shop(p_shop_id, 'state_changed', jsonb_build_object('reason', 'harvest_all', 'count', v_harvested));
  end if;

  return jsonb_build_object('harvested', v_harvested, 'total_qty', v_total_qty);
end;
$$;

create or replace function public.restock_low_items(p_shop_id uuid, p_threshold integer default 4)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_shop public.shops;
  v_member public.shop_members;
  v_broker integer;
  v_discount numeric;
  v_rec record;
  v_pack_cost integer;
  v_spent integer := 0;
  v_bought integer := 0;
  v_thresh integer := greatest(1, least(20, coalesce(p_threshold, 4)));
begin
  if v_uid is null or not private.is_shop_member(p_shop_id) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  select * into v_shop from public.shops where id = p_shop_id for update;
  select * into v_member from public.shop_members where shop_id = p_shop_id and player_id = v_uid;
  v_broker := private.equip_level(p_shop_id, 'broker_deal');
  v_discount := greatest(0.45, 1.0 - 0.07 * greatest(0, v_broker - 1) - case when v_member.role = 'buyer' then 0.08 else 0 end);

  for v_rec in
    select inv.item_key, inv.qty, inv.capacity, ci.unit_price, ci.bulk_qty
    from public.shop_inventory inv
    join public.catalog_ingredients ci on ci.key = inv.item_key
    where inv.shop_id = p_shop_id
      and ci.unlock_tier <= v_shop.tier
      and inv.qty < v_thresh
    order by inv.qty asc, ci.unit_price asc
  loop
    v_pack_cost := greatest(10, round(v_rec.unit_price * v_rec.bulk_qty * v_discount)::int);
    exit when v_shop.rupees - v_spent < v_pack_cost;

    update public.shop_inventory
    set qty = least(capacity + 25, qty + v_rec.bulk_qty),
        freshness_pct = 100,
        updated_at = now()
    where shop_id = p_shop_id and item_key = v_rec.item_key;

    v_spent := v_spent + v_pack_cost;
    v_bought := v_bought + 1;
  end loop;

  if v_bought > 0 then
    update public.shops set rupees = rupees - v_spent, updated_at = now() where id = p_shop_id;
    update public.shop_members set rupees_spent = rupees_spent + v_spent, last_seen_at = now()
    where shop_id = p_shop_id and player_id = v_uid;

    insert into public.shop_ledger (shop_id, actor_id, actor_name, event_type, amount_rupees, description)
    values (p_shop_id, v_uid, v_member.display_name, 'restock', -v_spent,
      format('Restocked %s low pantry items', v_bought));

    perform private.notify_shop(p_shop_id, 'state_changed', jsonb_build_object('reason', 'restock_low', 'count', v_bought));
  end if;

  return jsonb_build_object('bought', v_bought, 'spent', v_spent);
end;
$$;

-- 7. Permanent Smart Chotu Upgrades & Enhanced Assist
create or replace function public.upgrade_smart_chotu(p_shop_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_shop public.shops;
  v_next_lvl smallint;
  v_cost integer;
begin
  if v_uid is null or not private.is_shop_member(p_shop_id) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  select * into v_shop from public.shops where id = p_shop_id for update;
  if coalesce(v_shop.chotu_perm_level, 0) >= 3 then
    raise exception 'Smart Chotu is already at Max Level (3)!';
  end if;

  v_next_lvl := coalesce(v_shop.chotu_perm_level, 0) + 1;
  v_cost := case v_next_lvl when 1 then 1200 when 2 then 3200 else 6500 end;
  if v_shop.rupees < v_cost then
    raise exception 'Need ₹% to upgrade Smart Chotu to Lv %', v_cost, v_next_lvl;
  end if;

  update public.shops
  set rupees = rupees - v_cost,
      chotu_perm_level = v_next_lvl,
      heritage_xp = heritage_xp + (v_next_lvl * 120),
      updated_at = now()
  where id = p_shop_id;

  insert into public.shop_ledger (shop_id, actor_id, actor_name, event_type, amount_rupees, description)
  values (p_shop_id, v_uid, 'Treasury', 'upgrade', -v_cost, format('Upgraded Smart Chotu to permanent Lv %s', v_next_lvl));

  perform private.notify_shop(p_shop_id, 'state_changed', jsonb_build_object('reason', 'chotu_upgraded', 'level', v_next_lvl));
  return jsonb_build_object('level', v_next_lvl, 'cost', v_cost);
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
  v_perm integer;
  v_active boolean;
  v_cut numeric;
begin
  if v_uid is null or not private.is_shop_member(p_shop_id) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  select * into v_shop from public.shops where id = p_shop_id;
  v_perm := coalesce(v_shop.chotu_perm_level, 0);
  v_active := (v_perm >= 1) or (v_shop.chotu_until is not null and v_shop.chotu_until > now());
  if not v_active then
    return jsonb_build_object('active', false);
  end if;

  -- Level 2+ Smart Chotu also auto-seals waiting handis!
  if v_perm >= 2 then
    select * into v_job from public.cooking_jobs
    where shop_id = p_shop_id and stage = 'seal_needed'
    order by started_at asc limit 1 for update;

    if v_job.id is not null then
      update public.cooking_jobs
      set stage = 'dum',
          completes_at = now() + interval '45 seconds',
          quality_score = least(5.0, quality_score + 0.1),
          updated_at = now()
      where id = v_job.id;
      return jsonb_build_object('active', true, 'sealed_slot', v_job.station_slot);
    end if;
  end if;

  v_cut := 6 + v_perm * 3;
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

-- 8. Shop Decor Themes
create or replace function public.update_shop_decor(p_shop_id uuid, p_decor jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_awning text := coalesce(p_decor->>'awning', 'saffron');
  v_lantern text := coalesce(p_decor->>'lantern', 'gold');
  v_rug text := coalesce(p_decor->>'rug', 'royal_teal');
  v_clean jsonb;
begin
  if v_uid is null or not private.is_shop_member(p_shop_id) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  if v_awning not in ('saffron', 'terracotta', 'emerald', 'indigo', 'ivory') then v_awning := 'saffron'; end if;
  if v_lantern not in ('gold', 'amber', 'rose', 'moonlight') then v_lantern := 'gold'; end if;
  if v_rug not in ('royal_teal', 'crimson', 'saffron', 'emerald') then v_rug := 'royal_teal'; end if;

  v_clean := jsonb_build_object('awning', v_awning, 'lantern', v_lantern, 'rug', v_rug);
  update public.shops set decor = v_clean, updated_at = now() where id = p_shop_id;
  perform private.notify_shop(p_shop_id, 'state_changed', jsonb_build_object('reason', 'decor'));
  return v_clean;
end;
$$;

-- 9. Daily Login Streak Reward
create or replace function public.claim_daily_streak(p_shop_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_shop public.shops;
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_next_streak integer;
  v_rupees integer;
  v_xp integer;
begin
  if v_uid is null or not private.is_shop_member(p_shop_id) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  select * into v_shop from public.shops where id = p_shop_id for update;
  if v_shop.last_streak_date = v_today then
    return jsonb_build_object('already_claimed', true, 'streak_days', v_shop.streak_days);
  end if;

  if v_shop.last_streak_date = v_today - 1 then
    v_next_streak := v_shop.streak_days + 1;
  else
    v_next_streak := 1;
  end if;

  v_rupees := 200 + least(7, v_next_streak) * 100;
  v_xp := 35 + least(7, v_next_streak) * 15;

  update public.shops
  set rupees = rupees + v_rupees,
      heritage_xp = heritage_xp + v_xp,
      season_points = season_points + v_xp,
      streak_days = v_next_streak,
      last_streak_date = v_today,
      updated_at = now()
  where id = p_shop_id;

  insert into public.shop_ledger (shop_id, actor_id, actor_name, event_type, amount_rupees, description)
  values (p_shop_id, v_uid, 'Daily Bonus', 'bonus', v_rupees, format('Day %s streak bonus!', v_next_streak));

  perform private.notify_shop(p_shop_id, 'state_changed', jsonb_build_object('reason', 'daily_streak', 'streak_days', v_next_streak));
  return jsonb_build_object('claimed', true, 'streak_days', v_next_streak, 'rupees', v_rupees, 'xp', v_xp);
end;
$$;

-- 10. Daily Catering Contracts
create or replace function public.ensure_daily_contract(p_shop_id uuid)
returns public.shop_contracts
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_shop public.shops;
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_existing public.shop_contracts;
  v_recipe public.catalog_recipes;
  v_target integer;
  v_titles text[] := array[
    'Old City Wedding Catering',
    'Charminar Tourist Bus Order',
    'Jubilee Hills Office Lunch',
    'Nizami Family Dawat',
    'Evening Bazaar Rush Order'
  ];
  v_title text;
begin
  if v_uid is null or not private.is_shop_member(p_shop_id) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  select * into v_existing from public.shop_contracts where shop_id = p_shop_id and contract_date = v_today;
  if v_existing.id is not null then
    return v_existing;
  end if;

  select * into v_shop from public.shops where id = p_shop_id;
  select * into v_recipe
  from public.catalog_recipes
  where unlock_tier <= v_shop.tier and festival_only is null
  order by random() limit 1;

  if v_recipe.key is null then
    select * into v_recipe from public.catalog_recipes where key = 'chicken_dum';
  end if;

  v_target := case
    when v_recipe.key = 'irani_chai' then 6 + least(8, v_shop.tier)
    else 4 + least(10, v_shop.tier)
  end;
  v_title := v_titles[1 + floor(random() * array_length(v_titles, 1))::int];

  insert into public.shop_contracts (shop_id, contract_date, title, recipe_key, target_qty, progress_qty, reward_rupees, reward_xp)
  values (
    p_shop_id, v_today, v_title, v_recipe.key, v_target, 0,
    round(v_target * v_recipe.base_price * 0.75 + 400)::int,
    round(v_target * v_recipe.heritage_xp * 1.1 + 120)::int
  )
  on conflict (shop_id, contract_date) do nothing;

  select * into v_existing from public.shop_contracts where shop_id = p_shop_id and contract_date = v_today;
  return v_existing;
end;
$$;

create or replace function public.claim_daily_contract(p_shop_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_c public.shop_contracts;
begin
  if v_uid is null or not private.is_shop_member(p_shop_id) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  select * into v_c from public.shop_contracts where shop_id = p_shop_id and contract_date = v_today for update;
  if v_c.id is null then raise exception 'No contract today'; end if;
  if v_c.claimed then raise exception 'Contract already claimed'; end if;
  if v_c.progress_qty < v_c.target_qty then raise exception 'Complete the target before claiming'; end if;

  update public.shop_contracts set claimed = true where id = v_c.id;
  update public.shops
  set rupees = rupees + v_c.reward_rupees,
      heritage_xp = heritage_xp + v_c.reward_xp,
      season_points = season_points + v_c.reward_xp,
      updated_at = now()
  where id = p_shop_id;

  insert into public.shop_ledger (shop_id, actor_id, actor_name, event_type, amount_rupees, description)
  values (p_shop_id, v_uid, 'Catering', 'contract', v_c.reward_rupees, format('Completed: %s', v_c.title));

  perform private.notify_shop(p_shop_id, 'state_changed', jsonb_build_object('reason', 'contract_claimed'));
  return jsonb_build_object('reward_rupees', v_c.reward_rupees, 'reward_xp', v_c.reward_xp);
end;
$$;

-- 11. In-game Feedback Submission
create or replace function public.submit_feedback(p_shop_id uuid, p_category text, p_message text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_msg text := btrim(coalesce(p_message, ''));
  v_cat text := case when p_category in ('bug', 'idea', 'balance', 'praise') then p_category else 'idea' end;
begin
  if v_uid is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  if char_length(v_msg) < 5 or char_length(v_msg) > 600 then
    raise exception 'Feedback must be 5–600 characters.';
  end if;

  insert into public.player_feedback (shop_id, player_id, category, message)
  values (p_shop_id, v_uid, v_cat, v_msg);

  return jsonb_build_object('saved', true);
end;
$$;

-- 12. Adjacent Sister Restaurants & Friend Handover
create or replace function public.get_adjacent_branches(p_shop_id uuid)
returns table (
  id uuid,
  shop_code text,
  name text,
  emblem text,
  tier smallint,
  plates_served bigint,
  total_revenue bigint,
  owner_id uuid,
  owner_name text,
  member_count integer,
  branch_slot smallint,
  branch_city text,
  handover_status text,
  royalty_paid_out bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    b.id,
    b.shop_code,
    b.name,
    b.emblem,
    b.tier,
    b.plates_served,
    b.total_revenue,
    b.owner_id,
    coalesce((select sm.display_name from public.shop_members sm where sm.shop_id = b.id and sm.player_id = b.owner_id limit 1), 'Chef'),
    (select count(*)::int from public.shop_members sm where sm.shop_id = b.id),
    b.branch_slot,
    b.branch_city,
    b.handover_status,
    b.royalty_paid_out
  from public.shops b
  where b.parent_shop_id = p_shop_id
    and private.is_shop_member(p_shop_id)
  order by b.branch_slot asc;
$$;

create or replace function public.handover_branch_shop(p_branch_shop_id uuid, p_target_player_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_branch public.shops;
  v_target public.shop_members;
begin
  if v_uid is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  select * into v_branch from public.shops where id = p_branch_shop_id for update;
  if v_branch.id is null or v_branch.owner_id <> v_uid then
    raise exception 'Only the current owner can hand over this branch' using errcode = '42501';
  end if;
  if v_branch.parent_shop_id is null then
    raise exception 'Only adjacent sister branches can be handed over.';
  end if;
  if p_target_player_id = v_uid then
    raise exception 'Pick a friend from your branch crew to hand over ownership.';
  end if;

  select * into v_target from public.shop_members
  where shop_id = p_branch_shop_id and player_id = p_target_player_id;
  if v_target.player_id is null then
    raise exception 'Your friend must join this branch first using its invite link.';
  end if;

  update public.shops
  set owner_id = p_target_player_id,
      handover_status = 'handed_over',
      updated_at = now()
  where id = p_branch_shop_id;

  update public.shop_members set role = 'dum_master' where shop_id = p_branch_shop_id and player_id = v_uid;
  update public.shop_members set role = 'owner' where shop_id = p_branch_shop_id and player_id = p_target_player_id;

  insert into public.shop_ledger (shop_id, actor_id, actor_name, event_type, amount_rupees, description)
  values (p_branch_shop_id, v_uid, v_target.display_name, 'handover', 0,
    format('Ownership handed over to %s! Parent House earns +10%% bonus royalty.', v_target.display_name));

  insert into public.shop_ledger (shop_id, actor_id, actor_name, event_type, amount_rupees, description)
  values (v_branch.parent_shop_id, v_uid, v_target.display_name, 'handover', 0,
    format('Handed over %s (%s) to %s — +10%% bonus royalties active!', v_branch.name, coalesce(v_branch.branch_city, 'Sister Branch'), v_target.display_name));

  perform private.notify_shop(p_branch_shop_id, 'state_changed', jsonb_build_object('reason', 'handover'));
  perform private.notify_shop(v_branch.parent_shop_id, 'state_changed', jsonb_build_object('reason', 'handover'));

  return jsonb_build_object('handed_over', true, 'new_owner', v_target.display_name);
end;
$$;

-- 13. Service-role helper for atomic branch founding fee deduction inside create-shop Edge Function
create or replace function public.internal_deduct_shop_rupees(p_shop_id uuid, p_amount bigint, p_description text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_rupees bigint;
begin
  select rupees into v_rupees from public.shops where id = p_shop_id for update;
  if v_rupees is null or v_rupees < p_amount then
    return false;
  end if;
  update public.shops set rupees = rupees - p_amount, updated_at = now() where id = p_shop_id;
  insert into public.shop_ledger (shop_id, actor_id, actor_name, event_type, amount_rupees, description)
  values (p_shop_id, null, 'Empire Expansion', 'branch_open', -p_amount, coalesce(p_description, 'Opened sister branch'));
  return true;
end;
$$;

revoke all on function public.internal_deduct_shop_rupees(uuid, bigint, text) from public, anon, authenticated;
grant execute on function public.internal_deduct_shop_rupees(uuid, bigint, text) to service_role;

-- 14. Grants for all new authenticated RPCs (never public/anon)
do $$
declare
  fn text;
  fns text[] := array[
    'public.list_open_kitchens()',
    'public.join_open_kitchen(uuid, text, smallint)',
    'public.set_shop_visibility(uuid, boolean)',
    'public.claim_quick_start_shop(uuid, text, text, text)',
    'public.harvest_all_crops(uuid)',
    'public.restock_low_items(uuid, integer)',
    'public.upgrade_smart_chotu(uuid)',
    'public.update_shop_decor(uuid, jsonb)',
    'public.claim_daily_streak(uuid)',
    'public.ensure_daily_contract(uuid)',
    'public.claim_daily_contract(uuid)',
    'public.submit_feedback(uuid, text, text)',
    'public.get_adjacent_branches(uuid)',
    'public.handover_branch_shop(uuid, uuid)'
  ];
begin
  foreach fn in array fns loop
    execute 'revoke all on function ' || fn || ' from public, anon';
    execute 'grant execute on function ' || fn || ' to authenticated';
  end loop;
end $$;
