import { api } from "./api.js";
import { initTheme, skeleton, clearSkeleton, card, el } from "./ui.js";

initTheme();

const $trending = document.getElementById("trending");
const $latest   = document.getElementById("latest");
const $status   = document.getElementById("api-status");

skeleton($trending, 12);
skeleton($latest, 12);

api.ping().then(ok => {
  $status.textContent = ok ? "api online" : "api offline — set the URL in scripts/config.js";
  $status.classList.add(ok ? "ok" : "bad");
}).catch(() => {
  $status.textContent = "api unreachable — set the URL in scripts/config.js";
  $status.classList.add("bad");
});

function render(container, data) {
  clearSkeleton(container);
  if (!data?.results?.length) {
    container.append(el("div", { class: "empty" }, "nothing here, yet."));
    return;
  }
  data.results.slice(0, 18).forEach(it => container.append(card(it)));
}

api.trending(1).then(d => render($trending, d)).catch(() => render($trending, { results: [] }));
api.latest(1).then(d => render($latest, d)).catch(() => render($latest, { results: [] }));
