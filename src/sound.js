// Music and one-shot players live outside the slide lifecycle and the undo stack.
// Generate short tones locally. Users can assign their own clips to the pads.
const availablePads=['Ping','Double ping','Chime','Buzz','Rise','Fall','Pop','Tick','Bell','High','Low','Pulse']
  .map((name,i)=>({key:'tone-'+i,name}))
const builtInSounds=new Set(availablePads.map(p=>p.key))
function tone(i){
  const rate=22050,n=11025,bytes=new ArrayBuffer(44+2*n),view=new DataView(bytes)
  const str=(pos,s)=>[...s].forEach((c,j)=>view.setUint8(pos+j,c.charCodeAt(0)))
  const u32=(pos,v)=>view.setUint32(pos,v,true),u16=(pos,v)=>view.setUint16(pos,v,true)
  str(0,'RIFF');u32(4,36+2*n);str(8,'WAVEfmt ');u32(16,16);u16(20,1);u16(22,1)
  u32(24,rate);u32(28,rate*2);u16(32,2);u16(34,16);str(36,'data');u32(40,2*n)
  const f=[720,900,540,105,350,920,300,1200,660,1100,180,450][i]
  for(let j=0;j<n;j++){
    const t=j/rate,beat=i===1?.25:i===11?.125:.5,u=t%beat
    const phase=2*Math.PI*(f*u+(i===4?560:i===5?-560:i===6?-280:0)*u*u)
    let v=Math.sin(phase)
    if(i===2||i===8)v+=.42*Math.sin(phase*1.5)
    if(i===3)v=Math.tanh(4*v)
    const decay=i===7?100:i===6?45:i===1||i===11?24:8
    view.setInt16(44+j*2,12000*v*Math.exp(-decay*u)*Math.min(1,u*400,(beat-u)*200),true)
  }
  return new Blob([bytes],{type:'audio/wav'})
}
availablePads.forEach(({key},i)=>register(key,tone(i)))
function initialBoard(){
  return {music:[],pads:[...availablePads],musicLevel:55,fxLevel:75,
    loop:false,trackLoop:false,selected:0}
}
let board=initialBoard()
const music=$('musicPlayer')
const effects=[]
function decodeBoard(raw,keys){
  if(!raw)return initialBoard()
  const item=m=>{
    if(!builtInSounds.has(m.key)&&(!keys.has(m.key)||themes.includes(m.key)))throw Error('Missing audio')
    const duration=clamp(m.duration,0,86400)
    return {key:m.key,name:String(m.name).slice(0,200),...(duration?{duration}:{})}
  }
  if(raw.pads.length!==availablePads.length)throw Error('Invalid pads')
  const pads=raw.pads.map(item),tracks=raw.music.map(item)
  return {music:tracks,pads,loop:!!raw.loop,trackLoop:!!raw.trackLoop,
    selected:Math.round(clamp(raw.selected,0,Math.max(0,tracks.length-1))),
    musicLevel:clamp(raw.musicLevel,0,100),fxLevel:clamp(raw.fxLevel,0,100)}
}
function soundTab(audioOn){
  $('soundTab').setAttribute('aria-pressed',audioOn)
  $('showTab').setAttribute('aria-pressed',!audioOn)
  $('showPanel').hidden=audioOn
  $('soundPanel').hidden=!audioOn
  if(audioOn)revealTrack()
}
function mix(){
  const level=muted?0:deck.volume/100
  music.volume=level*board.musicLevel/100
  for(const fx of effects)fx.volume=level*board.fxLevel/100
  for(const channel of ['music','fx']){
    const value=board[channel+'Level']
    $(channel+'Level').value=value
    $(channel+'Percent').textContent=value+'%'
    $(channel+'Level').style.setProperty('--level',value+'%')
  }
}
function playSound(player){
  player.play().catch(error=>{
    if(error.name!=='AbortError')toast('Audio unavailable. Try playing a local MP3 or WAV file.')
  })
}
function stopEffects(){
  effects.forEach(p=>{p.pause();p.currentTime=0})
}
function trigger(i){
  const fx=effects[i]
  fx.currentTime=0
  playSound(fx)
}
// Keep custom hotkeys intact and expose displaced originals as extra buttons.
function visiblePads(){
  return [...board.pads,...availablePads.filter(t=>!board.pads.some(p=>p.key===t.key))]
}
function drawPads(){
  stopEffects()
  effects.length=0
  $('pads').replaceChildren()
  $('fxPlayers').replaceChildren()
  visiblePads().forEach(({name,key},i)=>{
    const b=document.createElement('button')
    const shortcut=i<board.pads.length?padShortcut(i):''
    b.innerHTML=(shortcut?'<kbd>'+shortcut+'</kbd>':'')+'<span>'+esc(name)+'</span>'
    b.title=shortcut?name+' ('+shortcut+')':name
    if(shortcut)b.setAttribute('aria-keyshortcuts',shortcut.replace('⇧','Shift+'))
    b.onclick=()=>trigger(i)
    const fx=new Audio(pictures.get(key))
    fx.preload='auto'
    fx.onplay=()=>b.classList.add('playing')
    fx.onpause=fx.onended=()=>b.classList.remove('playing')
    effects.push(fx)
    $('pads').append(b)
    $('fxPlayers').append(fx)
  })
  mix()
}
function padShortcut(i){
  return i<9?String(i+1):'⇧'+(i-8)
}
function revealTrack(){
  const list=$('playlist'),active=list.children[board.selected]
  if(!active||!list.clientHeight)return
  const bottom=active.offsetTop+active.offsetHeight
  if(active.offsetTop<list.scrollTop)list.scrollTop=active.offsetTop
  else if(bottom>list.scrollTop+list.clientHeight)list.scrollTop=bottom-list.clientHeight
}
function drawPlaylist(){
  const list=$('playlist')
  $('songCount').textContent=board.music.length
  list.replaceChildren()
  if(!board.music.length){
    const empty=document.createElement('button')
    empty.innerHTML=icon('plus')+'Add music files'
    empty.onclick=()=>importAudio()
    list.append(empty)
  }
  board.music.forEach((track,i)=>{
    const row=document.createElement('button')
    row.title=track.name
    row.className='songRow'
    row.innerHTML='<span class="songIcon">'+icon('play')+'</span><span class="songName">'+esc(track.name)+'</span><small>'+(track.duration?clock(Math.round(track.duration)):'')+'</small>'
    row.onclick=()=>i===board.selected?toggleMusic():selectMusic(i)
    list.append(row)
  })
  musicStatus()
  revealTrack()
}
function musicStatus(){
  const track=board.music[board.selected]
  $('trackTitle').textContent=track?.name||'Add music…'
  $('trackTitle').title=track?.name||'Add music'
  music.loop=board.trackLoop
  const repeatLabel=board.trackLoop?'Repeat current track':board.loop?'Repeat playlist':'Repeat off'
  setIcon($('musicLoop'),board.trackLoop?'repeat-1':'repeat',repeatLabel)
  $('musicLoop').setAttribute('aria-pressed',board.loop||board.trackLoop)
  $('soundTab').classList.toggle('sounding',!music.paused)
  setIcon($('musicPlay'),music.paused?'play':'pause',music.paused?'Play music (M)':'Pause music (M)')
  for(const id of ['musicBack','musicNext','musicPlay','musicLoop'])$(id).disabled=!track
  const old=$('playlist').querySelector('[aria-current]')
  if(old){
    old.removeAttribute('aria-current')
    old.firstElementChild.innerHTML=icon('play')
  }
  const active=$('playlist').children[board.selected]
  if(active&&track){
    active.setAttribute('aria-current','true')
    active.firstElementChild.innerHTML=icon(music.paused?'play':'pause')
    if(old!==active)revealTrack()
  }
  if($('songs'))[...$('songs').children].forEach((row,i)=>{
    if(!board.music[i])return
    const playing=i===board.selected&&!music.paused
    row.classList.toggle('active',i===board.selected)
    row.firstChild.innerHTML=icon(playing?'pause':'play')+'<span>'+esc(board.music[i].name)+'</span>'
  })
}
function musicPosition(){
  const ready=Number.isFinite(music.duration)&&music.duration>0
  $('musicSeek').disabled=!ready
  $('musicSeek').value=ready?1000*music.currentTime/music.duration:0
  $("musicSeek").style.setProperty("--level",$("musicSeek").value/10+"%")
  $('musicTime').textContent=clock(Math.floor(music.currentTime||0))+' / '+clock(ready?Math.floor(music.duration):0)
}
function cueMusic(start=false){
  music.pause()
  const track=board.music[board.selected]
  if(track)music.src=pictures.get(track.key)
  else{music.removeAttribute('src');music.load()}
  musicPosition()
  musicStatus()
  if(start&&track)playSound(music)
}
function selectMusic(i){
  if(!board.music.length)return
  board.selected=(i+board.music.length)%board.music.length
  cueMusic(true)
  save()
}
function toggleMusic(){
  if(!board.music.length){toast('Use + beside Music to add a track.');return}
  if(music.paused)playSound(music)
  else music.pause()
}
function checkAudio(file){
  return new Promise((resolve,reject)=>{
    const player=new Audio(),url=URL.createObjectURL(file)
    const timeout=setTimeout(()=>finish(false),12000)
    function finish(ok){
      clearTimeout(timeout)
      player.onloadedmetadata=player.onerror=null
      URL.revokeObjectURL(url)
      if(ok&&Number.isFinite(player.duration)&&player.duration>0)resolve(player.duration)
      else reject(Error('Unsupported audio'))
    }
    player.onloadedmetadata=()=>finish(true)
    player.onerror=()=>finish(false)
    player.preload='metadata'
    player.src=url
  })
}
function importAudio(slot){
  const picker=document.createElement('input'),target=board
  picker.type='file'
  picker.accept='audio/*'
  picker.multiple=slot===undefined
  picker.onchange=async()=>{
    const added=[],skipped=[]
    for(const file of picker.files){
      try{
        const duration=await checkAudio(file)
        if(board!==target)return
        const key=uid()
        register(key,file.type.startsWith('audio/')?file:file.slice(0,file.size,'audio/mpeg'))
        added.push({key,name:file.name.replace(/\.[^.]+$/,'')||file.name,duration})
      }catch{skipped.push(file.name)}
    }
    if(added.length){
      if(slot===undefined){
        const firstImport=board.music.every(m=>builtInSounds.has(m.key))&&music.paused
        const start=board.music.length
        board.music.push(...added)
        if(firstImport){board.selected=start;cueMusic()}
        if($('songs'))drawSongs()
        else drawPlaylist()
      }else{
        board.pads[slot]=added[0]
        drawPads()
        if($('assignments'))drawAssignments()
      }
      save()
    }
    const notice=$('importError')
    const message=skipped.length?'Could not load '+skipped.join(', ')+'. Try MP3 or WAV.':''
    if(notice)notice.textContent=message
    else if(message)toast(message)
  }
  picker.click()
}
function drawSongs(){
  $('songs').replaceChildren()
  board.music.forEach((track,i)=>{
    const row=document.createElement('div')
    row.innerHTML='<button class="pick"></button><button title="Move up">'+icon('arrow-up')+'</button><button title="Move down">'+icon('arrow-down')+'</button><button title="Remove from library">'+icon('trash-2')+'</button>'
    const [pick,up,down,remove]=row.children
    pick.title=track.name
    pick.onclick=()=>i===board.selected?toggleMusic():selectMusic(i)
    function change(to){
      const active=board.music[board.selected]
      board.music.splice(i,1)
      if(to!==undefined)board.music.splice(to,0,track)
      board.selected=board.music.indexOf(active)
      if(board.selected===-1){
        board.selected=Math.max(0,Math.min(i,board.music.length-1))
        cueMusic()
      }
      drawSongs()
      save()
    }
    up.disabled=!i
    down.disabled=i===board.music.length-1
    up.onclick=()=>change(i-1)
    down.onclick=()=>change(i+1)
    remove.onclick=()=>change()
    $('songs').append(row)
  })
  drawPlaylist()
}
function library(){
  dialog('Music library',`
    <button class="outline" id="importSongs">${icon('plus')}Add music files</button>
    <p id="importError" class="bad" role="status"></p>
    <div id="songs"></div>
    <p>Music continues across slides. Repeat cycles through off, playlist and current track.</p>
    <p>Track files are included in your presentation backup.</p>`,null,null,null,true)
  $('importSongs').onclick=()=>importAudio()
  drawSongs()
}
function drawAssignments(){
  $('assignments').replaceChildren()
  board.pads.forEach((pad,i)=>{
    const row=document.createElement('div')
    row.innerHTML='<kbd>'+padShortcut(i)+'</kbd><button class="pick">'+icon('play')+'<span>'+esc(pad.name)+'</span></button><button title="Replace">'+icon('upload')+'</button><button title="Restore '+availablePads[i].name+'">'+icon('rotate-ccw')+'</button>'
    const [,play,replace,restore]=row.children
    play.onclick=()=>trigger(i)
    replace.onclick=()=>importAudio(i)
    restore.disabled=pad.key===availablePads[i].key
    restore.onclick=()=>{
      board.pads[i]=availablePads[i]
      drawPads()
      drawAssignments()
      save()
    }
    $('assignments').append(row)
  })
}
function assignments(){
  dialog('Sound effects',`
    <p>Use the upload button to replace any pad with your own clip. The reset button restores the original sound.</p>
    <p id="importError" class="bad" role="status"></p>
    <div id="assignments"></div>
    <button id="stopAll" class="outline">${icon('square')}Stop effects <kbd>0</kbd></button>`,null,null,null,true)
  $('stopAll').onclick=stopEffects
  drawAssignments()
}
function initAudio(){
  $('showTab').onclick=()=>soundTab(false)
  $('soundTab').onclick=()=>soundTab(true)
  $('library').onclick=library
  $('addMusic').onclick=()=>importAudio()
  $('musicPlay').onclick=toggleMusic
  $('musicNext').onclick=()=>selectMusic(board.selected+1)
  $('musicBack').onclick=()=>selectMusic(board.selected-1)
  $('musicLoop').onclick=()=>{
    const wasLooping=board.loop
    board.loop=!board.loop&&!board.trackLoop
    board.trackLoop=wasLooping
    musicStatus()
    save()
  }
  $('musicSeek').oninput=()=>{if(music.duration)music.currentTime=music.duration*$('musicSeek').value/1000}
  music.onplay=music.onpause=musicStatus
  music.ontimeupdate=musicPosition
  music.onloadedmetadata=()=>{
    musicPosition()
    const track=board.music[board.selected]
    if(track&&!track.duration&&Number.isFinite(music.duration)){
      track.duration=music.duration
      drawPlaylist()
    }
  }
  music.onended=()=>{
    if(board.selected+1<board.music.length||board.loop)selectMusic(board.selected+1)
    else{board.selected=0;cueMusic();save()}
  }
  for(const id of ['musicLevel','fxLevel']){
    $(id).oninput=()=>{board[id]=+$(id).value;mix()}
    $(id).onchange=save
  }
  $('editPads').onclick=assignments
  $('stopPads').onclick=stopEffects
  drawPads()
  drawPlaylist()
  cueMusic()
}
