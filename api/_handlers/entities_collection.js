import { ensureSchema } from '../_lib/db.js';
import { getAuth, sendJson, readBody } from '../_lib/auth.js';
import { listRows, createRow, bulkCreate, auditTax } from '../_lib/entities.js';
import { recalcAllAccounts } from '../_lib/hooks.js';
import { expandRecurrence } from '../_lib/recurrence.js';

export default async function handler(req, res) {
  try {
    await ensureSchema();
    const auth = getAuth(req);
    if (!auth) return sendJson(res, 401, { error: 'Nao autenticado' });
    const entity = req.query.entity;
    const owner = auth.sub;

    if (req.method === 'GET') {
      const filters = { ...req.query };
      delete filters.entity;
      const rows = await listRows(entity, owner, filters);
      return sendJson(res, 200, rows);
    }

    if (req.method === 'POST') {
      const body = await readBody(req);
      let result;
      if (Array.isArray(body)) {
        result = await bulkCreate(entity, owner, body);
      } else if (Array.isArray(body._bulk)) {
        result = await bulkCreate(entity, owner, body._bulk);
      } else {
        result = await createRow(entity, owner, entity === 'Transaction' && Number(body.recurrence_count) > 1 ? { ...body, tags: [...new Set([...(Array.isArray(body.tags) ? body.tags : []), 'recorrencia'])], recurrence_index: 1 } : body);
        if (entity === 'Transaction') { const kids = await expandRecurrence(owner, result); if (kids.length) result = { ...result, occurrences: kids.length + 1 }; }
      }
      if (entity === 'Transaction' || entity === 'Account') await recalcAllAccounts(owner);
      for (const r of (Array.isArray(result) ? result : [result])) await auditTax(entity, owner, 'create', r);
      return sendJson(res, 201, result);
    }

    return sendJson(res, 405, { error: 'Metodo nao permitido' });
  } catch (e) {
    return sendJson(res, 500, { error: e.message });
  }
}
