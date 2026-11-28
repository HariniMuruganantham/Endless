CREATE TABLE IF NOT EXISTS users (id SERIAL PRIMARY KEY, email TEXT UNIQUE NOT NULL, pw TEXT NOT NULL, created_at TIMESTAMPTZ DEFAULT now())
-- next
ALTER TABLE users ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'user', ADD COLUMN IF NOT EXISTS disabled BOOLEAN NOT NULL DEFAULT false, ADD COLUMN IF NOT EXISTS last_seen TIMESTAMPTZ, ADD COLUMN IF NOT EXISTS sv INT NOT NULL DEFAULT 0, ADD COLUMN IF NOT EXISTS must_change BOOLEAN NOT NULL DEFAULT false
-- next
UPDATE users SET role = 'admin' WHERE id = (SELECT MIN(id) FROM users) AND NOT EXISTS (SELECT 1 FROM users WHERE role = 'admin')
-- next
CREATE TABLE IF NOT EXISTS books (id SERIAL PRIMARY KEY, title TEXT NOT NULL, author TEXT, description TEXT, cover_url TEXT, cover_data TEXT, pages INT, status TEXT NOT NULL DEFAULT 'tbr', rating INT, review TEXT, custom JSONB NOT NULL DEFAULT '{}', finished_at TIMESTAMPTZ, layout JSONB NOT NULL DEFAULT '{"mode":"spine"}', created_at TIMESTAMPTZ DEFAULT now())
-- next
ALTER TABLE books ADD COLUMN IF NOT EXISTS color TEXT, ADD COLUMN IF NOT EXISTS spine_data TEXT, ADD COLUMN IF NOT EXISTS user_id INT REFERENCES users(id) ON DELETE CASCADE
-- next
UPDATE books SET user_id = (SELECT MIN(id) FROM users) WHERE user_id IS NULL AND EXISTS (SELECT 1 FROM users)
-- next
CREATE INDEX IF NOT EXISTS books_user_idx ON books (user_id)
-- next
CREATE TABLE IF NOT EXISTS decor (id TEXT NOT NULL, kind TEXT NOT NULL, x REAL, y REAL, z INT DEFAULT 10, size REAL DEFAULT 1)
-- next
ALTER TABLE decor ADD COLUMN IF NOT EXISTS img TEXT, ADD COLUMN IF NOT EXISTS user_id INT REFERENCES users(id) ON DELETE CASCADE
-- next
ALTER TABLE decor DROP CONSTRAINT IF EXISTS decor_pkey
-- next
UPDATE decor SET user_id = (SELECT MIN(id) FROM users) WHERE user_id IS NULL AND EXISTS (SELECT 1 FROM users)
-- next
CREATE UNIQUE INDEX IF NOT EXISTS decor_user_id_idx ON decor (user_id, id)
-- next
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value JSONB NOT NULL)
-- next
CREATE TABLE IF NOT EXISTS user_settings (user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE, key TEXT NOT NULL, value JSONB NOT NULL, PRIMARY KEY (user_id, key))
-- next
INSERT INTO user_settings (user_id, key, value) SELECT (SELECT MIN(id) FROM users), key, value FROM settings WHERE key = 'fields' AND EXISTS (SELECT 1 FROM users) ON CONFLICT DO NOTHING
-- next
DELETE FROM settings WHERE key = 'fields' AND EXISTS (SELECT 1 FROM users)
-- next
CREATE TABLE IF NOT EXISTS invites (code TEXT PRIMARY KEY, note TEXT, created_by INT, created_at TIMESTAMPTZ DEFAULT now(), expires_at TIMESTAMPTZ, used_at TIMESTAMPTZ, used_by INT)
-- next
CREATE TABLE IF NOT EXISTS events (id BIGSERIAL PRIMARY KEY, user_id INT, kind TEXT NOT NULL, at TIMESTAMPTZ NOT NULL DEFAULT now())
-- next
CREATE INDEX IF NOT EXISTS events_at_idx ON events (at)
-- next
CREATE TABLE IF NOT EXISTS login_attempts (ip TEXT NOT NULL, at TIMESTAMPTZ DEFAULT now())

-- next
ALTER TABLE decor ADD COLUMN IF NOT EXISTS design INT NOT NULL DEFAULT 0
