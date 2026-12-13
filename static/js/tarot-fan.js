const fan = document.querySelector('[data-fan-form]');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const compactScreen = matchMedia('(max-width: 600px), (pointer: coarse)');

async function revealCards(selected, cards) {
  if (reduceMotion.matches || !Element.prototype.animate || selected.length !== cards.length) return;
  const compact = compactScreen.matches;
  // Large spreads can go straight to the result instead of animating many card faces at once.
  if (compact && cards.length > 9) return;
  const layer = document.createElement('div');
  layer.className = 'reveal-layer';
  layer.setAttribute('aria-hidden', 'true');
  const columns = Math.min(cards.length, compact ? 4 : 7);
  const width = Math.min(140, (innerWidth - 32) / columns - 8);
  const height = width / .57;
  const rows = Math.ceil(cards.length / columns);
  const fronts = [];
  const animations = selected.map((button, index) => {
    const back = button.querySelector('img');
    const card = document.createElement('div');
    card.className = 'reveal-card';
    const inner = document.createElement('div');
    inner.className = 'reveal-inner';
    const reverse = back.cloneNode();
    reverse.className = 'reveal-face';
    const front = new Image();
    front.className = 'reveal-face reveal-front' + (cards[index].reversed ? ' is-reversed' : '');
    front.src = cards[index].image;
    fronts.push(front);
    inner.append(reverse, front);
    card.append(inner);
    layer.append(card);
    const origin = back.getBoundingClientRect();
    const row = Math.floor(index / columns);
    const rowCount = Math.min(columns, cards.length - row * columns);
    const rowStep = Math.min(height + 12, Math.max(50, (innerHeight - height - 24) / Math.max(1, rows - 1)));
    const x = (innerWidth - rowCount * (width + 8) + 8) / 2 + (index % columns) * (width + 8);
    const y = (innerHeight - height - (rows - 1) * rowStep) / 2 + row * rowStep;
    Object.assign(card.style, { left: x + 'px', top: y + 'px', width: width + 'px', height: height + 'px' });
    const angle = getComputedStyle(button).getPropertyValue('--angle').trim();
    return { card, inner, origin, x, y, angle };
  });
  const imageWait = Promise.allSettled(fronts.map(image => image.decode()));
  await Promise.race([imageWait, new Promise(resolve => setTimeout(resolve, 220))]);
  document.body.append(layer);
  fan.closest('.fan-page').classList.add('is-revealing');
  await Promise.all(animations.map(({ card, inner, origin, x, y, angle }, index) => {
    card.animate([
      { transform: 'translate(' + (origin.left - x) + 'px,' + (origin.top - y) + 'px) rotate(' + angle + ') scale(' + (origin.width / width) + ')' },
      { transform: 'translate(0,0) rotate(0) scale(1)' },
    ], { duration: 360, easing: 'cubic-bezier(.2,.8,.2,1)' });
    return inner.animate([{ transform: 'rotateY(0)' }, { transform: 'rotateY(180deg)' }],
      { delay: 270 + index * (compact ? 35 : 75), duration: 310, fill: 'both', easing: 'ease-in-out' }).finished;
  }));
}

if (fan) {
  const count = Number(fan.dataset.count);
  const slots = [...fan.querySelectorAll('[data-slot]')];
  const positions = JSON.parse(fan.dataset.positionNames || '[]');
  const submit = fan.querySelector('.fan-submit');
  const counter = fan.querySelector('[data-counter]');
  const error = fan.querySelector('[data-fan-error]');
  const selected = [];
  let pending = false;

  function update() {
    for (const slot of slots) {
      const index = selected.indexOf(slot);
      const marked = index !== -1;
      slot.setAttribute('aria-pressed', String(marked));
      slot.setAttribute('aria-label', 'Карта ' + slot.dataset.slot + (marked ? ', порядок выбора ' + (index + 1) : ''));
      slot.setAttribute('aria-disabled', String(pending || (!marked && selected.length === count)));
      slot.querySelector('.fan-order').textContent = marked ? String(index + 1) : '';
    }
    const next = positions[selected.length];
    counter.textContent = 'Выбрано ' + selected.length + ' из ' + count
      + (next && count > 1 ? ' · ' + next : '');
    submit.disabled = pending || selected.length !== count;
  }

  for (const [index, slot] of slots.entries()) {
    slot.addEventListener('click', () => {
      if (slot.getAttribute('aria-disabled') === 'true') return;
      const chosen = selected.indexOf(slot);
      if (chosen === -1) selected.push(slot);
      else selected.splice(chosen, 1);
      error.hidden = true;
      update();
    });
    slot.addEventListener('keydown', event => {
      const target = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: slots.length - 1 }[event.key];
      if (target === undefined) return;
      event.preventDefault();
      slots[Math.max(0, Math.min(slots.length - 1, target))].focus();
    });
  }

  fan.addEventListener('submit', async event => {
    event.preventDefault();
    if (pending || selected.length !== count) return;
    pending = true;
    update();
    error.hidden = true;
    const formData = new FormData(fan);
    for (const slot of selected) formData.append('positions', slot.dataset.slot);
    let result;
    try {
      const response = await fetch(fan.action, { method: 'POST', headers: { Accept: 'application/json' }, body: formData });
      if (response.redirected) {
        location.assign(response.url);
        return;
      }
      result = await response.json();
      if (!response.ok) throw new Error(result.error);
    } catch (failure) {
      error.textContent = failure instanceof SyntaxError
        ? 'Не удалось открыть расклад. Попробуй ещё раз.'
        : failure.message || 'Не удалось открыть расклад. Попробуй ещё раз.';
      error.hidden = false;
      pending = false;
      update();
      return;
    }
    try {
      await revealCards(selected, result.cards);
    } finally {
      location.assign(result.url);
    }
  });

  window.addEventListener('pageshow', event => {
    if (event.persisted) location.reload();
  });
  update();
}
