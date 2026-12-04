/* Shared chrome for the design mockups: status bar and bottom navigation. */

const ICONS = {
  home: '<path d="m3 10 9-7 9 7"/><path d="M5 9v11h14V9M9 20v-6h6v6"/>',
  chat: '<path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5H5l-2 2v-6A7.5 7.5 0 1 1 20 11.5Z"/><path d="M8 11h.01M12 11h.01M16 11h.01"/>',
  group: '<circle cx="9" cy="8" r="3"/><path d="M3 20v-1a6 6 0 0 1 12 0v1H3Zm13-9a3 3 0 1 0-1-5.83M18 14a5 5 0 0 1 3 4.58V20h-3"/>',
  broadcast: '<path d="M4 10v4a2 2 0 0 0 2 2h2l8 4V4l-8 4H6a2 2 0 0 0-2 2Zm4 6 1.5 5h3L11 17"/><path d="M19 9a4 4 0 0 1 0 6M21 6a8 8 0 0 1 0 12"/>',
  profile: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  search: '<circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 5 5"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"/>',
  moon: '<path d="M20.5 14.2A8.5 8.5 0 0 1 9.8 3.5 8.5 8.5 0 1 0 20.5 14.2Z"/>',
  spark: '<path d="m12 3 1.7 5.3L19 10l-5.3 1.7L12 17l-1.7-5.3L5 10l5.3-1.7L12 3Z"/><path d="m19 15 .9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9L19 15Z"/>',
  back: '<path d="m15 5-7 7 7 7"/>',
  more: '<circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/>',
  heart: '<path d="M12 20s-7-4.4-7-9.2A4.1 4.1 0 0 1 12 8a4.1 4.1 0 0 1 7 2.8C19 15.6 12 20 12 20Z"/>',
  reply: '<path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5H5l-2 2v-6A7.5 7.5 0 1 1 20 11.5Z"/>',
  attach: '<path d="M20 11.5 11 20a5 5 0 0 1-7-7l9-9a3.5 3.5 0 0 1 5 5l-9 9a2 2 0 0 1-3-3l8-8"/>',
  send: '<path d="M4 12 20 4l-6 16-3-7-7-1Z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V5.5A1.5 1.5 0 0 0 14.5 4h-9A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16H8"/>',
  share: '<circle cx="17" cy="6" r="2.5"/><circle cx="7" cy="12" r="2.5"/><circle cx="17" cy="18" r="2.5"/><path d="m9.2 10.7 5.6-3.4M9.2 13.3l5.6 3.4"/>',
};

const NAV = [
  ["home", "Home", "home"],
  ["chats", "Chats", "chat"],
  ["groups", "Groups", "group"],
  ["channels", "Channels", "broadcast"],
  ["profile", "Profile", "profile"],
];

function icon(name, size) {
  const s = size || 20;
  return `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ""}</svg>`;
}

function statusBar() {
  return `<div class="statusbar">
    <span>9:41</span>
    <span class="status-icons">
      <svg width="17" height="11" viewBox="0 0 17 11" fill="currentColor" aria-hidden="true"><rect x="0" y="7" width="3" height="4" rx="1"/><rect x="4.5" y="5" width="3" height="6" rx="1"/><rect x="9" y="2.5" width="3" height="8.5" rx="1"/><rect x="13.5" y="0" width="3" height="11" rx="1"/></svg>
      <svg width="16" height="12" viewBox="0 0 16 12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M1.5 4.5a9 9 0 0 1 13 0"/><path d="M4 7a5.6 5.6 0 0 1 8 0"/><path d="M6.6 9.4a2.2 2.2 0 0 1 2.8 0"/><circle cx="8" cy="11" r=".6" fill="currentColor"/></svg>
      <svg width="24" height="12" viewBox="0 0 24 12" fill="none" aria-hidden="true"><rect x="0.6" y="0.6" width="20" height="10.8" rx="3" stroke="currentColor" stroke-opacity=".4"/><rect x="2.4" y="2.4" width="15" height="7.2" rx="1.6" fill="currentColor"/><path d="M22.4 4v4a2.2 2.2 0 0 0 0-4Z" fill="currentColor" fill-opacity=".5"/></svg>
    </span>
  </div>`;
}

function bottomNav(active) {
  const items = NAV.map(([id, label, name]) =>
    `<a class="navitem${id === active ? " active" : ""}">${icon(name)}<span>${label}</span></a>`,
  ).join("");
  return `<nav class="bottomnav" aria-label="Primary">${items}</nav>`;
}

document.querySelectorAll("[data-chrome]").forEach((root) => {
  const chrome = root.getAttribute("data-chrome");
  const active = root.getAttribute("data-active") || "";
  const nav = root.getAttribute("data-nav") !== "off";
  if (chrome === "none") return;
  if (!root.querySelector(".statusbar")) root.insertAdjacentHTML("afterbegin", statusBar());
  if (chrome === "app" && nav && !root.querySelector(".bottomnav")) {
    root.insertAdjacentHTML("beforeend", bottomNav(active));
  }
});
