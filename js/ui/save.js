// Режим «Накопления»: взносы, иерархия целей, заявки на снятие, симуляция, напоминания.
import { Money, Ru, D } from '../core.js';
import * as sv from '../domain/savings.js';
import { app, sheet, confirmDialog, toKop, toInt, notice, render } from '../app.js';
import { esc, page, topBar, gap, label, text, hero, card, lv, bar, btn, small, link, seg, check, field, tipSlot, chart, rubInput } from '../kit.js';

function stageHint(s) {
  const st = s.stage;
  if (!st) return 'Все цели закрыты. Добавь новую или подними планку подушки.';
  if (st.kind === 'START') return s.expenses <= 0 ? 'Укажи расходы в месяц: от них считается подушка.' : `Этап: стартовая подушка. Осталось ${Money.rub(st.left)}.`;
  if (st.kind === 'DEBTS') return 'Этап: долги. Откладывай свой процент, а всё свободное сверх него отправляй доплатой в режиме «Долги».';
  if (st.kind === 'CUSHION') return `Этап: подушка на ${Ru.months(s.settings.cushionMonths)}. Осталось ${Money.rub(st.left)}.`;
  return `Этап: «${st.name}». Осталось ${Money.rub(st.left)}.`;
}
function amountSheet({ title, confirm, initial, max, reasonRequired, intro, run }) {
  sheet({
    title, confirm, focus: initial <= 0,
    body: text(intro) + field('amount', 'Сумма', rubInput(initial), { kind: 'money', suffix: '₽' }) +
      field('reason', reasonRequired ? 'Причина снятия' : 'Заметка', '', { max: 60, hint: reasonRequired ? 'Обязательно. Через 24 часа перечитаешь её и решишь.' : 'Не обязательно' }),
    valid: (f) => toKop(f('amount')) > 0 && (max == null || toKop(f('amount')) <= max) && (!reasonRequired || f('reason').length >= 3),
    onConfirm: (f) => run(toKop(f('amount')), f('reason')),
  });
}

export const routes = {
  save(d) {
    const s = d.saving, now = app.store.now();
    // первый запуск и падение дохода: запоминается уровень, от которого считается прирост
    if (s.income > 0 && (s.settings.baseIncome === 0 || s.income < s.settings.baseIncome)) { setTimeout(() => app.store.setIncomeBase(s.income, 0), 0); }
    let h = text('Накоплено') + hero(Money.rub(s.total), s.total > 0 ? '' : 'faint') +
      text((s.monthsOfLife != null ? `Хватит на ${Ru.decimal(s.monthsOfLife, 1)} мес. жизни. ` : '') + stageHint(s)) + gap(16) + btn('Отложить', 'svDeposit', { primary: true });
    if (s.withdrawable > 0) h += gap(8) + btn('Снять', 'svWithdraw');
    for (const op of s.pending) {
      const ready = sv.withdrawReady(op.availableAt, now);
      const hours = Math.max(1, Math.ceil((op.availableAt - now) / 3_600_000));
      h += gap(12) + card(label('Заявка на снятие') + gap(4) + `<p class="num-strong">${esc(Money.rub(-op.amount))}</p>` + text(`Причина: ${op.reason}`) +
        text(ready ? '24 часа прошли. Если причина всё ещё важна, подтверди.' : `Подтвердить можно через ${hours} ч. Пауза нужна, чтобы решение не было импульсивным.`, 'amber') + gap(8) +
        `<div class="wrap">${ready ? small('Подтвердить снятие', 'svConfirm', { d: { id: op.id } }) : ''}${small('Отменить заявку', 'svCancel', { d: { id: op.id } })}</div>`);
    }
    if (s.growthHalf > 0) {
      h += gap(12) + card(label('Доход вырос') + gap(4) + `<p>Было ${esc(Money.rub(s.settings.baseIncome))}, стало ${esc(Money.rub(s.income))}. Отправляй половину прироста в накопления: плюс ${esc(Money.rub(s.growthHalf))} в месяц. Вторая половина остаётся на жизнь.</p>` + gap(8) +
        `<div class="wrap">${small('Согласиться', 'svGrowth', { primary: true, d: { yes: 1 } })}${small('Не сейчас', 'svGrowth', { d: { yes: 0 } })}</div>`);
    }
    if (s.raiseDue) {
      h += gap(12) + card(label(`Два месяца на ${s.percent}%`) + gap(4) + `<p>Подними процент на один пункт: ${s.percent + 1}%. Это плюс ${esc(Money.rub(Math.floor(s.income / 100)))} в месяц, разница почти не ощущается.</p>` + gap(8) +
        `<div class="wrap">${small(`Поднять до ${s.percent + 1}%`, 'svRaise', { primary: true, d: { yes: 1 } })}${small('Позже', 'svRaise', { d: { yes: 0 } })}</div>`);
    }
    h += gap(12) + card(`<div class="row"><span class="grow" style="flex:1">${label(`Взнос в месяц: ${s.percent}% дохода`)}<p class="num-strong">${esc(Money.rub(s.monthly))}</p></span>${small('Процент', 'svPercent')}</div>` +
      (s.settings.extraMonthly > 0 ? text(`Включая ${Money.rub(s.settings.extraMonthly)} от роста дохода`, 'faint') : '') + gap(10) +
      bar(s.monthly <= 0 ? 0 : s.savedThisMonth / s.monthly, 'green') + gap(8) +
      text(s.monthly <= 0 ? 'Укажи чистый доход, и появится сумма взноса.' : `В этом месяце отложено ${Money.rub(s.savedThisMonth)} из ${Money.rub(s.monthly)}`));
    const free = s.income - s.expenses;
    h += gap(12) + card(label('Данные для расчёта') + lv('Чистый доход' + (s.settings.manualIncome == null ? ', из «Доходов»' : ', вручную'), Money.rub(s.income)) +
      lv('Расходы в месяц' + (s.settings.manualExpenses == null ? ', из бюджета' : ', вручную'), Money.rub(s.expenses)) +
      lv(free >= 0 ? 'Свободно в месяц' : 'Не хватает в месяц', Money.rub(Math.abs(free)), { cls: free >= 0 ? 'green' : 'amber' }), { act: 'svInputs' });
    h += gap(24) + label('Порядок целей') + gap(4) + text('Накопленное заполняет цели сверху вниз.') + gap(10) + '<div class="stack">' + s.goals.map((g, i) => {
      const cur = s.stage && g.id === s.stage.id;
      const line = (g.done ? 'готово' : g.kind === 'DEBTS' ? `осталось выплатить ${Money.rub(g.left)}` : g.target <= 0 ? 'нужны расходы в месяц' : `${Money.rub(g.saved)} из ${Money.rub(g.target)}`) + (cur ? ', сейчас' : '');
      return card(`<div class="row"><span class="num-strong ${cur ? 'accent' : 'faint'}">${i + 1}</span><span class="grow" style="flex:1"><span class="strong">${esc(g.name)}</span><br><span class="${g.done ? 'green' : 'dim'}">${esc(line)}</span></span></div>` +
        gap(8) + bar(g.progress, 's' + (g.done ? ' green' : '')) + gap(8) + '<div class="wrap">' + (i > 0 ? small('Выше', 'svMove', { d: { id: g.id, up: 1 } }) : '') +
        (i < s.goals.length - 1 ? small('Ниже', 'svMove', { d: { id: g.id, up: 0 } }) : '') + (g.kind === 'CUSTOM' ? small('Изменить', 'svGoal', { d: { id: g.id } }) : '') + '</div>');
    }).join('') + '</div>' + gap(12) + btn('Добавить цель', 'svGoal', { d: { id: 0 } }) + gap(8) + btn('Симуляция взносов', null, { go: 'save/sim' }) + gap(8) +
      btn(s.days.length ? `Дни накоплений: ${s.days.join(', ')} числа` : 'Дни накоплений: не заданы', 'svDays');
    if (s.history.length) {
      h += gap(24) + label('История') + s.history.slice(0, 10).map((op) =>
        `<div class="row" style="padding:8px 0"><span class="grow" style="flex:1"><span>${esc(op.reason || (op.amount > 0 ? 'Взнос' : 'Снятие'))}</span><br><span class="faint">${esc(Ru.relativeDay(op.day, d.today))}</span></span>` +
        `<span class="num ${op.amount > 0 ? 'green' : ''}">${op.amount > 0 ? '+' : '−'}${esc(Money.rub(Math.abs(op.amount)))}</span>${op.amount > 0 ? link('Убрать', 'svDeleteOp', { id: op.id }) : ''}</div>`).join('');
    }
    h += tipSlot(d, 'SAVINGS');
    return page(topBar('Накопления'), h);
  },

  'save/sim'(d) {
    const s = d.saving;
    if (s.income <= 0) return page(topBar('Симуляция взносов'), '<p class="lead dim">Укажи чистый доход: сценарии считаются как процент от него.</p>');
    const horizon = app.ui.horizon ?? 1, months = [12, 24, 36][horizon];
    const sc = sv.scenarios(s.total, s.income, s.percent, s.settings.extraMonthly, months);
    const start = s.goals.find((g) => g.kind === 'START')?.target || 0, full = s.goals.find((g) => g.kind === 'CUSHION')?.target || 0;
    const ym = D.ym(d.today);
    const reach = (monthly, target) => {
      const n = sv.monthsToReach(s.total, monthly, target);
      return target <= 0 ? 'нужны расходы' : n == null ? 'никогда' : n === 0 ? 'уже есть' : `через ${Ru.monthsShort(n)}, ${Ru.monthYearShort(D.ymAdd(ym, n))}`;
    };
    let h = text(`Умеренный сценарий, через ${Ru.months(months)}`) + hero(Money.rub(sc[1].end)) +
      text(`Три сценария от дохода ${Money.rub(s.income)}. Проценты по вкладу не учтены: это запас в твою пользу.`) + gap(16) +
      seg('h', [[0, '12 мес.'], [1, '24 мес.'], [2, '36 мес.']], horizon, 'svHorizon') + gap(16) +
      card(chart(sc.map((x, i) => ({ name: `${x.title}, ${x.percent}%`, points: x.points, color: i === 1 ? '#DB6452' : '#AAB4C0', dash: i === 0 ? '2 5' : i === 2 ? '12 4' : '', bold: i === 1 })),
        { top: Money.short(sc[2].end), start: Ru.monthYearShort(ym), end: Ru.monthYearShort(D.ymAdd(ym, months)) })) + gap(12) + '<div class="stack">' +
      sc.map((x) => card(`<p class="strong">${x.title}: ${x.percent}% дохода</p>` + lv('Взнос в месяц', Money.rub(x.monthly)) + lv(`Через ${Ru.months(months)}`, Money.rub(x.end), { strong: true }) +
        '<hr style="margin:6px 0">' + lv('Стартовая подушка', reach(x.monthly, start)) + lv(`Подушка на ${Ru.months(s.settings.cushionMonths)}`, reach(x.monthly, full)))).join('') + '</div>';
    h += tipSlot(d, 'SIMULATION');
    return page(topBar('Симуляция взносов'), h);
  },
};

export const actions = {
  svDeposit() {
    const s = app.store.derived().saving;
    amountSheet({ title: 'Отложить', confirm: 'Отложить', initial: Math.max(0, s.monthly - s.savedThisMonth), max: null, reasonRequired: false, intro: 'Сначала взнос в накопления, потом любые траты.',
      run: (amount, reason) => { app.store.deposit(amount, reason); notice(`Отложено ${Money.rub(amount)}: +15 опыта`); } });
  },
  svWithdraw() {
    const s = app.store.derived().saving;
    amountSheet({ title: 'Снять из накоплений', confirm: 'Создать заявку', initial: 0, max: s.withdrawable, reasonRequired: true,
      intro: `Накопления неприкосновенны: нужна причина и пауза 24 часа. Доступно ${Money.rub(s.withdrawable)}.`,
      run: (amount, reason) => notice(app.store.requestWithdraw(amount, reason) ? 'Заявка принята. Подтвердить снятие можно через 24 часа' : 'Заявка не создана: проверь сумму и причину') });
  },
  svConfirm({ id }) { const op = app.store.state.ops.find((o) => o.id === Number(id)); notice(app.store.confirmWithdraw(op.id) ? `Снято ${Money.rub(-op.amount)}` : '24 часа ещё не прошли'); },
  svCancel({ id }) { app.store.deleteOp(Number(id)); },
  svDeleteOp({ id }) {
    const op = app.store.state.ops.find((o) => o.id === Number(id));
    confirmDialog({ title: `Убрать взнос ${Money.rub(op.amount)}?`, text: 'Используй, только если взнос внесён по ошибке. Чтобы забрать деньги, создай заявку на снятие.', confirm: 'Убрать', run: () => app.store.deleteOp(op.id) });
  },
  svGrowth({ yes }) { const s = app.store.derived().saving; app.store.setIncomeBase(s.income, yes === '1' ? s.growthHalf : 0); },
  svRaise({ yes }) { if (yes === '1') app.store.setPercent(app.store.state.save.percent + 1); else app.store.snoozeRaise(); },
  svPercent() {
    sheet({
      title: 'Процент от дохода', focus: true,
      body: field('p', 'Откладывать с дохода', app.store.state.save.percent, { kind: 'int', suffix: '%', max: 2, hint: 'Минимум, с которого стоит начинать: 10%' }),
      valid: (f) => toInt(f('p')) >= 1 && toInt(f('p')) <= 90,
      onChange: (f, el) => { const low = toInt(f('p')) > 0 && toInt(f('p')) < sv.MIN_PERCENT; const h = el.querySelector('[data-hint="p"]'); h.textContent = low ? 'Меньше 10%: подушка будет собираться очень долго' : 'Минимум, с которого стоит начинать: 10%'; h.className = low ? 'amber' : ''; },
      onConfirm: (f) => app.store.setPercent(toInt(f('p'))),
    });
  },
  svInputs() {
    const s = app.store.derived().saving;
    sheet({
      title: 'Данные для расчёта',
      body: check('Доход брать из режима «Доходы»', s.settings.manualIncome == null, { name: 'autoIncome', hint: `Сейчас там ${Money.rub(s.incomeAuto)} в месяц` }) +
        `<div data-manual="income">${field('income', 'Чистый доход в месяц', rubInput(s.income), { kind: 'money', suffix: '₽' })}</div>` +
        check('Расходы брать из бюджета и долгов', s.settings.manualExpenses == null, { name: 'autoExpenses', hint: `Сейчас ${Money.rub(s.expensesAuto)}: категории бюджета плюс обязательные платежи` }) +
        `<div data-manual="expenses">${field('expenses', 'Расходы в месяц', rubInput(s.expenses), { kind: 'money', suffix: '₽' })}</div>` +
        label('Большая подушка, месяцев расходов') + seg('months', [[3, '3'], [4, '4'], [5, '5'], [6, '6']], s.settings.cushionMonths),
      onChange: (f, el) => {
        el.querySelector('[data-manual="income"]').style.display = f('autoIncome') ? 'none' : 'block';
        el.querySelector('[data-manual="expenses"]').style.display = f('autoExpenses') ? 'none' : 'block';
      },
      onConfirm: (f) => app.store.setSaveInputs(f('autoIncome') ? null : toKop(f('income')), f('autoExpenses') ? null : toKop(f('expenses')), Number(f('months'))),
    });
  },
  svMove({ id, up }) { app.store.moveGoal(Number(id), up === '1'); },
  svGoal({ id }) {
    const g = app.store.state.goals.find((x) => x.id === Number(id));
    sheet({
      title: g ? 'Цель' : 'Новая цель', focus: !g,
      body: field('name', 'Название цели', g?.name || '', { max: 30 }) + field('target', 'Сколько нужно', rubInput(g?.target || 0), { kind: 'money', suffix: '₽' }),
      valid: (f) => !!f('name') && toKop(f('target')) > 0,
      onConfirm: (f) => app.store.saveGoal({ id: g?.id, name: f('name'), target: toKop(f('target')) }),
      extra: g ? { text: 'Удалить цель', run: () => app.store.deleteGoal(g.id) } : null,
    });
  },
  svDays() {
    const s = app.store.derived().saving;
    sheet({
      title: `Дни накоплений`,
      body: text(`В выбранные числа на стартовом экране появится карточка «Отложи ${s.percent}%» с суммой: месячный взнос, поделённый на число дней. Уведомлений веб-версия на iPhone без сервера присылать не умеет.`) +
        field('days', 'Числа месяца', s.days.join(', '), { kind: 'days', max: 20, hint: 'Пусто: дни не заданы. Пример: 5, 20' }),
      onConfirm: (f) => app.store.setNotifyDays(sv.parseDays(f('days'))),
    });
  },
  svHorizon({ value }) { app.ui.horizon = Number(value); render(); },
};
