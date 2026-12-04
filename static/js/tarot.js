// Native details supports keyboard navigation; add outside-click and Escape closing.
const profile = document.querySelector('.profile-menu');
if (profile) {
  document.addEventListener('click', event => {
    if (!profile.contains(event.target)) profile.open = false;
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && profile.open) {
      profile.open = false;
      profile.querySelector('summary').focus();
    }
  });
}
const spreadForm = document.querySelector('form[aria-label="Настройка расклада"]');
if (spreadForm?.hasAttribute('data-daily-draw')) {
  const topic = spreadForm.querySelector('#topic');
  const saved = spreadForm.querySelector('[data-saved-daily]');
  const submit = spreadForm.querySelector('[data-daily-submit]');
  const placeholder = spreadForm.querySelector('[data-daily-placeholder]');
  function updateDailyOptions() {
    const isGeneral = topic.value === 'general';
    if (saved) saved.hidden = !isGeneral;
    submit.hidden = !isGeneral;
    submit.disabled = !isGeneral;
    placeholder.hidden = isGeneral;
  }
  topic.addEventListener('change', updateDailyOptions);
  window.addEventListener('pageshow', updateDailyOptions);
  updateDailyOptions();
} else {
  spreadForm?.addEventListener('submit', event => event.preventDefault());
}
