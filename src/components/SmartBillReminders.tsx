import React, { useState } from 'react';
import {
  Bell,
  AlertTriangle,
  Clock,
  CheckCircle2,
  Calendar,
  Check,
  RotateCcw,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { MonthBudget } from '../types/budget';
import { formatMAD, getDueStatus } from '../utils/budgetUtils';
import { Language, TRANSLATIONS } from '../i18n/translations';

interface SmartBillRemindersProps {
  currentBudget: MonthBudget;
  onToggleItemPaid: (itemId: string) => void;
  lang: Language;
  currentDay: number;
  onCurrentDayChange?: (day: number) => void;
}

export const SmartBillReminders: React.FC<SmartBillRemindersProps> = ({
  currentBudget,
  onToggleItemPaid,
  lang,
  currentDay,
  onCurrentDayChange,
}) => {
  const t = TRANSLATIONS[lang];
  const { items, year, month } = currentBudget;
  const [isExpanded, setIsExpanded] = useState(true);
  const [filter, setFilter] = useState<'all' | 'urgent' | 'paid'>('urgent');

  // Find all items with a due date
  const billItems = items.filter((it) => it.dueDay !== undefined && it.dueDay !== null);

  if (billItems.length === 0) return null;

  // Compute status for all bill items
  const itemsWithStatus = billItems.map((item) => {
    const dueInfo = getDueStatus(item, year, month, currentDay, lang);
    return {
      item,
      dueInfo,
    };
  });

  // Count urgent (due today, due soon, or overdue)
  const overdueCount = itemsWithStatus.filter((i) => i.dueInfo.status === 'overdue').length;
  const dueSoonCount = itemsWithStatus.filter(
    (i) => i.dueInfo.status === 'due_today' || i.dueInfo.status === 'due_soon'
  ).length;
  const urgentCount = overdueCount + dueSoonCount;
  const paidCount = itemsWithStatus.filter((i) => i.dueInfo.status === 'paid').length;

  const filteredItems = itemsWithStatus.filter(({ dueInfo }) => {
    if (filter === 'urgent') {
      return dueInfo.status === 'overdue' || dueInfo.status === 'due_today' || dueInfo.status === 'due_soon';
    }
    if (filter === 'paid') {
      return dueInfo.status === 'paid';
    }
    return true;
  });

  // Sort by urgency: overdue first, then due today, then due soon, then future, then paid
  const priorityOrder: Record<string, number> = {
    overdue: 1,
    due_today: 2,
    due_soon: 3,
    future: 4,
    paid: 5,
  };

  const sortedItems = [...filteredItems].sort((a, b) => {
    const orderDiff = (priorityOrder[a.dueInfo.status] || 99) - (priorityOrder[b.dueInfo.status] || 99);
    if (orderDiff !== 0) return orderDiff;
    return (a.item.dueDay || 0) - (b.item.dueDay || 0);
  });

  return (
    <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200 dark:border-neutral-800 overflow-hidden shadow-xs">
      {/* Reminder Header Bar */}
      <div className="p-4 sm:p-5 border-b border-neutral-100 dark:border-neutral-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-neutral-50/70 dark:bg-neutral-800/40">
        <div className="flex items-center gap-3">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center transition-colors shadow-xs ${
              overdueCount > 0
                ? 'bg-red-100 dark:bg-red-950/60 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-800'
                : dueSoonCount > 0
                ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 border border-amber-200 dark:border-amber-800'
                : 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800'
            }`}
          >
            <Bell className="w-5 h-5" />
          </div>

          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base sm:text-lg font-bold text-neutral-900 dark:text-white">
                {t.billReminders}
              </h2>
              {urgentCount > 0 && (
                <span className="text-xs px-2 py-0.5 rounded-full font-mono font-bold bg-amber-500 text-white">
                  {urgentCount}
                </span>
              )}
            </div>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
              {t.billRemindersSubtitle}
            </p>
          </div>
        </div>

        {/* Controls & Filter */}
        <div className="flex items-center gap-2 self-end sm:self-center">
          {/* Day simulation selector */}
          {onCurrentDayChange && (
            <div className="flex items-center gap-1.5 px-2.5 py-1 bg-white dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg text-xs">
              <Calendar className="w-3.5 h-3.5 text-neutral-400" />
              <span className="text-[11px] text-neutral-500 whitespace-nowrap">{t.simulatedDateNotice}</span>
              <select
                value={currentDay}
                onChange={(e) => {
                  const parsed = parseInt(e.target.value, 10);
                  if (Number.isFinite(parsed)) {
                    onCurrentDayChange(Math.min(31, Math.max(1, parsed)));
                  }
                }}
                className="bg-transparent font-bold font-mono text-emerald-700 dark:text-emerald-400 cursor-pointer focus:outline-none"
              >
                {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                  <option key={d} value={d} className="dark:bg-neutral-900 text-neutral-900 dark:text-white">
                    {d}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Toggle Accordion */}
          <button
            onClick={() => setIsExpanded(!isExpanded)}
            className="p-1.5 rounded-lg text-neutral-500 hover:text-neutral-800 dark:text-neutral-400 dark:hover:text-neutral-200 hover:bg-neutral-200/60 dark:hover:bg-neutral-800 transition-colors"
          >
            {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Expanded Content */}
      {isExpanded && (
        <div className="p-4 sm:p-5 space-y-4">
          {/* Segmented Filter Bar */}
          <div className="flex items-center gap-1 p-1 bg-neutral-100 dark:bg-neutral-800 rounded-lg max-w-fit">
            <button
              onClick={() => setFilter('urgent')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                filter === 'urgent'
                  ? 'bg-white dark:bg-neutral-700 text-neutral-900 dark:text-white shadow-xs'
                  : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900'
              }`}
            >
              <span>{t.upcomingBills}</span>
              {urgentCount > 0 && (
                <span className="mr-1.5 ml-1.5 px-1.5 py-0.5 bg-amber-100 dark:bg-amber-900/60 text-amber-800 dark:text-amber-200 rounded font-mono text-[10px]">
                  {urgentCount}
                </span>
              )}
            </button>

            <button
              onClick={() => setFilter('all')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                filter === 'all'
                  ? 'bg-white dark:bg-neutral-700 text-neutral-900 dark:text-white shadow-xs'
                  : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900'
              }`}
            >
              <span>{lang === 'ar' ? 'جميع الفواتير' : 'Toutes'}</span>
              <span className="mr-1.5 ml-1.5 text-neutral-400 font-mono text-[10px]">({billItems.length})</span>
            </button>

            <button
              onClick={() => setFilter('paid')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                filter === 'paid'
                  ? 'bg-white dark:bg-neutral-700 text-neutral-900 dark:text-white shadow-xs'
                  : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900'
              }`}
            >
              <span>{t.paidBills}</span>
              <span className="mr-1.5 ml-1.5 text-emerald-600 dark:text-emerald-400 font-mono text-[10px]">({paidCount})</span>
            </button>
          </div>

          {/* Bills List Grid */}
          {sortedItems.length === 0 ? (
            <div className="p-6 text-center bg-neutral-50 dark:bg-neutral-800/40 rounded-xl border border-neutral-200/80 dark:border-neutral-700/60 text-xs text-neutral-500">
              <CheckCircle2 className="w-8 h-8 text-emerald-600 dark:text-emerald-400 mx-auto mb-2" />
              <p className="font-medium text-neutral-700 dark:text-neutral-300">{t.noRemindersNotice}</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {sortedItems.map(({ item, dueInfo }) => {
                const isOverdue = dueInfo.status === 'overdue';
                const isDueToday = dueInfo.status === 'due_today';
                const isDueSoon = dueInfo.status === 'due_soon';
                const isPaid = dueInfo.status === 'paid';

                return (
                  <div
                    key={item.id}
                    className={`p-3.5 rounded-xl border transition-all flex flex-col justify-between ${
                      isPaid
                        ? 'bg-neutral-50/70 dark:bg-neutral-800/20 border-neutral-200 dark:border-neutral-800 opacity-80'
                        : isOverdue
                        ? 'bg-red-50/70 dark:bg-red-950/20 border-red-200 dark:border-red-800/60'
                        : isDueToday
                        ? 'bg-amber-50/80 dark:bg-amber-950/30 border-amber-300 dark:border-amber-700 shadow-xs'
                        : isDueSoon
                        ? 'bg-amber-50/50 dark:bg-amber-950/20 border-amber-200 dark:border-amber-800/40'
                        : 'bg-white dark:bg-neutral-800/50 border-neutral-200 dark:border-neutral-700/60'
                    }`}
                  >
                    <div>
                      {/* Top Row: Name and Amount */}
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-bold text-sm text-neutral-900 dark:text-white">
                            {item.name}
                          </div>
                          {item.notes && (
                            <div className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5 truncate max-w-xs">
                              {item.notes}
                            </div>
                          )}
                        </div>

                        <div className="text-base font-bold font-mono tabular-nums text-neutral-900 dark:text-white shrink-0">
                          {formatMAD(item.allocatedAmount, lang)}
                        </div>
                      </div>

                      {/* Due Status Notice */}
                      <div className="mt-3 flex items-center gap-1.5 text-xs">
                        {isPaid ? (
                          <div className="flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium text-[11px]">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>{dueInfo.badgeLabel}</span>
                          </div>
                        ) : isOverdue ? (
                          <div className="flex items-center gap-1 text-red-700 dark:text-red-400 font-semibold text-[11px]">
                            <AlertTriangle className="w-3.5 h-3.5" />
                            <span>{dueInfo.badgeLabel}</span>
                          </div>
                        ) : isDueToday ? (
                          <div className="flex items-center gap-1 text-amber-800 dark:text-amber-300 font-bold text-[11px]">
                            <Clock className="w-3.5 h-3.5" />
                            <span>{dueInfo.badgeLabel}</span>
                          </div>
                        ) : isDueSoon ? (
                          <div className="flex items-center gap-1 text-amber-700 dark:text-amber-400 font-medium text-[11px]">
                            <Clock className="w-3.5 h-3.5" />
                            <span>{dueInfo.badgeLabel}</span>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1 text-neutral-500 font-mono text-[11px]">
                            <Calendar className="w-3.5 h-3.5" />
                            <span>{dueInfo.badgeLabel}</span>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Bottom Action: Mark Paid */}
                    <div className="mt-3.5 pt-2.5 border-t border-neutral-100 dark:border-neutral-800 flex items-center justify-between">
                      <span className="text-[11px] text-neutral-400 font-mono">
                        {t.dueDayLabel.split('(')[0]}: {item.dueDay}
                      </span>

                      <button
                        onClick={() => onToggleItemPaid(item.id)}
                        className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition-colors flex items-center gap-1 ${
                          isPaid
                            ? 'bg-neutral-100 dark:bg-neutral-700 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-200'
                            : isOverdue
                            ? 'bg-red-600 hover:bg-red-700 text-white shadow-xs'
                            : isDueToday
                            ? 'bg-amber-600 hover:bg-amber-700 text-white shadow-xs'
                            : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs'
                        }`}
                      >
                        {isPaid ? (
                          <>
                            <RotateCcw className="w-3 h-3" />
                            <span>{t.markUnpaid}</span>
                          </>
                        ) : (
                          <>
                            <Check className="w-3 h-3 stroke-[3]" />
                            <span>{t.markPaidNow}</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
