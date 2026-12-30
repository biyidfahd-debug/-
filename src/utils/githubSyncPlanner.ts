import { CompleteAppBackupPayload } from './backupSnapshot';

export interface GitHubLinkConfig {
  owner: string;
  repo: string;
  fullName: string;
  branch: string;
  filePath: string;
  htmlUrl: string;
  isPrivate: boolean;
  autoSyncEnabled: boolean;
  includeReadmeSummary: boolean;
  linkedLogin?: string;
  lastSyncAt?: string;
  lastSyncStatus?: 'idle' | 'syncing' | 'synced' | 'error';
  lastSyncSummary?: string;
  lastCommitSha?: string;
  lastCommitUrl?: string;
  lastSyncedFingerprint?: string;
  hasPendingLocalChanges?: boolean;
  lastLocalChangeAt?: string;
  lastError?: string;
  syncCount?: number;
}

export type GitHubAutoSyncDecision =
  | 'disabled'
  | 'already_synced'
  | 'busy_requeue'
  | 'wait_for_online'
  | 'wait_for_auth'
  | 'account_mismatch'
  | 'sync_now';

export interface GitHubAutoSyncDecisionInput {
  config: GitHubLinkConfig | null;
  isConnected: boolean;
  isOnline: boolean;
  isSyncing: boolean;
  currentFingerprint: string;
  lastSyncedFingerprint?: string;
  currentLogin?: string | null;
  forceSync?: boolean;
}

export type GitHubBadgeTone =
  | 'unlinked'
  | 'synced'
  | 'syncing'
  | 'pending_auth'
  | 'offline_pending'
  | 'error';

export interface GitHubLiveStatusSummary {
  tone: GitHubBadgeTone;
  isLinked: boolean;
  isAutoSync: boolean;
  hasPendingChanges: boolean;
  labelAr: string;
  labelFr: string;
  tooltipAr: string;
  tooltipFr: string;
}

/**
 * Strict exact-origin validator for OAuth popup postMessage events.
 * Never allows wildcard subdomains or arbitrary localhost ports.
 */
export function isTrustedOAuthOrigin(
  origin: string,
  expectedOrigin: string = typeof window !== 'undefined' ? window.location.origin : ''
): boolean {
  return Boolean(origin && expectedOrigin && origin === expectedOrigin);
}

/**
 * Validates that external GitHub URLs (repo, commit, avatar) use safe https:// scheme.
 */
export function isSafeHttpsUrl(url?: string | null): boolean {
  if (!url || typeof url !== 'string') return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Deterministic decision matrix for continuous GitHub repository backup syncing.
 */
export function decideGitHubAutoSyncAction(
  input: GitHubAutoSyncDecisionInput
): GitHubAutoSyncDecision {
  const {
    config,
    isConnected,
    isOnline,
    isSyncing,
    currentFingerprint,
    lastSyncedFingerprint,
    currentLogin,
    forceSync = false,
  } = input;

  if (!config || !config.owner || !config.repo || !config.autoSyncEnabled) {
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

  if (!isConnected) {
    return 'wait_for_auth';
  }

  if (
    config.linkedLogin &&
    currentLogin &&
    config.linkedLogin.toLowerCase() !== currentLogin.toLowerCase()
  ) {
    return 'account_mismatch';
  }

  return 'sync_now';
}

/**
 * Computes user-facing status badge tone & bilingual labels for TopBar and GitHubSyncCard.
 */
export function deriveGitHubLiveStatus(params: {
  config: GitHubLinkConfig | null;
  isConnected: boolean;
  isOnline: boolean;
  isSyncing: boolean;
}): GitHubLiveStatusSummary {
  const { config, isConnected, isOnline, isSyncing } = params;

  if (!config) {
    return {
      tone: 'unlinked',
      isLinked: false,
      isAutoSync: false,
      hasPendingChanges: false,
      labelAr: 'GitHub',
      labelFr: 'GitHub',
      tooltipAr: 'ربط التطبيق مع GitHub للحفظ الدائم وإصدارات النسخ الاحتياطي',
      tooltipFr: 'Connecter GitHub pour sauvegarder et versionner vos données',
    };
  }

  const hasPending = Boolean(config.hasPendingLocalChanges);

  if (isSyncing || config.lastSyncStatus === 'syncing') {
    return {
      tone: 'syncing',
      isLinked: true,
      isAutoSync: config.autoSyncEnabled,
      hasPendingChanges: hasPending,
      labelAr: 'رفع لـ GitHub...',
      labelFr: 'Push GitHub...',
      tooltipAr: `جاري حفظ النسخة الاحتياطية في «${config.fullName}»...`,
      tooltipFr: `Envoi de la sauvegarde vers « ${config.fullName} »...`,
    };
  }

  if (config.lastSyncStatus === 'error') {
    return {
      tone: 'error',
      isLinked: true,
      isAutoSync: config.autoSyncEnabled,
      hasPendingChanges: true,
      labelAr: 'تنبيه GitHub',
      labelFr: 'Erreur GitHub',
      tooltipAr: config.lastError || 'تعذر تحديث مستودع GitHub — انقر لإعادة المحاولة',
      tooltipFr: config.lastError || 'Erreur GitHub — cliquez pour réessayer',
    };
  }

  if (!isOnline) {
    return {
      tone: 'offline_pending',
      isLinked: true,
      isAutoSync: config.autoSyncEnabled,
      hasPendingChanges: hasPending,
      labelAr: hasPending ? 'GitHub (بانتظار النت)' : 'GitHub (غير متصل)',
      labelFr: hasPending ? 'GitHub (en attente)' : 'GitHub (hors ligne)',
      tooltipAr: hasPending
        ? 'تعديلاتك محفوظة محلياً وسيتم رفعها إلى GitHub فور عودة الإنترنت'
        : `مرتبط بـ «${config.fullName}» (غير متصل بالإنترنت)`,
      tooltipFr: hasPending
        ? 'Modifications enregistrées localement — envoi vers GitHub dès reconnexion'
        : `Lié à « ${config.fullName} » (hors ligne)`,
    };
  }

  if (!isConnected) {
    return {
      tone: 'pending_auth',
      isLinked: true,
      isAutoSync: config.autoSyncEnabled,
      hasPendingChanges: hasPending,
      labelAr: hasPending ? 'ربط GitHub' : 'GitHub مربوط',
      labelFr: hasPending ? 'Reconnecter GitHub' : 'GitHub lié',
      tooltipAr: hasPending
        ? 'لديك تعديلات بانتظار الرفع — أعد الاتصال بحساب GitHub لحفظها'
        : `مرتبط بـ «${config.fullName}» — انقر لتسجيل الدخول ومزامنة المعطيات`,
      tooltipFr: hasPending
        ? 'Modifications en attente — reconnectez GitHub pour pousser la sauvegarde'
        : `Lié à « ${config.fullName} » — cliquez pour reconnecter`,
    };
  }

  return {
    tone: 'synced',
    isLinked: true,
    isAutoSync: config.autoSyncEnabled,
    hasPendingChanges: hasPending,
    labelAr: config.autoSyncEnabled ? 'GitHub محيّن' : 'GitHub متصل',
    labelFr: config.autoSyncEnabled ? 'GitHub à jour' : 'GitHub lié',
    tooltipAr: config.autoSyncEnabled
      ? `الحفظ المستمر نشط في مستودع «${config.fullName}»`
      : `متصل بمستودع «${config.fullName}» (الحفظ التلقائي متوقف)`,
    tooltipFr: config.autoSyncEnabled
      ? `Sauvegarde continue active sur « ${config.fullName} »`
      : `Connecté à « ${config.fullName} » (synchro auto en pause)`,
  };
}

/**
 * Generates a clean, human-readable Markdown summary for the GitHub backup repository README.md.
 */
export function buildGitHubReadmeSummary(
  snapshot: CompleteAppBackupPayload,
  filePath = 'mizaniyati-backup.json'
): string {
  const monthEntries = Object.entries(snapshot.months || {}).sort(([a], [b]) => b.localeCompare(a));
  const monthRows = monthEntries.slice(0, 12).map(([monthId, m]) => {
    const spent = (m.expenses || []).reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
    const remaining = (Number(m.salary) || 0) - spent;
    return `| \`${monthId}\` | ${(Number(m.salary) || 0).toFixed(2)} MAD | ${spent.toFixed(2)} MAD | ${remaining.toFixed(2)} MAD | ${(m.expenses || []).length} |`;
  });

  return [
    '# ميزانيتي — Mizaniyati Cloud Backup (GitHub)',
    '',
    `> Last synced at: \`${snapshot.exportedAt}\``,
    `> Active month: \`${snapshot.activeMonthId}\``,
    `> Backup file: \`${filePath}\``,
    '',
    '## Summary',
    `- **Months tracked:** ${snapshot.summary.monthsCount}`,
    `- **Total expenses:** ${snapshot.summary.expensesCount}`,
    `- **Financial goals:** ${snapshot.summary.goalsCount}`,
    `- **Loans & debts:** ${snapshot.summary.loansCount}`,
    `- **Shopping basket items:** ${snapshot.summary.shoppingItemsCount}`,
    `- **Daily tasks:** ${snapshot.summary.tasksCount}`,
    '',
    '## Recent Months Overview',
    '| Month | Salary | Spent | Remaining | Expenses |',
    '| :--- | ---: | ---: | ---: | ---: |',
    ...(monthRows.length > 0 ? monthRows : ['| — | 0.00 MAD | 0.00 MAD | 0.00 MAD | 0 |']),
    '',
    '---',
    '_Automatically maintained by Mizaniyati. Keep this repository **Private** to protect your personal budget history._',
    '',
  ].join('\n');
}
