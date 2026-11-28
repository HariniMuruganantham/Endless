import { NextResponse } from 'next/server';
import { verify, COOKIE } from '@/lib/session';
const PUBLIC = ['/login', '/api/auth', '/api/health', '/manifest.webmanifest', '/sw.js', '/offline.html', '/icons'];
export async function proxy(req) {
  const { pathname } = req.nextUrl, api = pathname.startsWith('/api/');
  // CSRF: browsers always send Origin on cross-site writes; it must match our host.
  if (!['GET', 'HEAD'].includes(req.method)) {
    const o = req.headers.get('origin');
    if (o && new URL(o).host !== req.headers.get('host')) return NextResponse.json({ error: 'Bad origin' }, { status: 403 });
  }
  if (PUBLIC.some(p => pathname === p || pathname.startsWith(p + '/'))) return NextResponse.next();
  if (await verify(req.cookies.get(COOKIE)?.value)) return NextResponse.next();
  return api ? NextResponse.json({ error: 'Not signed in' }, { status: 401 }) : NextResponse.redirect(new URL('/login', req.url));
}
export const config = { matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'] };
