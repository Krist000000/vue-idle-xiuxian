import fs from 'node:fs'
import path from 'node:path'
import { createHash, randomUUID } from 'node:crypto'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

const run = promisify(execFile)
const digest = data => createHash('sha256').update(data).digest('hex')
const isId = id => typeof id==='string' && /^[a-f0-9]{64}$/.test(id)
const validFile = name => /^[a-f0-9]{64}\.(mp3|mp4|webp)$/.test(name)
const read = file => JSON.parse(fs.readFileSync(file,'utf8'))
const mime = {mp3:'audio/mpeg',mp4:'video/mp4',webp:'image/webp'}
const supported = {image:['png','webp','jpg','jpeg','avif'],video:['mp4','mov','webm','m4v'],audio:['mp3','wav','ogg','m4a','flac']}
const local = req => /^(127\.0\.0\.1|localhost):\d+$/.test(req.headers.host)

function stream(file,req,res) {
  if (!fs.existsSync(file)) {res.writeHead(404);res.end();return}
  const size = fs.statSync(file).size
  const headers = {'Content-Type':mime[path.extname(file).slice(1)],'Accept-Ranges':'bytes','Cache-Control':'private, max-age=86400','X-Content-Type-Options':'nosniff'}
  const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || '')
  const start = range ? Number(range[1]) : 0
  const end = range?.[2] ? Math.min(size-1,Number(range[2])) : size-1
  if (start>end) {res.writeHead(416,{'Content-Range':`bytes */${size}`});res.end();return}
  if (range) headers['Content-Range']=`bytes ${start}-${end}/${size}`
  res.writeHead(range ? 206 : 200,{...headers,'Content-Length':end-start+1})
  if(req.method==='HEAD') return res.end()
  const input=fs.createReadStream(file,{start,end})
  res.on('close',()=>input.destroy())
  input.on('error',()=>res.destroy()).pipe(res)
}

// Only the active compiled files are emitted. Neither old versions nor local originals ship.
export function workshopOutput(root) {
  const compiled = path.join(root,'resources/workshop')
  return {
    name:'workshop-output',
    buildStart() {
      if (this.meta.watchMode) return
      const media = read(path.join(root,'src/data/balance.json')).$media || {}
      for (const file of new Set(Object.values(media).map(row=>row.file))) {
        if (!validFile(file) || !fs.existsSync(path.join(compiled,file))) this.error(`缺少工坊资源 ${file}`)
        this.emitFile({type:'asset',fileName:`workshop/${file}`,source:fs.readFileSync(path.join(compiled,file))})
      }
    },
    configureServer(server) {
      server.middlewares.use('/workshop',(req,res,next)=>{
        const file=req.url.slice(1).split('?')[0]
        if (!validFile(file)) return next()
        const draft=path.join(root,'archive/workshop/render',file)
        const useDraft=server.config.mode==='studio' && local(req) && fs.existsSync(draft)
        stream(useDraft ? draft : path.join(compiled,file),req,res)
      })
    }
  }
}

export function mountAssets(server,root) {
  const library=path.join(root,'archive/workshop'), renders=path.join(library,'render')
  const compiled=path.join(root,'resources/workshop')
  const history=path.join(root,'.tools/studio-history')
  const metadata=id=>path.join(library,id,'source.json')
  const list=dir=>fs.existsSync(dir)?fs.readdirSync(dir):[]
  let queue=Promise.resolve()
  async function processFile(...args) {
    try {
      const {stdout}=await run(process.env.STUDIO_PYTHON || 'python',[path.join(root,'scripts/studio_media.py'),...args],{timeout:150000,windowsHide:true})
      const result=JSON.parse(stdout)
      if (result.error) throw new Error(result.error)
      return result
    } catch(error) {
      if (error.code==='ENOENT' || error.stderr?.includes('ModuleNotFoundError')) throw new Error('请安装 Python 及 av、Pillow、numpy、imageio-ffmpeg')
      if (error.stderr || error.killed) throw new Error('无法转换，请检查编码、片段长度或源文件是否损坏')
      throw error
    }
  }
  const enqueue=task=>{const result=queue.then(task);queue=result.catch(()=>{});return result}
  async function upload(name,buffer) {
    const ext=path.extname(name).slice(1).toLowerCase()
    const kind=Object.keys(supported).find(k=>supported[k].includes(ext))
    if (!kind || !buffer.length) throw new Error('不支持该文件或文件为空')
    const id=digest(buffer)
    if (fs.existsSync(metadata(id))) return {...read(metadata(id)),duplicate:true}
    const folder=path.join(library,id), source=path.join(folder,'original.'+ext)
    fs.mkdirSync(folder,{recursive:true})
    fs.writeFileSync(source,buffer)
    try {
      const info=await processFile('probe',source,folder,kind)
      const row={id,name:path.basename(name).slice(0,180),kind,ext,size:buffer.length,created:Date.now(),...info}
      fs.writeFileSync(metadata(id),JSON.stringify(row))
      return row
    } catch(e){fs.rmSync(folder,{recursive:true,force:true});throw e}
  }
  async function render({source,key,options}) {
    const {slotMap,checkOptions}=await server.ssrLoadModule('/src/studio/mediaSlots.js')
    const slot=slotMap.get(key)
    if (!slot || !isId(source) || !fs.existsSync(metadata(source))) throw new Error('找不到对应原片或用途')
    const row=read(metadata(source))
    const error=checkOptions(slot,options,row)
    if(error) throw new Error(error)
    const file=`${digest(JSON.stringify([1,source,key,options]))}.${slot.ext}`
    const output=path.join(renders,file)
    if (fs.existsSync(output) && fs.existsSync(output+'.json')) return read(output+'.json')
    fs.mkdirSync(renders,{recursive:true})
    const temp=path.join(renders,`${randomUUID()}.${slot.ext}`)
    try {
      const info=await processFile('render',path.join(library,source,'original.'+row.ext),temp,JSON.stringify({...slot,options}))
      const size=fs.statSync(temp).size
      if (!size || size>25*1024*1024) throw new Error('生成文件为空或超过 25 MB')
      const result={file,source,options,size,...info}
      fs.renameSync(temp,output)
      fs.writeFileSync(output+'.json',JSON.stringify(result))
      return result
    } finally {fs.rmSync(temp,{force:true})}
  }
  server.middlewares.use('/__studio/media',async(req,res)=>{
    const reply=(code,data)=>{res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(data))}
    try {
      if (!local(req)) return reply(403,{error:'仅限本机'})
      const url=new URL(req.url,'http://localhost')
      if (req.method==='GET' || req.method==='HEAD') {
        if(url.pathname==='/') {
          const files=list(library).filter(id=>isId(id)&&fs.existsSync(metadata(id))).map(id=>read(metadata(id))).sort((a,b)=>b.created-a.created)
          const versions=list(history).filter(id=>/^\d{13}-[a-f0-9]{8}\.json$/.test(id)).sort().reverse().slice(0,50)
          return reply(200,{files,versions})
        }
        const version=url.pathname.match(/^\/history\/(\d{13}-[a-f0-9]{8}\.json)$/)
        if(version && fs.existsSync(path.join(history,version[1]))) return reply(200,read(path.join(history,version[1])))
        const id=url.pathname.slice(1)
        if(isId(id) && fs.existsSync(metadata(id))) {
          const kind=read(metadata(id)).kind
          return stream(path.join(library,id,`preview.${{image:'webp',video:'mp4',audio:'mp3'}[kind]}`),req,res)
        }
        return reply(404,{error:'素材不存在'})
      }
      if (req.method!=='POST' || req.headers.origin!==`http://${req.headers.host}`) return reply(403,{error:'请求来源无效'})
      const isUpload=url.pathname==='/upload'
      if (!isUpload && url.pathname!=='/render') return reply(404,{error:'未知操作'})
      if (req.headers['content-type']!==(isUpload?'application/octet-stream':'application/json')) return reply(415,{error:'格式错误'})
      const chunks=[]
      let bytes=0
      for await(const part of req) {
        bytes+=part.length
        if(bytes>(isUpload ? 128*1024*1024 : 8192)) return reply(413,{error:'单个文件最大 128 MB'})
        chunks.push(part)
      }
      const buffer=Buffer.concat(chunks)
      reply(200,await enqueue(()=>isUpload ? upload(url.searchParams.get('name')||'',buffer) : render(JSON.parse(buffer))))
    } catch(e){reply(422,{error:e.message})}
  })
  return media=>{
    for (const [key,b] of Object.entries(media || {})) {
      if(!validFile(b.file) || `${digest(JSON.stringify([1,b.source,key,b.options]))}.${b.file.split('.').pop()}`!==b.file) throw new Error(`请重新生成素材：${key}`)
      const target=path.join(compiled,b.file)
      if(fs.existsSync(target)) continue
      const input=path.join(renders,b.file)
      if(!fs.existsSync(input)) throw new Error(`缺少本地素材：${key}，请重新导入`)
      fs.mkdirSync(compiled,{recursive:true})
      fs.copyFileSync(input,target)
    }
  }
}
