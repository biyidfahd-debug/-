import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getBudgetExtraIncome,
  getBudgetTotalResources,
  getBudgetRemainingBalance,
  getSoldeBreakdown,
  applyExpenseDeltaToBreakdown,
  transferBetweenAccounts,
  executeBankWithdrawalToCashAndEnvelope,
  reverseBankWithdrawalOnBudget,
  executeAccountFundingTransfer,
  reverseAccountFundingTransfer,
  detectNatureFromDescription,
  resolveExpenseNature,
  getUnpaidFixedReserved,
  getVariableSafeDailyMetrics,
  getMonthLabel,
  getFinancialWeeks,
  formatMAD,
  toWesternDigits,
} from './budgetUtils';
import type { MonthBudget, BudgetItem, DailyExpense } from '../types/budget';

function makeSampleBudget(overrides: Partial<MonthBudget> = {}): MonthBudget {
  const items: BudgetItem[] = [
    {
      id: 'rent',
      name: 'الكراء',
      category: 'essentials',
      expenseType: 'fixed',
      allocatedAmount: 2500,
      percentage: 25,
      isPaid: false,
    },
    {
      id: 'food',
      name: 'التغذية والمواد الغذائية',
      category: 'essentials',
      expenseType: 'variable',
      allocatedAmount: 2000,
      percentage: 20,
      isWeeklyFood: true,
      weeklyAllocation: [500, 500, 500, 500],
    },
    {
      id: 'leisure',
      name: 'ترفيه ومقاهي',
      category: 'occasions_luxuries',
      expenseType: 'variable',
      allocatedAmount: 1000,
      percentage: 10,
    },
  ];

  const expenses: DailyExpense[] = [
    {
      id: 'e1',
      itemId: 'food',
      amount: 350,
      date: '2026-12-12',
      description: 'خضار وفواكه من السوق',
      paymentSource: 'especes',
      createdAt: 1700000001000,
    },
    {
      id: 'e2',
      itemId: 'rent',
      amount: 1000,
      date: '2026-12-05',
      description: 'دفعة أولى للكراء',
      paymentSource: 'attijari',
      createdAt: 1700000002000,
    },
  ];

  return {
    id: '2026-12',
    year: 2026,
    month: 12,
    salary: 10000,
    items,
    expenses,
    soldeBreakdown: {
      especes: 2150,
      attijari: 4000,
      cih: 2500,
      lastUpdated: '2026-12-12T00:00:00.000Z',
    },
    ...overrides,
  };
}

test('budget totals, extra income, and remaining balance calculations', () => {
  const budget = makeSampleBudget({
    extraTransfers: [
      {
        id: 't1',
        monthId: '2026-12',
        targetAccount: 'cih',
        amount: 1500,
        sourceLabel: 'Prime',
        category: 'freelance_bonus',
        date: '2026-12-10',
        time: '12:00',
        createdAt: 1,
      },
    ],
  });

  assert.equal(getBudgetExtraIncome(budget), 1500);
  assert.equal(getBudgetTotalResources(budget), 11500);
  // 11500 - (350 + 1000) = 10150
  assert.equal(getBudgetRemainingBalance(budget), 10150);
  assert.equal(getBudgetRemainingBalance(null), 0);
});

test('solde breakdown scaling, expense delta, and account transfers stay balanced', () => {
  const budget = makeSampleBudget();
  const breakdown = getSoldeBreakdown(budget, 8650);
  assert.equal(breakdown.especes + breakdown.attijari + breakdown.cih, 8650);

  const afterExpense = applyExpenseDeltaToBreakdown(budget, 8450, 'cih', 200);
  assert.equal(afterExpense.cih, 2300);
  assert.equal(afterExpense.especes + afterExpense.attijari + afterExpense.cih, 8450);

  const afterTransfer = transferBetweenAccounts(afterExpense, 'attijari', 'especes', 500);
  assert.equal(afterTransfer.attijari, 3500);
  assert.equal(afterTransfer.especes, 2650);
  assert.equal(afterTransfer.especes + afterTransfer.attijari + afterTransfer.cih, 8450);
});

test('bank withdrawal and reversal preserve account balances and envelope allocations', () => {
  const budget = makeSampleBudget();
  const withdrawal = executeBankWithdrawalToCashAndEnvelope(budget, {
    fromBank: 'attijari',
    amount: 400,
    targetItemId: 'food',
    boostAllocation: true,
    date: '2026-12-12',
    time: '10:30',
  });

  assert.ok(withdrawal);
  assert.equal(withdrawal.mode, 'to_envelope');
  assert.equal(withdrawal.nextBudget.soldeBreakdown?.attijari, 3600);
  assert.equal(withdrawal.nextBudget.soldeBreakdown?.especes, 2550);
  const boostedFood = withdrawal.nextBudget.items.find((i) => i.id === 'food');
  assert.equal(boostedFood?.allocatedAmount, 2400);
  assert.deepEqual(boostedFood?.weeklyAllocation, [600, 600, 600, 600]);

  const reversed = reverseBankWithdrawalOnBudget(withdrawal.nextBudget, {
    id: 'w1',
    monthId: '2026-12',
    fromBank: 'attijari',
    amount: 400,
    mode: 'to_envelope',
    targetItemId: 'food',
    boostAllocation: true,
    channel: 'atm_gab',
    date: '2026-12-12',
    time: '10:30',
    createdAt: Date.now(),
  });
  assert.equal(reversed.soldeBreakdown?.attijari, 4000);
  assert.equal(reversed.soldeBreakdown?.especes, 2150);
  assert.equal(reversed.items.find((i) => i.id === 'food')?.allocatedAmount, 2000);
});

test('external account funding transfer and reversal update total resources accurately', () => {
  const budget = makeSampleBudget();
  const funded = executeAccountFundingTransfer(budget, {
    targetAccount: 'cih',
    amount: 1200,
    sourceLabel: 'Client Freelance',
    category: 'freelance_bonus',
    targetItemId: 'leisure',
    boostEnvelopeAllocation: true,
    date: '2026-12-12',
  });

  assert.ok(funded);
  assert.equal(getBudgetTotalResources(funded.nextBudget), 11200);
  assert.equal(funded.nextBudget.soldeBreakdown?.cih, 3700);
  assert.equal(funded.nextBudget.items.find((i) => i.id === 'leisure')?.allocatedAmount, 2200);

  const reversed = reverseAccountFundingTransfer(funded.nextBudget, funded.transfer.id);
  assert.ok(reversed);
  assert.equal(getBudgetTotalResources(reversed.nextBudget), 10000);
  assert.equal(reversed.nextBudget.soldeBreakdown?.cih, 2500);
  assert.equal(reversed.nextBudget.items.find((i) => i.id === 'leisure')?.allocatedAmount, 1000);
});

test('expense nature detection and unpaid fixed reservation metrics', () => {
  assert.equal(detectNatureFromDescription('خضار وفواكه من السويقة'), 'food');
  assert.equal(detectNatureFromDescription('Facture eau et wifi'), 'essentials');
  assert.equal(detectNatureFromDescription('Café avec amis'), 'occasions_luxuries');
  assert.equal(detectNatureFromDescription('Remboursement crédit'), 'debts_savings');

  const budget = makeSampleBudget();
  assert.equal(resolveExpenseNature(budget.expenses[0], budget.items), 'food');
  // Rent allocated 2500, paid 1000 => 1500 unpaid fixed reserved
  assert.equal(getUnpaidFixedReserved(budget), 1500);

  const metrics = getVariableSafeDailyMetrics(budget, 'fr', new Date(2026, 11, 12));
  assert.equal(metrics.totalRemaining, 8650);
  assert.equal(metrics.unpaidFixedReserved, 1500);
  assert.equal(metrics.discretionaryRemaining, 7150);
  assert.equal(metrics.todayVariableSpent, 350);
  assert.equal(metrics.todayFixedSpent, 0);
  assert.ok(metrics.computedDailyCap > 0);
});

test('dynamic month labels, western digits, and financial weeks generation', () => {
  assert.match(getMonthLabel(2026, 12, 'ar'), /2026/);
  assert.match(getMonthLabel(2026, 12, 'fr'), /Décembre \(12\) 2026/i);
  assert.equal(toWesternDigits('٢٠٢٦'), '2026');
  assert.ok(formatMAD(1250.5, 'fr').includes('MAD'));

  const weeks = getFinancialWeeks(2026, 12, 25, 'fr', undefined, 'starts_on_payday', new Date(2026, 11, 27));
  assert.equal(weeks.length, 4);
  assert.equal(weeks[0].startDate, '2026-12-25');
  assert.equal(weeks[0].isCurrent, true);
});
