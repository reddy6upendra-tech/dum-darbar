import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders, jsonResponse } from '../_shared/cors.ts';
import { generateSaltHex, generateShopCode, hashPasskey } from '../_shared/crypto.ts';

const VALID_EMBLEMS = new Set(['handi', 'charminar', 'teapot', 'crown', 'peacock', 'crescent']);

const BRANCH_RULES: Record<number, { minTier: number; fee: number; defaultCity: string }> = {
  1: { minTier: 5, fee: 15000, defaultCity: 'Banjara Hills' },
  2: { minTier: 7, fee: 30000, defaultCity: 'Jubilee Hills' },
  3: { minTier: 9, fee: 60000, defaultCity: 'Hitec City' },
};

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
  ['stone_spices', 6],
  ['peanut_sesame', 6],
  ['apricot', 6],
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
    const isQuickStart = body.mode === 'quick_start';
    const parentShopId = typeof body.parentShopId === 'string' && body.parentShopId ? body.parentShopId : null;
    const branchSlot = parentShopId ? Number(body.branchSlot ?? 1) : null;
    const branchCity = parentShopId ? String(body.branchCity ?? BRANCH_RULES[branchSlot ?? 1]?.defaultCity ?? 'Banjara Hills').trim().slice(0, 32) : null;

    const rawName = String(body.name ?? '').trim();
    const name = isQuickStart ? `Kitchen ${Math.floor(100 + Math.random() * 900)}` : rawName;
    const tagline = String(body.tagline ?? 'Fresh Kacchi Dum, Sealed with Love').trim().slice(0, 72);
    const passkey = isQuickStart
      ? `qs-${crypto.randomUUID().slice(0, 12)}`
      : String(body.passkey ?? '').trim();
    const displayName = isQuickStart
      ? (String(body.displayName ?? '').trim().slice(0, 24) || 'Chef')
      : String(body.displayName ?? '').trim().slice(0, 24);
    const avatarVariant = Math.min(5, Math.max(1, Number(body.avatarVariant ?? 1)));
    const emblem = VALID_EMBLEMS.has(body.emblem) ? String(body.emblem) : 'handi';

    if (name.length < 3 || name.length > 36) {
      return jsonResponse({ error: 'Shop name must be 3–36 characters.' }, 400);
    }
    if (!isQuickStart && (passkey.length < 4 || passkey.length > 32)) {
      return jsonResponse({ error: 'Shop passkey must be 4–32 characters.' }, 400);
    }
    if (displayName.length < 2) {
      return jsonResponse({ error: 'Display name must be at least 2 characters.' }, 400);
    }

    const admin = createClient(supabaseUrl, serviceKey);

    // If opening an adjacent Sister Restaurant, validate parent ownership, tier & atomic founding fee!
    let deductedFee = 0;
    if (parentShopId) {
      const rule = branchSlot ? BRANCH_RULES[branchSlot] : undefined;
      if (!rule || !branchSlot) {
        return jsonResponse({ error: 'Invalid branch plot slot (1–3).' }, 400);
      }

      const { data: parentShop } = await admin
        .from('shops')
        .select('id, owner_id, tier, rupees, name')
        .eq('id', parentShopId)
        .maybeSingle();

      if (!parentShop || parentShop.owner_id !== user.id) {
        return jsonResponse({ error: 'Only the Head Chef of the parent shop can open a sister restaurant.' }, 403);
      }
      if (parentShop.tier < rule.minTier) {
        return jsonResponse({ error: `Reach Tier ${rule.minTier} to unlock Branch Plot #${branchSlot}.` }, 400);
      }

      const { data: existingBranch } = await admin
        .from('shops')
        .select('id')
        .eq('parent_shop_id', parentShopId)
        .eq('branch_slot', branchSlot)
        .maybeSingle();
      if (existingBranch) {
        return jsonResponse({ error: `Branch Plot #${branchSlot} already has a restaurant.` }, 409);
      }

      const { data: okDeduct } = await admin.rpc('internal_deduct_shop_rupees', {
        p_shop_id: parentShopId,
        p_amount: rule.fee,
        p_description: `Founded sister restaurant "${name}" in ${branchCity}`,
      });
      if (!okDeduct) {
        return jsonResponse({ error: `Need ₹${rule.fee.toLocaleString('en-IN')} in parent treasury to open this branch.` }, 400);
      }
      deductedFee = rule.fee;
    }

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
      if (parentShopId && deductedFee > 0) {
        await admin.rpc('internal_deduct_shop_rupees', { p_shop_id: parentShopId, p_amount: -deductedFee, p_description: 'Refund: shop code allocation failed' });
      }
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
        rupees: parentShopId ? 2500 : 1500,
        is_quick_start: isQuickStart,
        parent_shop_id: parentShopId,
        branch_slot: branchSlot,
        branch_city: branchCity,
        handover_status: parentShopId ? 'owner_run' : 'none',
      })
      .select('id, shop_code, name, tagline, emblem, tier, is_quick_start, parent_shop_id, branch_slot, branch_city')
      .single();

    if (shopErr || !shop) {
      if (parentShopId && deductedFee > 0) {
        await admin.rpc('internal_deduct_shop_rupees', { p_shop_id: parentShopId, p_amount: -deductedFee, p_description: 'Refund: branch creation failed' });
      }
      return jsonResponse({ error: shopErr?.message ?? 'Failed to create shop' }, 500);
    }

    const { error: secretErr } = await admin.rpc('internal_set_shop_secret', {
      p_shop_id: shop.id,
      p_salt: salt,
      p_hash: hash,
    });

    if (secretErr) {
      await admin.from('shops').delete().eq('id', shop.id);
      if (parentShopId && deductedFee > 0) {
        await admin.rpc('internal_deduct_shop_rupees', { p_shop_id: parentShopId, p_amount: -deductedFee, p_description: 'Refund: secret setup failed' });
      }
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

    // 10-second FIRST WIN: seed 1 Chicken Dum handi already 80% steamed (~8s left!)
    const nowMs = Date.now();
    await admin.from('cooking_jobs').insert({
      shop_id: shop.id,
      station_slot: 0,
      recipe_key: 'chicken_dum',
      batch_size: 4,
      portions_left: 4,
      quality_score: 4.7,
      stage: 'dum',
      started_by: user.id,
      sealed_by: user.id,
      last_touched_by: user.id,
      last_touched_name: displayName,
      started_at: new Date(nowMs - 40_000).toISOString(),
      completes_at: new Date(nowMs + 8_000).toISOString(),
      fan_count: 1,
    });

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
        expires_at: new Date(nowMs + 300_000).toISOString(),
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
        expires_at: new Date(nowMs + 340_000).toISOString(),
      },
    ]);

    await admin.from('task_board').insert([
      {
        shop_id: shop.id,
        task_type: 'serve',
        note: 'Handi #1 is almost done — serve Farhan in 1 tap!',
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
      amount_rupees: parentShopId ? 2500 : 1500,
      description: parentShopId
        ? `Grand opening seed treasury for ${branchCity} sister branch!`
        : 'Opening seed treasury for your Old City biryani cart!',
    });

    return jsonResponse({ shop }, 201);
  } catch (err) {
    return jsonResponse({ error: err instanceof Error ? err.message : 'Unexpected error' }, 500);
  }
});
