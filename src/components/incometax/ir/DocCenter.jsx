import { useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Upload, Search, FileText, Download, RefreshCw, Archive, Trash2, Eye, Camera, ShieldCheck, History, Lock, Loader2, CheckCircle2, XCircle } from 'lucide-react';
import { Ir } from '../../../api/entities.js';
import { Button } from '../../ui';
import { Panel } from '../../kit.jsx';
import { DOC_TYPES, DOC_STATUS, maskDoc } from '../../../lib/irpf/docTypes.js';
import { Chip, DataTable, Empty, Sel, money, brDate, Notice } from './ui.jsx';
import { FolderArt } from './IrArt.jsx';
import { toast } from '../../../lib/toast.js';

const fmtSize = (b) => (b > 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

export function DropZone({ onFiles, compact = false, hint, accept = '.pdf,.xml,.csv,.xlsx,.jpg,.jpeg,.png' }) {
  const ref = useRef(null); const cam = useRef(null); const [over, setOver] = useState(false);
  const hasCam = typeof navigator !== 'undefined' && /android|iphone|ipad|mobile/i.test(navigator.userAgent || '');
  return (
    <div onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); onFiles(e.dataTransfer.files); }}
      className={`rounded-2xl border-2 border-dashed transition text-center ${over ? 'border-sky-400 bg-sky-500/10' : 'border-violet-400/50 bg-violet-500/[.04] hover:bg-violet-500/10'} ${compact ? 'p-4' : 'p-6'}`}>
      <input ref={ref} type="file" multiple accept={accept} className="hidden" onChange={(e) => { onFiles(e.target.files); e.target.value = ''; }} />
      <input ref={cam} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => { onFiles(e.target.files); e.target.value = ''; }} />
      <button type="button" onClick={() => ref.current?.click()} className="w-full">
        <Upload className={`mx-auto ${compact ? 'w-6 h-6' : 'w-8 h-8'} text-sky-400`} />
        <p className="font-semibold text-sm mt-1.5">Arraste e solte arquivos aqui</p>
        <p className="text-xs text-muted">ou <span className="text-sky-500 underline">clique para selecionar</span> · {hint || 'PDF, XML, CSV, XLSX, JPG e PNG (até 10 MB)'}</p>
      </button>
      {hasCam && <button type="button" onClick={() => cam.current?.click()} className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-violet-500"><Camera className="w-4 h-4" /> Fotografar documento</button>}
    </div>
  );
}

export function ImportQueue({ queue, onClear }) {
  if (!queue.length) return null;
  return (
    <div className="rounded-2xl ring-1 ring-[hsl(var(--border))] p-3 space-y-2" aria-live="polite">
      <div className="flex justify-between text-xs"><b>Processamento</b>{queue.every((q) => q.pct >= 100) && <button onClick={onClear} className="text-muted underline">limpar</button>}</div>
      {queue.map((q) => (
        <div key={q.key} className="text-xs">
          <div className="flex items-center gap-2">{q.error ? <XCircle className="w-4 h-4 text-rose-500 shrink-0" /> : q.done ? <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" /> : <Loader2 className="w-4 h-4 text-sky-400 animate-spin shrink-0" />}<span className="truncate flex-1">{q.name}</span><span className="text-muted shrink-0">{q.error || q.step}</span></div>
          {!q.error && <div className="h-1 mt-1 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden"><div className="h-full bg-gradient-to-r from-sky-400 to-violet-500 transition-all" style={{ width: `${q.pct}%` }} /></div>}
        </div>
      ))}
    </div>
  );
}

export function DocCenter({ ir, importer }) {
  const [q, setQ] = useState(''); const [type, setType] = useState('all'); const [status, setStatus] = useState('all'); const [showLog, setShowLog] = useState(false);
  const logQ = useQuery({ queryKey: ['ir', 'audit'], queryFn: () => Ir.AuditLog.list({ _limit: 80 }), enabled: showLog });
  const rows = useMemo(() => ir.docs.filter((d) => (type === 'all' || d.doc_type === type) && (status === 'all' || d.status === status) && (!q || `${d.title} ${d.file_name} ${d.issuer}`.toLowerCase().includes(q.toLowerCase()))), [ir.docs, q, type, status]);
  const counts = useMemo(() => { const c = {}; for (const d of ir.docs) c[d.status] = (c[d.status] || 0) + 1; return c; }, [ir.docs]);

  async function download(d) {
    try {
      const full = await Ir.Document.get(d.id);
      if (!full.file_data) return toast.info('O arquivo original não foi guardado (era maior que o limite). Os dados extraídos continuam salvos.');
      const a = document.createElement('a'); a.href = `data:${full.file_type || 'application/octet-stream'};base64,${full.file_data}`; a.download = full.file_name || 'documento'; a.click();
    } catch (e) { toast.error(e.message); }
  }
  async function archive(d) { await Ir.Document.update(d.id, { status: d.status === 'arquivado' ? 'revisao' : 'arquivado' }); ir.invalidate('docs'); }
  async function remove(d) {
    const linked = (d.links || []).filter((l) => l.entity !== 'Transaction' && l.action !== 'update');
    if (!window.confirm(`Excluir DEFINITIVAMENTE "${d.title || d.file_name}"?\n\nO arquivo é apagado do Monvy e não pode ser recuperado.${linked.length ? `\n${linked.length} registro(s) criados por ele também serão excluídos.` : ''}`)) return;
    for (const l of linked) { const ent = Ir[l.entity.replace(/^Ir/, '')]; if (ent) await ent.remove(l.id).catch(() => {}); }
    await Ir.Document.remove(d.id); ir.invalidate(); toast.success('Documento excluído definitivamente.');
  }

  return (
    <div className="space-y-5">
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <Panel tone="violet" title="Importar documentos fiscais" subtitle="Leitura local do PDF e OCR no seu dispositivo; a IA só entra se você autorizar." icon={Upload} iconClass="text-violet-400">
          <DropZone onFiles={(f) => importer.addFiles(f)} />
          <div className="mt-3"><ImportQueue queue={importer.queue} onClear={() => importer.setQueue([])} /></div>
        </Panel>
        <Panel tone="sky" title="Segurança dos seus documentos" icon={ShieldCheck} iconClass="text-sky-400">
          <ul className="text-sm space-y-2">
            {[[Lock, 'Arquivos criptografados (AES-256-GCM) no servidor e acessíveis só pela sua conta.'], [ShieldCheck, 'Validação de formato e bloqueio de PDFs com scripts ou anexos embutidos.'], [FileText, 'Assinatura SHA-256 evita importar o mesmo arquivo duas vezes.'], [Eye, 'CPF e CNPJ mascarados nas listagens.'], [Trash2, 'Exclusão definitiva quando você pedir.'], [History, 'Toda alteração fica registrada no histórico.']].map(([Ic, t]) => <li key={t} className="flex gap-2"><Ic className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />{t}</li>)}
          </ul>
          <button onClick={() => setShowLog((v) => !v)} className="mt-3 text-xs text-sky-500 underline">{showLog ? 'Ocultar histórico' : 'Ver histórico de alterações'}</button>
        </Panel>
      </div>
      {showLog && (
        <Panel title="Histórico de alterações (módulo fiscal)" icon={History}>
          <DataTable minWidth={520} pageSize={10} rows={logQ.data || []} empty={logQ.isLoading ? 'Carregando…' : 'Sem registros.'} columns={[
            { key: 'd', label: 'Quando', render: (r) => new Date(r.created_date).toLocaleString('pt-BR') },
            { key: 'a', label: 'Ação', render: (r) => <Chip tone={r.action === 'delete' ? 'rose' : r.action === 'create' ? 'emerald' : 'sky'}>{{ create: 'Criado', update: 'Alterado', delete: 'Excluído' }[r.action] || r.action}</Chip> },
            { key: 'e', label: 'Área', render: (r) => r.entity.replace(/^Ir/, '') },
            { key: 's', label: 'Item', render: (r) => r.summary || '—' },
          ]} />
        </Panel>
      )}
      <Panel title="Central de Documentos" subtitle={`${ir.docs.length} documento(s) em ${ir.year}`} icon={FileText} iconClass="text-sky-400"
        action={<div className="flex gap-2 flex-wrap">{Object.entries(counts).map(([k, v]) => <Chip key={k} tone={DOC_STATUS[k]?.tone}>{DOC_STATUS[k]?.l || k}: {v}</Chip>)}</div>}>
        {ir.docs.length === 0 ? (
          <Empty art={<FolderArt />} title="Nenhum documento ainda" text="Reúna aqui os informes de rendimentos, recibos médicos, comprovantes de educação, notas de corretagem e DARFs do ano." hint="Formatos: PDF, XML, CSV, XLSX, JPG e PNG — até 10 MB cada." />
        ) : (
          <>
            <div className="flex flex-wrap gap-2 mb-3">
              <div className="relative flex-1 min-w-[200px]"><Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar documento…" className="w-full h-10 pl-9 pr-3 rounded-xl bg-black/[.03] dark:bg-white/[.04] ring-1 ring-[hsl(var(--border))] text-sm outline-none focus:ring-2 focus:ring-sky-400/60" /></div>
              <Sel value={type} onChange={(e) => setType(e.target.value)}><option value="all">Todos os tipos</option>{Object.entries(DOC_TYPES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</Sel>
              <Sel value={status} onChange={(e) => setStatus(e.target.value)}><option value="all">Todos os status</option>{Object.entries(DOC_STATUS).map(([k, v]) => <option key={k} value={k}>{v.l}</option>)}</Sel>
            </div>
            <DataTable minWidth={860} rows={rows} columns={[
              { key: 'n', label: 'Documento', sort: (r) => r.title, render: (r) => <span className="flex items-center gap-2.5 min-w-0"><span className={`text-[10px] font-bold px-1.5 py-1 rounded ${/pdf/.test(r.file_type) ? 'bg-rose-500/80' : /image/.test(r.file_type) ? 'bg-sky-600' : 'bg-emerald-600'} text-white`}>{(String(r.file_name).split('.').pop() || '').toUpperCase().slice(0, 4)}</span><span className="min-w-0"><span className="block truncate max-w-[320px] font-medium">{r.title || r.file_name}</span><span className="block text-[11px] text-muted">{DOC_TYPES[r.doc_type]?.label || 'Outro'}{r.issuer_doc ? ` · ${maskDoc(r.issuer_doc)}` : ''}{r.ai_used ? ' · lido com IA' : ''}</span></span></span> },
              { key: 's', label: 'Status', sort: (r) => r.status, render: (r) => <Chip tone={DOC_STATUS[r.status]?.tone}>{DOC_STATUS[r.status]?.l || r.status}</Chip> },
              { key: 'v', label: 'Valor', right: true, sort: (r) => Number(r.amount) || 0, render: (r) => (Number(r.amount) ? money(r.amount) : '—') },
              { key: 'd', label: 'Enviado em', sort: (r) => r.created_date, render: (r) => brDate(r.created_date) },
              { key: 't', label: 'Tamanho', right: true, render: (r) => fmtSize(r.file_size || 0) },
              { key: 'a', label: '', render: (r) => (
                <span className="flex gap-0.5 justify-end">
                  {[[Eye, r.status === 'importado' ? 'Ver dados' : 'Revisar', () => importer.openExisting(r)], [RefreshCw, 'Reprocessar', () => importer.openExisting(r, { reprocess: true })], [Download, 'Baixar original', () => download(r)], [Archive, r.status === 'arquivado' ? 'Desarquivar' : 'Arquivar', () => archive(r)], [Trash2, 'Excluir definitivamente', () => remove(r)]].map(([Ic, t, fn]) => <button key={t} title={t} aria-label={t} onClick={(e) => { e.stopPropagation(); fn(); }} className={`p-1.5 rounded-lg text-muted hover:bg-black/5 dark:hover:bg-white/10 hover:text-[hsl(var(--text))] ${t.startsWith('Excluir') ? 'hover:!text-rose-500' : ''}`}><Ic className="w-4 h-4" /></button>)}
                </span>) },
            ]} />
          </>
        )}
        <Notice className="mt-3" tone="slate">O Monvy organiza seus documentos para a declaração; a entrega continua sendo feita no programa oficial da Receita Federal.</Notice>
      </Panel>
    </div>
  );
}
