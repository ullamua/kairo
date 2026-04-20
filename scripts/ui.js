// theme + tiny utilities shared across pages

const THEME_KEY = "kairo:theme";

function applyTheme(t) {
  document.documentElement.setAttribute("data-theme", t);
  try { localStorage.setItem(THEME_KEY, t); } catch {}
}

export function initTheme() {
  let t;
  try { t = localStorage.getItem(THEME_KEY); } catch {}
  if (!t) {
    t = window.matchMedia?.("(prefers-color-scheme: light)").matches ? "light" : "dark";
  }
  applyTheme(t);
  document.getElementById("theme-toggle")?.addEventListener("click", () => {
    const cur = document.documentElement.getAttribute("data-theme");
    applyTheme(cur === "dark" ? "light" : "dark");
  });
}

// ─── helpers ──────────────────────────────────────
export function el(tag, attrs = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === "class") n.className = v;
    else if (k === "html") n.innerHTML = v;
    else if (k.startsWith("on")) n.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === "dataset") Object.assign(n.dataset, v);
    else n.setAttribute(k, v);
  }
  for (const k of kids.flat()) {
    if (k == null) continue;
    n.append(k.nodeType ? k : document.createTextNode(k));
  }
  return n;
}

export function skeleton(container, count) {
  container.innerHTML = "";
  container.classList.add("skeleton-grid");
  for (let i = 0; i < count; i++) container.append(el("div", { class: "skel-card" }));
}
export function clearSkeleton(container) {
  container.classList.remove("skeleton-grid");
  container.innerHTML = "";
}

// build a clickable poster card from a search/trending/latest item
export function card(item) {
  const detailUrl = `pages/details.html?id=${encodeURIComponent(item.id)}`;
  // Adjust relative url depending on which folder the page lives in
  const here = location.pathname;
  const url  = here.includes("/pages/") ? `details.html?id=${encodeURIComponent(item.id)}` : detailUrl;

  const a = el("a", { class: "card", href: url, title: item.title });
  const wrap = el("div", { class: "poster-wrap" });
  const img = el("img", { alt: item.title, loading: "lazy", referrerpolicy: "no-referrer" });
  if (item.thumbnail) {
    img.addEventListener("load", () => img.classList.add("loaded"));
    img.addEventListener("error", () => img.style.opacity = ".2");
    img.src = item.thumbnail;
  }
  wrap.append(img);
  a.append(wrap, el("div", { class: "meta" },
    el("div", { class: "t" }, item.title || "untitled"),
    item.jpTitle ? el("div", { class: "jp" }, item.jpTitle) : null
  ));
  return a;
}

export function fmtTime(s) {
  if (!isFinite(s) || s < 0) s = 0;
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = Math.floor(s % 60).toString().padStart(2, "0");
  return h ? `${h}:${m.toString().padStart(2, "0")}:${sec}` : `${m}:${sec}`;
}

// debounce
export function debounce(fn, ms = 300) {
  let t;
  return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
}
