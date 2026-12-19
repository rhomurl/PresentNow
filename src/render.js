const screens=()=>[$('stage'),$('full').querySelector('.scene'),audience&&!audience.closed?audience.document.querySelector('.scene'):null].filter(Boolean)
function backgroundStyle(bg){
  if(typeof bg==='object')return 'linear-gradient('+bg.angle+'deg,'+bg.from+','+bg.to+')'
  if(pictures.has(bg))return 'url("'+pictures.get(bg)+'") center/cover'
  return bg
}
function clock(t){
  t=Math.max(0,Math.ceil(t))
  return [Math.floor(t/3600),Math.floor(t/60)%60,t%60].slice(t<3600?1:0).map(n=>String(n).padStart(2,'0')).join(':')
}
function styleBox(node,item){
  const style=node.style
  style.left=item.x+'%'
  style.top=item.y+'%'
  style.width=item.w+'%'
  if(item.kind==='image')return
  style.color=item.color
  style.fontFamily='"'+item.font+'", sans-serif'
  style.fontWeight=item.bold?'600':'400'
  style.fontStyle=item.italic?'italic':'normal'
  style.fontSize=(item.size/12.8)+'cqw'
  style.textAlign=item.align
  if(item.fill){
    style.backgroundColor=item.fill
    style.borderRadius='.42cqw'
    style.padding='.55cqw .8cqw'
  }
}
function paint(target,s,{edit=false,active=false,animate=false,muted=true}={}){
  const surface=document.createElement('div')
  surface.className='surface'
  surface.style.background=backgroundStyle(s.bg)
  if(s.video){
    const video=document.createElement('video')
    video.src=pictures.get(s.video.key)
    video.playsInline=true
    video.preload=active?'auto':'metadata'
    video.muted=muted
    video.loop=s.repeat
    video.className='layer'
    video.style.objectFit=s.cover?'cover':'contain'
    video.style.backgroundColor='#000'
    surface.append(video)
  }
  s.items.forEach((item,j)=>{
    const node=document.createElement('div')
    node.className='item'
    if(item.kind==='image'){
      const img=document.createElement('img')
      img.src=pictures.get(item.key)
      img.alt=item.name
      node.append(img)
    }else if(item.kind==='timer'){
      node.classList.add('time')
      node.textContent=clock(item.duration)
    }else node.textContent=item.text
    styleBox(node,item)
    if(edit)bindItem(node,item,j)
    surface.append(node)
  })
  if(animate&&deck.transition!=='None'&&target.lastElementChild){
    const old=target.lastElementChild
    old.querySelectorAll('video').forEach(v=>{v.pause();v.muted=true})
    old.style.pointerEvents='none'
    target.replaceChildren(old,surface)
    surface.style.animation=deck.transition+' '+deck.speed+'ms ease-out both'
    setTimeout(()=>old.remove(),deck.speed+60)
  }else target.replaceChildren(surface)
}
function bindItem(node,item,j){
  node.tabIndex=0
  node.setAttribute('role','button')
  node.setAttribute('aria-label','Edit '+(item.text||item.name||'timer'))
  node.onkeydown=e=>{
    if(e.key==='Enter'){e.stopPropagation();editItem(item,j)}
  }
  node.onpointerdown=e=>{
    if(e.button!==0)return
    node.setPointerCapture(e.pointerId)
    const rect=$('stage').getBoundingClientRect(),ox=item.x,oy=item.y
    const h=Math.min(50,node.offsetHeight/rect.height*50)
    let moved=false
    node.onpointermove=p=>{
      if(!moved&&Math.hypot(p.clientX-e.clientX,p.clientY-e.clientY)<4)return
      if(!moved){remember();moved=true}
      node.classList.add('dragging')
      item.x=clamp(ox+(p.clientX-e.clientX)*100/rect.width,item.w/2,100-item.w/2)
      item.y=clamp(oy+(p.clientY-e.clientY)*100/rect.height,h,100-h)
      styleBox(node,item)
      for(const screen of screens().slice(1))styleBox(screen.lastElementChild.querySelectorAll('.item')[j],item)
    }
    node.onpointerup=node.onpointercancel=p=>{
      node.onpointerup=node.onpointermove=node.onpointercancel=null
      node.classList.remove('dragging')
      if(moved){drawList();save()}
      else if(p.type==='pointerup')editItem(item,j)
    }
  }
}
function reveal(){
  $('slides').children[index]?.scrollIntoView({block:'nearest',inline:'nearest'})
}
const isGrid=()=>document.body.classList.contains('grid')
function setView(grid,remember=true){
  if(!grid&&picking)finishSelection()
  document.body.classList.toggle('grid',grid)
  $('editorView').setAttribute('aria-pressed',!grid)
  $('gridView').setAttribute('aria-pressed',grid)
  // Relocate only the preview and toolbar, never the active video or audio.
  if(grid){
    $('work').append($('queue'))
    $('gridTools').append($('tools'))
    $('slideBar').append(document.querySelector('.add'))
  }else{
    $('right').prepend($('queue'))
    $('studio').prepend($('tools'))
    $('left').append(document.querySelector('.add'))
  }
  if(remember){
    try{localStorage.setItem(storageKey+'-view',grid?'grid':'editor')}catch{}
  }
  requestAnimationFrame(()=>{reveal();revealTrack()})
}
function initViews(){
  let preference
  try{
    preference=localStorage.getItem(storageKey+'-view')
    const cols=localStorage.getItem(storageKey+'-cols')
    if(['3','4','5','6'].includes(cols))$('columns').value=cols
  }catch{}
  function fitGrid(){
    if(!isGrid())return
    const list=$('slides'),css=getComputedStyle(list)
    const height=list.clientHeight-parseFloat(css.paddingTop)-parseFloat(css.paddingBottom)
    const width=list.clientWidth-parseFloat(css.paddingInlineStart)-parseFloat(css.paddingInlineEnd)
    const gap=parseFloat(css.columnGap)
    const label=20+(list.firstChild?parseFloat(getComputedStyle(list.firstChild).rowGap):9)
    // Fit two complete rows on a laptop, without shrinking larger shows indefinitely.
    const maxWidth=((height-parseFloat(css.rowGap))/2-label)*16/9
    const automatic=clamp(Math.ceil((width+gap)/(Math.max(1,maxWidth)+gap)),4,6)
    list.style.setProperty('--cols',$('columns').value==='auto'?automatic:$('columns').value)
  }
  new ResizeObserver(fitGrid).observe($('slides'))
  $('columns').onchange=()=>{
    fitGrid()
    try{localStorage.setItem(storageKey+'-cols',$('columns').value)}catch{}
    reveal()
  }
  $('editorView').onclick=()=>setView(false)
  $('gridView').onclick=()=>setView(true)
  setView(preference?preference==='grid':innerWidth>=941,false)
}
function slideLabel(s){
  const words=s.items.filter(t=>t.kind==='text').map(t=>t.text.trim())
  const reference=words.find(w=>/·\s*(WEB|ESV|NIV)$/.test(w))
  return s.name||reference||words[0]||s.video?.name||s.audio?.name||s.items.find(t=>t.kind==='image')?.name||
    (s.items.some(t=>t.kind==='timer')?'Countdown':'Untitled')
}
let dragFrom
function drawList(){
  const list=$('slides')
  const top=list.scrollTop,left=list.scrollLeft
  const buttons=deck.slides.map((s,i)=>{
    const el=document.createElement('button')
    el.className='slide'+(i===index?' selected':'')
    el.draggable=true
    el.setAttribute('aria-label','Slide '+(i+1))
    if(i===index)el.setAttribute('aria-current','page')
    const label=slideLabel(s)
    const symbol=s.video?'video':s.audio?'music':s.items.some(t=>t.kind==='timer')?'timer':null
    el.title=label
    el.innerHTML='<span class="num">'+(i+1)+'</span><span class="scene"></span><span class="gridOnly slideLabel">'+esc(label)+'</span>'+(symbol?'<span class="gridOnly badge">'+icon(symbol)+'</span>':'')
    paint(el.children[1],s)
    el.onclick=e=>{
      if(picking||e.shiftKey||e.metaKey||e.ctrlKey)pickSlide(i,e.shiftKey)
      else go(i)
    }
    el.oncontextmenu=e=>{
      e.preventDefault()
      if(picking)return
      if(i!==index&&(showing()||autoStart)){
        menu(el,[['monitor-play','Show slide '+(i+1),()=>go(i)],['pencil-line','Rename slide '+(i+1),()=>renameSlide(s)],['arrow-up','Move up',()=>moveSlide(i,i-1),i===0],['arrow-down','Move down',()=>moveSlide(i,i+1),i===deck.slides.length-1]],e)
      }else{
        if(i!==index)go(i)
        slideMenu(e)
      }
    }
    el.ondragstart=e=>{if(picking){e.preventDefault();return}dragFrom=i;e.dataTransfer.setData('text/plain',String(i));e.dataTransfer.effectAllowed='move'}
    el.ondragover=e=>{
      if(dragFrom==null)return
      e.preventDefault()
      el.classList.toggle('before',dragFrom>i)
      el.classList.toggle('after',dragFrom<i)
    }
    el.ondragleave=()=>el.classList.remove('before','after')
    el.ondrop=e=>{e.preventDefault();if(dragFrom!=null)moveSlide(dragFrom,i);dragFrom=null}
    el.ondragend=()=>{dragFrom=null;list.querySelectorAll('.slide').forEach(b=>b.classList.remove('before','after'))}
    return el
  })
  list.replaceChildren(...buttons)
  list.scrollTop=top
  list.scrollLeft=left
  $('count').textContent=deck.slides.length
  if(picking)showSelection()
}
function drawCue(){
  const next=nextIndex()
  $('cue').disabled=next===null
  $('nextNum').textContent=next===null?'':'Slide '+(next+1)
  if(next===null)$('cue').textContent='End of show'
  else paint($('cue'),deck.slides[next])
  $('prev').disabled=index===0&&!deck.loop
  $('next').disabled=next===null
}
function drawOrder(navigation=false){
  $('position').textContent='Slide '+(index+1)+' of '+deck.slides.length
  if(navigation&&$('slides').childElementCount===deck.slides.length){
    const previous=$('slides').querySelector('.selected')
    previous?.classList.remove('selected')
    previous?.removeAttribute('aria-current')
    const selected=$('slides').children[index]
    selected.classList.add('selected')
    selected.setAttribute('aria-current','page')
  }else drawList()
  drawCue()
}
function draw(animate=false,navigation=false){
  $('title').textContent=deck.name
  document.title=deck.name+' · PresentNow'
  $('note').value=current().notes
  $('undo').disabled=!history.length
  $('redo').disabled=!future.length
  for(const id of ['speed','transition','seconds','volume'])$(id).value=deck[id]
  $('speedRow').hidden=deck.transition==='None'
  $('loop').checked=deck.loop
  drawOrder(navigation)
  for(const screen of screens())paint(screen,current(),{edit:screen===$('stage'),active:true,animate,muted:screen!==$('stage')})
  drawTrack()
  applyVolume()
  updateBlack()
  tick()
}
