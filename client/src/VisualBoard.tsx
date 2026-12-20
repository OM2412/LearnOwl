import {configure,speakText} from './india'
import {useState,useRef,useEffect} from 'react'
import {plan,grouping,type Scene} from './visual-plan'
import TutorPortrait from './TutorPortrait'
import OwlVoice from './OwlVoice'
import './visual-board.css'

function Pieces({amount,variable=false,remove=0n}:{amount:bigint;variable?:boolean;remove?:bigint}){
  if(!amount)return null
  const magnitude=amount<0n?-amount:amount
  const compact=magnitude>(variable?6n:16n)
  const sign=amount<0n?'−':''
  return <>{Array.from({length:compact?1:Number(magnitude)},(_,i)=>
    <span key={i} className={['vb-token',variable?'vb-x':'',amount<0n?'vb-negative':'',!compact&&amount>0n&&BigInt(i)>=amount-remove?'vb-remove':''].join(' ')}>
      {sign}{compact?String(magnitude):variable?'':'1'}{variable?'x':''}
    </span>)}</>
}

function Side({scene,right=false,hintOnly}:{scene:Scene;right?:boolean;hintOnly:boolean}){
  const v=right?scene.pair.right:scene.pair.left
  const move=scene.move
  const groups=hintOnly?null:grouping(scene)
  const term=move?.[1]??''
  const subtract=move?.[0]==='subtract'&&v.denominator===1n
  const remove=subtract&&/^\d+$/.test(term)&&BigInt(term)<=v.constant?BigInt(term):0n
  const variables=subtract&&/^\d*x$/.test(term)?BigInt(term.slice(0,-1)||1):0n
  const label=move?({subtract:'−',add:'+',divide:'÷',multiply:'×',swap:'⇄',simplify:''}[move[0]]):''
  return <div className="vb-side">
    <>
      <div className="vb-pieces" aria-hidden="true">
        {groups&&right?Array.from({length:groups.groups},(_,i)=>
          <div className="vb-group" key={i}><Pieces amount={BigInt(groups.each)}/></div>):
          <><Pieces amount={v.x} variable remove={variables<=v.x?variables:0n}/>
          <Pieces amount={v.constant} remove={remove}/>
          {!v.x&&!v.constant&&<b>0</b>}</>}
      </div>
      {v.denominator!==1n&&<div className="vb-den">{String(v.denominator)}</div>}
      {move&&<strong className="vb-op">{label} {term?'('+term+')':''}</strong>}
    </>
  </div>
}

type Props={equation:string;en:boolean;hintOnly:boolean;cloud:boolean;transcribe:(s:string)=>void;audio:string}
export default function VisualBoard({equation,en,hintOnly,cloud,transcribe,audio}:Props){
  const [playing,setPlaying]=useState(false)
  const [held,setHeld]=useState(false)
  const [notice,setNotice]=useState('')
  const [level,setLevel]=useState(0)
  const active=useRef<SpeechSynthesisUtterance|null>(null)
  const epoch=useRef(0)
  const startTimer=useRef<ReturnType<typeof setTimeout>|null>(null)
  useEffect(()=>()=>{epoch.current++;if(startTimer.current)clearTimeout(startTimer.current);if(active.current){active.current=null;window.speechSynthesis?.cancel()}},[])
  function stop(){
    epoch.current++
    if(startTimer.current){clearTimeout(startTimer.current);startTimer.current=null}
    const current=active.current
    active.current=null
    if(current)window.speechSynthesis?.cancel()
    setPlaying(false);setLevel(0);setHeld(false)
  }
  const [index,setIndex]=useState(0)
  const [lesson,setLesson]=useState(false)
  const [pulse,setPulse]=useState(0)
  const [replay,setReplay]=useState(0)
  const say=(a:string,b:string)=>en?a:b
  let scenes:Scene[]
  try{scenes=plan(equation,en,hintOnly)}catch{scenes=[]}
  function narrate(position:number){
    if(!('speechSynthesis' in window)||!('SpeechSynthesisUtterance' in window)){
      setNotice(say('Narration unavailable. Read each scene and use Next.','Narration available nahi hai. Har scene padho aur Aage dabao.'))
      return
    }
    const item=scenes[position]
    if(!item)return
    stop()
    setNotice('');setLesson(true);setPlaying(true)
    const id=epoch.current
    const phrase=[item.narration,item.line,item.pause?say('Your turn. What equation comes next?','Tumhari baari. Ab kaunsi equation banegi?'):''].join('. ')
    const utterance=new SpeechSynthesisUtterance(speakText(phrase,en))
    configure(utterance,en)
    active.current=utterance
    utterance.onstart=()=>{
      if(id!==epoch.current)return
      setIndex(position);setPulse(n=>n+1);setLevel(.4)
    }
    utterance.onboundary=e=>{
      if(id===epoch.current)setLevel(Math.min(1,.26+(e.charLength||3)*.1))
    }
    utterance.onend=()=>{
      if(id!==epoch.current)return
      active.current=null
      setLevel(0)
      if(item.pause||item.final||position===scenes.length-1){
        setPlaying(false);setHeld(!!item.pause)
      }else narrate(position+1)
    }
    utterance.onerror=()=>{
      if(id!==epoch.current)return
      active.current=null;setPlaying(false);setLevel(0)
      setNotice(say('Narration stopped. You can read the scene and continue.','Narration ruk gayi. Scene padho aur aage badho.'))
    }
    startTimer.current=setTimeout(()=>{
    startTimer.current=null
    if(id!==epoch.current)return
    try{window.speechSynthesis.speak(utterance)}catch{
      active.current=null;setPlaying(false)
      setNotice(say('Audio could not start. Use Next.','Audio start nahi hui. Aage dabao.'))
    }
    },0)
  }
  const scene=scenes[index]
  const voice=(text:string)=><OwlVoice onAudioStart={()=>{if(lesson||!audio)setPulse(n=>n+1)}} key={String(index)+lesson+replay} english={en} text={text} cloud={cloud} transcribe={transcribe}/>
  if(!scene)return <>{voice(audio)}<small>{say('Try a shorter linear equation.','Ek chhoti linear equation likho.')}</small></>
  const first=index===0
  const last=index===scenes.length-1
  const raw=first&&scenes[1]?.title===say('Simplify','Simplify karo')
  const text=[scene.narration,scene.line,scene.pause?say('What will the new equation be?','Ab kaunsi equation banegi?'):''].join('. ')
  return <>
    <div className="vb">
      <div className="vb-head">
        <strong>{say('Visual walkthrough','Step by step dekho')}</strong>
        <small>{index+1} / {scenes.length}</small>
      </div>
      <div className="ot-line">
        {playing?<>
          <button type="button" onClick={stop}>{say('Stop lesson','Lesson roko')}</button>
          <button type="button" onClick={()=>{stop();document.querySelector<HTMLTextAreaElement>('.ot-box textarea')?.focus()}}>{say('Stop and ask','Roko aur poochho')}</button></>:
          <button type="button" onClick={()=>narrate(held?index+1:index)} disabled={held&&index===scenes.length-1}>
            {held?say('Reveal and continue narration','Step dekho aur narration jaari karo'):say('Play lesson','Lesson suno')}
          </button>}
        <small role="status">{notice|| (held?say('Paused for your answer. Try the step in chat, or reveal it.','Tumhare jawab ke liye ruka hai. Chat mein step try karo, ya reveal karo.'):'')}</small>
      </div>
      <progress max={scenes.length} value={index+1} aria-label="Visual walkthrough"/>
      <div key={index+'-'+replay+'-'+pulse} className="vb-frame" aria-live="polite">
        <small>{scene.title}</small>
        <code>{scene.line}</code>
        {!scene.final&&!raw&&!(hintOnly&&!scene.move)&&<div className="vb-pair">
          <Side scene={scene} hintOnly={hintOnly}/><b>=</b><Side scene={scene} right hintOnly={hintOnly}/>
        </div>}
        <p>{scene.narration}</p>
        {scene.pause&&<strong>{say('Your turn. What equation comes next?','Tumhari baari. Agli equation kya hogi?')}</strong>}
      </div>
      <div className="ot-line">
        <button type="button" disabled={first} onClick={()=>{stop();setIndex(index-1);setLesson(true)}}>{say('Back','Peechhe')}</button>
        <button type="button" onClick={()=>{stop();setIndex(0);setLesson(true);setReplay(replay+1)}}>{say('Restart','Phir se')}</button>
        {!last&&<button type="button" className="ot-send" onClick={()=>{stop();setIndex(index+1);setLesson(true)}}>{scene.pause?say('Reveal step','Step dekho'):say('Next','Aage')}</button>}
        {audio&&<button type="button" aria-pressed={lesson} onClick={()=>{stop();setLesson(!lesson)}}>{lesson?say('Read chat instead','Chat suno'):say('Read board instead','Board suno')}</button>}
      </div>
      {hintOnly&&last&&<small>{say('Try your step in the chat.','Chat mein apna step likho.')}</small>}
    </div>
    {playing?<div className="ot-voice"><TutorPortrait speaking={level>0} listening={false} level={level}/>
     <button type="button" onClick={()=>narrate(index)}>{say('Replay step','Step phir suno')}</button></div>:voice(lesson||!audio?text:audio)}
  </>
}
