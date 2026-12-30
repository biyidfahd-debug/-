import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  X,
  Check,
  Sparkles,
  Pencil,
  Trash2,
  ImageDown,
  Eye,
  Copy,
  ShoppingBag,
  MapPin,
  Plus,
  Share2,
  PenLine,
} from 'lucide-react';
import {
  ShoppingListItem,
  FrequentGroceryItem,
  SavedPlace,
  GROCERY_CATEGORY_LABELS,
  detectShoppingCategory,
  detectSmartPlaceForGrocery,
} from '../types/newFeatures';
import { Language } from '../i18n/translations';
import {
  formatMAD,
  formatToDateStr,
  parseExpenseAmountInput,
  toWesternDigits,
} from '../utils/budgetUtils';
import { renderShoppingListToPng, downloadShoppingPng } from '../utils/shoppingImageExport';
import { playTapSound } from '../services/audioService';

export interface ParsedMemoEntry {
  name: string;
  quantity: string;
  estimatedPrice: number;
  category: ShoppingListItem['category'];
  placeId?: string;
  placeName: string;
}

const CATEGORY_EMOJI: Record<ShoppingListItem['category'], string> = {
  vegetables: '🥬',
  meat: '🥩',
  groceries: '🥖',
  household: '🧴',
};

function normalizeDigits(raw: string): string {
  return toWesternDigits(raw).replace(/،/g, ',');
}

/**
 * Intelligently parses natural single-line or multi-line Moroccan Arabic / French grocery notes
 * e.g. "مطيشة 2 كغ 14، خبز 5، دجاج 65 درهم\nحليب 1 لتر 10"
 */
export function parseSmartMemoText(
  rawText: string,
  savedPlaces: SavedPlace[],
  frequentGroceries: FrequentGroceryItem[]
): ParsedMemoEntry[] {
  const normalized = normalizeDigits(rawText);
  const chunks = normalized
    .split(/[\n,;+]+/)
    .map((c) => c.trim())
    .filter((c) => c.length > 0);

  const results: ParsedMemoEntry[] = [];

  for (const chunk of chunks) {
    let working = chunk;
    let extractedPrice = 0;
    let extractedQty = '';

    // 1. Explicit currency price first (e.g. "14 درهم", "14 د.م", "14 dh", "14 mad")
    const explicitPriceRe = /(\d+(?:\.\d{1,2})?)\s*(?:د\.م|درهم|دراهم|dh|dhs|mad)\b/i;
    const explicitPriceMatch = working.match(explicitPriceRe);
    if (explicitPriceMatch) {
      extractedPrice = Number(Number(explicitPriceMatch[1]).toFixed(2)) || 0;
      working = working.replace(explicitPriceMatch[0], ' ').trim();
    }

    // 2. Explicit quantity with unit (e.g. "2 كغ", "1.5 كيلو", "500 غ", "2 لتر", "3 علب", "2 kg", "3x")
    const qtyUnitRe =
      /(\d+(?:\.\d{1,2})?)\s*(?:كغ|كيلو|كيلوغرام|غرام|غ|لتر|ل|مل|حبة|حبات|علبة|علب|ربطة|ربطات|قارورة|قارورات|كيس|أكياس|قطعة|قطع|kg|g|gr|l|ml|pcs|boite|boites|pack|packs)\b/i;
    const qtyUnitMatch = working.match(qtyUnitRe);
    if (qtyUnitMatch) {
      extractedQty = qtyUnitMatch[0].trim();
      working = working.replace(qtyUnitMatch[0], ' ').trim();
    } else {
      // Fractional Arabic phrases ("نصف كيلو", "نص كيلو", "ربع كيلو")
      const fracQtyRe = /(?:نصف|نص|ربع)\s*(?:كغ|كيلو|لتر)/i;
      const fracMatch = working.match(fracQtyRe);
      if (fracMatch) {
        extractedQty = fracMatch[0].trim();
        working = working.replace(fracMatch[0], ' ').trim();
      } else {
        // Multiplier prefix/suffix like "x3" or "3x"
        const multRe = /(?:^|\s)(?:x\s*(\d+)|(\d+)\s*x)(?:\s|$)/i;
        const multMatch = working.match(multRe);
        if (multMatch) {
          const count = multMatch[1] || multMatch[2];
          extractedQty = count;
          working = working.replace(multMatch[0], ' ').trim();
        }
      }
    }

    // 3. Remaining standalone number -> treat as estimated price if price wasn't explicitly set
    if (extractedPrice === 0) {
      const bareNumbers = [...working.matchAll(/(?:^|\s)(\d+(?:\.\d{1,2})?)(?=\s|$)/g)];
      if (bareNumbers.length > 0) {
        const lastNum = bareNumbers[bareNumbers.length - 1];
        const val = Number(Number(lastNum[1]).toFixed(2));
        if (Number.isFinite(val) && val > 0) {
          extractedPrice = val;
          const idx = lastNum.index ?? 0;
          working =
            (working.slice(0, idx) + ' ' + working.slice(idx + lastNum[0].length)).trim();
        }
      }
    }

    const cleanName = working
      .replace(/^[-•*·\s]+|[-•*·\s]+$/g, '')
      .replace(/\s{2,}/g, ' ')
      .trim();

    if (!cleanName) continue;

    // Look up learned defaults from frequentGroceries if user omitted price or quantity
    const freqMatch = frequentGroceries.find(
      (fg) => fg.name.trim().toLowerCase() === cleanName.toLowerCase()
    );

    const category = freqMatch?.category || detectShoppingCategory(cleanName);
    const smartPlace = detectSmartPlaceForGrocery(cleanName, category, savedPlaces, frequentGroceries);

    results.push({
      name: cleanName,
      quantity: extractedQty || freqMatch?.defaultQuantity || '1',
      estimatedPrice: extractedPrice > 0 ? extractedPrice : freqMatch?.lastPrice || 0,
      category,
      placeId: freqMatch?.preferredPlaceId || smartPlace.placeId,
      placeName: freqMatch?.preferredPlaceName || smartPlace.placeName,
    });
  }

  return results;
}

interface ZoomedShoppingMemoModalProps {
  isOpen: boolean;
  onClose: () => void;
  lang: Language;
  items: ShoppingListItem[];
  savedPlaces: SavedPlace[];
  frequentGroceries: FrequentGroceryItem[];
  allEstimatedTotal: number;
  effectiveCheckoutAmount: number;
  checkedCount: number;
  removingIds: Set<string>;
  recentAddedId: string | null;
  recentPickedId: string | null;
  memoCue: { kind: 'pen' | 'eraser' | 'stamp'; key: number } | null;
  resolveItemDestination: (it: ShoppingListItem) => {
    placeId?: string;
    placeName: string;
    place?: SavedPlace;
  };
  onAddEntries: (entries: ParsedMemoEntry[], mode: 'smart' | 'manual') => void;
  onQuickAddFrequent: (fg: FrequentGroceryItem) => void;
  onTogglePick: (id: string) => void;
  onDeleteItem: (id: string) => void;
  onUpdateItem: (
    id: string,
    patch: {
      name: string;
      quantity: string;
      estimatedPrice: number;
      category: ShoppingListItem['category'];
      placeId?: string;
      placeName?: string;
    }
  ) => void;
  onCopyList: () => void;
  onCheckoutBasket: () => void;
  onImageSavedToast?: (msg: string) => void;
}

export const ZoomedShoppingMemoModal: React.FC<ZoomedShoppingMemoModalProps> = ({
  isOpen,
  onClose,
  lang,
  items,
  savedPlaces,
  frequentGroceries,
  allEstimatedTotal,
  effectiveCheckoutAmount,
  checkedCount,
  removingIds,
  recentAddedId,
  recentPickedId,
  memoCue,
  resolveItemDestination,
  onAddEntries,
  onQuickAddFrequent,
  onTogglePick,
  onDeleteItem,
  onUpdateItem,
  onCopyList,
  onCheckoutBasket,
  onImageSavedToast,
}) => {
  const isAr = lang === 'ar';

  const [entryMode, setEntryMode] = useState<'smart' | 'manual'>('smart');
  const [smartText, setSmartText] = useState('');

  // Manual entry state
  const [manualName, setManualName] = useState('');
  const [manualPrice, setManualPrice] = useState('');
  const [manualQty, setManualQty] = useState('1');
  const [manualCategory, setManualCategory] = useState<'auto' | ShoppingListItem['category']>('auto');
  const [manualPlaceId, setManualPlaceId] = useState<string>('auto');

  // Inline Edit inside zoomed memo
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editQty, setEditQty] = useState('');
  const [editPrice, setEditPrice] = useState('');
  const [editCategory, setEditCategory] = useState<ShoppingListItem['category']>('groceries');
  const [editPlaceId, setEditPlaceId] = useState<string>('auto');

  // Image Export & Live Preview state
  const [isExportingPng, setIsExportingPng] = useState(false);
  const [previewPngUrl, setPreviewPngUrl] = useState<string | null>(null);
  const [previewBlob, setPreviewBlob] = useState<Blob | null>(null);
  const [localStatus, setLocalStatus] = useState<string | null>(null);

  const smartInputRef = useRef<HTMLTextAreaElement | null>(null);
  const manualInputRef = useRef<HTMLInputElement | null>(null);
  const statusTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (statusTimerRef.current !== null) window.clearTimeout(statusTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!isOpen) {
      setPreviewPngUrl(null);
      setPreviewBlob(null);
      setEditingId(null);
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const flashLocalStatus = (msg: string) => {
    setLocalStatus(msg);
    if (statusTimerRef.current !== null) window.clearTimeout(statusTimerRef.current);
    statusTimerRef.current = window.setTimeout(() => {
      setLocalStatus((prev) => (prev === msg ? null : prev));
      statusTimerRef.current = null;
    }, 2600);
  };

  const smartPreviewEntries = useMemo(
    () => parseSmartMemoText(smartText, savedPlaces, frequentGroceries),
    [smartText, savedPlaces, frequentGroceries]
  );

  const detectedManualCategory: ShoppingListItem['category'] =
    manualCategory === 'auto' ? detectShoppingCategory(manualName) : manualCategory;

  const smartManualPlace = useMemo(
    () =>
      detectSmartPlaceForGrocery(
        manualName,
        detectedManualCategory,
        savedPlaces,
        frequentGroceries
      ),
    [manualName, detectedManualCategory, savedPlaces, frequentGroceries]
  );

  // Build resolved items snapshot for PNG export so destinations are always present
  const resolvedItemsForExport = useMemo(
    () =>
      items.map((it) => {
        const dest = resolveItemDestination(it);
        return { ...it, placeId: dest.placeId, placeName: dest.placeName };
      }),
    [items, resolveItemDestination]
  );

  if (!isOpen) return null;

  const handleSmartSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (smartPreviewEntries.length === 0) return;
    playTapSound();
    onAddEntries(smartPreviewEntries, 'smart');
    setSmartText('');
    flashLocalStatus(
      isAr
        ? `تم تسجيل ${smartPreviewEntries.length} صنف بذكاء في المذكرة`
        : `${smartPreviewEntries.length} article(s) ajoutés intelligemment`
    );
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = manualName.trim();
    if (!trimmed) return;
    playTapSound();
    const parsed = parseExpenseAmountInput(manualPrice);
    const safePrice = parsed !== null && parsed > 0 ? Number(parsed.toFixed(2)) : 0;
    const safeQty = manualQty.trim() || '1';
    const selectedSaved =
      manualPlaceId !== 'auto' ? savedPlaces.find((p) => p.id === manualPlaceId) : undefined;

    onAddEntries(
      [
        {
          name: trimmed,
          quantity: safeQty,
          estimatedPrice: safePrice,
          category: detectedManualCategory,
          placeId: selectedSaved?.id ?? smartManualPlace.placeId,
          placeName: selectedSaved?.name ?? smartManualPlace.placeName,
        },
      ],
      'manual'
    );

    setManualName('');
    setManualPrice('');
    setManualQty('1');
    setManualCategory('auto');
    setManualPlaceId('auto');
    flashLocalStatus(
      isAr ? `تمت إضافة «${trimmed}» يدوياً إلى المذكرة` : `« ${trimmed} » ajouté au mémo`
    );
  };

  const handleStartEdit = (it: ShoppingListItem) => {
    playTapSound();
    const dest = resolveItemDestination(it);
    setEditingId(it.id);
    setEditName(it.name);
    setEditQty(it.quantity);
    setEditPrice(it.estimatedPrice > 0 ? String(it.estimatedPrice) : '');
    setEditCategory(it.category || 'groceries');
    setEditPlaceId(dest.placeId || 'auto');
  };

  const handleSaveEdit = (id: string) => {
    const trimmed = editName.trim();
    if (!trimmed) return;
    playTapSound();
    const parsed = parseExpenseAmountInput(editPrice);
    const safePrice = parsed !== null && parsed > 0 ? Number(parsed.toFixed(2)) : 0;
    const safeQty = editQty.trim() || '1';

    let finalPlaceId: string | undefined;
    let finalPlaceName: string | undefined;
    if (editPlaceId !== 'auto') {
      const sp = savedPlaces.find((p) => p.id === editPlaceId);
      if (sp) {
        finalPlaceId = sp.id;
        finalPlaceName = sp.name;
      }
    }
    if (!finalPlaceName) {
      const smart = detectSmartPlaceForGrocery(
        trimmed,
        editCategory,
        savedPlaces,
        frequentGroceries
      );
      finalPlaceId = smart.placeId;
      finalPlaceName = smart.placeName;
    }

    onUpdateItem(id, {
      name: trimmed,
      quantity: safeQty,
      estimatedPrice: safePrice,
      category: editCategory,
      placeId: finalPlaceId,
      placeName: finalPlaceName,
    });
    setEditingId(null);
    flashLocalStatus(isAr ? 'تم تحديث السطر في المذكرة' : 'Ligne mise à jour');
  };

  const handleDownloadImage = async () => {
    if (resolvedItemsForExport.length === 0) return;
    playTapSound();
    setIsExportingPng(true);
    try {
      const ok = await downloadShoppingPng(resolvedItemsForExport, lang);
      if (ok) {
        const msg = isAr
          ? 'تم حفظ صورة لائحة التقدية بنجاح (PNG)'
          : 'Image de la liste enregistrée (PNG)';
        flashLocalStatus(msg);
        onImageSavedToast?.(msg);
      }
    } finally {
      setIsExportingPng(false);
    }
  };

  const handleToggleImagePreview = async () => {
    if (previewPngUrl) {
      setPreviewPngUrl(null);
      setPreviewBlob(null);
      return;
    }
    if (resolvedItemsForExport.length === 0) return;
    playTapSound();
    setIsExportingPng(true);
    try {
      const { dataUrl, blob } = await renderShoppingListToPng(resolvedItemsForExport, lang);
      if (dataUrl) {
        setPreviewPngUrl(dataUrl);
        setPreviewBlob(blob);
      }
    } finally {
      setIsExportingPng(false);
    }
  };

  const handleShareImage = async () => {
    if (!previewBlob) return;
    playTapSound();
    const filename = `tasawuq_memo_${formatToDateStr(new Date())}.png`;
    try {
      if (typeof navigator !== 'undefined' && navigator.share && typeof File !== 'undefined') {
        const file = new File([previewBlob], filename, { type: 'image/png' });
        if (!navigator.canShare || navigator.canShare({ files: [file] })) {
          await navigator.share({
            files: [file],
            title: isAr ? 'لائحة التقدية' : 'Liste de courses',
          });
          return;
        }
      }
    } catch {
      // Fall back to direct download if share dismissed or unsupported
    }
    await handleDownloadImage();
  };

  const todayStr = formatToDateStr(new Date());

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isAr ? 'مذكرة التقدية التفاعلية المكبّرة' : 'Mémo courses agrandi'}
      className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-5"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="basket-item-enter w-full max-w-2xl max-h-[92vh] rounded-3xl bg-[#FFFDF7] dark:bg-[#1A202C] text-slate-900 dark:text-slate-100 border-2 border-amber-200/90 dark:border-slate-700 shadow-2xl overflow-hidden flex flex-col">
        {/* Spiral Notebook Rings Top Edge */}
        <div
          aria-hidden="true"
          className="flex items-center justify-around px-6 pt-2.5 pb-2 bg-amber-100/85 dark:bg-slate-800 border-b border-amber-200/90 dark:border-slate-700 shrink-0"
        >
          {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((ring) => (
            <span
              key={ring}
              className="w-4 h-2.5 rounded-full bg-slate-400/85 dark:bg-slate-500 shadow-inner border border-slate-500/45"
            />
          ))}
        </div>

        {/* Zoomed Memo Header Bar */}
        <div className="px-4 py-3 bg-[#FFFBF0] dark:bg-[#161C26] border-b border-sky-200/75 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="text-sm sm:text-base font-black text-slate-900 dark:text-amber-200 truncate">
              {isAr ? 'مذكرة التقدية التفاعلية' : 'Mémo courses interactif'}
            </span>
            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
              · {todayStr}
            </span>
            {memoCue?.kind === 'pen' && (
              <span
                key={`zpen-${memoCue.key}`}
                aria-hidden="true"
                className="memo-pen-scribble text-sm"
              >
                ✏️
              </span>
            )}
            {memoCue?.kind === 'eraser' && (
              <span
                key={`zeraser-${memoCue.key}`}
                aria-hidden="true"
                className="memo-eraser-rub text-sm"
              >
                🧹
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
            <button
              type="button"
              onClick={handleToggleImagePreview}
              disabled={items.length === 0 || isExportingPng}
              className={`tactile-touch min-h-[38px] px-2.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-40 whitespace-nowrap ${
                previewPngUrl
                  ? 'bg-teal-700 border-teal-700 text-white'
                  : 'bg-white dark:bg-slate-800 border-amber-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:border-teal-500'
              }`}
            >
              <Eye className="w-3.5 h-3.5 shrink-0" />
              <span>
                {previewPngUrl
                  ? isAr
                    ? 'العودة للمذكرة'
                    : 'Retour mémo'
                  : isAr
                  ? 'معاينة الصورة'
                  : 'Aperçu PNG'}
              </span>
            </button>

            <button
              type="button"
              onClick={handleDownloadImage}
              disabled={items.length === 0 || isExportingPng}
              className="tactile-touch min-h-[38px] px-3 rounded-xl bg-teal-700 hover:bg-teal-600 disabled:opacity-40 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
            >
              <ImageDown className="w-3.5 h-3.5 shrink-0" />
              <span>{isAr ? 'حفظ صورة' : 'Enregistrer PNG'}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label={isAr ? 'إغلاق المذكرة المكبّرة' : 'Fermer'}
              className="tactile-touch w-9 h-9 rounded-xl bg-amber-100/80 dark:bg-slate-800 hover:bg-rose-100 dark:hover:bg-rose-950/60 text-slate-700 dark:text-slate-200 hover:text-rose-600 flex items-center justify-center transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Status Feedback Toast inside Modal */}
        {localStatus && (
          <div
            role="status"
            className="px-4 py-2 bg-emerald-50 dark:bg-emerald-950/50 border-b border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200 text-xs font-bold flex items-center justify-between gap-2 shrink-0"
          >
            <span>{localStatus}</span>
            <button
              type="button"
              onClick={() => setLocalStatus(null)}
              aria-label={isAr ? 'إغلاق' : 'Fermer'}
              className="cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* PNG Image Preview Mode OR Interactive Memo + Smart/Manual Recorder */}
        {previewPngUrl ? (
          <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-100 dark:bg-slate-900/70 flex flex-col items-center">
            <img
              src={previewPngUrl}
              alt={isAr ? 'معاينة صورة لائحة التقدية' : 'Aperçu image liste de courses'}
              className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-700 shadow-lg"
            />
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={handleDownloadImage}
                className="tactile-touch min-h-[44px] px-4 rounded-xl bg-teal-700 hover:bg-teal-600 text-white text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer"
              >
                <ImageDown className="w-4 h-4" />
                <span>{isAr ? 'تنزيل الصورة على الجهاز (PNG)' : 'Télécharger PNG'}</span>
              </button>
              <button
                type="button"
                onClick={handleShareImage}
                className="tactile-touch min-h-[44px] px-4 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-teal-500 text-slate-800 dark:text-slate-100 text-xs sm:text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
              >
                <Share2 className="w-4 h-4 text-teal-700 dark:text-emerald-400" />
                <span>{isAr ? 'مشاركة الصورة' : 'Partager'}</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto flex flex-col">
            {/* Smart / Manual Registration Panel Right Inside the Memo */}
            <div className="p-3.5 sm:p-4 bg-amber-50/70 dark:bg-slate-900/60 border-b border-amber-200/80 dark:border-slate-700 space-y-2.5 shrink-0">
              {/* Mode Segmented Control */}
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-amber-100/90 dark:bg-slate-800">
                  <button
                    type="button"
                    onClick={() => {
                      playTapSound();
                      setEntryMode('smart');
                      window.requestAnimationFrame(() => smartInputRef.current?.focus());
                    }}
                    className={`min-h-[36px] px-3 rounded-lg text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                      entryMode === 'smart'
                        ? 'bg-teal-700 text-white shadow-2xs'
                        : 'text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5 shrink-0" />
                    <span>{isAr ? 'تسجيل ذكي' : 'Saisie intelligente'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      playTapSound();
                      setEntryMode('manual');
                      window.requestAnimationFrame(() => manualInputRef.current?.focus());
                    }}
                    className={`min-h-[36px] px-3 rounded-lg text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                      entryMode === 'manual'
                        ? 'bg-teal-700 text-white shadow-2xs'
                        : 'text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
                    }`}
                  >
                    <PenLine className="w-3.5 h-3.5 shrink-0" />
                    <span>{isAr ? 'تسجيل يدوي' : 'Saisie manuelle'}</span>
                  </button>
                </div>

                <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                  {entryMode === 'smart'
                    ? isAr
                      ? 'اكتب بحرية (الاسم، الكمية، الثمن) وسنربط الفئة والمكان تلقائياً'
                      : 'Tapez librement (article, qté, prix) — liaison auto'
                    : isAr
                    ? 'أدخل تفاصيل المشترى بدقة'
                    : 'Saisissez chaque champ manuellement'}
                </span>
              </div>

              {entryMode === 'smart' ? (
                <form onSubmit={handleSmartSubmit} className="space-y-2">
                  <div className="flex flex-col sm:flex-row gap-2">
                    <textarea
                      ref={smartInputRef}
                      rows={2}
                      value={smartText}
                      onChange={(e) => setSmartText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          handleSmartSubmit(e);
                        }
                      }}
                      placeholder={
                        isAr
                          ? 'مثال: مطيشة 2 كغ 14، خبز 5، دجاج 65، حليب 10 (أو سطر لكل مشترى)'
                          : 'Ex : Tomates 2 kg 14, Pain 5, Poulet 65, Lait 10'
                      }
                      className="flex-1 px-3 py-2 rounded-xl border border-amber-300/90 dark:border-slate-700 bg-white dark:bg-[#111827] text-xs sm:text-sm font-bold text-slate-900 dark:text-white placeholder-slate-400 outline-none focus:ring-2 focus:ring-teal-600 resize-none"
                    />
                    <button
                      type="submit"
                      disabled={smartPreviewEntries.length === 0}
                      className="tactile-touch sm:w-40 min-h-[44px] px-4 rounded-xl bg-teal-700 hover:bg-teal-600 disabled:opacity-40 text-white text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors shrink-0 whitespace-nowrap"
                    >
                      <Sparkles className="w-4 h-4 shrink-0" />
                      <span>
                        {smartPreviewEntries.length > 1
                          ? isAr
                            ? `تسجيل (${smartPreviewEntries.length})`
                            : `Ajouter (${smartPreviewEntries.length})`
                          : isAr
                          ? 'تسجيل ذكي'
                          : 'Ajout malin'}
                      </span>
                    </button>
                  </div>

                  {/* Live Smart Parsed Preview */}
                  {smartPreviewEntries.length > 0 && (
                    <div className="rounded-xl bg-white/90 dark:bg-slate-800/80 border border-teal-200 dark:border-teal-800/60 px-3 py-2 space-y-1">
                      <p className="text-[10.5px] font-extrabold text-teal-800 dark:text-emerald-300">
                        {isAr
                          ? `معاينة التحليل الذكي (${smartPreviewEntries.length}):`
                          : `Aperçu intelligent (${smartPreviewEntries.length}) :`}
                      </p>
                      <div className="divide-y divide-slate-200/70 dark:divide-slate-700/70">
                        {smartPreviewEntries.map((entry, idx) => (
                          <div
                            key={`${entry.name}-${idx}`}
                            className="py-1 flex flex-wrap items-center justify-between gap-2 text-[11.5px]"
                          >
                            <span className="font-extrabold text-slate-900 dark:text-white">
                              {CATEGORY_EMOJI[entry.category]} {entry.name}{' '}
                              <span className="font-normal text-slate-500 dark:text-slate-400">
                                ({entry.quantity})
                              </span>
                            </span>
                            <span className="font-mono tabular-nums font-bold text-teal-700 dark:text-emerald-400">
                              {entry.placeName} ·{' '}
                              {entry.estimatedPrice > 0
                                ? formatMAD(entry.estimatedPrice, lang)
                                : isAr
                                ? 'بدون ثمن'
                                : '—'}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Quick 1-Tap Frequent Suggestions inside Smart Mode */}
                  {frequentGroceries.length > 0 && (
                    <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-0.5">
                      <span className="text-[10.5px] font-bold text-slate-500 dark:text-slate-400 shrink-0">
                        {isAr ? 'مقترحات سريعة:' : 'Suggestions :'}
                      </span>
                      {frequentGroceries.slice(0, 6).map((fg) => (
                        <button
                          key={fg.id}
                          type="button"
                          onClick={() => onQuickAddFrequent(fg)}
                          className="tactile-touch min-h-[34px] px-2.5 rounded-lg bg-white dark:bg-slate-800 border border-amber-200 dark:border-slate-700 hover:border-teal-500 text-[11px] font-bold text-slate-800 dark:text-slate-200 shrink-0 whitespace-nowrap cursor-pointer"
                        >
                          + {fg.name}
                          {fg.lastPrice > 0 ? ` · ${fg.lastPrice}` : ''}
                        </button>
                      ))}
                    </div>
                  )}
                </form>
              ) : (
                <form onSubmit={handleManualSubmit} className="space-y-2">
                  <div className="grid grid-cols-12 gap-2">
                    <div className="col-span-12 sm:col-span-5 relative">
                      <span
                        aria-hidden="true"
                        className="absolute top-1/2 -translate-y-1/2 start-3 text-sm pointer-events-none"
                      >
                        {CATEGORY_EMOJI[detectedManualCategory]}
                      </span>
                      <input
                        ref={manualInputRef}
                        type="text"
                        value={manualName}
                        onChange={(e) => setManualName(e.target.value)}
                        placeholder={isAr ? 'اسم المشترى...' : 'Nom de l’article...'}
                        className="w-full min-h-[42px] ps-9 pe-3 rounded-xl border border-amber-300/90 dark:border-slate-700 bg-white dark:bg-[#111827] text-xs sm:text-sm font-bold text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-teal-600"
                      />
                    </div>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={manualPrice}
                      onChange={(e) => setManualPrice(e.target.value)}
                      placeholder={isAr ? 'الثمن (د.م)' : 'Prix'}
                      className="col-span-4 sm:col-span-2 min-h-[42px] px-2.5 rounded-xl border border-amber-300/90 dark:border-slate-700 bg-white dark:bg-[#111827] text-xs font-mono tabular-nums font-bold text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-teal-600"
                    />
                    <input
                      type="text"
                      value={manualQty}
                      onChange={(e) => setManualQty(e.target.value)}
                      placeholder={isAr ? 'الكمية' : 'Qté'}
                      className="col-span-4 sm:col-span-2 min-h-[42px] px-2.5 rounded-xl border border-amber-300/90 dark:border-slate-700 bg-white dark:bg-[#111827] text-xs font-bold text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-teal-600"
                    />
                    <button
                      type="submit"
                      disabled={!manualName.trim()}
                      className="tactile-touch col-span-4 sm:col-span-3 min-h-[42px] px-3 rounded-xl bg-teal-700 hover:bg-teal-600 disabled:opacity-40 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
                    >
                      <Plus className="w-4 h-4 shrink-0" />
                      <span>{isAr ? 'إضافة' : 'Ajouter'}</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                    <select
                      value={manualPlaceId}
                      onChange={(e) => setManualPlaceId(e.target.value)}
                      aria-label={isAr ? 'وجهة الشراء' : 'Lieu'}
                      className="sm:col-span-7 min-h-[38px] px-2.5 rounded-xl border border-amber-300/90 dark:border-slate-700 bg-white dark:bg-[#111827] text-xs font-bold text-slate-900 dark:text-white outline-none"
                    >
                      <option value="auto">
                        {isAr
                          ? `وجهة تلقائية: ${smartManualPlace.placeName}`
                          : `Lieu auto : ${smartManualPlace.placeName}`}
                      </option>
                      {savedPlaces.map((pl) => (
                        <option key={pl.id} value={pl.id}>
                          {pl.name}
                        </option>
                      ))}
                    </select>
                    <select
                      value={manualCategory}
                      onChange={(e) =>
                        setManualCategory(e.target.value as 'auto' | ShoppingListItem['category'])
                      }
                      aria-label={isAr ? 'الفئة' : 'Catégorie'}
                      className="sm:col-span-5 min-h-[38px] px-2.5 rounded-xl border border-amber-300/90 dark:border-slate-700 bg-white dark:bg-[#111827] text-xs font-bold text-slate-900 dark:text-white outline-none"
                    >
                      <option value="auto">
                        {isAr
                          ? `فئة تلقائية: ${GROCERY_CATEGORY_LABELS[detectedManualCategory].ar}`
                          : `Catégorie auto : ${GROCERY_CATEGORY_LABELS[detectedManualCategory].fr}`}
                      </option>
                      {(Object.keys(GROCERY_CATEGORY_LABELS) as ShoppingListItem['category'][]).map(
                        (k) => (
                          <option key={k} value={k}>
                            {isAr ? GROCERY_CATEGORY_LABELS[k].ar : GROCERY_CATEGORY_LABELS[k].fr}
                          </option>
                        )
                      )}
                    </select>
                  </div>
                </form>
              )}
            </div>

            {/* Large Ruled Paper Checklist Body */}
            <div className="memo-ruled-paper relative flex-1 px-4 py-3 space-y-1 min-h-[220px]">
              {memoCue?.kind === 'stamp' && (
                <div
                  key={`zstamp-${memoCue.key}`}
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center"
                >
                  <div className="memo-stamp-paid px-5 py-2 rounded-2xl border-2 border-emerald-600 bg-emerald-50/95 dark:bg-emerald-950/95 text-emerald-700 dark:text-emerald-300 text-base font-black tracking-wide shadow-lg">
                    {isAr ? 'تم الشراء ✓' : 'PAYÉ ✓'}
                  </div>
                </div>
              )}

              {items.length === 0 ? (
                <div className="py-12 text-center space-y-1.5">
                  <p className="text-sm font-extrabold text-slate-600 dark:text-slate-300">
                    {isAr
                      ? 'المذكرة فارغة حالياً — اكتب مشترياتك أعلاه بالتسجيل الذكي أو اليدوي'
                      : 'Mémo vide — saisissez vos articles ci-dessus'}
                  </p>
                </div>
              ) : (
                items.map((it) => {
                  const dest = resolveItemDestination(it);
                  const catMeta = GROCERY_CATEGORY_LABELS[it.category || 'groceries'];
                  const isEditing = editingId === it.id;
                  const isRemoving = removingIds.has(it.id);
                  const isJustAdded = recentAddedId === it.id;
                  const isJustPicked = recentPickedId === it.id;

                  if (isEditing) {
                    return (
                      <div
                        key={it.id}
                        className="p-3 rounded-2xl bg-white dark:bg-slate-800 border border-teal-300 dark:border-teal-700 space-y-2 shadow-sm my-1"
                      >
                        <div className="grid grid-cols-12 gap-2">
                          <input
                            type="text"
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            className="col-span-12 sm:col-span-6 min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#111827] text-xs font-bold text-slate-900 dark:text-white outline-none"
                          />
                          <input
                            type="text"
                            inputMode="decimal"
                            value={editPrice}
                            onChange={(e) => setEditPrice(e.target.value)}
                            placeholder={isAr ? 'الثمن' : 'Prix'}
                            className="col-span-6 sm:col-span-3 min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#111827] text-xs font-mono font-bold text-slate-900 dark:text-white outline-none"
                          />
                          <input
                            type="text"
                            value={editQty}
                            onChange={(e) => setEditQty(e.target.value)}
                            placeholder={isAr ? 'الكمية' : 'Qté'}
                            className="col-span-6 sm:col-span-3 min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#111827] text-xs font-bold text-slate-900 dark:text-white outline-none"
                          />
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                          <select
                            value={editPlaceId}
                            onChange={(e) => setEditPlaceId(e.target.value)}
                            className="sm:col-span-7 min-h-[38px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#111827] text-xs font-bold text-slate-900 dark:text-white outline-none"
                          >
                            <option value="auto">
                              {isAr ? 'تحديد الوجهة تلقائياً' : 'Lieu automatique'}
                            </option>
                            {savedPlaces.map((pl) => (
                              <option key={pl.id} value={pl.id}>
                                {pl.name}
                              </option>
                            ))}
                          </select>
                          <select
                            value={editCategory}
                            onChange={(e) =>
                              setEditCategory(e.target.value as ShoppingListItem['category'])
                            }
                            className="sm:col-span-5 min-h-[38px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#111827] text-xs font-bold text-slate-900 dark:text-white outline-none"
                          >
                            {(
                              Object.keys(GROCERY_CATEGORY_LABELS) as ShoppingListItem['category'][]
                            ).map((k) => (
                              <option key={k} value={k}>
                                {isAr
                                  ? GROCERY_CATEGORY_LABELS[k].ar
                                  : GROCERY_CATEGORY_LABELS[k].fr}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="min-h-[36px] px-3 rounded-xl bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
                          >
                            {isAr ? 'إلغاء' : 'Annuler'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSaveEdit(it.id)}
                            className="min-h-[36px] px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>{isAr ? 'حفظ' : 'Enregistrer'}</span>
                          </button>
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={it.id}
                      className={`flex items-center justify-between gap-2 min-h-[48px] py-1.5 border-b border-sky-200/55 dark:border-slate-700/60 last:border-b-0 ${
                        isJustAdded ? 'basket-item-enter' : ''
                      } ${isJustPicked ? 'basket-item-picked' : ''} ${
                        isRemoving ? 'basket-item-remove' : ''
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => onTogglePick(it.id)}
                        className="flex items-center gap-3 min-w-0 flex-1 text-start cursor-pointer py-1"
                      >
                        <span
                          className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 border-2 transition-colors ${
                            it.checked
                              ? 'bg-emerald-600 border-emerald-600 text-white'
                              : 'border-slate-400 dark:border-slate-500 bg-white dark:bg-slate-800'
                          }`}
                        >
                          {it.checked && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                        </span>
                        <span aria-hidden="true" className="text-base shrink-0">
                          {CATEGORY_EMOJI[it.category || 'groceries']}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p
                            className={`text-sm font-extrabold truncate ${
                              it.checked
                                ? 'line-through text-emerald-700 dark:text-emerald-400 opacity-85'
                                : 'text-slate-900 dark:text-white'
                            }`}
                          >
                            {it.name}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {it.quantity} · {isAr ? catMeta.ar : catMeta.fr} ·{' '}
                            <span className="font-bold text-teal-700 dark:text-emerald-400">
                              <MapPin className="w-3 h-3 inline -mt-0.5" /> {dest.placeName}
                            </span>
                          </p>
                        </div>
                      </button>

                      <div className="flex items-center gap-1 shrink-0">
                        <span className="text-xs sm:text-sm font-mono tabular-nums font-black text-teal-800 dark:text-emerald-300 me-1">
                          {it.estimatedPrice > 0 ? formatMAD(it.estimatedPrice, lang) : '—'}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleStartEdit(it)}
                          aria-label={isAr ? `تعديل ${it.name}` : `Modifier ${it.name}`}
                          className="tactile-touch w-9 h-9 rounded-xl text-slate-400 hover:text-teal-700 dark:hover:text-emerald-400 hover:bg-amber-100/70 dark:hover:bg-slate-800 flex items-center justify-center transition-colors cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteItem(it.id)}
                          aria-label={isAr ? `مسح ${it.name}` : `Effacer ${it.name}`}
                          className="tactile-touch w-9 h-9 rounded-xl text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 flex items-center justify-center transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* Zoomed Memo Bottom Action Footer */}
        <div className="px-4 py-3 bg-amber-50/95 dark:bg-slate-800/90 border-t border-amber-200/90 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
          <div className="text-xs font-mono tabular-nums space-y-0.5">
            <p className="font-bold text-slate-600 dark:text-slate-300">
              {isAr ? 'مجموع المذكرة:' : 'Total mémo :'}{' '}
              <strong className="text-slate-950 dark:text-white">
                {formatMAD(allEstimatedTotal, lang)}
              </strong>
            </p>
            <p className="font-extrabold text-emerald-700 dark:text-emerald-400">
              {isAr ? `في القُفّة (${checkedCount}):` : `Qoffa (${checkedCount}) :`}{' '}
              {formatMAD(effectiveCheckoutAmount, lang)}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onCopyList}
              disabled={items.length === 0}
              className="tactile-touch min-h-[40px] px-3 rounded-xl bg-white dark:bg-slate-900 border border-amber-200 dark:border-slate-700 hover:border-teal-500 disabled:opacity-40 text-xs font-bold text-slate-800 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>{isAr ? 'نسخ' : 'Copier'}</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadImage}
              disabled={items.length === 0 || isExportingPng}
              className="tactile-touch min-h-[40px] px-3.5 rounded-xl bg-teal-700 hover:bg-teal-600 disabled:opacity-40 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <ImageDown className="w-3.5 h-3.5" />
              <span>{isAr ? 'حفظ صورة اللائحة' : 'Enregistrer image'}</span>
            </button>

            {checkedCount > 0 && (
              <button
                type="button"
                onClick={onCheckoutBasket}
                className="tactile-touch min-h-[40px] px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shadow-sm"
              >
                <ShoppingBag className="w-3.5 h-3.5" />
                <span>
                  {effectiveCheckoutAmount > 0
                    ? isAr
                      ? `شراء (${formatMAD(effectiveCheckoutAmount, lang)})`
                      : `Payer (${formatMAD(effectiveCheckoutAmount, lang)})`
                    : isAr
                    ? `تأكيد (${checkedCount})`
                    : `Valider (${checkedCount})`}
                </span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
