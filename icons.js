// All outline icons share one stroke and inherit the surrounding text color.
const shapes = {
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  list: '<path d="M9 5h12M9 12h12M9 19h12M3 5h1M3 12h1M3 19h1"/>',
  map: '<path d="M2 5l7-3 6 3 7-3v17l-7 3-6-3-7 3zM9 2v17m6-14v17"/>',
  book: '<path d="M12 6C8 3 5 4 2 4v15c4-1 7-1 10 1 3-2 6-2 10-1V4c-3 0-6-1-10 2v14"/>',
  heart: '<path d="M12 21C9 18 2 14 2 8.5a5.5 5.5 0 0 1 10-3.1 5.5 5.5 0 0 1 10 3.1C22 14 15 18 12 21Z"/>',
  sun: '<circle cx="12" cy="12" r="4.3"/><path d="M12 1v2m0 18v2M1 12h2m18 0h2M4.2 4.2l1.5 1.5m12.6 12.6 1.5 1.5M4.2 19.8l1.5-1.5M18.3 5.7l1.5-1.5"/>',
  moon: '<path d="M20 14A9 9 0 0 1 10 3a9 9 0 1 0 10 11Z"/>',
  plus: '<path d="M12 4v16M4 12h16"/>',
  minus: '<path d="M4 12h16"/>',
  more: '<path stroke-width="3.6" d="M12 5h.01M12 12h.01M12 19h.01"/>',
  down: '<path d="M12 3v17m-7-7 7 7 7-7"/>',
  up: '<path d="M12 21V4m-7 7 7-7 7 7"/>',
  arrowRight: '<path d="M3 12h17m-7-7 7 7-7 7"/>',
  left: '<path d="m15 6-6 6 6 6"/>',
  chevron: '<path d="m9 6 6 6-6 6"/>',
  dice: '<rect x="3" y="3" width="18" height="18" rx="4" transform="rotate(-12 12 12)"/><path stroke-width="2.8" d="M7.1 8.7h.01M15.3 7h.01M12 12h.01M8.7 17h.01M16.9 15.3h.01"/>',
  search: '<circle cx="10.5" cy="10.5" r="7.5"/><path d="m16 16 5 5"/>',
  filter:
    '<path d="M3 7h3m5 0h10M3 17h10m5 0h3"/><circle cx="8.5" cy="7" r="2.5"/><circle cx="15.5" cy="17" r="2.5"/>',
  copy: '<rect x="8" y="8" width="13" height="13" rx="2.5"/><path d="M5 16a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2"/>',
  pin: '<path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="2.7"/>',
  history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5m4-1v5l3 2"/>',
  zoom: '<circle cx="10" cy="10" r="7"/><path d="m16 16 5 5M7 10h6m-3-3v6"/>',
  maximize: '<path d="M9 3H3v6m12-6h6v6M3 15v6h6m6 0h6v-6"/>',
  photos:
    '<rect x="6" y="3" width="16" height="14" rx="2"/><path d="M2 7v12a2 2 0 0 0 2 2h13M6 14l4-4 3 3 4-5 5 5"/>',
  close: '<path d="m6 6 12 12m0-12L6 18"/>',
  bolt: '<path d="M14 2 4 14h7l-1 8 10-12h-7z"/>',
  check: '<path d="m4 13 5 5L20 6"/>',
  warning: '<path d="M10 4 2 18q-1 3 2 3h16q3 0 2-3L14 4q-2-3-4 0ZM12 10v4m0 3v.1"/>',
  cloud: '<path d="M6 19a5 5 0 0 1-1-10 7 7 0 0 1 14 2 4 4 0 0 1-1 8Z"/>',
  edit: '<path d="m3 21 5-1L21 7 17 3 4 16ZM14 6l4 4"/>',
  link: '<path d="m10 13 4-4M7 11 5 13a5 5 0 0 0 7 7l3-3M9 7l3-3a5 5 0 0 1 7 7l-2 2"/>',
  trash: '<path d="M3 6h18m-15 0 1 15h10l1-15M9 6V3h6v3m-5 4v7m4-7v7"/>',
  eye: '<path d="M1 12Q12 -4 23 12 12 28 1 12Z"/><circle cx="12" cy="12" r="3"/>',
};
function icon(name, size = 20) {
  return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${shapes[name] || ""}</svg>`;
}

// Pixel objects distinguish worlds and shortcuts even when the labels are hidden.
function block(kind, size = 22) {
  if (kind === "overworld") return `<img width="${size}" height="${size}" src="assets/grass.svg" alt="">`;
  const colors =
    kind === "nether"
      ? ["#d86660", "#a4353f", "#742332", "#f39580", "#511e29"]
      : ["#ffffb3", "#e1d78d", "#b4a970", "#fffbdc", "#928854"];
  const [top, side, shade, light, dark] = colors;
  return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 32 34">
    <path fill="${side}" d="M1 8 16 1l15 7v17l-15 8-15-8Z"/><path fill="${shade}" d="M16 16 31 8v17l-15 8Z"/>
    <path fill="${top}" d="M1 8 16 1l15 7-15 8Z"/><path fill="${light}" d="m4 8 6-3 4 2-6 3zm9 5 4-2 4 2-4 2Z"/>
    <path fill="${shade}" d="m2 16 5 2v4l-5-2zm9 7 4 2v4l-4-2zm7-16 4-2 4 2-4 2Z"/>
    <path fill="${dark}" d="m17 18 6-3v5l-6 3zm8 4 5-2v4l-5 2Z"/>
    <path fill="${top}" d="m8 14 4 2v3l-4-2zM5 22l4 2v3l-4-2zM26 14l4-2v4l-4 2Z"/></svg>`;
}
const pixels = {
  chest:
    '<path fill="#35241d" d="M1 2h18v16H1z"/><path fill="#f3a332" d="M2 3h16v5H2zm0 7h16v7H2z"/><path fill="#ae5619" d="M2 7h16v1H2zm0 3h2v5h12v-5h2v7H2z"/><path fill="#ffda62" d="M2 3h16v1H2zm0 1h2v2H2z"/><path fill="#483327" d="M7 7h6v6H7z"/><path fill="#eceee0" d="M8 7h4v5H8z"/><path fill="#a8adad" d="M10 8h2v4h-2z"/>',
  broken:
    '<path fill="#652324" d="M1 5h2V3h5v2h2v3H8v3h2v3H8v3H6v-2H4v-2H2v-2H1zm11 0h2V3h4v2h2v6h-2v2h-2v2h-2v2h-2v2h-2v-5h2v-4h-2V8h2z"/><path fill="#ff6158" d="M1 5h2V3h5v2h2v2H8v3h2v2H8v3H6v-2H4v-2H2V9H1zm11 0h2V3h4v2h2v4h-2v2h-2v2h-2v2h-2v2h-2v-4h2v-3h-2V8h2z"/><path fill="#ffc1ad" d="M3 5h3v2H3zm11 0h2v2h-2z"/>',
  fragile:
    '<path fill="#c67b13" d="M8 2h4v3h2v3h2v4h2v3h2v4H0v-4h2v-3h2V8h2V5h2z"/><path fill="#ffce46" d="M8 1h4v3h2v3h2v4h2v3h2v3H0v-3h2v-3h2V7h2V4h2z"/><path fill="#4a3415" d="M9 6h2v6H9zm0 7h2v2H9z"/>',
};
function pixel(name) {
  return `<svg width="23" height="23" aria-hidden="true" viewBox="0 0 20 20" shape-rendering="crispEdges">${pixels[name]}</svg>`;
}
document.querySelectorAll("[data-icon]").forEach((node) => {
  node.innerHTML = icon(node.dataset.icon, node.dataset.size || 20);
});
document.querySelectorAll("[data-pixel]").forEach((node) => (node.innerHTML = pixel(node.dataset.pixel)));
