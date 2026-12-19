import type {Topic} from './owl-intents'
type Counts = {first:number; retry:number; reveal:number; missed:number}
const key='learnowl:practice:v5'
export function getCounts(topic:Topic):Counts {
  try {
    const record=JSON.parse(sessionStorage.getItem(key+topic)??'null')
    if(record && ['first','retry','reveal','missed'].every(k=>Number.isSafeInteger(record[k])&&record[k]>=0))return record
  }catch{ /* Session storage may be disabled. */ }
  return {first:0,retry:0,reveal:0,missed:0}
}
export function count(topic:Topic,kind:keyof Counts){
  const next=getCounts(topic)
  next[kind]++
  try{sessionStorage.setItem(key+topic,JSON.stringify(next))}catch{return null}
  return next
}
export function clearCounts(topics:Topic[]){
  try{for(const topic of topics)sessionStorage.removeItem(key+topic)}catch{return}
}
