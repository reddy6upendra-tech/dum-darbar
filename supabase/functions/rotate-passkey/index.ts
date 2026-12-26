import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders, jsonResponse } from '../_shared/cors.ts';
import { generateSaltHex, hashPasskey } from '../_shared/crypto.ts';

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
    const shopId = String(body.shopId ?? '');
    const newPasskey = body.newPasskey !== undefined ? String(body.newPasskey).trim() : null;
    const inviteLocked = typeof body.inviteLocked === 'boolean' ? body.inviteLocked : null;

    const admin = createClient(supabaseUrl, serviceKey);
    const { data: shop } = await admin
      .from('shops')
      .select('id, owner_id')
      .eq('id', shopId)
      .maybeSingle();

    if (!shop || shop.owner_id !== user.id) {
      return jsonResponse({ error: 'Only the Head Chef (owner) can update shop security.' }, 403);
    }

    if (newPasskey !== null) {
      if (newPasskey.length < 4 || newPasskey.length > 32) {
        return jsonResponse({ error: 'Passkey must be 4–32 characters.' }, 400);
      }
      const salt = generateSaltHex(16);
      const hash = await hashPasskey(newPasskey, salt);
      const { error: secErr } = await admin.rpc('internal_set_shop_secret', {
        p_shop_id: shopId,
        p_salt: salt,
        p_hash: hash,
      });
      if (secErr) return jsonResponse({ error: 'Failed to update passkey' }, 500);
    }

    if (inviteLocked !== null) {
      await admin.from('shops').update({ invite_locked: inviteLocked }).eq('id', shopId);
    }

    return jsonResponse({ ok: true });
  } catch (err) {
    return jsonResponse({ error: err instanceof Error ? err.message : 'Unexpected error' }, 500);
  }
});
