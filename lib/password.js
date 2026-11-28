import { randomBytes, scrypt, timingSafeEqual } from 'crypto';
import { promisify } from 'util';
const kdf = promisify(scrypt);
export const hash = async pw => { const s = randomBytes(16); return `${s.toString('hex')}:${(await kdf(pw, s, 64)).toString('hex')}`; };
const DUMMY = `${'00'.repeat(16)}:${'00'.repeat(64)}`; // equalises timing for unknown emails
export const check = async (pw, stored) => {
  try { const [s, h] = (stored || DUMMY).split(':'); const ok = timingSafeEqual(await kdf(pw, Buffer.from(s, 'hex'), 64), Buffer.from(h, 'hex')); return ok && !!stored; }
  catch { return false; }
};
export const token = () => randomBytes(9).toString('base64url');
