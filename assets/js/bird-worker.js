import {start} from './flight27.js'
let run
self.onmessage=async ({data})=>{
 if(data.canvas){
  try{
   run=await start(data.canvas,msg=>postMessage(msg))
   postMessage({loaded:true})
  }catch(error){postMessage({failed:error.message})}
 }else run?.(data)
}
