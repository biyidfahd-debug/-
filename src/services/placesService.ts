import {
  DEFAULT_SAVED_PLACES,
  SavedPlace,
  SavedPlaceCategory,
  STORAGE_KEYS_NEW,
  loadStored,
  saveStored,
} from '../types/newFeatures';

export const PLACES_UPDATED_EVENT = 'mizaniyati:places-updated';

export function loadSavedPlaces(): SavedPlace[] {
  const stored = loadStored<SavedPlace[] | null>(STORAGE_KEYS_NEW.savedPlaces, null);
  if (Array.isArray(stored) && stored.length > 0) {
    return stored;
  }
  return DEFAULT_SAVED_PLACES;
}

export function saveSavedPlaces(places: SavedPlace[]): void {
  saveStored(STORAGE_KEYS_NEW.savedPlaces, places);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(PLACES_UPDATED_EVENT, { detail: places }));
  }
}

export function upsertSavedPlace(input: {
  id?: string;
  name: string;
  category: SavedPlaceCategory;
  address?: string;
  lat?: number;
  lng?: number;
  defaultItemId?: string;
  defaultNature?: string;
}): SavedPlace[] {
  const current = loadSavedPlaces();
  const cleanName = input.name.trim();
  if (!cleanName) return current;

  const existingIdx = input.id
    ? current.findIndex((p) => p.id === input.id)
    : current.findIndex((p) => p.name.trim().toLowerCase() === cleanName.toLowerCase());

  let next: SavedPlace[];
  if (existingIdx >= 0) {
    next = current.map((p, idx) =>
      idx === existingIdx
        ? {
            ...p,
            name: cleanName,
            category: input.category,
            address: input.address?.trim() || p.address,
            lat: typeof input.lat === 'number' && Number.isFinite(input.lat) ? input.lat : p.lat,
            lng: typeof input.lng === 'number' && Number.isFinite(input.lng) ? input.lng : p.lng,
            defaultItemId: input.defaultItemId ?? p.defaultItemId,
            defaultNature: input.defaultNature ?? p.defaultNature,
          }
        : p
    );
  } else {
    const newPlace: SavedPlace = {
      id: `place-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: cleanName,
      category: input.category,
      address: input.address?.trim() || undefined,
      lat: typeof input.lat === 'number' && Number.isFinite(input.lat) ? input.lat : undefined,
      lng: typeof input.lng === 'number' && Number.isFinite(input.lng) ? input.lng : undefined,
      defaultItemId: input.defaultItemId || undefined,
      defaultNature: input.defaultNature || undefined,
      usageCount: 0,
      createdAt: Date.now(),
    };
    next = [newPlace, ...current];
  }

  saveSavedPlaces(next);
  return next;
}

export function deleteSavedPlace(placeId: string): SavedPlace[] {
  const next = loadSavedPlaces().filter((p) => p.id !== placeId);
  saveSavedPlaces(next);
  return next;
}

export function markSavedPlaceUsed(placeId: string): SavedPlace[] {
  const current = loadSavedPlaces();
  const next = current.map((p) =>
    p.id === placeId ? { ...p, usageCount: (p.usageCount || 0) + 1 } : p
  );
  saveSavedPlaces(next);
  return next;
}
