import {Scene,OrthographicCamera,WebGLRenderer,HemisphereLight,DirectionalLight,GLTFLoader,ACESFilmicToneMapping} from './vt-engine.js'
import {rig} from './eagle-rig.js'
const {sin,cos,PI,min,max,abs,exp}=Math
const limit=(a,l,h)=>max(l,min(a,h)),ease=a=>{a=limit(a,0,1);return a*a*(3-2*a)}
const mix=(a,b,t)=>a+(b-a)*t
const response=(a,b,dt,k)=>mix(a,b,1-exp(-dt*k))

export async function start(canvas,notify){
 const scene=new Scene(),cam=new OrthographicCamera(-1,1,1,-1,.1,5000)
 cam.position.z=2200
 const renderer=new WebGLRenderer({canvas,antialias:true,alpha:true,powerPreference:'low-power'})
 renderer.toneMapping=ACESFilmicToneMapping
 renderer.toneMappingExposure=1.09
 const model=await new GLTFLoader().loadAsync(new URL('../img/vt27/eagle.glb',import.meta.url).href)
 const {body,pose,contactOffset}=rig(model.scene.children[0])
 scene.add(body,new HemisphereLight(0xfff6ed,0xc8ae92,1.65))
 function light(color,strength,x,y,z){
   const l=new DirectionalLight(color,strength);l.position.set(x,y,z);scene.add(l)
 }
 light(0xffeacb,2.65,-3,5,4);light(0xffbb70,3.3,-3,1,-4);light(0xb9d9ff,1.15,4,2,3);light(0xffedd9,.85,0,-3,4)
 let W,H,frame=0,last=0,elapsed=0,section,anchor,goal,track,mode='',moving=false
 let x=0,y=0,scale=0,fold=0,lookX=0,lookY=0,cue=0,tx=0,ty=0,alert=0
 const pointer={x:0,y:0}
 const signal=new AbortController()
 const on=(el,name,fn)=>el.addEventListener(name,fn,{signal:signal.signal,passive:true})
 let hidden=false,ready=false,ratio=1
 function state(next){
   if(mode===next)return
   mode=next;notify({mode})
 }
 function bounds(){
   const {rect,safeTop,perch}=anchor
   const s=perch?min(rect.width*.65,rect.top*.8,(rect.top-safeTop)*1.1,H*.315):min(rect.width*.49,rect.height*.84)
   return {safeTop,x:rect.left+rect.width*.5,y:perch?rect.top:rect.top+rect.height*.5,s:max(16,s),perch}
 }
 function fly(first=false){
   goal=bounds()
   const span=goal.s
   const direction=goal.x>W*.48?-1:1
   if(first){x=goal.x+direction*span*.39;y=goal.y-span*.29;scale=span*.23}
   const distance=Math.hypot(x-goal.x,y-goal.y)
   track={t:elapsed,s:scale,x,y,fold,first,dir:direction,
     arc:min(H*.18,span*.82),duration:first?3.7:limit(1.92+distance/W,1.92,2.7)}
   moving=true;wake()
 }
 function update(data){
   const changed=!anchor||data.width!==W||data.height!==H
   const first=!anchor
   section=data.scene
   anchor=data
   W=data.width;H=data.height;ratio=data.ratio
   if(changed){
   cam.left=0;cam.right=W;cam.top=H;cam.bottom=0;cam.updateProjectionMatrix()
   renderer.setPixelRatio(min(ratio,W<760?1:1.25,1920/W,1280/H))
   renderer.setSize(W,H,false)
    }
   if(data.resize&&!first){goal=bounds();track=null;moving=false;wake()}
   else fly(first)
 }
 function tick(ms){
   frame=0
   if(hidden||!goal)return
   const dt=min(.14,Math.max(0,(ms-last)/1000))
   last=ms;elapsed+=dt
   let beat=0,glide=0,lean=0,tuck=0,compress=0
   if(moving){
     const {first,t,dir,duration,arc}=track,p=limit((elapsed-t)/duration,0,1)
     const takeoff=track.fold>.55,perch=goal.perch
     const f=ease(p),rise=ease(p/.27),land=ease((p-.54)/.28)
     const curve=sin(PI*p)**2
     const climb=takeoff?(rise*(perch?1-land:1-f)):curve*.55
     x=mix(track.x,goal.x,f)+dir*arc*.72*curve
     y=mix(track.y,goal.y,perch?ease(p/.82):f)-climb*arc
     scale=mix(track.s,goal.s,perch?ease(p/.8):f)*(1-.3*curve*(takeoff?1:0))
     fold=track.fold*(1-ease(p/.22))+(perch?ease((p-.795)/.205):0)
     tuck=rise*(perch?1-ease((p-.41)/.27):1)
     beat=(takeoff?ease(p/.16):1)*(1-ease((p-.32)/.25))*(section==='about'?.42:1)
     glide=(1-beat)*(1-fold)
     lean=dir*sin(p*2*PI)*.19*curve*(1-fold)
     compress=perch&&p>.81?sin((p-.81)*PI/.19)**2:0
     if(takeoff&&p<.19)state('Takeoff')
     else if(perch&&p>.68)state('Landing')
     else if(p<.18)state(first?'Approach':section==='home'?'ReturnHome':'Transition')
     else if(p<.38)state('Flapping')
     else if(p<.56)state('Banking')
     else state('Gliding')
     if(p>=1)moving=false
   }else{
     fold=goal.perch?1:0;glide=1-fold;tuck=glide
     const watch=elapsed-cue<1.9&&cue>0
     if(!watch){tx=ty=alert=0}
     state(watch?(alert?'Alert':'LookAt'):fold?'Perched':section==='home'?'Gliding':'Idle')
     x=goal.x+glide*goal.s*.025*sin(elapsed*.53)
     y=goal.y+glide*goal.s*.014*cos(elapsed*.86)
     scale=goal.s
     lean=glide*(.047*sin(elapsed*.61)+lookX*.09)
   }
   lookX=response(lookX,tx,dt,4.6);lookY=response(lookY,ty,dt,4.4)
   pose({time:elapsed,beat,fold,glide,lean,lookX,lookY,alert,tuck,compress})
   const sy=scale*(1+.007*sin(elapsed*2.6)*fold)
   body.scale.set(scale,sy,scale)
   body.updateMatrixWorld(true)
   const talonY=contactOffset()*sy
   const weight=moving?max(track.fold*(1-ease((elapsed-track.t)/track.duration/.28)),goal.perch?ease(((elapsed-track.t)/track.duration-.4)/.32):0):fold
   const targetY=y+(talonY+sy*.033)*weight
   const center=max(targetY,goal.safeTop+scale*(.28+.35*beat+.22*(1-fold)))
   body.position.set(x,H-center,0)
   renderer.render(scene,cam)
   if(!ready){ready=true;notify({ready:true})}
   if(moving||weight)notify({shadow:[x,y,scale,weight]})
   if(moving||elapsed-cue<1.9)wake()
   else delayed=setTimeout(wake,section==="home"?40:100)
 }
 let delayed
 function wake(){
   clearTimeout(delayed)
   if(!frame&&!hidden)frame=requestAnimationFrame(tick)
 }
 function focus(px,py,active){
   pointer.x=px;pointer.y=py
   tx=limit((pointer.x-x)/(W*.38),-1,1)
   ty=limit((pointer.y-y)/(H*.42),-1,1)
   cue=elapsed;alert=active?1:0;wake()
 }
 let disposed=false
 function dispose(){
   if(disposed)return
   disposed=true;clearTimeout(delayed);cancelAnimationFrame(frame)
   body.skeleton.dispose();body.geometry.dispose()
   for(const v of Object.values(body.material))if(v?.isTexture)v.dispose()
   body.material.dispose();renderer.dispose();notify({ready:false})
 }
 canvas.addEventListener('webglcontextlost',dispose,{once:true})
 return msg=>{
   if(disposed)return
   if(msg.scene)update(msg)
   if(msg.look)focus(...msg.look)
   if('hidden' in msg){hidden=msg.hidden;last=performance.now();wake()}
   if(msg.dispose)dispose()
 }
}
