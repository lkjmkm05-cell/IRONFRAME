// 사용법: node tools/quantize-isnet.mjs isnet-general-use.onnx isnet.onnx
// ONNX 가중치만 채널별 int8로 바꾼다. 실행할 때 Cast와 Mul로 되돌리므로 계산은 float32 그대로다.
import fs from 'fs'
const src=fs.readFileSync(process.argv[2])
const varint=(b,o)=>{let v=0n,s=0n;for(;;){const x=b[o++];v|=BigInt(x&127)<<s;if(!(x&128))return [Number(v),o];s+=7n}}
function* fields(b){let o=0;while(o<b.length){const s=o;let k;[k,o]=varint(b,o);const f=k>>>3,w=k&7;let v;if(w===0)[v,o]=varint(b,o);else if(w===2){let n;[n,o]=varint(b,o);v=b.subarray(o,o+n);o+=n}else if(w===5){v=b.subarray(o,o+4);o+=4}else{v=b.subarray(o,o+8);o+=8}yield {f,w,v,raw:b.subarray(s,o)}}}
const enc=n=>{const a=[];n=BigInt(n);do{let x=Number(n&127n);n>>=7n;a.push(n?x|128:x)}while(n);return Buffer.from(a)}
const len=(f,b)=>{b=Buffer.isBuffer(b)?b:Buffer.from(b);return Buffer.concat([enc(f<<3|2),enc(b.length),b])},num=(f,v)=>Buffer.concat([enc(f<<3),enc(v)])
const tensor=(name,dims,type,raw)=>Buffer.concat([...dims.map(d=>num(1,d)),num(2,type),len(8,name),len(9,raw)])
const out=[];let info={n:0,outs:[]}
for(const m of fields(src)){if(m.f===8)info.opset=[...fields(m.v)].filter(x=>x.f===2).map(x=>x.v);if(m.f!==7){out.push(m.raw);continue}
 const heads=[],rest=[];let outputs=0
 for(const g of fields(m.v)){
  if(g.f===12){if(outputs++===0)rest.push(g.raw);continue}
  if(g.f===5){const t={dims:[]};for(const x of fields(g.v)){if(x.f===1){if(x.w===0)t.dims.push(x.v);else{let o=0;while(o<x.v.length){let d;[d,o]=varint(x.v,o);t.dims.push(d)}}}if(x.f===2)t.type=x.v;if(x.f===8)t.name=x.v.toString();if(x.f===9)t.raw=x.v}
   const total=t.dims.reduce((a,b)=>a*b,1)
   if(t.type===1&&t.raw&&t.dims.length===4&&total>2000){const a=new Float32Array(new Uint8Array(t.raw).buffer),C=t.dims[0],k=total/C,q=Buffer.alloc(total),s=new Float32Array(C)
    for(let c=0;c<C;c++){let hi=0;for(let i=0;i<k;i++)hi=Math.max(hi,Math.abs(a[c*k+i]));s[c]=hi/127||1;for(let i=0;i<k;i++)q.writeInt8(Math.max(-127,Math.min(127,Math.round(a[c*k+i]/s[c]))),c*k+i)}
    rest.push(len(5,tensor(t.name+'_i8',t.dims,3,q)),len(5,tensor(t.name+'_s',[C,1,1,1],1,Buffer.from(s.buffer))))
    heads.push(len(1,Buffer.concat([len(1,t.name+'_i8'),len(2,t.name+'_f'),len(4,'Cast'),len(5,Buffer.concat([len(1,'to'),num(3,1),num(20,2)]))])),len(1,Buffer.concat([len(1,t.name+'_f'),len(1,t.name+'_s'),len(2,t.name),len(4,'Mul')])));info.n++;(info.done??=new Set()).add(t.name);continue}}
  if(g.f===1){const parts=[...fields(g.v)];if(parts.some(x=>x.f===4&&x.v.toString()==='MaxPool')){rest.push(len(1,Buffer.concat(parts.map(x=>x.f===5&&[...fields(x.v)].some(y=>y.f===1&&y.v.toString()==='ceil_mode')?(info.pool=(info.pool??0)+1,Buffer.alloc(0)):x.raw))));continue}}
  rest.push(g.raw)}
 // 가중치 이름이 그래프 입력에도 있으면 제거한다.
 const clean=[];for(const r of rest){const [g]=fields(r);if(g.f===11){const [x]=[...fields(g.v)].filter(x=>x.f===1);if(info.done.has(x.v.toString()))continue;info.outs.push(x.v.toString())}clean.push(r)}
 out.push(len(7,Buffer.concat([...heads,...clean])))}
const o=Buffer.concat(out);fs.writeFileSync(process.argv[3],o);console.log('pool',info.pool,info.n,info.opset,info.outs.slice(0,3),(o.length/1e6).toFixed(1)+'MB')
