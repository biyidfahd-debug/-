import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  Calendar,
  Clock,
  MapPin,
  CloudSun,
  CloudRain,
  Cloud,
  CloudLightning,
  Snowflake,
  Wind,
  CloudFog,
  RefreshCw,
  LocateFixed,
  Navigation,
  Search,
  X,
  Droplets,
  Thermometer,
  Copy,
  Check,
  AlertTriangle,
} from 'lucide-react';
import { Language } from '../i18n/translations';
import {
  WeatherCondition,
  LocationSearchResult,
  getWeatherLocationLabel,
  useLiveWeather,
  searchExactLocations,
  setManualWeatherLocation,
  clearManualWeatherLocation,
} from '../services/weatherService';
import { LiveClockTime } from './LiveClockTime';
import { playTapSound, playSuccessSound } from '../services/audioService';

export function renderWeatherIcon(
  iconName: WeatherCondition['iconName'] | undefined,
  className = 'w-3.5 h-3.5'
) {
  switch (iconName) {
    case 'rain':
      return <CloudRain className={`${className} text-sky-500`} />;
    case 'cloud':
      return <Cloud className={`${className} text-slate-400`} />;
    case 'storm':
      return <CloudLightning className={`${className} text-amber-500`} />;
    case 'snow':
      return <Snowflake className={`${className} text-sky-300`} />;
    case 'fog':
      return <CloudFog className={`${className} text-slate-400`} />;
    case 'wind':
      return <Wind className={`${className} text-teal-500`} />;
    case 'sun':
    default:
      return <CloudSun className={`${className} text-amber-400`} />;
  }
}

interface WeatherDateLocationBadgeProps {
  lang: Language;
  todayDate?: string;
  showDate?: boolean;
  showClock?: boolean;
  showConditionLabel?: boolean;
  variant?: 'topbar' | 'card' | 'banner' | 'inline';
  className?: string;
}

export const WeatherDateLocationBadge: React.FC<WeatherDateLocationBadgeProps> = ({
  lang,
  todayDate,
  showDate = true,
  showClock = false,
  showConditionLabel = false,
  variant = 'card',
  className = '',
}) => {
  const { weather, isRefreshing, refreshWeather } = useLiveWeather();
  const isAr = lang === 'ar';

  const [isDetailsOpen, setIsDetailsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<LocationSearchResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [isUpdatingLocation, setIsUpdatingLocation] = useState(false);
  const [copiedCoords, setCopiedCoords] = useState(false);

  const exactLabel = getWeatherLocationLabel(weather, lang, 'short');
  const fullAddress = getWeatherLocationLabel(weather, lang, 'full');
  const conditionLabel = weather
    ? isAr
      ? weather.conditionLabelAr
      : weather.conditionLabelFr
    : isAr
    ? 'الطقس'
    : 'Météo';

  const isExactSource =
    weather?.locationSource === 'gps' || weather?.locationSource === 'manual';
  const coordsStr = weather
    ? `${weather.latitude.toFixed(4)}°, ${weather.longitude.toFixed(4)}°`
    : '--';
  const precisionBadge =
    weather?.locationSource === 'gps' && weather.accuracyMeters
      ? `±${weather.accuracyMeters}m`
      : null;

  const tooltipText = weather
    ? `${fullAddress} (${coordsStr}${precisionBadge ? ` · ${precisionBadge}` : ''}) · ${conditionLabel} ${weather.temperature}°C — ${
        isAr ? 'انقر لعرض وتحديد الموقع الدقيق' : 'Cliquer pour voir et affiner la position exacte'
      }`
    : isAr
    ? 'عرض وتحديد الموقع الدقيق والطقس'
    : 'Voir et affiner la position exacte et la météo';

  useEffect(() => {
    if (!isDetailsOpen) return;
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) {
      setSearchResults([]);
      return;
    }
    let cancelled = false;
    setIsSearching(true);
    const timer = window.setTimeout(async () => {
      const results = await searchExactLocations(trimmed, lang);
      if (!cancelled) {
        setSearchResults(results);
        setIsSearching(false);
      }
    }, 350);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [searchQuery, lang, isDetailsOpen]);

  const handleOpenDetails = () => {
    playTapSound();
    setIsDetailsOpen(true);
  };

  const handleDetectExactGps = async () => {
    playTapSound();
    setIsUpdatingLocation(true);
    try {
      if (weather?.locationSource === 'manual') {
        await clearManualWeatherLocation();
      } else {
        await refreshWeather(true);
      }
      playSuccessSound();
    } finally {
      setIsUpdatingLocation(false);
    }
  };

  const handleSelectSearchResult = async (res: LocationSearchResult) => {
    playTapSound();
    setIsUpdatingLocation(true);
    try {
      await setManualWeatherLocation(res);
      setSearchQuery('');
      setSearchResults([]);
      playSuccessSound();
    } finally {
      setIsUpdatingLocation(false);
    }
  };

  const handleCopyCoords = async () => {
    if (!weather) return;
    const text = `${weather.latitude.toFixed(5)}, ${weather.longitude.toFixed(5)}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedCoords(true);
      playSuccessSound();
      window.setTimeout(() => setCopiedCoords(false), 1800);
    } catch {}
  };

  const renderBadgeButton = () => {
    if (variant === 'banner') {
      return (
        <button
          type="button"
          onClick={handleOpenDetails}
          title={tooltipText}
          className={`inline-flex items-center flex-wrap gap-x-2 gap-y-1 px-2.5 py-1 rounded-xl bg-white/10 hover:bg-white/18 border border-white/15 text-[11px] font-bold text-white transition-colors cursor-pointer ${className}`}
        >
          {showDate && todayDate && (
            <>
              <span className="inline-flex items-center gap-1 font-mono tabular-nums text-emerald-200">
                <Calendar className="w-3 h-3 shrink-0" />
                <span>{todayDate}</span>
              </span>
              <span className="text-white/35" aria-hidden="true">·</span>
            </>
          )}
          <span className="inline-flex items-center gap-1 font-mono tabular-nums">
            {renderWeatherIcon(weather?.iconName, 'w-3.5 h-3.5 shrink-0')}
            <span>{weather ? `${weather.temperature}°C` : '--°C'}</span>
            {showConditionLabel && weather && (
              <span className="hidden sm:inline text-white/80 font-sans font-semibold">
                ({conditionLabel})
              </span>
            )}
          </span>
          <span className="text-white/35" aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1 text-sky-200 max-w-[190px] sm:max-w-[260px] truncate">
            {isExactSource ? (
              <LocateFixed className="w-3 h-3 shrink-0 text-emerald-300" />
            ) : (
              <MapPin className="w-3 h-3 shrink-0 text-amber-300" />
            )}
            <span className="truncate">{exactLabel}</span>
            {precisionBadge && (
              <span className="hidden md:inline text-[9.5px] font-mono text-emerald-200/90 shrink-0">
                ({precisionBadge})
              </span>
            )}
            {(isRefreshing || isUpdatingLocation) && (
              <RefreshCw className="w-2.5 h-2.5 animate-spin opacity-80 shrink-0" />
            )}
          </span>
        </button>
      );
    }

    if (variant === 'topbar') {
      return (
        <button
          type="button"
          onClick={handleOpenDetails}
          title={tooltipText}
          className={`flex items-center gap-1 sm:gap-1.5 px-1.5 sm:px-2.5 py-1 rounded-xl bg-slate-100/90 hover:bg-slate-200/80 dark:bg-slate-800/90 dark:hover:bg-slate-700/90 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-[10.5px] sm:text-[11px] font-bold font-mono tabular-nums shrink min-w-0 transition-colors cursor-pointer max-w-[155px] sm:max-w-none ${className}`}
        >
          {showDate && todayDate && (
            <>
              <span className="hidden md:inline-flex items-center gap-1 text-teal-700 dark:text-emerald-300 shrink-0">
                <Calendar className="w-3 h-3 shrink-0" />
                <span>{todayDate}</span>
              </span>
              <span className="hidden md:inline text-slate-300 dark:text-slate-600 shrink-0" aria-hidden="true">·</span>
            </>
          )}
          <span className="inline-flex items-center gap-1 shrink-0">
            {renderWeatherIcon(weather?.iconName, 'w-3.5 h-3.5 shrink-0')}
            <span>{weather ? `${weather.temperature}°C` : '--°C'}</span>
          </span>
          <span className="text-slate-300 dark:text-slate-600 shrink-0" aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-200 font-sans truncate max-w-[82px] sm:max-w-[180px]">
            {isExactSource ? (
              <LocateFixed className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0" />
            ) : (
              <MapPin className="w-3 h-3 text-amber-500 dark:text-amber-400 shrink-0" />
            )}
            <span className="truncate">{exactLabel}</span>
          </span>
          {showConditionLabel && weather && (
            <span className="hidden xl:inline text-[10px] font-sans text-slate-500 dark:text-slate-400">
              · {conditionLabel}
            </span>
          )}
          {(isRefreshing || isUpdatingLocation) && (
            <RefreshCw className="w-2.5 h-2.5 animate-spin text-teal-600 shrink-0" />
          )}
        </button>
      );
    }

    return (
      <button
        type="button"
        onClick={handleOpenDetails}
        title={tooltipText}
        className={`flex flex-wrap items-center gap-x-2 gap-y-1 px-2.5 py-1.5 rounded-xl bg-white/85 hover:bg-white dark:bg-[#111827] dark:hover:bg-slate-800/90 border border-slate-200/90 dark:border-slate-800 text-[11px] text-slate-700 dark:text-slate-200 font-mono tabular-nums transition-colors cursor-pointer ${className}`}
      >
        {showDate && todayDate && (
          <span className="inline-flex items-center gap-1">
            <Calendar className="w-3.5 h-3.5 text-teal-700 dark:text-emerald-400 shrink-0" />
            <span>{todayDate}</span>
          </span>
        )}
        {showClock && (
          <>
            {showDate && todayDate && (
              <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">·</span>
            )}
            <span className="inline-flex items-center gap-1 font-bold text-slate-900 dark:text-white">
              <Clock className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
              <LiveClockTime />
            </span>
          </>
        )}
        <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">·</span>
        <span className="inline-flex items-center gap-1 font-bold">
          {renderWeatherIcon(weather?.iconName, 'w-3.5 h-3.5 shrink-0')}
          <span>{weather ? `${weather.temperature}°C` : '--°C'}</span>
          {showConditionLabel && weather && (
            <span className="hidden sm:inline font-sans font-semibold text-slate-500 dark:text-slate-400">
              ({conditionLabel})
            </span>
          )}
        </span>
        <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">·</span>
        <span className="inline-flex items-center gap-1 font-sans font-bold text-slate-800 dark:text-slate-100 max-w-[200px] sm:max-w-[260px] truncate">
          {isExactSource ? (
            <LocateFixed className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
          ) : (
            <MapPin className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400 shrink-0" />
          )}
          <span className="truncate">{exactLabel}</span>
          {precisionBadge && (
            <span className="text-[9.5px] font-mono text-emerald-700 dark:text-emerald-400 shrink-0">
              ({precisionBadge})
            </span>
          )}
          {(isRefreshing || isUpdatingLocation) && (
            <RefreshCw className="w-3 h-3 animate-spin text-teal-600 shrink-0" />
          )}
        </span>
      </button>
    );
  };

  const renderDetailsModal = () => {
    if (!isDetailsOpen || typeof document === 'undefined') return null;

    const sourceLabel =
      weather?.locationSource === 'gps'
        ? isAr
          ? `GPS دقيق${weather.accuracyMeters ? ` (±${weather.accuracyMeters}م)` : ''}`
          : `GPS exact${weather.accuracyMeters ? ` (±${weather.accuracyMeters} m)` : ''}`
        : weather?.locationSource === 'manual'
        ? isAr
          ? 'موقع دقيق محدد يدوياً'
          : 'Position exacte définie'
        : weather?.locationSource === 'ip'
        ? isAr
          ? 'تقدير تقريبي عبر الشبكة (IP)'
          : 'Estimation approximative (IP)'
        : isAr
        ? 'موقع افتراضي'
        : 'Position par défaut';

    return createPortal(
      <div
        dir={isAr ? 'rtl' : 'ltr'}
        className="fixed inset-0 z-[120] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
        onClick={() => setIsDetailsOpen(false)}
      >
        <div
          className="w-full max-w-md rounded-3xl bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="px-5 py-4 bg-gradient-to-br from-[#0B1F2E] via-[#0D3138] to-[#0A2E2A] text-white flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-9 h-9 rounded-2xl bg-emerald-500/20 border border-emerald-400/35 flex items-center justify-center shrink-0">
                <LocateFixed className="w-4.5 h-4.5 text-emerald-300" />
              </span>
              <div className="min-w-0">
                <h3 className="text-sm font-extrabold truncate">
                  {isAr ? 'الموقع الدقيق والطقس المباشر' : 'Position exacte & Météo en direct'}
                </h3>
                <p className="text-[11px] text-emerald-200/90 font-mono truncate">
                  {todayDate || new Date().toISOString().slice(0, 10)} · {conditionLabel}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsDetailsOpen(false)}
              aria-label={isAr ? 'إغلاق' : 'Fermer'}
              className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center text-white cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-4 sm:p-5 space-y-4 max-h-[80vh] overflow-y-auto">
            {/* Exact Position Summary */}
            <div className="rounded-2xl p-3.5 bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 space-y-0.5">
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-extrabold ${
                      isExactSource
                        ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                        : 'bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800'
                    }`}
                  >
                    <Navigation className="w-2.5 h-2.5" />
                    <span>{sourceLabel}</span>
                  </span>
                  <p className="text-sm font-extrabold text-slate-900 dark:text-white pt-1">
                    {fullAddress}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0 px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                  {renderWeatherIcon(weather?.iconName, 'w-5 h-5')}
                  <span className="text-base font-black font-mono tabular-nums text-slate-900 dark:text-white">
                    {weather ? `${weather.temperature}°C` : '--°C'}
                  </span>
                </div>
              </div>

              {/* Exact GPS Coordinates Row */}
              {weather && (
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/80 dark:border-slate-800 text-[11px]">
                  <div className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                    <span className="text-slate-400 me-1">GPS:</span>
                    <strong className="text-slate-900 dark:text-white">
                      {weather.latitude.toFixed(5)}, {weather.longitude.toFixed(5)}
                    </strong>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyCoords}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-teal-500 text-slate-700 dark:text-slate-200 font-bold cursor-pointer"
                  >
                    {copiedCoords ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-600" />
                        <span className="text-emerald-700 dark:text-emerald-400">
                          {isAr ? 'تم النسخ' : 'Copié'}
                        </span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        <span>{isAr ? 'نسخ الإحداثيات' : 'Copier'}</span>
                      </>
                    )}
                  </button>
                </div>
              )}

              {weather?.locationSource === 'ip' && (
                <div className="flex items-start gap-2 p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/70 text-[11px] text-amber-900 dark:text-amber-200">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <span>
                    {weather.geolocationError === 'denied'
                      ? isAr
                        ? 'المتصفح منع تحديد الموقع الدقيق (GPS). يمكنك تفعيل الإذن من إعدادات المتصفح أو البحث عن مدينتك أدناه.'
                        : 'La géolocalisation GPS précise est bloquée par le navigateur. Autorisez l’accès ou recherchez votre ville ci-dessous.'
                      : isAr
                      ? 'الموقع المعروض تقريبي عبر الشبكة. اضغط على الزر أدناه لتحديد مدينتك عبر GPS.'
                      : 'Position approximative via IP. Cliquez ci-dessous pour détecter votre ville via GPS.'}
                  </span>
                </div>
              )}
            </div>

            {/* Live Weather Metrics */}
            {weather && (
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="p-2.5 rounded-2xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800">
                  <Thermometer className="w-3.5 h-3.5 text-rose-500 mx-auto mb-1" />
                  <span className="block text-[10px] text-slate-500 dark:text-slate-400">
                    {isAr ? 'الإحساس' : 'Ressenti'}
                  </span>
                  <strong className="text-xs font-black font-mono tabular-nums text-slate-900 dark:text-white">
                    {weather.apparentTemperature}°C
                  </strong>
                </div>
                <div className="p-2.5 rounded-2xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800">
                  <Droplets className="w-3.5 h-3.5 text-sky-500 mx-auto mb-1" />
                  <span className="block text-[10px] text-slate-500 dark:text-slate-400">
                    {isAr ? 'الرطوبة' : 'Humidité'}
                  </span>
                  <strong className="text-xs font-black font-mono tabular-nums text-slate-900 dark:text-white">
                    {weather.humidity}%
                  </strong>
                </div>
                <div className="p-2.5 rounded-2xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800">
                  <Wind className="w-3.5 h-3.5 text-teal-600 mx-auto mb-1" />
                  <span className="block text-[10px] text-slate-500 dark:text-slate-400">
                    {isAr ? 'الرياح' : 'Vent'}
                  </span>
                  <strong className="text-xs font-black font-mono tabular-nums text-slate-900 dark:text-white">
                    {weather.windSpeed} km/h
                  </strong>
                </div>
              </div>
            )}

            {/* Detect Exact GPS Button */}
            <button
              type="button"
              onClick={handleDetectExactGps}
              disabled={isRefreshing || isUpdatingLocation}
              className="w-full min-h-[42px] px-4 py-2.5 rounded-2xl bg-teal-700 hover:bg-teal-600 disabled:opacity-60 text-white text-xs font-extrabold flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              {isRefreshing || isUpdatingLocation ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <LocateFixed className="w-4 h-4" />
              )}
              <span>
                {weather?.locationSource === 'manual'
                  ? isAr
                    ? 'العودة للتحديد التلقائي الدقيق (GPS)'
                    : 'Revenir au GPS automatique exact'
                  : isAr
                  ? 'تحديد موقعي الدقيق الآن (GPS)'
                  : 'Détecter ma position exacte (GPS)'}
              </span>
            </button>

            {/* Manual City Search */}
            <div className="space-y-2 pt-1 border-t border-slate-200 dark:border-slate-800">
              <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                {isAr
                  ? 'أو ابحث عن اسم المدينة:'
                  : 'Ou rechercher votre ville :'}
              </label>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute top-3 start-3 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={
                    isAr
                      ? 'مثال: الرباط، الدار البيضاء، طنجة...'
                      : 'Ex: Rabat, Casablanca, Tanger...'
                  }
                  className="w-full h-9 ps-9 pe-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>

              {isSearching && (
                <p className="text-[11px] text-slate-400 px-1">
                  {isAr ? 'جاري البحث عن المدينة...' : 'Recherche en cours...'}
                </p>
              )}

              {searchResults.length > 0 && (
                <div className="max-h-44 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
                  {searchResults.map((res) => (
                    <button
                      key={res.id}
                      type="button"
                      onClick={() => handleSelectSearchResult(res)}
                      className="w-full text-start px-3 py-2 hover:bg-teal-50 dark:hover:bg-teal-950/40 transition-colors flex items-start gap-2 cursor-pointer"
                    >
                      <MapPin className="w-3.5 h-3.5 text-teal-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                          {res.cityName}
                        </p>
                        {(res.regionName || res.countryName) && (
                          <p className="text-[10.5px] text-slate-500 dark:text-slate-400 line-clamp-1">
                            {[res.regionName, res.countryName].filter(Boolean).join(', ')}
                          </p>
                        )}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>,
      document.body
    );
  };

  return (
    <>
      {renderBadgeButton()}
      {renderDetailsModal()}
    </>
  );
};
