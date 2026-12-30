import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  Volume2,
  Square,
  Sparkles,
  Plus,
  ShoppingBasket,
  Landmark,
  AlertTriangle,
  Layers,
  ShieldCheck,
} from 'lucide-react';
import { MonthBudget } from '../types/budget';
import { Language } from '../i18n/translations';
import {
  formatMAD,
  getActiveFinancialWeek,
  getFinancialCountdown,
  isFoodExpense,
  resolveExpenseWeekNumber,
  splitTotalEvenlyInto4,
  getBudgetTotalResources,
  getBudgetRemainingBalance,
  getVariableSafeDailyMetrics,
} from '../utils/budgetUtils';
import { playTapSound, playGuidanceCueSound, speakText, stopSpeaking } from '../services/audioService';

export type SpotlightPersona = 'coach' | 'food';

interface ExpressiveAvatarSpotlightModalProps {
  isOpen: boolean;
  persona: SpotlightPersona;
  currentBudget: MonthBudget;
  pendingTasksCount: number;
  lang: Language;
  isPausedByModal?: boolean;
  onOpen?: (persona?: SpotlightPersona) => void;
  onClose: () => void;
  onQuickAddExpense: () => void;
  onOpenBankWithdrawal?: () => void;
  onOpenEnvelopes?: () => void;
  onOpenWeeklyFood?: () => void;
  onSwitchPersona?: (next: SpotlightPersona) => void;
}

/**
 * Quiet, stationary, on-demand Smart Financial Companion dock & popover.
 * Replaces the old top-walking banner so it never crowds or interrupts the workspace.
 */
export const ExpressiveAvatarSpotlightModal: React.FC<ExpressiveAvatarSpotlightModalProps> = ({
  isOpen,
  persona,
  currentBudget,
  pendingTasksCount,
  lang,
  isPausedByModal = false,
  onOpen,
  onClose,
  onQuickAddExpense,
  onOpenBankWithdrawal,
  onOpenEnvelopes,
  onOpenWeeklyFood,
  onSwitchPersona,
}) => {
  const isAr = lang === 'ar';
  const [isSpeakingNow, setIsSpeakingNow] = useState(false);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!isOpen) {
      stopSpeaking();
      setIsSpeakingNow(false);
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      stopSpeaking();
      setIsSpeakingNow(false);
    };
  }, [isOpen]);

  const salary = Math.max(1, getBudgetTotalResources(currentBudget));
  const remaining = getBudgetRemainingBalance(currentBudget);
  const remainingPct = Math.round((remaining / salary) * 100);
  const countdown = getFinancialCountdown(currentBudget, lang);
  const dailyMetrics = getVariableSafeDailyMetrics(currentBudget, lang);
  const safeDaily = dailyMetrics.effectiveDailyCap;

  const foodItem =
    currentBudget.items.find((i) => i.isWeeklyFood) ||
    currentBudget.items.find(
      (i) => i.name.includes('التغذية') || i.name.toLowerCase().includes('alimentation')
    );
  const foodBudget = Math.max(1, foodItem?.allocatedAmount || 2000);
  const { activeWeek } = getActiveFinancialWeek(currentBudget, lang);
  const split4 =
    foodItem?.weeklyAllocation?.length === 4
      ? foodItem.weeklyAllocation
      : splitTotalEvenlyInto4(foodBudget);
  const weekAlloc = split4[activeWeek.weekNumber - 1] ?? 500;
  const weekFoodSpent = currentBudget.expenses
    .filter(
      (e) =>
        (e.weekNumber || resolveExpenseWeekNumber(e.date, currentBudget)) === activeWeek.weekNumber &&
        isFoodExpense(e, foodItem, currentBudget.items)
    )
    .reduce((s, e) => s + (Number(e.amount) || 0), 0);
  const weekFoodRem = weekAlloc - weekFoodSpent;

  const isCritical = persona === 'coach' ? remaining <= 0 || remainingPct < 15 : weekFoodRem <= 0;
  const isCaution = persona === 'coach' ? remainingPct < 35 : weekFoodRem < weekAlloc * 0.25;

  const overallAlert = remaining <= 0 || remainingPct < 15 || weekFoodRem <= 0;
  const overallCaution = remainingPct < 35 || weekFoodRem < weekAlloc * 0.25;

  const spotlightCuePlayedRef = useRef(false);
  useEffect(() => {
    if (!isOpen) {
      spotlightCuePlayedRef.current = false;
      return;
    }
    if (spotlightCuePlayedRef.current) return;
    spotlightCuePlayedRef.current = true;
    playGuidanceCueSound(overallAlert ? 'urgent' : overallCaution ? 'warning' : 'positive');
  }, [isOpen, overallAlert, overallCaution]);

  // Hide completely whenever another modal/sheet is active so it never overlaps forms
  if (isPausedByModal && !isOpen) return null;

  const toneClasses = isCritical
    ? {
        headerBg: 'bg-rose-950 text-white border-rose-800/60',
        statusText: 'text-rose-200',
        ring: 'border-rose-400/70 bg-rose-950/95 text-rose-100',
      }
    : isCaution
    ? {
        headerBg: 'bg-amber-950 text-white border-amber-800/60',
        statusText: 'text-amber-200',
        ring: 'border-amber-400/70 bg-amber-950/95 text-amber-100',
      }
    : {
        headerBg: 'bg-[#0B2E2B] text-white border-teal-800/60',
        statusText: 'text-emerald-200',
        ring: 'border-emerald-400/60 bg-[#0B2E2B]/95 text-emerald-100',
      };

  const headline =
    persona === 'coach'
      ? isCritical
        ? isAr
          ? 'انتباه: السيولة في منطقة الحماية'
          : 'Alerte : zone de protection'
        : isCaution
        ? isAr
          ? `راقب الوتيرة · سقف اليوم ${formatMAD(safeDaily, lang)}`
          : `Vigilance · Plafond ${formatMAD(safeDaily, lang)}/j`
        : isAr
        ? `توازن جيد · المتبقي ${formatMAD(remaining, lang)}`
        : `Équilibre sain · Reste ${formatMAD(remaining, lang)}`
      : isCritical
      ? isAr
        ? `قُفّة الأسبوع ${activeWeek.weekNumber} قاربت النفاد`
        : `Qoffa S${activeWeek.weekNumber} presque épuisée`
      : isCaution
      ? isAr
        ? `متبقي التغذية: ${formatMAD(weekFoodRem, lang)}`
        : `Reste alimentation : ${formatMAD(weekFoodRem, lang)}`
      : isAr
      ? `قُفّة الأسبوع مطمئنة (${formatMAD(weekFoodRem, lang)})`
      : `Qoffa sereine (${formatMAD(weekFoodRem, lang)})`;

  const messageBody =
    persona === 'coach'
      ? isCritical
        ? isAr
          ? `الرصيد المتبقي ${formatMAD(remaining, lang)} لـ ${countdown.daysRemainingInMonth} يوم — ركّز على الأساسيات أو اسحب سيولة محدودة.`
          : `Solde ${formatMAD(remaining, lang)} pour ${countdown.daysRemainingInMonth} jours.`
        : isCaution
        ? isAr
          ? `المتاح ${formatMAD(remaining, lang)} (${remainingPct}%) · ${
              pendingTasksCount > 0 ? `${pendingTasksCount} مهام اليوم متبقية` : 'حافظ على السقف اليومي'
            }.`
          : `Disponible ${formatMAD(remaining, lang)} (${remainingPct}%).`
        : isAr
        ? `بحوزتك ${formatMAD(remaining, lang)} (${remainingPct}%) وسقفك اليومي الآمن هو ${formatMAD(safeDaily, lang)}.`
        : `${formatMAD(remaining, lang)} (${remainingPct}%) · Plafond sûr ${formatMAD(safeDaily, lang)}/j.`
      : isAr
      ? `تم صرف ${formatMAD(weekFoodSpent, lang)} من أصل ${formatMAD(weekAlloc, lang)} في الأسبوع ${activeWeek.weekNumber}.`
      : `${formatMAD(weekFoodSpent, lang)} dépensés sur ${formatMAD(weekAlloc, lang)} cette semaine.`;

  const handleToggleSpeak = () => {
    if (isSpeakingNow) {
      stopSpeaking();
      setIsSpeakingNow(false);
      return;
    }
    setIsSpeakingNow(true);
    speakText(`${headline}. ${messageBody}`, lang, () => setIsSpeakingNow(false), true);
  };

  return (
    <div
      className="fixed bottom-[74px] sm:bottom-[76px] end-3 sm:end-5 z-[42] no-print flex flex-col items-end gap-2.5 pointer-events-none"
      aria-live="polite"
    >
      {/* Expanded Quiet Smart Popover Card (Only on user demand, stationary, compact) */}
      {isOpen && (
        <div
          role="dialog"
          aria-label={isAr ? 'المساعد المالي الذكي' : 'Assistant financier discret'}
          className="smart-companion-pop pointer-events-auto w-[min(350px,calc(100vw-24px))] rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden"
        >
          {/* Compact Header */}
          <div className={`px-3.5 py-2.5 border-b flex items-center justify-between gap-2 ${toneClasses.headerBg}`}>
            <div className="flex items-center gap-2 min-w-0">
              {isCritical ? (
                <AlertTriangle className="w-4 h-4 text-rose-300 shrink-0" />
              ) : isCaution ? (
                <Sparkles className="w-4 h-4 text-amber-300 shrink-0" />
              ) : (
                <ShieldCheck className="w-4 h-4 text-emerald-300 shrink-0" />
              )}
              <span className="text-xs font-black truncate">
                {persona === 'coach'
                  ? isAr
                    ? 'المستشار المالي الذكي'
                    : 'Conseiller financier'
                  : isAr
                  ? 'أمين قُفّة الأسبوع'
                  : 'Suivi Qoffa semaine'}
              </span>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={handleToggleSpeak}
                title={isSpeakingNow ? (isAr ? 'إيقاف الصوت' : 'Arrêter') : isAr ? 'استماع للنصيحة' : 'Écouter'}
                aria-label={isSpeakingNow ? (isAr ? 'إيقاف الصوت' : 'Arrêter') : isAr ? 'استماع للنصيحة' : 'Écouter'}
                className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                  isSpeakingNow ? 'bg-rose-500 text-white' : 'bg-white/10 hover:bg-white/20 text-white'
                }`}
              >
                {isSpeakingNow ? <Square className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  playTapSound();
                  stopSpeaking();
                  onClose();
                }}
                aria-label={isAr ? 'إغلاق' : 'Fermer'}
                className="w-8 h-8 rounded-lg bg-white/10 hover:bg-rose-500/80 text-white flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Persona Switcher Segmented Tabs */}
          {onSwitchPersona && (
            <div className="px-3.5 pt-3">
              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/90">
                <button
                  type="button"
                  onClick={() => {
                    playTapSound();
                    stopSpeaking();
                    setIsSpeakingNow(false);
                    onSwitchPersona('coach');
                  }}
                  className={`min-h-[34px] rounded-lg text-[11px] font-extrabold transition-colors cursor-pointer ${
                    persona === 'coach'
                      ? 'bg-white dark:bg-slate-900 text-teal-800 dark:text-emerald-300 shadow-2xs'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {isAr ? 'توازن الميزانية' : 'Équilibre budget'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    playTapSound();
                    stopSpeaking();
                    setIsSpeakingNow(false);
                    onSwitchPersona('food');
                  }}
                  className={`min-h-[34px] rounded-lg text-[11px] font-extrabold transition-colors cursor-pointer ${
                    persona === 'food'
                      ? 'bg-white dark:bg-slate-900 text-teal-800 dark:text-emerald-300 shadow-2xs'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {isAr ? `قُفّة الأسبوع ${activeWeek.weekNumber}` : `Qoffa S${activeWeek.weekNumber}`}
                </button>
              </div>
            </div>
          )}

          {/* Body Insight & Tabular Metrics */}
          <div className="p-3.5 space-y-3">
            <div>
              <p className="text-xs sm:text-sm font-black text-slate-900 dark:text-white leading-snug">
                {headline}
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed mt-1">
                {messageBody}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2 text-center">
              <div className="rounded-xl bg-slate-50 dark:bg-slate-900/80 border border-slate-200/80 dark:border-slate-800 px-2.5 py-2">
                <p className="text-[10.5px] font-bold text-slate-500 dark:text-slate-400">
                  {persona === 'coach'
                    ? isAr
                      ? 'السقف اليومي الآمن'
                      : 'Plafond sûr / j'
                    : isAr
                    ? 'متبقي التغذية'
                    : 'Reste alimentation'}
                </p>
                <p className="text-xs sm:text-sm font-black font-mono tabular-nums text-teal-800 dark:text-emerald-400 mt-0.5">
                  {persona === 'coach'
                    ? formatMAD(safeDaily, lang)
                    : formatMAD(weekFoodRem, lang)}
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 dark:bg-slate-900/80 border border-slate-200/80 dark:border-slate-800 px-2.5 py-2">
                <p className="text-[10.5px] font-bold text-slate-500 dark:text-slate-400">
                  {persona === 'coach'
                    ? isAr
                      ? 'الأيام المتبقية'
                      : 'Jours restants'
                    : isAr
                    ? 'المصروف بالأسبوع'
                    : 'Dépensé semaine'}
                </p>
                <p className="text-xs sm:text-sm font-black font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">
                  {persona === 'coach'
                    ? `${countdown.daysRemainingInMonth} ${isAr ? 'يوم' : 'j'}`
                    : formatMAD(weekFoodSpent, lang)}
                </p>
              </div>
            </div>

            {/* Quick Contextual Actions */}
            <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => {
                  playTapSound();
                  stopSpeaking();
                  onClose();
                  onQuickAddExpense();
                }}
                className="tactile-touch flex-1 min-h-[38px] px-3 rounded-xl bg-teal-700 hover:bg-teal-600 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{isAr ? 'مصروف' : 'Dépense'}</span>
              </button>

              {persona === 'coach' && onOpenBankWithdrawal && (
                <button
                  type="button"
                  onClick={() => {
                    playTapSound();
                    stopSpeaking();
                    onClose();
                    onOpenBankWithdrawal();
                  }}
                  className="tactile-touch min-h-[38px] px-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Landmark className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                  <span>{isAr ? 'سحب' : 'Retrait'}</span>
                </button>
              )}

              {onOpenWeeklyFood && (
                <button
                  type="button"
                  onClick={() => {
                    playTapSound();
                    stopSpeaking();
                    onClose();
                    onOpenWeeklyFood();
                  }}
                  className="tactile-touch min-h-[38px] px-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <ShoppingBasket className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>{isAr ? 'التغذية' : 'Alim.'}</span>
                </button>
              )}

              {onOpenEnvelopes && persona === 'coach' && (
                <button
                  type="button"
                  onClick={() => {
                    playTapSound();
                    stopSpeaking();
                    onClose();
                    onOpenEnvelopes();
                  }}
                  className="tactile-touch min-h-[38px] px-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Layers className="w-3.5 h-3.5 text-teal-600 dark:text-emerald-400" />
                  <span>{isAr ? 'الأظرفة' : 'Enveloppes'}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Minimal, Quiet Corner Trigger Button (Stationary, 44x44px, zero clutter) */}
      <button
        type="button"
        onClick={() => {
          playTapSound();
          if (isOpen) {
            stopSpeaking();
            onClose();
          } else if (onOpen) {
            const suggested: SpotlightPersona =
              weekFoodRem <= weekAlloc * 0.25 ? 'food' : 'coach';
            onOpen(suggested);
          }
        }}
        title={
          isOpen
            ? isAr
              ? 'إغلاق المساعد الذكي'
              : 'Fermer'
            : isAr
            ? 'نصيحة ومتابعة ذكية للميزانية'
            : 'Conseil & suivi budget'
        }
        aria-label={
          isOpen
            ? isAr
              ? 'إغلاق المساعد الذكي'
              : 'Fermer'
            : isAr
            ? 'نصيحة ومتابعة ذكية للميزانية'
            : 'Conseil & suivi budget'
        }
        aria-expanded={isOpen}
        className={`pointer-events-auto tactile-touch w-11 h-11 rounded-2xl border shadow-lg backdrop-blur-md flex items-center justify-center transition-transform active:scale-95 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 ${
          isOpen
            ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border-slate-700 dark:border-slate-300'
            : overallAlert
            ? 'bg-rose-700 hover:bg-rose-600 text-white border-rose-400/70'
            : overallCaution
            ? 'bg-amber-600 hover:bg-amber-500 text-white border-amber-300/70'
            : 'bg-[#0B2E2B]/95 hover:bg-teal-800 text-emerald-300 border-emerald-400/50'
        }`}
      >
        {isOpen ? (
          <X className="w-4 h-4" />
        ) : overallAlert ? (
          <AlertTriangle className="w-4 h-4" />
        ) : (
          <Sparkles className="w-4 h-4" />
        )}
      </button>
    </div>
  );
};
