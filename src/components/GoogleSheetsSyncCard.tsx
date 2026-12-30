import React, { useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import {
  FileSpreadsheet,
  Plus,
  Link2,
  RefreshCw,
  CloudDownload,
  ExternalLink,
  LogOut,
  CheckCircle2,
  AlertTriangle,
  Zap,
  Unlink,
  ShieldCheck,
  Clock,
  X,
  Mail,
  ArrowLeftRight,
} from 'lucide-react';
import { Language } from '../i18n/translations';
import { CompleteAppBackupPayload } from '../utils/backupSnapshot';
import { formatDateTimeLatin } from '../utils/budgetUtils';
import {
  clearCachedAccessToken,
  createMizaniyatiSpreadsheet,
  extractGoogleErrorMeta,
  extractSpreadsheetId,
  getAccessToken,
  getCurrentGoogleUser,
  getSpreadsheetMetadata,
  GOOGLE_SHEETS_CONFIG_EVENT,
  googleSignIn,
  googleSignOut,
  googleSwitchAccount,
  initGoogleSheetsAuth,
  loadBackupFromSpreadsheet,
  LoadedSheetBackup,
  loadGoogleSheetsConfig,
  peekSpreadsheetBackupHeader,
  saveBackupToSpreadsheet,
  saveGoogleSheetsConfig,
  SpreadsheetMetadata,
  translateGoogleAuthOrSheetsError,
  GoogleSheetsLinkConfig,
} from '../services/googleSheetsService';
import {
  computeBackupFingerprint,
  detectCloudSyncFreshness,
} from '../utils/sheetsSyncPlanner';

interface GoogleSheetsSyncCardProps {
  lang: Language;
  buildBackupSnapshot: () => CompleteAppBackupPayload;
  onRestoreBackup: (payload: Record<string, unknown>, mode: 'replace' | 'merge') => void;
  onSyncCompleted?: (message: string) => void;
  compact?: boolean;
}

type PendingConfirmation =
  | {
      kind: 'save_existing';
      meta: SpreadsheetMetadata;
      payload: CompleteAppBackupPayload;
      linkOnConfirm: boolean;
    }
  | {
      kind: 'restore_backup';
      loaded: LoadedSheetBackup;
    }
  | {
      kind: 'enable_auto_sync';
      config: GoogleSheetsLinkConfig;
    }
  | {
      kind: 'unlink_sheet';
    }
  | {
      kind: 'account_switched';
      previousEmail?: string;
      newEmail: string;
      existingConfig: GoogleSheetsLinkConfig;
    };

const GoogleLogoIcon: React.FC = () => (
  <svg
    className="w-4 h-4 shrink-0 block"
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 48 48"
    aria-hidden="true"
  >
    <path
      fill="#EA4335"
      d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
    />
    <path
      fill="#4285F4"
      d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
    />
    <path
      fill="#FBBC05"
      d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
    />
    <path
      fill="#34A853"
      d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
    />
    <path fill="none" d="M0 0h48v48H0z" />
  </svg>
);

export const GoogleSheetsSyncCard: React.FC<GoogleSheetsSyncCardProps> = ({
  lang,
  buildBackupSnapshot,
  onRestoreBackup,
  onSyncCompleted,
  compact = false,
}) => {
  const isAr = lang === 'ar';
  const [user, setUser] = useState<User | null>(() => getCurrentGoogleUser());
  const [hasToken, setHasToken] = useState<boolean>(false);
  const [isLoggingIn, setIsLoggingIn] = useState<boolean>(false);
  const [isBusy, setIsBusy] = useState<boolean>(false);
  const [sheetInput, setSheetInput] = useState<string>('');
  const [config, setConfig] = useState<GoogleSheetsLinkConfig | null>(() => loadGoogleSheetsConfig());
  const [statusBanner, setStatusBanner] = useState<{
    type: 'success' | 'error';
    text: string;
    actionKind?: 'regrant_scope' | 'enable_api';
    activationUrl?: string;
  } | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirmation | null>(null);
  const [cloudNewerInfo, setCloudNewerInfo] = useState<{
    exportedAt: string;
    title: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    void getAccessToken().then((tok) => {
      if (active) setHasToken(Boolean(tok));
    });

    const unsubAuth = initGoogleSheetsAuth(
      (authedUser, token) => {
        if (!active) return;
        setUser(authedUser);
        setHasToken(Boolean(token));
      },
      (maybeUser) => {
        if (!active) return;
        setUser(maybeUser);
        setHasToken(false);
      }
    );

    const onConfigUpdated = () => {
      if (!active) return;
      setConfig(loadGoogleSheetsConfig());
    };
    window.addEventListener(GOOGLE_SHEETS_CONFIG_EVENT, onConfigUpdated);

    return () => {
      active = false;
      unsubAuth();
      window.removeEventListener(GOOGLE_SHEETS_CONFIG_EVENT, onConfigUpdated);
    };
  }, []);

  // Lightweight freshness check when signed in with a linked spreadsheet
  useEffect(() => {
    if (!hasToken || !config?.spreadsheetId) {
      setCloudNewerInfo(null);
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const token = await getAccessToken();
        if (!token || cancelled) return;
        const header = await peekSpreadsheetBackupHeader(config.spreadsheetId, token);
        if (cancelled) return;
        const freshness = detectCloudSyncFreshness(config.lastSyncAt, header.exportedAt || undefined);
        if (freshness === 'cloud_newer' && header.exportedAt) {
          setCloudNewerInfo({
            exportedAt: header.exportedAt,
            title: header.spreadsheetTitle || config.spreadsheetTitle,
          });
        } else {
          setCloudNewerInfo(null);
        }
      } catch {
        // Non-blocking freshness peek
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [hasToken, config?.spreadsheetId, config?.lastSyncAt, config?.spreadsheetTitle]);

  const ensureActiveToken = async (): Promise<{ token: string; currentUser: User | null } | null> => {
    const existing = await getAccessToken();
    if (existing) {
      return { token: existing, currentUser: getCurrentGoogleUser() };
    }
    setHasToken(false);
    setStatusBanner({
      type: 'error',
      text: isAr
        ? 'يرجى تسجيل الدخول بحساب Google أولاً لتفعيل الاتصال بـ Google Sheets.'
        : 'Veuillez d’abord vous connecter avec Google pour accéder à Google Sheets.',
    });
    return null;
  };

  const setBannerFromError = (err: unknown) => {
    const errMeta = extractGoogleErrorMeta(err);
    if (errMeta.isAuthOrScopeError) {
      clearCachedAccessToken();
      setHasToken(false);
    }
    setStatusBanner({
      type: 'error',
      text: translateGoogleAuthOrSheetsError(err, lang),
      actionKind: errMeta.isAuthOrScopeError
        ? 'regrant_scope'
        : errMeta.isServiceDisabled && errMeta.activationUrl
        ? 'enable_api'
        : undefined,
      activationUrl: errMeta.activationUrl,
    });
  };

  const handleAuthCompleted = (
    res: { user: User; accessToken: string },
    isExplicitSwitch: boolean
  ) => {
    const prevEmail = config?.linkedAccountEmail || user?.email || undefined;
    const nextEmail = res.user.email || undefined;
    setUser(res.user);
    setHasToken(Boolean(res.accessToken));

    if (config && nextEmail) {
      if (prevEmail && prevEmail.toLowerCase() !== nextEmail.toLowerCase()) {
        setPendingConfirm({
          kind: 'account_switched',
          previousEmail: prevEmail,
          newEmail: nextEmail,
          existingConfig: config,
        });
        setStatusBanner({
          type: 'success',
          text: isAr
            ? `تم تسجيل الدخول بالحساب الجديد (${nextEmail}). اختر ما تريد فعله بالجدول المرتبط حالياً.`
            : `Connecté avec ${nextEmail}. Choisissez l’action pour le Google Sheet déjà lié.`,
        });
        return;
      }

      if (config.linkedAccountEmail !== nextEmail) {
        const nextCfg = { ...config, linkedAccountEmail: nextEmail };
        saveGoogleSheetsConfig(nextCfg);
        setConfig(nextCfg);
      }
    }

    setStatusBanner({
      type: 'success',
      text: isExplicitSwitch
        ? isAr
          ? `تم تغيير حساب Gmail المرتبط بنجاح إلى ${res.user.email || res.user.displayName || 'Google'} ✓`
          : `Compte Gmail changé vers ${res.user.email || 'Google'} ✓`
        : isAr
        ? `تم الاتصال بنجاح بحساب ${res.user.email || res.user.displayName || 'Google'} ✓`
        : `Connecté avec succès (${res.user.email || 'Google'}) ✓`,
    });
  };

  const handleLogin = async () => {
    setStatusBanner(null);
    setIsLoggingIn(true);
    try {
      const res = await googleSignIn();
      handleAuthCompleted(res, false);
    } catch (err) {
      setBannerFromError(err);
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleSwitchAccount = async () => {
    setStatusBanner(null);
    setIsLoggingIn(true);
    try {
      const res = await googleSwitchAccount();
      handleAuthCompleted(res, true);
    } catch (err) {
      setBannerFromError(err);
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    setStatusBanner(null);
    await googleSignOut();
    setUser(null);
    setHasToken(false);
  };

  const executeSwitchKeepExistingSheet = async (
    existingConfig: GoogleSheetsLinkConfig,
    newEmail: string
  ) => {
    setPendingConfirm(null);
    const session = await ensureActiveToken();
    if (!session) return;

    setIsBusy(true);
    try {
      const meta = await getSpreadsheetMetadata(existingConfig.spreadsheetId, session.token);
      const nextCfg: GoogleSheetsLinkConfig = {
        ...existingConfig,
        spreadsheetTitle: meta.title,
        spreadsheetUrl: meta.spreadsheetUrl,
        linkedAccountEmail: newEmail,
        lastError: undefined,
      };
      saveGoogleSheetsConfig(nextCfg);
      setConfig(nextCfg);
      setStatusBanner({
        type: 'success',
        text: isAr
          ? `تم ربط الجدول «${meta.title}» بالحساب ${newEmail} بنجاح ✓`
          : `Le Google Sheet « ${meta.title} » est désormais lié au compte ${newEmail} ✓`,
      });
    } catch (err) {
      setBannerFromError(err);
    } finally {
      setIsBusy(false);
    }
  };

  const executeSwitchCreateNewSheet = async (newEmail: string) => {
    setPendingConfirm(null);
    const session = await ensureActiveToken();
    if (!session) return;

    setIsBusy(true);
    try {
      const payload = buildBackupSnapshot();
      const fingerprint = computeBackupFingerprint(payload);
      const meta = await createMizaniyatiSpreadsheet(payload, session.token);
      const nextCfg: GoogleSheetsLinkConfig = {
        spreadsheetId: meta.spreadsheetId,
        spreadsheetTitle: meta.title,
        spreadsheetUrl: meta.spreadsheetUrl,
        autoSyncEnabled: true,
        lastSyncAt: new Date().toISOString(),
        lastSyncStatus: 'synced',
        lastSyncSummary: `${payload.summary.monthsCount}M · ${payload.summary.expensesCount}E · ${payload.summary.goalsCount}G`,
        linkedAccountEmail: newEmail,
        hasPendingLocalChanges: false,
        lastSyncedFingerprint: fingerprint,
        syncCount: 1,
      };
      saveGoogleSheetsConfig(nextCfg);
      setConfig(nextCfg);
      setCloudNewerInfo(null);
      const msg = isAr
        ? `تم إنشاء جدول جديد في حساب ${newEmail} وحفظ جميع معطياتك بنجاح ✓`
        : `Nouveau Google Sheet créé sur ${newEmail} et données sauvegardées ✓`;
      setStatusBanner({ type: 'success', text: msg });
      onSyncCompleted?.(msg);
    } catch (err) {
      setBannerFromError(err);
    } finally {
      setIsBusy(false);
    }
  };

  const executeSwitchUnlinkOldSheet = (newEmail: string) => {
    setPendingConfirm(null);
    saveGoogleSheetsConfig(null);
    setConfig(null);
    setCloudNewerInfo(null);
    setStatusBanner({
      type: 'success',
      text: isAr
        ? `تم فصل الجدول السابق. أنت متصل الآن بحساب ${newEmail} ويمكنك إنشاء جدول جديد أو ربط جدول آخر.`
        : `Ancien Sheet dissocié. Vous êtes connecté avec ${newEmail}.`,
    });
  };

  const handleCreateNewSheet = async () => {
    setStatusBanner(null);
    const session = await ensureActiveToken();
    if (!session) return;

    setIsBusy(true);
    try {
      const payload = buildBackupSnapshot();
      const fingerprint = computeBackupFingerprint(payload);
      const meta = await createMizaniyatiSpreadsheet(payload, session.token);
      const nextCfg: GoogleSheetsLinkConfig = {
        spreadsheetId: meta.spreadsheetId,
        spreadsheetTitle: meta.title,
        spreadsheetUrl: meta.spreadsheetUrl,
        autoSyncEnabled: true,
        lastSyncAt: new Date().toISOString(),
        lastSyncStatus: 'synced',
        lastSyncSummary: `${payload.summary.monthsCount}M · ${payload.summary.expensesCount}E · ${payload.summary.goalsCount}G`,
        linkedAccountEmail: session.currentUser?.email || undefined,
        hasPendingLocalChanges: false,
        lastSyncedFingerprint: fingerprint,
        syncCount: 1,
      };
      saveGoogleSheetsConfig(nextCfg);
      setConfig(nextCfg);
      setCloudNewerInfo(null);
      const msg = isAr
        ? `تم إنشاء جدول Google Sheet وحفظ جميع معطياتك (${payload.summary.monthsCount} شهور · ${payload.summary.expensesCount} مصاريف) مع تفعيل الحفظ التلقائي ✓`
        : `Google Sheet créé et sauvegardé (${payload.summary.monthsCount} mois · ${payload.summary.expensesCount} dépenses) avec sauvegarde auto activée ✓`;
      setStatusBanner({ type: 'success', text: msg });
      onSyncCompleted?.(msg);
    } catch (err) {
      setBannerFromError(err);
    } finally {
      setIsBusy(false);
    }
  };

  const handlePrepareSaveToLinkedOrInput = async (rawTarget: string, linkOnConfirm: boolean) => {
    setStatusBanner(null);
    const id = extractSpreadsheetId(rawTarget);
    if (!id) {
      setStatusBanner({
        type: 'error',
        text: isAr
          ? 'الرابط أو المعرف غير صالح. الصق رابط Google Sheet كاملاً أو المعرف الخاص به.'
          : 'Lien ou identifiant Google Sheet invalide.',
      });
      return;
    }

    const session = await ensureActiveToken();
    if (!session) return;

    setIsBusy(true);
    try {
      const meta = await getSpreadsheetMetadata(id, session.token);
      const payload = buildBackupSnapshot();
      setPendingConfirm({
        kind: 'save_existing',
        meta,
        payload,
        linkOnConfirm,
      });
    } catch (err) {
      setBannerFromError(err);
    } finally {
      setIsBusy(false);
    }
  };

  const executeConfirmedSave = async (
    meta: SpreadsheetMetadata,
    payload: CompleteAppBackupPayload,
    linkOnConfirm: boolean
  ) => {
    setPendingConfirm(null);
    const session = await ensureActiveToken();
    if (!session) return;

    setIsBusy(true);
    try {
      const fingerprint = computeBackupFingerprint(payload);
      const updatedMeta = await saveBackupToSpreadsheet(meta.spreadsheetId, payload, session.token);
      const nextCfg: GoogleSheetsLinkConfig = {
        spreadsheetId: updatedMeta.spreadsheetId,
        spreadsheetTitle: updatedMeta.title,
        spreadsheetUrl: updatedMeta.spreadsheetUrl,
        autoSyncEnabled: linkOnConfirm ? true : config?.autoSyncEnabled ?? true,
        lastSyncAt: new Date().toISOString(),
        lastSyncStatus: 'synced',
        lastSyncSummary: `${payload.summary.monthsCount}M · ${payload.summary.expensesCount}E · ${payload.summary.goalsCount}G`,
        linkedAccountEmail: session.currentUser?.email || config?.linkedAccountEmail,
        hasPendingLocalChanges: false,
        lastSyncedFingerprint: fingerprint,
        lastError: undefined,
        syncCount: (config?.syncCount || 0) + 1,
      };
      saveGoogleSheetsConfig(nextCfg);
      setConfig(nextCfg);
      setCloudNewerInfo(null);
      if (linkOnConfirm) setSheetInput('');
      const msg = isAr
        ? `تم ربط وتحديث جدول «${updatedMeta.title}» بنجاح (${payload.summary.monthsCount} شهور · ${payload.summary.expensesCount} مصاريف) ✓`
        : `Google Sheet « ${updatedMeta.title} » mis à jour avec succès ✓`;
      setStatusBanner({ type: 'success', text: msg });
      onSyncCompleted?.(msg);
    } catch (err) {
      setBannerFromError(err);
    } finally {
      setIsBusy(false);
    }
  };

  const handlePrepareRestore = async (rawTarget: string) => {
    setStatusBanner(null);
    const id = extractSpreadsheetId(rawTarget);
    if (!id) {
      setStatusBanner({
        type: 'error',
        text: isAr
          ? 'يرجى إدخال رابط أو معرف جدول Google Sheet صالح للاستعادة.'
          : 'Veuillez saisir un lien ou identifiant Google Sheet valide.',
      });
      return;
    }

    const session = await ensureActiveToken();
    if (!session) return;

    setIsBusy(true);
    try {
      const loaded = await loadBackupFromSpreadsheet(id, session.token);
      setPendingConfirm({
        kind: 'restore_backup',
        loaded,
      });
    } catch (err) {
      setBannerFromError(err);
    } finally {
      setIsBusy(false);
    }
  };

  const executeConfirmedRestore = (loaded: LoadedSheetBackup, mode: 'replace' | 'merge') => {
    setPendingConfirm(null);
    onRestoreBackup(loaded.payload, mode);
    const nextCfg: GoogleSheetsLinkConfig = {
      spreadsheetId: loaded.spreadsheetId,
      spreadsheetTitle: loaded.spreadsheetTitle,
      spreadsheetUrl: loaded.spreadsheetUrl,
      autoSyncEnabled: config?.autoSyncEnabled ?? false,
      lastSyncAt: loaded.exportedAt || new Date().toISOString(),
      lastSyncStatus: 'synced',
      linkedAccountEmail: user?.email || config?.linkedAccountEmail,
    };
    saveGoogleSheetsConfig(nextCfg);
    setConfig(nextCfg);
    const msg =
      mode === 'replace'
        ? isAr
          ? `تمت استعادة كافة بياناتك بالكامل من «${loaded.spreadsheetTitle}» بنجاح ✓`
          : `Toutes les données ont été restaurées depuis « ${loaded.spreadsheetTitle} » ✓`
        : isAr
        ? `تم الدمج الذكي للبيانات من «${loaded.spreadsheetTitle}» دون مسح بياناتك الحالية ✓`
        : `Fusion intelligente effectuée depuis « ${loaded.spreadsheetTitle} » ✓`;
    setStatusBanner({ type: 'success', text: msg });
    onSyncCompleted?.(msg);
  };

  const handleToggleAutoSync = () => {
    if (!config) return;
    if (config.autoSyncEnabled) {
      const nextCfg: GoogleSheetsLinkConfig = { ...config, autoSyncEnabled: false };
      saveGoogleSheetsConfig(nextCfg);
      setConfig(nextCfg);
      setStatusBanner({
        type: 'success',
        text: isAr
          ? 'تم إيقاف الحفظ التلقائي في Google Sheets (يبقى الحفظ اليدوي متاحاً).'
          : 'Sauvegarde automatique Google Sheets mise en pause.',
      });
      return;
    }
    setPendingConfirm({
      kind: 'enable_auto_sync',
      config,
    });
  };

  const executeEnableAutoSync = (targetCfg: GoogleSheetsLinkConfig) => {
    setPendingConfirm(null);
    const nextCfg: GoogleSheetsLinkConfig = { ...targetCfg, autoSyncEnabled: true };
    saveGoogleSheetsConfig(nextCfg);
    setConfig(nextCfg);
    setStatusBanner({
      type: 'success',
      text: isAr
        ? 'تم تفعيل الحفظ التلقائي المستمر في Google Sheet بنجاح ✓'
        : 'Sauvegarde automatique Google Sheets activée ✓',
    });
  };

  const executeUnlink = () => {
    setPendingConfirm(null);
    saveGoogleSheetsConfig(null);
    setConfig(null);
    setStatusBanner({
      type: 'success',
      text: isAr
        ? 'تم فصل الارتباط بالجدول محلياً (ملفك في Google Drive محفوظ لم يُحذف).'
        : 'Liaison retirée localement (votre Google Sheet reste intact dans Drive).',
    });
  };

  const renderConfirmationDialog = () => {
    if (!pendingConfirm) return null;

    if (pendingConfirm.kind === 'save_existing') {
      const { meta, payload, linkOnConfirm } = pendingConfirm;
      return (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/65 backdrop-blur-xs"
          onClick={() => setPendingConfirm(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 shadow-2xl overflow-hidden"
          >
            <div className="p-4 bg-emerald-700 text-white flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold text-sm">
                <FileSpreadsheet className="w-4 h-4" />
                <span>
                  {isAr ? 'تأكيد تحديث وحفظ Google Sheet' : 'Confirmer la mise à jour du Google Sheet'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setPendingConfirm(null)}
                className="p-1 rounded-lg hover:bg-white/15 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3 text-xs">
              <p className="text-neutral-700 dark:text-neutral-200 leading-relaxed font-medium">
                {isAr
                  ? `هل تريد بالتأكيد تحديث جدول «${meta.title}» واستبدال نسخة ميزانيتي المحفوظة داخله بأحدث معطياتك؟`
                  : `Voulez-vous vraiment mettre à jour le Google Sheet « ${meta.title} » et remplacer la sauvegarde existante par vos données actuelles ?`}
              </p>

              <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 space-y-1.5 text-[11px]">
                <div className="font-bold text-emerald-900 dark:text-emerald-200">
                  {isAr ? 'المعطيات التي سيتم حفظها وتحديثها:' : 'Données qui seront écrites :'}
                </div>
                <div className="text-emerald-800 dark:text-emerald-300 font-mono">
                  {isAr
                    ? `• ${payload.summary.monthsCount} شهور · ${payload.summary.envelopesCount} أظرفة · ${payload.summary.expensesCount} مصاريف · ${payload.summary.goalsCount} أهداف`
                    : `• ${payload.summary.monthsCount} mois · ${payload.summary.envelopesCount} enveloppes · ${payload.summary.expensesCount} dépenses · ${payload.summary.goalsCount} objectifs`}
                </div>
                <div className="text-emerald-700 dark:text-emerald-400">
                  {isAr
                    ? '• التبويبات المحدثة: Summary, Months, Envelopes, Expenses, Accounts_And_Transfers, Goals_And_Ops, _Mizaniyati_Backup_Data'
                    : '• Onglets mis à jour : Summary, Months, Envelopes, Expenses, Accounts_And_Transfers, Goals_And_Ops, _Mizaniyati_Backup_Data'}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setPendingConfirm(null)}
                  className="px-3.5 py-2 rounded-xl bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 font-bold hover:bg-neutral-200 cursor-pointer"
                >
                  {isAr ? 'إلغاء' : 'Annuler'}
                </button>
                <button
                  type="button"
                  onClick={() => void executeConfirmedSave(meta, payload, linkOnConfirm)}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{isAr ? 'تأكيد الحفظ والتحديث' : 'Confirmer et enregistrer'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      );
    }

    if (pendingConfirm.kind === 'restore_backup') {
      const { loaded } = pendingConfirm;
      const summary = (loaded.payload.summary || {}) as Record<string, number>;
      return (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/65 backdrop-blur-xs"
          onClick={() => setPendingConfirm(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 shadow-2xl overflow-hidden"
          >
            <div className="p-4 bg-sky-700 text-white flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold text-sm">
                <CloudDownload className="w-4 h-4" />
                <span>
                  {isAr ? 'تأكيد الاستعادة من Google Sheet' : 'Restaurer depuis Google Sheet'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setPendingConfirm(null)}
                className="p-1 rounded-lg hover:bg-white/15 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3 text-xs">
              <p className="text-neutral-700 dark:text-neutral-200 leading-relaxed font-medium">
                {isAr
                  ? `تم العثور على نسخة محفوظة صالحة في جدول «${loaded.spreadsheetTitle}». اختر طريقة الاستعادة:`
                  : `Sauvegarde valide trouvée dans « ${loaded.spreadsheetTitle} ». Choisissez le mode de restauration :`}
              </p>

              <div className="p-3 rounded-xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800 space-y-1 text-[11px]">
                {loaded.exportedAt && (
                  <div className="font-bold text-sky-900 dark:text-sky-200">
                    {isAr
                      ? `تاريخ النسخة: ${formatDateTimeLatin(loaded.exportedAt, 'ar')}`
                      : `Date : ${formatDateTimeLatin(loaded.exportedAt, 'fr')}`}
                  </div>
                )}
                <div className="text-sky-800 dark:text-sky-300 font-mono">
                  {isAr
                    ? `• ${summary.monthsCount ?? '?'} شهور · ${summary.envelopesCount ?? '?'} أظرفة · ${summary.expensesCount ?? '?'} مصاريف · ${summary.goalsCount ?? '?'} أهداف`
                    : `• ${summary.monthsCount ?? '?'} mois · ${summary.envelopesCount ?? '?'} enveloppes · ${summary.expensesCount ?? '?'} dépenses · ${summary.goalsCount ?? '?'} objectifs`}
                </div>
              </div>

              <div className="flex flex-col gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => executeConfirmedRestore(loaded, 'merge')}
                  className="w-full py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>
                    {isAr
                      ? 'دمج ذكي (إضافة المعطيات المفقودة دون حذف الحالي)'
                      : 'Fusion intelligente (ajouter sans effacer)'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => executeConfirmedRestore(loaded, 'replace')}
                  className="w-full py-2.5 px-3 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <CloudDownload className="w-3.5 h-3.5" />
                  <span>
                    {isAr
                      ? 'استبدال شامل (استرجاع نسخة Google Sheet 100%)'
                      : 'Remplacement complet (restaurer à 100%)'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setPendingConfirm(null)}
                  className="w-full py-2 rounded-xl bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 font-bold hover:bg-neutral-200 cursor-pointer"
                >
                  {isAr ? 'إلغاء' : 'Annuler'}
                </button>
              </div>
            </div>
          </div>
        </div>
      );
    }

    if (pendingConfirm.kind === 'enable_auto_sync') {
      return (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/65 backdrop-blur-xs"
          onClick={() => setPendingConfirm(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 shadow-2xl overflow-hidden"
          >
            <div className="p-4 bg-emerald-700 text-white flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold text-sm">
                <Zap className="w-4 h-4" />
                <span>
                  {isAr ? 'تأكيد تفعيل الحفظ التلقائي' : 'Activer la sauvegarde automatique'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setPendingConfirm(null)}
                className="p-1 rounded-lg hover:bg-white/15 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-3 text-xs">
              <p className="text-neutral-700 dark:text-neutral-200 leading-relaxed">
                {isAr
                  ? `سيقوم التطبيق بتحديث جدول «${pendingConfirm.config.spreadsheetTitle}» تلقائياً بعد كل تعديل في المصاريف أو الأظرفة أو الأهداف أثناء جلستك المتصلة، حتى تبقى معطياتك محفوظة باستمرار.`
                  : `L’application mettra automatiquement à jour « ${pendingConfirm.config.spreadsheetTitle} » après chaque modification pendant votre session connectée.`}
              </p>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPendingConfirm(null)}
                  className="px-3.5 py-2 rounded-xl bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 font-bold cursor-pointer"
                >
                  {isAr ? 'إلغاء' : 'Annuler'}
                </button>
                <button
                  type="button"
                  onClick={() => executeEnableAutoSync(pendingConfirm.config)}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
                >
                  {isAr ? 'تأكيد التفعيل' : 'Confirmer'}
                </button>
              </div>
            </div>
          </div>
        </div>
      );
    }

    if (pendingConfirm.kind === 'account_switched') {
      const { previousEmail, newEmail, existingConfig } = pendingConfirm;
      return (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/65 backdrop-blur-xs"
          onClick={() => setPendingConfirm(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 shadow-2xl overflow-hidden"
          >
            <div className="p-4 bg-emerald-700 text-white flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold text-sm">
                <ArrowLeftRight className="w-4 h-4" />
                <span>
                  {isAr ? 'تغيير حساب Gmail المرتبط' : 'Changement de compte Gmail'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setPendingConfirm(null)}
                className="p-1 rounded-lg hover:bg-white/15 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3 text-xs">
              <p className="text-neutral-700 dark:text-neutral-200 leading-relaxed font-medium">
                {isAr
                  ? `قمت بتغيير الحساب من (${previousEmail || 'الحساب السابق'}) إلى (${newEmail}). ماذا تريد أن تفعل بالجدول المرتبط حالياً «${existingConfig.spreadsheetTitle}»؟`
                  : `Vous êtes passé de (${previousEmail || 'ancien compte'}) à (${newEmail}). Que souhaitez-vous faire avec le Google Sheet « ${existingConfig.spreadsheetTitle} » ?`}
              </p>

              <div className="flex flex-col gap-2 pt-1">
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void executeSwitchCreateNewSheet(newEmail)}
                  className="w-full py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {isAr
                      ? `إنشاء جدول جديد في حساب ${newEmail} وحفظ كل معطياتي`
                      : `Créer un nouveau Sheet sur ${newEmail} et sauvegarder`}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void executeSwitchKeepExistingSheet(existingConfig, newEmail)}
                  className="w-full py-2.5 px-3 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Link2 className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {isAr
                      ? 'الإبقاء على الجدول الحالي وربطه بالحساب الجديد'
                      : 'Garder le Sheet actuel et vérifier l’accès'}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => executeSwitchUnlinkOldSheet(newEmail)}
                  className="w-full py-2.5 px-3 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Unlink className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {isAr
                      ? 'فصل الجدول السابق فقط والبقاء بالحساب الجديد'
                      : 'Dissocier l’ancien Sheet uniquement'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setPendingConfirm(null)}
                  className="w-full py-2 rounded-xl bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 font-bold hover:bg-neutral-200 cursor-pointer"
                >
                  {isAr ? 'إلغاء' : 'Annuler'}
                </button>
              </div>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div
        className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/65 backdrop-blur-xs"
        onClick={() => setPendingConfirm(null)}
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-sm rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 shadow-2xl overflow-hidden"
        >
          <div className="p-4 space-y-3 text-xs">
            <div className="font-bold text-sm text-neutral-900 dark:text-white flex items-center gap-2">
              <Unlink className="w-4 h-4 text-rose-500" />
              <span>{isAr ? 'فصل الارتباط بالجدول؟' : 'Dissocier ce Google Sheet ?'}</span>
            </div>
            <p className="text-neutral-600 dark:text-neutral-300 leading-relaxed">
              {isAr
                ? 'سيتم إيقاف الربط التلقائي من هذا المتصفح فقط. سيبقى ملفك في Google Drive محفوظاً دون حذف.'
                : 'La liaison locale sera retirée. Votre fichier sur Google Drive ne sera pas supprimé.'}
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingConfirm(null)}
                className="px-3 py-1.5 rounded-xl bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 font-bold cursor-pointer"
              >
                {isAr ? 'إلغاء' : 'Annuler'}
              </button>
              <button
                type="button"
                onClick={executeUnlink}
                className="px-3.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer"
              >
                {isAr ? 'فصل الارتباط' : 'Dissocier'}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div
      className={`rounded-2xl bg-gradient-to-br from-emerald-950/90 via-teal-950/90 to-slate-900 text-white border border-emerald-700/60 shadow-lg overflow-hidden ${
        compact ? 'p-4 space-y-3' : 'p-4 sm:p-5 space-y-3.5'
      }`}
    >
      {renderConfirmationDialog()}

      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="text-xs sm:text-sm font-extrabold text-white flex items-center gap-2">
            <FileSpreadsheet className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>
              {isAr ? 'الربط التلقائي مع Google Sheets' : 'Synchronisation Google Sheets'}
            </span>
          </div>
          <p className="text-[11px] text-emerald-100/80 leading-relaxed">
            {isAr
              ? 'حفظ تلقائي ومستمر لجميع المصاريف والأظرفة والتحويلات والأهداف في جدول Google Sheet خاص بك مع إمكانية الاستعادة الكاملة حتى لا تفقد بياناتك.'
              : 'Sauvegarde continue et restauration complète de vos mois, enveloppes, dépenses et objectifs dans votre propre Google Sheet.'}
          </p>
        </div>
        <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-400/30 text-emerald-300 flex items-center justify-center shrink-0">
          <ShieldCheck className="w-5 h-5" />
        </div>
      </div>

      {/* Feedback Banner */}
      {statusBanner && (
        <div
          role="alert"
          className={`p-3 rounded-xl text-[11px] font-bold space-y-2 border ${
            statusBanner.type === 'success'
              ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-100'
              : 'bg-rose-500/20 border-rose-400/50 text-rose-100'
          }`}
        >
          <div className="flex items-start gap-2">
            {statusBanner.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" />
            )}
            <span className="flex-1 leading-relaxed">{statusBanner.text}</span>
            <button
              type="button"
              onClick={() => setStatusBanner(null)}
              className="text-white/60 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          {statusBanner.actionKind === 'regrant_scope' && (
            <button
              type="button"
              disabled={isLoggingIn}
              onClick={() => void handleLogin()}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white text-neutral-900 hover:bg-neutral-100 text-[11px] font-extrabold shadow-xs cursor-pointer"
            >
              <GoogleLogoIcon />
              <span>
                {isAr ? 'منح إذن Google Sheets الآن' : 'Autoriser Google Sheets maintenant'}
              </span>
            </button>
          )}
          {statusBanner.actionKind === 'enable_api' && statusBanner.activationUrl && (
            <a
              href={statusBanner.activationUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white text-neutral-900 hover:bg-neutral-100 text-[11px] font-extrabold shadow-xs"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>
                {isAr ? 'تفعيل Google Sheets API في Google Cloud' : 'Activer Google Sheets API'}
              </span>
            </a>
          )}
        </div>
      )}

      {/* Auth Section: User logged in with active token vs needs sign-in */}
      {user && hasToken ? (
        <div className="p-3 rounded-xl bg-white/10 border border-white/15 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-full bg-emerald-500 text-white font-extrabold text-xs flex items-center justify-center shrink-0">
              {(user.displayName || user.email || 'G').charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-white truncate">
                {user.displayName || (isAr ? 'حساب Google متصل' : 'Compte Google connecté')}
              </div>
              {user.email && (
                <div className="text-[11px] text-emerald-200/80 font-mono truncate">{user.email}</div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              disabled={isLoggingIn || isBusy}
              onClick={() => void handleSwitchAccount()}
              className="px-2.5 py-1.5 rounded-lg bg-emerald-500/25 hover:bg-emerald-500/40 border border-emerald-400/30 disabled:opacity-60 text-emerald-100 text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
            >
              <ArrowLeftRight className="w-3.5 h-3.5" />
              <span>
                {isLoggingIn
                  ? isAr
                    ? 'جاري التبديل...'
                    : 'Changement...'
                  : isAr
                  ? 'تغيير الحساب'
                  : 'Changer de compte'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => void handleLogout()}
              className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>{isAr ? 'خروج' : 'Déconnexion'}</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="p-3.5 rounded-xl bg-white/10 border border-white/15 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="text-xs font-bold text-white">
              {config
                ? isAr
                  ? 'جدولك مربوط — جدد الجلسة أو غيّر حساب Gmail'
                  : 'Sheet lié — reconnectez ou changez de compte Gmail'
                : isAr
                ? 'سجل الدخول بحساب Google للربط مع Google Sheets'
                : 'Connectez-vous avec Google pour lier Google Sheets'}
            </div>
            {config?.linkedAccountEmail && (
              <div className="text-[11px] text-emerald-200 font-mono flex items-center gap-1">
                <Mail className="w-3 h-3 shrink-0" />
                <span>
                  {isAr
                    ? `الحساب المرتبط حالياً: ${config.linkedAccountEmail}`
                    : `Compte lié : ${config.linkedAccountEmail}`}
                </span>
              </div>
            )}
            <div className="text-[11px] text-emerald-100/75">
              {isAr
                ? 'يتم حفظ رمز الوصول في الذاكرة فقط بأمان تام أثناء الجلسة.'
                : 'Le jeton d’accès reste uniquement en mémoire pour votre sécurité.'}
            </div>
          </div>

          <button
            type="button"
            disabled={isLoggingIn}
            onClick={() => void handleLogin()}
            className="inline-flex items-center justify-center gap-2.5 px-4 py-2.5 rounded-xl bg-white hover:bg-neutral-100 text-neutral-800 border border-neutral-300 shadow-sm text-xs font-bold transition-colors disabled:opacity-60 shrink-0 cursor-pointer"
          >
            <GoogleLogoIcon />
            <span>
              {isLoggingIn
                ? isAr
                  ? 'جاري الاتصال...'
                  : 'Connexion...'
                : 'Sign in with Google'}
            </span>
          </button>
        </div>
      )}

      {/* Linked Spreadsheet Card */}
      {config && (
        <div className="p-3.5 rounded-xl bg-black/25 border border-emerald-500/35 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 space-y-0.5">
              <div className="text-xs font-extrabold text-emerald-200 flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span className="truncate">{config.spreadsheetTitle}</span>
              </div>
              <div className="text-[10px] font-mono text-emerald-100/65 truncate">
                ID: {config.spreadsheetId}
              </div>
              {config.linkedAccountEmail && (
                <div className="text-[11px] text-emerald-200/90 flex flex-wrap items-center gap-1.5 pt-0.5">
                  <Mail className="w-3 h-3 text-emerald-400 shrink-0" />
                  <span className="font-mono truncate">{config.linkedAccountEmail}</span>
                  <button
                    type="button"
                    disabled={isLoggingIn || isBusy}
                    onClick={() => void handleSwitchAccount()}
                    className="px-2 py-0.5 rounded-md bg-white/10 hover:bg-white/20 text-[10px] font-bold text-emerald-100 cursor-pointer transition-colors"
                  >
                    {isAr ? 'تغيير الحساب' : 'Changer'}
                  </button>
                </div>
              )}
              {config.lastSyncAt && (
                <div className="text-[11px] text-emerald-100/85 flex items-center gap-1 pt-0.5">
                  <Clock className="w-3 h-3 text-emerald-400 shrink-0" />
                  <span>
                    {isAr
                      ? `آخر حفظ: ${formatDateTimeLatin(config.lastSyncAt, 'ar')}`
                      : `Dernière synchro : ${formatDateTimeLatin(config.lastSyncAt, 'fr')}`}
                  </span>
                </div>
              )}
              {config.lastSyncSummary && (
                <div className="text-[10px] font-mono text-emerald-300/90">
                  {config.lastSyncSummary}
                  {typeof config.syncCount === 'number' && config.syncCount > 0
                    ? isAr
                      ? ` · ${config.syncCount} مزامنة`
                      : ` · ${config.syncCount} synchro(s)`
                    : ''}
                </div>
              )}
              {config.hasPendingLocalChanges && (
                <div className="inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded-md bg-amber-500/20 border border-amber-400/40 text-amber-200 text-[10px] font-bold">
                  <RefreshCw className="w-3 h-3 shrink-0" />
                  <span>
                    {isAr
                      ? 'تعديلات جديدة بانتظار المزامنة التلقائية'
                      : 'Modifications locales en attente de synchro'}
                  </span>
                </div>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <a
                href={config.spreadsheetUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-2.5 py-1.5 rounded-lg bg-emerald-500/25 hover:bg-emerald-500/40 text-emerald-100 text-[11px] font-bold flex items-center gap-1 transition-colors"
              >
                <ExternalLink className="w-3 h-3" />
                <span>{isAr ? 'فتح الجدول' : 'Ouvrir'}</span>
              </a>
              <button
                type="button"
                onClick={() => setPendingConfirm({ kind: 'unlink_sheet' })}
                title={isAr ? 'فصل الارتباط' : 'Dissocier'}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-rose-500/30 text-white/75 hover:text-rose-200 transition-colors cursor-pointer"
              >
                <Unlink className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {hasToken &&
            user?.email &&
            config.linkedAccountEmail &&
            user.email.toLowerCase() !== config.linkedAccountEmail.toLowerCase() && (
              <div className="p-2.5 rounded-xl bg-amber-500/15 border border-amber-400/40 text-[11px] text-amber-100 space-y-2">
                <div className="flex items-start gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-300 shrink-0 mt-0.5" />
                  <span>
                    {isAr
                      ? `الحساب المتصل الآن (${user.email}) يختلف عن الحساب المرتبط بالجدول (${config.linkedAccountEmail}).`
                      : `Le compte connecté (${user.email}) diffère du compte lié au Sheet (${config.linkedAccountEmail}).`}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void executeSwitchCreateNewSheet(user.email!)}
                    className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[10px] cursor-pointer"
                  >
                    {isAr ? 'إنشاء جدول للحساب الجديد' : 'Créer un Sheet pour ce compte'}
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void executeSwitchKeepExistingSheet(config, user.email!)}
                    className="px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-white font-bold text-[10px] cursor-pointer"
                  >
                    {isAr ? 'ربط الجدول الحالي بهذا الحساب' : 'Associer ce Sheet à ce compte'}
                  </button>
                </div>
              </div>
            )}

          {cloudNewerInfo && hasToken && (
            <div className="p-2.5 rounded-xl bg-sky-500/20 border border-sky-400/45 text-[11px] text-sky-100 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-start gap-1.5 min-w-0">
                <CloudDownload className="w-3.5 h-3.5 text-sky-300 shrink-0 mt-0.5" />
                <span className="leading-snug">
                  {isAr
                    ? `توجد نسخة أحدث محفوظة في Google Sheet (${formatDateTimeLatin(cloudNewerInfo.exportedAt, 'ar')}).`
                    : `Une version plus récente existe dans Google Sheet (${formatDateTimeLatin(cloudNewerInfo.exportedAt, 'fr')}).`}
                </span>
              </div>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void handlePrepareRestore(config.spreadsheetId)}
                className="px-2.5 py-1 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-extrabold text-[10px] shrink-0 cursor-pointer"
              >
                {isAr ? 'مراجعة واستعادة' : 'Vérifier et restaurer'}
              </button>
            </div>
          )}

          {/* Auto-Sync Toggle */}
          <div className="pt-2.5 border-t border-white/10 flex items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="text-xs font-bold text-white flex items-center gap-1.5">
                <Zap className="w-3.5 h-3.5 text-amber-300" />
                <span>
                  {isAr ? 'حفظ تلقائي مستمر عند كل تعديل' : 'Sauvegarde auto continue à chaque modification'}
                </span>
              </div>
              <div className="text-[10px] text-emerald-100/75">
                {config.autoSyncEnabled
                  ? hasToken
                    ? isAr
                      ? 'نشط — يتم تحديث الجدول تلقائياً بعد كل مصروف أو تغيير'
                      : 'Actif — mise à jour auto après chaque modification'
                    : isAr
                    ? 'مفعّل (سجل الدخول بحساب Google لاستئناف الرفع التلقائي)'
                    : 'Activé (reconnectez Google pour reprendre la synchro auto)'
                  : isAr
                  ? 'متوقف — يمكنك الحفظ والاستعادة يدوياً في أي وقت'
                  : 'En pause — sauvegarde et restauration manuelles disponibles'}
              </div>
            </div>

            <button
              type="button"
              onClick={handleToggleAutoSync}
              aria-label={isAr ? 'تبديل الحفظ التلقائي في Google Sheets' : 'Activer/désactiver synchro auto'}
              className={`w-11 h-6 flex items-center rounded-full p-0.5 transition-colors duration-200 shrink-0 cursor-pointer ${
                config.autoSyncEnabled ? 'bg-emerald-500' : 'bg-white/25'
              }`}
            >
              <div
                className={`bg-white w-5 h-5 rounded-full shadow-sm transform transition-transform duration-200 ${
                  config.autoSyncEnabled ? 'translate-x-5 rtl:-translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          {/* Manual Save & Restore Action Buttons */}
          {hasToken && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void handlePrepareSaveToLinkedOrInput(config.spreadsheetId, false)}
                className="py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isBusy ? 'animate-spin' : ''}`} />
                <span>{isAr ? 'حفظ وتحديث في Google Sheet الآن' : 'Sauvegarder maintenant'}</span>
              </button>

              <button
                type="button"
                disabled={isBusy}
                onClick={() => void handlePrepareRestore(config.spreadsheetId)}
                className="py-2.5 px-3 rounded-xl bg-sky-600/90 hover:bg-sky-500 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <CloudDownload className="w-3.5 h-3.5" />
                <span>{isAr ? 'استعادة من Google Sheet' : 'Restaurer depuis Sheet'}</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Create New OR Link Existing Spreadsheet Controls (always accessible when signed in) */}
      {hasToken && (
        <div className="space-y-2.5">
          <button
            type="button"
            disabled={isBusy}
            onClick={() => void handleCreateNewSheet()}
            className="w-full py-2.5 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-extrabold text-xs flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>
              {config
                ? isAr
                  ? 'إنشاء جدول Google Sheet جديد وحفظ نسخة جديدة'
                  : 'Créer un nouveau Google Sheet'
                : isAr
                ? 'إنشاء جدول Google Sheet جديد وحفظ البيانات تلقائياً'
                : 'Créer un nouveau Google Sheet et sauvegarder'}
            </span>
          </button>

          <div className="p-3 rounded-xl bg-black/20 border border-white/10 space-y-2">
            <div className="text-[11px] font-bold text-emerald-100">
              {isAr
                ? 'أو ربط جدول Google Sheet موجود مسبقاً (رابط أو ID):'
                : 'Ou lier un Google Sheet existant (lien ou ID) :'}
            </div>
            <input
              type="text"
              value={sheetInput}
              onChange={(e) => setSheetInput(e.target.value)}
              placeholder="https://docs.google.com/spreadsheets/d/..."
              className="w-full px-3 py-2 rounded-xl bg-black/30 border border-white/15 text-xs font-mono text-white placeholder:text-white/40 focus:outline-none focus:border-emerald-400"
            />
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={isBusy || !sheetInput.trim()}
                onClick={() => void handlePrepareRestore(sheetInput)}
                className="py-2 px-3 rounded-xl bg-white/10 hover:bg-white/20 disabled:opacity-45 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <CloudDownload className="w-3.5 h-3.5" />
                <span>{isAr ? 'استعادة' : 'Restaurer'}</span>
              </button>

              <button
                type="button"
                disabled={isBusy || !sheetInput.trim()}
                onClick={() => void handlePrepareSaveToLinkedOrInput(sheetInput, true)}
                className="py-2 px-3 rounded-xl bg-emerald-700 hover:bg-emerald-600 disabled:opacity-45 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <Link2 className="w-3.5 h-3.5" />
                <span>{isAr ? 'ربط وحفظ' : 'Lier & Sauvegarder'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
