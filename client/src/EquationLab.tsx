import OwlTutor from "./OwlTutor";
import { useState } from 'react'
import { apply, check, finished, generate, hint, parse, proof, show, solution, type Op, type Pair } from './algebra'
import type { TransferRecord } from './owl-assessment'
import type { ExperienceState } from './owl-experience'
import './equation-lab.css'

type Entry = { text: string; pair: Pair; op?: Op; amount?: string }
const first = (text: string): Entry => ({text,pair:parse(text)})
const start = '3(x + 2) = x + 14'
const operations = {
  subtract:['Subtract','Ghatao'], add:['Add','Jodo'], divide:['Divide by','Divide karo'],
  multiply:['Multiply by','Multiply karo'], simplify:['Simplify','Simplify karo'], swap:['Swap sides','Sides badlo']
}
const tips = {
  left:['Recheck the left side. The right side matches.', 'Left side check karo. Right side sahi hai.'],
  right:['Recheck the right side. The left side matches.', 'Right side check karo. Left side sahi hai.'],
  both:['Apply that operation to every term on both sides.', 'Dono sides ke har term par operation lagao.'],
  different:['Same solution, different operation. Check the operation you selected.', 'Solution same hai. Selected operation dobara dekho.'],
  unchanged:['The equation stayed the same. Try a different move.', 'Equation same hai. Doosra step try karo.'],
  invalid:['Use one linear equation in x. Try (x + 2)/3 = 5. Avoid powers, division by zero or by x, and ambiguous 1/2x.', 'Ek linear equation likho, jaise (x + 2)/3 = 5. Powers, zero ya x se division aur 1/2x avoid karo.'],
  factor:['Use a valid term. For × or ÷ use a nonzero number such as 2 or 1/3.', 'Valid term likho. × ya ÷ ke liye zero ke alawa koi number likho, jaise 2 ya 1/3.'],
  retry:['Check if x cancels. Are the remaining constants equal?', 'Dekho x cancel hota hai kya. Bache hue constants equal hain?'],
  ok:['Both sides match. Continue from the new equation.', 'Dono sides sahi hain. Ab nayi equation se aage badho.']
}
type Tip = keyof typeof tips
type Props = {
  english: boolean
  experience?: ExperienceState
  onExperienceChange?: (next: ExperienceState) => void
  transfers?: readonly TransferRecord[]
  onTransfersChange?: (next: readonly TransferRecord[]) => void
}
export default function EquationLab({english, experience, onExperienceChange, transfers, onTransfersChange}: Props) {
  const ix=english?0:1
  const say=(a:string,b:string)=>english?a:b
  const [question,setQuestion]=useState(start)
  const [history,setHistory]=useState<Entry[]>(()=>[first(start)])
  const [n,setN]=useState(0)
  const [op,setOp]=useState<Op>('subtract')
  const [amount,setAmount]=useState('')
  const [next,setNext]=useState('')
  const [tip,setTip]=useState<Tip|null>(null)
  const [level,setLevel]=useState(0)
  const [special,setSpecial]=useState(false)
  const current=history[history.length-1]
  const p=current.pair
  const done=finished(p)||special
  const move=hint(p)
  const needs=op!=='swap'&&op!=='simplify'
  const dirty=question.trim()!==history[0].text
  function clear() {
    setAmount(''); setNext(''); setTip(null); setLevel(0); setSpecial(false)
  }
  function load(text:string) {
    try {
      const entry=first(text.trim())
      setHistory([entry]); setQuestion(entry.text); clear(); setOp('subtract')
    } catch { setTip('invalid') }
  }
  function submit() {
    let pair: Pair
    try { pair=parse(next) } catch { setTip('invalid'); return }
    try {
      const status=check(p,op,amount,pair)
      if(status!=='ok') { setTip(status);return }
      if(op==='simplify' && next.replace(/\s/g,'')===current.text.replace(/\s/g,'')) {setTip('unchanged');return}
      setHistory([...history,{pair,text:next.trim(),op,amount:needs?amount:''}])
      clear(); setTip('ok')
    } catch { setTip('factor') }
  }
  return <section className="owl-lab">
    <p className="eyebrow">CLASS 8 · ALGEBRA</p>
    <h1>{say('Solve your own equation','Apni equation solve karo')}</h1>
    <form onSubmit={e=>{e.preventDefault();load(question)}}>
      <label>{say('Your equation','Tumhari equation')}<input maxLength={160} value={question} onChange={e=>{setQuestion(e.target.value);setTip(null)}}/></label>
      <button className="go">{say('Start','Shuru karo')}</button>
      <button type="button" onClick={()=>{load(generate(n));setN(n+1)}}>{say('New question','Naya sawaal')}</button>
    </form>
    {dirty && <p role="status">{tip==='invalid'?tips.invalid[ix]:say('Press Start to use this equation.','Nayi equation ke liye Start dabao.')}</p>}
    {!dirty && <OwlTutor english={english} equation={current.text} feedback={tip && tip !== "ok" ? tips[tip][ix] : undefined} experience={experience} onExperienceChange={onExperienceChange} transfers={transfers} onTransfersChange={onTransfersChange} />}
      {!dirty && <div className="owl-columns">
      <div className="owl-panel">
        <strong>{say('Your working','Tumhare steps')}</strong>
        <ol>{history.map((item,i)=><li key={i}>{item.op && <small>{operations[item.op][ix]} {item.amount}</small>}<div>{item.text}</div></li>)}</ol>
        {history.length>1 && <button onClick={()=>{setHistory(history.slice(0,-1));clear()}}>{say('Undo last step','Pichhla step hatao')}</button>}
      </div>
      <div className="owl-panel">
      {done ? <div role="status">
        <h2>{special?(solution(p)==='all'?say('All real numbers','Har real number'):say('No solution','Koi solution nahi')):say('Solution verified','Solution sahi hai')}</h2>
        <p>{say('Check against the original equation','Original equation mein check karo')}</p>
        <strong>{proof(history[0].pair)}</strong>
        <p><button onClick={()=>{load(generate(n));setN(n+1)}}>{say('Try another','Agla sawaal')}</button></p>
      </div>:<>
        <h2>{say('What changes on both sides?','Dono taraf kya badlega?')}</h2>
        <form onSubmit={e=>{e.preventDefault();submit()}}>
          <select aria-label="Operation" value={op} onChange={e=>{setOp(e.target.value as Op);setAmount('');setTip(null)}}>
            {Object.entries(operations).map(([key,label])=><option key={key} value={key}>{label[ix]}</option>)}
          </select>
          {needs && <input aria-label="Amount" required maxLength={100} value={amount} placeholder="3, x, 1/2" onChange={e=>{setAmount(e.target.value);setTip(null)}}/>}
          <label>{say('Resulting equation','Nayi equation')}<input required value={next} maxLength={160} onChange={e=>{setNext(e.target.value);setTip(null)}}/></label>
          <button className="go">{say('Check step','Step check karo')}</button>
          <button type="button" disabled={level===2} onClick={()=>setLevel(level+1)}>{level?say('Show next step','Step dikhao'):say('Hint','Hint lo')}</button>
        </form>
        <p role="status">{tip && tips[tip][ix]}</p>
        {level>0 && <p className="owl-hint">{move ? operations[move[0]][ix]+' '+move[1] : tips.retry[ix]}
          {level===2 && <strong>{move?show(apply(p,...move)):show(p)}</strong>}</p>}
        <details><summary>{say('Does x cancel out?','Kya x cancel ho gaya?')}</summary>
          {(['none','all'] as const).map(key=><button key={key} onClick={()=>{if(solution(p)===key)setSpecial(true);else setTip('retry')}}>
            {key==='none'?say('No solution','Koi solution nahi'):say('All real numbers','Har real number')}</button>)}
        </details>
      </>}
      </div>
    </div>}
  </section>
}
