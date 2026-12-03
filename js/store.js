// Данные приложения: одно состояние в памяти телефона (localStorage) и все действия над ним.
import { D, div, sum, clamp } from './core.js';
import * as debt from './domain/debt.js';
import * as income from './domain/income.js';
import * as spending from './domain/spending.js';
import * as savings from './domain/savings.js';
import * as nego from './domain/nego.js';
import * as validator from './domain/validator.js';
import * as game from './domain/game.js';
import * as knowledge from './domain/knowledge.js';

export const KEY = 'stupeni-data';
export const PIN_KEY = 'stupeni-pin';
export const FORMAT = 'stupeni-web-backup';
export const VERSION = 1;
export const MAX_FUNNEL = 7;

/** Чистое состояние нового пользователя: без чужих цифр, только заготовки категорий и иерархия целей. */
export function freshState(today) {
  const cats = [
    ['Жильё', 'NONE', true], ['Еда и продукты', 'FOOD', false], ['Транспорт', 'NONE', false], ['Доставка еды', 'DELIVERY', false],
    ['Кафе и развлечения', 'NONE', false], ['Связь и интернет', 'NONE', true], ['Подписки', 'SUBS', true],
    ['Комиссии банков', 'FEES', false], ['Прочее', 'NONE', false],
  ].map(([name, role, fixed], i) => ({ id: i + 1, name, role, fixed, enjoy: false, archived: false }));
  return {
    v: VERSION, seq: 100,
    settings: { split: { profit: 5, owner: 50, tax: 15, opex: 30 }, roadmapStart: D.ym(today) },
    sources: [], receipts: [], funnel: [], steps: [],
    debts: [], payments: [], debtSettings: { strategy: null, extra: 0 },
    cats, expenses: [], budgets: {}, subs: [], leakNotes: {}, plan: [],
    save: { percent: savings.MIN_PERCENT, percentSince: today, extraMonthly: 0, baseIncome: 0, manualIncome: null, manualExpenses: null, cushionMonths: 3, notifyDays: '' },
    goals: [{ id: 21, kind: 'START', name: '', target: 0 }, { id: 22, kind: 'DEBTS', name: '', target: 0 }, { id: 23, kind: 'CUSHION', name: '', target: 0 }],
    ops: [],
    nego: { active: 0, profiles: [], offers: [], log: [] },
    val: { weights: validator.defaultWeights(), winnerId: 0, planStart: 0, ideas: [], talks: [], tasks: [] },
    game: { events: [], lessons: {}, tips: {}, reviews: {} },
  };
}

// ---------- производные данные: то, что показывают экраны ----------

function graceMonths(today, paymentDay, graceUntil) {
  if (graceUntil == null) return 0;
  let n = 0, ym = D.ym(today);
  while (n < 240 && D.payDate(ym, paymentDay) <= graceUntil) { n++; ym = D.ymAdd(ym, 1); }
  return n;
}

function deriveDebts(s, today) {
  const ym = D.ym(today);
  const open = s.debts.filter((d) => !d.closed && d.balance > 0);
  const monthPays = s.payments.filter((p) => p.month === ym);
  const paidIds = new Set([...monthPays.map((p) => p.debtId), ...open.filter((d) => d.skipMonth === ym).map((d) => d.id)]);
  const alreadyPaid = sum(monthPays, (p) => p.amount) + sum(open.filter((d) => d.skipMonth === ym), (d) => d.minPayment);
  const planDebts = open.map((d) => {
    const months = graceMonths(today, d.paymentDay, d.graceUntilDay);
    const retro = !!d.graceRetro && months > 0;
    let accrued = 0;
    if (retro && d.graceFromDay != null) {
      accrued = debt.monthlyInterest(d.balance, d.ratePct) * Math.max(0, D.ymDiff(ym, D.ym(d.graceFromDay)));
    }
    return { id: d.id, name: d.name, balance: d.balance, ratePct: d.ratePct, minPayment: d.minPayment, graceMonths: months, graceRetro: retro, graceAccrued: accrued, paidThisMonth: paidIds.has(d.id) };
  });
  const plans = planDebts.length ? debt.planAll(planDebts, s.debtSettings.extra, alreadyPaid) : [];
  const recommendation = debt.recommend(plans);
  const chosen = debt.STRATEGY_IDS.includes(s.debtSettings.strategy) ? s.debtSettings.strategy : null;
  const active = chosen || recommendation?.strategy || 'AVALANCHE';
  const activePlan = plans.find((p) => p.strategy === active) || null;
  const usable = activePlan && activePlan.feasible ? activePlan : null;
  const views = s.debts.map((d) => {
    const paid = paidIds.has(d.id);
    const graceUntil = d.graceUntilDay != null && d.graceUntilDay >= today ? d.graceUntilDay : null;
    const left = graceUntil != null && d.graceRetro && !d.closed ? Math.max(1, graceMonths(today, d.paymentDay, graceUntil) - (paid ? 1 : 0)) : 0;
    const payoff = usable ? usable.payoffMonth[d.id] : undefined;
    return {
      debt: d, paidThisMonth: paid, graceUntil,
      progress: d.startBalance <= 0 ? 1 : clamp(1 - d.balance / d.startBalance, 0, 1),
      payoffDate: payoff === undefined ? null : D.payDate(D.ymAdd(ym, payoff), d.paymentDay),
      gracePaymentsLeft: left,
      graceNeedPerPayment: left > 0 && d.balance > 0 ? div(d.balance + left - 1, left) : null,
    };
  });
  const total = sum(open, (d) => d.balance);
  const startTotal = sum(s.debts, (d) => Math.max(d.startBalance, d.balance));
  let freedom = null;
  if (usable) {
    for (const [id, index] of Object.entries(usable.payoffMonth)) {
      const d = open.find((x) => x.id === Number(id));
      const date = D.payDate(D.ymAdd(ym, index), d ? d.paymentDay : 1);
      if (freedom === null || date > freedom) freedom = date;
    }
  }
  return {
    today, ym, all: s.debts, open, payments: s.payments, extra: s.debtSettings.extra, planDebts, plans, recommendation,
    activeStrategy: active, strategyChosen: !!chosen, activePlan, debts: views, total, startTotal, freedomDate: freedom,
    progress: startTotal <= 0 ? 0 : clamp(1 - total / startTotal, 0, 1), hasDebts: open.length > 0,
    /** В бюджете месяца: обязательные платежи открытых долгов плюс доплата. */
    monthly: open.length ? sum(open, (d) => d.minPayment) + s.debtSettings.extra : 0,
    minPayments: sum(open, (d) => d.minPayment),
  };
}

function budgetOf(s, ym, debtsMonthly) {
  const b = s.budgets[ym] || { income: 0, cats: {} };
  const spent = {};
  for (const e of s.expenses) if (e.month === ym) spent[e.catId] = (spent[e.catId] || 0) + e.amount;
  const lines = s.cats.filter((c) => !c.archived || b.cats[c.id] > 0 || spent[c.id] > 0).map((c) => {
    const planned = b.cats[c.id] || 0, sp = spent[c.id] || 0;
    return { category: c, planned, spent: sp, left: planned - sp, over: (planned > 0 && sp > planned) || (planned === 0 && sp > 0) };
  });
  const planned = sum(lines, (l) => l.planned);
  return {
    ym, income: b.income || 0, lines, debts: debtsMonthly, planned, spent: sum(lines, (l) => l.spent),
    unassigned: spending.unassigned(b.income || 0, planned, debtsMonthly), isEmpty: !(b.income > 0) && planned === 0,
  };
}

function deriveSpending(s, today, debtsMonthly) {
  const ym = D.ym(today);
  const budget = budgetOf(s, ym, debtsMonthly);
  const flex = budget.lines.filter((l) => !l.category.fixed);
  const flexIds = new Set(flex.map((l) => l.category.id));
  const todays = s.expenses.filter((e) => e.day === today);
  const daysLeft = D.monthLength(ym) - D.parts(today).d + 1;
  const subs = s.subs.map((x) => {
    const thisMonth = D.payDate(ym, x.chargeDay);
    const charged = x.chargedMonth === ym;
    return { sub: x, nextCharge: charged ? D.payDate(D.ymAdd(ym, 1), x.chargeDay) : thisMonth, usedThisMonth: x.usedMonth === ym, chargeDue: !charged && thisMonth <= today };
  });
  const found = spending.findLeaks(
    today, s.cats,
    s.expenses.map((e) => ({ amount: e.amount, catId: e.catId, day: e.day, note: e.note, impulsive: e.impulsive })),
    s.subs.map((x) => ({ id: x.id, name: x.name, monthly: x.amount, usedThisMonth: x.usedMonth === ym, isNew: x.createdMonth === ym })),
  ).map((leak) => {
    const note = s.leakNotes[leak.key];
    const difficulty = note && note.difficulty >= 1 && note.difficulty <= 3 ? note.difficulty : leak.difficulty;
    const impact = note && note.impact >= 1 && note.impact <= 3 ? note.impact : 2;
    const score = spending.leakScore(leak.saveMonth, difficulty, impact);
    // закрытая утечка возвращается, если в следующем месяце правило сработало снова
    const status = note && (note.status === 'KEEP' || (note.status === 'DONE' && note.statusMonth === ym)) ? note.status : 'OPEN';
    return { leak, difficulty, impact, score, priority: spending.leakPriority(score), status };
  }).sort((a, b) => b.score - a.score);
  const start = s.plan.length ? s.plan[0].startDay : null;
  const leaks = found.filter((l) => l.status === 'OPEN');
  return {
    today, ym, categories: s.cats, active: s.cats.filter((c) => !c.archived), expenses: [...s.expenses].sort((a, b) => b.day - a.day || b.id - a.id),
    budget, nextBudget: budgetOf(s, D.ymAdd(ym, 1), debtsMonthly),
    flexPlanned: sum(flex, (l) => l.planned),
    leftToday: spending.leftToday(sum(flex, (l) => l.planned), sum(flex, (l) => l.spent), sum(todays.filter((e) => flexIds.has(e.catId)), (e) => e.amount), daysLeft),
    spentToday: sum(todays, (e) => e.amount), daysLeft, subs, subsMonthly: sum(s.subs, (x) => x.amount),
    leaks, closedLeaks: found.filter((l) => l.status !== 'OPEN'), leaksMonthly: sum(leaks, (l) => l.leak.saveMonth),
    plan: s.plan, planWeek: start == null ? 0 : clamp(div(today - start, 7) + 1, 1, 5),
    category: (id) => s.cats.find((c) => c.id === id) || null,
  };
}

function deriveSaving(s, today, incomeAuto, expensesAuto, debts) {
  const st = s.save;
  const inc = st.manualIncome ?? incomeAuto, exp = st.manualExpenses ?? expensesAuto;
  const done = s.ops.filter((o) => !o.pending);
  const total = sum(done, (o) => o.amount);
  const goals = savings.allocate(total, exp, st.cushionMonths, debts.total, debts.startTotal, s.goals);
  const ym = D.ym(today);
  const pending = s.ops.filter((o) => o.pending);
  const days = savings.parseDays(st.notifyDays);
  const monthly = savings.contribution(inc, st.percent, st.extraMonthly);
  return {
    today, settings: st, percent: st.percent, total, income: inc, incomeAuto, expenses: exp, expensesAuto, goals,
    stage: goals.find((g) => !g.done) || null, monthly,
    savedThisMonth: sum(done.filter((o) => o.month === ym && o.amount > 0), (o) => o.amount),
    growthHalf: savings.growthHalf(st.baseIncome, inc),
    raiseDue: st.percentSince > 0 && savings.raiseDue(st.percentSince, today, st.percent),
    pending, history: [...done].sort((a, b) => b.createdAt - a.createdAt || b.id - a.id), days,
    monthsOfLife: exp > 0 ? total / exp : null,
    withdrawable: Math.max(0, total + sum(pending, (o) => o.amount)),
    reminderAmount: days.length ? div(div(monthly, days.length), 100) * 100 : monthly,
    /** Сегодня одно из выбранных чисел месяца: пора отложить. */
    reminderToday: days.includes(Math.min(D.parts(today).d, 31)) || (days.some((d) => d > D.monthLength(ym)) && D.parts(today).d === D.monthLength(ym)),
  };
}

function weekFacts(s, start, today) {
  const end = start + 6;
  const week = s.game.events.filter((e) => e.day >= start && e.day <= end);
  return {
    closedDays: week.filter((e) => e.kind === 'DAY_CLOSED').length,
    impulsive: s.expenses.filter((e) => e.impulsive && e.day >= start && e.day <= end).length,
    savings: week.filter((e) => e.kind === 'SAVING').length,
    talks: week.filter((e) => e.kind === 'IDEA_TEST' || e.kind === 'NEGOTIATION').length,
    over: today > end,
  };
}
const dayKinds = (s, day) => new Set(s.game.events.filter((e) => e.day === day).map((e) => e.kind));
const tipActed = (s, day) => Object.values(s.game.tips).some((t) => t.day === day && t.status !== 'SHOWN');

/** Всё, что нужно экранам, из текущего состояния. */
export function derive(s, today) {
  const summary = income.summary(s.sources);
  const debts = deriveDebts(s, today);
  const spend = deriveSpending(s, today, debts.monthly);
  const saving = deriveSaving(s, today, summary.total, spend.budget.planned + debts.minPayments, debts);
  const received30 = {};
  for (const r of s.receipts) if (r.day > today - 30) received30[r.sourceId] = (received30[r.sourceId] || 0) + r.amount;
  const funnelIdeas = s.funnel.filter((f) => f.sourceId == null);

  const activeIdeas = s.val.ideas.filter((i) => i.sourceId == null);
  const winner = activeIdeas.find((i) => i.id === s.val.winnerId) || null;
  const taken = new Set(s.val.ideas.map((i) => i.funnelId).filter((x) => x != null));
  const val = {
    ideas: s.val.ideas, active: activeIdeas, weights: s.val.weights, ranking: validator.rank(activeIdeas, s.val.weights),
    talks: [...s.val.talks].sort((a, b) => b.day - a.day || b.id - a.id), winner,
    tasks: winner ? s.val.tasks.filter((t) => t.ideaId === winner.id) : [],
    planWeek: !winner || !s.val.planStart ? 0 : clamp(div(today - s.val.planStart, 7) + 1, 1, 5),
    importable: funnelIdeas.filter((f) => !taken.has(f.id)), canAdd: activeIdeas.length < validator.MAX_IDEAS,
  };
  val.tasksDone = val.tasks.filter((t) => t.done).length;

  const stage = game.stage({
    debtTotal: debts.total, savings: saving.total, monthlyExpenses: saving.expenses,
    earningSources: s.sources.filter((x) => x.monthly > 0).length,
    passiveIncome: sum(s.sources.filter((x) => income.PASSIVE_TYPES.includes(x.type)), (x) => x.monthly),
  });
  const conds = new Set();
  if (s.expenses.some((e) => e.impulsive && today - e.day >= 0 && today - e.day <= 3)) conds.add('IMPULSE');
  if (spend.leaks.some((l) => l.leak.kind === 'GROWTH')) conds.add('EXPENSE_GROWTH');
  if (spend.leaks.some((l) => l.leak.kind === 'FEES')) conds.add('BANK_FEE');
  if (saving.monthly > 0 && saving.savedThisMonth === 0 && D.parts(today).d >= 15) conds.add('MISSED_SAVE');
  if (saving.growthHalf > 0) conds.add('INCOME_GROWTH');
  if (s.debts.some((d) => d.closed)) conds.add('DEBT_CLOSED');
  if (activeIdeas.some((i) => i.updatedDay > 0 && today - i.updatedDay > 14)) conds.add('IDEA_STALE');
  if (activeIdeas.some((i) => i.scores[validator.CRIT.RISK] >= 1 && i.scores[validator.CRIT.RISK] <= 2)) conds.add('IDEA_HIGH_RISK');
  if (activeIdeas.some((i) => i.scores[validator.CRIT.COMPETITION] >= 1 && i.scores[validator.CRIT.COMPETITION] <= 2)) conds.add('CROWDED');
  if (s.sources.some((x) => x.hoursWeek >= 30)) conds.add('SOURCE_HOURS');

  const xp = sum(s.game.events, (e) => e.xp);
  const ym = D.ym(today);
  const g = {
    xp, level: game.level(xp), stage, conds,
    quests: game.quests(today, dayKinds(s, today), tipActed(s, today)),
    boss: game.boss(game.weekStart(today), weekFacts(s, game.weekStart(today), today)),
    dayClosed: s.game.events.some((e) => e.day === today && e.kind === 'DAY_CLOSED'),
    xpToday: sum(s.game.events.filter((e) => e.day === today), (e) => e.xp),
    recent: [...s.game.events].sort((a, b) => b.id - a.id).slice(0, 12),
    lesson: (id) => s.game.lessons[id] || { ideas: false, task: false, read: false },
    lessonsDone: Object.values(s.game.lessons).filter((l) => l.ideas).length,
    booksRead: Object.values(s.game.lessons).filter((l) => l.read).length,
    tip: (place) => knowledge.pick(place, conds, stage.number, s.game.tips, today),
    review: s.game.reviews[ym] || null,
    oldReviews: Object.entries(s.game.reviews).filter(([m]) => Number(m) !== ym).sort((a, b) => b[0] - a[0]).map(([m, r]) => ({ ym: Number(m), ...r })),
  };

  const activeProfile = s.nego.profiles.find((p) => p.id === s.nego.active) || s.nego.profiles[0] || null;
  return {
    today, s, summary, received30, funnelIdeas, funnelOrder: income.funnelOrder(funnelIdeas),
    roadmapMonths: Array.from({ length: 12 }, (_, i) => D.ymAdd(s.settings.roadmapStart || D.ym(today), i)),
    debts, spend, saving, val, game: g,
    nego: {
      profiles: s.nego.profiles, active: activeProfile, offers: s.nego.offers,
      log: [...s.nego.log].sort((a, b) => b.day - a.day || b.id - a.id),
      share: nego.successShare(s.nego.log), gap: activeProfile ? Math.max(0, activeProfile.target - activeProfile.current) : 0,
    },
  };
}

// ---------- хранилище и действия ----------

export function createStore({ storage, today = () => D.today(), now = () => Date.now() } = {}) {
  let s;
  const listeners = new Set();
  const raw = storage ? storage.getItem(KEY) : null;
  try { s = raw ? JSON.parse(raw) : null; } catch { s = null; }
  if (!s || typeof s !== 'object' || !Array.isArray(s.sources)) s = freshState(today());
  // данные из более ранней сборки: недостающие разделы берутся из чистого состояния
  s = { ...freshState(today()), ...s };

  const persist = () => { if (storage) storage.setItem(KEY, JSON.stringify(s)); };
  const commit = () => { persist(); listeners.forEach((f) => f()); };
  const id = () => ++s.seq;
  const ymToday = () => D.ym(today());
  const find = (list, x) => list.find((i) => i.id === x);
  const remove = (list, x) => { const i = list.findIndex((it) => it.id === x); if (i >= 0) list.splice(i, 1); };

  // ----- игра -----
  function award(kind, key, settle = true) {
    if (!s.game.events.some((e) => e.key === key)) s.game.events.push({ id: id(), kind, key, xp: game.xpOf(kind), day: today() });
    if (settle) settleGame();
  }
  const unaward = (key) => { s.game.events = s.game.events.filter((e) => e.key !== key); };
  /** Выполненные квесты дня и побеждённый босс недели (текущей и прошлой) получают награду. */
  function settleGame() {
    const day = today();
    for (const q of game.quests(day, dayKinds(s, day), tipActed(s, day))) if (q.done) award('QUEST', `quest:${q.id}:${day}`, false);
    const week = game.weekStart(day);
    for (const start of [week, week - 7]) if (game.boss(start, weekFacts(s, start, day)).defeated) award('BOSS', `boss:${start}`, false);
  }
  settleGame();
  persist();

  const api = {
    get state() { return s; },
    derived: () => derive(s, today()),
    subscribe: (f) => { listeners.add(f); return () => listeners.delete(f); },
    today, now,

    // ----- доходы -----
    saveSource(src) {
      const clean = { type: 'SERVICES', monthly: 0, hoursWeek: 0, stability: 0, positioning: '', parts: [0, 0, 0, 0, 0], ...src, name: (src.name || '').trim() };
      if (clean.id) Object.assign(find(s.sources, clean.id), clean); else { clean.id = id(); s.sources.push(clean); }
      commit(); return clean.id;
    },
    updateSource(srcId, change) { const x = find(s.sources, srcId); if (x) { Object.assign(x, change(x)); commit(); } },
    deleteSource(srcId) { remove(s.sources, srcId); s.receipts = s.receipts.filter((r) => r.sourceId !== srcId); commit(); },
    addReceipt(sourceId, amount, day, repeatClient, split) {
      const parts = split && income.splitValid(split) ? income.split(amount, split) : null;
      const r = { id: id(), sourceId, amount, day, repeatClient: !!repeatClient, split: !!parts, ...(parts || { profit: 0, owner: 0, tax: 0, opex: 0 }), createdAt: now() };
      s.receipts.push(r); commit(); return r;
    },
    deleteReceipt(rid) { remove(s.receipts, rid); commit(); },
    setSplit(split) { if (income.splitValid(split)) { s.settings.split = split; commit(); } },
    /** @returns false, если воронка уже заполнена */
    saveFunnel(item) {
      if (!item.id && s.funnel.filter((f) => f.sourceId == null).length >= MAX_FUNNEL) return false;
      const clean = { type: 'SERVICES', difficulty: 3, startCost: 0, daysToIncome: 30, risk: 3, scalability: 3, status: 'IDEA', sourceId: null, ...item, name: (item.name || '').trim() };
      if (clean.id) Object.assign(find(s.funnel, clean.id), clean); else { clean.id = id(); s.funnel.push(clean); }
      commit(); return true;
    },
    deleteFunnel(fid) { remove(s.funnel, fid); commit(); },
    /** Идея дошла до денег: из неё создаётся источник дохода. */
    promoteFunnel(fid) {
      const f = find(s.funnel, fid); if (!f) return 0;
      const sid = api.saveSource({ name: f.name, type: f.type });
      f.status = 'EARNING'; f.sourceId = sid; commit(); return sid;
    },
    addStep(month, text) { s.steps.push({ id: id(), month, text: text.trim(), done: false }); commit(); },
    toggleStep(sid) { const x = find(s.steps, sid); if (x) { x.done = !x.done; commit(); } },
    deleteStep(sid) { remove(s.steps, sid); commit(); },

    // ----- долги -----
    setExtra(extra) { s.debtSettings.extra = Math.max(0, extra); commit(); },
    setStrategy(strategy) { s.debtSettings.strategy = strategy; commit(); },
    /** paidThisMonth: платёж за текущий месяц уже внесён до начала учёта. */
    saveDebt(d, paidThisMonth) {
      const month = ymToday();
      const skip = paidThisMonth ? month : d.skipMonth === month ? null : d.skipMonth ?? null;
      const clean = { kind: 'LOAN', graceFromDay: null, graceUntilDay: null, graceRetro: false, ...d, name: (d.name || '').trim(), skipMonth: skip, closed: d.balance <= 0 };
      if (clean.id) {
        const old = find(s.debts, clean.id);
        clean.startBalance = Math.max(old.startBalance || 0, clean.balance);
        Object.assign(old, clean);
      } else { clean.id = id(); clean.startBalance = clean.balance; s.debts.push(clean); }
      commit(); return clean.id;
    },
    deleteDebt(did) {
      s.payments.filter((p) => p.debtId === did).forEach((p) => unaward(`debt:${p.id}`));
      s.payments = s.payments.filter((p) => p.debtId !== did); remove(s.debts, did); commit();
    },
    /** Платёж. Проценты за месяц начисляются один раз, с первым платежом месяца; в льготный период их нет. */
    payDebt(did, amount) {
      const d = find(s.debts, did); if (!d || amount <= 0) return null;
      const day = today(), month = D.ym(day);
      const first = !s.payments.some((p) => p.debtId === did && p.month === month) && d.skipMonth !== month;
      const inGrace = d.graceUntilDay != null && day <= d.graceUntilDay;
      const interest = first && !inGrace ? debt.monthlyInterest(d.balance, d.ratePct) : 0;
      d.balance = Math.max(0, d.balance + interest - amount);
      d.closed = d.balance === 0;
      const p = { id: id(), debtId: did, amount, interest, day, month, createdAt: now() };
      s.payments.push(p);
      // закрытый долг отдаёт свой платёж в доплату: деньги продолжают гасить следующий долг
      if (d.closed) s.debtSettings.extra += d.minPayment;
      award('DEBT_PAYMENT', `debt:${p.id}`);
      commit(); return { payment: p, debtClosed: d.closed };
    },
    undoPayment(pid) {
      const p = find(s.payments, pid); if (!p) return;
      const d = find(s.debts, p.debtId);
      if (d) {
        const wasClosed = d.closed;
        d.balance = Math.max(0, d.balance - p.interest + p.amount);
        d.closed = d.balance === 0;
        if (wasClosed && !d.closed) s.debtSettings.extra = Math.max(0, s.debtSettings.extra - d.minPayment);
      }
      remove(s.payments, pid); unaward(`debt:${pid}`); commit();
    },

    // ----- расходы -----
    addExpense(amount, catId, day, note, impulsive, optional) {
      const e = { id: id(), amount, catId, day, month: D.ym(day), note: (note || '').trim(), impulsive: !!impulsive, optional: !!optional, createdAt: now() };
      s.expenses.push(e); commit(); return e.id;
    },
    deleteExpense(eid) { remove(s.expenses, eid); commit(); },
    saveCategory(c, month, amount) {
      const clean = { role: 'NONE', fixed: false, enjoy: false, archived: false, ...c, name: (c.name || '').trim() };
      if (clean.id) Object.assign(find(s.cats, clean.id), clean); else { clean.id = id(); s.cats.push(clean); }
      if (amount != null && month) api.setBudget(month, clean.id, amount, false);
      commit(); return clean.id;
    },
    setBudget(month, catId, amount, doCommit = true) {
      s.budgets[month] ||= { income: 0, cats: {} };
      s.budgets[month].cats[catId] = Math.max(0, amount);
      if (doCommit) commit();
    },
    setBudgetIncome(month, value) { s.budgets[month] ||= { income: 0, cats: {} }; s.budgets[month].income = Math.max(0, value); commit(); },
    copyBudget(from, to) {
      s.budgets[to] ||= { income: 0, cats: {} };
      s.budgets[to].cats = { ...(s.budgets[from]?.cats || {}) }; commit();
    },
    saveSub(x) {
      const month = ymToday();
      if (x.id) Object.assign(find(s.subs, x.id), x);
      else {
        // день списания в этом месяце уже прошёл: считаем, что оно было до начала учёта
        const passed = D.payDate(month, x.chargeDay) < today();
        s.subs.push({ ...x, id: id(), name: x.name.trim(), createdMonth: month, usedMonth: month, chargedMonth: passed ? month : 0 });
      }
      commit();
    },
    deleteSub(sid) { remove(s.subs, sid); commit(); },
    markSubUsed(sid, used) { const x = find(s.subs, sid); if (x) { x.usedMonth = used ? ymToday() : 0; commit(); } },
    /** Внести списание подписки в траты: в категорию подписок, а если её нет, в первую активную. */
    chargeSub(sid) {
      const x = find(s.subs, sid); const cats = s.cats.filter((c) => !c.archived);
      const cat = cats.find((c) => c.role === 'SUBS') || cats[0];
      if (!x || !cat) return false;
      x.chargedMonth = ymToday();
      api.addExpense(x.amount, cat.id, today(), x.name, false, false);
      return true;
    },
    rateLeak(key, difficulty, impact) {
      s.leakNotes[key] = { status: 'OPEN', statusMonth: 0, ...(s.leakNotes[key] || {}), difficulty: clamp(difficulty, 1, 3), impact: clamp(impact, 1, 3) };
      commit();
    },
    setLeakStatus(key, status) {
      const month = ymToday();
      s.leakNotes[key] = { difficulty: 0, impact: 2, ...(s.leakNotes[key] || {}), status, statusMonth: month };
      if (status === 'DONE') award('LEAK_CLOSED', `leak:${key}:${month}`); else unaward(`leak:${key}:${month}`);
      commit();
    },
    buildPlan(steps) { const start = today(); s.plan = steps.map((p) => ({ id: id(), ...p, done: false, startDay: start })); commit(); },
    togglePlanStep(pid) { const x = find(s.plan, pid); if (x) { x.done = !x.done; commit(); } },
    closeDay() { award('DAY_CLOSED', `day:${today()}`); commit(); },

    // ----- накопления -----
    deposit(amount, reason = '') {
      if (amount <= 0) return 0;
      const day = today();
      const op = { id: id(), amount, day, month: D.ym(day), reason: reason.trim(), pending: false, availableAt: 0, createdAt: now() };
      s.ops.push(op); award('SAVING', `save:${op.id}`); commit(); return op.id;
    },
    /** Заявка на снятие: причина обязательна, подтвердить можно через 24 часа. */
    requestWithdraw(amount, reason) {
      const free = sum(s.ops, (o) => o.amount);
      if (amount <= 0 || amount > free || (reason || '').trim().length < 3) return false;
      const day = today();
      s.ops.push({ id: id(), amount: -amount, day, month: D.ym(day), reason: reason.trim(), pending: true, availableAt: now() + savings.WITHDRAW_PAUSE_MS, createdAt: now() });
      commit(); return true;
    },
    confirmWithdraw(oid) {
      const op = find(s.ops, oid);
      if (!op || !op.pending || !savings.withdrawReady(op.availableAt, now())) return false;
      const day = today();
      Object.assign(op, { pending: false, day, month: D.ym(day), createdAt: now() }); commit(); return true;
    },
    deleteOp(oid) { remove(s.ops, oid); unaward(`save:${oid}`); commit(); },
    setPercent(p) { s.save.percent = clamp(p, 1, 90); s.save.percentSince = today(); commit(); },
    snoozeRaise() { s.save.percentSince = today(); commit(); },
    setSaveInputs(manualIncome, manualExpenses, cushionMonths) { Object.assign(s.save, { manualIncome, manualExpenses, cushionMonths: clamp(cushionMonths, 3, 6) }); commit(); },
    setNotifyDays(days) { s.save.notifyDays = days.join(','); commit(); },
    /** Запомнить уровень дохода; addHalf > 0: половина прироста добавляется к взносу. */
    setIncomeBase(value, addHalf = 0) { s.save.baseIncome = value; s.save.extraMonthly += Math.max(0, addHalf); commit(); },
    saveGoal(g) {
      if (g.id) Object.assign(find(s.goals, g.id), { name: g.name.trim(), target: g.target });
      else s.goals.push({ id: id(), kind: 'CUSTOM', name: g.name.trim(), target: g.target });
      commit();
    },
    deleteGoal(gid) { const g = find(s.goals, gid); if (g && g.kind === 'CUSTOM') { remove(s.goals, gid); commit(); } },
    moveGoal(gid, up) {
      const i = s.goals.findIndex((g) => g.id === gid), j = up ? i - 1 : i + 1;
      if (i < 0 || j < 0 || j >= s.goals.length) return;
      const [g] = s.goals.splice(i, 1); s.goals.splice(j, 0, g); commit();
    },

    // ----- переговоры -----
    saveProfile(p) {
      const clean = { kind: 'CLIENT', experience: '', counterpart: '', current: 0, target: 0, argument: '', alt: [], lastTraining: 0, ...p, role: (p.role || '').trim() };
      if (clean.id) Object.assign(find(s.nego.profiles, clean.id), clean); else { clean.id = id(); s.nego.profiles.push(clean); }
      s.nego.active = clean.id; commit(); return clean.id;
    },
    deleteProfile(pid) { remove(s.nego.profiles, pid); commit(); },
    selectProfile(pid) { s.nego.active = pid; commit(); },
    toggleAlternative(pid, index) {
      const p = find(s.nego.profiles, pid); if (!p) return;
      p.alt = p.alt.includes(index) ? p.alt.filter((x) => x !== index) : [...p.alt, index]; commit();
    },
    markTrained(pid) { const p = find(s.nego.profiles, pid); if (p) { p.lastTraining = today(); commit(); } },
    saveOffer(o) {
      if (o.id) Object.assign(find(s.nego.offers, o.id), o); else { o = { ...o, id: id() }; s.nego.offers.push(o); }
      commit(); return o.id;
    },
    deleteOffer(oid) { remove(s.nego.offers, oid); commit(); },
    addLog(who, asked, got, day, note) {
      const e = { id: id(), who: who.trim(), asked, got, day, note: (note || '').trim() };
      s.nego.log.push(e); award('NEGOTIATION', `nego:${e.id}`); commit(); return e.id;
    },
    deleteLog(lid) { remove(s.nego.log, lid); unaward(`nego:${lid}`); commit(); },

    // ----- идеи -----
    /** @returns id идеи или 0, если в работе уже пять идей */
    addIdea(name, more = {}) {
      if (s.val.ideas.filter((i) => i.sourceId == null).length >= validator.MAX_IDEAS) return 0;
      const idea = { id: id(), name: name.trim(), scores: new Array(8).fill(0), assumption: '', test: '', prepay: 0, meeting: 0, referral: 0, funnelId: null, sourceId: null, updatedDay: today(), ...more };
      s.val.ideas.push(idea); commit(); return idea.id;
    },
    updateIdea(iid, change) { const i = find(s.val.ideas, iid); if (i) { Object.assign(i, change(i), { updatedDay: today() }); commit(); } },
    /** Повторное нажатие на ту же оценку снимает её. */
    setIdeaScore(iid, index, value) {
      api.updateIdea(iid, (i) => { const scores = [...i.scores]; scores[index] = scores[index] === value ? 0 : value; return { scores }; });
    },
    deleteIdea(iid) {
      s.val.talks.filter((t) => t.ideaId === iid).forEach((t) => unaward(`talk:${t.id}`));
      s.val.talks = s.val.talks.filter((t) => t.ideaId !== iid);
      s.val.tasks = s.val.tasks.filter((t) => t.ideaId !== iid);
      remove(s.val.ideas, iid);
      if (s.val.winnerId === iid) { s.val.winnerId = 0; s.val.planStart = 0; }
      commit();
    },
    /** Взять идею из воронки «Доходов»: сложность, риск и масштабируемость переносятся. */
    importFromFunnel(fid) {
      const f = find(s.funnel, fid); if (!f) return 0;
      const scores = new Array(8).fill(0);
      scores[validator.CRIT.EASE] = clamp(6 - f.difficulty, 1, 5);
      scores[validator.CRIT.SCALE] = clamp(f.scalability, 1, 5);
      scores[validator.CRIT.RISK] = clamp(6 - f.risk, 1, 5);
      return api.addIdea(f.name, { scores, funnelId: f.id });
    },
    setWeights(w) { s.val.weights = w.map((x) => clamp(x, 1, 5)); commit(); },
    /** Победитель получает план запуска на 30 дней, прежний план заменяется. */
    chooseWinner(iid) {
      const i = find(s.val.ideas, iid); if (!i) return;
      s.val.winnerId = iid; s.val.planStart = today();
      s.val.tasks = validator.launchPlan(i.name, i.test).map((t) => ({ id: id(), ideaId: iid, ...t, done: false }));
      commit();
    },
    toggleTask(tid) { const t = find(s.val.tasks, tid); if (t) { t.done = !t.done; commit(); } },
    addTask(iid, week, text) { s.val.tasks.push({ id: id(), ideaId: iid, week: clamp(week, 1, 4), text: text.trim(), done: false }); commit(); },
    deleteTask(tid) { remove(s.val.tasks, tid); commit(); },
    addTalk(iid, who, learned) {
      const t = { id: id(), ideaId: iid, day: today(), who: who.trim(), learned: learned.trim() };
      s.val.talks.push(t);
      const i = find(s.val.ideas, iid); if (i) i.updatedDay = today();
      award('IDEA_TEST', `talk:${t.id}`); commit(); return t.id;
    },
    deleteTalk(tid) { remove(s.val.talks, tid); unaward(`talk:${tid}`); commit(); },
    /** После первой продажи идея становится источником дохода. */
    promoteIdea(iid) {
      const i = find(s.val.ideas, iid); if (!i) return 0;
      if (i.sourceId != null) return i.sourceId;
      i.sourceId = api.saveSource({ name: i.name, type: 'SERVICES' });
      if (s.val.winnerId === iid) { s.val.winnerId = 0; s.val.planStart = 0; }
      const f = i.funnelId != null ? find(s.funnel, i.funnelId) : null;
      if (f) { f.status = 'EARNING'; f.sourceId = i.sourceId; }
      commit(); return i.sourceId;
    },

    // ----- обучение и советы -----
    /** part: ideas, task или read */
    markLesson(bookId, part) {
      s.game.lessons[bookId] = { ideas: false, task: false, read: false, ...(s.game.lessons[bookId] || {}), [part]: true };
      award({ ideas: 'LESSON', task: 'LESSON_TASK', read: 'BOOK_READ' }[part], `${part}:${bookId}`); commit();
    },
    /** Карточка показана: занимает одно из двух мест дня. Экран при этом не перерисовывается. */
    tipShown(cardId) {
      const day = today(), mine = s.game.tips[cardId];
      if (mine && (mine.day === day || mine.status === 'APPLIED' || mine.status === 'NEVER')) return;
      if (Object.values(s.game.tips).filter((t) => t.day === day).length >= knowledge.MAX_PER_DAY) return;
      s.game.tips[cardId] = { status: 'SHOWN', day }; persist();
    },
    /** status: APPLIED, LATER или NEVER */
    tipAnswer(cardId, status) {
      s.game.tips[cardId] = { status, day: today() };
      if (status === 'APPLIED') award('TIP_APPLIED', `tip:${cardId}`); else settleGame();
      commit();
    },
    saveReview(answers) {
      const ym = ymToday();
      s.game.reviews[ym] = { answers: answers.map((a) => (a || '').trim()), day: today() };
      if (answers.filter((a) => (a || '').trim()).length >= 5) award('REVIEW', `review:${ym}`);
      commit();
    },
    settle() { settleGame(); commit(); },

    // ----- резервная копия -----
    exportJson(appVersion = '') {
      return JSON.stringify({ format: FORMAT, version: VERSION, app: appVersion, created: now(), data: s }, null, 1);
    },
    /** Восстановление заменяет текущие данные. PIN этого телефона остаётся как был. */
    importJson(text) {
      let root;
      try { root = JSON.parse(text); } catch { return { ok: false, message: 'Это не файл резервной копии' }; }
      if (!root || root.format !== FORMAT || !root.data || !Array.isArray(root.data.sources)) {
        return { ok: false, message: 'Это не файл резервной копии веб-версии «Ступеней»' };
      }
      if ((root.version || 0) > VERSION) return { ok: false, message: 'Копия сделана в более новой версии приложения: сначала обнови его' };
      s = { ...freshState(today()), ...root.data };
      settleGame(); commit();
      return { ok: true, message: 'Данные восстановлены из копии' };
    },
    expensesCsv() {
      const names = new Map(s.cats.map((c) => [c.id, c.name]));
      const cell = (t) => `"${String(t).replace(/"/g, '""')}"`;
      const rows = [...s.expenses].sort((a, b) => a.day - b.day || a.id - b.id).map((e) =>
        [D.iso(e.day), cell(names.get(e.catId) || ''), Math.round(e.amount / 100), cell(e.note), e.impulsive ? 'да' : 'нет', e.optional ? 'да' : 'нет'].join(';'));
      return '﻿Дата;Категория;Сумма;Заметка;Импульсивная;Необязательная\n' + rows.join('\n') + '\n';
    },
    /** Стереть все данные и начать заново. */
    reset() { s = freshState(today()); commit(); },
  };
  return api;
}
