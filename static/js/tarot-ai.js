const generation = document.querySelector('[data-generation-status]');
if (generation) {
  const started = Date.now();
  const refresh = document.createElement('a');
  refresh.href = location.href;
  refresh.className = 'back-link';
  refresh.textContent = 'Обновить статус';

  async function poll() {
    try {
      const response = await fetch(generation.dataset.generationStatus, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(6000),
      });
      if (response.redirected) {
        location.assign(response.url);
        return;
      }
      if (response.ok && (await response.json()).state !== 'running') {
        location.reload();
        return;
      }
    } catch {
      // A temporary network error does not cancel the saved task.
    }
    if (Date.now() - started < 180000) window.setTimeout(poll, 2200);
    else generation.replaceChildren(refresh);
  }

  window.setTimeout(poll, 1400);
}
