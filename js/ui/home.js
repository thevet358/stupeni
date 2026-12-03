// Стартовый экран: ступень, уровень, квесты, босс, совет дня и шесть режимов.
import { Money, Ru, D } from '../core.js';
import { APP_VERSION } from '../app.js';
import { esc, page, gap, label, text, hero, card, bar, navRow, tipSlot, icon } from '../kit.js';
import { pinSet } from '../lock.js';

function modes(d) {
  const sp = d.spend, sv = d.saving, ng = d.nego, v = d.val;
  const lead = v.ranking.find((r) => r.score != null);
  return [
    ['01', 'Доходы', 'Источники, доля каждого, доход за час', 'income',
      d.summary.total > 0 ? `${Money.rub(d.summary.total)} в месяц` + (d.summary.topShare != null ? `, главный источник ${Math.round(d.summary.topShare * 100)}%` : '') : 'Добавь первый источник'],
    ['02', 'Долги', 'Три стратегии и дата свободы', 'debts',
      d.debts.hasDebts ? `Осталось ${Money.rub(d.debts.total)}` + (d.debts.freedomDate ? `, свобода: ${Ru.monthYear(D.ym(d.debts.freedomDate))}` : '') : 'Долгов нет'],
    ['03', 'Расходы', 'Траты, бюджет и утечки', 'spend',
      `Потрачено ${Money.rub(sp.budget.spent)} из ${Money.rub(sp.budget.planned)}` + (sp.leaks.length ? `, утечек: ${sp.leaks.length}` : '')],
    ['04', 'Накопления', 'Подушка и цели', 'save', `Накоплено ${Money.rub(sv.total)}, взнос ${sv.percent}% дохода`],
    ['05', 'Переговоры', 'Скрипты и торг о цене', 'nego',
      ng.profiles.length ? `Профилей: ${ng.profiles.length}, переговоров в журнале: ${ng.log.length}` : 'Добавь первый профиль'],
    ['06', 'Идеи', 'Проверка новых источников', 'ideas',
      v.winner ? `Победитель: ${v.winner.name}, план ${v.tasksDone} из ${v.tasks.length}` : lead ? `Идей: ${v.active.length}, лидер: ${lead.name}`
        : v.active.length ? `Идей: ${v.active.length}, оцени их` : 'Добавь первую идею'],
  ];
}

export const routes = {
  ''(d) {
    const g = d.game;
    let h = gap(20) + text(Ru.weekdayDate(d.today).replace(/^./, (c) => c.toUpperCase())) + gap(4);
    h += text('Ступень финансовой свободы') + hero(`${g.stage.number} из 5`) +
      text(`${g.stage.title}. Дальше: ${g.stage.next.replace(/^./, (c) => c.toLowerCase())}.`) + gap(14);
    h += `<div class="row"><p class="strong grow">Уровень ${g.level.level}</p><p class="num dim">${g.level.into} из ${g.level.need} опыта</p></div>` + gap(6) + bar(g.level.progress);
    if (d.saving.reminderToday && d.saving.monthly > 0) {
      h += gap(16) + card(`<p class="label">Сегодня день накоплений</p><p class="strong">Отложи ${d.saving.percent}%: ${esc(Money.rub(d.saving.reminderAmount))}</p><p class="dim">Сначала взнос, потом всё остальное.</p>`, { go: 'save' });
    }
    h += gap(16) + card(label('Квесты на сегодня' + (g.xpToday > 0 ? `: +${g.xpToday} опыта за день` : '')) + g.quests.map((q) =>
      `<div class="row" style="padding-top:8px;align-items:flex-start"><span class="num ${q.done ? 'green' : 'faint'}" style="width:84px;flex:none">${q.done ? 'сделано' : 'ждёт'}</span><span class="${q.done ? 'dim' : ''}">${esc(q.title)}</span></div>`).join(''));
    h += gap(10) + card(label('Босс недели') + `<p class="strong">${esc(g.boss.title)}</p>` + text(g.boss.rule) + gap(8) +
      bar(g.boss.progress, 's' + (g.boss.defeated ? ' green' : '')) + gap(6) +
      `<p class="${g.boss.defeated ? 'green' : 'faint'}">${esc(g.boss.defeated ? 'Побеждён: +100 опыта' : g.boss.status)}</p>`);
    h += tipSlot(d, 'HOME', 'Совет дня');
    h += gap(24) + '<p class="title">Выбери режим</p>' + gap(12) + '<div class="stack10">' + modes(d).map(([n, title, about, go, status]) =>
      `<button class="mode" data-go="${go}" data-tag="mode_${n}"><span class="n">${n}</span><span class="grow" style="flex:1"><span class="title" style="display:block">${title}</span>` +
      `<span class="dim" style="display:block">${about}</span><span style="display:block;font-weight:500">${esc(status)}</span></span>${icon('chevron')}</button>`).join('') + '</div>';
    h += gap(24) + '<p class="title">Знания и настройки</p>' + gap(12) + '<div class="stack10">' +
      navRow('Обучение', `25 книг: пройдено уроков ${g.lessonsDone}, прочитано книг ${g.booksRead}`, 'learn', { tag: 'open_learn' }) +
      navRow('Обзор месяца', g.review ? 'За этот месяц пройден' : 'Десять вопросов из книг: ещё не пройден', 'learn/review') +
      navRow('Копия и PIN', pinSet() ? 'Вход по PIN включён' : 'Резервная копия, вход по PIN', 'settings', { tag: 'open_settings' }) + '</div>';
    h += gap(20) + text(`Ступени, версия ${APP_VERSION}. Данные хранятся только на этом телефоне.`, 'faint');
    return page('', h);
  },
};
