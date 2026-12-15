/** Minimal JWT helpers (decoding only — signature is verified by the backend). */

export interface JwtPayload {
  sub: string;
  rol?: string;
  exp?: number; // seconds since epoch
  [key: string]: unknown;
}

function base64UrlDecode(input: string): string {
  const b64 = input.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(input.length / 4) * 4, '=');
  return decodeURIComponent(
    Array.from(atob(b64), (c) => '%' + c.charCodeAt(0).toString(16).padStart(2, '0')).join(''),
  );
}

export function base64UrlEncode(obj: unknown): string {
  const bytes = new TextEncoder().encode(JSON.stringify(obj));
  return btoa(String.fromCharCode(...bytes)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
}

export function decodeJwt(token: string): JwtPayload | null {
  try {
    const [, payload] = token.split('.');
    return payload ? (JSON.parse(base64UrlDecode(payload)) as JwtPayload) : null;
  } catch {
    return null;
  }
}

export function isJwtExpired(token: string): boolean {
  const p = decodeJwt(token);
  if (!p) return true;
  return typeof p.exp === 'number' && p.exp * 1000 <= Date.now();
}
