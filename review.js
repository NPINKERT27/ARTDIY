'use strict';
(async () => {
const editorQuery = new URLSearchParams(location.search);
const addingCard = editorQuery.get('new') === '1';
const status = document.getElementById('status');
if (addingCard) {
  document.title = 'רעיון חדש · ARTDIY';
  document.getElementById('review-title').textContent = 'רעיון חדש';
}
status.textContent = 'בודקים את החיבור למצב מנהלת…';
await galleryAdmin.connect({ loadContent: !addingCard });
if (!galleryAdmin.authenticated || galleryAdmin.sessionUnavailable) {
  status.textContent = galleryAdmin.sessionUnavailable
    ? 'לא הצלחנו לבדוק את החיבור ל־GitHub כרגע. '
    : 'נדרשת כניסת מנהלת לעריכת הגלריה. ';
  const login = document.createElement('a');
  login.href = galleryAdmin.sessionUnavailable ? location.href : galleryAdmin.loginPage;
  login.textContent = galleryAdmin.sessionUnavailable ? 'נסי שוב' : 'כניסת מנהלת';
  status.append(login);
  return;
}


const byId = id => document.getElementById(id);
const form = byId('form');
const titleInput = byId('title');
const fileInput = byId('file');
const preview = byId('preview');
status.textContent = '';
const allCards = [...reviewStorage.readAdded(), ...archiveData.cards, ...ceramicsData.cards, ...recipesData.cards].filter(card => !card.unavailable);
const cardKey = card => reviewStorage.cardKey(card);
const requestedKey = editorQuery.get('card');
const category = byId('category');
const ideaLink = byId('idea-link');
const singleCard = allCards.find(card => cardKey(card) === requestedKey);
let edits = reviewStorage.read();
let current;
let uploaded = '';
let uploadPending = false;
let saveAfterUpload = false;
let uploadFailed = false;
let uploadVersion = 0;
let pendingVisibility = false;

function webUrl(value) {
  try {
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password
      ? url.href : '';
  } catch { return ''; }
}

function mediaSource(card) {
  return card.image ? 'media/' + card.image : card.preview || card.videoThumbnail || '';
}

function showImage(source) {
  preview.hidden = true;
  byId('placeholder').hidden = false;
  if (source) preview.src = source;
  else preview.removeAttribute('src');
}

preview.onload = () => {
  preview.hidden = false;
  byId('placeholder').hidden = true;
};
preview.onerror = () => {
  preview.hidden = true;
  byId('placeholder').hidden = false;
};

function selectCard(card) {
  current = card;
  uploadVersion++;
  uploadPending = false;
  saveAfterUpload = false;
  uploadFailed = false;
  uploaded = '';
  form.reset();
  byId('editor').hidden = !card;
  byId('empty').hidden = !!card;
  if (!card) return;
  const updated = reviewStorage.apply(card, edits);
  const needs = cardIssues(updated);
  titleInput.value = updated.title || '';
  byId('current-title').textContent = updated.title || 'ללא כותרת';
  const flags = [needs.title && 'כותרת כללית', needs.image && 'ללא תמונה'].filter(Boolean);
  byId('flags').textContent = ['כרטיס ' + card.i, ...flags].join(' · ');
  showImage(mediaSource(updated));
  const links = card.urls.flatMap((value, index) => {
    const href = webUrl(value);
    if (!href) return [];
    const link = document.createElement('a');
    link.href = href;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = card.urls.length === 1 ? 'פתיחת המקור' : 'פתיחת מקור ' + (index + 1);
    return [link];
  });
  byId('links').replaceChildren(...links);
  byId('revert').hidden = !edits[cardKey(card)];
  const hidden = !!edits[cardKey(card)]?.hidden;
  byId('hide-card').textContent = hidden ? 'החזרה לגלריה' : 'הסרה מהגלריה';
}

fileInput.onchange = async () => {
  const file = fileInput.files[0];
  if (!file) return;
  const version = ++uploadVersion;
  uploaded = '';
  uploadFailed = false;
  uploadPending = true;
  status.textContent = 'מכינים את התמונה לשמירה…';
  const objectUrl = URL.createObjectURL(file);
  try {
    const image = await new Promise((resolve, reject) => {
      const photo = new Image();
      photo.onload = () => resolve(photo);
      photo.onerror = reject;
      photo.src = objectUrl;
    });
    if (version !== uploadVersion) return;
    const canvas = document.createElement('canvas');
    const scale = Math.min(1, 720 / Math.max(image.naturalWidth, image.naturalHeight));
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
    uploaded = canvas.toDataURL('image/webp', .77);
    if (!uploaded.startsWith('data:image/')) throw new Error('Image encoding failed');
    showImage(uploaded);
    status.textContent = 'התמונה מוכנה לשמירה.';
  } catch {
    if (version === uploadVersion) {
      uploaded = '';
      uploadFailed = true;
      status.textContent = 'לא ניתן לפתוח את התמונה. בחרי קובץ תמונה אחר מהמכשיר.';
    }
  } finally {
    URL.revokeObjectURL(objectUrl);
    if (version === uploadVersion) {
      uploadPending = false;
      if (saveAfterUpload && !uploadFailed) saveCard();
      saveAfterUpload = false;
    }
  }
};

async function publish(change) {
  const button = byId('save-card');
  if (button.disabled) throw new Error('מתבצעת שמירה.');
  button.disabled = true;
  status.textContent = 'שומרים בגלריה…';
  try { return await change(); }
  finally { button.disabled = false; }
}

form.noValidate = true;
form.onsubmit = event => {
  event.preventDefault();
  if (!current) return;
  if (pendingVisibility) {
    saveVisibility();
    return;
  }
  if (uploadPending) {
    saveAfterUpload = true;
    status.textContent = 'שומרים ברגע שהתמונה מוכנה…';
    return;
  }
  saveCard();
};

async function saveCard() {
  if (uploadFailed) {
    status.textContent = 'התמונה שבחרת לא נפתחה. בחרי קובץ תמונה אחר מהמכשיר.';
    return;
  }
  const title = titleInput.value.trim();
  if (!title) {
    status.textContent = 'יש למלא כותרת.';
    return;
  }
  if (addingCard) {
    saveNewCard(title, uploaded);
    return;
  }
  const previous = edits[cardKey(current)] || {};
  const edit = { ...previous };
  if (title !== current.title) edit.title = title;
  else delete edit.title;
  if (uploaded) edit.preview = uploaded;
  const updated = { ...edits };
  if (Object.keys(edit).length) updated[cardKey(current)] = edit;
  else delete updated[cardKey(current)];
  try { await publish(() => reviewStorage.write(updated)); }
  catch (error) {
    status.textContent = error.message;
    return;
  }
  edits = updated;
  returnToGallery('saved');
}

async function saveNewCard(title, image) {
  const tab = category.value;
  const rawLink = tab === 'without-link' ? '' : ideaLink.value.trim();
  const link = webUrl(rawLink);
  if ((tab === 'with-link' || rawLink) && !link) {
    status.textContent = 'יש להדביק קישור תקין לרעיון שמתחיל ב־https:// או ב־http://.';
    ideaLink.focus();
    return;
  }
  try {
    current = await publish(async () => {
      galleryAdmin.state = await galleryAdmin.readFromGitHub(galleryAdmin.token);
      return reviewStorage.add({
        title,
        ceramic: tab === 'ceramics',
        recipe: tab === 'recipes',
        urls: link ? [link] : [],
        date: new Date().toLocaleDateString('he-IL'),
        ...(image ? { preview: image } : {})
      });
    });
  } catch (error) {
    status.textContent = error.message;
    return;
  }
  returnToGallery('added');
}

byId('revert').onclick = async () => {
  const id = current.i;
  const key = cardKey(current);
  const updated = { ...edits };
  delete updated[key];
  try { await publish(() => reviewStorage.write(updated)); }
  catch (error) {
    status.textContent = error.message;
    return;
  }
  edits = updated;
  status.textContent = 'התיקון לכרטיס ' + id + ' בוטל.';
  selectCard(current);
};

async function saveVisibility() {
  const key = cardKey(current);
  const edit = { ...edits[key] };
  const wasHidden = !!edit.hidden;
  if (wasHidden) delete edit.hidden;
  else edit.hidden = true;
  const updated = { ...edits };
  if (Object.keys(edit).length) updated[key] = edit;
  else delete updated[key];
  try { await publish(() => reviewStorage.write(updated)); }
  catch (error) {
    status.textContent = error.message;
    return;
  }
  edits = updated;
  returnToGallery(wasHidden ? 'restored' : 'removed');
}

function returnToGallery(action) {
  const destination = new URL('./', location.href);
  if (action === 'saved' || action === 'added') {
    const originalTab = current.recipe ? 'recipes' : current.ceramic ? 'ceramics' : current.urls.length ? 'with-link' : 'without-link';
    destination.searchParams.set('view', originalTab);
  }
  if (action) destination.searchParams.set('card-action', action);
  if (requestedKey && editorQuery.has('return-to-gallery')) {
    destination.searchParams.set('return-card', requestedKey);
  }
  location.replace(destination.href);
}

byId('hide-card').onclick = () => {
  pendingVisibility = !pendingVisibility;
  const wasHidden = !!edits[cardKey(current)]?.hidden;
  saveAfterUpload = false;
  byId('hide-card').textContent = pendingVisibility
    ? 'ביטול הפעולה'
    : wasHidden ? 'החזרה לגלריה' : 'הסרה מהגלריה';
  byId('save-card').textContent = pendingVisibility
    ? wasHidden ? 'אישור החזרה לגלריה' : 'אישור הסרה מהגלריה'
    : 'שמירת שינויים';
  byId('revert').disabled = pendingVisibility;
  status.textContent = pendingVisibility
    ? wasHidden ? 'לחצי על אישור כדי להחזיר את הכרטיס.' : 'לחצי על אישור כדי להסיר את הכרטיס. אפשר לבטל לפני האישור.'
    : 'הפעולה בוטלה.';
  if (pendingVisibility) byId('save-card').focus();
};

if (addingCard) {
  current = { title: '', urls: [] };
  byId('new-card-fields').hidden = false;
  byId('editor').hidden = false;
  byId('flags').hidden = true;
  byId('current-title').hidden = true;
  byId('links').hidden = true;
  byId('hide-card').hidden = true;
  byId('title-label').textContent = 'כותרת';
  byId('save-card').textContent = 'הוספה לגלריה';
  category.onchange = () => {
    byId('idea-link-field').hidden = category.value === 'without-link';
    ideaLink.required = category.value === 'with-link';
  };
  if (editorQuery.get('category') === 'recipes') category.value = 'recipes';
  category.onchange();
} else if (requestedKey === null) {
  location.replace('./');
} else {
  selectCard(singleCard);
}

if (requestedKey && editorQuery.has('return-to-gallery')) {
  document.querySelector('.archive').addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    returnToGallery();
  });
}

})();
