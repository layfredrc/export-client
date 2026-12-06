// POST /api/import : { mode: "replace" | "merge", clients: [...] }
// "replace" remplace toute la liste ; "merge" ajoute ou met à jour par id.
import { route, readBody, clean, upsertMany, HttpError } from './_lib.js';

export default route({
  POST: async (req, pool) => {
    const { mode, clients } = await readBody(req);
    if (!Array.isArray(clients) || clients.length > 20000) throw new HttpError(400, 'Liste de clients invalide');
    const list = [...new Map(clients.map(clean).map(c => [c.id, c])).values()];
    const q = await pool.connect();
    try {
      await q.query('begin');
      if (mode === 'replace') await q.query('truncate clients');
      for (let i = 0; i < list.length; i += 1000) await upsertMany(q, list.slice(i, i + 1000));
      await q.query('commit');
    } catch (e) {
      await q.query('rollback');
      throw e;
    } finally {
      q.release();
    }
    return { ok: true, count: list.length };
  },
});
