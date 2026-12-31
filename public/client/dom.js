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
