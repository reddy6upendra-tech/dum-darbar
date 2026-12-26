import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders, jsonResponse } from '../_shared/cors.ts';

const CUSTOMER_NAMES = [
  'Mirza', 'Zoya', 'Arjun', 'Rhea', 'Siddharth', 'Fatima', 'Rohan', 'Divya',
  'Imran', 'Tanvi', 'Karthik', 'Nadia', 'Akash', 'Sana', 'Varun', 'Aisha',
];
const MODS = ['Extra Spicy', 'Double Raita', 'No Onions', 'Zafrani Pinch', 'Extra Salan', 'Crispy Birista'];

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }
  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      return jsonResponse({ error: 'Unauthorized' }, 401);
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const token = authHeader.replace('Bearer ', '');
    const { data: { user } } = await userClient.auth.getUser(token);
    if (!user) return jsonResponse({ error: 'Invalid session' }, 401);

    const { shopId } = await req.json();
    const admin = createClient(supabaseUrl, serviceKey);

    const { data: member } = await admin
      .from('shop_members')
      .select('role')
      .eq('shop_id', shopId)
      .eq('player_id', user.id)
      .maybeSingle();

    if (!member) return jsonResponse({ error: 'Not a shop member' }, 403);

    const { data: shop } = await admin
      .from('shops')
      .select('id, tier, active_rush_until, active_rush_wave')
      .eq('id', shopId)
      .single();

    if (!shop) return jsonResponse({ error: 'Shop not found' }, 404);
    if (shop.active_rush_until && new Date(shop.active_rush_until) > new Date()) {
      return jsonResponse({ error: 'A Rush Wave is already sizzling!' }, 409);
    }

    const { data: equip } = await admin
      .from('shop_equipment')
      .select('equipment_key, level')
      .eq('shop_id', shopId);
    const lvlMap = new Map<string, number>();
    for (const e of equip ?? []) lvlMap.set(e.equipment_key, e.level);

    const fanoos = lvlMap.get('fanoos_lights') ?? 1;
    const dining = lvlMap.get('dining_tables') ?? 1;
    const dabba = lvlMap.get('dabba_counter') ?? 1;
    const scooter = lvlMap.get('scooter_fleet') ?? 1;

    const nowIso = new Date().toISOString();
    const { data: festival } = await admin
      .from('festivals')
      .select('*')
      .lte('starts_at', nowIso)
      .gte('ends_at', nowIso)
      .limit(1)
      .maybeSingle();

    const { data: recipes } = await admin
      .from('catalog_recipes')
      .select('*')
      .lte('unlock_tier', shop.tier);
    const availableRecipes = (recipes ?? []).filter(
      (r) => !r.festival_only || r.key === festival?.bonus_recipe_key
    );

    const rushEnds = new Date(Date.now() + 150_000).toISOString(); // 2.5-min exciting rush!
    await admin
      .from('shops')
      .update({
        active_rush_until: rushEnds,
        active_rush_wave: (shop.active_rush_wave ?? 0) + 1,
        updated_at: nowIso,
      })
      .eq('id', shopId);

    const { data: waiting } = await admin
      .from('customer_orders')
      .select('table_slot')
      .eq('shop_id', shopId)
      .eq('status', 'waiting');
    const usedSlots = new Set((waiting ?? []).map((w) => w.table_slot));
    const maxOrders = Math.min(6, 2 + dining);

    const newOrders = [];
    for (let slot = 0; slot < maxOrders; slot++) {
      if (usedSlots.has(slot)) continue;
      const isVip = slot === maxOrders - 1;
      const isCritic = !isVip && Math.random() < 0.25;
      const isTakeaway = !isVip && !isCritic && Math.random() < 0.35;
      const chosen = availableRecipes[Math.floor(Math.random() * availableRecipes.length)] ?? availableRecipes[0];
      const qty = isVip ? 2 : 1;
      const items = [{ recipe_key: chosen.key, qty, name: chosen.short_name }];
      let reward = chosen.base_price * qty;

      if (Math.random() < 0.5 && chosen.key !== 'irani_chai') {
        items.push({ recipe_key: 'irani_chai', qty: 1, name: 'Irani Chai' });
        reward += 85;
      }
      if (isTakeaway) reward = Math.round(reward * (1 + 0.12 * (dabba - 1) + 0.1 * (scooter - 1)));
      if (isVip) reward = Math.round(reward * 1.45);
      const tip = Math.round(reward * (0.2 + 0.08 * (fanoos - 1) + (festival ? festival.tip_bonus_pct / 100 : 0)));

      newOrders.push({
        shop_id: shopId,
        order_type: isVip ? 'vip' : isCritic ? 'critic' : isTakeaway ? 'takeaway' : 'dine_in',
        customer_archetype: isVip ? 'nizam_vip' : isCritic ? 'critic' : isTakeaway ? 'rider' : 'foodie',
        customer_name: isVip ? 'Nizam VIP' : CUSTOMER_NAMES[Math.floor(Math.random() * CUSTOMER_NAMES.length)],
        items,
        modifiers: [MODS[Math.floor(Math.random() * MODS.length)]],
        reward_rupees: reward,
        bonus_tip: tip,
        table_slot: slot,
        is_rush: true,
        expires_at: new Date(Date.now() + (125 + fanoos * 15) * 1000).toISOString(),
      });
    }

    if (newOrders.length > 0) {
      await admin.from('customer_orders').insert(newOrders);
    }

    return jsonResponse({ rushUntil: rushEnds, spawned: newOrders.length, festival: festival?.title ?? null });
  } catch (err) {
    return jsonResponse({ error: err instanceof Error ? err.message : 'Unexpected error' }, 500);
  }
});
