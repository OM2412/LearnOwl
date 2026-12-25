import {configure,speakText as spoken} from './india'
import TutorPortrait from './TutorPortrait'
import {useEffect, useRef, useState} from 'react'
type Recognizer={
  lang:string; continuous:boolean; interimResults:boolean
  start:()=>void; abort:()=>void
  onresult:(event:{results:ArrayLike<ArrayLike<{transcript:string}> & {isFinal:boolean}>})=>void
  onerror:(event:{error:string})=>void
  onend:()=>void
}
type Browser=Window & {SpeechRecognition?:new()=>Recognizer; webkitSpeechRecognition?:new()=>Recognizer}
export default function OwlVoice({english,text,transcribe,cloud,onAudioStart}:{onAudioStart?:()=>void;cloud:boolean;english:boolean;text:string;transcribe:(s:string)=>void}) {
  const w=window as Browser
  const Rec=w.SpeechRecognition??w.webkitSpeechRecognition
  const playback=useRef<{abort:AbortController;ctx:AudioContext}|null>(null)
  const [meterMode,setMeterMode]=useState(false)
  const [level,setLevel]=useState(0)
  const wanted=useRef(false)
  const restart=useRef<ReturnType<typeof setTimeout>|null>(null)
  const transcript=useRef('')
  const emptyEnds=useRef(0)
  const [preview,setPreview]=useState('')
  const rec=useRef<Recognizer|null>(null)
  const utter=useRef<SpeechSynthesisUtterance|null>(null)
  const [listening,setListening]=useState(false)
  const [speaking,setSpeaking]=useState(false)
  const [notice,setNotice]=useState('')
  const say=(a:string,b:string)=>english?a:b
  useEffect(()=>()=> {
    wanted.current=false
    if(restart.current)clearTimeout(restart.current)
    const a=playback.current
    playback.current=null
    if(a){a.abort.abort();void a.ctx.close()}
    const r=rec.current
    rec.current=null
    r?.abort()
    if(utter.current){utter.current=null;window.speechSynthesis?.cancel()}
  },[])
  function stopAudio(){
    const a=playback.current
    playback.current=null
    if(a){a.abort.abort();void a.ctx.close()}
    setLevel(0);setSpeaking(false)
    if(utter.current){utter.current=null;window.speechSynthesis.cancel();setSpeaking(false)}
  }
  function stopListening(){
    wanted.current=false
    if(restart.current){clearTimeout(restart.current);restart.current=null}
    const current=rec.current
    rec.current=null
    current?.abort()
    setListening(false)
    transcribe(transcript.current)
  }
  function startRecognition(){
    if(!Rec||!wanted.current)return
    const before=transcript.current
    let finalText=''
    let provisional=''
    try{
      const r=new Rec()
      rec.current=r
      r.lang=english?'en-IN':'hi-IN'
      r.continuous=true
      r.interimResults=true
      r.onresult=e=>{
        if(rec.current!==r||!wanted.current)return
        const finals:string[]=[]
        const partials:string[]=[]
        for(let i=0;i<e.results.length;i++){
          const result=e.results[i]
          const words=result[0]?.transcript??''
          if(result.isFinal)finals.push(words)
          else partials.push(words)
        }
        finalText=finals.join(' ')
        provisional=partials.join(' ')
        const completed=[before,finalText].filter(Boolean).join(' ').trim()
        const current=[completed,provisional].filter(Boolean).join(' ').trim().slice(0,400)
        transcript.current=current
        setPreview(current)
        transcribe(current)
        if(current.length>=400){
          stopListening()
          setNotice(say('Text limit reached. Review and send, then continue with another question.','Text limit aa gayi. Review karke bhejo, phir agla sawaal poochho.'))
        }
      }
      r.onerror=e=>{
        if(rec.current!==r||!wanted.current)return
        if(e.error==='no-speech')return
        stopListening()
        setNotice(e.error==='not-allowed'||e.error==='service-not-allowed'
          ?say('Microphone blocked. Allow access or type.','Mic blocked hai. Access allow karo ya type karo.')
          :say('Recognition stopped. Review the transcript, then restart the mic or type.','Recognition ruk gayi. Transcript check karo, phir mic start karo ya type karo.'))
      }
      r.onend=()=>{
        if(rec.current!==r||!wanted.current)return
        rec.current=null
        transcript.current=[before,finalText,provisional].filter(Boolean).join(' ').trim().slice(0,400)
        if(finalText.trim()||provisional.trim())emptyEnds.current=0
        else emptyEnds.current++
        if(emptyEnds.current>=3){
          wanted.current=false;setListening(false)
          setNotice(say('No speech detected. Your text is kept. Restart when ready.','Awaaz detect nahi hui. Text saved hai. Ready ho toh mic phir start karo.'))
          return
        }
        restart.current=setTimeout(()=>{restart.current=null;startRecognition()},350)
      }
      r.start()
    }catch{
      wanted.current=false;rec.current=null;setListening(false)
      setNotice(say('Mic unavailable. Keep or edit your transcript.','Mic available nahi hai. Transcript check karke edit karo.'))
    }
  }
  function listen(){
    stopAudio()
    if(wanted.current){stopListening();return}
    if(!Rec)return
    transcript.current=''
    setPreview('');setNotice('');emptyEnds.current=0
    wanted.current=true
    setListening(true)
    startRecognition()
  }
  async function sarvam(){
    if(!cloud)return
    if(speaking){stopAudio();return}
    setNotice('')
    const sample=spoken(text,english)
    if(sample.length>1800){setNotice('Use browser audio for long answers.');return}
    if(!window.AudioContext){setNotice('Audio unavailable.');return}
    const a={abort:new AbortController(),ctx:new AudioContext()}
    setMeterMode(true)
    playback.current=a
    setSpeaking(true)
    try{
      await a.ctx.resume()
      const res=await fetch('http://127.0.0.1:4317/voice',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:sample,lang:english?'en-IN':'hi-IN'}),signal:AbortSignal.any([a.abort.signal,AbortSignal.timeout(17000)])})
      if(!res.ok)throw Error()
      const buffer=await a.ctx.decodeAudioData(await res.arrayBuffer())
      if(playback.current!==a)return
      const src=a.ctx.createBufferSource(),meter=a.ctx.createAnalyser()
      meter.fftSize=512
      src.buffer=buffer
      src.connect(meter).connect(a.ctx.destination)
      src.onended=()=>{if(playback.current===a)stopAudio()}
      src.start()
      onAudioStart?.()
      const frame=new Float32Array(512)
      const tick=()=>{
        if(playback.current!==a)return
        meter.getFloatTimeDomainData(frame)
        setLevel(Math.min(1,Math.sqrt(frame.reduce((n,x)=>n+x*x,0)/512)*9))
        requestAnimationFrame(tick)
      }
      if(!matchMedia('(prefers-reduced-motion: reduce)').matches)tick()
    }catch{if(playback.current===a){stopAudio();setNotice(say('Sarvam unavailable. Try Read aloud.','Sarvam available nahi hai. Sunao try karo.'))}}
  }
  function read() {
    if(speaking){stopAudio();return}
    setNotice('')
    setMeterMode(false)
    const u=new SpeechSynthesisUtterance(spoken(text,english))
    configure(u,english)
    u.onstart=()=>{if(utter.current===u){setLevel(.6);onAudioStart?.()}}
    utter.current=u
    u.onboundary=e=>{if(utter.current===u&&!matchMedia('(prefers-reduced-motion: reduce)').matches)setLevel(Math.min(1,.26+(e.charLength||3)*.1))}
    u.onend=()=>{if(utter.current===u){utter.current=null;setSpeaking(false);setLevel(0)}}
    u.onerror=()=>{if(utter.current===u){utter.current=null;setSpeaking(false);setLevel(0);setNotice(say('Audio unavailable. Use the transcript.','Audio available nahi hai. Text padho.'))}}
    setSpeaking(true)
    try{window.speechSynthesis.speak(u)}catch{stopAudio();setNotice('Audio unavailable.')}
  }
  return <div className="ot-voice">
    <TutorPortrait meter={meterMode} speaking={speaking} listening={listening} level={level}/>
    {text&&cloud&&<button type="button" disabled={listening} onClick={()=>void sarvam()}>{speaking?'Stop':say('Send explanation to Sarvam · Anand','Explanation Sarvam ko bhejo · Anand')}</button>}
    {Rec?<button type="button" aria-pressed={listening} onClick={listen}>{listening?say('Stop mic','Mic roko'):say('Use mic','Bol kar poochho')}</button>:<small>{say('Mic unavailable here. Type instead.','Mic available nahi hai. Type karo.')}</small>}
    {text && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window && <button type="button" disabled={listening} aria-pressed={speaking} onClick={read}>{speaking?say('Stop audio','Audio roko'):say('Read aloud','Sunao')}</button>}
    {preview&&<p aria-live="polite" className="ot-transcript" style={{overflowWrap:'anywhere',flexBasis:'100%',maxWidth:'100%'}}>{preview}</p>}
    <small role="status">{notice||(listening?say('Listening. Pauses are OK. Stop the mic, review words and numbers, then send.','Sun raha hoon. Ruk kar bol sakte ho. Mic roko, words aur numbers check karo, phir bhejo.'):Rec?say('Your browser may process audio online. Review the text before sending.','Browser audio online process kar sakta hai. Bhejne se pehle text check karo.'):'')}</small>
  </div>
}
