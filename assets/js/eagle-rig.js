import {Bone,Skeleton,SkinnedMesh,BufferAttribute,MathUtils,Vector3} from './vt-engine.js'
const {smoothstep,lerp}=MathUtils
const {sin,cos,abs,max,min}=Math

// Coordinates and weights are specific to Mint's CC0 flying bald eagle (+Z faces camera).
export function rig(mesh){
 const bones=[],root=bone('Thorax',null,0,0,0)
 function bone(name,parent,x,y,z){
   const b=new Bone()
   b.name=name
   b.position.set(x,y,z)
   if(parent)parent.add(b)
   b.userData.id=bones.length
   bones.push(b)
   return b
 }
 const head=bone('Neck',root,0,.109,.283),tail=bone('Tail',root,0,-.152,-.187)
 const xs=[.13,.285,.49,.665,.824,.945]
 const limbs=[-1,1].map(side=>{
   const name=side===1?'L':'R'
   const leg=bone('Leg'+name,root,.098*side,-.174,.037)
   const foot=bone('Talons'+name,leg,.012*side,-.137,.053)
   const wing=[]
   for(const [j,x] of xs.entries()){
     const prev=j?xs[j-1]:0
     const origin=new Vector3(side*x,.047+(x-.13)*.344,.058+(x-.13)*.41)
     const joint=bone(['Shoulder','Humerus','Elbow','Wrist','Primaries','Tips'][j]+name,wing[j-1]||root,side*(x-prev),j?(x-prev)*.344:origin.y,j?(x-prev)*.41:origin.z)
     joint.userData.origin=origin
     wing.push(joint)
   }
   return {side,leg,foot,wing}
 })
 const geo=mesh.geometry,position=geo.attributes.position
 const ids=new Uint16Array(position.count*4),weights=new Float32Array(ids.length)
 let bottom=Infinity,claw
 for(let i=0;i<position.count;i++){
   const x=position.getX(i),y=position.getY(i),z=position.getZ(i),u=abs(x)
   const {leg,foot,wing}=limbs[+(x>0)]
   const bind=(slot,b,w)=>{ids[4*i+slot]=b.userData.id;weights[4*i+slot]=w}
   if(y<-.18&&z>-.055){
     let a=smoothstep(-y,.18,.265),b=smoothstep(-y,.285,.343)
     bind(0,root,1-a);bind(1,leg,a-b);bind(2,foot,b)
     if(y<bottom){bottom=y;claw=new Vector3(x,y,z)}
   }else if(z<-.17&&y<-.105&&u<.278){
     const a=smoothstep(-z,.17,.34)
     bind(0,tail,a);bind(1,root,1-a)
   }else if(z>.24&&u<.136&&y>.036){
     const a=smoothstep(z,.25,.39)*(1-smoothstep(u,.095,.136))
     bind(0,head,a);bind(1,root,1-a)
   }else{
     const w=smoothstep(u,.106,.195)
     const j=min(xs.length-2,max(0,xs.findLastIndex(v=>v<u)))
     const a=MathUtils.clamp((u-xs[j])/(xs[j+1]-xs[j]),0,1)
     bind(0,root,1-w);bind(1,wing[j],w*(1-a));bind(2,wing[j+1],a*w)
   }
 }
 geo.setAttribute('skinIndex',new BufferAttribute(ids,4))
 geo.setAttribute('skinWeight',new BufferAttribute(weights,4))
 const body=new SkinnedMesh(geo,mesh.material)
 body.frustumCulled=false
 body.add(root);body.updateMatrixWorld(true)
 body.bind(new Skeleton(bones))
 // Resting transforms are computed from absolute poses, never compounded across frames.
 function pose({time,beat,fold,glide,lean,lookX,lookY,alert,tuck,compress}){
   root.rotation.set(-.32*fold+.025*tuck+.082*compress,(.16+.12*lookX)*fold,lean,'YXZ')
   head.rotation.set(.24*fold-.025*tuck+.18*lookY-.06*alert,-.15*fold+.37*lookX,-lean*.9)
   tail.rotation.set(.13*tuck+.84*fold,-lean*.44,lean*.24)
   const phase=time*7.85+.21*sin(time*7.85)
   for(const {side,leg,foot,wing} of limbs){
     leg.rotation.x=1.72*tuck-.17*fold+.17*compress
     foot.rotation.x=.46*tuck+.32*fold-.18*compress
     leg.position.y=-.174+.033*compress
     let lastAngle=0
     for(const [j,b] of wing.entries()){
       const u=j/5,point=b.userData.origin
       const angle=beat*(.59+.38*u)*sin(phase-u*1.55)-.22*glide+.045*sin(time*1.4-u)+side*lean*.29
       const relative=(angle-lastAngle)*(1-fold)
       lastAngle=angle
       // Each segment bends about the preceding joint. During folding it also sweeps aft.
       const prev=wing[j-1]?.userData.origin
       const dx=point.x-(prev?.x||0),dy=point.y-(prev?.y||0),dz=point.z-(prev?.z||0)
       const restX=[.13,.155,.163,.146,.12,.084]
       const restY=[.047,-.012,-.064,-.11,-.14,-.175]
       const restZ=[.1,.042,-.064,-.196,-.316,-.42]
       const delta=v=>v[j]-(v[j-1]||0)
       const local=new Vector3(delta(restX)*side,delta(restY),delta(restZ))
       if(j)local.applyQuaternion(wing[0].quaternion.clone().invert())
       b.position.set(lerp(dx,local.x,fold),lerp(dy,local.y,fold),lerp(dz,local.z,fold))
       b.rotation.set(j?0:-.57*fold,j?0:side*1.49*fold,side*relative,'XYZ')
     }
   }
 }
 const tip=claw.clone()
 function contactOffset(){
   root.updateMatrixWorld(true)
   tip.copy(claw).applyMatrix4(body.skeleton.boneInverses[limbs[+(claw.x>0)].foot.userData.id]).applyMatrix4(limbs[+(claw.x>0)].foot.matrixWorld)
   return body.worldToLocal(tip).y
 }
 return {body,pose,contactOffset}
}
