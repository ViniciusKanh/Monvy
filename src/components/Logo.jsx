import { useId } from 'react';

// Identidade Monvy: "M" arredondado cuja perna direita sobe como uma linha de
// crescimento, com três barras ascendentes (verde) — dark e light.
export function LogoMark({ className = 'w-9 h-9', tone = 'dark' }) {
  const id = useId().replace(/:/g, '');
  const m = tone === 'light' ? [`#0b1330`, `#1e2a5a`] : ['#ffffff', '#bae6fd'];
  return (
    <svg viewBox="0 0 64 64" className={className} fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden>
      <defs>
        <linearGradient id={`m${id}`} x1="10" y1="54" x2="54" y2="10" gradientUnits="userSpaceOnUse"><stop stopColor={m[0]} /><stop offset="1" stopColor={m[1]} /></linearGradient>
        <linearGradient id={`b${id}`} x1="0" y1="56" x2="0" y2="26" gradientUnits="userSpaceOnUse"><stop stopColor="#10b981" /><stop offset="1" stopColor="#2dd4bf" /></linearGradient>
      </defs>
      <path d="M13 51 V15 L30.5 35 L51 13" stroke={`url(#m${id})`} strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="29" y="42" width="7" height="11" rx="2.2" fill={`url(#b${id})`} />
      <rect x="38.5" y="35" width="7" height="18" rx="2.2" fill={`url(#b${id})`} />
      <rect x="48" y="28" width="7" height="25" rx="2.2" fill={`url(#b${id})`} />
    </svg>
  );
}

// Ícone do app (tile arredondado) — dark (padrão) ou light.
export function LogoTile({ className = 'w-10 h-10', tone = 'dark', mark = 'w-[70%] h-[70%]' }) {
  return (
    <span className={`inline-flex items-center justify-center shrink-0 rounded-[28%] ${tone === 'light' ? 'bg-white ring-1 ring-slate-200 shadow-md' : 'bg-gradient-to-br from-[#0b1330] via-[#101a44] to-[#1e1b4b] ring-1 ring-cyan-400/40 shadow-[0_0_18px_-4px_rgba(34,211,238,.55)]'} ${className}`}>
      <LogoMark className={mark} tone={tone === 'light' ? 'light' : 'dark'} />
    </span>
  );
}

export function Wordmark({ light = true, className = '' }) {
  return (
    <span className={`font-display font-extrabold tracking-tight leading-none ${className}`}>
      <span className={light ? 'text-white' : 'text-[#0b1330] dark:text-white'}>Mon</span>
      <span className="bg-gradient-to-r from-cyan-400 via-sky-500 to-violet-500 bg-clip-text text-transparent">vy</span>
    </span>
  );
}

// Logo completo. light = sobre fundo escuro. tagline = "GESTÃO FINANCEIRA".
export function Logo({ size = 'md', light = true, tagline = false, stacked = false }) {
  const S = { sm: ['w-8 h-8', 'text-xl', 'text-[7px]'], md: ['w-10 h-10', 'text-2xl', 'text-[8.5px]'], lg: ['w-14 h-14', 'text-4xl', 'text-[11px]'] }[size] || ['w-10 h-10', 'text-2xl', 'text-[8.5px]'];
  return (
    <div className={`flex ${stacked ? 'flex-col items-center text-center gap-1.5' : 'items-center gap-2.5'}`}>
      <LogoTile className={S[0]} tone={light ? 'dark' : 'light'} />
      <div className="min-w-0">
        <Wordmark light={light} className={S[1]} />
        {tagline && <p className={`${S[2]} font-semibold tracking-[0.32em] mt-1 ${light ? 'text-slate-400' : 'text-slate-500'}`}>GESTÃO FINANCEIRA</p>}
      </div>
    </div>
  );
}
