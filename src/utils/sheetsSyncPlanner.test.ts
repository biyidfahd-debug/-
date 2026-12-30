import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeBackupFingerprint,
  decideAutoSyncAction,
  detectCloudSyncFreshness,
  deriveSheetsLiveStatus,
} from './sheetsSyncPlanner';
import type { CompleteAppBackupPayload } from './backupSnapshot';
import type { GoogleSheetsLinkConfig } from '../services/googleSheetsService';

function makePayload(overrides: Partial<CompleteAppBackupPayload> = {}): CompleteAppBackupPayload {
  return {
    app: 'Mizaniyati',
    version: 4,
    exportedAt: '2026-12-13T10:00:00.000Z',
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
            id: 'exp-1',
            itemId: '',
            amount: 50,
            date: '2026-12-13',
            description: 'خبز وحليب',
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
    personalLoans: [],
    shoppingBasket: [],
    shoppingHistory: [],
    frequentGroceries: [],
    manualTasks: [],
    bankWithdrawals: [],
    distributionMode: 'custom',
    autoRecordFixedEnabled: false,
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
    paydaySettings: {
      paydayStartDay: 1,
      cycleDirection: 'starts_on_payday',
    },
    autoPdfSettings: {
      enabled: false,
      dayOfMonth: 1,
      time: '09:00',
    },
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
    ...overrides,
  } as CompleteAppBackupPayload;
}

const baseConfig: GoogleSheetsLinkConfig = {
  spreadsheetId: '1AbCdEfGhIjKlMnOpQrStUvWxYz',
  spreadsheetTitle: 'ميزانيتي - الحفظ الدائم',
  spreadsheetUrl: 'https://docs.google.com/spreadsheets/d/1AbCdEfGhIjKlMnOpQrStUvWxYz/edit',
  autoSyncEnabled: true,
  linkedAccountEmail: 'user@gmail.com',
  lastSyncStatus: 'synced',
};

test('computeBackupFingerprint ignores exportedAt and changes when expenses change', () => {
  const p1 = makePayload({ exportedAt: '2026-12-13T10:00:00.000Z' });
  const p2 = makePayload({ exportedAt: '2026-12-13T12:30:00.000Z' });
  assert.equal(computeBackupFingerprint(p1), computeBackupFingerprint(p2));

  const p3 = makePayload();
  p3.months['2026-12'].expenses.push({
    id: 'exp-2',
    itemId: '',
    amount: 25,
    date: '2026-12-13',
    description: 'قهوة',
    paymentSource: 'especes',
    createdAt: 1700000001000,
  });
  assert.notEqual(computeBackupFingerprint(p1), computeBackupFingerprint(p3));
});

test('decideAutoSyncAction handles disabled, synced, busy requeue, offline, missing token, mismatch, and sync_now', () => {
  assert.equal(
    decideAutoSyncAction({
      config: null,
      hasToken: true,
      isOnline: true,
      isSyncing: false,
      currentFingerprint: 'fp_1',
    }),
    'disabled'
  );

  assert.equal(
    decideAutoSyncAction({
      config: { ...baseConfig, autoSyncEnabled: false },
      hasToken: true,
      isOnline: true,
      isSyncing: false,
      currentFingerprint: 'fp_1',
    }),
    'disabled'
  );

  assert.equal(
    decideAutoSyncAction({
      config: baseConfig,
      hasToken: true,
      isOnline: true,
      isSyncing: false,
      currentFingerprint: 'fp_1',
      lastSyncedFingerprint: 'fp_1',
    }),
    'already_synced'
  );

  assert.equal(
    decideAutoSyncAction({
      config: baseConfig,
      hasToken: true,
      isOnline: true,
      isSyncing: true,
      currentFingerprint: 'fp_2',
      lastSyncedFingerprint: 'fp_1',
    }),
    'busy_requeue'
  );

  assert.equal(
    decideAutoSyncAction({
      config: baseConfig,
      hasToken: true,
      isOnline: false,
      isSyncing: false,
      currentFingerprint: 'fp_2',
      lastSyncedFingerprint: 'fp_1',
    }),
    'wait_for_online'
  );

  assert.equal(
    decideAutoSyncAction({
      config: baseConfig,
      hasToken: false,
      isOnline: true,
      isSyncing: false,
      currentFingerprint: 'fp_2',
      lastSyncedFingerprint: 'fp_1',
    }),
    'wait_for_token'
  );

  assert.equal(
    decideAutoSyncAction({
      config: baseConfig,
      hasToken: true,
      isOnline: true,
      isSyncing: false,
      currentFingerprint: 'fp_2',
      lastSyncedFingerprint: 'fp_1',
      currentUserEmail: 'other@gmail.com',
    }),
    'account_mismatch'
  );

  assert.equal(
    decideAutoSyncAction({
      config: baseConfig,
      hasToken: true,
      isOnline: true,
      isSyncing: false,
      currentFingerprint: 'fp_2',
      lastSyncedFingerprint: 'fp_1',
      currentUserEmail: 'USER@gmail.com',
    }),
    'sync_now'
  );
});

test('detectCloudSyncFreshness detects newer cloud, newer local, and in-sync within tolerance', () => {
  assert.equal(
    detectCloudSyncFreshness('2026-12-13T10:00:00.000Z', '2026-12-13T10:00:03.000Z'),
    'in_sync'
  );
  assert.equal(
    detectCloudSyncFreshness('2026-12-13T10:00:00.000Z', '2026-12-13T10:05:00.000Z'),
    'cloud_newer'
  );
  assert.equal(
    detectCloudSyncFreshness('2026-12-13T10:05:00.000Z', '2026-12-13T10:00:00.000Z'),
    'local_newer'
  );
  assert.equal(detectCloudSyncFreshness(undefined, '2026-12-13T10:00:00.000Z'), 'cloud_newer');
  assert.equal(detectCloudSyncFreshness('2026-12-13T10:00:00.000Z', undefined), 'unknown');
});

test('deriveSheetsLiveStatus maps all live states to clear tones', () => {
  assert.equal(
    deriveSheetsLiveStatus({ config: null, hasToken: false, isOnline: true, isSyncing: false }).tone,
    'unlinked'
  );
  assert.equal(
    deriveSheetsLiveStatus({ config: baseConfig, hasToken: true, isOnline: true, isSyncing: true }).tone,
    'syncing'
  );
  assert.equal(
    deriveSheetsLiveStatus({
      config: { ...baseConfig, hasPendingLocalChanges: true },
      hasToken: false,
      isOnline: true,
      isSyncing: false,
    }).tone,
    'pending_auth'
  );
  assert.equal(
    deriveSheetsLiveStatus({
      config: { ...baseConfig, hasPendingLocalChanges: true },
      hasToken: true,
      isOnline: false,
      isSyncing: false,
    }).tone,
    'offline_pending'
  );
  assert.equal(
    deriveSheetsLiveStatus({ config: baseConfig, hasToken: true, isOnline: true, isSyncing: false }).tone,
    'synced'
  );
});
