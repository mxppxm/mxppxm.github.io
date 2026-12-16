import { createRenderer } from "./render.js";
import { detector } from "./detect.js";
import { fresh, update } from "./gesture.js";
const $ = (s) => document.querySelector(s);
const video = $("video"),
  canvas = $("canvas"),
  home = $("main"),
  live = $("#live"),
  msg = $("#msg"),
  hint = $("#hint");
let draw,
  model,
  loading,
  fx = fresh(),
  stream,
  url,
  session = 0,
  front = false,
  active = false,
  lastFrame = -1,
  lastDetect = -1;
let ctx,
  gain,
  bed,
  muted = false,
  samples = {};
let lastIntro = -100;
const privacy = msg.textContent;
const ready = createRenderer(canvas)
  .then((r) => {
    draw = r;
  })
  .catch((e) => {
    console.error(e);
    msg.textContent = "无法加载火焰，请开启硬件加速后刷新";
  });
function audio() {
  if (!ctx) {
    ctx = new AudioContext();
    gain = ctx.createGain();
    gain.connect(ctx.destination);
    for (const name of ["light", "burn", "close", "hush"])
      fetch(name + ".wav")
        .then((r) => r.arrayBuffer())
        .then((a) => ctx.decodeAudioData(a))
        .then((b) => (samples[name] = b))
        .catch(console.warn);
  }
  ctx.resume().catch(console.warn);
}
function sound(name) {
  if (bed) {
    const b = bed;
    bed = null;
    b.vol.gain.setTargetAtTime(0, ctx.currentTime, 0.04);
    b.stop(ctx.currentTime + 0.2);
  }
  if (!samples[name] || muted) return;
  function play(key, loop) {
    const node = ctx.createBufferSource();
    node.buffer = samples[key];
    node.loop = loop;
    node.vol = ctx.createGain();
    node.vol.gain.value = loop ? 0.38 : 1;
    node.connect(node.vol).connect(gain);
    node.start();
    return node;
  }
  if (name !== "burn") play(name, false);
  if ((name === "light" || name === "burn") && samples.burn)
    bed = play("burn", true);
}
function stop(message = privacy) {
  session++;
  active = false;
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
  video.pause();
  video.srcObject = null;
  video.removeAttribute("src");
  video.load();
  if (url) URL.revokeObjectURL(url);
  url = null;
  fx = fresh();
  sound("stop");
  if (gain) gain.gain.value = 0;
  home.hidden = false;
  live.hidden = true;
  msg.textContent = message;
  canvas.removeAttribute("style");
}
async function start(file) {
  stop();
  const id = session;
  home.hidden = true;
  live.hidden = false;
  hint.textContent = "正在加载手势识别…";
  $("#flip").hidden = !!file || !navigator.mediaDevices;
  try {
    try {
      audio();
      gain.gain.value = muted ? 0 : 1;
    } catch (e) {
      console.warn(e);
    }
    if (file) {
      url = URL.createObjectURL(file);
      video.src = url;
    } else {
      if (!navigator.mediaDevices?.getUserMedia)
        throw Error("请用 Safari 或 Chrome 打开此页");
      const capture = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: front ? "user" : "environment" },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });
      if (id !== session) {
        capture.getTracks().forEach((t) => t.stop());
        return;
      }
      stream = capture;
      video.srcObject = stream;
      stream.getVideoTracks()[0].onended = () => {
        if (id === session) stop("相机连接已断开，请重新打开");
      };
    }
    if (id !== session) return;
    loading ??= detector().catch((e) => {
      loading = null;
      throw e;
    });
    await ready;
    model = await loading;
    if (id !== session) return;
    if (!draw) throw Error("无法加载 WebGL，请开启硬件加速后刷新");
    video.muted = true;
    await video.play();
    if (id !== session) return;
    canvas.style.transform =
      !file &&
      (stream.getVideoTracks()[0].getSettings().facingMode ||
        (front ? "user" : "")) === "user"
        ? "scaleX(-1)"
        : "";
    lastFrame = -1;
    lastDetect = -1;
    active = true;
  } catch (e) {
    if (id !== session) return;
    console.error(e);
    stop(
      {
        NotAllowedError: "请在浏览器中允许相机访问，再重试",
        NotFoundError: "未找到摄像头，可选择本地视频",
        NotReadableError: "摄像头被占用，请关闭其他相机应用",
        NotSupportedError: "无法播放此视频，请试试 MP4",
      }[e.name] || "启动失败，请刷新重试 · " + e.message.slice(0, 45),
    );
  }
}
function loop(now) {
  requestAnimationFrame(loop);
  if (!draw || document.hidden) return;
  let t = now / 1000;
  if (!active) {
    if (now - lastIntro < 33) return;
    lastIntro = now;
    let w = innerWidth,
      h = innerHeight,
      size = Math.min(h * 0.092, w * 0.18);
    draw(
      null,
      {
        ...fresh(),
        x: h <= 480 && w > h ? w * 0.24 : w / 2,
        y: h <= 480 && w > h ? h * 0.68 : h * 0.365,
        size,
        power: 0.96,
        lit: -10,
      },
      t,
      w,
      h,
    );
    return;
  }
  if (video.readyState < 2 || video.currentTime === lastFrame) return;
  lastFrame = video.currentTime;
  const w = video.videoWidth,
    h = video.videoHeight;
  try {
    if (now - lastDetect >= 32) {
      lastDetect = now;
      const result = model.detectForVideo(video, now);
      const e = update(
        fx,
        result.landmarks[0],
        w,
        h,
        t,
        result.handedness[0]?.[0],
      );
      if (e) sound(e);
      hint.textContent = fx.on
        ? "握拳或捏合指尖熄灭"
        : t - fx.seen > 0.2
          ? "让一只手进入画面"
          : fx.facing
            ? "张开手掌点火"
            : "请将掌心朝向镜头";
    }
    const fit =
      url || Math.abs(Math.log((innerWidth * h) / (innerHeight * w))) > 0.35;
    canvas.style.width = fit
      ? Math.min(innerWidth, (innerHeight * w) / h) + "px"
      : "100%";
    canvas.style.height = fit
      ? Math.min(innerHeight, (innerWidth * h) / w) + "px"
      : "100%";
    draw(video, fx, t, w, h);
  } catch (e) {
    console.error(e);
    stop("识别中断，请刷新后重试");
  }
}
requestAnimationFrame(loop);
$("#start").onclick = () => start();
$("#file").onchange = (e) => {
  const f = e.target.files[0];
  e.target.value = "";
  if (f) start(f);
};
$("label").onkeydown = (e) => {
  if (e.key === "Enter") $("#file").click();
};
$("#quit").onclick = () => stop();
$("#flip").onclick = () => {
  front = !front;
  start();
};
$("#mute").onclick = () => {
  muted = !muted;
  if (gain) gain.gain.value = muted ? 0 : 1;
  if (!muted && fx.on) sound("burn");
  $("#mute").textContent = muted ? "开启声音" : "静音";
};
video.onended = () => stop("播放结束，可以重新选择视频");
document.addEventListener("visibilitychange", () => {
  if (document.hidden && !live.hidden) stop();
});
window.addEventListener("pagehide", () => stop());
