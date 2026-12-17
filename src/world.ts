export type ViewMode = "intro" | "play" | "reveal" | "final";

export type Landmark = {
  depth: number;
  name: string;
  major?: boolean;
};

const BASE_LANDMARKS: Landmark[] = [
  { depth: 8, name: "Вівтар Міду · Radiant vs Dire" },
  { depth: 22, name: "Склепи Світла й Пітьми" },
  { depth: 38, name: "Лігво Рошана · Егіда Безсмертя", major: true },
  { depth: 58, name: "Рудники Безумного Місяця (Mad Moon)" },
  { depth: 82, name: "Святилище Аганіма", major: true },
  { depth: 112, name: "Чертоги Кривавого Каменю (Bloodstone)" },
  { depth: 146, name: "Обсидіанова Брама Древніх", major: true },
  { depth: 185, name: "Вузький Лабіринт (Foulfell)", major: true },
  { depth: 230, name: "Розлом Немезиди", major: true },
  { depth: 280, name: "Кузня Елдер Титана", major: true },
];

function roman(num: number) {
  const table: [number, string][] = [
    [100, "C"],
    [90, "XC"],
    [50, "L"],
    [40, "XL"],
    [10, "X"],
    [9, "IX"],
    [5, "V"],
    [4, "IV"],
    [1, "I"],
  ];
  let n = Math.min(399, Math.max(1, num));
  let out = "";
  for (const [v, sym] of table) {
    while (n >= v) {
      out += sym;
      n -= v;
    }
  }
  return out;
}

export function layerNameAt(depth: number) {
  if (depth < 10) return "Вівтар Древніх";
  if (depth < 30) return "Склепи Міду";
  if (depth < 56) return "Лігво Рошана";
  if (depth < 80) return "Руда Mad Moon";
  if (depth < 110) return "Лабіринт Аганіма";
  if (depth < 165) return "Зала Bloodstone";
  if (depth < 225) return "Вузький Лабіринт";
  const sector = Math.floor((depth - 175) / 60);
  return `Безодня Древніх · ${roman(Math.max(1, sector))}`;
}

function hash(x: number, y: number, seed: number) {
  let r =
    Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(seed | 0, 2147483587);
  r = Math.imul(r ^ (r >>> 13), 1274126177);
  r ^= r >>> 16;
  return (r >>> 0) / 4294967296;
}

const TIER_MARKERS = [
  { at: 8, label: "Rare · 8 м", color: "#5eead4" },
  { at: 12, label: "Mythical · 12 м", color: "#c084fc" },
  { at: 16, label: "Legendary · 16 м", color: "#38bdf8" },
  { at: 20, label: "Immortal · 20 м", color: "#fbbf24" },
  { at: 28, label: "Arcana · 30 м", color: "#f472b6" },
];

// Constant camera anchor across ALL phases:
// Axe's boots stay at 63.5% screen height (putting his chest/battleaxe at exact 50% screen center!),
// and the camera NEVER scrolls down unless depth actually increases from a correct answer!
const HERO_FOOT_ANCHOR = 0.635;

type CrystalShard = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vrot: number;
  r: number;
  pts: [number, number][];
  color: string;
  glow: string;
  life: number;
};

type EmberSpark = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
};

type ShockWave = {
  depth: number;
  color: string;
  radius: number;
  age: number;
  life: number;
};

type DigState = {
  from: number;
  to: number;
  start: number;
  totalDuration: number;
  times: number[];
  i: number;
  level: number;
  color: string;
  done: () => void;
};

export type WorldOptions = {
  mediaBase: string;
  onStepMeter?: (currentDepth: number, stepIndex: number, progress01: number) => void;
  onTierPass?: (level: number) => void;
  onFrame?: (depth: number, heroFootScreenRatioY: number) => void;
};

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export function createDotaWorld(canvas: HTMLCanvasElement, opts: WorldOptions) {
  const ctx = canvas.getContext("2d")!;
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

  let vw = 0;
  let vh = 0;
  let dpr = 1;
  let pxPerMeter = 32;

  let depth = 0;
  let view: ViewMode = "intro";
  let showLabels = false;
  let floorInset = 152;
  let camY: number | null = null;
  let scrollY = 0;
  let crackStage: number | null = null;
  let digState: DigState | null = null;
  let tierGuide: {
    from: number;
    alpha: number;
    fading: boolean;
    passed: Map<number, number>;
  } | null = null;
  let shake = 0;
  let flash: { color: string; alpha: number } | null = null;
  let popCounter: { n: number; pop: number; color: string; fade: number | null } | null = null;

  const shards: CrystalShard[] = [];
  const sparks: EmberSpark[] = [];
  const waves: ShockWave[] = [];
  const motes = Array.from({ length: 44 }, (_, i) => ({
    x: hash(i, 0, 81),
    y: hash(i, 1, 81),
    vx: (hash(i, 3, 81) - 0.5) * 0.014,
    vy: 0.012 + hash(i, 2, 81) * 0.025,
    r: 1.1 + hash(i, 4, 81) * 2,
    radiant: i % 2 === 0,
  }));

  let surfaceImg: HTMLImageElement | null = null;
  let abyssImg: HTMLImageElement | null = null;
  let dotaSymbolImg: HTMLImageElement | null = null;
  let aegisImg: HTMLImageElement | null = null;
  let scepterImg: HTMLImageElement | null = null;
  let bloodstoneImg: HTMLImageElement | null = null;
  let rapierImg: HTMLImageElement | null = null;
  let obsWardImg: HTMLImageElement | null = null;
  let sentryWardImg: HTMLImageElement | null = null;

  void Promise.all([
    loadImage(`${opts.mediaBase}media/dota-surface.webp`),
    loadImage(`${opts.mediaBase}media/dota-abyss.webp`),
    loadImage(`${opts.mediaBase}media/dota-symbol.png`),
    loadImage(`${opts.mediaBase}icons/items/aegis.webp`),
    loadImage(`${opts.mediaBase}icons/items/ultimate_scepter.webp`),
    loadImage(`${opts.mediaBase}icons/items/bloodstone.webp`),
    loadImage(`${opts.mediaBase}icons/items/rapier.webp`),
    loadImage(`${opts.mediaBase}icons/items/ward_observer.webp`),
    loadImage(`${opts.mediaBase}icons/items/ward_sentry.webp`),
  ]).then(([surf, abyss, sym, aeg, scep, blood, rap, obs, sen]) => {
    surfaceImg = surf;
    abyssImg = abyss;
    dotaSymbolImg = sym;
    aegisImg = aeg;
    scepterImg = scep;
    bloodstoneImg = blood;
    rapierImg = rap;
    obsWardImg = obs;
    sentryWardImg = sen;
  });

  const surfaceWorldPx = 620;
  const worldPxForDepth = (dMeters: number) => surfaceWorldPx + dMeters * pxPerMeter;

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    vw = canvas.clientWidth || window.innerWidth;
    vh = canvas.clientHeight || window.innerHeight;
    canvas.width = Math.round(vw * dpr);
    canvas.height = Math.round(vh * dpr);
    pxPerMeter = vw < 480 ? 24 : vw < 768 ? 28 : 34;
  }

  function targetCameraY() {
    void view;
    return worldPxForDepth(depth) - HERO_FOOT_ANCHOR * vh;
  }

  // Shatter carved temple stone + Radiant cyan & Dire crimson crystals!
  function spawnAncientShatter(atDepth: number, count = 11, force = 1) {
    const wy = worldPxForDepth(atDepth);
    const cx = vw / 2;
    for (let i = 0; i < count; i++) {
      const isRadiantCrystal = i % 4 === 0;
      const isDireCrystal = i % 4 === 1;
      const sides = isRadiantCrystal || isDireCrystal ? 4 : 6;
      const pts: [number, number][] = [];
      for (let k = 0; k < sides; k++) {
        const ang = (k / sides) * Math.PI * 2;
        const stretch = (isRadiantCrystal || isDireCrystal) && k % 2 === 0 ? 1.45 : 0.72;
        pts.push([Math.cos(ang) * stretch, Math.sin(ang) * stretch]);
      }
      const sideDir = isRadiantCrystal ? -1 : isDireCrystal ? 1 : (Math.random() - 0.5) * 2;
      const spread = sideDir * (12 + Math.random() * 68);
      const color = isRadiantCrystal
        ? "#42f5e6"
        : isDireCrystal
          ? "#ff543d"
          : i % 2 === 0
            ? "#3d3c47"
            : "#27252e";
      const glow = isRadiantCrystal
        ? "rgba(66, 245, 230, 0.55)"
        : isDireCrystal
          ? "rgba(255, 84, 61, 0.55)"
          : "rgba(0,0,0,0)";

      shards.push({
        x: cx + spread,
        y: wy + (Math.random() - 0.5) * 12,
        vx: (spread / 45 + (Math.random() - 0.5) * 2.2) * 3.1 * force,
        vy: -(2.5 + Math.random() * 5.8) * force,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 0.28,
        r: 4.5 + Math.random() * 6,
        pts,
        color,
        glow,
        life: 32 + Math.random() * 18,
      });
    }
    for (let i = 0; i < Math.round(count * 1.2); i++) {
      const rad = i % 3 === 0;
      sparks.push({
        x: cx + (Math.random() - 0.5) * 110,
        y: wy,
        vx: (Math.random() - 0.5) * 6.8 * force,
        vy: -(1.9 + Math.random() * 6.4) * force,
        size: 1.8 + Math.random() * 2.5,
        color: rad ? "#5efce8" : i % 2 === 0 ? "#ff6b4a" : "#ffcb6b",
        life: 18 + Math.random() * 16,
      });
    }
  }

  function finishImpact(atDepth: number, level: number, color: string) {
    spawnAncientShatter(atDepth, 16 + Math.max(0, level) * 4, 1.35 + Math.max(0, level) * 0.14);
    waves.push({
      depth: atDepth,
      color,
      radius: 105 + Math.max(0, level) * 28,
      age: 0,
      life: 0.54 + Math.max(0, level) * 0.06,
    });
    if (level >= 3 && !reducedMotion) {
      flash = { color, alpha: level >= 5 ? 0.3 : 0.18 };
    }
    shake = Math.max(shake, 5 + Math.max(0, level) * 2.2);
  }

  function drawDotaWorldArt(now: number) {
    const surfScreenY = worldPxForDepth(0) - scrollY;

    // 1. Draw endlessly tiling Dota 2 Radiant-vs-Dire Underground Sanctums (`dota-abyss.webp`)
    const abyssStartWorldY = surfaceWorldPx + 240;
    if (abyssImg) {
      const tileW = Math.max(vw, 960);
      const tileH = tileW * (abyssImg.height / abyssImg.width);
      const dx = (vw - tileW) / 2;
      const firstIdx = Math.max(0, Math.floor((scrollY - abyssStartWorldY) / tileH) - 1);
      const lastIdx = Math.ceil((scrollY + vh - abyssStartWorldY) / tileH) + 1;

      for (let idx = firstIdx; idx <= lastIdx; idx++) {
        const ty = abyssStartWorldY + idx * tileH - scrollY;
        if (ty > vh + 80 || ty + tileH < -80) continue;
        ctx.save();
        if (idx % 2 === 1) {
          // Mirror vertically on odd tiles so crystal arches join seamlessly forever!
          ctx.translate(0, ty + tileH);
          ctx.scale(1, -1);
          ctx.drawImage(abyssImg, dx, 0, tileW, tileH + 2);
        } else {
          ctx.drawImage(abyssImg, dx, ty, tileW, tileH + 2);
        }
        ctx.restore();
      }
    } else {
      // Fallback Radiant-left / Dire-right sanctum gradient while image loads
      const g = ctx.createLinearGradient(0, 0, vw, 0);
      g.addColorStop(0, "#0b1c26");
      g.addColorStop(0.5, "#0b090e");
      g.addColorStop(1, "#260d10");
      ctx.fillStyle = g;
      ctx.fillRect(0, Math.max(0, surfScreenY), vw, vh);
    }

    // 2. Draw Dota 2 Surface Panorama (`dota-surface.webp`) aligned so its mid-lane stone altar sits at depth = 0!
    if (surfaceImg && surfScreenY > -1100) {
      const aspect = surfaceImg.width / surfaceImg.height;
      // Guarantee the sky above the 48.5% altar line ALWAYS reaches above y = 0 (eliminates any top black bar!)
      const neededSkyPx = Math.max(0, Math.min(vh * 1.15, surfScreenY + 28));
      const minHForSky = neededSkyPx / 0.485;
      const baseW = Math.max(vw, 1180);
      const drawH = Math.max(baseW / aspect, minHForSky);
      const drawW = drawH * aspect;
      const dx = (vw - drawW) / 2;
      // In dota-surface.webp, the flat carved mid-lane rune platform is at 48.5% of image height
      const dy = surfScreenY - drawH * 0.485;
      const bottomEdge = dy + drawH;

      ctx.save();
      // Atmospheric twilight sky fill behind in case of extreme portrait ratios
      if (dy > 0) {
        const topSky = ctx.createLinearGradient(0, 0, 0, dy + 40);
        topSky.addColorStop(0, "#151a2c");
        topSky.addColorStop(1, "#22243a");
        ctx.fillStyle = topSky;
        ctx.fillRect(0, 0, vw, dy + 40);
      }
      ctx.drawImage(surfaceImg, dx, dy, drawW, drawH);

      // Smooth atmospheric blend from bottom of surface temple into the endless abyss sanctum
      const seamH = 140;
      const seamGrad = ctx.createLinearGradient(0, bottomEdge - seamH, 0, bottomEdge + 20);
      seamGrad.addColorStop(0, "rgba(9, 8, 13, 0)");
      seamGrad.addColorStop(0.75, "rgba(9, 8, 13, 0.85)");
      seamGrad.addColorStop(1, "rgba(9, 8, 13, 0)");
      ctx.fillStyle = seamGrad;
      ctx.fillRect(0, bottomEdge - seamH, vw, seamH + 24);
      ctx.restore();
    }

    // 3. Carve & render Dota 2 Ancient Seal Bridges down the central chasm!
    const cx = vw / 2;
    const chasmHalfW = vw < 420 ? Math.round(vw * 0.21) : vw < 640 ? 80 : 106;
    const floorScreenY = worldPxForDepth(depth) - scrollY;

    // Darken the already-broken chasm behind Axe so the carved shaft reads crisp and deep
    if (depth > 0.2) {
      const topShaftY = worldPxForDepth(0) - scrollY + 6;
      if (floorScreenY > topShaftY) {
        const shaftGrad = ctx.createLinearGradient(cx - chasmHalfW, 0, cx + chasmHalfW, 0);
        shaftGrad.addColorStop(0, "rgba(7, 7, 11, 0)");
        shaftGrad.addColorStop(0.18, "rgba(7, 7, 12, 0.78)");
        shaftGrad.addColorStop(0.5, "rgba(5, 5, 9, 0.88)");
        shaftGrad.addColorStop(0.82, "rgba(7, 7, 12, 0.78)");
        shaftGrad.addColorStop(1, "rgba(7, 7, 11, 0)");
        ctx.fillStyle = shaftGrad;
        ctx.fillRect(cx - chasmHalfW, topShaftY, chasmHalfW * 2, floorScreenY - topShaftY);
      }

      // Broken bridge stubs & planted Dota 2 Observer / Sentry Wards along the conquered shaft!
      const minVisD = Math.max(3, Math.floor((scrollY - surfaceWorldPx) / pxPerMeter / 3) * 3);
      const maxVisD = Math.min(depth - 1.2, (scrollY + vh - surfaceWorldPx) / pxPerMeter);
      for (let dm = minVisD; dm <= maxVisD; dm += 3) {
        const sy = worldPxForDepth(dm) - scrollY;
        if (sy < -40 || sy > vh + 40) continue;
        // Shattered Radiant stone ledge on left & Dire basalt ledge on right
        ctx.fillStyle = "#1d2633";
        ctx.beginPath();
        ctx.moveTo(cx - chasmHalfW - 8, sy - 6);
        ctx.lineTo(cx - chasmHalfW + 22, sy - 3);
        ctx.lineTo(cx - chasmHalfW + 14, sy + 7);
        ctx.lineTo(cx - chasmHalfW - 8, sy + 9);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = "#2b191c";
        ctx.beginPath();
        ctx.moveTo(cx + chasmHalfW + 8, sy - 6);
        ctx.lineTo(cx + chasmHalfW - 22, sy - 3);
        ctx.lineTo(cx + chasmHalfW - 14, sy + 7);
        ctx.lineTo(cx + chasmHalfW + 8, sy + 9);
        ctx.closePath();
        ctx.fill();
      }

      for (let wm = 12; wm <= depth - 2; wm += 18) {
        const wy = worldPxForDepth(wm) - scrollY;
        if (wy < -60 || wy > vh + 60) continue;
        const leftSide = Math.round(wm / 18) % 2 === 1;
        const wx = leftSide ? cx - chasmHalfW + 16 : cx + chasmHalfW - 16;
        const isSentry = leftSide;
        const wardImg = isSentry ? sentryWardImg : obsWardImg;
        const glowRgb = isSentry ? "64, 214, 255" : "255, 190, 72";
        const pulse = 0.86 + 0.14 * Math.sin(now / 340 + wm);

        const wg = ctx.createRadialGradient(wx, wy, 2, wx, wy, 58 * pulse);
        wg.addColorStop(0, `rgba(${glowRgb}, 0.36)`);
        wg.addColorStop(1, `rgba(${glowRgb}, 0)`);
        ctx.fillStyle = wg;
        ctx.fillRect(wx - 60, wy - 60, 120, 120);
        if (wardImg) ctx.drawImage(wardImg, wx - 16, wy - 14, 32, 24);
      }
    }

    // 4. Intact Dota 2 Ancient Seal Bridges BELOW Axe waiting to be cleaved!
    //    (Left half infused with Radiant Cyan Ore, Right half with Dire Crimson Ore, Dota 2 seal in center)
    const maxBottomMeters = (scrollY + vh - surfaceWorldPx) / pxPerMeter + 4;
    const firstIntact = Math.ceil(depth / 3) * 3;

    const drawSealBridge = (bridgeY: number, isActiveTop: boolean, seedIdx: number) => {
      const bw = chasmHalfW + 10;
      const bh = isActiveTop ? 20 : 15;

      ctx.save();
      // Bridge drop shadow into abyss
      ctx.fillStyle = "rgba(0, 0, 0, 0.72)";
      ctx.fillRect(cx - bw + 6, bridgeY + bh - 2, (bw - 6) * 2, 12);

      // Carved ancient stone slab body (Radiant marble-slate left -> Obsidian Direstone right)
      const slabGrad = ctx.createLinearGradient(cx - bw, bridgeY, cx + bw, bridgeY);
      slabGrad.addColorStop(0, "#243442");
      slabGrad.addColorStop(0.45, "#2a2933");
      slabGrad.addColorStop(0.55, "#2f2429");
      slabGrad.addColorStop(1, "#3b1d20");

      ctx.beginPath();
      ctx.moveTo(cx - bw, bridgeY + 3);
      ctx.lineTo(cx - bw + 14, bridgeY);
      ctx.lineTo(cx + bw - 14, bridgeY);
      ctx.lineTo(cx + bw, bridgeY + 3);
      ctx.lineTo(cx + bw - 8, bridgeY + bh);
      ctx.lineTo(cx - bw + 8, bridgeY + bh);
      ctx.closePath();
      ctx.fillStyle = slabGrad;
      ctx.fill();
      ctx.strokeStyle = isActiveTop ? "rgba(255, 228, 210, 0.28)" : "rgba(255, 255, 255, 0.12)";
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // Glowing Radiant & Dire energy conduits running into the center Dota seal
      const pulse = 0.75 + 0.25 * Math.sin(now / 420 + seedIdx);
      ctx.strokeStyle = `rgba(56, 228, 218, ${0.65 * pulse})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx - bw + 20, bridgeY + bh * 0.48);
      ctx.lineTo(cx - 14, bridgeY + bh * 0.48);
      ctx.stroke();

      ctx.strokeStyle = `rgba(245, 84, 62, ${0.7 * pulse})`;
      ctx.beginPath();
      ctx.moveTo(cx + 14, bridgeY + bh * 0.48);
      ctx.lineTo(cx + bw - 20, bridgeY + bh * 0.48);
      ctx.stroke();

      // Center Dota 2 diamond keystone
      ctx.fillStyle = seedIdx % 2 === 0 ? "#e5533d" : "#38d2c6";
      ctx.beginPath();
      ctx.moveTo(cx, bridgeY + 3);
      ctx.lineTo(cx + 8, bridgeY + bh * 0.5);
      ctx.lineTo(cx, bridgeY + bh - 3);
      ctx.lineTo(cx - 8, bridgeY + bh * 0.5);
      ctx.closePath();
      ctx.fill();

      // Sprouting Radiant crystal cluster (left) & Direstone crystal cluster (right) on active platform
      if (isActiveTop) {
        if (dotaSymbolImg) {
          ctx.globalAlpha = 0.42;
          ctx.drawImage(dotaSymbolImg, cx - 10, bridgeY + 1, 20, 18);
          ctx.globalAlpha = 1;
        }
        // Contact shadow directly beneath 3D Axe's boots
        const footShadow = ctx.createRadialGradient(cx, bridgeY + 1, 4, cx, bridgeY + 1, 58);
        footShadow.addColorStop(0, "rgba(0, 0, 0, 0.82)");
        footShadow.addColorStop(1, "rgba(0, 0, 0, 0)");
        ctx.fillStyle = footShadow;
        ctx.beginPath();
        ctx.ellipse(cx, bridgeY + 1, 58, 10, 0, 0, Math.PI * 2);
        ctx.fill();

        // Glowing arcane cracks when typing an answer
        if (crackStage !== null && crackStage >= 0) {
          const span = 18 + crackStage * 12;
          ctx.strokeStyle = "#ff6a47";
          ctx.shadowColor = "#ff4520";
          ctx.shadowBlur = 12;
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.moveTo(cx, bridgeY + 2);
          ctx.lineTo(cx - span * 0.65, bridgeY + bh - 2);
          ctx.moveTo(cx, bridgeY + 2);
          ctx.lineTo(cx + span * 0.7, bridgeY + bh - 1);
          if (crackStage >= 2) {
            ctx.moveTo(cx - span * 0.3, bridgeY + 7);
            ctx.lineTo(cx - span, bridgeY + 4);
            ctx.moveTo(cx + span * 0.3, bridgeY + 7);
            ctx.lineTo(cx + span, bridgeY + 4);
          }
          ctx.stroke();
          ctx.shadowBlur = 0;
        }
      }
      ctx.restore();
    };

    // Draw the active platform directly beneath Axe's feet (skip at depth 0 where the painted Mid Altar already sits, except shadow/cracks)
    if (depth > 0.35) {
      drawSealBridge(floorScreenY, true, Math.round(depth));
    } else {
      // At 0m on the painted Mid-Lane Altar, render contact shadow & typing cracks right on the rune circle!
      const shadow = ctx.createRadialGradient(cx, floorScreenY + 2, 4, cx, floorScreenY + 2, 62);
      shadow.addColorStop(0, "rgba(0, 0, 0, 0.72)");
      shadow.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = shadow;
      ctx.beginPath();
      ctx.ellipse(cx, floorScreenY + 2, 62, 11, 0, 0, Math.PI * 2);
      ctx.fill();

      if (crackStage !== null && crackStage >= 0) {
        const span = 20 + crackStage * 13;
        ctx.save();
        ctx.strokeStyle = "#ff6a47";
        ctx.shadowColor = "#ff4520";
        ctx.shadowBlur = 12;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(cx - span, floorScreenY + 4);
        ctx.lineTo(cx, floorScreenY + 1);
        ctx.lineTo(cx + span, floorScreenY + 5);
        ctx.stroke();
        ctx.restore();
      }
    }

    // Upcoming Ancient Seal Bridges deeper in the chasm
    for (let dm = Math.max(3, firstIntact); dm <= maxBottomMeters; dm += 3) {
      if (dm - depth < 1.6) continue;
      const by = worldPxForDepth(dm) - scrollY;
      if (by < -30 || by > vh + 40) continue;
      drawSealBridge(by, false, dm);
    }

    // 5. Iconic Dota 2 Relics resting in sanctuary alcoves at key depths!
    const relics = [
      { d: 38, img: aegisImg, side: -1, color: "255, 204, 92" },
      { d: 82, img: scepterImg, side: 1, color: "72, 196, 255" },
      { d: 112, img: bloodstoneImg, side: -1, color: "255, 72, 88" },
      { d: 185, img: rapierImg, side: 1, color: "255, 224, 128" },
    ];
    for (const rel of relics) {
      if (!rel.img) continue;
      const ry = worldPxForDepth(rel.d) - scrollY;
      if (ry < -80 || ry > vh + 80) continue;
      const rx = cx + rel.side * Math.min(vw * 0.3, 250);
      const bob = reducedMotion ? 0 : Math.sin(now / 460 + rel.d) * 4;
      const rg = ctx.createRadialGradient(rx, ry, 2, rx, ry, 46);
      rg.addColorStop(0, `rgba(${rel.color}, 0.46)`);
      rg.addColorStop(1, `rgba(${rel.color}, 0)`);
      ctx.fillStyle = rg;
      ctx.fillRect(rx - 48, ry - 48, 96, 96);
      ctx.drawImage(rel.img, rx - 22, ry - 16 + bob, 44, 33);
    }
  }

  function drawPillLabel(x: number, y: number, coord: string, title: string, major = false) {
    ctx.font = "600 12px 'Fira Sans', Inter, sans-serif";
    const wCoord = ctx.measureText(coord).width;
    const wTitle = ctx.measureText(title).width;
    const padX = 12;
    const gap = 8;
    const totalW = Math.round(wCoord + gap + wTitle + padX * 2);
    const h = 28;
    const r = 3;

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, y, totalW, h, r);
    ctx.fillStyle = "rgba(14, 17, 22, 0.88)";
    ctx.fill();
    ctx.strokeStyle = major ? "rgba(214, 114, 70, 0.75)" : "rgba(118, 134, 152, 0.35)";
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.fillStyle = major ? "#f0a868" : "#8fa0b3";
    ctx.fillText(coord, x + padX, y + h / 2 + 0.5);
    ctx.fillStyle = "#e7edf4";
    ctx.fillText(title, x + padX + wCoord + gap, y + h / 2 + 0.5);
    ctx.restore();
  }

  function drawLandmarksAndRuler(heroFloorScreenY: number) {
    const narrow = vw < 760;
    const veryShort = vh < 500;
    const minDepthVis = Math.max(0, (scrollY - surfaceWorldPx) / pxPerMeter - 4);
    const maxDepthVis = (scrollY + vh - surfaceWorldPx) / pxPerMeter + 8;

    const marks: Landmark[] = [...BASE_LANDMARKS];
    if (maxDepthVis > 290) {
      for (let d = 330; d <= maxDepthVis + 50; d += 50) {
        marks.push({
          depth: d,
          name: `Безодня Древніх · ${roman(Math.max(1, Math.floor((d - 175) / 60)))}`,
          major: d % 100 === 30,
        });
      }
    }

    marks.forEach((lm, idx) => {
      if (lm.depth < minDepthVis || lm.depth > maxDepthVis) return;
      if (veryShort || (narrow && !lm.major)) return;
      const sy = Math.round(worldPxForDepth(lm.depth) - scrollY - 14);
      if (sy < 110 || sy > vh - floorInset - 36) return;
      const coord = `-${lm.depth} м`;
      ctx.font = "600 12px 'Fira Sans', Inter, sans-serif";
      const estW = ctx.measureText(`${coord}  ${lm.name}`).width + 28;
      const leftSide = idx % 2 === 0;
      const tx = narrow
        ? 16
        : leftSide
          ? Math.round(Math.max(24, vw * 0.04))
          : Math.round(vw - Math.max(64, vw * 0.065) - estW);
      drawPillLabel(tx, sy, coord, lm.name, lm.major);
    });

    // Clean modern OpenAI-inspired precision depth scale on the right
    const rx = Math.round(vw - Math.max(18, vw * 0.022));
    const rTop = Math.max(82, Math.round(worldPxForDepth(0) - scrollY));
    const rBot = Math.round(vh - floorInset + 8);
    if (rTop < rBot) {
      ctx.fillStyle = "rgba(255, 255, 255, 0.14)";
      ctx.fillRect(rx, rTop, 1.5, rBot - rTop);

      ctx.font = "600 11px 'Fira Sans', Inter, sans-serif";
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";
      const firstTick = Math.max(0, Math.floor(minDepthVis / 10) * 10);
      for (let d = firstTick; d <= maxDepthVis; d += 10) {
        const ty = Math.round(worldPxForDepth(d) - scrollY);
        if (ty < rTop - 2 || ty > rBot) continue;
        const major = d % 20 === 0;
        ctx.fillStyle = major ? "rgba(255, 255, 255, 0.36)" : "rgba(255, 255, 255, 0.16)";
        ctx.fillRect(rx - (major ? 7 : 3.5), ty, major ? 7 : 3.5, 1);
        if (major) {
          ctx.fillStyle = "rgba(245, 242, 239, 0.62)";
          ctx.fillText(d === 0 ? "0м" : `-${d}м`, rx - 11, ty);
        }
      }

      const py = Math.max(rTop, Math.min(rBot, Math.round(heroFloorScreenY - 32)));
      ctx.fillStyle = "#e5533d";
      ctx.beginPath();
      ctx.arc(rx + 0.75, py, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }

  function render(now: number, dt: number) {
    const target = targetCameraY();
    camY =
      camY === null ? target : camY + (target - camY) * Math.min(1, dt * (digState ? 7.8 : 5.2));
    scrollY = camY;

    shake = reducedMotion ? 0 : shake * Math.exp(-dt * 11);
    const sx = shake > 0.25 ? (Math.random() - 0.5) * shake : 0;
    const sy = shake > 0.25 ? (Math.random() - 0.5) * shake : 0;

    ctx.setTransform(dpr, 0, 0, dpr, sx * dpr, sy * dpr);
    ctx.imageSmoothingEnabled = true;

    ctx.fillStyle = "#09080d";
    ctx.fillRect(-24, -24, vw + 48, vh + 48);

    drawDotaWorldArt(now);

    // Tier guide lines ahead of Axe during a dig
    if (tierGuide) {
      tierGuide.alpha = Math.min(
        1,
        Math.max(0, tierGuide.alpha + (tierGuide.fading ? -dt * 2.2 : dt * 3.2)),
      );
      const halfSpan = Math.round(Math.min(210, vw * 0.36));
      ctx.font = "700 11.5px 'Fira Sans', Inter, sans-serif";
      ctx.textAlign = "right";
      ctx.textBaseline = "bottom";
      for (const tm of TIER_MARKERS) {
        const gy = Math.round(worldPxForDepth(tierGuide.from + tm.at) - scrollY);
        if (gy < 64 || gy > vh - 24) continue;
        const hitAt = tierGuide.passed.get(tm.at);
        const pulse = hitAt != null ? Math.max(0, 1 - (now - hitAt) / 450) : 0;
        ctx.globalAlpha = tierGuide.alpha * (hitAt != null ? 1 : 0.78);
        ctx.strokeStyle = tm.color;
        ctx.lineWidth = hitAt != null ? 2 + pulse * 2 : 1;
        ctx.setLineDash(hitAt != null ? [] : [5, 5]);
        ctx.beginPath();
        ctx.moveTo(vw / 2 - halfSpan, gy);
        ctx.lineTo(vw / 2 + halfSpan, gy);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = tm.color;
        ctx.fillText(tm.label, vw / 2 + halfSpan, gy - 5 - pulse * 4);
      }
      ctx.globalAlpha = 1;
      if (tierGuide.fading && tierGuide.alpha <= 0) tierGuide = null;
    }

    // Radiant & Dire crystal shards + carved temple stone fragments
    for (let i = shards.length - 1; i >= 0; i--) {
      const s = shards[i];
      s.x += s.vx * dt * 60;
      s.y += s.vy * dt * 60;
      s.vy += 0.33 * dt * 60;
      s.rot += s.vrot * dt * 60;
      s.life -= dt * 60;
      if (s.life <= 0) {
        shards.splice(i, 1);
        continue;
      }
      ctx.save();
      ctx.translate(s.x, s.y - scrollY);
      ctx.rotate(s.rot);
      ctx.globalAlpha = Math.min(1, s.life / 12);
      if (s.glow !== "rgba(0,0,0,0)") {
        ctx.shadowColor = s.glow;
        ctx.shadowBlur = 8;
      }
      ctx.beginPath();
      s.pts.forEach(([px, py], idx) => {
        if (idx === 0) ctx.moveTo(px * s.r, py * s.r);
        else ctx.lineTo(px * s.r, py * s.r);
      });
      ctx.closePath();
      ctx.fillStyle = s.color;
      ctx.fill();
      ctx.restore();
    }

    // Arcane & forge sparks
    for (let i = sparks.length - 1; i >= 0; i--) {
      const sp = sparks[i];
      sp.x += sp.vx * dt * 60;
      sp.y += sp.vy * dt * 60;
      sp.vy += 0.2 * dt * 60;
      sp.life -= dt * 60;
      if (sp.life <= 0) {
        sparks.splice(i, 1);
        continue;
      }
      ctx.save();
      ctx.globalAlpha = Math.min(1, sp.life / 10);
      ctx.fillStyle = sp.color;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y - scrollY, sp.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Impact shockwaves
    for (let i = waves.length - 1; i >= 0; i--) {
      const w = waves[i];
      w.age += dt;
      if (w.age >= w.life) {
        waves.splice(i, 1);
        continue;
      }
      const p = w.age / w.life;
      const rx = w.radius * (1 - (1 - p) ** 3);
      const wy = worldPxForDepth(w.depth) - scrollY;
      ctx.save();
      ctx.globalAlpha = (1 - p) * 0.85;
      ctx.strokeStyle = w.color;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(vw / 2, wy, rx, rx * 0.25, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Drifting Radiant (left) & Dire (right) motes
    if (!reducedMotion) {
      for (const m of motes) {
        m.y = (m.y - m.vy * dt + 1) % 1;
        m.x = (m.x + m.vx * dt + 1) % 1;
        const isLeft = m.x < 0.5;
        ctx.fillStyle = isLeft ? "rgba(74, 232, 220, 0.34)" : "rgba(255, 114, 76, 0.36)";
        ctx.beginPath();
        ctx.arc(m.x * vw, m.y * vh, m.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    const heroFloorScreenY = worldPxForDepth(depth) - scrollY;

    // Clean floating "+N м" badge beside Axe while cleaving downward
    if (popCounter && popCounter.n > 0) {
      popCounter.pop *= Math.exp(-dt * 14);
      if (popCounter.fade != null) popCounter.fade -= dt;
      const alpha = popCounter.fade == null ? 1 : Math.max(0, Math.min(1, popCounter.fade / 0.45));
      if (alpha <= 0) {
        popCounter = null;
      } else {
        const fontPx = Math.round(24 + (popCounter.pop > 0.3 ? 6 : 0));
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.font = `700 ${fontPx}px 'Cormorant SC', serif`;
        ctx.textAlign = "right";
        ctx.textBaseline = "middle";
        const tx = Math.round(vw / 2 - (vw < 600 ? 68 : 96));
        const ty = Math.round(heroFloorScreenY - 72);
        ctx.fillStyle = "rgba(0,0,0,0.75)";
        ctx.fillText(`+${popCounter.n} м`, tx + 1.5, ty + 1.5);
        ctx.fillStyle = popCounter.color;
        ctx.fillText(`+${popCounter.n} м`, tx, ty);
        ctx.restore();
      }
    }

    if (showLabels) {
      drawLandmarksAndRuler(heroFloorScreenY);
    }

    if (flash) {
      flash.alpha -= dt * 2.1;
      if (flash.alpha <= 0) {
        flash = null;
      } else {
        ctx.fillStyle = flash.color;
        ctx.globalAlpha = flash.alpha;
        ctx.fillRect(-24, -24, vw + 48, vh + 48);
        ctx.globalAlpha = 1;
      }
    }

    const footRatio = vh > 0 ? heroFloorScreenY / vh : 0.5;
    opts.onFrame?.(Math.round(depth), footRatio);
  }

  let raf = 0;
  let prev = performance.now();
  let alive = true;

  function loop(now: number) {
    if (!alive) return;
    raf = requestAnimationFrame(loop);
    const dt = Math.max(0, Math.min(0.05, (now - prev) / 1000));
    prev = now;

    if (digState) {
      const elapsed = Math.max(0, now - digState.start);
      const windup = 260;
      const stepSettle = 68;
      const progress01 = Math.min(1, elapsed / digState.totalDuration);

      while (digState.i < digState.times.length && elapsed >= digState.times[digState.i]) {
        digState.i++;
        const curDepth = digState.from + digState.i;
        spawnAncientShatter(curDepth, 8, 1.08);
        shake = Math.max(shake, 2.5 + Math.min(digState.i, 24) * 0.16);
        const stepColor =
          digState.i >= 28
            ? "#f472b6"
            : digState.i >= 20
              ? "#fbbf24"
              : digState.i >= 16
                ? "#38bdf8"
                : digState.i >= 12
                  ? "#c084fc"
                  : digState.i >= 8
                    ? "#5eead4"
                    : "#f5f2ef";
        popCounter = { n: digState.i, pop: 1, color: stepColor, fade: null };
        opts.onStepMeter?.(curDepth, digState.i - 1, progress01);
        const tierIdx = TIER_MARKERS.findIndex((m) => m.at === digState!.i);
        if (tierIdx >= 0 && tierGuide) {
          tierGuide.passed.set(digState.i, now);
          opts.onTierPass?.(tierIdx + 1);
        }
      }

      const lastTime = digState.times[digState.i - 1];
      if (digState.i === 0) {
        depth = Math.max(
          0,
          digState.from - 0.14 * Math.sin(Math.PI * Math.min(1, elapsed / windup)),
        );
      } else {
        const r = Math.min(1, (elapsed - lastTime) / stepSettle);
        depth = digState.from + digState.i - 1 + (1 - (1 - r) ** 3);
      }

      if (digState.i === digState.times.length && elapsed >= lastTime + stepSettle) {
        depth = digState.to;
        const { done, level, color } = digState;
        digState = null;
        finishImpact(depth, level, color);
        if (popCounter) {
          popCounter.color = color;
          popCounter.pop = 1;
          popCounter.fade = 2;
        }
        setTimeout(done, 160);
      }
    }

    render(now, dt);
  }

  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  window.addEventListener("resize", resize);
  resize();
  raf = requestAnimationFrame(loop);

  return {
    setView(next: ViewMode) {
      view = next;
    },
    setLabels(on: boolean) {
      showLabels = on;
    },
    setFloor(pxInset: number) {
      floorInset = pxInset;
    },
    setCrack(stage: number | null) {
      if (stage != null && stage !== crackStage) {
        spawnAncientShatter(depth + 0.25, 4, 0.55);
      }
      crackStage = stage;
    },
    setTierLines(fromDepth: number | null) {
      if (fromDepth == null) {
        if (tierGuide) tierGuide.fading = true;
        return;
      }
      tierGuide = { from: fromDepth, alpha: 0, fading: false, passed: new Map() };
    },
    setDepth(d: number) {
      const prevDone = digState?.done;
      depth = d;
      digState = null;
      prevDone?.();
    },
    shakeMiss() {
      spawnAncientShatter(depth + 0.2, 5, 0.65);
      shake = Math.max(shake, 4.5);
    },
    digTo(
      targetDepth: number,
      {
        level = 0,
        color = "#f5f2ef",
        onProgress,
      }: { level?: number; color?: string; onProgress?: (p: number) => void } = {},
    ) {
      return new Promise<void>((resolve) => {
        popCounter = null;
        if (targetDepth <= depth) {
          this.shakeMiss();
          setTimeout(resolve, 460);
          return;
        }
        const startDepth = Math.round(depth);
        const total = Math.round(targetDepth) - startDepth;
        const times: number[] = [];
        let t = 260;
        for (let i = 0; i < total; i++) {
          t += Math.max(48, 185 * 0.87 ** i);
          times.push(t);
        }
        const totalDuration = t + 70;
        const startStamp = performance.now();
        let progRaf = 0;
        const trackProg = () => {
          if (!digState) return;
          const p = Math.min(1, (performance.now() - startStamp) / totalDuration);
          onProgress?.(p);
          if (p < 1) progRaf = requestAnimationFrame(trackProg);
        };
        digState = {
          from: startDepth,
          to: Math.round(targetDepth),
          start: startStamp,
          totalDuration,
          times,
          i: 0,
          level,
          color,
          done: () => {
            cancelAnimationFrame(progRaf);
            onProgress?.(1);
            resolve();
          },
        };
        progRaf = requestAnimationFrame(trackProg);
      });
    },
    get depth() {
      return depth;
    },
    destroy() {
      alive = false;
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener("resize", resize);
    },
  };
}
