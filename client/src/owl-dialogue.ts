import { auditClaim } from './owl-claims'
import { apply, finished, hint, parse, proof, show, solution, type Pair, type Op } from './algebra'
import { classify, type Topic } from './owl-intents'

export type Row = { label:string; math:string }
export type Reply = {topic:Topic|'clarify'; text:string; rows:Row[]; quiz:boolean; visual:boolean}
export type Context = { equation:string; english:boolean; previous?:Topic; feedback?:string }
const wording={
  sign:['Why does the sign change?','Sign kyun badalta hai?'],
  balance:['Why both sides?','Dono taraf kyun?'],
  divide:['Why divide?','Divide kyun karein?'],
  zero:['Can I divide by zero?','Zero se divide kar sakte hain?'],
  brackets:['How do brackets open?','Brackets kaise kholein?'],
  fraction:['How do I remove fractions?','Fractions kaise hatayein?'],
  cancel:['What if x cancels?','Agar x cancel ho jaaye?'],
  variable:['What does x mean?','x ka matlab kya hai?'],
  next:['Give me a hint','Agla step batao'],
  verify:['How do I check my answer?','Answer check kaise karein?'],
  solution:['Show all steps','Saare steps dikhao']
}
export const topicName=(topic:Topic,en:boolean)=>wording[topic][en?0:1]
export const topics=Object.keys(wording) as Topic[]
function lcm(a:bigint,b:bigint) {
  let x=a,y=b
  while(y) [x,y]=[y,x%y]
  return a/x*b
}
function describe([op,v]:[Op,string],en:boolean) {
  const names={add:['Add','Jodo'],subtract:['Subtract','Ghatao'],multiply:['Multiply by','Multiply karo'],divide:['Divide by','Divide karo'],swap:['Exchange sides','Sides badlo'],simplify:['Simplify','Simplify karo']}
  return names[op][en?0:1]+(v?' ('+v+')':'')
}
export function solveRows(equation:string,en:boolean,limit=4) {
  let p=parse(equation)
  const key=solution(p)
  const rows:Row[]=[{label:en?'Start':'Shuruaat',math:equation}]
  if(show(p).replace(/\s/g,'')!==equation.replace(/\s/g,''))rows.push({label:en?'Collect like terms':'Same terms jodo',math:show(p)})
  for(let i=0;i<limit;i++) {
    const move=hint(p)
    if(!move)break
    p=apply(p,...move)
    if(solution(p)!==key)throw Error('Invalid transformation')
    rows.push({label:describe(move,en),math:show(p)})
  }
  if(finished(p)||!hint(p))rows.push({label:en?'Check':'Jaanch',math:proof(parse(equation))})
  return rows
}
function isSamePair(a:Pair,b:Pair){return show(a)===show(b)}
export function explain(question:string,c:Context,chosen?:Topic):Reply {
  const en=c.english
  const say=(a:string,b:string)=>en?a:b
  const fallback=(msg?:string):Reply=>({topic:'clarify',text:msg??say('Which part is confusing? Pick a topic below or type one equation to check against your current step.','Kis step mein dikkat hai? Neeche topic chuno ya current step se compare karne ke liye ek equation likho.'),rows:[],quiz:false,visual:false})
  try {
    const p=parse(c.equation)
    const s=solution(p)
    const move=hint(p)
    const q=question.trim()
    if(!chosen && /(?:→|->|\n)/.test(q) && q.split('=').length>2) {
      const lines=q.split(/\s*(?:→|->|\n+)\s*/).filter(Boolean)
      if(lines.length>8)return fallback(say('Send up to eight lines at a time.','Ek baar mein 8 lines tak bhejo.'))
      const rows:Row[]=[]
      let prior=p
      for(let i=0;i<lines.length;i++){
        let candidate:Pair
        try{candidate=parse(lines[i])}catch{
          return {...fallback(say('Rewrite line ','Line ')+(i+1)+say(' as one equation.',' ko ek equation mein likho.')),rows}
        }
        if(solution(candidate)!==solution(prior)){
          const [a,b]=show(prior).split(' = '),[l,r]=show(candidate).split(' = ')
          const changed=a===l?say('Only the right side changed.','Sirf right side badli.'):b===r?say('Only the left side changed.','Sirf left side badli.'):say('Check signs and arithmetic on both sides.','Dono taraf signs aur calculation dekho.')
          return {...fallback(say('First mismatch on line ','Pehla mismatch line ')+(i+1)+'. '+changed),rows:[...rows,{label:say('Recheck','Dobara dekho'),math:lines[i]}]}
        }
        prior=candidate
        rows.push({label:say('Same solution','Solution same')+' · '+(i+1),math:lines[i]})
      }
      return {topic:'verify',text:say('These lines have the same solution set. To verify the reasoning, give the operation for one transition.','In sab ka solution set same hai. Reasoning check karne ke liye ek step ka operation bhi likho.'),rows,quiz:true,visual:false}
    }
    if(!chosen) {
      const audit=auditClaim(q,p,en)
      if(audit)return audit
    }
    if(!chosen && q.includes('=')) {
      const entered=parse(q.replace(/^(?:is |kya |check |my step is )/i,'').replace(/(?: correct| sahi hai)?[?？]$/i,''))
      if(isSamePair(entered,p))return explain('',c,'next')
      if(solution(entered)!==s){
        const [l,r]=show(p).split(' = '),[a,b]=show(entered).split(' = ')
        const tip=l===a||r===b?say('Only one side changed. Try the same operation on the other side.','Sirf ek side badli hai. Doosri taraf bhi wahi operation lagao.'):say('This changes the solution. Try one operation on both sides.','Solution badal gaya. Dono taraf ek hi operation lagao.')
        return fallback(tip+' '+say('For a new problem use My equation.','Naye sawaal ke liye My equation kholo.'))
      }
      return {topic:'verify',text:finished(entered)?say('That value works. Which operation got you there?','Ye value sahi hai. Kaunsa operation kiya tha?'):say('Same solution. Explain the operation using the step checker.','Solution same hai. Step checker mein operation bhi batao.'),rows:finished(entered)?[{label:say('Check','Jaanch'),math:proof(p)}]:[],quiz:true,visual:false}
    }
    const intent=chosen??classify(q)
    if(intent==='clarify')return fallback()
    const repeat=intent==='again'||intent==='why'
    const topic=repeat?c.previous??'next':intent==='practice'?c.previous??'balance':intent
    const respond=(text:string,rows:Row[]=[],visual=false):Reply=>({topic,text,rows,quiz:true,visual})
    if(intent==='practice')return respond(say('Try this fresh question without hints.','Ab bina hint ke ek naya sawaal try karo.'))
    const row=(label:string,math:string)=>({label,math})
    const eg=say('Example','Misaal')
    const here=say('Your equation','Tumhari equation')
    const both=say('On both sides','Dono taraf')
    const label=say('After simplifying','Simplify karne par')
    const demo=(a:Pair,op:Op,value:string,heading:string)=>{
      const b=apply(a,op,value)
      if(solution(a)!==solution(b))throw Error('Invalid demonstration')
      const [l,r]=show(a).split(' = ')
      const sign={add:'+',subtract:'−',divide:'÷',multiply:'×',swap:'',simplify:''}[op]
      const term=' '+sign+' ('+value+')'
      return [row(heading,show(a)),row(both,'('+l+')'+term+' = ('+r+')'+term),row(label,show(b))]
    }
    if(topic==='balance'&&repeat)return respond(say('Imagine both friends have 10 marbles. Take 2 from just one friend and the counts are 8 and 10. Take 2 from each and both have 8.','Do doston ke paas 10-10 kanche hain. Ek se 2 lo toh 8 aur 10 bachenge. Dono se 2 lo toh dono ke paas 8 bachenge.'),[row(eg,'10 − 2 = 10 − 2'),row(label,'8 = 8')])
    if(topic==='balance')return respond(say('Think of two equal pans. Removing 3 from the left alone makes it lighter. Removing 3 from each keeps them level. Each remaining box still has its original value.','Dono paldon ka wazan barabar hai. Sirf left se 3 hataoge toh left halka hoga. Dono se 3 hataoge toh balance bana rahega. Har box ki value wahi rahegi.'),demo(parse('2x+3=11'),'subtract','3',eg),true)
    if(topic==='sign'){
      const use=!repeat&&move&&(move[0]==='subtract'||move[0]==='add')
      const [op,v]=use?move:['subtract','5'] as const
      const a=use?p:parse('x+5=12')
      const msg=op==='subtract'?say('Subtract '+v+' from each side. The term and its opposite cancel on one side. The subtraction remains visible on the other. That is why the sign appears to flip.','Dono taraf se '+v+' ghatao. Ek taraf term aur uska opposite cancel hote hain. Doosri taraf subtraction dikhta hai. Isliye sign badla hua lagta hai.'):say('Add '+v+' to both sides to cancel the negative term. That same addition appears on the other side.','Negative term ko cancel karne ke liye dono taraf '+v+' jodo. Isi wajah se doosri taraf plus dikhta hai.')
      return respond(msg,demo(a,op,v,use?here:eg),show(a)==='2x + 3 = 11')
    }
    if(topic==='zero')return respond(say('Division by 0 is undefined. Multiplying by 0 can erase information. For example, x = 5 becomes 0 = 0, which is also true when x = 9.','Zero se division defined nahi hai. Zero se multiply karne par information kho sakti hai. x = 5 se 0 = 0 banega, jo x = 9 ke liye bhi true hai.'),[row(eg,'x = 5'),row(say('Lost constraint','Condition kho gayi'),'0 = 0')])
    if(topic==='divide'){
      const use=!repeat&&move?.[0]==='divide'
      const v=use?move[1]:'3'
      return respond(say('The coefficient multiplies x. Dividing both sides by that same nonzero coefficient leaves one x. If you have 3 equal bags and 12 counters, each bag gets 4.','Coefficient x ko multiply karta hai. Dono taraf usi nonzero coefficient se divide karo toh ek x bachta hai. Jaise 12 counters ko 3 barabar bags mein baanto toh har bag mein 4 aate hain.'),demo(use?p:parse('3x=12'),'divide',v,use?here:eg))
    }
    if(topic==='fraction'){
      const m=lcm(p.left.denominator,p.right.denominator)
      const use=!repeat&&m>1n
      return respond(say('Use a common multiple of the denominators after simplifying. Multiply every term on both sides by it. This clears the fractions while keeping the same solution.','Simplify karne ke baad denominators ka common multiple lo. Dono sides ke har term ko usse multiply karo. Fractions hat jayenge aur solution same rahega.'),demo(use?p:parse('x/2+1/3=4'),'multiply',use?String(m):'6',use?here:eg))
    }
    if(topic==='brackets'){
      const a=repeat?'−2(x − 3) = 8':'3(x + 2) = 15'
      const rows=[row(eg,a),row(say('Multiply each term','Har term ko multiply karo'),repeat?'−2 × x + (−2) × (−3) = 8':'3 × x + 3 × 2 = 15'),row(label,show(parse(a)))]
      if(c.equation.includes('('))rows.push(row(here,show(p)))
      return respond(say('The number outside multiplies every term inside. Keep each sign with its term.','Bracket ke bahar ka number andar ke har term se multiply hota hai. Har term ka sign saath rakho.'),rows)
    }
    if(topic==='variable'&&repeat)return respond(say('Imagine identical sealed bags. Each bag holds x counters. Three bags together hold 3x counters.','Socho har packet mein x counters hain. Aise 3 packets mein 3x counters honge.'),[row(eg,'3x = x + x + x')])
    if(topic==='variable')return respond(say('x is a number we are trying to find. The same x means the same value throughout the equation. 2x means two copies of x.','x ek number hai jise humein nikalna hai. Equation mein har x ki value same hai. 2x ka matlab hai x ki do copies.'),[row(eg,'2x = x + x'),row(say('If x is 4','Agar x 4 hai'),'2 × 4 = 4 + 4')])
    if(topic==='cancel'||(!move&&!finished(p)&&topic==='next')){
      const all=s==='all',none=s==='none'
      return respond(say('When the x terms cancel, compare the constants. Equal constants mean every real number works. Unequal constants mean no value can work.','Jab x terms cancel ho jaayein, constants compare karo. Equal hain toh har real number chalega. Alag hain toh koi solution nahi.'),all||none?solveRows(c.equation,en):[row(say('All real numbers','Har real number'),'x + 2 = x + 2'),row(say('No solution','Koi solution nahi'),'x + 2 = x + 3')])
    }
    if(topic==='verify'||finished(p))return respond(say('For a proposed value, replace every x with that number and compare the two sides.','Proposed value ko har x ki jagah rakho, phir dono sides compare karo.'),[row(here,c.equation),row(say('Exact check','Exact check'),proof(p))])
    if(topic==='solution'||(repeat && topic==='next'))return respond(say('Follow each line. The operation applies to both sides. The last line checks the result.','Har line mein dono taraf same operation lagta hai. Aakhri line result check karti hai.'),solveRows(c.equation,en))
    if(!move)return fallback()
    const hintText=move[0]==='swap'?say('Swap sides to put x on the left.','Sides badlo taaki x left par aaye.'):say('Try this on both sides. What equation do you get?','Dono taraf ye operation try karo. Kaunsi equation milegi?')
    return respond((c.feedback?c.feedback+' ':'')+hintText,[row(here,show(p)),row(both,describe(move,en))])
  } catch {
    return fallback(say('I could not read that step. Enter one linear equation such as 2x = 8, or ask a question in words.','Step samajh nahi aaya. 2x = 8 jaisi ek equation likho ya shabdon mein doubt poochho.'))
  }
}
