import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders, jsonResponse } from '../_shared/cors.ts';
import { generateSaltHex, generateShopCode, hashPasskey } from '../_shared/crypto.ts';

const VALID_EMBLEMS = new Set(['handi', 'charminar', 'teapot', 'crown', 'peacock', 'crescent']);

const STARTER_INVENTORY: Array<[string, number]> = [
  ['basmati', 16],
  ['chicken', 12],
  ['paneer', 12],
  ['mutton', 6],
  ['curd', 12],
  ['birista', 12],
  ['mint', 12],
  ['mirchi', 10],
  ['dough', 14],
  ['saffron', 6],
  ['ghee', 8],
  ['masala', 10],
  ['charcoal', 14],
  ['chai_mix', 10],
  ['osmania', 10],
  ['bread_mix', 6],
  ['wheat', 6],
];

const STARTER_EQUIPMENT: Array<[string, string]> = [
  ['bhatti_heat', 'kitchen'],
  ['handi_slots', 'kitchen'],
  ['spice_grinder', 'kitchen'],
  ['auto_parda', 'kitchen'],
  ['pantry_rack', 'pantry'],
  ['cold_chiller', 'pantry'],
  ['broker_deal', 'pantry'],
  ['dining_tables', 'dining'],
  ['fanoos_lights', 'dining'],
  ['chai_samovar', 'dining'],
  ['dabba_counter', 'delivery'],
  ['scooter_fleet', 'delivery'],
  ['farm_planters', 'farm'],
  ['irrigation', 'farm'],
];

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
      return jsonResponse({ error: 'Missing authentication token' }, 401);
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const token = authHeader.replace('Bearer ', '');
    const { data: { user }, error: authError } = await userClient.auth.getUser(token);
    if (authError || !user) {
      return jsonResponse({ error: 'Invalid session' }, 401);
    }

    const body = await req.json();
    const name = String(body.name ?? '').trim();
    const tagline = String(body.tagline ?? 'Fresh Kacchi Dum, Sealed with Love').trim().slice(0, 72);
    const passkey = String(body.passkey ?? '').trim();
    const displayName = String(body.displayName ?? '').trim().slice(0, 24);
    const avatarVariant = Math.min(5, Math.max(1, Number(body.avatarVariant ?? 1)));
    const emblem = VALID_EMBLEMS.has(body.emblem) ? String(body.emblem) : 'handi';

    if (name.length < 3 || name.length > 36) {
      return jsonResponse({ error: 'Shop name must be 3–36 characters.' }, 400);
    }
    if (passkey.length < 4 || passkey.length > 32) {
      return jsonResponse({ error: 'Shop passkey must be 4–32 characters.' }, 400);
    }
    if (displayName.length < 2) {
      return jsonResponse({ error: 'Display name must be at least 2 characters.' }, 400);
    }

    const admin = createClient(supabaseUrl, serviceKey);

    // Ensure unique shop code
    let shopCode = '';
    for (let attempt = 0; attempt < 8; attempt++) {
      const candidate = generateShopCode(name);
      const { data: existing } = await admin
        .from('shops')
        .select('id')
        .eq('shop_code', candidate)
        .maybeSingle();
      if (!existing) {
        shopCode = candidate;
        break;
      }
    }
    if (!shopCode) {
      return jsonResponse({ error: 'Could not allocate unique shop code. Try again.' }, 500);
    }

    const salt = generateSaltHex(16);
    const hash = await hashPasskey(passkey, salt);

    await admin.from('players').upsert({
      id: user.id,
      display_name: displayName,
      avatar_variant: avatarVariant,
      updated_at: new Date().toISOString(),
    });

    const { data: shop, error: shopErr } = await admin
      .from('shops')
      .insert({
        shop_code: shopCode,
        name,
        tagline,
        emblem,
        owner_id: user.id,
        rupees: 1500,
      })
      .select('id, shop_code, name, tagline, emblem, tier')
      .single();

    if (shopErr || !shop) {
      return jsonResponse({ error: shopErr?.message ?? 'Failed to create shop' }, 500);
    }

    // Store salted PBKDF2 passkey hash in private schema
    const { error: secretErr } = await admin.rpc('internal_set_shop_secret', {
      p_shop_id: shop.id,
      p_salt: salt,
      p_hash: hash,
    });

    if (secretErr) {
      // Roll back shop if secret insert failed
      await admin.from('shops').delete().eq('id', shop.id);
      return jsonResponse({ error: 'Failed to secure shop passkey' }, 500);
    }

    await admin.from('shop_members').insert({
      shop_id: shop.id,
      player_id: user.id,
      display_name: displayName,
      avatar_variant: avatarVariant,
      role: 'owner',
    });

    await admin.from('players').update({ last_shop_id: shop.id }).eq('id', user.id);

    await admin.from('shop_sectors').insert(
      ['kitchen', 'pantry', 'dining', 'delivery', 'farm'].map((sector_key) => ({
        shop_id: shop.id,
        sector_key,
        level: 1,
      }))
    );

    await admin.from('shop_equipment').insert(
      STARTER_EQUIPMENT.map(([equipment_key, sector_key]) => ({
        shop_id: shop.id,
        sector_key,
        equipment_key,
        slot_index: 0,
        level: 1,
      }))
    );

    await admin.from('shop_inventory').insert(
      STARTER_INVENTORY.map(([item_key, qty]) => ({
        shop_id: shop.id,
        item_key,
        qty,
        capacity: 40,
        freshness_pct: 100,
      }))
    );

    await admin.from('farm_plots').insert(
      Array.from({ length: 6 }, (_, plot_index) => ({
        shop_id: shop.id,
        plot_index,
        crop_key: plot_index === 0 ? 'pudina' : null,
        planted_by: plot_index === 0 ? user.id : null,
        planted_at: plot_index === 0 ? new Date().toISOString() : null,
        completes_at: plot_index === 0 ? new Date(Date.now() + 90_000).toISOString() : null,
      }))
    );

    // Seed two welcoming starter customer orders
    await admin.from('customer_orders').insert([
      {
        shop_id: shop.id,
        order_type: 'dine_in',
        customer_archetype: 'regular',
        customer_name: 'Farhan',
        items: [{ recipe_key: 'chicken_dum', qty: 1, name: 'Chicken Dum' }],
        modifiers: ['Extra Lemon'],
        reward_rupees: 180,
        bonus_tip: 35,
        table_slot: 0,
        expires_at: new Date(Date.now() + 260_000).toISOString(),
      },
      {
        shop_id: shop.id,
        order_type: 'dine_in',
        customer_archetype: 'foodie',
        customer_name: 'Ananya',
        items: [
          { recipe_key: 'veg_zafrani', qty: 1, name: 'Veg Zafrani' },
          { recipe_key: 'irani_chai', qty: 1, name: 'Irani Chai' },
        ],
        modifiers: ['Zafrani Pinch'],
        reward_rupees: 240,
        bonus_tip: 48,
        table_slot: 1,
        expires_at: new Date(Date.now() + 300_000).toISOString(),
      },
    ]);

    await admin.from('task_board').insert([
      {
        shop_id: shop.id,
        task_type: 'cook',
        note: 'Seal a Chicken Dum handi & fan coals!',
        priority: 3,
        created_by: user.id,
      },
      {
        shop_id: shop.id,
        task_type: 'chai',
        note: 'Brew Irani Chai for Ananya',
        priority: 2,
        created_by: user.id,
      },
    ]);

    await admin.from('shop_ledger').insert({
      shop_id: shop.id,
      actor_id: user.id,
      actor_name: displayName,
      event_type: 'opening',
      amount_rupees: 1500,
      description: 'Opening seed treasury for your Old City biryani cart!',
    });

    return jsonResponse({ shop }, 201);
  } catch (err) {
    return jsonResponse({ error: err instanceof Error ? err.message : 'Unexpected error' }, 500);
  }
});
