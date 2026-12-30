import React, { useRef, useState, useEffect } from 'react';
import {
  X,
  Download,
  Upload,
  Printer,
  RotateCcw,
  AlertTriangle,
  RefreshCw,
  DownloadCloud,
  Clock,
  Settings,
  FileSpreadsheet,
} from 'lucide-react';
import { Language, TRANSLATIONS } from '../i18n/translations';
import { AutoBackupSettings } from '../types/budget';
import { CompleteAppBackupPayload } from '../utils/backupSnapshot';
import { GoogleSheetsSyncCard } from './GoogleSheetsSyncCard';
import { GitHubSyncCard } from './GitHubSyncCard';

interface ExportImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onExportJSON: () => void;
  onImportJSON: (jsonStr: string) => boolean;
  onResetToDefault: () => void;
  onPrintReport: () => void;
  onOpenSyncModal?: () => void;
  onOpenSettings?: () => void;
  onExportCSV?: () => void;
  autoBackupSettings?: AutoBackupSettings;
  buildBackupSnapshot?: () => CompleteAppBackupPayload;
  onRestoreGoogleSheetBackup?: (payload: Record<string, unknown>, mode: 'replace' | 'merge') => void;
  lang: Language;
}

export const ExportImportModal: React.FC<ExportImportModalProps> = ({
  isOpen,
  onClose,
  onExportJSON,
  onImportJSON,
  onResetToDefault,
  onPrintReport,
  onOpenSyncModal,
  onOpenSettings,
  onExportCSV,
  autoBackupSettings,
  buildBackupSnapshot,
  onRestoreGoogleSheetBackup,
  lang,
}) => {
  const t = TRANSLATIONS[lang];
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [importError, setImportError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setImportError(null);
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImportError(null);

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      if (content) {
        const success = onImportJSON(content);
        if (success) {
          setImportError(null);
          onClose();
        } else {
          setImportError(
            lang === 'ar'
              ? 'ملف النسخة الاحتياطية غير صالح أو بصيغة غير مدعومة (.json).'
              : 'Fichier de sauvegarde invalide ou format JSON non pris en charge.'
          );
        }
      }
    };
    reader.onerror = () => {
      setImportError(
        lang === 'ar'
          ? 'تعذر قراءة الملف المختار. حاول مرة أخرى.'
          : 'Impossible de lire le fichier sélectionné.'
      );
    };
    reader.readAsText(file);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200 dark:border-neutral-800 w-full max-w-md shadow-xl overflow-hidden max-h-[92vh] flex flex-col">
        <div className="p-4 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 flex items-center justify-center">
              <Download className="w-4 h-4" />
            </div>
            <h3 className="font-bold text-base text-neutral-900 dark:text-white">
              {t.backupManagementHeader}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.close}
            className="w-9 h-9 flex items-center justify-center text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 rounded-lg hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto flex-1">

          {/* Quick Jump to Sync Center */}
          {onOpenSyncModal && (
            <div className="p-3.5 bg-gradient-to-r from-emerald-50 to-teal-50 dark:from-emerald-950/40 dark:to-teal-950/30 rounded-xl border border-emerald-200 dark:border-emerald-800 flex items-center justify-between gap-3">
              <div>
                <div className="font-bold text-xs text-emerald-900 dark:text-emerald-200 flex items-center gap-1.5">
                  <RefreshCw className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>{t.syncCenter}</span>
                </div>
                <div className="text-[11px] text-emerald-700 dark:text-emerald-400 mt-0.5">
                  {lang === 'ar' ? 'مزامنة مباشرة بين الحاسوب والهاتف عبر QR أو كود' : 'Synchroniser directement par QR Code ou texte'}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenSyncModal();
                }}
                className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition-colors shrink-0"
              >
                {lang === 'ar' ? 'فتح المزامنة' : 'Ouvrir'}
              </button>
            </div>
          )}

          {/* Google Sheets Cloud Backup & Restore */}
          {buildBackupSnapshot && onRestoreGoogleSheetBackup && (
            <GoogleSheetsSyncCard
              lang={lang}
              buildBackupSnapshot={buildBackupSnapshot}
              onRestoreBackup={onRestoreGoogleSheetBackup}
              compact
            />
          )}

          {/* GitHub Private Repository Cloud Backup & Restore */}
          {buildBackupSnapshot && onRestoreGoogleSheetBackup && (
            <GitHubSyncCard
              lang={lang}
              buildBackupSnapshot={buildBackupSnapshot}
              onRestoreBackup={onRestoreGoogleSheetBackup}
              compact
            />
          )}

          {/* User Request: Scheduled Auto-Backup & Export Card */}
          <div className="p-3.5 bg-gradient-to-r from-emerald-500/10 via-teal-500/10 to-emerald-500/15 rounded-xl border border-emerald-300 dark:border-emerald-800 flex items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="font-bold text-xs text-neutral-900 dark:text-white flex items-center gap-1.5">
                <DownloadCloud className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>{lang === 'ar' ? 'النسخ الاحتياطي التلقائي الدوري (.JSON)' : 'Export Auto Périodique JSON'}</span>
              </div>
              <div className="text-[11px] text-neutral-600 dark:text-neutral-300 flex items-center gap-1">
                <Clock className="w-3 h-3 text-emerald-500" />
                <span>
                  {autoBackupSettings?.enabled
                    ? (lang === 'ar'
                        ? `مفعّل يومياً الساعة ${autoBackupSettings.scheduledTime || '23:00'} تلقائياً`
                        : `Actif chaque jour à ${autoBackupSettings.scheduledTime || '23:00'}`)
                    : (lang === 'ar' ? 'التصدير التلقائي متوقف حالياً' : 'Export auto inactif')}
                </span>
              </div>
            </div>
            {onOpenSettings && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenSettings();
                }}
                className="px-2.5 py-1.5 bg-white dark:bg-neutral-800 hover:bg-emerald-50 dark:hover:bg-neutral-700 text-emerald-800 dark:text-emerald-200 border border-emerald-300 dark:border-emerald-700 rounded-lg text-xs font-bold transition-colors flex items-center gap-1 shrink-0"
              >
                <Settings className="w-3.5 h-3.5 text-emerald-600" />
                <span>{lang === 'ar' ? 'ضبط التوقيت' : 'Régler'}</span>
              </button>
            )}
          </div>

          {/* Export JSON */}
          <div className="p-3.5 bg-neutral-50 dark:bg-neutral-800/50 rounded-xl border border-neutral-200 dark:border-neutral-700/60 flex items-center justify-between gap-3">
            <div>
              <div className="font-semibold text-xs text-neutral-900 dark:text-white">
                {t.exportBackup}
              </div>
              <div className="text-[11px] text-neutral-500 mt-0.5">
                {lang === 'ar'
                  ? 'يحفظ جميع معلومات وعمليات التطبيق: الشهور، الأظرفة، المصاريف، التحويلات، السحوبات البنكية، التسويات، الأهداف، القروض، المهام، سلة التقدية والإعدادات.'
                  : 'Sauvegarde complète à jour : mois, enveloppes, dépenses, virements, retraits bancaires, régularisations, objectifs, prêts, tâches, panier et réglages.'}
              </div>
            </div>
            <button
              type="button"
              onClick={onExportJSON}
              className="min-h-[38px] px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{t.download}</span>
            </button>
          </div>

          {/* Export CSV (Excel) */}
          {onExportCSV && (
            <div className="p-3.5 bg-teal-50/70 dark:bg-teal-950/20 rounded-xl border border-teal-200 dark:border-teal-800/60 flex items-center justify-between gap-3">
              <div>
                <div className="font-semibold text-xs text-teal-900 dark:text-teal-200">
                  {lang === 'ar' ? 'تصدير مصاريف الشهر Excel (.csv)' : 'Exporter le mois en Excel (.csv)'}
                </div>
                <div className="text-[11px] text-teal-700 dark:text-teal-400 mt-0.5">
                  {lang === 'ar'
                    ? 'جدول جاهز لـ Excel متوافق مع اللغة العربية والفرنسية'
                    : 'Tableau compatible Excel UTF-8 avec détails et comptes'}
                </div>
              </div>
              <button
                type="button"
                onClick={onExportCSV}
                className="min-h-[38px] px-3 py-1.5 bg-teal-700 hover:bg-teal-800 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors shrink-0 cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>CSV</span>
              </button>
            </div>
          )}

          {/* Import JSON */}
          <div className="p-3.5 bg-neutral-50 dark:bg-neutral-800/50 rounded-xl border border-neutral-200 dark:border-neutral-700/60 space-y-2">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="font-semibold text-xs text-neutral-900 dark:text-white">
                  {t.importBackup}
                </div>
                <div className="text-[11px] text-neutral-500 mt-0.5">
                  {t.importSubtitle}
                </div>
              </div>
              <input
                type="file"
                ref={fileInputRef}
                accept=".json,application/json"
                onChange={handleFileUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="min-h-[38px] px-3 py-1.5 bg-neutral-200 dark:bg-neutral-700 hover:bg-neutral-300 dark:hover:bg-neutral-600 text-neutral-800 dark:text-neutral-200 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors shrink-0 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{t.importBtn}</span>
              </button>
            </div>
            {importError && (
              <p className="text-[11px] font-bold text-rose-600 dark:text-rose-400" role="alert">
                {importError}
              </p>
            )}
          </div>

          {/* Print report */}
          <div className="p-3.5 bg-neutral-50 dark:bg-neutral-800/50 rounded-xl border border-neutral-200 dark:border-neutral-700/60 flex items-center justify-between gap-3">
            <div>
              <div className="font-semibold text-xs text-neutral-900 dark:text-white">
                {t.printReport}
              </div>
              <div className="text-[11px] text-neutral-500 mt-0.5">
                {t.printSubtitle}
              </div>
            </div>
            <button
              type="button"
              onClick={onPrintReport}
              className="min-h-[38px] px-3 py-1.5 bg-neutral-200 dark:bg-neutral-700 hover:bg-neutral-300 text-neutral-800 dark:text-neutral-200 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors shrink-0 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{t.printBtn}</span>
            </button>
          </div>

          {/* Reset to Default */}
          <ResetToDefaultCard
            lang={lang}
            t={t}
            onResetToDefault={() => {
              onResetToDefault();
              onClose();
            }}
          />
        </div>

        <div className="p-4 bg-neutral-50 dark:bg-neutral-800/40 border-t border-neutral-100 dark:border-neutral-800 flex justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[38px] px-4 py-1.5 text-xs font-medium text-neutral-600 dark:text-neutral-400 hover:bg-neutral-200 dark:hover:bg-neutral-700 rounded-lg transition-colors cursor-pointer"
          >
            {t.close}
          </button>
        </div>
      </div>
    </div>
  );
};

const ResetToDefaultCard: React.FC<{
  lang: Language;
  t: (typeof TRANSLATIONS)['ar'];
  onResetToDefault: () => void;
}> = ({ lang, t, onResetToDefault }) => {
  const [confirming, setConfirming] = useState(false);

  return (
    <div className="p-3.5 bg-rose-50/60 dark:bg-rose-950/20 rounded-xl border border-rose-200 dark:border-rose-900/40 space-y-2.5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <div className="font-semibold text-xs text-rose-800 dark:text-rose-300 flex items-center gap-1">
            <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
            <span>{t.restoreDefaultOctober}</span>
          </div>
          <div className="text-[11px] text-rose-600 dark:text-rose-400 mt-0.5">
            {t.restoreSubtitle}
          </div>
        </div>
        {!confirming && (
          <button
            type="button"
            onClick={() => setConfirming(true)}
            className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{t.restoreBtn}</span>
          </button>
        )}
      </div>

      {confirming && (
        <div className="p-2.5 bg-white dark:bg-neutral-900 rounded-lg border border-rose-300 dark:border-rose-800 flex items-center justify-between gap-2 text-xs">
          <span className="font-bold text-rose-800 dark:text-rose-200 text-[11px]">
            {lang === 'ar'
              ? 'تأكيد استعادة بيانات أكتوبر 2026 الأولية؟'
              : 'Confirmer la réinitialisation ?'}
          </span>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setConfirming(false)}
              className="px-2.5 py-1 rounded-md bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 font-semibold"
            >
              {lang === 'ar' ? 'إلغاء' : 'Annuler'}
            </button>
            <button
              type="button"
              onClick={onResetToDefault}
              className="px-2.5 py-1 rounded-md bg-rose-600 hover:bg-rose-700 text-white font-bold"
            >
              {lang === 'ar' ? 'تأكيد' : 'Oui'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
