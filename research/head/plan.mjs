// 촬영 안내에 적힌 각도. 사진에서 읽은 값은 쓰지 않는다.
export const EL=[10,45,-5],AZ=[-50,-25,0,25,50]
const J=+(process.env.JIT??0),rnd=k=>{const v=Math.sin(J*91.7+k*47.3)*43758.5;return J?2*(v-Math.floor(v))-1:0}
export const look=i=>{const a=(AZ[i%5]+12*rnd(i+1))*Math.PI/180,e=(EL[i/5|0]+12*rnd(i+31))*Math.PI/180,z=[-Math.sin(a)*Math.cos(e),-Math.sin(e),-Math.cos(a)*Math.cos(e)],x=[Math.cos(a),0,-Math.sin(a)],y=[z[1]*x[2]-z[2]*x[1],z[2]*x[0]-z[0]*x[2],z[0]*x[1]-z[1]*x[0]];return {R:[...x,...y,...z],c:z.map(t=>-t*1.2)}}
