import {
  BudgetItem,
  DailyExpense,
  EnvelopeCategory,
  MonthBudget,
  CustomWeekConfig,
  SoldeBreakdown,
  PaymentAccountSource,
  CategoryMeta,
  ExpenseNatureCategory,
  StandardExpenseNature,
  OPEN_EXPENSE_NATURES,
  OPEN_EXPENSE_NATURE_ORDER,
  PaydayArrivalMode,
  PaydayRolloverAction,
  AccountFundingTransfer,
  ExternalTransferCategory,
} from '../types/budget';
import { BankWithdrawalChannel, BankWithdrawalLog } from '../types/newFeatures';
import { Language, TRANSLATIONS } from '../i18n/translations';

export const PAYMENT_ACCOUNT_META: Record<
  PaymentAccountSource,
  {
    id: PaymentAccountSource;
    titleAr: string;
    shortAr: string;
    titleFr: string;
    shortFr: string;
    dotClass: string;
    textClass: string;
    bgSoftClass: string;
    borderClass: string;
    barClass: string;
  }
> = {
  especes: {
    id: 'especes',
    titleAr: 'نقدي (Espèces)',
    shortAr: 'نقدي Espèces',
    titleFr: 'Espèces (Cash)',
    shortFr: 'Espèces',
    dotClass: 'bg-emerald-500',
    textClass: 'text-emerald-700 dark:text-emerald-400',
    bgSoftClass: 'bg-emerald-50/70 dark:bg-emerald-950/35',
    borderClass: 'border-emerald-200 dark:border-emerald-800/60',
    barClass: 'bg-emerald-600 dark:bg-emerald-500',
  },
  cih: {
    id: 'cih',
    titleAr: 'بنك CIH Bank',
    shortAr: 'CIH Bank',
    titleFr: 'CIH Bank',
    shortFr: 'CIH Bank',
    dotClass: 'bg-sky-500',
    textClass: 'text-sky-700 dark:text-sky-400',
    bgSoftClass: 'bg-sky-50/70 dark:bg-sky-950/35',
    borderClass: 'border-sky-200 dark:border-sky-800/60',
    barClass: 'bg-sky-600 dark:bg-sky-500',
  },
  attijari: {
    id: 'attijari',
    titleAr: 'التجاري وفا بنك (Attijari)',
    shortAr: 'التجاري Attijari',
    titleFr: 'Attijariwafa Bank',
    shortFr: 'Attijari',
    dotClass: 'bg-amber-500',
    textClass: 'text-amber-700 dark:text-amber-400',
    bgSoftClass: 'bg-amber-50/70 dark:bg-amber-950/35',
    borderClass: 'border-amber-200 dark:border-amber-800/60',
    barClass: 'bg-amber-500 dark:bg-amber-400',
  },
};

export const PAYMENT_ACCOUNT_ORDER: PaymentAccountSource[] = ['especes', 'cih', 'attijari'];

export function getPaymentSourceLabel(
  source: PaymentAccountSource | undefined,
  lang: Language = 'ar',
  compact = false
): string {
  const key: PaymentAccountSource =
    source === 'cih' || source === 'attijari' || source === 'especes' ? source : 'especes';
  const meta = PAYMENT_ACCOUNT_META[key];
  if (lang === 'fr') return compact ? meta.shortFr : meta.titleFr;
  return compact ? meta.shortAr : meta.titleAr;
}

export function getBudgetExtraIncome(budget: MonthBudget | null | undefined): number {
  if (!budget || !Array.isArray(budget.extraTransfers)) return 0;
  const total = budget.extraTransfers.reduce((sum, tr) => {
    const amt = Number(tr?.amount);
    return Number.isFinite(amt) && amt > 0 ? sum + amt : sum;
  }, 0);
  return Number(total.toFixed(2));
}

export function getBudgetTotalResources(budget: MonthBudget | null | undefined): number {
  if (!budget) return 0;
  const baseSalary = Math.max(0, Number(budget.salary) || 0);
  return Number((baseSalary + getBudgetExtraIncome(budget)).toFixed(2));
}

export function getBudgetRemainingBalance(budget: MonthBudget | null | undefined): number {
  if (!budget) return 0;
  const spent = (budget.expenses || []).reduce((sum, exp) => {
    const amt = Number(exp?.amount);
    return Number.isFinite(amt) ? sum + amt : sum;
  }, 0);
  return Number((getBudgetTotalResources(budget) - spent).toFixed(2));
}

export function getSoldeBreakdown(budget: MonthBudget, totalSolde: number): SoldeBreakdown {
  const targetSolde = Number((Number.isFinite(totalSolde) ? totalSolde : 0).toFixed(2));
  if (budget.soldeBreakdown) {
    const sb = budget.soldeBreakdown;
    const prevEsp = Number(sb.especes) || 0;
    const prevAtt = Number(sb.attijari) || 0;
    const prevCih = Number(sb.cih) || 0;
    const currentSum = Number((prevEsp + prevAtt + prevCih).toFixed(2));
    if (Math.abs(currentSum - targetSolde) < 0.01) {
      return {
        especes: Number(prevEsp.toFixed(2)),
        attijari: Number(prevAtt.toFixed(2)),
        cih: Number(prevCih.toFixed(2)),
        lastUpdated: sb.lastUpdated,
      };
    }
    if (prevEsp >= 0 && prevAtt >= 0 && prevCih >= 0 && currentSum > 0 && targetSolde >= 0) {
      const ratio = targetSolde / currentSum;
      let esp = Math.round(prevEsp * ratio * 100) / 100;
      let att = Math.round(prevAtt * ratio * 100) / 100;
      let cih = Number((targetSolde - esp - att).toFixed(2));
      if (cih < 0) {
        const overflow = Number(Math.abs(cih).toFixed(2));
        if (att >= overflow) {
          att = Number((att - overflow).toFixed(2));
        } else {
          esp = Math.max(0, Number((esp - overflow).toFixed(2)));
        }
        cih = Number((targetSolde - esp - att).toFixed(2));
      }
      return {
        especes: Number(esp.toFixed(2)),
        attijari: Number(att.toFixed(2)),
        cih: Number(cih.toFixed(2)),
        lastUpdated: sb.lastUpdated,
      };
    }
    const delta = Number((targetSolde - currentSum).toFixed(2));
    return {
      especes: Number((prevEsp + delta).toFixed(2)),
      attijari: Number(prevAtt.toFixed(2)),
      cih: Number(prevCih.toFixed(2)),
      lastUpdated: sb.lastUpdated,
    };
  }

  if (targetSolde < 0) {
    return {
      especes: targetSolde,
      attijari: 0,
      cih: 0,
      lastUpdated: new Date().toISOString(),
    };
  }

  const safeTotal = Math.max(0, targetSolde);
  const esp = Math.round(safeTotal * 0.25 * 100) / 100;
  const att = Math.round(safeTotal * 0.50 * 100) / 100;
  const cih = Number((safeTotal - esp - att).toFixed(2));

  return {
    especes: Math.max(0, esp),
    attijari: Math.max(0, att),
    cih: Math.max(0, cih),
    lastUpdated: new Date().toISOString(),
  };
}

export function applyExpenseDeltaToBreakdown(
  budget: MonthBudget,
  totalSoldeAfter: number,
  source: PaymentAccountSource | undefined,
  deltaSpent: number
): SoldeBreakdown {
  const activeSource: PaymentAccountSource =
    source === 'cih' || source === 'attijari' || source === 'especes' ? source : 'especes';
  const safeAfter = Number(totalSoldeAfter) || 0;
  const safeDelta = Number(deltaSpent) || 0;
  const totalSoldeBefore = Number((safeAfter + safeDelta).toFixed(2));
  const base = getSoldeBreakdown(budget, totalSoldeBefore);

  return {
    ...base,
    [activeSource]: Number(((Number(base[activeSource]) || 0) - safeDelta).toFixed(2)),
    lastUpdated: new Date().toISOString(),
  };
}

export function applySalaryChangeToBreakdown(
  budget: MonthBudget,
  oldSalary: number,
  newSalary: number,
  totalSpent: number
): SoldeBreakdown {
  const safeNewSalary = Number.isFinite(Number(newSalary)) ? Number(newSalary) : 0;
  const safeSpent = Number.isFinite(Number(totalSpent)) ? Number(totalSpent) : 0;
  const totalResources = getBudgetTotalResources({ ...budget, salary: safeNewSalary });
  const targetSolde = Number((totalResources - safeSpent).toFixed(2));
  const sb = budget.soldeBreakdown;
  const existingSum = sb
    ? Number(((Number(sb.especes) || 0) + (Number(sb.attijari) || 0) + (Number(sb.cih) || 0)).toFixed(2))
    : 0;
  const oldTotalResources = (Number(oldSalary) || 0) + getBudgetExtraIncome(budget);

  const updated =
    !sb || oldTotalResources <= 0 || (existingSum <= 0 && targetSolde > 0)
      ? getSoldeBreakdown({ ...budget, soldeBreakdown: undefined }, targetSolde)
      : getSoldeBreakdown(budget, targetSolde);

  return {
    ...updated,
    lastUpdated: new Date().toISOString(),
  };
}

export function transferBetweenAccounts(
  breakdown: SoldeBreakdown,
  from: PaymentAccountSource,
  to: PaymentAccountSource,
  amount: number
): SoldeBreakdown {
  if (from === to || isNaN(amount) || amount <= 0) return breakdown;
  return {
    ...breakdown,
    [from]: Number(((breakdown[from] || 0) - amount).toFixed(2)),
    [to]: Number(((breakdown[to] || 0) + amount).toFixed(2)),
    lastUpdated: new Date().toISOString(),
  };
}

export interface BankWithdrawalInput {
  fromBank: 'cih' | 'attijari';
  amount: number;
  targetItemId?: string;
  boostAllocation?: boolean;
  channel?: BankWithdrawalChannel;
  date?: string;
  time?: string;
  note?: string;
}

export const BANK_WITHDRAWAL_CHANNEL_META: Record<
  BankWithdrawalChannel,
  { ar: string; fr: string }
> = {
  atm_gab: { ar: 'شباك آلي (GAB)', fr: 'Guichet DAB / GAB' },
  agency_counter: { ar: 'الوكالة البنكية', fr: 'Guichet agence' },
  cardless_express: { ar: 'سحب بدون بطاقة', fr: 'Sans carte' },
  other: { ar: 'طريقة أخرى', fr: 'Autre moyen' },
};

export function executeBankWithdrawalToCashAndEnvelope(
  budget: MonthBudget,
  input: BankWithdrawalInput
): {
  nextBudget: MonthBudget;
  targetItemName?: string;
  mode: 'general_atm' | 'to_envelope';
  safeAmount: number;
  dateLabel: string;
  timeLabel: string;
} | null {
  const safeAmount = Number(Number(input.amount).toFixed(2));
  if (!Number.isFinite(safeAmount) || safeAmount <= 0) return null;

  const targetItem = input.targetItemId
    ? budget.items.find((it) => it.id === input.targetItemId)
    : undefined;
  const mode: 'general_atm' | 'to_envelope' = targetItem ? 'to_envelope' : 'general_atm';

  const currentSolde = getBudgetRemainingBalance(budget);
  const currentBreakdown = getSoldeBreakdown(budget, currentSolde);
  const nextBreakdown = transferBetweenAccounts(
    currentBreakdown,
    input.fromBank,
    'especes',
    safeAmount
  );

  const now = new Date();
  const defaultDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
  const dateLabel =
    input.date && /^\d{4}-\d{2}-\d{2}$/.test(input.date.trim()) ? input.date.trim() : defaultDate;
  const defaultTime = `${String(now.getHours()).padStart(2, '0')}:${String(
    now.getMinutes()
  ).padStart(2, '0')}`;
  const timeLabel =
    input.time && /^\d{2}:\d{2}$/.test(input.time.trim()) ? input.time.trim() : defaultTime;

  const bankLabel = input.fromBank === 'cih' ? 'CIH Bank' : 'Attijari';
  const noteTag = `[سحب سيولة: +${safeAmount} د.م من ${bankLabel}${
    input.note?.trim() ? ` (${input.note.trim()})` : ''
  } · ${dateLabel}]`;
  const totalResources = getBudgetTotalResources(budget);

  const nextItems = targetItem
    ? budget.items.map((it) => {
        if (it.id !== targetItem.id) return it;
        const updatedNotes = it.notes ? `${noteTag}\n${it.notes}` : noteTag;
        if (input.boostAllocation) {
          const nextAllocated = Number(((it.allocatedAmount || 0) + safeAmount).toFixed(2));
          let nextWeekly = it.weeklyAllocation;
          if (it.isWeeklyFood && Array.isArray(it.weeklyAllocation) && it.weeklyAllocation.length === 4) {
            const perWeek = Number((safeAmount / 4).toFixed(2));
            const remWeek = Number((safeAmount - perWeek * 3).toFixed(2));
            nextWeekly = [
              Number((it.weeklyAllocation[0] + perWeek).toFixed(2)),
              Number((it.weeklyAllocation[1] + perWeek).toFixed(2)),
              Number((it.weeklyAllocation[2] + perWeek).toFixed(2)),
              Number((it.weeklyAllocation[3] + remWeek).toFixed(2)),
            ];
          }
          return {
            ...it,
            allocatedAmount: nextAllocated,
            percentage:
              totalResources > 0
                ? Number(((nextAllocated / totalResources) * 100).toFixed(2))
                : it.percentage,
            ...(nextWeekly ? { weeklyAllocation: nextWeekly } : {}),
            notes: updatedNotes,
          };
        }
        return {
          ...it,
          notes: updatedNotes,
        };
      })
    : budget.items;

  return {
    nextBudget: {
      ...budget,
      items: nextItems,
      soldeBreakdown: nextBreakdown,
    },
    targetItemName: targetItem?.name,
    mode,
    safeAmount,
    dateLabel,
    timeLabel,
  };
}

export function reverseBankWithdrawalOnBudget(
  budget: MonthBudget,
  log: BankWithdrawalLog
): MonthBudget {
  const safeAmount = Number(Number(log.amount).toFixed(2));
  if (!Number.isFinite(safeAmount) || safeAmount <= 0) return budget;

  const currentSolde = getBudgetRemainingBalance(budget);
  const currentBreakdown = getSoldeBreakdown(budget, currentSolde);
  const nextBreakdown = transferBetweenAccounts(
    currentBreakdown,
    'especes',
    log.fromBank,
    safeAmount
  );

  const totalResources = getBudgetTotalResources(budget);
  const nextItems =
    log.boostAllocation && log.targetItemId
      ? budget.items.map((it) => {
          if (it.id !== log.targetItemId) return it;
          const nextAllocated = Number(Math.max(0, (it.allocatedAmount || 0) - safeAmount).toFixed(2));
          return {
            ...it,
            allocatedAmount: nextAllocated,
            percentage:
              totalResources > 0
                ? Number(((nextAllocated / totalResources) * 100).toFixed(2))
                : it.percentage,
            ...(it.isWeeklyFood ? { weeklyAllocation: splitTotalEvenlyInto4(nextAllocated) } : {}),
          };
        })
      : budget.items;

  return {
    ...budget,
    items: nextItems,
    soldeBreakdown: nextBreakdown,
  };
}

export const EXTERNAL_TRANSFER_CATEGORY_META: Record<
  ExternalTransferCategory,
  { ar: string; fr: string; badgeClass: string }
> = {
  freelance_bonus: {
    ar: 'عمل حر / مكافأة',
    fr: 'Prime / Freelance',
    badgeClass: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300',
  },
  family_support: {
    ar: 'تحويل عائلي',
    fr: 'Virement familial',
    badgeClass: 'bg-sky-50 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300',
  },
  reimbursement: {
    ar: 'استرجاع مبلغ / سلف',
    fr: 'Remboursement',
    badgeClass: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300',
  },
  sale_refund: {
    ar: 'بيع غرض / استرداد',
    fr: 'Vente / Avoir',
    badgeClass: 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300',
  },
  other: {
    ar: 'تحويل خارجي آخر',
    fr: 'Autre virement reçu',
    badgeClass: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  },
};

export interface AccountFundingInput {
  targetAccount: PaymentAccountSource;
  amount: number;
  sourceLabel: string;
  category: ExternalTransferCategory;
  date?: string;
  time?: string;
  note?: string;
  targetItemId?: string;
  boostEnvelopeAllocation?: boolean;
}

export function executeAccountFundingTransfer(
  budget: MonthBudget,
  input: AccountFundingInput
): {
  nextBudget: MonthBudget;
  transfer: AccountFundingTransfer;
  boostedItemName?: string;
} | null {
  const safeAmount = Number(Number(input.amount).toFixed(2));
  if (!Number.isFinite(safeAmount) || safeAmount <= 0) return null;

  const targetAccount: PaymentAccountSource =
    input.targetAccount === 'cih' ||
    input.targetAccount === 'attijari' ||
    input.targetAccount === 'especes'
      ? input.targetAccount
      : 'attijari';

  const now = new Date();
  const defaultDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
  const dateLabel =
    input.date && /^\d{4}-\d{2}-\d{2}$/.test(input.date.trim()) ? input.date.trim() : defaultDate;
  const defaultTime = `${String(now.getHours()).padStart(2, '0')}:${String(
    now.getMinutes()
  ).padStart(2, '0')}`;
  const timeLabel =
    input.time && /^\d{2}:\d{2}$/.test(input.time.trim()) ? input.time.trim() : defaultTime;

  const currentSoldeBefore = getBudgetRemainingBalance(budget);
  const baseBreakdown = getSoldeBreakdown(budget, currentSoldeBefore);
  const nextBreakdown: SoldeBreakdown = {
    ...baseBreakdown,
    [targetAccount]: Number(((Number(baseBreakdown[targetAccount]) || 0) + safeAmount).toFixed(2)),
    lastUpdated: new Date().toISOString(),
  };

  const targetItem =
    input.targetItemId && input.boostEnvelopeAllocation
      ? budget.items.find((it) => it.id === input.targetItemId)
      : undefined;

  const transfer: AccountFundingTransfer = {
    id: `ext-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    monthId: budget.id,
    targetAccount,
    amount: safeAmount,
    sourceLabel:
      input.sourceLabel.trim() ||
      EXTERNAL_TRANSFER_CATEGORY_META[input.category]?.fr ||
      'Virement externe',
    category: input.category,
    date: dateLabel,
    time: timeLabel,
    note: input.note?.trim() || undefined,
    targetItemId: targetItem ? targetItem.id : undefined,
    boostEnvelopeAllocation: Boolean(targetItem && input.boostEnvelopeAllocation),
    createdAt: Date.now(),
  };

  const nextExtraTransfers = [transfer, ...(budget.extraTransfers || [])];
  const nextTotalResources = Number((getBudgetTotalResources(budget) + safeAmount).toFixed(2));

  const nextItems = targetItem
    ? budget.items.map((it) => {
        if (it.id !== targetItem.id) return it;
        const nextAllocated = Number(((it.allocatedAmount || 0) + safeAmount).toFixed(2));
        const noteTag = `[+تغذية خارجية ${safeAmount} د.م (${transfer.sourceLabel}) · ${dateLabel}]`;
        return {
          ...it,
          allocatedAmount: nextAllocated,
          percentage:
            nextTotalResources > 0
              ? Number(((nextAllocated / nextTotalResources) * 100).toFixed(2))
              : it.percentage,
          ...(it.isWeeklyFood ? { weeklyAllocation: splitTotalEvenlyInto4(nextAllocated) } : {}),
          notes: it.notes ? `${noteTag}\n${it.notes}` : noteTag,
        };
      })
    : budget.items;

  return {
    nextBudget: {
      ...budget,
      extraTransfers: nextExtraTransfers,
      items: nextItems,
      soldeBreakdown: nextBreakdown,
    },
    transfer,
    boostedItemName: targetItem?.name,
  };
}

export function reverseAccountFundingTransfer(
  budget: MonthBudget,
  transferId: string
): {
  nextBudget: MonthBudget;
  removedTransfer: AccountFundingTransfer;
} | null {
  const existing = (budget.extraTransfers || []).find((tr) => tr.id === transferId);
  if (!existing) return null;

  const safeAmount = Number(Number(existing.amount).toFixed(2));
  const currentSoldeBefore = getBudgetRemainingBalance(budget);
  const baseBreakdown = getSoldeBreakdown(budget, currentSoldeBefore);
  const nextBreakdown: SoldeBreakdown = {
    ...baseBreakdown,
    [existing.targetAccount]: Number(
      ((Number(baseBreakdown[existing.targetAccount]) || 0) - safeAmount).toFixed(2)
    ),
    lastUpdated: new Date().toISOString(),
  };

  const nextExtraTransfers = (budget.extraTransfers || []).filter((tr) => tr.id !== transferId);
  const nextTotalResources = Math.max(
    0,
    Number((getBudgetTotalResources(budget) - safeAmount).toFixed(2))
  );

  const nextItems =
    existing.boostEnvelopeAllocation && existing.targetItemId
      ? budget.items.map((it) => {
          if (it.id !== existing.targetItemId) return it;
          const nextAllocated = Number(
            Math.max(0, (it.allocatedAmount || 0) - safeAmount).toFixed(2)
          );
          return {
            ...it,
            allocatedAmount: nextAllocated,
            percentage:
              nextTotalResources > 0
                ? Number(((nextAllocated / nextTotalResources) * 100).toFixed(2))
                : it.percentage,
            ...(it.isWeeklyFood ? { weeklyAllocation: splitTotalEvenlyInto4(nextAllocated) } : {}),
          };
        })
      : budget.items;

  return {
    nextBudget: {
      ...budget,
      extraTransfers: nextExtraTransfers,
      items: nextItems,
      soldeBreakdown: nextBreakdown,
    },
    removedTransfer: existing,
  };
}

export function toWesternDigits(input: string): string {
  if (!input) return '';
  return String(input)
    .replace(/[\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (ch) => String(ch.charCodeAt(0) - 0x06f0))
    .replace(/\u066B/g, '.');
}

export function formatDateLatin(
  dateInput: Date | string | number,
  lang: Language = 'ar',
  options?: Intl.DateTimeFormatOptions
): string {
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(d.getTime())) return String(dateInput ?? '');
  const locale = lang === 'ar' ? 'ar-MA-u-nu-latn' : 'fr-FR';
  try {
    return toWesternDigits(d.toLocaleDateString(locale, options));
  } catch {
    return toWesternDigits(d.toLocaleDateString('fr-FR', options));
  }
}

export function formatDateTimeLatin(
  dateInput: Date | string | number,
  lang: Language = 'ar',
  options?: Intl.DateTimeFormatOptions
): string {
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(d.getTime())) return String(dateInput ?? '');
  const locale = lang === 'ar' ? 'ar-MA-u-nu-latn' : 'fr-FR';
  try {
    return toWesternDigits(d.toLocaleString(locale, options));
  } catch {
    return toWesternDigits(d.toLocaleString('fr-FR', options));
  }
}

export function formatTimeLatin(
  dateInput: Date | string | number = new Date(),
  includeSeconds = false
): string {
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(d.getTime())) return '';
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  if (!includeSeconds) return `${hh}:${mm}`;
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

export function formatMAD(amount: number, lang: Language = 'ar'): string {
  if (isNaN(amount) || amount === null || amount === undefined) {
    return lang === 'fr' ? '0,00 MAD' : '0.00 د.م';
  }
  const formatted = toWesternDigits(
    new Intl.NumberFormat('fr-FR', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount)
  );

  return lang === 'fr' ? `${formatted} MAD` : `${formatted} د.م`;
}

export function formatNumberOnly(amount: number): string {
  if (isNaN(amount) || amount === null || amount === undefined) return '0.00';
  return toWesternDigits(
    new Intl.NumberFormat('fr-FR', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount)
  );
}

export function getMonthLabel(year: number, month: number, lang: Language = 'ar'): string {
  const months = TRANSLATIONS[lang].monthsList;
  const name = months[month - 1] || `Mois ${month}`;
  return `${name} ${year}`;
}

export function getMonthId(year: number, month: number): string {
  const m = month.toString().padStart(2, '0');
  return `${year}-${m}`;
}

export function parseMonthId(monthId: string): { year: number; month: number } {
  const [yearStr, monthStr] = monthId.split('-');
  return {
    year: parseInt(yearStr, 10) || 2026,
    month: parseInt(monthStr, 10) || 10,
  };
}

export function calculateItemSpent(itemId: string, expenses: DailyExpense[]): number {
  return expenses
    .filter((e) => e.itemId === itemId)
    .reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
}

export function calculateCategoryAllocated(items: BudgetItem[], category: EnvelopeCategory): number {
  return items
    .filter((item) => item.category === category)
    .reduce((sum, item) => sum + (Number(item.allocatedAmount) || 0), 0);
}

export function calculateCategorySpent(
  items: BudgetItem[],
  expenses: DailyExpense[],
  category: EnvelopeCategory
): number {
  const itemIds = new Set(items.filter((i) => i.category === category).map((i) => i.id));
  return expenses
    .filter((e) => itemIds.has(e.itemId))
    .reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
}

export function calculateTotalAllocated(items: BudgetItem[]): number {
  return items.reduce((sum, item) => sum + (Number(item.allocatedAmount) || 0), 0);
}

export function calculateTotalSpent(expenses: DailyExpense[]): number {
  return expenses.reduce((sum, exp) => sum + (Number(exp.amount) || 0), 0);
}

export function calculateFixedAllocated(items: BudgetItem[]): number {
  return items
    .filter((i) => i.expenseType === 'fixed')
    .reduce((sum, i) => sum + (Number(i.allocatedAmount) || 0), 0);
}

export function calculateVariableAllocated(items: BudgetItem[]): number {
  return items
    .filter((i) => i.expenseType !== 'fixed')
    .reduce((sum, i) => sum + (Number(i.allocatedAmount) || 0), 0);
}

export function calculateFixedSpent(items: BudgetItem[], expenses: DailyExpense[]): number {
  const fixedIds = new Set(items.filter((i) => i.expenseType === 'fixed').map((i) => i.id));
  return expenses
    .filter((e) => fixedIds.has(e.itemId))
    .reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
}

export function calculateVariableSpent(items: BudgetItem[], expenses: DailyExpense[]): number {
  const variableIds = new Set(items.filter((i) => i.expenseType !== 'fixed').map((i) => i.id));
  // Any expense without an explicit fixed envelope (including direct/unlinked expenses) is variable
  return expenses
    .filter((e) => !e.itemId || variableIds.has(e.itemId) || !items.some((it) => it.id === e.itemId))
    .reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
}

export function isFixedBudgetItem(item?: Pick<BudgetItem, 'expenseType'> | null): boolean {
  return item?.expenseType === 'fixed';
}

export function isFixedExpenseRecord(
  expense: Pick<DailyExpense, 'itemId'>,
  items: BudgetItem[] = []
): boolean {
  if (!expense.itemId) return false;
  const linked = items.find((i) => i.id === expense.itemId);
  return linked?.expenseType === 'fixed';
}

/**
 * Total remaining unpaid amount reserved for fixed monthly commitments (rent, bills, loan installments, etc.).
 * Subtracted from total remaining balance before computing the safe daily variable ceiling.
 */
export function getUnpaidFixedReserved(budget: MonthBudget | null | undefined): number {
  if (!budget || !Array.isArray(budget.items)) return 0;
  const expenses = Array.isArray(budget.expenses) ? budget.expenses : [];
  const spentByItem: Record<string, number> = {};
  expenses.forEach((e) => {
    if (e.itemId) {
      spentByItem[e.itemId] = (spentByItem[e.itemId] || 0) + (Number(e.amount) || 0);
    }
  });
  return Number(
    budget.items
      .filter((it) => it.expenseType === 'fixed')
      .reduce((sum, it) => {
        const alloc = Math.max(0, Number(it.allocatedAmount) || 0);
        const spent = spentByItem[it.id] || 0;
        if (it.isPaid || (alloc > 0 && spent >= alloc)) return sum;
        return sum + Math.max(0, alloc - spent);
      }, 0)
      .toFixed(2)
  );
}

export interface VariableSafeDailyMetrics {
  totalRemaining: number;
  unpaidFixedReserved: number;
  discretionaryRemaining: number;
  todayVariableSpent: number;
  todayFixedSpent: number;
  todayTotalSpent: number;
  remainingDaysIncludingToday: number;
  computedDailyCap: number;
  effectiveDailyCap: number;
  remainingTodayAllowance: number;
  variableSpentTotal: number;
  fixedSpentTotal: number;
}

/**
 * Computes the safe daily spending ceiling strictly from discretionary/variable funds
 * (after reserving unpaid fixed commitments) and tracks today's variable spending separately
 * from fixed bill settlements.
 */
export function getVariableSafeDailyMetrics(
  budget: MonthBudget,
  lang: Language = 'ar',
  referenceDate: Date = new Date(),
  customDailyCap: number = 0
): VariableSafeDailyMetrics {
  const items = Array.isArray(budget.items) ? budget.items : [];
  const expenses = Array.isArray(budget.expenses) ? budget.expenses : [];
  const totalRemaining = getBudgetRemainingBalance(budget);
  const unpaidFixedReserved = getUnpaidFixedReserved(budget);
  const discretionaryRemaining = Number((totalRemaining - unpaidFixedReserved).toFixed(2));

  const todayStr = formatToDateStr(referenceDate);
  const todayExpenses = getTodayExpenses(budget, todayStr);
  let todayFixedSpent = 0;
  let todayVariableSpent = 0;
  todayExpenses.forEach((exp) => {
    const amt = Number(exp.amount) || 0;
    if (isFixedExpenseRecord(exp, items)) {
      todayFixedSpent += amt;
    } else {
      todayVariableSpent += amt;
    }
  });
  todayFixedSpent = Number(todayFixedSpent.toFixed(2));
  todayVariableSpent = Number(todayVariableSpent.toFixed(2));
  const todayTotalSpent = Number((todayFixedSpent + todayVariableSpent).toFixed(2));

  const countdown = getFinancialCountdown(budget, lang, referenceDate);
  const remainingDaysIncludingToday = Math.max(1, (countdown.daysRemainingInMonth || 0) + 1);
  const discretionaryBeforeToday = discretionaryRemaining + todayVariableSpent;
  const computedDailyCap = Math.max(0, discretionaryBeforeToday / remainingDaysIncludingToday);
  const effectiveDailyCap = customDailyCap > 0 ? customDailyCap : computedDailyCap;
  const remainingTodayAllowance = Number((effectiveDailyCap - todayVariableSpent).toFixed(2));

  return {
    totalRemaining,
    unpaidFixedReserved,
    discretionaryRemaining,
    todayVariableSpent,
    todayFixedSpent,
    todayTotalSpent,
    remainingDaysIncludingToday,
    computedDailyCap,
    effectiveDailyCap,
    remainingTodayAllowance,
    variableSpentTotal: calculateVariableSpent(items, expenses),
    fixedSpentTotal: calculateFixedSpent(items, expenses),
  };
}

// ---------- Open Classification Helpers (التصنيف المفتوح المستقل عن الأظرفة) ----------
const FOOD_DESC_REGEX =
  /سوق|سويقة|خضار|خضر|فواكه|هري|لحم|سمك|دجاج|خبز|حليب|فطور|غداء|عشاء|تغذ|أكل|مواد غذ|alimentation|nourriture|épicerie|souk|légumes|viande|poisson|pain|courses|supermarch/i;

export function detectNatureFromDescription(description?: string): StandardExpenseNature {
  const clean = String(description || '').toLowerCase();
  if (!clean) return 'divers';
  if (FOOD_DESC_REGEX.test(clean)) return 'food';
  if (/قهوة|كافي|سناك|مطعم|هدية|مناسب|عرس|طلاير|تسقيع|عطلة|سفر|ترفيه|لباس|ملابس|حلاق|café|loisir|resto|cadeau|vacances|vêtement/i.test(clean)) {
    return 'occasions_luxuries';
  }
  if (/كراء|إيجار|ماء|كهرباء|انترنت|أنترنت|ويفي|فايبر|هاتف|تعبئة|بنزين|إيسانص|طاكسي|نقل|موتور|صيدلية|دواء|طبيب|والدين|فواتير|loyer|eau|élec|wifi|internet|carburant|essence|taxi|pharmacie|parents|facture/i.test(clean)) {
    return 'essentials';
  }
  if (/دين|قسط|سلف|ادخار|توفير|شياطة|صندوق|dette|crédit|épargne|réserve/i.test(clean)) {
    return 'debts_savings';
  }
  return 'divers';
}

export function suggestNatureForEnvelope(item?: BudgetItem): StandardExpenseNature {
  if (!item) return 'divers';
  if (
    item.isWeeklyFood ||
    item.name.includes('التغذية') ||
    item.name.includes('أكل') ||
    item.name.toLowerCase().includes('alimentation') ||
    item.name.toLowerCase().includes('nourriture')
  ) {
    return 'food';
  }
  if (item.category === 'essentials') return 'essentials';
  if (item.category === 'occasions_luxuries') return 'occasions_luxuries';
  if (item.category === 'debts_savings') return 'debts_savings';
  return 'divers';
}

export function resolveExpenseNature(
  exp: DailyExpense,
  items: BudgetItem[] = []
): ExpenseNatureCategory {
  if (exp.expenseNature && String(exp.expenseNature).trim() !== '') {
    return exp.expenseNature;
  }
  if (exp.itemId) {
    const linked = items.find((it) => it.id === exp.itemId);
    if (linked) {
      if (
        linked.isWeeklyFood ||
        linked.name.includes('التغذية') ||
        linked.name.includes('أكل') ||
        linked.name.toLowerCase().includes('alimentation') ||
        linked.name.toLowerCase().includes('nourriture')
      ) {
        return 'food';
      }
      return linked.category;
    }
  }
  return detectNatureFromDescription(exp.description);
}

export function isFoodExpense(
  exp: DailyExpense,
  foodItem?: BudgetItem,
  items: BudgetItem[] = []
): boolean {
  if (exp.expenseNature) {
    return exp.expenseNature === 'food';
  }
  if (foodItem && exp.itemId) {
    return exp.itemId === foodItem.id;
  }
  if (exp.itemId && items.length > 0) {
    const linked = items.find((i) => i.id === exp.itemId);
    if (linked) {
      return Boolean(
        linked.isWeeklyFood ||
          linked.name.includes('التغذية') ||
          linked.name.includes('أكل') ||
          linked.name.toLowerCase().includes('alimentation')
      );
    }
  }
  return FOOD_DESC_REGEX.test(String(exp.description || ''));
}

export function getExpenseNatureMeta(
  nature: ExpenseNatureCategory,
  categoriesMeta: CategoryMeta[] = [],
  lang: Language = 'ar',
  customLabel?: string
): {
  id: string;
  label: string;
  shortLabel: string;
  emoji: string;
  textClass: string;
  bgSoftClass: string;
  borderClass: string;
  barClass: string;
} {
  if (nature in OPEN_EXPENSE_NATURES) {
    const meta = OPEN_EXPENSE_NATURES[nature as StandardExpenseNature];
    const baseLabel = lang === 'ar' ? meta.titleAr : meta.titleFr;
    const baseShort = lang === 'ar' ? meta.shortAr : meta.shortFr;
    const trimmedCustom = (customLabel || '').trim();
    return {
      id: meta.id,
      label: trimmedCustom ? `${baseLabel} · ${trimmedCustom}` : baseLabel,
      shortLabel: trimmedCustom ? `${baseShort}: ${trimmedCustom}` : baseShort,
      emoji: meta.emoji,
      textClass: meta.textClass,
      bgSoftClass: meta.bgSoftClass,
      borderClass: meta.borderClass,
      barClass: meta.barClass,
    };
  }
  const customCat = categoriesMeta.find((c) => (c.key || c.id) === nature);
  if (customCat) {
    const title = lang === 'ar' ? customCat.titleAr || customCat.title : customCat.titleFr || customCat.title;
    return {
      id: nature,
      label: title,
      shortLabel: title,
      emoji: '📁',
      textClass: customCat.color || 'text-teal-700 dark:text-teal-300',
      bgSoftClass: customCat.bgColor || 'bg-teal-50/75 dark:bg-teal-950/35',
      borderClass: customCat.borderColor || 'border-teal-200 dark:border-teal-800/60',
      barClass: customCat.barColor || 'bg-teal-600 dark:bg-teal-500',
    };
  }
  const fallback = OPEN_EXPENSE_NATURES.divers;
  const fallbackName = (customLabel || String(nature || '')).trim();
  return {
    id: String(nature || 'divers'),
    label: fallbackName || (lang === 'ar' ? fallback.titleAr : fallback.titleFr),
    shortLabel: fallbackName || (lang === 'ar' ? fallback.shortAr : fallback.shortFr),
    emoji: fallback.emoji,
    textClass: fallback.textClass,
    bgSoftClass: fallback.bgSoftClass,
    borderClass: fallback.borderClass,
    barClass: fallback.barClass,
  };
}

export function calculateOpenClassificationTotals(
  budget: MonthBudget,
  categoriesMeta: CategoryMeta[] = [],
  lang: Language = 'ar'
): {
  totalSpent: number;
  fromEnvelopesSpent: number;
  fromEnvelopesCount: number;
  directUnlinkedSpent: number;
  directUnlinkedCount: number;
  byNature: Record<string, { amount: number; count: number; label: string; emoji: string; barClass: string; textClass: string }>;
} {
  const items = budget.items || [];
  const itemsSet = new Set(items.map((i) => i.id));
  const byNature: Record<string, { amount: number; count: number; label: string; emoji: string; barClass: string; textClass: string }> = {};

  OPEN_EXPENSE_NATURE_ORDER.forEach((key) => {
    const m = OPEN_EXPENSE_NATURES[key];
    byNature[key] = {
      amount: 0,
      count: 0,
      label: lang === 'ar' ? m.shortAr : m.shortFr,
      emoji: m.emoji,
      barClass: m.barClass,
      textClass: m.textClass,
    };
  });

  let totalSpent = 0;
  let fromEnvelopesSpent = 0;
  let fromEnvelopesCount = 0;
  let directUnlinkedSpent = 0;
  let directUnlinkedCount = 0;

  (budget.expenses || []).forEach((exp) => {
    const amt = Number(exp.amount) || 0;
    totalSpent += amt;
    const isFromEnvelope = Boolean(exp.itemId && itemsSet.has(exp.itemId));
    if (isFromEnvelope) {
      fromEnvelopesSpent += amt;
      fromEnvelopesCount += 1;
    } else {
      directUnlinkedSpent += amt;
      directUnlinkedCount += 1;
    }

    const nature = resolveExpenseNature(exp, items);
    if (!byNature[nature]) {
      const m = getExpenseNatureMeta(nature, categoriesMeta, lang);
      byNature[nature] = {
        amount: 0,
        count: 0,
        label: m.shortLabel,
        emoji: m.emoji,
        barClass: m.barClass,
        textClass: m.textClass,
      };
    }
    byNature[nature].amount += amt;
    byNature[nature].count += 1;
  });

  return {
    totalSpent,
    fromEnvelopesSpent,
    fromEnvelopesCount,
    directUnlinkedSpent,
    directUnlinkedCount,
    byNature,
  };
}

export function calculateUnpaidDebts(items: BudgetItem[]): number {
  return items
    .filter((i) => i.category === 'debts_savings' && !i.name.includes('شياطة') && !i.name.includes('ادخار') && !i.name.toLowerCase().includes('épargne') && !i.isPaid)
    .reduce((sum, i) => sum + (i.allocatedAmount || 0), 0);
}

export function calculateSavingsBufferRemaining(items: BudgetItem[], expenses: DailyExpense[]): number {
  const savingsItem = items.find(
    (i) => i.name.includes('شياطة') || i.name.includes('ادخار') || i.name.toLowerCase().includes('épargne')
  );
  if (!savingsItem) return 0;
  const spent = calculateItemSpent(savingsItem.id, expenses);
  return Math.max(0, savingsItem.allocatedAmount - spent);
}

export function getFinancialCycleRange(
  year: number,
  month: number,
  startDay: number = 1,
  lang: Language = 'ar',
  cycleDirection: 'starts_on_payday' | 'ends_on_payday' = 'starts_on_payday'
): string {
  if (startDay === 1) {
    const monthName = TRANSLATIONS[lang].monthsList[month - 1].split(' ')[0];
    const daysInMonth = new Date(year, month, 0).getDate();
    return `1 - ${daysInMonth} ${monthName} ${year}`;
  }

  const endDay = Math.max(1, startDay - 1);
  if (cycleDirection === 'ends_on_payday') {
    const prevMonthNum = month === 1 ? 12 : month - 1;
    const prevMonthName = TRANSLATIONS[lang].monthsList[prevMonthNum - 1].split(' ')[0];
    const currMonthName = TRANSLATIONS[lang].monthsList[month - 1].split(' ')[0];
    return `${startDay} ${prevMonthName} → ${endDay} ${currMonthName}`;
  }

  // E.g. startDay = 25 (starts_on_payday)
  const currMonthName = TRANSLATIONS[lang].monthsList[month - 1].split(' ')[0];
  const nextMonthNum = month === 12 ? 1 : month + 1;
  const nextMonthName = TRANSLATIONS[lang].monthsList[nextMonthNum - 1].split(' ')[0];

  return `${startDay} ${currMonthName} → ${endDay} ${nextMonthName}`;
}


export interface FinancialWeekInfo {
  weekNumber: number; // 1, 2, 3, 4
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  startDay: number;
  endDay: number;
  startMonth: number;
  endMonth: number;
  label: string; // e.g. "25 - 31 أكتوبر" or "28 أكتوبر - 3 نونبر"
  isCurrent: boolean;
  daysCount: number;
}

export function padZero(n: number): string {
  return n < 10 ? `0${n}` : `${n}`;
}

export function formatToDateStr(d: Date): string {
  const y = d.getFullYear();
  const m = padZero(d.getMonth() + 1);
  const day = padZero(d.getDate());
  return `${y}-${m}-${day}`;
}

export function parseDateStrLocal(dateStr: string): Date {
  const parts = (dateStr || '').split('-').map(Number);
  if (parts.length === 3 && !isNaN(parts[0]) && !isNaN(parts[1]) && !isNaN(parts[2])) {
    return new Date(parts[0], parts[1] - 1, parts[2]);
  }
  return new Date(dateStr);
}

export function generateFinancialWeeksForCycle(
  cycleStartDate: Date,
  cycleEndDate: Date,
  lang: Language = 'ar',
  referenceDate: Date = new Date()
): FinancialWeekInfo[] {
  const refDateStr = formatToDateStr(referenceDate);
  const startMidnight = new Date(cycleStartDate.getFullYear(), cycleStartDate.getMonth(), cycleStartDate.getDate());
  const endMidnight = new Date(cycleEndDate.getFullYear(), cycleEndDate.getMonth(), cycleEndDate.getDate());
  const totalDays = Math.max(4, Math.round((endMidnight.getTime() - startMidnight.getTime()) / 86400000) + 1);

  let rawWeeks: Array<{ num: number; start: Date; end: Date }>;
  if (totalDays >= 24) {
    const w1Start = new Date(startMidnight);
    const w1End = new Date(w1Start);
    w1End.setDate(w1Start.getDate() + 6);

    const w2Start = new Date(w1End);
    w2Start.setDate(w1End.getDate() + 1);
    const w2End = new Date(w2Start);
    w2End.setDate(w2Start.getDate() + 6);

    const w3Start = new Date(w2End);
    w3Start.setDate(w2End.getDate() + 1);
    const w3End = new Date(w3Start);
    w3End.setDate(w3Start.getDate() + 6);

    const w4Start = new Date(w3End);
    w4Start.setDate(w3End.getDate() + 1);
    const w4End = new Date(endMidnight);

    rawWeeks = [
      { num: 1, start: w1Start, end: w1End },
      { num: 2, start: w2Start, end: w2End },
      { num: 3, start: w3Start, end: w3End },
      { num: 4, start: w4Start, end: w4End },
    ];
  } else {
    const baseSpan = Math.floor(totalDays / 4);
    let cursor = new Date(startMidnight);
    rawWeeks = [1, 2, 3, 4].map((num) => {
      const wStart = new Date(cursor);
      const wEnd =
        num === 4
          ? new Date(endMidnight)
          : new Date(wStart.getFullYear(), wStart.getMonth(), wStart.getDate() + Math.max(0, baseSpan - 1));
      cursor = new Date(wEnd.getFullYear(), wEnd.getMonth(), wEnd.getDate() + 1);
      return { num, start: wStart, end: wEnd };
    });
  }

  const monthsList = TRANSLATIONS[lang]?.monthsList || TRANSLATIONS.ar.monthsList;

  return rawWeeks.map(({ num, start, end }) => {
    const startStr = formatToDateStr(start);
    const endStr = formatToDateStr(end);
    const startDayNum = start.getDate();
    const endDayNum = end.getDate();
    const startMonthNum = start.getMonth() + 1;
    const endMonthNum = end.getMonth() + 1;

    const startMName = monthsList[start.getMonth()]?.split(' ')[0] || `M${startMonthNum}`;
    const endMName = monthsList[end.getMonth()]?.split(' ')[0] || `M${endMonthNum}`;

    let label: string;
    if (start.getMonth() === end.getMonth()) {
      label = `${startDayNum} - ${endDayNum} ${startMName}`;
    } else {
      label = `${startDayNum} ${startMName} - ${endDayNum} ${endMName}`;
    }

    const diffTime = Math.abs(end.getTime() - start.getTime());
    const daysCount = Math.round(diffTime / (1000 * 60 * 60 * 24)) + 1;
    const isCurrent = refDateStr >= startStr && refDateStr <= endStr;

    return {
      weekNumber: num,
      startDate: startStr,
      endDate: endStr,
      startDay: startDayNum,
      endDay: endDayNum,
      startMonth: startMonthNum,
      endMonth: endMonthNum,
      label,
      isCurrent,
      daysCount,
    };
  });
}

function makeSafeDate(year: number, month1Based: number, day: number): Date {
  // month1Based can be <= 0 or > 12 (e.g. month - 1 = 0 -> Dec previous year)
  const normalized = new Date(year, month1Based - 1, 1);
  const daysInTargetMonth = new Date(normalized.getFullYear(), normalized.getMonth() + 1, 0).getDate();
  const safeDay = Math.max(1, Math.min(day, daysInTargetMonth));
  return new Date(normalized.getFullYear(), normalized.getMonth(), safeDay);
}

/**
 * Calculates the 4 financial weeks aligned with paydayStartDay or user's customWeeks.
 */
export function getFinancialWeeks(
  year: number,
  month: number, // 1 to 12
  paydayStartDay: number = 1,
  lang: Language = 'ar',
  customWeeks?: CustomWeekConfig[],
  cycleDirection: 'starts_on_payday' | 'ends_on_payday' = 'starts_on_payday',
  referenceDate: Date = new Date(),
  customCycleStartDate?: string,
  customCycleEndDate?: string
): FinancialWeekInfo[] {
  // If custom weeks exist and are configured
  if (customWeeks && customWeeks.length === 4) {
    const refStr = formatToDateStr(referenceDate);
    return customWeeks.map((cw) => {
      const s = parseDateStrLocal(cw.startDate);
      const e = parseDateStrLocal(cw.endDate);
      const diffTime = Math.abs(e.getTime() - s.getTime());
      const daysCount = Math.round(diffTime / (1000 * 60 * 60 * 24)) + 1;
      const isCurrent = refStr >= cw.startDate && refStr <= cw.endDate;
      return {
        weekNumber: cw.weekNumber,
        startDate: cw.startDate,
        endDate: cw.endDate,
        startDay: s.getDate() || 1,
        endDay: e.getDate() || 1,
        startMonth: s.getMonth() + 1,
        endMonth: e.getMonth() + 1,
        label: cw.label,
        isCurrent,
        daysCount,
      };
    });
  }

  // If explicit custom period start/end dates are set on this financial month/period
  if (
    customCycleStartDate &&
    customCycleEndDate &&
    /^\d{4}-\d{2}-\d{2}$/.test(customCycleStartDate) &&
    /^\d{4}-\d{2}-\d{2}$/.test(customCycleEndDate) &&
    customCycleStartDate <= customCycleEndDate
  ) {
    const cStart = parseDateStrLocal(customCycleStartDate);
    const cEnd = parseDateStrLocal(customCycleEndDate);
    if (!isNaN(cStart.getTime()) && !isNaN(cEnd.getTime())) {
      return generateFinancialWeeksForCycle(cStart, cEnd, lang, referenceDate);
    }
  }

  const startDay = Math.max(1, Math.min(31, paydayStartDay || 1));
  if (startDay === 1) {
    const cycleStart = new Date(year, month - 1, 1);
    const cycleEnd = new Date(year, month, 0);
    return generateFinancialWeeksForCycle(cycleStart, cycleEnd, lang, referenceDate);
  }

  // Payday > 1 (safe clamping for short months like Feb / 30-day months)
  let cycleStart: Date;
  let cycleEnd: Date;

  if (cycleDirection === 'ends_on_payday') {
    cycleStart = makeSafeDate(year, month - 1, startDay);
    cycleEnd = makeSafeDate(year, month, Math.max(1, startDay - 1));
  } else {
    cycleStart = makeSafeDate(year, month, startDay);
    cycleEnd = makeSafeDate(year, month + 1, Math.max(1, startDay - 1));
  }

  return generateFinancialWeeksForCycle(cycleStart, cycleEnd, lang, referenceDate);
}

/**
 * Returns a readable date-range label for a MonthBudget (respecting customCycleStartDate/EndDate & per-month paydayStartDay).
 */
export function getBudgetCycleRangeLabel(
  budget: MonthBudget,
  lang: Language = 'ar'
): string {
  if (
    budget.customCycleStartDate &&
    budget.customCycleEndDate &&
    /^\d{4}-\d{2}-\d{2}$/.test(budget.customCycleStartDate) &&
    /^\d{4}-\d{2}-\d{2}$/.test(budget.customCycleEndDate) &&
    budget.customCycleStartDate <= budget.customCycleEndDate
  ) {
    const s = parseDateStrLocal(budget.customCycleStartDate);
    const e = parseDateStrLocal(budget.customCycleEndDate);
    const monthsList = TRANSLATIONS[lang]?.monthsList || TRANSLATIONS.ar.monthsList;
    const sM = monthsList[s.getMonth()]?.split(' ')[0] || `M${s.getMonth() + 1}`;
    const eM = monthsList[e.getMonth()]?.split(' ')[0] || `M${e.getMonth() + 1}`;
    return `${s.getDate()} ${sM} → ${e.getDate()} ${eM}`;
  }
  return getFinancialCycleRange(
    budget.year,
    budget.month,
    budget.paydayStartDay || 1,
    lang,
    budget.paydayCycleDirection || 'starts_on_payday'
  );
}

/**
 * Returns the currently active week for the given budget, ensuring that the current day (today)
 * is ALWAYS accurately included in the active week without any 1-day offset.
 */
export function getActiveFinancialWeek(
  budget: MonthBudget,
  lang: Language = 'ar',
  referenceDate: Date = new Date()
): { activeWeek: FinancialWeekInfo; allWeeks: FinancialWeekInfo[]; cycleRangeLabel: string } {
  const refStr = formatToDateStr(referenceDate);
  const monthsList = TRANSLATIONS[lang]?.monthsList || TRANSLATIONS.ar.monthsList;

  // If custom weeks exist and are configured (4 weeks)
  if (budget.customWeeks && budget.customWeeks.length === 4) {
    const allWeeks = getFinancialWeeks(
      budget.year,
      budget.month,
      budget.paydayStartDay || 1,
      lang,
      budget.customWeeks,
      budget.paydayCycleDirection,
      referenceDate,
      budget.customCycleStartDate,
      budget.customCycleEndDate
    );
    const match = allWeeks.find((w) => w.isCurrent);
    if (match) {
      const cycleRangeLabel = `${allWeeks[0].startDate} → ${allWeeks[3].endDate}`;
      return { activeWeek: match, allWeeks, cycleRangeLabel };
    }
    const fallback = refStr > allWeeks[3].endDate ? allWeeks[3] : allWeeks[0];
    const cycleRangeLabel = `${allWeeks[0].startDate} → ${allWeeks[3].endDate}`;
    return { activeWeek: fallback, allWeeks, cycleRangeLabel };
  }

  const payday = budget.paydayStartDay || 1;
  const direction = budget.paydayCycleDirection || 'starts_on_payday';
  const hasCustomDates = Boolean(
    budget.customCycleStartDate &&
      budget.customCycleEndDate &&
      budget.customCycleStartDate <= budget.customCycleEndDate
  );

  if (payday === 1 && !hasCustomDates) {
    const budgetWeeks = getFinancialWeeks(budget.year, budget.month, 1, lang, undefined, undefined, referenceDate);
    const directMatch = budgetWeeks.find((w) => w.isCurrent);
    const cycleRangeLabel = getFinancialCycleRange(budget.year, budget.month, 1, lang);
    if (directMatch) {
      return { activeWeek: directMatch, allWeeks: budgetWeeks, cycleRangeLabel };
    }
    const fallback = refStr > budgetWeeks[3].endDate ? budgetWeeks[3] : budgetWeeks[0];
    return { activeWeek: fallback, allWeeks: budgetWeeks, cycleRangeLabel };
  }

  // Payday > 1 or explicit custom period dates
  const budgetWeeks = getFinancialWeeks(
    budget.year,
    budget.month,
    payday,
    lang,
    undefined,
    direction,
    referenceDate,
    budget.customCycleStartDate,
    budget.customCycleEndDate
  );
  const firstStart = parseDateStrLocal(budgetWeeks[0].startDate);
  const lastEnd = parseDateStrLocal(budgetWeeks[3].endDate);
  const startMName = monthsList[firstStart.getMonth()]?.split(' ')[0] || `M${firstStart.getMonth() + 1}`;
  const endMName = monthsList[lastEnd.getMonth()]?.split(' ')[0] || `M${lastEnd.getMonth() + 1}`;
  const cycleRangeLabel = `${firstStart.getDate()} ${startMName} → ${lastEnd.getDate()} ${endMName}`;
  const directBudgetMatch = budgetWeeks.find((w) => w.isCurrent);
  if (directBudgetMatch) {
    return { activeWeek: directBudgetMatch, allWeeks: budgetWeeks, cycleRangeLabel };
  }

  const fallbackBudgetWeek = refStr > budgetWeeks[3].endDate ? budgetWeeks[3] : budgetWeeks[0];
  return { activeWeek: fallbackBudgetWeek, allWeeks: budgetWeeks, cycleRangeLabel };
}

export interface FinancialCountdownInfo {
  daysRemainingInMonth: number; // Days left from today until end of the financial month cycle (0 = last day)
  daysRemainingInWeek: number; // Days left from today until end of the active financial week (0 = last day)
  totalDaysInMonth: number;
  totalDaysInWeek: number;
  cycleStartDateStr: string;
  cycleEndDateStr: string;
  weekStartDateStr: string;
  weekEndDateStr: string;
  currentWeekNumber: number;
  isPastMonth: boolean;
  isFutureMonth: boolean;
  monthCountdownLabel: string;
  weekCountdownLabel: string;
}

/**
 * Computes exact days remaining until the end of the selected financial month
 * and the current active financial week (timezone-safe local midnight diff).
 */
export function getFinancialCountdown(
  budget: MonthBudget,
  lang: Language = 'ar',
  referenceDate: Date = new Date()
): FinancialCountdownInfo {
  const todayMidnight = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  );
  const todayStr = formatToDateStr(todayMidnight);

  // Get the viewed budget's cycle weeks first so viewing a past/future month reflects that month's cycle
  const viewedWeeks = getFinancialWeeks(
    budget.year,
    budget.month,
    budget.paydayStartDay || 1,
    lang,
    budget.customWeeks,
    budget.paydayCycleDirection || 'starts_on_payday',
    referenceDate,
    budget.customCycleStartDate,
    budget.customCycleEndDate
  );
  const cycleStartStr = budget.customCycleStartDate || viewedWeeks[0].startDate;
  const cycleEndStr = budget.customCycleEndDate || viewedWeeks[3].endDate;

  const isPastMonth = todayStr > cycleEndStr;
  const isFutureMonth = todayStr < cycleStartStr;

  const cycleStartDate = parseDateStrLocal(cycleStartStr);
  const cycleEndDate = parseDateStrLocal(cycleEndStr);
  cycleStartDate.setHours(0, 0, 0, 0);
  cycleEndDate.setHours(0, 0, 0, 0);

  const totalDaysInMonth = Math.max(
    1,
    Math.round((cycleEndDate.getTime() - cycleStartDate.getTime()) / 86400000) + 1
  );

  // Active financial week
  const { activeWeek } = getActiveFinancialWeek(budget, lang, referenceDate);
  const weekStartDate = parseDateStrLocal(activeWeek.startDate);
  const weekEndDate = parseDateStrLocal(activeWeek.endDate);
  weekStartDate.setHours(0, 0, 0, 0);
  weekEndDate.setHours(0, 0, 0, 0);

  const rawMonthDiff = Math.round((cycleEndDate.getTime() - todayMidnight.getTime()) / 86400000);
  const rawWeekDiff = Math.round((weekEndDate.getTime() - todayMidnight.getTime()) / 86400000);

  const daysRemainingInMonth = Math.max(0, rawMonthDiff);
  const daysRemainingInWeek = Math.max(0, rawWeekDiff);

  const formatDaysAr = (d: number) =>
    d === 0
      ? 'آخر يوم'
      : d === 1
      ? 'يوم واحد'
      : d === 2
      ? 'يومان'
      : d <= 10
      ? `${d} أيام`
      : `${d} يوماً`;

  const monthCountdownLabel = isPastMonth
    ? lang === 'ar'
      ? 'انتهى الشهر المالي'
      : 'Mois clôturé'
    : isFutureMonth
    ? lang === 'ar'
      ? `يبدأ بعد ${Math.max(1, Math.round((cycleStartDate.getTime() - todayMidnight.getTime()) / 86400000))} يوم`
      : `Dans ${Math.max(1, Math.round((cycleStartDate.getTime() - todayMidnight.getTime()) / 86400000))} j`
    : lang === 'ar'
    ? daysRemainingInMonth === 0
      ? 'آخر يوم في الشهر المالي'
      : `بقي ${formatDaysAr(daysRemainingInMonth)} لخروج الشهر`
    : daysRemainingInMonth === 0
    ? 'Dernier jour du mois'
    : `${daysRemainingInMonth} j avant fin du mois`;

  const weekCountdownLabel =
    lang === 'ar'
      ? daysRemainingInWeek === 0
        ? 'آخر يوم في الأسبوع'
        : `بقي ${formatDaysAr(daysRemainingInWeek)} للأسبوع`
      : daysRemainingInWeek === 0
      ? 'Dernier jour semaine'
      : `${daysRemainingInWeek} j avant fin sem.`;

  return {
    daysRemainingInMonth,
    daysRemainingInWeek,
    totalDaysInMonth,
    totalDaysInWeek: activeWeek.daysCount,
    cycleStartDateStr: cycleStartStr,
    cycleEndDateStr: cycleEndStr,
    weekStartDateStr: activeWeek.startDate,
    weekEndDateStr: activeWeek.endDate,
    currentWeekNumber: activeWeek.weekNumber,
    isPastMonth,
    isFutureMonth,
    monthCountdownLabel,
    weekCountdownLabel,
  };
}

export function getCurrentFinancialWeek(
  year: number,
  month: number,
  paydayStartDay: number = 1
): number {
  const weeks = getFinancialWeeks(year, month, paydayStartDay);
  const activeWeek = weeks.find((w) => w.isCurrent);
  if (activeWeek) return activeWeek.weekNumber;

  const todayStr = formatToDateStr(new Date());
  if (todayStr < weeks[0].startDate) return 1;
  return 4;
}

export function getWeekNumberFromDate(
  dateStr: string,
  year?: number,
  month?: number,
  paydayStartDay: number = 1,
  customWeeks?: CustomWeekConfig[],
  cycleDirection: 'starts_on_payday' | 'ends_on_payday' = 'starts_on_payday'
): number {
  if (!dateStr) return 1;

  // 1. Check custom weeks first if configured
  if (customWeeks && customWeeks.length === 4) {
    for (const cw of customWeeks) {
      if (dateStr >= cw.startDate && dateStr <= cw.endDate) {
        return cw.weekNumber;
      }
    }
  }

  // 2. Check within the target budget month's cycle if date falls inside it
  if (year && month) {
    const weeks = getFinancialWeeks(year, month, paydayStartDay, 'ar', customWeeks, cycleDirection);
    for (const w of weeks) {
      if (dateStr >= w.startDate && dateStr <= w.endDate) {
        return w.weekNumber;
      }
    }
  }

  // 3. Fallback: resolve against the expense date's own financial cycle
  const parts = dateStr.split('-');
  const y = parseInt(parts[0], 10);
  const m = parseInt(parts[1], 10);
  const d = parseInt(parts[2], 10);

  if (isNaN(y) || isNaN(m) || isNaN(d)) return 1;

  const startDay = Math.max(1, Math.min(31, paydayStartDay || 1));
  if (startDay === 1) {
    if (d <= 7) return 1;
    if (d <= 14) return 2;
    if (d <= 21) return 3;
    return 4;
  }

  let cycleYear = y;
  let cycleMonth = m;
  if (cycleDirection === 'ends_on_payday') {
    if (d >= startDay) {
      cycleMonth = m === 12 ? 1 : m + 1;
      cycleYear = m === 12 ? y + 1 : y;
    }
  } else {
    if (d < startDay) {
      cycleMonth = m === 1 ? 12 : m - 1;
      cycleYear = m === 1 ? y - 1 : y;
    }
  }

  const weeks = getFinancialWeeks(cycleYear, cycleMonth, startDay, 'ar', undefined, cycleDirection);
  for (const w of weeks) {
    if (dateStr >= w.startDate && dateStr <= w.endDate) {
      return w.weekNumber;
    }
  }
  if (dateStr < weeks[0].startDate) return 1;
  return 4;
}

/**
 * Resolves the exact financial week (1..4) for ANY daily expense regardless of category (food or non-food),
 * always honoring the currently active enabled financial week when the expense date is today.
 */
export function resolveExpenseWeekNumber(dateStr: string, budget: MonthBudget): number {
  const todayStr = formatToDateStr(new Date());
  if (!dateStr || dateStr === todayStr) {
    return getActiveFinancialWeek(budget, 'ar').activeWeek.weekNumber;
  }

  return getWeekNumberFromDate(
    dateStr,
    budget.year,
    budget.month,
    budget.paydayStartDay || 1,
    budget.customWeeks,
    budget.paydayCycleDirection || 'starts_on_payday'
  );
}

/**
 * Returns full display details for the financial week an expense date resolves to,
 * including whether it matches the currently active enabled financial week.
 */
export function getExpenseTargetWeekInfo(
  dateStr: string,
  budget: MonthBudget,
  lang: Language = 'ar'
): { weekNumber: number; label: string; isActiveCurrentWeek: boolean } {
  const { activeWeek, allWeeks } = getActiveFinancialWeek(budget, lang);
  const weekNumber = resolveExpenseWeekNumber(dateStr, budget);
  const matched =
    (weekNumber === activeWeek.weekNumber && dateStr === formatToDateStr(new Date()) ? activeWeek : undefined) ||
    allWeeks.find((w) => w.weekNumber === weekNumber) ||
    getFinancialWeeks(
      budget.year,
      budget.month,
      budget.paydayStartDay || 1,
      lang,
      budget.customWeeks,
      budget.paydayCycleDirection
    ).find((w) => w.weekNumber === weekNumber);

  return {
    weekNumber,
    label: matched?.label || (lang === 'ar' ? `الأسبوع ${weekNumber}` : `Semaine ${weekNumber}`),
    isActiveCurrentWeek: weekNumber === activeWeek.weekNumber,
  };
}

export function getWeekDateRange(
  year: number,
  month: number,
  week: number,
  lang: Language = 'ar',
  paydayStartDay: number = 1
): string {
  const weeks = getFinancialWeeks(year, month, paydayStartDay, lang);
  return weeks[week - 1]?.label || '';
}

function normalizeArabicDigits(input: string): string {
  return toWesternDigits(input).replace(/،/g, '.');
}

/**
 * Moroccan Darija natural language amount parser (Moroccan Dirham MAD ONLY).
 * Converts spoken and typed Moroccan Darija numbers/dirhams into standard MAD numbers.
 * Examples: "عشرين درهم" -> 20, "مية وخمسين" -> 150, "ألف درهم" -> 1000
 */
export function parseDarijaAmount(input: string): number | null {
  if (!input) return null;
  const trimmed = normalizeArabicDigits(input).trim().toLowerCase();

  // Pure number check: e.g. "120", "15.50", "15,50"
  const cleanNum = trimmed.replace(/,/g, '.').replace(/\s+/g, '');
  const directNum = parseFloat(cleanNum);
  if (!isNaN(directNum) && directNum > 0 && /^[0-9]+(\.[0-9]+)?$/.test(cleanNum)) {
    return directNum;
  }

  // Common Darija phrase words (in Moroccan Dirham MAD only)
  const phrases: Record<string, number> = {
    'عشرين درهم': 20,
    'عشرين': 20,
    'ثلاثين درهم': 30,
    'تلاتين': 30,
    'أربعين درهم': 40,
    'اربعين': 40,
    'خمسين درهم': 50,
    'خمسين': 50,
    'ستين درهم': 60,
    'سبعين درهم': 70,
    'ثمانين درهم': 80,
    'تمانين': 80,
    'تسعين درهم': 90,
    'مية درهم': 100,
    'مية': 100,
    'مائة': 100,
    'مية وعشرين': 120,
    'مية وعشرين درهم': 120,
    'مية وخمسين': 150,
    'مية وخمسين درهم': 150,
    'مائة وخمسين': 150,
    'ميتين درهم': 200,
    'ميتين': 200,
    'مائتين': 200,
    'تلت مية': 300,
    'تلاتمية': 300,
    'ربعمية': 400,
    'خمسمية': 500,
    'خمسمية درهم': 500,
    'خمسمائة': 500,
    'ستة مية': 600,
    'ستمية': 600,
    'سبعمية': 700,
    'تمنمية': 800,
    'تسعمية': 900,
    'ألف درهم': 1000,
    'الف درهم': 1000,
    'ألف': 1000,
    'الفين': 2000,
    'ألفين': 2000,
    'ألفين درهم': 2000,
    'عشرة دراهم': 10,
    'خمسة دراهم': 5,
    'جوج دراهم': 2,
    'درهم': 1,
  };

  for (const [phrase, value] of Object.entries(phrases)) {
    if (trimmed === phrase || trimmed === phrase.replace(/\s+/g, '')) {
      return value;
    }
  }

  // Regex extraction if pattern like "50dh", "150,5 dh", "200 درهم"
  const regexMatch = trimmed.replace(/,/g, '.').match(/([0-9]+(?:\.[0-9]+)?)\s*(dh|dhs|mad|درهم|دراهم|د\.م\.?)/);
  if (regexMatch) {
    const val = parseFloat(regexMatch[1]);
    if (!isNaN(val) && val > 0) return val;
  }

  return null;
}

/**
 * Parses numeric amount strings across Arabic/Persian numerals, Arabic decimal separator (٫),
 * European comma decimals, currency suffixes, and Moroccan Darija words.
 */
export function parseExpenseAmountInput(input: string, allowNegative: boolean = false): number | null {
  if (!input) return null;
  const darija = parseDarijaAmount(input);
  if (darija !== null && Number.isFinite(darija) && darija > 0) {
    return Number(darija.toFixed(2));
  }
  const normalized = normalizeArabicDigits(input).trim().replace(/,/g, '.');
  const parsed = parseFloat(normalized);
  if (!Number.isFinite(parsed)) return null;
  if (!allowNegative && parsed <= 0) return null;
  if (allowNegative && parsed === 0) return null;
  return Number(parsed.toFixed(2));
}

export interface DueStatus {
  hasDueDate: boolean;
  dueDay?: number;
  dueMonth?: number;
  dueYear?: number;
  monthName?: string;
  dueDateStr?: string;
  status: 'paid' | 'due_today' | 'due_soon' | 'overdue' | 'future';
  daysDiff: number;
  badgeLabel: string;
  isCurrentMonth: boolean;
  isNextMonth: boolean;
}

export function getDueStatus(
  item: BudgetItem,
  year: number,
  month: number,
  currentDay: number,
  lang: Language = 'ar',
  referenceDate: Date = new Date()
): DueStatus {
  const t = TRANSLATIONS[lang];
  const monthsList = t.monthsList || TRANSLATIONS.ar.monthsList;
  const monthName = monthsList[month - 1]?.split(' ')[0] || `شهر ${month}`;

  const now = referenceDate;
  const nowYear = now.getFullYear();
  const nowMonth = now.getMonth() + 1; // 1-12
  const maxDayInNowMonth = new Date(nowYear, nowMonth, 0).getDate();
  const nowDay = Math.min(Math.max(1, currentDay || now.getDate()), maxDayInNowMonth);

  const isCurrentMonth = nowYear === year && nowMonth === month;
  const isNextMonth =
    (nowYear === year && month === nowMonth + 1) ||
    (nowYear + 1 === year && nowMonth === 12 && month === 1);

  if (!item.dueDay) {
    return {
      hasDueDate: false,
      status: item.isPaid ? 'paid' : 'future',
      daysDiff: 0,
      badgeLabel: item.isPaid ? t.paidStatus : '',
      isCurrentMonth,
      isNextMonth,
    };
  }

  const maxDayInTargetMonth = new Date(year, month, 0).getDate();
  const dueDay = Math.min(Math.max(1, item.dueDay), maxDayInTargetMonth);
  const dueDateStr = `${year}-${String(month).padStart(2, '0')}-${String(dueDay).padStart(2, '0')}`;

  if (item.isPaid) {
    return {
      hasDueDate: true,
      dueDay,
      dueMonth: month,
      dueYear: year,
      monthName,
      dueDateStr,
      status: 'paid',
      daysDiff: 0,
      badgeLabel: item.paidAt ? (lang === 'ar' ? `تم الأداء (${item.paidAt})` : `Payé le ${item.paidAt}`) : (lang === 'ar' ? 'تم الأداء بنجاح' : 'Payé'),
      isCurrentMonth,
      isNextMonth,
    };
  }

  // Calculate real date difference using full year, month, and day
  const targetDate = new Date(year, month - 1, dueDay);
  const todayDate = new Date(nowYear, nowMonth - 1, nowDay);
  targetDate.setHours(0, 0, 0, 0);
  todayDate.setHours(0, 0, 0, 0);

  const msDiff = targetDate.getTime() - todayDate.getTime();
  const diff = Math.round(msDiff / (1000 * 60 * 60 * 24));

  if (diff === 0) {
    return {
      hasDueDate: true,
      dueDay,
      dueMonth: month,
      dueYear: year,
      monthName,
      dueDateStr,
      status: 'due_today',
      daysDiff: 0,
      badgeLabel: lang === 'ar' ? `📌 يستحق اليوم (${dueDay} ${monthName})` : `Échéance aujourd’hui (${dueDay} ${monthName})`,
      isCurrentMonth,
      isNextMonth,
    };
  }

  if (diff === 1) {
    return {
      hasDueDate: true,
      dueDay,
      dueMonth: month,
      dueYear: year,
      monthName,
      dueDateStr,
      status: 'due_soon',
      daysDiff: 1,
      badgeLabel: lang === 'ar' ? `⏳ يستحق غداً (${dueDay} ${monthName})` : `Échéance demain (${dueDay} ${monthName})`,
      isCurrentMonth,
      isNextMonth,
    };
  }

  if (diff > 1 && diff <= 5) {
    return {
      hasDueDate: true,
      dueDay,
      dueMonth: month,
      dueYear: year,
      monthName,
      dueDateStr,
      status: 'due_soon',
      daysDiff: diff,
      badgeLabel: lang === 'ar' ? `⏳ يستحق بعد ${diff} أيام (${dueDay} ${monthName})` : `Dans ${diff} jours (${dueDay} ${monthName})`,
      isCurrentMonth,
      isNextMonth,
    };
  }

  if (diff > 5) {
    return {
      hasDueDate: true,
      dueDay,
      dueMonth: month,
      dueYear: year,
      monthName,
      dueDateStr,
      status: 'future',
      daysDiff: diff,
      badgeLabel: isNextMonth
        ? (lang === 'ar' ? `الشهر المقبل (${dueDay} ${monthName})` : `Mois prochain (${dueDay} ${monthName})`)
        : (lang === 'ar' ? `يستحق في ${dueDay} ${monthName}` : `Échéance le ${dueDay} ${monthName}`),
      isCurrentMonth,
      isNextMonth,
    };
  }

  // diff < 0 (in the past)
  const overdueDays = Math.abs(diff);
  return {
    hasDueDate: true,
    dueDay,
    dueMonth: month,
    dueYear: year,
    monthName,
    dueDateStr,
    status: 'overdue',
    daysDiff: diff,
    badgeLabel: lang === 'ar'
      ? `⚠️ متأخر بـ ${overdueDays} يوم (${dueDay} ${monthName})`
      : `En retard de ${overdueDays} j (${dueDay} ${monthName})`,
    isCurrentMonth,
    isNextMonth,
  };
}

export function createBlankMonth(year: number, month: number, templateItems?: BudgetItem[]): MonthBudget {
  const id = getMonthId(year, month);
  const items = templateItems
    ? templateItems.map((item) => ({
        ...item,
        id: `${id}-${item.id.replace(/^[0-9]{4}-[0-9]{2}-/, '')}`,
        isPaid: false,
        paidAt: undefined,
      }))
    : [];

  return {
    id,
    year,
    month,
    salary: 7139.29,
    items,
    expenses: [],
    notes: `Budget ${getMonthLabel(year, month, 'fr')}`,
  };
}

export interface DeficitCoverageReport {
  savingsItem: BudgetItem | undefined;
  savingsAllocated: number;
  savingsDirectSpent: number;
  foodItem: BudgetItem | undefined;
  foodAllocated: number;
  foodSpent: number;
  foodDeficit: number; // Excess spent over foodAllocated (when all 4 weeks are exhausted)
  nonFoodDeficits: {
    itemId: string;
    itemName: string;
    allocated: number;
    spent: number;
    deficit: number;
  }[];
  totalDeficitCoveredFromSavings: number;
  effectiveSavingsRemaining: number;
  isSavingsExhausted: boolean;
  itemDeficitMap: Record<
    string,
    {
      allocated: number;
      spent: number;
      deficit: number;
      coveredFromSavings: number;
      isCovered: boolean;
    }
  >;
}

export function getSavingsBufferItem(items: BudgetItem[]): BudgetItem | undefined {
  return (
    items.find((i) => i.icon === 'PiggyBank') ||
    items.find((i) => /احتياط|توفير|ادخار|savings|buffer/i.test(i.name)) ||
    items.find((i) => i.category === 'debts_savings' && !/دين|dette|crédit/i.test(i.name)) ||
    items.find((i) => i.category === 'debts_savings')
  );
}

export function getEnvelopesDeficitCoverage(budget: MonthBudget): DeficitCoverageReport {
  const { items = [], expenses = [] } = budget;

  const savingsItem = getSavingsBufferItem(items);
  const savingsAllocated = savingsItem?.allocatedAmount || 0;
  const savingsDirectSpent = savingsItem ? calculateItemSpent(savingsItem.id, expenses) : 0;

  // 1. Food Envelope calculation
  const foodItem =
    items.find((i) => i.isWeeklyFood) ||
    items.find((i) => /تغذية|أكل|طعام|سوق|courses|aliment/i.test(i.name));

  const foodAllocated = foodItem?.allocatedAmount || 0;
  const foodSpent = foodItem ? calculateItemSpent(foodItem.id, expenses) : 0;
  const foodDeficit = foodSpent > foodAllocated ? foodSpent - foodAllocated : 0;

  // 2. Non-food envelopes deficit calculation
  const nonFoodDeficits: {
    itemId: string;
    itemName: string;
    allocated: number;
    spent: number;
    deficit: number;
  }[] = [];

  const itemDeficitMap: Record<
    string,
    {
      allocated: number;
      spent: number;
      deficit: number;
      coveredFromSavings: number;
      isCovered: boolean;
    }
  > = {};

  items.forEach((item) => {
    const isFood = foodItem && item.id === foodItem.id;
    const isSavings = savingsItem && item.id === savingsItem.id;
    const spent = calculateItemSpent(item.id, expenses);
    const allocated = item.allocatedAmount;

    if (isFood) {
      const def = foodDeficit;
      itemDeficitMap[item.id] = {
        allocated,
        spent,
        deficit: def,
        coveredFromSavings: def,
        isCovered: def > 0,
      };
      return;
    }

    if (isSavings) {
      return;
    }

    // Normal envelope
    if (spent > allocated) {
      const def = spent - allocated;
      nonFoodDeficits.push({
        itemId: item.id,
        itemName: item.name,
        allocated,
        spent,
        deficit: def,
      });
      itemDeficitMap[item.id] = {
        allocated,
        spent,
        deficit: def,
        coveredFromSavings: def,
        isCovered: true,
      };
    } else {
      itemDeficitMap[item.id] = {
        allocated,
        spent,
        deficit: 0,
        coveredFromSavings: 0,
        isCovered: false,
      };
    }
  });

  const totalDeficitCoveredFromSavings =
    nonFoodDeficits.reduce((sum, d) => sum + d.deficit, 0) + foodDeficit;

  const effectiveSavingsRemaining =
    savingsAllocated - savingsDirectSpent - totalDeficitCoveredFromSavings;

  if (savingsItem) {
    itemDeficitMap[savingsItem.id] = {
      allocated: savingsAllocated,
      spent: savingsDirectSpent,
      deficit: effectiveSavingsRemaining < 0 ? Math.abs(effectiveSavingsRemaining) : 0,
      coveredFromSavings: 0,
      isCovered: false,
    };
  }

  return {
    savingsItem,
    savingsAllocated,
    savingsDirectSpent,
    foodItem,
    foodAllocated,
    foodSpent,
    foodDeficit,
    nonFoodDeficits,
    totalDeficitCoveredFromSavings,
    effectiveSavingsRemaining,
    isSavingsExhausted: effectiveSavingsRemaining < 0,
    itemDeficitMap,
  };
}

export function splitTotalEvenlyInto4(total: number): number[] {
  const safe = Math.max(0, Number.isFinite(total) ? total : 0);
  const totalCents = Math.round(safe * 100);
  const baseCents = Math.floor(totalCents / 4);
  const remCents = totalCents - baseCents * 4;
  return [
    baseCents / 100,
    baseCents / 100,
    baseCents / 100,
    (baseCents + remCents) / 100,
  ];
}

export function splitTotalByWeekDays(
  total: number,
  weeks: { startDate: string; endDate: string }[]
): number[] {
  const safe = Math.max(0, Number.isFinite(total) ? total : 0);
  if (!Array.isArray(weeks) || weeks.length !== 4) {
    return splitTotalEvenlyInto4(safe);
  }
  const days = weeks.map((w) => {
    const s = parseDateStrLocal(w.startDate);
    const e = parseDateStrLocal(w.endDate);
    if (isNaN(s.getTime()) || isNaN(e.getTime())) return 7;
    return Math.max(1, Math.round(Math.abs(e.getTime() - s.getTime()) / 86400000) + 1);
  });
  const totalDays = days.reduce((s, d) => s + d, 0);
  if (totalDays <= 0) return splitTotalEvenlyInto4(safe);

  const useInt = Number.isInteger(safe);
  const res: number[] = [];
  let assigned = 0;
  for (let i = 0; i < 3; i++) {
    const raw = (safe * days[i]) / totalDays;
    const val = useInt ? Math.round(raw) : Math.round(raw * 100) / 100;
    const clamped = Math.max(0, Math.min(Number((safe - assigned).toFixed(2)), val));
    res.push(clamped);
    assigned = Number((assigned + clamped).toFixed(2));
  }
  res.push(Math.max(0, Number((safe - assigned).toFixed(2))));
  return res;
}

export function rebalanceOtherWeeks(
  currentAlloc: number[],
  editedWeekIndex: number,
  newValue: number,
  targetTotal: number
): number[] {
  const safeNew = Math.max(0, Number.isFinite(newValue) ? newValue : 0);
  const safeTarget = Math.max(0, Number.isFinite(targetTotal) ? targetTotal : 0);
  const remaining = Math.max(0, Number((safeTarget - safeNew).toFixed(2)));
  const otherIndices = [0, 1, 2, 3].filter((i) => i !== editedWeekIndex);
  const prevOtherSum = otherIndices.reduce(
    (s, i) => s + Math.max(0, Number(currentAlloc[i]) || 0),
    0
  );
  const useInt = Number.isInteger(safeNew) && Number.isInteger(safeTarget);

  const next = [0, 0, 0, 0];
  next[editedWeekIndex] = safeNew;

  let assigned = 0;
  otherIndices.forEach((idx, pos) => {
    if (pos === otherIndices.length - 1) {
      next[idx] = Math.max(0, Number((remaining - assigned).toFixed(2)));
    } else {
      const share =
        prevOtherSum > 0
          ? (Math.max(0, Number(currentAlloc[idx]) || 0) / prevOtherSum) * remaining
          : remaining / otherIndices.length;
      const rounded = useInt ? Math.round(share) : Math.round(share * 100) / 100;
      const clamped = Math.max(0, Math.min(Number((remaining - assigned).toFixed(2)), rounded));
      next[idx] = clamped;
      assigned = Number((assigned + clamped).toFixed(2));
    }
  });

  return next;
}

// ---------- CSV / Excel Export Helper (UTF-8 BOM) ----------
function escapeCsvCell(value: string | number | undefined | null): string {
  const str = String(value ?? '');
  if (/[",\r\n;]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportExpensesToCsv(
  budget: MonthBudget,
  lang: Language = 'ar',
  categoryTitleMap?: Record<string, string>
): number {
  const itemsMap = new Map(budget.items.map((it) => [it.id, it]));
  const headers =
    lang === 'ar'
      ? ['التاريخ', 'الساعة', 'الأسبوع', 'الوصف', 'مصدر الظرف', 'التوجيه / التصنيف المفتوح', 'حساب الدفع', 'المبلغ (د.م)']
      : ['Date', 'Heure', 'Semaine', 'Description', 'Enveloppe source', 'Classification ouverte', 'Compte', 'Montant (MAD)'];

  const sorted = [...budget.expenses].sort((a, b) => {
    const dc = (b.date || '').localeCompare(a.date || '');
    if (dc !== 0) return dc;
    return (b.time || '').localeCompare(a.time || '');
  });

  const rows = sorted.map((exp) => {
    const item = exp.itemId ? itemsMap.get(exp.itemId) : undefined;
    const weekNum = exp.weekNumber || resolveExpenseWeekNumber(exp.date, budget);
    const resolvedNature = resolveExpenseNature(exp, budget.items);
    const natureMeta = getExpenseNatureMeta(resolvedNature, [], lang, exp.customNatureLabel);
    const catLabel =
      natureMeta.label ||
      (item ? categoryTitleMap?.[item.category] || item.category : lang === 'ar' ? 'Divers متنوعة' : 'Divers');
    const itemName = item
      ? item.name
      : !exp.itemId
      ? lang === 'ar'
        ? 'مباشر بدون ظرف'
        : 'Direct (sans enveloppe)'
      : lang === 'ar'
      ? 'بند محذوف'
      : 'Poste supprimé';
    const sourceLabel = getPaymentSourceLabel(exp.paymentSource, lang, true);
    return [
      escapeCsvCell(exp.date),
      escapeCsvCell(exp.time || ''),
      escapeCsvCell(`W${weekNum}`),
      escapeCsvCell(exp.description || itemName),
      escapeCsvCell(itemName),
      escapeCsvCell(catLabel),
      escapeCsvCell(sourceLabel),
      escapeCsvCell((exp.amount || 0).toFixed(2)),
    ].join(',');
  });

  const csvContent = '\uFEFF' + [headers.map(escapeCsvCell).join(','), ...rows].join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `mizaniyati_${budget.id}_expenses.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  return sorted.length;
}

// ---------- Smart Auto-Rule Matcher ----------
export interface SimpleAutoRule {
  id: string;
  keyword: string;
  targetItemNameHint: string;
  targetItemId?: string;
  paymentSource?: PaymentAccountSource;
  enabled: boolean;
}

export function matchAutoRule(
  description: string,
  rules: SimpleAutoRule[],
  items: BudgetItem[]
): { item: BudgetItem | null; paymentSource?: PaymentAccountSource; matchedKeyword?: string } | null {
  const clean = (description || '').trim().toLowerCase();
  if (!clean || !Array.isArray(rules) || !Array.isArray(items)) return null;

  for (const rule of rules) {
    if (!rule || !rule.enabled || typeof rule.keyword !== 'string') continue;
    const tokens = rule.keyword
      .split(/[،,;]+/)
      .map((t) => t.trim().toLowerCase())
      .filter((t) => t.length >= 2);
    const hit = tokens.find((tok) => clean.includes(tok));
    if (!hit) continue;

    let matchedItem: BudgetItem | null = null;
    if (rule.targetItemId) {
      matchedItem = items.find((it) => it && it.id === rule.targetItemId) || null;
    }
    if (!matchedItem && typeof rule.targetItemNameHint === 'string' && rule.targetItemNameHint.trim()) {
      const hint = rule.targetItemNameHint.trim().toLowerCase();
      matchedItem =
        items.find((it) => it && typeof it.name === 'string' && it.name.toLowerCase().includes(hint)) ||
        items.find((it) => it && it.isWeeklyFood && (hint.includes('تغذية') || hint.includes('alim'))) ||
        null;
    }
    return {
      item: matchedItem,
      paymentSource: rule.paymentSource,
      matchedKeyword: hit,
    };
  }
  return null;
}

// ---------- Smart Multi-Line & Darija/Voice Expense Parser ----------
export interface ParsedSmartExpense {
  id: string;
  rawSegment: string;
  description: string;
  amount: number;
  itemId: string; // '' when no envelope is selected (direct account deduction)
  expenseNature: ExpenseNatureCategory;
  paymentSource: PaymentAccountSource;
  customNatureLabel?: string;
  aiNote?: string;
}

export function parseSmartMultiExpenseText(
  rawText: string,
  budget: MonthBudget,
  rules: SimpleAutoRule[] = []
): ParsedSmartExpense[] {
  const normalized = normalizeArabicDigits(rawText || '').trim();
  if (!normalized) return [];

  const segments = normalized
    .split(/[\n،,;؛+]+|(?:\s+و\s+)/g)
    .map((s) => s.trim())
    .filter(Boolean);

  const results: ParsedSmartExpense[] = [];

  segments.forEach((seg, idx) => {
    const lower = seg.toLowerCase();
    const numMatch = seg.match(/(\d+(?:[.,]\d+)?)/);
    if (!numMatch) return;

    const amount = parseFloat(numMatch[1].replace(',', '.'));
    if (!Number.isFinite(amount) || amount <= 0) return;

    // Detect account keywords
    let paymentSource: PaymentAccountSource = 'especes';
    if (/\bcih\b|سياش|بنك\s*cih/i.test(seg)) {
      paymentSource = 'cih';
    } else if (/attijari|التجاري|وفا\s*بنك/i.test(seg)) {
      paymentSource = 'attijari';
    } else if (/نقدي|كاش|جيب|esp[eè]ces|cash/i.test(seg)) {
      paymentSource = 'especes';
    }

    const explicitNoEnvelope = /بدون ظرف|مباشر|libre|sans enveloppe/i.test(seg);

    // Clean description by stripping number, MAD currency unit, and account keywords
    const cleanedDesc = seg
      .replace(/(\d+(?:[.,]\d+)?)\s*(?:درهم|دراهم|د\.م|mad|dh)?/gi, ' ')
      .replace(/\b(?:cih|attijari|cash|especes|espèces)\b|سياش|التجاري|نقدي|كاش|بدون ظرف|مباشر/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    const finalDesc = cleanedDesc || seg;

    // Try auto rules first, then fuzzy envelope name match (optional — leave '' when unforced)
    const ruleHit = matchAutoRule(finalDesc, rules, budget.items);
    let matchedItem = explicitNoEnvelope ? null : ruleHit?.item || null;
    if (ruleHit?.paymentSource && !/\bcih\b|attijari|التجاري|سياش|نقدي|كاش/i.test(lower)) {
      paymentSource = ruleHit.paymentSource;
    }

    if (!matchedItem && !explicitNoEnvelope) {
      matchedItem =
        budget.items.find((it) => {
          const words = it.name.toLowerCase().split(/\s+/).filter((w) => w.length >= 3);
          return words.some((w) => lower.includes(w));
        }) || null;
    }

    const detectedNature = matchedItem
      ? suggestNatureForEnvelope(matchedItem)
      : detectNatureFromDescription(finalDesc);

    results.push({
      id: `parsed-${Date.now()}-${idx}`,
      rawSegment: seg,
      description: finalDesc,
      amount,
      itemId: matchedItem ? matchedItem.id : '',
      expenseNature: detectedNature,
      paymentSource,
    });
  });

  return results;
}

// ---------- White Days (No-Spend Days) & Streak Calculator ----------
export function getMonthCycleBounds(budget: MonthBudget): { startDate: string; endDate: string } {
  const weeks = getFinancialWeeks(
    budget.year,
    budget.month,
    budget.paydayStartDay || 1,
    'ar',
    budget.customWeeks,
    budget.paydayCycleDirection || 'starts_on_payday'
  );
  return {
    startDate: weeks[0].startDate,
    endDate: weeks[3].endDate,
  };
}

export interface WhiteDayStats {
  totalCycleDaysElapsed: number;
  whiteDaysCount: number;
  currentStreak: number;
  bestStreak: number;
  dailyTotals: Record<string, number>;
}

export function computeWhiteDaysAndStreak(budget: MonthBudget): WhiteDayStats {
  const dailyTotals: Record<string, number> = {};
  budget.expenses.forEach((exp) => {
    if (!exp.date || (exp.amount || 0) <= 0) return;
    dailyTotals[exp.date] = Number(((dailyTotals[exp.date] || 0) + exp.amount).toFixed(2));
  });

  const bounds = getMonthCycleBounds(budget);
  const start = parseDateStrLocal(bounds.startDate);
  const end = parseDateStrLocal(bounds.endDate);
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const effectiveEnd = today < end ? today : end;
  if (effectiveEnd < start) {
    return { totalCycleDaysElapsed: 0, whiteDaysCount: 0, currentStreak: 0, bestStreak: 0, dailyTotals };
  }

  let totalDays = 0;
  let whiteDaysCount = 0;
  let running = 0;
  let bestStreak = 0;

  const cursor = new Date(start);
  while (cursor <= effectiveEnd) {
    const key = formatToDateStr(cursor);
    totalDays += 1;
    const spent = dailyTotals[key] || 0;
    if (spent === 0) {
      whiteDaysCount += 1;
      running += 1;
      if (running > bestStreak) bestStreak = running;
    } else {
      running = 0;
    }
    cursor.setDate(cursor.getDate() + 1);
  }

  return {
    totalCycleDaysElapsed: totalDays,
    whiteDaysCount,
    currentStreak: running,
    bestStreak,
    dailyTotals,
  };
}

// ---------- 50 / 30 / 20 Envelope & Daily Spending Engine ----------
export type Rule503020PillarKey = 'needs' | 'wants' | 'savings';

export interface Rule503020PillarMetrics {
  key: Rule503020PillarKey;
  targetPct: number;
  targetAmount: number;
  allocated: number;
  allocatedPct: number;
  envelopesCount: number;
  spentFromEnvelopes: number;
  spentDirectFree: number;
  totalSpent: number;
  spentPct: number;
  effectiveAmount: number; // For savings, includes preserved unspent reserve
  effectivePct: number;
  remainingAllocated: number;
  remainingToTarget: number;
  preservedReserve: number;
  status: 'ok' | 'near' | 'over' | 'low';
}

export interface Rule503020Summary {
  salary: number;
  totalAllocated: number;
  unallocatedSalary: number;
  totalSpent: number;
  fromEnvelopesSpent: number;
  directFreeSpent: number;
  adherenceScore: number;
  isPlanBalanced: boolean;
  pillars: Record<Rule503020PillarKey, Rule503020PillarMetrics>;
}

export function mapEnvelopeCategoryTo503020Pillar(category: EnvelopeCategory): Rule503020PillarKey {
  if (category === 'essentials') return 'needs';
  if (category === 'debts_savings') return 'savings';
  return 'wants';
}

export function mapNatureTo503020Pillar(nature: ExpenseNatureCategory): Rule503020PillarKey {
  if (nature === 'food' || nature === 'essentials') return 'needs';
  if (nature === 'debts_savings') return 'savings';
  return 'wants';
}

export function calculate503020Summary(
  budget: MonthBudget,
  categoriesMeta: CategoryMeta[] = [],
  lang: Language = 'ar'
): Rule503020Summary {
  const salary = Math.max(0, Number(budget.salary) || 0);
  const items = budget.items || [];
  const expenses = budget.expenses || [];
  const itemsById = new Map(items.map((it) => [it.id, it]));

  const allocatedByPillar: Record<Rule503020PillarKey, number> = {
    needs: 0,
    wants: 0,
    savings: 0,
  };
  const envelopesCountByPillar: Record<Rule503020PillarKey, number> = {
    needs: 0,
    wants: 0,
    savings: 0,
  };

  items.forEach((it) => {
    const pillar = mapEnvelopeCategoryTo503020Pillar(it.category);
    allocatedByPillar[pillar] += Number(it.allocatedAmount) || 0;
    envelopesCountByPillar[pillar] += 1;
  });

  const spentEnvByPillar: Record<Rule503020PillarKey, number> = {
    needs: 0,
    wants: 0,
    savings: 0,
  };
  const spentFreeByPillar: Record<Rule503020PillarKey, number> = {
    needs: 0,
    wants: 0,
    savings: 0,
  };

  let totalSpent = 0;
  let fromEnvelopesSpent = 0;
  let directFreeSpent = 0;

  expenses.forEach((exp) => {
    const amt = Number(exp.amount) || 0;
    totalSpent += amt;
    const linked = exp.itemId ? itemsById.get(exp.itemId) : undefined;
    const nature = resolveExpenseNature(exp, items);
    const pillar = mapNatureTo503020Pillar(nature);
    if (linked) {
      fromEnvelopesSpent += amt;
      spentEnvByPillar[pillar] += amt;
    } else {
      directFreeSpent += amt;
      spentFreeByPillar[pillar] += amt;
    }
  });

  const totalAllocated = Number(
    (allocatedByPillar.needs + allocatedByPillar.wants + allocatedByPillar.savings).toFixed(2)
  );
  const unallocatedSalary = Number((salary - totalAllocated).toFixed(2));
  const deficitReport = getEnvelopesDeficitCoverage(budget);
  const remainingBudgetCash = Math.max(0, salary - totalSpent);

  const makePillar = (
    key: Rule503020PillarKey,
    targetPct: number
  ): Rule503020PillarMetrics => {
    const targetAmount = Number(((salary * targetPct) / 100).toFixed(2));
    const allocated = Number(allocatedByPillar[key].toFixed(2));
    const allocatedPct = salary > 0 ? Math.round((allocated / salary) * 100) : 0;
    const sEnv = Number(spentEnvByPillar[key].toFixed(2));
    const sFree = Number(spentFreeByPillar[key].toFixed(2));
    const pTotalSpent = Number((sEnv + sFree).toFixed(2));
    const spentPct = salary > 0 ? Math.round((pTotalSpent / salary) * 100) : 0;

    let preservedReserve = 0;
    let effectiveAmount = pTotalSpent;

    if (key === 'savings') {
      const savingsEnvUnspent = Math.max(
        0,
        allocated - deficitReport.totalDeficitCoveredFromSavings - sEnv
      );
      const unallocReserve = Math.max(0, unallocatedSalary);
      preservedReserve = Number(
        Math.min(remainingBudgetCash, savingsEnvUnspent + unallocReserve).toFixed(2)
      );
      effectiveAmount = Number((pTotalSpent + preservedReserve).toFixed(2));
    }

    const effectivePct = salary > 0 ? Math.round((effectiveAmount / salary) * 100) : 0;
    const remainingAllocated = Number((allocated - sEnv).toFixed(2));
    const remainingToTarget = Number((targetAmount - effectiveAmount).toFixed(2));

    let status: 'ok' | 'near' | 'over' | 'low' = 'ok';
    if (key === 'savings') {
      if (effectiveAmount < targetAmount * 0.7 && allocated < targetAmount * 0.7) {
        status = 'low';
      } else if (effectiveAmount < targetAmount * 0.95 && allocated < targetAmount * 0.95) {
        status = 'near';
      } else {
        status = 'ok';
      }
    } else {
      if (pTotalSpent > targetAmount * 1.005 || allocated > targetAmount * 1.08) {
        status = 'over';
      } else if (pTotalSpent >= targetAmount * 0.85 || allocated > targetAmount * 1.01) {
        status = 'near';
      } else {
        status = 'ok';
      }
    }

    return {
      key,
      targetPct,
      targetAmount,
      allocated,
      allocatedPct,
      envelopesCount: envelopesCountByPillar[key],
      spentFromEnvelopes: sEnv,
      spentDirectFree: sFree,
      totalSpent: pTotalSpent,
      spentPct,
      effectiveAmount,
      effectivePct,
      remainingAllocated,
      remainingToTarget,
      preservedReserve,
      status,
    };
  };

  // Keep reference to calculateOpenClassificationTotals compatibility if custom categories exist
  void categoriesMeta;
  void lang;

  const needs = makePillar('needs', 50);
  const wants = makePillar('wants', 30);
  const savings = makePillar('savings', 20);

  const planDeviation =
    Math.abs(needs.allocatedPct - 50) +
    Math.abs(wants.allocatedPct - 30) +
    Math.abs(savings.allocatedPct - 20);
  const adherenceScore = salary > 0 ? Math.max(0, Math.min(100, Math.round(100 - planDeviation * 0.85))) : 100;
  const isPlanBalanced =
    Math.abs(unallocatedSalary) <= 5 &&
    Math.abs(needs.allocatedPct - 50) <= 6 &&
    Math.abs(wants.allocatedPct - 30) <= 6 &&
    Math.abs(savings.allocatedPct - 20) <= 6;

  return {
    salary,
    totalAllocated,
    unallocatedSalary,
    totalSpent: Number(totalSpent.toFixed(2)),
    fromEnvelopesSpent: Number(fromEnvelopesSpent.toFixed(2)),
    directFreeSpent: Number(directFreeSpent.toFixed(2)),
    adherenceScore,
    isPlanBalanced,
    pillars: { needs, wants, savings },
  };
}

export interface PaydayProposalRow {
  item: BudgetItem;
  currentAllocated: number;
  recommendedAllocated: number;
  lastMonthSpent: number;
  reason: string;
  isNew?: boolean;
}

export function buildPaydayDistributionProposal(
  budget: MonthBudget,
  strategy: 'rule_50_30_20' | 'history_smart',
  prevMonthBudget?: MonthBudget | null,
  lang: Language = 'ar'
): {
  rows: PaydayProposalRow[];
  totalRecommended: number;
  remainingBuffer: number;
  hasDeficit: boolean;
  fixedOverflow: boolean;
} {
  const salary = Math.max(0, Number(budget.salary) || 0);
  const items = budget.items || [];

  const lastMonthSpentMap: Record<string, number> = {};
  if (prevMonthBudget) {
    prevMonthBudget.expenses.forEach((e) => {
      const item = prevMonthBudget.items.find((it) => it.id === e.itemId);
      if (item) {
        lastMonthSpentMap[item.name] = (lastMonthSpentMap[item.name] || 0) + (Number(e.amount) || 0);
      }
    });
  }

  if (strategy === 'rule_50_30_20') {
    const targetNeeds = Number((salary * 0.5).toFixed(2));
    const targetWants = Number((salary * 0.3).toFixed(2));
    const targetSavings = Number((salary - targetNeeds - targetWants).toFixed(2));

    const fixedItems = items.filter((it) => it.expenseType === 'fixed');
    const fixedSum = fixedItems.reduce((s, it) => s + (Number(it.allocatedAmount) || 0), 0);
    const fixedOverflow = fixedSum > salary;

    const fixedNeeds = fixedItems
      .filter((it) => mapEnvelopeCategoryTo503020Pillar(it.category) === 'needs')
      .reduce((s, it) => s + (Number(it.allocatedAmount) || 0), 0);
    const fixedWants = fixedItems
      .filter((it) => mapEnvelopeCategoryTo503020Pillar(it.category) === 'wants')
      .reduce((s, it) => s + (Number(it.allocatedAmount) || 0), 0);
    const fixedSavings = fixedItems
      .filter((it) => mapEnvelopeCategoryTo503020Pillar(it.category) === 'savings')
      .reduce((s, it) => s + (Number(it.allocatedAmount) || 0), 0);

    // Remaining salary after locking fixed commitments
    const availableAfterFixed = Math.max(0, Number((salary - fixedSum).toFixed(2)));
    let varNeedsPool = Math.max(0, targetNeeds - fixedNeeds);
    let varWantsPool = Math.max(0, targetWants - fixedWants);
    let varSavingsPool = Math.max(0, targetSavings - fixedSavings);

    const varPoolSum = varNeedsPool + varWantsPool + varSavingsPool;
    if (varPoolSum > availableAfterFixed && varPoolSum > 0) {
      const scale = availableAfterFixed / varPoolSum;
      varNeedsPool = Number((varNeedsPool * scale).toFixed(2));
      varWantsPool = Number((varWantsPool * scale).toFixed(2));
      varSavingsPool = Number(Math.max(0, availableAfterFixed - varNeedsPool - varWantsPool).toFixed(2));
    } else if (varPoolSum < availableAfterFixed) {
      // Redirect unallocated remainder cleanly to savings/reserve
      varSavingsPool = Number((varSavingsPool + (availableAfterFixed - varPoolSum)).toFixed(2));
    }

    const scaleGroup = (
      groupItems: BudgetItem[],
      pool: number
    ): Record<string, number> => {
      const result: Record<string, number> = {};
      if (groupItems.length === 0) return result;
      const baseWeights = groupItems.map((it) => {
        if (it.allocatedAmount > 0) return it.allocatedAmount;
        if (it.isWeeklyFood) return 1000;
        return 200;
      });
      const weightSum = baseWeights.reduce((s, w) => s + w, 0);
      let assigned = 0;
      groupItems.forEach((it, idx) => {
        if (idx === groupItems.length - 1) {
          result[it.id] = Number(Math.max(0, pool - assigned).toFixed(2));
        } else {
          const share = weightSum > 0 ? Number(((pool * baseWeights[idx]) / weightSum).toFixed(2)) : 0;
          result[it.id] = share;
          assigned = Number((assigned + share).toFixed(2));
        }
      });
      return result;
    };

    const varNeedsItems = items.filter(
      (it) => it.expenseType !== 'fixed' && mapEnvelopeCategoryTo503020Pillar(it.category) === 'needs'
    );
    const varWantsItems = items.filter(
      (it) => it.expenseType !== 'fixed' && mapEnvelopeCategoryTo503020Pillar(it.category) === 'wants'
    );
    const varSavingsItems = items.filter(
      (it) => it.expenseType !== 'fixed' && mapEnvelopeCategoryTo503020Pillar(it.category) === 'savings'
    );

    // If Wants has no variable items, shift variable Wants pool safely into Savings/Reserve unless user creates Wants envelope
    let adjustedWantsPool = varWantsPool;
    let adjustedSavingsPool = varSavingsPool;
    if (varWantsItems.length === 0 && adjustedWantsPool > 0) {
      adjustedSavingsPool = Number((adjustedSavingsPool + adjustedWantsPool).toFixed(2));
      adjustedWantsPool = 0;
    }

    const varNeedsMap = scaleGroup(varNeedsItems, varNeedsPool);
    const varWantsMap = scaleGroup(varWantsItems, adjustedWantsPool);
    const varSavingsMap = scaleGroup(varSavingsItems, adjustedSavingsPool);

    const rows: PaydayProposalRow[] = items.map((it) => {
      const lastSpent = lastMonthSpentMap[it.name] || 0;
      const pillar = mapEnvelopeCategoryTo503020Pillar(it.category);
      let rec = it.allocatedAmount;
      let reason = '';

      if (it.expenseType === 'fixed') {
        rec = it.allocatedAmount;
        reason = lang === 'ar' ? 'التزام ثابت محمي أولاً (ضمن سقف 50/30/20)' : 'Charge fixe protégée en priorité';
      } else if (pillar === 'needs') {
        rec = varNeedsMap[it.id] ?? 0;
        reason = lang === 'ar'
          ? `موزون ضمن محور الأساسيات والتغذية (50%)`
          : `Ajusté sur l’axe Besoins (50%)`;
      } else if (pillar === 'wants') {
        rec = varWantsMap[it.id] ?? 0;
        reason = lang === 'ar'
          ? `مرشّد ضمن سقف الكماليات والمناسبات (30%)`
          : `Optimisé sur l’axe Envies (30%)`;
      } else {
        rec = varSavingsMap[it.id] ?? 0;
        reason = lang === 'ar'
          ? `تعزيز الادخار وشياطة الاحتياط (20%)`
          : `Renforcement Épargne & Réserve (20%)`;
      }

      return {
        item: it,
        currentAllocated: it.allocatedAmount,
        recommendedAllocated: rec,
        lastMonthSpent: lastSpent,
        reason,
      };
    });

    // If there are no variable savings envelopes at all and leftover savings pool > 0.01, add one
    if (varSavingsItems.length === 0 && adjustedSavingsPool >= 1) {
      const newSavingsItem: BudgetItem = {
        id: `item-savings-503020-${Date.now()}`,
        name: lang === 'ar' ? 'شياطة الاحتياط والادخار (20%)' : 'Épargne & Réserve (20%)',
        category: 'debts_savings',
        allocatedAmount: adjustedSavingsPool,
        percentage: salary > 0 ? Number(((adjustedSavingsPool / salary) * 100).toFixed(2)) : 20,
        expenseType: 'variable',
        isPaid: false,
        icon: 'PiggyBank',
        notes: lang === 'ar' ? 'مخصص تلقائي وفق قاعدة 50/30/20' : 'Alloué automatiquement (50/30/20)',
      };
      rows.push({
        item: newSavingsItem,
        currentAllocated: 0,
        recommendedAllocated: adjustedSavingsPool,
        lastMonthSpent: 0,
        reason: lang === 'ar' ? 'إنشاء ظرف الادخار لاحترام 20%' : 'Nouvelle enveloppe épargne (20%)',
        isNew: true,
      });
    }

    const totalRecommended = Number(
      rows.reduce((sum, r) => sum + r.recommendedAllocated, 0).toFixed(2)
    );
    const remainingBuffer = Number((salary - totalRecommended).toFixed(2));
    return {
      rows,
      totalRecommended,
      remainingBuffer,
      hasDeficit: remainingBuffer < -0.01,
      fixedOverflow,
    };
  }

  // History-based Smart Mode (respecting salary boundaries cleanly)
  const rows: PaydayProposalRow[] = items.map((it) => {
    const lastSpent = lastMonthSpentMap[it.name] || 0;
    let rec = it.allocatedAmount;
    let reason = lang === 'ar' ? 'تثبيت بناءً على المعتاد' : 'Maintien habituel';

    if (it.expenseType === 'fixed' || it.name.includes('الكراء') || it.name.toLowerCase().includes('loyer')) {
      rec = it.allocatedAmount;
      reason = lang === 'ar' ? 'التزام ثابت ومحمي' : 'Charge fixe protégée';
    } else if (it.isWeeklyFood || it.name.includes('التغذية') || it.name.toLowerCase().includes('alimentation')) {
      if (lastSpent > 0) {
        rec = Math.ceil((lastSpent * 1.05) / 50) * 50;
        reason = lang === 'ar'
          ? `حسب صرف الشهر الماضي (${formatMAD(lastSpent, lang)}) + 5% احتياط`
          : `Selon mois préc. (${formatMAD(lastSpent, lang)}) + 5%`;
      } else {
        rec = Math.round(salary * 0.25);
        reason = lang === 'ar' ? 'تخصيص متوازن للتغذية (25%)' : '25% du salaire pour l’alimentation';
      }
    } else if (it.category === 'debts_savings') {
      rec = Math.max(it.allocatedAmount, Math.round(salary * 0.2 / Math.max(1, items.filter((x) => x.category === 'debts_savings').length)));
      reason = lang === 'ar' ? 'تعزيز حصة الادخار والديون' : 'Renforcement épargne & dettes';
    } else if (it.category === 'occasions_luxuries') {
      rec = Math.round(it.allocatedAmount * 0.9);
      reason = lang === 'ar' ? 'ترشيد الكماليات (-10%) لصالح الاحتياط' : 'Optimisation envies (-10%)';
    }

    return {
      item: it,
      currentAllocated: it.allocatedAmount,
      recommendedAllocated: rec,
      lastMonthSpent: lastSpent,
      reason,
    };
  });

  const rawTotal = rows.reduce((s, r) => s + r.recommendedAllocated, 0);
  if (rawTotal > salary && salary > 0) {
    // Trim non-fixed variable envelopes proportionally to prevent silent negative buffer
    const excess = rawTotal - salary;
    const trimmable = rows.filter((r) => r.item.expenseType !== 'fixed' && r.recommendedAllocated > 0);
    const trimTotal = trimmable.reduce((s, r) => s + r.recommendedAllocated, 0);
    if (trimTotal > 0) {
      let trimmedSoFar = 0;
      trimmable.forEach((r, idx) => {
        const cut =
          idx === trimmable.length - 1
            ? Math.min(r.recommendedAllocated, Math.max(0, excess - trimmedSoFar))
            : Math.min(r.recommendedAllocated, Number(((excess * r.recommendedAllocated) / trimTotal).toFixed(2)));
        r.recommendedAllocated = Number(Math.max(0, r.recommendedAllocated - cut).toFixed(2));
        trimmedSoFar = Number((trimmedSoFar + cut).toFixed(2));
      });
    }
  }

  const totalRecommended = Number(rows.reduce((sum, p) => sum + p.recommendedAllocated, 0).toFixed(2));
  const remainingBuffer = Number((salary - totalRecommended).toFixed(2));

  return {
    rows,
    totalRecommended,
    remainingBuffer,
    hasDeficit: remainingBuffer < -0.01,
    fixedOverflow: items.filter((i) => i.expenseType === 'fixed').reduce((s, i) => s + i.allocatedAmount, 0) > salary,
  };
}

export function suggestEnvelopeForExpense(
  description: string,
  nature: ExpenseNatureCategory,
  items: BudgetItem[]
): BudgetItem | undefined {
  if (!items || items.length === 0) return undefined;
  const clean = (description || '').trim().toLowerCase();

  // 1. Direct token match against user's envelope names
  if (clean.length >= 2) {
    const tokens = clean.split(/\s+/).filter((t) => t.length >= 2);
    const byName = items.find((it) => {
      const itLower = it.name.toLowerCase();
      return tokens.some((tok) => itLower.includes(tok));
    });
    if (byName) return byName;

    // 2. Semantic Darija / Arabic / French keyword matching to common Moroccan household envelopes
    const keywordGroups: Array<{ keywords: string[]; envPatterns: string[]; fallbackWeeklyFood?: boolean }> = [
      {
        keywords: [
          'خبز', 'خضر', 'فواكه', 'سويقة', 'بقال', 'هري', 'حليب', 'لحم', 'دجاج', 'سمك',
          'تقضية', 'غداء', 'عشاء', 'فطور', 'أكل', 'طعام', 'تغذية', 'زيت', 'سكر', 'قهوة منزل',
          'courses', 'pain', 'légumes', 'legumes', 'viande', 'épicerie', 'epicerie',
          'alimentation', 'supermarché', 'supermarche', 'marjane', 'bim', 'carrefour', 'marché',
        ],
        envPatterns: ['تغذية', 'أكل', 'طعام', 'مواد', 'بقال', 'alimentation', 'nourriture', 'courses'],
        fallbackWeeklyFood: true,
      },
      {
        keywords: [
          'طاكسي', 'بنزين', 'إيسانص', 'ايصانص', 'مازوط', 'كازوال', 'حافلة', 'طرام', 'قطار',
          'موتور', 'دراجة', 'سيارة', 'نقل', 'مواصلات', 'باركينغ', 'أوطوروت', 'تذكرة',
          'transport', 'taxi', 'essence', 'carburant', 'gasoil', 'tram', 'bus', 'train',
          'moto', 'voiture', 'parking', 'péage', 'auto',
        ],
        envPatterns: ['نقل', 'مواصلات', 'بنزين', 'سيارة', 'محروقات', 'موتور', 'transport', 'carburant', 'auto', 'moto'],
      },
      {
        keywords: [
          'كراء', 'ماء', 'كهرباء', 'ضو', 'ويفي', 'أنترنت', 'انترنت', 'هاتف', 'تعبئة',
          'فاتورة', 'فواتير', 'سانديك', 'غاز', 'loyer', 'eau', 'électricité', 'electricite',
          'wifi', 'internet', 'téléphone', 'telephone', 'recharge', 'facture', 'syndic',
        ],
        envPatterns: ['كراء', 'فواتير', 'فاتورة', 'ماء', 'كهرباء', 'انترنت', 'هاتف', 'سكن', 'loyer', 'facture', 'maison'],
      },
      {
        keywords: [
          'صيدلية', 'دواء', 'أدوية', 'طبيب', 'عيادة', 'تحاليل', 'صحة', 'مستشفى', 'علاج',
          'أسنان', 'pharmacie', 'médicament', 'medicament', 'médecin', 'medecin', 'docteur', 'santé', 'sante', 'clinique',
        ],
        envPatterns: ['صحة', 'دواء', 'طب', 'علاج', 'صيدلية', 'santé', 'sante', 'pharmacie', 'médical'],
      },
      {
        keywords: [
          'والدين', 'أمي', 'أبي', 'عائلة', 'صلة', 'هدية', 'مناسبة', 'عيد', 'ضيوف', 'صدقة',
          'parents', 'famille', 'cadeau', 'fête', 'fete', 'aïd', 'aid',
        ],
        envPatterns: ['والدين', 'عائلة', 'مناسبات', 'صدقة', 'هدايا', 'parents', 'famille', 'cadeau'],
      },
      {
        keywords: [
          'ادخار', 'توفير', 'صندوق', 'دين', 'ديون', 'سلف', 'قرض', 'كريديت', 'طوارئ',
          'épargne', 'epargne', 'économie', 'economie', 'dette', 'crédit', 'credit', 'remboursement',
        ],
        envPatterns: ['ادخار', 'توفير', 'ديون', 'سلف', 'احتياط', 'épargne', 'epargne', 'dette'],
      },
      {
        keywords: [
          'قهوة', 'مقهى', 'شاي', 'كافي', 'حلاق', 'ملابس', 'حذاء', 'ترفيه', 'شخصي', 'خرج', 'مطعم',
          'café', 'cafe', 'thé', 'the', 'coiffeur', 'vêtements', 'vetements', 'loisir', 'perso', 'restaurant',
        ],
        envPatterns: ['شخصي', 'ترفيه', 'ملابس', 'حلاق', 'قهوة', 'مقهى', 'perso', 'loisir', 'café'],
      },
    ];

    for (const group of keywordGroups) {
      if (group.keywords.some((kw) => clean.includes(kw))) {
        const matched =
          (group.fallbackWeeklyFood ? items.find((it) => it.isWeeklyFood) : undefined) ||
          items.find((it) =>
            group.envPatterns.some((pat) => it.name.toLowerCase().includes(pat.toLowerCase()))
          );
        if (matched) return matched;
      }
    }
  }

  // 3. Open nature match -> Weekly Food or Category pillar
  if (nature === 'food') {
    const foodEnv =
      items.find((it) => it.isWeeklyFood) ||
      items.find(
        (it) =>
          it.name.includes('التغذية') ||
          it.name.includes('أكل') ||
          it.name.toLowerCase().includes('alimentation')
      );
    if (foodEnv) return foodEnv;
  }

  const targetCat: EnvelopeCategory =
    nature === 'food' || nature === 'essentials'
      ? 'essentials'
      : nature === 'debts_savings'
      ? 'debts_savings'
      : 'occasions_luxuries';

  const matchingCat = items.filter((it) => it.category === targetCat && it.allocatedAmount > 0);
  if (matchingCat.length > 0) {
    // Prefer variable flexible envelopes first for daily spending
    return matchingCat.find((it) => it.expenseType !== 'fixed') || matchingCat[0];
  }

  return items.find((it) => it.expenseType !== 'fixed') || items[0];
}

export type EnvelopeSpendingZone = 'green' | 'orange' | 'red';

export interface EnvelopeSpendingProgress {
  rawPct: number;
  displayPct: number;
  fillWidthPct: number;
  zone: EnvelopeSpendingZone;
  barBgClass: string;
  trackBgClass: string;
  textClass: string;
  badgeClass: string;
  statusLabel: string;
  rangeHint: string;
  isOverspent: boolean;
}

export function getEnvelopeSpendingProgress(
  spent: number,
  allocated: number,
  lang: Language
): EnvelopeSpendingProgress {
  const safeSpent = Math.max(0, Number(spent) || 0);
  const safeAlloc = Math.max(0, Number(allocated) || 0);
  const isOverspent = safeSpent > safeAlloc && (safeAlloc > 0 || safeSpent > 0);

  let rawPct = 0;
  let displayPct = 0;
  let zone: EnvelopeSpendingZone = 'green';

  if (safeAlloc <= 0) {
    if (safeSpent > 0) {
      rawPct = 100;
      displayPct = 100;
      zone = 'red';
    } else {
      rawPct = 0;
      displayPct = 0;
      zone = 'green';
    }
  } else {
    rawPct = (safeSpent / safeAlloc) * 100;
    if (rawPct > 80 || isOverspent) {
      zone = 'red';
      displayPct = Math.max(81, Math.round(rawPct));
    } else if (rawPct >= 50) {
      zone = 'orange';
      displayPct = Math.max(50, Math.min(80, Math.round(rawPct)));
    } else {
      zone = 'green';
      displayPct = Math.max(0, Math.min(49, Math.round(rawPct)));
    }
  }

  const fillWidthPct =
    safeSpent <= 0 ? 0 : Math.min(100, Math.max(2, Number(rawPct.toFixed(2))));

  if (zone === 'red') {
    return {
      rawPct,
      displayPct,
      fillWidthPct,
      zone,
      barBgClass: 'bg-rose-600 dark:bg-rose-500',
      trackBgClass: 'bg-rose-100/80 dark:bg-rose-950/40',
      textClass: 'text-rose-700 dark:text-rose-400',
      badgeClass:
        'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800/70',
      statusLabel: isOverspent
        ? lang === 'ar'
          ? 'تجاوز السقف'
          : 'Dépassé'
        : lang === 'ar'
        ? 'مرتفع'
        : 'Critique',
      rangeHint: '>80%',
      isOverspent,
    };
  }

  if (zone === 'orange') {
    return {
      rawPct,
      displayPct,
      fillWidthPct,
      zone,
      barBgClass: 'bg-orange-500 dark:bg-orange-400',
      trackBgClass: 'bg-orange-100/80 dark:bg-orange-950/40',
      textClass: 'text-orange-700 dark:text-orange-400',
      badgeClass:
        'bg-orange-50 dark:bg-orange-950/60 text-orange-700 dark:text-orange-300 border-orange-200 dark:border-orange-800/70',
      statusLabel: lang === 'ar' ? 'متوسط' : 'Modéré',
      rangeHint: '50–80%',
      isOverspent: false,
    };
  }

  return {
    rawPct,
    displayPct,
    fillWidthPct,
    zone,
    barBgClass: 'bg-emerald-600 dark:bg-emerald-500',
    trackBgClass: 'bg-emerald-100/70 dark:bg-emerald-950/35',
    textClass: 'text-emerald-700 dark:text-emerald-400',
    badgeClass:
      'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/70',
    statusLabel: lang === 'ar' ? 'آمن' : 'Sûr',
    rangeHint: '<50%',
    isOverspent: false,
  };
}

export type DepletionRiskLevel = 'critical' | 'warning' | 'watch';

export interface EnvelopeDepletionSuggestion {
  id: string;
  kind: 'transfer_from_envelope' | 'cap_daily_spend' | 'rebalance_next_week' | 'payday_rebalance';
  label: string;
  detail: string;
  sourceItemId?: string;
  sourceItemName?: string;
  targetItemId?: string;
  fromWeekNumber?: number;
  toWeekNumber?: number;
  suggestedAmount?: number;
  dailyCapTarget?: number;
  canApplyDirectly: boolean;
}

export interface EnvelopeDepletionForecast {
  item: BudgetItem;
  isWeeklyFoodScope: boolean;
  weekNumber: number;
  weekLabel: string;
  allocated: number;
  spent: number;
  weekSpent: number;
  remaining: number;
  dailyPace: number;
  safeDailyAllowance: number;
  daysElapsedInWeek: number;
  daysRemainingInWeek: number;
  daysUntilDepletion: number;
  predictedDepletionDateStr: string;
  predictedDepletionLabel: string;
  willDepleteBeforeWeekEnd: boolean;
  projectedEndOfWeekBalance: number;
  projectedDeficitAmount: number;
  riskLevel: DepletionRiskLevel;
  suggestions: EnvelopeDepletionSuggestion[];
}

export interface EnvelopeDepletionForecastReport {
  weekNumber: number;
  weekLabel: string;
  daysElapsedInWeek: number;
  daysRemainingInWeek: number;
  atRiskCount: number;
  criticalCount: number;
  warningCount: number;
  totalProjectedShortfall: number;
  forecasts: EnvelopeDepletionForecast[];
}

export function computeEnvelopeDepletionForecasts(
  budget: MonthBudget,
  lang: Language = 'ar',
  referenceDate: Date = new Date()
): EnvelopeDepletionForecastReport {
  const items = budget.items || [];
  const expenses = budget.expenses || [];
  const { activeWeek } = getActiveFinancialWeek(budget, lang, referenceDate);
  const countdown = getFinancialCountdown(budget, lang, referenceDate);

  const todayMidnight = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  );
  const weekStartDate = parseDateStrLocal(activeWeek.startDate);
  weekStartDate.setHours(0, 0, 0, 0);

  const rawElapsedWeek =
    Math.round((todayMidnight.getTime() - weekStartDate.getTime()) / 86400000) + 1;
  const daysElapsedInWeek = Math.max(1, Math.min(activeWeek.daysCount, rawElapsedWeek));
  const daysRemainingInWeek = countdown.daysRemainingInWeek;
  const cycleDaysElapsed = Math.max(
    1,
    countdown.totalDaysInMonth - countdown.daysRemainingInMonth
  );

  // Precompute item spent for donor discovery
  const spentByItem: Record<string, number> = {};
  expenses.forEach((e) => {
    if (e.itemId) {
      spentByItem[e.itemId] = (spentByItem[e.itemId] || 0) + (Number(e.amount) || 0);
    }
  });

  // Identify healthy donor envelopes (prefer luxuries -> other green variables -> savings buffer)
  const getDonorCandidates = (targetItemId: string) => {
    return items
      .filter((cand) => {
        if (cand.id === targetItemId || cand.isPaid || cand.allocatedAmount <= 0) return false;
        if (cand.expenseType === 'fixed') return false;
        const candSpent = spentByItem[cand.id] || 0;
        const candRem = cand.allocatedAmount - candSpent;
        const pct = (candSpent / cand.allocatedAmount) * 100;
        return candRem >= 50 && pct < 60;
      })
      .map((cand) => {
        const candSpent = spentByItem[cand.id] || 0;
        const candRem = cand.allocatedAmount - candSpent;
        const priority =
          cand.category === 'occasions_luxuries'
            ? 1
            : cand.category === 'debts_savings'
            ? 3
            : 2;
        return { cand, candRem, priority };
      })
      .sort((a, b) => {
        if (a.priority !== b.priority) return a.priority - b.priority;
        return b.candRem - a.candRem;
      });
  };

  const forecasts: EnvelopeDepletionForecast[] = [];

  items.forEach((item) => {
    if (item.isPaid || item.allocatedAmount <= 0) return;
    if (item.expenseType === 'fixed') return;

    const isWeeklyFoodScope = Boolean(item.isWeeklyFood);
    let allocated = item.allocatedAmount;
    let spent = spentByItem[item.id] || 0;
    let weekSpent = 0;
    let paceSpent = 0;
    let paceDivisorDays = daysElapsedInWeek;

    if (isWeeklyFoodScope) {
      const allocs =
        item.weeklyAllocation && item.weeklyAllocation.length === 4
          ? item.weeklyAllocation
          : splitTotalEvenlyInto4(item.allocatedAmount);
      allocated = Number((allocs[activeWeek.weekNumber - 1] ?? item.allocatedAmount / 4).toFixed(2));

      const weekFoodExps = expenses.filter((e) => {
        const expWk = e.weekNumber || resolveExpenseWeekNumber(e.date, budget);
        return expWk === activeWeek.weekNumber && isFoodExpense(e, item, items);
      });
      weekSpent = weekFoodExps.reduce((s, e) => s + (Number(e.amount) || 0), 0);
      spent = weekSpent;
      const organicWeekSpent = weekFoodExps
        .filter((e) => !e.isAdjustment)
        .reduce((s, e) => s + (Number(e.amount) || 0), 0);
      paceSpent = organicWeekSpent > 0 ? organicWeekSpent : weekSpent;
      paceDivisorDays = daysElapsedInWeek;
    } else {
      const itemExpenses = expenses.filter((e) => e.itemId === item.id);
      const weekItemExpenses = itemExpenses.filter((e) => {
        const expWk = e.weekNumber || resolveExpenseWeekNumber(e.date, budget);
        return (
          expWk === activeWeek.weekNumber ||
          (e.date >= activeWeek.startDate && e.date <= activeWeek.endDate)
        );
      });
      weekSpent = weekItemExpenses.reduce((s, e) => s + (Number(e.amount) || 0), 0);
      const organicWeek = weekItemExpenses
        .filter((e) => !e.isAdjustment)
        .reduce((s, e) => s + (Number(e.amount) || 0), 0);
      const organicMonth = itemExpenses
        .filter((e) => !e.isAdjustment)
        .reduce((s, e) => s + (Number(e.amount) || 0), 0);

      if (organicWeek > 0 || weekSpent > 0) {
        paceSpent = organicWeek > 0 ? organicWeek : weekSpent;
        paceDivisorDays = daysElapsedInWeek;
      } else {
        paceSpent = organicMonth > 0 ? organicMonth : spent;
        paceDivisorDays = cycleDaysElapsed;
      }
    }

    if (allocated <= 0 || spent <= 0) return;

    const remaining = Number((allocated - spent).toFixed(2));
    const dailyPace = Number((paceSpent / Math.max(1, paceDivisorDays)).toFixed(2));
    const horizonDays = daysRemainingInWeek > 0 ? daysRemainingInWeek : 1;
    const safeDailyAllowance =
      remaining <= 0 ? 0 : Number((remaining / horizonDays).toFixed(2));

    const daysUntilDepletion =
      remaining <= 0
        ? 0
        : dailyPace > 0
        ? Number((remaining / dailyPace).toFixed(1))
        : Infinity;

    const willDepleteBeforeWeekEnd =
      remaining <= 0 ||
      (dailyPace > 0 &&
        daysRemainingInWeek > 0 &&
        daysUntilDepletion <= daysRemainingInWeek);

    const isWatchPace =
      !willDepleteBeforeWeekEnd &&
      dailyPace > 0 &&
      remaining > 0 &&
      daysRemainingInWeek >= 1 &&
      spent / allocated >= 0.55 &&
      dailyPace > safeDailyAllowance * 1.25;

    if (!willDepleteBeforeWeekEnd && !isWatchPace) return;

    const projectedEndOfWeekBalance = Number(
      (remaining - dailyPace * daysRemainingInWeek).toFixed(2)
    );
    const projectedDeficitAmount = Math.max(
      0,
      Number((-projectedEndOfWeekBalance).toFixed(2))
    );

    const riskLevel: DepletionRiskLevel =
      remaining <= 0 || daysUntilDepletion <= 1.5
        ? 'critical'
        : willDepleteBeforeWeekEnd
        ? 'warning'
        : 'watch';

    const depDaysOffset =
      remaining <= 0
        ? 0
        : Number.isFinite(daysUntilDepletion)
        ? Math.max(0, Math.ceil(daysUntilDepletion))
        : daysRemainingInWeek;
    const predictedDate = new Date(todayMidnight);
    predictedDate.setDate(predictedDate.getDate() + depDaysOffset);
    const predictedDepletionDateStr = formatToDateStr(predictedDate);

    let predictedDepletionLabel: string;
    if (remaining <= 0) {
      predictedDepletionLabel =
        lang === 'ar' ? 'نفد الرصيد بالكامل' : 'Solde déjà épuisé';
    } else if (daysUntilDepletion < 1) {
      predictedDepletionLabel =
        lang === 'ar' ? 'متوقع نفاده اليوم' : 'Épuisement prévu aujourd’hui';
    } else if (depDaysOffset === 1) {
      predictedDepletionLabel =
        lang === 'ar' ? 'متوقع نفاده غداً' : 'Épuisement prévu demain';
    } else if (depDaysOffset === 2) {
      predictedDepletionLabel =
        lang === 'ar' ? 'متوقع نفاده بعد يومين' : 'Épuisement prévu dans 2 j';
    } else if (willDepleteBeforeWeekEnd) {
      predictedDepletionLabel =
        lang === 'ar'
          ? `سينفد خلال ${depDaysOffset} أيام (قبل نهاية الأسبوع)`
          : `Épuisement dans ${depDaysOffset} j (avant fin sem.)`;
    } else {
      predictedDepletionLabel =
        lang === 'ar'
          ? `وتيرة مرتفعة (قد ينفد عند نهاية الأسبوع)`
          : `Cadence élevée (risque fin de semaine)`;
    }

    // Build concrete, grounded adjustment suggestions
    const suggestions: EnvelopeDepletionSuggestion[] = [];
    const realisticNeeded =
      remaining <= 0
        ? Math.max(50, Math.ceil((Math.abs(remaining) + Math.min(150, allocated * 0.15)) / 10) * 10)
        : Math.min(
            Math.max(30, Math.ceil(projectedDeficitAmount / 10) * 10),
            Math.max(50, Math.ceil((allocated * 0.4) / 10) * 10)
          );

    // Suggestion 1: For Weekly Food, check if upcoming weeks (S+1..S4) can advance buffer
    if (isWeeklyFoodScope && activeWeek.weekNumber < 4) {
      const allocs =
        item.weeklyAllocation && item.weeklyAllocation.length === 4
          ? item.weeklyAllocation
          : splitTotalEvenlyInto4(item.allocatedAmount);
      const nextWeekNum = activeWeek.weekNumber + 1;
      const nextWeekAlloc = allocs[nextWeekNum - 1] || 0;
      const maxAdvance = Math.floor(nextWeekAlloc * 0.35);
      if (maxAdvance >= 20) {
        const advanceAmt = Math.min(realisticNeeded, maxAdvance);
        const roundedAdv = Math.max(20, Math.floor(advanceAmt / 10) * 10);
        suggestions.push({
          id: `sug-adv-week-${item.id}`,
          kind: 'rebalance_next_week',
          label:
            lang === 'ar'
              ? `تقديم ${formatMAD(roundedAdv, lang)} من الأسبوع ${nextWeekNum}`
              : `Avancer ${formatMAD(roundedAdv, lang)} de S${nextWeekNum}`,
          detail:
            lang === 'ar'
              ? `يعزز رصيد الأسبوع ${activeWeek.weekNumber} فوراً دون تغيير ميزانية التغذية الشهرية.`
              : `Renforce la semaine ${activeWeek.weekNumber} sans modifier le budget alimentaire mensuel.`,
          targetItemId: item.id,
          fromWeekNumber: nextWeekNum,
          toWeekNumber: activeWeek.weekNumber,
          suggestedAmount: roundedAdv,
          canApplyDirectly: true,
        });
      }
    }

    // Suggestion 2: Transfer surplus from a healthy/low-usage envelope
    const donors = getDonorCandidates(item.id);
    if (donors.length > 0) {
      const best = donors[0];
      const maxFromDonor = Math.floor(best.candRem * 0.6);
      if (maxFromDonor >= 20) {
        const transferAmt = Math.max(20, Math.floor(Math.min(realisticNeeded, maxFromDonor) / 10) * 10);
        suggestions.push({
          id: `sug-transfer-${best.cand.id}-${item.id}`,
          kind: 'transfer_from_envelope',
          label:
            lang === 'ar'
              ? `تحويل ${formatMAD(transferAmt, lang)} من «${best.cand.name}»`
              : `Transférer ${formatMAD(transferAmt, lang)} de « ${best.cand.name} »`,
          detail:
            lang === 'ar'
              ? `يتوفر فائض مريح (${formatMAD(best.candRem, lang)}) في «${best.cand.name}» لتغطية العجز المتوقع.`
              : `Surplus disponible (${formatMAD(best.candRem, lang)}) dans « ${best.cand.name} ».`,
          sourceItemId: best.cand.id,
          sourceItemName: best.cand.name,
          targetItemId: item.id,
          suggestedAmount: transferAmt,
          canApplyDirectly: true,
        });
      }
    }

    // Suggestion 3: Daily Spend Cap to survive to end of week without transfer
    const cutPerDay = Math.max(0, Math.ceil(dailyPace - safeDailyAllowance));
    suggestions.push({
      id: `sug-cap-${item.id}`,
      kind: 'cap_daily_spend',
      label:
        remaining <= 0
          ? lang === 'ar'
            ? 'تجميد الصرف مؤقتاً في هذا الظرف'
            : 'Mettre en pause cette enveloppe'
          : lang === 'ar'
          ? `ضبط السقف اليومي عند ${formatMAD(safeDailyAllowance, lang)}/يوم`
          : `Plafonner à ${formatMAD(safeDailyAllowance, lang)}/jour`,
      detail:
        remaining <= 0
          ? lang === 'ar'
            ? 'أوقف المصاريف الإضافية في هذا الظرف أو موّل العجز من ظرف آخر.'
            : 'Stoppez les dépenses ici ou compensez via une autre enveloppe.'
          : lang === 'ar'
          ? `تقليص وتيرة الصرف بـ ${formatMAD(cutPerDay, lang)}/يوم يكفي لتجاوز الأسبوع دون عجز.`
          : `Réduire la cadence de ${formatMAD(cutPerDay, lang)}/jour évite le déficit cette semaine.`,
      dailyCapTarget: safeDailyAllowance,
      canApplyDirectly: false,
    });

    forecasts.push({
      item,
      isWeeklyFoodScope,
      weekNumber: activeWeek.weekNumber,
      weekLabel: activeWeek.label,
      allocated,
      spent,
      weekSpent,
      remaining,
      dailyPace,
      safeDailyAllowance,
      daysElapsedInWeek,
      daysRemainingInWeek,
      daysUntilDepletion,
      predictedDepletionDateStr,
      predictedDepletionLabel,
      willDepleteBeforeWeekEnd,
      projectedEndOfWeekBalance,
      projectedDeficitAmount,
      riskLevel,
      suggestions,
    });
  });

  const riskRank: Record<DepletionRiskLevel, number> = {
    critical: 0,
    warning: 1,
    watch: 2,
  };

  forecasts.sort((a, b) => {
    const rDiff = riskRank[a.riskLevel] - riskRank[b.riskLevel];
    if (rDiff !== 0) return rDiff;
    return a.daysUntilDepletion - b.daysUntilDepletion;
  });

  const criticalCount = forecasts.filter((f) => f.riskLevel === 'critical').length;
  const warningCount = forecasts.filter((f) => f.riskLevel === 'warning').length;
  const totalProjectedShortfall = Number(
    forecasts.reduce((sum, f) => sum + f.projectedDeficitAmount, 0).toFixed(2)
  );

  return {
    weekNumber: activeWeek.weekNumber,
    weekLabel: activeWeek.label,
    daysElapsedInWeek,
    daysRemainingInWeek,
    atRiskCount: forecasts.length,
    criticalCount,
    warningCount,
    totalProjectedShortfall,
    forecasts,
  };
}

/**
 * Returns the [startDate, endDate] YYYY-MM-DD bounds for a MonthBudget's financial cycle.
 */
export function getBudgetCycleBounds(
  budget: MonthBudget,
  referenceDate: Date = new Date()
): { startDate: string; endDate: string } {
  if (
    budget.customCycleStartDate &&
    budget.customCycleEndDate &&
    /^\d{4}-\d{2}-\d{2}$/.test(budget.customCycleStartDate) &&
    /^\d{4}-\d{2}-\d{2}$/.test(budget.customCycleEndDate) &&
    budget.customCycleStartDate <= budget.customCycleEndDate
  ) {
    return {
      startDate: budget.customCycleStartDate,
      endDate: budget.customCycleEndDate,
    };
  }
  const weeks = getFinancialWeeks(
    budget.year,
    budget.month,
    budget.paydayStartDay || 1,
    'ar',
    budget.customWeeks,
    budget.paydayCycleDirection || 'starts_on_payday',
    referenceDate
  );
  return {
    startDate: weeks[0]?.startDate || `${budget.id}-01`,
    endDate: weeks[3]?.endDate || `${budget.id}-28`,
  };
}

/**
 * Checks whether a YYYY-MM-DD date falls inside `budget`'s configured financial period.
 */
export function isDateInBudgetCycle(dateStr: string, budget: MonthBudget): boolean {
  if (!dateStr || !budget) return false;
  const refDate = parseDateStrLocal(dateStr);
  const { startDate, endDate } = getBudgetCycleBounds(
    budget,
    isNaN(refDate.getTime()) ? new Date() : refDate
  );
  return dateStr >= startDate && dateStr <= endDate;
}

function compareCyclesForDatePriority(
  a: MonthBudget,
  b: MonthBudget,
  referenceDate: Date
): number {
  const aBounds = getBudgetCycleBounds(a, referenceDate);
  const bBounds = getBudgetCycleBounds(b, referenceDate);
  if (aBounds.startDate !== bBounds.startDate) {
    return bBounds.startDate.localeCompare(aBounds.startDate);
  }
  const aArrived = a.paydayArrivalState ? 1 : 0;
  const bArrived = b.paydayArrivalState ? 1 : 0;
  if (aArrived !== bArrived) {
    return bArrived - aArrived;
  }
  return b.year * 100 + b.month - (a.year * 100 + a.month);
}

/**
 * Resolves the budget month ID whose financial cycle covers `referenceDate` (defaults to today).
 * Prioritizes the most recently started matching cycle so older calendar months never shadow
 * a newly started payday period.
 */
export function resolveTodayCycleBudgetId(
  months: Record<string, MonthBudget>,
  fallbackMonthId: string,
  referenceDate: Date = new Date()
): string {
  const todayStr = formatToDateStr(referenceDate);
  const calendarMonthId = getMonthId(
    referenceDate.getFullYear(),
    referenceDate.getMonth() + 1
  );

  const entries = Object.values(months).filter(Boolean);
  if (entries.length === 0) return fallbackMonthId || calendarMonthId;

  // 1. Collect ALL existing months whose financial cycle covers todayStr
  const matchingCycles = entries
    .filter((m) => {
      const { startDate, endDate } = getBudgetCycleBounds(m, referenceDate);
      return todayStr >= startDate && todayStr <= endDate;
    })
    .sort((a, b) => compareCyclesForDatePriority(a, b, referenceDate));

  if (matchingCycles.length > 0) {
    return matchingCycles[0].id;
  }

  // 2. Direct calendar month match if its cycle hasn't explicitly ended before today
  if (months[calendarMonthId]) {
    const calBounds = getBudgetCycleBounds(months[calendarMonthId], referenceDate);
    if (todayStr <= calBounds.endDate) {
      return calendarMonthId;
    }
  }

  // 3. Prefer a non-expired budget or the most recent budget over a stale fallback
  const nonPastEntries = entries
    .filter((m) => {
      const { endDate } = getBudgetCycleBounds(m, referenceDate);
      return todayStr <= endDate;
    })
    .sort((a, b) => (a.year * 100 + a.month) - (b.year * 100 + b.month));
  if (nonPastEntries.length > 0) {
    return nonPastEntries[0].id;
  }

  const newest = [...entries].sort(
    (a, b) => (b.year * 100 + b.month) - (a.year * 100 + a.month)
  )[0];
  if (newest) return newest.id;

  if (months[fallbackMonthId]) {
    return fallbackMonthId;
  }
  return entries[0]?.id || fallbackMonthId;
}

/**
 * Derives the expected financial MonthBudget ID for `referenceDate` using existing months
 * or the template month's payday cycle rules (paydayStartDay & paydayCycleDirection).
 */
export function resolveExpectedFinancialMonthIdForDate(
  months: Record<string, MonthBudget>,
  referenceDate: Date = new Date(),
  fallbackMonthId?: string
): string {
  const todayStr = formatToDateStr(referenceDate);
  const entries = Object.values(months).filter(Boolean);
  const matchingCycles = entries
    .filter((m) => {
      const { startDate, endDate } = getBudgetCycleBounds(m, referenceDate);
      return todayStr >= startDate && todayStr <= endDate;
    })
    .sort((a, b) => compareCyclesForDatePriority(a, b, referenceDate));

  if (matchingCycles.length > 0) {
    return matchingCycles[0].id;
  }

  const template =
    (fallbackMonthId && months[fallbackMonthId]) ||
    [...entries].sort((a, b) => (b.year * 100 + b.month) - (a.year * 100 + a.month))[0];

  const targetYear = referenceDate.getFullYear();
  const targetMonth = referenceDate.getMonth() + 1;
  const calendarMonthId = getMonthId(targetYear, targetMonth);

  if (!template) return calendarMonthId;

  const paydayStartDay = Math.max(1, Math.min(31, template.paydayStartDay || 1));
  const direction = template.paydayCycleDirection || 'starts_on_payday';
  if (paydayStartDay === 1) return calendarMonthId;

  const prevMo = targetMonth === 1 ? 12 : targetMonth - 1;
  const prevYr = targetMonth === 1 ? targetYear - 1 : targetYear;
  const nextMo = targetMonth === 12 ? 1 : targetMonth + 1;
  const nextYr = targetMonth === 12 ? targetYear + 1 : targetYear;

  const candidates = [
    { year: nextYr, month: nextMo },
    { year: targetYear, month: targetMonth },
    { year: prevYr, month: prevMo },
  ].map(({ year, month }) => {
    const id = getMonthId(year, month);
    const probe: MonthBudget = {
      id,
      year,
      month,
      salary: template.salary,
      items: [],
      expenses: [],
      paydayStartDay,
      paydayCycleDirection: direction,
    };
    const bounds = getBudgetCycleBounds(probe, referenceDate);
    return { id, bounds };
  });

  const matched = candidates
    .filter((c) => todayStr >= c.bounds.startDate && todayStr <= c.bounds.endDate)
    .sort((a, b) => b.bounds.startDate.localeCompare(a.bounds.startDate));

  return matched[0]?.id || calendarMonthId;
}

/**
 * Ensures there is an existing MonthBudget whose financial cycle covers `referenceDate` (today).
 * If today crossed into a new calendar month or payday cycle that doesn't exist yet, builds a clean
 * new MonthBudget inheriting the latest template's salary, envelopes (unpaid), and payday rules.
 */
export function ensureFinancialPeriodForDate(
  months: Record<string, MonthBudget>,
  referenceDate: Date = new Date(),
  fallbackMonthId?: string
): { targetMonthId: string; createdMonth: MonthBudget | null } {
  const todayStr = formatToDateStr(referenceDate);
  const entries = Object.values(months).filter(Boolean);

  const matchingCycles = entries
    .filter((m) => {
      const { startDate, endDate } = getBudgetCycleBounds(m, referenceDate);
      return todayStr >= startDate && todayStr <= endDate;
    })
    .sort((a, b) => compareCyclesForDatePriority(a, b, referenceDate));

  if (matchingCycles.length > 0) {
    return { targetMonthId: matchingCycles[0].id, createdMonth: null };
  }

  const targetMonthId = resolveExpectedFinancialMonthIdForDate(
    months,
    referenceDate,
    fallbackMonthId
  );

  if (months[targetMonthId]) {
    return { targetMonthId, createdMonth: null };
  }

  const template =
    (fallbackMonthId && months[fallbackMonthId]) ||
    [...entries].sort((a, b) => (b.year * 100 + b.month) - (a.year * 100 + a.month))[0];

  const [yrStr, moStr] = targetMonthId.split('-');
  const yr = parseInt(yrStr, 10) || referenceDate.getFullYear();
  const mo = parseInt(moStr, 10) || referenceDate.getMonth() + 1;

  const templateItems = (template?.items || []).map((it) => ({
    ...it,
    isPaid: false,
    paidAt: undefined,
  }));

  const newMonth = createBlankMonth(yr, mo, templateItems);
  if (template) {
    newMonth.salary = template.salary;
    newMonth.paydayStartDay = template.paydayStartDay;
    newMonth.paydayCycleDirection = template.paydayCycleDirection || 'starts_on_payday';
    newMonth.soldeBreakdown = getSoldeBreakdown(
      { ...newMonth, soldeBreakdown: template.soldeBreakdown },
      newMonth.salary
    );
  } else {
    newMonth.soldeBreakdown = getSoldeBreakdown(newMonth, newMonth.salary);
  }

  return { targetMonthId, createdMonth: newMonth };
}

/**
 * Resolves the exact financial MonthBudget ID (YYYY-MM) that owns `dateStr` (YYYY-MM-DD).
 * Guarantees that any expense recorded for `dateStr` deducts from the relevant financial period
 * and financial month (and never accidentally deducts from a past month).
 */
export function resolveFinancialMonthIdForDate(
  months: Record<string, MonthBudget>,
  dateStr: string,
  preferredMonthId?: string
): string {
  const effectiveDate =
    dateStr && /^\d{4}-\d{2}-\d{2}$/.test(dateStr.trim())
      ? dateStr.trim()
      : formatToDateStr(new Date());

  const parsed = parseDateStrLocal(effectiveDate);
  const validDate = isNaN(parsed.getTime()) ? new Date() : parsed;
  const targetYear = validDate.getFullYear();
  const targetMonth = validDate.getMonth() + 1;
  const targetDay = validDate.getDate();
  const calendarMonthId = getMonthId(targetYear, targetMonth);

  const entries = Object.values(months).filter(Boolean);

  // 1. Find all existing budgets whose financial cycle covers effectiveDate
  const matchingCycles = entries
    .filter((m) => {
      const { startDate, endDate } = getBudgetCycleBounds(m, validDate);
      return effectiveDate >= startDate && effectiveDate <= endDate;
    })
    .sort((a, b) => compareCyclesForDatePriority(a, b, validDate));

  if (matchingCycles.length > 0) {
    const topStartDate = getBudgetCycleBounds(matchingCycles[0], validDate).startDate;
    if (preferredMonthId) {
      const prefMatch = matchingCycles.find((m) => m.id === preferredMonthId);
      if (
        prefMatch &&
        getBudgetCycleBounds(prefMatch, validDate).startDate === topStartDate
      ) {
        return prefMatch.id;
      }
    }
    return matchingCycles[0].id;
  }

  // 2. If calendar month exists and uses standard calendar cycle (day 1), it owns all dates in that month
  if (months[calendarMonthId] && (months[calendarMonthId].paydayStartDay || 1) <= 1) {
    return calendarMonthId;
  }

  // 3. Derive the owning financial month ID using payday settings of calendar/preferred/latest budget
  const refBudget =
    months[calendarMonthId] ||
    (preferredMonthId && months[preferredMonthId]) ||
    [...entries].sort((a, b) => (b.year * 100 + b.month) - (a.year * 100 + a.month))[0];

  const paydayStart = Math.max(1, Math.min(31, refBudget?.paydayStartDay || 1));
  const direction = refBudget?.paydayCycleDirection || 'starts_on_payday';

  if (paydayStart === 1) {
    return calendarMonthId;
  }

  let cycleYear = targetYear;
  let cycleMonth = targetMonth;
  if (direction === 'ends_on_payday') {
    if (targetDay >= paydayStart) {
      cycleMonth = targetMonth === 12 ? 1 : targetMonth + 1;
      cycleYear = targetMonth === 12 ? targetYear + 1 : targetYear;
    }
  } else {
    if (targetDay < paydayStart) {
      cycleMonth = targetMonth === 1 ? 12 : targetMonth - 1;
      cycleYear = targetMonth === 1 ? targetYear - 1 : targetYear;
    }
  }
  const derivedId = getMonthId(cycleYear, cycleMonth);
  if (months[derivedId] || !months[calendarMonthId]) {
    return derivedId;
  }
  const derivedNum = cycleYear * 100 + cycleMonth;
  const calNum = targetYear * 100 + targetMonth;
  return derivedNum >= calNum ? derivedId : calendarMonthId;
}

/**
 * Resolves a valid envelope itemId inside `targetItems` even when an expense was prepared
 * using an envelope ID from another month (e.g., oct-food -> nov-food).
 */
export function findMatchingEnvelopeItemId(
  requestedItemId: string,
  sourceItems: BudgetItem[],
  targetItems: BudgetItem[],
  description: string,
  expenseNature: ExpenseNatureCategory
): string {
  if (!requestedItemId || requestedItemId === '__none__') return '';
  if (targetItems.some((it) => it.id === requestedItemId)) return requestedItemId;

  const sourceItem = sourceItems.find((it) => it.id === requestedItemId);
  if (sourceItem) {
    const exactName = targetItems.find(
      (it) => it.name.trim().toLowerCase() === sourceItem.name.trim().toLowerCase()
    );
    if (exactName) return exactName.id;

    // Strip month-specific prefixes like "2026-10-" or "oct-" when matching IDs
    const normalizedSrcSuffix = requestedItemId
      .replace(/^\d{4}-\d{2}-/, '')
      .replace(/^(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)-/i, '');
    if (normalizedSrcSuffix) {
      const suffixMatch = targetItems.find((it) =>
        it.id
          .replace(/^\d{4}-\d{2}-/, '')
          .replace(/^(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)-/i, '') === normalizedSrcSuffix
      );
      if (suffixMatch) return suffixMatch.id;
    }

    if (sourceItem.isWeeklyFood) {
      const targetFood = targetItems.find((it) => it.isWeeklyFood);
      if (targetFood) return targetFood.id;
    }
  }

  const suggested = suggestEnvelopeForExpense(
    sourceItem?.name || description,
    expenseNature,
    targetItems
  );
  return suggested ? suggested.id : '';
}

/**
 * Returns only expenses recorded on `todayStr` (YYYY-MM-DD), sorted newest first.
 */
export function getTodayExpenses(budget: MonthBudget, todayStr: string): DailyExpense[] {
  return [...(budget.expenses || [])]
    .filter((e) => e.date === todayStr)
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
}

/**
 * Returns only expenses belonging to `weekNumber` (1..4) in the given `budget`, sorted newest first.
 */
export function getWeekExpenses(budget: MonthBudget, weekNumber: number): DailyExpense[] {
  return [...(budget.expenses || [])]
    .filter((e) => (e.weekNumber || resolveExpenseWeekNumber(e.date, budget)) === weekNumber)
    .sort((a, b) => {
      if (a.date !== b.date) return b.date.localeCompare(a.date);
      return (b.createdAt || 0) - (a.createdAt || 0);
    });
}

// =========================================================================
// 5-Day Early Month-End Envelope Deficit Forecast + Trimmable Suggestions
// =========================================================================

export interface TrimmableEnvelopeSuggestion {
  itemId: string;
  itemName: string;
  category: EnvelopeCategory;
  currentAllocated: number;
  currentSpent: number;
  currentRemaining: number;
  suggestedCutAmount: number;
  afterCutRemaining: number;
  usagePct: number;
}

export interface MonthEndDeficitEnvelopeItem {
  item: BudgetItem;
  allocated: number;
  spent: number;
  remaining: number;
  dailyPace: number;
  projectedAdditionalSpend: number;
  projectedDeficit: number;
  trimmableSuggestions: TrimmableEnvelopeSuggestion[];
}

export interface MonthEndDeficitForecastReport {
  isWithin5DaysWindow: boolean;
  daysRemainingInMonth: number;
  totalDaysInMonth: number;
  cycleStartDateStr: string;
  cycleEndDateStr: string;
  totalProjectedDeficit: number;
  atRiskEnvelopes: MonthEndDeficitEnvelopeItem[];
}

export function computeMonthEndEnvelopeDeficitForecast(
  budget: MonthBudget,
  lang: Language = 'ar',
  referenceDate: Date = new Date()
): MonthEndDeficitForecastReport {
  const countdown = getFinancialCountdown(budget, lang, referenceDate);
  const isWithin5DaysWindow =
    !countdown.isPastMonth &&
    !countdown.isFutureMonth &&
    countdown.daysRemainingInMonth <= 5;

  if (!isWithin5DaysWindow) {
    return {
      isWithin5DaysWindow: false,
      daysRemainingInMonth: countdown.daysRemainingInMonth,
      totalDaysInMonth: countdown.totalDaysInMonth,
      cycleStartDateStr: countdown.cycleStartDateStr,
      cycleEndDateStr: countdown.cycleEndDateStr,
      totalProjectedDeficit: 0,
      atRiskEnvelopes: [],
    };
  }

  const items = budget.items || [];
  const expenses = budget.expenses || [];
  const cycleDaysElapsed = Math.max(
    1,
    countdown.totalDaysInMonth - countdown.daysRemainingInMonth
  );
  const horizonDays = Math.max(1, countdown.daysRemainingInMonth);

  const spentByItem: Record<string, number> = {};
  const organicSpentByItem: Record<string, number> = {};
  expenses.forEach((e) => {
    if (!e.itemId) return;
    const amt = Number(e.amount) || 0;
    spentByItem[e.itemId] = (spentByItem[e.itemId] || 0) + amt;
    if (!e.isAdjustment) {
      organicSpentByItem[e.itemId] = (organicSpentByItem[e.itemId] || 0) + amt;
    }
  });

  const atRiskEnvelopes: MonthEndDeficitEnvelopeItem[] = [];

  items.forEach((item) => {
    if (item.isPaid || item.allocatedAmount <= 0) return;
    if (item.expenseType === 'fixed') return;

    const spent = spentByItem[item.id] || 0;
    if (spent <= 0) return;
    const paceBasis =
      (organicSpentByItem[item.id] || 0) > 0 ? organicSpentByItem[item.id] : spent;
    const dailyPace = Number((paceBasis / cycleDaysElapsed).toFixed(2));
    const remaining = Number((item.allocatedAmount - spent).toFixed(2));
    const projectedAdditionalSpend = Number((dailyPace * horizonDays).toFixed(2));
    const projectedEndBalance = Number((remaining - projectedAdditionalSpend).toFixed(2));

    const hasEarlyDeficitRisk =
      remaining < 0 ||
      projectedEndBalance <= -5 ||
      (spent / item.allocatedAmount >= 0.82 && remaining < dailyPace * horizonDays);

    if (!hasEarlyDeficitRisk) return;

    const projectedDeficit = Math.max(
      remaining < 0 ? Math.abs(remaining) : 0,
      Number(Math.max(0, -projectedEndBalance).toFixed(2))
    );
    if (projectedDeficit < 5) return;

    // Discover non-fixed envelopes with healthy surplus that can be safely trimmed
    const candidates: TrimmableEnvelopeSuggestion[] = items
      .filter((cand) => {
        if (cand.id === item.id || cand.isPaid || cand.allocatedAmount <= 0) return false;
        if (cand.expenseType === 'fixed') return false;
        // Never propose trimming loan/debt payments
        if (/دين|قسط|سلف|dette|crédit/i.test(cand.name)) return false;

        const candSpent = spentByItem[cand.id] || 0;
        const candRem = cand.allocatedAmount - candSpent;
        const candPace = (organicSpentByItem[cand.id] || candSpent) / cycleDaysElapsed;
        const safeReserveNeeded = candPace * horizonDays;
        const freeSurplus = candRem - safeReserveNeeded;
        const usagePct = (candSpent / cand.allocatedAmount) * 100;

        return candRem >= 25 && freeSurplus >= 15 && usagePct < 82;
      })
      .map((cand) => {
        const candSpent = spentByItem[cand.id] || 0;
        const candRem = Number((cand.allocatedAmount - candSpent).toFixed(2));
        const candPace = (organicSpentByItem[cand.id] || candSpent) / cycleDaysElapsed;
        const safeReserveNeeded = candPace * horizonDays;
        const maxSafeCut = Math.max(0, Math.floor((candRem - safeReserveNeeded) * 0.85));
        const rawCut = Math.min(Math.ceil(projectedDeficit), maxSafeCut);
        const suggestedCutAmount =
          rawCut >= 20 ? Math.floor(rawCut / 5) * 5 : Math.max(10, rawCut);

        return {
          itemId: cand.id,
          itemName: cand.name,
          category: cand.category,
          currentAllocated: cand.allocatedAmount,
          currentSpent: candSpent,
          currentRemaining: candRem,
          suggestedCutAmount: Math.min(candRem, suggestedCutAmount),
          afterCutRemaining: Number(Math.max(0, candRem - Math.min(candRem, suggestedCutAmount)).toFixed(2)),
          usagePct: Math.round((candSpent / cand.allocatedAmount) * 100),
          _priority:
            cand.category === 'occasions_luxuries'
              ? 1
              : cand.category === 'debts_savings'
              ? 3
              : 2,
        };
      })
      .filter((c) => c.suggestedCutAmount >= 10)
      .sort((a, b) => {
        if (a._priority !== b._priority) return a._priority - b._priority;
        return b.currentRemaining - a.currentRemaining;
      })
      .slice(0, 3)
      .map(({ _priority: _omit, ...rest }) => rest);

    atRiskEnvelopes.push({
      item,
      allocated: item.allocatedAmount,
      spent,
      remaining,
      dailyPace,
      projectedAdditionalSpend,
      projectedDeficit,
      trimmableSuggestions: candidates,
    });
  });

  atRiskEnvelopes.sort((a, b) => b.projectedDeficit - a.projectedDeficit);
  const totalProjectedDeficit = Number(
    atRiskEnvelopes.reduce((sum, e) => sum + e.projectedDeficit, 0).toFixed(2)
  );

  return {
    isWithin5DaysWindow: true,
    daysRemainingInMonth: countdown.daysRemainingInMonth,
    totalDaysInMonth: countdown.totalDaysInMonth,
    cycleStartDateStr: countdown.cycleStartDateStr,
    cycleEndDateStr: countdown.cycleEndDateStr,
    totalProjectedDeficit,
    atRiskEnvelopes,
  };
}

// =========================================================================
// Payday Arrival Engine: Ended-Period Analysis & Attijariwafa Auto-Deposit
// =========================================================================

export interface EndedPeriodEnvelopeRecommendation {
  item: BudgetItem;
  previousAllocated: number;
  previousSpent: number;
  variance: number; // positive = underspent surplus, negative = overspent deficit
  recommendedAllocated: number;
  actionType: 'boost' | 'trim' | 'protect_fixed' | 'keep';
  reason: string;
}

export interface EndedPeriodPaydayAnalysis {
  endedMonthId: string | null;
  endedMonthLabel: string;
  endedCycleRangeLabel: string;
  endedSalary: number;
  endedTotalSpent: number;
  remainingSurplus: number; // باقي الشهر السابق (always >= 0)
  overspendDeficit: number; // عجز الشهر السابق if spent > salary
  unpaidDebts: number;
  endedBreakdown: SoldeBreakdown;
  recommendedRolloverAction: PaydayRolloverAction;
  envelopeRecommendations: EndedPeriodEnvelopeRecommendation[];
  totalRecommendedAllocated: number;
  insights: string[];
}

export function getPreviousExistingMonthBudget(
  months: Record<string, MonthBudget>,
  targetMonthId: string
): MonthBudget | null {
  const sortedIds = Object.keys(months).sort();
  const earlierIds = sortedIds.filter((id) => id < targetMonthId);
  if (earlierIds.length > 0) {
    return months[earlierIds[earlierIds.length - 1]] || null;
  }
  return null;
}

export function analyzeEndedPeriodForPayday(
  endedBudget: MonthBudget | null,
  targetSalary: number,
  targetTemplateItems: BudgetItem[],
  lang: Language = 'ar'
): EndedPeriodPaydayAnalysis {
  const safeSalary = Math.max(0, Number(targetSalary) || 0);
  const endedSalary = endedBudget ? getBudgetTotalResources(endedBudget) : 0;
  const endedTotalSpent = endedBudget ? calculateTotalSpent(endedBudget.expenses) : 0;
  const rawRemaining = endedSalary - endedTotalSpent;
  const remainingSurplus = Math.max(0, Number(rawRemaining.toFixed(2)));
  const overspendDeficit = rawRemaining < 0 ? Number(Math.abs(rawRemaining).toFixed(2)) : 0;
  const unpaidDebts = endedBudget ? calculateUnpaidDebts(endedBudget.items) : 0;
  const endedBreakdown = endedBudget
    ? getSoldeBreakdown(endedBudget, rawRemaining)
    : { especes: 0, attijari: 0, cih: 0, lastUpdated: new Date().toISOString() };

  const sourceItems =
    targetTemplateItems.length > 0 ? targetTemplateItems : endedBudget?.items || [];

  const prevSpentByName: Record<string, { spent: number; allocated: number }> = {};
  if (endedBudget) {
    endedBudget.items.forEach((it) => {
      const sp = calculateItemSpent(it.id, endedBudget.expenses);
      prevSpentByName[it.name.trim().toLowerCase()] = {
        spent: sp,
        allocated: it.allocatedAmount,
      };
    });
  }

  // Build smart envelope recommendations grounded in the ended period's actual spending
  const rawRecs: EndedPeriodEnvelopeRecommendation[] = sourceItems.map((it) => {
    const prevStat = prevSpentByName[it.name.trim().toLowerCase()];
    const previousAllocated = prevStat ? prevStat.allocated : it.allocatedAmount;
    const previousSpent = prevStat ? prevStat.spent : 0;
    const variance = Number((previousAllocated - previousSpent).toFixed(2));

    if (it.expenseType === 'fixed') {
      return {
        item: it,
        previousAllocated,
        previousSpent,
        variance,
        recommendedAllocated: it.allocatedAmount,
        actionType: 'protect_fixed',
        reason:
          lang === 'ar'
            ? 'التزام ثابت محمي بالأولوية'
            : 'Charge fixe protégée en priorité',
      };
    }

    // Variable envelope: learn directly from ended month performance
    if (prevStat && previousAllocated > 0) {
      if (previousSpent > previousAllocated * 1.05) {
        const needed = Math.ceil((previousSpent * 1.05) / 10) * 10;
        const cappedBoost = Math.min(needed, Math.round(previousAllocated * 1.35));
        return {
          item: it,
          previousAllocated,
          previousSpent,
          variance,
          recommendedAllocated: cappedBoost,
          actionType: 'boost',
          reason:
            lang === 'ar'
              ? `سجل عجزاً في الفترة المنتهية (${formatMAD(previousSpent, lang)} مصروف) — زيادة مقترحة`
              : `Dépassé en période écoulée (${formatMAD(previousSpent, lang)}) — hausse suggérée`,
        };
      }

      if (previousSpent < previousAllocated * 0.6 && previousAllocated >= 100) {
        // Trim unused margin while preserving a 25% comfort buffer over actual spent
        const trimmed = Math.max(
          Math.ceil((previousSpent * 1.25) / 10) * 10,
          Math.round(previousAllocated * 0.65)
        );
        const safeTrimmed = Math.min(previousAllocated, trimmed);
        return {
          item: it,
          previousAllocated,
          previousSpent,
          variance,
          recommendedAllocated: safeTrimmed,
          actionType: safeTrimmed < previousAllocated ? 'trim' : 'keep',
          reason:
            lang === 'ar'
              ? `استهلاك منخفض بالفترة المنتهية (وفّر ${formatMAD(variance, lang)}) — تقليص ذكي`
              : `Sous-consommé (${formatMAD(variance, lang)} épargnés) — ajustement à la baisse`,
        };
      }
    }

    return {
      item: it,
      previousAllocated,
      previousSpent,
      variance,
      recommendedAllocated: it.allocatedAmount,
      actionType: 'keep',
      reason:
        lang === 'ar'
          ? 'أداء متوازن في الفترة المنتهية'
          : 'Équilibré sur la période écoulée',
    };
  });

  // Normalize non-fixed recommendations cleanly so total fits safeSalary
  const rawTotal = rawRecs.reduce((s, r) => s + r.recommendedAllocated, 0);
  if (safeSalary > 0 && rawTotal > safeSalary) {
    const excess = rawTotal - safeSalary;
    const flexRows = rawRecs.filter(
      (r) => r.actionType !== 'protect_fixed' && r.recommendedAllocated > 0
    );
    const flexSum = flexRows.reduce((s, r) => s + r.recommendedAllocated, 0);
    if (flexSum > 0) {
      let cutAcc = 0;
      flexRows.forEach((r, idx) => {
        const cut =
          idx === flexRows.length - 1
            ? Math.min(r.recommendedAllocated, Math.max(0, excess - cutAcc))
            : Math.min(
                r.recommendedAllocated,
                Number(((excess * r.recommendedAllocated) / flexSum).toFixed(2))
              );
        r.recommendedAllocated = Number(Math.max(0, r.recommendedAllocated - cut).toFixed(2));
        cutAcc = Number((cutAcc + cut).toFixed(2));
      });
    }
  } else if (safeSalary > 0 && rawTotal < safeSalary) {
    const surplusAlloc = Number((safeSalary - rawTotal).toFixed(2));
    const savingsRow =
      rawRecs.find(
        (r) =>
          r.item.icon === 'PiggyBank' ||
          /شياطة|ادخار|احتياط|épargne/i.test(r.item.name)
      ) || rawRecs.find((r) => r.item.category === 'debts_savings');
    if (savingsRow && surplusAlloc >= 1) {
      savingsRow.recommendedAllocated = Number(
        (savingsRow.recommendedAllocated + surplusAlloc).toFixed(2)
      );
      savingsRow.actionType = 'boost';
      savingsRow.reason =
        lang === 'ar'
          ? `توجيه الفائض المتاح (+${formatMAD(surplusAlloc, lang)}) لصندوق الاحتياط`
          : `Surplus réaffecté (+${formatMAD(surplusAlloc, lang)}) à l’épargne`;
    }
  }

  const totalRecommendedAllocated = Number(
    rawRecs.reduce((s, r) => s + r.recommendedAllocated, 0).toFixed(2)
  );

  let recommendedRolloverAction: PaydayRolloverAction = 'keep_in_accounts';
  if (remainingSurplus <= 0) {
    recommendedRolloverAction = 'fresh_salary_only';
  } else if (unpaidDebts > 0) {
    recommendedRolloverAction = 'rehausser_salaire';
  } else if (remainingSurplus >= 300) {
    recommendedRolloverAction = 'epargne_buffer';
  } else {
    recommendedRolloverAction = 'rehausser_salaire';
  }

  const insights: string[] = [];
  if (endedBudget) {
    const endedLabel = getMonthLabel(endedBudget.year, endedBudget.month, lang);
    if (remainingSurplus > 0) {
      insights.push(
        lang === 'ar'
          ? `اختتمت فترة ${endedLabel} بفائض ${formatMAD(remainingSurplus, lang)} (كاش: ${formatMAD(endedBreakdown.especes, lang)}، التجاري: ${formatMAD(endedBreakdown.attijari, lang)}، CIH: ${formatMAD(endedBreakdown.cih, lang)}).`
          : `${endedLabel} clôturé avec un surplus de ${formatMAD(remainingSurplus, lang)}.`
      );
    } else if (overspendDeficit > 0) {
      insights.push(
        lang === 'ar'
          ? `فترة ${endedLabel} سجلت تجاوزاً بـ ${formatMAD(overspendDeficit, lang)} — يُنصح بضبط الأظرفة المرنة هذا الشهر.`
          : `${endedLabel} a enregistré un dépassement de ${formatMAD(overspendDeficit, lang)}.`
      );
    }
    const boostedCount = rawRecs.filter((r) => r.actionType === 'boost').length;
    const trimmedCount = rawRecs.filter((r) => r.actionType === 'trim').length;
    if (boostedCount > 0 || trimmedCount > 0) {
      insights.push(
        lang === 'ar'
          ? `بناءً على الصرف الفعلي للفترة المنتهية: يُقترح تعزيز ${boostedCount} أظرفة وتقليص ${trimmedCount} أظرفة لتجنب أي عجز.`
          : `Basé sur l’historique : ${boostedCount} enveloppe(s) à renforcer et ${trimmedCount} à optimiser.`
      );
    }
  } else {
    insights.push(
      lang === 'ar'
        ? `سيتم صب مبلغ الأجرة (${formatMAD(safeSalary, lang)}) مباشرة في حساب التجاري وفا بنك وتفعيل الشهر المالي الجديد.`
        : `Le salaire (${formatMAD(safeSalary, lang)}) sera crédité directement sur Attijariwafa Bank.`
    );
  }

  return {
    endedMonthId: endedBudget?.id || null,
    endedMonthLabel: endedBudget
      ? getMonthLabel(endedBudget.year, endedBudget.month, lang)
      : lang === 'ar'
      ? 'بداية جديدة'
      : 'Nouveau départ',
    endedCycleRangeLabel: endedBudget ? getBudgetCycleRangeLabel(endedBudget, lang) : '',
    endedSalary,
    endedTotalSpent,
    remainingSurplus,
    overspendDeficit,
    unpaidDebts,
    endedBreakdown,
    recommendedRolloverAction,
    envelopeRecommendations: rawRecs,
    totalRecommendedAllocated,
    insights,
  };
}

export function depositSalaryToAttijariBreakdown(params: {
  endedBudget: MonthBudget | null;
  baseSalary: number;
  carriedSurplus: number;
  rolloverAction: PaydayRolloverAction;
  existingTargetBreakdown?: SoldeBreakdown;
  alreadySpentInTarget?: number;
}): {
  effectiveTotalBudget: number;
  soldeBreakdown: SoldeBreakdown;
} {
  const {
    endedBudget,
    baseSalary,
    carriedSurplus,
    rolloverAction,
    alreadySpentInTarget = 0,
  } = params;
  const safeBaseSalary = Math.max(0, Number(baseSalary) || 0);
  const safeCarried =
    rolloverAction === 'fresh_salary_only' ? 0 : Math.max(0, Number(carriedSurplus) || 0);

  const effectiveTotalBudget = Number((safeBaseSalary + safeCarried).toFixed(2));
  const nowIso = new Date().toISOString();

  if (safeCarried <= 0 || !endedBudget) {
    return {
      effectiveTotalBudget: safeBaseSalary,
      soldeBreakdown: {
        especes: 0,
        attijari: Number(Math.max(0, safeBaseSalary - alreadySpentInTarget).toFixed(2)),
        cih: 0,
        lastUpdated: nowIso,
      },
    };
  }

  const endedSpent = calculateTotalSpent(endedBudget.expenses);
  const prevRaw = Math.max(0, getBudgetTotalResources(endedBudget) - endedSpent);
  const prevSb = getSoldeBreakdown(endedBudget, prevRaw);
  const prevTotalPositive =
    Math.max(0, prevSb.especes) + Math.max(0, prevSb.attijari) + Math.max(0, prevSb.cih);

  let carryEsp = 0;
  let carryAtt = 0;
  let carryCih = 0;
  if (prevTotalPositive > 0) {
    const ratio = safeCarried / prevTotalPositive;
    carryEsp = Number((Math.max(0, prevSb.especes) * ratio).toFixed(2));
    carryAtt = Number((Math.max(0, prevSb.attijari) * ratio).toFixed(2));
    carryCih = Number(Math.max(0, safeCarried - carryEsp - carryAtt).toFixed(2));
  } else {
    carryAtt = safeCarried;
  }

  // Incoming salary ALWAYS credits Attijariwafa Bank directly!
  const attijariAfterSalary = Number(
    Math.max(0, carryAtt + safeBaseSalary - alreadySpentInTarget).toFixed(2)
  );

  return {
    effectiveTotalBudget,
    soldeBreakdown: {
      especes: carryEsp,
      attijari: attijariAfterSalary,
      cih: carryCih,
      lastUpdated: nowIso,
    },
  };
}

export function buildPaydayCycleKey(budget: MonthBudget): string {
  const { startDate, endDate } = getBudgetCycleBounds(budget);
  return `${budget.id}::${startDate}::${endDate}`;
}

export function getSuggestedPaydayArrivalMode(
  budget: MonthBudget,
  settingsMode: PaydayArrivalMode = 'suggested'
): PaydayArrivalMode {
  return budget.paydayArrivalState?.mode || settingsMode;
}
