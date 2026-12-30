import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Plus,
  ArrowLeftRight,
  Edit2,
  Trash2,
  Check,
  Calendar,
  ShieldCheck,
  TrendingDown,
  ShoppingBag,
  Home,
  Fuel,
  Wifi,
  Zap,
  PiggyBank,
  HeartHandshake,
  Landmark,
  Gem,
  Coffee,
  GraduationCap,
  Shield,
  Gift,
  Car,
  Smartphone,
  Plane,
  Briefcase,
  Tag,
} from 'lucide-react';
import { BudgetItem, MonthBudget } from '../types/budget';
import {
  formatMAD,
  calculateItemSpent,
  getDueStatus,
  getEnvelopesDeficitCoverage,
  mapEnvelopeCategoryTo503020Pillar,
  getEnvelopeSpendingProgress,
  EnvelopeDepletionForecast,
} from '../utils/budgetUtils';
import { Language, TRANSLATIONS } from '../i18n/translations';
import { playTapSound } from '../services/audioService';

interface RealisticEnvelopeCardProps {
  item: BudgetItem;
  currentBudget: MonthBudget;
  isOpen: boolean;
  onToggleOpen: () => void;
  onToggleItemPaid: (itemId: string) => void;
  onOpenEditItem: (item: BudgetItem) => void;
  onDeleteItem: (itemId: string) => void;
  onOpenAddExpenseForItem: (itemId: string) => void;
  onOpenTransferForItem: (itemId: string) => void;
  onOpenCoverDeficitForItem?: (itemId: string) => void;
  onOpenWeeklyFoodView?: () => void;
  depletionForecast?: EnvelopeDepletionForecast;
  lang: Language;
  currentDay: number;
  desktopCompact?: boolean;
}

export const RealisticEnvelopeCard: React.FC<RealisticEnvelopeCardProps> = ({
  item,
  currentBudget,
  isOpen,
  onToggleOpen,
  onToggleItemPaid,
  onOpenEditItem,
  onDeleteItem,
  onOpenAddExpenseForItem,
  onOpenTransferForItem,
  onOpenCoverDeficitForItem,
  onOpenWeeklyFoodView,
  depletionForecast,
  lang,
  currentDay,
}) => {
  const t = TRANSLATIONS[lang];
  const { year, month, expenses } = currentBudget;
  const [isProgressInspectOpen, setIsProgressInspectOpen] = useState(false);

  const deficitReport = getEnvelopesDeficitCoverage(currentBudget);
  const isSavingsItem = !!(deficitReport.savingsItem && deficitReport.savingsItem.id === item.id);

  const itemSpent = calculateItemSpent(item.id, expenses);
  const rawRemaining = item.allocatedAmount - itemSpent;
  const itemRemaining = isSavingsItem ? deficitReport.effectiveSavingsRemaining : rawRemaining;
  const spendingProgress = getEnvelopeSpendingProgress(itemSpent, item.allocatedAmount, lang);
  const ratio = spendingProgress.displayPct;

  const itemDeficitInfo = deficitReport.itemDeficitMap[item.id];
  const isCoveredFromSavings = !isSavingsItem && !!(itemDeficitInfo && itemDeficitInfo.coveredFromSavings > 0);

  const dueInfo = getDueStatus(item, year, month, currentDay, lang);

  const renderEnvelopeIcon = (iconKey?: string) => {
    const cls = "w-5 h-5 text-emerald-700 dark:text-emerald-300";
    switch (iconKey) {
      case 'Home':
      case 'Building2':
        return <Home className="w-5 h-5 text-blue-700 dark:text-blue-300" />;
      case 'Fuel': return <Fuel className="w-5 h-5 text-amber-700 dark:text-amber-300" />;
      case 'Zap': return <Zap className="w-5 h-5 text-yellow-600 dark:text-yellow-400" />;
      case 'Wifi': return <Wifi className="w-5 h-5 text-teal-700 dark:text-teal-300" />;
      case 'PiggyBank': return <PiggyBank className="w-5 h-5 text-emerald-700 dark:text-emerald-300" />;
      case 'HeartHandshake': return <HeartHandshake className="w-5 h-5 text-rose-700 dark:text-rose-300" />;
      case 'Landmark': return <Landmark className="w-5 h-5 text-indigo-700 dark:text-indigo-300" />;
      case 'Coffee': return <Coffee className="w-5 h-5 text-amber-700 dark:text-amber-300" />;
      case 'GraduationCap': return <GraduationCap className="w-5 h-5 text-purple-700 dark:text-purple-300" />;
      case 'Shield': return <Shield className="w-5 h-5 text-emerald-700 dark:text-emerald-300" />;
      case 'Gift': return <Gift className="w-5 h-5 text-rose-600 dark:text-rose-400" />;
      case 'Car': return <Car className="w-5 h-5 text-amber-600 dark:text-amber-400" />;
      case 'Smartphone': return <Smartphone className="w-5 h-5 text-cyan-600 dark:text-cyan-400" />;
      case 'Plane': return <Plane className="w-5 h-5 text-sky-600 dark:text-sky-400" />;
      case 'Briefcase': return <Briefcase className="w-5 h-5 text-slate-700 dark:text-slate-300" />;
      case 'Tag': return <Tag className="w-5 h-5 text-violet-600 dark:text-violet-400" />;
      case 'Gem': return <Gem className="w-5 h-5 text-amber-700 dark:text-amber-300" />;
      case 'ShoppingBag':
      default:
        return <ShoppingBag className={cls} />;
    }
  };

  // Purpose icon & envelope theme
  const getEnvelopeMeta = () => {
    const nameLower = (item.name || '').toLowerCase();
    const iconKey = item.icon || '';

    if (iconKey) {
      let symbol = '📁';
      let label = lang === 'ar' ? `ظرف ${item.name}` : `Enveloppe ${item.name}`;
      if (iconKey === 'ShoppingBag') { symbol = '🛍️'; label = lang === 'ar' ? 'ظرف التغذية والمشتريات' : 'Enveloppe Courses'; }
      else if (iconKey === 'Home' || iconKey === 'Building2') { symbol = '🏠'; label = lang === 'ar' ? 'ظرف الكراء والسكن' : 'Enveloppe Loyer'; }
      else if (iconKey === 'Fuel') { symbol = '⛽'; label = lang === 'ar' ? 'ظرف التنقل والمحروقات' : 'Enveloppe Carburant'; }
      else if (iconKey === 'Zap') { symbol = '⚡'; label = lang === 'ar' ? 'ظرف فواتير الطاقة' : 'Enveloppe Électricité'; }
      else if (iconKey === 'Wifi') { symbol = '📶'; label = lang === 'ar' ? 'ظرف الإنترنت والاتصالات' : 'Enveloppe Internet'; }
      else if (iconKey === 'PiggyBank') { symbol = '🪙'; label = lang === 'ar' ? 'ظرف التوفير والاحتياط' : 'Enveloppe Épargne'; }
      else if (iconKey === 'HeartHandshake') { symbol = '❤️'; label = lang === 'ar' ? 'ظرف الوالدين والأسرة' : 'Enveloppe Famille'; }
      else if (iconKey === 'Landmark') { symbol = '🏦'; label = lang === 'ar' ? 'ظرف سداد الديون' : 'Enveloppe Dettes'; }
      else if (iconKey === 'Coffee') { symbol = '☕'; label = lang === 'ar' ? 'ظرف الترفيه والمقاهي' : 'Enveloppe Loisirs'; }
      else if (iconKey === 'GraduationCap') { symbol = '🎓'; label = lang === 'ar' ? 'ظرف التعليم والدراسة' : 'Enveloppe Éducation'; }
      else if (iconKey === 'Shield') { symbol = '🛡️'; label = lang === 'ar' ? 'ظرف التأمين والطوارئ' : 'Enveloppe Sécurité'; }
      else if (iconKey === 'Gift') { symbol = '🎁'; label = lang === 'ar' ? 'ظرف الهدايا والمناسبات' : 'Enveloppe Cadeaux'; }
      else if (iconKey === 'Car') { symbol = '🚗'; label = lang === 'ar' ? 'ظرف السيارة والنقل' : 'Enveloppe Voiture'; }
      else if (iconKey === 'Smartphone') { symbol = '📱'; label = lang === 'ar' ? 'ظرف الهاتف والتقنية' : 'Enveloppe Mobile'; }
      else if (iconKey === 'Plane') { symbol = '✈️'; label = lang === 'ar' ? 'ظرف العطل والسفر' : 'Enveloppe Voyage'; }
      else if (iconKey === 'Briefcase') { symbol = '💼'; label = lang === 'ar' ? 'ظرف المصاريف المهنية' : 'Enveloppe Professionnelle'; }
      else if (iconKey === 'Tag') { symbol = '🏷️'; label = lang === 'ar' ? `ظرف ${item.name}` : `Enveloppe ${item.name}`; }
      else if (iconKey === 'Gem') { symbol = '💎'; label = lang === 'ar' ? 'ظرف الكماليات والرفاهية' : 'Enveloppe Luxe'; }

      return {
        label,
        icon: renderEnvelopeIcon(iconKey),
        sealColor: 'bg-emerald-800 text-amber-200 border-amber-300',
        ribbonColor: 'bg-emerald-700 text-white',
        paperBg: 'from-amber-50/90 via-stone-50 to-amber-100/60 dark:from-stone-900 dark:via-neutral-900 dark:to-stone-950',
        borderColor: 'border-amber-300/80 dark:border-amber-800/60',
        accentBar: 'bg-emerald-600',
        symbol,
      };
    }

    if (item.isWeeklyFood || nameLower.includes('تغذية') || nameLower.includes('أكل') || nameLower.includes('طعام') || nameLower.includes('سوق') || nameLower.includes('aliment')) {
      return {
        label: lang === 'ar' ? 'ظرف التغذية والسوق الأسبوعي' : 'Enveloppe Alimentation & Marché',
        icon: <ShoppingBag className="w-5 h-5 text-emerald-700 dark:text-emerald-300" />,
        sealColor: 'bg-emerald-700 text-amber-200 border-amber-300',
        ribbonColor: 'bg-emerald-600 text-white',
        paperBg: 'from-amber-50/90 via-stone-50 to-amber-100/60 dark:from-stone-900 dark:via-neutral-900 dark:to-stone-950',
        borderColor: 'border-amber-300/80 dark:border-amber-800/60',
        accentBar: 'bg-emerald-600',
        symbol: '🥖',
      };
    }
    if (iconKey === 'Building2' || nameLower.includes('كراء') || nameLower.includes('سكن') || nameLower.includes('loyer')) {
      return {
        label: lang === 'ar' ? 'ظرف الكراء والسكن' : 'Enveloppe Loyer & Logement',
        icon: <Home className="w-5 h-5 text-blue-700 dark:text-blue-300" />,
        sealColor: 'bg-blue-800 text-amber-200 border-amber-300',
        ribbonColor: 'bg-blue-700 text-white',
        paperBg: 'from-blue-50/70 via-stone-50 to-amber-50/60 dark:from-neutral-900 dark:via-stone-900 dark:to-blue-950/40',
        borderColor: 'border-blue-300/80 dark:border-blue-800/60',
        accentBar: 'bg-blue-600',
        symbol: '🏠',
      };
    }
    if (iconKey === 'HeartHandshake' || nameLower.includes('والد') || nameLower.includes('زوج') || nameLower.includes('أسرة') || nameLower.includes('parents')) {
      return {
        label: lang === 'ar' ? 'ظرف الوالدين ومصروف الأسرة' : 'Enveloppe Parents & Famille',
        icon: <HeartHandshake className="w-5 h-5 text-rose-700 dark:text-rose-300" />,
        sealColor: 'bg-rose-800 text-amber-200 border-amber-300',
        ribbonColor: 'bg-rose-600 text-white',
        paperBg: 'from-rose-50/70 via-stone-50 to-amber-50/60 dark:from-neutral-900 dark:via-stone-900 dark:to-rose-950/40',
        borderColor: 'border-rose-300/80 dark:border-rose-800/60',
        accentBar: 'bg-rose-600',
        symbol: '❤️',
      };
    }
    if (iconKey === 'Fuel' || iconKey === 'Car' || nameLower.includes('وقود') || nameLower.includes('بنزين') || nameLower.includes('سيارة') || nameLower.includes('طوموبيل') || nameLower.includes('مازوط') || nameLower.includes('موتور')) {
      return {
        label: lang === 'ar' ? 'ظرف التنقل والمحروقات' : 'Enveloppe Carburant & Transport',
        icon: <Fuel className="w-5 h-5 text-amber-700 dark:text-amber-300" />,
        sealColor: 'bg-amber-800 text-amber-200 border-amber-300',
        ribbonColor: 'bg-amber-600 text-white',
        paperBg: 'from-amber-50/80 via-stone-50 to-orange-50/60 dark:from-neutral-900 dark:via-stone-900 dark:to-amber-950/40',
        borderColor: 'border-amber-400/80 dark:border-amber-800/60',
        accentBar: 'bg-amber-600',
        symbol: '⛽',
      };
    }
    if (iconKey === 'Zap' || nameLower.includes('ماء') || nameLower.includes('كهرباء') || nameLower.includes('فاتور') || nameLower.includes('lpee') || nameLower.includes('lydec') || nameLower.includes('onee')) {
      return {
        label: lang === 'ar' ? 'ظرف فواتير الماء والكهرباء' : 'Enveloppe Eau & Électricité',
        icon: <Zap className="w-5 h-5 text-yellow-600 dark:text-yellow-400" />,
        sealColor: 'bg-yellow-700 text-white border-yellow-300',
        ribbonColor: 'bg-yellow-600 text-white',
        paperBg: 'from-yellow-50/70 via-stone-50 to-amber-50/60 dark:from-neutral-900 dark:via-stone-900 dark:to-yellow-950/40',
        borderColor: 'border-yellow-400/80 dark:border-yellow-800/60',
        accentBar: 'bg-yellow-500',
        symbol: '⚡',
      };
    }
    if (iconKey === 'Wifi' || nameLower.includes('انترنت') || nameLower.includes('wifi') || nameLower.includes('fibre') || nameLower.includes('هاتف') || nameLower.includes('iam') || nameLower.includes('inwi') || nameLower.includes('orange')) {
      return {
        label: lang === 'ar' ? 'ظرف الإنترنت والاتصالات' : 'Enveloppe Télécoms & Internet',
        icon: <Wifi className="w-5 h-5 text-teal-700 dark:text-teal-300" />,
        sealColor: 'bg-teal-800 text-amber-200 border-amber-300',
        ribbonColor: 'bg-teal-600 text-white',
        paperBg: 'from-teal-50/70 via-stone-50 to-amber-50/60 dark:from-neutral-900 dark:via-stone-900 dark:to-teal-950/40',
        borderColor: 'border-teal-300/80 dark:border-teal-800/60',
        accentBar: 'bg-teal-600',
        symbol: '📶',
      };
    }
    if (nameLower.includes('دين') || nameLower.includes('سلف') || nameLower.includes('قرض') || nameLower.includes('بنك') || nameLower.includes('traite')) {
      return {
        label: lang === 'ar' ? 'ظرف سداد الديون والقروض' : 'Enveloppe Dettes & Crédit',
        icon: <Landmark className="w-5 h-5 text-indigo-700 dark:text-indigo-300" />,
        sealColor: 'bg-indigo-900 text-amber-200 border-amber-300',
        ribbonColor: 'bg-indigo-700 text-white',
        paperBg: 'from-indigo-50/70 via-stone-50 to-amber-50/60 dark:from-neutral-900 dark:via-stone-900 dark:to-indigo-950/40',
        borderColor: 'border-indigo-300/80 dark:border-indigo-800/60',
        accentBar: 'bg-indigo-600',
        symbol: '🏦',
      };
    }
    if (nameLower.includes('ادخار') || nameLower.includes('توفير') || nameLower.includes('شياطة') || nameLower.includes('طوارئ') || nameLower.includes('احتياط') || nameLower.includes('epargne')) {
      return {
        label: lang === 'ar' ? 'ظرف شياطة الاحتياط والادخار' : 'Enveloppe Épargne & Réserve',
        icon: <PiggyBank className="w-5 h-5 text-emerald-700 dark:text-emerald-300" />,
        sealColor: 'bg-amber-600 text-amber-100 border-amber-200',
        ribbonColor: 'bg-emerald-700 text-white',
        paperBg: 'from-emerald-50/70 via-stone-50 to-amber-50/60 dark:from-neutral-900 dark:via-stone-900 dark:to-emerald-950/40',
        borderColor: 'border-emerald-300/80 dark:border-emerald-800/60',
        accentBar: 'bg-emerald-600',
        symbol: '🪙',
      };
    }
    if (nameLower.includes('خروج') || nameLower.includes('قهوة') || nameLower.includes('مطعم') || nameLower.includes('ترفيه') || nameLower.includes('loisir')) {
      return {
        label: lang === 'ar' ? 'ظرف الترفيه والمقاهي' : 'Enveloppe Loisirs & Café',
        icon: <Coffee className="w-5 h-5 text-amber-700 dark:text-amber-300" />,
        sealColor: 'bg-amber-900 text-amber-100 border-amber-400',
        ribbonColor: 'bg-amber-700 text-white',
        paperBg: 'from-amber-50/70 via-stone-50 to-orange-50/60 dark:from-neutral-900 dark:via-stone-900 dark:to-amber-950/40',
        borderColor: 'border-amber-300/80 dark:border-amber-800/60',
        accentBar: 'bg-amber-600',
        symbol: '☕',
      };
    }

    return {
      label: lang === 'ar' ? `ظرف ${item.name}` : `Enveloppe ${item.name}`,
      icon: <Gem className="w-5 h-5 text-slate-700 dark:text-slate-300" />,
      sealColor: 'bg-slate-800 text-amber-200 border-amber-400',
      ribbonColor: 'bg-slate-700 text-white',
      paperBg: 'from-stone-50 via-neutral-50 to-amber-50/50 dark:from-neutral-900 dark:via-stone-900 dark:to-neutral-950',
      borderColor: 'border-stone-300/80 dark:border-stone-800/60',
      accentBar: 'bg-slate-600',
      symbol: '📁',
    };
  };

  const meta = getEnvelopeMeta();
  const pillarKey = mapEnvelopeCategoryTo503020Pillar(item.category);
  const pillarTag =
    pillarKey === 'needs'
      ? lang === 'ar'
        ? '50% أساسيات'
        : '50% Besoins'
      : pillarKey === 'savings'
      ? lang === 'ar'
        ? '20% ادخار/ديون'
        : '20% Épargne'
      : lang === 'ar'
      ? '30% كماليات'
      : '30% Envies';

  // Filter recent expenses for this envelope
  const itemExpenses = expenses.filter((e) => e.itemId === item.id);

  return (
    <div
      id={`envelope-card-${item.id}`}
      className={`relative rounded-3xl transition-all duration-300 group select-none shadow-md hover:shadow-xl scroll-mt-24 ${
        isOpen ? 'ring-2 ring-emerald-500/30' : ''
      }`}
    >
      {/* REAL PHYSICAL ENVELOPE CONTAINER */}
      <div
        className={`bg-gradient-to-b ${meta.paperBg} rounded-3xl border-2 ${meta.borderColor} overflow-hidden flex flex-col relative`}
        style={{
          boxShadow: '0 4px 14px -2px rgba(0,0,0,0.08), 0 2px 6px -1px rgba(0,0,0,0.04)',
        }}
      >
        {/* Envelope Top Flap */}
        <div
          onClick={() => {
            playTapSound();
            onToggleOpen();
          }}
          className="cursor-pointer relative px-4 sm:px-6 pt-3 pb-3 border-b border-amber-200/60 dark:border-neutral-800 bg-amber-100/40 dark:bg-neutral-800/50 hover:bg-amber-100/70 dark:hover:bg-neutral-800/80 transition-colors flex items-center justify-between gap-3"
        >
          {/* Triangular flap fold illusion lines */}
          <div className="absolute top-0 left-1/2 -translate-x-1/2 w-0 h-0 border-l-[30px] sm:border-l-[45px] border-l-transparent border-r-[30px] sm:border-r-[45px] border-r-transparent border-t-[14px] sm:border-t-[18px] border-t-amber-300/50 dark:border-t-neutral-700 pointer-events-none" />

          {/* Left / Envelope Badge & Purpose Icon */}
          <div className="flex items-center gap-2.5 z-10 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-white/90 dark:bg-neutral-800 shadow-inner border border-amber-200/80 dark:border-neutral-700 flex items-center justify-center shrink-0">
              {meta.icon}
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-bold text-amber-800 dark:text-amber-300 tracking-wide truncate">
                  {meta.label}
                </span>
                <span className="text-[10px] font-bold font-mono tabular-nums px-1.5 py-0.5 rounded-md bg-white/75 dark:bg-neutral-800/80 text-neutral-700 dark:text-neutral-300 border border-neutral-200/70 dark:border-neutral-700">
                  {pillarTag}
                </span>
              </div>
              <h3 className="text-base sm:text-lg font-black text-neutral-900 dark:text-neutral-100 tracking-tight flex items-center gap-2">
                <span className={item.isPaid ? 'line-through text-neutral-400' : ''}>
                  {item.name}
                </span>
                {item.isPaid && (
                  <span className="px-2 py-0.5 rounded-lg bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 text-[10px] font-black">
                    {lang === 'ar' ? 'مؤدى ✓' : 'Payé ✓'}
                  </span>
                )}
              </h3>
            </div>
          </div>

          {/* Right / Seal Button & Open/Close Flap Indicator */}
          <div className="flex items-center gap-2.5 z-10 shrink-0">
            <div
              className={`px-3 py-1.5 rounded-xl border shadow-sm flex items-center gap-1.5 font-bold text-xs ${meta.sealColor} transition-colors`}
              title={isOpen ? (lang === 'ar' ? 'إغلاق الظرف' : 'Fermer l’enveloppe') : (lang === 'ar' ? 'فتح الظرف' : 'Ouvrir l’enveloppe')}
            >
              <span className="text-[11px] font-black">
                {isOpen ? (lang === 'ar' ? 'مفتوح' : 'Ouvert') : (lang === 'ar' ? 'افتح' : 'Ouvrir')}
              </span>
              {isOpen ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </div>

            {/* Paid Toggle Checkbox */}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleItemPaid(item.id);
              }}
              title={item.isPaid ? t.paidBadge : (lang === 'ar' ? 'تأكيد أداء هذا الظرف' : 'Marquer comme payé')}
              className={`w-7 h-7 rounded-xl flex items-center justify-center transition-all shrink-0 cursor-pointer ${
                item.isPaid
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'border-2 border-neutral-300 dark:border-neutral-600 hover:border-emerald-500 bg-white dark:bg-neutral-800'
              }`}
            >
              {item.isPaid && <Check className="w-4 h-4 stroke-[3]" />}
            </button>
          </div>
        </div>

        {/* FRONT OF THE ENVELOPE (Always visible summary card) */}
        <div className="p-4 sm:p-5 flex flex-col justify-between relative">
          {/* Envelope Paper Seam Illusion Stitching */}
          <div className="absolute inset-x-4 top-0 border-t border-dashed border-amber-300/60 dark:border-neutral-700/60" />

          {/* Financial Balances Row */}
          <div className="grid grid-cols-3 gap-2 sm:gap-4 py-2 text-center bg-white/70 dark:bg-neutral-800/60 rounded-2xl border border-amber-200/50 dark:border-neutral-700/50 shadow-2xs">
            {/* Allocated */}
            <div className="px-1 sm:px-2">
              <span className="text-[10px] sm:text-[11px] font-bold text-neutral-500 dark:text-neutral-400 block uppercase">
                {lang === 'ar' ? 'مخصص الظرف' : 'Alloué'}
              </span>
              <span className="text-sm sm:text-base font-black font-mono text-neutral-900 dark:text-white">
                {formatMAD(item.allocatedAmount, lang)}
              </span>
            </div>

            {/* Spent */}
            <div className="px-1 sm:px-2 border-x border-amber-200/50 dark:border-neutral-700/50">
              <span className="text-[10px] sm:text-[11px] font-bold text-neutral-500 dark:text-neutral-400 block uppercase">
                {lang === 'ar' ? 'المصروف' : 'Dépensé'}
              </span>
              <span className="text-sm sm:text-base font-black font-mono text-amber-600 dark:text-amber-400">
                {formatMAD(itemSpent, lang)}
              </span>
            </div>

            {/* Remaining in Envelope */}
            <div className="px-1 sm:px-2">
              <span className="text-[10px] sm:text-[11px] font-bold text-neutral-500 dark:text-neutral-400 block uppercase">
                {lang === 'ar' ? 'المتبقي في الظرف' : 'Reste'}
              </span>
              <span
                className={`text-sm sm:text-base font-black font-mono ${
                  itemRemaining >= 0
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {formatMAD(itemRemaining, lang)}
              </span>
            </div>
          </div>

          {/* Interactive Consumption Progress Indicator (<50% Green, 50-80% Orange, >80% Red) */}
          {(() => {
            const exactPct =
              item.allocatedAmount > 0
                ? Number(((itemSpent / item.allocatedAmount) * 100).toFixed(1))
                : itemSpent > 0
                ? 100
                : 0;
            const threshold50 = Number((item.allocatedAmount * 0.5).toFixed(2));
            const threshold80 = Number((item.allocatedAmount * 0.8).toFixed(2));
            const isOverAllocated = itemSpent > item.allocatedAmount && (item.allocatedAmount > 0 || itemSpent > 0);
            return (
              <div className="mt-3 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className={`font-mono font-black tabular-nums ${spendingProgress.textClass}`}>
                      {lang === 'ar' ? `نسبة الإنفاق: ${exactPct}%` : `Dépenses : ${exactPct}%`}
                    </span>
                    <span
                      className={`px-1.5 py-0.5 rounded-md border text-[10px] font-bold leading-none ${spendingProgress.badgeClass}`}
                    >
                      {spendingProgress.statusLabel}
                    </span>
                  </div>
                  <span className="flex items-center gap-1.5 font-bold font-mono text-[10.5px] text-neutral-500 dark:text-neutral-400">
                    {dueInfo.hasDueDate && dueInfo.status !== 'paid' && (
                      <span className={dueInfo.status === 'overdue' ? 'text-rose-600 dark:text-rose-400' : 'text-amber-600 dark:text-amber-400'}>
                        ⏰ {dueInfo.badgeLabel}
                      </span>
                    )}
                    <span className="hidden sm:inline opacity-75">
                      {lang === 'ar' ? 'انقر للتفاصيل' : 'Détails'}
                    </span>
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    playTapSound();
                    setIsProgressInspectOpen((prev) => !prev);
                  }}
                  aria-expanded={isProgressInspectOpen}
                  title={
                    lang === 'ar'
                      ? `${formatMAD(itemSpent, lang)} مصروف من أصل ${formatMAD(item.allocatedAmount, lang)} (${exactPct}%) — انقر لعرض التفاصيل`
                      : `${formatMAD(itemSpent, lang)} dépensés sur ${formatMAD(item.allocatedAmount, lang)} (${exactPct}%)`
                  }
                  className="w-full text-start cursor-pointer focus-visible:outline-none group/bar"
                >
                  <div
                    role="progressbar"
                    aria-valuenow={Math.min(100, ratio)}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label={lang === 'ar' ? `نسبة الإنفاق لظرف ${item.name}` : `Progression des dépenses pour ${item.name}`}
                    className={`relative w-full h-3.5 bg-neutral-200/90 dark:bg-neutral-800 rounded-full overflow-hidden shadow-inner p-0.5 transition-all group-hover/bar:ring-2 group-hover/bar:ring-teal-500/35 ${
                      isProgressInspectOpen ? 'ring-2 ring-teal-500/45' : ''
                    }`}
                  >
                    <div
                      className={`h-full transition-all duration-500 rounded-full ${spendingProgress.barBgClass}`}
                      style={{ width: `${spendingProgress.fillWidthPct}%` }}
                    />
                    <span
                      className="absolute inset-y-0 start-1/2 w-[1.5px] bg-neutral-500/35 dark:bg-white/25 pointer-events-none"
                      aria-hidden="true"
                    />
                    <span
                      className="absolute inset-y-0 start-[80%] w-[1.5px] bg-neutral-500/45 dark:bg-white/30 pointer-events-none"
                      aria-hidden="true"
                    />
                  </div>
                </button>

                {isProgressInspectOpen && (
                  <div className="p-2.5 rounded-2xl bg-white/90 dark:bg-neutral-900/90 border border-amber-200/80 dark:border-neutral-700 text-[10.5px] space-y-2 animate-in fade-in duration-150">
                    <div className="flex flex-wrap items-center justify-between gap-2 font-mono tabular-nums">
                      <span className="font-sans font-bold text-neutral-600 dark:text-neutral-300">
                        {lang === 'ar' ? 'تفصيل نسبة الاستهلاك:' : 'Détail de consommation :'}
                      </span>
                      <span className="font-black text-neutral-900 dark:text-white">
                        {formatMAD(itemSpent, lang)} / {formatMAD(item.allocatedAmount, lang)} ({exactPct}%)
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5 text-center font-mono tabular-nums">
                      <div className="p-1.5 rounded-xl bg-neutral-50 dark:bg-neutral-800/80 border border-neutral-200/70 dark:border-neutral-700/70">
                        <span className="font-sans text-[9.5px] text-neutral-500 dark:text-neutral-400 block">
                          {lang === 'ar' ? 'نصف المخصص (50%)' : 'Seuil 50%'}
                        </span>
                        <strong className="text-neutral-800 dark:text-neutral-200">
                          {formatMAD(threshold50, lang)}
                        </strong>
                      </div>
                      <div className="p-1.5 rounded-xl bg-neutral-50 dark:bg-neutral-800/80 border border-neutral-200/70 dark:border-neutral-700/70">
                        <span className="font-sans text-[9.5px] text-neutral-500 dark:text-neutral-400 block">
                          {lang === 'ar' ? 'حد التحذير (80%)' : 'Seuil 80%'}
                        </span>
                        <strong className="text-amber-600 dark:text-amber-400">
                          {formatMAD(threshold80, lang)}
                        </strong>
                      </div>
                      <div className="p-1.5 rounded-xl bg-neutral-50 dark:bg-neutral-800/80 border border-neutral-200/70 dark:border-neutral-700/70">
                        <span className="font-sans text-[9.5px] text-neutral-500 dark:text-neutral-400 block">
                          {isOverAllocated
                            ? lang === 'ar' ? 'فائض الصرف' : 'Dépassement'
                            : lang === 'ar' ? 'متاح قبل السقف' : 'Disponible'}
                        </span>
                        <strong
                          className={
                            isOverAllocated
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-emerald-700 dark:text-emerald-400'
                          }
                        >
                          {formatMAD(Math.abs(item.allocatedAmount - itemSpent), lang)}
                        </strong>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })()}

          {/* Predictive Weekly Depletion Alert (based on spending pace) */}
          {depletionForecast && depletionForecast.willDepleteBeforeWeekEnd && (
            <div
              className={`mt-2.5 p-2.5 rounded-xl border flex flex-wrap items-center justify-between gap-2 text-xs ${
                depletionForecast.riskLevel === 'critical'
                  ? 'bg-rose-50/90 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800/70 text-rose-900 dark:text-rose-200'
                  : 'bg-amber-50/90 dark:bg-amber-950/50 border-amber-200 dark:border-amber-800/70 text-amber-900 dark:text-amber-200'
              }`}
            >
              <div className="flex items-start gap-2 min-w-0 flex-1">
                <TrendingDown
                  className={`w-4 h-4 shrink-0 mt-0.5 ${
                    depletionForecast.riskLevel === 'critical'
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-amber-600 dark:text-amber-400'
                  }`}
                />
                <div className="min-w-0 leading-snug">
                  <div className="font-bold flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span>
                      {lang === 'ar' ? 'توقع نفاد قبل نهاية الأسبوع' : 'Épuisement prévu avant fin de semaine'}
                    </span>
                    <span className="font-mono text-[11px] tabular-nums opacity-90">
                      ({depletionForecast.predictedDepletionLabel})
                    </span>
                  </div>
                  <div className="text-[11px] opacity-90 mt-0.5 font-mono tabular-nums">
                    {lang === 'ar'
                      ? `الوتيرة: ${formatMAD(depletionForecast.dailyPace, lang)}/يوم · السقف الآمن: ${formatMAD(depletionForecast.safeDailyAllowance, lang)}/يوم`
                      : `Rythme : ${formatMAD(depletionForecast.dailyPace, lang)}/j · Plafond sûr : ${formatMAD(depletionForecast.safeDailyAllowance, lang)}/j`}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  playTapSound();
                  if (onOpenCoverDeficitForItem) {
                    onOpenCoverDeficitForItem(item.id);
                  } else {
                    onOpenTransferForItem(item.id);
                  }
                }}
                className={`px-2.5 py-1 rounded-lg font-bold text-[11px] shrink-0 transition-colors cursor-pointer ${
                  depletionForecast.riskLevel === 'critical'
                    ? 'bg-rose-600 hover:bg-rose-700 text-white'
                    : 'bg-amber-600 hover:bg-amber-700 text-white'
                }`}
              >
                {lang === 'ar' ? 'تفادي العجز' : 'Éviter le déficit'}
              </button>
            </div>
          )}

          {/* Automatic Deficit Coverage Callout Badge */}
          {isSavingsItem && deficitReport.totalDeficitCoveredFromSavings > 0 && (
            <div className="mt-2.5 p-2 rounded-xl bg-indigo-50/90 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800/60 flex items-center gap-2 text-indigo-900 dark:text-indigo-200 text-xs">
              <ShieldCheck className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
              <div className="leading-snug">
                <span className="font-bold">
                  {lang === 'ar' ? 'صمام التوفير الآلي:' : 'Absorption auto :'}
                </span>{' '}
                {lang === 'ar'
                  ? `تم اقتطاع ${formatMAD(deficitReport.totalDeficitCoveredFromSavings, lang)} تلقائياً من شياطة التوفير لتغطية عجز الأظرفة المستنفذة.`
                  : `${formatMAD(deficitReport.totalDeficitCoveredFromSavings, lang)} absorbés automatiquement pour couvrir le déficit des enveloppes épuisées.`}
              </div>
            </div>
          )}

          {isCoveredFromSavings && (
            <div className="mt-2.5 p-2 rounded-xl bg-amber-50/90 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800/60 flex items-center gap-2 text-amber-900 dark:text-amber-200 text-xs">
              <ShieldCheck className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              <div className="leading-snug">
                <span className="font-bold">
                  {lang === 'ar' ? 'تغطية تلقائية من التوفير:' : 'Couverture auto :'}
                </span>{' '}
                {lang === 'ar'
                  ? `استُنفذ هذا الظرف، وتم خصم الزيادة (${formatMAD(itemDeficitInfo.coveredFromSavings, lang)}) تلقائياً من ظرف التوفير (شياطة الاحتياط).`
                  : `Enveloppe épuisée : dépassement de ${formatMAD(itemDeficitInfo.coveredFromSavings, lang)} prélevé directement sur l'enveloppe épargne.`}
              </div>
            </div>
          )}

          {/* Quick Action Toolbar (visible on front) */}
          <div className="mt-3.5 pt-3 border-t border-amber-200/60 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              {/* Add Expense to this Envelope */}
              <button
                type="button"
                onClick={() => onOpenAddExpenseForItem(item.id)}
                className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-xs transition-transform active:scale-95 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{lang === 'ar' ? 'تسجيل مصروف' : 'Dépense'}</span>
              </button>

              {/* Transfer Money to/from this envelope */}
              <button
                type="button"
                onClick={() => onOpenTransferForItem(item.id)}
                title={lang === 'ar' ? 'نقل مبلغ من هذا الظرف إلى ظرف آخر' : 'Transférer vers une autre enveloppe'}
                className="px-2.5 sm:px-3 py-1.5 rounded-xl bg-amber-100 hover:bg-amber-200 dark:bg-amber-950/70 dark:hover:bg-amber-900/80 text-amber-900 dark:text-amber-200 font-bold text-xs flex items-center gap-1.5 border border-amber-300 dark:border-amber-700 transition-colors cursor-pointer"
              >
                <ArrowLeftRight className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                <span className="hidden sm:inline">{lang === 'ar' ? 'نقل مبلغ' : 'Transférer'}</span>
              </button>

              {/* If weekly food, direct button to 4 weekly envelopes view */}
              {item.isWeeklyFood && onOpenWeeklyFoodView && (
                <button
                  type="button"
                  onClick={onOpenWeeklyFoodView}
                  className="px-2.5 py-1.5 rounded-xl bg-teal-50 hover:bg-teal-100 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300 font-bold text-xs flex items-center gap-1 border border-teal-200 dark:border-teal-800 cursor-pointer"
                >
                  <Calendar className="w-3.5 h-3.5 text-teal-600" />
                  <span>{lang === 'ar' ? 'الأظرفة الـ 4' : '4 Semaines'}</span>
                </button>
              )}
            </div>

            {/* Flap Toggle Button */}
            <button
              type="button"
              onClick={() => {
                playTapSound();
                onToggleOpen();
              }}
              className="text-xs font-bold text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white flex items-center gap-1 px-2.5 py-1 rounded-xl hover:bg-white/80 dark:hover:bg-neutral-800 transition-colors cursor-pointer"
            >
              <span>{isOpen ? (lang === 'ar' ? 'طي الظرف' : 'Fermer') : (lang === 'ar' ? 'محتويات الظرف' : 'Détails')}</span>
              {isOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* INSIDE THE OPENED ENVELOPE (Revealed when open) */}
        {isOpen && (
          <div className="bg-amber-50/50 dark:bg-neutral-950/80 border-t-2 border-dashed border-amber-300/80 dark:border-neutral-700 p-4 sm:p-5 space-y-4 animate-in slide-in-from-top-4 duration-300">
            {/* Visual Banknotes / Inside Money Compartment */}
            <div className="p-3 bg-gradient-to-r from-emerald-900/10 via-amber-800/10 to-emerald-900/10 rounded-2xl border border-emerald-300/40 dark:border-emerald-800/40 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-xl">💵</span>
                <div>
                  <span className="text-[11px] font-bold text-emerald-900 dark:text-emerald-300 block">
                    {lang === 'ar' ? 'السيولة المتوفرة داخل الظرف الآن:' : 'Liquidités disponibles dans l’enveloppe :'}
                  </span>
                  <span className="text-sm font-mono font-black text-emerald-800 dark:text-emerald-200">
                    {formatMAD(Math.max(0, itemRemaining), lang)}
                  </span>
                </div>
              </div>

              {/* Quick transfer shortcut directly from inside */}
              <button
                type="button"
                onClick={() => onOpenTransferForItem(item.id)}
                className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs flex items-center gap-1.5 shadow-xs transition-all active:scale-95 cursor-pointer"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" />
                <span>{lang === 'ar' ? 'نقل مبلغ لظرف آخر' : 'Transférer'}</span>
              </button>
            </div>

            {/* Notes or details */}
            {item.notes && (
              <div className="text-xs p-2.5 rounded-xl bg-white/80 dark:bg-neutral-800/80 border border-neutral-200 dark:border-neutral-700 text-neutral-600 dark:text-neutral-300">
                <span className="font-semibold">{item.notes}</span>
              </div>
            )}

            {/* Recent Expenses Inside this Envelope */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-bold text-neutral-500 dark:text-neutral-400">
                <span>{lang === 'ar' ? `المصاريف المسجلة في هذا الظرف (${itemExpenses.length})` : `Dépenses enregistrées (${itemExpenses.length})`}</span>
                <span className="text-[10px] font-mono text-neutral-400">
                  {lang === 'ar' ? 'المجموع: ' : 'Total : '}{formatMAD(itemSpent, lang)}
                </span>
              </div>

              {itemExpenses.length === 0 ? (
                <div className="p-4 text-center rounded-2xl bg-white/60 dark:bg-neutral-900/60 border border-neutral-200/60 dark:border-neutral-800 text-xs text-neutral-400 italic">
                  {lang === 'ar' ? 'لم يتم تسجيل أي مصروف في هذا الظرف حتى الآن.' : 'Aucune dépense enregistrée dans cette enveloppe.'}
                </div>
              ) : (
                <div className="space-y-1.5 max-h-48 overflow-y-auto pe-1">
                  {itemExpenses.map((exp) => (
                    <div
                      key={exp.id}
                      className="p-2.5 rounded-xl bg-white dark:bg-neutral-800/90 border border-neutral-200/80 dark:border-neutral-700/80 flex items-center justify-between gap-2 text-xs shadow-2xs"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="font-bold text-neutral-900 dark:text-white truncate">
                          {exp.description}
                        </p>
                        <p className="text-[10px] text-neutral-400 font-mono">
                          {exp.date} {exp.time ? `• ${exp.time}` : ''}
                        </p>
                      </div>
                      <span className="font-mono font-bold tabular-nums text-neutral-900 dark:text-white shrink-0">
                        {formatMAD(exp.amount, lang)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Action buttons inside envelope */}
            <div className="pt-2 flex items-center justify-between border-t border-amber-200/60 dark:border-neutral-800">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onOpenEditItem(item)}
                  className="px-3 py-1.5 rounded-xl bg-neutral-100 hover:bg-neutral-200 dark:bg-neutral-800 dark:hover:bg-neutral-700 text-neutral-800 dark:text-neutral-200 font-bold text-xs flex items-center gap-1 transition-colors cursor-pointer"
                >
                  <Edit2 className="w-3.5 h-3.5 text-neutral-500" />
                  <span>{lang === 'ar' ? 'تعديل الظرف' : 'Modifier'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => onDeleteItem(item.id)}
                  className="px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/60 dark:hover:bg-rose-900/60 text-rose-700 dark:text-rose-300 font-bold text-xs flex items-center gap-1 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5 text-rose-500" />
                  <span>{lang === 'ar' ? 'حذف الظرف' : 'Supprimer'}</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  playTapSound();
                  onToggleOpen();
                }}
                className="text-xs font-bold text-amber-900 dark:text-amber-300 hover:underline flex items-center gap-1 cursor-pointer"
              >
                <span>{lang === 'ar' ? 'إغلاق الظرف' : 'Fermer'}</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
