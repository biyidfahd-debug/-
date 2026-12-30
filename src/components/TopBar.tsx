import React, { useState, useEffect, useCallback } from 'react';
import {
  Search,
  Plus,
  Moon,
  Sun,
  SunMoon,
  Languages,
  Save,
  Bell,
  BellRing,
  CheckCircle2,
  LogOut,
  Settings,
  Monitor,
  Smartphone,
  ArrowDownUp,
  Volume2,
  VolumeX,
  EyeOff,
  Shield,
  FileSpreadsheet,
  RefreshCw,
} from 'lucide-react';
import { Language, TRANSLATIONS } from '../i18n/translations';
import { playTapSound, SoundSettings } from '../services/audioService';
import { ConnectivityBadge } from './OfflineIndicator';
import { PWAInstallButton } from './PWAInstallButton';
import { DynamicBrandIcon } from './DynamicBrandIcon';
import { FinancialThemeState } from '../utils/financialTheme';
import { ThemePreference } from '../types/budget';
import { getThemeModeStatusLabel } from '../utils/themeMode';
import { formatToDateStr } from '../utils/budgetUtils';
import { WeatherDateLocationBadge } from './WeatherDateLocationBadge';
import {
  getAccessToken as getGoogleSheetsAccessToken,
  GOOGLE_SHEETS_AUTH_EVENT,
  GOOGLE_SHEETS_CONFIG_EVENT,
  GoogleSheetsLinkConfig,
  loadGoogleSheetsConfig,
} from '../services/googleSheetsService';
import { deriveSheetsLiveStatus } from '../utils/sheetsSyncPlanner';
import {
  GITHUB_AUTH_EVENT,
  GITHUB_CONFIG_EVENT,
  fetchGitHubAuthStatus,
  getCachedGitHubAuthStatus,
  loadGitHubConfig,
} from '../services/githubSyncService';
import {
  GitHubLinkConfig,
  deriveGitHubLiveStatus,
} from '../utils/githubSyncPlanner';
import { GitHubMarkIcon } from './GitHubSyncCard';

export type TopBarTone = 'emerald' | 'teal' | 'sky' | 'amber' | 'rose' | 'violet';

export interface TopBarInteractionSignal {
  seq: number;
  tone: TopBarTone;
}

interface TopBarProps {
  currentTab: string;
  onTabChange: (tab: string) => void;
  onOpenAddExpense: () => void;
  onOpenExportImport: () => void;
  onOpenPdfReport?: () => void;
  onOpenShareApp?: () => void;
  onOpenSyncModal: () => void;
  onOpenGitHubSync?: () => void;
  onToggleLiteMode: () => void;
  isLiteMode?: boolean;
  viewMode?: 'desktop' | 'mobile';
  onToggleViewMode?: (mode: 'desktop' | 'mobile') => void;
  darkMode: boolean;
  themePreference?: ThemePreference;
  onToggleDarkMode: () => void;
  lang: Language;
  onToggleLanguage: () => void;
  onOpenMenu?: () => void;
  onOpenSearch: () => void;
  onOpenSecurity: () => void;
  onLockNow: () => void;
  isLockEnabled: boolean;
  onSaveData: () => void;
  lastSavedTime?: string;
  alertsCount?: number;
  alertSeverity?: 'high' | 'medium' | 'info' | 'none';
  interactionSignal?: TopBarInteractionSignal;
  onOpenNotifications: () => void;
  onOpenAdvisor?: () => void;
  onOpenPaydayDistribution?: () => void;
  onOpenSettings?: () => void;
  onOpenReconciliation?: () => void;
  onOpenPacingAdvice?: () => void;
  onOpenPptReport?: () => void;
  onOpenSmartTools?: () => void;
  soundSettings?: SoundSettings;
  onToggleSound?: () => void;
  showPeriodBackground?: boolean;
  isPureBackgroundMode?: boolean;
  onTogglePureBackground?: () => void;
  financialTheme?: FinancialThemeState;
  todayDateStr?: string;
  appUpdateAvailable?: boolean;
}

const STRIP_TONE_CLASSES: Record<
  TopBarTone,
  {
    surface: string;
    shimmer: string;
    bellBtn: string;
    bellIcon: string;
    badge: string;
  }
> = {
  rose: {
    surface:
      'bg-gradient-to-r from-rose-50 via-amber-50/90 to-rose-50 dark:from-rose-950/70 dark:via-slate-900/95 dark:to-rose-950/70 border-rose-200/90 dark:border-rose-800/70',
    shimmer: 'from-transparent via-rose-300/45 dark:via-rose-400/25 to-transparent',
    bellBtn:
      'bg-rose-600 hover:bg-rose-500 text-white border-rose-500 shadow-sm shadow-rose-500/25',
    bellIcon: 'text-white',
    badge: 'bg-white text-rose-700',
  },
  amber: {
    surface:
      'bg-gradient-to-r from-amber-50 via-yellow-50/90 to-orange-50/80 dark:from-amber-950/65 dark:via-slate-900/95 dark:to-amber-950/60 border-amber-200/90 dark:border-amber-800/70',
    shimmer: 'from-transparent via-amber-300/50 dark:via-amber-400/25 to-transparent',
    bellBtn:
      'bg-amber-500 hover:bg-amber-400 text-slate-950 border-amber-400 shadow-sm shadow-amber-500/25',
    bellIcon: 'text-slate-950',
    badge: 'bg-slate-950 text-amber-300',
  },
  sky: {
    surface:
      'bg-gradient-to-r from-sky-50 via-cyan-50/90 to-teal-50/80 dark:from-sky-950/65 dark:via-slate-900/95 dark:to-cyan-950/60 border-sky-200/90 dark:border-sky-800/70',
    shimmer: 'from-transparent via-sky-300/50 dark:via-sky-400/25 to-transparent',
    bellBtn:
      'bg-sky-600 hover:bg-sky-500 text-white border-sky-500 shadow-sm shadow-sky-500/25',
    bellIcon: 'text-white',
    badge: 'bg-white text-sky-700',
  },
  emerald: {
    surface:
      'bg-gradient-to-r from-emerald-50/95 via-teal-50/90 to-emerald-50/95 dark:from-emerald-950/60 dark:via-slate-900/95 dark:to-teal-950/60 border-emerald-200/85 dark:border-emerald-800/65',
    shimmer: 'from-transparent via-emerald-300/45 dark:via-emerald-400/25 to-transparent',
    bellBtn:
      'bg-white/90 hover:bg-white dark:bg-slate-900/85 dark:hover:bg-slate-800 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
    bellIcon: 'text-emerald-600 dark:text-emerald-400',
    badge: 'bg-emerald-600 text-white',
  },
  teal: {
    surface:
      'bg-gradient-to-r from-teal-50/95 via-slate-50 to-emerald-50/90 dark:from-teal-950/55 dark:via-slate-900/95 dark:to-slate-950 border-teal-200/80 dark:border-teal-800/60',
    shimmer: 'from-transparent via-teal-300/45 dark:via-teal-400/25 to-transparent',
    bellBtn:
      'bg-white/90 hover:bg-white dark:bg-slate-900/85 dark:hover:bg-slate-800 text-teal-700 dark:text-teal-300 border-teal-200 dark:border-teal-800',
    bellIcon: 'text-teal-600 dark:text-teal-400',
    badge: 'bg-teal-600 text-white',
  },
  violet: {
    surface:
      'bg-gradient-to-r from-indigo-50/95 via-violet-50/90 to-sky-50/90 dark:from-indigo-950/65 dark:via-slate-900/95 dark:to-violet-950/65 border-indigo-200/85 dark:border-indigo-800/70',
    shimmer: 'from-transparent via-indigo-300/45 dark:via-indigo-400/25 to-transparent',
    bellBtn:
      'bg-indigo-600 hover:bg-indigo-500 text-white border-indigo-500 shadow-sm shadow-indigo-500/25',
    bellIcon: 'text-white',
    badge: 'bg-white text-indigo-700',
  },
};

export const TopBar: React.FC<TopBarProps> = ({
  onTabChange,
  onOpenAddExpense,
  onOpenExportImport,
  onOpenShareApp,
  onOpenSyncModal,
  onOpenGitHubSync,
  onToggleLiteMode,
  isLiteMode = false,
  viewMode = 'desktop',
  onToggleViewMode,
  darkMode,
  themePreference,
  onToggleDarkMode,
  lang,
  onToggleLanguage,
  onOpenSearch,
  onOpenSecurity,
  onLockNow,
  isLockEnabled,
  onSaveData,
  alertsCount = 0,
  alertSeverity = 'none',
  interactionSignal,
  onOpenNotifications,
  onOpenSettings,
  soundSettings,
  onToggleSound,
  showPeriodBackground = true,
  isPureBackgroundMode = false,
  onTogglePureBackground,
  financialTheme,
  todayDateStr: propTodayDateStr,
  appUpdateAvailable = false,
}) => {
  const t = TRANSLATIONS[lang];
  const isAr = lang === 'ar';
  const [saveEffect, setSaveEffect] = useState(false);
  const [burstTone, setBurstTone] = useState<TopBarTone | null>(null);
  const [shimmerBurstKey, setShimmerBurstKey] = useState(0);
  const [sheetsConfig, setSheetsConfig] = useState<GoogleSheetsLinkConfig | null>(() =>
    loadGoogleSheetsConfig()
  );
  const [hasSheetsToken, setHasSheetsToken] = useState(false);
  const [githubConfig, setGithubConfig] = useState<GitHubLinkConfig | null>(() =>
    loadGitHubConfig()
  );
  const [isGitHubConnected, setIsGitHubConnected] = useState(
    () => Boolean(getCachedGitHubAuthStatus()?.connected)
  );
  const [isOnlineState, setIsOnlineState] = useState(
    () => (typeof navigator === 'undefined' ? true : navigator.onLine !== false)
  );
  const todayDateStr = propTodayDateStr || formatToDateStr(new Date());

  useEffect(() => {
    let active = true;
    const refreshSheetsState = () => {
      if (!active) return;
      setSheetsConfig(loadGoogleSheetsConfig());
      setGithubConfig(loadGitHubConfig());
      setIsOnlineState(typeof navigator === 'undefined' ? true : navigator.onLine !== false);
      void getGoogleSheetsAccessToken().then((tok) => {
        if (active) setHasSheetsToken(Boolean(tok));
      });
    };
    const refreshGitHubAuth = () => {
      const cached = getCachedGitHubAuthStatus();
      if (cached) {
        setIsGitHubConnected(Boolean(cached.connected));
      } else {
        void fetchGitHubAuthStatus()
          .then((st) => {
            if (active) setIsGitHubConnected(Boolean(st.connected));
          })
          .catch(() => {});
      }
    };
    refreshSheetsState();
    refreshGitHubAuth();
    window.addEventListener(GOOGLE_SHEETS_CONFIG_EVENT, refreshSheetsState);
    window.addEventListener(GOOGLE_SHEETS_AUTH_EVENT, refreshSheetsState);
    window.addEventListener(GITHUB_CONFIG_EVENT, refreshSheetsState);
    window.addEventListener(GITHUB_AUTH_EVENT, refreshGitHubAuth);
    window.addEventListener('online', refreshSheetsState);
    window.addEventListener('offline', refreshSheetsState);
    return () => {
      active = false;
      window.removeEventListener(GOOGLE_SHEETS_CONFIG_EVENT, refreshSheetsState);
      window.removeEventListener(GOOGLE_SHEETS_AUTH_EVENT, refreshSheetsState);
      window.removeEventListener(GITHUB_CONFIG_EVENT, refreshSheetsState);
      window.removeEventListener(GITHUB_AUTH_EVENT, refreshGitHubAuth);
      window.removeEventListener('online', refreshSheetsState);
      window.removeEventListener('offline', refreshSheetsState);
    };
  }, []);

  const sheetsStatus = deriveSheetsLiveStatus({
    config: sheetsConfig,
    hasToken: hasSheetsToken,
    isOnline: isOnlineState,
    isSyncing: sheetsConfig?.lastSyncStatus === 'syncing',
  });

  const githubStatus = deriveGitHubLiveStatus({
    config: githubConfig,
    isConnected: isGitHubConnected,
    isOnline: isOnlineState,
    isSyncing: githubConfig?.lastSyncStatus === 'syncing',
  });

  const isSoundEnabled = soundSettings?.soundEffects ?? soundSettings?.effectsEnabled ?? true;

  const triggerBarReaction = useCallback((tone: TopBarTone) => {
    setBurstTone(tone);
    setShimmerBurstKey((k) => k + 1);
  }, []);

  useEffect(() => {
    if (!burstTone) return;
    const timer = window.setTimeout(() => setBurstTone(null), 1650);
    return () => window.clearTimeout(timer);
  }, [burstTone, shimmerBurstKey]);

  useEffect(() => {
    if (!interactionSignal || interactionSignal.seq === 0) return;
    triggerBarReaction(interactionSignal.tone);
  }, [interactionSignal, triggerBarReaction]);

  useEffect(() => {
    if (!saveEffect) return;
    const timer = window.setTimeout(() => setSaveEffect(false), 2000);
    return () => clearTimeout(timer);
  }, [saveEffect]);

  const handleSaveClick = () => {
    playTapSound();
    triggerBarReaction('emerald');
    onSaveData();
    setSaveEffect(true);
  };

  // Resolve resting tone from live notifications first, then financial tier
  const restingTone: TopBarTone =
    alertsCount > 0
      ? alertSeverity === 'high'
        ? 'rose'
        : alertSeverity === 'medium'
        ? 'amber'
        : 'sky'
      : financialTheme?.tier === 'critical'
      ? 'rose'
      : financialTheme?.tier === 'caution'
      ? 'amber'
      : financialTheme?.tier === 'moderate'
      ? 'sky'
      : financialTheme?.tier === 'prosperous'
      ? 'emerald'
      : 'teal';

  const activeTone: TopBarTone = burstTone || restingTone;
  const toneStyle = STRIP_TONE_CLASSES[activeTone];

  const hasAlerts = alertsCount > 0;
  const bellThemeOverride = hasAlerts
    ? alertSeverity === 'high'
      ? STRIP_TONE_CLASSES.rose
      : alertSeverity === 'medium'
      ? STRIP_TONE_CLASSES.amber
      : STRIP_TONE_CLASSES.sky
    : toneStyle;

  const utilBtnClass =
    'top-utility-icon-shine h-7 sm:h-8 min-w-[28px] sm:min-w-[32px] px-1 sm:px-1.5 flex items-center justify-center rounded-lg bg-white/75 hover:bg-white dark:bg-slate-900/75 dark:hover:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80 text-slate-700 dark:text-slate-200 transition-all active:scale-95 shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500';

  return (
    <header
      style={{
        borderColor: 'var(--fin-border)',
      }}
      className={`sticky top-0 z-40 border-b no-print transition-colors duration-500 ${
        showPeriodBackground
          ? 'bg-white/86 dark:bg-slate-950/84 backdrop-blur-md'
          : 'bg-white dark:bg-slate-950'
      }`}
    >
      {/* Tier 1: Slim Luminous Reactive Top Utility Strip (Ordered by importance & daily usage) */}
      <div
        className={`relative overflow-hidden border-b transition-colors duration-500 ${toneStyle.surface}`}
      >
        {/* Continuous Ambient & Interaction-Triggered Shimmer Sweep */}
        <div
          key={`burst-${shimmerBurstKey}`}
          aria-hidden="true"
          className={`pointer-events-none absolute inset-y-0 w-1/3 bg-gradient-to-r ${toneStyle.shimmer} ${
            burstTone ? 'top-utility-shimmer-burst' : 'top-utility-shimmer'
          }`}
        />

        <div className="relative z-10 max-w-[1440px] mx-auto px-2 sm:px-6 h-10 flex items-center justify-between gap-2">
          {/* Start Cluster: Most urgent daily status — Notifications Bell + Live Sync */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                playTapSound();
                triggerBarReaction(hasAlerts ? (alertSeverity === 'high' ? 'rose' : 'amber') : 'sky');
                onOpenNotifications();
              }}
              title={
                hasAlerts
                  ? isAr
                    ? `التنبيهات والإشعارات (${alertsCount})`
                    : `Alertes et notifications (${alertsCount})`
                  : isAr
                  ? 'مركز الإشعارات والتنبيهات'
                  : 'Centre de notifications'
              }
              aria-label={isAr ? 'التنبيهات والإشعارات' : 'Centre de notifications'}
              className={`top-utility-icon-shine relative h-8 px-2 sm:px-2.5 flex items-center gap-1.5 rounded-lg border text-[11px] font-extrabold transition-all active:scale-95 shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${bellThemeOverride.bellBtn}`}
            >
              {hasAlerts ? (
                <BellRing className={`w-3.5 h-3.5 shrink-0 top-utility-bell-ring ${bellThemeOverride.bellIcon}`} />
              ) : (
                <Bell className={`w-3.5 h-3.5 shrink-0 ${bellThemeOverride.bellIcon}`} />
              )}
              <span className="hidden sm:inline whitespace-nowrap">
                {isAr ? 'الإشعارات' : 'Alertes'}
              </span>
              {hasAlerts && (
                <span
                  className={`min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-black font-mono tabular-nums flex items-center justify-center ${bellThemeOverride.badge}`}
                >
                  {alertsCount}
                </span>
              )}
              {hasAlerts && (
                <span
                  aria-hidden="true"
                  className="top-utility-dot-halo absolute -top-0.5 -end-0.5 w-2 h-2 rounded-full bg-amber-300 ring-1 ring-white/80"
                />
              )}
            </button>

            <ConnectivityBadge
              lang={lang}
              variant="topbar-icon"
              onClick={() => {
                playTapSound();
                triggerBarReaction('sky');
                onOpenSyncModal();
              }}
            />
          </div>

          {/* End Cluster: All Utility Icons Ordered by Daily Usage (Search/Security -> Display -> Sound/Lang -> Backup -> Install -> Settings) */}
          <div className="flex items-center gap-1 sm:gap-1.5 overflow-x-auto no-scrollbar py-0.5 min-w-0">
            {/* 1. Search Icon (Mobile/Tablet) */}
            <button
              type="button"
              onClick={() => {
                playTapSound();
                triggerBarReaction('sky');
                onOpenSearch();
              }}
              title={t.globalSearchPlaceholder}
              aria-label={t.globalSearchPlaceholder}
              className={`${utilBtnClass} lg:hidden`}
            >
              <Search className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            </button>

            {/* 2. Instant Privacy Lock / Security */}
            {isLockEnabled ? (
              <button
                type="button"
                onClick={() => {
                  playTapSound();
                  triggerBarReaction('rose');
                  onLockNow();
                }}
                title={isAr ? 'قفل التطبيق فوراً' : 'Verrouiller'}
                aria-label={isAr ? 'قفل التطبيق فوراً' : 'Verrouiller'}
                className="top-utility-icon-shine flex items-center justify-center h-8 w-8 rounded-lg bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/50 text-rose-600 dark:text-rose-300 border border-rose-200 dark:border-rose-800 transition-all active:scale-95 shrink-0 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5 rtl:rotate-180" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  playTapSound();
                  triggerBarReaction('violet');
                  onOpenSecurity();
                }}
                title={isAr ? 'الأمان وقفل التطبيق' : 'Sécurité & verrouillage'}
                aria-label={isAr ? 'الأمان وقفل التطبيق' : 'Sécurité & verrouillage'}
                className={utilBtnClass}
              >
                <Shield className="w-3.5 h-3.5 text-slate-600 dark:text-slate-300" />
              </button>
            )}

            {/* 3. View Mode (PC / Mobile) */}
            {onToggleViewMode ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    playTapSound();
                    triggerBarReaction('violet');
                    onToggleViewMode(viewMode === 'desktop' ? 'mobile' : 'desktop');
                  }}
                  title={
                    viewMode === 'desktop'
                      ? isAr
                        ? 'التبديل لنسخة الهاتف'
                        : 'Passer en version Mobile'
                      : isAr
                      ? 'التبديل لنسخة الحاسوب'
                      : 'Passer en version Bureau'
                  }
                  aria-label={
                    viewMode === 'desktop'
                      ? isAr
                        ? 'التبديل لنسخة الهاتف'
                        : 'Passer en version Mobile'
                      : isAr
                      ? 'التبديل لنسخة الحاسوب'
                      : 'Passer en version Bureau'
                  }
                  className={`${utilBtnClass} sm:hidden`}
                >
                  {viewMode === 'desktop' ? (
                    <Smartphone className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <Monitor className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  )}
                </button>
                <div className="hidden sm:flex items-center p-0.5 rounded-lg bg-white/70 dark:bg-slate-900/75 border border-slate-200/80 dark:border-slate-700/80 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      playTapSound();
                      triggerBarReaction('violet');
                      onToggleViewMode('desktop');
                    }}
                    title={isAr ? 'نسخة الحاسوب' : 'Version Bureau'}
                    aria-label={isAr ? 'نسخة الحاسوب' : 'Version Bureau'}
                    className={`top-utility-icon-shine h-7 px-1.5 flex items-center gap-1 rounded-md text-[10.5px] font-bold transition-all cursor-pointer ${
                      viewMode === 'desktop'
                        ? 'fin-primary-bg text-white shadow-2xs'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <Monitor className="w-3 h-3" />
                    <span className="hidden md:inline">{isAr ? 'حاسوب' : 'PC'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      playTapSound();
                      triggerBarReaction('violet');
                      onToggleViewMode('mobile');
                    }}
                    title={isAr ? 'نسخة الهاتف' : 'Version Mobile'}
                    aria-label={isAr ? 'نسخة الهاتف' : 'Version Mobile'}
                    className={`top-utility-icon-shine h-7 px-1.5 flex items-center gap-1 rounded-md text-[10.5px] font-bold transition-all cursor-pointer ${
                      viewMode === 'mobile'
                        ? 'fin-primary-bg text-white shadow-2xs'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <Smartphone className="w-3 h-3" />
                    <span className="hidden md:inline">{isAr ? 'هاتف' : 'Mobile'}</span>
                  </button>
                </div>
              </>
            ) : (
              <button
                type="button"
                onClick={() => {
                  playTapSound();
                  triggerBarReaction('violet');
                  onToggleLiteMode();
                }}
                title={isAr ? 'نسخة الهاتف / الحاسوب' : 'Mode Mobile / PC'}
                aria-label={isAr ? 'نسخة الهاتف / الحاسوب' : 'Mode Mobile / PC'}
                className={utilBtnClass}
              >
                <Smartphone className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              </button>
            )}

            {/* 4. Dark / Light / Auto Theme Toggle */}
            <button
              type="button"
              onClick={() => {
                playTapSound();
                triggerBarReaction(darkMode ? 'amber' : 'violet');
                onToggleDarkMode();
              }}
              title={
                themePreference
                  ? getThemeModeStatusLabel(themePreference, darkMode, lang)
                  : darkMode
                  ? isAr
                    ? 'الوضع الفاتح'
                    : 'Mode clair'
                  : isAr
                  ? 'الوضع الداكن'
                  : 'Mode sombre'
              }
              aria-label={
                themePreference
                  ? getThemeModeStatusLabel(themePreference, darkMode, lang)
                  : darkMode
                  ? 'Light mode'
                  : 'Dark mode'
              }
              className={`top-utility-icon-shine relative h-7 w-7 sm:h-8 sm:w-8 flex items-center justify-center rounded-lg border transition-all active:scale-95 cursor-pointer shrink-0 ${
                themePreference?.mode === 'auto'
                  ? 'bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:hover:bg-emerald-900/60 border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300'
                  : 'bg-white/75 hover:bg-white dark:bg-slate-900/75 dark:hover:bg-slate-800 border-slate-200/80 dark:border-slate-700/80 text-slate-700 dark:text-slate-200'
              }`}
            >
              {themePreference?.mode === 'auto' ? (
                <>
                  <SunMoon className="w-3.5 h-3.5" />
                  <span className="absolute -bottom-0.5 -end-0.5 px-0.5 rounded bg-emerald-600 text-[7px] font-mono font-bold text-white leading-tight">
                    A
                  </span>
                </>
              ) : darkMode ? (
                <Sun className="w-3.5 h-3.5 text-amber-400" />
              ) : (
                <Moon className="w-3.5 h-3.5 text-indigo-600" />
              )}
            </button>

            {/* 5. Pure Wildlife Background Toggle */}
            {showPeriodBackground && onTogglePureBackground && (
              <button
                type="button"
                onClick={() => {
                  playTapSound();
                  triggerBarReaction('teal');
                  onTogglePureBackground();
                }}
                aria-pressed={isPureBackgroundMode}
                title={
                  isAr
                    ? 'إخفاء الكتابة والبطاقات وإظهار الخلفية فقط'
                    : 'Masquer l’interface et afficher le fond seul'
                }
                aria-label={
                  isAr
                    ? 'إخفاء الكتابة والبطاقات وإظهار الخلفية فقط'
                    : 'Masquer l’interface et afficher le fond seul'
                }
                className={utilBtnClass}
              >
                <EyeOff className="w-3.5 h-3.5 text-teal-600 dark:text-emerald-400" />
              </button>
            )}

            {/* 6. Sound Effects Toggle */}
            {onToggleSound && (
              <button
                type="button"
                onClick={() => {
                  triggerBarReaction(isSoundEnabled ? 'amber' : 'emerald');
                  onToggleSound();
                }}
                title={
                  isSoundEnabled
                    ? isAr
                      ? 'كتم المؤثرات الصوتية'
                      : 'Couper les sons'
                    : isAr
                    ? 'تفعيل المؤثرات الصوتية'
                    : 'Activer les sons'
                }
                aria-label={
                  isSoundEnabled
                    ? isAr
                      ? 'كتم المؤثرات الصوتية'
                      : 'Couper les sons'
                    : isAr
                    ? 'تفعيل المؤثرات الصوتية'
                    : 'Activer les sons'
                }
                className={utilBtnClass}
              >
                {isSoundEnabled ? (
                  <Volume2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <VolumeX className="w-3.5 h-3.5 text-slate-400" />
                )}
              </button>
            )}

            {/* 7. Language Switch */}
            <button
              type="button"
              onClick={() => {
                playTapSound();
                triggerBarReaction('sky');
                onToggleLanguage();
              }}
              title={isAr ? 'تبديل اللغة' : 'Changer de langue'}
              aria-label={isAr ? 'تبديل اللغة' : 'Changer de langue'}
              className={`${utilBtnClass} px-1.5 sm:px-2 gap-0.5 sm:gap-1`}
            >
              <Languages className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span className="font-mono text-[10px] font-bold">
                {isAr ? 'FR' : 'ع'}
              </span>
            </button>

            {/* 8. Import / Export (Desktop/Tablet; accessible via Settings on small phones) */}
            <button
              type="button"
              onClick={() => {
                playTapSound();
                triggerBarReaction('sky');
                onOpenExportImport();
              }}
              title={isAr ? 'استيراد وتصدير البيانات' : 'Importer / Exporter'}
              aria-label={isAr ? 'استيراد وتصدير البيانات' : 'Importer / Exporter'}
              className={`${utilBtnClass} hidden sm:flex`}
            >
              <ArrowDownUp className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
            </button>

            {/* 9. PWA Install Icon (Desktop/Tablet; accessible via Settings/Menu on small phones) */}
            <div className="hidden sm:flex shrink-0">
              <PWAInstallButton
                lang={lang}
                variant="icon"
                onOpenShareModal={onOpenShareApp}
                onTriggerInteraction={() => triggerBarReaction('emerald')}
              />
            </div>

            {/* 10. Settings */}
            {onOpenSettings && (
              <button
                type="button"
                onClick={() => {
                  playTapSound();
                  triggerBarReaction(appUpdateAvailable ? 'emerald' : 'violet');
                  onOpenSettings();
                }}
                title={
                  appUpdateAvailable
                    ? isAr
                      ? 'الإعدادات (يتوفر تحديث جديد للتطبيق)'
                      : 'Paramètres (mise à jour disponible)'
                    : isAr
                    ? 'الإعدادات'
                    : 'Paramètres'
                }
                aria-label={
                  appUpdateAvailable
                    ? isAr
                      ? 'الإعدادات — يتوفر تحديث جديد'
                      : 'Paramètres — mise à jour disponible'
                    : isAr
                    ? 'الإعدادات'
                    : 'Paramètres'
                }
                className={
                  appUpdateAvailable
                    ? 'top-utility-icon-shine relative h-8 min-w-[32px] px-1.5 flex items-center justify-center rounded-lg bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:hover:bg-emerald-900/60 border border-emerald-400/90 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300 transition-all active:scale-95 shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500'
                    : utilBtnClass
                }
              >
                <Settings
                  className={`w-3.5 h-3.5 ${
                    appUpdateAvailable
                      ? 'text-emerald-700 dark:text-emerald-300'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                />
                {appUpdateAvailable && (
                  <span
                    aria-hidden="true"
                    className="absolute -top-0.5 -end-0.5 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-slate-950 animate-pulse"
                  />
                )}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Tier 2: Clean Main Brand Row — Brand + Weather/City Badge · Search · Primary Actions */}
      <div
        className={`max-w-[1440px] mx-auto px-2.5 sm:px-6 flex items-center justify-between gap-2 sm:gap-4 ${
          isLiteMode ? 'h-12' : 'h-13 sm:h-14'
        }`}
      >
        {/* Zone 1: Brand Wordmark & Live Date/Weather/City Badge */}
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => {
              triggerBarReaction('teal');
              onTabChange('today');
            }}
            title={
              financialTheme
                ? isAr
                  ? `${financialTheme.expressiveTitleAr} — ${financialTheme.expressiveMessageAr}`
                  : `${financialTheme.expressiveTitleFr} — ${financialTheme.expressiveMessageFr}`
                : isAr
                ? 'ميزانيتي'
                : 'Mon Budget'
            }
            className="flex items-center gap-2 text-sm sm:text-base font-extrabold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0 cursor-pointer group"
          >
            {financialTheme ? (
              <DynamicBrandIcon
                theme={financialTheme}
                size={30}
                className="rounded-xl shadow-2xs group-hover:scale-105"
              />
            ) : (
              <img
                src="/icon.svg?v=5"
                alt="ميزانيتي"
                className="w-7.5 h-7.5 rounded-xl border border-emerald-500/30 shadow-2xs shrink-0"
              />
            )}
            <span>{isAr ? 'ميزانيتي' : 'Mon Budget'}</span>
            {financialTheme && (
              <span
                style={{ color: 'var(--fin-text-accent)' }}
                className="text-[10.5px] sm:text-[11px] font-bold font-mono tabular-nums transition-colors duration-500"
              >
                <span className="hidden md:inline">
                  · {isAr ? financialTheme.shortLabelAr : financialTheme.shortLabelFr}{' '}
                </span>
                <span>{Math.round(financialTheme.clampedRemainingPct)}%</span>
              </span>
            )}
          </button>

          {/* Live Date, Weather Icon, Temperature & City Name */}
          <WeatherDateLocationBadge
            lang={lang}
            todayDate={todayDateStr}
            showDate
            showConditionLabel
            variant="topbar"
            className="min-w-0"
          />
        </div>

        {/* Zone 2: Global Search Bar (Desktop lg+) */}
        <div className="flex-1 max-w-xs sm:max-w-md mx-1 sm:mx-2 hidden lg:block">
          <button
            type="button"
            onClick={() => {
              triggerBarReaction('sky');
              onOpenSearch();
            }}
            className="w-full flex items-center justify-between px-3.5 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 hover:border-teal-500 text-slate-500 dark:text-slate-400 text-xs transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-2 truncate">
              <Search className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span className="truncate">{t.globalSearchPlaceholder}</span>
            </div>
            <kbd className="font-mono text-[10px] bg-white dark:bg-slate-900 text-slate-400 px-1.5 py-0.5 rounded-md border border-slate-200 dark:border-slate-700">
              /
            </kbd>
          </button>
        </div>

        {/* Zone 3: Primary Actions Only (Clean & Uncluttered) */}
        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          {!isLiteMode && (
            <button
              type="button"
              onClick={() => {
                playTapSound();
                triggerBarReaction('teal');
                onOpenAddExpense();
              }}
              title={isAr ? 'أدخل مصروف جديد' : 'Nouvelle dépense'}
              className="tactile-touch hidden sm:flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold text-white fin-primary-gradient rounded-xl hover:brightness-105 active:scale-95 transition-all whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 stroke-[2.8]" />
              <span className="hidden md:inline">{isAr ? 'مصروف جديد' : 'Dépense'}</span>
            </button>
          )}

          {/* Google Sheets Live Continuous Sync Quick Button */}
          <button
            type="button"
            onClick={() => {
              playTapSound();
              triggerBarReaction(sheetsStatus.tone === 'error' ? 'rose' : 'emerald');
              onOpenSyncModal();
            }}
            title={isAr ? sheetsStatus.tooltipAr : sheetsStatus.tooltipFr}
            aria-label={isAr ? sheetsStatus.tooltipAr : sheetsStatus.tooltipFr}
            className={`tactile-touch relative flex items-center justify-center gap-1.5 h-7 w-7 sm:h-8 sm:w-auto sm:px-2 md:px-2.5 text-xs font-extrabold rounded-lg sm:rounded-xl border transition-all active:scale-95 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
              sheetsStatus.tone === 'synced'
                ? 'bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:hover:bg-emerald-900/60 border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-200'
                : sheetsStatus.tone === 'syncing'
                ? 'bg-sky-50 hover:bg-sky-100 dark:bg-sky-950/60 border-sky-300 dark:border-sky-700 text-sky-800 dark:text-sky-200'
                : sheetsStatus.tone === 'error'
                ? 'bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/60 border-rose-300 dark:border-rose-700 text-rose-800 dark:text-rose-200'
                : sheetsStatus.tone === 'pending_auth' || sheetsStatus.tone === 'offline_pending'
                ? 'bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/60 border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-200'
                : 'bg-white/90 hover:bg-emerald-50 dark:bg-slate-900/90 dark:hover:bg-emerald-950/50 border-emerald-300/80 dark:border-emerald-800/80 text-emerald-700 dark:text-emerald-300'
            }`}
          >
            {sheetsStatus.tone === 'syncing' ? (
              <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
            ) : (
              <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" />
            )}
            <span className="hidden md:inline">
              {isAr ? sheetsStatus.labelAr : sheetsStatus.labelFr}
            </span>
            {sheetsStatus.isLinked && (
              <span
                aria-hidden="true"
                className={`w-2 h-2 rounded-full shrink-0 ${
                  sheetsStatus.tone === 'synced'
                    ? 'bg-emerald-500'
                    : sheetsStatus.tone === 'syncing'
                    ? 'bg-sky-500 animate-pulse'
                    : sheetsStatus.tone === 'error'
                    ? 'bg-rose-500'
                    : 'bg-amber-500 animate-pulse'
                }`}
              />
            )}
          </button>

          {/* GitHub Live Backup & Sync Quick Button */}
          <button
            type="button"
            onClick={() => {
              playTapSound();
              triggerBarReaction(githubStatus.tone === 'error' ? 'rose' : 'violet');
              if (onOpenGitHubSync) {
                onOpenGitHubSync();
              } else {
                onOpenSyncModal();
              }
            }}
            title={isAr ? githubStatus.tooltipAr : githubStatus.tooltipFr}
            aria-label={isAr ? githubStatus.tooltipAr : githubStatus.tooltipFr}
            className={`tactile-touch relative flex items-center justify-center gap-1.5 h-7 w-7 sm:h-8 sm:w-auto sm:px-2 lg:px-2.5 text-xs font-extrabold rounded-lg sm:rounded-xl border transition-all active:scale-95 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-500 ${
              githubStatus.tone === 'synced'
                ? 'bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 border-slate-800 dark:border-slate-200 text-white dark:text-slate-950'
                : githubStatus.tone === 'syncing'
                ? 'bg-sky-50 hover:bg-sky-100 dark:bg-sky-950/60 border-sky-300 dark:border-sky-700 text-sky-800 dark:text-sky-200'
                : githubStatus.tone === 'error'
                ? 'bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/60 border-rose-300 dark:border-rose-700 text-rose-800 dark:text-rose-200'
                : githubStatus.tone === 'pending_auth' || githubStatus.tone === 'offline_pending'
                ? 'bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/60 border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-200'
                : 'bg-white/90 hover:bg-slate-100 dark:bg-slate-900/90 dark:hover:bg-slate-800 border-slate-300/90 dark:border-slate-700 text-slate-800 dark:text-slate-200'
            }`}
          >
            {githubStatus.tone === 'syncing' ? (
              <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
            ) : (
              <GitHubMarkIcon className="w-3.5 h-3.5 shrink-0" />
            )}
            <span className="hidden lg:inline">
              {isAr ? githubStatus.labelAr : githubStatus.labelFr}
            </span>
            {githubStatus.isLinked && (
              <span
                aria-hidden="true"
                className={`w-2 h-2 rounded-full shrink-0 ${
                  githubStatus.tone === 'synced'
                    ? 'bg-emerald-400'
                    : githubStatus.tone === 'syncing'
                    ? 'bg-sky-500 animate-pulse'
                    : githubStatus.tone === 'error'
                    ? 'bg-rose-500'
                    : 'bg-amber-500 animate-pulse'
                }`}
              />
            )}
          </button>

          <button
            type="button"
            onClick={handleSaveClick}
            title={isAr ? 'الحفظ' : 'Sauvegarder'}
            className={`tactile-touch flex items-center gap-1 h-7 sm:h-8 px-2 sm:px-3 text-xs font-extrabold rounded-lg sm:rounded-xl transition-all cursor-pointer whitespace-nowrap shrink-0 shadow-2xs ${
              saveEffect
                ? 'bg-emerald-600 text-white border border-emerald-500'
                : 'fin-primary-bg text-white border border-transparent'
            }`}
          >
            {saveEffect ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />}
            <span className="whitespace-nowrap">
              {saveEffect
                ? isAr
                  ? 'تم الحفظ'
                  : 'Sauvegardé'
                : isAr
                ? 'حفظ'
                : 'Sauver'}
            </span>
          </button>
        </div>
      </div>
    </header>
  );
};
