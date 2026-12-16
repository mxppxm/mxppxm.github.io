import { test } from "node:test";
import assert from "node:assert/strict";
import { fresh, update } from "../public/palm-fire/gesture.js";

const right = { categoryName: "Right", score: 0.92 };
const left = { categoryName: "Left", score: 0.92 };

// Synthetic camera coordinates. Mirror the geometry independently of the
// label so a wrong classifier result can be exercised without a camera.
function hand({ back = false, mirror = false, reach = 1.28, offset = 0 } = {}) {
  const points = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.8, z: 0 }));
  const point = (x, y, z = 0) => ({
    x: 0.5 + offset + (back !== mirror ? -x : x),
    y: 0.8 - y,
    z,
  });
  points[0] = point(0, 0);
  points[2] = point(0.13, 0.12, back ? 0.04 : -0.04);
  points[4] = point(0.23, 0.21, -0.02);
  for (const [i, k] of [5, 9, 13, 17].entries()) {
    const x = 0.09 - i * 0.06;
    points[k] = point(x, 0.2);
    points[k + 1] = point(x, 0.3);
    points[k + 3] = point(x, 0.3 * reach);
  }
  return points;
}
const tick = (f, p, t, label = right) => update(f, p, 720, 720, t, label);

for (const mirror of [false, true]) {
  test("back stays dark even with reversed labels, mirror=" + mirror, () => {
    const f = fresh(),
      back = hand({ back: true, mirror });
    for (let i = 0; i < 12; i++) {
      tick(f, back, i / 10, i < 6 ? right : left);
      assert.equal(f.power, 0);
      assert.equal(f.on, false);
    }
  });
  test(
    "cupped palm ignites at 10 Hz, grows, then goes dark on roll, mirror=" +
      mirror,
    () => {
      const label = mirror ? left : right,
        f = fresh();
      const cup = hand({ mirror, reach: 1.04 });
      tick(f, cup, 0, label);
      assert.equal(tick(f, cup, 0.1, label), "light");
      const size = f.size;
      tick(f, hand({ mirror, offset: 0.1 }), 0.2, label);
      assert.ok(f.size > size);
      assert.ok(f.x > 420);
      assert.equal(tick(f, hand({ mirror, back: true }), 0.3, label), "lost");
      assert.equal(f.power, 0);
      assert.equal(f.on, false);
    },
  );
}
test("bad first label does not require leaving the frame", () => {
  const f = fresh();
  tick(f, hand(), 0, left);
  for (let i = 1; i <= 6; i++) tick(f, hand(), i / 20, right);
  assert.equal(tick(f, hand(), 0.35, right), "light");
  assert.equal(tick(f, null, 0.47), "lost");
  assert.equal(f.power, 0);
});

test("a burst of reversed labels during a roll cannot ignite the back", () => {
  const f = fresh(),
    back = hand({ back: true });
  // Force a misleading depth estimate too, as seen during motion blur.
  back[2].z = -0.04;
  for (let i = 0; i < 15; i++) {
    tick(f, back, i / 30, i >= 5 && i <= 10 ? left : right);
    assert.equal(f.power, 0);
  }
});

test("two transient palm frames in a fast roll stay dark", () => {
  const f = fresh();
  tick(f, hand({ back: true }), 0);
  tick(f, hand(), 0.03);
  tick(f, hand(), 0.06);
  assert.equal(f.on, false);
  tick(f, hand({ back: true }), 0.09);
  assert.equal(f.power, 0);
});

test("pinch stays extinguished until the fingers separate", () => {
  const f = fresh();
  const pinch = hand();
  pinch[4] = { ...pinch[8] };
  tick(f, hand(), 0);
  tick(f, hand(), 0.1);
  tick(f, pinch, 0.2);
  assert.equal(tick(f, pinch, 0.3), "hush");
  tick(f, hand(), 0.4);
  tick(f, pinch, 0.5);
  assert.equal(f.on, false);
  tick(f, hand(), 0.6);
  tick(f, hand(), 0.7);
  assert.equal(tick(f, hand(), 0.8), "light");
});
