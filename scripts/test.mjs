// Testes unitarios do motor de analise (rodam sem DB/DOM)
import { evaluateModel, healthScore, detectSubscriptions, computeAlerts, lastMonths, monthlySeries } from '../src/lib/analytics.js';
import { buildCategoryIndex, predictCategory } from '../src/lib/categoryPredictor.js';
import { calcInss, calcIrrf, estimateConsumo, mensalizar, buildTaxRecords, aggregate, buildTaxAnalysis } from '../src/lib/taxBurden.js';

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; } else { fail++; console.error('  FAIL:', m); } };

// 1. regressao/metricas
const ev = evaluateModel([1800, 1950, 2100, 2300, 2200, 2600]);
ok(ev.r2 > 0.5, 'R2 > 0.5 em serie crescente');
ok(ev.cvMae >= 0 && isFinite(ev.cvMae), 'CV-MAE finito');
ok(ev.folds === 6, 'LOO com 6 folds');

// 2. health score
const now = new Date(); const tx = [];
for (let i = 5; i >= 0; i--) { const d = new Date(now.getFullYear(), now.getMonth() - i, 5).toISOString().slice(0, 10);
  tx.push({ date: d, amount: 4000, type: 'income', status: 'completed', category_id: 'c2' });
  tx.push({ date: d, amount: 2500, type: 'expense', status: 'completed', category_id: 'c1', description: 'Mercado' }); }
const h = healthScore({ transactions: tx, months: lastMonths(6), totalBalance: 8000, categories: [{ type: 'expense' }], cards: [] });
ok(h.score >= 0 && h.score <= 100, 'score entre 0 e 100');
ok(h.pillars.length === 5, '5 pilares');

// 3. predictor
const idx = buildCategoryIndex(tx);
ok(predictCategory('compra mercado', idx) === 'c1', 'preditor acerta categoria');

// 4. subscriptions
const subTx = []; for (let i = 0; i < 4; i++) { const d = new Date(now.getFullYear(), now.getMonth() - i, 10).toISOString().slice(0, 10); subTx.push({ type: 'expense', description: 'Netflix', amount: 39.9, date: d }); }
ok(detectSubscriptions(subTx, []).some((s) => s.name === 'Netflix'), 'detecta assinatura recorrente');

// 5. alertas
const al = computeAlerts({ transactions: [{ id: 'x', type: 'expense', amount: 100, date: '2020-01-01', status: 'pending' }], accounts: [{ id: 'a', name: 'C', current_balance: -10 }], categories: [], invoices: [], subscriptions: [], catMap: {} });
ok(al.length >= 2, 'gera alertas (vencido + saldo negativo)');

// ===========================================================================
// 6. Motor de carga tributaria (Minha Carga Tributaria)
// ===========================================================================
const approx = (a, b, tol = 0.02) => Math.abs(a - b) <= tol;

// 6.1 INSS progressivo — salario dentro da 3a faixa
const inss3000 = calcInss(3000, 2025);
// 1518*0.075 + (2793.88-1518)*0.09 + (3000-2793.88)*0.12
const inssEsperado = 1518 * 0.075 + (2793.88 - 1518) * 0.09 + (3000 - 2793.88) * 0.12;
ok(approx(inss3000.valor, Math.round(inssEsperado * 100) / 100), 'INSS progressivo de R$3000');
ok(inss3000.valor > 0 && inss3000.aliquotaEfetiva > 0, 'INSS tem aliquota efetiva > 0');

// 6.2 INSS teto — acima do teto usa contribuicao maxima
const inssAlto = calcInss(50000, 2025);
const teto = 1518 * 0.075 + (2793.88 - 1518) * 0.09 + (4190.83 - 2793.88) * 0.12 + (8157.41 - 4190.83) * 0.14;
ok(approx(inssAlto.valor, Math.round(teto * 100) / 100), 'INSS respeita o teto');

// 6.3 Valor de fronteira de faixa (exatamente no limite 1518)
const inssLimite = calcInss(1518, 2025);
ok(approx(inssLimite.valor, Math.round(1518 * 0.075 * 100) / 100), 'INSS no limite da 1a faixa');

// 6.4 IRRF isento (base baixa) -> R$ 0,00 mas categoria existe
const irrfIsento = calcIrrf({ bruto: 2000, inss: 150, dependentes: 0, deducoes: 0 });
ok(irrfIsento.valor === 0, 'IRRF isento retorna 0');

// 6.5 IRRF positivo (salario alto)
const irrfAlto = calcIrrf({ bruto: 8000, inss: 900, dependentes: 0, deducoes: 0 });
ok(irrfAlto.valor > 0, 'IRRF positivo em salario alto');
ok(calcIrrf({ bruto: 5000, inss: 0, competencia: '2026-03' }).valor === 0, 'IRRF 2026: até R$ 5 mil zera pela Lei 15.270/2025');
ok(calcIrrf({ bruto: 5000, inss: 0, competencia: '2025-06' }).valor > 0, 'IRRF 2025: R$ 5 mil ainda tributado');

// 6.6 Consumo estimado — soma dos buckets = total
const consumo = estimateConsumo([
  { valor: 1000, descricao: 'Supermercado Extra' },
  { valor: 200, descricao: 'Posto gasolina' },
  { valor: 100, descricao: 'Farmacia Drogasil' },
]);
const somaBuckets = consumo.itens.reduce((s, it) => s + it.tributo, 0);
ok(approx(Math.round(somaBuckets * 100) / 100, consumo.total), 'consumo: soma dos buckets = total');
ok(consumo.total > 0, 'consumo estima tributo > 0');

// 6.7 Mensalizacao IPVA/IPTU
ok(approx(mensalizar(1200), 100), 'mensalizacao 1200/12 = 100');
ok(mensalizar(0) === 0, 'mensalizacao de 0 = 0');

// 6.8 buildTaxRecords + aggregate: soma componentes = total, percentual = total/renda*100
const recs = buildTaxRecords({
  ano: 2025, mes: 6, salarioBruto: 4200, inssConfirmado: 392.60, irrfConfirmado: 0,
  gastos: [{ valor: 800, descricao: 'Mercado' }, { valor: 150, descricao: 'Uber' }],
  ipvaAnual: 1200, iptuAnual: 600,
});
const ag = aggregate(recs, 4200);
const somaComp = ag.componentes.reduce((s, c) => s + c.amount, 0);
ok(approx(Math.round(somaComp * 100) / 100, ag.totalCarga), 'agregado: soma componentes = totalCarga');
ok(approx(ag.percentualCarga, Math.round((ag.totalCarga / 4200) * 100 * 100) / 100), 'percentual = total/renda*100');
ok(approx(ag.diasEquivalentes, Math.round((365 * ag.percentualCarga / 100) * 100) / 100), 'dias equivalentes = 365*pct/100');

// 6.9 Classificacao confirmado vs estimado vs manual
const inssRec = recs.find((r) => r.key === 'inss');
ok(inssRec.status === 'confirmed', 'INSS informado do holerite = confirmed');
const consumoRec = recs.find((r) => r.key === 'consumo');
ok(consumoRec.status === 'estimated', 'consumo = estimated (nunca recolhido)');
const ipvaRec = recs.find((r) => r.key === 'ipva');
ok(ipvaRec.status === 'manual' && approx(ipvaRec.amount, 100), 'IPVA manual mensalizado = 100');

// 6.10 Sem salario -> INSS/IRRF indisponiveis (nao inventa)
const recsVazio = buildTaxRecords({ ano: 2025, mes: 6, salarioBruto: 0, gastos: [] });
ok(recsVazio.find((r) => r.key === 'inss').available === false, 'sem salario: INSS indisponivel');
ok(aggregate(recsVazio, 0).totalCarga === 0, 'sem dados: carga total = 0 (nao inventa)');

// 6.11 Analise inteligente do mes
const recsA = buildTaxRecords({
  ano: 2025, mes: 9, salarioBruto: 4200, inssConfirmado: 392.60, irrfConfirmado: 0,
  gastos: [{ valor: 900, descricao: 'Supermercado' }, { valor: 300, descricao: 'Posto gasolina' }],
});
const agA = aggregate(recsA, 4200);
const gastoTotalA = 900 + 300;
const an = buildTaxAnalysis({ mesLabel: 'Setembro 2025', rendaBruta: 4200, gastoTotal: gastoTotalA, records: recsA, resumo: agA, prevTotalCarga: agA.totalCarga * 0.8 });
ok(typeof an.narrativa === 'string' && an.narrativa.includes('Setembro 2025'), 'analise: narrativa cita o mes');
ok(approx(an.impostoTotal, agA.totalCarga), 'analise: imposto total = carga agregada');
ok(an.impostoSalario > 0 && an.impostoConsumo > 0, 'analise: separa salario e consumo');
ok(an.narrativa.includes('mais que no mês anterior'), 'analise: compara com mes anterior (subiu)');
ok(an.top.length > 0, 'analise: lista onde o imposto mais pesa');
// sem dados -> nao inventa
const anVazio = buildTaxAnalysis({ mesLabel: 'X', rendaBruta: 0, gastoTotal: 0, records: buildTaxRecords({ ano: 2025, mes: 9, salarioBruto: 0, gastos: [] }), resumo: aggregate(buildTaxRecords({ ano: 2025, mes: 9, salarioBruto: 0, gastos: [] }), 0) });
ok(anVazio.impostoTotal === 0, 'analise: sem dados = imposto 0');

// ===========================================================================
// 7. Motor do IRPF (regras oficiais 2025/2026 — gov.br)
// ===========================================================================
{
  const { calcAnual, calcCarneLeao, apurarRV, ultimoDiaUtil, reducao } = await import('../src/lib/irpf/engine.js');
  const { toCents } = await import('../src/lib/irpf/money.js');
  ok(toCents('1.234,56') === 123456 && toCents(0.1 + 0.2) === 30 && toCents('R$ 10,05') === 1005, 'money: conversão para centavos');
  const a60 = calcAnual({ tributaveis: 6000000 }, 2026);
  ok(a60.simplificado.base === 4800000 && a60.simplificado.impostoTabela === 269415 && a60.simplificado.devido === 0, 'anual 2026: R$ 60 mil zera pela redução');
  const a70 = calcAnual({ tributaveis: 7000000 }, 2026);
  ok(a70.simplificado.reducao === 173948 && a70.simplificado.devido === 275586, 'anual 2026: R$ 70 mil com redução linear');
  const a100 = calcAnual({ tributaveis: 10000000, irrf: 1200000 }, 2026);
  ok(a100.simplificado.abatimento === 1764000 && a100.simplificado.devido === 1174434 && a100.simplificado.reducao === 0, 'anual 2026: teto do simplificado e sem redução acima de R$ 88,2 mil');
  ok(a100.simplificado.saldo === 1174434 - 1200000, 'anual 2026: saldo negativo = restituição');
  const b100 = calcAnual({ tributaveis: 10000000 }, 2025);
  ok(b100.simplificado.devido === 1203878, 'anual 2025: tabela do exercício 2026');
  const eq = calcAnual({ tributaveis: 2000000 }, 2026);
  ok(eq.melhor === 'equivalente' && eq.escolhido.devido === 0, 'anual: resultados iguais = equivalente');
  const comp = calcAnual({ tributaveis: 10000000, previdenciaOficial: 1000000, saude: 1500000, educacao: 900000, dependentes: 1 }, 2026);
  ok(comp.deducoes.educacao === 356150 * 2 && comp.melhor === 'completo', 'anual: limite de educação por pessoa e completo melhor');
  ok(calcAnual({ tributaveis: 1 }, 2031).available === false, 'anual: ano sem regra não calcula');
  ok(reducao(500000, 46627, { zeraAte: 500000, maxZera: 31289, faixaAte: 735000, constante: 97862, fator: 0.133145 }) === 31289, 'redução mensal limitada a R$ 312,89');
  const cl5 = calcCarneLeao({ rendimentos: 500000 }, '2026-03');
  ok(cl5.escolhido.devido === 0 && cl5.escolhido.modelo === 'simplificado', 'carnê-leão 2026: R$ 5 mil zera com desconto simplificado');
  const cl6 = calcCarneLeao({ rendimentos: 600000 }, '2026-03');
  ok(cl6.simplificado.reducao === 17975 && cl6.escolhido.devido === 39454 && cl6.legal.devido === 56152, 'carnê-leão 2026: R$ 6 mil com redução linear');
  ok(cl6.darf.codigo === '0190' && cl6.darf.vencimento === '2026-04-30', 'carnê-leão: DARF 0190 no último dia útil do mês seguinte');
  const clLc = calcCarneLeao({ rendimentos: 300000, livroCaixa: 500000 }, '2026-02');
  ok(clLc.livroCaixaSaldoProximo === 200000 && clLc.legal.base === 0, 'carnê-leão: excedente do livro-caixa vai para o mês seguinte');
  ok(calcCarneLeao({ rendimentos: 300000 }, '2025-02').lei === 'Lei nº 14.848/2024', 'carnê-leão: tabela por vigência (jan–abr/2025)');
  ok(ultimoDiaUtil('2026-05') === '2026-05-29' && ultimoDiaUtil('2026-04') === '2026-04-30', 'datas: último dia útil');
  const ops = [
    { date: '2026-01-05', asset: 'PETR4', asset_class: 'acao', op: 'compra', quantity: 100, price: 30 },
    { date: '2026-02-10', asset: 'PETR4', asset_class: 'acao', op: 'venda', quantity: 100, price: 35 },
    { date: '2026-03-02', asset: 'HGLG11', asset_class: 'fii', op: 'compra', quantity: 10, price: 160 },
    { date: '2026-03-20', asset: 'HGLG11', asset_class: 'fii', op: 'venda', quantity: 10, price: 150 },
    { date: '2026-04-02', asset: 'HGLG11', asset_class: 'fii', op: 'compra', quantity: 10, price: 150 },
    { date: '2026-04-22', asset: 'HGLG11', asset_class: 'fii', op: 'venda', quantity: 10, price: 170 },
    { date: '2026-05-04', asset: 'BOVA11', asset_class: 'etf', op: 'compra', quantity: 10, price: 100 },
    { date: '2026-05-20', asset: 'BOVA11', asset_class: 'etf', op: 'venda', quantity: 10, price: 110 },
    { date: '2026-06-10', asset: 'VALE3', asset_class: 'acao', op: 'compra', mode: 'daytrade', quantity: 100, price: 10 },
    { date: '2026-06-10', asset: 'VALE3', asset_class: 'acao', op: 'venda', mode: 'daytrade', quantity: 100, price: 10.3 },
    { date: '2026-08-03', asset: 'ITSA4', asset_class: 'acao', op: 'venda', quantity: 10, price: 10 },
  ];
  const rv = apurarRV(ops, { year: 2026 });
  const m = (k) => rv.meses.find((x) => x.mk === k);
  ok(m('2026-02').acaoIsenta && m('2026-02').imposto === 0, 'RV: ações com vendas ≤ R$ 20 mil isentas');
  ok(m('2026-03').grupos.fii.prejuizoAcumulado === 10000, 'RV: prejuízo de FII acumulado');
  ok(m('2026-04').grupos.fii.compensado === 10000 && m('2026-04').darfPagar === 2000, 'RV: compensação dentro de FII e DARF 6015');
  ok(m('2026-05').grupos.comum.imposto === 1500 && !m('2026-05').acaoIsenta, 'RV: ETF sem isenção, 15%');
  ok(m('2026-06').grupos.daytrade.imposto === 600 && m('2026-06').darfPagar === 0 && m('2026-06').darfAcumuladoAbaixoMinimo === 600, 'RV: day-trade 20% e DARF < R$ 10 acumulado');
  ok(rv.alerts.some((a) => a.tipo === 'sem_custo' && a.asset === 'ITSA4'), 'RV: alerta de venda sem custo de aquisição');
  ok(rv.prejuizos.fii === 0, 'RV: prejuízo de FII consumido');
  const cr = apurarRV([{ date: '2026-09-01', asset: 'BTC', asset_class: 'cripto', op: 'compra', quantity: 1, price: 30000 }, { date: '2026-09-15', asset: 'BTC', asset_class: 'cripto', op: 'venda', quantity: 1, price: 40000 }], { year: 2026 });
  ok(cr.meses[8].cripto.isento === false && cr.meses[8].cripto.imposto === 150000, 'RV: cripto acima de R$ 35 mil, 15% sobre o ganho');
}

// ===========================================================================
// 8. Pipeline de documentos fiscais (regras locais, conferência e conciliação)
// ===========================================================================
{
  const P = await import('../src/lib/irpf/docPipeline.js');
  const informe = `MINISTÉRIO DA FAZENDA\nComprovante de Rendimentos Pagos e de Imposto sobre a Renda Retido na Fonte\nAno-calendário: 2026\n1. Fonte Pagadora Pessoa Jurídica\nCNPJ 12.345.678/0001-90 ACME TECNOLOGIA LTDA\n3. Rendimentos Tributáveis, Deduções e Imposto sobre a Renda Retido na Fonte\n1. Total dos rendimentos (inclusive férias) 98.400,00\n2. Contribuição previdenciária oficial 10.906,32\n5. Imposto sobre a renda retido na fonte 12.345,67\n5. Rendimentos sujeitos à tributação exclusiva\n1. Décimo terceiro salário 8.200,00\n2. Imposto sobre a renda retido na fonte sobre 13º salário 1.187,30`;
  const cls = P.classify(informe, 'informe.pdf');
  ok(cls.docType === 'informe_empregador', 'docs: classifica informe do empregador');
  const loc = P.localExtract('informe_empregador', informe);
  ok(loc.fields.fonte_doc === '12345678000190' && loc.fields.ano === 2026, 'docs: extrai CNPJ e ano');
  ok(loc.fields.rendimentos_tributaveis === 98400 && loc.fields.previdencia_oficial === 10906.32, 'docs: extrai rendimentos e INSS por rótulo');
  const ai = { fields: { rendimentos_tributaveis: 98400, irrf: 99999.99 }, confidence: { irrf: 0.95 } };
  const merged = P.mergeExtractions('informe_empregador', { ...loc, fields: { ...loc.fields, irrf: undefined }, confidence: { ...loc.confidence, irrf: 0 } }, ai, informe);
  ok(merged.confidence.rendimentos_tributaveis >= 0.9, 'docs: valor encontrado no texto = confiança alta');
  ok(merged.confidence.irrf < 0.6, 'docs: valor da IA que não aparece no documento exige revisão');
  const csv = 'Data do Negócio;Tipo de Movimentação;Mercado;Instituição;Código de Negociação;Quantidade;Preço;Valor\n10/03/2026;Compra;Mercado à Vista;CORRETORA X;PETR4;100;R$ 30,50;R$ 3.050,00\n15/04/2026;Venda;Mercado à Vista;CORRETORA X;PETR4F;10;31,00;310,00';
  const ops = P.parseOpsCsv(csv);
  ok(ops.length === 2 && ops[0].op === 'compra' && ops[0].price === 30.5 && ops[1].asset === 'PETR4' && ops[1].op === 'venda', 'docs: lê CSV de negociações da B3');
  ok(P.guessClass('HGLG11') === 'fii' && P.guessClass('BOVA11') === 'etf' && P.guessClass('AAPL34') === 'bdr' && P.guessClass('BTC') === 'cripto', 'docs: sugere classe do ativo');
  const recs = P.recordsFromDocument('informe_empregador', loc.fields, [], { year: 2026, documentId: 'd1' });
  ok(recs.incomes.length === 1 && recs.incomes[0].category === 'pj' && recs.incomes[0].document_id === 'd1', 'docs: informe vira fonte pagadora vinculada ao documento');
  const rec = P.reconcileEmployer({ fonte_doc: '12345678000190', fonte_nome: 'ACME TECNOLOGIA LTDA', rendimentos_tributaveis: 98400 }, { year: 2026, payslips: [{ company: 'Acme', company_cnpj: '12.345.678/0001-90', competence: '2026-01', gross: 8200, net: 6000 }], transactions: [{ type: 'income', date: '2026-01-05', description: 'Salario ACME', amount: 6000, id: 't1' }] });
  ok(rec.registrado === 8200 && rec.diferenca === 90200 && rec.nHolerites === 1, 'docs: conciliação usa holerites (bruto) antes dos lançamentos (líquido)');
  const nota = P.recordsFromDocument('nota_corretagem', { corretora: 'X', data_pregao: '2026-05-04', taxas_total: 10, irrf: 0.5 }, [{ ativo: 'PETR4', cv: 'C', quantidade: 100, preco: 30 }, { ativo: 'VALE3', cv: 'V', quantidade: 100, preco: 10 }], { year: 2026, documentId: 'n1' });
  ok(nota.ops.length === 2 && nota.ops[0].fees === 7.5 && nota.ops[1].irrf === 0.13, 'docs: custos e IRRF da nota rateados por volume');
}

// 9. Base limpa das análises (Inteligência/Score): não infla a renda
{
  const { analysisTransactions, monthTotals } = await import('../src/lib/analytics.js');
  const mk = new Date().toISOString().slice(0, 7); const d = `${mk}-01`;
  const { tx: t, skipped } = analysisTransactions([
    { type: 'income', amount: 5000, date: d, description: 'Salário' }, { type: 'income', amount: 2000, date: d, description: 'Resgate CDB' },
    { type: 'income', amount: 300, date: d, description: 'Estorno compra' }, { type: 'income', amount: 5000, date: '2099-01-01', description: 'Salário' },
    { type: 'transfer', amount: 1000, date: d }, { type: 'expense', amount: 1500, date: d, description: 'Pagamento fatura', category_id: 'cc' },
    { type: 'expense', amount: 800, date: d, description: 'Aluguel' },
  ], [{ id: 1, amount: 1500, date: d, competence_month: mk }], [{ id: 'cc', name: 'Cartão de Crédito' }]);
  const m = monthTotals(t, mk);
  ok(m.inc === 5000, 'análise: resgate, estorno, transferência e futuro não viram renda');
  ok(m.exp === 2000, 'análise: fatura não duplica as compras do cartão e estorno abate gasto');
  ok(skipped.futuros === 1 && skipped.faturas === 1, 'análise: informa o que foi desconsiderado');
}

console.log(`\n${pass} passaram, ${fail} falharam`);
process.exit(fail ? 1 : 0);
