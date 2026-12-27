import { useEffect, useRef } from 'react';
import { X, Download, Share2 } from 'lucide-react';
import { useShopStore } from '../../state/useShopStore';
import { computeRatingAvg, EMBLEM_META, formatRupees, TIER_INFO } from '../../lib/constants';
import { ParchmentCard } from '../common/ParchmentCard';
import { BrassButton } from '../common/BrassButton';

export function ShareShopCardModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { shop, branches, pushToast } = useShopStore();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!open || !shop || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = 800;
    const h = 420;
    canvas.width = w;
    canvas.height = h;

    // Warm golden-hour Deccan gradient
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#2B1B12');
    bg.addColorStop(0.55, '#4E2F1E');
    bg.addColorStop(1, '#7A3D1F');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Ornate brass border
    ctx.strokeStyle = '#F6BC46';
    ctx.lineWidth = 5;
    ctx.strokeRect(20, 20, w - 40, h - 40);
    ctx.strokeStyle = 'rgba(246, 188, 70, 0.35)';
    ctx.lineWidth = 2;
    ctx.strokeRect(30, 30, w - 60, h - 60);

    // Subtitle
    ctx.fillStyle = '#F6BC46';
    ctx.font = 'bold 16px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('DUM DARBAR · HYDERABADI BIRYANI CO-OP', 56, 76);

    // Emblem + Name
    const emblem = EMBLEM_META[shop.emblem]?.emoji ?? '🍲';
    ctx.font = 'bold 54px serif';
    ctx.fillText(emblem, 52, 146);

    ctx.fillStyle = '#FBF3E4';
    ctx.font = 'bold 42px Georgia, serif';
    ctx.fillText(shop.name.slice(0, 24), 124, 142);

    const tierInfo = TIER_INFO[shop.tier] ?? TIER_INFO[1];
    ctx.fillStyle = '#FFE27A';
    ctx.font = 'bold 18px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(`${tierInfo.badge} · ${tierInfo.name}${branches.length > 0 ? ` · 👑 Parent House (${branches.length})` : ''}`, 124, 174);

    // Stat pills
    const stats = [
      { label: 'PLATES SERVED', value: String(shop.plates_served) },
      { label: 'REVENUE', value: formatRupees(shop.total_revenue) },
      { label: 'RATING', value: `${computeRatingAvg(shop.rating_sum, shop.rating_count).toFixed(1)}★` },
      { label: 'SHOP CODE', value: shop.shop_code },
    ];
    stats.forEach((s, i) => {
      const bx = 56 + i * 176;
      const by = 224;
      ctx.fillStyle = 'rgba(251, 243, 228, 0.1)';
      ctx.fillRect(bx, by, 160, 96);
      ctx.strokeStyle = 'rgba(246, 188, 70, 0.45)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(bx, by, 160, 96);
      ctx.fillStyle = '#F6BC46';
      ctx.font = 'bold 11px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(s.label, bx + 14, by + 28);
      ctx.fillStyle = '#FBF3E4';
      ctx.font = 'bold 26px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(s.value, bx + 14, by + 68);
    });

    // Footer invite URL
    ctx.fillStyle = '#F6E9D2';
    ctx.font = '600 18px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(`Play free with friends: ${window.location.origin}/join/${shop.shop_code}`, 56, 368);
  }, [open, shop, branches.length]);

  if (!open || !shop) return null;

  const handleDownload = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `dum-darbar-${shop.shop_code.toLowerCase()}.png`;
    a.click();
    pushToast('Shop card downloaded! Ready to share on Reddit, X & WhatsApp.', 'emerald');
  };

  const handleShareText = async () => {
    const text = `Check out my biryani house "${shop.name}" on Dum Darbar! ${shop.plates_served} plates served (${formatRupees(shop.total_revenue)}, ${computeRatingAvg(shop.rating_sum, shop.rating_count).toFixed(1)}★) · Join: ${window.location.origin}/join/${shop.shop_code}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: shop.name, text });
      } else {
        await navigator.clipboard.writeText(text);
        pushToast('Share text copied to clipboard!', 'emerald');
      }
    } catch {
      // cancelled
    }
  };

  return (
    <div role="dialog" aria-modal="true" aria-label="Share Shop Card" className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A0E07]/70 p-4 backdrop-blur-sm">
      <ParchmentCard className="relative w-full max-w-2xl p-5">
        <button type="button" aria-label="Close" onClick={onClose} className="absolute right-4 top-4 rounded-lg p-1.5 text-[#6B4A34] hover:bg-[#2B1B12]/10">
          <X className="h-5 w-5" />
        </button>
        <h2 className="font-[var(--font-display)] text-2xl font-bold text-[#2B1B12]">Share Your Shop Card</h2>
        <p className="mt-0.5 text-xs text-[#6B4A34]">Post your rank & progress on Reddit, X, or WhatsApp.</p>

        <canvas ref={canvasRef} className="mt-4 w-full rounded-xl border-2 border-[#C59643] shadow-lg" />

        <div className="mt-4 flex flex-wrap justify-end gap-2">
          <BrassButton variant="teal" size="sm" onClick={() => void handleShareText()}>
            <Share2 className="h-4 w-4" /> Share Link
          </BrassButton>
          <BrassButton variant="saffron" size="sm" onClick={handleDownload}>
            <Download className="h-4 w-4" /> Download PNG
          </BrassButton>
        </div>
      </ParchmentCard>
    </div>
  );
}
