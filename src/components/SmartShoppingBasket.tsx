import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  ShoppingBasket,
  Plus,
  Check,
  Pencil,
  Trash2,
  X,
  CheckCircle2,
  Circle,
  Sparkles,
  ImageDown,
  Copy,
  History,
  ShoppingBag,
  RotateCcw,
  MapPin,
  Store,
  AlertTriangle,
  ShieldCheck,
  TrendingDown,
  CheckCheck,
  Eraser,
  ChevronUp,
  Maximize2,
} from 'lucide-react';
import {
  MonthBudget,
  ExpenseLocation,
  PaymentAccountSource,
  ExpenseNatureCategory,
} from '../types/budget';
import {
  ShoppingListItem,
  ShoppingPurchaseRecord,
  FrequentGroceryItem,
  SavedPlace,
  GROCERY_CATEGORY_LABELS,
  STORAGE_KEYS_NEW,
  DEFAULT_SHOPPING_LIST,
  DEFAULT_FREQUENT_GROCERIES,
  SHOPPING_UPDATED_EVENT,
  FREQUENT_GROCERIES_UPDATED_EVENT,
  BACKUP_RESTORED_EVENT,
  detectShoppingCategory,
  detectSmartPlaceForGrocery,
  loadStored,
  saveStored,
} from '../types/newFeatures';
import { Language } from '../i18n/translations';
import {
  formatMAD,
  formatToDateStr,
  resolveExpenseWeekNumber,
  getActiveFinancialWeek,
  isFoodExpense,
  splitTotalEvenlyInto4,
  PAYMENT_ACCOUNT_META,
  PAYMENT_ACCOUNT_ORDER,
  suggestEnvelopeForExpense,
  parseExpenseAmountInput,
} from '../utils/budgetUtils';
import {
  loadSavedPlaces,
  markSavedPlaceUsed,
  PLACES_UPDATED_EVENT,
} from '../services/placesService';
import { downloadShoppingPng } from '../utils/shoppingImageExport';
import { playTapSound, playDeleteSound, playSuccessSound } from '../services/audioService';
import { ZoomedShoppingMemoModal, ParsedMemoEntry } from './ZoomedShoppingMemoModal';

interface SmartShoppingBasketProps {
  todayBudget: MonthBudget;
  lang: Language;
  compact?: boolean;
  onAddExpense: (
    itemId: string,
    amount: number,
    description: string,
    date: string,
    weekNumber?: number,
    time?: string,
    location?: ExpenseLocation,
    targetMonthId?: string,
    paymentSource?: PaymentAccountSource,
    expenseNature?: ExpenseNatureCategory,
    customNatureLabel?: string
  ) => void;
  onBasketPurchaseBurst?: (title: string, subtitle: string) => void;
}

type BasketAnimKind =
  | 'idle'
  | 'bounce'
  | 'wiggle'
  | 'unpick'
  | 'edit'
  | 'delete'
  | 'nod'
  | 'checkout';

type MemoAnimKind = 'idle' | 'write' | 'check' | 'erase' | 'checkout';

const CATEGORY_EMOJI: Record<ShoppingListItem['category'], string> = {
  vegetables: '🥬',
  meat: '🥩',
  groceries: '🥖',
  household: '🧴',
};

function normalizeShoppingItems(
  raw: unknown,
  savedPlaces: SavedPlace[],
  frequentGroceries: FrequentGroceryItem[]
): ShoppingListItem[] {
  if (!Array.isArray(raw)) return DEFAULT_SHOPPING_LIST;
  const seenIds = new Set<string>();
  return raw
    .filter((x): x is Record<string, unknown> => Boolean(x && typeof x === 'object'))
    .map((it, idx): ShoppingListItem => {
      const name = typeof it.name === 'string' ? it.name : '';
      const cat: ShoppingListItem['category'] =
        it.category === 'vegetables' ||
        it.category === 'groceries' ||
        it.category === 'meat' ||
        it.category === 'household'
          ? it.category
          : detectShoppingCategory(name);
      const existingPlaceId =
        typeof it.placeId === 'string' && it.placeId ? it.placeId : undefined;
      const existingPlaceName =
        typeof it.placeName === 'string' && it.placeName.trim() ? it.placeName.trim() : undefined;

      const smart = !existingPlaceName
        ? detectSmartPlaceForGrocery(name, cat, savedPlaces, frequentGroceries)
        : null;

      const baseId = typeof it.id === 'string' && it.id ? it.id : `sh-${Date.now()}-${idx}`;
      const uniqueId = seenIds.has(baseId) ? `${baseId}-${idx}` : baseId;
      seenIds.add(uniqueId);

      return {
        id: uniqueId,
        name,
        quantity: typeof it.quantity === 'string' && it.quantity.trim() ? it.quantity : '1',
        estimatedPrice: Number.isFinite(Number(it.estimatedPrice))
          ? Math.max(0, Number(Number(it.estimatedPrice).toFixed(2)))
          : 0,
        checked: Boolean(it.checked),
        category: cat,
        placeId: existingPlaceId ?? smart?.placeId,
        placeName: existingPlaceName ?? smart?.placeName,
      };
    })
    .filter((it) => it.name.trim().length > 0);
}

export const SmartShoppingBasket: React.FC<SmartShoppingBasketProps> = ({
  todayBudget,
  lang,
  compact = false,
  onAddExpense,
  onBasketPurchaseBurst,
}) => {
  const isAr = lang === 'ar';

  const [savedPlaces, setSavedPlaces] = useState<SavedPlace[]>(() => loadSavedPlaces());
  const [frequentGroceries, setFrequentGroceries] = useState<FrequentGroceryItem[]>(() =>
    loadStored<FrequentGroceryItem[]>(STORAGE_KEYS_NEW.frequentGroceries, DEFAULT_FREQUENT_GROCERIES)
  );
  const [items, setItems] = useState<ShoppingListItem[]>(() => {
    const initialPlaces = loadSavedPlaces();
    const initialFreq = loadStored<FrequentGroceryItem[]>(
      STORAGE_KEYS_NEW.frequentGroceries,
      DEFAULT_FREQUENT_GROCERIES
    );
    return normalizeShoppingItems(
      loadStored(STORAGE_KEYS_NEW.shopping, DEFAULT_SHOPPING_LIST),
      initialPlaces,
      initialFreq
    );
  });
  const [history, setHistory] = useState<ShoppingPurchaseRecord[]>(() =>
    loadStored<ShoppingPurchaseRecord[]>(STORAGE_KEYS_NEW.shoppingHistory, [])
  );

  // Quick Add state (collapsed behind dedicated button to save space & highlight animations)
  const [showAddForm, setShowAddForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newQty, setNewQty] = useState('1');
  const [newPrice, setNewPrice] = useState('');
  const [manualCategory, setManualCategory] = useState<'auto' | ShoppingListItem['category']>('auto');
  const [manualPlaceId, setManualPlaceId] = useState<string>('auto');

  // Filters & History UI
  const [activeFilter, setActiveFilter] = useState<
    'all' | 'pending' | 'in_basket' | ShoppingListItem['category']
  >('all');
  const [activePlaceFilter, setActivePlaceFilter] = useState<string>('all');
  const [showHistory, setShowHistory] = useState(false);
  const [isExportingPng, setIsExportingPng] = useState(false);
  const [isMemoZoomOpen, setIsMemoZoomOpen] = useState(false);

  // Inline Edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editQty, setEditQty] = useState('');
  const [editPrice, setEditPrice] = useState('');
  const [editCategory, setEditCategory] = useState<ShoppingListItem['category']>('groceries');
  const [editPlaceId, setEditPlaceId] = useState<string>('auto');

  // Checkout state
  const [checkoutSource, setCheckoutSource] = useState<PaymentAccountSource>('especes');
  const [customCheckoutTotal, setCustomCheckoutTotal] = useState('');
  const [selectedEnvelopeId, setSelectedEnvelopeId] = useState<string>('auto');
  const [checkoutPlaceOverrideId, setCheckoutPlaceOverrideId] = useState<string>('auto');

  // Non-remounting animation states (preserves memo scroll position & focus!)
  const [basketAnim, setBasketAnim] = useState<BasketAnimKind>('idle');
  const [memoAnim, setMemoAnim] = useState<MemoAnimKind>('idle');
  const [memoCue, setMemoCue] = useState<{
    kind: 'pen' | 'eraser' | 'stamp';
    key: number;
  } | null>(null);
  const [flyingToken, setFlyingToken] = useState<{ emoji: string; key: number } | null>(null);
  const [floatDelta, setFloatDelta] = useState<{
    label: string;
    key: number;
    tone: 'emerald' | 'amber' | 'rose';
  } | null>(null);
  const [recentAddedId, setRecentAddedId] = useState<string | null>(null);
  const [recentPickedId, setRecentPickedId] = useState<string | null>(null);
  const [removingIds, setRemovingIds] = useState<Set<string>>(new Set());
  const [sparklesKey, setSparklesKey] = useState<number | null>(null);
  const [statusFeedback, setStatusFeedback] = useState<string | null>(null);

  // Per-slot timers & rAF refs to prevent rapid-tap animation cancellation or leaks
  const basketAnimTimerRef = useRef<number | null>(null);
  const memoAnimTimerRef = useRef<number | null>(null);
  const memoCueTimerRef = useRef<number | null>(null);
  const flyingTokenTimerRef = useRef<number | null>(null);
  const floatDeltaTimerRef = useRef<number | null>(null);
  const sparklesTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const basketRafRef = useRef<number | null>(null);
  const memoRafRef = useRef<number | null>(null);
  const miscTimersRef = useRef<number[]>([]);
  const isSelfDispatchRef = useRef(false);
  const nonceCounterRef = useRef(0);
  const itemsRef = useRef<ShoppingListItem[]>(items);
  itemsRef.current = items;
  const addInputRef = useRef<HTMLInputElement | null>(null);

  const scheduleMiscTimer = (fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms);
    miscTimersRef.current.push(id);
    return id;
  };

  useEffect(() => {
    return () => {
      [
        basketAnimTimerRef,
        memoAnimTimerRef,
        memoCueTimerRef,
        flyingTokenTimerRef,
        floatDeltaTimerRef,
        sparklesTimerRef,
        toastTimerRef,
      ].forEach((ref) => {
        if (ref.current !== null) {
          window.clearTimeout(ref.current);
          ref.current = null;
        }
      });
      if (basketRafRef.current !== null) window.cancelAnimationFrame(basketRafRef.current);
      if (memoRafRef.current !== null) window.cancelAnimationFrame(memoRafRef.current);
      miscTimersRef.current.forEach((id) => window.clearTimeout(id));
      miscTimersRef.current = [];
    };
  }, []);

  // Cross-component, places & backup-restore synchronization (ignores own self-echo)
  useEffect(() => {
    const syncAll = () => {
      if (isSelfDispatchRef.current) return;
      const latestPlaces = loadSavedPlaces();
      const latestFreq = loadStored<FrequentGroceryItem[]>(
        STORAGE_KEYS_NEW.frequentGroceries,
        DEFAULT_FREQUENT_GROCERIES
      );
      setSavedPlaces(latestPlaces);
      setFrequentGroceries(latestFreq);
      setItems(
        normalizeShoppingItems(
          loadStored(STORAGE_KEYS_NEW.shopping, DEFAULT_SHOPPING_LIST),
          latestPlaces,
          latestFreq
        )
      );
      setHistory(loadStored<ShoppingPurchaseRecord[]>(STORAGE_KEYS_NEW.shoppingHistory, []));
    };
    window.addEventListener(SHOPPING_UPDATED_EVENT, syncAll);
    window.addEventListener(FREQUENT_GROCERIES_UPDATED_EVENT, syncAll);
    window.addEventListener(PLACES_UPDATED_EVENT, syncAll);
    window.addEventListener(BACKUP_RESTORED_EVENT, syncAll);
    window.addEventListener('storage', syncAll);
    return () => {
      window.removeEventListener(SHOPPING_UPDATED_EVENT, syncAll);
      window.removeEventListener(FREQUENT_GROCERIES_UPDATED_EVENT, syncAll);
      window.removeEventListener(PLACES_UPDATED_EVENT, syncAll);
      window.removeEventListener(BACKUP_RESTORED_EVENT, syncAll);
      window.removeEventListener('storage', syncAll);
    };
  }, []);

  const triggerBasketFeedback = (
    anim: BasketAnimKind,
    opts?: {
      emoji?: string;
      delta?: string;
      deltaTone?: 'emerald' | 'amber' | 'rose';
      toast?: string;
      sparkles?: boolean;
      memoAnim?: MemoAnimKind;
      memoCue?: 'pen' | 'eraser' | 'stamp';
    }
  ) => {
    nonceCounterRef.current += 1;
    const nextNonce = nonceCounterRef.current;

    // Non-remounting Qoffa animation restart
    if (basketAnimTimerRef.current !== null) window.clearTimeout(basketAnimTimerRef.current);
    if (basketRafRef.current !== null) window.cancelAnimationFrame(basketRafRef.current);
    setBasketAnim('idle');
    basketRafRef.current = window.requestAnimationFrame(() => {
      basketRafRef.current = window.requestAnimationFrame(() => {
        setBasketAnim(anim);
        basketAnimTimerRef.current = window.setTimeout(
          () => {
            setBasketAnim('idle');
            basketAnimTimerRef.current = null;
          },
          anim === 'checkout' ? 760 : anim === 'nod' ? 380 : 560
        );
      });
    });

    // Non-remounting Memo Notepad animation restart (keeps scroll & focus intact!)
    if (opts?.memoAnim) {
      const targetMemoAnim = opts.memoAnim;
      if (memoAnimTimerRef.current !== null) window.clearTimeout(memoAnimTimerRef.current);
      if (memoRafRef.current !== null) window.cancelAnimationFrame(memoRafRef.current);
      setMemoAnim('idle');
      memoRafRef.current = window.requestAnimationFrame(() => {
        memoRafRef.current = window.requestAnimationFrame(() => {
          setMemoAnim(targetMemoAnim);
          memoAnimTimerRef.current = window.setTimeout(
            () => {
              setMemoAnim('idle');
              memoAnimTimerRef.current = null;
            },
            targetMemoAnim === 'checkout' ? 720 : 520
          );
        });
      });
    }

    if (opts?.memoCue) {
      if (memoCueTimerRef.current !== null) window.clearTimeout(memoCueTimerRef.current);
      setMemoCue({ kind: opts.memoCue, key: nextNonce });
      memoCueTimerRef.current = window.setTimeout(
        () => {
          setMemoCue((prev) => (prev?.key === nextNonce ? null : prev));
          memoCueTimerRef.current = null;
        },
        opts.memoCue === 'stamp' ? 1180 : 720
      );
    }

    if (opts?.emoji) {
      if (flyingTokenTimerRef.current !== null) window.clearTimeout(flyingTokenTimerRef.current);
      setFlyingToken({ emoji: opts.emoji, key: nextNonce });
      flyingTokenTimerRef.current = window.setTimeout(() => {
        setFlyingToken((prev) => (prev?.key === nextNonce ? null : prev));
        flyingTokenTimerRef.current = null;
      }, 680);
    }

    if (opts?.delta) {
      if (floatDeltaTimerRef.current !== null) window.clearTimeout(floatDeltaTimerRef.current);
      setFloatDelta({ label: opts.delta, key: nextNonce, tone: opts.deltaTone || 'emerald' });
      floatDeltaTimerRef.current = window.setTimeout(() => {
        setFloatDelta((prev) => (prev?.key === nextNonce ? null : prev));
        floatDeltaTimerRef.current = null;
      }, 920);
    }

    if (opts?.sparkles) {
      if (sparklesTimerRef.current !== null) window.clearTimeout(sparklesTimerRef.current);
      setSparklesKey(nextNonce);
      sparklesTimerRef.current = window.setTimeout(() => {
        setSparklesKey((prev) => (prev === nextNonce ? null : prev));
        sparklesTimerRef.current = null;
      }, 760);
    }

    if (opts?.toast) {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
      const toastMsg = opts.toast;
      setStatusFeedback(toastMsg);
      toastTimerRef.current = window.setTimeout(() => {
        setStatusFeedback((prev) => (prev === toastMsg ? null : prev));
        toastTimerRef.current = null;
      }, 2800);
    }
  };

  const dispatchSafeEvent = (eventName: string) => {
    isSelfDispatchRef.current = true;
    try {
      window.dispatchEvent(new CustomEvent(eventName));
    } catch {
      // Ignore event dispatch errors in restricted environments
    } finally {
      isSelfDispatchRef.current = false;
    }
  };

  const persistItems = (next: ShoppingListItem[]) => {
    itemsRef.current = next;
    setItems(next);
    saveStored(STORAGE_KEYS_NEW.shopping, next);
    dispatchSafeEvent(SHOPPING_UPDATED_EVENT);
  };

  const persistFrequent = (next: FrequentGroceryItem[]) => {
    const sorted = [...next].sort((a, b) => b.count - a.count || b.lastUsedAt - a.lastUsedAt);
    setFrequentGroceries(sorted);
    saveStored(STORAGE_KEYS_NEW.frequentGroceries, sorted);
    dispatchSafeEvent(FREQUENT_GROCERIES_UPDATED_EVENT);
  };

  const persistHistory = (next: ShoppingPurchaseRecord[]) => {
    const trimmed = next.slice(0, 20);
    setHistory(trimmed);
    saveStored(STORAGE_KEYS_NEW.shoppingHistory, trimmed);
    dispatchSafeEvent(SHOPPING_UPDATED_EVENT);
  };

  const rememberGroceryItem = (
    itemName: string,
    itemQty: string,
    itemPrice: number,
    itemCategory: ShoppingListItem['category'],
    placeId?: string,
    placeName?: string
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
              preferredPlaceId: placeId || fg.preferredPlaceId,
              preferredPlaceName: placeName || fg.preferredPlaceName,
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
          preferredPlaceId: placeId,
          preferredPlaceName: placeName,
          count: 1,
          lastUsedAt: Date.now(),
        },
        ...frequentGroceries,
      ]);
    }
  };

  // Smart budget comparison against active week's food envelope
  const weeklyFoodStats = useMemo(() => {
    const { activeWeek } = getActiveFinancialWeek(todayBudget, lang);
    const foodEnvelope =
      todayBudget.items.find((i) => i.isWeeklyFood) ||
      todayBudget.items.find(
        (i) => i.name.includes('التغذية') || i.name.toLowerCase().includes('aliment')
      );
    if (!foodEnvelope) {
      return {
        weekNumber: activeWeek.weekNumber,
        envelope: undefined,
        weekAllocated: 0,
        weekSpent: 0,
        weekRemaining: 0,
      };
    }
    const baseSplit = splitTotalEvenlyInto4(foodEnvelope.allocatedAmount);
    const weekIdx = Math.max(0, Math.min(3, activeWeek.weekNumber - 1));
    const weekAllocated =
      foodEnvelope.weeklyAllocation && foodEnvelope.weeklyAllocation.length === 4
        ? Number(foodEnvelope.weeklyAllocation[weekIdx]) || 0
        : baseSplit[weekIdx] || 0;
    const weekSpent = (todayBudget.expenses || [])
      .filter((e) => {
        const wk = e.weekNumber || resolveExpenseWeekNumber(e.date, todayBudget);
        return wk === activeWeek.weekNumber && isFoodExpense(e, foodEnvelope, todayBudget.items);
      })
      .reduce((s, e) => s + (Number(e.amount) || 0), 0);

    return {
      weekNumber: activeWeek.weekNumber,
      envelope: foodEnvelope,
      weekAllocated: Number(weekAllocated.toFixed(2)),
      weekSpent: Number(weekSpent.toFixed(2)),
      weekRemaining: Number((weekAllocated - weekSpent).toFixed(2)),
    };
  }, [todayBudget, lang]);

  const checkedItems = useMemo(() => items.filter((i) => i.checked), [items]);
  const pendingItems = useMemo(() => items.filter((i) => !i.checked), [items]);

  const allEstimatedTotal = useMemo(
    () => Number(items.reduce((s, i) => s + (Number(i.estimatedPrice) || 0), 0).toFixed(2)),
    [items]
  );
  const checkedEstimatedTotal = useMemo(
    () => Number(checkedItems.reduce((s, i) => s + (Number(i.estimatedPrice) || 0), 0).toFixed(2)),
    [checkedItems]
  );
  const pendingEstimatedTotal = useMemo(
    () => Number(Math.max(0, allEstimatedTotal - checkedEstimatedTotal).toFixed(2)),
    [allEstimatedTotal, checkedEstimatedTotal]
  );

  useEffect(() => {
    if (checkedItems.length === 0 && customCheckoutTotal !== '') {
      setCustomCheckoutTotal('');
    }
  }, [checkedItems.length, customCheckoutTotal]);

  const parsedCustomTotal = parseExpenseAmountInput(customCheckoutTotal);
  const isCustomTotalActive =
    customCheckoutTotal.trim() !== '' && parsedCustomTotal !== null && parsedCustomTotal > 0;
  const effectiveCheckoutAmount = isCustomTotalActive ? parsedCustomTotal! : checkedEstimatedTotal;

  const trackedBasketCost = checkedItems.length > 0 ? effectiveCheckoutAmount : allEstimatedTotal;
  const projectedFoodAfterBasket = Number(
    (weeklyFoodStats.weekRemaining - trackedBasketCost).toFixed(2)
  );
  const basketBudgetImpactPct =
    weeklyFoodStats.weekAllocated > 0
      ? Math.min(100, Math.round((trackedBasketCost / weeklyFoodStats.weekAllocated) * 100))
      : 0;
  const budgetState: 'safe' | 'caution' | 'over' =
    weeklyFoodStats.weekAllocated <= 0
      ? 'safe'
      : projectedFoodAfterBasket < 0
      ? 'over'
      : projectedFoodAfterBasket < weeklyFoodStats.weekAllocated * 0.2
      ? 'caution'
      : 'safe';

  const resolveItemDestination = (it: ShoppingListItem) => {
    if (it.placeId) {
      const matched = savedPlaces.find((p) => p.id === it.placeId);
      if (matched) return { placeId: matched.id, placeName: matched.name, place: matched };
    }
    if (it.placeName) {
      const byName = savedPlaces.find(
        (p) => p.name.trim().toLowerCase() === it.placeName!.trim().toLowerCase()
      );
      return {
        placeId: byName?.id || it.placeId,
        placeName: byName?.name || it.placeName,
        place: byName,
      };
    }
    const smart = detectSmartPlaceForGrocery(it.name, it.category, savedPlaces, frequentGroceries);
    return { placeId: smart.placeId, placeName: smart.placeName, place: smart.place };
  };

  const destinationSummary = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        placeId?: string;
        placeName: string;
        totalCost: number;
        inBasketCost: number;
        count: number;
        checkedCount: number;
        place?: SavedPlace;
      }
    >();

    items.forEach((it) => {
      const dest = resolveItemDestination(it);
      const key = dest.placeId || dest.placeName;
      const prev = map.get(key) || {
        key,
        placeId: dest.placeId,
        placeName: dest.placeName,
        totalCost: 0,
        inBasketCost: 0,
        count: 0,
        checkedCount: 0,
        place: dest.place,
      };
      const price = Number(it.estimatedPrice) || 0;
      prev.totalCost = Number((prev.totalCost + price).toFixed(2));
      prev.count += 1;
      if (it.checked) {
        prev.checkedCount += 1;
        prev.inBasketCost = Number((prev.inBasketCost + price).toFixed(2));
      }
      map.set(key, prev);
    });

    return Array.from(map.values()).sort((a, b) => b.totalCost - a.totalCost || b.count - a.count);
  }, [items, savedPlaces, frequentGroceries]);

  // Reset place filter & manual overrides defensively if a saved place or envelope was removed
  useEffect(() => {
    if (
      activePlaceFilter !== 'all' &&
      !destinationSummary.some((d) => d.key === activePlaceFilter)
    ) {
      setActivePlaceFilter('all');
    }
  }, [activePlaceFilter, destinationSummary]);

  useEffect(() => {
    if (
      checkoutPlaceOverrideId !== 'auto' &&
      !savedPlaces.some((p) => p.id === checkoutPlaceOverrideId)
    ) {
      setCheckoutPlaceOverrideId('auto');
    }
    if (manualPlaceId !== 'auto' && !savedPlaces.some((p) => p.id === manualPlaceId)) {
      setManualPlaceId('auto');
    }
  }, [checkoutPlaceOverrideId, manualPlaceId, savedPlaces]);

  useEffect(() => {
    if (
      selectedEnvelopeId !== 'auto' &&
      !todayBudget.items.some((e) => e.id === selectedEnvelopeId)
    ) {
      setSelectedEnvelopeId('auto');
    }
  }, [selectedEnvelopeId, todayBudget.items]);

  const autoTargetEnvelope = useMemo(() => {
    const sourceItems = checkedItems.length > 0 ? checkedItems : items;
    const allHousehold =
      sourceItems.length > 0 && sourceItems.every((i) => i.category === 'household');
    if (allHousehold) {
      return (
        suggestEnvelopeForExpense(
          sourceItems.map((i) => i.name).join(' '),
          'essentials',
          todayBudget.items
        ) ||
        weeklyFoodStats.envelope ||
        todayBudget.items[0]
      );
    }
    return (
      weeklyFoodStats.envelope ||
      suggestEnvelopeForExpense('تقدية التغذية', 'food', todayBudget.items) ||
      todayBudget.items[0]
    );
  }, [checkedItems, items, todayBudget.items, weeklyFoodStats.envelope]);

  const effectiveCheckoutEnvelope = useMemo(() => {
    if (selectedEnvelopeId === 'auto') return autoTargetEnvelope;
    return todayBudget.items.find((i) => i.id === selectedEnvelopeId) || autoTargetEnvelope;
  }, [selectedEnvelopeId, autoTargetEnvelope, todayBudget.items]);

  const autoCheckoutDestination = useMemo(() => {
    if (checkedItems.length === 0) return null;
    const totals = new Map<
      string,
      { dest: ReturnType<typeof resolveItemDestination>; sum: number; count: number }
    >();
    checkedItems.forEach((it) => {
      const dest = resolveItemDestination(it);
      const k = dest.placeId || dest.placeName;
      const cur = totals.get(k) || { dest, sum: 0, count: 0 };
      cur.sum += Number(it.estimatedPrice) || 0;
      cur.count += 1;
      totals.set(k, cur);
    });
    const sorted = Array.from(totals.values()).sort((a, b) => b.sum - a.sum || b.count - a.count);
    return sorted[0]?.dest || null;
  }, [checkedItems, savedPlaces, frequentGroceries]);

  const effectiveCheckoutDestination = useMemo(() => {
    if (checkoutPlaceOverrideId !== 'auto') {
      const p = savedPlaces.find((sp) => sp.id === checkoutPlaceOverrideId);
      if (p) return { placeId: p.id, placeName: p.name, place: p };
    }
    return autoCheckoutDestination;
  }, [checkoutPlaceOverrideId, savedPlaces, autoCheckoutDestination]);

  const detectedAddCategory: ShoppingListItem['category'] =
    manualCategory === 'auto' ? detectShoppingCategory(newName) : manualCategory;

  const smartSuggestedPlace = useMemo(
    () => detectSmartPlaceForGrocery(newName, detectedAddCategory, savedPlaces, frequentGroceries),
    [newName, detectedAddCategory, savedPlaces, frequentGroceries]
  );

  const resolvedAddPlace = useMemo(() => {
    if (manualPlaceId !== 'auto') {
      const found = savedPlaces.find((p) => p.id === manualPlaceId);
      if (found) return { placeId: found.id, placeName: found.name, place: found };
    }
    return {
      placeId: smartSuggestedPlace.placeId,
      placeName: smartSuggestedPlace.placeName,
      place: smartSuggestedPlace.place,
    };
  }, [manualPlaceId, savedPlaces, smartSuggestedPlace]);

  const handleAddItem = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;
    playTapSound();
    const parsed = parseExpenseAmountInput(newPrice);
    const safePrice = parsed !== null && parsed > 0 ? Number(parsed.toFixed(2)) : 0;
    const safeQty = newQty.trim() || '1';
    const finalCat = detectedAddCategory;
    const finalPlace = resolvedAddPlace;
    const newId = `sh-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;

    persistItems([
      {
        id: newId,
        name: trimmed,
        quantity: safeQty,
        estimatedPrice: safePrice,
        checked: false,
        category: finalCat,
        placeId: finalPlace.placeId,
        placeName: finalPlace.placeName,
      },
      ...items,
    ]);
    rememberGroceryItem(
      trimmed,
      safeQty,
      safePrice,
      finalCat,
      finalPlace.placeId,
      finalPlace.placeName
    );
    setRecentAddedId(newId);
    scheduleMiscTimer(() => setRecentAddedId((prev) => (prev === newId ? null : prev)), 450);

    setNewName('');
    setNewQty('1');
    setNewPrice('');
    setManualCategory('auto');
    setManualPlaceId('auto');

    triggerBasketFeedback('bounce', {
      emoji: CATEGORY_EMOJI[finalCat],
      delta: safePrice > 0 ? `+${safePrice} ${isAr ? 'د.م' : 'MAD'}` : '+1',
      deltaTone: 'emerald',
      memoAnim: 'write',
      memoCue: 'pen',
      toast: isAr
        ? `تمت إضافة «${trimmed}» وربطها تلقائياً بـ ${finalPlace.placeName}`
        : `« ${trimmed} » ajouté · ${finalPlace.placeName}`,
    });
  };

  const handleQuickAddFrequent = (fg: FrequentGroceryItem) => {
    const existing = items.find(
      (i) => i.name.trim().toLowerCase() === fg.name.trim().toLowerCase()
    );
    if (existing) {
      if (!existing.checked) {
        handleTogglePickIntoBasket(existing.id);
      } else {
        playTapSound();
        triggerBasketFeedback('wiggle', {
          toast: isAr
            ? `«${fg.name}» موجود بالفعل داخل القُفّة`
            : `« ${fg.name} » est déjà dans la Qoffa`,
        });
      }
      return;
    }

    playTapSound();
    const newId = `sh-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    const cat = fg.category || detectShoppingCategory(fg.name);
    const smartPlace = detectSmartPlaceForGrocery(fg.name, cat, savedPlaces, frequentGroceries);
    const finalPlaceId = fg.preferredPlaceId || smartPlace.placeId;
    const finalPlaceName = fg.preferredPlaceName || smartPlace.placeName;

    persistItems([
      {
        id: newId,
        name: fg.name,
        quantity: fg.defaultQuantity || '1',
        estimatedPrice: fg.lastPrice || 0,
        checked: false,
        category: cat,
        placeId: finalPlaceId,
        placeName: finalPlaceName,
      },
      ...items,
    ]);
    rememberGroceryItem(
      fg.name,
      fg.defaultQuantity || '1',
      fg.lastPrice || 0,
      cat,
      finalPlaceId,
      finalPlaceName
    );
    setRecentAddedId(newId);
    scheduleMiscTimer(() => setRecentAddedId((prev) => (prev === newId ? null : prev)), 450);

    triggerBasketFeedback('bounce', {
      emoji: CATEGORY_EMOJI[cat],
      delta:
        fg.lastPrice > 0
          ? `+${fg.lastPrice} ${isAr ? 'د.م' : 'MAD'}`
          : `+ ${fg.name.slice(0, 12)}`,
      deltaTone: 'emerald',
      memoAnim: 'write',
      memoCue: 'pen',
    });
  };

  const handleTogglePickIntoBasket = (id: string) => {
    if (removingIds.has(id)) return;
    const target = items.find((i) => i.id === id);
    if (!target) return;
    const willBeInBasket = !target.checked;
    playTapSound();

    persistItems(items.map((it) => (it.id === id ? { ...it, checked: willBeInBasket } : it)));
    setRecentPickedId(id);
    scheduleMiscTimer(() => setRecentPickedId((prev) => (prev === id ? null : prev)), 360);

    if (willBeInBasket) {
      triggerBasketFeedback('wiggle', {
        emoji: CATEGORY_EMOJI[target.category || 'groceries'],
        delta:
          target.estimatedPrice > 0
            ? `+${target.estimatedPrice} ${isAr ? 'د.م' : 'MAD'}`
            : isAr
            ? 'في القُفّة ✓'
            : 'Dans la Qoffa ✓',
        deltaTone: 'emerald',
        memoAnim: 'check',
      });
    } else {
      triggerBasketFeedback('unpick', {
        delta:
          target.estimatedPrice > 0
            ? `-${target.estimatedPrice} ${isAr ? 'د.م' : 'MAD'}`
            : isAr
            ? 'أُعيد للمذكرة'
            : 'Retiré',
        deltaTone: 'amber',
        memoAnim: 'erase',
      });
    }
  };

  const handlePickVisiblePending = () => {
    const visibleIds = new Set(filteredItems.filter((it) => !it.checked).map((it) => it.id));
    if (visibleIds.size === 0) return;
    playTapSound();
    persistItems(items.map((it) => (visibleIds.has(it.id) ? { ...it, checked: true } : it)));
    triggerBasketFeedback('wiggle', {
      emoji: '🛒',
      delta: `+${visibleIds.size}`,
      deltaTone: 'emerald',
      memoAnim: 'check',
      toast: isAr
        ? `تم وضع ${visibleIds.size} صنف داخل القُفّة`
        : `${visibleIds.size} article(s) placés dans la Qoffa`,
    });
  };

  const handleClearSelection = () => {
    if (checkedItems.length === 0) return;
    playTapSound();
    persistItems(items.map((it) => ({ ...it, checked: false })));
    setCustomCheckoutTotal('');
    setCheckoutPlaceOverrideId('auto');
    if (activeFilter === 'in_basket') setActiveFilter('all');
    triggerBasketFeedback('unpick', {
      delta: isAr ? 'تفريغ القُفّة' : 'Vidé',
      deltaTone: 'amber',
      memoAnim: 'erase',
    });
  };

  const handleDeleteItem = (id: string) => {
    if (removingIds.has(id)) return;
    playDeleteSound();
    setRemovingIds((prev) => {
      const next = new Set(prev);
      next.add(id);
      return next;
    });
    if (editingId === id) setEditingId(null);

    scheduleMiscTimer(() => {
      const next = itemsRef.current.filter((it) => it.id !== id);
      persistItems(next);
      setRemovingIds((prev) => {
        const nextSet = new Set(prev);
        nextSet.delete(id);
        return nextSet;
      });
    }, 230);

    triggerBasketFeedback('delete', {
      delta: isAr ? 'تم المسح' : 'Effacé',
      deltaTone: 'rose',
      memoAnim: 'erase',
      memoCue: 'eraser',
    });
  };

  const startEditItem = (it: ShoppingListItem) => {
    playTapSound();
    const dest = resolveItemDestination(it);
    setEditingId(it.id);
    setEditName(it.name);
    setEditQty(it.quantity);
    setEditPrice(it.estimatedPrice > 0 ? String(it.estimatedPrice) : '');
    setEditCategory(it.category || 'groceries');
    setEditPlaceId(dest.placeId || 'auto');
  };

  const saveEditItem = (id: string) => {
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

    persistItems(
      items.map((it) =>
        it.id === id
          ? {
              ...it,
              name: trimmed,
              quantity: safeQty,
              estimatedPrice: safePrice,
              category: editCategory,
              placeId: finalPlaceId,
              placeName: finalPlaceName,
            }
          : it
      )
    );
    rememberGroceryItem(trimmed, safeQty, safePrice, editCategory, finalPlaceId, finalPlaceName);
    setEditingId(null);
    triggerBasketFeedback('edit', {
      memoAnim: 'write',
      memoCue: 'pen',
      toast: isAr
        ? `تم التحديث · الوجهة: ${finalPlaceName}`
        : `Mis à jour · ${finalPlaceName}`,
    });
  };

  const handleCheckoutBasket = () => {
    if (checkedItems.length === 0) return;
    playSuccessSound();

    const nextFreq = [...frequentGroceries];
    checkedItems.forEach((sel) => {
      const dest = resolveItemDestination(sel);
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
          category: sel.category || nextFreq[idx].category,
          preferredPlaceId: dest.placeId || nextFreq[idx].preferredPlaceId,
          preferredPlaceName: dest.placeName || nextFreq[idx].preferredPlaceName,
        };
      } else {
        nextFreq.unshift({
          id: `fg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: sel.name,
          defaultQuantity: sel.quantity || '1',
          lastPrice: sel.estimatedPrice || 0,
          category: sel.category || 'groceries',
          preferredPlaceId: dest.placeId,
          preferredPlaceName: dest.placeName,
          count: 1,
          lastUsedAt: Date.now(),
        });
      }
    });
    persistFrequent(nextFreq);

    const todayStr = formatToDateStr(new Date());
    const nowTime = new Date().toTimeString().slice(0, 5);
    const summaryNames =
      checkedItems
        .map((s) => s.name)
        .slice(0, 3)
        .join('، ') + (checkedItems.length > 3 ? ` (+${checkedItems.length - 3})` : '');

    const finalAmount = Number((effectiveCheckoutAmount || 0).toFixed(2));
    const allHousehold = checkedItems.every((i) => i.category === 'household');
    const inferredNature: ExpenseNatureCategory = allHousehold ? 'essentials' : 'food';

    const chosenDest = effectiveCheckoutDestination;
    if (chosenDest?.placeId) {
      markSavedPlaceUsed(chosenDest.placeId);
    }

    if (finalAmount > 0) {
      const descPrefix = chosenDest?.placeName
        ? isAr
          ? `تقدية (${chosenDest.placeName}): `
          : `Courses (${chosenDest.placeName}) : `
        : isAr
        ? 'تقدية السلة: '
        : 'Panier courses : ';

      onAddExpense(
        effectiveCheckoutEnvelope ? effectiveCheckoutEnvelope.id : '',
        finalAmount,
        `${descPrefix}${summaryNames}`,
        todayStr,
        resolveExpenseWeekNumber(todayStr, todayBudget),
        nowTime,
        undefined,
        todayBudget.id,
        checkoutSource,
        inferredNature
      );
    }

    const purchaseRecord: ShoppingPurchaseRecord = {
      id: `shp-${Date.now()}`,
      date: todayStr,
      time: nowTime,
      itemsCount: checkedItems.length,
      itemNames: checkedItems.map((c) => c.name),
      totalAmount: finalAmount,
      paymentSource: checkoutSource,
      envelopeName: effectiveCheckoutEnvelope?.name,
      placeId: chosenDest?.placeId,
      placeName: chosenDest?.placeName,
      createdAt: Date.now(),
    };
    persistHistory([purchaseRecord, ...history]);

    persistItems(items.filter((i) => !i.checked));
    setCustomCheckoutTotal('');
    setCheckoutPlaceOverrideId('auto');
    if (activeFilter === 'in_basket') setActiveFilter('all');

    triggerBasketFeedback('checkout', {
      emoji: '🛍️',
      delta: finalAmount > 0 ? `-${formatMAD(finalAmount, lang)}` : `✓ ${checkedItems.length}`,
      deltaTone: 'emerald',
      sparkles: true,
      memoAnim: 'checkout',
      memoCue: 'stamp',
      toast:
        finalAmount > 0
          ? isAr
            ? `تم الشراء من ${chosenDest?.placeName || 'القُفّة'} وخصم ${formatMAD(finalAmount, lang)}!`
            : `Achat validé (${formatMAD(finalAmount, lang)}) · ${chosenDest?.placeName || ''}`
          : isAr
          ? `تم إنهاء ${checkedItems.length} صنف من القُفّة بنجاح`
          : `${checkedItems.length} article(s) validés`,
    });

    if (onBasketPurchaseBurst) {
      onBasketPurchaseBurst(
        isAr ? 'تمت التقدية بنجاح' : 'Courses validées',
        finalAmount > 0
          ? `${chosenDest?.placeName ? `${chosenDest.placeName} · ` : ''}${formatMAD(
              finalAmount,
              lang
            )}`
          : summaryNames
      );
    }
  };

  const handleCopyList = async () => {
    if (items.length === 0) return;
    playTapSound();
    const todayStr = formatToDateStr(new Date());
    const lines = [
      isAr ? `🛒 سلة التقدية الذكية (${todayStr})` : `🛒 Panier intelligent (${todayStr})`,
      ...items.map((it, idx) => {
        const dest = resolveItemDestination(it);
        return `${idx + 1}. ${it.checked ? '[✓]' : '[ ]'} ${it.name} (${it.quantity}) — 📍 ${
          dest.placeName
        }${it.estimatedPrice > 0 ? ` — ${formatMAD(it.estimatedPrice, lang)}` : ''}`;
      }),
      isAr
        ? `تكلفة السلة المختارة: ${formatMAD(checkedEstimatedTotal, lang)} | إجمالي اللائحة: ${formatMAD(
            allEstimatedTotal,
            lang
          )}`
        : `Panier : ${formatMAD(checkedEstimatedTotal, lang)} | Liste totale : ${formatMAD(
            allEstimatedTotal,
            lang
          )}`,
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      triggerBasketFeedback('bounce', {
        toast: isAr ? 'تم نسخ اللائحة مع الوجهات والتكلفة' : 'Liste copiée avec lieux et coûts',
      });
    } catch {
      // Clipboard API may be unavailable in insecure contexts
    }
  };

  const handleDownloadPng = async () => {
    if (items.length === 0) return;
    playTapSound();
    setIsExportingPng(true);
    try {
      const resolvedItems = items.map((it) => {
        const dest = resolveItemDestination(it);
        return {
          ...it,
          placeId: dest.placeId ?? it.placeId,
          placeName: dest.placeName || it.placeName,
        };
      });
      const ok = await downloadShoppingPng(resolvedItems, lang);
      if (ok) {
        triggerBasketFeedback('bounce', {
          toast: isAr ? 'تم حفظ صورة لائحة التقدية (PNG)' : 'Image PNG téléchargée',
        });
      }
    } finally {
      setIsExportingPng(false);
    }
  };

  const handleAddEntriesFromMemo = (entries: ParsedMemoEntry[], mode: 'smart' | 'manual') => {
    if (entries.length === 0) return;
    const now = Date.now();
    const created: ShoppingListItem[] = entries.map((entry, idx) => ({
      id: `sh-${now}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
      name: entry.name.trim(),
      quantity: entry.quantity.trim() || '1',
      estimatedPrice:
        Number.isFinite(entry.estimatedPrice) && entry.estimatedPrice > 0
          ? Number(entry.estimatedPrice.toFixed(2))
          : 0,
      checked: false,
      category: entry.category,
      placeId: entry.placeId,
      placeName: entry.placeName,
    }));

    const nextItems = [...created, ...itemsRef.current];
    persistItems(nextItems);

    // Batch-update frequent groceries outside any updater
    let nextFreq = [...frequentGroceries];
    for (const entry of created) {
      const norm = entry.name.trim().toLowerCase();
      if (!norm) continue;
      const existingIdx = nextFreq.findIndex((fg) => fg.name.trim().toLowerCase() === norm);
      if (existingIdx >= 0) {
        const fg = nextFreq[existingIdx];
        nextFreq[existingIdx] = {
          ...fg,
          count: fg.count + 1,
          lastUsedAt: now,
          defaultQuantity: entry.quantity || fg.defaultQuantity,
          lastPrice: entry.estimatedPrice > 0 ? entry.estimatedPrice : fg.lastPrice,
          category: entry.category,
          preferredPlaceId: entry.placeId || fg.preferredPlaceId,
          preferredPlaceName: entry.placeName || fg.preferredPlaceName,
        };
      } else {
        nextFreq = [
          {
            id: `fg-${now}-${Math.random().toString(36).slice(2, 6)}`,
            name: entry.name,
            defaultQuantity: entry.quantity || '1',
            lastPrice: entry.estimatedPrice > 0 ? entry.estimatedPrice : 0,
            category: entry.category,
            preferredPlaceId: entry.placeId,
            preferredPlaceName: entry.placeName,
            count: 1,
            lastUsedAt: now,
          },
          ...nextFreq,
        ];
      }
    }
    persistFrequent(nextFreq);

    const first = created[0];
    setRecentAddedId(first.id);
    window.setTimeout(() => {
      setRecentAddedId((prev) => (prev === first.id ? null : prev));
    }, 850);

    const addedTotal = created.reduce((s, it) => s + (Number(it.estimatedPrice) || 0), 0);
    triggerBasketFeedback('bounce', {
      emoji: CATEGORY_EMOJI[first.category],
      delta: addedTotal > 0 ? `+${addedTotal}` : `+${created.length}`,
      deltaTone: 'emerald',
      memoAnim: 'write',
      memoCue: 'pen',
      toast:
        created.length === 1
          ? isAr
            ? mode === 'smart'
              ? `تم التسجيل الذكي: ${first.name} (${first.placeName || ''})`
              : `تمت إضافة ${first.name} للمذكرة`
            : `Ajouté : ${first.name}`
          : isAr
          ? `تم تسجيل ${created.length} مشتريات ذكياً في المذكرة`
          : `${created.length} articles ajoutés au mémo`,
    });
  };


  const handleUpdateItemFromMemo = (
    id: string,
    patch: {
      name: string;
      quantity: string;
      estimatedPrice: number;
      category: ShoppingListItem['category'];
      placeId?: string;
      placeName?: string;
    }
  ) => {
    const trimmed = patch.name.trim();
    if (!trimmed) return;
    const safePrice =
      Number.isFinite(patch.estimatedPrice) && patch.estimatedPrice > 0
        ? Number(patch.estimatedPrice.toFixed(2))
        : 0;
    const safeQty = patch.quantity.trim() || '1';
    const next = itemsRef.current.map((it) =>
      it.id === id
        ? {
            ...it,
            name: trimmed,
            quantity: safeQty,
            estimatedPrice: safePrice,
            category: patch.category,
            placeId: patch.placeId,
            placeName: patch.placeName,
          }
        : it
    );
    persistItems(next);
    rememberGroceryItem(trimmed, safeQty, safePrice, patch.category, patch.placeId, patch.placeName);
    triggerBasketFeedback('edit', {
      memoAnim: 'write',
      memoCue: 'pen',
      toast: isAr ? `تم تعديل ${trimmed}` : `${trimmed} modifié`,
    });
  };

  const handleReAddFromHistory = (record: ShoppingPurchaseRecord) => {
    playTapSound();
    const existingLower = new Set(items.map((i) => i.name.trim().toLowerCase()));
    const toAdd: ShoppingListItem[] = [];
    record.itemNames.forEach((nm, idx) => {
      if (!existingLower.has(nm.trim().toLowerCase())) {
        const freqMatch = frequentGroceries.find(
          (fg) => fg.name.trim().toLowerCase() === nm.trim().toLowerCase()
        );
        const cat = freqMatch?.category || detectShoppingCategory(nm);
        const smartPlace = detectSmartPlaceForGrocery(nm, cat, savedPlaces, frequentGroceries);
        toAdd.push({
          id: `sh-${Date.now()}-${idx}`,
          name: nm,
          quantity: freqMatch?.defaultQuantity || '1',
          estimatedPrice: freqMatch?.lastPrice || 0,
          checked: false,
          category: cat,
          placeId: freqMatch?.preferredPlaceId || record.placeId || smartPlace.placeId,
          placeName: freqMatch?.preferredPlaceName || record.placeName || smartPlace.placeName,
        });
      }
    });
    if (toAdd.length === 0) {
      triggerBasketFeedback('wiggle', {
        toast: isAr
          ? 'جميع أصناف هذه التقدية موجودة بالفعل في اللائحة'
          : 'Tous ces articles sont déjà dans la liste',
      });
      return;
    }
    persistItems([...toAdd, ...items]);
    triggerBasketFeedback('bounce', {
      emoji: '🧺',
      delta: `+${toAdd.length}`,
      deltaTone: 'emerald',
      memoAnim: 'write',
      memoCue: 'pen',
      toast: isAr
        ? `تمت إعادة ${toAdd.length} صنف إلى مذكرة التقدية`
        : `${toAdd.length} article(s) réajouté(s)`,
    });
  };

  const filteredItems = useMemo(() => {
    let base = items;
    if (activePlaceFilter !== 'all') {
      base = base.filter((it) => {
        const dest = resolveItemDestination(it);
        return (dest.placeId || dest.placeName) === activePlaceFilter;
      });
    }
    if (activeFilter === 'all') return base;
    if (activeFilter === 'pending') return base.filter((i) => !i.checked);
    if (activeFilter === 'in_basket') return base.filter((i) => i.checked);
    return base.filter((it) => (it.category || 'groceries') === activeFilter);
  }, [items, activeFilter, activePlaceFilter, savedPlaces, frequentGroceries]);

  const visiblePendingCount = useMemo(
    () => filteredItems.filter((it) => !it.checked).length,
    [filteredItems]
  );

  const activeNamesLower = useMemo(
    () => new Set(items.map((i) => i.name.trim().toLowerCase())),
    [items]
  );

  // Category-aware visual items inside the enlarged Moroccan Qoffa
  const activeVisualSource = checkedItems.length > 0 ? checkedItems : items;
  const qoffaHasVeg = activeVisualSource.some((i) => i.category === 'vegetables');
  const qoffaHasGroceries = activeVisualSource.some((i) => i.category === 'groceries');
  const qoffaHasMeat = activeVisualSource.some((i) => i.category === 'meat');
  const qoffaHasHousehold = activeVisualSource.some((i) => i.category === 'household');

  const basketProgressPct =
    items.length > 0 ? Math.round((checkedItems.length / items.length) * 100) : 0;

  const basketAnimClass =
    basketAnim === 'bounce'
      ? 'basket-anim-bounce'
      : basketAnim === 'wiggle'
      ? 'basket-anim-wiggle'
      : basketAnim === 'unpick'
      ? 'basket-anim-unpick'
      : basketAnim === 'edit'
      ? 'basket-anim-edit'
      : basketAnim === 'delete'
      ? 'basket-anim-delete'
      : basketAnim === 'nod'
      ? 'basket-anim-nod'
      : basketAnim === 'checkout'
      ? 'basket-anim-checkout'
      : '';

  const memoAnimClass =
    memoAnim === 'write'
      ? 'memo-anim-write'
      : memoAnim === 'check'
      ? 'memo-anim-check'
      : memoAnim === 'erase'
      ? 'memo-anim-erase'
      : memoAnim === 'checkout'
      ? 'memo-anim-checkout'
      : '';

  const checkoutVariance =
    isCustomTotalActive && checkedEstimatedTotal > 0
      ? Number((effectiveCheckoutAmount - checkedEstimatedTotal).toFixed(2))
      : 0;

  return (
    <section
      aria-label={isAr ? 'سلة التقدية الذكية ومذكرة المشتريات' : 'Panier intelligent et mémo courses'}
      className="bg-white dark:bg-[#111827] rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-x-clip"
    >
      {/* 1. Compact Medium Header Bar */}
      <div className="rounded-t-3xl bg-gradient-to-br from-[#0A2524] via-[#0F3F3B] to-[#0D3230] text-white px-4 py-3 sm:px-5 sm:py-3.5 border-b border-white/10">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-extrabold text-white leading-snug tracking-tight">
              {isAr ? 'قُفّة التقدية الذكية والمذكرة التفاعلية' : 'Qoffa intelligente & mémo interactif'}
            </h2>
            <p className="text-[11px] text-emerald-100/80 mt-0.5 font-mono tabular-nums">
              {isAr
                ? `${items.length} أصناف · ${checkedItems.length} داخل القُفّة · ${destinationSummary.length} وجهات`
                : `${items.length} articles · ${checkedItems.length} dans la Qoffa · ${destinationSummary.length} lieux`}
            </p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleCopyList}
              disabled={items.length === 0}
              title={isAr ? 'نسخ اللائحة مع الوجهات' : 'Copier la liste'}
              aria-label={isAr ? 'نسخ اللائحة مع الوجهات' : 'Copier la liste'}
              className="tactile-touch w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 disabled:opacity-35 text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleDownloadPng}
              disabled={items.length === 0 || isExportingPng}
              title={isAr ? 'حفظ صورة لائحة التقدية (PNG)' : 'Enregistrer image PNG'}
              aria-label={isAr ? 'حفظ صورة لائحة التقدية (PNG)' : 'Enregistrer image PNG'}
              className="tactile-touch h-9 px-2.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/30 disabled:opacity-35 text-emerald-100 flex items-center justify-center gap-1.5 text-[11px] font-extrabold transition-colors cursor-pointer"
            >
              <ImageDown className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">{isAr ? 'حفظ صورة' : 'Image'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                playTapSound();
                triggerBasketFeedback('nod');
                setShowHistory((v) => !v);
              }}
              title={isAr ? 'سجل التقديات السابقة' : 'Historique des courses'}
              aria-label={isAr ? 'سجل التقديات السابقة' : 'Historique des courses'}
              className={`tactile-touch w-9 h-9 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
                showHistory
                  ? 'bg-emerald-400 text-slate-950'
                  : 'bg-white/10 hover:bg-white/20 text-white'
              }`}
            >
              <History className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* 2. Unified Interactive Workspace: Sticky Qoffa + Memo + Direct Buttons Adjacent to Form & List on Both Mobile & Desktop */}
      <div
        className={`grid grid-cols-1 lg:grid-cols-12 gap-3.5 sm:gap-4 items-start ${
          compact ? 'p-3 sm:p-4' : 'p-3.5 sm:p-5'
        }`}
      >
        {/* LEFT / TOP STICKY STAGE (lg:sticky): Enlarged Interactive Qoffa + Live Memo Notepad + Direct Qoffa Action Buttons */}
        <div className="lg:col-span-5 lg:sticky lg:top-4 space-y-2.5">
          <div className="rounded-2xl bg-gradient-to-br from-[#0A2524] via-[#0F3F3B] to-[#0D3230] text-white p-3 sm:p-3.5 space-y-3 shadow-sm border border-teal-800/40">
            {/* Side-by-Side Duo on BOTH Mobile & Desktop (grid-cols-12) */}
            <div className="grid grid-cols-12 gap-2.5 items-stretch">
              {/* A. Enlarged Reactive Moroccan Qoffa Logo Stage */}
              <div className="col-span-5 rounded-2xl bg-white/[0.08] border border-white/12 p-2.5 flex flex-col items-center justify-center text-center relative min-h-[168px]">
                <div className="relative flex items-center justify-center w-24 h-24 sm:w-28 sm:h-28">
                  {/* Flying Category Emoji Dropping into the Qoffa */}
                  {flyingToken && (
                    <span
                      key={`token-${flyingToken.key}`}
                      aria-hidden="true"
                      className="basket-token-drop absolute -top-2 inset-x-0 flex justify-center text-xl sm:text-2xl pointer-events-none z-20"
                    >
                      {flyingToken.emoji}
                    </span>
                  )}

                  {/* Floating Delta Badge (RTL/LTR dead-center aligned) */}
                  {floatDelta && (
                    <div
                      key={`delta-${floatDelta.key}`}
                      aria-hidden="true"
                      className="basket-float-delta absolute -top-3 inset-x-0 flex justify-center pointer-events-none z-30"
                    >
                      <span
                        className={`whitespace-nowrap text-[10.5px] font-black font-mono px-2 py-0.5 rounded-lg shadow-md ${
                          floatDelta.tone === 'rose'
                            ? 'bg-rose-500 text-white'
                            : floatDelta.tone === 'amber'
                            ? 'bg-amber-400 text-slate-950'
                            : 'bg-emerald-400 text-slate-950'
                        }`}
                      >
                        {floatDelta.label}
                      </span>
                    </div>
                  )}

                  {/* Checkout Sparkles Burst */}
                  {sparklesKey !== null && (
                    <div
                      key={`sparkles-${sparklesKey}`}
                      aria-hidden="true"
                      className="basket-sparkle-pop absolute inset-0 flex items-center justify-center pointer-events-none z-20"
                    >
                      <Sparkles className="w-16 h-16 sm:w-20 sm:h-20 text-amber-300" />
                    </div>
                  )}

                  {/* Large Interactive Qoffa Button */}
                  <button
                    type="button"
                    onClick={() => {
                      playTapSound();
                      triggerBasketFeedback('wiggle', {
                        emoji: '🧺',
                        memoAnim: 'check',
                        toast:
                          checkedItems.length > 0
                            ? isAr
                              ? `داخل القُفّة: ${checkedItems.length} أصناف بتكلفة ${formatMAD(
                                  effectiveCheckoutAmount,
                                  lang
                                )}`
                              : `Qoffa : ${checkedItems.length} article(s) · ${formatMAD(
                                  effectiveCheckoutAmount,
                                  lang
                                )}`
                            : isAr
                            ? 'اضغط على أي صنف في المذكرة أو اللائحة لوضعه داخل القُفّة'
                            : 'Appuyez sur un article du mémo pour le placer dans la Qoffa',
                      });
                    }}
                    aria-label={isAr ? 'التفاعل مع قُفّة التقدية' : 'Interagir avec la Qoffa'}
                    className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl bg-gradient-to-b from-white/14 to-white/5 hover:from-white/20 hover:to-white/10 border border-white/15 flex items-center justify-center cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300 shadow-inner"
                  >
                    <svg
                      viewBox="0 0 96 96"
                      className={`w-[88px] h-[88px] sm:w-[104px] sm:h-[104px] drop-shadow-md ${basketAnimClass}`}
                      fill="none"
                      aria-hidden="true"
                    >
                      <ellipse cx="48" cy="84" rx="28" ry="4.5" fill="#041514" fillOpacity="0.45" />
                      <path
                        d="M31 40C31 24 38 15 48 15C58 15 65 24 65 40"
                        stroke="#B45309"
                        strokeWidth="4.5"
                        strokeLinecap="round"
                      />
                      <path
                        d="M27 42C27 23 35.5 13 48 13C60.5 13 69 23 69 42"
                        stroke="#FDE68A"
                        strokeWidth="4"
                        strokeLinecap="round"
                      />

                      {qoffaHasVeg && (
                        <g className="qoffa-grocery-pop">
                          <circle cx="31" cy="36" r="8.5" fill="#34D399" />
                          <circle cx="36" cy="31" r="6.5" fill="#10B981" />
                          <circle cx="26" cy="33" r="5" fill="#6EE7B7" />
                          <circle cx="64" cy="37" r="7.5" fill="#FB7185" />
                          <path
                            d="M64 29L66.5 26"
                            stroke="#6EE7B7"
                            strokeWidth="2.4"
                            strokeLinecap="round"
                          />
                        </g>
                      )}

                      {qoffaHasGroceries && (
                        <g className="qoffa-grocery-pop">
                          <rect
                            x="46"
                            y="19"
                            width="11"
                            height="24"
                            rx="5.5"
                            transform="rotate(14 51.5 31)"
                            fill="#FBBF24"
                            stroke="#D97706"
                            strokeWidth="1.2"
                          />
                          <path
                            d="M48 25L53 27"
                            stroke="#FEF3C7"
                            strokeWidth="1.6"
                            strokeLinecap="round"
                          />
                          <path
                            d="M46.5 31L51.5 33"
                            stroke="#FEF3C7"
                            strokeWidth="1.6"
                            strokeLinecap="round"
                          />
                        </g>
                      )}

                      {qoffaHasMeat && (
                        <g className="qoffa-grocery-pop">
                          <rect
                            x="53"
                            y="28"
                            width="13"
                            height="13"
                            rx="3.5"
                            transform="rotate(-8 59.5 34.5)"
                            fill="#FDA4AF"
                            stroke="#E11D48"
                            strokeWidth="1.3"
                          />
                          <path
                            d="M55 34H64"
                            stroke="#FFF1F2"
                            strokeWidth="1.5"
                            strokeLinecap="round"
                          />
                        </g>
                      )}

                      {qoffaHasHousehold && (
                        <g className="qoffa-grocery-pop">
                          <rect
                            x="37"
                            y="23"
                            width="10"
                            height="17"
                            rx="2.5"
                            fill="#38BDF8"
                            stroke="#0284C7"
                            strokeWidth="1.2"
                          />
                          <rect x="39.5" y="19" width="5" height="4" rx="1" fill="#BAE6FD" />
                        </g>
                      )}

                      <rect x="14" y="39" width="68" height="9" rx="4.5" fill="#F59E0B" />
                      <path
                        d="M18 43.5H78"
                        stroke="#FEF3C7"
                        strokeOpacity="0.6"
                        strokeWidth="2"
                        strokeDasharray="4 4"
                        strokeLinecap="round"
                      />
                      <path
                        d="M18 48H78L71 75.5C70.1 79.2 66.8 81.8 63 81.8H33C29.2 81.8 25.9 79.2 25 75.5L18 48Z"
                        fill="#D97706"
                      />
                      <path
                        d="M30 49L33.5 80.5"
                        stroke="#FEF3C7"
                        strokeOpacity="0.42"
                        strokeWidth="2.4"
                        strokeLinecap="round"
                      />
                      <path
                        d="M42 49L43.5 80.5"
                        stroke="#FEF3C7"
                        strokeOpacity="0.42"
                        strokeWidth="2.4"
                        strokeLinecap="round"
                      />
                      <path
                        d="M54 49L52.5 80.5"
                        stroke="#FEF3C7"
                        strokeOpacity="0.42"
                        strokeWidth="2.4"
                        strokeLinecap="round"
                      />
                      <path
                        d="M66 49L62.5 80.5"
                        stroke="#FEF3C7"
                        strokeOpacity="0.42"
                        strokeWidth="2.4"
                        strokeLinecap="round"
                      />
                      <path d="M21 58H75" stroke="#92400E" strokeOpacity="0.48" strokeWidth="2.4" />
                      <path
                        d="M23.5 67.5H72.5"
                        stroke="#92400E"
                        strokeOpacity="0.48"
                        strokeWidth="2.4"
                      />
                      <path
                        d="M26.5 76H69.5"
                        stroke="#92400E"
                        strokeOpacity="0.4"
                        strokeWidth="2"
                      />
                      <rect
                        x="41"
                        y="56"
                        width="14"
                        height="10"
                        rx="3"
                        fill="#92400E"
                        fillOpacity="0.7"
                      />
                      <circle cx="48" cy="61" r="2.2" fill="#FDE68A" />
                    </svg>
                  </button>

                  {/* Count Badge */}
                  <span
                    className={`absolute -bottom-1 -end-1 min-w-[24px] h-[24px] px-1.5 rounded-full text-[11px] font-black font-mono tabular-nums flex items-center justify-center shadow-md border-2 border-[#0D3230] transition-colors ${
                      checkedItems.length > 0
                        ? 'bg-emerald-400 text-slate-950'
                        : 'bg-amber-300 text-slate-950'
                    }`}
                  >
                    {checkedItems.length > 0 ? checkedItems.length : items.length}
                  </span>
                </div>

                <div className="mt-2 space-y-0.5 w-full">
                  <p className="text-[11px] font-extrabold text-white truncate">
                    {checkedItems.length > 0
                      ? isAr
                        ? `في القُفّة: ${checkedItems.length}/${items.length}`
                        : `Qoffa : ${checkedItems.length}/${items.length}`
                      : isAr
                      ? `القُفّة (${items.length})`
                      : `Qoffa (${items.length})`}
                  </p>
                  <p className="text-[11px] font-mono tabular-nums font-bold text-emerald-300 truncate">
                    {checkedItems.length > 0
                      ? formatMAD(effectiveCheckoutAmount, lang)
                      : formatMAD(allEstimatedTotal, lang)}
                  </p>
                </div>
              </div>

              {/* B. Interactive Live Shopping List Memo Notepad (مذكرة لائحة التقدية التفاعلية) */}
              <div className="col-span-7 flex flex-col min-w-0">
                <div
                  className={`relative flex-1 rounded-2xl bg-[#FFFDF7] dark:bg-[#1E2430] text-slate-800 dark:text-slate-100 border border-amber-200/90 dark:border-slate-700 shadow-md overflow-hidden flex flex-col ${memoAnimClass}`}
                >
                  {/* Spiral Notebook Binding Rings */}
                  <div
                    aria-hidden="true"
                    className="flex items-center justify-around px-3 pt-1.5 pb-1 bg-amber-100/80 dark:bg-slate-800/90 border-b border-amber-200/90 dark:border-slate-700"
                  >
                    {[0, 1, 2, 3, 4, 5].map((ring) => (
                      <span
                        key={ring}
                        className="w-3 h-1.5 rounded-full bg-slate-400/80 dark:bg-slate-500 shadow-inner border border-slate-500/40"
                      />
                    ))}
                  </div>

                  {/* Memo Header Bar */}
                  <div className="px-2 py-1.5 border-b border-sky-200/70 dark:border-slate-700/80 flex items-center justify-between gap-1 bg-[#FFFBF0] dark:bg-[#1A202C]">
                    <button
                      type="button"
                      onClick={() => {
                        playTapSound();
                        setIsMemoZoomOpen(true);
                      }}
                      title={isAr ? 'تكبير مذكرة التقدية للتسجيل الذكي واليدوي' : 'Agrandir le mémo'}
                      className="text-[11px] font-black text-slate-900 dark:text-amber-200 hover:text-teal-700 dark:hover:text-emerald-300 truncate transition-colors cursor-pointer"
                    >
                      {isAr ? 'مذكرة التقدية' : 'Mémo courses'}
                    </button>

                    <div className="flex items-center gap-1 shrink-0">
                      {memoCue?.kind === 'pen' && (
                        <span
                          key={`pen-${memoCue.key}`}
                          aria-hidden="true"
                          className="memo-pen-scribble text-xs font-bold text-teal-700 dark:text-emerald-400"
                        >
                          ✏️
                        </span>
                      )}
                      {memoCue?.kind === 'eraser' && (
                        <span
                          key={`eraser-${memoCue.key}`}
                          aria-hidden="true"
                          className="memo-eraser-rub text-xs font-bold text-rose-600 dark:text-rose-400"
                        >
                          🧹
                        </span>
                      )}
                      <span className="text-[10px] font-mono tabular-nums font-extrabold text-teal-800 dark:text-emerald-300">
                        {checkedItems.length}/{items.length}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          playTapSound();
                          setIsMemoZoomOpen(true);
                        }}
                        title={isAr ? 'تكبير المذكرة والتسجيل الذكي أو اليدوي' : 'Agrandir le mémo'}
                        aria-label={isAr ? 'تكبير المذكرة' : 'Agrandir le mémo'}
                        className="tactile-touch inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-amber-200/80 dark:bg-amber-900/50 hover:bg-amber-300 dark:hover:bg-amber-800/70 text-amber-950 dark:text-amber-200 text-[9.5px] font-black transition-colors cursor-pointer"
                      >
                        <Maximize2 className="w-2.5 h-2.5 shrink-0" />
                        <span>{isAr ? 'تكبير' : 'Zoom'}</span>
                      </button>
                    </div>
                  </div>

                  {/* Ruled Paper Checklist Body (Directly interactive: tap to check or erase!) */}
                  <div className="memo-ruled-paper relative flex-1 px-2.5 py-1.5 space-y-0.5 max-h-[140px] sm:max-h-[164px] overflow-y-auto">
                    {memoCue?.kind === 'stamp' && (
                      <div
                        key={`stamp-${memoCue.key}`}
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center"
                      >
                        <div className="memo-stamp-paid px-3.5 py-1 rounded-xl border-2 border-emerald-600 bg-emerald-50/95 dark:bg-emerald-950/95 text-emerald-700 dark:text-emerald-300 text-xs sm:text-sm font-black tracking-wide shadow-md">
                          {isAr ? 'تم الشراء ✓' : 'PAYÉ ✓'}
                        </div>
                      </div>
                    )}

                    {items.length === 0 ? (
                      <div className="h-full min-h-[96px] flex flex-col items-center justify-center text-center py-2 px-1">
                        <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400 leading-snug">
                          {isAr
                            ? 'المذكرة فارغة — أضف مشترى ليُكتب هنا فوراً'
                            : 'Mémo vide — ajoutez un article'}
                        </p>
                      </div>
                    ) : (
                      items.map((it) => {
                        const isRemoving = removingIds.has(it.id);
                        const isJustAdded = recentAddedId === it.id;
                        const isJustPicked = recentPickedId === it.id;
                        return (
                          <div
                            key={it.id}
                            className={`flex items-center justify-between gap-1 min-h-[28px] py-0.5 border-b border-sky-200/45 dark:border-slate-700/50 last:border-b-0 ${
                              isJustAdded ? 'basket-item-enter' : ''
                            } ${isJustPicked ? 'basket-item-picked' : ''} ${
                              isRemoving ? 'basket-item-remove' : ''
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => handleTogglePickIntoBasket(it.id)}
                              className="flex items-center gap-1.5 min-w-0 flex-1 text-start cursor-pointer py-0.5"
                              title={
                                it.checked
                                  ? isAr
                                    ? 'إرجاع من القُفّة'
                                    : 'Retirer'
                                  : isAr
                                  ? 'وضع في القُفّة'
                                  : 'Dans la Qoffa'
                              }
                            >
                              <span
                                className={`w-3.5 h-3.5 rounded flex items-center justify-center shrink-0 border transition-colors ${
                                  it.checked
                                    ? 'bg-emerald-600 border-emerald-600 text-white'
                                    : 'border-slate-400 dark:border-slate-500 bg-white dark:bg-slate-800'
                                }`}
                              >
                                {it.checked && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                              </span>
                              <span
                                className={`text-[11px] font-bold truncate ${
                                  it.checked
                                    ? 'line-through text-emerald-700 dark:text-emerald-400 opacity-80'
                                    : 'text-slate-800 dark:text-slate-100'
                                }`}
                              >
                                {it.name}
                              </span>
                            </button>

                            <div className="flex items-center gap-0.5 shrink-0">
                              <span className="text-[10px] font-mono tabular-nums font-extrabold text-slate-600 dark:text-slate-300">
                                {it.estimatedPrice > 0 ? `${it.estimatedPrice}` : '—'}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleDeleteItem(it.id)}
                                title={isAr ? 'مسح من المذكرة' : 'Effacer'}
                                aria-label={isAr ? `مسح ${it.name}` : `Effacer ${it.name}`}
                                className="w-5 h-5 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 flex items-center justify-center transition-colors cursor-pointer"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>

                  {/* Memo Footer Summary Strip + 1-Tap Save Image */}
                  <div className="px-2 py-1 bg-amber-50/90 dark:bg-slate-800/80 border-t border-amber-200/80 dark:border-slate-700 flex items-center justify-between gap-1 text-[10px] font-mono tabular-nums">
                    <span className="font-bold text-slate-600 dark:text-slate-300 truncate">
                      ✓ {formatMAD(effectiveCheckoutAmount, lang)} / {formatMAD(allEstimatedTotal, lang)}
                    </span>
                    <button
                      type="button"
                      onClick={handleDownloadPng}
                      disabled={items.length === 0 || isExportingPng}
                      title={isAr ? 'حفظ صورة لائحة التقدية' : 'Enregistrer image PNG'}
                      aria-label={isAr ? 'حفظ صورة لائحة التقدية' : 'Enregistrer image PNG'}
                      className="tactile-touch inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-[9.5px] font-sans font-extrabold shrink-0 transition-colors cursor-pointer"
                    >
                      <ImageDown className="w-2.5 h-2.5 shrink-0" />
                      <span>{isAr ? 'حفظ صورة' : 'PNG'}</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* C. Direct Adjacent Qoffa Action Buttons Bar (Immediately touching Qoffa & Memo on BOTH Mobile & Desktop!) */}
            <div className="grid grid-cols-2 gap-2">
              {/* Dedicated Toggle Button for Add Item Form (Name, Place, Category) */}
              <button
                type="button"
                onClick={() => {
                  playTapSound();
                  const next = !showAddForm;
                  setShowAddForm(next);
                  if (next) {
                    window.requestAnimationFrame(() => addInputRef.current?.focus());
                  }
                  triggerBasketFeedback('nod');
                }}
                aria-expanded={showAddForm}
                className={`tactile-touch min-h-[42px] px-2.5 py-2 rounded-xl border text-[11px] font-extrabold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                  showAddForm
                    ? 'bg-amber-300 border-amber-200 text-slate-950 shadow-sm'
                    : 'bg-white/14 hover:bg-white/22 border-white/20 text-white'
                }`}
              >
                {showAddForm ? (
                  <ChevronUp className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <Plus className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                )}
                <span className="truncate">
                  {showAddForm
                    ? isAr
                      ? 'إخفاء الإضافة'
                      : 'Masquer ajout'
                    : isAr
                    ? 'إضافة مشترى'
                    : 'Ajouter article'}
                </span>
              </button>

              {/* Pick All Visible Pending */}
              <button
                type="button"
                onClick={handlePickVisiblePending}
                disabled={visiblePendingCount === 0}
                className="tactile-touch min-h-[42px] px-2.5 py-2 rounded-xl bg-white/12 hover:bg-white/20 disabled:opacity-35 border border-white/15 text-white text-[11px] font-extrabold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                <CheckCheck className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                <span className="truncate">
                  {isAr
                    ? `وضع الكل (${visiblePendingCount})`
                    : `Tout (${visiblePendingCount})`}
                </span>
              </button>

              {/* Clear Basket Selection */}
              <button
                type="button"
                onClick={handleClearSelection}
                disabled={checkedItems.length === 0}
                className="tactile-touch min-h-[42px] px-2.5 py-2 rounded-xl bg-white/10 hover:bg-white/18 disabled:opacity-35 border border-white/12 text-amber-200 text-[11px] font-extrabold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Eraser className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{isAr ? 'تفريغ القُفّة' : 'Vider'}</span>
              </button>

              {/* Quick Checkout */}
              <button
                type="button"
                onClick={handleCheckoutBasket}
                disabled={checkedItems.length === 0}
                className={`tactile-touch min-h-[42px] px-3 py-2 rounded-xl text-[11px] font-black inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                  checkedItems.length > 0
                    ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-md shadow-emerald-950/30'
                    : 'bg-white/8 text-white/45 border border-white/10 cursor-not-allowed'
                }`}
              >
                <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">
                  {checkedItems.length > 0
                    ? effectiveCheckoutAmount > 0
                      ? isAr
                        ? `شراء (${formatMAD(effectiveCheckoutAmount, lang)})`
                        : `Payer (${formatMAD(effectiveCheckoutAmount, lang)})`
                      : isAr
                      ? `تأكيد (${checkedItems.length})`
                      : `Valider (${checkedItems.length})`
                    : isAr
                    ? 'تأكيد الشراء'
                    : 'Confirmer'}
                </span>
              </button>
            </div>

            {/* Slim Live Progress Tracker */}
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2 text-[10.5px] font-mono tabular-nums text-emerald-100/85">
                <span className="truncate">
                  {isAr
                    ? `تقدّم القُفّة: ${checkedItems.length}/${items.length} (${basketProgressPct}%)`
                    : `Qoffa : ${checkedItems.length}/${items.length} (${basketProgressPct}%)`}
                </span>
                {weeklyFoodStats.weekAllocated > 0 && trackedBasketCost > 0 && (
                  <span className="font-bold text-emerald-200 shrink-0">
                    {isAr
                      ? `${basketBudgetImpactPct}% من ميزانية الأسبوع`
                      : `${basketBudgetImpactPct}% du budget`}
                  </span>
                )}
              </div>
              <div className="w-full h-1.5 rounded-full bg-white/15 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    budgetState === 'over'
                      ? 'bg-gradient-to-r from-rose-400 to-amber-300'
                      : 'bg-gradient-to-r from-emerald-400 to-teal-300'
                  }`}
                  style={{ width: `${Math.max(items.length > 0 ? 5 : 0, basketProgressPct)}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT / IMMEDIATELY ADJACENT INTERACTIVE CONTROLS & LIST (lg:col-span-7) */}
        <div className="lg:col-span-7 space-y-3 min-w-0">
          {/* Live Status Banner */}
          {statusFeedback && (
            <div
              role="status"
              className="basket-item-enter px-3.5 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200 text-xs font-bold flex items-center justify-between gap-2"
            >
              <span className="truncate">{statusFeedback}</span>
              <button
                type="button"
                onClick={() => setStatusFeedback(null)}
                aria-label={isAr ? 'إغلاق' : 'Fermer'}
                className="text-emerald-700 dark:text-emerald-300 hover:opacity-75 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Smart Add Form (Hidden behind dedicated "إضافة مشترى" button by default to save space & spotlight animations!) */}
          {showAddForm && (
            <form
              onSubmit={handleAddItem}
              className="basket-item-enter rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/90 dark:border-slate-800 p-3 space-y-2"
            >
              <div className="flex items-center justify-between gap-2 pb-1 border-b border-slate-200/70 dark:border-slate-800">
                <span className="text-[11.5px] font-extrabold text-slate-800 dark:text-slate-200">
                  {isAr
                    ? 'إضافة مشترى جديد (الاسم، المكان، الفئة)'
                    : 'Nouvel article (nom, lieu, catégorie)'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    playTapSound();
                    setShowAddForm(false);
                  }}
                  aria-label={isAr ? 'إخفاء نموذج الإضافة' : 'Masquer'}
                  className="text-[11px] font-bold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white inline-flex items-center gap-1 cursor-pointer"
                >
                  <span>{isAr ? 'إخفاء' : 'Masquer'}</span>
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-12 gap-2">
                {/* Name */}
                <div className="col-span-12 sm:col-span-5 relative">
                  <span
                    aria-hidden="true"
                    className="absolute top-1/2 -translate-y-1/2 start-3 text-sm pointer-events-none"
                  >
                    {CATEGORY_EMOJI[detectedAddCategory]}
                  </span>
                  <input
                    ref={addInputRef}
                    type="text"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder={
                      isAr
                        ? 'اسم المشترى... (مطيشة، خبز، دجاج، حليب)'
                        : 'Article... (tomates, pain, poulet)'
                    }
                    className="w-full min-h-[44px] ps-9 pe-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] text-xs sm:text-sm font-bold text-slate-900 dark:text-white placeholder-slate-400 outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>

                {/* Price */}
                <div className="col-span-4 sm:col-span-2">
                  <input
                    type="text"
                    inputMode="decimal"
                    value={newPrice}
                    onChange={(e) => setNewPrice(e.target.value)}
                    placeholder={isAr ? 'الثمن' : 'Prix'}
                    aria-label={isAr ? 'الثمن التقديري بالدرهم' : 'Prix estimé'}
                    className="w-full min-h-[44px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] text-xs font-mono tabular-nums font-bold text-slate-900 dark:text-white placeholder-slate-400 outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>

                {/* Quantity */}
                <div className="col-span-4 sm:col-span-2">
                  <input
                    type="text"
                    value={newQty}
                    onChange={(e) => setNewQty(e.target.value)}
                    placeholder={isAr ? 'الكمية' : 'Qté'}
                    aria-label={isAr ? 'الكمية' : 'Quantité'}
                    className="w-full min-h-[44px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] text-xs font-bold text-slate-900 dark:text-white placeholder-slate-400 outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>

                {/* Add CTA */}
                <div className="col-span-4 sm:col-span-3">
                  <button
                    type="submit"
                    disabled={!newName.trim()}
                    className="tactile-touch w-full min-h-[44px] px-3 rounded-xl bg-teal-700 hover:bg-teal-600 disabled:opacity-40 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1 cursor-pointer transition-colors whitespace-nowrap"
                  >
                    <Plus className="w-4 h-4 shrink-0" />
                    <span>{isAr ? 'إضافة' : 'Ajouter'}</span>
                  </button>
                </div>
              </div>

              {/* Smart Auto-Link Row: Auto Destination + Category */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                <div className="sm:col-span-7 flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-teal-700 dark:text-emerald-400 shrink-0" />
                  <select
                    value={manualPlaceId}
                    onChange={(e) => setManualPlaceId(e.target.value)}
                    aria-label={isAr ? 'وجهة الشراء المرتبطة تلقائياً' : 'Commerce lié automatiquement'}
                    className="flex-1 min-h-[38px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] text-[11.5px] font-bold text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-teal-600"
                  >
                    <option value="auto">
                      {isAr
                        ? `ربط تلقائي ذكي: ${smartSuggestedPlace.placeName}`
                        : `Auto intelligent : ${smartSuggestedPlace.placeName}`}
                    </option>
                    {savedPlaces.map((pl) => (
                      <option key={pl.id} value={pl.id}>
                        {pl.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-5">
                  <select
                    value={manualCategory}
                    onChange={(e) =>
                      setManualCategory(e.target.value as 'auto' | ShoppingListItem['category'])
                    }
                    aria-label={isAr ? 'تصنيف الصنف' : 'Catégorie'}
                    className="w-full min-h-[38px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] text-[11.5px] font-bold text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-teal-600"
                  >
                    <option value="auto">
                      {isAr
                        ? `فئة تلقائية: ${GROCERY_CATEGORY_LABELS[detectedAddCategory].ar}`
                        : `Catégorie auto : ${GROCERY_CATEGORY_LABELS[detectedAddCategory].fr}`}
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
              </div>
            </form>
          )}

          {/* 1-Tap Frequent Groceries Bar (Immediately Adjacent to Qoffa & Memo!) */}
          {frequentGroceries.length > 0 && (
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 shrink-0">
                {isAr ? 'إضافة سريعة:' : 'Rapide :'}
              </span>
              {frequentGroceries.slice(0, 7).map((fg) => {
                const matchedItem = items.find(
                  (i) => i.name.trim().toLowerCase() === fg.name.trim().toLowerCase()
                );
                const inBasket = Boolean(matchedItem?.checked);
                const inList = activeNamesLower.has(fg.name.trim().toLowerCase());
                return (
                  <button
                    key={fg.id}
                    type="button"
                    onClick={() => handleQuickAddFrequent(fg)}
                    className={`tactile-touch min-h-[38px] px-3 py-1 rounded-xl border text-[11px] font-bold shrink-0 whitespace-nowrap transition-colors cursor-pointer ${
                      inBasket
                        ? 'bg-emerald-600 border-emerald-600 text-white'
                        : inList
                        ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
                        : 'bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-teal-500'
                    }`}
                  >
                    {inBasket ? '✓' : inList ? '🧺' : '+'} {fg.name}
                    {fg.lastPrice > 0 ? ` · ${fg.lastPrice}` : ''}
                  </button>
                );
              })}
            </div>
          )}

          {/* Collapsible Recent Purchase History */}
          {showHistory && (
            <div className="basket-item-enter rounded-2xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                  <History className="w-3.5 h-3.5 text-teal-600 dark:text-emerald-400" />
                  <span>{isAr ? 'سجل التقديات السابقة' : 'Historique des courses'}</span>
                </span>
                <span className="text-[11px] font-mono tabular-nums text-slate-500">
                  {history.length}
                </span>
              </div>
              {history.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400 py-2 text-center">
                  {isAr
                    ? 'سيظهر هنا سجل مشترياتك ووجهاتها بعد تأكيد أول سلة.'
                    : 'Votre historique apparaîtra après votre premier achat.'}
                </p>
              ) : (
                <div className="divide-y divide-slate-200/70 dark:divide-slate-800 max-h-44 overflow-y-auto">
                  {history.slice(0, 6).map((rec) => (
                    <div key={rec.id} className="py-2 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate">
                          {rec.itemNames.slice(0, 3).join('، ')}
                          {rec.itemNames.length > 3 ? ` (+${rec.itemNames.length - 3})` : ''}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate">
                          {rec.date} · {formatMAD(rec.totalAmount, lang)}
                          {rec.placeName ? ` · ${rec.placeName}` : ''}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleReAddFromHistory(rec)}
                        className="tactile-touch min-h-[36px] px-2.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-teal-500 text-[11px] font-bold text-teal-700 dark:text-emerald-400 inline-flex items-center gap-1 shrink-0 cursor-pointer whitespace-nowrap"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>{isAr ? 'إعادة' : 'Réajouter'}</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Smart Cost Breakdown by Destination */}
          {destinationSummary.length > 0 && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11.5px] font-extrabold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5">
                  <Store className="w-3.5 h-3.5 text-teal-700 dark:text-emerald-400" />
                  <span>{isAr ? 'التكلفة حسب وجهة الشراء' : 'Coût par commerce'}</span>
                </span>
                {activePlaceFilter !== 'all' && (
                  <button
                    type="button"
                    onClick={() => {
                      playTapSound();
                      setActivePlaceFilter('all');
                      triggerBasketFeedback('nod');
                    }}
                    className="text-[11px] font-bold text-teal-700 dark:text-emerald-400 hover:underline cursor-pointer"
                  >
                    {isAr ? 'كل الوجهات' : 'Tous'}
                  </button>
                )}
              </div>

              <div className="flex items-stretch gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                <button
                  type="button"
                  onClick={() => {
                    playTapSound();
                    setActivePlaceFilter('all');
                    triggerBasketFeedback('nod');
                  }}
                  className={`tactile-touch shrink-0 min-h-[44px] px-2.5 py-1.5 rounded-xl border text-start transition-colors cursor-pointer ${
                    activePlaceFilter === 'all'
                      ? 'bg-teal-700 border-teal-700 text-white'
                      : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:border-teal-500'
                  }`}
                >
                  <p className="text-[11px] font-extrabold whitespace-nowrap">
                    {isAr ? 'الكل' : 'Tous'} ({items.length})
                  </p>
                  <p
                    className={`text-[10.5px] font-mono tabular-nums ${
                      activePlaceFilter === 'all'
                        ? 'text-emerald-200'
                        : 'text-teal-700 dark:text-emerald-400'
                    }`}
                  >
                    {formatMAD(allEstimatedTotal, lang)}
                  </p>
                </button>

                {destinationSummary.map((dest) => {
                  const isSelected = activePlaceFilter === dest.key;
                  return (
                    <button
                      key={dest.key}
                      type="button"
                      onClick={() => {
                        playTapSound();
                        setActivePlaceFilter(isSelected ? 'all' : dest.key);
                        triggerBasketFeedback('nod');
                      }}
                      className={`tactile-touch shrink-0 min-h-[44px] px-2.5 py-1.5 rounded-xl border text-start transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-teal-700 border-teal-700 text-white'
                          : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 hover:border-teal-500'
                      }`}
                    >
                      <p className="text-[11px] font-extrabold whitespace-nowrap flex items-center gap-1">
                        <MapPin
                          className={`w-3 h-3 shrink-0 ${
                            isSelected ? 'text-emerald-300' : 'text-teal-600 dark:text-emerald-400'
                          }`}
                        />
                        <span>{dest.placeName}</span>
                      </p>
                      <p
                        className={`text-[10.5px] font-mono tabular-nums whitespace-nowrap ${
                          isSelected ? 'text-emerald-100' : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {formatMAD(dest.totalCost, lang)} · {dest.checkedCount}/{dest.count}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Filter Segmented Bar */}
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar max-w-full p-1 bg-slate-100 dark:bg-slate-800/80 rounded-xl">
            <button
              type="button"
              onClick={() => {
                playTapSound();
                setActiveFilter('all');
                triggerBasketFeedback('nod');
              }}
              className={`min-h-[36px] px-2.5 rounded-lg text-[11px] font-bold transition-colors shrink-0 whitespace-nowrap cursor-pointer ${
                activeFilter === 'all'
                  ? 'bg-white dark:bg-slate-900 text-teal-800 dark:text-emerald-300 shadow-2xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {isAr ? 'الكل' : 'Tout'} ({items.length})
            </button>
            <button
              type="button"
              onClick={() => {
                playTapSound();
                setActiveFilter('pending');
                triggerBasketFeedback('nod');
              }}
              className={`min-h-[36px] px-2.5 rounded-lg text-[11px] font-bold transition-colors shrink-0 whitespace-nowrap cursor-pointer ${
                activeFilter === 'pending'
                  ? 'bg-white dark:bg-slate-900 text-teal-800 dark:text-emerald-300 shadow-2xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {isAr ? 'اللائحة' : 'À prendre'} ({pendingItems.length})
            </button>
            <button
              type="button"
              onClick={() => {
                playTapSound();
                setActiveFilter('in_basket');
                triggerBasketFeedback('nod');
              }}
              className={`min-h-[36px] px-2.5 rounded-lg text-[11px] font-bold transition-colors shrink-0 whitespace-nowrap cursor-pointer ${
                activeFilter === 'in_basket'
                  ? 'bg-emerald-600 text-white shadow-2xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {isAr ? 'في القُفّة' : 'Qoffa'} ({checkedItems.length})
            </button>
            {(Object.keys(GROCERY_CATEGORY_LABELS) as ShoppingListItem['category'][]).map((cat) => {
              const count = items.filter((i) => (i.category || 'groceries') === cat).length;
              if (count === 0) return null;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => {
                    playTapSound();
                    setActiveFilter(cat);
                    triggerBasketFeedback('nod');
                  }}
                  className={`min-h-[36px] px-2.5 rounded-lg text-[11px] font-bold transition-colors shrink-0 whitespace-nowrap cursor-pointer ${
                    activeFilter === cat
                      ? 'bg-white dark:bg-slate-900 text-teal-800 dark:text-emerald-300 shadow-2xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {isAr ? GROCERY_CATEGORY_LABELS[cat].ar : GROCERY_CATEGORY_LABELS[cat].fr} ({count})
                </button>
              );
            })}
          </div>

          {/* Interactive Detailed Shopping List Rows */}
          <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900/40 divide-y divide-slate-200/75 dark:divide-slate-800 max-h-72 sm:max-h-80 overflow-y-auto">
            {filteredItems.length === 0 ? (
              <div className="py-7 px-4 text-center space-y-1.5">
                <ShoppingBasket className="w-6 h-6 text-slate-300 dark:text-slate-600 mx-auto" />
                <p className="text-xs font-bold text-slate-600 dark:text-slate-300">
                  {items.length === 0
                    ? isAr
                      ? 'لائحة التقدية فارغة — أضف مشتريات اليوم أعلاه وسيتم ربطها تلقائياً بوجهتها'
                      : 'Votre liste est vide — ajoutez vos courses ci-dessus'
                    : isAr
                    ? 'لا توجد أصناف مطابقة لهذه التصفية حالياً'
                    : 'Aucun article dans cette section'}
                </p>
              </div>
            ) : (
              filteredItems.map((it) => {
                const catMeta = GROCERY_CATEGORY_LABELS[it.category || 'groceries'];
                const dest = resolveItemDestination(it);
                const isEditing = editingId === it.id;
                const isRemoving = removingIds.has(it.id);
                const isJustAdded = recentAddedId === it.id;
                const isJustPicked = recentPickedId === it.id;

                if (isEditing) {
                  return (
                    <div key={it.id} className="p-3 bg-teal-50/60 dark:bg-teal-950/30 space-y-2">
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                        <input
                          type="text"
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          placeholder={isAr ? 'اسم المشترى' : 'Article'}
                          className="sm:col-span-5 min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] text-xs font-bold text-slate-900 dark:text-white outline-none"
                        />
                        <input
                          type="text"
                          inputMode="decimal"
                          value={editPrice}
                          onChange={(e) => setEditPrice(e.target.value)}
                          placeholder={isAr ? 'الثمن (د.م)' : 'Prix'}
                          className="sm:col-span-3 min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] text-xs font-mono font-bold text-slate-900 dark:text-white outline-none"
                        />
                        <input
                          type="text"
                          value={editQty}
                          onChange={(e) => setEditQty(e.target.value)}
                          placeholder={isAr ? 'الكمية' : 'Qté'}
                          className="sm:col-span-4 min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] text-xs font-bold text-slate-900 dark:text-white outline-none"
                        />
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                        <select
                          value={editPlaceId}
                          onChange={(e) => setEditPlaceId(e.target.value)}
                          aria-label={isAr ? 'تغيير وجهة الشراء' : 'Modifier le lieu'}
                          className="sm:col-span-7 min-h-[40px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] text-xs font-bold text-slate-900 dark:text-white outline-none"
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
                          aria-label={isAr ? 'الفئة' : 'Catégorie'}
                          className="sm:col-span-5 min-h-[40px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] text-xs font-bold text-slate-900 dark:text-white outline-none"
                        >
                          {(
                            Object.keys(GROCERY_CATEGORY_LABELS) as ShoppingListItem['category'][]
                          ).map((k) => (
                            <option key={k} value={k}>
                              {isAr ? GROCERY_CATEGORY_LABELS[k].ar : GROCERY_CATEGORY_LABELS[k].fr}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="min-h-[38px] px-3 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-bold cursor-pointer"
                        >
                          {isAr ? 'إلغاء' : 'Annuler'}
                        </button>
                        <button
                          type="button"
                          onClick={() => saveEditItem(it.id)}
                          className="min-h-[38px] px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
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
                    className={`px-3 py-2 flex items-center justify-between gap-2 transition-colors ${
                      it.checked
                        ? 'bg-emerald-50/75 dark:bg-emerald-950/25'
                        : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/40'
                    } ${isJustAdded ? 'basket-item-enter' : ''} ${
                      isJustPicked ? 'basket-item-picked' : ''
                    } ${isRemoving ? 'basket-item-remove' : ''}`}
                  >
                    <button
                      type="button"
                      onClick={() => handleTogglePickIntoBasket(it.id)}
                      className="flex items-start sm:items-center gap-2.5 min-w-0 flex-1 text-start min-h-[44px] py-0.5 cursor-pointer"
                    >
                      <span className="shrink-0 flex items-center justify-center mt-0.5 sm:mt-0">
                        {it.checked ? (
                          <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                        ) : (
                          <Circle className="w-5 h-5 text-slate-400 dark:text-slate-500" />
                        )}
                      </span>
                      <span aria-hidden="true" className="text-sm shrink-0 mt-0.5 sm:mt-0">
                        {CATEGORY_EMOJI[it.category || 'groceries']}
                      </span>
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <p
                          className={`text-xs sm:text-[13px] font-extrabold leading-snug ${
                            it.checked
                              ? 'line-through text-emerald-800 dark:text-emerald-300'
                              : 'text-slate-900 dark:text-white'
                          }`}
                        >
                          {it.name}
                        </p>
                        <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[10.5px] text-slate-500 dark:text-slate-400">
                          <span className="font-semibold text-slate-700 dark:text-slate-300">
                            {it.quantity}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{isAr ? catMeta.ar : catMeta.fr}</span>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-0.5 font-bold text-teal-700 dark:text-emerald-400">
                            <MapPin className="w-3 h-3 shrink-0" />
                            <span>{dest.placeName}</span>
                          </span>
                        </div>
                      </div>
                    </button>

                    {/* Price & Controls */}
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => startEditItem(it)}
                        title={isAr ? 'تعديل الثمن أو الوجهة' : 'Modifier prix ou lieu'}
                        className="min-h-[38px] px-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-black font-mono tabular-nums cursor-pointer whitespace-nowrap"
                      >
                        <span
                          className={
                            it.estimatedPrice > 0
                              ? 'text-teal-800 dark:text-emerald-400'
                              : 'text-slate-400'
                          }
                        >
                          {it.estimatedPrice > 0 ? formatMAD(it.estimatedPrice, lang) : '+ MAD'}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => startEditItem(it)}
                        title={isAr ? 'تعديل الصنف والوجهة' : 'Modifier'}
                        aria-label={isAr ? 'تعديل الصنف والوجهة' : 'Modifier'}
                        className="tactile-touch w-9 h-9 rounded-xl flex items-center justify-center text-slate-400 hover:text-teal-700 dark:hover:text-emerald-400 cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteItem(it.id)}
                        title={isAr ? 'حذف' : 'Supprimer'}
                        aria-label={isAr ? 'حذف' : 'Supprimer'}
                        className="tactile-touch w-9 h-9 rounded-xl flex items-center justify-center text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Detailed Checkout Options Panel (Appears when items are inside the Qoffa) */}
          {checkedItems.length > 0 && (
            <div className="basket-item-enter rounded-2xl bg-emerald-50/90 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-800/70 p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <ShoppingBag className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                  <span className="text-xs font-black text-emerald-950 dark:text-emerald-200">
                    {isAr
                      ? `خيارات الأداء (${checkedItems.length} أصناف · التقدير ${formatMAD(
                          checkedEstimatedTotal,
                          lang
                        )})`
                      : `Paiement (${checkedItems.length} articles · Estimé ${formatMAD(
                          checkedEstimatedTotal,
                          lang
                        )})`}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleClearSelection}
                  className="text-[11px] font-bold text-slate-600 dark:text-slate-300 hover:text-rose-600 cursor-pointer"
                >
                  {isAr ? 'إلغاء التحديد' : 'Vider'}
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {/* Real Paid Amount */}
                <div>
                  <div className="flex items-center justify-between gap-1 mb-1">
                    <label className="text-[11px] font-bold text-emerald-900 dark:text-emerald-300">
                      {isAr ? 'المبلغ الفعلي المؤدى (د.م)' : 'Montant payé (MAD)'}
                    </label>
                    {isCustomTotalActive && (
                      <button
                        type="button"
                        onClick={() => setCustomCheckoutTotal('')}
                        className="text-[10px] font-bold text-teal-700 dark:text-emerald-400 hover:underline cursor-pointer"
                      >
                        {isAr ? 'إعادة للتقدير' : 'Réinit.'}
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={customCheckoutTotal}
                    onChange={(e) => setCustomCheckoutTotal(e.target.value)}
                    placeholder={checkedEstimatedTotal > 0 ? String(checkedEstimatedTotal) : '0'}
                    className="w-full min-h-[40px] px-3 rounded-xl border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-[#111827] text-xs sm:text-sm font-black font-mono tabular-nums text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                  {checkoutVariance !== 0 && (
                    <p
                      className={`text-[10.5px] font-mono tabular-nums font-bold mt-1 ${
                        checkoutVariance > 0
                          ? 'text-rose-700 dark:text-rose-300'
                          : 'text-emerald-700 dark:text-emerald-300'
                      }`}
                    >
                      {checkoutVariance > 0
                        ? isAr
                          ? `زيادة عن التقدير: +${formatMAD(checkoutVariance, lang)}`
                          : `Écart : +${formatMAD(checkoutVariance, lang)}`
                        : isAr
                        ? `وفّرت: ${formatMAD(Math.abs(checkoutVariance), lang)}`
                        : `Économisé : ${formatMAD(Math.abs(checkoutVariance), lang)}`}
                    </p>
                  )}
                </div>

                {/* Linked Destination */}
                <div>
                  <label className="block text-[11px] font-bold text-emerald-900 dark:text-emerald-300 mb-1">
                    {isAr ? 'وجهة الشراء المسجلة' : 'Commerce enregistré'}
                  </label>
                  <select
                    value={checkoutPlaceOverrideId}
                    onChange={(e) => setCheckoutPlaceOverrideId(e.target.value)}
                    className="w-full min-h-[40px] px-2.5 rounded-xl border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-[#111827] text-xs font-bold text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    <option value="auto">
                      {isAr
                        ? `تلقائي: ${autoCheckoutDestination?.placeName || 'غير محدد'}`
                        : `Auto : ${autoCheckoutDestination?.placeName || '—'}`}
                    </option>
                    {savedPlaces.map((pl) => (
                      <option key={pl.id} value={pl.id}>
                        {pl.name}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Target Envelope */}
                <div>
                  <label className="block text-[11px] font-bold text-emerald-900 dark:text-emerald-300 mb-1">
                    {isAr ? 'الظرف المستهدف للخصم' : 'Enveloppe à débiter'}
                  </label>
                  <select
                    value={selectedEnvelopeId}
                    onChange={(e) => setSelectedEnvelopeId(e.target.value)}
                    className="w-full min-h-[40px] px-2.5 rounded-xl border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-[#111827] text-xs font-bold text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    <option value="auto">
                      {isAr
                        ? `تلقائي: ${autoTargetEnvelope?.name || 'التغذية'}`
                        : `Auto : ${autoTargetEnvelope?.name || 'Alimentation'}`}
                    </option>
                    {todayBudget.items.map((env) => (
                      <option key={env.id} value={env.id}>
                        {env.name}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Payment Account */}
                <div>
                  <span className="block text-[11px] font-bold text-emerald-900 dark:text-emerald-300 mb-1">
                    {isAr ? 'حساب الدفع' : 'Compte payeur'}
                  </span>
                  <div className="grid grid-cols-3 gap-1 bg-white dark:bg-[#111827] p-1 rounded-xl border border-emerald-300 dark:border-emerald-700 min-h-[40px]">
                    {PAYMENT_ACCOUNT_ORDER.map((acc) => {
                      const meta = PAYMENT_ACCOUNT_META[acc];
                      const active = checkoutSource === acc;
                      return (
                        <button
                          key={acc}
                          type="button"
                          onClick={() => {
                            playTapSound();
                            setCheckoutSource(acc);
                            triggerBasketFeedback('nod');
                          }}
                          className={`rounded-lg text-[10.5px] font-bold flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                            active
                              ? 'bg-teal-700 text-white shadow-2xs'
                              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                          }`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${meta.dotClass}`} />
                          <span className="truncate">
                            {acc === 'especes'
                              ? isAr
                                ? 'نقدي'
                                : 'Cash'
                              : acc === 'cih'
                              ? 'CIH'
                              : 'Attijari'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={handleCheckoutBasket}
                className="tactile-touch w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-black flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>
                  {effectiveCheckoutAmount > 0
                    ? isAr
                      ? `تأكيد الشراء وتسجيل المصروف (${formatMAD(effectiveCheckoutAmount, lang)})`
                      : `Confirmer l'achat et débiter (${formatMAD(effectiveCheckoutAmount, lang)})`
                    : isAr
                    ? `تأكيد إتمام ${checkedItems.length} أصناف من القُفّة`
                    : `Valider ${checkedItems.length} article(s)`}
                </span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* 3. Full-Width Bottom 4-Column Live Basket Cost & Weekly Budget Tracking Strip */}
      <div className="rounded-b-3xl border-t border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/50 p-3.5 sm:px-5 sm:py-4">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
          {/* KPI 1: Current In-Basket Cost */}
          <div className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 px-3 py-2.5">
            <p className="text-[10.5px] font-bold text-slate-500 dark:text-slate-400">
              {isAr ? 'تكلفة داخل القُفّة' : 'Coût dans la Qoffa'}
            </p>
            <p className="text-sm sm:text-base font-black font-mono tabular-nums text-teal-700 dark:text-emerald-400 mt-0.5">
              {formatMAD(effectiveCheckoutAmount, lang)}
            </p>
            <p className="text-[10.5px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              {isAr
                ? `${checkedItems.length} صنف جاهز للأداء`
                : `${checkedItems.length} article(s) prêts`}
            </p>
          </div>

          {/* KPI 2: Full Shopping List Estimate */}
          <div className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 px-3 py-2.5">
            <p className="text-[10.5px] font-bold text-slate-500 dark:text-slate-400">
              {isAr ? 'إجمالي المذكرة الكاملة' : 'Total de la liste'}
            </p>
            <p className="text-sm sm:text-base font-black font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">
              {formatMAD(allEstimatedTotal, lang)}
            </p>
            <p className="text-[10.5px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              {isAr
                ? `متبقي ${pendingItems.length} (${formatMAD(pendingEstimatedTotal, lang)})`
                : `Reste ${pendingItems.length} (${formatMAD(pendingEstimatedTotal, lang)})`}
            </p>
          </div>

          {/* KPI 3: Weekly Food Budget Remaining */}
          <div className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 px-3 py-2.5">
            <p className="text-[10.5px] font-bold text-slate-500 dark:text-slate-400">
              {isAr
                ? `متبقي التغذية (أسبوع ${weeklyFoodStats.weekNumber})`
                : `Reste alim. (S${weeklyFoodStats.weekNumber})`}
            </p>
            <p className="text-sm sm:text-base font-black font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">
              {weeklyFoodStats.weekAllocated > 0
                ? formatMAD(weeklyFoodStats.weekRemaining, lang)
                : '—'}
            </p>
            <p className="text-[10.5px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              {weeklyFoodStats.weekAllocated > 0
                ? isAr
                  ? `من أصل ${formatMAD(weeklyFoodStats.weekAllocated, lang)}`
                  : `Sur ${formatMAD(weeklyFoodStats.weekAllocated, lang)}`
                : isAr
                ? 'ظرف التغذية غير محدد'
                : 'Non défini'}
            </p>
          </div>

          {/* KPI 4: Projected Remaining After This Basket */}
          <div
            className={`rounded-2xl border px-3 py-2.5 ${
              budgetState === 'over'
                ? 'bg-rose-50 dark:bg-rose-950/35 border-rose-200 dark:border-rose-800/60'
                : budgetState === 'caution'
                ? 'bg-amber-50 dark:bg-amber-950/35 border-amber-200 dark:border-amber-800/60'
                : 'bg-emerald-50 dark:bg-emerald-950/35 border-emerald-200 dark:border-emerald-800/60'
            }`}
          >
            <p className="text-[10.5px] font-bold text-slate-700 dark:text-slate-300">
              {isAr ? 'المتبقي بعد الشراء' : 'Reste après achat'}
            </p>
            <p
              className={`text-sm sm:text-base font-black font-mono tabular-nums mt-0.5 ${
                budgetState === 'over'
                  ? 'text-rose-700 dark:text-rose-300'
                  : budgetState === 'caution'
                  ? 'text-amber-700 dark:text-amber-300'
                  : 'text-emerald-700 dark:text-emerald-300'
              }`}
            >
              {weeklyFoodStats.weekAllocated > 0
                ? formatMAD(projectedFoodAfterBasket, lang)
                : formatMAD(trackedBasketCost, lang)}
            </p>
            <p
              className={`text-[10.5px] font-bold inline-flex items-center gap-1 ${
                budgetState === 'over'
                  ? 'text-rose-700 dark:text-rose-300'
                  : budgetState === 'caution'
                  ? 'text-amber-700 dark:text-amber-300'
                  : 'text-emerald-700 dark:text-emerald-300'
              }`}
            >
              {budgetState === 'over' ? (
                <>
                  <AlertTriangle className="w-3 h-3 shrink-0" />
                  <span>{isAr ? 'يتجاوز سقف الأسبوع' : 'Dépasse la semaine'}</span>
                </>
              ) : budgetState === 'caution' ? (
                <>
                  <TrendingDown className="w-3 h-3 shrink-0" />
                  <span>{isAr ? 'قريب من السقف' : 'Proche du plafond'}</span>
                </>
              ) : (
                <>
                  <ShieldCheck className="w-3 h-3 shrink-0" />
                  <span>{isAr ? 'ضمن الميزانية الآمنة' : 'Dans le budget'}</span>
                </>
              )}
            </p>
          </div>
        </div>
      </div>

      {/* Zoomed Interactive Shopping Memo Modal (Smart & Manual Registration + Save/Preview PNG) */}
      <ZoomedShoppingMemoModal
        isOpen={isMemoZoomOpen}
        onClose={() => setIsMemoZoomOpen(false)}
        lang={lang}
        items={items}
        savedPlaces={savedPlaces}
        frequentGroceries={frequentGroceries}
        allEstimatedTotal={allEstimatedTotal}
        effectiveCheckoutAmount={effectiveCheckoutAmount}
        checkedCount={checkedItems.length}
        removingIds={removingIds}
        recentAddedId={recentAddedId}
        recentPickedId={recentPickedId}
        memoCue={memoCue}
        resolveItemDestination={resolveItemDestination}
        onAddEntries={handleAddEntriesFromMemo}
        onQuickAddFrequent={handleQuickAddFrequent}
        onTogglePick={handleTogglePickIntoBasket}
        onDeleteItem={handleDeleteItem}
        onUpdateItem={handleUpdateItemFromMemo}
        onCopyList={handleCopyList}
        onCheckoutBasket={() => {
          handleCheckoutBasket();
          setIsMemoZoomOpen(false);
        }}
        onImageSavedToast={(msg) => {
          triggerBasketFeedback('bounce', { toast: msg });
        }}
      />
    </section>
  );
};
