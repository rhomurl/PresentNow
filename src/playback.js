let audience=null, autoStart=0, black=false, audio=null, muted=false
let running=false, elapsed=0, started=0, trackSlide=null
const showing=()=>!!(audience&&!audience.closed)||!$('full').hidden
const timer=()=>current().items.find(t=>t.kind==='timer')
const hasTrack=()=>timer()||current().video||current().audio
const videos=()=>screens().map(s=>s.lastElementChild?.querySelector('video')).filter(Boolean)
const players=()=>[...videos(),audio].filter(Boolean)
const master=()=>videos()[0]||audio
const played=()=>elapsed+(running?(Date.now()-started)/1000:0)
function nextIndex(){
  return index+1<deck.slides.length?index+1:deck.loop?0:null
}
function go(i){
  if(i===null||i<0||i>=deck.slides.length)return
  if(i===index&&!autoStart)return
  // A slide context menu must never act on the next slide after an automatic cue.
  if($('menu').matches('[data-slide]:popover-open'))$('menu').hidePopover()
  index=i
  enter(true,true)
  save()
}
function enter(animate,navigation=false){
  for(const p of players())p.pause()
  audio=null
  running=false
  elapsed=0
  trackSlide=null
  if(autoStart)autoStart=Date.now()
  draw(animate,navigation)
  reveal()
  if((showing()||autoStart)&&hasTrack())runTrack()
}
function setPlay(){
  setIcon($('play'),autoStart?'pause':'play',autoStart?'Pause slideshow (P)':'Play slideshow (P)')
}
function pauseAuto(){
  autoStart=0
  $('progress').style.width='0%'
  setPlay()
}
function play(){
  if(autoStart){pauseAuto();pauseTrack();return}
  if(nextIndex()===null&&deck.slides.length>1)go(0)
  autoStart=Date.now()
  setPlay()
  if(hasTrack()&&!running)runTrack()
}
function applyVolume(){
  const level=muted?0:deck.volume
  for(const p of players())p.volume=level/100
  mix()
  $('volume').value=level
  $('volume').style.setProperty('--level',level+'%')
  $('percent').textContent=level+'%'
  setIcon($('mute'),level?'volume-2':'volume-x',level?'Mute all (X)':'Unmute all (X)')
}
function updateBlack(){
  $('black').classList.toggle('on',black)
  $('black').setAttribute('aria-pressed',String(black))
  $('live').textContent=black?'Black screen':audience?'Live':''
  for(const s of screens())s.classList.toggle('shutter',black&&(s!==$('stage')||!showing()))
}
function toggleBlack(){black=!black;updateBlack()}
function startPlayer(p){
  p.play().catch(e=>{
    if(e.name==='AbortError'||!running)return
    if(p===master()||p===audio){
      pauseAuto()
      pauseTrack()
      toast('Playback blocked. Press the media play button or check the file format.',6000)
    }
  })
}
function pauseTrack(){
  elapsed=played()
  running=false
  players().forEach(p=>p.pause())
  if($('trackPlay'))setIcon($('trackPlay'),'play','Start media or countdown')
}
function runTrack(){
  if(running||!hasTrack())return
  if((timer()&&elapsed>=timer().duration)||master()?.ended)resetTrack()
  running=true
  started=Date.now()
  players().forEach(startPlayer)
  if($('trackPlay'))setIcon($('trackPlay'),'pause','Pause media or countdown')
}
function resetTrack(){
  pauseTrack()
  elapsed=0
  players().forEach(p=>p.currentTime=0)
  tick()
}
function drawTrack(){
  const row=$('track'),s=current()
  row.replaceChildren()
  if(trackSlide!==s.id){
    audio?.pause()
    audio=s.audio?new Audio(pictures.get(s.audio.key)):null
    if(audio)audio.loop=s.repeat
    trackSlide=s.id
  }
  if(!hasTrack())return
  row.innerHTML='<button id="trackPlay"></button><button id="restart" title="Reset media and countdown">'+icon('rotate-ccw')+'</button><span id="trackName"></span><input type="range" min="0" max="1000" value="0" id="seek" aria-label="Seek media"><span id="timecode"></span>'
  $('trackName').textContent=s.video?.name||s.audio?.name||'Countdown'
  $('seek').hidden=!master()
  $('seek').oninput=()=>{
    const t=master().duration*$('seek').value/1000
    if(Number.isFinite(t))players().forEach(p=>p.currentTime=t)
  }
  setIcon($('trackPlay'),running?'pause':'play',running?'Pause media or countdown':'Start media or countdown')
  $('trackPlay').onclick=()=>{pauseAuto();running?pauseTrack():runTrack()}
  $('restart').onclick=()=>{pauseAuto();resetTrack()}
  if(elapsed||running){
    const t=audio?.currentTime??played()
    videos().forEach(v=>{v.currentTime=t;if(running)startPlayer(v)})
  }
}
function tick(){
  const t=timer()
  if(running&&(audio?.error||master()?.error)){
    pauseAuto()
    pauseTrack()
    toast('Media could not play. Check the file or advance to the next slide.',6000)
  }
  if(t){
    const left=clock(t.duration-played())
    for(const screen of screens()){
      const label=screen.lastElementChild?.querySelector('.time')
      if(label&&label.textContent!==left)label.textContent=left
    }
    if($('timecode'))$('timecode').textContent=left
  }
  if(current().audio||current().video){
    const player=master()
    if(player&&$('seek')){
      if(!t)$('timecode').textContent=clock(Math.floor(player.currentTime))
      if(player.duration)$('seek').value=player.currentTime/player.duration*1000
      if(running&&current().video)for(const copy of videos().slice(1)){
        if(copy.readyState>=2&&Math.abs(copy.currentTime-player.currentTime)>.24)copy.currentTime=player.currentTime
      }
    }
  }
  const mediaDone=(!audio||audio.ended)&&(!current().video||master()?.ended)
  const done=(!t||played()>=t.duration)&&mediaDone
  if(running&&done)pauseTrack()
  if(autoStart){
    const advance=t?played()/t.duration:(Date.now()-autoStart)/(deck.seconds*1000)
    $('progress').style.width=Math.min(100,advance*100)+'%'
    if(advance>=1&&(current().repeat||mediaDone)){
      if(nextIndex()===null){pauseAuto();return}
      go(nextIndex())
    }
  }
}
function attachScreen(root){
  const scene=document.createElement('div')
  scene.className='scene'
  root.replaceChildren(scene)
  paint(scene,current(),{active:true})
  updateBlack()
  tick()
  if(running){
    const v=scene.querySelector('video')
    if(v){v.currentTime=master().currentTime;startPlayer(v)}
  }else if(hasTrack())runTrack()
}
function stopOutput(){
  if(audience&&!audience.closed)audience.close()
  audience=null
  pauseAuto()
  pauseTrack()
  black=false
  updateBlack()
  $('present').classList.remove('live')
  $('present').innerHTML=icon('monitor-play')+'Present'
}
function present(){
  if(audience&&!audience.closed){stopOutput();return}
  audience=window.open('','_blank','popup=yes,width=1152,height=648')
  if(!audience){toast('Allow pop-ups for PresentNow, then click Present again.',6000);return}
  const doc=audience.document
  doc.title='PresentNow — Audience'
  doc.head.append(document.querySelector('style').cloneNode(true))
  doc.body.className='output'
  doc.ondblclick=()=>toggleFullscreen(doc)
  doc.onkeydown=shortcuts
  $('present').classList.add('live')
  $('present').innerHTML=icon('square')+'End show'
  attachScreen(doc.body)
  toast('Move the audience window to your display. Double-click it for full screen.',6500)
}
async function toggleFullscreen(doc){
  try{
    if(doc.fullscreenElement)await doc.exitFullscreen()
    else await doc.documentElement.requestFullscreen()
  }catch{toast('Full screen unavailable. Use the browser’s full screen command.')}
}
function exitPreview(){
  $('full').hidden=true
  $('full').replaceChildren()
  if(document.fullscreenElement)document.exitFullscreen()
  if(!audience){pauseAuto();pauseTrack();black=false;updateBlack()}
}
function preview(){
  if(!$('full').hidden){exitPreview();return}
  $('full').hidden=false
  attachScreen($('full'))
  toggleFullscreen(document)
}
function shortcuts(e){
  if(e.defaultPrevented||e.isComposing||e.altKey||e.target.isContentEditable||
    ['TEXTAREA','SELECT'].includes(e.target.tagName)||
    (e.target.tagName==='INPUT'&&!['range','checkbox'].includes(e.target.type)))return
  const key=e.key.toLowerCase()
  if(picking&&!modal.open&&e.currentTarget===document){
    if(key==='escape')return finishSelection()
    if((e.metaKey||e.ctrlKey)&&['a','d'].includes(key)){
      e.preventDefault()
      $(key==='a'?'pickAll':'batchCopy').click()
      return
    }
    if(key==='backspace'||key==='delete'){e.preventDefault();$('batchDelete').click();return}
  }
  if(e.target.tagName==='INPUT'&&['arrowleft','arrowright','arrowup','arrowdown','home','end','pageup','pagedown',' '].includes(key))return
  const pad=e.shiftKey&&/^Digit[1-3]$/.test(e.code)?8+Number(e.code.at(-1)):
    !e.shiftKey&&/^[1-9]$/.test(key)?Number(key)-1:-1
  if(!e.metaKey&&!e.ctrlKey&&(!modal.open||$('songs')||$('assignments'))&&
    (/^[0mx.,+=-]$/.test(key)||effects[pad])){
    e.preventDefault()
    if(e.repeat&&!['+','=','-'].includes(key))return
    if(key==='0')stopEffects()
    else if(key==='m')toggleMusic()
    else if(key==='x')$('mute').click()
    else if(key===','||key==='.')selectMusic(board.selected+(key===','?-1:1))
    else if(['+','=','-'].includes(key)){
      deck.volume=clamp(deck.volume+(key==='-'?-5:5),0,100)
      applyVolume()
      save()
    }else trigger(pad)
    return
  }
  if(modal.open||$('menu').matches(':popover-open'))return
  if(e.repeat&&['b','p','f','g','/','?'].includes(key)){e.preventDefault();return}
  if(e.ctrlKey||e.metaKey){
    if(key==='z')undo(e.shiftKey)
    else if(key==='d')duplicate()
    else if(key==='s')backup()
    else return
  }else if(key===' '&&e.target.tagName==='BUTTON'&&e.target.matches(':focus-visible'))return
  else if(['arrowright','arrowdown','pagedown',' '].includes(key))go(nextIndex())
  else if(['arrowleft','arrowup','pageup'].includes(key))go(index?index-1:deck.loop?deck.slides.length-1:null)
  else if(key==='home')go(0)
  else if(key==='end')go(deck.slides.length-1)
  else if(key==='b')toggleBlack()
  else if(key==='g'&&$('full').hidden)setView(!isGrid())
  else if(key==='/'&&e.currentTarget===document&&$('full').hidden)verses()
  else if(key==='?'&&e.currentTarget===document&&$('full').hidden)help()
  else if(key==='p')play()
  else if(key==='f')e.currentTarget===audience?.document?toggleFullscreen(audience.document):preview()
  else if(key==='escape'&&!$('full').hidden)exitPreview()
  else return
  e.preventDefault()
}
