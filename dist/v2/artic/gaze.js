import * as T from '../../t.js'

// 찍은 방향에서 멀어지면 투영한 사진이 오히려 어긋나므로 구운 색으로 돌아간다.
const near=.87,far=.6
// 이웃한 두 사진의 한가운데에서만 좁게 섞는다. 넓게 섞으면 뿔이나 눈이 둘로 보인다.
const seam=.47

// 보는 방향에 가장 가까운 두 사진과 섞는 비율. 셰이더와 같은 식이며 시험에서 쓴다.
export function choose(toward,eye){
  const order=toward.map((d,i)=>({i,dot:d[0]*eye[0]+d[1]*eye[1]+d[2]*eye[2]})).sort((a,b)=>b.dot-a.dot)
  const [a,b]=order,x=Math.acos(Math.min(1,a.dot)),y=b?Math.acos(Math.min(1,b.dot)):x
  const t=b?x/Math.max(1e-5,x+y):0
  const k=Math.max(0,Math.min(1,(t-seam)/(.5-seam)))
  return {first:a.i,second:b?.i??a.i,mix:.5*k}
}

export async function openAngles({image,...rest}){
  const url=URL.createObjectURL(image),img=new Image()
  img.src=url
  try{await img.decode()}finally{URL.revokeObjectURL(url)}
  const texture=new T.Texture(img)
  texture.colorSpace=T.SRGBColorSpace;texture.flipY=false;texture.anisotropy=4
  texture.minFilter=T.LinearMipmapLinearFilter;texture.needsUpdate=true
  return {...rest,texture}
}

// 정점은 관절을 움직이기 전의 좌표라서, 그 좌표를 사진에 투영하면 동작 중에도 무늬가 붙어 있다.
// 카메라도 파츠마다 같은 좌표로 되돌려, 팔을 들면 팔에 맞는 사진을 고른다.
export function applyAngles(s,{texture,matrices,toward,center}){
  const n=matrices.length
  s.uniforms.gazeMap={value:texture}
  s.uniforms.gazeMatrix={value:matrices.map(m=>new T.Matrix4().fromArray(m))}
  s.uniforms.gazeToward={value:toward.map(d=>new T.Vector3(...d))}
  s.uniforms.gazeCenter={value:new T.Vector3(...center)}
  s.vertexShader=`
attribute float sight;
uniform mat4 gazeMatrix[${n}];
uniform vec3 gazeToward[${n}];
uniform vec3 gazeCenter;
varying vec3 vGazeA;
varying vec3 vGazeB;
flat varying vec3 vGaze;
bool sees(int i){return mod(floor(sight/exp2(float(i))),2.)>.5;}
`+s.vertexShader.replace('#include <project_vertex>',`#include <project_vertex>
  vec3 gazeEye=normalize((inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz-gazeCenter);
  int ga=0,gb=0;float da=-2.,db=-2.;
  for(int i=0;i<${n};i++){
    float d=dot(gazeEye,gazeToward[i]);
    if(d>da){db=da;gb=ga;da=d;ga=i;}
    else if(d>db){db=d;gb=i;}
  }
  float aa=acos(clamp(da,-1.,1.)),ab=acos(clamp(db,-1.,1.));
  float gazeMix=.5*clamp((aa/max(1e-5,aa+ab)-${seam})/${(.5-seam).toFixed(4)},0.,1.);
  vec4 pa=gazeMatrix[ga]*vec4(position,1.),pb=gazeMatrix[gb]*vec4(position,1.);
  vGazeA=pa.xyw;vGazeB=pb.xyw;
  vGaze=vec3(sees(ga)?1.-gazeMix:0.,sees(gb)?max(gazeMix,.001)*smoothstep(${far},${near},db):0.,smoothstep(${far},${near},da));`)
  s.fragmentShader=`
uniform sampler2D gazeMap;
varying vec3 vGazeA;
varying vec3 vGazeB;
flat varying vec3 vGaze;
`+s.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
  vec3 gazeA=texture2D(gazeMap,vGazeA.xy/vGazeA.z).rgb,gazeB=texture2D(gazeMap,vGazeB.xy/vGazeB.z).rgb;
  float gazeSum=vGaze.x+vGaze.y;
  if(gazeSum>0.)diffuseColor.rgb=mix(diffuseColor.rgb,(gazeA*vGaze.x+gazeB*vGaze.y)/gazeSum,vGaze.x>0.?vGaze.z:min(1.,vGaze.y*1000.)*vGaze.z);`)
}
