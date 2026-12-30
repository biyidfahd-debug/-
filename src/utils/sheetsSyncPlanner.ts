import { CompleteAppBackupPayload } from './backupSnapshot';
import type { GoogleSheetsLinkConfig } from '../services/googleSheetsService';

export type AutoSyncDecision =
  | 'disabled'
  | 'already_synced'
  | 'busy_requeue'
  | 'wait_for_online'
  | 'wait_for_token'
  | 'account_mismatch'
  | 'sync_now';

export interface AutoSyncDecisionInput {
  config: GoogleSheetsLinkConfig | null;
  hasToken: boolean;
  isOnline: boolean;
  isSyncing: boolean;
  currentFingerprint: string;
  lastSyncedFingerprint?: string;
  currentUserEmail?: string | null;
  forceSync?: boolean;
}

export type CloudFreshnessStatus =
  | 'cloud_newer'
  | 'local_newer'
  | 'in_sync'
  | 'unknown';

export type SheetsBadgeTone = 'unlinked' | 'synced' | 'syncing' | 'pending_auth' | 'offline_pending' | 'error';

export interface SheetsLiveStatusSummary {
  tone: SheetsBadgeTone;
  isLinked: boolean;
  isAutoSync: boolean;
  hasPendingChanges: boolean;
  labelAr: string;
  labelFr: string;
  tooltipAr: string;
  tooltipFr: string;
}

/**
 * Deterministic, fast non-cryptographic hash (FNV-1a 32-bit hex) over meaningful
 * financial & user data in the backup snapshot (ignoring volatile exportedAt/reason timestamps).
 */
export function computeBackupFingerprint(payload: CompleteAppBackupPayload): string {
  const stableCore = {
    activeMonthId: payload.activeMonthId,
    months: payload.months,
    postponedItems: payload.postponedItems,
    goals: payload.goals,
    scheduledExpenses: payload.scheduledExpenses,
    categoriesMeta: payload.categoriesMeta,
    reconciliationLogs: payload.reconciliationLogs,
    customShortcuts: payload.customShortcuts,
    autoRules: payload.autoRules,
    distributionMode: payload.distributionMode,
    paydaySettings: payload.paydaySettings,
    autoRecordFixedEnabled: payload.autoRecordFixedEnabled,
    autoRolloverSettings: payload.autoRolloverSettings,
    personalLoans: payload.personalLoans,
    shoppingBasket: payload.shoppingBasket,
    shoppingHistory: payload.shoppingHistory,
    frequentGroceries: payload.frequentGroceries,
    manualTasks: payload.manualTasks,
    bankWithdrawals: payload.bankWithdrawals,
  };

  const str = JSON.stringify(stableCore);
  let hash = 0x811c9dc5;
  for (let i = 0; i < str.length; i += 1) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return `fp_${(hash >>> 0).toString(16).padStart(8, '0')}_${str.length}`;
}

/**
 * Decides the exact next action for the continuous Google Sheets sync loop.
 * Pure & deterministic so rapid mutations, offline edits, and account switches are handled safely.
 */
export function decideAutoSyncAction(input: AutoSyncDecisionInput): AutoSyncDecision {
  const {
    config,
    hasToken,
    isOnline,
    isSyncing,
    currentFingerprint,
    lastSyncedFingerprint,
    currentUserEmail,
    forceSync = false,
  } = input;

  if (!config || !config.spreadsheetId || !config.autoSyncEnabled) {
    return 'disabled';
  }

  if (!forceSync && lastSyncedFingerprint && currentFingerprint === lastSyncedFingerprint) {
    return 'already_synced';
  }

  if (isSyncing) {
    return 'busy_requeue';
  }

  if (!isOnline) {
    return 'wait_for_online';
  }

  if (!hasToken) {
    return 'wait_for_token';
  }

  if (
    config.linkedAccountEmail &&
    currentUserEmail &&
    config.linkedAccountEmail.toLowerCase() !== currentUserEmail.toLowerCase()
  ) {
    return 'account_mismatch';
  }

  return 'sync_now';
}

/**
 * Compares the cloud spreadsheet's exportedAt timestamp with the local last sync timestamp
 * (using a 5-second tolerance to avoid clock jitter false positives).
 */
export function detectCloudSyncFreshness(
  localLastSyncAt?: string,
  cloudExportedAt?: string
): CloudFreshnessStatus {
  if (!cloudExportedAt) return 'unknown';
  const cloudMs = Date.parse(cloudExportedAt);
  if (!Number.isFinite(cloudMs)) return 'unknown';

  if (!localLastSyncAt) return 'cloud_newer';
  const localMs = Date.parse(localLastSyncAt);
  if (!Number.isFinite(localMs)) return 'cloud_newer';

  const diffMs = cloudMs - localMs;
  if (Math.abs(diffMs) <= 5000) return 'in_sync';
  return diffMs > 5000 ? 'cloud_newer' : 'local_newer';
}

/**
 * Computes user-facing status tone & bilingual labels for the TopBar & Sync Center indicator.
 */
export function deriveSheetsLiveStatus(params: {
  config: GoogleSheetsLinkConfig | null;
  hasToken: boolean;
  isOnline: boolean;
  isSyncing: boolean;
}): SheetsLiveStatusSummary {
  const { config, hasToken, isOnline, isSyncing } = params;

  if (!config) {
    return {
      tone: 'unlinked',
      isLinked: false,
      isAutoSync: false,
      hasPendingChanges: false,
      labelAr: 'Google Sheets',
      labelFr: 'Google Sheets',
      tooltipAr: 'ربط التطبيق مع Google Sheets للحفظ الدائم والمستمر',
      tooltipFr: 'Lier à Google Sheets pour une sauvegarde continue',
    };
  }

  const hasPending = Boolean(config.hasPendingLocalChanges);

  if (isSyncing || config.lastSyncStatus === 'syncing') {
    return {
      tone: 'syncing',
      isLinked: true,
      isAutoSync: config.autoSyncEnabled,
      hasPendingChanges: hasPending,
      labelAr: 'جاري المزامنة...',
      labelFr: 'Synchro...',
      tooltipAr: `جاري حفظ وتحديث المعطيات في «${config.spreadsheetTitle}»...`,
      tooltipFr: `Synchronisation en cours vers « ${config.spreadsheetTitle} »...`,
    };
  }

  if (config.lastSyncStatus === 'error') {
    return {
      tone: 'error',
      isLinked: true,
      isAutoSync: config.autoSyncEnabled,
      hasPendingChanges: true,
      labelAr: 'تنبيه Sheets',
      labelFr: 'Erreur Sheets',
      tooltipAr: config.lastError || 'تعذر تحديث Google Sheets — انقر لإعادة المحاولة',
      tooltipFr: config.lastError || 'Erreur Google Sheets — cliquez pour réessayer',
    };
  }

  if (!isOnline) {
    return {
      tone: 'offline_pending',
      isLinked: true,
      isAutoSync: config.autoSyncEnabled,
      hasPendingChanges: hasPending,
      labelAr: hasPending ? 'بانتظار النت' : 'غير متصل',
      labelFr: hasPending ? 'En attente' : 'Hors ligne',
      tooltipAr: hasPending
        ? 'تعديلاتك محفوظة محلياً وسيتم رفعها إلى Google Sheets فور عودة الإنترنت'
        : 'مرتبط بـ Google Sheets (غير متصل حالياً)',
      tooltipFr: hasPending
        ? 'Modifications sauvegardées localement — envoi vers Google Sheets dès reconnexion'
        : 'Lié à Google Sheets (hors ligne)',
    };
  }

  if (!hasToken) {
    return {
      tone: 'pending_auth',
      isLinked: true,
      isAutoSync: config.autoSyncEnabled,
      hasPendingChanges: hasPending,
      labelAr: hasPending ? 'تحديث الجلسة' : 'Sheets مربوط',
      labelFr: hasPending ? 'Reconnecter' : 'Sheets lié',
      tooltipAr: hasPending
        ? 'لديك تعديلات جديدة بانتظار الرفع — انقر لتجديد جلسة Google Sheets وحفظها فوراً'
        : `مرتبط بـ «${config.spreadsheetTitle}» — انقر لتجديد الجلسة وتفعيل الحفظ التلقائي`,
      tooltipFr: hasPending
        ? 'Modifications en attente — cliquez pour reconnecter Google Sheets'
        : `Lié à « ${config.spreadsheetTitle} » — cliquez pour reconnecter`,
    };
  }

  return {
    tone: 'synced',
    isLinked: true,
    isAutoSync: config.autoSyncEnabled,
    hasPendingChanges: hasPending,
    labelAr: config.autoSyncEnabled ? 'محفوظ ومحيّن' : 'Sheets متصل',
    labelFr: config.autoSyncEnabled ? 'À jour (Sheets)' : 'Sheets lié',
    tooltipAr: config.autoSyncEnabled
      ? `الحفظ المستمر نشط في «${config.spreadsheetTitle}»`
      : `متصل بـ «${config.spreadsheetTitle}» (الحفظ التلقائي متوقف)`,
    tooltipFr: config.autoSyncEnabled
      ? `Sauvegarde continue active sur « ${config.spreadsheetTitle} »`
      : `Connecté à « ${config.spreadsheetTitle} » (synchro auto en pause)`,
  };
}
