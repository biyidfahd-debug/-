import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  Zap,
  Check,
  CornerDownLeft,
  SlidersHorizontal,
  Mail,
  Sparkles,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import {
  MonthBudget,
  ExpenseLocation,
  PaymentAccountSource,
  ExpenseNatureCategory,
  OPEN_EXPENSE_NATURES,
  OPEN_EXPENSE_NATURE_ORDER,
} from '../types/budget';
import { Language, TRANSLATIONS } from '../i18n/translations';
import {
  formatToDateStr,
  getExpenseTargetWeekInfo,
  PAYMENT_ACCOUNT_META,
  PAYMENT_ACCOUNT_ORDER,
  detectNatureFromDescription,
  suggestNatureForEnvelope,
  suggestEnvelopeForExpense,
  calculateItemSpent,
  formatMAD,
  parseExpenseAmountInput,
} from '../utils/budgetUtils';

interface QuickFiveSecondBarProps {
  currentBudget: MonthBudget;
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
  lang: Language;
  collapsible?: boolean;
}

export const QuickFiveSecondBar: React.FC<QuickFiveSecondBarProps> = ({
  currentBudget,
  onAddExpense,
  lang,
  collapsible = false,
}) => {
  const t = TRANSLATIONS[lang];
  const isAr = lang === 'ar';
  const items = Array.isArray(currentBudget.items) ? currentBudget.items : [];

  const [isExpanded, setIsExpanded] = useState(!collapsible);
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [showCustomOptions, setShowCustomOptions] = useState(false);
  // 'auto' automatically picks best-matching envelope; '__free__' skips envelope; otherwise explicit item.id
  const [envelopeChoice, setEnvelopeChoice] = useState<string>('auto');
  const [selectedNature, setSelectedNature] = useState<ExpenseNatureCategory | 'auto'>('auto');
  const [paymentSource, setPaymentSource] = useState<PaymentAccountSource>('especes');
  const [justSaved, setJustSaved] = useState(false);

  const amountInputRef = useRef<HTMLInputElement | null>(null);
  const savedTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setIsExpanded(!collapsible);
  }, [collapsible]);

  useEffect(() => {
    setEnvelopeChoice('auto');
    setSelectedNature('auto');
  }, [currentBudget.id]);

  useEffect(() => {
    return () => {
      if (savedTimerRef.current !== null) {
        window.clearTimeout(savedTimerRef.current);
        savedTimerRef.current = null;
      }
    };
  }, []);

  const todayStr = formatToDateStr(new Date());
  const targetWeekInfo = getExpenseTargetWeekInfo(todayStr, currentBudget, lang);

  const effectiveNaturePreview: ExpenseNatureCategory = useMemo(() => {
    if (selectedNature !== 'auto') return selectedNature;
    return detectNatureFromDescription(description);
  }, [selectedNature, description]);

  const smartSuggestedEnvelope = useMemo(
    () => suggestEnvelopeForExpense(description, effectiveNaturePreview, items),
    [description, effectiveNaturePreview, items]
  );

  const resolvedEnvelope = useMemo(() => {
    if (envelopeChoice === '__free__') return undefined;
    if (envelopeChoice === 'auto') return smartSuggestedEnvelope;
    return items.find((i) => i.id === envelopeChoice) || smartSuggestedEnvelope;
  }, [envelopeChoice, smartSuggestedEnvelope, items]);

  const presets: {
    label: string;
    nature: ExpenseNatureCategory;
    defaultDesc: string;
    icon: string;
  }[] = [
    { label: t.quickGroceries, nature: 'food', defaultDesc: t.quickGroceries, icon: '🛒' },
    { label: t.quickGas, nature: 'essentials', defaultDesc: t.quickGas, icon: '⛽' },
    { label: t.quickCoffee, nature: 'occasions_luxuries', defaultDesc: t.quickCoffee, icon: '☕' },
  ];

  const handleQuickSubmit = (
    e?: React.FormEvent,
    presetNature?: ExpenseNatureCategory,
    presetDesc?: string
  ) => {
    if (e) e.preventDefault();
    const numAmount = parseExpenseAmountInput(amount);
    if (numAmount === null || !Number.isFinite(numAmount) || numAmount <= 0) return;

    const effectiveDescForMatch = presetDesc || description;
    const resolvedNature: ExpenseNatureCategory =
      presetNature ||
      (selectedNature !== 'auto'
        ? selectedNature
        : effectiveDescForMatch.trim()
        ? detectNatureFromDescription(effectiveDescForMatch)
        : resolvedEnvelope
        ? suggestNatureForEnvelope(resolvedEnvelope)
        : 'essentials');

    const autoMatchedForPreset =
      envelopeChoice === '__free__'
        ? undefined
        : envelopeChoice === 'auto'
        ? suggestEnvelopeForExpense(effectiveDescForMatch, resolvedNature, items)
        : resolvedEnvelope;

    const targetItemId = autoMatchedForPreset ? autoMatchedForPreset.id : '';
    const currentTodayStr = formatToDateStr(new Date());
    const resolvedWeekInfo = getExpenseTargetWeekInfo(currentTodayStr, currentBudget, lang);

    const natureMeta = OPEN_EXPENSE_NATURES[resolvedNature as keyof typeof OPEN_EXPENSE_NATURES];
    const finalDesc =
      presetDesc ||
      description.trim() ||
      autoMatchedForPreset?.name ||
      (natureMeta ? (isAr ? natureMeta.shortAr : natureMeta.shortFr) : t.recordExpense);
    const nowTime = new Date().toTimeString().slice(0, 5);

    onAddExpense(
      targetItemId,
      numAmount,
      finalDesc,
      currentTodayStr,
      resolvedWeekInfo.weekNumber,
      nowTime,
      undefined,
      currentBudget.id,
      paymentSource,
      resolvedNature
    );

    setAmount('');
    setDescription('');
    setSelectedNature('auto');
    setEnvelopeChoice('auto');
    setJustSaved(true);
    if (savedTimerRef.current !== null) {
      window.clearTimeout(savedTimerRef.current);
    }
    savedTimerRef.current = window.setTimeout(() => setJustSaved(false), 2000);
  };

  const btnParsed = parseExpenseAmountInput(amount);
  const isBtnValid = btnParsed !== null && Number.isFinite(btnParsed) && btnParsed > 0;

  if (collapsible && !isExpanded) {
    return (
      <div className="no-print flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => {
            setIsExpanded(true);
            window.requestAnimationFrame(() => amountInputRef.current?.focus());
          }}
          aria-expanded={false}
          className="tactile-touch w-full min-h-[44px] px-3.5 py-2 rounded-2xl bg-gradient-to-r from-[#0F766E] to-[#059669] hover:from-[#0D6B64] hover:to-[#04855E] text-white shadow-sm flex items-center justify-between gap-2.5 transition-colors cursor-pointer"
        >
          <span className="flex items-center gap-2 min-w-0">
            <span className="w-7 h-7 rounded-lg bg-white/20 flex items-center justify-center shrink-0">
              <Zap className="w-3.5 h-3.5 fill-current" />
            </span>
            <span className="text-xs sm:text-sm font-extrabold truncate">
              {isAr ? 'مصروف لحظي' : 'Dépense express'}
            </span>
            <span className="text-[11px] text-emerald-100/90 font-mono tabular-nums shrink-0">
              · {isAr ? `أسبوع ${targetWeekInfo.weekNumber}` : `S${targetWeekInfo.weekNumber}`}
            </span>
          </span>

          <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-emerald-100 shrink-0 whitespace-nowrap">
            <span>{isAr ? 'إظهار التفاصيل' : 'Ouvrir'}</span>
            <ChevronDown className="w-4 h-4" />
          </span>
        </button>
      </div>
    );
  }

  return (
    <div className="basket-item-enter bg-gradient-to-r from-[#0F766E] to-[#059669] text-white rounded-2xl p-3 sm:p-3.5 shadow-sm no-print space-y-2.5">
      <div className="flex flex-wrap items-center gap-2">
        {/* Compact Lead */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="w-8 h-8 rounded-lg bg-white/20 flex items-center justify-center text-white">
            <Zap className="w-4 h-4 fill-current" />
          </div>
          <div className="leading-tight">
            <span className="text-xs font-extrabold block">
              {isAr ? 'مصروف لحظي' : 'Ajout express'}
            </span>
            <span className="text-[10px] text-emerald-100 font-mono tabular-nums">
              {isAr ? `أسبوع ${targetWeekInfo.weekNumber}` : `S${targetWeekInfo.weekNumber}`}
            </span>
          </div>
        </div>

        {/* Amount Input */}
        <input
          ref={amountInputRef}
          type="text"
          inputMode="decimal"
          placeholder={t.quickEntryPlaceholder}
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') handleQuickSubmit();
          }}
          className="w-24 sm:w-28 h-9 px-3 text-sm font-black font-mono tabular-nums text-neutral-900 bg-white rounded-xl focus:outline-none shadow-xs shrink-0"
        />

        {/* Quick Label (drives smart auto-envelope linking) */}
        <input
          type="text"
          placeholder={isAr ? 'ماذا صرفت؟ (يربط الظرف تلقائياً)' : 'Libellé (liaison auto)'}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') handleQuickSubmit();
          }}
          className="flex-1 min-w-[130px] max-w-[215px] h-9 px-3 text-xs font-medium text-neutral-900 bg-white/95 rounded-xl focus:outline-none shadow-xs"
        />

        {/* Live Auto-Linked Envelope Chip (Primary) */}
        <button
          type="button"
          onClick={() => setShowCustomOptions((prev) => !prev)}
          className="h-9 px-2.5 rounded-xl bg-white/18 hover:bg-white/28 border border-white/25 text-xs font-extrabold text-white flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 max-w-[190px]"
          title={isAr ? 'الظرف المربوط تلقائياً — انقر للتعديل' : 'Enveloppe liée automatiquement'}
        >
          {envelopeChoice === 'auto' ? (
            <Sparkles className="w-3.5 h-3.5 text-amber-200 shrink-0" />
          ) : (
            <Mail className="w-3.5 h-3.5 text-emerald-200 shrink-0" />
          )}
          <span className="truncate">
            {resolvedEnvelope
              ? resolvedEnvelope.name
              : isAr
              ? 'صرف حر'
              : 'Libre'}
          </span>
        </button>

        {/* 3 Instant Presets */}
        <div className="hidden lg:flex items-center gap-1 shrink-0">
          {presets.map((preset, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => {
                if (!isBtnValid) {
                  setSelectedNature(preset.nature);
                  setDescription(preset.defaultDesc);
                  amountInputRef.current?.focus();
                } else {
                  handleQuickSubmit(undefined, preset.nature, preset.defaultDesc);
                }
              }}
              className={`h-9 px-2.5 text-xs font-bold rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1 ${
                description === preset.defaultDesc
                  ? 'bg-white text-teal-900'
                  : 'bg-white/15 hover:bg-white/25 text-white'
              }`}
            >
              <span>{preset.icon}</span>
              <span>{preset.label}</span>
            </button>
          ))}
        </div>

        {/* Secondary Options Toggle (Account / Nature / Override Envelope) */}
        <button
          type="button"
          onClick={() => setShowCustomOptions((prev) => !prev)}
          title={isAr ? 'خيارات ثانوية: الحساب أو تغيير الظرف' : 'Options secondaires'}
          aria-label={isAr ? 'خيارات ثانوية' : 'Options secondaires'}
          className={`h-9 px-2.5 rounded-xl text-xs font-bold flex items-center gap-1 transition-colors cursor-pointer shrink-0 ${
            showCustomOptions
              ? 'bg-white text-teal-900'
              : 'bg-white/15 hover:bg-white/25 text-white'
          }`}
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          <span className="hidden xl:inline">{isAr ? 'خيارات' : 'Options'}</span>
        </button>

        {/* Instant Save Button */}
        <button
          type="button"
          disabled={!isBtnValid}
          onClick={() => handleQuickSubmit()}
          className={`h-9 px-4 text-xs font-extrabold rounded-xl transition-all flex items-center gap-1.5 whitespace-nowrap shadow-xs shrink-0 cursor-pointer ${
            justSaved
              ? 'bg-white text-emerald-700'
              : isBtnValid
              ? 'bg-neutral-900 hover:bg-black text-white'
              : 'bg-white/20 text-white/40 cursor-not-allowed'
          }`}
        >
          {justSaved ? (
            <>
              <Check className="w-3.5 h-3.5 stroke-[3]" />
              <span>{isAr ? 'تم!' : 'OK !'}</span>
            </>
          ) : (
            <>
              <span>{t.quickEntrySave}</span>
              <CornerDownLeft className="w-3 h-3 opacity-60" />
            </>
          )}
        </button>

        {collapsible && (
          <button
            type="button"
            onClick={() => setIsExpanded(false)}
            aria-expanded={true}
            title={isAr ? 'إخفاء مصروف لحظي' : 'Réduire'}
            aria-label={isAr ? 'إخفاء مصروف لحظي' : 'Réduire'}
            className="h-9 px-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold inline-flex items-center gap-1 transition-colors cursor-pointer shrink-0 ms-auto"
          >
            <span className="hidden sm:inline">{isAr ? 'إخفاء' : 'Masquer'}</span>
            <ChevronUp className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Primary Envelope Selection + Secondary Options Row */}
      {showCustomOptions && (
        <div className="pt-2 border-t border-white/15 flex flex-wrap items-center gap-2 text-xs">
          {/* Primary Envelope Selector */}
          <select
            value={envelopeChoice}
            onChange={(e) => setEnvelopeChoice(e.target.value)}
            aria-label={isAr ? 'اختر الظرف' : 'Enveloppe'}
            className="h-8 px-2.5 text-[11px] font-bold bg-black/25 text-white border border-white/25 rounded-lg outline-none max-w-[230px] cursor-pointer"
          >
            <option value="auto" className="text-neutral-900 bg-white">
              ✨ {isAr ? 'ربط تلقائي ذكي:' : 'Auto :'}{' '}
              {smartSuggestedEnvelope ? smartSuggestedEnvelope.name : isAr ? 'الأنسب' : 'Optimal'}
            </option>
            {items.map((it) => {
              const rem = it.allocatedAmount - calculateItemSpent(it.id, currentBudget.expenses || []);
              return (
                <option key={it.id} value={it.id} className="text-neutral-900 bg-white">
                  ✉️ {it.name} ({formatMAD(rem, lang)})
                </option>
              );
            })}
            <option value="__free__" className="text-neutral-900 bg-white">
              🔓 {isAr ? 'صرف حر (بدون ظرف - ثانوي)' : 'Dépense libre (secondaire)'}
            </option>
          </select>

          {/* Secondary Account Switcher */}
          <div className="flex items-center gap-1 bg-black/20 p-1 rounded-xl shrink-0">
            {PAYMENT_ACCOUNT_ORDER.map((src) => {
              const meta = PAYMENT_ACCOUNT_META[src];
              const active = paymentSource === src;
              return (
                <button
                  key={src}
                  type="button"
                  onClick={() => setPaymentSource(src)}
                  className={`px-2 py-0.5 rounded-lg text-[10.5px] font-bold transition-colors cursor-pointer flex items-center gap-1 ${
                    active ? 'bg-white text-slate-900 shadow-2xs' : 'text-white/85 hover:bg-white/10'
                  }`}
                >
                  <span className={`w-1.5 h-1.5 rounded-full ${meta.dotClass}`} />
                  <span>{src === 'especes' ? (isAr ? 'نقدي' : 'Cash') : src === 'cih' ? 'CIH' : 'Attijari'}</span>
                </button>
              );
            })}
          </div>

          {/* Secondary Nature */}
          <select
            value={selectedNature}
            onChange={(e) => setSelectedNature(e.target.value as ExpenseNatureCategory | 'auto')}
            aria-label={isAr ? 'التصنيف الثانوي' : 'Catégorie'}
            className="h-8 px-2.5 text-[11px] font-bold bg-black/25 text-white border border-white/25 rounded-lg outline-none max-w-[160px] cursor-pointer"
          >
            <option value="auto" className="text-neutral-900 bg-white">
              {isAr ? '✨ تصنيف تلقائي' : '✨ Auto'}
            </option>
            {OPEN_EXPENSE_NATURE_ORDER.map((k) => {
              const m = OPEN_EXPENSE_NATURES[k];
              return (
                <option key={k} value={k} className="text-neutral-900 bg-white">
                  {m.emoji} {isAr ? m.shortAr : m.shortFr}
                </option>
              );
            })}
          </select>
        </div>
      )}
    </div>
  );
};
