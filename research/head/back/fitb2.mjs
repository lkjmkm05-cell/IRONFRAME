import {exp,app} from './pose.mjs'
const O=[.0,-.045,-.1];export const put=(p,X)=>{const v=app(exp(p.slice(0,3)),X.map((t,k)=>t-O[k])),s=Math.exp(p[6]);return v.map((t,k)=>p[3+k]+s*t)}
