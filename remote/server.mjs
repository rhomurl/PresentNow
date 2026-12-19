// Optional local bridge. Only the Mac can start or stop a pairing session.
// The phone receives small slide previews, never source files or speaker notes.
import { createServer } from 'node:http'
import { networkInterfaces } from 'node:os'
import { randomBytes, randomInt } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'

const test=process.argv.includes('--loopback-only')
const host='127.0.0.1:43170'
const phonePage=readFileSync(new URL('./phone.html',import.meta.url))
const secret=()=>randomBytes(32).toString('hex')
const send=(res,data,status=200)=>{
  if(!res||res.writableEnded||res.destroyed)return
  res.writeHead(status,{'Content-Type':'application/json'})
  res.end(JSON.stringify(data))
}
const deny=(res,code=403)=>send(res,{},code)
let session
function addresses(){
  if(test)return ['127.0.0.1']
  const nets=Object.entries(networkInterfaces()).filter(([name])=>! /^(utun|tun|docker|bridge|veth|tailscale|vmnet|awdl|llw)/i.test(name))
  nets.sort(([a],[b])=>Number(b==='en0')-Number(a==='en0'))
  return nets.flatMap(([,group])=>group.filter(i=>!i.internal&&i.family==='IPv4'&&
    /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(i.address)).map(i=>i.address))
}
function end(s){
  if(session!==s)return
  session=null
  deny(s.waiter,410)
  deny(s.pending,410)
  s.server.close()
  s.server.closeAllConnections()
  console.log('Remote disconnected. The show stays open.')
}
function server(handle){
  return createServer({requestTimeout:6000,headersTimeout:5000},async(req,res)=>{
    res.setHeader('Cache-Control','no-store')
    res.setHeader('Referrer-Policy','no-referrer')
    res.setHeader('X-Content-Type-Options','nosniff')
    try{
      const body=async()=>{
        if(req.method!=='POST'||req.headers['content-type']!=='application/json')throw Error()
        const parts=[]
        let size=0
        for await(const part of req){
          if((size+=part.length)>512*1024)throw Error()
          parts.push(part)
        }
        return JSON.parse(Buffer.concat(parts).toString())
      }
      await handle(req,res,body)
    }catch{deny(res,400)}
  })
}
async function start(res,chosen){
  const ips=addresses()
  const ip=ips.includes(chosen)?chosen:ips[0]
  if(!ip)return send(res,{error:'Connect the Mac to a private Wi-Fi network and try again.'})
  if(session)return send(res,{error:'A presentation is already connected. Disconnect it first or wait 15 seconds after closing it.'})
  const s=session={frames:new Map(),key:secret(),pin:String(randomInt(10000000,100000000)),address:ip+':43171',
    seen:Date.now(),tries:0,client:null,state:null,waiter:null,pending:null}
  const url='http://'+s.address
  s.server=server((...args)=>phone(s,...args))
  s.server.on('error',()=>{
    end(s)
    send(res,{error:'Could not open the phone port. Check your Wi-Fi connection and retry.'})
  })
  s.server.listen(43171,ip,()=>{
    let qr=''
    try{
      qr=execFileSync('qrencode',['-t','PNG','-s','8','-o','-',url+'/#'+s.pin],{timeout:1500}).toString('base64')
    }catch{} // Typed pairing works without qrencode.
    send(res,{url,ips,ip,qr,pin:s.pin,key:s.key})
    console.log('Pair from the phone icon in PresentNow. Keep this window open.')
  })
}
async function phone(s,req,res,body){
  if(s!==session||req.headers.host!==s.address)return deny(res)
  if(req.method==='GET'&&req.url==='/'){
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8',
      'Content-Security-Policy':"default-src 'none'; img-src data:; connect-src 'self'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; frame-ancestors 'none'; form-action 'none'; base-uri 'none'"})
    return res.end(phonePage)
  }
  if(req.headers.origin!=='http://'+s.address)return deny(res)
  const data=await body()
  if(session!==s||Date.now()-s.seen>3500||!s.state)return deny(res,503)
  if(req.url==='/pair'){
    if(s.client)return deny(res,409)
    if(s.tries>=6)return deny(res,429)
    if(data.pin!==s.pin){s.tries++;return deny(res)}
    s.client=secret()
    s.pin=null
    send(res,{token:s.client,state:s.state})
    return flush(s)
  }
  if(!s.client||data.token!==s.client)return deny(res)
  if(req.url==='/state'){
    const known=new Set(data.known||[]),frames={}
    const {ids,index,next,black,dynamic}=s.state
    for(const id of new Set([ids[index],ids[next],...ids])){
      if(!known.has(id)&&s.frames.has(id))frames[id]=s.frames.get(id)
      if(Object.keys(frames).length>=6)break
    }
    const live=!black&&dynamic&&s.liveId===ids[index]?s.live:null
    return send(res,{state:s.state,frames,live})
  }
  if(req.url!=='/action'||typeof data.action!=='string'||! /^(prev|next|black|music|mute|up|down|auto|track|reset|stop|slide:\d{1,6}|song:\d{1,6}|fx:(?:[0-9]|1[0-9]|2[0-3]))$/.test(data.action))return deny(res,400)
  if(s.pending||s.state.busy||!s.waiter||s.waiter.destroyed)return deny(res,409)
  // Deliver once, only to a currently waiting host. Never enqueue a disconnected tap.
  s.pending=res
  s.seq=(s.seq||0)+1
  flush(s,{action:data.action,slideId:data.slideId,seq:s.seq,expires:Date.now()+1500})
  const timeout=setTimeout(()=>{if(s.pending===res){s.pending=null;deny(res,504)}},2200)
  res.once('close',()=>{clearTimeout(timeout);if(s.pending===res)s.pending=null})
}
function flush(s,extra={}){
  const res=s.waiter
  s.waiter=null
  send(res,{paired:!!s.client,...extra})
}
const bridge=server(async(req,res,body)=>{
  if(req.headers.host!==host||req.headers.origin!=='null')return deny(res)
  res.setHeader('Access-Control-Allow-Origin','null')
  res.setHeader('Access-Control-Allow-Headers','Content-Type')
  res.setHeader('Access-Control-Allow-Methods','POST')
  res.setHeader('Access-Control-Allow-Private-Network','true')
  if(req.method==='OPTIONS'){res.writeHead(204);return res.end()}
  const data=await body()
  if(req.url==='/start')return start(res,data.ip)
  const s=session
  if(!s||s.key!==data.key)return deny(res)
  if(req.url==='/stop'){end(s);return send(res,{})}
  if(req.url==='/frames'){
    for(const [id,image] of Object.entries(data.frames)){
      if(id==='live'){s.liveId=data.active;s.live=image}
      else s.frames.set(id,image)
    }
    return send(res,{})
  }
  if(req.url!=='/poll'||!Array.isArray(data.state?.ids))return deny(res)
  s.seen=Date.now()
  s.state=data.state
  const available=new Set(s.state.ids)
  for(const id of s.frames.keys())if(!available.has(id))s.frames.delete(id)
  if(s.liveId!==s.state.ids[s.state.index]||s.state.black)s.live=null
  if(s.pending&&s.seq===data.ack){
    send(s.pending,{state:s.state},data.accepted?200:409)
    s.pending=null
  }
  if(s.waiter)flush(s)
  s.waiter=res
  const timeout=setTimeout(()=>{if(s.waiter===res)flush(s)},s.client?350:650)
  res.once('close',()=>{
    clearTimeout(timeout)
    if(s.waiter===res)s.waiter=null
  })
})
bridge.on('error',()=>{console.error('The phone helper port is busy. Check for an existing PresentNow helper window.');process.exit(1)})
bridge.listen(43170,'127.0.0.1',()=>console.log('PresentNow phone helper ready. Click the phone icon in PresentNow on this Mac. Press Control-C here to stop.'))
setInterval(()=>{if(session&&Date.now()-session.seen>15000)end(session)},1000).unref()
