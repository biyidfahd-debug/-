import natureProsperousImg from '../assets/images/nature_emblem_prosperous_1795813735006.jpg';
import naturePaydayImg from '../assets/images/nature_emblem_payday_1795813737471.jpg';
import natureBalancedImg from '../assets/images/nature_emblem_balanced_1795813737647.jpg';
import natureModerateImg from '../assets/images/nature_emblem_moderate_1795813737897.jpg';
import natureCautionImg from '../assets/images/nature_emblem_caution_1795813738281.jpg';
import natureCriticalImg from '../assets/images/nature_emblem_critical_1795813738953.jpg';
import { MonthBudget } from '../types/budget';
import { Language, TRANSLATIONS } from '../i18n/translations';
import {
  calculateTotalSpent,
  formatMAD,
  formatToDateStr,
  getBudgetCycleBounds,
  getBudgetCycleRangeLabel,
  getMonthLabel,
  parseDateStrLocal,
  toWesternDigits,
} from './budgetUtils';
import { FinancialThemeState } from './financialTheme';

export type PeriodEmblemIconKey =
  | 'crown'
  | 'sunrise'
  | 'shield'
  | 'trending_up'
  | 'compass'
  | 'scale'
  | 'flame'
  | 'anchor';

export type NatureVideoSceneKey =
  | 'prosperous'
  | 'payday'
  | 'balanced'
  | 'moderate'
  | 'caution'
  | 'critical';

export interface PeriodEmblemState {
  id:
    | 'payday_sunrise'
    | 'victory_surplus'
    | 'recovery_pivot'
    | 'strong_momentum'
    | 'steady_shield'
    | 'vigilant_trim'
    | 'pressure_guard'
    | 'critical_shield';
  iconKey: PeriodEmblemIconKey;
  slogan: string;
  natureSymbolLabel: string;
  contextMeaning: string;
  comparisonStat: string;
  comparisonDirection: 'up' | 'down' | 'neutral';
  tone: 'emerald' | 'teal' | 'sky' | 'amber' | 'rose';
}

export interface PeriodHeroSceneAsset {
  src: string;
  sceneKey: NatureVideoSceneKey;
  alt: string;
  moodCaption: string;
  videoMotionClass: string;
  ringColor: string;
  glowColor: string;
}

export interface PeriodIdentityData {
  periodName: string;
  baseMonthLabel: string;
  hasCustomName: boolean;
  startDateIso: string;
  endDateIso: string;
  startDateFormatted: string;
  endDateFormatted: string;
  rangeLabel: string;
  totalDays: number;
  elapsedDays: number;
  daysRemaining: number;
  cycleProgressPct: number;
  isActiveCycleToday: boolean;
  isPastCycle: boolean;
  isFutureCycle: boolean;
  remainingAmount: number;
  remainingPct: number;
  spentAmount: number;
  spentPct: number;
  salaryAmount: number;
  emblem: PeriodEmblemState;
  scene: PeriodHeroSceneAsset;
  previousMonthLabel: string | null;
}

const NATURE_SCENE_BY_KEY: Record<NatureVideoSceneKey, string> = {
  prosperous: natureProsperousImg,
  payday: naturePaydayImg,
  balanced: natureBalancedImg,
  moderate: natureModerateImg,
  caution: natureCautionImg,
  critical: natureCriticalImg,
};

function formatReadableShortDate(dateIso: string, lang: Language): string {
  const parsed = parseDateStrLocal(dateIso);
  if (Number.isNaN(parsed.getTime())) return dateIso;
  const day = String(parsed.getDate()).padStart(2, '0');
  const monthsList = TRANSLATIONS[lang]?.monthsList || TRANSLATIONS.ar.monthsList;
  const monthShort = monthsList[parsed.getMonth()] || `${parsed.getMonth() + 1}`;
  const yr = parsed.getFullYear();
  return toWesternDigits(`${day} ${monthShort} ${yr}`);
}

export function resolvePeriodTitle(budget: MonthBudget, lang: Language): {
  periodName: string;
  baseMonthLabel: string;
  hasCustomName: boolean;
} {
  const baseMonthLabel = getMonthLabel(budget.year, budget.month, lang);
  const rawNotes = (budget.notes || '').trim();
  const isDefaultAutoNote =
    !rawNotes ||
    rawNotes === baseMonthLabel ||
    rawNotes === `${budget.year}-${String(budget.month).padStart(2, '0')}`;

  if (!isDefaultAutoNote) {
    return {
      periodName: rawNotes,
      baseMonthLabel,
      hasCustomName: true,
    };
  }

  const isCustomCycle =
    (budget.paydayStartDay && budget.paydayStartDay !== 1) ||
    Boolean(budget.customCycleStartDate && budget.customCycleEndDate);

  const periodName =
    lang === 'ar'
      ? isCustomCycle
        ? `الدورة المالية · ${baseMonthLabel}`
        : `الشهر المالي · ${baseMonthLabel}`
      : isCustomCycle
      ? `Cycle financier · ${baseMonthLabel}`
      : `Mois financier · ${baseMonthLabel}`;

  return {
    periodName,
    baseMonthLabel,
    hasCustomName: false,
  };
}

/**
 * Computes the adaptive period identity, exact start/end bounds, comparative telemetry
 * against the previous ended period, nature/wildlife symbolic emblem, and full-screen animated video scene.
 */
export function computePeriodIdentity(
  budget: MonthBudget,
  previousBudget: MonthBudget | null,
  financialTheme: FinancialThemeState,
  lang: Language,
  referenceDate: Date = new Date()
): PeriodIdentityData {
  const isAr = lang === 'ar';
  const { periodName, baseMonthLabel, hasCustomName } = resolvePeriodTitle(budget, lang);
  const bounds = getBudgetCycleBounds(budget);
  const rangeLabel = getBudgetCycleRangeLabel(budget, lang);

  const startMs = parseDateStrLocal(bounds.startDate).getTime();
  const endMs = parseDateStrLocal(bounds.endDate).getTime();
  const todayStr = formatToDateStr(referenceDate);
  const todayMs = parseDateStrLocal(todayStr).getTime();

  const totalDays = Math.max(1, Math.round((endMs - startMs) / 86400000) + 1);
  const isPastCycle = todayStr > bounds.endDate;
  const isFutureCycle = todayStr < bounds.startDate;
  const isActiveCycleToday = !isPastCycle && !isFutureCycle;

  const elapsedDays = isPastCycle
    ? totalDays
    : isFutureCycle
    ? 0
    : Math.max(1, Math.min(totalDays, Math.round((todayMs - startMs) / 86400000) + 1));

  const daysRemaining = isPastCycle
    ? 0
    : isFutureCycle
    ? totalDays
    : Math.max(0, Math.round((endMs - todayMs) / 86400000));

  const cycleProgressPct = Math.max(0, Math.min(100, Math.round((elapsedDays / totalDays) * 100)));

  const salary = Math.max(0, Number(budget.salary) || 0);
  const spentAmount = calculateTotalSpent(budget.expenses || []);
  const remainingAmount = salary - spentAmount;
  const spentPct =
    salary > 0
      ? Math.round((spentAmount / salary) * 100)
      : spentAmount > 0
      ? 100
      : 0;
  const remainingPct = salary > 0 ? 100 - spentPct : 0;

  const hasMeaningfulPrev = Boolean(
    previousBudget &&
      (previousBudget.salary > 0 || (previousBudget.expenses && previousBudget.expenses.length > 0))
  );
  const previousMonthLabel = previousBudget
    ? getMonthLabel(previousBudget.year, previousBudget.month, lang)
    : null;

  const prevSalary = hasMeaningfulPrev ? Math.max(0, Number(previousBudget!.salary) || 0) : 0;
  const prevSpent = hasMeaningfulPrev ? calculateTotalSpent(previousBudget!.expenses || []) : 0;
  const prevRemaining = prevSalary - prevSpent;
  const prevRemainingPct = prevSalary > 0 ? Math.round((prevRemaining / prevSalary) * 100) : 0;

  const expectedPaceSpentNow = hasMeaningfulPrev
    ? prevSpent * (cycleProgressPct / 100)
    : salary * (cycleProgressPct / 100);
  const paceVariance = expectedPaceSpentNow - spentAmount;
  const remainingPctDelta = hasMeaningfulPrev ? remainingPct - prevRemainingPct : 0;
  const remainingAmountDelta = hasMeaningfulPrev ? remainingAmount - prevRemaining : 0;

  const isPaydayFresh =
    Boolean(budget.paydayArrivalState) &&
    isActiveCycleToday &&
    elapsedDays <= 5 &&
    remainingPct >= 70;

  let emblem: PeriodEmblemState;
  let sceneKey: NatureVideoSceneKey;

  if (financialTheme.tier === 'critical' || remainingAmount <= 0) {
    sceneKey = 'critical';
    const worseThanPrev = hasMeaningfulPrev && remainingAmount < prevRemaining;
    emblem = {
      id: 'critical_shield',
      iconKey: 'anchor',
      slogan: isAr ? 'شعار الفترة: صمود العقاب وسط العاصفة' : 'Emblème : L’Aigle face à la tempête',
      natureSymbolLabel: isAr ? 'العقاب البحري والأمواج العاتية' : 'Aigle marin & vagues',
      contextMeaning: hasMeaningfulPrev
        ? worseThanPrev
          ? isAr
            ? `ضغط مالي أعلى من ${previousMonthLabel} — ثبات كامل وحماية فورية للضروريات فقط.`
            : `Pression plus forte qu’en ${previousMonthLabel} — protection absolue des essentiels.`
          : isAr
          ? `فترة دقيقة مقارنة بـ ${previousMonthLabel} — قاوم العاصفة المالية حتى الأجرة القادمة.`
          : `Période critique face à ${previousMonthLabel} — tenez bon sur l’essentiel.`
        : isAr
        ? 'الرصيد تحت خط الأمان — ثبات وصمود كامل بحصر النفقات في الضروريات.'
        : 'Trésorerie critique — cap ferme sur les besoins vitaux jusqu’à la paie.',
      comparisonStat: hasMeaningfulPrev
        ? isAr
          ? `${remainingAmountDelta >= 0 ? '+' : ''}${formatMAD(remainingAmountDelta, lang)} vs ${previousMonthLabel}`
          : `${remainingAmountDelta >= 0 ? '+' : ''}${formatMAD(remainingAmountDelta, lang)} vs ${previousMonthLabel}`
        : isAr
        ? `${formatMAD(remainingAmount, lang)} متبقي`
        : `${formatMAD(remainingAmount, lang)} restants`,
      comparisonDirection: 'down',
      tone: 'rose',
    };
  } else if (isPaydayFresh) {
    sceneKey = 'payday';
    emblem = {
      id: 'payday_sunrise',
      iconKey: 'sunrise',
      slogan: isAr ? 'شعار الفترة: انطلاقة الخيل مع الفجر' : 'Emblème : Élan des chevaux à l’aube',
      natureSymbolLabel: isAr ? 'خيول الفجر والنهر المتدفق' : 'Chevaux & rivière d’aube',
      contextMeaning:
        hasMeaningfulPrev && prevRemaining > 0
          ? isAr
            ? `انطلاقة متجددة مع مدخرات مرحّلة (+${formatMAD(prevRemaining, lang)}) من ${previousMonthLabel}.`
            : `Nouvel élan renforcé par +${formatMAD(prevRemaining, lang)} de ${previousMonthLabel}.`
          : isAr
          ? 'فجر دورة مالية جديدة — طاقة متدفقة وتوزيع متوازن للأظرفة من اليوم الأول.'
          : 'Aube d’un nouveau cycle salarial — répartissez vos enveloppes avec élan.',
      comparisonStat: hasMeaningfulPrev
        ? isAr
          ? `رصيد ${previousMonthLabel}: ${formatMAD(prevRemaining, lang)}`
          : `Solde ${previousMonthLabel} : ${formatMAD(prevRemaining, lang)}`
        : isAr
        ? `${remainingPct}% سيولة متاحة`
        : `${remainingPct}% disponible`,
      comparisonDirection: 'up',
      tone: 'emerald',
    };
  } else if (financialTheme.tier === 'caution') {
    sceneKey = 'caution';
    const spendingFasterThanPrev = hasMeaningfulPrev && paceVariance < -120;
    emblem = {
      id: spendingFasterThanPrev ? 'pressure_guard' : 'vigilant_trim',
      iconKey: 'flame',
      slogan: isAr
        ? spendingFasterThanPrev
          ? 'شعار الفترة: يقظة الأسد أمام رياح الصحراء'
          : 'شعار الفترة: حذر الأسد وضبط الخطى'
        : 'Emblème : Vigilance du Lion de l’Atlas',
      natureSymbolLabel: isAr ? 'أسد الأطلس وغيوم الغروب' : 'Lion de l’Atlas & dunes',
      contextMeaning: hasMeaningfulPrev
        ? spendingFasterThanPrev
          ? isAr
            ? `وتيرة الصرف أسرع من ${previousMonthLabel} بـ ${formatMAD(Math.abs(paceVariance), lang)} — كبح فوري للكماليات.`
            : `Rythme plus rapide qu’en ${previousMonthLabel} (${formatMAD(Math.abs(paceVariance), lang)}) — freinez.`
          : isAr
          ? `هامش أمان ضيق (${remainingPct}%) مقارنة بـ ${previousMonthLabel} — رقابة حازمة على المصاريف.`
          : `Marge serrée (${remainingPct}%) vs ${previousMonthLabel} — vigilance requise.`
        : isAr
        ? `تبقى ${daysRemaining} يوم وتلوح رياح الضغط — قلّص النفقات غير الضرورية.`
        : `${daysRemaining} jours restants — réduisez les dépenses non urgentes.`,
      comparisonStat: hasMeaningfulPrev
        ? isAr
          ? `${remainingPctDelta >= 0 ? '+' : ''}${remainingPctDelta}% سيولة vs ${previousMonthLabel}`
          : `${remainingPctDelta >= 0 ? '+' : ''}${remainingPctDelta}% liquidité vs ${previousMonthLabel}`
        : isAr
        ? `${spentPct}% مصروف حتى الآن`
        : `${spentPct}% dépensé`,
      comparisonDirection: 'down',
      tone: 'amber',
    };
  } else if (hasMeaningfulPrev && prevRemaining <= 0 && remainingAmount > 0 && remainingPct >= 22) {
    sceneKey = 'balanced';
    emblem = {
      id: 'recovery_pivot',
      iconKey: 'trending_up',
      slogan: isAr ? 'شعار الفترة: تعافي الغزلان عند البحيرة الصافية' : 'Emblème : Sérénité retrouvée',
      natureSymbolLabel: isAr ? 'غزلان البحيرة الصافية' : 'Gazelles & lac paisible',
      contextMeaning: isAr
        ? `تعافٍ واضح مقارنة بعجز ${previousMonthLabel} — عودة الهدوء والتوازن للخزنة.`
        : `Net redressement après ${previousMonthLabel} — équilibre retrouvé !`,
      comparisonStat: isAr
        ? `+${formatMAD(remainingAmount - prevRemaining, lang)} تحسّن عن ${previousMonthLabel}`
        : `+${formatMAD(remainingAmount - prevRemaining, lang)} vs ${previousMonthLabel}`,
      comparisonDirection: 'up',
      tone: 'teal',
    };
  } else if (financialTheme.tier === 'prosperous') {
    sceneKey = 'prosperous';
    const outperformingPrev = hasMeaningfulPrev && paceVariance >= 0;
    emblem = {
      id: 'victory_surplus',
      iconKey: 'crown',
      slogan: isAr ? 'شعار الفترة: تحليق النسر الذهبي فوق الوادي' : 'Emblème : Essor de l’Aigle royal',
      natureSymbolLabel: isAr ? 'النسر الذهبي والوادي الأخضر' : 'Aigle royal & vallée verte',
      contextMeaning: hasMeaningfulPrev
        ? outperformingPrev
          ? isAr
            ? `رؤية عليا ووفرة تتفوق على ${previousMonthLabel} بفارق +${formatMAD(paceVariance, lang)}.`
            : `En avance sur ${previousMonthLabel} avec +${formatMAD(paceVariance, lang)} d’économie.`
          : isAr
          ? `سيولة مزدهرة (${remainingPct}%) تمنح حرية وأفقاً واسعاً للادخار.`
          : `Trésorerie florissante (${remainingPct}%) — horizon serein pour épargner.`
        : isAr
        ? `وفرة مالية عالية (${remainingPct}%) — تحكم واسع في مسار الشهر.`
        : `Solde généreux (${remainingPct}%) — maîtrise totale du mois.`,
      comparisonStat: hasMeaningfulPrev
        ? isAr
          ? `${remainingPctDelta >= 0 ? '+' : ''}${remainingPctDelta}% عن ${previousMonthLabel}`
          : `${remainingPctDelta >= 0 ? '+' : ''}${remainingPctDelta}% vs ${previousMonthLabel}`
        : isAr
        ? `${formatMAD(remainingAmount, lang)} فائض متاح`
        : `${formatMAD(remainingAmount, lang)} disponibles`,
      comparisonDirection: 'up',
      tone: 'emerald',
    };
  } else if (financialTheme.tier === 'balanced') {
    sceneKey = 'balanced';
    emblem = {
      id: hasMeaningfulPrev && paceVariance > 100 ? 'strong_momentum' : 'steady_shield',
      iconKey: hasMeaningfulPrev && paceVariance > 100 ? 'trending_up' : 'shield',
      slogan: isAr ? 'شعار الفترة: توازن الغزلان على ضفة البحيرة' : 'Emblème : Harmonie des gazelles',
      natureSymbolLabel: isAr ? 'الغزلان وبحيرة الجبل الهادئة' : 'Gazelles & lac alpin',
      contextMeaning: hasMeaningfulPrev
        ? paceVariance >= 0
          ? isAr
            ? `صفاء وتوازن أهدأ من ${previousMonthLabel} مع حفظ ${formatMAD(paceVariance, lang)} إضافية.`
            : `Rythme plus serein qu’en ${previousMonthLabel} (+${formatMAD(paceVariance, lang)}).`
          : isAr
          ? `استقرار مالي متناغم مع ${previousMonthLabel} وسيولة ${remainingPct}%.`
          : `Stabilité alignée avec ${previousMonthLabel} (${remainingPct}% restants).`
        : isAr
        ? `إيقاع هادئ ومتزن للأظرفة مع بقاء ${remainingPct}% لـ ${daysRemaining} يوم.`
        : `Gestion sereine avec ${remainingPct}% pour ${daysRemaining} jours.`,
      comparisonStat: hasMeaningfulPrev
        ? isAr
          ? `${paceVariance >= 0 ? '+' : '-'}${formatMAD(Math.abs(paceVariance), lang)} وتيرة vs ${previousMonthLabel}`
          : `${paceVariance >= 0 ? '+' : '-'}${formatMAD(Math.abs(paceVariance), lang)} rythme vs ${previousMonthLabel}`
        : isAr
        ? `${remainingPct}% سيولة سليمة`
        : `${remainingPct}% sain`,
      comparisonDirection: paceVariance >= 0 ? 'up' : 'neutral',
      tone: 'teal',
    };
  } else {
    sceneKey = 'moderate';
    emblem = {
      id: 'steady_shield',
      iconKey: 'compass',
      slogan: isAr ? 'شعار الفترة: حكمة الذئب في غابة الضباب' : 'Emblème : Sagesse du Loup des cèdres',
      natureSymbolLabel: isAr ? 'ذئب الأطلس وضباب الغابة' : 'Loup gris & brume des cèdres',
      contextMeaning: hasMeaningfulPrev
        ? paceVariance >= 0
          ? isAr
            ? `انضباط هادئ وأفضل من وتيرة ${previousMonthLabel} — راقب الخطوات القادمة.`
            : `Meilleure retenue qu’en ${previousMonthLabel} — gardez le cap.`
          : isAr
          ? `صرف أعلى قليلاً من ${previousMonthLabel} — مطلوب انتباه وتقدير دقيق للمتغير.`
          : `Légèrement au-dessus de ${previousMonthLabel} — surveillez le variable.`
        : isAr
        ? `حالة تأمل وحساب (${remainingPct}%) — الترشيد المتزن يحفظ استقرار آخر الشهر.`
        : `Phase réfléchie (${remainingPct}%) — la modération sécurise la fin du cycle.`,
      comparisonStat: hasMeaningfulPrev
        ? isAr
          ? `مقارنة بـ ${previousMonthLabel}: ${remainingPct}% متاح`
          : `Vs ${previousMonthLabel} : ${remainingPct}% dispo`
        : isAr
        ? `${daysRemaining} يوم متبقي`
        : `${daysRemaining}j restants`,
      comparisonDirection: 'neutral',
      tone: 'sky',
    };
  }

  const sceneMeta: Record<
    NatureVideoSceneKey,
    {
      captionAr: string;
      captionFr: string;
      videoClass: string;
      ring: string;
      glow: string;
    }
  > = {
    prosperous: {
      captionAr: 'النسر الذهبي · وفرة وتحليق',
      captionFr: 'Aigle royal · Prospérité',
      videoClass: 'hero-video-kenburns-prosperous',
      ring: '#10B981',
      glow: 'rgba(16, 185, 129, 0.35)',
    },
    payday: {
      captionAr: 'خيول الفجر · انطلاقة أجرة متجددة',
      captionFr: 'Chevaux d’aube · Nouvel élan',
      videoClass: 'hero-video-kenburns-prosperous',
      ring: '#10B981',
      glow: 'rgba(16, 185, 129, 0.35)',
    },
    balanced: {
      captionAr: 'الغزلان والبحيرة · سكينة وتوازن',
      captionFr: 'Gazelles & lac · Équilibre',
      videoClass: 'hero-video-kenburns-balanced',
      ring: '#14B8A6',
      glow: 'rgba(20, 184, 166, 0.32)',
    },
    moderate: {
      captionAr: 'الذئب في الضباب · تركيز وترشيد',
      captionFr: 'Loup des cèdres · Modération',
      videoClass: 'hero-video-kenburns-moderate',
      ring: '#38BDF8',
      glow: 'rgba(56, 189, 248, 0.28)',
    },
    caution: {
      captionAr: 'الأسد قبل العاصفة · يقظة وضبط',
      captionFr: 'Lion de l’Atlas · Vigilance',
      videoClass: 'hero-video-kenburns-caution',
      ring: '#F59E0B',
      glow: 'rgba(245, 158, 11, 0.36)',
    },
    critical: {
      captionAr: 'العقاب وسط الأمواج · ثبات وحماية',
      captionFr: 'Aigle marin · Protection urgente',
      videoClass: 'hero-video-kenburns-critical',
      ring: '#F43F5E',
      glow: 'rgba(244, 63, 94, 0.42)',
    },
  };

  const sMeta = sceneMeta[sceneKey];

  return {
    periodName,
    baseMonthLabel,
    hasCustomName,
    startDateIso: bounds.startDate,
    endDateIso: bounds.endDate,
    startDateFormatted: formatReadableShortDate(bounds.startDate, lang),
    endDateFormatted: formatReadableShortDate(bounds.endDate, lang),
    rangeLabel,
    totalDays,
    elapsedDays,
    daysRemaining,
    cycleProgressPct,
    isActiveCycleToday,
    isPastCycle,
    isFutureCycle,
    remainingAmount,
    remainingPct,
    spentAmount,
    spentPct,
    salaryAmount: salary,
    emblem,
    previousMonthLabel,
    scene: {
      src: NATURE_SCENE_BY_KEY[sceneKey],
      sceneKey,
      alt: isAr
        ? `خلفية طبيعية متحركة: ${sMeta.captionAr}`
        : `Scène naturelle animée : ${sMeta.captionFr}`,
      moodCaption: isAr ? sMeta.captionAr : sMeta.captionFr,
      videoMotionClass: sMeta.videoClass,
      ringColor: sMeta.ring,
      glowColor: sMeta.glow,
    },
  };
}

export interface MonthlyArtworkTheme {
  month: number;
  titleAr: string;
  titleFr: string;
  tintLight: string;
  tintDark: string;
}

const MONTHLY_ARTWORK_THEMES: Record<number, MonthlyArtworkTheme> = {
  1: {
    month: 1,
    titleAr: 'فصل أمطار الأطلس والقمم',
    titleFr: 'Pluies d’hiver sur l’Atlas',
    tintLight: 'rgba(14, 116, 144, 0.08)',
    tintDark: 'rgba(8, 22, 34, 0.22)',
  },
  2: {
    month: 2,
    titleAr: 'غابات الأرز والضباب الهادئ',
    titleFr: 'Forêts de cèdres & brume',
    tintLight: 'rgba(15, 118, 110, 0.08)',
    tintDark: 'rgba(8, 26, 28, 0.22)',
  },
  3: {
    month: 3,
    titleAr: 'تفتح براعم الربيع والأنهار',
    titleFr: 'Éveil printanier des rivières',
    tintLight: 'rgba(5, 150, 105, 0.08)',
    tintDark: 'rgba(6, 28, 22, 0.22)',
  },
  4: {
    month: 4,
    titleAr: 'المروج المزهرة والنسيم العليل',
    titleFr: 'Prairies fleuries d’avril',
    tintLight: 'rgba(16, 185, 129, 0.08)',
    tintDark: 'rgba(6, 26, 20, 0.22)',
  },
  5: {
    month: 5,
    titleAr: 'واحة النخيل وأشعة الصباح',
    titleFr: 'Palmeraie au soleil levant',
    tintLight: 'rgba(217, 119, 6, 0.07)',
    tintDark: 'rgba(28, 18, 8, 0.22)',
  },
  6: {
    month: 6,
    titleAr: 'انقلاب الصيف والسنابل الذهبية',
    titleFr: 'Solstice d’été & moissons',
    tintLight: 'rgba(245, 158, 11, 0.07)',
    tintDark: 'rgba(28, 20, 8, 0.22)',
  },
  7: {
    month: 7,
    titleAr: 'نسيم المحيط وصفاء الأفق',
    titleFr: 'Brise atlantique & horizon',
    tintLight: 'rgba(2, 132, 199, 0.08)',
    tintDark: 'rgba(8, 20, 34, 0.22)',
  },
  8: {
    month: 8,
    titleAr: 'كثبان الصحراء وهلال الغروب',
    titleFr: 'Dunes dorées & crépuscule',
    tintLight: 'rgba(180, 83, 9, 0.08)',
    tintDark: 'rgba(28, 14, 8, 0.22)',
  },
  9: {
    month: 9,
    titleAr: 'اعتدال الخريف وهدوء البحيرات',
    titleFr: 'Équinoxe & lacs calmes',
    tintLight: 'rgba(13, 148, 136, 0.08)',
    tintDark: 'rgba(8, 24, 26, 0.22)',
  },
  10: {
    month: 10,
    titleAr: 'موسم الزيتون وظلال الأودية',
    titleFr: 'Saison des oliviers',
    tintLight: 'rgba(101, 163, 13, 0.07)',
    tintDark: 'rgba(14, 24, 12, 0.22)',
  },
  11: {
    month: 11,
    titleAr: 'غيث نونبر ورياح الجبال',
    titleFr: 'Brumes & cimes de novembre',
    tintLight: 'rgba(15, 118, 110, 0.09)',
    tintDark: 'rgba(8, 20, 28, 0.24)',
  },
  12: {
    month: 12,
    titleAr: 'سماء الشتاء الصافية والنجوم',
    titleFr: 'Ciel étoilé d’hiver',
    tintLight: 'rgba(30, 64, 175, 0.08)',
    tintDark: 'rgba(10, 14, 32, 0.24)',
  },
};

export function getMonthlyArtworkTheme(month: number): MonthlyArtworkTheme {
  const safeMonth = ((Math.round(month) - 1 + 12) % 12) + 1;
  return MONTHLY_ARTWORK_THEMES[safeMonth] || MONTHLY_ARTWORK_THEMES[1];
}
