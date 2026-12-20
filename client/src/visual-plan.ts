import {apply,check,finished,hint,parse,proof,show,solution,type Pair,type Op} from './algebra'

export type Scene={
  title:string
  line:string
  narration:string
  pair:Pair
  move?:[Op,string]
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
