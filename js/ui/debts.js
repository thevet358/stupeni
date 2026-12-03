// Режим «Долги»: список, три стратегии с графиком, план по месяцам, отметка платежей.
import { Money, Ru, D } from '../core.js';
import { STRATEGIES, monthlyInterest } from '../domain/debt.js';
import { app, back, replace, sheet, confirmDialog, pageReader, toKop, toInt, toNum, notice, setHint } from '../app.js';
import { esc, page, topBar, gap, label, text, hero, card, lv, bar, btn, small, link, seg, check, field, tipSlot, chart, rubInput } from '../kit.js';

const debtOf = (id) => app.store.state.debts.find((x) => x.id === Number(id));
const nameOf = (d, id) => d.all.find((x) => x.id === id)?.name || 'Долг';

function extraSheet() {
  sheet({
    title: 'Дополнительный платёж', focus: true,
    body: text('Сколько сверх обязательных платежей уходит на долги каждый месяц. Вся сумма идёт на один долг, выбранный стратегией.') +
      field('extra', 'Сумма в месяц', rubInput(app.store.state.debtSettings.extra), { kind: 'money', suffix: '₽' }),
    onConfirm: (f) => app.store.setExtra(toKop(f('extra'))),
  });
}
function paySheet(id, planned) {
  const d = debtOf(id);
  sheet({
    title: `Платёж «${d.name}»`, confirm: 'Отметить',
    body: field('amount', 'Сумма платежа', rubInput(planned), { kind: 'money', suffix: '₽' }),
    valid: (f) => toKop(f('amount')) > 0,
    onConfirm: (f) => {
      const amount = toKop(f('amount'));
      const r = app.store.payDebt(d.id, amount);
      if (r) notice(r.debtClosed ? `Долг «${d.name}» закрыт. Его платёж ${Money.rub(d.minPayment)} теперь идёт на следующий долг` : `Платёж ${Money.rub(amount)} отмечен: +20 опыта`);
    },
  });
}

function monthRow(d, cell) {
  const view = d.debts.find((v) => v.debt.id === cell.debtId);
  const date = D.payDate(d.ym, view.debt.paymentDay);
  const overdue = date < d.today && cell.payment > 0 && !view.paidThisMonth;
  const status = cell.payment <= 0 ? 'оплачено' : view.paidThisMonth ? 'платёж внесён, осталась доплата по плану'
    : overdue ? `срок был ${Ru.dayMonth(date)}` : `до ${Ru.dayMonth(date)}` + (cell.target ? ', с доплатой' : '');
  return `<div class="row" style="padding:8px 0"><span class="grow" style="flex:1"><span>${esc(view.debt.name)}</span><br><span class="${overdue ? 'amber' : 'faint'}">${esc(status)}</span></span>` +
    `<span class="num">${esc(Money.rub(cell.payment))}</span>` + (cell.payment > 0 ? small('Отметить', 'debtPay', { primary: date <= d.today, d: { id: cell.debtId, amount: cell.payment } }) : '') + '</div>';
}

function debtCard(d, v) {
  const x = v.debt;
  let h = `<div class="row"><p class="strong grow">${esc(x.name)}</p><p class="num-strong">${esc(Money.rub(x.balance))}</p></div>` + gap(8) + bar(v.progress, 's') + gap(8) +
    text(`${Ru.percent(x.ratePct)} годовых, платёж ${Money.rub(x.minPayment)}, ${x.paymentDay}-го числа`);
  if (v.graceUntil != null) {
    h += `<p class="green">Без процентов до ${esc(Ru.dayMonth(v.graceUntil))}</p>`;
    if (v.graceNeedPerPayment != null) {
      h += text(v.gracePaymentsLeft <= 1 ? `Чтобы проценты не начислили, закрой ${Money.rub(v.graceNeedPerPayment)} до этой даты`
        : `Чтобы проценты не начислили: по ${Money.rub(v.graceNeedPerPayment)}, осталось ${v.gracePaymentsLeft} ${Ru.plural(v.gracePaymentsLeft, 'платёж', 'платежа', 'платежей')}`, 'amber');
    }
  }
  if (v.payoffDate != null) h += text(`Закроется: ${Ru.monthYear(D.ym(v.payoffDate))}`, 'faint');
  return card(h, { go: `debts/edit/${x.id}` });
}

/** Книги спорят: снежный ком против лавины на цифрах пользователя. */
function dispute(d) {
  const snow = d.plans.find((p) => p.strategy === 'SNOWBALL' && p.feasible), av = d.plans.find((p) => p.strategy === 'AVALANCHE' && p.feasible);
  if (!snow || !av || snow.firstPayoffMonth == null || av.firstPayoffMonth == null) return '';
  const diff = snow.totalInterest - av.totalInterest;
  const when = (m) => (m === 0 ? 'в этом месяце' : `через ${Ru.monthsShort(m)}`);
  return gap(16) + card(label('Книги спорят') + gap(4) +
    `<p>Рэмси, «The Total Money Makeover»: снежный ком. Первый долг закроется ${when(snow.firstPayoffMonth)}, и быстрая победа держит мотивацию.</p>` + gap(8) +
    `<p>Математика, она же лавина: сначала самая высокая ставка. Первый долг закроется ${when(av.firstPayoffMonth)}${diff > 0 ? `, переплата меньше на ${esc(Money.rub(diff))}` : ''}.</p>` + gap(8) +
    `<p class="strong dim">${diff === 0 && snow.firstPayoffMonth === av.firstPayoffMonth ? 'На твоих цифрах обе стратегии дают один результат: спор решился сам.'
      : `Цена мотивации на твоих цифрах: ${esc(Money.rub(Math.max(0, diff)))}. Решение за тобой.`}</p>`);
}

export const routes = {
  debts(d0) {
    const d = d0.debts;
    if (!d.all.length) {
      return page(topBar('Долги'), `<p class="lead dim">Добавь кредиты и кредитки. Приложение посчитает три стратегии погашения, переплату по каждой и дату, когда долгов не останется.</p>` + gap(16) +
        btn('Добавить долг', null, { primary: true, go: 'debts/edit/0' }) + tipSlot(d0, 'DEBTS'));
    }
    const plan = d.activePlan;
    let h = text('Осталось выплатить') + hero(Money.rub(d.total), d.hasDebts ? '' : 'green');
    h += text(!d.hasDebts ? 'Все долги закрыты' : !plan || !plan.feasible ? 'Платежей не хватает: проценты больше платежа, долг не уменьшается'
      : `Погашено ${Math.round(d.progress * 100)}%. Свобода: ${Ru.monthYear(D.ym(d.freedomDate))}, переплата ${Money.rub(plan.totalInterest)}`, plan && !plan.feasible ? 'amber' : 'dim');
    h += gap(8) + bar(d.progress, 'green');
    if (d.hasDebts) {
      h += gap(16) + card(label(d.strategyChosen ? 'Стратегия' : 'Стратегия не выбрана, расчёт по рекомендованной') +
        `<p class="title">${STRATEGIES[d.activeStrategy].title}</p>` + text(STRATEGIES[d.activeStrategy].short) + gap(10) +
        btn(d.strategyChosen ? 'Сравнить стратегии' : 'Сравнить и выбрать', null, { primary: !d.strategyChosen, go: 'debts/strategies' }));
      h += gap(12) + card(`<div class="row"><span class="grow" style="flex:1">${text('Доп. платёж в месяц')}<p class="num-strong">${esc(Money.rub(d.extra))}</p></span>${small('Изменить', 'debtExtra')}</div>`);
      const m0 = plan && plan.months[0];
      if (m0 && m0.index === 0) {
        h += gap(12) + card(label(`Платежи за ${Ru.monthName(d.ym)}`) + m0.cells.map((c) => monthRow(d, c)).join('') + gap(8) + btn('Весь план по месяцам', null, { go: 'debts/plan' }));
      }
    }
    const open = d.debts.filter((v) => !v.debt.closed), closed = d.debts.filter((v) => v.debt.closed);
    h += gap(24) + label('Мои долги') + gap(10) + '<div class="stack">' + open.map((v) => debtCard(d, v)).join('') + '</div>' + gap(12) + btn('Добавить долг', null, { go: 'debts/edit/0' });
    if (closed.length) {
      h += gap(24) + label('Закрытые') + closed.map((v) => `<div class="row" style="padding:8px 0"><span class="grow">${esc(v.debt.name)}</span><span class="green">закрыт</span>${small('Открыть', null, { go: `debts/edit/${v.debt.id}` })}</div>`).join('');
    }
    h += tipSlot(d0, 'DEBTS');
    return page(topBar('Долги'), h);
  },

  'debts/edit/:id'(d0, { id }) {
    const x = debtOf(id);
    const ym = D.ym(d0.today);
    const hasPayment = !!x && app.store.state.payments.some((p) => p.debtId === x.id && p.month === ym);
    const card0 = x?.kind === 'CARD';
    const graceOn = x?.graceUntilDay != null;
    let h = '<div class="stack14" data-oninput="debtFormChange">' + seg('kind', [['LOAN', 'Кредит'], ['CARD', 'Кредитка']], card0 ? 'CARD' : 'LOAN', 'debtFormChange') +
      field('name', 'Название', x?.name || '', { max: 40, hint: x ? '' : 'Например: потребительский кредит, кредитка' }) +
      field('balance', 'Остаток долга', rubInput(x?.balance || 0), { kind: 'money', suffix: '₽' }) +
      field('rate', 'Ставка', x ? Ru.decimal(x.ratePct, 2) : '', { kind: 'decimal', suffix: '% годовых', max: 6 }) +
      field('min', 'Минимальный платёж в месяц', rubInput(x?.minPayment || 0), { kind: 'money', suffix: '₽' }) +
      field('day', 'День платежа', x ? String(x.paymentDay) : '', { kind: 'int', suffix: 'число месяца', max: 2 }) +
      `<div data-grace style="display:${card0 ? 'block' : 'none'}">${label('Льготный период')}` +
      check('Сейчас действует льготный период без процентов', graceOn, { name: 'graceOn' }) +
      `<div data-gracefields class="stack14" style="display:${graceOn ? 'block' : 'none'}">` +
      field('graceUntil', 'Без процентов до', x?.graceUntilDay != null ? D.iso(x.graceUntilDay) : '', { kind: 'date' }) +
      check('Проценты за весь период, если не успеть', x ? !!x.graceRetro : true, { name: 'graceRetro', hint: 'Если долг не закрыт до конца периода, банк начисляет проценты за всё время. Условие зависит от банка и карты.' }) +
      field('graceFrom', 'Начало льготного периода', x?.graceFromDay != null ? D.iso(x.graceFromDay) : '', { kind: 'date', hint: 'Не обязательно. Нужно, чтобы учесть проценты, которые уже набежали с начала периода.' }) +
      '</div></div>' +
      (hasPayment ? '' : check(`Платёж за ${Ru.monthName(ym)} уже внесён`, x ? x.skipMonth === ym : false, { name: 'paid', hint: 'Тогда план начнётся со следующего месяца' })) +
      (x ? '' : tipSlot(d0, 'DEBT_NEW')) + '</div>';
    return page(topBar(x ? 'Долг' : 'Новый долг'), h,
      btn('Сохранить', 'debtSave', { primary: true, d: { id } }) + (x ? `<div style="text-align:center">${link('Удалить долг', 'debtDelete', { id })}</div>` : ''));
  },

  'debts/strategies'(d0) {
    const d = d0.debts;
    if (!d.hasDebts) return page(topBar('Стратегии погашения'), '<p class="lead dim">Сначала добавь хотя бы один долг.</p>');
    const rec = d.recommendation;
    let h = card(`<div class="row"><span class="grow" style="flex:1">${text('В месяц на долги')}<p class="num-strong">${esc(Money.rub(d.monthly))}</p>${text(`из них сверх минимума ${Money.rub(d.extra)}`, 'faint')}</span>${small('Изменить', 'debtExtra')}</div>`);
    h += gap(12) + card(label('Рекомендация') + (rec ? `<p class="title">${STRATEGIES[rec.strategy].title}</p>` + text(rec.reason)
      : text('Платежей не хватает: проценты больше платежа, долг не уменьшается. Увеличь дополнительный платёж.', 'amber')));
    const dateOf = (p) => (p.feasible && p.lastMonth != null ? D.ymAdd(d.ym, p.lastMonth) : null);
    h += gap(20) + label('Сравнение') + '<table class="cmp"><tr><th>Стратегия</th><th>Переплата</th><th>Свобода</th></tr>' +
      d.plans.map((p) => `<tr class="${p.strategy === d.activeStrategy ? 'on' : ''}"><td>${STRATEGIES[p.strategy].title}</td><td>${p.feasible ? esc(Money.num(p.totalInterest)) : 'нет'}</td><td>${dateOf(p) ? esc(Ru.monthYearShort(dateOf(p))) : 'нет'}</td></tr>`).join('') + '</table>' +
      gap(6) + text('Переплата в рублях: все проценты до полного погашения.', 'faint');
    h += dispute(d);
    const feasible = d.plans.filter((p) => p.feasible && p.months.length);
    if (feasible.length) {
      const longest = Math.max(...feasible.map((p) => p.months.length));
      const styles = { SNOWBALL: ['#AAB4C0', '2 5'], AVALANCHE: ['#DB6452', ''], HYBRID: ['#AAB4C0', '12 4'] };
      h += gap(24) + label('Остаток долга по месяцам') + gap(8) + card(chart(feasible.map((p) => ({
        name: STRATEGIES[p.strategy].title, points: [d.total, ...p.months.map((m) => m.balanceAfter)], color: styles[p.strategy][0], dash: styles[p.strategy][1], bold: p.strategy === d.activeStrategy,
      })), { top: Money.short(d.total), start: Ru.monthYearShort(d.ym), end: Ru.monthYearShort(D.ymAdd(d.ym, longest - 1)) }));
    }
    h += gap(16) + '<div class="stack">' + d.plans.map((p) => {
      const chosen = d.strategyChosen && p.strategy === d.activeStrategy;
      let c = `<div class="row"><p class="title grow">${STRATEGIES[p.strategy].title}</p>${chosen ? '<span class="green strong">выбрана</span>' : ''}</div>` + text(STRATEGIES[p.strategy].short);
      if (!p.feasible) c += text('Долг не уменьшается: платёж меньше процентов.', 'amber');
      else {
        c += gap(6) + `<p>Порядок: ${esc(p.payoffOrder.map((i) => nameOf(d, i)).join(' → '))}</p>` + lv('Переплата', Money.rub(p.totalInterest)) +
          (p.lastMonth != null ? lv('Последний платёж', Ru.monthYear(D.ymAdd(d.ym, p.lastMonth))) : '') +
          (p.firstPayoffMonth != null ? lv('Первый долг закрыт', p.firstPayoffMonth === 0 ? 'в этом месяце' : `через ${Ru.monthsShort(p.firstPayoffMonth)}`) : '');
        if (!chosen) c += gap(8) + btn(`Выбрать: ${STRATEGIES[p.strategy].title}`, 'debtChoose', { primary: rec && rec.strategy === p.strategy, d: { s: p.strategy } });
      }
      return card(c);
    }).join('') + '</div>';
    h += tipSlot(d0, 'STRATEGIES');
    return page(topBar('Стратегии погашения'), h);
  },

  'debts/plan'(d0) {
    const d = d0.debts, plan = d.activePlan;
    if (!d.hasDebts) return page(topBar('План по месяцам'), '<p class="lead dim">Долгов нет: план не нужен.</p>');
    if (!plan || !plan.feasible) return page(topBar('План по месяцам'), '<p class="lead amber">Платежей не хватает: проценты больше платежа, долг не уменьшается. Увеличь дополнительный платёж или минимальные платежи.</p>');
    let h = text(STRATEGIES[plan.strategy].title) + hero(Money.rub(plan.monthlyBudget)) +
      text(`в месяц. Свобода: ${Ru.monthYear(D.ym(d.freedomDate))}, ${Ru.months(plan.months.length)}, переплата ${Money.rub(plan.totalInterest)}`);
    const paid = d.payments.filter((p) => p.month === d.ym).sort((a, b) => b.id - a.id);
    if (paid.length) {
      h += gap(16) + card(label('Уже внесено в этом месяце') + paid.map((p) =>
        `<div class="row" style="padding:6px 0"><span class="grow" style="flex:1"><span>${esc(nameOf(d, p.debtId))}</span><br><span class="faint">${esc(Ru.dayMonth(p.day))}${p.interest > 0 ? `, проценты ${esc(Money.rub(p.interest))}` : ''}</span></span>` +
        `<span class="num">${esc(Money.rub(p.amount))}</span>${small('Отменить', 'debtUndo', { d: { id: p.id } })}</div>`).join(''));
    }
    h += gap(16) + '<div class="stack">' + plan.months.slice(0, 60).map((m) => {
      const ym = D.ymAdd(d.ym, m.index);
      return card(`<div class="row"><p class="label grow">${esc(Ru.monthYear(ym))}${m.index === 0 ? ', сейчас' : ''}</p><p class="num dim">${esc(Money.rub(m.payment))}</p></div>` + m.cells.map((c) => {
        const view = d.debts.find((v) => v.debt.id === c.debtId);
        const status = c.closed ? 'долг закрыт' : c.target ? `с доплатой, останется ${Money.rub(c.balanceAfter)}` : `останется ${Money.rub(c.balanceAfter)}`;
        const due = m.index === 0 && c.payment > 0;
        return `<div class="row" style="padding:6px 0"><span class="grow" style="flex:1"><span>${esc(nameOf(d, c.debtId))}</span><br><span class="${c.closed ? 'green' : 'faint'}">${esc(status)}</span>` +
          (c.graceCharge > 0 ? `<br><span class="amber">Льготный период закончился: доначислены проценты ${esc(Money.rub(c.graceCharge))}</span>` : '') + '</span>' +
          `<span class="num">${esc(Money.rub(c.payment))}</span>` + (due ? small('Отметить', 'debtPay', { primary: D.payDate(d.ym, view.debt.paymentDay) <= d.today, d: { id: c.debtId, amount: c.payment } })
            : m.index === 0 && view?.paidThisMonth ? '<span class="green">внесён</span>' : '') + '</div>';
      }).join(''));
    }).join('') + '</div>';
    if (plan.months.length > 60) h += gap(8) + text(`Показаны первые 60 месяцев из ${plan.months.length}.`, 'faint');
    return page(topBar('План по месяцам'), h);
  },
};

export const actions = {
  debtExtra: () => extraSheet(),
  debtPay: ({ id, amount }) => paySheet(id, Number(amount)),
  debtUndo: ({ id }) => app.store.undoPayment(Number(id)),
  debtChoose({ s }) { app.store.setStrategy(s); notice(`Стратегия: ${STRATEGIES[s].title}`); back(); },
  /** Показ полей кредитки и подсказка, если платёж не покрывает проценты. */
  debtFormChange() {
    const root = document.getElementById('app'), f = pageReader();
    const g = root.querySelector('[data-grace]'), gf = root.querySelector('[data-gracefields]');
    if (!g) return;
    g.style.display = f('kind') === 'CARD' ? 'block' : 'none';
    gf.style.display = f('graceOn') ? 'block' : 'none';
    const interest = monthlyInterest(toKop(f('balance')), toNum(f('rate'))), min = toKop(f('min'));
    const inGrace = f('kind') === 'CARD' && f('graceOn');
    setHint(root, 'min', min > 0 && interest >= min && !inGrace ? `Платёж не больше процентов за месяц (${Money.rub(interest)}): такой долг не уменьшается` : '', 'amber');
  },
  debtSave({ id }) {
    const f = pageReader(), old = debtOf(id);
    const day = toInt(f('day')), balance = toKop(f('balance')), min = toKop(f('min'));
    if (!f('name')) { notice('Впиши название'); return; }
    if (!old && balance <= 0) { notice('Укажи остаток долга'); return; }
    if (min <= 0) { notice('Укажи минимальный платёж'); return; }
    if (day < 1 || day > 31) { notice('День платежа: число от 1 до 31'); return; }
    const cardKind = f('kind') === 'CARD', grace = cardKind && f('graceOn');
    const until = grace ? D.fromIso(f('graceUntil')) : null;
    if (grace && until == null) { notice('Выбери дату конца льготного периода'); return; }
    app.store.saveDebt({
      ...(old || {}), name: f('name'), kind: f('kind'), balance, ratePct: toNum(f('rate')), minPayment: min, paymentDay: day,
      graceUntilDay: until, graceFromDay: grace ? D.fromIso(f('graceFrom')) : null, graceRetro: grace && f('graceRetro'),
    }, f('paid') === true);
    back();
  },
  debtDelete({ id }) {
    const x = debtOf(id);
    confirmDialog({ title: `Удалить долг «${x.name}»?`, text: 'История платежей по нему тоже удалится.', run: () => { app.store.deleteDebt(x.id); replace('debts'); } });
  },
};
