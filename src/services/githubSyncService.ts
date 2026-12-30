import { CompleteAppBackupPayload } from '../utils/backupSnapshot';
import {
  GitHubLinkConfig,
  buildGitHubReadmeSummary,
} from '../utils/githubSyncPlanner';

export const GITHUB_CONFIG_STORAGE_KEY = 'mizaniyati_github_sync_config_v1';
export const GITHUB_CONFIG_EVENT = 'mizaniyati:github-config-updated';
export const GITHUB_AUTH_EVENT = 'mizaniyati:github-auth-updated';

export interface GitHubAuthUser {
  id: number;
  login: string;
  name: string;
  avatarUrl: string;
  htmlUrl: string;
}

export interface GitHubAuthStatus {
  configured: boolean;
  connected: boolean;
  user: GitHubAuthUser | null;
  callbackUrl: string;
}

export interface GitHubRepoItem {
  id: number;
  name: string;
  fullName: string;
  owner: string;
  isPrivate: boolean;
  defaultBranch: string;
  htmlUrl: string;
  updatedAt: string;
}

export interface GitHubCommitItem {
  sha: string;
  shortSha: string;
  message: string;
  date: string;
  author: string;
  htmlUrl: string;
}

export interface GitHubSyncPushResult {
  ok: boolean;
  commitSha?: string;
  commitUrl?: string;
  fileUrl?: string;
  filePath: string;
  updatedAt: string;
}

export interface GitHubBackupReadResult {
  ok: boolean;
  payload: Record<string, unknown>;
  sha?: string;
  htmlUrl?: string;
  exportedAt?: string;
}

let cachedAuthStatus: GitHubAuthStatus | null = null;

export function getCachedGitHubAuthStatus(): GitHubAuthStatus | null {
  return cachedAuthStatus;
}

export function loadGitHubConfig(): GitHubLinkConfig | null {
  try {
    const raw = localStorage.getItem(GITHUB_CONFIG_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<GitHubLinkConfig>;
    if (!parsed || typeof parsed.owner !== 'string' || typeof parsed.repo !== 'string') {
      return null;
    }
    return {
      owner: parsed.owner,
      repo: parsed.repo,
      fullName: parsed.fullName || `${parsed.owner}/${parsed.repo}`,
      branch: parsed.branch || 'main',
      filePath: parsed.filePath || 'mizaniyati-backup.json',
      htmlUrl: parsed.htmlUrl || `https://github.com/${parsed.owner}/${parsed.repo}`,
      isPrivate: parsed.isPrivate !== false,
      autoSyncEnabled: Boolean(parsed.autoSyncEnabled),
      includeReadmeSummary: parsed.includeReadmeSummary !== false,
      linkedLogin: parsed.linkedLogin,
      lastSyncAt: parsed.lastSyncAt,
      lastSyncStatus: parsed.lastSyncStatus || 'idle',
      lastSyncSummary: parsed.lastSyncSummary,
      lastCommitSha: parsed.lastCommitSha,
      lastCommitUrl: parsed.lastCommitUrl,
      lastSyncedFingerprint: parsed.lastSyncedFingerprint,
      hasPendingLocalChanges: Boolean(parsed.hasPendingLocalChanges),
      lastLocalChangeAt: parsed.lastLocalChangeAt,
      lastError: parsed.lastError,
      syncCount: typeof parsed.syncCount === 'number' ? parsed.syncCount : 0,
    };
  } catch {
    return null;
  }
}

export function saveGitHubConfig(config: GitHubLinkConfig | null): void {
  try {
    if (!config) {
      localStorage.removeItem(GITHUB_CONFIG_STORAGE_KEY);
    } else {
      localStorage.setItem(GITHUB_CONFIG_STORAGE_KEY, JSON.stringify(config));
    }
    window.dispatchEvent(new CustomEvent(GITHUB_CONFIG_EVENT, { detail: config }));
  } catch {
    // ignore storage quota failures
  }
}

export function notifyGitHubAuthChanged(status: GitHubAuthStatus | null): void {
  cachedAuthStatus = status;
  try {
    window.dispatchEvent(new CustomEvent(GITHUB_AUTH_EVENT, { detail: status }));
  } catch {
    // ignore
  }
}

export async function fetchGitHubAuthStatus(): Promise<GitHubAuthStatus> {
  const resp = await fetch('/api/auth/status', {
    credentials: 'include',
    cache: 'no-store',
  });
  if (!resp.ok) {
    throw new Error('Failed to check GitHub connection status');
  }
  const data = (await resp.json()) as GitHubAuthStatus;
  cachedAuthStatus = data;
  return data;
}

export async function fetchGitHubAuthUrl(): Promise<{ url: string; callbackUrl: string }> {
  const resp = await fetch('/api/auth/url', {
    credentials: 'include',
    cache: 'no-store',
  });
  const data = (await resp.json().catch(() => ({}))) as {
    url?: string;
    callbackUrl?: string;
    error?: string;
    code?: string;
  };
  if (!resp.ok || !data.url) {
    const err = new Error(data.error || 'Failed to start GitHub authorization');
    (err as Error & { code?: string }).code = data.code;
    throw err;
  }
  return {
    url: data.url,
    callbackUrl: data.callbackUrl || `${window.location.origin}/auth/callback`,
  };
}

export async function logoutGitHubSession(): Promise<void> {
  const resp = await fetch('/api/auth/logout', {
    method: 'POST',
    credentials: 'include',
  });
  if (!resp.ok) {
    const data = await resp.json().catch(() => ({} as { error?: string }));
    throw new Error(data?.error || 'Failed to disconnect GitHub');
  }
  notifyGitHubAuthChanged({
    configured: cachedAuthStatus?.configured ?? true,
    connected: false,
    user: null,
    callbackUrl: cachedAuthStatus?.callbackUrl || `${window.location.origin}/auth/callback`,
  });
}

export async function listGitHubRepos(): Promise<GitHubRepoItem[]> {
  const resp = await fetch('/api/github/repos', {
    credentials: 'include',
    cache: 'no-store',
  });
  const data = (await resp.json().catch(() => ({}))) as {
    repos?: GitHubRepoItem[];
    error?: string;
    code?: string;
  };
  if (!resp.ok) {
    if (resp.status === 401) {
      notifyGitHubAuthChanged({
        configured: cachedAuthStatus?.configured ?? true,
        connected: false,
        user: null,
        callbackUrl: cachedAuthStatus?.callbackUrl || `${window.location.origin}/auth/callback`,
      });
    }
    throw new Error(data.error || 'Failed to list GitHub repositories');
  }
  return Array.isArray(data.repos) ? data.repos : [];
}

export async function createGitHubBackupRepo(params: {
  name: string;
  description?: string;
  isPrivate?: boolean;
}): Promise<GitHubRepoItem> {
  const resp = await fetch('/api/github/repos', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: params.name,
      description: params.description,
      isPrivate: params.isPrivate !== false,
    }),
  });
  const data = (await resp.json().catch(() => ({}))) as {
    repo?: GitHubRepoItem;
    error?: string;
  };
  if (!resp.ok || !data.repo) {
    throw new Error(data.error || 'Failed to create GitHub repository');
  }
  return data.repo;
}

export async function pushBackupToGitHub(params: {
  config: GitHubLinkConfig;
  snapshot: CompleteAppBackupPayload;
  commitMessage?: string;
}): Promise<GitHubSyncPushResult> {
  const { config, snapshot, commitMessage } = params;
  const readmeContent = config.includeReadmeSummary
    ? buildGitHubReadmeSummary(snapshot, config.filePath)
    : undefined;

  const resp = await fetch('/api/github/sync', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      owner: config.owner,
      repo: config.repo,
      branch: config.branch,
      filePath: config.filePath,
      payload: snapshot,
      readmeContent,
      commitMessage:
        commitMessage ||
        `Mizaniyati backup (${snapshot.activeMonthId}) — ${snapshot.summary.expensesCount} expenses`,
    }),
  });

  const data = (await resp.json().catch(() => ({}))) as Partial<GitHubSyncPushResult> & {
    error?: string;
  };
  if (!resp.ok || !data.ok) {
    if (resp.status === 401) {
      notifyGitHubAuthChanged({
        configured: cachedAuthStatus?.configured ?? true,
        connected: false,
        user: null,
        callbackUrl: cachedAuthStatus?.callbackUrl || `${window.location.origin}/auth/callback`,
      });
    }
    throw new Error(data.error || 'Failed to save backup to GitHub');
  }

  return {
    ok: true,
    commitSha: data.commitSha,
    commitUrl: data.commitUrl,
    fileUrl: data.fileUrl,
    filePath: data.filePath || config.filePath,
    updatedAt: data.updatedAt || new Date().toISOString(),
  };
}

export async function fetchBackupFromGitHub(
  config: Pick<GitHubLinkConfig, 'owner' | 'repo' | 'branch' | 'filePath'>
): Promise<GitHubBackupReadResult> {
  const qs = new URLSearchParams({
    owner: config.owner,
    repo: config.repo,
    branch: config.branch,
    filePath: config.filePath,
  });
  const resp = await fetch(`/api/github/backup?${qs.toString()}`, {
    credentials: 'include',
    cache: 'no-store',
  });
  const data = (await resp.json().catch(() => ({}))) as Partial<GitHubBackupReadResult> & {
    error?: string;
    code?: string;
  };
  if (!resp.ok || !data.payload) {
    throw new Error(data.error || 'Could not load backup from GitHub');
  }
  return {
    ok: true,
    payload: data.payload,
    sha: data.sha,
    htmlUrl: data.htmlUrl,
    exportedAt: data.exportedAt,
  };
}

export async function fetchGitHubCommits(
  config: Pick<GitHubLinkConfig, 'owner' | 'repo' | 'branch' | 'filePath'>
): Promise<GitHubCommitItem[]> {
  const qs = new URLSearchParams({
    owner: config.owner,
    repo: config.repo,
    branch: config.branch,
    filePath: config.filePath,
  });
  const resp = await fetch(`/api/github/commits?${qs.toString()}`, {
    credentials: 'include',
    cache: 'no-store',
  });
  if (!resp.ok) return [];
  const data = (await resp.json().catch(() => ({}))) as { commits?: GitHubCommitItem[] };
  return Array.isArray(data.commits) ? data.commits : [];
}

export function translateGitHubError(err: unknown, lang: 'ar' | 'fr'): string {
  const msg = err instanceof Error ? err.message : String(err || '');
  const lower = msg.toLowerCase();
  if (lower.includes('github_client_id') || lower.includes('not configured')) {
    return lang === 'ar'
      ? 'إعدادات GitHub OAuth غير مكتملة بعد. أضف GITHUB_CLIENT_ID و GITHUB_CLIENT_SECRET في Settings > Secrets.'
      : 'Identifiants GitHub OAuth manquants. Configurez GITHUB_CLIENT_ID et GITHUB_CLIENT_SECRET dans Settings > Secrets.';
  }
  if (lower.includes('unauthorized') || lower.includes('expired') || lower.includes('401')) {
    return lang === 'ar'
      ? 'انتهت جلسة GitHub. اضغط على «ربط حساب GitHub» لإعادة المصادقة.'
      : 'Session GitHub expirée. Cliquez sur « Connecter GitHub » pour vous reconnecter.';
  }
  if (lower.includes('not found') || lower.includes('404')) {
    return lang === 'ar'
      ? 'لم يتم العثور على ملف النسخة الاحتياطية في المستودع المختار بعد. اضغط على «حفظ في GitHub» أولاً.'
      : 'Aucun fichier de sauvegarde trouvé dans ce dépôt. Effectuez d’abord une sauvegarde.';
  }
  if (lower.includes('already exists') || lower.includes('name already exists')) {
    return lang === 'ar'
      ? 'يوجد بالفعل مستودع بهذا الاسم في حسابك. اختره من القائمة أو أدخل اسماً آخر.'
      : 'Un dépôt porte déjà ce nom. Sélectionnez-le dans la liste ou choisissez un autre nom.';
  }
  if (lower.includes('popup')) {
    return lang === 'ar'
      ? 'المتصفح حظر النافذة المنبثقة. اسمح بالنوافذ المنبثقة لهذا الموقع ثم أعد المحاولة.'
      : 'Fenêtre bloquée par le navigateur. Autorisez les popups puis réessayez.';
  }
  return msg || (lang === 'ar' ? 'حدث خطأ أثناء الاتصال بـ GitHub.' : 'Erreur lors de la communication avec GitHub.');
}
