// Turns three picked colors and four palette picks into the keys of the result text.
// Pure functions, no DOM and no random numbers: the same choices always give the same reading.
(function (root) {
  const ROLES = ['m', 'h', 'a']; // morning, haven, ambition
  const CALM_SIDE = ['left', 'right', 'right']; // the quieter palette in pairs 1 to 3
  const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  const toHex = list => '#' + list.map(n => Math.round(Math.max(0, Math.min(255, n))).toString(16).padStart(2, '0')).join('');
  const linear = v => (v /= 255) <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  const gamma = v => 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);

  function oklch(hex) {
    const [r, g, b] = rgb(hex).map(linear);
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
    const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
    const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
    return { L, A, B, C: Math.hypot(A, B), H: (Math.atan2(B, A) * 180 / Math.PI + 360) % 360 };
  }
  // Keeps lightness and hue, and lowers chroma until the color exists on a normal screen.
  function fromOklch(L, C, H) {
    for (let c = C; ; c -= 0.005) {
      c = Math.max(0, c);
      const A = c * Math.cos(H * Math.PI / 180), B = c * Math.sin(H * Math.PI / 180);
      const l = Math.pow(L + 0.3963377774 * A + 0.2158037573 * B, 3);
      const m = Math.pow(L - 0.1055613458 * A - 0.0638541728 * B, 3);
      const s = Math.pow(L - 0.0894841775 * A - 1.291485548 * B, 3);
      const out = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
      if (c === 0 || out.every(v => v > -0.0005 && v < 1.0005)) return toHex(out.map(v => gamma(Math.max(0, Math.min(1, v)))));
    }
  }
  function hue(hex) {
    const [r, g, b] = rgb(hex), max = Math.max(r, g, b), d = max - Math.min(r, g, b);
    if (!d) return 0;
    return ((max === r ? (g - b) / d : max === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60 + 360) % 360;
  }
  // Same limits as the point rule in app.js, without the low-saturation case.
  const group = h => h < 15 || h >= 345 ? 'red' : h < 45 ? 'orange' : h < 75 ? 'yellow' : h < 170 ? 'green' : h < 250 ? 'blue' : h < 310 ? 'purple' : 'pink';
  const family = h => h < 15 || h >= 345 ? 'red' : h < 35 ? 'orange' : h < 47 ? 'amber' : h < 75 ? 'yellow' : h < 105 ? 'lime' : h < 160 ? 'green' : h < 181 ? 'teal' : h < 212 ? 'sky' : h < 250 ? 'blue' : h < 310 ? 'purple' : 'pink';
  const temperature = h => h < 70 || h >= 320 ? 'warm' : h < 110 || h >= 280 ? 'between' : 'cool';
  function tone(hex) {
    // Greens and blues start out darker than reds and yellows, so the limits differ.
    const c = rgb(hex), h = hue(hex), warm = h < 75 || h >= 310;
    return Math.min(...c) > (h < 20 || h >= 340 ? 95 : 127) ? 'light' : Math.max(...c) < (warm ? 195 : 158) ? 'deep' : 'clear';
  }
  const nameKey = hex => {
    const h = hue(hex), t = tone(hex);
    // A dark greenish yellow is olive to the eye, and a dark lime is forest green.
    return 'reading.name.' + (t !== 'deep' ? family(h) : h >= 58 && h < 85 ? 'lime' : h >= 85 && h < 105 ? 'green' : family(h)) + '.' + t;
  };
  const luminance = hex => { const [r, g, b] = rgb(hex).map(linear); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  function contrast(a, b) { const x = luminance(a), y = luminance(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }

  // Background and text for body copy. Uses two picked colors as they are, or moves the lightness of one until it reads.
  function readablePair(colors) {
    const sorted = colors.slice().sort((a, b) => luminance(b) - luminance(a));
    const light = sorted[0], dark = sorted[sorted.length - 1];
    if (contrast(light, dark) >= 4.5) return { key: 'own', background: light, text: dark, ratio: contrast(light, dark) };
    const move = (background, source, step, target) => {
      const c = oklch(source);
      for (let L = c.L, end = false; !end; L += step) {
        end = L <= 0 || L >= 1;
        const text = fromOklch(Math.max(0, Math.min(1, L)), c.C, c.H);
        if (contrast(background, text) >= target) return { key: 'adjusted', background, text, ratio: contrast(background, text) };
      }
      return null;
    };
    // 7:1 first, because 4.5:1 between two strong colors is still tiring to read.
    return move(light, dark, -0.01, 7) || move(dark, light, 0.01, 7) || move(light, dark, -0.01, 4.5) || move(dark, light, 0.01, 4.5);
  }
  // Middle of the widest empty stretch of the hue circle, on the opposite side in lightness.
  function companion(list) {
    const hues = list.map(c => c.H).sort((a, b) => a - b);
    let start = 0, gap = -1;
    hues.forEach((h, i) => { const next = i === hues.length - 1 ? hues[0] + 360 : hues[i + 1]; if (next - h > gap) { gap = next - h; start = h; } });
    const isLight = list.reduce((sum, c) => sum + c.L, 0) / list.length > 0.68;
    return { key: isLight ? 'dark' : 'light', hex: fromOklch(isLight ? 0.45 : 0.86, isLight ? 0.13 : 0.09, (start + gap / 2) % 360) };
  }

  function build(colors, sides, scores) {
    const lch = colors.map(oklch), hues = colors.map(hue), tones = colors.map(tone);
    const order = (field) => [0, 1, 2].sort((a, b) => lch[b][field] - lch[a][field] || a - b);
    const byLight = order('L'), byVivid = order('C');
    const evenVivid = lch[byVivid[0]].C - lch[byVivid[1]].C < 0.012;
    const distance = (a, b) => Math.hypot(lch[a].L - lch[b].L, lch[a].A - lch[b].A, lch[a].B - lch[b].B);
    const toMorning = distance(2, 0), toHaven = distance(2, 1);
    const position = Math.min(toMorning, toHaven) > 0.25 ? 'far' : toMorning < toHaven * 0.75 ? 'm' : toHaven < toMorning * 0.75 ? 'h' : 'middle';
    const calm = CALM_SIDE.map((side, i) => sides[i] === side);
    const meanChroma = lch.reduce((sum, c) => sum + c.C, 0) / 3;
    const strength = meanChroma > 0.135 ? 'strong' : meanChroma < 0.119 ? 'soft' : 'mid';
    const values = Object.values(scores).sort((a, b) => b - a), top = values[0];
    const leaders = Object.keys(scores).filter(k => scores[k] === top);
    const count = top === 1 ? 'all' : leaders.length === 3 ? 'tie3' : leaders.length === 2 ? 'tie2' : top === 2 ? 'lead2' : values[1] === 2 ? 'lead3_2' : 'lead3';
    const base = byVivid[2];
    return {
      leaders, count,
      match: strength + (calm.filter(Boolean).length > 1 ? '_calm' : '_bold'),
      picks: colors.map((hex, i) => ({ role: ROLES[i], hex, group: group(hues[i]), tone: tones[i], temperature: temperature(hues[i]), brightness: Math.round(lch[i].L * 100), vividness: Math.min(100, Math.round(lch[i].C / 0.32 * 100)) })),
      light: lch[byLight[0]].L - lch[byLight[2]].L < 0.1 ? 'close' : ROLES[byLight[0]] + ROLES[byLight[2]],
      vivid: evenVivid ? 'close' : ROLES[byVivid[0]],
      position,
      palette: calm.map(c => c ? 'c' : 'b').join(''),
      last: sides[3],
      outfit: { key: evenVivid ? 'even' : temperature(hues[byVivid[0]]) === 'warm' ? 'warm' : 'cool', colors: byVivid.slice(0, evenVivid ? 2 : 1).map(i => colors[i]) },
      room: { key: tones[base], colors: [colors[base]] },
      slides: readablePair(colors),
      companion: companion(lch)
    };
  }
  root.ColorReading = { build, nameKey, contrast, oklch };
})(typeof window === 'undefined' ? module.exports : window);
