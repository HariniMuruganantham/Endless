import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { db } from '@/lib/db';
import { verify, COOKIE } from '@/lib/session';
import { isAdminEmail } from '@/lib/admin.mjs';
export const dynamic = 'force-dynamic';
// Server-side gate for the whole /admin area. Only an enabled user whose email is the admin email gets in.
// Everyone else is sent to the home page before any admin page code is delivered to the browser.
export default async function AdminLayout({ children }) {
  const s = await verify((await cookies()).get(COOKIE)?.value);
  const [u] = s ? await db().query('SELECT email, disabled, sv FROM users WHERE id = $1', [s.uid]) : [];
  if (!u || u.disabled || u.sv !== (s.sv ?? 0) || !isAdminEmail(u.email)) redirect('/');
  return children;
}
