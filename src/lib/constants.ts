import type { CustomerArchetype, SectorKey, ShopEmblem, ShopRole } from './types';

export const PALETTE = {
  ivory: 0xf6e9d2,
  parchment: 0xfbf3e4,
  terracotta: 0xc75d3b,
  teal: 0x1f6e6c,
  emerald: 0x225a45,
  saffron: 0xe89b25,
  saffronBright: 0xf6bc46,
  brass: 0xc59643,
  walnut: 0x4e2f1e,
  ink: 0x2b1b12,
  indigo: 0x1e2440,
} as const;

export const TIER_INFO: Record<number, { name: string; minXp: number; nextXp: number; badge: string; desc: string }> = {
  1: { name: 'Nukkad Handi Cart', minXp: 0, nextXp: 250, badge: 'T1', desc: 'Striped awning & woodfire handi cart' },
  2: { name: 'Bazaar Tiffin Stall', minXp: 250, nextXp: 900, badge: 'T2', desc: 'Painted Deccan arches & courtyard seating' },
  3: { name: 'Irani Courtyard Café', minXp: 900, nextXp: 2500, badge: 'T3', desc: 'Checkerboard tiles, Samovar & scooter bay' },
  4: { name: 'Nizami Dastarkhwan', minXp: 2500, nextXp: 6500, badge: 'T4', desc: 'Carved jharokhas, fountain & twin ovens' },
  5: { name: 'Charminar Heritage Palace', minXp: 6500, nextXp: 15000, badge: 'T5', desc: 'Marble domes overlooking golden Charminar' },
};

export const ROLE_INFO: Record<ShopRole, { label: string; color: string; perk: string; apronHex: number }> = {
  owner: { label: 'Head Chef', color: '#E89B25', perk: 'Roles & Passkey control', apronHex: 0xe89b25 },
  dum_master: { label: 'Dum Master', color: '#C75D3B', perk: '+22% coal fan & faster dum', apronHex: 0xc75d3b },
  prep_chef: { label: 'Prep Chef', color: '#1F6E6C', perk: '+0.15★ base dish taste', apronHex: 0x1f6e6c },
  runner: { label: 'Runner & Chai', color: '#225A45', perk: '+12% tips on serving', apronHex: 0x225a45 },
  buyer: { label: 'Spice Buyer', color: '#8E6522', perk: '-8% wholesale restock cost', apronHex: 0xa4712d },
};

export const SECTOR_INFO: Record<SectorKey, { label: string; short: string; gx: number; gy: number; zoom: number }> = {
  kitchen: { label: 'Kitchen & Bhatti', short: 'Kitchen', gx: 5.5, gy: 4.5, zoom: 1.15 },
  pantry: { label: 'Spice Pantry', short: 'Pantry', gx: 2.0, gy: 4.5, zoom: 1.12 },
  dining: { label: 'Dining & Chai', short: 'Dining', gx: 6.2, gy: 8.0, zoom: 1.08 },
  delivery: { label: 'Scooter Delivery', short: 'Delivery', gx: 9.8, gy: 5.8, zoom: 1.1 },
  farm: { label: 'Deccan Farm', short: 'Farm', gx: 2.2, gy: 8.4, zoom: 1.1 },
};

export const EMBLEM_META: Record<ShopEmblem, { label: string; emoji: string }> = {
  handi: { label: 'Copper Handi', emoji: '🍲' },
  charminar: { label: 'Charminar', emoji: '🕌' },
  teapot: { label: 'Irani Samovar', emoji: '🫖' },
  crown: { label: 'Nizami Crown', emoji: '👑' },
  peacock: { label: 'Deccan Peacock', emoji: '🦚' },
  crescent: { label: 'Star & Crescent', emoji: '🌙' },
};

export const ARCHETYPE_META: Record<CustomerArchetype, { label: string; badgeBg: string; colorHex: number }> = {
  regular: { label: 'Regular', badgeBg: 'bg-[#1F6E6C]/15 text-[#144D4C]', colorHex: 0x1f6e6c },
  foodie: { label: 'Foodie', badgeBg: 'bg-[#C75D3B]/15 text-[#9F3E22]', colorHex: 0xc75d3b },
  chai_squad: { label: 'Chai Squad', badgeBg: 'bg-[#C59643]/20 text-[#6F4D12]', colorHex: 0xc59643 },
  tourist: { label: 'Tourist', badgeBg: 'bg-[#225A45]/15 text-[#1A4636]', colorHex: 0x225a45 },
  critic: { label: 'Food Critic', badgeBg: 'bg-[#6B2D5C]/15 text-[#6B2D5C]', colorHex: 0x6b2d5c },
  caterer: { label: 'Caterer', badgeBg: 'bg-[#4E2F1E]/15 text-[#4E2F1E]', colorHex: 0x7c4829 },
  rider: { label: 'Takeaway', badgeBg: 'bg-[#D97706]/20 text-[#92400E]', colorHex: 0xd97706 },
  nizam_vip: { label: 'Nizam VIP', badgeBg: 'bg-[#E89B25]/25 text-[#7A4B00]', colorHex: 0xf6bc46 },
};

export const AVATAR_STYLES = [
  { id: 1, name: 'Saffron Ustād', bg: '#E89B25', accent: '#4E2F1E' },
  { id: 2, name: 'Peacock Chef', bg: '#1F6E6C', accent: '#F6E9D2' },
  { id: 3, name: 'Terracotta Master', bg: '#C75D3B', accent: '#F6BC46' },
  { id: 4, name: 'Emerald Runner', bg: '#225A45', accent: '#F6E9D2' },
  { id: 5, name: 'Brass Samovar', bg: '#8E6522', accent: '#FBF3E4' },
] as const;

export const EMOTES = [
  { key: 'coal', label: '🔥 Fan Coals!' },
  { key: 'ready', label: '✨ Dum Ready!' },
  { key: 'rice', label: '🍚 Low Stock!' },
  { key: 'chai', label: '🫖 Pour Chai!' },
  { key: 'rush', label: '⚡ Rush Time!' },
  { key: 'love', label: '🙏 Shandaar!' },
] as const;

export const RECIPE_EMOJI: Record<string, string> = {
  chicken_dum: '🍗',
  veg_zafrani: '🥘',
  mutton_nizami: '🍖',
  irani_chai: '🫖',
  double_ka_meetha: '🍮',
  royal_haleem: '🍲',
};

export const INGREDIENT_EMOJI: Record<string, string> = {
  basmati: '🍚',
  chicken: '🍗',
  paneer: '🧀',
  mutton: '🥩',
  curd: '🥣',
  birista: '🧅',
  mint: '🌿',
  mirchi: '🌶️',
  dough: '🫓',
  saffron: '✨',
  ghee: '🧈',
  masala: '🫙',
  charcoal: '🔥',
  chai_mix: '🫖',
  osmania: '🍪',
  bread_mix: '🍞',
  wheat: '🌾',
};

export function formatRupees(n: number): string {
  return `₹${Math.round(n).toLocaleString('en-IN')}`;
}

export function computeRatingAvg(ratingSum: number, ratingCount: number): number {
  return Math.min(5, Math.max(1, Number((ratingSum / Math.max(1, ratingCount)).toFixed(2))));
}

export function computeTierProgress(xp: number, tier: number): number {
  const info = TIER_INFO[tier] ?? TIER_INFO[1];
  if (tier >= 5) return 100;
  const span = Math.max(1, info.nextXp - info.minXp);
  return Math.min(100, Math.max(0, ((xp - info.minXp) / span) * 100));
}

export function computeUpgradeCost(baseCost: number, multiplier: number, currentLevel: number): number {
  return Math.round(baseCost * Math.pow(multiplier, Math.max(0, currentLevel - 1)));
}

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return m > 0 ? `${m}:${rem.toString().padStart(2, '0')}` : `${rem}s`;
}
