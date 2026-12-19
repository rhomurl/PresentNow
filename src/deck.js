const $ = id => document.getElementById(id)
const icon = name => '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+bundle.icons[name]+'</svg>'
const esc = value => String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const uid = () => crypto.randomUUID()
const clamp = (n,min,max) => Math.min(max,Math.max(min,Number(n)||0))
const setIcon = (button,name,title) => {
  button.innerHTML=icon(name)
  button.title=title
  button.setAttribute('aria-label',title)
}
let toastHandle
function toast(message,ms=3300){
  $('toast').textContent=message
  clearTimeout(toastHandle)
  toastHandle=setTimeout(()=>$('toast').textContent='',ms)
}
const themes=[]
const pictures=new Map(), blobs=new Map()
function decode64(value){
  if(Uint8Array.fromBase64)return Uint8Array.fromBase64(value)
  const raw=atob(value),bytes=new Uint8Array(raw.length)
  for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i)
  return bytes
}
function register(key,blob){
  if(pictures.has(key)) return
  blobs.set(key,blob)
  pictures.set(key,URL.createObjectURL(blob))
}
const defaultBg='#101929'
const fonts=['Inter','Luckiest Guy','Great Vibes','Cormorant','Georgia','Arial','Verdana','Courier New']
function slide(bg=defaultBg,items=[]){
  return {id:uid(),bg,items,notes:'',audio:null,video:null,cover:true,repeat:false}
}
function textBox(text='',changes={}){
  return {kind:'text',text,x:50,y:50,w:78,font:'Inter',size:64,color:'#ffffff',fill:'',bold:false,italic:false,align:'center',...changes}
}
function timerBox(duration){
  return textBox('',{kind:'timer',duration,bold:true,size:124})
}
function scripture(body,ref,bg=defaultBg){
  const darkText=lightBackground(bg)
  // Fit a complete verse between the artwork and the citation, even for Esther 8:9.
  const meter=document.createElement('div')
  meter.style.cssText='visibility:hidden;position:absolute;left:-2000px;top:0;width:934px;font:600 50px/1.18 Inter;overflow-wrap:anywhere'
  meter.textContent=body
  document.body.append(meter)
  let size=50
  while(meter.offsetHeight>310&&size>18)meter.style.fontSize=(--size)+'px'
  meter.remove()
  return slide(bg,[
    textBox(body,{y:44,size,w:73,color:darkText?'#243630':'#ffffff',bold:true}),
    textBox(ref,{y:71,size:34,bold:true,color:darkText?'#b9122d':'#ffdb92'})
  ])
}
function lightBackground(bg){
  const hex=bg.from||bg
  if(!hex.startsWith('#'))return false
  const [r,g,b]=hex.slice(1).match(/../g).map(h=>parseInt(h,16))
  return .299*r+.587*g+.114*b>150
}
function freshDeck(empty=false){
  const card=(text,from,to)=>slide({from,to,angle:125},[textBox(text,{size:88,bold:true})])
  const slides=empty?[slide()]:[
    card('Welcome','#10314a','#126058'),
    slide('#101929',[textBox('Starting soon',{y:34}),{...timerBox(300),y:59}]),
    card('Introduction','#352154','#434880'),
    card('Today’s agenda','#173844','#126058'),
    card('Discussion','#673249','#442242'),
    card('Questions?','#21465e','#142133'),
    card('Thank you','#10314a','#126058')
  ]
  return {name:empty?'Untitled':'Getting started',slides,transition:'Fade',speed:500,seconds:8,loop:false,volume:80}
}
let deck=freshDeck(), index=0, history=[], future=[]
const current=()=>deck.slides[index]
const snapshot=()=>({deck:structuredClone(deck),index})
function remember(){
  history.push(snapshot())
  if(history.length>70) history.shift()
  future=[]
}
function commit(change,reset=false){
  remember()
  const before=current().id
  change()
  if(reset||current().id!==before) enter(false)
  else draw()
  save()
}
function undo(redo=false){
  const from=redo?future:history
  if(!from.length)return
  ;(redo?history:future).push(snapshot())
  ;({deck,index}=from.pop())
  enter(false)
  save()
}
function insert(...slides){
  commit(()=>deck.slides.splice(++index,0,...slides))
}
function moveSlide(from,to){
  if(to<0||to>=deck.slides.length||to===from)return
  // Keep the current media players, timer, and audience DOM alive when sorting.
  remember()
  const shown=current()
  deck.slides.splice(to,0,deck.slides.splice(from,1)[0])
  index=deck.slides.indexOf(shown)
  drawOrder()
  reveal()
  save()
}
function duplicate(){
  insert({...structuredClone(current()),id:uid()})
}
function removeSlide(){
  commit(()=>{
    deck.slides.splice(index,1)
    if(!deck.slides.length) deck.slides.push(slide())
    index=Math.min(index,deck.slides.length-1)
  })
  toast('Slide deleted. Undo to restore.')
}
