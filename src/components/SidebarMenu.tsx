import React, { useState, useEffect } from 'react';
import {
  X,
  Home,
  Layers,
  BarChart3,
  Receipt,
  ShoppingBag,
  Target,
  Clock,
  Scale,
  Compass,
  Settings,
  Save,
  Moon,
  Sun,
  SunMoon,
  Languages,
  Volume2,
  VolumeX,
  ChevronLeft,
  ChevronRight,
  Zap,
  Sparkles,
  Calendar,
  DollarSign,
  Share2,
  DownloadCloud,
  FileText,
  Lock,
  ShieldCheck,
  Bell,
  ArrowRightLeft,
  CalendarClock,
  Pin,
  AlertTriangle,
  BookmarkCheck,
  Search,
  FileSpreadsheet,
  Landmark,
  Wand2,
  Briefcase,
  Smartphone,
  Presentation,
  SlidersHorizontal,
  PiggyBank,
  CalendarRange,
  BookOpenText,
  Activity,
  ShieldAlert,
  HandCoins,
  RefreshCw,
} from 'lucide-react';
import { SmartToolId } from '../types/newFeatures';
import { Language } from '../i18n/translations';
import {
  playTapSound,
  playSelectSound,
  playSuccessSound,
  SoundSettings,
  saveSoundSettings,
} from '../services/audioService';
import { ConnectivityBadge } from './OfflineIndicator';
import { PWAInstallButton } from './PWAInstallButton';
import { WorkspaceSection } from './WorkspaceDetailsModal';
import { DynamicBrandIcon } from './DynamicBrandIcon';
import { FinancialThemeState } from '../utils/financialTheme';
import { ThemePreference } from '../types/budget';
import { getThemeModeStatusLabel } from '../utils/themeMode';

interface SidebarMenuProps {
  isOpen: boolean;
  onClose: () => void;
  currentTab: string;
  onTabChange: (tabId: string) => void;
  onOpenQuickAddExpense: () => void;
  darkMode: boolean;
  themePreference?: ThemePreference;
  onToggleDarkMode: () => void;
  lang: Language;
  onToggleLanguage: () => void;
  onSaveData?: () => void;
  onOpenReconciliation?: () => void;
  onOpenForecast?: () => void;
  onOpenSettings?: () => void;
  onOpenAdvisor?: () => void;
  soundSettings: SoundSettings;
  onUpdateSoundSettings: (newSettings: SoundSettings) => void;
  onOpenSecuritySettings?: () => void;
  onLockAppNow?: () => void;
  isLockEnabled?: boolean;
  onOpenPdfReport?: () => void;
  onOpenRolloverModal?: () => void;
  onOpenPaydayModal?: () => void;
  onOpenExportImport?: () => void;
  onOpenShareApp?: () => void;
  onOpenSyncModal?: () => void;
  onOpenNotifications?: () => void;
  onOpenPaydayDistribution?: () => void;
  onOpenTransferSurplus?: () => void;
  onOpenScheduledExpenses?: () => void;
  onOpenAutoFixedExpenses?: () => void;
  onOpenEmergencyMode?: () => void;
  onOpenShortcuts?: () => void;
  onOpenMonthManager?: () => void;
  onOpenPacingAdvice?: () => void;
  alertsCount?: number;
  onOpenSmartTools?: (toolId?: SmartToolId) => void;
  onOpenAccountsModal?: () => void;
  onOpenAutoRules?: () => void;
  onToggleLiteMode?: () => void;
  onOpenEditWeeks?: () => void;
  onOpenPptReport?: () => void;
  onOpenSavingsSimulator?: () => void;
  onOpenBankWithdrawal?: () => void;
  onOpenFundingTransfer?: () => void;
  onOpenWorkspaceDetails?: (section?: WorkspaceSection) => void;
  financialTheme?: FinancialThemeState;
  appUpdateAvailable?: boolean;
  appVersion?: string;
  onCheckForUpdates?: () => void;
}

type MenuCategory = 'all' | 'daily' | 'envelopes' | 'planning' | 'system';
type DuoThemeVariant = 'greenSolid' | 'redSolid' | 'duoSplit' | 'greenRing' | 'redRing';

interface MenuItem {
  id: string;
  title: string;
  description: string;
  icon: React.ReactNode;
  variant: DuoThemeVariant;
  category: MenuCategory;
  badge?: string;
  action: () => void;
  isActive?: boolean;
}

const DUO_VARIANTS: Record<
  DuoThemeVariant,
  {
    circle: string;
    tag: string;
    cardHover: string;
    arrowHover: string;
  }
> = {
  greenSolid: {
    circle: 'bg-teal-700 text-white border-teal-700 ring-2 ring-emerald-500/20 shadow-xs',
    tag: 'bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-emerald-300 border border-teal-200 dark:border-teal-800',
    cardHover: 'hover:border-teal-500 hover:bg-teal-50/40 dark:hover:bg-teal-950/20',
    arrowHover: 'group-hover:bg-teal-700 group-hover:text-white group-hover:border-teal-700',
  },
  redSolid: {
    circle: 'bg-sky-600 text-white border-sky-600 ring-2 ring-teal-500/20 shadow-xs',
    tag: 'bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300 border border-sky-200 dark:border-sky-800',
    cardHover: 'hover:border-sky-500 hover:bg-sky-50/40 dark:hover:bg-sky-950/20',
    arrowHover: 'group-hover:bg-sky-600 group-hover:text-white group-hover:border-sky-600',
  },
  duoSplit: {
    circle: 'bg-gradient-to-tr from-[#0B1F2E] via-teal-700 to-emerald-600 text-white border-white/20 ring-2 ring-teal-500/20 shadow-xs',
    tag: 'bg-gradient-to-r from-[#0F766E] to-[#059669] text-white',
    cardHover: 'hover:border-emerald-500 hover:bg-emerald-50/40 dark:hover:bg-emerald-950/20',
    arrowHover: 'group-hover:bg-gradient-to-tr group-hover:from-[#0F766E] group-hover:to-[#059669] group-hover:text-white',
  },
  greenRing: {
    circle: 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800 ring-2 ring-teal-500/15',
    tag: 'bg-emerald-600 text-white',
    cardHover: 'hover:border-emerald-500 hover:bg-emerald-50/40 dark:hover:bg-emerald-950/20',
    arrowHover: 'group-hover:bg-emerald-600 group-hover:text-white group-hover:border-emerald-600',
  },
  redRing: {
    circle: 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-300 dark:border-amber-800 ring-2 ring-amber-500/15',
    tag: 'bg-amber-600 text-white',
    cardHover: 'hover:border-amber-500 hover:bg-amber-50/40 dark:hover:bg-amber-950/20',
    arrowHover: 'group-hover:bg-amber-600 group-hover:text-white group-hover:border-amber-600',
  },
};

export const SidebarMenu: React.FC<SidebarMenuProps> = ({
  isOpen,
  onClose,
  currentTab,
  onTabChange,
  onOpenQuickAddExpense,
  darkMode,
  themePreference,
  onToggleDarkMode,
  lang,
  onToggleLanguage,
  onSaveData,
  onOpenReconciliation,
  onOpenForecast,
  onOpenSettings,
  onOpenAdvisor,
  soundSettings = { soundEffects: true, voiceReading: false },
  onUpdateSoundSettings,
  onOpenSecuritySettings,
  onLockAppNow,
  isLockEnabled,
  onOpenPdfReport,
  onOpenRolloverModal,
  onOpenPaydayModal,
  onOpenExportImport,
  onOpenShareApp,
  onOpenSyncModal,
  onOpenNotifications,
  onOpenPaydayDistribution,
  onOpenTransferSurplus,
  onOpenScheduledExpenses,
  onOpenAutoFixedExpenses,
  onOpenEmergencyMode,
  onOpenShortcuts,
  onOpenMonthManager,
  onOpenPacingAdvice,
  alertsCount = 0,
  onOpenSmartTools,
  onOpenAccountsModal,
  onOpenAutoRules,
  onToggleLiteMode,
  onOpenEditWeeks,
  onOpenPptReport,
  onOpenSavingsSimulator,
  onOpenBankWithdrawal,
  onOpenFundingTransfer,
  onOpenWorkspaceDetails,
  financialTheme,
  appUpdateAvailable = false,
  appVersion = '2.4.0',
  onCheckForUpdates,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<MenuCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const onCloseRef = React.useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!isOpen) {
      setSearchQuery('');
      return;
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  const handleSelectTab = (tabId: string) => {
    playSelectSound();
    onTabChange(tabId);
    onClose();
  };

  const handleAction = (callback?: () => void) => {
    if (!callback) return;
    playTapSound();
    onClose();
    callback();
  };

  const safeSoundEffects = soundSettings?.soundEffects ?? soundSettings?.effectsEnabled ?? true;

  const toggleSoundEffects = () => {
    const updated = { ...soundSettings, soundEffects: !safeSoundEffects };
    onUpdateSoundSettings?.(updated);
    saveSoundSettings(updated);
    if (updated.soundEffects) playTapSound();
  };

  const allMenuItems: MenuItem[] = [
    // 1. اليومي والحسابات (Ordered by daily frequency)
    {
      id: 'tab-today',
      title: lang === 'ar' ? 'واجهة اليوم (الاستقبال)' : "Vue Aujourd'hui (Accueil)",
      description:
        lang === 'ar'
          ? 'السقف الآمن لليوم، السيولة المتاحة، المهام، ومصاريف اليوم فقط'
          : 'Plafond du jour, liquidités, tâches et dépenses du jour',
      icon: <Sun className="w-5 h-5" />,
      variant: 'greenSolid',
      category: 'daily',
      badge: lang === 'ar' ? 'الاستقبال' : 'Accueil',
      action: () => handleSelectTab('today'),
      isActive: currentTab === 'today' || currentTab === 'home',
    },
    {
      id: 'action-quick-add',
      title: lang === 'ar' ? 'تسجيل مصروف جديد (+)' : 'Nouvelle dépense (+)',
      description:
        lang === 'ar'
          ? 'ربط تلقائي ذكي بالظرف مع خيارات ثانوية للحساب والتصنيف'
          : 'Liaison auto à l’enveloppe, compte source et catégorie',
      icon: <Receipt className="w-5 h-5" />,
      variant: 'redSolid',
      category: 'daily',
      badge: lang === 'ar' ? 'سريع' : 'Express',
      action: () => handleAction(onOpenQuickAddExpense),
    },
    {
      id: 'tab-daily',
      title: lang === 'ar' ? 'سجل العمليات اليومية' : 'Journal Quotidien',
      description:
        lang === 'ar'
          ? 'استعراض، تعديل، وحذف كل مصاريف الشهر مع التصفية'
          : 'Historique complet des opérations avec édition et filtres',
      icon: <Receipt className="w-5 h-5" />,
      variant: 'greenRing',
      category: 'daily',
      badge: lang === 'ar' ? 'السجل' : 'Journal',
      action: () => handleSelectTab('daily'),
      isActive: currentTab === 'daily',
    },
    {
      id: 'action-accounts-breakdown',
      title: lang === 'ar' ? 'أرصدة الحسابات (Espèces / CIH / التجاري)' : 'Comptes : Espèces / CIH / Attijari',
      description:
        lang === 'ar'
          ? 'متابعة الرصيد الحقيقي لكل حساب والتحويل بينها'
          : 'Soldes et virements entre Espèces, CIH et Attijari',
      icon: <Landmark className="w-5 h-5" />,
      variant: 'duoSplit',
      category: 'daily',
      badge: lang === 'ar' ? '3 حسابات' : '3 comptes',
      action: () => handleAction(onOpenAccountsModal),
    },
    ...(onOpenFundingTransfer
      ? [
          {
            id: 'action-external-funding',
            title:
              lang === 'ar'
                ? 'تغذية حساب بتحويل مستلم (خارج الأجرة)'
                : 'Alimenter un compte (hors salaire)',
            description:
              lang === 'ar'
                ? 'إضافة تحويل بنكي أو مبلغ خارجي إلى التجاري أو CIH أو الكاش مع سجل كامل'
                : 'Créditer Attijari, CIH ou Espèces par un virement reçu hors salaire',
            icon: <HandCoins className="w-5 h-5" />,
            variant: 'greenSolid' as DuoThemeVariant,
            category: 'daily' as MenuCategory,
            badge: lang === 'ar' ? '+ تحويل' : '+ Crédit',
            action: () => handleAction(onOpenFundingTransfer),
          },
        ]
      : []),
    ...(onOpenBankWithdrawal
      ? [
          {
            id: 'action-bank-withdrawal',
            title:
              lang === 'ar'
                ? 'السحب البنكي وتتبع السحوبات'
                : 'Retraits bancaires & Suivi',
            description:
              lang === 'ar'
                ? 'سحب من الشباك الآلي نحو الكاش أو الظرف مع لوحة تتبع السحوبات'
                : 'Retrait GAB vers cash/enveloppe et journal de suivi des retraits',
            icon: <Landmark className="w-5 h-5" />,
            variant: 'redSolid' as DuoThemeVariant,
            category: 'daily' as MenuCategory,
            badge: lang === 'ar' ? 'سحب/تتبع' : 'Retraits',
            action: () => handleAction(onOpenBankWithdrawal),
          },
        ]
      : []),
    {
      id: 'action-reconciliation',
      title: lang === 'ar' ? 'مطابقة الرصيد النقدي الفعلي' : 'Ajustement du solde réel',
      description:
        lang === 'ar'
          ? 'مقارنة رصيد التطبيق بما في جيبك وحساباتك وتعديل الفرق'
          : 'Alignement comptable avec vos liquidités réelles',
      icon: <Scale className="w-5 h-5" />,
      variant: 'greenRing',
      category: 'daily',
      badge: lang === 'ar' ? 'مطابقة' : 'Ajustement',
      action: () => handleAction(onOpenReconciliation),
    },
    {
      id: 'tab-week',
      title: lang === 'ar' ? 'واجهة الأسبوع الحالي' : 'Vue Semaine active',
      description:
        lang === 'ar'
          ? 'متابعة الأسبوع المالي، ظرف التغذية، والتنبيهات ومصاريف الأسبوع'
          : 'Enveloppe hebdomadaire, alertes et dépenses de la semaine',
      icon: <CalendarRange className="w-5 h-5" />,
      variant: 'redSolid',
      category: 'daily',
      badge: lang === 'ar' ? 'أسبوعي' : 'Semaine',
      action: () => handleSelectTab('week'),
      isActive: currentTab === 'week',
    },
    {
      id: 'tab-month',
      title: lang === 'ar' ? 'واجهة الشهر والملخص الشامل' : 'Vue Mois & Synthèse',
      description:
        lang === 'ar'
          ? 'الرصيد المتاح الشهري، الحسابات، الأدوات الذكية، وملخص الأظرفة'
          : 'Synthèse mensuelle, comptes, outils et enveloppes',
      icon: <Home className="w-5 h-5" />,
      variant: 'duoSplit',
      category: 'daily',
      badge: lang === 'ar' ? 'شهري' : 'Mois',
      action: () => handleSelectTab('month'),
      isActive: currentTab === 'month',
    },
    {
      id: 'tab-financial-journal',
      title: lang === 'ar' ? 'اليومية المالية المحيّنة' : 'Journal Financier Live',
      description:
        lang === 'ar'
          ? 'واجهة شاملة ومحيّنة للرصيد، الحسابات الثلاثة، وسجل العمليات بالرصيد التراكمي'
          : 'Tableau de bord temps réel : soldes, 3 comptes et grand livre chronologique',
      icon: <BookOpenText className="w-5 h-5" />,
      variant: 'greenSolid',
      category: 'daily',
      badge: lang === 'ar' ? 'محيّنة' : 'Direct',
      action: () => handleSelectTab('financial-journal'),
      isActive: currentTab === 'financial-journal',
    },
    {
      id: 'action-shortcuts',
      title: lang === 'ar' ? 'اختصارات المصاريف المتكررة' : 'Raccourcis de dépenses',
      description:
        lang === 'ar'
          ? 'تخصيص أزرار القهوة، الخبز، والمواصلات للتسجيل بضغطة واحدة'
          : 'Dépenses habituelles enregistrables en 1 clic',
      icon: <Zap className="w-5 h-5" />,
      variant: 'greenRing',
      category: 'daily',
      badge: lang === 'ar' ? 'بضغطة' : '1-Clic',
      action: () => handleAction(onOpenShortcuts),
    },
    {
      id: 'tab-invoice',
      title: lang === 'ar' ? 'الكشف الشهري المفصل' : 'Décompte Mensuel Détaillé',
      description:
        lang === 'ar'
          ? 'كشف تسلسلي للعمليات مع الرصيد التراكمي وتصدير CSV'
          : 'Relevé comptable séquentiel et export CSV',
      icon: <FileSpreadsheet className="w-5 h-5" />,
      variant: 'redRing',
      category: 'daily',
      badge: lang === 'ar' ? 'كشف مفصل' : 'Décompte',
      action: () => handleSelectTab('invoice'),
      isActive: currentTab === 'invoice',
    },

    // 2. الأظرفة والفواتير (Ordered by operational importance)
    {
      id: 'tab-weekly-food',
      title: lang === 'ar' ? 'ميزانية التغذية الأسبوعية' : 'Budget Alimentaire Hebdo',
      description:
        lang === 'ar'
          ? 'توزيع مصروف التغذية على 4 أسابيع متوازنة'
          : 'Suivi des courses sur 4 enveloppes hebdomadaires',
      icon: <ShoppingBag className="w-5 h-5" />,
      variant: 'redSolid',
      category: 'envelopes',
      badge: lang === 'ar' ? '4 أسابيع' : '4 Sem.',
      action: () => handleSelectTab('weekly-food'),
      isActive: currentTab === 'weekly-food',
    },
    {
      id: 'tab-envelopes',
      title: lang === 'ar' ? 'إدارة الأظرفة والمخصصات' : 'Enveloppes & Allocations',
      description:
        lang === 'ar'
          ? 'ضبط الأظرفة الأساسية والمخصصة وتوزيع المبالغ'
          : 'Gestion des postes, seuils et allocations mensuelles',
      icon: <Layers className="w-5 h-5" />,
      variant: 'greenSolid',
      category: 'envelopes',
      badge: lang === 'ar' ? 'الأظرفة' : 'Enveloppes',
      action: () => handleSelectTab('envelopes'),
      isActive: currentTab === 'envelopes',
    },
    {
      id: 'tab-fixed-expenses',
      title: lang === 'ar' ? 'المصاريف الثابتة والفواتير' : 'Charges Fixes & Factures',
      description:
        lang === 'ar'
          ? 'صفحة مخصصة للالتزامات الشهرية الثابتة مع الأداء بضغطة واحدة والرصيد المحجوز'
          : 'Page dédiée aux loyers, factures fixes, échéances et paiement en 1 clic',
      icon: <Pin className="w-5 h-5" />,
      variant: 'greenSolid',
      category: 'envelopes',
      badge: lang === 'ar' ? 'ثابتة' : 'Fixes',
      action: () => handleSelectTab('fixed-expenses'),
      isActive: currentTab === 'fixed-expenses',
    },
    {
      id: 'tab-variable-expenses',
      title: lang === 'ar' ? 'المصاريف المتغيرة واليومية' : 'Dépenses Variables',
      description:
        lang === 'ar'
          ? 'تتبع الصرف المتغير وتصنيفه وتصفيته مع سقف يومي ذكي وتسجيل فوري'
          : 'Suivi, filtres et enregistrement rapide des dépenses variables',
      icon: <Activity className="w-5 h-5" />,
      variant: 'redSolid',
      category: 'envelopes',
      badge: lang === 'ar' ? 'متغيرة' : 'Variables',
      action: () => handleSelectTab('variable-expenses'),
      isActive: currentTab === 'variable-expenses',
    },
    {
      id: 'action-payday-dist',
      title: lang === 'ar' ? 'توزيع الأجرة التلقائي' : 'Répartition du salaire',
      description:
        lang === 'ar'
          ? 'تقسيم الراتب الشهري على الأظرفة الأساسية فوراً'
          : 'Ventilation immédiate du salaire sur vos enveloppes',
      icon: <DollarSign className="w-5 h-5" />,
      variant: 'duoSplit',
      category: 'envelopes',
      badge: lang === 'ar' ? 'الراتب' : 'Salaire',
      action: () => handleAction(onOpenPaydayDistribution),
    },
    {
      id: 'tab-emergencies',
      title: lang === 'ar' ? 'الطوارئ وصندوق الأمان' : 'Urgences & Fonds de Sécurité',
      description:
        lang === 'ar'
          ? 'إدارة احتياطي الطوارئ وامتصاص المصاريف الطارئة دون إخلال بالأساسيات'
          : 'Réserve d’urgence, autonomie financière et plan d’absorption',
      icon: <ShieldAlert className="w-5 h-5" />,
      variant: 'redRing',
      category: 'envelopes',
      badge: lang === 'ar' ? 'طوارئ' : 'Urgences',
      action: () => handleSelectTab('emergencies'),
      isActive: currentTab === 'emergencies',
    },
    {
      id: 'tab-loans',
      title: lang === 'ar' ? 'القروض والأقساط والسلف' : 'Crédits & Prêts Personnels',
      description:
        lang === 'ar'
          ? 'متابعة الأقساط البنكية الشهرية ودفتر السلف الشخصي (لي وعليّ)'
          : 'Suivi des mensualités bancaires et carnet des prêts personnels P2P',
      icon: <HandCoins className="w-5 h-5" />,
      variant: 'duoSplit',
      category: 'envelopes',
      badge: lang === 'ar' ? 'قروض' : 'Crédits',
      action: () => handleSelectTab('loans'),
      isActive: currentTab === 'loans',
    },
    {
      id: 'action-scheduled',
      title: lang === 'ar' ? 'جدول المواعيد والتذكيرات' : 'Échéancier & Rappels',
      description:
        lang === 'ar'
          ? 'برمجة الفواتير والالتزامات القادمة مع تاريخ الاستحقاق'
          : 'Planification des paiements à venir',
      icon: <CalendarClock className="w-5 h-5" />,
      variant: 'redRing',
      category: 'envelopes',
      badge: lang === 'ar' ? 'مواعيد' : 'Agenda',
      action: () => handleAction(onOpenScheduledExpenses),
    },
    {
      id: 'action-auto-fixed',
      title: lang === 'ar' ? 'التسجيل التلقائي للثوابت' : 'Enregistrement auto des fixes',
      description:
        lang === 'ar'
          ? 'تفعيل وتسجيل الفواتير الشهرية الثابتة تلقائياً وتأكيد الأداء'
          : 'Automatisation mensuelle des charges fixes (loyer, factures)',
      icon: <Pin className="w-5 h-5" />,
      variant: 'greenRing',
      category: 'envelopes',
      badge: lang === 'ar' ? 'تلقائي' : 'Auto',
      action: () => handleAction(onOpenAutoFixedExpenses),
    },
    {
      id: 'tab-postponed',
      title: lang === 'ar' ? 'الالتزامات المؤجلة' : 'Engagements différés',
      description:
        lang === 'ar'
          ? 'متابعة الدفعات المؤجلة للشهر القادم لحماية السيولة'
          : 'Suivi des paiements reportés au mois suivant',
      icon: <Clock className="w-5 h-5" />,
      variant: 'redRing',
      category: 'envelopes',
      badge: lang === 'ar' ? 'مؤجلة' : 'Différé',
      action: () => handleSelectTab('postponed'),
      isActive: currentTab === 'postponed',
    },
    ...(onOpenWorkspaceDetails
      ? [
          {
            id: 'action-workspace-details',
            title: lang === 'ar' ? 'نافذة تفاصيل الأظرفة و 50/30/20' : 'Espace détaillé 50/30/20 & Jauges',
            description:
              lang === 'ar'
                ? 'استعراض قاعدة 50/30/20، الأشرطة، التصنيف المفتوح، ولائحة التسوق'
                : 'Règle 50/30/20, jauges, répartition ouverte et liste de courses',
            icon: <Layers className="w-5 h-5" />,
            variant: 'greenRing' as DuoThemeVariant,
            category: 'envelopes' as MenuCategory,
            badge: '50/30/20',
            action: () => handleAction(() => onOpenWorkspaceDetails('rule503020')),
          },
        ]
      : []),
    {
      id: 'action-month-manager',
      title: lang === 'ar' ? 'إدارة ميزانيات الأشهر' : 'Gestionnaire des mois',
      description:
        lang === 'ar'
          ? 'إنشاء ميزانية شهر جديد أو تعديل الراتب وبداية الدورة'
          : 'Créer, modifier ou supprimer vos budgets mensuels',
      icon: <Calendar className="w-5 h-5" />,
      variant: 'greenRing',
      category: 'envelopes',
      badge: lang === 'ar' ? 'الأشهر' : 'Mois',
      action: () => handleAction(onOpenMonthManager),
    },
    {
      id: 'action-payday-cycle',
      title: lang === 'ar' ? 'يوم بداية الدورة المالية' : 'Cycle de paie mensuel',
      description:
        lang === 'ar'
          ? 'ضبط يوم استلام الأجرة لبداية حساب الأسابيع منه'
          : 'Jour d’encaissement du salaire',
      icon: <Calendar className="w-5 h-5" />,
      variant: 'greenRing',
      category: 'envelopes',
      badge: lang === 'ar' ? 'الدورة' : 'Cycle',
      action: () => handleAction(onOpenPaydayModal),
    },
    ...(onOpenEditWeeks
      ? [
          {
            id: 'action-edit-weeks',
            title: lang === 'ar' ? 'ضبط وتخصيص الأسابيع الأربعة' : 'Ajuster les 4 Semaines',
            description:
              lang === 'ar'
                ? 'تعديل تواريخ وميزانية الأسابيع الأربعة للشهر المالي'
                : 'Personnaliser les dates et budgets des 4 semaines',
            icon: <SlidersHorizontal className="w-5 h-5" />,
            variant: 'greenRing' as DuoThemeVariant,
            category: 'envelopes' as MenuCategory,
            badge: lang === 'ar' ? 'الأسابيع' : 'Semaines',
            action: () => handleAction(onOpenEditWeeks),
          },
        ]
      : []),
    {
      id: 'action-rollover',
      title: lang === 'ar' ? 'إغلاق الشهر وترحيل الفائض' : 'Clôture & Report mensuel',
      description:
        lang === 'ar'
          ? 'ترحيل الفائض أو الديون للشهر الموالي'
          : 'Report des reliquats au mois suivant',
      icon: <BookmarkCheck className="w-5 h-5" />,
      variant: 'greenSolid',
      category: 'envelopes',
      badge: lang === 'ar' ? 'ترحيل' : 'Clôture',
      action: () => handleAction(onOpenRolloverModal),
    },

    // 3. الادخار والتحليلات
    {
      id: 'tab-goals',
      title: lang === 'ar' ? 'صناديق الأهداف والادخار' : 'Objectifs & Épargne',
      description:
        lang === 'ar'
          ? 'صناديق ادخار مخصصة للأولويات ومتابعة التقدم'
          : 'Cagnottes dédiées et suivi de votre épargne',
      icon: <Target className="w-5 h-5" />,
      variant: 'greenSolid',
      category: 'planning',
      badge: lang === 'ar' ? 'أهداف' : 'Objectifs',
      action: () => handleSelectTab('goals'),
      isActive: currentTab === 'goals',
    },
    {
      id: 'tab-forecasts',
      title: lang === 'ar' ? 'التوقعات المالية والمحاكاة' : 'Prévisions & Simulations',
      description:
        lang === 'ar'
          ? 'صفحة متكاملة لتوقع نهاية الشهر، محاكاة وتيرة الصرف، وادخار 3 و 6 و 12 شهراً'
          : 'Simulateur de rythme quotidien et projections à 3, 6 et 12 mois',
      icon: <Compass className="w-5 h-5" />,
      variant: 'duoSplit',
      category: 'planning',
      badge: lang === 'ar' ? 'توقعات' : 'Prévisions',
      action: () => handleSelectTab('forecasts'),
      isActive: currentTab === 'forecasts',
    },
    {
      id: 'tab-annual',
      title: lang === 'ar' ? 'التحليلات والمبيانات السنوية' : 'Analyses & Graphiques',
      description:
        lang === 'ar'
          ? 'مبيانات الصرف المفتوح، تطور الأشهر، ومؤشرات الأمان المالي'
          : 'Graphiques annuels et suivi mensuel comparé',
      icon: <BarChart3 className="w-5 h-5" />,
      variant: 'redSolid',
      category: 'planning',
      badge: lang === 'ar' ? 'تحليلات' : 'Bilan',
      action: () => handleSelectTab('annual'),
      isActive: currentTab === 'annual',
    },
    {
      id: 'action-advisor',
      title: lang === 'ar' ? 'المستشار المالي الذكي' : 'Conseiller Financier IA',
      description:
        lang === 'ar'
          ? 'تحليل ذكي وتوصيات عملية لميزانيتك الشهرية'
          : 'Analyses et recommandations financières IA',
      icon: <Sparkles className="w-5 h-5" />,
      variant: 'greenSolid',
      category: 'planning',
      badge: lang === 'ar' ? 'ذكاء' : 'IA',
      action: () => handleAction(onOpenAdvisor),
    },
    ...(onOpenSmartTools
      ? [
          {
            id: 'action-smart-tools',
            title: lang === 'ar' ? 'الأدوات المالية الذكية (6)' : 'Outils Intelligents (6)',
            description:
              lang === 'ar'
                ? 'لائحة السوق، قسّام الفواتير، دفتر السلف، الاشتراكات، مقارن الشهرين، ومحاكي الادخار'
                : 'Courses, partage de frais, prêts, abonnements, comparateur et simulateur',
            icon: <Briefcase className="w-5 h-5" />,
            variant: 'duoSplit' as DuoThemeVariant,
            category: 'planning' as MenuCategory,
            badge: lang === 'ar' ? '6 أدوات' : '6 outils',
            action: () => handleAction(() => onOpenSmartTools()),
          },
        ]
      : []),
    ...(onOpenSavingsSimulator
      ? [
          {
            id: 'action-savings-simulator',
            title: lang === 'ar' ? 'محاكي تراكم المدخرات السنوية' : 'Simulateur d’Épargne Annuelle',
            description:
              lang === 'ar'
                ? 'اختبر أثر تقليل الكماليات والمصاريف الثانوية على ادخار نهاية السنة'
                : 'Simulez l’impact des coupes non essentielles sur l’épargne annuelle',
            icon: <PiggyBank className="w-5 h-5" />,
            variant: 'greenSolid' as DuoThemeVariant,
            category: 'planning' as MenuCategory,
            badge: lang === 'ar' ? 'محاكي' : 'Simuler',
            action: () => handleAction(onOpenSavingsSimulator),
          },
        ]
      : []),
    {
      id: 'action-transfer-surplus',
      title: lang === 'ar' ? 'تحويل الفائض والمناقلات' : 'Virements & Surplus',
      description:
        lang === 'ar'
          ? 'نقل المبالغ بين الأظرفة أو تحويل الفائض لصناديق الادخار'
          : 'Transfert de reliquats entre enveloppes ou objectifs',
      icon: <ArrowRightLeft className="w-5 h-5" />,
      variant: 'greenRing',
      category: 'planning',
      badge: lang === 'ar' ? 'تحويل' : 'Virement',
      action: () => handleAction(onOpenTransferSurplus),
    },
    {
      id: 'action-forecast',
      title: lang === 'ar' ? 'توقعات نهاية الشهر' : 'Prévisions de fin de mois',
      description:
        lang === 'ar'
          ? 'تقدير الفائض أو العجز المحتمل حسب نسق الصرف الحالي'
          : 'Projection du solde en fin de cycle',
      icon: <Compass className="w-5 h-5" />,
      variant: 'greenRing',
      category: 'planning',
      badge: lang === 'ar' ? 'توقعات' : 'Prévisions',
      action: () => handleAction(onOpenForecast),
    },
    {
      id: 'action-pacing-advice',
      title: lang === 'ar' ? 'مؤشر الوتيرة والسقف اليومي' : 'Rythme & Plafonds',
      description:
        lang === 'ar'
          ? 'مراقبة وتيرة الصرف اليومي والأسبوعي للحفاظ على التوازن'
          : 'Vitesse de dépense et limites sûres',
      icon: <Compass className="w-5 h-5" />,
      variant: 'redRing',
      category: 'planning',
      badge: lang === 'ar' ? 'الوتيرة' : 'Rythme',
      action: () => handleAction(onOpenPacingAdvice),
    },
    ...(onOpenAutoRules
      ? [
          {
            id: 'action-auto-rules',
            title: lang === 'ar' ? 'قواعد التصنيف التلقائي' : 'Règles de catégorisation auto',
            description:
              lang === 'ar'
                ? 'ربط الكلمات المفتاحية بالظرف والحساب تلقائياً عند الكتابة'
                : 'Associer vos mots-clés aux enveloppes et comptes',
            icon: <Wand2 className="w-5 h-5" />,
            variant: 'greenRing' as DuoThemeVariant,
            category: 'planning' as MenuCategory,
            badge: lang === 'ar' ? 'ذكي' : 'Auto',
            action: () => handleAction(onOpenAutoRules),
          },
        ]
      : []),
    {
      id: 'action-emergency',
      title: lang === 'ar' ? 'خطة الطوارئ وإعادة التوازن' : 'Plan d’urgence budgétaire',
      description:
        lang === 'ar'
          ? 'تغطية النفقات الطارئة بمرونة دون الإخلال بالأساسيات'
          : 'Absorption des imprévus sans endettement',
      icon: <AlertTriangle className="w-5 h-5" />,
      variant: 'redRing',
      category: 'planning',
      badge: lang === 'ar' ? 'طوارئ' : 'Urgence',
      action: () => handleAction(onOpenEmergencyMode),
    },

    // 4. التقارير، الحماية والنظام (Ordered by importance)
    {
      id: 'action-notifications',
      title: lang === 'ar' ? 'مركز التنبيهات والإشعارات' : 'Centre de Notifications',
      description:
        lang === 'ar'
          ? 'تنبيهات استهلاك الأظرفة ومواعيد استحقاق الفواتير'
          : 'Alertes de seuils d’enveloppes et échéances proches',
      icon: <Bell className="w-5 h-5" />,
      variant: alertsCount > 0 ? 'redSolid' : 'greenRing',
      category: 'system',
      badge:
        alertsCount > 0
          ? `${alertsCount} ${lang === 'ar' ? 'تنبيه' : 'alerte(s)'}`
          : lang === 'ar'
          ? 'نشط'
          : 'Actif',
      action: () => handleAction(onOpenNotifications),
    },
    {
      id: 'action-settings',
      title: lang === 'ar' ? 'الإعدادات العامة' : 'Paramètres Généraux',
      description:
        lang === 'ar'
          ? 'الأجرة، التنبيهات، النسخ التلقائي، وإعدادات الميزانية'
          : 'Réglages globaux, alertes et sauvegardes',
      icon: <Settings className="w-5 h-5" />,
      variant: 'greenSolid',
      category: 'system',
      badge: lang === 'ar' ? 'إعدادات' : 'Réglages',
      action: () => handleAction(onOpenSettings),
    },
    {
      id: 'action-app-updates',
      title: lang === 'ar' ? 'تحديثات التطبيق والإصدار' : 'Mises à jour de l’application',
      description: appUpdateAvailable
        ? lang === 'ar'
          ? 'يتوفر إصدار جديد جاهز للتثبيت الفوري مع حفظ كافة بياناتك'
          : 'Nouvelle version prête à installer sans perte de données'
        : lang === 'ar'
        ? 'التحقق التلقائي واليدوي من توفر آخر التحيينات والإصدارات'
        : 'Vérifier et installer la dernière version disponible',
      icon: <RefreshCw className="w-5 h-5" />,
      variant: appUpdateAvailable ? 'greenSolid' : 'greenRing',
      category: 'system',
      badge: appUpdateAvailable
        ? lang === 'ar'
          ? 'تحديث جديد!'
          : 'MàJ prête !'
        : `v${appVersion}`,
      action: () => handleAction(onCheckForUpdates || onOpenSettings),
    },
    {
      id: 'action-security',
      title: lang === 'ar' ? 'الحماية والقفل السري' : 'Sécurité & Code PIN',
      description:
        lang === 'ar'
          ? 'قفل التطبيق بالرمز السري أو البصمة لحماية الخصوصية'
          : 'Protection par code PIN ou empreinte digitale',
      icon: <ShieldCheck className="w-5 h-5" />,
      variant: isLockEnabled ? 'greenSolid' : 'redRing',
      category: 'system',
      badge: isLockEnabled
        ? lang === 'ar'
          ? 'مفعل'
          : 'Actif'
        : lang === 'ar'
        ? 'متاح'
        : 'Inactif',
      action: () => handleAction(onOpenSecuritySettings),
    },
    {
      id: 'action-export-import',
      title: lang === 'ar' ? 'النسخ الاحتياطي والاستعادة JSON' : 'Sauvegarde & Restauration JSON',
      description:
        lang === 'ar'
          ? 'تصدير نسخة احتياطية كاملة أو استيرادها في أي وقت'
          : 'Exportation et réimportation sécurisée de vos données',
      icon: <Save className="w-5 h-5" />,
      variant: 'duoSplit',
      category: 'system',
      badge: 'JSON',
      action: () => handleAction(onOpenExportImport),
    },
    {
      id: 'action-sync',
      title: lang === 'ar' ? 'مزامنة الحاسوب والهاتف' : 'Synchronisation Multi-Appareils',
      description:
        lang === 'ar'
          ? 'نقل ودمج بياناتك بين الهاتف والحاسوب عبر رمز QR أو ملف'
          : 'Échange des données par QR Code ou fichier',
      icon: <DownloadCloud className="w-5 h-5" />,
      variant: 'greenRing',
      category: 'system',
      badge: lang === 'ar' ? 'مزامنة' : 'Synchro',
      action: () => handleAction(onOpenSyncModal),
    },
    {
      id: 'action-pdf',
      title: lang === 'ar' ? 'تقرير PDF الشامل والجدولة التلقائية' : 'Rapport PDF Complet & Auto',
      description:
        lang === 'ar'
          ? 'تصدير PDF شامل فوري أو تلقائي أسبوعياً، شهرياً أو دورياً حسب اختيارك'
          : 'Export PDF complet immédiat ou automatique (hebdo, mensuel, périodique)',
      icon: <FileText className="w-5 h-5" />,
      variant: 'redRing',
      category: 'system',
      badge: 'PDF',
      action: () => handleAction(onOpenPdfReport),
    },
    ...(onOpenPptReport
      ? [
          {
            id: 'action-ppt',
            title: lang === 'ar' ? 'تقرير عرض PowerPoint' : 'Présentation PowerPoint (PPT)',
            description:
              lang === 'ar'
                ? 'تصدير عرض تقديمي شامل لإحصائيات الشهر والميزانية'
                : 'Exporter une présentation complète du bilan mensuel',
            icon: <Presentation className="w-5 h-5" />,
            variant: 'redRing' as DuoThemeVariant,
            category: 'system' as MenuCategory,
            badge: 'PPT',
            action: () => handleAction(onOpenPptReport),
          },
        ]
      : []),
    ...(onToggleLiteMode
      ? [
          {
            id: 'action-lite-mode',
            title: lang === 'ar' ? 'التبديل بين عرض الهاتف والحاسوب' : 'Basculer Mode Mobile / Complet',
            description:
              lang === 'ar'
                ? 'التنقل السريع بين واجهة الهاتف المبسطة والواجهة الشاملة'
                : 'Passer entre l’interface mobile rapide et le mode complet',
            icon: <Smartphone className="w-5 h-5" />,
            variant: 'greenRing' as DuoThemeVariant,
            category: 'system' as MenuCategory,
            badge: lang === 'ar' ? 'العرض' : 'Affichage',
            action: () => handleAction(onToggleLiteMode),
          },
        ]
      : []),
    {
      id: 'action-share',
      title: lang === 'ar' ? 'تثبيت ومشاركة التطبيق' : 'Installer & Partager l’App',
      description:
        lang === 'ar'
          ? 'تثبيت التطبيق للعمل أوفلاين على الهاتف والحاسوب'
          : 'Installation PWA hors-ligne et partage',
      icon: <Share2 className="w-5 h-5" />,
      variant: 'greenRing',
      category: 'system',
      badge: 'PWA',
      action: () => handleAction(onOpenShareApp),
    },
  ];

  const categoryFilters = [
    { id: 'all' as MenuCategory, label: lang === 'ar' ? 'الكل' : 'Tous' },
    { id: 'daily' as MenuCategory, label: lang === 'ar' ? 'اليومي والحسابات' : 'Quotidien' },
    { id: 'envelopes' as MenuCategory, label: lang === 'ar' ? 'الأظرفة والفواتير' : 'Enveloppes' },
    { id: 'planning' as MenuCategory, label: lang === 'ar' ? 'الادخار والتحليلات' : 'Épargne & Outils' },
    { id: 'system' as MenuCategory, label: lang === 'ar' ? 'التقارير والنظام' : 'Système' },
  ];

  const filteredItems = allMenuItems.filter((item) => {
    const matchesCategory = selectedCategory === 'all' || item.category === selectedCategory;
    if (!matchesCategory) return false;

    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase().trim();
    return (
      item.title.toLowerCase().includes(q) ||
      item.description.toLowerCase().includes(q) ||
      (item.badge && item.badge.toLowerCase().includes(q))
    );
  });

  if (!isOpen) return null;

  return (
    <div
      dir={lang === 'ar' ? 'rtl' : 'ltr'}
      className="fixed inset-0 z-50 flex items-end justify-center animate-in fade-in duration-200"
    >
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/60 backdrop-blur-xs transition-opacity"
        onClick={() => {
          playTapSound();
          onClose();
        }}
      />

      {/* Bottom Animated Sheet Drawer */}
      <div
        className="bottom-sheet-rise relative z-10 w-full max-w-3xl bg-[#F5F7FA] dark:bg-[#090E17] h-[88vh] sm:h-auto sm:max-h-[85vh] rounded-t-3xl shadow-2xl flex flex-col border-t border-x border-slate-200 dark:border-slate-800 overflow-hidden"
      >
        {/* Drag Handle Affordance */}
        <div
          style={financialTheme ? { backgroundColor: financialTheme.iconVaultFrom } : undefined}
          className="bg-[#0B1F2E] pt-2.5 pb-0.5 flex justify-center shrink-0 transition-colors duration-500"
        >
          <div className="w-12 h-1.5 rounded-full bg-white/30" />
        </div>

        {/* Top Header */}
        <div
          style={
            financialTheme
              ? {
                  backgroundImage: `linear-gradient(135deg, ${financialTheme.iconVaultFrom}, ${financialTheme.gradientVia}, ${financialTheme.gradientTo})`,
                }
              : undefined
          }
          className="relative overflow-hidden px-4 sm:px-5 py-3.5 border-b border-white/10 bg-gradient-to-r from-[#0B1F2E] via-[#0F4C4C] to-[#065F46] text-white flex items-center justify-between shadow-xs shrink-0 transition-all duration-500"
        >
          <div className="flex items-center gap-3 relative z-10 min-w-0">
            {financialTheme ? (
              <DynamicBrandIcon
                theme={financialTheme}
                size={40}
                className="rounded-2xl shadow-md"
              />
            ) : (
              <img
                src="/icon.svg?v=5"
                alt="ميزانيتي"
                className="w-10 h-10 rounded-2xl border border-white/30 shadow-md shrink-0"
              />
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="font-extrabold text-base text-white tracking-wide truncate">
                  {lang === 'ar' ? 'القائمة الرئيسية — ميزانيتي' : 'Menu Principal'}
                </h2>
                <ConnectivityBadge lang={lang} />
              </div>
              <p className="text-[11px] text-white/90 truncate">
                {financialTheme
                  ? lang === 'ar'
                    ? financialTheme.expressiveMessageAr
                    : financialTheme.expressiveMessageFr
                  : lang === 'ar'
                  ? 'جميع الأقسام والأدوات المالية واضحة ومنظمة'
                  : 'Toutes les rubriques et outils budgétaires'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              playTapSound();
              onClose();
            }}
            className="relative z-10 w-10 h-10 rounded-full bg-white/15 border border-white/25 text-white hover:bg-white/25 transition-colors flex items-center justify-center shrink-0 cursor-pointer"
            title={lang === 'ar' ? 'إغلاق' : 'Fermer'}
            aria-label={lang === 'ar' ? 'إغلاق' : 'Fermer'}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Search & Category Filters */}
        <div className="p-3.5 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] space-y-2.5 shrink-0">
          <div className="relative">
            <Search className="w-4 h-4 text-teal-700 dark:text-emerald-400 absolute start-3.5 top-2.5 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={lang === 'ar' ? 'ابحث عن أي خيار...' : 'Rechercher une option...'}
              className="w-full h-9 ps-10 pe-9 rounded-full border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-[#090E17] text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-600"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label={lang === 'ar' ? 'مسح البحث' : 'Effacer'}
                className="w-6 h-6 rounded-full bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-300 absolute end-2 top-1.5 text-[11px] flex items-center justify-center cursor-pointer"
              >
                ✕
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
            {categoryFilters.map((cat) => {
              const active = selectedCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    playTapSound();
                    setSelectedCategory(cat.id);
                  }}
                  className={`min-h-[34px] px-3.5 py-1.5 rounded-full text-[11px] font-bold shrink-0 whitespace-nowrap transition-all cursor-pointer ${
                    active
                      ? 'bg-teal-700 text-white shadow-2xs'
                      : 'bg-[#F5F7FA] dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:border-teal-500'
                  }`}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Results Count Bar */}
        <div className="px-4 py-2 bg-slate-100/80 dark:bg-[#0D131F] flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <span className="font-semibold font-mono tabular-nums">
            {lang === 'ar'
              ? `عرض ${filteredItems.length} خيار عملي`
              : `${filteredItems.length} option(s)`}
          </span>
          {isLockEnabled && onLockAppNow && (
            <button
              type="button"
              onClick={() => handleAction(onLockAppNow)}
              className="text-rose-600 dark:text-rose-400 font-bold hover:underline flex items-center gap-1 cursor-pointer"
            >
              <Lock className="w-3 h-3" />
              <span>{lang === 'ar' ? 'قفل التطبيق' : 'Verrouiller'}</span>
            </button>
          )}
        </div>

        {/* Scrollable Menu Options Wrapper (Pure flex-1 min-h-0 overflow-y-auto wrapping inner CSS Grid) */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-3 sm:p-4">
          {filteredItems.length === 0 ? (
            <div className="text-center py-12 text-slate-400 text-xs">
              {lang === 'ar' ? 'لم يتم العثور على أي خيار يطابق بحثك' : 'Aucun résultat trouvé'}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {filteredItems.map((item) => {
                const style = DUO_VARIANTS[item.variant];
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={item.action}
                    className={`tactile-touch w-full min-h-[78px] text-start p-3.5 rounded-2xl border transition-colors flex items-center gap-3 group cursor-pointer ${
                      item.isActive
                        ? 'bg-teal-50/80 dark:bg-teal-950/45 border-teal-600 shadow-xs'
                        : `bg-white dark:bg-[#111827] border-slate-200 dark:border-slate-800 ${style.cardHover}`
                    }`}
                  >
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border transition-transform group-hover:scale-105 ${style.circle}`}
                    >
                      {item.icon}
                    </div>

                    <div className="flex-1 min-w-0 space-y-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <h3
                          className={`text-xs sm:text-[13px] font-extrabold truncate ${
                            item.isActive
                              ? 'text-teal-700 dark:text-emerald-300'
                              : 'text-slate-900 dark:text-white'
                          }`}
                        >
                          {item.title}
                        </h3>
                        {item.badge && (
                          <span className="text-[10px] font-bold text-teal-700 dark:text-emerald-400 shrink-0 whitespace-nowrap">
                            {item.badge}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed line-clamp-2">
                        {item.description}
                      </p>
                    </div>

                    <span className="text-slate-400 dark:text-slate-500 group-hover:text-teal-700 dark:group-hover:text-emerald-400 transition-colors shrink-0">
                      {lang === 'ar' ? (
                        <ChevronLeft className="w-4 h-4" />
                      ) : (
                        <ChevronRight className="w-4 h-4" />
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Bottom Practical Controls */}
        <div className="p-3.5 sm:p-4 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] space-y-2.5 shrink-0">
          <PWAInstallButton
            lang={lang}
            variant="card"
            onOpenShareModal={onOpenShareApp ? () => handleAction(onOpenShareApp) : undefined}
          />

          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={toggleSoundEffects}
              className={`w-10 h-10 rounded-full border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                safeSoundEffects
                  ? 'bg-teal-700 text-white border-teal-700'
                  : 'bg-[#F5F7FA] dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
              }`}
              title={lang === 'ar' ? 'أصوات النقر' : 'Effets sonores'}
              aria-label={lang === 'ar' ? 'أصوات النقر' : 'Effets sonores'}
            >
              {safeSoundEffects ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() => {
                playTapSound();
                onToggleDarkMode();
              }}
              className={`relative w-10 h-10 rounded-full border transition-colors flex items-center justify-center shrink-0 cursor-pointer ${
                themePreference?.mode === 'auto'
                  ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300'
                  : 'bg-[#F5F7FA] dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-teal-700 dark:text-emerald-400 hover:bg-teal-700 hover:text-white'
              }`}
              title={
                themePreference
                  ? getThemeModeStatusLabel(themePreference, darkMode, lang)
                  : darkMode
                  ? lang === 'ar'
                    ? 'الوضع الفاتح'
                    : 'Mode clair'
                  : lang === 'ar'
                  ? 'الوضع الداكن'
                  : 'Mode sombre'
              }
              aria-label={
                themePreference
                  ? getThemeModeStatusLabel(themePreference, darkMode, lang)
                  : darkMode
                  ? 'Light mode'
                  : 'Dark mode'
              }
            >
              {themePreference?.mode === 'auto' ? (
                <>
                  <SunMoon className="w-4 h-4" />
                  <span className="absolute -bottom-0.5 -end-0.5 px-1 rounded bg-emerald-600 text-[8px] font-mono font-bold text-white leading-tight">
                    A
                  </span>
                </>
              ) : darkMode ? (
                <Sun className="w-4 h-4" />
              ) : (
                <Moon className="w-4 h-4" />
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                playTapSound();
                onToggleLanguage();
              }}
              className="min-h-[40px] px-3.5 py-2 rounded-2xl bg-[#F5F7FA] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-teal-500 transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <Languages className="w-3.5 h-3.5 text-teal-700 dark:text-emerald-400" />
              <span>{lang === 'ar' ? 'Français' : 'العربية'}</span>
            </button>

            {onSaveData && (
              <button
                type="button"
                onClick={() => {
                  playSuccessSound();
                  onSaveData();
                }}
                className="flex-1 min-h-[40px] py-2 px-4 bg-gradient-to-r from-[#0F766E] to-[#059669] hover:brightness-110 text-white rounded-2xl text-xs font-extrabold transition-all shadow-sm flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{lang === 'ar' ? 'حفظ البيانات' : 'Sauvegarder'}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
