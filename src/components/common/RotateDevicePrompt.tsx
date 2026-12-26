import { useEffect, useState } from 'react';
import { RotateCw, Maximize2 } from 'lucide-react';
import { BrassButton } from './BrassButton';

export function RotateDevicePrompt() {
  const [needsRotate, setNeedsRotate] = useState(false);
  const [dismissed, setDismissed] = useState(() => {
    try {
      return sessionStorage.getItem('dum_darbar_portrait_ok') === '1';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const check = () => {
      const isNarrowPortrait = window.innerWidth < 768 && window.innerHeight > window.innerWidth;
      setNeedsRotate(isNarrowPortrait);
    };
    check();
    window.addEventListener('resize', check);
    window.addEventListener('orientationchange', check);
    return () => {
      window.removeEventListener('resize', check);
      window.removeEventListener('orientationchange', check);
    };
  }, []);

  if (!needsRotate || dismissed) return null;

  // Never stack on top of an active modal dialog (avoids modal lockup!)
  const modalOpen = typeof document !== 'undefined' && document.querySelector('[role="dialog"]') !== null;
  if (modalOpen) return null;

  const lockLandscape = async () => {
    try {
      if (document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen();
      }
      const orient = screen.orientation as ScreenOrientation & { lock?: (mode: string) => Promise<void> };
      if (orient?.lock) {
        await orient.lock('landscape');
      }
    } catch {
      // iOS Safari & desktop windows don't allow programmatic lock; users rotate manually
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-[#1A0E07]/92 p-6 text-center backdrop-blur-md">
      <div className="parchment-surface brass-frame max-w-xs rounded-3xl p-6">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-[#F6BC46] to-[#C75D3B] text-[#2B1B12] shadow-lg">
          <RotateCw className="h-8 w-8 animate-pulse" />
        </div>
        <h2 className="mt-4 font-[var(--font-display)] text-2xl font-bold text-[#2B1B12]">
          Rotate for Best View
        </h2>
        <p className="mt-2 text-xs leading-relaxed text-[#5B3D28]">
          Dum Darbar plays best in <strong>landscape mode</strong> so you can see the whole biryani courtyard, guests, and friends together.
        </p>
        <div className="mt-5 flex flex-col gap-2">
          <BrassButton variant="saffron" size="md" onClick={() => void lockLandscape()}>
            <Maximize2 className="h-4 w-4" /> Fullscreen Landscape
          </BrassButton>
          <button
            type="button"
            onClick={() => {
              setDismissed(true);
              try {
                sessionStorage.setItem('dum_darbar_portrait_ok', '1');
              } catch {
                // ignore
              }
            }}
            className="rounded-xl py-2 text-xs font-bold text-[#6B4A34] underline"
          >
            Play in Portrait Anyway
          </button>
        </div>
      </div>
    </div>
  );
}
