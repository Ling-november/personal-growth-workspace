import {createHash} from 'node:crypto'
import {readFileSync,existsSync} from 'node:fs'
import {homedir} from 'node:os'
import {join} from 'node:path'
const root=process.env.GROWTH_REPO || join(homedir(),'文档/personal-growth-workspace')
export const {Store}=await import(join(root,'server/store.ts'))
const {schema}=await import(join(root,'shared/model.ts'))
const profileId='profile-lin-v2'
const profileKeys=['学习背景','技术经历','长期目标','兴趣爱好','关注方向','每日分钟','每周探索分钟']
function canonical(value){
 if(Array.isArray(value))return value.map(canonical)
 if(value && typeof value==='object')return Object.fromEntries(Object.keys(value).sort().map(k=>[k,canonical(value[k])]))
 return value
}
function hash(v){return createHash('sha256').update(JSON.stringify(canonical(v))).digest('hex')}
function revision({updated,_base,attachments,...rest}){return hash(rest)}
function uuid(s){
 if(!s)return ''
 if(/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(s))return s
 const h=hash(s)
 return [h.slice(0,8),h.slice(8,12),'4'+h.slice(13,16),'8'+h.slice(17,20),h.slice(20,32)].join('-')
}
function profile(meta){
 return {id:profileId,kind:'entry',title:'我的成长档案',group:'个人档案',status:'进行中',body:'',meta:{...Object.fromEntries(profileKeys.filter(k=>meta[k]).map(k=>[k,meta[k]])),隐私:'仅本人'}}
}
function phoneRow(r){
 if(r.id===profileId)return profile(r.meta)
 if(!r.id||typeof r.id!=='string')throw Error('invalid id')
 const meta={...r.meta}
 if(r.skill)meta.学习技能=r.skill
 else if(r.skill==='')delete meta.学习技能
 if(r.level)meta.掌握程度=r.level
 else if(r.level==='')delete meta.掌握程度
 if(['人物与团队','导师对话','领导与协作','智能简报','信息源'].includes(r.group))meta.隐私='仅本人'
 const row={...r,id:uuid(r.id),meta,updated:new Date().toISOString(),deleted:r.deleted||''}
 for(const k of ['project','parent','goal','task'])row[k]=uuid(row[k])
 for(const k of ['links','refs'])row[k]=(row[k]||[]).map(uuid)
 if(r.kind==='report'&&r.due&&r.date>r.due)throw Error('invalid dates')
 const files=r.mobileFiles||[]
 row.attachments=files.map(f=>({id:uuid([f.name,f.data]),name:f.name}))
 return {...schema.parse(row),mobileFiles:files.map(f=>({name:f.name,data:f.data}))}
}
export function baseline(rows){
 return Object.fromEntries(rows.map(x=>[x.id,revision(phoneRow(x))]))
}
const original=existsSync('baseline.json')?JSON.parse(readFileSync('baseline.json')):{}
function desktopRows(store){
 const files=new Map(store.db.prepare('SELECT * FROM files').all().map(x=>[x.id,x]))
 const rows=[...store.rows(),...store.rows(true)].map(r=>{
  const mobileFiles=r.attachments.map(f=>({name:f.name,data:files.get(f.id).payload}))
  return {...r,mobileFiles}
 })
 return [...rows,profile(store.settings().v2)]
}
function snapshot(r){
 const out={...r,_base:revision(r)}
 if(r.meta.学习技能)out.skill=r.meta.学习技能
 if(r.meta.掌握程度)out.level=r.meta.掌握程度
 return out
}
export function merge(store,input){
 if(!Array.isArray(input)||input.length>10000)throw Error('invalid data')
 return store.transaction(()=>{
  const current=desktopRows(store)
  const byId=new Map(current.map(r=>[r.id,r]))
  const periods=new Map(current.filter(x=>x.period).map(x=>[x.period,x]))
  const writes=[]
  let conflicts=0
  const seen=new Set()
  for(const raw of input){
   let r=phoneRow(raw)
   if(seen.has(r.id))throw Error('duplicate id')
   seen.add(r.id)
   const old=byId.get(r.id)||periods.get(r.period)
   const base=raw._base||original[r.id]
   if(r.period&&periods.has(r.period)&&periods.get(r.period).id!==old?.id)throw Error('period collision')
   if(old){
    const before=revision(old),incoming=revision(r)
    if(before===incoming||base===incoming)continue
    if(old.id!==r.id||base!==before||old.kind!==r.kind){
     conflicts++
     const id=uuid(['conflict',r.id,incoming])
     if(byId.has(id))continue
     r={...r,id,period:'',deleted:'',title:('手机冲突副本 · '+r.title).slice(0,160),
        meta:{...r.meta,隐私:'仅本人',冲突来源:raw.deleted?'手机移入回收站':'手机修改'}}
     if(raw.id===profileId)r=phoneRow({...r,body:JSON.stringify(raw.meta)})
    }
   }
   if(old?.id===r.id && old.period!==r.period && old.period)throw Error('period changed')
   if(r.period)periods.set(r.period,r)
   byId.set(r.id,r)
   writes.push(r)
  }
  const result=JSON.stringify({conflicts,count:writes.length,rows:[...byId.values()].map(snapshot)})
  if(Buffer.byteLength(result)>7600000)throw Error('too large')
  if(writes.length)store.backup('before')
  for(const r of writes){
   if(r.id===profileId){
    const settings=store.settings()
    for(const key of profileKeys)settings.v2[key]=r.meta[key]||''
    store.config(settings)
    continue
   }
   const {mobileFiles,...row}=r
   mobileFiles.forEach((f,i)=>{
    if(typeof f.data!=='string'||!/^[A-Za-z0-9+/]*={0,2}$/.test(f.data))throw Error('invalid attachment')
    store.db.prepare('INSERT OR IGNORE INTO files VALUES(?,?,?,?)').run(row.attachments[i].id,f.name,'application/octet-stream',f.data)
   })
   store.write(row)
  }
  return result
 })
}
