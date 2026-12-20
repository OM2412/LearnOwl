import {apply,check,parse,show,type Op} from './algebra'
import type {Reply} from './owl-dialogue'

export function notebookFeedback(source:string,submitted:string,operation:string,amount:string,en:boolean):Reply|null{
 const say=(a:string,b:string)=>en?a:b
 try{
  const current=parse(source)
  const student=parse(submitted)
  const rows=[
   {label:say('Before this step','Is step se pehle'),math:source},
   {label:say('Your written line','Tumhari likhi line'),math:submitted}
  ]
  const known=['add','subtract','multiply','divide','swap','simplify'].includes(operation)
  if(known){
   const op=operation as Op
   const expected=apply(current,op,amount)
   const status=check(current,op,amount,student)
   if(status==='ok'||status==='unchanged')return null
   return {topic:op==='divide'?'divide':'balance',quiz:false,visual:false,
    text:say('The stated operation gives the corrected equation below. Compare each side with your written line, then try the next step yourself.','Bataya hua operation lagane par neeche wali equation milti hai. Apni line se dono sides compare karo, phir agla step khud try karo.'),
    rows:[...rows,{label:say('Result of your operation','Is operation ka sahi result'),math:show(expected)}]}
  }
  const sameRight=current.right.x===student.right.x&&current.right.constant===student.right.constant&&current.right.denominator===student.right.denominator
  const sameCoefficient=current.left.x*student.left.denominator===student.left.x*current.left.denominator
  const sameConstant=current.left.constant*student.left.denominator===student.left.constant*current.left.denominator
  if(source.includes('(')&&sameRight&&sameCoefficient&&!sameConstant){
   return {topic:'brackets',quiz:false,visual:false,
    text:say('To expand these brackets, multiply the outside factor by every term inside, including its sign. Your x coefficient matches, but the constant term differs. Compare the correct expansion below. What should you do to both sides next?','Bracket kholte waqt bahar wale factor ko andar ke har term se multiply karo, sign ke saath. Tumhara x ka coefficient match karta hai, par constant alag hai. Neeche sahi expansion compare karo. Ab dono taraf kya karoge?'),
    rows:[...rows,{label:say('Correct simplified equation','Sahi simplified equation'),math:show(current)}]}
  }
  return null
 }catch{return null}
}
