import { useState, useEffect, useCallback } from 'react';
import { Language } from '../i18n/translations';

/**
 * Open-Meteo Weather & Exact Geolocation Service for Mizaniyati
 * - Acquires high-accuracy GPS coordinates (with fast network fallback + IP fallback + optional manual exact pin)
 * - Reverse-geocodes exact street, neighborhood/district, and city in Arabic & French
 * - Fetches live weather from Open-Meteo and broadcasts updates across all UI components
 */

export interface WeatherCondition {
  temperature: number; // °C
  apparentTemperature: number; // °C
  weatherCode: number; // WMO weather code
  humidity: number; // %
  windSpeed: number; // km/h
  isDay: boolean;
  conditionLabelAr: string;
  conditionLabelFr: string;
  iconName: 'sun' | 'cloud' | 'rain' | 'storm' | 'snow' | 'fog' | 'wind';
  cityName: string;
  cityNameAr: string;
  cityNameFr: string;
  streetNameAr?: string;
  streetNameFr?: string;
  neighborhoodAr?: string;
  neighborhoodFr?: string;
  exactLocationAr: string;
  exactLocationFr: string;
  fullAddressAr?: string;
  fullAddressFr?: string;
  regionName?: string;
  countryName?: string;
  latitude: number;
  longitude: number;
  accuracyMeters?: number;
  locationSource: 'gps' | 'manual' | 'ip' | 'default';
  geolocationError?: 'denied' | 'timeout' | 'unavailable';
  fetchedAt: number;
}

export interface ManualLocationOverride {
  latitude: number;
  longitude: number;
  cityNameAr: string;
  cityNameFr: string;
  streetNameAr?: string;
  streetNameFr?: string;
  neighborhoodAr?: string;
  neighborhoodFr?: string;
  exactLocationAr: string;
  exactLocationFr: string;
  fullAddressAr?: string;
  fullAddressFr?: string;
  regionName?: string;
  countryName?: string;
}

export interface LocationSearchResult {
  id: string;
  latitude: number;
  longitude: number;
  displayName: string;
  cityName: string;
  neighborhood?: string;
  street?: string;
  regionName?: string;
  countryName?: string;
}

const DEFAULT_LAT = 34.02088; // Rabat, Morocco
const DEFAULT_LON = -6.84165;

const DEFAULT_WEATHER: WeatherCondition = {
  temperature: 22.0,
  apparentTemperature: 22.5,
  weatherCode: 0,
  humidity: 62,
  windSpeed: 12.5,
  isDay: true,
  conditionLabelAr: 'مشمس صافٍ',
  conditionLabelFr: 'Ensoleillé',
  iconName: 'sun',
  cityName: 'الرباط',
  cityNameAr: 'الرباط',
  cityNameFr: 'Rabat',
  exactLocationAr: 'الرباط',
  exactLocationFr: 'Rabat',
  fullAddressAr: 'الرباط، المغرب',
  fullAddressFr: 'Rabat, Maroc',
  countryName: 'المغرب',
  latitude: DEFAULT_LAT,
  longitude: DEFAULT_LON,
  locationSource: 'default',
  fetchedAt: Date.now(),
};

const WEATHER_CACHE_KEY = 'mizaniyati_open_meteo_cache_v4';
const MANUAL_LOCATION_KEY = 'mizaniyati_manual_location_v1';
const WEATHER_CACHE_TTL = 20 * 60 * 1000; // 20 minutes
export const WEATHER_UPDATED_EVENT = 'mizaniyati-weather-updated';

async function fetchWithTimeout(url: string, timeoutMs: number): Promise<Response> {
  if (typeof AbortController === 'undefined') {
    return fetch(url);
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function dedupeParts(parts: Array<string | undefined | null>): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of parts) {
    const trimmed = (raw || '').trim();
    if (!trimmed) continue;
    const norm = trimmed.toLowerCase();
    if (seen.has(norm)) continue;
    seen.add(norm);
    out.push(trimmed);
  }
  return out;
}

function joinParts(parts: Array<string | undefined | null>, lang: Language): string {
  const clean = dedupeParts(parts);
  return clean.join(lang === 'ar' ? '، ' : ', ');
}

export function getWeatherLocationLabel(
  weather: WeatherCondition | null | undefined,
  lang: Language,
  mode: 'short' | 'exact' | 'full' = 'short'
): string {
  if (!weather) {
    return lang === 'ar' ? 'جاري تحديد المدينة...' : 'Localisation de la ville...';
  }
  const city =
    lang === 'ar'
      ? weather.cityNameAr || weather.cityName
      : weather.cityNameFr || weather.cityName;
  if (mode === 'full') {
    const full = joinParts([city, weather.countryName], lang);
    if (full) return full;
  }
  return city || (lang === 'ar' ? 'المغرب' : 'Maroc');
}

export function getCachedWeather(): WeatherCondition | null {
  try {
    const raw = localStorage.getItem(WEATHER_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as WeatherCondition;
    if (!parsed || typeof parsed.temperature !== 'number') return null;
    return parsed;
  } catch {
    return null;
  }
}

export function getManualLocation(): ManualLocationOverride | null {
  try {
    const raw = localStorage.getItem(MANUAL_LOCATION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ManualLocationOverride;
    if (
      !parsed ||
      !Number.isFinite(parsed.latitude) ||
      !Number.isFinite(parsed.longitude)
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function setManualWeatherLocation(
  loc: LocationSearchResult | ManualLocationOverride
): Promise<WeatherCondition> {
  let override: ManualLocationOverride;
  if ('displayName' in loc) {
    const cityOnly = loc.cityName || loc.displayName.split(',')[0].trim();
    const full = joinParts([cityOnly, loc.countryName], 'fr') || cityOnly;
    override = {
      latitude: loc.latitude,
      longitude: loc.longitude,
      cityNameAr: cityOnly,
      cityNameFr: cityOnly,
      exactLocationAr: cityOnly,
      exactLocationFr: cityOnly,
      fullAddressAr: full,
      fullAddressFr: full,
      regionName: loc.regionName,
      countryName: loc.countryName,
    };
  } else {
    override = loc;
  }

  try {
    localStorage.setItem(MANUAL_LOCATION_KEY, JSON.stringify(override));
  } catch {}

  // Reverse-geocode exact bilingual names in the background if missing Arabic/French split
  const geo = await reverseGeocodeExactLocation(override.latitude, override.longitude);
  if (geo) {
    override = {
      ...override,
      cityNameAr: geo.cityAr || override.cityNameAr,
      cityNameFr: geo.cityFr || override.cityNameFr,
      streetNameAr: geo.streetAr || override.streetNameAr,
      streetNameFr: geo.streetFr || override.streetNameFr,
      neighborhoodAr: geo.neighborhoodAr || override.neighborhoodAr,
      neighborhoodFr: geo.neighborhoodFr || override.neighborhoodFr,
      exactLocationAr: geo.exactAr || override.exactLocationAr,
      exactLocationFr: geo.exactFr || override.exactLocationFr,
      fullAddressAr: geo.fullAr || override.fullAddressAr,
      fullAddressFr: geo.fullFr || override.fullAddressFr,
      regionName: geo.region || override.regionName,
      countryName: geo.country || override.countryName,
    };
    try {
      localStorage.setItem(MANUAL_LOCATION_KEY, JSON.stringify(override));
    } catch {}
  }

  return fetchLiveWeather(override.latitude, override.longitude, override.exactLocationFr, true, {
    manualOverride: override,
  });
}

export async function clearManualWeatherLocation(): Promise<WeatherCondition> {
  try {
    localStorage.removeItem(MANUAL_LOCATION_KEY);
    localStorage.removeItem(WEATHER_CACHE_KEY);
  } catch {}
  return fetchLiveWeather(undefined, undefined, undefined, true);
}

export function decodeWmoWeatherCode(
  code: number,
  isDay = true
): { ar: string; fr: string; icon: WeatherCondition['iconName'] } {
  switch (code) {
    case 0:
      return {
        ar: isDay ? 'مشمس صافٍ' : 'ليل صافٍ',
        fr: isDay ? 'Ensoleillé' : 'Nuit claire',
        icon: 'sun',
      };
    case 1:
    case 2:
      return {
        ar: 'غائم جزئياً',
        fr: 'Partiellement nuageux',
        icon: 'cloud',
      };
    case 3:
      return {
        ar: 'غائم كلياً',
        fr: 'Couvert / Nuageux',
        icon: 'cloud',
      };
    case 45:
    case 48:
      return {
        ar: 'ضباب ومسحة سحابية',
        fr: 'Brume / Brouillard',
        icon: 'fog',
      };
    case 51:
    case 53:
    case 55:
    case 56:
    case 57:
      return {
        ar: 'رذاذ خفيف ومطر متقطع',
        fr: 'Bruine légère',
        icon: 'rain',
      };
    case 61:
    case 63:
    case 65:
    case 66:
    case 67:
      return {
        ar: 'أمطار وخيرات نازلة',
        fr: 'Pluie / Averses',
        icon: 'rain',
      };
    case 71:
    case 73:
    case 75:
    case 77:
      return {
        ar: 'ثلوج وأجواء باردة',
        fr: 'Neige',
        icon: 'snow',
      };
    case 80:
    case 81:
    case 82:
      return {
        ar: 'زوابع مطرية وعواصف رعدية',
        fr: 'Averses orageuses',
        icon: 'storm',
      };
    case 95:
    case 96:
    case 99:
      return {
        ar: 'عاصفة رعدية قوية',
        fr: 'Orage violent',
        icon: 'storm',
      };
    default:
      return {
        ar: 'أجواء معتدلة',
        fr: 'Temps modéré',
        icon: 'sun',
      };
  }
}

interface ReverseGeoExact {
  cityAr: string;
  cityFr: string;
  streetAr?: string;
  streetFr?: string;
  neighborhoodAr?: string;
  neighborhoodFr?: string;
  exactAr: string;
  exactFr: string;
  fullAr?: string;
  fullFr?: string;
  region?: string;
  country?: string;
}

async function reverseGeocodeExactLocation(
  lat: number,
  lon: number
): Promise<ReverseGeoExact | null> {
  try {
    const [nomArRes, nomFrRes] = await Promise.all([
      fetchWithTimeout(
        `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lon}&zoom=12&addressdetails=1&accept-language=ar`,
        4500
      ).catch(() => null),
      fetchWithTimeout(
        `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lon}&zoom=12&addressdetails=1&accept-language=fr`,
        4500
      ).catch(() => null),
    ]);

    const nomAr = nomArRes && nomArRes.ok ? await nomArRes.json().catch(() => null) : null;
    const nomFr = nomFrRes && nomFrRes.ok ? await nomFrRes.json().catch(() => null) : null;

    const aAr = nomAr?.address || {};
    const aFr = nomFr?.address || {};

    const cityAr =
      aAr.city ||
      aAr.town ||
      aAr.village ||
      aAr.municipality ||
      aAr.county ||
      aAr.state ||
      '';
    const cityFr =
      aFr.city ||
      aFr.town ||
      aFr.village ||
      aFr.municipality ||
      aFr.county ||
      aFr.state ||
      '';

    const region =
      aFr.state ||
      aFr.region ||
      aAr.state ||
      undefined;
    const country =
      aFr.country || aAr.country || undefined;

    const exactAr = cityAr || cityFr;
    const exactFr = cityFr || cityAr;

    const fullAr =
      joinParts([cityAr || cityFr, aAr.country], 'ar') ||
      exactAr;
    const fullFr =
      joinParts([cityFr || cityAr, aFr.country], 'fr') ||
      exactFr;

    if (exactAr || exactFr) {
      return {
        cityAr: cityAr || cityFr,
        cityFr: cityFr || cityAr,
        exactAr: exactAr || exactFr,
        exactFr: exactFr || exactAr,
        fullAr,
        fullFr,
        region,
        country,
      };
    }
  } catch {}

  return null;
}

async function fetchIpLocationFallback(): Promise<{
  lat: number;
  lon: number;
  city: string;
  region?: string;
  country?: string;
} | null> {
  try {
    const res = await fetchWithTimeout('https://get.geojs.io/v1/ip/geo.json', 3500);
    if (res.ok) {
      const data = await res.json();
      const lat = parseFloat(data.latitude);
      const lon = parseFloat(data.longitude);
      if (Number.isFinite(lat) && Number.isFinite(lon)) {
        return {
          lat,
          lon,
          city: data.city || data.region || data.country || '',
          region: data.region || undefined,
          country: data.country || undefined,
        };
      }
    }
  } catch {}

  try {
    const res = await fetchWithTimeout('https://ipapi.co/json/', 3500);
    if (res.ok) {
      const data = await res.json();
      const lat = Number(data.latitude);
      const lon = Number(data.longitude);
      if (Number.isFinite(lat) && Number.isFinite(lon)) {
        return {
          lat,
          lon,
          city: data.city || data.region || data.country_name || '',
          region: data.region || undefined,
          country: data.country_name || undefined,
        };
      }
    }
  } catch {}

  return null;
}

export async function searchExactLocations(
  query: string,
  lang: Language
): Promise<LocationSearchResult[]> {
  const q = query.trim();
  if (q.length < 2) return [];

  try {
    const res = await fetchWithTimeout(
      `https://nominatim.openstreetmap.org/search?format=jsonv2&q=${encodeURIComponent(q)}&addressdetails=1&limit=6&accept-language=${lang}`,
      5000
    );
    if (res.ok) {
      const rows = (await res.json()) as Array<{
        place_id?: number;
        lat: string;
        lon: string;
        display_name: string;
        name?: string;
        address?: Record<string, string>;
      }>;
      if (Array.isArray(rows) && rows.length > 0) {
        const mapped = rows
          .map((row, idx) => {
            const addr = row.address || {};
            const city =
              addr.city ||
              addr.town ||
              addr.village ||
              addr.municipality ||
              addr.county ||
              row.name ||
              '';
            const cleanCity = city || row.display_name.split(',')[0].trim();
            return {
              id: String(row.place_id || `${row.lat}_${row.lon}_${idx}`),
              latitude: parseFloat(row.lat),
              longitude: parseFloat(row.lon),
              displayName: joinParts([cleanCity, addr.state || addr.region, addr.country], lang),
              cityName: cleanCity,
              regionName: addr.state || addr.region || undefined,
              countryName: addr.country || undefined,
            };
          })
          .filter((r) => Number.isFinite(r.latitude) && Number.isFinite(r.longitude));

        const seenCities = new Set<string>();
        return mapped.filter((r) => {
          const key = `${r.cityName.toLowerCase()}|${(r.countryName || '').toLowerCase()}`;
          if (seenCities.has(key)) return false;
          seenCities.add(key);
          return true;
        });
      }
    }
  } catch {}

  // Fallback to Open-Meteo geocoding API
  try {
    const res = await fetchWithTimeout(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=6&language=${lang}&format=json`,
      4500
    );
    if (res.ok) {
      const data = await res.json();
      const results = Array.isArray(data?.results) ? data.results : [];
      return results.map(
        (r: {
          id?: number;
          latitude: number;
          longitude: number;
          name: string;
          admin1?: string;
          country?: string;
        }) => ({
          id: String(r.id || `${r.latitude}_${r.longitude}`),
          latitude: r.latitude,
          longitude: r.longitude,
          displayName: joinParts([r.name, r.admin1, r.country], lang),
          cityName: r.name,
          regionName: r.admin1,
          countryName: r.country,
        })
      );
    }
  } catch {}

  return [];
}

async function getBrowserGpsPosition(forceRefresh: boolean): Promise<{
  pos: GeolocationPosition | null;
  error?: 'denied' | 'timeout' | 'unavailable';
}> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    return { pos: null, error: 'unavailable' };
  }

  const requestPos = (highAccuracy: boolean, timeout: number, maximumAge: number) =>
    new Promise<GeolocationPosition>((resolve, reject) => {
      navigator.geolocation.getCurrentPosition(resolve, reject, {
        enableHighAccuracy: highAccuracy,
        timeout,
        maximumAge,
      });
    });

  try {
    const pos = await requestPos(true, 11000, forceRefresh ? 0 : 60000);
    return { pos };
  } catch (err) {
    const code = (err as GeolocationPositionError | undefined)?.code;
    if (code === 1) {
      return { pos: null, error: 'denied' };
    }
    if (code === 3) {
      // Timeout on GPS fix: quickly retry network-assisted geolocation before falling back to IP
      try {
        const pos = await requestPos(false, 6000, 180000);
        return { pos };
      } catch (err2) {
        const code2 = (err2 as GeolocationPositionError | undefined)?.code;
        return {
          pos: null,
          error: code2 === 1 ? 'denied' : code2 === 3 ? 'timeout' : 'unavailable',
        };
      }
    }
    return { pos: null, error: 'unavailable' };
  }
}

async function canUpgradeCachedToGps(): Promise<boolean> {
  try {
    if (typeof navigator === 'undefined' || !navigator.permissions?.query) return false;
    const status = await navigator.permissions.query({ name: 'geolocation' });
    return status.state === 'granted';
  } catch {
    return false;
  }
}

let inFlightWeatherPromise: Promise<WeatherCondition> | null = null;

export async function fetchLiveWeather(
  lat?: number,
  lon?: number,
  cityName?: string,
  forceRefresh = false,
  options?: { manualOverride?: ManualLocationOverride }
): Promise<WeatherCondition> {
  const hasExplicitCoords = lat !== undefined && lon !== undefined;
  const manualOverride = !hasExplicitCoords ? getManualLocation() : options?.manualOverride || null;

  if (!hasExplicitCoords && !forceRefresh) {
    const cached = getCachedWeather();
    if (cached && Date.now() - cached.fetchedAt < WEATHER_CACHE_TTL) {
      // If cached is IP/default and manual override exists or GPS permission is granted, upgrade automatically
      const shouldUpgradeToGps =
        !manualOverride &&
        (cached.locationSource === 'ip' || cached.locationSource === 'default') &&
        (await canUpgradeCachedToGps());
      const matchesManual =
        !manualOverride ||
        (cached.locationSource === 'manual' &&
          Math.abs(cached.latitude - manualOverride.latitude) < 0.001 &&
          Math.abs(cached.longitude - manualOverride.longitude) < 0.001);

      if (!shouldUpgradeToGps && matchesManual) {
        return cached;
      }
    }
  }

  if (!hasExplicitCoords && inFlightWeatherPromise && !forceRefresh) {
    return inFlightWeatherPromise;
  }

  const runFetch = async (): Promise<WeatherCondition> => {
    try {
      let targetLat = lat;
      let targetLon = lon;
      let targetCityAr = cityName || '';
      let targetCityFr = cityName || '';
      let streetNameAr: string | undefined;
      let streetNameFr: string | undefined;
      let neighborhoodAr: string | undefined;
      let neighborhoodFr: string | undefined;
      let exactLocationAr = cityName || '';
      let exactLocationFr = cityName || '';
      let fullAddressAr: string | undefined;
      let fullAddressFr: string | undefined;
      let regionName: string | undefined;
      let countryName: string | undefined;
      let accuracyMeters: number | undefined;
      let geolocationError: WeatherCondition['geolocationError'];
      let locationSource: WeatherCondition['locationSource'] = hasExplicitCoords
        ? options?.manualOverride
          ? 'manual'
          : 'gps'
        : 'default';

      if (manualOverride && (hasExplicitCoords ? Boolean(options?.manualOverride) : true)) {
        targetLat = manualOverride.latitude;
        targetLon = manualOverride.longitude;
        targetCityAr = manualOverride.cityNameAr;
        targetCityFr = manualOverride.cityNameFr;
        streetNameAr = manualOverride.streetNameAr;
        streetNameFr = manualOverride.streetNameFr;
        neighborhoodAr = manualOverride.neighborhoodAr;
        neighborhoodFr = manualOverride.neighborhoodFr;
        exactLocationAr = manualOverride.exactLocationAr;
        exactLocationFr = manualOverride.exactLocationFr;
        fullAddressAr = manualOverride.fullAddressAr;
        fullAddressFr = manualOverride.fullAddressFr;
        regionName = manualOverride.regionName;
        countryName = manualOverride.countryName;
        locationSource = 'manual';
      }

      // 1. Try high-accuracy browser Geolocation (GPS)
      if (targetLat === undefined || targetLon === undefined) {
        const gps = await getBrowserGpsPosition(forceRefresh);
        if (gps.pos) {
          targetLat = gps.pos.coords.latitude;
          targetLon = gps.pos.coords.longitude;
          if (Number.isFinite(gps.pos.coords.accuracy)) {
            accuracyMeters = Math.max(1, Math.round(gps.pos.coords.accuracy));
          }
          locationSource = 'gps';
        } else {
          geolocationError = gps.error;
        }
      }

      // 2. Fallback to IP Geolocation when browser geolocation is blocked/unavailable
      if (targetLat === undefined || targetLon === undefined) {
        const ipLoc = await fetchIpLocationFallback();
        if (ipLoc) {
          targetLat = ipLoc.lat;
          targetLon = ipLoc.lon;
          targetCityAr = ipLoc.city;
          targetCityFr = ipLoc.city;
          exactLocationAr = ipLoc.city;
          exactLocationFr = ipLoc.city;
          regionName = ipLoc.region;
          countryName = ipLoc.country;
          locationSource = 'ip';
        }
      }

      // 3. Final fallback to Rabat, Morocco
      if (targetLat === undefined || targetLon === undefined) {
        targetLat = DEFAULT_LAT;
        targetLon = DEFAULT_LON;
        targetCityAr = 'الرباط';
        targetCityFr = 'Rabat';
        exactLocationAr = 'الرباط';
        exactLocationFr = 'Rabat';
        fullAddressAr = 'الرباط، المغرب';
        fullAddressFr = 'Rabat, Maroc';
        countryName = 'المغرب';
        locationSource = 'default';
      }

      // 4. Fetch Open-Meteo weather & exact reverse-geocoded street/neighborhood/city in parallel
      const weatherUrl = `https://api.open-meteo.com/v1/forecast?latitude=${targetLat}&longitude=${targetLon}&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,wind_speed_10m&timezone=auto`;

      const needReverseGeo =
        !cityName &&
        locationSource !== 'default' &&
        (locationSource !== 'manual' || !exactLocationAr);

      const [weatherRes, geoNames] = await Promise.all([
        fetchWithTimeout(weatherUrl, 6500),
        needReverseGeo ? reverseGeocodeExactLocation(targetLat, targetLon) : Promise.resolve(null),
      ]);

      if (!weatherRes.ok) throw new Error('Weather fetch failed');
      const data = await weatherRes.json();
      const cur = data.current;
      if (!cur) throw new Error('No current weather payload');

      if (geoNames) {
        targetCityAr = geoNames.cityAr || targetCityAr;
        targetCityFr = geoNames.cityFr || targetCityFr;
        streetNameAr = geoNames.streetAr || streetNameAr;
        streetNameFr = geoNames.streetFr || streetNameFr;
        neighborhoodAr = geoNames.neighborhoodAr || neighborhoodAr;
        neighborhoodFr = geoNames.neighborhoodFr || neighborhoodFr;
        exactLocationAr = geoNames.exactAr || targetCityAr || exactLocationAr;
        exactLocationFr = geoNames.exactFr || targetCityFr || exactLocationFr;
        fullAddressAr = geoNames.fullAr || fullAddressAr;
        fullAddressFr = geoNames.fullFr || fullAddressFr;
        regionName = geoNames.region || regionName;
        countryName = geoNames.country || countryName;
      }

      if (!targetCityAr && !targetCityFr) {
        const coordsLabel = `${targetLat.toFixed(4)}°, ${targetLon.toFixed(4)}°`;
        targetCityAr = coordsLabel;
        targetCityFr = coordsLabel;
      }
      if (!exactLocationAr) exactLocationAr = targetCityAr || targetCityFr;
      if (!exactLocationFr) exactLocationFr = targetCityFr || targetCityAr;

      const decoded = decodeWmoWeatherCode(cur.weather_code ?? 0, cur.is_day !== 0);
      const windSpeed = Number((cur.wind_speed_10m ?? 10).toFixed(1));
      const effectiveIcon =
        decoded.icon === 'sun' && windSpeed >= 35 ? 'wind' : decoded.icon;

      const result: WeatherCondition = {
        temperature: Number((cur.temperature_2m ?? 22).toFixed(1)),
        apparentTemperature: Number((cur.apparent_temperature ?? 22).toFixed(1)),
        weatherCode: cur.weather_code ?? 0,
        humidity: Math.round(cur.relative_humidity_2m ?? 60),
        windSpeed,
        isDay: cur.is_day !== 0,
        conditionLabelAr: decoded.ar,
        conditionLabelFr: decoded.fr,
        iconName: effectiveIcon,
        cityName: exactLocationAr || targetCityAr || targetCityFr,
        cityNameAr: targetCityAr || targetCityFr,
        cityNameFr: targetCityFr || targetCityAr,
        streetNameAr,
        streetNameFr,
        neighborhoodAr,
        neighborhoodFr,
        exactLocationAr,
        exactLocationFr,
        fullAddressAr,
        fullAddressFr,
        regionName,
        countryName,
        latitude: Number(targetLat.toFixed(5)),
        longitude: Number(targetLon.toFixed(5)),
        accuracyMeters,
        locationSource,
        geolocationError,
        fetchedAt: Date.now(),
      };

      try {
        localStorage.setItem(WEATHER_CACHE_KEY, JSON.stringify(result));
      } catch {}

      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent(WEATHER_UPDATED_EVENT, { detail: result }));
      }

      return result;
    } catch {
      const cached = getCachedWeather();
      if (cached) return cached;
      return DEFAULT_WEATHER;
    }
  };

  if (!hasExplicitCoords) {
    inFlightWeatherPromise = runFetch().finally(() => {
      inFlightWeatherPromise = null;
    });
    return inFlightWeatherPromise;
  }

  return runFetch();
}

export function useLiveWeather() {
  const [weather, setWeather] = useState<WeatherCondition | null>(() => getCachedWeather());
  const [isRefreshing, setIsRefreshing] = useState(false);

  const refreshWeather = useCallback(async (force = false) => {
    setIsRefreshing(true);
    try {
      const next = await fetchLiveWeather(undefined, undefined, undefined, force);
      setWeather(next);
      return next;
    } finally {
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    fetchLiveWeather().then((w) => {
      if (mounted && w) setWeather(w);
    });

    const handleSync = (e: Event) => {
      const custom = e as CustomEvent<WeatherCondition>;
      if (custom.detail && mounted) {
        setWeather(custom.detail);
      }
    };

    const interval = window.setInterval(() => {
      fetchLiveWeather(undefined, undefined, undefined, false).then((w) => {
        if (mounted && w) setWeather(w);
      });
    }, WEATHER_CACHE_TTL);

    window.addEventListener(WEATHER_UPDATED_EVENT, handleSync);
    return () => {
      mounted = false;
      window.clearInterval(interval);
      window.removeEventListener(WEATHER_UPDATED_EVENT, handleSync);
    };
  }, []);

  return { weather, isRefreshing, refreshWeather };
}
