import { useState } from 'react';
import { Printer, FolderArchive, Send, Layers, Briefcase, CreditCard, HeartPulse, Calculator, AlertTriangle, FileText, CheckCircle2, Circle, Lightbulb, Building2, Sheet, Lock, ChevronRight } from 'lucide-react';
import { Ir, Ai } from '../../../api/entities.js';
import { useAuth } from '../../../context/AuthContext.jsx';
import { Panel, Ring } from '../../kit.jsx';
import { Button, Modal, Spinner } from '../../ui';
import { toast } from '../../../lib/toast.js';
import { DOC_TYPES } from '../../../lib/irpf/docTypes.js';
import { buildReportData, buildPdf, buildWorkbook, buildPackage } from '../../../lib/irpf/reportBuilder.js';
import { downloadBlob, b64ToU8 } from '../../../lib/irpf/zipWriter.js';
import { toBase64 } from '../../../lib/irpf/docPipeline.js';
import { Kpi, Chip, Notice, TextInput, money, moneyC, pct } from './ui.jsx';
import { DropZone } from './DocCenter.jsx';
import { DED_KINDS, INC_CATS } from './useIrData.js';

export function Report({ ir, go, importer }) {
  const { user } = useAuth();
  const [busy, setBusy] = useState(''); const [zipOpen, setZipOpen] = useState(false); const [sendOpen, setSendOpen] = useState(false);
  const a = ir.anual;
  const R = () => buildReportData(ir, user);
  const fileName = (ext) => `Monvy_IR_${ir.year}_relatorio.${ext}`;

  async function doPdf() { setBusy('pdf'); try { downloadBlob(await buildPdf(R()), fileName('pdf')); toast.success('Relatório em PDF gerado.'); } catch (e) { toast.error('Falha ao gerar o PDF: ' + e.message); } finally { setBusy(''); } }
  async function doXlsx() { setBusy('xlsx'); try { downloadBlob(await buildWorkbook(R()), fileName('xlsx')); toast.success('Planilha gerada (15 abas).'); } catch (e) { toast.error('Falha ao gerar a planilha: ' + e.message); } finally { setBusy(''); } }

  const included = [
    ['Resumo consolidado da declaração', true], ['Rendimentos por fonte (tributáveis, isentos e exclusivos)', ir.incomes.length > 0], ['Bens e direitos', ir.assets.length > 0], ['Dívidas e ônus', ir.liabs.length > 0],
    ['Despesas dedutíveis', ir.deds.length > 0], ['Dependentes', ir.deps.length > 0], ['Carnê-Leão e DARFs', ir.carne.some((m) => m.info.rend > 0) || ir.pays.length > 0], ['Renda variável', ir.ops.length > 0],
    [`Comprovantes e informes (${ir.docs.filter((d) => d.status === 'importado').length} arquivos)`, ir.docs.length > 0], ['Memória de cálculo e regras utilizadas', !!a?.available],
  ];
  const fontes = ir.incomes.filter((i) => i.category !== 'pendente').sort((x, y) => Number(y.gross) - Number(x.gross));
  const bensDelta = ir.bensAnterior > 0 ? ((ir.bensTotal - ir.bensAnterior) / ir.bensAnterior) * 100 : null;

  return (
    <div className="space-y-5">
      <section className="rounded-3xl p-5 ring-1 ring-[hsl(var(--border))] bg-[hsl(var(--card))] flex flex-wrap items-center gap-3">
        <div className="flex-1 min-w-[240px]"><h2 className="font-display text-2xl font-bold">Relatório para o contador</h2><p className="text-sm text-muted">Relatório consolidado {ir.year} · pronto para exportação e envio{ir.pendencias.length ? ` (com ${ir.pendencias.length} pendência(s) indicada(s))` : ''}.</p></div>
        <Button onClick={doPdf} disabled={!!busy} className="!bg-sky-600 hover:!bg-sky-500">{busy === 'pdf' ? <Spinner className="w-4 h-4" /> : <Printer className="w-4 h-4" />} Imprimir / Salvar PDF</Button>
        <Button variant="outline" onClick={doXlsx} disabled={!!busy}>{busy === 'xlsx' ? <Spinner className="w-4 h-4" /> : <Sheet className="w-4 h-4" />} Exportar Excel</Button>
        <Button variant="outline" onClick={() => setZipOpen(true)} disabled={!!busy}><FolderArchive className="w-4 h-4" /> Exportar ZIP com comprovantes</Button>
        <Button onClick={() => setSendOpen(true)} disabled={!!busy} className="!bg-gradient-to-r !from-violet-600 !to-fuchsia-600"><Send className="w-4 h-4" /> Enviar ao contador</Button>
      </section>

      <div className="grid gap-3 grid-cols-2 lg:grid-cols-3 2xl:grid-cols-[repeat(5,minmax(0,1fr))_minmax(0,1.6fr)]">
        <Kpi icon={Layers} color="#22d3ee" label="Rendimentos tributáveis" value={money(ir.tributaveis)} />
        <Kpi icon={Briefcase} color="#34d399" label="Bens e direitos" value={money(ir.bensTotal)} sub={bensDelta != null ? `${bensDelta >= 0 ? '↑' : '↓'} ${pct(Math.abs(bensDelta))} vs. 31/12/${ir.year - 1}` : 'sem comparação anterior'} />
        <Kpi icon={CreditCard} color="#fb7185" label="Dívidas" value={money(ir.dividasTotal)} />
        <Kpi icon={HeartPulse} color="#e879f9" label="Despesas dedutíveis" value={money(ir.dedValidadasTotal)} sub="validadas" />
        <Kpi icon={Calculator} color="#60a5fa" label="Imposto estimado" value={a?.available ? moneyC(a.escolhido.devido) : '—'} sub={a?.available ? (a.escolhido.saldo < 0 ? `restituição est. ${moneyC(-a.escolhido.saldo)}` : a.escolhido.saldo > 0 ? `a pagar est. ${moneyC(a.escolhido.saldo)}` : 'sem saldo') : 'regras não conferidas'} />
        <section className="col-span-2 lg:col-span-3 2xl:col-span-1 rounded-2xl ring-1 ring-cyan-400/50 bg-[hsl(var(--card))] p-4 flex items-center gap-4" style={{ backgroundImage: 'linear-gradient(120deg,rgba(34,211,238,.14),transparent 60%)' }}>
          <Ring value={ir.progress} size={96} stroke={10} from="#22d3ee" to="#34d399"><b className="font-display text-xl">{ir.progress}%</b></Ring>
          <div><p className="font-semibold">Pacote pronto para envio: <span className="text-cyan-500">{ir.progress}%</span></p><p className="text-xs text-muted">{ir.pendencias.length ? `Faltam ${ir.pendencias.length} pendência(s) para ficar completo. Dá para exportar assim mesmo — elas vão listadas.` : 'Tudo pronto para o contador.'}</p></div>
        </section>
      </div>

      <div className="grid gap-5 xl:grid-cols-3">
        <div className="space-y-5">
          <Panel tone="emerald" title="Rendimentos por fonte" icon={Layers} iconClass="text-emerald-400" action={<Chip tone="emerald">Total: {money(ir.tributaveis)}</Chip>}>
            {fontes.length === 0 ? <p className="text-sm text-muted">Sem fontes registradas.</p> : <ul className="text-sm divide-y divide-[hsl(var(--border))]">{fontes.slice(0, 8).map((i) => <li key={i.id} className="flex justify-between gap-2 py-1.5"><span className="truncate">{i.payer_name} <span className="text-[10px] text-muted">{INC_CATS[i.category]?.l}</span></span><b className="tabular-nums">{money(i.gross)}</b></li>)}</ul>}
          </Panel>
          <Panel tone="sky" title="Contas e investimentos (bens)" icon={Building2} iconClass="text-sky-400" action={<Chip tone="sky">Total: {money(ir.bensTotal)}</Chip>}>
            {ir.assets.length === 0 ? <p className="text-sm text-muted">Sem bens registrados.</p> : <ul className="text-sm divide-y divide-[hsl(var(--border))]">{ir.assets.slice(0, 8).map((x) => <li key={x.id} className="flex justify-between gap-2 py-1.5"><span className="truncate">{x.description}</span><b className="tabular-nums">{money(x.value_curr)}</b></li>)}</ul>}
          </Panel>
          <Panel tone="violet" title="Despesas dedutíveis" icon={HeartPulse} iconClass="text-violet-400" action={<Chip tone="violet">Total: {money(ir.dedValidadasTotal)}</Chip>}>
            <ul className="text-sm divide-y divide-[hsl(var(--border))]">{Object.entries(DED_KINDS).map(([k, v]) => <li key={k} className="flex justify-between py-1.5"><span>{v.l}</span><b className="tabular-nums">{money(ir.dedBy[k].validada)}</b></li>)}</ul>
          </Panel>
        </div>
        <div className="space-y-5">
          <Panel tone="amber" title="Pendências restantes" subtitle="Itens que ainda precisam ser resolvidos para o envio completo." icon={AlertTriangle} iconClass="text-amber-400" action={<Chip tone="rose">{ir.pendencias.length} pendência(s)</Chip>}>
            {ir.pendencias.length === 0 ? <p className="text-sm text-muted flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-emerald-500" /> Nenhuma pendência.</p> : <ul className="space-y-1">{ir.pendencias.slice(0, 6).map((p) => <li key={p.key}><button onClick={() => go(p.tab, p.section)} className="w-full text-left flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-black/[.03] dark:hover:bg-white/[.04]"><Circle className="w-4 h-4 text-muted shrink-0" /><span className="flex-1 min-w-0"><b className="text-sm block leading-tight">{p.title}</b><span className="text-[11px] text-muted truncate block">{p.sub}</span></span><ChevronRight className="w-4 h-4 text-muted" /></button></li>)}</ul>}
          </Panel>
          <Panel tone="sky" title="Documentos anexados" icon={FileText} iconClass="text-sky-400" action={<Chip tone="sky">{ir.docs.length} arquivo(s)</Chip>}>
            <ul className="space-y-1.5 mb-3">{ir.docs.slice(0, 6).map((d) => <li key={d.id} className="flex items-center gap-2 text-sm"><span className={`text-[10px] font-bold px-1.5 py-0.5 rounded text-white ${/pdf/.test(d.file_type) ? 'bg-rose-500/80' : 'bg-sky-600'}`}>{String(d.file_name).split('.').pop().toUpperCase().slice(0, 4)}</span><span className="flex-1 truncate">{d.title || d.file_name}</span><span className="text-[11px] text-muted">{Math.max(1, Math.round((d.file_size || 0) / 1024))} KB</span>{d.status === 'importado' ? <CheckCircle2 className="w-4 h-4 text-emerald-500" /> : <AlertTriangle className="w-4 h-4 text-amber-400" />}</li>)}</ul>
            <DropZone compact onFiles={(f) => importer.addFiles(f)} hint="PDF, JPG, PNG" />
          </Panel>
        </div>
        <div className="space-y-5">
          <Panel tone="emerald" title="O que está incluído no pacote" icon={Layers} iconClass="text-emerald-400">
            <ul className="space-y-1.5 text-sm">{included.map(([l, ok]) => <li key={l} className={`flex gap-2 ${ok ? '' : 'text-muted'}`}>{ok ? <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" /> : <Circle className="w-4 h-4 shrink-0 mt-0.5" />}{l}{!ok && <span className="text-[10px]">(sem dados)</span>}</li>)}</ul>
            {ir.steps.filter((s) => s.counts && !s.done).length > 0 && <>
              <p className="font-semibold text-sm mt-4 flex items-center gap-2"><AlertTriangle className="w-4 h-4 text-amber-400" /> O que ainda falta</p>
              <ul className="space-y-1 text-sm mt-1">{ir.steps.filter((s) => s.counts && !s.done).map((s) => <li key={s.key} className="flex gap-2"><Circle className="w-4 h-4 text-muted shrink-0 mt-0.5" />{s.l}</li>)}</ul>
            </>}
          </Panel>
          <section className="rounded-3xl p-5 ring-1 ring-fuchsia-400/50 bg-[hsl(var(--card))]" style={{ backgroundImage: 'linear-gradient(135deg,rgba(168,85,247,.2),transparent 70%)' }}>
            <p className="font-semibold flex items-center gap-2"><Lightbulb className="w-5 h-5 text-fuchsia-400" /> Dica do Monvy</p>
            <p className="text-sm text-muted mt-1">Envie o pacote completo ao contador com o relatório, os comprovantes e a planilha. Isso agiliza o preenchimento e reduz o risco de inconsistências na declaração.</p>
          </section>
        </div>
      </div>
      {zipOpen && <ZipModal ir={ir} R={R} onClose={() => setZipOpen(false)} />}
      {sendOpen && <SendModal ir={ir} R={R} user={user} onClose={() => setSendOpen(false)} />}
    </div>
  );
}

async function loadDocBlobs(docs, onStep) {
  const out = [];
  for (const d of docs) {
    onStep?.(d);
    const full = await Ir.Document.get(d.id);
    if (full.file_data) out.push({ ...d, blob: new Blob([b64ToU8(full.file_data)], { type: full.file_type || 'application/octet-stream' }) });
  }
  return out;
}

function ZipModal({ ir, R, onClose }) {
  const [sel, setSel] = useState(() => new Set(ir.docs.filter((d) => d.status !== 'arquivado').map((d) => d.id)));
  const [usePwd, setUsePwd] = useState(false); const [pwd, setPwd] = useState(''); const [busy, setBusy] = useState(''); const [pdfOn, setPdfOn] = useState(true); const [xlsOn, setXlsOn] = useState(true);
  async function go() {
    if (usePwd && pwd.length < 8) return toast.error('Use uma senha com pelo menos 8 caracteres.');
    try {
      const data = R();
      setBusy('Gerando relatório…'); const pdfBlob = pdfOn ? await buildPdf(data) : null;
      setBusy('Gerando planilha…'); const xlsxBlob = xlsOn ? await buildWorkbook(data) : null;
      const files = await loadDocBlobs(ir.docs.filter((d) => sel.has(d.id)), (d) => setBusy(`Incluindo ${d.file_name}…`));
      setBusy('Compactando…');
      const zip = await buildPackage(data, { pdfBlob, xlsxBlob, files, password: usePwd ? pwd : undefined });
      downloadBlob(zip, `Monvy_IR_${ir.year}.zip`); toast.success(`Pacote gerado com ${files.length} documento(s)${usePwd ? ' e protegido por senha (AES-256)' : ''}.`); onClose();
    } catch (e) { toast.error('Falha ao gerar o pacote: ' + e.message); setBusy(''); }
  }
  return (
    <Modal open onClose={onClose} title="Exportar pacote para o contador" maxWidth="max-w-xl" footer={<><Button variant="outline" onClick={onClose}>Cancelar</Button><Button onClick={go} disabled={!!busy}>{busy ? <><Spinner className="w-4 h-4" /> {busy}</> : <><FolderArchive className="w-4 h-4" /> Gerar ZIP</>}</Button></>}>
      <div className="space-y-3 text-sm">
        <p className="text-xs text-muted">Pastas: 00_Resumo · 01_Rendimentos · 02_Bancos · 03_Investimentos · 04_Saude · 05_Educacao · 06_Previdencia · 07_Bens_e_Direitos · 08_Dividas · 09_Carne_Leao · 10_Renda_Variavel · 11_DARFs · 12_Pendencias · 13_Memoria_de_Calculo, com índice dos arquivos.</p>
        <label className="flex items-center gap-2"><input type="checkbox" checked={pdfOn} onChange={(e) => setPdfOn(e.target.checked)} /> Relatório em PDF</label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={xlsOn} onChange={(e) => setXlsOn(e.target.checked)} /> Planilha Excel (15 abas)</label>
        <div className="rounded-xl ring-1 ring-[hsl(var(--border))] max-h-56 overflow-y-auto divide-y divide-[hsl(var(--border))]">
          {ir.docs.length === 0 ? <p className="p-3 text-muted text-xs">Nenhum documento na Central.</p> : ir.docs.map((d) => <label key={d.id} className="flex items-center gap-2 px-3 py-2"><input type="checkbox" checked={sel.has(d.id)} onChange={(e) => setSel((s) => { const n = new Set(s); e.target.checked ? n.add(d.id) : n.delete(d.id); return n; })} /><span className="flex-1 truncate">{d.title || d.file_name}</span><span className="text-[10px] text-muted">{DOC_TYPES[d.doc_type]?.folder}</span></label>)}
        </div>
        <label className="flex items-center gap-2"><input type="checkbox" checked={usePwd} onChange={(e) => setUsePwd(e.target.checked)} /> <Lock className="w-4 h-4" /> Proteger com senha (criptografia AES-256)</label>
        {usePwd && <><TextInput type="password" value={pwd} onChange={(e) => setPwd(e.target.value)} placeholder="Senha (mín. 8 caracteres)" autoComplete="new-password" /><p className="text-[11px] text-muted">Combine a senha com o contador por outro canal. Abra com 7-Zip, WinRAR ou o utilitário do macOS/Windows compatível com AES.</p></>}
      </div>
    </Modal>
  );
}

function SendModal({ ir, R, user, onClose }) {
  const [to, setTo] = useState(ir.pdata.accountantEmail || ''); const [msg, setMsg] = useState(`Olá! Segue o pacote de organização do meu Imposto de Renda ${ir.year} gerado pelo Monvy.`);
  const [incPdf, setIncPdf] = useState(true); const [incXls, setIncXls] = useState(true); const [ok, setOk] = useState(false); const [busy, setBusy] = useState(false);
  async function send() {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) return toast.error('Informe um e-mail válido.');
    if (!ok) return toast.error('Confirme o destinatário e os anexos.');
    setBusy(true);
    try {
      const data = R(); const attachments = [];
      if (incPdf) attachments.push({ filename: `Relatorio_IRPF_${ir.year}.pdf`, contentType: 'application/pdf', content: await toBase64(await buildPdf(data)) });
      if (incXls) attachments.push({ filename: `Planilha_IRPF_${ir.year}.xlsx`, contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', content: await toBase64(await buildWorkbook(data)) });
      await Ai.taxSend({ to, message: msg, confirm: true, year: ir.year, attachments, userName: user?.full_name || user?.name });
      await ir.saveProfile({ accountantEmail: to, lastSentAt: new Date().toISOString() });
      toast.success(`Enviado para ${to}.`); onClose();
    } catch (e) { toast.error(e.message); } finally { setBusy(false); }
  }
  return (
    <Modal open onClose={onClose} title="Enviar ao contador" maxWidth="max-w-lg" footer={<><Button variant="outline" onClick={onClose}>Cancelar</Button><Button onClick={send} disabled={busy || !ok}>{busy ? <Spinner className="w-4 h-4" /> : <Send className="w-4 h-4" />} Confirmar envio</Button></>}>
      <div className="space-y-3 text-sm">
        <label className="block text-xs font-medium">E-mail do contador<TextInput className="mt-1" type="email" value={to} onChange={(e) => setTo(e.target.value)} placeholder="contador@escritorio.com.br" /></label>
        <label className="block text-xs font-medium">Mensagem<textarea value={msg} onChange={(e) => setMsg(e.target.value)} rows={4} className="mt-1 w-full rounded-xl bg-black/[.03] dark:bg-white/[.04] ring-1 ring-[hsl(var(--border))] px-3 py-2 text-sm outline-none" /></label>
        <p className="text-xs font-medium">Anexos</p>
        <label className="flex items-center gap-2"><input type="checkbox" checked={incPdf} onChange={(e) => setIncPdf(e.target.checked)} /> Relatório consolidado (PDF)</label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={incXls} onChange={(e) => setIncXls(e.target.checked)} /> Planilha (XLSX)</label>
        <Notice tone="slate">Os comprovantes originais não vão por e-mail (limite de tamanho): gere o ZIP com senha e compartilhe por um canal seguro.</Notice>
        <label className="flex items-start gap-2 rounded-xl ring-1 ring-amber-400/50 bg-amber-500/10 p-3"><input type="checkbox" className="mt-0.5" checked={ok} onChange={(e) => setOk(e.target.checked)} /><span>Conferi o destinatário <b>{to || '—'}</b> e autorizo o envio dos anexos selecionados, que contêm meus dados fiscais.</span></label>
      </div>
    </Modal>
  );
}
