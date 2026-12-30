import React, { useState, useMemo, useEffect } from 'react';
import {
  Calendar as CalendarIcon,
  ChevronRight,
  ChevronLeft,
  Flame,
  Sparkles,
  TrendingUp,
  X,
  Clock,
  Filter,
} from 'lucide-react';
import {
  MonthBudget,
  DailyExpense,
  BudgetItem,
  OPEN_EXPENSE_NATURES,
  OPEN_EXPENSE_NATURE_ORDER,
} from '../types/budget';
import {
  formatMAD,
  getMonthId,
  getFinancialCycleRange,
  parseDateStrLocal,
  resolveExpenseNature,
  getExpenseNatureMeta,
  getPaymentSourceLabel,
} from '../utils/budgetUtils';
import { Language, TRANSLATIONS } from '../i18n/translations';

interface MonthlyExpensesCalendarProps {
  months: Record<string, MonthBudget>;
  selectedYear: number;
  initialMonth?: number;
  lang: Language;
}

export const MonthlyExpensesCalendar: React.FC<MonthlyExpensesCalendarProps> = ({
  months,
  selectedYear,
  initialMonth = 10,
  lang,
}) => {
  const t = TRANSLATIONS[lang];
  const [currentMonth, setCurrentMonth] = useState<number>(initialMonth);

  useEffect(() => {
    setCurrentMonth(initialMonth);
  }, [initialMonth]);
  const [selectedDayDetail, setSelectedDayDetail] = useState<{
    dateStr: string;
    dayNum: number;
    dayName: string;
    total: number;
    expenses: DailyExpense[];
  } | null>(null);

  const [categoryFilter, setCategoryFilter] = useState<string>('all');

  const monthId = getMonthId(selectedYear, currentMonth);
  const budget = months[monthId];
  const allExpenses = useMemo(() => budget?.expenses || [], [budget]);
  const allItems = useMemo(() => budget?.items || [], [budget]);

  const itemsMap = useMemo(() => {
    return new Map<string, BudgetItem>(allItems.map((it) => [it.id, it]));
  }, [allItems]);

  // Filtered expenses if category/nature selected
  const filteredExpenses = useMemo(() => {
    if (categoryFilter === 'all') return allExpenses;
    return allExpenses.filter((e) => {
      const it = itemsMap.get(e.itemId);
      if (categoryFilter === 'direct_only') return !e.itemId || !it;
      const nat = resolveExpenseNature(e, allItems);
      return nat === categoryFilter || (it && it.category === categoryFilter);
    });
  }, [allExpenses, categoryFilter, itemsMap, allItems]);

  // Calendar math:
  // Days in selected month
  const daysInMonth = useMemo(() => {
    return new Date(selectedYear, currentMonth, 0).getDate();
  }, [selectedYear, currentMonth]);

  // First day of month (0 = Sunday, 1 = Monday, ...)
  // We align with Monday as the 1st day of the week in Morocco
  const startDayOfWeek = useMemo(() => {
    const rawDay = new Date(selectedYear, currentMonth - 1, 1).getDay();
    // Convert: Sunday(0) -> 6, Monday(1) -> 0, etc.
    return (rawDay + 6) % 7;
  }, [selectedYear, currentMonth]);

  const dayNames = useMemo(() => {
    return lang === 'ar'
      ? ['الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت', 'الأحد']
      : ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];
  }, [lang]);

  // Map expenses by day of the month (1 to daysInMonth)
  const expensesByDay = useMemo(() => {
    const map: Record<number, { total: number; count: number; expenses: DailyExpense[] }> = {};
    for (let d = 1; d <= daysInMonth; d++) {
      map[d] = { total: 0, count: 0, expenses: [] };
    }

    filteredExpenses.forEach((exp) => {
      const expDate = parseDateStrLocal(exp.date);
      // Check if it belongs to selectedYear and currentMonth
      if (expDate.getFullYear() === selectedYear && expDate.getMonth() + 1 === currentMonth) {
        const day = expDate.getDate();
        if (map[day]) {
          map[day].total += exp.amount;
          map[day].count += 1;
          map[day].expenses.push(exp);
        }
      }
    });

    return map;
  }, [filteredExpenses, daysInMonth, selectedYear, currentMonth]);

  // Find peak / highest spending days
  const peakDayAnalysis = useMemo(() => {
    const dayEntries = Object.entries(expensesByDay).map(([d, data]) => ({
      day: parseInt(d, 10),
      total: data.total,
      count: data.count,
      expenses: data.expenses,
    }));

    const sortedBySpending = [...dayEntries].sort((a, b) => b.total - a.total);
    const highestSpendingDay = sortedBySpending[0] && sortedBySpending[0].total > 0 ? sortedBySpending[0] : null;

    const daysWithSpending = dayEntries.filter((d) => d.total > 0);
    const zeroSpendingDays = dayEntries.filter((d) => d.total === 0);

    const totalMonthSpent = dayEntries.reduce((sum, d) => sum + d.total, 0);
    const dailyAverage = daysWithSpending.length > 0 ? Math.round(totalMonthSpent / daysWithSpending.length) : 0;

    return {
      highestSpendingDay,
      top3HighDays: sortedBySpending.slice(0, 3).filter((d) => d.total > 0),
      totalMonthSpent,
      dailyAverage,
      zeroSpendingCount: zeroSpendingDays.length,
      activeSpendingDaysCount: daysWithSpending.length,
    };
  }, [expensesByDay]);

  // Determine intensity styling for a day's total spent
  const getDayIntensityClass = (total: number, isPeak: boolean) => {
    if (total === 0) {
      return {
        bg: 'bg-white dark:bg-neutral-900 hover:bg-neutral-50 dark:hover:bg-neutral-800/80',
        border: 'border-neutral-200 dark:border-neutral-800',
        textColor: 'text-neutral-400 dark:text-neutral-500',
        badge: null,
      };
    }
    if (isPeak || total >= 350) {
      return {
        bg: 'bg-rose-50 dark:bg-rose-950/30 hover:bg-rose-100/80 dark:hover:bg-rose-900/40',
        border: 'border-rose-300 dark:border-rose-800/60 ring-1 ring-rose-400/30',
        textColor: 'text-rose-700 dark:text-rose-300 font-black',
        badge: lang === 'ar' ? '🔥 ذروة' : '🔥 Pic',
      };
    }
    if (total >= 150) {
      return {
        bg: 'bg-amber-50 dark:bg-amber-950/30 hover:bg-amber-100/80 dark:hover:bg-amber-900/40',
        border: 'border-amber-300 dark:border-amber-800/50',
        textColor: 'text-amber-800 dark:text-amber-300 font-bold',
        badge: lang === 'ar' ? 'متوسط' : 'Modéré',
      };
    }
    return {
      bg: 'bg-emerald-50 dark:bg-emerald-950/20 hover:bg-emerald-100/70 dark:hover:bg-emerald-900/30',
      border: 'border-emerald-200 dark:border-emerald-800/40',
      textColor: 'text-emerald-700 dark:text-emerald-300 font-semibold',
      badge: lang === 'ar' ? 'خفيف' : 'Léger',
    };
  };

  const handlePrevMonth = () => {
    setCurrentMonth((prev) => (prev === 1 ? 12 : prev - 1));
  };

  const handleNextMonth = () => {
    setCurrentMonth((prev) => (prev === 12 ? 1 : prev + 1));
  };

  const handleDayClick = (dayNum: number) => {
    const dayData = expensesByDay[dayNum];
    const dateObj = new Date(selectedYear, currentMonth - 1, dayNum);
    const dayName = dayNames[(dateObj.getDay() + 6) % 7];
    const mStr = String(currentMonth).padStart(2, '0');
    const dStr = String(dayNum).padStart(2, '0');
    const dateStr = `${selectedYear}-${mStr}-${dStr}`;

    setSelectedDayDetail({
      dateStr,
      dayNum,
      dayName,
      total: dayData?.total || 0,
      expenses: dayData?.expenses || [],
    });
  };

  return (
    <div className="bg-white dark:bg-neutral-900 rounded-3xl border border-neutral-200/90 dark:border-neutral-800 p-5 sm:p-6 shadow-sm space-y-6">
      {/* Calendar Header with Navigation and Summary */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-bold px-2.5 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
              {lang === 'ar' ? 'تقويم المصاريف اليومي' : 'Calendrier des Dépenses'}
            </span>
            <span className="text-xs text-neutral-400 font-mono">
              {t.monthsList[currentMonth - 1]} {selectedYear}
            </span>
            {budget?.paydayStartDay && budget.paydayStartDay > 1 && (
              <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60 flex items-center gap-1">
                <span>💰</span>
                <span>{lang === 'ar' ? `دورة الأجرة: ${getFinancialCycleRange(selectedYear, currentMonth, budget.paydayStartDay, lang, budget.paydayCycleDirection || 'starts_on_payday')}` : `Cycle paie: ${getFinancialCycleRange(selectedYear, currentMonth, budget.paydayStartDay, lang, budget.paydayCycleDirection || 'starts_on_payday')}`}</span>
              </span>
            )}
          </div>
          <h2 className="text-lg sm:text-xl font-black text-neutral-900 dark:text-white mt-1 flex items-center gap-2">
            <CalendarIcon className="w-5 h-5 text-emerald-600" />
            <span>
              {lang === 'ar'
                ? `خريطة المصاريف لشهر ${t.monthsList[currentMonth - 1]} ${selectedYear}`
                : `Dépenses quotidiennes - ${t.monthsList[currentMonth - 1]} ${selectedYear}`}
            </span>
          </h2>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
            {lang === 'ar'
              ? 'تلوين ذكي يكشف لك أيام ذروة الاستهلاك (الأيام الحمراء 🔥) مقارنة بالأيام المتوازنة والأيام البيضاء'
              : 'Visualisez les jours de fortes dépenses (rouge 🔥) comparés aux jours calmes et sans dépenses'}
          </p>
        </div>

        {/* Month Selector Controls */}
        <div className="flex items-center gap-2 self-start md:self-auto">
          <div className="flex items-center bg-neutral-100 dark:bg-neutral-800 rounded-xl p-1 border border-neutral-200 dark:border-neutral-700">
            <button
              onClick={lang === 'ar' ? handleNextMonth : handlePrevMonth}
              className="p-1.5 hover:bg-white dark:hover:bg-neutral-700 rounded-lg text-neutral-600 dark:text-neutral-300 transition-colors"
              title={lang === 'ar' ? 'الشهر السابق' : 'Mois précédent'}
            >
              {lang === 'ar' ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
            </button>

            <select
              value={currentMonth}
              onChange={(e) => setCurrentMonth(parseInt(e.target.value, 10))}
              className="bg-transparent text-xs font-bold text-neutral-900 dark:text-white px-2 py-1 cursor-pointer focus:outline-none"
            >
              {t.monthsList.map((mName, idx) => (
                <option key={idx + 1} value={idx + 1} className="dark:bg-neutral-900 text-neutral-900 dark:text-white">
                  {mName}
                </option>
              ))}
            </select>

            <button
              onClick={lang === 'ar' ? handlePrevMonth : handleNextMonth}
              className="p-1.5 hover:bg-white dark:hover:bg-neutral-700 rounded-lg text-neutral-600 dark:text-neutral-300 transition-colors"
              title={lang === 'ar' ? 'الشهر التالي' : 'Mois suivant'}
            >
              {lang === 'ar' ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </div>

      {/* Highlights Strip: 3 Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {/* Highest spending day */}
        <div className="p-3.5 bg-rose-50/70 dark:bg-rose-950/20 rounded-2xl border border-rose-200 dark:border-rose-800/40 flex items-center justify-between">
          <div>
            <div className="flex items-center gap-1.5 text-xs text-rose-800 dark:text-rose-300 font-bold">
              <Flame className="w-4 h-4 text-rose-600" />
              <span>{lang === 'ar' ? 'أعلى يوم استهلاكاً' : 'Pic de dépenses'}</span>
            </div>
            {peakDayAnalysis.highestSpendingDay ? (
              <div className="mt-1">
                <span className="text-base sm:text-lg font-black font-mono text-rose-700 dark:text-rose-300">
                  {formatMAD(peakDayAnalysis.highestSpendingDay.total, lang)}
                </span>
                <span className="text-xs text-rose-600/80 mr-1.5">
                  ({peakDayAnalysis.highestSpendingDay.day} {t.monthsList[currentMonth - 1]})
                </span>
              </div>
            ) : (
              <div className="text-xs text-neutral-400 mt-1">{lang === 'ar' ? 'لا توجد مصاريف بعد' : 'Aucune dépense'}</div>
            )}
          </div>
          <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-rose-200/60 dark:bg-rose-900/60 text-rose-800 dark:text-rose-200">
            {peakDayAnalysis.highestSpendingDay ? `${peakDayAnalysis.highestSpendingDay.count} ${t.operations}` : '0'}
          </span>
        </div>

        {/* Days without spending (Jours blancs) */}
        <div className="p-3.5 bg-emerald-50/70 dark:bg-emerald-950/20 rounded-2xl border border-emerald-200 dark:border-emerald-800/40 flex items-center justify-between">
          <div>
            <div className="flex items-center gap-1.5 text-xs text-emerald-800 dark:text-emerald-300 font-bold">
              <Sparkles className="w-4 h-4 text-emerald-600" />
              <span>{lang === 'ar' ? 'الأيام البيضاء (0 درهم)' : 'Jours sans dépenses'}</span>
            </div>
            <div className="mt-1 flex items-baseline gap-1">
              <span className="text-base sm:text-lg font-black font-mono text-emerald-700 dark:text-emerald-300">
                {peakDayAnalysis.zeroSpendingCount}
              </span>
              <span className="text-xs text-emerald-600/80">
                {lang === 'ar' ? 'يوماً بدون كسر للأظرفة' : 'jours épargnés'}
              </span>
            </div>
          </div>
          <span className="text-xs text-emerald-600 font-mono font-bold">
            {Math.round((peakDayAnalysis.zeroSpendingCount / daysInMonth) * 100)}%
          </span>
        </div>

        {/* Daily average */}
        <div className="p-3.5 bg-neutral-50 dark:bg-neutral-800/60 rounded-2xl border border-neutral-200 dark:border-neutral-700/60 flex items-center justify-between">
          <div>
            <div className="flex items-center gap-1.5 text-xs text-neutral-600 dark:text-neutral-400 font-bold">
              <TrendingUp className="w-4 h-4 text-neutral-500" />
              <span>{lang === 'ar' ? 'المعدل اليومي للصرف' : 'Moyenne journalière'}</span>
            </div>
            <div className="mt-1">
              <span className="text-base sm:text-lg font-black font-mono text-neutral-900 dark:text-white">
                {formatMAD(peakDayAnalysis.dailyAverage, lang)}
              </span>
              <span className="text-[11px] text-neutral-400 mr-1">
                {lang === 'ar' ? '/ يوم نشط' : '/ jour actif'}
              </span>
            </div>
          </div>
          <span className="text-[10px] text-neutral-500 font-mono">
            {peakDayAnalysis.activeSpendingDaysCount} {lang === 'ar' ? 'أيام صرف' : 'jours'}
          </span>
        </div>
      </div>

      {/* Heatmap Legend Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs pt-1 border-t border-neutral-100 dark:border-neutral-800">
        <div className="flex items-center gap-4 flex-wrap">
          <span className="text-neutral-500 text-[11px] font-medium">{lang === 'ar' ? 'مؤشر الكثافة:' : 'Intensité :'}</span>
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-md bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 inline-block" />
            <span className="text-[11px] text-neutral-500">{lang === 'ar' ? '0 د.م (يوم أبيض)' : '0 MAD'}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-md bg-emerald-100 border border-emerald-300 inline-block" />
            <span className="text-[11px] text-emerald-700 dark:text-emerald-400">{lang === 'ar' ? 'خفيف (< 150 د.م)' : 'Léger'}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-md bg-amber-100 border border-amber-300 inline-block" />
            <span className="text-[11px] text-amber-700 dark:text-amber-400">{lang === 'ar' ? 'متوسط (150-350 د.م)' : 'Modéré'}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-md bg-rose-200 border border-rose-400 inline-block" />
            <span className="text-[11px] text-rose-700 dark:text-rose-400 font-bold">{lang === 'ar' ? 'ذروة (> 350 د.م) 🔥' : 'Forte 🔥'}</span>
          </div>
        </div>

        {/* Category Filter Selector */}
        <div className="flex items-center gap-1.5">
          <Filter className="w-3.5 h-3.5 text-neutral-400" />
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="text-xs bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg px-2 py-1 text-neutral-700 dark:text-neutral-300 focus:outline-none"
          >
            <option value="all">{lang === 'ar' ? 'كل التصنيفات والأظرفة' : 'Toutes catégories & modes'}</option>
            {OPEN_EXPENSE_NATURE_ORDER.map((natKey) => {
              const m = OPEN_EXPENSE_NATURES[natKey];
              return (
                <option key={natKey} value={natKey}>
                  {m.emoji} {lang === 'ar' ? m.titleAr : m.titleFr}
                </option>
              );
            })}
            <option value="direct_only">🔓 {lang === 'ar' ? 'مباشر بدون ظرف' : 'Direct (sans env.)'}</option>
          </select>
        </div>
      </div>

      {/* Monthly Calendar Grid */}
      <div className="overflow-x-auto">
        <div className="min-w-[620px]">
          {/* Day of Week Headers */}
          <div className="grid grid-cols-7 gap-2 mb-2">
            {dayNames.map((dName, idx) => (
              <div
                key={dName}
                className={`py-2 text-center text-xs font-bold rounded-xl ${
                  idx === 4 || idx === 5 || idx === 6
                    ? 'text-amber-700 dark:text-amber-400 bg-amber-50/50 dark:bg-amber-950/20'
                    : 'text-neutral-600 dark:text-neutral-400 bg-neutral-50 dark:bg-neutral-800/50'
                }`}
              >
                {dName}
              </div>
            ))}
          </div>

          {/* Month Days Grid */}
          <div className="grid grid-cols-7 gap-2">
            {/* Empty offset days before the 1st of month */}
            {Array.from({ length: startDayOfWeek }).map((_, i) => (
              <div
                key={`empty-${i}`}
                className="h-24 sm:h-28 rounded-2xl bg-neutral-50/40 dark:bg-neutral-900/30 border border-dashed border-neutral-200/50 dark:border-neutral-800/50 opacity-40 pointer-events-none"
              />
            ))}

            {/* Days of the Month */}
            {Array.from({ length: daysInMonth }).map((_, i) => {
              const dayNum = i + 1;
              const dayData = expensesByDay[dayNum] || { total: 0, count: 0, expenses: [] };
              const isPeak =
                peakDayAnalysis.highestSpendingDay?.day === dayNum && peakDayAnalysis.highestSpendingDay.total > 0;
              const intensity = getDayIntensityClass(dayData.total, isPeak);

              return (
                <button
                  key={dayNum}
                  type="button"
                  onClick={() => handleDayClick(dayNum)}
                  className={`h-24 sm:h-28 rounded-2xl p-2 sm:p-2.5 text-right rtl:text-right ltr:text-left border transition-all flex flex-col justify-between cursor-pointer group shadow-2xs hover:shadow-md hover:scale-[1.02] active:scale-98 ${intensity.bg} ${intensity.border}`}
                >
                  {/* Top Day Number & Badge */}
                  <div className="flex items-center justify-between w-full">
                    <div className="flex items-center gap-1">
                      <span className="text-xs sm:text-sm font-black font-mono text-neutral-900 dark:text-white">
                        {dayNum}
                      </span>
                      {((budget?.paydayStartDay && dayNum === budget.paydayStartDay) || (!budget?.paydayStartDay && dayNum === 1)) && (
                        <span
                          className="text-[8px] font-extrabold px-1 py-0.5 rounded bg-amber-300 dark:bg-amber-500/30 text-amber-950 dark:text-amber-200 border border-amber-400/50"
                          title={lang === 'ar' ? 'يوم صب الأجرة' : 'Jour de paie'}
                        >
                          💰 {lang === 'ar' ? 'الأجرة' : 'Paie'}
                        </span>
                      )}
                    </div>
                    {intensity.badge && (
                      <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded ${
                        isPeak
                          ? 'bg-rose-500 text-white animate-pulse'
                          : dayData.total >= 150
                          ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                          : 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                      }`}>
                        {intensity.badge}
                      </span>
                    )}
                  </div>

                  {/* Center / Bottom: Total Amount & Operations Count */}
                  <div>
                    {dayData.total > 0 ? (
                      <div>
                        <div className={`text-xs sm:text-sm font-mono tracking-tight leading-tight ${intensity.textColor}`}>
                          {dayData.total.toLocaleString('fr-FR')}
                          <span className="text-[10px] mr-0.5">MAD</span>
                        </div>
                        <div className="text-[10px] text-neutral-400 group-hover:text-neutral-600 dark:group-hover:text-neutral-300 transition-colors mt-0.5">
                          {dayData.count} {t.operations}
                        </div>
                      </div>
                    ) : (
                      <div className="text-[10px] text-neutral-400 font-mono">
                        0.00
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Top 3 High Spending Days Cards */}
      {peakDayAnalysis.top3HighDays.length > 0 && (
        <div className="pt-4 border-t border-neutral-100 dark:border-neutral-800">
          <div className="flex items-center gap-2 mb-3">
            <Flame className="w-4 h-4 text-rose-500" />
            <h3 className="text-xs font-bold text-neutral-800 dark:text-neutral-200">
              {lang === 'ar' ? 'أكثر الأيام استهلاكاً في هذا الشهر (أيام الذروة):' : 'Top 3 des jours les plus dépensiers :'}
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {peakDayAnalysis.top3HighDays.map((entry, idx) => {
              const dateObj = new Date(selectedYear, currentMonth - 1, entry.day);
              const dayName = dayNames[(dateObj.getDay() + 6) % 7];

              return (
                <div
                  key={entry.day}
                  onClick={() => handleDayClick(entry.day)}
                  className="p-3 rounded-2xl bg-neutral-50 dark:bg-neutral-800/70 border border-neutral-200 dark:border-neutral-700/80 hover:border-rose-400 transition-all cursor-pointer flex items-center justify-between"
                >
                  <div className="flex items-center gap-2.5">
                    <div className={`w-8 h-8 rounded-xl flex items-center justify-center font-black font-mono text-xs ${
                      idx === 0 ? 'bg-rose-500 text-white' : idx === 1 ? 'bg-amber-500 text-white' : 'bg-neutral-300 text-neutral-800'
                    }`}>
                      #{idx + 1}
                    </div>
                    <div>
                      <div className="text-xs font-bold text-neutral-900 dark:text-white">
                        {dayName} {entry.day} {t.monthsList[currentMonth - 1]}
                      </div>
                      <div className="text-[11px] text-neutral-400">
                        {entry.count} {t.operations}
                      </div>
                    </div>
                  </div>

                  <div className="text-xs sm:text-sm font-black font-mono text-rose-600 dark:text-rose-400">
                    {formatMAD(entry.total, lang)}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Interactive Day Details Modal / Drawer */}
      {selectedDayDetail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
          <div
            className="bg-white dark:bg-neutral-900 rounded-3xl w-full max-w-lg border border-neutral-200 dark:border-neutral-800 shadow-2xl overflow-hidden flex flex-col max-h-[85vh]"
            role="dialog"
            aria-modal="true"
          >
            {/* Modal Header */}
            <div className="px-5 py-4 bg-neutral-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center">
                  <CalendarIcon className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-sm font-bold">
                    {selectedDayDetail.dayName} {selectedDayDetail.dayNum} {t.monthsList[currentMonth - 1]} {selectedYear}
                  </h4>
                  <p className="text-[11px] text-neutral-400 font-mono">
                    {selectedDayDetail.dateStr}
                  </p>
                </div>
              </div>

              <button
                onClick={() => setSelectedDayDetail(null)}
                className="p-1.5 text-neutral-400 hover:text-white rounded-lg transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Total Spent of the day */}
            <div className="p-4 bg-neutral-50 dark:bg-neutral-800/60 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between">
              <span className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
                {lang === 'ar' ? 'مجموع ما صرفته في هذا اليوم:' : 'Total dépensé ce jour :'}
              </span>
              <span className="text-lg font-black font-mono text-neutral-900 dark:text-white">
                {formatMAD(selectedDayDetail.total, lang)}
              </span>
            </div>

            {/* List of expenses on this day */}
            <div className="p-5 overflow-y-auto flex-1 space-y-3">
              {selectedDayDetail.expenses.length === 0 ? (
                <div className="p-8 text-center bg-emerald-50/50 dark:bg-emerald-950/20 rounded-2xl border border-emerald-200 dark:border-emerald-800/40">
                  <Sparkles className="w-8 h-8 text-emerald-600 mx-auto mb-2" />
                  <p className="text-xs font-bold text-emerald-800 dark:text-emerald-300">
                    {lang === 'ar' ? 'يوم أبيض ممتاز بدون أي مصاريف!' : 'Journée blanche sans dépenses !'}
                  </p>
                  <p className="text-[11px] text-neutral-500 mt-1">
                    {lang === 'ar'
                      ? 'حافظت على توازن أظرفتك ونقودك في الجيب في هذا اليوم.'
                      : 'Aucune sortie d’argent enregistrée pour cette journée.'}
                  </p>
                </div>
              ) : (
                selectedDayDetail.expenses.map((exp) => {
                  const it = itemsMap.get(exp.itemId);
                  const natMeta = getExpenseNatureMeta(
                    resolveExpenseNature(exp, allItems),
                    [],
                    lang,
                    exp.customNatureLabel
                  );
                  return (
                    <div
                      key={exp.id}
                      className="p-3 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 hover:bg-neutral-50 dark:hover:bg-neutral-800 transition-colors flex items-center justify-between gap-3 text-xs"
                    >
                      <div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-bold text-neutral-900 dark:text-white">
                            {exp.description}
                          </span>
                          <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${natMeta.bgSoftClass} ${natMeta.textClass} ${natMeta.borderClass}`}>
                            {natMeta.emoji} {natMeta.shortLabel}
                          </span>
                          {it ? (
                            <span className="text-[10px] text-neutral-500 bg-neutral-100 dark:bg-neutral-800 px-1.5 py-0.5 rounded">
                              {it.name}
                            </span>
                          ) : !exp.itemId ? (
                            <span className="text-[10px] text-sky-700 dark:text-sky-300 bg-sky-50 dark:bg-sky-950/40 px-1.5 py-0.5 rounded font-semibold">
                              🔓 {lang === 'ar' ? 'مباشر' : 'Direct'}
                            </span>
                          ) : null}
                        </div>
                        <div className="text-[10px] text-neutral-400 flex items-center gap-1.5 mt-0.5 flex-wrap">
                          <span>{getPaymentSourceLabel(exp.paymentSource, lang, true)}</span>
                          {exp.time && (
                            <span className="flex items-center gap-0.5 font-mono">
                              <Clock className="w-3 h-3" />
                              {exp.time}
                            </span>
                          )}
                          {exp.isAdjustment && (
                            <span className="text-amber-600 font-bold">
                              {lang === 'ar' ? '⚖️ تسوية رصيد' : '⚖️ Régul.'}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="text-sm font-black font-mono text-neutral-900 dark:text-white shrink-0">
                        {formatMAD(exp.amount, lang)}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Close button */}
            <div className="p-4 bg-neutral-50 dark:bg-neutral-800/80 border-t border-neutral-200 dark:border-neutral-800 text-center">
              <button
                type="button"
                onClick={() => setSelectedDayDetail(null)}
                className="w-full py-2 bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 font-bold rounded-xl text-xs transition-colors"
              >
                {t.close}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
