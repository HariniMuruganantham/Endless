import { db } from '@/lib/db';
import { getAdmin } from '@/lib/auth';
export const dynamic = 'force-dynamic';
export async function GET(req) {
  const a = await getAdmin(req); if (a.res) return a.res;
  const q = (t, p) => db().query(t, p);
  const [[users], [books], series, decor, ratings, [sec], [dbs], [inv]] = await Promise.all([
    q(`SELECT count(*)::int total, count(*) FILTER (WHERE last_seen > now() - interval '1 day')::int dau, count(*) FILTER (WHERE last_seen > now() - interval '7 days')::int wau,
       count(*) FILTER (WHERE last_seen > now() - interval '30 days')::int mau, count(*) FILTER (WHERE created_at > now() - interval '7 days')::int new7,
       count(*) FILTER (WHERE created_at > now() - interval '30 days')::int new30, count(*) FILTER (WHERE disabled)::int disabled, count(*) FILTER (WHERE role = 'admin')::int admins,
       count(*) FILTER (WHERE last_seen > now() - interval '7 days' AND created_at < now() - interval '7 days')::int returning7 FROM users`),
    q(`SELECT count(*)::int total, count(*) FILTER (WHERE status = 'finished')::int finished, count(*) FILTER (WHERE status = 'tbr')::int tbr,
       count(*) FILTER (WHERE review IS NOT NULL AND review <> '')::int reviews, round(avg(rating)::numeric, 2)::float avg_rating FROM books`),
    q(`SELECT to_char(d, 'YYYY-MM-DD') AS day,
       (SELECT count(*)::int FROM users u WHERE u.created_at::date = d::date) AS signups,
       (SELECT count(DISTINCT user_id)::int FROM events e WHERE e.at::date = d::date AND e.kind IN ('login','session')) AS active,
       (SELECT count(*)::int FROM events e WHERE e.at::date = d::date AND e.kind = 'session') AS sessions,
       (SELECT count(*)::int FROM events e WHERE e.at::date = d::date AND e.kind = 'book_finish') AS finished,
       (SELECT count(*)::int FROM events e WHERE e.at::date = d::date AND e.kind IN ('login_fail','invite_fail')) AS failed
       FROM generate_series(current_date - 29, current_date, interval '1 day') d ORDER BY d`),
    q('SELECT kind, count(*)::int n FROM decor GROUP BY kind ORDER BY n DESC LIMIT 8'),
    q('SELECT rating, count(*)::int n FROM books WHERE rating IS NOT NULL GROUP BY rating ORDER BY rating'),
    q(`SELECT (SELECT count(*)::int FROM events WHERE kind IN ('login_fail','invite_fail') AND at > now() - interval '1 day') failed24,
       (SELECT count(*)::int FROM (SELECT ip FROM login_attempts WHERE at > now() - interval '15 minutes' GROUP BY ip HAVING count(*) >= 5) t) locked`),
    q('SELECT pg_database_size(current_database())::float AS bytes'),
    q('SELECT count(*)::int open_invites FROM invites WHERE used_at IS NULL AND (expires_at IS NULL OR expires_at > now())'),
  ]);
  return Response.json({ users, books, series, decor, ratings, security: sec, dbBytes: dbs.bytes, openInvites: inv.open_invites });
}
