import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  Wallet,
  Banknote,
  Landmark,
  ArrowRightLeft,
  Check,
  PieChart,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  ArrowDownToLine,
  Layers,
  History,
  PlusCircle,
  Search,
  Trash2,
  SlidersHorizontal,
} from 'lucide-react';
import {
  AccountTransferLog,
  ExternalTransferCategory,
  MonthBudget,
  PaymentAccountSource,
  SoldeBreakdown,
} from '../types/budget';
import {
  BACKUP_RESTORED_EVENT,
  BankWithdrawalChannel,
  BankWithdrawalLog,
  STORAGE_KEYS_NEW,
  loadStored,
  saveStored,
} from '../types/newFeatures';
import { Language } from '../i18n/translations';
import {
  formatMAD,
  formatToDateStr,
  calculateTotalSpent,
  getBudgetExtraIncome,
  getBudgetRemainingBalance,
  getBudgetTotalResources,
  getSoldeBreakdown,
  transferBetweenAccounts,
  PAYMENT_ACCOUNT_META,
  PAYMENT_ACCOUNT_ORDER,
  parseExpenseAmountInput,
  BANK_WITHDRAWAL_CHANNEL_META,
  EXTERNAL_TRANSFER_CATEGORY_META,
  BankWithdrawalInput,
  AccountFundingInput,
  executeAccountFundingTransfer,
  reverseAccountFundingTransfer,
  executeBankWithdrawalToCashAndEnvelope,
  reverseBankWithdrawalOnBudget,
} from '../utils/budgetUtils';
import { playTapSound, playSuccessSound, playDeleteSound } from '../services/audioService';

export type AccountsModalTab =
  | 'balances'
  | 'funding'
  | 'bank_to_envelope'
  | 'transfer'
  | 'analytics';

interface AccountsBreakdownModalProps {
  isOpen: boolean;
  initialTab?: AccountsModalTab;
  onClose: () => void;
  currentBudget: MonthBudget;
  onSaveBreakdown: (breakdown: SoldeBreakdown) => void;
  onBankWithdrawalToEnvelope?: (input: BankWithdrawalInput) => void;
  onDeleteBankWithdrawal?: (logId: string) => void;
  onAccountFundingTransfer?: (input: AccountFundingInput) => void;
  onDeleteAccountFundingTransfer?: (transferId: string) => void;
  onRecordAccountTransfer?: (log: AccountTransferLog, updatedBreakdown: SoldeBreakdown) => void;
  onDeleteAccountTransfer?: (transferId: string) => void;
  lang: Language;
}

export const BANK_WITHDRAWALS_EVENT = 'mizaniyati:withdrawals-updated';

const EXTERNAL_CATEGORY_ORDER: ExternalTransferCategory[] = [
  'freelance_bonus',
  'family_support',
  'reimbursement',
  'sale_refund',
  'other',
];

const WITHDRAWAL_CHANNEL_ORDER: BankWithdrawalChannel[] = [
  'atm_gab',
  'agency_counter',
  'cardless_express',
  'other',
];

export const AccountsBreakdownModal: React.FC<AccountsBreakdownModalProps> = ({
  isOpen,
  initialTab = 'balances',
  onClose,
  currentBudget,
  onSaveBreakdown,
  onBankWithdrawalToEnvelope,
  onDeleteBankWithdrawal,
  onAccountFundingTransfer,
  onDeleteAccountFundingTransfer,
  onRecordAccountTransfer,
  onDeleteAccountTransfer,
  lang,
}) => {
  const isAr = lang === 'ar';
  const totalSpent = calculateTotalSpent(currentBudget.expenses);
  const extraIncome = getBudgetExtraIncome(currentBudget);
  const totalResources = getBudgetTotalResources(currentBudget);
  const soldeRestant = getBudgetRemainingBalance(currentBudget);

  const currentBreakdown = useMemo(
    () => getSoldeBreakdown(currentBudget, soldeRestant),
    [currentBudget, soldeRestant]
  );

  const todayStr = formatToDateStr(new Date());
  const currentTimeStr = new Date().toTimeString().slice(0, 5);

  const [activeTab, setActiveTab] = useState<AccountsModalTab>(initialTab);
  const [especesVal, setEspecesVal] = useState<string>(currentBreakdown.especes.toFixed(2));
  const [cihVal, setCihVal] = useState<string>(currentBreakdown.cih.toFixed(2));
  const [attijariVal, setAttijariVal] = useState<string>(currentBreakdown.attijari.toFixed(2));

  // Tab: External funding (Virement reçu hors salaire)
  const [fundTargetAccount, setFundTargetAccount] = useState<PaymentAccountSource>('attijari');
  const [fundAmount, setFundAmount] = useState<string>('500');
  const [fundCategory, setFundCategory] = useState<ExternalTransferCategory>('freelance_bonus');
  const [fundSourceLabel, setFundSourceLabel] = useState<string>('');
  const [fundDate, setFundDate] = useState<string>(todayStr);
  const [fundTime, setFundTime] = useState<string>(currentTimeStr);
  const [fundNote, setFundNote] = useState<string>('');
  const [fundLinkEnvelope, setFundLinkEnvelope] = useState<boolean>(false);
  const [fundTargetItemId, setFundTargetItemId] = useState<string>(
    () => currentBudget.items.find((i) => i.isWeeklyFood)?.id || currentBudget.items[0]?.id || ''
  );

  // Tab: Bank withdrawal + Suivi des retraits bancaires
  const [withdrawMode, setWithdrawMode] = useState<'general_atm' | 'to_envelope'>('general_atm');
  const [withdrawBank, setWithdrawBank] = useState<'cih' | 'attijari'>('attijari');
  const [withdrawChannel, setWithdrawChannel] = useState<BankWithdrawalChannel>('atm_gab');
  const [withdrawAmount, setWithdrawAmount] = useState<string>('500');
  const [withdrawDate, setWithdrawDate] = useState<string>(todayStr);
  const [withdrawTime, setWithdrawTime] = useState<string>(currentTimeStr);
  const [targetEnvelopeId, setTargetEnvelopeId] = useState<string>(
    () =>
      currentBudget.items.find((i) => i.isWeeklyFood)?.id ||
      currentBudget.items[0]?.id ||
      ''
  );
  const [boostAllocation, setBoostAllocation] = useState<boolean>(false);
  const [withdrawNote, setWithdrawNote] = useState<string>('');
  const [withdrawalLogs, setWithdrawalLogs] = useState<BankWithdrawalLog[]>(() =>
    loadStored<BankWithdrawalLog[]>(STORAGE_KEYS_NEW.bankWithdrawals, [])
  );

  // Withdrawal Tracking Filters (Suivi)
  const [trackingScope, setTrackingScope] = useState<'month' | 'all'>('month');
  const [trackingBankFilter, setTrackingBankFilter] = useState<'all' | 'attijari' | 'cih'>('all');
  const [trackingSearch, setTrackingSearch] = useState<string>('');

  // Transfer tab state
  const [fromAccount, setFromAccount] = useState<PaymentAccountSource>('attijari');
  const [toAccount, setToAccount] = useState<PaymentAccountSource>('especes');
  const [transferAmount, setTransferAmount] = useState<string>('200');
  const [transferNote, setTransferNote] = useState<string>('');
  const [recordTransferAsWithdrawal, setRecordTransferAsWithdrawal] = useState<boolean>(true);
  const [feedback, setFeedback] = useState<string>('');

  const wasOpenRef = React.useRef(false);
  const lastBreakdownSigRef = React.useRef<string>('');
  const onCloseRef = React.useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const syncLogs = () => {
      setWithdrawalLogs(loadStored<BankWithdrawalLog[]>(STORAGE_KEYS_NEW.bankWithdrawals, []));
    };
    window.addEventListener(BANK_WITHDRAWALS_EVENT, syncLogs);
    window.addEventListener(BACKUP_RESTORED_EVENT, syncLogs);
    return () => {
      window.removeEventListener(BANK_WITHDRAWALS_EVENT, syncLogs);
      window.removeEventListener(BACKUP_RESTORED_EVENT, syncLogs);
    };
  }, []);

  useEffect(() => {
    if (isOpen) {
      const fresh = getSoldeBreakdown(currentBudget, soldeRestant);
      const breakdownSig = `${currentBudget.id}|${fresh.especes.toFixed(2)}|${fresh.cih.toFixed(2)}|${fresh.attijari.toFixed(2)}`;
      if (!wasOpenRef.current || lastBreakdownSigRef.current !== breakdownSig) {
        setEspecesVal(fresh.especes.toFixed(2));
        setCihVal(fresh.cih.toFixed(2));
        setAttijariVal(fresh.attijari.toFixed(2));
        lastBreakdownSigRef.current = breakdownSig;
      }
      setWithdrawalLogs(loadStored<BankWithdrawalLog[]>(STORAGE_KEYS_NEW.bankWithdrawals, []));
      if (!wasOpenRef.current) {
        const nowD = formatToDateStr(new Date());
        const nowT = new Date().toTimeString().slice(0, 5);
        setFeedback('');
        setActiveTab(initialTab);
        setFundDate(nowD);
        setFundTime(nowT);
        setWithdrawDate(nowD);
        setWithdrawTime(nowT);
        const fallbackEnv =
          currentBudget.items.find((i) => i.isWeeklyFood)?.id ||
          currentBudget.items[0]?.id ||
          '';
        setTargetEnvelopeId((prevId) =>
          currentBudget.items.some((i) => i.id === prevId) ? prevId : fallbackEnv
        );
        setFundTargetItemId((prevId) =>
          currentBudget.items.some((i) => i.id === prevId) ? prevId : fallbackEnv
        );
      }
    } else {
      lastBreakdownSigRef.current = '';
    }
    wasOpenRef.current = isOpen;
  }, [isOpen, currentBudget, soldeRestant, initialTab]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen]);

  const spendingByAccount = useMemo(() => {
    const map: Record<PaymentAccountSource, { total: number; count: number }> = {
      especes: { total: 0, count: 0 },
      cih: { total: 0, count: 0 },
      attijari: { total: 0, count: 0 },
    };
    currentBudget.expenses.forEach((exp) => {
      const src: PaymentAccountSource =
        exp.paymentSource === 'cih' ||
        exp.paymentSource === 'attijari' ||
        exp.paymentSource === 'especes'
          ? exp.paymentSource
          : 'especes';
      map[src].total += exp.amount || 0;
      map[src].count += 1;
    });
    return map;
  }, [currentBudget.expenses]);

  const extraTransfers = useMemo(
    () =>
      [...(currentBudget.extraTransfers || [])].sort(
        (a, b) => (b.createdAt || 0) - (a.createdAt || 0)
      ),
    [currentBudget.extraTransfers]
  );

  const accountTransfers = useMemo(
    () =>
      [...(currentBudget.accountTransfers || [])].sort(
        (a, b) => (b.createdAt || 0) - (a.createdAt || 0)
      ),
    [currentBudget.accountTransfers]
  );

  const extraFundingByAccount = useMemo(() => {
    const map: Record<PaymentAccountSource, number> = { especes: 0, cih: 0, attijari: 0 };
    extraTransfers.forEach((tr) => {
      const acc = tr.targetAccount;
      if (acc in map) map[acc] = Number((map[acc] + (Number(tr.amount) || 0)).toFixed(2));
    });
    return map;
  }, [extraTransfers]);

  const scopedWithdrawals = useMemo(() => {
    const sorted = [...withdrawalLogs].sort((a, b) => {
      const dc = (b.date || '').localeCompare(a.date || '');
      if (dc !== 0) return dc;
      return (b.createdAt || 0) - (a.createdAt || 0);
    });
    return trackingScope === 'month'
      ? sorted.filter((w) => w.monthId === currentBudget.id)
      : sorted;
  }, [withdrawalLogs, trackingScope, currentBudget.id]);

  const withdrawalStats = useMemo(() => {
    let totalAmount = 0;
    let attijariTotal = 0;
    let attijariCount = 0;
    let cihTotal = 0;
    let cihCount = 0;
    scopedWithdrawals.forEach((w) => {
      const amt = Number(w.amount) || 0;
      totalAmount += amt;
      if (w.fromBank === 'attijari') {
        attijariTotal += amt;
        attijariCount += 1;
      } else if (w.fromBank === 'cih') {
        cihTotal += amt;
        cihCount += 1;
      }
    });
    return {
      totalAmount: Number(totalAmount.toFixed(2)),
      count: scopedWithdrawals.length,
      attijariTotal: Number(attijariTotal.toFixed(2)),
      attijariCount,
      cihTotal: Number(cihTotal.toFixed(2)),
      cihCount,
    };
  }, [scopedWithdrawals]);

  const filteredWithdrawals = useMemo(() => {
    const q = trackingSearch.trim().toLowerCase();
    return scopedWithdrawals.filter((w) => {
      if (trackingBankFilter !== 'all' && w.fromBank !== trackingBankFilter) return false;
      if (!q) return true;
      const channelLabel = w.channel
        ? `${BANK_WITHDRAWAL_CHANNEL_META[w.channel].fr} ${BANK_WITHDRAWAL_CHANNEL_META[w.channel].ar}`.toLowerCase()
        : '';
      return (
        (w.note || '').toLowerCase().includes(q) ||
        (w.targetItemName || '').toLowerCase().includes(q) ||
        (w.date || '').toLowerCase().includes(q) ||
        w.fromBank.toLowerCase().includes(q) ||
        channelLabel.includes(q)
      );
    });
  }, [scopedWithdrawals, trackingBankFilter, trackingSearch]);

  if (!isOpen) return null;

  const parseAmountSafe = (raw: string) => {
    const n = parseExpenseAmountInput(raw, true);
    return n !== null && Number.isFinite(n) ? n : 0;
  };
  const numEsp = parseAmountSafe(especesVal);
  const numCih = parseAmountSafe(cihVal);
  const numAtt = parseAmountSafe(attijariVal);
  const draftSum = Number((numEsp + numCih + numAtt).toFixed(2));
  const diffFromAppSolde = Number((soldeRestant - draftSum).toFixed(2));
  const isMatched = Math.abs(diffFromAppSolde) < 0.05;

  const getAccountIcon = (src: PaymentAccountSource) => {
    if (src === 'especes')
      return <Banknote className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />;
    return (
      <Landmark
        className={`w-4 h-4 ${
          src === 'cih'
            ? 'text-sky-600 dark:text-sky-400'
            : 'text-amber-600 dark:text-amber-400'
        }`}
      />
    );
  };

  const handleAssignDiffTo = (target: PaymentAccountSource) => {
    playTapSound();
    if (target === 'especes') setEspecesVal(Math.max(0, numEsp + diffFromAppSolde).toFixed(2));
    if (target === 'cih') setCihVal(Math.max(0, numCih + diffFromAppSolde).toFixed(2));
    if (target === 'attijari') setAttijariVal(Math.max(0, numAtt + diffFromAppSolde).toFixed(2));
  };

  const handleResetDefaultSplit = () => {
    playTapSound();
    const safe = Math.max(0, soldeRestant);
    const esp = Number((safe * 0.25).toFixed(2));
    const cih = Number((safe * 0.25).toFixed(2));
    const att = Number((safe - esp - cih).toFixed(2));
    setEspecesVal(esp.toFixed(2));
    setCihVal(cih.toFixed(2));
    setAttijariVal(att.toFixed(2));
  };

  const handleSaveBalances = (e: React.FormEvent) => {
    e.preventDefault();
    playSuccessSound();
    onSaveBreakdown({
      especes: Number(numEsp.toFixed(2)),
      cih: Number(numCih.toFixed(2)),
      attijari: Number(numAtt.toFixed(2)),
      lastUpdated: new Date().toISOString(),
    });
    onClose();
  };

  const parsedFundAmount = parseAmountSafe(fundAmount);
  const handleExecuteAccountFunding = (e: React.FormEvent) => {
    e.preventDefault();
    if (!Number.isFinite(parsedFundAmount) || parsedFundAmount <= 0) return;

    const effectiveLabel =
      fundSourceLabel.trim() ||
      (isAr
        ? EXTERNAL_TRANSFER_CATEGORY_META[fundCategory].ar
        : EXTERNAL_TRANSFER_CATEGORY_META[fundCategory].fr);

    const payload: AccountFundingInput = {
      targetAccount: fundTargetAccount,
      amount: parsedFundAmount,
      sourceLabel: effectiveLabel,
      category: fundCategory,
      date: fundDate || todayStr,
      time: fundTime || currentTimeStr,
      note: fundNote.trim() || undefined,
      targetItemId: fundLinkEnvelope && fundTargetItemId ? fundTargetItemId : undefined,
      boostEnvelopeAllocation: Boolean(fundLinkEnvelope && fundTargetItemId),
    };

    if (onAccountFundingTransfer) {
      onAccountFundingTransfer(payload);
    } else {
      const res = executeAccountFundingTransfer(currentBudget, payload);
      if (res) onSaveBreakdown(res.nextBudget.soldeBreakdown!);
    }

    playSuccessSound();
    setFundSourceLabel('');
    setFundNote('');
    setFeedback(
      isAr
        ? `تمت تغذية حساب ${PAYMENT_ACCOUNT_META[fundTargetAccount].shortAr} بمبلغ +${formatMAD(
            parsedFundAmount,
            lang
          )} (خارج الأجرة)`
        : `Compte ${PAYMENT_ACCOUNT_META[fundTargetAccount].shortFr} crédité de +${formatMAD(
            parsedFundAmount,
            lang
          )} (hors salaire)`
    );
  };

  const handleRemoveFundingTransfer = (transferId: string) => {
    playDeleteSound();
    if (onDeleteAccountFundingTransfer) {
      onDeleteAccountFundingTransfer(transferId);
    } else {
      const res = reverseAccountFundingTransfer(currentBudget, transferId);
      if (res?.nextBudget.soldeBreakdown) {
        onSaveBreakdown(res.nextBudget.soldeBreakdown);
      }
    }
    setFeedback(
      isAr
        ? 'تم إلغاء التحويل الخارجي وتحديث رصيد الحساب'
        : 'Virement externe annulé et solde ajusté'
    );
  };

  const parsedWithdrawAmount = parseAmountSafe(withdrawAmount);
  const selectedEnvelope = currentBudget.items.find((it) => it.id === targetEnvelopeId);
  const canSubmitWithdraw =
    Number.isFinite(parsedWithdrawAmount) &&
    parsedWithdrawAmount > 0 &&
    (withdrawMode === 'general_atm' || Boolean(targetEnvelopeId));

  const handleExecuteBankWithdrawal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmitWithdraw) return;

    const payload: BankWithdrawalInput = {
      fromBank: withdrawBank,
      amount: parsedWithdrawAmount,
      targetItemId: withdrawMode === 'to_envelope' ? targetEnvelopeId : undefined,
      boostAllocation: withdrawMode === 'to_envelope' ? boostAllocation : false,
      channel: withdrawChannel,
      date: withdrawDate || todayStr,
      time: withdrawTime || currentTimeStr,
      note: withdrawNote.trim() || undefined,
    };

    if (onBankWithdrawalToEnvelope) {
      onBankWithdrawalToEnvelope(payload);
    } else {
      const res = executeBankWithdrawalToCashAndEnvelope(currentBudget, payload);
      if (res) {
        onSaveBreakdown(res.nextBudget.soldeBreakdown!);
        const logEntry: BankWithdrawalLog = {
          id: `wd-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          monthId: currentBudget.id,
          fromBank: withdrawBank,
          amount: res.safeAmount,
          mode: res.mode,
          channel: withdrawChannel,
          targetItemId: payload.targetItemId,
          targetItemName: res.targetItemName,
          boostAllocation: Boolean(payload.boostAllocation),
          date: res.dateLabel,
          time: res.timeLabel,
          note: payload.note,
          createdAt: Date.now(),
        };
        const nextLogs = [logEntry, ...withdrawalLogs];
        saveStored(STORAGE_KEYS_NEW.bankWithdrawals, nextLogs);
        setWithdrawalLogs(nextLogs);
        try {
          window.dispatchEvent(new CustomEvent(BANK_WITHDRAWALS_EVENT));
        } catch {}
      }
    }

    playSuccessSound();
    setWithdrawNote('');
    setFeedback(
      withdrawMode === 'to_envelope' && selectedEnvelope
        ? isAr
          ? `تم سحب ${formatMAD(parsedWithdrawAmount, lang)} من ${
              PAYMENT_ACCOUNT_META[withdrawBank].shortAr
            } نحو السيولة وتوجيهها لظرف «${selectedEnvelope.name}»`
          : `${formatMAD(parsedWithdrawAmount, lang)} retirés vers Espèces et affectés à « ${
              selectedEnvelope.name
            } »`
        : isAr
        ? `تم تسجيل سحب ${formatMAD(parsedWithdrawAmount, lang)} من ${
            PAYMENT_ACCOUNT_META[withdrawBank].shortAr
          } إلى السيولة النقدية (Espèces)`
        : `Retrait bancaire de ${formatMAD(parsedWithdrawAmount, lang)} enregistré (${
            PAYMENT_ACCOUNT_META[withdrawBank].shortFr
          } → Espèces)`
    );
  };

  const handleRemoveWithdrawalLog = (log: BankWithdrawalLog) => {
    playDeleteSound();
    if (onDeleteBankWithdrawal) {
      onDeleteBankWithdrawal(log.id);
    } else {
      const nextLogs = withdrawalLogs.filter((w) => w.id !== log.id);
      saveStored(STORAGE_KEYS_NEW.bankWithdrawals, nextLogs);
      setWithdrawalLogs(nextLogs);
      if (log.monthId === currentBudget.id) {
        const reversed = reverseBankWithdrawalOnBudget(currentBudget, log);
        if (reversed.soldeBreakdown) onSaveBreakdown(reversed.soldeBreakdown);
      }
      try {
        window.dispatchEvent(new CustomEvent(BANK_WITHDRAWALS_EVENT));
      } catch {}
    }
    setFeedback(
      isAr
        ? `تم حذف السحب (${formatMAD(log.amount, lang)}) وإرجاع الرصيد للحساب`
        : `Retrait supprimé (${formatMAD(log.amount, lang)}) et solde restauré`
    );
  };

  const parsedTransfer = parseAmountSafe(transferAmount);
  const isBankToCashTransfer =
    (fromAccount === 'attijari' || fromAccount === 'cih') && toAccount === 'especes';

  const handleExecuteTransfer = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseExpenseAmountInput(transferAmount) ?? 0;
    if (!Number.isFinite(amt) || amt <= 0 || fromAccount === toAccount) return;

    const nowD = formatToDateStr(new Date());
    const nowT = new Date().toTimeString().slice(0, 5);
    const noteText = transferNote.trim();

    if (isBankToCashTransfer && recordTransferAsWithdrawal && onBankWithdrawalToEnvelope) {
      onBankWithdrawalToEnvelope({
        fromBank: fromAccount as 'attijari' | 'cih',
        amount: amt,
        channel: 'atm_gab',
        note: noteText || (isAr ? 'سحب مسجل عبر التحويل بين الحسابات' : 'Retrait via virement interne'),
      });
    } else {
      const updated = transferBetweenAccounts(currentBreakdown, fromAccount, toAccount, amt);
      const logEntry: AccountTransferLog = {
        id: `acct-tr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        monthId: currentBudget.id,
        fromAccount,
        toAccount,
        amount: Number(amt.toFixed(2)),
        date: nowD,
        time: nowT,
        note: noteText || undefined,
        createdAt: Date.now(),
      };
      if (onRecordAccountTransfer) {
        onRecordAccountTransfer(logEntry, updated);
      } else {
        onSaveBreakdown(updated);
      }
      setEspecesVal(updated.especes.toFixed(2));
      setCihVal(updated.cih.toFixed(2));
      setAttijariVal(updated.attijari.toFixed(2));
    }

    playSuccessSound();
    setTransferNote('');
    setFeedback(
      isAr
        ? `تم تحويل ${formatMAD(amt, lang)} من ${PAYMENT_ACCOUNT_META[fromAccount].shortAr} إلى ${PAYMENT_ACCOUNT_META[toAccount].shortAr}`
        : `${formatMAD(amt, lang)} transférés de ${PAYMENT_ACCOUNT_META[fromAccount].shortFr} vers ${PAYMENT_ACCOUNT_META[toAccount].shortFr}`
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/60 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="wallet-modal-unfold bg-white dark:bg-[#111827] rounded-t-3xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 w-full max-w-2xl shadow-2xl overflow-hidden max-h-[92vh] flex flex-col"
        dir={isAr ? 'rtl' : 'ltr'}
      >
        {/* Header */}
        <div className="px-5 py-4 bg-gradient-to-r from-[#0B1F2E] via-[#0D3138] to-[#0A2E2A] text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-emerald-500/20 border border-emerald-400/35 flex items-center justify-center shrink-0">
              <Wallet className="w-5 h-5 text-emerald-300" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-extrabold truncate">
                {isAr
                  ? 'الحسابات، التغذية الخارجية والسحوبات'
                  : 'Comptes, Alimentations & Retraits Bancaires'}
              </h2>
              <p className="text-[11px] text-emerald-200 font-mono tabular-nums truncate">
                {isAr
                  ? `المتاح: ${formatMAD(soldeRestant, lang)} · كاش: ${formatMAD(
                      currentBreakdown.especes,
                      lang
                    )}${extraIncome > 0 ? ` · +تحويلات: ${formatMAD(extraIncome, lang)}` : ''}`
                  : `Dispo : ${formatMAD(soldeRestant, lang)} · Cash : ${formatMAD(
                      currentBreakdown.especes,
                      lang
                    )}${extraIncome > 0 ? ` · +Hors sal.: ${formatMAD(extraIncome, lang)}` : ''}`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={isAr ? 'إغلاق' : 'Fermer'}
            className="tactile-touch w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="px-3 sm:px-4 pt-3 pb-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1220] grid grid-cols-2 sm:grid-cols-5 gap-1.5 text-[11px] sm:text-xs">
          <button
            type="button"
            onClick={() => {
              playTapSound();
              setActiveTab('balances');
            }}
            className={`tactile-touch min-h-[38px] py-2 px-2 rounded-xl font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              activeTab === 'balances'
                ? 'bg-teal-700 text-white shadow-2xs'
                : 'bg-white dark:bg-[#111827] text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
            }`}
          >
            <Wallet className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{isAr ? 'الأرصدة' : 'Soldes'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              playTapSound();
              setActiveTab('funding');
            }}
            className={`tactile-touch min-h-[38px] py-2 px-2 rounded-xl font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              activeTab === 'funding'
                ? 'bg-emerald-600 text-white shadow-2xs'
                : 'bg-white dark:bg-[#111827] text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
            }`}
          >
            <PlusCircle className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{isAr ? 'تغذية خارجية' : 'Alimenter'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              playTapSound();
              setActiveTab('bank_to_envelope');
            }}
            className={`tactile-touch min-h-[38px] py-2 px-2 rounded-xl font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              activeTab === 'bank_to_envelope'
                ? 'bg-amber-600 text-white shadow-2xs'
                : 'bg-white dark:bg-[#111827] text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
            }`}
          >
            <ArrowDownToLine className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{isAr ? 'سحب وتتبع' : 'Retraits & Suivi'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              playTapSound();
              setActiveTab('transfer');
            }}
            className={`tactile-touch min-h-[38px] py-2 px-2 rounded-xl font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              activeTab === 'transfer'
                ? 'bg-sky-600 text-white shadow-2xs'
                : 'bg-white dark:bg-[#111827] text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
            }`}
          >
            <ArrowRightLeft className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{isAr ? 'تحويل داخلي' : 'Virement'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              playTapSound();
              setActiveTab('analytics');
            }}
            className={`tactile-touch min-h-[38px] py-2 px-2 rounded-xl font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer col-span-2 sm:col-span-1 ${
              activeTab === 'analytics'
                ? 'bg-slate-900 dark:bg-teal-700 text-white shadow-2xs'
                : 'bg-white dark:bg-[#111827] text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
            }`}
          >
            <PieChart className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{isAr ? 'تحليل' : 'Analyse'}</span>
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-4 sm:p-5 overflow-y-auto flex-1 space-y-4">
          {feedback && (
            <div className="validation-pop p-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-xs font-bold flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{feedback}</span>
              </div>
              <button
                type="button"
                onClick={() => setFeedback('')}
                className="text-emerald-700/70 hover:text-emerald-900 dark:text-emerald-300/70 cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* TAB 1: BALANCES & SPLIT */}
          {activeTab === 'balances' && (
            <form key="balances" onSubmit={handleSaveBalances} className="nav-anim-tab-panel space-y-4">
              <div className="grid grid-cols-1 gap-3">
                {PAYMENT_ACCOUNT_ORDER.map((src) => {
                  const meta = PAYMENT_ACCOUNT_META[src];
                  const valStr =
                    src === 'especes' ? especesVal : src === 'cih' ? cihVal : attijariVal;
                  const setVal =
                    src === 'especes'
                      ? setEspecesVal
                      : src === 'cih'
                      ? setCihVal
                      : setAttijariVal;
                  const num = parseAmountSafe(valStr);
                  const sharePct =
                    draftSum > 0 ? Math.max(0, Math.round((num / draftSum) * 100)) : 0;

                  return (
                    <div
                      key={src}
                      className={`p-4 rounded-2xl border ${meta.bgSoftClass} ${meta.borderClass} space-y-2.5`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="w-8 h-8 rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-700 flex items-center justify-center">
                            {getAccountIcon(src)}
                          </span>
                          <div>
                            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                              {isAr ? meta.titleAr : meta.titleFr}
                            </h3>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                              {sharePct}% {isAr ? 'من مجموع الحسابات' : 'du total'}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 flex-wrap">
                          <button
                            type="button"
                            onClick={() => {
                              playTapSound();
                              setFundTargetAccount(src);
                              setActiveTab('funding');
                            }}
                            className="tactile-touch px-2.5 py-1 rounded-lg bg-emerald-600/10 hover:bg-emerald-600/20 border border-emerald-500/30 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 transition-colors cursor-pointer inline-flex items-center gap-1"
                          >
                            <PlusCircle className="w-3 h-3" />
                            <span>{isAr ? 'تغذية' : 'Alimenter'}</span>
                          </button>

                          {(src === 'attijari' || src === 'cih') && (
                            <button
                              type="button"
                              onClick={() => {
                                playTapSound();
                                setWithdrawBank(src);
                                setActiveTab('bank_to_envelope');
                              }}
                              className="tactile-touch px-2.5 py-1 rounded-lg bg-amber-600/10 hover:bg-amber-600/20 border border-amber-500/30 text-[11px] font-bold text-amber-800 dark:text-amber-300 transition-colors cursor-pointer inline-flex items-center gap-1"
                            >
                              <ArrowDownToLine className="w-3 h-3" />
                              <span>{isAr ? 'سحب' : 'Retrait'}</span>
                            </button>
                          )}

                          {!isMatched && (
                            <button
                              type="button"
                              onClick={() => handleAssignDiffTo(src)}
                              className="tactile-touch px-2.5 py-1 rounded-lg bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-teal-700 dark:text-emerald-400 hover:border-teal-500 transition-colors cursor-pointer"
                            >
                              {isAr ? 'موازنة هنا' : 'Ajuster ici'}
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="relative">
                        <input
                          type="text"
                          inputMode="decimal"
                          value={valStr}
                          onChange={(e) => setVal(e.target.value)}
                          className="w-full ps-3.5 pe-14 py-2.5 rounded-xl bg-white dark:bg-[#090E17] border border-slate-200 dark:border-slate-700 font-mono tabular-nums font-black text-lg text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-600"
                        />
                        <span className="absolute end-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400 pointer-events-none">
                          MAD
                        </span>
                      </div>

                      <div className="w-full h-1.5 rounded-full bg-white/70 dark:bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${meta.barClass}`}
                          style={{ width: `${Math.min(100, sharePct)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Sum vs Available Solde Check */}
              <div
                className={`p-3.5 rounded-2xl border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                  isMatched
                    ? 'bg-emerald-50/80 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                    : 'bg-amber-50/80 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200'
                }`}
              >
                <div className="flex items-center gap-2">
                  {isMatched ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                  )}
                  <div className="font-mono tabular-nums">
                    <span className="font-sans font-bold block">
                      {isAr
                        ? `مجموع الحسابات: ${formatMAD(draftSum, lang)}`
                        : `Total comptes : ${formatMAD(draftSum, lang)}`}
                    </span>
                    {!isMatched && (
                      <span className="text-[11px]">
                        {isAr
                          ? `الفارق عن رصيد التطبيق: ${
                              diffFromAppSolde > 0 ? '+' : ''
                            }${formatMAD(diffFromAppSolde, lang)}`
                          : `Écart avec le solde app : ${
                              diffFromAppSolde > 0 ? '+' : ''
                            }${formatMAD(diffFromAppSolde, lang)}`}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => {
                      playTapSound();
                      setActiveTab('funding');
                    }}
                    className="tactile-touch inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-600 text-white text-[11px] font-bold cursor-pointer"
                  >
                    <PlusCircle className="w-3 h-3" />
                    <span>{isAr ? 'تغذية خارجية' : 'Alimenter'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      playTapSound();
                      setActiveTab('bank_to_envelope');
                    }}
                    className="tactile-touch inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-amber-600 text-white text-[11px] font-bold cursor-pointer"
                  >
                    <ArrowDownToLine className="w-3 h-3" />
                    <span>{isAr ? 'سحب وتتبع' : 'Retraits'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleResetDefaultSplit}
                    className="tactile-touch inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:border-teal-500 cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>{isAr ? 'توزيع تلقائي' : 'Répartir auto'}</span>
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={onClose}
                  className="tactile-touch px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  {isAr ? 'إلغاء' : 'Annuler'}
                </button>
                <button
                  type="submit"
                  className="tactile-touch px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#0F766E] to-[#059669] hover:brightness-110 text-white text-xs font-extrabold flex items-center gap-1.5 shadow-sm cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                  <span>{isAr ? 'حفظ أرصدة الحسابات' : 'Enregistrer les soldes'}</span>
                </button>
              </div>
            </form>
          )}

          {/* TAB 2: EXTERNAL FUNDING (VIREMENT REÇU HORS SALAIRE) */}
          {activeTab === 'funding' && (
            <div key="funding" className="nav-anim-tab-panel space-y-4">
              <form onSubmit={handleExecuteAccountFunding} className="space-y-4">
                <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-900 dark:text-emerald-200 leading-relaxed">
                  {isAr
                    ? `استقبل أي تحويل مالي خارج الأجرة الشهرية (${formatMAD(
                        currentBudget.salary,
                        lang
                      )}) مباشرة في التجاري أو CIH أو الكاش. يزيد الرصيد المتاح والحساب المستهدف مع إبقاء الأجرة الأساسية واضحة ومنفصلة.`
                    : `Alimentez Attijari, CIH ou Espèces via un virement reçu hors salaire (prime, remboursement, soutien familial…). Votre salaire de base (${formatMAD(
                        currentBudget.salary,
                        lang
                      )}) reste intact tandis que vos ressources disponibles augmentent.`}
                </div>

                {/* 1. Target Account */}
                <div className="space-y-1.5">
                  <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-300">
                    {isAr ? '1. الحساب المستفيد من التحويل' : '1. Compte crédité'}
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {(['attijari', 'cih', 'especes'] as PaymentAccountSource[]).map((accKey) => {
                      const meta = PAYMENT_ACCOUNT_META[accKey];
                      const active = fundTargetAccount === accKey;
                      const bal = currentBreakdown[accKey] || 0;
                      return (
                        <button
                          key={accKey}
                          type="button"
                          onClick={() => {
                            playTapSound();
                            setFundTargetAccount(accKey);
                          }}
                          className={`tactile-touch p-2.5 sm:p-3 rounded-2xl border text-start transition-all cursor-pointer ${
                            active
                              ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                              : 'bg-slate-50 dark:bg-[#090E17] border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-[11px] sm:text-xs font-black truncate">
                              {isAr ? meta.shortAr : meta.shortFr}
                            </span>
                            {accKey === 'especes' ? (
                              <Banknote className="w-3.5 h-3.5 opacity-80 shrink-0" />
                            ) : (
                              <Landmark className="w-3.5 h-3.5 opacity-80 shrink-0" />
                            )}
                          </div>
                          <p
                            className={`text-xs sm:text-sm font-black font-mono tabular-nums mt-1 ${
                              active ? 'text-emerald-100' : 'text-slate-600 dark:text-slate-400'
                            }`}
                          >
                            {formatMAD(bal, lang)}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 2. Amount + Presets */}
                <div className="space-y-1.5">
                  <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-300">
                    {isAr ? '2. مبلغ التحويل الوارد (MAD)' : '2. Montant reçu (MAD)'}
                  </label>
                  <div className="flex flex-wrap gap-1.5 mb-1.5">
                    {[100, 250, 500, 1000, 1500, 2000, 3000].map((v) => (
                      <button
                        key={v}
                        type="button"
                        onClick={() => {
                          playTapSound();
                          setFundAmount(String(v));
                        }}
                        className={`tactile-touch px-3 py-1 rounded-xl text-xs font-mono font-bold border cursor-pointer ${
                          fundAmount === String(v)
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        +{v}
                      </button>
                    ))}
                  </div>
                  <div className="relative">
                    <input
                      type="text"
                      inputMode="decimal"
                      required
                      value={fundAmount}
                      onChange={(e) => setFundAmount(e.target.value)}
                      className="w-full ps-3.5 pe-14 py-2.5 rounded-xl bg-[#F5F7FA] dark:bg-[#090E17] border border-slate-200 dark:border-slate-700 font-mono tabular-nums font-black text-xl text-slate-900 dark:text-white focus:ring-2 focus:ring-emerald-600 outline-none"
                    />
                    <span className="absolute end-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                      MAD
                    </span>
                  </div>
                </div>

                {/* 3. Category, Source Label & Date/Time */}
                <div className="space-y-2.5 p-3.5 rounded-2xl bg-slate-50 dark:bg-[#090E17] border border-slate-200 dark:border-slate-800">
                  <div className="space-y-1.5">
                    <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-300">
                      {isAr ? '3. نوع ومصدر التحويل' : '3. Origine & libellé du virement'}
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {EXTERNAL_CATEGORY_ORDER.map((cat) => {
                        const meta = EXTERNAL_TRANSFER_CATEGORY_META[cat];
                        const active = fundCategory === cat;
                        return (
                          <button
                            key={cat}
                            type="button"
                            onClick={() => {
                              playTapSound();
                              setFundCategory(cat);
                            }}
                            className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold border transition-colors cursor-pointer ${
                              active
                                ? 'bg-teal-700 text-white border-teal-700'
                                : 'bg-white dark:bg-[#111827] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                            }`}
                          >
                            {isAr ? meta.ar : meta.fr}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <div className="sm:col-span-1">
                      <input
                        type="text"
                        value={fundSourceLabel}
                        onChange={(e) => setFundSourceLabel(e.target.value)}
                        placeholder={
                          isAr
                            ? 'المُرسِل / الجهة (مثال: تعويض، أخ...)'
                            : 'Émetteur (ex : Prime, Client...)'
                        }
                        className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-emerald-600"
                      />
                    </div>
                    <div>
                      <input
                        type="date"
                        value={fundDate}
                        onChange={(e) => setFundDate(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-700 text-xs font-mono font-bold text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-emerald-600"
                      />
                    </div>
                    <div>
                      <input
                        type="time"
                        value={fundTime}
                        onChange={(e) => setFundTime(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-700 text-xs font-mono font-bold text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-emerald-600"
                      />
                    </div>
                  </div>

                  <input
                    type="text"
                    value={fundNote}
                    onChange={(e) => setFundNote(e.target.value)}
                    placeholder={
                      isAr
                        ? 'ملاحظة اختيارية (مثال: مرجع التحويل البنكي)...'
                        : 'Note optionnelle (ex : Référence virement)...'
                    }
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-200 outline-none focus:ring-2 focus:ring-emerald-600"
                  />

                  {currentBudget.items.length > 0 && (
                    <div className="pt-1 space-y-2">
                      <label className="flex items-start gap-2 text-xs cursor-pointer">
                        <input
                          type="checkbox"
                          checked={fundLinkEnvelope}
                          onChange={(e) => setFundLinkEnvelope(e.target.checked)}
                          className="w-4 h-4 mt-0.5 accent-emerald-600 rounded"
                        />
                        <span className="text-slate-700 dark:text-slate-200 leading-snug">
                          <strong className="font-extrabold">
                            {isAr
                              ? 'تعزيز مخصص ظرف معين بهذا المبلغ أيضاً (اختياري)'
                              : 'Renforcer également une enveloppe avec ce montant (optionnel)'}
                          </strong>
                        </span>
                      </label>
                      {fundLinkEnvelope && (
                        <select
                          value={fundTargetItemId}
                          onChange={(e) => setFundTargetItemId(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white"
                        >
                          {currentBudget.items.map((it) => (
                            <option key={it.id} value={it.id}>
                              {it.name} ({formatMAD(it.allocatedAmount, lang)})
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                  )}
                </div>

                {/* Live Before / After Preview */}
                {parsedFundAmount > 0 && (
                  <div className="p-3 rounded-2xl bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 grid grid-cols-2 gap-2 text-[11px] font-mono tabular-nums">
                    <div>
                      <span className="font-sans font-bold text-slate-600 dark:text-slate-300 block">
                        {isAr
                          ? `${PAYMENT_ACCOUNT_META[fundTargetAccount].shortAr} بعد التغذية:`
                          : `${PAYMENT_ACCOUNT_META[fundTargetAccount].shortFr} après crédit :`}
                      </span>
                      <strong className="text-emerald-700 dark:text-emerald-300 text-xs">
                        {formatMAD(
                          (currentBreakdown[fundTargetAccount] || 0) + parsedFundAmount,
                          lang
                        )}
                      </strong>
                    </div>
                    <div className="text-end">
                      <span className="font-sans font-bold text-slate-600 dark:text-slate-300 block">
                        {isAr ? 'إجمالي الموارد المتاحة:' : 'Ressources totales du mois :'}
                      </span>
                      <strong className="text-teal-700 dark:text-teal-300 text-xs">
                        {formatMAD(totalResources + parsedFundAmount, lang)}
                      </strong>
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={parsedFundAmount <= 0}
                  className="tactile-touch w-full h-11 rounded-2xl bg-gradient-to-r from-[#0F766E] to-[#059669] hover:brightness-110 disabled:opacity-40 text-white text-xs sm:text-sm font-black flex items-center justify-center gap-2 shadow-sm cursor-pointer"
                >
                  <PlusCircle className="w-4 h-4" />
                  <span>
                    {isAr
                      ? 'تأكيد تغذية الحساب بالتحويل الخارجي'
                      : 'Créditer le compte (Hors salaire)'}
                  </span>
                </button>
              </form>

              {/* External Funding History */}
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-800 dark:text-slate-200">
                    <History className="w-3.5 h-3.5 text-emerald-600" />
                    <span>
                      {isAr
                        ? 'سجل التحويلات المستلمة خارج الأجرة'
                        : 'Historique des virements reçus hors salaire'}
                    </span>
                  </div>
                  <span className="text-xs font-mono font-black text-emerald-700 dark:text-emerald-400">
                    +{formatMAD(extraIncome, lang)} ({extraTransfers.length})
                  </span>
                </div>

                {extraTransfers.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400 py-3 text-center rounded-xl bg-slate-50 dark:bg-[#090E17] border border-dashed border-slate-200 dark:border-slate-800">
                    {isAr
                      ? 'لم تُسجَّل أي تحويلات خارجية لهذا الشهر بعد.'
                      : 'Aucun virement hors salaire enregistré pour ce mois.'}
                  </p>
                ) : (
                  <div className="space-y-1.5 max-h-56 overflow-y-auto">
                    {extraTransfers.map((tr) => {
                      const catMeta = EXTERNAL_TRANSFER_CATEGORY_META[tr.category];
                      const accMeta = PAYMENT_ACCOUNT_META[tr.targetAccount];
                      return (
                        <div
                          key={tr.id}
                          className="px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#090E17] border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-extrabold text-slate-900 dark:text-white truncate">
                                {tr.sourceLabel}
                              </span>
                              <span
                                className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold ${
                                  catMeta?.badgeClass || ''
                                }`}
                              >
                                {isAr ? catMeta?.ar : catMeta?.fr}
                              </span>
                              <span className="px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300">
                                ← {isAr ? accMeta.shortAr : accMeta.shortFr}
                              </span>
                            </div>
                            <p className="text-[10.5px] text-slate-500 font-mono truncate">
                              {tr.date} · {tr.time}
                              {tr.note ? ` · ${tr.note}` : ''}
                            </p>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <span className="font-mono font-black text-emerald-700 dark:text-emerald-400">
                              +{formatMAD(tr.amount, lang)}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleRemoveFundingTransfer(tr.id)}
                              title={isAr ? 'حذف التحويل وإرجاع الرصيد' : 'Supprimer et annuler'}
                              aria-label={isAr ? 'حذف' : 'Supprimer'}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: BANK WITHDRAWALS & TRACKING (RETRAITS & SUIVI BANCAIRE) */}
          {activeTab === 'bank_to_envelope' && (
            <div key="bank_to_envelope" className="nav-anim-tab-panel space-y-4">
              <form onSubmit={handleExecuteBankWithdrawal} className="space-y-4">
                {/* Mode Toggle: Standalone ATM Withdrawal vs Envelope-Directed */}
                <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-slate-100 dark:bg-[#090E17] border border-slate-200 dark:border-slate-800 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      playTapSound();
                      setWithdrawMode('general_atm');
                    }}
                    className={`py-2 px-2.5 rounded-xl font-extrabold transition-all cursor-pointer ${
                      withdrawMode === 'general_atm'
                        ? 'bg-white dark:bg-[#111827] text-amber-700 dark:text-amber-300 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {isAr ? 'سحب نقدي عام (GAB / وكالة)' : 'Retrait libre (GAB → Cash)'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      playTapSound();
                      setWithdrawMode('to_envelope');
                    }}
                    className={`py-2 px-2.5 rounded-xl font-extrabold transition-all cursor-pointer ${
                      withdrawMode === 'to_envelope'
                        ? 'bg-white dark:bg-[#111827] text-emerald-700 dark:text-emerald-300 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {isAr ? 'سحب موجّه لظرف محدد' : 'Retrait dirigé → Enveloppe'}
                  </button>
                </div>

                {/* 1. Source Bank Selection */}
                <div className="space-y-1.5">
                  <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-300">
                    {isAr ? '1. اختر الحساب البنكي المصدر' : '1. Banque source'}
                  </label>
                  <div className="grid grid-cols-2 gap-2.5">
                    {(['attijari', 'cih'] as const).map((bankKey) => {
                      const meta = PAYMENT_ACCOUNT_META[bankKey];
                      const active = withdrawBank === bankKey;
                      const bal = currentBreakdown[bankKey] || 0;
                      return (
                        <button
                          key={bankKey}
                          type="button"
                          onClick={() => {
                            playTapSound();
                            setWithdrawBank(bankKey);
                          }}
                          className={`tactile-touch p-3 rounded-2xl border text-start transition-all cursor-pointer ${
                            active
                              ? 'bg-amber-600 text-white border-amber-600 shadow-sm'
                              : 'bg-slate-50 dark:bg-[#090E17] border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-black">
                              {isAr ? meta.shortAr : meta.shortFr}
                            </span>
                            <Landmark className="w-4 h-4 opacity-80" />
                          </div>
                          <p
                            className={`text-sm font-black font-mono tabular-nums mt-1 ${
                              active ? 'text-amber-100' : 'text-slate-600 dark:text-slate-400'
                            }`}
                          >
                            {formatMAD(bal, lang)}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 2. Channel + Optional Target Envelope */}
                <div className="space-y-2">
                  <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-300">
                    {isAr ? '2. وسيلة السحب' : '2. Canal de retrait'}
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {WITHDRAWAL_CHANNEL_ORDER.map((ch) => {
                      const active = withdrawChannel === ch;
                      return (
                        <button
                          key={ch}
                          type="button"
                          onClick={() => {
                            playTapSound();
                            setWithdrawChannel(ch);
                          }}
                          className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold border transition-colors cursor-pointer ${
                            active
                              ? 'bg-slate-900 dark:bg-amber-600 text-white border-slate-900 dark:border-amber-600'
                              : 'bg-slate-50 dark:bg-[#090E17] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          {isAr
                            ? BANK_WITHDRAWAL_CHANNEL_META[ch].ar
                            : BANK_WITHDRAWAL_CHANNEL_META[ch].fr}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {withdrawMode === 'to_envelope' && (
                  <div className="space-y-1.5">
                    <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-300">
                      {isAr ? 'الظرف المالي المستهدف لتوجيه السيولة' : 'Enveloppe cible'}
                    </label>
                    <div className="relative">
                      <Layers className="w-4 h-4 text-emerald-600 dark:text-emerald-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <select
                        value={targetEnvelopeId}
                        onChange={(e) => setTargetEnvelopeId(e.target.value)}
                        required={withdrawMode === 'to_envelope'}
                        className="w-full ps-9 pe-3 py-2.5 rounded-xl bg-[#F5F7FA] dark:bg-[#090E17] border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-bold text-slate-900 dark:text-white focus:ring-2 focus:ring-emerald-600 outline-none"
                      >
                        {currentBudget.items.length === 0 && (
                          <option value="">
                            {isAr ? 'لا توجد أظرفة بعد في هذا الشهر' : 'Aucune enveloppe ce mois'}
                          </option>
                        )}
                        {currentBudget.items.map((item) => (
                          <option key={item.id} value={item.id}>
                            {item.name} ({formatMAD(item.allocatedAmount, lang)})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}

                {/* 3. Amount + Quick Chips */}
                <div className="space-y-1.5">
                  <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-300">
                    {isAr ? '3. المبلغ المسحوب كسيولة (MAD)' : '3. Montant retiré en espèces (MAD)'}
                  </label>
                  <div className="flex flex-wrap gap-1.5 mb-1.5">
                    {[100, 200, 500, 1000, 1500, 2000].map((v) => (
                      <button
                        key={v}
                        type="button"
                        onClick={() => {
                          playTapSound();
                          setWithdrawAmount(String(v));
                        }}
                        className={`tactile-touch px-3 py-1.5 rounded-xl text-xs font-mono font-bold border cursor-pointer ${
                          withdrawAmount === String(v)
                            ? 'bg-amber-600 text-white border-amber-600'
                            : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {v}
                      </button>
                    ))}
                  </div>
                  <div className="relative">
                    <input
                      type="text"
                      inputMode="decimal"
                      required
                      value={withdrawAmount}
                      onChange={(e) => setWithdrawAmount(e.target.value)}
                      className="w-full ps-3.5 pe-14 py-2.5 rounded-xl bg-[#F5F7FA] dark:bg-[#090E17] border border-slate-200 dark:border-slate-700 font-mono tabular-nums font-black text-xl text-slate-900 dark:text-white focus:ring-2 focus:ring-amber-600 outline-none"
                    />
                    <span className="absolute end-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                      MAD
                    </span>
                  </div>
                </div>

                {/* Date/Time + Optional Boost + Note */}
                <div className="p-3 rounded-2xl bg-slate-50 dark:bg-[#090E17] border border-slate-200 dark:border-slate-800 space-y-2.5">
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="date"
                      value={withdrawDate}
                      onChange={(e) => setWithdrawDate(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-700 text-xs font-mono font-bold text-slate-900 dark:text-white"
                    />
                    <input
                      type="time"
                      value={withdrawTime}
                      onChange={(e) => setWithdrawTime(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-700 text-xs font-mono font-bold text-slate-900 dark:text-white"
                    />
                  </div>

                  {withdrawMode === 'to_envelope' && (
                    <label className="flex items-start gap-2.5 text-xs cursor-pointer">
                      <input
                        type="checkbox"
                        checked={boostAllocation}
                        onChange={(e) => setBoostAllocation(e.target.checked)}
                        className="w-4 h-4 mt-0.5 accent-emerald-600 rounded"
                      />
                      <span className="text-slate-700 dark:text-slate-200 leading-snug">
                        <strong className="block font-extrabold">
                          {isAr
                            ? 'رفع مخصص الظرف تلقائياً بمبلغ السحب'
                            : 'Augmenter l’allocation de l’enveloppe du montant retiré'}
                        </strong>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                          {isAr
                            ? 'اتركه غير مفعل إذا كان الظرف مخصصاً أصلاً وتريد فقط توفير السيولة النقدية له في جيبك.'
                            : 'Laissez décoché si l’enveloppe est déjà budgétée et que vous retirez juste du cash.'}
                        </span>
                      </span>
                    </label>
                  )}

                  <input
                    type="text"
                    value={withdrawNote}
                    onChange={(e) => setWithdrawNote(e.target.value)}
                    placeholder={
                      isAr
                        ? 'ملاحظة (مثال: سحب شباك القرب / رقم العملية)...'
                        : 'Note (ex : DAB Maarif, courses semaine)...'
                    }
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-200 outline-none focus:ring-2 focus:ring-amber-600"
                  />
                </div>

                {/* Live Preview Strip + Low-Balance Warning */}
                {parsedWithdrawAmount > 0 && (
                  <div className="space-y-2">
                    {parsedWithdrawAmount > (currentBreakdown[withdrawBank] || 0) && (
                      <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-[11px] font-bold flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4 shrink-0" />
                        <span>
                          {isAr
                            ? `تنبيه: مبلغ السحب أكبر من الرصيد المسجل حالياً في ${PAYMENT_ACCOUNT_META[withdrawBank].shortAr}`
                            : `Attention : montant supérieur au solde actuel sur ${PAYMENT_ACCOUNT_META[withdrawBank].shortFr}`}
                        </span>
                      </div>
                    )}
                    <div className="p-3 rounded-2xl bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800 grid grid-cols-2 gap-2 text-[11px] font-mono tabular-nums">
                      <div>
                        <span className="font-sans font-bold text-slate-600 dark:text-slate-300 block">
                          {isAr
                            ? `${PAYMENT_ACCOUNT_META[withdrawBank].shortAr} بعد السحب:`
                            : `${PAYMENT_ACCOUNT_META[withdrawBank].shortFr} après :`}
                        </span>
                        <strong className="text-sky-700 dark:text-sky-300 text-xs">
                          {formatMAD(
                            (currentBreakdown[withdrawBank] || 0) - parsedWithdrawAmount,
                            lang
                          )}
                        </strong>
                      </div>
                      <div className="text-end">
                        <span className="font-sans font-bold text-slate-600 dark:text-slate-300 block">
                          {isAr ? 'السيولة النقدية (Espèces) بعد السحب:' : 'Espèces après :'}
                        </span>
                        <strong className="text-emerald-700 dark:text-emerald-300 text-xs">
                          {formatMAD((currentBreakdown.especes || 0) + parsedWithdrawAmount, lang)}
                        </strong>
                      </div>
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={!canSubmitWithdraw}
                  className="tactile-touch w-full h-11 rounded-2xl bg-gradient-to-r from-[#D97706] to-[#B45309] hover:brightness-110 disabled:opacity-40 text-white text-xs sm:text-sm font-black flex items-center justify-center gap-2 shadow-sm cursor-pointer"
                >
                  <ArrowDownToLine className="w-4 h-4" />
                  <span>
                    {withdrawMode === 'to_envelope'
                      ? isAr
                        ? 'تأكيد السحب للسيولة وتوجيهها للظرف'
                        : 'Confirmer le retrait vers l’enveloppe'
                      : isAr
                      ? 'تأكيد تسجيل السحب البنكي إلى الكاش'
                      : 'Enregistrer le retrait bancaire → Espèces'}
                  </span>
                </button>
              </form>

              {/* BANK WITHDRAWALS TRACKING DASHBOARD (SUIVI DES RETRAITS BANCAIRES) */}
              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-800 dark:text-slate-200">
                    <SlidersHorizontal className="w-3.5 h-3.5 text-amber-600" />
                    <span>
                      {isAr ? 'متابعة وتتبّع السحوبات البنكية' : 'Suivi des retraits bancaires'}
                    </span>
                  </div>

                  {/* Scope toggle: This month vs All months */}
                  <div className="flex items-center gap-1 bg-slate-100 dark:bg-[#090E17] p-0.5 rounded-xl border border-slate-200 dark:border-slate-800 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setTrackingScope('month')}
                      className={`px-2 py-1 rounded-lg font-bold cursor-pointer ${
                        trackingScope === 'month'
                          ? 'bg-white dark:bg-[#111827] text-slate-900 dark:text-white shadow-2xs'
                          : 'text-slate-500'
                      }`}
                    >
                      {isAr ? 'هذا الشهر' : 'Ce mois'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setTrackingScope('all')}
                      className={`px-2 py-1 rounded-lg font-bold cursor-pointer ${
                        trackingScope === 'all'
                          ? 'bg-white dark:bg-[#111827] text-slate-900 dark:text-white shadow-2xs'
                          : 'text-slate-500'
                      }`}
                    >
                      {isAr ? 'كل الشهور' : 'Tout l’historique'}
                    </button>
                  </div>
                </div>

                {/* Summary KPI cards */}
                <div className="grid grid-cols-3 gap-2 text-[11px]">
                  <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#090E17] border border-slate-200 dark:border-slate-800">
                    <span className="text-slate-500 dark:text-slate-400 block font-bold">
                      {isAr ? 'مجموع السحوبات' : 'Total retiré'}
                    </span>
                    <strong className="font-mono tabular-nums text-xs sm:text-sm font-black text-slate-900 dark:text-white">
                      {formatMAD(withdrawalStats.totalAmount, lang)}
                    </strong>
                    <span className="block text-[10px] text-slate-400 font-mono">
                      {withdrawalStats.count} {isAr ? 'عملية' : 'retrait(s)'}
                    </span>
                  </div>

                  <div className="p-2.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200/70 dark:border-amber-800/50">
                    <span className="text-amber-700 dark:text-amber-300 block font-bold">
                      Attijari
                    </span>
                    <strong className="font-mono tabular-nums text-xs sm:text-sm font-black text-amber-800 dark:text-amber-200">
                      {formatMAD(withdrawalStats.attijariTotal, lang)}
                    </strong>
                    <span className="block text-[10px] text-amber-600/80 dark:text-amber-400/80 font-mono">
                      {withdrawalStats.attijariCount} {isAr ? 'سحب' : 'fois'}
                    </span>
                  </div>

                  <div className="p-2.5 rounded-xl bg-sky-50/70 dark:bg-sky-950/25 border border-sky-200/70 dark:border-sky-800/50">
                    <span className="text-sky-700 dark:text-sky-300 block font-bold">CIH Bank</span>
                    <strong className="font-mono tabular-nums text-xs sm:text-sm font-black text-sky-800 dark:text-sky-200">
                      {formatMAD(withdrawalStats.cihTotal, lang)}
                    </strong>
                    <span className="block text-[10px] text-sky-600/80 dark:text-sky-400/80 font-mono">
                      {withdrawalStats.cihCount} {isAr ? 'سحب' : 'fois'}
                    </span>
                  </div>
                </div>

                {/* Bank filter + Search */}
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1">
                    {(['all', 'attijari', 'cih'] as const).map((bk) => (
                      <button
                        key={bk}
                        type="button"
                        onClick={() => setTrackingBankFilter(bk)}
                        className={`px-2.5 py-1 rounded-xl text-[11px] font-bold border cursor-pointer ${
                          trackingBankFilter === bk
                            ? 'bg-slate-900 dark:bg-teal-700 text-white border-transparent'
                            : 'bg-white dark:bg-[#090E17] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {bk === 'all'
                          ? isAr
                            ? 'الكل'
                            : 'Toutes'
                          : bk === 'attijari'
                          ? 'Attijari'
                          : 'CIH'}
                      </button>
                    ))}
                  </div>
                  <div className="relative flex-1 min-w-[140px]">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute start-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={trackingSearch}
                      onChange={(e) => setTrackingSearch(e.target.value)}
                      placeholder={
                        isAr ? 'بحث بالملاحظة أو الظرف...' : 'Filtrer note, enveloppe, canal...'
                      }
                      className="w-full ps-8 pe-3 py-1.5 rounded-xl bg-slate-50 dark:bg-[#090E17] border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-amber-600"
                    />
                  </div>
                </div>

                {/* Full Scrollable Tracking List */}
                {filteredWithdrawals.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center rounded-xl bg-slate-50 dark:bg-[#090E17] border border-dashed border-slate-200 dark:border-slate-800">
                    {isAr
                      ? 'لا توجد سحوبات بنكية مسجلة مطابقة للفلتر الحالي.'
                      : 'Aucun retrait bancaire enregistré pour ce filtre.'}
                  </p>
                ) : (
                  <div className="space-y-1.5 max-h-64 overflow-y-auto">
                    {filteredWithdrawals.map((log) => {
                      const channelInfo = log.channel
                        ? BANK_WITHDRAWAL_CHANNEL_META[log.channel]
                        : null;
                      return (
                        <div
                          key={log.id}
                          className="px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#090E17] border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span
                                className={`px-1.5 py-0.5 rounded-md text-[10px] font-black ${
                                  log.fromBank === 'attijari'
                                    ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                                    : 'bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300'
                                }`}
                              >
                                {isAr
                                  ? PAYMENT_ACCOUNT_META[log.fromBank].shortAr
                                  : PAYMENT_ACCOUNT_META[log.fromBank].shortFr}
                              </span>
                              <span className="font-bold text-slate-900 dark:text-white truncate">
                                → {log.targetItemName ? log.targetItemName : isAr ? 'سيولة نقدية (Cash)' : 'Espèces (Cash)'}
                              </span>
                              {channelInfo && (
                                <span className="px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">
                                  {isAr ? channelInfo.ar : channelInfo.fr}
                                </span>
                              )}
                            </div>
                            <p className="text-[10.5px] text-slate-500 font-mono truncate">
                              {log.date} · {log.time}
                              {log.boostAllocation
                                ? isAr
                                  ? ' · +مخصص الظرف'
                                  : ' · +Allocation'
                                : ''}
                              {log.note ? ` · ${log.note}` : ''}
                            </p>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <span className="font-mono font-black text-emerald-700 dark:text-emerald-400">
                              +{formatMAD(log.amount, lang)}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleRemoveWithdrawalLog(log)}
                              title={isAr ? 'حذف السحب وإرجاع المبلغ للبنك' : 'Annuler le retrait'}
                              aria-label={isAr ? 'حذف' : 'Supprimer'}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 4: INTER-ACCOUNT TRANSFER / ATM WITHDRAWAL */}
          {activeTab === 'transfer' && (
            <form key="transfer" onSubmit={handleExecuteTransfer} className="nav-anim-tab-panel space-y-4">
              <div className="p-3.5 rounded-2xl bg-sky-50 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800 text-xs text-sky-900 dark:text-sky-200 leading-relaxed">
                {isAr
                  ? 'تحويل مباشر بين حساباتك (Espèces ↔ CIH ↔ التجاري) بدون ربط بظرف معين أو تغيير إجمالي مصاريف الشهر.'
                  : 'Virement direct entre Espèces, CIH et Attijari sans affecter vos dépenses mensuelles.'}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    {isAr ? 'من حساب' : 'Compte source'}
                  </label>
                  <select
                    value={fromAccount}
                    onChange={(e) => setFromAccount(e.target.value as PaymentAccountSource)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F5F7FA] dark:bg-[#090E17] border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white"
                  >
                    {PAYMENT_ACCOUNT_ORDER.map((src) => (
                      <option key={src} value={src}>
                        {isAr ? PAYMENT_ACCOUNT_META[src].shortAr : PAYMENT_ACCOUNT_META[src].shortFr}{' '}
                        ({formatMAD(currentBreakdown[src], lang)})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    {isAr ? 'إلى حساب' : 'Compte destination'}
                  </label>
                  <select
                    value={toAccount}
                    onChange={(e) => setToAccount(e.target.value as PaymentAccountSource)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F5F7FA] dark:bg-[#090E17] border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white"
                  >
                    {PAYMENT_ACCOUNT_ORDER.map((src) => (
                      <option key={src} value={src}>
                        {isAr ? PAYMENT_ACCOUNT_META[src].shortAr : PAYMENT_ACCOUNT_META[src].shortFr}{' '}
                        ({formatMAD(currentBreakdown[src], lang)})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  {isAr ? 'المبلغ المراد تحويله (MAD)' : 'Montant à transférer (MAD)'}
                </label>
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {[100, 200, 500, 1000].map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => {
                        playTapSound();
                        setTransferAmount(String(v));
                      }}
                      className={`tactile-touch px-3 py-1 rounded-xl text-xs font-mono font-bold border cursor-pointer ${
                        transferAmount === String(v)
                          ? 'bg-sky-600 text-white border-sky-600'
                          : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {v}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  inputMode="decimal"
                  required
                  value={transferAmount}
                  onChange={(e) => setTransferAmount(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F5F7FA] dark:bg-[#090E17] border border-slate-200 dark:border-slate-700 font-mono tabular-nums font-black text-xl text-slate-900 dark:text-white"
                />
              </div>

              {isBankToCashTransfer && (
                <label className="flex items-center gap-2 p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={recordTransferAsWithdrawal}
                    onChange={(e) => setRecordTransferAsWithdrawal(e.target.checked)}
                    className="w-4 h-4 accent-amber-600 rounded"
                  />
                  <span className="font-bold">
                    {isAr
                      ? 'تسجيل هذا التحويل أيضاً في سجل تتبع السحوبات البنكية'
                      : 'Enregistrer aussi dans le suivi des retraits bancaires'}
                  </span>
                </label>
              )}

              <div>
                <input
                  type="text"
                  value={transferNote}
                  onChange={(e) => setTransferNote(e.target.value)}
                  placeholder={isAr ? 'ملاحظة اختيارية للتحويل...' : 'Note optionnelle...'}
                  className="w-full px-3.5 py-2 rounded-xl bg-[#F5F7FA] dark:bg-[#090E17] border border-slate-200 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-200 outline-none focus:ring-2 focus:ring-sky-600"
                />
              </div>

              {fromAccount === toAccount && (
                <p className="text-xs font-bold text-rose-600 dark:text-rose-400">
                  {isAr ? 'يرجى اختيار حسابين مختلفين' : 'Veuillez choisir deux comptes distincts'}
                </p>
              )}

              <button
                type="submit"
                disabled={fromAccount === toAccount || parsedTransfer <= 0}
                className="tactile-touch w-full h-11 rounded-2xl bg-sky-600 hover:bg-sky-500 disabled:opacity-40 text-white text-xs font-extrabold flex items-center justify-center gap-2 transition-all cursor-pointer"
              >
                <ArrowRightLeft className="w-4 h-4" />
                <span>{isAr ? 'تنفيذ التحويل بين الحسابات' : 'Exécuter le virement'}</span>
              </button>

              {accountTransfers.length > 0 && (
                <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
                  <div className="flex items-center justify-between text-xs font-extrabold text-slate-800 dark:text-slate-200">
                    <span className="flex items-center gap-1.5">
                      <History className="w-3.5 h-3.5 text-sky-600" />
                      <span>
                        {isAr ? 'سجل التحويلات الداخلية هذا الشهر' : 'Historique des virements internes'}
                      </span>
                    </span>
                    <span className="font-mono text-sky-600 dark:text-sky-400">
                      {accountTransfers.length}
                    </span>
                  </div>
                  <div className="space-y-1.5 max-h-44 overflow-y-auto">
                    {accountTransfers.map((tr) => (
                      <div
                        key={tr.id}
                        className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#090E17] border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900 dark:text-white truncate">
                            {isAr
                              ? `${PAYMENT_ACCOUNT_META[tr.fromAccount].shortAr} ← ${PAYMENT_ACCOUNT_META[tr.toAccount].shortAr}`
                              : `${PAYMENT_ACCOUNT_META[tr.fromAccount].shortFr} → ${PAYMENT_ACCOUNT_META[tr.toAccount].shortFr}`}
                          </div>
                          <p className="text-[10.5px] text-slate-500 font-mono truncate">
                            {tr.date} · {tr.time}
                            {tr.note ? ` · ${tr.note}` : ''}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-mono font-black text-sky-700 dark:text-sky-400">
                            {formatMAD(tr.amount, lang)}
                          </span>
                          {onDeleteAccountTransfer && (
                            <button
                              type="button"
                              onClick={() => {
                                playDeleteSound();
                                onDeleteAccountTransfer(tr.id);
                              }}
                              title={isAr ? 'إلغاء التحويل' : 'Annuler le virement'}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </form>
          )}

          {/* TAB 5: ACCOUNT ANALYTICS SUMMARY */}
          {activeTab === 'analytics' && (
            <div key="analytics" className="nav-anim-tab-panel space-y-3">
              {PAYMENT_ACCOUNT_ORDER.map((src) => {
                const meta = PAYMENT_ACCOUNT_META[src];
                const spentInfo = spendingByAccount[src];
                const balance = currentBreakdown[src];
                const fundedAmt = extraFundingByAccount[src] || 0;
                const withdrawnFromBank =
                  src === 'attijari' || src === 'cih'
                    ? withdrawalLogs
                        .filter((w) => w.monthId === currentBudget.id && w.fromBank === src)
                        .reduce((s, w) => s + (Number(w.amount) || 0), 0)
                    : 0;
                const spentShare =
                  totalSpent > 0 ? Math.round((spentInfo.total / totalSpent) * 100) : 0;

                return (
                  <div
                    key={src}
                    className="p-4 rounded-2xl bg-slate-50 dark:bg-[#090E17] border border-slate-200 dark:border-slate-800 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        {getAccountIcon(src)}
                        <span className="text-sm font-extrabold text-slate-900 dark:text-white">
                          {isAr ? meta.titleAr : meta.titleFr}
                        </span>
                      </div>
                      <span className={`text-sm font-black font-mono tabular-nums ${meta.textClass}`}>
                        {formatMAD(balance, lang)}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] pt-1.5 border-t border-slate-200/70 dark:border-slate-800">
                      <div>
                        <span className="text-slate-500 dark:text-slate-400 block">
                          {isAr ? 'المصروف منه' : 'Dépensé'}
                        </span>
                        <strong className="font-mono tabular-nums text-rose-600 dark:text-rose-400">
                          {formatMAD(spentInfo.total, lang)}
                        </strong>
                      </div>
                      <div>
                        <span className="text-slate-500 dark:text-slate-400 block">
                          {isAr ? 'العمليات' : 'Opérations'}
                        </span>
                        <strong className="font-mono tabular-nums text-slate-900 dark:text-white">
                          {spentInfo.count} ({spentShare}%)
                        </strong>
                      </div>
                      <div>
                        <span className="text-slate-500 dark:text-slate-400 block">
                          {isAr ? 'تغذية خارجية' : 'Hors salaire'}
                        </span>
                        <strong className="font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                          +{formatMAD(fundedAmt, lang)}
                        </strong>
                      </div>
                      <div className="sm:text-end">
                        <span className="text-slate-500 dark:text-slate-400 block">
                          {src === 'especes'
                            ? isAr
                              ? 'تمويل بالسحب'
                              : 'Retraits reçus'
                            : isAr
                            ? 'سحوبات منه'
                            : 'Retraits GAB'}
                        </span>
                        <strong className="font-mono tabular-nums text-amber-700 dark:text-amber-300">
                          {src === 'especes'
                            ? `+${formatMAD(
                                withdrawalLogs
                                  .filter((w) => w.monthId === currentBudget.id)
                                  .reduce((s, w) => s + (Number(w.amount) || 0), 0),
                                lang
                              )}`
                            : formatMAD(withdrawnFromBank, lang)}
                        </strong>
                      </div>
                    </div>

                    <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${meta.barClass}`}
                        style={{ width: `${Math.max(spentInfo.total > 0 ? 4 : 0, spentShare)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
