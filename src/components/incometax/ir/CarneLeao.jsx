import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, CalendarDays, Plus, Minus, Database, Percent, Receipt, Gauge, Barcode, Save, Trash2, Wallet, BookOpen, HelpCircle, ExternalLink, CheckCircle2, BarChart3, History, FileText, Pencil } from 'lucide-react';
import { ResponsiveContainer, ComposedChart, Bar, Line, XAxis, YAxis, Tooltip, CartesianGrid, Legend } from 'recharts';
import { Ir } from '../../../api/entities.js';
import { Panel, TIP } from '../../kit.jsx';
import { Button, Modal } from '../../ui';
import { toast } from '../../../lib/toast.js';
import { maskDoc } from '../../../lib/irpf/docTypes.js';
import { Kpi, Chip, MoneyInput, Lbl, Notice, DataTable, money, moneyC, pct, brDate, mkLabel } from './ui.jsx';
import { RecordDrawer } from './RecordDrawer.jsx';
import { DarfArt } from './IrArt.jsx';

export const CL_STATUS = { nao_iniciada: ['Não iniciada', 'slate'], em_preenchimento: ['Em preenchimento', 'sky'], calculada: ['Calculada', 'violet'], revisada: ['Revisada', 'emerald'], aguardando_pagamento: ['Aguardando pagamento', 'amber'], paga: ['Paga', 'emerald'], em_atraso: ['Em atraso', 'rose'], nao_aplicavel: ['Não aplicável', 'slate'] };
const ENTRY_FIELDS = [
  { k: 'payer_name', l: 'Fonte pagadora', full: true }, { k: 'payer_doc', l: 'CPF / identificação' }, { k: 'date', l: 'Data do recebimento', t: 'date' },
  { k: 'nature', l: 'Natureza', t: 'select', options: [['servicos_pf', 'Trabalho não assalariado (pessoa física)'], ['aluguel', 'Aluguel recebido de pessoa física'], ['exterior', 'Rendimento recebido do exterior'], ['pensao', 'Pensão alimentícia recebida'], ['outros', 'Outros rendimentos sujeitos ao Carnê-Leão']] },
  { k: 'amount', l: 'Valor', t: 'money' }, { k: 'notes', l: 'Observações', t: 'textarea' },
];
const CASH_FIELDS = [
  { k: 'date', l: 'Data', t: 'date' }, { k: 'category', l: 'Categoria', t: 'select', options: [['estrutura', 'Aluguel/estrutura'], ['comunicacao', 'Comunicação/internet'], ['software', 'Software/assinaturas'], ['material', 'Material de consumo'], ['servicos', 'Serviços de terceiros'], ['outros', 'Outras despesas']] },
  { k: 'description', l: 'Descrição', full: true }, { k: 'amount', l: 'Valor', t: 'money' },
  { k: 'eligible', l: 'Vínculo com a atividade', t: 'check', checkLabel: 'Necessária à atividade profissional (dedutível)' }, { k: 'notes', l: 'Observações', t: 'textarea' },
];
const isCurrentStatus = (m, today) => {
  if (m.mon?.status) return m.mon.status;
  if (m.info.rend <= 0) return 'nao_iniciada';
  if (m.r.available && m.r.escolhido.devido > 0 && m.paid <= 0 && m.r.darf.vencimento < today) return 'em_atraso';
  return 'em_preenchimento';
};

function BlurMoney({ initial, onCommit }) {
  const [v, setV] = useState(initial);
  return <MoneyInput value={v} onChange={setV} onBlur={() => String(v) !== String(initial) && onCommit(v)} />;
}

export function CarneLeao({ ir, importer }) {
  const today = new Date().toISOString().slice(0, 10);
  const defaultMk = (ir.year === new Date().getFullYear() ? today.slice(0, 7) : `${ir.year}-12`);
  const [mk, setMk] = useState(defaultMk.startsWith(String(ir.year)) ? defaultMk : `${ir.year}-01`);
  const [drawer, setDrawer] = useState(null); const [darfOpen, setDarfOpen] = useState(false); const [pay, setPay] = useState({ amount: '', date: today }); const [histAll, setHistAll] = useState(false);
  const cur = ir.carne.find((m) => m.mk === mk) || ir.carne[0];
  const md = cur.mon?.data || {};
  const status = isCurrentStatus(cur, today);
  const r = cur.r;
  const step = (d) => { const [y, m] = mk.split('-').map(Number); const nm = m + d; if (nm < 1 || nm > 12) return; setMk(`${y}-${String(nm).padStart(2, '0')}`); };
  const monthEntries = ir.entries.filter((e) => e.competence === mk);
  const monthCash = ir.cash.filter((c) => c.competence === mk);

  async function saveMonthly(patch, newStatus) {
    const data = { ...md, ...patch };
    const tax = r.available ? r.escolhido.devido / 100 : 0;
    if (cur.mon) await Ir.Monthly.update(cur.mon.id, { data, status: newStatus || cur.mon.status, tax_due: tax });
    else await Ir.Monthly.create({ year: ir.year, competence: mk, kind: 'carne_leao', data, status: newStatus || 'em_preenchimento', tax_due: tax });
    ir.invalidate('monthly');
  }
  const saveEntry = async (v) => { const { id, created_date, updated_date, created_by_id, is_deleted, ...rest } = v; rest.amount = Number(rest.amount) || 0; rest.payer_doc = String(rest.payer_doc || '').replace(/\D/g, ''); rest.competence = (rest.date || '').slice(0, 7) || mk; rest.year = Number(rest.competence.slice(0, 4)); if (id) await Ir.IncomeEntry.update(id, rest); else await Ir.IncomeEntry.create(rest); ir.invalidate('entries'); if (!cur.mon) await saveMonthly({}, 'em_preenchimento'); };
  const saveCash = async (v) => { const { id, created_date, updated_date, created_by_id, is_deleted, ...rest } = v; rest.amount = Number(rest.amount) || 0; rest.competence = (rest.date || '').slice(0, 7) || mk; rest.year = Number(rest.competence.slice(0, 4)); rest.eligible = rest.eligible !== false; if (id) await Ir.Cashbook.update(id, rest); else await Ir.Cashbook.create(rest); ir.invalidate('cash'); };
  async function registerPayment() {
    const amount = Number(pay.amount) || 0; if (!amount) return toast.error('Informe o valor pago.');
    await Ir.Payment.create({ year: ir.year, competence: mk, code: '0190', kind: 'carne_leao', amount: r.available ? r.escolhido.devido / 100 : amount, due_date: r.darf?.vencimento, paid_amount: amount, paid_date: pay.date, status: 'pago' });
    await saveMonthly({}, 'paga'); ir.invalidate('pay'); setDarfOpen(false); toast.success('Pagamento registrado.');
  }
  async function clearMonth() {
    if (!window.confirm(`Limpar a competência ${mkLabel(mk)}? Rendimentos e despesas do mês serão excluídos.`)) return;
    for (const e of monthEntries) await Ir.IncomeEntry.remove(e.id);
    for (const c of monthCash) await Ir.Cashbook.remove(c.id);
    if (cur.mon) await Ir.Monthly.remove(cur.mon.id);
    ir.invalidate(); toast.success('Competência limpa.');
  }

  const last6 = useMemo(() => {
    const idx = ir.carne.findIndex((m) => m.mk === mk);
    return ir.carne.slice(Math.max(0, idx - 5), idx + 1).map((m) => ({ name: mkLabel(m.mk), rend: m.info.rend, base: m.r.available ? m.r.escolhido.base / 100 : 0, ir: m.r.available ? m.r.escolhido.devido / 100 : 0, aliq: m.r.available ? Number(m.r.aliqEfetiva.toFixed(2)) : 0 }));
  }, [ir.carne, mk]);
  const sumRange = last6.reduce((s, x) => ({ rend: s.rend + x.rend, ir: s.ir + x.ir }), { rend: 0, ir: 0 });
  const hist = ir.carne.filter((m) => m.info.rend > 0 || m.mon).slice().reverse();

  return (
    <div className="grid gap-5 2xl:grid-cols-[minmax(0,1fr)_400px]">
      <div className="space-y-5 min-w-0">
        <Panel tone="sky" title="Carnê-Leão — apuração mensal" subtitle="Rendimentos recebidos de pessoa física ou do exterior. Receitas de PJ/MEI não entram aqui." icon={CalendarDays} iconClass="text-sky-400">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1 rounded-xl ring-1 ring-[hsl(var(--border))] px-1 py-1"><button onClick={() => step(-1)} className="p-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10" aria-label="Mês anterior"><ChevronLeft className="w-4 h-4" /></button><span className="px-2 font-semibold min-w-[120px] text-center capitalize">{mkLabel(mk)}</span><button onClick={() => step(1)} className="p-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10" aria-label="Próximo mês"><ChevronRight className="w-4 h-4" /></button></div>
            <Chip tone={CL_STATUS[status]?.[1]}>{CL_STATUS[status]?.[0]}</Chip>
            <div className="flex-1" />
            <Button size="sm" variant="outline" onClick={() => setDrawer({ type: 'entry', value: { date: `${mk}-01`, nature: 'servicos_pf' } })}><Plus className="w-4 h-4" /> Rendimento</Button>
            <button onClick={() => saveMonthly({}, status === 'nao_aplicavel' ? 'nao_iniciada' : 'nao_aplicavel')} className="text-xs text-muted underline">{status === 'nao_aplicavel' ? 'reativar mês' : 'não aplicável'}</button>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-4">
            <Lbl label="Rendimento do mês"><div className="h-10 rounded-xl ring-1 ring-[hsl(var(--border))] px-3 flex items-center font-semibold tabular-nums">{money(cur.info.rend)}</div><span className="text-[10px] text-muted">{monthEntries.length} recebimento(s) lançado(s)</span></Lbl>
            <Lbl label="INSS recolhido (carnê/GPS)"><BlurMoney key={`inss-${mk}-${md.inss}`} initial={md.inss ?? ''} onCommit={(v) => saveMonthly({ inss: v })} /></Lbl>
            <Lbl label="Dependentes"><div className="flex items-center gap-2"><button className="w-10 h-10 rounded-xl ring-1 ring-[hsl(var(--border))] grid place-items-center" onClick={() => saveMonthly({ dependentes: Math.max(0, (md.dependentes ?? ir.dependentes) - 1) })} aria-label="Menos"><Minus className="w-4 h-4" /></button><b className="flex-1 text-center">{md.dependentes ?? ir.dependentes}</b><button className="w-10 h-10 rounded-xl ring-1 ring-[hsl(var(--border))] grid place-items-center" onClick={() => saveMonthly({ dependentes: (md.dependentes ?? ir.dependentes) + 1 })} aria-label="Mais"><Plus className="w-4 h-4" /></button></div><span className="text-[10px] text-muted">{moneyC(ir.rules?.dependenteMensal || 0)} por dependente</span></Lbl>
            <Lbl label="Despesas do livro-caixa"><div className="h-10 rounded-xl ring-1 ring-[hsl(var(--border))] px-3 flex items-center tabular-nums">{money(cur.info.livro)}</div><span className="text-[10px] text-muted">{r.available && r.deducoes.livroCaixa / 100 < cur.info.livro ? 'excedente vai para o mês seguinte' : 'abaixo, em Despesas profissionais'}</span></Lbl>
          </div>
          {!r.available ? <Notice className="mt-4" tone="amber">{r.motivo}</Notice> : (
            <>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-4">
                <Kpi icon={Database} color="#34d399" label="Base de cálculo" value={moneyC(r.escolhido.base)} sub={r.escolhido.modelo === 'simplificado' ? 'com desconto simplificado mensal' : 'rendimento − deduções'} />
                <Kpi icon={Percent} color="#a78bfa" label="Alíquota da faixa" value={pct(r.escolhido.aliq, 1)} sub={`faixa ${r.escolhido.faixa} · parcela ${moneyC(r.escolhido.ded)}`} />
                <Kpi icon={Receipt} color="#f472b6" label="IR do mês (DARF)" value={moneyC(r.escolhido.devido)} sub={`código 0190${r.escolhido.reducao ? ` · redução ${moneyC(r.escolhido.reducao)}` : ''}`} />
                <Kpi icon={Gauge} color="#38bdf8" label="Alíquota efetiva" value={pct(r.aliqEfetiva, 2)} sub="IR ÷ rendimento do mês" />
              </div>
              <p className="text-[11px] text-muted mt-2">Aplicado o {r.escolhido.modelo === 'simplificado' ? `desconto simplificado mensal (${moneyC(Math.min(r.simplificado.abatimento, r.rendimentos))})` : 'conjunto de deduções legais'}, que resultou no menor imposto. Tabela {r.lei}{ir.rules?.reducaoMensal ? ' com redução da Lei 15.270/2025' : ''}.</p>
              <div className="flex flex-wrap gap-2 mt-4">
                <Button onClick={() => setDarfOpen(true)} disabled={r.escolhido.devido <= 0} className="!bg-gradient-to-r !from-sky-500 !to-violet-600"><Barcode className="w-4 h-4" /> Gerar DARF</Button>
                <Button variant="outline" onClick={() => { saveMonthly({}, 'calculada'); toast.success('Competência salva.'); }}><Save className="w-4 h-4" /> Salvar competência</Button>
                <Button variant="outline" onClick={() => { saveMonthly({}, 'revisada'); toast.success('Competência marcada como revisada.'); }}><CheckCircle2 className="w-4 h-4" /> Revisada</Button>
                <Button variant="ghost" onClick={clearMonth}><Trash2 className="w-4 h-4" /> Limpar valores</Button>
              </div>
            </>
          )}
        </Panel>

        <div className="grid gap-5 xl:grid-cols-2">
          <Panel tone="violet" title="Rendimentos do mês" icon={Wallet} iconClass="text-violet-400" action={<Button size="sm" variant="outline" onClick={() => setDrawer({ type: 'entry', value: { date: `${mk}-01`, nature: 'servicos_pf' } })}><Plus className="w-4 h-4" /> Adicionar</Button>}>
            <DataTable minWidth={420} pageSize={6} rows={monthEntries} empty="Nenhum recebimento neste mês." onRow={(x) => setDrawer({ type: 'entry', value: x })} columns={[
              { key: 'p', label: 'Fonte', render: (x) => <span><b className="block">{x.payer_name || '—'}</b><span className="text-[11px] text-muted">{maskDoc(x.payer_doc)} · {brDate(x.date)}</span></span> },
              { key: 'n', label: 'Natureza', render: (x) => <span className="text-xs">{ENTRY_FIELDS[3].options.find((o) => o[0] === x.nature)?.[1] || x.nature}</span> },
              { key: 'v', label: 'Valor', right: true, render: (x) => money(x.amount) },
            ]} />
            <div className="mt-3"><button onClick={() => importer && document.getElementById('cl-drop')?.click()} className="hidden" /></div>
          </Panel>
          <Panel tone="amber" title="Despesas profissionais (livro-caixa)" icon={BookOpen} iconClass="text-amber-400" action={<Button size="sm" variant="outline" onClick={() => setDrawer({ type: 'cash', value: { date: `${mk}-05`, category: 'estrutura', eligible: true } })}><Plus className="w-4 h-4" /> Despesa</Button>}>
            <DataTable minWidth={420} pageSize={6} rows={monthCash} empty="Nenhuma despesa no mês." onRow={(x) => setDrawer({ type: 'cash', value: x })} columns={[
              { key: 'd', label: 'Descrição', render: (x) => <span><span className="block">{x.description}</span><span className="text-[11px] text-muted">{brDate(x.date)}</span></span> },
              { key: 'c', label: 'Categoria', render: (x) => <Chip tone="violet">{CASH_FIELDS[1].options.find((o) => o[0] === x.category)?.[1] || x.category}</Chip> },
              { key: 'e', label: '', render: (x) => (x.eligible === false ? <Chip tone="slate">não dedutível</Chip> : null) },
              { key: 'v', label: 'Valor', right: true, render: (x) => money(x.amount) },
            ]} />
            <p className="text-[11px] text-muted mt-2">Livro-caixa vale para quem exerce atividade profissional como autônomo; despesas pessoais não são dedutíveis. Guarde notas e recibos.</p>
          </Panel>
        </div>

        <Panel tone="emerald" title="Evolução da apuração (últimos 6 meses)" subtitle="Base de cálculo, IR do mês e alíquota efetiva." icon={BarChart3} iconClass="text-emerald-400">
          <div className="grid lg:grid-cols-[minmax(0,1fr)_220px] gap-4">
            <div className="h-56"><ResponsiveContainer><ComposedChart data={last6}><CartesianGrid vertical={false} stroke="hsl(var(--border))" strokeDasharray="3 3" /><XAxis dataKey="name" tick={{ fontSize: 10 }} axisLine={false} tickLine={false} /><YAxis yAxisId="l" tick={{ fontSize: 10 }} axisLine={false} tickLine={false} tickFormatter={(v) => (v >= 1000 ? `${Math.round(v / 1000)}k` : v)} /><YAxis yAxisId="r" orientation="right" tick={{ fontSize: 10 }} axisLine={false} tickLine={false} tickFormatter={(v) => `${v}%`} /><Tooltip contentStyle={TIP} formatter={(v, n) => (n === 'Alíquota efetiva' ? `${String(v).replace('.', ',')}%` : money(v))} /><Legend wrapperStyle={{ fontSize: 11 }} /><Bar yAxisId="l" dataKey="base" name="Base de cálculo" fill="#2dd4bf" radius={[4, 4, 0, 0]} /><Bar yAxisId="l" dataKey="ir" name="IR do mês" fill="#a855f7" radius={[4, 4, 0, 0]} /><Line yAxisId="r" dataKey="aliq" name="Alíquota efetiva" stroke="#e879f9" strokeWidth={2} dot={{ r: 3 }} /></ComposedChart></ResponsiveContainer></div>
            <div className="rounded-2xl ring-1 ring-[hsl(var(--border))] p-3 text-sm space-y-2 self-start"><p className="font-semibold">Resumo do período</p><p className="flex justify-between"><span className="text-muted">Rendimentos</span><b>{money(sumRange.rend)}</b></p><p className="flex justify-between"><span className="text-muted">IR apurado</span><b>{money(sumRange.ir)}</b></p><p className="flex justify-between"><span className="text-muted">Alíquota média</span><b>{pct(sumRange.rend ? (sumRange.ir / sumRange.rend) * 100 : 0, 2)}</b></p></div>
          </div>
        </Panel>
      </div>

      <div className="space-y-5">
        <section className="rounded-3xl p-5 ring-1 ring-violet-400/50 bg-[hsl(var(--card))] shadow-[0_0_34px_-14px_rgba(139,92,246,.6)]" style={{ backgroundImage: 'radial-gradient(90% 120% at 100% 0%,rgba(139,92,246,.2),transparent 60%)' }}>
          <h3 className="font-semibold text-lg flex items-center gap-2"><HelpCircle className="w-5 h-5 text-sky-400" /> Como funciona o Carnê-Leão?</h3>
          <DarfArt className="w-full h-24 mt-2" />
          <ul className="space-y-3 text-sm mt-2">
            <li className="flex gap-3"><CalendarDays className="w-5 h-5 text-violet-400 shrink-0" /><span><b>Vencimento</b><br /><span className="text-muted text-xs">Último dia útil do mês seguinte ao recebimento{r.available ? ` — para ${mkLabel(mk)}: ${brDate(r.darf.vencimento)}` : ''}.</span></span></li>
            <li className="flex gap-3"><Barcode className="w-5 h-5 text-violet-400 shrink-0" /><span><b>Código de receita 0190</b><br /><span className="text-muted text-xs">IRPF — Carnê-Leão, para rendimentos de pessoa física e do exterior sem vínculo empregatício.</span></span></li>
            <li className="flex gap-3"><FileText className="w-5 h-5 text-violet-400 shrink-0" /><span><b>Como o DARF é calculado</b><br /><span className="text-muted text-xs">Rendimento do mês menos INSS, dependentes, pensão e livro-caixa (ou o desconto simplificado mensal, se for melhor), aplicando a tabela progressiva mensal.</span></span></li>
          </ul>
          <a href="https://cav.receita.fazenda.gov.br" target="_blank" rel="noreferrer" className="mt-4 w-full inline-flex items-center justify-center gap-2 rounded-xl ring-1 ring-sky-400/50 py-2 text-sm font-semibold text-sky-600 dark:text-sky-300 hover:bg-sky-500/10"><ExternalLink className="w-4 h-4" /> Carnê-Leão Web (e-CAC)</a>
        </section>
        <Panel tone="sky" title="Histórico da apuração mensal" icon={History} iconClass="text-sky-400">
          {hist.length === 0 ? <p className="text-sm text-muted">Nenhuma competência com rendimentos em {ir.year}.</p> : (
            <ol className="relative border-l border-[hsl(var(--border))] ml-1.5 space-y-3">
              {(histAll ? hist : hist.slice(0, 5)).map((m) => { const st = isCurrentStatus(m, today); return (
                <li key={m.mk} className="pl-4 relative"><span className={`absolute -left-[5px] top-1.5 w-2.5 h-2.5 rounded-full ${st === 'paga' ? 'bg-emerald-400' : st === 'em_atraso' ? 'bg-rose-400' : 'bg-amber-400'}`} />
                  <button onClick={() => setMk(m.mk)} className="w-full text-left flex items-center gap-2 text-sm"><b className="w-20 capitalize">{mkLabel(m.mk)}</b><span className="text-xs text-muted flex-1">Base {m.r.available ? moneyC(m.r.escolhido.base) : '—'} · IR {m.r.available ? moneyC(m.r.escolhido.devido) : '—'}</span><Chip tone={CL_STATUS[st]?.[1]}>{CL_STATUS[st]?.[0]}</Chip></button></li>); })}
            </ol>
          )}
          {hist.length > 5 && <button onClick={() => setHistAll((v) => !v)} className="mt-3 text-xs text-sky-500">{histAll ? 'Mostrar menos' : 'Ver todo o histórico'}</button>}
        </Panel>
      </div>

      <RecordDrawer open={drawer?.type === 'entry'} onClose={() => setDrawer(null)} title={drawer?.value?.id ? 'Editar rendimento' : 'Novo rendimento (Carnê-Leão)'} fields={ENTRY_FIELDS} value={drawer?.value} onSave={saveEntry} onDelete={async (v) => { await Ir.IncomeEntry.remove(v.id); ir.invalidate('entries'); }} notice="Só rendimentos de pessoa física ou do exterior. O que você recebe como PJ ou MEI tem tributação própria." />
      <RecordDrawer open={drawer?.type === 'cash'} onClose={() => setDrawer(null)} title={drawer?.value?.id ? 'Editar despesa' : 'Nova despesa do livro-caixa'} fields={CASH_FIELDS} value={drawer?.value} onSave={saveCash} onDelete={async (v) => { await Ir.Cashbook.remove(v.id); ir.invalidate('cash'); }} />
      <Modal open={darfOpen} onClose={() => setDarfOpen(false)} title={`DARF — Carnê-Leão ${mkLabel(mk)}`}>
        {r.available && (
          <div className="space-y-3 text-sm">
            <div className="rounded-xl ring-1 ring-[hsl(var(--border))] divide-y divide-[hsl(var(--border))]">
              {[['Código da receita', '0190'], ['Período de apuração', brDate(`${mk}-${new Date(Number(mk.slice(0, 4)), Number(mk.slice(5)), 0).getDate()}`)], ['Valor principal', moneyC(r.escolhido.devido)], ['Vencimento', brDate(r.darf.vencimento)]].map(([l, v]) => <p key={l} className="flex justify-between px-3 py-2"><span className="text-muted">{l}</span><b>{v}</b></p>)}
            </div>
            <Notice tone="sky">O Monvy não emite o DARF: gere-o no Carnê-Leão Web (e-CAC) com os dados acima. Após o vencimento, há multa e juros calculados pela Receita.</Notice>
            <a href="https://cav.receita.fazenda.gov.br" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-sky-500 underline text-xs"><ExternalLink className="w-3 h-3" /> Abrir o e-CAC</a>
            <div className="rounded-xl ring-1 ring-emerald-400/40 bg-emerald-500/5 p-3 space-y-2">
              <p className="font-semibold">Registrar pagamento</p>
              <div className="grid grid-cols-2 gap-2"><Lbl label="Valor pago"><MoneyInput value={pay.amount} onChange={(v) => setPay((s) => ({ ...s, amount: v }))} /></Lbl><Lbl label="Data do pagamento"><input type="date" value={pay.date} onChange={(e) => setPay((s) => ({ ...s, date: e.target.value }))} className="w-full h-10 rounded-xl ring-1 ring-[hsl(var(--border))] bg-transparent px-3 text-sm" /></Lbl></div>
              <Button onClick={registerPayment} className="w-full"><CheckCircle2 className="w-4 h-4" /> Registrar como pago</Button>
              <p className="text-[11px] text-muted">Anexe o comprovante na Central de Documentos (tipo DARF ou comprovante de pagamento).</p>
            </div>
          </div>
        )}
      </Modal>
      <span className="hidden"><Pencil /></span>
    </div>
  );
}
