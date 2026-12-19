let db, pending=false, queued=false, failed=false
const stored=new Set()
const storageKey='PresentNow-Open-v1'
function readLocal(source,key){
  return new Promise((resolve,reject)=>{
    const r=source.transaction('data').objectStore('data').get(key)
    r.onsuccess=()=>resolve(r.result)
    r.onerror=()=>reject(r.error)
  })
}
function status(message,warning=false){
  failed=warning
  $('saved').innerHTML=icon(warning?'hard-drive':'check-check')+esc(message)
  $('saved').style.color=warning?'#ffae74':''
}
function mediaKeys(d){
  const slides=d.slides.flatMap(s=>[s.bg,s.audio?.key,s.video?.key,...s.items.map(t=>t.key)])
  const audioKeys=[...board.music,...board.pads].map(m=>m.key)
  return new Set([...slides,...audioKeys].filter(key=>key&&blobs.has(key)&&!themes.includes(key)&&!builtInSounds.has(key)))
}
async function restore(){
  try{
    db=await new Promise((ok,no)=>{
      const r=indexedDB.open(storageKey,1)
      r.onupgradeneeded=()=>r.result.createObjectStore('data')
      r.onsuccess=()=>ok(r.result)
      r.onerror=()=>no(r.error)
    })
    const state=await readLocal(db,'deck')
    for(const version of Object.keys(collections)){
      const k='verses-'+version
      collections[version]=await readLocal(db,k)??[]
    }
    if(state){
      const assets=await Promise.all(state.keys.map(k=>readLocal(db,k)))
      state.keys.forEach((k,i)=>{register(k,assets[i]);stored.add(k)})
      deck=state.deck
      index=state.index
      board=decodeBoard(state.board,new Set(state.keys))
    }

    status('Saved')
  }catch(e){
    db=null
    status('Save a backup',true)
    toast('Local storage unavailable. Use the title menu to export your show.',8000)
  }
}
function save(){
  $('undo').disabled=!history.length
  $('redo').disabled=!future.length
  if(!db)return
  // Coalesce rapid edits instead of writing large media again while a save is pending.
  if(pending){queued=true;return}
  pending=true
  status('Saving…')
  try{writeShow()}catch{saveFailed()}
}
function saveFailed(){
  pending=false
  queued=false
  status('Save failed',true)
  toast('Could not save locally. Export a backup before closing.',8000)
}
function writeShow(){
  const keys=[...mediaKeys(deck)]
  const tx=db.transaction('data','readwrite')
  const store=tx.objectStore('data')
  const stale=[...stored].filter(k=>!keys.includes(k))
  tx.oncomplete=()=>{
    for(const k of stale)stored.delete(k)
    for(const k of keys)stored.add(k)
    pending=false
    if(queued){queued=false;save()}
    else status('Saved')
  }
  tx.onabort=saveFailed
  try{
    for(const k of stale)store.delete(k)
    for(const k of keys)if(!stored.has(k))store.put(blobs.get(k),k)
    store.put({deck,index,keys,board},'deck')
  }catch{tx.abort()}
}
function backup(){
  const files=[...mediaKeys(deck)].map(key=>({key,size:blobs.get(key).size,type:blobs.get(key).type}))
  const info=new TextEncoder().encode(JSON.stringify({version:2,deck,board,files}))
  const header=new DataView(new ArrayBuffer(4))
  header.setUint32(0,info.length)
  const url=URL.createObjectURL(new Blob([header,info,...files.map(f=>blobs.get(f.key))],{type:'application/octet-stream'}))
  const a=document.createElement('a')
  a.href=url
  a.download=deck.name.replace(/[^\p{L}\p{N} _-]/gu,'_')+'.presentnow'
  a.click()
  setTimeout(()=>URL.revokeObjectURL(url),60000)
}
// Parse only the known fields. Asset references never accept remote URLs.
function decodeDeck(raw,keys){
  const color=v=>/^#[a-f\d]{6}$/i.test(String(v))?String(v):''
  function background(bg){
    if(keys.has(bg)||color(bg))return bg
    if(bg&&color(bg.from)&&color(bg.to))return {from:color(bg.from),to:color(bg.to),angle:clamp(bg.angle,0,360)}
    throw Error('Use the same edition that exported this presentation.')
  }
  function media(m){
    if(!m)return null
    if(!keys.has(m.key))throw Error('Missing media')
    return {key:m.key,name:String(m.name)}
  }
  function box(t){
    const base={x:clamp(t.x,0,100),y:clamp(t.y,0,100),w:clamp(t.w,5,100)}
    if(t.kind==='image')return {...base,...media(t),kind:'image'}
    return textBox(String(t.text),{...base,font:fonts.includes(t.font)?t.font:'Inter',size:clamp(t.size,10,250),
      kind:t.kind==='timer'?'timer':'text',duration:clamp(t.duration,1,86400),fill:color(t.fill),color:color(t.color)||'#ffffff',
      bold:!!t.bold,italic:!!t.italic,align:['left','right','center'].includes(t.align)?t.align:'center'})
  }
  if(!raw.slides.length)throw Error('Empty presentation')
  return {name:String(raw.name),slides:raw.slides.map(s=>({...slide(background(s.bg),s.items.map(box)),notes:String(s.notes),name:String(s.name||''),
    audio:media(s.audio),video:media(s.video),cover:!!s.cover,repeat:!!s.repeat})),
    loop:!!raw.loop,speed:clamp(raw.speed,100,2000),volume:clamp(raw.volume,0,100),seconds:clamp(raw.seconds,1,3600),
    transition:['Fade','Zoom','Slide','None'].includes(raw.transition)?raw.transition:'Fade'}
}
async function openBackup(file){
  try{
    const length=new DataView(await file.slice(0,4).arrayBuffer()).getUint32(0)
    if(length>32e6)throw Error()
    const {deck:raw,board:rawBoard,files,version}=JSON.parse(await file.slice(4,4+length).text())
    if(![1,2].includes(version))throw Error()
    const keys=new Set(themes), additions=[]
    let offset=4+length
    for(const {key,size,type} of files){
      if(keys.has(key)||!/^[0-9a-f-]{36}$/.test(key)||!Number.isSafeInteger(size)||size<1||!/^((audio|video|image)\/[-+.\w]+)$/.test(type))throw Error()
      keys.add(key)
      additions.push([key,file.slice(offset,offset+size,type)])
      offset+=size
    }
    if(file.size!==offset)throw Error()
    const replacement=decodeDeck(raw,keys)
    const restored=version===2?decodeBoard(rawBoard,keys):null
    confirmReplace(replacement,()=>{
      additions.forEach(([k,f])=>register(k,f))
      if(restored){board=restored;drawPads();drawPlaylist();cueMusic()}
    },!!restored)
  }catch(e){toast('Cannot open this file. Use a .presentnow backup from this edition.',6000)}
}
