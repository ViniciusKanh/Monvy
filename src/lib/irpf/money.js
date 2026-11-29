// Aritmética monetária em CENTAVOS inteiros — evita erros de ponto flutuante.
// Toda conta fiscal do Monvy passa por aqui; a interface só converte na borda.

// "1.234,56" | "1234.56" | 1234.56 → 123456
export function toCents(v) {
  if (v == null || v === '') return 0;
  if (typeof v === 'number') return Number.isFinite(v) ? Math.round(v * 100) : 0;
  let s = String(v).trim().replace(/[R$\s]/g, '');
  if (!s) return 0;
  const neg = /^-|\(.*\)$/.test(s);
  s = s.replace(/[()-]/g, '');
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  const x = Number(s);
  if (!Number.isFinite(x)) return 0;
  return (neg ? -1 : 1) * Math.round(x * 100);
}
export const fromCents = (c) => Math.round(Number(c) || 0) / 100;

// arredondamento comercial (meio para cima) de um valor fracionário em centavos
export const roundHalfUp = (x) => (x >= 0 ? Math.floor(x + 0.5) : -Math.floor(-x + 0.5));

// aplica alíquota em % (ex.: 7.5) sobre centavos, com arredondamento ao centavo
export function pctOf(cents, pct) {
  // pct com até 4 casas → inteiro em "pontos de 0,0001%"
  const bp = Math.round(Number(pct) * 10000);
  return roundHalfUp((cents * bp) / 1_000_000);
}
// multiplica centavos por um fator decimal exato (ex.: 0.133145)
export function mulFactor(cents, factor) {
  const f = Math.round(Number(factor) * 1e9);
  return roundHalfUp((cents * f) / 1e9);
}
export const sum = (arr, f = (x) => x) => arr.reduce((s, x) => s + (Math.round(f(x)) || 0), 0);
export const clamp0 = (c) => Math.max(0, c);
export const minC = (...a) => Math.min(...a);
export const maxC = (...a) => Math.max(...a);

export function brl(cents) {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(fromCents(cents));
}
export const pctStr = (v, d = 2) => `${(Number.isFinite(v) ? v : 0).toFixed(d).replace('.', ',')}%`;
