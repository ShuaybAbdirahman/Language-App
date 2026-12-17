import React from 'react';
import { motion } from 'motion/react';

/**
 * Pure geometric academy emblem with bold 2026+ blue, yellow, red, and emerald accents.
 */
export const GeometricAcademyArt: React.FC<{ className?: string }> = ({ className = '' }) => (
  <svg
    viewBox="0 0 320 220"
    className={className}
    aria-hidden="true"
    fill="none"
  >
    <defs>
      <linearGradient id="lmHeroGrad" x1="0" y1="0" x2="320" y2="220" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#0F172A" />
        <stop offset="50%" stopColor="#1D4ED8" />
        <stop offset="100%" stopColor="#0284C7" />
      </linearGradient>
      <linearGradient id="lmYellowStroke" x1="60" y1="30" x2="260" y2="190" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FACC15" />
        <stop offset="100%" stopColor="#F59E0B" />
      </linearGradient>
      <linearGradient id="lmRedAccent" x1="200" y1="30" x2="290" y2="140" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#EF4444" />
        <stop offset="100%" stopColor="#F97316" />
      </linearGradient>
    </defs>
    <rect width="320" height="220" rx="24" fill="url(#lmHeroGrad)" />
    <g opacity="0.22" stroke="#93C5FD" strokeWidth="1.2">
      <circle cx="160" cy="110" r="88" />
      <circle cx="160" cy="110" r="62" />
      <polygon points="160,22 236,66 236,154 160,198 84,154 84,66" />
      <line x1="20" y1="110" x2="300" y2="110" />
      <line x1="160" y1="12" x2="160" y2="208" />
    </g>
    <motion.path
      d="M108 70 L108 150 L174 150"
      stroke="#FFFFFF"
      strokeWidth="11"
      strokeLinecap="round"
      strokeLinejoin="round"
      initial={{ pathLength: 0 }}
      animate={{ pathLength: 1 }}
      transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
    />
    <motion.path
      d="M154 78 L186 114 L214 78 L214 150"
      stroke="url(#lmYellowStroke)"
      strokeWidth="10"
      strokeLinecap="round"
      strokeLinejoin="round"
      initial={{ pathLength: 0 }}
      animate={{ pathLength: 1 }}
      transition={{ duration: 0.95, delay: 0.12, ease: [0.16, 1, 0.3, 1] }}
    />
    <circle cx="252" cy="60" r="10" fill="url(#lmRedAccent)" />
    <circle cx="72" cy="162" r="7" fill="#FACC15" />
    <circle cx="254" cy="162" r="6" fill="#10B981" />
  </svg>
);

export const AnimatedProgressRing: React.FC<{
  percent: number;
  size?: number;
  strokeWidth?: number;
  label: string;
  accentColor?: string;
}> = ({ percent, size = 84, strokeWidth = 8, label, accentColor = '#2563EB' }) => {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (clamped / 100) * circumference;

  return (
    <div className="relative inline-flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          className="text-slate-200 dark:text-slate-800"
        />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={accentColor}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          initial={{ strokeDashoffset: circumference }}
          animate={{ strokeDashoffset: dashOffset }}
          transition={{ duration: 0.75, ease: [0.16, 1, 0.3, 1] }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-mono-nums text-base font-extrabold text-slate-900 dark:text-white leading-none">
          {clamped}%
        </span>
        <span className="mt-1 text-[10px] font-bold text-slate-500 dark:text-slate-400">
          {label}
        </span>
      </div>
    </div>
  );
};

export const WeeklyStudyChart: React.FC<{ minutes: number[] }> = ({ minutes }) => {
  const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const values = minutes.length === 7 ? minutes : [15, 25, 20, 35, 30, 40, 25];
  const maxVal = Math.max(45, ...values);
  const barPalette = [
    'from-blue-600 to-sky-400',
    'from-amber-500 to-yellow-400',
    'from-red-600 to-rose-400',
    'from-emerald-600 to-teal-400',
    'from-blue-600 to-indigo-400',
    'from-amber-500 to-yellow-400',
    'from-red-500 to-amber-400',
  ];

  return (
    <div className="w-full" aria-label="Weekly study minutes chart">
      <div className="grid grid-cols-7 gap-2 items-end h-36 pt-4">
        {values.map((val, idx) => {
          const heightPct = Math.max(10, Math.round((val / maxVal) * 100));
          return (
            <div key={days[idx]} className="flex flex-col items-center justify-end h-full gap-2">
              <span className="font-mono-nums text-[11px] font-bold text-slate-500 dark:text-slate-400">
                {val}m
              </span>
              <div className="w-full max-w-[34px] flex-1 flex items-end bg-slate-100 dark:bg-slate-800/70 rounded-lg overflow-hidden">
                <motion.div
                  initial={{ scaleY: 0 }}
                  animate={{ scaleY: 1 }}
                  transition={{ duration: 0.45, delay: idx * 0.04, ease: [0.16, 1, 0.3, 1] }}
                  style={{ height: `${heightPct}%`, transformOrigin: 'bottom' }}
                  className={`w-full rounded-t-lg bg-gradient-to-t ${barPalette[idx % barPalette.length]}`}
                />
              </div>
              <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
                {days[idx]}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};
