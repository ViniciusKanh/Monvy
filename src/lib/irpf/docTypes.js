// Tipos de documento fiscal e o esquema dos campos que o Monvy extrai de cada um.
// Compartilhado entre o cliente (revisão) e o servidor (validação da saída da IA).
// t: 'text' | 'money' | 'date' | 'doc' (CPF/CNPJ) | 'int' | 'month'

export const DOC_TYPES = {
  informe_empregador: {
    label: 'Informe de rendimentos (empregador)', folder: '01_Rendimentos', icon: 'briefcase',
    keywords: [/comprovante de rendimentos pagos/i, /imposto sobre a renda retido na fonte/i, /fonte pagadora/i, /rendimentos tribut[aá]veis/i, /13[ºo°]?\s*sal[aá]rio/i],
    fields: {
      fonte_nome: { l: 'Fonte pagadora', t: 'text', req: true }, fonte_doc: { l: 'CNPJ/CPF da fonte', t: 'doc', req: true },
      ano: { l: 'Ano-calendário', t: 'int', req: true }, rendimentos_tributaveis: { l: 'Rendimentos tributáveis', t: 'money', req: true },
      previdencia_oficial: { l: 'Previdência oficial (INSS)', t: 'money' }, irrf: { l: 'IRRF', t: 'money', req: true },
      decimo_terceiro: { l: '13º salário (exclusivo)', t: 'money' }, irrf_decimo_terceiro: { l: 'IRRF sobre 13º', t: 'money' },
      plr: { l: 'PLR (exclusivo)', t: 'money' }, isentos_total: { l: 'Rendimentos isentos', t: 'money' },
      previdencia_privada: { l: 'Previdência privada descontada', t: 'money' }, pensao: { l: 'Pensão alimentícia descontada', t: 'money' },
    },
  },
  informe_bancario: {
    label: 'Informe de rendimentos (banco)', folder: '02_Bancos', icon: 'landmark',
    keywords: [/informe de rendimentos financeiros/i, /saldo em 31\/12/i, /poupan[cç]a/i, /aplica[cç][oõ]es financeiras/i, /banco/i],
    fields: {
      instituicao: { l: 'Instituição', t: 'text', req: true }, instituicao_doc: { l: 'CNPJ', t: 'doc' }, ano: { l: 'Ano-calendário', t: 'int', req: true },
      saldo_anterior: { l: 'Saldo em 31/12 do ano anterior', t: 'money' }, saldo_atual: { l: 'Saldo em 31/12 do ano', t: 'money' },
      rendimentos_isentos: { l: 'Rendimentos isentos (ex.: poupança)', t: 'money' }, rendimentos_exclusivos: { l: 'Rendimentos de tributação exclusiva', t: 'money' },
      irrf: { l: 'IRRF', t: 'money' },
    },
  },
  informe_corretora: {
    label: 'Informe de corretora', folder: '03_Investimentos', icon: 'chart',
    keywords: [/corretora/i, /cust[oó]dia/i, /dividendos/i, /juros sobre (o )?capital pr[oó]prio/i, /posi[cç][aã]o em 31\/12/i],
    fields: {
      instituicao: { l: 'Corretora', t: 'text', req: true }, instituicao_doc: { l: 'CNPJ', t: 'doc' }, ano: { l: 'Ano-calendário', t: 'int', req: true },
      dividendos: { l: 'Dividendos (isentos)', t: 'money' }, jcp: { l: 'Juros sobre capital próprio (exclusivo)', t: 'money' },
      rendimentos_fii: { l: 'Rendimentos de FII (isentos)', t: 'money' }, irrf: { l: 'IRRF', t: 'money' }, valor_posicoes: { l: 'Valor das posições em 31/12', t: 'money' },
    },
  },
  nota_corretagem: {
    label: 'Nota de corretagem', folder: '10_Renda_Variavel', icon: 'trending',
    keywords: [/nota de corretagem/i, /data preg[aã]o/i, /neg[oó]cios realizados/i, /taxa de liquida[cç][aã]o/i, /emolumentos/i],
    fields: {
      corretora: { l: 'Corretora', t: 'text', req: true }, data_pregao: { l: 'Data do pregão', t: 'date', req: true }, numero: { l: 'Número da nota', t: 'text' },
      taxas_total: { l: 'Custos totais (corretagem + taxas)', t: 'money' }, irrf: { l: 'IRRF (dedo-duro)', t: 'money' },
    },
    items: { key: 'operacoes', l: 'Operações', fields: { ativo: 'text', cv: 'text', quantidade: 'num', preco: 'money', daytrade: 'bool' } },
  },
  recibo_medico: {
    label: 'Recibo médico / saúde', folder: '04_Saude', icon: 'heart',
    keywords: [/recibo/i, /consulta/i, /m[eé]dic|odonto|psic[oó]log|fisioterap|hospital|cl[ií]nica|laborat/i, /CRM|CRO|CRP/],
    fields: {
      prestador: { l: 'Prestador', t: 'text', req: true }, prestador_doc: { l: 'CPF/CNPJ do prestador', t: 'doc', req: true },
      beneficiario: { l: 'Paciente/beneficiário', t: 'text' }, data: { l: 'Data', t: 'date', req: true }, valor: { l: 'Valor', t: 'money', req: true }, descricao: { l: 'Descrição', t: 'text' },
    },
  },
  comprovante_educacao: {
    label: 'Comprovante de educação', folder: '05_Educacao', icon: 'book',
    keywords: [/mensalidade/i, /escola|col[eé]gio|faculdade|universidade|ensino/i, /matr[ií]cula/i],
    fields: {
      instituicao: { l: 'Instituição', t: 'text', req: true }, instituicao_doc: { l: 'CNPJ', t: 'doc', req: true }, beneficiario: { l: 'Aluno', t: 'text' },
      periodo: { l: 'Período', t: 'text' }, valor: { l: 'Valor', t: 'money', req: true },
    },
  },
  informe_previdencia: {
    label: 'Informe de previdência privada', folder: '06_Previdencia', icon: 'shield',
    keywords: [/PGBL|VGBL/i, /previd[eê]ncia (complementar|privada)/i, /contribui[cç][oõ]es/i],
    fields: {
      entidade: { l: 'Entidade', t: 'text', req: true }, entidade_doc: { l: 'CNPJ', t: 'doc' }, tipo_plano: { l: 'Tipo do plano (PGBL/VGBL)', t: 'text', req: true },
      contribuicoes: { l: 'Contribuições no ano', t: 'money', req: true }, resgates: { l: 'Resgates', t: 'money' }, irrf: { l: 'IRRF sobre resgates', t: 'money' },
      saldo_atual: { l: 'Saldo em 31/12 (VGBL)', t: 'money' },
    },
  },
  darf: {
    label: 'DARF', folder: '11_DARFs', icon: 'receipt',
    keywords: [/documento de arrecada[cç][aã]o/i, /DARF/i, /c[oó]digo da receita/i, /per[ií]odo de apura[cç][aã]o/i],
    fields: {
      codigo: { l: 'Código da receita', t: 'text', req: true }, competencia: { l: 'Período de apuração', t: 'month', req: true },
      valor: { l: 'Valor total', t: 'money', req: true }, vencimento: { l: 'Vencimento', t: 'date' }, data_pagamento: { l: 'Data do pagamento', t: 'date' },
    },
  },
  comprovante_pagamento: {
    label: 'Comprovante de pagamento', folder: '11_DARFs', icon: 'check',
    keywords: [/comprovante de pagamento/i, /autentica[cç][aã]o/i, /pagamento efetuado/i],
    fields: { favorecido: { l: 'Favorecido', t: 'text' }, data: { l: 'Data', t: 'date', req: true }, valor: { l: 'Valor', t: 'money', req: true }, referencia: { l: 'Referência', t: 'text' } },
  },
  extrato_bancario: {
    label: 'Extrato bancário', folder: '02_Bancos', icon: 'list',
    keywords: [/extrato/i, /saldo anterior/i, /lan[cç]amentos/i],
    fields: { instituicao: { l: 'Instituição', t: 'text' }, periodo: { l: 'Período', t: 'text' }, saldo_inicial: { l: 'Saldo inicial', t: 'money' }, saldo_final: { l: 'Saldo final', t: 'money' } },
  },
  outro: {
    label: 'Outro documento fiscal', folder: '12_Outros', icon: 'file',
    keywords: [],
    fields: { descricao: { l: 'Descrição', t: 'text' }, data: { l: 'Data', t: 'date' }, valor: { l: 'Valor', t: 'money' } },
  },
};

export const DOC_STATUS = {
  aguardando: { l: 'Aguardando processamento', tone: 'slate' },
  processando: { l: 'Processando', tone: 'sky' },
  extraido: { l: 'Extração concluída', tone: 'sky' },
  revisao: { l: 'Aguardando revisão', tone: 'amber' },
  importado: { l: 'Importado', tone: 'emerald' },
  duplicado: { l: 'Duplicidade detectada', tone: 'violet' },
  inconsistente: { l: 'Inconsistência encontrada', tone: 'amber' },
  erro: { l: 'Erro de leitura', tone: 'rose' },
  arquivado: { l: 'Arquivado', tone: 'slate' },
};

export const ACCEPT = {
  'application/pdf': ['pdf'], 'text/xml': ['xml'], 'application/xml': ['xml'], 'text/csv': ['csv'],
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['xlsx'], 'image/jpeg': ['jpg', 'jpeg'], 'image/png': ['png'],
};
export const MAX_FILE_BYTES = 10 * 1024 * 1024;

// Normaliza a saída (da IA ou do usuário) ao esquema: descarta campos fora do esquema e converte tipos.
export function sanitizeFields(docType, raw = {}) {
  const spec = DOC_TYPES[docType] || DOC_TYPES.outro;
  const out = {};
  for (const [k, f] of Object.entries(spec.fields)) {
    let v = raw[k];
    if (v == null || v === '') continue;
    if (f.t === 'money') { const n = parseMoney(v); if (n != null) out[k] = n; }
    else if (f.t === 'int') { const n = parseInt(String(v).replace(/\D/g, ''), 10); if (Number.isFinite(n)) out[k] = n; }
    else if (f.t === 'date') { const d = parseDate(v); if (d) out[k] = d; }
    else if (f.t === 'month') { const m = String(v).match(/(\d{4})-(\d{2})/) || String(v).match(/(\d{2})\/(\d{4})/); if (m) out[k] = m[1].length === 4 ? `${m[1]}-${m[2]}` : `${m[2]}-${m[1]}`; }
    else if (f.t === 'doc') { const d = String(v).replace(/\D/g, ''); if (d.length === 11 || d.length === 14) out[k] = d; }
    else out[k] = String(v).slice(0, 200);
  }
  let items;
  if (spec.items && Array.isArray(raw[spec.items.key])) {
    items = raw[spec.items.key].slice(0, 200).map((it) => {
      const o = {};
      for (const [k, t] of Object.entries(spec.items.fields)) {
        const v = it?.[k];
        if (t === 'money') o[k] = parseMoney(v) ?? 0; else if (t === 'num') o[k] = Number(String(v ?? '').replace(/\./g, '').replace(',', '.')) || 0;
        else if (t === 'bool') o[k] = v === true || /^(s|sim|true|d|dt|daytrade)$/i.test(String(v ?? '')); else o[k] = String(v ?? '').slice(0, 40);
      }
      return o;
    }).filter((o) => o.ativo && o.quantidade > 0);
  }
  return { fields: out, items };
}
export function parseMoney(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? Math.round(Math.abs(v) * 100) / 100 : null;
  const s = String(v).replace(/[^\d.,-]/g, '');
  if (!s) return null;
  const n = Number(s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s);
  return Number.isFinite(n) ? Math.round(Math.abs(n) * 100) / 100 : null;
}
export function parseDate(v) {
  const s = String(v).trim();
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = s.match(/(\d{2})\/(\d{2})\/(\d{4})/);
  if (m) return `${m[3]}-${m[2]}-${m[1]}`;
  return null;
}
export const maskDoc = (d) => {
  const s = String(d || '').replace(/\D/g, '');
  if (s.length === 11) return `***.${s.slice(3, 6)}.***-${s.slice(9)}`;
  if (s.length === 14) return `${s.slice(0, 2)}.${s.slice(2, 5)}.***/****-${s.slice(12)}`;
  return d || '';
};
