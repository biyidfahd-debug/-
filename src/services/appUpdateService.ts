import { registerSW } from 'virtual:pwa-register';

export type AppUpdateStatus =
  | 'idle'
  | 'checking'
  | 'up_to_date'
  | 'update_available'
  | 'updating'
  | 'offline'
  | 'error';

export interface AppUpdateState {
  currentVersion: string;
  currentBuildId: string;
  availableVersion: string | null;
  availableBuildId: string | null;
  needRefresh: boolean;
  swWaiting: boolean;
  offlineReady: boolean;
  isChecking: boolean;
  isUpdating: boolean;
  autoCheckEnabled: boolean;
  lastCheckedAt: string | null;
  status: AppUpdateStatus;
  errorMessage: string | null;
  dismissedBuildKey: string | null;
}

const AUTO_CHECK_STORAGE_KEY = 'mizaniyati_auto_check_updates_v1';
const PASSIVE_CHECK_THROTTLE_MS = 3 * 60 * 1000;
const PERIODIC_CHECK_INTERVAL_MS = 15 * 60 * 1000;

const CURRENT_VERSION: string =
  typeof __APP_VERSION__ !== 'undefined' && __APP_VERSION__ ? __APP_VERSION__ : '2.4.0';
const CURRENT_BUILD_ID: string =
  typeof __APP_BUILD_ID__ !== 'undefined' && __APP_BUILD_ID__ ? __APP_BUILD_ID__ : 'dev';

function loadAutoCheckPref(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const raw = window.localStorage.getItem(AUTO_CHECK_STORAGE_KEY);
    if (raw === null) return true;
    return raw !== 'false';
  } catch {
    return true;
  }
}

let state: AppUpdateState = {
  currentVersion: CURRENT_VERSION,
  currentBuildId: CURRENT_BUILD_ID,
  availableVersion: null,
  availableBuildId: null,
  needRefresh: false,
  swWaiting: false,
  offlineReady: false,
  isChecking: false,
  isUpdating: false,
  autoCheckEnabled: loadAutoCheckPref(),
  lastCheckedAt: null,
  status: 'idle',
  errorMessage: null,
  dismissedBuildKey: null,
};

const listeners = new Set<(next: AppUpdateState) => void>();
let isInitialized = false;
let swRegistration: ServiceWorkerRegistration | null = null;
let updateSWFn: ((reloadPage?: boolean) => Promise<void>) | null = null;
let isApplyingUpdate = false;
let hasReloadedAfterControl = false;
let lastPassiveCheckAt = 0;
let periodicTimer: number | null = null;
let activeCheckPromise: Promise<AppUpdateState> | null = null;

function emit(patch: Partial<AppUpdateState>) {
  state = { ...state, ...patch };
  listeners.forEach((listener) => {
    try {
      listener(state);
    } catch {
      // Ignore subscriber errors
    }
  });
}

export function getAppUpdateState(): AppUpdateState {
  return state;
}

export function subscribeAppUpdateState(listener: (next: AppUpdateState) => void): () => void {
  listeners.add(listener);
  listener(state);
  return () => {
    listeners.delete(listener);
  };
}

export function getUpdateBuildKey(s: AppUpdateState = state): string {
  return `${s.availableVersion || s.currentVersion}|${s.availableBuildId || (s.swWaiting ? 'sw-waiting' : s.currentBuildId)}`;
}

export function dismissUpdateBannerForCurrentBuild(): void {
  emit({ dismissedBuildKey: getUpdateBuildKey(state) });
}

export function setAutoCheckUpdatesEnabled(enabled: boolean): void {
  try {
    window.localStorage.setItem(AUTO_CHECK_STORAGE_KEY, enabled ? 'true' : 'false');
  } catch {
    // Ignore storage errors
  }
  emit({ autoCheckEnabled: enabled });
  if (enabled) {
    void checkForAppUpdates(false);
  }
}

interface RemoteVersionPayload {
  version: string;
  buildId: string;
  source: 'manifest' | 'api';
}

async function fetchRemoteVersionManifest(): Promise<RemoteVersionPayload | null> {
  const cacheBust = `t=${Date.now()}`;
  const candidates: Array<{ url: string; source: 'manifest' | 'api' }> = [
    { url: `/app-version.json?${cacheBust}`, source: 'manifest' },
    { url: `/api/app-version?${cacheBust}`, source: 'api' },
  ];

  for (const candidate of candidates) {
    try {
      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 5000);
      const res = await fetch(candidate.url, {
        method: 'GET',
        cache: 'no-store',
        headers: {
          'Cache-Control': 'no-cache, no-store, must-revalidate',
          Pragma: 'no-cache',
        },
        signal: controller.signal,
      });
      window.clearTimeout(timeoutId);

      if (!res.ok) continue;
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) continue;

      const data = await res.json();
      if (data && typeof data.version === 'string' && typeof data.buildId === 'string') {
        return {
          version: data.version.trim(),
          buildId: data.buildId.trim(),
          source: candidate.source,
        };
      }
    } catch {
      // Try next endpoint
    }
  }

  return null;
}

export async function checkForAppUpdates(manual = false): Promise<AppUpdateState> {
  if (activeCheckPromise) {
    return activeCheckPromise;
  }

  activeCheckPromise = (async () => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      const nowIso = new Date().toISOString();
      emit({
        isChecking: false,
        lastCheckedAt: nowIso,
        status: state.needRefresh ? 'update_available' : 'offline',
        errorMessage: null,
      });
      return state;
    }

    emit({
      isChecking: true,
      status: 'checking',
      errorMessage: null,
    });

    let swHasWaiting = Boolean(swRegistration?.waiting) || state.swWaiting;

    // 1. Trigger Service Worker update check if registered
    if (swRegistration) {
      try {
        await swRegistration.update();
        if (swRegistration.waiting) {
          swHasWaiting = true;
        }
      } catch {
        // Ignore restricted SW environment failures
      }
    }

    // 2. Fetch fresh version manifest directly from network (NetworkOnly / no-store)
    const remote = await fetchRemoteVersionManifest();
    const checkedAt = new Date().toISOString();

    let versionChanged = false;
    let nextAvailableVersion: string | null = state.availableVersion;
    let nextAvailableBuildId: string | null = state.availableBuildId;

    if (remote) {
      const versionDiffers = remote.version !== CURRENT_VERSION;
      const buildDiffers =
        remote.source === 'manifest'
          ? remote.buildId !== CURRENT_BUILD_ID
          : !import.meta.env.DEV && remote.buildId !== CURRENT_BUILD_ID;

      if (versionDiffers || buildDiffers) {
        versionChanged = true;
        nextAvailableVersion = remote.version;
        nextAvailableBuildId = remote.buildId;
      } else {
        nextAvailableVersion = remote.version;
        nextAvailableBuildId = remote.buildId;
      }
    }

    const foundUpdate = swHasWaiting || versionChanged;

    if (foundUpdate) {
      const nextKey = `${nextAvailableVersion || CURRENT_VERSION}|${nextAvailableBuildId || (swHasWaiting ? 'sw-waiting' : CURRENT_BUILD_ID)}`;
      const shouldResetDismiss =
        manual || (state.dismissedBuildKey !== null && state.dismissedBuildKey !== nextKey);

      emit({
        isChecking: false,
        needRefresh: true,
        swWaiting: swHasWaiting,
        availableVersion: nextAvailableVersion || CURRENT_VERSION,
        availableBuildId: nextAvailableBuildId,
        lastCheckedAt: checkedAt,
        status: 'update_available',
        errorMessage: null,
        dismissedBuildKey: shouldResetDismiss ? null : state.dismissedBuildKey,
      });
    } else if (!remote && !swRegistration && manual) {
      emit({
        isChecking: false,
        lastCheckedAt: checkedAt,
        status: 'error',
        errorMessage: 'manifest_unreachable',
      });
    } else {
      emit({
        isChecking: false,
        needRefresh: false,
        swWaiting: false,
        availableVersion: CURRENT_VERSION,
        availableBuildId: CURRENT_BUILD_ID,
        lastCheckedAt: checkedAt,
        status: 'up_to_date',
        errorMessage: null,
      });
    }

    return state;
  })();

  try {
    return await activeCheckPromise;
  } finally {
    activeCheckPromise = null;
  }
}

async function clearStaticHttpCachesSafely(): Promise<void> {
  // Clears ONLY static HTTP/Workbox asset caches — NEVER touches localStorage or financial data
  if (typeof window === 'undefined' || !('caches' in window)) return;
  try {
    const keys = await window.caches.keys();
    await Promise.all(keys.map((key) => window.caches.delete(key)));
  } catch {
    // Ignore cache clear failures
  }
}

export async function applyAppUpdate(forceRefreshAssets = false): Promise<void> {
  if (isApplyingUpdate) return;
  isApplyingUpdate = true;
  emit({
    isUpdating: true,
    status: 'updating',
    errorMessage: null,
  });

  // Fallback reload guard if SW controllerchange takes too long
  const fallbackTimer = window.setTimeout(async () => {
    await clearStaticHttpCachesSafely();
    if (!hasReloadedAfterControl) {
      hasReloadedAfterControl = true;
      window.location.reload();
    }
  }, 3500);

  try {
    if (forceRefreshAssets || (!state.swWaiting && !swRegistration?.waiting)) {
      await clearStaticHttpCachesSafely();
      if (swRegistration) {
        try {
          await swRegistration.update();
        } catch {
          // ignore
        }
      }
      if (swRegistration?.waiting && updateSWFn) {
        await updateSWFn(true);
        return;
      }
      window.clearTimeout(fallbackTimer);
      hasReloadedAfterControl = true;
      window.location.reload();
      return;
    }

    if (updateSWFn) {
      await updateSWFn(true);
      return;
    }

    if (swRegistration?.waiting) {
      swRegistration.waiting.postMessage({ type: 'SKIP_WAITING' });
      return;
    }

    await clearStaticHttpCachesSafely();
    window.clearTimeout(fallbackTimer);
    hasReloadedAfterControl = true;
    window.location.reload();
  } catch {
    await clearStaticHttpCachesSafely();
    window.clearTimeout(fallbackTimer);
    if (!hasReloadedAfterControl) {
      hasReloadedAfterControl = true;
      window.location.reload();
    }
  }
}

export function initAppUpdateMonitor(): void {
  if (typeof window === 'undefined' || isInitialized) return;
  isInitialized = true;

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (isApplyingUpdate && !hasReloadedAfterControl) {
        hasReloadedAfterControl = true;
        window.location.reload();
      }
    });
  }

  try {
    updateSWFn = registerSW({
      immediate: true,
      onOfflineReady() {
        emit({ offlineReady: true });
        window.dispatchEvent(new CustomEvent('pwa:offline-ready'));
      },
      onNeedRefresh() {
        emit({
          needRefresh: true,
          swWaiting: true,
          status: 'update_available',
          availableVersion: state.availableVersion || CURRENT_VERSION,
          dismissedBuildKey: null,
        });
        window.dispatchEvent(
          new CustomEvent('pwa:need-refresh', { detail: { updateSW: updateSWFn } })
        );
        void checkForAppUpdates(false);
      },
      onRegisteredSW(_swUrl, registration) {
        if (!registration) return;
        swRegistration = registration;

        if (registration.waiting) {
          emit({
            needRefresh: true,
            swWaiting: true,
            status: 'update_available',
            availableVersion: state.availableVersion || CURRENT_VERSION,
          });
        }

        registration.addEventListener('updatefound', () => {
          const installing = registration.installing;
          if (!installing) return;
          installing.addEventListener('statechange', () => {
            if (installing.state === 'installed' && navigator.serviceWorker.controller) {
              emit({
                needRefresh: true,
                swWaiting: true,
                status: 'update_available',
                availableVersion: state.availableVersion || CURRENT_VERSION,
                dismissedBuildKey: null,
              });
            }
          });
        });
      },
      onRegisterError() {
        // Gracefully fall back to HTTP manifest update checks
      },
    });
  } catch {
    // Restricted preview or non-SW context: rely on version manifest polling
  }

  const runPassiveCheck = () => {
    if (!state.autoCheckEnabled) return;
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
    const now = Date.now();
    if (now - lastPassiveCheckAt < PASSIVE_CHECK_THROTTLE_MS) return;
    lastPassiveCheckAt = now;
    void checkForAppUpdates(false);
  };

  window.addEventListener('focus', runPassiveCheck);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      runPassiveCheck();
    }
  });
  window.addEventListener('online', () => {
    if (state.autoCheckEnabled) {
      void checkForAppUpdates(false);
    }
  });

  // Initial startup check shortly after mount
  window.setTimeout(() => {
    if (state.autoCheckEnabled) {
      lastPassiveCheckAt = Date.now();
      void checkForAppUpdates(false);
    }
  }, 3500);

  // Periodic background check every 15 minutes
  if (periodicTimer !== null) {
    window.clearInterval(periodicTimer);
  }
  periodicTimer = window.setInterval(() => {
    if (state.autoCheckEnabled && document.visibilityState === 'visible') {
      lastPassiveCheckAt = Date.now();
      void checkForAppUpdates(false);
    }
  }, PERIODIC_CHECK_INTERVAL_MS);
}
