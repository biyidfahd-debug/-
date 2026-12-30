/**
 * Audio & Voice Synthesis Service for Moroccan Envelope Budget App
 * Provides:
 * 1. Web Audio API synthesized sound effects (Tap, Select, Success, Delete, Notice)
 * 2. Speech Synthesis (TTS) for reading reports, notes, TV broadcasts, and advisor responses
 * 3. User preference state & toggles
 */

import { MonthBudget } from '../types/budget';
import type { FinancialHealthTier } from '../utils/financialTheme';
import {
  calculateTotalSpent,
  getActiveFinancialWeek,
  getFinancialCountdown,
  getMonthLabel,
  resolveExpenseWeekNumber,
  splitTotalEvenlyInto4,
  computeWhiteDaysAndStreak,
  isFoodExpense,
  calculateOpenClassificationTotals,
  getBudgetTotalResources,
  getBudgetRemainingBalance,
} from '../utils/budgetUtils';

export type SoundProfile = 'classic' | 'warm_marimba' | 'crisp_digital';
export type VoiceRatePreset = 'slow' | 'normal' | 'fast';
export type VoicePitchPreset = 'calm' | 'normal' | 'bright';

export interface SoundSettings {
  soundEffects: boolean;
  voiceReading: boolean;
  effectsEnabled?: boolean;
  speechEnabled?: boolean;
  soundProfile?: SoundProfile;
  voiceRate?: VoiceRatePreset;
  voicePitch?: VoicePitchPreset;
  smartAudioCues?: boolean;
  entryAudioAlerts?: boolean;
  notificationAndGuidanceCues?: boolean;
  hapticFeedback?: boolean;
}

const STORAGE_KEY_SOUND_SETTINGS = 'morocco_sound_settings_v1';

const DEFAULT_SOUND_SETTINGS: Required<
  Pick<
    SoundSettings,
    | 'soundEffects'
    | 'voiceReading'
    | 'effectsEnabled'
    | 'speechEnabled'
    | 'soundProfile'
    | 'voiceRate'
    | 'voicePitch'
    | 'smartAudioCues'
    | 'entryAudioAlerts'
    | 'notificationAndGuidanceCues'
    | 'hapticFeedback'
  >
> = {
  soundEffects: true,
  voiceReading: true,
  effectsEnabled: true,
  speechEnabled: true,
  soundProfile: 'classic',
  voiceRate: 'normal',
  voicePitch: 'normal',
  smartAudioCues: true,
  entryAudioAlerts: true,
  notificationAndGuidanceCues: true,
  hapticFeedback: true,
};

// Default: sound effects enabled, voice reading enabled
export function getSoundSettings(): SoundSettings {
  try {
    if (typeof localStorage === 'undefined') {
      return { ...DEFAULT_SOUND_SETTINGS };
    }
    const saved = localStorage.getItem(STORAGE_KEY_SOUND_SETTINGS);
    if (saved) {
      const parsed = JSON.parse(saved);
      const fx = parsed.soundEffects ?? parsed.effectsEnabled ?? true;
      const voice = parsed.voiceReading ?? parsed.speechEnabled ?? true;
      const soundProfile: SoundProfile =
        parsed.soundProfile === 'warm_marimba' || parsed.soundProfile === 'crisp_digital'
          ? parsed.soundProfile
          : 'classic';
      const voiceRate: VoiceRatePreset =
        parsed.voiceRate === 'slow' || parsed.voiceRate === 'fast' ? parsed.voiceRate : 'normal';
      const voicePitch: VoicePitchPreset =
        parsed.voicePitch === 'calm' || parsed.voicePitch === 'bright' ? parsed.voicePitch : 'normal';
      const smartAudioCues = parsed.smartAudioCues ?? true;
      const entryAudioAlerts = parsed.entryAudioAlerts ?? true;
      const notificationAndGuidanceCues = parsed.notificationAndGuidanceCues ?? true;
      const hapticFeedback = parsed.hapticFeedback ?? true;
      return {
        soundEffects: fx,
        voiceReading: voice,
        effectsEnabled: fx,
        speechEnabled: voice,
        soundProfile,
        voiceRate,
        voicePitch,
        smartAudioCues,
        entryAudioAlerts,
        notificationAndGuidanceCues,
        hapticFeedback,
      };
    }
  } catch {}
  return { ...DEFAULT_SOUND_SETTINGS };
}

export function saveSoundSettings(settings: SoundSettings): void {
  try {
    if (typeof localStorage === 'undefined') return;
    const prev = getSoundSettings();
    const fx = settings.soundEffects ?? settings.effectsEnabled ?? prev.soundEffects;
    const voice = settings.voiceReading ?? settings.speechEnabled ?? prev.voiceReading;
    const toSave: SoundSettings = {
      soundEffects: fx,
      voiceReading: voice,
      effectsEnabled: fx,
      speechEnabled: voice,
      soundProfile: settings.soundProfile ?? prev.soundProfile ?? 'classic',
      voiceRate: settings.voiceRate ?? prev.voiceRate ?? 'normal',
      voicePitch: settings.voicePitch ?? prev.voicePitch ?? 'normal',
      smartAudioCues: settings.smartAudioCues ?? prev.smartAudioCues ?? true,
      entryAudioAlerts: settings.entryAudioAlerts ?? prev.entryAudioAlerts ?? true,
      notificationAndGuidanceCues:
        settings.notificationAndGuidanceCues ?? prev.notificationAndGuidanceCues ?? true,
      hapticFeedback: settings.hapticFeedback ?? prev.hapticFeedback ?? true,
    };
    localStorage.setItem(STORAGE_KEY_SOUND_SETTINGS, JSON.stringify(toSave));
  } catch {}
}

function getProfileOscillatorType(profile: SoundProfile | undefined): OscillatorType {
  if (profile === 'warm_marimba') return 'triangle';
  if (profile === 'crisp_digital') return 'square';
  return 'sine';
}

function getProfilePitchMultiplier(profile: SoundProfile | undefined): number {
  if (profile === 'warm_marimba') return 0.92;
  if (profile === 'crisp_digital') return 1.12;
  return 1.0;
}

function getProfileGainFactor(profile: SoundProfile | undefined): number {
  if (profile === 'crisp_digital') return 0.55;
  if (profile === 'warm_marimba') return 1.1;
  return 1.0;
}

// Reusable Web Audio Context (created strictly after a user gesture to satisfy browser autoplay policy)
let audioCtx: AudioContext | null = null;
let hasUserGesture = false;
let pendingGestureAction: ((ctx: AudioContext) => void) | null = null;
let pendingActionToken = 0;
let gestureUnlockListenerAttached = false;

function hasActiveUserActivation(): boolean {
  if (hasUserGesture) return true;
  if (typeof navigator !== 'undefined') {
    const ua = (navigator as unknown as { userActivation?: { hasBeenActive?: boolean } }).userActivation;
    if (ua?.hasBeenActive) {
      hasUserGesture = true;
      return true;
    }
  }
  return false;
}

function detachGestureUnlockListeners(): void {
  if (!gestureUnlockListenerAttached || typeof window === 'undefined') return;
  gestureUnlockListenerAttached = false;
  window.removeEventListener('pointerdown', handleFirstGestureAudioUnlock, true);
  window.removeEventListener('touchstart', handleFirstGestureAudioUnlock, true);
  window.removeEventListener('keydown', handleFirstGestureAudioUnlock, true);
  window.removeEventListener('click', handleFirstGestureAudioUnlock, true);
}

function attachGestureUnlockListeners(): void {
  if (gestureUnlockListenerAttached || typeof window === 'undefined') return;
  gestureUnlockListenerAttached = true;
  window.addEventListener('pointerdown', handleFirstGestureAudioUnlock, {
    capture: true,
    passive: true,
  });
  window.addEventListener('touchstart', handleFirstGestureAudioUnlock, {
    capture: true,
    passive: true,
  });
  window.addEventListener('keydown', handleFirstGestureAudioUnlock, {
    capture: true,
    passive: true,
  });
  window.addEventListener('click', handleFirstGestureAudioUnlock, {
    capture: true,
    passive: true,
  });
}

if (typeof window !== 'undefined') {
  attachGestureUnlockListeners();
}

function getAudioContext(allowBeforeGesture = false): AudioContext | null {
  try {
    if (typeof window === 'undefined') return null;
    if (!allowBeforeGesture && !hasActiveUserActivation()) {
      attachGestureUnlockListeners();
      return null;
    }
    const AudioContextClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) return null;
    if (!audioCtx || audioCtx.state === 'closed') {
      audioCtx = new AudioContextClass();
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  } catch {
    return null;
  }
}

function handleFirstGestureAudioUnlock(): void {
  hasUserGesture = true;
  const action = pendingGestureAction;
  const token = pendingActionToken;
  pendingGestureAction = null;
  detachGestureUnlockListeners();
  if (!action) return;
  const ctx = getAudioContext(true);
  if (!ctx) return;
  if (ctx.state === 'suspended') {
    ctx
      .resume()
      .then(() => {
        if (ctx.state === 'running' && token === pendingActionToken) {
          pendingActionToken += 1;
          action(ctx);
        }
      })
      .catch(() => {});
  } else {
    pendingActionToken += 1;
    action(ctx);
  }
}

function runOrDeferWithAudioContext(
  action: (ctx: AudioContext) => void,
  deferIfBlocked = true
): void {
  if (!hasActiveUserActivation()) {
    if (deferIfBlocked) {
      pendingActionToken += 1;
      pendingGestureAction = action;
      attachGestureUnlockListeners();
    }
    return;
  }

  const ctx = getAudioContext(true);
  if (!ctx) return;
  if (ctx.state === 'running') {
    pendingGestureAction = null;
    pendingActionToken += 1;
    detachGestureUnlockListeners();
    action(ctx);
    return;
  }

  const token = ++pendingActionToken;
  if (deferIfBlocked) {
    pendingGestureAction = action;
  }

  ctx
    .resume()
    .then(() => {
      if (ctx.state === 'running' && token === pendingActionToken) {
        pendingActionToken += 1;
        pendingGestureAction = null;
        detachGestureUnlockListeners();
        action(ctx);
      }
    })
    .catch(() => {});

  if (deferIfBlocked) {
    attachGestureUnlockListeners();
  }
}

/**
 * 1. Tactile click/tap sound on buttons and selections
 */
export function playTapSound(): void {
  const settings = getSoundSettings();
  if (!settings.soundEffects) return;

  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const mult = getProfilePitchMultiplier(settings.soundProfile);
    const gf = getProfileGainFactor(settings.soundProfile);

    osc.type = getProfileOscillatorType(settings.soundProfile);
    osc.frequency.setValueAtTime(520 * mult, now);
    osc.frequency.exponentialRampToValueAtTime(780 * mult, now + 0.04);

    gain.gain.setValueAtTime(0.08 * gf, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + 0.05);
  } catch {}
}

/**
 * 2. Crisp selection / navigation sound
 */
export function playSelectSound(): void {
  const settings = getSoundSettings();
  if (!settings.soundEffects) return;

  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const mult = getProfilePitchMultiplier(settings.soundProfile);
    const gf = getProfileGainFactor(settings.soundProfile);

    osc.type = settings.soundProfile === 'crisp_digital' ? 'square' : 'triangle';
    osc.frequency.setValueAtTime(440 * mult, now);
    osc.frequency.setValueAtTime(659.25 * mult, now + 0.04); // E5

    gain.gain.setValueAtTime(0.085 * gf, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + 0.1);
  } catch {}
}

/**
 * 3. Happy Success / Saved / Reconciled Chime
 */
export function playSuccessSound(): void {
  const settings = getSoundSettings();
  if (!settings.soundEffects) return;

  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5]; // C5, E5, G5, C6
    const mult = getProfilePitchMultiplier(settings.soundProfile);
    const gf = getProfileGainFactor(settings.soundProfile);
    const oscType = getProfileOscillatorType(settings.soundProfile);

    notes.forEach((freq, idx) => {
      const startTime = now + idx * 0.07;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = oscType;
      osc.frequency.setValueAtTime(freq * mult, startTime);

      gain.gain.setValueAtTime(0.11 * gf, startTime);
      gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.15);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(startTime);
      osc.stop(startTime + 0.16);
    });
    vibratePhone([45, 35, 75]);
  } catch {}
}

/**
 * 4. Soft Delete / Cancel blip
 */
export function playDeleteSound(): void {
  const settings = getSoundSettings();
  if (!settings.soundEffects) return;

  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const gf = getProfileGainFactor(settings.soundProfile);

    osc.type = getProfileOscillatorType(settings.soundProfile);
    osc.frequency.setValueAtTime(380, now);
    osc.frequency.exponentialRampToValueAtTime(180, now + 0.08);

    gain.gain.setValueAtTime(0.09 * gf, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + 0.09);
  } catch {}
}

/**
 * 5. Notification / Notice chime
 */
export function playNoticeSound(): void {
  const settings = getSoundSettings();
  if (!settings.soundEffects) return;

  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const mult = getProfilePitchMultiplier(settings.soundProfile);
    const gf = getProfileGainFactor(settings.soundProfile);

    osc.type = getProfileOscillatorType(settings.soundProfile);
    osc.frequency.setValueAtTime(587.33 * mult, now); // D5
    osc.frequency.setValueAtTime(880 * mult, now + 0.08); // A5

    gain.gain.setValueAtTime(0.095 * gf, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + 0.23);
    vibratePhone([55, 40, 65]);
  } catch {}
}

/**
 * 6. Smart Warning Chime (gentle descending alert when an envelope hits threshold/overrun)
 */
export function playWarningChime(force = false): void {
  const settings = getSoundSettings();
  if (!force && (!settings.soundEffects || settings.smartAudioCues === false)) return;

  const gf = getProfileGainFactor(settings.soundProfile);
  runOrDeferWithAudioContext((ctx) => {
    try {
      const now = ctx.currentTime;
      const notes = [493.88, 392.0]; // B4 -> G4 gentle alert
      notes.forEach((freq, idx) => {
        const startTime = now + idx * 0.11;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = settings.soundProfile === 'crisp_digital' ? 'square' : 'triangle';
        osc.frequency.setValueAtTime(freq, startTime);
        gain.gain.setValueAtTime(0.095 * gf, startTime);
        gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.16);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(startTime);
        osc.stop(startTime + 0.17);
      });
      vibratePhone([100, 55, 130], force);
    } catch {}
  }, true);
}

/**
 * 7. Smart Coin / Savings Chime (for positive savings, surplus transfer, or white-day streaks)
 */
export function playCoinChime(force = false): void {
  const settings = getSoundSettings();
  if (!force && (!settings.soundEffects || settings.smartAudioCues === false)) return;

  const gf = getProfileGainFactor(settings.soundProfile);
  runOrDeferWithAudioContext((ctx) => {
    try {
      const now = ctx.currentTime;
      const notes = [987.77, 1318.51, 1567.98]; // B5 -> E6 -> G6
      notes.forEach((freq, idx) => {
        const startTime = now + idx * 0.06;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, startTime);
        gain.gain.setValueAtTime(0.09 * gf, startTime);
        gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.18);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(startTime);
        osc.stop(startTime + 0.19);
      });
      vibratePhone([40, 35, 65], force);
    } catch {}
  }, false);
}

/**
 * 8. Smart Milestone Fanfare Chime
 */
export function playMilestoneChime(force = false): void {
  const settings = getSoundSettings();
  if (!force && (!settings.soundEffects || settings.smartAudioCues === false)) return;

  const gf = getProfileGainFactor(settings.soundProfile);
  runOrDeferWithAudioContext((ctx) => {
    try {
      const now = ctx.currentTime;
      const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];
      notes.forEach((freq, idx) => {
        const startTime = now + idx * 0.065;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = getProfileOscillatorType(settings.soundProfile);
        osc.frequency.setValueAtTime(freq, startTime);
        gain.gain.setValueAtTime(0.1 * gf, startTime);
        gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.22);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(startTime);
        osc.stop(startTime + 0.24);
      });
      vibratePhone([55, 40, 75, 40, 110], force);
    } catch {}
  }, false);
}

/**
 * 9. Soft paper/leather wallet envelope flip transition sound
 */
export function playWalletFlipSound(): void {
  const settings = getSoundSettings();
  if (!settings.soundEffects) return;

  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(280, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.07);
    gain.gain.setValueAtTime(0.055, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.095);
  } catch {}
}

export type TaskAlarmStyle = 'classic_bell' | 'marimba_chime' | 'urgent_pulse';

let alarmIntervalTimer: number | null = null;

export function vibratePhone(pattern: number | number[] = [180, 90, 220], force = false): void {
  try {
    if (!force && getSoundSettings().hapticFeedback === false) {
      return;
    }
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {}
}

export function stopTaskAlarmRingtone(): void {
  if (typeof window !== 'undefined' && alarmIntervalTimer !== null) {
    window.clearInterval(alarmIntervalTimer);
    alarmIntervalTimer = null;
  }
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(0);
    }
  } catch {}
}

function playSingleRingBurst(style: TaskAlarmStyle): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    if (style === 'marimba_chime') {
      const notes = [659.25, 783.99, 987.77, 1318.51];
      notes.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const t0 = now + idx * 0.11;
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, t0);
        gain.gain.setValueAtTime(0.14, t0);
        gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.25);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t0);
        osc.stop(t0 + 0.26);
      });
      return;
    }

    if (style === 'urgent_pulse') {
      const pulses = [0, 0.16, 0.32, 0.56];
      pulses.forEach((offset) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const t0 = now + offset;
        osc.type = 'square';
        osc.frequency.setValueAtTime(980, t0);
        osc.frequency.setValueAtTime(1240, t0 + 0.05);
        gain.gain.setValueAtTime(0.09, t0);
        gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.13);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t0);
        osc.stop(t0 + 0.14);
      });
      return;
    }

    // classic_bell: crisp dual-tone smartphone ring
    [0, 0.18, 0.42, 0.6].forEach((offset, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t0 = now + offset;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(idx % 2 === 0 ? 1046.5 : 1318.51, t0);
      gain.gain.setValueAtTime(0.14, t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.16);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.17);
    });
  } catch {}
}

/**
 * 10. Play smartphone-style task alarm ringtone + optional continuous ringing loop
 */
export function playTaskAlarmRingtone(
  style: TaskAlarmStyle = 'classic_bell',
  repeatLoop = false
): void {
  stopTaskAlarmRingtone();
  playSingleRingBurst(style);
  vibratePhone([220, 100, 260, 120, 220]);

  if (repeatLoop && typeof window !== 'undefined') {
    let ticks = 0;
    alarmIntervalTimer = window.setInterval(() => {
      ticks += 1;
      if (ticks >= 12) {
        stopTaskAlarmRingtone();
        return;
      }
      playSingleRingBurst(style);
      vibratePhone([200, 120, 240]);
    }, 1750);
  }
}

// -------------------------------------------------------------
// Live Financial-State Expressive Sounds, Ringtones & Alerts
// -------------------------------------------------------------

export type GuidanceAudioTone = 'positive' | 'advice' | 'warning' | 'urgent';

let lastEntryCueAt = 0;
let lastNotifCueAt = 0;
let lastGuidanceCueAt = 0;

function scheduleToneSequence(
  ctx: AudioContext,
  notes: Array<{
    freq: number;
    endFreq?: number;
    offset: number;
    dur: number;
    vol: number;
    type?: OscillatorType;
  }>
): void {
  try {
    const now = ctx.currentTime;
    notes.forEach((n) => {
      const t0 = now + n.offset;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = n.type || 'sine';
      osc.frequency.setValueAtTime(n.freq, t0);
      if (n.endFreq) {
        osc.frequency.exponentialRampToValueAtTime(n.endFreq, t0 + n.dur);
      }
      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.linearRampToValueAtTime(n.vol, t0 + 0.014);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + n.dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + n.dur + 0.02);
    });
  } catch {}
}

export function getFinancialSoundSummary(
  tier: FinancialHealthTier,
  lang: 'ar' | 'fr' = 'ar'
): { title: string; badge: string } {
  const map: Record<FinancialHealthTier, { ar: string; fr: string; badgeAr: string; badgeFr: string }> = {
    prosperous: {
      ar: 'نغمة الفائض المشرقة (وفرة آمنة)',
      fr: 'Mélodie radieuse de surplus',
      badgeAr: 'رنة بهجة',
      badgeFr: 'Sonnerie joie',
    },
    balanced: {
      ar: 'رنة التوازن الهادئة (مسار سليم)',
      fr: 'Carillon serein d’équilibre',
      badgeAr: 'نغمة اطمئنان',
      badgeFr: 'Sonnerie calme',
    },
    moderate: {
      ar: 'نغمة الانتباه المتزن (مراقبة الوتيرة)',
      fr: 'Signal attentif de rythme',
      badgeAr: 'تنبيه لطيف',
      badgeFr: 'Note attentive',
    },
    caution: {
      ar: 'رنة اليقظة والتحذير (اقتراب من السقف)',
      fr: 'Alerte de vigilance (plafond proche)',
      badgeAr: 'رنة تحذير',
      badgeFr: 'Alerte vigilance',
    },
    critical: {
      ar: 'إنذار الحماية المالية العاجل (حالة حرجة)',
      fr: 'Alarme critique de protection',
      badgeAr: 'إنذار عاجل',
      badgeFr: 'Alarme critique',
    },
  };
  const item = map[tier];
  return {
    title: lang === 'ar' ? item.ar : item.fr,
    badge: lang === 'ar' ? item.badgeAr : item.badgeFr,
  };
}

/**
 * 11. Expressive financial-state entry sound / ringtone / alarm when opening or entering the app
 */
export function playFinancialEntrySound(
  tier: FinancialHealthTier,
  options?: { force?: boolean; deferIfBlocked?: boolean; withHaptic?: boolean }
): void {
  const settings = getSoundSettings();
  const force = options?.force ?? false;
  if (!force && (!settings.soundEffects || settings.entryAudioAlerts === false)) {
    return;
  }

  const nowMs = Date.now();
  if (!force && nowMs - lastEntryCueAt < 900) return;

  const deferIfBlocked = options?.deferIfBlocked ?? true;
  const withHaptic = options?.withHaptic ?? true;
  const gf = getProfileGainFactor(settings.soundProfile);

  runOrDeferWithAudioContext((ctx) => {
    const execNow = Date.now();
    if (!force && execNow - lastEntryCueAt < 900) return;
    lastEntryCueAt = execNow;
    if (tier === 'prosperous') {
      // Bright radiant major-9th celebration arpeggio + coin sparkle
      scheduleToneSequence(ctx, [
        { freq: 523.25, offset: 0, dur: 0.16, vol: 0.1 * gf, type: 'triangle' },
        { freq: 659.25, offset: 0.08, dur: 0.16, vol: 0.1 * gf, type: 'triangle' },
        { freq: 783.99, offset: 0.16, dur: 0.18, vol: 0.11 * gf, type: 'triangle' },
        { freq: 987.77, offset: 0.24, dur: 0.2, vol: 0.1 * gf, type: 'sine' },
        { freq: 1046.5, offset: 0.32, dur: 0.26, vol: 0.12 * gf, type: 'sine' },
        { freq: 1567.98, offset: 0.38, dur: 0.22, vol: 0.07 * gf, type: 'sine' },
      ]);
      if (withHaptic) vibratePhone([45, 45, 70, 45, 110], force);
      return;
    }

    if (tier === 'balanced') {
      // Warm calm Moroccan-teal welcome chime
      scheduleToneSequence(ctx, [
        { freq: 392.0, offset: 0, dur: 0.18, vol: 0.095 * gf, type: 'triangle' },
        { freq: 493.88, offset: 0.1, dur: 0.18, vol: 0.1 * gf, type: 'triangle' },
        { freq: 587.33, offset: 0.2, dur: 0.2, vol: 0.1 * gf, type: 'sine' },
        { freq: 783.99, offset: 0.31, dur: 0.28, vol: 0.11 * gf, type: 'sine' },
      ]);
      if (withHaptic) vibratePhone([60, 60, 90], force);
      return;
    }

    if (tier === 'moderate') {
      // Thoughtful attentive motif
      scheduleToneSequence(ctx, [
        { freq: 587.33, offset: 0, dur: 0.16, vol: 0.095 * gf, type: 'triangle' },
        { freq: 698.46, offset: 0.14, dur: 0.15, vol: 0.09 * gf, type: 'triangle' },
        { freq: 659.25, offset: 0.29, dur: 0.24, vol: 0.1 * gf, type: 'sine' },
      ]);
      if (withHaptic) vibratePhone([75, 55, 75], force);
      return;
    }

    if (tier === 'caution') {
      // Vigilant caution double-ring
      scheduleToneSequence(ctx, [
        { freq: 440.0, offset: 0, dur: 0.14, vol: 0.11 * gf, type: 'triangle' },
        { freq: 369.99, offset: 0.14, dur: 0.15, vol: 0.11 * gf, type: 'triangle' },
        { freq: 440.0, offset: 0.34, dur: 0.14, vol: 0.11 * gf, type: 'triangle' },
        { freq: 329.63, offset: 0.48, dur: 0.24, vol: 0.11 * gf, type: 'triangle' },
      ]);
      if (withHaptic) vibratePhone([110, 60, 140], force);
      return;
    }

    // Critical financial protection alarm
    scheduleToneSequence(ctx, [
      { freq: 880.0, offset: 0, dur: 0.12, vol: 0.1 * gf, type: 'sawtooth' },
      { freq: 622.25, offset: 0.13, dur: 0.13, vol: 0.1 * gf, type: 'sawtooth' },
      { freq: 880.0, offset: 0.3, dur: 0.12, vol: 0.11 * gf, type: 'sawtooth' },
      { freq: 622.25, offset: 0.43, dur: 0.13, vol: 0.11 * gf, type: 'sawtooth' },
      { freq: 880.0, offset: 0.6, dur: 0.18, vol: 0.12 * gf, type: 'triangle' },
    ]);
    if (withHaptic) vibratePhone([180, 70, 220, 70, 180], force);
  }, deferIfBlocked);
}

/**
 * 12. Expressive ringtone / alert when dispatching notifications or threshold warnings
 */
export function playNotificationRingtoneByState(params: {
  severity?: 'high' | 'medium' | 'info' | 'success';
  tier?: FinancialHealthTier;
  force?: boolean;
  deferIfBlocked?: boolean;
}): void {
  const settings = getSoundSettings();
  const force = params.force ?? false;
  if (!force && (!settings.soundEffects || settings.notificationAndGuidanceCues === false)) {
    return;
  }

  const nowMs = Date.now();
  if (!force && nowMs - lastNotifCueAt < 500) return;

  const resolvedSeverity: 'high' | 'medium' | 'info' | 'success' =
    params.severity ??
    (params.tier === 'critical'
      ? 'high'
      : params.tier === 'caution'
      ? 'medium'
      : params.tier === 'prosperous'
      ? 'success'
      : 'info');

  const gf = getProfileGainFactor(settings.soundProfile);
  runOrDeferWithAudioContext((ctx) => {
    const execNow = Date.now();
    if (!force && execNow - lastNotifCueAt < 500) return;
    lastNotifCueAt = execNow;
    if (resolvedSeverity === 'high') {
      // Crisp urgent notification bell alarm
      scheduleToneSequence(ctx, [
        { freq: 1046.5, offset: 0, dur: 0.11, vol: 0.12 * gf, type: 'triangle' },
        { freq: 783.99, offset: 0.12, dur: 0.12, vol: 0.12 * gf, type: 'triangle' },
        { freq: 1046.5, offset: 0.28, dur: 0.11, vol: 0.12 * gf, type: 'triangle' },
        { freq: 783.99, offset: 0.4, dur: 0.18, vol: 0.12 * gf, type: 'triangle' },
      ]);
      vibratePhone([160, 70, 200], force);
      return;
    }

    if (resolvedSeverity === 'medium') {
      // Clear warning double-ring
      scheduleToneSequence(ctx, [
        { freq: 783.99, offset: 0, dur: 0.12, vol: 0.11 * gf, type: 'triangle' },
        { freq: 587.33, offset: 0.13, dur: 0.14, vol: 0.11 * gf, type: 'triangle' },
        { freq: 783.99, offset: 0.3, dur: 0.18, vol: 0.1 * gf, type: 'sine' },
      ]);
      vibratePhone([95, 55, 110], force);
      return;
    }

    if (resolvedSeverity === 'success') {
      // Happy notification chime
      scheduleToneSequence(ctx, [
        { freq: 523.25, offset: 0, dur: 0.12, vol: 0.1 * gf, type: 'sine' },
        { freq: 659.25, offset: 0.09, dur: 0.13, vol: 0.11 * gf, type: 'sine' },
        { freq: 1046.5, offset: 0.19, dur: 0.22, vol: 0.12 * gf, type: 'sine' },
      ]);
      vibratePhone([50, 45, 95], force);
      return;
    }

    // Crisp info / payday notification chime
    scheduleToneSequence(ctx, [
      { freq: 659.25, offset: 0, dur: 0.12, vol: 0.1 * gf, type: 'sine' },
      { freq: 987.77, offset: 0.11, dur: 0.22, vol: 0.11 * gf, type: 'sine' },
    ]);
    vibratePhone([55, 45, 75], force);
  }, params.deferIfBlocked ?? false);
}

/**
 * 13. Expressive chime when sending or displaying financial guidance & advice
 */
export function playGuidanceCueSound(
  toneOrTier: GuidanceAudioTone | FinancialHealthTier = 'advice',
  options?: { force?: boolean; deferIfBlocked?: boolean }
): void {
  const settings = getSoundSettings();
  const force = options?.force ?? false;
  if (!force && (!settings.soundEffects || settings.notificationAndGuidanceCues === false)) {
    return;
  }

  const nowMs = Date.now();
  if (!force && nowMs - lastGuidanceCueAt < 450) return;

  const tone: GuidanceAudioTone =
    toneOrTier === 'prosperous'
      ? 'positive'
      : toneOrTier === 'balanced'
      ? 'advice'
      : toneOrTier === 'moderate'
      ? 'warning'
      : toneOrTier === 'caution' || toneOrTier === 'critical'
      ? 'urgent'
      : toneOrTier;

  const gf = getProfileGainFactor(settings.soundProfile);
  runOrDeferWithAudioContext((ctx) => {
    const execNow = Date.now();
    if (!force && execNow - lastGuidanceCueAt < 450) return;
    lastGuidanceCueAt = execNow;
    if (tone === 'positive') {
      scheduleToneSequence(ctx, [
        { freq: 783.99, offset: 0, dur: 0.12, vol: 0.09 * gf, type: 'sine' },
        { freq: 987.77, offset: 0.09, dur: 0.13, vol: 0.1 * gf, type: 'sine' },
        { freq: 1174.66, offset: 0.18, dur: 0.22, vol: 0.1 * gf, type: 'sine' },
      ]);
      vibratePhone([45, 45, 75], force);
      return;
    }

    if (tone === 'advice') {
      scheduleToneSequence(ctx, [
        { freq: 659.25, offset: 0, dur: 0.13, vol: 0.09 * gf, type: 'triangle' },
        { freq: 880.0, offset: 0.11, dur: 0.22, vol: 0.1 * gf, type: 'sine' },
      ]);
      vibratePhone([50, 45, 65], force);
      return;
    }

    if (tone === 'warning') {
      scheduleToneSequence(ctx, [
        { freq: 698.46, offset: 0, dur: 0.11, vol: 0.095 * gf, type: 'triangle' },
        { freq: 587.33, offset: 0.11, dur: 0.13, vol: 0.095 * gf, type: 'triangle' },
        { freq: 698.46, offset: 0.25, dur: 0.18, vol: 0.09 * gf, type: 'sine' },
      ]);
      vibratePhone([80, 50, 95], force);
      return;
    }

    // urgent guidance cue
    scheduleToneSequence(ctx, [
      { freq: 880.0, offset: 0, dur: 0.11, vol: 0.11 * gf, type: 'triangle' },
      { freq: 698.46, offset: 0.12, dur: 0.12, vol: 0.11 * gf, type: 'triangle' },
      { freq: 587.33, offset: 0.24, dur: 0.22, vol: 0.11 * gf, type: 'triangle' },
    ]);
    vibratePhone([110, 55, 130], force);
  }, options?.deferIfBlocked ?? false);
}

// -------------------------------------------------------------
// TV News & Programs Channel Broadcast Stingers
// -------------------------------------------------------------

export function playTvBroadcastChime(
  tone: 'breaking' | 'bulletin' | 'program' = 'bulletin',
  force = false
): void {
  const settings = getSoundSettings();
  if (!force && !settings.soundEffects) return;

  runOrDeferWithAudioContext((ctx) => {
    if (tone === 'breaking') {
      scheduleToneSequence(ctx, [
        { freq: 880.0, offset: 0, dur: 0.08, vol: 0.11, type: 'triangle' },
        { freq: 1174.66, offset: 0.085, dur: 0.08, vol: 0.11, type: 'triangle' },
        { freq: 880.0, offset: 0.175, dur: 0.08, vol: 0.11, type: 'triangle' },
        { freq: 1318.51, offset: 0.27, dur: 0.26, vol: 0.12, type: 'sine' },
      ]);
      vibratePhone([75, 45, 95], force);
      return;
    }

    if (tone === 'program') {
      scheduleToneSequence(ctx, [
        { freq: 523.25, offset: 0, dur: 0.1, vol: 0.09, type: 'sine' },
        { freq: 659.25, offset: 0.09, dur: 0.1, vol: 0.09, type: 'sine' },
        { freq: 783.99, offset: 0.18, dur: 0.12, vol: 0.095, type: 'sine' },
        { freq: 1046.5, offset: 0.29, dur: 0.22, vol: 0.1, type: 'triangle' },
      ]);
      vibratePhone([40, 35, 65], force);
      return;
    }

    // Standard financial news bulletin chime
    scheduleToneSequence(ctx, [
      { freq: 587.33, offset: 0, dur: 0.09, vol: 0.095, type: 'triangle' },
      { freq: 783.99, offset: 0.09, dur: 0.09, vol: 0.1, type: 'triangle' },
      { freq: 987.77, offset: 0.18, dur: 0.11, vol: 0.1, type: 'sine' },
      { freq: 1174.66, offset: 0.29, dur: 0.24, vol: 0.11, type: 'sine' },
    ]);
    vibratePhone([45, 40, 70], force);
  }, false);
}

// -------------------------------------------------------------
// Voice Speech Synthesis (TTS)
// -------------------------------------------------------------

export interface SpeakCallbacks {
  onChunkStart?: (chunkText: string, chunkIndex: number, totalChunks: number) => void;
  onWordBoundary?: (wordText: string) => void;
  onUnsupportedOrBlocked?: (reason: string) => void;
  skipVisualFallbackOnBlocked?: boolean;
}

let speechSessionId = 0;
let activeWatchdogTimer: number | null = null;
let activeFallbackTimer: number | null = null;
let activeFallbackInterval: number | null = null;
let activeStarterTimer: number | null = null;
let activeVoiceCleanup: (() => void) | null = null;
let activeSpeakingFlag = false;

function clearSpeechTimers(): void {
  if (typeof window === 'undefined') return;
  if (activeWatchdogTimer !== null) {
    window.clearTimeout(activeWatchdogTimer);
    activeWatchdogTimer = null;
  }
  if (activeFallbackTimer !== null) {
    window.clearTimeout(activeFallbackTimer);
    activeFallbackTimer = null;
  }
  if (activeFallbackInterval !== null) {
    window.clearInterval(activeFallbackInterval);
    activeFallbackInterval = null;
  }
  if (activeStarterTimer !== null) {
    window.clearTimeout(activeStarterTimer);
    activeStarterTimer = null;
  }
  if (activeVoiceCleanup) {
    activeVoiceCleanup();
    activeVoiceCleanup = null;
  }
}

export function stopSpeaking(): void {
  speechSessionId += 1;
  activeSpeakingFlag = false;
  clearSpeechTimers();
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {}
  }
}

export function isSpeaking(): boolean {
  if (activeSpeakingFlag) return true;
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    return window.speechSynthesis.speaking;
  }
  return false;
}

function splitSpeechChunks(cleanText: string, maxChunkLength = 165): string[] {
  const sentences = cleanText
    .split(/(?<=[.!؟?\n؛;:،,])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (sentences.length === 0) return [cleanText];

  const chunks: string[] = [];
  let buffer = '';

  const pushWrapped = (piece: string) => {
    const words = piece.split(/\s+/).filter(Boolean);
    let line = '';
    for (const w of words) {
      if ((line + ' ' + w).trim().length <= maxChunkLength) {
        line = (line + ' ' + w).trim();
      } else {
        if (line) chunks.push(line);
        line = w;
      }
    }
    if (line) chunks.push(line);
  };

  for (const sentence of sentences) {
    if (sentence.length > maxChunkLength) {
      if (buffer) {
        chunks.push(buffer);
        buffer = '';
      }
      pushWrapped(sentence);
    } else if ((buffer + ' ' + sentence).trim().length <= maxChunkLength) {
      buffer = (buffer + ' ' + sentence).trim();
    } else {
      if (buffer) chunks.push(buffer);
      buffer = sentence;
    }
  }
  if (buffer) chunks.push(buffer);

  return chunks.length > 0 ? chunks : [cleanText];
}

export function speakText(
  text: string,
  lang: 'ar' | 'fr' = 'ar',
  onEnd?: () => void,
  force = false,
  callbacks?: SpeakCallbacks
): void {
  const settings = getSoundSettings();
  if (!settings.voiceReading && !force) {
    onEnd?.();
    return;
  }

  // Stop any previous speech session and establish a new session token
  stopSpeaking();
  const currentSession = ++speechSessionId;

  // Clean markdown symbols and emojis for smooth pronunciation
  const cleanText = String(text || '')
    .replace(/[*#_`~>|[\]]/g, ' ')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleanText) {
    onEnd?.();
    return;
  }

  const chunks = splitSpeechChunks(cleanText, 165);

  const finishSession = () => {
    if (currentSession !== speechSessionId) return;
    activeSpeakingFlag = false;
    clearSpeechTimers();
    onEnd?.();
  };

  const runVisualSpeechFallback = (startIdx: number, reason: string) => {
    if (currentSession !== speechSessionId) return;
    callbacks?.onUnsupportedOrBlocked?.(reason);
    activeSpeakingFlag = true;
    let idx = startIdx;

    const advanceFallbackChunk = () => {
      if (currentSession !== speechSessionId) return;
      if (idx >= chunks.length) {
        finishSession();
        return;
      }
      const chunk = chunks[idx];
      callbacks?.onChunkStart?.(chunk, idx, chunks.length);
      clearSpeechTimers();
      activeFallbackInterval = window.setInterval(() => {
        if (currentSession !== speechSessionId) {
          clearSpeechTimers();
          return;
        }
        callbacks?.onWordBoundary?.('');
      }, 210);
      const durationMs = Math.min(5200, Math.max(1500, chunk.length * 52));
      idx += 1;
      activeFallbackTimer = window.setTimeout(advanceFallbackChunk, durationMs);
    };

    advanceFallbackChunk();
  };

  if (typeof window === 'undefined' || !('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') {
    runVisualSpeechFallback(0, 'unsupported');
    return;
  }

  try {
    activeSpeakingFlag = true;

    const pickVoice = (): SpeechSynthesisVoice | undefined => {
      const voices = window.speechSynthesis.getVoices();
      if (!voices || voices.length === 0) return undefined;
      const targetPrefix = lang === 'ar' ? 'ar' : 'fr';
      if (lang === 'ar') {
        return (
          voices.find((v) => v.lang.toLowerCase() === 'ar-ma') ||
          voices.find((v) => v.lang.toLowerCase().startsWith('ar') && v.lang.toUpperCase().includes('MA')) ||
          voices.find((v) => v.lang.toLowerCase().startsWith('ar') && v.lang.toUpperCase().includes('SA')) ||
          voices.find((v) => v.lang.toLowerCase().startsWith('ar'))
        );
      }
      return (
        voices.find(
          (v) => v.lang.toLowerCase().startsWith(targetPrefix) && v.lang.toUpperCase().includes('FR')
        ) || voices.find((v) => v.lang.toLowerCase().startsWith(targetPrefix))
      );
    };

    const speakChunkAt = (chunkIdx: number) => {
      if (currentSession !== speechSessionId) return;
      if (chunkIdx >= chunks.length) {
        finishSession();
        return;
      }

      const chunk = chunks[chunkIdx];
      callbacks?.onChunkStart?.(chunk, chunkIdx, chunks.length);

      const matchedVoice = pickVoice();
      const utterance = new SpeechSynthesisUtterance(chunk);
      utterance.lang = matchedVoice?.lang || (lang === 'ar' ? 'ar-SA' : 'fr-FR');
      const baseRate = lang === 'ar' ? 0.96 : 1.0;
      const rateMultiplier =
        settings.voiceRate === 'slow' ? 0.84 : settings.voiceRate === 'fast' ? 1.18 : 1.0;
      utterance.rate = Number((baseRate * rateMultiplier).toFixed(2));
      utterance.pitch =
        settings.voicePitch === 'calm' ? 0.94 : settings.voicePitch === 'bright' ? 1.1 : 1.02;

      if (matchedVoice) {
        utterance.voice = matchedVoice;
      }

      let chunkSettled = false;
      const settleAndNext = () => {
        if (chunkSettled || currentSession !== speechSessionId) return;
        chunkSettled = true;
        clearSpeechTimers();
        speakChunkAt(chunkIdx + 1);
      };

      utterance.onboundary = (ev) => {
        if (currentSession !== speechSessionId) return;
        const word = typeof ev.charIndex === 'number' ? chunk.slice(ev.charIndex, ev.charIndex + (ev.charLength || 6)) : '';
        callbacks?.onWordBoundary?.(word);
      };

      utterance.onend = settleAndNext;

      utterance.onerror = (event: SpeechSynthesisErrorEvent) => {
        if (chunkSettled || currentSession !== speechSessionId) return;
        chunkSettled = true;
        clearSpeechTimers();
        const errCode = event?.error || 'error';
        if (errCode === 'interrupted' || errCode === 'canceled') {
          return;
        }
        // If voice/autoplay is blocked or unavailable on this browser, keep visual speech alive cleanly unless skipped
        if (errCode === 'not-allowed' && callbacks?.skipVisualFallbackOnBlocked) {
          callbacks.onUnsupportedOrBlocked?.(errCode);
          finishSession();
          return;
        }
        if (errCode === 'not-allowed' || errCode === 'synthesis-unavailable' || errCode === 'voice-unavailable' || errCode === 'audio-hardware') {
          runVisualSpeechFallback(chunkIdx, errCode);
          return;
        }
        speakChunkAt(chunkIdx + 1);
      };

      // Safety watchdog in case a browser silently drops `onend`
      const maxChunkMs = Math.max(7000, chunk.length * 145);
      clearSpeechTimers();
      activeWatchdogTimer = window.setTimeout(settleAndNext, maxChunkMs);

      try {
        if (window.speechSynthesis.paused) {
          window.speechSynthesis.resume();
        }
      } catch {}

      window.speechSynthesis.speak(utterance);
    };

    const existingVoices = window.speechSynthesis.getVoices();
    if (existingVoices.length === 0 && 'onvoiceschanged' in window.speechSynthesis) {
      let started = false;
      const cleanupVoicesListener = () => {
        try {
          window.speechSynthesis.removeEventListener('voiceschanged', startNow);
        } catch {}
      };
      const startNow = () => {
        cleanupVoicesListener();
        if (activeVoiceCleanup === cleanupVoicesListener) {
          activeVoiceCleanup = null;
        }
        if (activeStarterTimer !== null) {
          window.clearTimeout(activeStarterTimer);
          activeStarterTimer = null;
        }
        if (started || currentSession !== speechSessionId) return;
        started = true;
        speakChunkAt(0);
      };
      activeVoiceCleanup = cleanupVoicesListener;
      window.speechSynthesis.addEventListener('voiceschanged', startNow);
      activeStarterTimer = window.setTimeout(startNow, 220);
    } else {
      speakChunkAt(0);
    }
  } catch (e) {
    console.warn('Speech synthesis error:', e);
    runVisualSpeechFallback(0, 'exception');
  }
}

// -------------------------------------------------------------
// Smart Spoken Financial Briefings (الموجز الصوتي الذكي)
// -------------------------------------------------------------

export function buildSmartFinancialBriefing(
  budget: MonthBudget,
  lang: 'ar' | 'fr' = 'ar',
  targetSavingsRate = 20
): string {
  const monthLabel = getMonthLabel(budget.year, budget.month, lang);
  const totalResources = getBudgetTotalResources(budget);
  const totalSpent = calculateTotalSpent(budget.expenses);
  const remaining = Math.round(getBudgetRemainingBalance(budget));
  const countdown = getFinancialCountdown(budget, lang);
  const elapsedDays = countdown.isPastMonth
    ? Math.max(1, countdown.totalDaysInMonth)
    : countdown.isFutureMonth
    ? 1
    : Math.max(1, countdown.totalDaysInMonth - countdown.daysRemainingInMonth);
  const actualDailyBurn = Math.round(totalSpent / elapsedDays);
  const safeDaily =
    countdown.daysRemainingInMonth > 0
      ? Math.round(remaining / countdown.daysRemainingInMonth)
      : remaining;

  const { activeWeek } = getActiveFinancialWeek(budget, lang);
  const foodItem =
    budget.items.find((i) => i.isWeeklyFood) ||
    budget.items.find(
      (i) => i.name.includes('التغذية') || i.name.toLowerCase().includes('alimentation')
    );
  const foodTotal = foodItem ? foodItem.allocatedAmount : 2000;
  const fallbackSplit = splitTotalEvenlyInto4(foodTotal);
  const wkAlloc =
    foodItem?.weeklyAllocation?.[activeWeek.weekNumber - 1] ??
    fallbackSplit[activeWeek.weekNumber - 1] ??
    500;
  const wkSpent = budget.expenses
    .filter((e) => {
      const wk = e.weekNumber || resolveExpenseWeekNumber(e.date, budget);
      return wk === activeWeek.weekNumber && isFoodExpense(e, foodItem, budget.items);
    })
    .reduce((s, e) => s + (Number(e.amount) || 0), 0);
  const wkRemaining = Math.round(wkAlloc - wkSpent);

  const unpaidFixed = budget.items.filter(
    (i) =>
      !i.isPaid &&
      !i.isWeeklyFood &&
      (i.expenseType === 'fixed' || i.category === 'essentials' || i.category === 'debts_savings')
  );
  const whiteStats = computeWhiteDaysAndStreak(budget);
  const openTotals = calculateOpenClassificationTotals(budget, [], lang);
  const projectedSavingsPct =
    totalResources > 0 ? Math.round(((totalResources - actualDailyBurn * countdown.totalDaysInMonth) / totalResources) * 100) : 0;

  if (lang === 'ar') {
    const parts: string[] = [
      `الموجز المالي الذكي لشهر ${monthLabel}.`,
      remaining >= 0
        ? `رصيدك المتاح حالياً هو ${remaining} درهم، بعد صرف ${Math.round(totalSpent)} درهم من أصل ${Math.round(totalResources)} درهم.`
        : `تنبيه مهم: مجموع المصاريف تجاوز الرصيد المتاح بمقدار ${Math.abs(remaining)} درهم.`,
      countdown.daysRemainingInMonth > 0
        ? `وتيرة الصرف اليومية هي ${actualDailyBurn} درهم في اليوم، بينما السقف اليومي الآمن لبقية الشهر هو ${Math.max(0, safeDaily)} درهم خلال ${countdown.daysRemainingInMonth} يوماً متبقية.`
        : `انتهت أيام الدورة المالية لهذا الشهر.`,
      wkRemaining >= 0
        ? `في التغذية للأسبوع ${activeWeek.weekNumber}، يتبقى لديك ${wkRemaining} درهم من مخصص ${Math.round(wkAlloc)} درهم.`
        : `مصاريف التغذية للأسبوع ${activeWeek.weekNumber} تجاوزت مخصصها بمقدار ${Math.abs(wkRemaining)} درهم.`,
    ];
    if (openTotals.directUnlinkedCount > 0) {
      parts.push(
        `كما سجلت ${openTotals.directUnlinkedCount} مصروفاً مباشراً خارج الأظرفة بمجموع ${Math.round(openTotals.directUnlinkedSpent)} درهم دون التأثير على أرصدة الأظرفة.`
      );
    }
    if (unpaidFixed.length > 0) {
      parts.push(`لديك ${unpaidFixed.length} بنود أساسية أو ثابتة بانتظار التأشير على أدائها.`);
    } else {
      parts.push(`جميع البنود الثابتة مؤداة ومنظمة بشكل ممتاز.`);
    }
    if (whiteStats.whiteDaysCount > 0) {
      parts.push(`سجلت ${whiteStats.whiteDaysCount} يوماً أبيض بدون مصاريف في هذا الشهر.`);
    }
    if (projectedSavingsPct >= targetSavingsRate) {
      parts.push(`أنت في المسار الصحيح لتحقيق هدف الادخار البالغ ${targetSavingsRate} في المائة.`);
    } else {
      parts.push(`لبلوغ هدف الادخار ${targetSavingsRate} في المائة، حاول تقليص المصاريف غير الضرورية خلال الأيام القادمة.`);
    }
    return parts.join(' ');
  }

  const partsFr: string[] = [
    `Point budgétaire intelligent pour ${monthLabel}.`,
    remaining >= 0
      ? `Votre solde disponible est de ${remaining} dirhams, avec ${Math.round(totalSpent)} dirhams dépensés sur un total de ${Math.round(totalResources)} dirhams.`
      : `Attention : vos dépenses dépassent vos ressources de ${Math.abs(remaining)} dirhams.`,
    countdown.daysRemainingInMonth > 0
      ? `Votre rythme quotidien est de ${actualDailyBurn} dirhams par jour, pour un plafond sûr restant de ${Math.max(0, safeDaily)} dirhams sur ${countdown.daysRemainingInMonth} jours.`
      : `Le cycle financier du mois est terminé.`,
    wkRemaining >= 0
      ? `Pour la semaine alimentaire ${activeWeek.weekNumber}, il vous reste ${wkRemaining} dirhams.`
      : `Le budget alimentaire de la semaine ${activeWeek.weekNumber} est dépassé de ${Math.abs(wkRemaining)} dirhams.`,
  ];
  if (openTotals.directUnlinkedCount > 0) {
    partsFr.push(
      `Vous avez ${openTotals.directUnlinkedCount} dépenses directes sans enveloppe pour ${Math.round(openTotals.directUnlinkedSpent)} dirhams.`
    );
  }
  if (unpaidFixed.length > 0) {
    partsFr.push(`Vous avez ${unpaidFixed.length} charge fixe à régler.`);
  }
  if (whiteStats.whiteDaysCount > 0) {
    partsFr.push(`Vous avez réussi ${whiteStats.whiteDaysCount} jours sans dépense ce mois-ci.`);
  }
  if (projectedSavingsPct >= targetSavingsRate) {
    partsFr.push(`Vous êtes sur la bonne trajectoire pour atteindre votre objectif d'épargne de ${targetSavingsRate} pour cent.`);
  }
  return partsFr.join(' ');
}

export function buildAnnualAnalyticsBriefing(
  params: {
    selectedYear: number;
    activeMonthsCount: number;
    totalAnnualSalary: number;
    totalAnnualSpent: number;
    averageSavingsRate: number;
    targetSavingsRate: number;
    healthScore: number;
    runwayDays: number;
    directUnlinkedSpent?: number;
    fromEnvelopesSpent?: number;
    topNatureLabel?: string;
    topNatureSpent?: number;
  },
  lang: 'ar' | 'fr' = 'ar'
): string {
  const {
    selectedYear,
    activeMonthsCount,
    totalAnnualSalary,
    totalAnnualSpent,
    averageSavingsRate,
    targetSavingsRate,
    healthScore,
    runwayDays,
    directUnlinkedSpent = 0,
    fromEnvelopesSpent = 0,
    topNatureLabel,
    topNatureSpent = 0,
  } = params;
  const netSurplus = Math.round(totalAnnualSalary - totalAnnualSpent);

  if (lang === 'ar') {
    const parts = [
      `ملخص التحليلات السنوية لسنة ${selectedYear} عبر ${activeMonthsCount} شهراً مسجلاً.`,
      `مجموع المداخيل بلغ ${Math.round(totalAnnualSalary)} درهم، ومجموع المصاريف ${Math.round(totalAnnualSpent)} درهم.`,
      netSurplus >= 0
        ? `الفائض الصافي المتراكم هو ${netSurplus} درهم.`
        : `يوجد عجز سنوي تراكمي قدره ${Math.abs(netSurplus)} درهم.`,
    ];
    if (totalAnnualSpent > 0 && (directUnlinkedSpent > 0 || fromEnvelopesSpent > 0)) {
      parts.push(
        `تم صرف ${Math.round(fromEnvelopesSpent)} درهم عبر الأظرفة و${Math.round(directUnlinkedSpent)} درهم كمصاريف مباشرة بدون ظرف.`
      );
    }
    if (topNatureLabel && topNatureSpent > 0) {
      parts.push(`أعلى توجه صرف في السنة كان في ${topNatureLabel} بمبلغ ${Math.round(topNatureSpent)} درهم.`);
    }
    parts.push(
      `معدل الادخار السنوي الحالي هو ${averageSavingsRate} في المائة مقارنة بالهدف المحدد البالغ ${targetSavingsRate} في المائة.`,
      `مؤشر الصحة المالية الشامل سجل ${healthScore} من 100، وتغطية الأمان المالي تكفي لحوالي ${runwayDays} يوماً.`
    );
    return parts.join(' ');
  }

  const partsFr = [
    `Résumé analytique pour l'année ${selectedYear} sur ${activeMonthsCount} mois enregistrés.`,
    `Revenus cumulés : ${Math.round(totalAnnualSalary)} dirhams, dépenses : ${Math.round(totalAnnualSpent)} dirhams.`,
    netSurplus >= 0
      ? `Surplus net cumulé : ${netSurplus} dirhams.`
      : `Déficit cumulé de ${Math.abs(netSurplus)} dirhams.`,
  ];
  if (totalAnnualSpent > 0 && (directUnlinkedSpent > 0 || fromEnvelopesSpent > 0)) {
    partsFr.push(
      `Dépenses sur enveloppes : ${Math.round(fromEnvelopesSpent)} dirhams, et dépenses directes : ${Math.round(directUnlinkedSpent)} dirhams.`
    );
  }
  if (topNatureLabel && topNatureSpent > 0) {
    partsFr.push(`La catégorie principale de dépenses est ${topNatureLabel} avec ${Math.round(topNatureSpent)} dirhams.`);
  }
  partsFr.push(
    `Taux d'épargne moyen : ${averageSavingsRate} pour cent pour un objectif de ${targetSavingsRate} pour cent.`,
    `Indice de santé financière : ${healthScore} sur 100, avec une autonomie estimée de ${runwayDays} jours.`
  );
  return partsFr.join(' ');
}
