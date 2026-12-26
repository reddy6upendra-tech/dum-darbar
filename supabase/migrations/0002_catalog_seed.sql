-- Dum Darbar: Game Balance Catalog Seeds & Seasonal Festivals

insert into public.catalog_ingredients (key, name, category, unit_price, bulk_qty, icon_key, unlock_tier, sort_order) values
  ('basmati',   'Aged Basmati Rice',   'grain',   18, 10, 'ing_basmati',   1, 1),
  ('chicken',   'Farm Chicken',        'protein', 28,  8, 'ing_chicken',   1, 2),
  ('paneer',    'Malai Paneer & Veg',  'protein', 24,  8, 'ing_paneer',    1, 3),
  ('mutton',    'Nizami Goat Mutton',  'protein', 52,  6, 'ing_mutton',    2, 4),
  ('curd',      'Hung Curd',           'dairy',   12, 10, 'ing_curd',      1, 5),
  ('birista',   'Golden Birista',      'spice',   15, 10, 'ing_birista',   1, 6),
  ('mint',      'Fresh Pudina',        'fresh',   10, 10, 'ing_mint',      1, 7),
  ('mirchi',    'Guntur Mirchi',       'fresh',   12, 10, 'ing_mirchi',    1, 8),
  ('dough',     'Parda Wheat Dough',   'grain',    8, 12, 'ing_dough',     1, 9),
  ('saffron',   'Kashmiri Kesar',      'spice',   45,  5, 'ing_saffron',   1, 10),
  ('ghee',      'Pure Cow Ghee',       'dairy',   32,  6, 'ing_ghee',      1, 11),
  ('masala',    'Shahi Garam Masala',  'spice',   22,  8, 'ing_masala',    1, 12),
  ('charcoal',  'Tamarind Charcoal',   'fuel',    10, 12, 'ing_charcoal',  1, 13),
  ('chai_mix',  'Irani Tea & Milk',    'chai',    14, 10, 'ing_chai',      2, 14),
  ('osmania',   'Osmania Biscuits',    'chai',    16, 10, 'ing_osmania',   2, 15),
  ('bread_mix', 'Double Roti & Khoya', 'dairy',   24,  8, 'ing_bread',     3, 16),
  ('wheat',     'Cracked Haleem Wheat','grain',   20,  8, 'ing_wheat',     2, 17)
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
    'chicken_dum',
    'Chicken Kacchi Dum Biryani',
    'Chicken Dum',
    'handi',
    '{"basmati":2,"chicken":2,"curd":1,"birista":1,"mint":1,"dough":1,"charcoal":1}'::jsonb,
    75, 28, 4, 180, 22, 1, null, 'dish_chicken_dum', 1
  ),
  (
    'veg_zafrani',
    'Hyderabadi Veg Zafrani',
    'Veg Zafrani',
    'handi',
    '{"basmati":2,"paneer":2,"curd":1,"saffron":1,"mint":1,"dough":1,"charcoal":1}'::jsonb,
    65, 24, 4, 155, 20, 1, null, 'dish_veg_zafrani', 2
  ),
  (
    'mutton_nizami',
    'Mutton Nizami Dum Biryani',
    'Mutton Dum',
    'handi',
    '{"basmati":3,"mutton":2,"ghee":1,"saffron":1,"birista":2,"masala":1,"dough":1,"charcoal":2}'::jsonb,
    110, 38, 5, 290, 38, 2, null, 'dish_mutton_dum', 3
  ),
  (
    'irani_chai',
    'Irani Dum Chai & Osmania',
    'Irani Chai',
    'chai',
    '{"chai_mix":1,"osmania":1}'::jsonb,
    25, 12, 3, 85, 10, 1, null, 'dish_irani_chai', 4
  ),
  (
    'double_ka_meetha',
    'Shahi Double ka Meetha',
    'Double Meetha',
    'dessert',
    '{"bread_mix":2,"saffron":1,"ghee":1}'::jsonb,
    45, 18, 3, 145, 24, 2, null, 'dish_double_meetha', 5
  ),
  (
    'royal_haleem',
    'Bhatti Pista Haleem',
    'Royal Haleem',
    'handi',
    '{"wheat":2,"mutton":2,"ghee":2,"masala":1,"birista":1,"charcoal":2}'::jsonb,
    95, 34, 4, 340, 48, 2, 'ramzan', 'dish_haleem', 6
  )
on conflict (key) do update set
  name = excluded.name,
  ingredients = excluded.ingredients,
  base_cook_seconds = excluded.base_cook_seconds,
  rush_cook_seconds = excluded.rush_cook_seconds,
  portions = excluded.portions,
  base_price = excluded.base_price,
  unlock_tier = excluded.unlock_tier,
  festival_only = excluded.festival_only;

insert into public.catalog_equipment (
  key, sector_key, name, description, max_level, base_cost, cost_multiplier,
  heritage_per_level, effect_label, icon_key, sort_order
) values
  ('bhatti_heat',    'kitchen',  'Clay & Brass Bhatti',    'Upgrades coal embers for faster dum sealing and cooking speed.', 5, 450, 1.75, 95,  '-12% cook time / lvl',     'eq_bhatti',   1),
  ('handi_slots',    'kitchen',  'Extra Copper Deg Slot',  'Adds another active handi burner on the bhatti line (up to 6).',  4, 650, 1.90, 140, '+1 handi slot / lvl',      'eq_handi',    2),
  ('spice_grinder',  'kitchen',  'Stone Masala Grinder',   'Finer aroma increases every dish Taste Rating & tip bonus.',      5, 400, 1.65, 85,  '+0.15 Taste Star / lvl',   'eq_grinder',  3),
  ('auto_parda',     'kitchen',  'Auto-Parda Ring Press',  'Speeds up wheat-dough sealing and raises batch bonus portions.',  4, 700, 1.80, 120, '+1 extra portion / 2 lvls','eq_parda',    4),

  ('pantry_rack',    'pantry',   'Brass Spice Vault',      'Expands storage capacity for every grain, spice & protein.',      5, 380, 1.65, 80,  '+25 storage cap / lvl',    'eq_pantry',   5),
  ('cold_chiller',   'pantry',   'Marinate Cold Chiller',  'Keeps meat & curd peak fresh for higher Taste Star scores.',      5, 520, 1.75, 95,  '+6% freshness bonus / lvl','eq_chiller',  6),
  ('broker_deal',    'pantry',   'Begum Bazaar Contract',  'Bulk wholesale discounts when restocking ingredients.',           5, 600, 1.85, 110, '-7% restock cost / lvl',   'eq_broker',   7),

  ('dining_tables',  'dining',   'Teak Courtyard Booths',  'Seats more simultaneous dine-in guests and boosts orders.',       5, 500, 1.75, 115, '+1 guest slot / lvl',      'eq_table',    8),
  ('fanoos_lights',  'dining',   'Fanoos Chandeliers',     'Warm Nizami ambience raises customer patience & tips.',           5, 460, 1.70, 130, '+10% tips & patience / lvl','eq_lantern', 9),
  ('chai_samovar',   'dining',   'Irani Chai Samovar',     'Brews silky Irani Dum Chai & Osmania biscuits faster.',           5, 420, 1.65, 100, '-15% chai brew time / lvl','eq_samovar',  10),

  ('dabba_counter',  'delivery', 'Thermal Brass Dabbas',   'Insulated packing speeds takeaway and bulk catering payouts.',    5, 540, 1.75, 110, '+12% takeaway pay / lvl',  'eq_dabba',    11),
  ('scooter_fleet',  'delivery', 'Bazaar Scooter Fleet',   'Unlocks express delivery riders for higher-value VIP orders.',    4, 780, 1.90, 155, '+15% delivery reward / lvl','eq_scooter', 12),

  ('farm_planters',  'farm',     'Heritage Herb Terrace',  'Unlocks extra herb planters and speeds up crop growth.',          5, 360, 1.65, 90,  '+1 plot & -10% grow / lvl','eq_farm',     13),
  ('irrigation',     'farm',     'Deccan Copper Drip',     'Boosts harvest yield on every fresh herb & saffron batch.',       4, 480, 1.75, 95,  '+1 crop yield / lvl',      'eq_drip',     14)
on conflict (key) do update set
  name = excluded.name,
  base_cost = excluded.base_cost,
  heritage_per_level = excluded.heritage_per_level,
  effect_label = excluded.effect_label;

insert into public.catalog_crops (key, name, ingredient_key, grow_seconds, yield_qty, plant_cost, unlock_tier, icon_key) values
  ('pudina',   'Fresh Pudina',   'mint',     90,  4, 0,  1, 'crop_mint'),
  ('mirchi',   'Guntur Mirchi',  'mirchi',   120, 4, 5,  1, 'crop_mirchi'),
  ('onion',    'Birista Onions', 'birista',  150, 3, 12, 1, 'crop_onion'),
  ('kesar',    'Terrace Kesar',  'saffron',  240, 2, 28, 2, 'crop_saffron')
on conflict (key) do update set
  name = excluded.name,
  grow_seconds = excluded.grow_seconds,
  yield_qty = excluded.yield_qty;

insert into public.festivals (
  slug, title, subtitle, theme_key, demand_multiplier, tip_bonus_pct, xp_multiplier,
  bonus_recipe_key, starts_at, ends_at
) values
  (
    'ramzan-night-market',
    'Ramzan Iftar Night Market',
    'Lanterns glow over Charminar! 1.6x demand, +30% tips & Royal Haleem unlocked.',
    'ramzan', 1.60, 30, 1.40, 'royal_haleem',
    now() - interval '2 days',
    now() + interval '18 days'
  ),
  (
    'monsoon-chai-season',
    'Monsoon Chai & Dum Week',
    'Steaming Irani Chai pairings pay double tips in gentle Deccan rain.',
    'monsoon', 1.35, 25, 1.25, 'irani_chai',
    now() + interval '19 days',
    now() + interval '35 days'
  )
on conflict (slug) do update set
  starts_at = excluded.starts_at,
  ends_at = excluded.ends_at;
