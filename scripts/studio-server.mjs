import fs from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { mountAssets } from './studio-assets.mjs'

export function studioPlugin(root) {
  const file = path.join(root,'src/data/balance.json')
  const read = () => {
    const body = fs.readFileSync(file,'utf8')
    return { patch:JSON.parse(body), version:createHash('sha256').update(body).digest('hex') }
  }
  return {
    name:'local-balance-studio',apply:'serve',
    configureServer(server) {
      const saveAssets=mountAssets(server,root)
      server.middlewares.use('/__studio/project',async(req,res)=>{
        const reply=(status,body)=>{
          res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'})
          res.end(JSON.stringify(body))
        }
        try {
          if(!/^(127\.0\.0\.1|localhost):\d+$/.test(req.headers.host)) return reply(403,{error:'仅限本机'})
          if(req.method==='GET') return reply(200,read())
          if(req.method!=='PUT'||req.headers.origin!==`http://${req.headers.host}`||req.headers['content-type']!=='application/json') return reply(403,{error:'请求来源无效'})
          let body=''
          req.setEncoding('utf8')
          for await (const part of req) {
            body+=part
            if(body.length>512000) return reply(413,{error:'文件过大'})
          }
          const {patch,version}=JSON.parse(body)
          const {validate}=await server.ssrLoadModule('/src/studio/catalog.js')
          const errors=validate(patch)
          if(errors.length) return reply(422,{error:errors[0]})
          if(read().version!==version) return reply(409,{error:'其他窗口已保存，请先导出草稿，再刷新对比'})
          try { saveAssets(patch.$media) } catch (e) { return reply(422,{error:e.message}) }
          const backup=path.join(root,'.tools/studio-history')
          fs.mkdirSync(backup,{recursive:true})
          fs.copyFileSync(file,path.join(backup,`${Date.now()}-${version.slice(0,8)}.json`))
          fs.writeFileSync(file+'.tmp',JSON.stringify(patch,null,2)+'\n')
          fs.renameSync(file+'.tmp',file)
          reply(200,read())
        } catch(e) { console.error(e);reply(400,{error:'项目保存失败，请查看终端日志'}) }
      })
    },
    handleHotUpdate({file:changed}) {
      if(path.resolve(changed)===file) return []
    }
  }
}
