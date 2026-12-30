import React, { useState, useEffect } from 'react';
import { Wifi, WifiOff, CheckCircle2, X } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { Language } from '../i18n/translations';
import { SwipeableNotificationBanner } from './SwipeableNotificationBanner';

interface ConnectivityBadgeProps {
  lang: Language;
  compact?: boolean;
  variant?: 'badge' | 'topbar-icon';
  onClick?: () => void;
}

export const ConnectivityBadge: React.FC<ConnectivityBadgeProps> = ({
  lang,
  compact = false,
  variant = 'badge',
  onClick,
}) => {
  const { isOnline } = useOnlineStatus();

  const label = isOnline
    ? lang === 'ar'
      ? 'متصل بالإنترنت — المزامنة والمستشار متاحان (انقر للمزامنة)'
      : 'En ligne — Sync et IA disponibles (cliquer pour synchroniser)'
    : lang === 'ar'
    ? 'وضع بدون إنترنت — البيانات محفوظة محلياً'
    : 'Hors-ligne — Données locales actives';

  if (variant === 'topbar-icon') {
    return (
      <button
        type="button"
        onClick={onClick}
        title={label}
        aria-label={label}
        className={`top-utility-icon-shine relative h-7.5 px-2 inline-flex items-center gap-1 rounded-lg text-[10.5px] font-bold border transition-all active:scale-95 shrink-0 cursor-pointer ${
          isOnline
            ? 'bg-white/75 hover:bg-white dark:bg-slate-900/75 dark:hover:bg-slate-800 text-emerald-700 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-800/70'
            : 'bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-300 dark:border-rose-700'
        }`}
      >
        {isOnline ? (
          <>
            <Wifi className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-300 shrink-0" />
            <span className="hidden xl:inline">{lang === 'ar' ? 'متصل' : 'En ligne'}</span>
          </>
        ) : (
          <>
            <WifiOff className="w-3.5 h-3.5 text-rose-600 dark:text-rose-300 shrink-0" />
            <span className="hidden sm:inline">{lang === 'ar' ? 'بدون نت' : 'Hors-ligne'}</span>
          </>
        )}
      </button>
    );
  }

  return (
    <span
      title={label}
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10px] font-bold border transition-colors shrink-0 ${
        isOnline
          ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
          : 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800'
      }`}
    >
      {isOnline ? (
        <>
          <Wifi className="w-3 h-3 text-emerald-600 dark:text-emerald-300" />
          {!compact && <span className="hidden sm:inline">{lang === 'ar' ? 'متصل' : 'En ligne'}</span>}
        </>
      ) : (
        <>
          <WifiOff className="w-3 h-3 text-rose-600 dark:text-rose-300" />
          <span>{lang === 'ar' ? 'بدون إنترنت' : 'Hors-ligne'}</span>
        </>
      )}
    </span>
  );
};

interface OfflineIndicatorProps {
  lang: Language;
}

export const OfflineIndicator: React.FC<OfflineIndicatorProps> = ({ lang }) => {
  const {
    isOnline,
    justReconnected,
    isOfflineReady,
    dismissOfflineReady,
  } = useOnlineStatus();

  const [dismissedOffline, setDismissedOffline] = useState(false);
  const [dismissedReconnect, setDismissedReconnect] = useState(false);

  useEffect(() => {
    if (isOnline) {
      setDismissedOffline(false);
    } else {
      setDismissedReconnect(false);
    }
  }, [isOnline]);

  useEffect(() => {
    if (justReconnected) {
      setDismissedReconnect(false);
    }
  }, [justReconnected]);

  return (
    <div className="no-print">
      {/* Swipeable Offline Mode Banner */}
      {!isOnline && !dismissedOffline && (
        <SwipeableNotificationBanner
          onDismiss={() => setDismissedOffline(true)}
          dir={lang === 'ar' ? 'rtl' : 'ltr'}
          className="fixed bottom-20 left-3 right-3 sm:left-4 sm:right-auto z-[45] max-w-md flex items-center justify-between gap-2.5 rounded-2xl bg-amber-600 text-white px-3.5 py-2.5 text-xs font-bold shadow-xl border border-amber-400/50 backdrop-blur-md cursor-grab active:cursor-grabbing"
        >
          <div className="flex items-center gap-2.5">
            <WifiOff className="w-4 h-4 shrink-0" />
            <span className="leading-snug">
              {lang === 'ar'
                ? 'أنت الآن بدون إنترنت — التطبيق يعمل بكامل ميزاته والبيانات محفوظة محلياً.'
                : 'Mode hors-ligne actif — Toutes vos données locales sont sauvegardées et accessibles.'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setDismissedOffline(true)}
            className="p-1 rounded-lg text-white/80 hover:text-white hover:bg-white/10 shrink-0"
            aria-label={lang === 'ar' ? 'إغلاق' : 'Fermer'}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </SwipeableNotificationBanner>
      )}

      {/* Reconnected Toast */}
      {isOnline && justReconnected && !dismissedReconnect && (
        <SwipeableNotificationBanner
          onDismiss={() => setDismissedReconnect(true)}
          dir={lang === 'ar' ? 'rtl' : 'ltr'}
          className="fixed bottom-20 left-3 right-3 sm:left-4 sm:right-auto z-[45] max-w-sm flex items-center justify-between gap-2 rounded-2xl bg-emerald-700 text-white px-3.5 py-2 text-xs font-bold shadow-xl border border-emerald-400/50 animate-in fade-in duration-200 cursor-grab active:cursor-grabbing"
        >
          <div className="flex items-center gap-2">
            <Wifi className="w-4 h-4 text-emerald-200 shrink-0" />
            <span>
              {lang === 'ar' ? 'تمت استعادة الاتصال بالإنترنت ✓' : 'Connexion rétablie (En ligne) ✓'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setDismissedReconnect(true)}
            className="p-1 rounded-lg text-white/80 hover:text-white hover:bg-white/10 shrink-0"
            aria-label={lang === 'ar' ? 'إغلاق' : 'Fermer'}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </SwipeableNotificationBanner>
      )}

      {/* SW Offline Cache Ready Toast */}
      {isOfflineReady && isOnline && (
        <SwipeableNotificationBanner
          onDismiss={dismissOfflineReady}
          dir={lang === 'ar' ? 'rtl' : 'ltr'}
          className="fixed bottom-20 right-3 left-3 sm:left-auto sm:right-4 z-[45] max-w-sm flex items-center justify-between gap-2.5 rounded-2xl bg-slate-900 text-white px-3.5 py-2.5 text-xs font-bold shadow-xl border border-emerald-500/40 cursor-grab active:cursor-grabbing"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>
              {lang === 'ar' ? 'التطبيق جاهز الآن للعمل بدون إنترنت!' : 'Application prête pour le mode hors-ligne !'}
            </span>
          </div>
          <button
            type="button"
            onClick={dismissOfflineReady}
            className="p-1 text-neutral-400 hover:text-white"
            aria-label={lang === 'ar' ? 'إغلاق' : 'Fermer'}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </SwipeableNotificationBanner>
      )}
    </div>
  );
};
