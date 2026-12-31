import {forms,bodyFixture} from './bodies.js'
import {fit} from '../../dist/v2/artic/fit.js'
import {blockers} from '../../dist/v2/auto/session.js'

export function measure(body,solve=fit){
  const {packed,pins,ids,height}=body
  const {rig,labels}=solve(packed)
  const errors={}
  for(const key of Object.keys(pins).filter(k=>/^(arm|fore|hand|thigh|shin|foot)[LR]$|^head$/.test(k))){
    errors[key]=Math.hypot(...rig.pins[key].map((n,i)=>n-pins[key][i]))/height
  }
  let wrong=0,falseWing=0,headSplit=0
  for(let i=0;i<labels.length;i++){
    const name=rig.keys[labels[i]]
    if(name!==ids[i])wrong++
    if(name.startsWith('wing')&&!ids[i].startsWith('wing'))falseWing++
    if(ids[i]==='head'&&name!=='head')headSplit++
  }
  return {missing:blockers(rig,labels).missing,maxPin:Math.max(...Object.values(errors)),errors,
    wrong:wrong/ids.length,falseWing,headSplit}
}
export function study(evaluation=false,solve=fit){
  return forms.map((form,i)=>{try{return {form,...measure(bodyFixture(i,evaluation),solve)}}catch(e){return {form,error:e.message}}})
}
if(process.argv[1]?.endsWith('body-study.mjs'))console.log(JSON.stringify(study(process.argv.includes('--evaluation')),null,2))
