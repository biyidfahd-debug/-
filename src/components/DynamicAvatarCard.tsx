import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  TrendingUp,
  Scale,
  AlertTriangle,
  ShieldAlert,
  MessageSquareText,
  Sparkles,
  Maximize2,
} from 'lucide-react';
import { Language } from '../i18n/translations';
import { formatMAD } from '../utils/budgetUtils';
import {
  playTapSound,
  playSelectSound,
  playSuccessSound,
  playGuidanceCueSound,
} from '../services/audioService';

export type AvatarTouchGesture =
  | 'idle'
  | 'tap'
  | 'double_tap'
  | 'long_press'
  | 'swipe_left'
  | 'swipe_right'
  | 'swipe_up'
  | 'swipe_down'
  | 'rub';

interface DynamicAvatarCardProps {
  salary: number;
  remainingCash: number;
  daysLeftInMonth?: number;
  lang: Language;
  compact?: boolean;
  onTalkToAdvisor?: () => void;
  onOpenSpotlight?: () => void;
}

interface GestureReaction {
  gesture: AvatarTouchGesture;
  badgeAr: string;
  badgeFr: string;
  messageAr: string;
  messageFr: string;
}

export const DynamicAvatarCard: React.FC<DynamicAvatarCardProps> = ({
  salary,
  remainingCash,
  daysLeftInMonth,
  lang,
  compact = false,
  onTalkToAdvisor,
  onOpenSpotlight,
}) => {
  const safeSalary = Number.isFinite(salary) && salary > 0 ? salary : 1;
  const safeRemainingCash = Number.isFinite(remainingCash) ? remainingCash : 0;
  const ratio = (safeRemainingCash / safeSalary) * 100;
  const clampedRatio = Number.isFinite(ratio) ? Math.max(0, Math.min(100, ratio)) : 0;

  const dailySafeBudget =
    typeof daysLeftInMonth === 'number' && Number.isFinite(daysLeftInMonth)
      ? Math.max(0, safeRemainingCash) / Math.max(1, daysLeftInMonth + 1)
      : null;

  type Mood = 'champion' | 'balanced' | 'cautious' | 'alert';
  let mood: Mood = 'champion';
  if (remainingCash <= 0 || ratio < 8) {
    mood = 'alert';
  } else if (ratio < 22) {
    mood = 'cautious';
  } else if (ratio < 45) {
    mood = 'balanced';
  } else {
    mood = 'champion';
  }

  const config = {
    champion: {
      titleAr: 'وفرة مالية ممتازة',
      titleFr: 'Situation prospère',
      badgeAr: 'فائض محمي',
      badgeFr: 'Surplus fort',
      subtitleAr: 'السيولة مريحة جداً ومسار الادخار آمن',
      subtitleFr: 'Trésorerie confortable & épargne protégée',
      surface: 'bg-white dark:bg-[#111827] border-emerald-200 dark:border-emerald-900/50',
      labelColor: 'text-emerald-700 dark:text-emerald-400',
      ringStroke: '#059669',
      trackStroke: 'rgba(5, 150, 105, 0.16)',
      accent: '#059669',
      suit: '#0B2F3A',
      tie: '#10B981',
      Icon: TrendingUp,
    },
    balanced: {
      titleAr: 'توازن مالي منضبط',
      titleFr: 'Équilibre maîtrisé',
      badgeAr: 'مسار سليم',
      badgeFr: 'Équilibré',
      subtitleAr: 'الميزانية متوازنة بين المصاريف والأظرفة',
      subtitleFr: 'Dépenses alignées avec les enveloppes',
      surface: 'bg-white dark:bg-[#111827] border-teal-200 dark:border-teal-900/50',
      labelColor: 'text-teal-700 dark:text-teal-400',
      ringStroke: '#0D9488',
      trackStroke: 'rgba(13, 148, 136, 0.16)',
      accent: '#0D9488',
      suit: '#163442',
      tie: '#14B8A6',
      Icon: Scale,
    },
    cautious: {
      titleAr: 'منطقة اليقظة والترشيد',
      titleFr: 'Zone de vigilance',
      badgeAr: 'تريّث في الصرف',
      badgeFr: 'Prudence',
      subtitleAr: `المتبقي ${formatMAD(remainingCash, lang)} — قلّل الكماليات`,
      subtitleFr: `${formatMAD(remainingCash, lang)} restants — freinez les extras`,
      surface: 'bg-white dark:bg-[#111827] border-amber-200 dark:border-amber-900/50',
      labelColor: 'text-amber-700 dark:text-amber-400',
      ringStroke: '#D97706',
      trackStroke: 'rgba(217, 119, 6, 0.16)',
      accent: '#D97706',
      suit: '#452A0F',
      tie: '#F59E0B',
      Icon: AlertTriangle,
    },
    alert: {
      titleAr: 'حالة طوارئ وحماية الرصيد',
      titleFr: 'Alerte protection solde',
      badgeAr: 'حماية عاجلة',
      badgeFr: 'Mode protection',
      subtitleAr: 'السيولة حرجة — اقتصر على الأساسيات فقط',
      subtitleFr: 'Solde critique — strict minimum requis',
      surface: 'bg-white dark:bg-[#111827] border-rose-200 dark:border-rose-900/50',
      labelColor: 'text-rose-700 dark:text-rose-400',
      ringStroke: '#E11D48',
      trackStroke: 'rgba(225, 29, 72, 0.16)',
      accent: '#E11D48',
      suit: '#3F1120',
      tie: '#F43F5E',
      Icon: ShieldAlert,
    },
  }[mood];

  // Interactive Gesture State
  const [activeGesture, setActiveGesture] = useState<AvatarTouchGesture>('idle');
  const [reaction, setReaction] = useState<GestureReaction | null>(null);
  const [isPressed, setIsPressed] = useState(false);
  const [pupilOffset, setPupilOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  // Autonomous Varied Ambient Animation State (changes every few seconds based on financial mood)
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
    };
  }, []);

  // Clear stale gesture reaction when underlying financial numbers update
  useEffect(() => {
    setReaction(null);
  }, [remainingCash, salary]);

  // Periodic varied expressive movement synced to current financial mood
  useEffect(() => {
    if (isPressed || activeGesture !== 'idle') return;

    const triggerAmbientCycle = () => {
      const next = (ambientPoseRef.current + 1) % 4;
      ambientPoseRef.current = next;
      setAmbientPose(next);

      let burst: 'none' | 'nod' | 'celebrate' | 'crouch' | 'alert_shake' = 'none';
      if (mood === 'champion') {
        burst = next === 1 ? 'celebrate' : next === 2 ? 'nod' : 'none';
      } else if (mood === 'balanced') {
        burst = next === 1 ? 'nod' : 'none';
      } else if (mood === 'cautious') {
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

    const initialTid = window.setTimeout(triggerAmbientCycle, 1600);
    const intervalMs = mood === 'alert' ? 3800 : mood === 'cautious' ? 4300 : 4800;
    const id = window.setInterval(triggerAmbientCycle, intervalMs);
    return () => {
      window.clearTimeout(initialTid);
      window.clearInterval(id);
    };
  }, [isPressed, activeGesture, mood]);

  const triggerReaction = useCallback(
    (gesture: AvatarTouchGesture) => {
      const hasPositiveCash = remainingCash > 0;
      const dailyTxt =
        dailySafeBudget !== null
          ? formatMAD(dailySafeBudget, lang)
          : formatMAD(Math.max(0, remainingCash / 15), lang);

      const reactionMap: Record<Exclude<AvatarTouchGesture, 'idle'>, GestureReaction> = {
        tap: {
          gesture: 'tap',
          badgeAr: 'لمسة سريعة',
          badgeFr: 'Tap rapide',
          messageAr:
            mood === 'champion'
              ? `رصيدك مريح (${formatMAD(remainingCash, lang)}) والأظرفة تحت السيطرة.`
              : mood === 'alert'
              ? `انتبه فهد! المتبقي ${formatMAD(remainingCash, lang)} — لنركز على الأساسيات فقط.`
              : mood === 'cautious'
              ? `تمهّل فهد: بقي ${formatMAD(remainingCash, lang)} (${Math.round(clampedRatio)}%) — التزم بالضروريات.`
              : `متاح لديك حالياً ${Math.round(clampedRatio)}% من أجرة الشهر.`,
          messageFr:
            mood === 'champion'
              ? `Solde confortable (${formatMAD(remainingCash, lang)}).`
              : mood === 'cautious'
              ? `Prudence : reste ${formatMAD(remainingCash, lang)} (${Math.round(clampedRatio)}%).`
              : `Solde restant : ${formatMAD(remainingCash, lang)} (${Math.round(clampedRatio)}%).`,
        },
        double_tap: {
          gesture: 'double_tap',
          badgeAr: 'نقرتان — دفعة تحفيز',
          badgeFr: 'Double tap — Boost',
          messageAr: hasPositiveCash
            ? `ممتاز! كل درهم توفره اليوم (${dailyTxt}/يوم سقف آمن) يقربك من أهدافك!`
            : 'تجميد الكماليات اليوم يعيد التوازن أسرع مما تتوقع — استمر!',
          messageFr: hasPositiveCash
            ? `Objectif : restez sous ${dailyTxt}/jour pour sécuriser votre épargne !`
            : 'Gel des extras recommandé aujourd’hui pour rétablir le solde !',
        },
        long_press: {
          gesture: 'long_press',
          badgeAr: 'ضغطة مطولة — فحص عميق',
          badgeFr: 'Appui long — Scan budget',
          messageAr: hasPositiveCash
            ? `الفحص السريع: الرصيد ${formatMAD(remainingCash, lang)} · السقف اليومي الآمن ${dailyTxt}`
            : `فحص الطوارئ: الرصيد ${formatMAD(remainingCash, lang)} — أوقف أي صرف غير ضروري`,
          messageFr: hasPositiveCash
            ? `Scan rapide : Solde ${formatMAD(remainingCash, lang)} · Plafond ${dailyTxt}/j`
            : `Scan d’urgence : Solde ${formatMAD(remainingCash, lang)} — limitez au strict minimum`,
        },
        swipe_right: {
          gesture: 'swipe_right',
          badgeAr: 'سحب يميناً — هامش الأمان',
          badgeFr: 'Glisser droite — Marge',
          messageAr: `نسبة السيولة المتبقية ${Math.round(clampedRatio)}% من الراتب (${formatMAD(salary, lang)}).`,
          messageFr: `Marge disponible : ${Math.round(clampedRatio)}% du salaire (${formatMAD(salary, lang)}).`,
        },
        swipe_left: {
          gesture: 'swipe_left',
          badgeAr: 'سحب يساراً — وتيرة الصرف',
          badgeFr: 'Glisser gauche — Rythme',
          messageAr: hasPositiveCash
            ? `السقف اليومي المنصوح به حالياً هو ${dailyTxt} لإنهاء الشهر بأمان.`
            : 'الرصيد متجاوز — اعتمد ميزانية صفرية للمشتريات الثانوية حتى نهاية الشهر.',
          messageFr: hasPositiveCash
            ? `Plafond quotidien conseillé : ${dailyTxt} jusqu’à la fin du cycle.`
            : 'Solde dépassé — passez en mode strict sans achats secondaires.',
        },
        swipe_up: {
          gesture: 'swipe_up',
          badgeAr: 'سحب للأعلى — تسريع الادخار',
          badgeFr: 'Glisser haut — Épargne',
          messageAr: 'ممتاز! وجّه أي فائض متبقي لصندوق الطوارئ والأهداف الآن.',
          messageFr: 'Cap sur l’épargne ! Transférez le moindre surplus vers vos objectifs.',
        },
        swipe_down: {
          gesture: 'swipe_down',
          badgeAr: 'سحب للأسفل — وضع الحماية',
          badgeFr: 'Glisser bas — Protection',
          messageAr: 'وضع حماية الرصيد مفعّل: تجنب المصاريف غير المخطط لها اليوم.',
          messageFr: 'Mode protection activé : évitez les achats impulsifs aujourd’hui.',
        },
        rub: {
          gesture: 'rub',
          badgeAr: 'مسح لطيف — هدوء مالي',
          badgeFr: 'Caresse — Sérénité',
          messageAr: 'اطمئن أخي فهد، متابعتك اليومية للأظرفة تصنع الفارق الحقيقي.',
          messageFr: 'Gardez votre calme Fahd, le suivi régulier sécurise votre mois.',
        },
      };

      if (gesture === 'idle') return;
      const moodTone =
        mood === 'champion'
          ? 'positive'
          : mood === 'balanced'
          ? 'advice'
          : mood === 'cautious'
          ? 'warning'
          : 'urgent';
      if (gesture === 'tap' || gesture === 'long_press' || gesture === 'swipe_down' || gesture === 'swipe_left') {
        playGuidanceCueSound(moodTone);
      } else if (gesture === 'double_tap' || gesture === 'swipe_up') {
        playSuccessSound();
      } else if (gesture.startsWith('swipe_')) {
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
      }, 5500);
    },
    [clampedRatio, dailySafeBudget, lang, mood, remainingCash, salary]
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
      x: Math.max(-3.2, Math.min(3.2, dx * 3.2)),
      y: Math.max(-2.6, Math.min(2.6, dy * 2.6)),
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
    }, 460);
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

    // Back-and-forth gentle rub detection (path much longer than net displacement)
    if (start.totalPathDist >= 26 && start.totalPathDist > straightDist * 1.75) {
      triggerReaction('rub');
      return;
    }

    // Fast swipe detection
    if (Math.max(absX, absY) >= 24 && elapsed < 520) {
      if (absX >= absY) {
        triggerReaction(dx > 0 ? 'swipe_right' : 'swipe_left');
      } else {
        triggerReaction(dy < 0 ? 'swipe_up' : 'swipe_down');
      }
      return;
    }

    // Gentle drag/rub over face
    if (start.maxDisp >= 18) {
      triggerReaction('rub');
      return;
    }

    // Double tap vs Single tap detection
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

  const StatusIcon = config.Icon;
  const ringRadius = 54;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - clampedRatio / 100);

  // Continuous living base animation shaped by current financial situation
  const moodMotionClass =
    activeGesture === 'idle'
      ? mood === 'champion'
        ? 'avatar-mood-champion'
        : mood === 'balanced'
        ? 'avatar-mood-balanced'
        : mood === 'cautious'
        ? 'avatar-mood-cautious'
        : 'avatar-mood-alert'
      : '';

  // Immediate touch gesture OR periodic expressive burst animation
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

  // Dynamic head tilt & eye drift during periodic idle poses (when pointer isn't hovering)
  const ambientHeadTiltDeg =
    activeGesture === 'swipe_left'
      ? -8
      : activeGesture === 'swipe_right'
      ? 8
      : activeGesture === 'rub'
      ? 4
      : activeGesture !== 'idle'
      ? 0
      : mood === 'cautious' && ambientPose === 1
      ? -6
      : mood === 'cautious' && ambientPose === 2
      ? 4
      : mood === 'champion' && ambientPose === 1
      ? -3
      : mood === 'balanced' && ambientPose === 2
      ? 3.5
      : 0;

  const isPointerTracking = Math.abs(pupilOffset.x) > 0.1 || Math.abs(pupilOffset.y) > 0.1;
  const ambientEyeShiftX =
    isPointerTracking || activeGesture !== 'idle'
      ? pupilOffset.x
      : mood === 'cautious' && ambientPose === 0
      ? 2.2
      : mood === 'cautious' && ambientPose === 1
      ? -2.2
      : mood === 'balanced' && ambientPose === 1
      ? 1.9
      : mood === 'alert' && ambientPose === 3
      ? -2.0
      : mood === 'champion' && ambientPose === 3
      ? 1.8
      : 0;

  const ambientEyeShiftY =
    isPointerTracking || activeGesture !== 'idle'
      ? pupilOffset.y
      : mood === 'cautious' && ambientPose === 2
      ? -1.2
      : mood === 'champion' && ambientPose === 3
      ? 1.1
      : 0;

  const showCheerHand =
    activeGesture === 'double_tap' ||
    activeGesture === 'swipe_up' ||
    (activeGesture === 'idle' && mood === 'champion' && ambientPose === 1) ||
    (activeGesture === 'idle' && mood === 'balanced' && ambientPose === 2);

  const showThinkingHand =
    activeGesture === 'idle' && mood === 'cautious' && (ambientPose === 1 || ambientPose === 2);

  const showGuardShieldHand =
    activeGesture === 'swipe_down' ||
    (activeGesture === 'idle' && mood === 'alert' && (ambientPose === 0 || ambientPose === 2));

  const renderFinancialAvatar = (wrapperSize: string, isFullCard: boolean) => (
    <div
      ref={orbRef}
      role="button"
      tabIndex={0}
      aria-label={
        lang === 'ar'
          ? 'أفاتار الميزانية التفاعلي — المس، انقر مرتين، اضغط مطولاً أو اسحب'
          : 'Avatar budgétaire interactif — toucher, double-taper, appui long ou glisser'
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
      className={`relative ${wrapperSize} flex items-center justify-center shrink-0 touch-none select-none cursor-grab active:cursor-grabbing rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 transition-transform duration-150 ${
        isPressed ? 'scale-95' : 'hover:scale-[1.03]'
      }`}
    >
      {/* Outer Orbital Financial Health Gauge */}
      <svg
        viewBox="0 0 120 120"
        className="w-full h-full -rotate-90 pointer-events-none"
        aria-hidden="true"
      >
        <circle
          cx="60"
          cy="60"
          r={ringRadius}
          fill="none"
          stroke={config.trackStroke}
          strokeWidth="4.5"
        />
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

      {/* Inner Expressive Financial Character (mounted steadily without unmount flicker) */}
      <div
        className={`absolute ${isFullCard ? 'inset-3' : 'inset-2'} rounded-full bg-[#F5F7FA] dark:bg-[#090E17] border border-slate-200 dark:border-slate-700 overflow-hidden flex items-center justify-center shadow-inner ${moodMotionClass}`}
      >
        <div className={`w-full h-full ${burstOrGestureClass}`}>
          <svg viewBox="0 0 120 120" className="w-full h-full pointer-events-none" xmlns="http://www.w3.org/2000/svg">
            {/* Status / Touch Backdrop Aura */}
            <circle
              cx="60"
              cy="60"
              r="55"
              fill={activeGesture === 'long_press' ? '#0EA5E9' : config.accent}
              opacity={activeGesture !== 'idle' ? '0.2' : '0.12'}
            />

            {/* Celebration Starburst on Double Tap, Swipe Up, or Champion Pose */}
            {(activeGesture === 'double_tap' ||
              activeGesture === 'swipe_up' ||
              (activeGesture === 'idle' && mood === 'champion' && (ambientPose === 1 || ambientPose === 2))) && (
              <g>
                <polygon points="22,26 24,31 29,32 24,34 22,39 20,34 15,32 20,31" fill="#F59E0B" />
                <polygon points="96,24 98,29 103,30 98,32 96,37 94,32 89,30 94,29" fill="#10B981" />
                <circle cx="30" cy="48" r="2.2" fill="#38BDF8" />
                <circle cx="91" cy="46" r="2.2" fill="#FBBF24" />
              </g>
            )}

            {/* Protective Shield Cue on Swipe Down or Alert */}
            {(activeGesture === 'swipe_down' || mood === 'alert') && (
              <g className="avatar-mood-shield">
                <path
                  d="M20 66 L29 70 V77 C29 83 20 87 20 87 C20 87 11 83 11 77 V70 Z"
                  fill="#E11D48"
                />
                <line x1="20" y1="72" x2="20" y2="78" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" />
              </g>
            )}

            {/* Cautionary Alert Spark Cue when Cautious Pose 2 */}
            {mood === 'cautious' && ambientPose === 2 && activeGesture === 'idle' && (
              <g opacity="0.9">
                <polygon points="94,58 102,73 86,73" fill="#F59E0B" />
                <line x1="94" y1="63" x2="94" y2="67.5" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" />
                <circle cx="94" cy="70.3" r="1" fill="#FFFFFF" />
              </g>
            )}

            {/* Background Coins on Champion with shimmer motion */}
            {mood === 'champion' && activeGesture !== 'swipe_down' && (
              <g className="avatar-mood-coin">
                <ellipse cx="93" cy="88" rx="9" ry="3.2" fill="#D97706" />
                <ellipse cx="93" cy="84" rx="9" ry="3.2" fill="#F59E0B" />
                <ellipse cx="93" cy="80" rx="9" ry="3.2" fill="#FBBF24" />
              </g>
            )}

            {/* Tailored Business Shoulders & Tie */}
            <path d="M28 118 C28 92, 42 82, 60 82 C78 82, 92 92, 92 118 Z" fill={config.suit} />
            <polygon points="55,83 60,93 65,83" fill="#F8FAFC" />
            <polygon points="60,86 56,97 60,111 64,97" fill={config.tie} />

            {/* Neck */}
            <rect x="54" y="74" width="12" height="11" rx="4" fill="#F5CAA0" />

            {/* Expressive Mood-Dependent Hand Cues */}
            {showCheerHand && (
              <g>
                <circle cx="91" cy="91" r="6" fill="#FDE0BE" />
                <rect x="89" y="81" width="4" height="8" rx="2" fill="#FDE0BE" />
              </g>
            )}
            {showThinkingHand && (
              <g>
                <path d="M84 102 C82 92, 76 83, 71 78" stroke="#F5CAA0" strokeWidth="4.5" strokeLinecap="round" fill="none" />
                <circle cx="70" cy="76" r="4.2" fill="#FDE0BE" />
              </g>
            )}
            {showGuardShieldHand && (
              <g>
                <circle cx="33" cy="92" r="5.8" fill="#FDE0BE" />
                <circle cx="87" cy="92" r="5.8" fill="#FDE0BE" />
              </g>
            )}

            {/* Animated Head Group (tilts smoothly on mood & swipe) */}
            <g
              style={{
                transform: `rotate(${ambientHeadTiltDeg}deg)`,
                transformOrigin: '60px 62px',
                transition: 'transform 380ms cubic-bezier(0.16, 1, 0.3, 1)',
              }}
            >
              <circle cx="60" cy="56" r="23" fill="#FDE0BE" />

              {/* Hair */}
              <path
                d="M37 51 C37 33, 49 26, 60 26 C71 26, 83 33, 83 51 C80 41, 74 33, 60 33 C46 33, 40 41, 37 51 Z"
                fill="#1E293B"
              />

              {/* Subtle Beard Contour */}
              <path
                d="M43 62 Q60 80 77 62 Q73 75 60 77 Q47 75 43 62 Z"
                fill="#1E293B"
                opacity="0.14"
              />

              {/* Crown on Champion or Celebration */}
              {(mood === 'champion' || activeGesture === 'double_tap') && (
                <g>
                  <polygon
                    points="46,27 50,15 60,22 70,15 74,27"
                    fill="#F59E0B"
                    stroke="#B45309"
                    strokeWidth="1.4"
                    strokeLinejoin="round"
                  />
                  <circle cx="60" cy="22" r="2.1" fill="#FFFFFF" />
                </g>
              )}

              {/* Glasses on Balanced / Long-Press Scan */}
              {(mood === 'balanced' || activeGesture === 'long_press') && (
                <g stroke={activeGesture === 'long_press' ? '#0284C7' : '#0F766E'} strokeWidth="1.9" fill="none">
                  <rect x="44" y="47" width="13" height="10" rx="3.5" fill="#FFFFFF" fillOpacity="0.22" />
                  <rect x="63" y="47" width="13" height="10" rx="3.5" fill="#FFFFFF" fillOpacity="0.22" />
                  <line x1="57" y1="52" x2="63" y2="52" />
                </g>
              )}

              {/* Dynamic Touch-Reactive & Mood-Expressive Eyes & Mouth */}
              {activeGesture === 'tap' || (activeGesture === 'idle' && mood === 'champion' && ambientPose === 2) ? (
                <g>
                  {/* Cheerful wink */}
                  <path d="M46 52 Q51 47 55 52" stroke="#0F172A" strokeWidth="2.4" fill="none" strokeLinecap="round" />
                  <circle cx={69.5 + ambientEyeShiftX} cy={52 + ambientEyeShiftY} r="2.9" fill="#0F172A" />
                  <circle cx={70.5 + ambientEyeShiftX} cy={50.8 + ambientEyeShiftY} r="1" fill="#FFFFFF" />
                  <path d="M51 63 Q60 71 69 63" stroke="#0F172A" strokeWidth="2.4" fill="none" strokeLinecap="round" />
                </g>
              ) : activeGesture === 'rub' ||
                activeGesture === 'double_tap' ||
                activeGesture === 'swipe_up' ||
                (activeGesture === 'idle' && mood === 'champion' && ambientPose === 1) ? (
                <g>
                  <path d="M47 52 Q51 46 55 52" stroke="#0F172A" strokeWidth="2.5" fill="none" strokeLinecap="round" />
                  <path d="M65 52 Q69 46 73 52" stroke="#0F172A" strokeWidth="2.5" fill="none" strokeLinecap="round" />
                  <path d="M49 62 Q60 74 71 62" stroke="#0F172A" strokeWidth="2.5" fill="#FFFFFF" strokeLinecap="round" />
                  <circle cx="43.5" cy="59" r="3.4" fill="#FB7185" opacity="0.38" />
                  <circle cx="76.5" cy="59" r="3.4" fill="#FB7185" opacity="0.38" />
                </g>
              ) : activeGesture === 'long_press' || (activeGesture === 'idle' && mood === 'cautious' && ambientPose === 2) ? (
                <g>
                  <ellipse cx={50.5 + ambientEyeShiftX} cy={52 + ambientEyeShiftY} rx="2.8" ry="3.2" fill="#0F172A" />
                  <ellipse cx={69.5 + ambientEyeShiftX} cy={52 + ambientEyeShiftY} rx="2.8" ry="3.2" fill="#0F172A" />
                  <path d="M46 46 Q51 44 55 46" stroke="#0F172A" strokeWidth="2" fill="none" strokeLinecap="round" />
                  <path d="M65 46 Q70 43 75 46" stroke="#0F172A" strokeWidth="2" fill="none" strokeLinecap="round" />
                  <ellipse cx="60" cy="65" rx="3.4" ry="2.2" fill="#0F172A" opacity="0.85" />
                </g>
              ) : activeGesture === 'swipe_down' || mood === 'alert' ? (
                <g>
                  <g className="avatar-eye-blink">
                    <circle cx={51 + ambientEyeShiftX} cy={54 + ambientEyeShiftY} r="2.9" fill="#0F172A" />
                    <circle cx={69 + ambientEyeShiftX} cy={54 + ambientEyeShiftY} r="2.9" fill="#0F172A" />
                  </g>
                  <path d="M46 47 L56 50" stroke="#0F172A" strokeWidth="2.3" strokeLinecap="round" />
                  <path d="M74 47 L64 50" stroke="#0F172A" strokeWidth="2.3" strokeLinecap="round" />
                  {ambientPose === 1 && activeGesture === 'idle' ? (
                    <ellipse cx="60" cy="66" rx="3.5" ry="2.5" fill="#0F172A" />
                  ) : (
                    <path d="M52 67 Q60 63 68 67" stroke="#0F172A" strokeWidth="2.3" fill="none" strokeLinecap="round" />
                  )}
                </g>
              ) : (
                <g>
                  <g className="avatar-eye-blink">
                    <circle cx={50.5 + ambientEyeShiftX} cy={52 + ambientEyeShiftY} r="2.8" fill="#0F172A" />
                    <circle cx={69.5 + ambientEyeShiftX} cy={52 + ambientEyeShiftY} r="2.8" fill="#0F172A" />
                    <circle cx={51.5 + ambientEyeShiftX} cy={50.9 + ambientEyeShiftY} r="1" fill="#FFFFFF" />
                    <circle cx={70.5 + ambientEyeShiftX} cy={50.9 + ambientEyeShiftY} r="1" fill="#FFFFFF" />
                  </g>
                  {mood === 'champion' ? (
                    <path d="M49 62 Q60 72 71 62" stroke="#0F172A" strokeWidth="2.4" fill="#FFFFFF" strokeLinecap="round" />
                  ) : mood === 'cautious' ? (
                    <>
                      <path d="M45 46 Q51 45 55 47" stroke="#0F172A" strokeWidth="1.8" fill="none" strokeLinecap="round" />
                      <path d="M65 47 Q70 44 75 45" stroke="#0F172A" strokeWidth="1.8" fill="none" strokeLinecap="round" />
                      <path d="M52 66 Q59 64 67 67" stroke="#0F172A" strokeWidth="2.3" fill="none" strokeLinecap="round" />
                    </>
                  ) : (
                    <path d="M52 64 Q60 69.5 68 64" stroke="#0F172A" strokeWidth="2.4" fill="none" strokeLinecap="round" />
                  )}
                </g>
              )}
            </g>
          </svg>
        </div>
      </div>

      {/* Corner Financial Status Icon Badge */}
      <span
        className={`absolute -bottom-0.5 -end-0.5 ${
          isFullCard ? 'w-8 h-8' : 'w-7 h-7'
        } rounded-full border-2 border-white dark:border-[#111827] flex items-center justify-center shadow-sm pointer-events-none`}
        style={{ backgroundColor: config.ringStroke }}
        aria-hidden="true"
      >
        <StatusIcon className={`${isFullCard ? 'w-4 h-4' : 'w-3.5 h-3.5'} text-white`} />
      </span>
    </div>
  );

  if (compact) {
    return (
      <div className={`relative rounded-2xl p-3.5 border space-y-2.5 overflow-hidden ${config.surface}`}>
        <div className="flex items-center gap-3.5">
          {renderFinancialAvatar('w-20 h-20 sm:w-24 sm:h-24', false)}
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className={`text-xs font-extrabold truncate ${config.labelColor}`}>
                {lang === 'ar' ? config.titleAr : config.titleFr}
              </span>
              <span className="text-[11px] font-mono tabular-nums font-bold text-slate-600 dark:text-slate-300 shrink-0">
                {Math.round(clampedRatio)}%
              </span>
            </div>
            <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-snug" aria-live="polite">
              {reaction
                ? lang === 'ar'
                  ? reaction.messageAr
                  : reaction.messageFr
                : lang === 'ar'
                ? config.subtitleAr
                : config.subtitleFr}
            </p>
            <div className="flex items-center justify-between gap-2 text-[10.5px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
              <span>
                {reaction
                  ? lang === 'ar'
                    ? reaction.badgeAr
                    : reaction.badgeFr
                  : dailySafeBudget !== null
                  ? lang === 'ar'
                    ? `سقف اليوم: ${formatMAD(dailySafeBudget, lang)}`
                    : `Sûr/jour : ${formatMAD(dailySafeBudget, lang)}`
                  : ''}
              </span>
              <div className="flex items-center gap-2 shrink-0">
                {onOpenSpotlight && (
                  <button
                    type="button"
                    onClick={() => {
                      playTapSound();
                      onOpenSpotlight();
                    }}
                    title={lang === 'ar' ? 'تكبير ملء الشاشة' : 'Plein écran'}
                    aria-label={lang === 'ar' ? 'تكبير ملء الشاشة' : 'Plein écran'}
                    className="tactile-touch px-2 py-1 rounded-lg bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 text-teal-700 dark:text-emerald-300 text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Maximize2 className="w-3 h-3" />
                    <span>{lang === 'ar' ? 'ملء الشاشة' : 'Focus'}</span>
                  </button>
                )}
                {onTalkToAdvisor && (
                  <button
                    type="button"
                    onClick={() => {
                      playTapSound();
                      onTalkToAdvisor();
                    }}
                    className="tactile-touch font-sans font-bold text-teal-700 dark:text-emerald-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <MessageSquareText className="w-3 h-3" />
                    <span>{lang === 'ar' ? 'المحلل المالي' : 'Analyste'}</span>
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
      className={`relative h-full rounded-3xl p-5 sm:p-6 border flex flex-col items-center justify-between text-center gap-3 overflow-hidden ${config.surface}`}
    >
      {/* Clean unboxed metadata kicker */}
      <div className="flex items-center justify-center gap-1.5 text-[11px] font-extrabold relative z-10 whitespace-nowrap">
        <StatusIcon className="w-3.5 h-3.5 shrink-0" style={{ color: config.ringStroke }} />
        <span style={{ color: config.ringStroke }}>
          {reaction
            ? lang === 'ar'
              ? reaction.badgeAr
              : reaction.badgeFr
            : lang === 'ar'
            ? config.badgeAr
            : config.badgeFr}
        </span>
      </div>

      {renderFinancialAvatar('w-36 h-36 sm:w-40 sm:h-40', true)}

      <div className="space-y-1.5 relative z-10 w-full">
        <h3 className={`text-sm font-extrabold ${config.labelColor}`}>
          {lang === 'ar' ? config.titleAr : config.titleFr}
        </h3>
        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed min-h-[2.4rem]" aria-live="polite">
          {reaction
            ? lang === 'ar'
              ? reaction.messageAr
              : reaction.messageFr
            : lang === 'ar'
            ? config.subtitleAr
            : config.subtitleFr}
        </p>

        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-center gap-3 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
          <span>
            <strong className="text-slate-900 dark:text-white">{Math.round(clampedRatio)}%</strong>{' '}
            {lang === 'ar' ? 'متاح' : 'dispo.'}
          </span>
          {dailySafeBudget !== null && (
            <>
              <span aria-hidden="true">·</span>
              <span>
                <strong className={config.labelColor}>{formatMAD(dailySafeBudget, lang)}</strong>
                {lang === 'ar' ? '/يوم' : '/j'}
              </span>
            </>
          )}
        </div>

        <p className="text-[10.5px] text-slate-400 dark:text-slate-500 pt-0.5">
          {lang === 'ar'
            ? 'تفاعل: لمسة · نقرتان · ضغطة مطولة · سحب'
            : 'Gestes : tap · double-tap · appui long · glisser'}
        </p>

        <div className="flex flex-wrap items-center justify-center gap-2 mt-1 w-full">
          {onOpenSpotlight && (
            <button
              type="button"
              onClick={() => {
                playTapSound();
                onOpenSpotlight();
              }}
              className="tactile-touch flex-1 min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <Maximize2 className="w-3.5 h-3.5 shrink-0" />
              <span>{lang === 'ar' ? 'عرض ملء الشاشة' : 'Plein écran'}</span>
            </button>
          )}
          {onTalkToAdvisor && (
            <button
              type="button"
              onClick={() => {
                playTapSound();
                onTalkToAdvisor();
              }}
              className="tactile-touch flex-1 min-h-[38px] px-3 py-1.5 rounded-xl bg-teal-50 hover:bg-teal-100 dark:bg-teal-950/60 dark:hover:bg-teal-900/60 border border-teal-200 dark:border-teal-800 text-teal-800 dark:text-emerald-300 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>{lang === 'ar' ? 'المحلل المالي الذكي' : 'Analyste IA'}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
