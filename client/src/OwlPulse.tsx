export default function OwlPulse({speaking,level}:{speaking:boolean;level:number}){
 return <svg width="58" height="58" viewBox="0 0 80 80" aria-hidden="true" className={speaking?'op-live':'op-wait'}>
  <circle cx="40" cy="40" r="37" fill="#181739" stroke="#8580d9" strokeWidth="2"/>
  <path d="M10 14 Q20 19 27 18 Q40 12 53 18 L70 14 L66 33 Q78 68 40 71 Q2 68 14 33 Z" fill="#8475d3"/>
  {[26,54].map(x=><g key={x}>
    <circle cx={x} cy="38" r="14" fill="#f5eeff" stroke="#6ef2ff" strokeWidth="2"/>
    <g className="op-eye"><circle cx={x} cy="38" r="9" fill="#15132c"/><circle cx={x-3} cy="34" r="3" fill="#fff"/></g>
  </g>)}
  <path d={'M32 50 Q40 45 48 50 L40 '+(56+9*level)+'Z'} fill="#331627"/>
  <path d={'M33 51 L40 '+(57+9*level)+' L47 51 L40 '+(54+9*level)+'Z'} fill="#ffab42"/>
  <path d="M32 50 Q40 41 48 50 L40 54Z" fill="#ffda72"/>
 </svg>
}
