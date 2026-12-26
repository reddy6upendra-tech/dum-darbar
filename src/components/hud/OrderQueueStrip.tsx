import { useEffect, useState } from 'react';
import { Clock, CheckCircle2, ChevronDown, ChevronUp, ClipboardList } from 'lucide-react';
import { useShopStore } from '../../state/useShopStore';
import { ARCHETYPE_META, RECIPE_EMOJI, formatDuration, formatRupees } from '../../lib/constants';
import type { CustomerOrder } from '../../lib/types';

export function OrderQueueStrip({ onServe }: { onServe: (order: CustomerOrder) => void }) {
  const { orders, jobs } = useShopStore();
  const [now, setNow] = useState(Date.now());
  const [expanded, setExpanded] = useState(() => window.innerWidth >= 640);

  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);

  if (orders.length === 0) return null;

  const readyByRecipe = new Map<string, number>();
  for (const j of jobs) {
    const isEffectivelyReady =
      j.stage === 'ready' || (j.stage === 'dum' && j.completes_at && new Date(j.completes_at).getTime() <= now);
    if (isEffectivelyReady && j.portions_left > 0) {
      readyByRecipe.set(j.recipe_key, (readyByRecipe.get(j.recipe_key) ?? 0) + j.portions_left);
    }
  }

  const readyCount = orders.filter((o) => o.items.every((it) => (readyByRecipe.get(it.recipe_key) ?? 0) >= it.qty)).length;

  return (
    <div className="pointer-events-auto flex flex-col items-start gap-1.5">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className={`deccan-glass flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold text-[#FBF3E4] shadow ${
          readyCount > 0 ? 'ring-2 ring-[#4ADE80]' : ''
        }`}
      >
        <ClipboardList className="h-3.5 w-3.5 text-[#F6BC46]" />
        <span>{orders.length} Orders</span>
        {readyCount > 0 && (
          <span className="rounded-md bg-[#225A45] px-1.5 py-0.5 text-[10px] font-extrabold text-[#86EFAC]">
            {readyCount} ready
          </span>
        )}
        {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
      </button>

      {expanded && (
        <div className="flex max-w-[calc(100vw-1.5rem)] gap-1.5 overflow-x-auto pb-1 pr-2 no-scrollbar sm:max-h-[calc(100vh-195px)] sm:w-56 sm:flex-col sm:overflow-y-auto sm:overflow-x-visible sm:pr-0">
          {orders.map((order) => {
            const secsLeft = Math.max(0, (new Date(order.expires_at).getTime() - now) / 1000);
            const urgent = secsLeft < 35;
            const canServe = order.items.every((it) => (readyByRecipe.get(it.recipe_key) ?? 0) >= it.qty);
            const arch = ARCHETYPE_META[order.customer_archetype];

            return (
              <button
                key={order.id}
                type="button"
                onClick={() => onServe(order)}
                className={`min-w-[178px] shrink-0 rounded-xl border-2 p-2 text-left shadow-md transition hover:-translate-y-0.5 sm:w-full ${
                  canServe
                    ? 'border-[#2E7559] bg-[#E8F6EE]'
                    : urgent
                    ? 'border-[#C75D3B] bg-[#FFF4EE]'
                    : 'border-[#C59643]/75 bg-[#FBF3E4]/95'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <div className="flex min-w-0 items-center gap-1">
                    <span className="truncate font-[var(--font-display)] text-xs font-bold text-[#2B1B12]">
                      {order.customer_name}
                    </span>
                    <span className={`shrink-0 rounded px-1 py-0.5 text-[8px] font-bold ${arch.badgeBg}`}>
                      {arch.label.split(' ')[0]}
                    </span>
                  </div>
                  <span className={`inline-flex shrink-0 items-center gap-0.5 text-[10px] font-bold tabular-nums ${urgent ? 'text-[#B04927]' : 'text-[#6B4A34]'}`}>
                    <Clock className="h-2.5 w-2.5" />
                    {formatDuration(secsLeft)}
                  </span>
                </div>

                {/* Clear Item Name + Qty + Ready progress */}
                <div className="mt-1.5 space-y-1">
                  {order.items.map((it, idx) => {
                    const have = readyByRecipe.get(it.recipe_key) ?? 0;
                    const met = have >= it.qty;
                    return (
                      <div
                        key={idx}
                        className={`flex items-center justify-between gap-1 rounded-lg px-1.5 py-0.5 text-[11px] font-bold ${
                          met ? 'bg-[#225A45]/12 text-[#1B4A38]' : 'bg-[#2B1B12]/6 text-[#2B1B12]'
                        }`}
                      >
                        <span className="truncate">
                          {RECIPE_EMOJI[it.recipe_key] ?? '🍲'} {it.qty}× {it.name}
                        </span>
                        <span className="shrink-0 text-[10px] font-extrabold tabular-nums">
                          {met ? '✓' : `${have}/${it.qty}`}
                        </span>
                      </div>
                    );
                  })}
                </div>

                <div className="mt-1.5 flex items-center justify-between border-t border-[#C59643]/25 pt-1 text-[10px]">
                  <span className="font-extrabold tabular-nums text-[#8E5610]">
                    {formatRupees(order.reward_rupees + order.bonus_tip)}
                  </span>
                  {canServe ? (
                    <span className="inline-flex items-center gap-0.5 rounded bg-[#225A45] px-1.5 py-0.5 font-extrabold text-[#FBF3E4]">
                      <CheckCircle2 className="h-3 w-3" /> Serve
                    </span>
                  ) : (
                    <span className="truncate pl-2 italic text-[#7A563B]">
                      {order.modifiers[0] ?? ''}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
