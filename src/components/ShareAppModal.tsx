import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Copy,
  Check,
  Share2,
  Smartphone,
  Download,
  Apple,
  ExternalLink,
  Sparkles,
  CheckCircle2,
  QrCode,
} from 'lucide-react';
import QRCode from 'qrcode';
import { Language } from '../i18n/translations';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { FinancialThemeState } from '../utils/financialTheme';
import { DynamicBrandIcon } from './DynamicBrandIcon';

interface ShareAppModalProps {
  isOpen: boolean;
  onClose: () => void;
  lang: Language;
  financialTheme?: FinancialThemeState;
}

export const ShareAppModal: React.FC<ShareAppModalProps> = ({
  isOpen,
  onClose,
  lang,
  financialTheme,
}) => {
  const [copied, setCopied] = useState(false);
  const [activeTab, setActiveTab] = useState<'android' | 'ios'>('android');
  const [installSuccess, setInstallSuccess] = useState(false);
  const [qrUrl, setQrUrl] = useState<string>('');

  const { canInstall, isInstalled, install } = usePWAInstall();

  // Prefer the permanent shared preview URL if available, else current origin
  const appUrl = typeof window !== 'undefined' && window.location.origin.includes('.run.app')
    ? window.location.origin
    : 'https://ais-pre-x3t2yuyorcwmujlctajcti-392187013282.europe-west2.run.app';

  useEffect(() => {
    if (isOpen) {
      QRCode.toDataURL(appUrl, {
        width: 280,
        margin: 1.5,
        color: {
          dark: '#064e3b',
          light: '#ffffff',
        },
      }).then(setQrUrl).catch(console.error);
    }
  }, [isOpen, appUrl]);

  const copyTimerRef = useRef<number | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!isOpen) {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
      setInstallSuccess(false);
    }
  }, [isOpen]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current);
    };
  }, []);

  if (!isOpen) return null;

  const handleCopy = () => {
    navigator.clipboard?.writeText(appUrl);
    setCopied(true);
    if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    copyTimerRef.current = window.setTimeout(() => {
      copyTimerRef.current = null;
      setCopied(false);
    }, 2500);
  };

  const handleNativeShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: lang === 'ar' ? 'ميزانيتي - تتبع الأجرة والأظرفة' : 'Mon Budget - Enveloppes',
          text: lang === 'ar' ? 'تطبيق تتبع ميزانية الأجرة ونظام الأظرفة بالدرهم المغربي' : 'Application de gestion de budget par enveloppes en MAD',
          url: appUrl,
        });
      } catch {
        // user cancelled share
      }
    } else {
      handleCopy();
    }
  };

  const handleDirectInstall = async () => {
    const success = await install();
    if (success) {
      setInstallSuccess(true);
      if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = window.setTimeout(() => {
        closeTimerRef.current = null;
        onCloseRef.current();
      }, 1400);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs">
      <div className="bg-white dark:bg-neutral-900 rounded-3xl border border-neutral-200 dark:border-neutral-800 w-full max-w-lg shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div
          style={
            financialTheme
              ? {
                  backgroundImage: `linear-gradient(135deg, ${financialTheme.iconVaultFrom}, ${financialTheme.gradientVia}, ${financialTheme.gradientTo})`,
                }
              : undefined
          }
          className="p-4 sm:p-5 border-b border-neutral-100 dark:border-neutral-800 flex items-center justify-between bg-gradient-to-r from-emerald-600 to-teal-700 text-white"
        >
          <div className="flex items-center gap-3">
            {financialTheme ? (
              <DynamicBrandIcon theme={financialTheme} size={44} className="rounded-2xl shadow-md" />
            ) : (
              <div className="w-10 h-10 rounded-2xl bg-white/20 backdrop-blur-xs flex items-center justify-center text-white shadow-inner">
                <Download className="w-5 h-5 stroke-[2.5]" />
              </div>
            )}
            <div>
              <h3 className="font-bold text-base sm:text-lg">
                {lang === 'ar' ? 'تحميل وتثبيت التطبيق على الهاتف' : 'Installer l’application sur smartphone'}
              </h3>
              <p className="text-xs text-white/85">
                {financialTheme
                  ? lang === 'ar'
                    ? financialTheme.expressiveTitleAr
                    : financialTheme.expressiveTitleFr
                  : lang === 'ar'
                  ? 'تثبيت كـ تطبيق أصلي (PWA) بدون حاجة لمتجر'
                  : 'Application PWA autonome et rapide'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-white/80 hover:text-white rounded-xl hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-4 text-xs">

          {/* Status Banner */}
          {isInstalled ? (
            <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-2xl flex items-center gap-2.5 text-emerald-800 dark:text-emerald-300">
              <CheckCircle2 className="w-5 h-5 shrink-0" />
              <div>
                <p className="font-bold text-xs">
                  {lang === 'ar' ? 'التطبيق مثبت بالفعل على جهازك!' : 'L’application est déjà installée !'}
                </p>
                <p className="text-[11px] opacity-90">
                  {lang === 'ar'
                    ? 'يمكنك فتح التطبيق مباشرة من شاشة هاتفك الرئيسية في أي وقت.'
                    : 'Vous pouvez ouvrir l’application directement depuis votre écran d’accueil.'}
                </p>
              </div>
            </div>
          ) : canInstall ? (
            <div className="p-3.5 bg-gradient-to-r from-emerald-50 to-teal-50 dark:from-emerald-950/40 dark:to-teal-950/40 border border-emerald-300 dark:border-emerald-700 rounded-2xl flex flex-col sm:flex-row items-center justify-between gap-3 shadow-xs">
              <div className="flex items-center gap-2.5">
                <Sparkles className="w-5 h-5 text-emerald-600 shrink-0" />
                <div>
                  <p className="font-bold text-neutral-900 dark:text-white text-xs">
                    {lang === 'ar' ? 'متصفحك يدعم التثبيت المباشر!' : 'Votre navigateur supporte l’installation directe !'}
                  </p>
                  <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                    {lang === 'ar' ? 'اضغط لتثبيته فوراً على شاشة هاتفك' : 'Cliquez pour l’ajouter à l’écran d’accueil'}
                  </p>
                </div>
              </div>
              <button
                onClick={handleDirectInstall}
                disabled={installSuccess}
                className="w-full sm:w-auto px-4 py-2 bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white font-bold rounded-xl transition-all shadow-sm flex items-center justify-center gap-1.5 shrink-0"
              >
                {installSuccess ? (
                  <>
                    <Check className="w-4 h-4 stroke-[3]" />
                    <span>{lang === 'ar' ? 'تم التثبيت بنجاح!' : 'Installé !'}</span>
                  </>
                ) : (
                  <>
                    <Download className="w-4 h-4 stroke-[2.5]" />
                    <span>{lang === 'ar' ? 'تثبيت التطبيق الآن' : 'Installer maintenant'}</span>
                  </>
                )}
              </button>
            </div>
          ) : null}

          {/* URL & Quick Copy Section */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-neutral-700 dark:text-neutral-300 flex items-center gap-1.5">
                <span>{lang === 'ar' ? 'رابط التطبيق المباشر للهاتف:' : 'Lien direct de l’application :'}</span>
              </label>
              {typeof navigator !== 'undefined' && 'share' in navigator && (
                <button
                  onClick={handleNativeShare}
                  className="text-emerald-600 dark:text-emerald-400 font-bold hover:underline flex items-center gap-1 text-[11px]"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>{lang === 'ar' ? 'مشاركة عبر واتساب' : 'Partager'}</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 p-2 bg-neutral-100 dark:bg-neutral-800 rounded-xl border border-neutral-200 dark:border-neutral-700">
              <input
                type="text"
                readOnly
                value={appUrl}
                className="bg-transparent text-xs text-neutral-800 dark:text-neutral-200 w-full font-mono outline-none select-all px-1"
              />
              <button
                onClick={handleCopy}
                className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition-colors flex items-center gap-1.5 shrink-0 shadow-2xs active:scale-95"
              >
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5 stroke-[3]" />
                    <span>{lang === 'ar' ? 'تم النسخ!' : 'Copié !'}</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>{lang === 'ar' ? 'نسخ الرابط' : 'Copier'}</span>
                  </>
                )}
              </button>
            </div>
            {copied && (
              <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">
                {lang === 'ar'
                  ? '✓ تم نسخ الرابط! يمكنك الآن إرساله لواتساب أو فتحه في متصفح الهاتف.'
                  : '✓ Lien copié ! Vous pouvez l’ouvrir dans le navigateur de votre smartphone.'}
              </p>
            )}
          </div>

          {/* QR Code Section: Point Android Camera to open & install */}
          {qrUrl && (
            <div className="p-4 bg-emerald-50/70 dark:bg-emerald-950/40 rounded-2xl border border-emerald-200 dark:border-emerald-800 flex flex-col sm:flex-row items-center gap-4 text-center sm:text-start">
              <div className="p-2 bg-white rounded-2xl shadow-xs border border-emerald-300 dark:border-emerald-700 shrink-0">
                <img src={qrUrl} alt="App QR Code" className="w-28 h-28 sm:w-32 sm:h-32 rounded-xl" />
              </div>
              <div className="space-y-1.5 flex-1">
                <div className="font-bold text-xs sm:text-sm text-emerald-900 dark:text-emerald-200 flex items-center justify-center sm:justify-start gap-1.5">
                  <QrCode className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span>{lang === 'ar' ? 'امسح بالكاميرا لفتح التطبيق وتثبيته فوراً' : 'Scannez avec votre smartphone Android'}</span>
                </div>
                <p className="text-[11px] text-neutral-600 dark:text-neutral-300 leading-relaxed">
                  {lang === 'ar'
                    ? 'وجّه كاميرا هاتفك الأندرويد نحو رمز QR لفتح التطبيق مباشرة في متصفح Chrome وتثبيته على شاشة الهاتف بلمسة واحدة.'
                    : 'Pointez la caméra de votre smartphone Android vers ce QR code pour ouvrir et installer l’application instantanément.'}
                </p>
                <div className="flex flex-wrap items-center justify-center sm:justify-start gap-1.5 pt-0.5">
                  <span className="text-[10px] font-bold text-emerald-800 dark:text-emerald-200 bg-emerald-200/60 dark:bg-emerald-900/60 px-2 py-0.5 rounded-md">
                    {lang === 'ar' ? 'Android PWA رسمي' : 'Android PWA Officiel'}
                  </span>
                  <span className="text-[10px] font-bold text-teal-800 dark:text-teal-200 bg-teal-200/60 dark:bg-teal-900/60 px-2 py-0.5 rounded-md">
                    {lang === 'ar' ? 'شغال بدون إنترنت' : 'Fonctionne Hors-ligne'}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* OS Switcher Tabs */}
          <div className="space-y-3 pt-2">
            <div className="flex items-center p-1 bg-neutral-100 dark:bg-neutral-800 rounded-xl border border-neutral-200 dark:border-neutral-700">
              <button
                onClick={() => setActiveTab('android')}
                className={`flex-1 py-2 rounded-lg font-bold transition-all flex items-center justify-center gap-2 ${
                  activeTab === 'android'
                    ? 'bg-white dark:bg-neutral-900 text-emerald-600 dark:text-emerald-400 shadow-xs'
                    : 'text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200'
                }`}
              >
                <Smartphone className="w-4 h-4" />
                <span>Android (Chrome / Samsung)</span>
              </button>
              <button
                onClick={() => setActiveTab('ios')}
                className={`flex-1 py-2 rounded-lg font-bold transition-all flex items-center justify-center gap-2 ${
                  activeTab === 'ios'
                    ? 'bg-white dark:bg-neutral-900 text-emerald-600 dark:text-emerald-400 shadow-xs'
                    : 'text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200'
                }`}
              >
                <Apple className="w-4 h-4" />
                <span>iPhone / iPad (Safari)</span>
              </button>
            </div>

            {/* Android Instructions */}
            {activeTab === 'android' && (
              <div className="p-4 bg-neutral-50 dark:bg-neutral-800/60 rounded-2xl border border-neutral-200 dark:border-neutral-700 space-y-3">
                <div className="font-bold text-neutral-900 dark:text-white flex items-center gap-2 text-xs">
                  <div className="w-5 h-5 rounded-full bg-emerald-600 text-white flex items-center justify-center text-[10px] font-bold">
                    ✓
                  </div>
                  <span>{lang === 'ar' ? 'طريقة تثبيت التطبيق على هاتف أندرويد (Google Chrome):' : 'Comment installer sur Android (Google Chrome) :'}</span>
                </div>

                <div className="space-y-2 text-neutral-600 dark:text-neutral-300 text-xs">
                  <div className="flex items-start gap-2.5 p-2.5 bg-white dark:bg-neutral-900 rounded-xl border border-neutral-100 dark:border-neutral-800">
                    <span className="w-5 h-5 rounded-md bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-bold flex items-center justify-center text-[11px] shrink-0">1</span>
                    <p className="leading-relaxed">
                      {lang === 'ar'
                        ? 'افتح الرابط في متصفح Google Chrome على هاتفك (أو امسح رمز QR أعلاه بكاميرا الهاتف).'
                        : 'Ouvrez le lien dans Google Chrome sur votre téléphone (ou scannez le QR code ci-dessus).'}
                    </p>
                  </div>
                  <div className="flex items-start gap-2.5 p-2.5 bg-white dark:bg-neutral-900 rounded-xl border border-neutral-100 dark:border-neutral-800">
                    <span className="w-5 h-5 rounded-md bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-bold flex items-center justify-center text-[11px] shrink-0">2</span>
                    <p className="leading-relaxed">
                      {lang === 'ar'
                        ? 'اضغط على زر النقاط الثلاث (⋮) في أعلى يمين المتصفح.'
                        : 'Appuyez sur le menu des 3 points (⋮) en haut à droite du navigateur.'}
                    </p>
                  </div>
                  <div className="flex items-start gap-2.5 p-2.5 bg-white dark:bg-neutral-900 rounded-xl border border-neutral-100 dark:border-neutral-800">
                    <span className="w-5 h-5 rounded-md bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-bold flex items-center justify-center text-[11px] shrink-0">3</span>
                    <p className="leading-relaxed">
                      {lang === 'ar'
                        ? 'اختر "تثبيت التطبيق" (Installer l’application) أو "إضافة إلى الشاشة الرئيسية" (Ajouter à l’écran d’accueil).'
                        : 'Sélectionnez "Installer l’application" (ou "Ajouter à l’écran d’accueil").'}
                    </p>
                  </div>
                  <div className="flex items-start gap-2.5 p-2.5 bg-emerald-50/70 dark:bg-emerald-950/40 rounded-xl border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200">
                    <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    <p className="leading-relaxed font-medium">
                      {lang === 'ar'
                        ? 'مبروك! ستظهر أيقونة "ميزانيتي" مباشرة على شاشة هاتفك مثل أي تطبيق Play Store، وسيفتح بشاشة كاملة وبسرعة فائقة حتى بدون إنترنت.'
                        : 'L’icône "ميزانيتي" apparaîtra sur votre écran d’accueil comme une vraie application du Play Store, utilisable hors-ligne en plein écran !'}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* iOS Instructions */}
            {activeTab === 'ios' && (
              <div className="p-4 bg-neutral-50 dark:bg-neutral-800/60 rounded-2xl border border-neutral-200 dark:border-neutral-700 space-y-3">
                <div className="font-bold text-neutral-900 dark:text-white flex items-center gap-2 text-xs">
                  <div className="w-5 h-5 rounded-full bg-emerald-600 text-white flex items-center justify-center text-[10px] font-bold">
                    2
                  </div>
                  <span>{lang === 'ar' ? 'خطوات التثبيت على آيفون وآيباد (Safari):' : 'Installation sur iPhone / iPad (Safari) :'}</span>
                </div>

                <div className="space-y-2 text-neutral-600 dark:text-neutral-300 text-xs">
                  <div className="flex items-start gap-2.5 p-2 bg-white dark:bg-neutral-900 rounded-xl border border-neutral-100 dark:border-neutral-800">
                    <span className="font-bold text-emerald-600">1.</span>
                    <p className="leading-relaxed">
                      {lang === 'ar'
                        ? 'افتح الرابط في متصفح Safari الرسمي.'
                        : 'Ouvrez le lien dans le navigateur Safari.'}
                    </p>
                  </div>
                  <div className="flex items-start gap-2.5 p-2 bg-white dark:bg-neutral-900 rounded-xl border border-neutral-100 dark:border-neutral-800">
                    <span className="font-bold text-emerald-600">2.</span>
                    <p className="leading-relaxed">
                      {lang === 'ar'
                        ? 'اضغط على زر المشاركة بالأسفل (المربع بسهم متجه للأعلى ⎋).'
                        : 'Appuyez sur l’icône Partager en bas (carré avec flèche vers le haut ⎋).'}
                    </p>
                  </div>
                  <div className="flex items-start gap-2.5 p-2 bg-white dark:bg-neutral-900 rounded-xl border border-neutral-100 dark:border-neutral-800">
                    <span className="font-bold text-emerald-600">3.</span>
                    <p className="leading-relaxed">
                      {lang === 'ar'
                        ? 'مرر للأسفل واضغط على "إضافة إلى الشاشة الرئيسية" (Add to Home Screen / Sur l’écran d’accueil ➕).'
                        : 'Faites défiler vers le bas et sélectionnez "Sur l’écran d’accueil" (+).'}
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Advantages box */}
          <div className="p-3 bg-emerald-500/10 border border-emerald-500/20 rounded-2xl space-y-1.5 text-[11px] text-neutral-600 dark:text-neutral-300">
            <div className="font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              <span>{lang === 'ar' ? 'مميزات تثبيت التطبيق على الهاتف:' : 'Avantages de l’application sur mobile :'}</span>
            </div>
            <ul className="list-disc list-inside space-y-0.5 text-neutral-500 dark:text-neutral-400">
              <li>{lang === 'ar' ? 'يفتح كأي تطبيق أصلي بدون شريط المتصفح وبشاشة كاملة.' : 'S’ouvre en plein écran sans les barres du navigateur.'}</li>
              <li>{lang === 'ar' ? 'يعمل بدون إنترنت (Offline) وتُحفظ ميزانيتك محلياً بأمان.' : 'Fonctionne hors-ligne et sauvegarde vos données en toute sécurité.'}</li>
              <li>{lang === 'ar' ? 'دخول فوري في أقل من ثانية بلمسة واحدة أو ببصمة الإصبع / Face ID.' : 'Accès instantané par code PIN ou empreinte digitale.'}</li>
            </ul>
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 bg-neutral-50 dark:bg-neutral-800/40 border-t border-neutral-100 dark:border-neutral-800 flex items-center justify-between">
          <a
            href={appUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 text-xs text-neutral-600 dark:text-neutral-300 hover:text-emerald-600 font-semibold"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>{lang === 'ar' ? 'فتح في نافذة جديدة' : 'Ouvrir'}</span>
          </a>

          <button
            onClick={onClose}
            className="px-5 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl transition-colors shadow-2xs"
          >
            {lang === 'ar' ? 'حسناً، فهمت' : 'D’accord'}
          </button>
        </div>
      </div>
    </div>
  );
};
