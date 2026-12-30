import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  ExternalLink,
  FolderGit2,
  GitBranch,
  GitCommitHorizontal,
  Link2,
  Loader2,
  Lock,
  LogOut,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Unlink,
  Upload,
} from 'lucide-react';
import { Language } from '../i18n/translations';
import { CompleteAppBackupPayload } from '../utils/backupSnapshot';
import { computeBackupFingerprint } from '../utils/sheetsSyncPlanner';
import {
  GitHubLinkConfig,
  isSafeHttpsUrl,
  isTrustedOAuthOrigin,
} from '../utils/githubSyncPlanner';
import {
  GITHUB_AUTH_EVENT,
  GITHUB_CONFIG_EVENT,
  GitHubAuthStatus,
  GitHubCommitItem,
  GitHubRepoItem,
  createGitHubBackupRepo,
  fetchBackupFromGitHub,
  fetchGitHubAuthStatus,
  fetchGitHubAuthUrl,
  fetchGitHubCommits,
  listGitHubRepos,
  loadGitHubConfig,
  logoutGitHubSession,
  notifyGitHubAuthChanged,
  pushBackupToGitHub,
  saveGitHubConfig,
  translateGitHubError,
} from '../services/githubSyncService';

export const GitHubMarkIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="currentColor"
    aria-hidden="true"
    className={className}
  >
    <path d="M12 0.297C5.37 0.297 0 5.67 0 12.297c0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
  </svg>
);

interface GitHubSyncCardProps {
  lang: Language;
  buildBackupSnapshot: () => CompleteAppBackupPayload;
  onRestoreBackup: (payload: Record<string, unknown>, mode: 'replace' | 'merge') => void;
  onSyncCompleted?: (message: string) => void;
  compact?: boolean;
}

export const GitHubSyncCard: React.FC<GitHubSyncCardProps> = ({
  lang,
  buildBackupSnapshot,
  onRestoreBackup,
  onSyncCompleted,
  compact = false,
}) => {
  const isAr = lang === 'ar';

  const [authStatus, setAuthStatus] = useState<GitHubAuthStatus | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [connecting, setConnecting] = useState(false);
  const [config, setConfig] = useState<GitHubLinkConfig | null>(() => loadGitHubConfig());
  const [repos, setRepos] = useState<GitHubRepoItem[]>([]);
  const [loadingRepos, setLoadingRepos] = useState(false);
  const [selectedRepoFullName, setSelectedRepoFullName] = useState('');
  const [newRepoName, setNewRepoName] = useState('mizaniyati-budget-backup');
  const [filePathInput, setFilePathInput] = useState(config?.filePath || 'mizaniyati-backup.json');
  const [commits, setCommits] = useState<GitHubCommitItem[]>([]);
  const [loadingCommits, setLoadingCommits] = useState(false);
  const [showCommits, setShowCommits] = useState(false);

  const [busyAction, setBusyAction] = useState<
    null | 'create_repo' | 'push' | 'restore' | 'logout'
  >(null);
  const [restoreConfirmOpen, setRestoreConfirmOpen] = useState(false);
  const [restoreMode, setRestoreMode] = useState<'merge' | 'replace'>('merge');
  const [unlinkConfirmOpen, setUnlinkConfirmOpen] = useState(false);
  const [copiedCallback, setCopiedCallback] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(
    null
  );

  const popupRef = useRef<Window | null>(null);
  const pollTimerRef = useRef<number | null>(null);

  const stopPolling = useCallback(() => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  const refreshAuthStatus = useCallback(async (broadcast = false) => {
    try {
      const status = await fetchGitHubAuthStatus();
      setAuthStatus(status);
      if (broadcast) {
        notifyGitHubAuthChanged(status);
      }
      return status;
    } catch {
      const fallback: GitHubAuthStatus = {
        configured: false,
        connected: false,
        user: null,
        callbackUrl: `${window.location.origin}/auth/callback`,
      };
      setAuthStatus(fallback);
      return fallback;
    } finally {
      setLoadingStatus(false);
    }
  }, []);

  const loadReposList = useCallback(async () => {
    setLoadingRepos(true);
    try {
      const list = await listGitHubRepos();
      setRepos(list);
      if (list.length > 0) {
        setSelectedRepoFullName((prev) => prev || list[0].fullName);
      }
    } catch (err) {
      setFeedback({ type: 'error', text: translateGitHubError(err, lang) });
    } finally {
      setLoadingRepos(false);
    }
  }, [lang]);

  const loadRecentCommits = useCallback(async (cfg: GitHubLinkConfig) => {
    setLoadingCommits(true);
    try {
      const list = await fetchGitHubCommits(cfg);
      setCommits(list);
    } catch {
      setCommits([]);
    } finally {
      setLoadingCommits(false);
    }
  }, []);

  // Initial status fetch & event listeners
  useEffect(() => {
    void refreshAuthStatus(false);

    const onCfgChange = () => {
      const latest = loadGitHubConfig();
      setConfig(latest);
      if (latest?.filePath) {
        setFilePathInput(latest.filePath);
      }
    };
    const onAuthEvent = (e: Event) => {
      const detail = (e as CustomEvent<GitHubAuthStatus | null>).detail;
      if (detail) {
        setAuthStatus(detail);
      } else {
        void refreshAuthStatus(false);
      }
    };

    window.addEventListener(GITHUB_CONFIG_EVENT, onCfgChange);
    window.addEventListener(GITHUB_AUTH_EVENT, onAuthEvent);
    return () => {
      window.removeEventListener(GITHUB_CONFIG_EVENT, onCfgChange);
      window.removeEventListener(GITHUB_AUTH_EVENT, onAuthEvent);
    };
  }, [refreshAuthStatus]);

  // Load repositories when connected and no repo is linked yet
  useEffect(() => {
    if (authStatus?.connected && !config) {
      void loadReposList();
    }
  }, [authStatus?.connected, config, loadReposList]);

  // Load recent commits when toggled open
  useEffect(() => {
    if (showCommits && authStatus?.connected && config) {
      void loadRecentCommits(config);
    }
  }, [showCommits, authStatus?.connected, config, loadRecentCommits]);

  // OAuth popup postMessage listener (strict exact same-origin + popup handle check)
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (!isTrustedOAuthOrigin(event.origin)) return;
      if (!popupRef.current || event.source !== popupRef.current) return;

      if (event.data?.type === 'OAUTH_AUTH_SUCCESS') {
        stopPolling();
        popupRef.current = null;
        setConnecting(false);
        setFeedback({
          type: 'success',
          text: isAr
            ? 'تم ربط حسابك في GitHub بنجاح ✓'
            : 'Compte GitHub connecté avec succès ✓',
        });
        void refreshAuthStatus(true);
      } else if (event.data?.type === 'OAUTH_AUTH_ERROR') {
        stopPolling();
        popupRef.current = null;
        setConnecting(false);
        setFeedback({
          type: 'error',
          text: translateGitHubError(event.data?.error || 'Authentication failed', lang),
        });
      }
    };

    window.addEventListener('message', handleMessage);
    return () => {
      window.removeEventListener('message', handleMessage);
      stopPolling();
    };
  }, [isAr, lang, refreshAuthStatus, stopPolling]);

  const handleConnectGitHub = async () => {
    setFeedback(null);
    setConnecting(true);
    try {
      const { url } = await fetchGitHubAuthUrl();
      // Open GitHub OAuth provider URL directly (never a container route)
      const popup = window.open(url, 'oauth_popup', 'width=620,height=720');
      if (!popup) {
        setConnecting(false);
        setFeedback({
          type: 'error',
          text: isAr
            ? 'المتصفح حظر النافذة المنبثقة. اسمح بالنوافذ المنبثقة لهذا الموقع ثم أعد المحاولة.'
            : 'Veuillez autoriser les popups pour ce site afin de connecter votre compte GitHub.',
        });
        return;
      }

      popupRef.current = popup;
      stopPolling();
      pollTimerRef.current = window.setInterval(async () => {
        if (!popup.closed) return;
        stopPolling();
        popupRef.current = null;
        setConnecting(false);
        // Re-check status in case a strict COOP header severed window.opener
        const updated = await refreshAuthStatus(true);
        if (updated.connected) {
          setFeedback({
            type: 'success',
            text: isAr
              ? 'تم ربط حسابك في GitHub بنجاح ✓'
              : 'Compte GitHub connecté avec succès ✓',
          });
        }
      }, 500);
    } catch (err) {
      setConnecting(false);
      setFeedback({ type: 'error', text: translateGitHubError(err, lang) });
    }
  };

  const handleDisconnectGitHub = async () => {
    setBusyAction('logout');
    setFeedback(null);
    try {
      await logoutGitHubSession();
      setRepos([]);
      setCommits([]);
      setFeedback({
        type: 'info',
        text: isAr ? 'تم قطع الاتصال بحساب GitHub.' : 'Déconnecté de GitHub.',
      });
    } catch (err) {
      setFeedback({ type: 'error', text: translateGitHubError(err, lang) });
    } finally {
      setBusyAction(null);
    }
  };

  const handleCreatePrivateRepoAndSync = async () => {
    const trimmedName = newRepoName.trim() || 'mizaniyati-budget-backup';
    const cleanPath = (filePathInput.trim() || 'mizaniyati-backup.json').replace(/^\/+/, '');
    setBusyAction('create_repo');
    setFeedback(null);
    try {
      const created = await createGitHubBackupRepo({
        name: trimmedName,
        description: 'Mizaniyati personal budget continuous cloud backup',
        isPrivate: true,
      });
      const snapshot = buildBackupSnapshot();
      const fingerprint = computeBackupFingerprint(snapshot);

      const newCfg: GitHubLinkConfig = {
        owner: created.owner,
        repo: created.name,
        fullName: created.fullName,
        branch: created.defaultBranch || 'main',
        filePath: cleanPath.endsWith('.json') ? cleanPath : `${cleanPath}.json`,
        htmlUrl: created.htmlUrl,
        isPrivate: created.isPrivate,
        autoSyncEnabled: true,
        includeReadmeSummary: true,
        linkedLogin: authStatus?.user?.login,
        lastSyncStatus: 'syncing',
      };
      saveGitHubConfig(newCfg);

      const pushRes = await pushBackupToGitHub({
        config: newCfg,
        snapshot,
        commitMessage: `Initial Mizaniyati backup (${snapshot.activeMonthId})`,
      });

      const syncedCfg: GitHubLinkConfig = {
        ...newCfg,
        lastSyncAt: pushRes.updatedAt,
        lastSyncStatus: 'synced',
        lastSyncSummary: `${snapshot.summary.monthsCount}M · ${snapshot.summary.expensesCount}E · ${snapshot.summary.goalsCount}G`,
        lastCommitSha: pushRes.commitSha,
        lastCommitUrl: pushRes.commitUrl,
        lastSyncedFingerprint: fingerprint,
        hasPendingLocalChanges: false,
        lastError: undefined,
        syncCount: 1,
      };
      saveGitHubConfig(syncedCfg);
      setConfig(syncedCfg);

      const okMsg = isAr
        ? `تم إنشاء المستودع الخاص «${created.fullName}» وحفظ بياناتك وتفعيل التحديث التلقائي ✓`
        : `Dépôt privé « ${created.fullName} » créé et sauvegarde initiale effectuée ✓`;
      setFeedback({ type: 'success', text: okMsg });
      onSyncCompleted?.(okMsg);
    } catch (err) {
      setFeedback({ type: 'error', text: translateGitHubError(err, lang) });
    } finally {
      setBusyAction(null);
    }
  };

  const handleLinkExistingRepo = () => {
    const repo = repos.find((r) => r.fullName === selectedRepoFullName);
    if (!repo) return;
    const rawPath = (filePathInput.trim() || 'mizaniyati-backup.json').replace(/^\/+/, '');
    const normalizedPath = rawPath.endsWith('.json') ? rawPath : `${rawPath}.json`;

    const linkedCfg: GitHubLinkConfig = {
      owner: repo.owner,
      repo: repo.name,
      fullName: repo.fullName,
      branch: repo.defaultBranch || 'main',
      filePath: normalizedPath,
      htmlUrl: repo.htmlUrl,
      isPrivate: repo.isPrivate,
      autoSyncEnabled: true,
      includeReadmeSummary: true,
      linkedLogin: authStatus?.user?.login,
      lastSyncStatus: 'idle',
      hasPendingLocalChanges: true,
      syncCount: 0,
    };
    saveGitHubConfig(linkedCfg);
    setConfig(linkedCfg);
    setFeedback({
      type: 'success',
      text: isAr
        ? `تم ربط المستودع «${repo.fullName}» بنجاح. اضغط «حفظ الآن» أو «استعادة» للمزامنة.`
        : `Dépôt « ${repo.fullName} » lié. Cliquez sur Sauvegarder ou Restaurer.`,
    });
  };

  const handlePushNow = async () => {
    if (!config) return;
    setBusyAction('push');
    setFeedback(null);
    const snapshot = buildBackupSnapshot();
    const fingerprint = computeBackupFingerprint(snapshot);

    saveGitHubConfig({
      ...config,
      lastSyncStatus: 'syncing',
      lastError: undefined,
    });

    try {
      const pushRes = await pushBackupToGitHub({ config, snapshot });
      const updated: GitHubLinkConfig = {
        ...config,
        lastSyncAt: pushRes.updatedAt,
        lastSyncStatus: 'synced',
        lastSyncSummary: `${snapshot.summary.monthsCount}M · ${snapshot.summary.expensesCount}E · ${snapshot.summary.goalsCount}G`,
        lastCommitSha: pushRes.commitSha,
        lastCommitUrl: pushRes.commitUrl,
        lastSyncedFingerprint: fingerprint,
        hasPendingLocalChanges: false,
        lastError: undefined,
        syncCount: (config.syncCount || 0) + 1,
      };
      saveGitHubConfig(updated);
      setConfig(updated);
      if (showCommits) {
        void loadRecentCommits(updated);
      }

      const okMsg = isAr
        ? `تم حفظ وتحديث جميع معطياتك في GitHub (${config.fullName}) ✓`
        : `Toutes vos données ont été sauvegardées sur GitHub (${config.fullName}) ✓`;
      setFeedback({ type: 'success', text: okMsg });
      onSyncCompleted?.(okMsg);
    } catch (err) {
      const msg = translateGitHubError(err, lang);
      saveGitHubConfig({
        ...config,
        lastSyncStatus: 'error',
        hasPendingLocalChanges: true,
        lastError: msg,
      });
      setFeedback({ type: 'error', text: msg });
    } finally {
      setBusyAction(null);
    }
  };

  const handleConfirmRestore = async () => {
    if (!config) return;
    setBusyAction('restore');
    setFeedback(null);
    try {
      const result = await fetchBackupFromGitHub(config);
      onRestoreBackup(result.payload, restoreMode);
      setRestoreConfirmOpen(false);
      const okMsg = isAr
        ? restoreMode === 'merge'
          ? `تم دمج البيانات المستعادة من GitHub (${config.fullName}) بنجاح ✓`
          : `تمت الاستعادة الكاملة من GitHub (${config.fullName}) بنجاح ✓`
        : restoreMode === 'merge'
        ? `Fusion intelligente réussie depuis GitHub (${config.fullName}) ✓`
        : `Restauration complète réussie depuis GitHub (${config.fullName}) ✓`;
      setFeedback({ type: 'success', text: okMsg });
      onSyncCompleted?.(okMsg);
    } catch (err) {
      setFeedback({ type: 'error', text: translateGitHubError(err, lang) });
    } finally {
      setBusyAction(null);
    }
  };

  const handleToggleAutoSync = () => {
    if (!config) return;
    const next: GitHubLinkConfig = {
      ...config,
      autoSyncEnabled: !config.autoSyncEnabled,
    };
    saveGitHubConfig(next);
    setConfig(next);
  };

  const handleToggleReadme = () => {
    if (!config) return;
    const next: GitHubLinkConfig = {
      ...config,
      includeReadmeSummary: !config.includeReadmeSummary,
    };
    saveGitHubConfig(next);
    setConfig(next);
  };

  const handleUnlinkRepo = () => {
    saveGitHubConfig(null);
    setConfig(null);
    setCommits([]);
    setShowCommits(false);
    setUnlinkConfirmOpen(false);
    setFeedback({
      type: 'info',
      text: isAr ? 'تم فك ربط المستودع المحلي (النسخ المحفوظة في GitHub تبقى آمنة).' : 'Dépôt délié (vos sauvegardes GitHub restent intactes).',
    });
    if (authStatus?.connected) {
      void loadReposList();
    }
  };

  const displayCallbackUrl =
    authStatus?.callbackUrl && authStatus.callbackUrl.startsWith('https://')
      ? authStatus.callbackUrl
      : typeof window !== 'undefined'
      ? `${window.location.origin}/auth/callback`
      : authStatus?.callbackUrl || '/auth/callback';

  const handleCopyCallbackUrl = () => {
    if (!navigator.clipboard?.writeText) return;
    void navigator.clipboard.writeText(displayCallbackUrl).then(() => {
      setCopiedCallback(true);
      window.setTimeout(() => setCopiedCallback(false), 2000);
    });
  };

  const formattedLastSync = config?.lastSyncAt
    ? new Date(config.lastSyncAt).toLocaleString(isAr ? 'ar-MA' : 'fr-FR', {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : null;

  return (
    <div
      className={`rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-gradient-to-br from-slate-50 via-white to-slate-100/70 dark:from-slate-900/90 dark:via-slate-900 dark:to-slate-950/90 ${
        compact ? 'p-3.5' : 'p-4'
      } space-y-3.5 shadow-xs`}
    >
      {/* Card Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-950 flex items-center justify-center shrink-0 shadow-sm">
            <GitHubMarkIcon className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <h4 className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white">
                {isAr ? 'الربط والنسخ الاحتياطي عبر GitHub' : 'Synchronisation & Sauvegarde GitHub'}
              </h4>
              {config?.autoSyncEnabled && authStatus?.connected && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 text-[10px] font-bold">
                  <Sparkles className="w-2.5 h-2.5" />
                  {isAr ? 'مزامنة مستمرة' : 'Auto actif'}
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5 leading-relaxed">
              {isAr
                ? 'احفظ نسخة كاملة ومؤرخة من ميزانيتك داخل مستودع GitHub خاص مع سجل للإصدارات وإمكانية الاستعادة في أي وقت.'
                : 'Sauvegardez et versionnez votre budget complet dans un dépôt GitHub privé avec historique et restauration.'}
            </p>
          </div>
        </div>

        {authStatus?.connected && (
          <button
            type="button"
            onClick={handleDisconnectGitHub}
            disabled={busyAction === 'logout'}
            title={isAr ? 'قطع الاتصال بـ GitHub' : 'Déconnecter GitHub'}
            aria-label={isAr ? 'قطع الاتصال بـ GitHub' : 'Déconnecter GitHub'}
            className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-slate-600 dark:text-slate-300 hover:text-rose-600 dark:hover:text-rose-300 text-[11px] font-bold flex items-center gap-1 shrink-0 transition-colors cursor-pointer"
          >
            {busyAction === 'logout' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <LogOut className="w-3.5 h-3.5" />
            )}
            <span className="hidden sm:inline">{isAr ? 'خروج' : 'Sortir'}</span>
          </button>
        )}
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={`p-2.5 rounded-xl border text-[11px] font-semibold flex items-start gap-2 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
              : feedback.type === 'error'
              ? 'bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
              : 'bg-sky-50 dark:bg-sky-950/50 border-sky-200 dark:border-sky-800 text-sky-800 dark:text-sky-200'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          )}
          <span className="flex-1 leading-relaxed">{feedback.text}</span>
        </div>
      )}

      {/* Loading State */}
      {loadingStatus ? (
        <div className="p-4 rounded-xl bg-white/80 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 flex items-center justify-center gap-2 text-xs text-slate-500">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>{isAr ? 'جاري التحقق من حالة الاتصال بـ GitHub...' : 'Vérification de la connexion GitHub...'}</span>
        </div>
      ) : !authStatus?.connected ? (
        /* Disconnected State */
        <div className="space-y-3">
          {!authStatus?.configured && (
            <div className="p-3 rounded-xl bg-amber-50/90 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/70 space-y-2 text-[11px] text-amber-900 dark:text-amber-200">
              <div className="font-bold flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                <span>
                  {isAr
                    ? 'لتفعيل الربط المباشر بـ GitHub OAuth:'
                    : 'Configuration requise pour GitHub OAuth :'}
                </span>
              </div>
              <ol className="list-decimal list-inside space-y-1 text-[10.5px] leading-relaxed text-amber-800 dark:text-amber-300">
                <li>
                  {isAr ? (
                    <>
                      أنشئ تطبيق OAuth في{' '}
                      <bdi dir="ltr" className="font-mono font-semibold">
                        GitHub → Developer settings → OAuth Apps
                      </bdi>
                      .
                    </>
                  ) : (
                    'Créez une OAuth App dans GitHub (Settings → Developer settings → OAuth Apps).'
                  )}
                </li>
                <li>
                  {isAr
                    ? 'أضف رابط الاستدعاء (Callback URL) التالي في إعدادات GitHub:'
                    : 'Ajoutez cette URL de rappel (Callback URL) dans GitHub :'}
                </li>
              </ol>
              <div className="flex items-center gap-1.5 bg-white/90 dark:bg-slate-900/90 border border-amber-200 dark:border-amber-800 rounded-lg px-2.5 py-1.5">
                <code className="text-[10px] font-mono text-slate-800 dark:text-slate-200 truncate flex-1 select-all" dir="ltr">
                  {displayCallbackUrl}
                </code>
                <button
                  type="button"
                  onClick={handleCopyCallbackUrl}
                  aria-label={isAr ? 'نسخ رابط الاستدعاء' : 'Copier URL callback'}
                  className="px-2 py-1 rounded-md bg-amber-100 dark:bg-amber-900/60 hover:bg-amber-200 text-amber-900 dark:text-amber-100 text-[10px] font-bold flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  {copiedCallback ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedCallback ? (isAr ? 'نُسخ' : 'Copié') : (isAr ? 'نسخ' : 'Copier')}</span>
                </button>
              </div>
              <p className="text-[10.5px] text-amber-800 dark:text-amber-300 leading-relaxed">
                {isAr ? (
                  <>
                    ثم أضف المتغيرين{' '}
                    <bdi dir="ltr" className="font-mono font-bold">
                      GITHUB_CLIENT_ID
                    </bdi>{' '}
                    و{' '}
                    <bdi dir="ltr" className="font-mono font-bold">
                      GITHUB_CLIENT_SECRET
                    </bdi>{' '}
                    في{' '}
                    <bdi dir="ltr" className="font-mono font-semibold">
                      Settings &gt; Secrets
                    </bdi>
                    .
                  </>
                ) : (
                  'Ensuite ajoutez GITHUB_CLIENT_ID et GITHUB_CLIENT_SECRET dans Settings > Secrets.'
                )}
              </p>
            </div>
          )}

          {config && (
            <div className="p-2.5 rounded-xl bg-white dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2 text-[11px]">
              <div className="flex items-center gap-2 min-w-0">
                <FolderGit2 className="w-4 h-4 text-slate-700 dark:text-slate-300 shrink-0" />
                <div className="truncate">
                  <span className="font-bold text-slate-800 dark:text-slate-100" dir="ltr">
                    {config.fullName}
                  </span>
                  {config.hasPendingLocalChanges && (
                    <span className="ms-1.5 text-[10px] font-bold text-amber-600 dark:text-amber-400">
                      • {isAr ? 'تعديلات بانتظار الرفع' : 'En attente'}
                    </span>
                  )}
                </div>
              </div>
              <span className="text-[10px] font-mono text-slate-500 shrink-0">{config.branch}</span>
            </div>
          )}

          <button
            type="button"
            onClick={handleConnectGitHub}
            disabled={connecting}
            className="w-full py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-950 font-extrabold text-xs flex items-center justify-center gap-2 shadow-sm transition-all active:scale-[0.99] disabled:opacity-60 cursor-pointer"
          >
            {connecting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <GitHubMarkIcon className="w-4 h-4" />
            )}
            <span>
              {connecting
                ? isAr
                  ? 'جاري فتح نافذة GitHub...'
                  : 'Connexion à GitHub...'
                : isAr
                ? 'ربط حساب GitHub'
                : 'Connecter avec GitHub'}
            </span>
          </button>
        </div>
      ) : (
        /* Connected State */
        <div className="space-y-3">
          {/* Connected Profile Strip */}
          {authStatus.user && (
            <div className="p-2.5 rounded-xl bg-white dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                {isSafeHttpsUrl(authStatus.user.avatarUrl) ? (
                  <img
                    src={authStatus.user.avatarUrl}
                    alt={authStatus.user.login}
                    className="w-8 h-8 rounded-full border border-slate-200 dark:border-slate-600 shrink-0"
                  />
                ) : (
                  <div className="w-8 h-8 rounded-full bg-slate-900 text-white flex items-center justify-center shrink-0">
                    <GitHubMarkIcon className="w-4 h-4" />
                  </div>
                )}
                <div className="min-w-0">
                  <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                    {authStatus.user.name}
                  </div>
                  <div className="text-[10.5px] font-mono text-slate-500 dark:text-slate-400 truncate" dir="ltr">
                    @{authStatus.user.login}
                  </div>
                </div>
              </div>
              {isSafeHttpsUrl(authStatus.user.htmlUrl) && (
                <a
                  href={authStatus.user.htmlUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[11px] font-bold text-slate-600 dark:text-slate-300 hover:text-emerald-600 flex items-center gap-1 shrink-0"
                >
                  <span>GitHub</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
          )}

          {/* No Linked Repo Yet: Create Private Repo or Pick Existing */}
          {!config ? (
            <div className="space-y-3">
              {/* Quick Create Private Backup Repo */}
              <div className="p-3 rounded-xl bg-white dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 text-emerald-600" />
                    {isAr ? 'إنشاء مستودع خاص جديد للنسخ الاحتياطي' : 'Créer un dépôt privé dédié'}
                  </span>
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300">
                    {isAr ? 'خاص (Private)' : 'Privé'}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10.5px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                      {isAr ? 'اسم المستودع' : 'Nom du dépôt'}
                    </label>
                    <input
                      type="text"
                      value={newRepoName}
                      onChange={(e) => setNewRepoName(e.target.value)}
                      dir="ltr"
                      placeholder="mizaniyati-budget-backup"
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-mono text-slate-900 dark:text-white outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[10.5px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                      {isAr ? 'مسار ملف النسخة (.json)' : 'Chemin du fichier (.json)'}
                    </label>
                    <input
                      type="text"
                      value={filePathInput}
                      onChange={(e) => setFilePathInput(e.target.value)}
                      dir="ltr"
                      placeholder="mizaniyati-backup.json"
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-mono text-slate-900 dark:text-white outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleCreatePrivateRepoAndSync}
                  disabled={busyAction !== null || !newRepoName.trim()}
                  className="w-full py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  {busyAction === 'create_repo' ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Plus className="w-4 h-4" />
                  )}
                  <span>
                    {busyAction === 'create_repo'
                      ? isAr
                        ? 'جاري الإنشاء والحفظ...'
                        : 'Création et sauvegarde...'
                      : isAr
                      ? 'إنشاء مستودع خاص وحفظ البيانات الآن'
                      : 'Créer le dépôt privé & sauvegarder'}
                  </span>
                </button>
              </div>

              {/* Or Select Existing Repo */}
              <div className="p-3 rounded-xl bg-white dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                    <Link2 className="w-3.5 h-3.5 text-sky-600" />
                    {isAr ? 'أو ربط مستودع موجود في حسابك' : 'Ou lier un dépôt existant'}
                  </span>
                  <button
                    type="button"
                    onClick={loadReposList}
                    disabled={loadingRepos}
                    className="text-[11px] font-bold text-sky-600 hover:text-sky-700 flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className={`w-3 h-3 ${loadingRepos ? 'animate-spin' : ''}`} />
                    <span>{isAr ? 'تحديث' : 'Actualiser'}</span>
                  </button>
                </div>

                {loadingRepos ? (
                  <div className="py-2 text-center text-[11px] text-slate-500">
                    {isAr ? 'جاري جلب مستودعاتك...' : 'Chargement de vos dépôts...'}
                  </div>
                ) : repos.length === 0 ? (
                  <p className="text-[11px] text-slate-500">
                    {isAr
                      ? 'لم يتم العثور على مستودعات قابلة للكتابة. يمكنك إنشاء مستودع خاص جديد أعلاه.'
                      : 'Aucun dépôt trouvé. Créez un nouveau dépôt privé ci-dessus.'}
                  </p>
                ) : (
                  <div className="flex flex-col sm:flex-row gap-2">
                    <select
                      aria-label={isAr ? 'اختر مستودع GitHub' : 'Sélectionner un dépôt GitHub'}
                      value={selectedRepoFullName}
                      onChange={(e) => setSelectedRepoFullName(e.target.value)}
                      dir="ltr"
                      className="flex-1 px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-mono text-slate-900 dark:text-white outline-none focus:border-sky-500"
                    >
                      {repos.map((r) => (
                        <option key={r.id} value={r.fullName}>
                          {r.fullName} {r.isPrivate ? '(Private)' : '(Public)'}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={handleLinkExistingRepo}
                      disabled={!selectedRepoFullName}
                      className="px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-slate-700 dark:hover:bg-slate-600 text-white text-xs font-bold shrink-0 cursor-pointer"
                    >
                      {isAr ? 'ربط المستودع' : 'Lier'}
                    </button>
                  </div>
                )}
              </div>
            </div>
          ) : (
            /* Linked Repo Dashboard */
            <div className="space-y-3">
              <div className="p-3 rounded-xl bg-white dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <FolderGit2 className="w-4 h-4 text-slate-800 dark:text-slate-200 shrink-0" />
                      {isSafeHttpsUrl(config.htmlUrl) ? (
                        <a
                          href={config.htmlUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          dir="ltr"
                          className="text-xs font-extrabold text-slate-900 dark:text-white hover:text-emerald-600 underline-offset-2 hover:underline truncate"
                        >
                          {config.fullName}
                        </a>
                      ) : (
                        <span className="text-xs font-extrabold text-slate-900 dark:text-white truncate" dir="ltr">
                          {config.fullName}
                        </span>
                      )}
                      {config.isPrivate && (
                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-[10px] font-bold">
                          <Lock className="w-2.5 h-2.5" />
                          {isAr ? 'خاص' : 'Privé'}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2.5 mt-1 text-[10.5px] text-slate-500 dark:text-slate-400 flex-wrap font-mono" dir="ltr">
                      <span className="inline-flex items-center gap-1">
                        <GitBranch className="w-3 h-3" />
                        {config.branch}
                      </span>
                      <span>{config.filePath}</span>
                      {config.lastCommitSha && isSafeHttpsUrl(config.lastCommitUrl) && (
                        <a
                          href={config.lastCommitUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 hover:underline"
                        >
                          <GitCommitHorizontal className="w-3 h-3" />
                          {config.lastCommitSha.slice(0, 7)}
                        </a>
                      )}
                    </div>
                  </div>

                  {!unlinkConfirmOpen && (
                    <button
                      type="button"
                      onClick={() => setUnlinkConfirmOpen(true)}
                      title={isAr ? 'فك ربط المستودع' : 'Délier le dépôt'}
                      aria-label={isAr ? 'فك ربط المستودع' : 'Délier le dépôt'}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                    >
                      <Unlink className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {unlinkConfirmOpen && (
                  <div className="p-2 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-bold text-rose-800 dark:text-rose-200">
                      {isAr ? 'تأكيد فك ربط هذا المستودع؟' : 'Délier ce dépôt ?'}
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setUnlinkConfirmOpen(false)}
                        className="px-2 py-1 rounded bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold cursor-pointer"
                      >
                        {isAr ? 'إلغاء' : 'Annuler'}
                      </button>
                      <button
                        type="button"
                        onClick={handleUnlinkRepo}
                        className="px-2 py-1 rounded bg-rose-600 text-white font-bold cursor-pointer"
                      >
                        {isAr ? 'تأكيد' : 'Oui'}
                      </button>
                    </div>
                  </div>
                )}

                {formattedLastSync && (
                  <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-100 dark:border-slate-700/70 text-[10.5px] text-slate-500 dark:text-slate-400">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3 h-3 text-emerald-500" />
                      {isAr ? `آخر حفظ: ${formattedLastSync}` : `Dernier push : ${formattedLastSync}`}
                    </span>
                    {config.hasPendingLocalChanges && (
                      <span className="font-bold text-amber-600 dark:text-amber-400">
                        {isAr ? 'تعديلات جديدة بانتظار الرفع' : 'Modifs en attente'}
                      </span>
                    )}
                  </div>
                )}
              </div>

              {/* Continuous Sync & README Toggles */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <label className="p-2.5 rounded-xl bg-white dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2 cursor-pointer">
                  <span className="text-[11px] font-bold text-slate-800 dark:text-slate-200">
                    {isAr ? 'تحديث تلقائي مستمر' : 'Synchro auto continue'}
                  </span>
                  <input
                    type="checkbox"
                    checked={config.autoSyncEnabled}
                    onChange={handleToggleAutoSync}
                    className="w-4 h-4 accent-emerald-600 cursor-pointer"
                  />
                </label>

                <label className="p-2.5 rounded-xl bg-white dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2 cursor-pointer">
                  <span className="text-[11px] font-bold text-slate-800 dark:text-slate-200">
                    {isAr ? 'ملخص README.md' : 'Résumé README.md'}
                  </span>
                  <input
                    type="checkbox"
                    checked={config.includeReadmeSummary}
                    onChange={handleToggleReadme}
                    className="w-4 h-4 accent-emerald-600 cursor-pointer"
                  />
                </label>
              </div>

              {/* Primary Push & Restore Actions */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handlePushNow}
                  disabled={busyAction !== null}
                  className="py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-xs transition-colors cursor-pointer"
                >
                  {busyAction === 'push' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Upload className="w-3.5 h-3.5" />
                  )}
                  <span>{isAr ? 'حفظ في GitHub' : 'Sauver sur GitHub'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setRestoreConfirmOpen((v) => !v)}
                  disabled={busyAction !== null}
                  className="py-2.5 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-slate-700 dark:hover:bg-slate-600 disabled:opacity-60 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-xs transition-colors cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{isAr ? 'استعادة من GitHub' : 'Restaurer'}</span>
                </button>
              </div>

              {/* Restore Confirmation Box */}
              {restoreConfirmOpen && (
                <div className="p-3 rounded-xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800 space-y-2.5">
                  <div className="text-[11px] font-extrabold text-sky-900 dark:text-sky-200">
                    {isAr
                      ? 'اختر طريقة الاستعادة من مستودع GitHub:'
                      : 'Choisissez le mode de restauration depuis GitHub :'}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <label
                      className={`p-2 rounded-lg border text-[11px] font-bold flex items-center gap-1.5 cursor-pointer ${
                        restoreMode === 'merge'
                          ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-500 text-emerald-800 dark:text-emerald-200'
                          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <input
                        type="radio"
                        name="githubRestoreMode"
                        checked={restoreMode === 'merge'}
                        onChange={() => setRestoreMode('merge')}
                        className="accent-emerald-600"
                      />
                      <span>{isAr ? 'دمج ذكي (آمن)' : 'Fusion intelligente'}</span>
                    </label>
                    <label
                      className={`p-2 rounded-lg border text-[11px] font-bold flex items-center gap-1.5 cursor-pointer ${
                        restoreMode === 'replace'
                          ? 'bg-rose-50 dark:bg-rose-950/60 border-rose-500 text-rose-800 dark:text-rose-200'
                          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <input
                        type="radio"
                        name="githubRestoreMode"
                        checked={restoreMode === 'replace'}
                        onChange={() => setRestoreMode('replace')}
                        className="accent-rose-600"
                      />
                      <span>{isAr ? 'استبدال شامل' : 'Remplacer tout'}</span>
                    </label>
                  </div>
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setRestoreConfirmOpen(false)}
                      className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[11px] font-bold cursor-pointer"
                    >
                      {isAr ? 'إلغاء' : 'Annuler'}
                    </button>
                    <button
                      type="button"
                      onClick={handleConfirmRestore}
                      disabled={busyAction === 'restore'}
                      className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-[11px] font-extrabold flex items-center gap-1.5 cursor-pointer"
                    >
                      {busyAction === 'restore' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>{isAr ? 'تأكيد الاستعادة' : 'Confirmer'}</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Commit Version History Disclosure */}
              <div>
                <button
                  type="button"
                  onClick={() => setShowCommits((v) => !v)}
                  aria-expanded={showCommits}
                  className="text-[11px] font-bold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white flex items-center gap-1.5 cursor-pointer"
                >
                  <GitCommitHorizontal className="w-3.5 h-3.5" />
                  <span>
                    {showCommits
                      ? isAr
                        ? 'إخفاء سجل النسخ (Commits)'
                        : 'Masquer l’historique des commits'
                      : isAr
                      ? 'عرض سجل النسخ المحفوظة في GitHub'
                      : 'Voir l’historique des sauvegardes GitHub'}
                  </span>
                </button>

                {showCommits && (
                  <div className="mt-2 p-2.5 rounded-xl bg-white dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1.5">
                    {loadingCommits ? (
                      <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
                        <Loader2 className="w-3 h-3 animate-spin" />
                        <span>{isAr ? 'جاري تحميل السجل...' : 'Chargement...'}</span>
                      </div>
                    ) : commits.length === 0 ? (
                      <div className="text-[11px] text-slate-500">
                        {isAr ? 'لا توجد نسخ مسجلة لهذا الملف بعد.' : 'Aucun commit enregistré pour ce fichier.'}
                      </div>
                    ) : (
                      commits.map((c) => (
                        <div
                          key={c.sha}
                          className="flex items-center justify-between gap-2 text-[10.5px] py-1 border-b last:border-b-0 border-slate-100 dark:border-slate-700/60"
                        >
                          <div className="min-w-0 truncate text-slate-700 dark:text-slate-200 font-medium">
                            {c.message}
                          </div>
                          <div className="flex items-center gap-2 shrink-0 font-mono text-[10px] text-slate-500" dir="ltr">
                            <span>{c.date ? new Date(c.date).toLocaleDateString() : ''}</span>
                            {isSafeHttpsUrl(c.htmlUrl) && (
                              <a
                                href={c.htmlUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-emerald-600 dark:text-emerald-400 hover:underline font-bold"
                              >
                                {c.shortSha}
                              </a>
                            )}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
