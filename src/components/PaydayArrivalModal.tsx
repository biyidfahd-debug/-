import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  X,
  Check,
  CheckCircle2,
  Landmark,
  Wallet,
  Calendar,
  Sparkles,
  SlidersHorizontal,
  Zap,
  ArrowRightLeft,
  TrendingUp,
  TrendingDown,
  ShieldCheck,
  Info,
} from 'lucide-react';
import {
  BudgetItem,
  MonthBudget,
  PaydayArrivalMode,
  PaydayArrivalSettings,
  PaydayRolloverAction,
  SoldeBreakdown,
} from '../types/budget';
import {
  analyzeEndedPeriodForPayday,
  depositSalaryToAttijariBreakdown,
  formatMAD,
  getBudgetCycleBounds,
  getBudgetCycleRangeLabel,
  getMonthId,
  getMonthLabel,
  getPreviousExistingMonthBudget,
  parseExpenseAmountInput,
  parseMonthId,
  splitTotalEvenlyInto4,
} from '../utils/budgetUtils';
import { Language, TRANSLATIONS } from '../i18n/translations';
import { playTapSound, playSuccessSound } from '../services/audioService';

export interface PaydayArrivalConfirmPayload {
  targetYear: number;
  targetMonth: number;
  baseSalary: number;
  paydayStartDay: number;
  paydayCycleDirection: 'starts_on_payday' | 'ends_on_payday';
  customCycleStartDate?: string;
  customCycleEndDate?: string;
  mode: PaydayArrivalMode;
  rolloverAction: PaydayRolloverAction;
  carriedSurplus: number;
  unpaidDebts: number;
  previousMonthId?: string;
  updatedItems: BudgetItem[];
  manualBreakdown?: SoldeBreakdown;
  saveSettings: PaydayArrivalSettings;
}

interface PaydayArrivalModalProps {
  isOpen: boolean;
  onClose: () => void;
  targetYear: number;
  targetMonth: number;
  allMonths: Record<string, MonthBudget>;
  paydaySettings: PaydayArrivalSettings;
  onSavePaydaySettings: (settings: PaydayArrivalSettings) => void;
  onConfirmPaydayArrival: (payload: PaydayArrivalConfirmPayload) => void;
  lang: Language;
}

export const PaydayArrivalModal: React.FC<PaydayArrivalModalProps> = ({
  isOpen,
  onClose,
  targetYear,
  targetMonth,
  allMonths,
  paydaySettings,
  onSavePaydaySettings,
  onConfirmPaydayArrival,
  lang,
}) => {
  const t = TRANSLATIONS[lang];
  const wasOpenRef = useRef(false);

  const [selectedYear, setSelectedYear] = useState<number>(targetYear);
  const [selectedMonth, setSelectedMonth] = useState<number>(targetMonth);
  const [mode, setMode] = useState<PaydayArrivalMode>(paydaySettings.arrivalMode || 'suggested');
  const [salaryInput, setSalaryInput] = useState<string>('7139.29');
  const [paydayDay, setPaydayDay] = useState<number>(1);
  const [cycleDirection, setCycleDirection] = useState<'starts_on_payday' | 'ends_on_payday'>(
    'starts_on_payday'
  );
  const [useCustomPeriodDates, setUseCustomPeriodDates] = useState<boolean>(false);
  const [customStartDate, setCustomStartDate] = useState<string>('');
  const [customEndDate, setCustomEndDate] = useState<string>('');

  const [rolloverAction, setRolloverAction] = useState<PaydayRolloverAction>(
    paydaySettings.defaultRolloverAction || 'rehausser_salaire'
  );
  const [carriedSurplusInput, setCarriedSurplusInput] = useState<string>('0');
  const [includeUnpaidDebts, setIncludeUnpaidDebts] = useState<boolean>(true);
  const [autoDetectOnLaunch, setAutoDetectOnLaunch] = useState<boolean>(
    paydaySettings.autoDetectOnLaunch
  );
  const [autoApplySuggestions, setAutoApplySuggestions] = useState<boolean>(
    paydaySettings.autoApplyEndedPeriodSuggestions
  );

  // Per-envelope edited allocations & enabled toggles for suggested/manual modes
  const [itemAllocations, setItemAllocations] = useState<Record<string, number>>({});
  const [selectedRecIds, setSelectedRecIds] = useState<Record<string, boolean>>({});

  // Manual bank/cash override
  const [useManualAccountSplit, setUseManualAccountSplit] = useState<boolean>(false);
  const [manualAttijariInput, setManualAttijariInput] = useState<string>('0');
  const [manualEspecesInput, setManualEspecesInput] = useState<string>('0');
  const [manualCihInput, setManualCihInput] = useState<string>('0');

  const selectedMonthId = getMonthId(selectedYear, selectedMonth);
  const existingTargetBudget = allMonths[selectedMonthId];

  const endedBudget = useMemo(
    () => getPreviousExistingMonthBudget(allMonths, selectedMonthId),
    [allMonths, selectedMonthId]
  );

  const templateItems = useMemo<BudgetItem[]>(() => {
    if (existingTargetBudget && existingTargetBudget.items.length > 0) {
      return existingTargetBudget.items;
    }
    if (endedBudget && endedBudget.items.length > 0) {
      return endedBudget.items.map((it) => ({
        ...it,
        id: `${selectedMonthId}-${it.id.replace(/^[0-9]{4}-[0-9]{2}-/, '')}`,
        isPaid: false,
        paidAt: undefined,
      }));
    }
    const anyBudget = Object.values(allMonths)[0];
    return anyBudget ? anyBudget.items : [];
  }, [existingTargetBudget, endedBudget, allMonths, selectedMonthId]);

  const parsedSalary = useMemo(() => {
    const p = parseExpenseAmountInput(salaryInput);
    if (p !== null && p > 0) return p;
    return existingTargetBudget?.salary || endedBudget?.salary || 7139.29;
  }, [salaryInput, existingTargetBudget, endedBudget]);

  const analysis = useMemo(
    () => analyzeEndedPeriodForPayday(endedBudget, parsedSalary, templateItems, lang),
    [endedBudget, parsedSalary, templateItems, lang]
  );

  // Hydrate modal state on open or when target month changes
  const hydrateForTargetMonth = (yr: number, mo: number, resetMode: boolean) => {
    const mId = getMonthId(yr, mo);
    const existing = allMonths[mId];
    const prevB = getPreviousExistingMonthBudget(allMonths, mId);
    const baseSal = existing?.salary || prevB?.salary || 7139.29;
    const basePayday = existing?.paydayStartDay || prevB?.paydayStartDay || 1;
    const baseDir = existing?.paydayCycleDirection || prevB?.paydayCycleDirection || 'starts_on_payday';
    const hasCustom = Boolean(existing?.customCycleStartDate && existing?.customCycleEndDate);
    const dummyBudget: MonthBudget = existing || {
      id: mId,
      year: yr,
      month: mo,
      salary: baseSal,
      items: [],
      expenses: [],
      paydayStartDay: basePayday,
      paydayCycleDirection: baseDir,
    };
    const bounds = getBudgetCycleBounds(dummyBudget);

    setSalaryInput(String(baseSal));
    setPaydayDay(basePayday);
    setCycleDirection(baseDir);
    setUseCustomPeriodDates(hasCustom);
    setCustomStartDate(existing?.customCycleStartDate || bounds.startDate);
    setCustomEndDate(existing?.customCycleEndDate || bounds.endDate);

    if (resetMode) {
      setMode(paydaySettings.arrivalMode || 'suggested');
      setAutoDetectOnLaunch(paydaySettings.autoDetectOnLaunch);
      setAutoApplySuggestions(paydaySettings.autoApplyEndedPeriodSuggestions);
    }

    const tpl =
      existing && existing.items.length > 0
        ? existing.items
        : prevB?.items.map((it) => ({
            ...it,
            id: `${mId}-${it.id.replace(/^[0-9]{4}-[0-9]{2}-/, '')}`,
            isPaid: false,
            paidAt: undefined,
          })) || [];

    const initialAnalysis = analyzeEndedPeriodForPayday(prevB, baseSal, tpl, lang);
    setCarriedSurplusInput(String(initialAnalysis.remainingSurplus));
    setIncludeUnpaidDebts(initialAnalysis.unpaidDebts > 0);
    setRolloverAction(
      initialAnalysis.remainingSurplus > 0
        ? paydaySettings.defaultRolloverAction || initialAnalysis.recommendedRolloverAction
        : 'fresh_salary_only'
    );

    const allocMap: Record<string, number> = {};
    const recToggleMap: Record<string, boolean> = {};
    initialAnalysis.envelopeRecommendations.forEach((rec) => {
      allocMap[rec.item.id] = rec.recommendedAllocated;
      recToggleMap[rec.item.id] = true;
    });
    setItemAllocations(allocMap);
    setSelectedRecIds(recToggleMap);
    setUseManualAccountSplit(false);

    const previewSplit = depositSalaryToAttijariBreakdown({
      endedBudget: prevB,
      baseSalary: baseSal,
      carriedSurplus: initialAnalysis.remainingSurplus,
      rolloverAction:
        initialAnalysis.remainingSurplus > 0
          ? paydaySettings.defaultRolloverAction || initialAnalysis.recommendedRolloverAction
          : 'fresh_salary_only',
    });
    setManualAttijariInput(String(previewSplit.soldeBreakdown.attijari));
    setManualEspecesInput(String(previewSplit.soldeBreakdown.especes));
    setManualCihInput(String(previewSplit.soldeBreakdown.cih));
  };

  useEffect(() => {
    const justOpened = isOpen && !wasOpenRef.current;
    wasOpenRef.current = isOpen;
    if (justOpened) {
      setSelectedYear(targetYear);
      setSelectedMonth(targetMonth);
      hydrateForTargetMonth(targetYear, targetMonth, true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, targetYear, targetMonth]);

  if (!isOpen) return null;

  const carriedAmount = Math.max(0, parseExpenseAmountInput(carriedSurplusInput) ?? 0);
  const effectiveCarried = rolloverAction === 'fresh_salary_only' ? 0 : carriedAmount;

  const computedDeposit = depositSalaryToAttijariBreakdown({
    endedBudget,
    baseSalary: parsedSalary,
    carriedSurplus: effectiveCarried,
    rolloverAction,
    alreadySpentInTarget: existingTargetBudget
      ? existingTargetBudget.expenses.reduce((s, e) => s + (Number(e.amount) || 0), 0)
      : 0,
  });

  const attijariBefore = endedBudget ? analysis.endedBreakdown.attijari : 0;
  const attijariAfter =
    mode === 'manual' && useManualAccountSplit
      ? Math.max(0, parseExpenseAmountInput(manualAttijariInput) ?? computedDeposit.soldeBreakdown.attijari)
      : computedDeposit.soldeBreakdown.attijari;

  const manualBreakdownObj: SoldeBreakdown | undefined =
    mode === 'manual' && useManualAccountSplit
      ? {
          attijari: Math.max(0, parseExpenseAmountInput(manualAttijariInput) ?? 0),
          especes: Math.max(0, parseExpenseAmountInput(manualEspecesInput) ?? 0),
          cih: Math.max(0, parseExpenseAmountInput(manualCihInput) ?? 0),
          lastUpdated: new Date().toISOString(),
        }
      : undefined;

  const totalNewSoldePreview = manualBreakdownObj
    ? Number((manualBreakdownObj.attijari + manualBreakdownObj.especes + manualBreakdownObj.cih).toFixed(2))
    : Number((parsedSalary + effectiveCarried).toFixed(2));

  const previewPeriodBudget: MonthBudget = {
    id: selectedMonthId,
    year: selectedYear,
    month: selectedMonth,
    salary: parsedSalary,
    items: templateItems,
    expenses: [],
    paydayStartDay: paydayDay,
    paydayCycleDirection: paydayDay === 1 ? 'starts_on_payday' : cycleDirection,
    customCycleStartDate: useCustomPeriodDates ? customStartDate : undefined,
    customCycleEndDate: useCustomPeriodDates ? customEndDate : undefined,
  };
  const previewCycleRangeLabel = getBudgetCycleRangeLabel(previewPeriodBudget, lang);

  // Selectable months list: all existing months + next calendar month
  const selectableMonthIds = Array.from(
    new Set([
      ...Object.keys(allMonths),
      getMonthId(targetYear, targetMonth),
      selectedMonthId,
    ])
  ).sort();

  const handleSelectTargetMonthId = (mId: string) => {
    playTapSound();
    const { year: y, month: m } = parseMonthId(mId);
    setSelectedYear(y);
    setSelectedMonth(m);
    hydrateForTargetMonth(y, m, false);
  };

  const handleApplyRecommendationPresets = () => {
    playTapSound();
    const nextMap: Record<string, number> = {};
    const nextToggles: Record<string, boolean> = {};
    analysis.envelopeRecommendations.forEach((rec) => {
      nextMap[rec.item.id] = rec.recommendedAllocated;
      nextToggles[rec.item.id] = true;
    });
    setItemAllocations(nextMap);
    setSelectedRecIds(nextToggles);
  };

  const buildFinalItems = (): BudgetItem[] => {
    const baseItems = templateItems.map((it) => {
      const rec = analysis.envelopeRecommendations.find((r) => r.item.id === it.id);
      let nextAmount = it.allocatedAmount;

      if (mode === 'auto') {
        nextAmount =
          autoApplySuggestions && rec ? rec.recommendedAllocated : it.allocatedAmount;
      } else if (mode === 'suggested') {
        const isChecked = selectedRecIds[it.id] !== false;
        if (isChecked) {
          nextAmount =
            itemAllocations[it.id] !== undefined
              ? itemAllocations[it.id]
              : rec
              ? rec.recommendedAllocated
              : it.allocatedAmount;
        }
      } else {
        nextAmount =
          itemAllocations[it.id] !== undefined ? itemAllocations[it.id] : it.allocatedAmount;
      }

      const safeAmt = Math.max(0, Number(Number(nextAmount).toFixed(2)));
      return {
        ...it,
        id: `${selectedMonthId}-${it.id.replace(/^[0-9]{4}-[0-9]{2}-/, '')}`,
        allocatedAmount: safeAmt,
        percentage:
          parsedSalary > 0 ? Number(((safeAmt / parsedSalary) * 100).toFixed(2)) : it.percentage,
        ...(it.isWeeklyFood ? { weeklyAllocation: splitTotalEvenlyInto4(safeAmt) } : {}),
        isPaid: false,
        paidAt: undefined,
      };
    });

    return baseItems;
  };

  const handleConfirm = () => {
    playSuccessSound();
    const nextSettings: PaydayArrivalSettings = {
      arrivalMode: mode,
      autoDetectOnLaunch,
      defaultRolloverAction: rolloverAction,
      autoApplyEndedPeriodSuggestions: autoApplySuggestions,
      lastPromptedCycleKey: paydaySettings.lastPromptedCycleKey,
    };
    onSavePaydaySettings(nextSettings);

    onConfirmPaydayArrival({
      targetYear: selectedYear,
      targetMonth: selectedMonth,
      baseSalary: parsedSalary,
      paydayStartDay: paydayDay,
      paydayCycleDirection: paydayDay === 1 ? 'starts_on_payday' : cycleDirection,
      customCycleStartDate:
        useCustomPeriodDates && customStartDate && customEndDate && customStartDate <= customEndDate
          ? customStartDate
          : undefined,
      customCycleEndDate:
        useCustomPeriodDates && customStartDate && customEndDate && customStartDate <= customEndDate
          ? customEndDate
          : undefined,
      mode,
      rolloverAction,
      carriedSurplus: effectiveCarried,
      unpaidDebts: includeUnpaidDebts ? analysis.unpaidDebts : 0,
      previousMonthId: analysis.endedMonthId || undefined,
      updatedItems: buildFinalItems(),
      manualBreakdown: manualBreakdownObj,
      saveSettings: nextSettings,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200 dark:border-neutral-800 w-full max-w-2xl shadow-2xl overflow-hidden flex flex-col max-h-[93vh]"
        dir={lang === 'ar' ? 'rtl' : 'ltr'}
      >
        {/* Header: Payday Arrival Message */}
        <div className="p-4 sm:p-5 border-b border-neutral-200 dark:border-neutral-800 bg-emerald-950 text-white flex items-start justify-between gap-3 shrink-0">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 flex items-center justify-center shrink-0">
              <Landmark className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base sm:text-lg font-extrabold text-white">
                  {lang === 'ar'
                    ? 'رسالة دخول الأجرة وبداية الشهر المالي الجديد'
                    : 'Message d’arrivée du salaire & Nouveau mois financier'}
                </h2>
                <span className="px-2 py-0.5 rounded-md bg-emerald-500/25 border border-emerald-400/40 text-[10px] font-bold text-emerald-200">
                  Attijariwafa Bank
                </span>
              </div>
              <p className="text-xs text-emerald-100/85 leading-relaxed">
                {lang === 'ar'
                  ? 'يدخل مبلغ الأجرة تلقائياً في حساب التجاري والرصيد، ويبدأ الشهر المالي الجديد مع تحديث الأظرفة وباقي الشهر السابق.'
                  : 'Le salaire est crédité automatiquement sur Attijari et votre Solde global, avec adaptation complète du nouveau cycle.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.cancel}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-emerald-200 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 overflow-y-auto flex-1 space-y-4">
          {/* 1. Target Month & Period Settings */}
          <div className="p-4 rounded-xl bg-neutral-50 dark:bg-neutral-800/50 border border-neutral-200 dark:border-neutral-800 space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2 text-xs font-extrabold text-neutral-900 dark:text-white">
                <Calendar className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span>
                  {lang === 'ar'
                    ? '1. الشهر المالي الجديد وتاريخ صب الأجرة'
                    : '1. Nouveau mois financier & Jour de paie'}
                </span>
              </div>
              <span className="text-[11px] font-mono tabular-nums font-bold text-emerald-700 dark:text-emerald-300">
                {previewCycleRangeLabel}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-neutral-600 dark:text-neutral-300 mb-1">
                  {lang === 'ar' ? 'الشهر المالي المستهدف:' : 'Mois financier :'}
                </label>
                <select
                  value={selectedMonthId}
                  onChange={(e) => handleSelectTargetMonthId(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs font-bold text-neutral-900 dark:text-white focus:outline-emerald-500"
                >
                  {selectableMonthIds.map((mId) => {
                    const p = parseMonthId(mId);
                    return (
                      <option key={mId} value={mId}>
                        {getMonthLabel(p.year, p.month, lang)}
                        {!allMonths[mId] ? (lang === 'ar' ? ' (جديد)' : ' (Nouveau)') : ''}
                      </option>
                    );
                  })}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-neutral-600 dark:text-neutral-300 mb-1">
                  {lang === 'ar' ? 'مبلغ الأجرة الداخلة (د.م):' : 'Salaire entrant (MAD) :'}
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={salaryInput}
                  onChange={(e) => setSalaryInput(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-sm font-bold font-mono tabular-nums text-neutral-900 dark:text-white focus:outline-emerald-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-neutral-600 dark:text-neutral-300 mb-1">
                  {lang === 'ar' ? 'يوم صب الأجرة لهذا الشهر (1–31):' : 'Jour de paie de ce mois :'}
                </label>
                <input
                  type="number"
                  min={1}
                  max={31}
                  value={paydayDay}
                  onChange={(e) =>
                    setPaydayDay(Math.min(31, Math.max(1, parseInt(e.target.value, 10) || 1)))
                  }
                  className="w-full h-10 px-3 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-sm font-bold font-mono tabular-nums text-neutral-900 dark:text-white focus:outline-emerald-500"
                />
              </div>
            </div>

            {paydayDay > 1 && !useCustomPeriodDates && (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setCycleDirection('starts_on_payday')}
                  className={`min-h-[40px] px-3 py-1.5 rounded-xl border text-[11px] font-bold transition-colors cursor-pointer ${
                    cycleDirection === 'starts_on_payday'
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-white dark:bg-neutral-900 text-neutral-700 dark:text-neutral-300 border-neutral-200 dark:border-neutral-700'
                  }`}
                >
                  {lang === 'ar' ? `يبدأ يوم ${paydayDay} من هذا الشهر` : `Démarre le ${paydayDay} de ce mois`}
                </button>
                <button
                  type="button"
                  onClick={() => setCycleDirection('ends_on_payday')}
                  className={`min-h-[40px] px-3 py-1.5 rounded-xl border text-[11px] font-bold transition-colors cursor-pointer ${
                    cycleDirection === 'ends_on_payday'
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-white dark:bg-neutral-900 text-neutral-700 dark:text-neutral-300 border-neutral-200 dark:border-neutral-700'
                  }`}
                >
                  {lang === 'ar' ? `يمتد وينتهي قبل ${paydayDay} منه` : `S'achève avant le ${paydayDay}`}
                </button>
              </div>
            )}

            {/* Specific Period Dates Toggle */}
            <div className="pt-1">
              <label className="inline-flex items-center gap-2 text-xs font-bold text-neutral-700 dark:text-neutral-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={useCustomPeriodDates}
                  onChange={(e) => setUseCustomPeriodDates(e.target.checked)}
                  className="w-4 h-4 rounded accent-emerald-600"
                />
                <span>
                  {lang === 'ar'
                    ? 'تحديد تواريخ مخصصة لهذه الفترة المالية بالضبط'
                    : 'Définir des dates exactes pour cette période financière'}
                </span>
              </label>

              {useCustomPeriodDates && (
                <div className="grid grid-cols-2 gap-3 mt-2">
                  <div>
                    <label className="block text-[11px] text-neutral-500 mb-1">
                      {lang === 'ar' ? 'تاريخ بداية الفترة:' : 'Début période :'}
                    </label>
                    <input
                      type="date"
                      value={customStartDate}
                      onChange={(e) => setCustomStartDate(e.target.value)}
                      className="w-full h-10 px-3 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs font-mono text-neutral-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-neutral-500 mb-1">
                      {lang === 'ar' ? 'تاريخ نهاية الفترة:' : 'Fin période :'}
                    </label>
                    <input
                      type="date"
                      value={customEndDate}
                      onChange={(e) => setCustomEndDate(e.target.value)}
                      className="w-full h-10 px-3 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs font-mono text-neutral-900 dark:text-white"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* 2. Automatic Attijariwafa Bank & Total Solde Deposit Preview */}
          <div className="p-4 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-800/60 space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2 text-xs font-extrabold text-emerald-900 dark:text-emerald-200">
                <Wallet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span>
                  {lang === 'ar'
                    ? '2. الإيداع التلقائي في حساب التجاري والرصيد'
                    : '2. Crédit automatique sur Attijari & Solde'}
                </span>
              </div>
              <span className="text-xs font-mono tabular-nums font-extrabold text-emerald-700 dark:text-emerald-300">
                +{formatMAD(parsedSalary, lang)} → {lang === 'ar' ? 'التجاري' : 'Attijari'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
              <div className="p-3 rounded-xl bg-white dark:bg-neutral-900 border border-emerald-200/70 dark:border-emerald-900/50">
                <div className="text-[11px] text-neutral-500">
                  {lang === 'ar' ? 'رصيد التجاري (قبل ← بعد الصب)' : 'Attijari (Avant → Après)'}
                </div>
                <div className="mt-1 font-mono tabular-nums font-extrabold text-emerald-700 dark:text-emerald-400 text-sm">
                  {formatMAD(attijariBefore, lang)} → {formatMAD(attijariAfter, lang)}
                </div>
              </div>

              <div className="p-3 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800">
                <div className="text-[11px] text-neutral-500">
                  {lang === 'ar'
                    ? `باقي الشهر السابق (${analysis.endedMonthLabel})`
                    : `Reste période (${analysis.endedMonthLabel})`}
                </div>
                <div className="mt-1 font-mono tabular-nums font-extrabold text-sky-700 dark:text-sky-400 text-sm">
                  {analysis.remainingSurplus > 0
                    ? `+${formatMAD(analysis.remainingSurplus, lang)}`
                    : analysis.overspendDeficit > 0
                    ? `-${formatMAD(analysis.overspendDeficit, lang)}`
                    : formatMAD(0, lang)}
                </div>
              </div>

              <div className="p-3 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800">
                <div className="text-[11px] text-neutral-500">
                  {lang === 'ar' ? 'الرصيد الإجمالي الجديد (Solde)' : 'Nouveau Solde Total'}
                </div>
                <div className="mt-1 font-mono tabular-nums font-extrabold text-neutral-900 dark:text-white text-sm">
                  {formatMAD(totalNewSoldePreview, lang)}
                </div>
              </div>
            </div>

            {analysis.insights.length > 0 && (
              <div className="text-[11px] text-emerald-900 dark:text-emerald-200/90 space-y-1 pt-1 border-t border-emerald-200/60 dark:border-emerald-800/40">
                {analysis.insights.map((ins, idx) => (
                  <div key={idx} className="flex items-start gap-1.5">
                    <Info className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                    <span>{ins}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 3. Mode Switcher: Auto | Suggested | Manual */}
          <div className="space-y-3">
            <div className="text-xs font-extrabold text-neutral-800 dark:text-neutral-200">
              {lang === 'ar'
                ? '3. طريقة تحديث وتكييف الحساب والأظرفة عند دخول الأجرة:'
                : '3. Mode d’adaptation du compte et des enveloppes :'}
            </div>

            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => {
                  playTapSound();
                  setMode('auto');
                }}
                className={`min-h-[44px] p-2.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  mode === 'auto'
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-neutral-50 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 border-neutral-200 dark:border-neutral-700'
                }`}
              >
                <Zap className="w-4 h-4 shrink-0" />
                <span>{lang === 'ar' ? 'تلقائي' : 'Automatique'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  playTapSound();
                  setMode('suggested');
                }}
                className={`min-h-[44px] p-2.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  mode === 'suggested'
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-neutral-50 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 border-neutral-200 dark:border-neutral-700'
                }`}
              >
                <Sparkles className="w-4 h-4 shrink-0" />
                <span>{lang === 'ar' ? 'اقتراحات ذكية' : 'Suggestions'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  playTapSound();
                  setMode('manual');
                }}
                className={`min-h-[44px] p-2.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  mode === 'manual'
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-neutral-50 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 border-neutral-200 dark:border-neutral-700'
                }`}
              >
                <SlidersHorizontal className="w-4 h-4 shrink-0" />
                <span>{lang === 'ar' ? 'يدوي بالكامل' : 'Manuel'}</span>
              </button>
            </div>

            {/* MODE A: AUTO */}
            {mode === 'auto' && (
              <div className="p-4 rounded-xl bg-neutral-50 dark:bg-neutral-800/50 border border-neutral-200 dark:border-neutral-800 space-y-3 text-xs">
                <div className="flex items-start gap-2.5 text-neutral-700 dark:text-neutral-300">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <p className="leading-relaxed">
                    {lang === 'ar'
                      ? 'عند التأكيد: سيُفتح الشهر المالي الجديد ويُصب الراتب في التجاري، ويُرحّل باقي الشهر السابق تلقائياً حسب الخيار الافتراضي وتُكيّف الأظرفة بناءً على مصاريف الفترة المنتهية.'
                      : 'À la confirmation : nouveau cycle activé, salaire crédité sur Attijari, reste reporté et enveloppes ajustées automatiquement.'}
                  </p>
                </div>

                <div className="space-y-2 pt-2 border-t border-neutral-200 dark:border-neutral-700">
                  <label className="flex items-center gap-2 font-semibold text-neutral-800 dark:text-neutral-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={autoApplySuggestions}
                      onChange={(e) => setAutoApplySuggestions(e.target.checked)}
                      className="w-4 h-4 rounded accent-emerald-600"
                    />
                    <span>
                      {lang === 'ar'
                        ? 'تطبيق مقترحات إعادة موازنة الأظرفة المبنية على الفترة المنتهية تلقائياً'
                        : 'Appliquer automatiquement les ajustements basés sur la période écoulée'}
                    </span>
                  </label>

                  <label className="flex items-center gap-2 font-semibold text-neutral-800 dark:text-neutral-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={autoDetectOnLaunch}
                      onChange={(e) => setAutoDetectOnLaunch(e.target.checked)}
                      className="w-4 h-4 rounded accent-emerald-600"
                    />
                    <span>
                      {lang === 'ar'
                        ? 'تفعيل دخول الأجرة تلقائياً مستقبلاً عند فتح التطبيق يوم الصب'
                        : 'Activer la réception automatique future au jour de paie'}
                    </span>
                  </label>
                </div>
              </div>
            )}

            {/* Carryover strategy for Suggested & Manual */}
            {(mode === 'suggested' || mode === 'manual') && (
              <div className="p-4 rounded-xl bg-neutral-50 dark:bg-neutral-800/50 border border-neutral-200 dark:border-neutral-800 space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-neutral-800 dark:text-neutral-200">
                    <ArrowRightLeft className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                    <span>
                      {lang === 'ar'
                        ? 'التعامل مع باقي الشهر السابق:'
                        : 'Traitement du reste de la période précédente :'}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] text-neutral-500">
                      {lang === 'ar' ? 'المبلغ المرحّل:' : 'Montant :'}
                    </span>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={carriedSurplusInput}
                      onChange={(e) => setCarriedSurplusInput(e.target.value)}
                      className="w-24 h-8 px-2 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs font-bold font-mono tabular-nums text-neutral-900 dark:text-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {(
                    [
                      {
                        id: 'rehausser_salaire',
                        ar: 'دمجه مع الرصيد ومضاعفة الميزانية',
                        fr: 'Ajouter au budget du nouveau mois',
                      },
                      {
                        id: 'epargne_buffer',
                        ar: 'حفظه في ظرف الشياطة والادخار',
                        fr: 'Placer dans l’enveloppe Épargne',
                      },
                      {
                        id: 'smart_distribute',
                        ar: 'توزيع ذكي (50% ادخار · 30% تغذية · 20% طوارئ)',
                        fr: 'Répartition 50% épargne / 30% alim / 20% imprévus',
                      },
                      {
                        id: 'fresh_salary_only',
                        ar: 'بدء الشهر بمبلغ الأجرة فقط (دون ترحيل الباقي)',
                        fr: 'Démarrer uniquement avec le nouveau salaire',
                      },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setRolloverAction(opt.id)}
                      className={`min-h-[40px] px-3 py-2 rounded-xl border text-[11px] font-bold text-start transition-colors cursor-pointer ${
                        rolloverAction === opt.id
                          ? 'bg-sky-600 text-white border-sky-600'
                          : 'bg-white dark:bg-neutral-900 text-neutral-700 dark:text-neutral-300 border-neutral-200 dark:border-neutral-700'
                      }`}
                    >
                      {lang === 'ar' ? opt.ar : opt.fr}
                    </button>
                  ))}
                </div>

                {analysis.unpaidDebts > 0 && (
                  <label className="flex items-center gap-2 text-xs font-semibold text-amber-700 dark:text-amber-300 cursor-pointer pt-1">
                    <input
                      type="checkbox"
                      checked={includeUnpaidDebts}
                      onChange={(e) => setIncludeUnpaidDebts(e.target.checked)}
                      className="w-4 h-4 rounded accent-amber-600"
                    />
                    <span>
                      {lang === 'ar'
                        ? `تذكير/ترحيل الديون غير المؤداة من الشهر المنتهي (${formatMAD(analysis.unpaidDebts, lang)})`
                        : `Reporter les dettes non payées (${formatMAD(analysis.unpaidDebts, lang)})`}
                    </span>
                  </label>
                )}
              </div>
            )}

            {/* Manual account split option in Manual Mode */}
            {mode === 'manual' && (
              <div className="p-4 rounded-xl bg-neutral-50 dark:bg-neutral-800/50 border border-neutral-200 dark:border-neutral-800 space-y-3">
                <label className="flex items-center gap-2 text-xs font-bold text-neutral-800 dark:text-neutral-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={useManualAccountSplit}
                    onChange={(e) => setUseManualAccountSplit(e.target.checked)}
                    className="w-4 h-4 rounded accent-emerald-600"
                  />
                  <span>
                    {lang === 'ar'
                      ? 'تعديل توزيع السيولة يدوياً بين التجاري و CIH والكاش'
                      : 'Ajuster manuellement les soldes Attijari / CIH / Espèces'}
                  </span>
                </label>

                {useManualAccountSplit && (
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="block text-[11px] text-neutral-500 mb-1">
                        {lang === 'ar' ? 'التجاري (Attijari):' : 'Attijari :'}
                      </label>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={manualAttijariInput}
                        onChange={(e) => setManualAttijariInput(e.target.value)}
                        className="w-full h-10 px-2.5 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs font-bold font-mono tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-neutral-500 mb-1">
                        {lang === 'ar' ? 'كاش (Espèces):' : 'Espèces :'}
                      </label>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={manualEspecesInput}
                        onChange={(e) => setManualEspecesInput(e.target.value)}
                        className="w-full h-10 px-2.5 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs font-bold font-mono tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-neutral-500 mb-1">CIH Bank:</label>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={manualCihInput}
                        onChange={(e) => setManualCihInput(e.target.value)}
                        className="w-full h-10 px-2.5 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs font-bold font-mono tabular-nums"
                      />
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Envelope Allocations Table (Suggested / Manual) */}
            {(mode === 'suggested' || mode === 'manual') &&
              analysis.envelopeRecommendations.length > 0 && (
                <div className="p-4 rounded-xl bg-neutral-50 dark:bg-neutral-800/50 border border-neutral-200 dark:border-neutral-800 space-y-2.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-xs font-extrabold text-neutral-800 dark:text-neutral-200">
                      {mode === 'suggested'
                        ? lang === 'ar'
                          ? 'مقترحات الأظرفة المبنية على الشهر/الفترة المنتهية:'
                          : 'Suggestions d’enveloppes basées sur la période écoulée :'
                        : lang === 'ar'
                        ? 'تخصيص مبالغ الأظرفة يدوياً للشهر الجديد:'
                        : 'Allocation manuelle des enveloppes :'}
                    </span>
                    <button
                      type="button"
                      onClick={handleApplyRecommendationPresets}
                      className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                    >
                      {lang === 'ar' ? 'إعادة ضبط على المقترح الذكي' : 'Réinitialiser suggestions'}
                    </button>
                  </div>

                  <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                    {analysis.envelopeRecommendations.map((rec) => {
                      const val =
                        itemAllocations[rec.item.id] !== undefined
                          ? itemAllocations[rec.item.id]
                          : rec.recommendedAllocated;
                      const isChecked = selectedRecIds[rec.item.id] !== false;

                      return (
                        <div
                          key={rec.item.id}
                          className="p-2.5 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 flex items-center justify-between gap-2"
                        >
                          <div className="flex items-start gap-2 min-w-0 flex-1">
                            {mode === 'suggested' && (
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={(e) =>
                                  setSelectedRecIds((prev) => ({
                                    ...prev,
                                    [rec.item.id]: e.target.checked,
                                  }))
                                }
                                className="w-4 h-4 mt-1 rounded accent-emerald-600 shrink-0"
                              />
                            )}
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="text-xs font-bold text-neutral-900 dark:text-white truncate">
                                  {rec.item.name}
                                </span>
                                {rec.actionType === 'boost' && (
                                  <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-sky-700 dark:text-sky-300 bg-sky-50 dark:bg-sky-950/50 px-1.5 py-0.5 rounded">
                                    <TrendingUp className="w-3 h-3" />
                                    {lang === 'ar' ? 'تعزيز' : 'Hausse'}
                                  </span>
                                )}
                                {rec.actionType === 'trim' && (
                                  <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 px-1.5 py-0.5 rounded">
                                    <TrendingDown className="w-3 h-3" />
                                    {lang === 'ar' ? 'تقليص' : 'Baisse'}
                                  </span>
                                )}
                                {rec.actionType === 'protect_fixed' && (
                                  <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 px-1.5 py-0.5 rounded">
                                    <ShieldCheck className="w-3 h-3" />
                                    {lang === 'ar' ? 'ثابت' : 'Fixe'}
                                  </span>
                                )}
                              </div>
                              <p className="text-[10px] text-neutral-500 mt-0.5 leading-snug">
                                {rec.reason}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <input
                              type="number"
                              min={0}
                              step="10"
                              value={val}
                              onChange={(e) => {
                                const v = Math.max(0, parseFloat(e.target.value) || 0);
                                setItemAllocations((prev) => ({ ...prev, [rec.item.id]: v }));
                              }}
                              className="w-24 h-9 px-2 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-xs font-bold font-mono tabular-nums text-neutral-900 dark:text-white"
                            />
                            <span className="text-[10px] text-neutral-400 font-bold">
                              {lang === 'ar' ? 'د.م' : 'MAD'}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 flex items-center justify-between gap-2 shrink-0 flex-wrap">
          <div className="text-[11px] text-neutral-500 font-mono tabular-nums">
            {lang === 'ar'
              ? `الإيداع في التجاري: +${formatMAD(parsedSalary, lang)}`
              : `Crédit Attijari : +${formatMAD(parsedSalary, lang)}`}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] px-4 py-2 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-xs font-bold text-neutral-700 dark:text-neutral-300 cursor-pointer"
            >
              {t.cancel}
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              className="min-h-[40px] px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>
                {lang === 'ar'
                  ? 'تأكيد دخول الأجرة وبداية الشهر المالي'
                  : 'Valider l’arrivée du salaire & démarrer'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
