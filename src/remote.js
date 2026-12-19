// Optional local companion. Normal offline shows make no requests.
let remote=null
async function bridgeRequest(path,data){
  const response=await fetch('http://127.0.0.1:43170/'+path,{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),
    cache:'no-store',credentials:'omit',redirect:'error',
    ...(path==='stop'?{keepalive:true}:{signal:AbortSignal.timeout(4500)})
  })
  if(!response.ok)throw Error('Helper disconnected')
  return response.json()
}
function phoneState(){
  const label=t=>String(t).slice(0,76)
  return {
    busy:modal.open&&!$('phonePanel'),live:showing(),black,index,next:nextIndex(),prev:index>0||deck.loop,
    auto:!!autoStart,track:!!hasTrack(),running,time:$('timecode')?.textContent||'',
    ids:previewIds(),dynamic:!!(current().video||timer()),slides:deck.slides.map(s=>label(slideLabel(s))),
    songs:board.music.map(t=>label(t.name)),pads:visiblePads().map(t=>label(t.name)),
    song:board.selected,playing:!music.paused,volume:deck.volume,muted:muted||!deck.volume
  }
}
function phoneAction(action){
  if(modal.open&&!$('phonePanel'))return false
  const [key,value]=action.split(':'),i=Number(value)
  const buttons={prev:'prev',next:'next',auto:'play',music:'musicPlay',mute:'mute',black:'black',
    track:'trackPlay',reset:'restart'}
  if(Object.hasOwn(buttons,key)){
    const btn=$(buttons[key])
    if(!btn||btn.disabled)return false
    btn.click()
  }else if(key==='up'||key==='down'){
    deck.volume=clamp(deck.volume+(key==='up'?5:-5),0,100)
    applyVolume()
    save()
  }else if(key==='song'&&board.music[i])selectMusic(i)
  else if(key==='slide'&&deck.slides[i])go(i)
  else if(key==='fx'&&effects[i])trigger(i)
  else if(key==='stop')stopEffects()
  else return false
  return true
}
async function disconnectPhone(){
  if(!remote)return
  const {key}=remote
  remote=null
  $('phone').classList.remove('paired','pairing')
  $('phone').title='Phone remote'
  try{await bridgeRequest('stop',{key})}catch{}
}
async function listenPhone(link){
  let ack,accepted
  try{
    while(remote===link){
      const message=await bridgeRequest('poll',{key:link.key,ack,accepted,state:phoneState()})
      if(remote!==link)return
      if(message.paired&&!link.paired){
        link.paired=true; previewLoop(link)
        $('phone').classList.replace('pairing','paired')
        $('phone').title='Phone paired · Manage remote'
        if(modal.open&&$('phonePanel'))modal.close()
        toast('Phone paired. Use the phone icon to disconnect.')
      }
      ack=message.seq
      accepted=(!message.slideId||previewIds()[Number(message.action.split(':')[1])]===message.slideId)&&!!message.action&&Date.now()<message.expires&&phoneAction(message.action)
    }
  }catch{
    if(remote!==link)return
    disconnectPhone()
    if(modal.open&&$('phonePanel'))modal.close()
    toast('Phone remote disconnected. Continue on this Mac or pair again.',6000)
  }
}
function phoneDialog(){
  dialog('Phone remote','<div id="phonePanel"></div>',null,null,null,true)
  const panel=$('phonePanel')
  function show(){
    if(!remote){
      panel.innerHTML='<p>On this Mac, open <b>Phone Remote.command</b> in your PresentNow folder and leave its Terminal window open.</p><p>Connect both devices to the same trusted Wi-Fi or hotspot. Pairing shares slide previews, titles, track names and playback controls over unencrypted local Wi-Fi. Keep your code private.</p><button class="primary" id="pairPhone">Pair phone</button><p class="bad" id="phoneError" role="status"></p>'
      $('pairPhone').onclick=()=>start()
      return
    }
    const r=remote
    panel.innerHTML=(r.paired?
      '<p>One phone is paired. Disconnect it to revoke control or switch phones.</p>':
      '<p>Scan with your phone camera, or open the address in your browser and enter the code.</p>'+
      (r.qr?'<img id="phoneQR" alt="Scan to pair phone">':'')+
      '<div class="phoneAddress">'+esc(r.url)+'</div><div class="phonePin">'+esc(r.pin.slice(0,4)+' '+r.pin.slice(4))+'</div>'+
      (r.ips.length>1?'<label>Mac network address <select id="phoneIP">'+options(r.ips,r.ip)+'</select></label>':'')+
      '<p>Keep this code private. If the connection fails, try a personal hotspot or check the Mac firewall prompt.</p>')+
      '<p><button id="unpair" class="outline danger">'+(r.paired?'Disconnect phone':'Cancel pairing')+'</button></p>'
    if($('phoneQR'))$('phoneQR').src='data:image/png;base64,'+r.qr
    if($('phoneIP'))$('phoneIP').onchange=async e=>{
      const ip=e.target.value
      panel.innerHTML=''
      await disconnectPhone()
      show()
      start(ip)
    }
    $('unpair').onclick=()=>{disconnectPhone();modal.close()}
  }
  async function start(ip){
    const button=$('pairPhone')
    if(!button||remote||!modal.open)return
    button.disabled=true
    button.textContent='Connecting…'
    let result
    try{result=await bridgeRequest('start',{ip})}catch{
      result={error:'Open Phone Remote.command, allow local network access if prompted, then try again.'}
    }
    if(!modal.open||panel!==$('phonePanel')){
      if(result.key)bridgeRequest('stop',{key:result.key}).catch(()=>{})
      return
    }
    if(result.error){
      $('phoneError').textContent=result.error
      button.disabled=false
      button.textContent='Try again'
      return
    }
    remote=result
    $('phone').classList.add('pairing')
    show()
    listenPhone(remote)
  }
  modal.addEventListener('close',()=>{if(remote&&!remote.paired)disconnectPhone()},{once:true})
  show()
}
