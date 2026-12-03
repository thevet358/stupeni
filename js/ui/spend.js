// Режим «Расходы»: траты, бюджет месяца, подписки, утечки, план на 30 дней.
import { Money, Ru, D } from '../core.js';
import { CAT_ROLES, PRIORITY, leakPlan } from '../domain/spending.js';
import { app, go, back, render, sheet, confirmDialog, toKop, toInt, notice } from '../app.js';
import { esc, page, topBar, gap, label, text, hero, card, lv, bar, btn, small, link, chip, seg, check, field, navRow, tipSlot, keypad, digitsToKop, rubInput, icon } from '../kit.js';

const st = () => app.store.state;

function expenseRow(sp, e, act) {
  const cat = sp.category(e.catId)?.name || 'Без категории';
  const tags = [e.note ? cat : null, Ru.relativeDay(e.day, sp.today), e.impulsive ? 'импульсивная' : null, e.optional ? 'необязательная' : null].filter(Boolean).join(', ');
  const inner = `<span class="grow" style="flex:1"><span>${esc(e.note || cat)}</span><br><span class="faint">${esc(tags)}</span></span><span class="num">${esc(Money.rub(e.amount))}</span>`;
  return act ? `<button class="listrow" data-act="${act}" data-id="${e.id}">${inner}</button>` : `<div class="row" style="padding:10px 0">${inner}</div>`;
}
const catProgress = (l) => `<div style="padding-top:12px"><div class="row"><span class="grow">${esc(l.category.name)}</span><span class="num ${l.over ? 'amber' : 'dim'}">${
  esc(l.planned > 0 ? `${Money.num(l.spent)} из ${Money.rub(l.planned)}` : Money.rub(l.spent))}</span></div>${gap(6)}${bar(l.planned <= 0 ? 1 : l.spent / l.planned, 's' + (l.over ? ' amber' : ''))}</div>`;

function categorySheet(line, month) {
  const c = line?.category;
  sheet({
    title: c ? 'Категория' : 'Новая категория',
    body: field('name', 'Название', c?.name || '', { max: 30 }) + field('amount', 'Сумма на месяц', rubInput(line?.planned || 0), { kind: 'money', suffix: '₽' }) +
      label('Что это за траты') + `<div class="seg" data-name="role" data-value="${c?.role || 'NONE'}" style="flex-wrap:wrap">` +
      Object.entries(CAT_ROLES).map(([v, t]) => `<button type="button" data-v="${v}" class="${v === (c?.role || 'NONE') ? 'on' : ''}" style="flex:1 1 30%">${t}</button>`).join('') + '</div>' +
      check('Постоянный платёж', !!c?.fixed, { name: 'fixed', hint: 'Не делится по дням: жильё, связь, подписки' }) +
      check('Трачу с удовольствием', !!c?.enjoy, { name: 'enjoy', hint: 'Утечки в этой категории не ищутся' }),
    valid: (f) => !!f('name'),
    onConfirm: (f) => app.store.saveCategory({ ...(c || {}), name: f('name'), role: f('role'), fixed: f('fixed'), enjoy: f('enjoy'), archived: false }, month, toKop(f('amount'))),
    extra: c ? { text: 'Убрать в архив', run: () => app.store.saveCategory({ ...c, archived: true }, month, 0) } : null,
  });
}
function subSheet(x) {
  sheet({
    title: x ? 'Подписка' : 'Новая подписка', focus: !x,
    body: field('name', 'Название подписки', x?.name || '', { max: 30 }) + field('amount', 'Списание в месяц', rubInput(x?.amount || 0), { kind: 'money', suffix: '₽' }) +
      field('day', 'День списания', x ? String(x.chargeDay) : '', { kind: 'int', suffix: 'число месяца', max: 2 }),
    valid: (f) => !!f('name') && toKop(f('amount')) > 0 && toInt(f('day')) >= 1 && toInt(f('day')) <= 31,
    onConfirm: (f) => app.store.saveSub({ ...(x || {}), name: f('name'), amount: toKop(f('amount')), chargeDay: toInt(f('day')) }),
    extra: x ? { text: 'Удалить подписку', run: () => app.store.deleteSub(x.id) } : null,
  });
}

export const routes = {
  spend(d) {
    const sp = d.spend, b = sp.budget, month = Ru.monthName(sp.ym);
    let h;
    if (sp.flexPlanned > 0) {
      h = text('Можно потратить сегодня') + hero(Money.rub(sp.leftToday), sp.leftToday < 0 ? 'amber' : '') +
        text((sp.leftToday < 0 ? 'Дневная сумма превышена. ' : '') + `Сегодня потрачено ${Money.rub(sp.spentToday)}. До конца месяца ${Ru.days(sp.daysLeft)}.`);
    } else {
      h = text(`Потрачено за ${month}`) + hero(Money.rub(b.spent)) + text('Задай суммы гибким категориям в бюджете, и здесь появится сумма на сегодня.');
    }
    h += gap(16) + btn('Внести трату', null, { primary: true, go: 'spend/add' }) + gap(8) +
      (d.game.dayClosed ? '<p class="green">День закрыт: все траты за сегодня внесены</p>' : btn('Все траты за сегодня внесены', 'spCloseDay'));
    const free = b.unassigned;
    h += gap(20) + card(label(`Бюджет на ${month}`) + gap(6) + `<p class="strong ${b.income > 0 && free === 0 ? 'green' : 'amber'}">${esc(
      b.income === 0 ? 'Укажи, сколько денег есть на месяц' : free > 0 ? `Без задачи: ${Money.rub(free)}` : free < 0 ? `Не хватает ${Money.rub(-free)}: назначено больше, чем есть` : 'Каждому рублю назначена задача')}</p>` +
      gap(10) + bar(b.planned <= 0 ? 0 : b.spent / b.planned) + gap(8) +
      text(`Потрачено ${Money.rub(b.spent)} из ${Money.rub(b.planned)}` + (b.debts > 0 ? `. Долги: ${Money.rub(b.debts)} в месяц` : '')) +
      (sp.daysLeft <= 7 && sp.nextBudget.isEmpty ? gap(6) + text('Пора собрать бюджет на следующий месяц', 'amber') : ''), { go: 'spend/budget', tag: 'budget' });
    const lines = b.lines.filter((l) => l.planned > 0 || l.spent > 0);
    if (lines.length) h += gap(12) + card(label('Категории') + lines.map(catProgress).join(''));
    const due = sp.subs.filter((x) => x.chargeDue).length;
    h += gap(12) + '<div class="stack">' +
      navRow('Подписки', !sp.subs.length ? 'Список пуст: добавь свои списания' : due > 0 ? `${Money.rub(sp.subsMonthly)} в месяц. Ждут отметки: ${due}` : `${Money.rub(sp.subsMonthly)} в месяц, ${sp.subs.length} шт.`, 'spend/subs', { warn: due > 0 }) +
      navRow('Утечки', sp.leaks.length ? `Найдено: ${sp.leaks.length}, до ${Money.rub(sp.leaksMonthly)} в месяц` : 'Пока не найдены', 'spend/leaks', { warn: sp.leaks.length > 0 }) +
      navRow('План на 30 дней', sp.planWeek === 0 ? 'Не собран' : sp.planWeek === 5 ? '30 дней прошли: собери новый' : `Неделя ${sp.planWeek} из 4, сделано ${sp.plan.filter((p) => p.done).length} из ${sp.plan.length}`, 'spend/plan') + '</div>';
    if (sp.expenses.length) {
      h += gap(24) + label('Последние траты') + sp.expenses.slice(0, 5).map((e) => expenseRow(sp, e)).join('') + gap(8) + btn('Все траты', null, { go: 'spend/history' });
    }
    h += tipSlot(d, 'SPENDING');
    return page(topBar('Расходы'), h);
  },

  'spend/add'(d) {
    const sp = d.spend, ui = app.ui;
    if (ui.digits === undefined) Object.assign(ui, { digits: '', catId: 0, impulsive: false, optional: false, note: '', day: sp.today });
    const amount = digitsToKop(ui.digits);
    let h = '<div style="display:flex;flex-direction:column;height:100%">' + `<div class="row"><span class="grow" style="flex:1">${hero(Money.rub(amount), amount > 0 ? '' : 'faint')}</span>${chip(Ru.relativeDay(ui.day, sp.today), false, 'spPickDay')}</div>` +
      '<div style="flex:1;overflow-y:auto">' + label('Категория') + gap(8) + '<div class="wrap">' + sp.active.map((c) => chip(c.name, c.id === ui.catId, 'spPickCat', { id: c.id })).join('') + '</div>' + gap(14) +
      '<div class="wrap">' + chip('Импульсивная', ui.impulsive, 'spFlag', { k: 'impulsive' }) + chip('Необязательная', ui.optional, 'spFlag', { k: 'optional' }) + chip(ui.note || 'Заметка', !!ui.note, 'spNote') + '</div>' + gap(12) + '</div>' + keypad() + '</div>';
    return `<div class="page">${topBar('Трата', { close: true })}<div style="flex:1;min-height:0">${h}</div><div class="foot">` +
      btn('Готово', 'spAdd', { primary: true, disabled: !(amount > 0 && ui.catId) }) + '</div></div>';
  },

  'spend/history'(d) {
    const sp = d.spend;
    if (!sp.expenses.length) return page(topBar('Все траты'), '<p class="lead dim">Трат пока нет.</p>');
    let h = text('Нажми на трату, чтобы удалить её.', 'faint'), last = null;
    for (const e of sp.expenses.slice(0, 300)) {
      if (e.day !== last) {
        const total = sp.expenses.filter((x) => x.day === e.day).reduce((a, x) => a + x.amount, 0);
        h += gap(16) + `<div class="row"><p class="label grow">${esc(Ru.weekdayDate(e.day))}</p><p class="num dim">${esc(Money.rub(total))}</p></div><hr style="margin-top:6px">`;
        last = e.day;
      }
      h += expenseRow(sp, e, 'spDelete');
    }
    return page(topBar('Все траты'), h);
  },

  'spend/budget'(d) {
    const sp = d.spend, next = app.ui.next === true;
    const b = next ? sp.nextBudget : sp.budget, free = b.unassigned;
    let h = seg('month', [['0', Ru.monthTitle(sp.budget.ym)], ['1', Ru.monthTitle(sp.nextBudget.ym)]], next ? '1' : '0', 'spBudgetMonth') + gap(16) +
      text(free < 0 ? 'Не хватает' : 'Осталось распределить') + hero(Money.rub(Math.abs(free)), free < 0 ? 'amber' : free === 0 && b.income > 0 ? 'green' : '') +
      text(b.income === 0 ? 'Сначала укажи, сколько денег есть на месяц' : free > 0 ? 'Дай этим деньгам задачу: категория, долг или накопления'
        : free < 0 ? 'Назначено больше, чем есть: уменьши категории или найди доход' : 'Каждому рублю назначена задача');
    h += gap(16) + card(`<div class="row"><span class="grow" style="flex:1">${text('Денег на месяц')}<p class="num-strong">${esc(Money.rub(b.income))}</p></span>${small('Изменить', 'spIncome', { d: { ym: b.ym } })}</div>` +
      (b.debts > 0 ? `<hr style="margin:10px 0"><div class="row"><span class="grow" style="flex:1"><span>Платежи по долгам</span><br><span class="faint">из режима «Долги», вместе с доплатой</span></span><span class="num">${esc(Money.rub(b.debts))}</span></div>` : ''));
    h += gap(20) + `<div class="row"><p class="label grow">Категории</p><p class="num dim">${esc(Money.rub(b.planned))}</p></div>`;
    if (next && b.planned === 0 && sp.budget.planned > 0) h += gap(8) + btn('Перенести суммы текущего месяца', 'spCopy');
    h += b.lines.map((l) => {
      const tags = [l.category.fixed ? 'постоянный платёж' : null, l.category.enjoy ? 'с удовольствием' : null, !next && l.spent > 0 ? `потрачено ${Money.rub(l.spent)}` : null].filter(Boolean).join(', ');
      return `<button class="listrow" data-act="spCategory" data-id="${l.category.id}" data-ym="${b.ym}"><span class="grow" style="flex:1"><span>${esc(l.category.name)}</span>` +
        (tags ? `<br><span class="${!next && l.over ? 'amber' : 'faint'}">${esc(tags)}</span>` : '') + `</span><span class="num ${l.planned > 0 ? '' : 'faint'}">${esc(Money.rub(l.planned))}</span></button>`;
    }).join('') + gap(12) + btn('Добавить категорию', 'spCategory', { d: { id: 0, ym: b.ym } });
    h += tipSlot(d, 'BUDGET');
    return page(topBar('Бюджет'), h);
  },

  'spend/subs'(d) {
    const sp = d.spend;
    let h = text('Списания в месяц') + hero(Money.rub(sp.subsMonthly)) +
      text(sp.subs.length ? `В год это ${Money.rub(sp.subsMonthly * 12)}. Отмечай, что используешь: остальное попадёт в утечки.` : 'Добавь всё, что списывается само: сервисы, связь, облака.') + gap(16) + '<div class="stack">';
    h += sp.subs.map((v) => card(`<div class="row"><p class="strong grow">${esc(v.sub.name)}</p><p class="num-strong">${esc(Money.rub(v.sub.amount))}</p></div>` +
      `<p class="${v.chargeDue ? 'amber' : 'dim'}">${esc(v.chargeDue ? `Списание ${Ru.dayMonth(v.nextCharge)}: внеси его в траты` : `Следующее списание: ${Ru.dayMonth(v.nextCharge)}`)}</p>` +
      check('Использую в этом месяце', v.usedThisMonth, { act: 'spSubUsed', d: { id: v.sub.id, on: v.usedThisMonth ? 0 : 1 } }) +
      `<div class="wrap">${v.chargeDue ? small('Внести списание', 'spSubCharge', { primary: true, d: { id: v.sub.id } }) : ''}${small('Изменить', 'spSubEdit', { d: { id: v.sub.id } })}</div>`)).join('') + '</div>' + gap(12) +
      btn('Добавить подписку', 'spSubEdit', { primary: !sp.subs.length, d: { id: 0 } });
    h += tipSlot(d, 'SUBS');
    return page(topBar('Подписки'), h);
  },

  'spend/leaks'(d) {
    const sp = d.spend;
    let h = text('Можно вернуть в месяц') + hero(Money.rub(sp.leaksMonthly), sp.leaksMonthly > 0 ? '' : 'faint') +
      text(sp.leaks.length ? `В год это ${Money.rub(sp.leaksMonthly * 12)}. Сверху те, где много денег и мало боли.`
        : 'Утечек пока не видно. Правила работают на твоих тратах: вноси их две-три недели и отмечай подписки.');
    if (sp.leaks.length) {
      h += gap(16) + (sp.planWeek >= 1 && sp.planWeek <= 4 ? btn('Открыть план на 30 дней', null, { go: 'spend/plan' }) : btn('Собрать план на 30 дней', 'spBuildPlan', { primary: true })) + gap(16) + '<div class="stack10">';
      h += sp.leaks.map((v) => card(`<div class="row"><p class="strong grow">${esc(v.leak.title)}</p><p class="strong ${v.priority === 'HIGH' ? 'amber' : v.priority === 'LOW' ? 'faint' : ''}">${PRIORITY[v.priority]}</p></div>` +
        text(v.leak.detail) + gap(8) + lv('Экономия в месяц', Money.rub(v.leak.saveMonth), { strong: true }) + lv('В год', Money.rub(v.leak.saveYear)) + gap(8) +
        text('Сложность устранения') + gap(4) + seg('d', [[1, 'Легко'], [2, 'Средне'], [3, 'Сложно']], v.difficulty, 'spRate').replace('<div class="seg"', `<div class="seg" data-leak="${esc(v.leak.key)}" data-what="difficulty" data-other="${v.impact}"`) +
        gap(10) + text('Влияние на качество жизни') + gap(4) + seg('i', [[1, 'Не замечу'], [2, 'Заметно'], [3, 'Сильно']], v.impact, 'spRate').replace('<div class="seg"', `<div class="seg" data-leak="${esc(v.leak.key)}" data-what="impact" data-other="${v.difficulty}"`) +
        gap(12) + `<div class="wrap">${small('Утечка закрыта', 'spLeakStatus', { d: { key: v.leak.key, status: 'DONE' } })}${small('Оставляю', 'spLeakStatus', { d: { key: v.leak.key, status: 'KEEP' } })}</div>`)).join('') + '</div>';
    }
    h += gap(24) + label('Трачу с удовольствием') + gap(4) + text('Отметь категории, которые сознательно не режешь. В них утечки не ищутся.') + gap(10) + '<div class="wrap">' +
      sp.active.map((c) => chip(c.name, c.enjoy, 'spEnjoy', { id: c.id })).join('') + '</div>';
    if (sp.closedLeaks.length) {
      h += gap(24) + label('Закрытые и оставленные') + sp.closedLeaks.map((v) =>
        `<div class="row" style="padding:8px 0"><span class="grow" style="flex:1"><span class="dim">${esc(v.leak.title)}</span><br><span class="${v.status === 'DONE' ? 'green' : 'faint'}">${v.status === 'DONE' ? 'закрыта' : 'оставляю осознанно'}</span></span>${small('Вернуть', 'spLeakStatus', { d: { key: v.leak.key, status: 'OPEN' } })}</div>`).join('');
    }
    h += tipSlot(d, 'LEAKS');
    return page(topBar('Утечки'), h);
  },

  'spend/plan'(d) {
    const sp = d.spend;
    if (!sp.plan.length) {
      return page(topBar('План на 30 дней'), '<p class="lead dim">Одно действие в неделю, без жёстких запретов. План собирается из найденных утечек: сначала те, где много денег и мало боли.</p>' + gap(16) + btn('Собрать план', 'spBuildPlan', { primary: true, d: { stay: 1 } }));
    }
    const done = sp.plan.filter((p) => p.done).length, over = sp.planWeek > 4;
    let h = text(over ? '30 дней прошли' : 'Идёт неделя') + hero(over ? `${done} из ${sp.plan.length}` : `${sp.planWeek} из 4`) +
      text(over ? 'Столько действий сделано. Собери новый план по свежим утечкам.' : `Сделано действий: ${done} из ${sp.plan.length}. Одно действие в неделю, без жёстких запретов.`) + gap(16) + '<div class="stack">' +
      sp.plan.map((p) => card(label(p.week === sp.planWeek ? `Неделя ${p.week}, сейчас` : `Неделя ${p.week}`) + check(p.text, p.done, { act: 'spPlanToggle', d: { id: p.id } }))).join('') + '</div>' + gap(12) + btn('Собрать заново', 'spRebuild');
    return page(topBar('План на 30 дней'), h);
  },
};

const build = () => { app.store.buildPlan(leakPlan(app.store.derived().spend.leaks.map((v) => v.leak))); notice('План на 30 дней собран'); };

export const actions = {
  spCloseDay() { app.store.closeDay(); notice('День закрыт: +10 опыта'); },
  spPickCat({ id }) { app.ui.catId = Number(id); render(); },
  spFlag({ k }) { app.ui[k] = !app.ui[k]; render(); },
  spNote() {
    sheet({
      title: 'Заметка', confirm: 'Готово', focus: true,
      body: field('note', 'На что', app.ui.note, { max: 30, hint: 'Одинаковые заметки помогают найти мелкие повторяющиеся траты: кофе, такси' }),
      onConfirm: (f) => { app.ui.note = f('note'); render(); },
    });
  },
  spPickDay() {
    sheet({
      title: 'Дата траты', confirm: 'Готово',
      body: field('day', 'День', D.iso(app.ui.day), { kind: 'date' }),
      valid: (f) => D.fromIso(f('day')) != null && D.fromIso(f('day')) <= app.store.today(),
      onConfirm: (f) => { app.ui.day = D.fromIso(f('day')); render(); },
    });
  },
  spAdd() {
    const ui = app.ui, amount = digitsToKop(ui.digits);
    if (!(amount > 0 && ui.catId) || ui.saved) return;
    ui.saved = true;
    app.store.addExpense(amount, ui.catId, ui.day, ui.note, ui.impulsive, ui.optional);
    notice(`Трата ${Money.rub(amount)} внесена`);
    back();
  },
  spDelete({ id }) {
    const e = st().expenses.find((x) => x.id === Number(id));
    confirmDialog({ title: `Удалить трату ${Money.rub(e.amount)}?`, run: () => app.store.deleteExpense(e.id) });
  },
  spBudgetMonth({ value }) { app.ui.next = value === '1'; render(); },
  spIncome({ ym }) {
    const month = Number(ym), cur = st().budgets[month]?.income || 0;
    sheet({
      title: `Денег на ${Ru.monthName(month)}`, focus: true,
      body: text('Сколько реально будет в распоряжении: остаток плюс то, что точно придёт. При нестабильном доходе бери осторожную сумму.') +
        field('income', 'Сумма на месяц', rubInput(cur), { kind: 'money', suffix: '₽' }),
      onConfirm: (f) => app.store.setBudgetIncome(month, toKop(f('income'))),
    });
  },
  spCopy() { const sp = app.store.derived().spend; app.store.copyBudget(sp.budget.ym, sp.nextBudget.ym); },
  spCategory({ id, ym }) {
    const sp = app.store.derived().spend, month = Number(ym);
    const b = month === sp.budget.ym ? sp.budget : sp.nextBudget;
    categorySheet(b.lines.find((l) => l.category.id === Number(id)) || null, month);
  },
  spSubEdit({ id }) { subSheet(st().subs.find((x) => x.id === Number(id)) || null); },
  spSubUsed({ id, on }) { app.store.markSubUsed(Number(id), on === '1'); },
  spSubCharge({ id }) { const x = st().subs.find((s) => s.id === Number(id)); if (app.store.chargeSub(x.id)) notice(`Списание «${x.name}» внесено в траты`); },
  spRate({ leak: key, what, other, value }) {
    const v = Number(value), o = Number(other);
    app.store.rateLeak(key, what === 'difficulty' ? v : o, what === 'impact' ? v : o);
  },
  spLeakStatus({ key, status }) { app.store.setLeakStatus(key, status); if (status === 'DONE') notice('Утечка закрыта: +25 опыта'); },
  spEnjoy({ id }) { const c = st().cats.find((x) => x.id === Number(id)); app.store.saveCategory({ ...c, enjoy: !c.enjoy }); },
  spBuildPlan({ stay }) { build(); if (!stay) go('spend/plan'); },
  spRebuild() { confirmDialog({ title: 'Собрать план заново?', text: 'Текущие отметки сбросятся, план начнётся с сегодняшнего дня.', confirm: 'Собрать', run: build }); },
  spPlanToggle({ id }) { app.store.togglePlanStep(Number(id)); },
};
