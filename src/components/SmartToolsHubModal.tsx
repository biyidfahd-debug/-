import React, { useState, useEffect } from 'react';
import {
  X,
  HandCoins,
  ShoppingCart,
  ArrowLeftRight,
  Users,
  Repeat,
  LayoutGrid,
  CheckCircle2,
  ArrowRight,
  PiggyBank,
} from 'lucide-react';
import { MonthBudget, CategoryMeta, ExpenseLocation, FinancialGoal } from '../types/budget';
import { Language } from '../i18n/translations';
import { SmartToolId } from '../types/newFeatures';
import { PersonalLoansTool, MarketShoppingListTool } from './tools/SmartToolsSetA';
import {
  MonthComparatorTool,
  SharedExpenseSplitterTool,
  SubscriptionDrainTool,
} from './tools/SmartToolsSetB';
import { SavingsSimulatorTool } from './tools/SavingsSimulatorTool';

export interface SmartToolMeta {
  id: SmartToolId;
  num: string;
  titleAr: string;
  titleFr: string;
  descAr: string;
  descFr: string;
  icon: React.ReactNode;
}

export const SMART_TOOLS_CATALOG: SmartToolMeta[] = [
  {
    id: 'shopping',
    num: '01',
    titleAr: 'لائحة التسوق السريع',
    titleFr: 'Liste de Courses Express',
    descAr: 'تحضير مقاضي السوق مسبقاً وتحويل المشتريات إلى مصروف بضغطة زر',
    descFr: 'Préparez votre panier et validez vos achats en 1 clic',
    icon: <ShoppingCart className="w-4 h-4" />,
  },
  {
    id: 'splitter',
    num: '02',
    titleAr: 'قسّام الفواتير المشتركة',
    titleFr: 'Partage de Frais',
    descAr: 'تقسيم المصاريف مع العائلة أو الأصدقاء وحفظ حصتك فقط في ميزانيتك',
    descFr: 'Calcul des parts égales et saisie de votre part uniquement',
    icon: <Users className="w-4 h-4" />,
  },
  {
    id: 'loans',
    num: '03',
    titleAr: 'دفتر السلف والديون',
    titleFr: 'Carnet Prêts & Dettes',
    descAr: 'تتبع دقيق للمبالغ «لي عند الناس» و«عليّ للناس» مع سجل الأداء الجزئي',
    descFr: 'Suivi clair des prêts accordés et emprunts personnels P2P',
    icon: <HandCoins className="w-4 h-4" />,
  },
  {
    id: 'subscriptions',
    num: '04',
    titleAr: 'مراقب الاشتراكات والمصاريف المتكررة',
    titleFr: 'Coût Annuel & Abonnements',
    descAr: 'كشف التكلفة السنوية الحقيقية للمصاريف المتكررة ونسبتها من الأجرة',
    descFr: 'Impact annuel des abonnements et dépenses répétitives',
    icon: <Repeat className="w-4 h-4" />,
  },
  {
    id: 'compare',
    num: '05',
    titleAr: 'مقارن ميزانية الشهرين',
    titleFr: 'Comparateur Mensuel',
    descAr: 'مقارنة شاملة للأجرة والمصاريف والفائض بين أي شهرين بالتفصيل',
    descFr: 'Comparaison détaillée poste par poste entre deux mois',
    icon: <ArrowLeftRight className="w-4 h-4" />,
  },
  {
    id: 'savings_simulator',
    num: '06',
    titleAr: 'محاكي تراكم المدخرات السنوية',
    titleFr: 'Simulateur Épargne Annuelle',
    descAr: 'اختبر أثر تقليص المصاريف غير الضرورية على تراكم مدخراتك حتى نهاية السنة',
    descFr: 'Simulez la baisse des dépenses non essentielles sur votre épargne annuelle',
    icon: <PiggyBank className="w-4 h-4" />,
  },
];

interface SmartToolsHubModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTool?: SmartToolId | null;
  currentBudget: MonthBudget;
  allMonths: Record<string, MonthBudget>;
  categoriesMeta: CategoryMeta[];
  goals?: FinancialGoal[];
  onAddExpense: (
    itemId: string,
    amount: number,
    description: string,
    date: string,
    weekNumber?: number,
    time?: string,
    location?: ExpenseLocation
  ) => void;
  lang: Language;
}

export const SmartToolsHubModal: React.FC<SmartToolsHubModalProps> = ({
  isOpen,
  onClose,
  initialTool = null,
  currentBudget,
  allMonths,
  categoriesMeta,
  goals = [],
  onAddExpense,
  lang,
}) => {
  const validInitial =
    initialTool && SMART_TOOLS_CATALOG.some((t) => t.id === initialTool)
      ? initialTool
      : null;
  const [activeTool, setActiveTool] = useState<SmartToolId | null>(validInitial);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      const nextValid =
        initialTool && SMART_TOOLS_CATALOG.some((t) => t.id === initialTool)
          ? initialTool
          : null;
      setActiveTool(nextValid);
    }
  }, [isOpen, initialTool]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(timer);
  }, [toast]);

  if (!isOpen) return null;

  const showToast = (msg: string) => {
    setToast(msg);
  };

  const selectedMeta = activeTool ? SMART_TOOLS_CATALOG.find((t) => t.id === activeTool) : null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-950/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-[#F5F7FA] dark:bg-[#090E17] rounded-3xl border border-slate-200 dark:border-slate-800 w-full max-w-4xl max-h-[92vh] shadow-2xl overflow-hidden flex flex-col">
        {/* Header */}
        <div className="relative overflow-hidden p-4 sm:p-5 bg-gradient-to-r from-[#0B1F2E] via-[#0F4C4C] to-[#065F46] text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0 relative z-10">
            {activeTool ? (
              <button
                type="button"
                onClick={() => setActiveTool(null)}
                className="px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold flex items-center gap-1 transition-colors shrink-0 cursor-pointer"
              >
                <ArrowRight className="w-3.5 h-3.5 ltr:rotate-180" />
                <span>{lang === 'ar' ? 'الأدوات العملية (6)' : 'Tous les outils (6)'}</span>
              </button>
            ) : (
              <div className="w-10 h-10 rounded-full bg-white/15 ring-2 ring-white/25 flex items-center justify-center shrink-0">
                <LayoutGrid className="w-5 h-5 text-white" />
              </div>
            )}
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-black truncate">
                {selectedMeta
                  ? `${selectedMeta.num}. ${lang === 'ar' ? selectedMeta.titleAr : selectedMeta.titleFr}`
                  : (lang === 'ar' ? 'الأدوات المالية العملية (6)' : 'Outils Financiers Pratiques (6)')}
              </h2>
              <p className="text-[11px] text-slate-200 truncate">
                {selectedMeta
                  ? (lang === 'ar' ? selectedMeta.descAr : selectedMeta.descFr)
                  : (lang === 'ar' ? 'أدوات يومية عملية مرتبطة مباشرة بميزانيتك' : 'Outils pratiques connectés directement à votre budget')}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="relative z-10 w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-colors shrink-0 cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Fast Switcher Strip */}
        <div className="flex items-center gap-1.5 px-3 py-2.5 bg-white dark:bg-[#111827] border-b border-slate-200 dark:border-slate-800 overflow-x-auto no-scrollbar shrink-0">
          <button
            type="button"
            onClick={() => setActiveTool(null)}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              activeTool === null
                ? 'bg-teal-700 text-white shadow-xs'
                : 'bg-[#F5F7FA] dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
            }`}
          >
            {lang === 'ar' ? 'جميع الأدوات (6)' : 'Vue globale (6)'}
          </button>
          {SMART_TOOLS_CATALOG.map((tool) => {
            const active = activeTool === tool.id;
            return (
              <button
                key={tool.id}
                type="button"
                onClick={() => setActiveTool(tool.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 flex items-center gap-1.5 transition-colors cursor-pointer ${
                  active
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'bg-[#F5F7FA] dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:border-teal-500'
                }`}
              >
                <span className="font-mono text-[10px] opacity-80">{tool.num}</span>
                <span>{lang === 'ar' ? tool.titleAr : tool.titleFr}</span>
              </button>
            );
          })}
        </div>

        {/* Action Toast */}
        {toast && (
          <div className="bg-emerald-700 text-white text-xs font-bold px-4 py-2 flex items-center justify-center gap-2 shrink-0">
            <CheckCircle2 className="w-4 h-4" />
            <span>{toast}</span>
          </div>
        )}

        {/* Body */}
        <div
          key={activeTool ?? 'hub'}
          className="p-4 sm:p-5 overflow-y-auto flex-1 nav-anim-tab-panel"
        >
          {activeTool === null ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {SMART_TOOLS_CATALOG.map((tool, idx) => {
                const accents = [
                  'bg-teal-700 text-white ring-teal-500/20',
                  'bg-sky-600 text-white ring-sky-500/20',
                  'bg-emerald-600 text-white ring-emerald-500/20',
                  'bg-amber-600 text-white ring-amber-500/20',
                ];
                const badgeClass = accents[idx % accents.length];
                return (
                  <button
                    key={tool.id}
                    type="button"
                    onClick={() => setActiveTool(tool.id)}
                    className="relative overflow-hidden p-3.5 rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 hover:border-teal-500 hover:bg-teal-50/30 dark:hover:bg-teal-950/20 transition-all text-start flex items-center gap-3 group cursor-pointer"
                  >
                    <div
                      className={`relative z-10 w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ring-2 group-hover:scale-105 transition-transform ${badgeClass}`}
                    >
                      {tool.icon}
                    </div>
                    <div className="min-w-0 flex-1 relative z-10">
                      <h3 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white truncate">
                        {tool.num}. {lang === 'ar' ? tool.titleAr : tool.titleFr}
                      </h3>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug line-clamp-2">
                        {lang === 'ar' ? tool.descAr : tool.descFr}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <>
              {activeTool === 'loans' && (
                <PersonalLoansTool currentBudget={currentBudget} lang={lang} onAddExpense={onAddExpense} onNotify={showToast} />
              )}
              {activeTool === 'shopping' && (
                <MarketShoppingListTool currentBudget={currentBudget} lang={lang} onAddExpense={onAddExpense} onNotify={showToast} />
              )}
              {activeTool === 'compare' && (
                <MonthComparatorTool currentBudget={currentBudget} allMonths={allMonths} categoriesMeta={categoriesMeta} lang={lang} />
              )}
              {activeTool === 'splitter' && (
                <SharedExpenseSplitterTool currentBudget={currentBudget} allMonths={allMonths} categoriesMeta={categoriesMeta} lang={lang} onAddExpense={onAddExpense} onNotify={showToast} />
              )}
              {activeTool === 'subscriptions' && (
                <SubscriptionDrainTool currentBudget={currentBudget} lang={lang} />
              )}
              {activeTool === 'savings_simulator' && (
                <SavingsSimulatorTool
                  currentBudget={currentBudget}
                  allMonths={allMonths}
                  categoriesMeta={categoriesMeta}
                  goals={goals}
                  lang={lang}
                  onNotify={showToast}
                />
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
