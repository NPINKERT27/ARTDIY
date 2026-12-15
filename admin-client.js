'use strict';

const galleryAdmin = {
  loginPage: './admin.html',
  sessionKey: 'artdiy-admin-session-v1',
  endpoint: 'https://api.github.com/repos/NPINKERT27/ARTDIY/contents/published-edits.json',
  authenticated: false,
  checkingSession: false,
  sessionUnavailable: false,
  state: { edits: {}, cards: [], sha: null },

  request(url, token, { accept = 'application/vnd.github+json', timeout = 15000, ...options } = {}) {
    return fetch(url, {
      ...options,
      cache: 'no-store',
      signal: AbortSignal.timeout(timeout),
      headers: {
        Accept: accept,
        Authorization: 'Bearer ' + token
      }
    });
  },

  async readFromGitHub(token) {
    const response = await this.request(this.endpoint + '?ref=main', token);
    if (!response.ok) throw new Error('לא ניתן לקרוא את ARTDIY. בדקי את הרשאות המפתח.');
    const file = await response.json();
    let content = file.content;
    if (file.encoding !== 'base64') {
      const blob = await this.request('https://api.github.com/repos/NPINKERT27/ARTDIY/git/blobs/' + file.sha, token, {
        accept: 'application/vnd.github.raw+json',
        timeout: 45000
      });
      if (!blob.ok) throw new Error('לא ניתן לטעון את העדכונים.');
      return { ...await blob.json(), sha: file.sha };
    }
    const bytes = Uint8Array.from(atob(content), char => char.charCodeAt(0));
    return { ...JSON.parse(new TextDecoder().decode(bytes)), sha: file.sha };
  },

  async signIn(token) {
    const response = await this.request('https://api.github.com/user', token);
    if (response.status === 401 || (response.ok && (await response.json()).id !== 365576771)) {
      const error = new Error('המפתח אינו תקף לחשבון מנהלת ARTDIY.');
      error.invalidSession = true;
      throw error;
    }
    if (!response.ok) throw new Error('לא ניתן לבדוק את החיבור ל־GitHub כרגע. נסי שוב.');
    sessionStorage.setItem(this.sessionKey, token);
    this.token = token;
    this.authenticated = true;
  },

  async connect({ loadContent = true } = {}) {
    let token;
    try { token = sessionStorage.getItem(this.sessionKey); } catch {}
    if (token) {
      this.checkingSession = true;
      try {
        await this.signIn(token);
        if (loadContent) this.state = await this.readFromGitHub(token);
        return;
      } catch (error) {
        if (error.invalidSession) this.signOut();
        else this.sessionUnavailable = true;
      } finally {
        this.checkingSession = false;
      }
    }
    if (!loadContent) return;
    try {
      const response = await fetch('./published-edits.json', { cache: 'no-cache', signal: AbortSignal.timeout(15000) });
      if (response.ok) this.state = await response.json();
    } catch {
      // The original gallery can still be browsed if updates are unavailable.
    }
  },

  signOut() {
    try { sessionStorage.removeItem(this.sessionKey); } catch {}
    this.token = null;
    this.authenticated = false;
  },

  async save(edits, cards) {
    if (!this.authenticated) throw new Error('נדרשת כניסת מנהלת.');
    const bytes = new TextEncoder().encode(JSON.stringify({ edits, cards }) + '\n');
    let binary = '';
    for (let offset = 0; offset < bytes.length; offset += 16384) {
      binary += String.fromCharCode(...bytes.subarray(offset, offset + 16384));
    }
    const response = await this.request(this.endpoint, this.token, {
      method: 'PUT',
      timeout: 45000,
      body: JSON.stringify({
        message: 'Update gallery cards',
        content: btoa(binary),
        branch: 'main',
        sha: this.state.sha
      })
    });
    if (response.status === 409 || response.status === 422) {
      throw new Error('הגלריה השתנתה בינתיים. פתחי מחדש את הכרטיס לפני שמירה נוספת.');
    }
    if (!response.ok) throw new Error('השמירה נכשלה. בדקי שלמפתח יש הרשאת Contents: Read and write למאגר ARTDIY.');
    this.state = { edits, cards, sha: (await response.json()).content.sha };
  }
};
