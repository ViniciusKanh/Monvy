export function cn(...args) {
  return args.flat().filter(Boolean).join(' ');
}

// ---------------------------------------------------------------------------
// Moeda do app (Configurações → Moeda). Vale para todas as telas; os valores
// são exibidos na moeda escolhida (não há conversão de câmbio). Telas de tributos
// brasileiros (IR, INSS, notas fiscais) usam formatBRL, pois a lei é em reais.
// ---------------------------------------------------------------------------
export const CURRENCIES = [
  ['BRL', 'Real brasileiro', 'R$'], ['USD', 'Dólar americano', 'US$'], ['EUR', 'Euro', '€'], ['GBP', 'Libra esterlina', '£'],
  ['JPY', 'Iene japonês', '¥'], ['CHF', 'Franco suíço', 'CHF'], ['CAD', 'Dólar canadense', 'CA$'], ['AUD', 'Dólar australiano', 'A$'],
  ['ARS', 'Peso argentino', 'ARS'], ['CLP', 'Peso chileno', 'CLP'], ['MXN', 'Peso mexicano', 'MX$'], ['UYU', 'Peso uruguaio', 'UYU'],
  ['CNY', 'Yuan chinês', 'CN¥'], ['XAU', 'Ouro (onça troy)', 'XAU'],
];
let _cur = (() => { try { return localStorage.getItem('monvy_currency') || 'BRL'; } catch { return 'BRL'; } })();
const _subs = new Set();
const _fmtCache = {};
const fmtFor = (code) => (_fmtCache[code] = _fmtCache[code] || new Intl.NumberFormat('pt-BR', { style: 'currency', currency: code, ...(code === 'XAU' ? { minimumFractionDigits: 2, maximumFractionDigits: 4 } : {}) }));
export function getCurrency() { return _cur; }
export function setAppCurrency(code) {
  const c = CURRENCIES.some((x) => x[0] === code) ? code : 'BRL';
  if (c === _cur) return;
  _cur = c;
  try { localStorage.setItem('monvy_currency', c); } catch { /* */ }
  _subs.forEach((f) => f(c));
}
export function subscribeCurrency(fn) { _subs.add(fn); return () => _subs.delete(fn); }
export function currencySymbol(code = _cur) { return CURRENCIES.find((x) => x[0] === code)?.[2] || code; }

export function formatCurrency(v, code = _cur) {
  const n = Number(v || 0);
  try { return fmtFor(code).format(n); } catch { return `${currencySymbol(code)} ${n.toFixed(2)}`; }
}
export function formatBRL(v) { return formatCurrency(v, 'BRL'); }

export function fmtK(v) {
  const n = Number(v || 0);
  const abs = Math.abs(n);
  const sym = currencySymbol();
  if (abs >= 1e6) return `${sym}${(n / 1e6).toFixed(1)}M`;
  if (abs >= 1e3) return `${sym}${(n / 1e3).toFixed(1)}k`;
  return formatCurrency(n);
}

export function monthKey(date) {
  const d = date instanceof Date ? date : new Date(date);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function inMonth(dateStr, mk) {
  if (!dateStr) return false;
  return String(dateStr).slice(0, 7) === mk;
}

export const MONTHS_PT = ['Janeiro','Fevereiro','Marco','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];

export function monthLabel(mk) {
  const [y, m] = mk.split('-').map(Number);
  return `${MONTHS_PT[m - 1]} ${y}`;
}

export function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

// Lista de meses de "back" atras ate "forward" a frente (mais recente primeiro)
export function monthRange(back = 12, forward = 3) {
  const now = new Date();
  const arr = [];
  for (let i = -forward; i <= back; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    arr.push(monthKey(d));
  }
  return arr; // ja vem do futuro -> passado
}
