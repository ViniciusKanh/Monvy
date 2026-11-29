import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { LayoutDashboard, Layers, BarChart3, CalendarClock, LineChart, FileText, FolderOpen, Settings2, Upload, Check, ExternalLink, ShieldCheck } from 'lucide-react';
import { Modal } from '../components/ui';
import { Notification } from '../api/entities.js';
import { useIrData } from '../components/incometax/ir/useIrData.js';
import { useDocImporter } from '../components/incometax/ir/useDocImporter.js';
import { Overview } from '../components/incometax/ir/Overview.jsx';
import { Organizer } from '../components/incometax/ir/Organizer.jsx';
import { Estimate } from '../components/incometax/ir/Estimate.jsx';
import { CarneLeao } from '../components/incometax/ir/CarneLeao.jsx';
import { VariableIncome } from '../components/incometax/ir/VariableIncome.jsx';
import { Report } from '../components/incometax/ir/Report.jsx';
import { DocCenter } from '../components/incometax/ir/DocCenter.jsx';
import { DocReview } from '../components/incometax/ir/DocReview.jsx';
import { Skeleton, moneyC, pct, brDate } from '../components/incometax/ir/ui.jsx';
import { IrpfHeroArt, DarfArt, MarketArt, ReportArt, FolderArt } from '../components/incometax/ir/IrArt.jsx';
import { SUPPORTED_YEARS, rulesFor } from '../lib/irpf/rules.js';

const STEPS = [
  { id: 'org', n: 1, label: 'Organizador', hint: 'Visão geral do ano', icon: Layers, step: ['rendimentos', 'bens', 'dividas', 'deducoes'] },
  { id: 'est', n: 2, label: 'Estimativa anual', hint: 'Rendimentos e deduções', icon: BarChart3 },
  { id: 'cl', n: 3, label: 'Carnê-Leão', hint: 'Autônomos (mensal)', icon: CalendarClock },
  { id: 'rv', n: 4, label: 'Renda variável', hint: 'Ações, FIIs, cripto', icon: LineChart },
  { id: 'rel', n: 5, label: 'Relatório', hint: 'Para o contador', icon: FileText },
];
const HERO = {
  geral: { eyebrow: 'Imposto de Renda — exercício {ex} (ano-calendário {y})', title: ['Exercício ', '{ex}', ' — ano-calendário ', '{y}'], sub: 'Organize seus rendimentos, deduções e documentos, estime o imposto e gere seu relatório com segurança.', Art: IrpfHeroArt },
  org: { eyebrow: 'Imposto de Renda — exercício {ex} (ano-calendário {y})', title: ['Organizador da ', 'Declaração'], sub: 'Consolide rendimentos, despesas dedutíveis, bens, dívidas e dependentes para preparar a declaração.', Art: IrpfHeroArt },
  est: { eyebrow: 'Declaração de ajuste anual — estimativa', title: ['Estimativa anual do Imposto de Renda ', '{y}'], sub: 'Simule seu imposto, compare os modelos de declaração e descubra a opção mais vantajosa com base nas suas rendas e deduções.', Art: IrpfHeroArt },
  cl: { eyebrow: 'Declaração de ajuste anual — estimativa', title: ['Carnê-Leão ', '{y}'], sub: 'Controle mensal, apuração do IR e dados para o DARF (código 0190).', Art: DarfArt },
  rv: { eyebrow: 'Renda variável — apuração mensal', title: ['Apuração mensal de ', 'renda variável'], sub: 'Consolide suas operações, veja o imposto devido, aproveite isenções e acompanhe os prejuízos a compensar por tipo de ativo.', Art: MarketArt },
  rel: { eyebrow: 'Declaração de ajuste anual — exercício {ex}', title: ['Relatório consolidado ', '{y}'], sub: 'Relatório para o contador · resumo completo da sua declaração, com comprovantes e documentos organizados.', Art: ReportArt },
  docs: { eyebrow: 'Imposto de Renda — exercício {ex}', title: ['Central de ', 'Documentos Fiscais'], sub: 'Informes, recibos, notas de corretagem e DARFs em um só lugar — com leitura local, revisão e criptografia.', Art: FolderArt },
};

export default function IncomeTax() {
  const [params, setParams] = useSearchParams();
  const nowY = new Date().getFullYear();
  const yearParam = Number(params.get('ano'));
  const year = yearParam || (SUPPORTED_YEARS.includes(nowY) ? nowY : SUPPORTED_YEARS.at(-1));
  const tab = params.get('aba') || 'geral';
  const [section, setSection] = useState(null);
  const [rulesOpen, setRulesOpen] = useState(false);
  const ir = useIrData(year);
  const importer = useDocImporter(ir);
  const go = (t, sec) => { setParams((p) => { const n = new URLSearchParams(p); n.set('aba', t); n.set('ano', String(year)); return n; }); setSection(sec || null); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  const setYear = (y) => setParams((p) => { const n = new URLSearchParams(p); n.set('ano', String(y)); return n; });
  useEffect(() => { document.title = `Imposto de Renda ${year} · Monvy`; }, [year]);
  // alerta de DARF do Carnê-Leão vencendo em até 7 dias (uma notificação por competência)
  useEffect(() => {
    if (ir.loading || ir.pdata?.alerts?.darf === false || !ir.carne) return;
    const today = new Date(); const lim = new Date(today.getTime() + 7 * 864e5).toISOString().slice(0, 10); const t = today.toISOString().slice(0, 10);
    const due = ir.carne.filter((m) => m.r.available && m.r.escolhido.devido > 0 && m.paid <= 0 && m.mon?.status !== 'paga' && m.r.darf.vencimento >= t && m.r.darf.vencimento <= lim);
    (async () => { for (const m of due) { try { const ref = `irdarf:${m.mk}`; const ex = await Notification.list({ ref }); if (!ex?.length) await Notification.create({ kind: 'warning', title: `DARF do Carnê-Leão vence em ${m.r.darf.vencimento.split('-').reverse().join('/')}`, text: `Competência ${m.mk}: ${moneyC(m.r.escolhido.devido)} (código 0190).`, path: '/imposto-de-renda?aba=cl', ref }); } catch { /* opcional */ } } })();
  }, [ir.loading, ir.carne, ir.pdata?.alerts?.darf]); // eslint-disable-line react-hooks/exhaustive-deps

  const years = Array.from(new Set([nowY, nowY - 1, nowY - 2, ...SUPPORTED_YEARS])).sort((a, b) => b - a);
  const H = HERO[tab] || HERO.geral;
  const fill = (s) => String(s).replace('{y}', year).replace('{ex}', year + 1);
  const stepDone = {
    org: ['rendimentos', 'bens', 'dividas', 'deducoes'].every((k) => { const s = ir.steps?.find((x) => x.key === k); return !s || !s.counts || s.done; }) && (ir.incomes?.length || 0) > 0,
    est: !!ir.anual?.available && (ir.tributaveis || 0) > 0,
    cl: (ir.carne || []).some((m) => m.info.rend > 0) && (ir.carne || []).filter((m) => m.info.rend > 0).every((m) => ['revisada', 'paga', 'calculada'].includes(m.mon?.status)),
    rv: (ir.ops || []).length > 0 && !(ir.rv?.alerts || []).length,
    rel: !!ir.pdata?.lastSentAt || (ir.progress || 0) === 100,
  };

  return (
    <div className="space-y-4 animate-fadeIn">
      {/* banner */}
      <section className="relative overflow-hidden rounded-3xl ring-1 ring-cyan-400/40 shadow-[0_0_40px_-14px_rgba(34,211,238,.55)] bg-[hsl(var(--card))]" style={{ backgroundImage: 'radial-gradient(70% 140% at 0% 0%,rgba(14,165,233,.22),transparent),radial-gradient(60% 140% at 100% 100%,rgba(168,85,247,.24),transparent)' }}>
        <svg className="absolute inset-x-0 bottom-0 w-full h-24 pointer-events-none opacity-40" viewBox="0 0 400 60" preserveAspectRatio="none" aria-hidden><path d="M0 50 C100 10 200 60 400 12" stroke="#22d3ee" strokeWidth="1.5" fill="none" /><path d="M0 58 C120 30 240 70 400 26" stroke="#a855f7" strokeWidth="1.2" fill="none" /></svg>
        <div className="relative px-5 sm:px-7 py-5 flex flex-wrap items-center gap-4">
          <div className="min-w-0 flex-1">
            <p className="text-[11px] tracking-[0.2em] uppercase text-cyan-600 dark:text-cyan-300 font-bold">{fill(H.eyebrow)}</p>
            <h1 className="font-display text-2xl sm:text-[2.3rem] font-extrabold leading-tight mt-1">{H.title.map((t, i) => <span key={i} className={i % 2 ? (i === 1 ? 'text-cyan-500 dark:text-cyan-300' : 'text-fuchsia-500 dark:text-fuchsia-400') : ''}>{fill(t)}</span>)}</h1>
            <p className="text-sm text-muted mt-1.5 max-w-3xl">{H.sub}</p>
            <div className="flex flex-wrap items-center gap-2 mt-3">
              <select value={year} onChange={(e) => setYear(Number(e.target.value))} aria-label="Ano-calendário" className="h-10 rounded-xl bg-[hsl(var(--card))] ring-1 ring-[hsl(var(--border))] px-3 text-sm font-semibold">{years.map((y) => <option key={y} value={y}>Ano {y}{rulesFor(y) ? '' : ' (sem regras oficiais)'}</option>)}</select>
              <button onClick={() => setRulesOpen(true)} className="inline-flex items-center gap-2 h-10 px-4 rounded-xl text-sm font-semibold ring-1 ring-cyan-400/50 bg-cyan-500/10 hover:bg-cyan-500/20"><Settings2 className="w-4 h-4" /> Tabela e regras</button>
              <button onClick={() => go('docs')} className="inline-flex items-center gap-2 h-10 px-4 rounded-xl text-sm font-semibold text-white bg-gradient-to-r from-violet-600 to-fuchsia-600 shadow-[0_0_20px_rgba(139,92,246,.45)]"><Upload className="w-4 h-4" /> Importar documentos</button>
            </div>
          </div>
          <H.Art className="hidden lg:block w-[22rem] h-36 shrink-0 -my-2" />
        </div>
        <p className="relative mx-5 sm:mx-7 mb-4 text-[11px] text-muted flex items-center gap-1.5"><ShieldCheck className="w-3.5 h-3.5 text-cyan-400" /> Ferramenta de organização e estimativa — não substitui o programa oficial da Receita Federal nem a orientação de um contador.</p>
      </section>

      {/* navegação */}
      <nav className="flex items-stretch overflow-x-auto rounded-2xl ring-1 ring-[hsl(var(--border))] bg-[hsl(var(--card))] p-1.5 gap-1" aria-label="Áreas do Imposto de Renda">
        <NavBtn on={tab === 'geral'} onClick={() => go('geral')} icon={LayoutDashboard} label="Visão geral" hint="Painel fiscal" />
        {STEPS.map((s) => <NavBtn key={s.id} on={tab === s.id} onClick={() => go(s.id)} icon={s.icon} label={s.label} hint={s.hint} n={s.n} done={stepDone[s.id]} />)}
        <NavBtn on={tab === 'docs'} onClick={() => go('docs')} icon={FolderOpen} label="Documentos" hint={`${ir.docs?.length || 0} arquivo(s)`} badge={ir.docPend?.length || 0} />
      </nav>

      {ir.loading ? <div className="grid gap-3 grid-cols-2 xl:grid-cols-5">{Array.from({ length: 10 }, (_, i) => <Skeleton key={i} className="h-24" />)}<Skeleton className="col-span-2 xl:col-span-5 h-72" /></div> : (
        <>
          {tab === 'geral' && <Overview ir={ir} go={go} importer={importer} />}
          {tab === 'org' && <Organizer ir={ir} section={section} />}
          {tab === 'est' && <Estimate ir={ir} />}
          {tab === 'cl' && <CarneLeao ir={ir} importer={importer} />}
          {tab === 'rv' && <VariableIncome ir={ir} importer={importer} />}
          {tab === 'rel' && <Report ir={ir} go={go} importer={importer} />}
          {tab === 'docs' && <DocCenter ir={ir} importer={importer} />}
        </>
      )}

      {importer.review && <DocReview key={importer.review.rid} item={importer.review} ir={ir} importer={importer} onClose={(k) => { if (k !== 'keep') importer.nextReview(); }} />}

      <Modal open={rulesOpen} onClose={() => setRulesOpen(false)} title={`Regras tributárias — ano-calendário ${year}`} maxWidth="max-w-2xl">
        {!ir.rules ? <p className="text-sm text-muted">Não há regras conferidas em fonte oficial para {year}. O Monvy não apresenta cálculos definitivos para este ano.</p> : (
          <div className="space-y-4 text-sm">
            <p className="text-xs text-muted">Versão <b>{ir.rules.versao}</b> · {ir.rules.base} · conferidas em {brDate(ir.rules.atualizadoEm)} · <a href={ir.rules.fonte} target="_blank" rel="noreferrer" className="underline inline-flex items-center gap-1">Receita Federal <ExternalLink className="w-3 h-3" /></a></p>
            <RulesTable title={`Tabela anual (exercício ${ir.rules.exercicio})`} rows={ir.rules.anual} />
            {ir.rules.mensal.map((t) => <RulesTable key={t.desde} title={`Tabela mensal ${t.desde} a ${t.ate} (${t.lei})`} rows={t.faixas} extra={`Desconto simplificado mensal: ${moneyC(t.descontoSimplificado)}`} />)}
            <div className="grid grid-cols-2 gap-2 text-xs">
              <p>Dedução por dependente (ano): <b>{moneyC(ir.rules.dependenteAnual)}</b></p><p>Dedução por dependente (mês): <b>{moneyC(ir.rules.dependenteMensal)}</b></p>
              <p>Limite de educação por pessoa: <b>{moneyC(ir.rules.tetoEducacaoPorPessoa)}</b></p><p>Desconto simplificado: <b>{ir.rules.simplificado.pct}% até {moneyC(ir.rules.simplificado.teto)}</b></p>
            </div>
            {ir.rules.reducaoAnual && <p className="text-xs text-muted">Redução anual ({ir.rules.reducaoAnual.lei}): zera o imposto até {moneyC(ir.rules.reducaoAnual.zeraAte)} de rendimentos tributáveis e reduz linearmente até {moneyC(ir.rules.reducaoAnual.faixaAte)}. Redução mensal: até {moneyC(ir.rules.reducaoMensal.zeraAte)} / {moneyC(ir.rules.reducaoMensal.faixaAte)}.</p>}
            <p className="text-xs text-muted">Renda variável: {ir.rules.rv.fonte}</p>
            <p className="text-xs text-muted">As regras são versionadas e não editáveis: cálculos de anos anteriores continuam reproduzíveis mesmo após mudanças na lei.</p>
          </div>
        )}
        <div className="mt-5 pt-4 border-t border-[hsl(var(--border))] text-sm">
          <p className="font-semibold mb-2">Alertas na Central de Notificações</p>
          {[['docs', 'Documento processado ou com erro'], ['darf', 'DARF do Carnê-Leão perto do vencimento']].map(([k, l]) => <label key={k} className="flex items-center gap-2 py-1"><input type="checkbox" checked={ir.pdata?.alerts?.[k] !== false} onChange={(e) => ir.saveProfile({ alerts: { ...(ir.pdata?.alerts || {}), [k]: e.target.checked } })} /> {l}</label>)}
        </div>
      </Modal>
    </div>
  );
}

function RulesTable({ title, rows, extra }) {
  return (
    <div><p className="font-semibold mb-1">{title}</p>
      <table className="w-full text-xs"><thead><tr className="text-muted"><th className="text-left py-1">Base de cálculo até</th><th className="text-right">Alíquota</th><th className="text-right">Parcela a deduzir</th></tr></thead>
        <tbody>{rows.map((f, i) => <tr key={i} className="border-t border-[hsl(var(--border))]"><td className="py-1">{Number.isFinite(f.ate) ? moneyC(f.ate) : 'Acima'}</td><td className="text-right">{f.aliq ? pct(f.aliq, 1) : 'Isento'}</td><td className="text-right">{moneyC(f.ded)}</td></tr>)}</tbody></table>
      {extra && <p className="text-[11px] text-muted mt-1">{extra}</p>}
    </div>
  );
}

function NavBtn({ on, onClick, icon: Icon, label, hint, n, done, badge }) {
  return (
    <button onClick={onClick} aria-current={on ? 'page' : undefined}
      className={`relative flex-1 min-w-[150px] flex items-center gap-2.5 px-3 py-2.5 text-left rounded-xl transition ${on ? 'bg-sky-500/15 ring-1 ring-sky-400/60 shadow-[0_0_20px_-4px_rgba(56,189,248,.55)]' : 'hover:bg-black/[.03] dark:hover:bg-white/[.04]'}`}>
      {n ? <span className={`w-7 h-7 rounded-full grid place-items-center text-xs font-bold shrink-0 ${on ? 'bg-sky-500 text-white' : done ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-300' : 'bg-black/5 dark:bg-white/10 text-muted'}`}>{done && !on ? <Check className="w-3.5 h-3.5" /> : n}</span> : null}
      <Icon className={`w-5 h-5 shrink-0 ${n ? 'hidden min-[1800px]:block' : ''} ${on ? 'text-sky-400' : 'text-muted'}`} />
      <span className="min-w-0"><span className={`block text-sm font-semibold leading-tight truncate ${on ? 'text-sky-700 dark:text-sky-200' : ''}`}>{label}</span><span className="block text-[11px] text-muted leading-tight truncate">{hint}</span></span>
      {badge > 0 && <span className="absolute top-1 right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-amber-500 text-white text-[10px] font-bold grid place-items-center">{badge}</span>}
    </button>
  );
}
