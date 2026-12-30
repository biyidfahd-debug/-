import { MonthBudget } from '../types/budget';
import {
  formatMAD,
  computeEnvelopeDepletionForecasts,
  computeMonthEndEnvelopeDeficitForecast,
  getBudgetCycleRangeLabel,
  buildPaydayCycleKey,
} from '../utils/budgetUtils';
import { Language, TRANSLATIONS } from '../i18n/translations';
import { playNotificationRingtoneByState } from './audioService';
import type { FinancialHealthTier } from '../utils/financialTheme';

export type AlertCategory = 'fixed_bill' | 'envelope' | 'payday';

export interface AlertTrimmableSuggestion {
  itemId: string;
  itemName: string;
  currentAllocated: number;
  currentRemaining: number;
  suggestedCutAmount: number;
  afterCutRemaining: number;
  usagePct: number;
}

export interface BudgetAlert {
  id: string;
  type:
    | 'due_date'
    | 'due_overdue'
    | 'fixed_paid'
    | 'envelope_exceeded'
    | 'envelope_warning'
    | 'envelope_depletion_forecast'
    | 'payday';
  subtype?: 'month_end_5d_deficit' | 'payday_arrival';
  category: AlertCategory;
  title: string;
  message: string;
  itemId?: string;
  amount?: number;
  dueDay?: number;
  daysRemainingInCycle?: number;
  trimmableSuggestions?: AlertTrimmableSuggestion[];
  paydayCycleKey?: string;
  severity: 'high' | 'medium' | 'info' | 'success';
  timestamp: number;
}

const STORAGE_KEY_NOTIFS_ENABLED = 'morocco_envelope_notifs_enabled_v1';

export function isBrowserNotificationSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function getStoredNotificationPreference(): boolean {
  try {
    const val = localStorage.getItem(STORAGE_KEY_NOTIFS_ENABLED);
    return val ? JSON.parse(val) : false;
  } catch {
    return false;
  }
}

export function setStoredNotificationPreference(enabled: boolean): void {
  try {
    localStorage.setItem(STORAGE_KEY_NOTIFS_ENABLED, JSON.stringify(enabled));
  } catch {}
}

export async function requestNotificationPermission(): Promise<boolean> {
  if (!isBrowserNotificationSupported()) return false;
  try {
    const permission = await Notification.requestPermission();
    const granted = permission === 'granted';
    setStoredNotificationPreference(granted);
    return granted;
  } catch (e) {
    console.error('Notification permission error:', e);
    return false;
  }
}

export async function sendBrowserNotification(
  title: string,
  body: string,
  icon = '/pwa-192x192.png',
  options?: {
    uniqueTag?: boolean;
    silent?: boolean;
    severity?: 'high' | 'medium' | 'info' | 'success';
    tier?: FinancialHealthTier;
  }
) {
  const silent = options?.silent ?? false;
  if (!silent) {
    playNotificationRingtoneByState({
      severity: options?.severity ?? 'info',
      tier: options?.tier,
      deferIfBlocked: true,
    });
  }
  if (!isBrowserNotificationSupported() || Notification.permission !== 'granted') return;
  const tag = options?.uniqueTag
    ? `mizaniyati-alert-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
    : 'morocco-budget-alert';

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.ready;
      if (reg && reg.showNotification) {
        await reg.showNotification(title, {
          body,
          icon,
          badge: icon,
          silent,
          requireInteraction: false,
          // @ts-expect-error vibrate may not be in strict TS NotificationOptions
          vibrate: silent ? undefined : [250, 120, 250],
          timestamp: Date.now(),
          tag,
          renotify: true,
        });
        return;
      }
    }
  } catch (e) {
    console.warn('Service worker notification fallback to standard notification:', e);
  }

  try {
    new Notification(title, {
      body,
      icon,
      badge: icon,
      silent,
      tag,
    });
  } catch (e) {
    console.error('Failed to trigger notification:', e);
  }
}

/**
 * Creates a Google Calendar URL with reminder presets that opens in the user's phone or browser.
 */
export function createGoogleCalendarUrl(
  title: string,
  amount: number,
  dueDate: string, // YYYY-MM-DD
  dueTime: string, // HH:mm
  notes?: string
): string {
  const [rawY, rawM, rawD] = (dueDate || '').split('-').map(Number);
  const [rawH, rawMin] = (dueTime || '10:00').split(':').map(Number);
  const now = new Date();
  const year = Number.isFinite(rawY) && rawY > 1970 ? rawY : now.getFullYear();
  const month = Number.isFinite(rawM) && rawM >= 1 && rawM <= 12 ? rawM : now.getMonth() + 1;
  const day = Number.isFinite(rawD) && rawD >= 1 && rawD <= 31 ? rawD : now.getDate();
  const hours = Number.isFinite(rawH) && rawH >= 0 && rawH <= 23 ? rawH : 10;
  const minutes = Number.isFinite(rawMin) && rawMin >= 0 && rawMin <= 59 ? rawMin : 0;

  // Format as YYYYMMDDTHHmmSSZ in UTC or local
  const start = new Date(year, month - 1, day, hours, minutes);
  const end = new Date(year, month - 1, day, hours + 1, minutes);

  const formatIso = (d: Date) =>
    d.toISOString().replace(/-|:|\.\d\d\d/g, '');

  const eventTitle = encodeURIComponent(`💰 ميزانيتي (فهد): ${title} - ${amount} د.م`);
  const eventDetails = encodeURIComponent(
    `تذكير بأداء مصروف/فاتورة: ${title}\nالمبلغ المستحق: ${amount} درهم مغربي\n${notes ? `ملاحظات: ${notes}\n` : ''}تمت البرمجة عبر تطبيق ميزانيتي للأخ فهد.`
  );
  const dates = `${formatIso(start)}/${formatIso(end)}`;

  return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${eventTitle}&dates=${dates}&details=${eventDetails}&add=${encodeURIComponent('reminder')}`;
}

/**
 * Generates an iCalendar (.ics) file with an active VALARM reminder and triggers a download.
 * Compatible with Android (Google/Samsung Calendar) and iOS (Apple Calendar).
 */
export function downloadPhoneAlarmIcs(
  title: string,
  amount: number,
  dueDate: string,
  dueTime: string,
  notes?: string,
  alarmMinutesBefore = 30
): void {
  const [rawY, rawM, rawD] = (dueDate || '').split('-').map(Number);
  const [rawH, rawMin] = (dueTime || '10:00').split(':').map(Number);
  const now = new Date();
  const year = Number.isFinite(rawY) && rawY > 1970 ? rawY : now.getFullYear();
  const month = Number.isFinite(rawM) && rawM >= 1 && rawM <= 12 ? rawM : now.getMonth() + 1;
  const day = Number.isFinite(rawD) && rawD >= 1 && rawD <= 31 ? rawD : now.getDate();
  const hours = Number.isFinite(rawH) && rawH >= 0 && rawH <= 23 ? rawH : 10;
  const minutes = Number.isFinite(rawMin) && rawMin >= 0 && rawMin <= 59 ? rawMin : 0;
  const start = new Date(year, month - 1, day, hours, minutes);
  const end = new Date(year, month - 1, day, hours + 1, minutes);

  const formatIcsDate = (d: Date) => {
    return (
      d.getFullYear() +
      String(d.getMonth() + 1).padStart(2, '0') +
      String(d.getDate()).padStart(2, '0') +
      'T' +
      String(d.getHours()).padStart(2, '0') +
      String(d.getMinutes()).padStart(2, '0') +
      '00'
    );
  };

  const icsContent = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Morocco Budget App - Fahd//Scheduled Expense//AR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:expense-${Date.now()}@mizaniti.fahd`,
    `DTSTAMP:${formatIcsDate(new Date())}Z`,
    `DTSTART:${formatIcsDate(start)}`,
    `DTEND:${formatIcsDate(end)}`,
    `SUMMARY:💰 ${title} - ${amount} MAD`,
    `DESCRIPTION:موعد أداء ${title} بمبلغ ${amount} درهم مغربي.${notes ? `\\n${notes}` : ''}`,
    'STATUS:CONFIRMED',
    'BEGIN:VALARM',
    `TRIGGER:-PT${alarmMinutesBefore}M`,
    'ACTION:DISPLAY',
    `DESCRIPTION:تذكير ميزانيتي: حان موعد أداء ${title}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');

  const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `alarme-${title.replace(/[\s\W]+/g, '_')}.ics`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Evaluates current month's budget to produce active alerts:
 * 1. Due date reminders: bills with dueDay today or within next 3 days
 * 2. Envelope overspend: items where total spent >= 100% of allocation
 * 3. Envelope warning: items where total spent >= 80% and < 100%
 * 4. Payday reminder: when currentDay is around paydayStartDay
 */
export function checkBudgetAlerts(
  budget: MonthBudget,
  currentDay: number,
  lang: Language,
  nextMonthBudget?: MonthBudget
): BudgetAlert[] {
  const alerts: BudgetAlert[] = [];
  const { items, expenses } = budget;
  const now = new Date();
  const nowYear = now.getFullYear();
  const nowMonth = now.getMonth() + 1;
  const maxDayInNowMonth = new Date(nowYear, nowMonth, 0).getDate();
  const nowDay = Math.min(Math.max(1, currentDay || now.getDate()), maxDayInNowMonth);
  const todayMidnight = new Date(nowYear, nowMonth - 1, nowDay);
  todayMidnight.setHours(0, 0, 0, 0);

  const monthsList = TRANSLATIONS[lang]?.monthsList || TRANSLATIONS.ar.monthsList;
  const monthName = monthsList[budget.month - 1]?.split(' ')[0] || `شهر ${budget.month}`;
  const maxDayInBudgetMonth = new Date(budget.year, budget.month, 0).getDate();

  // Precompute spent per envelope item so both fixed-bill due checks and envelope checks stay in sync
  const spentByItem: Record<string, number> = {};
  expenses.forEach((e) => {
    if (e.itemId) {
      spentByItem[e.itemId] = (spentByItem[e.itemId] || 0) + (Number(e.amount) || 0);
    }
  });

  const formatFixedPaidStrings = (itemName: string, paidAmount: number, targetMonth: string) => {
    const isInvoice = /فاتورة|ماء|كهرباء|إنترنت|انترنت|ويفي|فايبر|هاتف|facture|eau|élec|wifi|internet/i.test(
      itemName
    );
    const isRent = /كراء|إيجار|سكن|loyer/i.test(itemName);
    if (lang === 'ar') {
      if (isInvoice) {
        return {
          title: `✅ تم أداء ${itemName} لشهر ${targetMonth} كاملة`,
          message: `تم تسديد ${itemName} لشهر ${targetMonth} بالكامل (${formatMAD(paidAmount, lang)}). مصروف ثابت مكتمل ومستثنى من السقف اليومي.`,
        };
      }
      if (isRent) {
        return {
          title: `✅ تم تأدية ${itemName} شهر ${targetMonth} بالكامل`,
          message: `تم تسديد ${itemName} لشهر ${targetMonth} بالكامل (${formatMAD(paidAmount, lang)}). التزام شهري ثابت مؤدى ومستثنى من السقف اليومي.`,
        };
      }
      return {
        title: `✅ تم تأدية الالتزام الثابت (${itemName}) لشهر ${targetMonth} بالكامل`,
        message: `تم أداء ${itemName} لشهر ${targetMonth} بالكامل (${formatMAD(paidAmount, lang)}). التزام ثابت مؤدى ومستثنى من السقف اليومي.`,
      };
    }
    return {
      title: `✅ ${itemName} (${targetMonth}) réglé intégralement`,
      message: `La charge fixe ${itemName} pour ${targetMonth} a été réglée en totalité (${formatMAD(paidAmount, lang)}). Exclue du plafond journalier.`,
    };
  };

  // 1. Fixed Charges & Bills checks for current budget month (approaching / due / overdue vs settled)
  items.forEach((item) => {
    const spent = spentByItem[item.id] || 0;
    const isSettled = Boolean(
      item.isPaid || (item.allocatedAmount > 0 && spent >= item.allocatedAmount * 0.999)
    );

    if (item.expenseType === 'fixed' && isSettled && (spent > 0 || item.isPaid)) {
      const settledAmt = spent > 0 ? spent : item.allocatedAmount;
      const copy = formatFixedPaidStrings(item.name, settledAmt, monthName);
      alerts.push({
        id: `fixed-paid-${budget.id}-${item.id}`,
        type: 'fixed_paid',
        category: 'fixed_bill',
        itemId: item.id,
        amount: settledAmt,
        dueDay: item.dueDay,
        severity: 'success',
        title: copy.title,
        message: copy.message,
        timestamp: Date.now(),
      });
      return;
    }

    if (item.dueDay && !isSettled) {
      const safeDueDay = Math.min(Math.max(1, item.dueDay), maxDayInBudgetMonth);
      const targetDate = new Date(budget.year, budget.month - 1, safeDueDay);
      targetDate.setHours(0, 0, 0, 0);
      const msDiff = targetDate.getTime() - todayMidnight.getTime();
      const diff = Math.round(msDiff / (1000 * 60 * 60 * 24));
      const remainingToPay = Math.max(0, item.allocatedAmount - spent);
      const pendingAmt = remainingToPay > 0 ? remainingToPay : item.allocatedAmount;

      if (diff === 0) {
        alerts.push({
          id: `due-today-${item.id}`,
          type: 'due_date',
          category: 'fixed_bill',
          itemId: item.id,
          amount: pendingAmt,
          dueDay: safeDueDay,
          severity: 'high',
          title:
            lang === 'ar'
              ? `📌 أجل التزام ثابت اليوم (${safeDueDay} ${monthName}): ${item.name}`
              : `📌 Échéance fixe aujourd'hui (${safeDueDay} ${monthName}) : ${item.name}`,
          message:
            lang === 'ar'
              ? `اليوم هو موعد أداء ${item.name} لشهر ${monthName} بمبلغ ${formatMAD(pendingAmt, lang)} (محجوز خارج السقف اليومي).`
              : `Aujourd'hui est la date limite pour régler ${item.name} de ${monthName} (${formatMAD(pendingAmt, lang)}).`,
          timestamp: Date.now(),
        });
      } else if (diff > 0 && diff <= 5) {
        const daysText =
          diff === 1
            ? lang === 'ar'
              ? 'يوم واحد (غداً)'
              : '1 jour (demain)'
            : diff === 2
            ? lang === 'ar'
              ? 'يومان'
              : '2 jours'
            : `${diff} ${lang === 'ar' ? 'أيام' : 'jours'}`;
        alerts.push({
          id: `due-soon-${item.id}`,
          type: 'due_date',
          category: 'fixed_bill',
          itemId: item.id,
          amount: pendingAmt,
          dueDay: safeDueDay,
          severity: diff <= 2 ? 'high' : 'medium',
          title:
            lang === 'ar'
              ? `⏳ اقتراب أجل ثابت: ${item.name} بعد ${daysText} (${safeDueDay} ${monthName})`
              : `⏳ Échéance fixe dans ${daysText} : ${item.name} (${safeDueDay} ${monthName})`,
          message:
            lang === 'ar'
              ? `يقترب موعد أداء ${item.name} لشهر ${monthName} في ${safeDueDay} ${monthName} بمبلغ ${formatMAD(pendingAmt, lang)} — احرص على الإبقاء على هذا المبلغ محجوزاً.`
              : `Date limite le ${safeDueDay} ${monthName} (${formatMAD(pendingAmt, lang)}). Gardez ce montant réservé.`,
          timestamp: Date.now(),
        });
      } else if (diff < 0) {
        const lateDays = Math.abs(diff);
        const daysText =
          lateDays === 1
            ? lang === 'ar'
              ? 'يوم واحد'
              : '1 jour'
            : lateDays === 2
            ? lang === 'ar'
              ? 'يومان'
              : '2 jours'
            : `${lateDays} ${lang === 'ar' ? 'أيام' : 'jours'}`;
        alerts.push({
          id: `due-overdue-${item.id}`,
          type: 'due_overdue',
          category: 'fixed_bill',
          itemId: item.id,
          amount: pendingAmt,
          dueDay: safeDueDay,
          severity: 'high',
          title:
            lang === 'ar'
              ? `🚨 تأخر أداء التزام ثابت: ${item.name} (${safeDueDay} ${monthName})`
              : `🚨 Retard de charge fixe : ${item.name} (${safeDueDay} ${monthName})`,
          message:
            lang === 'ar'
              ? `فات أجل أداء ${item.name} لشهر ${monthName} منذ ${daysText} (${safeDueDay} ${monthName} · ${formatMAD(pendingAmt, lang)}) ولم يُسجل أداؤه بالكامل بعد.`
              : `L'échéance du ${safeDueDay} ${monthName} de ${item.name} est dépassée depuis ${daysText} (${formatMAD(pendingAmt, lang)}).`,
          timestamp: Date.now(),
        });
      }
    }
  });

  // 1b. Check Next Month approaching bills (e.g. rent on day 1-5 of next month) if we are near month-end
  if (nextMonthBudget && nowDay >= 24) {
    const nextMonthName = monthsList[nextMonthBudget.month - 1]?.split(' ')[0] || `شهر ${nextMonthBudget.month}`;
    const maxDayInNextMonth = new Date(nextMonthBudget.year, nextMonthBudget.month, 0).getDate();
    const nextSpentByItem: Record<string, number> = {};
    (nextMonthBudget.expenses || []).forEach((e) => {
      if (e.itemId) nextSpentByItem[e.itemId] = (nextSpentByItem[e.itemId] || 0) + (Number(e.amount) || 0);
    });
    nextMonthBudget.items.forEach((nextItem) => {
      const nextSettled = Boolean(
        nextItem.isPaid ||
          (nextItem.allocatedAmount > 0 &&
            (nextSpentByItem[nextItem.id] || 0) >= nextItem.allocatedAmount * 0.999)
      );
      if (nextItem.dueDay && !nextSettled && nextItem.dueDay <= 7) {
        const safeNextDueDay = Math.min(Math.max(1, nextItem.dueDay), maxDayInNextMonth);
        const nextTargetDate = new Date(nextMonthBudget.year, nextMonthBudget.month - 1, safeNextDueDay);
        nextTargetDate.setHours(0, 0, 0, 0);
        const msDiff = nextTargetDate.getTime() - todayMidnight.getTime();
        const diffDays = Math.round(msDiff / (1000 * 60 * 60 * 24));

        if (diffDays > 0 && diffDays <= 7) {
          const daysText = diffDays === 1 ? (lang === 'ar' ? 'يوم واحد (غداً)' : '1 jour (demain)') : `${diffDays} ${lang === 'ar' ? 'أيام' : 'jours'}`;
          alerts.push({
            id: `next-month-due-${nextItem.id}`,
            type: 'due_date',
            category: 'fixed_bill',
            itemId: nextItem.id,
            amount: nextItem.allocatedAmount,
            dueDay: safeNextDueDay,
            severity: diffDays <= 2 ? 'high' : 'medium',
            title:
              lang === 'ar'
                ? `🔮 استحقاق الشهر المقبل (${nextMonthName}): ${nextItem.name} بعد ${daysText}`
                : `🔮 Échéance mois prochain (${nextMonthName}) : ${nextItem.name} dans ${daysText}`,
            message:
              lang === 'ar'
                ? `تذكير استباقي: يستحق ${nextItem.name} في ${safeNextDueDay} ${nextMonthName} بمبلغ ${formatMAD(nextItem.allocatedAmount, lang)}. احتفظ بالمبلغ محجوزاً من ميزانيتك.`
                : `Rappel anticipé : ${nextItem.name} arrive à échéance le ${safeNextDueDay} ${nextMonthName} (${formatMAD(nextItem.allocatedAmount, lang)}).`,
            timestamp: Date.now(),
          });
        }
      }
    });
  }

  // 2. Envelope budget threshold checks (Variable envelopes vs Fixed excess handled separately)
  let warnThreshold = 80;
  try {
    const savedThreshold = localStorage.getItem('mizaniyati_alert_threshold_pct_v1');
    if (savedThreshold) {
      const parsed = JSON.parse(savedThreshold);
      if (typeof parsed === 'number' && parsed >= 50 && parsed <= 99) {
        warnThreshold = parsed;
      }
    }
  } catch {}

  items.forEach((item) => {
    if (item.allocatedAmount <= 0) return;
    const spent = spentByItem[item.id] || 0;
    const ratio = (spent / item.allocatedAmount) * 100;

    if (item.expenseType === 'fixed') {
      // Fixed obligations should never emit 80% variable depletion warnings; only alert if actual billed amount exceeds planned allocation
      if (spent > item.allocatedAmount * 1.02) {
        const exceededBy = spent - item.allocatedAmount;
        alerts.push({
          id: `fixed-overspend-${item.id}`,
          type: 'envelope_exceeded',
          category: 'fixed_bill',
          itemId: item.id,
          amount: exceededBy,
          severity: 'high',
          title:
            lang === 'ar'
              ? `⚠️ زيادة في مصروف ثابت (${monthName}): ${item.name}`
              : `⚠️ Dépassement charge fixe (${monthName}) : ${item.name}`,
          message:
            lang === 'ar'
              ? `تجاوز أداء "${item.name}" لشهر ${monthName} المبلغ المخصص بزيادة قدرها ${formatMAD(exceededBy, lang)}. يُنصح بتعديل المخصص للشهر المقبل.`
              : `La charge fixe "${item.name}" (${monthName}) dépasse l'allocation de ${formatMAD(exceededBy, lang)}.`,
          timestamp: Date.now(),
        });
      }
      return;
    }

    if (!item.isPaid) {
      if (spent > item.allocatedAmount) {
        const exceededBy = spent - item.allocatedAmount;
        alerts.push({
          id: `overspend-${item.id}`,
          type: 'envelope_exceeded',
          category: 'envelope',
          itemId: item.id,
          amount: exceededBy,
          severity: 'high',
          title:
            lang === 'ar'
              ? `🚨 تجاوز سقف ظرف: ${item.name}`
              : `🚨 Dépassement d'enveloppe : ${item.name}`,
          message:
            lang === 'ar'
              ? `تم تجاوز الميزانية المحددة لـ "${item.name}" بفارق ${formatMAD(exceededBy, lang)} (${Math.round(ratio)}%). يُنصح بترشيد الصرف.`
              : `L'enveloppe "${item.name}" a été dépassée de ${formatMAD(exceededBy, lang)} (${Math.round(ratio)}%).`,
          timestamp: Date.now(),
        });
      } else if (ratio >= warnThreshold && ratio <= 100) {
        const remaining = item.allocatedAmount - spent;
        alerts.push({
          id: `warn-${item.id}`,
          type: 'envelope_warning',
          category: 'envelope',
          itemId: item.id,
          amount: remaining,
          severity: 'medium',
          title:
            lang === 'ar'
              ? `⚠️ اقتراب نفاذ ظرف: ${item.name}`
              : `⚠️ Enveloppe presque épuisée : ${item.name}`,
          message:
            lang === 'ar'
              ? `استهلكت ${Math.round(ratio)}% من ميزانية "${item.name}". المتبقي فقط: ${formatMAD(remaining, lang)}.`
              : `Vous avez consommé ${Math.round(ratio)}% de "${item.name}". Reste : ${formatMAD(remaining, lang)}.`,
          timestamp: Date.now(),
        });
      }
    }
  });

  // 2b. Predictive weekly pace depletion alerts (before end of week)
  const depletionReport = computeEnvelopeDepletionForecasts(budget, lang);
  depletionReport.forecasts.forEach((f) => {
    if (!f.willDepleteBeforeWeekEnd) return;
    // Avoid duplicating an already-exceeded static alert unless weekly food scope
    if (!f.isWeeklyFoodScope && f.remaining <= 0) return;
    const topSuggestion = f.suggestions[0];
    alerts.push({
      id: `depletion-week-${depletionReport.weekNumber}-${f.item.id}`,
      type: 'envelope_depletion_forecast',
      category: 'envelope',
      itemId: f.item.id,
      amount: f.projectedDeficitAmount > 0 ? f.projectedDeficitAmount : Math.abs(f.remaining),
      severity: f.riskLevel === 'critical' ? 'high' : 'medium',
      title:
        lang === 'ar'
          ? `🔮 توقع نفاد مبكر: «${f.item.name}» (${f.predictedDepletionLabel})`
          : `🔮 Risque d'épuisement : « ${f.item.name} » (${f.predictedDepletionLabel})`,
      message:
        lang === 'ar'
          ? `وتيرة الصرف الحالية (${formatMAD(f.dailyPace, lang)}/يوم) تفوق المتبقي (${formatMAD(f.remaining, lang)}) للأيام الـ ${depletionReport.daysRemainingInWeek} المتبقية. المقترح: ${topSuggestion?.label || 'ضبط السقف اليومي'}.`
          : `Rythme actuel (${formatMAD(f.dailyPace, lang)}/j) supérieur au reste (${formatMAD(f.remaining, lang)}) pour les ${depletionReport.daysRemainingInWeek} j restants. Suggestion : ${topSuggestion?.label || 'plafonner le rythme'}.`,
      timestamp: Date.now(),
    });
  });

  // 2c. Early Month-End Deficit Forecast (<= 5 days before end of financial month/cycle) + Trimmable Envelopes
  const monthEndForecast = computeMonthEndEnvelopeDeficitForecast(budget, lang, now);
  if (monthEndForecast.isWithin5DaysWindow && monthEndForecast.atRiskEnvelopes.length > 0) {
    const dLeft = monthEndForecast.daysRemainingInMonth;
    const daysLabelAr =
      dLeft === 0 ? 'اليوم الأخير' : dLeft === 1 ? 'يوم واحد' : dLeft === 2 ? 'يومان' : `${dLeft} أيام`;
    const daysLabelFr = dLeft === 0 ? 'dernier jour' : `${dLeft} jour${dLeft > 1 ? 's' : ''}`;

    monthEndForecast.atRiskEnvelopes.forEach((entry) => {
      const trimNames = entry.trimmableSuggestions
        .slice(0, 2)
        .map((s) => `${s.itemName} (-${formatMAD(s.suggestedCutAmount, lang)})`)
        .join(lang === 'ar' ? '، ' : ', ');

      const trimAdviceAr =
        entry.trimmableSuggestions.length > 0
          ? ` أظرفة مقترح تقليصها لتفادي العجز: ${trimNames}.`
          : ' يُنصح بتجميد الصرف غير الضروري في هذا الظرف حتى بداية الشهر القادم.';
      const trimAdviceFr =
        entry.trimmableSuggestions.length > 0
          ? ` Enveloppes suggérées à réduire : ${trimNames}.`
          : " Limitez les dépenses non essentielles jusqu'à la fin du cycle.";

      alerts.push({
        id: `month-end-5d-${budget.id}-${entry.item.id}`,
        type: 'envelope_depletion_forecast',
        subtype: 'month_end_5d_deficit',
        category: 'envelope',
        itemId: entry.item.id,
        amount: entry.projectedDeficit,
        daysRemainingInCycle: dLeft,
        trimmableSuggestions: entry.trimmableSuggestions.map((s) => ({
          itemId: s.itemId,
          itemName: s.itemName,
          currentAllocated: s.currentAllocated,
          currentRemaining: s.currentRemaining,
          suggestedCutAmount: s.suggestedCutAmount,
          afterCutRemaining: s.afterCutRemaining,
          usagePct: s.usagePct,
        })),
        severity: dLeft <= 2 || entry.remaining <= 0 ? 'high' : 'medium',
        title:
          lang === 'ar'
            ? `⏳ توقع عجز قبل نهاية الشهر بـ ${daysLabelAr}: «${entry.item.name}»`
            : `⏳ Déficit prévu à ${daysLabelFr} de la fin : « ${entry.item.name} »`,
        message:
          lang === 'ar'
            ? `بقي ${daysLabelAr} لانتهاء الشهر المالي، وبوتيرة ${formatMAD(entry.dailyPace, lang)}/يوم يُتوقع عجز قدره ${formatMAD(entry.projectedDeficit, lang)} (المتبقي حالياً: ${formatMAD(entry.remaining, lang)}).${trimAdviceAr}`
            : `À ${daysLabelFr} de la fin du cycle, au rythme de ${formatMAD(entry.dailyPace, lang)}/j, un déficit de ${formatMAD(entry.projectedDeficit, lang)} est prévu (reste : ${formatMAD(entry.remaining, lang)}).${trimAdviceFr}`,
        timestamp: Date.now(),
      });
    });
  }

  // 3. Payday cycle & arrival message check (Distinct category: payday)
  const paydayStartDay = budget.paydayStartDay || 1;
  const cycleKey = buildPaydayCycleKey(budget);
  const arrivalState = budget.paydayArrivalState;
  const isCreditedForCycle =
    (budget.paydayCreditedCycles || []).includes(cycleKey) || Boolean(arrivalState);
  const isPaydayWindow =
    currentDay === paydayStartDay ||
    (paydayStartDay >= 25 && currentDay >= paydayStartDay) ||
    (paydayStartDay === 1 && currentDay === 1);

  if (isCreditedForCycle) {
    const depositedAmt = arrivalState?.salaryDeposited ?? budget.salary;
    const periodRange = getBudgetCycleRangeLabel(budget, lang);
    alerts.push({
      id: `payday-arrived-${budget.id}-${cycleKey}`,
      type: 'payday',
      subtype: 'payday_arrival',
      category: 'payday',
      paydayCycleKey: cycleKey,
      amount: depositedAmt,
      severity: 'success',
      title:
        lang === 'ar'
          ? `✅ رسالة دخول الأجرة: تم صب ${formatMAD(depositedAmt, lang)} في حساب التجاري`
          : `✅ Salaire reçu : ${formatMAD(depositedAmt, lang)} crédité sur Attijari`,
      message:
        lang === 'ar'
          ? `بدأ الشهر المالي الجديد (${periodRange}) ودخل مبلغ الأجرة في حساب التجاري والرصيد العام. يمكنك مراجعة اقتراحات الأظرفة والترحيل في أي وقت.`
          : `Nouveau cycle financier actif (${periodRange}). Le salaire est disponible dans votre compte Attijari et votre solde global.`,
      timestamp: Date.now(),
    });
  } else if (isPaydayWindow) {
    alerts.push({
      id: `payday-alert-${budget.id}`,
      type: 'payday',
      subtype: 'payday_arrival',
      category: 'payday',
      paydayCycleKey: cycleKey,
      amount: budget.salary,
      severity: 'info',
      title:
        lang === 'ar'
          ? '💰 رسالة دخول الأجرة وبداية الشهر المالي الجديد'
          : '💰 Arrivée du salaire & Nouveau mois financier',
      message:
        lang === 'ar'
          ? `حل يوم صب الأجرة (${paydayStartDay})! أكّد دخول الأجرة (${formatMAD(budget.salary, lang)}) لإضافتها تلقائياً في حساب التجاري والرصيد وتحديث الأظرفة تلقائياً أو يدوياً.`
          : `C'est le jour de paie (${paydayStartDay}) ! Validez l'arrivée du salaire (${formatMAD(budget.salary, lang)}) sur Attijari et adaptez vos enveloppes.`,
      timestamp: Date.now(),
    });
  }

  return alerts;
}

// =====================================================================
// Read / Dismissed / Archived Notification Persistence Lifecycle
// =====================================================================
const STORAGE_KEY_READ_SIGS = 'mizaniyati_notifs_read_sigs_v1';
const STORAGE_KEY_ARCHIVE = 'mizaniyati_notifs_archive_v1';
const STORAGE_KEY_TOAST_LOG = 'mizaniyati_toast_notifs_log_v1';

export interface ArchivedNotificationEntry {
  signature: string;
  budgetId: string;
  alert: BudgetAlert;
  readAt: number;
  reason: 'viewed' | 'swiped';
}

export interface ToastNotificationEntry {
  id: string;
  type: 'success' | 'error' | 'info';
  text: string;
  createdAt: number;
}

export function getAlertSignature(budgetId: string, alert: BudgetAlert): string {
  return `${budgetId}::${alert.id}::${alert.type}::${alert.severity}`;
}

export function loadReadAlertSignatures(): Set<string> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_READ_SIGS);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.filter((x) => typeof x === 'string')) : new Set();
  } catch {
    return new Set();
  }
}

function saveReadAlertSignatures(sigs: Set<string>): void {
  try {
    const arr = Array.from(sigs).slice(-200);
    localStorage.setItem(STORAGE_KEY_READ_SIGS, JSON.stringify(arr));
  } catch {}
}

export function loadArchivedNotifications(): ArchivedNotificationEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_ARCHIVE);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveArchivedNotifications(entries: ArchivedNotificationEntry[]): void {
  try {
    localStorage.setItem(STORAGE_KEY_ARCHIVE, JSON.stringify(entries.slice(0, 60)));
  } catch {}
}

export function markAlertsAsRead(
  budgetId: string,
  alertsToMark: BudgetAlert[],
  reason: 'viewed' | 'swiped' = 'viewed'
): { readSignatures: Set<string>; archived: ArchivedNotificationEntry[] } {
  const sigs = loadReadAlertSignatures();
  const prevArchive = loadArchivedNotifications();
  const archiveMap = new Map<string, ArchivedNotificationEntry>(
    prevArchive.map((e) => [e.signature, e])
  );
  const now = Date.now();

  alertsToMark.forEach((alert) => {
    const signature = getAlertSignature(budgetId, alert);
    sigs.add(signature);
    archiveMap.set(signature, {
      signature,
      budgetId,
      alert,
      readAt: now,
      reason,
    });
  });

  const nextArchive = Array.from(archiveMap.values())
    .sort((a, b) => b.readAt - a.readAt)
    .slice(0, 60);

  saveReadAlertSignatures(sigs);
  saveArchivedNotifications(nextArchive);
  return { readSignatures: sigs, archived: nextArchive };
}

export function restoreArchivedNotification(signature: string): {
  readSignatures: Set<string>;
  archived: ArchivedNotificationEntry[];
} {
  const sigs = loadReadAlertSignatures();
  sigs.delete(signature);
  const nextArchive = loadArchivedNotifications().filter((e) => e.signature !== signature);
  saveReadAlertSignatures(sigs);
  saveArchivedNotifications(nextArchive);
  return { readSignatures: sigs, archived: nextArchive };
}

export function restoreAllArchivedNotifications(budgetId?: string): {
  readSignatures: Set<string>;
  archived: ArchivedNotificationEntry[];
} {
  const sigs = loadReadAlertSignatures();
  const prevArchive = loadArchivedNotifications();
  const nextArchive = prevArchive.filter((entry) => {
    if (!budgetId || entry.budgetId === budgetId) {
      sigs.delete(entry.signature);
      return false;
    }
    return true;
  });
  saveReadAlertSignatures(sigs);
  saveArchivedNotifications(nextArchive);
  return { readSignatures: sigs, archived: nextArchive };
}

export function removeArchivedNotification(signature: string): ArchivedNotificationEntry[] {
  const nextArchive = loadArchivedNotifications().filter((e) => e.signature !== signature);
  saveArchivedNotifications(nextArchive);
  return nextArchive;
}

export function clearArchivedNotifications(): ArchivedNotificationEntry[] {
  saveArchivedNotifications([]);
  return [];
}

export function loadToastNotificationLog(): ToastNotificationEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_TOAST_LOG);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function logToastNotification(
  entry: Omit<ToastNotificationEntry, 'id' | 'createdAt'>
): ToastNotificationEntry[] {
  const prev = loadToastNotificationLog();
  // Avoid spamming consecutive duplicates
  if (prev[0] && prev[0].text === entry.text && Date.now() - prev[0].createdAt < 3000) {
    return prev;
  }
  const next: ToastNotificationEntry[] = [
    {
      id: `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      type: entry.type,
      text: entry.text,
      createdAt: Date.now(),
    },
    ...prev,
  ].slice(0, 30);
  try {
    localStorage.setItem(STORAGE_KEY_TOAST_LOG, JSON.stringify(next));
  } catch {}
  return next;
}

export function clearToastNotificationLog(): ToastNotificationEntry[] {
  try {
    localStorage.setItem(STORAGE_KEY_TOAST_LOG, JSON.stringify([]));
  } catch {}
  return [];
}

