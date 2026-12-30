export type SmartToolId =
  | 'challenges'
  | 'loans'
  | 'zakat'
  | 'shopping'
  | 'warranties'
  | 'compare'
  | 'cooling_off'
  | 'runway'
  | 'splitter'
  | 'subscriptions'
  | 'savings_simulator';

// 1. Savings Challenges
export interface SavingsChallenge {
  id: string;
  titleAr: string;
  titleFr: string;
  dailyAmount: number;
  targetDays: number;
  completedDays: number;
  lastCheckedDate?: string; // YYYY-MM-DD
  color: 'emerald' | 'amber' | 'teal' | 'indigo';
}

// 2. Personal P2P Loans (سلف لي وعلي)
export interface PersonalLoan {
  id: string;
  direction: 'lent' | 'borrowed'; // lent = لي عند الشخص | borrowed = عليّ للشخص
  personName: string;
  amount: number;
  paidAmount: number;
  date: string;
  dueDate?: string;
  note?: string;
  settled: boolean;
}

// 3. Zakat & Sadaqa Ledger
export interface CharityRecord {
  id: string;
  type: 'zakat' | 'sadaqa';
  amount: number;
  date: string;
  note: string;
}

// 4. Market Shopping List Item
export interface ShoppingListItem {
  id: string;
  name: string;
  quantity: string;
  estimatedPrice: number;
  checked: boolean;
  category: 'vegetables' | 'groceries' | 'meat' | 'household';
  placeId?: string;
  placeName?: string;
}

export interface ShoppingPurchaseRecord {
  id: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  itemsCount: number;
  itemNames: string[];
  totalAmount: number;
  paymentSource: 'especes' | 'cih' | 'attijari';
  envelopeName?: string;
  placeId?: string;
  placeName?: string;
  createdAt: number;
}

export const SHOPPING_UPDATED_EVENT = 'mizaniyati:shopping-updated';
export const FREQUENT_GROCERIES_UPDATED_EVENT = 'mizaniyati:frequent-updated';
export const LOANS_UPDATED_EVENT = 'mizaniyati:loans-updated';
export const BACKUP_RESTORED_EVENT = 'mizaniyati:backup-restored';

export function detectShoppingCategory(name: string): ShoppingListItem['category'] {
  const lower = (name || '').toLowerCase();
  if (/خضر|طماطم|مطيشة|بطاطس|بطاطا|بصل|خيزو|جزر|فواكه|تفاح|موز|بنان|برتقال|ليمون|عنب|فراولة|نعناع|قزبر|معدنوس|خس|فلفل|قرعة|دلاح|بطيخ|tomate|pomme|légume|fruit|salade|oignon|carotte|banane|orange|menthe/i.test(lower)) {
    return 'vegetables';
  }
  if (/لحم|دجاج|بيبي|سمك|حوت|سردين|كفتة|كبدة|بيض|بقر|غنم|ديك|viande|poulet|poisson|sardine|boucherie|steak|dinde|kefta/i.test(lower)) {
    return 'meat';
  }
  if (/صابون|تيد|جافيل|منظف|ورق|شامبو|معجون|مطبخ|تنظيف|إسفنج|مناديل|غسيل|أوني|سائل|savon|javel|lessive|papier|shampoing|hygiène|nettoyage|ménage|dentifrice/i.test(lower)) {
    return 'household';
  }
  return 'groceries';
}

export const GROCERY_CATEGORY_LABELS: Record<
  ShoppingListItem['category'],
  { ar: string; fr: string; badgeClass: string; dotColor: string }
> = {
  vegetables: {
    ar: 'خضر وفواكه',
    fr: 'Fruits & Légumes',
    badgeClass: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
    dotColor: '#059669',
  },
  meat: {
    ar: 'لحوم وأسماك',
    fr: 'Viandes & Poissons',
    badgeClass: 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300',
    dotColor: '#E11D48',
  },
  groceries: {
    ar: 'مواد غذائية',
    fr: 'Épicerie',
    badgeClass: 'bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
    dotColor: '#D97706',
  },
  household: {
    ar: 'منزل ومنظفات',
    fr: 'Maison & Hygiène',
    badgeClass: 'bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300',
    dotColor: '#0284C7',
  },
};

export type RingtoneStyle = 'classic_bell' | 'marimba_chime' | 'urgent_pulse';

// Manual Daily Reminder Tasks (independent from budget envelopes)
export interface ManualDailyTask {
  id: string;
  title: string;
  note?: string;
  timeLabel?: string; // Normalized HH:mm when scheduled
  done: boolean;
  isDailyRecurring?: boolean;
  notifyEnabled?: boolean;
  ringtoneStyle?: RingtoneStyle;
  lastTriggeredDate?: string; // YYYY-MM-DD when alarm last fired
  snoozedUntil?: number; // timestamp ms if user snoozed
  createdAt: number;
}

export type SavedPlaceCategory =
  | 'grocery'
  | 'market'
  | 'butcher_bakery'
  | 'fuel_transport'
  | 'cafe_restaurant'
  | 'pharmacy_health'
  | 'home_bills'
  | 'other';

export interface SavedPlace {
  id: string;
  name: string;
  category: SavedPlaceCategory;
  address?: string;
  lat?: number;
  lng?: number;
  defaultItemId?: string;
  defaultNature?: string;
  usageCount: number;
  createdAt: number;
}

export const SAVED_PLACE_CATEGORY_LABELS: Record<
  SavedPlaceCategory,
  { ar: string; fr: string; emoji: string; badgeClass: string }
> = {
  grocery: {
    ar: 'بقالة ومتجر',
    fr: 'Épicerie & Supermarché',
    emoji: '🛒',
    badgeClass: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
  },
  market: {
    ar: 'سويقة وخضار',
    fr: 'Souk & Primeur',
    emoji: '🥬',
    badgeClass: 'bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300',
  },
  butcher_bakery: {
    ar: 'جزار ومخبزة',
    fr: 'Boucherie & Boulangerie',
    emoji: '🥖',
    badgeClass: 'bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
  },
  fuel_transport: {
    ar: 'محطة وقود ومواصلات',
    fr: 'Station & Transport',
    emoji: '⛽',
    badgeClass: 'bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300',
  },
  cafe_restaurant: {
    ar: 'مقهى ومطعم',
    fr: 'Café & Restaurant',
    emoji: '☕',
    badgeClass: 'bg-orange-50 text-orange-700 dark:bg-orange-950/60 dark:text-orange-300',
  },
  pharmacy_health: {
    ar: 'صيدلية وصحة',
    fr: 'Pharmacie & Santé',
    emoji: '💊',
    badgeClass: 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300',
  },
  home_bills: {
    ar: 'فواتير وخدمات',
    fr: 'Factures & Services',
    emoji: '🏠',
    badgeClass: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300',
  },
  other: {
    ar: 'وجهة أخرى',
    fr: 'Autre destination',
    emoji: '📍',
    badgeClass: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  },
};

export type BankWithdrawalChannel =
  | 'atm_gab'
  | 'agency_counter'
  | 'cardless_express'
  | 'other';

export interface BankWithdrawalLog {
  id: string;
  monthId: string;
  fromBank: 'cih' | 'attijari';
  amount: number;
  mode?: 'general_atm' | 'to_envelope';
  channel?: BankWithdrawalChannel;
  targetItemId?: string;
  targetItemName?: string;
  boostAllocation: boolean;
  date: string;
  time: string;
  note?: string;
  createdAt: number;
}

export interface FrequentGroceryItem {
  id: string;
  name: string;
  defaultQuantity: string;
  lastPrice: number;
  category: 'vegetables' | 'groceries' | 'meat' | 'household';
  preferredPlaceId?: string;
  preferredPlaceName?: string;
  count: number;
  lastUsedAt: number;
}

export interface SmartPlaceSuggestion {
  placeId?: string;
  placeName: string;
  place?: SavedPlace;
  matchedBy: 'history' | 'keyword' | 'category';
}

export function detectSmartPlaceForGrocery(
  itemName: string,
  category: ShoppingListItem['category'],
  savedPlaces: SavedPlace[],
  frequentGroceries: FrequentGroceryItem[] = []
): SmartPlaceSuggestion {
  const cleanName = (itemName || '').trim();
  const lower = cleanName.toLowerCase();
  const places = Array.isArray(savedPlaces) && savedPlaces.length > 0 ? savedPlaces : DEFAULT_SAVED_PLACES;

  const findByIdOrName = (id?: string, name?: string): SavedPlace | undefined => {
    if (id) {
      const byId = places.find((p) => p.id === id);
      if (byId) return byId;
    }
    if (name) {
      const nLower = name.trim().toLowerCase();
      const byName = places.find((p) => p.name.trim().toLowerCase() === nLower);
      if (byName) return byName;
    }
    return undefined;
  };

  // 1. Check user's learned frequent grocery history first
  if (lower) {
    const freqMatch = frequentGroceries.find(
      (fg) =>
        fg.name.trim().toLowerCase() === lower &&
        (fg.preferredPlaceId || fg.preferredPlaceName)
    );
    if (freqMatch) {
      const resolved = findByIdOrName(freqMatch.preferredPlaceId, freqMatch.preferredPlaceName);
      if (resolved) {
        return {
          placeId: resolved.id,
          placeName: resolved.name,
          place: resolved,
          matchedBy: 'history',
        };
      }
      if (freqMatch.preferredPlaceName) {
        return {
          placeId: freqMatch.preferredPlaceId,
          placeName: freqMatch.preferredPlaceName,
          matchedBy: 'history',
        };
      }
    }

    // 2. Direct mention of any saved place name in the item text
    const directPlace = places.find((p) => {
      const tokens = p.name
        .toLowerCase()
        .replace(/[()\/\-]/g, ' ')
        .split(/\s+/)
        .filter((tok) => tok.length >= 3);
      return tokens.some((tok) => lower.includes(tok));
    });
    if (directPlace) {
      return {
        placeId: directPlace.id,
        placeName: directPlace.name,
        place: directPlace,
        matchedBy: 'keyword',
      };
    }

    // 3. Domain-smart Moroccan & French grocery keyword-to-destination mapping
    // Bakery / Bread / Pastries
    if (/خبز|مخبزة|فطور|كرواصة|مسمن|حرشة|بغرير|حلويات|كيك|كعك|باتيسري|باكيط|pain|baguette|boulangerie|croissant|pâtisserie|brioche/i.test(lower)) {
      const bakery =
        places.find((p) => /مخبزة|خبز|حلويات|boulangerie|pâtisserie/i.test(p.name)) ||
        places.find((p) => p.category === 'butcher_bakery');
      if (bakery) {
        return { placeId: bakery.id, placeName: bakery.name, place: bakery, matchedBy: 'keyword' };
      }
    }

    // Butcher / Poultry / Fish
    if (/لحم|دجاج|بيبي|سمك|حوت|سردين|كفتة|كبدة|بقر|غنم|ديك|جزار|قزار|viande|poulet|poisson|sardine|kefta|steak|dinde|boucherie/i.test(lower)) {
      const butcher =
        places.find((p) => /جزار|لحم|دواجن|سمك|boucherie|poisson/i.test(p.name)) ||
        places.find((p) => p.category === 'butcher_bakery');
      if (butcher) {
        return { placeId: butcher.id, placeName: butcher.name, place: butcher, matchedBy: 'keyword' };
      }
    }

    // Fresh Produce / Market (Swiqa)
    if (/خضر|فواكه|طماطم|مطيشة|بطاطس|بطاطا|بصل|خيزو|جزر|تفاح|موز|بنان|برتقال|ليمون|عنب|فراولة|نعناع|قزبر|معدنوس|خس|فلفل|قرعة|دلاح|بطيخ|أفوكا|رمان|سويقة|tomate|pomme|légume|fruit|salade|oignon|carotte|banane|orange|menthe|souk/i.test(lower)) {
      const market =
        places.find((p) => p.category === 'market') ||
        places.find((p) => /سويقة|خضر|سوق|souk|marché/i.test(p.name));
      if (market) {
        return { placeId: market.id, placeName: market.name, place: market, matchedBy: 'keyword' };
      }
    }

    // Pharmacy / Health
    if (/دواء|صيدلية|باراسيتامول|فيتام|كمامة|pharmacie|médicament|doliprane/i.test(lower)) {
      const pharmacy =
        places.find((p) => p.category === 'pharmacy_health') ||
        places.find((p) => /صيدلية|pharmacie/i.test(p.name));
      if (pharmacy) {
        return { placeId: pharmacy.id, placeName: pharmacy.name, place: pharmacy, matchedBy: 'keyword' };
      }
    }

    // Household / Cleaning / Supermarket bulk
    if (/صابون|تيد|جافيل|منظف|ورق|شامبو|معجون|مطبخ|تنظيف|إسفنج|مناديل|غسيل|أوني|سائل|حفاضات|savon|javel|lessive|shampoing|hygiène|nettoyage|ménage|dentifrice/i.test(lower)) {
      const superMarket =
        places.find((p) => /مرجان|بيم|كارفور|أسيما|marjane|bim|carrefour|super/i.test(p.name)) ||
        places.find((p) => p.category === 'grocery');
      if (superMarket) {
        return {
          placeId: superMarket.id,
          placeName: superMarket.name,
          place: superMarket,
          matchedBy: 'keyword',
        };
      }
    }

    // Daily Dairy / Pantry / Hanout
    if (/حليب|بيض|ياغورت|فرماج|جبن|زبدة|أتاي|شاي|سكر|قهوة|زيت|مكرونة|أرز|عدس|لوبيا|حمص|دقيق|تونة|مربى|ماء|lait|œuf|oeuf|fromage|beurre|huile|sucre|thé|café|pâtes|riz|farine/i.test(lower)) {
      const hanout =
        places.find((p) => /حانوت|الهري|بقالة|بيم|hanout|bim|épicerie/i.test(p.name)) ||
        places.find((p) => p.category === 'grocery');
      if (hanout) {
        return { placeId: hanout.id, placeName: hanout.name, place: hanout, matchedBy: 'keyword' };
      }
    }
  }

  // 4. Category fallback
  let fallback: SavedPlace | undefined;
  if (category === 'vegetables') {
    fallback = places.find((p) => p.category === 'market');
  } else if (category === 'meat') {
    fallback =
      places.find((p) => /جزار|لحم|دواجن|boucherie/i.test(p.name)) ||
      places.find((p) => p.category === 'butcher_bakery');
  } else if (category === 'household') {
    fallback =
      places.find((p) => /مرجان|بيم|كارفور|marjane|bim|carrefour/i.test(p.name)) ||
      places.find((p) => p.category === 'grocery');
  } else {
    fallback =
      places.find((p) => /حانوت|الهري|بيم|hanout|bim/i.test(p.name)) ||
      places.find((p) => p.category === 'grocery');
  }

  const chosen = fallback || places[0];
  return {
    placeId: chosen?.id,
    placeName: chosen?.name || 'مول الحانوت / الهري',
    place: chosen,
    matchedBy: 'category',
  };
}

// 5. Receipt & Warranty Vault
export interface WarrantyItem {
  id: string;
  title: string;
  store: string;
  price: number;
  purchaseDate: string; // YYYY-MM-DD
  warrantyMonths: number;
  notes?: string;
}

// 7. 24h Cooling-Off Wishlist
export interface CoolingOffItem {
  id: string;
  title: string;
  price: number;
  createdAt: number; // timestamp ms
  waitHours: number; // 24 or 48
  status: 'waiting' | 'bought' | 'skipped';
  note?: string;
}

// 9. Shared Expense Split Preset
export interface SplitParticipant {
  id: string;
  name: string;
  paidAmount: number;
  isFahd?: boolean;
}

// 10. Subscriptions & Daily Habit Drain
export interface RecurringHabitOrSub {
  id: string;
  name: string;
  amount: number;
  cadence: 'daily' | 'weekly' | 'monthly' | 'yearly';
  kind: 'subscription' | 'habit';
  active: boolean;
}

// 11. Interactive Year-End Savings Simulator Lever
export interface SavingsReductionLever {
  id: string;
  titleAr: string;
  titleFr: string;
  monthlyAmount: number;
  reductionPct: number; // 0 to 100
  enabled: boolean;
  source: 'budget_auto' | 'preset' | 'custom';
  emoji?: string;
}

export interface AutoCategoryRule {
  id: string;
  keyword: string; // comma-separated keywords e.g. "مرجان, بيم, كارفور"
  targetItemNameHint: string; // preferred envelope substring
  targetItemId?: string;
  paymentSource?: 'especes' | 'cih' | 'attijari';
  enabled: boolean;
}

export type NavigationAnimationStyle = 'slide_fade' | 'zoom_depth' | 'card_flip';

export interface VisualMotionPreferences {
  showPeriodBackground: boolean;
  allAnimationsEnabled: boolean;
  backgroundMotionEnabled: boolean;
  navigationAnimationsEnabled: boolean;
  navigationAnimationStyle: NavigationAnimationStyle;
  launchAnimationEnabled: boolean;
  microInteractionsEnabled: boolean;
}

export const DEFAULT_VISUAL_MOTION_PREFERENCES: VisualMotionPreferences = {
  showPeriodBackground: true,
  allAnimationsEnabled: true,
  backgroundMotionEnabled: true,
  navigationAnimationsEnabled: true,
  navigationAnimationStyle: 'slide_fade',
  launchAnimationEnabled: true,
  microInteractionsEnabled: true,
};

export const STORAGE_KEYS_NEW = {
  challenges: 'mizaniyati_challenges_v1',
  loans: 'mizaniyati_p2p_loans_v1',
  charity: 'mizaniyati_zakat_sadaqa_v1',
  shopping: 'mizaniyati_shopping_list_v1',
  frequentGroceries: 'mizaniyati_frequent_groceries_v1',
  shoppingHistory: 'mizaniyati_shopping_history_v1',
  manualTasks: 'mizaniyati_manual_daily_tasks_v1',
  manualTasksLastDate: 'mizaniyati_manual_tasks_last_date_v1',
  warranties: 'mizaniyati_warranties_v1',
  coolingOff: 'mizaniyati_cooling_off_v1',
  runwayReserve: 'mizaniyati_emergency_reserve_v1',
  subscriptions: 'mizaniyati_annual_subs_v1',
  privacyMode: 'mizaniyati_privacy_mask_v1',
  alertThreshold: 'mizaniyati_alert_threshold_pct_v1',
  autoRules: 'mizaniyati_auto_category_rules_v1',
  targetSavingsRate: 'mizaniyati_target_savings_rate_v1',
  dailySoftCap: 'mizaniyati_daily_soft_cap_v1',
  savingsSimulatorLevers: 'mizaniyati_savings_sim_levers_v1',
  savingsSimulatorConfig: 'mizaniyati_savings_sim_config_v1',
  savedPlaces: 'mizaniyati_saved_places_v1',
  bankWithdrawals: 'mizaniyati_bank_withdrawals_v1',
  avatarSpotlightLastAt: 'mizaniyati_avatar_spotlight_at_v1',
  themePreference: 'mizaniyati_theme_preference_v1',
  autoPdfSettings: 'mizaniyati_auto_pdf_report_v1',
  paydaySettings: 'mizaniyati_payday_settings_v1',
  visualPreferences: 'mizaniyati_visual_preferences_v1',
  expenseTrackerAdvisorEnabled: 'mizaniyati_expense_tracker_advisor_enabled_v1',
};

export const DEFAULT_SAVED_PLACES: SavedPlace[] = [
  {
    id: 'place-marjane',
    name: 'مرجان (Marjane)',
    category: 'grocery',
    address: 'المتجر الكبير للتقدية الشهرية',
    lat: 33.5731,
    lng: -7.5898,
    defaultNature: 'food',
    usageCount: 3,
    createdAt: 1700000001000,
  },
  {
    id: 'place-bim',
    name: 'بيم (BIM)',
    category: 'grocery',
    address: 'بقالة الحي القريبة',
    lat: 33.579,
    lng: -7.601,
    defaultNature: 'food',
    usageCount: 5,
    createdAt: 1700000002000,
  },
  {
    id: 'place-hanout',
    name: 'مول الحانوت / الهري',
    category: 'grocery',
    address: 'بقالة المواد الأساسية بالحي',
    defaultNature: 'food',
    usageCount: 7,
    createdAt: 1700000003000,
  },
  {
    id: 'place-swiqa',
    name: 'السويقة (الخضر والفواكه)',
    category: 'market',
    address: 'سوق القرب الأسبوعي',
    lat: 33.5685,
    lng: -7.596,
    defaultNature: 'food',
    usageCount: 6,
    createdAt: 1700000004000,
  },
  {
    id: 'place-boucherie',
    name: 'الجزار والدواجن',
    category: 'butcher_bakery',
    address: 'الحي',
    defaultNature: 'food',
    usageCount: 4,
    createdAt: 1700000005000,
  },
  {
    id: 'place-boulangerie',
    name: 'المخبزة والحلويات',
    category: 'butcher_bakery',
    address: 'خبز وفطور يومي',
    defaultNature: 'food',
    usageCount: 6,
    createdAt: 1700000006000,
  },
  {
    id: 'place-station',
    name: 'محطة الوقود (إيسانص)',
    category: 'fuel_transport',
    address: 'محطة أفريقيا / طوطال',
    lat: 33.5825,
    lng: -7.612,
    defaultNature: 'essentials',
    usageCount: 4,
    createdAt: 1700000007000,
  },
  {
    id: 'place-cafe',
    name: 'المقهى المعتاد',
    category: 'cafe_restaurant',
    address: 'قهوة واستراحة',
    defaultNature: 'occasions_luxuries',
    usageCount: 3,
    createdAt: 1700000008000,
  },
];

export const DEFAULT_AUTO_RULES: AutoCategoryRule[] = [
  {
    id: 'rule-food',
    keyword: 'مرجان, بيم, كارفور, سويقة, خضار, حليب, خبز, لحم, دجاج, تقدية, marché, légumes',
    targetItemNameHint: 'التغذية',
    paymentSource: 'especes',
    enabled: true,
  },
  {
    id: 'rule-fuel',
    keyword: 'إيسانص, بنزين, أفريقيا, شيل, طوطال, طاكسي, طرام, الموتور, essence, carburant, taxi',
    targetItemNameHint: 'إيسانص',
    paymentSource: 'especes',
    enabled: true,
  },
  {
    id: 'rule-coffee',
    keyword: 'قهوة, مقهى, سناك, عصير, café, snack',
    targetItemNameHint: 'القهوة',
    paymentSource: 'especes',
    enabled: true,
  },
  {
    id: 'rule-bills-cih',
    keyword: 'واي فاي, إنترنت, اتصالات, أورونج, إنوي, تعبئة, ليديك, ماء, كهرباء, wifi, internet, facture, cih',
    targetItemNameHint: 'الفواتير',
    paymentSource: 'cih',
    enabled: true,
  },
  {
    id: 'rule-attijari',
    keyword: 'الكراء, سلف, دين, التجاري, تحويل, تحويلة, loyer, crédit, attijari',
    targetItemNameHint: 'الكراء',
    paymentSource: 'attijari',
    enabled: true,
  },
];

export const DEFAULT_CHALLENGES: SavingsChallenge[] = [
  {
    id: 'ch-white-days',
    titleAr: 'تحدي الأيام البيضاء (0 د.م كماليات)',
    titleFr: 'Défi Jours Blancs (0 MAD extras)',
    dailyAmount: 30,
    targetDays: 15,
    completedDays: 3,
    color: 'emerald',
  },
  {
    id: 'ch-coffee-home',
    titleAr: 'قهوة الدار بدل المقهى',
    titleFr: 'Café maison au lieu du café',
    dailyAmount: 15,
    targetDays: 30,
    completedDays: 5,
    color: 'amber',
  },
  {
    id: 'ch-small-coins',
    titleAr: 'تحدي حصالة 20 درهم يومياً',
    titleFr: 'Tirelire 20 MAD par jour',
    dailyAmount: 20,
    targetDays: 30,
    completedDays: 4,
    color: 'teal',
  },
];

export const DEFAULT_SHOPPING_LIST: ShoppingListItem[] = [
  { id: 'sh-1', name: 'خضر طازجة (بطاطس، طماطم، بصل)', quantity: '4 كغ', estimatedPrice: 45, checked: false, category: 'vegetables', placeId: 'place-swiqa', placeName: 'السويقة (الخضر والفواكه)' },
  { id: 'sh-2', name: 'فواكه موسمية', quantity: '2 كغ', estimatedPrice: 35, checked: false, category: 'vegetables', placeId: 'place-swiqa', placeName: 'السويقة (الخضر والفواكه)' },
  { id: 'sh-3', name: 'دجاج / لحم / سمك', quantity: '1.5 كغ', estimatedPrice: 75, checked: false, category: 'meat', placeId: 'place-boucherie', placeName: 'الجزار والدواجن' },
  { id: 'sh-4', name: 'حليب وخبز وبيض', quantity: 'أسبوعي', estimatedPrice: 40, checked: false, category: 'groceries', placeId: 'place-hanout', placeName: 'مول الحانوت / الهري' },
];

export const DEFAULT_FREQUENT_GROCERIES: FrequentGroceryItem[] = [
  { id: 'fg-1', name: 'حليب وخبز وبيض', defaultQuantity: 'أسبوعي', lastPrice: 40, category: 'groceries', preferredPlaceId: 'place-hanout', preferredPlaceName: 'مول الحانوت / الهري', count: 6, lastUsedAt: Date.now() - 86400000 },
  { id: 'fg-2', name: 'خضر طازجة (بطاطس، طماطم، بصل)', defaultQuantity: '4 كغ', lastPrice: 45, category: 'vegetables', preferredPlaceId: 'place-swiqa', preferredPlaceName: 'السويقة (الخضر والفواكه)', count: 5, lastUsedAt: Date.now() - 172800000 },
  { id: 'fg-3', name: 'دجاج / لحم / سمك', defaultQuantity: '1.5 كغ', lastPrice: 75, category: 'meat', preferredPlaceId: 'place-boucherie', preferredPlaceName: 'الجزار والدواجن', count: 4, lastUsedAt: Date.now() - 259200000 },
  { id: 'fg-4', name: 'زيت المائدة / زيت الزيتون', defaultQuantity: '1 لتر', lastPrice: 55, category: 'groceries', preferredPlaceId: 'place-bim', preferredPlaceName: 'بيم (BIM)', count: 3, lastUsedAt: Date.now() - 345600000 },
  { id: 'fg-5', name: 'فواكه موسمية', defaultQuantity: '2 كغ', lastPrice: 35, category: 'vegetables', preferredPlaceId: 'place-swiqa', preferredPlaceName: 'السويقة (الخضر والفواكه)', count: 3, lastUsedAt: Date.now() - 432000000 },
  { id: 'fg-6', name: 'أتاي وسكر وقهوة', defaultQuantity: '1 عبوة', lastPrice: 30, category: 'groceries', preferredPlaceId: 'place-hanout', preferredPlaceName: 'مول الحانوت / الهري', count: 2, lastUsedAt: Date.now() - 518400000 },
];

export const DEFAULT_MANUAL_DAILY_TASKS: ManualDailyTask[] = [
  {
    id: 'mdt-1',
    title: 'مراجعة مصاريف اليوم قبل النوم',
    note: 'تذكر تسجيل أي مصروف نقدي صغير',
    timeLabel: '21:30',
    done: false,
    isDailyRecurring: true,
    createdAt: 1700000001000,
  },
  {
    id: 'mdt-2',
    title: 'تفقد التقديات الناقصة في المطبخ',
    note: 'تحديث لائحة التقدية قبل التسوق',
    timeLabel: '10:00',
    done: false,
    isDailyRecurring: true,
    createdAt: 1700000002000,
  },
  {
    id: 'mdt-3',
    title: 'التأكد من الرصيد النقدي في المحفظة',
    note: 'مهمة يدوية للتذكر فقط',
    timeLabel: '18:00',
    done: false,
    isDailyRecurring: true,
    createdAt: 1700000003000,
  },
];

export const DEFAULT_SUBSCRIPTIONS: RecurringHabitOrSub[] = [
  { id: 'sub-1', name: 'الإنترنت والألياف / Wi-Fi', amount: 249, cadence: 'monthly', kind: 'subscription', active: true },
  { id: 'sub-2', name: 'تعبئة الهاتف المحمول', amount: 99, cadence: 'monthly', kind: 'subscription', active: true },
  { id: 'sub-3', name: 'قهوة ومشروبات بالخارج', amount: 15, cadence: 'daily', kind: 'habit', active: true },
];

export function loadStored<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (raw !== null) return JSON.parse(raw) as T;
  } catch {}
  return fallback;
}

export function saveStored<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}
