import {readFileSync, writeFileSync, readdirSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('..',import.meta.url)))
const read = file => readFileSync(file,'utf8')
const encode = file => readFileSync(file).toString('base64')
const faces = [['Inter','inter'],['Inter','inter600',600],['Great Vibes','great-vibes'],['Cormorant','cormorant-garamond'],['Luckiest Guy','luckiest-guy']]
const fonts = faces.map(([name,file,weight=400])=>
  `@font-face{font-family:"${name}";font-weight:${weight};src:url(data:font/woff2;base64,${encode('assets/'+file+'.woff2')})}`
).join('\n')
const bible = encode('assets/web.txt.gz')
const text = gunzipSync(Buffer.from(bible,'base64')).toString()
if (new Set(text.trim().split('\n').map(l=>l.slice(0,3))).size!==66 || !text.includes('LUK 2:11 For there is born')) throw Error('Invalid Bible')
const licenses = read('LICENSE')+'\n'+readdirSync('assets/licenses').map(file=>file+'\n'+read('assets/licenses/'+file)).join('\n\n')
const modules = Object.fromEntries(['pdf','pdf.worker','zip','pptx'].map(name=>[name,encode('assets/vendor/'+name+'.gz')]))
const data = {modules,bible,icons:JSON.parse(read('assets/icons.json')),licenses}
const js = ['deck','storage','render','editor','import','export','selection','scripture','sound','playback','preview','remote','app'].map(f=>read('src/'+f+'.js')).join('\n')
new Function('bundle', js)
const html = read('src/shell.html')
  .replace('/* STYLES */',()=> fonts+'\n'+read('src/styles.css'))
  .replace('/* APP */',()=>`(function(bundle){'use strict';\n${js}\n})(${JSON.stringify(data).replaceAll('<','\\u003c')})`)
writeFileSync('PresentNow.html',html)
