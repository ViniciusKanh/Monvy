// Pipeline de documentos fiscais — tudo que dá para fazer LOCALMENTE é feito aqui:
// validação → SHA-256 → texto (PDF/OCR/CSV/XML/XLSX) → tipo → extração por regras → conferência.
// A IA (opcional, com consentimento) só complementa; seus valores são conferidos contra o texto.
import { DOC_TYPES, ACCEPT, MAX_FILE_BYTES, sanitizeFields, parseMoney, parseDate } from './docTypes.js';

// ---------------------------------------------------------------- validação
export async function validateFile(file) {
  const ext = String(file.name || '').split('.').pop().toLowerCase();
  const allowedExt = new Set(Object.values(ACCEPT).flat());
  if (!allowedExt.has(ext)) return { ok: false, error: `Formato .${ext} não suportado. Use PDF, XML, CSV, XLSX, JPG ou PNG.` };
  if (file.size > MAX_FILE_BYTES) return { ok: false, error: 'Arquivo acima de 10 MB.' };
  if (file.size === 0) return { ok: false, error: 'Arquivo vazio.' };
  const head = new Uint8Array(await file.slice(0, 4096).arrayBuffer());
  const starts = (...b) => b.every((x, i) => head[i] === x);
  let kind = null;
  if (ext === 'pdf') kind = starts(0x25, 0x50, 0x44, 0x46) ? 'pdf' : null;
  else if (ext === 'png') kind = starts(0x89, 0x50, 0x4e, 0x47) ? 'image' : null;
  else if (ext === 'jpg' || ext === 'jpeg') kind = starts(0xff, 0xd8, 0xff) ? 'image' : null;
  else if (ext === 'xlsx') kind = starts(0x50, 0x4b, 0x03, 0x04) ? 'xlsx' : null;
  else if (ext === 'csv' || ext === 'xml') kind = head.includes(0) ? null : ext; // texto puro: sem bytes nulos
  if (!kind) return { ok: false, error: 'O conteúdo do arquivo não corresponde à extensão (arquivo possivelmente corrompido ou disfarçado).' };
  if (kind === 'pdf') {
    const txt = new TextDecoder('latin1').decode(new Uint8Array(await file.slice(0, Math.min(file.size, 2_000_000)).arrayBuffer()));
    if (/\/JavaScript|\/JS\s|\/Launch|\/EmbeddedFile/i.test(txt)) return { ok: false, error: 'PDF com scripts ou arquivos embutidos foi bloqueado por segurança.' };
  }
  return { ok: true, kind, ext };
}

export async function sha256(file) {
  const buf = await file.arrayBuffer();
  const h = await crypto.subtle.digest('SHA-256', buf);
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
export const toBase64 = (file) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = rej; r.readAsDataURL(file); });

// ---------------------------------------------------------------- texto
let _pdfjs;
async function pdfjs() {
  if (_pdfjs) return _pdfjs;
  const lib = await import('pdfjs-dist');
  const worker = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
  lib.GlobalWorkerOptions.workerSrc = worker;
  return (_pdfjs = lib);
}
export async function openPdf(data) { const lib = await pdfjs(); return lib.getDocument({ data }).promise; }

async function ocrCanvasList(canvases, onProgress) {
  const { createWorker } = await import('tesseract.js');
  const worker = await createWorker('por');
  let text = '';
  try {
    for (let i = 0; i < canvases.length; i++) {
      const { data } = await worker.recognize(canvases[i]);
      text += '\n' + (data.text || '');
      onProgress?.(Math.round(((i + 1) / canvases.length) * 100));
    }
  } finally { await worker.terminate(); }
  return text;
}

// devolve { text, pages:[{ num, width, height, items:[{str,x,y,w,h}] }], method }
export async function extractText(file, kind, onProgress) {
  if (kind === 'csv' || kind === 'xml') {
    const buf = await file.arrayBuffer();
    let text = new TextDecoder('utf-8').decode(buf);
    if (text.includes('�')) text = new TextDecoder('latin1').decode(buf);
    return { text, pages: [], method: kind };
  }
  if (kind === 'xlsx') return { text: await xlsxToText(await file.arrayBuffer()), pages: [], method: 'xlsx' };
  if (kind === 'image') {
    const bmp = await createImageBitmap(file);
    const cv = document.createElement('canvas'); const k = Math.min(1, 2200 / Math.max(bmp.width, bmp.height));
    cv.width = Math.round(bmp.width * k); cv.height = Math.round(bmp.height * k);
    cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height);
    return { text: await ocrCanvasList([cv], onProgress), pages: [], method: 'ocr' };
  }
  const pdf = await openPdf(await file.arrayBuffer());
  const pages = []; let text = '';
  for (let p = 1; p <= Math.min(pdf.numPages, 30); p++) {
    const page = await pdf.getPage(p);
    const vp = page.getViewport({ scale: 1 });
    const tc = await page.getTextContent();
    const items = tc.items.filter((i) => i.str && i.str.trim()).map((i) => ({ str: i.str, x: i.transform[4], y: vp.height - i.transform[5] - (i.height || 10), w: i.width, h: i.height || 10 }));
    pages.push({ num: p, width: vp.width, height: vp.height, items });
    // reconstrói linhas pela coordenada Y
    const lines = {};
    for (const it of items) { const ky = Math.round(it.y / 3); (lines[ky] = lines[ky] || []).push(it); }
    text += Object.keys(lines).map(Number).sort((a, b) => a - b).map((k) => lines[k].sort((a, b) => a.x - b.x).map((i) => i.str).join(' ')).join('\n') + '\n';
  }
  if (text.replace(/\s/g, '').length < 40) {
    // PDF escaneado: OCR local nas primeiras páginas
    const canvases = [];
    for (let p = 1; p <= Math.min(pdf.numPages, 5); p++) {
      const page = await pdf.getPage(p); const vp = page.getViewport({ scale: 2 });
      const cv = document.createElement('canvas'); cv.width = vp.width; cv.height = vp.height;
      await page.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise;
      canvases.push(cv);
    }
    return { text: await ocrCanvasList(canvases, onProgress), pages, method: 'ocr' };
  }
  return { text, pages, method: 'pdf-text' };
}

// leitor mínimo de XLSX (zip + XML) usando DecompressionStream do navegador
export async function unzip(buf) {
  const v = new DataView(buf); const u8 = new Uint8Array(buf);
  let eocd = -1;
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) if (v.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('ZIP inválido');
  const n = v.getUint16(eocd + 10, true); let off = v.getUint32(eocd + 16, true);
  const out = {};
  for (let k = 0; k < n; k++) {
    const method = v.getUint16(off + 10, true); const csize = v.getUint32(off + 20, true);
    const nlen = v.getUint16(off + 28, true); const elen = v.getUint16(off + 30, true); const clen = v.getUint16(off + 32, true);
    const local = v.getUint32(off + 42, true);
    const name = new TextDecoder().decode(u8.subarray(off + 46, off + 46 + nlen));
    const lnlen = v.getUint16(local + 26, true); const lelen = v.getUint16(local + 28, true);
    const data = u8.subarray(local + 30 + lnlen + lelen, local + 30 + lnlen + lelen + csize);
    out[name] = { method, data };
    off += 46 + nlen + elen + clen;
  }
  return out;
}
async function inflate({ method, data }) {
  if (method === 0) return new TextDecoder().decode(data);
  const ds = new DecompressionStream('deflate-raw');
  const stream = new Blob([data]).stream().pipeThrough(ds);
  return new TextDecoder().decode(await new Response(stream).arrayBuffer());
}
export async function xlsxToText(buf) {
  const z = await unzip(buf);
  const shared = z['xl/sharedStrings.xml'] ? [...(await inflate(z['xl/sharedStrings.xml'])).matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => [...m[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((t) => t[1]).join('')) : [];
  const sheets = Object.keys(z).filter((k) => /^xl\/worksheets\/sheet\d+\.xml$/.test(k)).sort();
  let text = '';
  for (const s of sheets.slice(0, 5)) {
    const xml = await inflate(z[s]);
    for (const row of xml.matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)) {
      const cells = [...row[1].matchAll(/<c([^>]*)>(?:[\s\S]*?<v>([\s\S]*?)<\/v>)?(?:[\s\S]*?<t[^>]*>([\s\S]*?)<\/t>)?[\s\S]*?<\/c>/g)].map((c) => {
        const t = (c[1].match(/t="(\w+)"/) || [])[1];
        if (t === 's') return shared[Number(c[2])] ?? '';
        return c[3] ?? c[2] ?? '';
      });
      text += cells.join(';') + '\n';
    }
  }
  return decodeXml(text);
}
const decodeXml = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');

// ---------------------------------------------------------------- classificação
export function classify(text, fileName = '') {
  const t = `${fileName}\n${text}`.slice(0, 20000);
  let best = 'outro', bestScore = 0;
  for (const [k, v] of Object.entries(DOC_TYPES)) {
    const score = v.keywords.reduce((s, re) => s + (re.test(t) ? 1 : 0), 0) / Math.max(1, v.keywords.length);
    if (score > bestScore) { bestScore = score; best = k; }
  }
  return { docType: bestScore >= 0.3 ? best : 'outro', confidence: Math.min(1, bestScore) };
}

// ---------------------------------------------------------------- extração por regras
const MONEY_RE = /(?:R\$\s*)?-?\d{1,3}(?:\.\d{3})*,\d{2}\b/g;
const LABELS = {
  rendimentos_tributaveis: [/total dos rendimentos.*f[eé]rias/i, /total dos rendimentos/i],
  previdencia_oficial: [/contribui[cç][aã]o previdenci[aá]ria oficial/i],
  irrf: [/imposto (sobre a renda )?retido/i, /imposto de renda retido/i, /\bIRRF\b/i],
  decimo_terceiro: [/d[eé]cimo terceiro sal[aá]rio/i, /13[ºo°]?\s*sal[aá]rio/i],
  irrf_decimo_terceiro: [/imposto.*13|IRRF sobre 13/i],
  plr: [/participa[cç][aã]o nos lucros/i, /\bPLR\b/i],
  previdencia_privada: [/previd[eê]ncia (complementar|privada)/i],
  pensao: [/pens[aã]o aliment[ií]cia/i],
  saldo_anterior: [/saldo em 31\/12\/\d{4}/i],
  saldo_atual: [/saldo em 31\/12\/\d{4}/i],
  rendimentos_isentos: [/isent/i, /poupan[cç]a/i],
  rendimentos_exclusivos: [/tributa[cç][aã]o exclusiva/i, /definitiva/i],
  dividendos: [/dividendos/i], jcp: [/juros sobre (o )?capital/i], rendimentos_fii: [/fundos? imobili[aá]rios?|FII/i],
  taxas_total: [/total (de )?custos|total despesas/i], valor: [/valor (total|pago|recebido)?/i, /total/i],
  contribuicoes: [/contribui[cç][oõ]es/i], resgates: [/resgates?/i], saldo_final: [/saldo final/i], saldo_inicial: [/saldo (inicial|anterior)/i],
};
function moneyNear(lines, labels, pick = 'last') {
  for (const re of labels) {
    for (let i = 0; i < lines.length; i++) {
      if (!re.test(lines[i])) continue;
      const same = lines[i].match(MONEY_RE) || [];
      const vals = same.length ? same : (lines[i + 1] || '').match(MONEY_RE) || [];
      if (vals.length) return { value: parseMoney(pick === 'first' ? vals[0] : vals[vals.length - 1]), evidence: (lines[i] + (same.length ? '' : ' ' + lines[i + 1])).trim().slice(0, 160) };
    }
  }
  return null;
}
export function localExtract(docType, text) {
  const spec = DOC_TYPES[docType] || DOC_TYPES.outro;
  const lines = String(text).split(/\n+/).map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const fields = {}, confidence = {}, evidence = {};
  const docs = [...String(text).matchAll(/\b\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}\b|\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/g)].map((m) => m[0]);
  const year = (String(text).match(/ano[- ]calend[aá]rio[:\s]*(\d{4})/i) || String(text).match(/exerc[ií]cio[:\s]*(\d{4})/i) || [])[1];
  for (const [k, f] of Object.entries(spec.fields)) {
    if (f.t === 'money' && LABELS[k]) {
      const r = moneyNear(lines, LABELS[k], k === 'saldo_anterior' ? 'first' : 'last');
      if (r && r.value != null) { fields[k] = r.value; confidence[k] = 0.6; evidence[k] = r.evidence; }
    } else if (f.t === 'doc' && docs.length) {
      fields[k] = docs[0].replace(/\D/g, ''); confidence[k] = 0.55; evidence[k] = docs[0];
    } else if (f.t === 'int' && k === 'ano' && year) {
      const exerc = /exerc[ií]cio/i.test(String(text).match(/(ano[- ]calend[aá]rio|exerc[ií]cio)[:\s]*\d{4}/i)?.[1] || '');
      fields[k] = exerc ? Number(year) - 1 : Number(year); confidence[k] = 0.7; evidence[k] = `ano ${year}`;
    } else if (f.t === 'date') {
      const d = String(text).match(/\b(\d{2}\/\d{2}\/\d{4})\b/);
      if (d) { fields[k] = parseDate(d[1]); confidence[k] = 0.45; evidence[k] = d[1]; }
    } else if (f.t === 'month' && k === 'competencia') {
      const m = String(text).match(/per[ií]odo de apura[cç][aã]o[^\d]*(\d{2})\/(\d{2})?\/?(\d{4})/i);
      if (m) { fields[k] = `${m[3]}-${m[2] ? m[2] : m[1]}`; confidence[k] = 0.5; evidence[k] = m[0]; }
    } else if (f.t === 'text' && k === 'codigo') {
      const m = String(text).match(/c[oó]digo da receita[^\d]*(\d{4})/i);
      if (m) { fields[k] = m[1]; confidence[k] = 0.7; evidence[k] = m[0]; }
    }
  }
  // nome da fonte/instituição: linha próxima ao CNPJ
  const nameKey = Object.keys(spec.fields).find((k) => /nome|instituicao|prestador|entidade|corretora|favorecido/.test(k));
  if (nameKey && docs.length) {
    const idx = lines.findIndex((l) => l.includes(docs[0]));
    const cand = (lines[idx] || '').replace(docs[0], '').replace(/cnpj|cpf|nome empresarial|raz[aã]o social|[:\-]/gi, '').trim() || (lines[idx + 1] || '').trim();
    if (cand && cand.length > 2 && !MONEY_RE.test(cand)) { fields[nameKey] = cand.slice(0, 80); confidence[nameKey] = 0.4; evidence[nameKey] = lines[idx]?.slice(0, 160); }
    MONEY_RE.lastIndex = 0;
  }
  const s = sanitizeFields(docType, fields);
  return { fields: s.fields, confidence, evidence, items: [] };
}

// ---------------------------------------------------------------- conferência (IA nunca é fonte única)
const brFmt = (n) => Number(n).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export function crossValidate(docType, fields, text) {
  const spec = DOC_TYPES[docType] || DOC_TYPES.outro;
  const T = String(text || ''); const digits = T.replace(/\D/g, '');
  const check = {};
  for (const [k, v] of Object.entries(fields)) {
    const f = spec.fields[k]; if (!f) continue;
    let found = false;
    if (f.t === 'money') { const a = brFmt(v); found = T.includes(a) || T.includes(a.replace(/\./g, '')) || T.includes(Number(v).toFixed(2)); }
    else if (f.t === 'doc') found = digits.includes(String(v));
    else if (f.t === 'date') { const [y, m, d] = String(v).split('-'); found = T.includes(`${d}/${m}/${y}`) || T.includes(String(v)); }
    else if (f.t === 'int') found = T.includes(String(v));
    else found = T.toLowerCase().includes(String(v).toLowerCase().slice(0, 12));
    check[k] = found;
  }
  return check;
}

// mescla regras locais + IA: valor confirmado no texto = confiança alta; só da IA = baixa (revisão obrigatória)
export function mergeExtractions(docType, local, ai, text) {
  const fields = { ...local.fields }; const confidence = { ...local.confidence }; const evidence = { ...local.evidence }; const origin = {};
  for (const k of Object.keys(local.fields)) origin[k] = 'regra';
  if (ai) {
    for (const [k, v] of Object.entries(ai.fields || {})) {
      if (fields[k] == null || (confidence[k] || 0) < 0.6) { fields[k] = v; origin[k] = 'ia'; confidence[k] = Math.min(ai.confidence?.[k] ?? 0.5, 0.85); if (ai.evidence?.[k]) evidence[k] = ai.evidence[k]; }
      else if (fields[k] !== v) origin[k] = 'divergente';
    }
  }
  const check = crossValidate(docType, fields, text);
  for (const k of Object.keys(fields)) {
    if (check[k]) confidence[k] = Math.max(confidence[k] || 0, 0.9);
    else if (text && text.length > 40) confidence[k] = Math.min(confidence[k] || 0.4, 0.45);
    if (origin[k] === 'divergente') confidence[k] = 0.3;
  }
  const spec = DOC_TYPES[docType] || DOC_TYPES.outro;
  const missing = Object.entries(spec.fields).filter(([k, f]) => f.req && fields[k] == null).map(([k]) => k);
  return { fields, confidence, evidence, origin, check, missing, items: ai?.items || local.items || [] };
}

// localiza o valor no PDF para destacar na prévia
export function findHighlights(pages, value, t) {
  if (!pages?.length || value == null) return [];
  const needles = t === 'money' ? [brFmt(value)] : t === 'doc' ? [String(value)] : t === 'date' ? [String(value).split('-').reverse().join('/')] : [String(value).slice(0, 14)];
  const out = [];
  for (const p of pages) for (const it of p.items) {
    const s = t === 'doc' ? it.str.replace(/\D/g, '') : it.str;
    if (needles.some((n) => n && s.includes(n))) out.push({ page: p.num, x: it.x, y: it.y, w: it.w, h: it.h });
  }
  return out.slice(0, 4);
}

// ---------------------------------------------------------------- CSV de operações (B3 / corretora / planilha)
export function parseOpsCsv(text) {
  const rows = String(text).split(/\r?\n/).filter((l) => l.trim());
  if (rows.length < 2) return [];
  const sep = (rows[0].match(/;/g) || []).length >= (rows[0].match(/,/g) || []).length ? ';' : ',';
  const split = (l) => l.split(sep).map((c) => c.replace(/^"|"$/g, '').trim());
  const head = split(rows[0]).map((h) => h.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''));
  const col = (...names) => head.findIndex((h) => names.some((n) => h.includes(n)));
  const iDate = col('data'); const iAsset = col('codigo de negociacao', 'ativo', 'ticker', 'papel', 'codigo');
  const iSide = col('tipo de movimentacao', 'c/v', 'compra/venda', 'operacao', 'tipo'); const iQty = col('quantidade', 'qtd');
  const iPrice = col('preco', 'preço'); const iFees = col('taxa', 'custo', 'corretagem'); const iMode = col('modalidade', 'daytrade', 'day trade');
  const iBroker = col('instituicao', 'corretora');
  if (iDate < 0 || iAsset < 0 || iQty < 0 || iPrice < 0) return [];
  const ops = [];
  for (const l of rows.slice(1)) {
    const c = split(l);
    const date = parseDate(c[iDate]); if (!date) continue;
    const side = String(c[iSide] || '').toLowerCase();
    const op = /venda|^v$|\bv\b/.test(side) ? 'venda' : /compra|^c$|\bc\b/.test(side) ? 'compra' : null;
    if (!op) continue;
    const asset = String(c[iAsset] || '').toUpperCase().replace(/F$/, '').trim(); // ações fracionárias (PETR4F)
    const quantity = Number(String(c[iQty]).replace(/\./g, '').replace(',', '.')) || 0;
    const price = parseMoney(c[iPrice]) || 0;
    if (!asset || !quantity) continue;
    ops.push({ date, asset, op, quantity, price, fees: iFees >= 0 ? parseMoney(c[iFees]) || 0 : 0, mode: iMode >= 0 && /day/i.test(c[iMode]) ? 'daytrade' : 'comum', broker: iBroker >= 0 ? c[iBroker] : '', asset_class: guessClass(asset) });
  }
  return ops;
}
export function guessClass(asset) {
  const a = String(asset).toUpperCase();
  if (/^(BTC|ETH|SOL|USDT|USDC|ADA|XRP|BNB|DOGE|LTC)$/.test(a)) return 'cripto';
  if (/11$/.test(a)) return /^(BOVA|IVVB|SMAL|HASH|XINA|GOLD|SPXI|NASD|DIVO|BOVV|ECOO|PIBB)/.test(a) ? 'etf' : 'fii';
  if (/3[2-5]$/.test(a)) return 'bdr';
  if (/\d$/.test(a)) return 'acao';
  return 'outro';
}

// ---------------------------------------------------------------- documento → registros fiscais
export function recordsFromDocument(docType, fields, items, { year, documentId }) {
  const out = { incomes: [], deductions: [], assets: [], ops: [], payments: [] };
  const link = { document_id: documentId, year };
  const f = fields;
  if (docType === 'informe_empregador') {
    out.incomes.push({ ...link, payer_name: f.fonte_nome, payer_doc: f.fonte_doc, category: 'pj', kind: 'Salário/trabalho assalariado', gross: f.rendimentos_tributaveis || 0, inss: f.previdencia_oficial || 0, irrf: f.irrf || 0, thirteenth: f.decimo_terceiro || 0, thirteenth_irrf: f.irrf_decimo_terceiro || 0, origin: 'documento', status: 'pendente' });
    if (f.plr) out.incomes.push({ ...link, payer_name: f.fonte_nome, payer_doc: f.fonte_doc, category: 'exclusivo', kind: 'PLR', gross: f.plr, origin: 'documento', status: 'pendente' });
    if (f.isentos_total) out.incomes.push({ ...link, payer_name: f.fonte_nome, payer_doc: f.fonte_doc, category: 'isento', kind: 'Rendimentos isentos (informe)', gross: f.isentos_total, origin: 'documento', status: 'pendente' });
    if (f.previdencia_privada) out.deductions.push({ ...link, kind: 'pgbl', description: `Previdência privada descontada — ${f.fonte_nome || ''}`, amount: f.previdencia_privada, status: 'potencial', has_receipt: true, origin: 'documento' });
    if (f.pensao) out.deductions.push({ ...link, kind: 'pensao', description: `Pensão alimentícia descontada — ${f.fonte_nome || ''}`, amount: f.pensao, status: 'potencial', has_receipt: true, origin: 'documento' });
  } else if (docType === 'informe_bancario') {
    out.assets.push({ ...link, group_code: '06', item_code: '01', description: `Conta/aplicações — ${f.instituicao || ''}`, institution: f.instituicao, doc: f.instituicao_doc, value_prev: f.saldo_anterior || 0, value_curr: f.saldo_atual || 0, status: 'pendente' });
    if (f.rendimentos_isentos) out.incomes.push({ ...link, payer_name: f.instituicao, payer_doc: f.instituicao_doc, category: 'isento', kind: 'Rendimentos isentos (poupança etc.)', gross: f.rendimentos_isentos, origin: 'documento', status: 'pendente' });
    if (f.rendimentos_exclusivos) out.incomes.push({ ...link, payer_name: f.instituicao, payer_doc: f.instituicao_doc, category: 'exclusivo', kind: 'Aplicações financeiras', gross: f.rendimentos_exclusivos, irrf: f.irrf || 0, origin: 'documento', status: 'pendente' });
  } else if (docType === 'informe_corretora') {
    if (f.dividendos) out.incomes.push({ ...link, payer_name: f.instituicao, payer_doc: f.instituicao_doc, category: 'isento', kind: 'Dividendos', gross: f.dividendos, origin: 'documento', status: 'pendente' });
    if (f.rendimentos_fii) out.incomes.push({ ...link, payer_name: f.instituicao, payer_doc: f.instituicao_doc, category: 'isento', kind: 'Rendimentos de FII', gross: f.rendimentos_fii, origin: 'documento', status: 'pendente' });
    if (f.jcp) out.incomes.push({ ...link, payer_name: f.instituicao, payer_doc: f.instituicao_doc, category: 'exclusivo', kind: 'Juros sobre capital próprio', gross: f.jcp, irrf: f.irrf || 0, origin: 'documento', status: 'pendente' });
  } else if (docType === 'nota_corretagem') {
    const ops = (items || []).filter((o) => o.quantidade > 0);
    const vol = ops.reduce((s, o) => s + o.quantidade * o.preco, 0) || 1;
    for (const o of ops) {
      const share = (o.quantidade * o.preco) / vol;
      out.ops.push({ ...link, date: f.data_pregao, asset: String(o.ativo).toUpperCase(), asset_class: guessClass(o.ativo), op: /^v/i.test(o.cv) ? 'venda' : 'compra', mode: o.daytrade ? 'daytrade' : 'comum', quantity: o.quantidade, price: o.preco, fees: Math.round((f.taxas_total || 0) * share * 100) / 100, irrf: /^v/i.test(o.cv) ? Math.round((f.irrf || 0) * share * 100) / 100 : 0, broker: f.corretora });
    }
  } else if (docType === 'recibo_medico') {
    out.deductions.push({ ...link, kind: 'saude', description: f.descricao || `Despesa de saúde — ${f.prestador || ''}`, provider_name: f.prestador, provider_doc: f.prestador_doc, beneficiary: f.beneficiario, date: f.data, amount: f.valor || 0, status: 'potencial', has_receipt: true, origin: 'documento' });
  } else if (docType === 'comprovante_educacao') {
    out.deductions.push({ ...link, kind: 'educacao', description: `Educação — ${f.instituicao || ''}${f.periodo ? ` (${f.periodo})` : ''}`, provider_name: f.instituicao, provider_doc: f.instituicao_doc, beneficiary: f.beneficiario, amount: f.valor || 0, status: 'potencial', has_receipt: true, origin: 'documento' });
  } else if (docType === 'informe_previdencia') {
    const pgbl = /pgbl/i.test(f.tipo_plano || '');
    if (pgbl && f.contribuicoes) out.deductions.push({ ...link, kind: 'pgbl', description: `PGBL — ${f.entidade || ''}`, provider_name: f.entidade, provider_doc: f.entidade_doc, amount: f.contribuicoes, status: 'potencial', has_receipt: true, origin: 'documento' });
    if (!pgbl) out.assets.push({ ...link, group_code: '97', item_code: '02', description: `VGBL — ${f.entidade || ''}`, institution: f.entidade, doc: f.entidade_doc, value_curr: f.saldo_atual || 0, status: 'pendente' });
  } else if (docType === 'darf') {
    out.payments.push({ ...link, competence: f.competencia, code: f.codigo, kind: f.codigo === '0190' ? 'carne_leao' : f.codigo === '6015' ? 'rv' : 'outro', amount: f.valor || 0, due_date: f.vencimento, paid_amount: f.data_pagamento ? f.valor : 0, paid_date: f.data_pagamento, status: f.data_pagamento ? 'pago' : 'aberto' });
  }
  return out;
}

// conciliação: informe anual × o que já está no Monvy (sem somar duas vezes)
export function reconcileEmployer(fields, { transactions = [], payslips = [], year }) {
  const docGross = Number(fields.rendimentos_tributaveis || 0);
  const cnpj = String(fields.fonte_doc || '');
  const nameTokens = String(fields.fonte_nome || '').toLowerCase().split(/\W+/).filter((w) => w.length > 3 && !/ltda|eireli|s\/a|servicos|comercio/.test(w));
  const slips = payslips.filter((p) => String(p.competence || '').startsWith(String(year)) && (cnpj && String(p.company_cnpj || '').replace(/\D/g, '') === cnpj || nameTokens.some((t) => String(p.company || '').toLowerCase().includes(t))));
  const slipGross = slips.reduce((s, p) => s + Number(p.gross || 0), 0);
  const slipNet = slips.reduce((s, p) => s + Number(p.net || 0), 0);
  const tx = transactions.filter((t) => t.type === 'income' && String(t.date).startsWith(String(year)) && nameTokens.some((tk) => String(t.description || '').toLowerCase().includes(tk)));
  const txTotal = tx.reduce((s, t) => s + Number(t.amount || 0), 0);
  const registrado = slipGross || txTotal;
  const base = slipGross ? 'holerites (valor bruto)' : txTotal ? 'lançamentos (geralmente valor LÍQUIDO)' : null;
  const diferenca = registrado ? docGross - registrado : null;
  let justificativa = '';
  if (!registrado) justificativa = 'Nenhum registro dessa fonte no Monvy — o informe passa a ser a fonte do rendimento.';
  else if (!slipGross && txTotal && diferenca > 0) justificativa = `O informe traz o BRUTO; os lançamentos costumam ser o líquido. A diferença (~${brFmt(diferenca)}) tende a corresponder a INSS, IRRF e outros descontos.`;
  else if (Math.abs(diferenca) < 1) justificativa = 'Valores conferem.';
  else justificativa = 'Diferença entre o informe e os holerites — verifique 13º, férias ou meses sem holerite.';
  return { documento: docGross, registrado, base, diferenca, justificativa, nHolerites: slips.length, nLancamentos: tx.length, liquidoHolerites: slipNet, vinculaveis: tx.map((t) => t.id) };
}
