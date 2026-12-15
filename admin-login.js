'use strict';
const loginForm = document.querySelector('#admin-form');
const tokenInput = document.querySelector('#admin-token');
const loginStatus = document.querySelector('#admin-status');
loginForm.addEventListener('submit', async event => {
  event.preventDefault();
  if (!tokenInput.value.trim()) return;
  const button = loginForm.querySelector('button');
  button.disabled = true;
  loginStatus.textContent = 'בודקים את המפתח מול GitHub…';
  try {
    await galleryAdmin.signIn(tokenInput.value.trim());
    tokenInput.value = '';
    offerLocalImport();
  } catch (error) {
    loginStatus.textContent = error.name === 'TimeoutError'
      ? 'GitHub לא הגיב בזמן. לחצי שוב על כניסה עם אותו מפתח.'
      : error.message;
    button.disabled = false;
  }
});

function offerLocalImport() {
  let edits = {};
  let cards = [];
  try {
    edits = JSON.parse(localStorage.getItem('artdiy-card-review-v1')) || {};
    cards = JSON.parse(localStorage.getItem('artdiy-added-cards-v1')) || [];
  } catch {}
  if (!cards.length && !Object.keys(edits).length) {
    location.replace('./');
    return;
  }

  loginForm.hidden = true;
  document.querySelector('#admin-import').hidden = false;
  document.querySelector('#skip-local').onclick = () => location.replace('./');
  const publishButton = document.querySelector('#publish-local');
  publishButton.onclick = async () => {
    publishButton.disabled = true;
    try {
      const published = await galleryAdmin.readFromGitHub(galleryAdmin.token);
      galleryAdmin.state = published;
      const pendingEdits = Object.fromEntries(Object.entries(edits).filter(([key, value]) =>
        JSON.stringify(value) !== JSON.stringify(published.edits[key])));
      const publishedIds = new Set(published.cards.map(card => card.i));
      const pendingCards = cards.filter(card => !publishedIds.has(card.i));
      await galleryAdmin.save({ ...published.edits, ...pendingEdits }, [...pendingCards, ...published.cards]);
      localStorage.removeItem('artdiy-card-review-v1');
      localStorage.removeItem('artdiy-added-cards-v1');
      location.replace('./');
    } catch (error) {
      document.querySelector('#import-status').textContent = error.message;
      publishButton.disabled = false;
    }
  };
}
