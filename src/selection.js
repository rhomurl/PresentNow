let picking=false,anchor=null
const marked=new Set()
const picked=()=>deck.slides.filter(s=>marked.has(s.id))
function showSelection(){
  const nodes=$('slides').children
  const valid=new Set(deck.slides.map(s=>s.id))
  for(const id of marked)if(!valid.has(id))marked.delete(id)
  document.body.classList.toggle('picking',picking)
  $('batch').hidden=!picking
  deck.slides.forEach((s,i)=>{
    const b=nodes[i]
    if(!b)return
    if(picking)b.setAttribute('aria-pressed',marked.has(s.id))
    else b.removeAttribute('aria-pressed')
  })
  $('batchCount').textContent=marked.size+' selected'
  $('pickAll').textContent=marked.size===deck.slides.length?'Clear':'Select all'
  for(const id of ['batchCopy','batchMove','batchBg','batchDelete','batchExport'])$(id).disabled=!marked.size
}
function startSelection(){
  if(!isGrid())setView(true,false)
  picking=true
  anchor=null
  showSelection()
}
function finishSelection(){
  picking=false
  marked.clear()
  anchor=null
  showSelection()
}
function pickSlide(i,range){
  if(!picking)startSelection()
  const id=deck.slides[i].id
  if(range){
    const from=anchor??index
    for(const s of deck.slides.slice(Math.min(from,i),Math.max(from,i)+1))marked.add(s.id)
  }else if(marked.has(id))marked.delete(id)
  else marked.add(id)
  anchor=i
  showSelection()
}
function applyBatch(action,position){
  const group=picked(),shown=current()
  if(!group.length)return
  if(action==='delete'&&marked.has(shown.id)&&showing()){
    toast('Show a different slide or end the show before deleting the live slide.')
    return
  }
  remember()
  if(action==='copy'){
    const copies=group.map(s=>({...structuredClone(s),id:uid()}))
    deck.slides.splice(deck.slides.indexOf(group.at(-1))+1,0,...copies)
  }else{
    const before=deck.slides.slice(0,index).filter(s=>!marked.has(s.id)).length
    deck.slides=deck.slides.filter(s=>!marked.has(s.id))
    if(action==='move')deck.slides.splice(position,0,...group)
    if(!deck.slides.length)deck.slides.push(slide())
    index=Math.min(before,deck.slides.length-1)
  }
  finishSelection()
  if(deck.slides.includes(shown)){
    index=deck.slides.indexOf(shown)
    drawOrder()
    reveal()
  }else enter(false)
  save()
  toast(group.length+' slide(s) '+({copy:'duplicated',move:'moved',delete:'deleted'})[action]+'. Undo to restore.')
}
function initSelection(){
  $('multi').onclick=startSelection
  $('batchDone').onclick=finishSelection
  $('pickAll').onclick=()=>{
    if(marked.size===deck.slides.length)marked.clear()
    else deck.slides.forEach(s=>marked.add(s.id))
    showSelection()
  }
  $('batchCopy').onclick=()=>applyBatch('copy')
  $('batchBg').onclick=()=>background(picked())
  $('batchExport').onclick=()=>exportSlides(picked())
  $('batchMove').onclick=()=>{
    const remaining=deck.slides.filter(s=>!marked.has(s.id))
    dialog('Move '+marked.size+' slides','<label class="field">Position<select id="moveTo"><option value="0">At the beginning</option>'+
      remaining.map((s,i)=>'<option value="'+(i+1)+'">After slide '+(deck.slides.indexOf(s)+1)+' · '+esc(slideLabel(s).slice(0,45))+'</option>').join('')+'</select></label>','Move',()=>applyBatch('move',+$('moveTo').value))
  }
  $('batchDelete').onclick=()=>{
    dialog('Delete '+marked.size+' selected slide'+(marked.size===1?'':'s')+'?',
      '<p>This removes the selection from this presentation. Undo restores the group.</p>','Delete',()=>applyBatch('delete'))
  }
}
