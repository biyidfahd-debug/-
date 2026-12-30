import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ShieldAlert,
  ShieldCheck,
  AlertTriangle,
  Plus,
  CheckCircle2,
  Trash2,
  Pencil,
  LifeBuoy,
  ArrowRightLeft,
} from 'lucide-react';
import {
  MonthBudget,
  FinancialGoal,
  DailyExpense,
  PaymentAccountSource,
  ExpenseNatureCategory,
  ExpenseLocation,
} from '../types/budget';
import {
  STORAGE_KEYS_NEW,
  BACKUP_RESTORED_EVENT,
  loadStored,
  saveStored,
} from '../types/newFeatures';
import { Language } from '../i18n/translations';
import {
  formatMAD,
  formatToDateStr,
  calculateSavingsBufferRemaining,
  calculateFixedAllocated,
  calculateItemSpent,
  getMonthLabel,
  getPaymentSourceLabel,
  resolveExpenseWeekNumber,
  parseExpenseAmountInput,
  PAYMENT_ACCOUNT_ORDER,
  PAYMENT_ACCOUNT_META,
  toWesternDigits,
} from '../utils/budgetUtils';
import { playTapSound, playSuccessSound } from '../services/audioService';

interface EmergenciesViewProps {
  currentBudget: MonthBudget;
  goals: FinancialGoal[];
  onApplyEmergencyRebalance: (
    emergencyAmount: number,
    emergencyReason: string,
    absorbedByBuffer: number,
    cutFromLuxuries: number
  ) => void;
  onAddExpense: (
    itemId: string,
    amount: number,
    description: string,
    date: string,
    weekNumber?: number,
    time?: string,
    location?: ExpenseLocation,
    targetMonthId?: string,
    paymentSource?: PaymentAccountSource,
    expenseNature?: ExpenseNatureCategory,
    customNatureLabel?: string
  ) => void;
  onDeleteExpense: (expenseId: string) => void;
  onEditExpense: (expense: DailyExpense) => void;
  onNavigateToGoals: () => void;
  lang: Language;
}

const EMERGENCY_REGEX = /طوارئ|طارئ|إصلاح|طبيب|صيدلية|عطل|مستعجل|urgence|imprévu|réparation|médecin|panne/i;

export const EmergenciesView: React.FC<EmergenciesViewProps> = ({
  currentBudget,
  goals,
  onApplyEmergencyRebalance,
  onAddExpense,
  onDeleteExpense,
  onEditExpense,
  onNavigateToGoals,
  lang,
}) => {
  const isAr = lang === 'ar';

  const [reserveCash, setReserveCash] = useState<number>(() =>
    loadStored<number>(STORAGE_KEYS_NEW.runwayReserve, 0)
  );
  const [reserveInput, setReserveInput] = useState<string>(() => {
    const val = loadStored<number>(STORAGE_KEYS_NEW.runwayReserve, 0);
    return val > 0 ? String(val) : '';
  });

  useEffect(() => {
    const syncReserve = () => {
      const nextVal = loadStored<number>(STORAGE_KEYS_NEW.runwayReserve, 0);
      setReserveCash(nextVal);
      setReserveInput(nextVal > 0 ? String(nextVal) : '');
    };
    window.addEventListener(BACKUP_RESTORED_EVENT, syncReserve);
    window.addEventListener('storage', syncReserve);
    return () => {
      window.removeEventListener(BACKUP_RESTORED_EVENT, syncReserve);
      window.removeEventListener('storage', syncReserve);
    };
  }, []);

  // Emergency Absorption Rebalance Planner
  const [emergencyReason, setEmergencyReason] = useState('');
  const [emergencyAmountStr, setEmergencyAmountStr] = useState('');
  const [rebalanceToast, setRebalanceToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  // Direct Quick Emergency Expense
  const [quickReason, setQuickReason] = useState('');
  const [quickAmount, setQuickAmount] = useState('');
  const [quickAccount, setQuickAccount] = useState<PaymentAccountSource>('especes');

  const savingsBufferRemaining = useMemo(
    () => calculateSavingsBufferRemaining(currentBudget.items, currentBudget.expenses),
    [currentBudget.items, currentBudget.expenses]
  );

  const emergencyGoalTotal = useMemo(
    () =>
      goals
        .filter((g) => g.category === 'emergency')
        .reduce((s, g) => s + (Number(g.currentAmount) || 0), 0),
    [goals]
  );

  const luxuryItems = useMemo(
    () =>
      (currentBudget.items || []).filter(
        (i) =>
          i.category === 'occasions_luxuries' ||
          i.name.includes('ملابس') ||
          i.name.includes('خروج')
      ),
    [currentBudget.items]
  );

  const totalLuxuriesAvailable = useMemo(
    () =>
      luxuryItems.reduce((sum, item) => {
        const spent = calculateItemSpent(item.id, currentBudget.expenses);
        return sum + Math.max(0, item.allocatedAmount - spent);
      }, 0),
    [luxuryItems, currentBudget.expenses]
  );

  const monthlyEssentialsCost = useMemo(() => {
    const fixed = calculateFixedAllocated(currentBudget.items);
    const food = (currentBudget.items || [])
      .filter((i) => i.isWeeklyFood || i.name.includes('التغذية'))
      .reduce((s, i) => s + (Number(i.allocatedAmount) || 0), 0);
    return Math.max(1, fixed + food);
  }, [currentBudget.items]);

  const totalShieldLiquidity = Number(
    (savingsBufferRemaining + emergencyGoalTotal + reserveCash).toFixed(2)
  );
  const runwayMonths = Number((totalShieldLiquidity / monthlyEssentialsCost).toFixed(1));

  const emergencyExpenses = useMemo(
    () =>
      (currentBudget.expenses || [])
        .filter(
          (e) =>
            e.customNatureLabel === 'طوارئ' ||
            e.customNatureLabel === 'Urgence' ||
            EMERGENCY_REGEX.test(e.description || '')
        )
        .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)),
    [currentBudget.expenses]
  );

  const totalEmergencySpentThisMonth = useMemo(
    () => emergencyExpenses.reduce((s, e) => s + (Number(e.amount) || 0), 0),
    [emergencyExpenses]
  );

  const parsedEmergencyAmount = parseExpenseAmountInput(emergencyAmountStr) || 0;
  const absorbedByBuffer = Math.min(parsedEmergencyAmount, savingsBufferRemaining);
  const afterBuffer = Math.max(0, parsedEmergencyAmount - absorbedByBuffer);
  const cutFromLuxuries = Math.min(afterBuffer, totalLuxuriesAvailable);
  const uncoveredDeficit = Math.max(0, afterBuffer - cutFromLuxuries);

  const handleSaveReserve = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseExpenseAmountInput(reserveInput);
    const safeVal = parsed !== null && parsed >= 0 ? Number(parsed.toFixed(2)) : 0;
    playSuccessSound();
    setReserveCash(safeVal);
    saveStored(STORAGE_KEYS_NEW.runwayReserve, safeVal);
  };

  const handleConfirmRebalance = (e: React.FormEvent) => {
    e.preventDefault();
    if (parsedEmergencyAmount <= 0) return;
    playSuccessSound();
    const cleanReason =
      toWesternDigits(emergencyReason.trim()) ||
      (isAr ? 'مصروف طارئ غير متوقع' : 'Dépense imprévue');
    onApplyEmergencyRebalance(
      parsedEmergencyAmount,
      cleanReason,
      absorbedByBuffer,
      cutFromLuxuries
    );
    setEmergencyReason('');
    setEmergencyAmountStr('');
    setRebalanceToast(
      isAr
        ? `تم تطبيق خطة امتصاص الطارئ (${formatMAD(parsedEmergencyAmount, lang)}) وحماية الأساسيات.`
        : `Plan d’urgence appliqué (${formatMAD(parsedEmergencyAmount, lang)}).`
    );
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setRebalanceToast(null);
      toastTimerRef.current = null;
    }, 4000);
  };

  const handleQuickEmergencyExpense = (e: React.FormEvent) => {
    e.preventDefault();
    const val = parseExpenseAmountInput(quickAmount);
    if (val === null || val <= 0) return;
    const todayStr = formatToDateStr(new Date());
    const nowTime = new Date().toTimeString().slice(0, 5);
    const desc =
      toWesternDigits(quickReason.trim()) ||
      (isAr ? 'مصروف طارئ' : 'Dépense d’urgence');

    onAddExpense(
      '',
      val,
      desc,
      todayStr,
      resolveExpenseWeekNumber(todayStr, currentBudget),
      nowTime,
      undefined,
      currentBudget.id,
      quickAccount,
      'divers',
      isAr ? 'طوارئ' : 'Urgence'
    );
    setQuickReason('');
    setQuickAmount('');
  };

  return (
    <div className="space-y-5 pb-6">
      {/* Emergency Shield Header */}
      <div className="rounded-3xl bg-gradient-to-br from-[#2B1218] via-[#4A1722] to-[#1F1B2E] text-white p-5 sm:p-6 border border-rose-500/30 shadow-sm space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-5 h-5 text-rose-300 shrink-0" />
              <h1 className="text-lg sm:text-xl font-black tracking-tight">
                {isAr ? 'صمام الأمان والطوارئ المالية' : 'Bouclier & Gestion des Urgences'}
              </h1>
            </div>
            <p className="text-xs text-rose-100/80">
              {getMonthLabel(currentBudget.year, currentBudget.month, lang)} ·{' '}
              {isAr
                ? 'حماية الأساسيات وامتصاص النفقات المفاجئة دون الوقوع في الدين'
                : 'Absorber les imprévus sans toucher aux charges vitales ni emprunter'}
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              playTapSound();
              onNavigateToGoals();
            }}
            className="tactile-touch min-h-[42px] px-4 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <ShieldCheck className="w-4 h-4 text-emerald-300" />
            <span>{isAr ? 'تغذية صندوق الطوارئ' : 'Alimenter fonds urgence'}</span>
          </button>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
          <div className="rounded-2xl bg-white/10 border border-white/10 p-3">
            <span className="text-[11px] text-rose-100/80 block">
              {isAr ? 'شياطة الاحتياط (الشهر)' : 'Tampon mensuel'}
            </span>
            <p className="text-base sm:text-lg font-black font-mono tabular-nums text-emerald-300 mt-0.5">
              {formatMAD(savingsBufferRemaining, lang)}
            </p>
            <span className="text-[11px] text-slate-300">
              {isAr ? 'خط الدفاع الأول' : '1ère ligne de défense'}
            </span>
          </div>

          <div className="rounded-2xl bg-white/10 border border-white/10 p-3">
            <span className="text-[11px] text-rose-100/80 block">
              {isAr ? 'إجمالي درع الأمان' : 'Bouclier total'}
            </span>
            <p className="text-base sm:text-lg font-black font-mono tabular-nums mt-0.5">
              {formatMAD(totalShieldLiquidity, lang)}
            </p>
            <span className="text-[11px] text-emerald-300 font-mono tabular-nums">
              {runwayMonths} {isAr ? 'شهر تغطية' : 'mois de survie'}
            </span>
          </div>

          <div className="rounded-2xl bg-white/10 border border-white/10 p-3">
            <span className="text-[11px] text-rose-100/80 block">
              {isAr ? 'هامش الكماليات القابل للتحويل' : 'Marge loisirs convertible'}
            </span>
            <p className="text-base sm:text-lg font-black font-mono tabular-nums text-amber-300 mt-0.5">
              {formatMAD(totalLuxuriesAvailable, lang)}
            </p>
            <span className="text-[11px] text-slate-300">
              {isAr ? 'خط الدفاع الثاني' : '2ème ligne de défense'}
            </span>
          </div>

          <div className="rounded-2xl bg-white/10 border border-white/10 p-3">
            <span className="text-[11px] text-rose-100/80 block">
              {isAr ? 'مصاريف الطوارئ هذا الشهر' : 'Urgences ce mois'}
            </span>
            <p className="text-base sm:text-lg font-black font-mono tabular-nums text-rose-300 mt-0.5">
              {formatMAD(totalEmergencySpentThisMonth, lang)}
            </p>
            <span className="text-[11px] text-slate-300 font-mono tabular-nums">
              {emergencyExpenses.length} {isAr ? 'حالة' : 'cas'}
            </span>
          </div>
        </div>
      </div>

      {rebalanceToast && (
        <div
          role="status"
          className="rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 px-4 py-3 text-xs font-extrabold text-emerald-800 dark:text-emerald-200 flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{rebalanceToast}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Interactive Emergency Absorption Planner */}
        <form
          onSubmit={handleConfirmRebalance}
          className="lg:col-span-7 rounded-3xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-4"
        >
          <div className="flex items-center gap-2">
            <ArrowRightLeft className="w-4 h-4 text-rose-600 dark:text-rose-400" />
            <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
              {isAr
                ? 'حاسبة امتصاص الطوارئ وإعادة التوازن التلقائي'
                : 'Planificateur d’absorption d’urgence'}
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                {isAr ? 'سبب المصروف الطارئ' : 'Motif de l’imprévu'}
              </label>
              <input
                type="text"
                value={emergencyReason}
                onChange={(e) => setEmergencyReason(toWesternDigits(e.target.value))}
                placeholder={isAr ? 'مثال: عطل، دواء، صيانة مستعجلة...' : 'Ex : Panne, pharmacie...'}
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1422] text-xs font-bold text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-rose-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                {isAr ? 'قيمة الطارئ (د.م)' : 'Montant (MAD)'}
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={emergencyAmountStr}
                onChange={(e) => setEmergencyAmountStr(toWesternDigits(e.target.value))}
                placeholder="500"
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1422] text-sm font-mono tabular-nums font-black text-rose-600 dark:text-rose-400 outline-none focus:ring-2 focus:ring-rose-500"
              />
            </div>
          </div>

          {parsedEmergencyAmount > 0 && (
            <div className="rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 p-3.5 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-600 dark:text-slate-300 font-bold">
                  {isAr ? '1. امتصاص من شياطة الاحتياط:' : '1. Absorbé par le tampon :'}
                </span>
                <span className="font-mono tabular-nums font-black text-emerald-700 dark:text-emerald-400">
                  {formatMAD(absorbedByBuffer, lang)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600 dark:text-slate-300 font-bold">
                  {isAr ? '2. تقليص من الكماليات والمناسبات:' : '2. Coupé sur les loisirs :'}
                </span>
                <span className="font-mono tabular-nums font-black text-amber-700 dark:text-amber-400">
                  {formatMAD(cutFromLuxuries, lang)}
                </span>
              </div>
              <div className="pt-2 border-t border-slate-200 dark:border-slate-700 flex items-center justify-between">
                <span className="font-extrabold text-slate-900 dark:text-white">
                  {isAr ? 'الفارق غير المغطى:' : 'Déficit non couvert :'}
                </span>
                <span
                  className={`font-mono tabular-nums font-black ${
                    uncoveredDeficit > 0
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-emerald-700 dark:text-emerald-400'
                  }`}
                >
                  {uncoveredDeficit > 0
                    ? formatMAD(uncoveredDeficit, lang)
                    : isAr
                    ? '0.00 د.م (مغطى بالكامل ✓)'
                    : '0,00 MAD (Couvert ✓)'}
                </span>
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={parsedEmergencyAmount <= 0}
            className="tactile-touch w-full min-h-[46px] px-4 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-40 text-white text-xs sm:text-sm font-black flex items-center justify-center gap-2 cursor-pointer"
          >
            <AlertTriangle className="w-4 h-4" />
            <span>
              {isAr
                ? 'تطبيق خطة الطوارئ وإعادة التوازن الآن'
                : 'Appliquer le plan d’urgence maintenant'}
            </span>
          </button>
        </form>

        {/* Right Side: Quick Emergency Expense + External Reserve Config */}
        <div className="lg:col-span-5 space-y-4">
          <form
            onSubmit={handleQuickEmergencyExpense}
            className="rounded-3xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-4 space-y-3"
          >
            <h2 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <Plus className="w-4 h-4 text-rose-600 dark:text-rose-400" />
              <span>{isAr ? 'تسجيل مصروف طارئ مباشر' : 'Enregistrer une urgence directe'}</span>
            </h2>
            <div className="flex flex-wrap gap-1.5">
              {(isAr
                ? ['صيدلية ودواء', 'طبيب', 'إصلاح عطل', 'طارئ عائلي']
                : ['Pharmacie', 'Médecin', 'Réparation', 'Urgence famille']
              ).map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => {
                    playTapSound();
                    setQuickReason(preset);
                  }}
                  className={`min-h-[30px] px-2.5 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                    quickReason === preset
                      ? 'bg-rose-600 text-white border-rose-600'
                      : 'bg-slate-50 dark:bg-slate-800/70 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-rose-400'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
            <input
              type="text"
              value={quickReason}
              onChange={(e) => setQuickReason(toWesternDigits(e.target.value))}
              placeholder={isAr ? 'وصف الطارئ (دواء، إصلاح...)' : 'Description de l’urgence...'}
              className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1422] text-xs font-bold outline-none"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                inputMode="decimal"
                value={quickAmount}
                onChange={(e) => setQuickAmount(toWesternDigits(e.target.value))}
                placeholder={isAr ? 'المبلغ (د.م)' : 'Montant'}
                className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1422] text-xs font-mono tabular-nums font-black outline-none"
              />
              <select
                value={quickAccount}
                onChange={(e) => setQuickAccount(e.target.value as PaymentAccountSource)}
                className="min-h-[40px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1422] text-xs font-bold outline-none"
              >
                {PAYMENT_ACCOUNT_ORDER.map((acc) => (
                  <option key={acc} value={acc}>
                    {acc === 'especes'
                      ? isAr
                        ? 'نقدي (Espèces)'
                        : 'Espèces'
                      : PAYMENT_ACCOUNT_META[acc].shortFr}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="submit"
              disabled={!quickAmount.trim()}
              className="tactile-touch w-full min-h-[42px] rounded-xl bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 disabled:opacity-40 text-white text-xs font-extrabold cursor-pointer"
            >
              {isAr ? 'تسجيل في سجل الطوارئ' : 'Enregistrer l’urgence'}
            </button>
          </form>

          {/* External Safety Reserve */}
          <form
            onSubmit={handleSaveReserve}
            className="rounded-3xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-4 space-y-2.5"
          >
            <h2 className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <LifeBuoy className="w-4 h-4 text-teal-700 dark:text-emerald-400" />
              <span>{isAr ? 'رصيد احتياطي خارجي للطوارئ (اختياري)' : 'Réserve de sécurité externe'}</span>
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {isAr
                ? 'أدخل مدخراتك الاحتياطية لحساب عدد أشهر الأمان المالي بدقة.'
                : 'Saisissez votre réserve pour calculer vos mois d’autonomie.'}
            </p>
            <div className="flex items-center gap-2">
              <input
                type="text"
                inputMode="decimal"
                value={reserveInput}
                onChange={(e) => setReserveInput(toWesternDigits(e.target.value))}
                placeholder="0"
                className="flex-1 min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1422] text-xs font-mono tabular-nums font-black outline-none"
              />
              <button
                type="submit"
                className="tactile-touch min-h-[40px] px-4 rounded-xl bg-teal-700 hover:bg-teal-600 text-white text-xs font-extrabold cursor-pointer"
              >
                {isAr ? 'حفظ' : 'Enregistrer'}
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* Emergency Expenses History */}
      <div className="rounded-3xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
            {isAr ? 'سجل حالات الطوارئ هذا الشهر' : 'Historique des urgences ce mois'}
          </h2>
          <span className="text-xs font-mono tabular-nums font-bold text-rose-600 dark:text-rose-400">
            {formatMAD(totalEmergencySpentThisMonth, lang)}
          </span>
        </div>

        {emergencyExpenses.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
            {isAr
              ? 'الحمد لله — لم تُسجّل أي نفقات طارئة خلال هذا الشهر حتى الآن.'
              : 'Aucune dépense d’urgence enregistrée ce mois-ci.'}
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {emergencyExpenses.map((exp) => (
              <div
                key={exp.id}
                className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
              >
                <div className="min-w-0">
                  <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                    {exp.description}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                    {exp.date}
                    {exp.time ? ` · ${exp.time}` : ''} ·{' '}
                    {getPaymentSourceLabel(exp.paymentSource, lang, true)}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-xs sm:text-sm font-black font-mono tabular-nums text-rose-600 dark:text-rose-400">
                    {formatMAD(exp.amount, lang)}
                  </span>
                  <button
                    type="button"
                    onClick={() => onEditExpense(exp)}
                    aria-label={isAr ? 'تعديل' : 'Modifier'}
                    className="w-8 h-8 rounded-lg text-slate-400 hover:text-teal-700 flex items-center justify-center cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteExpense(exp.id)}
                    aria-label={isAr ? 'حذف' : 'Supprimer'}
                    className="w-8 h-8 rounded-lg text-slate-400 hover:text-rose-600 flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
