import assert from 'node:assert/strict'
import {coverage,photoPart} from '../dist/upload.js'
import {forge} from '../dist/forge.js'
import {fillEnclosed} from '../dist/background.js'
const panel=new Uint8Array(81),rgba=new Uint8Array(324).fill(255)
for(let i=2;i<=6;i++)panel[18+i]=panel[54+i]=panel[i*9+2]=panel[i*9+6]=1
rgba[40*4+3]=0
assert.equal(fillEnclosed(panel,rgba,9,9),8)
assert(!panel[40]&&!panel[0])
const cfg={photoOnly:true,fit:{},head:{shape:{skin:{template:{mono:true}}}}}
assert.equal(coverage(cfg).missing.length,18)
assert.equal(photoPart('head',cfg.head),null)
const empty=forge(cfg)
assert.deepEqual(Object.keys(empty.pieces),[])
empty.dispose()
const legacy=forge({fit:{}})
assert(legacy.pieces.head)
legacy.dispose()
console.log('Missing and preset parts excluded, legacy retained; mask edges preserved')
