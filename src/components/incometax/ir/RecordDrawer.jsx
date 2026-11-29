import { useEffect, useState } from 'react';
import { Trash2, Save } from 'lucide-react';
import { Button, Spinner } from '../../ui';
import { toast } from '../../../lib/toast.js';
import { Drawer, MoneyInput, TextInput, Sel, Lbl, Notice } from './ui.jsx';

// Painel lateral genérico de edição — fields: [{ k, l, t: text|money|date|select|number|textarea|check, options:[[v,l]], hint, full }]
export function RecordDrawer({ open, onClose, title, fields, value, onSave, onDelete, notice, extra }) {
  const [f, setF] = useState({}); const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) setF(value || {}); }, [open, value]);
  const set = (k) => (v) => setF((s) => ({ ...s, [k]: v }));
  async function save() { setBusy(true); try { await onSave(f); onClose(); } catch (e) { if (e?.message) toast.error(e.message); } finally { setBusy(false); } }
  return (
    <Drawer open={open} onClose={onClose} title={title}
      footer={<>{onDelete && value?.id && <Button variant="ghost" className="!text-rose-500 mr-auto" onClick={async () => { if (window.confirm('Excluir este registro?')) { await onDelete(value); onClose(); } }}><Trash2 className="w-4 h-4" /> Excluir</Button>}<Button variant="outline" onClick={onClose}>Cancelar</Button><Button onClick={save} disabled={busy}>{busy ? <Spinner className="w-4 h-4" /> : <Save className="w-4 h-4" />} Salvar</Button></>}>
      {notice && <Notice className="mb-4">{notice}</Notice>}
      <div className="grid grid-cols-2 gap-3">
        {fields.map((x) => (
          <Lbl key={x.k} label={x.l} hint={x.hint} className={x.full || x.t === 'textarea' ? 'col-span-2' : ''}>
            {x.t === 'money' ? <MoneyInput value={f[x.k]} onChange={set(x.k)} />
              : x.t === 'select' ? <Sel value={f[x.k] ?? ''} onChange={(e) => set(x.k)(e.target.value)} className="w-full">{x.options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Sel>
                : x.t === 'textarea' ? <textarea value={f[x.k] ?? ''} onChange={(e) => set(x.k)(e.target.value)} rows={3} className="w-full rounded-xl bg-black/[.03] dark:bg-white/[.04] ring-1 ring-[hsl(var(--border))] px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-sky-400/60" />
                  : x.t === 'check' ? <label className="flex items-center gap-2 h-10 text-sm"><input type="checkbox" checked={!!f[x.k]} onChange={(e) => set(x.k)(e.target.checked)} /> {x.checkLabel || 'Sim'}</label>
                    : <TextInput type={x.t === 'date' ? 'date' : x.t === 'number' ? 'number' : x.t === 'month' ? 'month' : 'text'} value={f[x.k] ?? ''} onChange={(e) => set(x.k)(x.t === 'number' ? e.target.value : e.target.value)} placeholder={x.ph} />}
          </Lbl>
        ))}
      </div>
      {extra && <div className="mt-4">{extra(f, setF)}</div>}
    </Drawer>
  );
}
