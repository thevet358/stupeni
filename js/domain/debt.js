// Долги: три стратегии погашения. Суммы в копейках, месяц 0 это текущий календарный месяц.
import { Money, Ru, div, sum } from '../core.js';

export const STRATEGIES = {
  SNOWBALL: { id: 'SNOWBALL', title: 'Снежный ком', short: 'сначала самый маленький долг' },
  AVALANCHE: { id: 'AVALANCHE', title: 'Лавина', short: 'сначала самая высокая ставка' },
  HYBRID: { id: 'HYBRID', title: 'Гибрид', short: 'сначала быстрые победы, дальше по ставке' },
};
export const STRATEGY_IDS = ['SNOWBALL', 'AVALANCHE', 'HYBRID'];
/** Горизонт расчёта: 50 лет. */
const HORIZON = 600;

export function monthlyInterest(balance, ratePct) {
  return balance <= 0 || ratePct <= 0 ? 0 : Math.round(balance * ratePct / 1200);
}

const cmp = (...keys) => (a, b) => {
  for (const k of keys) { const x = k(a), y = k(b); if (x < y) return -1; if (x > y) return 1; }
  return 0;
};

function effectiveRate(d, m) { return m < (d.graceMonths || 0) && !d.graceRetro ? 0 : d.ratePct; }

function priority(list, balance, m, strategy, freeExtra) {
  const active = list.map((_, i) => i).filter((i) => balance[i] > 0);
  const bySmallest = cmp((i) => balance[i], (i) => -effectiveRate(list[i], m), (i) => list[i].id);
  const byRate = cmp((i) => -effectiveRate(list[i], m), (i) => balance[i], (i) => list[i].id);
  if (strategy === 'SNOWBALL') return active.sort(bySmallest);
  if (strategy === 'AVALANCHE') return active.sort(byRate);
  // гибрид: «быстрая победа» это долг, который закрывается за два платежа, если отдать ему весь свободный остаток
  const quick = [], rest = [];
  for (const i of active) {
    const next = monthlyInterest(balance[i], effectiveRate(list[i], m + 1));
    (balance[i] + next <= 2 * (list[i].minPayment + freeExtra) ? quick : rest).push(i);
  }
  return [...quick.sort(bySmallest), ...rest.sort(byRate)];
}

/**
 * debts: [{id, name, balance, ratePct, minPayment, graceMonths, graceRetro, graceAccrued, paidThisMonth}]
 * alreadyPaid: сколько уже внесено по долгам в текущем месяце.
 */
export function plan(debts, extra, strategy, alreadyPaid = 0) {
  const list = debts.filter((d) => d.balance > 0);
  const n = list.length;
  const balance = list.map((d) => d.balance);
  const accrued = list.map((d) => (d.graceRetro ? d.graceAccrued || 0 : 0));
  const budget = sum(list, (d) => d.minPayment) + Math.max(0, extra);
  const months = [], payoffOrder = [], payoffMonth = {};
  let totalInterest = 0, totalPaid = 0, m = 0;

  while (m < HORIZON && balance.some((b) => b > 0)) {
    const interest = new Array(n).fill(0), graceCharge = new Array(n).fill(0), payment = new Array(n).fill(0);
    const gotExtra = new Array(n).fill(false);
    const skip = list.map((d) => m === 0 && !!d.paidThisMonth);

    for (let i = 0; i < n; i++) {
      if (balance[i] <= 0 || skip[i]) continue;
      const d = list[i];
      const monthly = monthlyInterest(balance[i], d.ratePct);
      if (m < (d.graceMonths || 0)) {
        if (d.graceRetro) accrued[i] += monthly;
      } else {
        interest[i] = monthly;
        if (accrued[i] > 0) {
          // льготный период закончился, а долг не закрыт: банк доначисляет проценты за весь период
          interest[i] += accrued[i];
          graceCharge[i] = accrued[i];
          accrued[i] = 0;
        }
      }
      balance[i] += interest[i];
      totalInterest += interest[i];
    }

    const activeMins = () => {
      let s = 0;
      for (let i = 0; i < n; i++) if (balance[i] > 0 && !skip[i]) s += Math.min(list[i].minPayment, balance[i]);
      return s;
    };
    let pool = m === 0 ? Math.max(activeMins(), budget - Math.max(0, alreadyPaid)) : budget;
    const order = priority(list, balance, m, strategy, Math.max(0, pool - activeMins()));

    for (let i = 0; i < n; i++) {
      if (balance[i] <= 0 || skip[i]) continue;
      const pay = Math.min(list[i].minPayment, balance[i], pool);
      balance[i] -= pay; payment[i] += pay; pool -= pay;
    }
    for (const i of order) {
      if (pool <= 0) break;
      if (balance[i] <= 0) continue;
      const pay = Math.min(pool, balance[i]);
      balance[i] -= pay; payment[i] += pay; pool -= pay; gotExtra[i] = true;
    }
    const closedNow = new Array(n).fill(false);
    for (const i of order) {
      const id = list[i].id;
      if (balance[i] <= 0 && !(id in payoffMonth)) {
        payoffMonth[id] = m; payoffOrder.push(id); closedNow[i] = true;
        accrued[i] = 0; // закрыт в льготный период: проценты за него не начисляются
      }
    }
    totalPaid += sum(payment);
    const cells = [];
    for (let i = 0; i < n; i++) {
      if (payment[i] > 0 || interest[i] > 0 || balance[i] > 0) {
        cells.push({
          debtId: list[i].id, interest: interest[i], payment: payment[i], balanceAfter: balance[i],
          target: gotExtra[i], closed: closedNow[i], graceCharge: graceCharge[i],
        });
      }
    }
    months.push({
      index: m, cells,
      payment: sum(cells, (c) => c.payment), interest: sum(cells, (c) => c.interest), balanceAfter: sum(cells, (c) => c.balanceAfter),
    });
    m++;
  }
  const feasible = balance.every((b) => b <= 0);
  const kept = feasible ? months : months.slice(0, 120);
  const firsts = Object.values(payoffMonth);
  return {
    strategy, months: kept, payoffOrder, payoffMonth, totalInterest, totalPaid, feasible, monthlyBudget: budget,
    lastMonth: feasible && kept.length ? kept[kept.length - 1].index : null,
    firstPayoffMonth: firsts.length ? Math.min(...firsts) : null,
  };
}

export function planAll(debts, extra, alreadyPaid = 0) {
  return STRATEGY_IDS.map((s) => plan(debts, extra, s, alreadyPaid));
}

/** Рекомендация: минимальная переплата, но почти такая же по цене быстрая победа выигрывает. */
export function recommend(results) {
  const feasible = results.filter((r) => r.feasible && r.months.length);
  if (!feasible.length) return null;
  const pref = { AVALANCHE: 0, HYBRID: 1, SNOWBALL: 2 };
  const byCost = cmp((r) => r.totalInterest, (r) => pref[r.strategy]);
  const cheapest = [...feasible].sort(byCost)[0];
  const allSame = feasible.every((r) => r.totalInterest === cheapest.totalInterest && r.lastMonth === cheapest.lastMonth);
  if (feasible.length === 1 || allSame) {
    return { strategy: cheapest.strategy, reason: 'Все стратегии дают один результат: порядок погашения совпадает.' };
  }
  const threshold = Math.max(100_000, div(cheapest.totalInterest * 3, 100)); // 1 000 ₽ или 3% переплаты
  const first = (r) => (r.firstPayoffMonth ?? Infinity);
  const quick = feasible
    .filter((r) => r !== cheapest && first(r) < first(cheapest) && r.totalInterest - cheapest.totalInterest <= threshold)
    .sort(cmp((r) => first(r), (r) => r.totalInterest, (r) => (r.strategy === 'HYBRID' ? 0 : 1)))[0];
  if (quick) {
    const sooner = first(cheapest) - (quick.firstPayoffMonth ?? 0);
    const diff = quick.totalInterest - cheapest.totalInterest;
    const cost = diff <= 0 ? 'переплата та же' : `переплата больше всего на ${Money.rub(diff)}`;
    return { strategy: quick.strategy, reason: `Первый долг закроется на ${Ru.monthsShort(sooner)} раньше, ${cost}.` };
  }
  const worst = [...feasible].sort(byCost)[feasible.length - 1];
  const save = worst.totalInterest - cheapest.totalInterest;
  const faster = (worst.lastMonth ?? 0) - (cheapest.lastMonth ?? 0);
  const tail = faster > 0 ? ` и на ${Ru.monthsShort(faster)} быстрее` : '';
  return {
    strategy: cheapest.strategy,
    reason: `Переплата на ${Money.rub(save)} меньше, чем у стратегии «${STRATEGIES[worst.strategy].title}»${tail}.`,
  };
}
