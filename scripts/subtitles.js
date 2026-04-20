// VTT (and a tiny bit of SRT) parser → array of {start, end, text}

function ts(str) {
  // accepts "HH:MM:SS.mmm" or "MM:SS.mmm" or with comma decimal (SRT)
  str = str.trim().replace(",", ".");
  const parts = str.split(":");
  let h = 0, m = 0, s = 0;
  if (parts.length === 3) [h, m, s] = parts.map(Number);
  else if (parts.length === 2) { [m, s] = parts.map(Number); }
  else s = Number(parts[0]);
  return h * 3600 + m * 60 + s;
}

function stripTags(t) {
  return t
    .replace(/<\/?[^>]+>/g, "")
    .replace(/\{[^}]+\}/g, "")
    .trim();
}

export function parseSubtitles(text) {
  const out = [];
  if (!text) return out;
  const isSrt = !/^WEBVTT/i.test(text.trim());
  // normalise line endings
  text = text.replace(/\r/g, "");
  const blocks = text.split(/\n\n+/);
  for (const block of blocks) {
    const lines = block.split("\n").filter(Boolean);
    if (!lines.length) continue;
    // SRT often begins with an index line
    if (isSrt && /^\d+$/.test(lines[0])) lines.shift();
    const tIdx = lines.findIndex(l => l.includes("-->"));
    if (tIdx === -1) continue;
    const [a, b] = lines[tIdx].split("-->").map(s => s.trim().split(" ")[0]);
    const start = ts(a), end = ts(b);
    const txt = stripTags(lines.slice(tIdx + 1).join("\n"));
    if (txt) out.push({ start, end, text: txt });
  }
  return out;
}
