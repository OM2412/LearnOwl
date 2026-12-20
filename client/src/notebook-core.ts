import {parse,solution,show,apply,check,type Op} from './algebra'
export type NoteLine={equation:string;op:string;amount:string;uncertain?:boolean}
export function inspect(lines:NoteLine[],en:boolean){
 const say=(a:string,b:string)=>en?a:b
 const results:{message:string;status:'start'|'same'|'verified'|'wrong'|'unclear';base?:string}[]=[]
 let prior:string|undefined
 let stopped=false
 for(const [i,line] of lines.entries()){
  try{
   const parsed=parse(line.equation)
   if(stopped){results.push({status:'unclear',message:say('Resolve the earlier line first.','Pehle pichhli line check karo.')});continue}
   if(!prior){prior=show(parsed);results.push({status:'start',message:say('Starting equation','Shuru ki equation'),base:prior});continue}
   const base=prior
   const old=parse(base)
   if(line.op==='unknown'){
    if(solution(old)!==solution(parsed)){
     results.push({status:'wrong',base,message:say('The solution set changes here. Check the arithmetic or missing operation.','Yahan solution badal raha hai. Calculation ya missing operation check karo.')});stopped=true
    }else{
     results.push({status:'same',base,message:say('Same solution set. Add the operation to verify this reasoning.','Solution same hai. Reasoning check karne ke liye operation bhi do.')})
     prior=show(parsed)
    }
   }else{
    const permitted=['add','subtract','multiply','divide','swap','simplify']
    if(!permitted.includes(line.op))throw Error()
    const op=line.op as Op
    apply(old,op,line.amount)
    const status=check(old,op,line.amount,parsed)
    if(status==='ok'||(op==='simplify'&&show(old)===show(parsed))){
     prior=show(parsed)
     results.push({status:'verified',base,message:say('Operation and both sides verified.','Operation aur dono sides verified hain.')})
    }else{
     results.push({status:'wrong',base,message:status==='different'?say('Same solution, but the stated operation produces a different equation.','Solution same hai, par is operation se alag equation banti hai.'):
      status==='unchanged'?say('This operation makes no progress.','Is operation se equation nahi badli.'):
      say('Recalculate the stated operation on both sides.','Dono taraf is operation ki calculation phir se karo.')});stopped=true
    }
   }
  }catch{
   results.push({status:'unclear',message:say('Unreadable or unsupported line or operation. Edit it before continuing.','Line ya operation clear nahi hai. Pehle edit karo.')});stopped=true
  }
  if(i===0&&results[0].status!=='start')stopped=true
 }
 return results
}
