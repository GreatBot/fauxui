/*
 * Example scene: add a task with a due date, then tick it off.
 * The loop starts and ends on the same frame: the new task is completed and disappears.
 * One scene for every device: the markup switches to the phone layout on narrow screens,
 * and the cursor aims at elements, so its path fits either layout.
 */
const CHECK = '<svg viewBox="0 0 12 12"><path d="M2.5 6.2 5 8.6 9.6 3.6" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const CAL = '<svg width="13" height="13" viewBox="0 0 16 16"><rect x="2" y="3" width="12" height="11" rx="2" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M2 7h12M5.5 1.5v3M10.5 1.5v3" stroke="currentColor" stroke-width="1.4"/></svg>';
const PLUS = '<svg width="24" height="24" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>';

const STRINGS = {
  en: {
    inbox: 'Inbox', today: 'Today', upcoming: 'Upcoming', projects: 'Projects', sub: '4 tasks',
    newTask: '+ New task', placeholder: 'Task name', due: 'Due date', add: 'Add',
    when: [['Today', 'Wed'], ['Tomorrow', 'Thu'], ['Next week', 'Mon']],
    text: 'Send the Q3 report to Anna',
    tasks: [['Review onboarding flow', 'Today'], ['Book flights for the offsite', ''], ['Update pricing page copy', '']],
  },
  ru: {
    inbox: 'Входящие', today: 'Сегодня', upcoming: 'Скоро', projects: 'Проекты', sub: '4 задачи',
    newTask: '+ Задача', placeholder: 'Название задачи', due: 'Срок', add: 'Добавить',
    when: [['Сегодня', 'ср'], ['Завтра', 'чт'], ['На неделе', 'пн']],
    text: 'Отправить Анне отчёт за квартал',
    tasks: [['Проверить онбординг', 'Сегодня'], ['Купить билеты на выезд', ''], ['Обновить страницу тарифов', '']],
  },
};

const task = (text, due = '', cls = '') =>
  `<div class="task ${cls}"><div class="task-in"><span class="check">${CHECK}</span><span class="txt">${text}</span>${due ? `<span class="chip">${due}</span>` : ''}</div></div>`;

export default {
  duration: 10,
  size: { w: 800, h: 500 },
  poster: 6.8,
  shots: [
    { name: 'composer', t: 3.75, mark: '.composer-in' },
    { name: 'due-menu', t: 4.6, mark: ['.menu', '.composer .chip'] },
    { name: 'added', t: 6.8, mark: '.task.is-new .task-in' },
  ],

  html({ size, locale, os }) {
    const s = STRINGS[locale] ?? STRINGS.en;
    const phone = size.w < 700;
    return `
    <div class="app ${phone ? 'is-phone' : ''}" data-os="${os}">
      <aside class="side">
        <div class="brand"><span class="logo">T</span>Tasks</div>
        <div class="nav is-on">${s.inbox}<b>3</b></div>
        <div class="nav">${s.today}<b>1</b></div>
        <div class="nav">${s.upcoming}</div>
        <div class="nav">${s.projects}</div>
      </aside>
      <main class="main">
        <div class="head"><h1>${s.inbox}</h1><div class="sub">${s.sub}</div>${phone ? '' : `<span class="btn new">${s.newTask}</span>`}</div>
        <div class="list">
          <div class="composer"><div class="composer-in">
            <div class="input"><span class="ph">${s.placeholder}</span><span class="typed"></span></div>
            <div class="row"><span class="chip">${CAL}<span class="due">${s.due}</span></span><span class="btn add">${s.add}</span></div>
          </div></div>
          ${task(s.text, s.when[1][0], 'is-new')}
          ${s.tasks.map(([text, due]) => task(text, due)).join('')}
          <div class="menu">${s.when.map(([a, b]) => `<div class="it">${a}<span>${b}</span></div>`).join('')}</div>
        </div>
        ${phone ? `<span class="fab new">${PLUS}</span>
        <nav class="tabs">${[s.inbox, s.today, s.upcoming, s.projects].map((x, i) => `<span class="tab ${i ? '' : 'is-on'}"><i></i>${x}</span>`).join('')}</nav>` : ''}
      </main>
    </div>`;
  },

  setup(root, kit) {
    const $ = (s) => root.querySelector(s);
    const s = STRINGS[kit.locale] ?? STRINGS.en;
    this.s = s;
    this.el = {
      newBtn: $('.new'),
      addBtn: $('.btn.add'),
      composer: $('.composer'),
      composerH: $('.composer-in').offsetHeight + 10,
      ph: $('.ph'),
      typed: $('.typed'),
      dueChip: $('.composer .chip'),
      due: $('.due'),
      menu: $('.menu'),
      items: [...root.querySelectorAll('.menu .it')],
      fresh: $('.task.is-new'),
      freshIn: $('.task.is-new .task-in'),
      freshH: $('.task.is-new .task-in').offsetHeight,
    };
    // Waypoints aim at elements (their centre as laid out at that moment) or at % of the screen.
    const rest = { x: '72%', y: '78%' };
    this.cursor = kit.makeCursor(
      root,
      [
        { t: 0, ...rest },
        { t: 0.6, ...rest },
        { t: 1.4, at: '.new' },
        { t: 2.0, at: '.new' },
        { t: 2.5, x: '66%', y: '46%' },
        { t: 3.6, x: '66%', y: '46%' },
        { t: 4.05, at: '.composer .chip' },
        { t: 4.4, at: '.composer .chip' },
        { t: 4.85, at: '.menu .it:nth-child(2)' },
        { t: 5.1, at: '.menu .it:nth-child(2)' },
        { t: 5.5, at: '.btn.add' },
        { t: 6.4, at: '.btn.add' },
        { t: 7.45, at: '.task.is-new .check' },
        { t: 8.1, at: '.task.is-new .check' },
        { t: 9.4, ...rest },
      ],
      [1.5, 4.1, 4.9, 5.6, 7.6],
    );
  },

  render(t, dt, kit) {
    const { prog, between, typeText, pressScale } = kit;
    const e = this.el;

    // "New task" opens the composer; "Add" folds it into a new row.
    e.newBtn.style.transform = `scale(${pressScale(t, 1.5)})`;
    e.addBtn.style.transform = `scale(${pressScale(t, 5.6)})`;
    const open = prog(t, 1.6, 2.0) - prog(t, 5.7, 6.1);
    e.composer.style.height = `${e.composerH * open}px`;
    e.composer.style.opacity = String(Math.min(1, open * 1.5));

    // Typing
    const p = prog(t, 1.9, 3.6, (x) => x);
    typeText(e.typed, this.s.text, p, { caret: t < 3.9 });
    e.ph.style.display = p > 0 ? 'none' : '';

    // Due date menu
    const menu = prog(t, 4.15, 4.35) * (1 - prog(t, 4.95, 5.1));
    e.menu.style.opacity = String(menu);
    e.menu.style.transform = `translateY(${(1 - menu) * -6}px)`;
    e.menu.style.visibility = menu > 0 ? 'visible' : 'hidden';
    e.items.forEach((it, i) => it.classList.toggle('is-hover', i === 1 && between(t, 4.75, 5.1)));
    const set = t >= 4.95 && t < 6.1;
    e.due.textContent = set ? this.s.when[1][0] : this.s.due;
    e.dueChip.classList.toggle('is-set', set);

    // New row: appears, gets ticked off, fades and collapses.
    const grow = prog(t, 5.8, 6.2) - prog(t, 8.2, 8.8);
    e.fresh.style.height = `${e.freshH * grow}px`;
    e.fresh.classList.toggle('is-done', t >= 7.6 && t < 8.8);
    e.fresh.style.opacity = String(1 - prog(t, 8.0, 8.5));
    const glow = 1 - prog(t, 6.6, 7.6);
    e.freshIn.style.background = `color-mix(in srgb, var(--accent-soft) ${Math.round(glow * 100)}%, transparent)`;

    this.cursor(t);
  },
};
