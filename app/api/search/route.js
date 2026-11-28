// Free, keyless lookups: Google Books first (has descriptions), Open Library as backup.
import { getUser } from '@/lib/auth';
export const dynamic = 'force-dynamic';
const get = async u => { try { const r = await fetch(u, { headers: { 'User-Agent': 'my-library/1.0' } }); return r.ok ? await r.json() : null; } catch { return null; } };
async function google(q) {
  const j = await get(`https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(q)}&maxResults=8&printType=books`);
  return (j?.items || []).map(({ volumeInfo: v }) => ({
    title: v.title + (v.subtitle ? `: ${v.subtitle}` : ''), author: (v.authors || []).join(', '),
    description: (v.description || '').replace(/<[^>]+>/g, ' ').trim(), pages: v.pageCount || null,
    cover_url: v.imageLinks?.thumbnail?.replace('http://', 'https://') || null }));
}
async function openlib(q) {
  const j = await get(`https://openlibrary.org/search.json?q=${encodeURIComponent(q)}&limit=6&fields=key,title,author_name,number_of_pages_median,cover_i`);
  return Promise.all((j?.docs || []).map(async d => {
    const w = await get(`https://openlibrary.org${d.key}.json`);
    const desc = typeof w?.description === 'string' ? w.description : w?.description?.value || '';
    return { title: d.title, author: (d.author_name || []).join(', '), description: desc, pages: d.number_of_pages_median || null,
      cover_url: d.cover_i ? `https://covers.openlibrary.org/b/id/${d.cover_i}-M.jpg` : null };
  }));
}
export async function GET(req) {
  const a = await getUser(req); if (a.res) return a.res;
  const q = new URL(req.url).searchParams.get('q')?.trim().slice(0, 100);
  if (!q || q.length < 3) return Response.json([]);
  let res = await google(q);
  if (res.length < 3) res = [...res, ...(await openlib(q))];
  const seen = new Set();
  return Response.json(res.filter(b => { const k = (b.title + b.author).toLowerCase(); return !seen.has(k) && seen.add(k); }).slice(0, 8));
}
