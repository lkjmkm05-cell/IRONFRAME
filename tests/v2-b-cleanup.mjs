import assert from 'node:assert/strict'
import { cleanMat } from '../dist/v2/b/cleanup.js'
import { mat, bits, side } from '../dist/v2/b/mat.js'

// Orthographic vertical view, two pixels per mm. Keep the test image
// generator independent of the cleanup code and any marker detector.
const width=480, height=640
const camera={matrix:[4/width,0,0,0, 0,0,1,0, 0,-4/height,0,0, 0,0,0,1]}
const pixel=({x,z})=>({x:width/2+x*2,y:height/2+z*2})
const index=(x,z)=>Math.floor(height/2+z*2)*width+Math.floor(width/2+x*2)
const tags=mat.slice(0,3).map(({id,corners})=>({id,corners:corners.map(pixel)}))
const image={width,height,rgba:new Uint8ClampedArray(width*height*4).fill(255),
  mask:new Uint8Array(width*height),tags}
const ink=[9,12,11]
function rect(x,z,w,h,color,foreground=true) {
  for (let j=0;j<h*2;j++) for (let i=0;i<w*2;i++) {
    const p=index(x+i/2,z+j/2)
    image.rgba.set(color,4*p)
    image.mask[p]=+foreground
  }
}
for (const {x,z,id} of mat) {
  bits(id).forEach((row,j)=>[...row].forEach((bit,i)=>{
    if (bit==='0') rect(x-side/2+i*4,z-side/2+j*4,4,4,ink,!tags.some(t=>t.id===id))
  }))
}
// A dark occluder crosses one code and extends beyond it. A colorful
// occluder crosses another. Neither belongs to the printed pattern.
rect(77,-95,4,54,ink)
rect(-81,-63,4,52,[200,61,48])
rect(-93,-124,186,.5,[135,155,161])
rect(-50,125,100,.5,[98,99,99])
rect(-6,-6,12,12,ink)
const original=image.mask.slice()
const cleaned=cleanMat(image,camera)
assert.notEqual(cleaned,image.mask)
assert.deepEqual(image.mask,original)
assert.deepEqual(cleanMat({...image,mask:cleaned},camera),cleaned)
for (const [x,z] of [[28,-92],[66,66],[-75,-52],[20,-124],[-10,125]]) {
  assert.equal(original[index(x,z)],1)
  assert.equal(cleaned[index(x,z)],0,'printed residue at '+[x,z])
}
for (const [x,z] of [[78,-80],[78,-46],[69,-92],[-80,-52],[-80,-14],[0,1]]) {
  assert.equal(cleaned[index(x,z)],1,'occluder or object lost at '+[x,z])
}
// An isolated black rectangle in place of a marker lacks its white code.
rect(65,65,28,28,ink)
assert.equal(cleanMat(image,camera)[index(66,66)],1)
assert.deepEqual(cleanMat({...image,tags:[]},camera),image.mask)
assert.deepEqual(cleanMat(image,null),image.mask)
const shifted={matrix:camera.matrix.slice()}
shifted.matrix[12]+=.1
assert.deepEqual(cleanMat(image,shifted),image.mask)
assert.deepEqual(cleanMat({...image,rgba:new Uint8Array(image.rgba.length).fill(192)},camera),image.mask)
console.log('1-B mat ink, ruler, occluder protection and uncertain readings passed')
