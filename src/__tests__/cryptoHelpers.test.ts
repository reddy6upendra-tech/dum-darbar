import { describe, expect, it } from 'vitest';

function constantTimeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

describe('Passkey security primitives', () => {
  it('compares hex hashes in constant time', () => {
    expect(constantTimeEqualHex('deadbeef', 'deadbeef')).toBe(true);
    expect(constantTimeEqualHex('deadbeef', 'deadbeee')).toBe(false);
    expect(constantTimeEqualHex('abc', 'abcd')).toBe(false);
  });

  it('hashes with PBKDF2-SHA256 deterministically given same salt', async () => {
    const enc = new TextEncoder();
    const salt = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16]);
    const derive = async (pw: string) => {
      const mat = await crypto.subtle.importKey('raw', enc.encode(pw), { name: 'PBKDF2' }, false, ['deriveBits']);
      const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 10000, hash: 'SHA-256' }, mat, 256);
      return Array.from(new Uint8Array(bits)).map((b) => b.toString(16).padStart(2, '0')).join('');
    };
    const h1 = await derive('charminar-spice');
    const h2 = await derive('charminar-spice');
    const h3 = await derive('wrong-key');
    expect(constantTimeEqualHex(h1, h2)).toBe(true);
    expect(constantTimeEqualHex(h1, h3)).toBe(false);
  });
});
