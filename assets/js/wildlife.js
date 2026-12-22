export async function mount(host){
 const canvas=host.querySelector('canvas'),shadow=host.querySelector('.contact-shadow')
 const signal=new AbortController()
 const on=(el,type,fn)=>el.addEventListener(type,fn,{signal:signal.signal,passive:true})
 let worker,send,ended=false
 function notify(msg){
   if(ended)return
   if(msg.mode)host.dataset.motion=msg.mode
   if(msg.ready===false){dispose();document.body.dataset.fallback='true'}
   if(msg.ready)host.dataset.ready='true'
   if(msg.shadow){
    const [x,y,s,w]=msg.shadow
    shadow.style.transform='translate3d('+x+'px,'+y+'px,0) translate(-50%,-35%) scaleX('+s*.004+')'
    shadow.style.opacity=String(w*.87)
   }
 }
 function dispose(){
   if(ended)return
   ended=true;signal.abort()
   send?.({dispose:true})
   worker?.terminate()
   canvas.replaceWith(canvas.cloneNode(false))
   host.dataset.ready='false';shadow.style.opacity='0'
 }
 if(typeof canvas.transferControlToOffscreen==='function'&&typeof Worker==='function'){
   try{
    worker=new Worker(new URL('./bird-worker.js',import.meta.url),{type:'module'})
    const offscreen=canvas.transferControlToOffscreen()
    send=data=>worker.postMessage(data)
    await new Promise((resolve,reject)=>{
      worker.onerror=e=>reject(Error(e.message))
      worker.onmessage=({data})=>{
       if(data.loaded)resolve()
       else if(data.failed)reject(Error(data.failed))
       else notify(data)
      }
      worker.postMessage({canvas:offscreen},[offscreen])
    })
   }catch(error){dispose();throw error}
 }else{
   const {start}=await import('./flight27.js')
   send=await start(canvas,notify)
 }
 function route(resize=false){
   const target=document.querySelector('[data-perch],[data-air]')
   if(ended||!target)return
   const {width,height,left,top}=target.getBoundingClientRect()
   send({scene:document.body.dataset.scene,rect:{left,top,width,height},perch:target.hasAttribute('data-perch'),
     safeTop:document.querySelector('header').getBoundingClientRect().bottom+6,
     width:host.clientWidth,height:host.clientHeight,ratio:devicePixelRatio,resize})
 }
 on(window,'resize',()=>route(true))
 on(document,'visibilitychange',()=>send({hidden:document.hidden}))
 on(document,'pointermove',e=>send({look:[e.clientX,e.clientY,!!e.target.closest('a,button')]}))
 on(document,'pointerdown',e=>send({look:[e.clientX,e.clientY,true]}))
 on(document,'focusin',e=>{const r=e.target.getBoundingClientRect();send({look:[r.left+r.width/2,r.top,true]})})
 on(window,'pagehide',e=>{if(!e.persisted)dispose()})
 route()
 return {route,dispose}
}
