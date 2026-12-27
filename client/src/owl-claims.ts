import {apply,check,parse,show,solution,type Op,type Pair} from './algebra'

const words:Record<string,string>={
  one:'1',two:'2',three:'3',four:'4',five:'5',six:'6',seven:'7',eight:'8',nine:'9',ten:'10',zero:'0',
  ek:'1',do:'2',teen:'3',chaar:'4',paanch:'5',एक:'1',दो:'2',तीन:'3',चार:'4',पांच:'5',दोनों:'both',एक्स:'x'
}
const names:Record<string,Op>={
  add:'add',added:'add',plus:'add',joda:'add','जोड़ा':'add',subtract:'subtract',subtracted:'subtract',removed:'subtract',minus:'subtract',ghataya:'subtract','घटाया':'subtract',
  divide:'divide',divided:'divide',bhaag:'divide',bhag:'divide','भाग':'divide',multiply:'multiply',multiplied:'multiply',guna:'multiply','गुणा':'multiply'
}

function normalizeClaimText(raw:string) {
  return raw.toLowerCase().replace(/[०-९]/g,d=>String(d.charCodeAt(0)-2406))
    .replace(/[−–]/g,'-').replace(/[.।!?]+$/,'').trim().split(/\s+/).map(w=>Object.hasOwn(words,w)?words[w]:w).join(' ')
}

export function readClaim(raw:string) {
  const s=normalizeClaimText(raw)
  const a=/^(?:(?:i|we) )?(add|added|subtract|subtracted|removed) (.+?) (?:on|from|to) (?:both sides|each side)$/.exec(s)
  const b=/^(?:(?:i|we) )?(divide|divided|multiply|multiplied) (?:both sides|each side) by (.+)$/.exec(s)
  const c=/^(?:maine |मैंने )?(?:dono|both) (?:side|sides|taraf|तरफ|ओर) (?:se |ko |par |से |को )?(.+?) (?:se |से )?(ghataya|joda|minus|plus|divide|multiply|bhaag|bhag|guna|घटाया|जोड़ा|भाग|गुणा)(?: kiya| diya| दिया| किया)?$/.exec(s)
  const op=a?.[1]??b?.[1]??c?.[2]
  const amount=a?.[2]??b?.[2]??c?.[1]
  if (!op || !amount || !/^[0-9x+*/(). -]{1,80}$/.test(amount))return null
  return {op:names[op],amount}
}

export type OneSidedClaim = { side: 'left' | 'right' | 'one'; op: Op; amount: string }

export function readOneSidedClaim(raw:string): OneSidedClaim | null {
  const s=normalizeClaimText(raw)
  const a=/^(?:(?:i|we) )?(add|added|subtract|subtracted|removed|minus|plus) (.+?) (?:on|from|to) (?:only )?(?:the )?(left|right|one) side$/.exec(s)
  const b=/^(?:(?:i|we) )?(divide|divided|multiply|multiplied) (?:only )?(?:the )?(left|right|one) side by (.+)$/.exec(s)
  const c=/^(?:maine |मैंने )?(?:sirf |bas |सिर्फ |केवल )?(left|right|1|ek|एक|बाएं|दाएं) (?:side|taraf|तरफ|ओर) (?:se |ko |par |pe |से |को )?(.+?) (?:se |से )?(ghataya|joda|minus|plus|divide|multiply|bhaag|bhag|guna|घटाया|जोड़ा|भाग|गुणा)(?: kiya| diya| दिया| किया)?$/.exec(s)
  const op=a?.[1]??b?.[1]??c?.[3]
  const rawSide=a?.[3]??b?.[2]??c?.[1]
  const amount=a?.[2]??b?.[3]??c?.[2]
  if (!op || !rawSide || !amount || !/^[0-9x+*/(). -]{1,80}$/.test(amount))return null
  const side: OneSidedClaim['side'] =
    rawSide==='left'||rawSide==='बाएं' ? 'left' :
    rawSide==='right'||rawSide==='दाएं' ? 'right' : 'one'
  return { side, op: names[op], amount }
}
export function auditClaim(question:string,p:Pair,en:boolean) {
  const say=(a:string,b:string)=>en?a:b
  const pieces=question.split(/\s*(?:,|→|->|=>|\bgot\b|\bmila\b)\s*/i)
  if(pieces.length>2 || (pieces.length===2 && !pieces[1]))return null
  const claim=readClaim(pieces[0])
  if(!claim)return null
  const {op,amount}=claim
  const topic=op==='divide'||op==='multiply'?'divide' as const:'balance' as const
  const base={topic,visual:false}
  try{
    const result=apply(p,op,amount)
    if(solution(p)!==solution(result))throw Error()
    const rows=[{label:say('Start','Shuruaat'),math:show(p)},{label:say('Expected result','Is operation ka result'),math:show(result)}]
    if(!pieces[1])return {...base,rows,text:say('Here is what that operation does to both sides. Compare it with your working.','Dono taraf ye operation lagane par yeh milta hai. Apne step se compare karo.'),quiz:true}
    const status=check(p,op,amount,parse(pieces[1]))
    const feedback={
      ok:say('Your operation matches both sides of the new equation.','Tumhara operation dono sides se match karta hai.'),
      left:say('The right side matches. Recalculate the left side.','Right side sahi hai. Left phir se calculate karo.'),
      right:say('The left side matches. Recalculate the right side.','Left side sahi hai. Right phir se calculate karo.'),
      both:say('Recheck the calculation on each side.','Dono sides ki calculation dobara dekho.'),
      unchanged:say('That operation leaves the equation unchanged.','Equation wahi hai. Doosra operation try karo.'),
      different:say('The solution agrees, but that single operation gives a different equation.','Solution same hai, par is ek operation se alag equation milti hai.')
    }
    return {...base,text:feedback[status],rows,quiz:status==='ok'}
  }catch{
    return {...base,text:say('Check the expression. Scaling both sides requires a nonzero constant. Try “divide both sides by 2”.','Expression check karo. Divide ya multiply ke liye nonzero constant lo. Jaise “dono taraf 2 se divide kiya”.'),rows:[],quiz:false}
  }
}
