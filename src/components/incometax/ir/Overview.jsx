import { useMemo } from 'react';
import { Wallet, ShieldCheck, Lock, Percent, Home, Layers3, Receipt, Calculator, Target, ChevronRight, CheckCircle2, Circle, CalendarDays, FileText, Upload, PieChart as PieIcon, AlertTriangle, TrendingUp, Ban, ListChecks } from 'lucide-react';
import { Panel, Donut, Ring } from '../../kit.jsx';
import { DOC_TYPES } from '../../../lib/irpf/docTypes.js';
import { ultimoDiaUtil } from '../../../lib/irpf/engine.js';
import { Kpi, money, moneyC, pct, brDate, Chip } from './ui.jsx';
import { DropZone, ImportQueue } from './DocCenter.jsx';
import { AssistantPanel } from './Assistant.jsx';

const PALETTE = ['#34d399', '#a855f7', '#38bdf8', '#f472b6', '#fbbf24', '#2dd4bf', '#fb7185'];

export function Overview({ ir, go, importer }) {
  const a = ir.anual;
  const saldo = a?.available ? a.escolhido.saldo : null;
  const fontes = useMemo(() => {
    const m = {};
    for (const i of ir.incomes.filter((x) => x.category === 'pj' || x.category === 'exterior')) m[i.payer_name || 'Fonte'] = (m[i.payer_name || 'Fonte'] || 0) + Number(i.gross || 0);
    if (ir.carneEntries > 0) m['Carnê-Leão (PF/exterior)'] = ir.carneEntries;
    return Object.entries(m).sort((x, y) => y[1] - x[1]).map(([name, value], i) => ({ name, value, color: PALETTE[i % PALETTE.length] }));
  }, [ir.incomes, ir.carneEntries]);

  const agenda = useMemo(() => {
    const ev = [];
    ev.push({ date: ultimoDiaUtil(`${ir.year + 1}-02`), title: 'Prazo para empresas e bancos entregarem os informes de rendimentos', kind: 'info' });
    for (const m of ir.carne) if (m.r.available && m.r.escolhido.devido > 0) ev.push({ date: m.r.darf.vencimento, title: `DARF Carnê-Leão ${m.mk} (0190) — ${moneyC(m.r.escolhido.devido)}`, kind: m.paid > 0 || m.mon?.status === 'paga' ? 'ok' : 'darf' });
    for (const m of ir.rv?.meses || []) if (m.darf) ev.push({ date: m.darf.vencimento, title: `DARF renda variável ${m.mk} (6015) — ${moneyC(m.darf.valor)}`, kind: 'darf' });
    for (const p of ir.pays.filter((x) => x.due_date)) ev.push({ date: p.due_date, title: `DARF ${p.code || ''} ${p.competence || ''} — ${money(p.amount)}`, kind: p.status === 'pago' ? 'ok' : 'darf' });
    for (const e of ir.pdata.events || []) ev.push({ ...e, kind: 'user' });
    const today = new Date().toISOString().slice(0, 10);
    return ev.filter((e) => e.date >= today).sort((x, y) => x.date.localeCompare(y.date)).slice(0, 6);
  }, [ir.carne, ir.rv, ir.pays, ir.pdata.events, ir.year]);

  const toggleNa = (key) => ir.saveProfile({ na: { ...(ir.pdata.na || {}), [key]: !ir.pdata.na?.[key] } });

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3">
        <Kpi icon={Wallet} color="#34d399" label="Rendimentos tributáveis" value={money(ir.tributaveis)} sub={ir.txPrevYear > 0 ? null : 'PJ, exterior e Carnê-Leão'} onClick={() => go('org')} />
        <Kpi icon={ShieldCheck} color="#a78bfa" label="Rendimentos isentos" value={money(ir.isentos)} onClick={() => go('org')} />
        <Kpi icon={Lock} color="#fbbf24" label="Tributação exclusiva" value={money(ir.exclusivos)} sub="13º, PLR, aplicações, JCP" onClick={() => go('org')} />
        <Kpi icon={Percent} color="#c084fc" label="Deduções validadas" value={money(ir.dedValidadasTotal)} sub={ir.dedPotencial > 0 ? `+ ${money(ir.dedPotencial)} a revisar` : null} onClick={() => go('org')} />
        <Kpi icon={Receipt} color="#38bdf8" label="IRRF acumulado" value={money(ir.irrf)} onClick={() => go('org')} />
        <Kpi icon={Home} color="#2dd4bf" label="Bens e direitos (31/12)" value={money(ir.bensTotal)} sub={`${ir.assets.length} item(ns)${ir.year >= new Date().getFullYear() ? ' · provisório' : ''}`} onClick={() => go('org')} />
        <Kpi icon={Layers3} color="#fb7185" label="Dívidas e ônus (31/12)" value={money(ir.dividasTotal)} sub={`${ir.liabs.length} item(ns)`} onClick={() => go('org')} />
        <Kpi icon={Calculator} color="#e879f9" label="Imposto estimado (devido)" value={a?.available ? moneyC(a.escolhido.devido) : null} empty={a?.available ? null : 'Regras do ano não conferidas'} sub={a?.available ? (a.melhor === 'equivalente' ? 'modelos equivalentes' : `modelo ${a.melhor}`) : null} onClick={() => go('est')} />
        <Kpi icon={saldo != null && saldo < 0 ? TrendingUp : Target} color={saldo != null && saldo < 0 ? '#34d399' : '#f472b6'} label={saldo != null && saldo < 0 ? 'Restituição estimada' : 'Saldo estimado a pagar'} value={saldo != null ? moneyC(Math.abs(saldo)) : null} empty={saldo == null ? '—' : null} sub="estimativa, não é valor oficial" onClick={() => go('est')} />
        <Kpi icon={Percent} color="#60a5fa" label="Alíquota efetiva" value={a?.available ? pct(a.aliqEfetiva, 2) : '—'} sub={a?.available ? `marginal ${pct(a.escolhido.aliqMarginal, 1)}` : null} onClick={() => go('est')} />
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <Panel tone="violet" title="Importar informes e documentos" subtitle="Informes, extratos, notas de corretagem e comprovantes — leitura local com OCR." icon={Upload} iconClass="text-violet-400" action={<button onClick={() => go('docs')} className="text-xs text-sky-500 flex items-center gap-1">Central de Documentos <ChevronRight className="w-3 h-3" /></button>}>
          <div className="grid md:grid-cols-[minmax(0,1fr)_220px] gap-4">
            <DropZone onFiles={(f) => importer.addFiles(f)} compact />
            <ul className="text-xs space-y-1.5">
              {['informe_empregador', 'informe_bancario', 'informe_corretora', 'nota_corretagem', 'recibo_medico', 'comprovante_educacao', 'informe_previdencia', 'darf'].map((k) => <li key={k} className="flex items-center gap-2"><FileText className="w-3.5 h-3.5 text-violet-400 shrink-0" />{DOC_TYPES[k].label}</li>)}
            </ul>
          </div>
          <div className="mt-3"><ImportQueue queue={importer.queue} onClear={() => importer.setQueue([])} /></div>
        </Panel>

        <Panel tone="emerald" title="Progresso da declaração" subtitle="Só conta etapas que se aplicam a você." icon={ListChecks} iconClass="text-emerald-400">
          <div className="flex flex-col sm:flex-row items-center gap-5">
            <Ring value={ir.progress} size={150} stroke={14} from="#34d399" to="#22d3ee"><b className="font-display text-3xl">{ir.progress}%</b><span className="text-xs text-muted">concluído</span></Ring>
            <ul className="flex-1 w-full space-y-1.5 text-sm">
              {ir.steps.map((s) => (
                <li key={s.key} className={`flex items-center gap-2 ${!s.counts ? 'opacity-50' : ''}`}>
                  {s.na ? <Ban className="w-4 h-4 text-muted" /> : !s.applicable ? <Circle className="w-4 h-4 text-muted opacity-40" /> : s.done ? <CheckCircle2 className="w-4 h-4 text-emerald-500" /> : <Circle className="w-4 h-4 text-muted" />}
                  <span className="flex-1">{s.l}</span>
                  {!s.applicable && !s.na ? <span className="text-[10px] text-muted">sem dados</span> : <button onClick={() => toggleNa(s.key)} className="text-[10px] text-muted underline">{s.na ? 'aplicável' : 'não se aplica'}</button>}
                </li>
              ))}
            </ul>
          </div>
          {!ir.pdata.revisaoFinal ? <button onClick={() => ir.saveProfile({ revisaoFinal: new Date().toISOString() })} className="mt-3 text-xs text-emerald-600 underline">Marcar revisão final como feita</button>
            : <p className="mt-3 text-xs text-muted">Revisão final marcada em {brDate(ir.pdata.revisaoFinal)} · <button className="underline" onClick={() => ir.saveProfile({ revisaoFinal: null })}>desfazer</button></p>}
        </Panel>
      </div>

      <div className="grid gap-5 lg:grid-cols-2 2xl:grid-cols-4">
        <Panel tone="emerald" title="Composição dos rendimentos" subtitle={`Total tributável: ${money(ir.tributaveis)}`} icon={PieIcon} iconClass="text-emerald-400">
          {fontes.length === 0 ? <p className="text-sm text-muted">Nenhuma fonte pagadora registrada. Importe o informe da empresa ou registre a partir dos holerites no Organizador.</p> : (
            <div className="flex items-center gap-4">
              <Donut size={130} thickness={0.24} data={fontes} center={<span className="text-[10px] text-muted">{fontes.length} fonte(s)</span>} />
              <div className="flex-1 min-w-0 space-y-1.5">{fontes.slice(0, 5).map((f) => <p key={f.name} className="flex items-center gap-2 text-xs"><i className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: f.color }} /><span className="flex-1 truncate">{f.name}</span><b>{pct((f.value / (ir.tributaveis || 1)) * 100)}</b></p>)}</div>
            </div>
          )}
        </Panel>
        <Panel tone="sky" title="Próximas ações" icon={ListChecks} iconClass="text-sky-400" action={<Chip tone="sky">{ir.pendencias.length} tarefa(s)</Chip>}>
          {ir.pendencias.length === 0 ? <p className="text-sm text-muted flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-emerald-500" /> Nenhuma pendência com os dados atuais.</p> : (
            <ul className="space-y-1.5">{ir.pendencias.slice(0, 5).map((p) => (
              <li key={p.key}><button onClick={() => go(p.tab, p.section)} className="w-full text-left flex items-start gap-2 rounded-lg px-2 py-1.5 hover:bg-black/[.03] dark:hover:bg-white/[.04]"><span className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${p.sev === 'alta' ? 'bg-rose-500' : p.sev === 'media' ? 'bg-amber-400' : 'bg-sky-400'}`} /><span className="min-w-0 flex-1"><b className="text-sm block leading-tight">{p.title}</b><span className="text-[11px] text-muted truncate block">{p.sub}</span></span><ChevronRight className="w-4 h-4 text-muted shrink-0" /></button></li>
            ))}</ul>
          )}
        </Panel>
        <Panel tone="amber" title="Alertas e validações" icon={AlertTriangle} iconClass="text-amber-400">
          <ul className="space-y-2 text-sm">
            <li className="flex gap-2">{ir.docPend.length ? <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" /> : <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />}<span>{ir.docPend.length ? `${ir.docPend.length} documento(s) aguardando revisão` : 'Documentos revisados'}</span></li>
            <li className="flex gap-2">{ir.byCat.pendente.n ? <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" /> : <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />}<span>{ir.byCat.pendente.n ? `${ir.byCat.pendente.n} rendimento(s) sem classificação` : 'Rendimentos classificados'}</span></li>
            <li className="flex gap-2">{a?.available ? <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" /> : <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />}<span>{a?.available ? `Tabela ${ir.rules.versao} conferida (${ir.rules.base})` : 'Regras do ano sem fonte oficial conferida'}</span></li>
            {ir.rules?.avisos?.map((t) => <li key={t} className="flex gap-2 text-xs text-muted"><AlertTriangle className="w-3.5 h-3.5 text-sky-400 shrink-0 mt-0.5" />{t}</li>)}
          </ul>
        </Panel>
        <Panel tone="violet" title="Calendário tributário" icon={CalendarDays} iconClass="text-violet-400">
          <ol className="relative border-l border-violet-400/30 ml-1.5 space-y-3">
            <li className="pl-4 relative"><span className="absolute -left-[5px] top-1.5 w-2.5 h-2.5 rounded-full bg-violet-400" /><b className="text-sm block">Entrega da declaração {ir.year + 1}</b><span className="text-xs text-muted">Aguardando calendário oficial da Receita Federal</span></li>
            {agenda.map((e, i) => <li key={i} className="pl-4 relative"><span className={`absolute -left-[5px] top-1.5 w-2.5 h-2.5 rounded-full ${e.kind === 'darf' ? 'bg-rose-400' : e.kind === 'ok' ? 'bg-emerald-400' : 'bg-sky-400'}`} /><b className="text-sm block">{brDate(e.date)}</b><span className="text-xs text-muted">{e.title}</span></li>)}
          </ol>
        </Panel>
      </div>

      <AssistantPanel ir={ir} go={go} />
    </div>
  );
}
