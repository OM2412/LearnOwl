export type StudentProfileData={name:string;grade:'8';language:'english'|'hinglish'}
const key='learnowl-student-v1'
export function readStudent():StudentProfileData|null{
 try{
  const v:unknown=JSON.parse(localStorage.getItem(key)||'null')
  if(!v||typeof v!=='object')return null
  const p=v as Record<string,unknown>
  if(typeof p.name!=='string'||!p.name.trim()||p.name.length>40||p.grade!=='8'||!['english','hinglish'].includes(String(p.language)))return null
  return {name:p.name.trim(),grade:'8',language:p.language as StudentProfileData['language']}
 }catch{return null}
}
export function preferredLanguage(){return readStudent()?.language??'hinglish'}
export function saveStudent(value:StudentProfileData){localStorage.setItem(key,JSON.stringify(value))}
export function removeStudent(){localStorage.removeItem(key)}
