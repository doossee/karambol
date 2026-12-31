// The sign of the game on the site. A new logo changes only this file: it gets the name and returns the HTML of the big word; ICON is the small sign.
// The ring stands for the last «o» of the name; a name without one is written as it is.
export const logo = name => name.replace(/o(?=[^o]*$)/, '<i></i>');
export const ICON = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#0c0d0f"/><circle cx="32" cy="32" r="18" fill="none" stroke="#ff5a1f" stroke-width="8"/></svg>`;
