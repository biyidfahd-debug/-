import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  RefreshCw,
  QrCode,
  FileText,
  Copy,
  Check,
  Upload,
  Download,
  Camera,
  Smartphone,
  Monitor,
  AlertCircle,
  CheckCircle2,
  FileSpreadsheet,
} from 'lucide-react';
import QRCode from 'qrcode';
import jsQR from 'jsqr';
import { MonthBudget, PostponedItem, DailyExpense } from '../types/budget';
import { formatToDateStr } from '../utils/budgetUtils';
import { Language, TRANSLATIONS } from '../i18n/translations';
import { CompleteAppBackupPayload } from '../utils/backupSnapshot';
import { GoogleSheetsSyncCard } from './GoogleSheetsSyncCard';
import { GitHubMarkIcon, GitHubSyncCard } from './GitHubSyncCard';

interface SyncModalProps {
  isOpen: boolean;
  onClose: () => void;
  months: Record<string, MonthBudget>;
  postponedItems: PostponedItem[];
  activeMonthId: string;
  onSyncFullData: (months: Record<string, MonthBudget>, postponed: PostponedItem[]) => void;
  onMergeLiteExpenses: (monthId: string, newExpenses: DailyExpense[], fallbackMonth?: MonthBudget) => { addedCount: number };
  onMergeFullBackup?: (data: Record<string, unknown>) => {
    addedMonths: number;
    addedExpenses: number;
    addedOperations: number;
    addedItems: number;
  };
  onExportFullBackup?: () => void;
  onImportFullBackup?: (jsonStr: string) => boolean;
  buildBackupSnapshot?: () => CompleteAppBackupPayload;
  onRestoreGoogleSheetBackup?: (payload: Record<string, unknown>, mode: 'replace' | 'merge') => void;
  onGoogleSheetsSyncCompleted?: (message: string) => void;
  initialTab?: SyncTab;
  lang: Language;
}

export type SyncTab = 'sheets' | 'github' | 'file' | 'qr' | 'code';

export const SyncModal: React.FC<SyncModalProps> = ({
  isOpen,
  onClose,
  months,
  postponedItems,
  activeMonthId,
  onSyncFullData,
  onMergeLiteExpenses,
  onMergeFullBackup,
  onExportFullBackup,
  onImportFullBackup,
  buildBackupSnapshot,
  onRestoreGoogleSheetBackup,
  onGoogleSheetsSyncCompleted,
  initialTab,
  lang,
}) => {
  const t = TRANSLATIONS[lang];
  const hasSheetsSupport = Boolean(buildBackupSnapshot && onRestoreGoogleSheetBackup);

  const [activeTab, setActiveTab] = useState<SyncTab>(
    initialTab || (hasSheetsSupport ? 'sheets' : 'file')
  );

  useEffect(() => {
    if (isOpen && initialTab) {
      setActiveTab(initialTab);
    }
  }, [isOpen, initialTab]);
  const [mergeMode, setMergeMode] = useState<'merge' | 'replace'>('merge');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [qrError, setQrError] = useState<string>('');
  const [isScanning, setIsScanning] = useState<boolean>(false);
  const [scanError, setScanError] = useState<string>('');
  const [pastedCode, setPastedCode] = useState<string>('');
  const [feedbackMessage, setFeedbackMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [copiedCode, setCopiedCode] = useState<boolean>(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const qrImageInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafIdRef = useRef<number | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
    };
  }, []);

  // Device type detection
  const isMobile = typeof window !== 'undefined' && (window.innerWidth < 768 || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent));

  // Current active budget
  const currentBudget = months[activeMonthId];

  // Generate QR code for current budget / expenses
  useEffect(() => {
    if (!isOpen || activeTab !== 'qr') return;
    let cancelled = false;
    setQrError('');
    try {
      const compactPayload = {
        type: 'mizaniti_sync',
        v: 1,
        month: activeMonthId,
        salary: currentBudget?.salary || 0,
        expenses: currentBudget?.expenses || [],
      };
      const serialized = JSON.stringify(compactPayload);
      QRCode.toDataURL(serialized, {
        width: 320,
        margin: 1.5,
        color: {
          dark: '#064e3b',
          light: '#ffffff',
        },
      })
        .then((url) => {
          if (!cancelled) {
            setQrDataUrl(url);
            setQrError('');
          }
        })
        .catch((err) => {
          console.error('Failed to generate QR code', err);
          if (!cancelled) {
            setQrDataUrl('');
            setQrError(
              lang === 'ar'
                ? 'حجم مصاريف هذا الشهر كبير جداً على رمز QR. استخدم المزامنة عبر الملف أو الكود النصي.'
                : 'Données trop volumineuses pour un QR code. Utilisez la synchronisation par fichier ou code texte.'
            );
          }
        });
    } catch (e) {
      console.error('Failed to serialize QR payload', e);
      if (!cancelled) {
        setQrDataUrl('');
        setQrError(
          lang === 'ar'
            ? 'تعذر توليد رمز QR. يرجى استخدام المزامنة بالملف أو الكود.'
            : 'Impossible de générer le QR code.'
        );
      }
    }
    return () => {
      cancelled = true;
    };
  }, [isOpen, activeTab, activeMonthId, currentBudget, lang]);

  // Stop camera on unmount or tab change
  const stopCamera = () => {
    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setIsScanning(false);
  };

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, []);

  if (!isOpen) return null;

  // Process and apply incoming sync payload
  const handleApplyPayload = (data: any): boolean => {
    try {
      // Case 1: Lite sync export payload
      if (data.type === 'lite_sync' || (data.expenses && Array.isArray(data.expenses) && !data.months)) {
        const targetMonth = data.monthId || data.activeMonthId || data.month || activeMonthId;
        const expensesToProcess = (data.expenses || data.todayExpenses || []) as DailyExpense[];

        if (mergeMode === 'merge') {
          const res = onMergeLiteExpenses(targetMonth, expensesToProcess);
          setFeedbackMessage({
            type: 'success',
            text: lang === 'ar'
              ? `تمت مزامنة ودمج ${res.addedCount} مصروف جديد بنجاح في ميزانية ${targetMonth}!`
              : `${res.addedCount} nouvelle(s) dépense(s) fusionnée(s) avec succès dans ${targetMonth} !`,
          });
        } else {
          // Replace mode
          if (!months[targetMonth]) {
            setFeedbackMessage({
              type: 'error',
              text:
                lang === 'ar'
                  ? `الشهر المستهدف (${targetMonth}) غير موجود محلياً. استخدم وضع "الدمج الذكي" لإنشائه تلقائياً.`
                  : `Le mois cible (${targetMonth}) n’existe pas localement. Utilisez la fusion intelligente.`,
            });
            return false;
          }
          const updatedMonth: MonthBudget = {
            ...months[targetMonth],
            expenses: expensesToProcess,
          };
          onSyncFullData({ ...months, [targetMonth]: updatedMonth }, postponedItems);
          setFeedbackMessage({
            type: 'success',
            text: lang === 'ar'
              ? `تم استبدال وتحديث مصاريف شهر ${targetMonth} بالكامل (${expensesToProcess.length} مصروف)!`
              : `Dépenses de ${targetMonth} entièrement remplacées (${expensesToProcess.length} dépenses) !`,
          });
        }
        return true;
      }

      // Case 2: Full App backup payload
      if (data.months && typeof data.months === 'object' && !Array.isArray(data.months)) {
        if (mergeMode === 'merge') {
          if (onMergeFullBackup) {
            const mergeRes = onMergeFullBackup(data as Record<string, unknown>);
            setFeedbackMessage({
              type: 'success',
              text:
                lang === 'ar'
                  ? `تمت المزامنة الذكية الشاملة: +${mergeRes.addedExpenses} مصاريف · +${mergeRes.addedOperations} عمليات مالية · +${mergeRes.addedItems} عناصر ومهام دون المساس ببياناتك!`
                  : `Fusion intelligente complète : +${mergeRes.addedExpenses} dépenses · +${mergeRes.addedOperations} opérations · +${mergeRes.addedItems} éléments !`,
            });
          } else {
            let totalAdded = 0;
            Object.keys(data.months).forEach((mId) => {
              const incomingMonth = data.months[mId];
              const incomingExpenses = incomingMonth?.expenses || [];
              const r = onMergeLiteExpenses(mId, incomingExpenses, incomingMonth);
              totalAdded += r.addedCount;
            });
            setFeedbackMessage({
              type: 'success',
              text:
                lang === 'ar'
                  ? `تمت المزامنة الذكية: أضيفت ${totalAdded} مصاريف جديدة دون المساس بالبيانات القديمة!`
                  : `Synchronisation intelligente réussie : ${totalAdded} dépenses ajoutées !`,
            });
          }
        } else {
          if (onImportFullBackup) {
            onImportFullBackup(JSON.stringify(data));
          } else {
            onSyncFullData(data.months, data.postponedItems || postponedItems);
          }
          setFeedbackMessage({
            type: 'success',
            text:
              lang === 'ar'
                ? 'تمت المزامنة الكاملة واستعادة كافة الشهور والعمليات والأهداف والمهام وسلة التقدية والإعدادات بنجاح!'
                : 'Données et opérations complètes synchronisées et restaurées à 100% avec succès !',
          });
        }
        return true;
      }

      // Case 3: Compact QR Sync payload
      if (data.type === 'mizaniti_sync' && Array.isArray(data.expenses)) {
        const res = onMergeLiteExpenses(data.month, data.expenses);
        setFeedbackMessage({
          type: 'success',
          text: lang === 'ar'
            ? `تمت المزامنة عبر الكود بنجاح: تم دمج ${res.addedCount} مصروف في شهر ${data.month}!`
            : `Synchronisation réussie : ${res.addedCount} dépense(s) ajoutée(s) dans ${data.month} !`,
        });
        return true;
      }

      setFeedbackMessage({
        type: 'error',
        text: lang === 'ar' ? 'صيغة ملف المزامنة غير مدعومة.' : 'Format de synchronisation non pris en charge.',
      });
      return false;
    } catch (e) {
      console.error(e);
      setFeedbackMessage({
        type: 'error',
        text: lang === 'ar' ? 'حدث خطأ أثناء معالجة بيانات المزامنة.' : 'Erreur lors du traitement de la synchronisation.',
      });
      return false;
    }
  };

  // Export File (delegates to complete app backup snapshot when provided so goals, tasks & shopping basket are always included)
  const handleExportSyncFile = () => {
    if (onExportFullBackup) {
      onExportFullBackup();
      setFeedbackMessage({
        type: 'success',
        text:
          lang === 'ar'
            ? 'تم تصدير ملف النسخة الكاملة (.json) شاملاً الشهور وجميع العمليات والأهداف والمهام وسلة التقدية والإعدادات.'
            : 'Fichier complet (.json) exporté avec tous les mois, opérations, objectifs, tâches, panier et réglages.',
      });
      return;
    }
    const fullSyncData = {
      type: 'mizaniti_full_sync',
      version: 1,
      exportedAt: new Date().toISOString(),
      sourceDevice: isMobile ? 'Mobile Smartphone' : 'PC Computer',
      activeMonthId,
      months,
      postponedItems,
    };

    const blob = new Blob([JSON.stringify(fullSyncData, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mizaniti_sync_${activeMonthId}_${formatToDateStr(new Date())}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  // Import File Handler
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const content = event.target?.result as string;
        const parsed = JSON.parse(content);
        handleApplyPayload(parsed);
      } catch {
        setFeedbackMessage({
          type: 'error',
          text: lang === 'ar' ? 'الملف المحدد ليس ملف JSON صالح.' : 'Le fichier sélectionné n’est pas un JSON valide.',
        });
      }
    };
    reader.readAsText(file);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  // Start Camera QR Scanning
  const startCamera = async () => {
    setScanError('');
    setIsScanning(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.setAttribute('playsinline', 'true');
        videoRef.current.play().catch(() => {});
        rafIdRef.current = requestAnimationFrame(tickScanner);
      }
    } catch (err) {
      console.error('Camera permission denied or not available', err);
      setScanError(
        lang === 'ar'
          ? 'تعذر الوصول للكاميرا. يرجى تفعيل إذن الكاميرا أو رفع صورة رمز QR مباشرة.'
          : 'Accès caméra refusé. Autorisez la caméra ou téléversez une capture d’écran du QR.'
      );
      setIsScanning(false);
    }
  };

  // Frame tick for scanning
  const tickScanner = () => {
    if (!videoRef.current || !canvasRef.current || !streamRef.current) return;

    if (videoRef.current.readyState === videoRef.current.HAVE_ENOUGH_DATA) {
      const canvas = canvasRef.current;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (ctx) {
        canvas.height = videoRef.current.videoHeight;
        canvas.width = videoRef.current.videoWidth;
        ctx.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const code = jsQR(imageData.data, imageData.width, imageData.height, {
          inversionAttempts: 'dontInvert',
        });

        if (code && code.data) {
          try {
            const parsed = JSON.parse(code.data);
            stopCamera();
            handleApplyPayload(parsed);
            return;
          } catch (e) {
            console.error('Scanned QR data not JSON', e);
          }
        }
      }
    }
    rafIdRef.current = requestAnimationFrame(tickScanner);
  };

  // Scan QR from Image upload
  const handleQrImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(img, 0, 0);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const code = jsQR(imageData.data, imageData.width, imageData.height);
        if (code && code.data) {
          try {
            const parsed = JSON.parse(code.data);
            handleApplyPayload(parsed);
          } catch {
            setFeedbackMessage({
              type: 'error',
              text: lang === 'ar' ? 'رمز QR لا يحتوي على بيانات ميزانية صالحة.' : 'Le code QR ne contient pas de données valides.',
            });
          }
        } else {
          setFeedbackMessage({
            type: 'error',
            text: lang === 'ar' ? 'لم يتم العثور على رمز QR في الصورة.' : 'Aucun code QR détecté sur l’image.',
          });
        }
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      setFeedbackMessage({
        type: 'error',
        text: lang === 'ar' ? 'تعذر قراءة ملف الصورة المحدد.' : 'Impossible de lire le fichier image sélectionné.',
      });
    };
    img.src = objectUrl;
    if (qrImageInputRef.current) qrImageInputRef.current.value = '';
  };

  // Generate & Copy Text Code
  const handleGenerateAndCopyCode = () => {
    const compact = {
      type: 'mizaniti_sync',
      v: 1,
      month: activeMonthId,
      salary: currentBudget?.salary || 0,
      expenses: currentBudget?.expenses || [],
    };
    const b64 = btoa(unescape(encodeURIComponent(JSON.stringify(compact))));
    if (!navigator.clipboard?.writeText) {
      setFeedbackMessage({
        type: 'error',
        text: lang === 'ar' ? 'النسخ التلقائي غير مدعوم في هذا المتصفح.' : 'Presse-papiers non disponible.',
      });
      return;
    }
    navigator.clipboard
      .writeText(b64)
      .then(() => {
        setCopiedCode(true);
        if (copyTimerRef.current !== null) {
          window.clearTimeout(copyTimerRef.current);
        }
        copyTimerRef.current = window.setTimeout(() => {
          copyTimerRef.current = null;
          setCopiedCode(false);
        }, 2500);
      })
      .catch(() => {
        setFeedbackMessage({
          type: 'error',
          text:
            lang === 'ar'
              ? 'تعذر نسخ الكود تلقائياً. يرجى السماح بالوصول للحافظة.'
              : 'Impossible de copier dans le presse-papiers.',
        });
      });
  };

  // Apply pasted code
  const handleApplyPastedCode = () => {
    if (!pastedCode.trim()) return;
    try {
      const decoded = decodeURIComponent(escape(atob(pastedCode.trim())));
      const parsed = JSON.parse(decoded);
      handleApplyPayload(parsed);
      setPastedCode('');
    } catch {
      setFeedbackMessage({
        type: 'error',
        text: lang === 'ar' ? 'الكود الملصق غير صالح أو تالف.' : 'Code de synchronisation invalide ou corrompu.',
      });
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-white dark:bg-neutral-900 rounded-3xl border border-neutral-200 dark:border-neutral-800 w-full max-w-lg shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shadow-sm">
              <RefreshCw className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-extrabold text-sm sm:text-base text-neutral-900 dark:text-white flex items-center gap-2">
                <span>{t.syncCenter}</span>
              </h3>
              <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                {t.syncSubtitle}
              </p>
            </div>
          </div>
          <button
            onClick={() => {
              stopCamera();
              onClose();
            }}
            className="p-1.5 text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 rounded-xl hover:bg-neutral-100 dark:hover:bg-neutral-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Current Device Banner */}
        <div className="px-4 sm:px-5 py-2.5 bg-neutral-100/70 dark:bg-neutral-800/60 border-b border-neutral-200/60 dark:border-neutral-800 flex items-center justify-between text-xs">
          <div className="flex items-center gap-2 font-medium text-neutral-700 dark:text-neutral-300">
            {isMobile ? (
              <Smartphone className="w-4 h-4 text-emerald-600" />
            ) : (
              <Monitor className="w-4 h-4 text-blue-600" />
            )}
            <span>{isMobile ? t.deviceDetectedPhone : t.deviceDetectedPC}</span>
          </div>
          <span className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400 font-bold">
            {activeMonthId}
          </span>
        </div>

        {/* Feedback Alert if any */}
        {feedbackMessage && (
          <div
            className={`p-3.5 mx-4 sm:mx-5 mt-3 rounded-2xl text-xs font-semibold flex items-center gap-2.5 ${
              feedbackMessage.type === 'success'
                ? 'bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-200'
                : 'bg-rose-50 dark:bg-rose-950/60 border border-rose-300 dark:border-rose-700 text-rose-800 dark:text-rose-200'
            }`}
          >
            {feedbackMessage.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <div className="flex-1">{feedbackMessage.text}</div>
            <button
              onClick={() => setFeedbackMessage(null)}
              className="text-neutral-400 hover:text-neutral-600"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Tab Navigation */}
        <div className="flex overflow-x-auto border-b border-neutral-200 dark:border-neutral-800 px-4 sm:px-5 pt-2 gap-1.5 sm:gap-2 text-xs font-bold shrink-0">
          {hasSheetsSupport && (
            <button
              type="button"
              onClick={() => {
                stopCamera();
                setActiveTab('sheets');
              }}
              className={`pb-2.5 px-2.5 sm:px-3 border-b-2 flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'sheets'
                  ? 'border-emerald-600 text-emerald-600 dark:text-emerald-400'
                  : 'border-transparent text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200'
              }`}
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>Google Sheets</span>
            </button>
          )}

          {hasSheetsSupport && (
            <button
              type="button"
              onClick={() => {
                stopCamera();
                setActiveTab('github');
              }}
              className={`pb-2.5 px-2.5 sm:px-3 border-b-2 flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'github'
                  ? 'border-slate-900 dark:border-white text-slate-900 dark:text-white'
                  : 'border-transparent text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200'
              }`}
            >
              <GitHubMarkIcon className="w-4 h-4" />
              <span>GitHub</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              stopCamera();
              setActiveTab('file');
            }}
            className={`pb-2.5 px-2.5 sm:px-3 border-b-2 flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'file'
                ? 'border-emerald-600 text-emerald-600 dark:text-emerald-400'
                : 'border-transparent text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200'
            }`}
          >
            <FileText className="w-4 h-4" />
            <span>{t.fileSyncTab}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              stopCamera();
              setActiveTab('qr');
            }}
            className={`pb-2.5 px-2.5 sm:px-3 border-b-2 flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'qr'
                ? 'border-emerald-600 text-emerald-600 dark:text-emerald-400'
                : 'border-transparent text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200'
            }`}
          >
            <QrCode className="w-4 h-4" />
            <span>{t.qrSyncTab}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              stopCamera();
              setActiveTab('code');
            }}
            className={`pb-2.5 px-2.5 sm:px-3 border-b-2 flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'code'
                ? 'border-emerald-600 text-emerald-600 dark:text-emerald-400'
                : 'border-transparent text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200'
            }`}
          >
            <Copy className="w-4 h-4" />
            <span>{t.codeSyncTab}</span>
          </button>
        </div>

        {/* Content Body */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-4 text-xs">
          {/* TAB 0: GOOGLE SHEETS CONTINUOUS SYNC */}
          {activeTab === 'sheets' && buildBackupSnapshot && onRestoreGoogleSheetBackup && (
            <GoogleSheetsSyncCard
              lang={lang}
              buildBackupSnapshot={buildBackupSnapshot}
              onRestoreBackup={onRestoreGoogleSheetBackup}
              onSyncCompleted={onGoogleSheetsSyncCompleted}
              compact
            />
          )}

          {/* TAB 0B: GITHUB OAUTH & PRIVATE REPO SYNC */}
          {activeTab === 'github' && buildBackupSnapshot && onRestoreGoogleSheetBackup && (
            <GitHubSyncCard
              lang={lang}
              buildBackupSnapshot={buildBackupSnapshot}
              onRestoreBackup={onRestoreGoogleSheetBackup}
              onSyncCompleted={onGoogleSheetsSyncCompleted}
              compact
            />
          )}

          {/* Merge Mode Toggle Selector (for File / QR / Code tabs) */}
          {activeTab !== 'sheets' && activeTab !== 'github' && (
          <div className="p-3 bg-neutral-50 dark:bg-neutral-800/50 rounded-2xl border border-neutral-200/80 dark:border-neutral-700/80 space-y-2">
            <span className="block font-bold text-neutral-700 dark:text-neutral-300">
              {lang === 'ar' ? 'طريقة معالجة البيانات عند المزامنة:' : 'Méthode d’intégration :'}
            </span>
            <div className="grid grid-cols-2 gap-2">
              <label
                className={`p-2 rounded-xl border flex items-center gap-2 cursor-pointer transition-all ${
                  mergeMode === 'merge'
                    ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-500 text-emerald-800 dark:text-emerald-300 font-bold'
                    : 'bg-white dark:bg-neutral-800 border-neutral-200 dark:border-neutral-700 text-neutral-600 dark:text-neutral-400'
                }`}
              >
                <input
                  type="radio"
                  name="mergeMode"
                  checked={mergeMode === 'merge'}
                  onChange={() => setMergeMode('merge')}
                  className="accent-emerald-600"
                />
                <span className="text-[11px] leading-tight">
                  {t.smartMergeExpenses}
                </span>
              </label>

              <label
                className={`p-2 rounded-xl border flex items-center gap-2 cursor-pointer transition-all ${
                  mergeMode === 'replace'
                    ? 'bg-rose-50 dark:bg-rose-950/60 border-rose-500 text-rose-800 dark:text-rose-300 font-bold'
                    : 'bg-white dark:bg-neutral-800 border-neutral-200 dark:border-neutral-700 text-neutral-600 dark:text-neutral-400'
                }`}
              >
                <input
                  type="radio"
                  name="mergeMode"
                  checked={mergeMode === 'replace'}
                  onChange={() => setMergeMode('replace')}
                  className="accent-rose-600"
                />
                <span className="text-[11px] leading-tight">
                  {t.fullDataReplace}
                </span>
              </label>
            </div>
          </div>
          )}

          {/* TAB 1: FILE SYNC */}
          {activeTab === 'file' && (
            <div className="space-y-3.5">
              {/* Step 1: Export */}
              <div className="p-4 bg-white dark:bg-neutral-800/60 rounded-2xl border border-neutral-200 dark:border-neutral-700 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                <div>
                  <div className="font-bold text-neutral-900 dark:text-white flex items-center gap-1.5">
                    <Download className="w-4 h-4 text-emerald-600" />
                    <span>{lang === 'ar' ? '1. تصدير ملف المزامنة من هذا الجهاز' : '1. Exporter le fichier depuis cet appareil'}</span>
                  </div>
                  <p className="text-[11px] text-neutral-500 mt-1">
                    {lang === 'ar'
                      ? 'يحتوي على كافة العمليات والبيانات: الشهور، الأظرفة، المصاريف، التحويلات، السحوبات البنكية، التسويات، الأهداف، القروض، المهام والإعدادات'
                      : 'Contient toutes les opérations et données : mois, enveloppes, dépenses, virements, retraits bancaires, régularisations, objectifs, prêts, tâches et réglages'}
                  </p>
                </div>
                <button
                  onClick={handleExportSyncFile}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold flex items-center gap-1.5 transition-all shadow-xs shrink-0 self-stretch sm:self-auto justify-center"
                >
                  <Download className="w-4 h-4" />
                  <span>{lang === 'ar' ? 'تصدير (.json)' : 'Exporter (.json)'}</span>
                </button>
              </div>

              {/* Step 2: Import */}
              <div className="p-4 bg-white dark:bg-neutral-800/60 rounded-2xl border border-neutral-200 dark:border-neutral-700 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                <div>
                  <div className="font-bold text-neutral-900 dark:text-white flex items-center gap-1.5">
                    <Upload className="w-4 h-4 text-blue-600" />
                    <span>{lang === 'ar' ? '2. استيراد ملف من الجهاز الآخر' : '2. Importer le fichier reçu de l’autre appareil'}</span>
                  </div>
                  <p className="text-[11px] text-neutral-500 mt-1">
                    {lang === 'ar'
                      ? 'اختر الملف المصدر من الهاتف Lite أو الكمبيوتر لتحديث الرصيد فوراً'
                      : 'Sélectionnez le fichier (.json) pour mettre à jour instantanément'}
                  </p>
                </div>
                <input
                  type="file"
                  ref={fileInputRef}
                  accept=".json"
                  onChange={handleFileUpload}
                  className="hidden"
                />
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold flex items-center gap-1.5 transition-all shadow-xs shrink-0 self-stretch sm:self-auto justify-center"
                >
                  <Upload className="w-4 h-4" />
                  <span>{lang === 'ar' ? 'استيراد الملف' : 'Importer'}</span>
                </button>
              </div>
            </div>
          )}

          {/* TAB 2: QR SYNC */}
          {activeTab === 'qr' && (
            <div className="space-y-4">
              {/* If PC: Show QR Code for Phone to Scan */}
              <div className="text-center space-y-3">
                <div className="font-bold text-neutral-900 dark:text-white">
                  {lang === 'ar' ? 'امسح رمز QR للمزامنة الفورية' : 'Scannez le code QR pour synchroniser'}
                </div>
                <p className="text-[11px] text-neutral-500">
                  {lang === 'ar'
                    ? 'إذا كان هذا الكمبيوتر: وجه كاميرا الهاتف نحو الشاشة لمزامنة مصاريف ورصيد شهر ' + activeMonthId
                    : 'Affichez ce code sur le PC et scannez-le depuis votre smartphone'}
                </p>

                {qrDataUrl && (
                  <div className="p-3 bg-white inline-block rounded-2xl border-2 border-emerald-500 shadow-md">
                    <img src={qrDataUrl} alt="Sync QR Code" className="w-56 h-56 mx-auto rounded-lg" />
                  </div>
                )}
                {qrError && (
                  <div className="p-3 bg-amber-50 dark:bg-amber-950/50 rounded-xl text-amber-800 dark:text-amber-300 border border-amber-300 text-[11px]">
                    {qrError}
                  </div>
                )}
              </div>

              {/* Camera Scanner Trigger */}
              <div className="pt-2 border-t border-neutral-100 dark:border-neutral-800 space-y-3">
                {!isScanning ? (
                  <div className="flex flex-col sm:flex-row gap-2">
                    <button
                      onClick={startCamera}
                      className="flex-1 py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold flex items-center justify-center gap-2 shadow-xs transition-colors"
                    >
                      <Camera className="w-4 h-4" />
                      <span>{t.scanQrWithPhone}</span>
                    </button>

                    <input
                      type="file"
                      ref={qrImageInputRef}
                      accept="image/*"
                      onChange={handleQrImageUpload}
                      className="hidden"
                    />
                    <button
                      onClick={() => qrImageInputRef.current?.click()}
                      className="py-2.5 px-4 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 text-neutral-700 dark:text-neutral-200 rounded-xl font-bold flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <Upload className="w-4 h-4" />
                      <span>{lang === 'ar' ? 'رفع صورة QR' : 'Téléverser image'}</span>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="relative rounded-2xl overflow-hidden bg-black aspect-video flex items-center justify-center">
                      <video ref={videoRef} className="w-full h-full object-cover" />
                      <canvas ref={canvasRef} className="hidden" />
                      <div className="absolute inset-8 border-2 border-dashed border-emerald-400 rounded-xl pointer-events-none animate-pulse" />
                    </div>
                    <button
                      onClick={stopCamera}
                      className="w-full py-2 bg-neutral-200 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 rounded-xl font-bold text-xs"
                    >
                      {lang === 'ar' ? 'إيقاف الكاميرا' : 'Arrêter la caméra'}
                    </button>
                  </div>
                )}

                {scanError && (
                  <div className="p-3 bg-amber-50 dark:bg-amber-950/50 rounded-xl text-amber-800 dark:text-amber-300 border border-amber-300 text-[11px]">
                    {scanError}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: CODE SYNC (WhatsApp / Text) */}
          {activeTab === 'code' && (
            <div className="space-y-3.5">
              <div className="p-3.5 bg-neutral-50 dark:bg-neutral-800/60 rounded-2xl border border-neutral-200 dark:border-neutral-700 space-y-2.5">
                <div className="font-bold text-neutral-900 dark:text-white flex items-center justify-between">
                  <span>{lang === 'ar' ? 'أ. توليد كود المزامنة للنسخ' : 'A. Générer le code à copier'}</span>
                  {copiedCode && (
                    <span className="text-emerald-600 text-[11px] font-bold flex items-center gap-1">
                      <Check className="w-3.5 h-3.5" />
                      {lang === 'ar' ? 'تم النسخ للحافظة!' : 'Copié !'}
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-neutral-500">
                  {lang === 'ar'
                    ? 'انسخ هذا الكود وأرسله لنفسك في واتساب ويب أو تليغرام لفتحه على الجهاز الآخر'
                    : 'Copiez ce code et collez-le sur WhatsApp pour le transférer'}
                </p>
                <button
                  onClick={handleGenerateAndCopyCode}
                  className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold flex items-center justify-center gap-2 shadow-xs transition-colors"
                >
                  <Copy className="w-4 h-4" />
                  <span>{t.copySyncCode}</span>
                </button>
              </div>

              <div className="p-3.5 bg-neutral-50 dark:bg-neutral-800/60 rounded-2xl border border-neutral-200 dark:border-neutral-700 space-y-2.5">
                <div className="font-bold text-neutral-900 dark:text-white">
                  {lang === 'ar' ? 'ب. لصق الكود المستلم وتحديث البيانات' : 'B. Coller le code reçu'}
                </div>
                <textarea
                  rows={3}
                  value={pastedCode}
                  onChange={(e) => setPastedCode(e.target.value)}
                  placeholder={lang === 'ar' ? 'الصق كود المزامنة هنا...' : 'Collez le code de synchronisation ici...'}
                  className="w-full text-xs font-mono p-2.5 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-neutral-900 dark:text-white outline-none focus:border-emerald-500"
                />
                <button
                  onClick={handleApplyPastedCode}
                  disabled={!pastedCode.trim()}
                  className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-xl font-bold flex items-center justify-center gap-2 shadow-xs transition-colors"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>{t.pasteSyncCode}</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 bg-neutral-50 dark:bg-neutral-800/50 border-t border-neutral-200 dark:border-neutral-800 flex justify-end">
          <button
            onClick={() => {
              stopCamera();
              onClose();
            }}
            className="px-5 py-2 text-xs font-bold text-neutral-600 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-700 rounded-xl transition-colors"
          >
            {t.close}
          </button>
        </div>
      </div>
    </div>
  );
};
