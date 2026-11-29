// Regras do IRPF VERSIONADAS por ano-calendário (valores em centavos).
// Cada conjunto guarda vigência, fonte oficial e versão, para que cálculos de
// anos anteriores continuem reproduzíveis depois de mudanças na lei.
// Conferido em 29/11/2026 nas páginas "Tributação de 2025" e "Tributação de 2026"
// da Receita Federal (gov.br). Anos sem regra conferida NÃO têm cálculo definitivo.

const INF = Number.POSITIVE_INFINITY;
const SRC = {
  rfb2026: 'https://www.gov.br/receitafederal/pt-br/assuntos/meu-imposto-de-renda/tabelas/2026',
  rfb2025: 'https://www.gov.br/receitafederal/pt-br/assuntos/meu-imposto-de-renda/tabelas/2025',
};

// Renda variável — regras gerais da pessoa física (legislação permanente).
const RV_BASE = {
  // modalidade fiscal → como apurar. Prejuízo só compensa dentro do mesmo grupo.
  classes: {
    acao: { label: 'Ações (mercado à vista)', grupo: 'comum', aliq: 15, isencaoVendasMes: 2000000, irrfFontePct: 0.005 },
    etf: { label: 'ETFs', grupo: 'comum', aliq: 15, isencaoVendasMes: 0, irrfFontePct: 0.005 },
    bdr: { label: 'BDRs', grupo: 'comum', aliq: 15, isencaoVendasMes: 0, irrfFontePct: 0.005 },
    daytrade: { label: 'Day-trade', grupo: 'daytrade', aliq: 20, isencaoVendasMes: 0, irrfFontePct: 1 },
    fii: { label: 'Fundos imobiliários (FIIs)', grupo: 'fii', aliq: 20, isencaoVendasMes: 0, irrfFontePct: 0.005 },
    cripto: { label: 'Criptoativos', grupo: 'cripto', ganhoDeCapital: true, isencaoVendasMes: 3500000, compensaPrejuizo: false },
    exterior: { label: 'Investimentos no exterior', grupo: 'exterior', naoApuradoMensal: true },
    outro: { label: 'Outros ativos', grupo: 'outro', naoApuradoMensal: true },
  },
  // ganho de capital (cripto) — alíquotas progressivas sobre o GANHO
  ganhoCapital: [
    { ate: 500000000, aliq: 15 },
    { ate: 1000000000, aliq: 17.5 },
    { ate: 3000000000, aliq: 20 },
    { ate: INF, aliq: 22.5 },
  ],
  darf: { rv: '6015', ganhoCapital: '4600' },
  darfMinimo: 1000, // DARF abaixo de R$ 10,00 não é pago: acumula para o mês seguinte
  fonte: 'Lei 11.033/2004 (art. 3º, isenção de ações até R$ 20 mil/mês), Lei 8.981/1995, IN RFB 1.585/2015 (renda variável), Lei 13.259/2016 (ganho de capital progressivo) e IN SRF 599/2005 (isenção de pequeno valor R$ 35 mil/mês aplicada a criptoativos).',
  observacao: 'A MP 1.303/2025, que alteraria a tributação de investimentos, não foi convertida em lei; valem as regras acima. Confira atualizações antes de declarar.',
};

export const RULES = {
  2025: {
    anoCalendario: 2025, exercicio: 2026, versao: '2025.2', status: 'oficial',
    atualizadoEm: '2026-11-29', fonte: SRC.rfb2025,
    base: 'Lei nº 15.191/2025 (tabela mensal a partir de maio/2025); tabela anual do exercício 2026',
    mensal: [
      { desde: '2025-01', ate: '2025-04', lei: 'Lei nº 14.848/2024', faixas: [
        { ate: 225920, aliq: 0, ded: 0 }, { ate: 282665, aliq: 7.5, ded: 16944 }, { ate: 375105, aliq: 15, ded: 38144 },
        { ate: 466468, aliq: 22.5, ded: 66277 }, { ate: INF, aliq: 27.5, ded: 89600 }], descontoSimplificado: 56480 },
      { desde: '2025-05', ate: '2025-12', lei: 'Lei nº 15.191/2025', faixas: [
        { ate: 242880, aliq: 0, ded: 0 }, { ate: 282665, aliq: 7.5, ded: 18216 }, { ate: 375105, aliq: 15, ded: 39416 },
        { ate: 466468, aliq: 22.5, ded: 67549 }, { ate: INF, aliq: 27.5, ded: 90873 }], descontoSimplificado: 60720 },
    ],
    dependenteMensal: 18959,
    reducaoMensal: null,
    anual: [
      { ate: 2846720, aliq: 0, ded: 0 }, { ate: 3391980, aliq: 7.5, ded: 213504 }, { ate: 4501260, aliq: 15, ded: 467903 },
      { ate: 5597616, aliq: 22.5, ded: 805497 }, { ate: INF, aliq: 27.5, ded: 1085378 },
    ],
    dependenteAnual: 227508,
    tetoEducacaoPorPessoa: 356150,
    simplificado: { pct: 20, teto: 1675434 },
    reducaoAnual: null,
    rv: RV_BASE,
  },
  2026: {
    anoCalendario: 2026, exercicio: 2027, versao: '2026.1', status: 'oficial',
    atualizadoEm: '2026-11-29', fonte: SRC.rfb2026,
    base: 'Lei nº 15.191/2025 (tabela progressiva) e Lei nº 15.270/2025 (redução do imposto)',
    mensal: [
      { desde: '2026-01', ate: '2026-12', lei: 'Lei nº 15.191/2025', faixas: [
        { ate: 242880, aliq: 0, ded: 0 }, { ate: 282665, aliq: 7.5, ded: 18216 }, { ate: 375105, aliq: 15, ded: 39416 },
        { ate: 466468, aliq: 22.5, ded: 67549 }, { ate: INF, aliq: 27.5, ded: 90873 }], descontoSimplificado: 60720 },
    ],
    dependenteMensal: 18959,
    // Lei 15.270/2025: zera o imposto até R$ 5.000 e reduz linearmente até R$ 7.350 (sobre os RENDIMENTOS TRIBUTÁVEIS)
    reducaoMensal: { zeraAte: 500000, maxZera: 31289, faixaAte: 735000, constante: 97862, fator: 0.133145, lei: 'Lei nº 15.270/2025' },
    anual: [
      { ate: 2914560, aliq: 0, ded: 0 }, { ate: 3391980, aliq: 7.5, ded: 218592 }, { ate: 4501260, aliq: 15, ded: 472991 },
      { ate: 5597616, aliq: 22.5, ded: 810585 }, { ate: INF, aliq: 27.5, ded: 1090466 },
    ],
    dependenteAnual: 227508,
    tetoEducacaoPorPessoa: 356150,
    simplificado: { pct: 20, teto: 1764000 },
    reducaoAnual: { zeraAte: 6000000, maxZera: 269415, faixaAte: 8820000, constante: 842973, fator: 0.095575, lei: 'Lei nº 15.270/2025' },
    rv: RV_BASE,
    avisos: [
      'Lei nº 15.270/2025 também criou a tributação mínima para altas rendas (acima de R$ 600 mil/ano) e a retenção de 10% sobre dividendos acima de R$ 50 mil/mês de uma mesma empresa — o Monvy sinaliza esses casos, mas não calcula o imposto mínimo.',
    ],
  },
};

export const SUPPORTED_YEARS = Object.keys(RULES).map(Number).sort();

// Regra do ano ou null (ano sem regra conferida → sem cálculo definitivo)
export function rulesFor(year) {
  return RULES[Number(year)] || null;
}

// Tabela mensal vigente numa competência YYYY-MM
export function monthlyTableFor(competence) {
  const y = Number(String(competence).slice(0, 4));
  const r = rulesFor(y);
  if (!r) return null;
  const t = r.mensal.find((m) => competence >= m.desde && competence <= m.ate);
  return t ? { ...t, dependente: r.dependenteMensal, reducao: r.reducaoMensal, versao: r.versao, fonte: r.fonte } : null;
}

export const exercicioDe = (anoCalendario) => Number(anoCalendario) + 1;
