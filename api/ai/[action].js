import parseInvoice from '../_handlers/ai_parse_invoice.js';
import parseInforme from '../_handlers/ai_parse_informe.js';
import parseDanfe from '../_handlers/ai_parse_danfe.js';
import assistant from '../_handlers/ai_assistant.js';
import nfceSefaz from '../_handlers/ai_nfce_sefaz.js';
import parsePayslip from '../_handlers/ai_parse_payslip.js';
import taxExtract from '../_handlers/tax_extract.js';
import taxSend from '../_handlers/tax_send.js';
import { sendJson } from '../_lib/auth.js';

const map = { 'parse-invoice': parseInvoice, 'parse-informe': parseInforme, 'parse-danfe': parseDanfe, 'nfce-sefaz': nfceSefaz, 'parse-payslip': parsePayslip, 'tax-extract': taxExtract, 'tax-send': taxSend, assistant };
export default function handler(req, res) {
  const parts = (req.url || '').split('?')[0].split('/').filter(Boolean);
  const i = parts.indexOf('ai');
  const action = i >= 0 ? parts[i + 1] : undefined;
  const h = map[action];
  if (!h) return sendJson(res, 404, { error: 'Rota nao encontrada' });
  return h(req, res);
}
