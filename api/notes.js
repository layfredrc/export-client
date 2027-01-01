// /api/notes : notes de restaurant émises (fiches repas).
//   GET  ?limit=  → dernières notes, la plus récente d'abord
//   POST { id, site: {id,…}, note }  → numéro définitif, à la suite, sans trou, par établissement et par année
import { route, readBody, HttpError } from './_lib.js';

export default route({
  GET: async (req, pool) => {
    const limit = Math.min(500, Math.max(1, Number(new URL(req.url, 'http://x').searchParams.get('limit')) || 200));
    const r = await pool.query('select data from notes order by created desc limit $1', [limit]);
    return { notes: r.rows.map(x => x.data) };
  },
  POST: async (req, pool) => {
    const b = await readBody(req);
    const id = String(b?.id ?? '').slice(0, 64);
    const siteId = String(b?.site?.id ?? '').slice(0, 64);
    if (!id || !siteId || !b.note || typeof b.note !== 'object') throw new HttpError(400, 'Note invalide');
    if (JSON.stringify(b).length > 200_000) throw new HttpError(400, 'Note trop longue');
    const client = await pool.connect();
    try {
      await client.query('begin');
      const again = await client.query('select data from notes where id=$1', [id]);
      if (again.rows[0]) { await client.query('commit'); return again.rows[0].data; } // envoi répété : même note
      const year = new Date().getFullYear();
      await client.query('select pg_advisory_xact_lock(hashtext($1))', [`notes:${siteId}:${year}`]);
      const { rows } = await client.query('select coalesce(max(seq),0)+1 as seq from notes where site=$1 and year=$2', [siteId, year]);
      const seq = rows[0].seq;
      const number = `${year}-${String(seq).padStart(4, '0')}`;
      const created = new Date().toISOString();
      const data = { ...b.note, id, number, created, site: b.site };
      await client.query('insert into notes (id,site,year,seq,number,created,data) values ($1,$2,$3,$4,$5,$6,$7)', [id, siteId, year, seq, number, created, data]);
      await client.query('commit');
      return data;
    } catch (e) {
      await client.query('rollback').catch(() => {});
      throw e;
    } finally {
      client.release();
    }
  },
});
