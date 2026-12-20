import GuideVisual from './GuideVisual'
import './guide-visual.css'
import {useEffect,useRef,useState} from 'react'
import {candidates,setting} from './india'
export default function Guide({en,onTry}:{en:boolean;onTry:(step:number)=>void}){
 const t=(a:string,b:string)=>en?a:b
 const lang=en?'en-IN':'hi-IN'
 const [voices,refresh]=useState(()=>candidates(en))
 const [choice,choose]=useState(()=>setting(lang))
 const [pace,speed]=useState(()=>setting('pace')||'0.95')
 const [badge,pick]=useState(()=>setting('badge')||'🌙')
 const [step,go]=useState(()=>setting('tour')?-1:0)
 const dialog=useRef<HTMLDialogElement>(null)
 useEffect(()=>{
  const update=()=>refresh(candidates(en))
  window.speechSynthesis?.addEventListener?.('voiceschanged',update)
  return ()=>window.speechSynthesis?.removeEventListener?.('voiceschanged',update)
 },[en])
 useEffect(()=>{if(step>=0){dialog.current?.showModal();dialog.current?.querySelector<HTMLElement>('#om-title')?.focus()}else dialog.current?.close()},[step])
 const steps=[
 [t('Start with a question','Sawaal se shuru karo'),t('Try the example on the board, type a doubt, or choose My equation to start your own.','Board ka example dekho, doubt likho ya My equation mein apna sawaal daalo.')],
 [t('Check your notebook','Notebook check karo'),t('Open Notebook, add your photo or type the steps. Check each sign before confirming.','Notebook kholo, photo lagao ya steps likho. Confirm karne se pehle har sign check karo.')],
 [t('Listen and ask','Suno aur poochho'),t('Play the board step by step. Stop to ask by mic. Check the transcript before sending.','Lesson suno. Beech mein rok kar mic se sawaal poochho. Bhejne se pehle text check karo.')],
 [t('Try a step','Ek step try karo'),t('Tell me the operation and the new equation. Use Practice for a fresh question.','Operation aur nayi equation saath likho. Practice mein naya sawaal milega.')]]
 function done(){setting('tour','done');go(-1)}
 return <div className="om-tools">
 <button type="button" onClick={()=>go(0)}>{t('How to use','Kaise use karein')}</button>
 <details><summary>{badge} {t('Voice & profile','Awaaz aur profile')}</summary>
 <label>{t('Tutor voice','Tutor ki awaaz')} · {lang}
 <select value={voices.some(v=>v.voiceURI===choice)?choice:''} onChange={e=>choose(setting(lang,e.target.value))}>
 <option value="">{voices[0]?.name??t('Device default','Device ki awaaz')}</option>
 {voices.map(v=><option key={v.voiceURI} value={v.voiceURI}>{v.name}</option>)}</select></label>
 {!voices.length&&<small>{t('No matching Indian voice detected yet. Device accent may vary.','Indian voice abhi nahi mili. Device ka accent alag ho sakta hai.')}</small>}
 <label>{t('Speed','Gati')} <select value={pace} onChange={e=>speed(setting('pace',e.target.value))}>{[.8,.95,1,1.1].map(n=><option key={n} value={n}>{n}×</option>)}</select></label>
 <small>{t('Use Read aloud to hear the current step.','Sunao se awaaz check karo.')}</small>
 <div>{t('My icon','Mera icon')} {['🌙','🚀','🦉','🪐'].map(b=><button type="button" key={b} aria-pressed={b===badge} onClick={()=>pick(setting('badge',b))}>{b}</button>)}</div>
 </details>
 <dialog ref={dialog} aria-labelledby="om-title" onCancel={done}>
 {step>=0&&<><small>LEARNOWL · {step+1} / 4</small><h2 id="om-title" tabIndex={-1}>{steps[step][0]}</h2><GuideVisual step={step} en={en}/><p>{steps[step][1]}</p><button type="button" className="gv-try" onClick={()=>{onTry(step);go(-1)}}>{t("Show me in the classroom","Classroom mein dikhao")}</button>
 <div className="ot-line"><button onClick={done}>{t('Skip','Chhodo')}</button>{step>0&&<button onClick={()=>go(step-1)}>{t('Back','Peechhe')}</button>}
 <button className="ot-send" onClick={()=>step===3?done():go(step+1)}>{step===3?t('Start learning','Shuru karo'):t('Next','Aage')}</button></div></>}
 </dialog></div>
}
