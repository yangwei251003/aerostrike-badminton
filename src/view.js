import * as T from 'three'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import {createRival} from './rival.js'
import {createArms} from './arms.js'
import {venue} from './venue.js'
import arena from './arena.png'
import {mix,clamp} from './flight.js'

const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z)
const {PI,sin,abs,cos,atan2,hypot}=Math
const up=V(0,1,0)
function shuttle(scene){
  const obj=new T.Group(),head=new T.Group();obj.add(head);scene.add(obj)
  const white=new T.MeshStandardMaterial({color:0xfffefa,emissive:0x686966,side:T.DoubleSide})
  function cyl(t,b,h,y,col){
    const part=new T.Mesh(new T.CylinderGeometry(t,b,h,24),col?new T.MeshStandardMaterial({color:col}):white)
    part.position.y=y;head.add(part)
  }
  head.add(new T.Mesh(new T.SphereGeometry(.013,24,16,0,2*PI,Math.PI/2,PI/2),white))
  cyl(.0132,.013,.0135,.0066)
  cyl(.0138,.0138,.0047,.0106,0x17342f)
  cyl(.0202,.0194,.0017,.037);cyl(.0175,.0168,.0016,.029)
  const parts=[]
  for(let i=0;i<16;i++){
    const a=i*PI/8
    const pin=new T.CylinderGeometry(.00036,.00071,.065,5)
    pin.rotateZ(-.319);pin.translate(.021,.044,0);pin.rotateY(a);parts.push(pin)
    const vane=new T.PlaneGeometry(1,1,4,8)
    const p=vane.attributes.position
    for(let j=0;j<p.count;j++){
      const u=p.getX(j)*2,v=p.getY(j)+.5
      const w=.0075*Math.sqrt(clamp((v+.042)*5))*Math.sqrt(clamp((1.04-v)*9))*u
      p.setXYZ(j,.0186+.0135*v-.0013*u*u+w*.4,.0375+.040*v-.0018*u*u,w)
    }
    vane.computeVertexNormals();vane.rotateY(a);parts.push(vane)
  }
  head.add(new T.Mesh(mergeGeometries(parts),white))
  let axis=V(0,1,.26).normalize(),angle=0
  const trace=new T.BufferGeometry(),data=new Float32Array(22*3),colors=[]
  const idx=[]
  for(let i=0;i<=10;i++){
    if(i)idx.push(2*i-2,2*i-1,i*2,2*i,2*i-1,2*i+1)
    const k=(1-i*.1)**2
    colors.push(.7*k,.86*k,k,.7*k,.86*k,k)
  }
  trace.setIndex(idx);trace.setAttribute('position',new T.BufferAttribute(data,3))
  trace.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  const streak=new T.Mesh(trace,new T.MeshBasicMaterial({vertexColors:true,blending:T.AdditiveBlending,depthWrite:false,transparent:true,side:T.DoubleSide}))
  streak.frustumCulled=false;scene.add(streak)
  return (m,cam,q,dt,fx)=>{
    const d=cam.position.distanceTo(q)
    obj.visible=d>.114
    obj.scale.setScalar(1+clamp((d-1)/7)*.64)
    const flying=m.state==='flight'
    const v=V(q.vx,q.vy,q.vz)
    const dest=flying?v.clone().negate().normalize():m.state==='point'?V(.3,.05,1).normalize():V(.15,1,.31).normalize()
    if(flying&&m.air<.063)axis.copy(dest)
    axis.lerp(dest,1-Math.exp(-dt*40)).normalize()
    obj.quaternion.setFromUnitVectors(up,axis)
    angle+=dt*(flying?49:1);head.rotation.y=angle
    obj.position.copy(q)
    streak.visible=!!(fx&&flying&&d>.65)
    if(!streak.visible)return
    const lateral=V().subVectors(cam.position,q).cross(v).normalize().multiplyScalar(.021*obj.scale.x)
    for(let i=0;i<=10;i++){
      const p=m.flight.at(Math.max(0,m.air-.0035*i))
      for(let j=0;j<2;j++){
        const w=(j?1:-1)*(1-i*.1)
        trace.attributes.position.setXYZ(2*i+j,p.x+w*lateral.x,p.y+w*lateral.y,p.z+w*lateral.z)
      }
    }
    streak.material.opacity=clamp(v.length()*.007,.065,.23)
    trace.attributes.position.needsUpdate=true
  }
}
export async function createView(canvas){
 const tex=await new T.TextureLoader().loadAsync(arena)
 const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'})
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(66,1,.016,70)
 scene.background=new T.Color(0x071122)
 const ambient=new T.HemisphereLight(0xe4f2ff,0x93c7b9,1.09);scene.add(ambient)
 const key=new T.DirectionalLight(0xfff4e9,2.31);key.position.set(-6,11,3)
 key.target.position.set(0,0,-3.6);scene.add(key,key.target);key.castShadow=true
 Object.assign(key.shadow.camera,{near:1,far:28,top:5,bottom:-5,left:-5,right:5})
 key.shadow.mapSize.set(1024,1024);key.shadow.bias=-.00055;key.shadow.normalBias=.014;key.shadow.radius=3
 renderer.shadowMap.type=T.PCFSoftShadowMap
 const fill=new T.DirectionalLight(0xb8e6ff,2.32);fill.position.set(4,2,-7);scene.add(fill)
 const sight=new T.Mesh(new T.RingGeometry(.26,.317,48),new T.MeshBasicMaterial({color:0xd5ff45,transparent:true,opacity:.87,depthWrite:false}))
 sight.rotation.x=-Math.PI/2;scene.add(sight)
 const shadows=venue(scene,tex),rival=createRival(scene),arms=createArms(scene,camera),bird=shuttle(scene)
 const ground=new T.Mesh(new T.PlaneGeometry(11,20),new T.ShadowMaterial({opacity:.3,transparent:true,depthWrite:false}))
 ground.rotation.x=-PI/2;ground.receiveShadow=true;ground.position.set(0,.003,0);scene.add(ground)
 let pitch=0,yaw=0,bob=0,kick=0,roll=0,travel=0,fov=66,duck=0
 const sparks=new T.BufferGeometry(),pts=new Float32Array(36*3),vel=[]
 sparks.setAttribute('position',new T.BufferAttribute(pts,3))
 const mist=new T.Points(sparks,new T.PointsMaterial({color:0xfefffa,size:.0036,transparent:true,depthWrite:false}))
 mist.frustumCulled=false;scene.add(mist);mist.visible=false
 let mistAge=1
 function impact(d){
    if(d.side)return
    kick=(d.kind==='smash'?1:d.kind==='drive'?.58:d.kind==='clear'?.47:.2)*d.q
    if(kick<.32)return
    mist.position.copy(d.c);mistAge=0;vel.length=0
    for(let i=0;i<36;i++)vel.push(V(Math.random()-.5,Math.random()-.45,-Math.random()).multiplyScalar(.72+Math.random()*1.89))
 }
 function resize(mode){
   const w=innerWidth,h=innerHeight
   renderer.setPixelRatio(Math.min(devicePixelRatio*(mode===0?.8:mode===1?1:1.25),Math.sqrt([1050000,2200000,3900000][mode]/w/h)))
   renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix()
   renderer.shadowMap.enabled=mode!==0
   ground.visible=mode!==0
 }
 const project=p=>{
   const v=V().copy(p).project(camera)
   return {x:(1+v.x)*innerWidth/2,y:(1-v.y)*innerHeight/2,visible:v.z<1&&v.z>0}
 }
 function draw(m,opt,elapsed,reset=false){
   const dt=Math.min(.06,elapsed),t=m.time,b=m.p,a=m.a
   const prep=m.state==='ready',serve=m.state==='serve'
   const go=m.state==='flight',playing=go||serve
   if(reset){rival.setKit(m.opts.level);kick=bob=roll=duck=travel=0;mistAge=1}
   const ease=k=>reset?1:1-Math.exp(-dt*k)
   const motion=opt.motion
   const speed=hypot(b.vx,b.vz)
   travel+=speed*dt*3.28
   bob=mix(bob,sin(travel)*Math.min(.027,speed*.006)*motion,ease(20))
   const crouch=m.incoming?clamp((1.44-m.plan.c.y)*.46)*clamp(1.3-m.eta*3):0
   duck=mix(duck,crouch,ease(13))
   const eye=1.671+b.jump+bob+.008*sin(t*2.26)-duck
   camera.position.set(b.x+.012*sin(travel*.5)*motion,eye,b.z)
   let q=m.ball
   if(!m.server&&(prep||serve)){
     const drop=prep?0:clamp((m.elapsed-.032)/.204)**2
     q=V(b.x+.02+.06*drop,mix(eye-.25,1.10,drop),b.z-.62-.11*drop)
   }
   let dx=q.x-b.x,z=b.z-q.z,dy=q.y-eye
   const d=hypot(dx,z)
   const homeYaw=atan2(b.x-a.x,b.z-a.z)
   const follow=go?1:m.state==='point'?.42:0
   const focal=clamp(z/.45)
   const targetYaw=mix(homeYaw,clamp(-atan2(dx,Math.max(1.08,z)),-.94,.94),follow*focal*.87)
   const elevation=atan2(dy,Math.max(.42,d))
   const look=go?mix(-.112,elevation,(dy>0?(m.hitter?.85:.68):.67)*clamp((z+.16)/.54)):(prep||serve)?(m.server?-.106:-.164):-.169
   pitch=mix(pitch,clamp(look,-.87,1.21),ease(13.1))
   yaw=mix(yaw,targetYaw,ease(11.9))
   kick*=Math.exp(-dt*14)
   roll=mix(roll,-b.vx*.0047*motion,ease(9))
   camera.rotation.set(pitch+kick*.037*motion,yaw,roll+kick*.017*motion,'YXZ')
   fov=mix(fov,opt.fov+motion*(speed*.68+kick*7)+(camera.aspect<1.25?6:0),ease(16))
   camera.fov=fov;camera.updateProjectionMatrix();camera.updateMatrixWorld()
   rival.update({...a,dt,t,ball:q,contact:a.shot?.contact})
   const power=m.decision?clamp(.63+m.power*.37):m.charge||0
   const shot=b.shot&&go&&m.hitter===0&&m.air===0?{...b.shot,time:0}:b.shot
   arms.update({...b,shot,reset,dt,t,ball:q,ready:prep&&!m.server,power,handed:1,aimX:m.aim.x})
   sight.visible=!!m.aimTarget
   if(sight.visible){
     sight.position.set(m.aimTarget.x,.012,m.aimTarget.z)
     sight.scale.setScalar(1+sin(t*5)*.08)
   }
   shadows(a,q);bird(m,camera,q,dt,opt.trail)
   mistAge+=dt;mist.visible=mistAge<.22&&motion>.08
   if(mist.visible){
      const u=mistAge
      for(let i=0;i<vel.length;i++)sparks.attributes.position.setXYZ(i,vel[i].x*u,vel[i].y*u-u*u*4,vel[i].z*u)
      sparks.attributes.position.needsUpdate=true;mist.material.opacity=.62*(1-u/.22)
   }
   renderer.render(scene,camera)
   return project(q)
 }
 return {resize,draw,impact,project,renderer}
}
