import React, { useState, useEffect, useRef } from 'react';
import {
  Plus,
  Trash2,
  Info,
  Sparkles,
  CheckCircle2,
  SlidersHorizontal,
  AlertTriangle,
  Volume2,
  ArrowLeftRight,
  ChevronDown,
  ChevronUp,
  Check,
  ShieldCheck,
  Pencil,
  Scale,
  Calculator,
  X,
} from 'lucide-react';
import { MonthBudget, CustomWeekConfig, PaymentAccountSource, DailyExpense } from '../types/budget';
import {
  formatMAD,
  getActiveFinancialWeek,
  resolveExpenseWeekNumber,
  parseExpenseAmountInput,
  formatToDateStr,
  splitTotalEvenlyInto4,
  splitTotalByWeekDays,
  rebalanceOtherWeeks,
  getSoldeBreakdown,
  calculateTotalSpent,
  getPaymentSourceLabel,
  PAYMENT_ACCOUNT_ORDER,
  PAYMENT_ACCOUNT_META,
  isFoodExpense,
  getEnvelopeSpendingProgress,
} from '../utils/budgetUtils';
import { Language, TRANSLATIONS } from '../i18n/translations';
import { EditWeeklyEnvelopesModal } from './EditWeeklyEnvelopesModal';
import { FoodHouseholdAvatar } from './FoodHouseholdAvatar';
import { PredictiveDepletionAlerts } from './PredictiveDepletionAlerts';
import { playTapSound, playSuccessSound, speakText } from '../services/audioService';

interface WeeklyFoodViewProps {
  currentBudget: MonthBudget;
  onAddFoodExpense: (
    weekNumber: number,
    amount: number,
    description: string,
    date: string,
    paymentSource?: PaymentAccountSource
  ) => void;
  onDeleteExpense: (expenseId: string) => void;
  onEditExpense?: (expense: DailyExpense) => void;
  onSaveCustomWeeks?: (
    customWeeks: CustomWeekConfig[],
    weeklyAllocation: number[],
    direction?: 'starts_on_payday' | 'ends_on_payday'
  ) => void;
  onAdvanceWeeklyFoodBudget?: (
    fromWeekNumber: number,
    toWeekNumber: number,
    amount: number
  ) => void;
  onTransferBetweenEnvelopes?: (
    sourceItemId: string,
    targetItemId: string,
    amount: number,
    reason: string
  ) => void;
  onOpenTransferForTarget?: (itemId: string) => void;
  onOpenPaydayDistribution?: () => void;
  lang: Language;
}

export const WeeklyFoodView: React.FC<WeeklyFoodViewProps> = ({
  currentBudget,
  onAddFoodExpense,
  onDeleteExpense,
  onEditExpense,
  onSaveCustomWeeks,
  onAdvanceWeeklyFoodBudget,
  onTransferBetweenEnvelopes,
  onOpenTransferForTarget,
  onOpenPaydayDistribution,
  lang,
}) => {
  const t = TRANSLATIONS[lang];
  const { items, expenses } = currentBudget;

  // Active week & all weeks
  const { activeWeek, allWeeks } = getActiveFinancialWeek(currentBudget, lang);
  const financialWeeks = allWeeks;

  const foodItem =
    items.find((i) => i.isWeeklyFood) ||
    items.find(
      (i) =>
        i.name.includes('التغذية') ||
        i.name.includes('أكل') ||
        i.name.toLowerCase().includes('alimentation')
    );

  const totalFoodBudget = foodItem ? foodItem.allocatedAmount : 2000;
  const fallbackSplit = splitTotalEvenlyInto4(totalFoodBudget);
  const weeklyAllocation =
    foodItem?.weeklyAllocation && foodItem.weeklyAllocation.length === 4
      ? foodItem.weeklyAllocation.map((v, i) =>
          typeof v === 'number' && Number.isFinite(v) ? Math.max(0, v) : fallbackSplit[i]
        )
      : fallbackSplit;

  const currentRealWeek = activeWeek.weekNumber;

  const [isEditWeeksOpen, setIsEditWeeksOpen] = useState(false);
  const [isTransferBetweenWeeksOpen, setIsTransferBetweenWeeksOpen] = useState(false);
  const [sourceWeek, setSourceWeek] = useState<number>(2);
  const [targetWeek, setTargetWeek] = useState<number>(1);
  const [transferAmountInput, setTransferAmountInput] = useState<string>('');
  const [transferSuccessToast, setTransferSuccessToast] = useState<string | null>(null);
  const [pendingTransferConfirm, setPendingTransferConfirm] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const quickFormRef = useRef<HTMLDivElement | null>(null);
  const amountInputRef = useRef<HTMLInputElement | null>(null);

  const showTransferToast = (msg: string) => {
    setTransferSuccessToast(msg);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setTransferSuccessToast(null);
      toastTimerRef.current = null;
    }, 3500);
  };

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!isTransferBetweenWeeksOpen) return;
    setPendingTransferConfirm(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPendingTransferConfirm(null);
        setIsTransferBetweenWeeksOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isTransferBetweenWeeksOpen]);

  // Manual vs Automatic per-week allocation controls
  const [showManualWeeksPanel, setShowManualWeeksPanel] = useState(false);
  const [manualWeeksDraft, setManualWeeksDraft] = useState<string[]>(() =>
    weeklyAllocation.map((n) => String(n))
  );
  const [editingSingleWeek, setEditingSingleWeek] = useState<number | null>(null);
  const [singleWeekDraft, setSingleWeekDraft] = useState<string>('');
  const [rebalanceOnSingleEdit, setRebalanceOnSingleEdit] = useState<boolean>(false);

  const weeklyAllocKey = (foodItem?.weeklyAllocation || []).join(',');
  useEffect(() => {
    setManualWeeksDraft(weeklyAllocation.map((n) => String(n)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [foodItem?.allocatedAmount, weeklyAllocKey]);

  // Open/closed state for each weekly envelope:
  // On mobile (< 768px), open only the active week by default so the screen stays crisp and navigable;
  // On desktop/tablet, open all 4 weeks for full side-by-side overview.
  const [openWeeks, setOpenWeeks] = useState<Record<number, boolean>>(() => {
    const isNarrowMobile = typeof window !== 'undefined' && window.innerWidth < 768;
    if (isNarrowMobile) {
      return {
        1: currentRealWeek === 1,
        2: currentRealWeek === 2,
        3: currentRealWeek === 3,
        4: currentRealWeek === 4,
      };
    }
    return { 1: true, 2: true, 3: true, 4: true };
  });

  const scrollToQuickForm = (weekNum?: number) => {
    if (typeof weekNum === 'number') {
      setSelectedWeek(weekNum);
      setOpenWeeks((prev) => ({ ...prev, [weekNum]: true }));
    }
    setFormError(null);
    window.requestAnimationFrame(() => {
      quickFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      window.setTimeout(() => {
        amountInputRef.current?.focus({ preventScroll: true });
      }, 280);
    });
  };

  const toggleWeekOpen = (wNum: number) => {
    playTapSound();
    setOpenWeeks((prev) => ({ ...prev, [wNum]: !prev[wNum] }));
  };

  const handleOpenAllWeeks = () => {
    playTapSound();
    setOpenWeeks({ 1: true, 2: true, 3: true, 4: true });
  };

  const handleCloseAllWeeks = () => {
    playTapSound();
    setOpenWeeks({ 1: false, 2: false, 3: false, 4: false });
  };

  const [date, setDate] = useState<string>(() => formatToDateStr(new Date()));

  const [selectedWeek, setSelectedWeek] = useState<number>(() => currentRealWeek);
  const [amountInput, setAmountInput] = useState<string>('');
  const [description, setDescription] = useState<string>('');
  const [paymentSource, setPaymentSource] = useState<PaymentAccountSource>('especes');

  const soldeBreakdown = getSoldeBreakdown(
    currentBudget,
    currentBudget.salary - calculateTotalSpent(expenses)
  );

  useEffect(() => {
    const fwList = getActiveFinancialWeek(currentBudget, lang).allWeeks;
    const todayStr = formatToDateStr(new Date());
    const inBudgetRange = fwList.some((w) => todayStr >= w.startDate && todayStr <= w.endDate);
    if (inBudgetRange) {
      setDate(todayStr);
      setSelectedWeek(resolveExpenseWeekNumber(todayStr, currentBudget));
    } else if (fwList[0]?.startDate) {
      setDate(fwList[0].startDate);
      setSelectedWeek(1);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentBudget.id, currentBudget.paydayStartDay, currentBudget.paydayCycleDirection]);

  // Handle Darija & Arabic/French decimal parsing
  const effectiveAmount = parseExpenseAmountInput(amountInput) ?? NaN;

  const handleDateChange = (newDate: string) => {
    setDate(newDate);
    const calculatedWeek = resolveExpenseWeekNumber(newDate, currentBudget);
    setSelectedWeek(calculatedWeek);
  };

  const quickTags = lang === 'ar' ? [
    'خضار وفواكه (السويقة)',
    'لحوم ودجاج',
    'أسماك (الحوت)',
    'بقال وهري (زيت، سكر، دقيق)',
    'حليب وخبز وبيض',
  ] : [
    'Fruits & Légumes (Marché)',
    'Boucherie & Volailles',
    'Poissonnerie',
    'Épicerie (Huile, Sucre, Farine)',
    'Lait, Pain & Œufs',
  ];

  const darijaAmountPresets =
    lang === 'ar'
      ? [
          { label: '50 د.م', value: '50' },
          { label: '100 د.م', value: '100' },
          { label: '200 د.م', value: '200' },
          { label: 'عشرين درهم', value: 'عشرين درهم' },
          { label: 'مية وخمسين', value: 'مية وخمسين' },
        ]
      : [
          { label: '20 MAD', value: '20' },
          { label: '50 MAD', value: '50' },
          { label: '100 MAD', value: '100' },
          { label: '150 MAD', value: '150' },
          { label: '200 MAD', value: '200' },
        ];

  // Filter expenses related to food (either from Food envelope OR directed openly to 'food')
  const foodExpenses = expenses.filter((e) => isFoodExpense(e, foodItem, items));

  const totalFoodSpent = foodExpenses.reduce((sum, e) => sum + e.amount, 0);
  const totalFoodRemaining = totalFoodBudget - totalFoodSpent;

  // =========================================================================
  // USER REQUEST: CASCADE AUTO-SPILLOVER ACROSS WEEKS (S1 -> S2 -> S3 -> S4)
  // "فاش فاظرفة التغذية فاش يسالي مثلا مبلغ الاسبوع الاول يبدا ياخذ المصاريف الموالية من ظرف الاسبوع الثاني وهكذا ذواليك"
  // =========================================================================
  interface WeekSpilloverStats {
    weekNumber: number;
    baseAllocated: number;
    rawSpent: number;
    deficitSpilledToNext: number; // Deficit this week pushed forward to next week
    borrowedFromNext: number; // Amount pulled from next week
    deductedToCoverPrev: number; // Amount this week surrendered to cover previous week
    effectiveAllocated: number; // Base minus what was surrendered to previous weeks
    effectiveRemaining: number;
    isDepleted: boolean;
    expenses: typeof foodExpenses;
  }

  const weekStats: WeekSpilloverStats[] = [];
  let accumulatedDeficitToCover = 0;

  for (let w = 1; w <= 4; w++) {
    const baseAlloc = weeklyAllocation[w - 1] ?? Math.round(totalFoodBudget / 4);

    const wExpenses = foodExpenses.filter((e) => {
      const resolvedWk = e.weekNumber || resolveExpenseWeekNumber(e.date, currentBudget);
      return resolvedWk === w;
    });

    const rawSpent = wExpenses.reduce((sum, e) => sum + e.amount, 0);

    // What this week gives up to cover accumulated deficits from earlier weeks
    const deductedToCoverPrev = Math.min(baseAlloc, accumulatedDeficitToCover);
    const effectiveAlloc = Math.max(0, baseAlloc - deductedToCoverPrev);

    // After satisfying previous deficits, how much deficit still lingers plus this week's own spending?
    const uncoveredPrev = accumulatedDeficitToCover - deductedToCoverPrev;
    const ownDeficit = Math.max(0, rawSpent - effectiveAlloc);
    const totalDeficit = uncoveredPrev + ownDeficit;

    // This week's remaining balance
    const effectiveRemaining = effectiveAlloc - rawSpent;

    weekStats.push({
      weekNumber: w,
      baseAllocated: baseAlloc,
      rawSpent,
      deficitSpilledToNext: totalDeficit,
      borrowedFromNext: ownDeficit,
      deductedToCoverPrev,
      effectiveAllocated: effectiveAlloc,
      effectiveRemaining,
      isDepleted: effectiveRemaining <= 0,
      expenses: wExpenses,
    });

    accumulatedDeficitToCover = totalDeficit;
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const finalAmt = effectiveAmount;
    if (!finalAmt || isNaN(finalAmt) || finalAmt <= 0) {
      setFormError(
        lang === 'ar'
          ? 'يرجى إدخال مبلغ صحيح أكبر من 0 (مثل: 120 أو خمسين درهم)'
          : 'Veuillez saisir un montant valide supérieur à 0 (ex: 120)'
      );
      amountInputRef.current?.focus();
      return;
    }
    setFormError(null);

    // Check if the selected week is depleted, alert the user about auto-rollover
    const targetStat = weekStats[selectedWeek - 1];
    let noteDesc = description.trim() || `${t.recordPurchaseInWeek} ${selectedWeek}`;

    if (targetStat && targetStat.effectiveRemaining <= 0) {
      if (selectedWeek < 4) {
        noteDesc = `${noteDesc} (اقتطاع تلقائي من الأسبوع ${selectedWeek + 1})`;
      } else {
        noteDesc = `${noteDesc} (اقتطاع تلقائي من ظرف التوفير / شياطة الاحتياط)`;
      }
    }

    onAddFoodExpense(selectedWeek, finalAmt, noteDesc, date, paymentSource);
    setAmountInput('');
    setDescription('');
    setOpenWeeks((prev) => ({ ...prev, [selectedWeek]: true }));
    showTransferToast(
      lang === 'ar'
        ? `تم تسجيل ${formatMAD(finalAmt, lang)} في ظرف الأسبوع ${selectedWeek} بنجاح!`
        : `${formatMAD(finalAmt, lang)} enregistrés dans la semaine ${selectedWeek} !`
    );
  };

  // Direct transfer between weeks handler
  const executeTransferConfirmed = (amt: number) => {
    const newAlloc = [...weeklyAllocation];
    const srcIdx = sourceWeek - 1;
    const tgtIdx = targetWeek - 1;

    newAlloc[srcIdx] = Math.max(0, Number((newAlloc[srcIdx] - amt).toFixed(2)));
    newAlloc[tgtIdx] = Number((newAlloc[tgtIdx] + amt).toFixed(2));

    if (onSaveCustomWeeks) {
      onSaveCustomWeeks(currentBudget.customWeeks || [], newAlloc);
      playSuccessSound();
      showTransferToast(
        lang === 'ar'
          ? `تم نقل ${amt} درهم بنجاح من الأسبوع ${sourceWeek} إلى الأسبوع ${targetWeek}!`
          : `${amt} MAD transférés de la semaine ${sourceWeek} à la semaine ${targetWeek} !`
      );
      setIsTransferBetweenWeeksOpen(false);
      setPendingTransferConfirm(null);
      setTransferAmountInput('');
    }
  };

  const handleExecuteTransferBetweenWeeks = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedAmt = parseExpenseAmountInput(transferAmountInput);
    const amt = parsedAmt !== null ? parsedAmt : NaN;
    if (!Number.isFinite(amt) || amt <= 0 || sourceWeek === targetWeek) return;

    const srcIdx = sourceWeek - 1;
    if (weeklyAllocation[srcIdx] < amt && !pendingTransferConfirm) {
      setPendingTransferConfirm(
        lang === 'ar'
          ? `مخصص الأسبوع ${sourceWeek} (${weeklyAllocation[srcIdx]} د.م) أقل من المبلغ المطلوب (${amt} د.م). اضغط "تأكيد النقل رغم الفرق" للمتابعة.`
          : `Le budget de la semaine ${sourceWeek} (${weeklyAllocation[srcIdx]} MAD) est inférieur. Cliquez pour confirmer.`
      );
      return;
    }

    executeTransferConfirmed(amt);
  };

  const handleApplyAutoDistribution = (mode: 'even' | 'by_days') => {
    if (!onSaveCustomWeeks) return;
    playSuccessSound();
    const nextAlloc =
      mode === 'even'
        ? splitTotalEvenlyInto4(totalFoodBudget)
        : splitTotalByWeekDays(totalFoodBudget, financialWeeks);
    onSaveCustomWeeks(currentBudget.customWeeks || [], nextAlloc);
    setManualWeeksDraft(nextAlloc.map((n) => String(n)));
    showTransferToast(
      mode === 'even'
        ? lang === 'ar'
          ? 'تم توزيع ميزانية التغذية تلقائياً بالتساوي على الأسابيع الأربعة!'
          : 'Budget réparti automatiquement à parts égales !'
        : lang === 'ar'
        ? 'تم توزيع ميزانية التغذية تلقائياً حسب عدد أيام كل أسبوع!'
        : 'Budget réparti automatiquement selon la durée de chaque semaine !'
    );
  };

  const handleSaveManualAllWeeks = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSaveCustomWeeks) return;
    const nextAlloc = manualWeeksDraft.map((s) => {
      const parsed = parseExpenseAmountInput(s);
      return parsed !== null && Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
    });
    playSuccessSound();
    onSaveCustomWeeks(currentBudget.customWeeks || [], nextAlloc);
    setShowManualWeeksPanel(false);
    showTransferToast(
      lang === 'ar'
        ? 'تم حفظ المبالغ المخصصة لكل أسبوع يدوياً!'
        : 'Budgets hebdomadaires enregistrés manuellement !'
    );
  };

  const handleSaveSingleWeekAmount = (weekNum: number) => {
    if (!onSaveCustomWeeks) return;
    const parsed = parseExpenseAmountInput(singleWeekDraft);
    if (parsed === null || !Number.isFinite(parsed) || parsed < 0) return;
    const idx = weekNum - 1;
    const nextAlloc = rebalanceOnSingleEdit
      ? rebalanceOtherWeeks(weeklyAllocation, idx, parsed, totalFoodBudget)
      : weeklyAllocation.map((v, i) => (i === idx ? parsed : v));
    playSuccessSound();
    onSaveCustomWeeks(currentBudget.customWeeks || [], nextAlloc);
    setEditingSingleWeek(null);
    showTransferToast(
      lang === 'ar'
        ? rebalanceOnSingleEdit
          ? `تم تعديل الأسبوع ${weekNum} وإعادة توزيع الباقي تلقائياً!`
          : `تم تعديل مخصص الأسبوع ${weekNum} إلى ${formatMAD(parsed, lang)}!`
        : `Semaine ${weekNum} mise à jour !`
    );
  };

  const handleReadFoodSummary = () => {
    playTapSound();
    const textAr = `أخي فهد، إجمالي ميزانية التغذية هو ${totalFoodBudget} درهم. المصروف حتى الآن ${totalFoodSpent} درهم، والمتبقي هو ${totalFoodRemaining} درهم. نظام الترحيل التلقائي مفعل، فإذا نفد أي أسبوع يتم الاقتطاع تلقائياً من الأسبوع الموالي.`;
    const textFr = `Frère Fahd, budget alimentation : ${totalFoodBudget} MAD. Dépensé : ${totalFoodSpent} MAD. Reste : ${totalFoodRemaining} MAD. Le report automatique entre semaines est actif.`;
    speakText(lang === 'ar' ? textAr : textFr, lang);
  };

  return (
    <div className="space-y-6">
      {/* Toast feedback */}
      {transferSuccessToast && (
        <div className="p-4 bg-emerald-600 text-white font-bold text-xs rounded-2xl shadow-lg flex items-center justify-between animate-in fade-in slide-in-from-top-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-emerald-200" />
            <span>{transferSuccessToast}</span>
          </div>
          <button
            type="button"
            aria-label={lang === 'ar' ? 'إغلاق الإشعار' : 'Fermer'}
            onClick={() => setTransferSuccessToast(null)}
            className="text-white/80 hover:text-white p-1 cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* Global Food Header Banner */}
      <div className="bg-gradient-to-r from-emerald-900 via-teal-900 to-slate-900 text-white rounded-3xl p-4 sm:p-6 shadow-xl relative overflow-hidden border border-emerald-700/50">
        <div className="absolute top-0 right-0 w-64 h-64 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 relative z-10">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-11 h-11 sm:w-13 sm:h-13 rounded-2xl bg-white/15 border border-white/20 text-amber-300 flex items-center justify-center text-xl sm:text-2xl shadow-inner shrink-0">
              🛒
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center flex-wrap gap-1.5 sm:gap-2">
                <h2 className="text-base sm:text-xl font-black tracking-tight text-white">
                  {t.weeklyFoodTitle}
                </h2>
                <span className="text-[10px] sm:text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-400/20 text-amber-300 border border-amber-300/30 whitespace-nowrap">
                  {lang === 'ar' ? 'ترحيل تسلسلي ذكي ⚡' : 'Spillover Auto'}
                </span>
                <button
                  type="button"
                  onClick={handleReadFoodSummary}
                  title={lang === 'ar' ? 'استماع صوتي' : 'Écouter'}
                  aria-label={lang === 'ar' ? 'استماع صوتي' : 'Écouter'}
                  className="tactile-touch w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
                >
                  <Volume2 className="w-4 h-4 text-amber-300" />
                </button>
              </div>
              <p className="text-[11px] sm:text-xs text-emerald-200 mt-1 max-w-xl leading-snug">
                {lang === 'ar'
                  ? 'عندما ينفد مخصص أسبوع يتم الاقتطاع تلقائياً من الأسبوع الموالي دون توقف.'
                  : 'Report automatique : dès qu’une semaine s’épuise, les dépenses basculent sur la suivante.'}
              </p>
            </div>
          </div>

          {/* Quick Metrics & Primary Actions (Mobile-First Grid) */}
          <div className="flex flex-col gap-2.5 w-full lg:w-auto shrink-0">
            <div className="grid grid-cols-3 gap-2">
              <div className="bg-white/10 backdrop-blur-md px-2.5 sm:px-3.5 py-2 rounded-2xl border border-white/15 min-w-0">
                <div className="text-[9.5px] sm:text-[10px] text-emerald-200 font-bold truncate">{t.totalFoodBudget}</div>
                <div className="text-xs sm:text-base font-black font-mono tabular-nums text-white truncate">
                  {formatMAD(totalFoodBudget, lang)}
                </div>
              </div>

              <div className="bg-white/10 backdrop-blur-md px-2.5 sm:px-3.5 py-2 rounded-2xl border border-white/15 min-w-0">
                <div className="text-[9.5px] sm:text-[10px] text-amber-300 font-bold truncate">{t.foodSpentSoFar}</div>
                <div className="text-xs sm:text-base font-black font-mono tabular-nums text-amber-300 truncate">
                  {formatMAD(totalFoodSpent, lang)}
                </div>
              </div>

              <div className="bg-white/10 backdrop-blur-md px-2.5 sm:px-3.5 py-2 rounded-2xl border border-white/15 min-w-0">
                <div className="text-[9.5px] sm:text-[10px] text-emerald-200 font-bold truncate">{t.foodRemaining}</div>
                <div className={`text-xs sm:text-base font-black font-mono tabular-nums truncate ${totalFoodRemaining >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>
                  {formatMAD(totalFoodRemaining, lang)}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
              {/* Instant Jump to Quick Add Form */}
              <button
                type="button"
                onClick={() => {
                  playTapSound();
                  scrollToQuickForm(currentRealWeek);
                }}
                className="tactile-touch col-span-2 sm:col-span-1 min-h-[40px] px-3.5 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs rounded-2xl shadow-md transition-all flex items-center justify-center gap-1.5 active:scale-95 cursor-pointer"
              >
                <Plus className="w-4 h-4 stroke-[2.8]" />
                <span>{lang === 'ar' ? `تسجيل مصروف (الأسبوع ${currentRealWeek})` : `Ajouter (S${currentRealWeek})`}</span>
              </button>

              {/* Direct Transfer Button Between Weeks */}
              {onSaveCustomWeeks && (
                <button
                  type="button"
                  onClick={() => {
                    playTapSound();
                    setPendingTransferConfirm(null);
                    setSourceWeek(currentRealWeek === 4 ? 3 : currentRealWeek + 1);
                    setTargetWeek(currentRealWeek);
                    setIsTransferBetweenWeeksOpen(true);
                  }}
                  className="tactile-touch min-h-[40px] px-3 py-2 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-white font-extrabold text-xs rounded-2xl shadow-md transition-all flex items-center justify-center gap-1.5 active:scale-95 cursor-pointer"
                >
                  <ArrowLeftRight className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{lang === 'ar' ? 'نقل بين الأسابيع' : 'Transférer'}</span>
                </button>
              )}

              {onSaveCustomWeeks && (
                <button
                  type="button"
                  onClick={() => {
                    playTapSound();
                    setIsEditWeeksOpen(true);
                  }}
                  className="tactile-touch min-h-[40px] px-3 py-2 bg-white/15 hover:bg-white/25 border border-white/20 text-white font-extrabold text-xs rounded-2xl transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                  <span className="truncate">{lang === 'ar' ? 'ضبط الأسابيع' : 'Semaines'}</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Global Flap & Auto/Manual Distribution Controls */}
        <div className="mt-3.5 pt-3 border-t border-white/15 flex flex-wrap items-center justify-between gap-2 text-xs relative z-10">
          <div className="flex flex-wrap items-center gap-1.5">
            {onSaveCustomWeeks && (
              <>
                <span className="text-emerald-200 font-bold me-1 text-[11px]">
                  {lang === 'ar' ? 'التوزيع:' : 'Répartir :'}
                </span>
                <button
                  type="button"
                  onClick={() => handleApplyAutoDistribution('even')}
                  className="tactile-touch min-h-[34px] px-2.5 py-1 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-white text-[11px] font-bold inline-flex items-center gap-1 transition-colors cursor-pointer"
                >
                  <Scale className="w-3 h-3 text-emerald-300 shrink-0" />
                  <span>{lang === 'ar' ? 'متساوٍ (25%)' : 'Égal (25%)'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyAutoDistribution('by_days')}
                  className="tactile-touch min-h-[34px] px-2.5 py-1 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-white text-[11px] font-bold inline-flex items-center gap-1 transition-colors cursor-pointer"
                >
                  <Calculator className="w-3 h-3 text-sky-300 shrink-0" />
                  <span>{lang === 'ar' ? 'بالأيام' : '/ jours'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    playTapSound();
                    setManualWeeksDraft(weeklyAllocation.map((n) => String(n)));
                    setShowManualWeeksPanel((v) => !v);
                  }}
                  className={`tactile-touch min-h-[34px] px-2.5 py-1 rounded-xl border text-[11px] font-bold inline-flex items-center gap-1 transition-colors cursor-pointer ${
                    showManualWeeksPanel
                      ? 'bg-emerald-500 border-emerald-400 text-white'
                      : 'bg-white/15 hover:bg-white/25 border-white/20 text-white'
                  }`}
                >
                  <Pencil className="w-3 h-3 shrink-0" />
                  <span>{lang === 'ar' ? 'يدوي' : 'Manuel'}</span>
                </button>
              </>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleOpenAllWeeks}
              className="tactile-touch min-h-[34px] px-2.5 py-1 rounded-xl bg-white/10 hover:bg-white/20 text-white text-[11px] font-bold transition-colors cursor-pointer"
            >
              {lang === 'ar' ? 'فتح الكل' : 'Ouvrir'}
            </button>
            <button
              type="button"
              onClick={handleCloseAllWeeks}
              className="tactile-touch min-h-[34px] px-2.5 py-1 rounded-xl bg-white/10 hover:bg-white/20 text-white text-[11px] font-bold transition-colors cursor-pointer"
            >
              {lang === 'ar' ? 'طي الكل' : 'Fermer'}
            </button>
          </div>
        </div>
      </div>

      {/* DEDICATED INTERACTIVE EXPRESSIVE FOOD & HOUSEHOLD AVATAR */}
      <FoodHouseholdAvatar
        currentBudget={currentBudget}
        lang={lang}
        onQuickLogFood={() => scrollToQuickForm(currentRealWeek)}
      />

      {/* PREDICTIVE FOOD PACE & WEEKLY DEPLETION ALERT */}
      <PredictiveDepletionAlerts
        currentBudget={currentBudget}
        lang={lang}
        onlyFood
        onAdvanceWeeklyFoodBudget={onAdvanceWeeklyFoodBudget}
        onTransferBetweenEnvelopes={onTransferBetweenEnvelopes}
        onOpenTransferModal={onOpenTransferForTarget}
        onOpenPaydayDistribution={onOpenPaydayDistribution}
      />

      {/* EXPANDABLE MANUAL PER-WEEK ALLOCATION PANEL */}
      {showManualWeeksPanel && onSaveCustomWeeks && (
        <form
          onSubmit={handleSaveManualAllWeeks}
          className="bg-white dark:bg-[#111827] rounded-3xl border border-teal-200 dark:border-teal-800 p-4 sm:p-5 shadow-sm space-y-3.5 animate-in fade-in duration-200"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                {lang === 'ar'
                  ? 'التعديل اليدوي لمخصص كل أسبوع على حدة'
                  : 'Modifier manuellement le budget de chaque semaine'}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {lang === 'ar'
                  ? 'حدد مبلغ كل أسبوع كما يناسبك أو استخدم أزرار التوزيع التلقائي أعلاه'
                  : 'Définissez le montant de chaque semaine ou utilisez la répartition auto ci-dessus'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowManualWeeksPanel(false)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              aria-label={t.cancel}
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[0, 1, 2, 3].map((idx) => {
              const fw = financialWeeks[idx];
              return (
                <div
                  key={idx}
                  className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 space-y-1.5"
                >
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-extrabold text-slate-900 dark:text-white">
                      {lang === 'ar' ? `الأسبوع ${idx + 1}` : `Semaine ${idx + 1}`}
                    </span>
                    <span className="font-mono text-[10px] text-slate-400 truncate">
                      {fw?.label || ''}
                    </span>
                  </div>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={manualWeeksDraft[idx] ?? '0'}
                    onChange={(e) => {
                      const next = [...manualWeeksDraft];
                      next[idx] = e.target.value;
                      setManualWeeksDraft(next);
                    }}
                    className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] text-sm font-black font-mono tabular-nums text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-teal-600"
                    required
                  />
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="text-xs font-bold text-slate-600 dark:text-slate-300 font-mono tabular-nums">
              {lang === 'ar' ? 'المجموع الجديد:' : 'Nouveau total :'}{' '}
              <strong className="text-emerald-700 dark:text-emerald-400">
                {formatMAD(
                  manualWeeksDraft.reduce((s, v) => {
                    const num = parseExpenseAmountInput(v);
                    return s + (num !== null && Number.isFinite(num) && num > 0 ? num : 0);
                  }, 0),
                  lang
                )}
              </strong>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowManualWeeksPanel(false)}
                className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-bold cursor-pointer"
              >
                {t.cancel}
              </button>
              <button
                type="submit"
                className="min-h-[38px] px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                <span>{lang === 'ar' ? 'حفظ مخصصات الأسابيع' : 'Enregistrer'}</span>
              </button>
            </div>
          </div>
        </form>
      )}

      {/* 4 REALISTIC PHYSICAL ENVELOPES WITH AUTO-SPILLOVER */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        {weekStats.map((st) => {
          const wNum = st.weekNumber;
          const fWeek = financialWeeks.find((fw) => fw.weekNumber === wNum);
          const isCurrent = fWeek?.isCurrent || wNum === currentRealWeek;
          const isWeekOpen = !!openWeeks[wNum];
          const hasBorrowing = st.borrowedFromNext > 0;
          const hasDeduction = st.deductedToCoverPrev > 0;
          const weekProgress = getEnvelopeSpendingProgress(st.rawSpent, st.baseAllocated, lang);

          return (
            <div
              key={wNum}
              className={`rounded-3xl border-2 transition-all duration-300 shadow-md hover:shadow-xl relative overflow-hidden flex flex-col justify-between ${
                isCurrent
                  ? 'border-emerald-500 ring-2 ring-emerald-500/20 bg-gradient-to-b from-amber-50/90 via-stone-50 to-amber-100/60 dark:from-stone-900 dark:via-neutral-900 dark:to-stone-950'
                  : 'border-amber-200/90 dark:border-neutral-800 bg-gradient-to-b from-stone-50 via-neutral-50 to-amber-50/50 dark:from-neutral-900 dark:via-stone-900 dark:to-neutral-950'
              }`}
            >
              {/* Envelope Flap Header with Wax Seal */}
              <button
                type="button"
                onClick={() => toggleWeekOpen(wNum)}
                aria-expanded={isWeekOpen}
                className="w-full text-start cursor-pointer p-3.5 sm:p-4 border-b border-amber-200/70 dark:border-neutral-800 bg-amber-100/40 dark:bg-neutral-800/60 hover:bg-amber-100/70 dark:hover:bg-neutral-800/80 transition-colors flex items-center justify-between gap-2"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <div
                    className={`w-9 h-9 rounded-2xl flex items-center justify-center font-mono font-black text-xs shadow-inner border shrink-0 ${
                      isCurrent
                        ? 'bg-emerald-600 text-white border-emerald-400'
                        : 'bg-amber-100 dark:bg-neutral-800 text-amber-900 dark:text-amber-200 border-amber-300 dark:border-neutral-700'
                    }`}
                  >
                    S{wNum}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-extrabold text-sm text-neutral-900 dark:text-white">
                        {t.weeklyEnvelope} {wNum}
                      </span>
                      {isCurrent && (
                        <span className="text-[10.5px] font-extrabold text-emerald-700 dark:text-emerald-400">
                          · {lang === 'ar' ? 'النشط' : 'Actif'}
                        </span>
                      )}
                    </div>
                    <span className="text-[10px] text-neutral-500 dark:text-neutral-400 font-mono block truncate">
                      {fWeek?.label || `أسبوع ${wNum}`}
                    </span>
                  </div>
                </div>

                {/* Wax Seal / Status Pill */}
                <div className="flex items-center gap-1.5 shrink-0">
                  <div
                    className={`px-2.5 py-1 rounded-full text-[10px] font-black border flex items-center gap-1 ${
                      st.effectiveRemaining < 0
                        ? 'bg-rose-700 text-white border-rose-400'
                        : 'bg-emerald-700 text-amber-200 border-amber-300'
                    }`}
                  >
                    <span>{isWeekOpen ? '🔓' : '🔒'}</span>
                    <span>{isWeekOpen ? (lang === 'ar' ? 'مفتوح' : 'Ouvert') : (lang === 'ar' ? 'افتح' : 'Ouvrir')}</span>
                  </div>
                  {isWeekOpen ? <ChevronUp className="w-3.5 h-3.5 text-neutral-400" /> : <ChevronDown className="w-3.5 h-3.5 text-neutral-400" />}
                </div>
              </button>

              {/* Envelope Body / Front Face */}
              <div className="p-4 space-y-3">
                {/* Financial Overview Card inside Envelope */}
                <div className="p-3 bg-white/80 dark:bg-neutral-800/80 rounded-2xl border border-amber-200/60 dark:border-neutral-700/60 space-y-1.5 shadow-2xs">
                  <div className="flex justify-between items-center text-xs text-neutral-500 dark:text-neutral-400 gap-2">
                    <span>{t.weekBudget}:</span>
                    <div className="flex items-center gap-1.5">
                      <span className="font-bold font-mono tabular-nums text-neutral-900 dark:text-white">
                        {formatMAD(st.baseAllocated, lang)}
                      </span>
                      {onSaveCustomWeeks && (
                        <button
                          type="button"
                          onClick={() => {
                            playTapSound();
                            if (editingSingleWeek === wNum) {
                              setEditingSingleWeek(null);
                            } else {
                              setEditingSingleWeek(wNum);
                              setSingleWeekDraft(String(st.baseAllocated));
                            }
                          }}
                          title={lang === 'ar' ? 'تعديل مخصص هذا الأسبوع' : 'Modifier ce budget'}
                          aria-label={lang === 'ar' ? 'تعديل مخصص هذا الأسبوع' : 'Modifier ce budget'}
                          className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-neutral-700 hover:bg-teal-50 dark:hover:bg-teal-950/60 text-slate-600 dark:text-slate-300 hover:text-teal-700 dark:hover:text-emerald-400 flex items-center justify-center transition-colors cursor-pointer"
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>

                  {editingSingleWeek === wNum && onSaveCustomWeeks && (
                    <div className="p-2.5 rounded-xl bg-teal-50/70 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-800 space-y-2">
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          inputMode="decimal"
                          value={singleWeekDraft}
                          onChange={(e) => setSingleWeekDraft(e.target.value)}
                          className="flex-1 min-w-0 min-h-[38px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-neutral-900 text-xs font-bold font-mono tabular-nums text-neutral-900 dark:text-white outline-none focus:ring-2 focus:ring-teal-600"
                        />
                        <button
                          type="button"
                          onClick={() => handleSaveSingleWeekAmount(wNum)}
                          className="min-h-[38px] px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingSingleWeek(null)}
                          className="min-h-[38px] px-2.5 rounded-lg bg-slate-200 dark:bg-neutral-700 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <label className="flex items-center gap-1.5 text-[10.5px] font-semibold text-teal-900 dark:text-emerald-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={rebalanceOnSingleEdit}
                          onChange={(e) => setRebalanceOnSingleEdit(e.target.checked)}
                          className="w-3.5 h-3.5 accent-teal-600 rounded"
                        />
                        <span>
                          {lang === 'ar'
                            ? 'توزيع الفرق تلقائياً على الأسابيع الأخرى'
                            : 'Rééquilibrer les autres semaines'}
                        </span>
                      </label>
                    </div>
                  )}

                  <div className="flex justify-between text-xs text-neutral-500 dark:text-neutral-400">
                    <span>{t.spent}:</span>
                    <span className="font-bold font-mono text-amber-600 dark:text-amber-400">
                      {formatMAD(st.rawSpent, lang)}
                    </span>
                  </div>

                  <div className="h-px bg-neutral-200 dark:bg-neutral-700 my-1" />

                  <div className="flex justify-between text-xs font-bold">
                    <span className="text-neutral-700 dark:text-neutral-300">{t.remained}:</span>
                    <span
                      className={`font-mono ${
                        st.effectiveRemaining >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {formatMAD(st.effectiveRemaining, lang)}
                    </span>
                  </div>

                  {/* Dynamic Spending Progress Bar (<50% Green, 50-80% Orange, >80% Red) */}
                  <div className="pt-1 space-y-1">
                    <div className="flex items-center justify-between gap-1.5 text-[10.5px]">
                      <span className={`font-mono font-black tabular-nums ${weekProgress.textClass}`}>
                        {weekProgress.displayPct}%
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded-md border text-[9.5px] font-bold leading-none ${weekProgress.badgeClass}`}
                      >
                        {weekProgress.statusLabel}
                      </span>
                    </div>
                    <div
                      role="progressbar"
                      aria-valuenow={Math.min(100, weekProgress.displayPct)}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-label={`${t.weeklyEnvelope} ${wNum}`}
                      className="relative w-full bg-neutral-200 dark:bg-neutral-700 h-2.5 rounded-full overflow-hidden p-0.5"
                    >
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${weekProgress.barBgClass}`}
                        style={{ width: `${weekProgress.fillWidthPct}%` }}
                      />
                      <span
                        className="absolute inset-y-0 start-1/2 w-[1.5px] bg-neutral-500/35 dark:bg-white/25 pointer-events-none"
                        aria-hidden="true"
                      />
                      <span
                        className="absolute inset-y-0 start-[80%] w-[1.5px] bg-neutral-500/45 dark:bg-white/30 pointer-events-none"
                        aria-hidden="true"
                      />
                    </div>
                  </div>
                </div>

                {/* USER REQUEST: AUTOMATIC SPILLOVER ALERTS */}
                {hasBorrowing && wNum < 4 && (
                  <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-300 dark:border-rose-800 text-[11px] text-rose-800 dark:text-rose-200 leading-snug flex items-start gap-1.5 animate-in fade-in">
                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-bold">
                        {lang === 'ar'
                          ? `⚠️ نفد رصيد الأسبوع ${wNum}!`
                          : `⚠️ Budget Semaine ${wNum} épuisé !`}
                      </p>
                      <p className="text-[10px] text-rose-700 dark:text-rose-300">
                        {lang === 'ar'
                          ? `تم اقتطاع ${formatMAD(st.borrowedFromNext, lang)} تلقائياً من ظرف الأسبوع ${wNum + 1}.`
                          : `Prélèvement de ${formatMAD(st.borrowedFromNext, lang)} sur la Semaine ${wNum + 1}.`}
                      </p>
                    </div>
                  </div>
                )}

                {/* Week 4 Deficit Absorbed From Savings Envelope */}
                {wNum === 4 && st.effectiveRemaining < 0 && (
                  <div className="p-2.5 rounded-xl bg-purple-50 dark:bg-purple-950/60 border border-purple-300 dark:border-purple-800 text-[11px] text-purple-900 dark:text-purple-200 leading-snug flex items-start gap-1.5 animate-in fade-in">
                    <ShieldCheck className="w-4 h-4 text-purple-600 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-bold">
                        {lang === 'ar'
                          ? '🛡️ نفد رصيد الأسابيع الـ 4 للتغذية بالكامل!'
                          : '🛡️ Les 4 semaines d’alimentation sont épuisées !'}
                      </p>
                      <p className="text-[10px] text-purple-800 dark:text-purple-300">
                        {lang === 'ar'
                          ? `تم اقتطاع الفائض البالغ ${formatMAD(Math.abs(st.effectiveRemaining), lang)} تلقائياً من ظرف التوفير (شياطة الاحتياط) لحماية سلتك الغذائية.`
                          : `Déficit de ${formatMAD(Math.abs(st.effectiveRemaining), lang)} prélevé directement sur l'enveloppe épargne.`}
                      </p>
                    </div>
                  </div>
                )}

                {hasDeduction && (
                  <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-800 text-[11px] text-amber-900 dark:text-amber-200 leading-snug flex items-start gap-1.5 animate-in fade-in">
                    <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-bold">
                        {lang === 'ar'
                          ? `ℹ️ اقتطاع لتغطية الأسبوع ${wNum - 1}:`
                          : `ℹ️ Prélèvement pour Semaine ${wNum - 1} :`}
                      </p>
                      <p className="text-[10px] text-amber-800 dark:text-amber-300">
                        {lang === 'ar'
                          ? `تم خصم ${formatMAD(st.deductedToCoverPrev, lang)} لدعم عجز الأسبوع المنقضي.`
                          : `Déduit : ${formatMAD(st.deductedToCoverPrev, lang)} pour combler le déficit précédent.`}
                      </p>
                    </div>
                  </div>
                )}

                {/* Quick Add To Week Button */}
                <button
                  type="button"
                  onClick={() => {
                    playTapSound();
                    scrollToQuickForm(wNum);
                  }}
                  className={`tactile-touch w-full min-h-[42px] py-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 shadow-2xs active:scale-95 cursor-pointer ${
                    selectedWeek === wNum
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'bg-neutral-100 hover:bg-neutral-200 dark:bg-neutral-800 dark:hover:bg-neutral-700 text-neutral-800 dark:text-neutral-200'
                  }`}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{t.recordPurchaseInWeek} {wNum}</span>
                </button>
              </div>

              {/* INSIDE POCKET (Revealed when envelope is open) */}
              {isWeekOpen && (
                <div className="bg-amber-50/70 dark:bg-neutral-950/80 border-t border-dashed border-amber-300 dark:border-neutral-800 p-4 space-y-3 animate-in slide-in-from-top-2 duration-200">
                  {/* Inside Banknotes Graphic */}
                  <div className="p-2.5 bg-emerald-900/10 rounded-xl border border-emerald-300/40 flex items-center justify-between text-xs">
                    <span className="flex items-center gap-1.5 font-bold text-emerald-900 dark:text-emerald-300">
                      <span>💵</span>
                      <span>{lang === 'ar' ? 'السيولة المتبقية:' : 'Liquidité restante :'}</span>
                    </span>
                    <span className="font-mono font-black text-emerald-800 dark:text-emerald-200">
                      {formatMAD(Math.max(0, st.effectiveRemaining), lang)}
                    </span>
                  </div>

                  {/* Account Spending Breakdown inside Week */}
                  {st.expenses.length > 0 && (
                    <div className="grid grid-cols-3 gap-1.5 text-[10px]">
                      {PAYMENT_ACCOUNT_ORDER.map((acc) => {
                        const meta = PAYMENT_ACCOUNT_META[acc];
                        const accSum = st.expenses
                          .filter(
                            (e) =>
                              (e.paymentSource === 'cih' || e.paymentSource === 'attijari' || e.paymentSource === 'especes'
                                ? e.paymentSource
                                : 'especes') === acc
                          )
                          .reduce((s, e) => s + (e.amount || 0), 0);
                        return (
                          <div
                            key={acc}
                            className="px-2 py-1 rounded-lg bg-white/70 dark:bg-neutral-900/70 border border-neutral-200/70 dark:border-neutral-800 truncate"
                          >
                            <span className="inline-flex items-center gap-1 text-neutral-500 dark:text-neutral-400">
                              <span className={`w-1.5 h-1.5 rounded-full ${meta.dotClass}`} />
                              <span className="truncate">{lang === 'ar' ? meta.shortAr : meta.shortFr}</span>
                            </span>
                            <div className="font-mono font-bold tabular-nums text-neutral-900 dark:text-white truncate">
                              {formatMAD(accSum, lang)}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Purchases in this week */}
                  <div className="space-y-1">
                    <div className="text-[11px] font-bold text-neutral-400 flex items-center justify-between">
                      <span>{t.weekPurchases} ({st.expenses.length})</span>
                      <span className="font-mono text-[10px]">{formatMAD(st.rawSpent, lang)}</span>
                    </div>

                    {st.expenses.length === 0 ? (
                      <div className="text-[11px] text-neutral-400 italic py-1 text-center">
                        {t.noPurchasesThisWeek}
                      </div>
                    ) : (
                      <div className="space-y-1.5 max-h-36 overflow-y-auto pr-0.5">
                        {st.expenses.map((exp) => (
                          <div
                            key={exp.id}
                            className="flex items-center justify-between text-xs p-2 bg-white dark:bg-neutral-800/80 rounded-xl border border-neutral-100 dark:border-neutral-800 shadow-2xs"
                          >
                            <div className="min-w-0 flex-1 truncate pr-1 rtl:pr-0 rtl:pl-1">
                              <p className="font-medium text-neutral-900 dark:text-neutral-100 truncate">
                                {exp.description}
                              </p>
                              <p className="text-[10px] text-neutral-400 font-mono flex items-center gap-1 flex-wrap">
                                <span>{exp.date}</span>
                                <span>· {getPaymentSourceLabel(exp.paymentSource, lang, true)}</span>
                                {!exp.itemId && (
                                  <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-neutral-700 text-slate-600 dark:text-slate-300 font-sans">
                                    {lang === 'ar' ? 'مباشر بدون ظرف' : 'Direct'}
                                  </span>
                                )}
                              </p>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <span className="font-bold font-mono text-neutral-900 dark:text-white me-0.5">
                                {formatMAD(exp.amount, lang)}
                              </span>
                              {onEditExpense && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    playTapSound();
                                    onEditExpense(exp);
                                  }}
                                  title={lang === 'ar' ? 'تعديل' : 'Modifier'}
                                  aria-label={lang === 'ar' ? 'تعديل' : 'Modifier'}
                                  className="tactile-touch w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:text-teal-600 hover:bg-teal-50 dark:text-slate-400 dark:hover:text-emerald-400 dark:hover:bg-teal-950/50 transition-colors cursor-pointer"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  playTapSound();
                                  onDeleteExpense(exp.id);
                                }}
                                title={t.deleteItem}
                                aria-label={t.deleteItem}
                                className="tactile-touch w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:text-slate-400 dark:hover:text-rose-400 dark:hover:bg-rose-950/50 transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Transfer shortcut for this week */}
                  <div className="pt-2 border-t border-amber-200/60 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                    {onSaveCustomWeeks && (
                      <button
                        type="button"
                        onClick={() => {
                          playTapSound();
                          setPendingTransferConfirm(null);
                          setSourceWeek(wNum);
                          setTargetWeek(wNum === 4 ? 3 : wNum + 1);
                          setIsTransferBetweenWeeksOpen(true);
                        }}
                        className="tactile-touch min-h-[34px] text-amber-800 dark:text-amber-300 hover:underline font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <ArrowLeftRight className="w-3.5 h-3.5 shrink-0" />
                        <span>{lang === 'ar' ? 'نقل مبلغ من هذا الأسبوع' : 'Transférer depuis cette semaine'}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => toggleWeekOpen(wNum)}
                      className="tactile-touch min-h-[34px] px-2 text-neutral-500 hover:text-neutral-700 dark:text-neutral-400 dark:hover:text-neutral-200 text-[11px] font-bold cursor-pointer"
                    >
                      {lang === 'ar' ? 'طي 🔒' : 'Fermer'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* QUICK EXPENSE RECORDING FORM */}
      <div
        ref={quickFormRef}
        className="bg-white dark:bg-neutral-900 rounded-3xl border border-neutral-200 dark:border-neutral-800 p-5 sm:p-6 shadow-sm"
      >
        <h3 className="text-sm font-bold text-neutral-900 dark:text-white mb-3 flex items-center gap-2">
          <Plus className="w-4 h-4 text-emerald-600" />
          <span>{t.quickExpenseFoodHeader}</span>
        </h3>

        {/* Active week indicator badge */}
        <div className="mb-4 p-3 bg-emerald-50 dark:bg-emerald-950/30 rounded-2xl border border-emerald-200 dark:border-emerald-800/60 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-300 min-w-0">
            <Sparkles className="w-4 h-4 text-emerald-600 shrink-0" />
            <span className="leading-snug">
              {lang === 'ar'
                ? `🎯 الأسبوع المختار: (الأسبوع ${selectedWeek}) — التاريخ (${date})`
                : `🎯 Semaine sélectionnée : Semaine ${selectedWeek} (${date})`}
            </span>
          </div>

          <button
            type="button"
            onClick={() => {
              playTapSound();
              const todayStr = formatToDateStr(new Date());
              handleDateChange(todayStr);
            }}
            className="tactile-touch min-h-[34px] px-3 py-1 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs transition-colors shrink-0 cursor-pointer"
          >
            {lang === 'ar' ? 'اليوم ⚡' : 'Aujourd’hui ⚡'}
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {/* Week Selector */}
            <div>
              <label className="block text-xs font-bold text-neutral-600 dark:text-neutral-400 mb-1">
                {t.weeklyEnvelope}
              </label>
              <select
                value={selectedWeek}
                onChange={(e) => setSelectedWeek(parseInt(e.target.value, 10))}
                className="w-full px-3 py-2.5 text-sm bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl text-neutral-900 dark:text-white focus:outline-emerald-500 font-semibold"
              >
                {financialWeeks.map((fw) => (
                  <option key={fw.weekNumber} value={fw.weekNumber}>
                    {t.weeklyEnvelope} {fw.weekNumber} ({fw.label}) {fw.isCurrent ? '⚡' : ''}
                  </option>
                ))}
              </select>
            </div>

            {/* Amount with Darija Support */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-bold text-neutral-600 dark:text-neutral-400">
                  {t.amountInMAD}
                </label>
                {Number.isFinite(effectiveAmount) && effectiveAmount > 0 && (
                  <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded-md">
                    = {effectiveAmount} د.م
                  </span>
                )}
              </div>
              <input
                ref={amountInputRef}
                type="text"
                required
                placeholder={lang === 'ar' ? 'مثال: 120 أو عشرين درهم' : 'Ex: 120 ou 15.50 MAD'}
                value={amountInput}
                onChange={(e) => {
                  setAmountInput(e.target.value);
                  if (formError) setFormError(null);
                }}
                className="w-full min-h-[44px] px-3 py-2.5 text-sm bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl text-neutral-900 dark:text-white font-mono focus:outline-emerald-500"
              />
            </div>

            {/* Date */}
            <div>
              <label className="block text-xs font-bold text-neutral-600 dark:text-neutral-400 mb-1">
                {t.date}
              </label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => handleDateChange(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2.5 text-sm bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl text-neutral-900 dark:text-white font-mono focus:outline-emerald-500"
              />
            </div>
          </div>

          {formError && (
            <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          {/* Quick Darija Presets */}
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="text-[11px] font-bold text-neutral-400">{lang === 'ar' ? 'المبلغ بالدارجة:' : 'Montants :'}</span>
            {darijaAmountPresets.map((preset) => (
              <button
                type="button"
                key={preset.label}
                onClick={() => setAmountInput(preset.value)}
                className="px-2.5 py-1 bg-amber-50 dark:bg-amber-950/30 border border-amber-200/60 dark:border-amber-800/50 text-amber-800 dark:text-amber-300 rounded-lg hover:bg-amber-100 transition-colors text-[11px] font-bold"
              >
                {preset.label}
              </button>
            ))}
          </div>

          {/* Description */}
          <div>
            <label className="block text-xs font-bold text-neutral-600 dark:text-neutral-400 mb-1">
              {t.purchaseDetails}
            </label>
            <input
              type="text"
              placeholder={lang === 'ar' ? 'مثال: خضار وسويقة، دجاج، مواد تنظيف...' : 'Ex: Légumes, poulet, épicerie...'}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3 py-2.5 text-sm bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl text-neutral-900 dark:text-white focus:outline-emerald-500"
            />
          </div>

          {/* Quick tags */}
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="text-neutral-400 text-[11px] font-bold">{t.commonShortcuts}</span>
            {quickTags.map((tag) => (
              <button
                type="button"
                key={tag}
                onClick={() => setDescription(tag)}
                className="px-2.5 py-1 bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 rounded-lg hover:bg-neutral-200 dark:hover:bg-neutral-700 transition-colors text-[11px]"
              >
                {tag}
              </button>
            ))}
          </div>

          {/* Payment Account Selector */}
          <div>
            <label className="block text-xs font-bold text-neutral-600 dark:text-neutral-400 mb-1.5">
              {lang === 'ar' ? 'الحساب المستخدم للدفع:' : 'Compte débité :'}
            </label>
            <div className="grid grid-cols-3 gap-2">
              {PAYMENT_ACCOUNT_ORDER.map((src) => {
                const meta = PAYMENT_ACCOUNT_META[src];
                const isSelected = paymentSource === src;
                return (
                  <button
                    key={src}
                    type="button"
                    onClick={() => {
                      playTapSound();
                      setPaymentSource(src);
                    }}
                    className={`p-2 rounded-xl border text-start transition-all cursor-pointer ${
                      isSelected
                        ? `${meta.bgSoftClass} border-teal-600 dark:border-emerald-500 ring-1 ring-teal-500/20`
                        : 'bg-neutral-50 dark:bg-neutral-800 border-neutral-200 dark:border-neutral-700'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-neutral-800 dark:text-neutral-100 truncate">
                      <span className={`w-2 h-2 rounded-full shrink-0 ${meta.dotClass}`} />
                      <span className="truncate">{lang === 'ar' ? meta.shortAr : meta.shortFr}</span>
                    </div>
                    <div className="text-[10px] font-mono tabular-nums text-neutral-500 dark:text-neutral-400 mt-0.5 truncate">
                      {formatMAD(soldeBreakdown[src] || 0, lang)}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pt-2">
            <button
              type="submit"
              className="tactile-touch w-full sm:w-auto min-h-[44px] px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs rounded-xl transition-all shadow-xs flex items-center justify-center gap-2 active:scale-95 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{t.addToWeeklyEnvelope} {selectedWeek}</span>
            </button>
          </div>
        </form>
      </div>

      {/* MODAL: DIRECT TRANSFER BETWEEN WEEKS (User Request) */}
      {isTransferBetweenWeeksOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/70 backdrop-blur-xs"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setPendingTransferConfirm(null);
              setIsTransferBetweenWeeksOpen(false);
            }
          }}
        >
          <div className="bg-white dark:bg-neutral-900 rounded-3xl border border-neutral-200 dark:border-neutral-800 w-full max-w-md max-h-[90dvh] flex flex-col overflow-hidden shadow-2xl animate-in fade-in zoom-in-95">
            <div className="p-4 sm:p-5 bg-gradient-to-r from-amber-600 to-amber-700 text-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <ArrowLeftRight className="w-5 h-5 text-amber-200 shrink-0" />
                <h3 className="text-sm sm:text-base font-bold text-white truncate">
                  {lang === 'ar' ? 'نقل المبالغ بين أظرفة الأسابيع' : 'Transfert entre semaines'}
                </h3>
              </div>
              <button
                type="button"
                aria-label={lang === 'ar' ? 'إغلاق' : 'Fermer'}
                onClick={() => {
                  setPendingTransferConfirm(null);
                  setIsTransferBetweenWeeksOpen(false);
                }}
                className="tactile-touch w-9 h-9 rounded-xl text-white/80 hover:text-white hover:bg-white/10 flex items-center justify-center shrink-0 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleExecuteTransferBetweenWeeks} className="p-4 sm:p-5 space-y-4 overflow-y-auto flex-1">
              <p className="text-xs text-neutral-600 dark:text-neutral-300">
                {lang === 'ar'
                  ? 'يمكنك نقل أي مبلغ من ظرف أسبوع فائض إلى أسبوع آخر يحتاج إلى دعم دون تغيير مجموع ميزانية الشهر.'
                  : 'Déplacez des fonds d’une semaine à une autre sans altérer le budget global.'}
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                    {lang === 'ar' ? 'من الأسبوع (المصدر):' : 'Depuis la semaine :'}
                  </label>
                  <select
                    value={sourceWeek}
                    onChange={(e) => {
                      const nextSrc = parseInt(e.target.value, 10);
                      setSourceWeek(nextSrc);
                      if (targetWeek === nextSrc) {
                        const fallbackTarget = [1, 2, 3, 4].find((w) => w !== nextSrc) || 1;
                        setTargetWeek(fallbackTarget);
                      }
                      setPendingTransferConfirm(null);
                    }}
                    className="w-full min-h-[42px] px-3 py-2 bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl text-xs font-bold text-neutral-900 dark:text-white"
                  >
                    {[1, 2, 3, 4].map((w) => (
                      <option key={w} value={w}>
                        {lang === 'ar' ? `الأسبوع ${w}` : `Semaine ${w}`} ({formatMAD(weeklyAllocation[w - 1] ?? 0, lang)})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                    {lang === 'ar' ? 'إلى الأسبوع (المستقبل):' : 'Vers la semaine :'}
                  </label>
                  <select
                    value={targetWeek}
                    onChange={(e) => setTargetWeek(parseInt(e.target.value, 10))}
                    className="w-full min-h-[42px] px-3 py-2 bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl text-xs font-bold text-neutral-900 dark:text-white"
                  >
                    {[1, 2, 3, 4].filter((w) => w !== sourceWeek).map((w) => (
                      <option key={w} value={w}>
                        {lang === 'ar' ? `الأسبوع ${w}` : `Semaine ${w}`} ({formatMAD(weeklyAllocation[w - 1] ?? 0, lang)})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                  {lang === 'ar' ? 'المبلغ المراد نقله (درهم):' : 'Montant à déplacer (MAD) :'}
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  required
                  placeholder={lang === 'ar' ? 'مثال: 100' : 'Ex: 100'}
                  value={transferAmountInput}
                  onChange={(e) => {
                    setTransferAmountInput(e.target.value);
                    setPendingTransferConfirm(null);
                  }}
                  className="w-full min-h-[44px] px-4 py-2.5 bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl text-base font-mono font-bold text-neutral-900 dark:text-white"
                />
              </div>

              {pendingTransferConfirm && (
                <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200 text-xs font-semibold flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <span>{pendingTransferConfirm}</span>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setPendingTransferConfirm(null);
                    setIsTransferBetweenWeeksOpen(false);
                  }}
                  className="tactile-touch min-h-[42px] px-4 py-2 rounded-xl text-xs font-bold text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
                >
                  {lang === 'ar' ? 'إلغاء' : 'Annuler'}
                </button>
                <button
                  type="submit"
                  className="tactile-touch min-h-[42px] px-5 py-2.5 rounded-xl text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white shadow-md flex items-center gap-1.5 active:scale-95 cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                  <span>
                    {pendingTransferConfirm
                      ? (lang === 'ar' ? 'تأكيد النقل رغم الفرق' : 'Confirmer quand même')
                      : (lang === 'ar' ? 'تأكيد النقل' : 'Confirmer')}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Weekly Envelopes Modal */}
      {onSaveCustomWeeks && (
        <EditWeeklyEnvelopesModal
          isOpen={isEditWeeksOpen}
          onClose={() => setIsEditWeeksOpen(false)}
          currentBudget={currentBudget}
          onSaveCustomWeeks={onSaveCustomWeeks}
          lang={lang}
        />
      )}
    </div>
  );
};
