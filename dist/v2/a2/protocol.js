import {inputs, holdouts} from '../validation/cameras.js'

export const extended = [...inputs, ...inputs.slice(0,8).map(({yaw}) => ({yaw, elevation:35}))]
export {holdouts}
export const budget = 50000
export const groups = [
  {key:'nine', label:'9장', count:9},
  {key:'more', label:'17장', count:17}
]
