// GET /api/data : tous les clients + réglages de l'entête.
import { route } from './_lib.js';

export default route({
  GET: async (req, pool) => {
    const [c, s] = await Promise.all([
      pool.query('select id,prenom,nom,tel,email,adresse,ville,cp,commentaire,cree from clients'),
      pool.query('select data from settings where id=1'),
    ]);
    return { clients: c.rows, settings: s.rows[0]?.data ?? null };
  },
});
