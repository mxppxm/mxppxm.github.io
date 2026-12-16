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
    candidate: -10,
    turned: -10,
    spread: 0,
    closed: 0,
    pinch: 0,
    pinched: false,
    on: false,
    side: 0,
    vote: 0,
    oppositeSince: null,
    oppositeCount: 0,
    facing: false,
  };
}

const clamp = (x) => Math.max(0, Math.min(1, x));

// Both tests use the unmirrored camera coordinates. The projected triangle
// flips when the hand rolls. Depth is measured relative to the palm plane,
// so tilting the wrist doesn't by itself push the thumb behind the hand.
function palmVisible(f, p, label, span) {
  const vector = (k) => p[k].map((v, i) => v - p[0][i]);
  const [x, y, z] = vector(5),
    [u, v, w] = vector(17);
  const nx = y * w - z * v,
    ny = z * u - x * w,
    nz = x * v - y * u;
  const winding = nz / Math.max(1, Math.hypot(x, y) * Math.hypot(u, v));
  const [a, b, c] = vector(2);
  const thumbDepth =
    ((nx * a + ny * b + nz * c) * Math.sign(nz)) /
    Math.max(1, Math.hypot(nx, ny, nz) * span);
  const sign =
    label?.categoryName === "Right"
      ? -1
      : label?.categoryName === "Left"
        ? 1
        : 0;
  // Acquire quickly, but only switch identity on sustained contradictory
  // evidence. A rolling hand can produce a burst of wrong left/right labels.
  if (sign && Math.abs(winding) > 0.24 && label.score > 0.54) {
    if (!f.side) {
      f.vote = 0.72 * f.vote + sign * (label.score - 0.5) * 2;
      if (Math.abs(f.vote) > 0.21) f.side = Math.sign(f.vote);
    } else if (
      f.side !== sign &&
      label.score > 0.6 &&
      (sign * winding > 0 ? thumbDepth < 0.055 : thumbDepth > -0.075)
    ) {
      f.oppositeSince ??= f.last;
      f.oppositeCount++;
      if (f.oppositeCount >= 4 && f.last - f.oppositeSince >= 0.22) {
        f.side = sign;
        f.oppositeSince = null;
        f.oppositeCount = 0;
      }
    } else {
      f.oppositeSince = null;
      f.oppositeCount = 0;
    }
  } else {
    f.oppositeSince = null;
    f.oppositeCount = 0;
  }
  if (thumbDepth > 0.055 || !f.side || (f.oppositeCount && thumbDepth > -0.075))
    return false;
  return f.side * winding > (f.facing ? 0.12 : 0.24);
}

function extinguish(f, t, reason) {
  const wasOn = f.on;
  f.on = false;
  f.candidate = -10;
  if (wasOn) f.out = t;
  if (reason === "back") {
    // No afterglow or smoke on the back of the hand.
    f.power = 0;
    f.out = -10;
    f.near = 0;
  }
  return wasOn ? (reason === "back" ? "lost" : reason) : undefined;
}

export function update(f, hand, w, h, t, label) {
  const dt = Math.min(0.12, Math.max(0.008, t - f.last));
  const ease = (k) => 1 - Math.exp(-k * dt);
  f.last = t;
  const p = hand?.map(({ x, y, z }) => [x * w, y * h, z * w]);
  const d = (a, b) => Math.hypot(p[a][0] - p[b][0], p[a][1] - p[b][1]);
  const s = p ? Math.max(d(0, 9), d(5, 17)) : 0;
  const reset = t - f.seen > 0.3;
  let event;
  if (reset) {
    if (f.on) event = "lost";
    Object.assign(f, fresh(), { last: t });
    if (!p || s < 0.06 * Math.min(w, h)) return event;
  }
  if (!p || s < 0.06 * Math.min(w, h)) {
    f.closed = f.pinch = 0;
    if (t - f.seen > 0.1) return extinguish(f, t, "back");
    if (!f.on) f.power *= 1 - ease(26);
    return;
  }
  f.seen = t;
  f.facing = palmVisible(f, p, label, s);
  if (!f.facing) {
    f.turned = t;
    f.spread = 0;
    f.closed = f.pinch = 0;
    return extinguish(f, t, "back") ?? event;
  }

  const ratios = [8, 12, 16, 20].map((k) => d(0, k) / Math.max(1, d(0, k - 2)));
  const folded = ratios.filter((x) => x < 0.95).length;
  const extension =
    ratios.reduce((sum, x) => sum + clamp((x - 0.88) / 0.36), 0) / 4;
  const gap = d(4, 8) / s;
  const aligned = Math.abs(p[4][2] - p[8][2]) / s < 0.62 && folded < 2;
  const score = 0.83 * extension + 0.17 * clamp((gap - 0.3) / 0.52);
  f.closed = folded >= 3 ? f.closed + 1 : 0;
  f.pinch = aligned && gap < 0.42 ? f.pinch + 1 : 0;
  // A single noisy thumb position after a pinch must not relight the fire.
  f.spread = gap > 0.59 ? f.spread + 1 : 0;
  if (f.spread >= 2 || f.closed >= 2) f.pinched = false;
  const pinchConfirmed = f.pinch >= (dt >= 0.08 ? 2 : 3);
  if (f.closed >= 2 || pinchConfirmed) {
    f.pinched = pinchConfirmed;
    event = extinguish(f, t, f.pinched ? "hush" : "close");
  } else if (!f.on) {
    // Allow one borderline frame, but never carry evidence across a hand flip.
    if (folded >= 2 || f.pinch || f.pinched) f.candidate = -10;
    else if (score > 0.46) {
      // While rolling at high frame rates, reject short bursts where
      // the landmarks flip twice. At 10 Hz the next sample already suffices.
      if (t - f.candidate <= 0.24 && t - f.turned >= 0.085) {
        f.lit = t;
        f.on = true;
        event = "light";
      }
      if (t - f.candidate > 0.24) f.candidate = t;
    }
  }

  const snap = reset || event === "light";
  f.span += (s - f.span) * (snap ? 1 : ease(23));
  f.near += ((aligned ? clamp((0.56 - gap) * 5) : 0) - f.near) * ease(19);
  for (const [j, k] of ["x", "y"].entries()) {
    // A single adaptive filter anchors the base. Only plume velocity lags.
    const palm =
      0.44 * p[0][j] + 0.14 * (p[5][j] + p[9][j] + p[13][j] + p[17][j]);
    f["p" + k] = palm;
    const target =
      (palm - j * f.span * 0.09) * (1 - f.near) +
      (p[4][j] + p[8][j]) * 0.5 * f.near;
    const delta = target - f[k];
    const step =
      delta * (snap ? 1 : ease(30 + 50 * clamp((Math.abs(delta) / s) * 5)));
    f[k] += step;
    const v = "v" + k;
    f[v] = snap ? 0 : f[v] + (step / dt - f[v]) * ease(10);
  }
  const size = f.span * (0.235 + 0.18 * extension) * (1 - 0.65 * f.near);
  f.size += (size - f.size) * (snap ? 1 : ease(22));
  f.power += ((f.on ? 1 : 0) - f.power) * ease(f.on ? 24 : 26);
  return event;
}
