import { API_BASE, API_KEY } from "./config.js";

const headers = API_KEY ? { "X-API-Key": API_KEY } : {};

async function call(path, params) {
  const url = new URL(API_BASE + path);
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      if (v == null || v === "") continue;
      if (Array.isArray(v)) v.forEach(x => url.searchParams.append(k, x));
      else url.searchParams.set(k, v);
    }
  }
  const r = await fetch(url, { headers });
  if (!r.ok) throw new Error(`api ${r.status} on ${path}`);
  return r.json();
}

export const api = {
  base: API_BASE,
  ping:     ()           => fetch(API_BASE + "/", { headers }).then(r => r.ok),
  trending: (page = 1)   => call("/trending", { page }),
  latest:   (page = 1)   => call("/latest",   { page }),
  filters:  ()           => call("/filters"),
  search:   (q, opts={}) => call("/search",   { keyword: q, page: 1, ...opts }),
  details:  (id)         => call("/details",  { id }),
  episodes: (id)         => call("/episodes", { id }),
  servers:  (token)      => call(`/servers/${encodeURIComponent(token)}`),
  sources:  (serverId)   => call(`/sources/${encodeURIComponent(serverId)}`),
  proxy:    (rawUrl, ref) => {
    const u = new URL(API_BASE + "/proxy");
    u.searchParams.set("url", rawUrl);
    if (ref) u.searchParams.set("ref", ref);
    return u.toString();
  },
};
