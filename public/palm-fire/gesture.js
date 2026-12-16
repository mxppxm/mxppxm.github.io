export function fresh() {
  return {
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    px: 0,
    py: 0,
    span: 0,
    size: 0,
    power: 0,
    near: 0,
    lit: -10,
    out: -10,
    seen: -10,
    last: -10,
    open: 0,
    closed: 0,
    pinch: 0,
    on: false,
    side: 0,
    vote: 0,
    samples: 0,
    facing: false,
  };
}
const clamp = (x) => Math.max(0, Math.min(1, x));
export function update(f, hand, w, h, t, label) {
  const dt = Math.min(0.1, Math.max(0.01, t - f.last)),
    ease = (k) => 1 - Math.exp(-k * dt);
  f.last = t;
  let event;
  if (hand) {
    const p = hand.map(({ x, y }) => [x * w, y * h]),
      d = (a, b) => Math.hypot(p[a][0] - p[b][0], p[a][1] - p[b][1]);
    const s = Math.max(d(0, 9), d(5, 17));
    if (s < 0.072 * Math.min(w, h)) hand = null;
    else {
      const reset = t - f.seen > 0.22;
      // Mirror only the displayed canvas. Winding and handedness use the same raw image.
      // The classifier can swap labels during a roll, so keep identity until tracking breaks.
      if (reset) {
        f.side = f.vote = f.samples = f.open = f.closed = f.pinch = f.near = 0;
        f.facing = false;
      }
      f.seen = t;
      const cross =
        (p[5][0] - p[0][0]) * (p[17][1] - p[0][1]) -
        (p[5][1] - p[0][1]) * (p[17][0] - p[0][0]);
      const winding = cross / Math.max(1, d(0, 5) * d(0, 17));
      if (!f.side && label && Math.abs(winding) > 0.36) {
        f.vote +=
          (label.categoryName === "Right" ? -1 : 1) * (label.score - 0.5);
        f.samples++;
        if (f.samples >= 3 && Math.abs(f.vote) > 0.32)
          f.side = Math.sign(f.vote);
      }
      const facing = f.side * winding;
      f.facing = facing > (f.facing ? 0.14 : 0.34);
      if (!f.facing) {
        f.open = f.pinch = f.closed = f.near = 0;
        if (f.on) {
          event = "lost";
          f.on = false;
        }
        f.power = 0;
        f.out = -10;
      }
      const fingers = [8, 12, 16, 20].map(
        (k) => d(0, k) / Math.max(1, d(0, k - 2)),
      );
      const folded = fingers.filter((x) => x < 0.95).length,
        gap = d(4, 8) / s;
      const aligned =
        (Math.abs(hand[4].z - hand[8].z) * w) / s < 0.62 && folded < 2;
      f.open =
        f.facing && fingers.filter((x) => x > 1.075).length >= 3 && gap > 0.56
          ? f.open + 1
          : 0;
      f.closed = folded >= 3 ? f.closed + 1 : 0;
      f.pinch = f.facing && aligned && gap < 0.42 ? f.pinch + 1 : 0;
      let m = reset ? 1 : ease(19);
      f.span += (s - f.span) * m;
      f.near +=
        ((f.facing && aligned ? clamp((0.57 - gap) * 5) : 0) - f.near) *
        ease(16);
      for (const [j, k] of ["x", "y"].entries()) {
        let a = "p" + k,
          v = "v" + k;
        f[a] +=
          (0.44 * p[0][j] +
            0.14 * (p[5][j] + p[9][j] + p[13][j] + p[17][j]) -
            f[a]) *
          m;
        let target =
          (f[a] - j * f.span * 0.09) * (1 - f.near) +
          (p[4][j] + p[8][j]) * 0.5 * f.near;
        if (reset) {
          f[k] = target;
          f[v] = 0;
        }
        let step = (target - f[k]) * ease(23);
        f[k] += step;
        f[v] += (step / dt - f[v]) * ease(10);
      }
      f.size = f.span * (0.415 - 0.27 * f.near);
      if (f.on && (f.closed >= 2 || f.pinch >= (dt >= 0.08 ? 2 : 3))) {
        event = f.closed >= 2 ? "close" : "hush";
        f.on = false;
        f.out = t;
      } else if (!f.on && f.open >= 3) {
        event = "light";
        f.on = true;
        f.lit = t;
      }
    }
  }
  if (!hand) {
    f.open = f.pinch = f.closed = 0;
  }
  if (!hand && t - f.seen > 0.2) {
    f.facing = false;
    f.side = f.vote = f.samples = 0;
    if (f.on) {
      event = "lost";
      f.on = false;
      f.out = t;
    }
    f.near = f.open = f.closed = f.pinch = 0;
  }
  f.power += ((f.on ? 1 : 0) - f.power) * ease(f.on ? 11 : 23);
  return event;
}
