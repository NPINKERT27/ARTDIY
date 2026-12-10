'use strict';
const reviewStorage = {
  key: 'artdiy-card-review-v1',
  additionsKey: 'artdiy-added-cards-v1',
  readAdded() {
    try {
      const cards = JSON.parse(localStorage.getItem(this.additionsKey));
      return Array.isArray(cards) ? cards : [];
    } catch { return []; }
  },
  add(card) {
    const cards = this.readAdded();
    const i = Math.max(Date.now(), ...cards.map(entry => entry.i + 1));
    const saved = { ...card, i };
    localStorage.setItem(this.additionsKey, JSON.stringify([saved, ...cards]));
    return saved;
  },
  read() {
    try { return JSON.parse(localStorage.getItem(this.key)) || {}; }
    catch { return {}; }
  },
  write(edits) { localStorage.setItem(this.key, JSON.stringify(edits)); },
  cardKey(card) {
    if (card.editKey) return card.editKey;
    if (card.recipe) return 'recipes:' + card.i;
    if (card.ceramic) return 'ceramics:' + card.i;
    return String(card.i);
  },
  apply(card, edits) {
    const edit = edits[this.cardKey(card)];
    if (!edit) return card;
    const updated = { ...card };
    if (edit.hidden) updated.unavailable = true;
    if (edit.title) updated.title = edit.title;
    if (edit.preview) {
      delete updated.image;
      updated.preview = edit.preview;
    }
    return updated;
  }
};

function cardIssues(card) {
  const title = (card.title || '').trim();
  return {
    title: !title || /^רעיון מ[־–-]/.test(title) || [
      'השראה מפינטרסט', 'ראו את זה... 👀', 'ראו את הסרטון הזה... 👀',
      'רעיון ליצירה ביתית', '<המדיה לא נכללה>', 'סרטון ללא תיאור'
    ].includes(title),
    image: !(card.image || card.preview || card.videoThumbnail)
  };
}
