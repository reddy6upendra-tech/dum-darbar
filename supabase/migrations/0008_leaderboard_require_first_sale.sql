-- Only show shops on public.shop_leaderboard once they serve at least 1 plate
-- and earn revenue > 0 (while keeping "test" permanently excluded).
-- Unqualified shops remain intact and playable in public.shops and appear automatically
-- as soon as their first paid order is served.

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

  if lower(btrim(NEW.name)) = 'test'
     or coalesce(NEW.plates_served, 0) < 1
     or coalesce(NEW.total_revenue, 0) <= 0 then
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

-- Defense-in-depth at the RLS read layer across all tabs & API reads
drop policy if exists "public read shop_leaderboard" on public.shop_leaderboard;
create policy "public read shop_leaderboard"
  on public.shop_leaderboard for select to anon, authenticated
  using (
    lower(btrim(name)) <> 'test'
    and plates_served >= 1
    and total_revenue > 0
  );

-- Remove existing unqualified shops from the leaderboard immediately (keeps public.shops intact)
delete from public.shop_leaderboard
where lower(btrim(name)) = 'test'
   or plates_served < 1
   or total_revenue <= 0;
