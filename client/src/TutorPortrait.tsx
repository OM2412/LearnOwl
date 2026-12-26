import './tutor-portrait.css'
import portrait from './om-cosmic.webp'

export default function TutorPortrait({speaking,listening,level,meter=false}:{speaking:boolean;listening:boolean;level:number;meter?:boolean}){
 const state=listening?'Listening':speaking?'Speaking':'Ready'
 const open=Math.max(0,Math.min(1,level))
 return <div className="om-orbit" data-state={state}>
  <div className="om-sky" aria-hidden="true">
   <div className="om-stars"/>
   <div className="om-rim"/>
   {speaking&&open>0&&<div className="om-energy" style={{opacity:.48+.52*open}}>
    <i/><i/><i/>
    <svg viewBox="-100 -100 200 200" className="om-spectrum">
     {Array.from({length:96},(_,i)=>{
      const h=2+(4+open*13)*(.5+.5*Math.sin(i*.97)*Math.sin(i*.19))
      return <path key={i} transform={'rotate('+i*3.75+')'} d={'M0 -74v-'+h} stroke={i%4===0?'#fbecff':i%3?'#79f6ff':'#bd9aff'} strokeWidth="1.35" strokeLinecap="round" style={{animationDelay:-(i%13)*.077+'s'}}/>
     })}
    </svg>
   </div>}
  </div>
  <div className="om-face" data-state={state} role="img" aria-label={'AI tutor Om · '+state}>
  <svg viewBox="292 -18 720 720" aria-hidden="true">
   <image href={portrait} width="1312" height="1199"/>
   <g className="om-blink">
    <path fill="#db986e" d="M539 370Q575 329 619 370Q580 395 539 370M696 377Q740 342 780 381Q737 406 696 377"/>
    <path stroke="#40261f" fill="none" strokeWidth="5" d="M539 370Q579 388 619 370M696 377Q738 397 780 381"/>
   </g>
   {speaking&&open>0&&<g className={meter?'om-meter':'om-syllable'} style={{animationDuration:meter?undefined:(.68-open*.33)+'s',transformOrigin:'656px 530px',transform:'scaleY('+open+')'}}>
    <path fill="#54202a" d="M590 526Q652 541 721 526Q662 594 590 526"/>
    <path fill="#ffe3d1" d="M604 530Q655 541 708 530Q662 555 604 530"/>
    <path fill="#c15d68" d="M625 551Q653 539 689 550Q656 564 625 551"/>
   </g>}
  </svg>
  </div>
  <div className="om-presence"><strong>Om</strong><span>{state}</span></div>
 </div>
}
