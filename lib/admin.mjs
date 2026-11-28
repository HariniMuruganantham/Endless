// The one admin account. Nobody else can be admin, whatever the database says, and nobody can register this email through the public sign up.
export const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'harinimurugananthamm@gmail.com').trim().toLowerCase();
export const isAdminEmail = e => typeof e === 'string' && e.trim().toLowerCase() === ADMIN_EMAIL;
export const roleOf = e => (isAdminEmail(e) ? 'admin' : 'user');
