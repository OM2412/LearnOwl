import {useEffect,useRef} from 'react'
import './cloud-flow.css'
import {cloudVelocity} from './cloud-motion'
export default function CloudFlow(){
 const canvas=useRef<HTMLCanvasElement>(null)
 useEffect(()=>{
  const el=canvas.current,ctx=el?.getContext('2d')
  if(!el||!ctx)return
  const motion=matchMedia('(prefers-reduced-motion: reduce)')
  const texture=document.createElement('canvas');texture.width=240;texture.height=120
  const brush=texture.getContext('2d')
  if(!brush)return
  for(let i=0;i<7;i++){
   const x=30+i*29,y=65+Math.sin(i*1.7)*14,r=31+Math.sin(i)*9
   const g=brush.createRadialGradient(x,y,0,x,y,r)
   g.addColorStop(0,'rgba(178,181,224,.18)');g.addColorStop(.45,'rgba(134,153,202,.09)');g.addColorStop(1,'rgba(106,138,188,0)')
   brush.fillStyle=g;brush.fillRect(x-r,y-r,r*2,r*2)
  }
  let width=1,height=1,id=0,last=0,time=0,painted=0
  const particles=Array.from({length:30},(_,i)=>({x:((i*17)%31)/31,y:((i*13)%29)/29,size:.6+((i*7)%11)/12}))
  function resize(){if(!el)return;const box=el.getBoundingClientRect();width=box.width;height=box.height;const d=Math.min(devicePixelRatio||1,1.5);el.width=Math.round(width*d);el.height=Math.round(height*d);ctx?.setTransform(d,0,0,d,0,0);last=0;if(motion.matches){cancelAnimationFrame(id);id=requestAnimationFrame(draw)}}
  const observer=new ResizeObserver(resize);observer.observe(el);resize()
  function draw(stamp:number){
   id=requestAnimationFrame(draw)
   if(document.hidden){last=0;return}
   if(stamp-painted<33&&!motion.matches)return
   const dt=last?Math.min(.08,(stamp-last)/1000):0;last=stamp;painted=stamp
   if(!motion.matches)time+=dt
   ctx!.clearRect(0,0,width,height)
   for(const p of particles){
    if(!motion.matches){const v=cloudVelocity(p.x,p.y,time);p.x=(p.x+v.x*dt+1)%1;p.y=(p.y+v.y*dt+1)%1}
    const size=Math.max(190,width*.35)*p.size
    for(const wrap of [-1,0,1])ctx!.drawImage(texture,(p.x+wrap)*width-size/2,p.y*height-size*.1,size,size*.5)
   }
   if(motion.matches){cancelAnimationFrame(id);id=0}
  }
  const restart=()=>{last=0;if(!id)id=requestAnimationFrame(draw)}
  motion.addEventListener('change',restart);cancelAnimationFrame(id);id=requestAnimationFrame(draw)
  return ()=>{cancelAnimationFrame(id);observer.disconnect();motion.removeEventListener('change',restart)}
 },[])
 return <canvas ref={canvas} className="cloud-flow" aria-hidden="true"/>
}
