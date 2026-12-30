import React, { useState, useEffect, useRef } from 'react';
import { Lock, Fingerprint, Delete, ShieldCheck, AlertCircle } from 'lucide-react';
import { Language, TRANSLATIONS } from '../i18n/translations';
import { verifyPin, isBiometricsAvailable, authenticateWithBiometrics } from '../utils/securityUtils';

interface AppLockScreenProps {
  isLocked: boolean;
  pinHash: string;
  biometricsEnabled: boolean;
  onUnlock: () => void;
  lang: Language;
}

export const AppLockScreen: React.FC<AppLockScreenProps> = ({
  isLocked,
  pinHash,
  biometricsEnabled,
  onUnlock,
  lang,
}) => {
  const t = TRANSLATIONS[lang];
  const [pin, setPin] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [isShaking, setIsShaking] = useState<boolean>(false);
  const [biometricsSupported, setBiometricsSupported] = useState<boolean>(false);
  const [isAuthenticating, setIsAuthenticating] = useState<boolean>(false);
  const shakeTimerRef = useRef<number | null>(null);
  const checkTokenRef = useRef<number>(0);

  useEffect(() => {
    checkTokenRef.current += 1;
    setPin('');
    setErrorMsg('');
    setIsShaking(false);

    if (!isLocked) {
      if (shakeTimerRef.current) {
        window.clearTimeout(shakeTimerRef.current);
        shakeTimerRef.current = null;
      }
      return;
    }
    let cancelled = false;
    isBiometricsAvailable().then((supported) => {
      if (cancelled) return;
      setBiometricsSupported(supported);
      // Auto prompt biometrics if supported & enabled
      if (supported && biometricsEnabled) {
        handleBiometricAuth(true);
      }
    });
    return () => {
      cancelled = true;
      if (shakeTimerRef.current) {
        window.clearTimeout(shakeTimerRef.current);
        shakeTimerRef.current = null;
      }
    };
  }, [isLocked, biometricsEnabled]);

  // Physical keyboard support for desktop/laptop users
  useEffect(() => {
    if (!isLocked) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key >= '0' && e.key <= '9') {
        e.preventDefault();
        handleKeyPress(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        handleDelete();
      } else if (e.key === 'Enter') {
        if (pin.length >= 4) {
          e.preventDefault();
          checkPin(pin, false);
        }
      } else if (e.key === 'Escape' || e.key === 'Delete') {
        e.preventDefault();
        handleClear();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isLocked, pin, pinHash]);

  if (!isLocked) return null;

  const handleKeyPress = (num: string) => {
    if (pin.length >= 6) return;
    const nextPin = pin + num;
    setPin(nextPin);
    setErrorMsg('');

    if (!pinHash) {
      if (nextPin.length === 4) {
        checkPin(nextPin, false);
      }
      return;
    }

    // For custom PINs (4 to 6 digits): silently verify at 4 or 5 digits so 5/6-digit PINs are never rejected early;
    // fail explicitly at 6 digits or when user presses Enter / Verify.
    if (nextPin.length >= 4 && nextPin.length < 6) {
      checkPin(nextPin, true);
    } else if (nextPin.length === 6) {
      checkPin(nextPin, false);
    }
  };

  const handleDelete = () => {
    checkTokenRef.current += 1;
    setPin((prev) => prev.slice(0, -1));
    setErrorMsg('');
  };

  const handleClear = () => {
    checkTokenRef.current += 1;
    setPin('');
    setErrorMsg('');
  };

  const checkPin = async (enteredPin: string, silentIfWrong = false) => {
    const token = ++checkTokenRef.current;
    let isValid = false;
    if (pinHash) {
      isValid = await verifyPin(enteredPin, pinHash);
    } else {
      isValid = enteredPin === '1234' || enteredPin === '0000';
    }

    if (token !== checkTokenRef.current) return;

    if (isValid) {
      if (shakeTimerRef.current) {
        window.clearTimeout(shakeTimerRef.current);
        shakeTimerRef.current = null;
      }
      setIsShaking(false);
      setPin('');
      setErrorMsg('');
      onUnlock();
    } else if (!silentIfWrong) {
      setIsShaking(true);
      setErrorMsg(t.pinIncorrect);
      if (shakeTimerRef.current) {
        window.clearTimeout(shakeTimerRef.current);
      }
      shakeTimerRef.current = window.setTimeout(() => {
        setIsShaking(false);
        setPin('');
        shakeTimerRef.current = null;
      }, 700);
    }
  };

  const handleBiometricAuth = async (isAuto = false) => {
    setIsAuthenticating(true);
    try {
      const success = await authenticateWithBiometrics();
      if (success) {
        setErrorMsg('');
        onUnlock();
      } else if (!isAuto) {
        setErrorMsg(
          lang === 'ar'
            ? 'تعذر التحقق بالبصمة، يرجى إدخال رمز PIN'
            : 'Échec biométrique, veuillez saisir le code PIN'
        );
      }
    } finally {
      setIsAuthenticating(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-neutral-950/98 text-white flex flex-col items-center justify-center p-6 backdrop-blur-md">
      <div className={`w-full max-w-xs flex flex-col items-center text-center space-y-6 ${isShaking ? 'animate-bounce' : ''}`}>
        {/* App Logo & Lock Badge */}
        <div className="relative">
          <div className="w-18 h-18 rounded-3xl bg-gradient-to-tr from-emerald-600 to-teal-500 flex items-center justify-center shadow-lg shadow-emerald-900/30">
            <Lock className="w-8 h-8 text-white" />
          </div>
          <div className="absolute -bottom-1 -right-1 p-1 bg-neutral-900 rounded-full border border-neutral-700">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
          </div>
        </div>

        <div>
          <h2 className="text-xl font-bold tracking-tight text-white">
            {t.appName}
          </h2>
          <p className="text-xs text-neutral-400 mt-1">
            {t.enterPinCode}
          </p>
          {!pinHash && (
            <p className="text-[11px] text-amber-300/90 mt-1.5 bg-amber-950/40 border border-amber-800/40 px-2.5 py-1 rounded-lg">
              {lang === 'ar' ? 'الرمز السريع لفتح التطبيق: 1234' : 'Code PIN rapide : 1234'}
            </p>
          )}
        </div>

        {/* PIN Dots Display */}
        <div className="flex items-center justify-center gap-3 py-2">
          {Array.from({ length: Math.max(4, pin.length) }).map((_, idx) => {
            const isFilled = pin.length > idx;
            return (
              <div
                key={idx}
                className={`w-3.5 h-3.5 rounded-full transition-all duration-200 ${
                  isFilled
                    ? 'bg-emerald-500 scale-110 shadow-sm shadow-emerald-500/50'
                    : 'bg-neutral-800 border border-neutral-700'
                }`}
              />
            );
          })}
        </div>

        {/* Error Feedback */}
        {errorMsg ? (
          <div className="flex items-center gap-1.5 text-xs text-rose-400 bg-rose-950/60 border border-rose-800/40 px-3 py-1.5 rounded-lg">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        ) : (
          <div className="h-6" />
        )}

        {/* Numeric Keypad */}
        <div className="grid grid-cols-3 gap-3 w-full max-w-[260px]">
          {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((num) => (
            <button
              key={num}
              onClick={() => handleKeyPress(num.toString())}
              className="h-14 rounded-2xl bg-neutral-900/80 hover:bg-neutral-800 active:scale-95 border border-neutral-800 text-xl font-semibold font-mono text-white transition-all shadow-xs flex items-center justify-center"
            >
              {num}
            </button>
          ))}

          {/* Bottom Row */}
          {biometricsSupported && biometricsEnabled ? (
            <button
              onClick={() => handleBiometricAuth(false)}
              disabled={isAuthenticating}
              title={t.biometricAuth}
              className="h-14 rounded-2xl bg-neutral-900/80 hover:bg-emerald-950/40 active:scale-95 border border-neutral-800 text-emerald-400 transition-all flex items-center justify-center"
            >
              <Fingerprint className="w-6 h-6 animate-pulse" />
            </button>
          ) : (
            <button
              onClick={handleClear}
              className="h-14 rounded-2xl text-xs text-neutral-400 hover:text-white transition-colors flex items-center justify-center"
            >
              {lang === 'ar' ? 'مسح' : 'Effacer'}
            </button>
          )}

          <button
            onClick={() => handleKeyPress('0')}
            className="h-14 rounded-2xl bg-neutral-900/80 hover:bg-neutral-800 active:scale-95 border border-neutral-800 text-xl font-semibold font-mono text-white transition-all shadow-xs flex items-center justify-center"
          >
            0
          </button>

          <button
            onClick={handleDelete}
            title={lang === 'ar' ? 'مسح رقم' : 'Supprimer'}
            className="h-14 rounded-2xl bg-neutral-900/80 hover:bg-neutral-800 active:scale-95 border border-neutral-800 text-neutral-400 hover:text-white transition-all flex items-center justify-center"
          >
            <Delete className="w-5 h-5" />
          </button>
        </div>

        {/* Biometrics quick action prompt below keypad */}
        {biometricsSupported && biometricsEnabled && (
          <button
            onClick={() => handleBiometricAuth(false)}
            disabled={isAuthenticating}
            className="flex items-center gap-2 text-xs text-emerald-400 hover:text-emerald-300 font-medium pt-2 transition-colors"
          >
            <Fingerprint className="w-4 h-4" />
            <span>{t.biometricAuth}</span>
          </button>
        )}
      </div>
    </div>
  );
};
