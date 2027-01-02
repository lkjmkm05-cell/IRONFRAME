// Remembers the newest press for a few ticks, so an action asked for just
// before a recovery ends starts on the first tick that allows it.
export class InputBuffer {
  constructor(){this.clear()}
  clear(){this.kind=null;this.left=0}
  press(kind,ticks){this.kind=kind;this.left=ticks}
  // Calls start once per tick until it accepts or the window closes.
  consume(start){
    if(!this.kind)return null
    const kind=this.kind
    if(start(kind)){this.clear();return kind}
    if(!this.left--)this.clear()
    return null
  }
}
