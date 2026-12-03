// Обучение (25 книг), обзор месяца, резервная копия и PIN.
import { Ru, D } from '../core.js';
import * as kn from '../domain/knowledge.js';
import { xpOf, xpTitle } from '../domain/game.js';
import { app, go, back, sheet, confirmDialog, pageReader, notice, saveFile, pickFile, APP_VERSION, todayIso } from '../app.js';
import { esc, page, topBar, gap, label, text, hero, card, bar, btn, small, field, tipSlot } from '../kit.js';
import * as lock from '../lock.js';

export const routes = {
  learn(d) {
    const g = d.game, total = kn.books().length;
    let h = text('Пройдено уроков') + hero(`${g.lessonsDone} из ${total}`) +
      text(`Каждая книга это урок: ключевые идеи, одно задание внутри приложения и отметка «книга прочитана». Прочитано книг: ${g.booksRead}.`) + gap(10) + bar(g.lessonsDone / total, 'green') + gap(12) +
      btn(g.review ? 'Обзор месяца: пройден' : 'Обзор месяца: 10 вопросов', null, { go: 'learn/review' });
    for (const [branch, title] of Object.entries(kn.BRANCHES)) {
      h += gap(24) + label(title);
      if (branch === 'INVESTING' && g.stage.number < kn.INVEST_STAGE) h += text('Уроки открыты, но советы о вложении денег появятся со ступени 2: когда долгов нет и стартовая подушка собрана.', 'faint');
      h += gap(8) + '<div class="stack">' + kn.books().filter((b) => b.branch === branch).map((b) => {
        const l = g.lesson(b.id), parts = [l.ideas, l.task, l.read].filter(Boolean).length;
        const line = [l.ideas ? 'урок пройден' : 'урок не пройден', l.task ? 'задание сделано' : null, l.read ? 'книга прочитана' : null].filter(Boolean).join(', ');
        return card(`<p class="strong">${esc(b.title)}</p>` + text(b.author) + gap(4) + `<p class="${parts === 3 ? 'green' : parts ? '' : 'faint'}">${line}</p>`, { go: `learn/book/${b.id}` });
      }).join('') + '</div>';
    }
    return page(topBar('Обучение'), h);
  },

  'learn/book/:id'(d, { id }) {
    const b = kn.book(id);
    if (!b) { go('learn'); return null; }
    const l = d.game.lesson(id);
    let h = `<p class="title">${esc(b.title)}</p>` + text(`${b.author}. ${kn.BRANCHES[b.branch]}`) + gap(16) + label('Ключевые идеи') + gap(8) + '<div class="stack">' +
      kn.ideas(b).map((c, i) => card(`<div class="row" style="align-items:flex-start"><span class="num-strong faint">${i + 1}</span><p class="lead grow">${esc(c.text)}</p></div>`)).join('') + '</div>' + gap(12) +
      (l.ideas ? '<p class="strong green">Урок пройден</p>' : btn(`Идеи понятны: +${xpOf('LESSON')} опыта`, 'lnMark', { primary: true, d: { id, part: 'ideas' } }));
    h += gap(20) + card(label('Задание') + gap(4) + `<p class="lead">${esc(b.task)}</p>` + gap(10) + `<div class="wrap" style="align-items:center">${small('Открыть нужный экран', null, { go: b.route })}` +
      (l.task ? '<span class="strong green">сделано</span>' : small(`Задание сделано: +${xpOf('LESSON_TASK')}`, 'lnMark', { d: { id, part: 'task' } })) + '</div>');
    h += gap(10) + card(label('Книга целиком') + gap(4) + text('Урок это выжимка принципов, а не замена книге. Когда книга прочитана целиком, отметь это здесь.') + gap(10) +
      (l.read ? '<p class="strong green">Книга прочитана</p>' : small(`Книга прочитана: +${xpOf('BOOK_READ')}`, 'lnMark', { d: { id, part: 'read' } })));
    const more = b.cards.slice(6);
    if (more.length) h += gap(20) + label('Ещё из этой книги') + more.map((c) => `<p class="dim" style="padding-top:8px">${esc(c.text)}</p>`).join('');
    return page(topBar('Урок'), h);
  },

  'learn/review'(d) {
    const g = d.game, saved = g.review?.answers || [];
    let h = text(`${Ru.monthYear(D.ym(d.today))}. Десять вопросов из книг. Отвечай коротко и честно: ответы останутся здесь, через месяц сравнишь.`) + gap(14) + '<div class="stack14">' +
      kn.REVIEW.map((q, i) => field('a' + i, `${i + 1}. ${q.text}`, saved[i] || '', { kind: 'area', max: 300, hint: kn.signature(kn.book(q.bookId)) })).join('') + '</div>' + tipSlot(d, 'REVIEW');
    if (g.oldReviews.length) {
      h += gap(20) + label(`Прошлые обзоры: ${g.oldReviews.length}`) + gap(8) + '<div class="stack">' + g.oldReviews.map((r) => card(label(Ru.monthYear(r.ym)) +
        r.answers.map((a, i) => (a ? `<p class="faint" style="padding-top:8px">${esc(kn.REVIEW[i]?.text || '')}</p><p>${esc(a)}</p>` : '')).join(''))).join('') + '</div>';
    }
    return page(topBar('Обзор месяца'), h, btn(g.review ? 'Сохранить изменения' : `Сохранить: +${xpOf('REVIEW')} опыта`, 'lnReview', { primary: true }) +
      `<p class="faint" style="padding-top:8px">Опыт начисляется от пяти ответов.</p>`);
  },

  settings(d) {
    const g = d.game, pin = lock.pinSet();
    let h = card(label('Резервная копия') + gap(4) + text('Все данные шести режимов, опыт и уроки одним файлом. Файл не зашифрован: храни его там, куда нет доступа у посторонних. PIN в копию не входит.') + gap(10) +
      btn('Сохранить копию в файл', 'stExport') + gap(8) + btn('Восстановить из файла', 'stImport') + gap(8) + btn('Траты в CSV для таблиц', 'stCsv'));
    h += gap(12) + card(label('Вход по PIN') + gap(4) + text(pin ? 'PIN спрашивается при каждом открытии приложения.' : 'Четыре цифры при каждом открытии приложения.') +
      text('Забытый PIN восстановить нельзя: сначала сохрани резервную копию.', 'amber') + gap(10) + btn(pin ? 'Сменить PIN' : 'Включить PIN', 'stPin') + (pin ? gap(8) + btn('Отключить PIN', 'stPinOff') : ''));
    h += gap(12) + card(label('Где лежат данные') + gap(4) +
      text('Только в памяти этого телефона, внутри значка «Ступени» на экране «Домой». Если удалить значок или очистить данные сайтов в Safari, записи пропадут: сохраняй копию хотя бы раз в месяц.') + gap(10) + btn('Стереть все данные', 'stReset'));
    h += gap(24) + label(`За что начислен опыт: всего ${g.xp}`) + (g.recent.length ? '' : `<p class="dim" style="padding-top:6px">Пока пусто. Опыт дают действия: закрытый день, платёж по долгу, взнос, урок.</p>`) +
      g.recent.map((e) => `<div class="row" style="padding:6px 0"><span class="grow">${esc(xpTitle(e.kind))}</span><span class="num green">+${e.xp}</span></div>`).join('') + gap(16) + text(`Версия ${APP_VERSION}`, 'faint');
    return page(topBar('Копия и PIN'), h);
  },
};

export const actions = {
  lnMark({ id, part }) {
    app.store.markLesson(Number(id), part);
    const kind = { ideas: 'LESSON', task: 'LESSON_TASK', read: 'BOOK_READ' }[part];
    notice(`${xpTitle(kind)}: +${xpOf(kind)} опыта`);
  },
  lnReview() {
    const f = pageReader();
    const answers = kn.REVIEW.map((_, i) => f('a' + i));
    if (!answers.some(Boolean)) { notice('Ответь хотя бы на один вопрос'); return; }
    app.store.saveReview(answers);
    notice('Обзор месяца сохранён');
    back();
  },
  async stExport() { if (await saveFile(`stupeni-${todayIso()}.json`, app.store.exportJson(APP_VERSION), 'application/json')) notice('Копия готова: сохрани файл в «Файлы»'); },
  async stCsv() { await saveFile(`stupeni-traty-${todayIso()}.csv`, app.store.expensesCsv(), 'text/csv'); },
  stImport() {
    pickFile('.json,application/json', (textContent) => confirmDialog({
      title: 'Заменить все данные данными из файла?', text: 'Текущие данные приложения будут удалены и заменены копией. Отменить это нельзя.', confirm: 'Заменить',
      run: () => notice(app.store.importJson(textContent).message),
    }));
  },
  stPin() {
    sheet({
      title: lock.pinSet() ? 'Новый PIN' : 'PIN для входа', focus: true,
      body: field('a', 'Четыре цифры', '', { kind: 'int', max: 4 }) + field('b', 'Ещё раз', '', { kind: 'int', max: 4 }),
      valid: (f) => f('a').length === 4 && f('a') === f('b'),
      onChange: (f, el) => { const h = el.querySelector('[data-hint="b"]'); h.textContent = f('b').length === 4 && f('a') !== f('b') ? 'Не совпадает' : ''; h.className = 'amber'; },
      onConfirm: (f) => { lock.setPin(f('a')).then(() => { notice('PIN установлен'); app.store.settle(); }); },
    });
  },
  stPinOff() { confirmDialog({ title: 'Отключить вход по PIN?', text: 'Приложение будет открываться без проверки.', confirm: 'Отключить', run: () => { lock.clearPin(); notice('PIN отключён'); app.store.settle(); } }); },
  stReset() {
    confirmDialog({ title: 'Стереть все данные?', text: 'Удалятся все записи шести режимов, опыт и уроки. Вернуть их можно только из резервной копии.', confirm: 'Стереть', run: () => { app.store.reset(); notice('Данные стёрты'); go(''); } });
  },
};
