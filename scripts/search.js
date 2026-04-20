import { api } from "./api.js";
import { initTheme, skeleton, clearSkeleton, card, el } from "./ui.js";
import { buildFilterPanel } from "./filters.js";

initTheme();

const $results = document.getElementById("results");
const $title   = document.getElementById("results-title");
const $prev    = document.getElementById("prev");
const $next    = document.getElementById("next");
const $page    = document.getElementById("page-label");
const $input   = document.getElementById("q-input");

const params = new URLSearchParams(location.search);
let q     = params.get("q") || "";
let page  = +(params.get("page") || 1);
let extra = {};
$input.value = q;

const filtersUI = await buildFilterPanel(document.getElementById("filter-groups"));

async function load() {
  $title.textContent = q ? `“${q}”` : "results";
  $page.textContent = `page ${page}`;
  skeleton($results, 18);
  try {
    const data = await api.search(q, { page, ...extra });
    clearSkeleton($results);
    if (!data?.results?.length) {
      $results.append(el("div", { class: "empty" }, "no matches. try fewer words."));
    } else {
      data.results.forEach(it => $results.append(card(it)));
    }
    $prev.disabled = page <= 1;
    $next.disabled = !data?.hasNextPage;
  } catch (e) {
    clearSkeleton($results);
    $results.append(el("div", { class: "empty" }, "couldn't search. try again."));
    console.error(e);
  }
}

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
