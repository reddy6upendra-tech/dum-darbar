import { useState } from 'react';
import { MessageCircle, UserPlus, Send } from 'lucide-react';
import { useShopStore } from '../../state/useShopStore';
import { EMOTES, ROLE_INFO } from '../../lib/constants';

export function CrewPresenceBar({ onOpenInvite }: { onOpenInvite: () => void }) {
  const { onlineChefs, broadcastEmote } = useShopStore();
  const [chatOpen, setChatOpen] = useState(false);
  const [msg, setMsg] = useState('');

  const sendMsg = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = msg.trim().slice(0, 36);
    if (!clean) return;
    broadcastEmote(clean);
    setMsg('');
    setChatOpen(false);
  };

  return (
    <div className="pointer-events-auto flex flex-col items-end gap-1.5">
      <div className="flex items-center gap-1.5">
        <div className="deccan-glass flex items-center -space-x-1.5 rounded-xl px-1.5 py-1">
          {onlineChefs.slice(0, 4).map((chef) => (
            <div
              key={chef.playerId}
              title={`${chef.displayName} · ${ROLE_INFO[chef.role]?.label ?? chef.role}`}
              className="flex h-6 w-6 items-center justify-center rounded-full border-2 border-[#FBF3E4] text-[10px] font-bold text-[#FBF3E4] shadow"
              style={{ backgroundColor: ROLE_INFO[chef.role]?.color ?? '#1F6E6C' }}
            >
              {chef.displayName.slice(0, 1).toUpperCase()}
            </div>
          ))}
          <button
            type="button"
            onClick={onOpenInvite}
            aria-label="Invite friends"
            className="ml-1.5 flex h-6 items-center gap-1 rounded-lg bg-[#E89B25] px-2 text-[10px] font-extrabold text-[#2B1B12] transition hover:brightness-110"
          >
            <UserPlus className="h-3 w-3" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => setChatOpen((v) => !v)}
          aria-label="Crew chat and pings"
          className="deccan-glass flex h-8 w-8 items-center justify-center rounded-xl text-[#F6BC46] transition hover:scale-105"
        >
          <MessageCircle className="h-4 w-4" />
        </button>
      </div>

      {chatOpen && (
        <div className="deccan-glass flex w-60 flex-col gap-2 rounded-2xl p-2.5 shadow-2xl">
          <div className="grid grid-cols-2 gap-1.5">
            {EMOTES.slice(0, 4).map((em) => (
              <button
                key={em.key}
                type="button"
                onClick={() => {
                  broadcastEmote(em.label);
                  setChatOpen(false);
                }}
                className="rounded-lg border border-[#C59643]/40 bg-[#4E2F1E]/80 px-2 py-1 text-[10px] font-bold text-[#FBF3E4] transition hover:border-[#F6BC46]"
              >
                {em.label}
              </button>
            ))}
          </div>
          <form onSubmit={sendMsg} className="flex gap-1.5">
            <input
              type="text"
              value={msg}
              onChange={(e) => setMsg(e.target.value)}
              maxLength={36}
              placeholder="Shout to crew…"
              className="min-w-0 flex-1 rounded-lg border border-[#C59643]/50 bg-[#FFFBF2] px-2 py-1 text-[11px] font-medium text-[#2B1B12] outline-none"
            />
            <button
              type="submit"
              aria-label="Send shout"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#E89B25] text-[#2B1B12]"
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
