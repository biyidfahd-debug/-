import React, { useState, useEffect } from 'react';
import { X, ShieldCheck, Lock, Fingerprint, KeyRound, Check, AlertCircle, RefreshCw } from 'lucide-react';
import { Language, TRANSLATIONS } from '../i18n/translations';
import { hashPin, isBiometricsAvailable, authenticateWithBiometrics } from '../utils/securityUtils';

interface SecuritySettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  isLockEnabled: boolean;
  pinHash: string;
  biometricsEnabled: boolean;
  onSaveSecuritySettings: (enabled: boolean, newPinHash: string, biometrics: boolean) => void;
  onLockNow: () => void;
  lang: Language;
}

export const SecuritySettingsModal: React.FC<SecuritySettingsModalProps> = ({
  isOpen,
  onClose,
  isLockEnabled,
  pinHash,
  biometricsEnabled,
  onSaveSecuritySettings,
  onLockNow,
  lang,
}) => {
  const t = TRANSLATIONS[lang];

  const [enabled, setEnabled] = useState<boolean>(isLockEnabled);
  const [pin, setPin] = useState<string>('');
  const [confirmPin, setConfirmPin] = useState<string>('');
  const [bioEnabled, setBioEnabled] = useState<boolean>(biometricsEnabled);
  const [bioSupported, setBioSupported] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [successMsg, setSuccessMsg] = useState<string>('');
  const [isChangingPin, setIsChangingPin] = useState<boolean>(!pinHash);

  const closeTimerRef = React.useRef<number | null>(null);
  const onCloseRef = React.useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!isOpen && closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    setEnabled(isLockEnabled);
    setBioEnabled(biometricsEnabled);
    setIsChangingPin(!pinHash);
    setPin('');
    setConfirmPin('');
    setErrorMsg('');
    setSuccessMsg('');
    isBiometricsAvailable().then(setBioSupported);
  }, [isOpen, isLockEnabled, pinHash, biometricsEnabled]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
    };
  }, []);

  if (!isOpen) return null;

  const scheduleClose = () => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
    }
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      onCloseRef.current();
    }, 800);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (!enabled) {
      // Disabling lock
      onSaveSecuritySettings(false, '', false);
      setSuccessMsg(t.lockStatusDisabled);
      scheduleClose();
      return;
    }

    // If changing or creating PIN
    let finalHash = pinHash;
    if (isChangingPin || !pinHash) {
      if (pin.length < 4) {
        setErrorMsg(lang === 'ar' ? 'الرمز السري يجب أن يتكون من 4 أرقام على الأقل' : 'Le code PIN doit comporter au moins 4 chiffres');
        return;
      }
      if (pin !== confirmPin) {
        setErrorMsg(t.pinMismatch);
        return;
      }
      finalHash = await hashPin(pin);
    }

    onSaveSecuritySettings(true, finalHash, bioEnabled);
    setSuccessMsg(t.pinSetSuccess);
    scheduleClose();
  };

  const handleTestBiometric = async () => {
    const success = await authenticateWithBiometrics();
    if (success) {
      setBioEnabled(true);
      setSuccessMsg(lang === 'ar' ? 'تم التعرف على البصمة بنجاح!' : 'Empreinte reconnue avec succès !');
    } else {
      setErrorMsg(lang === 'ar' ? 'تعذر التعرف على البصمة أو تم إلغاؤها' : 'Échec ou annulation de la biométrie');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
      <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200 dark:border-neutral-800 w-full max-w-md shadow-xl overflow-hidden">
        {/* Header */}
        <div className="p-4 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-sm text-neutral-900 dark:text-white">
                {t.securitySettings}
              </h3>
              <p className="text-[11px] text-neutral-400">
                {t.securityLock}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <form onSubmit={handleSave} className="p-5 space-y-4 text-xs">
          {errorMsg && (
            <div className="p-3 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 rounded-xl flex items-center gap-2 border border-rose-200 dark:border-rose-900/40">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="p-3 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 rounded-xl flex items-center gap-2 border border-emerald-200 dark:border-emerald-900/40">
              <Check className="w-4 h-4 shrink-0 stroke-[3]" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* Master Lock Toggle */}
          <div className="p-3.5 bg-neutral-50 dark:bg-neutral-800/50 rounded-xl border border-neutral-200 dark:border-neutral-700 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Lock className="w-4 h-4 text-emerald-600" />
              <div>
                <div className="font-semibold text-neutral-900 dark:text-white">
                  {t.lockApp}
                </div>
                <div className="text-[11px] text-neutral-400 mt-0.5">
                  {enabled ? t.lockStatusActive : t.lockStatusDisabled}
                </div>
              </div>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={enabled}
                onChange={(e) => setEnabled(e.target.checked)}
                className="sr-only peer"
              />
              <div className="w-11 h-6 bg-neutral-200 peer-focus:outline-none rounded-full peer dark:bg-neutral-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-neutral-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-neutral-600 peer-checked:bg-emerald-600"></div>
            </label>
          </div>

          {enabled && (
            <div className="space-y-4 pt-1">
              {/* PIN Code Configuration */}
              <div className="p-3.5 bg-neutral-50 dark:bg-neutral-800/50 rounded-xl border border-neutral-200 dark:border-neutral-700 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-neutral-900 dark:text-white flex items-center gap-2">
                    <KeyRound className="w-4 h-4 text-emerald-600" />
                    <span>{pinHash && !isChangingPin ? t.changePin : t.setPinCode}</span>
                  </span>
                  {pinHash && !isChangingPin && (
                    <button
                      type="button"
                      onClick={() => setIsChangingPin(true)}
                      className="text-[11px] text-emerald-600 dark:text-emerald-400 hover:underline flex items-center gap-1"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>{t.changePin}</span>
                    </button>
                  )}
                </div>

                {isChangingPin && (
                  <div className="space-y-2.5 pt-1">
                    <div>
                      <label className="block text-[11px] text-neutral-500 mb-1">
                        {t.setPinCode} ({lang === 'ar' ? '4–6 أرقام' : '4–6 chiffres'}):
                      </label>
                      <input
                        type="password"
                        maxLength={6}
                        inputMode="numeric"
                        pattern="[0-9]*"
                        value={pin}
                        onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
                        placeholder="••••"
                        className="w-full text-center tracking-widest text-lg font-mono px-3 py-2 bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-neutral-500 mb-1">
                        {t.confirmPinCode}:
                      </label>
                      <input
                        type="password"
                        maxLength={6}
                        inputMode="numeric"
                        pattern="[0-9]*"
                        value={confirmPin}
                        onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, ''))}
                        placeholder="••••"
                        className="w-full text-center tracking-widest text-lg font-mono px-3 py-2 bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>
                  </div>
                )}

                {pinHash && !isChangingPin && (
                  <div className="text-[11px] text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5 font-medium">
                    <Check className="w-3.5 h-3.5 stroke-[3]" />
                    <span>{lang === 'ar' ? 'الرمز السري مفعّل ومخزن بأمان' : 'Code PIN configuré et sécurisé'}</span>
                  </div>
                )}
              </div>

              {/* Biometrics (Fingerprint / Face ID) Toggle */}
              <div className="p-3.5 bg-neutral-50 dark:bg-neutral-800/50 rounded-xl border border-neutral-200 dark:border-neutral-700 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <Fingerprint className="w-4 h-4 text-emerald-600" />
                  <div>
                    <div className="font-semibold text-neutral-900 dark:text-white">
                      {t.biometricAuth}
                    </div>
                    <div className="text-[11px] text-neutral-400 mt-0.5">
                      {bioSupported ? t.enableBiometrics : t.biometricsNotSupported}
                    </div>
                  </div>
                </div>
                {bioSupported ? (
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={bioEnabled}
                      onChange={(e) => {
                        setBioEnabled(e.target.checked);
                        if (e.target.checked) {
                          handleTestBiometric();
                        }
                      }}
                      className="sr-only peer"
                    />
                    <div className="w-11 h-6 bg-neutral-200 peer-focus:outline-none rounded-full peer dark:bg-neutral-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-neutral-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-neutral-600 peer-checked:bg-emerald-600"></div>
                  </label>
                ) : (
                  <span className="text-[10px] text-neutral-400 bg-neutral-200 dark:bg-neutral-700 px-2 py-0.5 rounded">
                    N/A
                  </span>
                )}
              </div>

              {/* Immediate Lock Button */}
              {pinHash && (
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onLockNow();
                    }}
                    className="w-full py-2.5 px-3 bg-neutral-100 hover:bg-neutral-200 dark:bg-neutral-800 dark:hover:bg-neutral-700 text-neutral-800 dark:text-neutral-200 rounded-xl flex items-center justify-center gap-2 font-semibold transition-colors"
                  >
                    <Lock className="w-3.5 h-3.5" />
                    <span>{t.lockAppNow}</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex items-center justify-end gap-2 pt-3 border-t border-neutral-100 dark:border-neutral-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors"
            >
              {t.close}
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold transition-colors shadow-xs"
            >
              {lang === 'ar' ? 'حفظ الإعدادات' : 'Enregistrer'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
