import { create } from 'zustand';
import { supabase } from '../lib/supabase';
import type { Festival, LeaderboardEntry, MyShopSummary, OpenKitchenEntry } from '../lib/types';

export type LeaderboardTab = 'season_points' | 'total_revenue' | 'rating_avg' | 'best_rush_streak';

interface LeaderboardState {
  entries: LeaderboardEntry[];
  openKitchens: OpenKitchenEntry[];
  myShops: MyShopSummary[];
  festival: Festival | null;
  tab: LeaderboardTab;
  search: string;
  loading: boolean;
  openLoading: boolean;
  setTab: (tab: LeaderboardTab) => void;
  setSearch: (q: string) => void;
  fetchLeaderboard: (tab?: LeaderboardTab) => Promise<void>;
  fetchOpenKitchens: () => Promise<void>;
  fetchMyShops: () => Promise<void>;
  fetchActiveFestival: () => Promise<void>;
}

export const useLeaderboardStore = create<LeaderboardState>((set, get) => ({
  entries: [],
  openKitchens: [],
  myShops: [],
  festival: null,
  tab: 'season_points',
  search: '',
  loading: false,
  openLoading: false,

  setTab: (tab) => {
    set({ tab });
    void get().fetchLeaderboard(tab);
  },

  setSearch: (search) => set({ search }),

  fetchLeaderboard: async (overrideTab) => {
    const tab = overrideTab ?? get().tab;
    set({ loading: true });
    let query = supabase
      .from('shop_leaderboard')
      .select('*')
      .limit(50);

    if (tab === 'rating_avg') {
      query = query.order('rating_avg', { ascending: false }).order('plates_served', { ascending: false });
    } else if (tab === 'best_rush_streak') {
      query = query.order('best_rush_streak', { ascending: false }).order('plates_served', { ascending: false });
    } else if (tab === 'total_revenue') {
      query = query.order('total_revenue', { ascending: false });
    } else {
      query = query.order('season_points', { ascending: false }).order('heritage_xp', { ascending: false });
    }

    const { data, error } = await query;
    if (!error && data) {
      set({ entries: data as LeaderboardEntry[], loading: false });
    } else {
      set({ loading: false });
    }
  },

  fetchOpenKitchens: async () => {
    set({ openLoading: true });
    const { data, error } = await supabase.rpc('list_open_kitchens');
    if (!error && data) {
      set({ openKitchens: data as OpenKitchenEntry[], openLoading: false });
    } else {
      set({ openLoading: false });
    }
  },

  fetchMyShops: async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    if (!sessionData.session) return;
    const { data, error } = await supabase.rpc('get_my_shops');
    if (!error && data) {
      set({ myShops: data as MyShopSummary[] });
    }
  },

  fetchActiveFestival: async () => {
    const nowIso = new Date().toISOString();
    const { data } = await supabase
      .from('festivals')
      .select('*')
      .lte('starts_at', nowIso)
      .gte('ends_at', nowIso)
      .order('starts_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (data) set({ festival: data as Festival });
  },
}));
