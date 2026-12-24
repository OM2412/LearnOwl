import {useRef,useState} from 'react'
import {readStudent,saveStudent,removeStudent,type StudentProfileData} from './student-profile'
import './student-profile.css'
export default function StudentProfile({onLanguageChange}:{onLanguageChange:(language:'english'|'hinglish')=>void}){
 const [profile,setProfile]=useState(readStudent)
 const [name,setName]=useState(profile?.name??'')
 const [language,setLanguage]=useState<StudentProfileData['language']>(profile?.language??'hinglish')
 const [message,setMessage]=useState('')
 const modal=useRef<HTMLDialogElement>(null)
 function open(){setName(profile?.name??'');setLanguage(profile?.language??'hinglish');setMessage('');modal.current?.showModal()}
 function save(){
  const clean=Array.from(name.trim()).filter(character => {
    const code = character.charCodeAt(0)
    return code >= 32 && code !== 127
  }).join('')
  if(!clean){setMessage('Enter a nickname, or close to continue as a guest.');return}
  const value:StudentProfileData={name:clean,grade:'8',language}
  try{saveStudent(value);setProfile(value);onLanguageChange(language);modal.current?.close()}
  catch{setMessage('Your browser could not save this profile. You can continue as a guest.')}
 }
 return <div className="student-profile">
  <button type="button" onClick={open}>{profile?'Hi, '+profile.name:'Student profile'}</button>
  <dialog ref={modal} aria-labelledby="student-profile-title">
   <form onSubmit={e=>{e.preventDefault();save()}}>
    <div className="student-profile-head"><h2 id="student-profile-title">Your learning profile</h2><button type="button" onClick={()=>modal.current?.close()} aria-label="Close profile">×</button></div>
    <p>Optional. Saved only in this browser. No account needed to try a lesson.</p>
    <label>Nickname<input autoComplete="nickname" value={name} maxLength={40} onChange={e=>setName(e.target.value)} placeholder="What should we call you?"/></label>
    <label>Class<select defaultValue="8"><option value="8">Class 8</option></select></label>
    <small>Current lessons cover Class 8 linear equations.</small>
    <label>Preferred language<select value={language} onChange={e=>setLanguage(e.target.value as StudentProfileData['language'])}><option value="hinglish">Hindi / Hinglish</option><option value="english">English</option></select></label>
    <div role="status">{message}</div>
    <div className="student-profile-actions"><button type="submit">Save profile</button><button type="button" onClick={()=>modal.current?.close()}>Continue learning</button></div>
    {profile&&<button className="student-profile-delete" type="button" onClick={()=>{try{removeStudent();setProfile(null);setName('');setMessage('Profile removed from this browser.')}catch{setMessage('Could not remove the saved profile.')}}}>Remove saved profile</button>}
   </form>
  </dialog>
 </div>
}
