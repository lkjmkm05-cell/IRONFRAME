// Same-origin messages between the flow page and the review or combat screen.
// Those screens keep working on their own when opened outside the flow.
export const hosted=window.parent!==window&&new URLSearchParams(location.search).has('flow')

export function send(type,data,transfer=[]){
  window.parent.postMessage({flow:type,data},location.origin,transfer)
}
export function receive(source,fn){
  window.addEventListener('message',e=>{
    if(e.origin===location.origin&&e.source===source()&&e.data?.flow)fn(e.data.flow,e.data.data)
  })
}
