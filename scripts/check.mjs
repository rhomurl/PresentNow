// Run after build. Verify the actual public bundle, including offline verse lookup.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
process.chdir(fileURLToPath(new URL('..',import.meta.url)))
const html=readFileSync('PresentNow.html','utf8')
const js=html.match(/<script>([\s\S]*)<\/script>/)[1]
const data=JSON.parse(js.slice(js.lastIndexOf('})(')+3,-1))
assert.ok(!data.images&&!data.sounds)
for(const [,name] of html.matchAll(/data-i="([^"]+)"/g))assert.ok(data.icons[name],name)
const test=new Function('bundle','assert','document',js.slice(js.indexOf("'use strict'"),js.indexOf('async function init()'))+`
  return readBible().then(()=>{
    assert.equal(bible.length,66)
    assert.match(passage('Genesis 1:1')[0].text,/beginning/)
    assert.equal(passage('Luke 2:10-14').length,5)
    assert.equal(passage('John 3:99').length,0)
    assert.match(passage('Psalm 23:1')[0].text,/shepherd/)
    assert.match(passage('1 John 4:8')[0].text,/love/)
    assert.match(passage('Revelation 22:21')[0].text,/grace/)
    assert.ok(keywordMatches('"great joy"').some(v=>v.ref==='Luke 2:10'))
    assert.ok(keywordMatches('world loved').some(v=>v.ref==='John 3:16'))
    assert.equal(keywordMatches('"world loved"').some(v=>v.ref==='John 3:16'),false)
    assert.equal(keywordMatches('joy','NIV').length,0)
    assert.equal(passage('John 3:16','ESV').length,0)
    assert.ok(gatewayLink('John 3:16','NIV').includes('version=NIV'))
    assert.equal(parseLines('John 3:16 Text A\\nJohn 3:17 Text B').length,2)
    assert.throws(()=>parseLines('Unlabeled text'))
    assert.deepEqual(decodeBoard(board,new Set()),board)
    assert.equal(board.music.length,0)
    assert.equal(board.pads.length,12)
    const custom={key:'custom',name:'My song'}
    const mixed=decodeBoard({...board,music:[custom]},new Set(['custom']))
    assert.deepEqual(decodeBoard(mixed,new Set(['custom'])),mixed)
    assert.ok(board.pads.every(item=>builtInSounds.has(item.key)))
    assert.throws(()=>decodeBoard({...board,music:[{key:'bad'}]},new Set()))
    assert.equal(clock(3661),'01:01:01')
    assert.equal(clock(0),'00:00')
    const restored=decodeDeck(deck,new Set(themes))
    assert.equal(restored.slides.length,7)
    assert.equal(restored.slides[1].items[1].duration,300)
    assert.equal(looks.length,6)
    assert.equal(slideLabel(deck.slides[3]),'Today’s agenda')
    const named={...deck,slides:[{...deck.slides[3],name:'Reading'}]}
    assert.equal(slideLabel(decodeDeck(named,new Set(themes)).slides[0]),'Reading')
    const original=structuredClone(deck.slides[1])
    for(const look of looks){
      const changed=styledSlide(deck.slides[1],look)
      assert.deepEqual(changed.bg,look[1])
      assert.equal(changed.items[1].duration,300)
      assert.equal(slideLabel(changed),'Starting soon')
      assert.deepEqual(deck.slides[1],original)
    }
    assert.throws(()=>decodeDeck({...deck,slides:[slide('https://invalid.example')]},new Set(themes)))
    index=deck.slides.length-1
    assert.equal(nextIndex(),null)
    deck.loop=true
    assert.equal(nextIndex(),0)
  })
`)
// Deck creation measures text in the browser. The headless check only needs the slide data.
await test(data,assert,{getElementById(){},body:{append(){}},createElement:()=>({style:{},remove(){}})})
console.log('Public bundle, playlist compatibility, slide labels, styles, offline scripture, keyword search, timer, imports and looping passed.')
