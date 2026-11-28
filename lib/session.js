// Signed session cookie using Web Crypto, so it works in the proxy and route handlers alike.
const enc = new TextEncoder();
const key = () => {
  if (!process.env.AUTH_SECRET || process.env.AUTH_SECRET.length < 32) throw new Error('AUTH_SECRET must be set (32+ chars)');
  return crypto.subtle.importKey('raw', enc.encode(process.env.AUTH_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
};
const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const mac = async body => b64(await crypto.subtle.sign('HMAC', await key(), enc.encode(body)));
export const COOKIE = 'session', MAX_AGE = 60 * 60 * 24 * 7;
// sv is the user's session version. Changing a password or resetting it bumps sv and signs every device out.
export async function sign(uid, sv = 0) {
  const body = b64(enc.encode(JSON.stringify({ uid, sv, exp: Date.now() + MAX_AGE * 1000 })));
  return `${body}.${await mac(body)}`;
}
export async function verify(token) {
  try {
    const [body, sig] = (token || '').split('.');
    const want = await mac(body);
    if (!sig || sig.length !== want.length) return null;
    let diff = 0; for (let i = 0; i < want.length; i++) diff |= want.charCodeAt(i) ^ sig.charCodeAt(i);
    if (diff) return null;
    const p = JSON.parse(atob(body.replace(/-/g, '+').replace(/_/g, '/')));
    return p.exp > Date.now() ? p : null;
  } catch { return null; }
}
export const cookie = (value, maxAge) =>
  `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${process.env.NODE_ENV === 'production' ? '; Secure' : ''}`;
