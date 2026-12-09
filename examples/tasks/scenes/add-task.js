/*
 * Example scene: add a task with a due date, then tick it off.
 * The loop starts and ends on the same frame: the new task is completed and disappears.
 */
const CHECK = '<svg viewBox="0 0 12 12"><path d="M2.5 6.2 5 8.6 9.6 3.6" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const CAL = '<svg width="13" height="13" viewBox="0 0 16 16"><rect x="2" y="3" width="12" height="11" rx="2" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M2 7h12M5.5 1.5v3M10.5 1.5v3" stroke="currentColor" stroke-width="1.4"/></svg>';
const TEXT = 'Send the Q3 report to Anna';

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

  html: `
    <aside class="side">
      <div class="brand"><span class="logo">T</span>Tasks</div>
      <div class="nav is-on">Inbox<b>3</b></div>
      <div class="nav">Today<b>1</b></div>
      <div class="nav">Upcoming</div>
      <div class="nav">Projects</div>
    </aside>
    <main class="main">
      <div class="head"><h1>Inbox</h1><span class="btn new">+ New task</span></div>
      <div class="list">
        <div class="composer"><div class="composer-in">
          <div class="input"><span class="ph">Task name</span><span class="typed"></span></div>
          <div class="row"><span class="chip">${CAL}<span class="due">Due date</span></span><span class="btn add">Add</span></div>
        </div></div>
        ${task(TEXT, 'Tomorrow', 'is-new')}
        ${task('Review onboarding flow', 'Today')}
        ${task('Book flights for the offsite')}
        ${task('Update pricing page copy')}
        <div class="menu">
          <div class="it">Today<span>Wed</span></div>
          <div class="it">Tomorrow<span>Thu</span></div>
          <div class="it">Next week<span>Mon</span></div>
        </div>
      </div>
    </main>`,

  setup(root, kit) {
    const $ = (s) => root.querySelector(s);
    this.el = {
      newBtn: $('.btn.new'),
      addBtn: $('.btn.add'),
      composer: $('.composer'),
      ph: $('.ph'),
      typed: $('.typed'),
      dueChip: $('.composer .chip'),
      due: $('.due'),
      menu: $('.menu'),
      items: [...root.querySelectorAll('.menu .it')],
      fresh: $('.task.is-new'),
      freshIn: $('.task.is-new .task-in'),
    };
    // Waypoints follow the fixed layout in app.css (centres of the button, chip, menu item, checkbox).
    this.cursor = kit.makeCursor(
      root,
      [
        { t: 0, x: 600, y: 400 },
        { t: 0.6, x: 600, y: 400 },
        { t: 1.4, x: 713, y: 32 },
        { t: 2.0, x: 713, y: 32 },
        { t: 2.5, x: 560, y: 230 },
        { t: 3.6, x: 560, y: 230 },
        { t: 4.05, x: 278, y: 151 },
        { t: 4.4, x: 278, y: 151 },
        { t: 4.85, x: 290, y: 221 },
        { t: 5.1, x: 290, y: 221 },
        { t: 5.5, x: 725, y: 151 },
        { t: 6.4, x: 725, y: 151 },
        { t: 7.45, x: 233, y: 104 },
        { t: 8.1, x: 233, y: 104 },
        { t: 9.4, x: 600, y: 400 },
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
    e.composer.style.height = `${106 * open}px`;
    e.composer.style.opacity = String(Math.min(1, open * 1.5));

    // Typing
    const p = prog(t, 1.9, 3.6, (x) => x);
    typeText(e.typed, TEXT, p, { caret: t < 3.9 });
    e.ph.style.display = p > 0 ? 'none' : '';

    // Due date menu
    const menu = prog(t, 4.15, 4.35) * (1 - prog(t, 4.95, 5.1));
    e.menu.style.opacity = String(menu);
    e.menu.style.transform = `translateY(${(1 - menu) * -6}px)`;
    e.menu.style.visibility = menu > 0 ? 'visible' : 'hidden';
    e.items.forEach((it, i) => it.classList.toggle('is-hover', i === 1 && between(t, 4.75, 5.1)));
    const set = t >= 4.95 && t < 6.1;
    e.due.textContent = set ? 'Tomorrow' : 'Due date';
    e.dueChip.classList.toggle('is-set', set);

    // New row: appears, gets ticked off, fades and collapses.
    const grow = prog(t, 5.8, 6.2) - prog(t, 8.2, 8.8);
    e.fresh.style.height = `${48 * grow}px`;
    e.fresh.classList.toggle('is-done', t >= 7.6 && t < 8.8);
    e.fresh.style.opacity = String(1 - prog(t, 8.0, 8.5));
    const glow = 1 - prog(t, 6.6, 7.6);
    e.freshIn.style.background = `rgb(236 234 253 / ${glow})`;

    this.cursor(t);
  },
};
