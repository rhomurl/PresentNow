// Run from the repository root against Git objects, never a directory glob.
import {execFileSync} from 'node:child_process'
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
const initial='8ef3744ef34e6aadf96a46ed46d237c2e6d85678'
const git=(...args)=>execFileSync('git',args,{maxBuffer:32*1024*1024}).toString()
function tree(ref){
  const files=new Map()
  for(const line of git('ls-tree','-rz',ref).split('\0').filter(Boolean)){
    const [meta,path]=line.split('\t')
    const [mode,kind,id]=meta.split(' ')
    if(kind!=='blob'||!['100644','100755'].includes(mode)||line!==meta+'\t'+path)throw Error('Unsupported tree entry')
    files.set(path,id)
  }
  return files
}
const approved=tree(initial)
// Only these reviewed screenshots of the synthetic sample deck may be published.
approved.set('docs/screenshots/editor.png','602c984cc6e759539159a98afef8cd5f8011d536')
approved.set('docs/screenshots/effects.png','d5897144084ac24d7afcb4c15b9bcd6973a1c073')
approved.set('docs/screenshots/presenter.png','0a9ec14eed5736a482b758985c48b8b6268d417b')
approved.set('docs/screenshots/remote.png','6d59fa282a83ac6524b208bd6ddf63fa2804dd76')
const textFiles=/^(?:README\.md|LICENSE|\.gitignore|Open PresentNow\.command|Phone Remote\.command|\.github\/workflows\/release\.yml|(?:scripts|src|remote)\/[\w-]+\.(?:m?js|cjs|html|css))$/
const unsafe=/\x00|[A-Za-z0-9+/]{256}|(?:gh[pousr]_|github_pat_)[A-Za-z0-9_]{24,}|-----BEGIN [A-Z ]*PRIVATE KEY|\/(?:Users|home)\/[^/\s]+\//i
export function audit(ref,extra=()=>{}){
  for(const [path,id] of tree(ref)){
    if(approved.get(path)===id&&(path.startsWith('assets/')||path.startsWith('docs/screenshots/')))continue
    if(!textFiles.test(path))throw Error('Not on the source allowlist: '+path)
    const text=git('cat-file','blob',id)
    if(text.length>256000||unsafe.test(text)||text.includes('\ufffd'))throw Error('Review blocked content in '+path)
    extra(path,text)
  }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  audit('HEAD')
  const html=readFileSync('PresentNow.html','utf8')
  const script=html.match(/<script>([\s\S]*)<\/script>/)[1]
  const data=JSON.parse(script.slice(script.lastIndexOf('})(')+3,-1))
  if(Object.keys(data).sort().join()!=='bible,icons,licenses,modules')throw Error('Unexpected application payload')
  console.log('Public source and build payload verified.')
}
