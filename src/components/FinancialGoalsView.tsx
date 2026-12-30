import React, { useState, useEffect, useMemo } from 'react';
import {
  Target,
  Plus,
  CheckCircle2,
  Calendar,
  PiggyBank,
  ShieldCheck,
  Sparkles,
  ArrowUpRight,
  ArrowDownLeft,
  Trash2,
  History,
  X,
  Volume2,
  Zap,
  Clock,
  Pencil,
  Check,
  AlertTriangle,
  Search,
  SlidersHorizontal,
  ArrowLeftRight,
} from 'lucide-react';
import {
  FinancialGoal,
  GoalContribution,
  MonthBudget,
  PaymentAccountSource,
} from '../types/budget';
import {
  formatMAD,
  calculateTotalAllocated,
  calculateSavingsBufferRemaining,
  getEnvelopesDeficitCoverage,
  formatToDateStr,
  getSoldeBreakdown,
  PAYMENT_ACCOUNT_ORDER,
  PAYMENT_ACCOUNT_META,
  isFoodExpense,
  getBudgetTotalResources,
  getBudgetRemainingBalance,
} from '../utils/budgetUtils';
import { Language } from '../i18n/translations';
import { playTapSound, playSuccessSound, playDeleteSound, speakText } from '../services/audioService';

interface FinancialGoalsViewProps {
  goals: FinancialGoal[];
  onAddGoal: (goal: FinancialGoal) => void;
  onUpdateGoal: (goal: FinancialGoal) => void;
  onDeleteGoal: (goalId: string) => void;
  currentBudget?: MonthBudget;
  onFundGoalFromSurplus?: (
    goalId: string,
    amount: number,
    note: string,
    paymentSource?: PaymentAccountSource
  ) => void;
  onUpdateSavingsBufferAllocation?: (newAmount: number) => void;
  onAutoBalanceBuffer?: () => void;
  onOpenTransferSurplusModal?: () => void;
  lang: Language;
}

const GOAL_CATEGORIES: {
  id: NonNullable<FinancialGoal['category']>;
  ar: string;
  fr: string;
  badgeClass: string;
}[] = [
  {
    id: 'emergency',
    ar: '🛡️ طوارئ واحتياط',
    fr: '🛡️ Urgence & Réserve',
    badgeClass:
      'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800',
  },
  {
    id: 'purchase',
    ar: '🏠 تجهيزات الدار',
    fr: '🏠 Équipement Maison',
    badgeClass:
      'bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-800',
  },
  {
    id: 'holiday',
    ar: '🐑 مناسبات وعطل',
    fr: '🐑 Fêtes & Vacances',
    badgeClass:
      'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800',
  },
  {
    id: 'investment',
    ar: '📈 مشاريع واستثمار',
    fr: '📈 Projets & Invest.',
    badgeClass:
      'bg-purple-50 text-purple-800 border-purple-200 dark:bg-purple-950/40 dark:text-purple-300 dark:border-purple-800',
  },
  {
    id: 'other',
    ar: '🎯 أهداف أخرى',
    fr: '🎯 Autres objectifs',
    badgeClass:
      'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  },
];

export const FinancialGoalsView: React.FC<FinancialGoalsViewProps> = ({
  goals,
  onAddGoal,
  onUpdateGoal,
  onDeleteGoal,
  currentBudget,
  onFundGoalFromSurplus,
  onUpdateSavingsBufferAllocation,
  onAutoBalanceBuffer,
  onOpenTransferSurplusModal,
  lang,
}) => {
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<FinancialGoal | null>(null);
  const [pendingDeleteGoal, setPendingDeleteGoal] = useState<FinancialGoal | null>(null);
  const [historyGoalId, setHistoryGoalId] = useState<string | null>(null);

  const [activeDepositGoal, setActiveDepositGoal] = useState<FinancialGoal | null>(null);
  const [depositAmount, setDepositAmount] = useState('');
  const [depositType, setDepositType] = useState<'deposit' | 'withdraw'>('deposit');
  const [depositNote, setDepositNote] = useState('');
  const [deductDepositFromMonth, setDeductDepositFromMonth] = useState<boolean>(false);
  const [depositAccount, setDepositAccount] = useState<PaymentAccountSource>('especes');
  const [depositError, setDepositError] = useState<string | null>(null);

  // 1-Click Fund from Solde Modal State
  const [quickFundGoal, setQuickFundGoal] = useState<FinancialGoal | null>(null);
  const [quickFundAmount, setQuickFundAmount] = useState<string>('200');
  const [quickFundAccount, setQuickFundAccount] = useState<PaymentAccountSource>('especes');

  // Smart Auto-Distribute Modal State
  const [isAutoDistributeOpen, setIsAutoDistributeOpen] = useState(false);
  const [autoDistAmount, setAutoDistAmount] = useState<string>('300');
  const [autoDistMode, setAutoDistMode] = useState<'monthly' | 'even' | 'closest_first'>('monthly');
  const [autoDistAccount, setAutoDistAccount] = useState<PaymentAccountSource>('especes');
  const [autoDistDeductMonth, setAutoDistDeductMonth] = useState<boolean>(true);

  // Inline Savings Buffer Allocation Editor
  const [isEditingBufferAlloc, setIsEditingBufferAlloc] = useState(false);
  const [bufferAllocDraft, setBufferAllocDraft] = useState<string>('');

  // Filter & Sort State
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sortBy, setSortBy] = useState<'progress' | 'remaining' | 'target'>('progress');

  // Feedback Toast
  const [feedbackToast, setFeedbackToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setFeedbackToast(msg);
    window.setTimeout(() => {
      setFeedbackToast((prev) => (prev === msg ? null : prev));
    }, 3500);
  };

  useEffect(() => {
    if (
      !isAddModalOpen &&
      !activeDepositGoal &&
      !quickFundGoal &&
      !pendingDeleteGoal &&
      !isAutoDistributeOpen
    )
      return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsAddModalOpen(false);
        setEditingGoal(null);
        setActiveDepositGoal(null);
        setQuickFundGoal(null);
        setPendingDeleteGoal(null);
        setIsAutoDistributeOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isAddModalOpen, activeDepositGoal, quickFundGoal, pendingDeleteGoal, isAutoDistributeOpen]);

  // Create / Edit Goal Form State
  const [title, setTitle] = useState('');
  const [targetAmount, setTargetAmount] = useState('');
  const [currentAmount, setCurrentAmount] = useState('');
  const [monthlyContribution, setMonthlyContribution] = useState('');
  const [targetDate, setTargetDate] = useState('');
  const [category, setCategory] = useState<NonNullable<FinancialGoal['category']>>('emergency');
  const [notes, setNotes] = useState('');

  const totalTarget = goals.reduce((sum, g) => sum + g.targetAmount, 0);
  const totalSaved = goals.reduce((sum, g) => sum + g.currentAmount, 0);
  const overallRatio = totalTarget > 0 ? Math.round((totalSaved / totalTarget) * 100) : 0;

  // Real cash & Savings Buffer figures from current month
  const totalAllocated = currentBudget ? calculateTotalAllocated(currentBudget.items) : 0;
  const totalResources = currentBudget ? getBudgetTotalResources(currentBudget) : 0;
  const unallocatedSalary = currentBudget
    ? Math.max(0, Number((totalResources - totalAllocated).toFixed(2)))
    : 0;
  const soldeRestantExact = currentBudget ? getBudgetRemainingBalance(currentBudget) : 0;
  const soldeRestant = Math.max(0, soldeRestantExact);
  const bufferAvailable = currentBudget
    ? calculateSavingsBufferRemaining(currentBudget.items, currentBudget.expenses)
    : 0;
  const deficitReport = useMemo(
    () => (currentBudget ? getEnvelopesDeficitCoverage(currentBudget) : null),
    [currentBudget]
  );
  const soldeBreakdown = useMemo(
    () =>
      currentBudget
        ? getSoldeBreakdown(currentBudget, soldeRestantExact)
        : { especes: 0, cih: 0, attijari: 0 },
    [currentBudget, soldeRestantExact]
  );

  // Food surplus calculation
  const foodItem = currentBudget?.items.find(
    (i) =>
      i.isWeeklyFood ||
      i.name.includes('التغذية') ||
      i.name.toLowerCase().includes('alimentation')
  );
  const foodSpent = currentBudget
    ? currentBudget.expenses
        .filter((e) => isFoodExpense(e, foodItem, currentBudget.items))
        .reduce((s, e) => s + e.amount, 0)
    : 0;
  const foodRemaining = foodItem ? Math.max(0, Number((foodItem.allocatedAmount - foodSpent).toFixed(2))) : 0;

  // Presets for Moroccan House Goals (أهداف الدار)
  const houseGoalPresets = [
    {
      title: lang === 'ar' ? 'ثلاجة جديدة (Frigo)' : 'Réfrigérateur',
      amount: '4500',
      monthly: '400',
      cat: 'purchase' as const,
      note: 'تجهيزات المطبخ والدار',
    },
    {
      title: lang === 'ar' ? 'غسالة ملابس أوتوماتيك' : 'Lave-linge',
      amount: '3800',
      monthly: '350',
      cat: 'purchase' as const,
      note: 'غسالة اقتصادية موفرة للطاقة',
    },
    {
      title: lang === 'ar' ? 'صالون مغربي وفراش' : 'Salon Marocain',
      amount: '8500',
      monthly: '500',
      cat: 'purchase' as const,
      note: 'تجديد أثاث الصالون',
    },
    {
      title: lang === 'ar' ? 'إصلاحات وصباغة الدار' : 'Travaux & Peinture',
      amount: '5000',
      monthly: '400',
      cat: 'emergency' as const,
      note: 'صيانة دورية للبيت',
    },
    {
      title: lang === 'ar' ? 'كبش العيد الكبير 🐑' : 'Aïd Al Adha',
      amount: '3500',
      monthly: '350',
      cat: 'holiday' as const,
      note: 'شراء أضحية العيد دون اقتراض',
    },
    {
      title: lang === 'ar' ? 'عطلة الصيف مع العائلة 🏖️' : 'Vacances Été',
      amount: '6000',
      monthly: '500',
      cat: 'holiday' as const,
      note: 'رحلة وسياحة صيفية مريحة',
    },
  ];

  const handleOpenCreateModal = () => {
    playTapSound();
    setEditingGoal(null);
    setTitle('');
    setTargetAmount('');
    setCurrentAmount('');
    setMonthlyContribution('');
    setTargetDate('');
    setCategory('emergency');
    setNotes('');
    setIsAddModalOpen(true);
  };

  const handleOpenEditModal = (goal: FinancialGoal) => {
    playTapSound();
    setEditingGoal(goal);
    setTitle(goal.title);
    setTargetAmount(String(goal.targetAmount));
    setCurrentAmount(String(goal.currentAmount));
    setMonthlyContribution(String(goal.monthlyContribution || ''));
    setTargetDate(goal.targetDate || '');
    setCategory(goal.category || 'emergency');
    setNotes(goal.notes || '');
    setIsAddModalOpen(true);
  };

  const handleApplyPreset = (p: (typeof houseGoalPresets)[0]) => {
    setTitle(p.title);
    setTargetAmount(p.amount);
    setMonthlyContribution(p.monthly);
    setCategory(p.cat);
    setNotes(p.note);
  };

  const handleSaveGoalForm = (e: React.FormEvent) => {
    e.preventDefault();
    const target = parseFloat(targetAmount.trim().replace(/,/g, '.'));
    if (!title.trim() || !Number.isFinite(target) || target <= 0) return;

    const rawCurrent = parseFloat(currentAmount.trim().replace(/,/g, '.'));
    const rawMonthly = parseFloat(monthlyContribution.trim().replace(/,/g, '.'));
    const current = Number.isFinite(rawCurrent) && rawCurrent >= 0 ? rawCurrent : 0;
    const monthly = Number.isFinite(rawMonthly) && rawMonthly >= 0 ? rawMonthly : 0;

    playSuccessSound();

    if (editingGoal) {
      const updatedGoal: FinancialGoal = {
        ...editingGoal,
        title: title.trim(),
        targetAmount: target,
        currentAmount: current,
        monthlyContribution: monthly,
        targetDate: targetDate || undefined,
        category,
        notes: notes.trim() || undefined,
        isCompleted: current >= target,
      };
      onUpdateGoal(updatedGoal);
      showToast(
        lang === 'ar'
          ? `تم تحديث الهدف «${updatedGoal.title}» بنجاح!`
          : `Objectif « ${updatedGoal.title} » mis à jour !`
      );
    } else {
      const newGoal: FinancialGoal = {
        id: `goal-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        title: title.trim(),
        targetAmount: target,
        currentAmount: current,
        monthlyContribution: monthly,
        targetDate: targetDate || undefined,
        category,
        notes: notes.trim() || undefined,
        isCompleted: current >= target,
        createdAt: Date.now(),
        contributions:
          current > 0
            ? [
                {
                  id: `contrib-${Date.now()}`,
                  date: formatToDateStr(new Date()),
                  amount: current,
                  type: 'deposit',
                  note: lang === 'ar' ? 'الرصيد الافتتاحي' : 'Solde initial',
                },
              ]
            : [],
      };
      onAddGoal(newGoal);
      showToast(
        lang === 'ar'
          ? `تم إنشاء الصندوق «${newGoal.title}» بنجاح!`
          : `Fonds « ${newGoal.title} » créé !`
      );
    }

    setIsAddModalOpen(false);
    setEditingGoal(null);
  };

  const handleApplyDeposit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeDepositGoal) return;
    const num = parseFloat(depositAmount.trim().replace(/,/g, '.'));
    if (!Number.isFinite(num) || num <= 0) return;

    const isDep = depositType === 'deposit';

    if (!isDep && num > activeDepositGoal.currentAmount) {
      setDepositError(
        lang === 'ar'
          ? `المبلغ المطلوب سحبه (${formatMAD(num, lang)}) يتجاوز الرصيد المتوفر في الصندوق (${formatMAD(
              activeDepositGoal.currentAmount,
              lang
            )}).`
          : `Le montant demandé dépasse l'épargne disponible (${formatMAD(
              activeDepositGoal.currentAmount,
              lang
            )}).`
      );
      return;
    }

    if (isDep && deductDepositFromMonth && onFundGoalFromSurplus) {
      playSuccessSound();
      onFundGoalFromSurplus(
        activeDepositGoal.id,
        num,
        depositNote.trim() || (lang === 'ar' ? 'إيداع توفير من ميزانية الشهر' : 'Versement depuis le budget'),
        depositAccount
      );
      setActiveDepositGoal(null);
      setDepositAmount('');
      setDepositNote('');
      setDepositError(null);
      showToast(
        lang === 'ar'
          ? `تم إيداع ${formatMAD(num, lang)} في «${activeDepositGoal.title}» واقتطاعه من حساب ${
              PAYMENT_ACCOUNT_META[depositAccount].shortAr
            }!`
          : `${formatMAD(num, lang)} versés dans « ${activeDepositGoal.title} » !`
      );
      return;
    }

    const actualDelta = isDep ? num : Math.min(activeDepositGoal.currentAmount, num);
    const newCurrent = isDep
      ? Number((activeDepositGoal.currentAmount + actualDelta).toFixed(2))
      : Number(Math.max(0, activeDepositGoal.currentAmount - actualDelta).toFixed(2));

    const newContribution: GoalContribution = {
      id: `contrib-${Date.now()}`,
      date: formatToDateStr(new Date()),
      amount: actualDelta,
      type: depositType,
      note:
        depositNote.trim() ||
        (isDep
          ? lang === 'ar'
            ? 'إيداع توفير'
            : 'Versement'
          : lang === 'ar'
          ? 'سحب من الصندوق'
          : 'Retrait'),
    };

    const updated: FinancialGoal = {
      ...activeDepositGoal,
      currentAmount: newCurrent,
      isCompleted: newCurrent >= activeDepositGoal.targetAmount,
      contributions: [newContribution, ...(activeDepositGoal.contributions || [])],
    };

    playSuccessSound();
    onUpdateGoal(updated);
    setActiveDepositGoal(null);
    setDepositAmount('');
    setDepositNote('');
    setDepositError(null);
    showToast(
      lang === 'ar'
        ? isDep
          ? `تم إيداع ${formatMAD(actualDelta, lang)} في «${activeDepositGoal.title}»!`
          : `تم سحب ${formatMAD(actualDelta, lang)} من «${activeDepositGoal.title}»!`
        : 'Opération enregistrée !'
    );
  };

  const handleDeleteContribution = (goal: FinancialGoal, contribId: string) => {
    const targetContrib = (goal.contributions || []).find((c) => c.id === contribId);
    if (!targetContrib) return;
    playDeleteSound();
    const reversedAmount =
      targetContrib.type === 'deposit'
        ? Math.max(0, Number((goal.currentAmount - targetContrib.amount).toFixed(2)))
        : Number((goal.currentAmount + targetContrib.amount).toFixed(2));

    const updated: FinancialGoal = {
      ...goal,
      currentAmount: reversedAmount,
      isCompleted: reversedAmount >= goal.targetAmount,
      contributions: (goal.contributions || []).filter((c) => c.id !== contribId),
    };
    onUpdateGoal(updated);
    showToast(
      lang === 'ar'
        ? `تم التراجع عن العملية (${formatMAD(targetContrib.amount, lang)}) وتحديث رصيد الصندوق`
        : 'Opération annulée et solde mis à jour'
    );
  };

  const handleQuickFundSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickFundGoal) return;
    const amt = parseFloat(quickFundAmount.trim().replace(/,/g, '.'));
    if (!Number.isFinite(amt) || amt <= 0) return;

    if (onFundGoalFromSurplus) {
      onFundGoalFromSurplus(
        quickFundGoal.id,
        amt,
        lang === 'ar' ? 'تمويل مباشر من رصيد الشهر' : 'Versement direct solde',
        quickFundAccount
      );
    } else {
      const updated: FinancialGoal = {
        ...quickFundGoal,
        currentAmount: quickFundGoal.currentAmount + amt,
        isCompleted: quickFundGoal.currentAmount + amt >= quickFundGoal.targetAmount,
        contributions: [
          {
            id: `contrib-${Date.now()}`,
            date: formatToDateStr(new Date()),
            amount: amt,
            type: 'deposit',
            note: lang === 'ar' ? 'تمويل مباشر من رصيد الشهر' : 'Versement direct solde',
          },
          ...(quickFundGoal.contributions || []),
        ],
      };
      onUpdateGoal(updated);
    }

    playSuccessSound();
    showToast(
      lang === 'ar'
        ? `تم تمويل «${quickFundGoal.title}» بمبلغ ${formatMAD(amt, lang)} بنجاح! ⚡`
        : `« ${quickFundGoal.title} » financé de ${formatMAD(amt, lang)} ! ⚡`
    );
    setQuickFundGoal(null);
  };

  // Compute Smart Auto-Distribution Preview across incomplete goals
  const activeIncompleteGoals = useMemo(
    () => goals.filter((g) => g.currentAmount < g.targetAmount),
    [goals]
  );

  const autoDistributionPreview = useMemo(() => {
    const totalToDist = parseFloat(autoDistAmount.trim().replace(/,/g, '.'));
    if (!Number.isFinite(totalToDist) || totalToDist <= 0 || activeIncompleteGoals.length === 0) {
      return [];
    }

    const allocations: { goal: FinancialGoal; amount: number }[] = [];

    if (autoDistMode === 'even') {
      const share = Number((totalToDist / activeIncompleteGoals.length).toFixed(2));
      let rem = totalToDist;
      activeIncompleteGoals.forEach((g, idx) => {
        const needed = Math.max(0, g.targetAmount - g.currentAmount);
        const raw = idx === activeIncompleteGoals.length - 1 ? rem : share;
        const amt = Number(Math.min(needed, Math.max(0, raw)).toFixed(2));
        rem = Number((rem - amt).toFixed(2));
        if (amt > 0) allocations.push({ goal: g, amount: amt });
      });
    } else if (autoDistMode === 'closest_first') {
      const sorted = [...activeIncompleteGoals].sort(
        (a, b) => a.targetAmount - a.currentAmount - (b.targetAmount - b.currentAmount)
      );
      let rem = totalToDist;
      sorted.forEach((g) => {
        if (rem <= 0) return;
        const needed = Math.max(0, g.targetAmount - g.currentAmount);
        const amt = Number(Math.min(needed, rem).toFixed(2));
        rem = Number((rem - amt).toFixed(2));
        if (amt > 0) allocations.push({ goal: g, amount: amt });
      });
    } else {
      // Proportional to monthlyContribution
      const totalWeight = activeIncompleteGoals.reduce(
        (s, g) => s + (g.monthlyContribution && g.monthlyContribution > 0 ? g.monthlyContribution : 300),
        0
      );
      let rem = totalToDist;
      activeIncompleteGoals.forEach((g, idx) => {
        const weight = g.monthlyContribution && g.monthlyContribution > 0 ? g.monthlyContribution : 300;
        const needed = Math.max(0, g.targetAmount - g.currentAmount);
        const raw =
          idx === activeIncompleteGoals.length - 1
            ? rem
            : Number(((weight / totalWeight) * totalToDist).toFixed(2));
        const amt = Number(Math.min(needed, Math.max(0, raw)).toFixed(2));
        rem = Number((rem - amt).toFixed(2));
        if (amt > 0) allocations.push({ goal: g, amount: amt });
      });
    }

    return allocations;
  }, [autoDistAmount, autoDistMode, activeIncompleteGoals]);

  const handleConfirmAutoDistribute = (e: React.FormEvent) => {
    e.preventDefault();
    if (autoDistributionPreview.length === 0) return;
    playSuccessSound();

    autoDistributionPreview.forEach(({ goal, amount }) => {
      if (autoDistDeductMonth && onFundGoalFromSurplus) {
        onFundGoalFromSurplus(
          goal.id,
          amount,
          lang === 'ar' ? 'توزيع ذكي لصندوق التوفير' : 'Distribution intelligente',
          autoDistAccount
        );
      } else {
        const nextCurrent = Number((goal.currentAmount + amount).toFixed(2));
        onUpdateGoal({
          ...goal,
          currentAmount: nextCurrent,
          isCompleted: nextCurrent >= goal.targetAmount,
          contributions: [
            {
              id: `contrib-${Date.now()}-${goal.id}`,
              date: formatToDateStr(new Date()),
              amount,
              type: 'deposit',
              note: lang === 'ar' ? 'توزيع ذكي للتوفير' : 'Distribution auto',
            },
            ...(goal.contributions || []),
          ],
        });
      }
    });

    const totalDistributed = autoDistributionPreview.reduce((s, item) => s + item.amount, 0);
    setIsAutoDistributeOpen(false);
    showToast(
      lang === 'ar'
        ? `تم توزيع ${formatMAD(totalDistributed, lang)} بنجاح على ${autoDistributionPreview.length} أهداف مالية! 🎯`
        : `${formatMAD(totalDistributed, lang)} répartis sur ${autoDistributionPreview.length} objectifs ! 🎯`
    );
  };

  const handleSaveBufferAllocation = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onUpdateSavingsBufferAllocation) return;
    const parsed = parseFloat(bufferAllocDraft.trim().replace(/,/g, '.'));
    if (!Number.isFinite(parsed) || parsed < 0) return;
    playSuccessSound();
    onUpdateSavingsBufferAllocation(parsed);
    setIsEditingBufferAlloc(false);
    showToast(
      lang === 'ar'
        ? `تم تحديث مخصص صندوق التوفير والاحتياط الشهري إلى ${formatMAD(parsed, lang)}!`
        : `Réserve mensuelle d'épargne mise à jour à ${formatMAD(parsed, lang)} !`
    );
  };

  const handleReadGoalsReport = () => {
    playTapSound();
    const count = goals.length;
    const textAr = `أخي فهد، لديك ${count} أهداف مالية بإجمالي مستهدف ${totalTarget} درهم. الموفر حالياً هو ${totalSaved} درهم، أي بنسبة إنجاز ${overallRatio} بالمئة. ورصيدك المتبقي للشهر الحالي هو ${soldeRestant} درهم مع شياطة احتياط صافية قدرها ${bufferAvailable} درهم.`;
    const textFr = `Frère Fahd, vous avez ${count} objectifs financiers pour un total de ${totalTarget} MAD. Déjà épargné : ${totalSaved} MAD (${overallRatio}%). Votre solde restant actuel est de ${soldeRestant} MAD avec une réserve de ${bufferAvailable} MAD.`;
    speakText(lang === 'ar' ? textAr : textFr, lang);
  };

  // Filtered and sorted goals
  const filteredGoals = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return goals
      .filter((g) => {
        if (categoryFilter === 'completed') return g.currentAmount >= g.targetAmount;
        if (categoryFilter !== 'all' && (g.category || 'emergency') !== categoryFilter) {
          return false;
        }
        if (!q) return true;
        return (
          g.title.toLowerCase().includes(q) ||
          (g.notes || '').toLowerCase().includes(q) ||
          String(g.targetAmount).includes(q)
        );
      })
      .sort((a, b) => {
        if (sortBy === 'remaining') {
          return (
            Math.max(0, a.targetAmount - a.currentAmount) -
            Math.max(0, b.targetAmount - b.currentAmount)
          );
        }
        if (sortBy === 'target') {
          return b.targetAmount - a.targetAmount;
        }
        const ratioA = a.targetAmount > 0 ? a.currentAmount / a.targetAmount : 0;
        const ratioB = b.targetAmount > 0 ? b.currentAmount / b.targetAmount : 0;
        return ratioB - ratioA;
      });
  }, [goals, categoryFilter, searchQuery, sortBy]);

  const getCategoryMeta = (cat?: FinancialGoal['category']) =>
    GOAL_CATEGORIES.find((c) => c.id === (cat || 'emergency')) || GOAL_CATEGORIES[0];

  return (
    <div className="space-y-6">
      {/* Feedback Toast */}
      {feedbackToast && (
        <div className="p-4 bg-emerald-600 text-white font-bold text-xs rounded-2xl shadow-lg flex items-center justify-between animate-in fade-in slide-in-from-top-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-emerald-200 shrink-0" />
            <span>{feedbackToast}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackToast(null)}
            className="text-white/80 hover:text-white p-1 cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* ===================================================================== */}
      {/* 1. DEDICATED MONTHLY SAVINGS VAULT & RESERVE HUB (صندوق التوفير الشهري) */}
      {/* ===================================================================== */}
      {currentBudget && deficitReport && (
        <div className="bg-gradient-to-r from-purple-950 via-indigo-950 to-slate-900 text-white rounded-3xl p-5 sm:p-6 shadow-xl border border-purple-700/40 relative overflow-hidden">
          <div className="absolute -top-10 -left-10 w-56 h-56 bg-purple-500/10 rounded-full blur-3xl pointer-events-none" />

          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 relative z-10">
            <div className="flex items-start sm:items-center gap-3.5">
              <div className="w-13 h-13 rounded-2xl bg-white/15 border border-white/20 text-amber-300 flex items-center justify-center shrink-0 shadow-inner">
                <PiggyBank className="w-7 h-7" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-lg sm:text-xl font-black tracking-tight text-white">
                    {lang === 'ar'
                      ? 'صندوق التوفير والاحتياط الشهري (Coffre d’Épargne)'
                      : 'Coffre d’Épargne & Réserve Mensuelle'}
                  </h2>
                  <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-400/20 text-emerald-300 border border-emerald-300/30">
                    {lang === 'ar' ? 'درع الحماية والادخار 🛡️' : 'Bouclier Épargne 🛡️'}
                  </span>
                  <button
                    type="button"
                    onClick={handleReadGoalsReport}
                    title={lang === 'ar' ? 'استماع لتقرير التوفير والأهداف' : 'Écouter'}
                    className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-amber-300 transition-colors cursor-pointer"
                  >
                    <Volume2 className="w-4 h-4" />
                  </button>
                </div>
                <p className="text-xs text-purple-200 mt-1 max-w-2xl">
                  {lang === 'ar'
                    ? 'يدير شياطة الاحتياط الشهرية، يمتص أي عجز طارئ في الأظرفة تلقائياً، ويمول أهداف الدار والمستقبل بضغطة زر.'
                    : 'Gère votre réserve mensuelle, absorbe les dépassements d’enveloppes et finance vos objectifs.'}
                </p>
              </div>
            </div>

            {/* Quick Vault Action Buttons */}
            <div className="flex flex-wrap items-center gap-2">
              {activeIncompleteGoals.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    playTapSound();
                    const suggested =
                      bufferAvailable > 0
                        ? Math.round(bufferAvailable)
                        : soldeRestant > 0
                        ? Math.min(300, Math.round(soldeRestant))
                        : 300;
                    setAutoDistAmount(String(suggested));
                    setIsAutoDistributeOpen(true);
                  }}
                  className="px-3.5 py-2.5 rounded-2xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-black text-xs shadow-md flex items-center gap-1.5 active:scale-95 transition-all cursor-pointer"
                >
                  <Zap className="w-4 h-4" />
                  <span>{lang === 'ar' ? 'توزيع ذكي للتوفير على الأهداف ⚡' : 'Distribution auto ⚡'}</span>
                </button>
              )}

              {onOpenTransferSurplusModal && (
                <button
                  type="button"
                  onClick={() => {
                    playTapSound();
                    onOpenTransferSurplusModal();
                  }}
                  className="px-3.5 py-2.5 rounded-2xl bg-white/15 hover:bg-white/25 border border-white/20 text-white font-bold text-xs flex items-center gap-1.5 transition-all cursor-pointer"
                >
                  <ArrowLeftRight className="w-3.5 h-3.5 text-purple-200" />
                  <span>{lang === 'ar' ? 'تحويل الفائض والشياطة' : 'Transférer surplus'}</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleOpenCreateModal}
                className="px-3.5 py-2.5 rounded-2xl bg-purple-600 hover:bg-purple-500 border border-purple-400/40 text-white font-extrabold text-xs shadow-md flex items-center gap-1.5 active:scale-95 transition-all cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>{lang === 'ar' ? 'هدف جديد 🎯' : 'Nouvel objectif'}</span>
              </button>
            </div>
          </div>

          {/* 4 Live Metrics Cards inside the Monthly Savings Vault */}
          <div className="mt-5 grid grid-cols-2 lg:grid-cols-4 gap-3 relative z-10">
            {/* Metric 1: Allocated Savings Buffer */}
            <div className="p-3.5 rounded-2xl bg-white/10 backdrop-blur-md border border-white/15 flex items-center justify-between gap-2">
              <div>
                <span className="text-[10px] text-purple-200 font-bold uppercase block">
                  {lang === 'ar' ? 'مخصص ظرف التوفير الشهري' : 'Alloué Réserve Épargne'}
                </span>
                <span className="text-base sm:text-lg font-black font-mono text-white">
                  {formatMAD(deficitReport.savingsAllocated, lang)}
                </span>
                <span className="block text-[10px] text-purple-300 mt-0.5 truncate">
                  {deficitReport.savingsItem?.name ||
                    (lang === 'ar' ? 'شياطة الاحتياط / ادخار' : 'Réserve d’épargne')}
                </span>
              </div>
              {onUpdateSavingsBufferAllocation && (
                <button
                  type="button"
                  onClick={() => {
                    playTapSound();
                    setBufferAllocDraft(String(deficitReport.savingsAllocated));
                    setIsEditingBufferAlloc((v) => !v);
                  }}
                  title={lang === 'ar' ? 'تعديل مخصص ظرف التوفير' : 'Modifier la réserve'}
                  className="p-2 rounded-xl bg-white/15 hover:bg-white/25 text-purple-200 hover:text-white transition-colors cursor-pointer shrink-0"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Metric 2: Net Remaining in Savings Buffer */}
            <div className="p-3.5 rounded-2xl bg-white/10 backdrop-blur-md border border-white/15">
              <span className="text-[10px] text-emerald-200 font-bold uppercase block">
                {lang === 'ar' ? 'الصافي المتاح في صندوق التوفير' : 'Épargne nette disponible'}
              </span>
              <span
                className={`text-base sm:text-lg font-black font-mono ${
                  deficitReport.effectiveSavingsRemaining >= 0 ? 'text-emerald-300' : 'text-rose-300'
                }`}
              >
                {formatMAD(deficitReport.effectiveSavingsRemaining, lang)}
              </span>
              <span className="block text-[10px] text-purple-200 mt-0.5">
                {deficitReport.totalDeficitCoveredFromSavings > 0
                  ? lang === 'ar'
                    ? `تغطية عجز أظرفة: -${formatMAD(deficitReport.totalDeficitCoveredFromSavings, lang)}`
                    : `Déficits couverts : -${formatMAD(deficitReport.totalDeficitCoveredFromSavings, lang)}`
                  : lang === 'ar'
                  ? 'لا يوجد عجز في الأظرفة ✅'
                  : 'Aucun dépassement ✅'}
              </span>
            </div>

            {/* Metric 3: General Solde Restant in Pocket/Bank */}
            <div className="p-3.5 rounded-2xl bg-white/10 backdrop-blur-md border border-white/15">
              <span className="text-[10px] text-amber-200 font-bold uppercase block">
                {lang === 'ar' ? 'الرصيد العام المتبقي للشهر' : 'Solde général restant'}
              </span>
              <span className="text-base sm:text-lg font-black font-mono text-amber-300">
                {formatMAD(soldeRestant, lang)}
              </span>
              <span className="block text-[10px] text-purple-200 mt-0.5 truncate">
                {lang === 'ar'
                  ? `وفر التغذية: ${formatMAD(foodRemaining, lang)}`
                  : `Surplus alim. : ${formatMAD(foodRemaining, lang)}`}
              </span>
            </div>

            {/* Metric 4: Total Saved Across Goals */}
            <div className="p-3.5 rounded-2xl bg-white/10 backdrop-blur-md border border-white/15">
              <span className="text-[10px] text-sky-200 font-bold uppercase block">
                {lang === 'ar' ? 'مجموع المدخرات في الأهداف' : 'Total cumulé objectifs'}
              </span>
              <span className="text-base sm:text-lg font-black font-mono text-sky-300">
                {formatMAD(totalSaved, lang)}{' '}
                <span className="text-xs font-bold text-white/80">({overallRatio}%)</span>
              </span>
              <span className="block text-[10px] text-purple-200 mt-0.5">
                {lang === 'ar'
                  ? `المستهدف الكلي: ${formatMAD(totalTarget, lang)}`
                  : `Cible totale : ${formatMAD(totalTarget, lang)}`}
              </span>
            </div>
          </div>

          {/* Inline Editor for Monthly Savings Buffer Allocation */}
          {isEditingBufferAlloc && onUpdateSavingsBufferAllocation && (
            <form
              onSubmit={handleSaveBufferAllocation}
              className="mt-4 p-4 rounded-2xl bg-slate-900/90 border border-purple-400/40 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 relative z-10 animate-in fade-in duration-150"
            >
              <div className="flex flex-wrap items-center gap-2.5">
                <label className="text-xs font-extrabold text-purple-200">
                  {lang === 'ar'
                    ? 'تحديد المبلغ المخصص لظرف التوفير والاحتياط هذا الشهر (MAD):'
                    : 'Définir le montant alloué à l’enveloppe d’épargne ce mois (MAD) :'}
                </label>
                <input
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="any"
                  value={bufferAllocDraft}
                  onChange={(e) => setBufferAllocDraft(e.target.value)}
                  className="w-40 min-h-[38px] px-3 py-1.5 rounded-xl bg-white text-slate-900 font-mono font-black text-sm outline-none focus:ring-2 focus:ring-purple-400"
                  required
                />
                {[300, 500, 1000, 1500].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setBufferAllocDraft(String(preset))}
                    className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-mono font-bold text-purple-200 cursor-pointer"
                  >
                    {preset} د.م
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsEditingBufferAlloc(false)}
                  className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold cursor-pointer"
                >
                  {lang === 'ar' ? 'إلغاء' : 'Annuler'}
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black inline-flex items-center gap-1 cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{lang === 'ar' ? 'حفظ المخصص' : 'Enregistrer'}</span>
                </button>
              </div>
            </form>
          )}

          {/* Unallocated Salary Banner or Deficit Shield Info */}
          {(unallocatedSalary > 0 || deficitReport.totalDeficitCoveredFromSavings > 0) && (
            <div className="mt-4 pt-3.5 border-t border-white/15 flex flex-wrap items-center justify-between gap-2 text-xs relative z-10">
              {unallocatedSalary > 0 ? (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-emerald-200 font-semibold">
                    💡{' '}
                    {lang === 'ar'
                      ? `لديك فائض غير موزع من الأجرة قدره ${formatMAD(unallocatedSalary, lang)}.`
                      : `Vous avez ${formatMAD(unallocatedSalary, lang)} non alloués sur votre salaire.`}
                  </span>
                  {onAutoBalanceBuffer && (
                    <button
                      type="button"
                      onClick={() => {
                        playSuccessSound();
                        onAutoBalanceBuffer();
                        showToast(
                          lang === 'ar'
                            ? `تم ضم ${formatMAD(unallocatedSalary, lang)} إلى ظرف التوفير والاحتياط بنجاح!`
                            : `${formatMAD(unallocatedSalary, lang)} ajoutés à la réserve d'épargne !`
                        );
                      }}
                      className="px-3 py-1 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-[11px] inline-flex items-center gap-1 transition-colors cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>
                        {lang === 'ar'
                          ? 'ضم الفائض لصندوق التوفير تلقائياً'
                          : 'Ajouter à la réserve'}
                      </span>
                    </button>
                  )}
                </div>
              ) : (
                <span />
              )}

              {deficitReport.totalDeficitCoveredFromSavings > 0 && (
                <div className="text-[11px] text-amber-200 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-amber-300 shrink-0" />
                  <span>
                    {lang === 'ar'
                      ? `قام صندوق التوفير بتغطية عجز قدره ${formatMAD(
                          deficitReport.totalDeficitCoveredFromSavings,
                          lang
                        )} لحماية توازن ميزانيتك.`
                      : `La réserve a absorbé ${formatMAD(
                          deficitReport.totalDeficitCoveredFromSavings,
                          lang
                        )} de dépassements.`}
                  </span>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* 2. FILTER, SEARCH & SORT TOOLBAR FOR GOALS                            */}
      {/* ===================================================================== */}
      <div className="bg-white dark:bg-neutral-900 rounded-3xl border border-neutral-200 dark:border-neutral-800 p-4 shadow-2xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        {/* Category Filter Chips */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setCategoryFilter('all')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
              categoryFilter === 'all'
                ? 'bg-purple-600 text-white shadow-2xs'
                : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-200'
            }`}
          >
            {lang === 'ar' ? `الكل (${goals.length})` : `Tous (${goals.length})`}
          </button>

          {GOAL_CATEGORIES.map((cat) => {
            const count = goals.filter((g) => (g.category || 'emergency') === cat.id).length;
            if (count === 0 && categoryFilter !== cat.id) return null;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategoryFilter(cat.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                  categoryFilter === cat.id
                    ? 'bg-purple-600 text-white shadow-2xs'
                    : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-200'
                }`}
              >
                {lang === 'ar' ? cat.ar : cat.fr} ({count})
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setCategoryFilter('completed')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
              categoryFilter === 'completed'
                ? 'bg-emerald-600 text-white shadow-2xs'
                : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-200'
            }`}
          >
            {lang === 'ar'
              ? `✅ المكتملة (${goals.filter((g) => g.currentAmount >= g.targetAmount).length})`
              : `✅ Atteints (${goals.filter((g) => g.currentAmount >= g.targetAmount).length})`}
          </button>
        </div>

        {/* Search & Sort */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 sm:w-52 min-w-[160px]">
            <Search className="w-3.5 h-3.5 text-neutral-400 absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={lang === 'ar' ? 'بحث في الصناديق والأهداف...' : 'Rechercher un objectif...'}
              className="w-full min-h-[36px] ps-8 pe-7 py-1.5 text-xs bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl text-neutral-900 dark:text-white outline-none focus:ring-2 focus:ring-purple-500"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute top-1/2 -translate-y-1/2 end-2 p-1 text-neutral-400 hover:text-neutral-700 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <SlidersHorizontal className="w-3.5 h-3.5 text-neutral-400" />
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'progress' | 'remaining' | 'target')}
              className="min-h-[36px] px-2.5 py-1.5 text-xs font-bold bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl text-neutral-800 dark:text-neutral-200"
            >
              <option value="progress">
                {lang === 'ar' ? 'الترتيب: نسبة الإنجاز' : 'Tri : Progression'}
              </option>
              <option value="remaining">
                {lang === 'ar' ? 'الترتيب: الأقرب للتحقيق' : 'Tri : Reste le plus faible'}
              </option>
              <option value="target">
                {lang === 'ar' ? 'الترتيب: المبلغ الأكبر' : 'Tri : Montant cible'}
              </option>
            </select>
          </div>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* 3. GOALS GRID                                                         */}
      {/* ===================================================================== */}
      {filteredGoals.length === 0 ? (
        <div className="bg-white dark:bg-neutral-900 rounded-3xl border border-neutral-200 dark:border-neutral-800 p-8 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-purple-50 dark:bg-purple-950/40 text-purple-600 dark:text-purple-400 flex items-center justify-center mx-auto">
            <Target className="w-6 h-6" />
          </div>
          <p className="text-sm font-bold text-neutral-800 dark:text-neutral-200">
            {goals.length === 0
              ? lang === 'ar'
                ? 'لا توجد أهداف مالية مسجلة بعد'
                : 'Aucun objectif financier enregistré'
              : lang === 'ar'
              ? 'لا توجد أهداف مطابقة للبحث أو التصنيف المختار'
              : 'Aucun objectif ne correspond au filtre'}
          </p>
          <div className="flex items-center justify-center gap-2">
            {(categoryFilter !== 'all' || searchQuery) && (
              <button
                type="button"
                onClick={() => {
                  setCategoryFilter('all');
                  setSearchQuery('');
                }}
                className="px-4 py-2 rounded-xl bg-neutral-100 dark:bg-neutral-800 text-xs font-bold text-neutral-700 dark:text-neutral-300 cursor-pointer"
              >
                {lang === 'ar' ? 'إعادة ضبط الفلتر' : 'Réinitialiser le filtre'}
              </button>
            )}
            <button
              type="button"
              onClick={handleOpenCreateModal}
              className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{lang === 'ar' ? 'إنشاء هدف جديد 🎯' : 'Créer un objectif'}</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredGoals.map((goal) => {
            const ratio = Math.min(
              100,
              Math.round((goal.currentAmount / (goal.targetAmount || 1)) * 100)
            );
            const isDone = goal.currentAmount >= goal.targetAmount;
            const remainingGoal = Math.max(0, Number((goal.targetAmount - goal.currentAmount).toFixed(2)));
            const catMeta = getCategoryMeta(goal.category);
            const isHistoryOpen = historyGoalId === goal.id;
            const contributions = goal.contributions || [];

            // Estimate completion months
            const monthly = goal.monthlyContribution || 300;
            const monthsLeft = monthly > 0 ? Math.ceil(remainingGoal / monthly) : 0;

            return (
              <div
                key={goal.id}
                className={`rounded-3xl border p-5 shadow-sm transition-all flex flex-col justify-between relative overflow-hidden group hover:shadow-md ${
                  isDone
                    ? 'border-emerald-300 dark:border-emerald-800 bg-gradient-to-b from-emerald-50/30 to-white dark:from-emerald-950/20 dark:to-neutral-900'
                    : 'bg-white dark:bg-neutral-900 border-neutral-200 dark:border-neutral-800 hover:border-purple-300 dark:hover:border-purple-800'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className={`w-10 h-10 rounded-2xl flex items-center justify-center font-bold text-sm shadow-xs shrink-0 ${
                          isDone
                            ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                            : 'bg-purple-100 text-purple-700 dark:bg-purple-950 dark:text-purple-300'
                        }`}
                      >
                        {isDone ? (
                          <CheckCircle2 className="w-5 h-5" />
                        ) : (
                          <PiggyBank className="w-5 h-5" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <h3 className="font-extrabold text-sm sm:text-base text-neutral-900 dark:text-white truncate">
                          {goal.title}
                        </h3>
                        <div className="flex flex-wrap items-center gap-1.5 mt-1">
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-lg border ${catMeta.badgeClass}`}
                          >
                            {lang === 'ar' ? catMeta.ar : catMeta.fr}
                          </span>
                          {goal.targetDate && (
                            <span className="text-[10px] text-neutral-400 flex items-center gap-1 font-mono">
                              <Calendar className="w-3 h-3" />
                              <span>{goal.targetDate}</span>
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Edit & Delete Buttons */}
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        aria-label={lang === 'ar' ? 'تعديل الهدف' : 'Modifier l’objectif'}
                        title={lang === 'ar' ? 'تعديل الهدف' : 'Modifier l’objectif'}
                        onClick={() => handleOpenEditModal(goal)}
                        className="p-1.5 rounded-xl text-neutral-400 hover:text-purple-600 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label={lang === 'ar' ? 'حذف الهدف' : 'Supprimer l’objectif'}
                        title={lang === 'ar' ? 'حذف الهدف' : 'Supprimer l’objectif'}
                        onClick={() => {
                          playTapSound();
                          setPendingDeleteGoal(goal);
                        }}
                        className="p-1.5 rounded-xl text-neutral-400 hover:text-red-600 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Progress numbers */}
                  <div className="mt-4 p-3.5 bg-neutral-50 dark:bg-neutral-800/40 rounded-2xl space-y-1.5 border border-neutral-100 dark:border-neutral-800">
                    <div className="flex justify-between text-xs text-neutral-500">
                      <span>{lang === 'ar' ? 'المبلغ المستهدف:' : 'Cible :'}</span>
                      <span className="font-bold font-mono text-neutral-900 dark:text-white">
                        {formatMAD(goal.targetAmount, lang)}
                      </span>
                    </div>

                    <div className="flex justify-between text-xs text-neutral-500">
                      <span>{lang === 'ar' ? 'الموفر حتى الآن:' : 'Épargné :'}</span>
                      <span className="font-bold font-mono text-emerald-600 dark:text-emerald-400">
                        {formatMAD(goal.currentAmount, lang)}
                      </span>
                    </div>

                    <div className="h-px bg-neutral-200 dark:bg-neutral-700 my-1" />

                    <div className="flex justify-between text-xs font-semibold">
                      <span>{lang === 'ar' ? 'المتبقي:' : 'Reste :'}</span>
                      <span className="font-mono font-bold text-purple-600 dark:text-purple-400">
                        {formatMAD(remainingGoal, lang)}
                      </span>
                    </div>

                    {!isDone && (
                      <div className="pt-1 flex items-center justify-between text-[11px] text-neutral-400">
                        <span className="flex items-center gap-1">
                          <Clock className="w-3 h-3 text-purple-500" />
                          <span>
                            {lang === 'ar'
                              ? `المدة المقدرة: ~${monthsLeft} أشهر`
                              : `~${monthsLeft} mois restants`}
                          </span>
                        </span>
                        <span className="font-mono">({monthly} د.م/شهر)</span>
                      </div>
                    )}
                  </div>

                  {/* Progress bar */}
                  <div className="mt-3 space-y-1">
                    <div className="flex justify-between text-[11px] text-neutral-400 font-mono">
                      <span>
                        {lang === 'ar' ? 'نسبة الإنجاز:' : 'Progression :'} {ratio}%
                      </span>
                      <span>
                        {isDone
                          ? lang === 'ar'
                            ? '🎉 تم التحقيق!'
                            : 'Atteint !'
                          : `${100 - ratio}% متبقي`}
                      </span>
                    </div>
                    <div className="w-full h-2 bg-neutral-100 dark:bg-neutral-800 rounded-full overflow-hidden">
                      <div
                        className={`h-full transition-all duration-500 ${
                          isDone ? 'bg-emerald-500' : 'bg-purple-600'
                        }`}
                        style={{ width: `${ratio}%` }}
                      />
                    </div>
                  </div>

                  {goal.notes && (
                    <p className="mt-3 text-[11px] text-neutral-500 dark:text-neutral-400 line-clamp-2">
                      {goal.notes}
                    </p>
                  )}

                  {/* Expandable Contributions History Log */}
                  {isHistoryOpen && (
                    <div className="mt-3 p-3 rounded-2xl bg-slate-50 dark:bg-neutral-950/80 border border-slate-200 dark:border-neutral-800 space-y-2 animate-in fade-in duration-150">
                      <div className="flex items-center justify-between text-[11px] font-extrabold text-slate-700 dark:text-slate-300">
                        <span className="flex items-center gap-1">
                          <History className="w-3.5 h-3.5 text-purple-500" />
                          <span>
                            {lang === 'ar'
                              ? `سجل الإيداعات والسحوبات (${contributions.length})`
                              : `Historique (${contributions.length})`}
                          </span>
                        </span>
                        <button
                          type="button"
                          onClick={() => setHistoryGoalId(null)}
                          className="text-neutral-400 hover:text-neutral-700 cursor-pointer"
                        >
                          ✕
                        </button>
                      </div>

                      {contributions.length === 0 ? (
                        <p className="text-[11px] text-neutral-400 italic text-center py-2">
                          {lang === 'ar'
                            ? 'لا توجد عمليات مسجلة في هذا الصندوق بعد'
                            : 'Aucune opération enregistrée'}
                        </p>
                      ) : (
                        <div className="space-y-1.5 max-h-40 overflow-y-auto pr-0.5">
                          {contributions.map((c) => (
                            <div
                              key={c.id}
                              className="flex items-center justify-between gap-2 p-2 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-100 dark:border-neutral-800 text-[11px]"
                            >
                              <div className="min-w-0 flex-1 truncate">
                                <div className="font-bold text-neutral-800 dark:text-neutral-200 truncate">
                                  {c.note ||
                                    (c.type === 'deposit'
                                      ? lang === 'ar'
                                        ? 'إيداع توفير'
                                        : 'Versement'
                                      : lang === 'ar'
                                      ? 'سحب'
                                      : 'Retrait')}
                                </div>
                                <div className="text-[10px] font-mono text-neutral-400">
                                  {c.date}
                                </div>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <span
                                  className={`font-mono font-black ${
                                    c.type === 'deposit'
                                      ? 'text-emerald-600 dark:text-emerald-400'
                                      : 'text-rose-600 dark:text-rose-400'
                                  }`}
                                >
                                  {c.type === 'deposit' ? '+' : '-'}
                                  {formatMAD(c.amount, lang)}
                                </span>
                                <button
                                  type="button"
                                  title={
                                    lang === 'ar'
                                      ? 'إلغاء وحذف هذه العملية'
                                      : 'Annuler cette opération'
                                  }
                                  onClick={() => handleDeleteContribution(goal, c.id)}
                                  className="p-1 text-neutral-300 hover:text-rose-600 transition-colors cursor-pointer"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Action Buttons: Standard Deposit + Withdraw + History + Quick 1-Click Fund */}
                <div className="mt-4 pt-3 border-t border-neutral-100 dark:border-neutral-800 space-y-2">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        playTapSound();
                        setActiveDepositGoal(goal);
                        setDepositType('deposit');
                        setDepositAmount('');
                        setDepositNote('');
                        setDepositError(null);
                      }}
                      className="flex-1 py-2 px-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 active:scale-95 shadow-xs cursor-pointer"
                    >
                      <ArrowUpRight className="w-3.5 h-3.5" />
                      <span>{lang === 'ar' ? 'إيداع توفير' : 'Verser'}</span>
                    </button>

                    <button
                      type="button"
                      disabled={goal.currentAmount <= 0}
                      onClick={() => {
                        playTapSound();
                        setActiveDepositGoal(goal);
                        setDepositType('withdraw');
                        setDepositAmount('');
                        setDepositNote('');
                        setDepositError(null);
                      }}
                      className="py-2 px-2.5 bg-neutral-100 hover:bg-neutral-200 dark:bg-neutral-800 dark:hover:bg-neutral-700 text-neutral-700 dark:text-neutral-300 rounded-xl text-xs font-medium transition-colors flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                    >
                      <ArrowDownLeft className="w-3.5 h-3.5" />
                      <span>{lang === 'ar' ? 'سحب' : 'Retirer'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        playTapSound();
                        setHistoryGoalId((prev) => (prev === goal.id ? null : goal.id));
                      }}
                      title={lang === 'ar' ? 'سجل الإيداعات والسحوبات' : 'Historique des opérations'}
                      className={`py-2 px-2.5 rounded-xl text-xs font-bold transition-colors flex items-center gap-1 border cursor-pointer ${
                        isHistoryOpen
                          ? 'bg-purple-600 text-white border-purple-600'
                          : 'bg-neutral-50 dark:bg-neutral-800/80 text-neutral-600 dark:text-neutral-300 border-neutral-200 dark:border-neutral-700 hover:bg-neutral-100'
                      }`}
                    >
                      <History className="w-3.5 h-3.5" />
                      <span className="font-mono text-[11px]">{contributions.length}</span>
                    </button>
                  </div>

                  {/* 1-Click Quick Funding from Solde */}
                  {!isDone && soldeRestant > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        playTapSound();
                        setQuickFundGoal(goal);
                        const suggested =
                          soldeRestant >= 1
                            ? Math.min(goal.monthlyContribution || 200, Math.round(soldeRestant))
                            : Number(soldeRestant.toFixed(2));
                        setQuickFundAmount(suggested.toString());
                      }}
                      className="w-full py-1.5 px-3 bg-purple-50 hover:bg-purple-100 dark:bg-purple-950/40 dark:hover:bg-purple-900/60 text-purple-700 dark:text-purple-300 rounded-xl text-[11px] font-bold transition-colors flex items-center justify-center gap-1.5 border border-purple-200 dark:border-purple-800/60 cursor-pointer"
                    >
                      <Zap className="w-3 h-3 text-purple-500" />
                      <span>
                        {lang === 'ar'
                          ? 'تمويل سريع من رصيد الشهر ⚡'
                          : 'Alimenter depuis le solde ⚡'}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL 1: CREATE OR EDIT GOAL (مع تصنيف الهدف وأهداف الدار الجاهزة)     */}
      {/* ===================================================================== */}
      {isAddModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs animate-in fade-in duration-200"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setIsAddModalOpen(false);
              setEditingGoal(null);
            }
          }}
        >
          <div className="bg-white dark:bg-neutral-900 rounded-3xl border border-neutral-200 dark:border-neutral-800 w-full max-w-lg max-h-[90vh] overflow-y-auto shadow-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-neutral-200 dark:border-neutral-800 pb-3">
              <div className="flex items-center gap-2 font-bold text-base text-neutral-900 dark:text-white">
                <PiggyBank className="w-5 h-5 text-purple-600" />
                <span>
                  {editingGoal
                    ? lang === 'ar'
                      ? `تعديل الصندوق / الهدف: ${editingGoal.title}`
                      : `Modifier l’objectif : ${editingGoal.title}`
                    : lang === 'ar'
                    ? 'إنشاء صندوق أو هدف جديد (أهداف الدار)'
                    : 'Nouveau fonds d’épargne'}
                </span>
              </div>
              <button
                type="button"
                aria-label={lang === 'ar' ? 'إغلاق' : 'Fermer'}
                onClick={() => {
                  setIsAddModalOpen(false);
                  setEditingGoal(null);
                }}
                className="p-1.5 rounded-lg text-neutral-400 hover:text-neutral-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Presets Header (Only when creating new) */}
            {!editingGoal && (
              <div>
                <span className="text-[11px] font-bold text-neutral-400 block mb-1.5">
                  {lang === 'ar'
                    ? 'أهداف الدار الجاهزة (اختر لتعبئة سريعة):'
                    : 'Préréglages Maison :'}
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {houseGoalPresets.map((preset) => (
                    <button
                      type="button"
                      key={preset.title}
                      onClick={() => handleApplyPreset(preset)}
                      className="px-2.5 py-1 rounded-xl bg-purple-50 hover:bg-purple-100 dark:bg-purple-950/40 dark:hover:bg-purple-900/60 border border-purple-200 dark:border-purple-800/60 text-purple-800 dark:text-purple-300 text-[11px] font-bold transition-all cursor-pointer"
                    >
                      {preset.title} ({preset.amount} د.م)
                    </button>
                  ))}
                </div>
              </div>
            )}

            <form onSubmit={handleSaveGoalForm} className="space-y-3 pt-1">
              <div>
                <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                  {lang === 'ar' ? 'اسم الصندوق أو الهدف' : 'Nom de l’objectif'}
                </label>
                <input
                  type="text"
                  required
                  placeholder={
                    lang === 'ar'
                      ? 'مثال: ثلاجة جديدة، صندوق الطوارئ، العيد الكبير...'
                      : 'Ex: Réfrigérateur...'
                  }
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-xs bg-neutral-50 dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 rounded-xl text-neutral-900 dark:text-white focus:outline-purple-500"
                />
              </div>

              {/* Category Selector */}
              <div>
                <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1.5">
                  {lang === 'ar' ? 'تصنيف الصندوق / الهدف' : 'Catégorie de l’objectif'}
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                  {GOAL_CATEGORIES.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setCategory(cat.id)}
                      className={`px-2.5 py-2 rounded-xl text-xs font-bold border text-start transition-all cursor-pointer ${
                        category === cat.id
                          ? 'bg-purple-600 text-white border-purple-600 shadow-2xs'
                          : 'bg-neutral-50 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 border-neutral-200 dark:border-neutral-700'
                      }`}
                    >
                      {lang === 'ar' ? cat.ar : cat.fr}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                    {lang === 'ar' ? 'المبلغ المستهدف (MAD)' : 'Montant cible (MAD)'}
                  </label>
                  <input
                    type="number"
                    inputMode="decimal"
                    required
                    min="1"
                    step="any"
                    placeholder="Ex: 5000"
                    value={targetAmount}
                    onChange={(e) => setTargetAmount(e.target.value)}
                    className="w-full px-3.5 py-2 text-xs bg-neutral-50 dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 rounded-xl text-neutral-900 dark:text-white font-mono focus:outline-purple-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                    {lang === 'ar' ? 'المتوفر حالياً (اختياري)' : 'Actuel (optionnel)'}
                  </label>
                  <input
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="any"
                    placeholder="Ex: 1000"
                    value={currentAmount}
                    onChange={(e) => setCurrentAmount(e.target.value)}
                    className="w-full px-3.5 py-2 text-xs bg-neutral-50 dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 rounded-xl text-neutral-900 dark:text-white font-mono focus:outline-purple-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                    {lang === 'ar' ? 'المساهمة الشهرية المقترحة' : 'Versement mensuel'}
                  </label>
                  <input
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="any"
                    placeholder="Ex: 400"
                    value={monthlyContribution}
                    onChange={(e) => setMonthlyContribution(e.target.value)}
                    className="w-full px-3.5 py-2 text-xs bg-neutral-50 dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 rounded-xl text-neutral-900 dark:text-white font-mono focus:outline-purple-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                    {lang === 'ar' ? 'تاريخ الاستحقاق' : 'Date cible'}
                  </label>
                  <input
                    type="date"
                    value={targetDate}
                    onChange={(e) => setTargetDate(e.target.value)}
                    className="w-full px-3.5 py-2 text-xs bg-neutral-50 dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 rounded-xl text-neutral-900 dark:text-white font-mono focus:outline-purple-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                  {lang === 'ar' ? 'ملاحظات وتفاصيل' : 'Notes'}
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={lang === 'ar' ? 'ملاحظة تذكيرية حول هذا الهدف...' : 'Notes...'}
                  className="w-full px-3.5 py-2 text-xs bg-neutral-50 dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 rounded-xl text-neutral-900 dark:text-white focus:outline-purple-500"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsAddModalOpen(false);
                    setEditingGoal(null);
                  }}
                  className="px-4 py-2 text-xs font-bold text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 rounded-xl cursor-pointer"
                >
                  {lang === 'ar' ? 'إلغاء' : 'Annuler'}
                </button>
                <button
                  type="submit"
                  className="px-6 py-2.5 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-bold shadow-xs active:scale-95 cursor-pointer"
                >
                  {editingGoal
                    ? lang === 'ar'
                      ? 'حفظ التعديلات ✨'
                      : 'Mettre à jour'
                    : lang === 'ar'
                    ? 'حفظ الصندوق 🎯'
                    : 'Enregistrer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL 2: DEPOSIT / WITHDRAW FROM GOAL (مع تحقق آمن وربط بالحساب)      */}
      {/* ===================================================================== */}
      {activeDepositGoal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs animate-in fade-in duration-200"
          onClick={(e) => {
            if (e.target === e.currentTarget) setActiveDepositGoal(null);
          }}
        >
          <div className="bg-white dark:bg-neutral-900 rounded-3xl border border-neutral-200 dark:border-neutral-800 w-full max-w-md overflow-hidden shadow-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-neutral-200 dark:border-neutral-800 pb-3">
              <div className="flex items-center gap-2 font-bold text-base text-neutral-900 dark:text-white">
                <PiggyBank className="w-5 h-5 text-emerald-600" />
                <span>{activeDepositGoal.title}</span>
              </div>
              <button
                type="button"
                aria-label={lang === 'ar' ? 'إغلاق' : 'Fermer'}
                onClick={() => setActiveDepositGoal(null)}
                className="p-1.5 rounded-lg text-neutral-400 hover:text-neutral-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3 rounded-2xl bg-neutral-50 dark:bg-neutral-800/60 border border-neutral-200 dark:border-neutral-700 flex items-center justify-between text-xs">
              <span className="text-neutral-500">
                {lang === 'ar' ? 'الرصيد المتوفر في هذا الصندوق:' : 'Épargne actuelle :'}
              </span>
              <span className="font-mono font-black text-emerald-600 dark:text-emerald-400">
                {formatMAD(activeDepositGoal.currentAmount, lang)} /{' '}
                {formatMAD(activeDepositGoal.targetAmount, lang)}
              </span>
            </div>

            <form onSubmit={handleApplyDeposit} className="space-y-3">
              <div className="flex gap-2 p-1 bg-neutral-100 dark:bg-neutral-800 rounded-xl">
                <button
                  type="button"
                  onClick={() => {
                    setDepositType('deposit');
                    setDepositError(null);
                  }}
                  className={`flex-1 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                    depositType === 'deposit'
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'text-neutral-600 dark:text-neutral-300'
                  }`}
                >
                  {lang === 'ar' ? 'إيداع توفير (+)' : 'Versement (+)'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDepositType('withdraw');
                    setDepositError(null);
                  }}
                  className={`flex-1 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                    depositType === 'withdraw'
                      ? 'bg-rose-600 text-white shadow-xs'
                      : 'text-neutral-600 dark:text-neutral-300'
                  }`}
                >
                  {lang === 'ar' ? 'سحب من الصندوق (-)' : 'Retrait (-)'}
                </button>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300">
                    {lang === 'ar' ? 'المبلغ بالدرهم (MAD)' : 'Montant en MAD'}
                  </label>
                  {depositType === 'withdraw' && activeDepositGoal.currentAmount > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setDepositAmount(String(activeDepositGoal.currentAmount));
                        setDepositError(null);
                      }}
                      className="text-[11px] font-bold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                    >
                      {lang === 'ar'
                        ? `سحب الكل (${formatMAD(activeDepositGoal.currentAmount, lang)})`
                        : `Tout retirer`}
                    </button>
                  )}
                </div>
                <input
                  type="number"
                  inputMode="decimal"
                  step="any"
                  min="0.01"
                  required
                  placeholder="Ex: 500"
                  value={depositAmount}
                  onChange={(e) => {
                    setDepositAmount(e.target.value);
                    setDepositError(null);
                  }}
                  className="w-full px-3.5 py-2.5 text-base bg-neutral-50 dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 rounded-xl font-mono font-bold text-neutral-900 dark:text-white focus:outline-emerald-500"
                />
              </div>

              {depositError && (
                <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-xs font-semibold flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>{depositError}</span>
                </div>
              )}

              {/* Optional link to current month budget & account when depositing */}
              {depositType === 'deposit' && onFundGoalFromSurplus && (
                <div className="p-3 rounded-2xl bg-emerald-50/60 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 space-y-2">
                  <label className="flex items-center gap-2 text-xs font-bold text-emerald-900 dark:text-emerald-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={deductDepositFromMonth}
                      onChange={(e) => setDeductDepositFromMonth(e.target.checked)}
                      className="w-4 h-4 accent-emerald-600 rounded"
                    />
                    <span>
                      {lang === 'ar'
                        ? 'اقتطاع هذا المبلغ أيضاً من رصيد الشهر الحالي وحساب الدفع'
                        : 'Déduire également ce montant du solde du mois en cours'}
                    </span>
                  </label>

                  {deductDepositFromMonth && (
                    <div className="grid grid-cols-3 gap-1.5 pt-1">
                      {PAYMENT_ACCOUNT_ORDER.map((acc) => {
                        const meta = PAYMENT_ACCOUNT_META[acc];
                        return (
                          <button
                            key={acc}
                            type="button"
                            onClick={() => setDepositAccount(acc)}
                            className={`p-2 rounded-xl border text-start transition-all cursor-pointer ${
                              depositAccount === acc
                                ? 'bg-emerald-600 text-white border-emerald-500'
                                : 'bg-white dark:bg-neutral-900 text-neutral-700 dark:text-neutral-300 border-neutral-200 dark:border-neutral-700'
                            }`}
                          >
                            <div className="text-[11px] font-bold truncate">
                              {lang === 'ar' ? meta.shortAr : meta.shortFr}
                            </div>
                            <div className="text-[10px] font-mono opacity-80">
                              {formatMAD(soldeBreakdown[acc] || 0, lang)}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                  {lang === 'ar' ? 'ملاحظة (اختياري)' : 'Note'}
                </label>
                <input
                  type="text"
                  placeholder={lang === 'ar' ? 'مثال: شياطة مصاريف، علاوة...' : 'Ex: Épargne...'}
                  value={depositNote}
                  onChange={(e) => setDepositNote(e.target.value)}
                  className="w-full px-3.5 py-2 text-xs bg-neutral-50 dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 rounded-xl text-neutral-900 dark:text-white focus:outline-emerald-500"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setActiveDepositGoal(null)}
                  className="px-4 py-2 text-xs font-bold text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 rounded-xl cursor-pointer"
                >
                  {lang === 'ar' ? 'إلغاء' : 'Annuler'}
                </button>
                <button
                  type="submit"
                  className={`px-6 py-2.5 text-white rounded-xl text-xs font-bold shadow-xs active:scale-95 cursor-pointer ${
                    depositType === 'deposit'
                      ? 'bg-emerald-600 hover:bg-emerald-700'
                      : 'bg-rose-600 hover:bg-rose-700'
                  }`}
                >
                  {lang === 'ar' ? 'تأكيد العملية' : 'Confirmer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL 3: QUICK 1-CLICK FUNDING FROM SOLDE                             */}
      {/* ===================================================================== */}
      {quickFundGoal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs animate-in fade-in duration-200"
          onClick={(e) => {
            if (e.target === e.currentTarget) setQuickFundGoal(null);
          }}
        >
          <div className="bg-white dark:bg-neutral-900 rounded-3xl border border-purple-500/30 w-full max-w-md overflow-hidden shadow-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-neutral-200 dark:border-neutral-800 pb-3">
              <div className="flex items-center gap-2 font-bold text-base text-neutral-900 dark:text-white">
                <Zap className="w-5 h-5 text-purple-600" />
                <span>{lang === 'ar' ? 'تمويل سريع من رصيد الشهر' : 'Financement direct'}</span>
              </div>
              <button
                type="button"
                aria-label={lang === 'ar' ? 'إغلاق' : 'Fermer'}
                onClick={() => setQuickFundGoal(null)}
                className="p-1.5 rounded-lg text-neutral-400 hover:text-neutral-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleQuickFundSubmit} className="space-y-3">
              <p className="text-xs text-neutral-600 dark:text-neutral-300">
                {lang === 'ar'
                  ? `تحويل فوري إلى هدف «${quickFundGoal.title}» من الرصيد المالي المتبقي (${formatMAD(
                      soldeRestant,
                      lang
                    )}).`
                  : `Verser directement dans « ${quickFundGoal.title} » depuis le solde disponible (${formatMAD(
                      soldeRestant,
                      lang
                    )}).`}
              </p>

              <div>
                <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                  {lang === 'ar' ? 'المبلغ المراد إيداعه (MAD)' : 'Montant à verser (MAD)'}
                </label>
                <input
                  type="number"
                  inputMode="decimal"
                  step="any"
                  min="1"
                  required
                  value={quickFundAmount}
                  onChange={(e) => setQuickFundAmount(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-base bg-neutral-50 dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 rounded-xl font-mono font-bold text-neutral-900 dark:text-white focus:outline-purple-500"
                />
              </div>

              <div className="flex items-center gap-1.5 pt-1">
                {[50, 100, 200, 500].map((preset) => (
                  <button
                    type="button"
                    key={preset}
                    onClick={() => setQuickFundAmount(preset.toString())}
                    className="flex-1 py-1.5 bg-purple-50 hover:bg-purple-100 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 rounded-lg text-xs font-bold font-mono cursor-pointer"
                  >
                    {preset} {lang === 'fr' ? 'MAD' : 'د.م'}
                  </button>
                ))}
              </div>

              {/* Payment Account Selector */}
              <div>
                <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1.5">
                  {lang === 'ar' ? 'الحساب الممول:' : 'Compte source :'}
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {PAYMENT_ACCOUNT_ORDER.map((acc) => {
                    const meta = PAYMENT_ACCOUNT_META[acc];
                    return (
                      <button
                        key={acc}
                        type="button"
                        onClick={() => setQuickFundAccount(acc)}
                        className={`p-2 rounded-xl border text-start transition-all cursor-pointer ${
                          quickFundAccount === acc
                            ? 'bg-purple-600 text-white border-purple-500'
                            : 'bg-neutral-50 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 border-neutral-200 dark:border-neutral-700'
                        }`}
                      >
                        <div className="text-[11px] font-bold truncate">
                          {lang === 'ar' ? meta.shortAr : meta.shortFr}
                        </div>
                        <div className="text-[10px] font-mono opacity-80">
                          {formatMAD(soldeBreakdown[acc] || 0, lang)}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setQuickFundGoal(null)}
                  className="px-4 py-2 text-xs font-bold text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 rounded-xl cursor-pointer"
                >
                  {lang === 'ar' ? 'إلغاء' : 'Annuler'}
                </button>
                <button
                  type="submit"
                  className="px-6 py-2.5 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-bold shadow-xs active:scale-95 cursor-pointer"
                >
                  {lang === 'ar' ? 'تأكيد التمويل ⚡' : 'Financer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL 4: SMART AUTO-DISTRIBUTE SAVINGS ACROSS ACTIVE GOALS            */}
      {/* ===================================================================== */}
      {isAutoDistributeOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs animate-in fade-in duration-200"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsAutoDistributeOpen(false);
          }}
        >
          <div className="bg-white dark:bg-neutral-900 rounded-3xl border border-purple-500/30 w-full max-w-lg max-h-[90vh] overflow-y-auto shadow-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-neutral-200 dark:border-neutral-800 pb-3">
              <div className="flex items-center gap-2 font-bold text-base text-neutral-900 dark:text-white">
                <Sparkles className="w-5 h-5 text-amber-500" />
                <span>
                  {lang === 'ar'
                    ? 'التوزيع الذكي للتوفير على الأهداف النشطة ⚡'
                    : 'Distribution intelligente sur vos objectifs'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setIsAutoDistributeOpen(false)}
                className="p-1.5 rounded-lg text-neutral-400 hover:text-neutral-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmAutoDistribute} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                  {lang === 'ar'
                    ? 'إجمالي المبلغ المراد توزيعه على الأهداف (MAD):'
                    : 'Montant total à répartir (MAD) :'}
                </label>
                <input
                  type="number"
                  inputMode="decimal"
                  min="1"
                  step="any"
                  required
                  value={autoDistAmount}
                  onChange={(e) => setAutoDistAmount(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-base font-mono font-bold bg-neutral-50 dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 rounded-xl text-neutral-900 dark:text-white"
                />
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {[
                    { label: '200 د.م', val: 200 },
                    { label: '500 د.م', val: 500 },
                    ...(bufferAvailable > 0
                      ? [
                          {
                            label:
                              lang === 'ar'
                                ? `شياطة التوفير (${Math.round(bufferAvailable)} د.م)`
                                : `Réserve (${Math.round(bufferAvailable)})`,
                            val: Math.round(bufferAvailable),
                          },
                        ]
                      : []),
                  ].map((p) => (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => setAutoDistAmount(String(p.val))}
                      className="px-2.5 py-1 rounded-lg bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 text-xs font-bold cursor-pointer"
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1.5">
                  {lang === 'ar' ? 'خوارزمية التوزيع:' : 'Méthode de répartition :'}
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {[
                    {
                      id: 'monthly' as const,
                      ar: 'حسب المساهمة الشهرية',
                      fr: 'Selon cotisation',
                    },
                    {
                      id: 'even' as const,
                      ar: 'بالتساوي على الجميع',
                      fr: 'Parts égales',
                    },
                    {
                      id: 'closest_first' as const,
                      ar: 'الأقرب للإنجاز أولاً',
                      fr: 'Plus proches d’abord',
                    },
                  ].map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setAutoDistMode(m.id)}
                      className={`p-2.5 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                        autoDistMode === m.id
                          ? 'bg-purple-600 text-white border-purple-600'
                          : 'bg-neutral-50 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 border-neutral-200 dark:border-neutral-700'
                      }`}
                    >
                      {lang === 'ar' ? m.ar : m.fr}
                    </button>
                  ))}
                </div>
              </div>

              {/* Preview List */}
              <div className="p-3.5 rounded-2xl bg-neutral-50 dark:bg-neutral-800/60 border border-neutral-200 dark:border-neutral-700 space-y-2">
                <div className="text-xs font-extrabold text-neutral-700 dark:text-neutral-300">
                  {lang === 'ar' ? 'معاينة التوزيع على الصناديق:' : 'Aperçu de la répartition :'}
                </div>
                {autoDistributionPreview.length === 0 ? (
                  <p className="text-xs text-neutral-400 italic">
                    {lang === 'ar' ? 'أدخل مبلغاً صحيحاً للمعاينة' : 'Entrez un montant valide'}
                  </p>
                ) : (
                  <div className="space-y-1.5 max-h-40 overflow-y-auto">
                    {autoDistributionPreview.map(({ goal, amount }) => (
                      <div
                        key={goal.id}
                        className="flex items-center justify-between text-xs p-2 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-100 dark:border-neutral-800"
                      >
                        <span className="font-bold text-neutral-800 dark:text-neutral-200 truncate">
                          {goal.title}
                        </span>
                        <span className="font-mono font-black text-emerald-600 dark:text-emerald-400">
                          +{formatMAD(amount, lang)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Deduct from month budget option */}
              {onFundGoalFromSurplus && (
                <div className="p-3 rounded-2xl bg-purple-50/60 dark:bg-purple-950/30 border border-purple-200 dark:border-purple-800/60 space-y-2">
                  <label className="flex items-center gap-2 text-xs font-bold text-purple-900 dark:text-purple-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={autoDistDeductMonth}
                      onChange={(e) => setAutoDistDeductMonth(e.target.checked)}
                      className="w-4 h-4 accent-purple-600 rounded"
                    />
                    <span>
                      {lang === 'ar'
                        ? 'اقتطاع المبلغ الموزع من رصيد الشهر الحالي وحساب الدفع'
                        : 'Déduire du solde mensuel'}
                    </span>
                  </label>
                  {autoDistDeductMonth && (
                    <div className="grid grid-cols-3 gap-1.5 pt-1">
                      {PAYMENT_ACCOUNT_ORDER.map((acc) => {
                        const meta = PAYMENT_ACCOUNT_META[acc];
                        return (
                          <button
                            key={acc}
                            type="button"
                            onClick={() => setAutoDistAccount(acc)}
                            className={`p-2 rounded-xl border text-start transition-all cursor-pointer ${
                              autoDistAccount === acc
                                ? 'bg-purple-600 text-white border-purple-500'
                                : 'bg-white dark:bg-neutral-900 text-neutral-700 dark:text-neutral-300 border-neutral-200 dark:border-neutral-700'
                            }`}
                          >
                            <div className="text-[11px] font-bold truncate">
                              {lang === 'ar' ? meta.shortAr : meta.shortFr}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsAutoDistributeOpen(false)}
                  className="px-4 py-2 text-xs font-bold text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 rounded-xl cursor-pointer"
                >
                  {lang === 'ar' ? 'إلغاء' : 'Annuler'}
                </button>
                <button
                  type="submit"
                  disabled={autoDistributionPreview.length === 0}
                  className="px-6 py-2.5 bg-purple-600 hover:bg-purple-700 disabled:opacity-40 text-white rounded-xl text-xs font-bold shadow-md cursor-pointer"
                >
                  {lang === 'ar' ? 'تأكيد التوزيع الذكي ⚡' : 'Confirmer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL 5: DELETE GOAL CONFIRMATION MODAL                               */}
      {/* ===================================================================== */}
      {pendingDeleteGoal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs animate-in fade-in duration-150"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPendingDeleteGoal(null);
          }}
        >
          <div className="bg-white dark:bg-neutral-900 rounded-3xl border border-rose-500/30 w-full max-w-sm overflow-hidden shadow-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center gap-2.5 text-rose-600 dark:text-rose-400 font-extrabold text-base">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <span>{lang === 'ar' ? 'تأكيد حذف الهدف المالي' : 'Confirmer la suppression'}</span>
            </div>
            <p className="text-xs text-neutral-600 dark:text-neutral-300 leading-relaxed">
              {lang === 'ar'
                ? `هل أنت متأكد من رغبتك في حذف الصندوق «${pendingDeleteGoal.title}» (الموفر فيه: ${formatMAD(
                    pendingDeleteGoal.currentAmount,
                    lang
                  )})؟`
                : `Voulez-vous vraiment supprimer l’objectif « ${pendingDeleteGoal.title} » ?`}
            </p>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setPendingDeleteGoal(null)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
              >
                {lang === 'ar' ? 'تراجع' : 'Annuler'}
              </button>
              <button
                type="button"
                onClick={() => {
                  playDeleteSound();
                  onDeleteGoal(pendingDeleteGoal.id);
                  setPendingDeleteGoal(null);
                  showToast(
                    lang === 'ar'
                      ? `تم حذف الهدف «${pendingDeleteGoal.title}»`
                      : `Objectif supprimé`
                  );
                }}
                className="px-5 py-2 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white shadow-md cursor-pointer"
              >
                {lang === 'ar' ? 'نعم، احذف الهدف' : 'Supprimer'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
