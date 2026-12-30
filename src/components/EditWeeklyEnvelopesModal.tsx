import React, { useState, useEffect } from 'react';
import {
  X,
  Check,
  RotateCcw,
  Sparkles,
  Sliders,
  Calculator,
  Scale,
  Edit3,
} from 'lucide-react';
import { MonthBudget, CustomWeekConfig } from '../types/budget';
import {
  getFinancialWeeks,
  formatMAD,
  formatToDateStr,
  parseDateStrLocal,
  parseExpenseAmountInput,
  splitTotalEvenlyInto4,
  splitTotalByWeekDays,
  rebalanceOtherWeeks,
} from '../utils/budgetUtils';
import { Language, TRANSLATIONS } from '../i18n/translations';
import { playTapSound, playSuccessSound } from '../services/audioService';

interface EditWeeklyEnvelopesModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentBudget: MonthBudget;
  onSaveCustomWeeks: (
    customWeeks: CustomWeekConfig[],
    weeklyAllocation: number[],
    direction?: 'starts_on_payday' | 'ends_on_payday'
  ) => void;
  lang: Language;
}

type AllocationMode = 'manual' | 'auto_even' | 'auto_days';

function buildInitialWeeks(currentBudget: MonthBudget, lang: Language): CustomWeekConfig[] {
  const { year, month, items } = currentBudget;
  const paydayStartDay = currentBudget.paydayStartDay || 1;
  const foodItem =
    items.find((i) => i.isWeeklyFood) ||
    items.find(
      (i) =>
        i.name.includes('التغذية') ||
        i.name.includes('أكل') ||
        i.name.toLowerCase().includes('alimentation')
    );

  const defaultTotalFood = foodItem ? foodItem.allocatedAmount : 2000;
  const fallbackSplit = splitTotalEvenlyInto4(defaultTotalFood);
  const defaultAllocations =
    foodItem?.weeklyAllocation && foodItem.weeklyAllocation.length === 4
      ? foodItem.weeklyAllocation.map((v, i) =>
          typeof v === 'number' && Number.isFinite(v) ? Math.max(0, v) : fallbackSplit[i]
        )
      : fallbackSplit;

  if (currentBudget.customWeeks && currentBudget.customWeeks.length === 4) {
    return currentBudget.customWeeks.map((cw, idx) => ({
      ...cw,
      allocatedAmount: defaultAllocations[idx] ?? cw.allocatedAmount ?? 0,
    }));
  }

  const autoWeeks = getFinancialWeeks(
    year,
    month,
    paydayStartDay,
    lang,
    undefined,
    currentBudget.paydayCycleDirection
  );
  return autoWeeks.map((w, idx) => ({
    weekNumber: w.weekNumber,
    startDate: w.startDate,
    endDate: w.endDate,
    label: w.label,
    allocatedAmount: defaultAllocations[idx] ?? fallbackSplit[idx],
  }));
}

export const EditWeeklyEnvelopesModal: React.FC<EditWeeklyEnvelopesModalProps> = ({
  isOpen,
  onClose,
  currentBudget,
  onSaveCustomWeeks,
  lang,
}) => {
  const t = TRANSLATIONS[lang];
  const { year, month } = currentBudget;
  const paydayStartDay = currentBudget.paydayStartDay || 1;

  const [weeks, setWeeks] = useState<CustomWeekConfig[]>(() =>
    buildInitialWeeks(currentBudget, lang)
  );
  const [amountDrafts, setAmountDrafts] = useState<string[]>(() =>
    buildInitialWeeks(currentBudget, lang).map((w) => String(w.allocatedAmount ?? 0))
  );
  const [cycleDirection, setCycleDirection] = useState<'starts_on_payday' | 'ends_on_payday'>(
    currentBudget.paydayCycleDirection || 'starts_on_payday'
  );
  const [allocMode, setAllocMode] = useState<AllocationMode>('manual');
  const [autoTotalInput, setAutoTotalInput] = useState<string>(() => {
    const init = buildInitialWeeks(currentBudget, lang);
    return String(init.reduce((s, w) => s + (Number(w.allocatedAmount) || 0), 0));
  });
  const [lockTotalOnManualEdit, setLockTotalOnManualEdit] = useState<boolean>(false);

  // Sync fresh state whenever modal opens or budget changes
  useEffect(() => {
    if (!isOpen) return;
    const freshWeeks = buildInitialWeeks(currentBudget, lang);
    setWeeks(freshWeeks);
    setAmountDrafts(freshWeeks.map((w) => String(w.allocatedAmount ?? 0)));
    setCycleDirection(currentBudget.paydayCycleDirection || 'starts_on_payday');
    const sum = freshWeeks.reduce((s, w) => s + (Number(w.allocatedAmount) || 0), 0);
    setAutoTotalInput(String(sum));
    setAllocMode('manual');
  }, [isOpen, currentBudget, lang]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const todayStr = formatToDateStr(new Date());
  const totalAllocatedAllWeeks = weeks.reduce(
    (sum, w) => sum + (typeof w.allocatedAmount === 'number' && Number.isFinite(w.allocatedAmount) ? Math.max(0, w.allocatedAmount) : 0),
    0
  );

  const applyModeDistribution = (
    mode: AllocationMode,
    targetWeeks: CustomWeekConfig[],
    targetTotal: number
  ): CustomWeekConfig[] => {
    if (mode === 'auto_even') {
      const split = splitTotalEvenlyInto4(targetTotal);
      return targetWeeks.map((w, idx) => ({ ...w, allocatedAmount: split[idx] }));
    }
    if (mode === 'auto_days') {
      const split = splitTotalByWeekDays(targetTotal, targetWeeks);
      return targetWeeks.map((w, idx) => ({ ...w, allocatedAmount: split[idx] }));
    }
    return targetWeeks;
  };

  const handleModeSelect = (nextMode: AllocationMode) => {
    playTapSound();
    setAllocMode(nextMode);
    if (nextMode === 'auto_even' || nextMode === 'auto_days') {
      const parsed = parseExpenseAmountInput(autoTotalInput);
      const targetTotal =
        parsed !== null && Number.isFinite(parsed) && parsed >= 0 ? parsed : totalAllocatedAllWeeks;
      setAutoTotalInput(String(targetTotal));
      const next = applyModeDistribution(nextMode, weeks, targetTotal);
      setWeeks(next);
      setAmountDrafts(next.map((w) => String(w.allocatedAmount ?? 0)));
    }
  };

  const handleAutoTotalChange = (valStr: string) => {
    setAutoTotalInput(valStr);
    const parsed = parseExpenseAmountInput(valStr);
    if (parsed === null || !Number.isFinite(parsed) || parsed < 0) return;
    if (allocMode === 'auto_even' || allocMode === 'auto_days') {
      const next = applyModeDistribution(allocMode, weeks, parsed);
      setWeeks(next);
      setAmountDrafts(next.map((w) => String(w.allocatedAmount ?? 0)));
    }
  };

  const handleWeekChange = (
    index: number,
    field: keyof CustomWeekConfig,
    value: string | number,
    rawAmountStr?: string
  ) => {
    let updated = [...weeks];

    if (field === 'allocatedAmount') {
      const numericVal = Math.max(0, Number(value) || 0);
      if (allocMode === 'manual' && lockTotalOnManualEdit) {
        const currentSum = weeks.reduce((s, w) => s + (Number(w.allocatedAmount) || 0), 0);
        const nextAlloc = rebalanceOtherWeeks(
          weeks.map((w) => w.allocatedAmount || 0),
          index,
          numericVal,
          currentSum
        );
        updated = weeks.map((w, idx) => ({ ...w, allocatedAmount: nextAlloc[idx] }));
        setWeeks(updated);
        setAmountDrafts(
          nextAlloc.map((n, idx) =>
            idx === index ? (rawAmountStr ?? amountDrafts[index] ?? String(n)) : String(n)
          )
        );
        return;
      }

      updated[index] = { ...updated[index], allocatedAmount: numericVal };
      const nextSum = Number(
        updated.reduce((s, w) => s + (Number(w.allocatedAmount) || 0), 0).toFixed(2)
      );
      setWeeks(updated);
      setAutoTotalInput(String(nextSum));
      if (allocMode !== 'manual') {
        setAllocMode('manual');
      }
      return;
    }

    updated[index] = {
      ...updated[index],
      [field]: value,
    };

    if (field === 'startDate' || field === 'endDate') {
      if (field === 'startDate' && String(value) > updated[index].endDate) {
        updated[index].endDate = String(value);
      } else if (field === 'endDate' && String(value) < updated[index].startDate) {
        updated[index].startDate = String(value);
      }
      const s = parseDateStrLocal(updated[index].startDate);
      const e = parseDateStrLocal(updated[index].endDate);
      if (!isNaN(s.getTime()) && !isNaN(e.getTime())) {
        const sDay = s.getDate();
        const eDay = e.getDate();
        const monthsList = TRANSLATIONS[lang]?.monthsList || TRANSLATIONS.ar.monthsList;
        const sM = monthsList[s.getMonth()]?.split(' ')[0] || '';
        const eM = monthsList[e.getMonth()]?.split(' ')[0] || '';
        updated[index].label =
          s.getMonth() === e.getMonth()
            ? `${sDay} - ${eDay} ${sM}`
            : `${sDay} ${sM} - ${eDay} ${eM}`;
      }
      if (allocMode === 'auto_days') {
        const parsedAuto = parseExpenseAmountInput(autoTotalInput);
        const targetTotal =
          parsedAuto !== null && Number.isFinite(parsedAuto)
            ? Math.max(0, parsedAuto)
            : totalAllocatedAllWeeks;
        updated = applyModeDistribution('auto_days', updated, targetTotal);
        setAmountDrafts(updated.map((w) => String(w.allocatedAmount ?? 0)));
      }
    }

    setWeeks(updated);
  };

  const handleResetToAuto = () => {
    playTapSound();
    const autoWeeks = getFinancialWeeks(
      year,
      month,
      paydayStartDay,
      lang,
      undefined,
      cycleDirection
    );
    const currentTotal = totalAllocatedAllWeeks;
    const baseMapped = autoWeeks.map((w, idx) => ({
      weekNumber: w.weekNumber,
      startDate: w.startDate,
      endDate: w.endDate,
      label: w.label,
      allocatedAmount: weeks[idx]?.allocatedAmount ?? 0,
    }));
    const next =
      allocMode === 'auto_days'
        ? applyModeDistribution('auto_days', baseMapped, currentTotal)
        : applyModeDistribution('auto_even', baseMapped, currentTotal);
    setWeeks(next);
    setAmountDrafts(next.map((w) => String(w.allocatedAmount ?? 0)));
  };

  const handleFitToIncludeToday = () => {
    playTapSound();
    const now = new Date();
    const nowYear = now.getFullYear();
    const nowMonth = now.getMonth() + 1;
    const day = now.getDate();
    const nextDirection: 'starts_on_payday' | 'ends_on_payday' =
      day < paydayStartDay ? 'ends_on_payday' : 'starts_on_payday';
    setCycleDirection(nextDirection);

    let autoWeeks = getFinancialWeeks(
      year,
      month,
      paydayStartDay,
      lang,
      undefined,
      nextDirection
    );
    const includesToday = autoWeeks.some(
      (w) => todayStr >= w.startDate && todayStr <= w.endDate
    );
    if (!includesToday) {
      autoWeeks = getFinancialWeeks(
        nowYear,
        nowMonth,
        paydayStartDay,
        lang,
        undefined,
        nextDirection
      );
    }

    const mapped = autoWeeks.map((w, idx) => ({
      weekNumber: w.weekNumber,
      startDate: w.startDate,
      endDate: w.endDate,
      label: w.label,
      allocatedAmount: weeks[idx]?.allocatedAmount ?? 0,
    }));
    const nextWeeks =
      allocMode === 'auto_days'
        ? applyModeDistribution('auto_days', mapped, totalAllocatedAllWeeks)
        : mapped;
    setWeeks(nextWeeks);
    setAmountDrafts(nextWeeks.map((w) => String(w.allocatedAmount ?? 0)));
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    playSuccessSound();
    const allocations = weeks.map((w) =>
      typeof w.allocatedAmount === 'number' && Number.isFinite(w.allocatedAmount)
        ? Math.max(0, w.allocatedAmount)
        : 0
    );
    const syncedWeeks = weeks.map((w, idx) => ({
      ...w,
      allocatedAmount: allocations[idx],
    }));
    onSaveCustomWeeks(syncedWeeks, allocations, cycleDirection);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white dark:bg-[#111827] rounded-3xl border border-slate-200 dark:border-slate-800 w-full max-w-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92dvh]">
        {/* Header */}
        <div className="p-4 sm:p-5 bg-gradient-to-r from-[#0B1F2E] via-[#0F4C4C] to-[#065F46] text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/10 border border-white/20 flex items-center justify-center text-emerald-300">
              <Sliders className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-black text-base sm:text-lg text-white">
                {lang === 'ar'
                  ? 'تعديل مخصصات وتواريخ أسابيع التغذية'
                  : 'Modifier les semaines et budgets alimentation'}
              </h3>
              <p className="text-xs text-emerald-200/90 mt-0.5">
                {lang === 'ar'
                  ? `اختر التوزيع التلقائي أو عدّل ميزانية كل أسبوع يدوياً (دورة الأجرة ${paydayStartDay})`
                  : `Répartition automatique ou manuelle semaine par semaine (paie le ${paydayStartDay})`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.cancel}
            className="p-2 text-white/75 hover:text-white rounded-xl hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Form Body with Sticky Footer */}
        <form onSubmit={handleSave} className="flex flex-col flex-1 min-h-0 overflow-hidden">
          <div className="p-4 sm:p-6 overflow-y-auto space-y-4 flex-1">
          {/* Manual vs Automatic Allocation Mode Selector */}
          <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                {lang === 'ar' ? 'طريقة تحديد مبالغ الأسابيع:' : 'Mode de répartition :'}
              </span>

              <div className="grid grid-cols-3 gap-1.5 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={() => handleModeSelect('manual')}
                  className={`min-h-[38px] px-2.5 py-1.5 rounded-xl text-[11px] font-bold inline-flex items-center justify-center gap-1 border transition-colors cursor-pointer ${
                    allocMode === 'manual'
                      ? 'bg-teal-700 border-teal-700 text-white'
                      : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <Edit3 className="w-3.5 h-3.5 shrink-0" />
                  <span>{lang === 'ar' ? 'يدوي حر' : 'Manuel'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleModeSelect('auto_even')}
                  className={`min-h-[38px] px-2.5 py-1.5 rounded-xl text-[11px] font-bold inline-flex items-center justify-center gap-1 border transition-colors cursor-pointer ${
                    allocMode === 'auto_even'
                      ? 'bg-emerald-600 border-emerald-600 text-white'
                      : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <Scale className="w-3.5 h-3.5 shrink-0" />
                  <span>{lang === 'ar' ? 'تلقائي متساوٍ' : 'Auto égal'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleModeSelect('auto_days')}
                  className={`min-h-[38px] px-2.5 py-1.5 rounded-xl text-[11px] font-bold inline-flex items-center justify-center gap-1 border transition-colors cursor-pointer ${
                    allocMode === 'auto_days'
                      ? 'bg-sky-600 border-sky-600 text-white'
                      : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <Calculator className="w-3.5 h-3.5 shrink-0" />
                  <span>{lang === 'ar' ? 'تلقائي بالأيام' : 'Auto / jours'}</span>
                </button>
              </div>
            </div>

            {allocMode !== 'manual' ? (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-800">
                <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                  {lang === 'ar'
                    ? allocMode === 'auto_even'
                      ? 'الميزانية الإجمالية للتغذية (تقسم تلقائياً بالتساوي على 4 أسابيع):'
                      : 'الميزانية الإجمالية للتغذية (توزع تلقائياً حسب عدد أيام كل أسبوع):'
                    : 'Budget total alimentation à répartir automatiquement :'}
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={autoTotalInput}
                  onChange={(e) => handleAutoTotalChange(e.target.value)}
                  className="w-full sm:w-40 min-h-[40px] px-3 rounded-xl border border-teal-300 dark:border-teal-700 bg-white dark:bg-[#111827] text-sm font-black font-mono tabular-nums text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>
            ) : (
              <label className="flex items-center gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-800 text-[11px] font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={lockTotalOnManualEdit}
                  onChange={(e) => setLockTotalOnManualEdit(e.target.checked)}
                  className="w-4 h-4 accent-teal-600 rounded"
                />
                <span>
                  {lang === 'ar'
                    ? `تثبيت المجموع (${formatMAD(totalAllocatedAllWeeks, lang)}) وموازنة الأسابيع الأخرى تلقائياً عند تعديل أسبوع`
                    : `Verrouiller le total (${formatMAD(totalAllocatedAllWeeks, lang)}) et rééquilibrer les autres semaines`}
                </span>
              </label>
            )}
          </div>

          {/* Quick Date Helper Actions */}
          <div className="flex flex-wrap items-center justify-between gap-2 p-3 bg-emerald-50/70 dark:bg-emerald-950/20 rounded-2xl border border-emerald-200 dark:border-emerald-800/40 text-xs">
            <div className="flex items-center gap-1.5 text-emerald-900 dark:text-emerald-200 font-bold">
              <Sparkles className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{lang === 'ar' ? 'ضبط التواريخ:' : 'Dates des semaines :'}</span>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={handleFitToIncludeToday}
                className="min-h-[34px] px-2.5 py-1 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] transition-colors flex items-center gap-1 cursor-pointer"
              >
                <span>{lang === 'ar' ? 'ملاءمة مع اليوم' : 'Ajuster à aujourd’hui'}</span>
              </button>

              <button
                type="button"
                onClick={handleResetToAuto}
                className="min-h-[34px] px-2.5 py-1 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold text-[11px] border border-slate-200 dark:border-slate-700 transition-colors flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3 text-slate-500" />
                <span>{lang === 'ar' ? 'تواريخ الدورة التلقائية' : 'Réinit. dates'}</span>
              </button>
            </div>
          </div>

          {/* 4 Weeks Detailed Cards */}
          <div className="space-y-3">
            {weeks.map((w, idx) => {
              const startD = parseDateStrLocal(w.startDate);
              const endD = parseDateStrLocal(w.endDate);
              const diffTime = Math.abs(endD.getTime() - startD.getTime());
              const daysCount =
                !isNaN(startD.getTime()) && !isNaN(endD.getTime())
                  ? Math.round(diffTime / (1000 * 60 * 60 * 24)) + 1
                  : 7;
              const containsToday = todayStr >= w.startDate && todayStr <= w.endDate;

              return (
                <div
                  key={w.weekNumber}
                  className={`p-3.5 sm:p-4 rounded-2xl border transition-all ${
                    containsToday
                      ? 'bg-emerald-50/40 dark:bg-emerald-950/20 border-emerald-500 dark:border-emerald-600 ring-1 ring-emerald-500/20'
                      : 'bg-slate-50/80 dark:bg-slate-900/50 border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <div
                        className={`w-7 h-7 rounded-lg font-mono tabular-nums font-bold text-xs flex items-center justify-center ${
                          containsToday
                            ? 'bg-emerald-600 text-white'
                            : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        {w.weekNumber}
                      </div>
                      <span className="font-bold text-sm text-slate-900 dark:text-white">
                        {lang === 'ar' ? `الأسبوع ${w.weekNumber}` : `Semaine ${w.weekNumber}`}
                      </span>
                      {containsToday && (
                        <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                          · {lang === 'ar' ? 'الأسبوع الحالي' : 'En cours'}
                        </span>
                      )}
                    </div>

                    <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 font-semibold">
                      {daysCount} {lang === 'ar' ? 'أيام' : 'jours'}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                        {lang === 'ar' ? 'تاريخ البداية' : 'Date de début'}
                      </label>
                      <input
                        type="date"
                        value={w.startDate}
                        onChange={(e) => handleWeekChange(idx, 'startDate', e.target.value)}
                        className="w-full min-h-[38px] px-2.5 py-1.5 text-xs font-mono bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-teal-600"
                        required
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                        {lang === 'ar' ? 'تاريخ النهاية' : 'Date de fin'}
                      </label>
                      <input
                        type="date"
                        value={w.endDate}
                        onChange={(e) => handleWeekChange(idx, 'endDate', e.target.value)}
                        className="w-full min-h-[38px] px-2.5 py-1.5 text-xs font-mono bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-teal-600"
                        required
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                        {lang === 'ar' ? 'المبلغ المخصص (د.م)' : 'Budget alloué (MAD)'}
                      </label>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={amountDrafts[idx] ?? String(w.allocatedAmount ?? 0)}
                        onChange={(e) => {
                          const rawStr = e.target.value;
                          setAmountDrafts((prev) => {
                            const copy = [...prev];
                            copy[idx] = rawStr;
                            return copy;
                          });
                          const parsed = parseExpenseAmountInput(rawStr);
                          const num = rawStr.trim() === '' ? 0 : parsed ?? 0;
                          handleWeekChange(
                            idx,
                            'allocatedAmount',
                            Number.isFinite(num) && num >= 0 ? num : 0,
                            rawStr
                          );
                        }}
                        onBlur={() => {
                          setAmountDrafts((prev) => {
                            const copy = [...prev];
                            copy[idx] = String(w.allocatedAmount ?? 0);
                            return copy;
                          });
                        }}
                        className="w-full min-h-[40px] px-2.5 py-1.5 text-xs font-mono tabular-nums font-bold bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-teal-600 text-left rtl:text-right"
                        required
                      />
                    </div>
                  </div>

                  <div className="mt-2 pt-2 border-t border-slate-200/60 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px]">
                    <span className="text-slate-500 dark:text-slate-400 font-mono truncate">
                      {lang === 'ar' ? 'تسمية الأسبوع:' : 'Intitulé :'} {w.label}
                    </span>
                    <input
                      type="text"
                      value={w.label}
                      onChange={(e) => handleWeekChange(idx, 'label', e.target.value)}
                      placeholder="Ex: 21 - 28 أكتوبر"
                      className="w-full sm:w-44 min-h-[34px] px-2.5 py-1 text-[11px] bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-300"
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {/* Total Budget check */}
          <div className="p-3.5 bg-slate-100 dark:bg-slate-800/70 rounded-2xl flex items-center justify-between text-xs">
            <span className="text-slate-600 dark:text-slate-300 font-bold">
              {lang === 'ar' ? 'مجموع ميزانية الأسابيع الأربعة:' : 'Total alloué aux 4 semaines :'}
            </span>
            <span className="font-black font-mono tabular-nums text-sm text-emerald-700 dark:text-emerald-400">
              {formatMAD(totalAllocatedAllWeeks, lang)}
            </span>
          </div>
          </div>

          {/* Sticky Action buttons */}
          <div className="px-4 sm:px-6 py-3 bg-white dark:bg-[#111827] flex items-center justify-end gap-2 border-t border-slate-100 dark:border-slate-800 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="tactile-touch min-h-[42px] px-4 py-2 text-xs font-bold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors cursor-pointer"
            >
              {t.cancel}
            </button>
            <button
              type="submit"
              className="tactile-touch min-h-[42px] px-6 py-2.5 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-500 rounded-xl transition-all shadow-md active:scale-95 flex items-center gap-1.5 cursor-pointer"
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
