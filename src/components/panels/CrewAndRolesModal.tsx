import { useState } from 'react';
import { X, Users, Copy, Check, Lock, Crown, CheckSquare, Plus, MessageCircle, Globe } from 'lucide-react';
import { useShopStore } from '../../state/useShopStore';
import { useAuthStore } from '../../state/useAuthStore';
import { supabase, extractEdgeError } from '../../lib/supabase';
import { ROLE_INFO, formatRupees } from '../../lib/constants';
import type { ShopRole } from '../../lib/types';
import { ParchmentCard } from '../common/ParchmentCard';
import { BrassButton } from '../common/BrassButton';

const ASSIGNABLE_ROLES: ShopRole[] = ['dum_master', 'prep_chef', 'runner', 'buyer'];

export function CrewAndRolesModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { shop, members, tasks, onlineChefs, setMemberRole, setShopVisibility, addTask, updateTaskStatus, pushToast } = useShopStore();
  const { userId } = useAuthStore();
  const [copied, setCopied] = useState(false);
  const [newTask, setNewTask] = useState('');
  const [newPasskey, setNewPasskey] = useState('');
  const [secBusy, setSecBusy] = useState(false);

  if (!open || !shop) return null;

  const isOwner = shop.owner_id === userId;
  const inviteUrl = `${window.location.origin}/join/${shop.shop_code}`;
  const mvpId = [...members].sort((a, b) => b.plates_served + b.handis_sealed * 2 - (a.plates_served + a.handis_sealed * 2))[0]?.player_id;

  const copyInvite = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      pushToast('Invite link copied! Share it with friends along with your passkey.', 'emerald');
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      pushToast(`Invite code: ${shop.shop_code}`, 'info');
    }
  };

  const shareWhatsApp = () => {
    const text = `Join my biryani kitchen "${shop.name}" in Dum Darbar! Code: ${shop.shop_code}\n${inviteUrl}${shop.is_public ? '\n(Open Kitchen — no passkey needed!)' : ''}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
  };

  const handleRotatePasskey = async () => {
    if (newPasskey.trim().length < 4) {
      pushToast('New passkey must be 4+ characters.', 'terracotta');
      return;
    }
    setSecBusy(true);
    const { data, error } = await supabase.functions.invoke('rotate-passkey', {
      body: { shopId: shop.id, newPasskey: newPasskey.trim() },
    });
    setSecBusy(false);
    if (error || (data as { error?: string })?.error) {
      pushToast((data as { error?: string })?.error ?? (await extractEdgeError(error)), 'terracotta');
    } else {
      setNewPasskey('');
      pushToast('Shop passkey rotated! Future invites must use the new passkey.', 'emerald');
    }
  };

  const handleToggleLock = async () => {
    setSecBusy(true);
    await supabase.functions.invoke('rotate-passkey', {
      body: { shopId: shop.id, inviteLocked: !shop.invite_locked },
    });
    setSecBusy(false);
    pushToast(shop.invite_locked ? 'Invites reopened.' : 'New invites paused.', 'gold');
    await useShopStore.getState().refreshShopData();
  };

  return (
    <div role="dialog" aria-modal="true" aria-label="Crew and Roles" className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A0E07]/70 p-4 backdrop-blur-sm">
      <ParchmentCard className="relative max-h-[92vh] w-full max-w-2xl overflow-y-auto p-5">
        <button type="button" aria-label="Close" onClick={onClose} className="absolute right-4 top-4 rounded-lg p-1.5 text-[#6B4A34] hover:bg-[#2B1B12]/10">
          <X className="h-5 w-5" />
        </button>

        <div className="flex items-center gap-2 text-[#1F6E6C]">
          <Users className="h-5 w-5" />
          <span className="text-xs font-extrabold uppercase tracking-wider">Invite-Only Crew & Task Board</span>
        </div>
        <h2 className="mt-0.5 font-[var(--font-display)] text-2xl font-bold text-[#2B1B12]">
          {shop.name} Crew
        </h2>

        {/* Co-op Tip Active Banner */}
        {onlineChefs.length >= 2 && (
          <div className="mt-3 rounded-xl border border-[#225A45]/45 bg-[#E6F4EC] px-3 py-2 text-xs font-extrabold text-[#1B4A38]">
            🤝 {onlineChefs.length} chefs online right now — +25% Co-op Tip Bonus ACTIVE!
          </div>
        )}

        {/* Invite box */}
        <div className="mt-4 rounded-2xl border-2 border-[#1F6E6C]/45 bg-[#1F6E6C]/8 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#144D4C]">
                Shop Code ({shop.is_public ? 'Open Kitchen' : 'Share + Passkey privately'})
              </div>
              <div className="font-[var(--font-mono)] text-xl font-extrabold tracking-widest text-[#2B1B12]">
                {shop.shop_code}
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <BrassButton size="sm" variant="emerald" onClick={shareWhatsApp}>
                <MessageCircle className="h-3.5 w-3.5" /> WhatsApp
              </BrassButton>
              <BrassButton size="sm" variant="teal" onClick={() => void copyInvite()}>
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copied!' : 'Copy Link'}
              </BrassButton>
            </div>
          </div>
          <div className="mt-2 truncate font-[var(--font-mono)] text-[11px] text-[#3B5958]">{inviteUrl}</div>

          {isOwner && (
            <div className="mt-3 flex items-center justify-between gap-2 border-t border-[#1F6E6C]/20 pt-2.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#144D4C]">
                <Globe className="h-4 w-4" />
                <span>Open Kitchen (let solo visitors help without passkey)</span>
              </div>
              <button
                type="button"
                onClick={() => void setShopVisibility(!shop.is_public)}
                className={`rounded-full px-3 py-1 text-[10px] font-extrabold uppercase transition ${
                  shop.is_public ? 'bg-[#225A45] text-[#FBF3E4]' : 'bg-[#4E2F1E]/15 text-[#4E2F1E]'
                }`}
              >
                {shop.is_public ? 'ON' : 'OFF'}
              </button>
            </div>
          )}
        </div>

        {/* Crew roster & MVP analytics */}
        <div className="mt-5">
          <h3 className="text-xs font-extrabold uppercase tracking-wide text-[#5B3D28]">
            Crew Contribution & Roles ({members.length})
          </h3>
          <div className="mt-2 space-y-2">
            {members.map((m) => {
              const info = ROLE_INFO[m.role];
              const isMvp = m.player_id === mvpId;
              return (
                <div
                  key={m.player_id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#C59643]/50 bg-[#FFFBF2] px-3 py-2.5"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span
                        className="inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold text-[#FBF3E4]"
                        style={{ backgroundColor: info.color }}
                      >
                        {m.display_name.slice(0, 1).toUpperCase()}
                      </span>
                      <span className="truncate font-bold text-[#2B1B12]">{m.display_name}</span>
                      {isMvp && (
                        <span className="inline-flex items-center gap-0.5 rounded bg-[#E89B25]/25 px-1.5 py-0.5 text-[10px] font-extrabold text-[#8E5610]">
                          <Crown className="h-2.5 w-2.5" /> MVP
                        </span>
                      )}
                    </div>
                    <div className="mt-1 flex flex-wrap gap-x-3 text-[10px] font-semibold text-[#6B4A34]">
                      <span>{m.plates_served} served</span>
                      <span>{m.handis_sealed} sealed</span>
                      <span>{m.coals_fanned} fanned</span>
                      <span>+{formatRupees(m.rupees_earned)}</span>
                    </div>
                  </div>

                  {isOwner && m.role !== 'owner' ? (
                    <select
                      value={m.role}
                      onChange={(e) => void setMemberRole(m.player_id, e.target.value as ShopRole)}
                      className="rounded-lg border border-[#C59643] bg-[#FFF8EA] px-2 py-1 text-xs font-bold text-[#2B1B12]"
                    >
                      {ASSIGNABLE_ROLES.map((r) => (
                        <option key={r} value={r}>
                          {ROLE_INFO[r].label}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <span
                      className="rounded-lg px-2 py-1 text-[10px] font-extrabold text-[#FBF3E4]"
                      style={{ backgroundColor: info.color }}
                      title={info.perk}
                    >
                      {info.label}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Shared Task Board */}
        <div className="mt-5 border-t border-[#C59643]/40 pt-4">
          <h3 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wide text-[#5B3D28]">
            <CheckSquare className="h-3.5 w-3.5" /> Crew Task Board
          </h3>
          <div className="mt-2 flex gap-2">
            <input
              type="text"
              value={newTask}
              onChange={(e) => setNewTask(e.target.value)}
              maxLength={80}
              placeholder="e.g. Restock Basmati & seal Mutton Dum"
              className="flex-1 rounded-xl border border-[#C59643]/60 bg-[#FFFBF2] px-3 py-1.5 text-xs outline-none focus:border-[#1F6E6C]"
            />
            <BrassButton
              size="sm"
              variant="saffron"
              onClick={async () => {
                if (newTask.trim().length < 2) return;
                await addTask('custom', newTask.trim(), 2);
                setNewTask('');
              }}
            >
              <Plus className="h-3.5 w-3.5" /> Pin
            </BrassButton>
          </div>
          <div className="mt-2.5 space-y-1.5">
            {tasks.map((t) => (
              <div key={t.id} className="flex items-center justify-between gap-2 rounded-xl border border-[#C59643]/35 bg-[#FFFBF2] px-3 py-2 text-xs">
                <span className="font-semibold text-[#2B1B12]">{t.note}</span>
                <div className="flex gap-1.5">
                  {t.status === 'open' && (
                    <button
                      type="button"
                      onClick={() => void updateTaskStatus(t.id, 'claimed')}
                      className="rounded-md bg-[#1F6E6C]/15 px-2 py-0.5 text-[10px] font-bold text-[#144D4C]"
                    >
                      Claim
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void updateTaskStatus(t.id, 'done')}
                    className="rounded-md bg-[#225A45]/15 px-2 py-0.5 text-[10px] font-bold text-[#1B4A38]"
                  >
                    Done
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Owner Security Controls */}
        {isOwner && (
          <div className="mt-5 border-t border-[#C59643]/40 pt-4">
            <h3 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wide text-[#5B3D28]">
              <Lock className="h-3.5 w-3.5" /> Head Chef Passkey Controls
            </h3>
            <div className="mt-2 flex flex-wrap gap-2">
              <input
                type="password"
                value={newPasskey}
                onChange={(e) => setNewPasskey(e.target.value)}
                placeholder="New secret passkey (4+ chars)"
                className="flex-1 rounded-xl border border-[#C59643]/60 bg-[#FFFBF2] px-3 py-1.5 font-[var(--font-mono)] text-xs outline-none"
              />
              <BrassButton size="sm" variant="wood" disabled={secBusy} onClick={() => void handleRotatePasskey()}>
                Rotate Passkey
              </BrassButton>
              <BrassButton size="sm" variant={shop.invite_locked ? 'emerald' : 'terracotta'} disabled={secBusy} onClick={() => void handleToggleLock()}>
                {shop.invite_locked ? 'Unlock Invites' : 'Pause Invites'}
              </BrassButton>
            </div>
          </div>
        )}
      </ParchmentCard>
    </div>
  );
}
