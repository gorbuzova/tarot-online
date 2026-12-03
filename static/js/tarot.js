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
// Configuration is editable, but cannot start or submit a reading yet.
document.querySelector('form[aria-label="Настройка расклада"]')?.addEventListener('submit', event => event.preventDefault());
