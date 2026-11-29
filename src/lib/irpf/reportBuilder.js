// Relatório para o contador: dados consolidados → PDF (fundo branco), XLSX e pacote ZIP.
import { DOC_TYPES, maskDoc } from './docTypes.js';
import { buildXlsx } from './xlsxWriter.js';

const brl = (v) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(v) || 0);
const c2r = (c) => (Number(c) || 0) / 100;
const d = (s) => (s ? String(s).slice(0, 10).split('-').reverse().join('/') : '-');
const INC = { pj: 'Tributável PJ', exterior: 'Exterior', isento: 'Isento', exclusivo: 'Exclusivo/definitivo', pendente: 'Pendente' };
const DED = { saude: 'Saúde', educacao: 'Educação', previdencia_oficial: 'Previdência oficial', pgbl: 'Previdência privada (PGBL)', pensao: 'Pensão alimentícia', livro_caixa: 'Livro-caixa', outras: 'Outras' };

export function buildReportData(ir, user) {
  const a = ir.anual;
  return {
    user: { name: user?.full_name || user?.name || 'Contribuinte', email: user?.email || '' },
    year: ir.year, exercicio: ir.year + 1, geradoEm: new Date().toISOString(),
    regras: ir.rules ? { versao: ir.rules.versao, base: ir.rules.base, fonte: ir.rules.fonte, atualizadoEm: ir.rules.atualizadoEm } : null,
    resumo: { tributaveis: ir.tributaveis, isentos: ir.isentos, exclusivos: ir.exclusivos, irrf: ir.irrf, previdenciaOficial: ir.prevOficial, deducoes: ir.dedValidadasTotal, bens: ir.bensTotal, bensAnterior: ir.bensAnterior, dividas: ir.dividasTotal, carnePago: ir.carnePago, progresso: ir.progress },
    estimativa: a?.available ? { melhor: a.melhor, simplificado: a.simplificado, completo: a.completo, escolhido: a.escolhido, economia: a.economia, aliqEfetiva: a.aliqEfetiva, memoria: a.memoria } : null,
    incomes: ir.incomes, deds: ir.deds.filter((x) => x.status === 'validada' || x.status === 'potencial'), deps: ir.deps, assets: ir.assets, liabs: ir.liabs,
    carne: ir.carne.filter((m) => m.info.rend > 0 || m.mon), rv: ir.rv, pays: ir.pays, docs: ir.docs, pendencias: ir.pendencias, steps: ir.steps,
  };
}

// ----------------------------------------------------------------- PDF
export async function buildPdf(R) {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const W = doc.internal.pageSize.getWidth(); const H = doc.internal.pageSize.getHeight(); const M = 40;
  let y = M;
  const brand = [6, 95, 70]; const ink = [15, 23, 42]; const muted = [100, 116, 139];
  const footer = () => { const n = doc.getNumberOfPages(); for (let i = 1; i <= n; i++) { doc.setPage(i); doc.setFontSize(8); doc.setTextColor(...muted); doc.text(`Monvy - Relatório auxiliar IRPF ${R.year} - não substitui o programa oficial da Receita Federal`, M, H - 18); doc.text(`${i}/${n}`, W - M, H - 18, { align: 'right' }); } };
  const ensure = (h) => { if (y + h > H - 40) { doc.addPage(); y = M; } };
  const h2 = (t) => { ensure(40); y += 10; doc.setFillColor(...brand); doc.rect(M, y, 4, 16, 'F'); doc.setFont('helvetica', 'bold'); doc.setFontSize(13); doc.setTextColor(...ink); doc.text(t, M + 12, y + 12); y += 26; };
  const p = (t, size = 9, color = muted) => { doc.setFont('helvetica', 'normal'); doc.setFontSize(size); doc.setTextColor(...color); const lines = doc.splitTextToSize(String(t), W - 2 * M); ensure(lines.length * (size + 3)); doc.text(lines, M, y); y += lines.length * (size + 3) + 4; };
  const table = (cols, rows, { empty = 'Sem registros.' } = {}) => {
    const widths = cols.map((c) => c.w); const total = widths.reduce((s, w) => s + w, 0); const k = (W - 2 * M) / total;
    const drawHead = () => { doc.setFillColor(241, 245, 249); doc.rect(M, y, W - 2 * M, 18, 'F'); doc.setFont('helvetica', 'bold'); doc.setFontSize(8); doc.setTextColor(...ink); let x = M; cols.forEach((c, i) => { const cw = widths[i] * k; doc.text(c.h, c.right ? x + cw - 4 : x + 4, y + 12, { align: c.right ? 'right' : 'left' }); x += cw; }); y += 18; };
    ensure(36); drawHead();
    if (!rows.length) { y += 12; p(empty); return; }
    doc.setFont('helvetica', 'normal');
    rows.forEach((r, ri) => {
      const cells = cols.map((c, i) => doc.splitTextToSize(String(r[i] ?? ''), widths[i] * k - 8));
      const h = Math.max(...cells.map((l) => l.length)) * 10 + 6;
      if (y + h > H - 40) { doc.addPage(); y = M; drawHead(); doc.setFont('helvetica', 'normal'); }
      if (ri % 2) { doc.setFillColor(248, 250, 252); doc.rect(M, y, W - 2 * M, h, 'F'); }
      doc.setFontSize(8); doc.setTextColor(...ink);
      let x = M; cols.forEach((c, i) => { const cw = widths[i] * k; doc.text(cells[i], c.right ? x + cw - 4 : x + 4, y + 10, { align: c.right ? 'right' : 'left' }); x += cw; });
      y += h; doc.setDrawColor(226, 232, 240); doc.line(M, y, W - M, y);
    });
    y += 8;
  };
  const kv = (pairs) => { const colW = (W - 2 * M) / 3; pairs.forEach(([l, v], i) => { const col = i % 3; if (col === 0) ensure(40); const x = M + col * colW; doc.setDrawColor(226, 232, 240); doc.roundedRect(x + 2, y, colW - 8, 34, 4, 4, 'S'); doc.setFontSize(7.5); doc.setTextColor(...muted); doc.setFont('helvetica', 'normal'); doc.text(l, x + 10, y + 12); doc.setFontSize(11); doc.setTextColor(...ink); doc.setFont('helvetica', 'bold'); doc.text(v, x + 10, y + 27); if (col === 2 || i === pairs.length - 1) y += 40; }); };

  // capa
  doc.setFillColor(...brand); doc.rect(0, 0, W, 210, 'F');
  doc.setTextColor(255, 255, 255); doc.setFont('helvetica', 'bold'); doc.setFontSize(26); doc.text('Monvy', M, 70);
  doc.setFontSize(11); doc.setFont('helvetica', 'normal'); doc.text('Gestão financeira', M, 88);
  doc.setFontSize(20); doc.setFont('helvetica', 'bold'); doc.text(`Relatório para o contador - IRPF ${R.exercicio}`, M, 140);
  doc.setFontSize(11); doc.setFont('helvetica', 'normal'); doc.text(`Ano-calendário ${R.year} · Exercício ${R.exercicio}`, M, 162);
  doc.text(`${R.user.name}${R.user.email ? ' · ' + R.user.email : ''}`, M, 182);
  y = 240;
  p(`Gerado em ${new Date(R.geradoEm).toLocaleString('pt-BR')}. Preparação: ${R.resumo.progresso}% das etapas aplicáveis concluídas${R.pendencias.length ? ` · ${R.pendencias.length} pendência(s) listada(s) ao final` : ''}.`, 10, ink);
  p('Este relatório organiza as informações registradas e importadas no Monvy para apoiar a elaboração da declaração. Ele não substitui o programa oficial da Receita Federal nem a análise de um profissional; os valores estimados dependem dos dados informados.', 9);

  h2('Resumo executivo');
  kv([['Rendimentos tributáveis', brl(R.resumo.tributaveis)], ['Rendimentos isentos', brl(R.resumo.isentos)], ['Tributação exclusiva', brl(R.resumo.exclusivos)], ['IRRF retido', brl(R.resumo.irrf)], ['Previdência oficial', brl(R.resumo.previdenciaOficial)], ['Deduções validadas', brl(R.resumo.deducoes)], ['Bens em 31/12', brl(R.resumo.bens)], ['Dívidas em 31/12', brl(R.resumo.dividas)], ['Carnê-Leão pago', brl(R.resumo.carnePago)]]);
  if (R.estimativa) {
    const e = R.estimativa.escolhido;
    kv([['Modelo mais vantajoso', R.estimativa.melhor === 'equivalente' ? 'Equivalentes' : R.estimativa.melhor], ['Imposto devido (estimado)', brl(c2r(e.devido))], [e.saldo >= 0 ? 'Saldo a pagar (estimado)' : 'Restituição (estimada)', brl(c2r(Math.abs(e.saldo)))]]);
    table([{ h: 'Modelo', w: 2 }, { h: 'Abatimento', w: 1.4, right: true }, { h: 'Base', w: 1.4, right: true }, { h: 'Redução', w: 1.2, right: true }, { h: 'Devido', w: 1.2, right: true }, { h: 'Saldo', w: 1.2, right: true }],
      [['Simplificado', R.estimativa.simplificado], ['Completo', R.estimativa.completo]].map(([l, x]) => [l, brl(c2r(x.abatimento)), brl(c2r(x.base)), brl(c2r(x.reducao)), brl(c2r(x.devido)), brl(c2r(x.saldo))]));
  } else p('Estimativa indisponível: regras do ano não conferidas em fonte oficial.');

  h2('Rendimentos por fonte pagadora');
  table([{ h: 'Fonte', w: 2.1 }, { h: 'CNPJ/CPF', w: 1.6 }, { h: 'Classificação', w: 1.3 }, { h: 'Bruto', w: 1.35, right: true }, { h: 'Prev. oficial', w: 1.3, right: true }, { h: 'IRRF', w: 1.3, right: true }, { h: '13º', w: 1.3, right: true }, { h: 'Status', w: 1 }],
    R.incomes.map((i) => [i.payer_name, maskDoc(i.payer_doc), INC[i.category] || i.category, brl(i.gross), brl(i.inss), brl(i.irrf), brl(i.thirteenth), i.status === 'conferido' ? 'Conferido' : 'A conferir']));
  h2('Deduções');
  table([{ h: 'Tipo', w: 1.4 }, { h: 'Descrição / prestador', w: 3 }, { h: 'CPF/CNPJ', w: 1.4 }, { h: 'Data', w: 0.9 }, { h: 'Valor', w: 1.1, right: true }, { h: 'Status', w: 1 }, { h: 'Compr.', w: 0.7 }],
    R.deds.map((x) => [DED[x.kind] || x.kind, `${x.description || ''}${x.provider_name ? ' - ' + x.provider_name : ''}`, maskDoc(x.provider_doc), d(x.date), brl(x.amount), x.status === 'validada' ? 'Validada' : 'A revisar', x.has_receipt ? 'Sim' : 'Não']));
  h2('Dependentes e alimentandos');
  table([{ h: 'Nome', w: 3 }, { h: 'CPF', w: 1.5 }, { h: 'Nascimento', w: 1.2 }, { h: 'Parentesco', w: 1.4 }, { h: 'Vínculo', w: 1.2 }, { h: 'Rend. próprios', w: 1.3, right: true }],
    R.deps.map((x) => [x.name, maskDoc(x.cpf), d(x.birth_date), x.relation, x.kind, brl(x.own_income)]));
  h2('Bens e direitos');
  table([{ h: 'Grupo/Cód.', w: 0.9 }, { h: 'Discriminação', w: 3.6 }, { h: `31/12/${R.year - 1}`, w: 1.2, right: true }, { h: `31/12/${R.year}`, w: 1.2, right: true }, { h: 'Status', w: 0.9 }],
    R.assets.map((x) => [`${x.group_code || ''}/${x.item_code || ''}`, `${x.description || ''}${x.institution ? ' - ' + x.institution : ''}`, brl(x.value_prev), brl(x.value_curr), x.status === 'conferido' ? 'Conferido' : 'A conferir']));
  h2('Dívidas e ônus');
  table([{ h: 'Cód.', w: 0.7 }, { h: 'Credor', w: 3 }, { h: `31/12/${R.year - 1}`, w: 1.2, right: true }, { h: `31/12/${R.year}`, w: 1.2, right: true }, { h: 'Pago no ano', w: 1.2, right: true }],
    R.liabs.map((x) => [x.code, x.creditor, brl(x.value_prev), brl(x.value_curr), brl(x.paid)]));
  h2('Carnê-Leão');
  table([{ h: 'Competência', w: 1 }, { h: 'Rendimentos', w: 1.3, right: true }, { h: 'Livro-caixa', w: 1.2, right: true }, { h: 'Base', w: 1.2, right: true }, { h: 'IR apurado', w: 1.2, right: true }, { h: 'Pago', w: 1.1, right: true }, { h: 'Vencimento', w: 1 }],
    R.carne.map((m) => [m.mk, brl(m.info.rend), brl(m.info.livro), m.r.available ? brl(c2r(m.r.escolhido.base)) : '-', m.r.available ? brl(c2r(m.r.escolhido.devido)) : '-', brl(m.paid), m.r.available ? d(m.r.darf.vencimento) : '-']));
  h2('Renda variável - apuração mensal');
  const rvRows = (R.rv?.meses || []).filter((m) => m.vendasTotal > 0 || m.imposto > 0);
  table([{ h: 'Mês', w: 0.9 }, { h: 'Vendas', w: 1.3, right: true }, { h: 'Base comum', w: 1.2, right: true }, { h: 'Base DT', w: 1.1, right: true }, { h: 'Base FII', w: 1.1, right: true }, { h: 'Imposto', w: 1.1, right: true }, { h: 'DARF 6015', w: 1.1, right: true }],
    rvRows.map((m) => [m.mk, brl(c2r(m.vendasTotal)), brl(c2r(m.grupos.comum.base)), brl(c2r(m.grupos.daytrade.base)), brl(c2r(m.grupos.fii.base)), brl(c2r(m.imposto + m.cripto.imposto)), brl(c2r(m.darfPagar))]), { empty: 'Sem vendas no ano.' });
  if (R.rv?.available) p(`Prejuízos acumulados ao fim do ano - comum: ${brl(c2r(R.rv.prejuizos.comum))} · day-trade: ${brl(c2r(R.rv.prejuizos.daytrade))} · FII: ${brl(c2r(R.rv.prejuizos.fii))}.`);
  h2('DARFs registrados');
  table([{ h: 'Código', w: 0.8 }, { h: 'Competência', w: 1 }, { h: 'Valor', w: 1.1, right: true }, { h: 'Vencimento', w: 1 }, { h: 'Pago', w: 1.1, right: true }, { h: 'Data pagto.', w: 1 }],
    R.pays.map((x) => [x.code, x.competence, brl(x.amount), d(x.due_date), brl(x.paid_amount), d(x.paid_date)]));
  h2('Documentação disponível');
  table([{ h: 'Documento', w: 3.4 }, { h: 'Tipo', w: 2 }, { h: 'Status', w: 1.1 }, { h: 'Valor', w: 1.1, right: true }],
    R.docs.map((x) => [x.title || x.file_name, DOC_TYPES[x.doc_type]?.label || 'Outro', x.status, Number(x.amount) ? brl(x.amount) : '-']));
  h2('Pendências');
  if (R.pendencias.length) R.pendencias.forEach((x) => p(`• ${x.title}${x.sub ? ' - ' + x.sub : ''}`, 9, ink)); else p('Nenhuma pendência identificada.', 9, ink);
  if (R.estimativa) {
    h2('Memória de cálculo');
    table([{ h: 'Passo', w: 5 }, { h: 'Valor', w: 1.4, right: true }], R.estimativa.memoria.map((m) => [m.passo, m.valor == null ? '' : brl(c2r(m.valor))]));
  }
  if (R.regras) p(`Regras utilizadas: versão ${R.regras.versao} - ${R.regras.base}. Conferidas em ${d(R.regras.atualizadoEm)} na fonte oficial: ${R.regras.fonte}`);
  footer();
  return doc.output('blob');
}

// ----------------------------------------------------------------- XLSX (15 abas)
export async function buildWorkbook(R) {
  const m = (v) => Number(v) || 0;
  const S = (name, columns, rows) => ({ name, columns, rows });
  const e = R.estimativa;
  return buildXlsx([
    S('Resumo', [{ header: 'Item', key: 'k', width: 36 }, { header: 'Valor', key: 'v', type: 'money' }], [
      { k: 'Ano-calendário', v: null, t: R.year }, ...Object.entries({ 'Rendimentos tributáveis': R.resumo.tributaveis, 'Rendimentos isentos': R.resumo.isentos, 'Tributação exclusiva': R.resumo.exclusivos, 'IRRF': R.resumo.irrf, 'Previdência oficial': R.resumo.previdenciaOficial, 'Deduções validadas': R.resumo.deducoes, 'Bens em 31/12': R.resumo.bens, 'Dívidas em 31/12': R.resumo.dividas, 'Carnê-Leão pago': R.resumo.carnePago, ...(e ? { 'Imposto devido (estimado)': c2r(e.escolhido.devido), [e.escolhido.saldo >= 0 ? 'Saldo a pagar (estimado)' : 'Restituição (estimada)']: c2r(Math.abs(e.escolhido.saldo)) } : {}) }).map(([k, v]) => ({ k, v })),
    ].map((r) => (r.t ? { k: `${r.k}: ${r.t}`, v: null } : r))),
    S('Rendimentos', [{ header: 'Fonte', key: 'payer_name', width: 34 }, { header: 'CNPJ/CPF', key: 'doc' }, { header: 'Classificação', key: 'cat' }, { header: 'Tipo', key: 'kind' }, { header: 'Bruto', key: 'gross', type: 'money' }, { header: 'Prev. oficial', key: 'inss', type: 'money' }, { header: 'IRRF', key: 'irrf', type: 'money' }, { header: '13º', key: 'thirteenth', type: 'money' }, { header: 'Origem', key: 'origin' }, { header: 'Status', key: 'status' }],
      R.incomes.map((i) => ({ ...i, doc: maskDoc(i.payer_doc), cat: INC[i.category] || i.category, gross: m(i.gross), inss: m(i.inss), irrf: m(i.irrf), thirteenth: m(i.thirteenth) }))),
    S('Fontes pagadoras', [{ header: 'Fonte', key: 'n', width: 36 }, { header: 'CNPJ/CPF', key: 'doc' }, { header: 'Total bruto', key: 'v', type: 'money' }, { header: 'IRRF', key: 'r', type: 'money' }],
      Object.values(R.incomes.filter((i) => i.category === 'pj' || i.category === 'exterior').reduce((acc, i) => { const k = i.payer_doc || i.payer_name; acc[k] = acc[k] || { n: i.payer_name, doc: maskDoc(i.payer_doc), v: 0, r: 0 }; acc[k].v += m(i.gross); acc[k].r += m(i.irrf); return acc; }, {}))),
    S('Isentos', [{ header: 'Fonte', key: 'payer_name', width: 34 }, { header: 'Tipo', key: 'kind', width: 30 }, { header: 'Valor', key: 'gross', type: 'money' }], R.incomes.filter((i) => i.category === 'isento').map((i) => ({ ...i, gross: m(i.gross) }))),
    S('Tributação exclusiva', [{ header: 'Fonte', key: 'payer_name', width: 34 }, { header: 'Tipo', key: 'kind', width: 30 }, { header: 'Valor', key: 'gross', type: 'money' }, { header: 'IRRF', key: 'irrf', type: 'money' }], [...R.incomes.filter((i) => i.category === 'exclusivo').map((i) => ({ ...i, gross: m(i.gross), irrf: m(i.irrf) })), ...R.incomes.filter((i) => m(i.thirteenth) > 0).map((i) => ({ payer_name: i.payer_name, kind: '13º salário', gross: m(i.thirteenth), irrf: m(i.thirteenth_irrf) }))]),
    S('Deduções', [{ header: 'Tipo', key: 't' }, { header: 'Descrição', key: 'description', width: 36 }, { header: 'Prestador', key: 'provider_name', width: 28 }, { header: 'CPF/CNPJ', key: 'doc' }, { header: 'Beneficiário', key: 'beneficiary' }, { header: 'Data', key: 'dt' }, { header: 'Valor', key: 'amount', type: 'money' }, { header: 'Status', key: 'status' }, { header: 'Comprovante', key: 'c' }],
      R.deds.map((x) => ({ ...x, t: DED[x.kind] || x.kind, doc: maskDoc(x.provider_doc), dt: d(x.date), amount: m(x.amount), c: x.has_receipt ? 'Sim' : 'Não' }))),
    S('Dependentes', [{ header: 'Nome', key: 'name', width: 30 }, { header: 'CPF', key: 'doc' }, { header: 'Nascimento', key: 'b' }, { header: 'Parentesco', key: 'relation' }, { header: 'Vínculo', key: 'kind' }, { header: 'Rend. próprios', key: 'own_income', type: 'money' }], R.deps.map((x) => ({ ...x, doc: maskDoc(x.cpf), b: d(x.birth_date), own_income: m(x.own_income) }))),
    S('Bens e direitos', [{ header: 'Grupo', key: 'group_code' }, { header: 'Código', key: 'item_code' }, { header: 'Discriminação', key: 'description', width: 44 }, { header: 'Instituição', key: 'institution', width: 24 }, { header: `31/12/${R.year - 1}`, key: 'value_prev', type: 'money' }, { header: `31/12/${R.year}`, key: 'value_curr', type: 'money' }, { header: 'Status', key: 'status' }], R.assets.map((x) => ({ ...x, value_prev: m(x.value_prev), value_curr: m(x.value_curr) }))),
    S('Dívidas', [{ header: 'Código', key: 'code' }, { header: 'Credor', key: 'creditor', width: 30 }, { header: `31/12/${R.year - 1}`, key: 'value_prev', type: 'money' }, { header: `31/12/${R.year}`, key: 'value_curr', type: 'money' }, { header: 'Pago no ano', key: 'paid', type: 'money' }], R.liabs.map((x) => ({ ...x, value_prev: m(x.value_prev), value_curr: m(x.value_curr), paid: m(x.paid) }))),
    S('Carnê-Leão', [{ header: 'Competência', key: 'mk' }, { header: 'Rendimentos', key: 'rend', type: 'money' }, { header: 'Livro-caixa', key: 'livro', type: 'money' }, { header: 'Base', key: 'base', type: 'money' }, { header: 'IR apurado', key: 'ir', type: 'money' }, { header: 'Pago', key: 'pago', type: 'money' }, { header: 'Vencimento', key: 'venc' }],
      R.carne.map((x) => ({ mk: x.mk, rend: x.info.rend, livro: x.info.livro, base: x.r.available ? c2r(x.r.escolhido.base) : null, ir: x.r.available ? c2r(x.r.escolhido.devido) : null, pago: x.paid, venc: x.r.available ? d(x.r.darf.vencimento) : '' }))),
    S('Renda variável', [{ header: 'Mês', key: 'mk' }, { header: 'Vendas', key: 'v', type: 'money' }, { header: 'Base comum', key: 'bc', type: 'money' }, { header: 'Base day-trade', key: 'bd', type: 'money' }, { header: 'Base FII', key: 'bf', type: 'money' }, { header: 'Imposto', key: 'i', type: 'money' }, { header: 'DARF a pagar', key: 'darf', type: 'money' }, { header: 'Prejuízo comum acum.', key: 'pc', type: 'money' }, { header: 'Prejuízo DT acum.', key: 'pd', type: 'money' }, { header: 'Prejuízo FII acum.', key: 'pf', type: 'money' }],
      (R.rv?.meses || []).map((x) => ({ mk: x.mk, v: c2r(x.vendasTotal), bc: c2r(x.grupos.comum.base), bd: c2r(x.grupos.daytrade.base), bf: c2r(x.grupos.fii.base), i: c2r(x.imposto + x.cripto.imposto), darf: c2r(x.darfPagar), pc: c2r(x.grupos.comum.prejuizoAcumulado), pd: c2r(x.grupos.daytrade.prejuizoAcumulado), pf: c2r(x.grupos.fii.prejuizoAcumulado) }))),
    S('DARFs', [{ header: 'Código', key: 'code' }, { header: 'Competência', key: 'competence' }, { header: 'Valor', key: 'amount', type: 'money' }, { header: 'Vencimento', key: 'due' }, { header: 'Pago', key: 'paid_amount', type: 'money' }, { header: 'Data pagto.', key: 'pd' }, { header: 'Status', key: 'status' }], R.pays.map((x) => ({ ...x, amount: m(x.amount), paid_amount: m(x.paid_amount), due: d(x.due_date), pd: d(x.paid_date) }))),
    S('Documentos', [{ header: 'Documento', key: 't', width: 44 }, { header: 'Tipo', key: 'tipo', width: 30 }, { header: 'Status', key: 'status' }, { header: 'Valor', key: 'amount', type: 'money' }, { header: 'Arquivo', key: 'file_name', width: 30 }, { header: 'SHA-256', key: 'file_hash', width: 66 }], R.docs.map((x) => ({ ...x, t: x.title || x.file_name, tipo: DOC_TYPES[x.doc_type]?.label || 'Outro', amount: m(x.amount) || null }))),
    S('Pendências', [{ header: 'Pendência', key: 'title', width: 60 }, { header: 'Detalhe', key: 'sub', width: 50 }, { header: 'Prioridade', key: 'sev' }], R.pendencias),
    S('Memória de cálculo', [{ header: 'Passo', key: 'passo', width: 70 }, { header: 'Valor', key: 'v', type: 'money' }], [...(e ? e.memoria.map((x) => ({ passo: x.passo, v: x.valor == null ? null : c2r(x.valor) })) : [{ passo: 'Estimativa indisponível (regras do ano não conferidas)' }]), ...(R.regras ? [{ passo: `Regras ${R.regras.versao} - ${R.regras.base} - ${R.regras.fonte}` }] : [])]),
  ]);
}

// ----------------------------------------------------------------- ZIP para o contador (opcionalmente com senha AES-256)
export const ZIP_FOLDERS = {
  resumo: '00_Resumo', informe_empregador: '01_Rendimentos', informe_bancario: '02_Bancos', extrato_bancario: '02_Bancos', informe_corretora: '03_Investimentos',
  recibo_medico: '04_Saude', comprovante_educacao: '05_Educacao', informe_previdencia: '06_Previdencia', bens: '07_Bens_e_Direitos', dividas: '08_Dividas',
  carne: '09_Carne_Leao', nota_corretagem: '10_Renda_Variavel', darf: '11_DARFs', comprovante_pagamento: '11_DARFs', pendencias: '12_Pendencias', memoria: '13_Memoria_de_Calculo', outro: '14_Outros',
};
export async function buildPackage(R, { pdfBlob, xlsxBlob, files = [], password } = {}) {
  const { ZipWriter, BlobWriter, BlobReader, TextReader, configure } = await import('@zip.js/zip.js');
  configure({ useWebWorkers: false });
  const root = `Monvy_IR_${R.year}`;
  const zw = new ZipWriter(new BlobWriter('application/zip'), password ? { password, encryptionStrength: 3 } : {});
  const index = [`PACOTE IRPF ${R.exercicio} (ano-calendário ${R.year}) - ${R.user.name}`, `Gerado pelo Monvy em ${new Date(R.geradoEm).toLocaleString('pt-BR')}`, '', 'ARQUIVOS:'];
  const add = async (path, reader, desc) => { await zw.add(`${root}/${path}`, reader); index.push(`- ${path}${desc ? `  (${desc})` : ''}`); };
  if (pdfBlob) await add(`00_Resumo/Relatorio_IRPF_${R.year}.pdf`, new BlobReader(pdfBlob), 'relatório consolidado');
  if (xlsxBlob) await add(`00_Resumo/Planilha_IRPF_${R.year}.xlsx`, new BlobReader(xlsxBlob), 'planilha com 15 abas');
  await add('12_Pendencias/pendencias.txt', new TextReader(R.pendencias.length ? R.pendencias.map((x) => `- ${x.title}${x.sub ? ` (${x.sub})` : ''}`).join('\n') : 'Nenhuma pendência identificada.'));
  if (R.estimativa) await add('13_Memoria_de_Calculo/memoria_de_calculo.txt', new TextReader([...R.estimativa.memoria.map((x) => `${x.passo}: ${x.valor == null ? '' : brl(c2r(x.valor))}`), '', R.regras ? `Regras ${R.regras.versao} - ${R.regras.base}\nFonte: ${R.regras.fonte}` : ''].join('\n')));
  await add('07_Bens_e_Direitos/bens_e_direitos.txt', new TextReader(R.assets.map((x) => `${x.group_code}/${x.item_code} - ${x.description} - 31/12/${R.year - 1}: ${brl(x.value_prev)} - 31/12/${R.year}: ${brl(x.value_curr)}`).join('\n') || 'Sem bens registrados.'));
  await add('08_Dividas/dividas_e_onus.txt', new TextReader(R.liabs.map((x) => `${x.code} - ${x.creditor} - ${brl(x.value_prev)} -> ${brl(x.value_curr)}`).join('\n') || 'Sem dívidas registradas.'));
  if (R.carne.length) await add('09_Carne_Leao/apuracoes.txt', new TextReader(R.carne.map((m) => `${m.mk}: rendimentos ${brl(m.info.rend)} - IR ${m.r.available ? brl(c2r(m.r.escolhido.devido)) : '-'} - pago ${brl(m.paid)}`).join('\n')));
  const used = new Set();
  for (const f of files) {
    const folder = ZIP_FOLDERS[f.doc_type] || ZIP_FOLDERS.outro;
    let name = String(f.file_name || 'documento').replace(/[^\w.\- ]/g, '_');
    while (used.has(`${folder}/${name}`)) name = `1_${name}`;
    used.add(`${folder}/${name}`);
    await add(`${folder}/${name}`, new BlobReader(f.blob), DOC_TYPES[f.doc_type]?.label);
  }
  index.push('', 'Relatório auxiliar: não substitui o programa oficial da Receita Federal.');
  await zw.add(`${root}/LEIA-ME_indice.txt`, new TextReader(index.join('\n')));
  return zw.close();
}
