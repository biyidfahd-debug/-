import React, { useState, useEffect } from 'react';
import {
  ShoppingCart,
  Plus,
  Pencil,
  Trash2,
  Check,
  X,
  ImageDown,
  Copy,
  CheckCircle2,
  Circle,
  Eye,
  ExternalLink,
  Share2,
} from 'lucide-react';
import marketBasketHeaderImg from '../assets/images/market_basket_header_1794678610621.jpg';
import { MonthBudget, ExpenseLocation, PaymentAccountSource, ExpenseNatureCategory } from '../types/budget';
import {
  ShoppingListItem,
  FrequentGroceryItem,
  GROCERY_CATEGORY_LABELS,
  STORAGE_KEYS_NEW,
  DEFAULT_SHOPPING_LIST,
  DEFAULT_FREQUENT_GROCERIES,
  SHOPPING_UPDATED_EVENT,
  FREQUENT_GROCERIES_UPDATED_EVENT,
  BACKUP_RESTORED_EVENT,
  loadStored,
  saveStored,
} from '../types/newFeatures';
import { Language } from '../i18n/translations';
import {
  formatMAD,
  formatToDateStr,
  resolveExpenseWeekNumber,
  PAYMENT_ACCOUNT_META,
  PAYMENT_ACCOUNT_ORDER,
} from '../utils/budgetUtils';
import { downloadShoppingPng, renderShoppingListToPng } from '../utils/shoppingImageExport';
import { playTapSound, playDeleteSound } from '../services/audioService';

interface VisualShoppingBoardProps {
  lang: Language;
  compact?: boolean;
  currentBudget?: MonthBudget;
  onAddExpense?: (
    itemId: string,
    amount: number,
    description: string,
    date: string,
    weekNumber?: number,
    time?: string,
    location?: ExpenseLocation,
    targetMonthId?: string,
    paymentSource?: PaymentAccountSource,
    expenseNature?: ExpenseNatureCategory
  ) => void;
  onOpenFullModal?: () => void;
}

function normalizeShoppingList(raw: unknown): ShoppingListItem[] {
  if (!Array.isArray(raw)) return DEFAULT_SHOPPING_LIST;
  return raw
    .filter((x): x is Record<string, unknown> => Boolean(x && typeof x === 'object'))
    .map((it, idx): ShoppingListItem => {
      const cat: ShoppingListItem['category'] =
        it.category === 'vegetables' ||
        it.category === 'groceries' ||
        it.category === 'meat' ||
        it.category === 'household'
          ? it.category
          : 'groceries';
      return {
        id: typeof it.id === 'string' && it.id ? it.id : `sh-${Date.now()}-${idx}`,
        name: typeof it.name === 'string' ? it.name : '',
        quantity: typeof it.quantity === 'string' && it.quantity.trim() ? it.quantity : '1',
        estimatedPrice: Number.isFinite(Number(it.estimatedPrice))
          ? Math.max(0, Number(it.estimatedPrice))
          : 0,
        checked: Boolean(it.checked),
        category: cat,
        placeId: typeof it.placeId === 'string' && it.placeId ? it.placeId : undefined,
        placeName: typeof it.placeName === 'string' && it.placeName ? it.placeName : undefined,
      };
    })
    .filter((it) => it.name.trim().length > 0);
}

export const VisualShoppingBoard: React.FC<VisualShoppingBoardProps> = ({
  lang,
  compact = false,
  currentBudget,
  onAddExpense,
  onOpenFullModal,
}) => {
  const [items, setItems] = useState<ShoppingListItem[]>(() =>
    normalizeShoppingList(loadStored(STORAGE_KEYS_NEW.shopping, DEFAULT_SHOPPING_LIST))
  );
  const [frequentGroceries, setFrequentGroceries] = useState<FrequentGroceryItem[]>(() =>
    loadStored(STORAGE_KEYS_NEW.frequentGroceries, DEFAULT_FREQUENT_GROCERIES)
  );
  const [bannerError, setBannerError] = useState(false);
  const [checkoutSource, setCheckoutSource] = useState<PaymentAccountSource>('especes');

  // Category filter
  const [categoryFilter, setCategoryFilter] = useState<'all' | ShoppingListItem['category']>('all');

  // Inline Add State
  const [showAddRow, setShowAddRow] = useState(false);
  const [newName, setNewName] = useState('');
  const [newQty, setNewQty] = useState('1');
  const [newPrice, setNewPrice] = useState('');
  const [newCategory, setNewCategory] = useState<ShoppingListItem['category']>('vegetables');

  // Inline Edit State
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editQty, setEditQty] = useState('');
  const [editPrice, setEditPrice] = useState('');
  const [editCategory, setEditCategory] = useState<ShoppingListItem['category']>('groceries');

  // Feedback & PNG Preview State
  const [statusFeedback, setStatusFeedback] = useState<string | null>(null);
  const [previewPngUrl, setPreviewPngUrl] = useState<string | null>(null);
  const [isRenderingPng, setIsRenderingPng] = useState(false);

  useEffect(() => {
    const syncAll = () => {
      setItems(normalizeShoppingList(loadStored(STORAGE_KEYS_NEW.shopping, DEFAULT_SHOPPING_LIST)));
      setFrequentGroceries(
        loadStored(STORAGE_KEYS_NEW.frequentGroceries, DEFAULT_FREQUENT_GROCERIES)
      );
    };
    window.addEventListener(SHOPPING_UPDATED_EVENT, syncAll);
    window.addEventListener(FREQUENT_GROCERIES_UPDATED_EVENT, syncAll);
    window.addEventListener(BACKUP_RESTORED_EVENT, syncAll);
    window.addEventListener('storage', syncAll);
    return () => {
      window.removeEventListener(SHOPPING_UPDATED_EVENT, syncAll);
      window.removeEventListener(FREQUENT_GROCERIES_UPDATED_EVENT, syncAll);
      window.removeEventListener(BACKUP_RESTORED_EVENT, syncAll);
      window.removeEventListener('storage', syncAll);
    };
  }, []);

  const toastTimerRef = React.useRef<number | null>(null);
  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const flashStatus = (msg: string) => {
    setStatusFeedback(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setStatusFeedback((prev) => (prev === msg ? null : prev));
      toastTimerRef.current = null;
    }, 2400);
  };

  const persistItems = (next: ShoppingListItem[]) => {
    setItems(next);
    saveStored(STORAGE_KEYS_NEW.shopping, next);
    try {
      window.dispatchEvent(new CustomEvent('mizaniyati:shopping-updated'));
    } catch {}
  };

  const persistFrequent = (next: FrequentGroceryItem[]) => {
    const sorted = [...next].sort((a, b) => b.count - a.count || b.lastUsedAt - a.lastUsedAt);
    setFrequentGroceries(sorted);
    saveStored(STORAGE_KEYS_NEW.frequentGroceries, sorted);
    try {
      window.dispatchEvent(new CustomEvent('mizaniyati:frequent-updated'));
    } catch {}
  };

  const rememberGroceryItem = (
    itemName: string,
    itemQty: string,
    itemPrice: number,
    itemCategory: ShoppingListItem['category']
  ) => {
    const normalized = itemName.trim().toLowerCase();
    if (!normalized) return;
    const existingIdx = frequentGroceries.findIndex(
      (fg) => fg.name.trim().toLowerCase() === normalized
    );
    if (existingIdx >= 0) {
      const updated = frequentGroceries.map((fg, idx) =>
        idx === existingIdx
          ? {
              ...fg,
              count: fg.count + 1,
              lastUsedAt: Date.now(),
              defaultQuantity: itemQty.trim() || fg.defaultQuantity,
              lastPrice: itemPrice > 0 ? itemPrice : fg.lastPrice,
              category: itemCategory,
            }
          : fg
      );
      persistFrequent(updated);
    } else {
      persistFrequent([
        {
          id: `fg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: itemName.trim(),
          defaultQuantity: itemQty.trim() || '1',
          lastPrice: itemPrice > 0 ? itemPrice : 0,
          category: itemCategory,
          count: 1,
          lastUsedAt: Date.now(),
        },
        ...frequentGroceries,
      ]);
    }
  };

  const handleAddItem = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;
    playTapSound();
    const parsedPrice = newPrice.trim() === '' ? 0 : parseFloat(newPrice.trim().replace(/,/g, '.'));
    const safePrice = Number.isFinite(parsedPrice) && parsedPrice > 0 ? parsedPrice : 0;
    const safeQty = newQty.trim() || '1';

    persistItems([
      ...items,
      {
        id: `sh-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        name: trimmed,
        quantity: safeQty,
        estimatedPrice: safePrice,
        checked: false,
        category: newCategory,
      },
    ]);
    rememberGroceryItem(trimmed, safeQty, safePrice, newCategory);
    setNewName('');
    setNewQty('1');
    setNewPrice('');
    setShowAddRow(false);
    flashStatus(lang === 'ar' ? `تمت إضافة «${trimmed}»` : `« ${trimmed} » ajouté`);
  };

  const handleToggleItem = (id: string) => {
    playTapSound();
    persistItems(items.map((it) => (it.id === id ? { ...it, checked: !it.checked } : it)));
  };

  const startEditItem = (it: ShoppingListItem) => {
    playTapSound();
    setEditingId(it.id);
    setEditName(it.name);
    setEditQty(it.quantity);
    setEditPrice(it.estimatedPrice > 0 ? String(it.estimatedPrice) : '');
    setEditCategory(it.category || 'groceries');
  };

  const saveEditItem = (id: string) => {
    const trimmed = editName.trim();
    if (!trimmed) return;
    playTapSound();
    const parsed = editPrice.trim() === '' ? 0 : parseFloat(editPrice.trim().replace(/,/g, '.'));
    const safePrice = Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
    const safeQty = editQty.trim() || '1';
    persistItems(
      items.map((it) =>
        it.id === id
          ? {
              ...it,
              name: trimmed,
              quantity: safeQty,
              estimatedPrice: safePrice,
              category: editCategory,
            }
          : it
      )
    );
    setEditingId(null);
    flashStatus(lang === 'ar' ? 'تم تعديل الصنف' : 'Article modifié');
  };

  const handleDeleteItem = (id: string) => {
    playDeleteSound();
    persistItems(items.filter((it) => it.id !== id));
    if (editingId === id) setEditingId(null);
  };

  const handleQuickAddFrequent = (fg: FrequentGroceryItem) => {
    playTapSound();
    const exists = items.some((i) => i.name.trim().toLowerCase() === fg.name.trim().toLowerCase());
    if (exists) {
      flashStatus(lang === 'ar' ? `«${fg.name}» موجود في اللائحة` : 'Déjà dans la liste');
      return;
    }
    persistItems([
      ...items,
      {
        id: `sh-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        name: fg.name,
        quantity: fg.defaultQuantity || '1',
        estimatedPrice: fg.lastPrice || 0,
        checked: false,
        category: fg.category || 'groceries',
      },
    ]);
    rememberGroceryItem(fg.name, fg.defaultQuantity || '1', fg.lastPrice || 0, fg.category);
    flashStatus(lang === 'ar' ? `+ ${fg.name}` : `+ ${fg.name}`);
  };

  const handleCheckoutChecked = () => {
    const selected = items.filter((i) => i.checked);
    if (selected.length === 0) return;
    playTapSound();

    // Update frequent memories
    const nextFreq = [...frequentGroceries];
    selected.forEach((sel) => {
      const idx = nextFreq.findIndex(
        (fg) => fg.name.trim().toLowerCase() === sel.name.trim().toLowerCase()
      );
      if (idx >= 0) {
        nextFreq[idx] = {
          ...nextFreq[idx],
          count: nextFreq[idx].count + 1,
          lastUsedAt: Date.now(),
          lastPrice: sel.estimatedPrice > 0 ? sel.estimatedPrice : nextFreq[idx].lastPrice,
          defaultQuantity: sel.quantity || nextFreq[idx].defaultQuantity,
        };
      } else {
        nextFreq.unshift({
          id: `fg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: sel.name,
          defaultQuantity: sel.quantity || '1',
          lastPrice: sel.estimatedPrice || 0,
          category: sel.category || 'groceries',
          count: 1,
          lastUsedAt: Date.now(),
        });
      }
    });
    persistFrequent(nextFreq);

    const selectedTotal = selected.reduce((s, i) => s + (Number(i.estimatedPrice) || 0), 0);
    if (selectedTotal > 0 && onAddExpense && currentBudget) {
      const foodEnvelope =
        currentBudget.items.find(
          (i) =>
            i.isWeeklyFood ||
            i.name.includes('التغذية') ||
            i.name.toLowerCase().includes('aliment')
        ) || currentBudget.items[0];
      if (foodEnvelope) {
        const today = formatToDateStr(new Date());
        const summary =
          selected
            .map((s) => s.name)
            .slice(0, 3)
            .join('، ') + (selected.length > 3 ? '...' : '');
        const allHousehold = selected.every((s) => s.category === 'household');
        onAddExpense(
          foodEnvelope.id,
          selectedTotal,
          lang === 'ar' ? `تقدية السوق: ${summary}` : `Courses : ${summary}`,
          today,
          resolveExpenseWeekNumber(today, currentBudget),
          new Date().toTimeString().slice(0, 5),
          undefined,
          currentBudget.id,
          checkoutSource,
          allHousehold ? 'essentials' : 'food'
        );
      }
    }

    persistItems(items.filter((i) => !i.checked));
    flashStatus(
      selectedTotal > 0 && onAddExpense
        ? lang === 'ar'
          ? `تم تسجيل المشتريات (${formatMAD(selectedTotal, lang)})`
          : `Courses enregistrées (${formatMAD(selectedTotal, lang)})`
        : lang === 'ar'
        ? 'تم إتمام المشتريات المحددة'
        : 'Articles validés'
    );
  };

  const handleSaveAsPng = async () => {
    playTapSound();
    setIsRenderingPng(true);
    try {
      const ok = await downloadShoppingPng(
        items,
        lang,
        bannerError ? undefined : marketBasketHeaderImg
      );
      if (ok) {
        flashStatus(lang === 'ar' ? 'تم حفظ اللائحة كصورة PNG' : 'Image PNG téléchargée');
      }
    } finally {
      setIsRenderingPng(false);
    }
  };

  const handlePreviewImage = async () => {
    playTapSound();
    if (previewPngUrl) {
      setPreviewPngUrl(null);
      return;
    }
    setIsRenderingPng(true);
    try {
      const { dataUrl } = await renderShoppingListToPng(
        items,
        lang,
        bannerError ? undefined : marketBasketHeaderImg
      );
      if (dataUrl) setPreviewPngUrl(dataUrl);
    } finally {
      setIsRenderingPng(false);
    }
  };

  const handleShareImage = async () => {
    playTapSound();
    setIsRenderingPng(true);
    try {
      const { blob, dataUrl } = await renderShoppingListToPng(
        items,
        lang,
        bannerError ? undefined : marketBasketHeaderImg
      );
      if (
        blob &&
        typeof navigator !== 'undefined' &&
        'share' in navigator &&
        typeof File !== 'undefined'
      ) {
        const file = new File([blob], `tasawuq_${formatToDateStr(new Date())}.png`, {
          type: 'image/png',
        });
        if (!('canShare' in navigator) || navigator.canShare({ files: [file] })) {
          await navigator.share({
            title: lang === 'ar' ? 'لائحة التقدية اللازمة' : 'Liste de courses',
            files: [file],
          });
          return;
        }
      }
      if (dataUrl) {
        const a = document.createElement('a');
        a.href = dataUrl;
        a.download = `tasawuq_list_${formatToDateStr(new Date())}.png`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        flashStatus(lang === 'ar' ? 'تم تنزيل صورة اللائحة' : 'Image téléchargée');
      }
    } catch {
      // User dismissed share sheet cleanly
    } finally {
      setIsRenderingPng(false);
    }
  };

  const handleCopyText = async () => {
    if (items.length === 0) return;
    playTapSound();
    const today = formatToDateStr(new Date());
    const lines = [
      lang === 'ar' ? `🛒 لائحة التقدية اللازمة (${today})` : `🛒 Liste de courses (${today})`,
      ...items.map(
        (it, idx) =>
          `${idx + 1}. ${it.checked ? '[✓]' : '[ ]'} ${it.name} (${it.quantity})${
            it.estimatedPrice > 0 ? ` — ${formatMAD(it.estimatedPrice, lang)}` : ''
          }`
      ),
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      flashStatus(lang === 'ar' ? 'تم نسخ اللائحة' : 'Liste copiée');
    } catch {}
  };

  const filteredItems =
    categoryFilter === 'all'
      ? items
      : items.filter((it) => (it.category || 'groceries') === categoryFilter);

  const pendingCount = items.filter((i) => !i.checked).length;
  const checkedItems = items.filter((i) => i.checked);
  const allTotal = items.reduce((s, i) => s + (Number(i.estimatedPrice) || 0), 0);
  const checkedTotal = checkedItems.reduce((s, i) => s + (Number(i.estimatedPrice) || 0), 0);
  const activeNamesLower = new Set(items.map((i) => i.name.trim().toLowerCase()));

  return (
    <div
      className={`bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm ${
        compact ? 'rounded-2xl' : 'rounded-3xl'
      }`}
    >
      {/* Visual Market Photograph Banner (على شكل صورة في الواجهة) */}
      <div className={`relative w-full ${compact ? 'h-32' : 'h-40 sm:h-44'} bg-[#0B1F2E] overflow-hidden`}>
        {!bannerError ? (
          <img
            src={marketBasketHeaderImg}
            alt={lang === 'ar' ? 'لائحة التقدية اللازمة' : 'Liste de courses'}
            referrerPolicy="no-referrer"
            onError={() => setBannerError(true)}
            className="w-full h-full object-cover object-center"
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-[#0B1F2E] via-[#0F4C4C] to-[#065F46]" />
        )}

        {/* High-Contrast Dark Gradient Scrim */}
        <div
          className="absolute inset-0 bg-gradient-to-t from-[#0B1F2E]/95 via-[#0B1F2E]/60 to-[#0B1F2E]/25"
          aria-hidden="true"
        />

        {/* Top Row Actions on Image */}
        <div className="absolute top-3 inset-x-3 flex items-center justify-between gap-2 z-10">
          <button
            type="button"
            onClick={handlePreviewImage}
            disabled={isRenderingPng}
            className="min-h-[34px] px-2.5 py-1 rounded-xl bg-black/45 hover:bg-black/65 backdrop-blur-sm border border-white/20 text-white text-[11px] font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Eye className="w-3.5 h-3.5 text-emerald-300" />
            <span>
              {previewPngUrl
                ? lang === 'ar'
                  ? 'الوضع التفاعلي'
                  : 'Mode interactif'
                : lang === 'ar'
                ? 'معاينة كصورة'
                : 'Aperçu image'}
            </span>
          </button>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleSaveAsPng}
              disabled={isRenderingPng}
              title={lang === 'ar' ? 'تنزيل اللائحة كصورة PNG' : 'Télécharger PNG'}
              className="min-h-[34px] px-2.5 py-1 rounded-xl bg-emerald-600/90 hover:bg-emerald-500 backdrop-blur-sm text-white text-[11px] font-bold inline-flex items-center gap-1 transition-colors cursor-pointer"
            >
              <ImageDown className="w-3.5 h-3.5" />
              <span>{lang === 'ar' ? 'حفظ صورة' : 'Image PNG'}</span>
            </button>
            {onOpenFullModal && (
              <button
                type="button"
                onClick={() => {
                  playTapSound();
                  onOpenFullModal();
                }}
                title={lang === 'ar' ? 'فتح النافذة الكاملة' : 'Ouvrir en grand'}
                aria-label={lang === 'ar' ? 'فتح النافذة الكاملة' : 'Ouvrir en grand'}
                className="w-8 h-8 rounded-xl bg-black/45 hover:bg-black/65 backdrop-blur-sm border border-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Bottom Overlay Title & Live Totals */}
        <div className="absolute bottom-3 inset-x-3.5 flex items-end justify-between gap-3 z-10 text-white">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <ShoppingCart className="w-4 h-4 text-emerald-300 shrink-0" />
              <h2 className={`${compact ? 'text-sm' : 'text-base sm:text-lg'} font-black truncate`}>
                {lang === 'ar' ? 'لائحة التقدية اللازمة' : 'Liste de courses'}
              </h2>
            </div>
            <p className="text-[11px] text-slate-200 font-mono tabular-nums mt-0.5 truncate">
              {lang === 'ar'
                ? `${pendingCount} مطلوبة · ${items.length} إجمالي · انقر للتعديل المباشر`
                : `${pendingCount} à acheter · ${items.length} au total`}
            </p>
          </div>

          <div className="text-end shrink-0">
            <span className="text-[10px] text-emerald-200 block">
              {lang === 'ar' ? 'التقدير الإجمالي' : 'Estimé'}
            </span>
            <strong className="text-sm sm:text-base font-black font-mono tabular-nums text-emerald-300">
              {formatMAD(allTotal, lang)}
            </strong>
          </div>
        </div>
      </div>

      {/* Rendered PNG Snapshot View (when previewing image) */}
      {previewPngUrl ? (
        <div className="p-4 space-y-3 bg-slate-50 dark:bg-slate-900/60">
          <div className="rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700 shadow-sm bg-white">
            <img
              src={previewPngUrl}
              alt={lang === 'ar' ? 'صورة لائحة التقدية اللازمة' : 'Aperçu image des courses'}
              className="w-full h-auto block"
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setPreviewPngUrl(null)}
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              {lang === 'ar' ? 'العودة للتعديل على اللائحة' : 'Revenir à l’édition'}
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleShareImage}
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-teal-700 hover:bg-teal-600 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>{lang === 'ar' ? 'مشاركة الصورة' : 'Partager image'}</span>
              </button>
              <button
                type="button"
                onClick={handleSaveAsPng}
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ImageDown className="w-3.5 h-3.5" />
                <span>{lang === 'ar' ? 'تنزيل PNG' : 'Télécharger PNG'}</span>
              </button>
            </div>
          </div>
        </div>
      ) : (
        /* Interactive Editable Sheet Body */
        <div className={`${compact ? 'p-3 space-y-2.5' : 'p-4 sm:p-5 space-y-3.5'}`}>
          {/* Status Toast Banner */}
          {statusFeedback && (
            <div className="px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 text-xs font-bold">
              {statusFeedback}
            </div>
          )}

          {/* Category Filter + Add Button Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1 overflow-x-auto pb-0.5 max-w-full">
              <button
                type="button"
                onClick={() => setCategoryFilter('all')}
                className={`min-h-[34px] px-2.5 py-1 rounded-xl text-[11px] font-bold shrink-0 transition-colors cursor-pointer ${
                  categoryFilter === 'all'
                    ? 'bg-teal-700 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {lang === 'ar' ? 'الكل' : 'Tout'} ({items.length})
              </button>
              {(Object.keys(GROCERY_CATEGORY_LABELS) as ShoppingListItem['category'][]).map((cat) => {
                const meta = GROCERY_CATEGORY_LABELS[cat];
                const count = items.filter((i) => (i.category || 'groceries') === cat).length;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategoryFilter(cat)}
                    className={`min-h-[34px] px-2.5 py-1 rounded-xl text-[11px] font-bold shrink-0 transition-colors cursor-pointer ${
                      categoryFilter === cat
                        ? 'bg-teal-700 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    {lang === 'ar' ? meta.ar : meta.fr} {count > 0 ? `(${count})` : ''}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => {
                playTapSound();
                setShowAddRow((v) => !v);
              }}
              className="min-h-[36px] px-3 py-1 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1 shrink-0 transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{showAddRow ? (lang === 'ar' ? 'إلغاء' : 'Fermer') : lang === 'ar' ? 'إضافة صنف' : 'Article'}</span>
            </button>
          </div>

          {/* Inline Add Form */}
          {showAddRow && (
            <form
              onSubmit={handleAddItem}
              className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-12 gap-2"
            >
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder={lang === 'ar' ? 'اسم الصنف (خضر، زيت، حليب...)' : 'Article...'}
                required
                className="sm:col-span-5 min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] text-xs font-bold text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-teal-600"
              />
              <input
                type="text"
                value={newQty}
                onChange={(e) => setNewQty(e.target.value)}
                placeholder={lang === 'ar' ? 'الكمية' : 'Qté'}
                className="sm:col-span-2 min-h-[40px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] text-xs text-slate-900 dark:text-white outline-none"
              />
              <select
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value as ShoppingListItem['category'])}
                className="sm:col-span-2 min-h-[40px] px-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] text-xs text-slate-900 dark:text-white outline-none"
              >
                {(Object.keys(GROCERY_CATEGORY_LABELS) as ShoppingListItem['category'][]).map((k) => (
                  <option key={k} value={k}>
                    {lang === 'ar' ? GROCERY_CATEGORY_LABELS[k].ar : GROCERY_CATEGORY_LABELS[k].fr}
                  </option>
                ))}
              </select>
              <input
                type="number"
                step="any"
                min="0"
                value={newPrice}
                onChange={(e) => setNewPrice(e.target.value)}
                placeholder={lang === 'ar' ? 'الثمن' : 'Prix'}
                className="sm:col-span-2 min-h-[40px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] text-xs font-mono text-slate-900 dark:text-white outline-none"
              />
              <button
                type="submit"
                className="sm:col-span-1 min-h-[40px] rounded-xl bg-teal-700 hover:bg-teal-600 text-white text-xs font-bold flex items-center justify-center cursor-pointer"
                aria-label={lang === 'ar' ? 'تأكيد الإضافة' : 'Ajouter'}
              >
                <Check className="w-4 h-4" />
              </button>
            </form>
          )}

          {/* 1-Tap Frequent Groceries Quick Bar */}
          {frequentGroceries.length > 0 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              <span className="text-[10.5px] font-bold text-slate-500 dark:text-slate-400 shrink-0">
                {lang === 'ar' ? 'متكررة:' : 'Fréquents :'}
              </span>
              {frequentGroceries.slice(0, 6).map((fg) => {
                const inList = activeNamesLower.has(fg.name.trim().toLowerCase());
                return (
                  <button
                    key={fg.id}
                    type="button"
                    onClick={() => handleQuickAddFrequent(fg)}
                    className={`min-h-[32px] px-2.5 py-1 rounded-xl border text-[11px] font-bold shrink-0 transition-colors cursor-pointer ${
                      inList
                        ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                        : 'bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-teal-500'
                    }`}
                  >
                    {inList ? '✓' : '+'} {fg.name}
                  </button>
                );
              })}
            </div>
          )}

          {/* Paper-Sheet Checklist Items */}
          <div className="rounded-2xl bg-[#FCFBF7] dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 divide-y divide-slate-200/70 dark:divide-slate-800 max-h-72 overflow-y-auto">
            {filteredItems.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                {lang === 'ar'
                  ? 'لا توجد أصناف في هذه الفئة حالياً'
                  : 'Aucun article dans cette catégorie'}
              </div>
            ) : (
              filteredItems.map((it) => {
                const catMeta = GROCERY_CATEGORY_LABELS[it.category || 'groceries'];
                const isEditing = editingId === it.id;

                if (isEditing) {
                  return (
                    <div key={it.id} className="p-2.5 bg-teal-50/50 dark:bg-teal-950/25 space-y-2">
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-1.5">
                        <input
                          type="text"
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          className="sm:col-span-5 min-h-[36px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] text-xs font-bold text-slate-900 dark:text-white outline-none"
                        />
                        <input
                          type="text"
                          value={editQty}
                          onChange={(e) => setEditQty(e.target.value)}
                          placeholder={lang === 'ar' ? 'الكمية' : 'Qté'}
                          className="sm:col-span-2 min-h-[36px] px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] text-xs text-slate-900 dark:text-white outline-none"
                        />
                        <select
                          value={editCategory}
                          onChange={(e) =>
                            setEditCategory(e.target.value as ShoppingListItem['category'])
                          }
                          className="sm:col-span-3 min-h-[36px] px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] text-xs text-slate-900 dark:text-white outline-none"
                        >
                          {(
                            Object.keys(GROCERY_CATEGORY_LABELS) as ShoppingListItem['category'][]
                          ).map((k) => (
                            <option key={k} value={k}>
                              {lang === 'ar'
                                ? GROCERY_CATEGORY_LABELS[k].ar
                                : GROCERY_CATEGORY_LABELS[k].fr}
                            </option>
                          ))}
                        </select>
                        <input
                          type="number"
                          step="any"
                          min="0"
                          value={editPrice}
                          onChange={(e) => setEditPrice(e.target.value)}
                          placeholder={lang === 'ar' ? 'الثمن' : 'Prix'}
                          className="sm:col-span-2 min-h-[36px] px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] text-xs font-mono text-slate-900 dark:text-white outline-none"
                        />
                      </div>
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => saveEditItem(it.id)}
                          className="min-h-[34px] px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>{lang === 'ar' ? 'حفظ' : 'Enregistrer'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="min-h-[34px] px-2.5 rounded-lg bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-bold cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                }

                return (
                  <div
                    key={it.id}
                    className="px-3 py-2 flex items-center justify-between gap-2 hover:bg-white/80 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => handleToggleItem(it.id)}
                      className="flex items-center gap-2.5 min-w-0 flex-1 text-start min-h-[38px] cursor-pointer"
                    >
                      {it.checked ? (
                        <CheckCircle2 className="w-4.5 h-4.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      ) : (
                        <Circle className="w-4.5 h-4.5 text-slate-400 shrink-0" />
                      )}
                      <div className="min-w-0 flex-1">
                        <p
                          className={`text-xs font-bold truncate ${
                            it.checked
                              ? 'line-through text-slate-400 dark:text-slate-500'
                              : 'text-slate-900 dark:text-white'
                          }`}
                        >
                          {it.name}
                        </p>
                        <p className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate">
                          <span>{it.quantity}</span>
                          {' · '}
                          <span>{lang === 'ar' ? catMeta.ar : catMeta.fr}</span>
                        </p>
                      </div>
                    </button>

                    <div className="flex items-center gap-1 shrink-0">
                      <span
                        className={`text-xs font-bold font-mono tabular-nums me-1 ${
                          it.estimatedPrice > 0
                            ? 'text-teal-700 dark:text-emerald-400'
                            : 'text-slate-400'
                        }`}
                      >
                        {it.estimatedPrice > 0 ? formatMAD(it.estimatedPrice, lang) : '—'}
                      </span>
                      <button
                        type="button"
                        onClick={() => startEditItem(it)}
                        title={lang === 'ar' ? 'تعديل' : 'Modifier'}
                        aria-label={lang === 'ar' ? 'تعديل' : 'Modifier'}
                        className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-400 hover:text-teal-700 dark:hover:text-emerald-400 cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteItem(it.id)}
                        title={lang === 'ar' ? 'حذف' : 'Supprimer'}
                        aria-label={lang === 'ar' ? 'حذف' : 'Supprimer'}
                        className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Bottom Visual Sheet Actions */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={items.length === 0 || isRenderingPng}
                onClick={handleCopyText}
                className="min-h-[36px] px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-40 text-slate-700 dark:text-slate-200 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>{lang === 'ar' ? 'نسخ' : 'Copier'}</span>
              </button>
              <button
                type="button"
                disabled={items.length === 0 || isRenderingPng}
                onClick={handleShareImage}
                className="min-h-[36px] px-2.5 py-1 rounded-xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 disabled:opacity-40 text-teal-800 dark:text-emerald-300 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>{lang === 'ar' ? 'مشاركة الصورة' : 'Partager PNG'}</span>
              </button>
            </div>

            {checkedItems.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                {checkedTotal > 0 && onAddExpense && currentBudget && (
                  <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl border border-slate-200 dark:border-slate-700">
                    {PAYMENT_ACCOUNT_ORDER.map((acc) => {
                      const meta = PAYMENT_ACCOUNT_META[acc];
                      const active = checkoutSource === acc;
                      return (
                        <button
                          key={acc}
                          type="button"
                          onClick={() => setCheckoutSource(acc)}
                          className={`min-h-[28px] px-2 rounded-lg text-[10px] font-bold flex items-center gap-1 cursor-pointer transition-colors ${
                            active
                              ? 'bg-teal-700 text-white shadow-2xs'
                              : 'text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700'
                          }`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${meta.dotClass}`} />
                          <span>{acc === 'especes' ? (lang === 'ar' ? 'نقدي' : 'Cash') : acc === 'cih' ? 'CIH' : 'Attijari'}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
                <button
                  type="button"
                  onClick={handleCheckoutChecked}
                  className="min-h-[38px] px-3 py-1 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>
                    {checkedTotal > 0 && onAddExpense && currentBudget
                      ? lang === 'ar'
                        ? `تأكيد الشراء (${formatMAD(checkedTotal, lang)})`
                        : `Valider (${formatMAD(checkedTotal, lang)})`
                      : lang === 'ar'
                      ? `مسح المحددة (${checkedItems.length})`
                      : `Valider (${checkedItems.length})`}
                  </span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
