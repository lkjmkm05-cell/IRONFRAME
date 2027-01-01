import test from 'node:test'
import assert from 'node:assert/strict'
import {hangar,settle} from '../dist/v2/auto/hangar.js'

// IndexedDB처럼 값을 복사해 보관하는 메모리 저장소.
function memory(){
  const data={cards:new Map(),bodies:new Map(),gear:new Map()}
  return {data,full:false,
    async all(){return structuredClone([...data.cards.values()])},
    async read(store,id){return structuredClone(data[store].get(id))},
    async write(entries){
      if(this.full)throw new DOMException('가득 참','QuotaExceededError')
      for(const [store,value] of entries)data[store].set(value.id,structuredClone(value))
    },
    async drop(id){for(const m of Object.values(data))m.delete(id)}}
}
const body=n=>({rig:{keys:['chest'],height:n},labels:Uint8Array.of(0,0),packed:Float32Array.of(n,2,3),manual:new Set([1])})
const gun={type:'gun',adjust:{angle:-80,scale:1},mesh:{position:Float32Array.of(1)}}

test('저장한 로봇을 모양, 무기, 고친 관절까지 그대로 연다',async()=>{
  let time=100
  const garage=hangar(memory(),()=>time++),id=await garage.add(body(1),null,{})
  await garage.gear(id,{right:gun})
  await garage.body(id,body(5))
  const saved=await garage.open(id)
  assert.deepEqual(saved.body,body(5))
  assert.deepEqual(saved.slots,{right:gun})
  assert.deepEqual((await garage.list()).map(c=>[c.name,c.gear]),[['로봇 1',['gun']]])
})

test('이름은 겹치지 않고 최근에 쓴 로봇이 앞에 온다',async()=>{
  let time=100
  const garage=hangar(memory(),()=>time++)
  const a=await garage.add(body(1)),b=await garage.add(body(2)),c=await garage.add(body(3))
  await garage.rename(a,'건담')
  await garage.remove(b)
  const d=await garage.add(body(4))
  await garage.open(a)
  assert.deepEqual((await garage.list()).map(c=>c.name),['건담','로봇 4','로봇 3'])
  assert.equal(new Set([a,c,d]).size,3)
})

test('같은 순간에 저장해도 서로 덮어쓰지 않는다',async()=>{
  const garage=hangar(memory(),()=>7),ids=await Promise.all([garage.add(body(1)),garage.add(body(2))])
  assert.notEqual(...ids)
  assert.deepEqual((await garage.open(ids[0])).body,body(1))
  assert.deepEqual((await garage.open(ids[1])).body,body(2))
})

test('지운 로봇은 늦게 온 저장으로 되살아나지 않는다',async()=>{
  const store=memory(),garage=hangar(store),id=await garage.add(body(1))
  const removing=garage.remove(id),late=garage.gear(id,{right:gun})
  await removing
  assert.equal(await late,false)
  for(const m of Object.values(store.data))assert.equal(m.size,0)
  await assert.rejects(garage.open(id),/찾지 못했습니다/)
})

test('공간이 모자라 실패해도 전에 저장한 것은 남고 다음 저장은 된다',async()=>{
  const store=memory(),garage=hangar(store),id=await garage.add(body(1))
  store.full=true
  await assert.rejects(garage.add(body(2)),{name:'QuotaExceededError'})
  assert.deepEqual((await garage.open(id)).body,body(1))
  store.full=false
  await garage.add(body(3))
  assert.equal((await garage.list()).length,2)
})

test('연달아 바뀐 값은 마지막 것만 저장하고 나갈 때는 바로 저장한다',async()=>{
  const saved=[],late=settle((...v)=>{saved.push(v)},20)
  for(let i=0;i<5;i++)late.push(1,i)
  assert.deepEqual(saved,[])
  await new Promise(ok=>setTimeout(ok,60))
  assert.deepEqual(saved,[[1,4]])
  late.push(1,9);late.flush();late.flush()
  assert.deepEqual(saved,[[1,4],[1,9]])
})
