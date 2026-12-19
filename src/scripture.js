const bookNames='Genesis|Exodus|Leviticus|Numbers|Deuteronomy|Joshua|Judges|Ruth|1 Samuel|2 Samuel|1 Kings|2 Kings|1 Chronicles|2 Chronicles|Ezra|Nehemiah|Esther|Job|Psalms|Proverbs|Ecclesiastes|Song of Solomon|Isaiah|Jeremiah|Lamentations|Ezekiel|Daniel|Hosea|Joel|Amos|Obadiah|Jonah|Micah|Nahum|Habakkuk|Zephaniah|Haggai|Zechariah|Malachi|Matthew|Mark|Luke|John|Acts|Romans|1 Corinthians|2 Corinthians|Galatians|Ephesians|Philippians|Colossians|1 Thessalonians|2 Thessalonians|1 Timothy|2 Timothy|Titus|Philemon|Hebrews|James|1 Peter|2 Peter|1 John|2 John|3 John|Jude|Revelation'.split('|')
let bible
async function readBible(){
  const file=new Blob([decode64(bundle.bible)])
  const text=await new Response(file.stream().pipeThrough(new DecompressionStream('gzip'))).text()
  const books=new Map()
  for(const line of text.split(/\r?\n/)){
    const match=line.match(/^(\w+) (\d+):(\d+) (.*)$/)
    if(!match)continue
    const [,code,c,v,words]=match
    if(!books.has(code))books.set(code,{})
    const book=books.get(code)
    ;(book[c]??={})[v]=words
  }
  if(books.size!==bookNames.length)throw Error('Missing books')
  bible=[...books.values()]
  bundle.bible=null
}
const cleanWord=text=>text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim()
const collections={NIV:[],ESV:[]}
const indexes={}
let loadingBible
const translationNames={WEB:'World English Bible',NIV:'New International Version',ESV:'English Standard Version'}
function reference(query){
  const m=query.trim().match(/^(.+?)\s*(\d+):\s*(\d+)(?:\s*[-–]\s*(\d+))?$/)
  if(!m)return null
  const [,name,c,start,end=start]=m
  const key=name.replaceAll(' ','').toLowerCase().replace(/^psalm$/,'psalms')
  const id=bookNames.findIndex(b=>b.replaceAll(' ','').toLowerCase()===key)
  if(id<0||!+c||!+start||+end<+start||+end>200||+c>150)return null
  return {id,c:+c,start:+start,end:+end,prefix:bookNames[id]+' '+Number(c)+':'}
}
function passage(query,version='WEB'){
  const parsed=reference(query)
  if(!parsed)return []
  const {id,c,start,end,prefix}=parsed
  const chapter=version==='WEB'?bible[id]?.[c]:collections[version][id]?.[c]
  if(!chapter||!chapter[start]||!chapter[end])return []
  const verses=[]
  for(let v=start;v<=end;v++){
    if(chapter[v])verses.push({ref:prefix+v,text:chapter[v]})
    else if(version!=='WEB')return []
  }
  return verses
}
function getIndex(version){
  if(indexes[version])return indexes[version]
  const rows=[]
  const source=version==='WEB'?bible:collections[version]
  source.forEach((book,i)=>{
    for(const [c,chapter] of Object.entries(book))for(const [v,text] of Object.entries(chapter)){
      if(text)rows.push({ref:bookNames[i]+' '+c+':'+v,text,words:' '+cleanWord(text)+' '})
    }
  })
  return indexes[version]=rows
}
function keywordMatches(query,version='WEB'){
  const phrase=cleanWord(query)
  if(!phrase)return []
  const terms=phrase.split(' ').map(word=>' '+word+' ')
  const strict=/^["“].+["”]$/.test(query.trim())
  const exact=[],other=[]
  for(const row of getIndex(version)){
    if(row.words.includes(' '+phrase+' '))exact.push(row)
    else if(!strict&&terms.every(term=>row.words.includes(term)))other.push(row)
  }
  return exact.concat(other)
}
function parseLines(content){
  const lines=content.trim().split(/\r?\n/).filter(l=>l.trim())
  if(!lines.length)throw Error('Choose a text file with one verse per line.')
  return lines.map((line,i)=>{
    const match=line.trim().match(/^(.+?\d+:\d+)\s+(.+)$/)
    const parsed=match&&reference(match[1])
    if(!parsed||!match[2].trim())throw Error('Check line '+(i+1)+'. Use a full reference, a space and the verse text.')
    return {ref:match[1],text:match[2].trim()}
  })
}
function storeVerses(version,rows,clear=false){
  const copy=clear?[]:structuredClone(collections[version])
  for(const {ref,text} of rows){
    const parsed=reference(ref)
    if(!parsed||parsed.start!==parsed.end||!text.trim())throw Error('Use one verse at a time, such as John 3:16.')
    const {id,c,start}=parsed
    const book=copy[id]??={}
    ;(book[c]??={})[start]=text.trim()
  }
  collections[version]=copy
  delete indexes[version]
  if(!db){toast('Passages will only be available in this session.');return}
  const tx=db.transaction('data','readwrite')
  tx.objectStore('data').put(copy,'verses-'+version)
  tx.onabort=()=>toast('Could not save passages to this browser. Keep your original file.',6000)
}
function gatewayLink(query,version){
  const text=query.trim()
  const path=reference(text)?'passage/?search=':'quicksearch/?quicksearch='
  return 'https://www.biblegateway.com/'+path+encodeURIComponent(text)+'&version='+version+'&qs_version='+version
}
async function verses(){
  let chosen=[],version='WEB',results=[],page=0
  dialog('Insert Bible verse',`
    <div class="row"><label for="translation">Translation</label><select id="translation">
      ${Object.entries(translationNames).map(([code,name])=>'<option value="'+code+'">'+code+' · '+name+'</option>').join('')}
    </select></div>
    <label class="field" for="ref">Reference or keywords
      <input id="ref" type="search" placeholder="John 3:16, peace on earth, or “great joy”" value="Luke 2:11">
    </label>
    <div id="sourceInfo" class="muted"></div>
    <div id="verseInfo" role="status">Loading verses…</div>
    <div id="passage"></div>
    <div id="pages" class="row" hidden><button id="earlier" title="Previous matches">${icon('chevron-left')}</button><span id="pageNo" class="muted"></span><button id="later" title="More matches">${icon('chevron-right')}</button></div>
    <section id="licensed" hidden>
      <div class="row"><a id="online" target="_blank" rel="noreferrer noopener">Bible Gateway ${icon('external-link')}</a><div class="spacer"></div><button id="importText">${icon('upload')}Import .txt</button></div>
      <details id="pasteBox"><summary>Add a passage</summary>
        <label class="field">Single verse reference<input id="pasteRef" placeholder="Luke 2:11"></label>
        <label class="field">Verse text<textarea id="pasteText" placeholder="Paste a verse you have permission to use"></textarea></label>
        <button id="saveVerse" class="outline">Save for offline use</button>
      </details>
      <p id="verseNotice" role="status"></p>
      <p>Use text you have permission to store and project. Import one verse per line, starting with its reference and a space. Saved passages stay in this browser. Inserted slides go into backups.</p>
      <button id="clearVerses" class="danger">Clear saved verses</button>
    </section>`,'Insert',()=>{
      if(!chosen.length)return false
      const bg=current().bg
      insert(...chosen.map(v=>scripture(v.text,v.ref+'  ·  '+version,bg)))
    })
  const ref=$('ref')
  $('submit').disabled=true
  ref.select()
  function choose(rows){
    chosen=rows
    $('submit').disabled=!rows.length
    $('submit').textContent=rows.length>1?'Insert '+rows.length+' slides':'Insert'
  }
  function showPage(){
    const list=$('passage')
    list.replaceChildren()
    const start=page*12
    const terms=new Set(cleanWord(ref.value).split(' '))
    for(const v of results.slice(start,start+12)){
      const b=document.createElement('button')
      const highlighted=v.text.split(/([\p{L}\p{N}]+)/u).map(word=>
        terms.has(word.toLowerCase())?'<mark>'+esc(word)+'</mark>':esc(word)).join('')
      b.innerHTML='<strong>'+esc(v.ref)+'</strong><span>'+highlighted+'</span>'
      b.setAttribute('aria-pressed',chosen[0]===v)
      b.onclick=()=>{
        choose([v])
        for(const other of list.children)other.setAttribute('aria-pressed',other===b)
      }
      list.append(b)
    }
    list.scrollTop=0
    $('pages').hidden=results.length<=12
    $('earlier').disabled=!page
    $('later').disabled=start+12>=results.length
    $('pageNo').textContent=(start+1)+'–'+Math.min(start+12,results.length)+' of '+results.length
  }
  function refresh(){
    const q=ref.value.trim(),web=version==='WEB'
    const direct=reference(q)
    $('passage').replaceChildren()
    $('pages').hidden=true
    $('licensed').hidden=web
    $('online').href=gatewayLink(q,version)
    $('online').firstChild.textContent='Find '+version+' online '
    $('clearVerses').hidden=web||!collections[version].length
    $('sourceInfo').textContent=web?'66 books offline · Use quotes for an exact phrase':
      getIndex(version).length+' saved '+version+' verses · Full translation available online'
    if(!web&&direct&&direct.start===direct.end)$('pasteRef').value=q
    choose([])
    if(web&&!bible){$('verseInfo').textContent='Loading verses…';return}
    if(direct){
      choose(passage(q,version))
      $('passage').textContent=chosen.map(v=>v.text).join(' ')
      $('verseInfo').textContent=chosen.length?chosen[0].ref+(chosen.length>1?'–'+direct.end+' · One slide per verse':''):'No matching passage '+(web?'in WEB.':'saved in '+version+'.')
    }else if(q&&!q.includes(':')){
      results=keywordMatches(q,version)
      page=0
      $('verseInfo').textContent=results.length?results.length+' match'+(results.length===1?'':'es')+' · Select a verse':'No matches in '+(web?'WEB.':'saved '+version+' passages.')
      showPage()
    }else $('verseInfo').textContent='Enter a reference or words from a verse.'
  }
  ref.oninput=refresh
  $('translation').onchange=()=>{
    version=$('translation').value
    $('pasteText').value=$('pasteRef').value=$('verseNotice').textContent=''
    $('pasteBox').open=false
    refresh()
  }
  $('earlier').onclick=()=>{page--;choose([]);showPage()}
  $('later').onclick=()=>{page++;choose([]);showPage()}
  $('saveVerse').onclick=()=>{
    try{
      const value=$('pasteRef').value.trim()
      storeVerses(version,[{ref:value,text:$('pasteText').value}])
      ref.value=value
      $('pasteBox').open=false
      $('pasteText').value=''
      $('verseNotice').textContent='Saved to your '+version+' passages.'
      refresh()
    }catch(e){$('verseNotice').textContent=e.message}
  }
  $('importText').onclick=()=>{
    const target=version
    chooseFile('.txt,.tsv',async file=>{
      try{
        const rows=parseLines(await file.text())
        if(ref!==$('ref')||target!==version||!modal.open)return
        storeVerses(target,rows)
        ref.value=rows[0].ref
        $('verseNotice').textContent='Imported '+rows.length+' verses.'
        refresh()
      }catch(e){if(ref===$('ref'))$('verseNotice').textContent=e.message}
    })
  }
  $('clearVerses').onclick=()=>{
    if(confirm('Clear all saved '+version+' passages in this browser? Existing slides will stay.')){
      storeVerses(version,[],true)
      $('verseNotice').textContent=''
      refresh()
    }
  }
  refresh()
  try{
    if(!bible)await (loadingBible??=readBible())
    if(ref===$('ref')&&modal.open&&version==='WEB')refresh()
  }catch{
    loadingBible=null
    if(ref===$('ref'))$('verseInfo').textContent='Unable to load WEB. Reopen in a current version of Chrome.'
  }
}
