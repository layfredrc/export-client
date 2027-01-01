// Outils partagés par les routes /api (les fichiers commençant par _ ne sont pas des routes sur Vercel).
import pg from 'pg';
import { timingSafeEqual, createHash } from 'node:crypto';

const url = process.env.DATABASE_URL || process.env.POSTGRES_URL || process.env.STORAGE_URL;
let pool, ready;

export const FIELDS = ['prenom', 'nom', 'tel', 'email', 'adresse', 'ville', 'cp', 'commentaire', 'cree'];

export function db() {
  if (!url) throw new HttpError(500, 'Base de données non configurée (DATABASE_URL manquant)');
  if (!pool) {
    const local = /@(localhost|127\.0\.0\.1)|host=\//.test(url);
    pool = new pg.Pool({ connectionString: url, max: 3, ssl: local ? false : { rejectUnauthorized: false } });
  }
  ready ??= pool.query(`
    create table if not exists clients (
      id text primary key,
      prenom text not null default '', nom text not null default '', tel text not null default '',
      email text not null default '', adresse text not null default '', ville text not null default '',
      cp text not null default '', commentaire text not null default '', cree text not null default '',
      updated_at timestamptz not null default now()
    );
    create table if not exists settings (id int primary key default 1, data jsonb not null);
    create table if not exists notes (
      id text primary key, site text not null, year int not null, seq int not null,
      number text not null, created timestamptz not null default now(), data jsonb not null,
      unique (site, year, seq)
    );
  `).catch(e => { ready = null; throw e; });
  return ready.then(() => pool);
}

export class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }

const h = s => createHash('sha256').update(String(s)).digest();
export function checkAuth(req) {
  const expected = process.env.APP_PASSWORD;
  if (!expected) throw new HttpError(500, 'Mot de passe non configuré (APP_PASSWORD manquant)');
  const given = req.headers['x-app-password'] || '';
  if (!timingSafeEqual(h(given), h(expected))) throw new HttpError(401, 'Mot de passe incorrect');
}

export async function readBody(req) {
  if (req.body !== undefined) return typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body;
  let raw = '';
  for await (const chunk of req) raw += chunk;
  return raw ? JSON.parse(raw) : {};
}

export function clean(c) {
  const o = { id: String(c?.id ?? '').slice(0, 64) };
  if (!o.id) throw new HttpError(400, 'Client sans identifiant');
  for (const k of FIELDS) o[k] = String(c[k] ?? '').slice(0, 2000);
  return o;
}

export function send(res, status, data) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(data));
}

// Enveloppe chaque route : authentification, connexion à la base, erreurs propres.
export const route = methods => async (req, res) => {
  try {
    const fn = methods[req.method];
    if (!fn) return send(res, 405, { error: 'Méthode non autorisée' });
    checkAuth(req);
    send(res, 200, await fn(req, await db()));
  } catch (e) {
    const status = e.status || (e instanceof SyntaxError ? 400 : 500);
    if (status === 500) console.error(e);
    send(res, status, { error: e.status ? e.message : 'Erreur serveur' });
  }
};

// Insertion / mise à jour de plusieurs clients en une requête.
export async function upsertMany(q, list) {
  if (!list.length) return;
  const cols = ['id', ...FIELDS];
  await q.query(
    `insert into clients (${cols.join(',')})
     select * from unnest(${cols.map((_, i) => `$${i + 1}::text[]`).join(',')})
     on conflict (id) do update set ${FIELDS.map(k => `${k}=excluded.${k}`).join(',')}, updated_at=now()`,
    cols.map(k => list.map(c => c[k])));
}
