import { api } from "./api.js";
import { initTheme, el } from "./ui.js";
import { applyPosterPlaceholder } from "./placeholder.js";

initTheme();

const params = new URLSearchParams(location.search);
const id = params.get("id");
if (!id) { location.replace("../index.html"); }

const $hero    = document.getElementById("hero");
const $title   = document.getElementById("title");
const $jp      = document.getElementById("jp");
const $badges  = document.getElementById("badges");
const $desc    = document.getElementById("desc");
const $facts   = document.getElementById("facts");
const $play    = document.getElementById("play-first");
const $eps     = document.getElementById("episodes");
const $epFil   = document.getElementById("ep-filter");
const $epSort  = document.getElementById("ep-sort");
const $seasons = document.getElementById("seasons");
const $related = document.getElementById("related");

let episodes = [];
let asc = true;

function fact(label, val) {
  if (!val) return null;
  return el("div", {}, el("dt", {}, label), el("dd", {}, val));
}

api.details(id).then(d => {
  $hero.classList.remove("loading");
  $title.textContent = d.title || "untitled";
  $jp.textContent    = d.jpTitle || d.altTitles || "";
  if (d.thumbnail) {
    $hero.querySelector(".poster").style.backgroundImage = `url("${d.thumbnail}")`;
  }
  $badges.innerHTML = "";
  if (d.score)     $badges.append(el("span", { class: "score" }, "★ " + d.score));
  if (d.malScore)  $badges.append(el("span", {}, "MAL " + d.malScore));
  if (d.status)    $badges.append(el("span", {}, d.status));
  if (d.rating)    $badges.append(el("span", {}, d.rating));
  if (d.duration)  $badges.append(el("span", {}, d.duration));
  if (d.country)   $badges.append(el("span", {}, d.country));
  $desc.textContent = d.description || "";
  $facts.innerHTML = "";
  [
    fact("genres",    d.genres),
    fact("studios",   d.studios),
    fact("producers", d.producers),
    fact("premiered", d.premiered),
    fact("aired",     d.dateAired),
  ].filter(Boolean).forEach(f => $facts.append(f));

  if (d.seasons?.length) {
    document.getElementById("seasons-block").hidden = false;
    d.seasons.forEach(s => $seasons.append(seasonCard(s)));
  }
  if (d.related?.length) {
    document.getElementById("related-block").hidden = false;
    d.related.forEach(s => $related.append(seasonCard(s)));
  }
}).catch(e => {
  $title.textContent = "couldn't load this title.";
  console.error(e);
});

function seasonCard(s) {
  const itemId = s.id || (s.url ? s.url.split("animekai.to/").pop() : null);
  const url = itemId ? `details.html?id=${encodeURIComponent(itemId)}` : "#";
  const a = el("a", { class: "card", href: url, title: s.title });
  const wrap = el("div", { class: "poster-wrap" });
  if (s.thumbnail) {
    const img = el("img", { src: s.thumbnail, alt: s.title, loading: "lazy", referrerpolicy: "no-referrer" });
    img.addEventListener("load", () => img.classList.add("loaded"));
    img.addEventListener("error", () => { wrap.removeChild(img); applyPosterPlaceholder(wrap, s.title); });
    wrap.append(img);
  } else {
    applyPosterPlaceholder(wrap, s.title);
  }
  a.append(wrap, el("div", { class: "meta" }, el("div", { class: "t" }, s.title || "—")));
  return a;
}

api.episodes(id).then(d => {
  episodes = d.episodes || [];
  renderEps();
  if (episodes[0]) {
    $play.disabled = false;
    $play.addEventListener("click", () => goWatch(episodes[0]));
    $play.textContent = `▶ watch episode ${episodes[0].number}`;
  } else {
    $play.disabled = true;
    $play.textContent = "no episodes available";
  }
}).catch(e => {
  $eps.textContent = "couldn't load episodes.";
  console.error(e);
});

function renderEps() {
  const filter = ($epFil.value || "").trim().toLowerCase();
  const list = (asc ? episodes : [...episodes].reverse())
    .filter(e => !filter || String(e.number).startsWith(filter) || (e.title || "").toLowerCase().includes(filter));
  $eps.innerHTML = "";
  if (!list.length) { $eps.textContent = "no episodes match."; return; }
  list.forEach(ep => {
    const cls = ep.type === "Dub" ? "ep dub" : ep.type === "Sub & Dub" ? "ep both" : "ep";
    const node = el("button", { class: cls, type: "button", title: ep.title || `Episode ${ep.number}` }, ep.number);
    node.addEventListener("click", () => goWatch(ep));
    $eps.append(node);
  });
}
$epFil.addEventListener("input", renderEps);
$epSort.addEventListener("click", () => {
  asc = !asc;
  $epSort.textContent = asc ? "sort ↓" : "sort ↑";
  renderEps();
});

function goWatch(ep) {
  const u = new URL("watch.html", location.href);
  u.searchParams.set("id", id);
  u.searchParams.set("ep", ep.token);
  u.searchParams.set("n",  ep.number);
  location.href = u.toString();
}
