import { create } from 'zustand';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase, extractEdgeError } from '../lib/supabase';
import { audioEngine } from '../audio/AudioEngine';
import type {
  CatalogCrop,
  CatalogEquipment,
  CatalogIngredient,
  CatalogRecipe,
  CookingJob,
  CustomerOrder,
  FarmPlot,
  Festival,
  FloatingToast,
  LedgerEntry,
  PresenceChef,
  RushSummary,
  SectorKey,
  Shop,
  ShopEquipment,
  ShopInventoryItem,
  ShopMember,
  ShopRole,
  TaskItem,
} from '../lib/types';

export interface EngineEvent {
  type: 'fan_burst' | 'parda_sealed' | 'dum_reveal' | 'order_served' | 'tier_up' | 'upgrade' | 'coin_pop' | 'emote';
  slot?: number;
  amount?: number;
  text?: string;
  playerId?: string;
  timestamp: number;
}

interface ShopState {
  shopId: string | null;
  shop: Shop | null;
  members: ShopMember[];
  equipment: ShopEquipment[];
  inventory: ShopInventoryItem[];
  jobs: CookingJob[];
  plots: FarmPlot[];
  orders: CustomerOrder[];
  tasks: TaskItem[];
  ledger: LedgerEntry[];
  festival: Festival | null;

  catalogIngredients: CatalogIngredient[];
  catalogRecipes: CatalogRecipe[];
  catalogEquipment: CatalogEquipment[];
  catalogCrops: CatalogCrop[];

  onlineChefs: PresenceChef[];
  connectionState: 'connecting' | 'live' | 'offline';
  loading: boolean;
  error: string | null;
  toasts: FloatingToast[];
  lastEngineEvent: EngineEvent | null;
  tierUpBanner: number | null;
  rushSummaryModal: RushSummary | null;
  activeSector: SectorKey;

  channel: RealtimeChannel | null;
  pollTimer: number | null;
  chotuTimer: number | null;

  loadCatalogs: () => Promise<void>;
  loadShop: (shopId: string, myPlayer: { id: string; displayName: string; avatarVariant: number }) => Promise<boolean>;
  refreshShopData: () => Promise<void>;
  leaveShop: () => void;
  setActiveSector: (sector: SectorKey) => void;
  dismissTierUp: () => void;
  dismissRushSummary: () => void;
  finalizeRushWave: () => Promise<void>;
  pushToast: (message: string, tone?: FloatingToast['tone']) => void;
  dismissToast: (id: string) => void;

  // Realtime crew helpers
  broadcastMove: (gx: number, gy: number, sector?: SectorKey, carrying?: string | null, claimSlot?: number | null) => void;
  broadcastEmote: (label: string) => void;

  // Game actions (all server-authoritative RPCs)
  startCooking: (slot: number, recipeKey: string) => Promise<boolean>;
  clearStation: (slot: number) => Promise<boolean>;
  sealHandi: (jobId: string, slot: number) => Promise<boolean>;
  fanCoals: (jobId: string, slot: number) => Promise<boolean>;
  addSaffron: (jobId: string) => Promise<boolean>;
  serveOrder: (orderId: string, tableSlot: number) => Promise<boolean>;
  buyInventory: (itemKey: string, packs?: number) => Promise<boolean>;
  upgradeEquipment: (equipmentKey: string) => Promise<boolean>;
  plantCrop: (plotIndex: number, cropKey: string) => Promise<boolean>;
  waterCrop: (plotIndex: number) => Promise<boolean>;
  harvestCrop: (plotIndex: number) => Promise<boolean>;
  startRushWave: () => Promise<boolean>;
  hireChotu: () => Promise<boolean>;
  setMemberRole: (targetPlayerId: string, role: ShopRole) => Promise<boolean>;
  addTask: (taskType: string, note: string, priority: number) => Promise<boolean>;
  updateTaskStatus: (taskId: string, status: 'open' | 'claimed' | 'done') => Promise<boolean>;
}

let toastSeq = 0;
let shopLoadSeq = 0;

export const useShopStore = create<ShopState>((set, get) => ({
  shopId: null,
  shop: null,
  members: [],
  equipment: [],
  inventory: [],
  jobs: [],
  plots: [],
  orders: [],
  tasks: [],
  ledger: [],
  festival: null,
  catalogIngredients: [],
  catalogRecipes: [],
  catalogEquipment: [],
  catalogCrops: [],
  onlineChefs: [],
  connectionState: 'connecting',
  loading: false,
  error: null,
  toasts: [],
  lastEngineEvent: null,
  tierUpBanner: null,
  rushSummaryModal: null,
  activeSector: 'kitchen',
  channel: null,
  pollTimer: null,
  chotuTimer: null,

  pushToast: (message, tone = 'info') => {
    const id = `t_${++toastSeq}_${Date.now()}`;
    set((s) => ({ toasts: [...s.toasts.slice(-3), { id, message, tone }] }));
    window.setTimeout(() => get().dismissToast(id), 3600);
  },

  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
  setActiveSector: (activeSector) => set({ activeSector }),
  dismissTierUp: () => set({ tierUpBanner: null }),
  dismissRushSummary: () => set({ rushSummaryModal: null }),

  loadCatalogs: async () => {
    if (get().catalogRecipes.length > 0) return;
    const nowIso = new Date().toISOString();
    const [ing, rec, eq, crops, fest] = await Promise.all([
      supabase.from('catalog_ingredients').select('*').order('sort_order'),
      supabase.from('catalog_recipes').select('*').order('sort_order'),
      supabase.from('catalog_equipment').select('*').order('sort_order'),
      supabase.from('catalog_crops').select('*'),
      supabase.from('festivals').select('*').lte('starts_at', nowIso).gte('ends_at', nowIso).limit(1).maybeSingle(),
    ]);
    set({
      catalogIngredients: (ing.data ?? []) as CatalogIngredient[],
      catalogRecipes: (rec.data ?? []) as CatalogRecipe[],
      catalogEquipment: (eq.data ?? []) as CatalogEquipment[],
      catalogCrops: (crops.data ?? []) as CatalogCrop[],
      festival: (fest.data ?? null) as Festival | null,
    });
  },

  refreshShopData: async () => {
    const shopId = get().shopId;
    if (!shopId) return;
    const [shopRes, membersRes, eqRes, invRes, jobsRes, plotsRes, ordersRes, tasksRes, ledgerRes] =
      await Promise.all([
        supabase.from('shops').select('*').eq('id', shopId).maybeSingle(),
        supabase.from('shop_members').select('*').eq('shop_id', shopId).order('rupees_earned', { ascending: false }),
        supabase.from('shop_equipment').select('*').eq('shop_id', shopId),
        supabase.from('shop_inventory').select('*').eq('shop_id', shopId),
        supabase.from('cooking_jobs').select('*').eq('shop_id', shopId).neq('stage', 'served').order('station_slot'),
        supabase.from('farm_plots').select('*').eq('shop_id', shopId).order('plot_index'),
        supabase.from('customer_orders').select('*').eq('shop_id', shopId).eq('status', 'waiting').order('created_at'),
        supabase.from('task_board').select('*').eq('shop_id', shopId).neq('status', 'done').order('priority', { ascending: false }).limit(20),
        supabase.from('shop_ledger').select('*').eq('shop_id', shopId).order('created_at', { ascending: false }).limit(30),
      ]);

    if (!shopRes.data) {
      set({ error: 'Shop not found or you are not an invited member.', loading: false });
      return;
    }

    set({
      shop: shopRes.data as Shop,
      members: (membersRes.data ?? []) as ShopMember[],
      equipment: (eqRes.data ?? []) as ShopEquipment[],
      inventory: (invRes.data ?? []) as ShopInventoryItem[],
      jobs: (jobsRes.data ?? []) as CookingJob[],
      plots: (plotsRes.data ?? []) as FarmPlot[],
      orders: (ordersRes.data ?? []) as CustomerOrder[],
      tasks: (tasksRes.data ?? []) as TaskItem[],
      ledger: (ledgerRes.data ?? []) as LedgerEntry[],
      loading: false,
      error: null,
    });
  },

  loadShop: async (shopId, myPlayer) => {
    const seq = ++shopLoadSeq;
    const prevChannel = get().channel;
    const prevPoll = get().pollTimer;
    const prevChotu = get().chotuTimer;
    if (prevPoll !== null) window.clearInterval(prevPoll);
    if (prevChotu !== null) window.clearInterval(prevChotu);
    if (prevChannel) {
      await supabase.removeChannel(prevChannel);
    }
    if (seq !== shopLoadSeq) return false;

    set({
      shopId,
      loading: true,
      error: null,
      connectionState: 'connecting',
      channel: null,
      pollTimer: null,
      chotuTimer: null,
    });
    await get().loadCatalogs();
    if (seq !== shopLoadSeq) return false;

    // Advance timers & verify membership server-side
    const { error: syncErr } = await supabase.rpc('sync_shop_state', { p_shop_id: shopId });
    if (seq !== shopLoadSeq) return false;
    if (syncErr) {
      set({ loading: false, error: syncErr.message || 'You need the shop passkey to enter.' });
      return false;
    }

    await get().refreshShopData();
    if (seq !== shopLoadSeq || !get().shop) return false;

    const myMember = get().members.find((m) => m.player_id === myPlayer.id);
    const myRole: ShopRole = myMember?.role ?? 'prep_chef';

    // Remove any lingering duplicate channel with the same topic before subscribing
    const topic = `shop:${shopId}:live`;
    for (const existing of supabase.getChannels()) {
      if (existing.topic === `realtime:${topic}` || existing.topic === topic) {
        await supabase.removeChannel(existing);
      }
    }
    if (seq !== shopLoadSeq) return false;

    // Subscribe to private shop Realtime channel
    const channel = supabase.channel(topic, {
      config: {
        private: true,
        presence: { key: myPlayer.id },
      },
    });

    channel
      .on('presence', { event: 'sync' }, () => {
        const state = channel.presenceState<PresenceChef>();
        const chefs: PresenceChef[] = [];
        Object.values(state).forEach((entries) => {
          if (entries[0]) chefs.push(entries[0]);
        });
        set({ onlineChefs: chefs });
      })
      .on('broadcast', { event: 'move' }, ({ payload }) => {
        const data = payload as Partial<PresenceChef>;
        if (!data.playerId) return;
        set((s) => ({
          onlineChefs: s.onlineChefs.map((c) =>
            c.playerId === data.playerId
              ? {
                  ...c,
                  targetGx: data.gx ?? c.gx,
                  targetGy: data.gy ?? c.gy,
                  gx: data.gx ?? c.gx,
                  gy: data.gy ?? c.gy,
                  carrying: data.carrying !== undefined ? data.carrying : c.carrying,
                  claimSlot: data.claimSlot !== undefined ? data.claimSlot : c.claimSlot,
                  sector: data.sector ?? c.sector,
                }
              : c
          ),
        }));
      })
      .on('broadcast', { event: 'rush_finished' }, ({ payload }) => {
        const p = payload as { summary?: RushSummary };
        if (p.summary) {
          audioEngine.playUpgradeFanfare();
          set({ rushSummaryModal: p.summary, lastEngineEvent: { type: 'tier_up', timestamp: Date.now() } });
        }
        void get().refreshShopData();
      })
      .on('broadcast', { event: 'emote' }, ({ payload }) => {
        const data = payload as { playerId: string; label: string; displayName?: string };
        set((s) => ({
          onlineChefs: s.onlineChefs.map((c) =>
            c.playerId === data.playerId ? { ...c, emote: data.label, emoteAt: Date.now() } : c
          ),
          lastEngineEvent: { type: 'emote', playerId: data.playerId, text: data.label, timestamp: Date.now() },
        }));
        if (data.playerId !== myPlayer.id) {
          get().pushToast(`${data.displayName ?? 'Chef'}: ${data.label}`, 'gold');
        }
      })
      .on('broadcast', { event: 'state_changed' }, () => {
        void get().refreshShopData();
      })
      .on('broadcast', { event: 'parda_sealed' }, ({ payload }) => {
        const p = payload as { slot?: number; actor?: string };
        audioEngine.playSealThump();
        set({ lastEngineEvent: { type: 'parda_sealed', slot: p.slot, text: p.actor, timestamp: Date.now() } });
        void get().refreshShopData();
      })
      .on('broadcast', { event: 'fan_burst' }, ({ payload }) => {
        const p = payload as { slot?: number; stage?: string };
        audioEngine.playFanEmber();
        if (p.stage === 'ready') audioEngine.playDumReveal();
        set({ lastEngineEvent: { type: p.stage === 'ready' ? 'dum_reveal' : 'fan_burst', slot: p.slot, timestamp: Date.now() } });
        void get().refreshShopData();
      })
      .on('broadcast', { event: 'order_served' }, ({ payload }) => {
        const p = payload as { slot?: number; payout?: number; combo_mult?: number; tiered_up?: boolean; new_tier?: number };
        set({
          lastEngineEvent: { type: 'order_served', slot: p.slot, amount: p.payout, timestamp: Date.now() },
          ...(p.tiered_up && p.new_tier ? { tierUpBanner: p.new_tier } : {}),
        });
        if (p.tiered_up) audioEngine.playUpgradeFanfare();
        void get().refreshShopData();
      })
      .on('broadcast', { event: 'equipment_upgraded' }, ({ payload }) => {
        const p = payload as { tiered_up?: boolean; new_tier?: number; actor?: string };
        audioEngine.playUpgradeFanfare();
        set({
          lastEngineEvent: { type: 'upgrade', timestamp: Date.now() },
          ...(p.tiered_up && p.new_tier ? { tierUpBanner: p.new_tier } : {}),
        });
        get().pushToast(`${p.actor ?? 'Crew'} upgraded the shop!`, 'gold');
        void get().refreshShopData();
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          set({ connectionState: 'live' });
          await channel.track({
            playerId: myPlayer.id,
            displayName: myPlayer.displayName || 'Chef',
            avatarVariant: myPlayer.avatarVariant,
            role: myRole,
            gx: 5.5,
            gy: 5.0,
            sector: 'kitchen',
          });
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          set({ connectionState: 'offline' });
        }
      });

    // Gentle periodic sync (advances server timers, spawns ambient customers)
    const pollTimer = window.setInterval(() => {
      const id = get().shopId;
      if (!id) return;
      void supabase.rpc('sync_shop_state', { p_shop_id: id }).then(() => get().refreshShopData());
    }, 10_000);

    // Chotu Apprentice helper loop (only acts if hired!)
    const chotuTimer = window.setInterval(() => {
      const s = get().shop;
      if (!s || !s.chotu_until || new Date(s.chotu_until) <= new Date()) return;
      void supabase.rpc('chotu_assist', { p_shop_id: s.id }).then(({ data }) => {
        const res = data as { active?: boolean; fanned_slot?: number | null } | null;
        if (res?.fanned_slot !== null && res?.fanned_slot !== undefined) {
          set({ lastEngineEvent: { type: 'fan_burst', slot: res.fanned_slot, timestamp: Date.now() } });
          void get().refreshShopData();
        }
      });
    }, 8_000);

    set({ channel, pollTimer, chotuTimer });
    return true;
  },

  leaveShop: () => {
    shopLoadSeq++;
    const { channel, pollTimer, chotuTimer } = get();
    if (channel) void supabase.removeChannel(channel);
    if (pollTimer !== null) window.clearInterval(pollTimer);
    if (chotuTimer !== null) window.clearInterval(chotuTimer);
    set({
      channel: null,
      pollTimer: null,
      chotuTimer: null,
      shopId: null,
      shop: null,
      onlineChefs: [],
      error: null,
      tierUpBanner: null,
    });
  },

  broadcastMove: (gx, gy, sector, carrying, claimSlot) => {
    const { channel, shop, onlineChefs } = get();
    if (!channel || !shop) return;
    const me = onlineChefs[0];
    void supabase.auth.getUser().then(({ data }) => {
      const pid = data.user?.id;
      if (!pid) return;
      set((s) => ({
        onlineChefs: s.onlineChefs.map((c) =>
          c.playerId === pid
            ? {
                ...c,
                targetGx: gx,
                targetGy: gy,
                gx,
                gy,
                sector: sector ?? c.sector,
                carrying: carrying !== undefined ? carrying : c.carrying,
                claimSlot: claimSlot !== undefined ? claimSlot : c.claimSlot,
              }
            : c
        ),
      }));
      void channel.send({
        type: 'broadcast',
        event: 'move',
        payload: { playerId: pid, gx, gy, sector: sector ?? me?.sector, carrying, claimSlot },
      });
    });
  },

  broadcastEmote: (label) => {
    const { channel } = get();
    if (!channel) return;
    audioEngine.playTap();
    void supabase.auth.getUser().then(({ data }) => {
      const pid = data.user?.id;
      if (!pid) return;
      const myMember = get().members.find((m) => m.player_id === pid);
      set((s) => ({
        onlineChefs: s.onlineChefs.map((c) => (c.playerId === pid ? { ...c, emote: label, emoteAt: Date.now() } : c)),
        lastEngineEvent: { type: 'emote', playerId: pid, text: label, timestamp: Date.now() },
      }));
      void channel.send({
        type: 'broadcast',
        event: 'emote',
        payload: { playerId: pid, displayName: myMember?.display_name ?? 'Chef', label },
      });
    });
  },

  startCooking: async (slot, recipeKey) => {
    const shopId = get().shopId;
    if (!shopId) return false;
    const { data, error } = await supabase.rpc('start_cooking', {
      p_shop_id: shopId,
      p_station_slot: slot,
      p_recipe_key: recipeKey,
    });
    if (error) {
      audioEngine.playError();
      get().pushToast(error.message, 'terracotta');
      return false;
    }
    audioEngine.playSealThump();
    const res = data as { stage?: string; station_type?: string; carried?: number; batch_size?: number };
    const msg =
      (res.carried ?? 0) > 0
        ? `Topped up! ${res.batch_size} total portions brewing!`
        : res.stage === 'seal_needed'
        ? 'Handi layered! Seal the wheat-dough Parda!'
        : res.station_type === 'chai'
        ? 'Brewing silky Irani Chai on the samovar! 🫖'
        : 'Preparing Shahi Double ka Meetha! 🍮';
    get().pushToast(msg, 'emerald');
    await get().refreshShopData();
    return true;
  },

  clearStation: async (slot) => {
    const shopId = get().shopId;
    if (!shopId) return false;
    const { error } = await supabase.rpc('clear_station', { p_shop_id: shopId, p_station_slot: slot });
    if (error) {
      audioEngine.playError();
      get().pushToast(error.message, 'terracotta');
      return false;
    }
    audioEngine.playTap();
    get().pushToast('Station cleared and ready for a fresh batch!', 'info');
    await get().refreshShopData();
    return true;
  },

  sealHandi: async (jobId, slot) => {
    const shopId = get().shopId;
    if (!shopId) return false;
    const { error } = await supabase.rpc('seal_handi', { p_shop_id: shopId, p_job_id: jobId });
    if (error) {
      audioEngine.playError();
      get().pushToast(error.message, 'terracotta');
      return false;
    }
    audioEngine.playSealThump();
    set({ lastEngineEvent: { type: 'parda_sealed', slot, timestamp: Date.now() } });
    get().pushToast('Parda sealed! Dum fire is glowing 🔥', 'gold');
    await get().refreshShopData();
    return true;
  },

  fanCoals: async (jobId, slot) => {
    const shopId = get().shopId;
    if (!shopId) return false;
    const job = get().jobs.find((j) => j.id === jobId);
    if (!job || job.stage !== 'dum') return false;
    if (job.completes_at && new Date(job.completes_at).getTime() <= Date.now()) {
      await get().refreshShopData();
      return false;
    }
    const { data, error } = await supabase.rpc('fan_coals', { p_shop_id: shopId, p_job_id: jobId });
    if (error) {
      await get().refreshShopData();
      return false;
    }
    const res = data as { cooldown?: boolean; stage?: string; cut_secs?: number };
    if (res.cooldown) return false;
    audioEngine.playFanEmber();
    if (res.stage === 'ready') {
      audioEngine.playDumReveal();
      get().pushToast('Dum Ready! Aroma fills the courtyard! ✨', 'gold');
    } else {
      get().pushToast(`Fanned coals! -${res.cut_secs ?? 4}s cook time`, 'gold');
    }
    set({
      lastEngineEvent: {
        type: res.stage === 'ready' ? 'dum_reveal' : 'fan_burst',
        slot,
        timestamp: Date.now(),
      },
    });
    await get().refreshShopData();
    return true;
  },

  addSaffron: async (jobId) => {
    const shopId = get().shopId;
    if (!shopId) return false;
    const { error } = await supabase.rpc('add_saffron_boost', { p_shop_id: shopId, p_job_id: jobId });
    if (error) {
      audioEngine.playError();
      get().pushToast(error.message, 'terracotta');
      return false;
    }
    audioEngine.playCoinCombo(1.5);
    get().pushToast('Kashmiri Kesar added! +0.45★ Royal Aroma!', 'gold');
    await get().refreshShopData();
    return true;
  },

  serveOrder: async (orderId, tableSlot) => {
    const shopId = get().shopId;
    if (!shopId) return false;
    const { data, error } = await supabase.rpc('serve_order', { p_shop_id: shopId, p_order_id: orderId });
    if (error) {
      audioEngine.playError();
      get().pushToast(error.message, 'terracotta');
      return false;
    }
    const res = data as { payout: number; tip: number; combo_mult: number; relay_count?: number; rating: number; tiered_up: boolean; new_tier: number };
    audioEngine.playCoinCombo(res.combo_mult);
    set({
      lastEngineEvent: { type: 'order_served', slot: tableSlot, amount: res.payout, timestamp: Date.now() },
      ...(res.tiered_up ? { tierUpBanner: res.new_tier } : {}),
    });
    if (res.tiered_up) audioEngine.playUpgradeFanfare();
    const relayTag = (res.relay_count ?? 0) > 0 ? ` · Relay ×${res.relay_count}!` : '';
    get().pushToast(
      `Shandaar! +₹${res.payout} (${res.rating}★${res.combo_mult > 1 ? ` · ×${res.combo_mult}` : ''}${relayTag})`,
      'gold'
    );
    await get().refreshShopData();
    return true;
  },

  finalizeRushWave: async () => {
    const shopId = get().shopId;
    if (!shopId) return;
    const { data, error } = await supabase.rpc('finalize_rush_wave', { p_shop_id: shopId });
    if (!error && data) {
      audioEngine.playUpgradeFanfare();
      audioEngine.stopAmbientGroove();
      audioEngine.startAmbientGroove(false);
      set({ rushSummaryModal: data as RushSummary, lastEngineEvent: { type: 'tier_up', timestamp: Date.now() } });
      await get().refreshShopData();
    }
  },

  buyInventory: async (itemKey, packs = 1) => {
    const shopId = get().shopId;
    if (!shopId) return false;
    const { data, error } = await supabase.rpc('buy_inventory', { p_shop_id: shopId, p_item_key: itemKey, p_packs: packs });
    if (error) {
      audioEngine.playError();
      get().pushToast(error.message, 'terracotta');
      return false;
    }
    audioEngine.playTap();
    const res = data as { cost: number };
    get().pushToast(`Restocked pantry (-₹${res.cost})`, 'emerald');
    await get().refreshShopData();
    return true;
  },

  upgradeEquipment: async (equipmentKey) => {
    const shopId = get().shopId;
    if (!shopId) return false;
    const { data, error } = await supabase.rpc('upgrade_equipment', { p_shop_id: shopId, p_equipment_key: equipmentKey });
    if (error) {
      audioEngine.playError();
      get().pushToast(error.message, 'terracotta');
      return false;
    }
    const res = data as { level: number; tiered_up: boolean; new_tier: number };
    audioEngine.playUpgradeFanfare();
    set({
      lastEngineEvent: { type: res.tiered_up ? 'tier_up' : 'upgrade', timestamp: Date.now() },
      ...(res.tiered_up ? { tierUpBanner: res.new_tier } : {}),
    });
    get().pushToast(res.tiered_up ? `SHOP EVOLVED TO TIER ${res.new_tier}!` : `Upgraded to Lv.${res.level}!`, 'gold');
    await get().refreshShopData();
    return true;
  },

  plantCrop: async (plotIndex, cropKey) => {
    const shopId = get().shopId;
    if (!shopId) return false;
    const { error } = await supabase.rpc('plant_crop', { p_shop_id: shopId, p_plot_index: plotIndex, p_crop_key: cropKey });
    if (error) {
      audioEngine.playError();
      get().pushToast(error.message, 'terracotta');
      return false;
    }
    audioEngine.playTap();
    get().pushToast('Planted on the Deccan Terrace! 🌿', 'emerald');
    await get().refreshShopData();
    return true;
  },

  waterCrop: async (plotIndex) => {
    const shopId = get().shopId;
    if (!shopId) return false;
    const { error } = await supabase.rpc('water_crop', { p_shop_id: shopId, p_plot_index: plotIndex });
    if (error) {
      get().pushToast(error.message, 'terracotta');
      return false;
    }
    audioEngine.playTap();
    get().pushToast('Watered! Growth sped up 25% 💧', 'emerald');
    await get().refreshShopData();
    return true;
  },

  harvestCrop: async (plotIndex) => {
    const shopId = get().shopId;
    if (!shopId) return false;
    const { data, error } = await supabase.rpc('harvest_crop', { p_shop_id: shopId, p_plot_index: plotIndex });
    if (error) {
      audioEngine.playError();
      get().pushToast(error.message, 'terracotta');
      return false;
    }
    audioEngine.playCoinCombo(1);
    const res = data as { yield: number; item: string };
    get().pushToast(`Harvested +${res.yield} ${res.item}!`, 'emerald');
    await get().refreshShopData();
    return true;
  },

  startRushWave: async () => {
    const shopId = get().shopId;
    if (!shopId) return false;
    const { data, error } = await supabase.functions.invoke('start-rush', { body: { shopId } });
    if (error || (data as { error?: string })?.error) {
      audioEngine.playError();
      get().pushToast((data as { error?: string })?.error ?? (await extractEdgeError(error, 'Cannot start rush')), 'terracotta');
      return false;
    }
    audioEngine.playUpgradeFanfare();
    audioEngine.stopAmbientGroove();
    audioEngine.startAmbientGroove(true);
    get().pushToast('RUSH WAVE LIVE! Serve fast for Jugalbandi ×2 tips! 🔥', 'gold');
    await get().refreshShopData();
    return true;
  },

  hireChotu: async () => {
    const shopId = get().shopId;
    if (!shopId) return false;
    const { error } = await supabase.rpc('hire_chotu', { p_shop_id: shopId });
    if (error) {
      audioEngine.playError();
      get().pushToast(error.message, 'terracotta');
      return false;
    }
    audioEngine.playCoinCombo(1);
    get().pushToast('Chotu joined for 10 min! He fans the slowest handis automatically.', 'emerald');
    await get().refreshShopData();
    return true;
  },

  setMemberRole: async (targetPlayerId, role) => {
    const shopId = get().shopId;
    if (!shopId) return false;
    const { error } = await supabase.rpc('set_member_role', { p_shop_id: shopId, p_target_player: targetPlayerId, p_role: role });
    if (error) {
      get().pushToast(error.message, 'terracotta');
      return false;
    }
    get().pushToast('Crew role updated!', 'emerald');
    await get().refreshShopData();
    return true;
  },

  addTask: async (taskType, note, priority) => {
    const shopId = get().shopId;
    if (!shopId) return false;
    const { error } = await supabase.rpc('add_task', { p_shop_id: shopId, p_task_type: taskType, p_note: note, p_priority: priority });
    if (error) {
      get().pushToast(error.message, 'terracotta');
      return false;
    }
    await get().refreshShopData();
    return true;
  },

  updateTaskStatus: async (taskId, status) => {
    const shopId = get().shopId;
    if (!shopId) return false;
    const { error } = await supabase.rpc('update_task_status', { p_shop_id: shopId, p_task_id: taskId, p_status: status });
    if (error) return false;
    await get().refreshShopData();
    return true;
  },
}));
