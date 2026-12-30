import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  Volume2,
  Square,
  Sparkles,
  Sun,
  CalendarRange,
  ShieldCheck,
  AlertTriangle,
  Compass,
  TrendingUp,
} from 'lucide-react';
import { Language } from '../i18n/translations';
import { formatMAD } from '../utils/budgetUtils';
import {
  playTapSound,
  playSelectSound,
  playSuccessSound,
  speakText,
  stopSpeaking,
} from '../services/audioService';
import { SpotlightPersona } from './ExpressiveAvatarSpotlightModal';

export type HorizonType = 'today' | 'week' | 'month';
type TouchGesture = 'idle' | 'tap' | 'double_tap' | 'long_press' | 'rub';

interface HorizonExpressiveAvatarProps {
  horizon: HorizonType;
  lang: Language;
  compact?: boolean;
  // Today horizon metrics
  todaySpent?: number;
  dailyCap?: number;
  todayCount?: number;
  whiteStreak?: number;
  // Week horizon metrics
  weekNumber?: number;
  weekFoodAllocated?: number;
  weekFoodSpent?: number;
  weekAllSpent?: number;
  // Month horizon metrics
  salary?: number;
  monthRemaining?: number;
  daysLeftInMonth?: number;
  // Interactive actions
  onOpenSpotlight?: (persona: SpotlightPersona) => void;
  onPrimaryAction?: () => void;
  primaryActionLabel?: string;
}

export const HorizonExpressiveAvatar: React.FC<HorizonExpressiveAvatarProps> = ({
  horizon,
  lang,
  compact = false,
  todaySpent = 0,
  dailyCap = 100,
  todayCount = 0,
  whiteStreak = 0,
  weekNumber = 1,
  weekFoodAllocated = 500,
  weekFoodSpent = 0,
  weekAllSpent = 0,
  salary = 1,
  monthRemaining = 0,
  daysLeftInMonth = 15,
  onOpenSpotlight,
  onPrimaryAction,
  primaryActionLabel,
}) => {
  const isAr = lang === 'ar';

  const [gesture, setGesture] = useState<TouchGesture>('idle');
  const [reactionText, setReactionText] = useState<string | null>(null);
  const [eyeOffset, setEyeOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isSpeaking, setIsSpeaking] = useState(false);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const timerRef = useRef<number | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const lastTapRef = useRef<number>(0);
  const rubCountRef = useRef<number>(0);
  const longPressTriggeredRef = useRef<boolean>(false);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
      if (longPressTimerRef.current) window.clearTimeout(longPressTimerRef.current);
      stopSpeaking();
    };
  }, []);

  // Compute horizon-specific mood state, title, tip, and palette
  const state = (() => {
    if (horizon === 'today') {
      const safeCap = Math.max(1, dailyCap);
      const ratio = todaySpent / safeCap;
      const remToday = safeCap - todaySpent;

      if (todaySpent === 0) {
        return {
          mood: 'great' as const,
          label: isAr ? 'رفيق اليوم · يوم أبيض حتى الآن' : 'Compagnon du Jour · Journée blanche',
          headline: isAr
            ? `انضباط مالي ممتاز! السقف المتاح لليوم ${formatMAD(safeCap, lang)}`
            : `Cap calme : ${formatMAD(safeCap, lang)} disponibles`,
          subline: isAr
            ? whiteStreak > 0
              ? `سلسلة الأيام البيضاء: ${whiteStreak} يوم — حافظ على وتيرة هادئة اليوم.`
              : 'اليوم أبيض حتى الآن — حافظ على هذا الإيقاع الهادئ.'
            : whiteStreak > 0
            ? `Série de ${whiteStreak} jour(s) sans dépense — belle maîtrise.`
            : 'Journée sans dépense jusqu’ici — gardez ce rythme serein.',
          metricLabel: isAr ? 'متاح اليوم' : 'Reste jour',
          metricValue: formatMAD(remToday, lang),
          accentHex: '#F59E0B',
          ringBgHex: '#FEF3C7',
          suitHex: '#B45309',
          collarHex: '#FDE68A',
          cardTint:
            'bg-gradient-to-br from-amber-50/80 via-white to-emerald-50/50 dark:from-[#1A160B] dark:via-[#111827] dark:to-[#0C1D1A] border-amber-200/80 dark:border-amber-800/50',
          icon: <Sun className="w-4 h-4 text-amber-500" />,
          spotlightPersona: 'coach' as SpotlightPersona,
          speakScript: isAr
            ? `لم تسجل أي مصروفات بعد اليوم، والسقف الآمن المتاح لك هو ${Math.round(safeCap)} درهم.`
            : `Aucune dépense aujourd'hui, votre plafond sûr est de ${Math.round(safeCap)} dirhams.`,
        };
      }
      if (ratio <= 0.75) {
        return {
          mood: 'good' as const,
          label: isAr ? 'رفيق اليوم · إيقاع آمن' : 'Compagnon du Jour · Rythme sûr',
          headline: isAr
            ? `صرف اليوم متوازن! يتبقى لك ${formatMAD(remToday, lang)}`
            : `Dépenses maîtrisées ! Reste ${formatMAD(remToday, lang)}`,
          subline: isAr
            ? `سجلت ${todayCount} عملية بمجموع ${formatMAD(todaySpent, lang)} تحت السقف.`
            : `${todayCount} opération(s) pour ${formatMAD(todaySpent, lang)} sous le plafond.`,
          metricLabel: isAr ? 'متبقي لليوم' : 'Reste jour',
          metricValue: formatMAD(remToday, lang),
          accentHex: '#10B981',
          ringBgHex: '#D1FAE5',
          suitHex: '#0F766E',
          collarHex: '#A7F3D0',
          cardTint:
            'bg-gradient-to-br from-emerald-50/75 via-white to-sky-50/40 dark:from-[#0C1D19] dark:via-[#111827] dark:to-[#0F172A] border-emerald-200/80 dark:border-emerald-800/50',
          icon: <Sun className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />,
          spotlightPersona: 'coach' as SpotlightPersona,
          speakScript: isAr
            ? `أداؤك اليوم مطمئن. صرفت ${Math.round(todaySpent)} درهم وتبقى لك ${Math.round(Math.max(0, remToday))} درهم ضمن السقف اليومي.`
            : `Votre journée est équilibrée. ${Math.round(todaySpent)} dirhams dépensés.`,
        };
      }
      if (ratio <= 1) {
        return {
          mood: 'caution' as const,
          label: isAr ? 'رفيق اليوم · تنبيه الاقتراب' : 'Compagnon du Jour · Vigilance',
          headline: isAr
            ? `اقتربت من سقف اليوم (${Math.round(ratio * 100)}%)`
            : `Proche du plafond (${Math.round(ratio * 100)}%)`,
          subline: isAr
            ? `يتبقى ${formatMAD(Math.max(0, remToday), lang)} فقط لبقية هذا اليوم.`
            : `Plus que ${formatMAD(Math.max(0, remToday), lang)} pour aujourd'hui.`,
          metricLabel: isAr ? 'هامش اليوم' : 'Marge jour',
          metricValue: formatMAD(remToday, lang),
          accentHex: '#F59E0B',
          ringBgHex: '#FEF3C7',
          suitHex: '#92400E',
          collarHex: '#FDE68A',
          cardTint:
            'bg-gradient-to-br from-amber-50/85 via-white to-orange-50/50 dark:from-[#1F160A] dark:via-[#111827] dark:to-[#1F120A] border-amber-300/80 dark:border-amber-800/60',
          icon: <AlertTriangle className="w-4 h-4 text-amber-500" />,
          spotlightPersona: 'coach' as SpotlightPersona,
          speakScript: isAr
            ? `تنبيه اليوم: وصلت إلى ${Math.round(ratio * 100)} بالمائة من السقف اليومي، المتبقي ${Math.round(Math.max(0, remToday))} درهم.`
            : `Vigilance aujourd'hui : ${Math.round(ratio * 100)} pour cent du plafond atteint.`,
        };
      }
      return {
        mood: 'alert' as const,
        label: isAr ? 'رفيق اليوم · حماية فورية' : 'Compagnon du Jour · Alerte',
        headline: isAr
          ? `تم تجاوز سقف اليوم بـ ${formatMAD(Math.abs(remToday), lang)}`
          : `Plafond dépassé de ${formatMAD(Math.abs(remToday), lang)}`,
        subline: isAr
          ? 'يُنصح بتأجيل أي مشتريات غير ضرورية إلى الغد لاستعادة التوازن.'
          : 'Reportez les achats non urgents à demain pour rééquilibrer.',
        metricLabel: isAr ? 'الفارق اليوم' : 'Écart jour',
        metricValue: formatMAD(remToday, lang),
        accentHex: '#F43F5E',
        ringBgHex: '#FFE4E6',
        suitHex: '#881337',
        collarHex: '#FECDD3',
        cardTint:
          'bg-gradient-to-br from-rose-50/85 via-white to-amber-50/40 dark:from-[#210D14] dark:via-[#111827] dark:to-[#1A130D] border-rose-300/80 dark:border-rose-800/60',
        icon: <AlertTriangle className="w-4 h-4 text-rose-500" />,
        spotlightPersona: 'coach' as SpotlightPersona,
        speakScript: isAr
          ? `انتباه: تجاوزت سقف اليوم بمقدار ${Math.round(Math.abs(remToday))} درهم. اقتصر على الضروريات الآن.`
          : `Attention : plafond journalier dépassé de ${Math.round(Math.abs(remToday))} dirhams.`,
      };
    }

    if (horizon === 'week') {
      const safeAlloc = Math.max(1, weekFoodAllocated);
      const remWeek = safeAlloc - weekFoodSpent;
      const pctRem = (remWeek / safeAlloc) * 100;

      if (pctRem >= 55) {
        return {
          mood: 'great' as const,
          label: isAr
            ? `مرشد الأسبوع ${weekNumber} · قُفّة وفيرة`
            : `Guide Semaine ${weekNumber} · Qoffa sereine`,
          headline: isAr
            ? `الأسبوع ${weekNumber} في وضع ممتاز! متبقي ${formatMAD(remWeek, lang)}`
            : `Semaine ${weekNumber} confortable ! Reste ${formatMAD(remWeek, lang)}`,
          subline: isAr
            ? `إجمالي مصاريف هذا الأسبوع: ${formatMAD(weekAllSpent, lang)} مع وفرة آمنة للتغذية.`
            : `Total semaine : ${formatMAD(weekAllSpent, lang)} — marge alimentaire solide.`,
          metricLabel: isAr ? 'قُفّة الأسبوع' : 'Reste Qoffa',
          metricValue: formatMAD(remWeek, lang),
          accentHex: '#0EA5E9',
          ringBgHex: '#E0F2FE',
          suitHex: '#0369A1',
          collarHex: '#BAE6FD',
          cardTint:
            'bg-gradient-to-br from-sky-50/80 via-white to-emerald-50/50 dark:from-[#0C1926] dark:via-[#111827] dark:to-[#0A1F1C] border-sky-200/80 dark:border-sky-800/50',
          icon: <CalendarRange className="w-4 h-4 text-sky-600 dark:text-sky-400" />,
          spotlightPersona: 'food' as SpotlightPersona,
          speakScript: isAr
            ? `وضع الأسبوع ${weekNumber} ممتاز. يتبقى في ظرف التغذية ${Math.round(remWeek)} درهم.`
            : `Semaine ${weekNumber} sereine avec ${Math.round(remWeek)} dirhams restants.`,
        };
      }
      if (pctRem >= 25) {
        return {
          mood: 'good' as const,
          label: isAr
            ? `مرشد الأسبوع ${weekNumber} · وتيرة متزنة`
            : `Guide Semaine ${weekNumber} · Équilibré`,
          headline: isAr
            ? `تسيير أسبوعي جيد — يتبقى ${formatMAD(remWeek, lang)} للتغذية`
            : `Bonne gestion hebdo — reste ${formatMAD(remWeek, lang)}`,
          subline: isAr
            ? 'حافظ على تقسيم المشتريات بين الأساسيات والطازج حتى نهاية الأسبوع.'
            : 'Répartissez vos achats frais sur les jours restants.',
          metricLabel: isAr ? 'المتبقي أسبوعياً' : 'Reste sem.',
          metricValue: formatMAD(remWeek, lang),
          accentHex: '#10B981',
          ringBgHex: '#D1FAE5',
          suitHex: '#047857',
          collarHex: '#A7F3D0',
          cardTint:
            'bg-gradient-to-br from-emerald-50/75 via-white to-sky-50/50 dark:from-[#0B1D19] dark:via-[#111827] dark:to-[#0C1726] border-emerald-200/80 dark:border-emerald-800/50',
          icon: <CalendarRange className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />,
          spotlightPersona: 'food' as SpotlightPersona,
          speakScript: isAr
            ? `وتيرة الأسبوع ${weekNumber} متوازنة. يتبقى لك ${Math.round(remWeek)} درهم للتغذية.`
            : `Semaine ${weekNumber} équilibrée, ${Math.round(remWeek)} dirhams restants.`,
        };
      }
      if (pctRem > 0) {
        return {
          mood: 'caution' as const,
          label: isAr
            ? `مرشد الأسبوع ${weekNumber} · انتبه للقُفّة`
            : `Guide Semaine ${weekNumber} · Vigilance`,
          headline: isAr
            ? `ميزانية التغذية ضيّقة (${formatMAD(remWeek, lang)} متبقية)`
            : `Budget serré (${formatMAD(remWeek, lang)} restants)`,
          subline: isAr
            ? 'ركّز على الضروريات أو استخدم خيار التقديم من الأسبوع القادم عند الحاجة.'
            : 'Priorisez les essentiels ou avancez depuis la semaine suivante.',
          metricLabel: isAr ? 'متبقي قُفّة' : 'Reste',
          metricValue: formatMAD(remWeek, lang),
          accentHex: '#F59E0B',
          ringBgHex: '#FEF3C7',
          suitHex: '#B45309',
          collarHex: '#FDE68A',
          cardTint:
            'bg-gradient-to-br from-amber-50/85 via-white to-sky-50/40 dark:from-[#1E1508] dark:via-[#111827] dark:to-[#0C1726] border-amber-300/80 dark:border-amber-800/60',
          icon: <AlertTriangle className="w-4 h-4 text-amber-500" />,
          spotlightPersona: 'food' as SpotlightPersona,
          speakScript: isAr
            ? `تنبيه الأسبوع ${weekNumber}: لم يتبق سوى ${Math.round(remWeek)} درهم في ظرف التغذية.`
            : `Vigilance semaine ${weekNumber} : ${Math.round(remWeek)} dirhams restants.`,
        };
      }
      return {
        mood: 'alert' as const,
        label: isAr
          ? `مرشد الأسبوع ${weekNumber} · عجز القُفّة`
          : `Guide Semaine ${weekNumber} · Déficit`,
        headline: isAr
          ? `تم تجاوز قُفّة الأسبوع ${weekNumber} بـ ${formatMAD(Math.abs(remWeek), lang)}`
          : `Dépassement S${weekNumber} de ${formatMAD(Math.abs(remWeek), lang)}`,
        subline: isAr
          ? 'يمكنك موازنة العجز بتحويل فائض من ظرف آخر أو تقديم جزء من الأسبوع التالي.'
          : 'Compensez depuis une enveloppe excédentaire ou la semaine suivante.',
        metricLabel: isAr ? 'فارق الأسبوع' : 'Écart sem.',
        metricValue: formatMAD(remWeek, lang),
        accentHex: '#F43F5E',
        ringBgHex: '#FFE4E6',
        suitHex: '#9F1239',
        collarHex: '#FECDD3',
        cardTint:
          'bg-gradient-to-br from-rose-50/85 via-white to-amber-50/40 dark:from-[#220C14] dark:via-[#111827] dark:to-[#1C140B] border-rose-300/80 dark:border-rose-800/60',
        icon: <AlertTriangle className="w-4 h-4 text-rose-500" />,
        spotlightPersona: 'food' as SpotlightPersona,
        speakScript: isAr
          ? `عجز في تغذية الأسبوع ${weekNumber} بمقدار ${Math.round(Math.abs(remWeek))} درهم. راجع التحويل الذكي.`
          : `Dépassement semaine ${weekNumber} de ${Math.round(Math.abs(remWeek))} dirhams.`,
      };
    }

    // Horizon === 'month'
    if (salary <= 0 && monthRemaining >= 0) {
      return {
        mood: 'good' as const,
        label: isAr ? 'حارس الشهر · إعداد الأجرة' : 'Gardien du Mois · Salaire à définir',
        headline: isAr
          ? 'حدد مبلغ الأجرة الشهرية لتتبع النسب بدقة'
          : 'Définissez le salaire mensuel pour suivre le rythme',
        subline: isAr
          ? `يتبقى ${daysLeftInMonth} يوم في الدورة الحالية. يمكنك تعديل الأجرة من الأعلى.`
          : `${daysLeftInMonth} jours restants dans le cycle.`,
        metricLabel: isAr ? 'رصيد الشهر' : 'Solde mois',
        metricValue: formatMAD(monthRemaining, lang),
        accentHex: '#0D9488',
        ringBgHex: '#CCFBF1',
        suitHex: '#115E59',
        collarHex: '#99F6E4',
        cardTint:
          'bg-gradient-to-br from-teal-50/70 via-white to-slate-50/60 dark:from-[#091C22] dark:via-[#111827] dark:to-[#0F172A] border-teal-200/80 dark:border-teal-800/50',
        icon: <TrendingUp className="w-4 h-4 text-teal-600 dark:text-teal-400" />,
        spotlightPersona: 'coach' as SpotlightPersona,
        speakScript: isAr
          ? 'يرجى تحديد مبلغ الأجرة الشهرية لتفعيل تتبع النسب والسقف اليومي الآمن.'
          : 'Définissez votre salaire mensuel pour activer le suivi complet.',
      };
    }

    const safeSalary = Math.max(1, salary);
    const pctRem = (monthRemaining / safeSalary) * 100;
    const displayPctRem = Math.max(0, Math.min(100, Math.round(pctRem)));
    const safeDailyMonth = Math.max(0, monthRemaining) / Math.max(1, daysLeftInMonth + 1);

    if (pctRem >= 45) {
      return {
        mood: 'great' as const,
        label: isAr ? 'حارس الشهر · خزنة مطمئنة' : 'Gardien du Mois · Trésorerie solide',
        headline: isAr
          ? `حصيلة شهرية قوية! تبقّى ${displayPctRem}% من الراتب`
          : `Cycle mensuel solide ! ${displayPctRem}% disponibles`,
        subline: isAr
          ? `السقف اليومي الآمن لبقية الشهر: ${formatMAD(safeDailyMonth, lang)}/يوم.`
          : `Plafond sûr restant : ${formatMAD(safeDailyMonth, lang)}/jour.`,
        metricLabel: isAr ? 'رصيد الشهر' : 'Solde mois',
        metricValue: formatMAD(monthRemaining, lang),
        accentHex: '#10B981',
        ringBgHex: '#D1FAE5',
        suitHex: '#0F4C4C',
        collarHex: '#6EE7B7',
        cardTint:
          'bg-gradient-to-br from-teal-50/80 via-white to-emerald-50/60 dark:from-[#081F24] dark:via-[#111827] dark:to-[#0B1E1A] border-teal-200/80 dark:border-teal-800/50',
        icon: <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />,
        spotlightPersona: 'coach' as SpotlightPersona,
        speakScript: isAr
          ? `وضع الشهر المالي قوي. يتبقى ${Math.round(monthRemaining)} درهم أي ${displayPctRem} بالمائة من الأجرة.`
          : `Situation mensuelle solide, ${Math.round(monthRemaining)} dirhams restants.`,
      };
    }
    if (pctRem >= 25) {
      return {
        mood: 'good' as const,
        label: isAr ? 'حارس الشهر · توازن مالي' : 'Gardien du Mois · Équilibre',
        headline: isAr
          ? `توازن شهري مستقر (${displayPctRem}% متاح)`
          : `Équilibre mensuel stable (${displayPctRem}%)`,
        subline: isAr
          ? `يتبقى ${daysLeftInMonth} يوم لنهاية الشهر بسقف آمن ${formatMAD(safeDailyMonth, lang)}/يوم.`
          : `${daysLeftInMonth} jours restants avec ${formatMAD(safeDailyMonth, lang)}/jour.`,
        metricLabel: isAr ? 'رصيد الشهر' : 'Solde mois',
        metricValue: formatMAD(monthRemaining, lang),
        accentHex: '#0D9488',
        ringBgHex: '#CCFBF1',
        suitHex: '#115E59',
        collarHex: '#99F6E4',
        cardTint:
          'bg-gradient-to-br from-teal-50/70 via-white to-slate-50/60 dark:from-[#091C22] dark:via-[#111827] dark:to-[#0F172A] border-teal-200/80 dark:border-teal-800/50',
        icon: <TrendingUp className="w-4 h-4 text-teal-600 dark:text-teal-400" />,
        spotlightPersona: 'coach' as SpotlightPersona,
        speakScript: isAr
          ? `توازن الشهر مستقر. المتبقي ${Math.round(monthRemaining)} درهم على ${daysLeftInMonth} يوماً.`
          : `Équilibre mensuel stable, ${Math.round(monthRemaining)} dirhams disponibles.`,
      };
    }
    if (pctRem > 10) {
      return {
        mood: 'caution' as const,
        label: isAr ? 'حارس الشهر · ضبط وتيرة' : 'Gardien du Mois · Vigilance',
        headline: isAr
          ? `انتبه للسيولة الشهرية (${displayPctRem}% متبقية)`
          : `Attention au rythme (${displayPctRem}% restants)`,
        subline: isAr
          ? `التزم بسقف ${formatMAD(safeDailyMonth, lang)}/يوم لتفادي عجز آخر الشهر.`
          : `Visez ${formatMAD(safeDailyMonth, lang)}/jour jusqu'à la paie.`,
        metricLabel: isAr ? 'المتبقي' : 'Reste',
        metricValue: formatMAD(monthRemaining, lang),
        accentHex: '#F59E0B',
        ringBgHex: '#FEF3C7',
        suitHex: '#78350F',
        collarHex: '#FDE68A',
        cardTint:
          'bg-gradient-to-br from-amber-50/85 via-white to-teal-50/40 dark:from-[#1F1507] dark:via-[#111827] dark:to-[#0C191A] border-amber-300/80 dark:border-amber-800/60',
        icon: <AlertTriangle className="w-4 h-4 text-amber-500" />,
        spotlightPersona: 'coach' as SpotlightPersona,
        speakScript: isAr
          ? `تنبيه الشهر: المتبقي ${displayPctRem} بالمائة فقط. التزم بسقف ${Math.round(safeDailyMonth)} درهم يومياً.`
          : `Vigilance mensuelle : il reste ${displayPctRem} pour cent du salaire.`,
      };
    }
    return {
      mood: 'alert' as const,
      label: isAr ? 'حارس الشهر · وضع طوارئ' : 'Gardien du Mois · Mode protection',
      headline: isAr
        ? monthRemaining <= 0
          ? `الرصيد الشهري في عجز (${formatMAD(monthRemaining, lang)})`
          : `الرصيد الشهري حرج جداً (${formatMAD(monthRemaining, lang)})`
        : `Solde mensuel critique (${formatMAD(monthRemaining, lang)})`,
      subline: isAr
        ? 'فعّل خطة الترشيد واقتصر على الأظرفة الأساسية حتى موعد الأجرة القادمة.'
        : 'Priorisez uniquement les besoins vitaux jusqu’à la prochaine paie.',
      metricLabel: isAr ? 'رصيد الشهر' : 'Solde',
      metricValue: formatMAD(monthRemaining, lang),
      accentHex: '#F43F5E',
      ringBgHex: '#FFE4E6',
      suitHex: '#881337',
      collarHex: '#FECDD3',
      cardTint:
        'bg-gradient-to-br from-rose-50/85 via-white to-slate-50/50 dark:from-[#210C14] dark:via-[#111827] dark:to-[#111827] border-rose-300/80 dark:border-rose-800/60',
      icon: <AlertTriangle className="w-4 h-4 text-rose-500" />,
      spotlightPersona: 'coach' as SpotlightPersona,
      speakScript: isAr
        ? `تنبيه حرج لخزنة الشهر: الرصيد الحالي ${Math.round(monthRemaining)} درهم. فعّل الحماية المالية الآن.`
        : `Alerte critique du mois : solde actuel ${Math.round(monthRemaining)} dirhams.`,
    };
  })();

  const triggerGesture = useCallback(
    (nextGesture: TouchGesture, message: string, duration = 2600) => {
      setGesture(nextGesture);
      setReactionText(message);
      if (timerRef.current) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => {
        setGesture('idle');
        setReactionText(null);
      }, duration);
    },
    []
  );

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect) return;
    const dx = ((e.clientX - (rect.left + rect.width / 2)) / (rect.width / 2)) * 2.4;
    const dy = ((e.clientY - (rect.top + rect.height / 2)) / (rect.height / 2)) * 2.2;
    setEyeOffset({
      x: Math.max(-2.4, Math.min(2.4, dx)),
      y: Math.max(-2.2, Math.min(2.2, dy)),
    });
    rubCountRef.current += 1;
    if (rubCountRef.current > 24 && gesture === 'idle') {
      rubCountRef.current = 0;
      playSelectSound();
      triggerGesture(
        'rub',
        isAr ? 'ممتاز! نحن نتابع الخطة معاً بثقة ✨' : 'Super ! On garde le cap ensemble ✨',
        2200
      );
    }
  };

  const handlePointerDown = () => {
    longPressTriggeredRef.current = false;
    rubCountRef.current = 0;
    if (longPressTimerRef.current) window.clearTimeout(longPressTimerRef.current);
    longPressTimerRef.current = window.setTimeout(() => {
      longPressTriggeredRef.current = true;
      playSelectSound();
      triggerGesture(
        'long_press',
        isAr ? 'نصيحة مركزة: راجع الأظرفة قبل أي مصروف إضافي 🔍' : 'Astuce : vérifiez vos enveloppes 🔍'
      );
    }, 520);
  };

  const handlePointerUpOrLeave = () => {
    if (longPressTimerRef.current) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const handleAvatarClick = () => {
    if (longPressTriggeredRef.current) {
      longPressTriggeredRef.current = false;
      return;
    }
    const now = Date.now();
    if (now - lastTapRef.current < 300) {
      lastTapRef.current = 0;
      playSuccessSound();
      triggerGesture(
        'double_tap',
        isAr ? 'تحية وتشجيع! خطوة رائعة نحو التحكم المالي 🎉' : 'Bravo ! Belle discipline financière 🎉'
      );
      return;
    }
    lastTapRef.current = now;
    playTapSound();
    triggerGesture('tap', state.subline, 2400);
  };

  const handleToggleVoice = () => {
    if (isSpeaking) {
      stopSpeaking();
      setIsSpeaking(false);
      return;
    }
    setIsSpeaking(true);
    speakText(state.speakScript, lang, () => setIsSpeaking(false), true);
  };

  const gestureClass =
    gesture === 'tap'
      ? 'avatar-gesture-nod'
      : gesture === 'double_tap'
      ? 'avatar-gesture-celebrate'
      : gesture === 'long_press'
      ? 'avatar-gesture-crouch'
      : gesture === 'rub'
      ? 'avatar-gesture-rub'
      : state.mood === 'great'
      ? 'avatar-mood-champion'
      : state.mood === 'good'
      ? 'avatar-mood-balanced'
      : state.mood === 'caution'
      ? 'avatar-mood-cautious'
      : 'avatar-mood-alert';

  return (
    <section
      className={`rounded-3xl border shadow-xs p-4 sm:p-5 transition-colors ${state.cardTint}`}
      aria-label={state.label}
    >
      <div className="flex flex-col sm:flex-row sm:items-center gap-4">
        {/* Interactive Horizon-Specific Expressive SVG Illustration + Avatar */}
        <div
          ref={stageRef}
          onPointerMove={handlePointerMove}
          onPointerDown={handlePointerDown}
          onPointerUp={handlePointerUpOrLeave}
          onPointerLeave={() => {
            handlePointerUpOrLeave();
            setEyeOffset({ x: 0, y: 0 });
          }}
          onClick={handleAvatarClick}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              handleAvatarClick();
            }
          }}
          aria-label={isAr ? 'أفاتار تفاعلي — انقر للتفاعل' : 'Avatar interactif'}
          className={`relative ${
            compact ? 'w-24 h-24 sm:w-28 sm:h-28' : 'w-28 h-28 sm:w-32 sm:h-32'
          } mx-auto sm:mx-0 shrink-0 rounded-2xl bg-white/80 dark:bg-slate-900/75 border border-slate-200/80 dark:border-slate-700/70 flex items-center justify-center cursor-pointer select-none overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500`}
        >
          <svg
            viewBox="0 0 140 140"
            className={`w-[94%] h-[94%] ${gestureClass}`}
            aria-hidden="true"
          >
            {/* Horizon-Specific Expressive Background Illustration */}
            {horizon === 'today' && (
              <g opacity="0.88">
                {/* Warm Rising Sun & Sunbeams for Today */}
                <circle cx="108" cy="30" r="15" fill="#FDE68A" />
                <circle cx="108" cy="30" r="9.5" fill="#F59E0B" />
                <path
                  d="M108 8 L108 13 M128 30 L123 30 M122 16 L118 20 M94 16 L98 20"
                  stroke="#F59E0B"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
                {/* Rolling morning hill */}
                <path d="M0 116 Q42 100 78 112 T140 114 L140 140 L0 140 Z" fill="#D1FAE5" opacity="0.65" />
                {/* Pocket Watch / Hourglass Spark */}
                <circle cx="24" cy="34" r="10" fill="#FEF3C7" stroke="#F59E0B" strokeWidth="1.6" />
                <path d="M24 29 L24 34 L28 36" stroke="#B45309" strokeWidth="1.8" strokeLinecap="round" fill="none" />
              </g>
            )}

            {horizon === 'week' && (
              <g opacity="0.9">
                {/* 4-Week Segmented Orbital Arc & Basket Illustration */}
                <circle cx="70" cy="72" r="56" fill="none" stroke="#E0F2FE" strokeWidth="5" />
                <path
                  d="M20 46 A56 56 0 0 1 70 16"
                  fill="none"
                  stroke={weekNumber >= 1 ? '#0EA5E9' : '#CBD5E1'}
                  strokeWidth="5"
                  strokeLinecap="round"
                />
                <path
                  d="M70 16 A56 56 0 0 1 120 46"
                  fill="none"
                  stroke={weekNumber >= 2 ? '#10B981' : '#CBD5E1'}
                  strokeWidth="5"
                  strokeLinecap="round"
                />
                <path
                  d="M120 46 A56 56 0 0 1 120 98"
                  fill="none"
                  stroke={weekNumber >= 3 ? '#F59E0B' : '#CBD5E1'}
                  strokeWidth="5"
                  strokeLinecap="round"
                />
                <path
                  d="M20 98 A56 56 0 0 1 20 46"
                  fill="none"
                  stroke={weekNumber === 4 ? '#0F766E' : '#CBD5E1'}
                  strokeWidth="5"
                  strokeLinecap="round"
                />
                {/* Week Qoffa / Basket Silhouette */}
                <path d="M104 95 L126 95 L122 114 L108 114 Z" fill="#F59E0B" opacity="0.9" />
                <path d="M109 95 C109 87 121 87 121 95" fill="none" stroke="#B45309" strokeWidth="2.2" />
              </g>
            )}

            {horizon === 'month' && (
              <g opacity="0.9">
                {/* Architectural Vault Shield & 50/30/20 Growth Bars */}
                <circle cx="70" cy="70" r="56" fill={state.ringBgHex} opacity="0.45" />
                {/* 50/30/20 Pillar Silhouettes */}
                <rect x="16" y="76" width="10" height="36" rx="3" fill="#0F766E" opacity="0.65" />
                <rect x="29" y="88" width="10" height="24" rx="3" fill="#0EA5E9" opacity="0.65" />
                <rect x="108" y="82" width="10" height="30" rx="3" fill="#10B981" opacity="0.7" />
                <rect x="121" y="72" width="10" height="40" rx="3" fill="#F59E0B" opacity="0.75" />
                {/* Balance Vault Shield */}
                <path
                  d="M22 26 L36 22 L36 35 C36 42 29 47 22 49 C15 47 8 42 8 35 L8 22 Z"
                  transform="translate(8, 2)"
                  fill={state.accentHex}
                  opacity="0.22"
                  stroke={state.accentHex}
                  strokeWidth="1.6"
                />
              </g>
            )}

            {/* Expressive Character Body (Tailored per Horizon) */}
            <path
              d="M36 128 C38 98 50 88 70 88 C90 88 102 98 104 128 Z"
              fill={state.suitHex}
            />
            <path d="M58 89 L70 110 L82 89 Z" fill="#F8FAFC" />

            {horizon === 'today' && (
              /* Casual pocket vest accent + coin pin */
              <circle cx="86" cy="108" r="7" fill="#FBBF24" stroke="#78350F" strokeWidth="1.2" />
            )}
            {horizon === 'week' && (
              /* Compass / Chef neckerchief */
              <path d="M62 93 L78 93 L70 114 Z" fill="#10B981" />
            )}
            {horizon === 'month' && (
              /* Executive tie */
              <path d="M66.5 92 L73.5 92 L72 117 L70 122 L68 117 Z" fill={state.accentHex} />
            )}

            {/* Character Head */}
            <circle cx="70" cy="60" r="24" fill="#FDBA74" />

            {/* Horizon-Specific Headgear / Hair */}
            {horizon === 'today' ? (
              <path
                d="M46 53 C47 34 59 30 71 31 C84 32 93 39 94 53 C86 46 54 46 46 53 Z"
                fill="#1E293B"
              />
            ) : horizon === 'week' ? (
              /* Friendly Market Cap / Visor */
              <>
                <path d="M46 52 C47 34 60 30 72 31 C84 32 92 40 93 52 Z" fill="#0369A1" />
                <path d="M44 50 Q70 43 98 51" stroke="#38BDF8" strokeWidth="4" fill="none" strokeLinecap="round" />
              </>
            ) : (
              /* Executive Smart Glasses + Neat Hair */
              <>
                <path
                  d="M46 54 C46 33 58 29 70 30 C83 31 94 38 94 54 C85 46 55 46 46 54 Z"
                  fill="#0F172A"
                />
                <rect x="52" y="53" width="14" height="10" rx="3" fill="none" stroke="#0F172A" strokeWidth="2" />
                <rect x="74" y="53" width="14" height="10" rx="3" fill="none" stroke="#0F172A" strokeWidth="2" />
                <line x1="66" y1="58" x2="74" y2="58" stroke="#0F172A" strokeWidth="2" />
              </>
            )}

            {/* Interactive Cursor-Tracking Eyes */}
            <g className="avatar-eye-blink">
              <circle cx="60" cy="58" r="4.2" fill="#FFFFFF" />
              <circle cx="80" cy="58" r="4.2" fill="#FFFFFF" />
              <circle cx={60 + eyeOffset.x} cy={58 + eyeOffset.y} r="2.4" fill="#0F172A" />
              <circle cx={80 + eyeOffset.x} cy={58 + eyeOffset.y} r="2.4" fill="#0F172A" />
            </g>

            {/* Mood-Driven Mouth & Brows */}
            {state.mood === 'alert' ? (
              <>
                <path d="M53 49 L64 52" stroke="#0F172A" strokeWidth="2.4" strokeLinecap="round" />
                <path d="M87 49 L76 52" stroke="#0F172A" strokeWidth="2.4" strokeLinecap="round" />
                <path d="M60 73 Q70 66 80 73" stroke="#0F172A" strokeWidth="2.5" fill="none" strokeLinecap="round" />
              </>
            ) : state.mood === 'caution' ? (
              <>
                <path d="M54 50 Q59 48 64 50" stroke="#0F172A" strokeWidth="2" fill="none" strokeLinecap="round" />
                <path d="M76 51 Q81 47 86 49" stroke="#0F172A" strokeWidth="2" fill="none" strokeLinecap="round" />
                <path d="M61 71 Q70 70 79 72" stroke="#0F172A" strokeWidth="2.4" fill="none" strokeLinecap="round" />
              </>
            ) : (
              <>
                <circle cx="53" cy="66" r="3" fill="#FB7185" opacity="0.35" />
                <circle cx="87" cy="66" r="3" fill="#FB7185" opacity="0.35" />
                <path
                  d={gesture === 'double_tap' || state.mood === 'great' ? 'M58 68 Q70 80 82 68' : 'M60 69 Q70 76 80 69'}
                  stroke="#0F172A"
                  strokeWidth="2.5"
                  fill={state.mood === 'great' ? '#FFFFFF' : 'none'}
                  strokeLinecap="round"
                />
              </>
            )}

            {/* Animated Greeting Hand */}
            <g className={isSpeaking ? 'avatar-speak-hand' : ''}>
              <circle cx="28" cy="86" r="9" fill="#FDBA74" stroke={state.collarHex} strokeWidth="2" />
            </g>
          </svg>
        </div>

        {/* Expressive Message, Interactive Reaction & Controls */}
        <div className="flex-1 min-w-0 space-y-2.5 text-center sm:text-start">
          <div className="flex flex-wrap items-center justify-center sm:justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-slate-700 dark:text-slate-200">
              {state.icon}
              <span>{state.label}</span>
            </span>

            <span className="text-xs font-black font-mono tabular-nums text-slate-900 dark:text-white">
              {state.metricLabel}: {state.metricValue}
            </span>
          </div>

          <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-white leading-snug">
            {state.headline}
          </h3>

          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            {reactionText || state.subline}
          </p>

          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-0.5">
            <button
              type="button"
              onClick={handleToggleVoice}
              className={`tactile-touch min-h-[40px] px-3 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                isSpeaking
                  ? 'bg-rose-600 border-rose-600 text-white'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 hover:border-teal-500 text-slate-700 dark:text-slate-200'
              }`}
            >
              {isSpeaking ? <Square className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5 text-teal-600 dark:text-emerald-400" />}
              <span>{isSpeaking ? (isAr ? 'إيقاف' : 'Stop') : isAr ? 'استماع' : 'Écouter'}</span>
            </button>

            {onOpenSpotlight && (
              <button
                type="button"
                onClick={() => {
                  playTapSound();
                  onOpenSpotlight(state.spotlightPersona);
                }}
                className="tactile-touch min-h-[40px] px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-amber-500 text-xs font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Compass className="w-3.5 h-3.5 text-amber-500" />
                <span>{isAr ? 'الرفيق الذكي' : 'Compagnon malin'}</span>
              </button>
            )}

            {onPrimaryAction && primaryActionLabel && (
              <button
                type="button"
                onClick={() => {
                  playTapSound();
                  onPrimaryAction();
                }}
                className="tactile-touch min-h-[40px] px-3 py-1.5 rounded-xl bg-[#0F766E] hover:bg-[#0D625B] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{primaryActionLabel}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
