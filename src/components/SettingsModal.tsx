import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  ShieldCheck,
  Calendar,
  Bell,
  Moon,
  Sun,
  SunMoon,
  Languages,
  Zap,
  Save,
  Download,
  Lock,
  CheckCircle2,
  Sliders,
  DownloadCloud,
  Clock,
  RotateCw,
  FolderDown,
  FileText,
  Volume2,
  VolumeX,
  Target,
  Monitor,
  Image as ImageIcon,
  Sparkles,
  Trash2,
  Eye,
  Compass,
  RefreshCw,
} from 'lucide-react';
import { Language } from '../i18n/translations';
import { hashPin } from '../utils/securityUtils';
import {
  AutoBackupSettings,
  DEFAULT_AUTO_BACKUP_SETTINGS,
  AutoRolloverSettings,
  ThemePreference,
  DEFAULT_THEME_PREFERENCE,
  AutoPdfReportSettings,
  AutoPdfReportScope,
} from '../types/budget';
import {
  requestNotificationPermission,
  sendBrowserNotification,
  isBrowserNotificationSupported,
} from '../services/notificationService';
import {
  STORAGE_KEYS_NEW,
  loadStored,
  saveStored,
  VisualMotionPreferences,
  DEFAULT_VISUAL_MOTION_PREFERENCES,
  NavigationAnimationStyle,
} from '../types/newFeatures';
import {
  SoundSettings,
  getSoundSettings,
  saveSoundSettings,
  playFinancialEntrySound,
  playNotificationRingtoneByState,
  playGuidanceCueSound,
  vibratePhone,
} from '../services/audioService';
import { parseExpenseAmountInput, formatDateTimeLatin, toWesternDigits } from '../utils/budgetUtils';
import { getThemeModeStatusLabel } from '../utils/themeMode';
import { AutoPdfSchedulePanel } from './AutoPdfSchedulePanel';
import {
  AppUpdateState,
  getAppUpdateState,
  checkForAppUpdates,
  applyAppUpdate,
  setAutoCheckUpdatesEnabled,
} from '../services/appUpdateService';
import { CompleteAppBackupPayload } from '../utils/backupSnapshot';
import { GoogleSheetsSyncCard } from './GoogleSheetsSyncCard';
import { GitHubSyncCard } from './GitHubSyncCard';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  // Security settings
  isLockEnabled: boolean;
  pinHash: string;
  biometricsEnabled: boolean;
  onSaveSecuritySettings: (enabled: boolean, newPinHash: string, biometrics: boolean) => void;
  onLockNow: () => void;
  // Budget & Payday
  currentPaydayStartDay: number;
  onSavePaydayStart: (day: number) => void;
  currentSalary: number;
  onSaveSalary: (salary: number) => void;
  // Auto Fixed Expenses
  autoRecordFixedEnabled: boolean;
  onToggleAutoRecord: (enabled: boolean) => void;
  // Appearance & Theme
  darkMode: boolean;
  onToggleDarkMode: () => void;
  themePreference?: ThemePreference;
  onUpdateThemePreference?: (pref: ThemePreference) => void;
  lang: Language;
  onToggleLanguage: () => void;
  isLiteMode: boolean;
  onToggleLiteMode: () => void;
  // Data Management
  onSaveData: () => void;
  onOpenExportImport: () => void;
  onOpenCustomEnvelopes?: () => void;
  // Auto Backup & Scheduled Export
  autoBackupSettings?: AutoBackupSettings;
  onSaveAutoBackupSettings?: (settings: AutoBackupSettings) => void;
  onTriggerImmediateExport?: () => void;
  // Auto Comprehensive PDF Reports
  autoPdfSettings?: AutoPdfReportSettings;
  onSaveAutoPdfSettings?: (settings: AutoPdfReportSettings) => void;
  onExportComprehensivePdf?: (scope?: AutoPdfReportScope) => Promise<void> | void;
  // Cloture & Auto Rollover
  autoRolloverSettings?: AutoRolloverSettings;
  onSaveAutoRolloverSettings?: (settings: AutoRolloverSettings) => void;
  // Notifications
  onOpenNotifications?: () => void;
  alertsCount?: number;
  // Smart Audio Preferences
  soundSettings?: SoundSettings;
  onUpdateSoundSettings?: (settings: SoundSettings) => void;
  // Background Visibility & Master/Granular Animations Control
  visualPrefs?: VisualMotionPreferences;
  onUpdateVisualPrefs?: (prefs: VisualMotionPreferences) => void;
  // Expense Behavioral Tracker Advisor (hidden until needed)
  expenseTrackerAdvisorEnabled?: boolean;
  onToggleExpenseTrackerAdvisor?: (enabled: boolean) => void;
  // Optional initial tab
  initialTab?: SettingsTab;
  // App version & updates
  appUpdateState?: AppUpdateState;
  onCheckForUpdates?: () => void;
  onApplyAppUpdate?: (forceRefresh?: boolean) => void;
  onToggleAutoCheckUpdates?: (enabled: boolean) => void;
  // Google Sheets sync
  buildBackupSnapshot?: () => CompleteAppBackupPayload;
  onRestoreGoogleSheetBackup?: (payload: Record<string, unknown>, mode: 'replace' | 'merge') => void;
}

export type SettingsTab = 'general' | 'budget' | 'security' | 'backup';

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  isLockEnabled,
  pinHash,
  biometricsEnabled,
  onSaveSecuritySettings,
  onLockNow,
  currentPaydayStartDay,
  onSavePaydayStart,
  currentSalary,
  onSaveSalary,
  autoRecordFixedEnabled,
  onToggleAutoRecord,
  darkMode,
  onToggleDarkMode,
  themePreference = DEFAULT_THEME_PREFERENCE,
  onUpdateThemePreference,
  lang,
  onToggleLanguage,
  isLiteMode,
  onToggleLiteMode,
  onSaveData,
  onOpenExportImport,
  onOpenCustomEnvelopes,
  autoBackupSettings,
  onSaveAutoBackupSettings,
  onTriggerImmediateExport,
  autoPdfSettings,
  onSaveAutoPdfSettings,
  onExportComprehensivePdf,
  autoRolloverSettings,
  onSaveAutoRolloverSettings,
  onOpenNotifications,
  alertsCount = 0,
  soundSettings: propSoundSettings,
  onUpdateSoundSettings,
  visualPrefs: propVisualPrefs,
  onUpdateVisualPrefs,
  expenseTrackerAdvisorEnabled = true,
  onToggleExpenseTrackerAdvisor,
  initialTab = 'general',
  appUpdateState: propAppUpdateState,
  onCheckForUpdates,
  onApplyAppUpdate,
  onToggleAutoCheckUpdates,
  buildBackupSnapshot,
  onRestoreGoogleSheetBackup,
}) => {
  const effectiveUpdateState = propAppUpdateState || getAppUpdateState();
  const [activeTab, setActiveTab] = useState<SettingsTab>(initialTab);
  const [alertThreshold, setAlertThreshold] = useState<number>(() =>
    loadStored<number>(STORAGE_KEYS_NEW.alertThreshold, 80)
  );
  const [notifPerm, setNotifPerm] = useState<string>(() =>
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'default'
  );

  // Click Sound Effects Local State
  const [audioPrefs, setAudioPrefs] = useState<SoundSettings>(() => propSoundSettings || getSoundSettings());

  // Target Savings Rate & Daily Soft Cap Local State
  const [targetSavingsRate, setTargetSavingsRate] = useState<number>(() =>
    loadStored<number>(STORAGE_KEYS_NEW.targetSavingsRate, 20)
  );
  const [dailySoftCapInput, setDailySoftCapInput] = useState<string>(() => {
    const savedCap = loadStored<number>(STORAGE_KEYS_NEW.dailySoftCap, 0);
    return savedCap > 0 ? String(savedCap) : '';
  });

  // Local state for Payday Day and Salary
  const [paydayDayInput, setPaydayDayInput] = useState<string>(String(currentPaydayStartDay || 1));
  const [salaryInput, setSalaryInput] = useState<string>(currentSalary.toString());
  const [cloturePref, setCloturePref] = useState<'auto' | 'manual'>(
    autoRolloverSettings?.cloturePreference || 'auto'
  );

  // Security Local State
  const [lockToggle, setLockToggle] = useState<boolean>(isLockEnabled);
  const [newPin, setNewPin] = useState<string>('');
  const [confirmPin, setConfirmPin] = useState<string>('');
  const [bioToggle, setBioToggle] = useState<boolean>(biometricsEnabled);
  const [securityMessage, setSecurityMessage] = useState<string | null>(null);

  // Auto Backup Local State
  const [autoBackupEnabled, setAutoBackupEnabled] = useState<boolean>(autoBackupSettings?.enabled ?? true);
  const [scheduledTime, setScheduledTime] = useState<string>(autoBackupSettings?.scheduledTime || '23:00');
  const [frequency, setFrequency] = useState<'daily' | 'every_12h' | 'every_6h' | 'weekly'>(autoBackupSettings?.frequency || 'daily');
  const [notifyOnExport, setNotifyOnExport] = useState<boolean>(autoBackupSettings?.notifyOnExport ?? true);
  const [autoSaveOnChange, setAutoSaveOnChange] = useState<boolean>(autoBackupSettings?.autoSaveOnChange ?? true);

  // Success toast
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const wasOpenRef = useRef(false);
  const prevSalaryRef = useRef<number>(currentSalary);

  const clampPayday = (raw: string | number): number => {
    const num = typeof raw === 'number' ? raw : parseInt(String(raw), 10);
    if (!Number.isFinite(num) || num < 1) return 1;
    if (num > 31) return 31;
    return Math.round(num);
  };

  useEffect(() => {
    if (isOpen && (!wasOpenRef.current || prevSalaryRef.current !== currentSalary)) {
      setSalaryInput(Number.isFinite(currentSalary) ? currentSalary.toString() : '0');
    }
    if (isOpen && !wasOpenRef.current) {
      setPaydayDayInput(String(clampPayday(currentPaydayStartDay || 1)));
      setCloturePref(autoRolloverSettings?.cloturePreference || 'auto');
      setLockToggle(isLockEnabled);
      setBioToggle(biometricsEnabled);
      setNewPin('');
      setConfirmPin('');
      setSecurityMessage(null);
      setAutoBackupEnabled(autoBackupSettings?.enabled ?? true);
      setScheduledTime(autoBackupSettings?.scheduledTime || '23:00');
      setFrequency(autoBackupSettings?.frequency || 'daily');
      setNotifyOnExport(autoBackupSettings?.notifyOnExport ?? true);
      setAutoSaveOnChange(autoBackupSettings?.autoSaveOnChange ?? true);
      setAudioPrefs(propSoundSettings || getSoundSettings());
      setTargetSavingsRate(loadStored<number>(STORAGE_KEYS_NEW.targetSavingsRate, 20));
      const savedCap = loadStored<number>(STORAGE_KEYS_NEW.dailySoftCap, 0);
      setDailySoftCapInput(savedCap > 0 ? String(savedCap) : '');
      setActiveTab(initialTab);
    }
    wasOpenRef.current = isOpen;
    prevSalaryRef.current = currentSalary;
  }, [
    isOpen,
    initialTab,
    currentPaydayStartDay,
    currentSalary,
    autoRolloverSettings,
    isLockEnabled,
    biometricsEnabled,
    autoBackupSettings,
    propSoundSettings,
  ]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const applyAudioPrefs = (patch: Partial<SoundSettings>, toastText?: string) => {
    const next: SoundSettings = {
      ...audioPrefs,
      ...patch,
      effectsEnabled: patch.soundEffects ?? audioPrefs.soundEffects,
      speechEnabled: patch.voiceReading ?? audioPrefs.voiceReading,
    };
    setAudioPrefs(next);
    saveSoundSettings(next);
    onUpdateSoundSettings?.(next);
    if (toastText) showToast(toastText);
  };

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
    };
  }, []);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      toastTimerRef.current = null;
      setToastMsg(null);
    }, 2500);
  };

  const handleSaveAutoBackup = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (onSaveAutoBackupSettings) {
      const updated: AutoBackupSettings = {
        ...(autoBackupSettings || DEFAULT_AUTO_BACKUP_SETTINGS),
        enabled: autoBackupEnabled,
        scheduledTime,
        frequency,
        notifyOnExport,
        autoSaveOnChange,
      };
      onSaveAutoBackupSettings(updated);
    }
    showToast(lang === 'ar' ? 'تم حفظ إعدادات النسخ الاحتياطي التلقائي 💾' : 'Paramètres de sauvegarde auto enregistrés 💾');
  };

  if (!isOpen) return null;

  const handleSavePayday = (e: React.FormEvent) => {
    e.preventDefault();
    const safeDay = clampPayday(paydayDayInput);
    setPaydayDayInput(String(safeDay));
    onSavePaydayStart(safeDay);

    const parsedSalary = parseExpenseAmountInput(salaryInput);
    if (parsedSalary !== null && Number.isFinite(parsedSalary) && parsedSalary > 0) {
      onSaveSalary(parsedSalary);
    }

    const parsedCap = parseExpenseAmountInput(dailySoftCapInput);
    const safeCap = parsedCap !== null && Number.isFinite(parsedCap) && parsedCap > 0 ? Math.round(parsedCap) : 0;
    saveStored(STORAGE_KEYS_NEW.dailySoftCap, safeCap);
    setDailySoftCapInput(safeCap > 0 ? String(safeCap) : '');
    saveStored(STORAGE_KEYS_NEW.targetSavingsRate, targetSavingsRate);

    if (onSaveAutoRolloverSettings && autoRolloverSettings) {
      onSaveAutoRolloverSettings({
        ...autoRolloverSettings,
        cloturePreference: cloturePref,
      });
    }
    showToast(lang === 'ar' ? 'تم حفظ إعدادات الأجرة والأهداف بنجاح ✓' : 'Paramètres de paie et objectifs enregistrés ✓');
  };

  const handleSaveSecurity = async (e: React.FormEvent) => {
    e.preventDefault();
    setSecurityMessage(null);

    if (!lockToggle) {
      onSaveSecuritySettings(false, '', false);
      showToast(lang === 'ar' ? 'تم إلغاء قفل التطبيق' : 'Verrouillage désactivé');
      return;
    }

    let finalHash = pinHash;
    if (newPin) {
      if (newPin.length < 4) {
        setSecurityMessage(lang === 'ar' ? 'الرمز السري يجب ألا يقل عن 4 أرقام' : 'Le code PIN doit comporter au moins 4 chiffres');
        return;
      }
      if (newPin !== confirmPin) {
        setSecurityMessage(lang === 'ar' ? 'الرمزان غير متطابقين' : 'Les codes PIN ne correspondent pas');
        return;
      }
      finalHash = await hashPin(newPin);
    } else if (!pinHash) {
      // Default fallback PIN
      finalHash = await hashPin('1234');
    }

    onSaveSecuritySettings(true, finalHash, bioToggle);
    setNewPin('');
    setConfirmPin('');
    showToast(lang === 'ar' ? 'تم تحديث إعدادات الأمان بنجاح 🔒' : 'Sécurité mise à jour 🔒');
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-2xl bg-white dark:bg-neutral-900 rounded-3xl shadow-2xl border border-neutral-200 dark:border-neutral-800 overflow-hidden flex flex-col max-h-[90vh] animate-in fade-in zoom-in-95 duration-200"
      >
        {/* Header */}
        <div className="p-5 bg-gradient-to-r from-emerald-800 via-teal-800 to-slate-900 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-amber-400/20 border border-amber-400/30 text-amber-300 flex items-center justify-center text-xl shadow-inner">
              ⚙️
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
                <span>{lang === 'ar' ? 'إعدادات التطبيق والميزانية' : 'Paramètres de l’Application'}</span>
              </h2>
              <p className="text-xs text-emerald-200/90 mt-0.5">
                {lang === 'ar'
                  ? 'المظهر، دورة الأجرة والأهداف، الحماية، والنسخ الاحتياطي'
                  : 'Affichage, cycle de paie, sécurité et sauvegardes'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={lang === 'ar' ? 'إغلاق الإعدادات' : 'Fermer'}
            className="p-2 text-white/70 hover:text-white rounded-xl hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs (4 Practical Sections — always fully visible on mobile & desktop) */}
        <div className="grid grid-cols-2 sm:flex sm:items-center gap-1.5 p-2 bg-neutral-100 dark:bg-neutral-800/80 border-b border-neutral-200 dark:border-neutral-700/80 text-[11px] sm:text-xs shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('general')}
            className={`flex items-center justify-center sm:justify-start gap-1.5 px-2.5 py-2 rounded-xl font-bold whitespace-nowrap transition-colors cursor-pointer ${
              activeTab === 'general'
                ? 'bg-white dark:bg-neutral-900 text-emerald-700 dark:text-emerald-300 shadow-xs'
                : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
            }`}
          >
            <Sliders className="w-3.5 h-3.5 shrink-0" />
            <span>{lang === 'ar' ? 'عام والتنبيهات' : 'Général & Alertes'}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('budget')}
            className={`flex items-center justify-center sm:justify-start gap-1.5 px-2.5 py-2 rounded-xl font-bold whitespace-nowrap transition-colors cursor-pointer ${
              activeTab === 'budget'
                ? 'bg-white dark:bg-neutral-900 text-emerald-700 dark:text-emerald-300 shadow-xs'
                : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
            }`}
          >
            <Calendar className="w-3.5 h-3.5 shrink-0" />
            <span>{lang === 'ar' ? 'الأجرة والأهداف' : 'Paie & Objectifs'}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('security')}
            className={`flex items-center justify-center sm:justify-start gap-1.5 px-2.5 py-2 rounded-xl font-bold whitespace-nowrap transition-colors cursor-pointer ${
              activeTab === 'security'
                ? 'bg-white dark:bg-neutral-900 text-emerald-700 dark:text-emerald-300 shadow-xs'
                : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
            <span>{lang === 'ar' ? 'الأمان والرمز السري' : 'Sécurité & PIN'}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('backup')}
            className={`flex items-center justify-center sm:justify-start gap-1.5 px-2.5 py-2 rounded-xl font-bold whitespace-nowrap transition-colors cursor-pointer ${
              activeTab === 'backup'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
            }`}
          >
            <DownloadCloud className="w-3.5 h-3.5 shrink-0" />
            <span>{lang === 'ar' ? 'الأتمتة والنسخ' : 'Auto & Sauvegarde'}</span>
          </button>
        </div>

        {/* Toast Feedback */}
        {toastMsg && (
          <div className="bg-emerald-600 text-white text-xs font-bold py-2 px-4 text-center animate-in slide-in-from-top duration-200">
            {toastMsg}
          </div>
        )}

        {/* Tab Content */}
        <div
          key={activeTab}
          className={`p-5 sm:p-6 overflow-y-auto space-y-5 flex-1 ${
            (propVisualPrefs ?? DEFAULT_VISUAL_MOTION_PREFERENCES).allAnimationsEnabled &&
            (propVisualPrefs ?? DEFAULT_VISUAL_MOTION_PREFERENCES).navigationAnimationsEnabled
              ? 'nav-anim-tab-panel'
              : ''
          }`}
        >
          {/* TAB 1: General & Appearance */}
          {activeTab === 'general' && (
            <div className="space-y-4">
              {/* Language Switcher */}
              <div className="p-4 rounded-2xl bg-neutral-50 dark:bg-neutral-800/60 border border-neutral-200 dark:border-neutral-700/80 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                    <Languages className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-neutral-900 dark:text-white">
                      {lang === 'ar' ? 'لغة واجهة التطبيق' : 'Langue de l’application'}
                    </p>
                    <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                      {lang === 'ar' ? 'التحويل بين العربية والفرنسية' : 'Basculer entre Arabe et Français'}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onToggleLanguage}
                  className="px-3.5 py-2 rounded-xl bg-white dark:bg-neutral-700 border border-neutral-300 dark:border-neutral-600 text-xs font-bold font-mono transition-colors shadow-2xs hover:bg-neutral-50"
                >
                  {lang === 'ar' ? 'FR Français' : 'عربي (العربية)'}
                </button>
              </div>

              {/* Automatic & Manual Dark Mode Switcher */}
              <div className="p-4 rounded-2xl bg-neutral-50 dark:bg-neutral-800/60 border border-neutral-200 dark:border-neutral-700/80 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-purple-50 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0">
                      {themePreference.mode === 'auto' ? (
                        <SunMoon className="w-5 h-5" />
                      ) : darkMode ? (
                        <Moon className="w-5 h-5" />
                      ) : (
                        <Sun className="w-5 h-5" />
                      )}
                    </div>
                    <div>
                      <p className="text-xs font-bold text-neutral-900 dark:text-white">
                        {lang === 'ar' ? 'المظهر والنمط الداكن التلقائي' : 'Apparence & Mode Sombre Auto'}
                      </p>
                      <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                        {getThemeModeStatusLabel(themePreference, darkMode, lang)}
                      </p>
                    </div>
                  </div>

                  {/* 3-Way Mode Selector: Auto | Light | Dark */}
                  <div className="flex items-center p-1 rounded-xl bg-neutral-200/70 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 shrink-0">
                    {(
                      [
                        { id: 'auto', labelAr: 'تلقائي', labelFr: 'Auto', icon: SunMoon },
                        { id: 'light', labelAr: 'فاتح', labelFr: 'Clair', icon: Sun },
                        { id: 'dark', labelAr: 'داكن', labelFr: 'Sombre', icon: Moon },
                      ] as const
                    ).map((opt) => {
                      const Icon = opt.icon;
                      const isActive = themePreference.mode === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            if (onUpdateThemePreference) {
                              onUpdateThemePreference({ ...themePreference, mode: opt.id });
                            } else {
                              onToggleDarkMode();
                            }
                          }}
                          className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                            isActive
                              ? 'bg-emerald-600 text-white shadow-2xs'
                              : 'text-neutral-600 dark:text-neutral-300 hover:text-neutral-900 dark:hover:text-white'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5" />
                          <span>{lang === 'ar' ? opt.labelAr : opt.labelFr}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Auto Dark Strategy Options */}
                {themePreference.mode === 'auto' && onUpdateThemePreference && (
                  <div className="pt-3 border-t border-neutral-200 dark:border-neutral-700/80 space-y-2.5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateThemePreference({ ...themePreference, autoStrategy: 'system' })
                        }
                        className={`p-2.5 rounded-xl border text-start flex items-center gap-2.5 transition-all cursor-pointer ${
                          themePreference.autoStrategy === 'system'
                            ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-500 text-emerald-900 dark:text-emerald-200'
                            : 'bg-white dark:bg-neutral-900 border-neutral-200 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300'
                        }`}
                      >
                        <Monitor className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        <div className="min-w-0">
                          <div className="text-xs font-bold">
                            {lang === 'ar' ? 'حسب نظام الجهاز' : 'Suivre le système'}
                          </div>
                          <div className="text-[10px] text-neutral-500 dark:text-neutral-400">
                            {lang === 'ar'
                              ? 'يتطابق تلقائياً مع إعداد هاتفك أو حاسوبك'
                              : 'Synchronisé avec le thème de l’appareil'}
                          </div>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          onUpdateThemePreference({ ...themePreference, autoStrategy: 'schedule' })
                        }
                        className={`p-2.5 rounded-xl border text-start flex items-center gap-2.5 transition-all cursor-pointer ${
                          themePreference.autoStrategy === 'schedule'
                            ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-500 text-emerald-900 dark:text-emerald-200'
                            : 'bg-white dark:bg-neutral-900 border-neutral-200 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300'
                        }`}
                      >
                        <Clock className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        <div className="min-w-0">
                          <div className="text-xs font-bold">
                            {lang === 'ar' ? 'حسب التوقيت الليلي' : 'Horaire nocturne auto'}
                          </div>
                          <div className="text-[10px] text-neutral-500 dark:text-neutral-400">
                            {lang === 'ar'
                              ? 'يتحول داكناً تلقائياً في المساء وفاتحاً صباحاً'
                              : 'Passe en sombre le soir et clair le matin'}
                          </div>
                        </div>
                      </button>
                    </div>

                    {themePreference.autoStrategy === 'schedule' && (
                      <div className="flex flex-wrap items-center gap-3 p-2.5 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700">
                        <label className="flex items-center gap-2 text-xs font-bold text-neutral-700 dark:text-neutral-200">
                          <span>{lang === 'ar' ? 'بداية الليل:' : 'Début sombre :'}</span>
                          <input
                            type="time"
                            value={themePreference.nightStartTime}
                            onChange={(e) =>
                              onUpdateThemePreference({
                                ...themePreference,
                                nightStartTime: e.target.value,
                              })
                            }
                            className="px-2 py-1 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 font-mono text-xs"
                          />
                        </label>
                        <label className="flex items-center gap-2 text-xs font-bold text-neutral-700 dark:text-neutral-200">
                          <span>{lang === 'ar' ? 'نهاية الليل:' : 'Fin sombre :'}</span>
                          <input
                            type="time"
                            value={themePreference.nightEndTime}
                            onChange={(e) =>
                              onUpdateThemePreference({
                                ...themePreference,
                                nightEndTime: e.target.value,
                              })
                            }
                            className="px-2 py-1 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 font-mono text-xs"
                          />
                        </label>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Background Visibility (Delete/Show) & Full Animations Control Panel */}
              {(() => {
                const vp = propVisualPrefs ?? DEFAULT_VISUAL_MOTION_PREFERENCES;
                const updateVP = (patch: Partial<VisualMotionPreferences>, msg?: string) => {
                  const next = { ...vp, ...patch };
                  saveStored(STORAGE_KEYS_NEW.visualPreferences, next);
                  onUpdateVisualPrefs?.(next);
                  if (msg) showToast(msg);
                };

                return (
                  <div className="p-4 rounded-2xl bg-neutral-50 dark:bg-neutral-800/60 border border-neutral-200 dark:border-neutral-700/80 space-y-3.5">
                    {/* 1. Show or Delete Realistic Nature Background */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                          <ImageIcon className="w-5 h-5" />
                        </div>
                        <div>
                          <p className="text-xs font-bold text-neutral-900 dark:text-white">
                            {lang === 'ar' ? 'الخلفية الطبيعية للتطبيق' : 'Fond visuel naturel du mois'}
                          </p>
                          <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                            {vp.showPeriodBackground
                              ? lang === 'ar'
                                ? 'الخلفية الواقعية ظاهرة على جميع الواجهات'
                                : 'Scène naturelle affichée en arrière-plan'
                              : lang === 'ar'
                              ? 'تم حذف وإخفاء الخلفية — واجهة بلون هادئ فقط'
                              : 'Fond supprimé — affichage épuré sans image'}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            updateVP(
                              { showPeriodBackground: true },
                              lang === 'ar' ? 'تم إظهار الخلفية الطبيعية' : 'Fond naturel affiché'
                            )
                          }
                          className={`px-2.5 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1 transition-colors cursor-pointer ${
                            vp.showPeriodBackground
                              ? 'bg-emerald-600 text-white shadow-2xs'
                              : 'bg-white dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-600 text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100'
                          }`}
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>{lang === 'ar' ? 'إظهار' : 'Afficher'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateVP(
                              { showPeriodBackground: false },
                              lang === 'ar' ? 'تم حذف الخلفية بنجاح' : 'Fond supprimé'
                            )
                          }
                          className={`px-2.5 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1 transition-colors cursor-pointer ${
                            !vp.showPeriodBackground
                              ? 'bg-rose-600 text-white shadow-2xs'
                              : 'bg-white dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-600 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30'
                          }`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>{lang === 'ar' ? 'حذف الخلفية' : 'Supprimer'}</span>
                        </button>
                      </div>
                    </div>

                    {/* 2. Master Switch: ALL Animations */}
                    <div className="pt-3 border-t border-neutral-200 dark:border-neutral-700 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0">
                          <Sparkles className="w-4 h-4" />
                        </div>
                        <div>
                          <p className="text-xs font-bold text-neutral-900 dark:text-white">
                            {lang === 'ar' ? 'التحكم الشامل في جميع الحركات (Animations)' : 'Toutes les animations de l’application'}
                          </p>
                          <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                            {vp.allAnimationsEnabled
                              ? lang === 'ar'
                                ? 'جميع الحركات مفعّلة ويمكنك تخصيص كل نوع أسفله'
                                : 'Activées — personnalisez chaque animation ci-dessous'
                              : lang === 'ar'
                              ? 'تم إيقاف جميع الحركات والرسوم المتحركة بالكامل'
                              : 'Toutes les animations sont désactivées'}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        aria-label={lang === 'ar' ? 'تشغيل أو إيقاف جميع الحركات' : 'Activer/désactiver toutes les animations'}
                        onClick={() => {
                          const nextVal = !vp.allAnimationsEnabled;
                          updateVP(
                            { allAnimationsEnabled: nextVal },
                            nextVal
                              ? lang === 'ar'
                                ? 'تم تشغيل جميع الحركات ✓'
                                : 'Animations activées ✓'
                              : lang === 'ar'
                              ? 'تم إيقاف جميع الحركات'
                              : 'Animations désactivées'
                          );
                        }}
                        className={`w-12 h-7 flex items-center rounded-full p-1 transition-colors duration-200 shrink-0 cursor-pointer ${
                          vp.allAnimationsEnabled ? 'bg-emerald-600' : 'bg-neutral-300 dark:bg-neutral-700'
                        }`}
                      >
                        <div
                          className={`bg-white w-5 h-5 rounded-full shadow-md transform transition-transform duration-200 ${
                            vp.allAnimationsEnabled ? 'translate-x-5 rtl:-translate-x-5' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>

                    {/* 3. Granular Animation Controls */}
                    <div
                      className={`space-y-3 pt-2 border-t border-neutral-200 dark:border-neutral-700 transition-opacity ${
                        vp.allAnimationsEnabled ? 'opacity-100' : 'opacity-50'
                      }`}
                    >
                      {/* 3a. Navigation Between Options / Views */}
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-2 min-w-0">
                            <Compass className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
                            <div>
                              <p className="text-xs font-bold text-neutral-900 dark:text-white">
                                {lang === 'ar' ? 'حركات التنقل بين الخيارات والواجهات' : 'Animations de navigation entre options'}
                              </p>
                              <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                                {lang === 'ar'
                                  ? 'تأثير حركي سلس عند الانتقال بين اليوم، الأسبوع، الشهر والأقسام'
                                  : 'Transition animée lors du changement de vue ou d’onglet'}
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              const nextNav = !vp.navigationAnimationsEnabled;
                              updateVP(
                                {
                                  navigationAnimationsEnabled: nextNav,
                                  ...(nextNav ? { allAnimationsEnabled: true } : {}),
                                },
                                nextNav
                                  ? lang === 'ar'
                                    ? 'تم تشغيل حركات التنقل ✓'
                                    : 'Animations de navigation activées ✓'
                                  : lang === 'ar'
                                  ? 'تم إيقاف حركات التنقل'
                                  : 'Animations de navigation arrêtées'
                              );
                            }}
                            className={`w-11 h-6 flex items-center rounded-full p-0.5 transition-colors duration-200 shrink-0 cursor-pointer ${
                              vp.allAnimationsEnabled && vp.navigationAnimationsEnabled
                                ? 'bg-sky-600'
                                : 'bg-neutral-300 dark:bg-neutral-700'
                            }`}
                          >
                            <div
                              className={`bg-white w-5 h-5 rounded-full shadow-sm transform transition-transform duration-200 ${
                                vp.allAnimationsEnabled && vp.navigationAnimationsEnabled
                                  ? 'translate-x-5 rtl:-translate-x-5'
                                  : 'translate-x-0'
                              }`}
                            />
                          </button>
                        </div>

                        {vp.allAnimationsEnabled && vp.navigationAnimationsEnabled && (
                          <div className="flex flex-wrap items-center gap-1.5 ps-6">
                            {(
                              [
                                { id: 'slide_fade', ar: 'انزلاق ناعم', fr: 'Glissement' },
                                { id: 'zoom_depth', ar: 'تكبير عميق', fr: 'Zoom doux' },
                                { id: 'card_flip', ar: 'طيّ ثلاثي', fr: 'Rabat 3D' },
                              ] as Array<{ id: NavigationAnimationStyle; ar: string; fr: string }>
                            ).map((styleOpt) => (
                              <button
                                key={styleOpt.id}
                                type="button"
                                onClick={() =>
                                  updateVP(
                                    { navigationAnimationStyle: styleOpt.id },
                                    lang === 'ar' ? `نمط التنقل: ${styleOpt.ar}` : `Style : ${styleOpt.fr}`
                                  )
                                }
                                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                                  vp.navigationAnimationStyle === styleOpt.id
                                    ? 'bg-sky-600 text-white shadow-2xs'
                                    : 'bg-white dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100'
                                }`}
                              >
                                {lang === 'ar' ? styleOpt.ar : styleOpt.fr}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* 3b. Background Motion (Ken Burns + Particles/Mist/Rain) */}
                      <div className="flex items-center justify-between gap-3 pt-2 border-t border-neutral-200/70 dark:border-neutral-700/60">
                        <div>
                          <p className="text-xs font-bold text-neutral-900 dark:text-white">
                            {lang === 'ar' ? 'حركة فيديو الخلفية والطقس' : 'Mouvement vidéo du fond naturel'}
                          </p>
                          <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                            {lang === 'ar'
                              ? 'تحريك الكاميرا والمؤثرات الحية (ضباب، ماء، مطر) على الخلفية'
                              : 'Panoramique vidéo et effets atmosphériques en direct'}
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={!vp.showPeriodBackground}
                          onClick={() => {
                            const nextBgMotion = !vp.backgroundMotionEnabled;
                            updateVP(
                              {
                                backgroundMotionEnabled: nextBgMotion,
                                ...(nextBgMotion ? { allAnimationsEnabled: true } : {}),
                              },
                              nextBgMotion
                                ? lang === 'ar'
                                  ? 'تم تشغيل حركة الخلفية ✓'
                                  : 'Mouvement du fond activé ✓'
                                : lang === 'ar'
                                ? 'تم تثبيت الخلفية (بدون حركة)'
                                : 'Fond fixe (sans animation)'
                            );
                          }}
                          className={`w-11 h-6 flex items-center rounded-full p-0.5 transition-colors duration-200 shrink-0 ${
                            !vp.showPeriodBackground ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer'
                          } ${
                            vp.showPeriodBackground && vp.allAnimationsEnabled && vp.backgroundMotionEnabled
                              ? 'bg-emerald-600'
                              : 'bg-neutral-300 dark:bg-neutral-700'
                          }`}
                        >
                          <div
                            className={`bg-white w-5 h-5 rounded-full shadow-sm transform transition-transform duration-200 ${
                              vp.showPeriodBackground && vp.allAnimationsEnabled && vp.backgroundMotionEnabled
                                ? 'translate-x-5 rtl:-translate-x-5'
                                : 'translate-x-0'
                            }`}
                          />
                        </button>
                      </div>

                      {/* 3c. Launch Splash Animation */}
                      <div className="flex items-center justify-between gap-3 pt-2 border-t border-neutral-200/70 dark:border-neutral-700/60">
                        <div>
                          <p className="text-xs font-bold text-neutral-900 dark:text-white">
                            {lang === 'ar' ? 'حركة افتتاح التطبيق الترحيبية' : 'Animation d’ouverture'}
                          </p>
                          <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                            {lang === 'ar'
                              ? 'العرض البصري السريع للرصيد والأظرفة عند فتح التطبيق'
                              : 'Écran animé de vérification au lancement'}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const nextLaunch = !vp.launchAnimationEnabled;
                            updateVP({
                              launchAnimationEnabled: nextLaunch,
                              ...(nextLaunch ? { allAnimationsEnabled: true } : {}),
                            });
                          }}
                          className={`w-11 h-6 flex items-center rounded-full p-0.5 transition-colors duration-200 shrink-0 cursor-pointer ${
                            vp.allAnimationsEnabled && vp.launchAnimationEnabled
                              ? 'bg-emerald-600'
                              : 'bg-neutral-300 dark:bg-neutral-700'
                          }`}
                        >
                          <div
                            className={`bg-white w-5 h-5 rounded-full shadow-sm transform transition-transform duration-200 ${
                              vp.allAnimationsEnabled && vp.launchAnimationEnabled
                                ? 'translate-x-5 rtl:-translate-x-5'
                                : 'translate-x-0'
                            }`}
                          />
                        </button>
                      </div>

                      {/* 3d. Micro-Interactions & Tactile Effects */}
                      <div className="flex items-center justify-between gap-3 pt-2 border-t border-neutral-200/70 dark:border-neutral-700/60">
                        <div>
                          <p className="text-xs font-bold text-neutral-900 dark:text-white">
                            {lang === 'ar' ? 'التفاعلات الدقيقة للأزرار والتنبيهات' : 'Micro-interactions & effets tactiles'}
                          </p>
                          <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                            {lang === 'ar'
                              ? 'اهتزازات الأزرار، حركة البطاقات والشارات، وتأثيرات الإنجاز'
                              : 'Retours visuels des boutons, badges et validations'}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const nextMicro = !vp.microInteractionsEnabled;
                            updateVP({
                              microInteractionsEnabled: nextMicro,
                              ...(nextMicro ? { allAnimationsEnabled: true } : {}),
                            });
                          }}
                          className={`w-11 h-6 flex items-center rounded-full p-0.5 transition-colors duration-200 shrink-0 cursor-pointer ${
                            vp.allAnimationsEnabled && vp.microInteractionsEnabled
                              ? 'bg-emerald-600'
                              : 'bg-neutral-300 dark:bg-neutral-700'
                          }`}
                        >
                          <div
                            className={`bg-white w-5 h-5 rounded-full shadow-sm transform transition-transform duration-200 ${
                              vp.allAnimationsEnabled && vp.microInteractionsEnabled
                                ? 'translate-x-5 rtl:-translate-x-5'
                                : 'translate-x-0'
                            }`}
                          />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Lite Mode Toggle */}
              <div className="p-4 rounded-2xl bg-neutral-50 dark:bg-neutral-800/60 border border-neutral-200 dark:border-neutral-700/80 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                    <Zap className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-neutral-900 dark:text-white">
                      {lang === 'ar' ? 'الوضع المصغر السريع (Lite)' : 'Mode Lite Ultra-Rapide'}
                    </p>
                    <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                      {lang === 'ar' ? 'واجهة خفيفة لتسجيل المصاريف بسرعة أثناء التسوق' : 'Interface allégée pour les courses rapides'}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onToggleLiteMode}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all shadow-2xs ${
                    isLiteMode
                      ? 'bg-amber-500 text-white'
                      : 'bg-white dark:bg-neutral-700 border border-neutral-300 dark:border-neutral-600 text-neutral-700 dark:text-neutral-200'
                  }`}
                >
                  {isLiteMode ? (lang === 'ar' ? 'مفعّل ✓' : 'Activé') : (lang === 'ar' ? 'معطل' : 'Désactivé')}
                </button>
              </div>

              {/* Restored Notifications & Alerts Control Panel */}
              <div className="p-4 rounded-2xl bg-neutral-50 dark:bg-neutral-800/60 border border-neutral-200 dark:border-neutral-700/80 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center">
                      <Bell className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="text-xs font-bold text-neutral-900 dark:text-white">
                        {lang === 'ar' ? 'نظام الإشعارات والتنبيهات الذكية' : 'Notifications & Alertes Intelligentes'}
                      </p>
                      <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                        {notifPerm === 'granted'
                          ? (lang === 'ar' ? 'إشعارات الجهاز مفعلة بنجاح' : 'Notifications système activées')
                          : (lang === 'ar' ? 'اضغط لتفعيل تنبيهات الفواتير والأظرفة' : 'Activer les alertes système')}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {isBrowserNotificationSupported() && notifPerm !== 'granted' && (
                      <button
                        type="button"
                        onClick={async () => {
                          const ok = await requestNotificationPermission();
                          if ('Notification' in window) setNotifPerm(Notification.permission);
                          if (ok) {
                            sendBrowserNotification(
                              lang === 'ar' ? 'تم تفعيل الإشعارات' : 'Notifications activées',
                              lang === 'ar' ? 'ستتوصل بتنبيهات الأظرفة والآجال للأخ فهد.' : 'Vous recevrez les alertes d’échéances.',
                              '/pwa-192x192.png',
                              { severity: 'success' }
                            );
                            showToast(lang === 'ar' ? 'تم تفعيل إشعارات الجهاز بنجاح' : 'Notifications activées');
                          }
                        }}
                        className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                      >
                        {lang === 'ar' ? 'تفعيل الإشعارات' : 'Activer'}
                      </button>
                    )}
                    {onOpenNotifications && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenNotifications();
                        }}
                        className="px-3 py-1.5 rounded-xl bg-white dark:bg-neutral-700 border border-neutral-300 dark:border-neutral-600 text-xs font-bold text-neutral-800 dark:text-neutral-100 hover:bg-neutral-100"
                      >
                        {lang === 'ar' ? `مركز الإشعارات (${alertsCount})` : `Centre (${alertsCount})`}
                      </button>
                    )}
                  </div>
                </div>

                <div className="pt-2 border-t border-neutral-200 dark:border-neutral-700 flex items-center justify-between gap-2 text-xs">
                  <span className="text-neutral-600 dark:text-neutral-300 font-medium">
                    {lang === 'ar' ? 'عتبة التنبيه عند استهلاك الظرف:' : 'Seuil d’alerte enveloppe :'}
                  </span>
                  <div className="flex items-center gap-1">
                    {[70, 80, 90].map((pct) => (
                      <button
                        key={pct}
                        type="button"
                        onClick={() => {
                          setAlertThreshold(pct);
                          saveStored(STORAGE_KEYS_NEW.alertThreshold, pct);
                          showToast(lang === 'ar' ? `سيتم التنبيه عند بلوغ ${pct}%` : `Seuil réglé à ${pct}%`);
                        }}
                        className={`px-2.5 py-1 rounded-lg font-mono text-xs font-bold ${
                          alertThreshold === pct
                            ? 'bg-emerald-600 text-white'
                            : 'bg-white dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-neutral-600 dark:text-neutral-300'
                        }`}
                      >
                        {pct}%
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Reactive Behavioral Expense Tracker Advisor Toggle */}
              <div className="p-4 rounded-2xl bg-neutral-50 dark:bg-neutral-800/60 border border-neutral-200 dark:border-neutral-700/80 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
                    <Compass className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-neutral-900 dark:text-white">
                      {lang === 'ar'
                        ? 'المستشار المتتبع للمصاريف (يظهر عند الضرورة فقط)'
                        : 'Conseiller comportemental réactif (à la demande)'}
                    </p>
                    <p className="text-[11px] text-neutral-500 dark:text-neutral-400 leading-relaxed">
                      {lang === 'ar'
                        ? 'يبقى مخفياً في التطبيق ويظهر تلقائياً عند رصد ضرورة لتقييم السلوك وتصحيح المسار وتقديم خطط فورية ومتوسطة وبعيدة المدى'
                        : 'Reste masqué et n’apparaît qu’en cas de nécessité pour évaluer et corriger vos dépenses'}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  aria-label={
                    lang === 'ar'
                      ? 'تفعيل أو إيقاف المستشار المتتبع للمصاريف'
                      : 'Activer ou désactiver le conseiller comportemental'
                  }
                  onClick={() => {
                    const nextVal = !expenseTrackerAdvisorEnabled;
                    onToggleExpenseTrackerAdvisor?.(nextVal);
                    showToast(
                      nextVal
                        ? lang === 'ar'
                          ? 'تم تفعيل المستشار المتتبع (يظهر عند الضرورة) ✓'
                          : 'Conseiller comportemental activé ✓'
                        : lang === 'ar'
                        ? 'تم إيقاف المستشار المتتبع'
                        : 'Conseiller comportemental désactivé'
                    );
                  }}
                  className={`w-12 h-7 flex items-center rounded-full p-1 transition-colors duration-200 shrink-0 cursor-pointer ${
                    expenseTrackerAdvisorEnabled ? 'bg-emerald-600' : 'bg-neutral-300 dark:bg-neutral-700'
                  }`}
                >
                  <div
                    className={`bg-white w-5 h-5 rounded-full shadow-md transform transition-transform duration-200 ${
                      expenseTrackerAdvisorEnabled ? 'translate-x-5 rtl:-translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {/* Sound Effects, Live Financial Ringtones & Alert/Guidance Cues */}
              <div className="p-4 rounded-2xl bg-neutral-50 dark:bg-neutral-800/60 border border-neutral-200 dark:border-neutral-700/80 space-y-3.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
                      {audioPrefs.soundEffects ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
                    </div>
                    <div>
                      <p className="text-xs font-bold text-neutral-900 dark:text-white">
                        {lang === 'ar' ? 'أصوات النقر والتأكيد' : 'Effets sonores tactiles'}
                      </p>
                      <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                        {lang === 'ar' ? 'صوت خفيف عند تسجيل أو حذف المصاريف' : 'Bips discrets lors de la saisie'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      applyAudioPrefs(
                        { soundEffects: !audioPrefs.soundEffects },
                        !audioPrefs.soundEffects
                          ? lang === 'ar' ? 'تم تفعيل أصوات النقر' : 'Effets activés'
                          : lang === 'ar' ? 'تم كتم أصوات النقر' : 'Effets désactivés'
                      )
                    }
                    className={`w-12 h-7 flex items-center rounded-full p-1 transition-colors duration-200 shrink-0 cursor-pointer ${
                      audioPrefs.soundEffects ? 'bg-emerald-600' : 'bg-neutral-300 dark:bg-neutral-700'
                    }`}
                  >
                    <div
                      className={`bg-white w-5 h-5 rounded-full shadow-md transform transition-transform duration-200 ${
                        audioPrefs.soundEffects ? 'translate-x-5 rtl:-translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                {/* Expressive Entry Financial-Status Audio Cue Toggle */}
                <div className="pt-3 border-t border-neutral-200 dark:border-neutral-700 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold text-neutral-900 dark:text-white">
                      {lang === 'ar'
                        ? 'نغمة وإنذار الحالة المادية عند فتح التطبيق'
                        : 'Sonnerie d’état financier à l’ouverture'}
                    </p>
                    <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                      {lang === 'ar'
                        ? 'يعبّر عن الوضع المالي الآني فور الدخول (فائض، توازن، حذر أو إنذار عاجل)'
                        : 'Annonce sonore de votre situation dès l’entrée'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const isCurrentlyOn =
                        (audioPrefs.entryAudioAlerts ?? true) && audioPrefs.soundEffects;
                      const nextVal = !isCurrentlyOn;
                      applyAudioPrefs(
                        {
                          entryAudioAlerts: nextVal,
                          ...(nextVal ? { soundEffects: true } : {}),
                        },
                        nextVal
                          ? lang === 'ar' ? 'تم تفعيل نغمات الدخول المالية' : 'Sonnerie d’entrée activée'
                          : lang === 'ar' ? 'تم إيقاف نغمات الدخول' : 'Sonnerie d’entrée désactivée'
                      );
                    }}
                    className={`w-12 h-7 flex items-center rounded-full p-1 transition-colors duration-200 shrink-0 cursor-pointer ${
                      (audioPrefs.entryAudioAlerts ?? true) && audioPrefs.soundEffects
                        ? 'bg-emerald-600'
                        : 'bg-neutral-300 dark:bg-neutral-700'
                    }`}
                  >
                    <div
                      className={`bg-white w-5 h-5 rounded-full shadow-md transform transition-transform duration-200 ${
                        (audioPrefs.entryAudioAlerts ?? true) && audioPrefs.soundEffects
                          ? 'translate-x-5 rtl:-translate-x-5'
                          : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                {/* Notification & Guidance Ringtones Toggle */}
                <div className="pt-3 border-t border-neutral-200 dark:border-neutral-700 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold text-neutral-900 dark:text-white">
                      {lang === 'ar'
                        ? 'رنات التنبيهات والإرشادات المالية'
                        : 'Rappels et tonalités des alertes & conseils'}
                    </p>
                    <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                      {lang === 'ar'
                        ? 'إصدار رنة تعبيرية عند وصول تنبيه أو إرسال إرشادات ونصائح'
                        : 'Tonalité dédiée pour chaque alerte et conseil reçu'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const isCurrentlyOn =
                        (audioPrefs.notificationAndGuidanceCues ?? true) &&
                        audioPrefs.soundEffects;
                      const nextVal = !isCurrentlyOn;
                      applyAudioPrefs(
                        {
                          notificationAndGuidanceCues: nextVal,
                          ...(nextVal ? { soundEffects: true } : {}),
                        },
                        nextVal
                          ? lang === 'ar' ? 'تم تفعيل رنات التنبيهات والإرشادات' : 'Alertes sonores activées'
                          : lang === 'ar' ? 'تم إيقاف رنات التنبيهات والإرشادات' : 'Alertes sonores désactivées'
                      );
                    }}
                    className={`w-12 h-7 flex items-center rounded-full p-1 transition-colors duration-200 shrink-0 cursor-pointer ${
                      (audioPrefs.notificationAndGuidanceCues ?? true) && audioPrefs.soundEffects
                        ? 'bg-emerald-600'
                        : 'bg-neutral-300 dark:bg-neutral-700'
                    }`}
                  >
                    <div
                      className={`bg-white w-5 h-5 rounded-full shadow-md transform transition-transform duration-200 ${
                        (audioPrefs.notificationAndGuidanceCues ?? true) && audioPrefs.soundEffects
                          ? 'translate-x-5 rtl:-translate-x-5'
                          : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                {/* Haptic Vibration Toggle */}
                <div className="pt-3 border-t border-neutral-200 dark:border-neutral-700 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold text-neutral-900 dark:text-white">
                      {lang === 'ar'
                        ? 'الاهتزاز المرافق للرنات والتنبيهات'
                        : 'Vibrations accompagnant les sonneries'}
                    </p>
                    <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                      {lang === 'ar'
                        ? 'إصدار اهتزازات متناغمة على الهاتف مع كل رنة دخول أو إنذار أو إرشاد'
                        : 'Retour haptique synchronisé avec les sonneries et alertes'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const nextVal = !(audioPrefs.hapticFeedback ?? true);
                      if (nextVal) {
                        vibratePhone([70, 50, 100], true);
                      }
                      applyAudioPrefs(
                        { hapticFeedback: nextVal },
                        nextVal
                          ? lang === 'ar' ? 'تم تفعيل الاهتزاز المرافق للرنات' : 'Vibrations activées'
                          : lang === 'ar' ? 'تم إيقاف الاهتزاز' : 'Vibrations désactivées'
                      );
                    }}
                    className={`w-12 h-7 flex items-center rounded-full p-1 transition-colors duration-200 shrink-0 cursor-pointer ${
                      audioPrefs.hapticFeedback ?? true
                        ? 'bg-emerald-600'
                        : 'bg-neutral-300 dark:bg-neutral-700'
                    }`}
                  >
                    <div
                      className={`bg-white w-5 h-5 rounded-full shadow-md transform transition-transform duration-200 ${
                        audioPrefs.hapticFeedback ?? true
                          ? 'translate-x-5 rtl:-translate-x-5'
                          : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                {/* 1-Tap Sound Previews */}
                <div className="pt-3 border-t border-neutral-200 dark:border-neutral-700 space-y-2">
                  <p className="text-[11px] font-bold text-neutral-600 dark:text-neutral-300">
                    {lang === 'ar' ? 'معاينة الرنات والاهتزاز:' : 'Tester les tonalités & vibrations :'}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => playFinancialEntrySound('prosperous', { force: true })}
                      className="px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-[11px] font-bold cursor-pointer"
                    >
                      {lang === 'ar' ? 'رنة الفائض' : 'Surplus'}
                    </button>
                    <button
                      type="button"
                      onClick={() => playFinancialEntrySound('balanced', { force: true })}
                      className="px-2.5 py-1.5 rounded-lg bg-teal-50 hover:bg-teal-100 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-800 text-[11px] font-bold cursor-pointer"
                    >
                      {lang === 'ar' ? 'رنة التوازن' : 'Équilibre'}
                    </button>
                    <button
                      type="button"
                      onClick={() => playFinancialEntrySound('caution', { force: true })}
                      className="px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 text-[11px] font-bold cursor-pointer"
                    >
                      {lang === 'ar' ? 'تنبيه اليقظة' : 'Vigilance'}
                    </button>
                    <button
                      type="button"
                      onClick={() => playFinancialEntrySound('critical', { force: true })}
                      className="px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 text-[11px] font-bold cursor-pointer"
                    >
                      {lang === 'ar' ? 'إنذار حرج' : 'Alarme'}
                    </button>
                    <button
                      type="button"
                      onClick={() => playNotificationRingtoneByState({ severity: 'high', force: true })}
                      className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-neutral-800 hover:bg-neutral-100 text-neutral-700 dark:text-neutral-200 border border-neutral-200 dark:border-neutral-700 text-[11px] font-bold cursor-pointer"
                    >
                      {lang === 'ar' ? 'رنة تنبيه' : 'Notification'}
                    </button>
                    <button
                      type="button"
                      onClick={() => playGuidanceCueSound('positive', { force: true })}
                      className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-neutral-800 hover:bg-neutral-100 text-neutral-700 dark:text-neutral-200 border border-neutral-200 dark:border-neutral-700 text-[11px] font-bold cursor-pointer"
                    >
                      {lang === 'ar' ? 'نغمة إرشاد' : 'Conseil'}
                    </button>
                  </div>
                </div>
              </div>

              {/* App Updates & Version Management Panel */}
              <div className="p-4 rounded-2xl bg-neutral-50 dark:bg-neutral-800/60 border border-neutral-200 dark:border-neutral-700/80 space-y-3.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                        effectiveUpdateState.needRefresh
                          ? 'bg-emerald-600 text-white shadow-sm'
                          : 'bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-emerald-400'
                      }`}
                    >
                      <RefreshCw
                        className={`w-5 h-5 ${
                          effectiveUpdateState.isChecking || effectiveUpdateState.isUpdating
                            ? 'animate-spin'
                            : ''
                        }`}
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-xs font-bold text-neutral-900 dark:text-white">
                          {lang === 'ar'
                            ? 'تحديثات التطبيق والإصدار'
                            : 'Mises à jour & Version'}
                        </p>
                        <span className="px-2 py-0.5 rounded-md bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-[10.5px] font-mono font-bold text-neutral-700 dark:text-neutral-200">
                          <bdi dir="ltr">v{effectiveUpdateState.currentVersion}</bdi>
                        </span>
                        {effectiveUpdateState.needRefresh ? (
                          <span className="px-2 py-0.5 rounded-md bg-emerald-600 text-white text-[10px] font-extrabold">
                            {lang === 'ar'
                              ? `تحديث متوفر (v${effectiveUpdateState.availableVersion || effectiveUpdateState.currentVersion})`
                              : `MàJ v${effectiveUpdateState.availableVersion || effectiveUpdateState.currentVersion}`}
                          </span>
                        ) : effectiveUpdateState.status === 'up_to_date' ? (
                          <span className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-[10px] font-bold">
                            {lang === 'ar' ? 'محدّث لآخر إصدار' : 'À jour'}
                          </span>
                        ) : effectiveUpdateState.status === 'offline' ? (
                          <span className="px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 text-[10px] font-bold">
                            {lang === 'ar' ? 'بدون إنترنت' : 'Hors-ligne'}
                          </span>
                        ) : null}
                      </div>
                      <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">
                        {effectiveUpdateState.lastCheckedAt
                          ? lang === 'ar'
                            ? `آخر فحص: ${formatDateTimeLatin(effectiveUpdateState.lastCheckedAt)}`
                            : `Dernière vérification : ${formatDateTimeLatin(effectiveUpdateState.lastCheckedAt)}`
                          : lang === 'ar'
                          ? 'جميع بياناتك ومصاريفك محفوظة بأمان تام عند التحديث'
                          : 'Toutes vos données restent sauvegardées lors de la mise à jour'}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={effectiveUpdateState.isChecking || effectiveUpdateState.isUpdating}
                      onClick={() => {
                        if (onCheckForUpdates) {
                          onCheckForUpdates();
                        } else {
                          void checkForAppUpdates(true);
                        }
                      }}
                      className="px-3 py-1.5 rounded-xl bg-white dark:bg-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-600 disabled:opacity-60 border border-neutral-300 dark:border-neutral-600 text-xs font-bold text-neutral-800 dark:text-neutral-100 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 ${
                          effectiveUpdateState.isChecking ? 'animate-spin' : ''
                        }`}
                      />
                      <span>
                        {effectiveUpdateState.isChecking
                          ? lang === 'ar'
                            ? 'جاري الفحص...'
                            : 'Vérification...'
                          : lang === 'ar'
                          ? 'التحقق من وجود تحديث'
                          : 'Vérifier les mises à jour'}
                      </span>
                    </button>

                    {effectiveUpdateState.needRefresh ? (
                      <button
                        type="button"
                        disabled={effectiveUpdateState.isUpdating}
                        onClick={() => {
                          if (onApplyAppUpdate) {
                            onApplyAppUpdate(false);
                          } else {
                            void applyAppUpdate(false);
                          }
                        }}
                        className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>
                          {effectiveUpdateState.isUpdating
                            ? lang === 'ar'
                              ? 'جاري التحديث...'
                              : 'Mise à jour...'
                            : lang === 'ar'
                            ? 'تحديث الآن'
                            : 'Mettre à jour'}
                        </span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={effectiveUpdateState.isUpdating}
                        onClick={() => {
                          if (onApplyAppUpdate) {
                            onApplyAppUpdate(true);
                          } else {
                            void applyAppUpdate(true);
                          }
                        }}
                        className="px-3 py-1.5 rounded-xl bg-teal-50 dark:bg-teal-950/60 hover:bg-teal-100 dark:hover:bg-teal-900/60 border border-teal-200 dark:border-teal-800 text-teal-800 dark:text-teal-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <RotateCw className="w-3.5 h-3.5" />
                        <span>
                          {lang === 'ar'
                            ? 'تحديث وتجديد الملفات'
                            : 'Actualiser les fichiers'}
                        </span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Auto-check toggle */}
                <div className="pt-3 border-t border-neutral-200 dark:border-neutral-700 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold text-neutral-900 dark:text-white">
                      {lang === 'ar'
                        ? 'التحقق التلقائي من التحديثات'
                        : 'Vérification automatique des mises à jour'}
                    </p>
                    <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                      {lang === 'ar'
                        ? 'فحص تلقائي عند فتح التطبيق وكل 15 دقيقة مع إشعارك فور توفر إصدار جديد'
                        : 'Contrôle automatique au lancement et toutes les 15 min'}
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label={
                      lang === 'ar'
                        ? 'تفعيل أو إيقاف التحقق التلقائي من التحديثات'
                        : 'Activer la vérification automatique'
                    }
                    onClick={() => {
                      const nextVal = !effectiveUpdateState.autoCheckEnabled;
                      if (onToggleAutoCheckUpdates) {
                        onToggleAutoCheckUpdates(nextVal);
                      } else {
                        setAutoCheckUpdatesEnabled(nextVal);
                      }
                      showToast(
                        nextVal
                          ? lang === 'ar'
                            ? 'تم تفعيل التحقق التلقائي من التحديثات ✓'
                            : 'Vérification automatique activée ✓'
                          : lang === 'ar'
                          ? 'تم إيقاف التحقق التلقائي (يمكنك الفحص يدوياً دائماً)'
                          : 'Vérification automatique désactivée'
                      );
                    }}
                    className={`w-12 h-7 flex items-center rounded-full p-1 transition-colors duration-200 shrink-0 cursor-pointer ${
                      effectiveUpdateState.autoCheckEnabled
                        ? 'bg-emerald-600'
                        : 'bg-neutral-300 dark:bg-neutral-700'
                    }`}
                  >
                    <div
                      className={`bg-white w-5 h-5 rounded-full shadow-md transform transition-transform duration-200 ${
                        effectiveUpdateState.autoCheckEnabled
                          ? 'translate-x-5 rtl:-translate-x-5'
                          : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: Budget & Payday Settings */}
          {activeTab === 'budget' && (
            <form onSubmit={handleSavePayday} className="space-y-4">
              <div className="p-4 rounded-2xl bg-neutral-50 dark:bg-neutral-800/60 border border-neutral-200 dark:border-neutral-700/80 space-y-4">
                <div>
                  <label className="block text-xs font-bold text-neutral-800 dark:text-neutral-200 mb-1">
                    {lang === 'ar' ? 'يوم دخول الراتب الشهري (الأجرة):' : 'Jour de versement du salaire :'}
                  </label>
                  <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mb-2">
                    {lang === 'ar'
                      ? 'اليوم في الشهر الذي تبدأ فيه دورتك المالية (مثلاً يوم 25، 26، 28 أو 1 في الشهر)'
                      : 'Jour du mois déclenchant le cycle budgétaire'}
                  </p>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min="1"
                      max="31"
                      value={paydayDayInput}
                      onChange={(e) => setPaydayDayInput(e.target.value)}
                      onBlur={() => setPaydayDayInput(String(clampPayday(paydayDayInput)))}
                      className="w-24 h-11 px-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-sm font-bold font-mono text-center text-neutral-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                    <div className="flex flex-wrap gap-1.5">
                      {[1, 25, 26, 28, 30].map((d) => (
                        <button
                          key={d}
                          type="button"
                          onClick={() => setPaydayDayInput(String(d))}
                          className={`px-2.5 py-1 text-xs rounded-lg font-mono font-bold transition-colors cursor-pointer ${
                            clampPayday(paydayDayInput) === d
                              ? 'bg-emerald-600 text-white'
                              : 'bg-neutral-200/80 dark:bg-neutral-700 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-300'
                          }`}
                        >
                          {d}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-neutral-200 dark:border-neutral-700">
                  <label className="block text-xs font-bold text-neutral-800 dark:text-neutral-200 mb-1">
                    {lang === 'ar' ? 'الصالير (الراتب الشهري الافتراضي بالدرهم):' : 'Salaire mensuel de référence (MAD) :'}
                  </label>
                  <div className="relative max-w-xs">
                    <input
                      type="text"
                      inputMode="decimal"
                      value={salaryInput}
                      onChange={(e) => setSalaryInput(toWesternDigits(e.target.value))}
                      className="w-full h-11 px-3 pr-12 rtl:pr-3 rtl:pl-12 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-sm font-bold font-mono text-neutral-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                    <span className="absolute right-3 rtl:right-auto rtl:left-3 top-3 text-xs font-bold text-neutral-400 pointer-events-none">
                      {lang === 'ar' ? 'د.م' : 'MAD'}
                    </span>
                  </div>
                </div>

                {/* Target Savings Rate & Daily Cap */}
                <div className="pt-3 border-t border-neutral-200 dark:border-neutral-700 grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="flex items-center gap-1.5 text-xs font-bold text-neutral-800 dark:text-neutral-200 mb-1.5">
                      <Target className="w-3.5 h-3.5 text-emerald-600" />
                      <span>{lang === 'ar' ? 'هدف نسبة الادخار الشهري:' : 'Objectif d’épargne (%) :'}</span>
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {[10, 15, 20, 25, 30].map((pct) => (
                        <button
                          key={pct}
                          type="button"
                          onClick={() => setTargetSavingsRate(pct)}
                          className={`px-2.5 py-1.5 rounded-lg text-xs font-mono font-bold transition-colors cursor-pointer ${
                            targetSavingsRate === pct
                              ? 'bg-emerald-600 text-white'
                              : 'bg-white dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300'
                          }`}
                        >
                          {pct}%
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-neutral-800 dark:text-neutral-200 mb-1.5">
                      {lang === 'ar' ? 'سقف صرف يومي اختياري (د.م/يوم):' : 'Plafond quotidien optionnel (MAD/j) :'}
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={dailySoftCapInput}
                      onChange={(e) => setDailySoftCapInput(toWesternDigits(e.target.value))}
                      placeholder={lang === 'ar' ? 'تلقائي حسب المتبقي' : 'Auto selon solde'}
                      className="w-full h-10 px-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-xs font-bold font-mono text-neutral-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                </div>

                <div className="pt-3 border-t border-neutral-200 dark:border-neutral-700 space-y-2">
                  <div>
                    <label className="block text-xs font-bold text-neutral-800 dark:text-neutral-200">
                      {lang === 'ar' ? 'طريقة الإغلاق الشهري وترحيل الفائض (Clôture mensuelle) :' : 'Mode de clôture mensuelle :'}
                    </label>
                    <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">
                      {lang === 'ar'
                        ? 'اختر بين الإغلاق التلقائي فور دخول الأجرة أو الإغلاق اليدوي بمراجعة الأظرفة'
                        : 'Clôture automatique à la réception du salaire ou manuelle après vérification'}
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setCloturePref('auto')}
                      className={`p-3 rounded-xl border text-xs font-bold transition-all text-center flex flex-col items-center gap-1 ${
                        cloturePref === 'auto'
                          ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                          : 'bg-white dark:bg-neutral-800 border-neutral-200 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300'
                      }`}
                    >
                      <span>⚡ {lang === 'ar' ? 'إغلاق تلقائي' : 'Automatique'}</span>
                      <span className="text-[10px] font-normal opacity-90">
                        {lang === 'ar' ? 'ترحيل الفائض والديون فوراً' : 'Report immédiat du surplus'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setCloturePref('manual')}
                      className={`p-3 rounded-xl border text-xs font-bold transition-all text-center flex flex-col items-center gap-1 ${
                        cloturePref === 'manual'
                          ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                          : 'bg-white dark:bg-neutral-800 border-neutral-200 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300'
                      }`}
                    >
                      <span>📝 {lang === 'ar' ? 'إغلاق يدوي' : 'Manuel'}</span>
                      <span className="text-[10px] font-normal opacity-90">
                        {lang === 'ar' ? 'بمراجعة وتأكيد من فهد' : 'Validation par Fahd'}
                      </span>
                    </button>
                  </div>
                </div>
              </div>

              {onOpenCustomEnvelopes && (
                <div className="p-4 rounded-2xl bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold text-teal-900 dark:text-teal-200">
                      {lang === 'ar' ? 'إدارة الأظرفة المخصصة' : 'Enveloppes personnalisées'}
                    </p>
                    <p className="text-[11px] text-teal-700 dark:text-teal-400">
                      {lang === 'ar' ? 'إضافة ظرف رابع أو ظرف مخصص جديد' : 'Créer une enveloppe supplémentaire'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenCustomEnvelopes();
                    }}
                    className="px-3 py-1.5 bg-teal-600 text-white rounded-xl text-xs font-bold hover:bg-teal-700 transition-colors"
                  >
                    {lang === 'ar' ? 'إدارة الأظرفة' : 'Gérer'}
                  </button>
                </div>
              )}

              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all shadow-md active:scale-95 flex items-center gap-2"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{lang === 'ar' ? 'حفظ إعدادات الميزانية' : 'Enregistrer'}</span>
                </button>
              </div>
            </form>
          )}

          {/* TAB 3: Security & PIN Settings */}
          {activeTab === 'security' && (
            <form onSubmit={handleSaveSecurity} className="space-y-4">
              <div className="p-4 rounded-2xl bg-neutral-50 dark:bg-neutral-800/60 border border-neutral-200 dark:border-neutral-700/80 space-y-4">
                {/* Lock Toggle */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <Lock className="w-4 h-4 text-emerald-600" />
                    <div>
                      <p className="text-xs font-bold text-neutral-900 dark:text-white">
                        {lang === 'ar' ? 'تفعيل قفل التطبيق برمز PIN' : 'Activer le verrouillage par code PIN'}
                      </p>
                      <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                        {lang === 'ar' ? 'حماية بياناتك المالية عند مغادرة التطبيق' : 'Protège vos données financières'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setLockToggle(!lockToggle)}
                    className={`w-12 h-7 flex items-center rounded-full p-1 transition-colors duration-200 ${
                      lockToggle ? 'bg-emerald-600' : 'bg-neutral-300 dark:bg-neutral-700'
                    }`}
                  >
                    <div
                      className={`bg-white w-5 h-5 rounded-full shadow-md transform transition-transform duration-200 ${
                        lockToggle ? 'translate-x-5 rtl:-translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                {/* Biometrics Toggle */}
                {lockToggle && (
                  <div className="pt-3 border-t border-neutral-200 dark:border-neutral-700 flex items-center justify-between">
                    <div>
                      <p className="text-xs font-bold text-neutral-900 dark:text-white">
                        {lang === 'ar' ? 'تفعيل فتح القفل بالبصمة (Biométrie)' : 'Déverrouillage par empreinte / FaceID'}
                      </p>
                      <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                        {lang === 'ar' ? 'فتح سريع وفوري عبر بصمة الهاتف' : 'Accès instantané par capteur biométrique'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setBioToggle(!bioToggle)}
                      className={`w-12 h-7 flex items-center rounded-full p-1 transition-colors duration-200 ${
                        bioToggle ? 'bg-emerald-600' : 'bg-neutral-300 dark:bg-neutral-700'
                      }`}
                    >
                      <div
                        className={`bg-white w-5 h-5 rounded-full shadow-md transform transition-transform duration-200 ${
                          bioToggle ? 'translate-x-5 rtl:-translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>
                )}

                {/* PIN Change Fields */}
                {lockToggle && (
                  <div className="pt-3 border-t border-neutral-200 dark:border-neutral-700 space-y-3">
                    <p className="text-xs font-bold text-neutral-800 dark:text-neutral-200">
                      {pinHash
                        ? (lang === 'ar' ? 'تغيير الرمز السري (اتركه فارغاً للاحتفاظ بالحالي):' : 'Changer le code PIN :')
                        : (lang === 'ar' ? 'تعيين رمز سري جديد (4–6 أرقام):' : 'Créer un code PIN (4–6 chiffres) :')}
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <input
                          type="password"
                          maxLength={6}
                          value={newPin}
                          onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ''))}
                          placeholder={lang === 'ar' ? 'الرمز السري الجديد (4-6 أرقام)' : 'Nouveau code PIN'}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-xs text-neutral-900 dark:text-white font-mono focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                      </div>
                      <div>
                        <input
                          type="password"
                          maxLength={6}
                          value={confirmPin}
                          onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, ''))}
                          placeholder={lang === 'ar' ? 'تأكيد الرمز السري' : 'Confirmer le code'}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-xs text-neutral-900 dark:text-white font-mono focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                      </div>
                    </div>

                    {!pinHash && (
                      <p className="text-[11px] text-amber-600 dark:text-amber-400">
                        {lang === 'ar' ? 'ملاحظة: الرمز السري الافتراضي الحالي هو 1234.' : 'Code par défaut : 1234.'}
                      </p>
                    )}
                  </div>
                )}

                {securityMessage && (
                  <p className="text-xs text-rose-500 font-bold">{securityMessage}</p>
                )}
              </div>

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onLockNow();
                  }}
                  className="px-3.5 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:hover:bg-rose-900/50 dark:text-rose-300 text-xs font-bold flex items-center gap-1.5 transition-colors"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>{lang === 'ar' ? 'قفل التطبيق الآن 🔒' : 'Verrouiller maintenant'}</span>
                </button>

                <button
                  type="submit"
                  className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all shadow-md active:scale-95"
                >
                  {lang === 'ar' ? 'حفظ إعدادات الأمان' : 'Enregistrer'}
                </button>
              </div>
            </form>
          )}

          {/* TAB 4: Automation & Auto Backup */}
          {activeTab === 'backup' && (
            <div className="space-y-4">

              {/* Google Sheets Live Sync & Backup */}
              {buildBackupSnapshot && onRestoreGoogleSheetBackup && (
                <GoogleSheetsSyncCard
                  lang={lang}
                  buildBackupSnapshot={buildBackupSnapshot}
                  onRestoreBackup={onRestoreGoogleSheetBackup}
                  onSyncCompleted={(msg) => showToast(msg)}
                />
              )}

              {/* GitHub OAuth & Repository Backup Sync */}
              {buildBackupSnapshot && onRestoreGoogleSheetBackup && (
                <GitHubSyncCard
                  lang={lang}
                  buildBackupSnapshot={buildBackupSnapshot}
                  onRestoreBackup={onRestoreGoogleSheetBackup}
                  onSyncCompleted={(msg) => showToast(msg)}
                />
              )}

              {/* Auto Record Fixed Expenses (Merged from Automation) */}
              <div className="p-4 rounded-2xl bg-neutral-50 dark:bg-neutral-800/60 border border-neutral-200 dark:border-neutral-700/80 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-600 dark:text-teal-400 flex items-center justify-center">
                    <Zap className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-neutral-900 dark:text-white">
                      {lang === 'ar' ? 'التسجيل التلقائي للمصاريف الثابتة' : 'Enregistrement auto des charges fixes'}
                    </p>
                    <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                      {lang === 'ar'
                        ? 'تسجيل الكراء والفواتير تلقائياً عند حلول موعدها'
                        : 'Enregistre le loyer et factures à leur date d’échéance'}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    onToggleAutoRecord(!autoRecordFixedEnabled);
                    showToast(
                      !autoRecordFixedEnabled
                        ? (lang === 'ar' ? 'تم تفعيل التسجيل التلقائي ⚡' : 'Enregistrement auto activé')
                        : (lang === 'ar' ? 'تم إيقاف التسجيل التلقائي' : 'Enregistrement auto désactivé')
                    );
                  }}
                  className={`w-12 h-7 flex items-center rounded-full p-1 transition-colors duration-200 shrink-0 cursor-pointer ${
                    autoRecordFixedEnabled ? 'bg-emerald-600' : 'bg-neutral-300 dark:bg-neutral-700'
                  }`}
                >
                  <div
                    className={`bg-white w-5 h-5 rounded-full shadow-md transform transition-transform duration-200 ${
                      autoRecordFixedEnabled ? 'translate-x-5 rtl:-translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {/* Quick Manual Save & JSON Export/Import */}
              <div className="p-4 rounded-2xl bg-neutral-50 dark:bg-neutral-800/60 border border-neutral-200 dark:border-neutral-700/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-bold text-neutral-900 dark:text-white">
                    {lang === 'ar' ? 'الحفظ والاستعادة اليدوية' : 'Sauvegarde & Import manuel'}
                  </p>
                  <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                    {lang === 'ar' ? 'حفظ فوري أو تصدير/استيراد ملف JSON' : 'Sauvegarde locale ou fichier JSON'}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onSaveData();
                      showToast(lang === 'ar' ? 'تم حفظ كافة البيانات محلياً ✓' : 'Données enregistrées');
                    }}
                    className="px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs hover:bg-emerald-700 transition-colors cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{lang === 'ar' ? 'حفظ الآن' : 'Sauvegarder'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenExportImport();
                    }}
                    className="px-3.5 py-2 rounded-xl bg-neutral-200 dark:bg-neutral-700 text-neutral-800 dark:text-neutral-200 text-xs font-bold flex items-center gap-1.5 hover:bg-neutral-300 transition-colors cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{lang === 'ar' ? 'استيراد / تصدير' : 'Import / Export'}</span>
                  </button>
                </div>
              </div>
              {/* Comprehensive Auto PDF Report Scheduler */}
              {autoPdfSettings && onSaveAutoPdfSettings && onExportComprehensivePdf && (
                <div className="p-4 rounded-2xl bg-white dark:bg-neutral-900/60 border border-rose-200/80 dark:border-rose-900/50 space-y-3">
                  <AutoPdfSchedulePanel
                    settings={autoPdfSettings}
                    onChangeSettings={(next) => {
                      onSaveAutoPdfSettings(next);
                      showToast(
                        lang === 'ar'
                          ? 'تم تحديث إعدادات تقرير PDF التلقائي ✓'
                          : 'Configuration PDF auto enregistrée ✓'
                      );
                    }}
                    onExportNow={async (scope) => {
                      await onExportComprehensivePdf(scope);
                      showToast(
                        lang === 'ar'
                          ? 'تم تحميل تقرير PDF الشامل بنجاح ✓'
                          : 'Rapport PDF complet téléchargé ✓'
                      );
                    }}
                    lang={lang}
                    compact
                  />
                </div>
              )}

              <form onSubmit={handleSaveAutoBackup} className="space-y-4">

              {/* Feature Intro Banner */}
              <div className="p-4 rounded-2xl bg-gradient-to-r from-emerald-600/15 via-teal-600/15 to-emerald-600/10 border border-emerald-300 dark:border-emerald-800/60 flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                  <DownloadCloud className="w-5 h-5" />
                </div>
                <div className="space-y-0.5">
                  <h4 className="text-xs font-bold text-emerald-950 dark:text-emerald-200 flex items-center gap-2">
                    <span>{lang === 'ar' ? 'الحفظ التلقائي وتصدير ملف .JSON الدوري' : 'Sauvegarde & Export Automatique JSON'}</span>
                    <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                      · {lang === 'ar' ? 'محلي على الجهاز' : 'Local'}
                    </span>
                  </h4>
                  <p className="text-[11px] text-neutral-600 dark:text-neutral-300 leading-relaxed">
                    {lang === 'ar'
                      ? 'يقوم هذا الخيار بحفظ كافة بيانات ميزانيتك ومصاريفك تلقائياً في الخلفية، مع تنزيل وتصدير ملف .JSON احتياطي ومؤرشف على جهازك في وقت محدد ودوري دون انقطاع.'
                      : 'Sauvegarde continue et export automatique planifié d’un fichier JSON sur votre appareil sans intervention manuelle.'}
                  </p>
                </div>
              </div>

              {/* Toggle 1: Enable Auto Export */}
              <div className="p-4 rounded-2xl bg-neutral-50 dark:bg-neutral-800/60 border border-neutral-200 dark:border-neutral-700/80 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                    <FolderDown className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-neutral-900 dark:text-white">
                      {lang === 'ar' ? 'تفعيل التصدير التلقائي الدوري لملف .JSON' : 'Activer l’exportation automatique périodique'}
                    </p>
                    <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                      {autoBackupEnabled
                        ? lang === 'ar'
                          ? `مفعّل — ${
                              frequency === 'daily'
                                ? `يومياً الساعة ${scheduledTime}`
                                : frequency === 'every_12h'
                                ? 'كل 12 ساعة تلقائياً'
                                : frequency === 'every_6h'
                                ? 'كل 6 ساعات تلقائياً'
                                : `أسبوعياً الساعة ${scheduledTime}`
                            }`
                          : `Actif — ${
                              frequency === 'daily'
                                ? `Chaque jour à ${scheduledTime}`
                                : frequency === 'every_12h'
                                ? 'Toutes les 12h'
                                : frequency === 'every_6h'
                                ? 'Toutes les 6h'
                                : `Hebdomadaire à ${scheduledTime}`
                            }`
                        : lang === 'ar'
                        ? 'معطل حالياً'
                        : 'Désactivé'}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setAutoBackupEnabled(!autoBackupEnabled)}
                  className={`w-12 h-7 flex items-center rounded-full p-1 transition-colors duration-200 shrink-0 ${
                    autoBackupEnabled ? 'bg-emerald-600' : 'bg-neutral-300 dark:bg-neutral-700'
                  }`}
                >
                  <div
                    className={`bg-white w-5 h-5 rounded-full shadow-md transform transition-transform duration-200 ${
                      autoBackupEnabled ? 'translate-x-5 rtl:-translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {/* Scheduled Daily Time */}
              <div className={`p-4 rounded-2xl bg-neutral-50 dark:bg-neutral-800/60 border border-neutral-200 dark:border-neutral-700/80 space-y-3 transition-opacity ${
                autoBackupEnabled ? 'opacity-100' : 'opacity-50 pointer-events-none'
              }`}>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Clock className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    <span className="text-xs font-bold text-neutral-900 dark:text-white">
                      {lang === 'ar' ? 'التوقيت اليومي المحدد للتصدير التلقائي:' : 'Heure quotidienne de l’export :'}
                    </span>
                  </div>
                  <input
                    type="time"
                    value={scheduledTime}
                    onChange={(e) => setScheduledTime(e.target.value)}
                    className="px-3 py-1.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-xs font-mono font-bold text-neutral-900 dark:text-white focus:outline-emerald-500"
                  />
                </div>

                {/* Quick Presets */}
                <div className="space-y-1">
                  <span className="text-[10px] text-neutral-400 block font-medium">
                    {lang === 'ar' ? 'أوقات يومية مقترحة شائعة:' : 'Heures recommandées :'}
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      { time: '23:00', label: lang === 'ar' ? '23:00 (نهاية اليوم 🌙)' : '23:00 (Fin de journée)' },
                      { time: '20:00', label: lang === 'ar' ? '20:00 (المساء 🌆)' : '20:00 (Soirée)' },
                      { time: '14:00', label: lang === 'ar' ? '14:00 (منتصف النهار ☀️)' : '14:00 (Midi)' },
                      { time: '08:00', label: lang === 'ar' ? '08:00 (الصباح 🌅)' : '08:00 (Matin)' },
                    ].map((preset) => (
                      <button
                        key={preset.time}
                        type="button"
                        onClick={() => setScheduledTime(preset.time)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors border ${
                          scheduledTime === preset.time
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : 'bg-white dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 border-neutral-200 dark:border-neutral-700 hover:border-emerald-400'
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Frequency Selector */}
              <div className={`p-4 rounded-2xl bg-neutral-50 dark:bg-neutral-800/60 border border-neutral-200 dark:border-neutral-700/80 space-y-2.5 transition-opacity ${
                autoBackupEnabled ? 'opacity-100' : 'opacity-50 pointer-events-none'
              }`}>
                <div className="flex items-center gap-2">
                  <RotateCw className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span className="text-xs font-bold text-neutral-900 dark:text-white">
                    {lang === 'ar' ? 'وتيرة التكرار الدوري للتصدير:' : 'Fréquence de l’export périodique :'}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {[
                    { id: 'daily', label: lang === 'ar' ? 'يومياً ⭐' : 'Quotidien ⭐', desc: lang === 'ar' ? 'في الوقت المحدد' : 'À l’heure fixée' },
                    { id: 'every_12h', label: lang === 'ar' ? 'كل 12 ساعة' : 'Toutes les 12h', desc: lang === 'ar' ? 'مرتين باليوم' : '2 fois par jour' },
                    { id: 'every_6h', label: lang === 'ar' ? 'كل 6 ساعات' : 'Toutes les 6h', desc: lang === 'ar' ? '4 مرات باليوم' : '4 fois par jour' },
                    { id: 'weekly', label: lang === 'ar' ? 'أسبوعياً' : 'Hebdomadaire', desc: lang === 'ar' ? 'نهاية الأسبوع' : 'Fin de semaine' },
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setFrequency(f.id as any)}
                      className={`p-2.5 rounded-xl text-center border transition-all text-xs ${
                        frequency === f.id
                          ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-500 text-emerald-900 dark:text-emerald-200 font-bold ring-2 ring-emerald-500/20'
                          : 'bg-white dark:bg-neutral-800 border-neutral-200 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300 hover:border-neutral-300'
                      }`}
                    >
                      <div className="font-bold">{f.label}</div>
                      <div className="text-[10px] text-neutral-400 mt-0.5">{f.desc}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Additional Options */}
              <div className="p-4 rounded-2xl bg-neutral-50 dark:bg-neutral-800/60 border border-neutral-200 dark:border-neutral-700/80 space-y-3">
                {/* Instant Continuous Local Save */}
                <label className="flex items-center justify-between gap-3 cursor-pointer">
                  <div className="space-y-0.5">
                    <span className="text-xs font-bold text-neutral-900 dark:text-white block">
                      {lang === 'ar' ? 'الحفظ التلقائي الفوري لكافة المعلومات' : 'Sauvegarde locale continue automatique'}
                    </span>
                    <span className="text-[11px] text-neutral-500 dark:text-neutral-400 block">
                      {lang === 'ar'
                        ? 'حفظ أي تعديل في الأظرفة أو المصاريف فورياً في الذاكرة التخزينية لجهازك'
                        : 'Sauvegarde immédiate de chaque modification dans la mémoire de l’appareil'}
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={autoSaveOnChange}
                    onChange={(e) => setAutoSaveOnChange(e.target.checked)}
                    className="w-4 h-4 text-emerald-600 rounded-md focus:ring-emerald-500"
                  />
                </label>

                <div className="h-px bg-neutral-200 dark:bg-neutral-700/60" />

                {/* Notify On Auto Export */}
                <label className="flex items-center justify-between gap-3 cursor-pointer">
                  <div className="space-y-0.5">
                    <span className="text-xs font-bold text-neutral-900 dark:text-white block">
                      {lang === 'ar' ? 'إشعار تأكيد عند تصدير النسخة التلقائية' : 'Notification de confirmation lors de l’export'}
                    </span>
                    <span className="text-[11px] text-neutral-500 dark:text-neutral-400 block">
                      {lang === 'ar'
                        ? 'إظهار رسالة تأكيد في الشاشة تفيد بنجاح حفظ وتصدير ملف .JSON في جهازك'
                        : 'Affiche un message de succès lorsque le fichier JSON est exporté'}
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={notifyOnExport}
                    onChange={(e) => setNotifyOnExport(e.target.checked)}
                    className="w-4 h-4 text-emerald-600 rounded-md focus:ring-emerald-500"
                  />
                </label>
              </div>

              {/* Status and Last Export Metadata */}
              <div className="p-3.5 rounded-2xl bg-white dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-1.5 font-bold text-neutral-800 dark:text-neutral-200">
                    <FileText className="w-3.5 h-3.5 text-emerald-600" />
                    <span>{lang === 'ar' ? 'حالة التصدير التلقائي:' : 'Statut de l’exportation :'}</span>
                    <span className="text-emerald-600 dark:text-emerald-400 font-extrabold">
                      {autoBackupEnabled
                        ? (lang === 'ar' ? 'نشط ومبرمج ✅' : 'Actif et programmé ✅')
                        : (lang === 'ar' ? 'متوقف ⏸️' : 'En pause ⏸️')}
                    </span>
                  </div>
                  <div className="text-[11px] text-neutral-500 dark:text-neutral-400 font-mono">
                    {autoBackupSettings?.lastExportAt
                      ? (lang === 'ar'
                          ? `آخر تصدير: ${formatDateTimeLatin(autoBackupSettings.lastExportAt, 'ar')} (${autoBackupSettings.lastExportFileName || 'mizaniyati.json'})`
                          : `Dernier export : ${formatDateTimeLatin(autoBackupSettings.lastExportAt, 'fr')}`)
                      : (lang === 'ar' ? 'لم يتم التصدير بعد (سيتم عند حلول الموعد المحدد)' : 'Aucun export effectué')}
                  </div>
                  {autoBackupSettings?.totalExportsCount !== undefined && autoBackupSettings.totalExportsCount > 0 && (
                    <div className="text-[10px] text-neutral-400">
                      {lang === 'ar'
                        ? `إجمالي النسخ المصدرة تلقائياً: ${autoBackupSettings.totalExportsCount} نسخة`
                        : `Total exports auto : ${autoBackupSettings.totalExportsCount}`}
                    </div>
                  )}
                </div>

                {/* Instant Test Export Button */}
                {onTriggerImmediateExport && (
                  <button
                    type="button"
                    onClick={() => {
                      onTriggerImmediateExport();
                      showToast(lang === 'ar' ? 'تم تصدير نسخة فورية .JSON بنجاح 📁' : 'Fichier JSON exporté avec succès 📁');
                    }}
                    className="px-3 py-2 bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 text-emerald-800 dark:text-emerald-200 border border-emerald-300 dark:border-emerald-800 rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 shrink-0"
                  >
                    <DownloadCloud className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span>{lang === 'ar' ? 'تصدير فوري الآن للاختبار' : 'Tester l’export immédiat'}</span>
                  </button>
                )}
              </div>

              {/* Save Button */}
              <div className="flex items-center justify-end pt-2">
                <button
                  type="submit"
                  className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all shadow-md active:scale-95 flex items-center gap-1.5"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{lang === 'ar' ? 'حفظ إعدادات التصدير التلقائي' : 'Enregistrer la configuration'}</span>
                </button>
              </div>
              </form>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 text-xs flex items-center justify-between">
          <span className="text-neutral-400 text-[11px]">
            {lang === 'ar' ? 'تطبيق ميزانيتي — إصدار الأخ فهد 👑' : 'Mon Budget — Édition Fahd 👑'}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 bg-neutral-200 dark:bg-neutral-800 hover:bg-neutral-300 dark:hover:bg-neutral-700 text-neutral-800 dark:text-neutral-200 rounded-xl font-bold transition-colors"
          >
            {lang === 'ar' ? 'إغلاق' : 'Fermer'}
          </button>
        </div>
      </div>
    </div>
  );
};
