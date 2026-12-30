import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  ShoppingBasket,
  Home,
  Utensils,
  AlertTriangle,
  ShieldAlert,
  Volume2,
  Square,
  ArrowUpRight,
  Sparkles,
  Maximize2,
} from 'lucide-react';
import { MonthBudget } from '../types/budget';
import { Language } from '../i18n/translations';
import {
  formatMAD,
  getActiveFinancialWeek,
  getFinancialCountdown,
  isFoodExpense,
  resolveExpenseWeekNumber,
  splitTotalEvenlyInto4,
} from '../utils/budgetUtils';
import {
  playTapSound,
  playSelectSound,
  playSuccessSound,
  speakText,
  stopSpeaking,
} from '../services/audioService';

export type FoodAvatarGesture =
  | 'idle'
  | 'tap'
  | 'double_tap'
  | 'long_press'
  | 'swipe_left'
  | 'swipe_right'
  | 'swipe_up'
  | 'swipe_down'
  | 'rub';

interface FoodAvatarReaction {
  gesture: FoodAvatarGesture;
  badgeAr: string;
  badgeFr: string;
  messageAr: string;
  messageFr: string;
}

interface FoodHouseholdAvatarProps {
  currentBudget: MonthBudget;
  lang: Language;
  compact?: boolean;
  onOpenWeeklyFood?: () => void;
  onQuickLogFood?: () => void;
  onOpenSpotlight?: () => void;
}

const HOUSEHOLD_DESC_REGEX =
  /منزل|الدار|دار|تنظيف|منظف|جافيل|صابون|أواني|مطبخ|مقشة|مناديل|ورق|إصلاح|صيانة|سخان|معطر|غسيل|ménage|maison|lessive|nettoyage|vaisselle|savon|cuisine|bricolage|entretien/i;

export const FoodHouseholdAvatar: React.FC<FoodHouseholdAvatarProps> = ({
  currentBudget,
  lang,
  compact = false,
  onOpenWeeklyFood,
  onQuickLogFood,
  onOpenSpotlight,
}) => {
  const isAr = lang === 'ar';
  const { items, expenses } = currentBudget;

  // Resolve Food & Household envelope strictly
  const foodItem =
    items.find((i) => i.isWeeklyFood) ||
    items.find(
      (i) =>
        i.name.includes('التغذية') ||
        i.name.includes('أكل') ||
        i.name.toLowerCase().includes('alimentation')
    );

  const totalBudget = Math.max(1, foodItem ? foodItem.allocatedAmount : 2000);
  const fallbackSplit = splitTotalEvenlyInto4(totalBudget);
  const weeklyAllocation =
    foodItem?.weeklyAllocation && foodItem.weeklyAllocation.length === 4
      ? foodItem.weeklyAllocation.map((v, i) =>
          typeof v === 'number' && Number.isFinite(v) ? Math.max(0, v) : fallbackSplit[i]
        )
      : fallbackSplit;

  // Strictly filter Food & Household expenses ONLY
  const foodEnvelopeExpenses = expenses.filter((e) => isFoodExpense(e, foodItem, items));
  const extraHouseholdExpenses = expenses.filter((e) => {
    if (isFoodExpense(e, foodItem, items)) return false;
    const linked = e.itemId ? items.find((it) => it.id === e.itemId) : undefined;
    const linkedMatch = linked ? HOUSEHOLD_DESC_REGEX.test(linked.name) : false;
    return linkedMatch || HOUSEHOLD_DESC_REGEX.test(String(e.description || ''));
  });

  const allFoodAndHomeExpenses = [...foodEnvelopeExpenses, ...extraHouseholdExpenses];

  let householdSpent = 0;
  let foodOnlySpent = 0;
  for (const exp of allFoodAndHomeExpenses) {
    const linked = exp.itemId ? items.find((it) => it.id === exp.itemId) : undefined;
    const isHousehold =
      HOUSEHOLD_DESC_REGEX.test(String(exp.description || '')) ||
      (linked ? HOUSEHOLD_DESC_REGEX.test(linked.name) && !linked.isWeeklyFood : false);
    if (isHousehold) {
      householdSpent += exp.amount || 0;
    } else {
      foodOnlySpent += exp.amount || 0;
    }
  }

  const totalSpent = foodOnlySpent + householdSpent;
  const remaining = totalBudget - totalSpent;
  const remainingRatio = (remaining / totalBudget) * 100;
  const clampedRemainingPct = Number.isFinite(remainingRatio)
    ? Math.max(0, Math.min(100, remainingRatio))
    : 0;
  const consumedPct = Math.max(0, Math.round((totalSpent / totalBudget) * 100));

  // Current financial week stats for Food & Household
  const { activeWeek } = getActiveFinancialWeek(currentBudget, lang);
  const countdown = getFinancialCountdown(currentBudget, lang);
  const currentWeekNum = activeWeek.weekNumber;
  const currentWeekAlloc = weeklyAllocation[currentWeekNum - 1] ?? 500;

  const currentWeekSpent = foodEnvelopeExpenses
    .filter((e) => (e.weekNumber || resolveExpenseWeekNumber(e.date, currentBudget)) === currentWeekNum)
    .reduce((sum, e) => sum + (e.amount || 0), 0);
  const currentWeekRemaining = currentWeekAlloc - currentWeekSpent;
  const safeDailyFood =
    Math.max(0, currentWeekRemaining) / Math.max(1, (countdown.daysRemainingInWeek || 0) + 1);

  type FoodMood = 'abundant' | 'steady' | 'tight' | 'exceeded';
  let mood: FoodMood = 'abundant';
  if (remaining <= 0 || remainingRatio < 8) {
    mood = 'exceeded';
  } else if (remainingRatio < 22 || currentWeekRemaining <= 0) {
    mood = 'tight';
  } else if (remainingRatio < 48) {
    mood = 'steady';
  } else {
    mood = 'abundant';
  }

  const config = {
    abundant: {
      titleAr: 'أمين القُفّة والمنزل — وفرة متوازنة',
      titleFr: 'Chef Qoffa & Ménage — Réserve confortable',
      badgeAr: 'تغذية ومنزل في أمان',
      badgeFr: 'Qoffa protégée',
      subtitleAr: `متبقي ${formatMAD(remaining, lang)} للتغذية والمنزل · س ${currentWeekNum}: ${formatMAD(currentWeekRemaining, lang)}`,
      subtitleFr: `${formatMAD(remaining, lang)} restants · S${currentWeekNum} : ${formatMAD(currentWeekRemaining, lang)}`,
      surface: 'bg-white dark:bg-[#111827] border-emerald-200 dark:border-emerald-900/50',
      labelColor: 'text-emerald-700 dark:text-emerald-400',
      ringStroke: '#059669',
      trackStroke: 'rgba(5, 150, 105, 0.16)',
      accent: '#10B981',
      apron: '#065F46',
      apronPocket: '#047857',
      hatBand: '#F59E0B',
      Icon: ShoppingBasket,
    },
    steady: {
      titleAr: 'تدبير متزن للتغذية ومستلزمات الدار',
      titleFr: 'Courses & ménage équilibrés',
      badgeAr: 'إيقاع متوازن',
      badgeFr: 'Rythme sain',
      subtitleAr: `المتبقي ${formatMAD(remaining, lang)} · السقف اليومي للأسبوع ${formatMAD(safeDailyFood, lang)}`,
      subtitleFr: `Reste ${formatMAD(remaining, lang)} · Plafond ${formatMAD(safeDailyFood, lang)}/j`,
      surface: 'bg-white dark:bg-[#111827] border-teal-200 dark:border-teal-900/50',
      labelColor: 'text-teal-700 dark:text-teal-400',
      ringStroke: '#0D9488',
      trackStroke: 'rgba(13, 148, 136, 0.16)',
      accent: '#14B8A6',
      apron: '#0F766E',
      apronPocket: '#115E59',
      hatBand: '#14B8A6',
      Icon: Utensils,
    },
    tight: {
      titleAr: 'تنبيه القُفّة — ركّز على ضروريات المطبخ',
      titleFr: 'Vigilance Qoffa — Priorité essentiels',
      badgeAr: 'ترشيد التقدية',
      badgeFr: 'Prudence courses',
      subtitleAr:
        currentWeekRemaining <= 0
          ? `ظرف الأسبوع ${currentWeekNum} استُهلك — اعتمد الترحيل ومخزون الدار`
          : `بقي ${formatMAD(currentWeekRemaining, lang)} للأسبوع ${currentWeekNum} — تجنّب الشراء العشوائي`,
      subtitleFr:
        currentWeekRemaining <= 0
          ? `Semaine ${currentWeekNum} épuisée — utilisez le report & vos réserves`
          : `Reste ${formatMAD(currentWeekRemaining, lang)} pour S${currentWeekNum} — évitez le superflu`,
      surface: 'bg-white dark:bg-[#111827] border-amber-200 dark:border-amber-900/50',
      labelColor: 'text-amber-700 dark:text-amber-400',
      ringStroke: '#D97706',
      trackStroke: 'rgba(217, 119, 6, 0.16)',
      accent: '#F59E0B',
      apron: '#B45309',
      apronPocket: '#92400E',
      hatBand: '#F59E0B',
      Icon: AlertTriangle,
    },
    exceeded: {
      titleAr: 'حماية ميزانية الأكل والمنزل مفعّلة',
      titleFr: 'Protection Alimentation & Ménage active',
      badgeAr: 'تجاوز ظرف التغذية',
      badgeFr: 'Dépassement Qoffa',
      subtitleAr: `تجاوز بـ ${formatMAD(Math.abs(remaining), lang)} — اطبخ من خزين البيت وأجّل الكماليات`,
      subtitleFr: `Dépassement de ${formatMAD(Math.abs(remaining), lang)} — cuisinez les réserves maison`,
      surface: 'bg-white dark:bg-[#111827] border-rose-200 dark:border-rose-900/50',
      labelColor: 'text-rose-700 dark:text-rose-400',
      ringStroke: '#E11D48',
      trackStroke: 'rgba(225, 29, 72, 0.16)',
      accent: '#E11D48',
      apron: '#9F1239',
      apronPocket: '#881337',
      hatBand: '#F43F5E',
      Icon: ShieldAlert,
    },
  }[mood];

  // Interactive gesture & ambient expression state
  const [activeGesture, setActiveGesture] = useState<FoodAvatarGesture>('idle');
  const [reaction, setReaction] = useState<FoodAvatarReaction | null>(null);
  const [isPressed, setIsPressed] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [pupilOffset, setPupilOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [ambientPose, setAmbientPose] = useState<number>(0);
  const [ambientBurst, setAmbientBurst] = useState<'none' | 'nod' | 'celebrate' | 'crouch' | 'alert_shake'>('none');

  const orbRef = useRef<HTMLDivElement>(null);
  const pointerStartRef = useRef<{
    x: number;
    y: number;
    lastX: number;
    lastY: number;
    time: number;
    maxDisp: number;
    totalPathDist: number;
  } | null>(null);
  const lastTapTimeRef = useRef<number>(0);
  const longPressTimerRef = useRef<number | null>(null);
  const longPressTriggeredRef = useRef<boolean>(false);
  const gestureResetRef = useRef<number | null>(null);
  const reactionClearRef = useRef<number | null>(null);
  const singleTapTimerRef = useRef<number | null>(null);
  const ambientBurstTimerRef = useRef<number | null>(null);
  const ambientPoseRef = useRef<number>(0);
  const isSpeakingRef = useRef<boolean>(false);

  useEffect(() => {
    isSpeakingRef.current = isSpeaking;
  }, [isSpeaking]);

  const clearTimers = () => {
    if (longPressTimerRef.current) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    if (singleTapTimerRef.current) {
      window.clearTimeout(singleTapTimerRef.current);
      singleTapTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      clearTimers();
      if (gestureResetRef.current) window.clearTimeout(gestureResetRef.current);
      if (reactionClearRef.current) window.clearTimeout(reactionClearRef.current);
      if (ambientBurstTimerRef.current) window.clearTimeout(ambientBurstTimerRef.current);
      if (isSpeakingRef.current) {
        stopSpeaking();
      }
    };
  }, []);

  useEffect(() => {
    setReaction(null);
  }, [totalSpent, totalBudget, currentWeekNum]);

  // Ambient living expressions synced with Food & Household mood
  useEffect(() => {
    if (isPressed || activeGesture !== 'idle') return;

    const triggerAmbientCycle = () => {
      const next = (ambientPoseRef.current + 1) % 4;
      ambientPoseRef.current = next;
      setAmbientPose(next);

      let burst: 'none' | 'nod' | 'celebrate' | 'crouch' | 'alert_shake' = 'none';
      if (mood === 'abundant') {
        burst = next === 1 ? 'celebrate' : next === 2 ? 'nod' : 'none';
      } else if (mood === 'steady') {
        burst = next === 1 ? 'nod' : 'none';
      } else if (mood === 'tight') {
        burst = next === 2 ? 'crouch' : next === 1 ? 'nod' : 'none';
      } else {
        burst = next === 1 ? 'alert_shake' : next === 2 ? 'crouch' : 'none';
      }

      setAmbientBurst('none');
      window.requestAnimationFrame(() => setAmbientBurst(burst));
      if (ambientBurstTimerRef.current) window.clearTimeout(ambientBurstTimerRef.current);
      ambientBurstTimerRef.current = window.setTimeout(() => {
        setAmbientBurst('none');
      }, 900);
    };

    const initialTid = window.setTimeout(triggerAmbientCycle, 1800);
    const intervalMs = mood === 'exceeded' ? 3700 : mood === 'tight' ? 4200 : 4900;
    const id = window.setInterval(triggerAmbientCycle, intervalMs);
    return () => {
      window.clearTimeout(initialTid);
      window.clearInterval(id);
    };
  }, [isPressed, activeGesture, mood]);

  const triggerReaction = useCallback(
    (gesture: FoodAvatarGesture) => {
      if (gesture === 'idle') return;
      const dailyFoodTxt = formatMAD(safeDailyFood, lang);
      const count = allFoodAndHomeExpenses.length;

      const reactionMap: Record<Exclude<FoodAvatarGesture, 'idle'>, FoodAvatarReaction> = {
        tap: {
          gesture: 'tap',
          badgeAr: 'فحص القُفّة والمنزل',
          badgeFr: 'État Qoffa & Ménage',
          messageAr:
            remaining >= 0
              ? `بقي للتغذية والمنزل ${formatMAD(remaining, lang)} (${count} عملية مسجلة).`
              : `تنبيه: تجاوزت ميزانية الأكل والمنزل بـ ${formatMAD(Math.abs(remaining), lang)}.`,
          messageFr:
            remaining >= 0
              ? `Il reste ${formatMAD(remaining, lang)} pour l’alimentation et le ménage.`
              : `Alerte : dépassement de ${formatMAD(Math.abs(remaining), lang)} sur l’alimentation & ménage.`,
        },
        double_tap: {
          gesture: 'double_tap',
          badgeAr: 'حيلة السوق والتدبير',
          badgeFr: 'Astuce Souk & Cuisine',
          messageAr:
            currentWeekRemaining > 0
              ? `خطة الأسبوع ${currentWeekNum}: خصص ${dailyFoodTxt}/يوم للسوق والخبز، واترك البطاقة البنكية في البيت!`
              : 'حضّر لائحة مكتوبة قبل الخروج للتقدية واستعمل ما في الثلاجة وخزانة المطبخ أولاً!',
          messageFr:
            currentWeekRemaining > 0
              ? `Astuce S${currentWeekNum} : limitez les courses à ${dailyFoodTxt}/jour en espèces !`
              : 'Cuisinez vos réserves de placard avant de faire de nouveaux achats !',
        },
        long_press: {
          gesture: 'long_press',
          badgeAr: 'جرد الغذاء مقابل المنزل',
          badgeFr: 'Bilan Alim. vs Ménage',
          messageAr: `التفصيل الدقيق: التغذية ${formatMAD(foodOnlySpent, lang)} · مستلزمات المنزل ${formatMAD(householdSpent, lang)} · متبقي س${currentWeekNum}: ${formatMAD(currentWeekRemaining, lang)}.`,
          messageFr: `Détail : Alimentation ${formatMAD(foodOnlySpent, lang)} · Ménage ${formatMAD(householdSpent, lang)} · Reste S${currentWeekNum} : ${formatMAD(currentWeekRemaining, lang)}.`,
        },
        swipe_right: {
          gesture: 'swipe_right',
          badgeAr: `رصيد الأسبوع ${currentWeekNum}`,
          badgeFr: `Semaine ${currentWeekNum}`,
          messageAr:
            currentWeekRemaining >= 0
              ? `ظرف الأسبوع ${currentWeekNum} يحتوي على ${formatMAD(currentWeekRemaining, lang)} من أصل ${formatMAD(currentWeekAlloc, lang)}.`
              : `الأسبوع ${currentWeekNum} استهلك كامل مخصصه وبدأ الترحيل من الأسبوع الموالي.`,
          messageFr:
            currentWeekRemaining >= 0
              ? `Semaine ${currentWeekNum} : ${formatMAD(currentWeekRemaining, lang)} disponibles sur ${formatMAD(currentWeekAlloc, lang)}.`
              : `Semaine ${currentWeekNum} épuisée — bascule automatique sur la semaine suivante.`,
        },
        swipe_left: {
          gesture: 'swipe_left',
          badgeAr: 'وتيرة مصروف البيت',
          badgeFr: 'Rythme du foyer',
          messageAr: `استهلكت ${consumedPct}% من مخصص التغذية والمنزل (${formatMAD(totalSpent, lang)} من ${formatMAD(totalBudget, lang)}).`,
          messageFr: `${consumedPct}% du budget alimentation & ménage consommé (${formatMAD(totalSpent, lang)}).`,
        },
        swipe_up: {
          gesture: 'swipe_up',
          badgeAr: 'توفير شياطة القُفّة',
          badgeFr: 'Épargne Qoffa',
          messageAr:
            currentWeekRemaining > 0
              ? `رائع! حافظ على شياطة الأسبوع (${formatMAD(currentWeekRemaining, lang)}) وحوّل فائضها للتوفير في نهايته!`
              : 'ممتاز: ابدأ الأسبوع القادم بوجبات منزلية اقتصادية لاسترجاع التوازن!',
          messageFr:
            currentWeekRemaining > 0
              ? `Bravo ! Préservez le surplus de ${formatMAD(currentWeekRemaining, lang)} pour l’épargne !`
              : 'Préparez des menus économiques maison dès la semaine prochaine !',
        },
        swipe_down: {
          gesture: 'swipe_down',
          badgeAr: 'وضع اقتصاد المطبخ',
          badgeFr: 'Mode Cuisine Éco',
          messageAr: 'تفعيل وضع المطبخ الاقتصادي: أوقف المشتريات العفوية والحلويات واقتصر على الأساسيات اليوم.',
          messageFr: 'Mode cuisine éco activé : stop aux extras sucrés et achats impulsifs aujourd’hui.',
        },
        rub: {
          gesture: 'rub',
          badgeAr: 'بركة الدار في التدبير',
          badgeFr: 'Sérénité du foyer',
          messageAr: 'تنظيم القُفّة ومواد التنظيف أسبوعاً بأسبوع يضمن بركة المائدة وراحة البيت أخي فهد.',
          messageFr: 'Organiser les courses semaine après semaine protège l’équilibre de toute la maison.',
        },
      };

      if (gesture === 'double_tap' || gesture === 'swipe_up') {
        playSuccessSound();
      } else if (gesture === 'long_press' || gesture.startsWith('swipe_')) {
        playSelectSound();
      } else {
        playTapSound();
      }

      setActiveGesture('idle');
      setAmbientBurst('none');
      setReaction(reactionMap[gesture]);
      window.requestAnimationFrame(() => {
        setActiveGesture(gesture);
      });

      if (gestureResetRef.current) window.clearTimeout(gestureResetRef.current);
      gestureResetRef.current = window.setTimeout(() => {
        setActiveGesture('idle');
      }, 1900);

      if (reactionClearRef.current) window.clearTimeout(reactionClearRef.current);
      reactionClearRef.current = window.setTimeout(() => {
        setReaction(null);
      }, 5800);
    },
    [
      allFoodAndHomeExpenses.length,
      consumedPct,
      currentWeekAlloc,
      currentWeekNum,
      currentWeekRemaining,
      foodOnlySpent,
      householdSpent,
      lang,
      remaining,
      safeDailyFood,
      totalBudget,
      totalSpent,
    ]
  );

  const updatePupilsFromEvent = (clientX: number, clientY: number) => {
    const el = orbRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = (clientX - cx) / Math.max(24, rect.width / 2);
    const dy = (clientY - cy) / Math.max(24, rect.height / 2);
    setPupilOffset({
      x: Math.max(-3.1, Math.min(3.1, dx * 3.1)),
      y: Math.max(-2.5, Math.min(2.5, dy * 2.5)),
    });
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
    setIsPressed(true);
    longPressTriggeredRef.current = false;
    pointerStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      lastX: e.clientX,
      lastY: e.clientY,
      time: Date.now(),
      maxDisp: 0,
      totalPathDist: 0,
    };
    updatePupilsFromEvent(e.clientX, e.clientY);

    if (longPressTimerRef.current) window.clearTimeout(longPressTimerRef.current);
    longPressTimerRef.current = window.setTimeout(() => {
      if (pointerStartRef.current && pointerStartRef.current.maxDisp < 14) {
        longPressTriggeredRef.current = true;
        triggerReaction('long_press');
      }
    }, 450);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    updatePupilsFromEvent(e.clientX, e.clientY);
    if (!isPressed || !pointerStartRef.current) return;

    const disp = Math.hypot(e.clientX - pointerStartRef.current.x, e.clientY - pointerStartRef.current.y);
    const seg = Math.hypot(e.clientX - pointerStartRef.current.lastX, e.clientY - pointerStartRef.current.lastY);
    pointerStartRef.current.lastX = e.clientX;
    pointerStartRef.current.lastY = e.clientY;
    pointerStartRef.current.maxDisp = Math.max(pointerStartRef.current.maxDisp, disp);
    pointerStartRef.current.totalPathDist += seg;

    if (disp > 14 && longPressTimerRef.current) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {}
    setIsPressed(false);
    if (longPressTimerRef.current) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }

    const start = pointerStartRef.current;
    pointerStartRef.current = null;
    if (!start || longPressTriggeredRef.current) return;

    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    const straightDist = Math.hypot(dx, dy);
    const elapsed = Date.now() - start.time;
    const absX = Math.abs(dx);
    const absY = Math.abs(dy);

    if (start.totalPathDist >= 26 && start.totalPathDist > straightDist * 1.75) {
      triggerReaction('rub');
      return;
    }

    if (Math.max(absX, absY) >= 24 && elapsed < 520) {
      if (absX >= absY) {
        triggerReaction(dx > 0 ? 'swipe_right' : 'swipe_left');
      } else {
        triggerReaction(dy < 0 ? 'swipe_up' : 'swipe_down');
      }
      return;
    }

    if (start.maxDisp >= 18) {
      triggerReaction('rub');
      return;
    }

    const now = Date.now();
    if (now - lastTapTimeRef.current < 260) {
      if (singleTapTimerRef.current) {
        window.clearTimeout(singleTapTimerRef.current);
        singleTapTimerRef.current = null;
      }
      lastTapTimeRef.current = 0;
      triggerReaction('double_tap');
    } else {
      lastTapTimeRef.current = now;
      singleTapTimerRef.current = window.setTimeout(() => {
        triggerReaction('tap');
      }, 265);
    }
  };

  const handlePointerLeave = () => {
    if (isPressed) return;
    setPupilOffset({ x: 0, y: 0 });
  };

  const handlePointerCancel = () => {
    setIsPressed(false);
    pointerStartRef.current = null;
    if (longPressTimerRef.current) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    setPupilOffset({ x: 0, y: 0 });
  };

  const activeMessage = reaction
    ? isAr
      ? reaction.messageAr
      : reaction.messageFr
    : isAr
    ? config.subtitleAr
    : config.subtitleFr;

  const handleToggleSpeak = (e: React.MouseEvent) => {
    e.stopPropagation();
    playTapSound();
    if (isSpeaking) {
      stopSpeaking();
      setIsSpeaking(false);
      return;
    }
    const textToRead = isAr
      ? `أمين القفة والمنزل: ${activeMessage} إجمالي التغذية ${Math.round(foodOnlySpent)} درهم ومستلزمات المنزل ${Math.round(householdSpent)} درهم.`
      : `Assistant Alimentation & Ménage : ${activeMessage}`;
    setIsSpeaking(true);
    speakText(textToRead, lang, () => setIsSpeaking(false), true);
  };

  const StatusIcon = config.Icon;
  const ringRadius = 54;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - clampedRemainingPct / 100);

  const moodMotionClass =
    activeGesture === 'idle'
      ? mood === 'abundant'
        ? 'avatar-mood-champion'
        : mood === 'steady'
        ? 'avatar-mood-balanced'
        : mood === 'tight'
        ? 'avatar-mood-cautious'
        : 'avatar-mood-alert'
      : '';

  const burstOrGestureClass =
    activeGesture === 'tap' || activeGesture === 'swipe_left' || activeGesture === 'swipe_right'
      ? 'avatar-gesture-nod'
      : activeGesture === 'double_tap' || activeGesture === 'swipe_up'
      ? 'avatar-gesture-celebrate'
      : activeGesture === 'swipe_down'
      ? 'avatar-gesture-crouch'
      : activeGesture === 'rub'
      ? 'avatar-gesture-rub'
      : ambientBurst === 'nod'
      ? 'avatar-gesture-nod'
      : ambientBurst === 'celebrate'
      ? 'avatar-gesture-celebrate'
      : ambientBurst === 'crouch'
      ? 'avatar-gesture-crouch'
      : ambientBurst === 'alert_shake'
      ? 'avatar-mood-alert-shake'
      : '';

  const ambientHeadTiltDeg =
    activeGesture === 'swipe_left'
      ? -8
      : activeGesture === 'swipe_right'
      ? 8
      : activeGesture === 'rub'
      ? 4
      : activeGesture !== 'idle'
      ? 0
      : mood === 'tight' && ambientPose === 1
      ? -6
      : mood === 'tight' && ambientPose === 2
      ? 4
      : mood === 'abundant' && ambientPose === 1
      ? -3
      : mood === 'steady' && ambientPose === 2
      ? 3.5
      : 0;

  const isPointerTracking = Math.abs(pupilOffset.x) > 0.1 || Math.abs(pupilOffset.y) > 0.1;
  const ambientEyeShiftX =
    isPointerTracking || activeGesture !== 'idle'
      ? pupilOffset.x
      : mood === 'tight' && ambientPose === 0
      ? 2.2
      : mood === 'tight' && ambientPose === 1
      ? -2.2
      : mood === 'steady' && ambientPose === 1
      ? 1.9
      : mood === 'exceeded' && ambientPose === 3
      ? -2.0
      : mood === 'abundant' && ambientPose === 3
      ? 1.8
      : 0;

  const ambientEyeShiftY =
    isPointerTracking || activeGesture !== 'idle'
      ? pupilOffset.y
      : mood === 'tight' && ambientPose === 2
      ? -1.2
      : mood === 'abundant' && ambientPose === 3
      ? 1.1
      : 0;

  const showBasketCheer =
    activeGesture === 'double_tap' ||
    activeGesture === 'swipe_up' ||
    (activeGesture === 'idle' && mood === 'abundant' && ambientPose === 1);

  const showThinkingHand =
    activeGesture === 'idle' && mood === 'tight' && (ambientPose === 1 || ambientPose === 2);

  const showGuardShield =
    activeGesture === 'swipe_down' ||
    (activeGesture === 'idle' && mood === 'exceeded' && (ambientPose === 0 || ambientPose === 2));

  const renderCharacterOrb = (sizeClasses: string, isLarge: boolean) => (
    <div
      ref={orbRef}
      role="button"
      tabIndex={0}
      aria-label={
        isAr
          ? 'أفاتار مصاريف التغذية والمنزل التفاعلي — المس، انقر مرتين، اضغط مطولاً أو اسحب'
          : 'Avatar Alimentation & Ménage interactif — toucher, double-taper, appui long ou glisser'
      }
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
      onPointerLeave={handlePointerLeave}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          triggerReaction('tap');
        }
      }}
      className={`relative ${sizeClasses} flex items-center justify-center shrink-0 touch-none select-none cursor-grab active:cursor-grabbing rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 transition-transform duration-150 ${
        isPressed ? 'scale-95' : 'hover:scale-[1.03]'
      }`}
    >
      {/* Outer Orbital Food & Household Health Ring */}
      <svg viewBox="0 0 120 120" className="w-full h-full -rotate-90 pointer-events-none" aria-hidden="true">
        <circle cx="60" cy="60" r={ringRadius} fill="none" stroke={config.trackStroke} strokeWidth="4.5" />
        <circle
          cx="60"
          cy="60"
          r={ringRadius}
          fill="none"
          stroke={activeGesture === 'long_press' ? '#0EA5E9' : config.ringStroke}
          strokeWidth={activeGesture === 'long_press' ? '5.5' : '4.5'}
          strokeLinecap="round"
          strokeDasharray={ringCircumference}
          strokeDashoffset={ringOffset}
          className="transition-all duration-500"
        />
      </svg>

      {/* Inner Chef Qoffa & Home Caretaker SVG Character */}
      <div
        className={`absolute ${isLarge ? 'inset-2.5' : 'inset-2'} rounded-full bg-[#FAF8F4] dark:bg-[#0B121D] border border-emerald-200/80 dark:border-slate-700 overflow-hidden flex items-center justify-center shadow-inner ${moodMotionClass}`}
      >
        <div className={`w-full h-full ${burstOrGestureClass}`}>
          <svg viewBox="0 0 120 120" className="w-full h-full pointer-events-none" xmlns="http://www.w3.org/2000/svg">
            {/* Warm Kitchen & Pantry Backdrop Aura */}
            <circle
              cx="60"
              cy="60"
              r="55"
              fill={activeGesture === 'long_press' ? '#0EA5E9' : config.accent}
              opacity={activeGesture !== 'idle' ? '0.2' : '0.12'}
            />

            {/* Fresh Produce & Home Sparkles on Abundant / Celebrate */}
            {(showBasketCheer ||
              (activeGesture === 'idle' && mood === 'abundant' && ambientPose === 2)) && (
              <g>
                {/* Floating Citrus / Apple */}
                <circle cx="23" cy="36" r="5" fill="#F97316" />
                <path d="M23 30 Q26 26 29 29" stroke="#16A34A" strokeWidth="2" fill="none" strokeLinecap="round" />
                {/* Fresh Leaf Sparkle */}
                <polygon points="96,24 98,29 103,30 98,32 96,37 94,32 89,30 94,29" fill="#10B981" />
                <circle cx="92" cy="48" r="2.2" fill="#FBBF24" />
              </g>
            )}

            {/* Woven Qoffa Basket Emblem (Bottom Right) */}
            {mood !== 'exceeded' && activeGesture !== 'swipe_down' && (
              <g className={mood === 'abundant' ? 'avatar-mood-coin' : ''}>
                <path d="M84 90 L102 90 L99 102 C99 104 87 104 87 102 Z" fill="#D97706" />
                <path d="M87 90 C88 83 98 83 99 90" fill="none" stroke="#92400E" strokeWidth="2" strokeLinecap="round" />
                <line x1="86" y1="95" x2="100" y2="95" stroke="#FEF3C7" strokeWidth="1.2" opacity="0.7" />
                <circle cx="90" cy="87.5" r="2.5" fill="#10B981" />
                <circle cx="95.5" cy="87.5" r="2.5" fill="#EF4444" />
              </g>
            )}

            {/* Home Protection Shield on Exceeded / Swipe Down */}
            {(showGuardShield || mood === 'exceeded') && (
              <g className="avatar-mood-shield">
                <path d="M20 66 L29 70 V77 C29 83 20 87 20 87 C20 87 11 83 11 77 V70 Z" fill="#E11D48" />
                <line x1="20" y1="72" x2="20" y2="78" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" />
              </g>
            )}

            {/* Cautious Alert Triangle */}
            {mood === 'tight' && ambientPose === 2 && activeGesture === 'idle' && (
              <g opacity="0.92">
                <polygon points="94,58 102,73 86,73" fill="#F59E0B" />
                <line x1="94" y1="63" x2="94" y2="67.5" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" />
                <circle cx="94" cy="70.3" r="1" fill="#FFFFFF" />
              </g>
            )}

            {/* Crisp Shirt + Kitchen/Home Apron */}
            <path d="M28 118 C28 92, 42 82, 60 82 C78 82, 92 92, 92 118 Z" fill="#F8FAFC" />
            {/* Apron Bib & Straps */}
            <path d="M41 85 L43 118 L77 118 L79 85 Q60 90 41 85 Z" fill={config.apron} />
            <line x1="45" y1="84" x2="46" y2="93" stroke={config.apronPocket} strokeWidth="2.5" strokeLinecap="round" />
            <line x1="75" y1="84" x2="74" y2="93" stroke={config.apronPocket} strokeWidth="2.5" strokeLinecap="round" />
            {/* Apron Pocket + Wooden Spoon Handle */}
            <path d="M51 101 H69 V111 C69 113 51 113 51 111 Z" fill={config.apronPocket} />
            <rect x="62" y="93" width="3" height="10" rx="1.5" fill="#FDE68A" transform="rotate(14 63 98)" />
            <ellipse cx="64.5" cy="92.5" rx="2.6" ry="3.2" fill="#F59E0B" transform="rotate(14 64.5 92.5)" />

            {/* Neck */}
            <rect x="54" y="74" width="12" height="11" rx="4" fill="#F5CAA0" />

            {/* Expressive Hands */}
            {showBasketCheer && (
              <g>
                <circle cx="31" cy="89" r="5.6" fill="#FDE0BE" />
                <path d="M31 82 L31 75" stroke="#FDE0BE" strokeWidth="4" strokeLinecap="round" />
              </g>
            )}
            {showThinkingHand && (
              <g>
                <path d="M84 102 C82 92, 76 83, 71 78" stroke="#F5CAA0" strokeWidth="4.2" strokeLinecap="round" fill="none" />
                <circle cx="70" cy="76" r="4" fill="#FDE0BE" />
              </g>
            )}

            {/* Animated Head Group */}
            <g
              style={{
                transform: `rotate(${ambientHeadTiltDeg}deg)`,
                transformOrigin: '60px 62px',
                transition: 'transform 380ms cubic-bezier(0.16, 1, 0.3, 1)',
              }}
            >
              {/* Head */}
              <circle cx="60" cy="57" r="22.5" fill="#FDE0BE" />
              <circle cx="37.5" cy="58" r="3.2" fill="#F5CAA0" />
              <circle cx="82.5" cy="58" r="3.2" fill="#F5CAA0" />

              {/* Warm Dark Hair */}
              <path
                d="M38 52 C38 36, 48 31, 60 31 C72 31, 82 36, 82 52 C79 43, 72 38, 60 38 C48 38, 41 43, 38 52 Z"
                fill="#1E293B"
              />

              {/* Chef / Home Keeper Toque Hat */}
              <g>
                <path
                  d="M41 35 C37 26, 44 17, 52 19 C55 13, 65 13, 68 19 C76 17, 83 26, 79 35 Z"
                  fill="#FFFFFF"
                  stroke="#CBD5E1"
                  strokeWidth="1.2"
                />
                <rect x="42" y="32" width="36" height="6.5" rx="2.5" fill={config.hatBand} />
                <line x1="53" y1="22" x2="53" y2="30" stroke="#E2E8F0" strokeWidth="1.2" strokeLinecap="round" />
                <line x1="60" y1="20" x2="60" y2="30" stroke="#E2E8F0" strokeWidth="1.2" strokeLinecap="round" />
                <line x1="67" y1="22" x2="67" y2="30" stroke="#E2E8F0" strokeWidth="1.2" strokeLinecap="round" />
              </g>

              {/* Cheerful Home Mustache / Warm Smile Contour */}
              <path
                d="M44 63 Q60 79 76 63 Q72 74 60 76 Q48 74 44 63 Z"
                fill="#1E293B"
                opacity="0.11"
              />

              {/* Glasses when Steady or Long Press */}
              {(mood === 'steady' || activeGesture === 'long_press') && (
                <g stroke={activeGesture === 'long_press' ? '#0284C7' : '#0F766E'} strokeWidth="1.8" fill="none">
                  <circle cx="50.5" cy="53" r="6.4" fill="#FFFFFF" fillOpacity="0.2" />
                  <circle cx="69.5" cy="53" r="6.4" fill="#FFFFFF" fillOpacity="0.2" />
                  <line x1="56.9" y1="53" x2="63.1" y2="53" />
                </g>
              )}

              {/* Dynamic Touch-Reactive Eyes & Mouth */}
              {activeGesture === 'tap' || (activeGesture === 'idle' && mood === 'abundant' && ambientPose === 2) ? (
                <g>
                  <path d="M46 53 Q51 48 55 53" stroke="#0F172A" strokeWidth="2.4" fill="none" strokeLinecap="round" />
                  <circle cx={69.5 + ambientEyeShiftX} cy={53 + ambientEyeShiftY} r="2.8" fill="#0F172A" />
                  <circle cx={70.5 + ambientEyeShiftX} cy={51.8 + ambientEyeShiftY} r="1" fill="#FFFFFF" />
                  <path d="M51 64 Q60 72 69 64" stroke="#0F172A" strokeWidth="2.4" fill="none" strokeLinecap="round" />
                </g>
              ) : activeGesture === 'rub' ||
                activeGesture === 'double_tap' ||
                activeGesture === 'swipe_up' ||
                (activeGesture === 'idle' && mood === 'abundant' && ambientPose === 1) ? (
                <g>
                  <path d="M47 53 Q51 47 55 53" stroke="#0F172A" strokeWidth="2.5" fill="none" strokeLinecap="round" />
                  <path d="M65 53 Q69 47 73 53" stroke="#0F172A" strokeWidth="2.5" fill="none" strokeLinecap="round" />
                  <path d="M50 63 Q60 74 70 63" stroke="#0F172A" strokeWidth="2.4" fill="#FFFFFF" strokeLinecap="round" />
                  <circle cx="43.5" cy="60" r="3.3" fill="#FB7185" opacity="0.38" />
                  <circle cx="76.5" cy="60" r="3.3" fill="#FB7185" opacity="0.38" />
                </g>
              ) : activeGesture === 'long_press' || (activeGesture === 'idle' && mood === 'tight' && ambientPose === 2) ? (
                <g>
                  <ellipse cx={50.5 + ambientEyeShiftX} cy={53 + ambientEyeShiftY} rx="2.7" ry="3.1" fill="#0F172A" />
                  <ellipse cx={69.5 + ambientEyeShiftX} cy={53 + ambientEyeShiftY} rx="2.7" ry="3.1" fill="#0F172A" />
                  <path d="M46 47 Q51 45 55 47" stroke="#0F172A" strokeWidth="2" fill="none" strokeLinecap="round" />
                  <path d="M65 47 Q70 44 75 47" stroke="#0F172A" strokeWidth="2" fill="none" strokeLinecap="round" />
                  <ellipse cx="60" cy="66" rx="3.2" ry="2.1" fill="#0F172A" opacity="0.85" />
                </g>
              ) : activeGesture === 'swipe_down' || mood === 'exceeded' ? (
                <g>
                  <g className="avatar-eye-blink">
                    <circle cx={51 + ambientEyeShiftX} cy={55 + ambientEyeShiftY} r="2.8" fill="#0F172A" />
                    <circle cx={69 + ambientEyeShiftX} cy={55 + ambientEyeShiftY} r="2.8" fill="#0F172A" />
                  </g>
                  <path d="M46 48 L56 51" stroke="#0F172A" strokeWidth="2.3" strokeLinecap="round" />
                  <path d="M74 48 L64 51" stroke="#0F172A" strokeWidth="2.3" strokeLinecap="round" />
                  {ambientPose === 1 && activeGesture === 'idle' ? (
                    <ellipse cx="60" cy="67" rx="3.4" ry="2.4" fill="#0F172A" />
                  ) : (
                    <path d="M52 68 Q60 64 68 68" stroke="#0F172A" strokeWidth="2.3" fill="none" strokeLinecap="round" />
                  )}
                </g>
              ) : (
                <g>
                  <g className="avatar-eye-blink">
                    <circle cx={50.5 + ambientEyeShiftX} cy={53 + ambientEyeShiftY} r="2.8" fill="#0F172A" />
                    <circle cx={69.5 + ambientEyeShiftX} cy={53 + ambientEyeShiftY} r="2.8" fill="#0F172A" />
                    <circle cx={51.5 + ambientEyeShiftX} cy={51.9 + ambientEyeShiftY} r="1" fill="#FFFFFF" />
                    <circle cx={70.5 + ambientEyeShiftX} cy={51.9 + ambientEyeShiftY} r="1" fill="#FFFFFF" />
                  </g>
                  {isSpeaking ? (
                    <ellipse cx="60" cy="65.5" rx="4.5" ry="3.2" fill="#4C1D24" className="avatar-mouth-speak" />
                  ) : mood === 'abundant' ? (
                    <path d="M50 63 Q60 72 70 63" stroke="#0F172A" strokeWidth="2.4" fill="#FFFFFF" strokeLinecap="round" />
                  ) : mood === 'tight' ? (
                    <>
                      <path d="M45 47 Q51 46 55 48" stroke="#0F172A" strokeWidth="1.8" fill="none" strokeLinecap="round" />
                      <path d="M65 48 Q70 45 75 46" stroke="#0F172A" strokeWidth="1.8" fill="none" strokeLinecap="round" />
                      <path d="M52 67 Q59 65 67 68" stroke="#0F172A" strokeWidth="2.2" fill="none" strokeLinecap="round" />
                    </>
                  ) : (
                    <path d="M52 65 Q60 70 68 65" stroke="#0F172A" strokeWidth="2.3" fill="none" strokeLinecap="round" />
                  )}
                </g>
              )}
            </g>
          </svg>
        </div>
      </div>

      {/* Corner Food & Home Badge */}
      <span
        className={`absolute -bottom-0.5 -end-0.5 ${
          isLarge ? 'w-8 h-8' : 'w-7 h-7'
        } rounded-full border-2 border-white dark:border-[#111827] flex items-center justify-center shadow-sm pointer-events-none`}
        style={{ backgroundColor: config.ringStroke }}
        aria-hidden="true"
      >
        <StatusIcon className={`${isLarge ? 'w-4 h-4' : 'w-3.5 h-3.5'} text-white`} />
      </span>
    </div>
  );

  if (compact) {
    return (
      <div className={`relative rounded-2xl p-3.5 border space-y-2.5 overflow-hidden ${config.surface}`}>
        <div className="flex items-center gap-3.5">
          {renderCharacterOrb('w-20 h-20', false)}
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className={`text-xs font-extrabold truncate ${config.labelColor}`}>
                {reaction
                  ? isAr
                    ? reaction.badgeAr
                    : reaction.badgeFr
                  : isAr
                  ? 'أمين التغذية والمنزل'
                  : 'Chef Alimentation & Ménage'}
              </span>
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="text-[11px] font-mono tabular-nums font-bold text-slate-600 dark:text-slate-300">
                  {Math.round(clampedRemainingPct)}%
                </span>
                <button
                  type="button"
                  onClick={handleToggleSpeak}
                  title={isAr ? 'استماع لقراءة التغذية والمنزل' : 'Écouter le résumé'}
                  aria-label={isAr ? 'استماع لقراءة التغذية والمنزل' : 'Écouter le résumé'}
                  className="w-7 h-7 rounded-lg bg-slate-100 hover:bg-emerald-50 dark:bg-slate-800 dark:hover:bg-emerald-950/60 text-slate-600 dark:text-slate-300 hover:text-emerald-700 dark:hover:text-emerald-400 flex items-center justify-center transition-colors cursor-pointer"
                >
                  {isSpeaking ? <Square className="w-3 h-3" /> : <Volume2 className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>

            <p className="text-[11px] text-slate-700 dark:text-slate-200 leading-snug" aria-live="polite">
              {activeMessage}
            </p>

            {/* Sleek Food vs Household Dual-Segment Capsule Bar */}
            {(() => {
              const foodPct = Math.min(100, (foodOnlySpent / totalBudget) * 100);
              const homePct = Math.min(Math.max(0, 100 - foodPct), (householdSpent / totalBudget) * 100);
              return (
                <div className="relative w-full h-2 rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden flex">
                  {foodPct > 0 && (
                    <div
                      className="h-full bg-emerald-600 dark:bg-emerald-500 border-e border-white/50 dark:border-slate-900/50 transition-all duration-500"
                      style={{ width: `${Math.max(2, foodPct)}%` }}
                    />
                  )}
                  {homePct > 0 && (
                    <div
                      className="h-full bg-amber-500 dark:bg-amber-400 transition-all duration-500"
                      style={{ width: `${Math.max(2, homePct)}%` }}
                    />
                  )}
                </div>
              );
            })()}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-[10.5px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5 flex-wrap">
                <span className="inline-flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" aria-hidden="true" />
                  {isAr ? 'تغذية' : 'Alim.'}: <strong className="text-slate-800 dark:text-slate-200">{formatMAD(foodOnlySpent, lang)}</strong>
                </span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500" aria-hidden="true" />
                  {isAr ? 'منزل' : 'Ménage'}: <strong className="text-slate-800 dark:text-slate-200">{formatMAD(householdSpent, lang)}</strong>
                </span>
              </span>
              <div className="flex items-center gap-2 shrink-0">
                {onOpenSpotlight && (
                  <button
                    type="button"
                    onClick={() => {
                      playTapSound();
                      onOpenSpotlight();
                    }}
                    title={isAr ? 'تكبير ملء الشاشة' : 'Plein écran'}
                    aria-label={isAr ? 'تكبير ملء الشاشة' : 'Plein écran'}
                    className="tactile-touch px-2 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Maximize2 className="w-3 h-3" />
                    <span>{isAr ? 'ملء الشاشة' : 'Focus'}</span>
                  </button>
                )}
                {onOpenWeeklyFood && (
                  <button
                    type="button"
                    onClick={() => {
                      playTapSound();
                      onOpenWeeklyFood();
                    }}
                    className="tactile-touch font-sans font-bold text-emerald-700 dark:text-emerald-400 hover:underline inline-flex items-center gap-0.5 cursor-pointer whitespace-nowrap"
                  >
                    <span>{isAr ? 'أظرفة التغذية' : 'Enveloppes'}</span>
                    <ArrowUpRight className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`relative rounded-3xl p-4 sm:p-5 border overflow-hidden ${config.surface}`}
    >
      <div className="flex flex-col md:flex-row md:items-center gap-4 sm:gap-5">
        {/* Left / Start: Interactive Expressive Food & Home Character */}
        <div className="flex items-center gap-4 shrink-0">
          {renderCharacterOrb('w-24 h-24 sm:w-28 sm:h-28', true)}
          <div className="md:hidden min-w-0 flex-1 space-y-1">
            <div className="flex items-center gap-1.5 text-[11px] font-extrabold" style={{ color: config.ringStroke }}>
              <StatusIcon className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">
                {reaction
                  ? isAr
                    ? reaction.badgeAr
                    : reaction.badgeFr
                  : isAr
                  ? config.badgeAr
                  : config.badgeFr}
              </span>
            </div>
            <h3 className={`text-sm font-black ${config.labelColor}`}>
              {isAr ? config.titleAr : config.titleFr}
            </h3>
          </div>
        </div>

        {/* Center: Live Food & Household Reaction + Dedicated Metrics */}
        <div className="flex-1 min-w-0 space-y-3">
          <div className="hidden md:flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[11px] font-extrabold" style={{ color: config.ringStroke }}>
                <StatusIcon className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {reaction
                    ? isAr
                      ? reaction.badgeAr
                      : reaction.badgeFr
                    : isAr
                    ? config.badgeAr
                    : config.badgeFr}
                </span>
                <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
                <span className="text-slate-500 dark:text-slate-400 font-medium">
                  {isAr ? 'مخصص للتغذية والمنزل فقط' : 'Dédié Alimentation & Ménage'}
                </span>
              </div>
              <h3 className={`text-sm sm:text-base font-black mt-0.5 ${config.labelColor}`}>
                {isAr ? config.titleAr : config.titleFr}
              </h3>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {onOpenSpotlight && (
                <button
                  type="button"
                  onClick={() => {
                    playTapSound();
                    onOpenSpotlight();
                  }}
                  className="tactile-touch min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                  <span>{isAr ? 'ملء الشاشة' : 'Focus'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleToggleSpeak}
                className="tactile-touch min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-emerald-50 dark:bg-slate-800 dark:hover:bg-emerald-950/60 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                {isSpeaking ? (
                  <>
                    <Square className="w-3.5 h-3.5 text-rose-500" />
                    <span>{isAr ? 'إيقاف الصوت' : 'Arrêter'}</span>
                  </>
                ) : (
                  <>
                    <Volume2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span>{isAr ? 'قراءة صوتية' : 'Écouter'}</span>
                  </>
                )}
              </button>
              {onQuickLogFood && (
                <button
                  type="button"
                  onClick={() => {
                    playTapSound();
                    onQuickLogFood();
                  }}
                  className="tactile-touch min-h-[38px] px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{isAr ? 'تسجيل تغذية/منزل' : 'Ajouter'}</span>
                </button>
              )}
            </div>
          </div>

          <p className="text-xs sm:text-[13px] text-slate-700 dark:text-slate-200 leading-relaxed" aria-live="polite">
            {activeMessage}
          </p>

          {/* Segmented Capsule Bar: Food vs Household vs Remaining */}
          {(() => {
            const foodPct = Math.min(100, (foodOnlySpent / totalBudget) * 100);
            const homePct = Math.min(Math.max(0, 100 - foodPct), (householdSpent / totalBudget) * 100);
            return (
              <div className="space-y-1.5">
                <div className="relative w-full h-3 rounded-full bg-slate-200/85 dark:bg-slate-800 overflow-hidden flex">
                  {foodPct > 0 && (
                    <div
                      className="h-full bg-emerald-600 dark:bg-emerald-500 border-e border-white/60 dark:border-slate-900/60 transition-all duration-500"
                      style={{ width: `${Math.max(2, foodPct)}%` }}
                      title={`${isAr ? 'مصاريف التغذية' : 'Alimentation'}: ${formatMAD(foodOnlySpent, lang)}`}
                    />
                  )}
                  {homePct > 0 && (
                    <div
                      className="h-full bg-amber-500 dark:bg-amber-400 transition-all duration-500"
                      style={{ width: `${Math.max(2, homePct)}%` }}
                      title={`${isAr ? 'مستلزمات المنزل' : 'Ménage & Maison'}: ${formatMAD(householdSpent, lang)}`}
                    />
                  )}
                  <span className="absolute inset-y-0 start-1/2 w-px bg-slate-400/35 pointer-events-none" aria-hidden="true" />
                  <span className="absolute inset-y-0 start-[80%] w-px bg-amber-600/40 pointer-events-none" aria-hidden="true" />
                </div>
              </div>
            );
          })()}

          {/* Food & Household Dedicated Strip (Zero-pill clean tabular numerals) */}
          <div className="grid grid-cols-3 gap-2 pt-2.5 border-t border-slate-100 dark:border-slate-800 text-xs">
            <div className="min-w-0">
              <span className="text-[10.5px] text-slate-500 dark:text-slate-400 inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-emerald-600 shrink-0" aria-hidden="true" />
                <Utensils className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span className="truncate">{isAr ? 'مصاريف التغذية' : 'Alimentation'}</span>
              </span>
              <strong className="block font-mono tabular-nums text-xs sm:text-sm font-black text-slate-900 dark:text-white truncate">
                {formatMAD(foodOnlySpent, lang)}
              </strong>
            </div>

            <div className="min-w-0">
              <span className="text-[10.5px] text-slate-500 dark:text-slate-400 inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" aria-hidden="true" />
                <Home className="w-3 h-3 text-amber-600 dark:text-amber-400 shrink-0" />
                <span className="truncate">{isAr ? 'مستلزمات المنزل' : 'Ménage & Maison'}</span>
              </span>
              <strong className="block font-mono tabular-nums text-xs sm:text-sm font-black text-slate-900 dark:text-white truncate">
                {formatMAD(householdSpent, lang)}
              </strong>
            </div>

            <div className="min-w-0 text-end">
              <span className="text-[10.5px] text-slate-500 dark:text-slate-400 block truncate">
                {isAr ? `متبقي س${currentWeekNum} (${Math.round(clampedRemainingPct)}%)` : `Reste S${currentWeekNum}`}
              </span>
              <strong
                className={`block font-mono tabular-nums text-xs sm:text-sm font-black truncate ${
                  currentWeekRemaining < 0 ? 'text-rose-600 dark:text-rose-400' : config.labelColor
                }`}
              >
                {formatMAD(currentWeekRemaining, lang)}
              </strong>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-slate-400 dark:text-slate-500">
            <span className="truncate">
              {isAr
                ? 'تفاعل باللمس: لمسة · نقرتان · ضغطة مطولة · سحب'
                : 'Gestes : tap · double-tap · appui long · glisser'}
            </span>
            <div className="md:hidden flex items-center gap-2 shrink-0">
              {onQuickLogFood && (
                <button
                  type="button"
                  onClick={() => {
                    playTapSound();
                    onQuickLogFood();
                  }}
                  className="tactile-touch min-h-[34px] px-2.5 py-1 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Sparkles className="w-3 h-3" />
                  <span>{isAr ? 'تسجيل مصروف' : 'Ajouter'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleToggleSpeak}
                className="tactile-touch min-h-[34px] px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-slate-800 inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-bold text-[11px] cursor-pointer"
              >
                {isSpeaking ? <Square className="w-3 h-3" /> : <Volume2 className="w-3.5 h-3.5" />}
                <span>{isSpeaking ? (isAr ? 'إيقاف' : 'Stop') : isAr ? 'استماع' : 'Écouter'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
