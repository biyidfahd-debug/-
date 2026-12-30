import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  X,
  Plus,
  Calendar,
  ChevronDown,
  ChevronUp,
  Sparkles,
  Wallet,
  Compass,
  Mail,
  Unlock,
  SlidersHorizontal,
} from 'lucide-react';
import {
  MonthBudget,
  CategoryMeta,
  ExpenseLocation,
  PaymentAccountSource,
  ExpenseNatureCategory,
  OPEN_EXPENSE_NATURES,
  OPEN_EXPENSE_NATURE_ORDER,
} from '../types/budget';
import { AutoCategoryRule, DEFAULT_AUTO_RULES } from '../types/newFeatures';
import { Language, TRANSLATIONS } from '../i18n/translations';
import { playTapSound } from '../services/audioService';
import {
  resolveExpenseWeekNumber,
  parseExpenseAmountInput,
  formatToDateStr,
  getActiveFinancialWeek,
  PAYMENT_ACCOUNT_META,
  PAYMENT_ACCOUNT_ORDER,
  matchAutoRule,
  formatMAD,
  calculateItemSpent,
  suggestNatureForEnvelope,
  detectNatureFromDescription,
  getExpenseNatureMeta,
  suggestEnvelopeForExpense,
  mapNatureTo503020Pillar,
  resolveFinancialMonthIdForDate,
  getMonthLabel,
} from '../utils/budgetUtils';

interface QuickClassifiedExpenseModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentBudget: MonthBudget;
  allMonths?: Record<string, MonthBudget>;
  categoriesMeta: CategoryMeta[];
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
  autoRules?: AutoCategoryRule[];
  onOpenAutoRules?: () => void;
  lang: Language;
}

export const QuickClassifiedExpenseModal: React.FC<QuickClassifiedExpenseModalProps> = ({
  isOpen,
  onClose,
  currentBudget,
  allMonths,
  categoriesMeta,
  onAddExpense,
  autoRules = DEFAULT_AUTO_RULES,
  onOpenAutoRules,
  lang,
}) => {
  const t = TRANSLATIONS[lang];
  const isAr = lang === 'ar';
  const safeCategoriesMeta = Array.isArray(categoriesMeta) ? categoriesMeta : [];
  const safeAutoRules = Array.isArray(autoRules) ? autoRules : DEFAULT_AUTO_RULES;

  const customOpenCategories = useMemo(
    () =>
      safeCategoriesMeta.filter((c) => {
        const key = c?.key || c?.id;
        return Boolean(key && !['essentials', 'occasions_luxuries', 'debts_savings'].includes(key));
      }),
    [safeCategoriesMeta]
  );

  const [amount, setAmount] = useState<string>('');
  const [description, setDescription] = useState<string>('');
  const [date, setDate] = useState<string>(() => formatToDateStr(new Date()));

  const resolvedMonthId = useMemo(
    () =>
      allMonths
        ? resolveFinancialMonthIdForDate(allMonths, date, currentBudget.id)
        : currentBudget.id,
    [allMonths, date, currentBudget.id]
  );
  const targetBudget = useMemo(
    () => (allMonths && allMonths[resolvedMonthId]) || currentBudget,
    [allMonths, resolvedMonthId, currentBudget]
  );
  const items = useMemo(
    () => (Array.isArray(targetBudget?.items) ? targetBudget.items : []),
    [targetBudget]
  );

  const [spendMode, setSpendMode] = useState<'envelope' | 'free'>(() =>
    items.length > 0 ? 'envelope' : 'free'
  );
  const [selectedItemId, setSelectedItemId] = useState<string>('');
  const [envelopeLockedByUser, setEnvelopeLockedByUser] = useState<boolean>(false);
  const [expenseNature, setExpenseNature] = useState<ExpenseNatureCategory>('essentials');
  const [customNatureLabel, setCustomNatureLabel] = useState<string>('');
  const [natureLockedByUser, setNatureLockedByUser] = useState<boolean>(false);
  const [weekNumber, setWeekNumber] = useState<number>(() =>
    resolveExpenseWeekNumber(formatToDateStr(new Date()), targetBudget)
  );
  const [showSecondaryOptions, setShowSecondaryOptions] = useState<boolean>(false);
  const [paymentSource, setPaymentSource] = useState<PaymentAccountSource>('especes');

  const wasOpenRef = useRef<boolean>(false);
  const isSubmittingRef = useRef<boolean>(false);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  const smartRuleSuggestion = useMemo(
    () => matchAutoRule(description, safeAutoRules, items),
    [description, safeAutoRules, items]
  );

  const smartSuggestedEnvelope = useMemo(
    () =>
      smartRuleSuggestion?.item ||
      suggestEnvelopeForExpense(description, expenseNature, items),
    [smartRuleSuggestion, description, expenseNature, items]
  );

  // Reset form cleanly on open transition with Smart Auto-Linked Envelope as primary default
  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      const freshToday = formatToDateStr(new Date());
      const openMonthId = allMonths
        ? resolveFinancialMonthIdForDate(allMonths, freshToday, currentBudget.id)
        : currentBudget.id;
      const openBudget = (allMonths && allMonths[openMonthId]) || currentBudget;
      const openItems = Array.isArray(openBudget?.items) ? openBudget.items : [];
      const defaultEnv = suggestEnvelopeForExpense('', 'essentials', openItems);
      isSubmittingRef.current = false;
      setAmount('');
      setDescription('');
      setSpendMode(openItems.length > 0 ? 'envelope' : 'free');
      setSelectedItemId(defaultEnv?.id || '');
      setEnvelopeLockedByUser(false);
      setExpenseNature(defaultEnv ? suggestNatureForEnvelope(defaultEnv) : 'essentials');
      setCustomNatureLabel('');
      setNatureLockedByUser(false);
      setDate(freshToday);
      setWeekNumber(resolveExpenseWeekNumber(freshToday, openBudget));
      setShowSecondaryOptions(false);
      setPaymentSource('especes');
    } else if (!isOpen && wasOpenRef.current) {
      isSubmittingRef.current = false;
    }
    wasOpenRef.current = isOpen;
  }, [isOpen, currentBudget, allMonths]);

  // Continuously auto-link smartest matching envelope as description/nature/rules change unless manually locked
  useEffect(() => {
    if (!isOpen || spendMode !== 'envelope' || envelopeLockedByUser) return;
    if (smartSuggestedEnvelope && smartSuggestedEnvelope.id !== selectedItemId) {
      setSelectedItemId(smartSuggestedEnvelope.id);
    }
    if (smartRuleSuggestion?.paymentSource) {
      setPaymentSource(smartRuleSuggestion.paymentSource);
    }
  }, [
    isOpen,
    spendMode,
    envelopeLockedByUser,
    smartSuggestedEnvelope,
    smartRuleSuggestion,
    selectedItemId,
  ]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen]);

  const groupedItems = useMemo(() => {
    const matchedItemIds = new Set<string>();
    const groups = safeCategoriesMeta
      .filter((cat): cat is CategoryMeta => Boolean(cat && typeof cat === 'object'))
      .map((cat) => {
        const key = cat.key || cat.id;
        const list = items.filter((i) => i.category === key);
        list.forEach((i) => matchedItemIds.add(i.id));
        return {
          key,
          label: isAr ? cat.titleAr || cat.title : cat.titleFr || cat.title,
          list,
        };
      })
      .filter((group) => group.list.length > 0);

    const uncategorizedItems = items.filter((i) => !matchedItemIds.has(i.id));
    if (uncategorizedItems.length > 0) {
      groups.push({
        key: '__other__',
        label: isAr ? 'أظرفة أخرى' : 'Autres enveloppes',
        list: uncategorizedItems,
      });
    }
    return groups;
  }, [safeCategoriesMeta, items, isAr]);

  if (!isOpen) return null;

  const { activeWeek } = getActiveFinancialWeek(targetBudget, lang);
  const selectedEnvelopeItem = selectedItemId ? items.find((i) => i.id === selectedItemId) : undefined;
  const selectedEnvelopeSpent = selectedEnvelopeItem
    ? calculateItemSpent(selectedEnvelopeItem.id, targetBudget.expenses || [])
    : 0;
  const selectedEnvelopeRemaining = selectedEnvelopeItem
    ? selectedEnvelopeItem.allocatedAmount - selectedEnvelopeSpent
    : 0;

  const quickPresets: Array<{
    label: string;
    nature: ExpenseNatureCategory;
    icon: string;
  }> = [
    { label: isAr ? 'تقضية' : 'Courses', nature: 'food', icon: '🛒' },
    { label: isAr ? 'تنقل' : 'Transport', nature: 'essentials', icon: '⛽' },
    { label: isAr ? 'قهوة' : 'Café', nature: 'occasions_luxuries', icon: '☕' },
    { label: isAr ? 'طارئ' : 'Divers', nature: 'divers', icon: '📦' },
    { label: isAr ? 'توفير' : 'Épargne', nature: 'debts_savings', icon: '🏦' },
  ];

  const handleSelectQuickPreset = (label: string, nature: ExpenseNatureCategory) => {
    setDescription(label);
    setExpenseNature(nature);
    if (nature !== 'divers') {
      setCustomNatureLabel('');
    }
    setNatureLockedByUser(true);
    if (!envelopeLockedByUser && items.length > 0) {
      const matchedEnv = suggestEnvelopeForExpense(label, nature, items);
      if (matchedEnv) {
        setSpendMode('envelope');
        setSelectedItemId(matchedEnv.id);
      }
    }
  };

  const handleDescriptionChange = (nextDesc: string) => {
    setDescription(nextDesc);
    if (!natureLockedByUser && nextDesc.trim().length >= 2) {
      const detected = detectNatureFromDescription(nextDesc);
      setExpenseNature(detected);
      if (detected !== 'divers') {
        setCustomNatureLabel('');
      }
    }
  };

  const handleManualEnvelopeSelect = (nextItemId: string) => {
    setEnvelopeLockedByUser(true);
    setSelectedItemId(nextItemId);
    setSpendMode(nextItemId ? 'envelope' : 'free');
    if (nextItemId && !natureLockedByUser) {
      const matched = items.find((i) => i.id === nextItemId);
      if (matched) {
        const suggested = suggestNatureForEnvelope(matched);
        setExpenseNature(suggested);
        if (suggested !== 'divers') {
          setCustomNatureLabel('');
        }
      }
    }
  };

  const handleToggleSpendMode = (nextMode: 'envelope' | 'free') => {
    setSpendMode(nextMode);
    if (nextMode === 'free') {
      setEnvelopeLockedByUser(true);
      setSelectedItemId('');
    } else {
      setEnvelopeLockedByUser(false);
      const target =
        smartSuggestedEnvelope ||
        (selectedItemId ? items.find((i) => i.id === selectedItemId) : undefined);
      if (target) {
        setSelectedItemId(target.id);
      }
    }
  };

  const handleSelectNature = (nextNature: ExpenseNatureCategory) => {
    playTapSound();
    setExpenseNature(nextNature);
    if (nextNature !== 'divers') {
      setCustomNatureLabel('');
    }
    setNatureLockedByUser(true);
  };

  const parsedAmount = parseExpenseAmountInput(amount);
  const effectiveAmount = parsedAmount ?? 0;
  const isAmountValid = parsedAmount !== null && Number.isFinite(effectiveAmount) && effectiveAmount > 0;

  const activeNatureMeta = getExpenseNatureMeta(
    expenseNature,
    safeCategoriesMeta,
    lang,
    expenseNature === 'divers' ? customNatureLabel.trim() || undefined : undefined
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmittingRef.current || !isAmountValid) return;

    isSubmittingRef.current = true;
    const finalWeek = weekNumber || resolveExpenseWeekNumber(date, targetBudget);
    const effectiveCustomTag =
      expenseNature === 'divers' ? customNatureLabel.trim() || undefined : undefined;
    const rawDesc = description.trim();
    const finalDesc =
      rawDesc ||
      effectiveCustomTag ||
      selectedEnvelopeItem?.name ||
      activeNatureMeta.shortLabel ||
      (isAr ? 'مصروف لحظي' : 'Dépense');
    const time = new Date().toTimeString().slice(0, 5);

    onAddExpense(
      spendMode === 'envelope' ? selectedItemId || smartSuggestedEnvelope?.id || '' : '',
      effectiveAmount,
      finalDesc,
      date,
      finalWeek,
      time,
      undefined,
      resolvedMonthId,
      paymentSource,
      expenseNature,
      effectiveCustomTag
    );

    setAmount('');
    setDescription('');
    setCustomNatureLabel('');
    isSubmittingRef.current = false;
    onCloseRef.current();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/60 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="bottom-sheet-rise bg-white dark:bg-[#111827] rounded-t-3xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 w-full max-w-md shadow-2xl overflow-hidden max-h-[92vh] overflow-y-auto relative"
        dir={isAr ? 'rtl' : 'ltr'}
      >
        {/* Minimal Grab Handle (Mobile) */}
        <div className="sm:hidden pt-2.5 flex justify-center">
          <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700" />
        </div>

        {/* Clean Header */}
        <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h3 className="font-extrabold text-base text-slate-900 dark:text-white">
              {isAr ? 'تسجيل مصروف لحظي' : 'Dépense instantanée'}
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums mt-0.5">
              {getMonthLabel(targetBudget.year, targetBudget.month, lang)} · {date} ·{' '}
              {isAr ? `أسبوع ${weekNumber}` : `S${weekNumber}`} ·{' '}
              {selectedEnvelopeItem ? selectedEnvelopeItem.name : activeNatureMeta.shortLabel}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isAr ? 'إغلاق' : 'Fermer'}
            className="w-10 h-10 rounded-full border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Primary Flow: Amount -> Label -> Smart Auto-Linked Envelope -> Save */}
        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {/* Step 1: Amount */}
          <div className="space-y-2">
            <div className="relative">
              <input
                type="text"
                inputMode="decimal"
                required
                autoFocus
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0"
                className="w-full text-4xl font-black font-mono tabular-nums text-center ps-4 pe-16 py-3.5 bg-[#F5F7FA] dark:bg-[#090E17] border border-slate-200 dark:border-slate-700 rounded-2xl focus:outline-none focus:ring-2 focus:ring-teal-600 text-slate-900 dark:text-white"
              />
              <span className="absolute inset-y-0 end-4 flex items-center text-sm font-extrabold text-teal-700 dark:text-emerald-400 pointer-events-none">
                {t.currency}
              </span>
            </div>

            {isAmountValid && Number.isNaN(Number(amount.trim().replace(/,/g, '.'))) && (
              <p className="text-center text-xs font-bold font-mono tabular-nums text-teal-700 dark:text-emerald-300">
                = {effectiveAmount} {t.currency}
              </p>
            )}

            <div className="grid grid-cols-5 gap-1.5">
              {[10, 20, 50, 100, 200].map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => {
                    playTapSound();
                    setAmount(val.toString());
                  }}
                  className={`tactile-touch min-h-[40px] py-1.5 rounded-xl text-xs font-bold font-mono tabular-nums border transition-colors cursor-pointer ${
                    amount === val.toString()
                      ? 'bg-[#0F766E] text-white border-[#0F766E]'
                      : 'bg-[#F5F7FA] hover:bg-teal-50 dark:bg-[#090E17] dark:hover:bg-teal-950/40 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {val}
                </button>
              ))}
            </div>
          </div>

          {/* Step 2: Quick Label + Presets */}
          <div className="space-y-2">
            <div className="grid grid-cols-5 gap-1.5">
              {quickPresets.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    playTapSound();
                    handleSelectQuickPreset(preset.label, preset.nature);
                  }}
                  className={`tactile-touch min-h-[44px] px-1 py-1.5 rounded-xl border text-[11px] flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                    description === preset.label
                      ? 'bg-emerald-600 border-emerald-600 text-white font-bold'
                      : 'border-slate-200 dark:border-slate-700 hover:bg-teal-50 dark:hover:bg-teal-950/30 text-slate-700 dark:text-slate-300 font-semibold'
                  }`}
                >
                  <span className="text-sm leading-none">{preset.icon}</span>
                  <span className="truncate max-w-full">{preset.label}</span>
                </button>
              ))}
            </div>

            <input
              type="text"
              value={description}
              onChange={(e) => handleDescriptionChange(e.target.value)}
              placeholder={
                isAr ? 'ماذا صرفت؟ يربطه التطبيق بالظرف تلقائياً...' : 'Libellé (liaison automatique)...'
              }
              className="w-full h-11 px-3.5 text-sm bg-white dark:bg-[#090E17] border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600 text-slate-900 dark:text-white"
            />
          </div>

          {/* Step 3 (PRIMARY): Smart Auto-Linked Envelope */}
          <div className="p-3.5 rounded-2xl bg-teal-50/75 dark:bg-teal-950/35 border border-teal-200 dark:border-teal-800/70 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <Sparkles className="w-4 h-4 text-teal-700 dark:text-emerald-400 shrink-0" />
                <span className="text-xs font-extrabold text-teal-950 dark:text-emerald-200 truncate">
                  {isAr ? 'الربط بالظرف (تلقائي ذكي — أساسي)' : 'Enveloppe liée (auto — principal)'}
                </span>
              </div>
              {envelopeLockedByUser && spendMode === 'envelope' && (
                <button
                  type="button"
                  onClick={() => {
                    setEnvelopeLockedByUser(false);
                    if (smartSuggestedEnvelope) setSelectedItemId(smartSuggestedEnvelope.id);
                  }}
                  className="text-[11px] font-bold text-teal-700 dark:text-emerald-400 hover:underline cursor-pointer shrink-0"
                >
                  {isAr ? 'عودة للتلقائي' : 'Auto'}
                </button>
              )}
            </div>

            {spendMode === 'envelope' ? (
              <div className="space-y-1.5">
                <select
                  value={selectedItemId}
                  onChange={(e) => handleManualEnvelopeSelect(e.target.value)}
                  className="w-full h-10 px-3 text-xs font-bold bg-white dark:bg-[#111827] border border-teal-300/70 dark:border-teal-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-600 cursor-pointer"
                >
                  {groupedItems.map((group) => (
                    <optgroup key={group.key} label={group.label}>
                      {group.list.map((item) => {
                        const rem =
                          item.allocatedAmount -
                          calculateItemSpent(item.id, targetBudget.expenses || []);
                        return (
                          <option key={item.id} value={item.id}>
                            {item.name} ({formatMAD(rem, lang)})
                          </option>
                        );
                      })}
                    </optgroup>
                  ))}
                </select>

                {selectedEnvelopeItem && (
                  <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-700 dark:text-slate-300 px-0.5">
                    <span>
                      {isAr ? 'متبقي في الظرف:' : 'Reste :'}{' '}
                      <strong>{formatMAD(selectedEnvelopeRemaining, lang)}</strong>
                    </span>
                    {isAmountValid && (
                      <span
                        className={`font-bold ${
                          selectedEnvelopeRemaining - effectiveAmount < 0
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-emerald-700 dark:text-emerald-400'
                        }`}
                      >
                        {isAr ? 'بعد الصرف:' : 'Après:'}{' '}
                        {formatMAD(selectedEnvelopeRemaining - effectiveAmount, lang)}
                      </span>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div className="flex items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300">
                <span>
                  {isAr ? 'تم اختيار صرف حر (بدون ظرف)' : 'Mode secondaire : Dépense libre'}
                </span>
                {items.length > 0 && (
                  <button
                    type="button"
                    onClick={() => handleToggleSpendMode('envelope')}
                    className="font-bold text-teal-700 dark:text-emerald-400 hover:underline cursor-pointer"
                  >
                    {isAr ? 'ربط بظرف' : 'Lier enveloppe'}
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Primary Instant Save Button */}
          <button
            type="submit"
            disabled={!isAmountValid}
            className={`tactile-touch w-full h-12 rounded-2xl font-extrabold text-sm flex items-center justify-center gap-2 transition-all shadow-md ${
              !isAmountValid
                ? 'bg-slate-200 dark:bg-slate-800 text-slate-400 cursor-not-allowed shadow-none'
                : 'bg-gradient-to-r from-[#0F766E] to-[#059669] hover:brightness-110 text-white active:scale-[0.98] shadow-teal-700/20 cursor-pointer'
            }`}
          >
            <Plus className="w-4 h-4 stroke-[3]" />
            <span>{isAr ? 'حفظ وخصم من الظرف' : 'Enregistrer et déduire'}</span>
          </button>

          {/* Secondary Options Drawer (Account, Free Spend Override, Open Nature, Saved Place & Map, Date/Week) */}
          <div className="border-t border-slate-100 dark:border-slate-800 pt-2">
            <button
              type="button"
              onClick={() => setShowSecondaryOptions((prev) => !prev)}
              className="w-full py-2 flex items-center justify-between text-xs font-bold text-slate-500 dark:text-slate-400 hover:text-teal-700 dark:hover:text-emerald-300 transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-1.5 truncate">
                <SlidersHorizontal className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span className="truncate">
                  {isAr
                    ? `خيارات ثانوية · ${PAYMENT_ACCOUNT_META[paymentSource].shortAr} · ${activeNatureMeta.shortLabel}`
                    : `Options secondaires · ${PAYMENT_ACCOUNT_META[paymentSource].shortFr}`}
                </span>
              </span>
              {showSecondaryOptions ? (
                <ChevronUp className="w-4 h-4 shrink-0" />
              ) : (
                <ChevronDown className="w-4 h-4 shrink-0" />
              )}
            </button>

            {showSecondaryOptions && (
              <div className="mt-2.5 space-y-3.5 p-3.5 rounded-2xl bg-[#F5F7FA] dark:bg-[#090E17] border border-slate-200 dark:border-slate-800 text-xs">
                {/* Secondary: Account Source (Cash / CIH / Attijari) */}
                <div className="space-y-1.5">
                  <span className="flex items-center gap-1.5 font-bold text-slate-700 dark:text-slate-200">
                    <Wallet className="w-3.5 h-3.5 text-teal-600 dark:text-emerald-400" />
                    <span>{isAr ? 'مصدر الحساب (ثانوي)' : 'Compte de paiement'}</span>
                  </span>
                  <div className="grid grid-cols-3 gap-1.5">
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
                          className={`tactile-touch min-h-[38px] py-1.5 px-2 rounded-xl border text-[11px] font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                            isSelected
                              ? 'bg-slate-900 dark:bg-emerald-600 text-white border-slate-900 dark:border-emerald-600'
                              : 'bg-white dark:bg-[#111827] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-teal-500'
                          }`}
                        >
                          <span className={`w-2 h-2 rounded-full shrink-0 ${meta.dotClass}`} />
                          <span className="truncate">{isAr ? meta.shortAr : meta.shortFr}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Secondary: Free Spend Switch */}
                <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-700">
                  <button
                    type="button"
                    onClick={() => handleToggleSpendMode('envelope')}
                    className={`min-h-[34px] px-2.5 py-1 rounded-lg font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                      spendMode === 'envelope'
                        ? 'bg-teal-700 text-white'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <Mail className="w-3.5 h-3.5" />
                    <span>{isAr ? 'مرتبط بظرف' : 'Enveloppe'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleSpendMode('free')}
                    className={`min-h-[34px] px-2.5 py-1 rounded-lg font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                      spendMode === 'free'
                        ? 'bg-emerald-600 text-white'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <Unlock className="w-3.5 h-3.5" />
                    <span>{isAr ? 'صرف حر' : 'Libre'}</span>
                  </button>
                </div>

                {/* Secondary: Nature / Category */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 font-bold text-slate-700 dark:text-slate-200">
                      <Compass className="w-3.5 h-3.5 text-emerald-600" />
                      <span>
                        {isAr ? 'التصنيف المفتوح' : 'Catégorie'} ·{' '}
                        {(() => {
                          const pKey = mapNatureTo503020Pillar(expenseNature);
                          return pKey === 'needs'
                            ? isAr ? '50%' : '50%'
                            : pKey === 'savings'
                            ? '20%'
                            : '30%';
                        })()}
                      </span>
                    </span>
                    {onOpenAutoRules && (
                      <button
                        type="button"
                        onClick={onOpenAutoRules}
                        className="text-[11px] font-bold text-teal-700 dark:text-emerald-400 hover:underline cursor-pointer"
                      >
                        {isAr ? 'القواعد التلقائية' : 'Règles auto'}
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                    {OPEN_EXPENSE_NATURE_ORDER.map((nKey) => {
                      const meta = OPEN_EXPENSE_NATURES[nKey];
                      const isActive = expenseNature === nKey;
                      return (
                        <button
                          key={nKey}
                          type="button"
                          onClick={() => handleSelectNature(nKey)}
                          className={`min-h-[34px] px-2 py-1 rounded-xl border text-[11px] font-bold flex items-center gap-1 cursor-pointer ${
                            isActive
                              ? 'bg-teal-700 text-white border-teal-700'
                              : `${meta.bgSoftClass} ${meta.borderClass} text-slate-800 dark:text-slate-200`
                          }`}
                        >
                          <span>{meta.emoji}</span>
                          <span className="truncate">{isAr ? meta.shortAr : meta.shortFr}</span>
                        </button>
                      );
                    })}
                    {customOpenCategories.map((cat) => {
                      const key = cat.key || cat.id;
                      const isActive = expenseNature === key;
                      const label = isAr ? cat.titleAr || cat.title : cat.titleFr || cat.title;
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => handleSelectNature(key)}
                          className={`min-h-[34px] px-2 py-1 rounded-xl border text-[11px] font-bold flex items-center gap-1 cursor-pointer ${
                            isActive
                              ? 'bg-teal-700 text-white border-teal-700'
                              : 'bg-white dark:bg-[#111827] border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200'
                          }`}
                        >
                          <span>📁</span>
                          <span className="truncate">{label}</span>
                        </button>
                      );
                    })}
                  </div>

                  {expenseNature === 'divers' && (
                    <input
                      type="text"
                      value={customNatureLabel}
                      onChange={(e) => setCustomNatureLabel(e.target.value)}
                      placeholder={isAr ? 'وسم مخصص (اختياري)...' : 'Étiquette...'}
                      className="w-full px-3 py-2 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
                    />
                  )}
                </div>

                {/* Secondary: Date & Financial Week */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                      {isAr ? 'التاريخ' : 'Date'}
                    </label>
                    <input
                      type="date"
                      value={date}
                      onChange={(e) => {
                        const nextDate = e.target.value;
                        setDate(nextDate);
                        const nextMonthId = allMonths
                          ? resolveFinancialMonthIdForDate(allMonths, nextDate, currentBudget.id)
                          : currentBudget.id;
                        const nextB = (allMonths && allMonths[nextMonthId]) || currentBudget;
                        setWeekNumber(resolveExpenseWeekNumber(nextDate, nextB));
                        if (!envelopeLockedByUser) {
                          const nextItems = Array.isArray(nextB.items) ? nextB.items : [];
                          const nextEnv = suggestEnvelopeForExpense(description, expenseNature, nextItems);
                          setSelectedItemId(nextEnv?.id || '');
                        }
                      }}
                      className="w-full px-2.5 py-1.5 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-700 rounded-xl font-mono text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="flex items-center gap-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                      <Calendar className="w-3 h-3 text-teal-600" />
                      <span>{isAr ? 'الأسبوع' : 'Semaine'}</span>
                    </label>
                    <div className="grid grid-cols-4 gap-1">
                      {[1, 2, 3, 4].map((w) => (
                        <button
                          key={w}
                          type="button"
                          onClick={() => setWeekNumber(w)}
                          className={`py-1.5 rounded-lg text-[11px] font-bold cursor-pointer ${
                            weekNumber === w
                              ? 'bg-teal-700 text-white'
                              : 'bg-white dark:bg-[#111827] text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          {w}
                          {w === activeWeek.weekNumber ? '•' : ''}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </form>
      </div>
    </div>
  );
};
