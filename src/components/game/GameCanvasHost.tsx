import { useEffect, useRef } from 'react';
import { DumDarbarEngine, type EngineCallbacks, type EngineSnapshot } from '../../game/DumDarbarEngine';
import type { EngineEvent } from '../../state/useShopStore';
import type { SectorKey } from '../../lib/types';

interface GameCanvasHostProps {
  snapshot: EngineSnapshot;
  callbacks: EngineCallbacks;
  heroMode?: boolean;
  focusSector?: { key: SectorKey; seq: number } | null;
  zoomSignal?: { factor: number; seq: number } | null;
  lastEvent?: EngineEvent | null;
  className?: string;
}

export function GameCanvasHost({
  snapshot,
  callbacks,
  heroMode = false,
  focusSector,
  zoomSignal,
  lastEvent,
  className = '',
}: GameCanvasHostProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<DumDarbarEngine | null>(null);
  const callbacksRef = useRef(callbacks);
  callbacksRef.current = callbacks;

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;

    const engine = new DumDarbarEngine(
      el,
      {
        onSelectHandiSlot: (s, x, y) => callbacksRef.current.onSelectHandiSlot(s, x, y),
        onSelectPantry: () => callbacksRef.current.onSelectPantry(),
        onSelectFarm: (i, x, y) => callbacksRef.current.onSelectFarm(i, x, y),
        onSelectOrder: (o) => callbacksRef.current.onSelectOrder(o),
        onSelectDelivery: () => callbacksRef.current.onSelectDelivery(),
        onSelectUpgrades: () => callbacksRef.current.onSelectUpgrades(),
        onSelectBranch: (slot) => callbacksRef.current.onSelectBranch?.(slot),
        onMoveChef: (gx, gy) => callbacksRef.current.onMoveChef(gx, gy),
      },
      heroMode
    );
    engineRef.current = engine;
    void engine.init().then(() => {
      engine.updateSnapshot(snapshot);
    });

    return () => {
      engine.destroy();
      engineRef.current = null;
    };
    // Mount once per mode
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [heroMode]);

  useEffect(() => {
    engineRef.current?.updateSnapshot(snapshot);
  }, [snapshot]);

  useEffect(() => {
    if (focusSector) {
      engineRef.current?.focusSector(focusSector.key);
    }
  }, [focusSector]);

  useEffect(() => {
    if (zoomSignal) {
      engineRef.current?.zoomBy(zoomSignal.factor);
    }
  }, [zoomSignal]);

  useEffect(() => {
    if (lastEvent) {
      engineRef.current?.handleEvent(lastEvent);
    }
  }, [lastEvent]);

  return <div ref={hostRef} className={`h-full w-full overflow-hidden select-none touch-none ${className}`} />;
}
