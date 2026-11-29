import { getAuth, sendJson, readBody } from '../_lib/auth.js';
import { sendMail, tpl } from '../_lib/mailer.js';

// POST /api/ai/tax-send — envia o relatório ao contador.
// Só envia com confirm:true (o usuário revisou destinatário e anexos na tela).
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export default async function handler(req, res) {
  if (req.method !== 'POST') return sendJson(res, 405, { error: 'Metodo nao permitido' });
  const auth = getAuth(req);
  if (!auth) return sendJson(res, 401, { error: 'Nao autenticado' });
  try {
    const { to, message, confirm, year, attachments = [], userName } = await readBody(req);
    if (confirm !== true) return sendJson(res, 400, { error: 'Envio não confirmado.' });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(to || ''))) return sendJson(res, 400, { error: 'E-mail do contador inválido.' });
    const files = (Array.isArray(attachments) ? attachments : []).slice(0, 10)
      .filter((a) => a && a.content && a.filename)
      .map((a) => ({ filename: String(a.filename).replace(/[^\w.\- ]/g, '_').slice(0, 80), content: Buffer.from(String(a.content), 'base64'), contentType: a.contentType || 'application/octet-stream' }));
    const total = files.reduce((s, f) => s + f.content.length, 0);
    if (total > 3_500_000) return sendJson(res, 413, { error: 'Anexos acima de ~3,5 MB. Envie só o relatório e compartilhe o ZIP por outro meio.' });
    const html = tpl(`Documentos do Imposto de Renda ${esc(year)}`, `<p style="font-size:14px;color:#334155">${esc(userName || 'Um cliente')} enviou pelo Monvy o pacote de organização fiscal do ano-calendário <b>${esc(year)}</b>.</p>
      ${message ? `<p style="font-size:14px;color:#334155;white-space:pre-wrap;border-left:3px solid #10b981;padding-left:10px">${esc(message)}</p>` : ''}
      <p style="font-size:12px;color:#64748b">Anexos: ${files.map((f) => esc(f.filename)).join(', ') || '—'}.<br>Relatório auxiliar gerado pelo Monvy — não substitui o programa oficial da Receita Federal.</p>`);
    const r = await sendMail({ to, subject: `Imposto de Renda ${year} — documentos de ${userName || 'cliente'}`, html, replyTo: auth.email, attachments: files });
    if (r.sent) return sendJson(res, 200, { ok: true, via: r.via });
    if (r.skipped) return sendJson(res, 503, { error: 'Envio de e-mail não configurado no servidor (SMTP).' });
    return sendJson(res, 502, { error: r.error || 'Falha ao enviar.' });
  } catch (e) {
    return sendJson(res, 500, { error: e.message });
  }
}
