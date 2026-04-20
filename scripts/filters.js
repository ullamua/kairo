// shared filter UI for browse + search

import { api } from "./api.js";
import { el } from "./ui.js";

// filter shape from the API:
// { types, genres, status, sortBy, seasons, ratings, countries, languages }
// Each is an array of {label, value}.
// Map them to the query params /search expects (genre[], type[], etc.)

const PARAM_MAP = {
  types:     "type[]",
  genres:    "genre[]",
  status:    "status[]",
  sortBy:    "sort",      // single
  seasons:   "season[]",
  ratings:   "rating[]",
  countries: "country[]",
  languages: "language[]",
};

const LABELS = {
  types: "type",
  genres: "genre",
  status: "status",
  sortBy: "sort by",
  seasons: "season",
  ratings: "rating",
  countries: "country",
  languages: "language",
};

let cachedFilters = null;

export async function loadFilters() {
  if (cachedFilters) return cachedFilters;
  cachedFilters = await api.filters();
  return cachedFilters;
}

export async function buildFilterPanel(container, initial = {}) {
  const filters = await loadFilters();
  container.innerHTML = "";

  const state = {};
  for (const k of Object.keys(PARAM_MAP)) {
    if (k === "sortBy") {
      state[k] = initial.sort || "";
    } else {
      const arr = initial[PARAM_MAP[k]] || initial[k] || [];
      state[k] = new Set(Array.isArray(arr) ? arr : (arr ? [arr] : []));
    }
  }

  for (const key of ["sortBy", "genres", "types", "status", "seasons", "languages", "countries", "ratings"]) {
    const opts = filters[key];
    if (!opts || !opts.length) continue;
    const open = (key === "sortBy" || key === "genres");
    const grp  = el("details", { class: "filter-group", ...(open ? { open: "" } : {}) },
      el("summary", {}, LABELS[key])
    );

    if (key === "sortBy") {
      const sel = el("select");
      sel.append(el("option", { value: "" }, "— default —"));
      opts.forEach(o => {
        const opt = el("option", { value: o.value }, o.label);
        if (state.sortBy === o.value) opt.selected = true;
        sel.append(opt);
      });
      sel.addEventListener("change", () => { state.sortBy = sel.value; });
      grp.append(sel);
    } else {
      const wrap = el("div", { class: "filter-options" });
      opts.forEach(o => {
        const chip = el("button", {
          class: "chip" + (state[key].has(String(o.value)) ? " active" : ""),
          type: "button",
          dataset: { value: o.value },
        }, o.label);
        chip.addEventListener("click", () => {
          const v = String(o.value);
          if (state[key].has(v)) state[key].delete(v); else state[key].add(v);
          chip.classList.toggle("active");
        });
        wrap.append(chip);
      });
      grp.append(wrap);
    }
    container.append(grp);
  }

  return {
    serialize() {
      const out = {};
      for (const [k, p] of Object.entries(PARAM_MAP)) {
        if (k === "sortBy") {
          if (state.sortBy) out.sort = state.sortBy;
        } else {
          const arr = [...state[k]];
          if (arr.length) out[p] = arr;
        }
      }
      return out;
    },
    clear() {
      for (const k of Object.keys(state)) {
        if (k === "sortBy") { state.sortBy = ""; continue; }
        state[k].clear();
      }
      container.querySelectorAll(".chip.active").forEach(c => c.classList.remove("active"));
      container.querySelectorAll("select").forEach(s => s.value = "");
    },
  };
}
