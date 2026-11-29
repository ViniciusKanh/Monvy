import { useCallback, useRef, useState } from 'react';
import { Ir, Notification, Ai } from '../../../api/entities.js';
import { toast } from '../../../lib/toast.js';
import { validateFile, sha256, toBase64, extractText, classify, localExtract, mergeExtractions, recordsFromDocument, parseOpsCsv } from '../../../lib/irpf/docPipeline.js';
import { DOC_TYPES, sanitizeFields } from '../../../lib/irpf/docTypes.js';

const MAX_STORE_B64 = 4_300_000; // ~3,2 MB: acima disso guardamos só os dados extraídos

// Fila de importação: valida, deduplica, extrai localmente e abre a revisão.
export function useDocImporter(ir) {
  const [queue, setQueue] = useState([]); // [{ key, name, step, pct, error }]
  const [review, setReview] = useState(null); // { doc, file, text, pages, extraction, kind }
  const pending = useRef([]);
  const setStep = (key, patch) => setQueue((q) => q.map((x) => (x.key === key ? { ...x, ...patch } : x)));

  const processOne = useCallback(async (file, hint) => {
    const key = `${file.name}-${file.size}-${Date.now()}`;
    setQueue((q) => [...q, { key, name: file.name, step: 'Validando', pct: 5 }]);
    let docRef = null;
    try {
      const v = await validateFile(file);
      if (!v.ok) { setStep(key, { step: 'Recusado', error: v.error, pct: 100 }); toast.error(`${file.name}: ${v.error}`); return; }
      setStep(key, { step: 'Calculando assinatura (SHA-256)', pct: 12 });
      const hash = await sha256(file);
      const dup = (ir.docs || []).find((d) => d.file_hash === hash);
      if (dup) { setStep(key, { step: 'Duplicado', error: `Já importado como "${dup.title || dup.file_name}"`, pct: 100 }); toast.info(`${file.name} já foi importado — nada foi duplicado.`); return; }
      const b64 = await toBase64(file);
      setStep(key, { step: 'Salvando com criptografia', pct: 22 });
      const doc = await Ir.Document.create({ year: ir.year, title: file.name.replace(/\.\w+$/, ''), file_name: file.name, file_type: file.type || v.ext, file_size: file.size, file_hash: hash, file_data: b64.length <= MAX_STORE_B64 ? b64 : null, status: 'processando', doc_type: hint || 'outro' });
      docRef = doc;
      ir.invalidate('docs');
      setStep(key, { step: v.kind === 'image' ? 'Lendo com OCR local' : 'Extraindo texto', pct: 35 });
      const { text, pages, method } = await extractText(file, v.kind, (p) => setStep(key, { pct: 35 + Math.round(p * 0.45) }));
      setStep(key, { step: 'Identificando o documento', pct: 85 });
      const cls = hint ? { docType: hint, confidence: 1 } : classify(text, file.name);
      // CSV/XLSX de operações (B3/corretora) vira lista de operações
      let local = localExtract(cls.docType, text);
      if ((v.kind === 'csv' || v.kind === 'xlsx') && (cls.docType === 'nota_corretagem' || hint === 'nota_corretagem' || parseOpsCsv(text).length)) {
        const ops = parseOpsCsv(text);
        if (ops.length) local = { fields: { corretora: ops[0].broker || 'Importação de planilha', data_pregao: ops[0].date }, confidence: { corretora: 0.6, data_pregao: 0.9 }, evidence: {}, items: [], ops };
      }
      const extraction = mergeExtractions(local.ops ? 'nota_corretagem' : cls.docType, local, null, text);
      if (local.ops) extraction.ops = local.ops;
      const docType = local.ops ? 'nota_corretagem' : cls.docType;
      const status = extraction.missing.length ? 'revisao' : 'revisao';
      await Ir.Document.update(doc.id, { doc_type: docType, status, extraction: { ...extraction, method, classConfidence: cls.confidence, textLength: text.length }, title: `${DOC_TYPES[docType].label}${extraction.fields.fonte_nome || extraction.fields.instituicao || extraction.fields.prestador ? ` — ${extraction.fields.fonte_nome || extraction.fields.instituicao || extraction.fields.prestador}` : ''}` });
      ir.invalidate('docs');
      setStep(key, { step: 'Pronto para revisão', pct: 100, done: true });
      const item = { rid: Math.random(), doc: { ...doc, doc_type: docType, status }, file, text, pages, extraction, kind: v.kind, method };
      setReview((cur) => { if (cur) { pending.current.push(item); return cur; } return item; });
    } catch (e) {
      setStep(key, { step: 'Erro', error: e.message || String(e), pct: 100 });
      if (docRef) { Ir.Document.update(docRef.id, { status: 'erro', error: String(e.message || e).slice(0, 300) }).then(() => ir.invalidate('docs')).catch(() => {}); }
      toast.error(`Falha ao ler ${file.name}: ${e.message || e}`);
      if (ir.pdata?.alerts?.docs !== false) Notification.create({ kind: 'error', title: 'Erro ao ler documento fiscal', text: `${file.name}: ${e.message || e}`, path: '/imposto-de-renda?aba=docs' }).catch(() => {});
    }
  }, [ir]);

  const addFiles = useCallback(async (files, hint) => {
    for (const f of Array.from(files || [])) await processOne(f, hint); // sequencial: OCR é pesado
  }, [processOne]);

  const nextReview = () => setReview(pending.current.shift() || null);

  // abre a revisão de um documento já salvo (reprocessa a partir do arquivo guardado)
  const openExisting = useCallback(async (doc, { reprocess = false } = {}) => {
    try {
      const full = await Ir.Document.get(doc.id);
      let file = null; let text = ''; let pages = []; let kind = null;
      if (full.file_data) {
        const bin = atob(full.file_data); const u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
        file = new File([u8], full.file_name || 'documento', { type: full.file_type || 'application/pdf' });
        const v = await validateFile(file); kind = v.kind;
        if (v.ok) ({ text, pages } = await extractText(file, v.kind));
      }
      let extraction = full.extraction || {};
      if (reprocess && text) {
        const local = localExtract(full.doc_type, text);
        extraction = { ...mergeExtractions(full.doc_type, local, null, text), method: extraction.method };
        await Ir.Document.update(full.id, { extraction, status: 'revisao' });
        ir.invalidate('docs');
      }
      setReview({ rid: Math.random(), doc: full, file, text, pages, extraction, kind, method: extraction?.method });
    } catch (e) { toast.error('Não foi possível abrir o documento: ' + e.message); }
  }, [ir]);

  // leitura com IA — só após consentimento; envia o TEXTO (o arquivo só se não houver texto)
  const runAi = useCallback(async (item, docType) => {
    if (!ir.geminiKey) throw new Error('Configure a chave do Gemini em Configurações.');
    const payload = { apiKey: ir.geminiKey, docTypeHint: docType };
    if (item.text && item.text.replace(/\s/g, '').length > 40) payload.text = item.text.slice(0, 60000);
    else if (item.file) { payload.imageBase64 = await toBase64(item.file); payload.mimeType = item.file.type; }
    else throw new Error('Sem conteúdo para enviar.');
    const ai = await Ai.taxExtract(payload);
    const dt = DOC_TYPES[docType] && docType !== 'outro' ? docType : ai.doc_type;
    const local = localExtract(dt, item.text || '');
    const merged = mergeExtractions(dt, local, ai, item.text || '');
    if (ai.warnings?.length) merged.warnings = ai.warnings;
    merged.aiModel = ai.model;
    await Ir.Document.update(item.doc.id, { doc_type: dt, ai_used: true, source: 'ia', extraction: { ...merged, method: item.method || item.extraction?.method } });
    ir.invalidate('docs');
    return { docType: dt, extraction: merged, sentText: !!payload.text };
  }, [ir]);

  // confirma: grava os registros fiscais vinculados ao documento
  const confirm = useCallback(async (item, { docType, fields, items, ops, linkTx = [] }) => {
    const clean = sanitizeFields(docType, fields);
    const recs = recordsFromDocument(docType, clean.fields, clean.items || items, { year: ir.year, documentId: item.doc.id });
    if (ops?.length) recs.ops = ops.map((o) => ({ ...o, year: Number(String(o.date).slice(0, 4)), document_id: item.doc.id }));
    const links = [];
    // informe da empresa: atualiza a fonte existente (mesmo CNPJ) em vez de duplicar a renda
    for (const inc of recs.incomes) {
      const same = ir.incomes.find((i) => i.category === inc.category && i.payer_doc && i.payer_doc === inc.payer_doc && (i.kind || '') === (inc.kind || ''));
      if (same) { await Ir.Income.update(same.id, { ...inc, status: 'pendente', notes: `Atualizado pelo documento ${item.doc.file_name}` }); links.push({ entity: 'IrIncome', id: same.id, action: 'update' }); }
      else { const r = await Ir.Income.create(inc); links.push({ entity: 'IrIncome', id: r.id }); }
    }
    for (const dd of recs.deductions) { const r = await Ir.Deduction.create(dd); links.push({ entity: 'IrDeduction', id: r.id }); }
    for (const a of recs.assets) {
      const same = ir.assets.find((x) => x.doc && x.doc === a.doc && x.group_code === a.group_code);
      if (same) { await Ir.Asset.update(same.id, a); links.push({ entity: 'IrAsset', id: same.id, action: 'update' }); }
      else { const r = await Ir.Asset.create(a); links.push({ entity: 'IrAsset', id: r.id }); }
    }
    if (recs.ops.length) { const r = await Ir.MarketOp.bulkCreate(recs.ops); (r || []).forEach((x) => links.push({ entity: 'IrMarketOp', id: x.id })); }
    for (const p of recs.payments) { const r = await Ir.Payment.create(p); links.push({ entity: 'IrPayment', id: r.id }); }
    for (const id of linkTx) links.push({ entity: 'Transaction', id, action: 'vinculado' });
    const amount = Number(clean.fields.valor || clean.fields.rendimentos_tributaveis || clean.fields.contribuicoes || clean.fields.saldo_atual || 0);
    await Ir.Document.update(item.doc.id, {
      doc_type: docType, status: 'importado', links, amount,
      issuer: clean.fields.fonte_nome || clean.fields.instituicao || clean.fields.prestador || clean.fields.corretora || clean.fields.entidade || null,
      issuer_doc: clean.fields.fonte_doc || clean.fields.instituicao_doc || clean.fields.prestador_doc || clean.fields.entidade_doc || null,
      ref_date: clean.fields.data || clean.fields.data_pregao || null, competence: clean.fields.competencia || null,
      extraction: { ...(item.extraction || {}), fields: clean.fields, items: clean.items || items, confirmedAt: new Date().toISOString() },
    });
    if (ir.pdata?.alerts?.docs !== false) try { await Notification.create({ kind: 'success', title: 'Documento fiscal importado', text: `${DOC_TYPES[docType].label}: ${links.length} registro(s) atualizado(s) no Imposto de Renda ${ir.year}.`, path: '/imposto-de-renda?aba=docs', ref: `irdoc:${item.doc.id}` }); } catch { /* opcional */ }
    ir.invalidate();
    toast.success(`Importado: ${links.length} registro(s) atualizado(s).`);
    return links;
  }, [ir]);

  const cancel = useCallback(async (item) => {
    await Ir.Document.remove(item.doc.id); // exclusão definitiva
    ir.invalidate('docs');
  }, [ir]);

  return { queue, setQueue, review, setReview, nextReview, addFiles, openExisting, runAi, confirm, cancel };
}
