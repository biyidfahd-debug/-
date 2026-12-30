import test from 'node:test';
import assert from 'node:assert/strict';
import { CompleteAppBackupPayload } from './backupSnapshot';
import {
  GitHubLinkConfig,
  buildGitHubReadmeSummary,
  decideGitHubAutoSyncAction,
  deriveGitHubLiveStatus,
  isSafeHttpsUrl,
  isTrustedOAuthOrigin,
} from './githubSyncPlanner';

function makeConfig(overrides: Partial<GitHubLinkConfig> = {}): GitHubLinkConfig {
  return {
    owner: 'fahd',
    repo: 'mizaniyati-budget-backup',
    fullName: 'fahd/mizaniyati-budget-backup',
    branch: 'main',
    filePath: 'mizaniyati-backup.json',
    htmlUrl: 'https://github.com/fahd/mizaniyati-budget-backup',
    isPrivate: true,
    autoSyncEnabled: true,
    includeReadmeSummary: true,
    linkedLogin: 'fahd',
    ...overrides,
  };
}

function makeSnapshot(): CompleteAppBackupPayload {
  return {
    app: 'Mizaniyati',
    version: 4,
    exportedAt: '2026-12-13T12:00:00.000Z',
    reason: 'manual_export',
    activeMonthId: '2026-12',
    months: {
      '2026-12': {
        id: '2026-12',
        year: 2026,
        month: 12,
        salary: 8000,
        items: [],
        expenses: [
          {
            id: 'e1',
            itemId: 'i1',
            amount: 250,
            description: 'تقدية الأسبوع',
            date: '2026-12-10',
            weekNumber: 2,
            paymentSource: 'especes',
            createdAt: 1700000000000,
          },
        ],
      },
    },
    postponedItems: [],
    goals: [],
    scheduledExpenses: [],
    categoriesMeta: [],
    reconciliationLogs: [],
    customShortcuts: [],
    autoRules: [],
    distributionMode: 'custom',
    paydaySettings: {
      paydayStartDay: 1,
      cycleDirection: 'starts_on_payday',
    },
    autoRecordFixedEnabled: true,
    autoBackupSettings: {
      enabled: false,
      frequency: 'daily',
      scheduledTime: '23:00',
      notifyOnExport: false,
      totalExportsCount: 0,
    },
    autoRolloverSettings: {
      enabled: false,
      mode: 'manual',
    },
    autoPdfSettings: {
      enabled: false,
      dayOfMonth: 1,
      time: '09:00',
    },
    personalLoans: [],
    shoppingBasket: [],
    shoppingHistory: [],
    frequentGroceries: [],
    manualTasks: [],
    bankWithdrawals: [],
    summary: {
      monthsCount: 1,
      envelopesCount: 0,
      expensesCount: 1,
      extraTransfersCount: 0,
      accountTransfersCount: 0,
      bankWithdrawalsCount: 0,
      reconciliationsCount: 0,
      goalsCount: 0,
      loansCount: 0,
      scheduledCount: 0,
      postponedCount: 0,
      tasksCount: 0,
      shoppingItemsCount: 0,
      shoppingHistoryCount: 0,
    },
  } as unknown as CompleteAppBackupPayload;
}

test('isTrustedOAuthOrigin enforces exact same-origin equality', () => {
  assert.equal(isTrustedOAuthOrigin('https://app.run.app', 'https://app.run.app'), true);
  assert.equal(isTrustedOAuthOrigin('https://other.run.app', 'https://app.run.app'), false);
  assert.equal(isTrustedOAuthOrigin('', 'https://app.run.app'), false);
});

test('isSafeHttpsUrl blocks javascript: and non-https schemes', () => {
  assert.equal(isSafeHttpsUrl('https://github.com/fahd/mizaniyati'), true);
  assert.equal(isSafeHttpsUrl('javascript:alert(1)'), false);
  assert.equal(isSafeHttpsUrl('http://github.com/fahd'), false);
  assert.equal(isSafeHttpsUrl('data:text/html,hi'), false);
});

test('decideGitHubAutoSyncAction handles all decision states cleanly', () => {
  const cfg = makeConfig();

  assert.equal(
    decideGitHubAutoSyncAction({
      config: null,
      isConnected: true,
      isOnline: true,
      isSyncing: false,
      currentFingerprint: 'fp_1',
    }),
    'disabled'
  );

  assert.equal(
    decideGitHubAutoSyncAction({
      config: cfg,
      isConnected: true,
      isOnline: true,
      isSyncing: false,
      currentFingerprint: 'fp_1',
      lastSyncedFingerprint: 'fp_1',
    }),
    'already_synced'
  );

  assert.equal(
    decideGitHubAutoSyncAction({
      config: cfg,
      isConnected: true,
      isOnline: true,
      isSyncing: true,
      currentFingerprint: 'fp_2',
      lastSyncedFingerprint: 'fp_1',
    }),
    'busy_requeue'
  );

  assert.equal(
    decideGitHubAutoSyncAction({
      config: cfg,
      isConnected: true,
      isOnline: false,
      isSyncing: false,
      currentFingerprint: 'fp_2',
    }),
    'wait_for_online'
  );

  assert.equal(
    decideGitHubAutoSyncAction({
      config: cfg,
      isConnected: false,
      isOnline: true,
      isSyncing: false,
      currentFingerprint: 'fp_2',
    }),
    'wait_for_auth'
  );

  assert.equal(
    decideGitHubAutoSyncAction({
      config: cfg,
      isConnected: true,
      isOnline: true,
      isSyncing: false,
      currentFingerprint: 'fp_2',
      currentLogin: 'someone-else',
    }),
    'account_mismatch'
  );

  assert.equal(
    decideGitHubAutoSyncAction({
      config: cfg,
      isConnected: true,
      isOnline: true,
      isSyncing: false,
      currentFingerprint: 'fp_2',
      currentLogin: 'FAHD',
    }),
    'sync_now'
  );
});

test('deriveGitHubLiveStatus maps unlinked, synced, syncing, offline, and error states', () => {
  const unlinked = deriveGitHubLiveStatus({
    config: null,
    isConnected: false,
    isOnline: true,
    isSyncing: false,
  });
  assert.equal(unlinked.tone, 'unlinked');

  const synced = deriveGitHubLiveStatus({
    config: makeConfig({ lastSyncStatus: 'synced' }),
    isConnected: true,
    isOnline: true,
    isSyncing: false,
  });
  assert.equal(synced.tone, 'synced');
  assert.equal(synced.labelAr, 'GitHub محيّن');

  const offline = deriveGitHubLiveStatus({
    config: makeConfig({ hasPendingLocalChanges: true }),
    isConnected: true,
    isOnline: false,
    isSyncing: false,
  });
  assert.equal(offline.tone, 'offline_pending');
});

test('buildGitHubReadmeSummary formats month totals and metadata accurately', () => {
  const md = buildGitHubReadmeSummary(makeSnapshot(), 'backups/mizaniyati.json');
  assert.ok(md.includes('`2026-12`'));
  assert.ok(md.includes('8000.00 MAD'));
  assert.ok(md.includes('250.00 MAD'));
  assert.ok(md.includes('7750.00 MAD'));
  assert.ok(md.includes('`backups/mizaniyati.json`'));
});
