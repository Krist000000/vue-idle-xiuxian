/**
 * three.quarks 3D 粒子舞台（MIT）
 * 适用：渡劫天雷、大招演出等高端粒子效果
 * 文档：https://quarks.art/
 * 工作流推荐：用官方可视化编辑器调好特效 → 导出 JSON → loadEffect(url) 加载
 * 也兼容 Unity Shuriken 导出的粒子系统
 *
 * 注意：three + three.quarks 体积较大（独立 fx-three chunk），
 * 只在真正做大招演出时再 import 本模块。
 */

/**
 * 在 container 里搭好 three.js 舞台 + 粒子批渲染器 + 渲染循环
 * 返回 { THREE, quarks, scene, camera, renderer, batchRenderer, loadEffect, resize, dispose }
 */
export async function createQuarksStage(container, { width, height, alpha = true, cameraZ = 8 } = {}) {
  const THREE = await import('three')
  const quarks = await import('three.quarks')

  const w = width ?? container.clientWidth
  const h = height ?? container.clientHeight
  const renderer = new THREE.WebGLRenderer({ alpha, antialias: true })
  renderer.setSize(w, h)
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
  renderer.domElement.style.cssText = 'position:absolute;inset:0;pointer-events:none;'
  container.appendChild(renderer.domElement)

  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(50, w / h, 0.1, 1000)
  camera.position.z = cameraZ

  const batchRenderer = new quarks.BatchedParticleRenderer()
  scene.add(batchRenderer)

  const clock = new THREE.Clock()
  let raf = 0
  let disposed = false
  const loop = () => {
    if (disposed) return
    const dt = Math.min(clock.getDelta(), 0.1)
    batchRenderer.update(dt)
    renderer.render(scene, camera)
    raf = requestAnimationFrame(loop)
  }
  loop()

  return {
    THREE,
    quarks,
    scene,
    camera,
    renderer,
    batchRenderer,
    /** 加载编辑器导出的特效 JSON，自动注册进批渲染器 */
    loadEffect(url) {
      return new Promise((resolve, reject) => {
        new quarks.QuarksLoader().load(url, obj => {
          scene.add(obj)
          obj.traverse(child => {
            if (child.type === 'ParticleEmitter' && child.system) {
              batchRenderer.addSystem(child.system)
            }
          })
          resolve(obj)
        }, undefined, reject)
      })
    },
    resize(w2, h2) {
      renderer.setSize(w2, h2)
      camera.aspect = w2 / h2
      camera.updateProjectionMatrix()
    },
    dispose() {
      disposed = true
      cancelAnimationFrame(raf)
      try { batchRenderer.dispose() } catch (_) {}
      renderer.dispose()
      renderer.domElement.remove()
    },
  }
}