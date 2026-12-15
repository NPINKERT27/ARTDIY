'use strict';
const reviewStorage = {
  readAdded() { return galleryAdmin.state.cards; },
  async add(card) {
    const cards = this.readAdded();
    const i = Math.max(Date.now(), ...cards.map(entry => entry.i + 1));
    const saved = { ...card, i };
    await galleryAdmin.save(this.read(), [saved, ...cards]);
    return saved;
  },
  read() { return galleryAdmin.state.edits; },
  async write(edits) { await galleryAdmin.save(edits, this.readAdded()); },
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
