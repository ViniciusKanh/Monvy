import { createRow } from './entities.js';

// Recorrência com quantidade definida: ao criar o lançamento, já gera as
// próximas ocorrências (pendentes) com a tag "recorrencia", ligadas ao lançamento
// original por parent_transaction_id — aparecem na previsão, no calendário e nos meses seguintes.
export const STEP = {
  weekly: { days: 7 }, biweekly: { days: 14 }, monthly: { months: 1 }, bimonthly: { months: 2 },
  quarterly: { months: 3 }, semiannual: { months: 6 }, yearly: { months: 12 },
};
export const MAX_OCCURRENCES = 120;

export function nthDate(startIso, rec, n) {
  const s = STEP[rec]; if (!s) return null;
  const [y, m, d] = String(startIso).slice(0, 10).split('-').map(Number);
  if (s.days) { const dt = new Date(Date.UTC(y, m - 1, d + s.days * n)); return dt.toISOString().slice(0, 10); }
  const total = (m - 1) + s.months * n; const ny = y + Math.floor(total / 12); const nm = total % 12;
  const last = new Date(Date.UTC(ny, nm + 1, 0)).getUTCDate(); // dia 31 vira o último dia do mês
  return `${ny}-${String(nm + 1).padStart(2, '0')}-${String(Math.min(d, last)).padStart(2, '0')}`;
}

const withTag = (tags) => { const t = Array.isArray(tags) ? tags : []; return t.includes('recorrencia') ? t : [...t, 'recorrencia']; };

export async function expandRecurrence(owner, parent) {
  const count = Math.min(MAX_OCCURRENCES, Math.floor(Number(parent?.recurrence_count) || 0));
  if (!parent || !STEP[parent.recurrence] || count < 2 || parent.parent_transaction_id || parent.type === 'transfer') return [];
  const out = [];
  for (let i = 1; i < count; i++) {
    out.push(await createRow('Transaction', owner, {
      type: parent.type, date: nthDate(parent.date, parent.recurrence, i), amount: parent.amount, description: parent.description,
      account_id: parent.account_id, category_id: parent.category_id, is_fixed: parent.is_fixed ? 1 : 0, recurrence: 'none',
      parent_transaction_id: parent.id, tags: withTag(parent.tags), status: 'pending', recurrence_index: i + 1, recurrence_count: count,
    }));
  }
  return out;
}
