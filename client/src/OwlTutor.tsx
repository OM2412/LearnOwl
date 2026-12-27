import Guide from './Guide'
import './classroom.css'
import Notebook from './Notebook'
import {DEFAULT_READINESS, getReadiness, requestCoach as fetchCoach, type Readiness} from './api'
import {reviewNotebookDoubt,reviewWithExperience,coach} from './owl-core'
import {
  abandonTransfer,
  buildSessionSummary,
  createTransferChallenge,
  finishTransferIncorrect,
  labelTransferOutcome,
  requestTransferHint,
  revealTransferSolution,
  submitTransferAttempt,
  type TransferChallenge,
  type TransferRecord,
} from './owl-assessment'
import {createExperienceState,type ExperienceState} from './owl-experience'
import {clearCounts,count,getCounts} from './owl-progress'
import {useState,useEffect,useRef} from 'react'
import {topics, topicName, type Reply} from './owl-dialogue'
import {challenge,correct} from './owl-quiz'
import type {Topic} from './owl-intents'
import type {Scene} from './visual-plan'
import VisualBoard from './VisualBoard'
import './owl-tutor.css'

function Quiz({topic,en,seed,ai}:{topic:Topic;en:boolean;seed:number;ai:boolean}){
  const [counts,setCounts]=useState(()=>getCounts(topic))
  const [round,setRound]=useState(seed)
  const [answer,setAnswer]=useState('')
  const [tries,setTries]=useState(0)
  const [passed,setPassed]=useState(false)
  const [unavailable,setUnavailable]=useState(false)
  const q=challenge(topic,round,en)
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
    <small>{say('Quick check','Ab tum batao')}</small><strong>{q.task}</strong>
    <small className="ot-record">{say('This topic · first try','Is topic mein · pehli koshish')} {counts.first} · {say('after hint','hint ke baad')} {counts.retry} · {say('revealed','jawab dekha')} {counts.reveal}</small>
    {!passed && (q.choices.length?<div className="ot-line">{q.choices.map(choice=><button type="button" key={choice} onClick={()=>submit(choice)}>{choice}</button>)}</div>:
      <form onSubmit={e=>{e.preventDefault();submit(answer)}}>
        <input aria-label="Quiz answer" placeholder={say('Number only','Sirf number')} value={answer} maxLength={50} onChange={e=>setAnswer(e.target.value)}/>
        <button type="submit">{say('Check','Check karo')}</button>
      </form>)}
    <div role="status">{passed?(tries>2?say('Reviewed · ','Revision · '):say('Correct! ','Sahi! '))+q.answer:tries>1?say('Answer: ','Jawab: ')+q.answer+' · '+q.clue:tries?q.clue:''}</div>
    {(passed||tries>1)&&<button type="button" onClick={()=>{setUnavailable(false);setRound(round+1);setTries(0);setPassed(false);setAnswer('')}}>{say('New check','Agla sawaal')}</button>}
    {ai&&topic!=='cancel'&&topic!=='zero'&&<button type="button" onClick={()=>setUnavailable(true)}>{say('Remote exercise unavailable','Remote sawaal abhi available nahi')}</button>}
    {unavailable&&<small role="status">{say('Remote exercise generation is not yet available. Use New check for verified local practice.','Remote sawaal abhi available nahi hai. Verified local practice ke liye Agla sawaal dabao.')}</small>}
  </div>
}
type Props={
  equation:string
  english:boolean
  feedback?:string
  experience?:ExperienceState
  onExperienceChange?:(next:ExperienceState)=>void
  transfers?:readonly TransferRecord[]
  onTransfersChange?:(next:readonly TransferRecord[])=>void
}
type Turn={
  q:string
  r:Reply
  cloud:boolean
  previous?:Topic
  rationale?:string|null
  canReveal?:boolean
  revealed?:boolean
  hintStage?:0|1|2
  visualScenes?:readonly Scene[]|null
}
let nextSubmissionId = 0

export default function OwlTutor(props:Props){
  const {english:en}=props
  const [equationOverride,setEquationOverride]=useState<{base:string;value:string}|null>(null)
  const equation=equationOverride&&equationOverride.base===props.equation?equationOverride.value:props.equation
  const [localExperience,setLocalExperience]=useState<ExperienceState>(createExperienceState)
  const experience=props.experience??localExperience
  const setExperience=props.onExperienceChange??setLocalExperience
  const experienceRef=useRef<ExperienceState>(experience)
  const [localTransfers,setLocalTransfers]=useState<readonly TransferRecord[]>([])
  const transfers=props.transfers??localTransfers
  const setTransfers=props.onTransfersChange??setLocalTransfers
  const transfersRef=useRef<readonly TransferRecord[]>(transfers)
  const [transferChallenge,setTransferChallenge]=useState<TransferChallenge|null>(null)
  const [transferInput,setTransferInput]=useState('')
  const [transferError,setTransferError]=useState('')
  const [transferSeed,setTransferSeed]=useState(0)
  const [notice,setNotice]=useState('')
  const [extra,setExtra]=useState<Reply|null>(null)
  const [waiting,setWaiting]=useState(false)
  const [service,setService]=useState<Readiness>(()=>({...DEFAULT_READINESS}))
  const request=useRef<AbortController|null>(null)
  useEffect(()=>{
    experienceRef.current=experience
  },[experience])
  useEffect(()=>{
    transfersRef.current=transfers
  },[transfers])
  useEffect(()=>{
    const c=new AbortController()
    void getReadiness({signal:c.signal}).then(next=>{
      if(!c.signal.aborted)setService(next)
    })
    return ()=>{c.abort();request.current?.abort()}
  },[])
  useEffect(()=>()=>{request.current?.abort()},[en])
  function cancelPlan(){
    request.current?.abort()
    request.current=null
    setExtra(null)
    setNotice('')
    setWaiting(false)
  }
  const [log,setLog]=useState<Turn[]>([])
  const [draft,setDraft]=useState('')
  const [serial,setSerial]=useState(0)
  const [expanded,setExpanded]=useState(false)
  const last=log.at(-1)
  const say=(a:string,b:string)=>en?a:b
  async function requestCoach(turn:Turn){
    if(!service.coach)return
    cancelPlan()
    const c=new AbortController()
    request.current=c
    setWaiting(true)
    try{
      const suggestion=await fetchCoach(
        {text:turn.q.trim(),previous:turn.previous},
        {signal:c.signal},
      )
      const note=coach(suggestion,{english:en,equation})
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
    const attemptId=`sub-${++nextSubmissionId}`
    const res=reviewWithExperience(
      q,
      {english:en,equation,previous,feedback:equation===props.equation?props.feedback:undefined},
      experienceRef.current,
      topic,
      {attemptId},
    )
    experienceRef.current=res.experience
    setExperience(res.experience)
    cancelPlan()
    if(res.advance)setEquationOverride({base:props.equation,value:res.advance})
    setLog([
      ...log.slice(-5),
      {
        q,
        r:res.reply,
        cloud:res.cloud,
        previous,
        rationale:res.rationale,
        canReveal:res.canRevealSolution,
        revealed:res.revealedSolution,
        hintStage:res.hintStage,
        visualScenes:res.visualScenes,
      },
    ])
    setSerial(serial+1)
    setDraft('')
    setExpanded(false)
  }
  function revealSolution(){
    const attemptId=`rev-${++nextSubmissionId}`
    const res=reviewWithExperience(
      topicName('solution',en),
      {english:en,equation},
      experienceRef.current,
      'solution',
      {allowReveal:true,attemptId},
    )
    experienceRef.current=res.experience
    setExperience(res.experience)
    cancelPlan()
    setLog([
      ...log.slice(-5),
      {
        q:say('Reveal full worked steps','Poore steps dikhao'),
        r:res.reply,
        cloud:false,
        rationale:res.rationale,
        canReveal:false,
        revealed:true,
        hintStage:2,
      },
    ])
    setSerial(serial+1)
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
  const summary=buildSessionSummary(experience,transfers,en)
  function startTransferCheck(){
    setTransferError('')
    const exclude=transfersRef.current.map(tr=>tr.canonicalEquation)
    const generated=createTransferChallenge(
      experienceRef.current,
      equation,
      en,
      quizTopic,
      {seed:transferSeed,excludeEquations:exclude},
    )
    setTransferSeed(n=>n+1)
    if(!generated.ok){
      setTransferChallenge(null)
      setTransferError(generated.reason)
      return
    }
    setTransferChallenge(generated.challenge)
    setTransferInput('')
  }
  function handleTransferSubmit(raw:string){
    if(!transferChallenge||transferChallenge.status!=='active')return
    const attemptId=`tr-${++nextSubmissionId}`
    const res=submitTransferAttempt(transferChallenge,experienceRef.current,raw,en,{attemptId})
    experienceRef.current=res.experience
    setExperience(res.experience)
    setTransferChallenge(res.challenge)
    setTransferInput('')
    if(res.record){
      const nextTransfers=[...transfersRef.current,res.record]
      transfersRef.current=nextTransfers
      setTransfers(nextTransfers)
    }
  }
  function handleTransferReveal(){
    if(!transferChallenge||transferChallenge.status!=='active')return
    const attemptId=`tr-rev-${++nextSubmissionId}`
    const res=revealTransferSolution(transferChallenge,experienceRef.current,en,{attemptId})
    experienceRef.current=res.experience
    setExperience(res.experience)
    setTransferChallenge(res.challenge)
    if(res.record){
      const nextTransfers=[...transfersRef.current,res.record]
      transfersRef.current=nextTransfers
      setTransfers(nextTransfers)
    }
  }
  function handleTransferFinishWrong(){
    if(!transferChallenge||transferChallenge.status!=='active')return
    const res=finishTransferIncorrect(transferChallenge,experienceRef.current,en)
    setTransferChallenge(res.challenge)
    if(res.record){
      const nextTransfers=[...transfersRef.current,res.record]
      transfersRef.current=nextTransfers
      setTransfers(nextTransfers)
    }
  }
  function handleTransferAbandon(){
    if(!transferChallenge||transferChallenge.status!=='active')return
    const res=abandonTransfer(transferChallenge,experienceRef.current,en)
    setTransferChallenge(res.challenge)
    if(res.record){
      const nextTransfers=[...transfersRef.current,res.record]
      transfersRef.current=nextTransfers
      setTransfers(nextTransfers)
    }
  }
  return <section ref={room} data-tour-focus={spot??undefined} className="ot-box om-room" aria-label="LearnOwl tutor">
   <header><div><small>CLASS 8 · AI TUTOR OM</small><code>{equation}</code></div>
   <Guide key={String(en)} en={en} onTry={step=>{change(step===1?'notes':step===3?'practice':'learn');setSpot(step);setTourVisit(n=>n+1)}}/></header>
   <nav aria-label="Classroom">{[['learn',say('Learn','Samjho')],['notes','Notebook'],['practice',say('Practice','Practice')],['summary',say('Summary','Summary')],['sheet',say('Worksheet','Worksheet')]].map(([key,label])=><button type="button" key={key} aria-pressed={view===key} onClick={()=>{setSpot(null);change(key)}}>{label}</button>)}</nav>
   {view==='sheet'&&<p className="om-sheet">{say('Practice cards for this equation are shown below','Is equation ke practice cards neeche diye gaye hain')} · {props.equation}</p>}
   {view==='learn'&&<div className="om-jump"><button onClick={()=>document.querySelector<HTMLTextAreaElement>('.om-chat textarea')?.focus()}>{say('Ask a doubt','Doubt poochho')}</button><button onClick={()=>document.querySelector('.om-stage')?.scrollIntoView()}>{say('Show board','Board dekho')}</button></div>}
   <div hidden={view!=='notes'}>
    <Notebook en={en} vision={service.vision} onUse={(base,question,claim,submitted,operation,amount)=>{
      change('learn')
      cancelPlan()
      const attemptId=`nb-${++nextSubmissionId}`
      const result=reviewNotebookDoubt(
        {base,claim,submitted,operation,amount,english:en},
        experienceRef.current,
        {attemptId},
      )
      experienceRef.current=result.experience
      setExperience(result.experience)
      setEquationOverride({base:props.equation,value:base})
      setLog([
        ...log.slice(-5),
        {
          q:result.attemptInput,
          r:result.reply,
          cloud:false,
          rationale:result.rationale,
          canReveal:result.canRevealSolution,
          revealed:result.revealedSolution,
          hintStage:result.hintStage,
          visualScenes:result.visualScenes,
        },
      ])
      setDraft(question)
      setSerial(n=>n+1)
    }}/>
   </div>
   <div hidden={view!=='practice'}>
    <div className="ot-transfer">
      <small>{say('Independent Transfer Check','Bina madad naya sawaal')}</small>
      <h2>{say('Try an unseen equation without hints','Bina hint ke ek naya sawaal solve karo')}</h2>
      <p>{say('Solve a genuinely new equation testing the same skill. Hints stay locked until your first attempt.','Ek naya sawaal solve karo jo wahi skill check kare. Pehli koshish tak hints locked rahenge.')}</p>
      {!transferChallenge&&<button type="button" className="ot-send" onClick={startTransferCheck}>{say('Start unseen transfer check','Naya transfer check shuru karo')}</button>}
      {transferError&&<small role="status">{transferError}</small>}
      {transferChallenge&&<div className="ot-transfer-card">
        <div className="ot-line">
          <small>{say('Unseen problem','Naya sawaal')}</small>
          <code>{transferChallenge.currentEquation}</code>
        </div>
        {transferChallenge.status==='active'&&<>
          <form onSubmit={e=>{e.preventDefault();handleTransferSubmit(transferInput)}}>
            <input
              aria-label={say('Transfer step or answer','Transfer step ya jawab')}
              value={transferInput}
              maxLength={160}
              placeholder={say('Next step (e.g. 3x = 15) or value of x','Agla step (jaise 3x = 15) ya x ki value')}
              onChange={e=>setTransferInput(e.target.value)}
            />
            <button type="submit" className="ot-send" disabled={!transferInput.trim()}>{say('Check','Check karo')}</button>
          </form>
          <div className="ot-line">
            <button type="button" disabled={transferChallenge.hintsLocked} onClick={()=>setTransferChallenge(requestTransferHint(transferChallenge,en))}>
              {transferChallenge.hintsLocked?say('Hint locked until first try','Pehli koshish tak hint locked'):say('Use hint (marks assisted)','Hint lo (assisted)')}
            </button>
            <button type="button" disabled={transferChallenge.hintsLocked} onClick={handleTransferReveal}>
              {say('Reveal worked steps (assisted)','Poore steps dekho (assisted)')}
            </button>
            {transferChallenge.attempts>0&&<button type="button" onClick={handleTransferFinishWrong}>{say('End check','Check khatam karo')}</button>}
            <button type="button" onClick={handleTransferAbandon}>{say('Leave unfinished','Adhoora chhodo')}</button>
          </div>
        </>}
        {transferChallenge.feedback&&<p role="status">{transferChallenge.feedback}</p>}
        {transferChallenge.outcome&&<small className="ot-badge">{labelTransferOutcome(transferChallenge.outcome,en)}</small>}
        {transferChallenge.revealedRows.length>0&&<div>
          {transferChallenge.revealedRows.map((row,i)=><div key={i} className="ot-row"><small>{row.label}</small><code>{row.math}</code></div>)}
        </div>}
        {transferChallenge.status!=='active'&&<div className="ot-line">
          <button type="button" className="ot-send" onClick={startTransferCheck}>{say('Try another unseen equation','Ek aur naya sawaal')}</button>
          <button type="button" onClick={()=>change('summary')}>{say('View session summary','Session summary dekho')}</button>
        </div>}
      </div>}
    </div>
    <Quiz key={serial+quizTopic} ai={service.exercise} topic={quizTopic} en={en} seed={serial}/>
   </div>
   <div hidden={view!=='summary'}>
    <div className="ot-summary">
      <small>{say('EVIDENCE-BASED SESSION SUMMARY','IS SESSION KI SUMMARY')}</small>
      <h2>{say('What you practised so far','Ab tak tumne kya practice kiya')}</h2>
      <div className="ot-summary-grid">
        <section className="ot-summary-card">
          <h3>{say('Assisted practice','Madad ke saath practice')}</h3>
          <p>{say('Verified steps','Sahi steps')}: <strong>{summary.assistedPractice.verifiedSteps}</strong></p>
          <p>{say('Resolved after guidance','Guidance ke baad sahi')}: <strong>{summary.assistedPractice.resolvedAfterHelp}</strong></p>
          <p>{say('Hints / reveals used','Hints / reveals')}: <strong>{summary.assistedPractice.assistedSteps + summary.assistedPractice.revealsCount}</strong></p>
        </section>
        <section className="ot-summary-card">
          <h3>{say('Independent transfer','Bina madad naye sawaal')}</h3>
          <p>{say('Solved independently (first try)','Pehli koshish mein bina madad')}: <strong>{summary.independentTransfer.independentFirstAttempt}</strong></p>
          <p>{say('Solved independently (after retry)','Dobara koshish mein bina madad')}: <strong>{summary.independentTransfer.independentMultiAttempt}</strong></p>
          <p>{say('Solved with hint','Hint ke saath')}: <strong>{summary.independentTransfer.assistedSuccess}</strong></p>
          <p>{say('Worked steps revealed','Poore steps dekhe')}: <strong>{summary.independentTransfer.revealedSolution}</strong></p>
          <p>{say('Not solved / unfinished','Solve nahi / adhoora')}: <strong>{summary.independentTransfer.incorrectFinal + summary.independentTransfer.incompleteAbandoned}</strong></p>
        </section>
      </div>
      {summary.conceptsPractised.length>0&&<p><strong>{say('Concepts practised','Practice kiye concepts')}:</strong> {summary.conceptsPractised.join(' · ')}</p>}
      {summary.mistakesEncountered.length>0&&<p><strong>{say('Mistakes noticed','Mili galtiyan')}:</strong> {summary.mistakesEncountered.map(m=>`${m.label} (${m.count})`).join(' · ')}</p>}
      {summary.strategiesShown.length>0&&<p><strong>{say('Approaches tried','Try kiye tareeke')}:</strong> {summary.strategiesShown.join(' · ')}</p>}
      {summary.strategiesHelped.length>0&&<p><strong>{say('What helped resolve steps','Jin tareekon se madad mili')}:</strong> {summary.strategiesHelped.join(' · ')}</p>}
      {summary.unresolvedConcepts.length>0&&<p><strong>{say('Still needs practice','In par aur practice chahiye')}:</strong> {summary.unresolvedConcepts.join(' · ')}</p>}
      {summary.independentTransfer.items.length>0&&<div>
        <strong>{say('Transfer check results','Transfer check results')}</strong>
        {summary.independentTransfer.items.map((item,i)=><div key={i} className="ot-row"><small>{item.outcomeLabel} · {item.attempts} {say(item.attempts===1?'try':'tries','koshish')}</small><code>{item.equation}</code></div>)}
      </div>}
      <p className="ot-advice"><strong>{say('Next recommended step','Agla sujhav')}:</strong> {summary.nextRecommendation}</p>
      <small>{summary.sessionNotice}</small>
    </div>
   </div>
   {view==='learn'&&<div className="om-grid">
    <div className="om-stage">
    <VisualBoard key={serial+'-'+equation+'-'+String(!!extra)+'-'+String(en)+'-'+String(Boolean(last?.visualScenes))} en={en} equation={equation} audio={audio} cloud={service.voice} transcribe={setDraft}
      customScenes={last?.visualScenes??null}
      hintOnly={spoken?.topic==='next'||/hint|संकेत|answer mat|jawab mat|don't reveal|no answer/i.test(last?.q??'')||Boolean(last?.canReveal&&!last?.revealed)}/>
    </div>
    <div className="om-chat">
    <h2>{say('Ask Om','Om se poochho')}</h2>
    {!last && <small>{equation==='2x + 3 = 11'
      ? say('Try “I subtracted 3 from both sides, 2x = 8”.','Try karo “Dono taraf se 3 ghataya, 2x = 8”.')
      : say('To check a step, type your operation on both sides, a comma and your new equation.','Operation likho, phir comma ke baad apni nayi equation likho.')}</small>}
    {last && <article key={serial}>
      <div className="ot-question">{last.q}</div>
      {last.rationale&&<small className="ot-rationale">{last.rationale}</small>}
      <div role="status"><p>{last.r.text}</p>
        {last.r.rows.map((r,i)=><div key={i} className="ot-row"><small>{r.label}</small><code>{r.math}</code></div>)}
      </div>
      {last.canReveal&&!last.revealed&&<div className="ot-line">
        {(last.hintStage??0)<2&&<button type="button" onClick={()=>ask(topicName('solution',en),'solution')}>{say('Stronger hint','Thoda aur hint')}</button>}
        <button type="button" onClick={revealSolution}>{say('Reveal full worked steps','Poore steps dikhao')}</button>
      </div>}
      {service.coach&&last.cloud&&<div className="ot-line"><button type="button" disabled={waiting} onClick={()=>void requestCoach(last)}>{say('Ask Gemini Coach','Gemini Coach se poochho')}</button><small>{say('Sends this question and prior topic to Google. Omit personal details.','Ye sawaal aur pichhla topic Google ko jayega. Personal details mat likho.')}</small></div>}
      {notice&&<small role="status">{notice}</small>}
      {extra&&<div role="status"><small>Gemini Coach · {say('Suggested lesson','Suggested lesson')}</small><p>{extra.text}</p>
        {extra.rows.map((row,i)=><div key={i} className="ot-row"><small>{row.label}</small><code>{row.math}</code></div>)}
        </div>}
      {waiting && <small role="status">{say('Looking for a related topic…','Topic dhoondh raha hoon…')}</small>}

      <details><summary>{say("More options","Aur options")}</summary><div className="ot-line">
        {last.r.topic!=='clarify'&&<button type="button" onClick={()=>ask(say('Another example','Dobara'))}>{say('Explain again','Dobara samjhao')}</button>}
        <button type="button" onClick={()=>ask(topicName('next',en),'next')}>{topicName('next',en)}</button>
        <button type="button" onClick={()=>{cancelPlan();setEquationOverride(null);setLog([]);setSerial(serial+1);setDraft('')}}>{say('Clear chat','Chat hatao')}</button>
        <button type="button" onClick={()=>{clearCounts(topics);setSerial(serial+1)}}>{say('Reset practice counts','Practice count reset karo')}</button>
      </div>
      {log.length>1 && <details><summary>{say('Earlier questions','Pichhle sawaal')} · {log.length-1}</summary>{log.slice(0,-1).map((t,i)=><div key={i}><strong>{t.q}</strong><p>{t.r.text}</p>{t.r.rows.map((r,j)=><div key={j}>{r.label} · {r.math}</div>)}</div>)}</details>}
      </details></article>}
    <form onSubmit={e=>{e.preventDefault();ask(draft)}}>
      <textarea rows={2} onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();ask(draft)}}} aria-label="Ask LearnOwl"  maxLength={400} placeholder={say('Ask a question or check a step like 2x = 8','Apna doubt ya equation likho…')} value={draft} onChange={e=>setDraft(e.target.value)}/>
      <button className="ot-send" disabled={!draft.trim()}>{say('Ask LearnOwl','Poochho')}</button>
    </form>
    <small>{say('Use Shift + Enter between steps.','Steps alag likhne ke liye Shift + Enter dabao.')}</small>
    <details><summary>{say('Suggested questions','Sawaal chuno')}</summary>
    <div className="ot-line">
      {topics.slice(0,expanded?topics.length:3).map(topic=><button type="button" key={topic} onClick={()=>ask(topicName(topic,en),topic)}>{topicName(topic,en)}</button>)}
      <button type="button" aria-expanded={expanded} onClick={()=>setExpanded(!expanded)}>{expanded?say('Fewer topics','Kam topics'):say('More topics','Aur topics')}</button>
    </div>
    </details></div></div>}
  </section>
}
