import { NavLink, Link } from 'react-router-dom';
import { NAV_GROUPS } from '../lib/screens.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useLang } from '../context/LangContext.jsx';
import { Logo, LogoTile } from '../components/Logo.jsx';
import { LogOut, ChevronsLeft } from 'lucide-react';
import { cn } from '../lib/utils.js';

// Sidebar recolhível: expandida (240px) ou só ícones (76px). Ctrl+B alterna.
export function Sidebar({ onNavigate, collapsed = false, onToggle }) {
  const { user, logout, canAccess } = useAuth();
  const { t } = useLang();
  const name = user?.full_name || t('ui.user');
  const role = user?.role === 'admin' ? t('ui.role_admin') : t('ui.role_user');

  return (
    <div className={cn('relative h-full flex flex-col text-slate-300 transition-[width] duration-300 ease-out border-r border-white/5', collapsed ? 'w-[76px]' : 'w-60')}
      style={{ background: 'radial-gradient(120% 40% at 0% 0%,rgba(34,211,238,.10),transparent 60%),radial-gradient(120% 40% at 100% 100%,rgba(139,92,246,.12),transparent 60%),linear-gradient(180deg,#080d1f,#0d1433)' }}>
      {onToggle && (
        <button onClick={onToggle} aria-label={collapsed ? 'Expandir menu' : 'Recolher menu'} title={`${collapsed ? 'Expandir' : 'Recolher'} menu (Ctrl+B)`}
          className="absolute -right-3 top-8 z-10 w-6 h-6 rounded-full grid place-items-center bg-[#111b3f] ring-1 ring-cyan-400/50 text-cyan-300 hover:text-white hover:bg-cyan-500/30 shadow-[0_0_12px_rgba(34,211,238,.45)] transition">
          <ChevronsLeft className={cn('w-3.5 h-3.5 transition-transform duration-300', collapsed && 'rotate-180')} />
        </button>
      )}

      <Link to="/" onClick={onNavigate} className={cn('block py-4 transition-all', collapsed ? 'px-0 flex justify-center' : 'px-4')} aria-label="Monvy — início">
        {collapsed ? <LogoTile className="w-11 h-11" /> : <Logo size="md" tagline />}
      </Link>

      <Link to="/configuracoes" onClick={onNavigate} title={collapsed ? `${name} · ${role}` : 'Meu perfil'}
        className={cn('group mb-3 rounded-2xl flex items-center transition hover:bg-white/[.07]', collapsed ? 'mx-auto p-1' : 'mx-3 p-2.5 gap-3 bg-white/[.04] ring-1 ring-white/10')}>
        <span className="relative shrink-0 p-[2px] rounded-full bg-gradient-to-br from-cyan-400 via-sky-500 to-violet-500">
          {user?.photo_url
            ? <img src={user.photo_url} alt={name} className={cn('rounded-full object-cover bg-[#0b1330] ring-2 ring-[#0b1330]', collapsed ? 'w-10 h-10' : 'w-11 h-11')} />
            : <span className={cn('rounded-full bg-[#0b1330] grid place-items-center text-cyan-200 font-bold', collapsed ? 'w-10 h-10' : 'w-11 h-11')}>{name.slice(0, 1).toUpperCase()}</span>}
          <span className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-emerald-400 ring-2 ring-[#0b1330]" />
        </span>
        {!collapsed && (
          <span className="min-w-0">
            <span className="block text-sm font-semibold text-white truncate">{name}</span>
            <span className="block text-[11px] text-cyan-300/90 truncate">{role}</span>
          </span>
        )}
      </Link>

      <nav className={cn('flex-1 overflow-y-auto overflow-x-hidden pb-4 space-y-3', collapsed ? 'px-2.5' : 'px-3')}>
        {NAV_GROUPS.map((group) => {
          const items = group.items.filter((it) => (!it.adminOnly || user?.role === 'admin') && canAccess(it.key));
          if (!items.length) return null;
          return (
            <div key={group.label}>
              {collapsed ? <div className="mx-3 my-2 h-px bg-white/10" /> : <p className="px-3 text-[10px] font-bold tracking-widest text-slate-500 mb-1.5">{t('group.' + group.label, group.label).toUpperCase()}</p>}
              <div className="space-y-0.5">
                {items.map((it) => {
                  const label = t('nav.' + it.key, it.label);
                  return (
                    <NavLink key={it.key} to={it.path} end={it.path === '/'} onClick={onNavigate} title={collapsed ? label : undefined} aria-label={label}
                      className={({ isActive }) => cn(
                        'relative flex items-center rounded-xl text-[13px] font-medium transition',
                        collapsed ? 'justify-center h-10' : 'gap-3 px-3 py-[7px]',
                        isActive ? 'bg-gradient-to-r from-cyan-500/20 to-violet-500/10 text-cyan-200 ring-1 ring-cyan-400/30' : 'text-slate-400 hover:text-white hover:bg-white/5'
                      )}>
                      {({ isActive }) => (<>
                        {isActive && <span className="absolute left-0 top-2 bottom-2 w-[3px] rounded-full bg-gradient-to-b from-cyan-400 to-violet-500" />}
                        <it.icon className="w-[18px] h-[18px] shrink-0" />
                        {!collapsed && <span className="truncate">{label}</span>}
                      </>)}
                    </NavLink>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      <button onClick={logout} title={collapsed ? t('ui.logout') : undefined}
        className={cn('m-3 flex items-center rounded-xl text-sm font-medium text-slate-400 hover:text-white hover:bg-white/5', collapsed ? 'justify-center h-10' : 'gap-3 px-3 py-2.5')}>
        <LogOut className="w-[18px] h-[18px]" /> {!collapsed && t('ui.logout')}
      </button>
    </div>
  );
}
