'use strict';
(async () => {
const updates = galleryAdmin.connect();
await Promise.race([updates, new Promise(resolve => setTimeout(resolve, 350))]);
let canEdit;
let galleryEdits, addedCards, galleryCards, ceramicsCards, recipeCards;
const login = document.querySelector('#admin-login');
const logout = document.querySelector('#admin-logout');
logout.addEventListener('click', () => {
  galleryAdmin.signOut();
  location.reload();
});
const newIdea = document.querySelector('.new-idea');

function updateGalleryState() {
  canEdit = galleryAdmin.authenticated;
  login.hidden = canEdit || galleryAdmin.checkingSession;
  login.textContent = galleryAdmin.sessionUnavailable ? 'חיבור מחדש לניהול' : 'כניסת מנהלת';
  login.href = galleryAdmin.sessionUnavailable ? location.href : galleryAdmin.loginPage;
  logout.hidden = !canEdit;
  newIdea.hidden = !canEdit;
  const previousEdits = galleryEdits;
  const previousCards = addedCards;
  galleryEdits = reviewStorage.read();
  addedCards = reviewStorage.readAdded();
  if (previousEdits === galleryEdits && previousCards === addedCards) return false;

  const visibleCards = cards => cards.filter(card => !card.unavailable)
    .map(card => reviewStorage.apply(card, galleryEdits))
    .filter(card => !card.unavailable);
  galleryCards = visibleCards([...addedCards.filter(card => !card.ceramic && !card.recipe), ...archiveData.cards]);
  ceramicsCards = visibleCards([...addedCards.filter(card => card.ceramic), ...ceramicsData.cards]);
  recipeCards = visibleCards([...addedCards.filter(card => card.recipe), ...recipesData.cards]);
  return true;
}

updateGalleryState();
const tabs = Array.from(document.querySelectorAll('.gallery-tabs [role="tab"]'));
const panel = document.querySelector('#gallery-panel');
let selectedTab = document.querySelector('#with-link');
const results = document.querySelector('#results');
const count = document.querySelector('#count');
const search = document.querySelector('#search');
const intro = document.querySelector('.intro');
const backToTop = document.querySelector('.back-to-top');
const pageHeading = document.querySelector('#page-heading');
const tabScrollPositions = new Map();
const dialog = document.querySelector('#detail');
const detail = document.querySelector('#detail-content');
const colors = ['#f1efda','#e6ebd6','#f1e4dc','#e3ece6','#edf0cf'];

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}
function creationImage(card, className = '', onFallback = () => {}) {
  const source = card.image ? 'media/' + card.image : card.preview || card.videoThumbnail;
  if (!source) return null;
  const image = element('img', className);
  const useFallback = () => {
    image.hidden = true;
    onFallback();
  };
  image.alt = className ? card.title : '';
  image.decoding = 'async';
  if (!className) image.loading = 'lazy';
  if (card.videoThumbnail && source === card.videoThumbnail) {
    image.referrerPolicy = 'no-referrer';
    image.addEventListener('load', () => {
      if (image.naturalWidth < 200) useFallback();
    });
  }
  image.addEventListener('error', useFallback, { once: true });
  image.src = source;
  return image;
}
function linkHost(url) {
  return new URL(url).hostname.replace(/^www\./, '');
}
function externalLink(url, text) {
  const link = element('a', '', text);
  link.href = url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  return link;
}
function cardNode(card) {
  const imageOnly = Boolean(card.ceramic && card.image);
  const button = element('button', imageOnly ? 'card image-only' : 'card');
  button.type = 'button';
  button.id = 'gallery-card-' + reviewStorage.cardKey(card);
  if (imageOnly) button.setAttribute('aria-label', 'פתיחת תמונת קרמיקה');
  const art = element('span', 'art');
  art.setAttribute('aria-hidden','true');
  art.style.setProperty('--wash',colors[card.i % colors.length]);
  const sourceLabel = element('span', 'source-label', card.urls.length ? linkHost(card.urls[0]) : card.title);
  const photo = creationImage(card, '', () => { sourceLabel.hidden = false; });
  sourceLabel.hidden = Boolean(photo);
  if (photo) art.append(photo);
  art.append(sourceLabel);
  button.append(art);
  if (!imageOnly) {
    const meta = element('span', 'meta');
    meta.append(element('strong', '', card.title));
    if (card.urls.length && selectedTab.id !== 'with-link') meta.append(element('small', '', 'כולל קישור'));
    button.append(meta);
  }
  button.addEventListener('click', () => openCard(card, button));
  return button;
}
function openCard(card, button) {
  const title = element('h2','',card.title);
  title.id = 'detail-title';
  detail.replaceChildren(title);
  if (canEdit) {
  const edit = element('a', 'edit-card-link', 'עריכת כותרת, תמונה או הסרה');
  const cardKey = reviewStorage.cardKey(card);
  const position = {
    cardKey,
    tab: selectedTab.id,
    query: search.value,
    scrollY: window.scrollY,
    anchors: [button, button.nextElementSibling, button.previousElementSibling]
      .filter(node => node?.id)
      .map(node => ({ id: node.id, top: node.getBoundingClientRect().top }))
  };
  const editQuery = new URLSearchParams({ card: cardKey, 'return-to-gallery': '1' });
  edit.addEventListener('click', () => {
    try { sessionStorage.setItem('artdiy-edit-position', JSON.stringify(position)); }
    catch { /* Editing is still available without scroll restoration. */ }
  });
  edit.href = 'review.html?' + editQuery;
  detail.append(edit);
  }
  if (card.date) detail.append(element('p', 'date', card.date));
  const image = creationImage(card, 'detail-image');
  if (image) {
    detail.append(image);
    if (card.illustration && card.image === card.illustration) {
      detail.append(element('p', 'hint', 'תמונת המחשה'));
    }
  }
  for (const source of card.additionalImages || []) {
    const extra = creationImage({ title: card.title, image: source }, 'detail-image');
    if (extra) detail.append(extra);
  }
  if (card.note) {
    const note = element('p','note',card.note.replace(/https?:\/\/[^\s<>"]+/g,'').trim());
    if (note.textContent) detail.append(note);
  }
  if (card.nearby) detail.append(element('p','hint','הקישור הופיע בהודעה סמוכה לתמונה בשיחה.'));
  if (card.urls.length) {
    detail.append(element('h3','detail-heading',card.recipe ? 'קישורי מקור' : 'קישורים מהשיחה'));
    const list = element('ul','resources');
    for (const url of card.urls) {
      const item = element('li');
      item.append(externalLink(url, 'פתיחת הקישור ב־' + linkHost(url)));
      list.append(item);
    }
    detail.append(list);
  } else if (!card.ceramic && !card.recipe) {
    detail.append(element('p','hint','לא שויך לתמונה הזו קישור להדרכה.'));
  }
  dialog.showModal();
}
function render() {
  const query = search.value.trim().toLocaleLowerCase();
  const isRecipes = selectedTab.id === 'recipes';
  const isCeramics = selectedTab.id === 'ceramics';
  const withLink = selectedTab.id === 'with-link';
  const currentCards = isRecipes ? recipeCards : isCeramics ? ceramicsCards
    : galleryCards.filter(card => Boolean(card.urls.length) === withLink);
  newIdea.href = isRecipes ? 'review.html?new=1&category=recipes' : 'review.html?new=1';
  const matches = query ? currentCards.filter(card =>
    [card.title, card.date, card.note, card.filename, ...card.urls].join(' ').toLocaleLowerCase().includes(query)
  ) : currentCards;
  const focusedCard = results.contains(document.activeElement) ? document.activeElement.id : '';
  results.replaceChildren(...matches.map(cardNode));
  if (focusedCard) document.getElementById(focusedCard)?.focus({preventScroll: true});
  if (!matches.length) results.append(element('p', 'empty', isRecipes && !query ? 'עדיין אין מתכונים.' : 'לא נמצאו כרטיסים.'));
  count.textContent = matches.length + ' כרטיסים';
}
function selectTab(tab) {
  if (tab === selectedTab) return;
  tabScrollPositions.set(selectedTab.id, window.scrollY);
  selectedTab = tab;
  for (const option of tabs) {
    const selected = option === tab;
    option.setAttribute('aria-selected', String(selected));
    option.tabIndex = selected ? 0 : -1;
  }
  panel.setAttribute('aria-labelledby', tab.id);
  render();
  window.scrollTo({top: tabScrollPositions.get(tab.id) ?? 0, behavior: 'instant'});
}
tabs.forEach((tab, index) => {
  tab.addEventListener('click', () => selectTab(tab));
  tab.addEventListener('keydown', event => {
    let nextIndex;
    switch (event.key) {
      case 'ArrowLeft': nextIndex = (index + 1) % tabs.length; break;
      case 'ArrowRight': nextIndex = (index + tabs.length - 1) % tabs.length; break;
      case 'Home': nextIndex = 0; break;
      case 'End': nextIndex = tabs.length - 1; break;
      default: return;
    }
    event.preventDefault();
    selectTab(tabs[nextIndex]);
    tabs[nextIndex].focus({preventScroll: true});
  });
});
search.addEventListener('input', () => {
  tabScrollPositions.clear();
  const galleryStart = intro.offsetTop + intro.offsetHeight;
  if (window.scrollY > galleryStart) window.scrollTo({top: galleryStart, behavior: 'instant'});
  render();
});
function updateBackToTop() {
  backToTop.hidden = window.scrollY < 400;
}
window.addEventListener('scroll', updateBackToTop, {passive: true});
window.addEventListener('pageshow', event => {
  updateBackToTop();
  if (event.persisted && (
    JSON.stringify(galleryEdits) !== JSON.stringify(reviewStorage.read()) ||
    JSON.stringify(addedCards) !== JSON.stringify(reviewStorage.readAdded())
  )) location.reload();
});
backToTop.addEventListener('click', () => {
  pageHeading.focus({preventScroll: true});
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  window.scrollTo({top: 0, behavior: reduceMotion ? 'instant' : 'smooth'});
});
updateBackToTop();
dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
const galleryUrl = new URL(location.href);
const cardAction = galleryUrl.searchParams.get('card-action');
const returnCard = galleryUrl.searchParams.get('return-card');
let savedPosition;
if (returnCard) {
  try {
    const position = JSON.parse(sessionStorage.getItem('artdiy-edit-position'));
    if (position?.cardKey === returnCard) {
      savedPosition = position;
      sessionStorage.removeItem('artdiy-edit-position');
      history.scrollRestoration = 'manual';
      search.value = position.query;
    }
  } catch { /* Use the regular gallery entry point if storage is unavailable. */ }
  galleryUrl.searchParams.delete('return-card');
}
if (['removed', 'restored', 'saved', 'added'].includes(cardAction)) {
  const feedback = document.querySelector('#gallery-feedback');
  feedback.hidden = false;
  feedback.textContent = cardAction === 'removed'
    ? 'הכרטיס הוסר מהגלריה.'
    : cardAction === 'restored' ? 'הכרטיס חזר לגלריה.'
    : cardAction === 'added' ? 'הרעיון החדש נוסף לגלריה.' : 'השינויים בכרטיס נשמרו.';
  galleryUrl.searchParams.delete('card-action');
}
if (cardAction || returnCard) history.replaceState(history.state, '', galleryUrl);
const requestedView = savedPosition?.tab || galleryUrl.searchParams.get('view');
const requestedTab = tabs.find(tab => tab.id === requestedView);
if (requestedTab && requestedTab !== selectedTab) {
  selectTab(requestedTab);
} else {
  render();
}

function restorePosition() {
  if (!savedPosition) return;
  requestAnimationFrame(() => {
    const anchor = savedPosition.anchors.find(item => document.getElementById(item.id));
    const scrollTop = anchor
      ? window.scrollY + document.getElementById(anchor.id).getBoundingClientRect().top - anchor.top
      : savedPosition.scrollY;
    window.scrollTo({ top: scrollTop, behavior: 'instant' });
    updateBackToTop();
    history.scrollRestoration = 'auto';
  });
}

restorePosition();
updates.then(() => {
  if (!updateGalleryState()) return;
  render();
  restorePosition();
});
})();
