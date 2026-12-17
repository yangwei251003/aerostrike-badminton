import * as T from 'three';
import {builder,clamp,smooth,V} from './rival/mesh.js';
import {uniform,shoe} from './rival/uniform.js';
import {head,limbs,SHOULDER,UP,FORE,THIGH,SHIN} from './rival/features.js';
import {racket,sweet} from './rival/racket.js';

const Y=V(0,1,0),DOWN=V(0,-1,0);
const palmLength=.075, armLength=UP+FORE+palmLength-.004;
const Q=(pitch=0,yaw=0,roll=0)=>new T.Quaternion().setFromEuler(new T.Euler(pitch,yaw,roll,'YXZ'));
const sin=Math.sin,PI=Math.PI;
const offset=(origin,x,y,z,q)=>V(x,y,z).applyQuaternion(q).add(origin);
const mix=(a,b,w)=>a+(b-a)*w;
const span=(t,a,b,c,d)=>smooth(a,b,t)*(1-smooth(c,d,t));
const from=o=>V(o.x,o.y,o.z);

function build(scene,kit){
  const ctx=builder(),pal=uniform(ctx,kit);
  head(ctx,kit);
  for(let s of [-1,1]){limbs(ctx,s);shoe(ctx,s,pal)}
  racket(ctx,pal);
  return ctx.finish(scene);
}
function pose(o,p,q,rest=0,scale=1){
  o.quaternion.copy(q);
  o.position.copy(p);
  o.scale.set(1,scale,1);
  if(rest)o.position.addScaledVector(Y.clone().applyQuaternion(q),rest*scale);
}
// Two links sharing a stable bend plane. A small longitudinal correction handles the
// upper edge of the reach envelope without detaching a wrist or a sleeve.
function solve(rig,a,b,p,end,pole,l1,l2,leg=false,yaw=0){
  const d=end.clone().sub(p),len=Math.max(d.length(),.02);
  d.normalize();
  const f=Math.max(1,len/(l1+l2-.0006)),u=l1*f,v=l2*f;
  const along=clamp((u*u-v*v+len*len)/(2*len),0,u);
  pole.addScaledVector(d,-pole.dot(d));
  if(pole.lengthSq()<.0001)pole.set(1,0,0);
  const mid=p.clone().addScaledVector(d,along).addScaledVector(pole.normalize(),Math.sqrt(Math.max(0,u*u-along*along)));
  function turn(delta){
    const q=new T.Quaternion().setFromUnitVectors(DOWN,delta.normalize());
    return leg?q.multiply(Q(0,yaw,0)):q;
  }
  let qa=turn(mid.clone().sub(p)),qb=turn(end.clone().sub(mid));
  pose(rig[a],p,qa,0,f);pose(rig[b],mid,qb,l1,f);
  return qb;
}
function projectToPlane(v,n){
  v.addScaledVector(n,-v.dot(n));
  if(v.lengthSq()<1e-7){
    v.set(1,0,0);
    v.addScaledVector(n,-v.dot(n));
  }
  return v.normalize();
}
function racketFrame(axis,forward){
  const z=projectToPlane(forward,axis),x=V().crossVectors(axis,z);
  return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x,axis,z));
}
function reach(shoulder,point,ideal){
  const delta=point.clone().sub(shoulder),d=delta.length(),n=delta.normalize();
  const minCos=clamp((d*d+sweet*sweet-armLength*armLength)/(2*Math.max(.001,d)*sweet),-1,1);
  const a=ideal.normalize();
  if(a.dot(n)<minCos){
    const tangent=projectToPlane(a.clone(),n);
    a.copy(n).multiplyScalar(minCos).addScaledVector(tangent,Math.sqrt(1-minCos*minCos));
  }
  return [point.clone().addScaledVector(a,-sweet),a];
}
// Cubic interpolation preserves non-zero racket velocity through impact.
function curves(t,frames){
  let j=1;while(j<frames.length-1&&t>frames[j][0])j++;
  const [a,p]=frames[j-1],[b,q]=frames[j];
  const [u,r]=frames[Math.max(j-2,0)],[v,s]=frames[Math.min(j+1,frames.length-1)];
  const w=clamp((t-a)/(b-a)),w2=w*w,w3=w2*w;
  return p.clone().multiplyScalar(2*w3-3*w2+1).addScaledVector(q,-2*w3+3*w2)
    .addScaledVector(q.clone().sub(r),(w3-2*w2+w)*(b-a)/(b-u))
    .addScaledVector(s.clone().sub(p),(w3-w2)*(b-a)/(v-a));
}
function strikePlan(shoulder,neutral,embedded,aim,t,high,soft,serve,reverse,kind){
  const hand=(x,y,z)=>shoulder.clone().add(V(x,y,z));
  const dir=reverse?1:-1;
  let ideal=high?V(-.07,1,kind==='smash'?.23:-.10):
    serve?V(.91,-.28,.35):V(soft?clamp((aim.x-shoulder.x)*.92,-.73,.73):.87*dir,clamp((aim.y-shoulder.y)*1.24,-.93,.83),soft?.41:.24);
  let [hit,shaft]=reach(shoulder,aim,ideal);
  let handKeys,batKeys;
  if(high){
    handKeys=[[-.40,neutral],[-.22,hand(-.29,.27,-.17)],[-.13,hand(-.24,.37,-.21)],
      [-.055,hit.clone().lerp(hand(-.11,.58,-.15),.72)],[0,hit],
      [.071,hand(.15,.16,.58)],[.185,hand(.44,-.31,.36)],[.32,hand(.28,-.46,.27)],[.52,neutral]];
    batKeys=[[-.40,embedded],[-.22,V(.04,.81,-.56)],[-.13,V(.43,-.36,-.81)],
      [-.056,V(.12,.44,-.91)],[0,shaft],[.067,V(.36,-.24,.90)],[.143,V(.75,-.54,.24)],
      [.25,V(.34,-.91,-.17)],[.34,V(-.30,-.51,.73)],[.52,embedded]];
  }else{
    let back=hand(-.38,-.27,-.05),finish=hand(.40,-.13,.39);
    if(serve){back=hand(-.12,-.47,.23);finish=hand(.29,-.14,.5)}
    else if(reverse){back=hand(.35,-.18,.31);finish=hand(.06,-.05,.57)}
    else if(soft){back=hand(-.19,-.39,.27);finish=hand(.02,-.10,.60)}
    const before=hit.clone().lerp(back,soft?.47:.55);
    before.z-=soft?.044:.14;
    const after=hit.clone().lerp(finish,.62);after.y+=kind==='lift'?.18:.035;
    handKeys=[[-.40,neutral],[-.18,back],[-.074,before],[0,hit],[.080,after],[.19,finish],[.46,neutral]];
    batKeys=[[-.40,embedded],[-.17,serve?V(.71,-.64,-.21):soft?V(dir,-.29,.23):V(dir*.92,.21,-.21)],
      [-.079,shaft.clone().add(V(.12*dir,-.29,-.57)).normalize()],[0,shaft],
      [.074,soft?V(dir*.50,.20,.84):V(dir*.25,.38,.91)],[.169,V(-dir*.59,.66,.42)],[.46,embedded]];
  }
  return [curves(t,handKeys),curves(t,batKeys).normalize()];
}

export function createRival(scene){
  let kit=0,{mesh,rig}=build(scene,kit),last=null;
  const legs=[{},{}],center=V();
  let previousShot=null,previousTime=1,backhand=false;
  let old=V(0,0,100),phase=0,speed=0,heading=0,tilt=0,smoothedX=0,smoothedZ=0;
  function setKit(index){
    const next=((Math.floor(+index||0)%3)+3)%3;
    if(next===kit)return;
    kit=next;
    const v=build(scene,kit);
    for(const key of Object.keys(rig)){
      const a=rig[key],b=v.rig[key];b.position.copy(a.position);b.quaternion.copy(a.quaternion);b.scale.copy(a.scale);
    }
    scene.remove(mesh);mesh.geometry.dispose();mesh.material.dispose();mesh.skeleton.dispose();
    mesh=v.mesh;rig=v.rig;
    mesh.userData.racketCenter=center;
  }
  mesh.userData.racketCenter=center;
  function update(s){
    const t=s.t||0,dt=clamp(s.dt??1/60,0,.06),shot=s.shot||null;
    const kind=shot?.kind||'',contact=shot?.contact||s.contact;
    const phaseTime=shot?.time??1;
    // On the simulation tick launching a new trajectory the shuttle is still
    // exactly at contact, even if the tick crossed the nominal event by a few ms.
    const onStringBed=phaseTime>=0&&phaseTime<.008&&contact&&s.ball&&
      Math.hypot(s.ball.x-contact.x,s.ball.y-contact.y,s.ball.z-contact.z)<.00001;
    const sec=onStringBed?0:phaseTime;
    const x=s.x??0,z=s.z??-3,jump=Math.max(0,s.jump||0),vx=s.vx||0,vz=s.vz||0;
    const reset=Math.hypot(x-old.x,z-old.z)>.85 || (last!==null&&t<last-.05);
    const smoothV=reset?1:1-Math.exp(-dt*14);
    smoothedX=mix(smoothedX,vx,smoothV);smoothedZ=mix(smoothedZ,vz,smoothV);
    speed=mix(speed,Math.hypot(vx,vz),smoothV);
    const high=!!contact&&(contact.y>2.04||(['clear','drop','smash'].includes(kind)&&contact.y>1.72));
    const soft=kind==='lift'||kind==='net',serve=kind==='serve';
    const weight=span(sec,-.40,-.13,.085,.42),impact=span(sec,-.17,-.025,.045,.24);
    const direction=contact?clamp((contact.x-x)*1.55,-1,1):0;
    const low=contact&&!high&&!serve?clamp((1.6-contact.y)/1.25):0;
    const lunge=weight*clamp(low+.41*(soft?1:0)),moving=smooth(.08,2.1,speed);
    const air=smooth(.004,.19,jump);
    const sprint=clamp(speed/6),turn=clamp(Math.atan2(-x,Math.max(2,5-z)),-.54,.54);
    const target=turn-.135+clamp(smoothedX*.066,-.32,.32);
    heading=mix(heading,target,reset?1:1-Math.exp(-dt*10));
    const feel=1-(s.energy??1);
    const prep=high?span(sec,-.40,-.18,-.10,.012):0;
    const follow=span(sec,-.024,.099,.18,.43);
    const highHit=high?impact:0, swing=high?.69:soft?.26:.43;
    // Pick one swing side at preparation. A moving player may cross the shuttle's
    // X coordinate during the stroke; this must not flip the wrist mid-swing.
    const changed=kind!==previousShot?.kind||sec<previousTime-.016||
      (contact&&previousShot?.contact&&Math.hypot(contact.x-previousShot.contact.x,contact.z-previousShot.contact.z)>.01);
    if(changed||reset||sec<-.385)backhand=!!contact&&contact.x>x+.13+smoothedX*clamp(-sec,0,.12)*.54;
    previousShot=shot;previousTime=sec;
    const reverse=backhand;
    const twist=high?-.81*prep+.24*highHit+.65*follow:
      serve?-.38*weight:(reverse?.69:-.48)*weight*smooth(.046,-.14,sec)+(reverse?-.42:.42)*follow;
    const yaw=heading+twist,hipYaw=heading+twist*.46+.15*lunge;
    let pitch=.24+.095*sprint+.034*feel-.245*highHit-.43*prep+.37*lunge+.27*follow*swing;
    const roll=clamp(-smoothedX*.026,-.17,.17)-.32*highHit-direction*lunge*.23;
    const chestQ=Q(pitch,yaw,roll),hipQ=Q(0,hipYaw,0);
    const v=speed>.15?V(smoothedX,0,smoothedZ).normalize():V();
    if(!reset)phase=(phase+dt*clamp(1.35+speed*.34,1.35,4.7))%1;
    const step=smooth(.015,.16,speed),cycle=phase*PI*2;
    const stance=.253+.041*(1-moving)+.084*lunge-.109*air;
    const pelvis=V(x,jump+.855+.012*sin(t*3.8)+step*(.029*sin(cycle*2)-.039)-.18*lunge+.097*highHit+.015*air-.038*feel,z);
    pelvis.x+=.026*sin(cycle)*moving+direction*(.104*lunge+.088*highHit);
    pelvis.z+=.091*lunge+.068*highHit;
    const feet=[];
    for(let j=0;j<2;j++){
      let side=j===0?-1:1,foot=legs[j];
      const p=(phase+.5*j)%1,legHeading=hipYaw+side*(.32-.16*step);
      const support=.45-.11*sprint;
      const swingPhase=clamp((p-support)/(1-support)),lift=sin(PI*swingPhase);
      const lateral=clamp(Math.abs(smoothedX)/4);
      const home=offset(V(x,0,z),side*(stance-.124*lateral),0,-(.058+.089*lateral)*side,hipQ);
      const target=home.clone().addScaledVector(v,(support*.5+.026)*speed/(1.35+.34*speed));
      if(!foot.at||reset||p<foot.phase){
        foot.at=foot.at&&!reset?foot.at.clone():home.clone();
        foot.from=foot.at.clone();
      }
      if(p<=support)foot.from=foot.at.clone();
      else foot.at.copy(foot.from).lerp(target,smooth(0,1,swingPhase));
      if(step<.99)foot.at.lerp(home,(1-step)*(1-Math.exp(-dt*12)));
      foot.phase=p;
      const fp=home.clone().lerp(foot.at,step);
      fp.y=jump+.097+.101*lift*step;
      let lead=side===-1;
      if(lunge>0){
        const goal=V(x+direction*(lead?.34:-.19)+side*.165,jump+.098,z+(lead?.54:-.334));
        fp.lerp(goal,lunge);
      }
      if(air>0)fp.lerp(V(x+side*.193,jump+.102+(side<0?.038:.14),z+side*(.236-.46*follow)),air);
      let hip=offset(pelvis,side*.099,0,0,hipQ);
      const delta=fp.clone().sub(hip),horizontal=Math.hypot(delta.x,delta.z);
      const allowed=Math.max(.197,Math.sqrt(Math.max(0,(THIGH+SHIN-.015)**2-delta.y**2)));
      if(horizontal>allowed){
        fp.x=hip.x+delta.x*allowed/horizontal;fp.z=hip.z+delta.z*allowed/horizontal;
      }
      const toe=clamp(.21*lift*step+.48*air*(lead?.35:1)+.25*lunge*(lead?0:1));
      fp.y+=.116*sin(toe);
      feet.push({side,fp,legHeading,toe});
    }
    pose(rig.hips,pelvis,hipQ);pose(rig.torso,pelvis,chestQ);
    for(const {side,fp,legHeading,toe} of feet){
      const k=side<0?'R':'L',hip=offset(pelvis,side*.099,0,0,hipQ);
      const pole=V(.4*side,0,1).applyQuaternion(hipQ);
      solve(rig,'thigh'+k,'shin'+k,hip,fp,pole,THIGH,SHIN,true,legHeading);
      pose(rig['shoe'+k],fp,Q(toe,legHeading,0));
    }
    const headPos=offset(pelvis,0,.615,.029,chestQ);
    const focus=s.ball&&Number.isFinite(s.ball.y)?from(s.ball):V(0,1.6,4);
    const gaze=focus.sub(headPos);
    const wantedYaw=clamp(Math.atan2(gaze.x,Math.max(.065,gaze.z)),yaw-.92,yaw+.92);
    const wantedPitch=clamp(-Math.atan2(gaze.y,Math.max(.14,Math.hypot(gaze.x,gaze.z))),-.76,.58);
    const look=Q(wantedPitch*.86+pitch*.08,wantedYaw,roll*.28);
    if(reset)rig.head.quaternion.copy(look);else rig.head.quaternion.slerp(look,1-Math.exp(-dt*17));
    rig.head.position.copy(headPos);
    const lead=offset(pelvis,-.188,SHOULDER,.003,chestQ);
    const off=offset(pelvis,.188,SHOULDER,.003,chestQ);
    // Elevating the clavicle lifts the jersey yoke and the hitting shoulder together.
    const elevation=V();
    if(contact&&impact>0){
      const delta=from(contact).sub(lead),extra=delta.length()-armLength-sweet;
      if(extra>-.04)elevation.copy(delta).normalize().multiplyScalar(clamp(extra+.018,0,high?.091:.068)*impact);
    }
    lead.add(elevation);
    pose(rig.yoke,pelvis.clone().add(elevation),chestQ);
    const idle=offset(pelvis,-.282,.278+.028*sin(3.17*t)+.085*sin(cycle)*moving,.516-.065*sin(cycle)*moving,hipQ);
    const shaft0=V(.12+.068*sin(t*2.1),.89,.39+.06*sin(cycle)*moving).applyQuaternion(hipQ).normalize();
    let hand=idle,axis=shaft0;
    if(shot&&contact){
      const aim=from(contact),delta=aim.clone().sub(lead);
      // Outside the game's legal reach, show the attempt without stretching to
      // the missed shuttle. The envelope matches the rally solver in game.js.
      const allowed=contact.y>2.6?.89:contact.y>2.1?1.04:1.31;
      const out=Math.max(Math.hypot(contact.x-x,contact.z-z)-allowed,contact.z-z-1.22,z-contact.z-.12);
      if(out>0&&delta.length()>armLength+sweet){
        const reachLimit=armLength+sweet;
        const f=smooth(0,.13,out);
        aim.lerp(lead.clone().addScaledVector(delta.normalize(),reachLimit),f);
      }
      [hand,axis]=strikePlan(lead,idle,shaft0,aim,sec,high,soft,serve,reverse,kind);
    }
    const towards=hand.clone().sub(lead);
    if(!contact||Math.abs(sec)>.000001){
      const max=armLength+.12*impact;
      if(towards.length()>max)hand.copy(lead).addScaledVector(towards.normalize(),max);
    }
    const palmDir=hand.clone().sub(lead).normalize();
    const wrist=hand.clone().addScaledVector(palmDir,-palmLength);
    const bend=V(-.74,-.81+.95*prep,-.56-.8*impact).applyQuaternion(hipQ);
    solve(rig,'upperR','forearmR',lead,wrist,bend,UP,FORE);
    const facing=V(.12*sin(t*1.6)*(1-weight),serve?.18:0,1).applyQuaternion(Q(0,heading*.5,0));
    let batQ=racketFrame(axis,facing);
    if(!reset){
      // Transport the racket face around the swing arc, even when the shaft points
      // directly at the camera. Both sides of the string bed are playable.
      const lastQ=rig.bat.quaternion,oldAxis=Y.clone().applyQuaternion(lastQ);
      const arc=new T.Quaternion().setFromUnitVectors(oldAxis,axis).multiply(lastQ);
      const reversed=batQ.clone().multiply(Q(0,PI,0));
      if(reversed.angleTo(arc)<batQ.angleTo(arc))batQ=reversed;
      batQ=arc.rotateTowards(batQ,dt*21);
    }
    pose(rig.bat,hand,batQ);
    pose(rig.handR,hand,batQ);
    pose(rig.bridge,wrist,new T.Quaternion().setFromUnitVectors(DOWN,palmDir));
    center.copy(hand).addScaledVector(axis,sweet);
    const offIdle=offset(pelvis,.401,.238+.048*sin(t*3.4)+.118*sin(cycle+PI)*moving,.368+.09*sin(cycle)*moving,hipQ);
    let offMark=offIdle;
    if(high){
      offMark.lerp(off.clone().add(V(.17,.398,.331)),prep);
      offMark.lerp(off.clone().add(V(.224,-.419,.119)),Math.max(highHit,follow));
    }else if(serve){
      offMark.lerp(off.clone().add(V(-.14,-.238,.462)),weight);
    }else if(weight){
      offMark.lerp(off.clone().add(V(.46-.12*lunge,-.17,-.18-.126*lunge)),weight);
    }
    pose(rig.capR,lead,chestQ);pose(rig.capL,off,chestQ);
    const ql=solve(rig,'upperL','forearmL',off,offMark,V(.66,-1,-.81),UP,FORE);
    pose(rig.handL,offMark,ql);
    old.set(x,0,z);last=t;
  }
  update({t:0,x:0,z:-3});
  return {update,setKit};
}
