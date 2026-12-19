const modal=$('modal')
function dialog(title,body,action,submit,remove,keepPlaying=false){
  if(!keepPlaying)pauseAuto()
  modal.innerHTML='<div class="row top"><h3 id="dialogTitle">'+esc(title)+'</h3><button id="dismiss" title="Close">'+icon('x')+'</button></div>'+body+
    '<footer>'+(remove?'<button id="removeItem" class="danger">'+icon('trash-2')+'Remove</button><div class="spacer"></div>':'')+
    (action?'<button id="cancel">Cancel</button><button class="primary" id="submit">'+action+'</button>':'')+'</footer>'
  modal.setAttribute('aria-labelledby','dialogTitle')
  $('dismiss').onclick=()=>modal.close()
  if(remove)$('removeItem').onclick=()=>{modal.close();remove()}
  if(action){
    $('cancel').onclick=()=>modal.close()
    $('submit').onclick=()=>{if(submit()!==false)modal.close()}
  }
  if(!modal.open)modal.showModal()
}
function menu(anchor,items,event){
  const node=$('menu')
  node.toggleAttribute('data-slide',anchor===$('slideMenu')||anchor.classList.contains('slide'))
  node.replaceChildren()
  for(const [glyph,label,fn,disabled] of items){
    const b=document.createElement('button')
    b.innerHTML=icon(glyph)+esc(label)
    b.disabled=!!disabled
    b.onclick=()=>{node.hidePopover();fn()}
    node.append(b)
  }
  node.showPopover()
  const rect=anchor.getBoundingClientRect()
  node.style.left=clamp(event?.clientX??rect.left,6,innerWidth-node.offsetWidth-6)+'px'
  node.style.top=clamp(event?.clientY??rect.bottom+6,6,innerHeight-node.offsetHeight-6)+'px'
}
function options(values,selected){
  return values.map(v=>'<option '+(v===selected?'selected':'')+'>'+esc(v)+'</option>').join('')
}
function chooseFile(accept,fn){
  const input=document.createElement('input')
  input.type='file'
  input.accept=accept
  input.onchange=()=>{if(input.files[0])fn(input.files[0])}
  input.click()
}
function confirmReplace(next,load=()=>{},replaceSound=false){
  dialog('Switch presentation?','<p>This replaces the locally saved show'+(replaceSound?', music library and sound effects':'')+'. Export a backup first to keep a separate copy.</p><p><button id="exportFirst" class="outline">'+icon('download')+'Export current show</button></p>','Continue',()=>{
    stopOutput()
    load()
    commit(()=>{deck=next;index=0},true)
  })
  $('exportFirst').onclick=backup
}
function fileMenu(){
  menu($('file'),[
    ['pencil-line','Rename',()=>{
      dialog('Rename presentation','<label class="field">Name<input id="nameInput" maxlength="120"></label>','Rename',()=>{
        const name=$('nameInput').value.trim()
        if(!name)return false
        commit(()=>deck.name=name)
      })
      $('nameInput').value=deck.name
      $('nameInput').select()
    }],
    ['list-checks','Check show',checkShow],
    ['upload','Import PDF or PPTX',importDocument],
    ['smartphone','Phone remote',phoneDialog],
    ['download','Export PDF or PPTX',exportSlides],
    ['download','Export backup',backup],
    ['folder-open','Open backup',()=>chooseFile('.presentnow',openBackup)],
    ['file-plus-2','New presentation',()=>confirmReplace(freshDeck(true))],
    ['list-restart','Restore starter slides',()=>confirmReplace(freshDeck())],
    ['circle-help','Shortcuts and help',help]
  ])
}
function slideMenu(event){
  menu($('slideMenu'),[
    ['plus','Add slide',()=>insert(slide())],
    ['list-checks','Select multiple slides',()=>startSelection()],
    ['upload','Import PDF or PPTX',importDocument],
    ['pencil-line','Rename slide',()=>renameSlide(current())],
    ['copy','Duplicate',duplicate],
    ['arrow-up','Move up',()=>moveSlide(index,index-1),index===0],
    ['arrow-down','Move down',()=>moveSlide(index,index+1),index===deck.slides.length-1],
    ['layers','Edit layers',layers,!current().items.length],
    ['trash-2','Delete slide',removeSlide]
  ],event)
}
// Keeps playing and leaves the screens alone, so the live slide can be renamed mid-show.
function renameSlide(s){
  dialog('Rename slide','<label class="field">Name<input id="nameInput" maxlength="120"></label>','Rename',()=>{
    const name=$('nameInput').value.trim()
    if(name===(s.name||''))return
    remember()
    s.name=name
    drawOrder()
    save()
  },null,true)
  $('nameInput').placeholder=slideLabel({...s,name:''})
  $('nameInput').value=s.name||''
  $('nameInput').select()
}
function layers(){
  dialog('Edit layers',current().items.map((item,i)=>'<p><button class="outline" id="layer'+i+'">'+esc((item.name||item.text||'Countdown').slice(0,34))+'</button></p>').join(''))
  current().items.forEach((item,i)=>$('layer'+i).onclick=()=>editItem(item,i))
}
function help(){
  dialog('PresentNow shortcuts',`
    <p>Choose <b>Present</b> to open the audience window. Move it onto your extended display, then double-click inside to fill the screen. Capture that window in OBS. Keep this editor open.</p>
    <p>Click a text box or image to edit it. Drag to move it. Reorder slides by dragging their thumbnails. Use the title menu for backups.</p>
    <p>Play advances slides automatically. Timers start on entry during a show. Slides wait for the countdown and non-repeating media to finish. Use Audio for a continuous music playlist and sound effects. Use Media for audio that ends with the slide. Shortcuts work when a PresentNow window has focus.</p>
    ${[['Switch grid and editor','G'],['Play or pause music','M'],['Previous / next track',', / .'],['Trigger sound effect','1 – 9 / Shift + 1 – 3'],['Stop all effects','0'],['Mute or unmute all audio','X'],['Master volume','− / +'],['Bible search','/'],['Keyboard shortcuts','?'],['Next slide','→ / Space'],['Previous slide','←'],['Black screen','B'],['Full screen preview','F'],['Play or pause slideshow','P'],['Duplicate slide','⌘ / Ctrl + D'],['Undo / Redo','⌘ / Ctrl + Z / Shift Z'],['Export backup','⌘ / Ctrl + S']].map(([a,b])=>'<div class="row">'+a+'<div class="spacer"></div><kbd>'+b+'</kbd></div>').join('')}
    <p>PresentNow · World English Bible, Protestant Edition, eBible.org. Public domain.</p>
    <details><summary>Licenses and credits</summary><pre>${esc(bundle.licenses)}</pre></details>`)
}
function editItem(item=textBox(),j=-1){
  const draft=structuredClone(item)
  const timer=item.kind==='timer',image=item.kind==='image',editing=j!==-1
  if(!image&&!editing)draft.color=lightBackground(current().bg)&&!current().video?'#242121':'#ffffff'
  const remove=editing?()=>commit(()=>current().items.splice(j,1),timer):null
  dialog((editing?'Edit ':'Add ')+(timer?'countdown':image?'image':'text'),`
    <div class="scene" id="sample"></div>
    ${timer?`<div class="row"><label>Minutes <input id="mins" type="number" min="0" max="1439" value="${Math.floor(item.duration/60)}"></label><label>Seconds <input id="secs" type="number" min="0" max="59" value="${item.duration%60}"></label></div>`:image?'':'<textarea id="words" aria-label="Text" placeholder="Type your text…" rows="3"></textarea>'}
    ${image?'':`<div class="row"><select id="font" aria-label="Font">${options(fonts,item.font)}</select>
    <input type="number" min="10" max="250" id="size" aria-label="Font size" value="${item.size}"></div>
    <div class="row">
    <button title="Bold" id="bold">${icon('bold')}</button><button title="Italic" id="italic">${icon('italic')}</button><div class="spacer"></div>
    ${['left','center','right'].map(a=>'<button title="Align '+a+'" id="align-'+a+'">'+icon('align-'+a)+'</button>').join('')}</div>
    <div class="row"><label for="color">Text</label><input type="color" id="color" value="${draft.color}"><div class="spacer"></div>
    <label for="filled">Background</label><input type="checkbox" id="filled" ${item.fill?'checked':''}><input type="color" id="fill" aria-label="Text background color" value="${item.fill||'#ffffff'}"></div>`}
    <div class="row"><label for="width">Width</label><input type="range" id="width" min="5" max="100" value="${item.w}"></div>
    <p id="fit" class="bad" hidden>Text goes beyond the slide. Reduce its size or move it to the center.</p>
    <div class="row"><button id="center">Center on slide</button><div class="spacer"></div><button id="front">Bring to front</button></div>`,
    editing?'Apply':'Add',()=>{
      update()
      if(!image&&!timer&&!draft.text.trim())return false
      commit(()=>{
        const items=current().items
        if(editing)items.splice(j,1)
        items.splice(editing&&!front?j:items.length,0,draft)
      },timer)
    },remove)
  let front=false
  function update(){
    draft.w=+$('width').value
    if(timer)draft.duration=Math.max(1,Math.floor(clamp($('mins').value,0,1439))*60+Math.floor(clamp($('secs').value,0,59)))
    if(!image){
      if(!timer)draft.text=$('words').value
      draft.color=$('color').value
      draft.font=$('font').value
      draft.size=clamp($('size').value,10,250)
      draft.fill=$('filled').checked?$('fill').value:''
      for(const id of ['bold','italic'])$(id).classList.toggle('on',draft[id])
      for(const a of ['left','center','right'])$('align-'+a).classList.toggle('on',draft.align===a)
    }
    const items=[...current().items]
    if(editing)items.splice(j,1)
    const pos=editing&&!front?j:items.length
    items.splice(pos,0,draft)
    paint($('sample'),{...current(),items})
    const r=$('sample').getBoundingClientRect(),b=$('sample').querySelectorAll('.item')[pos].getBoundingClientRect()
    $('fit').hidden=image||!(b.top<r.top-1||b.bottom>r.bottom+1||b.left<r.left-1||b.right>r.right+1)
    $('submit').disabled=!image&&!timer&&!draft.text.trim()
  }
  if(!image){
    if(!timer){$('words').value=draft.text;$('words').focus()}
    for(const id of ['bold','italic'])$(id).onclick=()=>{draft[id]=!draft[id];update()}
    for(const a of ['left','center','right'])$('align-'+a).onclick=()=>{draft.align=a;update()}
    $('fill').oninput=()=>$('filled').checked=true
  }
  $('front').onclick=()=>{front=true;$('front').classList.add('on');update()}
  $('center').onclick=()=>{draft.x=50;draft.y=50;update()}
  modal.querySelectorAll('input,textarea,select').forEach(el=>el.addEventListener('input',update))
  update()
}
function editTimer(){
  const j=current().items.findIndex(t=>t.kind==='timer')
  editItem(j<0?timerBox(300):current().items[j],j)
}
function background(group){
  const targets=Array.isArray(group)?group:null
  const sample=targets?.[0]||current()
  let bg=sample.bg
  const solid=typeof bg==='string'&&bg.startsWith('#')
  dialog('Slide background',`
    <div class="scene" id="sample"></div>
    <div class="row"><button class="choice" id="solid">Solid</button><button class="choice" id="gradient">Gradient</button><div class="spacer"></div><button id="upload">${icon('upload')} Image</button></div>
    <div class="row"><input type="color" id="from" aria-label="First color" value="${solid?bg:bg.from||'#131c4c'}">
    <input type="color" id="to" aria-label="Second color" value="${bg.to||'#b63455'}"><label for="angle">Angle</label><input type="range" min="0" max="360" id="angle" value="${bg.angle??135}"></div>

    ${targets?'<p>Apply to '+targets.length+' selected slides. Existing background artwork will be replaced.</p>':'<div class="row"><input type="checkbox" id="all"><label for="all">Apply to all slides</label></div>'}
    ${(targets||[current()]).some(s=>s.video)?'<p>This replaces the video background.</p>':''}`,'Apply',()=>{
      if(targets&&!targets.includes(current())){
        remember()
        for(const s of targets){s.bg=bg;s.video=null}
        drawOrder();save()
        return
      }
      commit(()=>{
        for(const s of targets||($('all').checked?deck.slides:[current()])){
          s.bg=bg
          if(targets||s===current())s.video=null
        }
      },!!current().video)
    })
  function preview(value){
    bg=value
    paint($('sample'),{...sample,bg,video:null})
    $('solid').classList.toggle('on',typeof bg==='string'&&bg.startsWith('#'))
    $('gradient').classList.toggle('on',typeof bg==='object')

  }
  const grad=()=>preview({from:$('from').value,to:$('to').value,angle:+$('angle').value})
  $('gradient').onclick=$('to').oninput=$('angle').oninput=grad
  $('solid').onclick=()=>preview($('from').value)
  $('from').oninput=()=>typeof bg==='object'?grad():preview($('from').value)
  $('upload').onclick=()=>pickMedia('image',m=>preview(m.key))
  preview(bg)
}
function pickMedia(kind,accept){
  chooseFile(kind+'/*',async file=>{
    const key=uid(),url=URL.createObjectURL(file)
    const probe=document.createElement(kind==='image'?'img':kind)
    probe.preload='metadata'
    try{
      await new Promise((ok,no)=>{
        probe.onload=probe.onloadedmetadata=ok
        probe.onerror=no
        probe.src=url
      })
      if(!modal.open)return
      register(key,file)
      accept({key,name:file.name})
    }catch{
      if($('mediaError'))$('mediaError').textContent='Cannot read this file. Try PNG, MP4 (H.264) or MP3.'
      else alert('Cannot read this file. Try PNG or JPEG.')
    }finally{URL.revokeObjectURL(url)}
  })
}
function mediaDialog(){
  const s=current()
  dialog('Add media',`
    <p><button id="importSlides" class="outline">${icon('upload')}Import PDF or PPTX</button></p>
    <p><button id="picture" class="outline">${icon('image')}Image layer</button></p>
    <p><button id="movie" class="outline">${icon('video')}Video background</button></p>
    <p><button id="song" class="outline">${icon('music')}Audio for this slide</button></p>
    <p><button id="musicLibrary" class="outline">${icon('list-music')}Music across slides</button></p>
    <p id="mediaError">For best results use MP4 (H.264), MP3, PNG or JPEG.</p>
    ${['video','audio'].filter(k=>s[k]).map(k=>'<div class="row"><span style="overflow-wrap:anywhere">'+esc(s[k].name)+'</span><div class="spacer"></div><button id="del'+k+'" title="Remove '+k+'">'+icon('trash-2')+'</button></div>').join('')}
    ${s.video?'<div class="row"><input type="checkbox" id="crop"><label for="crop">Crop video to fill slide</label></div>':''}
    ${s.video||s.audio?'<div class="row"><input type="checkbox" id="repeat"><label for="repeat">Repeat media on this slide</label></div>':''}`)
  $('importSlides').onclick=importDocument
  $('picture').onclick=()=>pickMedia('image',m=>editItem({kind:'image',x:50,y:50,w:40,...m}))
  $('musicLibrary').onclick=()=>{soundTab(true);library()}
  for(const k of ['video','audio']){
    const replace=m=>{modal.close();commit(()=>{s[k]=m;if(k==='video')s.cover=false},true)}
    $(k==='video'?'movie':'song').onclick=()=>pickMedia(k,replace)
    if(s[k])$('del'+k).onclick=()=>replace(null)
  }
  for(const [id,key] of [['crop','cover'],['repeat','repeat']])if($(id)){
    $(id).checked=s[key]
    $(id).onchange=()=>commit(()=>s[key]=$(id).checked,true)
  }
}

// Presets are expanded into ordinary editable backgrounds and text layers.
const looks=[
  ['Slate','#233042','Inter','#f9fcff','#a7c6fa'],
  ['Orchid',{from:'#341950',to:'#55448c',angle:135},'Cormorant','#fff4cf','#ffce70'],
  ['Clay','#69382d','Inter','#ffffff','#ffd88c'],
  ['Ink','#171827','Great Vibes','#fff5df','#ffda99'],
  ['Lagoon',{from:'#063647',to:'#087260',angle:135},'Inter','#ffffff','#aff7d2'],
  ['Midnight','#101929','Inter','#f9fcff','#a7c6fa']
]
function styledSlide(source,look,heading){
  const [,bg,font,primary,secondary]=look
  const s=structuredClone(source)
  s.bg=bg
  if(heading)s.items.unshift(textBox(heading,{size:90}))
  const texts=s.items.filter(t=>t.kind!=='image')
  const verse=texts.some(t=>/·\s*(WEB|ESV|NIV)$/.test(t.text))
  texts.forEach((t,i)=>{
    const title=i===0&&!verse&&t.kind==='text'&&t.text.length<=42
    t.font=title?font:'Inter'
    t.bold=!title||['Inter','Cormorant'].includes(font)
    t.italic=false
    t.color=i?secondary:primary
    t.fill=''
    if(t.kind==='text'&&t.text.length>0){
      // Available vertical space is bounded by adjacent text centers.
      const gap=Math.min(t.y,100-t.y,...texts.filter(other=>other!==t&&other.y!==t.y).map(other=>Math.abs(other.y-t.y)/2))
      const meter=document.createElement('div')
      meter.style.cssText='position:absolute;left:-3000px;top:0;visibility:hidden;white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.18'
      meter.style.width=(12.8*t.w)+'px'
      meter.style.fontFamily='"'+t.font+'", sans-serif'
      meter.style.fontWeight=t.bold?'600':'400'
      meter.textContent=t.text
      document.body.append(meter)
      let low=10,high=t.size
      while(low<high){
        const mid=Math.ceil((low+high)/2)
        meter.style.fontSize=mid+'px'
        if(meter.offsetHeight<=gap*13.8)low=mid
        else high=mid-1
      }
      t.size=low
      meter.remove()
    }
  })
  return s
}
function slideStyles(){
  const s=current()
  const safe=t=>!t.video&&!t.items.some(i=>i.kind==='image')&&
    (!pictures.has(t.bg)||themes.includes(t.bg))
  const eligible=t=>safe(t)&&t.items.some(i=>i.kind!=='image')
  const count=deck.slides.filter(eligible).length
  const base=eligible(s)?s:deck.slides.find(eligible)
  const blank=slide()
  let selected=0
  dialog('Slide styles',`
    <div class="row"><label for="styleScope">Apply to</label><select id="styleScope">
      ${safe(s)?'<option value="current">Current slide</option>':''}
      <option value="new">New title slide</option>
      ${count?'<option value="all">All text slides ('+count+')</option>':''}
    </select></div>
    <label class="field" id="headingField">Title<input id="styleHeading" maxlength="120" placeholder="Enter a title"></label>
    <div id="styleChoices"></div>
    <p id="styleNotice"></p>`,'Apply',()=>{
      const scope=$('styleScope').value
      const heading=$('headingField').hidden?'':$('styleHeading').value.trim()
      const look=looks[selected]
      if(scope==='new')insert(styledSlide(blank,look,heading))
      else commit(()=>{
        if(scope==='current')deck.slides[index]=styledSlide(s,look,heading)
        else deck.slides=deck.slides.map(t=>eligible(t)?styledSlide(t,look):t)
      })
    })
  function previews(){
    const scope=$('styleScope').value
    const source=scope==='all'?base:scope==='new'?blank:s
    $('headingField').hidden=!!source.items.length
    const heading=$('headingField').hidden?'':$('styleHeading').value.trim()
    $('submit').textContent=scope==='new'?'Add slide':'Apply style'
    $('submit').disabled=!source.items.length&&!heading
    $('styleNotice').textContent=scope==='all'?'Restyles backgrounds and text. Uploaded pictures and videos stay unchanged.':
      scope==='new'?'Adds an editable slide after the current one.':'Your text and its position stay editable.'
    $('styleChoices').replaceChildren()
    looks.forEach((look,i)=>{
      const b=document.createElement('button')
      b.innerHTML='<span class="scene"></span><span>'+esc(look[0])+'</span>'
      b.setAttribute('aria-label',look[0])
      b.setAttribute('aria-pressed',i===selected)
      b.onclick=()=>{
        selected=i
        for(const other of $('styleChoices').children)other.setAttribute('aria-pressed',other===b)
      }
      paint(b.firstChild,styledSlide(source,look,source.items.length?'':heading||'Welcome!'))
      $('styleChoices').append(b)
    })
  }
  $('styleScope').onchange=previews
  $('styleHeading').oninput=previews
  previews()
  if(!$('headingField').hidden)$('styleHeading').focus()
}

function probeAsset(key,kind){
  return new Promise(resolve=>{
    const src=pictures.get(key)
    if(!src){resolve(false);return}
    const node=document.createElement(kind)
    const timeout=setTimeout(()=>finish(false),8000)
    function finish(ok){
      clearTimeout(timeout)
      node.onload=node.onloadeddata=node.onerror=null
      node.removeAttribute('src')
      if(kind!=='img')node.load()
      resolve(ok)
    }
    node.muted=true
    node.preload='auto'
    node.onerror=()=>finish(false)
    node.onload=node.onloadeddata=()=>finish(kind!=='video'||node.videoWidth>0)
    node.src=src
  })
}
async function checkShow(){
  dialog('Check show',`
    <p id="checkStatus" role="status">Checking local files…</p>
    <div id="checkDetails"></div>
    <p>Checks image loading and the start of each media file. Rehearse with the projector and speakers to check the full playback.</p>
    <p><button id="checkExport" class="outline">${icon('download')}Export backup</button></p>`,null,null,null,true)
  $('checkExport').onclick=backup
  const status=$('checkStatus'),jobs=new Map(),warnings=[]
  const add=(item,kind,where)=>{
    if(item&&!jobs.has(item.key))jobs.set(item.key,{kind,where:where+' · '+item.name})
  }
  deck.slides.forEach((s,i)=>{
    const label='Slide '+(i+1)
    if(!s.video&&typeof s.bg==='string'&&!s.bg.startsWith('#'))add({key:s.bg,name:'Background'},'img',label)
    add(s.video,'video',label)
    add(s.audio,'audio',label)
    s.items.filter(t=>t.kind==='image').forEach(t=>add(t,'img',label))
  })
  board.music.forEach(m=>add(m,'audio','Music'))
  visiblePads().forEach((m,i)=>add(m,'audio','Effect '+(i+1)))
  if(muted||!deck.volume)warnings.push('Master volume is muted.')
  if(!board.fxLevel)warnings.push('Effects volume is zero.')
  if(board.music.length&&!board.musicLevel)warnings.push('Music volume is zero.')
  if(black)warnings.push('Black screen is on.')
  if(!db||failed)warnings.push('Local save is unavailable. Export a backup now.')
  let checked=0
  for(const [key,{kind,where}] of jobs){
    if(!modal.open||status!==$('checkStatus'))return
    status.textContent='Checking '+(++checked)+' of '+jobs.size+' files…'
    if(!await probeAsset(key,kind))warnings.push(where+' could not load. Reimport the file.')
  }
  if(!modal.open||status!==$('checkStatus'))return
  status.textContent=deck.slides.length+' slides · '+checked+' files checked'
  $('checkDetails').innerHTML=warnings.length?warnings.map(w=>'<p class="bad">'+esc(w)+'</p>').join(''):'<p>All files loaded. No audio or blackout warnings.</p>'
}
