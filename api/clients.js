// PUT    /api/clients     : crée ou met à jour un client (corps : le client)
// DELETE /api/clients?id= : supprime un client
import { route, readBody, clean, upsertMany, HttpError } from './_lib.js';

export default route({
  PUT: async (req, pool) => {
    await upsertMany(pool, [clean(await readBody(req))]);
    return { ok: true };
  },
  DELETE: async (req, pool) => {
    const id = new URL(req.url, 'http://x').searchParams.get('id');
    if (!id) throw new HttpError(400, 'id manquant');
    await pool.query('delete from clients where id=$1', [id]);
    return { ok: true };
  },
});
