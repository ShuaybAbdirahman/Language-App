import React from 'react';
import { motion } from 'motion/react';

/**
 * Pure geometric & calligraphic-inspired abstract emblem (zero photography/people).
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
        <stop offset="0%" stopColor="#1E1B4B" />
        <stop offset="55%" stopColor="#1D4ED8" />
        <stop offset="100%" stopColor="#6D28D9" />
      </linearGradient>
      <linearGradient id="lmGoldStroke" x1="60" y1="30" x2="260" y2="190" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FBBF24" />
        <stop offset="100%" stopColor="#F59E0B" />
      </linearGradient>
    </defs>
    <rect width="320" height="220" rx="24" fill="url(#lmHeroGrad)" />
    <g opacity="0.18" stroke="#93C5FD" strokeWidth="1">
      <circle cx="160" cy="110" r="88" />
      <circle cx="160" cy="110" r="62" />
      <polygon points="160,22 236,66 236,154 160,198 84,154 84,66" />
      <line x1="20" y1="110" x2="300" y2="110" />
      <line x1="160" y1="12" x2="160" y2="208" />
    </g>
    <motion.path
      d="M112 72 L112 148 L178 148"
      stroke="#F8FAFC"
      strokeWidth="10"
      strokeLinecap="round"
      strokeLinejoin="round"
      initial={{ pathLength: 0 }}
      animate={{ pathLength: 1 }}
      transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
    />
    <motion.path
      d="M156 80 L188 114 L214 80 L214 148"
      stroke="url(#lmGoldStroke)"
      strokeWidth="9"
      strokeLinecap="round"
      strokeLinejoin="round"
      initial={{ pathLength: 0 }}
      animate={{ pathLength: 1 }}
      transition={{ duration: 1.0, delay: 0.15, ease: [0.16, 1, 0.3, 1] }}
    />
    <circle cx="246" cy="64" r="8" fill="#38BDF8" />
    <circle cx="74" cy="160" r="5" fill="#FBBF24" opacity="0.85" />
  </svg>
);

export const AnimatedProgressRing: React.FC<{
  percent: number;
  size?: number;
  strokeWidth?: number;
  label: string;
  accentColor?: string;
}> = ({ percent, size = 84, strokeWidth = 7, label, accentColor = '#3B82F6' }) => {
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
          transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-mono-nums text-base font-bold text-slate-900 dark:text-white leading-none">
          {clamped}%
        </span>
        <span className="mt-1 text-[10px] font-medium text-slate-500 dark:text-slate-400">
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

  return (
    <div className="w-full" aria-label="Weekly study minutes chart">
      <div className="grid grid-cols-7 gap-2 items-end h-36 pt-4">
        {values.map((val, idx) => {
          const heightPct = Math.max(8, Math.round((val / maxVal) * 100));
          const isToday = idx === values.length - 1;
          return (
            <div key={days[idx]} className="flex flex-col items-center justify-end h-full gap-2">
              <span className="font-mono-nums text-[11px] text-slate-500 dark:text-slate-400">
                {val}m
              </span>
              <div className="w-full max-w-[34px] flex-1 flex items-end bg-slate-100 dark:bg-slate-800/70 rounded-lg overflow-hidden">
                <motion.div
                  initial={{ scaleY: 0 }}
                  animate={{ scaleY: 1 }}
                  transition={{ duration: 0.45, delay: idx * 0.04, ease: [0.16, 1, 0.3, 1] }}
                  style={{ height: `${heightPct}%`, transformOrigin: 'bottom' }}
                  className={`w-full rounded-t-lg ${
                    isToday
                      ? 'bg-gradient-to-t from-amber-500 to-amber-400'
                      : 'bg-gradient-to-t from-blue-600 to-indigo-500'
                  }`}
                />
              </div>
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                {days[idx]}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};
