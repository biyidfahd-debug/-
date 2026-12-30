import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  CheckCircle2,
  Wallet,
} from 'lucide-react';
import { FinancialGoal, MonthBudget } from '../types/budget';
import { formatMAD, calculateTotalSpent, calculateItemSpent } from '../utils/budgetUtils';
import { Language } from '../i18n/translations';
import { playSuccessSound, playTapSound } from '../services/audioService';

interface TransferSurplusModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentBudget: MonthBudget;
  goals: FinancialGoal[];
  onTransferToGoal: (goalId: string, amount: number, note: string) => void;
  onTransferBetweenEnvelopes?: (
    sourceItemId: string,
    targetItemId: string,
    amount: number,
    reason: string
  ) => void;
  lang: Language;
  initialSourceItemId?: string;
  initialTargetItemId?: string;
  initialTab?: 'to_goal' | 'between_envelopes';
}

export const TransferSurplusModal: React.FC<TransferSurplusModalProps> = ({
  isOpen,
  onClose,
  currentBudget,
  goals,
  onTransferToGoal,
  onTransferBetweenEnvelopes,
  lang,
  initialSourceItemId,
  initialTargetItemId,
  initialTab = 'to_goal',
}) => {
  const totalSpent = calculateTotalSpent(currentBudget.expenses);
  const soldeRestant = Math.max(0, currentBudget.salary - totalSpent);

  const [activeTab, setActiveTab] = useState<'to_goal' | 'between_envelopes'>(initialTab);

  const pickBestDonorForTarget = (targetId: string): string => {
    const candidates = currentBudget.items
      .filter((i) => i.id !== targetId && i.allocatedAmount > 0)
      .map((i) => {
        const spent = calculateItemSpent(i.id, currentBudget.expenses);
        const rem = Math.max(0, i.allocatedAmount - spent);
        return { item: i, rem };
      })
      .sort((a, b) => {
        // Prefer non-fixed, unpaid envelopes with highest remaining balance
        const aScore = (a.item.expenseType !== 'fixed' && !a.item.isPaid ? 1 : 0) * 1_000_000 + a.rem;
        const bScore = (b.item.expenseType !== 'fixed' && !b.item.isPaid ? 1 : 0) * 1_000_000 + b.rem;
        return bScore - aScore;
      });
    return candidates[0]?.item.id || currentBudget.items.find((i) => i.id !== targetId)?.id || targetId;
  };

  // Mode 1: To Goal
  const [selectedGoalId, setSelectedGoalId] = useState<string>(() => {
    return goals.length > 0 ? goals[0].id : '';
  });
  const [transferAmount, setTransferAmount] = useState<string>('');
  const [customNote, setCustomNote] = useState<string>('');

  // Mode 2: Between Envelopes
  const [sourceItemId, setSourceItemId] = useState<string>(() => {
    if (initialSourceItemId && currentBudget.items.some((i) => i.id === initialSourceItemId)) {
      return initialSourceItemId;
    }
    if (initialTargetItemId && currentBudget.items.some((i) => i.id === initialTargetItemId)) {
      return pickBestDonorForTarget(initialTargetItemId);
    }
    return currentBudget.items.length > 0 ? currentBudget.items[0].id : '';
  });
  const [targetItemId, setTargetItemId] = useState<string>(() => {
    if (initialTargetItemId && currentBudget.items.some((i) => i.id === initialTargetItemId)) {
      return initialTargetItemId;
    }
    const remaining = currentBudget.items.filter((i) => i.id !== (initialSourceItemId || currentBudget.items[0]?.id));
    return remaining.length > 0 ? remaining[0].id : (currentBudget.items[0]?.id || '');
  });
  const [envelopeAmount, setEnvelopeAmount] = useState<string>('');
  const [envelopeReason, setEnvelopeReason] = useState<string>('');

  const [isSuccess, setIsSuccess] = useState<boolean>(false);

  const wasOpenRef = useRef(false);
  const closeTimerRef = useRef<number | null>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
      setActiveTab(initialTab);
      setSelectedGoalId(goals.length > 0 ? goals[0].id : '');
      setTransferAmount('');
      setCustomNote('');

      const hasValidTarget =
        initialTargetItemId && currentBudget.items.some((i) => i.id === initialTargetItemId);
      const hasValidSource =
        initialSourceItemId && currentBudget.items.some((i) => i.id === initialSourceItemId);

      if (hasValidTarget && !hasValidSource) {
        const nextTarget = initialTargetItemId!;
        const bestDonor = pickBestDonorForTarget(nextTarget);
        setSourceItemId(bestDonor);
        setTargetItemId(nextTarget);
      } else {
        const nextSource = hasValidSource
          ? initialSourceItemId!
          : currentBudget.items[0]?.id || '';
        const nextTarget = hasValidTarget && initialTargetItemId !== nextSource
          ? initialTargetItemId!
          : currentBudget.items.find((i) => i.id !== nextSource)?.id || nextSource;
        setSourceItemId(nextSource);
        setTargetItemId(nextTarget);
      }
      setEnvelopeAmount('');
      setEnvelopeReason('');
      setIsSuccess(false);
    } else if (!isOpen && wasOpenRef.current && closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    wasOpenRef.current = isOpen;
  }, [isOpen, initialTab, initialSourceItemId, initialTargetItemId, currentBudget.items, goals]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
    };
  }, []);

  // Selected envelopes info
  const sourceItem = currentBudget.items.find((i) => i.id === sourceItemId);
  const targetItem = currentBudget.items.find((i) => i.id === targetItemId);

  const sourceSpent = sourceItem ? calculateItemSpent(sourceItem.id, currentBudget.expenses) : 0;
  const sourceRemaining = sourceItem ? Math.max(0, sourceItem.allocatedAmount - sourceSpent) : 0;

  const handleQuickPercent = (pct: number) => {
    const val = Math.round((soldeRestant * pct) / 100);
    setTransferAmount(val > 0 ? val.toString() : '');
  };

  const handleQuickSourcePercent = (pct: number) => {
    const val = Math.round((sourceRemaining * pct) / 100);
    setEnvelopeAmount(val > 0 ? val.toString() : '');
  };

  const handleSubmitGoal = (e: React.FormEvent) => {
    e.preventDefault();
    if (isSuccess) return;
    const amt = parseFloat(transferAmount.trim().replace(/,/g, '.'));
    if (!selectedGoalId || !Number.isFinite(amt) || amt <= 0) return;

    playSuccessSound();
    const note = customNote.trim() || (lang === 'ar' ? 'تحويل الفائض والشياطة' : 'Transfert du surplus');
    onTransferToGoal(selectedGoalId, amt, note);

    setIsSuccess(true);
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
    }
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      setIsSuccess(false);
      onCloseRef.current();
    }, 900);
  };

  const handleSubmitEnvelope = (e: React.FormEvent) => {
    e.preventDefault();
    if (isSuccess) return;
    const amt = parseFloat(envelopeAmount.trim().replace(/,/g, '.'));
    if (!sourceItemId || !targetItemId || sourceItemId === targetItemId || !Number.isFinite(amt) || amt <= 0) return;

    if (onTransferBetweenEnvelopes) {
      playSuccessSound();
      onTransferBetweenEnvelopes(
        sourceItemId,
        targetItemId,
        amt,
        envelopeReason.trim() || (lang === 'ar' ? 'تحويل مباشر بين الأظرفة' : 'Virement entre enveloppes')
      );

      setIsSuccess(true);
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
      closeTimerRef.current = window.setTimeout(() => {
        closeTimerRef.current = null;
        setIsSuccess(false);
        onCloseRef.current();
      }, 900);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs">
      <div className="relative w-full max-w-lg bg-white dark:bg-neutral-900 rounded-3xl shadow-2xl border border-neutral-200 dark:border-neutral-800 overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="p-5 sm:p-6 bg-gradient-to-r from-emerald-800 via-teal-800 to-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-amber-400/20 border border-amber-400/30 text-amber-300 flex items-center justify-center text-xl shadow-inner shrink-0">
              {activeTab === 'to_goal' ? '🎯' : '🔄'}
            </div>
            <div>
              <h2 className="text-lg font-bold text-white flex items-center gap-2">
                <span>
                  {activeTab === 'to_goal'
                    ? (lang === 'ar' ? 'تحويل الفائض إلى الأهداف المالية' : 'Transférer vers un Objectif')
                    : (lang === 'ar' ? 'تحويل الميزانية بين الأظرفة' : 'Transfert entre enveloppes')}
                </span>
              </h2>
              <p className="text-xs text-emerald-200/90 mt-0.5">
                {lang === 'ar'
                  ? 'إعادة توزيع ذكية دون المساس بدقة المصاريف'
                  : 'Réallocation intelligente sans distorsion comptable'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-white/70 hover:text-white rounded-xl hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab switchers */}
        <div className="flex border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950 px-5 pt-3 gap-2">
          <button
            type="button"
            onClick={() => {
              playTapSound();
              setActiveTab('to_goal');
            }}
            className={`pb-3 px-3 text-xs font-bold border-b-2 transition-all flex items-center gap-1.5 ${
              activeTab === 'to_goal'
                ? 'border-emerald-600 text-emerald-600 dark:text-emerald-400'
                : 'border-transparent text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200'
            }`}
          >
            <span>🎯 {lang === 'ar' ? 'إلى هدف مالي' : 'Vers objectif'}</span>
          </button>

          {onTransferBetweenEnvelopes && (
            <button
              type="button"
              onClick={() => {
                playTapSound();
                setActiveTab('between_envelopes');
              }}
              className={`pb-3 px-3 text-xs font-bold border-b-2 transition-all flex items-center gap-1.5 ${
                activeTab === 'between_envelopes'
                  ? 'border-emerald-600 text-emerald-600 dark:text-emerald-400'
                  : 'border-transparent text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200'
              }`}
            >
              <span>🔄 {lang === 'ar' ? 'بين الأظرفة مباشرة' : 'Entre enveloppes'}</span>
            </button>
          )}
        </div>

        {/* Tab 1: To Goal */}
        {activeTab === 'to_goal' && (
          <form onSubmit={handleSubmitGoal} className="p-5 sm:p-6 space-y-4">
            {/* Solde Indicator Banner */}
            <div className="bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 rounded-2xl p-4 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Wallet className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                <div>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400 font-medium">
                    {lang === 'ar' ? 'الفائض والرصيد المتبقي المتاح:' : 'Surplus & Solde disponible :'}
                  </p>
                  <p className="text-lg sm:text-xl font-black font-mono text-emerald-700 dark:text-emerald-300">
                    {formatMAD(soldeRestant, lang)}
                  </p>
                </div>
              </div>
              <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-300">
                {lang === 'ar' ? 'شياطة حقيقية 💰' : 'Épargne Réelle 💰'}
              </span>
            </div>

            {/* Goal Selector */}
            <div>
              <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-2">
                {lang === 'ar' ? 'اختر الهدف المالي المستهدف:' : 'Choisir l’objectif cible :'}
              </label>
              {goals.length === 0 ? (
                <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 text-xs">
                  {lang === 'ar' ? 'لا يوجد أهداف حالياً. يرجى إنشاء هدف أولاً من تبويب الصناديق.' : 'Aucun objectif créé.'}
                </div>
              ) : (
                <div className="max-h-44 overflow-y-auto pe-1">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {goals.map((g) => {
                      const isSelected = g.id === selectedGoalId;
                      const progress = g.targetAmount > 0 ? Math.round((g.currentAmount / g.targetAmount) * 100) : 0;
                      return (
                        <div
                          key={g.id}
                          onClick={() => setSelectedGoalId(g.id)}
                          className={`p-3 rounded-2xl border transition-all cursor-pointer flex flex-col justify-between ${
                            isSelected
                              ? 'border-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/50 shadow-xs ring-1 ring-emerald-500'
                              : 'border-neutral-200 dark:border-neutral-700 hover:border-neutral-300 dark:hover:border-neutral-600 bg-white dark:bg-neutral-800'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-xs font-bold text-neutral-900 dark:text-white line-clamp-1">
                              {g.title}
                            </span>
                            {isSelected && <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />}
                          </div>
                          <div className="mt-2 flex items-center justify-between text-[11px] text-neutral-500 dark:text-neutral-400">
                            <span className="font-mono">{formatMAD(g.currentAmount, lang)}</span>
                            <span className="font-bold text-emerald-600 dark:text-emerald-400">{progress}%</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Amount Input & Quick Shortcuts */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-bold text-neutral-700 dark:text-neutral-300">
                  {lang === 'ar' ? 'المبلغ المراد تحويله (د.م):' : 'Montant à transférer (MAD) :'}
                </label>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleQuickPercent(25)}
                    className="px-2 py-0.5 text-[10px] rounded bg-neutral-100 hover:bg-neutral-200 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 font-bold"
                  >
                    25%
                  </button>
                  <button
                    type="button"
                    onClick={() => handleQuickPercent(50)}
                    className="px-2 py-0.5 text-[10px] rounded bg-neutral-100 hover:bg-neutral-200 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 font-bold"
                  >
                    50%
                  </button>
                  <button
                    type="button"
                    onClick={() => handleQuickPercent(100)}
                    className="px-2 py-0.5 text-[10px] rounded bg-emerald-100 hover:bg-emerald-200 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-300 font-bold"
                  >
                    100%
                  </button>
                </div>
              </div>

              <input
                type="number"
                step="any"
                min="1"
                required
                value={transferAmount}
                onChange={(e) => setTransferAmount(e.target.value)}
                placeholder="Ex: 500"
                className="w-full px-4 py-2.5 bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl text-base font-mono font-bold text-neutral-900 dark:text-white focus:outline-emerald-500"
              />
            </div>

            {/* Note */}
            <div>
              <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                {lang === 'ar' ? 'ملاحظة (اختياري):' : 'Note (facultatif) :'}
              </label>
              <input
                type="text"
                value={customNote}
                onChange={(e) => setCustomNote(e.target.value)}
                placeholder={lang === 'ar' ? 'شياطة الأسبوع الأول، فائض مصاريف...' : 'Surplus courses, prime...'}
                className="w-full px-4 py-2 bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl text-xs text-neutral-900 dark:text-white focus:outline-emerald-500"
              />
            </div>

            {isSuccess && (
              <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 rounded-xl text-xs font-bold flex items-center gap-2 animate-in fade-in">
                <CheckCircle2 className="w-4 h-4" />
                <span>{lang === 'ar' ? 'تم تحويل الفائض بنجاح إلى الهدف!' : 'Surplus transféré avec succès !'}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl text-xs font-bold text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800"
              >
                {lang === 'ar' ? 'إلغاء' : 'Annuler'}
              </button>
              <button
                type="submit"
                disabled={goals.length === 0}
                className="px-6 py-2.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-md flex items-center gap-1.5 active:scale-95 disabled:opacity-50"
              >
                <span>{lang === 'ar' ? 'تأكيد التحويل 🎯' : 'Confirmer'}</span>
              </button>
            </div>
          </form>
        )}

        {/* Tab 2: Between Envelopes */}
        {activeTab === 'between_envelopes' && (
          <form onSubmit={handleSubmitEnvelope} className="p-5 sm:p-6 space-y-4">
            <div className="p-3.5 bg-neutral-50 dark:bg-neutral-800/60 rounded-2xl border border-neutral-200/80 dark:border-neutral-700/80 text-xs text-neutral-600 dark:text-neutral-300">
              💡 {lang === 'ar'
                ? 'تحويل الميزانية يغير المبالغ المخصصة للظرفين دون تسجيل مصروف وهمي، مما يحافظ على نظافة الحسابات.'
                : 'Ce transfert modifie les allocations sans enregistrer de fausse dépense.'}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Source Envelope */}
              <div>
                <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                  {lang === 'ar' ? 'من الظرف (المصدر):' : 'Depuis l’enveloppe :'}
                </label>
                <select
                  value={sourceItemId}
                  onChange={(e) => setSourceItemId(e.target.value)}
                  className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl text-xs font-bold text-neutral-900 dark:text-white"
                >
                  {currentBudget.items.map((it) => (
                    <option key={it.id} value={it.id}>
                      {it.name} ({formatMAD(it.allocatedAmount, lang)})
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-emerald-600 dark:text-emerald-400 mt-1 font-mono">
                  {lang === 'ar' ? 'المتبقي المتاح:' : 'Disponible :'} {formatMAD(sourceRemaining, lang)}
                </p>
              </div>

              {/* Target Envelope */}
              <div>
                <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                  {lang === 'ar' ? 'إلى الظرف (المستقبل):' : 'Vers l’enveloppe :'}
                </label>
                <select
                  value={targetItemId}
                  onChange={(e) => setTargetItemId(e.target.value)}
                  className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl text-xs font-bold text-neutral-900 dark:text-white"
                >
                  {currentBudget.items.filter((it) => it.id !== sourceItemId).map((it) => (
                    <option key={it.id} value={it.id}>
                      {it.name} ({formatMAD(it.allocatedAmount, lang)})
                    </option>
                  ))}
                </select>
                {targetItem && (
                  <p className="text-[11px] text-neutral-500 mt-1 font-mono">
                    {lang === 'ar' ? 'المخصص الحالي:' : 'Actuel :'} {formatMAD(targetItem.allocatedAmount, lang)}
                  </p>
                )}
              </div>
            </div>

            {/* Amount */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-bold text-neutral-700 dark:text-neutral-300">
                  {lang === 'ar' ? 'المبلغ المراد تحويله (د.م):' : 'Montant à déplacer (MAD) :'}
                </label>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleQuickSourcePercent(50)}
                    className="px-2 py-0.5 text-[10px] rounded bg-neutral-100 hover:bg-neutral-200 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 font-bold"
                  >
                    50%
                  </button>
                  <button
                    type="button"
                    onClick={() => handleQuickSourcePercent(100)}
                    className="px-2 py-0.5 text-[10px] rounded bg-emerald-100 hover:bg-emerald-200 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-300 font-bold"
                  >
                    100%
                  </button>
                </div>
              </div>

              <input
                type="number"
                step="any"
                min="1"
                required
                value={envelopeAmount}
                onChange={(e) => setEnvelopeAmount(e.target.value)}
                placeholder="Ex: 200"
                className="w-full px-4 py-2.5 bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl text-base font-mono font-bold text-neutral-900 dark:text-white focus:outline-emerald-500"
              />
            </div>

            {/* Reason */}
            <div>
              <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                {lang === 'ar' ? 'سبب التحويل (اختياري):' : 'Motif du transfert :'}
              </label>
              <input
                type="text"
                value={envelopeReason}
                onChange={(e) => setEnvelopeReason(e.target.value)}
                placeholder={lang === 'ar' ? 'دعم ميزانية الخضار، تخفيف كماليات...' : 'Renfort budget, rééquilibrage...'}
                className="w-full px-4 py-2 bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl text-xs text-neutral-900 dark:text-white focus:outline-emerald-500"
              />
            </div>

            {isSuccess && (
              <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 rounded-xl text-xs font-bold flex items-center gap-2 animate-in fade-in">
                <CheckCircle2 className="w-4 h-4" />
                <span>{lang === 'ar' ? 'تم تحويل الميزانية بين الظرفين بنجاح!' : 'Enveloppes rééquilibrées avec succès !'}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl text-xs font-bold text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800"
              >
                {lang === 'ar' ? 'إلغاء' : 'Annuler'}
              </button>
              <button
                type="submit"
                className="px-6 py-2.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-md flex items-center gap-1.5 active:scale-95"
              >
                <span>{lang === 'ar' ? 'تأكيد تحويل الميزانية 🔄' : 'Confirmer le virement'}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
