// 사진 한 장을 깊이 계산·합치기·색에서 모두 빼고, 그 자리에서 그려 실제 사진과 비교한다.
import fs from 'fs';import {W,N} from './mvs.mjs';import {load,pic,fill,draw} from './fill.mjs';import {trust,fills,build,sources,paint,masks,raster} from './fuse.mjs';import {save} from './bmp.mjs'
const shift=new Function('W','N',fs.readFileSync(new URL('./shift.js',import.meta.url),'utf8')+';return shift')(W,N),md=(a,f=.5)=>{const s=a.map(x=>x[0]).sort((x,y)=>x-y);return s[s.length*f|0]},[,,f,ti,out]=process.argv,t=+ti-1,L=load(f),F=await fills(f,L.use);if(out==='-')process.exit()
const K=trust(L.cams,L.use,F,masks(L.cams,L.use)),M=build(L.cams,L.use,F,{K}),c=L.cams[t],p=paint(M,M.n,c,sources(M,L.cams,L.use,K)),act=pic(t,L.cams),m=masks(L.cams,[t])[0],box=(x,y)=>m[y*W+x]===1&&x>133&&x<427&&y>169&&y<472,H=312
let all=0,hit=0;for(let y=170;y<472;y++)for(let x=134;x<427;x++)if(box(x,y)){all++;if(p.z[y*W+x]<1e8)hit++}
// 정면 사진 한 장만 쓴 전 단계와 비교
const i3=L.use.indexOf(2),one=draw(L.cams[2],F[i3].d,pic(2,L.cams),c);let hit1=0;for(let y=170;y<472;y++)for(let x=134;x<427;x++)if(box(x,y)&&one.z[y*W+x]<1e8)hit1++
const a=shift(one.img,one.z,act,box),b=shift(p.img,p.z,act,box),s=v=>`중앙 ${(100*md(v)/H).toFixed(1)}% 심한10% ${(100*md(v,.9)/H).toFixed(1)}% 조각 ${v.length}`;console.log(`사진 ${t+1} | 정면 한 장: ${s(a)} 채움 ${(100*hit1/all).toFixed(0)}% | 합친 머리: ${s(b)} 채움 ${(100*hit/all).toFixed(0)}%`)
{let a=0,h=0;for(let y=8;y<170;y++)for(let x=8;x<W-8;x++)if(m[y*W+x]===1){a++;if(p.z[y*W+x]<1e8)h++}console.log('   뿔 자리 채움',(100*h/a).toFixed(0)+'%')}
save(out,W*3,W,(x,y)=>{const k=x/W|0,q=y*W+x%W,I=[act,p.img,null][k];if(k===2)return p.z[q]<1e8||p.z[q]>1.5e9?Array(3).fill(Math.max(12,Math.min(255,235*p.gray[q]))):[60,70,90];return k&&p.z[q]>1e8?[60,70,90]:[I[3*q],I[3*q+1],I[3*q+2]]})
{const A=new Map(a.map(v=>[v[1]+','+v[2],v[0]])),p=b.filter(v=>A.has(v[1]+','+v[2])).map(v=>[A.get(v[1]+','+v[2]),v[0]]),m=k=>(100*md(p.map(v=>[v[k]]))/H).toFixed(1);console.log(`   같은 조각 ${p.length}개만: 한 장 ${m(0)}% → 합침 ${m(1)}% 나아짐 ${(100*p.filter(v=>v[1]<v[0]-3).length/p.length).toFixed(0)}% 나빠짐 ${(100*p.filter(v=>v[1]>v[0]+3).length/p.length).toFixed(0)}%`)}
