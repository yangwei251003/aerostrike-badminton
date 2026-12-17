import {fly,clamp,mix,step} from './flight.js'
export const players=[
 {name:'林澈',level:'入门',style:'拉吊',speed:4.5,delay:.165,control:.68,tempo:.8},
 {name:'陆川',level:'进阶',style:'控网',speed:5.55,delay:.114,control:.83,tempo:.92},
 {name:'韩朔',level:'大师',style:'强攻',speed:6.45,delay:.074,control:.96,tempo:1}
]
export const shots={clear:'高远',lift:'挑球',drop:'吊球',net:'搓球',drive:'平抽',smash:'杀球',serve:'发球',miss:'挥空'}
const dist=Math.hypot, sign=Math.sign, abs=Math.abs
const body=()=>({x:0,z:0,vx:0,vz:0,jump:0,energy:1,gait:0,shot:null})
const vec=(x,y,z)=>({x,y,z})
const edge=(f)=>abs(f.target.x)>2.59+.013||abs(f.target.z)>6.7+.013
const pos=(b,c)=>dist(b.x-c.x,b.z-c.z)
function home(b,x,z){return Object.assign(b,{x,z,vx:0,vz:0,jump:0,shot:null,energy:clamp(b.energy+.48)})}
export const won=(x,y,limit)=>x>=limit&&(x-y>=2||x>=limit+Math.min(limit-1,9))
function stroke(action,y){
  if(action==='touch')return y>1.58?'drop':'net'
  if(action==='attack')return y>=1.94?'smash':y>=.83?'drive':'lift'
  return y>=1.8?'clear':'lift'
}
const reach=(b,c,i)=>{
  const d=pos(b,c),ahead=(b.z-c.z)*(i?-1:1)
  const limit=c.y>2.1?(c.y>2.6?.89:1.04):1.31
  return d<=limit&&ahead>-.12&&ahead<1.22
}
// Choose a reachable contact on the descending branch. Do not move the body
// to the target on impact. A late player may still pick up a low shuttle.
function pick(f,b,i,speed,lag){
  let best,w=Infinity
  for(const c of f.frames){
    if(c.t<f.crossing||c.t<.07||abs(c.z)<.28||c.y<.38||c.y>(i?2.8:2.64)||c.vy>.65)continue
    const h=c.y>1.95
    const ox=h?(i?-.42:.26):(c.x-b.x<-.32?-.38:.38)
    const x=clamp(c.x-ox,-2.86,2.86),z=clamp(abs(c.z)+(h?.50:.78),.7,7.14)*(i?-1:1)
    const d=pos(b,{x,z})
    const avail=Math.max(0,c.t-lag)
    const can=speed*Math.max(0,avail-.09)
    const cost=1.6*Math.max(0,d-can-.18)+.32*abs(c.y-(i?2.69:2.48))+.035*d+.07*c.t
    if(cost<w){w=cost;best={c,x,z}}
  }
  if(!best){const c=f.at(Math.max(.01,f.end-.086));best={c,x:c.x,z:c.z+(i?-.65:.65)}}
  return best
}
export class Match{
  constructor(opts={},emit=()=>{},random=Math.random){
    this.emit=emit;this.random=random
    this.opts={level:0,goal:5,assist:true,mode:'single',...opts}
    this.ai=players[this.opts.level]
    this.drill=this.opts.mode==='drill'
    this.speed=this.drill?.72:this.ai.tempo
    this.time=0;this.state='ready';this.score=[0,0];this.server=+this.drill
    this.actors=[body(),body()];this.p=this.actors[0];this.a=this.actors[1]
    this.aim={x:0,y:0};this.keys={};this.stats={hits:0,perfect:0,smash:0,speed:0,best:0,errors:0}
    this.round=0;this.repeat=0;this.lastX=0
    this.ready()
  }
  ready(){
    const side=this.score[this.server]%2?-1:1
    this.side=side
    home(this.p,this.drill?0:side*(this.server?.93:.49),this.server?3.65:2.96)
    home(this.a,this.drill?0:-side*(this.server?.55:.92),this.server?-2.84:-3.64)
    this.charge=0;this.flight=null;this.plan=null;this.rally=0;this.result=null;this.decision=null
    this.repeat=0;this.hitter=this.server;this.state='ready';this.elapsed=0;this.air=0
    this.ball=this.service(this.server)
    this.emit('ready',this.server)
  }
  service(i){
    const b=this.actors[i]
    return vec(b.x+(i?-.18:.08),1.1,b.z+(i?.71:-.73))
  }
  get eta(){return this.plan?this.plan.c.t-this.air:10}
  get incoming(){return this.state==='flight'&&this.hitter===1}
  get power(){return this.decision?clamp((this.time-this.decision.pressed)/.32):0}
  get window(){return this.drill?.68:[.52,.4,.315][this.opts.level]}
  rand(){return this.random()*2-1}
  aimFor(action,serve=false){
    const {x,y}=this.aim
    const short=action==='touch',hard=action==='attack'
    if(serve)return vec(-this.side*(1.22-x*this.side*1.06),0,short?-2.53+y*.35:-5.62+y*.74)
    return vec(x*2.43,0,short?-1.66+y*.98:hard?-4.65+y*1.66:-5.44+y*1.03)
  }
  press(action,charge=0){
    if(this.state==='ready'&&!this.server){
      this.wind(0,'serve',this.service(0),.236)
      this.decision={action,pressed:this.time,quality:1}
      this.state='serve';this.elapsed=0;return true
    }
    if(!this.incoming||this.decision)return false
    const left=this.eta
    if(left>this.window){
      this.emit('hint','早了 · 等圆环收拢再挥拍')
      if(left>this.window+.25)this.wind(0,'miss',vec(this.p.x+.28,1.48,this.p.z-.81),.09)
      return false
    }
    const t=Math.max(this.air+.035,this.plan.c.t)
    if(t>this.flight.end-.015)return false
    const c=this.flight.at(t)
    if(c.y<.23)return false
    const center=Math.min(.165,this.plan.c.t*.59)
    const diff=left-center
    const accuracy=clamp(1-Math.max(0,abs(diff)-.064)*(diff>0?1.86:3))
    const quality=.3+.7*accuracy
    const kind=stroke(action,c.y)
    this.decision={pressed:this.time,quality,action,diff,kind,charge:clamp(charge)*accuracy}
    this.plan.c=c
    this.wind(0,kind,c,t-this.air)
    return true
  }
  wind(i,kind,c,delay){
    this.actors[i].shot={kind,time:-delay,contact:vec(c.x,c.y,c.z),sounded:false}
  }
  choose(){
    const {p,a,ai,plan}=this
    const {c}=plan
    const l=this.opts.level, r=this.random(),wide=pos(a,c)>.98
    const read=this.repeat>=3-l*.5||this.rally>14-l*3
    let kind
    if(this.drill)kind=this.opts.feed===1?'drop':this.opts.feed===2&&c.y>1.85?'smash':'clear'
    else if(c.y<1.25||wide)kind=r<.74?'lift':'net'
    else if(c.y>=2.04&&(read||r<[.13,.32,.62][l])&&a.energy>.2)kind='smash'
    else if((p.z>4.1&&r<.89)||(p.z>2.5&&r<(l===1?.72:.46)))kind=c.y>1.65?'drop':'net'
    else if(c.y<2&&r<.66)kind='drive'
    else kind=c.y<1.7?'lift':'clear'
    if(kind==='clear'&&c.y<1.75)kind='lift'
    // Attack space, occasionally jam the hip or wrong-foot the recovering player.
    const away=sign(p.x+p.vx*.14+this.rand()*.75)||1
    const dir=this.random()>.15?-away:away
    let x=dir*(.56+this.random()*1.78)*(.72+l*.14)
    if(kind==='smash'&&this.random()<.48&&!read)x=p.x*.64
    if(read&&!this.drill)x=-away*(1.98+.13*l+this.rand()*.13)
    let z=kind==='smash'?3.85+this.rand()*.75:kind==='drive'?5:kind==='drop'||kind==='net'?1.38+this.rand()*.56:5.92+this.rand()*.42
    if(read&&kind==='smash'&&!this.drill)z=4.77+this.rand()*.56
    if(this.drill){x=this.rand()*.92;z=kind==='drop'?1.76:kind==='smash'?4:5.35}
    this.aiChoice={kind,target:vec(x,0,z)}
    this.wind(1,kind,c,Math.max(0,this.eta))
  }
  serve(i){
    let target,kind
    if(i){
      const short=!this.drill&&this.random()<.53
      target=vec(this.side*(1.12+this.rand()*.76),0,short?2.41+this.random()*.45:5.55+this.rand()*.69)
      kind=short?'net':'lift'
      if(this.drill){target.x=this.rand()*.82;target.z=this.opts.feed===1?2.46:5.46;kind=this.opts.feed===1?'net':'lift'}
    }else{
      target=this.aimFor(this.decision.action,true)
      kind=this.decision.action==='touch'?'net':'lift'
    }
    this.launch(i,this.service(i),kind,target,.97,true)
  }
  launch(i,c,kind,target,q,serve=false){
    const b=this.actors[i]
    const energy=b.energy
    b.energy=clamp(energy-(kind==='smash'?.13:kind==='drive'?.054:.026))
    const boost=i||serve?0:(this.decision?.charge||0)
    const factor=i?(kind==='smash'&&this.repeat<3?[.55,.83,1][this.opts.level]:1):(.875+.21*boost)
    const power=serve?.85:clamp(q*(.73+.27*energy)*factor)
    b.energy=clamp(b.energy-boost*.085)
    let risk=0
    if(!serve){
      const err=Math.max(0,1-q-.084*boost)
      const noise=()=>this.rand()*.76+this.rand()*.45
      target.x+=noise()*(.042+err*1.1)
      target.z+=noise()*(.065+err*1.5)
      target.z=(i?1:-1)*Math.max(.38,abs(target.z))
      if(q<.6)risk=this.random()*(1-q)*1.19
      if(!i){
        if(abs(target.x-this.lastX)<.68)this.repeat++;else this.repeat=0
        this.lastX=target.x
      }
    }
    const f=fly(c,target,kind,power,risk+(kind==='smash'||kind==='drive'?.07*boost:0))
    const speed=Math.round(f.speed*3.6)
    this.flight=f;this.ball=f.at(0);this.hitter=i;this.air=0
    this.state='flight';this.elapsed=0;this.rally++
    this.stats.best=Math.max(this.stats.best,this.rally)
    if(!i&&!serve){
      this.stats.hits++;this.stats.perfect+=+(q>.89);this.stats.smash+=+(kind==='smash')
      this.stats.speed=Math.max(this.stats.speed,speed)
    }
    this.delay=i?.066:this.ai.delay/(1+Math.min(2,this.repeat)*.23)
    this.plan=pick(f,this.actors[1-i],1-i,(i?6.12:this.ai.speed)*.96,this.delay)
    this.plan.ignore=f.net||edge(f)&&(!i||this.opts.assist)&&this.random()<(!i?.89:.68)
    this.aiChoice=null;this.failed=false
    this.emit('hit',{side:i,kind:serve?'serve':kind,q,speed,c,boost,early:this.decision?.diff>0})
    this.decision=null
  }
  resolve(i){
    const {plan,ai,decision,aiChoice}=this
    if(plan.ignore&&!decision||this.failed)return
    if(i&&!aiChoice||!i&&!decision)return
    const c=plan.c,b=this.actors[i]
    if(!reach(b,c,i)||b.shot?.kind==='miss'){
      this.failed=true
      if(!i)this.emit('hint','距离不足 · 提前跑位')
      return
    }
    const tired=(1-b.energy)*.17
    const stretch=clamp((pos(b,c)-.84)*.59)+clamp((.72-c.y)*.68)
    if(i){
      const q=this.drill?.94:clamp(ai.control+this.rand()*.16-tired-stretch+(this.repeat>=3?.22:0),.19,1)
      this.launch(1,c,aiChoice.kind,aiChoice.target,q)
    }else{
      const q=clamp(decision.quality-stretch-tired,.18,1)
      this.launch(0,c,decision.kind,this.aimFor(decision.action),q)
    }
  }
  point(){
    const f=this.flight,net=f.net,out=!net&&edge(f)
    const winner=net||out?1-this.hitter:this.hitter
    this.score[winner]++;this.round++
    const final=!this.drill&&won(this.score[winner],this.score[1-winner],this.opts.goal)
    this.result={win:!winner,net,out,final,reason:net?'下网':out?'出界':this.failed?'未能到位':'界内落地'}
    if(winner&&(net||out))this.stats.errors++
    this.server=this.drill?1:winner
    this.state='point';this.elapsed=0;this.plan=null;this.decision=null
    this.emit(net?'net':'land',this.ball)
    this.emit('point',this.result)
  }
  run(i){
    const {keys,plan:p,state,actors}=this,b=actors[i],dt=step
    if(state!=='flight'&&state!=='point')return
    const receiving=this.hitter!==i&&!!p
    let x=0,z=i?-3.45:3.45
    const chasing=receiving&&this.air>=this.delay&&(!p.ignore||!i&&this.decision)
    let speed=(i?this.ai.speed:6.06)*(.67+.33*b.energy)
    if(chasing){x=p.x;z=p.z}
    else if(!receiving){
      const target=this.flight.target
      x=i&&this.repeat>1?clamp(this.lastX*.55,-1,1):target.x*.16
      z=(i?-1:1)*(abs(target.z)<2.1?2.81:3.56)
      speed*=.71
    }
    let dx=x-b.x,dz=z-b.z,d=dist(dx,dz)
    let drive=clamp(d*7,0,speed)
    let vx=d?dx/d*drive:0,vz=d?dz/d*drive:0
    const mx=+!!keys.KeyD-+!!keys.KeyA,mz=+!!keys.KeyS-+!!keys.KeyW
    let sprint=false
    if(!i){
      if(mx||mz||!this.opts.assist){
        sprint=(keys.ShiftLeft||keys.ShiftRight)&&b.energy>.08
        const r=(sprint?7.5:4.85)/Math.max(1,dist(mx,mz))
        vx=mx*r;vz=mz*r
      }
    }
    if(state==='point'||b.shot&&b.shot.time>=0&&b.shot.time<.108){vx=0;vz=0}
    const diff=dist(vx-b.vx,vz-b.vz)
    const factor=diff?Math.min(1,(sprint?46:34)*dt/diff):1
    b.vx=mix(b.vx,vx,factor);b.vz=mix(b.vz,vz,factor)
    b.x=clamp(b.x+b.vx*dt,-3.25,3.25)
    b.z=(i?-1:1)*clamp(abs(b.z+b.vz*dt),.58,7.42)
    const mag=dist(b.vx,b.vz)
    b.energy=clamp(b.energy+dt*(.049-mag*.028-(sprint?.23:0)))
    b.gait+=mag*dt/(1.09+mag*.056)
    if(b.gait>=1){b.gait--;this.emit('step',{i,b,mag})}
  }
  tick(){
    if(this.state==='over')return
    this.time+=step;this.elapsed+=step
    for(let i=0;i<2;i++){
      const b=this.actors[i],s=b.shot
      if(s){
        s.time+=step
        if(!s.sounded&&s.time>-(s.kind==='smash'?.105:.066)){this.emit('swing',{i,s});s.sounded=true}
        let jump=s.kind==='smash'?i?.27:.19:s.contact.y>(i?2.57:2.48)?.115:0
        b.jump=jump*clamp(1-((s.time-.012)/.225)**2)
        if(s.time>.62){b.shot=null;b.jump=0}
      }
      this.run(i)
    }
    if(this.state==='ready'&&this.server&&this.elapsed>1.15){
      this.wind(1,'serve',this.service(1),.31);this.state='serve';this.elapsed=0
    }else if(this.state==='serve'){
      if(this.actors[this.server].shot.time>=0)this.serve(this.server)
    }else if(this.state==='flight'){
      this.air+=step
      const f=this.flight
      this.ball=f.at(Math.min(f.end,this.air))
      if(this.air>=f.end){this.point();return}
      if(!this.hitter&&!this.aiChoice&&!this.plan.ignore&&this.eta<.385&&this.air>=Math.min(.1,this.delay,this.plan.c.t*.45))this.choose()
      if(this.eta<.065&&this.eta>0&&!this.failed){
        const i=1-this.hitter,b=this.actors[i],pt=this.plan.c
        if(b.shot&&b.shot.time<0&&!reach(b,pt,i)&&pos(b,pt)>1.38+this.eta*6){
          b.shot.kind='miss'
        }
      }
      if(this.eta<=0)this.resolve(1-this.hitter)
    }else if(this.state==='point'){
      const u=this.elapsed
      const c=this.flight.at(this.flight.end)
      if(this.flight.net){
        this.ball={...c,y:Math.max(.022,c.y-6*u*u),z:(this.hitter?-1:1)*(.048+.26*Math.min(.47,u))}
      }else{
        const dr=.028*(1-Math.exp(-14*u))
        this.ball={...c,x:c.x+c.vx*dr,z:c.z+c.vz*dr,y:.023+abs(Math.sin(15*u))*.126*Math.exp(-6*u)}
      }
      if(this.elapsed>(this.drill?.79:1.55))this.next()
    }
  }
  next(){
    if(this.state!=='point')return
    if(this.result.final){this.state='over';this.emit('over',this.result)}
    else this.ready()
  }
}
