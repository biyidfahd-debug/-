import React, { useState, useEffect, useRef } from 'react';
import { X, Calendar, Check, Info, Landmark, RotateCcw } from 'lucide-react';
import { MonthBudget } from '../types/budget';
import {
  getBudgetCycleBounds,
  getBudgetCycleRangeLabel,
  getFinancialCycleRange,
  getFinancialWeeks,
  getMonthId,
  getMonthLabel,
  parseMonthId,
} from '../utils/budgetUtils';
import { Language, TRANSLATIONS } from '../i18n/translations';

export interface PerMonthPaydayConfig {
  paydayStartDay: number;
  paydayCycleDirection: 'starts_on_payday' | 'ends_on_payday';
  customCycleStartDate?: string;
  customCycleEndDate?: string;
}

interface PaydayCycleModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentBudget: MonthBudget;
  allMonths?: Record<string, MonthBudget>;
  onSavePaydayStart: (day: number, direction?: 'starts_on_payday' | 'ends_on_payday') => void;
  onSavePaydayForMonth?: (monthId: string, config: PerMonthPaydayConfig) => void;
  onOpenPaydayArrival?: (targetMonthId: string) => void;
  lang: Language;
}

export const PaydayCycleModal: React.FC<PaydayCycleModalProps> = ({
  isOpen,
  onClose,
  currentBudget,
  allMonths,
  onSavePaydayStart,
  onSavePaydayForMonth,
  onOpenPaydayArrival,
  lang,
}) => {
  const t = TRANSLATIONS[lang];

  const [selectedMonthId, setSelectedMonthId] = useState<string>(currentBudget.id);
  const [selectedDay, setSelectedDay] = useState<number>(currentBudget.paydayStartDay || 1);
  const [selectedDirection, setSelectedDirection] = useState<'starts_on_payday' | 'ends_on_payday'>(
    currentBudget.paydayCycleDirection || 'starts_on_payday'
  );
  const [useCustomDates, setUseCustomDates] = useState<boolean>(
    Boolean(currentBudget.customCycleStartDate && currentBudget.customCycleEndDate)
  );
  const [customStartDate, setCustomStartDate] = useState<string>(
    currentBudget.customCycleStartDate || ''
  );
  const [customEndDate, setCustomEndDate] = useState<string>(
    currentBudget.customCycleEndDate || ''
  );
  const wasOpenRef = useRef(false);

  const hydrateMonth = (mId: string) => {
    const targetB = (allMonths && allMonths[mId]) || (mId === currentBudget.id ? currentBudget : undefined);
    const { year: y, month: m } = parseMonthId(mId);
    const day = targetB?.paydayStartDay || currentBudget.paydayStartDay || 1;
    const dir = targetB?.paydayCycleDirection || currentBudget.paydayCycleDirection || 'starts_on_payday';
    const hasCustom = Boolean(
      targetB?.customCycleStartDate &&
        targetB?.customCycleEndDate &&
        targetB.customCycleStartDate <= targetB.customCycleEndDate
    );
    const dummy: MonthBudget = targetB || {
      id: mId,
      year: y,
      month: m,
      salary: currentBudget.salary,
      items: [],
      expenses: [],
      paydayStartDay: day,
      paydayCycleDirection: dir,
    };
    const bounds = getBudgetCycleBounds(dummy);

    setSelectedMonthId(mId);
    setSelectedDay(day);
    setSelectedDirection(dir);
    setUseCustomDates(hasCustom);
    setCustomStartDate(targetB?.customCycleStartDate || bounds.startDate);
    setCustomEndDate(targetB?.customCycleEndDate || bounds.endDate);
  };

  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      hydrateMonth(currentBudget.id);
    }
    wasOpenRef.current = isOpen;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, currentBudget.id]);

  if (!isOpen) return null;

  const { year: targetYear, month: targetMonth } = parseMonthId(selectedMonthId);
  const nextCalMonth = currentBudget.month === 12 ? 1 : currentBudget.month + 1;
  const nextCalYear = currentBudget.month === 12 ? currentBudget.year + 1 : currentBudget.year;
  const nextMonthId = getMonthId(nextCalYear, nextCalMonth);

  const selectableMonthIds = Array.from(
    new Set([...(allMonths ? Object.keys(allMonths) : [currentBudget.id]), currentBudget.id, nextMonthId])
  ).sort();

  const popularDays = [1, 20, 25, 26, 28, 30];

  const handleSelectDay = (day: number) => {
    setSelectedDay(day);
    if (day > 1) {
      const targetB = allMonths?.[selectedMonthId];
      if (!targetB?.paydayCycleDirection) {
        const now = new Date();
        if (now.getFullYear() === targetYear && now.getMonth() + 1 === targetMonth && now.getDate() < day) {
          setSelectedDirection('ends_on_payday');
        } else {
          setSelectedDirection('starts_on_payday');
        }
      }
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const effectiveDirection = selectedDay === 1 ? 'starts_on_payday' : selectedDirection;
    const validCustom =
      useCustomDates &&
      customStartDate &&
      customEndDate &&
      /^\d{4}-\d{2}-\d{2}$/.test(customStartDate) &&
      /^\d{4}-\d{2}-\d{2}$/.test(customEndDate) &&
      customStartDate <= customEndDate;

    if (onSavePaydayForMonth) {
      onSavePaydayForMonth(selectedMonthId, {
        paydayStartDay: selectedDay,
        paydayCycleDirection: effectiveDirection,
        customCycleStartDate: validCustom ? customStartDate : undefined,
        customCycleEndDate: validCustom ? customEndDate : undefined,
      });
    } else if (selectedMonthId === currentBudget.id) {
      onSavePaydayStart(selectedDay, effectiveDirection);
    }
    onClose();
  };

  const effectiveDirection = selectedDay === 1 ? 'starts_on_payday' : selectedDirection;
  const validCustomPreview =
    useCustomDates &&
    customStartDate &&
    customEndDate &&
    customStartDate <= customEndDate;

  const previewBudgetObj: MonthBudget = {
    id: selectedMonthId,
    year: targetYear,
    month: targetMonth,
    salary: currentBudget.salary,
    items: [],
    expenses: [],
    paydayStartDay: selectedDay,
    paydayCycleDirection: effectiveDirection,
    customCycleStartDate: validCustomPreview ? customStartDate : undefined,
    customCycleEndDate: validCustomPreview ? customEndDate : undefined,
  };

  const computedRange = getBudgetCycleRangeLabel(previewBudgetObj, lang);
  const previewWeeks = getFinancialWeeks(
    targetYear,
    targetMonth,
    selectedDay,
    lang,
    undefined,
    effectiveDirection,
    new Date(),
    validCustomPreview ? customStartDate : undefined,
    validCustomPreview ? customEndDate : undefined
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200 dark:border-neutral-800 w-full max-w-lg shadow-xl overflow-hidden max-h-[92vh] overflow-y-auto"
        dir={lang === 'ar' ? 'rtl' : 'ltr'}
      >
        {/* Header */}
        <div className="p-4 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 flex items-center justify-center">
              <Calendar className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-base text-neutral-900 dark:text-white">
                {t.paydayCycle}
              </h3>
              <p className="text-[11px] text-neutral-500">
                {lang === 'ar'
                  ? 'تخصيص يوم صب الأجرة لكل شهر وفترة مالية على حدة'
                  : 'Personnaliser le jour de paie par mois et période'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.cancel}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 rounded-lg hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {/* Per-Month Target Selector */}
          <div className="p-3.5 rounded-xl bg-neutral-50 dark:bg-neutral-800/60 border border-neutral-200 dark:border-neutral-700 space-y-2">
            <label className="block text-xs font-extrabold text-neutral-800 dark:text-neutral-200">
              {lang === 'ar' ? 'الشهر المالي المستهدف للتعديل:' : 'Mois financier ciblé :'}
            </label>
            <select
              value={selectedMonthId}
              onChange={(e) => hydrateMonth(e.target.value)}
              className="w-full h-10 px-3 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs font-bold text-neutral-900 dark:text-white focus:outline-emerald-500"
            >
              {selectableMonthIds.map((mId) => {
                const p = parseMonthId(mId);
                const b = allMonths?.[mId];
                return (
                  <option key={mId} value={mId}>
                    {getMonthLabel(p.year, p.month, lang)}
                    {b
                      ? ` (${lang === 'ar' ? 'يوم الصب' : 'Paie'}: ${b.paydayStartDay || 1})`
                      : lang === 'ar'
                      ? ' (شهر مقبل)'
                      : ' (À venir)'}
                  </option>
                );
              })}
            </select>
          </div>

          <p className="text-xs text-neutral-500">{t.paydayCycleTip}</p>

          {/* Quick choices */}
          <div>
            <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-2">
              {t.paydayCycleLabel}:
            </label>
            <div className="grid grid-cols-3 gap-2">
              {popularDays.map((d) => (
                <button
                  type="button"
                  key={d}
                  onClick={() => handleSelectDay(d)}
                  className={`min-h-[40px] py-2 px-3 text-xs font-bold rounded-xl border transition-all cursor-pointer ${
                    selectedDay === d
                      ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                      : 'bg-neutral-50 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 border-neutral-200 dark:border-neutral-700 hover:bg-neutral-100'
                  }`}
                >
                  {d === 1
                    ? lang === 'ar'
                      ? 'يوم 1 (الافتراضي)'
                      : '1er (défaut)'
                    : lang === 'ar'
                    ? `يوم ${d}`
                    : `Le ${d}`}
                </button>
              ))}
            </div>
          </div>

          {/* Custom Day input */}
          <div className="pt-1">
            <label className="block text-[11px] text-neutral-500 mb-1">
              {lang === 'ar'
                ? 'أو اختر يوماً مخصصاً لهذا الشهر (1 إلى 31):'
                : 'Ou choisissez un jour personnalisé (1 à 31) :'}
            </label>
            <input
              type="number"
              min={1}
              max={31}
              value={selectedDay}
              onChange={(e) =>
                handleSelectDay(Math.min(31, Math.max(1, parseInt(e.target.value, 10) || 1)))
              }
              className="w-full h-10 px-3 py-2 text-sm font-bold font-mono tabular-nums bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl text-neutral-900 dark:text-white focus:outline-emerald-500"
            />
          </div>

          {/* Cycle Direction (when day > 1) */}
          {selectedDay > 1 && !useCustomDates && (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setSelectedDirection('ends_on_payday')}
                className={`min-h-[44px] p-2.5 rounded-xl border text-[11px] font-bold text-start transition-colors cursor-pointer ${
                  selectedDirection === 'ends_on_payday'
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-neutral-50 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 border-neutral-200 dark:border-neutral-700'
                }`}
              >
                <span className="block">
                  {lang === 'ar' ? 'يمتد داخل هذا الشهر' : 'Couvre ce mois'}
                </span>
                <span className="text-[10px] opacity-85 font-mono block mt-0.5">
                  {getFinancialCycleRange(targetYear, targetMonth, selectedDay, lang, 'ends_on_payday')}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedDirection('starts_on_payday')}
                className={`min-h-[44px] p-2.5 rounded-xl border text-[11px] font-bold text-start transition-colors cursor-pointer ${
                  selectedDirection === 'starts_on_payday'
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-neutral-50 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 border-neutral-200 dark:border-neutral-700'
                }`}
              >
                <span className="block">
                  {lang === 'ar' ? 'يبدأ من يوم الصب' : 'Démarre ce mois'}
                </span>
                <span className="text-[10px] opacity-85 font-mono block mt-0.5">
                  {getFinancialCycleRange(
                    targetYear,
                    targetMonth,
                    selectedDay,
                    lang,
                    'starts_on_payday'
                  )}
                </span>
              </button>
            </div>
          )}

          {/* Specific Custom Period Dates Panel */}
          <div className="p-3.5 rounded-xl bg-neutral-50 dark:bg-neutral-800/60 border border-neutral-200 dark:border-neutral-700 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <label className="inline-flex items-center gap-2 text-xs font-bold text-neutral-800 dark:text-neutral-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={useCustomDates}
                  onChange={(e) => setUseCustomDates(e.target.checked)}
                  className="w-4 h-4 rounded accent-emerald-600"
                />
                <span>
                  {lang === 'ar'
                    ? 'فترة مالية محددة بتواريخ خاصة'
                    : 'Période financière spécifique (dates exactes)'}
                </span>
              </label>

              {useCustomDates && (
                <button
                  type="button"
                  onClick={() => setUseCustomDates(false)}
                  className="text-[11px] font-bold text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200 inline-flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>{lang === 'ar' ? 'إرجاع التلقائي' : 'Auto'}</span>
                </button>
              )}
            </div>

            {useCustomDates && (
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] text-neutral-500 mb-1">
                    {lang === 'ar' ? 'من تاريخ:' : 'Du :'}
                  </label>
                  <input
                    type="date"
                    value={customStartDate}
                    onChange={(e) => setCustomStartDate(e.target.value)}
                    className="w-full h-10 px-2.5 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs font-mono text-neutral-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-neutral-500 mb-1">
                    {lang === 'ar' ? 'إلى تاريخ:' : 'Au :'}
                  </label>
                  <input
                    type="date"
                    value={customEndDate}
                    onChange={(e) => setCustomEndDate(e.target.value)}
                    className="w-full h-10 px-2.5 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs font-mono text-neutral-900 dark:text-white"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Preview of Cycle */}
          <div className="p-3.5 bg-emerald-50/70 dark:bg-emerald-950/20 rounded-xl border border-emerald-200 dark:border-emerald-800/40 text-xs space-y-2">
            <div>
              <div className="font-semibold text-emerald-950 dark:text-emerald-200 flex items-center gap-1.5">
                <Info className="w-3.5 h-3.5 text-emerald-600" />
                <span>{t.currentCycleRange}</span>
              </div>
              <div className="text-sm font-bold font-mono tabular-nums text-emerald-800 dark:text-emerald-300 pt-0.5">
                {computedRange}
              </div>
              <div className="text-[11px] text-neutral-500 mt-0.5">
                {validCustomPreview
                  ? lang === 'ar'
                    ? 'تم تفعيل تواريخ مخصصة لهذه الفترة المالية فقط.'
                    : 'Dates personnalisées actives pour cette période uniquement.'
                  : selectedDay === 1
                  ? lang === 'ar'
                    ? 'يبدأ الشهر المالي كالمعتاد مع بداية الشهر الميلادي.'
                    : 'Le cycle correspond au mois calendaire.'
                  : lang === 'ar'
                  ? `يبدأ الشهر المالي يوم ${selectedDay} مع صب الراتب وينتهي عشية صب الراتب الموالي (يوم ${selectedDay - 1}).`
                  : `Le cycle commence le ${selectedDay} au virement du salaire et prend fin la veille du virement suivant (le ${selectedDay - 1}).`}
              </div>
            </div>

            {/* Financial Weeks breakdown */}
            <div className="pt-2 border-t border-emerald-200/60 dark:border-emerald-800/40">
              <div className="text-[11px] font-bold text-emerald-900 dark:text-emerald-300 mb-1.5">
                {lang === 'ar'
                  ? 'تقسيم الأسابيع المالية وفق هذه الفترة:'
                  : 'Découpage des semaines financières :'}
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {previewWeeks.map((pw) => (
                  <div
                    key={pw.weekNumber}
                    className="bg-white/90 dark:bg-neutral-800/90 p-2 rounded-lg border border-emerald-200/50 dark:border-emerald-800/40 text-[10px]"
                  >
                    <div className="font-bold text-emerald-800 dark:text-emerald-300 flex items-center justify-between">
                      <span>
                        {lang === 'ar' ? `الأسبوع ${pw.weekNumber}` : `Semaine ${pw.weekNumber}`}
                      </span>
                      <span className="text-neutral-400 font-mono tabular-nums">
                        {pw.daysCount} {lang === 'ar' ? 'أيام' : 'j'}
                      </span>
                    </div>
                    <div className="text-neutral-700 dark:text-neutral-300 font-mono tabular-nums mt-0.5 font-medium">
                      {pw.label}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Trigger Payday Arrival Message Action */}
          {onOpenPaydayArrival && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenPaydayArrival(selectedMonthId);
              }}
              className="w-full min-h-[42px] px-4 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 border border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-xs font-extrabold flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Landmark className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span>
                {lang === 'ar'
                  ? 'تسجيل دخول الأجرة في التجاري وبداية هذا الشهر'
                  : 'Valider l’arrivée du salaire sur Attijari & démarrer ce mois'}
              </span>
            </button>
          )}

          {/* Actions */}
          <div className="pt-2 flex items-center justify-end gap-2 border-t border-neutral-100 dark:border-neutral-800">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] px-4 py-2 text-xs font-medium text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded-xl transition-colors cursor-pointer"
            >
              {t.cancel}
            </button>
            <button
              type="submit"
              className="min-h-[40px] px-5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl transition-colors flex items-center gap-1.5 shadow-xs cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>{t.saveChanges}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

