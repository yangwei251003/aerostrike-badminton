import {step} from './flight.js'
// Keep seconds of simulation data only. A rally replay renders from the same
// world transforms and trajectories as live play without touching the match.
const limit=Math.round(6.5/step)
function actor(b){return {...b,shot:b.shot?{...b.shot}:null}}
export class Replay {
  constructor(){this.reset();this.saved=null}
  reset(){this.frames=new Array(limit);this.index=0;this.events=[]}
  sound(ev,d){this.events.push([ev,d])}
  capture(m){
    if(m.state==='ready'||m.state==='over'||m.state==='point'&&m.elapsed>.49)return
    const {time,ball,flight,server,hitter,air,elapsed,state,power,incoming,charge,eta}=m
    const s={time,ball,flight,server,hitter,air,elapsed,state,power,incoming,charge,eta,
     opts:m.opts,aim:m.aim,plan:m.plan?{...m.plan}:null,decision:m.decision,
     p:actor(m.p),a:actor(m.a),events:this.events}
    this.events=[]
    this.frames[this.index%limit]=s;this.index++
    if(state==='point'&&elapsed>=.475)this.saved=this.clip()
  }
  clip(){
    const n=this.index%limit
    return this.index<=limit?this.frames.slice(0,n||this.index):this.frames.slice(n).concat(this.frames.slice(0,n))
  }
  get available(){return this.index>12||!!this.saved}
  play(){this.list=this.index>12?this.clip():this.saved;this.pos=0;this.played=-1}
  step(dt,emit){
    this.pos=Math.min(this.pos+dt*.52/step,this.list.length-1)
    const k=Math.floor(this.pos)
    while(this.played<k){
      const f=this.list[++this.played]
      for(const [type,data] of f.events)emit(type,data,f)
    }
    return this.list[k]
  }
  get ended(){return this.pos>=this.list.length-1}
  get fraction(){return this.pos/(this.list.length-1)}
}
