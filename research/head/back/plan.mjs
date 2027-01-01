// 뒤통수 사진 네 장의 대략적인 각도(머리 뒤를 정면으로 본다): 뒤, 오른쪽 뒤, 왼쪽 뒤, 더 위
export const P4=[[0,38],[28,42],[-30,40],[-6,60]]
export const look=i=>{const [A,E]=P4[i%4],a=A*Math.PI/180,e=E*Math.PI/180,z=[-Math.sin(a)*Math.cos(e),-Math.sin(e),-Math.cos(a)*Math.cos(e)],x=[Math.cos(a),0,-Math.sin(a)],y=[z[1]*x[2]-z[2]*x[1],z[2]*x[0]-z[0]*x[2],z[0]*x[1]-z[1]*x[0]];return {R:[...x,...y,...z],c:z.map(t=>-t*1.2)}}
