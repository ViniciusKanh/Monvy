import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Info, CheckCircle2, AlertTriangle, Clock, Ban } from 'lucide-react';
import { formatBRL as formatCurrency } from '../../../lib/utils.js';

export const money = (v) => formatCurrency(Number(v) || 0);
export const moneyC = (c) => formatCurrency((Number(c) || 0) / 100);
export const pct = (v, d = 1) => `${(Number.isFinite(v) ? v : 0).toFixed(d).replace('.', ',')}%`;
export const brDate = (d) => (d ? String(d).slice(0, 10).split('-').reverse().join('/') : '—');
export const mkLabel = (mk) => { const [y, m] = String(mk).split('-'); return m ? `${['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'][Number(m) - 1]}/${y}` : mk; };

const TONE = {
  emerald: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 ring-emerald-400/40',
  amber: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 ring-amber-400/40',
  rose: 'bg-rose-500/15 text-rose-600 dark:text-rose-300 ring-rose-400/40',
  sky: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 ring-sky-400/40',
  violet: 'bg-violet-500/15 text-violet-700 dark:text-violet-300 ring-violet-400/40',
  slate: 'bg-slate-500/15 text-slate-600 dark:text-slate-300 ring-slate-400/30',
};
export function Chip({ tone = 'slate', children, className = '', title }) {
  return <span title={title} className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold ring-1 whitespace-nowrap ${TONE[tone] || TONE.slate} ${className}`}>{children}</span>;
}
export function StatusChip({ status }) {
  const m = {
    conferido: ['emerald', CheckCircle2, 'Conferido'], pendente: ['amber', Clock, 'Revisar'], revisar: ['amber', AlertTriangle, 'Revisar'],
    validada: ['emerald', CheckCircle2, 'Validada'], potencial: ['sky', Info, 'Potencial'], identificada: ['violet', Info, 'Identificada'], rejeitada: ['slate', Ban, 'Rejeitada'],
  }[status] || ['slate', Info, status || '—'];
  const [tone, Ic, l] = m;
  return <Chip tone={tone}><Ic className="w-3 h-3" />{l}</Chip>;
}

// card de indicador com ícone e brilho na cor do tema
export function Kpi({ icon: Icon, label, value, sub, color = '#34d399', onClick, empty, title }) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag onClick={onClick} title={title} className={`relative overflow-hidden text-left rounded-2xl ring-1 bg-[hsl(var(--card))] p-3.5 min-w-0 ${onClick ? 'hover-lift' : ''}`} style={{ backgroundImage: `linear-gradient(135deg,${color}22,transparent 65%)`, '--tw-ring-color': `${color}55` }}>
      <svg className="absolute right-0 bottom-0 w-2/3 h-9 pointer-events-none opacity-60" viewBox="0 0 200 40" preserveAspectRatio="none" aria-hidden><path d="M0 40 C40 30 70 12 110 20 C150 28 170 8 200 4 L200 40 Z" fill={color} fillOpacity=".14" /></svg>
      <div className="relative flex items-center gap-2.5">
        <span className="w-9 h-9 rounded-xl grid place-items-center shrink-0" style={{ background: `${color}26`, color }}><Icon className="w-[18px] h-[18px]" /></span>
        <p className="text-[11px] text-muted leading-tight">{label}</p>
      </div>
      {empty ? <p className="relative text-xs text-muted mt-2">{empty}</p> : <p className="relative font-display text-xl font-bold mt-2 truncate tabular-nums">{value}</p>}
      {sub && <div className="relative text-[11px] text-muted mt-0.5 truncate">{sub}</div>}
    </Tag>
  );
}

export function MoneyInput({ value, onChange, placeholder = '0,00', className = '', disabled, prefix = 'R$', ...rest }) {
  return (
    <div className={`relative ${className}`}>
      {prefix && <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-muted pointer-events-none">{prefix}</span>}
      <input type="number" step="0.01" min="0" inputMode="decimal" value={value ?? ''} disabled={disabled} onChange={(e) => onChange(e.target.value)} placeholder={placeholder}
        className={`w-full h-10 rounded-xl bg-black/[.03] dark:bg-white/[.04] ring-1 ring-[hsl(var(--border))] focus:ring-2 focus:ring-sky-400/60 outline-none ${prefix ? 'pl-9' : 'pl-3'} pr-3 text-sm tabular-nums disabled:opacity-60`} {...rest} />
    </div>
  );
}
export function TextInput({ className = '', ...rest }) {
  return <input className={`w-full h-10 rounded-xl bg-black/[.03] dark:bg-white/[.04] ring-1 ring-[hsl(var(--border))] focus:ring-2 focus:ring-sky-400/60 outline-none px-3 text-sm ${className}`} {...rest} />;
}
export function Sel({ className = '', children, ...rest }) {
  return <select className={`h-10 rounded-xl bg-[hsl(var(--card))] ring-1 ring-[hsl(var(--border))] focus:ring-2 focus:ring-sky-400/60 outline-none px-3 text-sm ${className}`} {...rest}>{children}</select>;
}
export function Lbl({ label, hint, children, className = '' }) {
  return <label className={`block text-xs font-medium ${className}`}><span className="flex items-center gap-1">{label}{hint && <Info className="w-3 h-3 text-muted" title={hint} />}</span><div className="mt-1">{children}</div></label>;
}

export function Empty({ art, title, text, action, hint }) {
  return (
    <div className="rounded-2xl border-2 border-dashed border-[hsl(var(--border))] p-6 text-center">
      {art && <div className="mx-auto w-fit">{art}</div>}
      <p className="font-semibold mt-2">{title}</p>
      {text && <p className="text-sm text-muted mt-1 max-w-lg mx-auto">{text}</p>}
      {hint && <p className="text-xs text-muted mt-2">{hint}</p>}
      {action && <div className="mt-4 flex justify-center gap-2 flex-wrap">{action}</div>}
    </div>
  );
}

// painel lateral de edição rápida
export function Drawer({ open, onClose, title, children, footer, width = 'max-w-xl' }) {
  useEffect(() => { if (!open) return; const k = (e) => e.key === 'Escape' && onClose?.(); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [open, onClose]);
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-[70] flex justify-end">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <aside role="dialog" aria-modal="true" aria-label={title} className={`relative w-full ${width} h-full bg-[hsl(var(--card))] ring-1 ring-[hsl(var(--border))] shadow-2xl flex flex-col animate-fadeIn`}>
        <header className="px-5 py-4 border-b border-[hsl(var(--border))] flex items-center justify-between gap-3"><h3 className="font-semibold text-lg">{title}</h3><button onClick={onClose} className="p-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10" aria-label="Fechar"><X className="w-5 h-5" /></button></header>
        <div className="flex-1 overflow-y-auto p-5">{children}</div>
        {footer && <footer className="px-5 py-3 border-t border-[hsl(var(--border))] flex justify-end gap-2">{footer}</footer>}
      </aside>
    </div>, document.body);
}

export function Skeleton({ className = 'h-24' }) { return <div className={`rounded-2xl bg-black/[.05] dark:bg-white/[.05] animate-pulse ${className}`} />; }

// tabela compacta com ordenação e paginação
export function DataTable({ columns, rows, empty = 'Nada por aqui.', pageSize = 12, rowKey = (r) => r.id, onRow, minWidth = 640 }) {
  const [sort, setSort] = useState(null); const [page, setPage] = useState(0);
  const sorted = sort ? [...rows].sort((a, b) => { const va = sort.get(a), vb = sort.get(b); return (va > vb ? 1 : va < vb ? -1 : 0) * sort.dir; }) : rows;
  const pages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const slice = sorted.slice(page * pageSize, page * pageSize + pageSize);
  useEffect(() => { if (page >= pages) setPage(0); }, [pages, page]);
  return (
    <div>
      <div className="overflow-x-auto rounded-xl ring-1 ring-[hsl(var(--border))]">
        <table className="w-full text-sm" style={{ minWidth }}>
          <thead><tr className="text-[11px] uppercase tracking-wide text-muted bg-black/[.03] dark:bg-white/[.03]">
            {columns.map((c) => <th key={c.key} className={`px-3 py-2 font-semibold ${c.right ? 'text-right' : 'text-left'} ${c.sort ? 'cursor-pointer select-none hover:text-[hsl(var(--text))]' : ''}`} onClick={c.sort ? () => setSort((s) => ({ get: c.sort, dir: s?.get === c.sort ? -s.dir : -1 })) : undefined} aria-sort={c.sort && sort?.get === c.sort ? (sort.dir > 0 ? 'ascending' : 'descending') : undefined}>{c.label}{c.sort && sort?.get === c.sort ? (sort.dir > 0 ? ' ↑' : ' ↓') : ''}</th>)}
          </tr></thead>
          <tbody className="divide-y divide-[hsl(var(--border))]">
            {slice.length === 0 ? <tr><td colSpan={columns.length} className="px-3 py-6 text-center text-muted">{empty}</td></tr> : slice.map((r) => (
              <tr key={rowKey(r)} onClick={onRow ? () => onRow(r) : undefined} className={`hover:bg-black/[.02] dark:hover:bg-white/[.03] ${onRow ? 'cursor-pointer' : ''}`}>
                {columns.map((c) => <td key={c.key} className={`px-3 py-2.5 ${c.right ? 'text-right tabular-nums' : ''} ${c.className || ''}`}>{c.render ? c.render(r) : r[c.key]}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {pages > 1 && <div className="flex items-center justify-end gap-2 mt-2 text-xs"><button disabled={page === 0} onClick={() => setPage((p) => p - 1)} className="px-2 py-1 rounded-lg ring-1 ring-[hsl(var(--border))] disabled:opacity-40">Anterior</button><span className="text-muted">{page + 1} de {pages}</span><button disabled={page >= pages - 1} onClick={() => setPage((p) => p + 1)} className="px-2 py-1 rounded-lg ring-1 ring-[hsl(var(--border))] disabled:opacity-40">Próxima</button></div>}
    </div>
  );
}

export function Notice({ tone = 'sky', icon: Icon = Info, children, className = '' }) {
  return <div className={`rounded-xl px-3 py-2 text-xs ring-1 flex gap-2 ${TONE[tone]} ${className}`}><Icon className="w-4 h-4 shrink-0 mt-px" /><div className="min-w-0">{children}</div></div>;
}

export function SectionTitle({ icon: Icon, title, subtitle, action, color = '#38bdf8' }) {
  return (
    <div className="flex items-start justify-between gap-3 mb-3 flex-wrap">
      <div className="min-w-0"><h3 className="font-semibold text-lg flex items-center gap-2">{Icon && <Icon className="w-5 h-5 shrink-0" style={{ color }} />}{title}</h3>{subtitle && <p className="text-xs text-muted mt-0.5">{subtitle}</p>}</div>
      {action}
    </div>
  );
}
