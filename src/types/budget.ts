export type StandardEnvelopeCategory = 'essentials' | 'occasions_luxuries' | 'debts_savings';
export type EnvelopeCategory = StandardEnvelopeCategory | string;

export type StandardExpenseNature =
  | 'food'
  | 'essentials'
  | 'occasions_luxuries'
  | 'debts_savings'
  | 'divers';
export type ExpenseNatureCategory = StandardExpenseNature | string;

export const OPEN_EXPENSE_NATURE_ORDER: StandardExpenseNature[] = [
  'food',
  'essentials',
  'occasions_luxuries',
  'debts_savings',
  'divers',
];

export const OPEN_EXPENSE_NATURES: Record<
  StandardExpenseNature,
  {
    id: StandardExpenseNature;
    titleAr: string;
    shortAr: string;
    titleFr: string;
    shortFr: string;
    emoji: string;
    textClass: string;
    bgSoftClass: string;
    borderClass: string;
    barClass: string;
  }
> = {
  food: {
    id: 'food',
    titleAr: 'التغذية والمواد الغذائية',
    shortAr: 'التغذية',
    titleFr: 'Alimentation & Courses',
    shortFr: 'Alimentation',
    emoji: '🛒',
    textClass: 'text-emerald-700 dark:text-emerald-400',
    bgSoftClass: 'bg-emerald-50/75 dark:bg-emerald-950/35',
    borderClass: 'border-emerald-200 dark:border-emerald-800/60',
    barClass: 'bg-emerald-600 dark:bg-emerald-500',
  },
  essentials: {
    id: 'essentials',
    titleAr: 'الأساسيات والفواتير',
    shortAr: 'الأساسيات',
    titleFr: 'Essentiels & Factures',
    shortFr: 'Essentiels',
    emoji: '🏠',
    textClass: 'text-sky-700 dark:text-sky-400',
    bgSoftClass: 'bg-sky-50/75 dark:bg-sky-950/35',
    borderClass: 'border-sky-200 dark:border-sky-800/60',
    barClass: 'bg-sky-600 dark:bg-sky-500',
  },
  occasions_luxuries: {
    id: 'occasions_luxuries',
    titleAr: 'الكماليات والترفيه',
    shortAr: 'الكماليات',
    titleFr: 'Loisirs, Luxe & Occasions',
    shortFr: 'Loisirs / Luxe',
    emoji: '✨',
    textClass: 'text-amber-700 dark:text-amber-400',
    bgSoftClass: 'bg-amber-50/75 dark:bg-amber-950/35',
    borderClass: 'border-amber-200 dark:border-amber-800/60',
    barClass: 'bg-amber-500 dark:bg-amber-400',
  },
  debts_savings: {
    id: 'debts_savings',
    titleAr: 'التوفير والديون',
    shortAr: 'التوفير والديون',
    titleFr: 'Épargne & Dettes',
    shortFr: 'Épargne / Dettes',
    emoji: '🏦',
    textClass: 'text-indigo-700 dark:text-indigo-400',
    bgSoftClass: 'bg-indigo-50/75 dark:bg-indigo-950/35',
    borderClass: 'border-indigo-200 dark:border-indigo-800/60',
    barClass: 'bg-indigo-600 dark:bg-indigo-500',
  },
  divers: {
    id: 'divers',
    titleAr: 'متنوعات وطارئ (Divers)',
    shortAr: 'Divers متنوعة',
    titleFr: 'Divers & Imprévus',
    shortFr: 'Divers',
    emoji: '📦',
    textClass: 'text-violet-700 dark:text-violet-400',
    bgSoftClass: 'bg-violet-50/75 dark:bg-violet-950/35',
    borderClass: 'border-violet-200 dark:border-violet-800/60',
    barClass: 'bg-violet-600 dark:bg-violet-500',
  },
};

export type ExpenseType = 'fixed' | 'variable';
export type BudgetDistributionMode =
  | 'envelopes'
  | 'percentage_rules'
  | 'fixed_variable'
  | 'rule_50_30_20'
  | 'envelopes_only'
  | 'hybrid'
  | 'zero_based';

export type BudgetStrategyMethod = 'rule_50_30_20' | 'envelopes_only' | 'hybrid' | 'zero_based';

export interface BudgetItem {
  id: string;
  name: string;
  category: EnvelopeCategory;
  allocatedAmount: number;
  percentage?: number; // Calculated or manual % of salary
  expenseType?: ExpenseType; // 'fixed' (ثابتة) or 'variable' (متغيرة)
  isWeeklyFood?: boolean;
  weeklyAllocation?: number[]; // [500, 500, 500, 500] for 4 weeks
  isPaid?: boolean;
  dueDay?: number; // 1 - 31 (day of the month for fixed bills / deadlines / échéances)
  autoRecordOnDue?: boolean; // Automatic recording when due date arrives
  replicateNextMonths?: boolean; // Auto recurring across future months
  paidAt?: string; // Date when marked as paid
  notes?: string;
  icon?: string;
}

export interface AutoRolloverSettings {
  enabled: boolean;
  mode: 'manual' | 'auto';
  destination: 'rehausser_salaire' | 'epargne_buffer' | 'smart_distribute';
  cloturePreference?: 'auto' | 'manual';
}

export const DEFAULT_AUTO_ROLLOVER_SETTINGS: AutoRolloverSettings = {
  enabled: true,
  mode: 'auto',
  destination: 'epargne_buffer',
  cloturePreference: 'auto',
};

export interface ExpenseLocation {
  lat: number;
  lng: number;
  address?: string;
  placeName?: string;
  placeId?: string;
}

export interface DailyExpense {
  id: string;
  date: string; // YYYY-MM-DD
  time?: string; // HH:mm e.g. "14:35"
  itemId: string; // Envelope ID if withdrawn from an envelope, or '' when direct from account balance without touching any envelope
  expenseNature?: ExpenseNatureCategory; // Open destination/nature classification independent of envelope source
  customNatureLabel?: string; // Optional custom tag/detail for open or divers spending
  weekNumber?: number; // 1 | 2 | 3 | 4
  amount: number;
  description: string;
  location?: ExpenseLocation;
  createdAt: number;
  paymentSource?: 'especes' | 'attijari' | 'cih';
  isAdjustment?: boolean; // Flag if this is a reconciliation / régularisation entry
  adjustmentType?: 'manual' | 'auto_smart';
  targetRealSolde?: number;
  previousAppSolde?: number;
}

export type PaymentAccountSource = 'especes' | 'attijari' | 'cih';

export interface SoldeBreakdown {
  especes: number; // Cash in pocket (كاش في الجيب)
  attijari: number; // Attijariwafa bank (التجاري وفا بنك)
  cih: number; // CIH Bank (بنك سياش)
  lastUpdated?: string;
}

export const DEFAULT_SOLDE_BREAKDOWN: SoldeBreakdown = {
  especes: 1500,
  attijari: 3500,
  cih: 2000,
};

export interface SoldeAdjustmentLog {
  id: string;
  monthId: string;
  date: string;
  time: string;
  mode: 'manual' | 'auto_smart';
  accountScope?: 'all' | PaymentAccountSource;
  actionType?: 'expense_adjustment' | 'account_transfer';
  previousAppSolde: number;
  realCashSolde: number;
  differenceMAD: number; // positive = deficit (app > real), negative = surplus (real > app)
  envelopeId: string;
  envelopeName: string;
  note: string;
  createdAt: number;
}

export interface QuickExpenseShortcut {
  id: string;
  label: string;
  amount: number;
  itemId?: string;
  expenseNature?: ExpenseNatureCategory;
  iconName?: string;
  isAutoDetected?: boolean;
  frequencyCount?: number;
}

export const DEFAULT_QUICK_SHORTCUTS: QuickExpenseShortcut[] = [
  { id: 'sc-1', label: 'خضار وسوق أسبوعي', amount: 80, iconName: 'ShoppingBag' },
  { id: 'sc-2', label: 'قهوة وسناك', amount: 16, iconName: 'Coffee' },
  { id: 'sc-3', label: 'إيسانص الموتور', amount: 40, iconName: 'Fuel' },
  { id: 'sc-4', label: 'طاكسي وتوصيل', amount: 20, iconName: 'Tag' },
  { id: 'sc-5', label: 'حليب وخبز', amount: 25, iconName: 'Receipt' },
];

export interface PostponedItem {
  id: string;
  targetMonth: string; // "YYYY-MM" e.g. "2026-11"
  title: string;
  amount: number;
  category: EnvelopeCategory;
  isResolved: boolean;
  notes?: string;
}

export interface RolloverInfo {
  fromMonthId: string;
  carriedSavings: number; // Rest of savings buffer rolled over
  unpaidDebts: number; // Unpaid debts carried forward
  rolledAt: string;
}

export interface CustomWeekConfig {
  weekNumber: number; // 1, 2, 3, 4
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  label: string;
  allocatedAmount?: number;
}

export type PaydayArrivalMode = 'auto' | 'manual' | 'suggested';
export type PaydayRolloverAction =
  | 'rehausser_salaire'
  | 'epargne_buffer'
  | 'smart_distribute'
  | 'keep_in_accounts'
  | 'fresh_salary_only';

export interface PaydayArrivalState {
  arrivedAt: string;
  cycleKey: string;
  mode: PaydayArrivalMode;
  salaryDeposited: number;
  creditedTo: 'attijari';
  previousMonthId?: string;
  rolledAmount?: number;
  rolloverAction?: PaydayRolloverAction;
  notes?: string;
}

export interface PaydayArrivalSettings {
  arrivalMode: PaydayArrivalMode;
  autoDetectOnLaunch: boolean;
  defaultRolloverAction: PaydayRolloverAction;
  autoApplyEndedPeriodSuggestions: boolean;
  lastPromptedCycleKey?: string;
}

export type ExternalTransferCategory =
  | 'freelance_bonus'
  | 'family_support'
  | 'reimbursement'
  | 'sale_refund'
  | 'other';

export interface AccountFundingTransfer {
  id: string;
  monthId: string;
  targetAccount: PaymentAccountSource; // 'attijari' | 'cih' | 'especes'
  amount: number;
  sourceLabel: string;
  category: ExternalTransferCategory;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  note?: string;
  targetItemId?: string;
  boostEnvelopeAllocation?: boolean;
  createdAt: number;
}

export interface AccountTransferLog {
  id: string;
  monthId: string;
  fromAccount: PaymentAccountSource;
  toAccount: PaymentAccountSource;
  amount: number;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  note?: string;
  createdAt: number;
}

export interface MonthBudget {
  id: string; // "YYYY-MM" e.g. "2026-10"
  year: number;
  month: number; // 1-12
  salary: number;
  extraTransfers?: AccountFundingTransfer[];
  accountTransfers?: AccountTransferLog[];
  items: BudgetItem[];
  expenses: DailyExpense[];
  paydayStartDay?: number; // e.g. 1 (default) or 25, 26, 28, 29, 30
  paydayCycleDirection?: 'starts_on_payday' | 'ends_on_payday';
  customCycleStartDate?: string; // Optional specific financial period start YYYY-MM-DD
  customCycleEndDate?: string; // Optional specific financial period end YYYY-MM-DD
  customWeeks?: CustomWeekConfig[];
  distributionMode?: BudgetDistributionMode; // 'envelopes' | 'percentage_rules' | 'fixed_variable' | 'rule_50_30_20' | 'envelopes_only' | 'hybrid' | 'zero_based'
  budgetStrategy?: BudgetStrategyMethod;
  clotureMode?: 'auto' | 'manual';
  lastClotureDate?: string;
  paydayCreditedCycles?: string[];
  paydayArrivalState?: PaydayArrivalState;
  rolloverInfo?: RolloverInfo;
  soldeBreakdown?: SoldeBreakdown;
  notes?: string;
}

export interface CategoryMeta {
  id: string;
  key?: string; // alias for id
  title: string;
  subtitle: string;
  titleAr?: string;
  titleFr?: string;
  descriptionAr?: string;
  descriptionFr?: string;
  icon: string;
  color: string;
  bgColor: string;
  borderColor: string;
  barColor: string;
  isCustom?: boolean;
  targetPercentage?: number; // e.g. 50% for essentials, 30% for occasions, 20% for savings
}

export const DEFAULT_CATEGORIES_META: Record<StandardEnvelopeCategory, CategoryMeta> = {
  essentials: {
    id: 'essentials',
    key: 'essentials',
    title: 'الأساسيات والالتزامات الثابتة',
    subtitle: 'الظرف الأول: الكراء، التغذية، الوالدين، الفواتير',
    titleAr: 'الأساسيات والالتزامات الثابتة',
    titleFr: '1ère Enveloppe : Dépenses de Base & Fixes',
    descriptionAr: 'الكراء، التغذية، فواتير الماء والكهرباء، التنقل، ومصروف البيت',
    descriptionFr: 'Loyer, alimentation, factures, transport et charges du foyer',
    icon: 'Home',
    color: 'text-emerald-700 dark:text-emerald-400',
    bgColor: 'bg-emerald-50/60 dark:bg-emerald-950/20',
    borderColor: 'border-emerald-200 dark:border-emerald-800/40',
    barColor: 'bg-emerald-600 dark:bg-emerald-500',
    targetPercentage: 50,
  },
  occasions_luxuries: {
    id: 'occasions_luxuries',
    key: 'occasions_luxuries',
    title: 'المناسبات والكماليات والطلاير',
    subtitle: 'الظرف الثاني: تسقيعة الطلاير، العطلة، الهدايا، المصروف',
    titleAr: 'المناسبات والكماليات والطلاير',
    titleFr: '2ème Enveloppe : Occasions & Loisirs',
    descriptionAr: 'تسقيعة الطلاير، العطلة، الهدايا، القهوة والمصروف الشخصي',
    descriptionFr: 'Tapissier, vacances, cadeaux, sorties et loisirs',
    icon: 'Sparkles',
    color: 'text-amber-700 dark:text-amber-400',
    bgColor: 'bg-amber-50/60 dark:bg-amber-950/20',
    borderColor: 'border-amber-200 dark:border-amber-800/40',
    barColor: 'bg-amber-500 dark:bg-amber-400',
    targetPercentage: 30,
  },
  debts_savings: {
    id: 'debts_savings',
    key: 'debts_savings',
    title: 'الديون والادخار',
    subtitle: 'الظرف الثالث: دين الموتور وشياطة الاحتياط',
    titleAr: 'الديون والادخار',
    titleFr: '3ème Enveloppe : Dettes & Épargne',
    descriptionAr: 'دين الموتور، وشياطة الاحتياط / ادخار رمزي',
    descriptionFr: 'Remboursement crédit moto et réserve d’épargne',
    icon: 'PiggyBank',
    color: 'text-blue-700 dark:text-blue-400',
    bgColor: 'bg-blue-50/60 dark:bg-blue-950/20',
    borderColor: 'border-blue-200 dark:border-blue-800/40',
    barColor: 'bg-blue-600 dark:bg-blue-500',
    targetPercentage: 20,
  },
};

// Backward-compatible alias
export const CATEGORIES_META = DEFAULT_CATEGORIES_META;
export const DEFAULT_CATEGORIES_LIST: CategoryMeta[] = Object.values(DEFAULT_CATEGORIES_META);

export interface GoalContribution {
  id: string;
  date: string;
  amount: number;
  type: 'deposit' | 'withdraw';
  note?: string;
}

export interface FinancialGoal {
  id: string;
  title: string;
  category: 'emergency' | 'holiday' | 'purchase' | 'project' | 'investment' | 'other';
  targetAmount: number;
  currentAmount: number;
  targetDate?: string; // YYYY-MM-DD
  monthlyContribution?: number;
  notes?: string;
  icon?: string;
  color?: string;
  isCompleted?: boolean;
  createdAt: number;
  contributions?: GoalContribution[];
}

export const DEFAULT_FINANCIAL_GOALS: FinancialGoal[] = [
  {
    id: 'goal-emergency-fund',
    title: 'صندوق الطوارئ وشياطة الاحتياط',
    category: 'emergency',
    targetAmount: 15000,
    currentAmount: 4200,
    targetDate: '2026-12-31',
    monthlyContribution: 500,
    notes: 'أمان مالي للأخ فهد لأي طارئ غير متوقع أو مصاريف صحية',
    icon: 'ShieldAlert',
    color: 'emerald',
    createdAt: Date.now() - 60 * 86400000,
    contributions: [
      { id: 'c1', date: '2026-09-01', amount: 2000, type: 'deposit', note: 'الرصيد الافتتاحي' },
      { id: 'c2', date: '2026-10-01', amount: 1200, type: 'deposit', note: 'وفر الشهر الماضي' },
      { id: 'c3', date: '2026-10-15', amount: 1000, type: 'deposit', note: 'مكافأة عمل' },
    ],
  },
  {
    id: 'goal-eid-adha',
    title: 'صندوق العيد الكبير والأعياد',
    category: 'holiday',
    targetAmount: 4000,
    currentAmount: 1800,
    targetDate: '2027-05-20',
    monthlyContribution: 400,
    notes: 'شراء أضحية العيد بدون ضغط الميزانية الشهرية',
    icon: 'Sparkles',
    color: 'amber',
    createdAt: Date.now() - 40 * 86400000,
    contributions: [
      { id: 'c4', date: '2026-09-10', amount: 900, type: 'deposit', note: 'دفعة شتنبر' },
      { id: 'c5', date: '2026-10-05', amount: 900, type: 'deposit', note: 'دفعة أكتوبر' },
    ],
  },
  {
    id: 'goal-new-tech',
    title: 'تجهيز معدات العمل والمكتب (حاسوب جديد)',
    category: 'purchase',
    targetAmount: 8000,
    currentAmount: 3500,
    targetDate: '2027-02-28',
    monthlyContribution: 600,
    notes: 'تحديث المعدات التقنية والإنتاجية',
    icon: 'Laptop',
    color: 'blue',
    createdAt: Date.now() - 30 * 86400000,
    contributions: [
      { id: 'c6', date: '2026-09-25', amount: 2000, type: 'deposit', note: 'توفير أولي' },
      { id: 'c7', date: '2026-10-10', amount: 1500, type: 'deposit', note: 'دفعة منتصف الشهر' },
    ],
  },
];

/**
 * Returns the active week number (1, 2, 3, or 4) aligned with the financial month/cycle
 * starting from paydayStartDay (e.g. 25th of month or 1st of month).
 */
export function getCurrentMonthWeek(
  dayOfMonthOrDate?: number | string | Date,
  paydayStartDay: number = 1,
  year?: number,
  month?: number
): number {
  if ((paydayStartDay === 1 || !paydayStartDay) && typeof dayOfMonthOrDate === 'number' && !isNaN(dayOfMonthOrDate)) {
    if (dayOfMonthOrDate <= 7) return 1;
    if (dayOfMonthOrDate <= 14) return 2;
    if (dayOfMonthOrDate <= 21) return 3;
    return 4;
  }

  let dateStr: string;
  if (typeof dayOfMonthOrDate === 'string' && dayOfMonthOrDate.includes('-')) {
    dateStr = dayOfMonthOrDate;
  } else if (dayOfMonthOrDate instanceof Date) {
    const y = dayOfMonthOrDate.getFullYear();
    const m = String(dayOfMonthOrDate.getMonth() + 1).padStart(2, '0');
    const d = String(dayOfMonthOrDate.getDate()).padStart(2, '0');
    dateStr = `${y}-${m}-${d}`;
  } else {
    const now = new Date();
    const y = year || now.getFullYear();
    const m = String(month || (now.getMonth() + 1)).padStart(2, '0');
    const d = typeof dayOfMonthOrDate === 'number' && !isNaN(dayOfMonthOrDate)
      ? String(dayOfMonthOrDate).padStart(2, '0')
      : String(now.getDate()).padStart(2, '0');
    dateStr = `${y}-${m}-${d}`;
  }

  const parts = dateStr.split('-');
  const y = year || parseInt(parts[0], 10);
  const m = month || parseInt(parts[1], 10);
  const d = parseInt(parts[2], 10);

  const startDay = Math.max(1, Math.min(31, paydayStartDay || 1));
  if (startDay === 1) {
    if (d <= 7) return 1;
    if (d <= 14) return 2;
    if (d <= 21) return 3;
    return 4;
  }

  // When payday > 1, determine the financial cycle start date
  let cycleYear = y;
  let cycleMonth = m;
  if (d < startDay) {
    cycleMonth = m === 1 ? 12 : m - 1;
    cycleYear = m === 1 ? y - 1 : y;
  }

  const cycleStart = new Date(cycleYear, cycleMonth - 1, startDay);
  const curDate = new Date(y, m - 1, d);

  const diffMs = curDate.getTime() - cycleStart.getTime();
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

  if (diffDays < 7) return 1;
  if (diffDays < 14) return 2;
  if (diffDays < 21) return 3;
  return 4;
}

export interface ScheduledExpense {
  id: string;
  title: string;
  amount: number;
  dueDate: string; // YYYY-MM-DD
  dueTime: string; // HH:mm e.g. "10:00"
  itemId?: string; // Associated envelope
  notes?: string;
  hasAlarm?: boolean;
  alarmMinutesBefore?: number; // 0, 30, 60, 1440
  isLogged?: boolean; // Converted to actual expense
  createdAt: number;
}

export const DEFAULT_SCHEDULED_EXPENSES: ScheduledExpense[] = [
  {
    id: 'sched-1',
    title: 'فاتورة ليديك (الماء والكهرباء)',
    amount: 320,
    dueDate: '2026-10-25',
    dueTime: '10:00',
    itemId: 'item-water-elec',
    notes: 'أداء فاتورة شطر الاستهلاك قبل الغرامة',
    hasAlarm: true,
    alarmMinutesBefore: 60,
    isLogged: false,
    createdAt: Date.now() - 86400000,
  },
  {
    id: 'sched-2',
    title: 'واجب اشتراك الويفي والإنترنت',
    amount: 250,
    dueDate: '2026-10-28',
    dueTime: '11:30',
    itemId: 'item-internet',
    notes: 'تجديد اشتراك الفايبر أوبتيك',
    hasAlarm: true,
    alarmMinutesBefore: 120,
    isLogged: false,
    createdAt: Date.now() - 43200000,
  },
  {
    id: 'sched-3',
    title: 'قسط دين الموتور',
    amount: 500,
    dueDate: '2026-10-30',
    dueTime: '09:00',
    itemId: 'item-moto-debt',
    notes: 'تحويل الحساب البنكي',
    hasAlarm: true,
    alarmMinutesBefore: 1440,
    isLogged: false,
    createdAt: Date.now() - 20000000,
  },
];

export interface AutoBackupSettings {
  enabled: boolean;
  scheduledTime: string; // 'HH:mm', e.g. "23:00"
  frequency: 'daily' | 'every_12h' | 'every_6h' | 'weekly';
  lastExportAt?: string; // ISO string
  lastExportFileName?: string;
  totalExportsCount: number;
  notifyOnExport: boolean;
  autoSaveOnChange: boolean;
}

export const DEFAULT_AUTO_BACKUP_SETTINGS: AutoBackupSettings = {
  enabled: true,
  scheduledTime: '23:00',
  frequency: 'daily',
  totalExportsCount: 0,
  notifyOnExport: true,
  autoSaveOnChange: true,
};

export type ThemeMode = 'auto' | 'light' | 'dark';
export type AutoDarkStrategy = 'system' | 'schedule';

export interface ThemePreference {
  mode: ThemeMode;
  autoStrategy: AutoDarkStrategy;
  nightStartTime: string; // 'HH:mm', e.g. '19:00'
  nightEndTime: string;   // 'HH:mm', e.g. '06:30'
}

export const DEFAULT_THEME_PREFERENCE: ThemePreference = {
  mode: 'auto',
  autoStrategy: 'system',
  nightStartTime: '19:00',
  nightEndTime: '06:30',
};

export type AutoPdfFrequency = 'weekly' | 'biweekly' | 'monthly' | 'periodic';
export type AutoPdfReportScope = 'current_month' | 'last_7_days' | 'all_months_summary';

export interface AutoPdfReportSections {
  summaryAndAccounts: boolean;
  envelopes: boolean;
  fixedAndVariable: boolean;
  weeklyFood: boolean;
  loansAndEmergencies: boolean;
  goalsAndPostponed: boolean;
  forecasts: boolean;
  fullTransactionsLog: boolean;
}

export interface AutoPdfExportHistoryEntry {
  exportedAt: string; // ISO
  fileName: string;
  frequency: AutoPdfFrequency;
  scope: AutoPdfReportScope;
  trigger: 'auto' | 'manual';
  totalSpent: number;
  netBalance: number;
  pageCount: number;
}

export interface AutoPdfReportSettings {
  enabled: boolean;
  frequency: AutoPdfFrequency;
  customIntervalDays: number; // Used when frequency === 'periodic' (e.g. 3, 5, 10, 15, 30, 90)
  dayOfWeek: number;          // 0 (Sun) .. 6 (Sat), used for weekly
  dayOfMonth: number;         // 1 .. 28, used for monthly
  scheduledTime: string;      // 'HH:mm', e.g. '21:00'
  scope: AutoPdfReportScope;
  includeSections: AutoPdfReportSections;
  notifyOnExport: boolean;
  activatedAt?: string;
  lastExportAt?: string;
  lastExportFileName?: string;
  totalExportsCount: number;
  history: AutoPdfExportHistoryEntry[];
}

export const DEFAULT_AUTO_PDF_SECTIONS: AutoPdfReportSections = {
  summaryAndAccounts: true,
  envelopes: true,
  fixedAndVariable: true,
  weeklyFood: true,
  loansAndEmergencies: true,
  goalsAndPostponed: true,
  forecasts: true,
  fullTransactionsLog: true,
};

export const DEFAULT_AUTO_PDF_SETTINGS: AutoPdfReportSettings = {
  enabled: false,
  frequency: 'weekly',
  customIntervalDays: 10,
  dayOfWeek: 0, // Sunday
  dayOfMonth: 1,
  scheduledTime: '21:00',
  scope: 'current_month',
  includeSections: { ...DEFAULT_AUTO_PDF_SECTIONS },
  notifyOnExport: true,
  totalExportsCount: 0,
  history: [],
};

export interface EnvelopeIconOption {
  id: string;
  labelAr: string;
  labelFr: string;
  symbol: string;
}

export const ENVELOPE_ICON_OPTIONS: EnvelopeIconOption[] = [
  { id: 'ShoppingBag', labelAr: 'سوق / تغذية', labelFr: 'Courses', symbol: '🛍️' },
  { id: 'Home', labelAr: 'سكن / كراء', labelFr: 'Logement', symbol: '🏠' },
  { id: 'Fuel', labelAr: 'محروقات / نقل', labelFr: 'Carburant', symbol: '⛽' },
  { id: 'Zap', labelAr: 'ماء وكهرباء', labelFr: 'Électricité', symbol: '⚡' },
  { id: 'Wifi', labelAr: 'إنترنت / اتصالات', labelFr: 'Internet', symbol: '📶' },
  { id: 'PiggyBank', labelAr: 'ادخار / شياطة', labelFr: 'Épargne', symbol: '🪙' },
  { id: 'HeartHandshake', labelAr: 'والدين / أسرة', labelFr: 'Famille', symbol: '❤️' },
  { id: 'Landmark', labelAr: 'ديون / بنك', labelFr: 'Dettes', symbol: '🏦' },
  { id: 'Coffee', labelAr: 'قهوة / ترفيه', labelFr: 'Loisirs', symbol: '☕' },
  { id: 'GraduationCap', labelAr: 'تعليم / دراسة', labelFr: 'Éducation', symbol: '🎓' },
  { id: 'Shield', labelAr: 'تأمين / طوارئ', labelFr: 'Sécurité', symbol: '🛡️' },
  { id: 'Gift', labelAr: 'هدايا / مناسبات', labelFr: 'Cadeaux', symbol: '🎁' },
  { id: 'Car', labelAr: 'سيارة / سفر', labelFr: 'Voiture', symbol: '🚗' },
  { id: 'Smartphone', labelAr: 'هاتف / تقنية', labelFr: 'Mobile', symbol: '📱' },
  { id: 'Plane', labelAr: 'عطلة / طيران', labelFr: 'Voyage', symbol: '✈️' },
  { id: 'Briefcase', labelAr: 'عمل / مهني', labelFr: 'Travail', symbol: '💼' },
  { id: 'Tag', labelAr: 'متنوعات', labelFr: 'Divers', symbol: '🏷️' },
  { id: 'Gem', labelAr: 'كماليات', labelFr: 'Luxe', symbol: '💎' },
];




