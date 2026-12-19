import {parse,solution} from './algebra'
import type {Topic} from './owl-intents'
export function transfer(topic:Topic,params:string,en:boolean){
 if(!/^[2-9] [1-9] [2-9] [+-]$/.test(params))throw Error('Invalid challenge')
 const [a,b,x]=params.split(' ').map(Number)
 const sign=params.endsWith('-')?'-':'+'
 const offset=sign==='-'?-b:b
 let equation=a+'x '+sign+' '+b+' = '+(a*x+offset)
 let clue=en?'Undo the constant first.':'Pehle constant hatao.'
 if(topic==='divide'||topic==='variable'){
   equation=a+'x = '+a*x
   clue=en?'Divide by the coefficient.':'Coefficient se divide karo.'
 }else if(topic==='brackets'){
   equation=a+'(x '+sign+' '+b+') = '+(a*(x+offset))
   clue=en?'Divide both sides by the outer factor first.':'Pehle dono sides ko bracket ke bahar wale factor se divide karo.'
 }else if(topic==='fraction'){
   equation='(x '+sign+' '+b+')/'+a+' = '+(x+offset)+'/'+a
   clue=en?'Clear the common denominator.':'Common denominator hatao.'
 }else if(topic==='next'||topic==='verify'||topic==='solution'){
   equation=a+'x '+sign+' '+b+' = x + ('+((a-1)*x+offset)+')'
   clue=en?'Subtract x from both sides.':'Dono taraf se x ghatao.'
 }
 const answer=solution(parse(equation))
 if(answer!==String(x))throw Error('Independent check failed')
 return {task:equation+'   →   x = ?',clue,answer,choices:[] as string[]}
}
