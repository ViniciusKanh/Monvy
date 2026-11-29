// Ilustrações do módulo de Imposto de Renda (SVG próprio, sem marcas de terceiros).
function Defs({ id }) {
  return (
    <defs>
      <linearGradient id={`${id}-doc`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#e0f2fe" /><stop offset="1" stopColor="#a5b4fc" /></linearGradient>
      <linearGradient id={`${id}-blue`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#38bdf8" /><stop offset="1" stopColor="#6366f1" /></linearGradient>
      <linearGradient id={`${id}-vio`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#a78bfa" /><stop offset="1" stopColor="#d946ef" /></linearGradient>
      <linearGradient id={`${id}-grn`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#34d399" /><stop offset="1" stopColor="#06b6d4" /></linearGradient>
      <filter id={`${id}-glow`} x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="4" result="b" /><feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
    </defs>
  );
}
const Lines = ({ x, y, w, n = 4, gap = 9, color = '#6366f1' }) => <g>{Array.from({ length: n }, (_, i) => <rect key={i} x={x} y={y + i * gap} width={w - (i % 2) * w * 0.3} height="4" rx="2" fill={color} opacity=".55" />)}</g>;

export function IrpfHeroArt({ className = 'w-96 h-40' }) {
  const id = 'irh';
  return (
    <svg viewBox="0 0 420 170" className={className} aria-hidden>
      <Defs id={id} />
      <ellipse cx="230" cy="158" rx="170" ry="9" fill="#38bdf8" opacity=".18" />
      {/* escudo */}
      <g filter={`url(#${id}-glow)`} transform="translate(70 38)">
        <path d="M44 0 L88 16 V56 C88 86 66 104 44 114 C22 104 0 86 0 56 V16 Z" fill={`url(#${id}-blue)`} opacity=".95" />
        <path d="M24 56 l14 15 28-32" stroke="#ecfeff" strokeWidth="9" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </g>
      {/* documento IRPF */}
      <g transform="translate(176 10) rotate(8)">
        <rect width="110" height="138" rx="12" fill={`url(#${id}-doc)`} />
        <rect x="0" y="0" width="110" height="34" rx="12" fill={`url(#${id}-blue)`} />
        <text x="55" y="24" textAnchor="middle" fontFamily="system-ui,sans-serif" fontWeight="900" fontSize="19" fill="#fff">IRPF</text>
        <Lines x={14} y={48} w={80} n={6} gap={13} color="#4f46e5" />
      </g>
      <g transform="translate(212 46) rotate(14)" opacity=".85"><rect width="92" height="110" rx="10" fill="#c7d2fe" opacity=".6" /></g>
      {/* calculadora */}
      <g transform="translate(296 66) rotate(-8)">
        <rect width="70" height="88" rx="12" fill={`url(#${id}-vio)`} />
        <rect x="9" y="9" width="52" height="18" rx="4" fill="#ede9fe" opacity=".9" />
        {[0, 1, 2].map((r) => [0, 1, 2].map((cc) => <rect key={`${r}${cc}`} x={10 + cc * 18} y={34 + r * 16} width="13" height="11" rx="3" fill="#f5f3ff" opacity=".85" />))}
      </g>
      {/* porcentagem */}
      <g transform="translate(366 30)"><rect width="42" height="42" rx="11" fill="#d946ef" /><text x="21" y="29" textAnchor="middle" fontFamily="system-ui" fontWeight="900" fontSize="22" fill="#fff">%</text></g>
      {/* nuvem de upload */}
      <g transform="translate(318 8)" filter={`url(#${id}-glow)`}><path d="M10 26 a12 12 0 0 1 4-23 a16 16 0 0 1 30 4 a10 10 0 0 1 2 19 Z" fill="#38bdf8" /><path d="M28 24 V12 m-6 6 l6-6 6 6" stroke="#fff" strokeWidth="3" fill="none" strokeLinecap="round" /></g>
      <circle cx="160" cy="24" r="3" fill="#67e8f9" /><circle cx="40" cy="70" r="2" fill="#c4b5fd" /><circle cx="402" cy="110" r="2.5" fill="#67e8f9" />
    </svg>
  );
}

export function DarfArt({ className = 'w-60 h-28' }) {
  const id = 'drf';
  return (
    <svg viewBox="0 0 260 120" className={className} aria-hidden>
      <Defs id={id} />
      <g transform="translate(18 26)"><rect width="74" height="74" rx="14" fill={`url(#${id}-vio)`} /><rect x="0" y="0" width="74" height="20" rx="10" fill="#7c3aed" />{[0, 1, 2].map((r) => [0, 1, 2, 3].map((cc) => <rect key={`${r}${cc}`} x={8 + cc * 16} y={28 + r * 14} width="10" height="9" rx="2" fill="#f5f3ff" opacity={r === 1 && cc === 2 ? 1 : 0.55} />))}<circle cx="60" cy="64" r="14" fill="#2563eb" /><path d="M53 64 l5 5 9-10" stroke="#fff" strokeWidth="3.5" fill="none" strokeLinecap="round" /></g>
      <g transform="translate(110 8) rotate(8)"><rect width="96" height="104" rx="10" fill={`url(#${id}-doc)`} /><rect width="96" height="28" rx="10" fill={`url(#${id}-blue)`} /><text x="48" y="20" textAnchor="middle" fontFamily="system-ui" fontWeight="900" fontSize="16" fill="#fff">DARF</text><Lines x={12} y={40} w={70} n={3} gap={11} color="#4338ca" />{Array.from({ length: 18 }, (_, i) => <rect key={i} x={12 + i * 4} y={80} width={i % 3 ? 2 : 3} height="16" fill="#1e293b" />)}</g>
      <g transform="translate(212 20)"><rect width="34" height="44" rx="6" fill="#e0e7ff" transform="rotate(-10)" /><Lines x={6} y={10} w={20} n={3} gap={8} color="#6366f1" /></g>
    </svg>
  );
}

export function MarketArt({ className = 'w-60 h-32' }) {
  const id = 'mkt';
  return (
    <svg viewBox="0 0 260 140" className={className} aria-hidden>
      <Defs id={id} />
      <g transform="translate(20 10) skewY(-4)"><rect width="150" height="96" rx="10" fill="#0f172a" stroke="#38bdf8" strokeOpacity=".6" />
        {[18, 30, 22, 44, 36, 58, 50, 70].map((h, i) => <g key={i}><line x1={18 + i * 16} x2={18 + i * 16} y1={84 - h - 8} y2={84 - h + 18} stroke={i % 3 === 2 ? '#f472b6' : '#34d399'} strokeWidth="1.5" /><rect x={14 + i * 16} y={84 - h} width="8" height="14" rx="1.5" fill={i % 3 === 2 ? '#f472b6' : '#34d399'} /></g>)}
        <path d="M12 72 L44 58 L74 64 L104 38 L138 22" stroke="#38bdf8" strokeWidth="2.5" fill="none" filter={`url(#${id}-glow)`} /></g>
      <rect x="80" y="112" width="30" height="8" rx="2" fill="#334155" />
      {[0, 1, 2, 3].map((i) => <ellipse key={i} cx="200" cy={118 - i * 11} rx="30" ry="9" fill={i % 2 ? '#2563eb' : '#3b82f6'} stroke="#93c5fd" strokeOpacity=".6" />)}
      {[0, 1, 2].map((i) => <ellipse key={i} cx="236" cy={124 - i * 11} rx="20" ry="7" fill={i % 2 ? '#7c3aed' : '#a855f7'} />)}
    </svg>
  );
}

export function FolderArt({ className = 'w-40 h-28' }) {
  const id = 'fld';
  return (
    <svg viewBox="0 0 170 120" className={className} aria-hidden>
      <Defs id={id} />
      <path d="M14 30 h48 l12 12 h82 v66 a8 8 0 0 1-8 8 H22 a8 8 0 0 1-8-8 Z" fill={`url(#${id}-blue)`} opacity=".9" />
      <g transform="translate(40 14) rotate(-6)"><rect width="60" height="74" rx="8" fill={`url(#${id}-doc)`} /><Lines x={9} y={14} w={42} n={4} gap={10} color="#4f46e5" /></g>
      <g transform="translate(86 20) rotate(8)"><rect width="52" height="64" rx="8" fill="#ede9fe" /><text x="26" y="40" textAnchor="middle" fontFamily="system-ui" fontWeight="800" fontSize="14" fill="#7c3aed">PDF</text></g>
      <path d="M14 56 h142 v52 a8 8 0 0 1-8 8 H22 a8 8 0 0 1-8-8 Z" fill="#1d4ed8" opacity=".85" />
      <circle cx="140" cy="96" r="13" fill="#10b981" /><path d="M134 96 l4 4 8-9" stroke="#fff" strokeWidth="3" fill="none" strokeLinecap="round" />
    </svg>
  );
}

export function BotArt({ className = 'w-20 h-20' }) {
  const id = 'bot';
  return (
    <svg viewBox="0 0 90 90" className={className} aria-hidden>
      <Defs id={id} />
      <circle cx="45" cy="48" r="34" fill="#a855f7" opacity=".18" />
      <rect x="18" y="26" width="54" height="42" rx="18" fill={`url(#${id}-doc)`} />
      <rect x="25" y="36" width="40" height="20" rx="10" fill="#1e1b4b" />
      <circle cx="37" cy="46" r="4" fill="#67e8f9" filter={`url(#${id}-glow)`} /><circle cx="53" cy="46" r="4" fill="#67e8f9" filter={`url(#${id}-glow)`} />
      <line x1="45" y1="26" x2="45" y2="16" stroke="#c4b5fd" strokeWidth="3" /><circle cx="45" cy="13" r="4" fill="#d946ef" />
      <path d="M68 18 l2 5 5 2 -5 2 -2 5 -2-5 -5-2 5-2 Z" fill="#f0abfc" />
    </svg>
  );
}

export function ReportArt({ className = 'w-56 h-28' }) {
  const id = 'rpt';
  return (
    <svg viewBox="0 0 240 120" className={className} aria-hidden>
      <Defs id={id} />
      <g transform="translate(30 30)" filter={`url(#${id}-glow)`}><path d="M34 0 L68 12 V42 C68 66 50 80 34 88 C18 80 0 66 0 42 V12 Z" fill={`url(#${id}-blue)`} /><path d="M18 44 l11 11 22-24" stroke="#fff" strokeWidth="7" fill="none" strokeLinecap="round" strokeLinejoin="round" /></g>
      <g transform="translate(112 6) rotate(6)"><rect width="88" height="108" rx="10" fill={`url(#${id}-doc)`} /><rect width="88" height="26" rx="10" fill={`url(#${id}-blue)`} /><text x="44" y="18" textAnchor="middle" fontFamily="system-ui" fontWeight="900" fontSize="14" fill="#fff">IRPF</text><Lines x={12} y={36} w={64} n={6} gap={11} color="#4338ca" /></g>
      <g transform="translate(176 40) rotate(14)"><rect width="56" height="70" rx="8" fill="#c7d2fe" opacity=".7" /></g>
    </svg>
  );
}
