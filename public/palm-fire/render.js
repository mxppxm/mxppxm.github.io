export async function createRenderer(canvas) {
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false });
  if (!gl) throw Error("请使用支持 WebGL 2 的浏览器");
  const [src, bin] = await Promise.all([
    fetch("fire.glsl").then((r) => r.text()),
    fetch("fire.bin").then((r) => r.arrayBuffer()),
  ]);
  if (bin.byteLength !== 7274496) throw Error("火焰素材未加载完整，请刷新");
  const program = gl.createProgram();
  function shader(type, s) {
    let sh = gl.createShader(type);
    gl.shaderSource(sh, s);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS))
      throw Error(gl.getShaderInfoLog(sh));
    gl.attachShader(program, sh);
  }
  shader(
    gl.VERTEX_SHADER,
    `#version 300 es
 out vec2 v;
 void main(){v=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(v.x*2.-1.,1.-v.y*2.,0.,1.);}`,
  );
  shader(gl.FRAGMENT_SHADER, src);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS))
    throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  function texture(unit, target, name) {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(target, gl.createTexture());
    for (let k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
      gl.texParameteri(target, k, gl.LINEAR);
    for (let k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
      gl.texParameteri(target, k, gl.CLAMP_TO_EDGE);
    gl.uniform1i(gl.getUniformLocation(program, name), unit);
  }
  texture(1, gl.TEXTURE_2D_ARRAY, "tex");
  gl.texImage3D(
    gl.TEXTURE_2D_ARRAY,
    0,
    gl.RGBA8,
    192,
    256,
    37,
    0,
    gl.RGBA,
    gl.UNSIGNED_BYTE,
    new Uint8Array(bin),
  );
  texture(0, gl.TEXTURE_2D, "cam");
  const loc = ["view", "flame", "wind", "palm", "time"].map((k) =>
    gl.getUniformLocation(program, "u." + k),
  );
  return (input, f, t, w, h) => {
    if (input)
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        input,
      );
    else
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        1,
        1,
        0,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        new Uint8Array([10, 9, 12, 255]),
      );
    const scale = Math.min(
      2,
      devicePixelRatio,
      1280 / Math.max(canvas.clientWidth, canvas.clientHeight),
    );
    const cw = Math.round(canvas.clientWidth * scale),
      ch = Math.round(canvas.clientHeight * scale);
    if (canvas.width !== cw || canvas.height !== ch) {
      canvas.width = cw;
      canvas.height = ch;
    }
    gl.viewport(0, 0, cw, ch);
    let crop = (cw * h) / ch / w;
    gl.uniform4f(loc[0], w, h, Math.min(1, crop), Math.min(1, 1 / crop));
    gl.uniform4f(loc[1], f.x, f.y, f.size, f.power);
    gl.uniform4f(loc[2], f.vx, f.vy, 0, f.span * 0.42);
    gl.uniform4f(loc[3], f.px, f.py, f.span, f.near);
    gl.uniform4f(loc[4], (t % 1000) + 1, t - f.lit, t - f.out, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
}
