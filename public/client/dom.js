// Small helpers for the page itself.
export const $ = s => document.querySelector(s);
export const el = (tag, text, cls) => {
  const e = document.createElement(tag);
  if (text != null)
    e.textContent = text;
  if (cls)
    e.className = cls;
  return e;
};

// Puts the text of an element into the clipboard; an address without https has only the old way.
export async function copy(node) {
  try {
    await navigator.clipboard.writeText(node.textContent);
  }
  catch {
    const r = document.createRange();
    r.selectNodeContents(node);
    getSelection().removeAllRanges();
    getSelection().addRange(r);
    document.execCommand('copy');
  }
}

// What the player chose is kept in the browser; without storage (a private window) the game works with the usual values.
export const store = {
  get(k, d) {
    try {
      return JSON.parse(localStorage.getItem('karambol.' + k)) ?? d;
    }
    catch {
      return d;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem('karambol.' + k, JSON.stringify(v));
    }
    catch { }
  },
};
