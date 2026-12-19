// Rasterize the same slide DOM as the projector, excluding all operator UI.
// The bridge only receives scaled JPEGs. No external assets or file URLs are sent.
const previewKeys=new WeakMap()
function previewIds(){
  return Array.from($('slides').children,node=>{
    if(!previewKeys.has(node))previewKeys.set(node,uid())
    return previewKeys.get(node)
  })
}
let previewCSS
function previewBitmap(source,width,height,cover=false){
  const canvas=document.createElement('canvas')
  canvas.width=width
  canvas.height=height
  const ctx=canvas.getContext('2d')
  const w=source.videoWidth||source.naturalWidth,h=source.videoHeight||source.naturalHeight
  const scale=(cover?Math.max:Math.min)(width/w,height/h)
  ctx.drawImage(source,(width-w*scale)/2,(height-h*scale)/2,w*scale,h*scale)
  return canvas.toDataURL('image/jpeg',width>480?.96:.86)
}
async function snapshotSlide(surface,slide,width=480){
  const height=width*9/16
  if(!previewCSS){
    const rules=Array.from(document.querySelector('style').sheet.cssRules)
    previewCSS=rules.filter(r=>r.type===CSSRule.FONT_FACE_RULE||['*','.surface,.layer','.surface, .layer','.surface','.layer','.item','.item img'].includes(r.selectorText)).map(r=>r.cssText).join('\n')
  }
  const copy=surface.cloneNode(false)
  for(const child of surface.querySelectorAll('.item'))copy.append(child.cloneNode(true))
  copy.style.animation='none'
  copy.style.position='absolute'
  copy.style.inset='0'
  const video=surface.querySelector('video')
  if(video){
    if(video.readyState<2){
      if(video.preload==='metadata'&&video.readyState===1)video.currentTime=0
      return null
    }
    copy.style.background='url("'+previewBitmap(video,width,height,slide.cover)+'") center/cover'
  }else if(pictures.has(slide.bg)){
    const bg=new Image()
    bg.src=pictures.get(slide.bg)
    await bg.decode()
    copy.style.background='url("'+previewBitmap(bg,width,height,true)+'") center/cover'
  }
  const sources=surface.querySelectorAll('img')
  for(const [i,img] of copy.querySelectorAll('img').entries()){
    const original=sources[i]
    await original.decode()
    const ratio=Math.min(1,width/original.naturalWidth,height/original.naturalHeight)
    const canvas=document.createElement('canvas')
    canvas.width=Math.max(1,Math.round(original.naturalWidth*ratio))
    canvas.height=Math.max(1,Math.round(original.naturalHeight*ratio))
    canvas.getContext('2d').drawImage(original,0,0,canvas.width,canvas.height)
    img.src=canvas.toDataURL()
  }
  const xml=new XMLSerializer().serializeToString(copy)
  const svg='<svg xmlns="http://www.w3.org/2000/svg" width="'+width+'" height="'+height+'"><foreignObject width="'+width+'" height="'+height+'"><div xmlns="http://www.w3.org/1999/xhtml" style="position:relative;width:'+width+'px;height:'+height+'px;container-type:inline-size;background:black"><style>'+previewCSS+'</style>'+xml+'</div></foreignObject></svg>'
  const image=new Image()
  image.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg)
  await image.decode()
  return previewBitmap(image,width,height)
}
// Render in the background, never delay a playback command to generate an image.
async function previewLoop(link){
  const ready=new Set(),attempts=new Map()
  while(remote===link){
    const ids=previewIds()
    const active=ids[index],slide=current()
    const order=new Set([index,nextIndex(),...ids.keys()])
    const jobs=[]
    for(const i of order){
      if(ids[i]&&!ready.has(ids[i])&&(attempts.get(ids[i])||0)<10){
        jobs.push([ids[i],$('slides').children[i].querySelector('.surface'),deck.slides[i]])
        attempts.set(ids[i],(attempts.get(ids[i])||0)+1)
      }
      if(jobs.length>=4)break
    }
    const valid=new Set(ids)
    for(const key of attempts.keys())if(!valid.has(key)){attempts.delete(key);ready.delete(key)}
    const dynamic=!black&&(slide.video||timer())
    if(dynamic)jobs.unshift(['live',screens().at(-1).lastElementChild,slide])
    const frames={}
    for(const [id,node,s] of jobs){
      if(remote!==link) return
      try{
        const image=await snapshotSlide(node,s)
        if(image)frames[id]=image
      }catch{} // A loading or unavailable asset must never interrupt the show.
    }
    if(remote===link&&Object.keys(frames).length){
      try{
        await bridgeRequest('frames',{key:link.key,active,frames})
        for(const id of Object.keys(frames))if(id!=='live')ready.add(id)
      }catch{}
    }
    await new Promise(resolve=>setTimeout(resolve,jobs.length>=4?100:dynamic?380:550))
  }
}
