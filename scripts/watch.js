import { api } from "./api.js";
import { initTheme, el, fmtTime } from "./ui.js";
import { parseSubtitles } from "./subtitles.js";
import { applyPosterPlaceholder } from "./placeholder.js";

initTheme();

// ---- query ----
const q = new URLSearchParams(location.search);
const animeId = q.get("id");
const epToken = q.get("ep");
const epNum   = q.get("n") || "";
if (!animeId || !epToken) location.replace("../index.html");

document.getElementById("back-link").href = `details.html?id=${encodeURIComponent(animeId)}`;

// ---- DOM refs ----
const wrap     = document.getElementById("player-wrap");
const video    = document.getElementById("video");
const veil     = document.getElementById("loading-veil");
const skip     = document.getElementById("skip-btn");

const playBtn  = document.getElementById("play");
const back10   = document.getElementById("back10");
const fwd10    = document.getElementById("fwd10");
const muteBtn  = document.getElementById("mute");
const volRange = document.getElementById("volume");
const tCur     = document.getElementById("t-cur");
const tTot     = document.getElementById("t-tot");
const seek     = document.getElementById("seekbar");
const buffEl   = document.getElementById("buffered");
const progEl   = document.getElementById("progress");
const thumbEl  = document.getElementById("seek-thumb");
const markers  = document.getElementById("markers");

const speedBtn  = document.getElementById("speed-btn");
const speedMenu = document.getElementById("speed-menu");
const qualBtn   = document.getElementById("quality-btn");
const qualMenu  = document.getElementById("quality-menu");
const ccBtn     = document.getElementById("cc-btn");
const ccMenu    = document.getElementById("cc-menu");
const pipBtn    = document.getElementById("pip");
const fsBtn     = document.getElementById("fs");

const subsOverlay = document.getElementById("subs-overlay");
const toast       = document.getElementById("toast");

const epTitle = document.getElementById("ep-title");
const prevEp  = document.getElementById("prev-ep");
const nextEp  = document.getElementById("next-ep");

const serverList = document.getElementById("server-list");
const dlBtn      = document.getElementById("dl-btn");

const sideEps    = document.getElementById("side-eps");
const sideTitle  = document.getElementById("side-title");

// ---- state ----
let hls = null;
let allEpisodes = [];
let currentEpIdx = -1;
let currentSources = null;
let currentServers = null;
let currentServerId = null;
let subTracks = [];     // [{label, url, default}]
let activeSubCues = [];
let activeSubIdx = -1;
let skipRanges = null;  // {intro:[s,e]?, outro:[s,e]?}
let lastSelectedSub = null;

// ---- player state restore ----
const PROG_KEY = `kairo:prog:${animeId}:${epToken}`;
const VOL_KEY  = "kairo:vol";
const RATE_KEY = "kairo:rate";
const SUB_KEY  = "kairo:sub";  // last chosen language label

try {
  const v = +(localStorage.getItem(VOL_KEY) ?? 1);
  video.volume = v; volRange.value = v;
  const r = +(localStorage.getItem(RATE_KEY) ?? 1);
  if (r) video.playbackRate = r;
  lastSelectedSub = localStorage.getItem(SUB_KEY);
} catch {}

// ---- helpers ----
function showToast(msg, ms = 1400) {
  toast.textContent = msg;
  toast.hidden = false;
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => toast.hidden = true, ms);
}
function setVeil(on) { veil.classList.toggle("show", !!on); }

// ---- load episodes (sidebar + nav) ----
api.episodes(animeId).then(d => {
  allEpisodes = d.episodes || [];
  currentEpIdx = allEpisodes.findIndex(e => e.token === epToken);
  const cur = allEpisodes[currentEpIdx];
  if (cur) epTitle.textContent = cur.title || `episode ${cur.number}`;
  else epTitle.textContent = `episode ${epNum}`;

  sideTitle.textContent = `episodes · ${allEpisodes.length}`;
  sideEps.innerHTML = "";
  allEpisodes.forEach((ep, i) => {
    const cls = "ep" + (i === currentEpIdx ? " current" : "") + (ep.type === "Dub" ? " dub" : ep.type === "Sub & Dub" ? " both" : "");
    const node = el("button", { class: cls, title: ep.title || `Episode ${ep.number}` }, ep.number);
    node.addEventListener("click", () => goEp(i));
    sideEps.append(node);
  });

  prevEp.disabled = currentEpIdx <= 0;
  nextEp.disabled = currentEpIdx === -1 || currentEpIdx >= allEpisodes.length - 1;
  prevEp.addEventListener("click", () => goEp(currentEpIdx - 1));
  nextEp.addEventListener("click", () => goEp(currentEpIdx + 1));
}).catch(console.error);

function goEp(i) {
  const ep = allEpisodes[i];
  if (!ep) return;
  const u = new URL("watch.html", location.href);
  u.searchParams.set("id", animeId);
  u.searchParams.set("ep", ep.token);
  u.searchParams.set("n", ep.number);
  location.href = u.toString();
}

// related on the side
api.details(animeId).then(d => {
  const items = (d.related || []).slice(0, 10);
  if (!items.length) return;
  document.getElementById("side-related-block").hidden = false;
  const box = document.getElementById("side-related");
  items.forEach(s => {
    const itemId = s.id || (s.url ? s.url.split("animekai.to/").pop() : null);
    const url = itemId ? `details.html?id=${encodeURIComponent(itemId)}` : "#";
    const row = el("a", { class: "related-row", href: url, title: s.title });
    const pw = el("div", { class: "pw" });
    if (s.thumbnail) {
      const img = new Image();
      img.referrerPolicy = "no-referrer";
      img.onload = () => { pw.style.backgroundImage = `url("${s.thumbnail}")`; };
      img.onerror = () => applyPosterPlaceholder(pw, s.title);
      img.src = s.thumbnail;
    } else {
      applyPosterPlaceholder(pw, s.title);
    }
    row.append(pw, el("div", { class: "rt" }, s.title || "—"));
    box.append(row);
  });
}).catch(() => {});

// ---- servers + sources ----
async function loadServers() {
  setVeil(true);
  serverList.innerHTML = "";
  try {
    const { servers } = await api.servers(epToken);
    currentServers = servers || [];
    if (!currentServers.length) {
      serverList.append(el("div", { class: "server" }, "no servers found"));
      setVeil(false);
      return;
    }

    // pick "auto" if present, else first
    let pick = currentServers.find(s => s.type === "auto") || currentServers[0];
    let pickBtn = null;

    currentServers.forEach(s => {
      const name = `${s.serverName} · ${s.typeName}`;
      const btn = el("button", { class: "server" + (s === pick ? " active" : "") }, name);
      btn.addEventListener("click", () => selectServer(s, btn));
      serverList.append(btn);
      if (s === pick) pickBtn = btn;
    });
    selectServer(pick, pickBtn);
  } catch (e) {
    console.error(e);
    showToast("couldn't fetch servers");
    setVeil(false);
  }
}

async function selectServer(server, btn) {
  [...serverList.children].forEach(b => b.classList.remove("active"));
  btn?.classList.add("active");
  currentServerId = server.serverId;
  setVeil(true);

  // Some upstream servers (notably Hard Sub) often fail their FIRST extraction
  // attempt on a cold cache and succeed immediately on a retry. Try up to 2x
  // with a small delay before giving up, so users don't see a phantom failure.
  const fetchSourcesWithRetry = async () => {
    let lastData = null, lastErr = null;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const data = await api.sources(server.serverId);
        if (data?.sources?.length) return data;
        lastData = data;
      } catch (e) {
        lastErr = e;
      }
      if (attempt === 0) await new Promise(r => setTimeout(r, 800));
    }
    if (lastErr) throw lastErr;
    return lastData;
  };

  try {
    const data = await fetchSourcesWithRetry();
    currentSources = data;
    if (!data?.sources?.length) {
      showToast(data?.error || "no streams — try another server");
      setVeil(false);
      return;
    }
    skipRanges = data.skip || null;
    drawMarkers();
    setupSubtitleMenu(data.subtitles || []);
    setupDownload(data.download);
    loadStream(data.sources[0].file, data.sources[0].type);
  } catch (e) {
    console.error(e);
    showToast("couldn't load source — try another server");
    setVeil(false);
  }
}

function setupDownload(url) {
  if (url) {
    dlBtn.hidden = false;
    dlBtn.href = url;
    dlBtn.target = "_blank";
    dlBtn.rel = "noopener";
    dlBtn.download = `${animeId.replace(/[^a-z0-9]/gi, "_")}-ep${epNum}.mp4`;
  } else {
    dlBtn.hidden = true;
  }
}

// ---- HLS load + quality ----
function loadStream(url, type) {
  if (hls) { hls.destroy(); hls = null; }
  qualMenu.innerHTML = "";
  qualBtn.textContent = "auto";

  const isHls = type === "hls" || /\.m3u8(\?|$)/i.test(url);

  if (isHls && window.Hls?.isSupported()) {
    hls = new Hls({ enableWorker: true, lowLatencyMode: false });
    hls.on(Hls.Events.MANIFEST_PARSED, () => {
      buildQualityMenu();
      // restore progress
      try {
        const t = +(localStorage.getItem(PROG_KEY) || 0);
        if (t > 5 && t < (video.duration || 1e9) - 30) video.currentTime = t;
      } catch {}
      video.play().catch(()=>{});
    });
    hls.on(Hls.Events.LEVEL_SWITCHED, () => updateQualityLabel());
    hls.on(Hls.Events.ERROR, (_e, data) => {
      if (data.fatal) {
        showToast("stream error — try another server");
        console.error("HLS fatal", data);
      }
    });
    hls.loadSource(url);
    hls.attachMedia(video);
  } else if (isHls && video.canPlayType("application/vnd.apple.mpegurl")) {
    video.src = url;
    qualMenu.innerHTML = '<div class="menu-label">quality</div><button class="active">auto</button>';
    video.addEventListener("loadedmetadata", () => {
      try {
        const t = +(localStorage.getItem(PROG_KEY) || 0);
        if (t > 5 && t < video.duration - 30) video.currentTime = t;
      } catch {}
      video.play().catch(()=>{});
    }, { once: true });
  } else {
    // mp4 / dash fallback
    video.src = url;
    qualMenu.innerHTML = '<div class="menu-label">quality</div><button class="active">auto</button>';
    video.play().catch(()=>{});
  }
}

function buildQualityMenu() {
  if (!hls) return;
  qualMenu.innerHTML = '<div class="menu-label">quality</div>';
  const auto = el("button", { dataset: { lvl: "-1" } }, "auto");
  auto.classList.add("active");
  auto.addEventListener("click", () => { hls.currentLevel = -1; closeMenus(); updateQualityLabel(); });
  qualMenu.append(auto);
  hls.levels.forEach((l, i) => {
    const label = (l.height ? l.height + "p" : Math.round(l.bitrate/1000) + "k");
    const b = el("button", { dataset: { lvl: i } }, label);
    b.addEventListener("click", () => { hls.currentLevel = i; closeMenus(); updateQualityLabel(); });
    qualMenu.append(b);
  });
}

function updateQualityLabel() {
  if (!hls) { qualBtn.textContent = "auto"; return; }
  const lvl = hls.currentLevel;
  if (lvl === -1 || !hls.levels[lvl]) qualBtn.textContent = "auto";
  else qualBtn.textContent = hls.levels[lvl].height ? hls.levels[lvl].height + "p" : "auto";
  // mark active
  [...qualMenu.querySelectorAll("button")].forEach(b => {
    b.classList.toggle("active", +b.dataset.lvl === lvl);
  });
}

// ---- subtitles (soft) ----
function setupSubtitleMenu(tracks) {
  subTracks = tracks;
  ccMenu.innerHTML = "";
  ccMenu.append(el("div", { class: "menu-label" }, "subtitles"));
  const off = el("button", {}, "off");
  off.addEventListener("click", () => { setActiveSub(-1); closeMenus(); });
  ccMenu.append(off);
  tracks.forEach((t, i) => {
    const b = el("button", {}, t.label || `track ${i + 1}`);
    b.addEventListener("click", () => { setActiveSub(i); closeMenus(); });
    ccMenu.append(b);
  });
  // pick: last user choice → first marked default → first English → first
  let pick = -1;
  if (lastSelectedSub) {
    const i = tracks.findIndex(t => (t.label || "").toLowerCase() === lastSelectedSub.toLowerCase());
    if (i !== -1) pick = i;
  }
  if (pick === -1) pick = tracks.findIndex(t => t.default);
  if (pick === -1) pick = tracks.findIndex(t => /english/i.test(t.label || ""));
  if (pick === -1 && tracks.length) pick = 0;
  setActiveSub(pick);
}

async function setActiveSub(i) {
  activeSubIdx = i;
  activeSubCues = [];
  subsOverlay.textContent = "";
  [...ccMenu.querySelectorAll("button")].forEach(b => b.classList.remove("active"));
  // off button is the first <button> after the label
  const buttons = ccMenu.querySelectorAll("button");
  if (i === -1) buttons[0]?.classList.add("active");
  else buttons[i + 1]?.classList.add("active");

  if (i === -1 || !subTracks[i]) return;
  try {
    const r = await fetch(subTracks[i].file);
    const txt = await r.text();
    activeSubCues = parseSubtitles(txt);
    try { localStorage.setItem(SUB_KEY, subTracks[i].label || ""); } catch {}
  } catch (e) {
    showToast("couldn't load subtitle");
    console.error(e);
  }
}

function tickSubs() {
  if (!activeSubCues.length) { subsOverlay.textContent = ""; return; }
  const t = video.currentTime;
  // bsearch lite
  let lo = 0, hi = activeSubCues.length - 1, found = null;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const c = activeSubCues[mid];
    if (t < c.start) hi = mid - 1;
    else if (t > c.end) lo = mid + 1;
    else { found = c; break; }
  }
  if (found) {
    subsOverlay.innerHTML = "";
    found.text.split("\n").forEach((line, i, arr) => {
      subsOverlay.append(el("span", {}, line));
      if (i < arr.length - 1) subsOverlay.append(el("br"));
    });
  } else {
    subsOverlay.textContent = "";
  }
}

// ---- skip markers ----
function drawMarkers() {
  markers.innerHTML = "";
  if (!skipRanges) return;
  const dur = video.duration;
  if (!isFinite(dur) || dur <= 0) {
    video.addEventListener("loadedmetadata", drawMarkers, { once: true });
    return;
  }
  for (const k of ["intro", "outro"]) {
    const r = skipRanges[k];
    if (Array.isArray(r) && r.length === 2) {
      const m = el("div", { class: "mk", title: `${k}: ${fmtTime(r[0])}–${fmtTime(r[1])}` });
      m.style.left = (r[0] / dur * 100) + "%";
      markers.append(m);
    }
  }
}

skip.addEventListener("click", () => {
  if (!skipRanges) return;
  const t = video.currentTime;
  for (const k of ["intro", "outro"]) {
    const r = skipRanges[k];
    if (Array.isArray(r) && r.length === 2 && t >= r[0] && t < r[1]) {
      video.currentTime = r[1] + 0.1;
      skip.hidden = true;
      showToast(`skipped ${k}`);
      return;
    }
  }
});

function tickSkipChip() {
  if (!skipRanges) { skip.hidden = true; return; }
  const t = video.currentTime;
  for (const k of ["intro", "outro"]) {
    const r = skipRanges[k];
    if (Array.isArray(r) && r.length === 2 && t >= r[0] && t < r[1]) {
      skip.textContent = `skip ${k} →`;
      skip.hidden = false;
      return;
    }
  }
  skip.hidden = true;
}

// ---- play/pause + ui sync ----
playBtn.addEventListener("click", togglePlay);
video.addEventListener("click", togglePlay);
function togglePlay() { if (video.paused) video.play(); else video.pause(); }

video.addEventListener("play",  () => wrap.classList.add("playing"));
video.addEventListener("pause", () => wrap.classList.remove("playing"));
video.addEventListener("waiting", () => setVeil(true));
video.addEventListener("playing", () => setVeil(false));
video.addEventListener("canplay", () => setVeil(false));

// progress + buffer
video.addEventListener("timeupdate", () => {
  const d = video.duration || 0;
  const t = video.currentTime || 0;
  const pct = d ? (t / d * 100) : 0;
  progEl.style.width = pct + "%";
  thumbEl.style.left = pct + "%";
  tCur.textContent = fmtTime(t);
  tTot.textContent = fmtTime(d);
  tickSubs();
  tickSkipChip();
  // throttle progress save
  if (!tickSubs._save || performance.now() - tickSubs._save > 4000) {
    tickSubs._save = performance.now();
    try { localStorage.setItem(PROG_KEY, String(t)); } catch {}
  }
});
video.addEventListener("progress", () => {
  try {
    if (video.buffered.length) {
      const end = video.buffered.end(video.buffered.length - 1);
      const d = video.duration || 0;
      buffEl.style.width = (d ? end / d * 100 : 0) + "%";
    }
  } catch {}
});
video.addEventListener("durationchange", drawMarkers);

// seekbar
function seekFromEvent(e) {
  const r = seek.getBoundingClientRect();
  const x = (e.touches?.[0] ?? e).clientX - r.left;
  const ratio = Math.max(0, Math.min(1, x / r.width));
  if (isFinite(video.duration)) video.currentTime = ratio * video.duration;
}
let seeking = false;
seek.addEventListener("pointerdown", e => { seeking = true; seek.setPointerCapture(e.pointerId); seekFromEvent(e); });
seek.addEventListener("pointermove", e => { if (seeking) seekFromEvent(e); });
seek.addEventListener("pointerup",   e => { seeking = false; });

// vol + mute
volRange.addEventListener("input", () => {
  video.volume = +volRange.value;
  video.muted = video.volume === 0;
  try { localStorage.setItem(VOL_KEY, String(video.volume)); } catch {}
});
muteBtn.addEventListener("click", () => {
  video.muted = !video.muted;
  if (!video.muted && video.volume === 0) { video.volume = 1; volRange.value = 1; }
});
video.addEventListener("volumechange", () => {
  wrap.classList.toggle("muted", video.muted || video.volume === 0);
  volRange.value = video.muted ? 0 : video.volume;
});

// skip 10s
back10.addEventListener("click", () => video.currentTime = Math.max(0, video.currentTime - 10));
fwd10 .addEventListener("click", () => video.currentTime = Math.min(video.duration || 0, video.currentTime + 10));

// menus
function closeMenus(except) {
  [speedMenu, qualMenu, ccMenu].forEach(m => { if (m !== except) m.hidden = true; });
}
function toggle(menu, btn) {
  const open = menu.hidden;
  closeMenus(menu);
  menu.hidden = !open;
  nudge();
}
speedBtn.addEventListener("click", () => toggle(speedMenu, speedBtn));
qualBtn .addEventListener("click", () => toggle(qualMenu,  qualBtn));
ccBtn   .addEventListener("click", () => toggle(ccMenu,    ccBtn));
document.addEventListener("click", e => {
  if (!e.target.closest(".menu-wrap")) closeMenus();
});

speedMenu.addEventListener("click", e => {
  const b = e.target.closest("button[data-rate]");
  if (!b) return;
  const r = +b.dataset.rate;
  video.playbackRate = r;
  try { localStorage.setItem(RATE_KEY, String(r)); } catch {}
  speedBtn.textContent = r === 1 ? "1×" : r + "×";
  [...speedMenu.children].forEach(c => c.classList.remove("active"));
  b.classList.add("active");
  closeMenus();
});

// PiP
pipBtn.addEventListener("click", async () => {
  try {
    if (document.pictureInPictureElement) await document.exitPictureInPicture();
    else if (video.requestPictureInPicture) await video.requestPictureInPicture();
  } catch {}
});

// fullscreen
fsBtn.addEventListener("click", async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await wrap.requestFullscreen();
  } catch {}
});
document.addEventListener("fullscreenchange", () => {
  wrap.classList.toggle("fs", !!document.fullscreenElement);
});

// keyboard shortcuts
document.addEventListener("keydown", e => {
  if (e.target.matches("input,textarea,select")) return;
  switch (e.key.toLowerCase()) {
    case " ":
    case "k": e.preventDefault(); togglePlay(); break;
    case "j": video.currentTime = Math.max(0, video.currentTime - 10); break;
    case "l": video.currentTime = Math.min(video.duration || 0, video.currentTime + 10); break;
    case "arrowleft":  video.currentTime = Math.max(0, video.currentTime - 5); break;
    case "arrowright": video.currentTime = Math.min(video.duration || 0, video.currentTime + 5); break;
    case "arrowup":   e.preventDefault(); video.volume = Math.min(1, video.volume + .05); break;
    case "arrowdown": e.preventDefault(); video.volume = Math.max(0, video.volume - .05); break;
    case "m": video.muted = !video.muted; break;
    case "f": fsBtn.click(); break;
    case "c": ccBtn.click(); break;
    case "n": if (!nextEp.disabled) nextEp.click(); break;
    case "p": if (!prevEp.disabled) prevEp.click(); break;
    case "escape": closeMenus(); break;
  }
});

// auto-hide controls
let hideTimer = 0;
function anyMenuOpen() {
  return !speedMenu.hidden || !qualMenu.hidden || !ccMenu.hidden;
}
function nudge() {
  wrap.classList.remove("controls-hidden");
  clearTimeout(hideTimer);
  if (!video.paused && !anyMenuOpen()) hideTimer = setTimeout(() => wrap.classList.add("controls-hidden"), 2400);
}
["mousemove", "touchstart", "pointerdown", "keydown"].forEach(ev => wrap.addEventListener(ev, nudge));
video.addEventListener("pause", () => { wrap.classList.remove("controls-hidden"); clearTimeout(hideTimer); });
video.addEventListener("play", nudge);

// ---- go ----
loadServers();
