import {specimens,photos,metrics} from './synthetic.js'
import {fitRatios} from '../../dist/v2/fit/fit.js'

import {fitViews} from '../../dist/v2/fit/photos.js'

const evaluation=process.argv.includes('--evaluation')
const variant=process.argv.includes('--variant')
const rows=[]
for(const [i,truth] of specimens(evaluation).entries()){
  const views=photos(truth,i,{variant})
  const result=process.argv.includes('--orbit')
    ? fitViews(views.map(({width,height,focal,mask})=>({width,height,focal,mask})))
    : fitRatios(views)
  const row={robot:i+1,truth,result}
  rows.push(row)
  console.log(JSON.stringify(row))
}
console.log(JSON.stringify(metrics(rows)))
