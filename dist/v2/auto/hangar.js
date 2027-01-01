// 만든 로봇을 이 기기의 브라우저에만 저장한다. 사진 원본은 저장하지 않는다.
// 목록은 작은 카드만 읽고, 모양과 무기는 고른 뒤에 읽는다. tests/v2-auto-hangar.mjs에서는 메모리 저장소로 검사한다.
const stores=['cards','bodies','gear']

export function database(){
  let opening
  const open=()=>opening??=new Promise((ok,no)=>{
    const ask=indexedDB.open('ironframe-robots',1)
    ask.onupgradeneeded=()=>{for(const s of stores)ask.result.createObjectStore(s,{keyPath:'id'})}
    ask.onsuccess=()=>{
      // 다른 탭이 저장소를 고치거나 지울 때 막지 않는다.
      ask.result.onversionchange=()=>{ask.result.close();opening=null}
      ok(ask.result)
    }
    ask.onerror=()=>{opening=null;no(ask.error)}
    ask.onblocked=()=>{opening=null;no(Error('다른 탭이 저장소를 쓰고 있습니다.'))}
  })
  async function run(mode,work){
    const t=(await open()).transaction(stores,mode)
    return new Promise((ok,no)=>{
      const ask=work(k=>t.objectStore(k))
      t.oncomplete=()=>ok(ask?.result)
      t.onerror=t.onabort=()=>no(t.error??Error('저장소를 쓸 수 없습니다.'))
    })
  }
  return {
    all:()=>run('readonly',s=>s('cards').getAll()),
    read:(store,id)=>run('readonly',s=>s(store).get(id)),
    // 한 번에 모두 쓰거나 하나도 쓰지 않는다.
    write:entries=>run('readwrite',s=>{for(const [store,value] of entries)s(store).put(value)}),
    drop:id=>run('readwrite',s=>{for(const store of stores)s(store).delete(id)})
  }
}

export function hangar(store=database(),now=Date.now){
  // 쓰기는 요청한 순서대로 하나씩 한다. 앞의 실패가 뒤를 막지 않는다.
  let tail=Promise.resolve()
  const queue=work=>{
    const next=tail.then(work)
    tail=next.catch(()=>{})
    return next
  }
  const edit=(id,change,more=[])=>queue(async()=>{
    const card=await store.read('cards',id)
    // 그사이 지운 로봇을 되살리지 않는다.
    if(!card)return false
    await store.write([['cards',{...card,...change}],...more])
    return true
  })
  return {
    list:async()=>(await store.all()).sort((a,b)=>b.used-a.used),
    add:(body,thumb,slots={})=>queue(async()=>{
      const cards=await store.all(),time=now()
      const number=1+Math.max(0,...cards.map(c=>Number(c.name.match(/^로봇 (\d+)$/)?.[1]??0)))
      let id=time
      while(cards.some(c=>c.id===id))id++
      await store.write([['cards',{id,name:'로봇 '+number,made:time,used:time,thumb,gear:kinds(slots)}],['bodies',{...body,id}],['gear',{id,slots}]])
      return id
    }),
    body:(id,body)=>edit(id,{},[['bodies',{...body,id}]]),
    gear:(id,slots)=>edit(id,{gear:kinds(slots)},[['gear',{id,slots}]]),
    rename:(id,name)=>edit(id,{name}),
    remove:id=>queue(()=>store.drop(id)),
    open:id=>queue(async()=>{
      const [card,body,gear]=await Promise.all(['cards','bodies','gear'].map(s=>store.read(s,id)))
      if(!card||!body)throw Error('저장한 로봇을 찾지 못했습니다.')
      await store.write([['cards',{...card,used:now()}]]).catch(()=>{})
      const {id:_,...rest}=body
      return {body:rest,slots:gear?.slots??{}}
    })
  }
}
const kinds=slots=>Object.values(slots).map(item=>item.type)

// 슬라이더를 끄는 동안의 수많은 변경을 묶어 마지막 것만 저장한다.
export function settle(save,wait=150){
  let timer,next
  const flush=()=>{
    clearTimeout(timer)
    const run=next
    next=null
    return run?save(...run):undefined
  }
  return {push(...args){clearTimeout(timer);next=args;timer=setTimeout(flush,wait)},flush,
    cancel(){clearTimeout(timer);next=null}}
}
