// Режим «Идеи»: рейтинг, оценки, допущение, обязательства, разговоры, победитель и план запуска.
import { Ru } from '../core.js';
import * as vl from '../domain/validator.js';
import { app, go, back, replace, sheet, confirmDialog, notice } from '../app.js';
import { esc, page, topBar, gap, label, text, hero, card, bar, btn, small, link, seg, rate, check, field, tipSlot } from '../kit.js';

const scoreText = (s) => (s == null ? 'нет' : Ru.decimal(s, 1));
const ideaOf = (id) => app.store.state.val.ideas.find((x) => x.id === Number(id));
const commitments = (i) => i.prepay + i.meeting + i.referral;
const WEEKS = ['Проверка', 'Минимальная версия', 'Первые продажи', 'Итог'];

export const routes = {
  ideas(d) {
    const v = d.val, leader = v.ranking.find((r) => r.score != null), w = v.winner;
    let h;
    if (!v.active.length) {
      h = '<p class="lead dim">Запиши до пяти идей заработка и оцени каждую по восьми критериям. Приложение соберёт рейтинг, а лидера стоит проверить разговорами с клиентами, прежде чем тратить время и деньги.</p>';
    } else if (w) {
      h = text(`Победитель: ${w.name}`) + hero(`${v.tasksDone} из ${v.tasks.length}`) +
        text(v.planWeek > 4 ? 'Задач плана сделано. 30 дней прошли: пора решать, продолжать или закрыть.' : `Задач плана сделано. Идёт неделя ${v.planWeek} из 4, цель: первая продажа.`) + gap(12) + btn('План на 30 дней', null, { primary: true, go: 'ideas/plan' });
    } else if (leader) {
      h = text(`Лидер: ${leader.name}`) + hero(`${scoreText(leader.score)} из 5`) +
        text(leader.commitments === 0 ? 'Пока это только твоя оценка. Проверь её: ни одного обязательства от клиентов ещё нет.' : `Обязательств от клиентов: ${leader.commitments}. Это весомее любых оценок.`, leader.commitments === 0 ? 'amber' : 'dim');
    } else h = '<p class="lead dim">Оцени идеи: открой каждую и поставь оценки по критериям.</p>';
    if (v.ranking.length) {
      h += gap(20) + label('Рейтинг') + gap(8) + '<div class="stack">' + v.ranking.map((r) => {
        const isW = w && r.id === w.id;
        const notes = [isW ? 'победитель' : null, r.complete ? null : `оценено ${r.rated} из 8`, r.commitments > 0 ? `обязательств: ${r.commitments}` : 'обязательств нет'].filter(Boolean).join(', ');
        return card(`<div class="row"><span class="num-strong ${r.place === 1 && r.score != null ? 'accent' : 'faint'}">${r.place}</span><p class="strong grow">${esc(r.name)}</p><span class="num-strong ${r.score == null ? 'faint' : ''}">${scoreText(r.score)}</span></div>` +
          gap(8) + bar(((r.score ?? 1) - 1) / 4, 's') + gap(8) + `<p class="${isW ? 'green' : r.complete ? 'dim' : 'amber'}">${esc(notes)}</p>`, { go: `ideas/item/${r.id}` });
      }).join('') + '</div>';
    }
    h += gap(12);
    if (v.canAdd) {
      h += btn('Добавить идею', 'idAdd', { primary: !v.active.length });
      if (v.importable.length) h += gap(8) + btn('Взять из воронки доходов', 'idImport');
    } else h += text('В работе пять идей: это предел. Удали слабую, чтобы добавить новую.', 'faint');
    h += gap(8) + btn('Веса критериев', null, { go: 'ideas/weights' });
    const promoted = v.ideas.filter((i) => i.sourceId != null);
    if (promoted.length) h += gap(24) + label('Стали источниками дохода') + promoted.map((i) => `<p class="green" style="padding-top:6px">${esc(i.name)}</p>`).join('');
    h += tipSlot(d, 'IDEAS');
    return page(topBar('Идеи'), h);
  },

  'ideas/weights'(d) {
    const v = d.val;
    return page(topBar('Веса критериев'), text('Чем больше вес, тем сильнее критерий влияет на рейтинг. Если сейчас важны быстрые деньги, подними скорость и лёгкость старта.') + gap(8) +
      vl.CRITERIA.map((c, i) => `<div class="row" style="padding:5px 0"><span class="grow">${c.title}</span>${rate('w' + i, v.weights[i], { act: 'idWeight', d: { i }, allowZero: false, title: c.title })}</div>`).join('') + gap(12) +
      btn(`Сбросить: все по ${vl.DEFAULT_WEIGHT}`, 'idWeightsReset'));
  },

  'ideas/item/:id'(d, { id }) {
    const v = d.val, idea = v.ideas.find((x) => x.id === id);
    if (!idea || idea.sourceId != null) { replace('ideas'); return null; }
    const rank = v.ranking.find((r) => r.id === id), isW = v.winner && v.winner.id === id;
    const score = vl.score(idea.scores, v.weights), weak = vl.weakest(idea.scores, v.weights);
    const talks = v.talks.filter((t) => t.ideaId === id);
    let h = text(rank ? `Место ${rank.place} из ${v.ranking.length}` + (isW ? ', победитель' : '') : 'Балл') + hero(score == null ? 'нет оценок' : `${scoreText(score)} из 5`, score == null ? 'faint s' : '') +
      text(score == null ? 'Поставь оценки. Пять это всегда хорошо для тебя.' : weak ? `Слабое место: ${weak.title.toLowerCase()} (${weak.low}).` : 'Явных слабых мест нет. Теперь проверь оценки разговорами.', weak ? 'amber' : 'dim');
    h += gap(16) + card(label('Оценки, от 1 до 5') + vl.CRITERIA.map((c, i) =>
      gap(10) + `<p class="strong">${c.title}</p>` + text(`1: ${c.low}, 5: ${c.high}`, 'faint') + gap(6) + rate('s' + i, idea.scores[i], { act: 'idScore', d: { id, i }, title: c.title })).join(''));
    h += gap(12) + card(label('Самое рискованное допущение') + `<p class="${idea.assumption ? '' : 'amber'}">${esc(idea.assumption || 'Нажми и запиши: что должно оказаться правдой, чтобы идея сработала?')}</p>` + gap(8) +
      label('Проверка за неделю') + `<p class="${idea.test ? '' : 'faint'}">${esc(idea.test || 'Как проверить это за семь дней без больших затрат?')}</p>`, { act: 'idTexts', d: { id } });
    h += gap(12) + card(label(`Реальные обязательства: ${commitments(idea)}`) + text('Слова «классная идея» не считаются. Считается то, чем человек заплатил: деньги, время, репутация.') + gap(6) +
      [['prepay', 'Предоплата'], ['meeting', 'Встреча'], ['referral', 'Рекомендация']].map(([k, t]) =>
        `<div class="row" style="padding:4px 0"><span class="grow">${t}</span>${small('−', 'idCommit', { d: { id, k, delta: -1 } })}<span class="num-strong ${idea[k] > 0 ? 'green' : 'faint'}" style="min-width:28px;text-align:center">${idea[k]}</span>` +
        `<button class="small" data-act="idCommit" data-id="${id}" data-k="${k}" data-delta="1" aria-label="Добавить: ${t}">+</button></div>`).join(''));
    h += gap(24) + label(`Разговоры с клиентами: ${talks.length}`) + gap(4) + text('Спрашивай о прошлых случаях, а не о том, нравится ли идея.') + gap(8) + '<div class="stack">' +
      talks.map((t) => card(`<div class="row"><p class="strong grow">${esc(t.who)}</p><p class="faint">${esc(Ru.dayMonthShort(t.day))}</p></div>` + text(t.learned), { act: 'idDeleteTalk', d: { id: t.id } })).join('') + '</div>' + gap(8) + btn('Записать разговор', 'idTalk', { d: { id } });
    h += gap(20) + (isW ? btn('План на 30 дней', null, { primary: true, go: 'ideas/plan' }) : btn('Выбрать победителем', 'idWinner', { primary: true, disabled: score == null, d: { id } })) +
      `<div class="row">${link('Переименовать', 'idRename', { id })}<span style="width:16px"></span>${link('Удалить идею', 'idDelete', { id })}</div>`;
    h += tipSlot(d, 'IDEA');
    return page(topBar(idea.name), h);
  },

  'ideas/plan'(d) {
    const v = d.val, w = v.winner;
    if (!w) return page(topBar('План запуска'), '<p class="lead dim">Сначала выбери победителя в рейтинге идей.</p>');
    const over = v.planWeek > 4;
    let h = text(`${w.name}: ` + (over ? '30 дней прошли' : 'идёт неделя')) + hero(over ? `${v.tasksDone} из ${v.tasks.length}` : `${v.planWeek} из 4`) +
      text(`Сделано задач: ${v.tasksDone} из ${v.tasks.length}. Цель месяца: первая продажа.`) + gap(10) + bar(v.tasks.length ? v.tasksDone / v.tasks.length : 0, 'green') + gap(16) + '<div class="stack">' +
      [1, 2, 3, 4].map((week) => card(label(`Неделя ${week}: ${WEEKS[week - 1]}` + (week === v.planWeek ? ', сейчас' : '')) + v.tasks.filter((t) => t.week === week).map((t) =>
        `<div class="row">${check(t.text, t.done, { act: 'idTask', d: { id: t.id } }).replace('class="check', 'style="flex:1" class="check')}<button class="link" data-act="idTaskDelete" data-id="${t.id}" aria-label="Убрать задачу" style="text-decoration:none;font-size:24px;padding:8px 4px 8px 12px">×</button></div>`).join(''))).join('') + '</div>' +
      gap(12) + btn('Добавить свою задачу', 'idTaskAdd') + gap(8) + btn('Первая продажа есть: в источники дохода', 'idPromote');
    h += tipSlot(d, 'LAUNCH');
    return page(topBar('План запуска'), h);
  },
};

export const actions = {
  idAdd() {
    sheet({
      title: 'Новая идея', confirm: 'Добавить', focus: true,
      body: field('name', 'Название идеи', '', { max: 40, hint: 'Коротко: что и для кого' }), valid: (f) => !!f('name'),
      onConfirm: (f) => { if (!app.store.addIdea(f('name'))) notice(`В работе уже ${vl.MAX_IDEAS} идей: закрой или удали одну`); },
    });
  },
  idImport() {
    const list = app.store.derived().val.importable;
    sheet({
      title: 'Из воронки доходов', confirm: 'Закрыть', cancel: 'Отмена',
      body: text('Оценки сложности, риска и масштабируемости перенесутся, остальные ставятся вручную.') +
        list.map((f) => `<div class="row"><span class="grow">${esc(f.name)}</span>${small('Взять', 'idImportOne', { d: { id: f.id } })}</div>`).join(''),
      onConfirm: () => {},
    });
  },
  idImportOne({ id }) {
    const f = app.store.state.funnel.find((x) => x.id === Number(id));
    document.getElementById('sheet-host').innerHTML = '';
    notice(app.store.importFromFunnel(f.id) ? `«${f.name}» взята на проверку` : `В работе уже ${vl.MAX_IDEAS} идей`);
  },
  idWeight({ i, value }) { const w = [...app.store.state.val.weights]; w[Number(i)] = Number(value); app.store.setWeights(w); },
  idWeightsReset() { app.store.setWeights(vl.defaultWeights()); },
  idScore({ id, i, picked }) { app.store.setIdeaScore(Number(id), Number(i), Number(picked)); },
  idTexts({ id }) {
    const idea = ideaOf(id);
    sheet({
      title: 'Допущение и проверка', focus: true,
      body: field('assumption', 'Самое рискованное допущение', idea.assumption, { kind: 'area', max: 160, hint: 'Если оно неверно, идея не работает' }) +
        field('test', 'Как проверить за неделю', idea.test, { kind: 'area', max: 160, hint: 'Дёшево и быстро: объявление, пять звонков, предзаказ' }),
      onConfirm: (f) => app.store.updateIdea(idea.id, () => ({ assumption: f('assumption'), test: f('test') })),
    });
  },
  idCommit({ id, k, delta }) { app.store.updateIdea(Number(id), (i) => ({ [k]: Math.max(0, i[k] + Number(delta)) })); },
  idTalk({ id }) {
    sheet({
      title: 'Разговор', confirm: 'Записать', focus: true,
      body: field('who', 'С кем разговор', '', { max: 40 }) + field('learned', 'Что стало известно', '', { kind: 'area', max: 200, hint: 'Факты о прошлом: как решалась проблема, сколько за это платили. Комплименты не записывай' }),
      valid: (f) => !!f('who') && !!f('learned'),
      onConfirm: (f) => { app.store.addTalk(Number(id), f('who'), f('learned')); notice('Разговор записан: +15 опыта'); },
    });
  },
  idDeleteTalk({ id }) {
    const t = app.store.state.val.talks.find((x) => x.id === Number(id));
    confirmDialog({ title: `Удалить разговор с «${t.who}»?`, run: () => app.store.deleteTalk(t.id) });
  },
  idWinner({ id }) {
    const idea = ideaOf(id), had = app.store.state.val.winnerId;
    confirmDialog({
      title: `Выбрать «${idea.name}» победителем?`, confirm: 'Выбрать',
      text: (commitments(idea) === 0 ? 'У идеи нет ни одного обязательства от клиентов: выбор только по твоим оценкам. ' : '') + 'Соберётся план на 30 дней до первой продажи.' + (had ? ' План прежнего победителя заменится.' : ''),
      run: () => { app.store.chooseWinner(idea.id); notice(`Победитель: «${idea.name}». План на 30 дней собран`); go('ideas/plan'); },
    });
  },
  idRename({ id }) {
    const idea = ideaOf(id);
    sheet({ title: 'Название идеи', focus: true, body: field('name', 'Название идеи', idea.name, { max: 40 }), valid: (f) => !!f('name'), onConfirm: (f) => app.store.updateIdea(idea.id, () => ({ name: f('name') })) });
  },
  idDelete({ id }) {
    const idea = ideaOf(id);
    confirmDialog({ title: `Удалить идею «${idea.name}»?`, text: 'Оценки, разговоры и план по ней тоже удалятся.', run: () => { app.store.deleteIdea(idea.id); replace('ideas'); } });
  },
  idTask({ id }) { app.store.toggleTask(Number(id)); },
  idTaskDelete({ id }) {
    const t = app.store.state.val.tasks.find((x) => x.id === Number(id));
    confirmDialog({ title: 'Убрать задачу?', text: t.text, confirm: 'Убрать', run: () => app.store.deleteTask(t.id) });
  },
  idTaskAdd() {
    const v = app.store.derived().val;
    sheet({
      title: 'Своя задача', confirm: 'Добавить', focus: true,
      body: field('text', 'Что сделать', '', { max: 120 }) + label('Неделя') + seg('week', [[1, '1'], [2, '2'], [3, '3'], [4, '4']], Math.min(4, Math.max(1, v.planWeek))),
      valid: (f) => !!f('text'), onConfirm: (f) => app.store.addTask(v.winner.id, Number(f('week')), f('text')),
    });
  },
  idPromote() {
    const w = app.store.derived().val.winner;
    confirmDialog({
      title: `Перенести «${w.name}» в источники дохода?`, confirm: 'Перенести', text: 'Идея появится в режиме «Доходы» как новый источник и освободит место в списке идей.',
      run: () => { app.store.promoteIdea(w.id); notice(`«${w.name}» теперь в источниках дохода`); replace('ideas'); },
    });
  },
};
