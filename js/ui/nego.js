// Режим «Переговоры»: профили, скрипты, возражения, альтернативы, тренировка, торг, оффер, журнал.
import { Money, Ru, D } from '../core.js';
import * as ng from '../domain/nego.js';
import { app, go, back, replace, render, sheet, confirmDialog, pageReader, toKop, notice, copyText } from '../app.js';
import { esc, page, topBar, gap, label, text, hero, card, lv, bar, btn, small, link, chip, seg, check, field, navRow, tipSlot, rubInput } from '../kit.js';

const active = () => app.store.derived().nego.active;
let timer = 0;

function offerInput(f) {
  return { name: f('name'), result: f('result'), proof: f('proof'), time: f('time'), effort: f('effort'), guarantee: f('guarantee'), bonuses: f('bonuses'), limit: f('limit'), price: toKop(f('price')) };
}
function offerPreview(o) {
  const gaps = ng.offerGaps(o), txt = ng.offerText(o);
  return card(label(gaps.length ? `Чего не хватает: ${gaps.length} из 7` : 'Все семь частей на месте') +
    (gaps.length ? gaps.map((g) => `<p class="amber" style="padding-top:4px">${esc(g)}</p>`).join('') : text('Теперь проверь текст на слух: он должен звучать как польза, а не как описание.', 'green'))) +
    (txt ? gap(12) + card(label('Текст оффера') + gap(6) + `<p style="white-space:pre-line">${esc(txt)}</p>` + gap(10) + small('Скопировать оффер', 'ngCopyOffer')) : '');
}

export const routes = {
  nego(d) {
    const n = d.nego, p = n.active;
    let h = '';
    if (!p) {
      h += '<p class="lead dim">Профиль это одна тема переговоров: зарплата на конкретной работе или цена одной услуги. В него вносятся роль, опыт и цифры, а скрипты и ответы на возражения подставляют их сами.</p>' + gap(16) +
        btn('Добавить профиль', null, { primary: true, go: 'nego/profile/0' });
    } else {
      const salary = p.kind === 'SALARY';
      h += '<div class="wrap">' + n.profiles.map((x) => chip(x.role || 'Без названия', x.id === p.id, 'ngSelect', { id: x.id })).join('') + chip('+ профиль', false, 'ngNew') + '</div>' + gap(16) +
        text(salary ? 'Цена вопроса в месяц' : 'Цена вопроса за заказ') + hero(Money.rub(n.gap), n.gap > 0 ? '' : 'faint') +
        text(p.target <= 0 ? 'Укажи желаемую сумму: от неё считаются скрипты и шаги торга.' : salary ? `Столько недополучается каждый месяц. За год это ${Money.rub(n.gap * 12)}: час подготовки того стоит.`
          : `Разница между нынешней и желаемой ценой. Десять заказов это ${Money.rub(n.gap * 10)}.`) + gap(16) +
        card(label(`Мои данные, ${ng.NEGO_KINDS[p.kind].toLowerCase()}`) + lv('Роль', p.role || 'не указана') + lv('Опыт', p.experience || 'не указан') +
          lv(salary ? 'Сейчас или оффер' : 'Нынешняя цена', Money.rub(p.current)) + lv('Желаемая сумма', Money.rub(p.target), { strong: true }) +
          (p.argument ? '' : text('Допиши главный результат в цифрах: без него скрипты звучат слабо', 'amber')), { go: `nego/profile/${p.id}` }) + gap(20) + label('Подготовка') + gap(8) + '<div class="stack">' +
        navRow('Три скрипта', 'Повышение, встречное предложение, ответ на «бюджета нет»', 'nego/scripts') +
        navRow('Возражения и ответы', 'Семь частых фраз и что на них сказать', 'nego/objections') +
        navRow('Альтернативы', p.alt.length ? `Отмечено: ${p.alt.length}` : 'Что просить, если денег не дают', 'nego/alternatives') +
        navRow('Тренировка на час', p.lastTraining > 0 ? `Последняя: ${Ru.relativeDay(p.lastTraining, d.today).toLowerCase()}` : 'Шесть шагов с таймером', 'nego/training') + '</div>';
    }
    h += gap(20) + label('Инструменты') + gap(8) + '<div class="stack">' +
      navRow('Шаги торга', 'Модель Аккермана: четыре цифры от цели', 'nego/ackerman') +
      navRow('Конструктор оффера', n.offers.length ? `Офферов: ${n.offers.length}` : 'Результат, срок, гарантия, бонусы', 'nego/offers') +
      navRow('Журнал переговоров', n.log.length ? `Записей: ${n.log.length}, получено ${n.share ?? 0}% от запрошенного` : 'Сколько запрошено и сколько получено', 'nego/log') + '</div>';
    h += tipSlot(d, 'NEGO');
    return page(topBar('Переговоры'), h);
  },

  'nego/profile/:id'(d, { id }) {
    const p = d.nego.profiles.find((x) => x.id === id);
    const h = '<div class="stack14">' + seg('kind', [['CLIENT', 'Цена клиенту'], ['SALARY', 'Зарплата']], p?.kind || 'CLIENT') +
      field('role', 'Роль', p?.role || '', { max: 40, hint: 'Например: проджект-менеджер или сборка игровых ПК' }) +
      field('experience', 'Опыт', p?.experience || '', { max: 40, hint: 'Например: 5 лет, 164 отзыва' }) +
      field('counterpart', 'Компания или клиент', p?.counterpart || '', { max: 40, hint: 'Не обязательно' }) +
      field('current', 'Текущая сумма: зарплата, оффер или цена', rubInput(p?.current || 0), { kind: 'money', suffix: '₽' }) +
      field('target', 'Желаемая сумма', rubInput(p?.target || 0), { kind: 'money', suffix: '₽' }) +
      field('argument', 'Главный результат в цифрах', p?.argument || '', { kind: 'area', max: 120, hint: 'Со строчной буквы, чтобы встать в середину фразы: «запуск 4 проектов в срок»' }) + '</div>';
    return page(topBar(p ? 'Профиль' : 'Новый профиль'), h,
      btn('Сохранить', 'ngSaveProfile', { primary: true, d: { id } }) + (p ? `<div style="text-align:center">${link('Удалить профиль', 'ngDeleteProfile', { id })}</div>` : ''));
  },

  'nego/scripts'(d) {
    const p = d.nego.active;
    if (!p) { replace('nego'); return null; }
    const index = app.ui.script ?? 0, s = ng.scripts(p)[index];
    const h = seg('s', [[0, 'Повышение'], [1, 'Встречное'], [2, 'Отказ']], index, 'ngScript') + gap(14) + `<p class="title">${esc(s.title)}</p>` + text(s.whenToUse) + gap(12) +
      card(s.lines.map((l) => (l.startsWith('[') ? `<p class="faint">${esc(l)}</p>` : `<p class="lead">${esc(l)}</p>`)).join(gap(12))) + gap(12) + btn('Скопировать текст', 'ngCopyScript') + gap(8) +
      text(`Цифры берутся из профиля «${p.role}». Первая цифра в скрипте выше цели: так остаётся место для уступки.`, 'faint') + tipSlot(d, 'SCRIPTS');
    return page(topBar('Скрипты'), h);
  },
  'nego/objections'(d) {
    const p = d.nego.active;
    if (!p) { replace('nego'); return null; }
    return page(topBar('Возражения'), text('Сверху то, что тебе скажут, ниже ответ. Отвечай вопросом: он возвращает ход собеседнику.') + gap(12) + '<div class="stack">' +
      ng.objections(p).map((o) => card(`<p class="strong dim">${esc(o.said)}</p>${gap(6)}<p class="lead">${esc(o.answer)}</p>`)).join('') + '</div>');
  },
  'nego/alternatives'(d) {
    const p = d.nego.active;
    if (!p) { replace('nego'); return null; }
    return page(topBar('Альтернативы'), text('Если сумму поднять не могут, не уходи с пустыми руками. Отметь заранее, что попросишь взамен.') + gap(8) +
      ng.alternatives(p.kind).map((t, i) => check(t, p.alt.includes(i), { act: 'ngAlt', d: { i } })).join(''));
  },
  'nego/training'(d) {
    const p = d.nego.active;
    if (!p) { replace('nego'); return null; }
    const ui = app.ui, steps = ng.TRAINING;
    if (ui.step === undefined) Object.assign(ui, { step: 0, left: steps[0].minutes * 60, running: false, finished: false });
    clearInterval(timer);
    if (ui.running && !ui.finished) timer = setInterval(() => { ui.left -= 1; if (ui.left <= 0) nextStep(); else render(); }, 1000);
    let h;
    if (ui.finished) {
      h = text('Готово') + hero('60 минут', 'green') + text(`Подготовка по профилю «${p.role}» пройдена. После разговора запиши итог в журнал.`);
    } else {
      const cur = steps[ui.step], total = cur.minutes * 60;
      h = text(`Шаг ${ui.step + 1} из ${steps.length}: ${cur.title}`) + hero(`${String(Math.floor(ui.left / 60)).padStart(2, '0')}:${String(ui.left % 60).padStart(2, '0')}`) + `<p class="lead">${esc(cur.what)}</p>` + gap(12) +
        bar(1 - ui.left / total) + gap(16) + btn(ui.running ? 'Пауза' : ui.left < total ? 'Продолжить' : 'Старт', 'ngTimer', { primary: true }) + gap(8) +
        btn(ui.step === steps.length - 1 ? 'Завершить тренировку' : 'Шаг сделан, дальше', 'ngNextStep');
    }
    h += gap(24) + label('План на час') + steps.map((s, i) => {
      const done = i < ui.step || ui.finished;
      return `<div class="row" style="padding:8px 0"><span class="grow ${done ? 'green' : i === ui.step ? 'strong' : 'dim'}" style="flex:1">${esc(s.title)}</span><span class="num faint">${done ? 'сделано' : s.minutes + ' мин'}</span></div>`;
    }).join('');
    return page(topBar('Тренировка на час'), h);
  },
  'nego/ackerman'(d) {
    const ui = app.ui, p = d.nego.active;
    if (ui.target === undefined) Object.assign(ui, { target: p && p.target > 0 ? rubInput(p.target) : '', buying: false });
    return page(topBar('Шаги торга'), seg('side', [['0', 'Продаю'], ['1', 'Покупаю']], ui.buying ? '1' : '0', 'ngSide') + gap(14) +
      `<div data-oninput="ngTarget">${field('target', 'Целевая сумма', ui.target, { kind: 'money', suffix: '₽', hint: 'Сколько должно получиться в итоге: зарплата, цена или сумма покупки' })}</div>` +
      `<div id="ackerman">${ackermanBody()}</div>` + tipSlot(d, 'ACKERMAN'));
  },
  'nego/offers'(d) {
    const n = d.nego;
    let h = text('Оффер тем сильнее, чем больше результат и уверенность в нём и чем меньше срок и усилия клиента. Цену поднимают через ценность, а не снижают.') + gap(12) + '<div class="stack">' +
      n.offers.map((o) => { const gaps = ng.offerGaps(o).length; return card(`<div class="row"><p class="strong grow">${esc(o.name || 'Без названия')}</p>${o.price > 0 ? `<p class="num-strong">${esc(Money.rub(o.price))}</p>` : ''}</div>` +
        `<p class="${gaps ? 'amber' : 'green'}">${gaps ? `Заполнено ${7 - gaps} из 7 частей` : 'Все семь частей заполнены'}</p>`, { go: `nego/offer/${o.id}` }); }).join('') + '</div>' + gap(12) +
      btn(n.offers.length ? 'Новый оффер' : 'Собрать оффер', null, { primary: !n.offers.length, go: 'nego/offer/0' });
    h += tipSlot(d, 'OFFER');
    return page(topBar('Офферы'), h);
  },
  'nego/offer/:id'(d, { id }) {
    const o = d.nego.offers.find((x) => x.id === id) || {};
    const h = '<div class="stack14" data-oninput="ngOfferInput">' + field('name', 'Название оффера', o.name || '', { max: 50, hint: 'Например: сайт под ключ за 14 дней' }) +
      field('result', 'Результат для клиента', o.result || '', { kind: 'area', max: 160, hint: 'Что он получит, его словами. Не процесс, а итог' }) +
      field('proof', 'Вероятность результата', o.proof || '', { kind: 'area', max: 160, hint: 'Почему получится: кейсы, отзывы, цифры' }) +
      field('time', 'Срок', o.time || '', { max: 80, hint: 'Когда клиент увидит результат. Короче значит ценнее' }) +
      field('effort', 'Усилия клиента', o.effort || '', { max: 120, hint: 'Что нужно от него. Меньше значит ценнее' }) +
      field('guarantee', 'Гарантия', o.guarantee || '', { max: 120, hint: 'Что будет, если результата нет' }) +
      field('bonuses', 'Бонусы', o.bonuses || '', { max: 160, hint: 'Что добавляется сверху вместо скидки' }) +
      field('limit', 'Ограничение', o.limit || '', { max: 120, hint: 'Честное: мест, времени или срока действия цены' }) +
      field('price', 'Цена', rubInput(o.price || 0), { kind: 'money', suffix: '₽' }) + `<div id="offerPreview">${offerPreview(o)}</div></div>`;
    return page(topBar(o.id ? 'Оффер' : 'Новый оффер'), h,
      btn('Сохранить', 'ngSaveOffer', { primary: true, d: { id } }) + (o.id ? `<div style="text-align:center">${link('Удалить оффер', 'ngDeleteOffer', { id })}</div>` : ''));
  },
  'nego/log'(d) {
    const n = d.nego;
    let h = n.share == null ? '<p class="lead dim">После каждого разговора записывай, сколько запрошено и сколько получено. Через пять записей станет видна закономерность.</p>'
      : text('Получено от запрошенного') + hero(`${n.share}%`) + text(n.share >= 100 ? 'Дают всё, что просишь. Значит, просишь мало: подними первую цифру.'
        : n.share >= 80 ? 'Хороший результат. Попробуй начинать с цифры повыше.' : 'Большая уступка. Проверь первую цифру и не снижай её без встречного шага.');
    h += gap(16) + btn('Записать переговоры', 'ngAddLog', { primary: true }) + gap(16) + '<div class="stack">' + n.log.map((e) =>
      card(`<div class="row"><p class="strong grow">${esc(e.who || 'Без имени')}</p><p class="faint">${esc(Ru.dayMonthShort(e.day))}</p></div>` + lv('Запрошено', Money.rub(e.asked)) +
        lv('Получено', Money.rub(e.got), { strong: true, cls: e.got >= e.asked && e.asked > 0 ? 'green' : '' }) + (e.note ? text(e.note) : ''), { act: 'ngDeleteLog', d: { id: e.id } })).join('') + '</div>';
    return page(topBar('Журнал переговоров'), h);
  },
};

function ackermanBody() {
  const ui = app.ui, steps = ng.ackerman(toKop(ui.target), ui.buying);
  if (!steps.length) return gap(12) + text('Введи цель, и появятся четыре цифры: от первой заявки до последней.');
  return gap(16) + text(ui.buying ? 'Начни с' : 'Первая цифра') + hero(Money.rub(steps[0].amount)) +
    text(ui.buying ? 'Это 65% от цели. Дальше поднимайся шагами, которые становятся меньше.' : 'Это 135% от цели. Дальше уступай шагами, которые становятся меньше.') + gap(12) + '<div class="stack">' +
    steps.map((s, i) => card(`<div class="row"><span class="dim grow">Шаг ${i + 1}, ${s.percent}%</span><span class="num-strong">${esc(Money.rub(s.amount))}</span></div>${gap(4)}${text(s.tip, 'faint')}`)).join('') + '</div>';
}
function nextStep() {
  const ui = app.ui, steps = ng.TRAINING;
  if (ui.step < steps.length - 1) { ui.step += 1; ui.left = steps[ui.step].minutes * 60; } else if (!ui.finished) {
    ui.finished = true; ui.running = false; clearInterval(timer);
    const p = active(); if (p) { app.store.markTrained(p.id); notice('Тренировка пройдена'); return; }
  }
  render();
}

export const actions = {
  ngSelect({ id }) { app.store.selectProfile(Number(id)); },
  ngNew() { go('nego/profile/0'); },
  ngSaveProfile({ id }) {
    const f = pageReader();
    if (!f('role')) { notice('Впиши роль'); return; }
    const old = app.store.state.nego.profiles.find((x) => x.id === Number(id));
    app.store.saveProfile({ ...(old || {}), kind: f('kind'), role: f('role'), experience: f('experience'), counterpart: f('counterpart'), current: toKop(f('current')), target: toKop(f('target')), argument: f('argument') });
    back();
  },
  ngDeleteProfile({ id }) {
    const p = app.store.state.nego.profiles.find((x) => x.id === Number(id));
    confirmDialog({ title: `Удалить профиль «${p.role}»?`, text: 'Журнал переговоров и офферы останутся.', run: () => { app.store.deleteProfile(p.id); replace('nego'); } });
  },
  ngScript({ value }) { app.ui.script = Number(value); render(); },
  ngCopyScript() { const p = active(); if (p) copyText(ng.scripts(p)[app.ui.script ?? 0].text); },
  ngAlt({ i }) { const p = active(); if (p) app.store.toggleAlternative(p.id, Number(i)); },
  ngTimer() { app.ui.running = !app.ui.running; render(); },
  ngNextStep() { nextStep(); },
  ngSide({ value }) { app.ui.buying = value === '1'; document.getElementById('ackerman').innerHTML = ackermanBody(); },
  ngTarget(ds, input) { app.ui.target = input.value; document.getElementById('ackerman').innerHTML = ackermanBody(); },
  ngOfferInput() { document.getElementById('offerPreview').innerHTML = offerPreview(offerInput(pageReader())); },
  ngCopyOffer() { copyText(ng.offerText(offerInput(pageReader()))); },
  ngSaveOffer({ id }) {
    const o = offerInput(pageReader());
    if (!o.name) { notice('Впиши название оффера'); return; }
    app.store.saveOffer({ ...o, id: Number(id) || undefined });
    back();
  },
  ngDeleteOffer({ id }) { app.store.deleteOffer(Number(id)); back(); },
  ngAddLog() {
    sheet({
      title: 'Переговоры', confirm: 'Записать', focus: true,
      body: field('who', 'С кем', '', { max: 40 }) + field('asked', 'Сколько запрошено', '', { kind: 'money', suffix: '₽' }) + field('got', 'Сколько получено', '', { kind: 'money', suffix: '₽' }) +
        field('day', 'Дата', D.iso(app.store.today()), { kind: 'date' }) + field('note', 'Заметка', '', { max: 80, hint: 'Что сработало или что сделать иначе' }),
      valid: (f) => !!f('who') && toKop(f('asked')) > 0 && D.fromIso(f('day')) != null,
      onConfirm: (f) => { app.store.addLog(f('who'), toKop(f('asked')), toKop(f('got')), D.fromIso(f('day')), f('note')); notice('Переговоры записаны: +30 опыта'); },
    });
  },
  ngDeleteLog({ id }) {
    const e = app.store.state.nego.log.find((x) => x.id === Number(id));
    confirmDialog({ title: `Удалить запись «${e.who}»?`, run: () => app.store.deleteLog(e.id) });
  },
};
window.addEventListener('hashchange', () => clearInterval(timer));
