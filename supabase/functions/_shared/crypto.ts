const encoder = new TextEncoder();

export const PBKDF2_ITERATIONS = 100_000;

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function fromHex(hex: string): Uint8Array {
  const clean = hex.trim();
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

export function generateSaltHex(byteLength = 16): string {
  const buf = new Uint8Array(byteLength);
  crypto.getRandomValues(buf);
  return toHex(buf);
}

export async function hashPasskey(passkey: string, saltHex: string): Promise<string> {
  const normalized = passkey.trim();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(normalized),
    { name: 'PBKDF2' },
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: fromHex(saltHex),
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return toHex(new Uint8Array(bits));
}

export function constantTimeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateShopCode(nameSeed = ''): string {
  const cleanSeed = nameSeed.toUpperCase().replace(/[^A-Z]/g, '');
  const randomBytes = new Uint8Array(6);
  crypto.getRandomValues(randomBytes);

  let prefix = '';
  for (let i = 0; i < 4; i++) {
    if (i < cleanSeed.length && i < 2) {
      prefix += cleanSeed[i];
    } else {
      prefix += CODE_CHARS[randomBytes[i] % CODE_CHARS.length];
    }
  }
  const suffix =
    CODE_CHARS[randomBytes[4] % CODE_CHARS.length] +
    CODE_CHARS[randomBytes[5] % CODE_CHARS.length];
  return `${prefix}-${suffix}`;
}
