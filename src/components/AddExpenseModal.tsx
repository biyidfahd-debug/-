import React, { useState, useEffect, useMemo, useRef } from 'react';
import { X, Plus, Receipt, Sparkles, Compass, Wallet, FolderOpen, Mail, Unlock } from 'lucide-react';
import {
  MonthBudget,
  ExpenseLocation,
  PaymentAccountSource,
  CategoryMeta,
  ExpenseNatureCategory,
  OPEN_EXPENSE_NATURES,
  OPEN_EXPENSE_NATURE_ORDER,
} from '../types/budget';
import { AutoCategoryRule, DEFAULT_AUTO_RULES } from '../types/newFeatures';
import { playTapSound } from '../services/audioService';
import {
  formatMAD,
  resolveExpenseWeekNumber,
  formatToDateStr,
  getActiveFinancialWeek,
  getExpenseTargetWeekInfo,
  PAYMENT_ACCOUNT_META,
  PAYMENT_ACCOUNT_ORDER,
  matchAutoRule,
  suggestNatureForEnvelope,
  detectNatureFromDescription,
  parseExpenseAmountInput,
  calculateItemSpent,
  suggestEnvelopeForExpense,
  mapNatureTo503020Pillar,
  resolveFinancialMonthIdForDate,
  getMonthLabel,
} from '../utils/budgetUtils';
import { Language, TRANSLATIONS } from '../i18n/translations';

interface AddExpenseModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentBudget: MonthBudget;
  allMonths?: Record<string, MonthBudget>;
  categoriesMeta?: CategoryMeta[];
  initialItemId?: string;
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
  lang: Language;
}

export const AddExpenseModal: React.FC<AddExpenseModalProps> = ({
  isOpen,
  onClose,
  currentBudget,
  allMonths,
  categoriesMeta = [],
  initialItemId,
  onAddExpense,
  autoRules = DEFAULT_AUTO_RULES,
  lang,
}) => {
  const t = TRANSLATIONS[lang];
  const [date, setDate] = useState(() => formatToDateStr(new Date()));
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
    () => (Array.isArray(targetBudget.items) ? targetBudget.items : []),
    [targetBudget]
  );
  const [spendMode, setSpendMode] = useState<'free' | 'envelope'>(
    initialItemId || items.length > 0 ? 'envelope' : 'free'
  );
  const [selectedItemId, setSelectedItemId] = useState<string>(initialItemId || '');
  const [envelopeLockedByUser, setEnvelopeLockedByUser] = useState<boolean>(Boolean(initialItemId));
  const [expenseNature, setExpenseNature] = useState<ExpenseNatureCategory>(() => {
    const initIt = initialItemId ? items.find((i) => i.id === initialItemId) : undefined;
    return initIt ? suggestNatureForEnvelope(initIt) : 'essentials';
  });
  const [natureManualOverride, setNatureManualOverride] = useState<boolean>(false);
  const [customNatureLabel, setCustomNatureLabel] = useState<string>('');
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [weekNumber, setWeekNumber] = useState<number>(() =>
    resolveExpenseWeekNumber(formatToDateStr(new Date()), targetBudget)
  );
  const [paymentSource, setPaymentSource] = useState<PaymentAccountSource>('especes');
  const wasOpenRef = useRef<boolean>(false);
  const isSubmittingRef = useRef<boolean>(false);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  const smartRuleSuggestion = useMemo(
    () => matchAutoRule(description, autoRules, items),
    [description, autoRules, items]
  );

  const smartSuggestedEnvelope = useMemo(
    () =>
      smartRuleSuggestion?.item ||
      suggestEnvelopeForExpense(description, expenseNature, items),
    [smartRuleSuggestion, description, expenseNature, items]
  );

  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      const todayStr = formatToDateStr(new Date());
      const openMonthId = allMonths
        ? resolveFinancialMonthIdForDate(allMonths, todayStr, currentBudget.id)
        : currentBudget.id;
      const openBudget = (allMonths && allMonths[openMonthId]) || currentBudget;
      const openItems = Array.isArray(openBudget.items) ? openBudget.items : [];
      isSubmittingRef.current = false;
      const defaultEnv =
        (initialItemId ? openItems.find((i) => i.id === initialItemId) : undefined) ||
        suggestEnvelopeForExpense('', 'essentials', openItems);
      const initId = defaultEnv?.id || '';
      setSpendMode(openItems.length > 0 || Boolean(initialItemId) ? 'envelope' : 'free');
      setSelectedItemId(initId);
      setEnvelopeLockedByUser(Boolean(initialItemId && openItems.some((i) => i.id === initialItemId)));
      setExpenseNature(defaultEnv ? suggestNatureForEnvelope(defaultEnv) : 'essentials');
      setNatureManualOverride(false);
      setCustomNatureLabel('');
      setAmount('');
      setDescription('');
      setDate(todayStr);
      setWeekNumber(resolveExpenseWeekNumber(todayStr, openBudget));
      setPaymentSource('especes');
    } else if (!isOpen && wasOpenRef.current) {
      isSubmittingRef.current = false;
    }
    wasOpenRef.current = isOpen;
  }, [isOpen, initialItemId, allMonths, currentBudget]);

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
    setWeekNumber(resolveExpenseWeekNumber(date, targetBudget));
  }, [date, targetBudget]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen]);

  const customOpenCategories = useMemo(
    () => categoriesMeta.filter((c) => c.isCustom),
    [categoriesMeta]
  );

  if (!isOpen) return null;

  const selectedItem = selectedItemId ? items.find((i) => i.id === selectedItemId) : undefined;
  const isWeeklyFood =
    expenseNature === 'food' ||
    selectedItem?.isWeeklyFood ||
    selectedItem?.name.includes('التغذية') ||
    selectedItem?.name.toLowerCase().includes('alimentation');

  const quickDescriptions =
    lang === 'ar'
      ? [
          'تقضية خضار وسويقة',
          'بقال وهري',
          'بنزين / إيسانص الموتور',
          'قهوة ومصروف شخصي',
          'صيدلية ودواء',
          'أجرة كراء',
          'فاتورة ماء وكهرباء',
          'واجب الوالدين',
        ]
      : [
          'Courses fruits & légumes',
          'Épicerie / Supermarché',
          'Carburant / Essence moto',
          'Café & Dépense perso',
          'Pharmacie & Médicaments',
          'Loyer mensuel',
          'Facture Eau & Électricité',
          'Pension parents',
        ];

  const handleSelectEnvelope = (nextId: string, manualLock: boolean = true) => {
    if (manualLock) setEnvelopeLockedByUser(true);
    setSelectedItemId(nextId);
    setSpendMode(nextId ? 'envelope' : 'free');
    if (!natureManualOverride) {
      if (nextId) {
        const it = items.find((i) => i.id === nextId);
        if (it) {
          const suggested = suggestNatureForEnvelope(it);
          setExpenseNature(suggested);
          if (suggested !== 'divers') setCustomNatureLabel('');
        }
      } else if (description.trim()) {
        const detected = detectNatureFromDescription(description);
        setExpenseNature(detected);
        if (detected !== 'divers') setCustomNatureLabel('');
      }
    }
  };

  const handleToggleSpendMode = (nextMode: 'free' | 'envelope') => {
    setSpendMode(nextMode);
    if (nextMode === 'free') {
      setEnvelopeLockedByUser(true);
      setSelectedItemId('');
    } else {
      setEnvelopeLockedByUser(false);
      const target =
        smartSuggestedEnvelope ||
        (selectedItemId ? items.find((i) => i.id === selectedItemId) : undefined);
      if (target) handleSelectEnvelope(target.id, false);
    }
  };

  const handleSelectNature = (nextNature: ExpenseNatureCategory) => {
    playTapSound();
    setExpenseNature(nextNature);
    if (nextNature !== 'divers') {
      setCustomNatureLabel('');
    }
    setNatureManualOverride(true);
  };

  const parsedAmount = parseExpenseAmountInput(amount);
  const effectiveAmount = parsedAmount ?? 0;
  const isAmountValid = parsedAmount !== null && Number.isFinite(effectiveAmount) && effectiveAmount > 0;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmittingRef.current || !isAmountValid) return;

    isSubmittingRef.current = true;
    const targetItemId =
      spendMode === 'envelope' ? selectedItemId || smartSuggestedEnvelope?.id || '' : '';
    const targetItem = targetItemId ? items.find((i) => i.id === targetItemId) : undefined;
    const natureMeta = OPEN_EXPENSE_NATURES[expenseNature as keyof typeof OPEN_EXPENSE_NATURES];
    const customCat = customOpenCategories.find((c) => (c.key || c.id) === expenseNature);
    const defaultNatureLabel = natureMeta
      ? lang === 'ar'
        ? natureMeta.shortAr
        : natureMeta.shortFr
      : customCat
      ? lang === 'ar'
        ? customCat.titleAr || customCat.title
        : customCat.titleFr || customCat.title
      : t.recordExpense;
    const effectiveCustomTag =
      expenseNature === 'divers' ? customNatureLabel.trim() || undefined : undefined;
    const rawDesc = description.trim();
    const finalDesc =
      rawDesc ||
      effectiveCustomTag ||
      targetItem?.name ||
      defaultNatureLabel;
    const time = new Date().toTimeString().slice(0, 5);

    onAddExpense(
      targetItemId,
      effectiveAmount,
      finalDesc,
      date,
      weekNumber,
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

  const activeWk = getActiveFinancialWeek(targetBudget, lang).activeWeek;
  const targetInfo = getExpenseTargetWeekInfo(date, targetBudget, lang);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/55 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="wallet-modal-unfold bg-white dark:bg-neutral-900 rounded-t-3xl sm:rounded-2xl border border-neutral-200 dark:border-neutral-800 w-full max-w-lg shadow-xl overflow-hidden max-h-[92vh] overflow-y-auto"
        dir={lang === 'ar' ? 'rtl' : 'ltr'}
      >
        {/* Modal Header */}
        <div className="p-4 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 flex items-center justify-center">
              <Receipt className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-base text-neutral-900 dark:text-white">
                {t.newExpenseHeader}
              </h3>
              <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                {getMonthLabel(targetBudget.year, targetBudget.month, lang)} ·{' '}
                {lang === 'ar'
                  ? 'الربط التلقائي بالظرف (أساسي) · الحساب والتصنيف ثانويان'
                  : 'Enveloppe auto (principal) · Compte & catégorie'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={lang === 'ar' ? 'إغلاق' : 'Fermer'}
            className="w-9 h-9 text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 rounded-lg hover:bg-neutral-100 dark:hover:bg-neutral-800 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {/* Amount & Quick Chips */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300">
                {t.amountInMAD}
              </label>
              {isAmountValid && Number.isNaN(Number(amount.trim().replace(/,/g, '.'))) && (
                <span className="text-[11px] font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-300">
                  = {effectiveAmount} {t.currency}
                </span>
              )}
            </div>
            <div className="relative">
              <input
                type="text"
                inputMode="decimal"
                required
                autoFocus
                placeholder="0.00"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full ps-3.5 pe-16 py-2.5 text-2xl font-black font-mono tabular-nums bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl text-neutral-900 dark:text-white focus:outline-emerald-500"
              />
              <span className="absolute inset-y-0 end-3.5 flex items-center text-xs font-bold text-emerald-700 dark:text-emerald-400 pointer-events-none">
                {t.currency}
              </span>
            </div>
            <div className="grid grid-cols-5 gap-1.5">
              {[10, 20, 50, 100, 200].map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setAmount(val.toString())}
                  className={`py-1.5 rounded-lg text-xs font-bold font-mono tabular-nums border transition-colors cursor-pointer ${
                    amount === val.toString()
                      ? 'bg-emerald-700 text-white border-emerald-700'
                      : 'bg-neutral-50 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 border-neutral-200 dark:border-neutral-700 hover:border-emerald-500'
                  }`}
                >
                  {val}
                </button>
              ))}
            </div>
          </div>

          {/* 1. Description & Quick Chips (drives Smart Envelope Linking) */}
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300">
              {t.itemDetailsOptional}
            </label>
            <input
              type="text"
              placeholder={
                lang === 'ar'
                  ? 'مثال: غداء، تسوق السويقة، بنزين الموتور... (يربط بالظرف تلقائياً)'
                  : 'Ex: Déjeuner, marché, carburant... (liaison auto)'
              }
              value={description}
              onChange={(e) => {
                const nextDesc = e.target.value;
                setDescription(nextDesc);
                if (!natureManualOverride && nextDesc.trim().length >= 2) {
                  const detected = detectNatureFromDescription(nextDesc);
                  setExpenseNature(detected);
                  if (detected !== 'divers') setCustomNatureLabel('');
                }
              }}
              className="w-full px-3 py-2 text-sm bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl text-neutral-900 dark:text-white focus:outline-emerald-500"
            />
            <div className="flex flex-wrap gap-1.5">
              {quickDescriptions.map((desc) => (
                <button
                  key={desc}
                  type="button"
                  onClick={() => {
                    setDescription(desc);
                    if (!natureManualOverride) {
                      const detected = detectNatureFromDescription(desc);
                      setExpenseNature(detected);
                      if (detected !== 'divers') setCustomNatureLabel('');
                    }
                  }}
                  className={`px-2 py-1 text-xs rounded-lg border transition-colors cursor-pointer ${
                    description === desc
                      ? 'bg-emerald-600 text-white border-emerald-600 font-bold'
                      : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 border-transparent hover:bg-neutral-200 dark:hover:bg-neutral-700'
                  }`}
                >
                  {desc}
                </button>
              ))}
            </div>
          </div>

          {/* 2. PRIMARY: Smart Auto-Linked Envelope */}
          <div className="space-y-2 p-3.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/70">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-extrabold text-emerald-950 dark:text-emerald-200 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>
                  {lang === 'ar'
                    ? 'الربط بالظرف (تلقائي ذكي — أساسي)'
                    : 'Enveloppe liée (auto — principal)'}
                </span>
              </label>
              <div className="flex items-center gap-2">
                {envelopeLockedByUser && spendMode === 'envelope' && (
                  <button
                    type="button"
                    onClick={() => {
                      setEnvelopeLockedByUser(false);
                      if (smartSuggestedEnvelope) handleSelectEnvelope(smartSuggestedEnvelope.id, false);
                    }}
                    className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300 hover:underline cursor-pointer"
                  >
                    {lang === 'ar' ? 'تلقائي' : 'Auto'}
                  </button>
                )}
                {(() => {
                  const pKey = mapNatureTo503020Pillar(expenseNature);
                  const pLabel =
                    pKey === 'needs'
                      ? lang === 'ar' ? '50% أساسيات' : '50% Besoins'
                      : pKey === 'savings'
                      ? lang === 'ar' ? '20% ادخار/ديون' : '20% Épargne'
                      : lang === 'ar' ? '30% كماليات' : '30% Envies';
                  return (
                    <span className="text-[10.5px] font-bold px-2 py-0.5 rounded-lg bg-white/80 dark:bg-neutral-900 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300">
                      {pLabel}
                    </span>
                  );
                })()}
              </div>
            </div>

            {spendMode === 'envelope' && (
              <select
                value={selectedItemId}
                onChange={(e) => handleSelectEnvelope(e.target.value, true)}
                className="w-full px-3 py-2 text-xs font-bold bg-white dark:bg-neutral-800 border border-emerald-300/70 dark:border-emerald-700 rounded-xl text-neutral-900 dark:text-white focus:outline-emerald-500"
              >
                {items.map((it) => {
                  const rem =
                    it.allocatedAmount - calculateItemSpent(it.id, targetBudget.expenses || []);
                  return (
                    <option key={it.id} value={it.id} className="dark:bg-neutral-800">
                      {it.name} ({lang === 'ar' ? 'متبقي' : 'reste'}: {formatMAD(rem, lang)})
                    </option>
                  );
                })}
                <option value="" className="dark:bg-neutral-800">
                  {lang === 'ar'
                    ? '🔓 صرف مباشر بدون ظرف (ثانوي)'
                    : '🔓 Dépense libre (secondaire)'}
                </option>
              </select>
            )}

            {selectedItem ? (
              (() => {
                const rem =
                  selectedItem.allocatedAmount -
                  calculateItemSpent(selectedItem.id, targetBudget.expenses || []);
                return (
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] bg-white dark:bg-neutral-900 px-2.5 py-1.5 rounded-lg border border-emerald-200/80 dark:border-neutral-700">
                    <span className="text-neutral-600 dark:text-neutral-300">
                      {lang === 'ar' ? 'متبقي في الظرف: ' : 'Reste enveloppe : '}
                      <strong className="font-mono tabular-nums">{formatMAD(rem, lang)}</strong>
                    </span>
                    {isAmountValid && (
                      <span
                        className={`font-bold font-mono tabular-nums ${
                          rem - effectiveAmount < 0
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-emerald-700 dark:text-emerald-400'
                        }`}
                      >
                        {lang === 'ar' ? 'بعد الصرف: ' : 'Après : '}
                        {formatMAD(rem - effectiveAmount, lang)}
                      </span>
                    )}
                  </div>
                );
              })()
            ) : (
              <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                {lang === 'ar'
                  ? 'وضع ثانوي (صرف حر): لن يتأثر أي ظرف — يُخصم من الرصيد وحساب الدفع.'
                  : 'Mode secondaire (libre) : n’affecte aucune enveloppe.'}
              </p>
            )}

            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700">
              <button
                type="button"
                onClick={() => handleToggleSpendMode('envelope')}
                className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  spendMode === 'envelope'
                    ? 'bg-emerald-700 text-white shadow-2xs'
                    : 'text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800'
                }`}
              >
                <Mail className="w-3.5 h-3.5 shrink-0" />
                <span>{lang === 'ar' ? 'مرتبط بظرف (أساسي)' : 'Enveloppe (principal)'}</span>
              </button>
              <button
                type="button"
                onClick={() => handleToggleSpendMode('free')}
                className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  spendMode === 'free'
                    ? 'bg-teal-700 text-white shadow-2xs'
                    : 'text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800'
                }`}
              >
                <Unlock className="w-3.5 h-3.5 shrink-0" />
                <span>{lang === 'ar' ? 'صرف حر (ثانوي)' : 'Libre (secondaire)'}</span>
              </button>
            </div>
          </div>

          {/* Secondary Options: Payment Account + Open Nature */}
          <div className="space-y-3 pt-1 border-t border-neutral-100 dark:border-neutral-800">
            <span className="text-[11px] font-bold text-neutral-500 dark:text-neutral-400 flex items-center gap-1.5">
              <FolderOpen className="w-3.5 h-3.5" />
              <span>{lang === 'ar' ? 'خيارات ثانوية (الحساب والتصنيف والمكان)' : 'Options secondaires'}</span>
            </span>

            <div>
              <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1.5 flex items-center gap-1.5">
                <Wallet className="w-3.5 h-3.5 text-teal-600" />
                <span>{lang === 'ar' ? 'مصدر الحساب المالي' : 'Compte de paiement'}</span>
              </label>
              <div className="grid grid-cols-3 gap-2">
                {PAYMENT_ACCOUNT_ORDER.map((src) => {
                  const meta = PAYMENT_ACCOUNT_META[src];
                  const isSelected = paymentSource === src;
                  return (
                    <button
                      key={src}
                      type="button"
                      onClick={() => setPaymentSource(src)}
                      className={`min-h-[38px] py-1.5 px-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-teal-700 text-white border-teal-700 shadow-2xs'
                          : 'bg-neutral-50 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 border-neutral-200 dark:border-neutral-700'
                      }`}
                    >
                      <span className={`w-2 h-2 rounded-full shrink-0 ${meta.dotClass}`} />
                      <span className="truncate">{lang === 'ar' ? meta.shortAr : meta.shortFr}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 flex items-center gap-1.5">
                <Compass className="w-3.5 h-3.5 text-emerald-600" />
                <span>
                  {lang === 'ar'
                    ? 'تصنيف المصروف المفتوح'
                    : 'Classification ouverte'}
                </span>
              </label>
              <div className="flex flex-wrap gap-1.5">
                {OPEN_EXPENSE_NATURE_ORDER.map((key) => {
                  const m = OPEN_EXPENSE_NATURES[key];
                  const active = expenseNature === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => handleSelectNature(key)}
                      className={`min-h-[34px] px-2.5 py-1 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                        active
                          ? 'bg-emerald-700 text-white border-emerald-700 shadow-2xs'
                          : 'bg-neutral-50 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 border-neutral-200 dark:border-neutral-700 hover:bg-neutral-100'
                      }`}
                    >
                      <span>{m.emoji}</span>
                      <span>{lang === 'ar' ? m.shortAr : m.shortFr}</span>
                    </button>
                  );
                })}
                {customOpenCategories.map((cat) => {
                  const catKey = cat.key || cat.id;
                  const active = expenseNature === catKey;
                  return (
                    <button
                      key={catKey}
                      type="button"
                      onClick={() => handleSelectNature(catKey)}
                      className={`min-h-[34px] px-2.5 py-1 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                        active
                          ? 'bg-teal-700 text-white border-teal-700 shadow-2xs'
                          : 'bg-neutral-50 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 border-neutral-200 dark:border-neutral-700 hover:bg-neutral-100'
                      }`}
                    >
                      <span>📁</span>
                      <span>{lang === 'ar' ? cat.titleAr || cat.title : cat.titleFr || cat.title}</span>
                    </button>
                  );
                })}
              </div>
              {expenseNature === 'divers' && (
                <input
                  type="text"
                  value={customNatureLabel}
                  onChange={(e) => setCustomNatureLabel(e.target.value)}
                  placeholder={
                    lang === 'ar'
                      ? 'وسم إضافي اختياري (مثال: إصلاح، طوارئ، ضيوف...)'
                      : 'Sous-étiquette divers optionnelle...'
                  }
                  className="w-full px-3 py-1.5 text-xs bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg text-neutral-900 dark:text-white focus:outline-emerald-500"
                />
              )}
            </div>
          </div>

          {/* Date & Financial Week */}
          <div className="p-3 bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800/40 rounded-xl space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-center">
              <div>
                <label className="block text-[11px] font-semibold text-emerald-900 dark:text-emerald-200 mb-1">
                  {t.date}
                </label>
                <input
                  type="date"
                  required
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs font-mono bg-white dark:bg-neutral-800 border border-emerald-200 dark:border-neutral-700 rounded-lg text-neutral-900 dark:text-white focus:outline-emerald-500"
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[11px] font-semibold text-emerald-900 dark:text-emerald-200">
                    {isWeeklyFood
                      ? t.selectWeekFood
                      : lang === 'ar'
                      ? 'الأسبوع المالي:'
                      : 'Semaine:'}
                  </span>
                  <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300 font-mono tabular-nums">
                    {lang === 'ar' ? `أسبوع ${weekNumber} (${targetInfo.label})` : `S${weekNumber}`}
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {[1, 2, 3, 4].map((w) => (
                    <button
                      type="button"
                      key={w}
                      onClick={() => setWeekNumber(w)}
                      className={`py-1.5 text-xs font-semibold rounded-lg transition-colors flex items-center justify-center gap-0.5 cursor-pointer ${
                        weekNumber === w
                          ? 'bg-emerald-600 text-white shadow-xs'
                          : 'bg-white dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 border border-neutral-200 dark:border-neutral-700'
                      }`}
                    >
                      <span>{w}</span>
                      {w === activeWk.weekNumber && <span aria-hidden="true">·</span>}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Actions */}
          <div className="pt-2 flex items-center justify-end gap-2 border-t border-neutral-100 dark:border-neutral-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded-xl transition-colors cursor-pointer"
            >
              {t.cancel}
            </button>
            <button
              type="submit"
              disabled={!isAmountValid}
              className={`tactile-touch px-5 py-2.5 text-xs font-bold rounded-xl transition-colors flex items-center gap-1.5 ${
                !isAmountValid
                  ? 'bg-neutral-200 dark:bg-neutral-800 text-neutral-400 cursor-not-allowed'
                  : 'text-white bg-emerald-600 hover:bg-emerald-700 shadow-xs cursor-pointer'
              }`}
            >
              <Plus className="w-4 h-4" />
              <span>{t.confirmExpense}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
