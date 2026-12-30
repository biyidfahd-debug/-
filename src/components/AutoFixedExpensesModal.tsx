import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  X,
  Zap,
  CheckCircle2,
  Calendar,
  Check,
  Clock,
  Repeat,
  AlertTriangle,
  Pin,
  RotateCcw,
  Building2,
  Wifi,
  HeartHandshake,
  Smartphone,
  Fuel,
  UserCheck,
  CreditCard,
  PiggyBank,
  CalendarDays,
  CalendarClock,
} from 'lucide-react';
import { BudgetItem, MonthBudget } from '../types/budget';
import { formatMAD, getDueStatus, DueStatus, formatToDateStr } from '../utils/budgetUtils';
import { Language, TRANSLATIONS } from '../i18n/translations';
import { playTapSound, playSuccessSound } from '../services/audioService';

interface AutoFixedExpensesModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentBudget: MonthBudget;
  allMonths?: Record<string, MonthBudget>;
  activeMonthId?: string;
  onSelectMonth?: (year: number, month: number) => void;
  onBatchRecordFixed: (itemIds: string[], targetDate?: string) => void;
  autoRecordEnabled: boolean;
  onToggleAutoRecord: (enabled: boolean) => void;
  onUpdateFixedItemEcheance?: (
    itemId: string,
    dueDay: number,
    autoRecordOnDue: boolean,
    replicateNextMonths: boolean
  ) => void;
  onToggleItemPaid?: (itemId: string, monthId?: string, silent?: boolean) => void;
  onAddExpense?: (
    itemId: string,
    amount: number,
    description: string,
    date: string,
    weekNumber?: number,
    time?: string,
    location?: any,
    targetMonthId?: string
  ) => void;
  lang: Language;
}

type FixedFilterTab = 'all' | 'overdue' | 'due_today' | 'approaching' | 'next_month' | 'paid';
type MonthScope = 'current' | 'next' | 'both';

export const AutoFixedExpensesModal: React.FC<AutoFixedExpensesModalProps> = ({
  isOpen,
  onClose,
  currentBudget,
  allMonths = {},
  autoRecordEnabled,
  onToggleAutoRecord,
  onUpdateFixedItemEcheance,
  onToggleItemPaid,
  onAddExpense,
  lang,
}) => {
  const today = new Date().getDate();
  const todayStr = formatToDateStr(new Date());

  // Current and Next Month Identification
  const currentMonthNum = currentBudget.month;
  const currentYearNum = currentBudget.year;
  const currentMonthId = `${currentYearNum}-${String(currentMonthNum).padStart(2, '0')}`;

  const nextMonthNum = currentMonthNum === 12 ? 1 : currentMonthNum + 1;
  const nextYearNum = currentMonthNum === 12 ? currentYearNum + 1 : currentYearNum;
  const nextMonthId = `${nextYearNum}-${String(nextMonthNum).padStart(2, '0')}`;

  // Month budgets
  const curBudget = allMonths[currentMonthId] || currentBudget;
  const nextBudget = allMonths[nextMonthId] || {
    id: nextMonthId,
    year: nextYearNum,
    month: nextMonthNum,
    salary: curBudget.salary,
    items: curBudget.items.map((it) => ({
      ...it,
      id: `${nextMonthId}-${it.id.replace(/^[0-9]{4}-[0-9]{2}-/, '')}`,
      isPaid: false,
      paidAt: undefined,
    })),
    expenses: [],
  };

  const monthsList = TRANSLATIONS[lang]?.monthsList || TRANSLATIONS.ar.monthsList;
  const curMonthName = monthsList[currentMonthNum - 1]?.split(' ')[0] || `شهر ${currentMonthNum}`;
  const nextMonthName = monthsList[nextMonthNum - 1]?.split(' ')[0] || `شهر ${nextMonthNum}`;

  // State
  const [monthScope, setMonthScope] = useState<MonthScope>('current');
  const [filterTab, setFilterTab] = useState<FixedFilterTab>('all');
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const noticeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
        noticeTimerRef.current = null;
      }
    };
  }, []);

  const showNotice = (msg: string, ms = 3500) => {
    setActionNotice(msg);
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
    }
    noticeTimerRef.current = window.setTimeout(() => {
      noticeTimerRef.current = null;
      setActionNotice(null);
    }, ms);
  };

  // Helper to get category icon
  const getItemIcon = (item: BudgetItem) => {
    const name = item.name.toLowerCase();
    if (name.includes('كراء') || item.icon === 'Home' || item.icon === 'Building2') {
      return <Building2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />;
    }
    if (name.includes('والدين') || item.icon === 'HeartHandshake') {
      return <HeartHandshake className="w-4 h-4 text-rose-500" />;
    }
    if (name.includes('هاتف') || name.includes('قرض') || item.icon === 'Smartphone') {
      return <Smartphone className="w-4 h-4 text-indigo-500" />;
    }
    if (name.includes('ويفي') || name.includes('إنترنت') || item.icon === 'Wifi') {
      return <Wifi className="w-4 h-4 text-sky-500" />;
    }
    if (name.includes('ماء') || name.includes('كهرباء') || item.icon === 'Zap') {
      return <Zap className="w-4 h-4 text-amber-500" />;
    }
    if (name.includes('زوجة') || item.icon === 'UserCheck') {
      return <UserCheck className="w-4 h-4 text-pink-500" />;
    }
    if (name.includes('تنقل') || name.includes('بنزين') || item.icon === 'Fuel' || item.icon === 'Bike') {
      return <Fuel className="w-4 h-4 text-blue-500" />;
    }
    if (name.includes('دين') || item.icon === 'CreditCard') {
      return <CreditCard className="w-4 h-4 text-purple-500" />;
    }
    if (name.includes('ادخار') || name.includes('شياطة') || item.icon === 'PiggyBank') {
      return <PiggyBank className="w-4 h-4 text-teal-500" />;
    }
    return <CalendarClock className="w-4 h-4 text-blue-600" />;
  };

  // Compile combined fixed items list
  interface FixedBillEntry {
    item: BudgetItem;
    monthId: string;
    monthName: string;
    year: number;
    month: number;
    isCurrentMonth: boolean;
    isNextMonth: boolean;
    dueInfo: DueStatus;
  }

  const allFixedBills: FixedBillEntry[] = useMemo(() => {
    const entries: FixedBillEntry[] = [];

    // Current Month fixed items
    if (monthScope === 'current' || monthScope === 'both') {
      const curFixed = curBudget.items.filter(
        (it) => it.expenseType === 'fixed' || it.dueDay !== undefined || it.category === 'essentials'
      );
      curFixed.forEach((item) => {
        const dueInfo = getDueStatus(item, curBudget.year, curBudget.month, today, lang);
        entries.push({
          item,
          monthId: curBudget.id,
          monthName: curMonthName,
          year: curBudget.year,
          month: curBudget.month,
          isCurrentMonth: true,
          isNextMonth: false,
          dueInfo,
        });
      });
    }

    // Next Month fixed items
    if (monthScope === 'next' || monthScope === 'both') {
      const nextFixed = nextBudget.items.filter(
        (it) => it.expenseType === 'fixed' || it.dueDay !== undefined || it.category === 'essentials'
      );
      nextFixed.forEach((item) => {
        const dueInfo = getDueStatus(item, nextBudget.year, nextBudget.month, today, lang);
        entries.push({
          item,
          monthId: nextBudget.id,
          monthName: nextMonthName,
          year: nextBudget.year,
          month: nextBudget.month,
          isCurrentMonth: false,
          isNextMonth: true,
          dueInfo,
        });
      });
    }

    return entries;
  }, [monthScope, curBudget, nextBudget, today, lang, curMonthName, nextMonthName]);

  // Filter items
  const filteredEntries = useMemo(() => {
    return allFixedBills.filter((entry) => {
      const { dueInfo } = entry;
      if (filterTab === 'all') return true;
      if (filterTab === 'paid') return dueInfo.status === 'paid';
      if (filterTab === 'overdue') return dueInfo.status === 'overdue';
      if (filterTab === 'due_today') return dueInfo.status === 'due_today';
      if (filterTab === 'approaching') return dueInfo.status === 'due_soon';
      if (filterTab === 'next_month') return entry.isNextMonth;
      return true;
    });
  }, [allFixedBills, filterTab]);

  // Tab counts
  const overdueCount = allFixedBills.filter((e) => e.dueInfo.status === 'overdue').length;
  const dueTodayCount = allFixedBills.filter((e) => e.dueInfo.status === 'due_today').length;
  const approachingCount = allFixedBills.filter((e) => e.dueInfo.status === 'due_soon').length;
  const nextMonthCount = allFixedBills.filter((e) => e.isNextMonth).length;
  const paidCount = allFixedBills.filter((e) => e.dueInfo.status === 'paid').length;

  const handlePaySingleEntry = (entry: FixedBillEntry) => {
    const { item, monthId, monthName } = entry;
    if (!onAddExpense) {
      playSuccessSound();
    }
    if (onAddExpense) {
      onAddExpense(
        item.id,
        item.allocatedAmount,
        lang === 'ar' ? `أداء ${item.name} (${monthName})` : `Paiement ${item.name} (${monthName})`,
        todayStr,
        undefined,
        undefined,
        undefined,
        monthId
      );
    }
    if (onToggleItemPaid && !item.isPaid) {
      onToggleItemPaid(item.id, monthId, Boolean(onAddExpense));
    }
    showNotice(
      lang === 'ar'
        ? `✅ تم تأدية ${item.name} لشهر ${monthName} بالكامل (${formatMAD(item.allocatedAmount, lang)})!`
        : `✅ ${item.name} (${monthName}) réglé intégralement !`,
      3500
    );
  };

  const handleToggleUnpayEntry = (entry: FixedBillEntry) => {
    playTapSound();
    const { item, monthId, monthName } = entry;
    if (onToggleItemPaid && item.isPaid) {
      onToggleItemPaid(item.id, monthId);
    }
    showNotice(
      lang === 'ar'
        ? `↩️ تم إلغاء علامة أداء ${item.name} لشهر ${monthName}`
        : `↩️ Statut de ${item.name} remis en attente`,
      3000
    );
  };

  const handleSaveEcheanceDay = (item: BudgetItem, newDueDay: number) => {
    playSuccessSound();
    if (onUpdateFixedItemEcheance) {
      // Replicate true ensures that when rent is set to 1 or 5, it sets day 1 or 5 for ALL months (October, November, December...)
      onUpdateFixedItemEcheance(item.id, newDueDay, item.autoRecordOnDue ?? true, true);
    }
    setEditingItemId(null);
    showNotice(
      lang === 'ar'
        ? `📅 تم ضبط وتوحيد أجل ${item.name} في يوم ${newDueDay} من كل شهر (يسري على الشهر الحالي والمقبل وكافة الشهور)!`
        : `📅 Échéance de ${item.name} fixée au ${newDueDay} de chaque mois !`,
      4000
    );
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div
        className="w-full max-w-3xl bg-white dark:bg-neutral-900 rounded-3xl shadow-2xl border border-neutral-200 dark:border-neutral-800 flex flex-col max-h-[92vh] overflow-hidden"
        dir={lang === 'ar' ? 'rtl' : 'ltr'}
      >
        {/* Header with Royal Gradient */}
        <div className="p-4 sm:p-5 border-b border-neutral-200 dark:border-neutral-800 bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-950 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-white/15 backdrop-blur-md border border-white/20 text-white flex items-center justify-center font-bold text-lg shadow-inner">
              <CalendarClock className="w-6 h-6 text-amber-300" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-extrabold text-base sm:text-lg text-white tracking-tight">
                  {lang === 'ar' ? 'مركز المصاريف الثابتة وتتبع الآجال الشهرية' : 'Centre des Charges Fixes & Échéances'}
                </h2>
                <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-amber-400/20 text-amber-300 border border-amber-300/30 flex items-center gap-1">
                  <span>👑</span>
                  <span>{lang === 'ar' ? 'دقيق ومتزامن' : 'Synchronisé'}</span>
                </span>
              </div>
              <p className="text-xs text-blue-200 mt-0.5">
                {lang === 'ar'
                  ? 'تتبع دقيق لآجال الشهر الحالي والشهر المقبل دون أي خلط، مع إشعارات استباقية باليوم والساعة'
                  : 'Suivi rigoureux du mois actuel et du mois suivant sans confusion'}
              </p>
            </div>
          </div>

          <button
            onClick={() => {
              playTapSound();
              onClose();
            }}
            className="p-2 rounded-xl text-neutral-300 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Month Scope Selector Bar (Current Month vs Next Month vs Both) */}
        <div className="px-4 py-3 bg-neutral-100/90 dark:bg-neutral-800/90 border-b border-neutral-200 dark:border-neutral-700/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-neutral-700 dark:text-neutral-300 flex items-center gap-1.5 shrink-0">
              <CalendarDays className="w-4 h-4 text-blue-600" />
              <span>{lang === 'ar' ? 'نطاق العرض الزمني:' : 'Période :'}</span>
            </span>

            <div className="flex items-center bg-white dark:bg-neutral-900 rounded-xl p-1 border border-neutral-200 dark:border-neutral-700 shadow-2xs">
              <button
                type="button"
                onClick={() => {
                  playTapSound();
                  setMonthScope('current');
                }}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                  monthScope === 'current'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900'
                }`}
              >
                <span>📅 {curMonthName}</span>
                <span className="text-[10px] opacity-80 font-mono">({curBudget.year})</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  playTapSound();
                  setMonthScope('next');
                }}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                  monthScope === 'next'
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900'
                }`}
              >
                <span>⏩ {nextMonthName}</span>
                <span className="text-[10px] opacity-80 font-mono">({nextBudget.year})</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  playTapSound();
                  setMonthScope('both');
                }}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                  monthScope === 'both'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900'
                }`}
              >
                <span>🌐 {lang === 'ar' ? 'الشهرين معاً' : 'Les deux'}</span>
              </button>
            </div>
          </div>

          {/* Auto-record Switch */}
          <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
            <span className="text-xs font-bold text-neutral-600 dark:text-neutral-400">
              {lang === 'ar' ? 'تسجيل تلقائي عند الأجل:' : 'Enregistrement auto :'}
            </span>
            <button
              onClick={() => {
                playTapSound();
                onToggleAutoRecord(!autoRecordEnabled);
              }}
              className={`w-11 h-6 flex items-center rounded-full p-1 transition-colors ${
                autoRecordEnabled ? 'bg-blue-600 justify-end' : 'bg-neutral-300 dark:bg-neutral-700 justify-start'
              }`}
            >
              <div className="w-4 h-4 rounded-full bg-white shadow-xs" />
            </button>
          </div>
        </div>

        {/* Success / Action Feedback Notification */}
        {actionNotice && (
          <div className="px-4 py-2 bg-emerald-600 text-white text-xs font-bold flex items-center gap-2 animate-in slide-in-from-top duration-200 shrink-0 shadow-sm">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{actionNotice}</span>
          </div>
        )}

        {/* Filter Tabs */}
        <div className="flex border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/60 px-3 sm:px-4 pt-2.5 gap-1.5 overflow-x-auto scrollbar-none shrink-0">
          <button
            onClick={() => {
              playTapSound();
              setFilterTab('all');
            }}
            className={`pb-2.5 px-3 text-xs font-bold transition-all border-b-2 flex items-center gap-1.5 shrink-0 ${
              filterTab === 'all'
                ? 'border-blue-600 text-blue-700 dark:text-blue-400'
                : 'border-transparent text-neutral-500 hover:text-neutral-800'
            }`}
          >
            <span>{lang === 'ar' ? 'كافة الالتزامات' : 'Tous'}</span>
            <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-neutral-200 dark:bg-neutral-700 font-mono">
              {allFixedBills.length}
            </span>
          </button>

          <button
            onClick={() => {
              playTapSound();
              setFilterTab('overdue');
            }}
            className={`pb-2.5 px-3 text-xs font-bold transition-all border-b-2 flex items-center gap-1.5 shrink-0 ${
              filterTab === 'overdue'
                ? 'border-rose-600 text-rose-700 dark:text-rose-400'
                : 'border-transparent text-neutral-500 hover:text-neutral-800'
            }`}
          >
            <span>⚠️ {lang === 'ar' ? 'متأخرة / عدم أداء' : 'En retard'}</span>
            {overdueCount > 0 && (
              <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-rose-600 text-white font-mono font-bold animate-pulse">
                {overdueCount}
              </span>
            )}
          </button>

          <button
            onClick={() => {
              playTapSound();
              setFilterTab('due_today');
            }}
            className={`pb-2.5 px-3 text-xs font-bold transition-all border-b-2 flex items-center gap-1.5 shrink-0 ${
              filterTab === 'due_today'
                ? 'border-amber-600 text-amber-700 dark:text-amber-400'
                : 'border-transparent text-neutral-500 hover:text-neutral-800'
            }`}
          >
            <span>📌 {lang === 'ar' ? 'تستحق اليوم' : 'Aujourd’hui'}</span>
            {dueTodayCount > 0 && (
              <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-amber-500 text-white font-mono font-bold">
                {dueTodayCount}
              </span>
            )}
          </button>

          <button
            onClick={() => {
              playTapSound();
              setFilterTab('approaching');
            }}
            className={`pb-2.5 px-3 text-xs font-bold transition-all border-b-2 flex items-center gap-1.5 shrink-0 ${
              filterTab === 'approaching'
                ? 'border-blue-600 text-blue-700 dark:text-blue-400'
                : 'border-transparent text-neutral-500 hover:text-neutral-800'
            }`}
          >
            <span>⏳ {lang === 'ar' ? 'تقترب آجالها (1-5 أيام)' : 'Proches (1-5j)'}</span>
            {approachingCount > 0 && (
              <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-blue-100 dark:bg-blue-900 text-blue-800 dark:text-blue-200 font-mono">
                {approachingCount}
              </span>
            )}
          </button>

          {monthScope === 'both' && (
            <button
              onClick={() => {
                playTapSound();
                setFilterTab('next_month');
              }}
              className={`pb-2.5 px-3 text-xs font-bold transition-all border-b-2 flex items-center gap-1.5 shrink-0 ${
                filterTab === 'next_month'
                  ? 'border-indigo-600 text-indigo-700 dark:text-indigo-400'
                  : 'border-transparent text-neutral-500 hover:text-neutral-800'
              }`}
            >
              <span>🔮 {lang === 'ar' ? `الشهر المقبل (${nextMonthName})` : 'Mois prochain'}</span>
              <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-800 dark:text-indigo-300 font-mono">
                {nextMonthCount}
              </span>
            </button>
          )}

          <button
            onClick={() => {
              playTapSound();
              setFilterTab('paid');
            }}
            className={`pb-2.5 px-3 text-xs font-bold transition-all border-b-2 flex items-center gap-1.5 shrink-0 ${
              filterTab === 'paid'
                ? 'border-emerald-600 text-emerald-700 dark:text-emerald-400'
                : 'border-transparent text-neutral-500 hover:text-neutral-800'
            }`}
          >
            <span>✅ {lang === 'ar' ? 'تم أداؤها' : 'Payées'}</span>
            <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-900 text-emerald-800 dark:text-emerald-200 font-mono">
              {paidCount}
            </span>
          </button>
        </div>

        {/* Items List */}
        <div className="p-3 sm:p-5 overflow-y-auto flex-1 space-y-3">
          {filteredEntries.length === 0 ? (
            <div className="text-center py-12 text-neutral-400 text-xs">
              <CalendarClock className="w-10 h-10 mx-auto text-neutral-300 dark:text-neutral-700 mb-2" />
              <p>🎉 {lang === 'ar' ? 'لا توجد التزامات ثابتة في هذا التبويب حالياً' : 'Aucune charge dans cette section'}</p>
            </div>
          ) : (
            filteredEntries.map((entry) => {
              const { item, monthName, dueInfo, isNextMonth } = entry;
              const isEditing = editingItemId === `${entry.monthId}-${item.id}`;
              const dueDay = item.dueDay || 1;

              // Color determination
              let cardBg = 'bg-white dark:bg-neutral-900 border-neutral-200 dark:border-neutral-800';
              let badgeColor = 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300 border-blue-300 dark:border-blue-700';

              if (dueInfo.status === 'paid') {
                cardBg = 'bg-emerald-50/40 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800/60';
                badgeColor = 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700';
              } else if (dueInfo.status === 'overdue') {
                cardBg = 'bg-rose-50/50 dark:bg-rose-950/30 border-rose-300 dark:border-rose-800 shadow-2xs';
                badgeColor = 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300 border-rose-300 dark:border-rose-700';
              } else if (dueInfo.status === 'due_today') {
                cardBg = 'bg-amber-50/60 dark:bg-amber-950/30 border-amber-300 dark:border-amber-800 shadow-2xs';
                badgeColor = 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border-amber-300 dark:border-amber-700';
              } else if (isNextMonth) {
                cardBg = 'bg-indigo-50/30 dark:bg-indigo-950/20 border-indigo-200 dark:border-indigo-850';
                badgeColor = 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300 border-indigo-300 dark:border-indigo-700';
              }

              return (
                <div
                  key={`${entry.monthId}-${item.id}`}
                  className={`p-4 rounded-2xl border transition-all space-y-3 ${cardBg}`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    {/* Item Title & Details */}
                    <div className="flex items-start gap-3">
                      <div className="w-10 h-10 rounded-2xl bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 flex items-center justify-center font-bold text-lg shrink-0 shadow-2xs">
                        {getItemIcon(item)}
                      </div>

                      <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h4 className="font-extrabold text-sm text-neutral-900 dark:text-white">
                            {item.name}
                          </h4>

                          {/* Month Tag */}
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md border font-mono ${
                            isNextMonth
                              ? 'bg-indigo-100 dark:bg-indigo-950/80 text-indigo-800 dark:text-indigo-300 border-indigo-300 dark:border-indigo-800'
                              : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 border-neutral-200 dark:border-neutral-700'
                          }`}>
                            {monthName} {entry.year}
                          </span>

                          {/* Dynamic Status Badge */}
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border flex items-center gap-1 shadow-2xs ${badgeColor}`}>
                            {dueInfo.status === 'paid' && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />}
                            {dueInfo.status === 'due_today' && <Clock className="w-3.5 h-3.5 text-amber-600 animate-pulse" />}
                            {dueInfo.status === 'due_soon' && <Clock className="w-3.5 h-3.5 text-blue-600" />}
                            {dueInfo.status === 'overdue' && <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />}
                            {dueInfo.status === 'future' && <Calendar className="w-3.5 h-3.5 text-indigo-600" />}
                            <span>{dueInfo.badgeLabel}</span>
                          </span>
                        </div>

                        <div className="flex items-center gap-2 text-xs text-neutral-600 dark:text-neutral-400 flex-wrap">
                          <span className="font-bold text-neutral-900 dark:text-white font-mono text-sm">
                            {formatMAD(item.allocatedAmount, lang)}
                          </span>
                          <span>•</span>
                          <span className="flex items-center gap-1 font-medium text-blue-700 dark:text-blue-300">
                            <Repeat className="w-3 h-3 text-blue-500" />
                            <span>{lang === 'ar' ? `الأجل الشهري الدوري: يوم ${dueDay} من كل شهر` : `Échéance le ${dueDay} de chaque mois`}</span>
                          </span>
                        </div>

                        {item.notes && (
                          <p className="text-[11px] text-neutral-500 dark:text-neutral-400 italic">
                            "{item.notes}"
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Action Buttons */}
                    <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
                      {dueInfo.status !== 'paid' ? (
                        <button
                          onClick={() => handlePaySingleEntry(entry)}
                          className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs flex items-center gap-1.5 transition-all active:scale-95"
                          title={lang === 'ar' ? `سداد ${item.name} لشهر ${monthName}` : 'Marquer comme payé'}
                        >
                          <Check className="w-3.5 h-3.5 stroke-[3]" />
                          <span>{lang === 'ar' ? `تسجيل أداء ${monthName}` : 'Régler'}</span>
                        </button>
                      ) : (
                        <button
                          onClick={() => handleToggleUnpayEntry(entry)}
                          className="px-2.5 py-1.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-800 hover:bg-neutral-100 text-neutral-600 dark:text-neutral-300 text-xs font-bold transition-all flex items-center gap-1"
                          title={lang === 'ar' ? 'إلغاء علامة الأداء' : 'Annuler le paiement'}
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>{lang === 'ar' ? 'إلغاء' : 'Annuler'}</span>
                        </button>
                      )}

                      <button
                        onClick={() => setEditingItemId(isEditing ? null : `${entry.monthId}-${item.id}`)}
                        className={`px-2.5 py-1.5 rounded-xl border text-xs font-bold transition-all flex items-center gap-1 ${
                          isEditing
                            ? 'bg-blue-600 text-white border-blue-600'
                            : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 border-neutral-200 dark:border-neutral-700 hover:bg-neutral-200'
                        }`}
                      >
                        <CalendarClock className="w-3.5 h-3.5 text-blue-500" />
                        <span>{lang === 'ar' ? 'تعديل الأجل الدوري' : 'Modifier date'}</span>
                      </button>
                    </div>
                  </div>

                  {/* Inline Due Day Editor for Monthly Recurrence */}
                  {isEditing && (
                    <div className="p-3 rounded-xl bg-blue-50/90 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 space-y-2 animate-in fade-in duration-150">
                      <div className="flex items-center justify-between">
                        <label className="text-xs font-bold text-blue-900 dark:text-blue-200 flex items-center gap-1.5">
                          <Pin className="w-3.5 h-3.5 text-blue-600" />
                          <span>
                            {lang === 'ar'
                              ? `اختر يوم الأداء الشهري الموحد لـ "${item.name}" (يسري شهرياً على كافة الشهور):`
                              : `Jour d'échéance mensuelle récurrente pour "${item.name}" :`}
                          </span>
                        </label>
                        <span className="text-[11px] font-mono font-bold text-blue-700 dark:text-blue-300">
                          {lang === 'ar' ? `الحالي: يوم ${dueDay}` : `Actuel: ${dueDay}`}
                        </span>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {[1, 2, 3, 5, 7, 10, 12, 15, 20, 25, 28, 30].map((d) => (
                          <button
                            key={d}
                            onClick={() => handleSaveEcheanceDay(item, d)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold transition-all ${
                              dueDay === d
                                ? 'bg-blue-600 text-white shadow-xs'
                                : 'bg-white dark:bg-neutral-800 text-neutral-800 dark:text-neutral-200 border border-neutral-300 dark:border-neutral-700 hover:bg-blue-100'
                            }`}
                          >
                            {lang === 'ar' ? `يوم ${d}` : `Le ${d}`}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Footer Summary */}
        <div className="p-3 sm:p-4 border-t border-neutral-200 dark:border-neutral-800 bg-neutral-50/80 dark:bg-neutral-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 text-xs text-neutral-600 dark:text-neutral-400 flex-wrap">
            <span className="font-bold text-neutral-900 dark:text-white">
              {lang === 'ar' ? 'مجموع الالتزامات المعروضة:' : 'Total affiché :'}
            </span>
            <span className="font-mono font-bold text-blue-600 dark:text-blue-400">
              {formatMAD(filteredEntries.reduce((sum, e) => sum + e.item.allocatedAmount, 0), lang)}
            </span>
            <span>•</span>
            <span className="text-emerald-600 dark:text-emerald-400 font-bold">
              {paidCount} {lang === 'ar' ? 'مؤداة' : 'payées'}
            </span>
            {overdueCount > 0 && (
              <>
                <span>•</span>
                <span className="text-rose-600 font-bold">
                  {overdueCount} {lang === 'ar' ? 'متأخرة' : 'en retard'}
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-2 self-end sm:self-center">
            <button
              onClick={() => {
                playTapSound();
                onClose();
              }}
              className="px-4 py-2 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-xs font-bold text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100"
            >
              {lang === 'ar' ? 'إغلاق' : 'Fermer'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
