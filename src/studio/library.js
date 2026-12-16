import {ref} from 'vue'

export const library=ref([])
export const versions=ref([])
export const queue=ref([])
export const sourceUrl=id=>`/__studio/media/${id}`
export const sizeText=n=>n>1048576?`${(n/1048576).toFixed(1)} MB`:`${Math.ceil(n/1024)} KB`
export const versionTitle=id=>new Date(Number(id.slice(0,13))).toLocaleString('zh-CN',{hour12:false})
export async function request(path='',options) {
  const res=await fetch(`/__studio/media/${path}`,options)
  const result=await res.json()
  if (!res.ok) throw new Error(result.error || '本地资源服务异常')
  return result
}
export async function refresh() {
  const data=await request()
  library.value=data.files
  versions.value=data.versions
}
export const renderAsset=(source,key,options)=>request('render',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({source,key,options})})
export async function uploadFiles(files) {
  const rows=Array.from(files,file=>({file,status:'等待'}))
  queue.value=rows
  const imported=[]
  for(const row of queue.value) {
    if(row.status==='取消')continue
    row.status='导入中'
    try {
      if(row.file.size>128*1024*1024)throw new Error('超过 128 MB')
      const source=await request(`upload?name=${encodeURIComponent(row.file.name)}`,{method:'POST',headers:{'Content-Type':'application/octet-stream'},body:row.file})
      row.status=source.duplicate?'已复用':'已导入'
      imported.push(source)
      if(!library.value.some(f=>f.id===source.id))library.value.unshift(source)
    } catch(e) {row.status=e.message;row.failed=true}
  }
  return imported
}
