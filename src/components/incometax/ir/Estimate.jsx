import { useEffect, useMemo, useState } from 'react';
import { Zap, CheckCircle2, Crown, Calculator, ClipboardList, PencilLine, BookOpen, BarChart3, FlaskConical, PieChart as PieIcon, Save, Scale, ExternalLink, AlertTriangle } from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, Cell, ReferenceLine } from 'recharts';
import { Panel, Donut, TIP } from '../../kit.jsx';
import { Button, Modal } from '../../ui';
import { calcAnual } from '../../../lib/irpf/engine.js';
import { toCents } from '../../../lib/irpf/money.js';
import { Chip, MoneyInput, Lbl, Notice, moneyC, pct, brDate } from './ui.jsx';
import { toast } from '../../../lib/toast.js';

const FIELDS = [
  ['tributaveis', 'Rendimentos tributáveis', 'Informes/fontes pagadoras + Carnê-Leão'], ['previdenciaOficial', 'Previdência oficial (INSS)', 'Fontes pagadoras + deduções validadas'],
  ['irrf', 'IRRF (retido na fonte)', 'Fontes pagadoras'], ['carneLeao', 'Carnê-Leão pago', 'DARFs pagos (0190)'],
  ['saude', 'Despesas médicas', 'Deduções validadas'], ['educacao', 'Educação', 'Deduções validadas (limite por pessoa)'],
  ['previdenciaPrivada', 'Previdência privada (PGBL)', 'Deduções validadas (até 12%)'], ['pensao', 'Pensão alimentícia judicial', 'Deduções validadas'],
  ['livroCaixa', 'Livro-caixa', 'Manual'], ['outras', 'Outras deduções', 'Deduções validadas'], ['outrosPagos', 'Outros impostos pagos/compensáveis', 'Manual'],
];

export function Estimate({ ir }) {
  const est = ir.pdata.estimate || {};
  const manual = est.source === 'manual';
  const [form, setForm] = useState(est);
  const [memOpen, setMemOpen] = useState(false);
  const [sc, setSc] = useState({ renda: '', saude: '', dependentes: 0, pgbl: '', irrf: '' });
  useEffect(() => { setForm(ir.pdata.estimate || {}); }, [ir.pdata.estimate]);
  const a = ir.anual;
  const auto = ir.anualIn;
  const autoReais = (k) => (k === 'educacao' ? (auto.educacaoPorPessoa || []).reduce((s, v) => s + v, 0) / 100 : (auto[k] || 0) / 100);

  const persist = (patch) => ir.saveProfile({ estimate: { ...est, ...form, ...patch } });
  const toManual = () => { const f = { source: 'manual', dependentes: ir.dependentes }; for (const [k] of FIELDS) f[k] = autoReais(k).toFixed(2); setForm(f); ir.saveProfile({ estimate: f }); toast.info('Valores copiados — agora você pode editar livremente.'); };
  const toAuto = () => { ir.saveProfile({ estimate: { ...est, source: 'auto' } }); toast.success('Usando seus dados conferidos do Organizador.'); };

  // simulação: parte do cenário atual e aplica as variações, sem gravar nada
  const simulado = useMemo(() => {
    if (!a?.available) return null;
    const base = { ...ir.anualIn };
    const add = (k, v) => { base[k] = Math.max(0, (base[k] || 0) + toCents(v)); };
    if (sc.renda) add('tributaveis', sc.renda); if (sc.saude) add('saude', sc.saude); if (sc.pgbl) add('previdenciaPrivada', sc.pgbl); if (sc.irrf) add('irrf', sc.irrf);
    base.dependentes = Math.max(0, (Number(base.dependentes) || 0) + (Number(sc.dependentes) || 0));
    return calcAnual(base, ir.year);
  }, [a, ir.anualIn, sc, ir.year]);
  const scActive = Object.values(sc).some((v) => Number(v));

  if (!a?.available) return <Notice tone="amber" icon={AlertTriangle}>{a?.motivo || 'Sem regras para este ano.'} Selecione um ano-calendário com tabela oficial conferida (2025 ou 2026).</Notice>;
  const e = a.escolhido;
  const waterfall = (() => {
    const steps = [['Rendimentos', a.tributaveis, 'total'], [e.modelo === 'simplificado' ? 'Desconto simpl.' : 'Deduções', -e.abatimento, 'neg'], ['Base de cálculo', e.base, 'total'], ['Imposto (tabela)', e.impostoTabela, 'tax'], ['Redução', -e.reducao, 'neg'], ['Devido', e.devido, 'tax'], ['Já pago', -e.pagos, 'neg'], [e.saldo >= 0 ? 'A pagar' : 'A restituir', Math.abs(e.saldo), e.saldo >= 0 ? 'tax' : 'ok']];
    let run = 0; const out = [];
    for (const [name, v, kind] of steps) {
      if (kind === 'total') { out.push({ name, base: 0, val: v / 100, kind }); run = v; continue; }
      if (name === 'Imposto (tabela)' || name === 'Devido' || name.startsWith('A ')) { out.push({ name, base: 0, val: Math.abs(v) / 100, kind }); run = v; continue; }
      const nv = run + v; out.push({ name, base: Math.min(run, nv) / 100, val: Math.abs(v) / 100, kind }); run = nv;
    }
    return out;
  })();
  const dedData = [['Previdência oficial', a.deducoes.previdenciaOficial, '#38bdf8'], ['Dependentes', a.deducoes.dependentes, '#fbbf24'], ['Saúde', a.deducoes.saude, '#34d399'], ['Educação', a.deducoes.educacao, '#a78bfa'], ['PGBL', a.deducoes.previdenciaPrivada, '#22d3ee'], ['Pensão', a.deducoes.pensao, '#f472b6'], ['Livro-caixa', a.deducoes.livroCaixa, '#f59e0b'], ['Outras', a.deducoes.outras, '#94a3b8']].map(([name, v, color]) => ({ name, value: v / 100, color }));
  const COLORS = { total: '#38bdf8', neg: '#a78bfa', tax: '#f472b6', ok: '#34d399' };

  return (
    <div className="space-y-5">
      <Panel tone="sky" title={`Rendimentos e deduções de ${ir.year}`} subtitle={manual ? 'Modo manual — os valores abaixo não mudam sozinhos.' : 'Calculado com os dados conferidos no Organizador, Carnê-Leão e documentos.'} icon={ClipboardList} iconClass="text-sky-400"
        action={<div className="flex gap-2 flex-wrap">{manual ? <Button size="sm" onClick={toAuto} className="!bg-sky-600"><ClipboardList className="w-4 h-4" /> Preencher com meus dados</Button> : <Button size="sm" variant="outline" onClick={toManual}><PencilLine className="w-4 h-4" /> Editar manualmente</Button>}</div>}>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {FIELDS.map(([k, l, origin]) => (
            <Lbl key={k} label={l}>
              {manual ? <MoneyInput value={form[k] ?? ''} onChange={(v) => setForm((s) => ({ ...s, [k]: v }))} onBlur={() => persist({})} /> : <div className="h-10 rounded-xl ring-1 ring-[hsl(var(--border))] bg-black/[.02] dark:bg-white/[.03] px-3 flex items-center justify-between text-sm tabular-nums"><span>{moneyC(k === 'educacao' ? (auto.educacaoPorPessoa || []).reduce((s, v) => s + v, 0) : auto[k] || 0)}</span></div>}
              <span className="text-[10px] text-muted">{manual ? 'Preenchimento manual' : origin}</span>
            </Lbl>
          ))}
          <Lbl label="Dependentes">{manual ? <MoneyInput prefix="" value={form.dependentes ?? 0} onChange={(v) => setForm((s) => ({ ...s, dependentes: v }))} onBlur={() => persist({})} /> : <div className="h-10 rounded-xl ring-1 ring-[hsl(var(--border))] px-3 flex items-center text-sm">{ir.dependentes}</div>}<span className="text-[10px] text-muted">{moneyC(ir.rules.dependenteAnual)} por dependente</span></Lbl>
        </div>
      </Panel>

      <div className="grid gap-5 lg:grid-cols-2">
        {[['simplificado', 'Simplificado', Zap, a.simplificado], ['completo', 'Completo (por deduções)', CheckCircle2, a.completo]].map(([id, label, Ic, r]) => {
          const best = a.melhor === id;
          return (
            <section key={id} className={`rounded-3xl p-5 ring-1 bg-[hsl(var(--card))] ${best ? 'ring-2 ring-cyan-400/80 shadow-[0_0_34px_-10px_rgba(34,211,238,.7)]' : 'ring-violet-400/40'}`}>
              <div className="flex items-center justify-between gap-2"><h3 className="font-semibold text-lg flex items-center gap-2"><Ic className={`w-5 h-5 ${best ? 'text-cyan-400' : 'text-violet-400'}`} />{label}</h3>{best && <Chip tone="emerald"><CheckCircle2 className="w-3 h-3" /> Menor imposto</Chip>}{a.melhor === 'equivalente' && <Chip tone="sky">Equivalente</Chip>}</div>
              <div className="mt-3 space-y-1.5 text-sm">
                <Row l="Rendimentos tributáveis" v={moneyC(a.tributaveis)} />
                <Row l={id === 'simplificado' ? `Desconto de ${ir.rules.simplificado.pct}% (teto ${moneyC(ir.rules.simplificado.teto)})` : 'Deduções legais'} v={`− ${moneyC(r.abatimento)}`} muted />
                <Row l="Base de cálculo" v={moneyC(r.base)} />
                <Row l={`Imposto pela tabela (faixa ${r.faixa}, ${pct(r.aliqMarginal, 1)})`} v={moneyC(r.impostoTabela)} muted />
                {ir.rules.reducaoAnual && <Row l="Redução (Lei 15.270/2025)" v={`− ${moneyC(r.reducao)}`} muted />}
                <Row l="Imposto devido" v={moneyC(r.devido)} strong />
                <Row l="IRRF + Carnê-Leão + outros" v={`− ${moneyC(r.pagos)}`} muted />
                <Row l={r.saldo >= 0 ? 'Saldo a pagar' : 'Saldo a restituir'} v={moneyC(Math.abs(r.saldo))} strong tone={r.saldo >= 0 ? 'text-rose-500' : 'text-emerald-500'} />
              </div>
            </section>
          );
        })}
      </div>

      <section className="rounded-3xl p-5 ring-1 ring-amber-400/40 bg-[hsl(var(--card))] flex flex-wrap items-center gap-5" style={{ backgroundImage: 'linear-gradient(110deg,rgba(251,191,36,.12),transparent 50%)' }}>
        <Crown className="w-10 h-10 text-amber-400" />
        <div className="flex-1 min-w-[220px]">
          <p className="text-lg font-semibold">{a.melhor === 'equivalente' ? 'Resultados equivalentes' : <>Melhor opção: <span className="text-cyan-500">{a.melhor === 'completo' ? 'Completo (por deduções)' : 'Simplificado'}</span></>}</p>
          <p className="text-xs text-muted">{a.melhor === 'equivalente' ? 'Os dois modelos produzem o mesmo imposto devido — nenhum é mais vantajoso com os dados atuais.' : `Com os dados informados, este modelo resulta no menor imposto devido. Diferença: ${moneyC(a.economia)}.`}</p>
        </div>
        <div className="grid grid-cols-3 gap-4 text-sm">
          <div><p className="text-xs text-muted">Alíquota efetiva</p><b className="text-lg">{pct(a.aliqEfetiva, 2)}</b></div>
          <div><p className="text-xs text-muted">Alíquota marginal</p><b className="text-lg">{pct(e.aliqMarginal, 1)}</b></div>
          <div><p className="text-xs text-muted">{e.saldo >= 0 ? 'A pagar' : 'A restituir'}</p><b className={`text-lg ${e.saldo >= 0 ? 'text-rose-500' : 'text-emerald-500'}`}>{moneyC(Math.abs(e.saldo))}</b></div>
        </div>
        <div className="flex gap-2"><Button variant="outline" onClick={() => setMemOpen(true)}><BookOpen className="w-4 h-4" /> Entender cálculo</Button><Button variant="outline" onClick={() => { ir.saveProfile({ simulations: [...(ir.pdata.simulations || []).slice(-9), { at: new Date().toISOString(), modelo: a.melhor, devido: e.devido, saldo: e.saldo, versao: a.versao }] }); toast.success('Simulação salva.'); }}><Save className="w-4 h-4" /> Salvar simulação</Button></div>
        {ir.pdata.simulations?.length > 0 && <p className="w-full text-[11px] text-muted">Última simulação salva: {brDate(ir.pdata.simulations.at(-1).at)} — devido {moneyC(ir.pdata.simulations.at(-1).devido)} (regras {ir.pdata.simulations.at(-1).versao}).</p>}
      </section>
      {a.limites.length > 0 && <Notice tone="sky">{a.limites.map((l) => `${l.campo === 'educacao' ? 'Educação' : l.campo === 'previdenciaPrivada' ? 'PGBL' : 'Desconto simplificado'}: informado ${moneyC(l.informado)}, considerado ${moneyC(l.considerado)} (${l.motivo})`).join(' · ')}</Notice>}

      <div className="grid gap-5 xl:grid-cols-3">
        <Panel className="xl:col-span-2" tone="violet" title="Formação do imposto" subtitle="Do rendimento ao saldo final, no modelo escolhido." icon={BarChart3} iconClass="text-violet-400">
          <div className="h-64"><ResponsiveContainer><BarChart data={waterfall} margin={{ left: 8 }}><CartesianGrid vertical={false} stroke="hsl(var(--border))" strokeDasharray="3 3" /><XAxis dataKey="name" tick={{ fontSize: 10 }} axisLine={false} tickLine={false} interval={0} /><YAxis tick={{ fontSize: 10 }} axisLine={false} tickLine={false} tickFormatter={(v) => (v >= 1000 ? `${Math.round(v / 1000)}k` : v)} /><Tooltip contentStyle={TIP} formatter={(v, n) => (n === 'base' ? null : moneyC(Math.round(v * 100)))} /><ReferenceLine y={0} stroke="hsl(var(--border))" /><Bar dataKey="base" stackId="w" fill="transparent" /><Bar dataKey="val" stackId="w" radius={[4, 4, 0, 0]}>{waterfall.map((w, i) => <Cell key={i} fill={COLORS[w.kind]} />)}</Bar></BarChart></ResponsiveContainer></div>
        </Panel>
        <Panel tone="emerald" title="Distribuição das deduções" subtitle={`Total: ${moneyC(a.deducoes.total)}`} icon={PieIcon} iconClass="text-emerald-400">
          <div className="flex flex-col items-center gap-3"><Donut size={150} thickness={0.24} data={dedData} center={<span className="text-xs text-muted">deduções</span>} /><div className="w-full space-y-1">{dedData.filter((d) => d.value > 0).map((d) => <p key={d.name} className="flex items-center gap-2 text-xs"><i className="w-2.5 h-2.5 rounded-full" style={{ background: d.color }} /><span className="flex-1">{d.name}</span><b>{moneyC(Math.round(d.value * 100))}</b></p>)}{dedData.every((d) => !d.value) && <p className="text-xs text-muted text-center">Nenhuma dedução validada.</p>}</div></div>
        </Panel>
      </div>

      <Panel tone="amber" title="Simulador de cenários" subtitle="Teste variações sem alterar os dados reais da declaração." icon={FlaskConical} iconClass="text-amber-400">
        <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <Lbl label="Variação da renda anual"><MoneyInput value={sc.renda} onChange={(v) => setSc((s) => ({ ...s, renda: v }))} placeholder="+/- 0,00" min={undefined} /></Lbl>
          <Lbl label="Despesas médicas adicionais"><MoneyInput value={sc.saude} onChange={(v) => setSc((s) => ({ ...s, saude: v }))} /></Lbl>
          <Lbl label="Dependentes adicionais"><MoneyInput prefix="" value={sc.dependentes} onChange={(v) => setSc((s) => ({ ...s, dependentes: v }))} /></Lbl>
          <Lbl label="Aporte adicional em PGBL"><MoneyInput value={sc.pgbl} onChange={(v) => setSc((s) => ({ ...s, pgbl: v }))} /></Lbl>
          <Lbl label="Variação do IRRF"><MoneyInput value={sc.irrf} onChange={(v) => setSc((s) => ({ ...s, irrf: v }))} placeholder="+/- 0,00" /></Lbl>
        </div>
        {scActive && simulado?.available ? (
          <div className="mt-4 grid sm:grid-cols-3 gap-3 text-sm">
            {[['Imposto devido', e.devido, simulado.escolhido.devido], [e.saldo >= 0 ? 'Saldo a pagar' : 'Saldo (− restitui)', e.saldo, simulado.escolhido.saldo], ['Alíquota efetiva', a.aliqEfetiva, simulado.aliqEfetiva, true]].map(([l, cur, sim, isPct]) => (
              <div key={l} className="rounded-2xl ring-1 ring-[hsl(var(--border))] p-3"><p className="text-xs text-muted">{l}</p><p className="mt-1">Atual: <b>{isPct ? pct(cur, 2) : moneyC(cur)}</b></p><p>Simulado: <b className="text-amber-600 dark:text-amber-300">{isPct ? pct(sim, 2) : moneyC(sim)}</b></p><p className={`text-xs mt-1 ${sim - cur > 0 ? 'text-rose-500' : 'text-emerald-500'}`}>{sim === cur ? 'sem mudança' : `${sim - cur > 0 ? '+' : '−'} ${isPct ? pct(Math.abs(sim - cur), 2) : moneyC(Math.abs(sim - cur))}`}</p></div>
            ))}
            <p className="sm:col-span-3 text-xs text-muted">Modelo mais vantajoso no cenário simulado: <b>{simulado.melhor}</b>. Nada foi gravado — os dados reais continuam os mesmos.</p>
          </div>
        ) : <p className="text-xs text-muted mt-3">Informe uma ou mais variações para comparar com o cenário atual.</p>}
      </Panel>

      <Modal open={memOpen} onClose={() => setMemOpen(false)} title="Memória de cálculo" maxWidth="max-w-2xl">
        <div className="space-y-4 text-sm">
          <table className="w-full"><tbody>{a.memoria.map((m, i) => <tr key={i} className="border-b border-[hsl(var(--border))]"><td className="py-1.5">{m.passo}</td><td className="py-1.5 text-right tabular-nums font-medium">{m.valor == null ? '' : moneyC(m.valor)}</td></tr>)}</tbody></table>
          <div>
            <p className="font-semibold mb-1 flex items-center gap-2"><Scale className="w-4 h-4" /> Tabela anual {ir.year} (exercício {a.exercicio})</p>
            <table className="w-full text-xs"><thead><tr className="text-muted"><th className="text-left py-1">Base de cálculo até</th><th className="text-right">Alíquota</th><th className="text-right">Parcela a deduzir</th></tr></thead><tbody>{ir.rules.anual.map((f, i) => <tr key={i} className={i + 1 === e.faixa ? 'font-bold text-cyan-600 dark:text-cyan-300' : ''}><td className="py-0.5">{Number.isFinite(f.ate) ? moneyC(f.ate) : 'acima'}</td><td className="text-right">{pct(f.aliq, 1)}</td><td className="text-right">{moneyC(f.ded)}</td></tr>)}</tbody></table>
          </div>
          {ir.rules.reducaoAnual && <p className="text-xs text-muted">Redução ({ir.rules.reducaoAnual.lei}): até {moneyC(ir.rules.reducaoAnual.zeraAte)} de rendimentos tributáveis, reduz até {moneyC(ir.rules.reducaoAnual.maxZera)} (zera o imposto); de {moneyC(ir.rules.reducaoAnual.zeraAte + 1)} a {moneyC(ir.rules.reducaoAnual.faixaAte)}: {moneyC(ir.rules.reducaoAnual.constante)} − {String(ir.rules.reducaoAnual.fator).replace('.', ',')} × rendimentos tributáveis.</p>}
          <p className="text-xs text-muted">Regras versão <b>{a.versao}</b> · {a.base} · conferidas em {brDate(ir.rules.atualizadoEm)} · <a href={a.fonte} target="_blank" rel="noreferrer" className="underline inline-flex items-center gap-1">fonte oficial <ExternalLink className="w-3 h-3" /></a>. Cálculo determinístico do Monvy, em centavos; é uma estimativa e não substitui o programa da Receita.</p>
        </div>
      </Modal>
      <span className="hidden"><Calculator /></span>
    </div>
  );
}

function Row({ l, v, muted, strong, tone = '' }) {
  return <div className={`flex justify-between gap-3 ${strong ? 'pt-1.5 border-t border-[hsl(var(--border))] font-semibold text-base' : ''}`}><span className={muted ? 'text-muted' : ''}>{l}</span><span className={`tabular-nums ${tone}`}>{v}</span></div>;
}
