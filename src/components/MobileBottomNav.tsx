import React, { useRef, useEffect } from 'react';
import {
  Plus,
  Layers,
  ShoppingBasket,
  Receipt,
  Target,
  BarChart3,
  Clock,
  FileText,
  Landmark,
  DollarSign,
  PiggyBank,
  Scale,
  Briefcase,
  Settings,
  LayoutGrid,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Home,
  BookOpenText,
  Pin,
  Activity,
  ShieldAlert,
  HandCoins,
  Compass,
} from 'lucide-react';
import { Language, TRANSLATIONS } from '../i18n/translations';
import { playSelectSound, playTapSound } from '../services/audioService';

interface MobileBottomNavProps {
  currentTab: string;
  onTabChange: (tabId: string) => void;
  isLiteMode: boolean;
  onToggleLiteMode?: (enabled: boolean) => void;
  onOpenQuickAdd: () => void;
  onOpenSyncModal?: () => void;
  onOpenAdvisor?: () => void;
  onOpenMenu: () => void;
  onOpenBankWithdrawal?: () => void;
  onOpenPaydayDistribution?: () => void;
  onOpenSavingsSimulator?: () => void;
  onOpenReconciliation?: () => void;
  onOpenSmartTools?: () => void;
  onOpenSettings?: () => void;
  lang: Language;
}

interface RibbonItem {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  tabId?: string;
  onClick?: () => void;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  currentTab,
  onTabChange,
  isLiteMode,
  onOpenQuickAdd,
  onOpenMenu,
  onOpenBankWithdrawal,
  onOpenPaydayDistribution,
  onOpenSavingsSimulator,
  onOpenReconciliation,
  onOpenSmartTools,
  onOpenSettings,
  lang,
}) => {
  const t = TRANSLATIONS[lang];
  const isAr = lang === 'ar';
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const itemRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const ribbonItems: RibbonItem[] = [
    // 1. الأكثر استعمالاً يومياً (Core Horizons & Daily Tracking)
    {
      id: 'today',
      tabId: 'today',
      label: isAr ? 'اليوم' : "Aujourd'hui",
      icon: Home,
    },
    {
      id: 'daily',
      tabId: 'daily',
      label: isAr ? 'السجل اليومي' : 'Opérations',
      icon: Receipt,
    },
    {
      id: 'weekly-food',
      tabId: 'weekly-food',
      label: isAr ? 'التغذية والمنزل' : 'Alim. & Maison',
      icon: ShoppingBasket,
    },
    {
      id: 'envelopes',
      tabId: 'envelopes',
      label: isAr ? 'الأظرفة' : 'Enveloppes',
      icon: Layers,
    },
    {
      id: 'week',
      tabId: 'week',
      label: isAr ? 'الأسبوع' : 'Semaine',
      icon: Clock,
    },
    {
      id: 'month',
      tabId: 'month',
      label: isAr ? 'الشهر' : 'Mois',
      icon: LayoutGrid,
    },
    {
      id: 'financial-journal',
      tabId: 'financial-journal',
      label: isAr ? 'اليومية المالية' : 'Journal Live',
      icon: BookOpenText,
    },
    // 2. العمليات السريعة والالتزامات الجارية
    ...(onOpenBankWithdrawal
      ? [
          {
            id: 'bank-withdrawal',
            label: isAr ? 'سحب بنكي' : 'Retrait',
            icon: Landmark,
            onClick: onOpenBankWithdrawal,
          },
        ]
      : []),
    ...(onOpenReconciliation
      ? [
          {
            id: 'reconcile',
            label: isAr ? 'مطابقة الجيب' : 'Espèces',
            icon: Scale,
            onClick: onOpenReconciliation,
          },
        ]
      : []),
    {
      id: 'fixed-expenses',
      tabId: 'fixed-expenses',
      label: isAr ? 'المصاريف الثابتة' : 'Fixes',
      icon: Pin,
    },
    {
      id: 'variable-expenses',
      tabId: 'variable-expenses',
      label: isAr ? 'المصاريف المتغيرة' : 'Variables',
      icon: Activity,
    },
    // 3. الأهداف والتخطيط والديون
    {
      id: 'goals',
      tabId: 'goals',
      label: isAr ? 'الأهداف' : 'Objectifs',
      icon: Target,
    },
    {
      id: 'forecasts',
      tabId: 'forecasts',
      label: isAr ? 'التوقعات' : 'Prévisions',
      icon: Compass,
    },
    {
      id: 'loans',
      tabId: 'loans',
      label: isAr ? 'القروض' : 'Crédits & Prêts',
      icon: HandCoins,
    },
    {
      id: 'emergencies',
      tabId: 'emergencies',
      label: isAr ? 'الطوارئ' : 'Urgences',
      icon: ShieldAlert,
    },
    ...(onOpenPaydayDistribution
      ? [
          {
            id: 'payday-dist',
            label: isAr ? 'توزيع الأجرة' : 'Salaire',
            icon: DollarSign,
            onClick: onOpenPaydayDistribution,
          },
        ]
      : []),
    ...(onOpenSavingsSimulator
      ? [
          {
            id: 'savings-sim',
            label: isAr ? 'محاكي الادخار' : 'Simulateur',
            icon: PiggyBank,
            onClick: onOpenSavingsSimulator,
          },
        ]
      : []),
    // 4. التحليلات والتقارير والإعدادات
    {
      id: 'annual',
      tabId: 'annual',
      label: isAr ? 'التحليل' : 'Analyse',
      icon: BarChart3,
    },
    {
      id: 'postponed',
      tabId: 'postponed',
      label: t.postponed,
      icon: Clock,
    },
    {
      id: 'invoice',
      tabId: 'invoice',
      label: isAr ? 'الكشف المفصل' : 'Décompte',
      icon: FileText,
    },
    ...(onOpenSmartTools
      ? [
          {
            id: 'smart-tools',
            label: isAr ? 'أدوات ذكية' : 'Outils',
            icon: Briefcase,
            onClick: onOpenSmartTools,
          },
        ]
      : []),
    ...(onOpenSettings
      ? [
          {
            id: 'settings',
            label: isAr ? 'الإعدادات' : 'Paramètres',
            icon: Settings,
            onClick: onOpenSettings,
          },
        ]
      : []),
  ];

  // Auto-glide ribbon smoothly to keep active tab centered horizontally in both RTL and LTR without shifting page scroll
  useEffect(() => {
    const scroller = scrollerRef.current;
    const normalizedKey = currentTab === 'home' ? 'today' : currentTab;
    const activeEl = itemRefs.current[normalizedKey];
    if (scroller && activeEl) {
      const scrollerRect = scroller.getBoundingClientRect();
      const activeRect = activeEl.getBoundingClientRect();
      const delta =
        activeRect.left +
        activeRect.width / 2 -
        (scrollerRect.left + scrollerRect.width / 2);
      const animsOn =
        typeof document === 'undefined' ||
        (document.documentElement.dataset.allAnimations !== 'false' &&
          document.documentElement.dataset.navAnimations !== 'false');
      if (Math.abs(delta) > 4) {
        scroller.scrollBy({
          left: delta,
          behavior: animsOn ? 'smooth' : 'auto',
        });
      }
    }
  }, [currentTab]);

  const scrollRibbon = (direction: 'prev' | 'next') => {
    const el = scrollerRef.current;
    if (!el) return;
    playTapSound();
    const delta = 180;
    const sign = isAr
      ? direction === 'next'
        ? -delta
        : delta
      : direction === 'next'
      ? delta
      : -delta;
    el.scrollBy({ left: sign, behavior: 'smooth' });
  };

  return (
    <nav
      aria-label={isAr ? 'خط القائمة المتحرك' : 'Barre de menu animée'}
      style={{
        backgroundColor: 'var(--fin-header-bg)',
        borderColor: 'var(--fin-border)',
      }}
      className="fixed bottom-0 inset-x-0 z-40 backdrop-blur-md border-t shadow-[0_-6px_24px_rgba(15,23,42,0.08)] no-print select-none touch-manipulation transition-colors duration-500"
    >
      <div
        className={`mx-auto px-2 sm:px-4 h-[60px] flex items-center gap-2 ${
          isLiteMode ? 'max-w-xl' : 'max-w-[1440px]'
        }`}
      >
        {/* 1. Prominent Instant Expense Trigger (+) */}
        <button
          type="button"
          onClick={() => {
            playTapSound();
            onOpenQuickAdd();
          }}
          title={t.recordExpense}
          aria-label={t.recordExpense}
          className="tactile-touch h-11 px-3 sm:px-3.5 rounded-2xl fin-primary-gradient hover:brightness-110 active:scale-95 text-white flex items-center justify-center gap-1.5 shadow-md transition-all shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
        >
          <Plus className="w-4 h-4 stroke-[3]" />
          <span className="text-xs font-extrabold whitespace-nowrap">
            {isAr ? 'مصروف' : 'Dépense'}
          </span>
        </button>

        {/* Scroll Prev Arrow (Desktop/Tablet) */}
        <button
          type="button"
          onClick={() => scrollRibbon('prev')}
          aria-label={isAr ? 'تمرير لليمين' : 'Défiler précédent'}
          className="hidden sm:flex w-8 h-9 rounded-xl items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0 cursor-pointer"
        >
          {isAr ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
        </button>

        {/* 2. Animated Horizontal Scrolling Menu Strip (خط القائمة المتحرك) */}
        <div
          ref={scrollerRef}
          onWheel={(e) => {
            if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && scrollerRef.current) {
              scrollerRef.current.scrollLeft += e.deltaY;
            }
          }}
          className="flex-1 min-w-0 flex items-center gap-2 overflow-x-auto overflow-y-hidden no-scrollbar scroll-smooth py-1.5 px-0.5"
        >
          {ribbonItems.map((item) => {
            const Icon = item.icon;
            const isActive = Boolean(
              item.tabId &&
                (currentTab === item.tabId ||
                  (item.tabId === 'today' && currentTab === 'home'))
            );
            return (
              <button
                key={item.id}
                ref={(node) => {
                  if (item.tabId) itemRefs.current[item.tabId] = node;
                }}
                type="button"
                onClick={() => {
                  if (item.tabId) {
                    playSelectSound();
                    onTabChange(item.tabId);
                  } else if (item.onClick) {
                    playTapSound();
                    item.onClick();
                  }
                }}
                className={`tactile-touch h-[40px] px-3 py-1.5 rounded-xl flex items-center gap-1.5 text-xs whitespace-nowrap shrink-0 transition-all duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 ${
                  isActive
                    ? 'fin-primary-bg text-white font-extrabold shadow-xs scale-[1.03]'
                    : 'bg-slate-100/90 dark:bg-slate-800/85 text-slate-700 dark:text-slate-200 hover:bg-teal-50 dark:hover:bg-slate-700/80 font-bold'
                }`}
              >
                <Icon
                  className={`w-3.5 h-3.5 shrink-0 ${
                    isActive ? 'text-white/90' : 'text-teal-700 dark:text-emerald-400'
                  }`}
                />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Scroll Next Arrow (Desktop/Tablet) */}
        <button
          type="button"
          onClick={() => scrollRibbon('next')}
          aria-label={isAr ? 'تمرير لليسار' : 'Défiler suivant'}
          className="hidden sm:flex w-8 h-9 rounded-xl items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0 cursor-pointer"
        >
          {isAr ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
        </button>

        {/* 3. Animated Bottom Sheet Drawer Trigger (Replaces 3-bar Side Menu) */}
        <button
          type="button"
          onClick={() => {
            playTapSound();
            onOpenMenu();
          }}
          aria-label={isAr ? 'فتح القائمة السفلية المتحركة' : 'Ouvrir le menu'}
          className="tactile-touch h-11 px-3 rounded-2xl bg-slate-900 hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 text-white flex items-center justify-center gap-1.5 transition-all shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
        >
          <LayoutGrid className="w-4 h-4 text-emerald-400 shrink-0" />
          <span className="hidden sm:inline text-xs font-bold whitespace-nowrap">
            {isAr ? 'المزيد' : 'Tout'}
          </span>
          <ChevronUp className="w-3.5 h-3.5 text-slate-300 shrink-0" />
        </button>
      </div>
    </nav>
  );
};
