import React, { useMemo, useState, useEffect } from 'react';
import {
  Calendar,
  Clock,
  Pencil,
  Check,
  X,
  EyeOff,
} from 'lucide-react';
import { MonthBudget } from '../types/budget';
import { Language } from '../i18n/translations';
import { FinancialThemeState } from '../utils/financialTheme';
import { computePeriodIdentity } from '../utils/periodIdentity';
import { formatToDateStr } from '../utils/budgetUtils';
import { playTapSound, playSuccessSound } from '../services/audioService';
import { SpotlightPersona } from './ExpressiveAvatarSpotlightModal';
import { WeatherDateLocationBadge } from './WeatherDateLocationBadge';

interface PeriodIdentityBannerProps {
  budget: MonthBudget;
  previousBudget: MonthBudget | null;
  financialTheme: FinancialThemeState;
  lang: Language;
  compact?: boolean;
  onSavePeriodName: (monthId: string, nextName: string) => void;
  onOpenPaydayCycle: () => void;
  onOpenMonthManager: () => void;
  onOpenAvatarSpotlight?: (persona: SpotlightPersona) => void;
  showPeriodBackground?: boolean;
  onTogglePureBackgroundMode?: () => void;
  referenceDate?: Date;
}

export const PeriodIdentityBanner: React.FC<PeriodIdentityBannerProps> = ({
  budget,
  financialTheme,
  lang,
  compact = false,
  onSavePeriodName,
  onOpenPaydayCycle,
  onOpenMonthManager,
  showPeriodBackground = true,
  onTogglePureBackgroundMode,
  referenceDate,
}) => {
  const isAr = lang === 'ar';
  const [isEditingName, setIsEditingName] = useState(false);
  const [draftName, setDraftName] = useState('');

  const identity = useMemo(
    () => computePeriodIdentity(budget, null, financialTheme, lang, referenceDate),
    [budget, financialTheme, lang, referenceDate]
  );

  useEffect(() => {
    setIsEditingName(false);
  }, [budget.id]);

  const startEditing = () => {
    playTapSound();
    setDraftName(identity.hasCustomName ? identity.periodName : identity.baseMonthLabel);
    setIsEditingName(true);
  };

  const commitName = () => {
    const trimmed = draftName.trim();
    onSavePeriodName(budget.id, trimmed);
    setIsEditingName(false);
    playSuccessSound();
  };

  const toneBarClasses: Record<typeof identity.emblem.tone, string> = {
    emerald: 'bg-emerald-400',
    teal: 'bg-teal-400',
    sky: 'bg-sky-400',
    amber: 'bg-amber-400',
    rose: 'bg-rose-400',
  };

  const progressBarClass = toneBarClasses[identity.emblem.tone];

  return (
    <section
      aria-label={isAr ? 'معلومات الفترة المالية الحالية' : 'Informations de la période financière'}
      className={`relative z-10 w-full border-b no-print transition-colors duration-500 ${
        showPeriodBackground
          ? 'border-white/15 bg-slate-950/60 backdrop-blur-md'
          : 'border-slate-800 bg-slate-900 dark:bg-slate-950'
      }`}
    >
      <div
        className={`w-full mx-auto flex flex-col justify-between ${
          compact
            ? 'max-w-xl px-3 sm:px-4 py-2 gap-1.5'
            : 'max-w-[1440px] px-3.5 sm:px-6 lg:px-8 py-2 sm:py-2.5 gap-2'
        }`}
      >
        <div className="flex items-start sm:items-center justify-between gap-3">
          {/* Start Zone: Period Title & Exact Start/End Dates */}
          <div className="min-w-0 flex-1 space-y-1">
            {/* Editable Financial Month / Period Name */}
            {isEditingName ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  commitName();
                }}
                className="flex items-center gap-1.5 flex-wrap"
              >
                <input
                  type="text"
                  value={draftName}
                  onChange={(e) => setDraftName(e.target.value)}
                  maxLength={48}
                  autoFocus
                  placeholder={identity.baseMonthLabel}
                  aria-label={isAr ? 'تسمية الشهر المالي' : 'Nom du mois financier'}
                  className="h-9 px-3 text-sm font-bold text-slate-900 bg-white border border-emerald-400 rounded-xl focus:outline-none min-w-[180px] max-w-[280px]"
                />
                <button
                  type="submit"
                  className="h-9 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  aria-label={isAr ? 'حفظ التسمية' : 'Enregistrer'}
                >
                  <Check className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setIsEditingName(false)}
                  className="h-9 px-2.5 rounded-xl bg-white/20 hover:bg-white/30 text-white text-xs font-bold inline-flex items-center cursor-pointer"
                  aria-label={isAr ? 'إلغاء' : 'Annuler'}
                >
                  <X className="w-4 h-4" />
                </button>
              </form>
            ) : (
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => {
                    playTapSound();
                    onOpenMonthManager();
                  }}
                  className="text-start text-base sm:text-xl font-black tracking-tight text-white hover:text-emerald-200 transition-colors truncate max-w-full cursor-pointer"
                  title={isAr ? 'إدارة واختيار الأشهر المالية' : 'Gérer les périodes financières'}
                >
                  {identity.periodName}
                </button>

                <button
                  type="button"
                  onClick={startEditing}
                  title={isAr ? 'تعديل تسمية الشهر المالي' : 'Renommer la période'}
                  aria-label={isAr ? 'تعديل تسمية الشهر المالي' : 'Renommer la période'}
                  className="p-1.5 rounded-lg bg-white/12 hover:bg-white/25 text-white/85 hover:text-white transition-colors cursor-pointer shrink-0"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Exact Start & End Dates + Countdown + Weather Badge */}
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-200">
              <button
                type="button"
                onClick={() => {
                  playTapSound();
                  onOpenPaydayCycle();
                }}
                title={isAr ? 'تعديل تاريخ بداية ونهاية هذه الفترة المالية' : 'Modifier les dates du cycle'}
                className="inline-flex items-center gap-1.5 font-semibold text-white hover:text-emerald-200 transition-colors cursor-pointer"
              >
                <Calendar className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                <span className="font-mono tabular-nums font-bold">
                  {identity.startDateFormatted}
                </span>
                <span className="text-white/55 font-normal">→</span>
                <span className="font-mono tabular-nums font-bold">
                  {identity.endDateFormatted}
                </span>
              </button>

              <span className="text-white/35">·</span>

              <span className="inline-flex items-center gap-1 font-mono tabular-nums text-[11.5px] text-slate-200">
                <Clock className="w-3.5 h-3.5 text-white/70 shrink-0" />
                {identity.isPastCycle
                  ? isAr
                    ? 'فترة منتهية'
                    : 'Période clôturée'
                  : identity.isFutureCycle
                  ? isAr
                    ? `تبدأ خلال ${identity.totalDays} ي`
                    : `À venir (${identity.totalDays}j)`
                  : isAr
                  ? `متبقي ${identity.daysRemaining} من ${identity.totalDays} يوم`
                  : `${identity.daysRemaining}j / ${identity.totalDays}j`}
              </span>

              <WeatherDateLocationBadge
                lang={lang}
                todayDate={formatToDateStr(referenceDate || new Date())}
                showDate
                showConditionLabel
                variant="banner"
              />
            </div>
          </div>

          {/* End Zone: Hide UI Pure Background Button */}
          {showPeriodBackground && onTogglePureBackgroundMode && (
            <button
              type="button"
              onClick={() => {
                playTapSound();
                onTogglePureBackgroundMode();
              }}
              title={
                isAr
                  ? 'إخفاء الكتابة والبطاقات وإظهار الخلفية المتحركة فقط'
                  : 'Masquer l’interface pour afficher le fond animé seul'
              }
              aria-label={
                isAr
                  ? 'إخفاء الكتابة والبطاقات وإظهار الخلفية المتحركة فقط'
                  : 'Masquer l’interface pour afficher le fond animé seul'
              }
              className="tactile-touch h-7 px-2.5 rounded-lg bg-white/12 hover:bg-white/22 border border-white/20 text-white/90 hover:text-white text-[10.5px] font-bold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
            >
              <EyeOff className="w-3 h-3 shrink-0" />
              <span>{isAr ? 'خلفية' : 'Fond'}</span>
            </button>
          )}
        </div>

        {/* Full-Width Cycle Progress Hairline */}
        <div className="h-1 w-full rounded-full bg-white/15 overflow-hidden">
          <div
            style={{ width: `${identity.cycleProgressPct}%` }}
            className={`h-full rounded-full transition-all duration-500 ${progressBarClass}`}
          />
        </div>
      </div>
    </section>
  );
};
