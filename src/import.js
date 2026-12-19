// Offline document imports. Only bundled modules become executable URLs.
const importModules=new Map()
function moduleURL(name){
  if(!importModules.has(name))importModules.set(name,(async()=>{
    const stream=new Blob([decode64(bundle.modules[name])]).stream().pipeThrough(new DecompressionStream('gzip'))
    return URL.createObjectURL(new Blob([await new Response(stream).arrayBuffer()],{type:'text/javascript'}))
  })())
  return importModules.get(name)
}
const importFont=name=>fonts.find(f=>name?.toLowerCase().includes(f.toLowerCase()))||
  (/mono|courier/i.test(name)?'Courier New':/times|serif|cambria/i.test(name)&&!/sans/i.test(name)?'Georgia':'Arial')
function pageFrame(w,h){
  if(!(w>0&&h>0&&Number.isFinite(w+h)))throw Error('Invalid page dimensions.')
  const scale=Math.min(1280/w,720/h)
  return {scale,left:(1280-w*scale)/2,top:(720-h*scale)/2}
}
function pageCanvas(){
  const c=document.createElement('canvas')
  c.width=1920;c.height=1080
  const ctx=c.getContext('2d')
  ctx.scale(1.5,1.5)
  ctx.fillStyle='#fff'
  ctx.fillRect(0,0,1280,720)
  return ctx
}
async function canvasKey(ctx,asset){
  const blob=await new Promise(ok=>ctx.canvas.toBlob(ok,'image/webp',.94))
  if(!blob)throw Error('Could not create slide background.')
  return asset(blob)
}
function placedText(text,x,y,width,size,props){
  const w=clamp(width/12.8,5,100)
  return textBox(text,{x:clamp(x/12.8,w/2,100-w/2),y:clamp(y/7.2,0,100),w,
    size:Math.round(clamp(size,10,250)*10)/10,align:'left',...props})
}
async function pdfSource(file){
  const pdf=await import(await moduleURL('pdf'))
  pdf.GlobalWorkerOptions.workerSrc=await moduleURL('pdf.worker')
  const task=pdf.getDocument({data:await file.arrayBuffer(),isEvalSupported:false,useSystemFonts:true,
    enableXfa:false,useWasm:false,maxImageSize:50000000})
  const close=()=>task.destroy()
  let doc
  try{doc=await task.promise}catch{
    close()
    throw Error('Cannot read this PDF. Try an unlocked PDF exported from the original document.')
  }
  const op=pdf.OPS
  const textOps=new Set([op.showText,op.showSpacedText,op.nextLineShowText,op.nextLineSetSpacingShowText])
  async function page(number,asset,exact){
    const p=await doc.getPage(number)
    const original=p.getViewport({scale:1})
    const f=pageFrame(original.width,original.height)
    const view=p.getViewport({scale:f.scale})
    const ctx=pageCanvas(),items=[]
    // PDF.js receives its own output scale. Do not also apply pageCanvas's 1.5x.
    ctx.resetTransform()
    const list=await p.getOperatorList()
    let warning='',duplicatePass=false
    const skipped=new Set()
    if(!exact){
      const content=await p.getTextContent()
      const parts=content.items.filter(t=>t.str?.trim())
      let color='#000000',count=0
      const stack=[],runs=[]
      for(let i=0;i<list.fnArray.length;i++){
        const code=list.fnArray[i],args=list.argsArray[i]
        if(code===op.save)stack.push(color)
        if(code===op.restore)color=stack.pop()||'#000000'
        if(code===op.setFillRGBColor&&/^#[a-f0-9]{6}$/i.test(args[0]))color=args[0]
        if(textOps.has(code)){
          const chars=(args[0]||[]).filter(g=>g?.unicode?.trim()).length
          if(chars)runs.push({end:count+=chars,color})
        }
      }
      const meter=document.createElement('canvas').getContext('2d')
      let offset=0,run=0
      const lines=[],seen=new Map()
      for(const part of parts){
        const [a,b,c,d,x,y]=pdf.Util.transform(view.transform,part.transform)
        const size=Math.hypot(c,d),style=content.styles[part.fontName]
        if(a<=0||Math.abs(b)>.02*a||d>=0||style?.vertical||parts.length>500){
          items.length=0
          warning='Complex or rotated page kept as an image.'
          break
        }
        while(run<runs.length&&runs[run].end<=offset)run++
        const name=p.commonObjs.has(part.fontName)?p.commonObjs.get(part.fontName).name:''
        const font=/Lovelyn/i.test(name)?'Georgia':importFont(name||style?.fontFamily)
        const color=runs[run]?.color||'#000000'
        offset+=part.str.replace(/\s/g,'').length
        const key=JSON.stringify([x,y,part.str])
        if(seen.has(key)){duplicatePass=true
          seen.get(key).color=color
          continue
        }
        const prev=lines.at(-1),end=x+part.width*f.scale
        const gap=x-(prev?.end||0)
        if(prev&&Math.abs(y-prev.y)<Math.max(size,prev.size)*.25&&gap>=-size*.2&&gap<size*.7&&prev.color===color){
          const space=gap>size*.14||(/\d$/.test(prev.text)&&/^[a-z]/i.test(part.str)&&(prev.lastSize??prev.size)<size*.8)
          prev.text+=(space?' ':'')+part.str
          prev.end=end
          prev.size=Math.max(prev.size,size)
          prev.lastSize=size
        }else lines.push({text:part.str,x,y,end,size,font,color,italic:/italic|oblique/i.test(name)})
        seen.set(key,lines.at(-1))
      }
      if(!warning)for(const {x,y,end,size,text,font,color,italic} of lines){
        meter.font=(italic?'italic ':'')+size+'px "'+font+'"'
        const width=end-x,measured=meter.measureText(text).width
        const fit=Math.min(size,size*width/Math.max(1,measured))
        const span=Math.min(1280-x-f.left,width+Math.max(6,width*.025))
        const centered=Math.abs(x+f.left+width/2-640)<6
        items.push(placedText(text,centered?640:x+f.left+span/2,y+f.top-fit*.35,span,fit,
          {font,italic,align:centered?'center':'left',color}))
      }
      if(!items.length&&!warning)warning='Image page · no editable text detected.'
    }
    // Omit text operators only when the page has an editable replacement.
    const renderPage=()=>p.render({canvasContext:ctx,viewport:view,transform:[1.5,0,0,1.5,f.left*1.5,f.top*1.5],
      operationsFilter:items.length?i=>!textOps.has(list.fnArray[i])&&!skipped.has(i):undefined}).promise
    await renderPage()
    // Some design tools place a transparent black text shadow between duplicate text passes.
    if(items.length&&duplicatePass){
      const start=list.fnArray.findIndex(v=>textOps.has(v)),end=list.fnArray.findLastIndex(v=>textOps.has(v))
      for(let i=start+1;i<end;i++){
        if(list.fnArray[i]!==op.paintImageXObject)continue
        const key=list.argsArray[i][0],bitmap=p.objs.has(key)&&p.objs.get(key).bitmap
        if(!bitmap)continue
        const probe=document.createElement('canvas').getContext('2d')
        probe.drawImage(bitmap,0,0,64,64)
        const rgba=probe.getImageData(0,0,64,64).data
        if(rgba.every((v,k)=>k%4===3?v<250:v<16))skipped.add(i)
      }
      if(skipped.size)await renderPage()
    }
    p.cleanup()
    return {slide:slide(await canvasKey(ctx,asset),items),warning}
  }
  return {length:doc.numPages,page,close}
}

async function pptSource(file){
  const {unzipSync}=await import(await moduleURL('zip'))
  let total=0
  const zip=unzipSync(new Uint8Array(await file.arrayBuffer()),{filter:entry=>{
    if(!/^ppt\/.+\.(xml|rels|png|jpe?g|gif|webp|bmp)$/i.test(entry.name))return false
    if((total+=entry.originalSize)>220e6)throw Error('Presentation too large. Split it into smaller files.')
    return true
  }})
  const child=(n,name)=>[...n?.children||[]].find(e=>e.localName===name)
  const all=(n,name)=>Array.from(n?.getElementsByTagNameNS('*',name)||[])
  const first=(n,name)=>n?.getElementsByTagNameNS('*',name)[0]
  const attr=(n,k)=>n?.getAttribute(k)
  const rel=(n,k)=>Array.from(n?.attributes||[]).find(a=>a.localName===k&&a.namespaceURI)?.value
  const xml=path=>{
    if(!zip[path])return null
    const text=new TextDecoder().decode(zip[path])
    if(/<!DOCTYPE/i.test(text))throw Error('Unsupported document markup.')
    const root=new DOMParser().parseFromString(text,'application/xml').documentElement
    if(root.localName==='parsererror')throw Error('Invalid PowerPoint document.')
    return root
  }
  function links(path){
    const targets=new Map()
    if(!path)return targets
    const base=path.slice(0,path.lastIndexOf('/')+1)
    for(const n of all(xml(base+'_rels/'+path.slice(base.length)+'.rels'),'Relationship')){
      if(attr(n,'TargetMode')==='External')continue
      const dst=new URL(attr(n,'Target'),'https://local/'+path).pathname.slice(1)
      targets.set(attr(n,'Id'),dst)
      targets.set(attr(n,'Type').split('/').at(-1),dst)
    }
    return targets
  }
  const path='ppt/presentation.xml',pres=xml(path),refs=links(path)
  const pages=all(pres,'sldId').map(n=>refs.get(rel(n,'id')))
  if(!pages.length)throw Error('No slides found. Try saving a new .pptx copy.')
  const dim=first(pres,'sldSz'),f=pageFrame(+attr(dim,'cx'),+attr(dim,'cy'))
  const unit=n=>Number(n)*f.scale
  const pt=12700*f.scale
  async function page(number,asset){
    const source=pages[number-1],layout=links(source).get('slideLayout'),master=links(layout).get('slideMaster')
    const theme=xml(links(master).get('theme')||'ppt/theme/theme1.xml')
    const roots=[source,layout,master].map(xml),items=[],warnings=new Set()
    if(!roots[0])throw Error('Missing slide '+number)
    const scheme=first(theme,'clrScheme')
    const schemeColor=k=>{
      const v=child(scheme,({tx1:'dk1',tx2:'dk2',bg1:'lt1',bg2:'lt2'})[k]||k)?.firstElementChild
      return attr(v,'lastClr')||attr(v,'val')
    }
    function color(n){
      const val=attr(child(n,'srgbClr'),'val')||schemeColor(attr(child(n,'schemeClr'),'val'))
      return /^[a-f0-9]{6}$/i.test(val)?'#'+val:null
    }
    const fill=n=>color(child(n,'solidFill'))
    const ctx=pageCanvas()
    const bgIndex=roots.findIndex(r=>first(r,'bg'))
    const bg=first(roots[bgIndex],'bg')
    let background=fill(child(bg,'bgPr'))||color(child(bg,'bgRef'))||'#ffffff'
    const bitmap=(node,refs)=>{
      const file=refs.get(rel(first(node,'blip'),'embed'))
      if(!file||!zip[file])return null
      return new Blob([zip[file]],{type:'image/'+file.split('.').pop().toLowerCase().replace(/^jpg$/,'jpeg')})
    }
    const paintImage=async(blob,x,y,w,h)=>{
      const img=await createImageBitmap(blob)
      ctx.drawImage(img,x,y,w,h)
      img.close()
    }
    ctx.fillStyle=background
    ctx.fillRect(0,0,1280,720)
    let painted=false
    const bgFile=bitmap(bg,links([source,layout,master][bgIndex]))
    if(bgFile){await paintImage(bgFile,f.left,f.top,1280-2*f.left,720-2*f.top);painted=true}
    const stops=all(bg,'gs')
    if(stops.length>=2)background={from:color(stops[0])||'#ffffff',to:color(stops.at(-1))||'#000000',angle:(90+Number(attr(first(bg,'lin'),'ang')||0)/60000)%360}
    async function walk(tree,refs,decor=false,ox=f.left,oy=f.top,sx=f.scale,sy=f.scale){
      for(const node of tree?.children||[]){
        const kind=node.localName
        if(['nvGrpSpPr','grpSpPr'].includes(kind))continue
        if(kind==='graphicFrame'){warnings.add('Tables or charts may be missing.');continue}
        const ph=first(node,'ph')
        if(decor&&ph)continue
        const inherited=ph?roots.slice(1).map(r=>all(r,'sp').find(s=>{
          const other=first(s,'ph')
          return other&&(attr(ph,'idx')?attr(other,'idx')===attr(ph,'idx'):attr(other,'type')===attr(ph,'type'))
        })):[]
        const props=child(node,kind==='grpSp'?'grpSpPr':'spPr')
        const tr=child(props,'xfrm')||inherited.map(s=>first(s,'xfrm')).find(Boolean)
        const off=child(tr,'off'),ext=child(tr,'ext')
        if(!ext){if(first(node,'t')&&!decor)warnings.add('Some placeholders have no position.');continue}
        const x=ox+sx*attr(off,'x'),y=oy+sy*attr(off,'y'),w=sx*attr(ext,'cx'),h=sy*attr(ext,'cy')
        if(kind==='grpSp'){
          const sub=child(tr,'chOff'),dims=child(tr,'chExt')
          const ax=w/attr(dims,'cx')||sx,ay=h/attr(dims,'cy')||sy
          if(Number.isFinite(ax+ay))await walk(node,refs,decor,x-ax*attr(sub,'x'),y-ay*attr(sub,'y'),ax,ay)
          continue
        }
        if(attr(tr,'rot'))warnings.add('Rotations simplified.')
        if(kind==='pic'){
          const blob=bitmap(node,refs)
          if(!blob){warnings.add('Unsupported picture omitted.');continue}
          if(decor||w>=1279&&h>=719){
            await paintImage(blob,x,y,w,h);painted=true
          }else items.push({kind:'image',name:attr(first(node,'cNvPr'),'name')||'Picture',key:asset(blob),
            x:(x+w/2)/12.8,y:(y+h/2)/7.2,w:clamp(w/12.8,5,100)})
          continue
        }
        const shapeFill=fill(props)
        if(shapeFill){
          ctx.fillStyle=shapeFill
          if(attr(first(props,'prstGeom'),'prst')==='ellipse'){
            ctx.beginPath();ctx.ellipse(x+w/2,y+h/2,w/2,h/2,0,0,Math.PI*2);ctx.fill()
          }else ctx.fillRect(x,y,w,h)
          painted=true
        }
        if(decor)continue
        const body=child(node,'txBody')
        const paragraphs=all(body,'p')
        const lines=paragraphs.map(p=>Array.from(p.children).map(n=>n.localName==='br'?'\n':all(n,'t').map(t=>t.textContent).join('')).join(''))
        const text=lines.join('\n').trim()
        if(!text)continue
        const title=/title/i.test(attr(ph,'type'))
        const rules=[first(body,'rPr'),first(body,'defRPr'),...inherited.map(s=>first(s,'defRPr')),first(first(roots[2],title?'titleStyle':'bodyStyle'),'defRPr')].filter(Boolean)
        const prop=k=>rules.map(n=>attr(n,k)).find(Boolean)
        const font=importFont(rules.map(n=>attr(child(n,'latin'),'typeface')).find(Boolean))
        const size=pt*(Number(prop('sz'))/100||(title?36:18))
        const b=child(body,'bodyPr'),anchor=attr(b,'anchor')||'t'
        const align=({ctr:'center',r:'right',l:'left'})[attr(first(body,'pPr'),'algn')]||(title?'center':'left')
        const pad=k=>unit(attr(b,k)??(k==='lIns'||k==='rIns'?91440:45720))
        const height=size*1.18*text.split('\n').length
        const cy=y+(anchor==='ctr'?h/2:anchor==='b'?h-pad('bIns')-height/2:pad('tIns')+height/2)
        const textColor=rules.map(fill).find(Boolean)||color(first(node,'fontRef'))||'#'+(schemeColor('dk1')||'000000')
        items.push(placedText(text,x+(w+pad('lIns')-pad('rIns'))/2,cy,w-pad('lIns')-pad('rIns'),size,
          {font,align,color:textColor,bold:['1','true'].includes(prop('b')),italic:['1','true'].includes(prop('i'))}))
      }
    }
    if(!bgFile)for(const [r,p] of [[roots[2],master],[roots[1],layout]])await walk(first(r,'spTree'),links(p),true)
    await walk(first(roots[0],'spTree'),links(source))
    const s=slide(painted?await canvasKey(ctx,asset):background,items)
    const notes=xml(links(source).get('notesSlide'))
    s.notes=all(notes,'sp').filter(n=>attr(first(n,'ph'),'type')==='body').map(n=>all(n,'t').map(t=>t.textContent).join(' ')).join('\n')
    return {slide:s,warning:[...warnings].join(' ')}
  }
  return {length:pages.length,page,close(){}}
}
function importDocument(){
  chooseFile('.pdf,.pptx',async file=>{
    const pdf=/\.pdf$/i.test(file.name)
    dialog('Import slides','<p id="readDoc">Reading '+esc(file.name)+'…</p>')
    const guard=$('readDoc')
    let doc
    try{
      if(!pdf&&!/\.pptx$/i.test(file.name))throw Error('Select a PDF or PPTX file.')
      doc=await (pdf?pdfSource(file):pptSource(file))
    }catch(error){
      guard.textContent=error.message||'Could not open this file.'
      return
    }
    if(!modal.open||!guard.isConnected){doc.close();return}
    const pendingAssets=new Set(),cache=new Map(),selected=new Set()
    const asset=blob=>{
      const key=uid()
      pendingAssets.add(key)
      register(key,blob)
      return key
    }
    function cleanup(){
      for(const key of pendingAssets){
        URL.revokeObjectURL(pictures.get(key))
        pictures.delete(key);blobs.delete(key)
      }
      pendingAssets.clear()
    }
    dialog('Import slides',`
      <p class="importName"></p>
      ${pdf?'<div class="row"><label for="mode">PDF layout</label><select id="mode"><option value="edit">Editable text</option><option value="exact">Original appearance</option></select></div>':''}
      <p id="importHint"></p>
      <div class="row"><b id="chosen"></b><div class="spacer"></div><button id="allPages">Select all</button><button id="noPages">Clear</button></div>
      <div id="pages"></div>
      <p id="importStatus" role="status"></p>
      <p>Inserted after slide ${index+1}. ${showing()?'The audience stays on the current slide. ':''}Undo removes the batch.</p>`,
      'Insert slides',()=>{
        const added=[...selected].sort((a,b)=>a-b).map(i=>cache.get(i).slide)
        if(!added.length)return false
        for(const s of added){
          pendingAssets.delete(s.bg)
          s.items.forEach(t=>pendingAssets.delete(t.key))
        }
        if(showing()){
          remember()
          deck.slides.splice(index+1,0,...added)
          drawOrder();save()
        }else insert(...added)
        toast(added.length+' slide'+(added.length===1?'':'s')+' added. Click a text layer to edit it.')
      })
    modal.querySelector('.importName').textContent=file.name+' · '+doc.length+' pages'
    const grid=$('pages')
    let closed=false,loading=false
    modal.addEventListener('close',()=>{
      closed=true
      if(!loading){cleanup();doc.close()}
    },{once:true})
    function update(){
      $('chosen').textContent=selected.size+' selected'
      $('submit').disabled=loading||!selected.size
      for(const b of grid.children)b.setAttribute('aria-pressed',selected.has(+b.value))
    }
    $('allPages').onclick=()=>{for(const i of cache.keys())selected.add(i);update()}
    $('noPages').onclick=()=>{selected.clear();update()}
    async function read(){
      const exact=$('mode')?.value==='exact'
      loading=true
      if(pdf)$('mode').disabled=true
      $('allPages').disabled=$('noPages').disabled=true
      grid.replaceChildren()
      selected.clear();cache.clear();cleanup();update()
      $('importHint').textContent=pdf?(exact?'Each page becomes a replaceable background. Add text on top.':'Selectable text becomes editable lines. Scans stay images. Check spacing and colors before presenting.'):'Text boxes and pictures can be edited. Fonts may be substituted. Complex shapes, charts and animation may differ. For original appearance, export to PDF first.'
      let failed=0
      for(let i=1;i<=doc.length;i++){
        if(closed||!modal.open||!grid.isConnected)break
        $('importStatus').textContent='Preparing '+i+' of '+doc.length+'…'
        const b=document.createElement('button')
        b.value=i
        b.innerHTML='<div class="scene"></div><span></span><small></small>'
        try{
          const entry=await doc.page(i,asset,exact)
          if(closed)break
          const s=entry.slide
          paint(b.firstChild,s)
          cache.set(i,entry);selected.add(i)
          $('chosen').textContent=selected.size+' selected'
          b.querySelector('span').textContent=i+' · '+s.items.filter(t=>t.kind==='text').length+' text layers'
          b.lastChild.textContent=entry.warning
          b.setAttribute('aria-pressed','true')
          b.onclick=()=>{if(selected.has(i))selected.delete(i);else selected.add(i);update()}
        }catch(error){
          console.warn('Page '+i,error)
          failed++
          b.disabled=true
          b.textContent='Page '+i+' could not be read.'
        }
        grid.append(b)
        if(i%4===0)await new Promise(resolve=>setTimeout(resolve,0))
      }
      loading=false
      if(closed){cleanup();doc.close();return}
      if(!grid.isConnected||!modal.open)return
      $('importStatus').textContent=failed?failed+' page(s) skipped. Try exporting those pages to a new PDF.':'Tap a page to include or exclude it.'
      if(pdf)$('mode').disabled=false
      $('allPages').disabled=$('noPages').disabled=false
      update()
    }
    if(pdf)$('mode').onchange=read
    read()
  })
}
