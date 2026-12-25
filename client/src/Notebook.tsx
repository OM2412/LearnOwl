import {useEffect,useRef,useState} from 'react'
import {parse} from './algebra'
import {ApiError,canRequestImageRead,requestImageRead} from './api'
import {inspect,type NoteLine} from './notebook-core'
import './notebook.css'

const MAX_DATA_URL_CHARS=2_400_000

type Props={en:boolean;vision?:boolean;onUse:(equation:string,question:string,claim:string,submitted:string,operation:string,amount:string)=>void}
const blank=():NoteLine=>({equation:'',op:'unknown',amount:''})
export default function Notebook({en,vision=false,onUse}:Props){
 const [photo,setPhoto]=useState('')
 const [crop,setCrop]=useState({left:0,top:0,right:100,bottom:100})
 const [lines,setLines]=useState<NoteLine[]>([blank()])
 const [notice,setNotice]=useState('')
 const [checked,setChecked]=useState(false)
 const [confirmed,setConfirmed]=useState(false)
 const [consent,setConsent]=useState(false)
 const [busy,setBusy]=useState(false)
 const [selection,setSelection]=useState(0)
 const [question,setQuestion]=useState('')
 const generation=useRef(0)
 const controller=useRef<AbortController|null>(null)
 const image=useRef<HTMLImageElement|null>(null)
 const say=(a:string,b:string)=>en?a:b
 useEffect(()=>()=>{generation.current++;controller.current?.abort();controller.current=null},[])
 function invalidate(){
  generation.current++
  controller.current?.abort()
  controller.current=null
  setBusy(false)
  setChecked(false);setConfirmed(false);setNotice('')
 }
 async function load(file?:File){
  if(!file)return
  invalidate()
  if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>12*1024*1024){setNotice(say('Use a JPG, PNG or WebP under 12 MB.','12 MB se chhoti JPG, PNG ya WebP lo.'));return}
  const token=generation.current
  const url=URL.createObjectURL(file)
  const img=new Image()
  try{
   await new Promise<void>((resolve,reject)=>{img.onload=()=>resolve();img.onerror=()=>reject(Error());img.src=url})
   if(token!==generation.current)return
   if(img.naturalWidth*img.naturalHeight>32000000)throw Error()
   const scale=Math.min(1,2200/Math.max(img.naturalWidth,img.naturalHeight))
   const canvas=document.createElement('canvas')
   canvas.width=Math.round(img.naturalWidth*scale);canvas.height=Math.round(img.naturalHeight*scale)
   const ctx=canvas.getContext('2d')
   if(!ctx)throw Error()
   ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height)
   ctx.drawImage(img,0,0,canvas.width,canvas.height)
   setChecked(false);setConfirmed(false);setConsent(false)
   setPhoto(canvas.toDataURL('image/jpeg',.9));setCrop({left:0,top:0,right:100,bottom:100})
   setLines([blank()]);setSelection(0)
  }catch{if(token===generation.current)setNotice(say('Could not decode this image. Try another photo.','Image read nahi hui. Doosri photo lo.'))}
  finally{URL.revokeObjectURL(url)}
 }
 async function extract(){
  if(!canRequestImageRead(vision,consent,busy)){
   if(!vision){
    setNotice(say('Automatic image extraction is not yet available. Type your equations below to check your steps.','Automatic image reading abhi available nahi hai. Neeche apni equations likh kar steps check karo.'))
   }else if(!consent){
    setNotice(say('Please tick the consent box before sending your cropped image.','Cropped image bhejne se pehle consent box tick karo.'))
   }
   return
  }
  const img=image.current
  if(!img||!img.naturalWidth||!img.naturalHeight){
   setNotice(say('Upload a photo first.','Pehle photo upload karo.'))
   return
  }
  const sx=Math.floor(img.naturalWidth*crop.left/100)
  const sy=Math.floor(img.naturalHeight*crop.top/100)
  const sw=Math.floor(img.naturalWidth*(crop.right-crop.left)/100)
  const sh=Math.floor(img.naturalHeight*(crop.bottom-crop.top)/100)
  if(sw<25||sh<25){
   setNotice(say('Crop a slightly larger area around one equation.','Ek equation ke aas-paas thoda bada area crop karo.'))
   return
  }
  const scale=Math.min(1,1800/Math.max(sw,sh))
  const canvas=document.createElement('canvas')
  canvas.width=Math.max(1,Math.round(sw*scale))
  canvas.height=Math.max(1,Math.round(sh*scale))
  const ctx=canvas.getContext('2d')
  if(!ctx){
   setNotice(say('Could not prepare the cropped image.','Cropped image tayyar nahi hui.'))
   return
  }
  ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height)
  ctx.drawImage(img,sx,sy,sw,sh,0,0,canvas.width,canvas.height)
  let data=canvas.toDataURL('image/jpeg',.88)
  if(data.length>MAX_DATA_URL_CHARS){
   data=canvas.toDataURL('image/jpeg',.75)
  }
  if(data.length>MAX_DATA_URL_CHARS){
   setNotice(say('Cropped image is too large. Crop closer to one problem.','Cropped image bahut badi hai. Ek hi sawaal ke paas crop karo.'))
   return
  }
  const token=++generation.current
  const ctl=new AbortController()
  controller.current?.abort()
  controller.current=ctl
  setBusy(true)
  setNotice(say('Reading cropped image...','Cropped image padhi ja rahi hai...'))
  try{
   const result=await requestImageRead({mime:'image/jpeg',image:data},{signal:ctl.signal})
   if(token!==generation.current)return
   if(result.status==='ok'&&result.lines.length>0){
    setChecked(false);setConfirmed(false);setSelection(0)
    setLines(result.lines.map(item=>({equation:item.equation,op:'unknown',amount:'',uncertain:item.uncertain})))
    setNotice(result.note)
   }else{
    setNotice(say('No readable equation found. Try a clearer crop or enter your equations manually below.','Koi clear equation nahi mili. Saaf crop lo ya neeche khud equations likho.'))
   }
  }catch(error){
   if(token!==generation.current)return
   if(error instanceof ApiError){
    if(error.kind==='aborted'){
     setNotice(say('Image reading cancelled.','Image reading cancel ho gayi.'))
    }else if(error.status===429){
     setNotice(say('Too many image requests. Wait a minute or type your equations below.','Bahut zyada requests ho gayi. Ek minute ruko ya neeche equations likho.'))
    }else if(error.kind==='timeout'||error.status===504){
     setNotice(say('Image reading timed out. Try a smaller crop or type your equations below.','Image reading ka samay khatam ho gaya. Chhota crop lo ya neeche equations likho.'))
    }else if(error.status===503){
     setNotice(say('Image reading is temporarily unavailable. Your photo and lines are kept — type or edit below.','Image reading abhi available nahi hai. Photo aur lines safe hain — neeche edit karo.'))
    }else{
     setNotice(say('Could not read this image. Your photo and lines are kept — try again or type manually.','Image read nahi hui. Photo aur lines safe hain — dobara try karo ya khud likho.'))
    }
   }else{
    setNotice(say('Could not read this image. Your photo and lines are kept — type manually below.','Image read nahi hui. Photo aur lines safe hain — neeche khud likho.'))
   }
  }finally{
   if(token===generation.current){
    controller.current=null
    setBusy(false)
   }
  }
 }
 function cancelExtract(){
  controller.current?.abort()
  controller.current=null
  generation.current++
  setBusy(false)
  setNotice(say('Image reading cancelled.','Image reading cancel ho gayi.'))
 }
 function edit(index:number,value:Partial<NoteLine>){
  invalidate()
  setLines(lines.map((l,i)=>i===index?{...l,...value}:l))
 }
 const results=checked?inspect(lines,en):[]
 const selected=results[selection]
 return <details className="nb" open>
  <summary>{say('Upload notebook or type working','Notebook upload karo ya steps likho')}</summary>
  <p>{vision
   ?say('Crop tightly to one problem. Remove your name, roll number, school details, and background. Image reading only transcribes text — review the equations before local checking.','Ek hi sawaal ko closely crop karo. Apna naam, roll number, school details aur background hata do. Image reading sirf equations likhti hai — local check se pehle review zaroor karo.')
   :say('Upload and crop a photo for reference. Automatic image extraction is not yet available — type your equations below to check your steps.','Reference ke liye photo upload aur crop karo. Automatic image reading abhi available nahi hai — neeche apni equations likh kar steps check karo.')}</p>
  <input type="file" accept="image/jpeg,image/png,image/webp" aria-label="Notebook image" onChange={e=>void load(e.target.files?.[0])}/>
  {photo&&<>
   <div className="nb-photo">
    <img ref={image} src={photo} alt={say('Uploaded notebook','Uploaded notebook')}/>
    <div className="nb-crop" style={{left:crop.left+'%',top:crop.top+'%',width:(crop.right-crop.left)+'%',height:(crop.bottom-crop.top)+'%'}}/>
   </div>
   <div className="nb-sliders">{(['left','right','top','bottom'] as const).map(side=><label key={side}>{side}
    <input type="range" min="0" max="100" value={crop[side]} onChange={e=>{
     invalidate()
     const value=Number(e.target.value)
     setCrop({...crop,[side]:side==='left'?Math.min(value,crop.right-3):side==='right'?Math.max(value,crop.left+3):side==='top'?Math.min(value,crop.bottom-3):Math.max(value,crop.top+3)})
    }}/>
   </label>)}</div>
   <label className="nb-confirm">
    <input type="checkbox" checked={consent} disabled={!vision||busy} onChange={e=>setConsent(e.target.checked)}/>
    {say('Send only this cropped image to Google\'s Gemini API to transcribe equations. I cropped out my name, roll number, school details, and background, and I will review the extracted lines before verification.','Sirf is cropped image ko equations transcribe karne ke liye Google ki Gemini API par bhejo. Maine naam, roll number, school details aur background hata diya hai, aur verification se pehle main extracted lines review karunga/karungi.')}
   </label>
   <div className="ot-line">
    <button type="button" disabled={!canRequestImageRead(vision,consent,busy)} onClick={()=>void extract()}>{busy?say('Reading...','Padha ja raha hai...'):say('Read image','Image padho')}</button>
    {busy&&<button type="button" onClick={cancelExtract}>{say('Cancel','Cancel')}</button>}
   </div>
   {!vision&&<small>{say('Automatic image extraction is not yet available. Type your equations below to check them locally.','Automatic image reading abhi available nahi hai. Neeche equations likh kar locally check karo.')}</small>}
  </>}
  <small role="status">{notice}</small>
  <p>{say('One equation per line. Add an operation only when you know it.','Har line mein ek equation. Operation pata ho tabhi select karo.')}</p>
  {lines.map((line,i)=><div className="nb-line" key={i}>
   <label>{say('Line','Line')} {i+1}
    <input value={line.equation} maxLength={160} placeholder="3x + 2 = 8" onChange={e=>edit(i,{equation:e.target.value})}/>
   </label>
   {line.uncertain&&<small>{say('Image reading uncertain','Image reading unclear')}</small>}
   {i>0&&<><label>{say('Operation from previous line','Pichhli line ka operation')}
    <select value={line.op} onChange={e=>edit(i,{op:e.target.value})}>{['unknown','add','subtract','multiply','divide','swap','simplify'].map(op=><option key={op} value={op}>{op}</option>)}</select>
   </label>
   {!['unknown','swap','simplify'].includes(line.op)&&<label>{say('Amount','Amount')}<input value={line.amount} maxLength={80} onChange={e=>edit(i,{amount:e.target.value})}/></label>}</>}
   <button type="button" disabled={lines.length===1} onClick={()=>{invalidate();setLines(lines.filter((_,j)=>j!==i));setSelection(0)}}>{say('Remove','Hatao')}</button>
   {results[i]&&<p data-status={results[i].status}>{i+1} · {results[i].message}</p>}
  </div>)}
  <div className="ot-line">
   <button type="button" disabled={lines.length>=12} onClick={()=>{invalidate();setLines([...lines,blank()])}}>{say('Add line','Line jodo')}</button>
   <label className="nb-confirm"><input type="checkbox" checked={confirmed} onChange={e=>{setConfirmed(e.target.checked);setChecked(false)}}/>{say('I checked the equations against my notebook','Maine notebook se equations match kar li hain')}</label>
   <button type="button" disabled={!confirmed} onClick={()=>setChecked(true)}>{say('Check working','Steps check karo')}</button>
  </div>
  {checked&&<>
   <label>{say('Which line is your doubt about?','Kis line mein doubt hai?')}
    <select value={selection} onChange={e=>setSelection(Number(e.target.value))}>{lines.map((l,i)=><option key={i} value={i}>{i+1} · {l.equation}</option>)}</select>
   </label>
   <label>{say('Your question, or use the chat microphone afterwards','Sawaal likho, ya baad mein chat mic use karo')}
    <input maxLength={320} value={question} onChange={e=>setQuestion(e.target.value)} placeholder={say('Why is this step wrong?','Yeh step kyun galat hai?')}/>
   </label>
   <button type="button" disabled={!selected?.base} onClick={()=>{
    if(!selected?.base)return
    try{
     const line=lines[selection]
     const command=line.op==='add'||line.op==='subtract'
       ?line.op+' '+line.amount+' from both sides, '+line.equation
       :line.op==='divide'||line.op==='multiply'
         ?line.op+' both sides by '+line.amount+', '+line.equation
         :'check '+line.equation
     const original=lines[selection===0?0:selection-1].equation
     parse(original)
     onUse(original,question.trim(),command,line.equation,line.op,line.amount)
     setNotice(say('Selected context loaded into tutor. Your question is ready in the chat.','Selected step tutor mein aa gaya. Sawaal chat mein ready hai.'))
    }catch{setNotice('Edit the equation first.')}
   }}>{say('Open this doubt in tutor','Tutor mein yeh doubt kholo')}</button>
  </>}
 </details>
}
