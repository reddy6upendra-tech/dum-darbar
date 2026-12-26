-- Dum Darbar v3: Same-Recipe Top-Up Refill, Clear Station RPC & Fairer Patience Pacing

-- Allow players to brew/top-up extra portions right onto a READY station of the same recipe
-- (Fixes: 1 tea cup left in samovar while customer wants 2!)
create or replace function public.start_cooking(p_shop_id uuid, p_station_slot smallint, p_recipe_key text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid()); v_shop public.shops; v_recipe public.catalog_recipes; v_member public.shop_members;
  v_max_slots integer; v_ing record; v_curr_qty numeric; v_fresh_avg numeric := 95;
  v_grinder_lvl integer; v_chiller_lvl integer; v_auto_parda integer; v_quality numeric;
  v_batch smallint; v_stage text; v_completes timestamptz := null; v_bhatti_lvl integer;
  v_samovar_lvl integer; v_cook_secs integer; v_is_rush boolean; v_fest public.festivals;
  v_job_id uuid; v_existing public.cooking_jobs; v_carry_portions smallint := 0;
begin
  if v_uid is null or not private.is_shop_member(p_shop_id) then raise exception 'Not authorized' using errcode = '42501'; end if;
  select * into v_shop from public.shops where id = p_shop_id for update;
  select * into v_member from public.shop_members where shop_id = p_shop_id and player_id = v_uid;
  select * into v_recipe from public.catalog_recipes where key = p_recipe_key;
  if v_recipe.key is null then raise exception 'Unknown recipe'; end if;
  if v_recipe.unlock_tier > v_shop.tier then raise exception 'Requires Tier % shop', v_recipe.unlock_tier; end if;
  select * into v_fest from private.active_festival();
  if v_recipe.festival_only is not null and (v_fest.bonus_recipe_key is distinct from v_recipe.key) then raise exception 'Festival dish only'; end if;
  v_max_slots := least(6, 1 + private.equip_level(p_shop_id, 'handi_slots'));
  if v_recipe.station_type = 'handi' and (p_station_slot < 0 or p_station_slot >= v_max_slots) then raise exception 'Handi slot not unlocked yet'; end if;

  -- Check existing job on this slot: allow topping up READY pots/samovars!
  select * into v_existing from public.cooking_jobs
  where shop_id = p_shop_id and station_slot = p_station_slot and stage not in ('served', 'burnt')
  limit 1 for update;

  if v_existing.id is not null then
    if v_existing.stage = 'ready' and v_existing.recipe_key = p_recipe_key then
      -- Instant top-up: carry leftover portions forward into the new batch!
      v_carry_portions := least(6, v_existing.portions_left);
      delete from public.cooking_jobs where id = v_existing.id;
    elsif v_existing.stage = 'ready' and v_existing.recipe_key <> p_recipe_key then
      raise exception 'Clear the leftover portions first to cook a different dish';
    else
      raise exception 'Station slot is already cooking';
    end if;
  end if;

  delete from public.cooking_jobs where shop_id = p_shop_id and station_slot = p_station_slot and stage = 'burnt';

  for v_ing in select key, (value)::numeric as req_qty from jsonb_each_text(v_recipe.ingredients) loop
    select qty into v_curr_qty from public.shop_inventory where shop_id = p_shop_id and item_key = v_ing.key for update;
    if coalesce(v_curr_qty, 0) < v_ing.req_qty then raise exception 'Not enough % (need %)', v_ing.key, v_ing.req_qty; end if;
  end loop;
  for v_ing in select key, (value)::numeric as req_qty from jsonb_each_text(v_recipe.ingredients) loop
    update public.shop_inventory set qty = qty - v_ing.req_qty, updated_at = now() where shop_id = p_shop_id and item_key = v_ing.key;
  end loop;

  v_grinder_lvl := private.equip_level(p_shop_id, 'spice_grinder');
  v_chiller_lvl := private.equip_level(p_shop_id, 'cold_chiller');
  v_auto_parda := private.equip_level(p_shop_id, 'auto_parda');
  v_bhatti_lvl := private.equip_level(p_shop_id, 'bhatti_heat');
  v_samovar_lvl := private.equip_level(p_shop_id, 'chai_samovar');
  v_is_rush := (v_shop.active_rush_until is not null and v_shop.active_rush_until > now());
  select coalesce(avg(freshness_pct), 95) into v_fresh_avg from public.shop_inventory where shop_id = p_shop_id;
  v_quality := least(5.0, 3.85 + 0.15 * v_grinder_lvl + 0.06 * v_chiller_lvl + (v_fresh_avg - 80) * 0.01);
  if v_member.role = 'prep_chef' then v_quality := least(5.0, v_quality + 0.15); end if;
  v_batch := v_carry_portions + v_recipe.portions + case when v_recipe.station_type = 'handi' then floor(v_auto_parda / 2.0)::smallint else 0 end;

  if v_recipe.station_type = 'handi' then
    v_stage := 'seal_needed';
  else
    -- Chai & Dessert top-up: brew quickly (even faster if carrying existing cups!)
    v_stage := 'dum';
    v_cook_secs := case when v_is_rush then v_recipe.rush_cook_seconds else v_recipe.base_cook_seconds end;
    if v_recipe.station_type = 'chai' then
      v_cook_secs := greatest(5, round(v_cook_secs * power(0.85, greatest(0, v_samovar_lvl - 1)))::int);
    else
      v_cook_secs := greatest(8, round(v_cook_secs * power(0.88, greatest(0, v_bhatti_lvl - 1)))::int);
    end if;
    v_completes := now() + make_interval(secs => v_cook_secs);
  end if;

  insert into public.cooking_jobs (
    shop_id, station_slot, recipe_key, batch_size, portions_left,
    quality_score, stage, started_by, last_touched_by, last_touched_name,
    started_at, completes_at, is_rush_batch
  ) values (
    p_shop_id, p_station_slot, p_recipe_key, v_batch, v_batch,
    round(v_quality, 2), v_stage, v_uid, v_uid, v_member.display_name,
    now(), v_completes, v_is_rush
  ) returning id into v_job_id;

  perform private.bump_combo(p_shop_id, v_uid, 8);
  perform private.notify_shop(p_shop_id, 'state_changed', jsonb_build_object(
    'reason', 'cooking_started', 'slot', p_station_slot, 'actor', v_member.display_name, 'recipe', v_recipe.short_name, 'top_up', v_carry_portions > 0
  ));
  return jsonb_build_object('job_id', v_job_id, 'stage', v_stage, 'batch_size', v_batch, 'carried', v_carry_portions, 'station_type', v_recipe.station_type);
end;
$$;

-- Allow clearing leftover/burnt station slot cleanly so players never get stuck
create or replace function public.clear_station(p_shop_id uuid, p_station_slot smallint)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := (select auth.uid()); v_deleted integer := 0;
begin
  if v_uid is null or not private.is_shop_member(p_shop_id) then raise exception 'Not authorized' using errcode = '42501'; end if;
  delete from public.cooking_jobs
  where shop_id = p_shop_id and station_slot = p_station_slot and stage in ('ready', 'burnt');
  get diagnostics v_deleted = row_count;
  if v_deleted > 0 then
    perform private.notify_shop(p_shop_id, 'state_changed', jsonb_build_object('reason', 'station_cleared', 'slot', p_station_slot));
  end if;
  return jsonb_build_object('cleared', v_deleted);
end;
$$;

revoke all on function public.clear_station(uuid, smallint) from public, anon;
grant execute on function public.clear_station(uuid, smallint) to authenticated;

-- Softer rating drop when players browse menus + more generous ambient patience (300s)
create or replace function public.sync_shop_state(p_shop_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid()); v_ready_count integer := 0; v_expired_count integer := 0;
  v_shop public.shops; v_fest public.festivals; v_waiting integer := 0; v_max_slots integer := 3;
begin
  if v_uid is null or not private.is_shop_member(p_shop_id) then raise exception 'Not authorized' using errcode = '42501'; end if;
  update public.shop_members set last_seen_at = now() where shop_id = p_shop_id and player_id = v_uid;
  update public.cooking_jobs set stage = 'ready', updated_at = now()
  where shop_id = p_shop_id and stage = 'dum' and completes_at is not null and completes_at <= now();
  get diagnostics v_ready_count = row_count;
  update public.cooking_jobs set stage = 'burnt', updated_at = now()
  where shop_id = p_shop_id and stage = 'ready' and is_rush_batch = true and overcook_at is not null and overcook_at <= now();
  update public.customer_orders set status = 'expired'
  where shop_id = p_shop_id and status = 'waiting' and expires_at <= now();
  get diagnostics v_expired_count = row_count;
  if v_expired_count > 0 then
    update public.shops
    set rush_streak = 0,
        rating_sum = greatest(rating_count * 3.0, rating_sum - 0.05 * v_expired_count),
        updated_at = now()
    where id = p_shop_id;
  end if;
  select * into v_shop from public.shops where id = p_shop_id;
  v_max_slots := least(6, 2 + private.equip_level(p_shop_id, 'dining_tables'));
  select count(*)::int into v_waiting from public.customer_orders where shop_id = p_shop_id and status = 'waiting';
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
