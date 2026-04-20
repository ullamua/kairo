// Generate a deterministic gradient + initials placeholder for posters
// when the upstream API doesn't provide a thumbnail.

const PALETTES = [
  ["#3a2f4a", "#7a5e9c"],
  ["#1e3a4a", "#4a8aa8"],
  ["#3a1e2e", "#a85a7a"],
  ["#2a3a1e", "#7aa85a"],
  ["#3a2e1e", "#a87a4a"],
  ["#1e2a3a", "#5a7aa8"],
  ["#3a1e1e", "#a85a5a"],
  ["#2a1e3a", "#7a5aa8"],
];

function hashStr(s) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = ((h << 5) - h + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

function initials(title) {
  if (!title) return "?";
  const w = title.split(/\s+/).filter(Boolean);
  if (w.length === 1) return w[0].slice(0, 2).toUpperCase();
  return (w[0][0] + (w[1][0] || "")).toUpperCase();
}

export function applyPosterPlaceholder(node, title) {
  const [a, b] = PALETTES[hashStr(title || "x") % PALETTES.length];
  node.style.background = `linear-gradient(135deg, ${a}, ${b})`;
  node.style.display = "flex";
  node.style.alignItems = "center";
  node.style.justifyContent = "center";
  node.style.color = "rgba(255,255,255,.85)";
  node.style.fontFamily = "var(--font-display, serif)";
  node.style.fontStyle = "italic";
  node.style.fontSize = "1.4rem";
  node.style.letterSpacing = ".08em";
  node.textContent = initials(title);
}
