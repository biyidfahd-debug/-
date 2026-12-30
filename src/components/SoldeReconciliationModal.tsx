import React, { useState, useMemo, useEffect } from 'react';
import {
  X,
  Scale,
  Wallet,
  Sparkles,
  Check,
  CheckCircle2,
  History,
  Trash2,
  Layers,
  ArrowRight,
  TrendingDown,
  TrendingUp,
  Coins,
  Shield,
  ShieldCheck,
  PiggyBank,
  Banknote,
  Landmark,
  ArrowRightLeft,
  Wand2,
  AlertCircle,
} from 'lucide-react';
import {
  MonthBudget,
  PaymentAccountSource,
  SoldeAdjustmentLog,
} from '../types/budget';
import { Language, TRANSLATIONS } from '../i18n/translations';
import {
  formatMAD,
  getSoldeBreakdown,
  getPaymentSourceLabel,
  PAYMENT_ACCOUNT_META,
  PAYMENT_ACCOUNT_ORDER,
  getBudgetRemainingBalance,
} from '../utils/budgetUtils';
import { playTapSound } from '../services/audioService';

export type SmartReconciliationStrategy =
  | 'dedicated'
  | 'variable_only'
  | 'buffer_first';

export interface SoldeReconciliationApplyParams {
  mode: 'manual' | 'auto_smart';
  accountScope: 'all' | PaymentAccountSource;
  actionType: 'expense_adjustment' | 'account_transfer';
  paymentSource: PaymentAccountSource;
  counterpartAccount?: PaymentAccountSource;
  realCash: number;
  differenceMAD: number; // expectedBalance - realCash (+ = deficit, - = surplus)
  date?: string;
  time?: string;
  targetItemId?: string;
  description?: string;
  note?: string;
  createDedicatedEnvelope?: boolean;
  distribution?: { itemId: string; amount: number }[];
}

export interface SoldeReconciliationModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentBudget: MonthBudget;
  onApplyReconciliation: (params: SoldeReconciliationApplyParams) => void;
  reconciliationLogs: SoldeAdjustmentLog[];
  onDeleteLog?: (logId: string) => void;
  lang: Language;
}

function distributeAmountProportionally(
  items: { id: string; name: string; weight: number }[],
  totalAmount: number
): { itemId: string; name: string; amount: number }[] {
  if (items.length === 0 || totalAmount <= 0) return [];
  if (items.length === 1) {
    return [
      {
        itemId: items[0].id,
        name: items[0].name,
        amount: Number(totalAmount.toFixed(2)),
      },
    ];
  }

  const positiveWeights = items.map((it) => Math.max(0, it.weight));
  const weightSum = positiveWeights.reduce((s, w) => s + w, 0);

  let remaining = Number(totalAmount.toFixed(2));
  return items.map((item, idx) => {
    if (idx === items.length - 1) {
      return {
        itemId: item.id,
        name: item.name,
        amount: Math.max(0, Number(remaining.toFixed(2))),
      };
    }
    const ratio = weightSum > 0 ? positiveWeights[idx] / weightSum : 1 / items.length;
    const rawShare = Number((totalAmount * ratio).toFixed(2));
    const clampedShare = Math.min(remaining, Math.max(0, rawShare));
    remaining = Number((remaining - clampedShare).toFixed(2));
    return {
      itemId: item.id,
      name: item.name,
      amount: clampedShare,
    };
  });
}

export const SoldeReconciliationModal: React.FC<SoldeReconciliationModalProps> = ({
  isOpen,
  onClose,
  currentBudget,
  onApplyReconciliation,
  reconciliationLogs,
  onDeleteLog,
  lang,
}) => {
  const t = TRANSLATIONS[lang];

  const getTodayDateString = () => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  };

  const getCurrentTimeString = () => {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    return `${hh}:${mm}`;
  };

  const appSolde = useMemo(
    () => getBudgetRemainingBalance(currentBudget),
    [currentBudget]
  );
  const soldeBreakdown = useMemo(
    () => getSoldeBreakdown(currentBudget, appSolde),
    [currentBudget, appSolde]
  );

  // Top view: 'reconcile' | 'history'
  const [viewMode, setViewMode] = useState<'reconcile' | 'history'>('reconcile');

  // Step 1: Account scope being reconciled (default 'especes' = pocket cash!)
  const [accountScope, setAccountScope] = useState<'all' | PaymentAccountSource>('especes');
  const expectedBalance = useMemo(() => {
    if (accountScope === 'all') return appSolde;
    return Number((soldeBreakdown[accountScope] || 0).toFixed(2));
  }, [accountScope, appSolde, soldeBreakdown]);

  const [realCashInput, setRealCashInput] = useState<string>(() =>
    Math.max(0, expectedBalance).toFixed(2)
  );

  // Step 2: What caused the gap?
  // 'expense_adjustment' = assign charges/refunds to envelopes
  // 'account_transfer' = unlogged ATM withdrawal / transfer between accounts
  const [actionType, setActionType] = useState<'expense_adjustment' | 'account_transfer'>('expense_adjustment');
  const [impactedAccountWhenAll, setImpactedAccountWhenAll] = useState<PaymentAccountSource>('especes');
  const [counterpartAccount, setCounterpartAccount] = useState<PaymentAccountSource>('cih');

  // Step 3: Affectation des charges mode: 'auto' | 'selected'
  const [affectationMode, setAffectationMode] = useState<'auto' | 'selected'>('auto');
  const [smartStrategy, setSmartStrategy] = useState<SmartReconciliationStrategy>('variable_only');

  // Selected envelopes affectation (Manual or Auto split among chosen envelopes)
  const [selectedSplitMode, setSelectedSplitMode] = useState<'auto_on_selected' | 'manual_amounts'>('auto_on_selected');
  const [selectedEnvelopeIds, setSelectedEnvelopeIds] = useState<string[]>([]);
  const [manualAmountsMap, setManualAmountsMap] = useState<Record<string, string>>({});

  // Description, Note, Date & Time
  const [description, setDescription] = useState<string>('');
  const [note, setNote] = useState<string>('');
  const [date, setDate] = useState<string>(getTodayDateString());
  const [time, setTime] = useState<string>(getCurrentTimeString());
  const [showOptionalDetails, setShowOptionalDetails] = useState<boolean>(false);
  const [appliedSuccess, setAppliedSuccess] = useState<boolean>(false);

  const closeTimerRef = React.useRef<number | null>(null);
  const onCloseRef = React.useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  // Reset modal state on open
  useEffect(() => {
    if (isOpen) {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
      const initialScope: 'all' | PaymentAccountSource = 'especes';
      const initialExpected = Number((soldeBreakdown[initialScope] || 0).toFixed(2));
      setViewMode('reconcile');
      setAccountScope(initialScope);
      setRealCashInput(initialExpected.toFixed(2));
      setActionType('expense_adjustment');
      setImpactedAccountWhenAll('especes');
      setCounterpartAccount('cih');
      setAffectationMode('auto');
      setSmartStrategy('variable_only');
      setSelectedSplitMode('auto_on_selected');
      const defaultSelected = currentBudget.items
        .filter((it) => it.isWeeklyFood || (it.expenseType === 'variable' && it.allocatedAmount > 0))
        .slice(0, 2)
        .map((it) => it.id);
      setSelectedEnvelopeIds(
        defaultSelected.length > 0
          ? defaultSelected
          : currentBudget.items[0]
          ? [currentBudget.items[0].id]
          : []
      );
      setManualAmountsMap({});
      setDescription('');
      setNote('');
      setDate(getTodayDateString());
      setTime(getCurrentTimeString());
      setShowOptionalDetails(false);
      setAppliedSuccess(false);
    } else if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
    };
  }, []);

  // Keep Escape shortcut functional
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen]);

  const handleSelectScope = (nextScope: 'all' | PaymentAccountSource) => {
    playTapSound();
    setAccountScope(nextScope);
    const nextExpected =
      nextScope === 'all' ? appSolde : Number((soldeBreakdown[nextScope] || 0).toFixed(2));
    setRealCashInput(nextExpected.toFixed(2));
    if (nextScope === 'all') {
      setActionType('expense_adjustment');
    } else {
      const firstOther = PAYMENT_ACCOUNT_ORDER.find((acc) => acc !== nextScope) || 'cih';
      setCounterpartAccount(firstOther);
    }
  };

  const parsedInput = parseFloat(realCashInput.trim().replace(/,/g, '.'));
  const realCash = Number.isFinite(parsedInput) ? parsedInput : 0;
  // + = app expected MORE than real (missing expenses / money went out)
  // - = real has MORE than app expected (cash surplus / refund / ATM withdrawal)
  const differenceMAD = Number((expectedBalance - realCash).toFixed(2));
  const absDiff = Number(Math.abs(differenceMAD).toFixed(2));
  const isExactMatch = absDiff < 0.05;
  const isDeficit = differenceMAD > 0.05;
  const isSurplus = differenceMAD < -0.05;

  // Envelope spent map for displaying remaining in selection list
  const spentByItemId = useMemo(() => {
    const map: Record<string, number> = {};
    currentBudget.expenses.forEach((e) => {
      map[e.itemId] = (map[e.itemId] || 0) + (e.amount || 0);
    });
    return map;
  }, [currentBudget.expenses]);

  const variableEnvelopes = useMemo(() => {
    return currentBudget.items.filter(
      (it) =>
        it.expenseType !== 'fixed' &&
        !it.name.includes('كراء') &&
        !it.name.includes('دين') &&
        !it.name.includes('فاتورة') &&
        !it.name.includes('قرض') &&
        it.category !== 'debts_savings'
    );
  }, [currentBudget.items]);

  const bufferEnvelope = useMemo(() => {
    return (
      currentBudget.items.find(
        (it) =>
          it.name.includes('شياطة') ||
          it.name.includes('احتياط') ||
          it.name.includes('طوارئ') ||
          it.name.includes('ادخار') ||
          it.category === 'debts_savings'
      ) || null
    );
  }, [currentBudget.items]);

  // Auto Strategy 2 breakdown: variable envelopes proportionally
  const variableAutoBreakdown = useMemo(() => {
    const pool = variableEnvelopes.length > 0 ? variableEnvelopes : currentBudget.items;
    const weighted = pool.slice(0, 4).map((it) => {
      const spent = spentByItemId[it.id] || 0;
      const remaining = Math.max(0, it.allocatedAmount - spent);
      return {
        id: it.id,
        name: it.name,
        weight: remaining > 0 ? remaining : Math.max(1, it.allocatedAmount),
      };
    });
    return distributeAmountProportionally(weighted, absDiff);
  }, [variableEnvelopes, currentBudget.items, spentByItemId, absDiff]);

  // Auto Strategy 3 breakdown: buffer first
  const bufferAutoBreakdown = useMemo(() => {
    const target = bufferEnvelope || variableEnvelopes[0] || currentBudget.items[0];
    if (!target) return [];
    return [{ itemId: target.id, name: target.name, amount: absDiff }];
  }, [bufferEnvelope, variableEnvelopes, currentBudget.items, absDiff]);

  // Selected Envelopes: Auto split breakdown across user-chosen envelopes
  const selectedEnvelopesObjects = useMemo(() => {
    const idSet = new Set(selectedEnvelopeIds);
    return currentBudget.items.filter((it) => idSet.has(it.id));
  }, [currentBudget.items, selectedEnvelopeIds]);

  const selectedAutoBreakdown = useMemo(() => {
    if (selectedEnvelopesObjects.length === 0) return [];
    const weighted = selectedEnvelopesObjects.map((it) => {
      const spent = spentByItemId[it.id] || 0;
      const remaining = Math.max(0, it.allocatedAmount - spent);
      return {
        id: it.id,
        name: it.name,
        weight: remaining > 0 ? remaining : it.allocatedAmount > 0 ? it.allocatedAmount : 1,
      };
    });
    return distributeAmountProportionally(weighted, absDiff);
  }, [selectedEnvelopesObjects, spentByItemId, absDiff]);

  // Selected Envelopes: Manual split amounts & validation
  const manualBreakdown = useMemo(() => {
    return selectedEnvelopesObjects.map((it) => {
      const raw = parseFloat((manualAmountsMap[it.id] ?? '').trim().replace(/,/g, '.'));
      const amount = Number.isFinite(raw) && raw > 0 ? Number(raw.toFixed(2)) : 0;
      return { itemId: it.id, name: it.name, amount };
    });
  }, [selectedEnvelopesObjects, manualAmountsMap]);

  const manualSum = useMemo(
    () => Number(manualBreakdown.reduce((s, r) => s + r.amount, 0).toFixed(2)),
    [manualBreakdown]
  );
  const manualDiffRemaining = Number((absDiff - manualSum).toFixed(2));
  const isManualBalanced =
    selectedEnvelopesObjects.length > 0 && Math.abs(manualDiffRemaining) < 0.05;

  if (!isOpen) return null;

  const handleQuickAdjust = (delta: number) => {
    playTapSound();
    const nextVal = Math.max(0, Number((realCash + delta).toFixed(2)));
    setRealCashInput(nextVal.toFixed(2));
  };

  const handleSetExact = () => {
    playTapSound();
    setRealCashInput(expectedBalance.toFixed(2));
  };

  const toggleEnvelopeSelection = (id: string) => {
    playTapSound();
    setSelectedEnvelopeIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleAutoFillManualAmounts = (mode: 'all_even' | 'remainder') => {
    playTapSound();
    if (selectedEnvelopesObjects.length === 0) return;

    if (mode === 'all_even') {
      const split = selectedAutoBreakdown;
      const nextMap: Record<string, string> = {};
      split.forEach((row) => {
        nextMap[row.itemId] = row.amount.toFixed(2);
      });
      setManualAmountsMap(nextMap);
      return;
    }

    // Fill remainder evenly across zero-amount selected envelopes (or add to last)
    if (manualDiffRemaining <= 0) return;
    const emptyTargets = selectedEnvelopesObjects.filter((it) => {
      const val = parseFloat((manualAmountsMap[it.id] || '0').trim().replace(/,/g, '.'));
      return !(Number.isFinite(val) && val > 0);
    });
    const targets = emptyTargets.length > 0 ? emptyTargets : [selectedEnvelopesObjects[selectedEnvelopesObjects.length - 1]];
    const added = distributeAmountProportionally(
      targets.map((it) => ({ id: it.id, name: it.name, weight: 1 })),
      manualDiffRemaining
    );
    setManualAmountsMap((prev) => {
      const next = { ...prev };
      added.forEach((row) => {
        const currentRaw = parseFloat((next[row.itemId] || '0').trim().replace(/,/g, '.'));
        const currentVal = Number.isFinite(currentRaw) ? currentRaw : 0;
        next[row.itemId] = (currentVal + row.amount).toFixed(2);
      });
      return next;
    });
  };

  const canConfirm = (() => {
    if (isExactMatch || appliedSuccess) return false;
    if (actionType === 'account_transfer') {
      return accountScope !== 'all' && counterpartAccount !== accountScope;
    }
    if (affectationMode === 'selected') {
      if (selectedEnvelopesObjects.length === 0) return false;
      if (selectedSplitMode === 'manual_amounts') return isManualBalanced;
    }
    return true;
  })();

  const handleConfirm = () => {
    if (!canConfirm) return;

    const effectivePaymentSource: PaymentAccountSource =
      accountScope !== 'all' ? accountScope : impactedAccountWhenAll;
    const scopeLabel =
      accountScope === 'all'
        ? lang === 'ar'
          ? 'إجمالي الرصيد'
          : 'Solde global'
        : getPaymentSourceLabel(accountScope, lang, true);

    if (actionType === 'account_transfer' && accountScope !== 'all') {
      const fromAcc = isDeficit ? accountScope : counterpartAccount;
      const toAcc = isDeficit ? counterpartAccount : accountScope;
      onApplyReconciliation({
        mode: 'auto_smart',
        accountScope,
        actionType: 'account_transfer',
        paymentSource: effectivePaymentSource,
        counterpartAccount,
        realCash,
        differenceMAD,
        date,
        time,
        description:
          description.trim() ||
          (lang === 'ar'
            ? `تحويل تسوية (${getPaymentSourceLabel(fromAcc, lang, true)} ← ${getPaymentSourceLabel(toAcc, lang, true)})`
            : `Virement de régularisation (${getPaymentSourceLabel(fromAcc, lang, true)} → ${getPaymentSourceLabel(toAcc, lang, true)})`),
        note: note.trim(),
      });
    } else if (affectationMode === 'auto') {
      if (smartStrategy === 'dedicated') {
        onApplyReconciliation({
          mode: 'auto_smart',
          accountScope,
          actionType: 'expense_adjustment',
          paymentSource: effectivePaymentSource,
          realCash,
          differenceMAD,
          date,
          time,
          createDedicatedEnvelope: true,
          description:
            description.trim() ||
            (lang === 'ar'
              ? `تسوية ${scopeLabel} · حساب التسوية`
              : `Régularisation ${scopeLabel} · Compte dédié`),
          note:
            note.trim() ||
            (lang === 'ar'
              ? `موازنة ${scopeLabel} من ${expectedBalance.toFixed(2)} إلى ${realCash.toFixed(2)} د.م دون مساس بالصالير`
              : `Ajustement ${scopeLabel} de ${expectedBalance.toFixed(2)} à ${realCash.toFixed(2)} MAD`),
        });
      } else if (smartStrategy === 'variable_only') {
        onApplyReconciliation({
          mode: 'auto_smart',
          accountScope,
          actionType: 'expense_adjustment',
          paymentSource: effectivePaymentSource,
          realCash,
          differenceMAD,
          date,
          time,
          distribution: variableAutoBreakdown.map((r) => ({ itemId: r.itemId, amount: r.amount })),
          description:
            description.trim() ||
            (lang === 'ar'
              ? `تسوية ${scopeLabel} · توزيع تلقائي على المتغيرات`
              : `Régularisation ${scopeLabel} · Variables auto`),
          note: note.trim(),
        });
      } else {
        onApplyReconciliation({
          mode: 'auto_smart',
          accountScope,
          actionType: 'expense_adjustment',
          paymentSource: effectivePaymentSource,
          realCash,
          differenceMAD,
          date,
          time,
          distribution: bufferAutoBreakdown.map((r) => ({ itemId: r.itemId, amount: r.amount })),
          description:
            description.trim() ||
            (lang === 'ar'
              ? `تسوية ${scopeLabel} · الاحتياط والطوارئ`
              : `Régularisation ${scopeLabel} · Réserve`),
          note: note.trim(),
        });
      }
    } else {
      // Selected Envelopes (Auto split on selected OR Manual custom amounts on selected)
      const chosenDist =
        selectedSplitMode === 'auto_on_selected' ? selectedAutoBreakdown : manualBreakdown;
      const nonZeroDist = chosenDist.filter((d) => d.amount > 0.005);

      onApplyReconciliation({
        mode: selectedSplitMode === 'auto_on_selected' ? 'auto_smart' : 'manual',
        accountScope,
        actionType: 'expense_adjustment',
        paymentSource: effectivePaymentSource,
        realCash,
        differenceMAD,
        date,
        time,
        targetItemId: nonZeroDist.length === 1 ? nonZeroDist[0].itemId : undefined,
        distribution: nonZeroDist.map((r) => ({ itemId: r.itemId, amount: r.amount })),
        description:
          description.trim() ||
          (lang === 'ar'
            ? `تسوية ${scopeLabel} (${nonZeroDist.length} أظرفة مختارة)`
            : `Régularisation ${scopeLabel} (${nonZeroDist.length} env.)`),
        note: note.trim(),
      });
    }

    setAppliedSuccess(true);
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
    }
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      onCloseRef.current();
    }, 900);
  };

  const getScopeIcon = (scope: 'all' | PaymentAccountSource) => {
    if (scope === 'especes') return <Banknote className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />;
    if (scope === 'cih') return <Landmark className="w-4 h-4 text-sky-600 dark:text-sky-400" />;
    if (scope === 'attijari') return <Landmark className="w-4 h-4 text-amber-600 dark:text-amber-400" />;
    return <Wallet className="w-4 h-4 text-teal-600 dark:text-teal-400" />;
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/60 backdrop-blur-xs animate-in fade-in duration-200"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="bg-white dark:bg-[#111827] rounded-t-3xl sm:rounded-3xl w-full max-w-2xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[93vh]"
        role="dialog"
        aria-modal="true"
        aria-labelledby="reconciliation-modal-title"
        dir={lang === 'ar' ? 'rtl' : 'ltr'}
      >
        {/* Clean Header */}
        <div className="px-5 py-4 bg-gradient-to-r from-teal-900 via-emerald-900 to-slate-900 text-white flex items-center justify-between gap-3 border-b border-emerald-500/20">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 flex items-center justify-center shrink-0">
              <Scale className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 id="reconciliation-modal-title" className="text-base sm:text-lg font-extrabold truncate">
                {lang === 'ar' ? 'تسوية الرصيد مع الواقع' : 'Régularisation du Solde'}
              </h2>
              <p className="text-[11px] text-emerald-100/80 truncate">
                {lang === 'ar'
                  ? 'مطابقة سريعة للجيب أو الحسابات البنكية · الصالير يبقى محمياً 100%'
                  : 'Synchronisez cash & banques · Salaire 100% protégé'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                playTapSound();
                setViewMode(viewMode === 'reconcile' ? 'history' : 'reconcile');
              }}
              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold text-white inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <History className="w-3.5 h-3.5" />
              <span>
                {viewMode === 'reconcile'
                  ? lang === 'ar'
                    ? `السجل (${reconciliationLogs.length})`
                    : `Historique (${reconciliationLogs.length})`
                  : lang === 'ar'
                  ? 'تسوية جديدة'
                  : 'Régulariser'}
              </span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="w-9 h-9 flex items-center justify-center text-slate-300 hover:text-white hover:bg-white/10 rounded-xl transition-colors cursor-pointer"
              aria-label={t.close}
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Success Toast */}
        {appliedSuccess && (
          <div className="bg-emerald-600 text-white px-5 py-3 flex items-center justify-center gap-2 font-bold text-xs sm:text-sm animate-in slide-in-from-top duration-200">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>
              {lang === 'ar'
                ? `تمت التسوية بنجاح! الرصيد الآن ${formatMAD(realCash, lang)} والصالير محفوظ بالكامل.`
                : `Solde régularisé à ${formatMAD(realCash, lang)} (salaire intact).`}
            </span>
          </div>
        )}

        {/* Body */}
        <div className="p-4 sm:p-5 space-y-4 overflow-y-auto flex-1">
          {viewMode === 'history' ? (
            <div className="space-y-3 animate-in fade-in duration-200">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span className="font-bold">
                  {lang === 'ar' ? 'سجل التسويات السابقة' : 'Historique des régularisations'}
                </span>
                <span className="font-mono tabular-nums">
                  {reconciliationLogs.length}
                </span>
              </div>

              {reconciliationLogs.length === 0 ? (
                <div className="p-8 text-center bg-slate-50 dark:bg-slate-800/40 rounded-2xl border border-slate-200 dark:border-slate-800">
                  <History className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                  <p className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                    {lang === 'ar'
                      ? 'لا توجد عمليات تسوية مسجلة بعد.'
                      : 'Aucune régularisation enregistrée pour l’instant.'}
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-96 overflow-y-auto">
                  {reconciliationLogs.map((log) => (
                    <div
                      key={log.id}
                      className="py-3 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-slate-900 dark:text-white truncate">
                            {log.envelopeName}
                          </span>
                          {log.accountScope && (
                            <span className="text-[10.5px] font-bold text-teal-700 dark:text-emerald-400">
                              ·{' '}
                              {log.accountScope === 'all'
                                ? lang === 'ar'
                                  ? 'الإجمالي'
                                  : 'Global'
                                : getPaymentSourceLabel(log.accountScope, lang, true)}
                            </span>
                          )}
                          <span className="text-[10.5px] text-slate-400 font-mono tabular-nums">
                            {log.date} · {log.time}
                          </span>
                        </div>
                        {log.note && (
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                            {log.note}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-2.5 shrink-0">
                        <div className="text-end font-mono tabular-nums">
                          <div
                            className={`font-bold ${
                              log.differenceMAD >= 0
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-sky-600 dark:text-sky-400'
                            }`}
                          >
                            {log.differenceMAD >= 0
                              ? `-${log.differenceMAD.toFixed(2)}`
                              : `+${Math.abs(log.differenceMAD).toFixed(2)}`}{' '}
                            MAD
                          </div>
                          <div className="text-[10px] text-slate-400">
                            {formatMAD(log.realCashSolde, lang)}
                          </div>
                        </div>

                        {onDeleteLog && (
                          <button
                            type="button"
                            onClick={() => onDeleteLog(log.id)}
                            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                            title={lang === 'ar' ? 'حذف من السجل' : 'Supprimer'}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <>
              {/* STEP 1: Scope Selector (Pocket Cash vs CIH vs Attijari vs Global) + Real Input */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-slate-800 dark:text-slate-200">
                    {lang === 'ar'
                      ? '1. اختر الحساب أو الجيب المراد تسويته'
                      : '1. Compte ou poche à régulariser'}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>
                      {lang === 'ar'
                        ? `الصالير (${formatMAD(currentBudget.salary, lang)}) ثابت`
                        : 'Salaire protégé'}
                    </span>
                  </span>
                </div>

                {/* 4 Clean Account Scope Buttons */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(['especes', 'cih', 'attijari', 'all'] as const).map((scopeKey) => {
                    const active = accountScope === scopeKey;
                    const bal =
                      scopeKey === 'all' ? appSolde : soldeBreakdown[scopeKey] || 0;
                    const label =
                      scopeKey === 'all'
                        ? lang === 'ar'
                          ? 'الرصيد الكلي'
                          : 'Total Global'
                        : lang === 'ar'
                        ? PAYMENT_ACCOUNT_META[scopeKey].shortAr
                        : PAYMENT_ACCOUNT_META[scopeKey].shortFr;

                    return (
                      <button
                        key={scopeKey}
                        type="button"
                        onClick={() => handleSelectScope(scopeKey)}
                        className={`p-2.5 rounded-2xl border text-start transition-all cursor-pointer min-h-[58px] ${
                          active
                            ? 'border-teal-600 bg-teal-50/70 dark:bg-teal-950/40 ring-2 ring-teal-500/20'
                            : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 hover:border-slate-300 dark:hover:border-slate-700'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-700 dark:text-slate-200 truncate">
                            {getScopeIcon(scopeKey)}
                            <span className="truncate">{label}</span>
                          </span>
                        </div>
                        <div className="text-xs font-black font-mono tabular-nums text-slate-900 dark:text-white mt-1 truncate">
                          {formatMAD(bal, lang)}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Side-by-Side Expected vs Real Input */}
                <div className="bg-slate-50 dark:bg-slate-900/70 rounded-2xl p-3.5 sm:p-4 border border-slate-200 dark:border-slate-800 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-stretch">
                    <div className="p-3 bg-white dark:bg-[#111827] rounded-xl border border-slate-200 dark:border-slate-800 flex flex-col justify-between">
                      <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        {lang === 'ar' ? 'المسجل في التطبيق الآن' : 'Solde théorique (App)'}
                      </span>
                      <div className="text-lg sm:text-xl font-black font-mono tabular-nums text-slate-900 dark:text-white mt-1">
                        {formatMAD(expectedBalance, lang)}
                      </div>
                      <span className="text-[10.5px] text-slate-400 mt-0.5">
                        {accountScope === 'all'
                          ? lang === 'ar'
                            ? `إجمالي الشهر (نقدي + أبناك)`
                            : 'Total Espèces + Banques'
                          : getPaymentSourceLabel(accountScope, lang)}
                      </span>
                    </div>

                    <div className="p-3 bg-white dark:bg-[#111827] rounded-xl border-2 border-teal-500/60 dark:border-emerald-500/50">
                      <label
                        htmlFor="real-cash-pocket-input"
                        className="flex items-center justify-between text-[11px] font-bold text-slate-700 dark:text-slate-200 mb-1"
                      >
                        <span className="flex items-center gap-1.5">
                          <Coins className="w-3.5 h-3.5 text-amber-500" />
                          <span>
                            {accountScope === 'especes'
                              ? lang === 'ar'
                                ? 'النقد الحقيقي بالجيب الآن*'
                                : 'Cash réel en poche*'
                              : lang === 'ar'
                              ? 'الرصيد الحقيقي الفعلي*'
                              : 'Solde réel constaté*'}
                          </span>
                        </span>
                      </label>

                      <div className="relative">
                        <input
                          id="real-cash-pocket-input"
                          type="number"
                          step="any"
                          value={realCashInput}
                          onChange={(e) => setRealCashInput(e.target.value)}
                          className="w-full text-lg sm:text-xl font-black font-mono tabular-nums px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-teal-500"
                          placeholder="0.00"
                          autoFocus
                        />
                        <span className="absolute left-3 rtl:left-auto rtl:right-3 top-1/2 -translate-y-1/2 text-[11px] font-bold text-slate-400 font-mono pointer-events-none">
                          MAD
                        </span>
                      </div>

                      <div className="flex items-center gap-1 mt-2 flex-wrap">
                        {[-100, -50, -20, 20, 50, 100].map((delta) => (
                          <button
                            key={delta}
                            type="button"
                            onClick={() => handleQuickAdjust(delta)}
                            className="px-2 py-0.5 text-[10.5px] font-mono tabular-nums font-bold rounded bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                          >
                            {delta > 0 ? `+${delta}` : delta}
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={handleSetExact}
                          className="px-2 py-0.5 text-[10.5px] rounded bg-emerald-100 hover:bg-emerald-200 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 font-bold transition-colors ms-auto cursor-pointer"
                        >
                          {lang === 'ar' ? 'تطابق' : 'Égaliser'}
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Difference Verdict */}
                  {isExactMatch ? (
                    <div className="flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-300 font-bold pt-1">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>
                        {lang === 'ar'
                          ? 'متطابق تماماً! لا يوجد أي فارق للتسوية.'
                          : 'Parfait ! Aucun écart à régulariser.'}
                      </span>
                    </div>
                  ) : isDeficit ? (
                    <div className="flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/40 p-3 rounded-xl border border-amber-200 dark:border-amber-800/50">
                      <TrendingDown className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      <div>
                        <span className="font-extrabold">
                          {lang === 'ar' ? 'فارق ناقص: ' : 'Écart manquant : '}
                        </span>
                        <span className="font-mono font-black text-rose-600 dark:text-rose-400 tabular-nums">
                          -{absDiff.toLocaleString('fr-FR')} {t.currency}
                        </span>
                        <p className="text-[11px] text-amber-800/80 dark:text-amber-300/80 mt-0.5">
                          {lang === 'ar'
                            ? 'المبلغ الواقعي أقل من المسجل — إما مصاريف غير مقيدة أو تحويل لحساب آخر.'
                            : 'Le solde réel est inférieur : dépenses non saisies ou transfert vers un autre compte.'}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-start gap-2.5 text-xs text-sky-900 dark:text-sky-200 bg-sky-50 dark:bg-sky-950/40 p-3 rounded-xl border border-sky-200 dark:border-sky-800/50">
                      <TrendingUp className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
                      <div>
                        <span className="font-extrabold">
                          {lang === 'ar' ? 'فائض حقيقي: ' : 'Excédent constaté : '}
                        </span>
                        <span className="font-mono font-black text-emerald-700 dark:text-emerald-400 tabular-nums">
                          +{absDiff.toLocaleString('fr-FR')} {t.currency}
                        </span>
                        <p className="text-[11px] text-sky-800/80 dark:text-sky-300/80 mt-0.5">
                          {lang === 'ar'
                            ? 'المبلغ الواقعي أكبر من المسجل — إما استرجاع/إلغاء مصروف أو سحب نقدي من البنك.'
                            : 'Le solde réel est supérieur : remboursement ou retrait/virement depuis un autre compte.'}
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* STEP 2 & STEP 3: Only shown when there is a difference */}
              {!isExactMatch && (
                <>
                  {/* STEP 2: Scenario / Origin of Difference */}
                  <div className="space-y-2.5">
                    <span className="block text-xs font-extrabold text-slate-800 dark:text-slate-200">
                      {lang === 'ar'
                        ? '2. طبيعة التسوية المطلوبة'
                        : '2. Nature de l’ajustement'}
                    </span>

                    <div className={`grid gap-2.5 ${accountScope !== 'all' ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'}`}>
                      <button
                        type="button"
                        onClick={() => {
                          playTapSound();
                          setActionType('expense_adjustment');
                        }}
                        className={`p-3 rounded-2xl border text-start transition-all cursor-pointer ${
                          actionType === 'expense_adjustment'
                            ? 'border-teal-600 bg-teal-50/70 dark:bg-teal-950/35 ring-2 ring-teal-500/20'
                            : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                            <Layers className="w-3.5 h-3.5 text-teal-600 dark:text-emerald-400" />
                            <span>
                              {isDeficit
                                ? lang === 'ar'
                                  ? 'مصاريف وتكاليف في الأظرفة'
                                  : 'Affectation sur enveloppes'
                                : lang === 'ar'
                                ? 'استرجاع / تخفيض من الأظرفة'
                                : 'Crédit / retour sur enveloppes'}
                            </span>
                          </span>
                          {actionType === 'expense_adjustment' && (
                            <Check className="w-4 h-4 text-teal-600 dark:text-emerald-400 shrink-0" />
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                          {isDeficit
                            ? lang === 'ar'
                              ? 'تقييد الفارق وتوزيعه تلقائياً أو يدوياً في الأظرفة المختارة'
                              : 'Imputer l’écart automatiquement ou sur des enveloppes choisies'
                            : lang === 'ar'
                            ? 'إرجاع الفائض للأظرفة دون تغيير الصالير'
                            : 'Ajuster les dépenses des enveloppes sans toucher au salaire'}
                        </p>
                      </button>

                      {accountScope !== 'all' && (
                        <button
                          type="button"
                          onClick={() => {
                            playTapSound();
                            setActionType('account_transfer');
                          }}
                          className={`p-3 rounded-2xl border text-start transition-all cursor-pointer ${
                            actionType === 'account_transfer'
                              ? 'border-sky-600 bg-sky-50/70 dark:bg-sky-950/35 ring-2 ring-sky-500/20'
                              : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 hover:border-slate-300'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                              <ArrowRightLeft className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                              <span>
                                {isDeficit
                                  ? lang === 'ar'
                                    ? 'تحويل / إيداع لحساب آخر'
                                    : 'Transfert vers un autre compte'
                                  : lang === 'ar'
                                  ? 'سحب بنكي / تحويل وارد'
                                  : 'Retrait GAB / virement reçu'}
                              </span>
                            </span>
                            {actionType === 'account_transfer' && (
                              <Check className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
                            )}
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                            {lang === 'ar'
                              ? 'توازن داخلي بين الجيب والبنك دون تغيير المصاريف'
                              : 'Rééquilibre Espèces / CIH / Attijari sans modifier les dépenses'}
                          </p>
                        </button>
                      )}
                    </div>

                    {/* Counterpart account chooser when global scope + expense adjustment */}
                    {accountScope === 'all' && actionType === 'expense_adjustment' && (
                      <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-bold text-slate-700 dark:text-slate-300">
                          {lang === 'ar' ? 'الحساب المتأثر بالفارق:' : 'Compte concerné :'}
                        </span>
                        <div className="flex items-center gap-1.5">
                          {PAYMENT_ACCOUNT_ORDER.map((acc) => {
                            const active = impactedAccountWhenAll === acc;
                            return (
                              <button
                                key={acc}
                                type="button"
                                onClick={() => {
                                  playTapSound();
                                  setImpactedAccountWhenAll(acc);
                                }}
                                className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold border transition-colors cursor-pointer ${
                                  active
                                    ? 'bg-teal-700 text-white border-teal-700'
                                    : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                                }`}
                              >
                                {lang === 'ar'
                                  ? PAYMENT_ACCOUNT_META[acc].shortAr
                                  : PAYMENT_ACCOUNT_META[acc].shortFr}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Account Transfer Picker */}
                    {actionType === 'account_transfer' && accountScope !== 'all' && (
                      <div className="p-3.5 rounded-2xl bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800/60 space-y-2.5 text-xs">
                        <div className="font-bold text-sky-900 dark:text-sky-200">
                          {isDeficit
                            ? lang === 'ar'
                              ? `أين ذهب مبلغ ${formatMAD(absDiff, lang)} من ${getPaymentSourceLabel(accountScope, lang, true)}؟`
                              : `Vers quel compte ${formatMAD(absDiff, lang)} a été transféré ?`
                            : lang === 'ar'
                            ? `من أي حساب وصل مبلغ ${formatMAD(absDiff, lang)} إلى ${getPaymentSourceLabel(accountScope, lang, true)}؟`
                            : `Depuis quel compte ${formatMAD(absDiff, lang)} provient-il ?`}
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          {PAYMENT_ACCOUNT_ORDER.filter((acc) => acc !== accountScope).map((acc) => {
                            const active = counterpartAccount === acc;
                            return (
                              <button
                                key={acc}
                                type="button"
                                onClick={() => {
                                  playTapSound();
                                  setCounterpartAccount(acc);
                                }}
                                className={`p-2.5 rounded-xl border text-start transition-all cursor-pointer ${
                                  active
                                    ? 'border-sky-600 bg-white dark:bg-slate-900 ring-2 ring-sky-500/25'
                                    : 'border-sky-200/70 dark:border-slate-700 bg-white/60 dark:bg-slate-900/40'
                                }`}
                              >
                                <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                                  <span className={`w-2 h-2 rounded-full ${PAYMENT_ACCOUNT_META[acc].dotClass}`} />
                                  <span>
                                    {lang === 'ar'
                                      ? PAYMENT_ACCOUNT_META[acc].shortAr
                                      : PAYMENT_ACCOUNT_META[acc].shortFr}
                                  </span>
                                </div>
                                <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-0.5">
                                  {formatMAD(soldeBreakdown[acc] || 0, lang)}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* STEP 3: Affectation des charges (Auto OR Selected Envelopes Manual/Auto) */}
                  {actionType === 'expense_adjustment' && (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className="text-xs font-extrabold text-slate-800 dark:text-slate-200">
                          {lang === 'ar'
                            ? '3. توزيع الفارق على الأظرفة (Affectation des charges)'
                            : '3. Affectation des charges sur enveloppes'}
                        </span>
                      </div>

                      {/* Switch: Auto vs Selected Envelopes */}
                      <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
                        <button
                          type="button"
                          onClick={() => {
                            playTapSound();
                            setAffectationMode('auto');
                          }}
                          className={`min-h-[40px] py-1.5 px-3 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                            affectationMode === 'auto'
                              ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-emerald-300 shadow-2xs'
                              : 'text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>{lang === 'ar' ? 'توزيع تلقائي ذكي' : 'Affectation auto'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            playTapSound();
                            setAffectationMode('selected');
                          }}
                          className={`min-h-[40px] py-1.5 px-3 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                            affectationMode === 'selected'
                              ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-emerald-300 shadow-2xs'
                              : 'text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          <Layers className="w-3.5 h-3.5" />
                          <span>
                            {lang === 'ar'
                              ? 'أظرفة مختارة (يدوي أو تلقائي)'
                              : 'Enveloppes choisies (Manuel / Auto)'}
                          </span>
                        </button>
                      </div>

                      {/* OPTION A: Auto Strategies */}
                      {affectationMode === 'auto' ? (
                        <div className="space-y-3">
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                playTapSound();
                                setSmartStrategy('variable_only');
                              }}
                              className={`p-3 rounded-2xl border text-start transition-all cursor-pointer ${
                                smartStrategy === 'variable_only'
                                  ? 'border-teal-600 bg-teal-50/70 dark:bg-teal-950/35 ring-2 ring-teal-500/20'
                                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1 text-xs font-extrabold text-teal-800 dark:text-emerald-300">
                                <span className="inline-flex items-center gap-1.5">
                                  <Shield className="w-3.5 h-3.5" />
                                  <span>{lang === 'ar' ? 'المتغيرات فقط' : 'Variables auto'}</span>
                                </span>
                                {smartStrategy === 'variable_only' && <Check className="w-3.5 h-3.5" />}
                              </div>
                              <p className="text-[10.5px] text-slate-500 dark:text-slate-400 mt-1 leading-snug">
                                {lang === 'ar'
                                  ? 'توزيع تلقائي على التغذية والمتغيرات مع حماية الكراء والفواتير'
                                  : 'Répartit sur les variables en protégeant loyer et factures'}
                              </p>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                playTapSound();
                                setSmartStrategy('dedicated');
                              }}
                              className={`p-3 rounded-2xl border text-start transition-all cursor-pointer ${
                                smartStrategy === 'dedicated'
                                  ? 'border-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/35 ring-2 ring-emerald-500/20'
                                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1 text-xs font-extrabold text-emerald-800 dark:text-emerald-300">
                                <span className="inline-flex items-center gap-1.5">
                                  <Scale className="w-3.5 h-3.5" />
                                  <span>{lang === 'ar' ? 'ظرف تسوية مستقل' : 'Compte dédié'}</span>
                                </span>
                                {smartStrategy === 'dedicated' && <Check className="w-3.5 h-3.5" />}
                              </div>
                              <p className="text-[10.5px] text-slate-500 dark:text-slate-400 mt-1 leading-snug">
                                {lang === 'ar'
                                  ? 'عزل الفارق في حساب خاص دون تعديل باقي الأظرفة'
                                  : 'Isole l’écart sans toucher aux autres enveloppes'}
                              </p>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                playTapSound();
                                setSmartStrategy('buffer_first');
                              }}
                              className={`p-3 rounded-2xl border text-start transition-all cursor-pointer ${
                                smartStrategy === 'buffer_first'
                                  ? 'border-amber-600 bg-amber-50/70 dark:bg-amber-950/35 ring-2 ring-amber-500/20'
                                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1 text-xs font-extrabold text-amber-800 dark:text-amber-300">
                                <span className="inline-flex items-center gap-1.5">
                                  <PiggyBank className="w-3.5 h-3.5" />
                                  <span>{lang === 'ar' ? 'الاحتياط أولاً' : 'Réserve d’abord'}</span>
                                </span>
                                {smartStrategy === 'buffer_first' && <Check className="w-3.5 h-3.5" />}
                              </div>
                              <p className="text-[10.5px] text-slate-500 dark:text-slate-400 mt-1 leading-snug">
                                {lang === 'ar'
                                  ? 'خصم أو إضافة الفارق في شياطة الطوارئ والادخار'
                                  : 'Absorbe l’écart via votre réserve d’urgence'}
                              </p>
                            </button>
                          </div>

                          {/* Preview */}
                          <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 text-xs space-y-1.5">
                            <div className="font-bold text-slate-700 dark:text-slate-300 text-[11px]">
                              {lang === 'ar' ? 'معاينة التوزيع التلقائي:' : 'Aperçu de l’affectation :'}
                            </div>
                            {smartStrategy === 'dedicated' ? (
                              <div className="flex items-center justify-between py-1">
                                <span className="font-semibold text-slate-800 dark:text-slate-200">
                                  {lang === 'ar'
                                    ? 'حساب تسوية الرصيد ومصاريف الجيب'
                                    : 'Compte de Régularisation du Solde'}
                                </span>
                                <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                                  {isSurplus ? '-' : '+'}
                                  {formatMAD(absDiff, lang)}
                                </span>
                              </div>
                            ) : (
                              (smartStrategy === 'variable_only'
                                ? variableAutoBreakdown
                                : bufferAutoBreakdown
                              ).map((row) => (
                                <div key={row.itemId} className="flex items-center justify-between py-0.5">
                                  <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                                    {row.name}
                                  </span>
                                  <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-white shrink-0">
                                    {isSurplus ? '-' : '+'}
                                    {formatMAD(row.amount, lang)}
                                  </span>
                                </div>
                              ))
                            )}
                          </div>
                        </div>
                      ) : (
                        /* OPTION B: Selected Envelopes (Auto split on selected OR Manual amounts) */
                        <div className="space-y-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800">
                          {/* Sub-mode Toggle: Auto on selected vs Manual per envelope */}
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  playTapSound();
                                  setSelectedSplitMode('auto_on_selected');
                                }}
                                className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border transition-colors cursor-pointer ${
                                  selectedSplitMode === 'auto_on_selected'
                                    ? 'bg-teal-700 text-white border-teal-700'
                                    : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                                }`}
                              >
                                {lang === 'ar' ? 'توزيع تلقائي على المختارة' : 'Auto sur sélection'}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  playTapSound();
                                  setSelectedSplitMode('manual_amounts');
                                  // Pre-seed manual map cleanly if empty
                                  if (Object.keys(manualAmountsMap).length === 0 && selectedAutoBreakdown.length > 0) {
                                    const seed: Record<string, string> = {};
                                    selectedAutoBreakdown.forEach((r) => {
                                      seed[r.itemId] = r.amount.toFixed(2);
                                    });
                                    setManualAmountsMap(seed);
                                  }
                                }}
                                className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border transition-colors cursor-pointer ${
                                  selectedSplitMode === 'manual_amounts'
                                    ? 'bg-teal-700 text-white border-teal-700'
                                    : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                                }`}
                              >
                                {lang === 'ar' ? 'تحديد المبلغ يدوياً لكل ظرف' : 'Montant manuel / enveloppe'}
                              </button>
                            </div>

                            {/* Quick Selection Shortcuts */}
                            <div className="flex items-center gap-2 text-[11px] font-bold">
                              <button
                                type="button"
                                onClick={() => {
                                  playTapSound();
                                  setSelectedEnvelopeIds(variableEnvelopes.map((it) => it.id));
                                }}
                                className="text-teal-700 dark:text-emerald-400 hover:underline cursor-pointer"
                              >
                                {lang === 'ar' ? 'المتغيرات' : 'Variables'}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  playTapSound();
                                  setSelectedEnvelopeIds(currentBudget.items.map((it) => it.id));
                                }}
                                className="text-slate-600 dark:text-slate-300 hover:underline cursor-pointer"
                              >
                                {lang === 'ar' ? 'الكل' : 'Tout'}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  playTapSound();
                                  setSelectedEnvelopeIds([]);
                                }}
                                className="text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                              >
                                {lang === 'ar' ? 'مسح' : 'Effacer'}
                              </button>
                            </div>
                          </div>

                          {/* Envelope Multi-Select Checklist */}
                          <div className="max-h-56 overflow-y-auto space-y-1.5 pr-1">
                            {currentBudget.items.map((item) => {
                              const isChecked = selectedEnvelopeIds.includes(item.id);
                              const spent = spentByItemId[item.id] || 0;
                              const rem = item.allocatedAmount - spent;
                              const autoShare =
                                selectedAutoBreakdown.find((r) => r.itemId === item.id)?.amount || 0;

                              return (
                                <div
                                  key={item.id}
                                  className={`flex items-center justify-between gap-2 p-2.5 rounded-xl border transition-colors ${
                                    isChecked
                                      ? 'bg-white dark:bg-[#111827] border-teal-500/70'
                                      : 'bg-white/60 dark:bg-slate-800/40 border-slate-200/80 dark:border-slate-800 opacity-85'
                                  }`}
                                >
                                  <label className="flex items-center gap-2.5 flex-1 min-w-0 cursor-pointer">
                                    <input
                                      type="checkbox"
                                      checked={isChecked}
                                      onChange={() => toggleEnvelopeSelection(item.id)}
                                      className="w-4 h-4 accent-teal-600 rounded shrink-0"
                                    />
                                    <div className="min-w-0">
                                      <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                        {item.name}
                                      </div>
                                      <div className="text-[10.5px] font-mono tabular-nums text-slate-400">
                                        {lang === 'ar' ? 'متبقي: ' : 'Reste: '}
                                        <span className={rem < 0 ? 'text-rose-500' : 'text-emerald-600 dark:text-emerald-400'}>
                                          {formatMAD(rem, lang)}
                                        </span>
                                      </div>
                                    </div>
                                  </label>

                                  {isChecked && (
                                    <div className="shrink-0">
                                      {selectedSplitMode === 'auto_on_selected' ? (
                                        <span className="font-mono font-black tabular-nums text-xs text-teal-700 dark:text-emerald-300">
                                          {isSurplus ? '-' : '+'}
                                          {autoShare.toFixed(2)} MAD
                                        </span>
                                      ) : (
                                        <div className="flex items-center gap-1">
                                          <input
                                            type="number"
                                            min="0"
                                            step="any"
                                            value={manualAmountsMap[item.id] ?? ''}
                                            onChange={(e) =>
                                              setManualAmountsMap((prev) => ({
                                                ...prev,
                                                [item.id]: e.target.value,
                                              }))
                                            }
                                            placeholder="0.00"
                                            className="w-24 px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold font-mono tabular-nums text-slate-900 dark:text-white text-end outline-none focus:ring-2 focus:ring-teal-500"
                                          />
                                          <span className="text-[10px] font-mono text-slate-400">MAD</span>
                                        </div>
                                      )}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>

                          {/* Manual Distribution Balance Check */}
                          {selectedEnvelopesObjects.length === 0 ? (
                            <div className="flex items-center gap-1.5 text-[11px] font-bold text-rose-600 dark:text-rose-400">
                              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                              <span>
                                {lang === 'ar'
                                  ? 'اختر ظرفاً واحداً على الأقل لتوزيع الفارق عليه.'
                                  : 'Sélectionnez au moins une enveloppe.'}
                              </span>
                            </div>
                          ) : (
                            selectedSplitMode === 'manual_amounts' && (
                              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-slate-800 text-[11px]">
                                <div className="font-mono tabular-nums font-bold">
                                  <span className="text-slate-500 dark:text-slate-400">
                                    {lang === 'ar' ? 'الموزع: ' : 'Réparti : '}
                                  </span>
                                  <span className={isManualBalanced ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}>
                                    {manualSum.toFixed(2)} / {absDiff.toFixed(2)} MAD
                                  </span>
                                  {!isManualBalanced && (
                                    <span className="ms-2 text-rose-600 dark:text-rose-400">
                                      ({manualDiffRemaining > 0 ? `+${manualDiffRemaining.toFixed(2)}` : manualDiffRemaining.toFixed(2)})
                                    </span>
                                  )}
                                </div>

                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => handleAutoFillManualAmounts('all_even')}
                                    className="px-2.5 py-1 rounded-lg bg-slate-200/80 hover:bg-slate-300/80 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-bold inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <Wand2 className="w-3 h-3" />
                                    <span>{lang === 'ar' ? 'توزيع آلي' : 'Auto-répartir'}</span>
                                  </button>
                                  {manualDiffRemaining > 0.05 && (
                                    <button
                                      type="button"
                                      onClick={() => handleAutoFillManualAmounts('remainder')}
                                      className="px-2.5 py-1 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-bold cursor-pointer"
                                    >
                                      {lang === 'ar' ? 'أكمل الباقي' : 'Compléter'}
                                    </button>
                                  )}
                                </div>
                              </div>
                            )
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Optional Note & Date/Time toggle */}
                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        playTapSound();
                        setShowOptionalDetails((v) => !v);
                      }}
                      className="text-[11px] font-bold text-slate-500 dark:text-slate-400 hover:text-teal-700 dark:hover:text-emerald-400 cursor-pointer"
                    >
                      {showOptionalDetails
                        ? lang === 'ar'
                          ? '▾ إخفاء التاريخ والملاحظة الاختيارية'
                          : '▾ Masquer date et note'
                        : lang === 'ar'
                        ? '▸ إضافة وصف / ملاحظة أو تعديل التاريخ والساعة (اختياري)'
                        : '▸ Ajouter note, date ou heure (optionnel)'}
                    </button>

                    {showOptionalDetails && (
                      <div className="mt-2.5 p-3 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 space-y-2.5">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <div>
                            <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                              {lang === 'ar' ? 'وصف العملية:' : 'Description :'}
                            </label>
                            <input
                              type="text"
                              value={description}
                              onChange={(e) => setDescription(e.target.value)}
                              placeholder={lang === 'ar' ? 'مثال: تسوية مصاريف الأسبوع' : 'Ex : Régularisation semaine'}
                              className="w-full px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-teal-500"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                              {lang === 'ar' ? 'ملاحظة (اختياري):' : 'Note (optionnelle) :'}
                            </label>
                            <input
                              type="text"
                              value={note}
                              onChange={(e) => setNote(e.target.value)}
                              placeholder={lang === 'ar' ? 'توضيح سبب الفارق...' : 'Motif de l’écart...'}
                              className="w-full px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-teal-500"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2.5">
                          <div>
                            <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                              {lang === 'ar' ? 'التاريخ' : 'Date'}
                            </label>
                            <input
                              type="date"
                              value={date}
                              onChange={(e) => setDate(e.target.value)}
                              className="w-full px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono text-slate-900 dark:text-white outline-none"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                              {lang === 'ar' ? 'الوقت' : 'Heure'}
                            </label>
                            <input
                              type="time"
                              value={time}
                              onChange={(e) => setTime(e.target.value)}
                              className="w-full px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono text-slate-900 dark:text-white outline-none"
                            />
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Compact Before -> After Simulation */}
                  <div className="bg-slate-900 text-white px-4 py-3 rounded-2xl flex items-center justify-between gap-2 text-xs">
                    <div>
                      <span className="text-[10px] text-slate-400 block">
                        {lang === 'ar' ? 'قبل التسوية' : 'Avant'}
                      </span>
                      <span className="font-mono tabular-nums font-bold text-slate-200">
                        {formatMAD(expectedBalance, lang)}
                      </span>
                    </div>
                    <ArrowRight className="w-4 h-4 text-emerald-400 rtl:rotate-180 shrink-0" />
                    <div className="text-end">
                      <span className="text-[10px] text-emerald-300 block">
                        {lang === 'ar' ? 'بعد التسوية' : 'Après'}
                      </span>
                      <span className="font-mono tabular-nums font-black text-emerald-300 text-sm">
                        {formatMAD(realCash, lang)}
                      </span>
                    </div>
                  </div>
                </>
              )}
            </>
          )}
        </div>

        {/* Footer Actions */}
        {viewMode === 'reconcile' && (
          <div className="px-5 py-3.5 bg-slate-50 dark:bg-slate-900/80 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 py-2 text-xs font-bold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
            >
              {t.cancel}
            </button>

            <button
              type="button"
              disabled={!canConfirm}
              onClick={handleConfirm}
              className={`min-h-[44px] px-5 py-2.5 rounded-xl text-xs font-extrabold text-white transition-all flex items-center gap-2 ${
                canConfirm
                  ? 'bg-teal-700 hover:bg-teal-600 active:scale-95 shadow-md shadow-teal-700/20 cursor-pointer'
                  : 'bg-slate-400 dark:bg-slate-700 cursor-not-allowed opacity-60'
              }`}
            >
              <Check className="w-4 h-4" />
              <span>
                {isExactMatch
                  ? lang === 'ar'
                    ? 'الرصيد متطابق تماماً'
                    : 'Déjà synchronisé'
                  : actionType === 'account_transfer'
                  ? lang === 'ar'
                    ? 'تأكيد التحويل ومطابقة الحساب'
                    : 'Confirmer le transfert'
                  : affectationMode === 'selected' && selectedSplitMode === 'manual_amounts' && !isManualBalanced
                  ? lang === 'ar'
                    ? `وزع كامل الفارق (${absDiff.toFixed(2)} د.م)`
                    : `Répartir ${absDiff.toFixed(2)} MAD`
                  : lang === 'ar'
                  ? 'تأكيد التسوية وحفظ الأظرفة'
                  : 'Appliquer la régularisation'}
              </span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
