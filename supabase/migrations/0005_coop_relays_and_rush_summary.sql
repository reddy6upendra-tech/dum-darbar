-- Dum Darbar v2: Co-op Relay Handoffs & Rush Wave Finale MVP Podium

alter table public.cooking_jobs
  add column if not exists last_touched_by uuid references auth.users(id),
  add column if not exists last_touched_name text,
  add column if not exists relay_count smallint not null default 0 check (relay_count >= 0);

create index if not exists cooking_jobs_last_touched_idx on public.cooking_jobs(last_touched_by);

alter table public.shops
  add column if not exists last_rush_summary jsonb,
  add column if not exists rush_started_at timestamptz;

-- Track relay handoffs in seal_handi
create or replace function public.seal_handi(p_shop_id uuid, p_job_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid()); v_job public.cooking_jobs; v_recipe public.catalog_recipes;
  v_member public.shop_members; v_bhatti_lvl integer; v_cook_secs integer; v_overcook timestamptz := null;
  v_is_relay boolean := false; v_new_relay smallint := 0;
begin
  if v_uid is null or not private.is_shop_member(p_shop_id) then raise exception 'Not authorized' using errcode = '42501'; end if;
  perform 1 from public.shops where id = p_shop_id for update;
  select * into v_job from public.cooking_jobs where id = p_job_id and shop_id = p_shop_id for update;
  if v_job.id is null or v_job.stage <> 'seal_needed' then raise exception 'Handi does not need sealing'; end if;
  select * into v_recipe from public.catalog_recipes where key = v_job.recipe_key;
  select * into v_member from public.shop_members where shop_id = p_shop_id and player_id = v_uid;

  v_is_relay := (v_job.started_by is not null and v_job.started_by is distinct from v_uid);
  v_new_relay := v_job.relay_count + case when v_is_relay then 1 else 0 end;

  v_bhatti_lvl := private.equip_level(p_shop_id, 'bhatti_heat');
  v_cook_secs := case when v_job.is_rush_batch then v_recipe.rush_cook_seconds else v_recipe.base_cook_seconds end;
  v_cook_secs := greatest(8, round(v_cook_secs * power(0.88, greatest(0, v_bhatti_lvl - 1)))::int);
  if v_member.role = 'dum_master' then v_cook_secs := greatest(6, round(v_cook_secs * 0.90)::int); end if;
  if v_is_relay then v_cook_secs := greatest(6, round(v_cook_secs * 0.90)::int); end if;
  if v_job.is_rush_batch then v_overcook := now() + make_interval(secs => v_cook_secs + 75); end if;

  update public.cooking_jobs set
    stage = 'dum', sealed_by = v_uid, last_touched_by = v_uid, last_touched_name = v_member.display_name,
    relay_count = v_new_relay,
    completes_at = now() + make_interval(secs => v_cook_secs), overcook_at = v_overcook,
    quality_score = least(5.0, quality_score + case when v_member.role = 'dum_master' then 0.2 else 0.08 end + case when v_is_relay then 0.12 else 0 end),
    updated_at = now()
  where id = p_job_id;

  update public.shop_members set handis_sealed = handis_sealed + 1, last_seen_at = now() where shop_id = p_shop_id and player_id = v_uid;
  perform private.bump_combo(p_shop_id, v_uid, case when v_is_relay then 22 else 12 end);
  perform private.notify_shop(p_shop_id, 'parda_sealed', jsonb_build_object(
    'slot', v_job.station_slot, 'actor', v_member.display_name, 'cook_secs', v_cook_secs, 'relay', v_is_relay, 'relay_count', v_new_relay
  ));
  return jsonb_build_object('cook_secs', v_cook_secs, 'stage', 'dum', 'relay', v_is_relay, 'relay_count', v_new_relay);
end;
$$;

-- Track relay handoffs in fan_coals
create or replace function public.fan_coals(p_shop_id uuid, p_job_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid()); v_job public.cooking_jobs; v_member public.shop_members;
  v_remaining numeric; v_cut numeric; v_new_completes timestamptz; v_new_stage text := 'dum';
  v_is_relay boolean := false; v_new_relay smallint := 0;
begin
  if v_uid is null or not private.is_shop_member(p_shop_id) then raise exception 'Not authorized' using errcode = '42501'; end if;
  perform 1 from public.shops where id = p_shop_id for update;
  select * into v_job from public.cooking_jobs where id = p_job_id and shop_id = p_shop_id for update;
  if v_job.id is null or v_job.stage <> 'dum' then raise exception 'Handi is not on dum fire'; end if;
  if v_job.last_fanned_at is not null and now() - v_job.last_fanned_at < interval '2 seconds' then return jsonb_build_object('cooldown', true, 'stage', v_job.stage); end if;
  select * into v_member from public.shop_members where shop_id = p_shop_id and player_id = v_uid;

  v_is_relay := (coalesce(v_job.last_touched_by, v_job.started_by) is distinct from v_uid);
  v_new_relay := least(5, v_job.relay_count + case when v_is_relay then 1 else 0 end);

  v_remaining := greatest(0, extract(epoch from (v_job.completes_at - now())));
  v_cut := greatest(6, v_remaining * case when v_member.role = 'dum_master' then 0.25 else 0.16 end * case when v_is_relay then 1.25 else 1.0 end);
  v_new_completes := v_job.completes_at - make_interval(secs => v_cut);
  if v_new_completes <= now() then v_new_stage := 'ready'; v_new_completes := now(); end if;

  update public.cooking_jobs set
    completes_at = v_new_completes, stage = v_new_stage,
    fan_count = fan_count + 1, last_fanned_at = now(),
    last_touched_by = v_uid, last_touched_name = v_member.display_name,
    relay_count = v_new_relay, updated_at = now()
  where id = p_job_id;

  update public.shop_members set coals_fanned = coals_fanned + 1, last_seen_at = now() where shop_id = p_shop_id and player_id = v_uid;
  perform private.bump_combo(p_shop_id, v_uid, case when v_is_relay then 18 else 6 end);
  perform private.notify_shop(p_shop_id, 'fan_burst', jsonb_build_object(
    'slot', v_job.station_slot, 'actor', v_member.display_name, 'stage', v_new_stage, 'relay', v_is_relay, 'relay_count', v_new_relay
  ));
  return jsonb_build_object('stage', v_new_stage, 'cut_secs', round(v_cut), 'fan_count', v_job.fan_count + 1, 'relay', v_is_relay, 'relay_count', v_new_relay);
end;
$$;

-- Include Relay Bonus Tip inside serve_order!
create or replace function public.serve_order(p_shop_id uuid, p_order_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid()); v_shop public.shops; v_order public.customer_orders; v_member public.shop_members; v_fest public.festivals;
  v_item jsonb; v_req_recipe text; v_req_qty integer; v_needed integer; v_job record; v_take integer;
  v_quality_sum numeric := 0; v_quality_cnt integer := 0; v_avg_q numeric := 4.3;
  v_max_relay integer := 0; v_relay_bonus_mult numeric := 1.0;
  v_combo_mult numeric := 1.0; v_fest_tip_mult numeric := 1.0; v_fest_xp_mult numeric := 1.0; v_role_mult numeric := 1.0;
  v_total_payout integer; v_tip integer; v_plates integer := 0; v_xp_gain integer; v_season_gain integer;
  v_new_tier smallint; v_tiered_up boolean := false; v_new_streak integer; v_new_combo smallint;
begin
  if v_uid is null or not private.is_shop_member(p_shop_id) then raise exception 'Not authorized' using errcode = '42501'; end if;
  select * into v_shop from public.shops where id = p_shop_id for update;
  select * into v_order from public.customer_orders where id = p_order_id and shop_id = p_shop_id for update;
  if v_order.id is null or v_order.status <> 'waiting' then raise exception 'Order already served or expired'; end if;
  select * into v_member from public.shop_members where shop_id = p_shop_id and player_id = v_uid;
  select * into v_fest from private.active_festival();
  update public.cooking_jobs set stage = 'ready', updated_at = now() where shop_id = p_shop_id and stage = 'dum' and completes_at <= now();

  for v_item in select * from jsonb_array_elements(v_order.items) loop
    v_req_recipe := v_item->>'recipe_key';
    v_req_qty := greatest(1, (v_item->>'qty')::int);
    v_needed := v_req_qty; v_plates := v_plates + v_req_qty;
    for v_job in select id, portions_left, quality_score, relay_count, started_by, last_touched_by from public.cooking_jobs
      where shop_id = p_shop_id and recipe_key = v_req_recipe and stage = 'ready' and portions_left > 0
      order by completes_at asc for update loop
      exit when v_needed <= 0;
      v_take := least(v_needed, v_job.portions_left);
      v_needed := v_needed - v_take;
      v_quality_sum := v_quality_sum + v_job.quality_score * v_take;
      v_quality_cnt := v_quality_cnt + v_take;
      v_max_relay := greatest(v_max_relay, coalesce(v_job.relay_count, 0) + case when coalesce(v_job.last_touched_by, v_job.started_by) is distinct from v_uid then 1 else 0 end);
      update public.cooking_jobs set portions_left = portions_left - v_take, stage = case when portions_left - v_take <= 0 then 'served' else 'ready' end, updated_at = now() where id = v_job.id;
    end loop;
    if v_needed > 0 then raise exception 'Need % more ready portions of %', v_needed, v_req_recipe; end if;
  end loop;

  if v_quality_cnt > 0 then v_avg_q := least(5.0, v_quality_sum / v_quality_cnt); end if;
  if v_shop.combo_expires_at is not null and v_shop.combo_expires_at > now() then
    if v_shop.combo_meter >= 75 then v_combo_mult := 2.0; elsif v_shop.combo_meter >= 40 then v_combo_mult := 1.5; end if;
  end if;
  if v_max_relay >= 2 then v_relay_bonus_mult := 1.35; elsif v_max_relay = 1 then v_relay_bonus_mult := 1.18; end if;
  if v_member.role = 'runner' then v_role_mult := 1.12; end if;
  if v_fest.id is not null then v_fest_tip_mult := 1 + (v_fest.tip_bonus_pct / 100.0); v_fest_xp_mult := v_fest.xp_multiplier; end if;

  v_tip := round(v_order.bonus_tip * v_combo_mult * v_relay_bonus_mult * v_fest_tip_mult * v_role_mult * (0.7 + 0.1 * v_avg_q));
  v_total_payout := v_order.reward_rupees + v_tip;
  v_xp_gain := round((18 * v_plates + case when v_max_relay >= 1 then 12 * v_max_relay else 0 end + case when v_order.order_type = 'vip' then 60 when v_order.order_type = 'critic' then 45 when v_order.order_type = 'catering' then 50 else 0 end) * v_fest_xp_mult);
  v_season_gain := round(v_xp_gain + v_total_payout * 0.22 + case when v_order.is_rush then 25 else 0 end);
  v_new_streak := v_shop.rush_streak + 1;
  v_new_tier := private.compute_shop_tier(v_shop.heritage_xp + v_xp_gain);
  v_tiered_up := v_new_tier > v_shop.tier;

  update public.customer_orders set status = 'served', served_by = v_uid, served_at = now() where id = p_order_id;
  update public.shops set rupees = rupees + v_total_payout, total_revenue = total_revenue + v_total_payout, heritage_xp = heritage_xp + v_xp_gain, tier = v_new_tier,
    rating_sum = rating_sum + v_avg_q * case when v_order.order_type = 'critic' then 3 else 1 end,
    rating_count = rating_count + case when v_order.order_type = 'critic' then 3 else 1 end,
    plates_served = plates_served + v_plates, rush_streak = v_new_streak, best_rush_streak = greatest(best_rush_streak, v_new_streak),
    season_points = season_points + v_season_gain, updated_at = now() where id = p_shop_id;
  v_new_combo := private.bump_combo(p_shop_id, v_uid, 16 + case when v_max_relay >= 1 then 10 else 0 end);

  update public.shop_members set plates_served = plates_served + v_plates,
    orders_delivered = orders_delivered + case when v_order.order_type in ('takeaway', 'catering') then 1 else 0 end,
    chai_poured = chai_poured + case when exists (select 1 from jsonb_array_elements(v_order.items) e where e->>'recipe_key' = 'irani_chai') then 1 else 0 end,
    rupees_earned = rupees_earned + v_total_payout, last_seen_at = now() where shop_id = p_shop_id and player_id = v_uid;

  insert into public.shop_ledger (shop_id, actor_id, actor_name, event_type, amount_rupees, description)
  values (p_shop_id, v_uid, v_member.display_name, 'sale', v_total_payout,
    format('Served %s (%s) • %s★%s', v_order.customer_name, v_order.order_type, round(v_avg_q, 1), case when v_max_relay >= 1 then ' • Co-op Relay!' else '' end));

  perform private.notify_shop(p_shop_id, 'order_served', jsonb_build_object(
    'order_id', p_order_id, 'slot', v_order.table_slot, 'payout', v_total_payout, 'tip', v_tip,
    'rating', round(v_avg_q, 1), 'combo_mult', v_combo_mult, 'relay_count', v_max_relay,
    'actor', v_member.display_name, 'tiered_up', v_tiered_up, 'new_tier', v_new_tier
  ));
  return jsonb_build_object('payout', v_total_payout, 'tip', v_tip, 'rating', round(v_avg_q, 1), 'combo_meter', v_new_combo, 'combo_mult', v_combo_mult, 'relay_count', v_max_relay, 'xp_gain', v_xp_gain, 'tiered_up', v_tiered_up, 'new_tier', v_new_tier);
end;
$$;

-- Synchronized End-of-Rush Wave MVP Podium summary
create or replace function public.finalize_rush_wave(p_shop_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_shop public.shops;
  v_revenue bigint := 0;
  v_served integer := 0;
  v_expired integer := 0;
  v_grade text := 'B';
  v_podium jsonb;
  v_summary jsonb;
  v_window timestamptz;
begin
  if v_uid is null or not private.is_shop_member(p_shop_id) then raise exception 'Not authorized' using errcode = '42501'; end if;
  select * into v_shop from public.shops where id = p_shop_id for update;

  v_window := coalesce(v_shop.rush_started_at, now() - interval '3 minutes');

  select coalesce(sum(reward_rupees + bonus_tip), 0), count(*)::int
  into v_revenue, v_served
  from public.customer_orders
  where shop_id = p_shop_id and status = 'served' and served_at >= v_window;

  select count(*)::int into v_expired
  from public.customer_orders
  where shop_id = p_shop_id and status = 'expired' and expires_at >= v_window;

  v_grade := case
    when v_served >= 5 and v_expired = 0 then 'S'
    when v_served >= 3 then 'A'
    when v_served >= 1 then 'B'
    else 'C'
  end;

  select coalesce(jsonb_agg(row_to_json(m)), '[]'::jsonb) into v_podium
  from (
    select display_name, role, plates_served, handis_sealed, coals_fanned, rupees_earned
    from public.shop_members
    where shop_id = p_shop_id
    order by (plates_served * 2 + handis_sealed * 3 + coals_fanned) desc
    limit 4
  ) m;

  v_summary := jsonb_build_object(
    'wave', greatest(1, v_shop.active_rush_wave),
    'grade', v_grade,
    'revenue', v_revenue,
    'served', v_served,
    'expired', v_expired,
    'best_streak', v_shop.best_rush_streak,
    'podium', v_podium,
    'finished_at', now()
  );

  update public.shops
  set last_rush_summary = v_summary,
      active_rush_until = null,
      updated_at = now()
  where id = p_shop_id;

  perform private.notify_shop(p_shop_id, 'rush_finished', jsonb_build_object('summary', v_summary));
  return v_summary;
end;
$$;

revoke all on function public.finalize_rush_wave(uuid) from public, anon;
grant execute on function public.finalize_rush_wave(uuid) to authenticated;
