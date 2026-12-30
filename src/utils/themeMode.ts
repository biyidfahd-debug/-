import { ThemeMode, ThemePreference, DEFAULT_THEME_PREFERENCE } from '../types/budget';
import { Language } from '../i18n/translations';

/**
 * Parse an 'HH:mm' string into minutes since midnight (0..1439).
 */
export function parseTimeToMinutes(timeStr: string, fallbackMinutes: number): number {
  if (!timeStr || typeof timeStr !== 'string') return fallbackMinutes;
  const parts = timeStr.split(':');
  if (parts.length !== 2) return fallbackMinutes;
  const hh = Number(parts[0]);
  const mm = Number(parts[1]);
  if (!Number.isFinite(hh) || !Number.isFinite(mm)) return fallbackMinutes;
  const clampedH = Math.max(0, Math.min(23, Math.floor(hh)));
  const clampedM = Math.max(0, Math.min(59, Math.floor(mm)));
  return clampedH * 60 + clampedM;
}

/**
 * Checks whether `now` falls inside the configured night window [nightStartTime, nightEndTime).
 * Handles overnight wrap-around (e.g. 19:00 -> 06:30) as well as same-day windows.
 */
export function isWithinNightSchedule(
  nightStartTime: string,
  nightEndTime: string,
  now: Date = new Date()
): boolean {
  const startMin = parseTimeToMinutes(nightStartTime, 19 * 60);
  const endMin = parseTimeToMinutes(nightEndTime, 6 * 60 + 30);
  const currentMin = now.getHours() * 60 + now.getMinutes();

  if (startMin === endMin) return false;
  if (startMin > endMin) {
    // Overnight window: e.g. 19:00 to 06:30
    return currentMin >= startMin || currentMin < endMin;
  }
  // Same-day window
  return currentMin >= startMin && currentMin < endMin;
}

/**
 * Resolves the effective dark mode boolean from user preference, OS media query, and current clock.
 */
export function resolveEffectiveDarkMode(
  pref: ThemePreference,
  systemPrefersDark: boolean,
  now: Date = new Date()
): boolean {
  if (pref.mode === 'dark') return true;
  if (pref.mode === 'light') return false;
  // pref.mode === 'auto'
  if (pref.autoStrategy === 'schedule') {
    return isWithinNightSchedule(pref.nightStartTime, pref.nightEndTime, now);
  }
  return systemPrefersDark;
}

/**
 * Cycles theme mode cleanly: auto -> light -> dark -> auto.
 */
export function getNextThemeMode(current: ThemeMode): ThemeMode {
  if (current === 'auto') return 'light';
  if (current === 'light') return 'dark';
  return 'auto';
}

/**
 * Sanitizes any untrusted stored object into a valid ThemePreference.
 */
export function sanitizeThemePreference(raw: unknown): ThemePreference {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_THEME_PREFERENCE };
  const obj = raw as Record<string, unknown>;
  const mode: ThemeMode =
    obj.mode === 'light' || obj.mode === 'dark' || obj.mode === 'auto'
      ? obj.mode
      : DEFAULT_THEME_PREFERENCE.mode;
  const autoStrategy =
    obj.autoStrategy === 'schedule' || obj.autoStrategy === 'system'
      ? obj.autoStrategy
      : DEFAULT_THEME_PREFERENCE.autoStrategy;
  const nightStartTime =
    typeof obj.nightStartTime === 'string' && /^\d{2}:\d{2}$/.test(obj.nightStartTime)
      ? obj.nightStartTime
      : DEFAULT_THEME_PREFERENCE.nightStartTime;
  const nightEndTime =
    typeof obj.nightEndTime === 'string' && /^\d{2}:\d{2}$/.test(obj.nightEndTime)
      ? obj.nightEndTime
      : DEFAULT_THEME_PREFERENCE.nightEndTime;

  return { mode, autoStrategy, nightStartTime, nightEndTime };
}

/**
 * Human-readable status string for TopBar tooltips, SidebarMenu, and SettingsModal.
 */
export function getThemeModeStatusLabel(
  pref: ThemePreference,
  effectiveDark: boolean,
  lang: Language
): string {
  if (pref.mode === 'auto') {
    if (pref.autoStrategy === 'schedule') {
      return lang === 'ar'
        ? `داكن تلقائي (${pref.nightStartTime}–${pref.nightEndTime}) · ${effectiveDark ? 'داكن الآن' : 'فاتح الآن'}`
        : `Auto horaire (${pref.nightStartTime}–${pref.nightEndTime}) · ${effectiveDark ? 'Sombre' : 'Clair'}`;
    }
    return lang === 'ar'
      ? `تلقائي حسب الجهاز · ${effectiveDark ? 'داكن الآن' : 'فاتح الآن'}`
      : `Auto système · ${effectiveDark ? 'Sombre' : 'Clair'}`;
  }
  if (pref.mode === 'dark') {
    return lang === 'ar' ? 'الوضع الداكن (يدوي)' : 'Mode sombre (manuel)';
  }
  return lang === 'ar' ? 'الوضع الفاتح (يدوي)' : 'Mode clair (manuel)';
}
