/**
 * gl-transitions 场景转场（467 个社区 GLSL shader，自由许可）
 * 适用：进入副本 / 渡劫转场 / 大地图切换
 * 预览：https://gl-transitions.com/
 *
 * 自带极简 WebGL 运行器：两张纹理（from/to）+ progress 0→1
 * from/to 传已加载的 HTMLImageElement / HTMLCanvasElement（canvas 可先截 DOM 快照）
 */

/** 列出全部可用转场名 */
export async function listTransitions() {
  const mod = await import('gl-transitions')
  const list = mod.default ?? mod
  return list.map(t => t.name)
}

const VERT = `
attribute vec2 _p;
varying vec2 _uv;
void main() {
  gl_Position = vec4(_p, 0.0, 1.0);
  _uv = 0.5 * (_p + 1.0);
}`

function buildFrag(glsl) {
  return `
#ifdef GL_ES
precision highp float;
#endif
uniform sampler2D from, to;
uniform float progress;
uniform float ratio;
varying vec2 _uv;
vec4 getFromColor(vec2 uv) { return texture2D(from, uv); }
vec4 getToColor(vec2 uv) { return texture2D(to, uv); }
${glsl}
void main() { gl_FragColor = transition(_uv); }`
}

// 解析 shader 注释里的参数默认值：uniform float smoothness; // = 0.5
function parseParams(glsl) {
  const out = []
  const re = /uniform\s+(float|int|bool|vec2|vec3|vec4)\s+(\w+)\s*;\s*\/\/\s*=\s*([^\n]+)/g
  let m
  while ((m = re.exec(glsl))) {
    const [, type, name, raw] = m
    let value
    const vec = raw.match(/vec[234]\s*\(([^)]+)\)/)
    if (vec) value = vec[1].split(',').map(Number)
    else value = parseFloat(raw)
    out.push({ type, name, value })
  }
  return out
}

function makeTexture(gl, unit, source) {
  const tex = gl.createTexture()
  gl.activeTexture(gl.TEXTURE0 + unit)
  gl.bindTexture(gl.TEXTURE_2D, tex)
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  return tex
}

function compile(gl, type, src) {
  const sh = gl.createShader(type)
  gl.shaderSource(sh, src)
  gl.compileShader(sh)
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(sh)
    gl.deleteShader(sh)
    throw new Error('gl-transitions shader 编译失败: ' + log)
  }
  return sh
}

/**
 * 在 canvas 上播放一次转场。返回 { done, cancel }
 * name 不区分大小写，如 'directionalwipe' / 'circleopen' / 'glitchdisplace' / 'dreamweaver'
 */
export async function runTransition(canvas, {
  from, to, name = 'directionalwipe', duration = 0.8, params = {}, easing = t => t,
} = {}) {
  const mod = await import('gl-transitions')
  const list = mod.default ?? mod
  const t = list.find(x => x.name.toLowerCase() === String(name).toLowerCase())
  if (!t) throw new Error(`未找到转场 "${name}"，可用 listTransitions() 查询`)

  const gl = canvas.getContext('webgl', { preserveDrawingBuffer: true, premultipliedAlpha: false })
  if (!gl) throw new Error('当前环境不支持 WebGL')

  const prog = gl.createProgram()
  gl.attachShader(prog, compile(gl, gl.VERTEX_SHADER, VERT))
  gl.attachShader(prog, compile(gl, gl.FRAGMENT_SHADER, buildFrag(t.glsl)))
  gl.linkProgram(prog)
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    throw new Error('gl-transitions program 链接失败: ' + gl.getProgramInfoLog(prog))
  }
  gl.useProgram(prog)

  // 全屏四边形
  const buf = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, buf)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
  const loc = gl.getAttribLocation(prog, '_p')
  gl.enableVertexAttribArray(loc)
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)

  const texFrom = makeTexture(gl, 0, from)
  const texTo = makeTexture(gl, 1, to)
  gl.uniform1i(gl.getUniformLocation(prog, 'from'), 0)
  gl.uniform1i(gl.getUniformLocation(prog, 'to'), 1)
  const ratioLoc = gl.getUniformLocation(prog, 'ratio')
  if (ratioLoc) gl.uniform1f(ratioLoc, canvas.width / canvas.height)
  const progressLoc = gl.getUniformLocation(prog, 'progress')

  // 参数默认值 + 用户覆盖
  for (const p of parseParams(t.glsl)) {
    const u = gl.getUniformLocation(prog, p.name)
    if (!u) continue
    const v = params[p.name] !== undefined ? params[p.name] : p.value
    if (p.type === 'float') gl.uniform1f(u, v)
    else if (p.type === 'int' || p.type === 'bool') gl.uniform1i(u, v)
    else if (p.type === 'vec2') gl.uniform2fv(u, v)
    else if (p.type === 'vec3') gl.uniform3fv(u, v)
    else if (p.type === 'vec4') gl.uniform4fv(u, v)
  }

  gl.viewport(0, 0, canvas.width, canvas.height)

  let raf = 0
  let cancelled = false
  const cleanup = () => {
    gl.deleteTexture(texFrom)
    gl.deleteTexture(texTo)
    gl.deleteBuffer(buf)
    gl.deleteProgram(prog)
  }
  const draw = p => {
    gl.uniform1f(progressLoc, p)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
  }
  const done = new Promise(resolve => {
    const start = performance.now()
    const frame = now => {
      if (cancelled) { cleanup(); resolve(false); return }
      const t01 = Math.min((now - start) / (duration * 1000), 1)
      draw(easing(t01))
      if (t01 < 1) raf = requestAnimationFrame(frame)
      else { cleanup(); resolve(true) }
    }
    raf = requestAnimationFrame(frame)
  })

  return {
    done,
    cancel() { cancelled = true; cancelAnimationFrame(raf) },
  }
}