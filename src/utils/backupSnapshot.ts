import {
  MonthBudget,
  PostponedItem,
  FinancialGoal,
  ScheduledExpense,
  CategoryMeta,
  AutoBackupSettings,
  SoldeAdjustmentLog,
  AutoRolloverSettings,
  QuickExpenseShortcut,
  BudgetDistributionMode,
  ThemePreference,
  AutoPdfReportSettings,
  PaydayArrivalSettings,
  DailyExpense,
  AccountFundingTransfer,
  AccountTransferLog,
  BudgetItem,
  PaymentAccountSource,
} from '../types/budget';
import {
  STORAGE_KEYS_NEW,
  DEFAULT_SHOPPING_LIST,
  DEFAULT_FREQUENT_GROCERIES,
  DEFAULT_MANUAL_DAILY_TASKS,
  DEFAULT_CHALLENGES,
  DEFAULT_SAVED_PLACES,
  DEFAULT_AUTO_RULES,
  DEFAULT_SUBSCRIPTIONS,
  ShoppingListItem,
  ShoppingPurchaseRecord,
  FrequentGroceryItem,
  ManualDailyTask,
  SavingsChallenge,
  PersonalLoan,
  CharityRecord,
  WarrantyItem,
  CoolingOffItem,
  RecurringHabitOrSub,
  SavedPlace,
  BankWithdrawalLog,
  AutoCategoryRule,
  SavingsReductionLever,
  VisualMotionPreferences,
  DEFAULT_VISUAL_MOTION_PREFERENCES,
  SHOPPING_UPDATED_EVENT,
  FREQUENT_GROCERIES_UPDATED_EVENT,
  LOANS_UPDATED_EVENT,
  BACKUP_RESTORED_EVENT,
  loadStored,
  saveStored,
} from '../types/newFeatures';
import { Language } from '../i18n/translations';
import { SoundSettings, getSoundSettings, saveSoundSettings } from '../services/audioService';
import {
  ArchivedNotificationEntry,
  ToastNotificationEntry,
  getStoredNotificationPreference,
  setStoredNotificationPreference,
  loadReadAlertSignatures,
  loadArchivedNotifications,
  loadToastNotificationLog,
} from '../services/notificationService';
import { MANUAL_TASKS_EVENT } from '../components/ManualDailyTasksCard';
import { PLACES_UPDATED_EVENT } from '../services/placesService';
import { BANK_WITHDRAWALS_EVENT } from '../components/AccountsBreakdownModal';
import {
  ManualLocationOverride,
  WEATHER_UPDATED_EVENT,
  getManualLocation,
} from '../services/weatherService';
import {
  applyExpenseDeltaToBreakdown,
  getBudgetRemainingBalance,
  getSoldeBreakdown,
  resolveExpenseWeekNumber,
  transferBetweenAccounts,
} from './budgetUtils';

const CORE_STORAGE_KEYS = {
  months: 'morocco_envelope_months_v1',
  postponed: 'morocco_envelope_postponed_v1',
  activeMonth: 'morocco_envelope_active_v1',
  dark: 'morocco_envelope_dark_v1',
  lang: 'morocco_envelope_lang_v1',
  categories: 'morocco_envelope_categories_v1',
  goals: 'morocco_envelope_goals_v1',
  shortcuts: 'morocco_custom_shortcuts_v1',
  liteMode: 'morocco_app_lite_mode_v1',
  scheduled: 'morocco_envelope_scheduled_v1',
  autoFixed: 'morocco_auto_record_fixed_enabled_v1',
  autoBackup: 'morocco_auto_backup_settings_v1',
  reconciliations: 'morocco_solde_reconciliations_v1',
  autoRollover: 'morocco_auto_rollover_settings_v1',
  viewMode: 'morocco_app_view_mode_v2',
  distMode: 'morocco_budget_distribution_mode_v1',
};

const EXTRA_STORAGE_PREFIXES = [
  'mizaniyati_early_warnings_dismissed_v1_',
  'mizaniyati_depletion_dismissed_v1_',
];
const MANUAL_LOCATION_STORAGE_KEY = 'mizaniyati_manual_location_v1';
const LAUNCH_VARIANT_STORAGE_KEY = 'mizaniyati_launch_anim_variant_v1';

export interface LiveAppBackupState {
  months: Record<string, MonthBudget>;
  postponedItems: PostponedItem[];
  goals: FinancialGoal[];
  scheduledExpenses: ScheduledExpense[];
  categoriesMeta: CategoryMeta[];
  autoRecordFixedEnabled: boolean;
  autoBackupSettings: AutoBackupSettings;
  reconciliationLogs: SoldeAdjustmentLog[];
  autoRolloverSettings: AutoRolloverSettings;
  customShortcuts: QuickExpenseShortcut[];
  activeMonthId: string;
  distributionMode: BudgetDistributionMode;
  autoRules: AutoCategoryRule[];
  lang: Language;
  darkMode: boolean;
  themePreference?: ThemePreference;
  autoPdfSettings?: AutoPdfReportSettings;
  paydaySettings?: PaydayArrivalSettings;
  visualPreferences?: VisualMotionPreferences;
  expenseTrackerAdvisorEnabled?: boolean;
  viewMode: 'desktop' | 'mobile';
  soundSettings?: SoundSettings;
  notificationsEnabled?: boolean;
  readAlertSignatures?: Set<string>;
  archivedAlerts?: ArchivedNotificationEntry[];
  toastLog?: ToastNotificationEntry[];
}

export interface CompleteAppBackupPayload {
  appName: string;
  schema: 'mizaniyati_complete_backup_v4';
  version: 4;
  exportType: 'manual_export' | 'scheduled_automatic_backup' | 'sync_export';
  exportedAt: string;
  user: string;
  summary: {
    monthsCount: number;
    envelopesCount: number;
    expensesCount: number;
    extraTransfersCount: number;
    accountTransfersCount: number;
    bankWithdrawalsCount: number;
    reconciliationsCount: number;
    goalsCount: number;
    loansCount: number;
    charityCount: number;
    warrantiesCount: number;
    coolingOffCount: number;
    subscriptionsCount: number;
    challengesCount: number;
    tasksCount: number;
    shoppingItemsCount: number;
    shoppingHistoryCount: number;
    scheduledCount: number;
    postponedCount: number;
    savedPlacesCount: number;
  };
  months: Record<string, MonthBudget>;
  activeMonthId: string;
  postponedItems: PostponedItem[];
  goals: FinancialGoal[];
  scheduledExpenses: ScheduledExpense[];
  categoriesMeta: CategoryMeta[];
  autoRecordFixedEnabled: boolean;
  autoBackupSettings: AutoBackupSettings;
  reconciliationLogs: SoldeAdjustmentLog[];
  autoRolloverSettings: AutoRolloverSettings;
  customShortcuts: QuickExpenseShortcut[];
  distributionMode: BudgetDistributionMode;
  themePreference?: ThemePreference;
  autoPdfSettings?: AutoPdfReportSettings;
  paydaySettings?: PaydayArrivalSettings;
  visualPreferences?: VisualMotionPreferences;
  expenseTrackerAdvisorEnabled?: boolean;
  manualLocation?: ManualLocationOverride | null;
  dismissedAlertsByKey?: Record<string, string[]>;
  launchAnimVariant?: string;
  // Explicit top-level live app features (always fresh & complete)
  manualTasks: ManualDailyTask[];
  manualTasksLastDate: string;
  shoppingBasket: ShoppingListItem[];
  frequentGroceries: FrequentGroceryItem[];
  shoppingHistory: ShoppingPurchaseRecord[];
  challenges: SavingsChallenge[];
  personalLoans: PersonalLoan[];
  charityRecords: CharityRecord[];
  warranties: WarrantyItem[];
  coolingOff: CoolingOffItem[];
  subscriptions: RecurringHabitOrSub[];
  savedPlaces: SavedPlace[];
  bankWithdrawals: BankWithdrawalLog[];
  autoRules: AutoCategoryRule[];
  savingsSimulatorLevers: SavingsReductionLever[];
  savingsSimulatorConfig: Record<string, unknown> | null;
  runwayReserve: number;
  alertThreshold: number;
  targetSavingsRate: number;
  dailySoftCap: number;
  privacyMode: boolean;
  preferences: {
    lang: Language;
    darkMode: boolean;
    themePreference?: ThemePreference;
    viewMode: 'desktop' | 'mobile';
    soundSettings: SoundSettings;
    notificationsEnabled: boolean;
    advisorAutoSpeak: boolean;
    expenseTrackerAdvisorEnabled: boolean;
    visualPreferences?: VisualMotionPreferences;
    paydaySettings?: PaydayArrivalSettings;
  };
  notifications: {
    readAlertSignatures: string[];
    archivedAlerts: ArchivedNotificationEntry[];
    toastLog: ToastNotificationEntry[];
  };
  // Full raw key map for 100% backwards compatibility
  newFeaturesData: Record<string, unknown>;
}

function readRawStorageString(key: string, fallback = ''): string {
  try {
    if (typeof localStorage === 'undefined') return fallback;
    const raw = localStorage.getItem(key);
    if (raw === null) return fallback;
    try {
      const parsed = JSON.parse(raw);
      return typeof parsed === 'string' ? parsed : raw;
    } catch {
      return raw;
    }
  } catch {
    return fallback;
  }
}

function writeStorageSafe(key: string, value: unknown): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(key, typeof value === 'string' ? value : JSON.stringify(value));
  } catch {}
}

function collectDismissedAlertMaps(): Record<string, string[]> {
  const result: Record<string, string[]> = {};
  try {
    if (typeof localStorage === 'undefined') return result;
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (!key) continue;
      if (EXTRA_STORAGE_PREFIXES.some((prefix) => key.startsWith(prefix))) {
        const raw = localStorage.getItem(key);
        if (!raw) continue;
        try {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            result[key] = parsed.filter((x): x is string => typeof x === 'string');
          }
        } catch {}
      }
    }
  } catch {}
  return result;
}

export function buildCompleteAppBackupSnapshot(
  live: LiveAppBackupState,
  exportType: CompleteAppBackupPayload['exportType'] = 'manual_export'
): CompleteAppBackupPayload {
  const now = new Date();

  const manualTasks = loadStored<ManualDailyTask[]>(
    STORAGE_KEYS_NEW.manualTasks,
    DEFAULT_MANUAL_DAILY_TASKS
  );
  const manualTasksLastDate = readRawStorageString(STORAGE_KEYS_NEW.manualTasksLastDate, '');
  const shoppingBasket = loadStored<ShoppingListItem[]>(
    STORAGE_KEYS_NEW.shopping,
    DEFAULT_SHOPPING_LIST
  );
  const frequentGroceries = loadStored<FrequentGroceryItem[]>(
    STORAGE_KEYS_NEW.frequentGroceries,
    DEFAULT_FREQUENT_GROCERIES
  );
  const shoppingHistory = loadStored<ShoppingPurchaseRecord[]>(
    STORAGE_KEYS_NEW.shoppingHistory,
    []
  );
  const challenges = loadStored<SavingsChallenge[]>(
    STORAGE_KEYS_NEW.challenges,
    DEFAULT_CHALLENGES
  );
  const personalLoans = loadStored<PersonalLoan[]>(STORAGE_KEYS_NEW.loans, []);
  const charityRecords = loadStored<CharityRecord[]>(STORAGE_KEYS_NEW.charity, []);
  const warranties = loadStored<WarrantyItem[]>(STORAGE_KEYS_NEW.warranties, []);
  const coolingOff = loadStored<CoolingOffItem[]>(STORAGE_KEYS_NEW.coolingOff, []);
  const subscriptions = loadStored<RecurringHabitOrSub[]>(
    STORAGE_KEYS_NEW.subscriptions,
    DEFAULT_SUBSCRIPTIONS
  );
  const savedPlaces = loadStored<SavedPlace[]>(
    STORAGE_KEYS_NEW.savedPlaces,
    DEFAULT_SAVED_PLACES
  );
  const bankWithdrawals = loadStored<BankWithdrawalLog[]>(
    STORAGE_KEYS_NEW.bankWithdrawals,
    []
  );
  const autoRules =
    Array.isArray(live.autoRules) && live.autoRules.length > 0
      ? live.autoRules
      : loadStored<AutoCategoryRule[]>(STORAGE_KEYS_NEW.autoRules, DEFAULT_AUTO_RULES);
  const savingsSimulatorLevers = loadStored<SavingsReductionLever[]>(
    STORAGE_KEYS_NEW.savingsSimulatorLevers,
    []
  );
  const savingsSimulatorConfig = loadStored<Record<string, unknown> | null>(
    STORAGE_KEYS_NEW.savingsSimulatorConfig,
    null
  );
  const runwayReserve = loadStored<number>(STORAGE_KEYS_NEW.runwayReserve, 0);
  const alertThreshold = loadStored<number>(STORAGE_KEYS_NEW.alertThreshold, 80);
  const targetSavingsRate = loadStored<number>(STORAGE_KEYS_NEW.targetSavingsRate, 20);
  const dailySoftCap = loadStored<number>(STORAGE_KEYS_NEW.dailySoftCap, 0);
  const privacyMode = loadStored<boolean>(STORAGE_KEYS_NEW.privacyMode, false);
  const avatarSpotlightLastAt = loadStored<number>(STORAGE_KEYS_NEW.avatarSpotlightLastAt, 0);

  const paydaySettings =
    live.paydaySettings ||
    loadStored<PaydayArrivalSettings>(STORAGE_KEYS_NEW.paydaySettings, {
      arrivalMode: 'suggested',
      autoDetectOnLaunch: true,
      defaultRolloverAction: 'rehausser_salaire',
      autoApplyEndedPeriodSuggestions: true,
    });
  const visualPreferences =
    live.visualPreferences ||
    loadStored<VisualMotionPreferences>(
      STORAGE_KEYS_NEW.visualPreferences,
      DEFAULT_VISUAL_MOTION_PREFERENCES
    );
  const expenseTrackerAdvisorEnabled =
    typeof live.expenseTrackerAdvisorEnabled === 'boolean'
      ? live.expenseTrackerAdvisorEnabled
      : loadStored<boolean>(STORAGE_KEYS_NEW.expenseTrackerAdvisorEnabled, true);
  const manualLocation = getManualLocation();
  const launchAnimVariant = readRawStorageString(LAUNCH_VARIANT_STORAGE_KEY, '');
  const dismissedAlertsByKey = collectDismissedAlertMaps();

  const soundSettings = live.soundSettings || getSoundSettings();
  const notificationsEnabled =
    typeof live.notificationsEnabled === 'boolean'
      ? live.notificationsEnabled
      : getStoredNotificationPreference();
  const advisorAutoSpeak = readRawStorageString('mizaniyati_advisor_autospeak_v1', 'true') !== 'false';

  const readAlertSignatures = live.readAlertSignatures
    ? Array.from(live.readAlertSignatures)
    : Array.from(loadReadAlertSignatures());
  const archivedAlerts = live.archivedAlerts || loadArchivedNotifications();
  const toastLog = live.toastLog || loadToastNotificationLog();

  // Populate newFeaturesData with EVERY key so imports in older/newer versions never miss anything
  const newFeaturesData: Record<string, unknown> = {
    [STORAGE_KEYS_NEW.challenges]: challenges,
    [STORAGE_KEYS_NEW.loans]: personalLoans,
    [STORAGE_KEYS_NEW.charity]: charityRecords,
    [STORAGE_KEYS_NEW.shopping]: shoppingBasket,
    [STORAGE_KEYS_NEW.frequentGroceries]: frequentGroceries,
    [STORAGE_KEYS_NEW.shoppingHistory]: shoppingHistory,
    [STORAGE_KEYS_NEW.manualTasks]: manualTasks,
    [STORAGE_KEYS_NEW.manualTasksLastDate]: manualTasksLastDate,
    [STORAGE_KEYS_NEW.warranties]: warranties,
    [STORAGE_KEYS_NEW.coolingOff]: coolingOff,
    [STORAGE_KEYS_NEW.runwayReserve]: runwayReserve,
    [STORAGE_KEYS_NEW.subscriptions]: subscriptions,
    [STORAGE_KEYS_NEW.privacyMode]: privacyMode,
    [STORAGE_KEYS_NEW.alertThreshold]: alertThreshold,
    [STORAGE_KEYS_NEW.autoRules]: autoRules,
    [STORAGE_KEYS_NEW.targetSavingsRate]: targetSavingsRate,
    [STORAGE_KEYS_NEW.dailySoftCap]: dailySoftCap,
    [STORAGE_KEYS_NEW.savingsSimulatorLevers]: savingsSimulatorLevers,
    [STORAGE_KEYS_NEW.savingsSimulatorConfig]: savingsSimulatorConfig,
    [STORAGE_KEYS_NEW.savedPlaces]: savedPlaces,
    [STORAGE_KEYS_NEW.bankWithdrawals]: bankWithdrawals,
    [STORAGE_KEYS_NEW.avatarSpotlightLastAt]: avatarSpotlightLastAt,
    [STORAGE_KEYS_NEW.paydaySettings]: paydaySettings,
    [STORAGE_KEYS_NEW.visualPreferences]: visualPreferences,
    [STORAGE_KEYS_NEW.expenseTrackerAdvisorEnabled]: expenseTrackerAdvisorEnabled,
    ...(live.themePreference ? { [STORAGE_KEYS_NEW.themePreference]: live.themePreference } : {}),
    ...(live.autoPdfSettings ? { [STORAGE_KEYS_NEW.autoPdfSettings]: live.autoPdfSettings } : {}),
  };

  // Also grab any extra unknown mizaniyati_* keys if present in localStorage
  try {
    if (typeof localStorage !== 'undefined') {
      for (const storageKey of Object.values(STORAGE_KEYS_NEW)) {
        if (!(storageKey in newFeaturesData)) {
          const raw = localStorage.getItem(storageKey);
          if (raw !== null) {
            try {
              newFeaturesData[storageKey] = JSON.parse(raw);
            } catch {
              newFeaturesData[storageKey] = raw;
            }
          }
        }
      }
    }
  } catch {}

  const monthValues = Object.values(live.months || {});
  const envelopesCount = monthValues.reduce(
    (sum, mo) => sum + (Array.isArray(mo?.items) ? mo.items.length : 0),
    0
  );
  const expensesCount = monthValues.reduce(
    (sum, mo) => sum + (Array.isArray(mo?.expenses) ? mo.expenses.length : 0),
    0
  );
  const extraTransfersCount = monthValues.reduce(
    (sum, mo) => sum + (Array.isArray(mo?.extraTransfers) ? mo.extraTransfers.length : 0),
    0
  );
  const accountTransfersCount = monthValues.reduce(
    (sum, mo) => sum + (Array.isArray(mo?.accountTransfers) ? mo.accountTransfers.length : 0),
    0
  );

  return {
    appName: 'ميزانيتي - تتبع الأجرة والأظرفة',
    schema: 'mizaniyati_complete_backup_v4',
    version: 4,
    exportType,
    exportedAt: now.toISOString(),
    user: 'فهد 👑',
    summary: {
      monthsCount: Object.keys(live.months || {}).length,
      envelopesCount,
      expensesCount,
      extraTransfersCount,
      accountTransfersCount,
      bankWithdrawalsCount: Array.isArray(bankWithdrawals) ? bankWithdrawals.length : 0,
      reconciliationsCount: Array.isArray(live.reconciliationLogs) ? live.reconciliationLogs.length : 0,
      goalsCount: Array.isArray(live.goals) ? live.goals.length : 0,
      loansCount: Array.isArray(personalLoans) ? personalLoans.length : 0,
      charityCount: Array.isArray(charityRecords) ? charityRecords.length : 0,
      warrantiesCount: Array.isArray(warranties) ? warranties.length : 0,
      coolingOffCount: Array.isArray(coolingOff) ? coolingOff.length : 0,
      subscriptionsCount: Array.isArray(subscriptions) ? subscriptions.length : 0,
      challengesCount: Array.isArray(challenges) ? challenges.length : 0,
      tasksCount: Array.isArray(manualTasks) ? manualTasks.length : 0,
      shoppingItemsCount: Array.isArray(shoppingBasket) ? shoppingBasket.length : 0,
      shoppingHistoryCount: Array.isArray(shoppingHistory) ? shoppingHistory.length : 0,
      scheduledCount: Array.isArray(live.scheduledExpenses) ? live.scheduledExpenses.length : 0,
      postponedCount: Array.isArray(live.postponedItems) ? live.postponedItems.length : 0,
      savedPlacesCount: Array.isArray(savedPlaces) ? savedPlaces.length : 0,
    },
    months: live.months,
    activeMonthId: live.activeMonthId,
    postponedItems: live.postponedItems,
    goals: live.goals,
    scheduledExpenses: live.scheduledExpenses,
    categoriesMeta: live.categoriesMeta,
    autoRecordFixedEnabled: live.autoRecordFixedEnabled,
    autoBackupSettings: live.autoBackupSettings,
    reconciliationLogs: live.reconciliationLogs,
    autoRolloverSettings: live.autoRolloverSettings,
    customShortcuts: live.customShortcuts,
    distributionMode: live.distributionMode,
    themePreference: live.themePreference,
    autoPdfSettings: live.autoPdfSettings,
    paydaySettings,
    visualPreferences,
    expenseTrackerAdvisorEnabled,
    manualLocation,
    dismissedAlertsByKey,
    ...(launchAnimVariant ? { launchAnimVariant } : {}),
    manualTasks,
    manualTasksLastDate,
    shoppingBasket,
    frequentGroceries,
    shoppingHistory,
    challenges,
    personalLoans,
    charityRecords,
    warranties,
    coolingOff,
    subscriptions,
    savedPlaces,
    bankWithdrawals,
    autoRules,
    savingsSimulatorLevers,
    savingsSimulatorConfig,
    runwayReserve,
    alertThreshold,
    targetSavingsRate,
    dailySoftCap,
    privacyMode,
    preferences: {
      lang: live.lang,
      darkMode: live.darkMode,
      themePreference: live.themePreference,
      viewMode: live.viewMode,
      soundSettings,
      notificationsEnabled,
      advisorAutoSpeak,
      expenseTrackerAdvisorEnabled,
      visualPreferences,
      paydaySettings,
    },
    notifications: {
      readAlertSignatures,
      archivedAlerts,
      toastLog,
    },
    newFeaturesData,
  };
}

export interface RestoreBackupCallbacks {
  setMonths: (m: Record<string, MonthBudget>) => void;
  setPostponedItems: (p: PostponedItem[]) => void;
  setGoals: (g: FinancialGoal[]) => void;
  setScheduledExpenses: (s: ScheduledExpense[]) => void;
  setCategoriesMeta: (c: CategoryMeta[]) => void;
  setAutoRecordFixedEnabled: (v: boolean) => void;
  setAutoBackupSettings: (s: AutoBackupSettings) => void;
  setReconciliationLogs: (r: SoldeAdjustmentLog[]) => void;
  setAutoRolloverSettings: (s: AutoRolloverSettings) => void;
  setCustomShortcuts: (s: QuickExpenseShortcut[]) => void;
  setActiveMonthId: (id: string) => void;
  setDistributionMode: (m: BudgetDistributionMode) => void;
  setAutoRules: (r: AutoCategoryRule[]) => void;
  setSoundSettings?: (s: SoundSettings) => void;
  setNotificationsEnabledState?: (v: boolean) => void;
  setReadAlertSignatures?: (s: Set<string>) => void;
  setArchivedAlerts?: (a: ArchivedNotificationEntry[]) => void;
  setToastLog?: (t: ToastNotificationEntry[]) => void;
  setPendingTasksCount?: (n: number) => void;
  setThemePreference?: (p: ThemePreference) => void;
  setAutoPdfSettings?: (s: AutoPdfReportSettings) => void;
  setLang?: (l: Language) => void;
  setViewMode?: (m: 'desktop' | 'mobile') => void;
  setPaydaySettings?: (s: PaydayArrivalSettings) => void;
  setVisualPreferences?: (v: VisualMotionPreferences) => void;
  setExpenseTrackerAdvisorEnabled?: (v: boolean) => void;
}

export interface RestoreBackupSummary {
  restoredMonths: number;
  restoredExpenses: number;
  restoredExtraTransfers: number;
  restoredAccountTransfers: number;
  restoredWithdrawals: number;
  restoredReconciliations: number;
  restoredGoals: number;
  restoredLoans: number;
  restoredTasks: number;
  restoredShoppingItems: number;
}

function dispatchAllRestoreEvents(weatherUpdated = false): void {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(new CustomEvent(SHOPPING_UPDATED_EVENT));
    window.dispatchEvent(new CustomEvent(FREQUENT_GROCERIES_UPDATED_EVENT));
    window.dispatchEvent(new CustomEvent(LOANS_UPDATED_EVENT));
    window.dispatchEvent(new CustomEvent(MANUAL_TASKS_EVENT));
    window.dispatchEvent(new CustomEvent(PLACES_UPDATED_EVENT));
    window.dispatchEvent(new CustomEvent(BANK_WITHDRAWALS_EVENT));
    window.dispatchEvent(new CustomEvent(BACKUP_RESTORED_EVENT));
    if (weatherUpdated) {
      window.dispatchEvent(new CustomEvent(WEATHER_UPDATED_EVENT));
    }
  } catch {}
}

function normalizeDistributionMode(raw: unknown): BudgetDistributionMode | null {
  const validDistributionModes: BudgetDistributionMode[] = [
    'envelopes',
    'percentage_rules',
    'fixed_variable',
    'rule_50_30_20',
    'envelopes_only',
    'hybrid',
    'zero_based',
  ];
  if (typeof raw !== 'string') return null;
  if ((validDistributionModes as string[]).includes(raw)) return raw as BudgetDistributionMode;
  if (raw === 'classic') return 'envelopes';
  if (raw === '50_30_20') return 'rule_50_30_20';
  return null;
}

export function restoreCompleteAppBackupSnapshot(
  data: Record<string, unknown>,
  callbacks: RestoreBackupCallbacks
): RestoreBackupSummary {
  const monthsObj = (data.months && typeof data.months === 'object' && !Array.isArray(data.months)
    ? data.months
    : {}) as Record<string, MonthBudget>;
  callbacks.setMonths(monthsObj);
  writeStorageSafe(CORE_STORAGE_KEYS.months, monthsObj);

  if (Array.isArray(data.postponedItems)) {
    const postponedList = data.postponedItems as PostponedItem[];
    callbacks.setPostponedItems(postponedList);
    writeStorageSafe(CORE_STORAGE_KEYS.postponed, postponedList);
  }

  let restoredGoals = 0;
  if (Array.isArray(data.goals)) {
    const goalsList = data.goals as FinancialGoal[];
    restoredGoals = goalsList.length;
    callbacks.setGoals(goalsList);
    writeStorageSafe(CORE_STORAGE_KEYS.goals, goalsList);
  }

  if (Array.isArray(data.scheduledExpenses)) {
    const scheduledList = data.scheduledExpenses as ScheduledExpense[];
    callbacks.setScheduledExpenses(scheduledList);
    writeStorageSafe(CORE_STORAGE_KEYS.scheduled, scheduledList);
  }
  if (Array.isArray(data.categoriesMeta)) {
    const catsList = data.categoriesMeta as CategoryMeta[];
    callbacks.setCategoriesMeta(catsList);
    writeStorageSafe(CORE_STORAGE_KEYS.categories, catsList);
  }
  if (typeof data.autoRecordFixedEnabled === 'boolean') {
    callbacks.setAutoRecordFixedEnabled(data.autoRecordFixedEnabled);
    writeStorageSafe(CORE_STORAGE_KEYS.autoFixed, data.autoRecordFixedEnabled);
  }
  if (data.autoBackupSettings && typeof data.autoBackupSettings === 'object') {
    const ab = data.autoBackupSettings as AutoBackupSettings;
    callbacks.setAutoBackupSettings(ab);
    writeStorageSafe(CORE_STORAGE_KEYS.autoBackup, ab);
  }

  let restoredReconciliations = 0;
  if (Array.isArray(data.reconciliationLogs)) {
    const recLogs = data.reconciliationLogs as SoldeAdjustmentLog[];
    restoredReconciliations = recLogs.length;
    callbacks.setReconciliationLogs(recLogs);
    writeStorageSafe(CORE_STORAGE_KEYS.reconciliations, recLogs);
  }

  if (data.autoRolloverSettings && typeof data.autoRolloverSettings === 'object') {
    const ar = data.autoRolloverSettings as AutoRolloverSettings;
    callbacks.setAutoRolloverSettings(ar);
    writeStorageSafe(CORE_STORAGE_KEYS.autoRollover, ar);
  }
  if (Array.isArray(data.customShortcuts)) {
    const sc = data.customShortcuts as QuickExpenseShortcut[];
    callbacks.setCustomShortcuts(sc);
    writeStorageSafe(CORE_STORAGE_KEYS.shortcuts, sc);
  }

  const normalizedDist = normalizeDistributionMode(data.distributionMode);
  if (normalizedDist) {
    callbacks.setDistributionMode(normalizedDist);
    writeStorageSafe(CORE_STORAGE_KEYS.distMode, normalizedDist);
  }

  if (typeof data.activeMonthId === 'string' && data.activeMonthId) {
    callbacks.setActiveMonthId(data.activeMonthId);
    writeStorageSafe(CORE_STORAGE_KEYS.activeMonth, data.activeMonthId);
  }

  // Merge top-level feature fields AND newFeaturesData map so both v3 & v4 backups restore 100%
  const mergedNewFeatures: Record<string, unknown> = {};
  const allowedKeys = new Set<string>(Object.values(STORAGE_KEYS_NEW));

  if (data.newFeaturesData && typeof data.newFeaturesData === 'object') {
    for (const [k, v] of Object.entries(data.newFeaturesData as Record<string, unknown>)) {
      if (allowedKeys.has(k) && v !== undefined) {
        mergedNewFeatures[k] = v;
      }
    }
  }

  // Top-level structured fields override or fill missing keys in newFeaturesData
  const topLevelMapping: [string, string][] = [
    ['manualTasks', STORAGE_KEYS_NEW.manualTasks],
    ['manualTasksLastDate', STORAGE_KEYS_NEW.manualTasksLastDate],
    ['shoppingBasket', STORAGE_KEYS_NEW.shopping],
    ['shoppingList', STORAGE_KEYS_NEW.shopping],
    ['frequentGroceries', STORAGE_KEYS_NEW.frequentGroceries],
    ['shoppingHistory', STORAGE_KEYS_NEW.shoppingHistory],
    ['challenges', STORAGE_KEYS_NEW.challenges],
    ['personalLoans', STORAGE_KEYS_NEW.loans],
    ['charityRecords', STORAGE_KEYS_NEW.charity],
    ['warranties', STORAGE_KEYS_NEW.warranties],
    ['coolingOff', STORAGE_KEYS_NEW.coolingOff],
    ['subscriptions', STORAGE_KEYS_NEW.subscriptions],
    ['savedPlaces', STORAGE_KEYS_NEW.savedPlaces],
    ['bankWithdrawals', STORAGE_KEYS_NEW.bankWithdrawals],
    ['autoRules', STORAGE_KEYS_NEW.autoRules],
    ['savingsSimulatorLevers', STORAGE_KEYS_NEW.savingsSimulatorLevers],
    ['savingsSimulatorConfig', STORAGE_KEYS_NEW.savingsSimulatorConfig],
    ['runwayReserve', STORAGE_KEYS_NEW.runwayReserve],
    ['alertThreshold', STORAGE_KEYS_NEW.alertThreshold],
    ['targetSavingsRate', STORAGE_KEYS_NEW.targetSavingsRate],
    ['dailySoftCap', STORAGE_KEYS_NEW.dailySoftCap],
    ['privacyMode', STORAGE_KEYS_NEW.privacyMode],
    ['themePreference', STORAGE_KEYS_NEW.themePreference],
    ['autoPdfSettings', STORAGE_KEYS_NEW.autoPdfSettings],
    ['paydaySettings', STORAGE_KEYS_NEW.paydaySettings],
    ['visualPreferences', STORAGE_KEYS_NEW.visualPreferences],
    ['expenseTrackerAdvisorEnabled', STORAGE_KEYS_NEW.expenseTrackerAdvisorEnabled],
  ];

  for (const [field, storageKey] of topLevelMapping) {
    if (data[field] !== undefined) {
      mergedNewFeatures[storageKey] = data[field];
    }
  }

  const prefsObj =
    data.preferences && typeof data.preferences === 'object'
      ? (data.preferences as Record<string, unknown>)
      : null;

  if (prefsObj) {
    if (prefsObj.themePreference && mergedNewFeatures[STORAGE_KEYS_NEW.themePreference] === undefined) {
      mergedNewFeatures[STORAGE_KEYS_NEW.themePreference] = prefsObj.themePreference;
    }
    if (prefsObj.paydaySettings && mergedNewFeatures[STORAGE_KEYS_NEW.paydaySettings] === undefined) {
      mergedNewFeatures[STORAGE_KEYS_NEW.paydaySettings] = prefsObj.paydaySettings;
    }
    if (prefsObj.visualPreferences && mergedNewFeatures[STORAGE_KEYS_NEW.visualPreferences] === undefined) {
      mergedNewFeatures[STORAGE_KEYS_NEW.visualPreferences] = prefsObj.visualPreferences;
    }
    if (
      typeof prefsObj.expenseTrackerAdvisorEnabled === 'boolean' &&
      mergedNewFeatures[STORAGE_KEYS_NEW.expenseTrackerAdvisorEnabled] === undefined
    ) {
      mergedNewFeatures[STORAGE_KEYS_NEW.expenseTrackerAdvisorEnabled] = prefsObj.expenseTrackerAdvisorEnabled;
    }
  }

  for (const [k, v] of Object.entries(mergedNewFeatures)) {
    writeStorageSafe(k, v);
  }

  const importedRules = mergedNewFeatures[STORAGE_KEYS_NEW.autoRules];
  if (Array.isArray(importedRules)) {
    callbacks.setAutoRules(importedRules as AutoCategoryRule[]);
  }

  const importedThemePref = mergedNewFeatures[STORAGE_KEYS_NEW.themePreference];
  if (importedThemePref && typeof importedThemePref === 'object') {
    callbacks.setThemePreference?.(importedThemePref as ThemePreference);
  } else if (prefsObj && typeof prefsObj.darkMode === 'boolean') {
    writeStorageSafe(CORE_STORAGE_KEYS.dark, prefsObj.darkMode);
    callbacks.setThemePreference?.({
      mode: prefsObj.darkMode ? 'dark' : 'light',
      autoStrategy: 'system',
      nightStartTime: '19:30',
      nightEndTime: '06:30',
    });
  }

  const importedAutoPdf = mergedNewFeatures[STORAGE_KEYS_NEW.autoPdfSettings];
  if (importedAutoPdf && typeof importedAutoPdf === 'object') {
    callbacks.setAutoPdfSettings?.(importedAutoPdf as AutoPdfReportSettings);
  }

  const importedPaydaySettings = mergedNewFeatures[STORAGE_KEYS_NEW.paydaySettings];
  if (importedPaydaySettings && typeof importedPaydaySettings === 'object') {
    callbacks.setPaydaySettings?.(importedPaydaySettings as PaydayArrivalSettings);
  }

  const importedVisualPrefs = mergedNewFeatures[STORAGE_KEYS_NEW.visualPreferences];
  if (importedVisualPrefs && typeof importedVisualPrefs === 'object') {
    callbacks.setVisualPreferences?.({
      ...DEFAULT_VISUAL_MOTION_PREFERENCES,
      ...(importedVisualPrefs as Partial<VisualMotionPreferences>),
    });
  }

  const importedAdvisorEnabled = mergedNewFeatures[STORAGE_KEYS_NEW.expenseTrackerAdvisorEnabled];
  if (typeof importedAdvisorEnabled === 'boolean') {
    callbacks.setExpenseTrackerAdvisorEnabled?.(importedAdvisorEnabled);
  }

  const importedTasks = mergedNewFeatures[STORAGE_KEYS_NEW.manualTasks];
  const restoredTasks = Array.isArray(importedTasks) ? importedTasks.length : 0;
  if (Array.isArray(importedTasks) && callbacks.setPendingTasksCount) {
    callbacks.setPendingTasksCount(
      (importedTasks as ManualDailyTask[]).filter((t) => !t.done).length
    );
  }

  const importedShopping = mergedNewFeatures[STORAGE_KEYS_NEW.shopping];
  const restoredShoppingItems = Array.isArray(importedShopping) ? importedShopping.length : 0;

  const importedWithdrawals = mergedNewFeatures[STORAGE_KEYS_NEW.bankWithdrawals];
  const restoredWithdrawals = Array.isArray(importedWithdrawals) ? importedWithdrawals.length : 0;

  const importedLoans = mergedNewFeatures[STORAGE_KEYS_NEW.loans];
  const restoredLoans = Array.isArray(importedLoans) ? importedLoans.length : 0;

  // Restore preferences (lang, viewMode, sound, notifications, advisor autospeak)
  if (prefsObj) {
    if (prefsObj.lang === 'ar' || prefsObj.lang === 'fr') {
      writeStorageSafe(CORE_STORAGE_KEYS.lang, prefsObj.lang);
      callbacks.setLang?.(prefsObj.lang);
    }
    if (prefsObj.viewMode === 'desktop' || prefsObj.viewMode === 'mobile') {
      writeStorageSafe(CORE_STORAGE_KEYS.viewMode, prefsObj.viewMode);
      writeStorageSafe(CORE_STORAGE_KEYS.liteMode, prefsObj.viewMode === 'mobile');
      callbacks.setViewMode?.(prefsObj.viewMode);
    }
    if (prefsObj.soundSettings && typeof prefsObj.soundSettings === 'object') {
      const ss = prefsObj.soundSettings as SoundSettings;
      saveSoundSettings(ss);
      callbacks.setSoundSettings?.(ss);
    }
    if (typeof prefsObj.notificationsEnabled === 'boolean') {
      setStoredNotificationPreference(prefsObj.notificationsEnabled);
      callbacks.setNotificationsEnabledState?.(prefsObj.notificationsEnabled);
    }
    if (typeof prefsObj.advisorAutoSpeak === 'boolean') {
      writeStorageSafe('mizaniyati_advisor_autospeak_v1', String(prefsObj.advisorAutoSpeak));
    }
  }

  // Restore notification archives & logs
  if (data.notifications && typeof data.notifications === 'object') {
    const notifs = data.notifications as Record<string, unknown>;
    if (Array.isArray(notifs.readAlertSignatures)) {
      const sigArr = notifs.readAlertSignatures.filter((x): x is string => typeof x === 'string');
      writeStorageSafe('mizaniyati_notifs_read_sigs_v1', sigArr.slice(-200));
      callbacks.setReadAlertSignatures?.(new Set(sigArr));
    }
    if (Array.isArray(notifs.archivedAlerts)) {
      const arch = notifs.archivedAlerts as ArchivedNotificationEntry[];
      writeStorageSafe('mizaniyati_notifs_archive_v1', arch.slice(0, 60));
      callbacks.setArchivedAlerts?.(arch);
    }
    if (Array.isArray(notifs.toastLog)) {
      const tLog = notifs.toastLog as ToastNotificationEntry[];
      writeStorageSafe('mizaniyati_toast_notifs_log_v1', tLog.slice(0, 30));
      callbacks.setToastLog?.(tLog);
    }
  }

  // Restore manual weather location & dismissed alerts & launch animation variant
  let weatherUpdated = false;
  if (data.manualLocation && typeof data.manualLocation === 'object') {
    writeStorageSafe(MANUAL_LOCATION_STORAGE_KEY, data.manualLocation);
    weatherUpdated = true;
  } else if (data.manualLocation === null) {
    try {
      localStorage.removeItem(MANUAL_LOCATION_STORAGE_KEY);
      weatherUpdated = true;
    } catch {}
  }

  if (typeof data.launchAnimVariant === 'string' && data.launchAnimVariant) {
    writeStorageSafe(LAUNCH_VARIANT_STORAGE_KEY, data.launchAnimVariant);
  }

  if (data.dismissedAlertsByKey && typeof data.dismissedAlertsByKey === 'object') {
    for (const [k, list] of Object.entries(data.dismissedAlertsByKey as Record<string, unknown>)) {
      if (EXTRA_STORAGE_PREFIXES.some((prefix) => k.startsWith(prefix)) && Array.isArray(list)) {
        writeStorageSafe(
          k,
          list.filter((x): x is string => typeof x === 'string')
        );
      }
    }
  }

  dispatchAllRestoreEvents(weatherUpdated);

  const monthValues = Object.values(monthsObj);
  const restoredExpenses = monthValues.reduce(
    (sum, mo) => sum + (Array.isArray(mo?.expenses) ? mo.expenses.length : 0),
    0
  );
  const restoredExtraTransfers = monthValues.reduce(
    (sum, mo) => sum + (Array.isArray(mo?.extraTransfers) ? mo.extraTransfers.length : 0),
    0
  );
  const restoredAccountTransfers = monthValues.reduce(
    (sum, mo) => sum + (Array.isArray(mo?.accountTransfers) ? mo.accountTransfers.length : 0),
    0
  );

  return {
    restoredMonths: Object.keys(monthsObj).length,
    restoredExpenses,
    restoredExtraTransfers,
    restoredAccountTransfers,
    restoredWithdrawals,
    restoredReconciliations,
    restoredGoals,
    restoredLoans,
    restoredTasks,
    restoredShoppingItems,
  };
}

function mergeArrayById<T>(
  existing: T[],
  incoming: unknown,
  getKey: (item: T) => string
): { merged: T[]; addedCount: number } {
  const safeExisting = Array.isArray(existing) ? [...existing] : [];
  if (!Array.isArray(incoming) || incoming.length === 0) {
    return { merged: safeExisting, addedCount: 0 };
  }
  const seen = new Set<string>(safeExisting.map(getKey));
  const additions: T[] = [];
  for (const raw of incoming) {
    if (!raw || typeof raw !== 'object') continue;
    const item = raw as T;
    const key = getKey(item);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    additions.push(item);
  }
  return {
    merged: additions.length > 0 ? [...safeExisting, ...additions] : safeExisting,
    addedCount: additions.length,
  };
}

function mergeStoredListByKey<T>(
  storageKey: string,
  fallback: T[],
  incoming: unknown,
  getKey: (item: T) => string
): number {
  if (!Array.isArray(incoming) || incoming.length === 0) return 0;
  const current = loadStored<T[]>(storageKey, fallback);
  const { merged, addedCount } = mergeArrayById(current, incoming, getKey);
  if (addedCount > 0) {
    saveStored(storageKey, merged);
  }
  return addedCount;
}

export interface MergeBackupSummary {
  addedMonths: number;
  addedExpenses: number;
  addedOperations: number;
  addedItems: number;
}

export function mergeCompleteAppBackupSnapshot(
  data: Record<string, unknown>,
  live: LiveAppBackupState,
  callbacks: RestoreBackupCallbacks
): MergeBackupSummary {
  const incomingMonths = (
    data.months && typeof data.months === 'object' && !Array.isArray(data.months)
      ? data.months
      : {}
  ) as Record<string, MonthBudget>;

  const nextMonths: Record<string, MonthBudget> = { ...live.months };
  let addedMonths = 0;
  let addedExpenses = 0;
  let addedOperations = 0;

  for (const [mId, incRaw] of Object.entries(incomingMonths)) {
    if (!incRaw || typeof incRaw !== 'object') continue;
    const inc = incRaw as MonthBudget;
    const existing = nextMonths[mId];

    if (!existing) {
      nextMonths[mId] = { ...inc, id: inc.id || mId };
      addedMonths += 1;
      addedExpenses += Array.isArray(inc.expenses) ? inc.expenses.length : 0;
      addedOperations +=
        (Array.isArray(inc.extraTransfers) ? inc.extraTransfers.length : 0) +
        (Array.isArray(inc.accountTransfers) ? inc.accountTransfers.length : 0);
      continue;
    }

    // 1. Merge envelopes cleanly
    const itemsRes = mergeArrayById<BudgetItem>(
      existing.items || [],
      inc.items,
      (it) => it.id || `${it.category}_${(it.name || '').trim()}`
    );

    let working: MonthBudget = {
      ...existing,
      items: itemsRes.merged,
      customWeeks:
        existing.customWeeks && existing.customWeeks.length === 4
          ? existing.customWeeks
          : inc.customWeeks,
      paydayArrivalState: existing.paydayArrivalState || inc.paydayArrivalState,
      rolloverInfo: existing.rolloverInfo || inc.rolloverInfo,
    };

    // 2. Merge expenses cleanly & apply balance delta
    const expIds = new Set((working.expenses || []).map((e) => e.id));
    const expSigs = new Set(
      (working.expenses || []).map((e) => `${e.date}_${e.amount}_${(e.description || '').trim()}`)
    );
    const expensesToAdd: DailyExpense[] = [];
    for (const rawExp of Array.isArray(inc.expenses) ? inc.expenses : []) {
      if (!rawExp || typeof rawExp !== 'object') continue;
      const sig = `${rawExp.date}_${rawExp.amount}_${(rawExp.description || '').trim()}`;
      if ((rawExp.id && expIds.has(rawExp.id)) || expSigs.has(sig)) continue;
      const normalizedExp: DailyExpense = {
        ...rawExp,
        id: rawExp.id || `exp-m-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        weekNumber: rawExp.weekNumber || resolveExpenseWeekNumber(rawExp.date, working),
      };
      expensesToAdd.push(normalizedExp);
      expIds.add(normalizedExp.id);
      expSigs.add(sig);
    }

    if (expensesToAdd.length > 0) {
      addedExpenses += expensesToAdd.length;
      const nextExpenses = [...working.expenses, ...expensesToAdd];
      const deltaBySource: Record<PaymentAccountSource, number> = {
        cih: 0,
        attijari: 0,
        especes: 0,
      };
      for (const added of expensesToAdd) {
        const src: PaymentAccountSource =
          added.paymentSource === 'cih' ||
          added.paymentSource === 'attijari' ||
          added.paymentSource === 'especes'
            ? added.paymentSource
            : 'especes';
        deltaBySource[src] += Number(added.amount) || 0;
      }
      working = { ...working, expenses: nextExpenses };
      (['cih', 'attijari', 'especes'] as PaymentAccountSource[]).forEach((src) => {
        if (deltaBySource[src] !== 0) {
          working = {
            ...working,
            soldeBreakdown: applyExpenseDeltaToBreakdown(
              working,
              getBudgetRemainingBalance(working),
              src,
              deltaBySource[src]
            ),
          };
        }
      });
    }

    // 3. Merge extraTransfers (virements hors salaire)
    const extRes = mergeArrayById<AccountFundingTransfer>(
      working.extraTransfers || [],
      inc.extraTransfers,
      (tr) => tr.id || `${tr.date}_${tr.amount}_${tr.targetAccount}_${(tr.sourceLabel || '').trim()}`
    );
    if (extRes.addedCount > 0) {
      addedOperations += extRes.addedCount;
      const prevIds = new Set((working.extraTransfers || []).map((t) => t.id));
      const addedTransfers = extRes.merged.filter((t) => !prevIds.has(t.id));
      const baseBreakdown = getSoldeBreakdown(working, getBudgetRemainingBalance(working));
      const updatedBreakdown = { ...baseBreakdown, lastUpdated: new Date().toISOString() };
      for (const tr of addedTransfers) {
        const acc = tr.targetAccount;
        if (acc === 'especes' || acc === 'attijari' || acc === 'cih') {
          updatedBreakdown[acc] = Number((updatedBreakdown[acc] + (Number(tr.amount) || 0)).toFixed(2));
        }
      }
      working = {
        ...working,
        extraTransfers: extRes.merged,
        soldeBreakdown: updatedBreakdown,
      };
    }

    // 4. Merge accountTransfers (virements internes entre comptes)
    const accRes = mergeArrayById<AccountTransferLog>(
      working.accountTransfers || [],
      inc.accountTransfers,
      (tr) => tr.id || `${tr.date}_${tr.amount}_${tr.fromAccount}_${tr.toAccount}_${tr.createdAt}`
    );
    if (accRes.addedCount > 0) {
      addedOperations += accRes.addedCount;
      const prevIds = new Set((working.accountTransfers || []).map((t) => t.id));
      const addedInternal = accRes.merged.filter((t) => !prevIds.has(t.id));
      let nextBreakdown = getSoldeBreakdown(working, getBudgetRemainingBalance(working));
      for (const tr of addedInternal) {
        nextBreakdown = transferBetweenAccounts(nextBreakdown, tr.fromAccount, tr.toAccount, tr.amount);
      }
      working = {
        ...working,
        accountTransfers: accRes.merged,
        soldeBreakdown: nextBreakdown,
      };
    }

    nextMonths[mId] = working;
  }

  callbacks.setMonths(nextMonths);
  writeStorageSafe(CORE_STORAGE_KEYS.months, nextMonths);

  // Merge core app arrays
  let addedItems = 0;

  if (Array.isArray(data.postponedItems)) {
    const res = mergeArrayById<PostponedItem>(
      live.postponedItems,
      data.postponedItems,
      (p) => p.id || `${p.title}_${p.amount}_${p.targetMonth || ''}`
    );
    if (res.addedCount > 0) {
      addedItems += res.addedCount;
      callbacks.setPostponedItems(res.merged);
      writeStorageSafe(CORE_STORAGE_KEYS.postponed, res.merged);
    }
  }

  if (Array.isArray(data.goals)) {
    const res = mergeArrayById<FinancialGoal>(
      live.goals,
      data.goals,
      (g) => g.id || `${g.title}_${g.targetAmount}`
    );
    if (res.addedCount > 0) {
      addedItems += res.addedCount;
      callbacks.setGoals(res.merged);
      writeStorageSafe(CORE_STORAGE_KEYS.goals, res.merged);
    }
  }

  if (Array.isArray(data.scheduledExpenses)) {
    const res = mergeArrayById<ScheduledExpense>(
      live.scheduledExpenses,
      data.scheduledExpenses,
      (s) => s.id || `${s.title}_${s.amount}_${s.dueDate}`
    );
    if (res.addedCount > 0) {
      addedItems += res.addedCount;
      callbacks.setScheduledExpenses(res.merged);
      writeStorageSafe(CORE_STORAGE_KEYS.scheduled, res.merged);
    }
  }

  if (Array.isArray(data.reconciliationLogs)) {
    const res = mergeArrayById<SoldeAdjustmentLog>(
      live.reconciliationLogs,
      data.reconciliationLogs,
      (r) => r.id || `${r.date}_${r.time}_${r.differenceMAD}_${r.realCashSolde}`
    );
    if (res.addedCount > 0) {
      addedOperations += res.addedCount;
      callbacks.setReconciliationLogs(res.merged);
      writeStorageSafe(CORE_STORAGE_KEYS.reconciliations, res.merged);
    }
  }

  if (Array.isArray(data.customShortcuts)) {
    const res = mergeArrayById<QuickExpenseShortcut>(
      live.customShortcuts,
      data.customShortcuts,
      (s) => s.id || `${s.label}_${s.amount}`
    );
    if (res.addedCount > 0) {
      addedItems += res.addedCount;
      callbacks.setCustomShortcuts(res.merged);
      writeStorageSafe(CORE_STORAGE_KEYS.shortcuts, res.merged);
    }
  }

  if (Array.isArray(data.categoriesMeta)) {
    const res = mergeArrayById<CategoryMeta>(
      live.categoriesMeta,
      data.categoriesMeta,
      (c) => c.id
    );
    if (res.addedCount > 0) {
      addedItems += res.addedCount;
      callbacks.setCategoriesMeta(res.merged);
      writeStorageSafe(CORE_STORAGE_KEYS.categories, res.merged);
    }
  }

  // Merge all newFeaturesData / top-level collections
  const nfd =
    data.newFeaturesData && typeof data.newFeaturesData === 'object'
      ? (data.newFeaturesData as Record<string, unknown>)
      : {};
  const pickList = (topKey: string, storageKey: string) =>
    data[topKey] !== undefined ? data[topKey] : nfd[storageKey];

  const addedWithdrawals = mergeStoredListByKey<BankWithdrawalLog>(
    STORAGE_KEYS_NEW.bankWithdrawals,
    [],
    pickList('bankWithdrawals', STORAGE_KEYS_NEW.bankWithdrawals),
    (w) => w.id || `${w.date}_${w.time}_${w.fromBank}_${w.amount}`
  );
  addedOperations += addedWithdrawals;

  addedItems += mergeStoredListByKey<PersonalLoan>(
    STORAGE_KEYS_NEW.loans,
    [],
    pickList('personalLoans', STORAGE_KEYS_NEW.loans),
    (l) => l.id || `${l.direction}_${l.personName}_${l.amount}_${l.date}`
  );
  addedItems += mergeStoredListByKey<CharityRecord>(
    STORAGE_KEYS_NEW.charity,
    [],
    pickList('charityRecords', STORAGE_KEYS_NEW.charity),
    (c) => c.id || `${c.type}_${c.date}_${c.amount}`
  );
  addedItems += mergeStoredListByKey<WarrantyItem>(
    STORAGE_KEYS_NEW.warranties,
    [],
    pickList('warranties', STORAGE_KEYS_NEW.warranties),
    (w) => w.id || `${w.title}_${w.purchaseDate}`
  );
  addedItems += mergeStoredListByKey<CoolingOffItem>(
    STORAGE_KEYS_NEW.coolingOff,
    [],
    pickList('coolingOff', STORAGE_KEYS_NEW.coolingOff),
    (c) => c.id || `${c.title}_${c.price}_${c.createdAt}`
  );
  addedItems += mergeStoredListByKey<RecurringHabitOrSub>(
    STORAGE_KEYS_NEW.subscriptions,
    DEFAULT_SUBSCRIPTIONS,
    pickList('subscriptions', STORAGE_KEYS_NEW.subscriptions),
    (s) => s.id || `${s.name}_${s.amount}_${s.cadence}`
  );
  addedItems += mergeStoredListByKey<SavingsChallenge>(
    STORAGE_KEYS_NEW.challenges,
    DEFAULT_CHALLENGES,
    pickList('challenges', STORAGE_KEYS_NEW.challenges),
    (c) => c.id || `${c.titleAr}_${c.dailyAmount}`
  );
  addedItems += mergeStoredListByKey<ManualDailyTask>(
    STORAGE_KEYS_NEW.manualTasks,
    DEFAULT_MANUAL_DAILY_TASKS,
    pickList('manualTasks', STORAGE_KEYS_NEW.manualTasks),
    (t) => t.id || `${t.title}_${t.createdAt}`
  );
  const incomingShopping =
    pickList('shoppingBasket', STORAGE_KEYS_NEW.shopping) ?? data.shoppingList;
  addedItems += mergeStoredListByKey<ShoppingListItem>(
    STORAGE_KEYS_NEW.shopping,
    DEFAULT_SHOPPING_LIST,
    incomingShopping,
    (s) => s.id || `${s.name}_${s.quantity}`
  );
  addedItems += mergeStoredListByKey<FrequentGroceryItem>(
    STORAGE_KEYS_NEW.frequentGroceries,
    DEFAULT_FREQUENT_GROCERIES,
    pickList('frequentGroceries', STORAGE_KEYS_NEW.frequentGroceries),
    (g) => g.id || g.name.trim().toLowerCase()
  );
  addedItems += mergeStoredListByKey<ShoppingPurchaseRecord>(
    STORAGE_KEYS_NEW.shoppingHistory,
    [],
    pickList('shoppingHistory', STORAGE_KEYS_NEW.shoppingHistory),
    (h) => h.id || `${h.date}_${h.time}_${h.totalAmount}`
  );
  addedItems += mergeStoredListByKey<SavedPlace>(
    STORAGE_KEYS_NEW.savedPlaces,
    DEFAULT_SAVED_PLACES,
    pickList('savedPlaces', STORAGE_KEYS_NEW.savedPlaces),
    (p) => p.id || p.name.trim().toLowerCase()
  );

  const incomingAutoRules = pickList('autoRules', STORAGE_KEYS_NEW.autoRules);
  if (Array.isArray(incomingAutoRules)) {
    const mergedRules = mergeArrayById<AutoCategoryRule>(
      live.autoRules,
      incomingAutoRules,
      (r) => r.id || r.keyword
    );
    if (mergedRules.addedCount > 0) {
      addedItems += mergedRules.addedCount;
      callbacks.setAutoRules(mergedRules.merged);
      saveStored(STORAGE_KEYS_NEW.autoRules, mergedRules.merged);
    }
  }

  let weatherUpdated = false;
  if (!getManualLocation() && data.manualLocation && typeof data.manualLocation === 'object') {
    writeStorageSafe(MANUAL_LOCATION_STORAGE_KEY, data.manualLocation);
    weatherUpdated = true;
  }

  if (callbacks.setPendingTasksCount) {
    const latestTasks = loadStored<ManualDailyTask[]>(
      STORAGE_KEYS_NEW.manualTasks,
      DEFAULT_MANUAL_DAILY_TASKS
    );
    callbacks.setPendingTasksCount(latestTasks.filter((t) => !t.done).length);
  }

  dispatchAllRestoreEvents(weatherUpdated);

  return {
    addedMonths,
    addedExpenses,
    addedOperations,
    addedItems,
  };
}

