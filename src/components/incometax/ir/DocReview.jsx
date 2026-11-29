import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, ZoomIn, ZoomOut, ChevronLeft, ChevronRight, Sparkles, RefreshCw, CheckCircle2, AlertTriangle, ShieldCheck, Trash2, Save, FileText, Link2, Scale, Plus } from 'lucide-react';
import { Button, Spinner } from '../../ui';
import { DOC_TYPES, maskDoc } from '../../../lib/irpf/docTypes.js';
import { openPdf, findHighlights, reconcileEmployer } from '../../../lib/irpf/docPipeline.js';
import { Chip, Notice, money, Sel } from './ui.jsx';
import { toast } from '../../../lib/toast.js';

const confTone = (c) => (c >= 0.85 ? 'emerald' : c >= 0.6 ? 'sky' : 'amber');
const confLabel = (c) => (c >= 0.85 ? 'Alta' : c >= 0.6 ? 'Média' : 'Baixa');
const ORIGIN = { regra: 'regras locais', ia: 'Monvy IA', divergente: 'regras × IA divergem', manual: 'corrigido por você' };

// Revisão do documento: original à esquerda (com destaque do valor), campos à direita.
export function DocReview({ item, ir, importer, onClose }) {
  const [docType, setDocType] = useState(item.doc.doc_type || 'outro');
  const [ex, setEx] = useState(item.extraction || {});
  const [fields, setFields] = useState(ex.fields || {});
  const [ops, setOps] = useState(ex.ops || []);
  const [items, setItems] = useState(ex.items || []);
  const [ignored, setIgnored] = useState({});
  const [touched, setTouched] = useState({});
  const [focus, setFocus] = useState(null);
  const [busy, setBusy] = useState('');
  const [consent, setConsent] = useState(false);
  const [askConsent, setAskConsent] = useState(false);
  const [linkTx, setLinkTx] = useState([]);
  const spec = DOC_TYPES[docType] || DOC_TYPES.outro;
  useEffect(() => { const k = (e) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [onClose]);

  const conf = (k) => (touched[k] ? 1 : ex.confidence?.[k] ?? 0);
  const lowConf = Object.keys(spec.fields).filter((k) => fields[k] != null && !ignored[k] && conf(k) < 0.6 && !touched[k]);
  const missing = Object.entries(spec.fields).filter(([k, f]) => f.req && (fields[k] == null || fields[k] === '') && !ignored[k]).map(([k]) => k);
  const recon = useMemo(() => (docType === 'informe_empregador' ? reconcileEmployer(fields, { transactions: ir.tx, payslips: ir.slips, year: Number(fields.ano) || ir.year }) : null), [docType, fields, ir.tx, ir.slips, ir.year]);
  const highlights = useMemo(() => (focus ? findHighlights(item.pages, fields[focus], spec.fields[focus]?.t) : []), [focus, fields, item.pages, spec]);

  const setF = (k, v) => { setFields((s) => ({ ...s, [k]: v === '' ? null : v })); setTouched((t) => ({ ...t, [k]: true })); };
  async function doAi() {
    setAskConsent(false); setBusy('ai');
    try {
      const r = await importer.runAi(item, docType);
      setDocType(r.docType); setEx(r.extraction); setFields(r.extraction.fields); setItems(r.extraction.items || []); setTouched({});
      toast.success(`Monvy IA leu o documento (${r.sentText ? 'só o texto extraído foi enviado' : 'a imagem foi enviada'}). Confira os campos marcados.`);
    } catch (e) { toast.error(e.message); } finally { setBusy(''); }
  }
  async function doReprocess() {
    setBusy('re');
    try { await importer.openExisting(item.doc, { reprocess: true }); onClose('keep'); } catch (e) { toast.error(e.message); setBusy(''); }
  }
  async function doConfirm() {
    if (lowConf.length) return toast.error('Revise os campos de baixa confiança (ou marque "ignorar") antes de confirmar.');
    if (missing.length && docType !== 'outro') return toast.error(`Preencha: ${missing.map((k) => spec.fields[k].l).join(', ')}.`);
    setBusy('ok');
    try {
      const f = Object.fromEntries(Object.entries(fields).filter(([k]) => !ignored[k]));
      await importer.confirm(item, { docType, fields: f, items, ops, linkTx });
      onClose();
    } catch (e) { toast.error('Falha ao importar: ' + e.message); setBusy(''); }
  }
  async function saveLater() {
    const { Ir } = await import('../../../api/entities.js');
    await Ir.Document.update(item.doc.id, { doc_type: docType, status: 'revisao', extraction: { ...ex, fields } });
    ir.invalidate('docs'); toast.info('Rascunho salvo — continue depois na Central de Documentos.'); onClose();
  }
  async function cancelImport() {
    if (!window.confirm('Cancelar a importação? O documento será excluído definitivamente do Monvy.')) return;
    await importer.cancel(item); toast.info('Importação cancelada e arquivo excluído.'); onClose();
  }

  return createPortal(
    <div className="fixed inset-0 z-[75] flex items-stretch justify-center p-2 sm:p-4">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => onClose()} />
      <div role="dialog" aria-modal="true" aria-label="Revisar documento" className="relative w-full max-w-7xl rounded-3xl bg-[hsl(var(--card))] ring-1 ring-[hsl(var(--border))] shadow-2xl flex flex-col overflow-hidden">
        <header className="px-5 py-3 border-b border-[hsl(var(--border))] flex items-center gap-3 flex-wrap">
          <FileText className="w-5 h-5 text-sky-400" />
          <div className="min-w-0 flex-1"><h3 className="font-semibold truncate">Revisar documento — {item.doc.file_name}</h3><p className="text-xs text-muted">Leitura {ex.method === 'ocr' ? 'por OCR local' : ex.method === 'pdf-text' ? 'do texto do PDF (local)' : `local (${ex.method || '—'})`}{ex.aiModel ? ` + Monvy IA (${ex.aiModel})` : ''} · nada é importado sem a sua confirmação</p></div>
          <button onClick={() => onClose()} className="p-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10" aria-label="Fechar"><X className="w-5 h-5" /></button>
        </header>
        <div className="flex-1 min-h-0 grid lg:grid-cols-2">
          <Preview item={item} highlights={highlights} />
          <div className="min-h-0 overflow-y-auto p-5 space-y-4 border-t lg:border-t-0 lg:border-l border-[hsl(var(--border))]">
            <div className="flex flex-wrap items-end gap-3">
              <label className="text-xs font-medium flex-1 min-w-[220px]">Tipo de documento<Sel value={docType} onChange={(e) => setDocType(e.target.value)} className="w-full mt-1">{Object.entries(DOC_TYPES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</Sel></label>
              <Button variant="outline" size="sm" onClick={doReprocess} disabled={!!busy || !item.file}>{busy === 're' ? <Spinner className="w-4 h-4" /> : <RefreshCw className="w-4 h-4" />} Reprocessar</Button>
              <Button size="sm" className="!bg-violet-600 hover:!bg-violet-500" onClick={() => (consent ? doAi() : setAskConsent(true))} disabled={!!busy}>{busy === 'ai' ? <Spinner className="w-4 h-4" /> : <Sparkles className="w-4 h-4" />} Ler com Monvy IA</Button>
            </div>
            {askConsent && (
              <div className="rounded-2xl ring-1 ring-violet-400/50 bg-violet-500/10 p-4 text-sm space-y-2">
                <p className="font-semibold flex items-center gap-2"><ShieldCheck className="w-4 h-4 text-violet-500" /> Autorizar envio para a IA (Google Gemini)?</p>
                <p className="text-xs text-muted">{item.text && item.text.replace(/\s/g, '').length > 40 ? <>Será enviado <b>somente o texto já extraído no seu dispositivo</b> ({item.text.length.toLocaleString('pt-BR')} caracteres) — o arquivo original não sai do Monvy.</> : <>Este documento não tem texto legível: será enviada a <b>imagem do arquivo</b>.</>} O envio usa a sua chave do Gemini e pode conter dados pessoais. Os valores retornados serão conferidos contra o documento.</p>
                <div className="flex gap-2"><Button size="sm" onClick={() => { setConsent(true); doAi(); }}>Autorizo o envio</Button><Button size="sm" variant="outline" onClick={() => setAskConsent(false)}>Não enviar</Button></div>
              </div>
            )}
            {ex.warnings?.length > 0 && <Notice tone="amber" icon={AlertTriangle}>{ex.warnings.join(' · ')}</Notice>}
            {(lowConf.length > 0 || missing.length > 0) && <Notice tone="amber" icon={AlertTriangle}>{lowConf.length > 0 && <>Revise {lowConf.length} campo(s) de <b>baixa confiança</b>. </>}{missing.length > 0 && <>Faltando: {missing.map((k) => spec.fields[k].l).join(', ')}.</>}</Notice>}

            <div className="space-y-2">
              {Object.entries(spec.fields).map(([k, f]) => {
                const v = fields[k]; const c = conf(k); const has = v != null && v !== '';
                return (
                  <div key={k} className={`rounded-xl ring-1 p-2.5 ${focus === k ? 'ring-sky-400/70 bg-sky-500/5' : 'ring-[hsl(var(--border))]'} ${ignored[k] ? 'opacity-50' : ''}`} onFocus={() => setFocus(k)} onMouseEnter={() => setFocus(k)}>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-medium flex-1 min-w-0">{f.l}{f.req && <span className="text-rose-500"> *</span>}</span>
                      {has && !ignored[k] && <Chip tone={confTone(c)} title={ex.evidence?.[k] ? `Trecho: ${ex.evidence[k]}` : ''}>{touched[k] ? 'Corrigido' : `Confiança ${confLabel(c)}`}</Chip>}
                      {has && ex.origin?.[k] && !touched[k] && <span className="text-[10px] text-muted">{ORIGIN[ex.origin[k]]}{ex.check?.[k] ? ' · conferido no texto' : ''}</span>}
                      <button onClick={() => setIgnored((s) => ({ ...s, [k]: !s[k] }))} className="text-[10px] underline text-muted">{ignored[k] ? 'usar campo' : 'ignorar'}</button>
                    </div>
                    <input value={v ?? ''} onChange={(e) => setF(k, f.t === 'money' ? e.target.value.replace(',', '.') : e.target.value)} disabled={ignored[k]} type={f.t === 'money' ? 'number' : f.t === 'date' ? 'date' : 'text'} step="0.01"
                      className="mt-1.5 w-full h-9 rounded-lg bg-black/[.03] dark:bg-white/[.04] ring-1 ring-[hsl(var(--border))] focus:ring-2 focus:ring-sky-400/60 outline-none px-3 text-sm tabular-nums" placeholder={f.t === 'doc' ? 'somente números' : ''} />
                    <div className="flex justify-between text-[10px] text-muted mt-1"><span>{f.t === 'money' && has ? `Normalizado: ${money(v)}` : f.t === 'doc' && has ? `Exibição: ${maskDoc(v)}` : ''}</span>{ex.evidence?.[k] && <span className="truncate max-w-[60%]" title={ex.evidence[k]}>“{ex.evidence[k]}”</span>}</div>
                  </div>
                );
              })}
            </div>

            {docType === 'nota_corretagem' && <OpsEditor ops={ops} setOps={setOps} items={items} setItems={setItems} />}

            {recon && (
              <div className="rounded-2xl ring-1 ring-sky-400/40 bg-sky-500/5 p-4 text-sm">
                <p className="font-semibold flex items-center gap-2"><Scale className="w-4 h-4 text-sky-400" /> Conciliação com o que já está no Monvy</p>
                <div className="grid grid-cols-3 gap-2 mt-2 text-xs">
                  <div><p className="text-muted">Informe (bruto)</p><b>{money(recon.documento)}</b></div>
                  <div><p className="text-muted">Registrado {recon.base ? `(${recon.base})` : ''}</p><b>{recon.registrado ? money(recon.registrado) : '—'}</b></div>
                  <div><p className="text-muted">Diferença</p><b className={recon.diferenca && Math.abs(recon.diferenca) > 1 ? 'text-amber-600' : ''}>{recon.diferenca != null ? money(recon.diferenca) : '—'}</b></div>
                </div>
                <p className="text-xs text-muted mt-2">{recon.justificativa} O informe <b>não será somado</b> aos lançamentos: ele vira a fonte do rendimento tributável (atualizando a fonte de mesmo CNPJ, se já existir).</p>
                {recon.vinculaveis.length > 0 && (
                  <label className="mt-2 flex items-center gap-2 text-xs"><input type="checkbox" checked={linkTx.length > 0} onChange={(e) => setLinkTx(e.target.checked ? recon.vinculaveis : [])} /> <Link2 className="w-3.5 h-3.5" /> Vincular os {recon.vinculaveis.length} lançamento(s) dessa fonte a este informe</label>
                )}
              </div>
            )}
          </div>
        </div>
        <footer className="px-5 py-3 border-t border-[hsl(var(--border))] flex items-center gap-2 flex-wrap">
          <Button variant="ghost" className="!text-rose-500" onClick={cancelImport} disabled={!!busy}><Trash2 className="w-4 h-4" /> Cancelar importação</Button>
          <div className="flex-1" />
          <Button variant="outline" onClick={saveLater} disabled={!!busy}><Save className="w-4 h-4" /> Revisar depois</Button>
          <Button onClick={doConfirm} disabled={!!busy}>{busy === 'ok' ? <Spinner className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />} Confirmar importação</Button>
        </footer>
      </div>
    </div>, document.body);
}

function OpsEditor({ ops, setOps, items, setItems }) {
  const list = ops.length ? ops : items.map((o) => ({ date: '', asset: o.ativo, op: /^v/i.test(o.cv) ? 'venda' : 'compra', quantity: o.quantidade, price: o.preco, mode: o.daytrade ? 'daytrade' : 'comum' }));
  const usingOps = ops.length > 0;
  const upd = (i, k, v) => { if (usingOps) setOps((s) => s.map((o, j) => (j === i ? { ...o, [k]: v } : o))); else setItems((s) => s.map((o, j) => (j === i ? { ...o, [{ asset: 'ativo', quantity: 'quantidade', price: 'preco' }[k] || k]: v } : o))); };
  return (
    <div className="rounded-2xl ring-1 ring-[hsl(var(--border))] overflow-hidden">
      <p className="px-3 py-2 text-sm font-semibold bg-black/[.03] dark:bg-white/[.03] flex items-center justify-between">Operações ({list.length}) <button className="text-xs text-sky-500 flex items-center gap-1" onClick={() => (usingOps ? setOps((s) => [...s, { date: s[0]?.date || '', asset: '', op: 'compra', quantity: 0, price: 0, mode: 'comum', asset_class: 'acao' }]) : setItems((s) => [...s, { ativo: '', cv: 'C', quantidade: 0, preco: 0 }]))}><Plus className="w-3 h-3" /> linha</button></p>
      <div className="max-h-56 overflow-y-auto"><table className="w-full text-xs"><thead><tr className="text-muted"><th className="text-left px-2 py-1">Ativo</th><th className="px-2">C/V</th><th className="text-right px-2">Qtd.</th><th className="text-right px-2">Preço</th><th className="px-2">Modalidade</th></tr></thead>
        <tbody>{list.map((o, i) => (
          <tr key={i} className="border-t border-[hsl(var(--border))]">
            <td className="px-2 py-1"><input className="w-20 bg-transparent outline-none uppercase" value={o.asset || ''} onChange={(e) => upd(i, 'asset', e.target.value.toUpperCase())} /></td>
            <td className="px-2 text-center">{o.op === 'venda' ? 'V' : 'C'}</td>
            <td className="px-2 text-right"><input type="number" className="w-16 bg-transparent outline-none text-right" value={o.quantity} onChange={(e) => upd(i, 'quantity', Number(e.target.value))} /></td>
            <td className="px-2 text-right"><input type="number" step="0.01" className="w-20 bg-transparent outline-none text-right" value={o.price} onChange={(e) => upd(i, 'price', Number(e.target.value))} /></td>
            <td className="px-2 text-center">{o.mode === 'daytrade' ? 'Day-trade' : 'Comum'}</td>
          </tr>))}</tbody></table></div>
      <p className="px-3 py-1.5 text-[10px] text-muted">Custos e IRRF da nota são rateados proporcionalmente ao volume de cada operação.</p>
    </div>
  );
}

function Preview({ item, highlights }) {
  const canvasRef = useRef(null);
  const [pdf, setPdf] = useState(null); const [page, setPage] = useState(1); const [zoom, setZoom] = useState(1.2); const [vp, setVp] = useState(null);
  const [imgUrl, setImgUrl] = useState(null);
  useEffect(() => {
    let alive = true; setPdf(null); setImgUrl(null);
    if (!item.file) return undefined;
    if (item.kind === 'pdf') item.file.arrayBuffer().then((b) => openPdf(b)).then((p) => alive && setPdf(p)).catch(() => {});
    else if (item.kind === 'image') { const u = URL.createObjectURL(item.file); setImgUrl(u); return () => { alive = false; URL.revokeObjectURL(u); }; }
    return () => { alive = false; };
  }, [item.file, item.kind]);
  useEffect(() => { if (highlights[0]?.page && highlights[0].page !== page) setPage(highlights[0].page); }, [highlights]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!pdf || !canvasRef.current) return undefined;
    let task; let off = false;
    pdf.getPage(page).then((p) => { if (off) return; const v = p.getViewport({ scale: zoom }); const cv = canvasRef.current; cv.width = v.width; cv.height = v.height; setVp({ w: v.width, h: v.height }); task = p.render({ canvasContext: cv.getContext('2d'), viewport: v }); });
    return () => { off = true; try { task?.cancel(); } catch { /* */ } };
  }, [pdf, page, zoom]);
  const hl = highlights.filter((h) => h.page === page);
  return (
    <div className="min-h-[280px] lg:min-h-0 flex flex-col bg-black/[.04] dark:bg-black/30">
      <div className="px-3 py-2 flex items-center gap-2 text-xs border-b border-[hsl(var(--border))]">
        <span className="font-semibold">Documento original</span><div className="flex-1" />
        {pdf && <><button onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page <= 1} className="p-1 rounded hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-30" aria-label="Página anterior"><ChevronLeft className="w-4 h-4" /></button><span>{page}/{pdf.numPages}</span><button onClick={() => setPage((p) => Math.min(pdf.numPages, p + 1))} disabled={page >= pdf.numPages} className="p-1 rounded hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-30" aria-label="Próxima página"><ChevronRight className="w-4 h-4" /></button></>}
        {(pdf || imgUrl) && <><button onClick={() => setZoom((z) => Math.max(0.5, z - 0.2))} className="p-1 rounded hover:bg-black/5 dark:hover:bg-white/10" aria-label="Diminuir zoom"><ZoomOut className="w-4 h-4" /></button><span>{Math.round(zoom * 100)}%</span><button onClick={() => setZoom((z) => Math.min(3, z + 0.2))} className="p-1 rounded hover:bg-black/5 dark:hover:bg-white/10" aria-label="Aumentar zoom"><ZoomIn className="w-4 h-4" /></button></>}
      </div>
      <div className="flex-1 overflow-auto p-3">
        {pdf ? (
          <div className="relative mx-auto w-fit shadow-lg">
            <canvas ref={canvasRef} className="block bg-white" />
            {vp && hl.map((h, i) => <span key={i} className="absolute rounded ring-2 ring-amber-400 bg-amber-300/30 pointer-events-none animate-pulse" style={{ left: h.x * zoom - 2, top: h.y * zoom - 2, width: h.w * zoom + 4, height: h.h * zoom + 4 }} />)}
          </div>
        ) : imgUrl ? <img src={imgUrl} alt="Documento" className="mx-auto shadow-lg" style={{ width: `${zoom * 60}%` }} />
          : item.text ? <pre className="text-[11px] whitespace-pre-wrap font-mono leading-relaxed">{item.text.slice(0, 20000)}</pre>
            : <p className="text-sm text-muted text-center mt-10">Pré-visualização indisponível (arquivo não guardado ou grande demais).</p>}
      </div>
    </div>
  );
}
