export type HapticKind = 'tap' | 'seal' | 'ready' | 'serve' | 'rush' | 'error';

const PATTERNS: Record<HapticKind, number | number[]> = {
  tap: 10,
  seal: [18, 28, 18],
  ready: [25, 40, 35],
  serve: [20, 20, 45],
  rush: [40, 30, 40, 30, 60],
  error: [55, 40, 55],
};

export function triggerHaptic(kind: HapticKind): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(PATTERNS[kind]);
    }
  } catch {
    // silently ignore unsupported browsers / iOS Safari
  }
}
