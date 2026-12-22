export function photo(im,key){
let c=document.createElement('canvas'),s=Math.min(1,800/Math.max(im.width,im.height)),w=c.width=Math.round(im.width*s),h=c.height=Math.round(im.height*s),g=c.getContext('2d')
g.drawImage(im,0,0,w,h)
let raw=g.getImageData(0,0,w,h),d=raw.data,mask=new Uint8Array(w*h),bins=new Map(),clear=0,border=0
for(let j=0;j<w*h;j++){
let x=j%w,y=j/w|0,k=j*4
if(x>w*.045&&y>h*.045&&x<w*.955&&y<h*.955)continue
border++;if(d[k+3]<80){clear++;continue}
let id=(d[k]>>4)*256+(d[k+1]>>4)*16+(d[k+2]>>4),a=bins.get(id)||[0,0,0,0]
for(let m=0;m<3;m++)a[m]+=d[k+m];a[3]++;bins.set(id,a)}
// Fit a weighted K-means background model from border pixels only.
let samples=[...bins.values()].sort((a,b)=>b[3]-a[3]).map(a=>[a[0]/a[3],a[1]/a[3],a[2]/a[3],a[3]])
let palette=clear>border*.55?[]:samples.slice(0,10).filter(a=>a[3]>w*h*.00065)
for(let it=0;it<5&&palette.length;it++){
 let sums=palette.map(()=>[0,0,0,0])
 for(let [r,g,b,n] of samples){
 let best=Infinity,idx=0
 palette.forEach(([x,y,z],i)=>{let dist=(r-x)**2+(g-y)**2+(b-z)**2;if(dist<best){best=dist;idx=i}})
 if(best>4900)continue
 let v=sums[idx];v[0]+=r*n;v[1]+=g*n;v[2]+=b*n;v[3]+=n
 }
 palette=sums.filter(a=>a[3]).map(a=>a.map(n=>n/a[3]))
}
let diff=new Uint8Array(w*h)
for(let j=0;j<w*h;j++){
let k=j*4,m=1e6
for(let p of palette){let a=d[k]-p[0],b=d[k+1]-p[1],c=d[k+2]-p[2];m=Math.min(m,a*a+b*b+c*c+1.8*((a-b)**2+(b-c)**2))}
// All cut thresholds are integers in [0,160]. Preserve the strict comparison.
diff[j]=Math.min(161,Math.ceil(Math.fround(Math.sqrt(m))))}
function cut(t){
let n=w*h,seen=new Uint8Array(n),q=new Int32Array(n),big=0,sets=[]
for(let i=0;i<n;i++)mask[i]=+(d[i*4+3]>(palette.length?90:Math.min(245,t*2))&&diff[i]>t)
let r=0
for(let j=0;j<n;j++)if(mask[j]&&!seen[j]){
let l=r,start=r;q[r++]=j;seen[j]=1
while(l<r){let k=q[l++];for(let i of [k-1,k+1,k-w,k+w])if(mask[i]&&!seen[i]&&(Math.abs(i-k)===w||Math.floor(i/w)===Math.floor(k/w))){seen[i]=1;q[r++]=i}}
big=Math.max(big,r-start);if(r-start>20)sets.push(start,r)}
mask.fill(0);for(let i=0;i<sets.length;i+=2)if(sets[i+1]-sets[i]>=Math.max(30,big*.007))for(let j=sets[i];j<sets[i+1];j++)mask[q[j]]=1
for(let j=2*w;j<n-2*w;j++)if(!mask[j]&&((j%w>0&&j%w<w-1&&mask[j-1]&&mask[j+1])||(mask[j-w]&&mask[j+w])))mask[j]=1
}
cut(43)
function refresh(){
let out=new ImageData(new Uint8ClampedArray(d),w,h),x0=w,y0=h,x1=0,y1=0
for(let j=0;j<w*h;j++)if(mask[j]){let x=j%w,y=j/w|0;x0=Math.min(x,x0);x1=Math.max(x,x1);y0=Math.min(y,y0);y1=Math.max(y,y1)}else out.data[4*j+3]=0
g.putImageData(out,0,0);return [x0,y0,x1-x0+1,y1-y0+1]}
return {w,h,c,mask,cut,raw,key,refresh,bounds:refresh(),t:43}}
