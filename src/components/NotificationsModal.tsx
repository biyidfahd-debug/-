import React, { useState, useEffect, useRef, useMemo } from 'react';
import { formatDateTimeLatin, formatMAD } from '../utils/budgetUtils';
import {
  X,
  Bell,
  BellRing,
  AlertTriangle,
  Calendar,
  CheckCircle2,
  DollarSign,
  ShieldAlert,
  Send,
  Archive,
  RotateCcw,
  Trash2,
  Eye,
  Pin,
  History,
  Landmark,
  Scissors,
} from 'lucide-react';
import { MonthBudget } from '../types/budget';
import { Language } from '../i18n/translations';
import {
  BudgetAlert,
  ArchivedNotificationEntry,
  ToastNotificationEntry,
  checkBudgetAlerts,
  getAlertSignature,
  loadReadAlertSignatures,
  loadArchivedNotifications,
  loadToastNotificationLog,
  markAlertsAsRead,
  restoreArchivedNotification,
  restoreAllArchivedNotifications,
  removeArchivedNotification,
  clearArchivedNotifications,
  clearToastNotificationLog,
  isBrowserNotificationSupported,
  requestNotificationPermission,
  sendBrowserNotification,
} from '../services/notificationService';
import { playNotificationRingtoneByState } from '../services/audioService';
import { computeFinancialTheme } from '../utils/financialTheme';
import { SwipeableNotificationBanner } from './SwipeableNotificationBanner';

interface NotificationsModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentBudget: MonthBudget;
  allMonths?: Record<string, MonthBudget>;
  currentDay: number;
  onNavigateToTab?: (tabId: string) => void;
  onOpenPaydayDistribution?: () => void;
  onOpenPaydayArrivalModal?: () => void;
  onApplyEnvelopeTrim?: (
    sourceItemId: string,
    targetItemId: string,
    amount: number,
    reason: string
  ) => void;
  readSignatures?: Set<string>;
  archivedEntries?: ArchivedNotificationEntry[];
  toastLog?: ToastNotificationEntry[];
  onMarkAlertsRead?: (alerts: BudgetAlert[], reason: 'viewed' | 'swiped') => void;
  onRestoreArchived?: (signature: string) => void;
  onRestoreAllArchived?: () => void;
  onRemoveArchived?: (signature: string) => void;
  onClearArchived?: () => void;
  onClearToastLog?: () => void;
  lang: Language;
}

export const NotificationsModal: React.FC<NotificationsModalProps> = ({
  isOpen,
  onClose,
  currentBudget,
  allMonths,
  currentDay,
  onOpenPaydayDistribution,
  onOpenPaydayArrivalModal,
  onApplyEnvelopeTrim,
  readSignatures: externalReadSignatures,
  archivedEntries: externalArchivedEntries,
  toastLog: externalToastLog,
  onMarkAlertsRead,
  onRestoreArchived,
  onRestoreAllArchived,
  onRemoveArchived,
  onClearArchived,
  onClearToastLog,
  lang,
}) => {
  const [viewMode, setViewMode] = useState<'unread' | 'history'>('unread');
  const [filterCategory, setFilterCategory] = useState<'all' | 'fixed_bill' | 'envelope' | 'payday'>('all');
  const [browserPermission, setBrowserPermission] = useState<string>('default');
  const [isRequesting, setIsRequesting] = useState(false);

  // Local fallbacks when modal is used standalone without parent-managed state
  const [localReadSigs, setLocalReadSigs] = useState<Set<string>>(() => loadReadAlertSignatures());
  const [localArchive, setLocalArchive] = useState<ArchivedNotificationEntry[]>(() =>
    loadArchivedNotifications()
  );
  const [localToastLog, setLocalToastLog] = useState<ToastNotificationEntry[]>(() =>
    loadToastNotificationLog()
  );

  // Signatures the user explicitly pins to stay unread when closing
  const [pinnedSignatures, setPinnedSignatures] = useState<Set<string>>(new Set());
  // Signatures of unread alerts rendered during this open session (auto-marked read on close)
  const viewedMapRef = useRef<Map<string, BudgetAlert>>(new Map());

  const readSigs = externalReadSignatures ?? localReadSigs;
  const archivedEntries = externalArchivedEntries ?? localArchive;
  const toastLog = externalToastLog ?? localToastLog;

  const wasOpenRef = useRef(false);

  useEffect(() => {
    const justOpened = isOpen && !wasOpenRef.current;
    wasOpenRef.current = isOpen;
    if (!isOpen) return;

    if (justOpened) {
      setViewMode('unread');
      setPinnedSignatures(new Set());
      viewedMapRef.current.clear();
      if (isBrowserNotificationSupported()) {
        setBrowserPermission(Notification.permission);
      }
    }
    if (!externalReadSignatures) setLocalReadSigs(loadReadAlertSignatures());
    if (!externalArchivedEntries) setLocalArchive(loadArchivedNotifications());
    if (!externalToastLog) setLocalToastLog(loadToastNotificationLog());
  }, [isOpen, externalReadSignatures, externalArchivedEntries, externalToastLog]);

  const allGeneratedAlerts = useMemo(() => {
    const nextMonthNum = currentBudget.month === 12 ? 1 : currentBudget.month + 1;
    const nextYearNum = currentBudget.month === 12 ? currentBudget.year + 1 : currentBudget.year;
    const nextMonthId = `${nextYearNum}-${String(nextMonthNum).padStart(2, '0')}`;
    const nextMonthBudget = allMonths ? allMonths[nextMonthId] : undefined;
    return checkBudgetAlerts(currentBudget, currentDay, lang, nextMonthBudget);
  }, [currentBudget, allMonths, currentDay, lang]);

  const unreadAlerts = useMemo(
    () =>
      allGeneratedAlerts.filter(
        (alert) => !readSigs.has(getAlertSignature(currentBudget.id, alert))
      ),
    [allGeneratedAlerts, readSigs, currentBudget.id]
  );

  const liveFinancialTheme = useMemo(
    () => computeFinancialTheme(currentBudget, lang),
    [currentBudget, lang]
  );

  const openedSoundPlayedRef = useRef(false);
  useEffect(() => {
    if (!isOpen) {
      openedSoundPlayedRef.current = false;
      return;
    }
    if (openedSoundPlayedRef.current) return;
    openedSoundPlayedRef.current = true;

    const topSeverity = unreadAlerts.some((a) => a.severity === 'high')
      ? 'high'
      : unreadAlerts.some((a) => a.severity === 'medium')
      ? 'medium'
      : unreadAlerts.length > 0
      ? 'info'
      : undefined;

    playNotificationRingtoneByState({
      severity: topSeverity,
      tier: liveFinancialTheme.tier,
    });
  }, [isOpen, unreadAlerts, liveFinancialTheme.tier]);

  const filteredUnread = useMemo(
    () =>
      unreadAlerts.filter((a) => {
        if (filterCategory === 'all') return true;
        return a.category === filterCategory;
      }),
    [unreadAlerts, filterCategory]
  );

  // Track currently displayed unread alerts as viewed during this modal session
  useEffect(() => {
    if (!isOpen || viewMode !== 'unread') return;
    filteredUnread.forEach((alert) => {
      const sig = getAlertSignature(currentBudget.id, alert);
      viewedMapRef.current.set(sig, alert);
    });
  }, [isOpen, viewMode, filteredUnread, currentBudget.id]);

  const commitViewedOnClose = () => {
    const alertsToMarkRead: BudgetAlert[] = [];
    viewedMapRef.current.forEach((alert, sig) => {
      if (!pinnedSignatures.has(sig) && !readSigs.has(sig)) {
        alertsToMarkRead.push(alert);
      }
    });
    if (alertsToMarkRead.length > 0) {
      if (onMarkAlertsRead) {
        onMarkAlertsRead(alertsToMarkRead, 'viewed');
      } else {
        const res = markAlertsAsRead(currentBudget.id, alertsToMarkRead, 'viewed');
        setLocalReadSigs(res.readSignatures);
        setLocalArchive(res.archived);
      }
    }
    viewedMapRef.current.clear();
  };

  const handleClose = () => {
    commitViewedOnClose();
    onClose();
  };

  const handleCloseRef = useRef(handleClose);
  handleCloseRef.current = handleClose;

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleCloseRef.current();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSwipeOrReadAlert = (alert: BudgetAlert, reason: 'viewed' | 'swiped') => {
    const sig = getAlertSignature(currentBudget.id, alert);
    viewedMapRef.current.delete(sig);
    setPinnedSignatures((prev) => {
      if (!prev.has(sig)) return prev;
      const next = new Set(prev);
      next.delete(sig);
      return next;
    });

    if (onMarkAlertsRead) {
      onMarkAlertsRead([alert], reason);
    } else {
      const res = markAlertsAsRead(currentBudget.id, [alert], reason);
      setLocalReadSigs(res.readSignatures);
      setLocalArchive(res.archived);
    }
  };

  const handleMarkAllRead = () => {
    if (unreadAlerts.length === 0) return;
    viewedMapRef.current.clear();
    setPinnedSignatures(new Set());
    if (onMarkAlertsRead) {
      onMarkAlertsRead(unreadAlerts, 'viewed');
    } else {
      const res = markAlertsAsRead(currentBudget.id, unreadAlerts, 'viewed');
      setLocalReadSigs(res.readSignatures);
      setLocalArchive(res.archived);
    }
  };

  const handleTogglePin = (alert: BudgetAlert) => {
    const sig = getAlertSignature(currentBudget.id, alert);
    setPinnedSignatures((prev) => {
      const next = new Set(prev);
      if (next.has(sig)) {
        next.delete(sig);
      } else {
        next.add(sig);
      }
      return next;
    });
  };

  const handleRestoreOne = (signature: string) => {
    if (onRestoreArchived) {
      onRestoreArchived(signature);
    } else {
      const res = restoreArchivedNotification(signature);
      setLocalReadSigs(res.readSignatures);
      setLocalArchive(res.archived);
    }
  };

  const handleRestoreAll = () => {
    if (onRestoreAllArchived) {
      onRestoreAllArchived();
    } else {
      const res = restoreAllArchivedNotifications(currentBudget.id);
      setLocalReadSigs(res.readSignatures);
      setLocalArchive(res.archived);
    }
  };

  const handleRemoveArchived = (signature: string) => {
    if (onRemoveArchived) {
      onRemoveArchived(signature);
    } else {
      setLocalArchive(removeArchivedNotification(signature));
    }
  };

  const handleClearAllHistory = () => {
    if (onClearArchived) {
      onClearArchived();
    } else {
      setLocalArchive(clearArchivedNotifications());
    }
    if (onClearToastLog) {
      onClearToastLog();
    } else {
      setLocalToastLog(clearToastNotificationLog());
    }
  };

  const handleEnableNotifications = async () => {
    setIsRequesting(true);
    const granted = await requestNotificationPermission();
    if (isBrowserNotificationSupported()) {
      setBrowserPermission(Notification.permission);
    }
    setIsRequesting(false);
    if (granted) {
      sendBrowserNotification(
        lang === 'ar' ? '🎉 تم تفعيل الإشعارات بنجاح' : '🎉 Notifications activées',
        lang === 'ar'
          ? 'ستصلك تذكيرات فورية بالأجال وتنبيهات تجاوز الأظرفة المالية للأخ فهد.'
          : 'Vous recevrez désormais les rappels d’échéances et dépassements.'
      );
    }
  };

  const handleTestNotification = () => {
    const topSeverity = unreadAlerts.some((a) => a.severity === 'high')
      ? 'high'
      : unreadAlerts.some((a) => a.severity === 'medium')
      ? 'medium'
      : undefined;
    sendBrowserNotification(
      lang === 'ar' ? '🔔 إشعار تجريبي - ميزانيتي' : '🔔 Notification test',
      lang === 'ar'
        ? `${liveFinancialTheme.expressiveTitleAr} — ${liveFinancialTheme.expressiveMessageAr}`
        : `${liveFinancialTheme.expressiveTitleFr} — ${liveFinancialTheme.expressiveMessageFr}`,
      '/pwa-192x192.png',
      {
        uniqueTag: true,
        severity: topSeverity,
        tier: liveFinancialTheme.tier,
      }
    );
  };

  const highAlerts = filteredUnread.filter((a) => a.severity === 'high');
  const mediumAlerts = filteredUnread.filter((a) => a.severity === 'medium');
  const infoAlerts = filteredUnread.filter(
    (a) => a.severity === 'info' || a.severity === 'success'
  );

  const fixedCount = unreadAlerts.filter((a) => a.category === 'fixed_bill').length;
  const envelopeCount = unreadAlerts.filter((a) => a.category === 'envelope').length;
  const paydayCount = unreadAlerts.filter((a) => a.category === 'payday').length;
  const totalHistoryCount = archivedEntries.length + toastLog.length;

  const formatShortTime = (ts: number) => {
    try {
      return formatDateTimeLatin(ts, lang, {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return '';
    }
  };

  const renderUnreadAlertCard = (
    alert: BudgetAlert,
    variant: 'red' | 'amber' | 'blue' | 'emerald'
  ) => {
    const sig = getAlertSignature(currentBudget.id, alert);
    const isPinned = pinnedSignatures.has(sig);

    const cardColors =
      variant === 'red'
        ? 'bg-red-50/80 dark:bg-red-950/30 border-red-200 dark:border-red-900/50'
        : variant === 'amber'
        ? 'bg-amber-50/80 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900/50'
        : variant === 'emerald'
        ? 'bg-emerald-50/85 dark:bg-emerald-950/35 border-emerald-200 dark:border-emerald-900/50'
        : 'bg-blue-50/80 dark:bg-blue-950/30 border-blue-200 dark:border-blue-900/50';

    const titleColor =
      variant === 'red'
        ? 'text-red-800 dark:text-red-300'
        : variant === 'amber'
        ? 'text-amber-900 dark:text-amber-200'
        : variant === 'emerald'
        ? 'text-emerald-900 dark:text-emerald-200'
        : 'text-blue-900 dark:text-blue-200';

    const bodyColor =
      variant === 'red'
        ? 'text-red-700/90 dark:text-red-300/80'
        : variant === 'amber'
        ? 'text-amber-800/90 dark:text-amber-300/80'
        : variant === 'emerald'
        ? 'text-emerald-800/90 dark:text-emerald-300/80'
        : 'text-blue-800/90 dark:text-blue-300/80';

    const badgeColor =
      variant === 'red'
        ? 'bg-red-100 dark:bg-red-900/60 text-red-700 dark:text-red-300'
        : variant === 'amber'
        ? 'bg-amber-100 dark:bg-amber-900/60 text-amber-800 dark:text-amber-300'
        : variant === 'emerald'
        ? 'bg-emerald-100 dark:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300'
        : 'bg-blue-100 dark:bg-blue-900/60 text-blue-700 dark:text-blue-300';

    const badgeText =
      alert.type === 'fixed_paid'
        ? lang === 'ar'
          ? 'التزام ثابت مؤدى ✓'
          : 'Charge fixe réglée ✓'
        : alert.type === 'due_overdue'
        ? lang === 'ar'
          ? 'تأخر الأجل'
          : 'En retard'
        : alert.subtype === 'month_end_5d_deficit'
        ? lang === 'ar'
          ? 'توقع عجز -5 أيام'
          : 'Déficit J-5'
        : alert.type === 'envelope_depletion_forecast'
        ? lang === 'ar'
          ? 'توقع نفاد مبكر'
          : 'Prévision épuisement'
        : variant === 'red'
        ? alert.category === 'fixed_bill'
          ? alert.type === 'envelope_exceeded'
            ? lang === 'ar'
              ? 'زيادة مخصص ثابت'
              : 'Fixe dépassé'
            : lang === 'ar'
            ? 'أجل عاجل'
            : 'Urgent'
          : lang === 'ar'
          ? 'تجاوز ظرف'
          : 'Dépassement'
        : variant === 'amber'
        ? alert.category === 'fixed_bill'
          ? lang === 'ar'
            ? 'أجل قريب'
            : 'Échéance'
          : lang === 'ar'
          ? 'ظرف وشيك'
          : 'Enveloppe'
        : variant === 'emerald'
        ? lang === 'ar'
          ? 'تم صب الأجرة'
          : 'Salaire crédité'
        : lang === 'ar'
        ? 'دورة الأجرة'
        : 'Salaire';

    return (
      <SwipeableNotificationBanner
        key={sig}
        onDismiss={() => handleSwipeOrReadAlert(alert, 'swiped')}
        className={`p-3.5 rounded-xl border space-y-2.5 cursor-grab active:cursor-grabbing ${cardColors}`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="space-y-1 flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className={`font-bold text-xs ${titleColor}`}>{alert.title}</span>
              <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${badgeColor}`}>
                {badgeText}
              </span>
            </div>
            <p className={`text-xs leading-relaxed ${bodyColor}`}>{alert.message}</p>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => handleTogglePin(alert)}
              title={
                isPinned
                  ? lang === 'ar'
                    ? 'إلغاء التثبيت (سيُعتبر مقروءاً عند الإغلاق)'
                    : 'Détacher'
                  : lang === 'ar'
                  ? 'إبقاء غير مقروء'
                  : 'Garder non lu'
              }
              className={`p-1.5 rounded-lg transition-colors ${
                isPinned
                  ? 'bg-emerald-600 text-white'
                  : 'text-neutral-500 hover:bg-white/70 dark:hover:bg-neutral-800/70'
              }`}
            >
              <Pin className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => handleSwipeOrReadAlert(alert, 'swiped')}
              title={lang === 'ar' ? 'تم الاطلاع / سحب' : 'Marquer comme lu'}
              className="p-1.5 rounded-lg text-neutral-600 dark:text-neutral-300 hover:bg-white/80 dark:hover:bg-neutral-800 transition-colors"
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            </button>
          </div>
        </div>

        {/* 5-Day Early Month-End Deficit Forecast: Trimmable Envelopes Suggestions */}
        {alert.trimmableSuggestions && alert.trimmableSuggestions.length > 0 && alert.itemId && (
          <div className="pt-2 border-t border-black/10 dark:border-white/10 space-y-1.5">
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-700 dark:text-slate-200">
              <Scissors className="w-3.5 h-3.5 text-teal-600 dark:text-emerald-400 shrink-0" />
              <span>
                {lang === 'ar'
                  ? 'أظرفة مقترح تقليصها لتفادي العجز:'
                  : 'Enveloppes suggérées à réduire :'}
              </span>
            </div>
            <div className="space-y-1.5">
              {alert.trimmableSuggestions.map((sug) => (
                <div
                  key={sug.itemId}
                  className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-white/85 dark:bg-neutral-900/70 border border-neutral-200/80 dark:border-neutral-700/80 text-xs"
                >
                  <div className="min-w-0 flex-1">
                    <div className="font-bold text-slate-800 dark:text-slate-100 truncate">
                      {sug.itemName}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                      {lang === 'ar'
                        ? `متبقي: ${formatMAD(sug.currentRemaining, lang)} · تقليص: -${formatMAD(sug.suggestedCutAmount, lang)}`
                        : `Reste : ${formatMAD(sug.currentRemaining, lang)} · Réduction : -${formatMAD(sug.suggestedCutAmount, lang)}`}
                    </div>
                  </div>
                  {onApplyEnvelopeTrim && (
                    <button
                      type="button"
                      onClick={() => {
                        onApplyEnvelopeTrim(
                          sug.itemId,
                          alert.itemId!,
                          sug.suggestedCutAmount,
                          lang === 'ar'
                            ? 'تقليص استباقي قبل نهاية الشهر لتفادي العجز'
                            : 'Rééquilibrage anticipé fin de cycle'
                        );
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-[11px] font-bold shrink-0 cursor-pointer transition-colors"
                    >
                      {lang === 'ar' ? 'تقليص وتحويل' : 'Réduire & couvrir'}
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {alert.type === 'payday' && (onOpenPaydayArrivalModal || onOpenPaydayDistribution) && (
          <div className="flex flex-wrap items-center gap-2">
            {onOpenPaydayArrivalModal && (
              <button
                type="button"
                onClick={() => {
                  handleSwipeOrReadAlert(alert, 'viewed');
                  onClose();
                  onOpenPaydayArrivalModal();
                }}
                className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                <Landmark className="w-3.5 h-3.5" />
                <span>
                  {lang === 'ar'
                    ? 'رسالة دخول الأجرة وبداية الشهر'
                    : 'Gérer l’arrivée du salaire'}
                </span>
              </button>
            )}
            {onOpenPaydayDistribution && (
              <button
                type="button"
                onClick={() => {
                  handleSwipeOrReadAlert(alert, 'viewed');
                  onClose();
                  onOpenPaydayDistribution();
                }}
                className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                <DollarSign className="w-3.5 h-3.5" />
                <span>
                  {lang === 'ar'
                    ? 'توزيع الأجرة بنقرة واحدة'
                    : 'Répartir en 1 clic'}
                </span>
              </button>
            )}
          </div>
        )}
      </SwipeableNotificationBanner>
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
    >
      <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200 dark:border-neutral-800 w-full max-w-lg overflow-hidden shadow-2xl flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="p-5 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-700 text-white">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/20 backdrop-blur-sm flex items-center justify-center">
              <BellRing className="w-5 h-5 text-white" />
            </div>
            <div>
              <h2 className="text-base font-bold">
                {lang === 'ar' ? 'مركز الإشعارات الذكية' : 'Centre de notifications'}
              </h2>
              <p className="text-xs text-emerald-100">
                {lang === 'ar'
                  ? 'اسحب أي إشعار لإخفائه، أو ارجع للإشعارات المقروءة في السجل'
                  : 'Glissez pour masquer ou consultez vos alertes lues dans l’historique'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label={lang === 'ar' ? 'إغلاق' : 'Fermer'}
            className="p-2 rounded-xl text-white/80 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Primary Switcher: Unread vs History (Archive) */}
        <div className="flex border-b border-neutral-200 dark:border-neutral-800 bg-neutral-100 dark:bg-neutral-900 p-2 gap-2">
          <button
            type="button"
            onClick={() => setViewMode('unread')}
            className={`flex-1 py-2 px-3 rounded-xl text-xs font-extrabold transition-all flex items-center justify-center gap-1.5 ${
              viewMode === 'unread'
                ? 'bg-white dark:bg-neutral-800 text-emerald-700 dark:text-emerald-300 shadow-xs border border-emerald-200 dark:border-emerald-800'
                : 'text-neutral-600 dark:text-neutral-400 hover:bg-neutral-200/70 dark:hover:bg-neutral-800/70'
            }`}
          >
            <Bell className="w-3.5 h-3.5" />
            <span>{lang === 'ar' ? 'جديدة (غير مقروءة)' : 'Non lues'}</span>
            {unreadAlerts.length > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-mono">
                {unreadAlerts.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setViewMode('history')}
            className={`flex-1 py-2 px-3 rounded-xl text-xs font-extrabold transition-all flex items-center justify-center gap-1.5 ${
              viewMode === 'history'
                ? 'bg-white dark:bg-neutral-800 text-teal-700 dark:text-teal-300 shadow-xs border border-teal-200 dark:border-teal-800'
                : 'text-neutral-600 dark:text-neutral-400 hover:bg-neutral-200/70 dark:hover:bg-neutral-800/70'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>{lang === 'ar' ? 'المقروءة والسجل' : 'Historique / Lues'}</span>
            {totalHistoryCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-neutral-200 dark:bg-neutral-700 text-neutral-700 dark:text-neutral-200 text-[10px] font-mono">
                {totalHistoryCount}
              </span>
            )}
          </button>
        </div>

        {/* Category Filter Tabs (Unread mode) */}
        {viewMode === 'unread' && (
          <div className="flex border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/50 p-2 gap-1.5">
            <button
              type="button"
              onClick={() => setFilterCategory('all')}
              className={`flex-1 py-1.5 px-2.5 rounded-xl text-xs font-bold transition-all ${
                filterCategory === 'all'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-neutral-600 dark:text-neutral-400 hover:bg-neutral-200 dark:hover:bg-neutral-800'
              }`}
            >
              {lang === 'ar' ? 'الكل' : 'Toutes'} ({unreadAlerts.length})
            </button>
            <button
              type="button"
              onClick={() => setFilterCategory('fixed_bill')}
              className={`flex-1 py-1.5 px-2.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1 ${
                filterCategory === 'fixed_bill'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-neutral-600 dark:text-neutral-400 hover:bg-neutral-200 dark:hover:bg-neutral-800'
              }`}
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>{lang === 'ar' ? 'الفواتير' : 'Factures'}</span>
              <span className="text-[10px] opacity-80">({fixedCount})</span>
            </button>
            <button
              type="button"
              onClick={() => setFilterCategory('envelope')}
              className={`flex-1 py-1.5 px-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1 ${
                filterCategory === 'envelope'
                  ? 'bg-amber-600 text-white shadow-xs'
                  : 'text-neutral-600 dark:text-neutral-400 hover:bg-neutral-200 dark:hover:bg-neutral-800'
              }`}
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>{lang === 'ar' ? 'الأظرفة' : 'Enveloppes'}</span>
              <span className="text-[10px] opacity-80">({envelopeCount})</span>
            </button>
            <button
              type="button"
              onClick={() => setFilterCategory('payday')}
              className={`flex-1 py-1.5 px-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1 ${
                filterCategory === 'payday'
                  ? 'bg-teal-600 text-white shadow-xs'
                  : 'text-neutral-600 dark:text-neutral-400 hover:bg-neutral-200 dark:hover:bg-neutral-800'
              }`}
            >
              <Landmark className="w-3.5 h-3.5" />
              <span>{lang === 'ar' ? 'الأجرة' : 'Salaire'}</span>
              <span className="text-[10px] opacity-80">({paydayCount})</span>
            </button>
          </div>
        )}

        {/* Browser Notification Banner */}
        <div className="p-3 bg-emerald-50 dark:bg-emerald-950/30 border-b border-emerald-100 dark:border-emerald-900/40 flex items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 text-emerald-900 dark:text-emerald-200">
            <Bell className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>
              {browserPermission === 'granted'
                ? lang === 'ar'
                  ? 'إشعارات المتصفح والنظام مفعّلة ✅'
                  : 'Notifications système activées ✅'
                : lang === 'ar'
                ? 'فعّل إشعارات الهاتف لتصلك التنبيهات في وقتها'
                : 'Activez les notifications pour recevoir les alertes'}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {browserPermission === 'granted' ? (
              <button
                type="button"
                onClick={handleTestNotification}
                className="px-2.5 py-1 bg-white dark:bg-neutral-800 text-emerald-700 dark:text-emerald-300 rounded-lg border border-emerald-200 dark:border-emerald-800 font-medium hover:bg-emerald-100 transition-colors flex items-center gap-1 text-[11px]"
              >
                <Send className="w-3 h-3" />
                <span>{lang === 'ar' ? 'تجربة إشعار' : 'Tester'}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleEnableNotifications}
                disabled={isRequesting}
                className="px-3 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold transition-colors shadow-xs text-[11px]"
              >
                {isRequesting
                  ? lang === 'ar'
                    ? 'جارٍ التفعيل...'
                    : 'Activation...'
                  : lang === 'ar'
                  ? 'تفعيل الآن 🔔'
                  : 'Activer 🔔'}
              </button>
            )}
          </div>
        </div>

        {/* Body Content */}
        <div className="p-5 overflow-y-auto space-y-4 flex-1">
          {viewMode === 'unread' ? (
            filteredUnread.length === 0 ? (
              <div className="text-center py-10 space-y-3">
                <div className="w-14 h-14 rounded-full bg-emerald-100 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 mx-auto flex items-center justify-center">
                  <CheckCircle2 className="w-8 h-8" />
                </div>
                <h3 className="font-bold text-neutral-900 dark:text-white">
                  {lang === 'ar'
                    ? 'لا توجد إشعارات معلقة حالياً!'
                    : 'Aucune notification en attente !'}
                </h3>
                <p className="text-xs text-neutral-500 max-w-sm mx-auto">
                  {lang === 'ar'
                    ? 'تم الاطلاع على جميع التنبيهات أو سحبها. يمكنك الرجوع إليها في أي وقت من تبويب السجل.'
                    : 'Toutes les alertes ont été lues ou masquées. Vous pouvez les retrouver dans l’historique.'}
                </p>
                {totalHistoryCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setViewMode('history')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-emerald-300 border border-teal-200 dark:border-teal-800 text-xs font-bold hover:bg-teal-100 transition-colors"
                  >
                    <History className="w-3.5 h-3.5" />
                    <span>
                      {lang === 'ar'
                        ? `الرجوع إلى السجل المقروء (${totalHistoryCount})`
                        : `Voir l’historique (${totalHistoryCount})`}
                    </span>
                  </button>
                )}
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between gap-2 text-[11px] text-neutral-500 dark:text-neutral-400 bg-neutral-50 dark:bg-neutral-800/50 px-3 py-2 rounded-xl border border-neutral-200/70 dark:border-neutral-800">
                  <span className="flex items-center gap-1.5">
                    <Eye className="w-3.5 h-3.5 text-emerald-600" />
                    <span>
                      {lang === 'ar'
                        ? 'اسحب الإشعار يميناً أو يساراً لإخفائه، أو أغلقه ليُحفظ في السجل'
                        : 'Glissez pour masquer, ou fermez pour archiver automatiquement'}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={handleMarkAllRead}
                    className="text-emerald-700 dark:text-emerald-400 font-bold hover:underline shrink-0"
                  >
                    {lang === 'ar' ? 'قراءة الكل' : 'Tout lire'}
                  </button>
                </div>

                {/* High severity */}
                {highAlerts.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-red-600 dark:text-red-400">
                      <ShieldAlert className="w-4 h-4" />
                      <span>
                        {lang === 'ar' ? 'تنبيهات عاجلة واستحقاقات' : 'Alertes urgentes'} (
                        {highAlerts.length})
                      </span>
                    </div>
                    {highAlerts.map((alert) => renderUnreadAlertCard(alert, 'red'))}
                  </div>
                )}

                {/* Medium severity */}
                {mediumAlerts.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-amber-600 dark:text-amber-400">
                      <AlertTriangle className="w-4 h-4" />
                      <span>
                        {lang === 'ar'
                          ? 'تذكيرات بالأجل واقتراب نفاذ الأظرفة'
                          : 'Rappels préventifs'}{' '}
                        ({mediumAlerts.length})
                      </span>
                    </div>
                    {mediumAlerts.map((alert) => renderUnreadAlertCard(alert, 'amber'))}
                  </div>
                )}

                {/* Info / Payday / Fixed Paid Confirmations */}
                {infoAlerts.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-400">
                      <Calendar className="w-4 h-4" />
                      <span>
                        {lang === 'ar'
                          ? 'تأكيدات أداء الثوابت والأجرة'
                          : 'Confirmations fixes & Salaire'}
                      </span>
                    </div>
                    {infoAlerts.map((alert) =>
                      renderUnreadAlertCard(
                        alert,
                        alert.severity === 'success' ? 'emerald' : 'blue'
                      )
                    )}
                  </div>
                )}
              </>
            )
          ) : (
            /* History / Archive View */
            <div className="space-y-4">
              {totalHistoryCount === 0 ? (
                <div className="text-center py-10 space-y-2">
                  <Archive className="w-10 h-10 text-neutral-300 dark:text-neutral-700 mx-auto" />
                  <h3 className="text-sm font-bold text-neutral-700 dark:text-neutral-300">
                    {lang === 'ar' ? 'سجل الإشعارات فارغ حالياً' : 'Historique vide'}
                  </h3>
                  <p className="text-xs text-neutral-500">
                    {lang === 'ar'
                      ? 'أي إشعار تتم قراءته أو سحبه سيظهر هنا لتتمكن من الرجوع إليه لاحقاً.'
                      : 'Toute alerte lue ou glissée apparaîtra ici.'}
                  </p>
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-neutral-600 dark:text-neutral-300">
                      {lang === 'ar'
                        ? 'إشعارات تمت قراءتها أو سحبها (يمكن استعادتها)'
                        : 'Alertes lues / masquées (restaurables)'}
                    </span>
                    <div className="flex items-center gap-2">
                      {archivedEntries.length > 0 && (
                        <button
                          type="button"
                          onClick={handleRestoreAll}
                          className="text-[11px] font-bold text-teal-700 dark:text-emerald-400 hover:underline flex items-center gap-1"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>{lang === 'ar' ? 'استعادة الكل' : 'Tout restaurer'}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={handleClearAllHistory}
                        className="text-[11px] font-bold text-rose-600 dark:text-rose-400 hover:underline flex items-center gap-1"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>{lang === 'ar' ? 'مسح السجل' : 'Vider'}</span>
                      </button>
                    </div>
                  </div>

                  {archivedEntries.length > 0 && (
                    <div className="space-y-2">
                      {archivedEntries.map((entry) => (
                        <div
                          key={entry.signature}
                          className="p-3 rounded-xl bg-neutral-50 dark:bg-neutral-800/60 border border-neutral-200 dark:border-neutral-800 flex items-start justify-between gap-2"
                        >
                          <div className="space-y-1 flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-xs font-bold text-neutral-800 dark:text-neutral-100">
                                {entry.alert.title}
                              </span>
                              <span className="text-[10px] px-2 py-0.5 rounded-full bg-neutral-200 dark:bg-neutral-700 text-neutral-600 dark:text-neutral-300 font-semibold">
                                {entry.reason === 'swiped'
                                  ? lang === 'ar'
                                    ? 'تم سحبه'
                                    : 'Glissé'
                                  : lang === 'ar'
                                  ? 'تمت قراءته'
                                  : 'Lu'}
                              </span>
                            </div>
                            <p className="text-[11px] text-neutral-600 dark:text-neutral-400">
                              {entry.alert.message}
                            </p>
                            <span className="text-[10px] font-mono text-neutral-400 block">
                              {formatShortTime(entry.readAt)}
                            </span>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleRestoreOne(entry.signature)}
                              title={lang === 'ar' ? 'إرجاع للتنبيهات' : 'Restaurer'}
                              className="px-2 py-1 rounded-lg bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-emerald-300 border border-teal-200 dark:border-teal-800 text-[11px] font-bold hover:bg-teal-100 flex items-center gap-1"
                            >
                              <RotateCcw className="w-3 h-3" />
                              <span>{lang === 'ar' ? 'إرجاع' : 'Rétablir'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveArchived(entry.signature)}
                              aria-label={lang === 'ar' ? 'حذف' : 'Supprimer'}
                              className="p-1.5 rounded-lg text-neutral-400 hover:text-rose-600"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {toastLog.length > 0 && (
                    <div className="space-y-2 pt-2 border-t border-neutral-200 dark:border-neutral-800">
                      <span className="text-xs font-bold text-neutral-600 dark:text-neutral-300 block">
                        {lang === 'ar'
                          ? 'آخر إشعارات العمليات والتحديثات'
                          : 'Dernières notifications d’activité'}
                      </span>
                      <div className="space-y-1.5">
                        {toastLog.map((tItem) => (
                          <div
                            key={tItem.id}
                            className="px-3 py-2 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 flex items-center justify-between gap-2 text-xs"
                          >
                            <span className="text-neutral-700 dark:text-neutral-200 font-medium">
                              {tItem.text}
                            </span>
                            <span className="text-[10px] font-mono text-neutral-400 shrink-0">
                              {formatShortTime(tItem.createdAt)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/50 flex items-center justify-between">
          <span className="text-[11px] text-neutral-400">
            {viewMode === 'unread' && unreadAlerts.length > 0
              ? lang === 'ar'
                ? 'سيُحفظ ما قرأته في السجل عند الإغلاق'
                : 'Archivage auto des alertes vues à la fermeture'
              : lang === 'ar'
              ? 'نظام الحماية المالية الذكي • نسخة فهد'
              : 'Système d’alerte intelligent • Édition Fahd'}
          </span>
          <button
            type="button"
            onClick={handleClose}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-colors"
          >
            {viewMode === 'unread' && unreadAlerts.length > 0
              ? lang === 'ar'
                ? 'تم الاطلاع وإغلاق'
                : 'Lu & Fermer'
              : lang === 'ar'
              ? 'إغلاق'
              : 'Fermer'}
          </button>
        </div>
      </div>
    </div>
  );
};
