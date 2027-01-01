// 부품 종류마다 사진을 어떻게 놓고 찍는지 보여 주는 그림과 말.
const svg=(body,mark='')=>`<svg viewBox="0 0 96 64" aria-hidden="true"><g class="part">${body}</g><g class="mark">${mark}</g></svg>`
const right='<path d="M34 55h26m-6-4 6 4-6 4"/>'
const sword='<path d="M30 28h44q10 0 16-10-1 17-16 20H30z"/><path class="dark" d="M8 30h18v6H8zM26 23h5v20h-5z"/>'
const gun='<path d="M22 20h44v6h24v5H66v6H46l-3 5h-7l2-5h-8l-5 15H14l6-16z"/>'
const shield='<path d="M36 6h24l8 22-9 28H37l-9-28z"/>'
export const guides={
  blade:{
    lead:'칼이나 창만 바닥에 눕혀 위에서 찍으세요.',
    side:['옆면','칼끝이 오른쪽',svg(sword,right)],
    back:['반대쪽','그대로 뒤집기',svg(`<g transform="matrix(1 0 0 -1 0 62)">${sword}</g>`,'<path d="M56 50a8 8 0 1 1-4-7m1-5v6h-6"/>')],
    top:['두께','날을 세워서',svg('<path d="M30 30h58l4 2-4 2H30z"/><path class="dark" d="M8 29h18v6H8zM26 26h5v12h-5z"/>')],
    tip:'칼끝 반대로',over:'날 위아래 바꾸기',
    check:'칼끝이 로봇 앞을 향하지 않으면 ‘칼끝 반대로’를 누르세요.'
  },
  sheath:{
    lead:'칼집만 따로 놓고 입구가 왼쪽을 향하게 찍으세요.',
    side:['옆면','입구가 왼쪽',svg('<path d="M9 24h7v16H9zM16 27h70v10H16z"/>',right)],
    back:['반대쪽','그대로 뒤집기',svg('<path d="M9 24h7v16H9zM16 27h70v10H16z"/>')],
    top:['두께','얇은 쪽',svg('<path d="M9 29h77v6H9z"/>')],
    tip:'입구 반대로',over:'위아래 바꾸기',check:'입구가 앞으로 오게 맞추세요.'
  },
  gun:{
    lead:'총만 바닥에 눕혀 위에서 찍으세요.',
    side:['옆면','총구 오른쪽, 손잡이 아래',svg(gun,right)],
    back:['반대쪽','뒤집어서 총구 왼쪽',svg(`<g transform="matrix(-1 0 0 1 98 0)">${gun}</g>`,'<path d="M60 58H34m6-4-6 4 6 4"/>')],
    top:['두께','총 등이 보이게',svg('<path d="M14 26h52v3h24v6H66v3H14z"/>')],
    tip:'총구 반대로',over:'총 위아래 바꾸기',
    check:'총구가 로봇 앞을 향하지 않으면 ‘총구 반대로’를 누르세요.'
  },
  shield:{
    lead:'방패만 바닥에 놓고 위에서 찍으세요.',
    side:['바깥면','방패 위쪽이 위로',svg(shield,'<path d="M82 46V18m-4 6 4-6 4 6"/>')],
    back:['안쪽 면','팔에 닿는 면',svg(shield+'<path class="dark" d="M42 18h12v22H42z"/>','<path d="M82 46V18m-4 6 4-6 4 6"/>')],
    top:['두께','옆에서 얇게',svg('<path d="M8 32 48 24l40 8v4H8z"/><path class="dark" d="M36 36h22v7H36z"/>')],
    tip:null,over:'위아래 바꾸기',
    check:'방패가 거꾸로면 ‘위아래 바꾸기’를 누르세요.'
  }
}
// 찍은 방향이 반대일 때 한 번에 바로잡는다. 잡는 곳을 직접 고르지 않았다면 그 자리도 함께 옮긴다.
export function turned(type,adjust,which,grips){
  const {flip,turn,held}=adjust
  // 방패는 거울처럼 바꾸면 무늬와 글자가 뒤집히므로 반 바퀴 돌린다.
  if(type==='shield')return {flip:!flip,turn:!turn}
  if(which==='tip'&&grips&&!held)return {flip:!flip,...grips[flip?'right':'left']}
  if(which==='tip')return {flip:!flip,...(held?{}:{u:1-adjust.u})}
  return {turn:!turn,...(held?{}:{v:1-adjust.v})}
}
