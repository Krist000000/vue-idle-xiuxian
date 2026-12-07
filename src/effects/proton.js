/**
 * Proton 持续粒子（MIT）
 * 适用：丹炉火焰、灵气上升、洞府氛围粒子等长时间循环特效
 * 文档：https://github.com/drawcall/Proton
 * 需要自备一个 <canvas>（盖在目标区域上，pointer-events:none）
 */

/**
 * 灵气上升 emitter（默认淡蓝粒子自下而上飘散）
 * 返回句柄：setPosition(x,y) 移动发射点；stop() 停止并销毁
 */
export async function aura(canvas, {
  color = '#7ec8ff',
  rate = [2, 4],
  life = [1, 2.5],
  radius = [2, 8],
  speed = 1.2,
} = {}) {
  const mod = await import('proton-engine')
  const Proton = mod.default ?? mod
  const proton = new Proton()
  const emitter = new Proton.Emitter()
  emitter.rate = new Proton.Rate(new Proton.Span(rate[0], rate[1]), 0.12)
  emitter.addInitialize(new Proton.Mass(1))
  emitter.addInitialize(new Proton.Radius(new Proton.Span(radius[0], radius[1])))
  emitter.addInitialize(new Proton.Life(new Proton.Span(life[0], life[1])))
  // polar 角度 270° 朝上（canvas y 轴向下）
  emitter.addInitialize(new Proton.Velocity(new Proton.Span(speed * 0.5, speed), new Proton.Span(250, 290), 'polar'))
  emitter.addBehaviour(new Proton.Alpha(0.9, 0))
  emitter.addBehaviour(new Proton.Color(color, 'infinity'))
  emitter.addBehaviour(new Proton.Scale(1, 0.2))
  emitter.p.x = canvas.width / 2
  emitter.p.y = canvas.height * 0.8
  emitter.emit()
  proton.addEmitter(emitter)
  proton.addRenderer(new Proton.CanvasRenderer(canvas))

  let raf = 0
  let stopped = false
  const tick = () => {
    if (stopped) return
    proton.update()
    raf = requestAnimationFrame(tick)
  }
  tick()

  return {
    proton,
    emitter,
    setPosition(x, y) { emitter.p.x = x; emitter.p.y = y },
    stop() {
      stopped = true
      cancelAnimationFrame(raf)
      try { proton.destroy() } catch (_) {}
    },
  }
}