import React from 'react';
import { Sun, CalendarRange, Calendar } from 'lucide-react';
import { Language } from '../i18n/translations';
import { playSelectSound } from '../services/audioService';

export type TimeHorizon = 'today' | 'week' | 'month';

interface HorizonSwitcherBarProps {
  activeHorizon: TimeHorizon;
  onSelectHorizon: (horizon: TimeHorizon) => void;
  monthLabel: string;
  weekNumber: number;
  todayExpenseCount: number;
  weekExpenseCount: number;
  monthExpenseCount: number;
  lang: Language;
  compact?: boolean;
}

export const HorizonSwitcherBar: React.FC<HorizonSwitcherBarProps> = ({
  activeHorizon,
  onSelectHorizon,
  monthLabel,
  weekNumber,
  todayExpenseCount,
  weekExpenseCount,
  monthExpenseCount,
  lang,
  compact = false,
}) => {
  const isAr = lang === 'ar';

  const items: Array<{
    id: TimeHorizon;
    label: string;
    sub: string;
    count: number;
    icon: React.ReactNode;
  }> = [
    {
      id: 'today',
      label: isAr ? 'اليوم' : "Aujourd'hui",
      sub: isAr ? 'الاستقبال' : 'Réception',
      count: todayExpenseCount,
      icon: <Sun className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'week',
      label: isAr ? 'الأسبوع' : 'Semaine',
      sub: isAr ? `أسبوع ${weekNumber}` : `S${weekNumber}`,
      count: weekExpenseCount,
      icon: <CalendarRange className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'month',
      label: isAr ? 'الشهر' : 'Mois',
      sub: monthLabel,
      count: monthExpenseCount,
      icon: <Calendar className="w-4 h-4 shrink-0" />,
    },
  ];

  return (
    <div
      style={{ borderColor: 'var(--fin-border)' }}
      className={`bg-white/82 dark:bg-[#111827]/82 backdrop-blur-sm border rounded-2xl p-1.5 flex items-center justify-between gap-2 no-print transition-colors duration-500 ${
        compact ? '' : 'shadow-2xs'
      }`}
    >
      <div
        role="tablist"
        aria-label={isAr ? 'نطاق العرض الزمني' : 'Horizon temporel'}
        className="grid grid-cols-3 gap-1.5 flex-1"
      >
        {items.map((item) => {
          const isActive = activeHorizon === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => {
                if (!isActive) {
                  playSelectSound();
                  onSelectHorizon(item.id);
                }
              }}
              className={`tactile-touch min-h-[42px] px-1.5 sm:px-4 py-1.5 rounded-xl flex items-center justify-center gap-1 sm:gap-2 transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 ${
                isActive
                  ? 'fin-primary-bg text-white font-extrabold shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80 font-bold'
              }`}
            >
              <span
                style={!isActive ? { color: 'var(--fin-text-accent)' } : undefined}
                className={isActive ? 'text-white/90' : ''}
              >
                {item.icon}
              </span>
              <span className="text-[11px] sm:text-sm truncate">{item.label}</span>
              <span
                className={`hidden sm:inline text-[11px] font-mono tabular-nums ${
                  isActive ? 'text-white/80' : 'text-slate-400 dark:text-slate-500'
                }`}
              >
                · {item.count}
              </span>
            </button>
          );
        })}
      </div>

      <div className="hidden lg:flex items-center gap-2 px-3 text-xs text-slate-500 dark:text-slate-400 border-s border-slate-200 dark:border-slate-800 shrink-0 font-mono tabular-nums">
        <span className="font-sans font-semibold text-slate-700 dark:text-slate-200">
          {items.find((i) => i.id === activeHorizon)?.sub}
        </span>
      </div>
    </div>
  );
};
