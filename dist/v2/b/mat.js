// Millimetres. X points right, Z points to the photographer at 0°, Y is up.
const ids = [5,542,111,699,34,329,399,725,145,280,352,382,436,548,57,90]
export const side = 28
export const mat = []
for (let j=-2; j<=2; j++) for (let i=-2; i<=2; i++) {
  if (Math.max(Math.abs(i),Math.abs(j)) < 2) continue
  const x=39.5*i, z=39.5*j
  const corners=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>({x:x+u*side/2,z:z+v*side/2}))
  mat.push({id:ids[mat.length],x,z,corners})
}

export function bits(id) {
  const codes=['10000','10111','01001','01110']
  return ['0000000', ...[8,6,4,2,0].map(shift=>'0'+codes[(id>>shift)&3]+'0'),'0000000']
}

export function sheet() {
  const text=(x,y,size,label,anchor='middle',weight=500,fill='#263c44')=>
    `<text x="${x}" y="${y}" text-anchor="${anchor}" font-size="${size}" font-weight="${weight}" fill="${fill}">${label}</text>`
  let out='<svg xmlns="http://www.w3.org/2000/svg" width="210mm" height="297mm" viewBox="0 0 210 297" font-family="Noto Sans CJK KR, sans-serif"><rect width="210" height="297" fill="white"/>'
  out+=text(12,16,5.3,'IRONFRAME', 'start',900)
  out+=text(198,16,3.6,'사진 복원  /  1-B     •     A4  /  01','end',700)
  out+='<path stroke="#879ba1" stroke-width=".28" d="M12 21H198"/>'
  out+=text(12,30,4.3,'촬영용 마커 매트','start',700)
  out+=text(12,37,3.3,'매트와 기체를 함께 고정하세요. 검은 마커를 접거나 자르지 마세요.','start')
  out+=text(198,37,3.3,'후면  180°','end',700)
  out+='<g transform="translate(105 145)">'
  for (const {x,z,id} of mat) {
    out+=`<g transform="translate(${x-14} ${z-14})"><rect width="28" height="28" fill="black"/>`
    bits(id).forEach((row,y)=>{
      for(const run of row.matchAll(/1+/g)) out+=`<rect x="${4*run.index}" y="${4*y}" width="${4*run[0].length}" height="4" fill="white"/>`
    })
    out+='</g>'
  }
  out+='<g stroke="#a5b3b7" fill="none" stroke-width=".28"><circle r="3"/><path d="M-8 0H8M0-8V8M0 11V19M-2 17L0 19L2 17"/></g>'
  for(let k=0; k<8; k++) {
    const a=k*Math.PI/4,r=k%2?69:54
    out+=text((r*Math.sin(a)).toFixed(2),(r*Math.cos(a)+1).toFixed(2),3.6,k*45+'°','middle',600,'#73868d')
  }
  out+='</g>'
  out+=text(105,248,4.1,'정면  0°   ·   기체가 이쪽을 바라보게 놓으세요','middle',700)
  out+=text(105,257,3.3,'정면에서 오른쪽으로 45°씩 이동  /  낮은 각도 8장  +  위 대각선 8장  +  수직 윗면 1장')
  out+='<path d="M55 270H155M55 267V273M155 267V273" stroke="black" stroke-width=".25"/>'
  for(let x=65;x<155;x+=10) out+=`<path d="M${x} 268V270" stroke="black" stroke-width=".22"/>`
  out+=text(105,278,3.5,'100 mm  ·  눈금 양 끝의 중심 간 거리','middle',700)
  out+=text(105,285,3.2,'A4 세로  |  실제 크기 100%  |  페이지에 맞춤 끄기')
  return out+'</svg>'
}
