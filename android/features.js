const groups=Object.keys(Desk.moduleFields)
let section='', challengeOffset=0
function workspaceRows(){
 return rows.filter(r=>!r.deleted).map(r=>({
  body:'',source:'',stack:'',priority:'中',group:'',date:'',due:'',status:'进行中',
  updated:day(),...r,meta:r.meta||{},links:Array.isArray(r.links)?r.links:[]
 }))
}
function preferences(){
 return {v2:rows.find(r=>r.id==='profile-lin-v2')?.meta||{}}
}
function moduleMenu(list){
 const buttons=groups.map((g,i)=>'<button onclick="selectGroup('+i+')" class="'+(section===g?'sel':'')+'">'+g+' <small>'+list.filter(r=>r.group===g).length+'</small></button>').join('')
 return '<details class="card" '+(section?'':'open')+'><summary>成长工具 · '+groups.length+' 个分类</summary><div class="chips" style="margin-top:12px">'+buttons+'</div></details>'+
 (section?'<div class="between"><h2>'+section+'</h2><button onclick="selectGroup(-1)">显示全部</button></div>':'')
}
function selectGroup(i){
 section=groups[i]||''
 selectedProject=q=filter=''
 render()
}
function fieldsFor(r){
 return [...new Set([...(Desk.moduleFields[r.group]||[]),...(Desk.extraFields[r.kind]||[])])].filter(k=>k!=='实际分钟')
}
function structured(r){
 const form=$('editor'), values={...r.meta}
 const choices={...Desk.options,'当前等级':Desk.levels,'目标等级':Desk.levels,'验证类型':Desk.checks,'能力维度':Desk.dimensions,'模式':Desk.modes,'阶段':Desk.stages,'验证结果':['通过','需改进']}
 const ownGroup=r.group||''
 const valid=Array.from(new Set(['',...groups,ownGroup]))
 form.elements.title.insertAdjacentHTML('afterend','<label id="groupLabel">分类<select id="module">'+opts(Object.fromEntries(valid.map(v=>[v,v||'普通条目'])),ownGroup)+'</select></label><div id="details"></div>')
 function redraw(){
  const kind=form.elements.kind.value
  $('groupLabel').hidden=kind!=='entry'
  const group=kind==='entry'?$('module').value:''
  for(const el of $('details').querySelectorAll('[data-key]'))values[el.dataset.key]=el.value
  $('details').innerHTML=fieldsFor({kind,group}).map(key=>{
   const value=values[key]||''
   let field
   const attr=' data-key="'+esc(key)+'"'
   if(choices[key]){
    const items=[...new Set(['',...choices[key],value])]
    field='<select'+attr+'>'+opts(Object.fromEntries(items.map(x=>[x,x||'未选择'])),value)+'</select>'
   }else if(/日期$|分钟$|天数$|百分比$|时间$/.test(key)&&!value){
    const type=key.endsWith('日期')?'date':key.endsWith('时间')?'time':'number'
    field='<input type="'+type+'" min="0"'+attr+'>'
   }else field='<textarea rows="2"'+attr+'>'+esc(value)+'</textarea>'
   return '<label>'+key+field+'</label>'
  }).join('')
  if(group==='能力验证'){
   const ids=rows.filter(x=>x.group==='能力地图'&&!x.deleted)
   $('details').insertAdjacentHTML('afterbegin','<label>验证的技能<select id="tested">'+opts({'':'未关联',...Object.fromEntries(ids.map(x=>[x.id,x.title]))},ids.find(x=>r.links?.includes(x.id))?.id)+'</select></label>')
  }
 }
 $('module').onchange=redraw
 form.elements.kind.addEventListener('change',redraw)
 redraw()
}
function captureFields(x){
 if(x.kind==='entry')x.group=$('module').value
 for(const field of $('details').querySelectorAll('[data-key]'))x.meta[field.dataset.key]=field.value
 if($('tested')){
  const skills=rows.filter(r=>r.group==='能力地图').map(r=>r.id)
  x.links=(x.links||[]).filter(id=>!skills.includes(id))
  if($('tested').value)x.links.push($('tested').value)
 }
}
function saveDraft(draft){
 const record={...draft,id:cryptoId(),status:'进行中',updated:new Date().toISOString()}
 if(save([record,...rows]))note('已保存到工作台')
}
function cryptoId(){return Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('')}
function showTools(mode){
 const data=workspaceRows(),available=data.filter(Desk.allowed),settings=preferences()
 let html='',draft
 if(mode===0){
  draft=Desk.digest(available,settings,day())
  draft.meta={隐私:'仅本人'}
  html='<h2>今日成长简报</h2><div class="hint">'+esc(draft.body)+'</div>'
 }else if(mode===1){
  draft=Desk.challenge(available,settings,day(),challengeOffset++)
  draft.body=Object.values(draft.meta).join(' · ')
  html='<h2>本周探索</h2><h3>'+esc(draft.title)+'</h3><p>'+esc(draft.body)+'</p><button class="sel" onclick="showTools(1)">换一个挑战</button>'
 }else if(mode===2){
  html='<h2>机会雷达</h2><p>'+esc(Desk.trends(available,day()))+'</p>'
  for(const x of Desk.recommend(available,settings,day()))html+='<h3>'+esc(x.r.title)+'</h3><strong>'+esc(x.category)+'</strong><p>'+esc(x.reason)+'</p>'
  html+='<button class="primary" onclick="modal.close();edit(-1,\'opportunity\')">录入机会</button><h2>岗位技能差距</h2>'
  for(const job of available.filter(r=>r.group==='职业规划'))html+='<h3>'+esc(job.title)+'</h3>'+Desk.matchJobs(job,available).map(s=>'<p>'+esc(s.name)+' · '+s.where+' · '+s.state+'</p>').join('')
  html+='<button onclick="newGroup(\'职业规划\')">录入目标岗位</button>'
 }else{
  html='<h2>六维成长记录</h2><p>按成长时间轴和作品集里标记的能力维度统计。</p>'
  for(const axis of Desk.dimensions){
   const evidence=data.filter(r=>r.meta.能力维度===axis)
   html+='<h3>'+axis+' · '+evidence.length+'</h3><progress style="width:100%;accent-color:#2255bb" value="'+evidence.length+'" max="'+Math.max(1,data.filter(r=>r.meta.能力维度).length)+'"></progress>'+evidence.map(r=>'<p>'+esc(r.title)+'</p>').join('')
  }
  html+='<button onclick="newGroup(\'成长时间轴\')">记录成长事件</button>'
 }
 modal.innerHTML=html+'<div class="actions row"><button onclick="modal.close()">返回</button>'+(draft?'<button class="primary" id="keep">保存到工作台</button>':'')+'</div>'
 if(draft)$('keep').onclick=()=>saveDraft(draft)
 if(!modal.open)modal.showModal()
 modal.scrollTop=0
}
function newGroup(group){modal.close();go(1);selectGroup(groups.indexOf(group));edit(-1)}
function toolBar(){
 return '<div class="chips" style="margin-top:14px">'+['今日简报','探索挑战','机会雷达','六维成长'].map((t,i)=>'<button class="sel" onclick="showTools('+i+')">'+t+'</button>').join('')+'</div>'
}
let onlineBusy=false
function online(){
 if(onlineBusy)return note('请等待当前请求完成')
 modal.innerHTML='<h2>联网工具</h2><label>选择服务<select id="service"><option value="github">GitHub 公开仓库</option><option value="rss">RSS / Atom 订阅</option><option value="ai">AI 导师</option></select></label><div id="connection"></div><div id="reply" class="hint"></div><div class="row actions"><button id="exit">返回</button><button class="primary" id="request">读取</button></div>'
 $('exit').onclick=()=>modal.close()
 $('service').onchange=()=>{
  let mode=$('service').value
  $('reply').textContent=''
  $('request').textContent=mode==='ai'?'发送提问':'读取'
  $('connection').innerHTML=mode==='ai'?'<label>兼容 Chat Completions 的完整 HTTPS 地址<input id="endpoint" type="url" placeholder="https://…/v1/chat/completions"></label><label>模型名<input id="model"></label><label>服务密钥，仅本次窗口使用<input id="secret" type="password" autocomplete="off"></label><label>模式<select id="role">'+opts(Object.fromEntries(Desk.modes.map(s=>[s,s])))+'</select></label><textarea rows="5" placeholder="输入要发送的内容" id="question"></textarea><small>只发送选择的模式和输入的文字。请核对服务地址，调用费用由服务商决定。</small>':'<label>'+(mode==='github'?'公开仓库，例如 ros2/ros2':'HTTPS 订阅地址')+'<input id="endpoint"></label>'
 }
 $('service').onchange()
 $('request').onclick=()=>{
  const mode=$('service').value
  let endpoint=$('endpoint').value.trim(),question='',model='',key=''
  if(mode==='github'){
   if(!/^[\w.-]+\/[\w.-]+$/.test(endpoint))return alert('请输入所有者/仓库名')
   endpoint='https://api.github.com/repos/'+endpoint+'/commits?per_page=10'
  }
  if(!endpoint.startsWith('https://'))return alert('请填写完整 HTTPS 地址')
  if(mode==='ai'){
   model=$('model').value.trim()
   key=$('secret').value.trim()
   if(!model||!key||!$('question').value.trim())return alert('请填写模型、密钥和提问')
   if(!confirm('向 '+new URL(endpoint).host+' 发送问题和该服务的密钥？'))return
   question='请以「'+$('role').value+'」的方式回答：'+$('question').value
   $('secret').value=''
  }
  onlineBusy=true
  $('reply').textContent='正在读取…'
  $('service').disabled=$('request').disabled=true
  Phone.request(mode,endpoint,model,key,question)
 }
 modal.onclose=()=>{if($('secret'))$('secret').value='';modal.onclose=null}
 modal.showModal()
}
function finishRequest(mode,text){
 onlineBusy=false
 if(!modal.open||!$('reply'))return
 $('request').disabled=$('service').disabled=false
 const reply=$('reply')
 reply.textContent=''
 if(/^(HTTP |请求失败|响应超过)/.test(text)){reply.textContent=text;return}
 let drafts=[]
 try{
  if(mode==='ai')drafts=[{kind:'entry',group:'导师对话',title:$('question').value.slice(0,80),body:text,meta:{隐私:'仅本人',模式:$('role').value,提问:$('question').value}}]
  if(mode==='github')drafts=JSON.parse(text).map(x=>({kind:'entry',group:'GitHub动态',title:x.commit.message.slice(0,120),url:x.html_url,body:x.commit.message,meta:{仓库:$('endpoint').value,作者:x.commit.author.name}}))
  if(mode==='rss'){
   if(/<!DOCTYPE/i.test(text))throw Error()
   const xml=new DOMParser().parseFromString(text,'application/xml')
   drafts=Array.from(xml.querySelectorAll('item,entry')).slice(0,15).map(x=>({kind:'opportunity',title:x.querySelector('title')?.textContent?.trim()||'订阅条目',url:x.querySelector('link')?.getAttribute('href')||x.querySelector('link')?.textContent||'',body:(x.querySelector('description,summary')?.textContent||'').slice(0,1500),meta:{信息类型:'订阅'}}))
  }
  if(!drafts.length)throw Error()
  for(const draft of drafts){
   const button=document.createElement('button')
   button.textContent=mode==='ai'?'保存对话':'收藏到工作台'
   button.onclick=()=>{
    if(draft.url&&rows.some(r=>r.url===draft.url&&!r.deleted))return alert('已收藏')
    saveDraft({...draft,date:day()})
   }
   const p=document.createElement('p')
   p.textContent=draft.title+'\n'+(mode==='ai'?draft.body:draft.url)
   reply.append(p,button)
  }
 }catch{reply.textContent='未读到可用内容，请确认来源和格式。'}
}
function attachEditor(record){
 const files=[...(record.mobileFiles||[])]
 const form=$('editor')
 form.querySelector('.actions').insertAdjacentHTML('beforebegin','<details><summary>附件 · 单个最多 512 KB</summary><p class="muted">随 JSON 备份导出。全部数据含附件上限约 7.8 MB。</p><div id="fileList"></div><input id="addFile" type="file"></details>')
 function showFiles(){
  $('fileList').replaceChildren()
  files.forEach((file,i)=>{
   const row=document.createElement('div')
   const download=document.createElement('button')
   const remove=document.createElement('button')
   download.type=remove.type='button'
   download.textContent='导出 '+file.name
   download.onclick=()=>Phone.exportFile(file.name,file.data)
   remove.textContent='移除'
   remove.onclick=()=>{files.splice(i,1);showFiles()}
   row.append(download,remove)
   $('fileList').append(row)
  })
 }
 showFiles()
 const submit=form.querySelector('.actions .primary')
 $('addFile').onchange=async e=>{
  const input=e.target,file=input.files[0]
  if(!file)return
  if(file.size>524288){input.value='';return alert('请选择 512 KB 以内的附件')}
  submit.disabled=true
  try{
   const data=await new Promise((resolve,reject)=>{
    const reader=new FileReader()
    reader.onload=()=>resolve(reader.result.split(',')[1])
    reader.onerror=reject
    reader.readAsDataURL(file)
   })
   if(form.isConnected){files.push({name:file.name,data});showFiles()}
  }catch{alert('附件读取失败')}
  finally{submit.disabled=false;input.value=''}
 }
 return files
}
