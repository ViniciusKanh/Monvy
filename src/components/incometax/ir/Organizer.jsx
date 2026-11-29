import { useEffect, useMemo, useState } from 'react';
import { BarChart3, PieChart as PieIcon, Plus, Wand2, Home, Layers3, HeartPulse, Users, CheckCircle2, XCircle, Paperclip, Info, Briefcase, AlertTriangle } from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import { Ir } from '../../../api/entities.js';
import { Panel, Donut, TIP } from '../../kit.jsx';
import { Button } from '../../ui';
import { toast } from '../../../lib/toast.js';
import { maskDoc } from '../../../lib/irpf/docTypes.js';
import { INC_CATS, DED_KINDS, DED_STATUS } from './useIrData.js';
import { Chip, StatusChip, DataTable, money, brDate, Notice, Empty, mkLabel } from './ui.jsx';
import { RecordDrawer } from './RecordDrawer.jsx';

const INC_FIELDS = [
  { k: 'payer_name', l: 'Fonte pagadora', full: true }, { k: 'payer_doc', l: 'CNPJ/CPF', ph: 'somente números' },
  { k: 'category', l: 'Classificação', t: 'select', options: Object.entries(INC_CATS).map(([k, v]) => [k, v.l]) },
  { k: 'kind', l: 'Tipo de rendimento', ph: 'Salário, aluguel, poupança…' }, { k: 'gross', l: 'Valor bruto', t: 'money' },
  { k: 'inss', l: 'Previdência oficial', t: 'money' }, { k: 'irrf', l: 'IRRF', t: 'money' }, { k: 'thirteenth', l: '13º salário (exclusivo)', t: 'money' }, { k: 'thirteenth_irrf', l: 'IRRF do 13º', t: 'money' },
  { k: 'net', l: 'Valor líquido (se houver)', t: 'money' }, { k: 'status', l: 'Status', t: 'select', options: [['pendente', 'A conferir'], ['conferido', 'Conferido com o informe']] }, { k: 'notes', l: 'Observações', t: 'textarea' },
];
const GROUPS = [['01', '01 — Bens imóveis'], ['02', '02 — Bens móveis (veículos etc.)'], ['03', '03 — Participações societárias (ações)'], ['04', '04 — Aplicações e investimentos (poupança, CDB, títulos)'], ['05', '05 — Créditos'], ['06', '06 — Depósitos à vista (conta corrente)'], ['07', '07 — Fundos (inclui FII)'], ['08', '08 — Criptoativos'], ['99', '99 — Outros bens e direitos']];
const ASSET_FIELDS = [
  { k: 'group_code', l: 'Grupo', t: 'select', options: GROUPS, full: true }, { k: 'item_code', l: 'Código', ph: 'ex.: 01', hint: 'Confira o código exato no programa da Receita' }, { k: 'doc', l: 'CNPJ da instituição' },
  { k: 'description', l: 'Descrição (discriminação)', t: 'textarea' }, { k: 'institution', l: 'Instituição' },
  { k: 'value_prev', l: 'Situação em 31/12 do ano anterior', t: 'money' }, { k: 'value_curr', l: 'Situação em 31/12 do ano', t: 'money' }, { k: 'cost', l: 'Custo de aquisição', t: 'money', hint: 'Bens são declarados pelo custo, não pelo valor de mercado' },
  { k: 'status', l: 'Status', t: 'select', options: [['pendente', 'A conferir'], ['conferido', 'Conferido']] }, { k: 'notes', l: 'Observações', t: 'textarea' },
];
const LIAB_FIELDS = [
  { k: 'code', l: 'Código', t: 'select', options: [['11', '11 — Estabelecimento bancário'], ['12', '12 — Sociedades de crédito/financiamento'], ['13', '13 — Outras pessoas jurídicas'], ['14', '14 — Pessoas físicas'], ['16', '16 — Outras dívidas e ônus']], full: true },
  { k: 'creditor', l: 'Credor' }, { k: 'creditor_doc', l: 'CNPJ/CPF do credor' }, { k: 'kind', l: 'Tipo', ph: 'empréstimo, financiamento…' },
  { k: 'value_prev', l: 'Saldo em 31/12 do ano anterior', t: 'money' }, { k: 'value_curr', l: 'Saldo em 31/12 do ano', t: 'money' }, { k: 'paid', l: 'Pago no ano', t: 'money' },
  { k: 'status', l: 'Status', t: 'select', options: [['pendente', 'A conferir'], ['conferido', 'Conferido']] }, { k: 'notes', l: 'Observações', t: 'textarea' },
];
const DED_FIELDS = [
  { k: 'kind', l: 'Tipo', t: 'select', options: Object.entries(DED_KINDS).map(([k, v]) => [k, v.l]) }, { k: 'status', l: 'Status', t: 'select', options: Object.entries(DED_STATUS).map(([k, v]) => [k, v]) },
  { k: 'description', l: 'Descrição', full: true }, { k: 'provider_name', l: 'Prestador / instituição' }, { k: 'provider_doc', l: 'CPF/CNPJ do prestador', hint: 'Obrigatório para saúde e educação na declaração' },
  { k: 'beneficiary', l: 'Beneficiário (titular ou dependente)' }, { k: 'date', l: 'Data', t: 'date' }, { k: 'amount', l: 'Valor', t: 'money' },
  { k: 'has_receipt', l: 'Comprovante', t: 'check', checkLabel: 'Tenho o comprovante' }, { k: 'notes', l: 'Observações', t: 'textarea' },
];
const DEP_FIELDS = [
  { k: 'name', l: 'Nome', full: true }, { k: 'cpf', l: 'CPF' }, { k: 'birth_date', l: 'Data de nascimento', t: 'date' },
  { k: 'relation', l: 'Parentesco', t: 'select', options: [['filho', 'Filho(a) / enteado(a)'], ['conjuge', 'Cônjuge / companheiro(a)'], ['pais', 'Pais / avós'], ['irmao', 'Irmão(ã) / neto(a) sob guarda'], ['outro', 'Outro']] },
  { k: 'kind', l: 'Vínculo', t: 'select', options: [['dependente', 'Dependente'], ['alimentando', 'Alimentando (pensão judicial)']] },
  { k: 'own_income', l: 'Rendimentos próprios no ano', t: 'money', hint: 'Rendimentos do dependente entram na sua declaração' }, { k: 'notes', l: 'Observações', t: 'textarea' },
];

// idade em 31/12 do ano-calendário
function ageAt(birth, y) { if (!birth) return null; return y - Number(String(birth).slice(0, 4)); }

export function Organizer({ ir, section }) {
  const [drawer, setDrawer] = useState(null); // { type, value }
  useEffect(() => { if (section) setTimeout(() => document.getElementById(`org-${section}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 150); }, [section]);
  const ENT = { income: Ir.Income, asset: Ir.Asset, liab: Ir.Liability, ded: Ir.Deduction, dep: Ir.Dependent };
  const KEY = { income: 'income', asset: 'asset', liab: 'liab', ded: 'ded', dep: 'dep' };
  const save = (type) => async (v) => {
    const { id, created_date, updated_date, created_by_id, is_deleted, ...rest } = v;
    const num = (x) => (x === '' || x == null ? 0 : Number(x));
    for (const k of ['gross', 'inss', 'irrf', 'thirteenth', 'thirteenth_irrf', 'net', 'value_prev', 'value_curr', 'cost', 'paid', 'amount', 'own_income']) if (k in rest) rest[k] = num(rest[k]);
    for (const k of ['payer_doc', 'doc', 'creditor_doc', 'provider_doc', 'cpf']) if (rest[k]) rest[k] = String(rest[k]).replace(/\D/g, '');
    if (type === 'dep' && rest.cpf && ir.deps.some((d) => d.cpf === rest.cpf && d.id !== id)) throw new Error('Já existe um dependente com este CPF.');
    if (id) await ENT[type].update(id, rest); else await ENT[type].create({ ...rest, year: ir.year });
    ir.invalidate(KEY[type]); toast.success('Salvo.');
  };
  const del = (type) => async (v) => { await ENT[type].remove(v.id); ir.invalidate(KEY[type]); toast.success('Excluído.'); };
  const open = (type, value = {}) => setDrawer({ type, value });

  async function acceptIncomeSug(g) {
    await Ir.Income.create({ year: ir.year, payer_name: g.payer_name, payer_doc: g.payer_doc, category: 'pj', kind: 'Salário (holerites)', gross: g.gross, inss: g.inss, irrf: g.irrf, thirteenth: g.thirteenth, thirteenth_irrf: g.thirteenth_irrf, origin: 'holerite', status: 'pendente', notes: `Somado de ${g.n} holerite(s). Confira com o informe de rendimentos da empresa.` });
    ir.invalidate('income'); toast.success(`${g.payer_name} registrada como fonte pagadora.`);
  }
  async function acceptDedSug(s, status) {
    await Ir.Deduction.create({ year: ir.year, kind: s.kind, description: s.description, date: s.date, amount: s.amount, status, has_receipt: s.has_receipt, transaction_id: s.transaction_id, origin: 'lancamento' });
    ir.invalidate('ded');
  }
  async function acceptAssetSug(s) { await Ir.Asset.create({ year: ir.year, source_ref: s.source_ref, group_code: s.group_code, item_code: s.item_code, description: s.description, institution: s.institution, value_prev: 0, value_curr: 0, status: 'pendente', notes: `Valor de referência no Monvy: ${money(s.hint)} (${s.hintLabel}). Informe a situação fiscal em 31/12.` }); ir.invalidate('asset'); }
  async function acceptLiabSug(s) { await Ir.Liability.create({ year: ir.year, source_ref: s.source_ref, creditor: s.creditor, kind: s.kind, code: '11', value_curr: s.hint, status: 'pendente', notes: s.description }); ir.invalidate('liab'); }

  const incomeRows = ir.incomes;
  const catData = Object.entries(INC_CATS).map(([k, v]) => ({ name: v.l, value: ir.byCat[k].gross + (k === 'exclusivo' ? ir.thirteenth : 0), color: v.color }));
  const monthly = useMemo(() => {
    const m = {}; for (let i = 1; i <= 12; i++) m[`${ir.year}-${String(i).padStart(2, '0')}`] = { holerites: 0, carne: 0 };
    for (const p of ir.slips) if (m[p.competence]) m[p.competence].holerites += Number(p.gross || 0);
    for (const e of ir.entries) if (m[e.competence]) m[e.competence].carne += Number(e.amount || 0);
    return Object.entries(m).map(([mk, v]) => ({ mk, label: mkLabel(mk).split('/')[0], ...v }));
  }, [ir.slips, ir.entries, ir.year]);
  const hasMonthly = monthly.some((x) => x.holerites || x.carne);

  return (
    <div className="space-y-5">
      {/* RENDIMENTOS */}
      <Panel id="org-rendimentos" tone="emerald" title={`Rendimentos por fonte pagadora — ${ir.year}`} subtitle="Depósitos não viram renda tributável automaticamente: cada fonte é classificada por você." icon={Briefcase} iconClass="text-emerald-400"
        action={<Button size="sm" onClick={() => open('income', { category: 'pj', status: 'pendente' })}><Plus className="w-4 h-4" /> Adicionar fonte</Button>}>
        {ir.incomeSuggestions.length > 0 && (
          <div className="mb-3 rounded-2xl ring-1 ring-sky-400/40 bg-sky-500/5 p-3">
            <p className="text-sm font-semibold flex items-center gap-2"><Wand2 className="w-4 h-4 text-sky-400" /> Encontradas nos seus holerites (Salário Líquido)</p>
            {ir.incomeSuggestions.map((g) => (
              <div key={g.key} className="flex items-center gap-3 mt-2 text-sm flex-wrap">
                <span className="flex-1 min-w-0"><b>{g.payer_name}</b> <span className="text-xs text-muted">{g.payer_doc ? maskDoc(g.payer_doc) : ''} · {g.n} holerite(s) · bruto {money(g.gross)} · INSS {money(g.inss)} · IRRF {money(g.irrf)}{g.thirteenth ? ` · 13º ${money(g.thirteenth)}` : ''}</span></span>
                <Button size="sm" variant="outline" onClick={() => acceptIncomeSug(g)}>Registrar fonte</Button>
              </div>
            ))}
          </div>
        )}
        <DataTable minWidth={900} rows={incomeRows} empty="Nenhuma fonte registrada. Importe o informe de rendimentos ou adicione manualmente." onRow={(r) => open('income', r)} columns={[
          { key: 'p', label: 'Fonte pagadora', sort: (r) => r.payer_name, render: (r) => <span><b className="block">{r.payer_name || '—'}</b><span className="text-[11px] text-muted">{maskDoc(r.payer_doc) || 'sem CNPJ/CPF'} · {r.kind || ''}</span></span> },
          { key: 'c', label: 'Classificação', render: (r) => <Chip tone={r.category === 'pendente' ? 'amber' : r.category === 'isento' ? 'violet' : r.category === 'exclusivo' ? 'amber' : 'emerald'}>{INC_CATS[r.category]?.l || r.category}</Chip> },
          { key: 'g', label: 'Bruto', right: true, sort: (r) => Number(r.gross), render: (r) => money(r.gross) },
          { key: 'i', label: 'Prev. oficial', right: true, render: (r) => money(r.inss) },
          { key: 'r', label: 'IRRF', right: true, render: (r) => money(r.irrf) },
          { key: 'o', label: 'Origem', render: (r) => <span className="text-xs text-muted">{{ documento: 'Informe importado', holerite: 'Holerites', manual: 'Manual', lancamentos: 'Lançamentos' }[r.origin] || r.origin}{r.document_id ? ' · 📎' : ''}</span> },
          { key: 's', label: 'Status', render: (r) => <StatusChip status={r.status} /> },
        ]} />
        {ir.unclassifiedTx.length > 0 && <Notice className="mt-3" tone="slate">Seus lançamentos têm <b>{ir.unclassifiedTx.length}</b> entrada(s) no ano ({money(ir.txIncomeTotal)}) que <b>não</b> foram somadas como renda. Transferências, estornos, resgates e empréstimos não são rendimento — registre aqui só as fontes reais (de preferência pelo informe).</Notice>}
        <div className="grid gap-4 lg:grid-cols-2 mt-4">
          <div className="rounded-2xl ring-1 ring-[hsl(var(--border))] p-4">
            <p className="text-sm font-semibold flex items-center gap-2 mb-2"><PieIcon className="w-4 h-4 text-emerald-400" /> Distribuição por classificação tributária</p>
            <div className="flex items-center gap-4">
              <Donut size={140} thickness={0.24} data={catData} />
              <div className="flex-1 space-y-1.5">{catData.filter((x) => x.value > 0).map((x) => <p key={x.name} className="flex items-center gap-2 text-xs"><i className="w-2.5 h-2.5 rounded-full" style={{ background: x.color }} /><span className="flex-1">{x.name}</span><b>{money(x.value)}</b></p>)}{catData.every((x) => !x.value) && <p className="text-xs text-muted">Sem rendimentos classificados.</p>}</div>
            </div>
          </div>
          <div className="rounded-2xl ring-1 ring-[hsl(var(--border))] p-4">
            <p className="text-sm font-semibold flex items-center gap-2 mb-2"><BarChart3 className="w-4 h-4 text-sky-400" /> Evolução mensal (holerites e Carnê-Leão)</p>
            {hasMonthly ? <div className="h-40"><ResponsiveContainer><BarChart data={monthly}><CartesianGrid vertical={false} stroke="hsl(var(--border))" strokeDasharray="3 3" /><XAxis dataKey="label" tick={{ fontSize: 10 }} axisLine={false} tickLine={false} /><YAxis tick={{ fontSize: 10 }} axisLine={false} tickLine={false} tickFormatter={(v) => (v >= 1000 ? `${Math.round(v / 1000)}k` : v)} /><Tooltip contentStyle={TIP} formatter={(v) => money(v)} /><Bar dataKey="holerites" name="Holerites (bruto)" stackId="a" fill="#34d399" /><Bar dataKey="carne" name="Carnê-Leão" stackId="a" fill="#a855f7" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></div> : <p className="text-xs text-muted">Sem dados mensais (guarde holerites em Salário Líquido ou lance rendimentos no Carnê-Leão).</p>}
          </div>
        </div>
      </Panel>

      {/* DEDUÇÕES */}
      <Panel id="org-deducoes" tone="violet" title="Despesas dedutíveis" subtitle="Categoria financeira não decide a dedutibilidade: só entram na estimativa as despesas que você validar." icon={HeartPulse} iconClass="text-violet-400"
        action={<Button size="sm" onClick={() => open('ded', { kind: 'saude', status: 'potencial' })}><Plus className="w-4 h-4" /> Adicionar despesa</Button>}>
        <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-7 gap-3">
          {Object.entries(DED_KINDS).map(([k, v]) => { const b = ir.dedBy[k]; return (
            <div key={k} className="rounded-2xl ring-1 p-3" style={{ '--tw-ring-color': `${v.color}55`, backgroundImage: `linear-gradient(135deg,${v.color}1f,transparent 70%)` }}>
              <p className="text-xs font-semibold">{v.l}</p><p className="font-display text-lg font-bold mt-1">{money(b.validada)}</p>
              <p className="text-[10px] text-muted">{b.potencial + b.identificada > 0 ? `+ ${money(b.potencial + b.identificada)} a revisar` : 'validado'}{b.semComprovante ? ` · ${b.semComprovante} sem comprovante` : ''}</p>
            </div>); })}
        </div>
        {ir.dedSuggestions.length > 0 && (
          <div className="mt-4 rounded-2xl ring-1 ring-violet-400/40 bg-violet-500/5 p-3">
            <p className="text-sm font-semibold flex items-center gap-2"><Wand2 className="w-4 h-4 text-violet-400" /> {ir.dedSuggestions.length} despesa(s) nos lançamentos que podem ser dedutíveis</p>
            <div className="mt-2 max-h-64 overflow-y-auto divide-y divide-[hsl(var(--border))]">
              {ir.dedSuggestions.slice(0, 40).map((s) => (
                <div key={s.transaction_id} className="flex items-center gap-2 py-2 text-sm flex-wrap">
                  <Chip tone="violet">{DED_KINDS[s.kind].l}</Chip><span className="flex-1 min-w-0 truncate">{s.description} <span className="text-xs text-muted">· {brDate(s.date)} · {s.by}</span></span><b className="tabular-nums">{money(s.amount)}</b>
                  {!s.has_receipt && <Chip tone="amber">sem comprovante</Chip>}
                  <button onClick={() => acceptDedSug(s, 'potencial')} className="p-1 rounded-lg text-emerald-500 hover:bg-emerald-500/10" title="Incluir para revisão" aria-label="Incluir"><CheckCircle2 className="w-5 h-5" /></button>
                  <button onClick={() => acceptDedSug(s, 'rejeitada')} className="p-1 rounded-lg text-muted hover:bg-black/5 dark:hover:bg-white/10" title="Não é dedutível" aria-label="Rejeitar"><XCircle className="w-5 h-5" /></button>
                </div>
              ))}
            </div>
          </div>
        )}
        <div className="mt-4">
          <DataTable minWidth={860} rows={ir.deds.filter((d) => d.status !== 'rejeitada')} empty="Nenhuma despesa registrada." onRow={(r) => open('ded', r)} columns={[
            { key: 'k', label: 'Tipo', render: (r) => <Chip tone="violet">{DED_KINDS[r.kind]?.l || r.kind}</Chip> },
            { key: 'd', label: 'Descrição', render: (r) => <span><span className="block">{r.description}</span><span className="text-[11px] text-muted">{r.provider_name || 'prestador não informado'}{r.provider_doc ? ` · ${maskDoc(r.provider_doc)}` : ''}{r.beneficiary ? ` · ${r.beneficiary}` : ''}</span></span> },
            { key: 'dt', label: 'Data', render: (r) => brDate(r.date) },
            { key: 'v', label: 'Valor', right: true, sort: (r) => Number(r.amount), render: (r) => money(r.amount) },
            { key: 'c', label: 'Comprovante', render: (r) => (r.has_receipt ? <Chip tone="emerald"><Paperclip className="w-3 h-3" /> sim</Chip> : <Chip tone="amber">falta</Chip>) },
            { key: 's', label: 'Status', render: (r) => <StatusChip status={r.status} /> },
            { key: 'a', label: '', render: (r) => r.status !== 'validada' && <button onClick={async (e) => { e.stopPropagation(); if ((r.kind === 'saude' || r.kind === 'educacao') && !r.provider_doc) toast.info('Lembre de informar o CPF/CNPJ do prestador — é exigido na declaração.'); await Ir.Deduction.update(r.id, { status: 'validada' }); ir.invalidate('ded'); }} className="text-xs text-emerald-600 underline">validar</button> },
          ]} />
        </div>
        <Notice className="mt-3" tone="slate">Saúde não tem limite; educação tem limite anual por pessoa; previdência privada (PGBL) até 12% dos rendimentos tributáveis. Os limites são aplicados automaticamente na Estimativa anual.</Notice>
      </Panel>

      {/* BENS E DÍVIDAS */}
      <div className="grid gap-5 xl:grid-cols-2">
        <Panel id="org-bens" tone="sky" title="Bens e direitos" subtitle={`Total em 31/12: ${money(ir.bensTotal)}${ir.year >= new Date().getFullYear() ? ' (provisório — o ano ainda não terminou)' : ''}`} icon={Home} iconClass="text-sky-400" action={<Button size="sm" onClick={() => open('asset', { group_code: '04', status: 'pendente' })}><Plus className="w-4 h-4" /> Bem</Button>}>
          {ir.assetSuggestions.length > 0 && <div className="mb-3 rounded-xl ring-1 ring-sky-400/40 bg-sky-500/5 p-3 space-y-1.5"><p className="text-xs font-semibold">Contas e investimentos do Monvy ainda fora da ficha</p>{ir.assetSuggestions.slice(0, 8).map((s) => <div key={s.source_ref} className="flex items-center gap-2 text-sm"><span className="flex-1 truncate">{s.description}</span><span className="text-[11px] text-muted">{money(s.hint)}</span><button onClick={() => acceptAssetSug(s)} className="text-xs text-sky-500 underline">incluir</button></div>)}<p className="text-[10px] text-muted">O saldo atual não é usado como valor fiscal: informe a situação em 31/12 (informe do banco) ou o custo de aquisição.</p></div>}
          <DataTable minWidth={560} rows={ir.assets} pageSize={8} empty="Nenhum bem registrado." onRow={(r) => open('asset', r)} columns={[
            { key: 'g', label: 'Grupo', render: (r) => <span className="text-xs">{r.group_code}{r.item_code ? `/${r.item_code}` : ''}</span> },
            { key: 'd', label: 'Descrição', render: (r) => <span className="truncate block max-w-[220px]">{r.description}</span> },
            { key: 'p', label: `31/12/${ir.year - 1}`, right: true, render: (r) => money(r.value_prev) },
            { key: 'c', label: `31/12/${ir.year}`, right: true, render: (r) => money(r.value_curr) },
            { key: 's', label: '', render: (r) => <StatusChip status={r.status} /> },
          ]} />
        </Panel>
        <Panel id="org-dividas" tone="rose" title="Dívidas e ônus" subtitle={`Total em 31/12: ${money(ir.dividasTotal)}`} icon={Layers3} iconClass="text-rose-400" action={<Button size="sm" onClick={() => open('liab', { code: '11', status: 'pendente' })}><Plus className="w-4 h-4" /> Dívida</Button>}>
          {ir.liabSuggestions.length > 0 && <div className="mb-3 rounded-xl ring-1 ring-rose-400/40 bg-rose-500/5 p-3 space-y-1.5"><p className="text-xs font-semibold">Dívidas cadastradas no Monvy</p>{ir.liabSuggestions.map((s) => <div key={s.source_ref} className="flex items-center gap-2 text-sm"><span className="flex-1 truncate">{s.description} · {s.creditor}</span><span className="text-[11px] text-muted">{money(s.hint)}</span><button onClick={() => acceptLiabSug(s)} className="text-xs text-rose-500 underline">revisar</button></div>)}</div>}
          <DataTable minWidth={520} rows={ir.liabs} pageSize={8} empty="Nenhuma dívida registrada." onRow={(r) => open('liab', r)} columns={[
            { key: 'c', label: 'Credor', render: (r) => <span>{r.creditor}{Number(r.value_curr) <= 5000 && <Chip tone="slate" className="ml-1.5" title="Dívidas de até R$ 5.000 em 31/12 não precisam ser declaradas">≤ R$ 5 mil</Chip>}</span> },
            { key: 'p', label: `31/12/${ir.year - 1}`, right: true, render: (r) => money(r.value_prev) },
            { key: 'v', label: `31/12/${ir.year}`, right: true, render: (r) => money(r.value_curr) },
            { key: 's', label: '', render: (r) => <StatusChip status={r.status} /> },
          ]} />
          <Notice className="mt-3" tone="slate">Dívidas de valor igual ou inferior a R$ 5.000,00 em 31/12 não precisam ser declaradas.</Notice>
        </Panel>
      </div>

      {/* DEPENDENTES */}
      <Panel id="org-dependentes" tone="amber" title="Dependentes e alimentandos" subtitle="Cada dependente reduz a base de cálculo no modelo completo, mas os rendimentos dele entram na sua declaração." icon={Users} iconClass="text-amber-400" action={<Button size="sm" onClick={() => open('dep', { kind: 'dependente', relation: 'filho' })}><Plus className="w-4 h-4" /> Adicionar</Button>}>
        {ir.deps.length === 0 ? <Empty title="Nenhum dependente" text="Cadastre filhos, cônjuge ou pais que dependem de você. Alimentandos (pensão judicial) não contam como dependentes." /> : (
          <DataTable minWidth={640} rows={ir.deps} onRow={(r) => open('dep', r)} columns={[
            { key: 'n', label: 'Nome', render: (r) => <b>{r.name}</b> },
            { key: 'c', label: 'CPF', render: (r) => maskDoc(r.cpf) || <Chip tone="amber">sem CPF</Chip> },
            { key: 'r', label: 'Parentesco', render: (r) => r.relation },
            { key: 'k', label: 'Vínculo', render: (r) => <Chip tone={r.kind === 'alimentando' ? 'violet' : 'sky'}>{r.kind === 'alimentando' ? 'Alimentando' : 'Dependente'}</Chip> },
            { key: 'a', label: 'Elegibilidade', render: (r) => { const a = ageAt(r.birth_date, ir.year); if (r.relation === 'filho' && a != null && a > 24) return <Chip tone="amber"><AlertTriangle className="w-3 h-3" /> {a} anos — verifique</Chip>; if (r.relation === 'filho' && a != null && a > 21) return <Chip tone="sky" title="Entre 22 e 24 anos só se cursando ensino superior ou técnico">{a} anos — só se estudante</Chip>; return <Chip tone="emerald">{a != null ? `${a} anos` : 'ok'}</Chip>; } },
            { key: 'i', label: 'Rend. próprios', right: true, render: (r) => money(r.own_income) },
          ]} />
        )}
      </Panel>

      <RecordDrawer open={drawer?.type === 'income'} onClose={() => setDrawer(null)} title={drawer?.value?.id ? 'Editar rendimento' : 'Nova fonte pagadora'} fields={INC_FIELDS} value={drawer?.value} onSave={save('income')} onDelete={del('income')} notice="Rendimentos de pessoa física (aluguel, autônomo) são lançados no Carnê-Leão." />
      <RecordDrawer open={drawer?.type === 'asset'} onClose={() => setDrawer(null)} title={drawer?.value?.id ? 'Editar bem' : 'Novo bem ou direito'} fields={ASSET_FIELDS} value={drawer?.value} onSave={save('asset')} onDelete={del('asset')} />
      <RecordDrawer open={drawer?.type === 'liab'} onClose={() => setDrawer(null)} title={drawer?.value?.id ? 'Editar dívida' : 'Nova dívida ou ônus'} fields={LIAB_FIELDS} value={drawer?.value} onSave={save('liab')} onDelete={del('liab')} />
      <RecordDrawer open={drawer?.type === 'ded'} onClose={() => setDrawer(null)} title={drawer?.value?.id ? 'Editar despesa' : 'Nova despesa dedutível'} fields={DED_FIELDS} value={drawer?.value} onSave={save('ded')} onDelete={del('ded')} notice="Só despesas validadas entram na estimativa. Guarde o comprovante: a Receita pode pedi-lo." />
      <RecordDrawer open={drawer?.type === 'dep'} onClose={() => setDrawer(null)} title={drawer?.value?.id ? 'Editar dependente' : 'Novo dependente'} fields={DEP_FIELDS} value={drawer?.value} onSave={save('dep')} onDelete={del('dep')} notice="Um dependente não pode constar em duas declarações. Filhos de 22 a 24 anos só se cursando ensino superior ou técnico." />
      <span className="hidden"><Info /></span>
    </div>
  );
}
