export default function GuideVisual({step,en}:{step:number;en:boolean}){
 const t=(a:string,b:string)=>en?a:b
 const labels=[t('Type your doubt here','Yahan doubt likho'),t('Upload or type your steps','Photo ya steps yahan daalo'),t('Play, pause and ask','Suno, roko aur poochho'),t('Try a fresh question','Naya sawaal try karo')]
 const tab=step===1?1:step===3?2:0
 return <figure className="guide-visual">
 <svg viewBox="0 0 600 326" role="img" aria-labelledby={'gv-title-'+step+'-'+en}>
 <title id={'gv-title-'+step+'-'+en}>{labels[step]}</title>
 <rect x="1" y="1" width="598" height="324" rx="18" fill="#080f24" stroke="#505986"/>
 <text x="22" y="31" fill="#e6e7ff" fontSize="14" fontWeight="700">LearnOwl</text>
 <text x="578" y="31" textAnchor="end" fill="#b7bedb" fontSize="12">{t('Interface preview','Interface ka preview')}</text>
 {[t('Learn','Samjho'),'Notebook','Practice'].map((v,i)=><g key={v}>
 <rect x={20+i*126} y="46" width="116" height="32" rx="8" fill={i===tab?'#78e9fb':'#1b2544'}/>
 <text x={78+i*126} y="67" textAnchor="middle" fill={i===tab?'#081c33':'#d1dcf4'} fontSize="13">{v}</text></g>)}
 {step===0||step===2?<g>
 <rect x="20" y="96" width="112" height="172" rx="12" fill="#202447"/>
 <circle cx="76" cy="148" r="32" fill="#413575" stroke="#8befff" strokeWidth="3"/>
 <text x="76" y="153" textAnchor="middle" fill="white" fontSize="16">Om</text>
 <rect x="31" y="201" width="90" height="32" rx="8" fill="#283861"/>
 <text x="76" y="221" textAnchor="middle" fill="#effbff" fontSize="12">{t('Use mic','Mic')}</text>
 <rect x="144" y="96" width="250" height="172" rx="12" fill="#151d38"/>
 <rect x="157" y="110" width="128" height="32" rx="8" fill="#283861"/>
 <text x="221" y="131" textAnchor="middle" fill="white" fontSize="12">{t('Play lesson','Lesson suno')}</text>
 <text x="269" y="186" textAnchor="middle" fill="#eff5ff" fontSize="25">2x + 3 = 11</text>
 <text x="269" y="219" textAnchor="middle" fill="#acbadb" fontSize="12">{t('Explore one step at a time','Ek step samjho')}</text>
 <rect x="406" y="96" width="174" height="172" rx="12" fill="#1c2542"/>
 <text x="420" y="119" fill="#e0eaff" fontSize="14">{t('Ask Om','Om se poochho')}</text>
 <rect x="419" y="136" width="148" height="70" rx="8" fill="#101a32" stroke="#66779b"/>
 <text x="430" y="159" fill="#c2cce4" fontSize="12">{t('Ask your doubt…','Apna doubt likho…')}</text>
 <rect x="419" y="218" width="106" height="30" rx="8" fill="#78e9fb"/>
 <text x="472" y="238" textAnchor="middle" fill="#081c33" fontSize="12">{t('Ask LearnOwl','Poochho')}</text>
 {step===0?<rect className="gv-target" x="413" y="130" width="160" height="123" rx="10"/>:<>
 <rect className="gv-target" x="152" y="105" width="138" height="42" rx="10"/>
 <rect className="gv-target" x="26" y="196" width="100" height="42" rx="10"/></>}
 </g>:step===1?<g>
 <rect x="20" y="96" width="560" height="172" rx="12" fill="#151d38"/>
 <rect x="38" y="112" width="194" height="36" rx="8" fill="#283861"/>
 <text x="135" y="135" textAnchor="middle" fill="#e0f6ff" fontSize="13">{t('Notebook image','Notebook image')}</text>
 <rect x="38" y="165" width="312" height="72" rx="8" fill="#0a142b" stroke="#66779b"/>
 <text x="52" y="190" fill="#e4eaff" fontSize="17">3(x + 2) = 18</text>
 <text x="52" y="218" fill="#a7d9e8" fontSize="17">3x + 2 = 18</text>
 <text x="370" y="185" fill="#d3d9ee" fontSize="12">{t('Check signs first','Pehle signs check karo')}</text>
 <rect className="gv-target" x="32" y="106" width="324" height="137" rx="10"/>
 </g>:<g>
 <rect x="20" y="96" width="560" height="172" rx="12" fill="#151d38"/>
 <text x="40" y="127" fill="#b2bedc" fontSize="13">{t('Quick check','Ab tum batao')}</text>
 <text x="40" y="164" fill="#eff5ff" fontSize="23">2x + 3 = 11 → 2x = ?</text>
 <rect x="40" y="188" width="230" height="44" rx="9" fill="#0a142b" stroke="#66779b"/>
 <text x="55" y="215" fill="#b8c4df" fontSize="13">{t('Your answer','Tumhara jawab')}</text>
 <rect x="285" y="188" width="110" height="44" rx="9" fill="#78e9fb"/>
 <text x="340" y="215" textAnchor="middle" fill="#081c33" fontSize="14">{t('Check','Check karo')}</text>
 <rect className="gv-target" x="34" y="182" width="367" height="56" rx="12"/>
 </g>}
 <path d="M300 281v-10" stroke="#ffce88" strokeWidth="2"/>
 <rect x="95" y="282" width="410" height="30" rx="15" fill="#ffc979"/>
 <text x="300" y="302" textAnchor="middle" fontSize="14" fill="#251600" fontWeight="600">{labels[step]}</text>
 </svg>
 <figcaption>{t('Highlighted areas show the controls for this step.','Highlighted jagah par is step ke controls hain.')}</figcaption>
 </figure>
}
