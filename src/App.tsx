/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect, useMemo, useRef } from 'react';
import {
  BudgetItem,
  DailyExpense,
  EnvelopeCategory,
  ExpenseType,
  MonthBudget,
  PostponedItem,
  CategoryMeta,
  DEFAULT_CATEGORIES_LIST,
  BudgetDistributionMode,
  FinancialGoal,
  DEFAULT_FINANCIAL_GOALS,
  ExpenseLocation,
  PaymentAccountSource,
  SoldeBreakdown,
  ExpenseNatureCategory,
  ThemePreference,
  DEFAULT_THEME_PREFERENCE,
  AutoPdfReportSettings,
  DEFAULT_AUTO_PDF_SETTINGS,
  AutoPdfReportScope,
  PaydayArrivalSettings,
  AccountTransferLog,
} from './types/budget';
import { INITIAL_MONTHS, INITIAL_POSTPONED } from './data/initialData';
import {
  getMonthId,
  parseMonthId,
  getMonthLabel,
  createBlankMonth,
  calculateTotalAllocated,
  calculateTotalSpent,
  resolveExpenseWeekNumber,
  getActiveFinancialWeek,
  formatToDateStr,
  getSoldeBreakdown,
  applyExpenseDeltaToBreakdown,
  applySalaryChangeToBreakdown,
  transferBetweenAccounts,
  executeBankWithdrawalToCashAndEnvelope,
  reverseBankWithdrawalOnBudget,
  executeAccountFundingTransfer,
  reverseAccountFundingTransfer,
  BankWithdrawalInput,
  AccountFundingInput,
  BANK_WITHDRAWAL_CHANNEL_META,
  EXTERNAL_TRANSFER_CATEGORY_META,
  getBudgetTotalResources,
  getBudgetRemainingBalance,
  getPaymentSourceLabel,
  exportExpensesToCsv,
  formatMAD,
  suggestNatureForEnvelope,
  detectNatureFromDescription,
  splitTotalEvenlyInto4,
  resolveTodayCycleBudgetId,
  resolveFinancialMonthIdForDate,
  ensureFinancialPeriodForDate,
  parseDateStrLocal,
  findMatchingEnvelopeItemId,
  isDateInBudgetCycle,
  getTodayExpenses,
  getWeekExpenses,
  formatTimeLatin,
  getBudgetCycleBounds,
  getBudgetCycleRangeLabel,
  getPreviousExistingMonthBudget,
  analyzeEndedPeriodForPayday,
  depositSalaryToAttijariBreakdown,
  buildPaydayCycleKey,
} from './utils/budgetUtils';
import {
  buildCompleteAppBackupSnapshot,
  restoreCompleteAppBackupSnapshot,
  mergeCompleteAppBackupSnapshot,
  CompleteAppBackupPayload,
  LiveAppBackupState,
  RestoreBackupCallbacks,
} from './utils/backupSnapshot';
import {
  getAccessToken as getGoogleSheetsAccessToken,
  getCurrentGoogleUser,
  GOOGLE_SHEETS_AUTH_EVENT,
  loadGoogleSheetsConfig,
  saveBackupToSpreadsheet,
  saveGoogleSheetsConfig,
  translateGoogleAuthOrSheetsError,
} from './services/googleSheetsService';
import {
  computeBackupFingerprint,
  decideAutoSyncAction,
} from './utils/sheetsSyncPlanner';
import {
  GITHUB_AUTH_EVENT,
  fetchGitHubAuthStatus,
  getCachedGitHubAuthStatus,
  loadGitHubConfig,
  pushBackupToGitHub,
  saveGitHubConfig,
  translateGitHubError,
} from './services/githubSyncService';
import { decideGitHubAutoSyncAction } from './utils/githubSyncPlanner';
import {
  computeFinancialTheme,
  applyDynamicFinancialThemeToDocument,
} from './utils/financialTheme';
import {
  resolveEffectiveDarkMode,
  getNextThemeMode,
  sanitizeThemePreference,
  getThemeModeStatusLabel,
} from './utils/themeMode';
import {
  generateComprehensivePdfReport,
  isAutoPdfReportDue,
} from './services/comprehensivePdfService';
import { Language, TRANSLATIONS } from './i18n/translations';
import { HomeDashboardView } from './components/HomeDashboardView';
import { TodayView } from './components/TodayView';
import { WeekView } from './components/WeekView';
import { HorizonSwitcherBar, TimeHorizon } from './components/HorizonSwitcherBar';
import { TopBar, TopBarInteractionSignal, TopBarTone } from './components/TopBar';
import { MonthHeader } from './components/MonthHeader';
import { EnvelopeListView } from './components/EnvelopeListView';
import { DailyExpensesView } from './components/DailyExpensesView';
import { WeeklyFoodView } from './components/WeeklyFoodView';
import { PostponedView } from './components/PostponedView';
import { AnnualAnalyticsView } from './components/AnnualAnalyticsView';
import { FixedExpensesView } from './components/FixedExpensesView';
import { VariableExpensesView } from './components/VariableExpensesView';
import { EmergenciesView } from './components/EmergenciesView';
import { LoansView } from './components/LoansView';
import { ForecastsView } from './components/ForecastsView';
import { FinancialJournalView } from './components/FinancialJournalView';
import { AddExpenseModal } from './components/AddExpenseModal';
import { AddBudgetItemModal } from './components/AddBudgetItemModal';
import { EditSalaryModal } from './components/EditSalaryModal';
import { DuplicateMonthModal } from './components/DuplicateMonthModal';
import { ExportImportModal } from './components/ExportImportModal';
import { QuickFiveSecondBar } from './components/QuickFiveSecondBar';
import { PaydayCycleModal, PerMonthPaydayConfig } from './components/PaydayCycleModal';
import {
  PaydayArrivalModal,
  PaydayArrivalConfirmPayload,
} from './components/PaydayArrivalModal';
import { RolloverModal } from './components/RolloverModal';
import { ShareAppModal } from './components/ShareAppModal';
import { AddCustomEnvelopeModal } from './components/AddCustomEnvelopeModal';
import { MonthlyPdfModal } from './components/MonthlyPdfModal';
import { AppLockScreen } from './components/AppLockScreen';
import { SecuritySettingsModal } from './components/SecuritySettingsModal';
import { SearchModal } from './components/SearchModal';
import { SidebarMenu } from './components/SidebarMenu';
import { QuickClassifiedExpenseModal } from './components/QuickClassifiedExpenseModal';
import {
  SoundSettings,
  getSoundSettings,
  saveSoundSettings,
  playSelectSound,
  playSuccessSound,
  playDeleteSound,
  playWalletFlipSound,
  playTaskAlarmRingtone,
  stopTaskAlarmRingtone,
  vibratePhone,
  playFinancialEntrySound,
  playNotificationRingtoneByState,
  playGuidanceCueSound,
} from './services/audioService';
import { LiteAppView } from './components/LiteAppView';
import { SyncModal, SyncTab } from './components/SyncModal';
import { MobileBottomNav } from './components/MobileBottomNav';
import { NotificationsModal } from './components/NotificationsModal';
import { GeminiAdvisorModal } from './components/GeminiAdvisorModal';
import { FinancialGoalsView } from './components/FinancialGoalsView';
import { SmartPaydayDistributionModal } from './components/SmartPaydayDistributionModal';
import { TransferSurplusModal } from './components/TransferSurplusModal';
import { ScheduledExpensesModal } from './components/ScheduledExpensesModal';
import { AutoFixedExpensesModal } from './components/AutoFixedExpensesModal';
import { SettingsModal, SettingsTab } from './components/SettingsModal';
import { SoldeReconciliationModal } from './components/SoldeReconciliationModal';
import { EditExpenseModal } from './components/EditExpenseModal';
import { QuickShortcutsModal } from './components/QuickShortcutsModal';
import { MonthlyForecastModal } from './components/MonthlyForecastModal';
import { EditWeeklyEnvelopesModal } from './components/EditWeeklyEnvelopesModal';
import { EmergencyModeModal } from './components/EmergencyModeModal';
import { MonthManagerModal } from './components/MonthManagerModal';
import { PacingAdviceModal } from './components/PacingAdviceModal';
import { MonthlyInvoiceView } from './components/MonthlyInvoiceView';
import { PptReportModal } from './components/PptReportModal';
import { SmartToolsHubModal } from './components/SmartToolsHubModal';
import {
  AccountsBreakdownModal,
  AccountsModalTab,
  BANK_WITHDRAWALS_EVENT,
} from './components/AccountsBreakdownModal';
import { AutoRulesModal } from './components/AutoRulesModal';
import { SavingsSimulatorModal } from './components/SavingsSimulatorModal';
import { AppLaunchAnimation } from './components/AppLaunchAnimation';
import { WorkspaceDetailsModal, WorkspaceSection } from './components/WorkspaceDetailsModal';
import {
  ExpressiveAvatarSpotlightModal,
  SpotlightPersona,
} from './components/ExpressiveAvatarSpotlightModal';
import { TaskAlarmRingModal } from './components/TaskAlarmRingModal';
import { PeriodBackgroundArt } from './components/PeriodBackgroundArt';
import { SalaryConsumptionTopBar } from './components/SalaryConsumptionTopBar';
import {
  ValidationBurstOverlay,
  ValidationBurstPayload,
} from './components/ValidationBurstOverlay';
import { ExpenseTrackerAdvisorModal } from './components/ExpenseTrackerAdvisorModal';
import {
  analyzeExpenseBehavior,
  AdvisorQuickActionType,
  ExpenseAdvisorInsight,
} from './utils/expenseAdvisorTracker';
import { MANUAL_TASKS_EVENT } from './components/ManualDailyTasksCard';
import {
  ScheduledExpense,
  DEFAULT_SCHEDULED_EXPENSES,
  AutoBackupSettings,
  DEFAULT_AUTO_BACKUP_SETTINGS,
  AutoRolloverSettings,
  DEFAULT_AUTO_ROLLOVER_SETTINGS,
  SoldeAdjustmentLog,
  QuickExpenseShortcut,
  DEFAULT_QUICK_SHORTCUTS,
  CustomWeekConfig,
} from './types/budget';
import {
  SmartToolId,
  AutoCategoryRule,
  DEFAULT_AUTO_RULES,
  ManualDailyTask,
  DEFAULT_MANUAL_DAILY_TASKS,
  BankWithdrawalLog,
  STORAGE_KEYS_NEW,
  loadStored,
  saveStored,
  VisualMotionPreferences,
  DEFAULT_VISUAL_MOTION_PREFERENCES,
  SHOPPING_UPDATED_EVENT,
  FREQUENT_GROCERIES_UPDATED_EVENT,
  LOANS_UPDATED_EVENT,
} from './types/newFeatures';
import {
  checkBudgetAlerts,
  ArchivedNotificationEntry,
  ToastNotificationEntry,
  getAlertSignature,
  loadReadAlertSignatures,
  loadArchivedNotifications,
  loadToastNotificationLog,
  markAlertsAsRead,
  restoreArchivedNotification,
  restoreAllArchivedNotifications,
  removeArchivedNotification,
  clearArchivedNotifications,
  logToastNotification,
  clearToastNotificationLog,
  sendBrowserNotification,
  getStoredNotificationPreference,
} from './services/notificationService';
import { SwipeableNotificationBanner } from './components/SwipeableNotificationBanner';
import { OfflineIndicator } from './components/OfflineIndicator';
import { AppUpdateBanner } from './components/AppUpdateBanner';
import {
  AppUpdateState,
  getAppUpdateState,
  subscribeAppUpdateState,
  checkForAppUpdates,
  applyAppUpdate,
  setAutoCheckUpdatesEnabled,
  dismissUpdateBannerForCurrentBuild,
} from './services/appUpdateService';
import {
  Smartphone,
  CheckCircle2,
  DownloadCloud,
  FileCheck2,
  AlertTriangle,
  Trash2,
  X,
  Landmark,
  Calendar,
  Eye,
} from 'lucide-react';

const STORAGE_KEY_MONTHS = 'morocco_envelope_months_v1';
const STORAGE_KEY_POSTPONED = 'morocco_envelope_postponed_v1';
const STORAGE_KEY_ACTIVE = 'morocco_envelope_active_v1';
const STORAGE_KEY_DARK = 'morocco_envelope_dark_v1';
const STORAGE_KEY_LANG = 'morocco_envelope_lang_v1';
const STORAGE_KEY_CATEGORIES = 'morocco_envelope_categories_v1';
const STORAGE_KEY_GOALS = 'morocco_envelope_goals_v1';
const STORAGE_KEY_SHORTCUTS = 'morocco_custom_shortcuts_v1';
const STORAGE_KEY_LOCK_ENABLED = 'morocco_app_lock_enabled_v1';
const STORAGE_KEY_PIN_HASH = 'morocco_app_pin_hash_v1';
const STORAGE_KEY_BIO_ENABLED = 'morocco_app_bio_enabled_v1';
const STORAGE_KEY_LITE_MODE = 'morocco_app_lite_mode_v1';
const STORAGE_KEY_SCHEDULED = 'morocco_envelope_scheduled_v1';
const STORAGE_KEY_AUTO_FIXED = 'morocco_auto_record_fixed_enabled_v1';
const STORAGE_KEY_AUTO_BACKUP = 'morocco_auto_backup_settings_v1';
const STORAGE_KEY_RECONCILIATIONS = 'morocco_solde_reconciliations_v1';
const STORAGE_KEY_AUTO_ROLLOVER = 'morocco_auto_rollover_settings_v1';
const STORAGE_KEY_VIEW_MODE = 'morocco_app_view_mode_v2';
const STORAGE_KEY_DIST_MODE = 'morocco_budget_distribution_mode_v1';

export default function App() {
  // Language State
  const [lang, setLang] = useState<Language>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_LANG);
      if (saved === 'fr' || saved === 'ar') return saved;
    } catch {}
    return 'ar';
  });

  const t = TRANSLATIONS[lang];

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (
      window.location.pathname.startsWith('/ai-companion') ||
      new URLSearchParams(window.location.search).get('app') === 'ai-companion'
    ) {
      try {
        window.history.replaceState({}, '', '/');
      } catch {}
    }
  }, []);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.title =
      lang === 'ar'
        ? 'ميزانيتي - تتبع الأجرة والأظرفة الشهرية'
        : 'Mon Budget - Suivi du salaire et enveloppes';
  }, [lang]);

  useEffect(() => {
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    document.documentElement.lang = lang;
    try {
      localStorage.setItem(STORAGE_KEY_LANG, lang);
    } catch {}
  }, [lang]);

  const toggleLanguage = () => {
    setLang((prev) => (prev === 'ar' ? 'fr' : 'ar'));
  };

  // Automatic & Manual Dark Mode
  const [themePreference, setThemePreference] = useState<ThemePreference>(() => {
    try {
      const savedPref = localStorage.getItem(STORAGE_KEYS_NEW.themePreference);
      if (savedPref) {
        return sanitizeThemePreference(JSON.parse(savedPref));
      }
      // Preserve existing user manual dark choice if saved previously
      const legacyDark = localStorage.getItem(STORAGE_KEY_DARK);
      if (legacyDark === 'true') {
        return { ...DEFAULT_THEME_PREFERENCE, mode: 'dark' };
      }
    } catch {}
    return { ...DEFAULT_THEME_PREFERENCE };
  });

  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  });

  const [themeClockTick, setThemeClockTick] = useState<number>(() => Date.now());

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = (e: MediaQueryListEvent) => setSystemPrefersDark(e.matches);
    setSystemPrefersDark(mq.matches);
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', handleChange);
      return () => mq.removeEventListener('change', handleChange);
    }
    mq.addListener(handleChange);
    return () => mq.removeListener(handleChange);
  }, []);

  useEffect(() => {
    if (themePreference.mode !== 'auto' || themePreference.autoStrategy !== 'schedule') return;
    setThemeClockTick(Date.now());
    const id = setInterval(() => setThemeClockTick(Date.now()), 30000);
    return () => clearInterval(id);
  }, [themePreference.mode, themePreference.autoStrategy, themePreference.nightStartTime, themePreference.nightEndTime]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS_NEW.themePreference, JSON.stringify(themePreference));
    } catch {}
  }, [themePreference]);

  const darkMode = useMemo(
    () => resolveEffectiveDarkMode(themePreference, systemPrefersDark, new Date(themeClockTick)),
    [themePreference, systemPrefersDark, themeClockTick]
  );

  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    try {
      localStorage.setItem(STORAGE_KEY_DARK, JSON.stringify(darkMode));
    } catch {}
  }, [darkMode]);

  const handleCycleThemeMode = () => {
    const nextMode = getNextThemeMode(themePreference.mode);
    const nextPref: ThemePreference = { ...themePreference, mode: nextMode };
    const nextEffective = resolveEffectiveDarkMode(nextPref, systemPrefersDark, new Date());
    setThemePreference(nextPref);
    showFeedbackToast('success', getThemeModeStatusLabel(nextPref, nextEffective, lang));
  };

  // Comprehensive Automatic PDF Report Settings
  const [autoPdfSettings, setAutoPdfSettings] = useState<AutoPdfReportSettings>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS_NEW.autoPdfSettings);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === 'object') {
          return {
            ...DEFAULT_AUTO_PDF_SETTINGS,
            ...parsed,
            includeSections: {
              ...DEFAULT_AUTO_PDF_SETTINGS.includeSections,
              ...(parsed.includeSections || {}),
            },
            history: Array.isArray(parsed.history) ? parsed.history.slice(0, 10) : [],
          };
        }
      }
    } catch {}
    return { ...DEFAULT_AUTO_PDF_SETTINGS };
  });

  const [autoPdfNotification, setAutoPdfNotification] = useState<{
    fileName: string;
    time: string;
    pageCount: number;
  } | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS_NEW.autoPdfSettings, JSON.stringify(autoPdfSettings));
    } catch {}
  }, [autoPdfSettings]);

  // Categories Meta (extensible custom envelopes)
  const [categoriesMeta, setCategoriesMeta] = useState<CategoryMeta[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_CATEGORIES);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
        if (parsed && typeof parsed === 'object') {
          const vals = Object.values(parsed).filter((v): v is CategoryMeta => Boolean(v && typeof v === 'object'));
          if (vals.length > 0) return vals;
        }
      }
    } catch {}
    return DEFAULT_CATEGORIES_LIST;
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_CATEGORIES, JSON.stringify(categoriesMeta));
    } catch {}
  }, [categoriesMeta]);

  // Distribution Mode ('rule_50_30_20' | 'envelopes_only' | 'hybrid' | 'zero_based')
  const [distributionMode, setDistributionMode] = useState<BudgetDistributionMode>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_DIST_MODE) as BudgetDistributionMode | null;
      if (saved) return saved;
    } catch {}
    return 'hybrid';
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_DIST_MODE, distributionMode);
    } catch {}
  }, [distributionMode]);

  // Months store
  const [months, setMonths] = useState<Record<string, MonthBudget>>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_MONTHS);
      if (saved) {
        return JSON.parse(saved);
      }
    } catch (e) {
      console.error('Error loading saved months:', e);
    }
    return INITIAL_MONTHS;
  });

  // Postponed items store
  const [postponedItems, setPostponedItems] = useState<PostponedItem[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_POSTPONED);
      if (saved) {
        return JSON.parse(saved);
      }
    } catch (e) {
      console.error('Error loading postponed items:', e);
    }
    return INITIAL_POSTPONED;
  });

  // Financial Goals & Sinking Funds Store (الأهداف والصناديق المالية)
  const [goals, setGoals] = useState<FinancialGoal[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_GOALS);
      if (saved) return JSON.parse(saved);
    } catch {}
    return DEFAULT_FINANCIAL_GOALS;
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_GOALS, JSON.stringify(goals));
    } catch (e) {
      console.error('Error saving goals:', e);
    }
  }, [goals]);

  // Live Today Date Heartbeat (auto-updates at midnight, focus, and visibility change)
  const [liveTodayStr, setLiveTodayStr] = useState<string>(() => formatToDateStr(new Date()));
  const liveTodayDate = useMemo(() => {
    const parsed = parseDateStrLocal(liveTodayStr);
    return isNaN(parsed.getTime()) ? new Date() : parsed;
  }, [liveTodayStr]);
  const manualMonthSelectionRef = useRef<boolean>(false);
  const [paydayResyncNonce, setPaydayResyncNonce] = useState<number>(0);

  // Active month: always defaults on app launch to the active financial cycle covering today
  const [activeMonthId, setActiveMonthId] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_ACTIVE);
      const fallbackId = saved && months[saved] ? saved : '2026-11';
      localStorage.setItem('budget_active_cycle_v2', '1');
      return resolveTodayCycleBudgetId(months, fallbackId);
    } catch {}
    return resolveTodayCycleBudgetId(months, '2026-11');
  });

  // Active tab (defaults to 'today' reception screen as requested)
  const [currentTab, setCurrentTab] = useState<string>('today');

  // Current Day for Smart Due Reminders
  const [currentDay, setCurrentDay] = useState<number>(() => {
    return new Date().getDate() || 21;
  });

  useEffect(() => {
    const syncTodayClock = () => {
      const now = new Date();
      const nextStr = formatToDateStr(now);
      setLiveTodayStr((prev) => {
        if (prev !== nextStr) {
          manualMonthSelectionRef.current = false;
          setCurrentDay(now.getDate() || 1);
          setPaydayResyncNonce((n) => n + 1);
          return nextStr;
        }
        return prev;
      });
    };
    const interval = setInterval(syncTodayClock, 30000);
    window.addEventListener('focus', syncTodayClock);
    document.addEventListener('visibilitychange', syncTodayClock);
    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', syncTodayClock);
      document.removeEventListener('visibilitychange', syncTodayClock);
    };
  }, []);

  // Security State (PIN & Biometrics Lock)
  const [isLockEnabled, setIsLockEnabled] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_LOCK_ENABLED);
      return saved ? JSON.parse(saved) : false;
    } catch {
      return false;
    }
  });

  const [pinHash, setPinHash] = useState<string>(() => {
    try {
      return localStorage.getItem(STORAGE_KEY_PIN_HASH) || '';
    } catch {
      return '';
    }
  });

  const [biometricsEnabled, setBiometricsEnabled] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_BIO_ENABLED);
      return saved ? JSON.parse(saved) : false;
    } catch {
      return false;
    }
  });

  const [isLocked, setIsLocked] = useState<boolean>(() => {
    try {
      const lockOn = localStorage.getItem(STORAGE_KEY_LOCK_ENABLED);
      const hash = localStorage.getItem(STORAGE_KEY_PIN_HASH);
      return !!(lockOn && JSON.parse(lockOn) && hash);
    } catch {
      return false;
    }
  });

  // Modals state
  const [isAddExpenseOpen, setIsAddExpenseOpen] = useState(false);
  const [addExpenseInitialItemId, setAddExpenseInitialItemId] = useState<string | undefined>();

  const [isAddItemOpen, setIsAddItemOpen] = useState(false);
  const [addItemCategory, setAddItemCategory] = useState<EnvelopeCategory>('essentials');
  const [addItemExpenseType, setAddItemExpenseType] = useState<ExpenseType>('fixed');
  const [editingItem, setEditingItem] = useState<BudgetItem | null>(null);

  const [isEditSalaryOpen, setIsEditSalaryOpen] = useState(false);
  const [isDuplicateMonthOpen, setIsDuplicateMonthOpen] = useState(false);
  const [isExportImportOpen, setIsExportImportOpen] = useState(false);

  // New Modals state
  const [isPaydayModalOpen, setIsPaydayModalOpen] = useState(false);
  const [isRolloverModalOpen, setIsRolloverModalOpen] = useState(false);
  const [isShareAppModalOpen, setIsShareAppModalOpen] = useState(false);
  const [isAddCustomEnvelopeModalOpen, setIsAddCustomEnvelopeModalOpen] = useState(false);
  const [isPdfModalOpen, setIsPdfModalOpen] = useState(false);
  const [isSecurityModalOpen, setIsSecurityModalOpen] = useState(false);
  const [isSearchModalOpen, setIsSearchModalOpen] = useState(false);
  const [isSidebarMenuOpen, setIsSidebarMenuOpen] = useState(false);
  const [isQuickClassifiedOpen, setIsQuickClassifiedOpen] = useState(false);
  const [isSyncModalOpen, setIsSyncModalOpen] = useState(false);
  const [syncModalInitialTab, setSyncModalInitialTab] = useState<SyncTab>('sheets');
  const openSyncModal = (tab: SyncTab = 'sheets') => {
    setSyncModalInitialTab(tab);
    setIsSyncModalOpen(true);
  };
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const [isAdvisorOpen, setIsAdvisorOpen] = useState(false);
  const [isPaydayDistModalOpen, setIsPaydayDistModalOpen] = useState(false);
  const [saveNotification, setSaveNotification] = useState<{ time: string; count: number } | null>(null);

  // New Modals: Transfer Surplus, Scheduled Expenses, Auto-Record Fixed Expenses
  const [isTransferSurplusOpen, setIsTransferSurplusOpen] = useState(false);
  const [transferInitialItemId, setTransferInitialItemId] = useState<string | undefined>();
  const [transferInitialTargetItemId, setTransferInitialTargetItemId] = useState<string | undefined>();
  const [isScheduledExpensesOpen, setIsScheduledExpensesOpen] = useState(false);
  const [isAutoFixedOpen, setIsAutoFixedOpen] = useState(false);
  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState(false);
  const [settingsInitialTab, setSettingsInitialTab] = useState<SettingsTab>('general');
  const [isReconciliationOpen, setIsReconciliationOpen] = useState(false);
  const [isForecastModalOpen, setIsForecastModalOpen] = useState(false);
  const [isEmergencyModeOpen, setIsEmergencyModeOpen] = useState(false);
  const [isEditWeeksModalOpen, setIsEditWeeksModalOpen] = useState(false);
  const [isShortcutsModalOpen, setIsShortcutsModalOpen] = useState(false);
  const [isEditExpenseModalOpen, setIsEditExpenseModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<DailyExpense | null>(null);
  const [isMonthManagerOpen, setIsMonthManagerOpen] = useState(false);
  const [isPaydayArrivalOpen, setIsPaydayArrivalOpen] = useState(false);
  const [isPureBackgroundMode, setIsPureBackgroundMode] = useState(false);
  const [visualPrefs, setVisualPrefs] = useState<VisualMotionPreferences>(() => ({
    ...DEFAULT_VISUAL_MOTION_PREFERENCES,
    ...loadStored<Partial<VisualMotionPreferences>>(
      STORAGE_KEYS_NEW.visualPreferences,
      DEFAULT_VISUAL_MOTION_PREFERENCES
    ),
  }));
  const [tabNavDirection, setTabNavDirection] = useState<'forward' | 'backward'>('forward');
  const [paydayArrivalTargetMonthId, setPaydayArrivalTargetMonthId] = useState<string | null>(null);
  const [paydayArrivalBanner, setPaydayArrivalBanner] = useState<{
    cycleKey: string;
    monthId: string;
    monthLabel: string;
    salary: number;
    attijariBalance: number;
    totalSolde: number;
    cycleRange: string;
    status: 'credited' | 'pending';
  } | null>(null);
  const [dismissedPaydayBannerCycle, setDismissedPaydayBannerCycle] = useState<string | null>(null);
  const [paydaySettings, setPaydaySettings] = useState<PaydayArrivalSettings>(() =>
    loadStored<PaydayArrivalSettings>(STORAGE_KEYS_NEW.paydaySettings, {
      arrivalMode: 'suggested',
      autoDetectOnLaunch: true,
      defaultRolloverAction: 'rehausser_salaire',
      autoApplyEndedPeriodSuggestions: true,
    })
  );
  useEffect(() => {
    saveStored(STORAGE_KEYS_NEW.paydaySettings, paydaySettings);
  }, [paydaySettings]);
  const [isPacingModalOpen, setIsPacingModalOpen] = useState(false);
  const [isPptModalOpen, setIsPptModalOpen] = useState(false);
  const [isSmartToolsOpen, setIsSmartToolsOpen] = useState(false);
  const [isSavingsSimulatorOpen, setIsSavingsSimulatorOpen] = useState(false);
  const [isAccountsModalOpen, setIsAccountsModalOpen] = useState(false);
  const [accountsInitialTab, setAccountsInitialTab] = useState<AccountsModalTab>('balances');
  const [workspaceModal, setWorkspaceModal] = useState<{
    isOpen: boolean;
    section: WorkspaceSection;
  }>({ isOpen: false, section: 'rule503020' });
  const [spotlightState, setSpotlightState] = useState<{
    isOpen: boolean;
    persona: SpotlightPersona;
  }>({ isOpen: false, persona: 'coach' });
  const [ringingTask, setRingingTask] = useState<ManualDailyTask | null>(null);
  const ringingTaskRef = useRef<ManualDailyTask | null>(null);
  const [validationBurst, setValidationBurst] = useState<ValidationBurstPayload | null>(null);
  const burstTimeoutRef = useRef<number | null>(null);

  const [expenseTrackerAdvisorEnabled, setExpenseTrackerAdvisorEnabled] = useState<boolean>(() =>
    loadStored<boolean>(STORAGE_KEYS_NEW.expenseTrackerAdvisorEnabled, true)
  );
  const [activeAdvisorInsight, setActiveAdvisorInsight] = useState<ExpenseAdvisorInsight | null>(
    null
  );
  const lastPositiveAdvisorAtRef = useRef<number>(0);
  const advisorDelayTimerRef = useRef<number | null>(null);

  const handleToggleExpenseTrackerAdvisor = (enabled: boolean) => {
    setExpenseTrackerAdvisorEnabled(enabled);
    saveStored(STORAGE_KEYS_NEW.expenseTrackerAdvisorEnabled, enabled);
    if (!enabled) {
      if (advisorDelayTimerRef.current !== null && typeof window !== 'undefined') {
        window.clearTimeout(advisorDelayTimerRef.current);
        advisorDelayTimerRef.current = null;
      }
      setActiveAdvisorInsight(null);
    }
  };

  useEffect(() => {
    return () => {
      if (advisorDelayTimerRef.current !== null && typeof window !== 'undefined') {
        window.clearTimeout(advisorDelayTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    ringingTaskRef.current = ringingTask;
  }, [ringingTask]);
  const [pendingTasksCount, setPendingTasksCount] = useState<number>(() => {
    const list = loadStored<ManualDailyTask[]>(
      STORAGE_KEYS_NEW.manualTasks,
      DEFAULT_MANUAL_DAILY_TASKS
    );
    return Array.isArray(list) ? list.filter((t) => !t.done).length : 0;
  });

  const triggerValidationBurst = (
    title: string,
    subtitle?: string,
    tone: ValidationBurstPayload['tone'] = 'emerald'
  ) => {
    if (burstTimeoutRef.current !== null && typeof window !== 'undefined') {
      window.clearTimeout(burstTimeoutRef.current);
    }
    setValidationBurst({
      id: Date.now() + Math.random(),
      title,
      subtitle,
      tone,
    });
    if (typeof window !== 'undefined') {
      burstTimeoutRef.current = window.setTimeout(() => {
        setValidationBurst(null);
        burstTimeoutRef.current = null;
      }, 2400);
    }
  };

  useEffect(() => {
    return () => {
      if (burstTimeoutRef.current !== null && typeof window !== 'undefined') {
        window.clearTimeout(burstTimeoutRef.current);
      }
      stopTaskAlarmRingtone();
    };
  }, []);

  const handleNavigateTab = (tabId: string) => {
    const normalizedTab = tabId === 'home' ? 'today' : tabId;
    const orderedTabs = [
      'today',
      'daily',
      'weekly-food',
      'envelopes',
      'week',
      'month',
      'financial-journal',
      'fixed-expenses',
      'variable-expenses',
      'goals',
      'forecasts',
      'loans',
      'emergencies',
      'annual',
      'postponed',
      'invoice',
      'weekly-tracker',
    ];
    if (normalizedTab !== currentTab) {
      const prevIdx = orderedTabs.indexOf(currentTab);
      const nextIdx = orderedTabs.indexOf(normalizedTab);
      setTabNavDirection(prevIdx !== -1 && nextIdx !== -1 && nextIdx < prevIdx ? 'backward' : 'forward');
      playWalletFlipSound();
    }
    setIsPureBackgroundMode(false);
    setCurrentTab(normalizedTab);
    if (typeof window !== 'undefined') {
      window.scrollTo({
        top: 0,
        behavior:
          visualPrefs.allAnimationsEnabled && visualPrefs.navigationAnimationsEnabled
            ? 'smooth'
            : 'auto',
      });
    }
  };

  const handleOpenAccounts = (tab: AccountsModalTab = 'balances') => {
    setAccountsInitialTab(tab);
    setIsAccountsModalOpen(true);
  };

  const handleOpenWorkspaceDetails = (section: WorkspaceSection = 'rule503020') => {
    setWorkspaceModal({ isOpen: true, section });
  };

  const handleOpenAvatarSpotlight = (persona: SpotlightPersona) => {
    saveStored(STORAGE_KEYS_NEW.avatarSpotlightLastAt, Date.now());
    setSpotlightState({ isOpen: true, persona });
  };

  const [isAutoRulesModalOpen, setIsAutoRulesModalOpen] = useState(false);
  const [autoRules, setAutoRules] = useState<AutoCategoryRule[]>(() => {
    const loaded = loadStored(STORAGE_KEYS_NEW.autoRules, DEFAULT_AUTO_RULES);
    return Array.isArray(loaded) ? loaded : DEFAULT_AUTO_RULES;
  });
  const [initialSmartTool, setInitialSmartTool] = useState<SmartToolId | null>(null);
  const openSmartTools = (toolId?: SmartToolId) => {
    setInitialSmartTool(toolId || null);
    setIsSmartToolsOpen(true);
  };
  const [pendingDeleteItemId, setPendingDeleteItemId] = useState<string | null>(null);
  const [lastDeletedExpense, setLastDeletedExpense] = useState<{
    monthId: string;
    expense: DailyExpense;
  } | null>(null);
  const [feedbackToast, setFeedbackToast] = useState<{
    type: 'success' | 'error';
    text: string;
    canUndoExpense?: boolean;
  } | null>(null);
  const [readAlertSignatures, setReadAlertSignatures] = useState<Set<string>>(() =>
    loadReadAlertSignatures()
  );
  const [archivedAlerts, setArchivedAlerts] = useState<ArchivedNotificationEntry[]>(() =>
    loadArchivedNotifications()
  );
  const [toastLog, setToastLog] = useState<ToastNotificationEntry[]>(() =>
    loadToastNotificationLog()
  );

  const showFeedbackToast = (
    type: 'success' | 'error',
    text: string,
    canUndoExpense = false
  ) => {
    if (type === 'error') {
      playNotificationRingtoneByState({ severity: 'high' });
    }
    setFeedbackToast({ type, text, canUndoExpense });
    setToastLog(logToastNotification({ type, text }));
  };

  useEffect(() => {
    if (!feedbackToast) return;
    const duration = feedbackToast.canUndoExpense ? 6500 : 4500;
    const timer = window.setTimeout(() => {
      setFeedbackToast(null);
      setLastDeletedExpense(null);
    }, duration);
    return () => window.clearTimeout(timer);
  }, [feedbackToast]);

  useEffect(() => {
    if (!saveNotification) return;
    setToastLog(
      logToastNotification({
        type: 'success',
        text:
          lang === 'ar'
            ? `تم حفظ البيانات (${saveNotification.time})`
            : `Données sauvegardées (${saveNotification.time})`,
      })
    );
    const timer = window.setTimeout(() => setSaveNotification(null), 4000);
    return () => window.clearTimeout(timer);
  }, [saveNotification, lang]);

  useEffect(() => {
    try {
      if (typeof navigator !== 'undefined' && navigator.storage && navigator.storage.persist) {
        navigator.storage.persist().catch(() => {});
      }
    } catch {}
  }, []);

  // Custom and repetitive quick shortcuts store
  const [customShortcuts, setCustomShortcuts] = useState<QuickExpenseShortcut[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_SHORTCUTS);
      if (saved) return JSON.parse(saved);
    } catch {}
    return DEFAULT_QUICK_SHORTCUTS;
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_SHORTCUTS, JSON.stringify(customShortcuts));
    } catch {}
  }, [customShortcuts]);

  // Solde Reconciliations Audit Log Store
  const [reconciliationLogs, setReconciliationLogs] = useState<SoldeAdjustmentLog[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_RECONCILIATIONS);
      if (saved) return JSON.parse(saved);
    } catch {}
    return [];
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_RECONCILIATIONS, JSON.stringify(reconciliationLogs));
    } catch {}
  }, [reconciliationLogs]);

  // Scheduled Upcoming Expenses Store
  const [scheduledExpenses, setScheduledExpenses] = useState<ScheduledExpense[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_SCHEDULED);
      if (saved) return JSON.parse(saved);
    } catch {}
    return DEFAULT_SCHEDULED_EXPENSES;
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_SCHEDULED, JSON.stringify(scheduledExpenses));
    } catch {}
  }, [scheduledExpenses]);

  // Auto-record Fixed Expenses Preference
  const [autoRecordFixedEnabled, setAutoRecordFixedEnabled] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_AUTO_FIXED);
      return saved ? JSON.parse(saved) : false;
    } catch {
      return false;
    }
  });

  const handleToggleAutoRecord = (enabled: boolean) => {
    setAutoRecordFixedEnabled(enabled);
    try {
      localStorage.setItem(STORAGE_KEY_AUTO_FIXED, JSON.stringify(enabled));
    } catch {}
  };

  // User Request: Auto Backup & Periodic JSON Export State (حفظ المعلومات وتصدير JSON تلقائياً)
  const [autoBackupSettings, setAutoBackupSettings] = useState<AutoBackupSettings>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_AUTO_BACKUP);
      if (saved) return JSON.parse(saved);
    } catch {}
    return DEFAULT_AUTO_BACKUP_SETTINGS;
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_AUTO_BACKUP, JSON.stringify(autoBackupSettings));
    } catch {}
  }, [autoBackupSettings]);

  // User Request: Le Report Intelligent vers le mois suivant (automatique et manuel) du solde
  const [autoRolloverSettings, setAutoRolloverSettings] = useState<AutoRolloverSettings>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_AUTO_ROLLOVER);
      if (saved) return JSON.parse(saved);
    } catch {}
    return DEFAULT_AUTO_ROLLOVER_SETTINGS;
  });

  const handleSaveAutoRolloverSettings = (settings: AutoRolloverSettings) => {
    setAutoRolloverSettings(settings);
    try {
      localStorage.setItem(STORAGE_KEY_AUTO_ROLLOVER, JSON.stringify(settings));
    } catch {}
  };

  const [autoBackupNotification, setAutoBackupNotification] = useState<{
    fileName: string;
    time: string;
    count: number;
  } | null>(null);

  useEffect(() => {
    if (!autoBackupNotification) return;
    playNotificationRingtoneByState({ severity: 'success' });
    setToastLog(
      logToastNotification({
        type: 'info',
        text:
          lang === 'ar'
            ? `نسخة احتياطية تلقائية: ${autoBackupNotification.fileName}`
            : `Export automatique : ${autoBackupNotification.fileName}`,
      })
    );
    const timer = window.setTimeout(() => setAutoBackupNotification(null), 5000);
    return () => window.clearTimeout(timer);
  }, [autoBackupNotification, lang]);

  // User Request: Sound settings & Variable verified launch animation
  const [soundSettings, setSoundSettings] = useState<SoundSettings>(() => getSoundSettings());
  const [showLaunchAnimation, setShowLaunchAnimation] = useState<boolean>(
    () => !isLocked && visualPrefs.allAnimationsEnabled && visualPrefs.launchAnimationEnabled
  );
  const [launchAnimationKey, setLaunchAnimationKey] = useState<number>(0);

  const triggerLaunchAnimation = () => {
    if (!visualPrefs.allAnimationsEnabled || !visualPrefs.launchAnimationEnabled) return;
    setLaunchAnimationKey((k) => k + 1);
    setShowLaunchAnimation(true);
  };

  const handleUpdateSoundSettings = (updated: SoundSettings) => {
    setSoundSettings(updated);
    saveSoundSettings(updated);
  };

  const handleToggleSound = () => {
    const isAnyActive = soundSettings.soundEffects || soundSettings.voiceReading;
    const nextEnabled = !isAnyActive;
    const updated: SoundSettings = {
      ...soundSettings,
      soundEffects: nextEnabled,
      voiceReading: nextEnabled,
      effectsEnabled: nextEnabled,
      speechEnabled: nextEnabled,
      entryAudioAlerts: nextEnabled ? true : soundSettings.entryAudioAlerts,
      notificationAndGuidanceCues: nextEnabled
        ? true
        : soundSettings.notificationAndGuidanceCues,
    };
    setSoundSettings(updated);
    saveSoundSettings(updated);
    if (nextEnabled) {
      playSelectSound();
    }
  };

  // Auto-detect mobile device (Android Chrome, iOS, or small mobile screen)
  const detectIsMobileDevice = (): boolean => {
    if (typeof window === 'undefined') return false;
    const searchParams = new URLSearchParams(window.location.search);
    if (
      searchParams.get('mobile') === '1' ||
      searchParams.get('mode') === 'lite' ||
      searchParams.get('platform') === 'android'
    ) {
      return true;
    }
    if (searchParams.get('desktop') === '1' || searchParams.get('mode') === 'pc') {
      return false;
    }
    const ua = navigator.userAgent || '';
    const isMobileUA = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile/i.test(ua);
    const isSmallScreen = window.innerWidth <= 840;
    return isMobileUA || isSmallScreen;
  };

  const [isMobileUser, setIsMobileUser] = useState<boolean>(() => detectIsMobileDevice());

  useEffect(() => {
    let lastWidth = typeof window !== 'undefined' ? window.innerWidth : 1024;
    const handleResize = () => {
      const currentWidth = window.innerWidth;
      // Ignore vertical-only resizes (e.g., mobile virtual keyboard open/close)
      if (currentWidth !== lastWidth) {
        lastWidth = currentWidth;
        setIsMobileUser(detectIsMobileDevice());
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Single source of truth for Mobile vs Desktop view mode (persists stably across reloads & tabs)
  const [viewMode, setViewMode] = useState<'desktop' | 'mobile'>(() => {
    try {
      const searchParams = new URLSearchParams(window.location.search);
      if (searchParams.get('mobile') === '1' || searchParams.get('mode') === 'lite') {
        return 'mobile';
      }
      if (searchParams.get('desktop') === '1' || searchParams.get('mode') === 'pc') {
        return 'desktop';
      }
      const savedMode = localStorage.getItem(STORAGE_KEY_VIEW_MODE);
      if (savedMode === 'desktop' || savedMode === 'mobile') {
        return savedMode;
      }
      const savedLite = localStorage.getItem(STORAGE_KEY_LITE_MODE);
      if (savedLite !== null) {
        return JSON.parse(savedLite) ? 'mobile' : 'desktop';
      }
    } catch {}
    return detectIsMobileDevice() ? 'mobile' : 'desktop';
  });

  const isLiteMode = viewMode === 'mobile';

  const handleToggleViewMode = (mode: 'desktop' | 'mobile') => {
    setViewMode(mode);
    try {
      localStorage.setItem(STORAGE_KEY_VIEW_MODE, mode);
      localStorage.setItem(STORAGE_KEY_LITE_MODE, JSON.stringify(mode === 'mobile'));
    } catch {}
  };

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_VIEW_MODE, viewMode);
      localStorage.setItem(STORAGE_KEY_LITE_MODE, JSON.stringify(viewMode === 'mobile'));
    } catch {}
  }, [viewMode]);

  // Keyboard shortcut listener ('/' or 'Cmd+K' to open search)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.key === '/' || (e.key === 'k' && (e.metaKey || e.ctrlKey))) && !isLocked) {
        const target = e.target as HTMLElement;
        if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
          return;
        }
        e.preventDefault();
        setIsSearchModalOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isLocked]);

  // Sync with localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_MONTHS, JSON.stringify(months));
    } catch (e) {
      console.error('Error saving months:', e);
    }
  }, [months]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_POSTPONED, JSON.stringify(postponedItems));
    } catch (e) {
      console.error('Error saving postponed:', e);
    }
  }, [postponedItems]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_ACTIVE, activeMonthId);
    } catch {}
  }, [activeMonthId]);

  // Ensure current budget exists
  const currentBudget: MonthBudget = months[activeMonthId] || (() => {
    const { year, month } = parseMonthId(activeMonthId);
    return createBlankMonth(year, month);
  })();

  // Real today's cycle budget (for TodayView so logging/viewing today always matches real calendar cycle)
  const todayBudgetId = resolveTodayCycleBudgetId(months, activeMonthId, liveTodayDate);
  const todayBudget: MonthBudget = months[todayBudgetId] || currentBudget;
  const isTodayHorizon = currentTab === 'today' || currentTab === 'home';
  const contextualBudget: MonthBudget = isTodayHorizon ? todayBudget : currentBudget;
  const contextualMonthId: string = contextualBudget.id;

  // Automatically recognize/create today's financial period and keep Today, Week, and Month synchronized
  useEffect(() => {
    if (isLocked) return;
    const { targetMonthId, createdMonth } = ensureFinancialPeriodForDate(
      months,
      liveTodayDate,
      activeMonthId
    );
    if (createdMonth) {
      manualMonthSelectionRef.current = false;
      setMonths((prev) => (prev[targetMonthId] ? prev : { ...prev, [targetMonthId]: createdMonth }));
      setActiveMonthId(targetMonthId);
      setPaydayResyncNonce((n) => n + 1);
      return;
    }
    if (!manualMonthSelectionRef.current && activeMonthId !== targetMonthId) {
      setActiveMonthId(targetMonthId);
    }
  }, [months, activeMonthId, liveTodayStr, liveTodayDate, isLocked]);

  const editingExpenseOwnerBudget: MonthBudget = useMemo(() => {
    if (!editingExpense) return contextualBudget;
    if ((contextualBudget.expenses || []).some((e) => e.id === editingExpense.id)) {
      return contextualBudget;
    }
    if ((currentBudget.expenses || []).some((e) => e.id === editingExpense.id)) {
      return currentBudget;
    }
    const found = Object.values(months).find((m) =>
      (m.expenses || []).some((e) => e.id === editingExpense.id)
    );
    return found || contextualBudget;
  }, [editingExpense, months, contextualBudget, currentBudget]);

  // Handlers
  const handleSelectMonth = (year: number, month: number) => {
    const id = getMonthId(year, month);
    let nextMonthsSnapshot = months;
    if (!months[id]) {
      const templateItems = currentBudget.items.map((it) => ({
        ...it,
        isPaid: false,
        paidAt: undefined,
      }));
      const newMonth = createBlankMonth(year, month, templateItems);
      newMonth.salary = currentBudget.salary;
      newMonth.paydayStartDay = currentBudget.paydayStartDay;
      newMonth.paydayCycleDirection = currentBudget.paydayCycleDirection;

      // Auto-rollover if enabled
      if (autoRolloverSettings.enabled) {
        const prevSolde = Math.max(0, getBudgetRemainingBalance(currentBudget));
        if (prevSolde > 0) {
          if (autoRolloverSettings.destination === 'rehausser_salaire') {
            newMonth.salary = Number((newMonth.salary + prevSolde).toFixed(2));
          } else {
            newMonth.items.push({
              id: `auto-rollover-savings-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              name: lang === 'ar' ? `فائض مدخر مرحل تلقائياً` : `Épargne reportée automatiquement`,
              category: 'debts_savings',
              allocatedAmount: prevSolde,
              expenseType: 'variable',
              isPaid: false,
              notes: lang === 'ar' ? `ترحيل تلقائي من شهر ${currentBudget.month}` : `Report auto`,
            });
          }
        }
      }

      newMonth.soldeBreakdown = getSoldeBreakdown(
        { ...newMonth, soldeBreakdown: currentBudget.soldeBreakdown },
        newMonth.salary
      );

      nextMonthsSnapshot = { ...months, [id]: newMonth };
      setMonths((prev) => ({ ...prev, [id]: newMonth }));
    }
    const todayTargetId = resolveTodayCycleBudgetId(nextMonthsSnapshot, id, liveTodayDate);
    manualMonthSelectionRef.current = id !== todayTargetId;
    setActiveMonthId(id);
  };

  const handleJumpToTodayPeriod = () => {
    manualMonthSelectionRef.current = false;
    const { targetMonthId, createdMonth } = ensureFinancialPeriodForDate(
      months,
      liveTodayDate,
      activeMonthId
    );
    if (createdMonth) {
      setMonths((prev) => (prev[targetMonthId] ? prev : { ...prev, [targetMonthId]: createdMonth }));
    }
    setActiveMonthId(targetMonthId);
    setPaydayResyncNonce((n) => n + 1);
  };

  const handleToggleItemPaid = (itemId: string, targetMonthId?: string, silent = false) => {
    const mId = targetMonthId || contextualMonthId;
    const { year: targetYr, month: targetMo } = parseMonthId(mId);
    const existingItem = (months[mId] || contextualBudget).items.find((it) => it.id === itemId);
    const willBePaidNow = existingItem ? !existingItem.isPaid : false;

    setMonths((prev) => {
      const b =
        prev[mId] ||
        createBlankMonth(
          targetYr,
          targetMo,
          contextualBudget.items.map((it) => ({ ...it, isPaid: false, paidAt: undefined }))
        );
      const todayStr = formatToDateStr(new Date());
      const updatedItems = b.items.map((it) => {
        if (it.id !== itemId) return it;
        const willBePaid = !it.isPaid;
        return {
          ...it,
          isPaid: willBePaid,
          paidAt: willBePaid ? (it.paidAt || todayStr) : undefined,
        };
      });
      return {
        ...prev,
        [mId]: { ...b, items: updatedItems },
      };
    });

    if (!silent && willBePaidNow && existingItem) {
      playSuccessSound();
      const monthNameOnly =
        (TRANSLATIONS[lang]?.monthsList?.[targetMo - 1] || '').split(' ')[0] ||
        getMonthLabel(targetYr, targetMo, lang);
      if (existingItem.expenseType === 'fixed') {
        const isInvoice = /فاتورة|ماء|كهرباء|إنترنت|انترنت|ويفي|فايبر|هاتف|facture|eau|élec|wifi|internet/i.test(
          existingItem.name
        );
        const fixedTitle =
          lang === 'ar'
            ? isInvoice
              ? `تم أداء ${existingItem.name} لشهر ${monthNameOnly} كاملة`
              : `تم تأدية ${existingItem.name} لشهر ${monthNameOnly} بالكامل`
            : `${existingItem.name} (${monthNameOnly}) réglé intégralement`;
        triggerValidationBurst(
          fixedTitle,
          `${existingItem.name} — ${formatMAD(existingItem.allocatedAmount, lang)}`,
          'emerald'
        );
        showFeedbackToast(
          'success',
          `${fixedTitle} (${formatMAD(existingItem.allocatedAmount, lang)})`
        );
      } else {
        triggerValidationBurst(
          lang === 'ar' ? 'تم أداء الظرف' : 'Enveloppe réglée',
          `${existingItem.name} (${formatMAD(existingItem.allocatedAmount, lang)})`,
          'emerald'
        );
      }
    }
  };

  const handleSaveItem = (itemData: Omit<BudgetItem, 'id'>, existingId?: string) => {
    setMonths((prev) => {
      const b = prev[contextualMonthId] || contextualBudget;
      let updatedItems: BudgetItem[];

      if (existingId) {
        updatedItems = b.items.map((it) =>
          it.id === existingId ? { ...it, ...itemData } : it
        );
      } else {
        const newItem: BudgetItem = {
          ...itemData,
          id: `item-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
          isPaid: false,
        };
        updatedItems = [...b.items, newItem];
      }

      return {
        ...prev,
        [contextualMonthId]: { ...b, items: updatedItems },
      };
    });
  };

  const handleDeleteItem = (itemId: string) => {
    setPendingDeleteItemId(itemId);
  };

  const confirmDeleteItem = () => {
    if (!pendingDeleteItemId) return;
    playDeleteSound();
    setMonths((prev) => {
      const b = prev[contextualMonthId] || contextualBudget;
      return {
        ...prev,
        [contextualMonthId]: {
          ...b,
          items: b.items.filter((it) => it.id !== pendingDeleteItemId),
        },
      };
    });
    setPendingDeleteItemId(null);
  };

  const handleAddExpense = (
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
  ) => {
    const safeAmount = Number(Number(amount).toFixed(2));
    if (!Number.isFinite(safeAmount) || safeAmount <= 0) return;

    const todayStr = formatToDateStr(new Date());
    const effectiveDate =
      date && /^\d{4}-\d{2}-\d{2}$/.test(date.trim()) ? date.trim() : todayStr;
    const dateResolvedMonthId = resolveFinancialMonthIdForDate(
      months,
      effectiveDate,
      todayBudgetId || contextualMonthId
    );
    const { year: resYr, month: resMo } = parseMonthId(dateResolvedMonthId);
    const { year: tgtYr, month: tgtMo } = targetMonthId
      ? parseMonthId(targetMonthId)
      : { year: resYr, month: resMo };

    // Allow explicit advance payment into a future month (e.g. next month's fixed bills),
    // but prevent stale UI state from ever deducting an expense into an expired/past month.
    const isExplicitFutureTarget =
      Boolean(targetMonthId) && tgtYr * 100 + tgtMo > resYr * 100 + resMo;
    const isValidMatchingTarget =
      Boolean(targetMonthId) &&
      targetMonthId === dateResolvedMonthId;

    const mId =
      isExplicitFutureTarget || isValidMatchingTarget
        ? (targetMonthId as string)
        : dateResolvedMonthId;

    const { year: targetYr, month: targetMo } = parseMonthId(mId);
    const templateSource =
      months[todayBudgetId] || months[contextualMonthId] || contextualBudget;

    const buildTargetBudget = (existing?: MonthBudget): MonthBudget => {
      if (existing) return existing;
      const blank = createBlankMonth(
        targetYr,
        targetMo,
        templateSource.items.map((it) => ({ ...it, isPaid: false, paidAt: undefined }))
      );
      blank.salary = templateSource.salary;
      blank.paydayStartDay = templateSource.paydayStartDay;
      blank.paydayCycleDirection = templateSource.paydayCycleDirection;
      blank.soldeBreakdown = getSoldeBreakdown(
        { ...blank, soldeBreakdown: templateSource.soldeBreakdown },
        blank.salary
      );
      return blank;
    };

    const currentB = buildTargetBudget(months[mId]);
    const requestedItemId = itemId && itemId !== '__none__' ? itemId : '';
    const activeSource: PaymentAccountSource =
      paymentSource === 'cih' || paymentSource === 'attijari' || paymentSource === 'especes'
        ? paymentSource
        : 'especes';

    const requestedSourceItem = requestedItemId
      ? contextualBudget.items.find((it) => it.id === requestedItemId) ||
        currentB.items.find((it) => it.id === requestedItemId)
      : undefined;

    const resolvedNature: ExpenseNatureCategory =
      expenseNature && String(expenseNature).trim() !== ''
        ? expenseNature
        : requestedSourceItem
        ? suggestNatureForEnvelope(requestedSourceItem)
        : detectNatureFromDescription(description);

    const normalizedItemId = findMatchingEnvelopeItemId(
      requestedItemId,
      contextualBudget.items,
      currentB.items,
      description,
      resolvedNature
    );
    const targetItem = normalizedItemId
      ? currentB.items.find((it) => it.id === normalizedItemId)
      : undefined;

    const prevEnvelopeSpent = normalizedItemId
      ? currentB.expenses
          .filter((e) => e.itemId === normalizedItemId)
          .reduce((s, e) => s + (Number(e.amount) || 0), 0)
      : 0;
    const isFixedTarget = targetItem?.expenseType === 'fixed';
    const isFixedFullSettlement = Boolean(
      isFixedTarget &&
        targetItem &&
        targetItem.allocatedAmount > 0 &&
        prevEnvelopeSpent + safeAmount >= targetItem.allocatedAmount * 0.999
    );
    const isFixedOverspent = Boolean(
      isFixedTarget &&
        targetItem &&
        targetItem.allocatedAmount > 0 &&
        prevEnvelopeSpent + safeAmount > targetItem.allocatedAmount * 1.02
    );

    const prevMonthSpent = calculateTotalSpent(currentB.expenses);
    const totalAvailableResources = getBudgetTotalResources(currentB);
    const thresholdPct = loadStored<number>(STORAGE_KEYS_NEW.alertThreshold, 80);
    const willExceedMonth = prevMonthSpent + safeAmount > totalAvailableResources;
    // Paying 100% of a planned fixed bill is expected completion — only alert if fixed bill exceeds planned allocation
    const willHitEnvelopeAlert = isFixedTarget
      ? isFixedOverspent
      : Boolean(
          targetItem &&
            targetItem.allocatedAmount > 0 &&
            ((prevEnvelopeSpent + safeAmount) / targetItem.allocatedAmount) * 100 >= thresholdPct
        );

    if (willExceedMonth || willHitEnvelopeAlert) {
      playNotificationRingtoneByState({
        severity: willExceedMonth ? 'high' : 'medium',
        tier: financialTheme.tier,
      });
    } else {
      playSuccessSound();
    }

    const usePassedWeek =
      Boolean(weekNumber && weekNumber >= 1 && weekNumber <= 4) &&
      (mId === contextualMonthId || isDateInBudgetCycle(effectiveDate, currentB));
    const resolvedWeekNumber = usePassedWeek
      ? (weekNumber as number)
      : resolveExpenseWeekNumber(effectiveDate, currentB);

    const newExpense: DailyExpense = {
      id: `exp-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      itemId: normalizedItemId,
      expenseNature: resolvedNature,
      customNatureLabel: customNatureLabel?.trim() || undefined,
      amount: safeAmount,
      description,
      date: effectiveDate,
      time: time || new Date().toTimeString().slice(0, 5),
      weekNumber: resolvedWeekNumber,
      location: location || undefined,
      paymentSource: activeSource,
      createdAt: Date.now(),
    };

    setMonths((prev) => {
      const b = buildTargetBudget(prev[mId]);
      const nextExpenses = [newExpense, ...b.expenses];
      const nextBreakdown = applyExpenseDeltaToBreakdown(
        b,
        getBudgetRemainingBalance({ ...b, expenses: nextExpenses }),
        activeSource,
        safeAmount
      );
      const nextItems =
        isFixedFullSettlement && normalizedItemId
          ? b.items.map((it) =>
              it.id === normalizedItemId
                ? { ...it, isPaid: true, paidAt: it.paidAt || effectiveDate }
                : it
            )
          : b.items;
      return {
        ...prev,
        [mId]: {
          ...b,
          items: nextItems,
          expenses: nextExpenses,
          soldeBreakdown: nextBreakdown,
        },
      };
    });

    if (
      (mId === todayBudgetId || effectiveDate === todayStr) &&
      activeMonthId !== mId &&
      !isExplicitFutureTarget
    ) {
      setActiveMonthId(mId);
    }

    const targetMonthLabel = getMonthLabel(targetYr, targetMo, lang);
    const targetMonthNameOnly =
      (TRANSLATIONS[lang]?.monthsList?.[targetMo - 1] || '').split(' ')[0] || targetMonthLabel;

    if (isFixedTarget && targetItem) {
      const isInvoice = /فاتورة|ماء|كهرباء|إنترنت|انترنت|ويفي|فايبر|هاتف|facture|eau|élec|wifi|internet/i.test(
        targetItem.name
      );
      const remainingFixedAfter = Math.max(
        0,
        Number((targetItem.allocatedAmount - (prevEnvelopeSpent + safeAmount)).toFixed(2))
      );
      const fixedBurstTitle = isFixedFullSettlement
        ? lang === 'ar'
          ? isInvoice
            ? `تم أداء ${targetItem.name} لشهر ${targetMonthNameOnly} كاملة`
            : `تم تأدية ${targetItem.name} لشهر ${targetMonthNameOnly} بالكامل`
          : `${targetItem.name} (${targetMonthNameOnly}) réglé en totalité`
        : lang === 'ar'
        ? `دفعة التزام ثابت · ${targetMonthNameOnly}`
        : `Acompte charge fixe · ${targetMonthNameOnly}`;

      const fixedToastMsg = isFixedFullSettlement
        ? lang === 'ar'
          ? `✅ ${fixedBurstTitle} (${formatMAD(safeAmount, lang)}) · مستثنى من السقف اليومي`
          : `✅ ${fixedBurstTitle} (${formatMAD(safeAmount, lang)}) · Hors plafond journalier`
        : lang === 'ar'
        ? `تم تسجيل دفعة من ${targetItem.name} لشهر ${targetMonthNameOnly} (${formatMAD(safeAmount, lang)}) · المتبقي: ${formatMAD(remainingFixedAfter, lang)}`
        : `Acompte ${targetItem.name} (${targetMonthNameOnly}) : ${formatMAD(safeAmount, lang)} · Reste : ${formatMAD(remainingFixedAfter, lang)}`;

      triggerValidationBurst(
        fixedBurstTitle,
        `${description} — ${formatMAD(safeAmount, lang)}`,
        willExceedMonth || willHitEnvelopeAlert ? 'amber' : 'emerald'
      );
      showFeedbackToast('success', fixedToastMsg);
    } else {
      triggerValidationBurst(
        lang === 'ar' ? `تم الخصم من ${targetMonthLabel}` : `Déduit de ${targetMonthLabel}`,
        `${description} — ${formatMAD(safeAmount, lang)}`,
        willExceedMonth || willHitEnvelopeAlert ? 'amber' : 'emerald'
      );

      showFeedbackToast(
        'success',
        lang === 'ar'
          ? `تم تسجيل المصروف (${formatMAD(safeAmount, lang)}) في ${targetMonthLabel} · أسبوع ${resolvedWeekNumber}`
          : `Dépense de ${formatMAD(safeAmount, lang)} enregistrée (${targetMonthLabel} · S${resolvedWeekNumber})`
      );
    }

    if (expenseTrackerAdvisorEnabled) {
      const targetSavingsRate = loadStored<number>(STORAGE_KEYS_NEW.targetSavingsRate, 20);
      const customDailyCap = loadStored<number>(STORAGE_KEYS_NEW.dailySoftCap, 0);
      const insight = analyzeExpenseBehavior({
        budgetBefore: currentB,
        newExpense,
        targetItem,
        alertThresholdPct: thresholdPct,
        targetSavingsRatePct: targetSavingsRate,
        customDailyCap,
        lang,
        lastPositiveShownAt: lastPositiveAdvisorAtRef.current,
      });

      if (insight && insight.shouldAppear) {
        if (insight.verdict === 'good') {
          lastPositiveAdvisorAtRef.current = insight.createdAt;
        }
        if (advisorDelayTimerRef.current !== null && typeof window !== 'undefined') {
          window.clearTimeout(advisorDelayTimerRef.current);
        }
        const dispatchAdvisor = () => {
          setActiveAdvisorInsight(insight);
          if (!(willExceedMonth || willHitEnvelopeAlert)) {
            playGuidanceCueSound(
              insight.verdict === 'good'
                ? 'positive'
                : insight.verdict === 'bad'
                ? 'urgent'
                : 'warning'
            );
          }
        };
        if (typeof window !== 'undefined') {
          advisorDelayTimerRef.current = window.setTimeout(() => {
            advisorDelayTimerRef.current = null;
            dispatchAdvisor();
          }, 340);
        } else {
          dispatchAdvisor();
        }
      }
    }
  };

  const handleExplicitSaveData = () => {
    try {
      localStorage.setItem(STORAGE_KEY_MONTHS, JSON.stringify(months));
      localStorage.setItem(STORAGE_KEY_POSTPONED, JSON.stringify(postponedItems));
      localStorage.setItem(STORAGE_KEY_ACTIVE, activeMonthId);
      localStorage.setItem(STORAGE_KEY_GOALS, JSON.stringify(goals));
      localStorage.setItem(STORAGE_KEY_CATEGORIES, JSON.stringify(categoriesMeta));
      localStorage.setItem(STORAGE_KEY_SCHEDULED, JSON.stringify(scheduledExpenses));
      localStorage.setItem(STORAGE_KEY_AUTO_FIXED, JSON.stringify(autoRecordFixedEnabled));
      localStorage.setItem(STORAGE_KEY_AUTO_BACKUP, JSON.stringify(autoBackupSettings));
      localStorage.setItem(STORAGE_KEY_RECONCILIATIONS, JSON.stringify(reconciliationLogs));
      localStorage.setItem(STORAGE_KEY_AUTO_ROLLOVER, JSON.stringify(autoRolloverSettings));
      localStorage.setItem(STORAGE_KEY_SHORTCUTS, JSON.stringify(customShortcuts));
      localStorage.setItem(STORAGE_KEY_DIST_MODE, distributionMode);
      localStorage.setItem(STORAGE_KEY_LANG, lang);
      localStorage.setItem(STORAGE_KEY_DARK, JSON.stringify(darkMode));
      localStorage.setItem(STORAGE_KEY_VIEW_MODE, viewMode);
      localStorage.setItem(STORAGE_KEY_LITE_MODE, JSON.stringify(viewMode === 'mobile'));
      saveStored(STORAGE_KEYS_NEW.themePreference, themePreference);
      saveStored(STORAGE_KEYS_NEW.autoPdfSettings, autoPdfSettings);
      saveStored(STORAGE_KEYS_NEW.paydaySettings, paydaySettings);
      saveStored(STORAGE_KEYS_NEW.visualPreferences, visualPrefs);
      saveStored(STORAGE_KEYS_NEW.expenseTrackerAdvisorEnabled, expenseTrackerAdvisorEnabled);
      saveStored(STORAGE_KEYS_NEW.autoRules, autoRules);
      saveSoundSettings(soundSettings);

      const withdrawalsList = loadStored<BankWithdrawalLog[]>(STORAGE_KEYS_NEW.bankWithdrawals, []);
      const totalOperationsCount =
        Object.values(months).reduce(
          (sum, m) =>
            sum +
            (m.expenses?.length || 0) +
            (m.extraTransfers?.length || 0) +
            (m.accountTransfers?.length || 0),
          0
        ) +
        (Array.isArray(withdrawalsList) ? withdrawalsList.length : 0) +
        reconciliationLogs.length;

      const nowTime = formatTimeLatin(new Date(), true);
      setSaveNotification({ time: nowTime, count: totalOperationsCount });

      // If Google Sheets continuous sync is active and linked, immediately flush latest data
      const sheetsCfg = loadGoogleSheetsConfig();
      if (sheetsCfg && sheetsCfg.autoSyncEnabled) {
        void runGoogleSheetsSyncRef.current?.({ force: true, showToast: true });
      }

      // If GitHub continuous sync is active and linked, immediately push latest data
      const githubCfg = loadGitHubConfig();
      if (githubCfg && githubCfg.autoSyncEnabled) {
        void runGitHubSyncRef.current?.({ force: true, showToast: true });
      }
    } catch (e) {
      console.error('Error saving data:', e);
    }
  };

  const handleAddGoal = (newGoal: FinancialGoal) => {
    setGoals((prev) => [newGoal, ...prev]);
  };

  const handleUpdateGoal = (updatedGoal: FinancialGoal) => {
    setGoals((prev) => prev.map((g) => (g.id === updatedGoal.id ? updatedGoal : g)));
  };

  const handleDeleteGoal = (goalId: string) => {
    setGoals((prev) => prev.filter((g) => g.id !== goalId));
  };

  // User Request: Transfer surplus & leftover into chosen goal with solde accounting
  const handleTransferToGoal = (
    goalId: string,
    amount: number,
    note: string,
    paymentSource: PaymentAccountSource = 'especes'
  ) => {
    const targetGoal = goals.find((g) => g.id === goalId);
    if (!targetGoal || amount <= 0) return;

    const activeSource: PaymentAccountSource =
      paymentSource === 'cih' || paymentSource === 'attijari' || paymentSource === 'especes'
        ? paymentSource
        : 'especes';
    const uidSuffix = () => Math.random().toString(36).slice(2, 6);

    // 1. Update Goal saved amount and contributions
    const contribution = {
      id: `c-${Date.now()}-${uidSuffix()}`,
      date: formatToDateStr(new Date()),
      amount,
      type: 'deposit' as const,
      note: note || (lang === 'ar' ? 'تحويل فائض الميزانية والشياطة' : 'Transfert du surplus'),
    };

    setGoals((prev) =>
      prev.map((g) => {
        if (g.id !== goalId) return g;
        const newCurrent = Number((g.currentAmount + amount).toFixed(2));
        return {
          ...g,
          currentAmount: newCurrent,
          isCompleted: g.targetAmount > 0 && newCurrent >= g.targetAmount,
          contributions: [contribution, ...(g.contributions || [])],
        };
      })
    );

    // 2. Account for it in the current financial cycle budget so Solde Restant decrements accordingly:
    const todayStr = formatToDateStr(new Date());
    const transferMonthId = resolveFinancialMonthIdForDate(months, todayStr, todayBudgetId || contextualMonthId);
    setMonths((prev) => {
      const b = prev[transferMonthId] || prev[contextualMonthId] || contextualBudget;
      let savingsItem = b.items.find(
        (it) => it.name.includes('ادخار') || it.name.includes('شياطة') || it.category === 'debts_savings'
      );

      let updatedItems = [...b.items];
      if (!savingsItem) {
        savingsItem = {
          id: `item-savings-fund-${Date.now()}-${uidSuffix()}`,
          name: lang === 'ar' ? 'صندوق الادخار والأهداف' : 'Épargne & Objectifs',
          category: 'debts_savings',
          allocatedAmount: amount,
          isPaid: true,
        };
        updatedItems.push(savingsItem);
      }

      const newExpense: DailyExpense = {
        id: `exp-transfer-${Date.now()}-${uidSuffix()}`,
        itemId: savingsItem.id,
        expenseNature: 'debts_savings',
        paymentSource: activeSource,
        amount,
        description: `${lang === 'ar' ? 'تحويل إلى' : 'Transfert vers'} ${targetGoal.title}${note ? ` (${note})` : ''}`,
        date: todayStr,
        time: new Date().toTimeString().slice(0, 5),
        weekNumber: resolveExpenseWeekNumber(todayStr, b),
        createdAt: Date.now(),
      };

      const nextExpenses = [newExpense, ...b.expenses];
      const nextBreakdown = applyExpenseDeltaToBreakdown(
        b,
        getBudgetRemainingBalance({ ...b, expenses: nextExpenses }),
        activeSource,
        amount
      );

      return {
        ...prev,
        [transferMonthId]: {
          ...b,
          items: updatedItems,
          expenses: nextExpenses,
          soldeBreakdown: nextBreakdown,
        },
      };
    });

    if (transferMonthId === todayBudgetId && activeMonthId !== todayBudgetId) {
      setActiveMonthId(todayBudgetId);
    }

    triggerValidationBurst(
      lang === 'ar' ? 'تم التحويل نحو الهدف' : 'Transfert vers objectif',
      `${targetGoal.title} (+${formatMAD(amount, lang)})`,
      'emerald'
    );
  };

  const handleSaveCustomWeeks = (
    customWeeks: CustomWeekConfig[],
    weeklyAllocation: number[],
    direction?: 'starts_on_payday' | 'ends_on_payday'
  ) => {
    const sanitizedAlloc = weeklyAllocation.map((n) =>
      typeof n === 'number' && Number.isFinite(n) ? Math.max(0, n) : 0
    );
    setMonths((prev) => {
      const b = prev[contextualMonthId] || contextualBudget;
      let updatedItems = [...b.items];
      const foodIdx = updatedItems.findIndex(
        (i) => i.isWeeklyFood || i.name.includes('التغذية') || i.name.toLowerCase().includes('alimentation')
      );
      if (foodIdx >= 0) {
        const total = Number(sanitizedAlloc.reduce((sum, n) => sum + n, 0).toFixed(2));
        const totalRes = getBudgetTotalResources(b);
        updatedItems[foodIdx] = {
          ...updatedItems[foodIdx],
          allocatedAmount: total,
          percentage:
            totalRes > 0
              ? Number(((total / totalRes) * 100).toFixed(2))
              : updatedItems[foodIdx].percentage,
          weeklyAllocation: sanitizedAlloc,
        };
      }
      const baseCustomWeeks =
        customWeeks && customWeeks.length === 4 ? customWeeks : b.customWeeks;
      const syncedCustomWeeks =
        baseCustomWeeks && baseCustomWeeks.length === 4
          ? baseCustomWeeks.map((cw, idx) => ({
              ...cw,
              allocatedAmount: sanitizedAlloc[idx] ?? cw.allocatedAmount,
            }))
          : undefined;
      return {
        ...prev,
        [contextualMonthId]: {
          ...b,
          items: updatedItems,
          customWeeks: syncedCustomWeeks,
          paydayCycleDirection: direction || b.paydayCycleDirection,
        },
      };
    });
  };

  const handleTransferBetweenEnvelopes = (
    sourceItemId: string,
    targetItemId: string,
    amount: number,
    reason: string
  ) => {
    if (!Number.isFinite(amount) || amount <= 0 || !sourceItemId || !targetItemId || sourceItemId === targetItemId) {
      return;
    }
    setMonths((prev) => {
      const b = prev[contextualMonthId] || contextualBudget;
      const sourceItem = b.items.find((it) => it.id === sourceItemId);
      const targetItem = b.items.find((it) => it.id === targetItemId);
      if (!sourceItem || !targetItem) return prev;

      const actualTransfer = Number(Math.min(Math.max(0, sourceItem.allocatedAmount), amount).toFixed(2));
      if (actualTransfer <= 0) return prev;

      const reasonTag = reason ? ` - ${reason}` : '';
      const totalRes = getBudgetTotalResources(b);
      const updatedItems = b.items.map((it) => {
        if (it.id === sourceItemId) {
          const nextAmt = Number(Math.max(0, it.allocatedAmount - actualTransfer).toFixed(2));
          const baseNotes = (it.notes || '').replace(/\s*\(آخر تحويل[^)]*\)$/, '').trim();
          const noteSuffix = `(آخر تحويل -${actualTransfer} د.م${reasonTag})`;
          return {
            ...it,
            allocatedAmount: nextAmt,
            percentage: totalRes > 0 ? Number(((nextAmt / totalRes) * 100).toFixed(2)) : it.percentage,
            ...(it.isWeeklyFood ? { weeklyAllocation: splitTotalEvenlyInto4(nextAmt) } : {}),
            notes: baseNotes ? `${baseNotes} ${noteSuffix}` : noteSuffix,
          };
        }
        if (it.id === targetItemId) {
          const nextAmt = Number((it.allocatedAmount + actualTransfer).toFixed(2));
          const baseNotes = (it.notes || '').replace(/\s*\(آخر تحويل[^)]*\)$/, '').trim();
          const noteSuffix = `(آخر تحويل +${actualTransfer} د.م${reasonTag})`;
          return {
            ...it,
            allocatedAmount: nextAmt,
            percentage: totalRes > 0 ? Number(((nextAmt / totalRes) * 100).toFixed(2)) : it.percentage,
            ...(it.isWeeklyFood ? { weeklyAllocation: splitTotalEvenlyInto4(nextAmt) } : {}),
            notes: baseNotes ? `${baseNotes} ${noteSuffix}` : noteSuffix,
          };
        }
        return it;
      });
      return {
        ...prev,
        [contextualMonthId]: {
          ...b,
          items: updatedItems,
        },
      };
    });
    const srcName = contextualBudget.items.find((it) => it.id === sourceItemId)?.name || '';
    const dstName = contextualBudget.items.find((it) => it.id === targetItemId)?.name || '';
    triggerValidationBurst(
      lang === 'ar' ? 'تم تعزيز الظرف' : 'Enveloppe renforcée',
      `${dstName} (+${formatMAD(amount, lang)})`,
      'sky'
    );
    showFeedbackToast(
      'success',
      lang === 'ar'
        ? `تم تحويل ${amount} د.م من «${srcName}» إلى «${dstName}» لتفادي العجز.`
        : `${amount} MAD transférés de « ${srcName} » vers « ${dstName} ».`
    );
  };

  const handleAdvanceWeeklyFoodBudget = (
    fromWeekNumber: number,
    toWeekNumber: number,
    amount: number
  ) => {
    if (
      !Number.isFinite(amount) ||
      amount <= 0 ||
      fromWeekNumber === toWeekNumber ||
      fromWeekNumber < 1 ||
      fromWeekNumber > 4 ||
      toWeekNumber < 1 ||
      toWeekNumber > 4
    ) {
      return;
    }

    const fromIdx = fromWeekNumber - 1;
    const toIdx = toWeekNumber - 1;

    // Pre-compute transferable amount from current state so feedback toast fires reliably in React 18/19
    const currentFoodItem = contextualBudget.items.find(
      (i) => i.isWeeklyFood || i.name.includes('التغذية') || i.name.toLowerCase().includes('alimentation')
    );
    if (!currentFoodItem) return;
    const previewSplit = splitTotalEvenlyInto4(currentFoodItem.allocatedAmount);
    const previewAlloc =
      currentFoodItem.weeklyAllocation && currentFoodItem.weeklyAllocation.length === 4
        ? currentFoodItem.weeklyAllocation.map((v, idx) =>
            typeof v === 'number' && Number.isFinite(v) ? Math.max(0, v) : previewSplit[idx]
          )
        : previewSplit;
    const movedAmount = Number(Math.min(previewAlloc[fromIdx] || 0, amount).toFixed(2));
    if (movedAmount <= 0) return;

    setMonths((prev) => {
      const b = prev[contextualMonthId] || contextualBudget;
      const foodIdx = b.items.findIndex(
        (i) => i.isWeeklyFood || i.name.includes('التغذية') || i.name.toLowerCase().includes('alimentation')
      );
      if (foodIdx < 0) return prev;

      const foodItem = b.items[foodIdx];
      const baseSplit = splitTotalEvenlyInto4(foodItem.allocatedAmount);
      const currentAlloc =
        foodItem.weeklyAllocation && foodItem.weeklyAllocation.length === 4
          ? foodItem.weeklyAllocation.map((v, idx) =>
              typeof v === 'number' && Number.isFinite(v) ? Math.max(0, v) : baseSplit[idx]
            )
          : baseSplit;

      const transferable = Number(Math.min(currentAlloc[fromIdx] || 0, amount).toFixed(2));
      if (transferable <= 0) return prev;

      const nextAlloc = [...currentAlloc];
      nextAlloc[fromIdx] = Number(Math.max(0, nextAlloc[fromIdx] - transferable).toFixed(2));
      nextAlloc[toIdx] = Number((nextAlloc[toIdx] + transferable).toFixed(2));

      const updatedItems = [...b.items];
      updatedItems[foodIdx] = {
        ...foodItem,
        weeklyAllocation: nextAlloc,
      };

      const syncedCustomWeeks =
        b.customWeeks && b.customWeeks.length === 4
          ? b.customWeeks.map((cw, idx) => ({
              ...cw,
              allocatedAmount: nextAlloc[idx] ?? cw.allocatedAmount,
            }))
          : b.customWeeks;

      return {
        ...prev,
        [contextualMonthId]: {
          ...b,
          items: updatedItems,
          customWeeks: syncedCustomWeeks,
        },
      };
    });

    showFeedbackToast(
      'success',
      lang === 'ar'
        ? `تم تقديم ${movedAmount} د.م من الأسبوع ${fromWeekNumber} إلى الأسبوع ${toWeekNumber} لتفادي العجز.`
        : `${movedAmount} MAD avancés de la semaine ${fromWeekNumber} à la semaine ${toWeekNumber}.`
    );
  };

  const handleApplyEmergencyRebalance = (
    emergencyAmount: number,
    emergencyReason: string,
    absorbedByBuffer: number,
    cutFromLuxuries: number
  ) => {
    if (!Number.isFinite(emergencyAmount) || emergencyAmount <= 0) return;
    setMonths((prev) => {
      const b = prev[contextualMonthId] || contextualBudget;
      let updatedItems = [...b.items];

      if (absorbedByBuffer > 0) {
        const bufferIdx = updatedItems.findIndex(
          (i) => i.name.includes('شياطة') || i.name.includes('ادخار') || i.name.toLowerCase().includes('épargne')
        );
        if (bufferIdx >= 0) {
          updatedItems[bufferIdx] = {
            ...updatedItems[bufferIdx],
            allocatedAmount: Number(Math.max(0, updatedItems[bufferIdx].allocatedAmount - absorbedByBuffer).toFixed(2)),
          };
        }
      }

      if (cutFromLuxuries > 0) {
        let remainingToCut = cutFromLuxuries;
        updatedItems = updatedItems.map((item) => {
          if (remainingToCut <= 0) return item;
          if (item.category === 'occasions_luxuries' || item.name.includes('ملابس') || item.name.includes('خروج')) {
            const cut = Math.min(item.allocatedAmount, remainingToCut);
            remainingToCut -= cut;
            return {
              ...item,
              allocatedAmount: Number((item.allocatedAmount - cut).toFixed(2)),
            };
          }
          return item;
        });
      }

      const emergencyDate = formatToDateStr(new Date());
      const newExpense: DailyExpense = {
        id: `emergency-exp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        itemId: '',
        expenseNature: 'divers',
        customNatureLabel: lang === 'ar' ? 'طوارئ' : 'Urgence',
        amount: emergencyAmount,
        description: `🚨 ${emergencyReason} (${lang === 'ar' ? 'وضعية الطوارئ' : 'Urgence'})`,
        date: emergencyDate,
        time: new Date().toTimeString().slice(0, 5),
        weekNumber: resolveExpenseWeekNumber(emergencyDate, b),
        paymentSource: 'especes',
        createdAt: Date.now(),
      };

      const nextExpenses = [newExpense, ...b.expenses];
      const nextBreakdown = applyExpenseDeltaToBreakdown(
        b,
        getBudgetRemainingBalance({ ...b, expenses: nextExpenses }),
        'especes',
        emergencyAmount
      );

      return {
        ...prev,
        [contextualMonthId]: {
          ...b,
          items: updatedItems,
          expenses: nextExpenses,
          soldeBreakdown: nextBreakdown,
        },
      };
    });
  };

  // Scheduled Expenses Handlers
  const handleAddScheduledExpense = (newExp: ScheduledExpense) => {
    setScheduledExpenses((prev) => [newExp, ...prev]);
  };

  const handleDeleteScheduledExpense = (id: string) => {
    setScheduledExpenses((prev) => prev.filter((it) => it.id !== id));
  };

  const handleLogScheduledExpense = (item: ScheduledExpense) => {
    // 1. Mark as logged
    setScheduledExpenses((prev) =>
      prev.map((it) => (it.id === item.id ? { ...it, isLogged: true } : it))
    );
    // 2. Add as daily expense targeting today's active financial period
    const targetItemId = item.itemId || '';
    const todayStr = formatToDateStr(new Date());
    const resolvedScheduledMonthId = resolveFinancialMonthIdForDate(
      months,
      todayStr,
      todayBudgetId || contextualMonthId
    );
    handleAddExpense(
      targetItemId,
      item.amount,
      item.title,
      todayStr,
      undefined,
      item.dueTime,
      undefined,
      resolvedScheduledMonthId
    );
    // 3. Explicitly mark the budget item as paid (do NOT toggle off if already paid)
    if (item.itemId) {
      setMonths((prev) => {
        const b = prev[resolvedScheduledMonthId] || prev[contextualMonthId];
        if (!b) return prev;
        const mKey = b.id || resolvedScheduledMonthId;
        return {
          ...prev,
          [mKey]: {
            ...b,
            items: b.items.map((it) =>
              it.id === item.itemId
                ? { ...it, isPaid: true, paidAt: it.paidAt || todayStr }
                : it
            ),
          },
        };
      });
    }
  };

  // Batch record fixed charges
  const handleBatchRecordFixed = (itemIds: string[], targetDate?: string) => {
    const recDate = targetDate || formatToDateStr(new Date());
    const targetB = months[contextualMonthId] || contextualBudget;
    const paidItems = targetB.items.filter(
      (it) => itemIds.includes(it.id) && !it.isPaid && it.allocatedAmount > 0
    );
    if (paidItems.length === 0) return;

    const batchMonthNameOnly =
      (TRANSLATIONS[lang]?.monthsList?.[targetB.month - 1] || '').split(' ')[0] ||
      getMonthLabel(targetB.year, targetB.month, lang);
    const batchTotal = paidItems.reduce((s, it) => s + it.allocatedAmount, 0);

    setMonths((prev) => {
      const b = prev[contextualMonthId] || contextualBudget;
      const newExpenses: DailyExpense[] = [];
      let totalAmt = 0;
      const updatedItems = b.items.map((it, idx) => {
        if (!itemIds.includes(it.id) || it.isPaid || it.allocatedAmount <= 0) return it;
        totalAmt += it.allocatedAmount;
        newExpenses.push({
          id: `exp-auto-fixed-${it.id}-${Date.now()}-${idx}`,
          itemId: it.id,
          expenseNature: suggestNatureForEnvelope(it),
          amount: it.allocatedAmount,
          description:
            lang === 'ar'
              ? `أداء ${it.name} لشهر ${batchMonthNameOnly}`
              : `Paiement ${it.name} (${batchMonthNameOnly})`,
          date: recDate,
          time: '09:00',
          weekNumber: resolveExpenseWeekNumber(recDate, b),
          paymentSource: 'especes',
          createdAt: Date.now(),
        });
        return {
          ...it,
          isPaid: true,
          paidAt: recDate,
        };
      });

      if (newExpenses.length === 0) return prev;

      const nextExpenses = [...newExpenses, ...b.expenses];
      const nextBreakdown = applyExpenseDeltaToBreakdown(
        b,
        getBudgetRemainingBalance({ ...b, expenses: nextExpenses }),
        'especes',
        totalAmt
      );

      return {
        ...prev,
        [contextualMonthId]: {
          ...b,
          items: updatedItems,
          expenses: nextExpenses,
          soldeBreakdown: nextBreakdown,
        },
      };
    });

    const namesSummary = paidItems.map((it) => it.name).join(lang === 'ar' ? '، ' : ', ');
    playSuccessSound();
    triggerValidationBurst(
      lang === 'ar'
        ? `تم تأدية التزامات شهر ${batchMonthNameOnly} بالكامل`
        : `Charges fixes de ${batchMonthNameOnly} réglées`,
      `${namesSummary} — ${formatMAD(batchTotal, lang)}`,
      'emerald'
    );
    showFeedbackToast(
      'success',
      lang === 'ar'
        ? `✅ تم تأدية ${namesSummary} لشهر ${batchMonthNameOnly} بالكامل (${formatMAD(batchTotal, lang)})`
        : `✅ ${namesSummary} (${batchMonthNameOnly}) réglés en totalité (${formatMAD(batchTotal, lang)})`
    );
  };

  // User Request: ضبط وتحديث آجال المصاريف القارة والتسجيل التلقائي في الأشهر المقبلة
  const handleUpdateFixedItemEcheance = (
    itemId: string,
    dueDay: number,
    autoRecordOnDue: boolean,
    replicateNextMonths: boolean
  ) => {
    setMonths((prev) => {
      const newMonths = { ...prev };
      const b = newMonths[contextualMonthId] || contextualBudget;
      const targetItem = b.items.find((it) => it.id === itemId);
      const updatedItems = b.items.map((it) =>
        it.id === itemId ? { ...it, dueDay, autoRecordOnDue, replicateNextMonths } : it
      );
      newMonths[contextualMonthId] = { ...b, items: updatedItems };

      // User Request: هذا أجل شهري دوري يؤدى في نفس اليوم من كل شهر (1 أكتوبر، 1 نونبر، 1 دجنبر...)
      if (targetItem) {
        Object.keys(newMonths).forEach((mId) => {
          if (mId !== contextualMonthId) {
            const mb = newMonths[mId];
            const mItems = mb.items.map((it) =>
              it.name === targetItem.name
                ? { ...it, dueDay, autoRecordOnDue, replicateNextMonths: true }
                : it
            );
            newMonths[mId] = { ...mb, items: mItems };
          }
        });
      }
      return newMonths;
    });
  };

  // Auto-record fixed expenses effect when enabled
  useEffect(() => {
    if (!autoRecordFixedEnabled) return;
    const todayStr = formatToDateStr(new Date());
    const b = contextualBudget;
    const maxDayInBudgetMonth = new Date(b.year, b.month, 0).getDate();

    const spentByItem: Record<string, number> = {};
    b.expenses.forEach((e) => {
      if (e.itemId) {
        spentByItem[e.itemId] = (spentByItem[e.itemId] || 0) + e.amount;
      }
    });

    const toAutoRecord = b.items.filter((it) => {
      if (it.isPaid || it.allocatedAmount <= 0) return false;
      if ((spentByItem[it.id] || 0) >= it.allocatedAmount * 0.9) return false;
      const isDueFixed = it.expenseType === 'fixed' || Boolean(it.dueDay);
      if (!isDueFixed) return false;
      const dueDay = Math.min(Math.max(1, it.dueDay || 1), maxDayInBudgetMonth);
      const dueDateStr = `${b.year}-${String(b.month).padStart(2, '0')}-${String(dueDay).padStart(2, '0')}`;
      return dueDateStr <= todayStr;
    });

    if (toAutoRecord.length > 0) {
      handleBatchRecordFixed(toAutoRecord.map((it) => it.id), todayStr);
    }
  }, [autoRecordFixedEnabled, contextualMonthId]);

  const handleApplySmartPaydayDistribution = (updatedItems: BudgetItem[]) => {
    setMonths((prev) => {
      const b = prev[contextualMonthId] || contextualBudget;
      return {
        ...prev,
        [contextualMonthId]: {
          ...b,
          items: updatedItems,
        },
      };
    });
  };

  const handleDeleteExpense = (expenseId: string) => {
    const ownerBudget =
      (months[contextualMonthId]?.expenses || []).some((e) => e.id === expenseId)
        ? months[contextualMonthId]
        : (months[activeMonthId]?.expenses || []).some((e) => e.id === expenseId)
        ? months[activeMonthId]
        : Object.values(months).find((m) => (m.expenses || []).some((e) => e.id === expenseId)) ||
          months[contextualMonthId] ||
          contextualBudget;
    const ownerMonthId = ownerBudget.id || contextualMonthId;
    const deletedExp = ownerBudget.expenses.find((e) => e.id === expenseId);
    if (!deletedExp) return;
    playDeleteSound();
    setLastDeletedExpense({ monthId: ownerMonthId, expense: deletedExp });
    setMonths((prev) => {
      const b = prev[ownerMonthId] || ownerBudget;
      const targetExp = b.expenses.find((e) => e.id === expenseId);
      if (!targetExp) return prev;
      const nextExpenses = b.expenses.filter((e) => e.id !== expenseId);
      const nextBreakdown = applyExpenseDeltaToBreakdown(
        b,
        getBudgetRemainingBalance({ ...b, expenses: nextExpenses }),
        targetExp.paymentSource,
        -targetExp.amount
      );
      return {
        ...prev,
        [ownerMonthId]: {
          ...b,
          expenses: nextExpenses,
          soldeBreakdown: nextBreakdown,
        },
      };
    });
    if (ownerMonthId === todayBudgetId && activeMonthId !== todayBudgetId) {
      setActiveMonthId(todayBudgetId);
    }
    showFeedbackToast(
      'success',
      lang === 'ar'
        ? `تم حذف "${deletedExp.description}" (${formatMAD(deletedExp.amount, lang)})`
        : `Supprimé : "${deletedExp.description}" (${formatMAD(deletedExp.amount, lang)})`,
      true
    );
  };

  const handleUndoDeleteExpense = () => {
    if (!lastDeletedExpense) return;
    const { monthId, expense } = lastDeletedExpense;
    playSuccessSound();
    setMonths((prev) => {
      const b = prev[monthId];
      if (!b) return prev;
      if (b.expenses.some((e) => e.id === expense.id)) return prev;
      const nextExpenses = [expense, ...b.expenses].sort((a, bItem) => (bItem.createdAt || 0) - (a.createdAt || 0));
      const nextBreakdown = applyExpenseDeltaToBreakdown(
        b,
        getBudgetRemainingBalance({ ...b, expenses: nextExpenses }),
        expense.paymentSource,
        expense.amount
      );
      return {
        ...prev,
        [monthId]: {
          ...b,
          expenses: nextExpenses,
          soldeBreakdown: nextBreakdown,
        },
      };
    });
    setLastDeletedExpense(null);
    setFeedbackToast(null);
  };

  const handleEditExpense = (expenseId: string, updatedData: Partial<DailyExpense>) => {
    const ownerBudget =
      (months[contextualMonthId]?.expenses || []).some((e) => e.id === expenseId)
        ? months[contextualMonthId]
        : (months[activeMonthId]?.expenses || []).some((e) => e.id === expenseId)
        ? months[activeMonthId]
        : Object.values(months).find((m) => (m.expenses || []).some((e) => e.id === expenseId)) ||
          months[contextualMonthId] ||
          contextualBudget;
    const ownerMonthId = ownerBudget.id || contextualMonthId;
    const oldCheck = ownerBudget.expenses.find((e) => e.id === expenseId);
    if (!oldCheck) return;
    if (updatedData.amount !== undefined) {
      const nextAmtVal = Number(updatedData.amount);
      if (!Number.isFinite(nextAmtVal) || (!oldCheck.isAdjustment && nextAmtVal <= 0)) {
        return;
      }
    }
    const nextDate = updatedData.date || oldCheck.date;
    const movedTargetMonthId =
      updatedData.date && !isDateInBudgetCycle(nextDate, ownerBudget)
        ? resolveFinancialMonthIdForDate(months, nextDate, ownerMonthId)
        : ownerMonthId;

    playSuccessSound();
    setMonths((prev) => {
      const b = prev[ownerMonthId] || ownerBudget;
      const oldExp = b.expenses.find((e) => e.id === expenseId);
      if (!oldExp) return prev;

      if (movedTargetMonthId !== ownerMonthId) {
        // Remove from old financial month and refund its balance breakdown
        const oldRemainingExpenses = b.expenses.filter((e) => e.id !== expenseId);
        const oldNextBreakdown = applyExpenseDeltaToBreakdown(
          b,
          getBudgetRemainingBalance({ ...b, expenses: oldRemainingExpenses }),
          oldExp.paymentSource,
          -oldExp.amount
        );

        const { year: dstYr, month: dstMo } = parseMonthId(movedTargetMonthId);
        const dstBase =
          prev[movedTargetMonthId] ||
          createBlankMonth(
            dstYr,
            dstMo,
            b.items.map((it) => ({ ...it, isPaid: false, paidAt: undefined }))
          );
        const nextAmt = updatedData.amount !== undefined ? Number(updatedData.amount) : oldExp.amount;
        const nextSrc = updatedData.paymentSource || oldExp.paymentSource || 'especes';
        const nextDesc = updatedData.description ?? oldExp.description;
        const nextNature = updatedData.expenseNature || oldExp.expenseNature || 'essentials';
        const matchedDstItemId = findMatchingEnvelopeItemId(
          updatedData.itemId !== undefined ? updatedData.itemId : oldExp.itemId,
          b.items,
          dstBase.items,
          nextDesc,
          nextNature
        );
        const movedExp: DailyExpense = {
          ...oldExp,
          ...updatedData,
          itemId: matchedDstItemId,
          date: nextDate,
          weekNumber:
            updatedData.weekNumber || resolveExpenseWeekNumber(nextDate, dstBase),
        };
        const dstNextExpenses = [movedExp, ...dstBase.expenses];
        const dstNextBreakdown = applyExpenseDeltaToBreakdown(
          dstBase,
          getBudgetRemainingBalance({ ...dstBase, expenses: dstNextExpenses }),
          nextSrc,
          nextAmt
        );

        return {
          ...prev,
          [ownerMonthId]: {
            ...b,
            expenses: oldRemainingExpenses,
            soldeBreakdown: oldNextBreakdown,
          },
          [movedTargetMonthId]: {
            ...dstBase,
            expenses: dstNextExpenses,
            soldeBreakdown: dstNextBreakdown,
          },
        };
      }

      const nextExpenses = b.expenses.map((e) => {
        if (e.id !== expenseId) return e;
        const resolvedWeek =
          updatedData.weekNumber ||
          resolveExpenseWeekNumber(nextDate, b);
        return { ...e, ...updatedData, weekNumber: resolvedWeek };
      });

      const oldSolde = getBudgetRemainingBalance(b);
      const afterUndoSolde = oldSolde + oldExp.amount;
      const afterUndoBreakdown = applyExpenseDeltaToBreakdown(
        b,
        afterUndoSolde,
        oldExp.paymentSource,
        -oldExp.amount
      );
      const nextAmt = updatedData.amount !== undefined ? Number(updatedData.amount) : oldExp.amount;
      const nextSrc = updatedData.paymentSource || oldExp.paymentSource || 'especes';
      const nextBreakdown = applyExpenseDeltaToBreakdown(
        { ...b, soldeBreakdown: afterUndoBreakdown },
        afterUndoSolde - nextAmt,
        nextSrc,
        nextAmt
      );

      return {
        ...prev,
        [ownerMonthId]: {
          ...b,
          expenses: nextExpenses,
          soldeBreakdown: nextBreakdown,
        },
      };
    });

    if (movedTargetMonthId === todayBudgetId && activeMonthId !== todayBudgetId) {
      setActiveMonthId(todayBudgetId);
    }

    triggerValidationBurst(
      lang === 'ar' ? 'تم تحديث المصروف' : 'Dépense modifiée',
      updatedData.description || oldCheck.description,
      'sky'
    );
  };

  const handleAddShortcut = (newSc: Omit<QuickExpenseShortcut, 'id'>) => {
    const sc: QuickExpenseShortcut = {
      ...newSc,
      id: `sc-custom-${Date.now()}`,
    };
    setCustomShortcuts((prev) => [...prev, sc]);
  };

  const handleDeleteShortcut = (id: string) => {
    setCustomShortcuts((prev) => prev.filter((s) => s.id !== id));
  };

  // User Request: Auto-detect repetitive expenses and generate smart quick shortcuts
  const allShortcuts = useMemo(() => {
    const descFrequency: Record<string, { count: number; amounts: number[]; itemIds: string[] }> = {};

    currentBudget.expenses.forEach((e) => {
      const cleanDesc = e.description?.trim();
      if (!cleanDesc || cleanDesc.length < 2 || e.isAdjustment) return;
      const key = cleanDesc.toLowerCase();
      if (!descFrequency[key]) {
        descFrequency[key] = { count: 0, amounts: [], itemIds: [] };
      }
      descFrequency[key].count += 1;
      descFrequency[key].amounts.push(e.amount);
      if (e.itemId) descFrequency[key].itemIds.push(e.itemId);
    });

    const customLabels = new Set(customShortcuts.map((s) => s.label.trim().toLowerCase()));
    const autoDetected: QuickExpenseShortcut[] = [];

    Object.entries(descFrequency).forEach(([key, stats]) => {
      if (stats.count >= 2 && !customLabels.has(key)) {
        const avgAmount = Math.round(stats.amounts.reduce((sum, a) => sum + a, 0) / stats.amounts.length);
        const itemCounts: Record<string, number> = {};
        stats.itemIds.forEach((id) => {
          itemCounts[id] = (itemCounts[id] || 0) + 1;
        });
        const mostCommonItem = Object.entries(itemCounts).sort((a, b) => b[1] - a[1])[0]?.[0];

        const originalExpense = currentBudget.expenses.find((e) => e.description?.trim().toLowerCase() === key);
        const label = originalExpense?.description?.trim() || key;

        autoDetected.push({
          id: `auto-sc-${key}`,
          label,
          amount: avgAmount || 20,
          itemId: mostCommonItem,
          isAutoDetected: true,
          frequencyCount: stats.count,
        });
      }
    });

    autoDetected.sort((a, b) => (b.frequencyCount || 0) - (a.frequencyCount || 0));

    return [...customShortcuts, ...autoDetected.slice(0, 4)];
  }, [currentBudget.expenses, customShortcuts]);

  const handleSaveSoldeBreakdown = (breakdown: SoldeBreakdown) => {
    setMonths((prev) => {
      const b = prev[contextualMonthId] || contextualBudget;
      return {
        ...prev,
        [contextualMonthId]: {
          ...b,
          soldeBreakdown: breakdown,
        },
      };
    });
    if (contextualMonthId === todayBudgetId && activeMonthId !== todayBudgetId) {
      setActiveMonthId(todayBudgetId);
    }
    triggerValidationBurst(
      lang === 'ar' ? 'تم تحديث أرصدة الحسابات' : 'Soldes mis à jour',
      lang === 'ar' ? 'الكاش و CIH و التجاري' : 'Espèces, CIH & Attijari',
      'sky'
    );
  };

  const handleBankWithdrawalToEnvelope = (input: BankWithdrawalInput) => {
    const targetB = months[contextualMonthId] || contextualBudget;
    const res = executeBankWithdrawalToCashAndEnvelope(targetB, input);
    if (!res) return;

    setMonths((prev) => ({
      ...prev,
      [contextualMonthId]: res.nextBudget,
    }));
    if (contextualMonthId === todayBudgetId && activeMonthId !== todayBudgetId) {
      setActiveMonthId(todayBudgetId);
    }

    const channel = input.channel || 'atm_gab';
    const logEntry: BankWithdrawalLog = {
      id: `wd-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      monthId: contextualMonthId,
      fromBank: input.fromBank,
      amount: res.safeAmount,
      mode: res.mode,
      channel,
      targetItemId: res.mode === 'to_envelope' ? input.targetItemId : undefined,
      targetItemName: res.targetItemName,
      boostAllocation: Boolean(res.mode === 'to_envelope' && input.boostAllocation),
      date: res.dateLabel,
      time: res.timeLabel,
      note: input.note?.trim() || undefined,
      createdAt: Date.now(),
    };
    const prevLogs = loadStored<BankWithdrawalLog[]>(STORAGE_KEYS_NEW.bankWithdrawals, []);
    saveStored(STORAGE_KEYS_NEW.bankWithdrawals, [
      logEntry,
      ...(Array.isArray(prevLogs) ? prevLogs : []),
    ]);
    try {
      window.dispatchEvent(new CustomEvent(BANK_WITHDRAWALS_EVENT));
    } catch {}

    const bankLabel = input.fromBank === 'cih' ? 'CIH Bank' : 'Attijari';
    const channelLabel =
      lang === 'ar' ? BANK_WITHDRAWAL_CHANNEL_META[channel].ar : BANK_WITHDRAWAL_CHANNEL_META[channel].fr;

    playSuccessSound();
    if (res.mode === 'to_envelope' && res.targetItemName) {
      triggerValidationBurst(
        lang === 'ar' ? 'تم سحب السيولة وتوجيهها للظرف' : 'Retrait dirigé vers enveloppe',
        `${formatMAD(res.safeAmount, lang)} ← ${res.targetItemName}`,
        'emerald'
      );
      showFeedbackToast(
        'success',
        lang === 'ar'
          ? `تم سحب ${formatMAD(res.safeAmount, lang)} من ${bankLabel} (${channelLabel}) وتوجيهها لظرف «${res.targetItemName}»`
          : `${formatMAD(res.safeAmount, lang)} retirés de ${bankLabel} (${channelLabel}) vers « ${res.targetItemName} »`
      );
    } else {
      triggerValidationBurst(
        lang === 'ar' ? 'تم تسجيل السحب البنكي' : 'Retrait bancaire enregistré',
        `${formatMAD(res.safeAmount, lang)} · ${bankLabel} → ${lang === 'ar' ? 'الكاش' : 'Espèces'}`,
        'sky'
      );
      showFeedbackToast(
        'success',
        lang === 'ar'
          ? `تم سحب ${formatMAD(res.safeAmount, lang)} من ${bankLabel} (${channelLabel}) نحو السيولة النقدية`
          : `Retrait de ${formatMAD(res.safeAmount, lang)} depuis ${bankLabel} (${channelLabel}) vers Espèces`
      );
    }
  };

  const handleDeleteBankWithdrawal = (logId: string) => {
    const prevLogs = loadStored<BankWithdrawalLog[]>(STORAGE_KEYS_NEW.bankWithdrawals, []);
    const list = Array.isArray(prevLogs) ? prevLogs : [];
    const targetLog = list.find((l) => l.id === logId);
    if (!targetLog) return;

    const nextLogs = list.filter((l) => l.id !== logId);
    saveStored(STORAGE_KEYS_NEW.bankWithdrawals, nextLogs);
    try {
      window.dispatchEvent(new CustomEvent(BANK_WITHDRAWALS_EVENT));
    } catch {}

    setMonths((prev) => {
      const targetB = prev[targetLog.monthId];
      if (!targetB) return prev;
      return {
        ...prev,
        [targetLog.monthId]: reverseBankWithdrawalOnBudget(targetB, targetLog),
      };
    });

    playDeleteSound();
    showFeedbackToast(
      'success',
      lang === 'ar'
        ? `تم حذف السحب (${formatMAD(targetLog.amount, lang)}) وإرجاع الرصيد إلى ${targetLog.fromBank === 'cih' ? 'CIH' : 'التجاري'}`
        : `Retrait supprimé (${formatMAD(targetLog.amount, lang)}) et solde restauré`
    );
  };

  const handleAccountFundingTransfer = (input: AccountFundingInput) => {
    const targetB = months[contextualMonthId] || contextualBudget;
    const res = executeAccountFundingTransfer(targetB, input);
    if (!res) return;

    setMonths((prev) => ({
      ...prev,
      [contextualMonthId]: res.nextBudget,
    }));
    if (contextualMonthId === todayBudgetId && activeMonthId !== todayBudgetId) {
      setActiveMonthId(todayBudgetId);
    }

    const accountLabel = getPaymentSourceLabel(res.transfer.targetAccount, lang, true);
    const catMeta = EXTERNAL_TRANSFER_CATEGORY_META[res.transfer.category];
    playSuccessSound();
    triggerValidationBurst(
      lang === 'ar' ? 'تمت تغذية الحساب بتحويل خارجي' : 'Compte alimenté (hors salaire)',
      `+${formatMAD(res.transfer.amount, lang)} ← ${accountLabel}`,
      'emerald'
    );
    showFeedbackToast(
      'success',
      lang === 'ar'
        ? `تمت إضافة +${formatMAD(res.transfer.amount, lang)} إلى ${accountLabel} (${res.transfer.sourceLabel || catMeta.ar})${res.boostedItemName ? ` وتعزيز ظرف «${res.boostedItemName}»` : ''}`
        : `+${formatMAD(res.transfer.amount, lang)} crédités sur ${accountLabel} (${res.transfer.sourceLabel || catMeta.fr})${res.boostedItemName ? ` + enveloppe « ${res.boostedItemName} »` : ''}`
    );
  };

  const handleDeleteAccountFundingTransfer = (transferId: string) => {
    const targetB = months[contextualMonthId] || contextualBudget;
    const res = reverseAccountFundingTransfer(targetB, transferId);
    if (!res) return;

    setMonths((prev) => {
      const latest = prev[contextualMonthId] || targetB;
      const reversed = reverseAccountFundingTransfer(latest, transferId);
      if (!reversed) return prev;
      return {
        ...prev,
        [contextualMonthId]: reversed.nextBudget,
      };
    });

    playDeleteSound();
    showFeedbackToast(
      'success',
      lang === 'ar'
        ? `تم حذف التحويل الخارجي (${formatMAD(res.removedTransfer.amount, lang)}) وتحيين رصيد الحساب`
        : `Virement hors salaire supprimé (${formatMAD(res.removedTransfer.amount, lang)})`
    );
  };

  const handleRecordAccountTransfer = (log: AccountTransferLog, updatedBreakdown: SoldeBreakdown) => {
    setMonths((prev) => {
      const b = prev[contextualMonthId] || contextualBudget;
      return {
        ...prev,
        [contextualMonthId]: {
          ...b,
          soldeBreakdown: updatedBreakdown,
          accountTransfers: [log, ...(b.accountTransfers || [])],
        },
      };
    });
    if (contextualMonthId === todayBudgetId && activeMonthId !== todayBudgetId) {
      setActiveMonthId(todayBudgetId);
    }
    const fromLabel = getPaymentSourceLabel(log.fromAccount, lang, true);
    const toLabel = getPaymentSourceLabel(log.toAccount, lang, true);
    playSuccessSound();
    triggerValidationBurst(
      lang === 'ar' ? 'تم تسجيل التحويل بين الحسابات' : 'Virement interne enregistré',
      `${formatMAD(log.amount, lang)} · ${fromLabel} → ${toLabel}`,
      'sky'
    );
  };

  const handleDeleteAccountTransfer = (transferId: string) => {
    const targetB = months[contextualMonthId] || contextualBudget;
    const targetLog = (targetB.accountTransfers || []).find((t) => t.id === transferId);
    if (!targetLog) return;

    setMonths((prev) => {
      const b = prev[contextualMonthId] || targetB;
      const existingLog = (b.accountTransfers || []).find((t) => t.id === transferId);
      if (!existingLog) return prev;
      const currentBd = getSoldeBreakdown(b, getBudgetRemainingBalance(b));
      const reversedBd = transferBetweenAccounts(
        currentBd,
        existingLog.toAccount,
        existingLog.fromAccount,
        existingLog.amount
      );
      return {
        ...prev,
        [contextualMonthId]: {
          ...b,
          soldeBreakdown: reversedBd,
          accountTransfers: (b.accountTransfers || []).filter((t) => t.id !== transferId),
        },
      };
    });

    playDeleteSound();
    showFeedbackToast(
      'success',
      lang === 'ar'
        ? `تم التراجع عن التحويل الداخلي (${formatMAD(targetLog.amount, lang)}) وإرجاع الأرصدة`
        : `Virement interne annulé (${formatMAD(targetLog.amount, lang)}) et soldes restaurés`
    );
  };

  const handleSaveSalary = (newSalary: number) => {
    const safeSalary = Number(Number(newSalary).toFixed(2));
    if (!Number.isFinite(safeSalary) || safeSalary <= 0) return;

    setMonths((prev) => {
      const b = prev[contextualMonthId] || contextualBudget;
      const totalSpent = calculateTotalSpent(b.expenses);
      const nextBreakdown = applySalaryChangeToBreakdown(b, b.salary, safeSalary, totalSpent);
      return {
        ...prev,
        [contextualMonthId]: {
          ...b,
          salary: safeSalary,
          soldeBreakdown: nextBreakdown,
        },
      };
    });

    if (contextualMonthId === todayBudgetId && activeMonthId !== todayBudgetId) {
      setActiveMonthId(todayBudgetId);
    }

    playSuccessSound();
    triggerValidationBurst(
      lang === 'ar' ? 'تم تحديث الأجرة والرصيد المتاح' : 'Salaire et solde mis à jour',
      formatMAD(safeSalary, lang),
      'emerald'
    );
    showFeedbackToast(
      'success',
      lang === 'ar'
        ? `تم تحديث الأجرة (${formatMAD(safeSalary, lang)}) وتحيين جميع الأرصدة بنجاح`
        : `Salaire mis à jour (${formatMAD(safeSalary, lang)})`
    );
  };

  const handleDuplicateMonth = (fromMonthId: string, toYear: number, toMonth: number) => {
    const sourceBudget = months[fromMonthId] || currentBudget;
    const targetMonthId = getMonthId(toYear, toMonth);

    const clonedItems: BudgetItem[] = sourceBudget.items.map((it) => ({
      ...it,
      id: `${targetMonthId}-${it.id.replace(/^[0-9]{4}-[0-9]{2}-/, '')}`,
      isPaid: false,
    }));

    const newBudget: MonthBudget = {
      id: targetMonthId,
      year: toYear,
      month: toMonth,
      salary: sourceBudget.salary,
      items: clonedItems,
      expenses: [],
      notes: `${t.duplicateBudget} ${getMonthLabel(sourceBudget.year, sourceBudget.month, lang)}`,
    };
    newBudget.soldeBreakdown = getSoldeBreakdown(
      { ...newBudget, soldeBreakdown: sourceBudget.soldeBreakdown },
      newBudget.salary
    );

    setMonths((prev) => ({
      ...prev,
      [targetMonthId]: newBudget,
    }));
    setActiveMonthId(targetMonthId);
  };

  // User Request: خيارات إنشاء / تعديل / مسح ميزانية شهر
  const handleCreateMonth = (
    year: number,
    month: number,
    salary: number,
    templateMode: 'clone_active' | 'blank' | 'rule_50_30_20',
    paydayDay: number,
    notes?: string,
    paydayCycleDirection?: 'starts_on_payday' | 'ends_on_payday',
    customCycleStartDate?: string,
    customCycleEndDate?: string
  ) => {
    const id = getMonthId(year, month);
    let items: BudgetItem[] = [];

    if (templateMode === 'clone_active') {
      items = currentBudget.items.map((it) => ({
        ...it,
        id: `${id}-${it.id.replace(/^[0-9]{4}-[0-9]{2}-/, '')}`,
        isPaid: false,
        paidAt: undefined,
      }));
    } else if (templateMode === 'rule_50_30_20') {
      const needsFixedRent = Number((salary * 0.3).toFixed(2));
      const needsFood = Number((salary * 0.2).toFixed(2));
      const wantsAmt = Number((salary * 0.3).toFixed(2));
      const savingsAmt = Number((salary - needsFixedRent - needsFood - wantsAmt).toFixed(2));
      items = [
        {
          id: `${id}-rent`,
          name: lang === 'ar' ? 'الكراء والمصاريف الثابتة' : 'Loyer & Charges fixes',
          category: 'essentials',
          allocatedAmount: needsFixedRent,
          percentage: 30,
          expenseType: 'fixed',
          dueDay: 1,
          isPaid: false,
        },
        {
          id: `${id}-food`,
          name: lang === 'ar' ? 'التغذية ومصروف الدار' : 'Alimentation & Maison',
          category: 'essentials',
          allocatedAmount: needsFood,
          percentage: 20,
          expenseType: 'variable',
          isWeeklyFood: true,
          weeklyAllocation: splitTotalEvenlyInto4(needsFood),
          isPaid: false,
        },
        {
          id: `${id}-wants`,
          name: lang === 'ar' ? 'الكماليات والمناسبات والترفيه' : 'Loisirs, Envies & Sorties',
          category: 'occasions_luxuries',
          allocatedAmount: wantsAmt,
          percentage: 30,
          expenseType: 'variable',
          isPaid: false,
        },
        {
          id: `${id}-savings`,
          name: lang === 'ar' ? 'شياطة الاحتياط والادخار والأهداف' : 'Épargne, Réserve & Objectifs',
          category: 'debts_savings',
          allocatedAmount: savingsAmt,
          percentage: 20,
          expenseType: 'variable',
          isPaid: false,
        },
      ];
    } else {
      items = [];
    }

    const safeDay = paydayDay || currentBudget.paydayStartDay || 1;
    const newBudget: MonthBudget = {
      id,
      year,
      month,
      salary,
      paydayStartDay: safeDay,
      paydayCycleDirection:
        safeDay === 1
          ? 'starts_on_payday'
          : paydayCycleDirection || currentBudget.paydayCycleDirection || 'starts_on_payday',
      customCycleStartDate,
      customCycleEndDate,
      items,
      expenses: [],
      notes: notes || `${getMonthLabel(year, month, lang)}`,
    };
    newBudget.soldeBreakdown = getSoldeBreakdown(
      { ...newBudget, soldeBreakdown: currentBudget.soldeBreakdown },
      newBudget.salary
    );

    setMonths((prev) => ({
      ...prev,
      [id]: newBudget,
    }));
    setActiveMonthId(id);
  };

  const handleUpdateMonthDetails = (
    monthId: string,
    updatedData: {
      salary: number;
      notes?: string;
      paydayStartDay?: number;
      paydayCycleDirection?: 'starts_on_payday' | 'ends_on_payday';
      customCycleStartDate?: string;
      customCycleEndDate?: string;
    }
  ) => {
    const safeSalary = Number(Number(updatedData.salary).toFixed(2));
    if (!Number.isFinite(safeSalary) || safeSalary <= 0) return;

    setMonths((prev) => {
      const b = prev[monthId];
      if (!b) return prev;
      const totalSpent = calculateTotalSpent(b.expenses);
      const nextBreakdown =
        safeSalary !== b.salary
          ? applySalaryChangeToBreakdown(b, b.salary, safeSalary, totalSpent)
          : b.soldeBreakdown;
      const nextPayday =
        updatedData.paydayStartDay !== undefined ? updatedData.paydayStartDay : b.paydayStartDay;
      return {
        ...prev,
        [monthId]: {
          ...b,
          salary: safeSalary,
          soldeBreakdown: nextBreakdown,
          notes: updatedData.notes !== undefined ? updatedData.notes : b.notes,
          paydayStartDay: nextPayday,
          paydayCycleDirection:
            nextPayday === 1
              ? 'starts_on_payday'
              : updatedData.paydayCycleDirection !== undefined
              ? updatedData.paydayCycleDirection
              : b.paydayCycleDirection,
          customCycleStartDate:
            updatedData.customCycleStartDate !== undefined
              ? updatedData.customCycleStartDate || undefined
              : b.customCycleStartDate,
          customCycleEndDate:
            updatedData.customCycleEndDate !== undefined
              ? updatedData.customCycleEndDate || undefined
              : b.customCycleEndDate,
        },
      };
    });

    if (monthId === todayBudgetId && activeMonthId !== todayBudgetId) {
      setActiveMonthId(todayBudgetId);
    }
  };

  const handleDeleteMonth = (monthId: string) => {
    const remainingKeys = Object.keys(months)
      .filter((k) => k !== monthId)
      .sort();
    if (remainingKeys.length === 0) return;

    setMonths((prev) => {
      const remaining = { ...prev };
      delete remaining[monthId];
      if (Object.keys(remaining).length === 0) return prev;
      return remaining;
    });

    if (activeMonthId === monthId) {
      setActiveMonthId(remainingKeys[0]);
    }
  };

  const handleAutoBalanceBuffer = () => {
    const totalAllocated = calculateTotalAllocated(contextualBudget.items);
    const diff = Number((getBudgetTotalResources(contextualBudget) - totalAllocated).toFixed(2));
    if (diff <= 0) return;

    setMonths((prev) => {
      const b = prev[contextualMonthId] || contextualBudget;
      const bufferItemIndex = b.items.findIndex(
        (it) => it.name.includes('شياطة') || it.name.includes('ادخار') || it.name.toLowerCase().includes('épargne')
      );

      let updatedItems: BudgetItem[];
      if (bufferItemIndex >= 0) {
        updatedItems = [...b.items];
        updatedItems[bufferItemIndex] = {
          ...updatedItems[bufferItemIndex],
          allocatedAmount: Number(
            (updatedItems[bufferItemIndex].allocatedAmount + diff).toFixed(2)
          ),
        };
      } else {
        const newBufferItem: BudgetItem = {
          id: `buffer-${Date.now()}`,
          name: lang === 'ar' ? 'شياطة الاحتياط / ادخار رمزي' : 'Réserve de précaution / Épargne',
          category: 'debts_savings',
          allocatedAmount: diff,
          isPaid: false,
          notes: lang === 'ar' ? 'فائض الميزانية المخصص للادخار وصندوق الطوارئ' : 'Surplus du budget alloué à l’épargne',
        };
        updatedItems = [...b.items, newBufferItem];
      }

      return {
        ...prev,
        [contextualMonthId]: { ...b, items: updatedItems },
      };
    });
  };

  // User Request: Solde Reconciliation Handler (تسوية الرصيد مع الجيب والحسابات يدوياً أو تلقائياً)
  const handleApplyReconciliation = (params: {
    mode: 'manual' | 'auto_smart';
    accountScope?: 'all' | PaymentAccountSource;
    actionType?: 'expense_adjustment' | 'account_transfer';
    paymentSource?: PaymentAccountSource;
    counterpartAccount?: PaymentAccountSource;
    realCash: number;
    differenceMAD: number;
    date?: string;
    time?: string;
    targetItemId?: string;
    description?: string;
    note?: string;
    createDedicatedEnvelope?: boolean;
    distribution?: { itemId: string; amount: number }[];
  }) => {
    const {
      mode,
      accountScope = 'especes',
      actionType = 'expense_adjustment',
      paymentSource,
      counterpartAccount,
      realCash,
      differenceMAD,
      date: paramDate,
      time: paramTime,
      targetItemId,
      description,
      note,
      createDedicatedEnvelope,
      distribution,
    } = params;

    const now = new Date();
    const txDate = paramDate || formatToDateStr(now);
    const txTime =
      paramTime || `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

    const b = months[contextualMonthId] || contextualBudget;
    const appSolde = getBudgetRemainingBalance(b);
    const baseBreakdown = getSoldeBreakdown(b, appSolde);
    const expectedScopeBalance =
      accountScope === 'all' ? appSolde : baseBreakdown[accountScope] || 0;
    const absDiff = Number(Math.abs(differenceMAD).toFixed(2));
    const activeSource: PaymentAccountSource =
      paymentSource || (accountScope !== 'all' ? accountScope : 'especes');

    if (absDiff < 0.05) return;

    playSuccessSound();

    // Scenario B: Unlogged Transfer / ATM Withdrawal between Accounts (Salary & Envelopes untouched)
    if (
      actionType === 'account_transfer' &&
      accountScope !== 'all' &&
      counterpartAccount &&
      counterpartAccount !== accountScope
    ) {
      const fromAcc = differenceMAD > 0 ? accountScope : counterpartAccount;
      const toAcc = differenceMAD > 0 ? counterpartAccount : accountScope;

      setMonths((prev) => {
        const cur = prev[contextualMonthId] || contextualBudget;
        const curBreakdown = getSoldeBreakdown(cur, getBudgetRemainingBalance(cur));
        const nextBreakdown = transferBetweenAccounts(curBreakdown, fromAcc, toAcc, absDiff);
        return {
          ...prev,
          [contextualMonthId]: {
            ...cur,
            soldeBreakdown: nextBreakdown,
          },
        };
      });
      if (contextualMonthId === todayBudgetId && activeMonthId !== todayBudgetId) {
        setActiveMonthId(todayBudgetId);
      }

      const fromLabel = getPaymentSourceLabel(fromAcc, lang, true);
      const toLabel = getPaymentSourceLabel(toAcc, lang, true);
      const transferLabel =
        lang === 'ar'
          ? `تحويل بين الحسابات (${fromLabel} ← ${toLabel})`
          : `Transfert interne (${fromLabel} → ${toLabel})`;

      const newLog: SoldeAdjustmentLog = {
        id: `rec-log-${Date.now()}`,
        monthId: contextualMonthId,
        date: txDate,
        time: txTime,
        mode,
        accountScope,
        actionType: 'account_transfer',
        previousAppSolde: expectedScopeBalance,
        realCashSolde: realCash,
        differenceMAD,
        envelopeId: `transfer-${fromAcc}-${toAcc}`,
        envelopeName: transferLabel,
        note: note || description || transferLabel,
        createdAt: Date.now(),
      };

      setReconciliationLogs((prev) => [newLog, ...prev]);
      setSaveNotification({ time: txTime, count: 1 });
      return;
    }

    // Scenario A: Expense Adjustment / Affectation des Charges across Envelopes (Deficit + or Surplus -)
    // STRICT GUARANTEE: Salary & Income remain 100% preserved and unchanged.
    const sign = differenceMAD > 0 ? 1 : -1;
    let updatedItems = [...b.items];
    const newExpenses: DailyExpense[] = [];
    let loggedEnvelopeName = '';
    const txWeek = resolveExpenseWeekNumber(txDate, b);

    if (distribution && distribution.length > 0) {
      const validDist = distribution.filter((d) => Math.abs(d.amount) > 0.005);
      const pickedNames: string[] = [];

      validDist.forEach((dist, idx) => {
        const amtSigned = Number((sign * Math.abs(dist.amount)).toFixed(2));
        if (Math.abs(amtSigned) <= 0) return;
        const found = updatedItems.find((it) => it.id === dist.itemId);
        if (found) pickedNames.push(found.name);
        newExpenses.push({
          id: `exp-regularisation-${Date.now()}-${idx}`,
          itemId: dist.itemId,
          amount: amtSigned,
          description:
            description ||
            (sign > 0
              ? lang === 'ar'
                ? `⚖️ تسوية رصيد (${found?.name || 'مصاريف غير مقيدة'})`
                : `⚖️ Régularisation (${found?.name || 'Dépenses'})`
              : lang === 'ar'
              ? `⚖️ استرجاع / فائض (${found?.name || 'تسوية'})`
              : `⚖️ Remboursement / excédent (${found?.name || 'Ajustement'})`),
          date: txDate,
          time: txTime,
          weekNumber: txWeek,
          paymentSource: activeSource,
          createdAt: Date.now() + idx,
          isAdjustment: true,
          adjustmentType: mode,
          previousAppSolde: expectedScopeBalance,
          targetRealSolde: realCash,
        });
      });

      if (pickedNames.length === 1) {
        loggedEnvelopeName = pickedNames[0];
      } else if (pickedNames.length > 1) {
        const preview = pickedNames.slice(0, 2).join(' · ');
        loggedEnvelopeName =
          pickedNames.length > 2 ? `${preview} (+${pickedNames.length - 2})` : preview;
      } else {
        loggedEnvelopeName =
          lang === 'ar' ? 'توزيع على أظرفة مختارة' : 'Répartition sur enveloppes';
      }
    } else {
      let targetId = targetItemId;

      if (createDedicatedEnvelope || !targetId) {
        const existingDedicated = updatedItems.find(
          (it) =>
            it.id === 'compte-regularisation' ||
            it.name.includes('تسوية الرصيد') ||
            it.name.includes('Régularisation')
        );
        if (existingDedicated) {
          targetId = existingDedicated.id;
          loggedEnvelopeName = existingDedicated.name;
        } else {
          const dedicatedItem: BudgetItem = {
            id: 'compte-regularisation',
            name:
              lang === 'ar'
                ? 'حساب تسوية الرصيد ومصاريف الجيب'
                : 'Compte de Régularisation du Solde',
            category: 'essentials',
            allocatedAmount: 0,
            expenseType: 'variable',
            isPaid: true,
            notes:
              lang === 'ar'
                ? 'حساب محاسبي لموازنة المصاريف الواقعية دون المساس بالصالير'
                : 'Compte d’ajustement des dépenses réelles sans toucher au salaire',
            icon: 'Scale',
          };
          updatedItems = [...updatedItems, dedicatedItem];
          targetId = dedicatedItem.id;
          loggedEnvelopeName = dedicatedItem.name;
        }
      } else {
        const found = updatedItems.find((it) => it.id === targetId);
        loggedEnvelopeName = found
          ? found.name
          : lang === 'ar'
          ? 'ظرف التسوية'
          : 'Enveloppe';
      }

      newExpenses.push({
        id: `exp-regularisation-${Date.now()}`,
        itemId: targetId,
        amount: Number((sign * absDiff).toFixed(2)),
        description:
          description ||
          (sign > 0
            ? lang === 'ar'
              ? '⚖️ تسوية رصيد (مصاريف غير مسجلة)'
              : '⚖️ Régularisation (dépenses non saisies)'
            : lang === 'ar'
            ? '⚖️ تسوية رصيد (استرجاع نقدي / فائض)'
            : '⚖️ Régularisation (excédent / remboursement)'),
        date: txDate,
        time: txTime,
        weekNumber: txWeek,
        paymentSource: activeSource,
        createdAt: Date.now(),
        isAdjustment: true,
        adjustmentType: mode,
        previousAppSolde: expectedScopeBalance,
        targetRealSolde: realCash,
      });
    }

    const totalDeltaSpent = Number(
      newExpenses.reduce((sum, ex) => sum + (ex.amount || 0), 0).toFixed(2)
    );

    setMonths((prev) => {
      const cur = prev[contextualMonthId] || contextualBudget;
      const nextExpenses = [...newExpenses, ...cur.expenses];
      const nextBreakdown = applyExpenseDeltaToBreakdown(
        cur,
        getBudgetRemainingBalance({ ...cur, expenses: nextExpenses }),
        activeSource,
        totalDeltaSpent
      );
      return {
        ...prev,
        [contextualMonthId]: {
          ...cur,
          items: updatedItems,
          expenses: nextExpenses,
          soldeBreakdown: nextBreakdown,
          // SALARY / INCOME REMAINS 100% UNTOUCHED
        },
      };
    });
    if (contextualMonthId === todayBudgetId && activeMonthId !== todayBudgetId) {
      setActiveMonthId(todayBudgetId);
    }

    const newLog: SoldeAdjustmentLog = {
      id: `rec-log-${Date.now()}`,
      monthId: contextualMonthId,
      date: txDate,
      time: txTime,
      mode,
      accountScope,
      actionType: 'expense_adjustment',
      previousAppSolde: expectedScopeBalance,
      realCashSolde: realCash,
      differenceMAD,
      envelopeId: targetItemId || (distribution && distribution.length > 0 ? 'multi-distribution' : 'compte-regularisation'),
      envelopeName: loggedEnvelopeName || (lang === 'ar' ? 'تسوية الرصيد' : 'Régularisation'),
      note: note || description || '',
      createdAt: Date.now(),
    };

    setReconciliationLogs((prev) => [newLog, ...prev]);

    setSaveNotification({
      time: txTime,
      count: newExpenses.length || 1,
    });
  };

  const handleDeleteReconciliationLog = (logId: string) => {
    setReconciliationLogs((prev) => prev.filter((it) => it.id !== logId));
  };

  const handleAddPostponed = (itemData: Omit<PostponedItem, 'id'>) => {
    const newItem: PostponedItem = {
      ...itemData,
      id: `post-${Date.now()}`,
    };
    setPostponedItems((prev) => [newItem, ...prev]);
  };

  const handleTogglePostponedStatus = (id: string) => {
    setPostponedItems((prev) =>
      prev.map((it) => (it.id === id ? { ...it, isResolved: !it.isResolved } : it))
    );
  };

  const handleDeletePostponed = (id: string) => {
    setPostponedItems((prev) => prev.filter((it) => it.id !== id));
  };

  const handleTransferToMonth = (item: PostponedItem) => {
    const targetMonthId = item.targetMonth;
    const { year, month } = parseMonthId(targetMonthId);

    setMonths((prev) => {
      const targetBudget = prev[targetMonthId] || createBlankMonth(year, month);
      const newItem: BudgetItem = {
        id: `transferred-${Date.now()}`,
        name: `${item.title} (${lang === 'ar' ? 'مؤجل' : 'reporté'})`,
        category: item.category,
        allocatedAmount: item.amount,
        isPaid: false,
        notes: item.notes || (lang === 'ar' ? 'تم ترحيله من الالتزامات المؤجلة' : 'Transféré des reports'),
      };

      return {
        ...prev,
        [targetMonthId]: {
          ...targetBudget,
          items: [...targetBudget.items, newItem],
        },
      };
    });

    setPostponedItems((prev) =>
      prev.map((it) => (it.id === item.id ? { ...it, isResolved: true } : it))
    );

    setActiveMonthId(targetMonthId);
    handleNavigateTab('envelopes');
  };

  // Always-fresh ref so manual exports, scheduled auto-backups, and SyncModal never capture stale closures
  const liveBackupStateRef = useRef<LiveAppBackupState>({
    months,
    postponedItems,
    goals,
    scheduledExpenses,
    categoriesMeta,
    autoRecordFixedEnabled,
    autoBackupSettings,
    reconciliationLogs,
    autoRolloverSettings,
    customShortcuts,
    activeMonthId,
    distributionMode,
    autoRules,
    lang,
    darkMode,
    themePreference,
    autoPdfSettings,
    paydaySettings,
    visualPreferences: visualPrefs,
    expenseTrackerAdvisorEnabled,
    viewMode,
    soundSettings,
    notificationsEnabled: getStoredNotificationPreference(),
    readAlertSignatures,
    archivedAlerts,
    toastLog,
  });
  liveBackupStateRef.current = {
    months,
    postponedItems,
    goals,
    scheduledExpenses,
    categoriesMeta,
    autoRecordFixedEnabled,
    autoBackupSettings,
    reconciliationLogs,
    autoRolloverSettings,
    customShortcuts,
    activeMonthId,
    distributionMode,
    autoRules,
    lang,
    darkMode,
    themePreference,
    autoPdfSettings,
    paydaySettings,
    visualPreferences: visualPrefs,
    expenseTrackerAdvisorEnabled,
    viewMode,
    soundSettings,
    notificationsEnabled: getStoredNotificationPreference(),
    readAlertSignatures,
    archivedAlerts,
    toastLog,
  };

  // Comprehensive JSON Export Handler (saves 100% of live app data & operations: months, envelopes, expenses, transfers, withdrawals, goals, loans, tasks, shopping, location, settings)
  const handleExportJSON = (isAutomatic: boolean = false) => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const prefix = isAutomatic ? 'mizaniyati_auto_backup' : 'mizaniyati_backup';
    const fileName = `${prefix}_${y}-${m}-${d}_${hh}h${mm}.json`;

    const fullData = buildCompleteAppBackupSnapshot(
      liveBackupStateRef.current,
      isAutomatic ? 'scheduled_automatic_backup' : 'manual_export'
    );

    const blob = new Blob([JSON.stringify(fullData, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);

    // Update auto-backup stats
    setAutoBackupSettings((prev) => ({
      ...prev,
      lastExportAt: now.toISOString(),
      lastExportFileName: fileName,
      totalExportsCount: (prev.totalExportsCount || 0) + 1,
    }));

    const opsCount =
      fullData.summary.expensesCount +
      fullData.summary.extraTransfersCount +
      fullData.summary.accountTransfersCount +
      fullData.summary.bankWithdrawalsCount +
      fullData.summary.reconciliationsCount;

    if (isAutomatic && autoBackupSettings.notifyOnExport) {
      const timeStr = `${hh}:${mm}`;
      setAutoBackupNotification({
        fileName,
        time: timeStr,
        count: opsCount,
      });
    } else if (!isAutomatic) {
      showFeedbackToast(
        'success',
        lang === 'ar'
          ? `تم حفظ النسخة الكاملة (.json): ${fullData.summary.monthsCount} شهور · ${opsCount} عملية ومصروف · ${fullData.summary.goalsCount} أهداف · ${fullData.summary.tasksCount} مهام · ${fullData.summary.shoppingItemsCount} أصناف سلة.`
          : `Sauvegarde complète (.json) : ${fullData.summary.monthsCount} mois · ${opsCount} opérations · ${fullData.summary.goalsCount} objectifs · ${fullData.summary.tasksCount} tâches.`
      );
    }
  };

  const exportJsonRef = useRef(handleExportJSON);
  exportJsonRef.current = handleExportJSON;

  // Periodic Auto-Backup Scheduler (Checks every 25 seconds using live ref to prevent stale closures)
  useEffect(() => {
    if (!autoBackupSettings.enabled) return;

    const checkAndExecuteScheduledBackup = () => {
      const now = new Date();
      const currentHour = String(now.getHours()).padStart(2, '0');
      const currentMin = String(now.getMinutes()).padStart(2, '0');
      const currentTime = `${currentHour}:${currentMin}`;
      const todayDateStr = formatToDateStr(now);

      const lastExportDate = autoBackupSettings.lastExportAt
        ? formatToDateStr(new Date(autoBackupSettings.lastExportAt))
        : null;
      const lastExportTimeMs = autoBackupSettings.lastExportAt
        ? new Date(autoBackupSettings.lastExportAt).getTime()
        : 0;
      const elapsedMs = lastExportTimeMs > 0 ? now.getTime() - lastExportTimeMs : 0;

      let shouldExport = false;

      if (autoBackupSettings.frequency === 'daily') {
        if (currentTime >= autoBackupSettings.scheduledTime && lastExportDate !== todayDateStr) {
          shouldExport = true;
        }
      } else if (autoBackupSettings.frequency === 'every_12h') {
        if (
          (lastExportTimeMs > 0 && elapsedMs >= 12 * 60 * 60 * 1000) ||
          (lastExportTimeMs === 0 && currentTime >= autoBackupSettings.scheduledTime)
        ) {
          shouldExport = true;
        }
      } else if (autoBackupSettings.frequency === 'every_6h') {
        if (
          (lastExportTimeMs > 0 && elapsedMs >= 6 * 60 * 60 * 1000) ||
          (lastExportTimeMs === 0 && currentTime >= autoBackupSettings.scheduledTime)
        ) {
          shouldExport = true;
        }
      } else if (autoBackupSettings.frequency === 'weekly') {
        if (
          (lastExportTimeMs > 0 && elapsedMs >= 7 * 24 * 60 * 60 * 1000 && currentTime >= autoBackupSettings.scheduledTime) ||
          (lastExportTimeMs === 0 && now.getDay() === 0 && currentTime >= autoBackupSettings.scheduledTime)
        ) {
          shouldExport = true;
        }
      }

      if (shouldExport) {
        exportJsonRef.current(true);
      }
    };

    checkAndExecuteScheduledBackup();

    const intervalId = setInterval(checkAndExecuteScheduledBackup, 25000);
    return () => clearInterval(intervalId);
  }, [autoBackupSettings]);

  // Comprehensive PDF Report Generator (Manual & Scheduled Automatic Weekly/Monthly/Periodic)
  const isGeneratingAutoPdfRef = useRef(false);

  const handleExportComprehensivePdf = async (
    overrideScope?: AutoPdfReportScope,
    isAutomatic: boolean = false
  ) => {
    if (isAutomatic && isGeneratingAutoPdfRef.current) return;
    isGeneratingAutoPdfRef.current = true;
    try {
      const effectiveScope = overrideScope || autoPdfSettings.scope || 'current_month';
      const result = await generateComprehensivePdfReport({
        currentBudget: contextualBudget,
        allMonths: months,
        categoriesMeta,
        postponedItems,
        goals,
        lang,
        scope: effectiveScope,
        sections: autoPdfSettings.includeSections,
        trigger: isAutomatic ? 'auto' : 'manual',
        financialTheme,
      });

      const now = new Date();
      const hh = String(now.getHours()).padStart(2, '0');
      const mm = String(now.getMinutes()).padStart(2, '0');

      setAutoPdfSettings((prev) => ({
        ...prev,
        lastExportAt: now.toISOString(),
        lastExportFileName: result.fileName,
        totalExportsCount: (prev.totalExportsCount || 0) + 1,
        history: [
          {
            exportedAt: now.toISOString(),
            fileName: result.fileName,
            frequency: prev.frequency,
            scope: effectiveScope,
            trigger: (isAutomatic ? 'auto' : 'manual') as 'auto' | 'manual',
            totalSpent: result.totalSpent,
            netBalance: result.netBalance,
            pageCount: result.pageCount,
          },
          ...(Array.isArray(prev.history) ? prev.history : []),
        ].slice(0, 10),
      }));

      if (isAutomatic && autoPdfSettings.notifyOnExport) {
        playNotificationRingtoneByState({ severity: 'success', tier: financialTheme.tier });
        setAutoPdfNotification({
          fileName: result.fileName,
          time: `${hh}:${mm}`,
          pageCount: result.pageCount,
        });
      } else if (!isAutomatic) {
        showFeedbackToast(
          'success',
          lang === 'ar'
            ? `تم تحميل التقرير المالي الشامل PDF (${result.pageCount} صفحات) بنجاح!`
            : `Rapport PDF complet téléchargé (${result.pageCount} pages) !`
        );
      }
    } catch (err) {
      console.error('Comprehensive PDF export failed:', err);
      if (!isAutomatic) {
        showFeedbackToast(
          'error',
          lang === 'ar'
            ? 'تعذر إنشاء ملف PDF حالياً. يرجى المحاولة مرة أخرى.'
            : 'Impossible de générer le PDF pour le moment.'
        );
      }
    } finally {
      isGeneratingAutoPdfRef.current = false;
    }
  };

  const exportPdfRef = useRef(handleExportComprehensivePdf);
  exportPdfRef.current = handleExportComprehensivePdf;

  // Periodic Auto Comprehensive PDF Scheduler (Checks every 45 seconds)
  useEffect(() => {
    if (!autoPdfSettings.enabled) return;

    const checkAndRunAutoPdf = () => {
      if (isGeneratingAutoPdfRef.current) return;
      if (isAutoPdfReportDue(autoPdfSettings, new Date())) {
        void exportPdfRef.current(autoPdfSettings.scope, true);
      }
    };

    const initialTimer = setTimeout(checkAndRunAutoPdf, 2500);
    const intervalId = setInterval(checkAndRunAutoPdf, 45000);
    return () => {
      clearTimeout(initialTimer);
      clearInterval(intervalId);
    };
  }, [autoPdfSettings]);

  // Smart Merge Lite Expenses (for syncing with mobile Lite app or backup months)
  const handleMergeLiteExpenses = (
    targetMonthId: string,
    incomingExpenses: DailyExpense[],
    fallbackTemplateMonth?: MonthBudget
  ): { addedCount: number } => {
    const previewB = months[targetMonthId];
    let addedCount = 0;
    if (previewB || fallbackTemplateMonth || incomingExpenses.length > 0) {
      const previewIds = new Set((previewB?.expenses || []).map((e) => e.id));
      const previewSigs = new Set(
        (previewB?.expenses || []).map((e) => `${e.date}_${e.amount}_${(e.description || '').trim()}`)
      );
      for (const exp of incomingExpenses) {
        const sig = `${exp.date}_${exp.amount}_${(exp.description || '').trim()}`;
        if (!previewIds.has(exp.id) && !previewSigs.has(sig)) {
          addedCount += 1;
          previewIds.add(exp.id);
          previewSigs.add(sig);
        }
      }
    }

    setMonths((prev) => {
      const existingB = prev[targetMonthId];
      if (!existingB) {
        if (!fallbackTemplateMonth && incomingExpenses.length === 0) return prev;
        if (fallbackTemplateMonth && fallbackTemplateMonth.year && fallbackTemplateMonth.month) {
          const adoptedMonth: MonthBudget = {
            ...fallbackTemplateMonth,
            id: targetMonthId,
          };
          return {
            ...prev,
            [targetMonthId]: adoptedMonth,
          };
        }
      }

      let currentB = existingB;
      if (!currentB) {
        const { year: tgtYr, month: tgtMo } = parseMonthId(targetMonthId);
        const tpl = prev[contextualMonthId] || contextualBudget;
        const blank = createBlankMonth(
          tgtYr,
          tgtMo,
          tpl.items.map((it) => ({ ...it, isPaid: false, paidAt: undefined }))
        );
        blank.salary = tpl.salary;
        blank.paydayStartDay = tpl.paydayStartDay;
        blank.paydayCycleDirection = tpl.paydayCycleDirection;
        blank.soldeBreakdown = getSoldeBreakdown({ ...blank, soldeBreakdown: undefined }, blank.salary);
        currentB = blank;
      }

      const existingExpenseIds = new Set(currentB.expenses.map((e) => e.id));
      const existingSignatures = new Set(
        currentB.expenses.map((e) => `${e.date}_${e.amount}_${(e.description || '').trim()}`)
      );

      const toAdd: DailyExpense[] = [];
      for (const exp of incomingExpenses) {
        const sig = `${exp.date}_${exp.amount}_${(exp.description || '').trim()}`;
        if (!existingExpenseIds.has(exp.id) && !existingSignatures.has(sig)) {
          toAdd.push({
            ...exp,
            id: exp.id || `exp-lite-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
            weekNumber: exp.weekNumber || resolveExpenseWeekNumber(exp.date, currentB),
          });
          existingExpenseIds.add(exp.id);
          existingSignatures.add(sig);
        }
      }

      if (toAdd.length === 0) {
        return existingB ? prev : { ...prev, [targetMonthId]: currentB };
      }

      const nextExpenses = [...currentB.expenses, ...toAdd];
      const deltaBySource: Record<PaymentAccountSource, number> = {
        cih: 0,
        attijari: 0,
        especes: 0,
      };
      for (const added of toAdd) {
        const src: PaymentAccountSource =
          added.paymentSource === 'cih' || added.paymentSource === 'attijari' || added.paymentSource === 'especes'
            ? added.paymentSource
            : 'especes';
        deltaBySource[src] += Number(added.amount) || 0;
      }

      let workingBudget: MonthBudget = { ...currentB, expenses: nextExpenses };
      (['cih', 'attijari', 'especes'] as PaymentAccountSource[]).forEach((src) => {
        if (deltaBySource[src] !== 0) {
          const updatedBreakdown = applyExpenseDeltaToBreakdown(
            workingBudget,
            getBudgetRemainingBalance(workingBudget),
            src,
            deltaBySource[src]
          );
          workingBudget = { ...workingBudget, soldeBreakdown: updatedBreakdown };
        }
      });

      return {
        ...prev,
        [targetMonthId]: workingBudget,
      };
    });
    return { addedCount };
  };

  const handleSyncFullData = (
    newMonths: Record<string, MonthBudget>,
    newPostponed: PostponedItem[]
  ) => {
    setMonths(newMonths);
    setPostponedItems(newPostponed);
  };

  const getRestoreCallbacks = (): RestoreBackupCallbacks => ({
    setMonths,
    setPostponedItems,
    setGoals,
    setScheduledExpenses,
    setCategoriesMeta,
    setAutoRecordFixedEnabled,
    setAutoBackupSettings,
    setReconciliationLogs,
    setAutoRolloverSettings,
    setCustomShortcuts,
    setActiveMonthId,
    setDistributionMode,
    setAutoRules,
    setSoundSettings,
    setReadAlertSignatures,
    setArchivedAlerts,
    setToastLog,
    setPendingTasksCount,
    setLang,
    setViewMode: handleToggleViewMode,
    setPaydaySettings,
    setVisualPreferences: setVisualPrefs,
    setExpenseTrackerAdvisorEnabled,
    setThemePreference: (pref) => setThemePreference(sanitizeThemePreference(pref)),
    setAutoPdfSettings: (s) =>
      setAutoPdfSettings((prev) => ({
        ...prev,
        ...s,
        includeSections: {
          ...DEFAULT_AUTO_PDF_SETTINGS.includeSections,
          ...(s.includeSections || {}),
        },
      })),
  });

  const handleMergeFullBackup = (data: Record<string, unknown>) => {
    return mergeCompleteAppBackupSnapshot(
      data,
      liveBackupStateRef.current,
      getRestoreCallbacks()
    );
  };

  const handleImportJSON = (jsonStr: string): boolean => {
    try {
      const data = JSON.parse(jsonStr);

      // 1. Lite sync file or standalone expenses array
      if (data.type === 'lite_sync' || (data.expenses && Array.isArray(data.expenses) && !data.months)) {
        const targetMonth = data.monthId || data.activeMonthId || data.month || activeMonthId;
        const expensesToProcess = (data.expenses || data.todayExpenses || []) as DailyExpense[];
        const res = handleMergeLiteExpenses(targetMonth, expensesToProcess);
        showFeedbackToast(
          'success',
          lang === 'ar'
            ? `تم دمج واستيراد ${res.addedCount} مصروف بنجاح من النسخة المصغرة في شهر ${targetMonth}!`
            : `${res.addedCount} dépense(s) importée(s) et fusionnée(s) avec succès dans ${targetMonth} !`
        );
        return true;
      }

      // 2. Full application backup (v1 / v2 / v3 / v4 & full sync)
      if (data.months && typeof data.months === 'object' && !Array.isArray(data.months)) {
        const summary = restoreCompleteAppBackupSnapshot(
          data as Record<string, unknown>,
          getRestoreCallbacks()
        );
        const restoredOps =
          summary.restoredExpenses +
          summary.restoredExtraTransfers +
          summary.restoredAccountTransfers +
          summary.restoredWithdrawals +
          summary.restoredReconciliations;
        showFeedbackToast(
          'success',
          lang === 'ar'
            ? `تم استيراد كافة البيانات والعمليات بنجاح (${summary.restoredMonths} شهور · ${restoredOps} عملية ومصروف · ${summary.restoredGoals} أهداف · ${summary.restoredTasks} مهام · ${summary.restoredShoppingItems} سلة التقدية)!`
            : `Sauvegarde complète restaurée (${summary.restoredMonths} mois · ${restoredOps} opérations · ${summary.restoredGoals} objectifs · ${summary.restoredTasks} tâches) !`
        );
        return true;
      }
      showFeedbackToast('error', lang === 'ar' ? 'خطأ: بنية الملف غير مدعومة.' : 'Erreur : structure de fichier invalide.');
    } catch {
      showFeedbackToast('error', lang === 'ar' ? 'خطأ: الملف غير صالح.' : 'Erreur : fichier invalide.');
    }
    return false;
  };

  const buildLiveBackupSnapshotForSheets = (): CompleteAppBackupPayload =>
    buildCompleteAppBackupSnapshot(liveBackupStateRef.current, 'scheduled_automatic_backup');

  const handleRestoreGoogleSheetBackup = (
    payload: Record<string, unknown>,
    mode: 'replace' | 'merge'
  ) => {
    if (mode === 'merge') {
      const mergeRes = handleMergeFullBackup(payload);
      showFeedbackToast(
        'success',
        lang === 'ar'
          ? `تمت الاستعادة بالدمج الذكي من Google Sheet (+${mergeRes.addedExpenses} مصاريف · +${mergeRes.addedOperations} عمليات · +${mergeRes.addedItems} عناصر)`
          : `Fusion intelligente depuis Google Sheet (+${mergeRes.addedExpenses} dépenses · +${mergeRes.addedOperations} opérations)`
      );
      return;
    }

    const summary = restoreCompleteAppBackupSnapshot(payload, getRestoreCallbacks());
    const restoredOps =
      summary.restoredExpenses +
      summary.restoredExtraTransfers +
      summary.restoredAccountTransfers +
      summary.restoredWithdrawals +
      summary.restoredReconciliations;
    showFeedbackToast(
      'success',
      lang === 'ar'
        ? `تمت استعادة كافة البيانات من Google Sheet بنجاح (${summary.restoredMonths} شهور · ${restoredOps} عملية ومصروف · ${summary.restoredGoals} أهداف)!`
        : `Sauvegarde Google Sheet restaurée (${summary.restoredMonths} mois · ${restoredOps} opérations · ${summary.restoredGoals} objectifs) !`
    );
  };

  // Continuous & resilient Google Sheets sync engine:
  // - Content fingerprinting prevents redundant API calls
  // - Re-queues edits made while a sync is in-flight (zero lost edits)
  // - Automatically flushes pending edits on sign-in, reconnect, visibility change, and 60s heartbeat
  const sheetsBootReadyRef = useRef(false);
  const sheetsSyncInFlightRef = useRef(false);
  const sheetsPendingRequeueRef = useRef(false);
  const sheetsSyncTimerRef = useRef<number | null>(null);
  const [sheetsExternalMutationTick, setSheetsExternalMutationTick] = useState(0);

  const executeGoogleSheetsAutoSync = async (opts?: { force?: boolean; showToast?: boolean }) => {
    const latestCfg = loadGoogleSheetsConfig();
    if (!latestCfg || !latestCfg.autoSyncEnabled) return;

    const snapshot = buildCompleteAppBackupSnapshot(
      liveBackupStateRef.current,
      'scheduled_automatic_backup'
    );
    const fingerprint = computeBackupFingerprint(snapshot);
    const token = await getGoogleSheetsAccessToken();
    const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine !== false;
    const currentEmail = getCurrentGoogleUser()?.email || null;

    const decision = decideAutoSyncAction({
      config: latestCfg,
      hasToken: Boolean(token),
      isOnline,
      isSyncing: sheetsSyncInFlightRef.current,
      currentFingerprint: fingerprint,
      lastSyncedFingerprint: latestCfg.lastSyncedFingerprint,
      currentUserEmail: currentEmail,
      forceSync: opts?.force,
    });

    if (decision === 'disabled' || decision === 'account_mismatch') return;

    if (decision === 'already_synced') {
      if (latestCfg.hasPendingLocalChanges) {
        saveGoogleSheetsConfig({
          ...latestCfg,
          hasPendingLocalChanges: false,
          lastSyncStatus: 'synced',
        });
      }
      return;
    }

    if (decision === 'busy_requeue') {
      sheetsPendingRequeueRef.current = true;
      return;
    }

    if (decision === 'wait_for_online' || decision === 'wait_for_token') {
      if (!latestCfg.hasPendingLocalChanges || latestCfg.lastSyncedFingerprint !== fingerprint) {
        saveGoogleSheetsConfig({
          ...latestCfg,
          hasPendingLocalChanges: true,
          lastLocalChangeAt: new Date().toISOString(),
        });
      }
      return;
    }

    if (!token) return;

    sheetsSyncInFlightRef.current = true;
    saveGoogleSheetsConfig({
      ...latestCfg,
      lastSyncStatus: 'syncing',
      lastError: undefined,
    });

    try {
      const updatedMeta = await saveBackupToSpreadsheet(
        latestCfg.spreadsheetId,
        snapshot,
        token
      );
      const freshCfg = loadGoogleSheetsConfig() || latestCfg;
      saveGoogleSheetsConfig({
        ...freshCfg,
        spreadsheetTitle: updatedMeta.title,
        spreadsheetUrl: updatedMeta.spreadsheetUrl,
        lastSyncAt: new Date().toISOString(),
        lastSyncStatus: 'synced',
        lastSyncSummary: `${snapshot.summary.monthsCount}M · ${snapshot.summary.expensesCount}E · ${snapshot.summary.goalsCount}G`,
        lastSyncedFingerprint: fingerprint,
        hasPendingLocalChanges: false,
        lastError: undefined,
        syncCount: (freshCfg.syncCount || 0) + 1,
      });
      if (opts?.showToast) {
        showFeedbackToast(
          'success',
          lang === 'ar'
            ? `تم حفظ وتحديث جميع معطياتك في Google Sheet «${updatedMeta.title}» ✓`
            : `Données sauvegardées et mises à jour dans Google Sheet « ${updatedMeta.title} » ✓`
        );
      }
    } catch (err) {
      const freshCfg = loadGoogleSheetsConfig() || latestCfg;
      saveGoogleSheetsConfig({
        ...freshCfg,
        lastSyncStatus: 'error',
        hasPendingLocalChanges: true,
        lastError: translateGoogleAuthOrSheetsError(err, lang),
      });
    } finally {
      sheetsSyncInFlightRef.current = false;
      if (sheetsPendingRequeueRef.current) {
        sheetsPendingRequeueRef.current = false;
        window.setTimeout(() => {
          void runGoogleSheetsSyncRef.current?.();
        }, 900);
      }
    }
  };

  const runGoogleSheetsSyncRef = useRef(executeGoogleSheetsAutoSync);
  runGoogleSheetsSyncRef.current = executeGoogleSheetsAutoSync;

  // Continuous & resilient GitHub repository backup sync engine
  const githubSyncInFlightRef = useRef(false);
  const githubPendingRequeueRef = useRef(false);
  const githubSyncTimerRef = useRef<number | null>(null);

  const executeGitHubAutoSync = async (opts?: { force?: boolean; showToast?: boolean }) => {
    const latestCfg = loadGitHubConfig();
    if (!latestCfg || !latestCfg.autoSyncEnabled) return;

    const snapshot = buildCompleteAppBackupSnapshot(
      liveBackupStateRef.current,
      'scheduled_automatic_backup'
    );
    const fingerprint = computeBackupFingerprint(snapshot);
    const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine !== false;

    let auth = getCachedGitHubAuthStatus();
    if (!auth && isOnline) {
      auth = await fetchGitHubAuthStatus().catch(() => null);
    }

    const decision = decideGitHubAutoSyncAction({
      config: latestCfg,
      isConnected: Boolean(auth?.connected),
      isOnline,
      isSyncing: githubSyncInFlightRef.current,
      currentFingerprint: fingerprint,
      lastSyncedFingerprint: latestCfg.lastSyncedFingerprint,
      currentLogin: auth?.user?.login || null,
      forceSync: opts?.force,
    });

    if (decision === 'disabled' || decision === 'account_mismatch') return;

    if (decision === 'already_synced') {
      if (latestCfg.hasPendingLocalChanges) {
        saveGitHubConfig({
          ...latestCfg,
          hasPendingLocalChanges: false,
          lastSyncStatus: 'synced',
        });
      }
      return;
    }

    if (decision === 'busy_requeue') {
      githubPendingRequeueRef.current = true;
      return;
    }

    if (decision === 'wait_for_online' || decision === 'wait_for_auth') {
      if (!latestCfg.hasPendingLocalChanges || latestCfg.lastSyncedFingerprint !== fingerprint) {
        saveGitHubConfig({
          ...latestCfg,
          hasPendingLocalChanges: true,
          lastLocalChangeAt: new Date().toISOString(),
        });
      }
      return;
    }

    githubSyncInFlightRef.current = true;
    saveGitHubConfig({
      ...latestCfg,
      lastSyncStatus: 'syncing',
      lastError: undefined,
    });

    try {
      const pushRes = await pushBackupToGitHub({ config: latestCfg, snapshot });
      const freshCfg = loadGitHubConfig() || latestCfg;
      saveGitHubConfig({
        ...freshCfg,
        lastSyncAt: pushRes.updatedAt,
        lastSyncStatus: 'synced',
        lastSyncSummary: `${snapshot.summary.monthsCount}M · ${snapshot.summary.expensesCount}E · ${snapshot.summary.goalsCount}G`,
        lastCommitSha: pushRes.commitSha,
        lastCommitUrl: pushRes.commitUrl,
        lastSyncedFingerprint: fingerprint,
        hasPendingLocalChanges: false,
        lastError: undefined,
        syncCount: (freshCfg.syncCount || 0) + 1,
      });
      if (opts?.showToast) {
        showFeedbackToast(
          'success',
          lang === 'ar'
            ? `تم حفظ وتحديث جميع معطياتك في GitHub (${latestCfg.fullName}) ✓`
            : `Données sauvegardées et mises à jour sur GitHub (${latestCfg.fullName}) ✓`
        );
      }
    } catch (err) {
      const freshCfg = loadGitHubConfig() || latestCfg;
      saveGitHubConfig({
        ...freshCfg,
        lastSyncStatus: 'error',
        hasPendingLocalChanges: true,
        lastError: translateGitHubError(err, lang),
      });
    } finally {
      githubSyncInFlightRef.current = false;
      if (githubPendingRequeueRef.current) {
        githubPendingRequeueRef.current = false;
        window.setTimeout(() => {
          void runGitHubSyncRef.current?.();
        }, 1200);
      }
    }
  };

  const runGitHubSyncRef = useRef(executeGitHubAutoSync);
  runGitHubSyncRef.current = executeGitHubAutoSync;

  useEffect(() => {
    const bump = () => setSheetsExternalMutationTick((n) => n + 1);
    const events = [
      SHOPPING_UPDATED_EVENT,
      FREQUENT_GROCERIES_UPDATED_EVENT,
      LOANS_UPDATED_EVENT,
      MANUAL_TASKS_EVENT,
      BANK_WITHDRAWALS_EVENT,
    ];
    events.forEach((ev) => window.addEventListener(ev, bump));

    // Flush pending changes automatically when Google/GitHub auth succeeds, network returns, or tab visibility changes
    const flushNow = () => {
      void runGoogleSheetsSyncRef.current?.();
      void runGitHubSyncRef.current?.();
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden' || document.visibilityState === 'visible') {
        flushNow();
      }
    };
    window.addEventListener(GOOGLE_SHEETS_AUTH_EVENT, flushNow);
    window.addEventListener(GITHUB_AUTH_EVENT, flushNow);
    window.addEventListener('online', flushNow);
    document.addEventListener('visibilitychange', onVisibilityChange);

    // Periodic 60s safety heartbeat to guarantee continuous up-to-date Google Sheet & GitHub sync
    const heartbeatId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        flushNow();
      }
    }, 60000);

    return () => {
      events.forEach((ev) => window.removeEventListener(ev, bump));
      window.removeEventListener(GOOGLE_SHEETS_AUTH_EVENT, flushNow);
      window.removeEventListener(GITHUB_AUTH_EVENT, flushNow);
      window.removeEventListener('online', flushNow);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.clearInterval(heartbeatId);
    };
  }, []);

  useEffect(() => {
    if (!sheetsBootReadyRef.current) {
      sheetsBootReadyRef.current = true;
      return;
    }

    const cfg = loadGoogleSheetsConfig();
    if (cfg && cfg.autoSyncEnabled) {
      if (sheetsSyncTimerRef.current !== null) {
        window.clearTimeout(sheetsSyncTimerRef.current);
      }
      sheetsSyncTimerRef.current = window.setTimeout(() => {
        sheetsSyncTimerRef.current = null;
        void runGoogleSheetsSyncRef.current?.();
      }, 2200);
    }

    const ghCfg = loadGitHubConfig();
    if (ghCfg && ghCfg.autoSyncEnabled) {
      if (githubSyncTimerRef.current !== null) {
        window.clearTimeout(githubSyncTimerRef.current);
      }
      githubSyncTimerRef.current = window.setTimeout(() => {
        githubSyncTimerRef.current = null;
        void runGitHubSyncRef.current?.();
      }, 3200);
    }

    return () => {
      if (sheetsSyncTimerRef.current !== null) {
        window.clearTimeout(sheetsSyncTimerRef.current);
        sheetsSyncTimerRef.current = null;
      }
      if (githubSyncTimerRef.current !== null) {
        window.clearTimeout(githubSyncTimerRef.current);
        githubSyncTimerRef.current = null;
      }
    };
  }, [
    months,
    postponedItems,
    goals,
    scheduledExpenses,
    categoriesMeta,
    reconciliationLogs,
    customShortcuts,
    autoRules,
    activeMonthId,
    distributionMode,
    paydaySettings,
    autoRecordFixedEnabled,
    autoRolloverSettings,
    sheetsExternalMutationTick,
    lang,
  ]);


  const handleResetToDefault = () => {
    setMonths(INITIAL_MONTHS);
    setPostponedItems(INITIAL_POSTPONED);
    setActiveMonthId(resolveTodayCycleBudgetId(INITIAL_MONTHS, '2026-11'));
    try {
      localStorage.setItem('budget_active_cycle_v2', '1');
    } catch {}
  };

  const handlePrintReport = () => {
    window.print();
  };

  const handleSavePaydayStart = (
    day: number,
    direction?: 'starts_on_payday' | 'ends_on_payday'
  ) => {
    manualMonthSelectionRef.current = false;
    const baseTarget = months[contextualMonthId] || contextualBudget;
    const nextDir =
      day === 1 ? 'starts_on_payday' : direction || baseTarget.paydayCycleDirection || 'starts_on_payday';
    const nextSnapshot: Record<string, MonthBudget> = {
      ...months,
      [contextualMonthId]: {
        ...baseTarget,
        paydayStartDay: day,
        paydayCycleDirection: nextDir,
      },
    };
    const { targetMonthId, createdMonth } = ensureFinancialPeriodForDate(
      nextSnapshot,
      liveTodayDate,
      contextualMonthId
    );
    setMonths((prev) => {
      const b = prev[contextualMonthId] || baseTarget;
      const updatedPrev: Record<string, MonthBudget> = {
        ...prev,
        [contextualMonthId]: {
          ...b,
          paydayStartDay: day,
          paydayCycleDirection:
            day === 1 ? 'starts_on_payday' : direction || b.paydayCycleDirection,
        },
      };
      if (createdMonth && !updatedPrev[targetMonthId]) {
        updatedPrev[targetMonthId] = createdMonth;
      }
      return updatedPrev;
    });
    setActiveMonthId(targetMonthId);
    setPaydayResyncNonce((n) => n + 1);
  };

  const handleSavePaydayForMonth = (monthId: string, config: PerMonthPaydayConfig) => {
    manualMonthSelectionRef.current = false;
    const { year: yr, month: mo } = parseMonthId(monthId);
    const day = Math.min(31, Math.max(1, config.paydayStartDay || 1));
    const dir = day === 1 ? 'starts_on_payday' : config.paydayCycleDirection;
    const existing = months[monthId];
    const base =
      existing ||
      createBlankMonth(
        yr,
        mo,
        contextualBudget.items.map((it) => ({ ...it, isPaid: false, paidAt: undefined }))
      );
    const updatedMonthRecord: MonthBudget = {
      ...base,
      salary: existing ? existing.salary : contextualBudget.salary,
      paydayStartDay: day,
      paydayCycleDirection: dir,
      customCycleStartDate: config.customCycleStartDate,
      customCycleEndDate: config.customCycleEndDate,
    };
    const nextSnapshot: Record<string, MonthBudget> = {
      ...months,
      [monthId]: updatedMonthRecord,
    };
    const { targetMonthId, createdMonth } = ensureFinancialPeriodForDate(
      nextSnapshot,
      liveTodayDate,
      monthId
    );
    setMonths((prev) => {
      const prevExisting = prev[monthId];
      const prevBase =
        prevExisting ||
        createBlankMonth(
          yr,
          mo,
          contextualBudget.items.map((it) => ({ ...it, isPaid: false, paidAt: undefined }))
        );
      const updatedPrev: Record<string, MonthBudget> = {
        ...prev,
        [monthId]: {
          ...prevBase,
          salary: prevExisting ? prevExisting.salary : contextualBudget.salary,
          paydayStartDay: day,
          paydayCycleDirection: dir,
          customCycleStartDate: config.customCycleStartDate,
          customCycleEndDate: config.customCycleEndDate,
        },
      };
      if (createdMonth && !updatedPrev[targetMonthId]) {
        updatedPrev[targetMonthId] = createdMonth;
      }
      return updatedPrev;
    });
    setActiveMonthId(targetMonthId);
    setPaydayResyncNonce((n) => n + 1);
    playSuccessSound();
    const label = getMonthLabel(yr, mo, lang);
    triggerValidationBurst(
      lang === 'ar' ? `تم تحديث يوم صب الأجرة (${label})` : `Paie mise à jour (${label})`,
      config.customCycleStartDate && config.customCycleEndDate
        ? `${config.customCycleStartDate} → ${config.customCycleEndDate}`
        : lang === 'ar'
        ? `يوم ${day} من الشهر`
        : `Le ${day} du mois`,
      'emerald'
    );
  };

  const openPaydayArrivalForMonth = (targetMonthId?: string) => {
    setPaydayArrivalTargetMonthId(targetMonthId || contextualMonthId);
    setIsPaydayArrivalOpen(true);
  };

  const handleConfirmPaydayArrival = (payload: PaydayArrivalConfirmPayload) => {
    const targetId = getMonthId(payload.targetYear, payload.targetMonth);
    const direction =
      payload.paydayStartDay === 1 ? 'starts_on_payday' : payload.paydayCycleDirection;

    const previewBudgetBase: MonthBudget = months[targetId]
      ? {
          ...months[targetId],
          paydayStartDay: payload.paydayStartDay,
          paydayCycleDirection: direction,
          customCycleStartDate: payload.customCycleStartDate,
          customCycleEndDate: payload.customCycleEndDate,
        }
      : {
          id: targetId,
          year: payload.targetYear,
          month: payload.targetMonth,
          salary: payload.baseSalary,
          items: payload.updatedItems,
          expenses: [],
          paydayStartDay: payload.paydayStartDay,
          paydayCycleDirection: direction,
          customCycleStartDate: payload.customCycleStartDate,
          customCycleEndDate: payload.customCycleEndDate,
        };

    const cycleKey = buildPaydayCycleKey(previewBudgetBase);
    const endedBudget =
      (payload.previousMonthId ? months[payload.previousMonthId] : null) ||
      getPreviousExistingMonthBudget(months, targetId);
    const targetExisting = months[targetId];
    const targetSpent = targetExisting ? calculateTotalSpent(targetExisting.expenses) : 0;

    const deposit = depositSalaryToAttijariBreakdown({
      endedBudget,
      baseSalary: payload.baseSalary,
      carriedSurplus: payload.carriedSurplus,
      rolloverAction: payload.rolloverAction,
      alreadySpentInTarget: targetSpent,
    });

    const finalSalary =
      payload.rolloverAction === 'fresh_salary_only'
        ? payload.baseSalary
        : deposit.effectiveTotalBudget;
    let finalBreakdown = payload.manualBreakdown || deposit.soldeBreakdown;
    const existingExtraTransfers = targetExisting?.extraTransfers || [];
    if (!payload.manualBreakdown && existingExtraTransfers.length > 0) {
      finalBreakdown = { ...finalBreakdown };
      existingExtraTransfers.forEach((tr) => {
        finalBreakdown[tr.targetAccount] = Number(
          ((finalBreakdown[tr.targetAccount] || 0) + (Number(tr.amount) || 0)).toFixed(2)
        );
      });
    }

    const finalItems: BudgetItem[] = payload.updatedItems.map((it) => ({ ...it }));
    const uidSuffix = () => Math.random().toString(36).slice(2, 6);

    if (
      payload.carriedSurplus > 0 &&
      payload.rolloverAction !== 'fresh_salary_only' &&
      payload.rolloverAction !== 'rehausser_salaire' &&
      payload.rolloverAction !== 'keep_in_accounts'
    ) {
      if (payload.rolloverAction === 'smart_distribute') {
        const s50 = Number((payload.carriedSurplus * 0.5).toFixed(2));
        const f30 = Number((payload.carriedSurplus * 0.3).toFixed(2));
        const e20 = Number((payload.carriedSurplus - s50 - f30).toFixed(2));
        const foodIdx = finalItems.findIndex(
          (i) => i.isWeeklyFood || i.name.includes('التغذية') || i.name.toLowerCase().includes('alimentation')
        );
        if (foodIdx >= 0) {
          const nextFood = Number((finalItems[foodIdx].allocatedAmount + f30).toFixed(2));
          finalItems[foodIdx] = {
            ...finalItems[foodIdx],
            allocatedAmount: nextFood,
            weeklyAllocation: splitTotalEvenlyInto4(nextFood),
          };
        }
        finalItems.push({
          id: `${targetId}-payday-rollover-savings-${Date.now()}-${uidSuffix()}`,
          name: lang === 'ar' ? 'فائض مدخر مرحل مع الأجرة (50%)' : 'Épargne reportée à la paie (50%)',
          category: 'debts_savings',
          allocatedAmount: s50,
          expenseType: 'variable',
          isPaid: false,
        });
        finalItems.push({
          id: `${targetId}-payday-rollover-flex-${Date.now()}-${uidSuffix()}`,
          name: lang === 'ar' ? 'احتياط طوارئ مرحل (20%)' : 'Réserve imprévus reportée (20%)',
          category: 'occasions_luxuries',
          allocatedAmount: e20,
          expenseType: 'variable',
          isPaid: false,
        });
      } else if (payload.rolloverAction === 'epargne_buffer') {
        const bufIdx = finalItems.findIndex(
          (i) =>
            !i.notes?.includes('ترحيل باقي الفترة') &&
            (i.name.includes('شياطة') || i.name.includes('ادخار') || i.name.toLowerCase().includes('épargne'))
        );
        if (bufIdx >= 0) {
          finalItems[bufIdx] = {
            ...finalItems[bufIdx],
            allocatedAmount: Number((finalItems[bufIdx].allocatedAmount + payload.carriedSurplus).toFixed(2)),
            notes: `${finalItems[bufIdx].notes ? finalItems[bufIdx].notes + ' · ' : ''}+${formatMAD(payload.carriedSurplus, lang)} ${lang === 'ar' ? 'ترحيل باقي الفترة' : 'report'}`,
          };
        } else {
          finalItems.push({
            id: `${targetId}-payday-buffer-${Date.now()}-${uidSuffix()}`,
            name: lang === 'ar' ? 'فائض مرحل من الفترة المنتهية' : 'Surplus reporté de la période',
            category: 'debts_savings',
            allocatedAmount: payload.carriedSurplus,
            expenseType: 'variable',
            isPaid: false,
          });
        }
      }
    }

    if (payload.unpaidDebts > 0) {
      const hasDebtRollover = finalItems.some((i) => i.id.includes('payday-debt-'));
      if (!hasDebtRollover) {
        finalItems.push({
          id: `${targetId}-payday-debt-${Date.now()}-${uidSuffix()}`,
          name: lang === 'ar' ? 'ديون مرحلة من الفترة المنتهية' : 'Dettes reportées',
          category: 'debts_savings',
          allocatedAmount: payload.unpaidDebts,
          expenseType: 'fixed',
          isPaid: false,
        });
      }
    }

    setPaydaySettings({
      ...payload.saveSettings,
      lastPromptedCycleKey: cycleKey,
    });

    setMonths((prev) => {
      const existing = prev[targetId];
      const base = existing || createBlankMonth(payload.targetYear, payload.targetMonth, finalItems);
      const prevCycles = Array.isArray(existing?.paydayCreditedCycles)
        ? existing!.paydayCreditedCycles
        : [];
      const nextCycles = Array.from(new Set([...prevCycles, cycleKey]));

      return {
        ...prev,
        [targetId]: {
          ...base,
          id: targetId,
          year: payload.targetYear,
          month: payload.targetMonth,
          salary: finalSalary,
          items: finalItems,
          paydayStartDay: payload.paydayStartDay,
          paydayCycleDirection: direction,
          customCycleStartDate: payload.customCycleStartDate,
          customCycleEndDate: payload.customCycleEndDate,
          soldeBreakdown: finalBreakdown,
          paydayCreditedCycles: nextCycles,
          paydayArrivalState: {
            arrivedAt: new Date().toISOString(),
            cycleKey,
            mode: payload.mode,
            salaryDeposited: payload.baseSalary,
            creditedTo: 'attijari',
            previousMonthId: payload.previousMonthId,
            rolledAmount: payload.carriedSurplus,
            rolloverAction: payload.rolloverAction,
            notes:
              lang === 'ar'
                ? `دخول الأجرة في التجاري (${formatMAD(payload.baseSalary, lang)})`
                : `Salaire crédité sur Attijari (${formatMAD(payload.baseSalary, lang)})`,
          },
          rolloverInfo:
            payload.carriedSurplus > 0 || payload.unpaidDebts > 0
              ? {
                  fromMonthId: payload.previousMonthId || endedBudget?.id || targetId,
                  carriedSavings: payload.carriedSurplus,
                  unpaidDebts: payload.unpaidDebts,
                  rolledAt: new Date().toISOString(),
                }
              : base.rolloverInfo,
        },
      };
    });

    const monthLabel = getMonthLabel(payload.targetYear, payload.targetMonth, lang);
    const updatedBudgetPreview: MonthBudget = {
      ...previewBudgetBase,
      salary: finalSalary,
      items: finalItems,
      expenses: targetExisting?.expenses || [],
    };
    const cycleRange = getBudgetCycleRangeLabel(updatedBudgetPreview, lang);
    const totalSoldeAfter = Number(
      (finalBreakdown.attijari + finalBreakdown.especes + finalBreakdown.cih).toFixed(2)
    );

    manualMonthSelectionRef.current = false;
    setActiveMonthId(targetId);
    setPaydayArrivalBanner({
      cycleKey,
      monthId: targetId,
      monthLabel,
      salary: payload.baseSalary,
      attijariBalance: finalBreakdown.attijari,
      totalSolde: totalSoldeAfter,
      cycleRange,
      status: 'credited',
    });
    setDismissedPaydayBannerCycle(null);

    playSuccessSound();
    triggerValidationBurst(
      lang === 'ar' ? `رسالة دخول الأجرة — ${monthLabel}` : `Salaire reçu — ${monthLabel}`,
      lang === 'ar'
        ? `+${formatMAD(payload.baseSalary, lang)} في التجاري (${formatMAD(finalBreakdown.attijari, lang)})`
        : `+${formatMAD(payload.baseSalary, lang)} crédité sur Attijari`,
      'emerald'
    );
    showFeedbackToast(
      'success',
      lang === 'ar'
        ? `تم تأكيد دخول الأجرة (${formatMAD(payload.baseSalary, lang)}) في حساب التجاري وبداية شهر ${monthLabel}!`
        : `Salaire (${formatMAD(payload.baseSalary, lang)}) crédité sur Attijari et mois ${monthLabel} activé !`
    );
    sendBrowserNotification(
      lang === 'ar' ? `💰 رسالة دخول الأجرة - ${monthLabel}` : `💰 Salaire reçu - ${monthLabel}`,
      lang === 'ar'
        ? `دخل مبلغ ${formatMAD(payload.baseSalary, lang)} في حساب التجاري وفا بنك وبدأ الشهر المالي الجديد (${cycleRange}).`
        : `${formatMAD(payload.baseSalary, lang)} crédité sur Attijariwafa Bank (${cycleRange}).`,
      '/pwa-192x192.png',
      { uniqueTag: true, severity: 'success', tier: financialTheme.tier }
    );
  };

  const handleApplyRollover = (
    targetYear: number,
    targetMonth: number,
    carriedAmount: number,
    unpaidDebts: number,
    destination: 'rehausser_salaire' | 'epargne_buffer' | 'smart_distribute' = 'rehausser_salaire'
  ) => {
    const targetMonthId = getMonthId(targetYear, targetMonth);
    setMonths((prev) => {
      const targetBudget = prev[targetMonthId] || createBlankMonth(targetYear, targetMonth);
      let newSalary = targetBudget.salary;
      const newItems: BudgetItem[] = [...targetBudget.items];

      if (carriedAmount > 0) {
        if (destination === 'rehausser_salaire') {
          newSalary = Number((targetBudget.salary + carriedAmount).toFixed(2));
        } else if (destination === 'smart_distribute') {
          const s50 = Number((carriedAmount * 0.5).toFixed(2));
          const f30 = Number((carriedAmount * 0.3).toFixed(2));
          const e20 = Number((carriedAmount * 0.2).toFixed(2));

          const foodIdx = newItems.findIndex((i) => i.isWeeklyFood || i.name.includes('التغذية'));
          if (foodIdx >= 0) {
            newItems[foodIdx] = {
              ...newItems[foodIdx],
              allocatedAmount: Number((newItems[foodIdx].allocatedAmount + f30).toFixed(2)),
            };
          }

          newItems.push({
            id: `smart-rollover-savings-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            name: lang === 'ar' ? `فائض مدخر مرحل (50%)` : `Épargne reportée (50%)`,
            category: 'debts_savings',
            allocatedAmount: s50,
            expenseType: 'variable',
            isPaid: false,
          });

          newItems.push({
            id: `smart-rollover-emergency-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            name: lang === 'ar' ? `طوارئ وشياطة مرحلة (20%)` : `Imprévus reportés (20%)`,
            category: 'occasions_luxuries',
            allocatedAmount: e20,
            expenseType: 'variable',
            isPaid: false,
          });
        } else {
          const existingBufferIdx = newItems.findIndex(
            (i) => i.name.includes('شياطة') || i.name.includes('ادخار') || i.name.toLowerCase().includes('épargne')
          );
          if (existingBufferIdx >= 0) {
            newItems[existingBufferIdx] = {
              ...newItems[existingBufferIdx],
              allocatedAmount: Number((newItems[existingBufferIdx].allocatedAmount + carriedAmount).toFixed(2)),
              notes: (newItems[existingBufferIdx].notes || '') + ` (+${carriedAmount} MAD ${lang === 'ar' ? 'فائض مرحل' : 'reporté'})`,
            };
          } else {
            newItems.push({
              id: `carried-savings-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              name: lang === 'ar' ? `فائض مدخر مرحل من شهر ${currentBudget.month}` : `Épargne reportée du mois ${currentBudget.month}`,
              category: 'debts_savings',
              allocatedAmount: carriedAmount,
              expenseType: 'variable',
              isPaid: false,
              notes: lang === 'ar' ? 'فائض تم ترحيله تلقائياً من الشهر السابق' : 'Surplus reporté automatiquement',
            });
          }
        }
      }

      if (unpaidDebts > 0) {
        newItems.push({
          id: `carried-debt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: lang === 'ar' ? `ديون متبقية مرحلة من شهر ${currentBudget.month}` : `Dettes reportées du mois ${currentBudget.month}`,
          category: 'debts_savings',
          allocatedAmount: unpaidDebts,
          expenseType: 'fixed',
          isPaid: false,
          notes: lang === 'ar' ? 'دين واجب السداد مرحل من الشهر السابق' : 'Dettes restantes à régler',
        });
      }

      const targetSpent = calculateTotalSpent(targetBudget.expenses);
      const nextBreakdown =
        newSalary !== targetBudget.salary
          ? applySalaryChangeToBreakdown(targetBudget, targetBudget.salary, newSalary, targetSpent)
          : targetBudget.soldeBreakdown;

      return {
        ...prev,
        [targetMonthId]: {
          ...targetBudget,
          salary: newSalary,
          items: newItems,
          soldeBreakdown: nextBreakdown,
          rolloverInfo: {
            fromMonthId: activeMonthId,
            carriedSavings: carriedAmount,
            unpaidDebts,
            destination,
            rolledAt: new Date().toISOString(),
          },
        },
      };
    });

    setActiveMonthId(targetMonthId);
    handleNavigateTab('envelopes');
  };

  const handleAddCategory = (newCat: CategoryMeta) => {
    setCategoriesMeta((prev) => {
      const catKey = newCat.key || newCat.id;
      if (prev.some((c) => (c.key || c.id) === catKey)) return prev;
      return [...prev, newCat];
    });
  };

  const handleSaveSecuritySettings = (enabled: boolean, newPinHash: string, biometrics: boolean) => {
    setIsLockEnabled(enabled);
    setPinHash(newPinHash);
    setBiometricsEnabled(biometrics);
    try {
      localStorage.setItem(STORAGE_KEY_LOCK_ENABLED, JSON.stringify(enabled));
      localStorage.setItem(STORAGE_KEY_PIN_HASH, newPinHash);
      localStorage.setItem(STORAGE_KEY_BIO_ENABLED, JSON.stringify(biometrics));
    } catch {}
  };

  const handleLockAppNow = () => {
    setShowLaunchAnimation(false);
    setIsLocked(true);
  };

  const handleUnlockApp = () => {
    setIsLocked(false);
    triggerLaunchAnimation();
  };

  const nextMonthBudget = useMemo(() => {
    const nextMonthTarget =
      currentBudget.month === 12
        ? { year: currentBudget.year + 1, month: 1 }
        : { year: currentBudget.year, month: currentBudget.month + 1 };
    return Object.values(months).find(
      (m) => m.year === nextMonthTarget.year && m.month === nextMonthTarget.month
    );
  }, [months, currentBudget.year, currentBudget.month]);

  const allGeneratedAlerts = useMemo(
    () => checkBudgetAlerts(currentBudget, currentDay, lang, nextMonthBudget),
    [currentBudget, currentDay, lang, nextMonthBudget]
  );

  const activeAlerts = useMemo(
    () =>
      allGeneratedAlerts.filter(
        (alert) => !readAlertSignatures.has(getAlertSignature(currentBudget.id, alert))
      ),
    [allGeneratedAlerts, readAlertSignatures, currentBudget.id]
  );

  const topAlertSeverity: 'high' | 'medium' | 'info' | 'none' = useMemo(() => {
    if (activeAlerts.length === 0) return 'none';
    if (activeAlerts.some((a) => a.severity === 'high')) return 'high';
    if (activeAlerts.some((a) => a.severity === 'medium')) return 'medium';
    return 'info';
  }, [activeAlerts]);

  const [topBarInteraction, setTopBarInteraction] = useState<TopBarInteractionSignal>({
    seq: 0,
    tone: 'teal',
  });
  const [appUpdateState, setAppUpdateState] = useState<AppUpdateState>(() => getAppUpdateState());
  useEffect(() => {
    return subscribeAppUpdateState(setAppUpdateState);
  }, []);
  const prevTabForBarRef = useRef<string>(currentTab);

  useEffect(() => {
    if (!feedbackToast) return;
    setTopBarInteraction((prev) => ({
      seq: prev.seq + 1,
      tone: feedbackToast.type === 'error' ? 'rose' : 'emerald',
    }));
  }, [feedbackToast]);

  useEffect(() => {
    if (!validationBurst) return;
    const toneMap: Record<string, TopBarTone> = {
      emerald: 'emerald',
      amber: 'amber',
      rose: 'rose',
      sky: 'sky',
    };
    setTopBarInteraction((prev) => ({
      seq: prev.seq + 1,
      tone: toneMap[validationBurst.tone || 'emerald'] || 'emerald',
    }));
  }, [validationBurst]);

  useEffect(() => {
    if (!saveNotification && !autoBackupNotification && !autoPdfNotification) return;
    setTopBarInteraction((prev) => ({
      seq: prev.seq + 1,
      tone: saveNotification ? 'emerald' : 'sky',
    }));
  }, [saveNotification, autoBackupNotification, autoPdfNotification]);

  useEffect(() => {
    if (prevTabForBarRef.current === currentTab) return;
    prevTabForBarRef.current = currentTab;
    setTopBarInteraction((prev) => ({ seq: prev.seq + 1, tone: 'teal' }));
  }, [currentTab]);

  const mobilePlatformLabel = (() => {
    if (typeof navigator === 'undefined') {
      return lang === 'ar' ? 'نسخة الهاتف المدمجة مفعلة' : 'Mode mobile actif';
    }
    const ua = navigator.userAgent || '';
    if (/iPhone|iPad|iPod/i.test(ua)) {
      return lang === 'ar' ? 'نسخة الهاتف (iOS) مفعلة' : 'Version Smartphone iOS active';
    }
    if (/Android/i.test(ua)) {
      return lang === 'ar' ? 'نسخة الهاتف الذكي (أندرويد) مفعلة' : 'Version Smartphone Android active';
    }
    return lang === 'ar' ? 'الواجهة المتجاوبة للهاتف مفعلة' : 'Affichage compact mobile actif';
  })();

  const remainingBalanceForLaunch = getBudgetRemainingBalance(contextualBudget);

  // Continuous live financial theme (app-wide colors + browser favicon + mobile theme-color)
  const financialTheme = useMemo(
    () => computeFinancialTheme(contextualBudget, lang),
    [contextualBudget, lang]
  );

  useEffect(() => {
    const badgeCount =
      activeAlerts.length > 0 ? activeAlerts.length : financialTheme.tier === 'critical' ? 1 : 0;
    applyDynamicFinancialThemeToDocument(financialTheme, darkMode, badgeCount);
  }, [financialTheme, darkMode, activeAlerts.length]);

  // Expressive sound & vibration on app opening / entering / unlocking
  const lastEntrySoundLaunchKeyRef = useRef<number>(-1);
  const entryFollowTimerRef = useRef<number | null>(null);
  const financialTierRef = useRef(financialTheme.tier);
  const seenAlertSigsRef = useRef<Set<string> | null>(null);
  const seenAlertsMonthRef = useRef<string>(currentBudget.id);
  const backgroundedAtRef = useRef<number | null>(null);
  const lastForegroundEntryAtRef = useRef<number>(0);

  useEffect(() => {
    return () => {
      if (entryFollowTimerRef.current !== null) {
        window.clearTimeout(entryFollowTimerRef.current);
        entryFollowTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    root.dataset.bgEnabled = visualPrefs.showPeriodBackground ? 'true' : 'false';
    root.dataset.allAnimations = visualPrefs.allAnimationsEnabled ? 'true' : 'false';
    root.dataset.navAnimations =
      visualPrefs.allAnimationsEnabled && visualPrefs.navigationAnimationsEnabled ? 'true' : 'false';
    root.dataset.microInteractions =
      visualPrefs.allAnimationsEnabled && visualPrefs.microInteractionsEnabled ? 'true' : 'false';
    saveStored(STORAGE_KEYS_NEW.visualPreferences, visualPrefs);
  }, [visualPrefs]);

  useEffect(() => {
    if (!visualPrefs.showPeriodBackground && isPureBackgroundMode) {
      setIsPureBackgroundMode(false);
    }
  }, [visualPrefs.showPeriodBackground, isPureBackgroundMode]);

  useEffect(() => {
    if (!isPureBackgroundMode) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsPureBackgroundMode(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isPureBackgroundMode]);

  useEffect(() => {
    if (isLocked || !showLaunchAnimation) return;
    if (lastEntrySoundLaunchKeyRef.current === launchAnimationKey) return;
    lastEntrySoundLaunchKeyRef.current = launchAnimationKey;
    lastForegroundEntryAtRef.current = Date.now();

    if (entryFollowTimerRef.current !== null) {
      window.clearTimeout(entryFollowTimerRef.current);
      entryFollowTimerRef.current = null;
    }

    const entryTier = financialTheme.tier;
    playFinancialEntrySound(entryTier, { deferIfBlocked: true });

    // If user is in healthy/balanced tier yet has high-severity unread bill/envelope alerts, follow with a crisp alert ring
    const hasHighUnread = activeAlerts.some((a) => a.severity === 'high');
    if (
      hasHighUnread &&
      (entryTier === 'prosperous' || entryTier === 'balanced' || entryTier === 'moderate')
    ) {
      entryFollowTimerRef.current = window.setTimeout(() => {
        entryFollowTimerRef.current = null;
        playNotificationRingtoneByState({
          severity: 'high',
          tier: entryTier,
          deferIfBlocked: false,
        });
      }, 1950);
    }
  }, [isLocked, showLaunchAnimation, launchAnimationKey, financialTheme.tier, activeAlerts]);

  // Re-trigger entry chime + haptic when reopening from background on phone
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        backgroundedAtRef.current = Date.now();
        return;
      }
      if (document.visibilityState === 'visible') {
        const leftAt = backgroundedAtRef.current;
        backgroundedAtRef.current = null;
        const now = Date.now();
        if (
          isLocked ||
          !leftAt ||
          now - leftAt < 3000 ||
          now - lastForegroundEntryAtRef.current < 4500
        ) {
          return;
        }
        lastForegroundEntryAtRef.current = now;
        const entryTier = financialTierRef.current;
        playFinancialEntrySound(entryTier, { deferIfBlocked: true });
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [isLocked]);

  // Emit expressive alert/chime when live financial tier shifts during session
  useEffect(() => {
    const prevTier = financialTierRef.current;
    const nextTier = financialTheme.tier;
    if (prevTier === nextTier) return;
    financialTierRef.current = nextTier;

    const order: Record<typeof nextTier, number> = {
      prosperous: 4,
      balanced: 3,
      moderate: 2,
      caution: 1,
      critical: 0,
    };
    if (order[nextTier] < order[prevTier]) {
      playNotificationRingtoneByState({
        severity: nextTier === 'critical' ? 'high' : nextTier === 'caution' ? 'medium' : 'info',
        tier: nextTier,
      });
    } else if (order[nextTier] > order[prevTier]) {
      playGuidanceCueSound('positive');
    }
  }, [financialTheme.tier]);

  // Emit expressive notification ringtone whenever new unread BudgetAlerts appear mid-session
  useEffect(() => {
    const currentSigs = activeAlerts.map((a) => getAlertSignature(currentBudget.id, a));
    if (seenAlertSigsRef.current === null || seenAlertsMonthRef.current !== currentBudget.id) {
      seenAlertsMonthRef.current = currentBudget.id;
      seenAlertSigsRef.current = new Set(currentSigs);
      return;
    }
    const newlyTriggered = activeAlerts.filter(
      (a) =>
        a.severity !== 'success' &&
        !seenAlertSigsRef.current!.has(getAlertSignature(currentBudget.id, a))
    );
    currentSigs.forEach((sig) => seenAlertSigsRef.current!.add(sig));

    if (newlyTriggered.length > 0) {
      const topSeverity = newlyTriggered.some((a) => a.severity === 'high')
        ? 'high'
        : newlyTriggered.some((a) => a.severity === 'medium')
        ? 'medium'
        : 'info';
      playNotificationRingtoneByState({
        severity: topSeverity,
        tier: financialTheme.tier,
        deferIfBlocked: true,
      });
    }
  }, [activeAlerts, currentBudget.id, financialTheme.tier]);

  const hasAnyModalOpen =
    isAddExpenseOpen ||
    isAddItemOpen ||
    isEditSalaryOpen ||
    isDuplicateMonthOpen ||
    isExportImportOpen ||
    isPaydayModalOpen ||
    isRolloverModalOpen ||
    isShareAppModalOpen ||
    isAddCustomEnvelopeModalOpen ||
    isPdfModalOpen ||
    isSecurityModalOpen ||
    isSearchModalOpen ||
    isSidebarMenuOpen ||
    isQuickClassifiedOpen ||
    isSyncModalOpen ||
    isNotificationsOpen ||
    isAdvisorOpen ||
    isPaydayDistModalOpen ||
    isTransferSurplusOpen ||
    isScheduledExpensesOpen ||
    isAutoFixedOpen ||
    isSettingsModalOpen ||
    isReconciliationOpen ||
    isForecastModalOpen ||
    isEmergencyModeOpen ||
    isEditWeeksModalOpen ||
    isShortcutsModalOpen ||
    isEditExpenseModalOpen ||
    isMonthManagerOpen ||
    isPaydayArrivalOpen ||
    isPacingModalOpen ||
    isPptModalOpen ||
    isSmartToolsOpen ||
    isSavingsSimulatorOpen ||
    isAccountsModalOpen ||
    isAutoRulesModalOpen ||
    workspaceModal.isOpen ||
    Boolean(activeAdvisorInsight) ||
    Boolean(ringingTask);

  // Sync pending tasks count & watch scheduled daily task alarms (notification + ringtone)
  useEffect(() => {
    const syncPending = () => {
      const list = loadStored<ManualDailyTask[]>(
        STORAGE_KEYS_NEW.manualTasks,
        DEFAULT_MANUAL_DAILY_TASKS
      );
      setPendingTasksCount(Array.isArray(list) ? list.filter((t) => !t.done).length : 0);
    };

    const checkDueTaskAlarms = () => {
      if (isLocked || ringingTaskRef.current) return;
      const list = loadStored<ManualDailyTask[]>(
        STORAGE_KEYS_NEW.manualTasks,
        DEFAULT_MANUAL_DAILY_TASKS
      );
      if (!Array.isArray(list) || list.length === 0) return;

      const now = new Date();
      const todayStr = formatToDateStr(now);
      const nowMins = now.getHours() * 60 + now.getMinutes();
      const nowMs = now.getTime();

      const dueTask = list.find((task) => {
        if (task.done) return false;
        if (task.notifyEnabled === false) return false;

        if (task.snoozedUntil && nowMs >= task.snoozedUntil) {
          return true;
        }

        if (!task.timeLabel) return false;
        if (task.lastTriggeredDate === todayStr) return false;

        const m = task.timeLabel.trim().match(/^(\d{1,2}):(\d{2})$/);
        if (!m) return false;
        const h = parseInt(m[1], 10);
        const min = parseInt(m[2], 10);
        if (h < 0 || h > 23 || min < 0 || min > 59) return false;
        const taskMins = h * 60 + min;

        // Fire when exact minute hits or within a 90-minute catch-up window today
        return nowMins >= taskMins && nowMins - taskMins <= 90;
      });

      if (!dueTask) return;

      const updated = list.map((t) =>
        t.id === dueTask.id
          ? { ...t, lastTriggeredDate: todayStr, snoozedUntil: undefined }
          : t
      );
      saveStored(STORAGE_KEYS_NEW.manualTasks, updated);
      try {
        window.dispatchEvent(new CustomEvent(MANUAL_TASKS_EVENT));
      } catch {}

      playTaskAlarmRingtone(dueTask.ringtoneStyle || 'classic_bell', true);
      vibratePhone([220, 100, 260, 120, 220]);

      if (
        typeof window !== 'undefined' &&
        'Notification' in window &&
        Notification.permission === 'granted'
      ) {
        try {
          new Notification(
            lang === 'ar' ? `⏰ تذكير مهمة: ${dueTask.title}` : `⏰ Rappel : ${dueTask.title}`,
            {
              body:
                dueTask.note ||
                (dueTask.timeLabel
                  ? `${lang === 'ar' ? 'الموعد المحدد:' : 'Heure :'} ${dueTask.timeLabel}`
                  : undefined),
              icon: '/icon.svg?v=5',
              tag: `task-alarm-${dueTask.id}`,
            }
          );
        } catch {}
      }

      setRingingTask(dueTask);
    };

    syncPending();
    checkDueTaskAlarms();

    const intervalId = window.setInterval(checkDueTaskAlarms, 15000);
    window.addEventListener(MANUAL_TASKS_EVENT, syncPending);
    window.addEventListener('storage', syncPending);
    window.addEventListener('focus', checkDueTaskAlarms);
    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener(MANUAL_TASKS_EVENT, syncPending);
      window.removeEventListener('storage', syncPending);
      window.removeEventListener('focus', checkDueTaskAlarms);
    };
  }, [isLocked, lang]);

  // Automatic Payday Arrival Detection & New Financial Month Lifecycle
  const confirmPaydayRef = useRef(handleConfirmPaydayArrival);
  confirmPaydayRef.current = handleConfirmPaydayArrival;

  useEffect(() => {
    if (isLocked || !paydaySettings.autoDetectOnLaunch) return;

    const todayStr = liveTodayStr;
    const liveYr = liveTodayDate.getFullYear();
    const liveMo = liveTodayDate.getMonth() + 1;
    const liveMonthId = getMonthId(liveYr, liveMo);
    const nextMo = liveMo === 12 ? 1 : liveMo + 1;
    const nextYr = liveMo === 12 ? liveYr + 1 : liveYr;
    const nextMonthId = getMonthId(nextYr, nextMo);

    // Ensure today's active period exists and collect candidates in priority order
    const ensured = ensureFinancialPeriodForDate(months, liveTodayDate, activeMonthId);
    const candidates: MonthBudget[] = [];
    const seenCandidateIds = new Set<string>();
    const pushCandidate = (cand?: MonthBudget | null) => {
      if (!cand || seenCandidateIds.has(cand.id)) return;
      seenCandidateIds.add(cand.id);
      candidates.push(cand);
    };

    if (ensured.createdMonth) pushCandidate(ensured.createdMonth);
    pushCandidate(months[ensured.targetMonthId]);
    pushCandidate(months[todayBudgetId]);
    pushCandidate(months[nextMonthId]);
    pushCandidate(months[liveMonthId]);

    const matchedCandidate = candidates.find((cand) => {
      if ((cand.expenses || []).length > 0 && paydaySettings.arrivalMode === 'auto') {
        return false; // Never auto-overwrite an already-active spent month automatically
      }
      if (cand.paydayArrivalState) return false;
      const cycleKey = buildPaydayCycleKey(cand);
      if ((cand.paydayCreditedCycles || []).includes(cycleKey)) return false;

      const bounds = getBudgetCycleBounds(cand, liveTodayDate);
      if (todayStr < bounds.startDate || todayStr > bounds.endDate) return false;
      const startMs = parseDateStrLocal(bounds.startDate).getTime();
      const todayMs = parseDateStrLocal(todayStr).getTime();
      const daysSinceStart = Math.round((todayMs - startMs) / (1000 * 60 * 60 * 24));
      return daysSinceStart >= 0 && daysSinceStart <= 4;
    });

    if (!matchedCandidate) return;
    const cycleKey = buildPaydayCycleKey(matchedCandidate);
    if (paydaySettings.lastPromptedCycleKey === cycleKey) return;

    const endedB = getPreviousExistingMonthBudget(months, matchedCandidate.id);
    const analysis = analyzeEndedPeriodForPayday(
      endedB,
      matchedCandidate.salary,
      matchedCandidate.items,
      lang
    );

    if (paydaySettings.arrivalMode === 'auto') {
      const updatedItems = matchedCandidate.items.map((it) => {
        const rec = analysis.envelopeRecommendations.find((r) => r.item.id === it.id);
        const amt =
          paydaySettings.autoApplyEndedPeriodSuggestions && rec
            ? rec.recommendedAllocated
            : it.allocatedAmount;
        return {
          ...it,
          allocatedAmount: amt,
          percentage:
            matchedCandidate.salary > 0
              ? Number(((amt / matchedCandidate.salary) * 100).toFixed(2))
              : it.percentage,
          ...(it.isWeeklyFood ? { weeklyAllocation: splitTotalEvenlyInto4(amt) } : {}),
        };
      });

      confirmPaydayRef.current({
        targetYear: matchedCandidate.year,
        targetMonth: matchedCandidate.month,
        baseSalary: matchedCandidate.salary,
        paydayStartDay: matchedCandidate.paydayStartDay || 1,
        paydayCycleDirection: matchedCandidate.paydayCycleDirection || 'starts_on_payday',
        customCycleStartDate: matchedCandidate.customCycleStartDate,
        customCycleEndDate: matchedCandidate.customCycleEndDate,
        mode: 'auto',
        rolloverAction:
          analysis.remainingSurplus > 0
            ? paydaySettings.defaultRolloverAction || analysis.recommendedRolloverAction
            : 'fresh_salary_only',
        carriedSurplus: analysis.remainingSurplus,
        unpaidDebts: analysis.unpaidDebts,
        previousMonthId: endedB?.id,
        updatedItems,
        saveSettings: { ...paydaySettings, lastPromptedCycleKey: cycleKey },
      });
    } else {
      // 'suggested' or 'manual': activate the new financial month across Today/Week/Month and show Payday Arrival banner
      if (!months[matchedCandidate.id]) {
        setMonths((prev) =>
          prev[matchedCandidate.id] ? prev : { ...prev, [matchedCandidate.id]: matchedCandidate }
        );
      }
      if (!manualMonthSelectionRef.current && activeMonthId !== matchedCandidate.id) {
        setActiveMonthId(matchedCandidate.id);
      }

      const mLabel = getMonthLabel(matchedCandidate.year, matchedCandidate.month, lang);
      const previewDep = depositSalaryToAttijariBreakdown({
        endedBudget: endedB,
        baseSalary: matchedCandidate.salary,
        carriedSurplus: analysis.remainingSurplus,
        rolloverAction:
          analysis.remainingSurplus > 0
            ? paydaySettings.defaultRolloverAction || analysis.recommendedRolloverAction
            : 'fresh_salary_only',
      });
      setPaydaySettings((prev) => ({ ...prev, lastPromptedCycleKey: cycleKey }));
      setPaydayArrivalBanner({
        cycleKey,
        monthId: matchedCandidate.id,
        monthLabel: mLabel,
        salary: matchedCandidate.salary,
        attijariBalance: previewDep.soldeBreakdown.attijari,
        totalSolde: previewDep.effectiveTotalBudget,
        cycleRange: getBudgetCycleRangeLabel(matchedCandidate, lang),
        status: 'pending',
      });
      setPaydayArrivalTargetMonthId(matchedCandidate.id);
      sendBrowserNotification(
        lang === 'ar' ? `💰 رسالة دخول الأجرة - ${mLabel}` : `💰 Jour de paie - ${mLabel}`,
        lang === 'ar'
          ? `حان موعد دخول الأجرة (${formatMAD(matchedCandidate.salary, lang)}) في التجاري وبداية الشهر المالي الجديد.`
          : `Validez la réception du salaire (${formatMAD(matchedCandidate.salary, lang)}) sur Attijari.`,
        '/pwa-192x192.png',
        { uniqueTag: true, severity: 'info', tier: financialTheme.tier }
      );
    }
  }, [
    isLocked,
    paydaySettings,
    months,
    todayBudgetId,
    activeMonthId,
    contextualBudget,
    liveTodayStr,
    liveTodayDate,
    paydayResyncNonce,
    lang,
    financialTheme.tier,
  ]);

  // Smart Companion is strictly on-demand (zero unsolicited auto-popups or top walking banners)

  const handleCompleteRingingTask = (taskId: string) => {
    const list = loadStored<ManualDailyTask[]>(
      STORAGE_KEYS_NEW.manualTasks,
      DEFAULT_MANUAL_DAILY_TASKS
    );
    const target = list.find((t) => t.id === taskId);
    const next = list.map((t) =>
      t.id === taskId ? { ...t, done: true, snoozedUntil: undefined } : t
    );
    saveStored(STORAGE_KEYS_NEW.manualTasks, next);
    try {
      window.dispatchEvent(new CustomEvent(MANUAL_TASKS_EVENT));
    } catch {}
    setRingingTask(null);
    if (target) {
      triggerValidationBurst(
        lang === 'ar' ? 'تم إنجاز المهمة' : 'Tâche terminée',
        target.title,
        'emerald'
      );
    }
  };

  const handleSnoozeRingingTask = (taskId: string, minutes: number = 10) => {
    const list = loadStored<ManualDailyTask[]>(
      STORAGE_KEYS_NEW.manualTasks,
      DEFAULT_MANUAL_DAILY_TASKS
    );
    const next = list.map((t) =>
      t.id === taskId
        ? {
            ...t,
            snoozedUntil: Date.now() + minutes * 60000,
            lastTriggeredDate: undefined,
          }
        : t
    );
    saveStored(STORAGE_KEYS_NEW.manualTasks, next);
    try {
      window.dispatchEvent(new CustomEvent(MANUAL_TASKS_EVENT));
    } catch {}
    setRingingTask(null);
    showFeedbackToast(
      'success',
      lang === 'ar'
        ? `تم تأجيل التذكير لمدة ${minutes} دقائق`
        : `Rappel reporté de ${minutes} min`
    );
  };

  return (
    <div
      style={{ backgroundColor: 'var(--fin-canvas-bg)' }}
      className="min-h-[100dvh] flex flex-col overflow-x-clip text-slate-900 dark:text-slate-100 font-sans relative transition-colors duration-500"
    >
      {/* Variable & Verified Launch Animation on Every App Opening */}
      <AppLaunchAnimation
        isVisible={
          showLaunchAnimation &&
          !isLocked &&
          visualPrefs.allAnimationsEnabled &&
          visualPrefs.launchAnimationEnabled
        }
        launchKey={launchAnimationKey}
        monthLabel={getMonthLabel(contextualBudget.year, contextualBudget.month, lang)}
        envelopesCount={contextualBudget.items.length}
        remainingBalance={remainingBalanceForLaunch}
        financialTheme={financialTheme}
        lang={lang}
        onComplete={() => setShowLaunchAnimation(false)}
      />
      {/* Full-Screen Animated Realistic Nature & Wildlife Background Layer (Shown unless deleted in Settings) */}
      {visualPrefs.showPeriodBackground && (
        <PeriodBackgroundArt
          budget={contextualBudget}
          previousBudget={null}
          financialTheme={financialTheme}
          darkMode={darkMode}
          isPureBackgroundMode={isPureBackgroundMode}
          motionEnabled={visualPrefs.allAnimationsEnabled && visualPrefs.backgroundMotionEnabled}
          referenceDate={liveTodayDate}
          lang={lang}
        />
      )}

      {/* Foreground App Interface Wrapper (Hidden cleanly in Pure Background Mode to reveal animated wildlife scene) */}
      <div
        aria-hidden={isPureBackgroundMode}
        className={`relative z-10 flex-1 flex flex-col transition-opacity duration-300 ${
          isPureBackgroundMode ? 'opacity-0 pointer-events-none select-none' : 'opacity-100'
        }`}
      >
      {/* Top Bar with Language Toggle & 3-Zone Contract */}
      <TopBar
        financialTheme={financialTheme}
        currentTab={currentTab}
        onTabChange={handleNavigateTab}
        onOpenAddExpense={() => setIsQuickClassifiedOpen(true)}
        onOpenExportImport={() => setIsExportImportOpen(true)}
        onOpenPdfReport={() => setIsPdfModalOpen(true)}
        onOpenShareApp={() => setIsShareAppModalOpen(true)}
        onOpenSyncModal={() => openSyncModal('sheets')}
        onOpenGitHubSync={() => openSyncModal('github')}
        onToggleLiteMode={() => handleToggleViewMode(viewMode === 'desktop' ? 'mobile' : 'desktop')}
        isLiteMode={isLiteMode}
        viewMode={viewMode}
        onToggleViewMode={handleToggleViewMode}
        darkMode={darkMode}
        themePreference={themePreference}
        onToggleDarkMode={handleCycleThemeMode}
        lang={lang}
        onToggleLanguage={toggleLanguage}
        onOpenMenu={() => setIsSidebarMenuOpen(true)}
        onOpenSearch={() => setIsSearchModalOpen(true)}
        onOpenSecurity={() => setIsSecurityModalOpen(true)}
        onLockNow={handleLockAppNow}
        isLockEnabled={isLockEnabled}
        onSaveData={handleExplicitSaveData}
        alertsCount={activeAlerts.length}
        alertSeverity={topAlertSeverity}
        interactionSignal={topBarInteraction}
        onOpenNotifications={() => setIsNotificationsOpen(true)}
        onOpenAdvisor={() => setIsAdvisorOpen(true)}
        onOpenPaydayDistribution={() => setIsPaydayDistModalOpen(true)}
        onOpenSettings={() => setIsSettingsModalOpen(true)}
        onOpenReconciliation={() => setIsReconciliationOpen(true)}
        onOpenPacingAdvice={() => setIsPacingModalOpen(true)}
        onOpenPptReport={() => setIsPptModalOpen(true)}
        onOpenSmartTools={() => openSmartTools()}
        soundSettings={soundSettings}
        onToggleSound={handleToggleSound}
        showPeriodBackground={visualPrefs.showPeriodBackground}
        isPureBackgroundMode={isPureBackgroundMode}
        todayDateStr={liveTodayStr}
        onTogglePureBackground={() => {
          if (visualPrefs.showPeriodBackground) {
            setIsPureBackgroundMode((v) => !v);
          }
        }}
        appUpdateAvailable={appUpdateState.needRefresh}
      />

      {/* Compact Top Salary Consumption Tracker + Large Remaining Balance + Remaining Days */}
      <SalaryConsumptionTopBar
        budget={contextualBudget}
        lang={lang}
        referenceDate={liveTodayDate}
        onOpenEditSalary={() => setIsEditSalaryOpen(true)}
        onOpenPaydayCycle={() => setIsPaydayModalOpen(true)}
        onOpenPacingAdvice={() => setIsPacingModalOpen(true)}
        onOpenFundingTransfer={() => handleOpenAccounts('funding')}
      />

      {/* Payday Arrival Message Banner (رسالة دخول الأجرة) */}
      {paydayArrivalBanner &&
        dismissedPaydayBannerCycle !== paydayArrivalBanner.cycleKey && (
          <div className="no-print mx-auto w-full max-w-7xl px-3 sm:px-6 pt-2.5 z-30">
            <div
              className={`rounded-2xl border p-3 sm:px-4 sm:py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm ${
                paydayArrivalBanner.status === 'credited'
                  ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800 text-emerald-950 dark:text-emerald-100'
                  : 'bg-sky-50 dark:bg-sky-950/40 border-sky-300 dark:border-sky-800 text-sky-950 dark:text-sky-100'
              }`}
            >
              <div className="flex items-start sm:items-center gap-3 min-w-0">
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                    paydayArrivalBanner.status === 'credited'
                      ? 'bg-emerald-600 text-white'
                      : 'bg-sky-600 text-white'
                  }`}
                >
                  <Landmark className="w-5 h-5" />
                </div>
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs sm:text-sm font-black">
                      {paydayArrivalBanner.status === 'credited'
                        ? lang === 'ar'
                          ? `رسالة دخول الأجرة: بدأ شهر ${paydayArrivalBanner.monthLabel}`
                          : `Salaire crédité : ${paydayArrivalBanner.monthLabel} actif`
                        : lang === 'ar'
                        ? `رسالة دخول الأجرة: حان صب أجرة ${paydayArrivalBanner.monthLabel}`
                        : `Arrivée du salaire : ${paydayArrivalBanner.monthLabel}`}
                    </span>
                    <span className="text-[11px] font-mono tabular-nums px-2 py-0.5 rounded-lg bg-white/80 dark:bg-slate-900/70 border border-black/10 dark:border-white/10 font-bold">
                      {paydayArrivalBanner.cycleRange}
                    </span>
                  </div>
                  <p className="text-xs opacity-90 font-mono tabular-nums">
                    {paydayArrivalBanner.status === 'credited'
                      ? lang === 'ar'
                        ? `تم صب +${formatMAD(paydayArrivalBanner.salary, lang)} في حساب التجاري (${formatMAD(paydayArrivalBanner.attijariBalance, lang)}) · الرصيد الإجمالي: ${formatMAD(paydayArrivalBanner.totalSolde, lang)}`
                        : `+${formatMAD(paydayArrivalBanner.salary, lang)} sur Attijari (${formatMAD(paydayArrivalBanner.attijariBalance, lang)}) · Solde : ${formatMAD(paydayArrivalBanner.totalSolde, lang)}`
                      : lang === 'ar'
                      ? `مبلغ الأجرة ${formatMAD(paydayArrivalBanner.salary, lang)} جاهز للصب في حساب التجاري وتحديث الأظرفة تلقائياً أو يدوياً.`
                      : `${formatMAD(paydayArrivalBanner.salary, lang)} prêt à être crédité sur Attijariwafa Bank.`}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0 justify-end">
                <button
                  type="button"
                  onClick={() => openPaydayArrivalForMonth(paydayArrivalBanner.monthId)}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold transition-colors cursor-pointer whitespace-nowrap flex items-center gap-1.5"
                >
                  <Calendar className="w-3.5 h-3.5" />
                  <span>
                    {paydayArrivalBanner.status === 'credited'
                      ? lang === 'ar'
                        ? 'مراجعة وتعديل التوزيع'
                        : 'Ajuster répartition'
                      : lang === 'ar'
                      ? 'تأكيد دخول الأجرة والصب في التجاري'
                      : 'Valider & créditer Attijari'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setDismissedPaydayBannerCycle(paydayArrivalBanner.cycleKey)}
                  aria-label={lang === 'ar' ? 'إغلاق' : 'Fermer'}
                  className="p-2 rounded-xl hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        )}

      {/* Mobile Device Active Status Bar (Shown only on secondary tabs) */}
      {isMobileUser &&
        !isLiteMode &&
        currentTab !== 'today' &&
        currentTab !== 'week' &&
        currentTab !== 'month' &&
        currentTab !== 'home' && (
        <div className="fin-primary-gradient text-white text-[11px] px-3 sm:px-4 py-1.5 flex items-center justify-between no-print shadow-xs z-30">
          <div className="flex items-center gap-1.5 font-bold">
            <Smartphone className="w-3.5 h-3.5 text-white/85" />
            <span>{mobilePlatformLabel}</span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleToggleViewMode(isLiteMode ? 'desktop' : 'mobile')}
              className="px-2.5 py-0.5 rounded-lg bg-white/20 hover:bg-white/30 text-[10px] font-bold text-white transition-colors cursor-pointer"
            >
              {isLiteMode
                ? (lang === 'ar' ? 'الوضع الكامل 💻' : 'Mode complet 💻')
                : (lang === 'ar' ? 'عرض الهاتف السريع ⚡' : 'Mode Mobile ⚡')}
            </button>
          </div>
        </div>
      )}

      {/* Horizon Switcher Stats */}
      {(() => {
        const normalizedHorizon: TimeHorizon =
          currentTab === 'week' ? 'week' : currentTab === 'month' ? 'month' : 'today';
        const isHorizonTab =
          currentTab === 'today' ||
          currentTab === 'week' ||
          currentTab === 'month' ||
          currentTab === 'home';
        const todayDateStr = liveTodayStr;
        const todayExpCount = getTodayExpenses(todayBudget, todayDateStr).length;
        const weekActiveInfo = getActiveFinancialWeek(contextualBudget, lang, liveTodayDate);
        const weekExpCount = getWeekExpenses(
          contextualBudget,
          weekActiveInfo.activeWeek.weekNumber
        ).length;
        const monthExpCount = (contextualBudget.expenses || []).length;

        const switcherElement = (compactMode: boolean) => (
          <HorizonSwitcherBar
            activeHorizon={normalizedHorizon}
            onSelectHorizon={(h) => handleNavigateTab(h)}
            monthLabel={getMonthLabel(contextualBudget.year, contextualBudget.month, lang)}
            weekNumber={weekActiveInfo.activeWeek.weekNumber}
            todayExpenseCount={todayExpCount}
            weekExpenseCount={weekExpCount}
            monthExpenseCount={monthExpCount}
            lang={lang}
            compact={compactMode}
          />
        );

        const renderTodayView = (compactMode: boolean) => (
          <TodayView
            todayBudget={todayBudget}
            monthBudget={todayBudget}
            activeMonthId={activeMonthId}
            allMonths={months}
            categoriesMeta={categoriesMeta}
            shortcuts={allShortcuts}
            onAddExpense={handleAddExpense}
            onDeleteExpense={handleDeleteExpense}
            onEditExpense={(exp) => {
              setEditingExpense(exp);
              setIsEditExpenseModalOpen(true);
            }}
            onOpenAddExpense={() => setIsQuickClassifiedOpen(true)}
            onOpenBankWithdrawal={() => handleOpenAccounts('bank_to_envelope')}
            onOpenFundingTransfer={() => handleOpenAccounts('funding')}
            onOpenAccountsModal={() => handleOpenAccounts('balances')}
            onOpenReconciliation={() => setIsReconciliationOpen(true)}
            onOpenShortcutsManager={() => setIsShortcutsModalOpen(true)}
            onOpenAvatarSpotlight={handleOpenAvatarSpotlight}
            onTaskCompletedBurst={(taskTitle) =>
              triggerValidationBurst(
                lang === 'ar' ? 'تم إنجاز المهمة' : 'Tâche terminée',
                taskTitle,
                'emerald'
              )
            }
            onBasketPurchaseBurst={(title, subtitle) =>
              triggerValidationBurst(title, subtitle, 'emerald')
            }
            onSelectMonth={handleSelectMonth}
            onOpenMonthManager={() => setIsMonthManagerOpen(true)}
            onSwitchHorizon={(h) => handleNavigateTab(h)}
            onNavigateTab={handleNavigateTab}
            onOpenShareApp={() => setIsShareAppModalOpen(true)}
            financialTheme={financialTheme}
            liveTodayStr={liveTodayStr}
            lang={lang}
            compact={compactMode}
          />
        );

        const renderWeekView = (compactMode: boolean) => (
          <WeekView
            currentBudget={currentBudget}
            categoriesMeta={categoriesMeta}
            onAddExpense={handleAddExpense}
            onDeleteExpense={handleDeleteExpense}
            onEditExpense={(exp) => {
              setEditingExpense(exp);
              setIsEditExpenseModalOpen(true);
            }}
            onOpenAddExpense={() => setIsQuickClassifiedOpen(true)}
            onOpenEditWeeks={() => setIsEditWeeksModalOpen(true)}
            onOpenAccountsModal={() => handleOpenAccounts('balances')}
            onNavigateToTab={handleNavigateTab}
            onTransferBetweenEnvelopes={handleTransferBetweenEnvelopes}
            onAdvanceWeeklyFoodBudget={handleAdvanceWeeklyFoodBudget}
            onOpenTransferForTarget={(itemId) => {
              setTransferInitialItemId(undefined);
              setTransferInitialTargetItemId(itemId);
              setIsTransferSurplusOpen(true);
            }}
            onOpenPaydayDistribution={() => setIsPaydayDistModalOpen(true)}
            onOpenAvatarSpotlight={handleOpenAvatarSpotlight}
            liveTodayStr={liveTodayStr}
            lang={lang}
            compact={compactMode}
          />
        );

        const activeNavAnimClass =
          !visualPrefs.allAnimationsEnabled || !visualPrefs.navigationAnimationsEnabled
            ? ''
            : visualPrefs.navigationAnimationStyle === 'zoom_depth'
            ? 'nav-anim-zoom'
            : visualPrefs.navigationAnimationStyle === 'card_flip'
            ? 'nav-anim-flip'
            : tabNavDirection === 'backward'
            ? 'nav-anim-slide-backward'
            : 'nav-anim-slide-forward';

        if (isLiteMode && isHorizonTab) {
          return (
            <main className="relative z-10 flex-1 w-full max-w-xl mx-auto px-2.5 sm:px-4 py-2.5 pb-24 space-y-3">
              {switcherElement(true)}
              <div key={currentTab} className={activeNavAnimClass}>
                {(currentTab === 'today' || currentTab === 'home') && renderTodayView(true)}
                {currentTab === 'week' && renderWeekView(true)}
                {currentTab === 'month' && (
                  <LiteAppView
                    currentBudget={currentBudget}
                    activeMonthId={activeMonthId}
                    allMonths={months}
                    categoriesMeta={categoriesMeta}
                    goals={goals}
                    onSelectMonth={handleSelectMonth}
                    onOpenMonthManager={() => setIsMonthManagerOpen(true)}
                    onOpenEditSalary={() => setIsEditSalaryOpen(true)}
                    onOpenDuplicateMonth={() => setIsDuplicateMonthOpen(true)}
                    onOpenPaydayModal={() => setIsPaydayModalOpen(true)}
                    onOpenRolloverModal={() => setIsRolloverModalOpen(true)}
                    onAddExpense={handleAddExpense}
                    onToggleItemPaid={handleToggleItemPaid}
                    onOpenAddExpense={() => setIsQuickClassifiedOpen(true)}
                    onSaveData={handleExplicitSaveData}
                    onDeleteExpense={handleDeleteExpense}
                    onEditExpense={(exp) => {
                      setEditingExpense(exp);
                      setIsEditExpenseModalOpen(true);
                    }}
                    onSwitchToFullApp={() => handleToggleViewMode('desktop')}
                    onNavigateToTab={handleNavigateTab}
                    onOpenSyncModal={() => setIsSyncModalOpen(true)}
                    onOpenReconciliation={() => setIsReconciliationOpen(true)}
                    onOpenAdvisor={() => setIsAdvisorOpen(true)}
                    onOpenGoals={() => handleNavigateTab('goals')}
                    onOpenPaydayDistribution={() => setIsPaydayDistModalOpen(true)}
                    onOpenWeeklyFood={() => handleNavigateTab('weekly-food')}
                    onOpenCalendar={() => handleNavigateTab('daily')}
                    onOpenAnalytics={() => handleNavigateTab('annual')}
                    onOpenPdfReport={() => setIsPdfModalOpen(true)}
                    onOpenExportImport={() => setIsExportImportOpen(true)}
                    onOpenSettings={() => setIsSettingsModalOpen(true)}
                    onOpenAddEnvelope={() => setIsAddCustomEnvelopeModalOpen(true)}
                    onEditEnvelope={(item) => {
                      setEditingItem(item);
                      setAddItemCategory(item.category);
                      setIsAddItemOpen(true);
                    }}
                    onOpenNotifications={() => setIsNotificationsOpen(true)}
                    alertsCount={activeAlerts.length}
                    onOpenSmartTools={openSmartTools}
                    onOpenPptReport={() => setIsPptModalOpen(true)}
                    onOpenInvoice={() => handleNavigateTab('invoice')}
                    onOpenShareApp={() => setIsShareAppModalOpen(true)}
                    onOpenAccountsModal={() => handleOpenAccounts('balances')}
                    onOpenBankWithdrawal={() => handleOpenAccounts('bank_to_envelope')}
                    onOpenFundingTransfer={() => handleOpenAccounts('funding')}
                    onOpenWorkspaceDetails={handleOpenWorkspaceDetails}
                    onOpenAvatarSpotlight={handleOpenAvatarSpotlight}
                    onTaskCompletedBurst={(taskTitle) =>
                      triggerValidationBurst(
                        lang === 'ar' ? 'تم إنجاز المهمة' : 'Tâche terminée',
                        taskTitle,
                        'emerald'
                      )
                    }
                    onOpenSavingsSimulator={() => setIsSavingsSimulatorOpen(true)}
                    onReplayLaunchAnimation={triggerLaunchAnimation}
                    onOpenMenu={() => setIsSidebarMenuOpen(true)}
                    onTransferBetweenEnvelopes={handleTransferBetweenEnvelopes}
                    onAdvanceWeeklyFoodBudget={handleAdvanceWeeklyFoodBudget}
                    onOpenTransferForTarget={(itemId) => {
                      setTransferInitialItemId(undefined);
                      setTransferInitialTargetItemId(itemId);
                      setIsTransferSurplusOpen(true);
                    }}
                    financialTheme={financialTheme}
                    liveTodayStr={liveTodayStr}
                    lang={lang}
                  />
                )}
              </div>
            </main>
          );
        }

        return (
        <div className="relative z-10 flex-1 flex flex-col w-full max-w-[1440px] mx-auto">
          <div className="flex-1 min-w-0 flex flex-col">
            {/* Month Navigator & Financial Metrics Strip (Shown on secondary tabs; Horizon switcher shown on Today / Week / Month) */}
            {!isHorizonTab ? (
              <div className="no-print space-y-2.5">
                <MonthHeader
                  currentBudget={currentBudget}
                  onSelectMonth={handleSelectMonth}
                  onOpenEditSalary={() => setIsEditSalaryOpen(true)}
                  onOpenDuplicateMonth={() => setIsDuplicateMonthOpen(true)}
                  onOpenPaydayModal={() => setIsPaydayModalOpen(true)}
                  onOpenPaydayArrival={() => openPaydayArrivalForMonth(currentBudget.id)}
                  onOpenRolloverModal={() => setIsRolloverModalOpen(true)}
                  onOpenReconciliation={() => setIsReconciliationOpen(true)}
                  onOpenMonthManager={() => setIsMonthManagerOpen(true)}
                  onBackHome={() => handleNavigateTab('today')}
                  todayBudgetId={todayBudgetId}
                  onJumpToTodayPeriod={handleJumpToTodayPeriod}
                  compact={isLiteMode}
                  lang={lang}
                />

                {/* Quick 5-Second Expense Add Bar (Collapsed on mobile secondary tabs to maximize viewport focus) */}
                <div className={`mx-auto w-full ${isLiteMode ? 'max-w-xl px-2.5 sm:px-4' : 'max-w-7xl px-4 sm:px-6'}`}>
                  <QuickFiveSecondBar
                    currentBudget={currentBudget}
                    onAddExpense={handleAddExpense}
                    lang={lang}
                    collapsible={isLiteMode || currentTab === 'weekly-food'}
                  />
                </div>
              </div>
            ) : (
              !isLiteMode && (
                <div className="no-print pt-3 w-full mx-auto max-w-7xl px-4 sm:px-6 space-y-3">
                  {switcherElement(false)}
                  {(currentTab === 'today' || currentTab === 'home' || currentTab === 'month') && (
                    <QuickFiveSecondBar
                      currentBudget={currentTab === 'month' ? contextualBudget : todayBudget}
                      onAddExpense={(
                        itemId,
                        amount,
                        description,
                        date,
                        weekNumber,
                        time,
                        location,
                        targetMonthId,
                        paymentSource,
                        expenseNature,
                        customNatureLabel
                      ) =>
                        handleAddExpense(
                          itemId,
                          amount,
                          description,
                          date,
                          weekNumber,
                          time,
                          location,
                          targetMonthId,
                          paymentSource,
                          expenseNature,
                          customNatureLabel
                        )
                      }
                      lang={lang}
                      collapsible={currentTab === 'today' || currentTab === 'home'}
                    />
                  )}
                </div>
              )
            )}

            {/* Main Content Body */}
            <main
              className={`flex-1 w-full mx-auto ${
                isLiteMode
                  ? 'max-w-xl px-2.5 sm:px-4 py-3 pb-24'
                  : 'max-w-7xl px-4 sm:px-6 py-5 pb-24'
              }`}
            >
            {/* Printable Header */}
            <div className="hidden print-only mb-6 text-center border-b pb-4">
              <h1 className="text-2xl font-bold">
                {lang === 'ar' ? 'كشف ميزانية وأظرفة الأجرة' : 'Relevé du Budget et Enveloppes'}
              </h1>
              <p className="text-sm text-neutral-600 mt-1">
                {getMonthLabel(currentBudget.year, currentBudget.month, lang)} — {t.salaryCol}: {currentBudget.salary} MAD
              </p>
            </div>

            <div key={currentTab} className={activeNavAnimClass}>
              {/* Horizon 1: Today Reception View (واجهة اليوم - الاستقبال) */}
              {(currentTab === 'today' || currentTab === 'home') && renderTodayView(false)}

              {/* Horizon 2: Week View (واجهة الأسبوع) */}
              {currentTab === 'week' && renderWeekView(false)}

              {/* Horizon 3: Month Overview Dashboard (واجهة الشهر) */}
              {currentTab === 'month' && (
                <HomeDashboardView
                  currentBudget={currentBudget}
                  categoriesMeta={categoriesMeta}
                  onAddExpense={handleAddExpense}
                  onToggleItemPaid={handleToggleItemPaid}
                  onOpenAddExpense={() => setIsQuickClassifiedOpen(true)}
                  onDeleteExpense={handleDeleteExpense}
                  onEditExpense={(exp) => {
                    setEditingExpense(exp);
                    setIsEditExpenseModalOpen(true);
                  }}
                  onNavigateToTab={handleNavigateTab}
                  onOpenLiteMode={() => handleToggleViewMode('mobile')}
                  onOpenSyncModal={() => setIsSyncModalOpen(true)}
                  onOpenAdvisor={() => setIsAdvisorOpen(true)}
                  onOpenPaydayDistribution={() => setIsPaydayDistModalOpen(true)}
                  onOpenNotifications={() => setIsNotificationsOpen(true)}
                  alertsCount={activeAlerts.length}
                  onOpenSmartTools={openSmartTools}
                  onSaveData={handleExplicitSaveData}
                  onOpenTransferSurplus={() => setIsTransferSurplusOpen(true)}
                  onOpenScheduledExpenses={() => setIsScheduledExpensesOpen(true)}
                  onOpenAutoFixedExpenses={() => setIsAutoFixedOpen(true)}
                  onOpenReconciliation={() => setIsReconciliationOpen(true)}
                  onOpenForecast={() => setIsForecastModalOpen(true)}
                  onOpenEmergencyMode={() => setIsEmergencyModeOpen(true)}
                  onOpenEditWeeks={() => setIsEditWeeksModalOpen(true)}
                  shortcuts={allShortcuts}
                  onOpenShortcutsManager={() => setIsShortcutsModalOpen(true)}
                  onOpenMonthManager={() => setIsMonthManagerOpen(true)}
                  onOpenPacingAdvice={() => setIsPacingModalOpen(true)}
                  onOpenPptReport={() => setIsPptModalOpen(true)}
                  onOpenAccountsModal={() => handleOpenAccounts('balances')}
                  onOpenBankWithdrawal={() => handleOpenAccounts('bank_to_envelope')}
                  onOpenFundingTransfer={() => handleOpenAccounts('funding')}
                  onOpenWorkspaceDetails={handleOpenWorkspaceDetails}
                  onOpenAvatarSpotlight={handleOpenAvatarSpotlight}
                  onTaskCompletedBurst={(taskTitle) =>
                    triggerValidationBurst(
                      lang === 'ar' ? 'تم إنجاز المهمة' : 'Tâche terminée',
                      taskTitle,
                      'emerald'
                    )
                  }
                  onReplayLaunchAnimation={triggerLaunchAnimation}
                  onOpenAutoRules={() => setIsAutoRulesModalOpen(true)}
                  onOpenExportImport={() => setIsExportImportOpen(true)}
                  onOpenSavingsSimulator={() => setIsSavingsSimulatorOpen(true)}
                  onOpenMenu={() => setIsSidebarMenuOpen(true)}
                  onTransferBetweenEnvelopes={handleTransferBetweenEnvelopes}
                  onAdvanceWeeklyFoodBudget={handleAdvanceWeeklyFoodBudget}
                  onOpenTransferForTarget={(itemId) => {
                    setTransferInitialItemId(undefined);
                    setTransferInitialTargetItemId(itemId);
                    setIsTransferSurplusOpen(true);
                  }}
                  onOpenShareApp={() => setIsShareAppModalOpen(true)}
                  financialTheme={financialTheme}
                  liveTodayStr={liveTodayStr}
                  lang={lang}
                />
              )}

              {/* Tab: Financial Goals & Sinking Funds (الأهداف والصناديق المالية) */}
              {currentTab === 'goals' && (
                <FinancialGoalsView
                  goals={goals}
                  onAddGoal={handleAddGoal}
                  onUpdateGoal={handleUpdateGoal}
                  onDeleteGoal={handleDeleteGoal}
                  currentBudget={currentBudget}
                  onFundGoalFromSurplus={handleTransferToGoal}
                  onAutoBalanceBuffer={handleAutoBalanceBuffer}
                  onOpenTransferSurplusModal={() => setIsTransferSurplusOpen(true)}
                  lang={lang}
                />
              )}

              {/* Tab 1: Monthly Envelopes View */}
              {currentTab === 'envelopes' && (
                <EnvelopeListView
                  currentBudget={currentBudget}
                  distributionMode={distributionMode}
                  onDistributionModeChange={setDistributionMode}
                  categoriesMeta={categoriesMeta}
                  onOpenAddCustomEnvelope={() => setIsAddCustomEnvelopeModalOpen(true)}
                  onToggleItemPaid={handleToggleItemPaid}
                  onOpenAddItem={(cat) => {
                    setAddItemCategory(cat);
                    setEditingItem(null);
                    setIsAddItemOpen(true);
                  }}
                  onOpenEditItem={(item) => {
                    setEditingItem(item);
                    setAddItemCategory(item.category);
                    setIsAddItemOpen(true);
                  }}
                  onDeleteItem={handleDeleteItem}
                  onOpenAddExpenseForItem={(itemId) => {
                    setAddExpenseInitialItemId(itemId);
                    setIsAddExpenseOpen(true);
                  }}
                  onOpenTransferForItem={(itemId) => {
                    setTransferInitialTargetItemId(undefined);
                    setTransferInitialItemId(itemId);
                    setIsTransferSurplusOpen(true);
                  }}
                  onOpenTransferForTarget={(itemId) => {
                    setTransferInitialItemId(undefined);
                    setTransferInitialTargetItemId(itemId);
                    setIsTransferSurplusOpen(true);
                  }}
                  onTransferBetweenEnvelopes={handleTransferBetweenEnvelopes}
                  onAdvanceWeeklyFoodBudget={handleAdvanceWeeklyFoodBudget}
                  onOpenWeeklyFoodView={() => handleNavigateTab('weekly-food')}
                  onAutoBalanceBuffer={handleAutoBalanceBuffer}
                  onOpenPaydayDistribution={() => setIsPaydayDistModalOpen(true)}
                  lang={lang}
                  currentDay={currentDay}
                  onCurrentDayChange={setCurrentDay}
                  viewMode={viewMode}
                />
              )}

              {/* Tab 2: Daily Expenses Log */}
              {currentTab === 'daily' && (
                <DailyExpensesView
                  currentBudget={currentBudget}
                  categoriesMeta={categoriesMeta}
                  onOpenAddExpense={() => {
                    setAddExpenseInitialItemId(undefined);
                    setIsAddExpenseOpen(true);
                  }}
                  onDeleteExpense={handleDeleteExpense}
                  onEditExpense={(exp) => {
                    setEditingExpense(exp);
                    setIsEditExpenseModalOpen(true);
                  }}
                  lang={lang}
                />
              )}

              {/* Tab: Detailed Monthly Invoice / Décompte Détaillé */}
              {currentTab === 'invoice' && (
                <MonthlyInvoiceView
                  currentBudget={currentBudget}
                  categoriesMeta={categoriesMeta}
                  onOpenAddExpense={() => {
                    setAddExpenseInitialItemId(undefined);
                    setIsAddExpenseOpen(true);
                  }}
                  onOpenPptModal={() => setIsPptModalOpen(true)}
                  lang={lang}
                />
              )}

              {/* Tab 3: Weekly Food Envelopes */}
              {currentTab === 'weekly-food' && (
                <WeeklyFoodView
                  currentBudget={currentBudget}
                  onAddFoodExpense={(weekNumber, amount, description, date, paymentSource) => {
                    const foodItem =
                      currentBudget.items.find((i) => i.isWeeklyFood) ||
                      currentBudget.items.find((i) => i.name.includes('التغذية') || i.name.toLowerCase().includes('alimentation'));
                    handleAddExpense(
                      foodItem ? foodItem.id : '',
                      amount,
                      description,
                      date,
                      weekNumber,
                      undefined,
                      undefined,
                      currentBudget.id,
                      paymentSource,
                      'food'
                    );
                  }}
                  onDeleteExpense={handleDeleteExpense}
                  onEditExpense={(exp) => {
                    setEditingExpense(exp);
                    setIsEditExpenseModalOpen(true);
                  }}
                  onSaveCustomWeeks={handleSaveCustomWeeks}
                  onAdvanceWeeklyFoodBudget={handleAdvanceWeeklyFoodBudget}
                  onTransferBetweenEnvelopes={handleTransferBetweenEnvelopes}
                  onOpenTransferForTarget={(itemId) => {
                    setTransferInitialItemId(undefined);
                    setTransferInitialTargetItemId(itemId);
                    setIsTransferSurplusOpen(true);
                  }}
                  onOpenPaydayDistribution={() => setIsPaydayDistModalOpen(true)}
                  lang={lang}
                />
              )}

              {/* Tab 4: Postponed Obligations */}
              {currentTab === 'postponed' && (
                <PostponedView
                  postponedItems={postponedItems}
                  onAddPostponed={handleAddPostponed}
                  onTogglePostponedStatus={handleTogglePostponedStatus}
                  onDeletePostponed={handleDeletePostponed}
                  onTransferToMonth={handleTransferToMonth}
                  lang={lang}
                />
              )}

              {/* Tab 5: Annual Analytics */}
              {currentTab === 'annual' && (
                <AnnualAnalyticsView
                  months={months}
                  currentBudget={currentBudget}
                  categoriesMeta={categoriesMeta}
                  currentYear={currentBudget.year}
                  onSelectYear={() => {}}
                  onNavigateToMonth={(yr, mo) => {
                    handleSelectMonth(yr, mo);
                    handleNavigateTab('envelopes');
                  }}
                  onOpenPptReport={() => setIsPptModalOpen(true)}
                  onOpenAccountsModal={() => handleOpenAccounts('balances')}
                  lang={lang}
                />
              )}

              {/* Tab 6: Dedicated Fixed Expenses (المصاريف الثابتة) */}
              {currentTab === 'fixed-expenses' && (
                <FixedExpensesView
                  currentBudget={currentBudget}
                  autoRecordFixedEnabled={autoRecordFixedEnabled}
                  onToggleItemPaid={handleToggleItemPaid}
                  onOpenAddFixedEnvelope={() => {
                    setAddItemCategory('essentials');
                    setAddItemExpenseType('fixed');
                    setEditingItem(null);
                    setIsAddItemOpen(true);
                  }}
                  onOpenEditItem={(item) => {
                    setEditingItem(item);
                    setAddItemCategory(item.category);
                    setAddItemExpenseType(item.expenseType || 'fixed');
                    setIsAddItemOpen(true);
                  }}
                  onDeleteItem={handleDeleteItem}
                  onAddExpense={handleAddExpense}
                  onDeleteExpense={handleDeleteExpense}
                  onEditExpense={(exp) => {
                    setEditingExpense(exp);
                    setIsEditExpenseModalOpen(true);
                  }}
                  onOpenAutoFixedModal={() => setIsAutoFixedOpen(true)}
                  lang={lang}
                />
              )}

              {/* Tab 7: Dedicated Variable Expenses (المصاريف المتغيرة) */}
              {currentTab === 'variable-expenses' && (
                <VariableExpensesView
                  currentBudget={currentBudget}
                  categoriesMeta={categoriesMeta}
                  onAddExpense={handleAddExpense}
                  onDeleteExpense={handleDeleteExpense}
                  onEditExpense={(exp) => {
                    setEditingExpense(exp);
                    setIsEditExpenseModalOpen(true);
                  }}
                  onOpenAddVariableEnvelope={() => {
                    setAddItemCategory('essentials');
                    setAddItemExpenseType('variable');
                    setEditingItem(null);
                    setIsAddItemOpen(true);
                  }}
                  onOpenEditItem={(item) => {
                    setEditingItem(item);
                    setAddItemCategory(item.category);
                    setAddItemExpenseType(item.expenseType || 'variable');
                    setIsAddItemOpen(true);
                  }}
                  lang={lang}
                />
              )}

              {/* Tab 8: Dedicated Emergencies & Buffer (الطوارئ) */}
              {currentTab === 'emergencies' && (
                <EmergenciesView
                  currentBudget={currentBudget}
                  goals={goals}
                  onApplyEmergencyRebalance={handleApplyEmergencyRebalance}
                  onAddExpense={handleAddExpense}
                  onDeleteExpense={handleDeleteExpense}
                  onEditExpense={(exp) => {
                    setEditingExpense(exp);
                    setIsEditExpenseModalOpen(true);
                  }}
                  onNavigateToGoals={() => handleNavigateTab('goals')}
                  lang={lang}
                />
              )}

              {/* Tab 9: Dedicated Loans & Personal P2P Credit Ledger (القروض) */}
              {currentTab === 'loans' && (
                <LoansView
                  currentBudget={currentBudget}
                  onToggleItemPaid={handleToggleItemPaid}
                  onOpenAddLoanEnvelope={() => {
                    setAddItemCategory('debts_savings');
                    setAddItemExpenseType('fixed');
                    setEditingItem(null);
                    setIsAddItemOpen(true);
                  }}
                  onOpenEditItem={(item) => {
                    setEditingItem(item);
                    setAddItemCategory(item.category);
                    setAddItemExpenseType(item.expenseType || 'fixed');
                    setIsAddItemOpen(true);
                  }}
                  onDeleteItem={handleDeleteItem}
                  onAddExpense={handleAddExpense}
                  lang={lang}
                />
              )}

              {/* Tab 10: Dedicated Financial Forecasts (التوقعات) */}
              {currentTab === 'forecasts' && (
                <ForecastsView
                  currentBudget={currentBudget}
                  goals={goals}
                  onOpenSavingsSimulator={() => setIsSavingsSimulatorOpen(true)}
                  onOpenTransferSurplus={() => setIsTransferSurplusOpen(true)}
                  onOpenAdvisor={() => setIsAdvisorOpen(true)}
                  onNavigateTab={handleNavigateTab}
                  lang={lang}
                />
              )}

              {/* Tab 11: Live Financial Journal (اليومية المالية المحينة) */}
              {currentTab === 'financial-journal' && (
                <FinancialJournalView
                  currentBudget={currentBudget}
                  categoriesMeta={categoriesMeta}
                  onOpenQuickAddExpense={() => {
                    setAddExpenseInitialItemId(undefined);
                    setIsAddExpenseOpen(true);
                  }}
                  onEditExpense={(exp) => {
                    setEditingExpense(exp);
                    setIsEditExpenseModalOpen(true);
                  }}
                  onDeleteExpense={handleDeleteExpense}
                  onOpenAccountsModal={() => handleOpenAccounts('balances')}
                  onNavigateTab={handleNavigateTab}
                  lang={lang}
                />
              )}
            </div>
      </main>

      {/* Footer */}
      <footer
        className="border-t border-slate-200 dark:border-slate-800 pt-6 pb-24 px-4 text-center text-xs text-slate-500 dark:text-slate-400 no-print"
      >
        <p>{t.footerText}</p>
        <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
          {lang === 'ar'
            ? `ميزانية ${getMonthLabel(contextualBudget.year, contextualBudget.month, lang)} · تُحفظ البيانات تلقائياً على جهازك.`
            : `Budget de ${getMonthLabel(contextualBudget.year, contextualBudget.month, lang)} · Données sauvegardées localement sur votre appareil.`}
        </p>
      </footer>
          </div>
        </div>
        );
      })()}

      {/* Modals */}
      <AddExpenseModal
        isOpen={isAddExpenseOpen}
        onClose={() => setIsAddExpenseOpen(false)}
        currentBudget={contextualBudget}
        allMonths={months}
        categoriesMeta={categoriesMeta}
        initialItemId={addExpenseInitialItemId}
        onAddExpense={(
          itemId,
          amount,
          description,
          date,
          weekNumber,
          time,
          location,
          targetMonthId,
          paymentSource,
          expenseNature,
          customNatureLabel
        ) =>
          handleAddExpense(
            itemId,
            amount,
            description,
            date,
            weekNumber,
            time,
            location,
            targetMonthId,
            paymentSource,
            expenseNature,
            customNatureLabel
          )
        }
        autoRules={autoRules}
        lang={lang}
      />

      <AddBudgetItemModal
        isOpen={isAddItemOpen}
        onClose={() => {
          setIsAddItemOpen(false);
          setEditingItem(null);
        }}
        defaultCategory={addItemCategory}
        defaultExpenseType={addItemExpenseType}
        editingItem={editingItem}
        onSaveItem={handleSaveItem}
        categoriesMeta={categoriesMeta}
        salary={getBudgetTotalResources(contextualBudget)}
        lang={lang}
      />

      <EditSalaryModal
        isOpen={isEditSalaryOpen}
        onClose={() => setIsEditSalaryOpen(false)}
        currentSalary={contextualBudget.salary}
        monthLabel={getMonthLabel(contextualBudget.year, contextualBudget.month, lang)}
        onSaveSalary={handleSaveSalary}
        lang={lang}
      />

      <DuplicateMonthModal
        isOpen={isDuplicateMonthOpen}
        onClose={() => setIsDuplicateMonthOpen(false)}
        currentYear={contextualBudget.year}
        currentMonth={contextualBudget.month}
        onDuplicate={handleDuplicateMonth}
        lang={lang}
      />

      <ExportImportModal
        isOpen={isExportImportOpen}
        onClose={() => setIsExportImportOpen(false)}
        onExportJSON={() => handleExportJSON(false)}
        onExportCSV={() => exportExpensesToCsv(contextualBudget, lang)}
        onImportJSON={handleImportJSON}
        onResetToDefault={handleResetToDefault}
        onPrintReport={handlePrintReport}
        onOpenSyncModal={() => setIsSyncModalOpen(true)}
        onOpenSettings={() => setIsSettingsModalOpen(true)}
        autoBackupSettings={autoBackupSettings}
        buildBackupSnapshot={buildLiveBackupSnapshotForSheets}
        onRestoreGoogleSheetBackup={handleRestoreGoogleSheetBackup}
        lang={lang}
      />

      {/* Payday Financial Cycle Modal */}
      <PaydayCycleModal
        isOpen={isPaydayModalOpen}
        onClose={() => setIsPaydayModalOpen(false)}
        currentBudget={contextualBudget}
        allMonths={months}
        onSavePaydayStart={handleSavePaydayStart}
        onSavePaydayForMonth={handleSavePaydayForMonth}
        onOpenPaydayArrival={(mId) => openPaydayArrivalForMonth(mId)}
        lang={lang}
      />

      {/* Payday Arrival & Automatic Attijariwafa Deposit Modal */}
      {(() => {
        const resolvedTargetId = paydayArrivalTargetMonthId || contextualMonthId;
        const { year: arrYr, month: arrMo } = parseMonthId(resolvedTargetId);
        return (
          <PaydayArrivalModal
            isOpen={isPaydayArrivalOpen}
            onClose={() => setIsPaydayArrivalOpen(false)}
            targetYear={arrYr}
            targetMonth={arrMo}
            allMonths={months}
            paydaySettings={paydaySettings}
            onSavePaydaySettings={setPaydaySettings}
            onConfirmPaydayArrival={handleConfirmPaydayArrival}
            lang={lang}
          />
        );
      })()}

      {/* Rollover Savings & Debts Modal */}
      <RolloverModal
        isOpen={isRolloverModalOpen}
        onClose={() => setIsRolloverModalOpen(false)}
        currentBudget={currentBudget}
        onApplyRollover={handleApplyRollover}
        autoRolloverSettings={autoRolloverSettings}
        onSaveAutoRolloverSettings={handleSaveAutoRolloverSettings}
        lang={lang}
      />

      {/* Share & Download App Modal */}
      <ShareAppModal
        isOpen={isShareAppModalOpen}
        onClose={() => setIsShareAppModalOpen(false)}
        lang={lang}
        financialTheme={financialTheme}
      />

      {/* Add Custom Envelope / Category Modal */}
      <AddCustomEnvelopeModal
        isOpen={isAddCustomEnvelopeModalOpen}
        onClose={() => setIsAddCustomEnvelopeModalOpen(false)}
        onAddCategory={handleAddCategory}
        lang={lang}
      />

      {/* Monthly & Comprehensive PDF Report Modal */}
      <MonthlyPdfModal
        isOpen={isPdfModalOpen}
        onClose={() => setIsPdfModalOpen(false)}
        currentBudget={contextualBudget}
        categoriesMeta={categoriesMeta}
        postponedItems={postponedItems}
        goals={goals}
        autoPdfSettings={autoPdfSettings}
        onChangeAutoPdfSettings={setAutoPdfSettings}
        onExportComprehensivePdf={(scope) => handleExportComprehensivePdf(scope, false)}
        onOpenPptModal={() => setIsPptModalOpen(true)}
        lang={lang}
      />

      {/* App Lock Screen (PIN & Biometrics) */}
      <AppLockScreen
        isLocked={isLocked}
        pinHash={pinHash}
        biometricsEnabled={biometricsEnabled}
        onUnlock={handleUnlockApp}
        lang={lang}
      />

      {/* Slide-out Sidebar Main Menu */}
      {isSidebarMenuOpen && (
        <SidebarMenu
          financialTheme={financialTheme}
          isOpen={isSidebarMenuOpen}
          onClose={() => setIsSidebarMenuOpen(false)}
          currentTab={currentTab}
          onTabChange={handleNavigateTab}
          onOpenQuickAddExpense={() => setIsQuickClassifiedOpen(true)}
          onOpenSecuritySettings={() => setIsSecurityModalOpen(true)}
          onLockAppNow={handleLockAppNow}
          isLockEnabled={isLockEnabled}
          onOpenPdfReport={() => setIsPdfModalOpen(true)}
          onOpenRolloverModal={() => setIsRolloverModalOpen(true)}
          onOpenPaydayModal={() => setIsPaydayModalOpen(true)}
          onOpenExportImport={() => setIsExportImportOpen(true)}
          onOpenShareApp={() => setIsShareAppModalOpen(true)}
          onOpenSyncModal={() => setIsSyncModalOpen(true)}
          onToggleLiteMode={() => handleToggleViewMode(isLiteMode ? 'desktop' : 'mobile')}
          darkMode={darkMode}
          themePreference={themePreference}
          onToggleDarkMode={handleCycleThemeMode}
          lang={lang}
          onToggleLanguage={toggleLanguage}
          onSaveData={handleExplicitSaveData}
          onOpenAdvisor={() => setIsAdvisorOpen(true)}
          onOpenNotifications={() => setIsNotificationsOpen(true)}
          alertsCount={activeAlerts.length}
          onOpenSmartTools={openSmartTools}
          onOpenAccountsModal={() => handleOpenAccounts('balances')}
          onOpenBankWithdrawal={() => handleOpenAccounts('bank_to_envelope')}
          onOpenFundingTransfer={() => handleOpenAccounts('funding')}
          onOpenWorkspaceDetails={handleOpenWorkspaceDetails}
          onOpenAutoRules={() => setIsAutoRulesModalOpen(true)}
          onOpenPaydayDistribution={() => setIsPaydayDistModalOpen(true)}
          onOpenTransferSurplus={() => setIsTransferSurplusOpen(true)}
          onOpenScheduledExpenses={() => setIsScheduledExpensesOpen(true)}
          onOpenAutoFixedExpenses={() => setIsAutoFixedOpen(true)}
          onOpenSettings={() => setIsSettingsModalOpen(true)}
          onOpenReconciliation={() => setIsReconciliationOpen(true)}
          onOpenForecast={() => setIsForecastModalOpen(true)}
          onOpenEmergencyMode={() => setIsEmergencyModeOpen(true)}
          onOpenEditWeeks={() => setIsEditWeeksModalOpen(true)}
          onOpenShortcuts={() => setIsShortcutsModalOpen(true)}
          onOpenMonthManager={() => setIsMonthManagerOpen(true)}
          onOpenPacingAdvice={() => setIsPacingModalOpen(true)}
          onOpenPptReport={() => setIsPptModalOpen(true)}
          onOpenSavingsSimulator={() => setIsSavingsSimulatorOpen(true)}
          soundSettings={soundSettings}
          onUpdateSoundSettings={handleUpdateSoundSettings}
          appUpdateAvailable={appUpdateState.needRefresh}
          appVersion={appUpdateState.currentVersion}
          onCheckForUpdates={() => {
            setSettingsInitialTab('general');
            setIsSettingsModalOpen(true);
            void checkForAppUpdates(true);
          }}
        />
      )}

      {/* Global Search Modal */}
      <SearchModal
        isOpen={isSearchModalOpen}
        onClose={() => setIsSearchModalOpen(false)}
        currentBudget={currentBudget}
        allMonths={months}
        postponedItems={postponedItems}
        categoriesMeta={categoriesMeta}
        onNavigateToTab={handleNavigateTab}
        onSelectMonthAndTab={(yr, mo, tabId) => {
          handleSelectMonth(yr, mo);
          handleNavigateTab(tabId);
        }}
        lang={lang}
      />

      {/* Security & Biometrics Settings Modal */}
      <SecuritySettingsModal
        isOpen={isSecurityModalOpen}
        onClose={() => setIsSecurityModalOpen(false)}
        isLockEnabled={isLockEnabled}
        pinHash={pinHash}
        biometricsEnabled={biometricsEnabled}
        onSaveSecuritySettings={handleSaveSecuritySettings}
        onLockNow={handleLockAppNow}
        lang={lang}
      />

      {/* Quick Classified Daily Expense Modal with Prominent + */}
      <QuickClassifiedExpenseModal
        isOpen={isQuickClassifiedOpen}
        onClose={() => setIsQuickClassifiedOpen(false)}
        currentBudget={contextualBudget}
        allMonths={months}
        categoriesMeta={categoriesMeta}
        onAddExpense={(
          itemId,
          amount,
          description,
          date,
          weekNumber,
          time,
          location,
          targetMonthId,
          paymentSource,
          expenseNature,
          customNatureLabel
        ) =>
          handleAddExpense(
            itemId,
            amount,
            description,
            date,
            weekNumber,
            time,
            location,
            targetMonthId,
            paymentSource,
            expenseNature,
            customNatureLabel
          )
        }
        autoRules={autoRules}
        onOpenAutoRules={() => {
          setIsQuickClassifiedOpen(false);
          setIsAutoRulesModalOpen(true);
        }}
        lang={lang}
      />

      {/* PC ⇄ Mobile, Google Sheets & GitHub Continuous Sync Center Modal */}
      <SyncModal
        isOpen={isSyncModalOpen}
        onClose={() => setIsSyncModalOpen(false)}
        months={months}
        postponedItems={postponedItems}
        activeMonthId={activeMonthId}
        onSyncFullData={handleSyncFullData}
        onMergeLiteExpenses={handleMergeLiteExpenses}
        onMergeFullBackup={handleMergeFullBackup}
        onExportFullBackup={() => handleExportJSON(false)}
        onImportFullBackup={handleImportJSON}
        buildBackupSnapshot={buildLiveBackupSnapshotForSheets}
        onRestoreGoogleSheetBackup={handleRestoreGoogleSheetBackup}
        onGoogleSheetsSyncCompleted={(msg) => showFeedbackToast('success', msg)}
        initialTab={syncModalInitialTab}
        lang={lang}
      />

      {/* Smart Deadline & Envelope Threshold Notifications Modal */}
      {isNotificationsOpen && (
        <NotificationsModal
          isOpen={isNotificationsOpen}
          onClose={() => setIsNotificationsOpen(false)}
          currentBudget={currentBudget}
          allMonths={months}
          currentDay={currentDay}
          onNavigateToTab={handleNavigateTab}
          onOpenPaydayDistribution={() => {
            setIsNotificationsOpen(false);
            setIsPaydayDistModalOpen(true);
          }}
          onOpenPaydayArrivalModal={() => {
            setIsNotificationsOpen(false);
            openPaydayArrivalForMonth(currentBudget.id);
          }}
          onApplyEnvelopeTrim={(sourceItemId, targetItemId, amount, reason) => {
            handleTransferBetweenEnvelopes(sourceItemId, targetItemId, amount, reason);
          }}
          readSignatures={readAlertSignatures}
          archivedEntries={archivedAlerts}
          toastLog={toastLog}
          onMarkAlertsRead={(alertsToMark, reason) => {
            const res = markAlertsAsRead(currentBudget.id, alertsToMark, reason);
            setReadAlertSignatures(res.readSignatures);
            setArchivedAlerts(res.archived);
          }}
          onRestoreArchived={(signature) => {
            const res = restoreArchivedNotification(signature);
            setReadAlertSignatures(res.readSignatures);
            setArchivedAlerts(res.archived);
          }}
          onRestoreAllArchived={() => {
            const res = restoreAllArchivedNotifications(currentBudget.id);
            setReadAlertSignatures(res.readSignatures);
            setArchivedAlerts(res.archived);
          }}
          onRemoveArchived={(signature) => {
            setArchivedAlerts(removeArchivedNotification(signature));
          }}
          onClearArchived={() => {
            setArchivedAlerts(clearArchivedNotifications());
          }}
          onClearToastLog={() => {
            setToastLog(clearToastNotificationLog());
          }}
          lang={lang}
        />
      )}

      {/* Gemini AI Financial Advisor Modal */}
      {isAdvisorOpen && (
        <GeminiAdvisorModal
          isOpen={isAdvisorOpen}
          onClose={() => setIsAdvisorOpen(false)}
          currentBudget={currentBudget}
          goals={goals}
          lang={lang}
        />
      )}

      {/* User Request: واجهة خاصة بنصائح اليوم و الأسبوع والشهر بناءا على وتيرة المصاريف */}
      {isPacingModalOpen && (
        <PacingAdviceModal
          isOpen={isPacingModalOpen}
          onClose={() => setIsPacingModalOpen(false)}
          currentBudget={currentBudget}
          currentDay={currentDay}
          onNavigateToTab={handleNavigateTab}
          lang={lang}
        />
      )}

      {/* User Request: استصدار تقارير PowerPoint يومية وشهرية ودورية */}
      {isPptModalOpen && (
        <PptReportModal
          isOpen={isPptModalOpen}
          onClose={() => setIsPptModalOpen(false)}
          currentBudget={currentBudget}
          allMonths={months}
          categoriesMeta={categoriesMeta}
          goals={goals}
          postponedItems={postponedItems}
          lang={lang}
        />
      )}

      {/* Smart Payday Distribution Modal (توزيع الأجرة بضغطة زر) */}
      {isPaydayDistModalOpen && (
        <SmartPaydayDistributionModal
          isOpen={isPaydayDistModalOpen}
          onClose={() => setIsPaydayDistModalOpen(false)}
          currentBudget={contextualBudget}
          allMonths={months}
          onApplyDistribution={handleApplySmartPaydayDistribution}
          lang={lang}
        />
      )}

      {/* User Request 2: Transfer Surplus to Goal Modal (تحويل الفائض إلى الأهداف وتحويل بين الأظرفة) */}
      {isTransferSurplusOpen && (
        <TransferSurplusModal
          isOpen={isTransferSurplusOpen}
          onClose={() => {
            setIsTransferSurplusOpen(false);
            setTransferInitialItemId(undefined);
            setTransferInitialTargetItemId(undefined);
          }}
          currentBudget={contextualBudget}
          goals={goals}
          onTransferToGoal={handleTransferToGoal}
          onTransferBetweenEnvelopes={handleTransferBetweenEnvelopes}
          lang={lang}
          initialSourceItemId={transferInitialItemId}
          initialTargetItemId={transferInitialTargetItemId}
          initialTab={transferInitialItemId || transferInitialTargetItemId ? 'between_envelopes' : 'to_goal'}
        />
      )}

      {/* User Request 5: Scheduled Upcoming Expenses & Phone Alarms Modal (المصاريف المقبلة والمنبهات) */}
      {isScheduledExpensesOpen && (
        <ScheduledExpensesModal
          isOpen={isScheduledExpensesOpen}
          onClose={() => setIsScheduledExpensesOpen(false)}
          scheduledExpenses={scheduledExpenses}
          onAddScheduledExpense={handleAddScheduledExpense}
          onDeleteScheduledExpense={handleDeleteScheduledExpense}
          onLogAsDailyExpense={handleLogScheduledExpense}
          budgetItems={contextualBudget.items}
          lang={lang}
        />
      )}

      {/* User Request: Monthly Fixed Expenses & Recurring Due Dates (المصاريف الثابتة والأجال الشهرية) */}
      {isAutoFixedOpen && (
        <AutoFixedExpensesModal
          isOpen={isAutoFixedOpen}
          onClose={() => setIsAutoFixedOpen(false)}
          currentBudget={contextualBudget}
          allMonths={months}
          activeMonthId={contextualMonthId}
          onSelectMonth={handleSelectMonth}
          onBatchRecordFixed={handleBatchRecordFixed}
          autoRecordEnabled={autoRecordFixedEnabled}
          onToggleAutoRecord={handleToggleAutoRecord}
          onUpdateFixedItemEcheance={handleUpdateFixedItemEcheance}
          onToggleItemPaid={handleToggleItemPaid}
          onAddExpense={handleAddExpense}
          lang={lang}
        />
      )}

      {/* User Request: Month Manager Modal (مسح / تعديل / أو إنشاء ميزانية شهر) */}
      {isMonthManagerOpen && (
        <MonthManagerModal
          isOpen={isMonthManagerOpen}
          onClose={() => setIsMonthManagerOpen(false)}
          months={months}
          activeMonthId={activeMonthId}
          onSelectMonth={handleSelectMonth}
          onCreateMonth={handleCreateMonth}
          onUpdateMonth={handleUpdateMonthDetails}
          onDeleteMonth={handleDeleteMonth}
          onOpenPaydayArrival={(mId) => {
            setIsMonthManagerOpen(false);
            openPaydayArrivalForMonth(mId);
          }}
          lang={lang}
        />
      )}

      {/* User Request: General App Settings Modal (خانة الإعدادات) */}
      {isSettingsModalOpen && (
        <SettingsModal
          isOpen={isSettingsModalOpen}
          initialTab={settingsInitialTab}
          onClose={() => {
            setIsSettingsModalOpen(false);
            setSettingsInitialTab('general');
          }}
          isLockEnabled={isLockEnabled}
          pinHash={pinHash}
          biometricsEnabled={biometricsEnabled}
          onSaveSecuritySettings={handleSaveSecuritySettings}
          onLockNow={handleLockAppNow}
          currentPaydayStartDay={contextualBudget.paydayStartDay || 1}
          onSavePaydayStart={handleSavePaydayStart}
          currentSalary={contextualBudget.salary}
          onSaveSalary={handleSaveSalary}
          autoRecordFixedEnabled={autoRecordFixedEnabled}
          onToggleAutoRecord={handleToggleAutoRecord}
          darkMode={darkMode}
          themePreference={themePreference}
          onUpdateThemePreference={setThemePreference}
          onToggleDarkMode={handleCycleThemeMode}
          lang={lang}
          onToggleLanguage={toggleLanguage}
          isLiteMode={isLiteMode}
          onToggleLiteMode={() => handleToggleViewMode(isLiteMode ? 'desktop' : 'mobile')}
          onSaveData={handleExplicitSaveData}
          onOpenExportImport={() => setIsExportImportOpen(true)}
          onOpenCustomEnvelopes={() => setIsAddCustomEnvelopeModalOpen(true)}
          autoBackupSettings={autoBackupSettings}
          onSaveAutoBackupSettings={setAutoBackupSettings}
          onTriggerImmediateExport={() => handleExportJSON(false)}
          autoPdfSettings={autoPdfSettings}
          onSaveAutoPdfSettings={setAutoPdfSettings}
          onExportComprehensivePdf={(scope) => handleExportComprehensivePdf(scope, false)}
          autoRolloverSettings={autoRolloverSettings}
          onSaveAutoRolloverSettings={handleSaveAutoRolloverSettings}
          onOpenNotifications={() => {
            setIsSettingsModalOpen(false);
            setIsNotificationsOpen(true);
          }}
          alertsCount={activeAlerts.length}
          soundSettings={soundSettings}
          onUpdateSoundSettings={handleUpdateSoundSettings}
          visualPrefs={visualPrefs}
          onUpdateVisualPrefs={setVisualPrefs}
          expenseTrackerAdvisorEnabled={expenseTrackerAdvisorEnabled}
          onToggleExpenseTrackerAdvisor={handleToggleExpenseTrackerAdvisor}
          appUpdateState={appUpdateState}
          onCheckForUpdates={() => void checkForAppUpdates(true)}
          onApplyAppUpdate={(forceRefresh) => void applyAppUpdate(Boolean(forceRefresh))}
          onToggleAutoCheckUpdates={setAutoCheckUpdatesEnabled}
          buildBackupSnapshot={buildLiveBackupSnapshotForSheets}
          onRestoreGoogleSheetBackup={handleRestoreGoogleSheetBackup}
        />
      )}

      {/* Smart Financial Tools Hub Modal */}
      {isSmartToolsOpen && (
        <SmartToolsHubModal
          isOpen={isSmartToolsOpen}
          onClose={() => setIsSmartToolsOpen(false)}
          initialTool={initialSmartTool}
          currentBudget={contextualBudget}
          allMonths={months}
          categoriesMeta={categoriesMeta}
          goals={goals}
          onAddExpense={handleAddExpense}
          lang={lang}
        />
      )}

      {/* Interactive Year-End Savings Simulator Modal */}
      {isSavingsSimulatorOpen && (
        <SavingsSimulatorModal
          isOpen={isSavingsSimulatorOpen}
          onClose={() => setIsSavingsSimulatorOpen(false)}
          currentBudget={currentBudget}
          allMonths={months}
          categoriesMeta={categoriesMeta}
          goals={goals}
          lang={lang}
        />
      )}

      {/* User Request: Solde Reconciliation Modal (تسوية الرصيد مع الجيب يدوياً أو ذكياً) */}
      {isReconciliationOpen && (
        <SoldeReconciliationModal
          isOpen={isReconciliationOpen}
          onClose={() => setIsReconciliationOpen(false)}
          currentBudget={contextualBudget}
          onApplyReconciliation={handleApplyReconciliation}
          reconciliationLogs={reconciliationLogs}
          onDeleteLog={handleDeleteReconciliationLog}
          lang={lang}
        />
      )}

      {/* User Request: Edit Expense Modal (تعديل المصاريف اليومية المسجلة) */}
      {isEditExpenseModalOpen && (
        <EditExpenseModal
          isOpen={isEditExpenseModalOpen}
          onClose={() => {
            setIsEditExpenseModalOpen(false);
            setEditingExpense(null);
          }}
          expense={editingExpense}
          budgetItems={editingExpenseOwnerBudget.items}
          categoriesMeta={categoriesMeta}
          onSave={handleEditExpense}
          lang={lang}
          paydayStartDay={editingExpenseOwnerBudget.paydayStartDay || 1}
          currentBudget={editingExpenseOwnerBudget}
        />
      )}

      {/* User Request: Quick Shortcuts Manager Modal (إدارة واختصارات المصاريف المتكررة واليدوية) */}
      {isShortcutsModalOpen && (
        <QuickShortcutsModal
          isOpen={isShortcutsModalOpen}
          onClose={() => setIsShortcutsModalOpen(false)}
          shortcuts={allShortcuts}
          budgetItems={currentBudget.items}
          onAddShortcut={handleAddShortcut}
          onDeleteShortcut={handleDeleteShortcut}
          lang={lang}
        />
      )}

      {/* User Request: Monthly Forecast & Smart Recommendations Modal (ميزانية شهرية متوقعة وخيارات ذكية) */}
      {isForecastModalOpen && (
        <MonthlyForecastModal
          isOpen={isForecastModalOpen}
          onClose={() => setIsForecastModalOpen(false)}
          currentBudget={currentBudget}
          onOpenSurplusTransfer={() => setIsTransferSurplusOpen(true)}
          onOpenReconciliation={() => setIsReconciliationOpen(true)}
          onOpenRollover={() => setIsRolloverModalOpen(true)}
          lang={lang}
        />
      )}

      {/* User Request: Emergency Mode Modal (وضعية الطوارئ) */}
      {isEmergencyModeOpen && (
        <EmergencyModeModal
          isOpen={isEmergencyModeOpen}
          onClose={() => setIsEmergencyModeOpen(false)}
          currentBudget={contextualBudget}
          onApplyEmergencyRebalance={handleApplyEmergencyRebalance}
          lang={lang}
        />
      )}

      {/* User Request: Edit Weekly Envelopes Modal (تعديل الأسابيع يدوياً) */}
      {isEditWeeksModalOpen && (
        <EditWeeklyEnvelopesModal
          isOpen={isEditWeeksModalOpen}
          onClose={() => setIsEditWeeksModalOpen(false)}
          currentBudget={contextualBudget}
          onSaveCustomWeeks={handleSaveCustomWeeks}
          lang={lang}
        />
      )}

      {/* Account Balances Breakdown, External Funding, Bank Withdrawal -> Cash -> Envelope & Inter-Account Transfer Modal */}
      {isAccountsModalOpen && (
        <AccountsBreakdownModal
          isOpen={isAccountsModalOpen}
          initialTab={accountsInitialTab}
          onClose={() => {
            setIsAccountsModalOpen(false);
            setAccountsInitialTab('balances');
          }}
          currentBudget={contextualBudget}
          onSaveBreakdown={handleSaveSoldeBreakdown}
          onBankWithdrawalToEnvelope={handleBankWithdrawalToEnvelope}
          onDeleteBankWithdrawal={handleDeleteBankWithdrawal}
          onAccountFundingTransfer={handleAccountFundingTransfer}
          onDeleteAccountFundingTransfer={handleDeleteAccountFundingTransfer}
          onRecordAccountTransfer={handleRecordAccountTransfer}
          onDeleteAccountTransfer={handleDeleteAccountTransfer}
          lang={lang}
        />
      )}

      {/* Dedicated Workspace Details Modal (50/30/20 Envelopes, Classification, Strips, Shopping Board, All Tools) */}
      {workspaceModal.isOpen && (
        <WorkspaceDetailsModal
          isOpen={workspaceModal.isOpen}
          initialSection={workspaceModal.section}
          onClose={() => setWorkspaceModal((prev) => ({ ...prev, isOpen: false }))}
          currentBudget={contextualBudget}
          categoriesMeta={categoriesMeta}
          lang={lang}
          onAddExpense={handleAddExpense}
          onNavigateToTab={handleNavigateTab}
          onOpenSmartTools={openSmartTools}
          onOpenAccountsModal={() => handleOpenAccounts('balances')}
          onOpenBankWithdrawal={() => handleOpenAccounts('bank_to_envelope')}
          onOpenEditWeeks={() => setIsEditWeeksModalOpen(true)}
          onOpenSavingsSimulator={() => setIsSavingsSimulatorOpen(true)}
          onOpenReconciliation={() => setIsReconciliationOpen(true)}
          onOpenForecast={() => setIsForecastModalOpen(true)}
          onOpenPacingAdvice={() => setIsPacingModalOpen(true)}
          onOpenPaydayDistribution={() => setIsPaydayDistModalOpen(true)}
          onOpenTransferSurplus={() => setIsTransferSurplusOpen(true)}
          onOpenAutoRules={() => setIsAutoRulesModalOpen(true)}
          onOpenExportImport={() => setIsExportImportOpen(true)}
          onTransferBetweenEnvelopes={handleTransferBetweenEnvelopes}
          onAdvanceWeeklyFoodBudget={handleAdvanceWeeklyFoodBudget}
          onOpenTransferForTarget={(itemId) => {
            setTransferInitialItemId(undefined);
            setTransferInitialTargetItemId(itemId);
            setIsTransferSurplusOpen(true);
          }}
        />
      )}

      {/* Quiet On-Demand Smart Financial Companion (Non-intrusive corner dock & popover) */}
      <ExpressiveAvatarSpotlightModal
        isOpen={spotlightState.isOpen}
        persona={spotlightState.persona}
        currentBudget={contextualBudget}
        pendingTasksCount={pendingTasksCount}
        lang={lang}
        isPausedByModal={hasAnyModalOpen}
        onOpen={(nextPersona) => handleOpenAvatarSpotlight(nextPersona || spotlightState.persona)}
        onClose={() => setSpotlightState((prev) => ({ ...prev, isOpen: false }))}
        onQuickAddExpense={() => setIsQuickClassifiedOpen(true)}
        onOpenBankWithdrawal={() => handleOpenAccounts('bank_to_envelope')}
        onOpenEnvelopes={() => handleNavigateTab('envelopes')}
        onOpenWeeklyFood={() => handleNavigateTab('weekly-food')}
        onSwitchPersona={(next) => setSpotlightState({ isOpen: true, persona: next })}
      />

      {/* Hidden-Until-Needed Reactive Behavioral Expense Tracker Advisor */}
      <ExpenseTrackerAdvisorModal
        insight={expenseTrackerAdvisorEnabled ? activeAdvisorInsight : null}
        lang={lang}
        onClose={() => setActiveAdvisorInsight(null)}
        onExecuteAction={(actionType: AdvisorQuickActionType, exp: DailyExpense) => {
          setActiveAdvisorInsight(null);
          if (actionType === 'transfer_surplus') {
            setTransferInitialItemId(undefined);
            setTransferInitialTargetItemId(exp.itemId || undefined);
            setIsTransferSurplusOpen(true);
          } else if (actionType === 'edit_expense') {
            setEditingExpense(exp);
            setIsEditExpenseModalOpen(true);
          } else if (actionType === 'pacing') {
            setIsPacingModalOpen(true);
          } else if (actionType === 'savings_sim') {
            setIsSavingsSimulatorOpen(true);
          } else {
            handleNavigateTab('envelopes');
          }
        }}
        onOpenSettings={() => {
          setActiveAdvisorInsight(null);
          setIsSettingsModalOpen(true);
        }}
        onDisableAdvisor={() => {
          handleToggleExpenseTrackerAdvisor(false);
          showFeedbackToast(
            'success',
            lang === 'ar'
              ? 'تم إيقاف المستشار المتتبع (يمكنك إعادة تفعيله من الإعدادات)'
              : 'Conseiller désactivé (réactivable dans les paramètres)'
          );
        }}
      />

      {/* Scheduled Daily Task Ringing Modal */}
      <TaskAlarmRingModal
        task={ringingTask}
        lang={lang}
        onCompleteTask={handleCompleteRingingTask}
        onSnoozeTask={handleSnoozeRingingTask}
        onDismiss={() => {
          stopTaskAlarmRingtone();
          setRingingTask(null);
        }}
      />

      {/* Tactile Validation Burst Toast on Saves & Actions */}
      <ValidationBurstOverlay burst={validationBurst} lang={lang} />

      {/* Smart Auto-Category Rules Modal */}
      {isAutoRulesModalOpen && (
        <AutoRulesModal
          isOpen={isAutoRulesModalOpen}
          onClose={() => setIsAutoRulesModalOpen(false)}
          rules={autoRules}
          onSaveRules={(next) => {
            setAutoRules(next);
            saveStored(STORAGE_KEYS_NEW.autoRules, next);
          }}
          budgetItems={currentBudget.items}
          lang={lang}
        />
      )}

      {/* Scheduled Auto-Backup Feedback Notification Toast */}
      {autoBackupNotification && (
        <SwipeableNotificationBanner
          onDismiss={() => setAutoBackupNotification(null)}
          className="fixed top-20 sm:top-6 left-1/2 -translate-x-1/2 z-50 bg-gradient-to-r from-[#0B1F2E] via-[#0F4C4C] to-[#065F46] text-white px-5 py-3.5 rounded-2xl shadow-2xl border border-emerald-400/60 flex items-center gap-3 backdrop-blur-md animate-in slide-in-from-top duration-300 max-w-md w-[92%] sm:w-auto cursor-grab active:cursor-grabbing"
        >
          <FileCheck2 className="w-6 h-6 text-emerald-300 shrink-0" />
          <div className="text-xs space-y-0.5 flex-1">
            <p className="font-extrabold text-white flex items-center gap-1.5 text-xs sm:text-sm">
              <span>{lang === 'ar' ? 'تم تصدير وحفظ نسخة احتياطية .JSON تلقائياً!' : 'Export automatique JSON réussi !'}</span>
              <span>📁</span>
            </p>
            <p className="text-[11px] text-emerald-200 font-mono">
              {lang === 'ar'
                ? `تم تنزيل ${autoBackupNotification.fileName} (الساعة ${autoBackupNotification.time})`
                : `Sauvegardé sur l'appareil à ${autoBackupNotification.time}`}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setAutoBackupNotification(null)}
            className="p-1 rounded-lg hover:bg-white/10 text-white/80 shrink-0"
            aria-label={lang === 'ar' ? 'إغلاق' : 'Fermer'}
          >
            <X className="w-4 h-4" />
          </button>
        </SwipeableNotificationBanner>
      )}

      {/* Scheduled Comprehensive Auto-PDF Report Toast */}
      {autoPdfNotification && (
        <SwipeableNotificationBanner
          onDismiss={() => setAutoPdfNotification(null)}
          className="fixed top-20 sm:top-6 left-1/2 -translate-x-1/2 z-50 bg-gradient-to-r from-[#1E1B4B] via-[#881337] to-[#9F1239] text-white px-5 py-3.5 rounded-2xl shadow-2xl border border-rose-300/60 flex items-center gap-3 backdrop-blur-md animate-in slide-in-from-top duration-300 max-w-md w-[92%] sm:w-auto cursor-grab active:cursor-grabbing"
        >
          <FileCheck2 className="w-6 h-6 text-rose-200 shrink-0" />
          <div className="text-xs space-y-0.5 flex-1 min-w-0">
            <p className="font-extrabold text-white text-xs sm:text-sm">
              {lang === 'ar'
                ? 'تم تصدير التقرير المالي الشامل PDF تلقائياً!'
                : 'Rapport PDF complet exporté automatiquement !'}
            </p>
            <p className="text-[11px] text-rose-100 font-mono truncate">
              {lang === 'ar'
                ? `${autoPdfNotification.fileName} (${autoPdfNotification.pageCount} صفحات · ${autoPdfNotification.time})`
                : `${autoPdfNotification.fileName} (${autoPdfNotification.pageCount} pages · ${autoPdfNotification.time})`}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setAutoPdfNotification(null);
              setIsPdfModalOpen(true);
            }}
            className="px-2.5 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-[11px] font-bold shrink-0 cursor-pointer"
          >
            {lang === 'ar' ? 'الإعدادات' : 'Options'}
          </button>
          <button
            type="button"
            onClick={() => setAutoPdfNotification(null)}
            className="p-1 rounded-lg hover:bg-white/10 text-white/80 shrink-0 cursor-pointer"
            aria-label={lang === 'ar' ? 'إغلاق' : 'Fermer'}
          >
            <X className="w-4 h-4" />
          </button>
        </SwipeableNotificationBanner>
      )}

      {/* Explicit Save Data Feedback Toast */}
      {saveNotification && (
        <SwipeableNotificationBanner
          onDismiss={() => setSaveNotification(null)}
          className="fixed bottom-20 left-1/2 -translate-x-1/2 z-50 bg-emerald-950/95 text-white px-5 py-3 rounded-2xl shadow-2xl border border-emerald-400 flex items-center gap-3 backdrop-blur-md animate-in slide-in-from-bottom duration-300 max-w-md w-[92%] sm:w-auto cursor-grab active:cursor-grabbing"
        >
          <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
          <div className="text-xs flex-1">
            <p className="font-bold text-white flex items-center gap-1">
              <span>{lang === 'ar' ? 'تم حفظ كافة المعلومات والبيانات بنجاح!' : 'Données sauvegardées avec succès !'}</span>
              <span>💾</span>
            </p>
            <p className="text-[11px] text-emerald-300">
              {lang === 'ar'
                ? `تم التوثيق الساعة ${saveNotification.time} — ${saveNotification.count} عملية مصروف وميزانية`
                : `Enregistré localement à ${saveNotification.time}`}
            </p>
          </div>
          <button
            type="button"
            onClick={() => handleExportJSON(false)}
            className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs transition-colors flex items-center gap-1.5 shadow-sm shrink-0"
          >
            <DownloadCloud className="w-3.5 h-3.5" />
            <span>{lang === 'ar' ? 'نسخة احتياطية' : 'JSON'}</span>
          </button>
          <button
            type="button"
            onClick={() => setSaveNotification(null)}
            className="p-1 rounded-lg hover:bg-white/10 text-white/80 shrink-0"
            aria-label={lang === 'ar' ? 'إغلاق' : 'Fermer'}
          >
            <X className="w-4 h-4" />
          </button>
        </SwipeableNotificationBanner>
      )}


      {/* Global Feedback Toast (Replaces native browser alert) */}
      {feedbackToast && (
        <SwipeableNotificationBanner
          onDismiss={() => {
            setFeedbackToast(null);
            setLastDeletedExpense(null);
          }}
          className={`fixed top-20 sm:top-6 left-1/2 -translate-x-1/2 z-50 px-4 py-3 rounded-2xl shadow-2xl border flex items-center gap-3 backdrop-blur-md max-w-md w-[92%] sm:w-auto cursor-grab active:cursor-grabbing ${
            feedbackToast.type === 'success'
              ? 'bg-emerald-950/95 text-white border-emerald-400'
              : 'bg-rose-950/95 text-white border-rose-400'
          }`}
        >
          {feedbackToast.type === 'success' ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
          ) : (
            <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0" />
          )}
          <p className="text-xs font-bold flex-1">{feedbackToast.text}</p>
          {feedbackToast.canUndoExpense && lastDeletedExpense && (
            <button
              type="button"
              onClick={handleUndoDeleteExpense}
              className="px-2.5 py-1 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              {lang === 'ar' ? 'تراجع' : 'Annuler'}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setFeedbackToast(null);
              setLastDeletedExpense(null);
            }}
            className="p-1 rounded-lg hover:bg-white/10 text-white/80"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </SwipeableNotificationBanner>
      )}

      {/* Inline Delete Budget Item Confirmation Modal (Replaces window.confirm) */}
      {pendingDeleteItemId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-white dark:bg-neutral-900 rounded-3xl w-full max-w-sm shadow-2xl border border-neutral-200 dark:border-neutral-800 p-5 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-2xl bg-rose-100 dark:bg-rose-900/30 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-black text-neutral-900 dark:text-white">
                  {lang === 'ar' ? 'تأكيد حذف البند' : 'Confirmer la suppression'}
                </h3>
                <p className="text-xs text-neutral-600 dark:text-neutral-300 leading-relaxed">
                  {lang === 'ar'
                    ? 'هل أنت متأكد من حذف هذا البند من الظرف؟ لا يمكن التراجع عن هذا الإجراء.'
                    : 'Voulez-vous vraiment supprimer ce poste de dépense de cette enveloppe ?'}
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setPendingDeleteItemId(null)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-neutral-600 dark:text-neutral-300 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 transition-colors cursor-pointer"
              >
                {lang === 'ar' ? 'إلغاء' : 'Annuler'}
              </button>
              <button
                type="button"
                onClick={confirmDeleteItem}
                className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{lang === 'ar' ? 'تأكيد الحذف' : 'Supprimer'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Interactive App Version Update Banner */}
      <AppUpdateBanner
        lang={lang}
        updateState={appUpdateState}
        onApplyUpdate={() => void applyAppUpdate(false)}
        onDismiss={dismissUpdateBannerForCurrentBuild}
      />

      {/* PWA Offline / Reconnection / Service Worker Update Indicator */}
      <OfflineIndicator lang={lang} />

      {/* Persistent Bottom Animated Menu Strip (Accessible across all views) */}
      <MobileBottomNav
        currentTab={currentTab}
        onTabChange={handleNavigateTab}
        isLiteMode={isLiteMode}
        onToggleLiteMode={(enabled) => handleToggleViewMode(enabled ? 'mobile' : 'desktop')}
        onOpenQuickAdd={() => setIsQuickClassifiedOpen(true)}
        onOpenSyncModal={() => setIsSyncModalOpen(true)}
        onOpenAdvisor={() => setIsAdvisorOpen(true)}
        onOpenMenu={() => setIsSidebarMenuOpen(true)}
        onOpenBankWithdrawal={() => handleOpenAccounts('bank_to_envelope')}
        onOpenPaydayDistribution={() => setIsPaydayDistModalOpen(true)}
        onOpenSavingsSimulator={() => setIsSavingsSimulatorOpen(true)}
        onOpenReconciliation={() => setIsReconciliationOpen(true)}
        onOpenSmartTools={() => openSmartTools()}
        onOpenSettings={() => setIsSettingsModalOpen(true)}
        lang={lang}
      />
      </div>

      {/* Compact Pure Background Mode Restore Button */}
      {visualPrefs.showPeriodBackground && isPureBackgroundMode && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 no-print">
          <button
            type="button"
            onClick={() => setIsPureBackgroundMode(false)}
            className="tactile-touch px-3 py-1.5 rounded-full bg-slate-950/75 hover:bg-slate-950/90 backdrop-blur-md border border-white/25 text-white shadow-xl text-[11px] font-bold inline-flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap"
          >
            <Eye className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
            <span>{lang === 'ar' ? 'إظهار الواجهة' : 'Afficher l’interface'}</span>
          </button>
        </div>
      )}
    </div>
  );
}
