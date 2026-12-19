async function init(){
  document.querySelectorAll('[data-i]').forEach(el=>{
    if(el.tagName==='BUTTON')setIcon(el,el.dataset.i,el.title)
    else el.outerHTML=icon(el.dataset.i)
  })
  $('speed').innerHTML=[200,300,500,750,1000,1500,2000].map(ms=>'<option value="'+ms+'">'+(ms/1000)+' s</option>').join('')
  await restore()
  initAudio()
  initViews()
  initSelection()
  const actions={
    file:fileMenu,undo:()=>undo(),redo:()=>undo(true),help,present,phone:phoneDialog,slideMenu:()=>slideMenu(),
    add:()=>insert(slide()),text:()=>editItem(),media:mediaDialog,verse:verses,timer:editTimer,background,
    duplicate,delete:removeSlide,expand:preview,play,styles:slideStyles,
    prev:()=>go(index?index-1:deck.slides.length-1),next:()=>go(nextIndex()),cue:()=>go(nextIndex()),
    black:toggleBlack,collapse:()=>$('notes').classList.toggle('compact'),
    options:()=>$('right').classList.toggle('shown'),closeOptions:()=>$('right').classList.remove('shown'),
    mute:()=>{if(!deck.volume){deck.volume=80;muted=false;save()}else muted=!muted;applyVolume()}
  }
  for(const [id,fn] of Object.entries(actions))$(id).onclick=fn
  for(const id of ['transition','speed','loop','seconds']){
    $(id).onchange=()=>{
      remember()
      deck[id]=id==='loop'?$(id).checked:id==='seconds'?Math.round(clamp($(id).value,1,3600)):id==='speed'?+$(id).value:$(id).value
      $('speedRow').hidden=deck.transition==='None'
      $('seconds').value=deck.seconds
      drawCue()
      save()
    }
  }
  $('volume').oninput=()=>{muted=false;deck.volume=+$('volume').value;applyVolume()}
  $('volume').onchange=save
  let noteChanged=false
  $('note').onfocus=()=>noteChanged=false
  $('note').oninput=()=>{
    if(!noteChanged)remember()
    noteChanged=true
    current().notes=$('note').value
    save()
  }
  document.onkeydown=shortcuts
  modal.onkeydown=e=>{
    if(e.key==='Enter'&&$('pasteBox')?.contains(e.target)){
      if(e.target.id==='pasteRef'){e.preventDefault();$('pasteText').focus()}
      return
    }
    if(e.key==='Enter'&&$('submit')&&(e.target.tagName==='INPUT'||e.ctrlKey||e.metaKey)){
      e.preventDefault()
      $('submit').click()
    }
  }
  $('full').ondblclick=exitPreview
  document.onfullscreenchange=()=>{if(!document.fullscreenElement&&!$('full').hidden)exitPreview()}
  window.onbeforeunload=e=>{if(pending||failed){e.preventDefault();e.returnValue=true}}
  window.onpagehide=()=>{disconnectPhone();if(audience&&!audience.closed)audience.close()}
  setInterval(()=>{if(audience?.closed)stopOutput();tick()},120)
  draw()
  setPlay()
  reveal()
}
init().catch(e=>{console.error(e);toast('Could not start. Open this file in an up-to-date version of Chrome.',60000)})
