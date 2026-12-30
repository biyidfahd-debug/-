import React from 'react';
import { ShoppingBasket, Calendar, ArrowRight, ArrowLeft, AlertCircle, CheckCircle2, Volume2, SlidersHorizontal } from 'lucide-react';
import { MonthBudget } from '../types/budget';
import { formatMAD, getActiveFinancialWeek, resolveExpenseWeekNumber, formatToDateStr, parseDateStrLocal, isFoodExpense, getEnvelopeSpendingProgress } from '../utils/budgetUtils';
import { Language } from '../i18n/translations';
import { playTapSound, speakText } from '../services/audioService';

interface CurrentWeekBannerProps {
  currentBudget: MonthBudget;
  lang: Language;
  onNavigateToWeeklyFood?: () => void;
  onOpenEditWeeks?: () => void;
  compact?: boolean;
}

export const CurrentWeekBanner: React.FC<CurrentWeekBannerProps> = ({
  currentBudget,
  lang,
  onNavigateToWeeklyFood,
  onOpenEditWeeks,
  compact = false,
}) => {
  const { items, expenses } = currentBudget;

  const { activeWeek } = getActiveFinancialWeek(currentBudget, lang);
  const currentWeekNumber = activeWeek.weekNumber;
  const endDateStr = activeWeek.endDate;
  const weekLabel = activeWeek.label;

  // Find weekly food item or main groceries
  const foodItem =
    items.find((i) => i.isWeeklyFood) ||
    items.find(
      (i) =>
        i.name.includes('التغذية') ||
        i.name.includes('أكل') ||
        i.name.toLowerCase().includes('alimentation') ||
        i.name.toLowerCase().includes('nourriture')
    );

  const totalFoodBudget = foodItem ? foodItem.allocatedAmount : 2000;
  const weeklyAllocation = foodItem?.weeklyAllocation || [
    Math.round(totalFoodBudget * 0.25),
    Math.round(totalFoodBudget * 0.25),
    Math.round(totalFoodBudget * 0.25),
    Math.round(totalFoodBudget * 0.25),
  ];

  const thisWeekAllocated = weeklyAllocation[currentWeekNumber - 1] || Math.round(totalFoodBudget / 4);

  // Food expenses for the active week (including direct/unlinked food expenses)
  const thisWeekFoodExpenses = expenses.filter((e) => {
    const resolvedWk = e.weekNumber || resolveExpenseWeekNumber(e.date, currentBudget);
    return resolvedWk === currentWeekNumber && isFoodExpense(e, foodItem, items);
  });

  // All expenses (food + non-food) automatically tagged into this week
  const thisWeekAllExpenses = expenses.filter((e) => {
    const resolvedWk = e.weekNumber || resolveExpenseWeekNumber(e.date, currentBudget);
    return resolvedWk === currentWeekNumber;
  });
  const thisWeekAllSpent = thisWeekAllExpenses.reduce((sum, e) => sum + e.amount, 0);

  const thisWeekSpent = thisWeekFoodExpenses.reduce((sum, e) => sum + e.amount, 0);
  const thisWeekRemaining = thisWeekAllocated - thisWeekSpent;
  const isOverspent = thisWeekRemaining < 0;
  const weekProgress = getEnvelopeSpendingProgress(thisWeekSpent, thisWeekAllocated, lang);

  // Days left in current week:
  const todayStr = formatToDateStr(new Date());
  const endDateTime = parseDateStrLocal(endDateStr).getTime();
  const todayTime = parseDateStrLocal(todayStr).getTime();
  const daysLeftInWeek = Math.max(1, Math.round((endDateTime - todayTime) / (1000 * 60 * 60 * 24)) + 1);
  const dailyAllowance = thisWeekRemaining > 0 ? Math.round(thisWeekRemaining / daysLeftInWeek) : 0;

  const handleReadWeekStatus = () => {
    playTapSound();
    const textAr = `أخي فهد، نحن الآن في الأسبوع ${currentWeekNumber} المالي (من ${weekLabel}). مخصص التغذية لهذا الأسبوع هو ${thisWeekAllocated} درهم. صرفت منه ${thisWeekSpent} درهم، والمتبقي هو ${thisWeekRemaining} درهم. المعدل اليومي المتاح هو ${dailyAllowance} درهم لليوم.`;
    const textFr = `Frère Fahd, nous sommes dans la semaine financière ${currentWeekNumber} (${weekLabel}). Budget alloué : ${thisWeekAllocated} MAD. Dépensé : ${thisWeekSpent} MAD. Reste : ${thisWeekRemaining} MAD. Soit ${dailyAllowance} MAD par jour.`;
    speakText(lang === 'ar' ? textAr : textFr, lang);
  };

  return (
    <div className={`bg-gradient-to-r from-emerald-900/90 via-teal-900/90 to-slate-900 text-white rounded-2xl border border-emerald-500/30 shadow-md overflow-hidden relative ${compact ? 'p-3.5' : 'p-4 sm:p-5'}`}>
      {/* Decorative background glow */}
      <div className="absolute top-0 right-0 -mr-16 -mt-16 w-36 h-36 bg-emerald-500/10 rounded-full blur-2xl pointer-events-none" />

      <div className="relative z-10 flex flex-col gap-3">
        {/* Top Header Row */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 flex items-center justify-center shrink-0">
              <ShoppingBasket className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-extrabold text-sm sm:text-base text-white flex items-center gap-1.5">
                  <span>{lang === 'ar' ? `الأسبوع ${currentWeekNumber} الحالي` : `Semaine ${currentWeekNumber} en cours`}</span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                    {lang === 'ar' ? 'النشط الآن ⚡' : 'Actif ⚡'}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={handleReadWeekStatus}
                  title={lang === 'ar' ? 'استماع لتقرير الأسبوع صوتياً' : 'Écouter le statut'}
                  aria-label={lang === 'ar' ? 'استماع لتقرير الأسبوع صوتياً' : 'Écouter le statut'}
                  className="w-8 h-8 rounded-lg flex items-center justify-center text-emerald-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                </button>
              </div>
              <p className="text-[11px] text-emerald-200/80 font-mono tabular-nums mt-0.5 flex items-center gap-1">
                <Calendar className="w-3 h-3 text-emerald-400 shrink-0" />
                <span>{weekLabel}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {onOpenEditWeeks && (
              <button
                type="button"
                onClick={() => {
                  playTapSound();
                  onOpenEditWeeks();
                }}
                title={lang === 'ar' ? 'تعديل تواريخ وميزانية الأسابيع يدوياً' : 'Modifier les semaines manuellement'}
                className="min-h-[34px] text-[11px] font-bold text-emerald-200 hover:text-white bg-emerald-800/60 hover:bg-emerald-700/80 px-2.5 py-1.5 rounded-xl transition-all flex items-center gap-1 border border-emerald-400/30 shrink-0 active:scale-95 cursor-pointer"
              >
                <SlidersHorizontal className="w-3 h-3 text-emerald-300" />
                <span className="hidden sm:inline">{lang === 'ar' ? 'تعديل الأسابيع' : 'Ajuster'}</span>
              </button>
            )}

            {onNavigateToWeeklyFood && (
              <button
                type="button"
                onClick={() => {
                  playTapSound();
                  onNavigateToWeeklyFood();
                }}
                className="min-h-[34px] text-xs font-bold text-emerald-300 hover:text-white bg-white/10 hover:bg-white/20 px-2.5 py-1.5 rounded-xl transition-all flex items-center gap-1 border border-white/10 shrink-0 active:scale-95 cursor-pointer"
              >
                <span className="hidden sm:inline">{lang === 'ar' ? 'تفاصيل أظرفة الأسابيع' : 'Détails'}</span>
                <span className="sm:hidden">{lang === 'ar' ? 'تفاصيل' : 'Voir'}</span>
                {lang === 'ar' ? <ArrowLeft className="w-3.5 h-3.5" /> : <ArrowRight className="w-3.5 h-3.5" />}
              </button>
            )}
          </div>
        </div>

        {/* Numbers Metric Grid */}
        <div className="grid grid-cols-3 gap-2 py-2 bg-black/20 px-2.5 rounded-xl border border-white/5">
          <div>
            <div className="text-[10px] text-emerald-200/70">{lang === 'ar' ? 'مخصص الأسبوع' : 'Alloué'}</div>
            <div className="font-mono tabular-nums font-bold text-xs sm:text-sm text-white">
              {formatMAD(thisWeekAllocated, lang)}
            </div>
          </div>

          <div>
            <div className="text-[10px] text-emerald-200/70">{lang === 'ar' ? 'المصروف الفعلي' : 'Dépensé'}</div>
            <div className="font-mono tabular-nums font-bold text-xs sm:text-sm text-amber-300">
              {formatMAD(thisWeekSpent, lang)}
            </div>
          </div>

          <div>
            <div className="text-[10px] text-emerald-200/70">{lang === 'ar' ? 'المتبقي للأسبوع' : 'Reste'}</div>
            <div className={`font-mono tabular-nums font-extrabold text-xs sm:text-sm ${isOverspent ? 'text-rose-400' : 'text-emerald-400'}`}>
              {formatMAD(thisWeekRemaining, lang)}
            </div>
          </div>
        </div>

        {/* Dynamic Progress Bar & Pace Note (<50% Green, 50-80% Orange, >80% Red) */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-mono font-bold tabular-nums text-emerald-100">
              {lang === 'ar'
                ? `نسبة الإنفاق: ${weekProgress.displayPct}%`
                : `Dépenses : ${weekProgress.displayPct}%`}
            </span>
            <span
              className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                weekProgress.zone === 'red'
                  ? 'bg-rose-500/25 text-rose-200 border border-rose-400/40'
                  : weekProgress.zone === 'orange'
                  ? 'bg-orange-500/25 text-orange-200 border border-orange-400/40'
                  : 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/40'
              }`}
            >
              {weekProgress.statusLabel} ({weekProgress.rangeHint})
            </span>
          </div>
          <div
            role="progressbar"
            aria-valuenow={Math.min(100, weekProgress.displayPct)}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={lang === 'ar' ? `تقدم إنفاق الأسبوع ${currentWeekNumber}` : `Progression semaine ${currentWeekNumber}`}
            className="relative w-full bg-white/15 h-2.5 rounded-full overflow-hidden p-0.5"
          >
            <div
              className={`h-full transition-all duration-500 rounded-full ${
                weekProgress.zone === 'red'
                  ? 'bg-rose-500'
                  : weekProgress.zone === 'orange'
                  ? 'bg-orange-400'
                  : 'bg-emerald-400'
              }`}
              style={{ width: `${weekProgress.fillWidthPct}%` }}
            />
            <span
              className="absolute inset-y-0 start-1/2 w-[1.5px] bg-white/30 pointer-events-none"
              aria-hidden="true"
            />
            <span
              className="absolute inset-y-0 start-[80%] w-[1.5px] bg-white/35 pointer-events-none"
              aria-hidden="true"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-emerald-100/90 font-medium">
            <span className="flex items-center gap-1">
              {isOverspent ? (
                <>
                  <AlertCircle className="w-3 h-3 text-rose-400" />
                  <span className="text-rose-300">{lang === 'ar' ? 'تم تجاوز ميزانية التغذية لهذا الأسبوع' : 'Budget alimentaire dépassé'}</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                  <span>
                    {lang === 'ar'
                      ? `المعدل الآمن للتغذية: ${dailyAllowance} د.م/يوم (متبقي ${daysLeftInWeek} أيام)`
                      : `Rythme alim. : ${dailyAllowance} MAD/j (${daysLeftInWeek} j restants)`}
                  </span>
                </>
              )}
            </span>
            <span className="font-mono text-[10px] text-emerald-300">
              {lang === 'ar'
                ? `إجمالي كل مصاريف الأسبوع ${currentWeekNumber}: ${formatMAD(thisWeekAllSpent, lang)} (${thisWeekAllExpenses.length})`
                : `Total Sem. ${currentWeekNumber} (toutes cat.) : ${formatMAD(thisWeekAllSpent, lang)}`}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
