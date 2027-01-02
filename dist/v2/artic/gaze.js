import * as T from '../../t.js'
import {grid} from './glide.js'

// 찍은 방향에서 멀어지면 투영한 사진이 오히려 어긋나므로 구운 색으로 돌아간다.
const near=.87,far=.6
// 무늬가 맞는 곳은 넓게 섞고, 맞는 무늬를 찾지 못한 곳은 겹쳐 보이지 않도록 한가운데에서만 짧게 섞는다.
const slow=.25,quick=.43
const smooth=(a,b,v)=>{const t=Math.max(0,Math.min(1,(v-a)/(b-a)));return t*t*(3-2*t)}
const turn=2*Math.PI

// 돌리는 동안에는 겹침보다 갑작스러운 변화가 눈에 띄고, 멈추면 그 반대다.
// 1초에 도는 각도(라디안)로 섞는 폭을 넓혔다가, 멈추면 천천히 또렷한 상태로 돌아온다.
export function hasten(value,speed,dt){
  const goal=Math.max(0,Math.min(1,(speed-.2)/.7))
  return goal+(value-goal)*Math.exp(-dt/(goal>value?.12:.3))
}

// 보는 방향에서 쓸 사진과 비율. 셰이더와 같은 식이며 시험에서 쓴다.
// t는 앞 사진에서 뒤 사진까지 돌아간 정도, mix는 뒤 사진의 비율, over는 윗면 사진의 비율이다.
export function choose({pairs,top},toward,eye,trust=0,haste=0){
  const at=Math.atan2(eye[0],eye[2]),dot=i=>toward[i][0]*eye[0]+toward[i][1]*eye[1]+toward[i][2]*eye[2]
  let pair=pairs[0],t=0
  for(const p of pairs){
    const gone=((at-p.start)%turn+turn)%turn
    if(gone<p.span){pair=p;t=gone/p.span}
  }
  const lo=(quick+(slow-quick)*trust)*(1-haste),angle=v=>Math.acos(Math.max(-1,Math.min(1,v)))
  const ring=angle(Math.max(dot(pair.a),dot(pair.b))),above=top<0?1:angle(dot(top))
  return {a:pair.a,b:pair.b,t,mix:smooth(lo,1-lo,t),over:top<0?0:smooth(.46,.54,ring/Math.max(1e-5,ring+above))}
}

// 얼굴 칸을 열지 못하면 얼굴도 사진 모음의 색을 쓴다.
async function openFace(face){
  if(!face?.tiles.length)return null
  const url=URL.createObjectURL(face.image),img=new Image()
  img.src=url
  try{await img.decode()}catch{return null}finally{URL.revokeObjectURL(url)}
  const map=new T.Texture(img)
  map.flipY=false;map.anisotropy=4;map.minFilter=T.LinearMipmapLinearFilter;map.needsUpdate=true
  return {tiles:face.tiles,map}
}
export async function openAngles({image,glide,face,...rest}){
  const url=URL.createObjectURL(image),img=new Image()
  img.src=url
  try{await img.decode()}finally{URL.revokeObjectURL(url)}
  const texture=new T.Texture(img)
  texture.colorSpace=T.SRGBColorSpace;texture.flipY=false;texture.anisotropy=4
  texture.minFilter=T.LinearMipmapLinearFilter;texture.needsUpdate=true
  const {data,width,height,...way}=glide
  const map=new T.DataTexture(Uint16Array.from(data,T.DataUtils.toHalfFloat),width,height,T.RGBAFormat,T.HalfFloatType)
  map.minFilter=map.magFilter=T.LinearFilter;map.needsUpdate=true
  const closer=await openFace(face)
  return {...rest,texture,haste:{value:0},glide:{...way,map},face:closer,dispose(){texture.dispose();map.dispose();closer?.map.dispose()}}
}

// 정점은 관절을 움직이기 전의 좌표라서, 그 좌표를 사진에 투영하면 동작 중에도 무늬가 붙어 있다.
// 카메라도 파츠마다 같은 좌표로 되돌려, 팔을 들면 팔에 맞는 사진을 고른다.
export function applyAngles(s,{haste,texture,matrices,toward,center,face,glide:{map,pairs,top}}){
  const n=matrices.length,m=pairs.length,f=face?.tiles.length??0
  if(f){
    s.uniforms.faceMap={value:face.map}
    s.uniforms.faceFrom={value:face.tiles.map(t=>new T.Vector4(...t.from))}
    s.uniforms.faceTo={value:face.tiles.map(t=>new T.Vector4(...t.to))}
  }
  // 얼굴 칸에는 모음과의 차이가 화면 색 그대로 적혀 있다.
  const closer=(color,at,id)=>f?`closer(${color},${at},${id})`:color
  s.uniforms.gazeHaste=haste
  s.uniforms.gazeMap={value:texture}
  s.uniforms.glideMap={value:map}
  s.uniforms.gazeMatrix={value:matrices.map(v=>new T.Matrix4().fromArray(v))}
  s.uniforms.gazeToward={value:toward.map(d=>new T.Vector3(...d))}
  s.uniforms.gazeCenter={value:new T.Vector3(...center)}
  s.uniforms.glideMatrix={value:pairs.map(p=>new T.Matrix4().fromArray(p.matrix))}
  s.uniforms.glidePair={value:pairs.map(p=>new T.Vector4(p.a,p.b,p.start,p.span))}
  s.vertexShader=`
attribute float sight;
uniform mat4 gazeMatrix[${n}];
uniform vec3 gazeToward[${n}];
uniform vec3 gazeCenter;
uniform mat4 glideMatrix[${m}];
uniform vec4 glidePair[${m}];
uniform sampler2D glideMap;
uniform float gazeHaste;
varying vec3 vGazeA;
varying vec3 vGazeB;
varying vec3 vGazeC;
varying vec4 vGlide;
varying vec4 vTone;
flat varying vec4 vGaze;
${f?'flat varying vec2 vShot;':''}
float sees(int i){return step(.5,mod(floor(sight/exp2(float(i))),2.));}
`+s.vertexShader.replace('#include <project_vertex>',`#include <project_vertex>
  vec4 gazeAt=vec4(position,1.);
  vec3 gazeEye=normalize((inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz-gazeCenter);
  float gazeTurn=atan(gazeEye.x,gazeEye.z),gazeT=0.;
  int gp=0;
  for(int i=0;i<${m};i++){
    float gone=mod(gazeTurn-glidePair[i].z,${turn});
    if(gone<glidePair[i].w){gp=i;gazeT=gone/glidePair[i].w;}
  }
  int ga=int(glidePair[gp].x+.5),gb=int(glidePair[gp].y+.5);
  float ring=max(dot(gazeEye,gazeToward[ga]),dot(gazeEye,gazeToward[gb]));
  vec4 pa=gazeMatrix[ga]*gazeAt,pb=gazeMatrix[gb]*gazeAt,pm=glideMatrix[gp]*gazeAt;
  // 한가운데 화면에서 다른 부품 뒤에 숨는 점은 그 부품의 이동량을 따라가지 않는다.
  vec2 cellAt=clamp(pm.xy/pm.w,${(.5/grid).toFixed(6)},${(1-.5/grid).toFixed(6)});
  vec2 glideAt=vec2(cellAt.x/3.,(cellAt.y+float(gp))/${m}.);
  vec4 trust=texture2D(glideMap,glideAt+vec2(1./3.,0.));
  float front=trust.y>0.?1.-smoothstep(.015,.035,abs(pm.w/trust.y-1.)):0.;
  vGlide=texture2D(glideMap,glideAt)*front*2.*vec4(gazeT,gazeT,1.-gazeT,1.-gazeT);
  float lo=mix(${quick},${slow},trust.x*front)*(1.-gazeHaste);
  vTone=vec4(texture2D(glideMap,glideAt+vec2(2./3.,0.)).rgb*front,smoothstep(lo,1.-lo,gazeT));
  vGazeA=pa.xyw;vGazeB=pb.xyw;vGazeC=vec3(0.,0.,1.);
${f?'  vShot=vec2(ga,gb);':''}
  // 한쪽 사진에만 보이는 면은 그 사진에서 멀어지는 동안 구운 색으로 넘긴다.
  float sa=sees(ga),sb=sees(gb),only=sa>.5?1.-smoothstep(.55,.95,gazeT):smoothstep(.05,.45,gazeT);
  vGaze=vec4(sa,sb,(sa*sb>.5?1.:only)*max(sa,sb)*smoothstep(${far},${near},ring),0.);
${top<0?'':`  float above=dot(gazeEye,gazeToward[${top}]),ar=acos(clamp(ring,-1.,1.)),at=acos(clamp(above,-1.,1.));
  vGazeC=(gazeMatrix[${top}]*gazeAt).xyw;
  vGaze.w=sees(${top})*smoothstep(.46,.54,ar/max(1e-5,ar+at))*smoothstep(${far},${near},above);`}`)
  s.fragmentShader=`
uniform sampler2D gazeMap;
varying vec3 vGazeA;
varying vec3 vGazeB;
varying vec3 vGazeC;
varying vec4 vGlide;
varying vec4 vTone;
flat varying vec4 vGaze;
${f?`flat varying vec2 vShot;
uniform sampler2D faceMap;
uniform vec4 faceFrom[${f}];
uniform vec4 faceTo[${f}];
vec3 closer(vec3 color,vec2 at,float id){
  vec2 dx=dFdx(at),dy=dFdy(at);
${face.tiles.map((t,i)=>`  if(abs(id-${t.layer}.)<.5){
    vec2 q=(at-faceFrom[${i}].xy)*faceFrom[${i}].zw,k=faceFrom[${i}].zw*faceTo[${i}].zw;
    if(q.x>0.&&q.y>0.&&q.x<1.&&q.y<1.){
      vec3 add=(textureGrad(faceMap,faceTo[${i}].xy+q*faceTo[${i}].zw,dx*k,dy*k).rgb*255.-128.)*2./255.;
      vec3 shown=mix(color*12.92,1.055*pow(max(color,0.0031308),vec3(1./2.4))-.055,step(.0031308,color));
      shown=clamp(shown+add,0.,1.);
      return mix(shown/12.92,pow((shown+.055)/1.055,vec3(2.4)),step(.04045,shown));
    }
  }`).join('\n')}
  return color;
}`:''}
`+s.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
  vec2 shotA=vGazeA.xy/vGazeA.z+vGlide.xy,shotB=vGazeB.xy/vGazeB.z+vGlide.zw;
  vec3 gazeA=texture2D(gazeMap,shotA).rgb,gazeB=texture2D(gazeMap,shotB).rgb;
${f?`  gazeA=${closer('gazeA','shotA','vShot.x')};gazeB=${closer('gazeB','shotB','vShot.y')};`:''}
  vec3 gazeRing=vGaze.x*vGaze.y>.5?mix(gazeA+vTone.rgb*vTone.a,gazeB-vTone.rgb*(1.-vTone.a),vTone.a):vGaze.x>.5?gazeA:gazeB;
  diffuseColor.rgb=mix(diffuseColor.rgb,max(gazeRing,0.)*diffuse,vGaze.z);
${top<0?'':'  diffuseColor.rgb=mix(diffuseColor.rgb,texture2D(gazeMap,vGazeC.xy/vGazeC.z).rgb*diffuse,vGaze.w);'}`)
}
