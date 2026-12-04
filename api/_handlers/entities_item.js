import { db, ensureSchema } from '../_lib/db.js';
import { getAuth, sendJson, readBody } from '../_lib/auth.js';
import { getRow, updateRow, deleteRow, auditTax } from '../_lib/entities.js';
import { recalcAllAccounts } from '../_lib/hooks.js';

export default async function handler(req, res) {
  try {
    await ensureSchema();
    const auth = getAuth(req);
    if (!auth) return sendJson(res, 401, { error: 'Nao autenticado' });
    const { entity, id } = req.query;
    const owner = auth.sub;

    if (req.method === 'GET') {
      const row = await getRow(entity, owner, id);
      if (!row) return sendJson(res, 404, { error: 'Nao encontrado' });
      return sendJson(res, 200, row);
    }

    if (req.method === 'PUT' || req.method === 'PATCH') {
      const body = await readBody(req);
      const row = await updateRow(entity, owner, id, body);
      if (!row) return sendJson(res, 404, { error: 'Nao encontrado' });
      if (entity === 'Transaction' || entity === 'Account') await recalcAllAccounts(owner);
      await auditTax(entity, owner, 'update', row);
      return sendJson(res, 200, row);
    }

    if (req.method === 'DELETE') {
      // Cancelar a serie: ao excluir o lancamento "pai" de uma recorrencia
      // mensal, remove tambem as ocorrencias futuras ainda em aberto (nao
      // mexe nas ja concluidas/passadas, que ficam no historico real).
      if (entity === 'Transaction') {
        const row = await getRow(entity, owner, id);
        if (row && !row.parent_transaction_id && ((row.is_fixed && row.recurrence === 'monthly') || Number(row.recurrence_count) > 1)) {
          const today = new Date().toISOString().slice(0, 10);
          await db().execute({
            sql: `DELETE FROM "Transaction" WHERE created_by_id = ? AND parent_transaction_id = ? AND date >= ? AND (status IS NULL OR status != 'completed')`,
            args: [owner, id, today],
          });
        }
      }
      const before = entity.startsWith('Ir') ? await getRow(entity, owner, id) : null;
      const ok = await deleteRow(entity, owner, id);
      if (ok) await auditTax(entity, owner, 'delete', before ? { id, title: before.title || before.description || before.payer_name || before.asset } : { id });
      if (!ok) return sendJson(res, 404, { error: 'Nao encontrado' });
      if (entity === 'Transaction' || entity === 'Account') await recalcAllAccounts(owner);
      return sendJson(res, 200, { ok: true });
    }

    return sendJson(res, 405, { error: 'Metodo nao permitido' });
  } catch (e) {
    return sendJson(res, 500, { error: e.message });
  }
}
