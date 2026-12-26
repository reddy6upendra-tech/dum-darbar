import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders, jsonResponse } from '../_shared/cors.ts';
import { constantTimeEqualHex, hashPasskey } from '../_shared/crypto.ts';

const MAX_FAILED = 5;
const LOCK_MINUTES = 5;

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
    const rawCode = String(body.shopCode ?? '').trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
    const shopCode = rawCode.length === 6 && !rawCode.includes('-')
      ? `${rawCode.slice(0, 4)}-${rawCode.slice(4)}`
      : rawCode;
    const passkey = String(body.passkey ?? '').trim();
    const displayName = String(body.displayName ?? '').trim().slice(0, 24);
    const avatarVariant = Math.min(5, Math.max(1, Number(body.avatarVariant ?? 2)));

    if (!/^[A-Z0-9]{4}-[A-Z0-9]{2}$/.test(shopCode)) {
      return jsonResponse({ error: 'Enter a valid 6-character shop code (e.g. CHAR-7K).' }, 400);
    }
    if (displayName.length < 2) {
      return jsonResponse({ error: 'Display name must be at least 2 characters.' }, 400);
    }

    const admin = createClient(supabaseUrl, serviceKey);

    const { data: shop } = await admin
      .from('shops')
      .select('id, shop_code, name, invite_locked')
      .eq('shop_code', shopCode)
      .maybeSingle();

    if (!shop) {
      return jsonResponse({ error: 'Shop not found. Check the invite code.' }, 404);
    }

    // Check if already a member (seamless return without needing passkey again!)
    const { data: existingMember } = await admin
      .from('shop_members')
      .select('player_id, role')
      .eq('shop_id', shop.id)
      .eq('player_id', user.id)
      .maybeSingle();

    if (existingMember) {
      await admin
        .from('shop_members')
        .update({ display_name: displayName, avatar_variant: avatarVariant, last_seen_at: new Date().toISOString() })
        .eq('shop_id', shop.id)
        .eq('player_id', user.id);
      return jsonResponse({ shop, alreadyMember: true });
    }

    if (shop.invite_locked) {
      return jsonResponse({ error: 'This shop has temporarily paused new invites.' }, 403);
    }

    if (passkey.length < 4) {
      return jsonResponse({ error: 'Please enter the shop passkey.' }, 400);
    }

    const { data: secretRows, error: secErr } = await admin.rpc('internal_get_shop_secret', { p_shop_id: shop.id });
    const secret = Array.isArray(secretRows) ? secretRows[0] : null;
    if (secErr || !secret) {
      return jsonResponse({ error: 'Shop security record missing.' }, 500);
    }

    if (secret.locked_until && new Date(secret.locked_until) > new Date()) {
      const waitSecs = Math.ceil((new Date(secret.locked_until).getTime() - Date.now()) / 1000);
      return jsonResponse({ error: `Too many wrong attempts. Try again in ${waitSecs}s.` }, 429);
    }

    const computed = await hashPasskey(passkey, secret.passkey_salt);
    const valid = constantTimeEqualHex(computed, secret.passkey_hash);

    if (!valid) {
      const nextFails = (secret.failed_attempts ?? 0) + 1;
      const shouldLock = nextFails >= MAX_FAILED;
      await admin.rpc('internal_update_shop_secret_attempts', {
        p_shop_id: shop.id,
        p_failed_attempts: shouldLock ? 0 : nextFails,
        p_locked_until: shouldLock ? new Date(Date.now() + LOCK_MINUTES * 60_000).toISOString() : null,
      });

      const remaining = Math.max(0, MAX_FAILED - nextFails);
      return jsonResponse(
        {
          error: shouldLock
            ? `Passkey locked for ${LOCK_MINUTES} minutes after too many wrong tries.`
            : `Wrong passkey. ${remaining} attempt${remaining === 1 ? '' : 's'} left before cooldown.`,
        },
        403
      );
    }

    // Valid passkey — reset lockout counter and add friend to crew
    await admin.rpc('internal_update_shop_secret_attempts', {
      p_shop_id: shop.id,
      p_failed_attempts: 0,
      p_locked_until: null,
    });

    await admin.from('players').upsert({
      id: user.id,
      display_name: displayName,
      avatar_variant: avatarVariant,
      last_shop_id: shop.id,
      updated_at: new Date().toISOString(),
    });

    await admin.from('shop_members').insert({
      shop_id: shop.id,
      player_id: user.id,
      display_name: displayName,
      avatar_variant: avatarVariant,
      role: 'prep_chef',
    });

    await admin.from('shop_ledger').insert({
      shop_id: shop.id,
      actor_id: user.id,
      actor_name: displayName,
      event_type: 'crew_joined',
      amount_rupees: 0,
      description: `${displayName} joined the kitchen crew!`,
    });

    return jsonResponse({ shop, alreadyMember: false }, 200);
  } catch (err) {
    return jsonResponse({ error: err instanceof Error ? err.message : 'Unexpected error' }, 500);
  }
});
