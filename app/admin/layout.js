import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { db } from '@/lib/db';
import { verify, COOKIE } from '@/lib/session';
export const dynamic = 'force-dynamic';
// Server-side gate for the whole /admin area. Only an enabled user whose role in the database is "admin" gets in.
// Everyone else is sent to the home page before any admin page code is delivered to the browser.
export default async function AdminLayout({ children }) {
  const s = await verify((await cookies()).get(COOKIE)?.value);
  const [u] = s ? await db().query('SELECT role, disabled, sv FROM users WHERE id = $1', [s.uid]) : [];
  if (!u || u.disabled || u.sv !== (s.sv ?? 0) || u.role !== 'admin') redirect('/');
  return children;
}
