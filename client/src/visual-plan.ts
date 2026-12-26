import {apply,check,finished,hint,parse,proof,show,solution,type Pair,type Op} from './algebra'
import {readOneSidedClaim} from './owl-claims'

export type BalanceVisualState =
  | 'equal'
  | 'unbalanced-left'
  | 'unbalanced-right'
  | 'restored'

export type Scene={
  title:string
  line:string
  narration:string
  pair:Pair
  move?:[Op,string]
  moveSide?:'both'|'left'|'right'
  balanceState?:BalanceVisualState
  highlightSide?:'left'|'right'
  actionBadge?:string
  prompt?:string
  ariaDescription?:string
  pause?:boolean
  final?:boolean
}
export function lcm(a:bigint,b:bigint){
  let x=a,y=b
  while(y)[x,y]=[y,x%y]
  return a/x*b
}
export function plan(raw:string,en:boolean,onlyHint=false):Scene[]{
  const t=(a:string,b:string)=>en?a:b
  const start=parse(raw)
  const answer=solution(start)
  let pair=start
  const scenes:Scene[]=[]
  const add=(title:string,narration:string,line=show(pair))=>{
    scenes.push({pair,title,narration,line})
  }
  add(t('Read the equation','Equation dekho'),t('Every x stands for the same number. Compare the two sides.','Har x ki value ek hi hai. Dono taraf ke terms dekho.'),raw)
  if(show(pair).replaceAll(' ','')!==raw.replace(/\s/g,'')){
    if(onlyHint){
      add(t('Look for like terms','Same terms dekho'),t('Simplify each side first. Which terms can you combine?','Pehle har side simplify karo. Kaun se terms jod sakte ho?'),raw)
      return scenes
    }
    add(t('Simplify','Simplify karo'),t('Expand products and collect like terms on each side.','Brackets kholo aur har side ke same terms jodo.'))
  }
  for(let i=0;i<8&&!finished(pair);i++){
    const d=lcm(pair.left.denominator,pair.right.denominator)
    const move:[Op,string]|null=d>1n?['multiply',String(d)]:hint(pair)
    if(!move)break
    const [op,v]=move
    const term='('+v+')'
    const labels={
      multiply:t('Clear fractions','Fractions hatao'),divide:t('Isolate x','x ko akela karo'),
      subtract:t('Subtract from both sides','Dono taraf se ghatao'),add:t('Add to both sides','Dono taraf jodo'),
      swap:t('Exchange sides','Sides badlo'),simplify:'Simplify'
    }
    const notes={
      multiply:t('Multiply every term by '+v+' to clear the denominators.','Denominator hatane ke liye har term ko '+v+' se multiply karo.'),
      divide:t('Divide both sides by '+term+' to make the coefficient of x equal to one.','Dono taraf '+term+' se divide karo taaki x ka coefficient ek ho.'),
      subtract:t('Subtract '+term+' from both sides. Doing the same thing keeps them equal.','Dono taraf se '+term+' ghatao. Isse barabari bani rahegi.'),
      add:t('Add '+term+' on each side to cancel the negative term.','Negative term hatane ke liye dono taraf '+term+' jodo.'),
      swap:t('Read the equality from right to left to put x on the left.','Equation ko ulta padho taaki x left mein aaye.'),simplify:'Simplify'
    }
    scenes.push({pair,title:labels[op],line:show(pair),narration:notes[op],move,pause:true})
    if(onlyHint)return scenes
    const next=apply(pair,op,v)
    if(check(pair,op,v,next)!=='ok'||solution(next)!==answer)throw Error('Verification failed')
    pair=next
    add(t('After the operation','Ab dekho'),t('Compare the new terms on each side.','Ab dono taraf ke terms dekho.'))
  }
  if(onlyHint)return scenes
  if(!finished(pair)&&answer!=='none'&&answer!=='all')throw Error('Incomplete solution')
  const message=answer==='all'?t('Both sides agree for every real x.','Har real x par dono sides barabar hain.'):
    answer==='none'?t('The constants disagree. No value of x works.','Constants alag hain. Koi bhi x kaam nahi karega.'):
    t('Substitute the value into the starting equation. Both sides agree.','Shuru ki equation mein value rakho. Dono sides match karti hain.')
  scenes.push({pair,title:t('Verify','Jaanch'),narration:message,line:proof(start),final:true})
  return scenes
}
export function grouping(scene:Scene){
  const {left:l,right:r}=scene.pair
  if(scene.move?.[0]!=='divide'||l.denominator!==1n||r.denominator!==1n||l.constant||r.x||
    l.x<2n||l.x>6n||r.constant<=0n||r.constant>24n||r.constant%l.x)return null
  return {groups:Number(l.x),each:Number(r.constant/l.x)}
}

type SideLinear = Pair['left']

function sameSide(a:SideLinear,b:SideLinear):boolean{
  return a.x===b.x&&a.constant===b.constant&&a.denominator===b.denominator
}

function describeSideTokens(side:SideLinear,en:boolean):string{
  const parts:string[]=[]
  if(side.x!==0n){
    const absX=side.x<0n?-side.x:side.x
    const sign=side.x<0n?(en?'negative ':'minus '):''
    parts.push(sign+String(absX)+(en?(absX===1n?' x box':' x boxes'):' x box'))
  }
  if(side.constant!==0n||parts.length===0){
    const absC=side.constant<0n?-side.constant:side.constant
    const sign=side.constant<0n?(en?'negative ':'minus '):''
    parts.push(sign+String(absC)+(en?(absC===1n?' unit':' units'):' unit'))
  }
  return parts.join(en?' and ':' aur ')
}

function formatLinearSide(side:SideLinear):string{
  return show({left:side,right:{x:0n,constant:0n,denominator:1n}}).split(' = ')[0]
}

function inferOneSidedMove(before:SideLinear,after:SideLinear):[Op,string]|null{
  if(before.denominator!==1n||after.denominator!==1n)return null
  if(before.x===after.x&&before.constant!==after.constant){
    const delta=after.constant-before.constant
    return delta<0n?['subtract',String(-delta)]:['add',String(delta)]
  }
  if(before.constant===0n&&after.constant===0n&&before.x!==0n&&after.x!==0n){
    if(before.x%after.x===0n){
      const factor=before.x/after.x
      if(factor>1n)return ['divide',String(factor)]
    }
  }
  if(before.constant===after.constant&&before.x!==after.x){
    const delta=after.x-before.x
    const mag=delta<0n?-delta:delta
    const term=mag===1n?'x':String(mag)+'x'
    return delta<0n?['subtract',term]:['add',term]
  }
  return null
}

function extractAttemptPair(original:Pair,rawAttempt:string):Pair|null{
  const trimmed=rawAttempt.trim()
  if(!trimmed)return null
  const normalized=trimmed
    .replace(/[−–]/g,'-')
    .replace(/[×·]/g,'*')
    .replace(/÷/g,'/')
    .replace(/[०-९]/g,d=>String(d.charCodeAt(0)-2406))
  const parts=normalized.split(/\s*(?:,|→|->|=>|\bgot\b|\bmila\b)\s*/i)

  if(parts.length===2&&parts[1]){
    try{return parse(parts[1])}catch{return null}
  }
  if(parts.length===1&&normalized.includes('=')){
    const cleaned=normalized
      .replace(/^(?:is |kya |check |my step is )/i,'')
      .replace(/(?: correct| sahi hai)?[?？]$/i,'')
      .trim()
    try{return parse(cleaned)}catch{return null}
  }
  const oneSided=readOneSidedClaim(parts[0])
  if(oneSided){
    try{
      const both=apply(original,oneSided.op,oneSided.amount)
      return oneSided.side==='right'
        ?{left:original.left,right:both.right}
        :{left:both.left,right:original.right}
    }catch{return null}
  }
  return null
}

function describeOperationPhrase(op:Op,amount:string,en:boolean):string{
  if(op==='subtract')return en?`Subtract ${amount} from both sides`:`Dono taraf se ${amount} ghatao`
  if(op==='add')return en?`Add ${amount} to both sides`:`Dono taraf ${amount} jodo`
  if(op==='divide')return en?`Divide both sides by ${amount}`:`Dono taraf ${amount} se divide karo`
  if(op==='multiply')return en?`Multiply both sides by ${amount}`:`Dono taraf ${amount} se multiply karo`
  return en?'Apply the same step to both sides':'Dono taraf wahi step lagao'
}

export function planUnbalancedBalance(
  originalEquation:string,
  attemptedInput:string,
  en:boolean,
):Scene[]|null{
  const t=(a:string,b:string)=>en?a:b
  let original:Pair
  try{original=parse(originalEquation)}catch{return null}

  // Only render integer-coefficient unique-solution equations on the unit-block balance.
  const sol=solution(original)
  if(sol==='all'||sol==='none')return null
  if(original.left.denominator!==1n||original.right.denominator!==1n)return null
  if(originalEquation.includes('/'))return null

  const attempted=extractAttemptPair(original,attemptedInput)
  if(!attempted)return null
  if(attempted.left.denominator!==1n||attempted.right.denominator!==1n)return null
  if(solution(attempted)===sol)return null

  const leftUnchanged=sameSide(original.left,attempted.left)
  const rightUnchanged=sameSide(original.right,attempted.right)
  // Must be strictly a one-sided transformation (never force balance metaphor onto arithmetic slips).
  if(leftUnchanged===rightUnchanged)return null

  const changedSide:'left'|'right'=leftUnchanged?'right':'left'
  const unchangedSide:'left'|'right'=changedSide==='left'?'right':'left'
  const move=inferOneSidedMove(original[changedSide],attempted[changedSide])
  if(!move)return null

  const [op,amount]=move
  let corrected:Pair
  try{
    corrected=apply(original,op,amount)
    if(check(original,op,amount,corrected)!=='ok'||solution(corrected)!==sol){
      return null
    }
  }catch{return null}

  const origText=show(original)
  const attemptLeftText=formatLinearSide(attempted.left)
  const attemptRightText=formatLinearSide(attempted.right)
  const attemptBrokenLine=`${attemptLeftText} ≠ ${attemptRightText}`
  const balanceTilt:BalanceVisualState=
    changedSide==='left'?'unbalanced-left':'unbalanced-right'
  const changedSideLabel=changedSide==='left'?t('left side','left side'):t('right side','right side')
  const unchangedSideLabel=unchangedSide==='left'?t('left side','left side'):t('right side','right side')
  const unchangedText=formatLinearSide(original[unchangedSide])

  const verbPast=
    op==='subtract'?t(`removed ${amount} from`,`se ${amount} hataya`):
    op==='add'?t(`added ${amount} to`,`mein ${amount} joda`):
    t(`divided by ${amount} on`,`ko ${amount} se divide kiya`)

  // Scene A — Original balance
  const sceneA:Scene={
    title:t('Original balance','Shuru ka balance'),
    line:origText,
    pair:original,
    balanceState:'equal',
    narration:t(
      `Start with ${origText}. Left has ${describeSideTokens(original.left,true)} and right has ${describeSideTokens(original.right,true)}. Both sides are equal.`,
      `${origText} se shuru karo. Left par ${describeSideTokens(original.left,false)} aur right par ${describeSideTokens(original.right,false)} hain. Dono sides barabar hain.`,
    ),
    ariaDescription:t(
      `Level balance for ${origText}. Left side: ${describeSideTokens(original.left,true)}. Right side: ${describeSideTokens(original.right,true)}. Equality holds.`,
      `${origText} ka barabar balance. Left: ${describeSideTokens(original.left,false)}. Right: ${describeSideTokens(original.right,false)}.`,
    ),
  }

  // Scene B — Student's attempted one-sided operation
  const sceneB:Scene={
    title:t('One-sided step','Sirf ek side ka step'),
    line:attemptBrokenLine,
    pair:original,
    move,
    moveSide:changedSide,
    balanceState:balanceTilt,
    narration:t(
      `Your step ${verbPast} the ${changedSideLabel} only, leaving the ${unchangedSideLabel} unchanged at ${unchangedText}. Equality is no longer preserved.`,
      `Tumhare step mein sirf ${changedSideLabel} ${verbPast}, jabki ${unchangedSideLabel} wahi ${unchangedText} raha. Ab barabari nahi bachi.`,
    ),
    ariaDescription:t(
      `Unbalanced step: operation ${op} ${amount} applied only to the ${changedSideLabel}. The ${unchangedSideLabel} remains ${unchangedText}. Equality is not preserved.`,
      `Asantulit step: ${op} ${amount} sirf ${changedSideLabel} par laga, ${unchangedSideLabel} ${unchangedText} hi raha.`,
    ),
  }

  // Scene C — Misconception explanation (unbalanced scale + highlight unchanged side + guiding question)
  const sceneC:Scene={
    title:t('Balance is tilted','Balance bigad gaya'),
    line:attemptBrokenLine,
    pair:attempted,
    balanceState:balanceTilt,
    highlightSide:unchangedSide,
    pause:true,
    prompt:t(
      'What should happen to the other side to keep the equation equal?',
      'Equation ko barabar rakhne ke liye doosri taraf kya karna hoga?',
    ),
    narration:t(
      `Now the ${changedSideLabel} changed, while the highlighted ${unchangedSideLabel} stayed ${unchangedText}. Because only one side changed, the equation is unbalanced.`,
      `Ab ${changedSideLabel} badal gayi, par highlighted ${unchangedSideLabel} abhi bhi ${unchangedText} hai. Sirf ek side badalne se balance bigad gaya.`,
    ),
    ariaDescription:t(
      `Tilted balance showing ${attemptBrokenLine}. The unchanged ${unchangedSideLabel} (${unchangedText}) is highlighted because equality is broken.`,
      `Jhuka hua balance: ${attemptBrokenLine}. Bina badla hua ${unchangedSideLabel} (${unchangedText}) highlighted hai.`,
    ),
  }

  // Scene D — Progressive correction (restore equality WITHOUT revealing the final solved x value!)
  const opBadge=describeOperationPhrase(op,amount,en)
  const revealsFinal=finished(corrected)
  const signSymbol:Record<Op,string>={add:'+',subtract:'−',divide:'÷',multiply:'×',swap:'⇄',simplify:''}
  const setupLine=`(${formatLinearSide(original.left)}) ${signSymbol[op]} ${amount} = (${formatLinearSide(original.right)}) ${signSymbol[op]} ${amount}`

  const sceneD:Scene=revealsFinal
    ?{
        title:t('Restore equality','Barabari wapas lao'),
        line:setupLine,
        pair:original,
        move,
        moveSide:'both',
        balanceState:'restored',
        actionBadge:opBadge,
        pause:true,
        prompt:t(
          'Apply this same operation to both sides. What equation do you get?',
          'Dono sides par yahi operation lagao. Kaunsi equation milegi?',
        ),
        narration:t(
          `${opBadge} so both sides stay equal. Simplify both sides to find x yourself.`,
          `${opBadge} taaki dono sides barabar rahein. Ab dono sides simplify karke x khud nikalo.`,
        ),
        ariaDescription:t(
          `Restored balance setup: ${setupLine}. Apply the operation to both sides to find x.`,
          `Barabari wapas laane ka setup: ${setupLine}.`,
        ),
      }
    :{
        title:t('Equality restored','Barabari wapas aa gayi'),
        line:show(corrected),
        pair:corrected,
        balanceState:'restored',
        actionBadge:opBadge,
        pause:true,
        prompt:t(
          `Now ${show(corrected)} is balanced again. How will you find the value of one x?`,
          `Ab ${show(corrected)} phir se barabar hai. Ek x ki value kaise nikaloge?`,
        ),
        narration:t(
          `${opBadge}. That restores equality and gives ${show(corrected)}. How will you find the value of one x box next?`,
          `${opBadge}. Isse barabari wapas aa gayi aur ${show(corrected)} mila. Ab ek x box ki value kaise nikaloge?`,
        ),
        ariaDescription:t(
          `Level balance restored after ${opBadge}: ${show(corrected)}. Next step left for the student.`,
          `${opBadge} ke baad barabar balance: ${show(corrected)}.`,
        ),
      }

  return [sceneA,sceneB,sceneC,sceneD]
}

export function canPlanUnbalancedBalance(
  originalEquation:string,
  attemptedInput:string,
):boolean{
  return planUnbalancedBalance(originalEquation,attemptedInput,true)!==null
}
