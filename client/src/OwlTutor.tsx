import Guide from './Guide'
import './classroom.css'
import {notebookFeedback} from './notebook-feedback'
import Notebook from './Notebook'
import {review,coach} from './owl-core'
import {transfer} from './owl-transfer'
import {clearCounts,count,getCounts} from './owl-progress'
import {useState,useEffect,useRef} from 'react'
import {topics, topicName, type Reply} from './owl-dialogue'
import {challenge,correct} from './owl-quiz'
import type {Topic} from './owl-intents'
import VisualBoard from './VisualBoard'
import './owl-tutor.css'

function Quiz({topic,en,seed,ai}:{topic:Topic;en:boolean;seed:number;ai:boolean}){
  const [counts,setCounts]=useState(()=>getCounts(topic))
  const [round,setRound]=useState(seed)
  const [answer,setAnswer]=useState('')
  const [tries,setTries]=useState(0)
  const [passed,setPassed]=useState(false)
  const [aiTask,setAiTask]=useState<ReturnType<typeof challenge>|null>(null)
  const [loading,setLoading]=useState(false)
  const [failed,setFailed]=useState(false)
  const currentRequest=useRef<AbortController|null>(null)
  useEffect(()=>()=>currentRequest.current?.abort(),[])
  const q=aiTask??challenge(topic,round,en)
  async function generate(){
    const c=new AbortController()
    currentRequest.current=c
    setLoading(true);setFailed(false)
    try{
      const res=await fetch('http://127.0.0.1:4317/exercise',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:topic,level:counts.reveal>counts.first?'support':'challenge'}),signal:AbortSignal.any([c.signal,AbortSignal.timeout(14000)])})
      if(!res.ok)throw Error()
      const task=transfer(topic,(await res.json()).params,en)
      if(task.task===q.task)throw Error()
      if(!c.signal.aborted){setAiTask(task);setPassed(false);setTries(0);setAnswer('')}
    }catch{if(!c.signal.aborted)setFailed(true)}
    finally{if(!c.signal.aborted)setLoading(false)}
  }
  const say=(a:string,b:string)=>en?a:b
  function submit(value:string){
    if(!value.trim()||passed)return
    const right=correct(q,value)
    if(tries<2){
      const next=count(topic,right?(tries?'retry':'first'):tries?'reveal':'missed')
      if(next)setCounts(next)
    }
    setPassed(right)
    setTries(tries+1)
    setAnswer('')
  }
  return <div className="ot-quiz">
    <small>{aiTask?'Qwen · '+say('Verified exercise','Verified sawaal'):say('Quick check','Ab tum batao')}</small><strong>{q.task}</strong>
    <small className="ot-record">{say('This topic · first try','Is topic mein · pehli koshish')} {counts.first} · {say('after hint','hint ke baad')} {counts.retry} · {say('revealed','jawab dekha')} {counts.reveal}</small>
    {!passed && (q.choices.length?<div className="ot-line">{q.choices.map(choice=><button type="button" key={choice} onClick={()=>submit(choice)}>{choice}</button>)}</div>:
      <form onSubmit={e=>{e.preventDefault();submit(answer)}}>
        <input aria-label="Quiz answer" placeholder={say('Number only','Sirf number')} value={answer} maxLength={50} onChange={e=>setAnswer(e.target.value)}/>
        <button type="submit">{say('Check','Check karo')}</button>
      </form>)}
    <div role="status">{passed?(tries>2?say('Reviewed · ','Revision · '):say('Correct! ','Sahi! '))+q.answer:tries>1?say('Answer: ','Jawab: ')+q.answer+' · '+q.clue:tries?q.clue:''}</div>
    {(passed||tries>1)&&<button type="button" disabled={loading} onClick={()=>{setAiTask(null);setFailed(false);setRound(round+1);setTries(0);setPassed(false);setAnswer('')}}>{say('New check','Agla sawaal')}</button>}
    {ai&&topic!=='cancel'&&topic!=='zero'&&<button type="button" disabled={loading} onClick={()=>void generate()}>{loading?'…':say('Generate with Qwen','Qwen se sawaal banao')}</button>}
    {failed&&<small role="status">{say('No new verified question. Keep this one or try again.','Naya verified sawaal nahi mila. Phir try karo.')}</small>}
  </div>
}
type Props={equation:string;english:boolean;feedback?:string}
type Turn={q:string;r:Reply;cloud:boolean;previous?:Topic}
export default function OwlTutor(props:Props){
  const {english:en}=props
  const [equation,setEquation]=useState(props.equation)
  const [notice,setNotice]=useState('')
  const [extra,setExtra]=useState<Reply|null>(null)
  const [advice,setAdvice]=useState<Topic|null>(null)
  const [waiting,setWaiting]=useState(false)
  const [service,setService]=useState({model:false,voice:false})
  const request=useRef<AbortController|null>(null)
  useEffect(()=>{
    const c=new AbortController()
    if(['localhost','127.0.0.1'].includes(location.hostname)){
      fetch('http://127.0.0.1:4317/ready',{signal:AbortSignal.any([c.signal,AbortSignal.timeout(2500)])})
        .then(r=>r.json()).then(v=>{if(!c.signal.aborted)setService({model:v.model===true,voice:v.voice===true})}).catch(()=>{})
    }
    return ()=>{c.abort();request.current?.abort()}
  },[])
  useEffect(()=>()=>{request.current?.abort()},[en])
  function cancelPlan(){
    request.current?.abort()
    request.current=null
    setAdvice(null)
    setExtra(null)
    setNotice('')
    setWaiting(false)
  }
  async function suggest(q:string){
    const c=new AbortController()
    request.current=c
    setWaiting(true)
    try{
      const res=await fetch('http://127.0.0.1:4317/plan',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:q}),signal:AbortSignal.any([c.signal,AbortSignal.timeout(14000)])})
      if(!res.ok)return
      const value=await res.json()
      if(request.current===c&&topics.includes(value.topic))setAdvice(value.topic)
    }catch{ /* Direct topic controls stay usable. */ }
    finally{if(request.current===c)setWaiting(false)}
  }
  const [log,setLog]=useState<Turn[]>([])
  const [draft,setDraft]=useState('')
  const [serial,setSerial]=useState(0)
  const [expanded,setExpanded]=useState(false)
  const last=log.at(-1)
  const say=(a:string,b:string)=>en?a:b
  async function requestCoach(turn:Turn){
    cancelPlan()
    const c=new AbortController()
    request.current=c
    setWaiting(true)
    try{
      const response=await fetch('http://127.0.0.1:4318/coach',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:turn.q.trim(),previous:turn.previous}),signal:AbortSignal.any([c.signal,AbortSignal.timeout(9500)])})
      if(!response.ok)throw Error()
      const note=coach(await response.json(),{english:en,equation})
      if(c.signal.aborted)return
      if(note)setExtra(note)
      else setNotice(say('Which part do you mean? Pick a topic above.','Upar se apna topic chuno.'))
    }catch{
      if(!c.signal.aborted)setNotice(say('Cloud unavailable. Local tutor is ready.','Cloud abhi available nahi hai. Local tutor use karo.'))
    }finally{if(request.current===c)setWaiting(false)}
  }
  function ask(q:string,topic?:Topic) {
    if(!q.trim())return
    const prev=log.slice().reverse().find(t=>t.r.topic!=='clarify')?.r.topic
    const previous=prev==='clarify'?undefined:prev
    const {reply:r,advance,cloud}=review(q,{english:en,equation,previous,feedback:equation===props.equation?props.feedback:undefined},topic)
    cancelPlan()
    if(advance)setEquation(advance)
    if(service.model&&cloud&&r.topic==='clarify')void suggest(q)
    setLog([...log.slice(-5),{q,r,cloud,previous}])
    setSerial(serial+1)
    setDraft('')
    setExpanded(false)
  }
  const spoken=extra??last?.r
  const audio=spoken?[spoken.text,...spoken.rows.map(row=>row.label+' '+row.math)].join('. '):''
  const [view,change]=useState('learn')
  const room=useRef<HTMLElement|null>(null)
  const [tourVisit,setTourVisit]=useState(0)
  const [spot,setSpot]=useState<number|null>(null)
  useEffect(()=>{
    if(spot===null)return
    const selector=['.om-chat textarea','.nb input[type=file]','.vb button','.ot-quiz input,.ot-quiz button'][spot]
    const target=room.current?.querySelector<HTMLElement>(selector)
    target?.scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})
    target?.focus({preventScroll:true})
    const timer=setTimeout(()=>setSpot(null),10000)
    return ()=>clearTimeout(timer)
  },[spot,view,tourVisit])
  const quizTopic=last&&last.r.topic!=='clarify'?last.r.topic:'balance'
  return <section ref={room} data-tour-focus={spot??undefined} className="ot-box om-room" aria-label="LearnOwl tutor">
   <header><div><small>CLASS 8 · AI TUTOR OM</small><code>{equation}</code></div>
   <Guide key={String(en)} en={en} onTry={step=>{change(step===1?'notes':step===3?'practice':'learn');setSpot(step);setTourVisit(n=>n+1)}}/></header>
   <nav aria-label="Classroom">{[['learn',say('Learn','Samjho')],['notes','Notebook'],['practice',say('Practice','Practice')],['sheet',say('Worksheet','Worksheet')]].map(([key,label])=><button type="button" key={key} aria-pressed={view===key} onClick={()=>{setSpot(null);change(key)}}>{label}</button>)}</nav>
   {view==='sheet'&&<p className="om-sheet">{say('Separate worksheet for the starting problem','Shuru ke sawaal ki alag worksheet')} · {props.equation}</p>}
   {view==='learn'&&<div className="om-jump"><button onClick={()=>document.querySelector<HTMLTextAreaElement>('.om-chat textarea')?.focus()}>{say('Ask a doubt','Doubt poochho')}</button><button onClick={()=>document.querySelector('.om-stage')?.scrollIntoView()}>{say('Show board','Board dekho')}</button></div>}
   <div hidden={view!=='notes'}>
    <Notebook en={en} onUse={(base,question,claim,submitted,operation,amount)=>{
      change('learn')
      cancelPlan()
      const result=review(claim,{equation:base,english:en})
      setEquation(base)
      setLog([{q:claim,r:notebookFeedback(base,submitted,operation,amount,en)??result.reply,cloud:false}])
      setDraft(question)
      setSerial(n=>n+1)
    }}/>
   </div>
   <div hidden={view!=='practice'}>
    <Quiz key={serial+quizTopic} ai={service.model} topic={quizTopic} en={en} seed={serial}/>
   </div>
   {view==='learn'&&<div className="om-grid">
    <div className="om-stage">
    <VisualBoard key={serial+'-'+equation+'-'+String(!!extra)+'-'+String(en)} en={en} equation={equation} audio={audio} cloud={service.voice} transcribe={setDraft}
      hintOnly={spoken?.topic==='next'||/hint|संकेत|answer mat|jawab mat|don't reveal|no answer/i.test(last?.q??'')}/>
    </div>
    <div className="om-chat">
    <h2>{say('Ask Om','Om se poochho')}</h2>
    {!last && <small>{equation==='2x + 3 = 11'
      ? say('Try “I subtracted 3 from both sides, 2x = 8”.','Try karo “Dono taraf se 3 ghataya, 2x = 8”.')
      : say('To check a step, type your operation on both sides, a comma and your new equation.','Operation likho, phir comma ke baad apni nayi equation likho.')}</small>}
    {last && <article key={serial}>
      <div className="ot-question">{last.q}</div>
      <div role="status"><p>{last.r.text}</p>
        {last.r.rows.map((r,i)=><div key={i} className="ot-row"><small>{r.label}</small><code>{r.math}</code></div>)}
      </div>
      {last.cloud&&<div className="ot-line"><button type="button" disabled={waiting} onClick={()=>void requestCoach(last)}>{say('Ask Flash-Lite','Flash-Lite se poochho')}</button><small>{say('Sends this question and prior topic to Google. Omit personal details.','Ye sawaal aur pichhla topic Google ko jayega. Personal details mat likho.')}</small></div>}
      {notice&&<small role="status">{notice}</small>}
      {extra&&<div role="status"><small>Flash-Lite · {say('Suggested lesson','Suggested lesson')}</small><p>{extra.text}</p>
        {extra.rows.map((row,i)=><div key={i} className="ot-row"><small>{row.label}</small><code>{row.math}</code></div>)}
        </div>}
      {waiting && <small role="status">{say('Looking for a related topic…','Topic dhoondh raha hoon…')}</small>}
      {advice && <div className="ot-advice">{say('Did you mean this?','Kya tum ye pooch rahe the?')} <button type="button" onClick={()=>ask(topicName(advice,en),advice)}>{topicName(advice,en)}</button></div>}

      <details><summary>{say("More options","Aur options")}</summary><div className="ot-line">
        {last.r.topic!=='clarify'&&<button type="button" onClick={()=>ask(say('Another example','Dobara'))}>{say('Explain again','Dobara samjhao')}</button>}
        <button type="button" onClick={()=>ask(topicName('next',en),'next')}>{topicName('next',en)}</button>
        <button type="button" onClick={()=>{cancelPlan();setEquation(props.equation);setLog([]);setSerial(serial+1);setDraft('')}}>{say('Clear chat','Chat hatao')}</button>
        <button type="button" onClick={()=>{clearCounts(topics);setSerial(serial+1)}}>{say('Reset practice counts','Practice count reset karo')}</button>
      </div>
      {log.length>1 && <details><summary>{say('Earlier questions','Pichhle sawaal')} · {log.length-1}</summary>{log.slice(0,-1).map((t,i)=><div key={i}><strong>{t.q}</strong><p>{t.r.text}</p>{t.r.rows.map((r,j)=><div key={j}>{r.label} · {r.math}</div>)}</div>)}</details>}
      </details></article>}
    <form onSubmit={e=>{e.preventDefault();ask(draft)}}>
      <textarea rows={2} onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();ask(draft)}}} aria-label="Ask LearnOwl"  maxLength={400} placeholder={say('Ask a question or check a step like 2x = 8','Apna doubt ya equation likho…')} value={draft} onChange={e=>setDraft(e.target.value)}/>
      <button className="ot-send" disabled={!draft.trim()}>{say('Ask LearnOwl','Poochho')}</button>
    </form>
    <small>{say('Use Shift + Enter between steps.','Steps alag likhne ke liye Shift + Enter dabao.')}{service.model?' · Qwen 1.5B':''}</small>
    <details><summary>{say('Suggested questions','Sawaal chuno')}</summary>
    <div className="ot-line">
      {topics.slice(0,expanded?topics.length:3).map(topic=><button type="button" key={topic} onClick={()=>ask(topicName(topic,en),topic)}>{topicName(topic,en)}</button>)}
      <button type="button" aria-expanded={expanded} onClick={()=>setExpanded(!expanded)}>{expanded?say('Fewer topics','Kam topics'):say('More topics','Aur topics')}</button>
    </div>
    </details></div></div>}
  </section>
}
