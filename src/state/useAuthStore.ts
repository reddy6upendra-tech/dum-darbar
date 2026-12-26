import { create } from 'zustand';
import { supabase } from '../lib/supabase';

interface AuthState {
  userId: string | null;
  displayName: string;
  avatarVariant: number;
  initialized: boolean;
  loading: boolean;
  anonDisabled: boolean;
  error: string | null;
  initSession: () => Promise<string | null>;
  setProfile: (displayName: string, avatarVariant: number) => Promise<void>;
  clearError: () => void;
}

const STORAGE_NAME_KEY = 'dum_darbar_display_name';
const STORAGE_AVATAR_KEY = 'dum_darbar_avatar';

function readStoredName(): string {
  try {
    return localStorage.getItem(STORAGE_NAME_KEY) ?? '';
  } catch {
    return '';
  }
}

function readStoredAvatar(): number {
  try {
    const val = Number(localStorage.getItem(STORAGE_AVATAR_KEY) ?? '1');
    return val >= 1 && val <= 5 ? val : 1;
  } catch {
    return 1;
  }
}

export const useAuthStore = create<AuthState>((set, get) => ({
  userId: null,
  displayName: readStoredName(),
  avatarVariant: readStoredAvatar(),
  initialized: false,
  loading: false,
  anonDisabled: false,
  error: null,

  initSession: async () => {
    if (get().userId) return get().userId;
    set({ loading: true, error: null });
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      if (sessionData.session?.user) {
        const uid = sessionData.session.user.id;
        set({ userId: uid, initialized: true, loading: false, anonDisabled: false });
        // Hydrate saved profile if available
        const { data: player } = await supabase
          .from('players')
          .select('display_name, avatar_variant')
          .eq('id', uid)
          .maybeSingle();
        if (player) {
          set({ displayName: player.display_name, avatarVariant: player.avatar_variant });
          try {
            localStorage.setItem(STORAGE_NAME_KEY, player.display_name);
            localStorage.setItem(STORAGE_AVATAR_KEY, String(player.avatar_variant));
          } catch {
            // ignore
          }
        }
        return uid;
      }

      const { data, error } = await supabase.auth.signInAnonymously();
      if (error) {
        const isAnonDisabled =
          error.message.toLowerCase().includes('anonymous') &&
          error.message.toLowerCase().includes('disabled');
        set({
          initialized: true,
          loading: false,
          anonDisabled: isAnonDisabled,
          error: isAnonDisabled
            ? 'Anonymous Sign-Ins must be enabled in Supabase Dashboard → Authentication → Providers.'
            : error.message,
        });
        return null;
      }

      const uid = data.user?.id ?? null;
      set({ userId: uid, initialized: true, loading: false, anonDisabled: false });
      return uid;
    } catch (err) {
      set({
        initialized: true,
        loading: false,
        error: err instanceof Error ? err.message : 'Unable to start session',
      });
      return null;
    }
  },

  setProfile: async (displayName, avatarVariant) => {
    const clean = displayName.trim().slice(0, 24);
    const variant = Math.min(5, Math.max(1, avatarVariant));
    set({ displayName: clean, avatarVariant: variant });
    try {
      localStorage.setItem(STORAGE_NAME_KEY, clean);
      localStorage.setItem(STORAGE_AVATAR_KEY, String(variant));
    } catch {
      // ignore
    }
    const uid = get().userId;
    if (uid && clean.length >= 2) {
      await supabase.from('players').upsert({
        id: uid,
        display_name: clean,
        avatar_variant: variant,
        updated_at: new Date().toISOString(),
      });
    }
  },

  clearError: () => set({ error: null }),
}));
