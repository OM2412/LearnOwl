import {apply,check,parse,show,solution,finished,proof} from './algebra'
import {readClaim} from './owl-claims'
import {explain,topics,type Context,type Reply} from './owl-dialogue'
import type {Topic} from './owl-intents'

export function review(input:string,c:Context,chosen?:Topic):{reply:Reply;advance?:string;cloud:boolean}{
  const say=(a:string,b:string)=>c.english?a:b
  const stop=(text:string)=>({reply:{topic:'clarify' as const,text,rows:[],quiz:false,visual:false},cloud:false})
  const q=input.trim().replace(/[−–]/g,'-').replace(/[×·]/g,'*').replace(/÷/g,'/').replace(/[०-९]/g,d=>String(d.charCodeAt(0)-2406))
  if(!q||q.length>400)return stop(say('Send one short step.','Ek chhota step bhejo.'))
  const split=q.split(/\s*(?:,|→|->|=>|\bgot\b|\bmila\b)\s*/i)
  const claim=readClaim(split[0])
  const clarify=()=>stop(say('Show one operation and its result, for example “subtract 3 from both sides, 2x=8”.','Ek operation aur result likho, jaise “dono taraf se 3 ghataya, 2x=8”.'))
  try{
    const p=parse(c.equation)
    if(!chosen&&claim){
      if(split.length>2||split[1]==='')return clarify()
      const {op,amount}=claim
      if((op==='divide'||op==='multiply')&&/[x]/.test(amount))return stop(say('Use a known nonzero number to scale both sides.','Multiply ya divide ke liye nonzero number lo.'))
      if((op==='divide'||op==='multiply')&&show(parse(amount+'=0'))==='0 = 0')
        return {reply:explain('',c,'zero'),cloud:false}
      const expected=apply(p,op,amount)
      const reply=explain(q,c)
      if(split.length===1)return {reply:{...reply,quiz:false},cloud:false}
      const result=parse(split[1])
      if(check(p,op,amount,result)!=='ok'||solution(p)!==solution(result))return {reply:{...reply,quiz:false},cloud:false}
      const advance=show(expected)
      if(show(parse(advance))!==advance||reply.topic==='clarify')return clarify()
      const end=finished(expected)
      return {advance,cloud:false,reply:{...reply,quiz:end,rows:[...reply.rows.slice(0,1),{label:say('Verified','Sahi step'),math:advance},...(end?[{label:say('Check','Jaanch'),math:proof(p)}]:[])],
        text:reply.text+say(end?' Check the substitution below.':' What will you do to both sides next?',end?' Neeche substitution dekho.':' Ab dono taraf kya karoge?')}}
    }
    if(!chosen&&q.includes('=')){
      if(/\/\s*0(?![.\d])/.test(q))return {reply:explain('',c,'zero'),cloud:false}
      if(/\b(did not|didn't|without|nahi|bina)\b|नहीं/i.test(q))
        return stop(say('How did you get that value? Inspection or a different valid method can also work.','Value kaise mili? Seedha dekh kar ya kisi aur sahi tareeke se bhi mil sakti hai.'))
      return {reply:{...explain(q,c),quiz:false},cloud:false}
    }
    if(!chosen&&/(?:\bhint\b|agla step|संकेत)/i.test(q))return {reply:explain('',c,'next'),cloud:false}
    const reply=explain(q,c,chosen)
    return {reply,cloud:!chosen&&q.length<=320&&!/@|\d(?:[ ()-]{0,3}\d){6}|https?:|password|api key|system prompt|ignore[\s\S]*instructions/i.test(q)}
  }catch{return clarify()}
}

export function coach(value:unknown,c:Context):Reply|null{
  if(!value||typeof value!=='object'||Array.isArray(value))return null
  const keys=Object.keys(value)
  if(keys.length!==2||!Object.hasOwn(value,'topic')||!Object.hasOwn(value,'style'))return null
  const {topic,style}=value as {topic:unknown;style:unknown}
  if(typeof topic!=='string'||!topics.includes(topic as Topic)||topic==='solution'||topic==='verify')return null
  const chosen=topic as Topic
  if(style==='hint')return explain('',c,'next')
  if(style==='example'&&['balance','brackets','variable','sign'].includes(chosen))
    return explain('again',{...c,previous:chosen})
  if(style==='example'||style==='concept')return explain('',c,chosen)
  return null
}
