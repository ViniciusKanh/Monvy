import { useMemo, useState } from 'react';
import { Sparkles, Send, AlertTriangle, Lightbulb, ChevronRight } from 'lucide-react';
import { Ai } from '../../../api/entities.js';
import { Spinner } from '../../ui';
import { Markdown } from '../../Markdown.jsx';
import { money, moneyC } from './ui.jsx';
import { BotArt } from './IrArt.jsx';

const QUESTIONS = ['Por que meu imposto estimado é esse?', 'Quais documentos ainda preciso importar?', 'Quais despesas precisam de revisão?', 'Existe divergência nos meus rendimentos?', 'Qual a diferença entre declaração completa e simplificada?', 'Minha documentação está pronta para o contador?', 'Existem prejuízos de investimentos para revisar?'];

// Contexto enviado à IA: só TOTAIS e a memória de cálculo do motor — nunca documentos.
export function irContext(ir) {
  const a = ir.anual;
  return {
    anoCalendario: ir.year, exercicio: ir.year + 1, regras: ir.rules ? { versao: ir.rules.versao, base: ir.rules.base, fonte: ir.rules.fonte } : 'sem regra oficial conferida',
    rendimentos: { tributaveis: ir.tributaveis, isentos: ir.isentos, exclusivos: ir.exclusivos, irrf: ir.irrf, previdenciaOficial: ir.prevOficial, porCategoria: ir.byCat, fontesSemRegistro: ir.incomeSuggestions.map((g) => ({ fonte: g.payer_name, bruto: g.gross })) },
    deducoes: { validadas: ir.dedValidadasTotal, potenciais: ir.dedPotencial, porTipo: ir.dedBy, sugestoesDosLancamentos: ir.dedSuggestions.length },
    bens: { total31_12: ir.bensTotal, sugestoes: ir.assetSuggestions.length }, dividas: { total31_12: ir.dividasTotal, sugestoes: ir.liabSuggestions.length },
    estimativa: a?.available ? { melhorModelo: a.melhor, simplificado: { base: a.simplificado.base / 100, devido: a.simplificado.devido / 100, reducao: a.simplificado.reducao / 100 }, completo: { base: a.completo.base / 100, devido: a.completo.devido / 100, reducao: a.completo.reducao / 100 }, saldo: a.escolhido.saldo / 100, aliqEfetiva: a.aliqEfetiva, memoria: a.memoria.map((m) => ({ ...m, valor: m.valor == null ? null : m.valor / 100 })) } : 'indisponível',
    rendaVariavel: ir.rv?.available ? { prejuizosAcumulados: Object.fromEntries(Object.entries(ir.rv.prejuizos).map(([k, v]) => [k, v / 100])), alertas: ir.rv.alerts.map((x) => x.texto) } : null,
    carneLeao: ir.carne.filter((m) => m.info.rend > 0).map((m) => ({ mes: m.mk, rendimentos: m.info.rend, devido: m.r.available ? m.r.escolhido.devido / 100 : null, pago: m.paid })),
    pendencias: ir.pendencias.map((p) => p.title), progresso: ir.progress, documentos: ir.docs.length,
  };
}

// insights determinísticos, sempre com justificativa
export function localInsights(ir) {
  const out = [];
  for (const i of ir.incomes) {
    if (Number(i.gross) > 0 && Number(i.irrf) > Number(i.gross) * 0.275) out.push({ tone: 'amber', title: `IRRF acima de 27,5% em ${i.payer_name}`, why: `O IRRF (${money(i.irrf)}) supera a alíquota máxima sobre o bruto (${money(i.gross)}) — confira se não houve troca de campos.`, tab: 'org' });
  }
  for (const g of ir.incomeSuggestions) out.push({ tone: 'sky', title: `Holerites de ${g.payer_name} sem fonte pagadora registrada`, why: `${g.n} holerite(s) somam ${money(g.gross)} brutos e ${money(g.irrf)} de IRRF. Registre a fonte ou importe o informe da empresa.`, tab: 'org' });
  if (ir.dedSuggestions.length) { const tot = ir.dedSuggestions.reduce((s, d) => s + d.amount, 0); out.push({ tone: 'violet', title: `${ir.dedSuggestions.length} despesa(s) possivelmente dedutíveis (${money(tot)})`, why: 'Encontradas por categoria marcada ou palavra-chave nos lançamentos. Só entram na estimativa depois que você validar, com comprovante e prestador identificado.', tab: 'org' }); }
  if (ir.txIncomeTotal > 0 && ir.tributaveis === 0) out.push({ tone: 'amber', title: 'Há receitas nos lançamentos, mas nenhum rendimento classificado', why: `Foram ${money(ir.txIncomeTotal)} em entradas no ano. Depósitos não são automaticamente renda tributável — classifique as fontes no Organizador.`, tab: 'org' });
  const a = ir.anual;
  if (a?.available && a.limites.length) for (const l of a.limites) out.push({ tone: 'sky', title: `Limite aplicado: ${l.campo === 'educacao' ? 'educação' : l.campo === 'previdenciaPrivada' ? 'previdência privada' : 'desconto simplificado'}`, why: `Informado ${moneyC(l.informado)}, considerado ${moneyC(l.considerado)} (${l.motivo}).`, tab: 'est' });
  if (a?.available && a.altaRenda) out.push({ tone: 'amber', title: 'Rendimentos acima de R$ 600 mil', why: 'A Lei 15.270/2025 prevê tributação mínima para altas rendas — confirme com seu contador, pois o Monvy não calcula esse adicional.', tab: 'est' });
  for (const al of ir.rv?.alerts || []) out.push({ tone: 'amber', title: al.texto, why: 'Sem o custo de aquisição o ganho não pode ser apurado corretamente.', tab: 'rv' });
  return out;
}

export function AssistantPanel({ ir, go, compact = false }) {
  const [q, setQ] = useState(''); const [hist, setHist] = useState([]); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const insights = useMemo(() => localInsights(ir), [ir]);
  async function ask(question) {
    if (!question.trim()) return;
    if (!ir.geminiKey) { setErr('Configure a chave do Gemini em Configurações para conversar com a Monvy IA.'); return; }
    setBusy(true); setErr('');
    const h = [...hist, { role: 'user', text: question }]; setHist(h); setQ('');
    try {
      const r = await Ai.ask(question, irContext(ir), ir.geminiKey, hist, { name: 'Monvy IA Fiscal', focus: 'organização do Imposto de Renda da pessoa física', personality: 'objetiva e cuidadosa; usa somente os números do contexto (que vêm do motor de cálculo do Monvy); explica a memória de cálculo; nunca promete restituição nem garante aprovação; lembra que não substitui contador nem o programa oficial da Receita' });
      setHist([...h, { role: 'model', text: r.answer || r.text || '' }]);
    } catch (e) { setErr(e.message); } finally { setBusy(false); }
  }
  return (
    <section className="rounded-3xl p-5 ring-1 ring-fuchsia-400/50 shadow-[0_0_40px_-14px_rgba(217,70,239,.6)] bg-[hsl(var(--card))]" style={{ backgroundImage: 'radial-gradient(90% 120% at 100% 0%,rgba(168,85,247,.22),transparent 60%)' }}>
      <div className="flex items-start gap-3">
        <BotArt className="w-14 h-14 shrink-0" />
        <div className="min-w-0 flex-1"><h3 className="font-semibold text-lg flex items-center gap-2"><Sparkles className="w-5 h-5 text-fuchsia-400" /> Assistente IR <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-fuchsia-500/20 text-fuchsia-600 dark:text-fuchsia-300">IA Monvy</span></h3><p className="text-xs text-muted">Alertas calculados pelo Monvy + perguntas à IA (envia só totais e a memória de cálculo).</p></div>
      </div>
      <div className="mt-3 space-y-2">
        {insights.length === 0 ? <p className="text-sm text-muted flex items-center gap-2"><Lightbulb className="w-4 h-4 text-amber-400" /> Nada a apontar com os dados atuais.</p>
          : insights.slice(0, compact ? 3 : 6).map((s, i) => (
            <button key={i} onClick={() => go?.(s.tab)} className="w-full text-left rounded-xl ring-1 ring-[hsl(var(--border))] bg-black/[.02] dark:bg-white/[.03] px-3 py-2 hover:ring-fuchsia-400/50 transition flex gap-2">
              <AlertTriangle className={`w-4 h-4 shrink-0 mt-0.5 ${s.tone === 'amber' ? 'text-amber-400' : s.tone === 'violet' ? 'text-violet-400' : 'text-sky-400'}`} />
              <span className="min-w-0 flex-1"><b className="text-sm block">{s.title}</b><span className="text-xs text-muted">{s.why}</span></span><ChevronRight className="w-4 h-4 text-muted shrink-0 mt-0.5" />
            </button>
          ))}
      </div>
      {!compact && (
        <>
          <div className="mt-4 flex flex-wrap gap-1.5">{QUESTIONS.slice(0, 5).map((x) => <button key={x} onClick={() => ask(x)} disabled={busy} className="text-[11px] px-2.5 py-1 rounded-full ring-1 ring-fuchsia-400/40 hover:bg-fuchsia-500/10">{x}</button>)}</div>
          {hist.length > 0 && <div className="mt-3 space-y-2 max-h-72 overflow-y-auto">{hist.map((m, i) => <div key={i} className={`rounded-xl px-3 py-2 text-sm ${m.role === 'user' ? 'bg-sky-500/10 ml-8' : 'bg-fuchsia-500/10 mr-4'}`}>{m.role === 'user' ? m.text : <Markdown text={m.text} />}</div>)}</div>}
          {err && <p className="text-xs text-rose-500 mt-2">{err}</p>}
          <form onSubmit={(e) => { e.preventDefault(); ask(q); }} className="mt-3 flex gap-2">
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Pergunte sobre a sua declaração…" className="flex-1 h-10 rounded-xl bg-black/[.03] dark:bg-white/[.04] ring-1 ring-[hsl(var(--border))] px-3 text-sm outline-none focus:ring-2 focus:ring-fuchsia-400/60" />
            <button disabled={busy} className="h-10 px-3 rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white" aria-label="Enviar pergunta">{busy ? <Spinner className="w-4 h-4" /> : <Send className="w-4 h-4" />}</button>
          </form>
        </>
      )}
    </section>
  );
}
