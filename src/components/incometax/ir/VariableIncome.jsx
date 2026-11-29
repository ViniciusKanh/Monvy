import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, BarChart3, Zap, Building2, Coins, Globe, Layers, Receipt, TrendingDown, ShieldCheck, Sigma, Plus, Upload, ScanLine, Wand2, Link2, AlertTriangle, CheckCircle2, ExternalLink, Settings2, Briefcase, LineChart as LineIcon, Trash2 } from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, Legend, LineChart, Line } from 'recharts';
import { Ir } from '../../../api/entities.js';
import { Panel, TIP } from '../../kit.jsx';
import { Button, Modal } from '../../ui';
import { toast } from '../../../lib/toast.js';
import { guessClass } from '../../../lib/irpf/docPipeline.js';
import { Chip, DataTable, Notice, Kpi, MoneyInput, Lbl, TextInput, Sel, money, moneyC, pct, brDate, mkLabel } from './ui.jsx';
import { RecordDrawer } from './RecordDrawer.jsx';
import { DropZone, ImportQueue } from './DocCenter.jsx';

const CLS = [
  ['acao', 'Ações (à vista)', BarChart3, '#34d399'], ['daytrade', 'Day-trade', Zap, '#f472b6'], ['fii', 'Fundos imobiliários', Building2, '#a78bfa'],
  ['etf', 'ETFs', Layers, '#38bdf8'], ['bdr', 'BDRs', Globe, '#fbbf24'], ['cripto', 'Criptoativos', Coins, '#22d3ee'],
];
const OP_FIELDS = [
  { k: 'date', l: 'Data da negociação', t: 'date' }, { k: 'asset', l: 'Ativo (código)', ph: 'PETR4' },
  { k: 'asset_class', l: 'Classe', t: 'select', options: [['acao', 'Ação'], ['fii', 'FII'], ['etf', 'ETF'], ['bdr', 'BDR'], ['cripto', 'Criptoativo'], ['exterior', 'Exterior'], ['outro', 'Outro']] },
  { k: 'op', l: 'Operação', t: 'select', options: [['compra', 'Compra'], ['venda', 'Venda'], ['desdobramento', 'Desdobramento (fator)'], ['grupamento', 'Grupamento (fator)'], ['bonificacao', 'Bonificação']] },
  { k: 'mode', l: 'Modalidade', t: 'select', options: [['comum', 'Operação comum (swing)'], ['daytrade', 'Day-trade']] },
  { k: 'quantity', l: 'Quantidade', t: 'number' }, { k: 'price', l: 'Preço unitário (ou custo atribuído na bonificação)', t: 'money' }, { k: 'factor', l: 'Fator (desdobramento/grupamento)', t: 'number', hint: 'Ex.: 2 = 1 vira 2; 0,1 = 10 viram 1' },
  { k: 'fees', l: 'Corretagem + emolumentos + taxas', t: 'money' }, { k: 'irrf', l: 'IRRF (dedo-duro)', t: 'money' }, { k: 'broker', l: 'Corretora' }, { k: 'notes', l: 'Observações', t: 'textarea' },
];

export function VariableIncome({ ir, importer }) {
  const rv = ir.rv;
  const months = rv.available ? rv.meses : [];
  const lastWithOps = [...months].reverse().find((m) => m.vendasTotal > 0)?.mk;
  const [mk, setMk] = useState(lastWithOps || `${ir.year}-${String(ir.year === new Date().getFullYear() ? new Date().getMonth() + 1 : 12).padStart(2, '0')}`);
  const [drawer, setDrawer] = useState(null); const [initOpen, setInitOpen] = useState(false); const [darfOpen, setDarfOpen] = useState(false);
  const m = months.find((x) => x.mk === mk) || months[0];
  const step = (d) => { const i = months.findIndex((x) => x.mk === mk) + d; if (months[i]) setMk(months[i].mk); };
  const yearOps = ir.ops.filter((o) => String(o.date || '').startsWith(String(ir.year)));

  const chart = useMemo(() => months.map((x) => ({ name: mkLabel(x.mk).split('/')[0], ...Object.fromEntries(CLS.map(([k]) => [k, (x.classes[k]?.vendas || 0) / 100])) })), [months]);
  const lossChart = useMemo(() => months.map((x) => ({ name: mkLabel(x.mk).split('/')[0], comum: x.grupos.comum.prejuizoAcumulado / 100, daytrade: x.grupos.daytrade.prejuizoAcumulado / 100, fii: x.grupos.fii.prejuizoAcumulado / 100 })), [months]);
  const gainChart = useMemo(() => months.map((x) => { const g = Object.values(x.classes).reduce((s, c) => ({ ganho: s.ganho + c.ganho, perda: s.perda + c.perda }), { ganho: 0, perda: 0 }); return { name: mkLabel(x.mk).split('/')[0], ganho: g.ganho / 100, perda: -g.perda / 100 }; }), [months]);
  const carteira = useMemo(() => { const map = {}; for (const i of ir.investments || []) if (i.ticker) map[i.ticker.toUpperCase()] = Number(i.quantity) || 0; return map; }, [ir.investments]);

  const saveOp = async (v) => { const { id, created_date, updated_date, created_by_id, is_deleted, ...rest } = v; for (const k of ['quantity', 'price', 'fees', 'irrf', 'factor']) if (k in rest) rest[k] = rest[k] === '' || rest[k] == null ? (k === 'factor' ? null : 0) : Number(rest[k]); rest.asset = String(rest.asset || '').toUpperCase().trim(); if (!rest.asset_class) rest.asset_class = guessClass(rest.asset); rest.year = Number(String(rest.date || '').slice(0, 4)) || ir.year; if (id) await Ir.MarketOp.update(id, rest); else await Ir.MarketOp.create(rest); ir.invalidate('ops'); };
  const delOp = async (v) => { await Ir.MarketOp.remove(v.id); ir.invalidate('ops'); };

  if (!rv.available) return <Notice tone="amber">{rv.motivo}</Notice>;
  const cardData = (k) => {
    if (k === 'cripto') return { vendas: m.cripto.vendas, ganho: m.cripto.ganho - m.cripto.perda, prej: null, isento: m.cripto.isento, tem: m.cripto.vendas > 0, regra: m.cripto.isento ? 'Vendas ≤ R$ 35.000 no mês' : 'Ganho de capital: 15% a 22,5%' };
    const c = m.classes[k] || { vendas: 0, ganho: 0, perda: 0 };
    const grp = k === 'daytrade' ? 'daytrade' : k === 'fii' ? 'fii' : 'comum';
    const isento = k === 'acao' ? m.acaoIsenta : false;
    return { vendas: c.vendas, ganho: c.ganho - c.perda, prej: m.grupos[grp].prejuizoAcumulado, isento, tem: c.vendas > 0, regra: k === 'acao' ? (isento ? 'Vendas ≤ R$ 20.000 no mês' : 'Alíquota de 15% sobre o ganho') : k === 'daytrade' ? 'Alíquota de 20% (sem isenção)' : k === 'fii' ? 'Alíquota de 20% (sem isenção)' : 'Alíquota de 15% (sem isenção)' };
  };
  const ganhoTotal = Object.values(m.classes).reduce((s, c) => s + c.ganho - c.perda, 0);
  const baseTotal = Object.values(m.grupos).reduce((s, g) => s + g.base, 0);
  const isencao = m.acaoIsenta ? (m.classes.acao?.ganho || 0) : 0;
  const prejTotal = Object.values(rv.prejuizos).reduce((s, v) => s + v, 0);

  return (
    <div className="space-y-5">
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Panel tone="sky" title="Importar nota de corretagem / extrato" subtitle="PDF da nota, CSV/XLSX da corretora ou o arquivo de negociações exportado da Área do Investidor da B3." icon={Upload} iconClass="text-sky-400">
          <DropZone compact onFiles={(f) => importer.addFiles(f)} hint="Nota de corretagem (PDF), CSV ou XLSX" />
          <div className="flex flex-wrap gap-2 mt-3"><Chip tone="emerald"><ScanLine className="w-3 h-3" /> Leitura local (PDF/OCR)</Chip><Chip tone="violet"><Wand2 className="w-3 h-3" /> Classe do ativo sugerida</Chip><Chip tone="sky"><Link2 className="w-3 h-3" /> Sem conexão direta com a B3</Chip></div>
          <div className="mt-3"><ImportQueue queue={importer.queue} onClear={() => importer.setQueue([])} /></div>
          <p className="text-[11px] text-muted mt-2">Integração direta com B3/corretoras exige credenciais e APIs oficiais que o Monvy ainda não possui — por isso a importação é por arquivo.</p>
        </Panel>
        <Panel tone="violet" title="Posição inicial e prejuízos anteriores" subtitle="Sem o histórico de compras, o custo de aquisição não pode ser calculado." icon={Settings2} iconClass="text-violet-400" action={<Button size="sm" variant="outline" onClick={() => setInitOpen(true)}>Editar</Button>}>
          <div className="grid grid-cols-3 gap-2 text-sm">
            {[['Comum', 'comum'], ['Day-trade', 'daytrade'], ['FII', 'fii']].map(([l, k]) => <div key={k} className="rounded-xl ring-1 ring-[hsl(var(--border))] p-2.5"><p className="text-[11px] text-muted">Prejuízo em 31/12/{ir.year - 1} · {l}</p><b>{money(ir.pdata.rvInicial?.prejuizos?.[k] || 0)}</b></div>)}
          </div>
          <p className="text-xs text-muted mt-2">{Object.keys(ir.pdata.rvInicial?.posicoes || {}).length} ativo(s) com posição inicial informada.</p>
        </Panel>
      </div>

      <div className="flex items-center gap-2">
        <div className="flex items-center gap-1 rounded-xl ring-1 ring-[hsl(var(--border))] px-1 py-1 bg-[hsl(var(--card))]"><button onClick={() => step(-1)} className="p-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10" aria-label="Mês anterior"><ChevronLeft className="w-4 h-4" /></button><span className="px-2 font-semibold min-w-[110px] text-center capitalize">{mkLabel(mk)}</span><button onClick={() => step(1)} className="p-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10" aria-label="Próximo mês"><ChevronRight className="w-4 h-4" /></button></div>
        <span className="text-xs text-muted">Apuração mensal · {yearOps.length} operação(ões) em {ir.year}</span>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
        {CLS.map(([k, l, Ic, color]) => { const d = cardData(k); return (
          <div key={k} className="rounded-2xl ring-1 p-4 bg-[hsl(var(--card))]" style={{ '--tw-ring-color': `${color}55`, backgroundImage: `linear-gradient(140deg,${color}1c,transparent 60%)` }}>
            <div className="flex items-center justify-between gap-2"><p className="font-semibold text-sm flex items-center gap-2"><Ic className="w-4 h-4" style={{ color }} />{l}</p>{d.tem && <Chip tone={d.isento ? 'emerald' : 'rose'}>{d.isento ? 'Isento no mês' : 'Tributável'}</Chip>}</div>
            <div className="mt-3 space-y-1 text-xs">
              <p className="flex justify-between"><span className="text-muted">Total de vendas</span><b>{moneyC(d.vendas)}</b></p>
              <p className="flex justify-between"><span className="text-muted">Resultado líquido</span><b className={d.ganho >= 0 ? 'text-emerald-500' : 'text-rose-500'}>{moneyC(d.ganho)}</b></p>
              <p className="flex justify-between"><span className="text-muted">Prejuízo a compensar</span><b className="text-rose-400">{d.prej == null ? 'não compensa' : moneyC(d.prej)}</b></p>
            </div>
            <p className="text-[10px] text-muted mt-2 pt-2 border-t border-[hsl(var(--border))]">{d.tem ? d.regra : 'Sem vendas no mês'}</p>
          </div>); })}
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl ring-1 ring-emerald-400/50 p-4 bg-[hsl(var(--card))] flex items-center gap-3" style={{ backgroundImage: 'linear-gradient(135deg,rgba(16,185,129,.16),transparent 70%)' }}>
          <Receipt className="w-9 h-9 text-emerald-400" /><div className="flex-1"><p className="text-xs text-muted">DARF do mês (6015)</p><p className="font-display text-2xl font-bold text-emerald-600 dark:text-emerald-300">{moneyC(m.darfPagar)}</p><p className="text-[11px] text-muted">{m.darf ? `Vencimento: ${brDate(m.darf.vencimento)}` : m.darfAcumuladoAbaixoMinimo > 0 ? `${moneyC(m.darfAcumuladoAbaixoMinimo)} acumulado (abaixo de R$ 10)` : 'Nada a recolher'}</p></div>
          {m.darf && <Button size="sm" onClick={() => setDarfOpen(true)}>Emitir DARF</Button>}
        </div>
        <Kpi icon={TrendingDown} color="#f472b6" label="Prejuízo a compensar (fim do ano)" value={moneyC(prejTotal)} sub="saldo de todos os grupos" />
        <Kpi icon={ShieldCheck} color="#34d399" label="Isenção aplicada no mês" value={moneyC(isencao)} sub="ações com vendas ≤ R$ 20 mil" />
        <div className="rounded-2xl ring-1 ring-sky-400/40 p-4 bg-[hsl(var(--card))]"><p className="text-xs font-semibold flex items-center gap-1.5"><Sigma className="w-4 h-4 text-sky-400" /> Resumo da apuração</p><div className="grid grid-cols-3 gap-2 mt-2 text-xs"><div><p className="text-muted">Resultado</p><b className="text-emerald-500">{moneyC(ganhoTotal)}</b></div><div><p className="text-muted">Base tributável</p><b>{moneyC(baseTotal)}</b></div><div><p className="text-muted">Imposto</p><b className="text-rose-500">{moneyC(m.imposto + m.cripto.imposto)}</b></div></div></div>
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <Panel tone="sky" title="Imposto por modalidade" icon={LineIcon} iconClass="text-sky-400">
          <table className="w-full text-sm"><thead><tr className="text-xs text-muted text-left"><th className="py-1.5">Modalidade</th><th className="text-right">Alíquota</th><th className="text-right">Base</th><th className="text-right">Compensado</th><th className="text-right">Imposto</th></tr></thead>
            <tbody className="divide-y divide-[hsl(var(--border))]">
              {[['Ações, ETFs e BDRs (comum)', m.grupos.comum], ['Day-trade', m.grupos.daytrade], ['Fundos imobiliários', m.grupos.fii]].map(([l, g]) => <tr key={l}><td className="py-2">{l}</td><td className="text-right">{pct(g.aliq, 0)}</td><td className="text-right">{moneyC(g.base)}</td><td className="text-right text-muted">{moneyC(g.compensado)}</td><td className="text-right font-semibold text-rose-500">{moneyC(g.imposto)}</td></tr>)}
              <tr><td className="py-2">Criptoativos (ganho de capital)</td><td className="text-right">15–22,5%</td><td className="text-right">{moneyC(m.cripto.isento ? 0 : m.cripto.ganho)}</td><td className="text-right text-muted">—</td><td className="text-right font-semibold text-rose-500">{moneyC(m.cripto.imposto)}</td></tr>
              <tr className="font-semibold"><td className="py-2">Total do mês</td><td /><td className="text-right">{moneyC(baseTotal)}</td><td /><td className="text-right text-rose-500">{moneyC(m.imposto + m.cripto.imposto)}</td></tr>
            </tbody></table>
          <p className="text-[11px] text-muted mt-2">IRRF retido na fonte é abatido do imposto do mesmo grupo. Prejuízos só compensam ganhos do mesmo grupo (comum, day-trade, FII); criptoativos não compensam. {m.cripto.darf ? `Cripto: DARF ${m.cripto.darf.codigo}, vence ${brDate(m.cripto.darf.vencimento)}.` : ''}</p>
        </Panel>
        <Panel tone="violet" title="Vendas no ano por modalidade" icon={BarChart3} iconClass="text-violet-400">
          <div className="h-56"><ResponsiveContainer><BarChart data={chart}><CartesianGrid vertical={false} stroke="hsl(var(--border))" strokeDasharray="3 3" /><XAxis dataKey="name" tick={{ fontSize: 10 }} axisLine={false} tickLine={false} /><YAxis tick={{ fontSize: 10 }} axisLine={false} tickLine={false} tickFormatter={(v) => (v >= 1000 ? `${Math.round(v / 1000)}k` : v)} /><Tooltip contentStyle={TIP} formatter={(v) => money(v)} /><Legend wrapperStyle={{ fontSize: 10 }} />{CLS.map(([k, l, , color], i) => <Bar key={k} dataKey={k} name={l} stackId="v" fill={color} radius={i === CLS.length - 1 ? [4, 4, 0, 0] : undefined} />)}</BarChart></ResponsiveContainer></div>
        </Panel>
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
        <Panel tone="emerald" title="Ganhos e perdas realizados por mês" icon={BarChart3} iconClass="text-emerald-400"><div className="h-48"><ResponsiveContainer><BarChart data={gainChart}><CartesianGrid vertical={false} stroke="hsl(var(--border))" strokeDasharray="3 3" /><XAxis dataKey="name" tick={{ fontSize: 10 }} axisLine={false} tickLine={false} /><YAxis tick={{ fontSize: 10 }} axisLine={false} tickLine={false} /><Tooltip contentStyle={TIP} formatter={(v) => money(v)} /><Bar dataKey="ganho" name="Ganhos" fill="#34d399" radius={[4, 4, 0, 0]} /><Bar dataKey="perda" name="Perdas" fill="#f43f5e" radius={[0, 0, 4, 4]} /></BarChart></ResponsiveContainer></div><p className="text-[11px] text-muted">Só resultados de vendas (realizados). Valorização da carteira não é tributada até a venda.</p></Panel>
        <Panel tone="rose" title="Evolução dos prejuízos acumulados" icon={TrendingDown} iconClass="text-rose-400"><div className="h-48"><ResponsiveContainer><LineChart data={lossChart}><CartesianGrid vertical={false} stroke="hsl(var(--border))" strokeDasharray="3 3" /><XAxis dataKey="name" tick={{ fontSize: 10 }} axisLine={false} tickLine={false} /><YAxis tick={{ fontSize: 10 }} axisLine={false} tickLine={false} /><Tooltip contentStyle={TIP} formatter={(v) => money(v)} /><Legend wrapperStyle={{ fontSize: 10 }} /><Line dataKey="comum" name="Comum" stroke="#34d399" strokeWidth={2} dot={false} /><Line dataKey="daytrade" name="Day-trade" stroke="#f472b6" strokeWidth={2} dot={false} /><Line dataKey="fii" name="FII" stroke="#a78bfa" strokeWidth={2} dot={false} /></LineChart></ResponsiveContainer></div></Panel>
      </div>

      {rv.alerts.length > 0 && <Panel tone="amber" title="Alertas" icon={AlertTriangle} iconClass="text-amber-400"><ul className="space-y-1.5 text-sm">{rv.alerts.map((a, i) => <li key={i} className="flex gap-2"><AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />{a.texto}</li>)}</ul></Panel>}

      <Panel title={`Operações de ${ir.year}`} icon={Briefcase} iconClass="text-sky-400" action={<Button size="sm" onClick={() => setDrawer({ date: `${mk}-01`, op: 'compra', mode: 'comum', asset_class: 'acao' })}><Plus className="w-4 h-4" /> Operação</Button>}>
        <DataTable minWidth={880} rows={yearOps} empty="Nenhuma operação. Importe notas de corretagem ou lance manualmente." onRow={(r) => setDrawer(r)} columns={[
          { key: 'd', label: 'Data', sort: (r) => r.date, render: (r) => brDate(r.date) },
          { key: 'a', label: 'Ativo', sort: (r) => r.asset, render: (r) => <b>{r.asset}</b> },
          { key: 'c', label: 'Classe', render: (r) => <Chip tone="sky">{r.asset_class}</Chip> },
          { key: 'o', label: 'Operação', render: (r) => <Chip tone={r.op === 'venda' ? 'rose' : r.op === 'compra' ? 'emerald' : 'violet'}>{r.op}{r.mode === 'daytrade' ? ' · DT' : ''}</Chip> },
          { key: 'q', label: 'Qtd.', right: true, render: (r) => Number(r.quantity).toLocaleString('pt-BR') },
          { key: 'p', label: 'Preço', right: true, render: (r) => money(r.price) },
          { key: 'f', label: 'Custos', right: true, render: (r) => money(r.fees) },
          { key: 'v', label: 'Total', right: true, render: (r) => money(Number(r.quantity) * Number(r.price)) },
          { key: 'x', label: '', render: (r) => (r.document_id ? <span title="Veio de um documento">📎</span> : null) },
        ]} />
      </Panel>

      <Panel tone="emerald" title="Posição fiscal em 31/12 (custo médio)" subtitle="Base para a ficha Bens e direitos — compare com a carteira em Investimentos." icon={Layers} iconClass="text-emerald-400">
        <DataTable minWidth={640} rows={rv.posicoes} rowKey={(r) => r.asset} empty="Sem posições." columns={[
          { key: 'a', label: 'Ativo', render: (r) => <b>{r.asset}</b> }, { key: 'c', label: 'Classe', render: (r) => r.cls },
          { key: 'q', label: 'Quantidade', right: true, render: (r) => r.qty.toLocaleString('pt-BR') },
          { key: 'm', label: 'Custo médio', right: true, render: (r) => moneyC(r.avg) }, { key: 't', label: 'Custo total', right: true, render: (r) => moneyC(r.cost) },
          { key: 'd', label: 'Carteira', render: (r) => (carteira[r.asset] == null ? <span className="text-xs text-muted">não cadastrado</span> : Math.abs(carteira[r.asset] - r.qty) > 1e-6 ? <Chip tone="amber">diverge ({carteira[r.asset]})</Chip> : <Chip tone="emerald"><CheckCircle2 className="w-3 h-3" /> confere</Chip>) },
        ]} />
      </Panel>
      <Notice tone="slate">{rv.fonte} {rv.observacao}</Notice>

      <RecordDrawer open={!!drawer} onClose={() => setDrawer(null)} title={drawer?.id ? 'Editar operação' : 'Nova operação'} fields={OP_FIELDS} value={drawer} onSave={saveOp} onDelete={delOp} notice="Operações de compra e venda do mesmo ativo no mesmo dia são day-trade: marque a modalidade." />
      <InitialPositions open={initOpen} onClose={() => setInitOpen(false)} ir={ir} />
      <Modal open={darfOpen} onClose={() => setDarfOpen(false)} title={`DARF renda variável — ${mkLabel(mk)}`}>
        {m.darf && <div className="space-y-3 text-sm"><div className="rounded-xl ring-1 ring-[hsl(var(--border))] divide-y divide-[hsl(var(--border))]">{[['Código da receita', m.darf.codigo], ['Período de apuração', mkLabel(mk)], ['Valor', moneyC(m.darf.valor)], ['Vencimento', brDate(m.darf.vencimento)]].map(([l, v]) => <p key={l} className="flex justify-between px-3 py-2"><span className="text-muted">{l}</span><b>{v}</b></p>)}</div>
          <Notice>Emita o DARF no Sicalc da Receita Federal com os dados acima. Depois, registre o pagamento importando o comprovante na Central de Documentos.</Notice>
          <a href="https://sicalc.receita.economia.gov.br/sicalc/principal" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-sky-500 underline text-xs"><ExternalLink className="w-3 h-3" /> Abrir o Sicalc</a>
          <Button className="w-full" onClick={async () => { await Ir.Payment.create({ year: ir.year, competence: mk, code: m.darf.codigo, kind: 'rv', amount: m.darf.valor / 100, due_date: m.darf.vencimento, paid_amount: m.darf.valor / 100, paid_date: new Date().toISOString().slice(0, 10), status: 'pago' }); ir.invalidate('pay'); setDarfOpen(false); toast.success('Pagamento registrado.'); }}><CheckCircle2 className="w-4 h-4" /> Registrar como pago hoje</Button></div>}
      </Modal>
    </div>
  );
}

function InitialPositions({ open, onClose, ir }) {
  const init = ir.pdata.rvInicial || {};
  const [pre, setPre] = useState(init.prejuizos || {});
  const [rows, setRows] = useState(Object.entries(init.posicoes || {}).map(([asset, p]) => ({ asset, ...p })));
  const save = async () => {
    const posicoes = {}; for (const r of rows) if (r.asset && Number(r.qty) > 0) posicoes[r.asset.toUpperCase()] = { qty: Number(r.qty), cost: Number(r.cost) || 0, asset_class: r.asset_class || guessClass(r.asset) };
    await ir.saveProfile({ rvInicial: { posicoes, prejuizos: { comum: Number(pre.comum) || 0, daytrade: Number(pre.daytrade) || 0, fii: Number(pre.fii) || 0 } } });
    toast.success('Posição inicial salva.'); onClose();
  };
  return (
    <Modal open={open} onClose={onClose} title={`Posição em 31/12/${ir.year - 1}`} maxWidth="max-w-2xl" footer={<><Button variant="outline" onClick={onClose}>Cancelar</Button><Button onClick={save}>Salvar</Button></>}>
      <div className="space-y-4 text-sm">
        <div className="grid grid-cols-3 gap-2">{[['comum', 'Prejuízo comum'], ['daytrade', 'Prejuízo day-trade'], ['fii', 'Prejuízo FII']].map(([k, l]) => <Lbl key={k} label={l}><MoneyInput value={pre[k] ?? ''} onChange={(v) => setPre((s) => ({ ...s, [k]: v }))} /></Lbl>)}</div>
        <div>
          <p className="font-semibold mb-2">Ativos em carteira (custo total de aquisição)</p>
          {rows.map((r, i) => (
            <div key={i} className="grid grid-cols-[1fr_90px_120px_110px_32px] gap-2 mb-2">
              <TextInput placeholder="Ativo" value={r.asset} onChange={(e) => setRows((s) => s.map((x, j) => (j === i ? { ...x, asset: e.target.value.toUpperCase() } : x)))} />
              <TextInput type="number" placeholder="Qtd." value={r.qty ?? ''} onChange={(e) => setRows((s) => s.map((x, j) => (j === i ? { ...x, qty: e.target.value } : x)))} />
              <MoneyInput value={r.cost ?? ''} onChange={(v) => setRows((s) => s.map((x, j) => (j === i ? { ...x, cost: v } : x)))} />
              <Sel value={r.asset_class || guessClass(r.asset)} onChange={(e) => setRows((s) => s.map((x, j) => (j === i ? { ...x, asset_class: e.target.value } : x)))}>{['acao', 'fii', 'etf', 'bdr', 'cripto'].map((c) => <option key={c} value={c}>{c}</option>)}</Sel>
              <button onClick={() => setRows((s) => s.filter((_, j) => j !== i))} className="text-muted hover:text-rose-500" aria-label="Remover"><Trash2 className="w-4 h-4" /></button>
            </div>
          ))}
          <Button size="sm" variant="outline" onClick={() => setRows((s) => [...s, { asset: '', qty: '', cost: '' }])}><Plus className="w-4 h-4" /> Ativo</Button>
        </div>
        <Notice>Use os valores da ficha Bens e direitos da declaração anterior (custo de aquisição) e os prejuízos a compensar informados nela.</Notice>
      </div>
    </Modal>
  );
}
