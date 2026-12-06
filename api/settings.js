// PUT /api/settings : enregistre l'entête et les réglages du ticket (partagés entre tous les postes).
import { route, readBody, HttpError } from './_lib.js';

export default route({
  PUT: async (req, pool) => {
    const s = await readBody(req);
    if (!s || typeof s !== 'object' || Array.isArray(s) || JSON.stringify(s).length > 1_500_000) throw new HttpError(400, 'Réglages invalides');
    await pool.query('insert into settings (id,data) values (1,$1) on conflict (id) do update set data=excluded.data', [s]);
    return { ok: true };
  },
});
