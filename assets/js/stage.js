const $=(q,el=document)=>el.querySelector(q),all=(q,el=document)=>[...el.querySelectorAll(q)]
const reduce=matchMedia('(prefers-reduced-motion: reduce)')
const site=new URL('../../',import.meta.url)
let engine,request,sequence=0,slot=0,start,visible=[],effects=[],pending=false
function motion(el,frames,duration=520){
 if(el&&!reduce.matches)effects.push(el.animate(frames,{duration,easing:'cubic-bezier(.2,.72,.22,1)'}))
}
function reset(){
 effects.forEach(x=>x.cancel())
 effects=[]
}
function enter(direction=1){
 reset()
 motion($('.active .frame,.reader>section,.opening'),[
  {clipPath:'inset(0 0 0 100%)',transform:'perspective(1000px) translateX('+direction*65+'px) rotateY('+(-direction*13)+'deg) scale(.93)'},
  {clipPath:'inset(0 0 0 0)',transform:'perspective(1000px) translateX(0px) rotateY(0deg) scale(1)'}],620)
 motion($('.active .caption,.opening p'),[{opacity:0,translate:'0 30px'},{opacity:1,translate:'0 0'}],490)
}
function choose(n,historyMode=false,animate=true){
 const entries=all('.entry')
 if(!entries.length)return
 const url=new URL(location.href),type=url.searchParams.get('type')
 const match=entries.filter(el=>!type||el.dataset.type===type)
 visible=match.length?match:entries
 slot=((n%visible.length)+visible.length)%visible.length
 const selected=visible[slot]
 entries.forEach((el,k)=>{
   el.classList.toggle('active',el===selected)
   el.hidden=el!==selected
   const btn=$('[data-index="'+k+'"]')
   btn.hidden=!visible.includes(el)
   if(el===selected)btn.setAttribute('aria-current','true')
   else btn.removeAttribute('aria-current')
   $('.frame',el).toggleAttribute('data-perch',el===selected)
 })
 all('[data-filter]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.filter===(match.length&&type||''))))
 $('output').value=String(slot+1).padStart(2,'0')+' / '+String(visible.length).padStart(2,'0')
 const sel=$('.selector [aria-current]')
 sel.scrollIntoView({inline:'nearest',block:'nearest',behavior:reduce.matches?'instant':'smooth'})
 $('.active .caption').scrollTop=0
 if(historyMode){
   url.hash=selected.id||selected.dataset.key
   history.pushState(null,'',url)
   languageLinks()
 }
 if(animate){reset();engine?.route();enter(n<0?-1:1)}
}
function languageLinks(){
 for(const a of all('[data-lang]')){
   a.hash=location.hash
   a.search=''
 }
}
function setup(){
 const path=location.pathname.split('/').pop()||'index.html'
 all('#menu a,.contact').forEach(a=>{if(a.getAttribute('href')===path)a.setAttribute('aria-current','page')})
 languageLinks()
 if($('.deck')){
   const entries=all('.entry'),type=new URL(location.href).searchParams.get('type')
   const group=entries.filter(el=>!type||el.dataset.type===type)
   const n=(group.length?group:entries).findIndex(el=>el.dataset.key===location.hash.slice(1))
   choose(Math.max(0,n),false,false)
 }else if(location.hash){
   document.getElementById(location.hash.slice(1))?.scrollIntoView({block:'start'})
 }
}
function menu(open){
 $('#toggle').setAttribute('aria-expanded',String(open));$('#menu').classList.toggle('open',open)
}
async function navigate(url,push=true){
 const id=++sequence;reset()
 request?.abort()
 request=new AbortController()
 menu(false)
 const surface=$('#surface')
 surface.setAttribute('aria-busy','true')
 try{
   const res=await fetch(url,{signal:request.signal})
   if(!res.ok)throw Error('Route '+res.status)
   const doc=new DOMParser().parseFromString(await res.text(),'text/html')
   if(id!==sequence)return
   const next=$('#surface',doc)
   if(!next)throw Error('Missing scene')
   if(push)history.pushState(null,'',url)
   document.documentElement.lang=doc.documentElement.lang
   document.documentElement.dir=doc.documentElement.dir
   document.body.dataset.scene=doc.body.dataset.scene
   document.title=doc.title
   const metadata='meta[name=description],meta[property],meta[name=robots],link[rel=canonical],link[rel=alternate],script[type="application/ld+json"]'
   for(const el of all(metadata))el.remove()
   document.head.append(...all(metadata,doc))
   surface.replaceChildren(...next.childNodes)
   setup()
   $('#main').focus({preventScroll:true})
   engine?.route()
   enter()
 }catch(e){
   if(e.name!=='AbortError')location.assign(url)
 }finally{if(id===sequence)surface.removeAttribute('aria-busy')}
}
function interrupt(){
 sequence++;request?.abort();$('#surface').removeAttribute('aria-busy')
}
function step(n){interrupt();choose(slot+n,true)}
document.addEventListener('click',e=>{
 if(!e.target.closest('header'))menu(false)
 const b=e.target.closest('button'),a=e.target.closest('a')
 if(b){
   if(b.id==='directory')$('dialog').showModal()
   if(b.id==='close')$('dialog').close()
   if(b.id==='toggle')menu(!$('#menu').classList.contains('open'))
   if(b.dataset.shift)step(+b.dataset.shift)
   if(b.dataset.index!=null){
    interrupt()
    choose(visible.indexOf(all('.entry')[+b.dataset.index]),true)
   }
   if(b.dataset.filter!=null){
     interrupt()
     const url=new URL(location.href)
     if(b.dataset.filter)url.searchParams.set('type',b.dataset.filter)
     else url.searchParams.delete('type')
     url.hash=''
     history.pushState(null,'',url);choose(0);languageLinks()
   }
 }
 if(!a||e.ctrlKey||e.metaKey||e.altKey||e.shiftKey||e.button!==0||a.target||a.hasAttribute('download'))return
 const dest=new URL(a.href)
 if(a.getAttribute('href').startsWith('#')||dest.origin!==location.origin||!dest.pathname.endsWith('.html')||document.querySelector('base'))return
 e.preventDefault()
 if(a.dataset.lang)try{localStorage.setItem('language',a.dataset.lang)}catch{}
 navigate(dest)
})
addEventListener('popstate',()=>navigate(new URL(location.href),false))
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&$('#menu').classList.contains('open')){menu(false);$('#toggle').focus()}
 if($('.deck')&&!$('dialog').open&&!e.altKey&&!e.ctrlKey&&['ArrowLeft','ArrowRight'].includes(e.key)){
   e.preventDefault();step((e.key==='ArrowRight'?1:-1)*(document.documentElement.dir==='rtl'?-1:1))
 }
})
document.addEventListener('touchstart',e=>{start=e.target.closest('.entries')?e.touches[0]:null},{passive:true})
document.addEventListener('touchend',e=>{
 if(!start||!$('.deck'))return
 const dx=e.changedTouches[0].clientX-start.clientX
 if(Math.abs(dx)>Math.max(50,Math.abs(e.changedTouches[0].clientY)*1.35))step(Math.sign(dx)*(document.documentElement.dir==='rtl'?1:-1))
 start=null
},{passive:true})
document.addEventListener('input',e=>{
 if(e.target.id!=='query')return
 const links=all('#results a')
 links.forEach(a=>a.hidden=!a.textContent.toLowerCase().includes(e.target.value.trim().toLowerCase()))
 $('#empty').hidden=links.some(a=>!a.hidden)
})
document.addEventListener('submit',e=>{
 const form=e.target
 if(form.id!=='brief')return
 e.preventDefault()
 const fields=all('[required]',form)
 const invalid=fields.find(x=>!x.validity.valid||!x.value.trim()||(x.type==='tel'&&!/^\+?[\d\s()-]{6,25}$/.test(x.value)))
 for(const field of fields)field.setAttribute('aria-invalid',String(field===invalid))
 $('[role=alert]',form).hidden=!invalid
 if(invalid){invalid.focus();return}
 const url=new URL(form.action)
 url.searchParams.set('phone',form.elements.phone.value)
 url.searchParams.set('text',fields.map(x=>x.labels[0].firstChild.textContent+' — '+x.value.trim()).join('\n'))
 location.assign(url.href)
})
async function visual(){
 if(reduce.matches||navigator.connection?.saveData||!window.WebGL2RenderingContext){
   engine?.dispose();engine=null;document.body.dataset.fallback='true';return
 }
 if(pending||engine)return
 pending=true
 try{
   const {mount}=await import('./wildlife.js')
   engine=await mount($('#wildlife'))
   if(reduce.matches){engine.dispose();engine=null;document.body.dataset.fallback='true'}
   else delete document.body.dataset.fallback
 }catch(err){document.body.dataset.fallback='true';console.warn('WebGL unavailable',err.message)}
 finally{pending=false}
}
try{
 const stored=localStorage.getItem('language')
 if(location.pathname===site.pathname&&['en','fr'].includes(stored))location.replace(stored+'/index.html'+location.search+location.hash)
}catch{}
setup()
reduce.addEventListener('change',visual)
visual()

