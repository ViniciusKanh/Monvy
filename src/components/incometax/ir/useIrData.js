import { useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ir, Transaction, Account, Category, Investment, Debt, Payslip, AppSettings, FiscalNote } from '../../../api/entities.js';
import { calcAnual, calcCarneLeao, apurarRV } from '../../../lib/irpf/engine.js';
import { toCents, fromCents } from '../../../lib/irpf/money.js';
import { rulesFor } from '../../../lib/irpf/rules.js';

export const DED_KINDS = {
  saude: { l: 'Saúde', color: '#34d399' }, educacao: { l: 'Educação', color: '#a78bfa' }, previdencia_oficial: { l: 'Previdência oficial', color: '#38bdf8' },
  pgbl: { l: 'Previdência privada (PGBL)', color: '#22d3ee' }, pensao: { l: 'Pensão alimentícia', color: '#f472b6' }, livro_caixa: { l: 'Livro-caixa', color: '#fbbf24' }, outras: { l: 'Outras deduções', color: '#94a3b8' },
};
export const DED_STATUS = { identificada: 'Identificada', potencial: 'Potencialmente dedutível', validada: 'Validada', rejeitada: 'Rejeitada' };
export const INC_CATS = {
  pj: { l: 'Tributáveis de pessoa jurídica', tax: 'tributavel', color: '#34d399' },
  exterior: { l: 'Recebidos do exterior', tax: 'tributavel', color: '#38bdf8' },
  isento: { l: 'Isentos e não tributáveis', tax: 'isento', color: '#a78bfa' },
  exclusivo: { l: 'Tributação exclusiva/definitiva', tax: 'exclusivo', color: '#fbbf24' },
  pendente: { l: 'Pendentes de classificação', tax: 'pendente', color: '#94a3b8' },
};
const DEDUCTIBLE_RE = { saude: /sa[uú]de|m[eé]dic|hospital|odonto|dentist|psic[oó]log|fisioter|laborat|exame/i, educacao: /educa|escola|faculdade|col[eé]gio|universidade|mensalidade escolar/i, pgbl: /pgbl/i };
const n = (v) => Number(v) || 0;
const inYear = (d, y) => String(d || '').startsWith(String(y));

export function useIrData(year) {
  const qc = useQueryClient();
  const q = (key, fn, opts) => useQuery({ queryKey: key, queryFn: fn, ...opts }); // eslint-disable-line react-hooks/rules-of-hooks
  const y = Number(year);
  const yearQ = q(['ir', 'year', y], () => Ir.Year.list({ year: y }));
  const docsQ = q(['ir', 'docs', y], () => Ir.Document.list({ year: y }));
  const incQ = q(['ir', 'income', y], () => Ir.Income.list({ year: y }));
  const dedQ = q(['ir', 'ded', y], () => Ir.Deduction.list({ year: y }));
  const depQ = q(['ir', 'dep', y], () => Ir.Dependent.list({ year: y }));
  const assetQ = q(['ir', 'asset', y], () => Ir.Asset.list({ year: y }));
  const liabQ = q(['ir', 'liab', y], () => Ir.Liability.list({ year: y }));
  const monQ = q(['ir', 'monthly', y], () => Ir.Monthly.list({ year: y }));
  const entQ = q(['ir', 'entries', y], () => Ir.IncomeEntry.list({ year: y }));
  const cashQ = q(['ir', 'cash', y], () => Ir.Cashbook.list({ year: y }));
  const opsQ = q(['ir', 'ops'], () => Ir.MarketOp.list());
  const payQ = q(['ir', 'pay', y], () => Ir.Payment.list({ year: y }));
  const txQ = q(['transactions'], () => Transaction.list());
  const accQ = q(['accounts'], () => Account.list());
  const catQ = q(['categories'], () => Category.list());
  const invQ = q(['investments'], () => Investment.list());
  const debtQ = q(['debts'], () => Debt.list());
  const slipQ = q(['payslips'], () => Payslip.list());
  const setQ = q(['appsettings'], () => AppSettings.list());
  const notesQ = q(['fiscal-notes'], () => FiscalNote.list());

  const loading = [yearQ, docsQ, incQ, dedQ, assetQ, liabQ].some((x) => x.isLoading);
  const profile = yearQ.data?.[0] || null;
  const pdata = profile?.data || {};
  const rules = rulesFor(y);

  const d = useMemo(() => {
    const docs = docsQ.data || []; const incomes = incQ.data || []; const deds = dedQ.data || []; const deps = depQ.data || [];
    const assets = assetQ.data || []; const liabs = liabQ.data || []; const monthly = monQ.data || []; const entries = entQ.data || [];
    const cash = cashQ.data || []; const ops = opsQ.data || []; const pays = payQ.data || [];
    const tx = txQ.data || []; const cats = catQ.data || []; const catMap = Object.fromEntries(cats.map((c) => [c.id, c]));
    const slips = (slipQ.data || []).filter((p) => inYear(p.competence, y));

    // --- rendimentos
    const byCat = {}; for (const k of Object.keys(INC_CATS)) byCat[k] = { gross: 0, irrf: 0, inss: 0, n: 0 };
    for (const i of incomes) { const k = byCat[i.category] ? i.category : 'pendente'; byCat[k].gross += n(i.gross); byCat[k].irrf += n(i.irrf); byCat[k].inss += n(i.inss); byCat[k].n++; }
    const thirteenth = incomes.reduce((s, i) => s + n(i.thirteenth), 0);
    const carneEntries = entries.reduce((s, e) => s + n(e.amount), 0);
    const tributaveis = byCat.pj.gross + byCat.exterior.gross + carneEntries;
    const irrf = byCat.pj.irrf + byCat.exterior.irrf;
    const prevOficial = byCat.pj.inss + byCat.exterior.inss;
    const isentos = byCat.isento.gross;
    const exclusivos = byCat.exclusivo.gross + thirteenth;
    // fontes pagadoras ainda sem rendimento (holerites/lançamentos) → sugestões, nunca somadas sozinhas
    const known = new Set(incomes.map((i) => String(i.payer_doc || '').replace(/\D/g, '') || String(i.payer_name || '').toLowerCase()));
    const slipGroups = {};
    for (const p of slips) {
      const k = String(p.company_cnpj || '').replace(/\D/g, '') || String(p.company || '').toLowerCase();
      const g = (slipGroups[k] = slipGroups[k] || { key: k, payer_name: p.company, payer_doc: String(p.company_cnpj || '').replace(/\D/g, ''), gross: 0, inss: 0, irrf: 0, thirteenth: 0, thirteenth_irrf: 0, n: 0 });
      if (p.kind === 'decimo_terceiro') { g.thirteenth += n(p.gross); g.thirteenth_irrf += n(p.irrf); } else { g.gross += n(p.gross); g.inss += n(p.inss); g.irrf += n(p.irrf); }
      if (p.kind === 'decimo_terceiro') g.inss += n(p.inss);
      g.n++;
    }
    const incomeSuggestions = Object.values(slipGroups).filter((g) => !known.has(g.key));
    const txIncome = tx.filter((t) => t.type === 'income' && inYear(t.date, y));
    const unclassifiedTx = txIncome.filter((t) => !/transf|estorno|resgate|empr[eé]stimo|reembolso/i.test(`${t.description} ${catMap[t.category_id]?.name || ''}`));
    const txIncomeTotal = unclassifiedTx.reduce((s, t) => s + n(t.amount), 0);

    // --- deduções
    const dedBy = {}; for (const k of Object.keys(DED_KINDS)) dedBy[k] = { validada: 0, potencial: 0, identificada: 0, rejeitada: 0, n: 0, semComprovante: 0 };
    for (const r of deds) { const k = dedBy[r.kind] ? r.kind : 'outras'; const st = dedBy[k][r.status] != null ? r.status : 'identificada'; dedBy[k][st] += n(r.amount); dedBy[k].n++; if (!r.has_receipt && st !== 'rejeitada') dedBy[k].semComprovante++; }
    const linkedTx = new Set(deds.map((r) => r.transaction_id).filter(Boolean));
    const dedSuggestions = [];
    for (const t of tx) {
      if (t.type !== 'expense' || !inYear(t.date, y) || linkedTx.has(t.id)) continue;
      const cat = catMap[t.category_id];
      let kind = cat?.ir_deductible && DED_KINDS[cat.ir_deductible] ? cat.ir_deductible : null;
      if (!kind) { const txt = `${cat?.name || ''} ${t.description || ''}`; kind = Object.keys(DEDUCTIBLE_RE).find((k) => DEDUCTIBLE_RE[k].test(txt)) || null; }
      if (kind) dedSuggestions.push({ transaction_id: t.id, kind, description: t.description || cat?.name || 'Despesa', date: String(t.date).slice(0, 10), amount: n(t.amount), has_receipt: !!t.receipt_url, by: cat?.ir_deductible ? 'categoria marcada' : 'palavra-chave' });
    }
    const dedValidadas = deds.filter((r) => r.status === 'validada');
    const sumDed = (k) => dedValidadas.filter((r) => r.kind === k).reduce((s, r) => s + n(r.amount), 0);
    const dedPotencial = deds.filter((r) => r.status === 'potencial' || r.status === 'identificada').reduce((s, r) => s + n(r.amount), 0);

    // --- bens / dívidas (sugestões a partir dos módulos existentes)
    const assetRefs = new Set(assets.map((a) => a.source_ref).filter(Boolean));
    const assetSuggestions = [
      ...(accQ.data || []).filter((a) => !assetRefs.has(`account:${a.id}`)).map((a) => ({ source_ref: `account:${a.id}`, group_code: '06', item_code: a.account_type === 'savings' ? '02' : '01', description: `${a.account_type === 'savings' ? 'Poupança' : 'Conta'} — ${a.name}`, institution: a.bank || a.name, hint: n(a.current_balance), hintLabel: 'saldo atual no Monvy (não é o valor fiscal em 31/12)' })),
      ...(invQ.data || []).filter((i) => !assetRefs.has(`investment:${i.id}`)).map((i) => ({ source_ref: `investment:${i.id}`, group_code: /a[cç][aã]o|stock/i.test(i.type) ? '03' : /fii|imobili/i.test(i.type) ? '07' : /cripto/i.test(i.type) ? '08' : '04', item_code: '01', description: `${i.name}${i.ticker ? ` (${i.ticker})` : ''}`, institution: i.institution || '', hint: n(i.invested_amount), hintLabel: 'valor aplicado (custo) no Monvy' })),
    ];
    const liabRefs = new Set(liabs.map((l) => l.source_ref).filter(Boolean));
    const liabSuggestions = (debtQ.data || []).filter((dd) => !liabRefs.has(`debt:${dd.id}`)).map((dd) => {
      const rest = n(dd.installment_amount) * Math.max(0, n(dd.installments) - n(dd.paid_installments));
      return { source_ref: `debt:${dd.id}`, creditor: dd.institution || dd.name, kind: dd.type, description: dd.name, hint: rest || n(dd.total_amount) };
    });
    const bensTotal = assets.reduce((s, a) => s + n(a.value_curr), 0);
    const dividasTotal = liabs.reduce((s, l) => s + n(l.value_curr), 0);

    // --- carnê-leão (competências)
    const clMonths = {};
    for (const e of entries) (clMonths[e.competence] = clMonths[e.competence] || { rend: 0, livro: 0, entries: [] }).rend += n(e.amount);
    for (const cbe of cash.filter((x) => x.eligible !== false)) (clMonths[cbe.competence] = clMonths[cbe.competence] || { rend: 0, livro: 0, entries: [] }).livro += n(cbe.amount);
    let livroSaldo = 0; const carne = [];
    for (let m = 1; m <= 12; m++) {
      const mk = `${y}-${String(m).padStart(2, '0')}`;
      const mon = monthly.find((x) => x.kind === 'carne_leao' && x.competence === mk);
      const info = clMonths[mk] || { rend: 0, livro: 0 };
      const md = mon?.data || {};
      const paid = pays.filter((p) => p.kind === 'carne_leao' && p.competence === mk).reduce((s, p) => s + n(p.paid_amount), 0);
      const r = calcCarneLeao({ rendimentos: toCents(info.rend), livroCaixa: toCents(info.livro), livroCaixaSaldoAnterior: livroSaldo, previdenciaOficial: toCents(md.inss), dependentes: md.dependentes ?? deps.filter((x) => x.kind !== 'alimentando').length, pensao: toCents(md.pensao), impostoPago: 0 }, mk);
      if (r.available) livroSaldo = r.livroCaixaSaldoProximo;
      carne.push({ mk, mon, info, r, paid, status: mon?.status || (info.rend > 0 ? 'em_preenchimento' : 'nao_iniciada') });
    }
    const carnePago = pays.filter((p) => p.kind === 'carne_leao').reduce((s, p) => s + n(p.paid_amount), 0);

    // --- renda variável
    const rv = apurarRV(ops, { year: y, inicial: pdata.rvInicial || {} });

    // --- estimativa anual (determinística)
    const est = pdata.estimate || {};
    const useMine = est.source !== 'manual';
    const dependentes = deps.filter((x) => x.kind !== 'alimentando').length;
    const educPorPessoa = (() => { const m = {}; for (const r of dedValidadas.filter((r) => r.kind === 'educacao')) { const k = (r.beneficiary || 'titular').toLowerCase(); m[k] = (m[k] || 0) + toCents(r.amount); } return Object.values(m); })();
    const anualIn = useMine ? {
      tributaveis: toCents(tributaveis), previdenciaOficial: toCents(prevOficial + sumDed('previdencia_oficial')), dependentes,
      saude: toCents(sumDed('saude')), educacaoPorPessoa: educPorPessoa, previdenciaPrivada: toCents(sumDed('pgbl')), pensao: toCents(sumDed('pensao')),
      livroCaixa: toCents(0), outras: toCents(sumDed('outras')), irrf: toCents(irrf), carneLeao: toCents(carnePago), outrosPagos: toCents(est.outrosPagos),
    } : {
      tributaveis: toCents(est.tributaveis), previdenciaOficial: toCents(est.previdenciaOficial), dependentes: Number(est.dependentes) || 0, saude: toCents(est.saude),
      educacao: toCents(est.educacao), previdenciaPrivada: toCents(est.previdenciaPrivada), pensao: toCents(est.pensao), livroCaixa: toCents(est.livroCaixa), outras: toCents(est.outras),
      irrf: toCents(est.irrf), carneLeao: toCents(est.carneLeao), outrosPagos: toCents(est.outrosPagos),
    };
    const anual = calcAnual(anualIn, y);

    // --- documentos / pendências / progresso
    const docPend = docs.filter((x) => ['revisao', 'inconsistente', 'erro', 'duplicado', 'extraido'].includes(x.status));
    const na = pdata.na || {};
    const hasEmployer = byCat.pj.n > 0 || slips.length > 0;
    const steps = [
      { key: 'informes', l: 'Informes importados e conferidos', applicable: hasEmployer || docs.length > 0, done: hasEmployer && incomes.filter((i) => i.category === 'pj').length > 0 && incomes.filter((i) => i.category === 'pj').every((i) => i.status === 'conferido') },
      { key: 'rendimentos', l: 'Rendimentos classificados', applicable: incomes.length > 0 || incomeSuggestions.length > 0, done: incomes.length > 0 && byCat.pendente.n === 0 && incomeSuggestions.length === 0 },
      { key: 'bens', l: 'Bens e direitos revisados', applicable: assets.length + assetSuggestions.length > 0, done: assets.length > 0 && assets.every((a) => a.status === 'conferido') && assetSuggestions.length === 0 },
      { key: 'dividas', l: 'Dívidas e ônus revisados', applicable: liabs.length + liabSuggestions.length > 0, done: liabs.every((l) => l.status === 'conferido') && liabSuggestions.length === 0 },
      { key: 'comprovantes', l: 'Comprovantes organizados', applicable: dedValidadas.length > 0, done: dedValidadas.length > 0 && dedValidadas.every((r) => r.has_receipt) },
      { key: 'deducoes', l: 'Deduções verificadas', applicable: deds.length + dedSuggestions.length > 0, done: deds.length > 0 && deds.every((r) => r.status === 'validada' || r.status === 'rejeitada') && dedSuggestions.length === 0 },
      { key: 'pendencias', l: 'Documentos sem pendência', applicable: docs.length > 0, done: docs.length > 0 && docPend.length === 0 },
      { key: 'revisao', l: 'Revisão final', applicable: true, done: !!pdata.revisaoFinal },
    ].map((s) => ({ ...s, na: !!na[s.key], counts: s.applicable && !na[s.key] }));
    const counted = steps.filter((s) => s.counts);
    const progress = counted.length ? Math.round((counted.filter((s) => s.done).length / counted.length) * 100) : 0;

    const pendencias = [];
    if (incomeSuggestions.length) pendencias.push({ key: 'inc-sug', sev: 'alta', title: `Registrar ${incomeSuggestions.length} fonte(s) pagadora(s) dos seus holerites`, sub: incomeSuggestions.map((g) => g.payer_name).join(', '), tab: 'org', section: 'rendimentos' });
    if (byCat.pendente.n) pendencias.push({ key: 'inc-pend', sev: 'media', title: `${byCat.pendente.n} rendimento(s) sem classificação`, sub: 'Classifique como tributável, isento ou exclusivo', tab: 'org', section: 'rendimentos' });
    const pjNaoConf = incomes.filter((i) => i.category === 'pj' && i.status !== 'conferido').length;
    if (pjNaoConf) pendencias.push({ key: 'inc-conf', sev: 'media', title: `Conferir ${pjNaoConf} informe(s) de rendimentos`, sub: 'Compare com o informe da empresa', tab: 'org', section: 'rendimentos' });
    if (docPend.length) pendencias.push({ key: 'docs', sev: 'alta', title: `${docPend.length} documento(s) aguardando revisão`, sub: docPend.slice(0, 3).map((x) => x.title || x.file_name).join(', '), tab: 'docs' });
    if (dedSuggestions.length) pendencias.push({ key: 'ded-sug', sev: 'media', title: `${dedSuggestions.length} despesa(s) possivelmente dedutíveis para revisar`, sub: 'Encontradas nos seus lançamentos', tab: 'org', section: 'deducoes' });
    const semComp = deds.filter((r) => r.status === 'validada' && !r.has_receipt).length;
    if (semComp) pendencias.push({ key: 'ded-comp', sev: 'alta', title: `${semComp} dedução(ões) validada(s) sem comprovante`, sub: 'Anexe o recibo ou nota', tab: 'docs' });
    if (assetSuggestions.length) pendencias.push({ key: 'bens', sev: 'baixa', title: `${assetSuggestions.length} conta(s)/investimento(s) ainda fora de Bens e direitos`, sub: 'Informe a situação em 31/12', tab: 'org', section: 'bens' });
    if (liabSuggestions.length) pendencias.push({ key: 'div', sev: 'baixa', title: `${liabSuggestions.length} dívida(s) para revisar`, sub: 'Dívidas até R$ 5.000 em 31/12 não precisam ser declaradas', tab: 'org', section: 'dividas' });
    for (const a of rv.alerts || []) pendencias.push({ key: `rv-${a.asset}-${a.date}`, sev: 'alta', title: a.texto, sub: 'Renda variável', tab: 'rv' });
    const darfAbertos = carne.filter((m) => m.r.available && m.r.escolhido.devido > 0 && m.paid <= 0 && m.mon?.status !== 'paga' && m.r.darf.vencimento < new Date().toISOString().slice(0, 10));
    for (const m of darfAbertos) pendencias.push({ key: `cl-${m.mk}`, sev: 'alta', title: `Carnê-Leão ${m.mk}: DARF sem pagamento registrado`, sub: `Venceu em ${m.r.darf.vencimento.split('-').reverse().join('/')}`, tab: 'cl' });
    if (!rules) pendencias.unshift({ key: 'rules', sev: 'alta', title: `Regras de ${y} ainda não conferidas em fonte oficial`, sub: 'Os cálculos ficam indisponíveis para este ano', tab: 'est' });

    return {
      docs, incomes, deds, deps, assets, liabs, monthly, entries, cash, ops, pays, slips, tx, cats, catMap, investments: invQ.data || [],
      byCat, tributaveis, irrf, prevOficial, isentos, exclusivos, thirteenth, carneEntries, incomeSuggestions, unclassifiedTx, txIncomeTotal,
      dedBy, dedSuggestions, dedValidadasTotal: dedValidadas.reduce((s, r) => s + n(r.amount), 0), dedPotencial,
      assetSuggestions, liabSuggestions, bensTotal, dividasTotal, bensAnterior: assets.reduce((s, a) => s + n(a.value_prev), 0),
      carne, carnePago, rv, anual, anualIn, dependentes, steps, progress, pendencias, docPend,
      notes: (notesQ.data || []).filter((x) => inYear(x.reference_month, y)),
      txPrevYear: tx.filter((t) => t.type === 'income' && inYear(t.date, y - 1)).reduce((s, t) => s + n(t.amount), 0),
    };
  }, [docsQ.data, incQ.data, dedQ.data, depQ.data, assetQ.data, liabQ.data, monQ.data, entQ.data, cashQ.data, opsQ.data, payQ.data, txQ.data, catQ.data, slipQ.data, accQ.data, invQ.data, debtQ.data, notesQ.data, pdata, y, rules]);

  const invalidate = (...keys) => { if (!keys.length) qc.invalidateQueries({ queryKey: ['ir'] }); else keys.forEach((k) => qc.invalidateQueries({ queryKey: ['ir', k] })); };
  const saveProfile = async (patch) => {
    const data = { ...pdata, ...patch };
    if (profile) await Ir.Year.update(profile.id, { data }); else await Ir.Year.create({ year: y, data });
    invalidate('year');
  };
  return { ...d, loading, profile, pdata, saveProfile, invalidate, rules, year: y, geminiKey: setQ.data?.[0]?.gemini_api_key, fromCents };
}
