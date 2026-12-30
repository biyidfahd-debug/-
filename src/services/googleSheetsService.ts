import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';
import { Language } from '../i18n/translations';
import { CompleteAppBackupPayload } from '../utils/backupSnapshot';
import {
  calculateTotalSpent,
  getBudgetRemainingBalance,
  getBudgetTotalResources,
} from '../utils/budgetUtils';

export const GOOGLE_SHEETS_SCOPES = [
  'https://www.googleapis.com/auth/spreadsheets',
] as const;

export const GOOGLE_SHEETS_CONFIG_KEY = 'mizaniyati_google_sheets_config_v1';
export const GOOGLE_SHEETS_CONFIG_EVENT = 'mizaniyati:sheets-config-updated';
export const GOOGLE_SHEETS_AUTH_EVENT = 'mizaniyati:sheets-auth-updated';

const SHEETS_API_BASE = 'https://sheets.googleapis.com/v4/spreadsheets';
const BACKUP_TAB_NAME = '_Mizaniyati_Backup_Data';
const SUMMARY_TAB_NAME = 'Summary';
const MONTHS_TAB_NAME = 'Months';
const ENVELOPES_TAB_NAME = 'Envelopes';
const EXPENSES_TAB_NAME = 'Expenses';
const ACCOUNTS_TRANSFERS_TAB_NAME = 'Accounts_And_Transfers';
const GOALS_OPS_TAB_NAME = 'Goals_And_Ops';

const ALL_MANAGED_TABS = [
  SUMMARY_TAB_NAME,
  MONTHS_TAB_NAME,
  ENVELOPES_TAB_NAME,
  EXPENSES_TAB_NAME,
  ACCOUNTS_TRANSFERS_TAB_NAME,
  GOALS_OPS_TAB_NAME,
  BACKUP_TAB_NAME,
] as const;

const JSON_CHUNK_SIZE = 40000;

export interface GoogleSheetsLinkConfig {
  spreadsheetId: string;
  spreadsheetTitle: string;
  spreadsheetUrl: string;
  autoSyncEnabled: boolean;
  lastSyncAt?: string;
  lastSyncStatus?: 'idle' | 'syncing' | 'synced' | 'error';
  lastSyncSummary?: string;
  lastError?: string;
  linkedAccountEmail?: string;
  hasPendingLocalChanges?: boolean;
  lastLocalChangeAt?: string;
  lastSyncedFingerprint?: string;
  syncCount?: number;
}

export interface SpreadsheetMetadata {
  spreadsheetId: string;
  spreadsheetUrl: string;
  title: string;
  sheetTitles: string[];
}

export interface LoadedSheetBackup {
  spreadsheetId: string;
  spreadsheetTitle: string;
  spreadsheetUrl: string;
  exportedAt: string;
  payload: Record<string, unknown>;
}

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app);

const provider = new GoogleAuthProvider();
GOOGLE_SHEETS_SCOPES.forEach((scope) => provider.addScope(scope));
provider.setCustomParameters({
  prompt: 'select_account consent',
  include_granted_scopes: 'true',
});

// Security rule: keep OAuth access token in memory ONLY (never localStorage / sessionStorage)
let isSigningIn = false;
let cachedAccessToken: string | null = null;

export const initGoogleSheetsAuth = (
  onAuthSuccess?: (user: User, accessToken: string) => void,
  onAuthFailure?: (user: User | null) => void
) => {
  return onAuthStateChanged(auth, (user: User | null) => {
    if (user) {
      if (cachedAccessToken) {
        onAuthSuccess?.(user, cachedAccessToken);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        onAuthFailure?.(user);
      }
    } else {
      cachedAccessToken = null;
      onAuthFailure?.(null);
    }
  });
};

export const getAccessToken = async (): Promise<string | null> => {
  return cachedAccessToken;
};

export const getCurrentGoogleUser = (): User | null => {
  return auth.currentUser;
};

function notifyAuthStateUpdated(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(GOOGLE_SHEETS_AUTH_EVENT));
  }
}

export const clearCachedAccessToken = (): void => {
  cachedAccessToken = null;
  notifyAuthStateUpdated();
};

export class GoogleSheetsApiError extends Error {
  status: number;
  apiStatus?: string;
  reasons: string[];
  activationUrl?: string;
  isScopeError: boolean;
  isServiceDisabled: boolean;

  constructor(params: {
    message: string;
    status: number;
    apiStatus?: string;
    reasons?: string[];
    activationUrl?: string;
    isScopeError?: boolean;
    isServiceDisabled?: boolean;
  }) {
    super(params.message);
    this.name = 'GoogleSheetsApiError';
    this.status = params.status;
    this.apiStatus = params.apiStatus;
    this.reasons = params.reasons || [];
    this.activationUrl = params.activationUrl;
    this.isScopeError = Boolean(params.isScopeError);
    this.isServiceDisabled = Boolean(params.isServiceDisabled);
  }
}

export function extractGoogleErrorMeta(err: unknown): {
  isAuthOrScopeError: boolean;
  isServiceDisabled: boolean;
  activationUrl?: string;
} {
  if (err instanceof GoogleSheetsApiError) {
    return {
      isAuthOrScopeError: err.status === 401 || err.isScopeError,
      isServiceDisabled: err.isServiceDisabled,
      activationUrl: err.activationUrl,
    };
  }
  const msg = (err instanceof Error ? err.message : String(err || '')).toLowerCase();
  return {
    isAuthOrScopeError:
      msg.includes('missing_sheets_scope') ||
      msg.includes('401') ||
      msg.includes('insufficient authentication scopes') ||
      msg.includes('access_token_scope_insufficient'),
    isServiceDisabled:
      msg.includes('service_disabled') ||
      msg.includes('has not been used in project') ||
      msg.includes('accessnotconfigured'),
    activationUrl: undefined,
  };
}

export function translateGoogleAuthOrSheetsError(err: unknown, lang: Language): string {
  if (err instanceof GoogleSheetsApiError) {
    if (err.status === 401) {
      return lang === 'ar'
        ? 'انتهت صلاحية جلسة Google Sheets. اضغط على تسجيل الدخول لتجديد الإذن والمتابعة.'
        : 'Session Google expirée. Reconnectez-vous avec Google pour continuer.';
    }
    if (err.isScopeError) {
      return lang === 'ar'
        ? 'لم يتم منح إذن Google Sheets لحسابك في هذه الجلسة. اضغط على زر «منح إذن Google Sheets» وحدد مربع صلاحية تعديل جداول البيانات في نافذة Google.'
        : 'L’autorisation Google Sheets n’a pas été accordée. Cliquez sur « Autoriser Google Sheets » et cochez la case d’accès aux feuilles de calcul.';
    }
    if (err.isServiceDisabled) {
      return lang === 'ar'
        ? 'خدمة Google Sheets API غير مفعّلة بعد في مشروع Google Cloud المرتبط بالتطبيق. فعّلها من الرابط أدناه ثم أعد المحاولة.'
        : 'L’API Google Sheets n’est pas encore activée dans le projet Google Cloud associé. Activez-la via le lien ci-dessous puis réessayez.';
    }
    if (err.status === 403) {
      return lang === 'ar'
        ? 'حساب Google المتصل لا يملك صلاحية التعديل على هذا الجدول. تأكد من أن الملف مملوك لنفس الحساب أو مشارك معك بصلاحية محرر (Editor)، أو أنشئ جدولاً جديداً.'
        : 'Le compte Google connecté n’a pas les droits de modification sur ce fichier. Vérifiez le partage (Éditeur) ou créez un nouveau Google Sheet.';
    }
    if (err.status === 404) {
      return lang === 'ar'
        ? 'تعذر العثور على جدول Google Sheet بهذا الرابط أو المعرف. تأكد من صحة الرابط.'
        : 'Google Sheet introuvable. Vérifiez le lien ou l’identifiant saisi.';
    }
  }

  const rawMessage = err instanceof Error ? err.message : String(err || '');
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';
  const combined = `${code} ${rawMessage}`.toLowerCase();

  if (combined.includes('missing_sheets_scope')) {
    return lang === 'ar'
      ? 'لم يتم تحديد صلاحية Google Sheets في شاشة الموافقة. يرجى إعادة تسجيل الدخول وتحديد مربع إذن Google Sheets للمتابعة.'
      : 'La permission Google Sheets n’a pas été cochée lors de la connexion. Reconnectez-vous en accordant l’accès Google Sheets.';
  }
  if (combined.includes('auth/unauthorized-domain')) {
    const host = typeof window !== 'undefined' ? window.location.hostname : '';
    return lang === 'ar'
      ? `النطاق الحالي (${host}) غير مصرح به بعد في إعدادات تسجيل الدخول. افتح التطبيق من الرابط الرئيسي المعتمد أو أضف النطاق.`
      : `Le domaine actuel (${host}) n'est pas autorisé dans la configuration d'authentification.`;
  }
  if (combined.includes('auth/popup-blocked')) {
    return lang === 'ar'
      ? 'تم حظر نافذة تسجيل الدخول من المتصفح. اسمح بالنوافذ المنبثقة (Pop-ups) لهذا الموقع ثم أعد المحاولة.'
      : 'La fenêtre de connexion a été bloquée par le navigateur. Autorisez les pop-ups puis réessayez.';
  }
  if (combined.includes('auth/popup-closed-by-user') || combined.includes('auth/cancelled-popup-request')) {
    return lang === 'ar'
      ? 'تم إغلاق نافذة تسجيل الدخول قبل إتمام الربط.'
      : 'La fenêtre de connexion a été fermée avant la fin de l’opération.';
  }
  if (combined.includes('auth/network-request-failed') || combined.includes('failed to fetch')) {
    return lang === 'ar'
      ? 'تعذر الاتصال بخدمة Google بسبب ضعف أو انقطاع الإنترنت.'
      : 'Impossible de contacter Google Sheets. Vérifiez votre connexion Internet.';
  }
  if (combined.includes('401') || combined.includes('unauthenticated') || combined.includes('invalid credentials')) {
    return lang === 'ar'
      ? 'انتهت صلاحية جلسة Google Sheets. اضغط على تسجيل الدخول لتجديد الإذن والمتابعة.'
      : 'Session Google expirée. Reconnectez-vous avec Google pour continuer.';
  }
  if (combined.includes('service_disabled') || combined.includes('has not been used in project') || combined.includes('accessnotconfigured')) {
    return lang === 'ar'
      ? 'خدمة Google Sheets API غير مفعّلة في مشروع Google Cloud. يرجى تفعيلها ثم إعادة المحاولة.'
      : 'L’API Google Sheets est désactivée sur le projet Google Cloud.';
  }
  if (combined.includes('insufficient authentication scopes') || combined.includes('access_token_scope_insufficient')) {
    return lang === 'ar'
      ? 'لم يتم منح إذن Google Sheets في جلسة تسجيل الدخول. اضغط على «تسجيل الدخول» ووافق على صلاحية Google Sheets.'
      : 'Autorisation Google Sheets manquante. Reconnectez-vous en acceptant l’accès Google Sheets.';
  }
  if (combined.includes('403') || combined.includes('permission') || combined.includes('insufficient')) {
    return lang === 'ar'
      ? 'لا توجد صلاحية كافية لتعديل هذا الجدول. تأكد من منح إذن Google Sheets أو أن الملف مملوك لحسابك.'
      : 'Permissions insuffisantes pour modifier ce Google Sheet. Vérifiez vos droits d’accès.';
  }
  if (combined.includes('404') || combined.includes('not found')) {
    return lang === 'ar'
      ? 'تعذر العثور على جدول Google Sheet بهذا الرابط أو المعرف. تأكد من صحة الرابط.'
      : 'Google Sheet introuvable. Vérifiez le lien ou l’identifiant saisi.';
  }

  return rawMessage || (lang === 'ar' ? 'حدث خطأ أثناء الاتصال بـ Google Sheets.' : 'Erreur lors de la communication avec Google Sheets.');
}

async function verifyTokenHasSpreadsheetsScope(accessToken: string): Promise<boolean> {
  try {
    const res = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(accessToken)}`
    );
    if (!res.ok) return true; // Do not block if tokeninfo endpoint is transiently unreachable
    const data = (await res.json()) as { scope?: string };
    const scopes = String(data?.scope || '').split(/\s+/).filter(Boolean);
    return scopes.includes('https://www.googleapis.com/auth/spreadsheets');
  } catch {
    return true;
  }
}

export const googleSignIn = async (): Promise<{ user: User; accessToken: string }> => {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Failed to get access token from Firebase Auth');
    }
    const hasSheetsScope = await verifyTokenHasSpreadsheetsScope(credential.accessToken);
    if (!hasSheetsScope) {
      cachedAccessToken = null;
      throw new Error('MISSING_SHEETS_SCOPE');
    }
    cachedAccessToken = credential.accessToken;
    notifyAuthStateUpdated();
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
};

export const googleSwitchAccount = async (): Promise<{ user: User; accessToken: string }> => {
  const switchProvider = new GoogleAuthProvider();
  GOOGLE_SHEETS_SCOPES.forEach((scope) => switchProvider.addScope(scope));
  switchProvider.setCustomParameters({
    prompt: 'select_account consent',
    include_granted_scopes: 'true',
  });

  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, switchProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Failed to get access token from Firebase Auth');
    }
    const hasSheetsScope = await verifyTokenHasSpreadsheetsScope(credential.accessToken);
    if (!hasSheetsScope) {
      cachedAccessToken = null;
      throw new Error('MISSING_SHEETS_SCOPE');
    }
    cachedAccessToken = credential.accessToken;
    notifyAuthStateUpdated();
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
};

export const googleSignOut = async (): Promise<void> => {
  await auth.signOut();
  cachedAccessToken = null;
  notifyAuthStateUpdated();
};

export function loadGoogleSheetsConfig(): GoogleSheetsLinkConfig | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(GOOGLE_SHEETS_CONFIG_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<GoogleSheetsLinkConfig>;
    if (!parsed || typeof parsed.spreadsheetId !== 'string' || !parsed.spreadsheetId.trim()) {
      return null;
    }
    return {
      spreadsheetId: parsed.spreadsheetId.trim(),
      spreadsheetTitle: parsed.spreadsheetTitle || 'Mizaniyati Google Sheet',
      spreadsheetUrl:
        parsed.spreadsheetUrl ||
        `https://docs.google.com/spreadsheets/d/${parsed.spreadsheetId.trim()}/edit`,
      autoSyncEnabled: Boolean(parsed.autoSyncEnabled),
      lastSyncAt: parsed.lastSyncAt,
      lastSyncStatus: parsed.lastSyncStatus || 'idle',
      lastSyncSummary: parsed.lastSyncSummary,
      lastError: parsed.lastError,
      linkedAccountEmail: parsed.linkedAccountEmail,
      hasPendingLocalChanges: Boolean(parsed.hasPendingLocalChanges),
      lastLocalChangeAt: parsed.lastLocalChangeAt,
      lastSyncedFingerprint: parsed.lastSyncedFingerprint,
      syncCount: typeof parsed.syncCount === 'number' ? parsed.syncCount : undefined,
    };
  } catch {
    return null;
  }
}

export function saveGoogleSheetsConfig(config: GoogleSheetsLinkConfig | null): void {
  try {
    if (typeof localStorage === 'undefined') return;
    if (!config) {
      localStorage.removeItem(GOOGLE_SHEETS_CONFIG_KEY);
    } else {
      // Never store any OAuth token in localStorage
      const safeConfig: GoogleSheetsLinkConfig = {
        spreadsheetId: config.spreadsheetId,
        spreadsheetTitle: config.spreadsheetTitle,
        spreadsheetUrl: config.spreadsheetUrl,
        autoSyncEnabled: Boolean(config.autoSyncEnabled),
        lastSyncAt: config.lastSyncAt,
        lastSyncStatus: config.lastSyncStatus,
        lastSyncSummary: config.lastSyncSummary,
        lastError: config.lastError,
        linkedAccountEmail: config.linkedAccountEmail,
        hasPendingLocalChanges: Boolean(config.hasPendingLocalChanges),
        lastLocalChangeAt: config.lastLocalChangeAt,
        lastSyncedFingerprint: config.lastSyncedFingerprint,
        syncCount: typeof config.syncCount === 'number' ? config.syncCount : undefined,
      };
      localStorage.setItem(GOOGLE_SHEETS_CONFIG_KEY, JSON.stringify(safeConfig));
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(GOOGLE_SHEETS_CONFIG_EVENT));
    }
  } catch {}
}

export function extractSpreadsheetId(input: string): string | null {
  const trimmed = (input || '').trim();
  if (!trimmed) return null;
  const urlMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (urlMatch && urlMatch[1]) {
    return urlMatch[1];
  }
  if (/^[a-zA-Z0-9-_]{18,}$/.test(trimmed)) {
    return trimmed;
  }
  return null;
}

async function sheetsFetchJson<T>(
  url: string,
  accessToken: string,
  init?: RequestInit
): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  });

  if (res.status === 401) {
    clearCachedAccessToken();
  }

  if (!res.ok) {
    const errBody = await res.json().catch(() => null);
    const apiErr = errBody?.error;
    const apiMsg = String(apiErr?.message || `HTTP ${res.status}`);
    const apiStatus = apiErr?.status ? String(apiErr.status) : undefined;
    const reasons: string[] = [];
    let activationUrl: string | undefined;

    if (Array.isArray(apiErr?.errors)) {
      for (const e of apiErr.errors) {
        if (e?.reason) reasons.push(String(e.reason));
      }
    }
    if (Array.isArray(apiErr?.details)) {
      for (const d of apiErr.details) {
        if (d?.reason) reasons.push(String(d.reason));
        if (d?.metadata?.activationUrl && !activationUrl) {
          activationUrl = String(d.metadata.activationUrl);
        }
      }
    }

    const joined = `${apiMsg} ${apiStatus || ''} ${reasons.join(' ')}`.toLowerCase();
    const isScopeError =
      joined.includes('access_token_scope_insufficient') ||
      joined.includes('insufficient authentication scopes') ||
      joined.includes('insufficientpermissions') ||
      joined.includes('insufficient_scope');
    const isServiceDisabled =
      joined.includes('service_disabled') ||
      joined.includes('accessnotconfigured') ||
      joined.includes('has not been used in project') ||
      joined.includes('is disabled');

    if (isScopeError) {
      clearCachedAccessToken();
    }

    throw new GoogleSheetsApiError({
      message: `${res.status}: ${apiMsg}`,
      status: res.status,
      apiStatus,
      reasons,
      activationUrl,
      isScopeError,
      isServiceDisabled,
    });
  }

  return res.json() as Promise<T>;
}

export async function getSpreadsheetMetadata(
  spreadsheetId: string,
  accessToken: string
): Promise<SpreadsheetMetadata> {
  const data = await sheetsFetchJson<{
    spreadsheetId: string;
    spreadsheetUrl?: string;
    properties?: { title?: string };
    sheets?: Array<{ properties?: { title?: string } }>;
  }>(
    `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}?fields=spreadsheetId,spreadsheetUrl,properties.title,sheets.properties.title`,
    accessToken
  );

  return {
    spreadsheetId: data.spreadsheetId,
    spreadsheetUrl:
      data.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${data.spreadsheetId}/edit`,
    title: data.properties?.title || 'Mizaniyati Sheet',
    sheetTitles: (data.sheets || [])
      .map((s) => s.properties?.title || '')
      .filter((t): t is string => Boolean(t)),
  };
}

async function ensureManagedTabsExist(
  meta: SpreadsheetMetadata,
  accessToken: string
): Promise<void> {
  const existing = new Set(meta.sheetTitles);
  const requests = ALL_MANAGED_TABS.filter((tab) => !existing.has(tab)).map((tab) => ({
    addSheet: {
      properties: {
        title: tab,
        hidden: tab === BACKUP_TAB_NAME,
      },
    },
  }));

  if (requests.length === 0) return;

  await sheetsFetchJson(
    `${SHEETS_API_BASE}/${encodeURIComponent(meta.spreadsheetId)}:batchUpdate`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({ requests }),
    }
  );
}

function buildSheetTabRows(payload: CompleteAppBackupPayload): {
  summaryRows: (string | number)[][];
  monthsRows: (string | number)[][];
  envelopesRows: (string | number)[][];
  expensesRows: (string | number)[][];
  accountsTransfersRows: (string | number)[][];
  goalsOpsRows: (string | number)[][];
  backupRows: (string | number)[][];
} {
  const monthsEntries = Object.entries(payload.months || {}).sort(([a], [b]) => a.localeCompare(b));

  let totalResourcesAll = 0;
  let totalSpentAll = 0;
  monthsEntries.forEach(([, mo]) => {
    totalResourcesAll += getBudgetTotalResources(mo);
    totalSpentAll += calculateTotalSpent(mo.expenses || []);
  });

  const summaryRows: (string | number)[][] = [
    ['ميزانيتي - نسخة احتياطية منظمة (Google Sheets)', 'Mizaniyati Backup'],
    ['تاريخ وآخر تحديث (Exported At)', payload.exportedAt],
    ['الشهر النشط (Active Month)', payload.activeMonthId],
    ['عدد الشهور (Months)', payload.summary.monthsCount],
    ['عدد الأظرفة (Envelopes)', payload.summary.envelopesCount],
    ['عدد المصاريف (Expenses)', payload.summary.expensesCount],
    ['عدد التحويلات والسحوبات', payload.summary.extraTransfersCount + payload.summary.accountTransfersCount + payload.summary.bankWithdrawalsCount],
    ['عدد الأهداف المالية (Goals)', payload.summary.goalsCount],
    ['عدد القروض (Loans)', payload.summary.loansCount],
    ['عدد المهام اليومية (Tasks)', payload.summary.tasksCount],
    ['إجمالي الموارد لكل الشهور (MAD)', Number(totalResourcesAll.toFixed(2))],
    ['إجمالي المصاريف لكل الشهور (MAD)', Number(totalSpentAll.toFixed(2))],
    ['الرصيد الصافي التراكمي (MAD)', Number((totalResourcesAll - totalSpentAll).toFixed(2))],
    ['ملاحظة مهمة', 'تبويب _Mizaniyati_Backup_Data يحتوي على النسخة الكاملة لاستعادة 100% من البيانات دون فقدان أي شيء.'],
  ];

  const monthsRows: (string | number)[][] = [
    ['Month ID', 'Year', 'Month', 'Payday Day', 'Total Resources (MAD)', 'Total Spent (MAD)', 'Remaining (MAD)', 'Envelopes Count', 'Expenses Count', 'CIH (MAD)', 'Attijari (MAD)', 'Especes (MAD)'],
  ];

  const envelopesRows: (string | number)[][] = [
    ['Month ID', 'Envelope ID', 'Name', 'Category', 'Type', 'Allocated (MAD)', 'Spent (MAD)', 'Remaining (MAD)', 'Is Paid'],
  ];

  const expensesRows: (string | number)[][] = [
    ['Month ID', 'Expense ID', 'Date', 'Time', 'Description', 'Amount (MAD)', 'Payment Source', 'Envelope Name', 'Week', 'Location'],
  ];

  for (const [mId, mo] of monthsEntries) {
    const resources = getBudgetTotalResources(mo);
    const spent = calculateTotalSpent(mo.expenses || []);
    const remaining = getBudgetRemainingBalance(mo);
    const itemNameMap = new Map<string, string>();
    const itemSpentMap = new Map<string, number>();

    (mo.expenses || []).forEach((exp) => {
      if (exp.itemId) {
        itemSpentMap.set(
          exp.itemId,
          (itemSpentMap.get(exp.itemId) || 0) + (Number(exp.amount) || 0)
        );
      }
    });

    (mo.items || []).forEach((it) => {
      itemNameMap.set(it.id, it.name);
      const itSpent = itemSpentMap.get(it.id) || 0;
      envelopesRows.push([
        mId,
        it.id,
        it.name,
        it.category,
        it.expenseType || 'variable',
        Number((it.allocatedAmount || 0).toFixed(2)),
        Number(itSpent.toFixed(2)),
        Number(((it.allocatedAmount || 0) - itSpent).toFixed(2)),
        it.isPaid ? 'Yes' : 'No',
      ]);
    });

    monthsRows.push([
      mId,
      mo.year,
      mo.month,
      mo.paydayStartDay || 1,
      Number(resources.toFixed(2)),
      Number(spent.toFixed(2)),
      Number(remaining.toFixed(2)),
      (mo.items || []).length,
      (mo.expenses || []).length,
      Number((mo.soldeBreakdown?.cih || 0).toFixed(2)),
      Number((mo.soldeBreakdown?.attijari || 0).toFixed(2)),
      Number((mo.soldeBreakdown?.especes || 0).toFixed(2)),
    ]);

    (mo.expenses || []).forEach((exp) => {
      expensesRows.push([
        mId,
        exp.id,
        exp.date,
        exp.time || '',
        exp.description || '',
        Number((exp.amount || 0).toFixed(2)),
        exp.paymentSource || 'especes',
        (exp.itemId && itemNameMap.get(exp.itemId)) || 'Direct',
        exp.weekNumber || '',
        exp.location?.placeName || '',
      ]);
    });
  }

  const accountsTransfersRows: (string | number)[][] = [
    ['Type', 'Month ID', 'Date', 'Time', 'From / Source', 'To / Target', 'Amount (MAD)', 'Note'],
  ];

  for (const [mId, mo] of monthsEntries) {
    (mo.extraTransfers || []).forEach((tr) => {
      accountsTransfersRows.push([
        'Extra Income',
        mId,
        tr.date || '',
        tr.time || '',
        tr.sourceLabel || tr.category || '',
        tr.targetAccount || '',
        Number((tr.amount || 0).toFixed(2)),
        tr.note || '',
      ]);
    });
    (mo.accountTransfers || []).forEach((tr) => {
      accountsTransfersRows.push([
        'Account Transfer',
        mId,
        tr.date || '',
        tr.time || '',
        tr.fromAccount || '',
        tr.toAccount || '',
        Number((tr.amount || 0).toFixed(2)),
        tr.note || '',
      ]);
    });
  }

  (payload.bankWithdrawals || []).forEach((w) => {
    accountsTransfersRows.push([
      'Bank Withdrawal',
      w.monthId || '',
      w.date || '',
      w.time || '',
      w.fromBank || '',
      w.targetItemName || 'especes',
      Number((w.amount || 0).toFixed(2)),
      w.note || w.channel || '',
    ]);
  });

  const goalsOpsRows: (string | number)[][] = [
    ['Section', 'ID', 'Title / Label', 'Amount / Target (MAD)', 'Saved / Paid (MAD)', 'Date / Deadline', 'Status / Notes'],
  ];

  (payload.goals || []).forEach((g) => {
    goalsOpsRows.push([
      'Goal',
      g.id,
      g.title,
      Number((g.targetAmount || 0).toFixed(2)),
      Number((g.currentAmount || 0).toFixed(2)),
      g.targetDate || '',
      g.category || '',
    ]);
  });

  (payload.personalLoans || []).forEach((l) => {
    goalsOpsRows.push([
      l.direction === 'lent' ? 'Loan (Lent)' : 'Loan (Borrowed)',
      l.id,
      l.personName,
      Number((l.amount || 0).toFixed(2)),
      Number((l.paidAmount || 0).toFixed(2)),
      l.dueDate || l.date,
      l.settled ? 'Settled' : l.note || 'Open',
    ]);
  });

  (payload.scheduledExpenses || []).forEach((s) => {
    goalsOpsRows.push([
      'Scheduled Expense',
      s.id,
      s.title,
      Number((s.amount || 0).toFixed(2)),
      0,
      s.dueDate,
      s.isLogged ? 'Logged' : 'Pending',
    ]);
  });

  (payload.postponedItems || []).forEach((p) => {
    goalsOpsRows.push([
      'Postponed Item',
      p.id,
      p.title,
      Number((p.amount || 0).toFixed(2)),
      0,
      p.targetMonth || '',
      p.isResolved ? 'Resolved' : 'Pending',
    ]);
  });

  const serializedPayload = JSON.stringify(payload);
  const chunks: string[] = [];
  for (let i = 0; i < serializedPayload.length; i += JSON_CHUNK_SIZE) {
    chunks.push(serializedPayload.slice(i, i + JSON_CHUNK_SIZE));
  }

  const backupRows: (string | number)[][] = [
    ['MIZANIYATI_BACKUP_V4', payload.exportedAt, chunks.length, serializedPayload.length],
    ...chunks.map((chunk, idx) => [chunk, idx + 1, chunk.length]),
  ];

  return {
    summaryRows,
    monthsRows,
    envelopesRows,
    expensesRows,
    accountsTransfersRows,
    goalsOpsRows,
    backupRows,
  };
}

async function writeAllManagedTabs(
  spreadsheetId: string,
  payload: CompleteAppBackupPayload,
  accessToken: string,
  skipClear = false
): Promise<void> {
  const {
    summaryRows,
    monthsRows,
    envelopesRows,
    expensesRows,
    accountsTransfersRows,
    goalsOpsRows,
    backupRows,
  } = buildSheetTabRows(payload);

  if (!skipClear) {
    // Clear previously written managed columns first so deleted rows never linger
    await sheetsFetchJson(
      `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}/values:batchClear`,
      accessToken,
      {
        method: 'POST',
        body: JSON.stringify({
          ranges: [
            `'${SUMMARY_TAB_NAME}'!A:Z`,
            `'${MONTHS_TAB_NAME}'!A:Z`,
            `'${ENVELOPES_TAB_NAME}'!A:Z`,
            `'${EXPENSES_TAB_NAME}'!A:Z`,
            `'${ACCOUNTS_TRANSFERS_TAB_NAME}'!A:Z`,
            `'${GOALS_OPS_TAB_NAME}'!A:Z`,
            `'${BACKUP_TAB_NAME}'!A:D`,
          ],
        }),
      }
    );
  }

  await sheetsFetchJson(
    `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}/values:batchUpdate`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        valueInputOption: 'RAW',
        data: [
          { range: `'${SUMMARY_TAB_NAME}'!A1`, values: summaryRows },
          { range: `'${MONTHS_TAB_NAME}'!A1`, values: monthsRows },
          { range: `'${ENVELOPES_TAB_NAME}'!A1`, values: envelopesRows },
          { range: `'${EXPENSES_TAB_NAME}'!A1`, values: expensesRows },
          { range: `'${ACCOUNTS_TRANSFERS_TAB_NAME}'!A1`, values: accountsTransfersRows },
          { range: `'${GOALS_OPS_TAB_NAME}'!A1`, values: goalsOpsRows },
          { range: `'${BACKUP_TAB_NAME}'!A1`, values: backupRows },
        ],
      }),
    }
  );
}

export async function createMizaniyatiSpreadsheet(
  payload: CompleteAppBackupPayload,
  accessToken: string,
  customTitle?: string
): Promise<SpreadsheetMetadata> {
  const title =
    (customTitle || '').trim() ||
    `ميزانيتي - حفظ المعطيات التلقائي (${new Date().toISOString().slice(0, 10)})`;

  // Important: omit invalid locale like fr_MA; use valid timeZone Africa/Casablanca
  const created = await sheetsFetchJson<{
    spreadsheetId: string;
    spreadsheetUrl?: string;
    properties?: { title?: string };
    sheets?: Array<{ properties?: { title?: string } }>;
  }>(SHEETS_API_BASE, accessToken, {
    method: 'POST',
    body: JSON.stringify({
      properties: {
        title,
        timeZone: 'Africa/Casablanca',
      },
      sheets: ALL_MANAGED_TABS.map((tabTitle) => ({
        properties: {
          title: tabTitle,
          hidden: tabTitle === BACKUP_TAB_NAME,
          ...(tabTitle !== BACKUP_TAB_NAME
            ? { gridProperties: { frozenRowCount: 1 } }
            : {}),
        },
      })),
    }),
  });

  const meta: SpreadsheetMetadata = {
    spreadsheetId: created.spreadsheetId,
    spreadsheetUrl:
      created.spreadsheetUrl ||
      `https://docs.google.com/spreadsheets/d/${created.spreadsheetId}/edit`,
    title: created.properties?.title || title,
    sheetTitles: ALL_MANAGED_TABS.map((t) => t),
  };

  await writeAllManagedTabs(meta.spreadsheetId, payload, accessToken, true);
  return meta;
}

export async function peekSpreadsheetBackupHeader(
  spreadsheetId: string,
  accessToken: string
): Promise<{
  exportedAt: string | null;
  spreadsheetTitle: string;
  hasBackupTab: boolean;
}> {
  const meta = await getSpreadsheetMetadata(spreadsheetId, accessToken);
  if (!meta.sheetTitles.includes(BACKUP_TAB_NAME)) {
    return {
      exportedAt: null,
      spreadsheetTitle: meta.title,
      hasBackupTab: false,
    };
  }

  const headerRes = await sheetsFetchJson<{ values?: string[][] }>(
    `${SHEETS_API_BASE}/${encodeURIComponent(meta.spreadsheetId)}/values/'${BACKUP_TAB_NAME}'!A1:D1`,
    accessToken
  );

  const row = headerRes.values?.[0];
  if (!row || row[0] !== 'MIZANIYATI_BACKUP_V4') {
    return {
      exportedAt: null,
      spreadsheetTitle: meta.title,
      hasBackupTab: true,
    };
  }

  return {
    exportedAt: row[1] ? String(row[1]) : null,
    spreadsheetTitle: meta.title,
    hasBackupTab: true,
  };
}

export async function saveBackupToSpreadsheet(
  spreadsheetId: string,
  payload: CompleteAppBackupPayload,
  accessToken: string
): Promise<SpreadsheetMetadata> {
  const meta = await getSpreadsheetMetadata(spreadsheetId, accessToken);
  await ensureManagedTabsExist(meta, accessToken);
  await writeAllManagedTabs(meta.spreadsheetId, payload, accessToken);
  return meta;
}

export async function loadBackupFromSpreadsheet(
  spreadsheetId: string,
  accessToken: string
): Promise<LoadedSheetBackup> {
  const meta = await getSpreadsheetMetadata(spreadsheetId, accessToken);
  if (!meta.sheetTitles.includes(BACKUP_TAB_NAME)) {
    throw new Error(
      `Missing backup tab ${BACKUP_TAB_NAME} in spreadsheet ${meta.title}`
    );
  }

  const valuesRes = await sheetsFetchJson<{
    values?: string[][];
  }>(
    `${SHEETS_API_BASE}/${encodeURIComponent(meta.spreadsheetId)}/values/'${BACKUP_TAB_NAME}'!A1:D1000`,
    accessToken
  );

  const rows = valuesRes.values || [];
  if (rows.length < 2 || rows[0]?.[0] !== 'MIZANIYATI_BACKUP_V4') {
    throw new Error('No valid Mizaniyati backup snapshot found in this spreadsheet.');
  }

  const exportedAt = String(rows[0]?.[1] || '');
  const rawJson = rows
    .slice(1)
    .map((row) => String(row[0] || ''))
    .join('');

  const parsed = JSON.parse(rawJson) as Record<string, unknown>;
  if (!parsed || typeof parsed !== 'object' || !parsed.months || typeof parsed.months !== 'object') {
    throw new Error('Invalid Mizaniyati backup payload in Google Sheet.');
  }

  return {
    spreadsheetId: meta.spreadsheetId,
    spreadsheetTitle: meta.title,
    spreadsheetUrl: meta.spreadsheetUrl,
    exportedAt,
    payload: parsed,
  };
}
