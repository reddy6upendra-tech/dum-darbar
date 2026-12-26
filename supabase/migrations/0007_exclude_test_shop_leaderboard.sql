-- Exclude the reserved "test" shop (case-insensitive, trimmed) from public.shop_leaderboard
-- while keeping it fully playable in public.shops for ongoing QA and future updates.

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

  if lower(btrim(NEW.name)) = 'test' then
    delete from public.shop_leaderboard
    where shop_id = v_shop_id;
    return NEW;
  end if;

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

-- Defense-in-depth: also hide any row named "test" at the RLS read layer
drop policy if exists "public read shop_leaderboard" on public.shop_leaderboard;
create policy "public read shop_leaderboard"
  on public.shop_leaderboard for select to anon, authenticated
  using (lower(btrim(name)) <> 'test');

-- Remove any existing "test" shop entry immediately (keeps public.shops intact)
delete from public.shop_leaderboard
where lower(btrim(name)) = 'test';
