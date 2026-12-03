// Режим «Доходы»: источники, поступления с делением, воронка новых источников, дорожная карта.
import { Money, Ru, D } from '../core.js';
import * as inc from '../domain/income.js';
import { MAX_FUNNEL } from '../store.js';
import { app, go, back, replace, render, sheet, confirmDialog, pageReader, toKop, toInt, toNum, notice, setHint } from '../app.js';
import { esc, page, topBar, gap, label, text, hero, card, lv, bar, btn, small, link, chip, seg, rate, field, navRow, tipSlot, keypad, keyApply, digitsToKop, rubInput, icon } from '../kit.js';

const pct = (share) => (share == null ? 'нет' : `${Math.round(share * 100)}%`);
const typeChips = (value) => `<div class="seg" data-name="type" data-value="${value}" style="flex-wrap:wrap">` +
  Object.entries(inc.SOURCE_TYPES).map(([v, t]) => `<button type="button" data-v="${v}" class="${v === value ? 'on' : ''}" style="flex:1 1 30%">${t}</button>`).join('') + '</div>';

function sourceRow(d, s) {
  const st = d.summary.stats[s.id];
  const line = s.monthly <= 0 ? `${inc.SOURCE_TYPES[s.type]}. Сумма пока не указана`
    : [`доля ${pct(st?.share)}`, st?.perHour ? `${Money.rub(st.perHour)} за час` : null, `стабильность ${inc.STABILITY[s.stability].toLowerCase()}`].filter(Boolean).join(', ');
  return card(`<div class="row"><p class="strong grow">${esc(s.name)}</p><p class="num-strong">${esc(Money.rub(s.monthly))}</p></div>` +
    (st?.share != null ? gap(8) + bar(st.share, 's') + gap(6) : '') + `<p class="dim">${esc(line)}</p>`, { go: `income/source/${s.id}` });
}

/** После поступления: «отложи X%» в одно касание (от оплаты себе, если сумма разделена). */
function savePrompt(receipt) {
  const percent = app.store.state.save.percent;
  const base = receipt.split ? receipt.owner : receipt.amount;
  const part = Math.floor(base * percent / 100 / 100) * 100;
  if (part <= 0) return;
  setTimeout(() => confirmDialog({
    title: `Отложить ${percent}%: ${Money.rub(part)}?`,
    text: (receipt.split ? `Это ${percent}% от оплаты себе. ` : '') + 'Сначала взнос в накопления, потом всё остальное.',
    confirm: 'Отложить', cancel: 'Не сейчас',
    run: () => { app.store.deposit(part, `${percent}% с поступления`); notice(`Отложено ${Money.rub(part)}`); },
  }), 50);
}

export const routes = {
  income(d) {
    const sum = d.summary, s = d.s;
    let h = text('Доход в месяц') + hero(Money.rub(sum.total), sum.total > 0 ? '' : 'faint');
    h += text(sum.total <= 0 ? 'Добавь источники и укажи, сколько каждый приносит в месяц и сколько часов занимает.'
      : [sum.perHour ? `${Money.rub(sum.perHour)} за час` : null, `стабильных ${Money.rub(sum.stable)}`].filter(Boolean).join(', '));
    const risky = sum.topShare != null && sum.topShare > 0.7;
    h += gap(16) + card(`<div class="row"><p class="strong grow">Зависимость от главного</p><p class="num-strong ${risky ? 'amber' : ''}">${pct(sum.topShare)}</p></div>` + gap(8) +
      bar(sum.topShare || 0, risky ? 'amber' : '') + gap(8) + text(
      sum.topId == null ? 'Появится, когда у источников будут суммы.'
        : sum.earning === 1 ? `Весь доход даёт «${sum.topName}». Второй источник сделает положение устойчивее.`
          : risky ? `«${sum.topName}» даёт больше 70% дохода: потеря этого источника ударит по всему бюджету.`
            : `Главный источник: «${sum.topName}». Денег приносят ${sum.earning} из ${s.sources.length}.`));
    h += gap(24) + label('Источники') + gap(10) + '<div class="stack">' + s.sources.map((x) => sourceRow(d, x)).join('') + '</div>' + gap(12) +
      btn('Добавить источник', null, { go: 'income/edit/0', primary: !s.sources.length });
    h += gap(24) + label('Развитие') + gap(10) + '<div class="stack">' +
      navRow('Новые источники', `Идей в воронке: ${d.funnelIdeas.length} из ${MAX_FUNNEL}`, 'income/funnel') +
      navRow('Дорожная карта на 12 месяцев', s.steps.length ? `Сделано шагов: ${s.steps.filter((x) => x.done).length} из ${s.steps.length}` : 'Шагов пока нет', 'income/roadmap') +
      card(`<p class="strong">Деление поступлений</p><p class="dim">Прибыль ${s.settings.split.profit}%, себе ${s.settings.split.owner}%, налоги ${s.settings.split.tax}%, расходы ${s.settings.split.opex}%</p>`, { act: 'incSplit' }) + '</div>';
    h += tipSlot(d, 'INCOME');
    return page(topBar('Доходы'), h, btn('Внести поступление', null, { primary: s.sources.length > 0, go: 'income/receipt/0', disabled: !s.sources.length }));
  },

  'income/source/:id'(d, { id }) {
    const s = d.s.sources.find((x) => x.id === id);
    if (!s) { replace('income'); return null; }
    const st = d.summary.stats[s.id];
    const receipts = d.s.receipts.filter((r) => r.sourceId === id).sort((a, b) => b.day - a.day || b.id - a.id);
    let h = text(`${inc.SOURCE_TYPES[s.type]}, в месяц`) + hero(Money.rub(s.monthly), s.monthly > 0 ? '' : 'faint');
    h += card(lv('Доля в доходе', pct(st?.share)) + lv('Доход за час', st?.perHour ? Money.rub(st.perHour) : 'нет') +
      lv('Часов в неделю', s.hoursWeek > 0 ? Ru.decimal(s.hoursWeek) : 'нет') + lv('Получено за 30 дней', Money.rub(d.received30[s.id] || 0)) +
      lv('Стабильность', inc.STABILITY[s.stability].toLowerCase()));
    h += gap(12) + card(label('Позиционирование одной фразой') + gap(4) +
      `<p class="${s.positioning ? '' : 'amber'}">${esc(s.positioning || 'Не записано. Для кого это, что даёт и чем отличается: одна фраза.')}</p>`, { act: 'incPositioning', d: { id } });
    const rated = s.parts.filter((p) => p > 0);
    const weak = rated.length === 5 ? s.parts.indexOf(Math.min(...s.parts)) : -1;
    h += gap(12) + card(`<div class="row"><p class="label grow">Пять частей бизнеса</p><p class="faint">от 1 до 5</p></div>` +
      inc.BUSINESS_PARTS.map((title, i) => `<div class="row" style="padding:5px 0"><span class="grow">${title}</span>${rate('part' + i, s.parts[i], { act: 'incPart', d: { id, index: i }, title })}</div>`).join('') +
      (weak >= 0 && s.parts[weak] <= 3 ? gap(6) + text(`Слабое место: ${inc.BUSINESS_PARTS[weak].toLowerCase()}. Оно тянет вниз остальные, начни с него.`, 'amber') : '') +
      gap(4) + text('«Сам себе MBA», Джош Кауфман', 'faint'));
    const repeat = receipts.filter((r) => r.repeatClient).length;
    h += gap(12) + card(label('Повторные клиенты') + (receipts.length
      ? lv('Поступлений всего', String(receipts.length)) + lv('От повторных клиентов', `${repeat} (${Math.round(repeat * 100 / receipts.length)}%)`)
      : text('Появятся после первых поступлений: отмечай, когда платит тот же клиент.', 'faint')));
    if (receipts.length) {
      h += gap(20) + label('Поступления') + receipts.slice(0, 30).map((r) =>
        `<button class="listrow" data-act="incDelReceipt" data-id="${r.id}"><span class="grow" style="flex:1"><span>${esc(Ru.relativeDay(r.day, d.today))}</span><br><span class="faint">${esc(
          [r.repeatClient ? 'повторный клиент' : null, r.split ? `себе ${Money.rub(r.owner)}, прибыль ${Money.rub(r.profit)}` : null].filter(Boolean).join(', ') || 'без деления')}</span></span><span class="num">${esc(Money.rub(r.amount))}</span></button>`).join('');
    }
    h += tipSlot(d, 'SOURCE');
    return page(topBar(s.name, { right: small('Изменить', null, { go: `income/edit/${id}` }) }), h, btn('Внести поступление', null, { primary: true, go: `income/receipt/${id}` }));
  },

  'income/edit/:id'(d, { id }) {
    const s = d.s.sources.find((x) => x.id === id);
    const h = '<div class="stack14">' + field('name', 'Название', s?.name || '', { max: 40 }) + label('Тип') + typeChips(s?.type || 'SERVICES') +
      field('monthly', 'Сумма в месяц', rubInput(s?.monthly || 0), { kind: 'money', suffix: '₽', hint: 'Сколько источник приносит в среднем. Пусто, если пока ничего' }) +
      field('hours', 'Часов в неделю', s?.hoursWeek ? String(s.hoursWeek).replace('.', ',') : '', { kind: 'decimal', suffix: 'ч', hint: 'Нужно, чтобы посчитать доход за час', max: 5 }) +
      label('Стабильность') + seg('stability', inc.STABILITY.map((t, i) => [i, t]), s?.stability ?? 0) + '</div>';
    return page(topBar(s ? 'Источник' : 'Новый источник'), h,
      btn('Сохранить', 'incSaveSource', { primary: true, d: { id } }) + (s ? `<div style="text-align:center">${link('Удалить источник', 'incDeleteSource', { id })}</div>` : ''));
  },

  'income/receipt/:id'(d, { id }) {
    const ui = app.ui;
    if (ui.digits === undefined) Object.assign(ui, { digits: '', sourceId: id || (d.s.sources.length === 1 ? d.s.sources[0].id : 0), repeat: false, split: null });
    const src = d.s.sources.find((x) => x.id === ui.sourceId);
    const canSplit = !!src && inc.splits(src.type);
    const doSplit = canSplit && (ui.split ?? true);
    const amount = digitsToKop(ui.digits);
    const split = d.s.settings.split;
    const parts = inc.split(amount, split);
    let h = '<div style="display:flex;flex-direction:column;height:100%">' + hero(Money.rub(amount), amount > 0 ? '' : 'faint') + gap(8) +
      '<div style="flex:1;overflow-y:auto">' + label('Источник') + gap(8) + '<div class="wrap">' +
      d.s.sources.map((x) => chip(x.name, x.id === ui.sourceId, 'incPickSource', { id: x.id })).join('') + '</div>' + gap(12) + '<div class="wrap">' +
      chip('Повторный клиент', ui.repeat, 'incToggle', { k: 'repeat' }) + (canSplit ? chip('Разделить сумму', doSplit, 'incToggle', { k: 'split' }) : '') + '</div>';
    if (doSplit && amount > 0) {
      h += gap(12) + card(lv(`Прибыль, ${split.profit}%`, Money.rub(parts.profit)) + lv(`Оплата себе, ${split.owner}%`, Money.rub(parts.owner), { strong: true }) +
        lv(`Налоги, ${split.tax}%`, Money.rub(parts.tax)) + lv(`Расходы, ${split.opex}%`, Money.rub(parts.opex)));
    }
    h += tipSlot(d, 'RECEIPT') + gap(8) + '</div>' + keypad() + '</div>';
    return `<div class="page">${topBar('Поступление', { close: true })}<div style="flex:1;min-height:0">${h}</div><div class="foot">` +
      btn('Готово', 'incAddReceipt', { primary: true, disabled: !(amount > 0 && src) }) + '</div></div>';
  },

  'income/funnel'(d) {
    const ideas = [...d.funnelIdeas].sort((a, b) => d.funnelOrder[a.id] - d.funnelOrder[b.id]);
    let h = text(`До ${MAX_FUNNEL} идей. Порядок считается сам: выше то, что проще запустить, дешевле, быстрее даёт деньги, меньше рискует и лучше растёт.`) + gap(12) + '<div class="stack">';
    h += ideas.map((f) => card(`<div class="row"><span class="num-strong ${d.funnelOrder[f.id] === 1 ? 'accent' : 'faint'}">${d.funnelOrder[f.id]}</span><p class="strong grow">${esc(f.name)}</p>${small('Изменить', null, { go: `income/funnel/${f.id}` })}</div>` +
      text(`${inc.SOURCE_TYPES[f.type]}, оценка ${inc.funnelScore(f)} из 25`) +
      text(`Сложность ${f.difficulty}, риск ${f.risk}, рост ${f.scalability}. Старт ${Money.rub(f.startCost)}, первый доход через ${Ru.days(f.daysToIncome)}.`, 'faint') + gap(8) +
      seg('status' + f.id, Object.entries(inc.FUNNEL_STATUS).slice(0, 3).map(([v, t]) => [v, t]), f.status, 'incFunnelStatus').replace('<div class="seg"', `<div class="seg" data-id="${f.id}"`) +
      (f.status === 'LAUNCHED' ? gap(8) + btn('Приносит деньги: в источники дохода', 'incPromote', { d: { id: f.id } }) : ''))).join('') + '</div>' + gap(12);
    h += ideas.length < MAX_FUNNEL ? btn('Добавить идею', null, { go: 'income/funnel/0', primary: !ideas.length }) : text('Воронка заполнена: доведи идею до денег или удали слабую.', 'amber');
    return page(topBar('Новые источники'), h);
  },

  'income/funnel/:id'(d, { id }) {
    const f = d.s.funnel.find((x) => x.id === id);
    const row = (name, title, value) => `<div class="row" style="padding:5px 0"><span class="grow">${title}</span>${rate(name, value, { allowZero: false, title })}</div>`;
    const h = '<div class="stack14">' + field('name', 'Название', f?.name || '', { max: 40 }) + label('Тип') + typeChips(f?.type || 'SERVICES') +
      `<div>${label('Оценки от 1 до 5')}${row('difficulty', 'Сложность запуска', f?.difficulty ?? 3)}${row('risk', 'Риск', f?.risk ?? 3)}${row('scalability', 'Масштабируемость', f?.scalability ?? 3)}</div>` +
      field('cost', 'Стартовые затраты', rubInput(f?.startCost || 0), { kind: 'money', suffix: '₽' }) +
      field('days', 'Срок до первого дохода', String(f?.daysToIncome ?? 30), { kind: 'int', suffix: 'дней', max: 4 }) + '</div>';
    return page(topBar(f ? 'Идея' : 'Новая идея'), h,
      btn('Сохранить', 'incSaveFunnel', { primary: true, d: { id } }) + (f ? `<div style="text-align:center">${link('Удалить идею', 'incDeleteFunnel', { id })}</div>` : ''));
  },

  'income/roadmap'(d) {
    const steps = d.s.steps;
    const cur = D.ym(d.today);
    let h = text(steps.length ? `Сделано шагов: ${steps.filter((x) => x.done).length} из ${steps.length}` : 'Двенадцать месяцев, по несколько шагов на каждый. Начни с текущего.') + gap(12) + '<div class="stack">';
    h += d.roadmapMonths.map((ym) => {
      const list = steps.filter((x) => x.month === ym);
      return card(label(Ru.monthYear(ym) + (ym === cur ? ', сейчас' : '')) + list.map((x) =>
        `<div class="row"><button class="check${x.done ? ' on' : ''}" data-act="incToggleStep" data-id="${x.id}" style="flex:1"><span class="box">${icon('check')}</span><span>${esc(x.text)}</span></button>` +
        `<button class="icon" data-act="incDeleteStep" data-id="${x.id}" aria-label="Удалить шаг" style="opacity:.6">${icon('close')}</button></div>`).join('') +
        link('Добавить шаг', 'incAddStep', { ym }));
    }).join('') + '</div>';
    return page(topBar('Дорожная карта'), h);
  },
};

export const actions = {
  incSplit() {
    const cur = app.store.state.settings.split;
    sheet({
      title: 'Деление поступлений',
      body: text('Каждое поступление от услуг и бизнеса делится на четыре части. Прибыль откладывается первой.') +
        `<div class="row">${field('profit', 'Прибыль', cur.profit, { kind: 'int', suffix: '%', max: 3 })}${field('owner', 'Себе', cur.owner, { kind: 'int', suffix: '%', max: 3 })}</div>` +
        `<div class="row">${field('tax', 'Налоги', cur.tax, { kind: 'int', suffix: '%', max: 3 })}${field('opex', 'Расходы', cur.opex, { kind: 'int', suffix: '%', max: 3 })}</div><p data-total class="dim"></p>`,
      valid: (f) => ['profit', 'owner', 'tax', 'opex'].reduce((a, k) => a + toInt(f(k)), 0) === 100,
      onChange: (f, el) => {
        const total = ['profit', 'owner', 'tax', 'opex'].reduce((a, k) => a + toInt(f(k)), 0);
        const p = el.querySelector('[data-total]'); p.textContent = total === 100 ? 'В сумме 100%' : `В сумме ${total}%, должно быть 100%`; p.className = total === 100 ? 'green' : 'amber';
      },
      onConfirm: (f) => app.store.setSplit({ profit: toInt(f('profit')), owner: toInt(f('owner')), tax: toInt(f('tax')), opex: toInt(f('opex')) }),
    });
  },
  incPositioning({ id }) {
    const s = app.store.state.sources.find((x) => x.id === Number(id));
    sheet({
      title: 'Позиционирование', focus: true,
      body: text('Займи одну позицию в голове клиента и не пытайся быть всем для всех.') + text('«Позиционирование: битва за умы», Эл Райс и Джек Траут', 'faint') +
        field('text', 'Одна фраза', s.positioning, { kind: 'area', max: 140 }),
      onConfirm: (f) => app.store.updateSource(s.id, () => ({ positioning: f('text') })),
    });
  },
  incPart({ id, index, value }) {
    app.store.updateSource(Number(id), (s) => { const parts = [...s.parts]; parts[Number(index)] = Number(value); return { parts }; });
  },
  incDelReceipt({ id }) {
    const r = app.store.state.receipts.find((x) => x.id === Number(id));
    confirmDialog({ title: 'Удалить поступление?', text: `${Money.rub(r.amount)} от ${Ru.dayMonth(r.day)}.`, run: () => app.store.deleteReceipt(r.id) });
  },
  incSaveSource({ id }) {
    const f = pageReader();
    if (!f('name')) { notice('Впиши название'); return; }
    const old = app.store.state.sources.find((x) => x.id === Number(id));
    app.store.saveSource({ ...(old || {}), name: f('name'), type: f('type'), monthly: toKop(f('monthly')), hoursWeek: toNum(f('hours')), stability: Number(f('stability')) });
    back();
  },
  incDeleteSource({ id }) {
    const s = app.store.state.sources.find((x) => x.id === Number(id));
    confirmDialog({ title: `Удалить «${s.name}»?`, text: 'Вместе с ним удалятся его поступления.', run: () => { app.store.deleteSource(s.id); replace('income'); } });
  },
  incPickSource({ id }) { app.ui.sourceId = Number(id); app.ui.split = null; render(); },
  incToggle({ k }) {
    if (k === 'repeat') app.ui.repeat = !app.ui.repeat; else app.ui.split = !(app.ui.split ?? true);
    render();
  },
  key(k) {
    if (app.ui.digits === undefined) return;
    app.ui.digits = keyApply(app.ui.digits, k); render();
  },
  incAddReceipt() {
    const ui = app.ui, st = app.store.state;
    const src = st.sources.find((x) => x.id === ui.sourceId);
    const amount = digitsToKop(ui.digits);
    if (!src || amount <= 0 || ui.saved) return;
    ui.saved = true;
    const doSplit = inc.splits(src.type) && (ui.split ?? true);
    const r = app.store.addReceipt(src.id, amount, app.store.today(), ui.repeat, doSplit ? st.settings.split : null);
    notice(`Поступление ${Money.rub(amount)} внесено`);
    back();
    savePrompt(r);
  },
  incFunnelStatus({ id, value }) { const f = app.store.state.funnel.find((x) => x.id === Number(id)); app.store.saveFunnel({ ...f, status: value }); },
  incPromote({ id }) { app.store.promoteFunnel(Number(id)); notice('Идея перенесена в источники дохода'); },
  incSaveFunnel({ id }) {
    const f = pageReader();
    if (!f('name')) { notice('Впиши название'); return; }
    const old = app.store.state.funnel.find((x) => x.id === Number(id));
    const ok = app.store.saveFunnel({ ...(old || {}), name: f('name'), type: f('type'), difficulty: Number(f('difficulty')), risk: Number(f('risk')), scalability: Number(f('scalability')), startCost: toKop(f('cost')), daysToIncome: toInt(f('days')) || 30 });
    if (!ok) notice('Воронка заполнена'); else back();
  },
  incDeleteFunnel({ id }) {
    const f = app.store.state.funnel.find((x) => x.id === Number(id));
    confirmDialog({ title: `Удалить идею «${f.name}»?`, run: () => { app.store.deleteFunnel(f.id); back(); } });
  },
  incToggleStep({ id }) { app.store.toggleStep(Number(id)); },
  incDeleteStep({ id }) { app.store.deleteStep(Number(id)); },
  incAddStep({ ym }) {
    sheet({
      title: `Шаг на ${Ru.monthYear(Number(ym))}`, confirm: 'Добавить', focus: true,
      body: field('text', 'Что сделать', '', { max: 120 }), valid: (f) => !!f('text'),
      onConfirm: (f) => app.store.addStep(Number(ym), f('text')),
    });
  },
};
