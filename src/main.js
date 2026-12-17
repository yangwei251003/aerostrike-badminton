import {Match,players,shots} from './game.js'
import {Replay} from './replay.js'
import {step,clamp} from './flight.js'
import {createView} from './view.js'
import {createAudio} from './audio.js'
import cover from './cover.png'
import title from './title.ttf'

const $=s=>document.querySelector(s),el=id=>document.getElementById(id)
const text=(id,v)=>{const a=el(id);if(a.textContent!==String(v))a.textContent=v}
const html=(id,v)=>{const a=el(id);if(a.dataset.content!==v){a.innerHTML=v;a.dataset.content=v}}
const show=(id,v)=>el(id).hidden=!v
const ui=el('overlay'),section=$('section'),court=el('court'),audio=createAudio()
const face=new FontFace('Barlow','url('+title+')')
document.fonts.add(face);face.load()
el('poster').style.backgroundImage='url('+cover+')'
const dataKey='aerostrike-1'
let old={}
try{old=JSON.parse(localStorage.getItem(dataKey))||{}}catch{}
const opt={level:0,goal:5,motion:matchMedia('(prefers-reduced-motion:reduce)').matches?0:.74,assist:true,
  help:true,sfx:.9,music:.5,trail:true,quality:1,fov:62,sens:1,...old.opt}
const rec={games:0,wins:0,speed:0,best:0,tours:0,perfect:0,...old.rec}
const save=()=>{try{localStorage.setItem(dataKey,JSON.stringify({opt,rec}))}catch{}}
const sync=()=>{
  const b=players[opt.level]
  text('level',b.name+' · '+b.level);text('goal',opt.goal+' 分局')
  audio.volumes(opt.sfx,opt.music)
}
sync()
let game=null,view=null,pane='',scene='menu',stage=0,prev='',last=performance.now(),debt=0,slow=0,transit=false
let hideTime=0,flash=0,pressed='',heldSince=0,source='',queued=''
let freeze=false,film,restore

const icon=s=>'<svg><use href="#'+s+'"/></svg>'
const btn=(op,label,style='soft')=>'<button class="'+style+'" data-op="'+op+'">'+label+'</button>'
const row=(a,b)=>'<div class="row"><span>'+a+'</span>'+b+'</div>'
const choose=(op,a,b,active=false)=>btn(op,a+'<small>'+b+'</small>','option'+(active?' active':''))
const grid=items=>'<div class="records">'+items.map(([v,k])=>'<div><b>'+v+'</b><small>'+k+'</small></div>').join('')+'</div>'
const range=(s,k,a=0,b=100,v=100)=>row(s,'<input aria-label="'+s+'" type="range" data-k="'+k+'" data-v="'+v+'" min="'+a+'" max="'+b+'" value="'+Math.round(opt[k]*v)+'">')
const toggle=(s,k)=>row(s,btn(k,opt[k]?'开启':'关闭',''))
const primary=(o,s)=>btn(o,s,'primary')
const closeButton='<button class="exit" aria-label="返回" data-op="back">'+icon('close')+'</button>'
function modal(p){
   if(!pane)prev=document.activeElement
   pane=p;show('overlay',true)
   let h='',tag='',body=''
   if(p==='level'){
    tag='SELECT RIVAL';h='选择对手'
    body=players.map((v,i)=>choose('level'+i,v.name+'　'+v.level,['底线相持，节奏舒缓','放网调动，伺机突击','抢点下压，封堵直线'][i],i===opt.level)).join('')
   }else if(p==='goal'){
    tag='MATCH FORMAT';h='单局赛制'
    body=[5,11,21].map(v=>choose('goal'+v,v+' 分制','净胜两分 · '+(v===5?9:v+9)+' 分封顶',v===opt.goal)).join('')
   }else if(p==='help'){
    tag='CONTROLS';h='打好第一拍'
    body='<p>左键发长球。来球白圈收成绿色时点按回球。想加力，可在显示「等待来球」时按住，绿圈时松开。</p>'+
      row('<kbd>鼠标</kbd> 或 <kbd>方向键</kbd>','指定左右落点，上深下浅')+
      row('<kbd>左键</kbd> / <kbd>J</kbd>','长发球 · 高远 · 挑后场')+
      row('<kbd>右键</kbd> / <kbd>K</kbd>','短发球 · 吊球 · 搓网前')+
      row('<kbd>空格</kbd> / <kbd>L</kbd>','高球扣杀 · 中球平抽 · 低球救起')+
      row('<kbd>W A S D</kbd> + <kbd>Shift</kbd>','手动移动 · 加速追球')+
      row('<kbd>Tab</kbd> / <kbd>H</kbd> / <kbd>V</kbd>','跑位辅助 / 操作 / 提示')+
      row('<kbd>Esc</kbd> / <kbd>F</kbd> / <kbd>R</kbd>','暂停 / 全屏 / 慢放')+
      '<p>小地图上，黄框是当前目标，白点是你，橙点是对手，蓝圈是接球站位。可在击球前继续调整方向。辅助开启时也能用 WASD 抢位，松开即恢复。</p>'+primary('back','明白了')
   }else if(p==='tour'){
    tag='OPEN SERIES';h='巡回挑战'
    body='<p>依次击败三位对手，拿下巡回赛奖杯。每场采用 '+opt.goal+' 分制，落败后可以重试当前场。</p>'+
      players.map((v,i)=>row('0'+(i+1)+'　'+v.name,'<small>'+v.level+'　/　'+v.style+'</small>')).join('')+primary('t0','挑战林澈')
   }else if(p==='drill'){
    tag='TRAINING';h='专项训练'
    body='<p>无局分限制，自动补球。先练击球时机，再控制方向。陪练尽量按选定线路回球，遇到死球或低球会调整。</p>'+
    choose('d0','01　高远与扣杀','后场高球')+choose('d1','02　网前手感','前场短球')+choose('d2','03　接杀防守','先挑球，再接杀')
   }else if(p==='stats'){
    tag='PERSONAL BEST';h='我的战绩'
    body=grid([[rec.games,'完成比赛'],[rec.wins,'获胜场次'],[rec.tours,'巡回赛冠军'],[rec.speed,'最高球速 km/h'],[rec.best,'最长回合 · 拍'],[rec.perfect,'精准击球']])+'<p>战绩保存在当前浏览器。专项训练不计入比赛记录。</p>'+primary('back','返回')
   }else if(p==='options'){
    tag='SETTINGS';h='比赛设置'
    body=range('击球与环境音','sfx')+range('音乐','music')+range('镜头动感','motion')+range('垂直视角','fov',55,82,1)+range('瞄准灵敏度','sens',60,155)+
      toggle('辅助跑位','assist')+row('球路提示与小地图',btn('helpToggle',opt.help?'开启':'关闭',''))+toggle('球速拖影','trail')+
      row('画质',btn('quality',['流畅','均衡','精细'][opt.quality],''))+primary('back','完成')
   }else if(p==='pause'){
    tag='TIME OUT';h='暂停'
    body=primary('resume','继续比赛')+(film?.available?btn('playback','回看最近几拍　R'):'')+btn('help','操作指南')+btn('options','比赛设置')+btn('reset','重新开始本场')+btn('home','返回主菜单')
   }else if(p==='summary'){
    const win=game.result.win,tour=game.opts.mode==='tour',s=game.stats
    tag=tour?'OPEN SERIES   /   0'+(stage+1):'FULL TIME'
    h=win?(tour&&stage===2?'巡回赛冠军':'赢下比赛'):'惜败'
    body='<div class="final">你<b>'+game.score[0]+'</b><b>:</b><b>'+game.score[1]+'</b>'+game.ai.name+'</div>'+
     grid([[s.best,'最长回合 · 拍'],[s.speed,'最高球速 km/h'],[s.smash,'杀球次数'],[s.hits,'成功回球'],[Math.round(s.perfect/Math.max(1,s.hits)*100)+'%','精准占比'],[s.errors,'下网或出界']])+
     (tour&&win&&stage<2?primary('advance','下一场 · '+players[stage+1].name):tour&&win?primary('t0','再战巡回赛'):primary('reset','再来一场'))+(film?.available?btn('playback','慢放最后一分'):'')+btn('home','返回主菜单')
   }else{
    tag='GRAPHICS';h='无法进入球场';body='<p>请使用支持 WebGL 2 的桌面浏览器，并开启硬件加速。</p>'+btn('home','返回')
   }
   section.innerHTML=(p==='summary'?'':closeButton)+'<div class="tag">'+tag+'</div><h2>'+h+'</h2>'+body
   section.scrollTop=0
   if(!section.contains(document.activeElement))section.querySelector('.primary,.option')?.focus({preventScroll:true})
}
function close(){
  pane='';show('overlay',false);section.innerHTML=''
  if(scene==='menu'&&prev?.focus)prev.focus({preventScroll:true})
}
function back(){
  if(scene==='over')return home()
  if(scene==='pause'&&pane!=='pause')return modal('pause')
  if(scene==='pause')return resume()
  close()
}
function home(){
  game=null;scene='menu';show('menu',true);show('hud',false);court.style.display='none'
  close();audio.mode('menu');sync()
}
function release(){
 pressed='';source='';queued='';if(game)game.charge=0
 if(game)game.keys={}
}
function pause(p='pause'){
  if(scene!=='play')return
  scene='pause';release();audio.mode('pause');modal(p)
}
function resume(){
  scene='play';last=performance.now();debt=0;close();audio.mode('play')
}
function finish(d){
  scene='over';release();audio.mode('end')
  rec.games++;rec.wins+=+d.win;rec.best=Math.max(rec.best,game.stats.best)
  rec.tours+=+(d.win&&game.opts.mode==='tour'&&stage===2)
  rec.speed=Math.max(rec.speed,game.stats.speed);rec.perfect+=game.stats.perfect
  save();modal('summary')
}
async function start(mode='single',level=opt.level,feed=0){
  if(transit)return
  transit=true;close();show('loading',true);scene='enter';stage=level
  await face.loaded.catch(()=>{})
  await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))
  try{
    if(!view)view=await createView(court)
    court.style.display='block'
    view.resize(opt.quality);slow=0
    film=new Replay()
    game=new Match({level,goal:opt.goal,mode,assist:opt.assist,feed},events)
    release();hideTime=flash=0;last=performance.now();debt=0
    audio.mode('play');show('hud',true)
    text('mode',game.drill?['高远与扣杀','网前手感','接杀防守'][feed]:'单打  /  '+(mode==='tour'?'巡回赛 0'+(stage+1):opt.goal+' 分局'))
    text('rival',game.drill?'陪练':game.ai.name)
    el('op').style.borderColor=['#ff673f','#42caff','#bf85ff'][level]
    view.draw(game,opt,.016,true)
    updateHud(null);show('menu',false);scene='play';last=performance.now()
    document.activeElement?.blur()
  }catch(e){
    console.error(e);scene='menu';show('hud',false);show('menu',true);modal('error')
  }finally{transit=false;show('loading',false)}
}
function toast(v,d=.75){
  hideTime=game.time+d;html('message',v)
}
function playback(){
 if(!film?.available||!game||scene==='replay')return
 restore=scene;release();close();scene='replay'
 film.play();show('hud',false);show('replay',true);audio.mode('play')
 view.draw(film.list[0],opt,.016,true)
 last=performance.now()
}
function replayTick(dt){
 const f=film.step(dt,(ev,d,s)=>{
   if(ev==='hit'){audio.hit(d.kind,d.q,d.side?'ai':'player',clamp((d.c.x-s.p.x)/4,-1,1));view.impact(d)}
   if(ev==='swing'&&!d.i)audio.swing(d.s.kind,.72)
   if(ev==='net')audio.net()
   if(ev==='land')audio.land()
 })
 view.draw(f,opt,dt*.52)
 $('#replay div').style.transform='scaleX('+film.fraction+')'
 if(film.ended)endReplay()
}
function endReplay(){
 if(scene!=='replay')return
 show('replay',false);show('hud',true);scene=restore
 view.draw(game,opt,.016,true);last=performance.now()
 if(scene==='pause'){audio.mode('pause');modal('pause')}
 if(scene==='over'){audio.mode('end');modal('summary')}
}
function events(ev,d){
 if(ev==='ready')film.reset()
 if(['swing','hit','net','land'].includes(ev))film.sound(ev,d)
 const side=i=>i?'ai':'player',pan=x=>clamp((x-(game?.p.x||0))/4,-1,1)
 if(ev==='ready'){
   hideTime=0;audio.ui('ready');heldSince=0;pressed='';queued='';flash=0
   html('pace','')
 }else if(ev==='hit'){
   if(!d.side){pressed='';game.charge=0}
   audio.hit(d.kind,d.q,side(d.side),pan(d.c.x));view.impact(d)
   html('pace',d.speed+'<small>KM/H</small>')
   if(!d.side){
     if(d.kind!=='serve')toast(shots[d.kind]+'<small>'+(d.boost>.62?'蓄力命中':d.q>.89?'精准':d.q>.68?'扎实':d.early?'偏早':'偏晚')+'</small>')
     flash=opt.motion*(d.kind==='smash'?.65:.13)
     if(d.kind==='smash')slow=.033
   }
 }else if(ev==='swing'&&!d.i)audio.swing(d.s.kind,game.power*.46+.54)
 else if(ev==='step')audio.step(clamp(d.mag*.18,.27,1),side(d.i),pan(d.b.x))
 else if(ev==='point'){
   pressed='';game.charge=0;queued=''
   audio.point(d.win,d.final,game.rally)
   if(game.rally>9)audio.breath(.68)
   text('verdict',d.win?'你得分':'对手得分')
   text('reason',d.reason+'　/　'+game.rally+' 拍')
   el('win').style.borderColor=d.win?'var(--lime)':'#fd755a'
 }else if(ev==='over')finish(d)
 else if(ev==='net')audio.net()
 else if(ev==='land')audio.land(pan(d.x))
 else if(ev==='hint')toast(d,.52)
}
const ctx=$('#map canvas').getContext('2d')
const toX=x=>128+x*44,toZ=z=>211+z*30.5
function map(){
 const {a,p,ball,flight:f}=game,c=ctx
 c.clearRect(0,0,256,422)
 c.fillStyle='#237465ac';c.fillRect(14,7,228,408)
 c.strokeStyle='#c2d9dc99';c.lineWidth=3;c.strokeRect(14,7,228,408);c.beginPath()
 for(const s of [-1,1]){
   c.moveTo(14,toZ(1.98*s));c.lineTo(242,toZ(1.98*s));c.moveTo(128,toZ(s*1.98));c.lineTo(128,toZ(s*6.7))
 }
 c.stroke();c.fillStyle='#f2faff';c.fillRect(4,209,248,4)
 function dot(v,r,color){
   c.fillStyle=color;c.beginPath();c.arc(toX(v.x),toZ(v.z),r,0,Math.PI*2);c.fill()
 }
 const target=game.aimFor(game.decision?.action||pressed||(!f?'long':'attack'),!game.server&&!f)
 c.strokeStyle='#cfff31';c.lineWidth=5
 c.strokeRect(toX(target.x)-13,toZ(target.z)-13,26,26)
 if(game.incoming){
   c.strokeStyle='#88eeff';c.beginPath();c.arc(toX(game.plan.x),toZ(game.plan.z),15,0,Math.PI*2);c.stroke()
 }
 dot(p,11,'#fff');dot(a,11,'#ff713e');dot(ball,6,'#daff36')
}
function updateHud(q){
 const m=game,serve=m.state==='ready',point=m.state==='point',guide=opt.help
 const eta=m.eta
 const can=m.incoming&&!m.decision&&!m.failed&&eta>-.1
 const sweet=eta<=.235&&eta>=.089
 text('pScore',m.score[0]);text('aScore',m.score[1])
 el('pl').classList.toggle('serving',!m.server);el('op').classList.toggle('serving',!!m.server)
 text('status',m.drill?'训练累计　'+m.stats.hits+' 次回球':Math.max(...m.score)>=m.opts.goal-1&&!m.result?.final?(m.score[0]===m.score[1]?'平分':'局点'):'')
 html('count',m.rally+'<small>RALLY</small>')
 show('win',point);show('energy',!point&&guide);show('map',guide&&!point)
 text('assist',opt.assist?'辅助跑位':'手动跑位')
 $('#energy i').style.transform='scaleX('+m.p.energy+')'
 if(guide&&!point)map()
 show('guide',!point&&guide)
 if(guide)html('guide',serve&&!m.server?'<b>你发球</b><kbd>左键</kbd> 长球 <kbd>右键</kbd> 短球　·　移动鼠标瞄准':
  '<kbd>左键</kbd> 高远 <kbd>右键</kbd> 吊球 <kbd>空格</kbd> 进攻 <kbd>H</kbd> 操作')
 show('timing',(!point&&(serve||can&&guide||m.decision&&guide)))
 if(serve)text('tip',m.server?'准备接发':m.round?'点击发球':'点击发球 · 绿圈时回击')
 else if(m.decision)text('tip',m.state==='serve'?'发球':shots[m.decision.kind]+' · 已准备')
 else if(can&&guide)text('tip',pressed?(eta<=m.window?'松开击球！':'蓄力 '+Math.round(m.charge*100)+'%'):eta>m.window?'等待来球':eta<-.01?'救球！':sweet?'现在击球！':m.plan.c.y>=1.94?'可扣杀':'可以回球')
 el('tip').style.color=can&&eta<=m.window?'var(--lime)':'white'
 const max=.76
 el('meter').style.display=can&&eta<max?'block':'none'
 $('#meter i').style.left=clamp(1-eta/max)*100+'%'
 if(can&&guide&&m.round<2&&m.eta>m.window&&m.eta<1.27&&!pressed){
   text('tip','等绿圈点按 · 也可提前按住')
 }
 const visible=guide&&can&&q?.visible&&eta<1.2
 show('ret',visible)
 if(visible){
   const r=clamp(eta/.64)*42+15
   const e=el('ret').style
   e.left=q.x+'px';e.top=q.y+'px';e.width=e.height=r*2+'px'
   e.borderColor=sweet?'#ddff31':eta<m.window?'#daff77':'#ffffffab'
   e.borderWidth=sweet?'3px':'1.6px'
 }
 show('message',!point&&m.time<hideTime)
 el('flash').style.opacity=flash
}
function aim(dx,dy){game.aim={x:clamp(dx,-1,1),y:clamp(dy,-1,1)}}
function begin(action,code){
 if(!game||scene!=='play')return
 if(game.incoming&&game.eta>game.window&&!game.decision){
   pressed=action;heldSince=game.time;source=code;return
 }
 if(game.state==='flight'&&!game.hitter&&game.eta<.16&&game.eta>=0){
    queued=action;source=code;heldSince=game.time;return
 }
 input(action)
}
function end(code){
 if(source!==code)return
 if(pressed&&game?.incoming&&scene==='play')game.press(pressed,game.charge)
 if(game)game.charge=0
 pressed='';source='';queued=''
}
function input(action){
 if(!game||scene!=='play')return
 if(game.state==='point'){if(game.elapsed>.45)game.next();return}
 game.press(action)
}
function cmd(o){
 audio.ui(o==='back'?'back':'click')
 if(o==='playback')playback()
 else if(o==='endReplay')endReplay()
 else if(o==='back')back()
 else if(o==='single')start()
 else if(o==='pause')pause()
 else if(o==='home')home()
 else if(o==='resume')resume()
 else if(o==='reset')start(game.opts.mode,stage,game.opts.feed)
 else if(o==='advance')start('tour',stage+1)
 else if(o==='t0')start('tour',0)
 else if(/^d[012]$/.test(o))start('drill',0,+o[1])
 else if(/^(level|goal)\d/.test(o)){
   const k=o.startsWith('goal')?'goal':'level'
   opt[k]=Number(o.slice(k.length));sync();save();back()
 }else if(o==='expand'){
   const request=document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen?.()
   request?.catch(()=>{})
 }else if(['quality','assist','trail','helpToggle'].includes(o)){
   if(o==='quality'){
     opt.quality=(opt.quality+1)%3;view?.resize(opt.quality)
   }else{
     const k=o==='helpToggle'?'help':o
     opt[k]=!opt[k]
     if(game)game.opts.assist=opt.assist
   }
   save();modal('options')
 }else modal(o)
}
document.addEventListener('input',e=>{
 const {k,v}=e.target.dataset
 if(k){opt[k]=e.target.value/v;sync();save()}
})
document.addEventListener('click',e=>{
 const b=e.target.closest('button')
 if(b)cmd(b.dataset.op)
 else if(e.target===ui&&pane!=='summary')back()
})
document.addEventListener('pointerover',e=>{if(e.target.matches('button'))audio.ui('hover')})
document.addEventListener('pointerdown',()=>audio.unlock(),{capture:true})
court.addEventListener('contextmenu',e=>e.preventDefault())
function pointer(e){
 if(scene==='play'&&e.pointerType!=='touch')aim((e.clientX/innerWidth-.5)*2.62*opt.sens,(e.clientY/innerHeight-.5)*2.5*opt.sens)
}
court.addEventListener('pointermove',pointer)
court.addEventListener('pointerdown',e=>{
 if(scene!=='play')return
 e.preventDefault();pointer(e)
 begin(e.button===2?'touch':e.button===1?'attack':'long','button'+e.button)
})
window.addEventListener('pointerup',e=>end('button'+e.button))
const keyShot={Space:'attack',KeyJ:'long',KeyK:'touch',KeyL:'attack'}
window.addEventListener('keydown',e=>{
 const k=e.code
 if(e.altKey||e.metaKey||e.ctrlKey)return
 if(scene==='play'&&(/^(Arrow|Space|Tab)/.test(k)))e.preventDefault()
 if(e.repeat||transit)return
 audio.unlock()
 if(scene==='replay'){if(k==='Escape'||k==='KeyR')endReplay();return}
 if(k==='KeyR'&&['play','pause','over'].includes(scene)){playback();return}
 if(k==='Escape'){if(pane)back();else if(scene==='play')pause();return}
 if(k==='KeyF'){cmd('expand');return}
 if(pane)return
 if(k==='KeyH'){if(scene==='play')pause('help');else modal('help');return}
 if(scene==='menu'&&k==='Enter'&&!document.activeElement.matches('button')){start();return}
 if(scene!=='play')return
 game.keys[k]=true
 if(k==='KeyV'){
    opt.help=!opt.help;save()
    toast(opt.help?'已开启提示':'已隐藏提示 · V 恢复')
 }
 if(k==='Tab'){
    opt.assist=!opt.assist;game.opts.assist=opt.assist;save()
    toast(opt.assist?'辅助跑位已开启':'手动跑位 · WASD')
 }
 if(keyShot[k])begin(keyShot[k],k)
})
window.addEventListener('keyup',e=>{end(e.code);if(game)game.keys[e.code]=false})
window.addEventListener('resize',()=>view?.resize(opt.quality))
window.addEventListener('blur',()=>{if(scene==='replay')endReplay();if(scene==='play'&&!__TEST__)pause()})
document.addEventListener('visibilitychange',()=>{if(document.hidden&&scene==='play'&&!__TEST__)pause()})
court.addEventListener('webglcontextlost',e=>{e.preventDefault();pause()})
function advance(dt){
 const m=game,k=m.keys
 const dx=+!!k.ArrowRight-+!!k.ArrowLeft,dy=+!!k.ArrowDown-+!!k.ArrowUp
 if(dx||dy)aim(m.aim.x+dx*dt*2.8,m.aim.y+dy*dt*2.8)
 if(queued&&m.incoming){
   if(m.eta<=m.window)m.press(queued)
   else pressed=queued
   queued=''
 }
 if(pressed&&m.incoming){
   m.charge=clamp((m.time-heldSince)/.38)
   if(m.eta<.061){m.press(pressed,m.charge*.4);pressed='';m.charge=0}
 }
 const tempo=m.state==='point'||m.state==='ready'?1:m.speed
 debt+=dt*tempo*(slow>0?.31:1)
 slow=Math.max(0,slow-dt)
 flash*=Math.exp(-dt*23)
 while(debt>=step&&scene==='play'){m.tick();film.capture(m);debt-=step}
 m.aimTarget=opt.help&&(!m.server&&!m.flight||m.incoming)&&m.state!=='point'?m.aimFor(m.decision?.action||pressed||(!m.flight?'long':'attack'),!m.flight):null
 const q=view.draw(m,opt,dt,m.state==='ready'&&m.elapsed<dt+.001)
 updateHud(q)
}
function loop(now){
 const dt=clamp((now-last)/1000,0,.073);last=now
 if(scene==='play'&&!freeze)advance(dt)
 else if(scene==='replay'&&!freeze)replayTick(dt)
 requestAnimationFrame(loop)
}
if(__TEST__)window.qa={get m(){return game},get v(){return view},get scene(){return scene},
 advance,opt,start,film:()=>film,replayTick,set freeze(v){freeze=v},input}
requestAnimationFrame(loop)

