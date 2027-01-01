import { CHARTS, createTrace } from './starweave.js';
import { butterflyMark } from './starwing.js';

const icons = {
  back: 'M20 12H4m7-7-7 7 7 7',
  undo: 'M4 10h10a6 6 0 0 1 0 12h-3M10 4l-6 6 6 6',
  again: 'M3 10a9 9 0 1 1 1 7M3 4v6h6',
  hint: 'M9 17c0-4-4-4-4-9a7 7 0 0 1 14 0c0 5-4 5-4 9zM10 21h4',
  next: 'M4 12h16m-7-7 7 7-7 7',
};
const icon = k => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${icons[k]}"/></svg>`;

export function createStarweave({ testMode, clearActions, playSound }) {
  const panel = document.getElementById('starweave');
  const titleBtn = document.getElementById('weaveNow');
  const key = testMode ? 'aw_starweave_test' : 'aw_starweave';
  let unlocked = 0, equipped = null, saved = true;
  let level = 0, chart, trace, nodes, threads, dragId = null, lastHit;
  let hinted = -1;
  const $ = selector => panel.querySelector(selector);
  const wingColor = () => CHARTS[equipped]?.color;
  try {
    const data = JSON.parse(localStorage.getItem(key));
    if (Number.isInteger(data?.unlocked) && data.unlocked >= 0 && data.unlocked <= CHARTS.length) {
      unlocked = data.unlocked;
      if (Number.isInteger(data.equipped) && data.equipped >= 0 && data.equipped < unlocked) equipped = data.equipped;
    }
  } catch { saved = false; }

  titleBtn.querySelector('.sw-mark').innerHTML = butterflyMark;
  function updateTitle() {
    titleBtn.style.setProperty('--dye', wingColor() || CHARTS[0].color);
    titleBtn.querySelector('small').textContent = unlocked
      ? `${unlocked}/${CHARTS.length} constellations · ${CHARTS[equipped]?.dye ?? 'Butterfly hidden'}`
      : 'Unlock Astral Butterfly';
  }
  updateTitle();

  function equip(i) {
    if (i !== null && (!Number.isInteger(i) || i < 0 || i >= unlocked)) return;
    equipped = i;
    try {
      localStorage.setItem(key, JSON.stringify({ unlocked, equipped }));
      saved = true;
    } catch { saved = false; }
    updateTitle();
    updatePalette();
  }

  function buildPanel() {
    panel.innerHTML = `
      <div class="sw-sky" aria-hidden="true"><div class="star-dust"></div></div>
      <button class="sw-back" aria-label="Back">${icon('back')}<span>Back</span></button>
      <header>
        <small>STARWEAVE</small>
        <h2 id="swName"></h2>
        <nav aria-label="Select constellation">${CHARTS.map((c,i) =>
          `<button data-chart="${i}" aria-label="${i+1}. ${c.name}" title="${c.name}"><i></i></button>`).join('')}</nav>
      </header>
      <div class="sw-wardrobe">
        <button class="sw-looks" aria-label="Spirit Wings" aria-expanded="false">
          ${butterflyMark}<span>Spirit Wings</span>
        </button>
        <section hidden>
          <strong>Spirit Wings</strong>
          <p>Complete each constellation to unlock a wing color for your spirit butterfly companion.</p>
          ${CHARTS.map((c,i) => `<button data-dye="${i}" style="--ink:${c.color}"><i></i>${c.dye}<small></small></button>`).join('')}
          <button data-dye="off">Hide Butterfly<small></small></button>
        </section>
      </div>
      <div class="sw-stage">
        <div class="sw-board" role="group" aria-label="Starry sky" aria-describedby="swRule">
          <svg viewBox="0 0 720 420" aria-hidden="true">
            <defs>
              <linearGradient id="swLight" x2="0" y2="1"><stop stop-color="currentColor" stop-opacity=".45"/><stop offset=".65" stop-color="currentColor" stop-opacity=".06"/><stop offset="1" stop-color="currentColor" stop-opacity=".4"/></linearGradient>
            </defs>
            <g class="sw-orbit" transform="translate(360,210)">
              <circle r="198"/><circle r="206" stroke-dasharray="1 8" stroke-width="3"/>
              <circle r="222" stroke-dasharray="116 58.36" transform="rotate(7.5)"/>
              ${Array.from({length: 12}, (_,i) => `<path transform="rotate(${i*30})" d="M0 203L3 214L0 226L-3 214Z"/>`).join('')}
            </g>
            <g class="sw-figure"><path fill="url(#swLight)"/><path fill="none"/></g>
            <g class="sw-threads"></g>
            <line class="sw-pencil" visibility="hidden"/>
          </svg>
          <div class="sw-stars"></div>
        </div>
      </div>
      <footer>
        <div id="swRule" aria-live="polite"></div>
        <div class="sw-controls">
          <button data-sw="undo" title="Undo one step (Z)">${icon('undo')}Undo</button>
          <button data-sw="reset" title="Reset chart (R)">${icon('again')}Reset</button>
          <button data-sw="hint" title="Hint (H)">${icon('hint')}Hint</button>
          <button data-sw="next"></button>
        </div>
        <small class="sw-unsaved" hidden>Unable to save to browser storage.</small>
      </footer>`;
    $('.sw-back').onclick = close;
    $('.sw-looks').onclick = () => palette($('.sw-wardrobe section').hidden);
    panel.querySelectorAll('[data-dye]').forEach(b => b.onclick = () => {
      equip(b.dataset.dye === 'off' ? null : Number(b.dataset.dye));
      palette(false);
      $('.sw-looks').focus();
    });
    panel.querySelectorAll('[data-chart]').forEach((b,i) => b.onclick = () => {
      if (i !== level) load(i);
    });
    panel.querySelectorAll('[data-sw]').forEach(b => b.onclick = () => action(b.dataset.sw));
    panel.addEventListener('pointerdown', e => {
      if (!e.target.closest('.sw-wardrobe')) palette(false);
    });
    attachDrawing($('.sw-board'));
  }

  function palette(show) {
    $('.sw-wardrobe section').hidden = !show;
    $('.sw-looks').setAttribute('aria-expanded', String(show));
  }
  function updatePalette() {
    $('.sw-looks').style.setProperty('--dye', wingColor() || '#fff2cd');
    panel.querySelectorAll('[data-dye]').forEach((b,i) => {
      const off = b.dataset.dye === 'off';
      const selected = equipped === (off ? null : i);
      b.disabled = off ? !unlocked : i >= unlocked;
      b.setAttribute('aria-pressed', String(selected));
      b.querySelector('small').textContent = selected ? '✓' : b.disabled && !off ? CHARTS[i].name : '';
    });
    $('.sw-unsaved').hidden = saved;
  }
  function updateSteps() {
    panel.querySelectorAll('[data-chart]').forEach((b,i) => {
      b.disabled = i > unlocked;
      b.classList.toggle('earned', i < unlocked);
      b.setAttribute('aria-current', i === level ? 'step' : 'false');
    });
  }
  function load(index) {
    level = index;
    chart = CHARTS[index];
    trace = createTrace(chart);
    hinted = -1;
    endDrag();
    panel.style.setProperty('--ink', chart.color);
    $('#swName').textContent = chart.name;
    $('.sw-figure path').setAttribute('d', chart.figure);
    $('.sw-figure path:last-child').setAttribute('d', chart.detail ?? '');
    $('.sw-threads').innerHTML = chart.threads.map(([a,b]) =>
      `<path d="M${chart.stars[a]}L${chart.stars[b]}"/>`).join('');
    $('.sw-stars').innerHTML = chart.stars.map(([x,y],i) =>
      `<button class="sw-star" data-star="${i}" style="left:${x/7.2}%;top:${y/4.2}%"><i></i></button>`).join('');
    nodes = [...panel.querySelectorAll('[data-star]')];
    threads = [...$('.sw-threads').children];
    updateSteps();
    paint();
  }

  function paint(message = '') {
    const done = trace.complete, options = trace.choices(), count = trace.used.size;
    panel.classList.toggle('sw-won', done);
    threads.forEach((line,i) => line.classList.toggle('lit', trace.used.has(i)));
    nodes.forEach((node,i) => {
      const here = i === trace.head(), next = options.includes(i);
      node.classList.toggle('lit', trace.path.includes(i));
      node.classList.toggle('here', here && !done);
      node.classList.toggle('near', next);
      node.classList.toggle('hint', i === hinted);
      node.tabIndex = next ? 0 : -1;
      node.setAttribute('aria-label', `Star ${i+1}${here ? ', current' : next ? ', connectable' : ''}${i===hinted ? ', hinted' : ''}`);
    });
    $('[data-sw="undo"]').disabled = !count;
    $('[data-sw="reset"]').disabled = !count;
    const rule = $('#swRule');
    if (done) {
      rule.textContent = message;
      $('[data-sw="next"]').innerHTML = level < CHARTS.length - 1 ? 'Next Constellation' + icon('next') : 'Finish' + icon('next');
    } else {
      const help = !options.length ? 'Dead end! Undo a step or use a hint.'
        : count ? 'Connect all threads, passing through each thread only once.' : 'Start from the golden star—click or drag across each star. Trace every thread once.';
      rule.innerHTML = `<b>${count} / ${threads.length}</b><span></span>`;
      rule.lastElementChild.textContent = message || help;
    }
  }

  function visit(i, keyboard = false) {
    if (trace.complete || i === trace.head()) return;
    if (!trace.move(i)) {
      paint('Connect the golden star to an adjacent star along an unlit thread.');
      return;
    }
    hinted = -1;
    playSound(chart.stars[i][1], trace.complete);
    if (trace.complete) {
      endDrag();
      const first = level === unlocked;
      if (first) {
        unlocked++;
        equip(level);
        updateSteps();
      }
      paint(first ? 'Unlocked and equipped ' + chart.dye + ' wings for your spirit butterfly!' : 'Completed the ' + chart.name + ' constellation!');
    } else paint();
    if (keyboard) {
      const target = trace.complete ? $('[data-sw="next"]') : nodes[trace.choices()[0]] || $('[data-sw="undo"]');
      target.focus({preventScroll:true});
    }
  }
  function action(name) {
    if (name === 'next' && trace.complete) {
      if (level === CHARTS.length - 1) close();
      else load(level + 1);
      return;
    }
    if (name === 'reset') { load(level); return; }
    if (trace.complete) return;
    endDrag();
    hinted = -1;
    if (name === 'undo') trace.undo();
    if (name === 'hint') {
      const hint = trace.hint();
      hinted = hint.next;
      paint((hint.undone ? `Undid ${hint.undone} step${hint.undone > 1 ? 's' : ''} to escape a dead end. ` : '') + 'Connect to the star with the white halo.');
      return;
    }
    paint();
  }

  function endDrag() {
    const board = $('.sw-board');
    if (dragId !== null && board.hasPointerCapture(dragId)) board.releasePointerCapture(dragId);
    dragId = null;
    $('.sw-pencil').setAttribute('visibility','hidden');
  }
  function attachDrawing(board) {
    const pencil = $('.sw-pencil');
    board.addEventListener('click', e => {
      const b = e.target.closest('[data-star]');
      if (b && e.detail === 0) visit(Number(b.dataset.star), true);
    });
    board.addEventListener('pointerdown', e => {
      const b = e.target.closest('[data-star]');
      if (!b || e.button !== 0 || dragId !== null || trace.complete) return;
      e.preventDefault();
      lastHit = Number(b.dataset.star);
      visit(lastHit);
      if (trace.complete || lastHit !== trace.head()) return;
      dragId = e.pointerId;
      board.setPointerCapture(dragId);
    });
    board.addEventListener('pointermove', e => {
      if (dragId !== e.pointerId) return;
      const rect = board.getBoundingClientRect();
      const x = (e.clientX - rect.left) * 720 / rect.width, y = (e.clientY - rect.top) * 420 / rect.height;
      const hit = chart.stars.findIndex(([a,b]) => Math.hypot(a-x,b-y) < Math.min(32, 18 * 720 / rect.width));
      if (hit >= 0 && hit !== lastHit && trace.choices().includes(hit)) visit(hit);
      lastHit = hit;
      if (trace.complete) return;
      const [sx,sy] = chart.stars[trace.head()];
      for (const [attr,v] of Object.entries({x1:sx,y1:sy,x2:x,y2:y,visibility:'visible'})) pencil.setAttribute(attr,v);
    });
    for (const event of ['pointerup','pointercancel','lostpointercapture']) board.addEventListener(event, e => {
      if (e.pointerId === dragId) endDrag();
    });
  }

  function open() {
    if (panel.open) return;
    clearActions();
    if (!panel.children.length) buildPanel();
    palette(false);
    updatePalette();
    if (!trace || trace.complete) load(Math.min(unlocked,CHARTS.length-1));
    panel.showModal();
    // Leave focus on the dialog until Tab. A held jump key must not
    // activate the first button (Back) when opening from the world.
    panel.focus({preventScroll:true});
  }
  function close() {
    endDrag();
    panel.close();
    clearActions();
  }
  function keydown(e) {
    e.stopImmediatePropagation();
    if (e.code === 'Escape') {
      e.preventDefault();
      if (!$('.sw-wardrobe section').hidden) { palette(false); $('.sw-looks').focus(); }
      else close();
    } else if (!e.ctrlKey && !e.metaKey && !e.altKey) {
      const name = {KeyZ:'undo',Backspace:'undo',KeyR:'reset',KeyH:'hint'}[e.code];
      if (name) { e.preventDefault(); if (!e.repeat) action(name); }
    }
  }
  panel.oncancel = e => { e.preventDefault(); close(); };
  return { open, isOpen: () => panel.open, keydown, wingColor };
}
