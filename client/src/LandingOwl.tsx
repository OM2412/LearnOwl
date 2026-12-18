import {useId,useState} from 'react'
import artwork from './landing-owl.webp'
import './landing-owl.css'
export default function LandingOwl(){
 const id=useId().replace(/:/g,'')
 const [paused,pause]=useState(false)
 return <figure className="hero-art lunar-art" data-paused={paused}>
  <div className="lunar-stage">
   <svg viewBox="0 0 2048 2048" role="img" aria-labelledby={id+'title'}>
    <title id={id+'title'}>LearnOwl holding a book on a crescent moon with a cosmic aura</title>
    <defs>
     <linearGradient id={id+'aura'}><stop stopColor="#80f6ff"/><stop offset=".5" stopColor="#c1a0ff"/><stop offset="1" stopColor="#edddff"/></linearGradient>
     <linearGradient id={id+'lid'} x2="0" y2="1"><stop stopColor="#e6dbef"/><stop offset="1" stopColor="#c5b5d2"/></linearGradient>
    </defs>
    <g className="lunar-waves" aria-hidden="true" fill="none" stroke={'url(#'+id+'aura)'}>
     {[0,1,2].map(n=><path key={n} className="lunar-wave" style={{animationDelay:-n*1.6+'s'}} d="M1115 212 C1710 225 2030 1110 1672 1595 C1260 2134 356 1803 230 1260"/>)}
    </g>
    <image href={artwork} width="2048" height="2048"/>
    <g className="lunar-eyelids" aria-hidden="true">
     <ellipse cx="775" cy="690" rx="76" ry="66" transform="rotate(-16 775 690)" fill={'url(#'+id+'lid)'}/>
     <ellipse cx="1059" cy="747" rx="77" ry="65" transform="rotate(16 1059 747)" fill={'url(#'+id+'lid)'}/>
     <path d="M704 682 Q770 745 844 704 M989 747 Q1056 804 1124 754" fill="none" stroke="#352941" strokeWidth="15" strokeLinecap="round"/>
    </g>
    <g className="lunar-sparks" aria-hidden="true" fill="#d2fcff"><circle cx="1765" cy="590" r="6"/><circle cx="1570" cy="1560" r="5"/><circle cx="415" cy="1650" r="5"/><circle cx="1260" cy="280" r="6"/></g>
   </svg>
  </div>
  <button className="lunar-pause" type="button" aria-pressed={paused} onClick={()=>pause(!paused)}>{paused?'Resume animation':'Pause animation'}</button>
 </figure>
}
