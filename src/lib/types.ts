export type SectorKey = 'kitchen' | 'pantry' | 'dining' | 'delivery' | 'farm';
export type ShopRole = 'owner' | 'dum_master' | 'prep_chef' | 'runner' | 'buyer';
export type ShopEmblem = 'handi' | 'charminar' | 'teapot' | 'crown' | 'peacock' | 'crescent';
export type CookingStage = 'marinate' | 'seal_needed' | 'dum' | 'ready' | 'burnt' | 'served';
export type CustomerArchetype =
  | 'regular'
  | 'foodie'
  | 'chai_squad'
  | 'tourist'
  | 'critic'
  | 'caterer'
  | 'rider'
  | 'nizam_vip';

export interface CatalogIngredient {
  key: string;
  name: string;
  category: string;
  unit_price: number;
  bulk_qty: number;
  icon_key: string;
  unlock_tier: number;
  sort_order: number;
}

export interface CatalogRecipe {
  key: string;
  name: string;
  short_name: string;
  station_type: 'handi' | 'chai' | 'dessert';
  ingredients: Record<string, number>;
  base_cook_seconds: number;
  rush_cook_seconds: number;
  portions: number;
  base_price: number;
  heritage_xp: number;
  unlock_tier: number;
  festival_only: string | null;
  icon_key: string;
  sort_order: number;
}

export interface CatalogEquipment {
  key: string;
  sector_key: SectorKey;
  name: string;
  description: string;
  max_level: number;
  base_cost: number;
  cost_multiplier: number;
  heritage_per_level: number;
  effect_label: string;
  icon_key: string;
  sort_order: number;
}

export interface CatalogCrop {
  key: string;
  name: string;
  ingredient_key: string;
  grow_seconds: number;
  yield_qty: number;
  plant_cost: number;
  unlock_tier: number;
  icon_key: string;
}

export interface Festival {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  theme_key: 'ramzan' | 'wedding' | 'monsoon' | 'bonalu' | 'classic';
  demand_multiplier: number;
  tip_bonus_pct: number;
  xp_multiplier: number;
  bonus_recipe_key: string | null;
  starts_at: string;
  ends_at: string;
}

export interface ShopDecor {
  awning: 'saffron' | 'terracotta' | 'emerald' | 'indigo' | 'ivory';
  lantern: 'gold' | 'amber' | 'rose' | 'moonlight';
  rug: 'royal_teal' | 'crimson' | 'saffron' | 'emerald';
}

export type HandoverStatus = 'none' | 'owner_run' | 'pending_handover' | 'handed_over';
export type FeedbackCategory = 'bug' | 'idea' | 'balance' | 'praise';

export interface Shop {
  id: string;
  shop_code: string;
  name: string;
  tagline: string;
  emblem: ShopEmblem;
  owner_id: string;
  tier: number;
  rupees: number;
  total_revenue: number;
  heritage_xp: number;
  rating_sum: number;
  rating_count: number;
  rush_streak: number;
  best_rush_streak: number;
  plates_served: number;
  season_points: number;
  combo_meter: number;
  combo_expires_at: string | null;
  last_action_by: string | null;
  last_action_at: string | null;
  active_rush_until: string | null;
  rush_started_at?: string | null;
  active_rush_wave: number;
  last_rush_summary?: RushSummary | null;
  chotu_until: string | null;
  chotu_perm_level?: number;
  invite_locked: boolean;
  is_public?: boolean;
  is_quick_start?: boolean;
  parent_shop_id?: string | null;
  branch_slot?: number | null;
  branch_city?: string | null;
  handover_status?: HandoverStatus;
  royalty_earned?: number;
  royalty_paid_out?: number;
  decor?: ShopDecor;
  streak_days?: number;
  last_streak_date?: string | null;
  created_at: string;
  updated_at: string;
}

export interface ShopContract {
  id: string;
  shop_id: string;
  contract_date: string;
  title: string;
  recipe_key: string;
  target_qty: number;
  progress_qty: number;
  reward_rupees: number;
  reward_xp: number;
  claimed: boolean;
  created_at: string;
}

export interface OpenKitchenEntry {
  shop_id: string;
  shop_code: string;
  name: string;
  tagline: string;
  emblem: ShopEmblem;
  tier: number;
  plates_served: number;
  member_count: number;
  online_count: number;
  active_rush: boolean;
}

export interface BranchSummary {
  id: string;
  shop_code: string;
  name: string;
  emblem: ShopEmblem;
  tier: number;
  plates_served: number;
  total_revenue: number;
  owner_id: string;
  owner_name: string;
  member_count: number;
  branch_slot: number;
  branch_city: string;
  handover_status: HandoverStatus;
  royalty_paid_out: number;
}

export interface ShopMember {
  shop_id: string;
  player_id: string;
  display_name: string;
  avatar_variant: number;
  role: ShopRole;
  plates_served: number;
  handis_sealed: number;
  orders_delivered: number;
  coals_fanned: number;
  chai_poured: number;
  crops_harvested: number;
  rupees_earned: number;
  rupees_spent: number;
  last_seen_at: string;
  joined_at: string;
}

export interface ShopSector {
  shop_id: string;
  sector_key: SectorKey;
  level: number;
}

export interface ShopEquipment {
  id: string;
  shop_id: string;
  sector_key: SectorKey;
  equipment_key: string;
  slot_index: number;
  level: number;
}

export interface ShopInventoryItem {
  shop_id: string;
  item_key: string;
  qty: number;
  capacity: number;
  freshness_pct: number;
  updated_at: string;
}

export interface CookingJob {
  id: string;
  shop_id: string;
  station_slot: number;
  recipe_key: string;
  batch_size: number;
  portions_left: number;
  quality_score: number;
  stage: CookingStage;
  started_by: string | null;
  sealed_by: string | null;
  last_touched_by?: string | null;
  last_touched_name?: string | null;
  relay_count?: number;
  started_at: string;
  completes_at: string | null;
  overcook_at: string | null;
  fan_count: number;
  last_fanned_at: string | null;
  saffron_boosted: boolean;
  is_rush_batch: boolean;
}

export interface FarmPlot {
  shop_id: string;
  plot_index: number;
  crop_key: string | null;
  planted_by: string | null;
  planted_at: string | null;
  completes_at: string | null;
  watered_count: number;
  last_watered_at: string | null;
}

export interface OrderItem {
  recipe_key: string;
  qty: number;
  name: string;
}

export interface CustomerOrder {
  id: string;
  shop_id: string;
  order_type: 'dine_in' | 'takeaway' | 'catering' | 'vip' | 'critic';
  customer_archetype: CustomerArchetype;
  customer_name: string;
  items: OrderItem[];
  modifiers: string[];
  reward_rupees: number;
  bonus_tip: number;
  table_slot: number;
  status: 'waiting' | 'served' | 'expired';
  is_rush: boolean;
  created_at: string;
  expires_at: string;
  served_by: string | null;
}

export interface TaskItem {
  id: string;
  shop_id: string;
  task_type: string;
  note: string;
  priority: number;
  created_by: string | null;
  claimed_by: string | null;
  status: 'open' | 'claimed' | 'done';
  created_at: string;
}

export interface LedgerEntry {
  id: number;
  shop_id: string;
  actor_id: string | null;
  actor_name: string;
  event_type: string;
  amount_rupees: number;
  description: string;
  created_at: string;
}

export interface LeaderboardEntry {
  shop_id: string;
  shop_code: string;
  name: string;
  tagline: string;
  emblem: ShopEmblem;
  tier: number;
  heritage_xp: number;
  total_revenue: number;
  rating_avg: number;
  rush_streak: number;
  best_rush_streak: number;
  plates_served: number;
  member_count: number;
  season_points: number;
  is_parent_house?: boolean;
  branch_count?: number;
  royalty_earned?: number;
  updated_at: string;
}

export interface MyShopSummary {
  shop_id: string;
  shop_code: string;
  name: string;
  tagline: string;
  emblem: ShopEmblem;
  tier: number;
  rupees: number;
  rating_avg: number;
  plates_served: number;
  role: ShopRole;
  member_count: number;
  active_rush: boolean;
  last_seen_at: string;
}

export interface RushSummaryPodiumEntry {
  display_name: string;
  role: ShopRole;
  plates_served: number;
  handis_sealed: number;
  coals_fanned: number;
  rupees_earned: number;
}

export interface RushSummary {
  wave: number;
  grade: 'S' | 'A' | 'B' | 'C';
  revenue: number;
  served: number;
  expired: number;
  best_streak: number;
  podium: RushSummaryPodiumEntry[];
  finished_at: string;
}

export interface PresenceChef {
  playerId: string;
  displayName: string;
  avatarVariant: number;
  role: ShopRole;
  gx: number;
  gy: number;
  targetGx?: number;
  targetGy?: number;
  carrying?: string | null;
  claimSlot?: number | null;
  emote?: string | null;
  emoteAt?: number;
  sector?: SectorKey;
}

export interface FloatingToast {
  id: string;
  message: string;
  tone: 'gold' | 'emerald' | 'terracotta' | 'info';
}
