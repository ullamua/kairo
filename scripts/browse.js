import { api } from "./api.js";
import { initTheme, skeleton, clearSkeleton, card, el } from "./ui.js";
import { buildFilterPanel } from "./filters.js";

initTheme();

const $results = document.getElementById("results");
const $title   = document.getElementById("results-title");
const $prev    = document.getElementById("prev");
const $next    = document.getElementById("next");
const $page    = document.getElementById("page-label");
const tabs     = [...document.querySelectorAll(".tab")];

const params  = new URLSearchParams(location.search);
let mode      = params.get("mode") || (params.get("sort") === "updated_date" ? "latest" : "trending");
let page      = +(params.get("page") || 1);
let extra     = {};   // when in trending/latest, extra filters override into search mode

const filtersUI = await buildFilterPanel(document.getElementById("filter-groups"));

function setActiveTab() {
  tabs.forEach(t => t.classList.toggle("active", t.dataset.mode === mode));
  $title.textContent = mode === "latest" ? "latest updates" : "trending";
}

async function load() {
  setActiveTab();
  $page.textContent = `page ${page}`;
  skeleton($results, 18);
  try {
    let data;
    if (Object.keys(extra).length) {
      data = await api.search("", { page, ...extra, sort: extra.sort || (mode === "latest" ? "updated_date" : "trending") });
      $title.textContent = "filtered";
    } else if (mode === "latest") {
      data = await api.latest(page);
    } else {
      data = await api.trending(page);
    }
    clearSkeleton($results);
    if (!data?.results?.length) {
      $results.append(el("div", { class: "empty" }, "no results."));
    } else {
      data.results.forEach(it => $results.append(card(it)));
    }
    $prev.disabled = page <= 1;
    $next.disabled = !data?.hasNextPage;
  } catch (e) {
    clearSkeleton($results);
    $results.append(el("div", { class: "empty" }, "couldn't load. try again later."));
    console.error(e);
  }
}

tabs.forEach(t => t.addEventListener("click", () => {
  mode = t.dataset.mode;
  page = 1;
  load();
}));
$prev.addEventListener("click", () => { if (page > 1) { page--; load(); window.scrollTo(0, 0); } });
$next.addEventListener("click", () => { page++; load(); window.scrollTo(0, 0); });

document.getElementById("apply").addEventListener("click", () => {
  extra = filtersUI.serialize();
  page = 1;
  load();
});
document.getElementById("clear").addEventListener("click", () => {
  filtersUI.clear();
  extra = {};
  page = 1;
  load();
});

load();
