import React, { useState } from 'react';
import { Download, Smartphone, Share, PlusSquare, CheckCircle2, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { Language } from '../i18n/translations';
import { playTapSound, playSuccessSound } from '../services/audioService';

interface PWAInstallButtonProps {
  lang: Language;
  variant?: 'compact' | 'pill' | 'card' | 'icon';
  onOpenShareModal?: () => void;
  onTriggerInteraction?: () => void;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  lang,
  variant = 'compact',
  onOpenShareModal,
  onTriggerInteraction,
}) => {
  const { canInstall, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [installedJustNow, setInstalledJustNow] = useState(false);

  // Automatically suppress button when running inside standalone installed PWA
  if (isInstalled) {
    return null;
  }

  const handleInstallClick = async () => {
    playTapSound();
    onTriggerInteraction?.();
    if (canInstall) {
      const ok = await install();
      if (ok) {
        playSuccessSound();
        setInstalledJustNow(true);
      }
      return;
    }
    if (isIOS) {
      setShowIOSGuide(true);
      return;
    }
    if (onOpenShareModal) {
      onOpenShareModal();
    }
  };

  if (installedJustNow) {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold shrink-0">
        <CheckCircle2 className="w-3.5 h-3.5" />
        {variant !== 'icon' && <span>{lang === 'ar' ? 'تم التثبيت ✓' : 'Installé ✓'}</span>}
      </span>
    );
  }

  // Only render compact/pill/icon directly if browser supports install OR is iOS OR share modal fallback is wired
  const showTrigger = canInstall || isIOS || !!onOpenShareModal;
  if (!showTrigger) return null;

  const buttonLabel = isIOS
    ? (lang === 'ar' ? 'تثبيت (iPhone)' : 'Installer iOS')
    : canInstall
    ? (lang === 'ar' ? 'تثبيت التطبيق' : 'Installer l’app')
    : (lang === 'ar' ? 'تثبيت PWA' : 'App / PWA');

  return (
    <>
      {variant === 'card' ? (
        <button
          type="button"
          onClick={handleInstallClick}
          className="relative overflow-hidden w-full p-2.5 rounded-2xl bg-gradient-to-r from-[#0F172A] via-[#0F766E] to-[#059669] hover:brightness-105 text-white border border-white/15 shadow-sm flex items-center justify-between gap-3 transition-all active:scale-[0.99] cursor-pointer"
        >
          <span
            className="pointer-events-none absolute -top-6 -left-6 w-20 h-20 rounded-full border border-white/20"
            aria-hidden="true"
          />
          <div className="flex items-center gap-2.5 text-start relative z-10">
            <div className="w-9 h-9 rounded-xl bg-white/15 ring-1 ring-white/25 text-white flex items-center justify-center shrink-0">
              {isIOS ? <Smartphone className="w-4 h-4" /> : <Download className="w-4 h-4" />}
            </div>
            <div>
              <div className="text-xs font-extrabold text-white">{buttonLabel}</div>
              <div className="text-[10px] text-white/85">
                {lang === 'ar'
                  ? 'يعمل بدون إنترنت على الهاتف والحاسوب'
                  : 'Utilisable hors-ligne sur mobile & PC'}
              </div>
            </div>
          </div>
          <span className="relative z-10 px-3 py-1 rounded-lg bg-white text-[#0F766E] text-[10px] font-extrabold shrink-0">
            {lang === 'ar' ? 'تثبيت' : 'Installer'}
          </span>
        </button>
      ) : variant === 'icon' ? (
        <button
          type="button"
          onClick={handleInstallClick}
          title={
            lang === 'ar'
              ? 'تثبيت التطبيق على الهاتف أو الحاسوب للعمل بدون إنترنت'
              : 'Installer l’application (PWA hors-ligne & en ligne)'
          }
          aria-label={buttonLabel}
          className={`top-utility-icon-shine h-7.5 w-7.5 flex items-center justify-center rounded-lg font-bold transition-all active:scale-95 shrink-0 cursor-pointer border ${
            canInstall
              ? 'bg-emerald-600 hover:bg-emerald-500 text-white border-emerald-500 shadow-xs'
              : 'bg-white/75 hover:bg-white dark:bg-slate-900/75 dark:hover:bg-slate-800 text-emerald-700 dark:text-emerald-300 border-slate-200/80 dark:border-slate-700/80'
          }`}
        >
          {isIOS ? <Smartphone className="w-3.5 h-3.5" /> : <Download className="w-3.5 h-3.5" />}
        </button>
      ) : (
        <button
          type="button"
          onClick={handleInstallClick}
          title={
            lang === 'ar'
              ? 'تثبيت التطبيق على الهاتف أو الحاسوب للعمل بدون إنترنت'
              : 'Installer l’application (PWA hors-ligne & en ligne)'
          }
          className={`flex items-center gap-1.5 rounded-xl font-bold transition-all active:scale-95 shrink-0 cursor-pointer ${
            canInstall
              ? 'bg-emerald-600 hover:bg-emerald-700 text-white px-2.5 py-1.5 text-xs shadow-xs'
              : 'bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:hover:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 px-2 sm:px-2.5 py-1.5 text-xs'
          }`}
        >
          {isIOS ? <Smartphone className="w-3.5 h-3.5" /> : <Download className="w-3.5 h-3.5" />}
          <span className={variant === 'compact' ? 'hidden xl:inline' : ''}>{buttonLabel}</span>
        </button>
      )}

      {showIOSGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
          dir={lang === 'ar' ? 'rtl' : 'ltr'}
        >
          <div className="w-full max-w-sm rounded-3xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-neutral-900 dark:text-white flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-emerald-600" />
                <span>{lang === 'ar' ? 'تثبيت التطبيق على iPhone / iPad' : 'Installer sur iPhone / iPad'}</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="p-1 rounded-lg text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5 text-xs text-neutral-700 dark:text-neutral-300">
              <div className="flex items-start gap-2.5 p-2.5 rounded-xl bg-neutral-50 dark:bg-neutral-800">
                <Share className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                <p>
                  {lang === 'ar'
                    ? '1. اضغط على زر المشاركة (المربع بسهم لأعلى) في شريط Safari.'
                    : '1. Appuyez sur le bouton Partager dans la barre Safari.'}
                </p>
              </div>
              <div className="flex items-start gap-2.5 p-2.5 rounded-xl bg-neutral-50 dark:bg-neutral-800">
                <PlusSquare className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <p>
                  {lang === 'ar'
                    ? '2. مرر للأسفل واختر "إضافة إلى الشاشة الرئيسية" ثم "إضافة".'
                    : '2. Faites défiler et touchez "Sur l’écran d’accueil" puis "Ajouter".'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors"
            >
              {lang === 'ar' ? 'حسناً، فهمت' : 'Compris'}
            </button>
          </div>
        </div>
      )}
    </>
  );
};
