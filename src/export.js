// One 16:9 page per slide. JPEG streams keep the downloaded PDF self-contained.
function pdfWriter(count){
  const chunks=[],offsets=[0]
  let bytes=0
  function put(value){
    const part=typeof value==='string'?new TextEncoder().encode(value):value
    chunks.push(part);bytes+=part.length
  }
  function obj(id,data){
    offsets[id]=bytes
    put(id+' 0 obj\n'+data+'\nendobj\n')
  }
  put('%PDF-1.4\n%âãÏÓ\n')
  obj(1,'<< /Type /Catalog /Pages 2 0 R >>')
  const kids=Array.from({length:count},(_,i)=>(3+3*i)+' 0 R').join(' ')
  obj(2,'<< /Type /Pages /Count '+count+' /Kids ['+kids+'] >>')
  return {
    page(i,url){
      const id=3+i*3,img=decode64(url.split(',')[1])
      obj(id,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 960 540] /Resources << /XObject << /Slide '+(id+2)+' 0 R >> >> /Contents '+(id+1)+' 0 R >>')
      const ops='q 960 0 0 540 0 0 cm /Slide Do Q\n'
      obj(id+1,'<< /Length '+ops.length+' >>\nstream\n'+ops+'endstream')
      offsets[id+2]=bytes
      put((id+2)+' 0 obj\n<< /Type /XObject /Subtype /Image /Width 1920 /Height 1080 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+img.length+' >>\nstream\n')
      put(img);put('\nendstream\nendobj\n')
    },
    finish(){
      const xref=bytes
      put('xref\n0 '+offsets.length+'\n0000000000 65535 f \n')
      for(const offset of offsets.slice(1))put(String(offset).padStart(10,'0')+' 00000 n \n')
      put('trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n')
      return new Blob(chunks,{type:'application/pdf'})
    }
  }
}
async function powerpointSlide(doc,s,surface){
  const page=doc.addSlide()
  if(typeof s.bg==='string'&&s.bg.startsWith('#')&&!s.video)page.background={color:s.bg.slice(1)}
  else{
    const base=surface.cloneNode(false)
    const video=surface.querySelector('video')
    if(video)base.style.background='url("'+previewBitmap(video,1920,1080,s.cover)+'") center/cover'
    page.background={data:await snapshotSlide(base,video?{bg:'#000000'}:s,1920)}
  }
  if(s.notes)page.addNotes(s.notes)
  const nodes=surface.querySelectorAll('.item')
  for(const [i,t] of s.items.entries()){
    const node=nodes[i],x=t.x*12.8,y=t.y*7.2
    let w=t.w*12.8,h=node.getBoundingClientRect().height
    if(t.kind==='image'){
      const image=node.firstChild
      const ratio=Math.min(w/image.naturalWidth,h/image.naturalHeight)
      w=image.naturalWidth*ratio;h=image.naturalHeight*ratio
      const c=document.createElement('canvas')
      c.width=Math.ceil(w*1.5);c.height=Math.ceil(h*1.5)
      c.getContext('2d').drawImage(image,0,0,c.width,c.height)
      page.addImage({data:c.toDataURL(),x:(x-w/2)/96,y:(y-h/2)/96,w:w/96,h:h/96,objectName:t.name})
    }else{
      page.addText(node.textContent,{
        x:(x-w/2)/96,y:(y-h/2)/96,w:w/96,h:h/96,
        align:t.align,valign:'middle',fontFace:t.font==='Cormorant'?'Cormorant Garamond':t.font,
        color:t.color.slice(1),bold:t.bold,italic:t.italic,fontSize:t.size*.75,
        paraSpaceAfter:0,paraSpaceBefore:0,lineSpacing:t.size*.75*1.18,
        wrap:h>t.size*1.4,margin:t.fill?[.055,.08,.055,.08]:0,
        ...(t.fill?{fill:{color:t.fill.slice(1)}}:{})
      })
    }
  }
}
async function exportFile(format,slides,status){
  const root=document.createElement('div')
  root.className='scene'
  root.style.cssText='position:fixed;left:-3000px;top:0;width:1280px;height:720px;visibility:hidden'
  document.body.append(root)
  try{
    let doc
    if(format==='pdf')doc=pdfWriter(slides.length)
    else{
      const {default:PowerPoint}=await import(await moduleURL('pptx'))
      doc=new PowerPoint()
      doc.layout='LAYOUT_WIDE';doc.author='PresentNow';doc.title=deck.name
    }
    for(const [i,s] of slides.entries()){
      if(!modal.open||!status.isConnected)return
      status.textContent='Preparing slide '+(i+1)+' of '+slides.length+'…'
      paint(root,s,{active:true})
      const surface=root.firstChild,video=surface.querySelector('video')
      if(video&&video.readyState<2)await new Promise((ok,fail)=>{
        const timeout=setTimeout(()=>fail(Error('Video unavailable')),10000)
        video.onloadeddata=()=>{clearTimeout(timeout);ok()}
        video.onerror=()=>{clearTimeout(timeout);fail(Error('Video unavailable'))}
      })
      await Promise.all(Array.from(root.querySelectorAll('img'),img=>img.decode()))
      root.getBoundingClientRect()
      await document.fonts.ready
      if(format==='pdf')doc.page(i,await snapshotSlide(surface,s,1920))
      else await powerpointSlide(doc,s,surface)
      await new Promise(ok=>setTimeout(ok,0))
    }
    const blob=format==='pdf'?doc.finish():await doc.write({outputType:'blob',compression:true})
    if(!modal.open||!status.isConnected)return
    const a=document.createElement('a')
    a.href=URL.createObjectURL(blob)
    a.download=deck.name.replace(/[^\p{L}\p{N} _-]/gu,'_')+'.'+format
    a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000)
    modal.close()
  }finally{root.remove()}
}
function exportSlides(slides=deck.slides){
  dialog('Export slides','<p>'+slides.length+' slide(s) in presentation order</p>'+
    '<button id="export-pptx" class="outline">PowerPoint (.pptx)</button><p>Editable text, pictures, backgrounds and speaker notes. Missing fonts may be substituted.</p>'+
    '<button id="export-pdf" class="outline">PDF (.pdf)</button><p>Full HD slide images without notes.</p>'+
    '<p>Both formats use still frames and starting timer values. Music, effects and transitions stay in PresentNow.</p><p role="status" id="exportStatus"></p>',null,null,null,true)
  const status=$('exportStatus')
  for(const ext of ['pptx','pdf'])$('export-'+ext).onclick=async()=>{
    $('export-pptx').disabled=$('export-pdf').disabled=true
    try{await exportFile(ext,structuredClone(slides),status)}catch(error){
      console.error(error)
      status.textContent+=' Export failed. Check the slide media and try again.'
      if(status.isConnected)$('export-pptx').disabled=$('export-pdf').disabled=false
    }
  }
}
