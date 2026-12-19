import {parse,solution,show} from './algebra'
import type {Topic} from './owl-intents'

export function challenge(topic:Topic,round:number,en:boolean) {
  const say=(a:string,b:string)=>en?a:b
  const n=round%7+2, x=round%5+3
  const rhs=n*x
  const numeric=(task:string,answer:number,clue:string)=>({task,answer:String(answer),clue,choices:[] as string[]})
  if(topic==='zero'||topic==='cancel'){
    const all=round%2===1
    const task=topic==='zero'?say('After multiplying both sides of x = 7 by zero, which values satisfy the new equation?','x = 7 ki dono sides ko zero se multiply kiya. Nayi equation mein kaunsi values chalengi?'):
     'x + '+n+' = x + '+(all?n:n+1)
    const choices=[say('No solution','Koi solution nahi'),say('Every real number','Har real number'),say('Only one value','Sirf ek value')]
    if(n%2===0)choices.reverse()
    return {task,choices,answer:topic==='zero'||all?say('Every real number','Har real number'):say('No solution','Koi solution nahi'),clue:say('Remove equal terms. Compare what remains.','Same terms hatao. Ab jo bacha hai use compare karo.')}
  }
  if(topic==='brackets')return numeric(n+'(x + '+x+') = '+n+'x + ?',rhs,say('Multiply the constant inside too.','Andar ke constant ko bhi multiply karo.'))
  if(topic==='variable'||topic==='verify')return numeric('x = '+x+'  →  '+n+'x + 1 = ?',rhs+1,say('Multiply first, then add one.','Pehle multiply karo, phir 1 jodo.'))
  if(topic==='fraction')return numeric('x/'+n+' = '+x+'  →  x = ?',rhs,say('Multiply both sides by '+n+'.','Dono taraf '+n+' se multiply karo.'))
  if(topic==='divide')return numeric(n+'x = '+rhs+'  →  x = ?',x,say('Divide the total into equal groups.','Total ko barabar groups mein baanto.'))
  if(topic==='sign'&&round%2)return numeric('x − '+n+' = '+x+'  →  x = ?',x+n,say('Add the same amount to both sides.','Dono taraf utna hi jodo.'))
  return numeric('2x + '+n+' = '+(rhs+n)+'  →  2x = ?',rhs,say('Subtract '+n+' on both sides.','Dono taraf se '+n+' ghatao.'))
}
export function correct(q:ReturnType<typeof challenge>,raw:string) {
  if(q.choices.length)return q.answer===raw
  if(!/^[+−–-]?(?:[0-9०-९]+(?:\.[0-9०-९]+)?|\.[0-9०-९]+)(?:\s*\/\s*[0-9०-९]+)?$/.test(raw.trim()))return false
  try {
    const p=parse('x='+raw)
    return show(p).startsWith('x = ') && solution(p)===q.answer
  } catch {return false}
}
