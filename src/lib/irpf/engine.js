// Motor tributário do Monvy — determinístico, em centavos, independente da interface.
// Nunca é a IA quem calcula: a IA só explica o resultado deste motor.
import { rulesFor, monthlyTableFor } from './rules.js';
import { pctOf, mulFactor, clamp0, roundHalfUp, toCents } from './money.js';

const fmt = (cents) => `R$ ${(cents / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const int = (v) => Math.max(0, Math.floor(Number(v) || 0));
// calcAnual/calcCarneLeao recebem CENTAVOS inteiros (a interface converte com toCents)
const c = (v) => Math.round(Number(v) || 0);

// ---------------------------------------------------------------------------
// Tabela progressiva
export function applyTable(baseC, faixas) {
  const base = clamp0(baseC);
  let idx = faixas.findIndex((f) => base <= f.ate);
  if (idx < 0) idx = faixas.length - 1;
  const f = faixas[idx];
  const imposto = clamp0(pctOf(base, f.aliq) - f.ded);
  return { imposto, aliq: f.aliq, ded: f.ded, faixa: idx + 1 };
}

// Redução da Lei 15.270/2025 (sobre os RENDIMENTOS tributáveis, limitada ao imposto)
export function reducao(rendimentosC, impostoC, red) {
  if (!red || impostoC <= 0) return 0;
  let r = 0;
  if (rendimentosC <= red.zeraAte) r = Math.min(red.maxZera, impostoC);
  else if (rendimentosC <= red.faixaAte) r = clamp0(red.constante - mulFactor(rendimentosC, red.fator));
  return Math.min(r, impostoC);
}

// ---------------------------------------------------------------------------
// Ajuste anual: simplificado × completo
// entrada (centavos ou reais): tributaveis, previdenciaOficial, dependentes, saude,
// educacao (total) + pessoasEducacao (opcional) ou educacaoPorPessoa [..],
// previdenciaPrivada, pensao, livroCaixa, outras, irrf, carneLeao, outrosPagos
export function calcAnual(entrada, year) {
  const R = rulesFor(year);
  if (!R) return { available: false, motivo: `Regras do ano-calendário ${year} ainda não conferidas em fonte oficial.` };
  const trib = clamp0(c(entrada.tributaveis));
  const dep = int(entrada.dependentes);
  const prevOf = clamp0(c(entrada.previdenciaOficial));
  const saude = clamp0(c(entrada.saude));
  // educação: limite por pessoa (titular + dependentes)
  let educ;
  if (Array.isArray(entrada.educacaoPorPessoa) && entrada.educacaoPorPessoa.length) {
    educ = entrada.educacaoPorPessoa.reduce((s, v) => s + Math.min(clamp0(c(v)), R.tetoEducacaoPorPessoa), 0);
  } else {
    const pessoas = Math.max(1, int(entrada.pessoasEducacao) || 1 + dep);
    educ = Math.min(clamp0(c(entrada.educacao)), R.tetoEducacaoPorPessoa * pessoas);
  }
  const educInformada = Array.isArray(entrada.educacaoPorPessoa) ? entrada.educacaoPorPessoa.reduce((s, v) => s + clamp0(c(v)), 0) : clamp0(c(entrada.educacao));
  const pgblInf = clamp0(c(entrada.previdenciaPrivada));
  const pgbl = Math.min(pgblInf, pctOf(trib, 12)); // até 12% dos rendimentos tributáveis
  const pensao = clamp0(c(entrada.pensao));
  const livro = clamp0(c(entrada.livroCaixa));
  const outras = clamp0(c(entrada.outras));
  const depC = dep * R.dependenteAnual;
  const deducoes = prevOf + depC + saude + educ + pgbl + pensao + livro + outras;

  const pagos = clamp0(c(entrada.irrf)) + clamp0(c(entrada.carneLeao)) + clamp0(c(entrada.outrosPagos));

  const build = (modelo, abatimento) => {
    const base = clamp0(trib - abatimento);
    const t = applyTable(base, R.anual);
    const red = reducao(trib, t.imposto, R.reducaoAnual);
    const devido = clamp0(t.imposto - red);
    const saldo = devido - pagos; // >0 a pagar, <0 a restituir
    return { modelo, abatimento, base, impostoTabela: t.imposto, reducao: red, devido, aliqMarginal: t.aliq, faixa: t.faixa, parcelaDeduzir: t.ded, pagos, saldo };
  };
  const descSimpl = Math.min(pctOf(trib, R.simplificado.pct), R.simplificado.teto);
  const simplificado = build('simplificado', descSimpl);
  const completo = build('completo', deducoes);
  let melhor = 'equivalente';
  if (completo.devido < simplificado.devido) melhor = 'completo';
  else if (simplificado.devido < completo.devido) melhor = 'simplificado';
  const escolhido = melhor === 'completo' ? completo : simplificado;
  const limites = [];
  if (educInformada > educ) limites.push({ campo: 'educacao', informado: educInformada, considerado: educ, motivo: `limite de ${fmt(R.tetoEducacaoPorPessoa)} por pessoa` });
  if (pgblInf > pgbl) limites.push({ campo: 'previdenciaPrivada', informado: pgblInf, considerado: pgbl, motivo: 'limite de 12% dos rendimentos tributáveis' });
  if (descSimpl === R.simplificado.teto && pctOf(trib, R.simplificado.pct) > R.simplificado.teto) limites.push({ campo: 'descontoSimplificado', informado: pctOf(trib, R.simplificado.pct), considerado: descSimpl, motivo: 'teto do desconto simplificado' });

  return {
    available: true, year: Number(year), exercicio: R.exercicio, versao: R.versao, fonte: R.fonte, base: R.base,
    tributaveis: trib,
    deducoes: { previdenciaOficial: prevOf, dependentes: depC, nDependentes: dep, saude, educacao: educ, previdenciaPrivada: pgbl, pensao, livroCaixa: livro, outras, total: deducoes },
    descontoSimplificado: descSimpl, tetoSimplificado: R.simplificado.teto,
    simplificado, completo, melhor, escolhido,
    economia: Math.abs(simplificado.devido - completo.devido),
    aliqEfetiva: trib > 0 ? (escolhido.devido / trib) * 100 : 0,
    limites,
    altaRenda: trib > 60000000,
    memoria: memoriaAnual(R, trib, escolhido, melhor),
  };
}

function memoriaAnual(R, trib, e, melhor) {
  const f = R.anual[e.faixa - 1];
  return [
    { passo: 'Rendimentos tributáveis', valor: trib },
    { passo: e.modelo === 'simplificado' ? `Desconto simplificado (${R.simplificado.pct}%, teto ${fmt(R.simplificado.teto)})` : 'Deduções legais', valor: -e.abatimento },
    { passo: 'Base de cálculo', valor: e.base },
    { passo: `Faixa ${e.faixa}: ${String(f.aliq).replace('.', ',')}% da base - parcela a deduzir de ${fmt(f.ded)}`, valor: e.impostoTabela },
    ...(R.reducaoAnual ? [{ passo: `Redução (${R.reducaoAnual.lei})`, valor: -e.reducao }] : []),
    { passo: 'Imposto devido', valor: e.devido },
    { passo: 'Imposto já pago (IRRF + carnê-leão + outros)', valor: -e.pagos },
    { passo: e.saldo >= 0 ? 'Saldo a pagar' : 'Saldo a restituir', valor: Math.abs(e.saldo) },
    { passo: `Modelo ${melhor === 'equivalente' ? 'equivalente (mesmo imposto)' : 'mais vantajoso: ' + melhor}`, valor: null },
  ];
}

// ---------------------------------------------------------------------------
// Carnê-Leão (mensal). Livro-caixa que excede o rendimento do mês passa para os meses seguintes do mesmo ano.
export function calcCarneLeao(entrada, competence) {
  const T = monthlyTableFor(competence);
  if (!T) return { available: false, motivo: `Tabela mensal de ${competence} não conferida em fonte oficial.` };
  const rend = clamp0(c(entrada.rendimentos));
  const prev = clamp0(c(entrada.previdenciaOficial));
  const dep = int(entrada.dependentes);
  const pensao = clamp0(c(entrada.pensao));
  const livroMes = clamp0(c(entrada.livroCaixa)) + clamp0(c(entrada.livroCaixaSaldoAnterior));
  const pago = clamp0(c(entrada.impostoPago)); // IRRF/recolhido no mês sobre esses rendimentos
  const depC = dep * T.dependente;
  // livro-caixa só abate até o rendimento; o excedente vai para o mês seguinte
  const livroUsado = Math.min(livroMes, rend);
  const livroSaldo = livroMes - livroUsado;
  const dedLegais = prev + depC + pensao + livroUsado;
  const build = (modelo, abat) => {
    const base = clamp0(rend - abat);
    const t = applyTable(base, T.faixas);
    const red = reducao(rend, t.imposto, T.reducao);
    const devido = clamp0(t.imposto - red);
    return { modelo, abatimento: abat, base, impostoTabela: t.imposto, reducao: red, devido, aliq: t.aliq, faixa: t.faixa, ded: t.ded, aRecolher: clamp0(devido - pago) };
  };
  const legal = build('deducoes', dedLegais);
  const simpl = build('simplificado', Math.min(T.descontoSimplificado, rend));
  const melhor = simpl.devido < legal.devido ? simpl : legal;
  return {
    available: true, competence, lei: T.lei, versao: T.versao, fonte: T.fonte,
    rendimentos: rend, deducoes: { previdenciaOficial: prev, dependentes: depC, pensao, livroCaixa: livroUsado, total: dedLegais },
    livroCaixaSaldoProximo: livroSaldo,
    legal, simplificado: simpl, escolhido: melhor, pago,
    aliqEfetiva: rend > 0 ? (melhor.devido / rend) * 100 : 0,
    darf: { codigo: '0190', vencimento: ultimoDiaUtil(nextMonth(competence)) },
  };
}

// ---------------------------------------------------------------------------
// Datas: último dia útil (feriados nacionais fixos + Sexta-feira Santa)
function easter(y) {
  const a = y % 19, b = Math.floor(y / 100), cc = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(cc / 4), k = cc % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(Date.UTC(y, month - 1, day));
}
const iso = (d) => d.toISOString().slice(0, 10);
export function feriadosNacionais(y) {
  const sexta = easter(y); sexta.setUTCDate(sexta.getUTCDate() - 2);
  return new Set([`${y}-01-01`, iso(sexta), `${y}-04-21`, `${y}-05-01`, `${y}-09-07`, `${y}-10-12`, `${y}-11-02`, `${y}-11-15`, `${y}-11-20`, `${y}-12-25`]);
}
export const nextMonth = (mk) => { const [y, m] = mk.split('-').map(Number); return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`; };
export function ultimoDiaUtil(mk) {
  const [y, m] = mk.split('-').map(Number);
  const fer = feriadosNacionais(y);
  const d = new Date(Date.UTC(y, m, 0));
  while (d.getUTCDay() === 0 || d.getUTCDay() === 6 || fer.has(iso(d))) d.setUTCDate(d.getUTCDate() - 1);
  return iso(d);
}

// ---------------------------------------------------------------------------
// Renda variável: custo médio, apuração mensal por modalidade e prejuízos acumulados.
// ops: [{ date, asset, asset_class, op: compra|venda|desdobramento|grupamento|bonificacao, mode: comum|daytrade,
//         quantity, price, fees, irrf }]
// inicial: { posicoes: { ASSET: { qty, cost(centavos), asset_class } }, prejuizos: { comum, daytrade, fii } }
export function apurarRV(ops, { year, inicial = {} } = {}) {
  const R = rulesFor(year);
  if (!R) return { available: false, motivo: `Regras de ${year} não conferidas.` };
  const CL = R.rv.classes;
  const pos = {}; // asset → { qty, cost, cls }
  for (const [a, p] of Object.entries(inicial.posicoes || {})) pos[a.toUpperCase()] = { qty: Number(p.qty) || 0, cost: toCents(p.cost), cls: p.asset_class || 'acao' };
  const losses = { comum: toCents(inicial.prejuizos?.comum || 0), daytrade: toCents(inicial.prejuizos?.daytrade || 0), fii: toCents(inicial.prejuizos?.fii || 0) }; // em reais
  const irrfSaldo = { comum: 0, daytrade: 0, fii: 0 };
  let darfAcumulado = 0;
  const alerts = [];
  const sorted = [...(ops || [])].filter((o) => String(o.date || '').startsWith(String(year)) || String(o.date || '') < `${year}-01-01`)
    .sort((a, b) => String(a.date).localeCompare(String(b.date)) || (a.op === 'compra' ? -1 : 1));

  // separa day-trade: compra e venda do mesmo ativo no mesmo dia marcadas como daytrade
  const months = {};
  const M = (mk) => (months[mk] = months[mk] || { mk, classes: {}, irrf: { comum: 0, daytrade: 0, fii: 0 } });
  const K = (m, cls) => (m.classes[cls] = m.classes[cls] || { vendas: 0, ganho: 0, perda: 0 });

  const dtGroups = {};
  for (const o of sorted) {
    const asset = String(o.asset || '').toUpperCase().trim();
    if (!asset) continue;
    const cls = CL[o.asset_class] ? o.asset_class : 'acao';
    const qty = Number(o.quantity) || 0;
    const price = toCents(o.price); const fees = clamp0(toCents(o.fees)); const irrf = clamp0(toCents(o.irrf)); // operações guardam valores em reais
    const mk = String(o.date).slice(0, 7);
    const inYear = mk.startsWith(String(year));
    if (o.mode === 'daytrade' && (o.op === 'compra' || o.op === 'venda')) {
      const k = `${o.date}|${asset}`;
      const g = (dtGroups[k] = dtGroups[k] || { mk, asset, buyQ: 0, buyV: 0, sellQ: 0, sellV: 0, fees: 0, irrf: 0, inYear });
      if (o.op === 'compra') { g.buyQ += qty; g.buyV += roundHalfUp(qty * price); } else { g.sellQ += qty; g.sellV += roundHalfUp(qty * price); }
      g.fees += fees; g.irrf += irrf;
      continue;
    }
    const p = (pos[asset] = pos[asset] || { qty: 0, cost: 0, cls });
    if (o.op === 'compra') { p.qty += qty; p.cost += roundHalfUp(qty * price) + fees; p.cls = cls; }
    else if (o.op === 'desdobramento' || o.op === 'grupamento') { const f = Number(o.factor || o.quantity) || 1; p.qty = p.qty * f; }
    else if (o.op === 'bonificacao') { p.qty += qty; p.cost += roundHalfUp(qty * price); }
    else if (o.op === 'venda') {
      if (p.qty <= 0 || qty > p.qty + 1e-9) alerts.push({ tipo: 'sem_custo', asset, date: o.date, texto: `Venda de ${asset} em ${o.date} sem posição/custo suficiente — informe a posição inicial.` });
      const avg = p.qty > 0 ? p.cost / p.qty : 0;
      const custo = roundHalfUp(avg * Math.min(qty, Math.max(p.qty, 0)));
      const receita = roundHalfUp(qty * price) - fees;
      const res = receita - custo;
      p.qty = Math.max(0, p.qty - qty); p.cost = p.qty > 0 ? p.cost - custo : 0;
      if (inYear) {
        const m = M(mk); const k = K(m, p.cls || cls);
        k.vendas += roundHalfUp(qty * price);
        if (res >= 0) k.ganho += res; else k.perda += -res;
        const grp = CL[p.cls || cls].grupo;
        if (m.irrf[grp] != null) m.irrf[grp] += irrf;
      }
    }
  }
  for (const g of Object.values(dtGroups)) {
    if (!g.inYear) continue;
    const q = Math.min(g.buyQ, g.sellQ);
    if (q <= 0) { alerts.push({ tipo: 'daytrade_incompleto', asset: g.asset, texto: `Day-trade de ${g.asset} sem compra e venda no mesmo dia.` }); continue; }
    const res = roundHalfUp((g.sellV / g.sellQ) * q - (g.buyV / g.buyQ) * q) - g.fees;
    const m = M(g.mk); const k = K(m, 'daytrade');
    k.vendas += roundHalfUp((g.sellV / g.sellQ) * q);
    if (res >= 0) k.ganho += res; else k.perda += -res;
    m.irrf.daytrade += g.irrf;
  }

  const out = [];
  const allMonths = Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, '0')}`);
  for (const mk of allMonths) {
    const m = months[mk] || { mk, classes: {}, irrf: { comum: 0, daytrade: 0, fii: 0 } };
    const g = (k) => m.classes[k] || { vendas: 0, ganho: 0, perda: 0 };
    const acao = g('acao');
    const acaoIsenta = acao.vendas > 0 && acao.vendas <= CL.acao.isencaoVendasMes;
    const grupos = {};
    // grupo comum: ações + ETFs + BDRs compensam entre si
    const comumGanho = (acaoIsenta ? 0 : acao.ganho) + g('etf').ganho + g('bdr').ganho;
    const comumPerda = acao.perda + g('etf').perda + g('bdr').perda;
    const defs = [['comum', comumGanho, comumPerda, 15], ['daytrade', g('daytrade').ganho, g('daytrade').perda, CL.daytrade.aliq], ['fii', g('fii').ganho, g('fii').perda, CL.fii.aliq]];
    let impostoMes = 0;
    for (const [grp, ganho, perda, aliq] of defs) {
      const liquido = ganho - perda;
      const prejAntes = losses[grp];
      let base = 0, compensado = 0;
      if (liquido > 0) { compensado = Math.min(liquido, prejAntes); base = liquido - compensado; losses[grp] = prejAntes - compensado; }
      else losses[grp] = prejAntes + -liquido;
      const bruto = pctOf(base, aliq);
      const irrfDisp = irrfSaldo[grp] + (m.irrf[grp] || 0);
      const irrfUsado = Math.min(irrfDisp, bruto);
      irrfSaldo[grp] = irrfDisp - irrfUsado;
      const imposto = bruto - irrfUsado;
      impostoMes += imposto;
      grupos[grp] = { ganho, perda, liquido, prejuizoAnterior: prejAntes, compensado, base, aliq, impostoBruto: bruto, irrf: irrfUsado, imposto, prejuizoAcumulado: losses[grp] };
    }
    // cripto (ganho de capital, sem compensação)
    const cr = g('cripto');
    const criptoIsento = cr.vendas <= CL.cripto.isencaoVendasMes;
    let criptoImposto = 0;
    if (!criptoIsento && cr.ganho > 0) {
      let rest = cr.ganho, prev = 0;
      for (const f of R.rv.ganhoCapital) { const fatia = Math.min(rest, f.ate - prev); if (fatia <= 0) break; criptoImposto += pctOf(fatia, f.aliq); rest -= fatia; prev = f.ate; }
    }
    const darfRv = impostoMes + darfAcumulado;
    let darfPagar = 0;
    if (darfRv >= R.rv.darfMinimo) { darfPagar = darfRv; darfAcumulado = 0; } else darfAcumulado = darfRv;
    out.push({
      mk, classes: m.classes, acaoVendas: acao.vendas, acaoIsenta, grupos,
      cripto: { vendas: cr.vendas, ganho: cr.ganho, perda: cr.perda, isento: criptoIsento, imposto: criptoImposto, darf: criptoImposto > 0 ? { codigo: R.rv.darf.ganhoCapital, vencimento: ultimoDiaUtil(nextMonth(mk)) } : null },
      imposto: impostoMes, darfAcumuladoAbaixoMinimo: darfAcumulado, darfPagar,
      darf: darfPagar > 0 ? { codigo: R.rv.darf.rv, valor: darfPagar, vencimento: ultimoDiaUtil(nextMonth(mk)) } : null,
      vendasTotal: Object.values(m.classes).reduce((s, k) => s + k.vendas, 0),
    });
  }
  const posicoes = Object.entries(pos).filter(([, p]) => p.qty > 0).map(([asset, p]) => ({ asset, qty: p.qty, cost: p.cost, avg: p.qty ? roundHalfUp(p.cost / p.qty) : 0, cls: p.cls }));
  return { available: true, year: Number(year), meses: out, prejuizos: { ...losses }, posicoes, alerts, fonte: R.rv.fonte, observacao: R.rv.observacao, versao: R.versao };
}
