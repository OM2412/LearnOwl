import {useEffect,useRef,useState} from 'react'
import {parse} from './algebra'
import {inspect,type NoteLine} from './notebook-core'
import './notebook.css'

type Props={en:boolean;onUse:(equation:string,question:string,claim:string,submitted:string,operation:string,amount:string)=>void}
type Extraction={status:string;note:string;lines:{equation:string;uncertain:boolean}[]}
const blank=():NoteLine=>({equation:'',op:'unknown',amount:''})
export default function Notebook({en,onUse}:Props){
 const [photo,setPhoto]=useState('')
 const [crop,setCrop]=useState({left:0,top:0,right:100,bottom:100})
 const [preview,setPreview]=useState('')
 const [lines,setLines]=useState<NoteLine[]>([blank()])
 const [busy,setBusy]=useState(false)
 const [notice,setNotice]=useState('')
 const [checked,setChecked]=useState(false)
 const [confirmed,setConfirmed]=useState(false)
 const [selection,setSelection]=useState(0)
 const [question,setQuestion]=useState('')
 const controller=useRef<AbortController|null>(null)
 const generation=useRef(0)
 const image=useRef<HTMLImageElement|null>(null)
 const say=(a:string,b:string)=>en?a:b
 useEffect(()=>()=>{controller.current?.abort();generation.current++},[])
 function invalidate(){
  controller.current?.abort()
  generation.current++
  setBusy(false);setChecked(false);setConfirmed(false);setNotice('')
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
   setChecked(false);setConfirmed(false)
   setPhoto(canvas.toDataURL('image/jpeg',.9));setPreview('');setCrop({left:0,top:0,right:100,bottom:100})
   setLines([blank()]);setSelection(0)
  }catch{if(token===generation.current)setNotice(say('Could not decode this image. Try another photo.','Image read nahi hui. Doosri photo lo.'))}
  finally{URL.revokeObjectURL(url)}
 }
 async function extract(){
  invalidate()
  const img=image.current
  if(!img?.naturalWidth)return
  const token=generation.current
  const ctl=new AbortController()
  controller.current=ctl
  try{
   const width=(crop.right-crop.left)*img.naturalWidth/100
   const height=(crop.bottom-crop.top)*img.naturalHeight/100
   if(width<25||height<25)throw Error()
   const canvas=document.createElement('canvas')
   const scale=Math.min(1,1800/Math.max(width,height))
   canvas.width=Math.round(width*scale);canvas.height=Math.round(height*scale)
   const ctx=canvas.getContext('2d')
   if(!ctx)throw Error()
   ctx.drawImage(img,crop.left*img.naturalWidth/100,crop.top*img.naturalHeight/100,width,height,0,0,canvas.width,canvas.height)
   const data=canvas.toDataURL('image/jpeg',.88)
   if(data.length>2400000)throw Error()
   setPreview(data);setBusy(true)
   const response=await fetch('http://127.0.0.1:4318/read-image',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({mime:'image/jpeg',image:data.split(',')[1]}),signal:AbortSignal.any([ctl.signal,AbortSignal.timeout(23000)])})
   if(response.status===404)throw Error('Start the V8 bridge on port 4318.')
   if(!response.ok)throw Error('Image service HTTP '+response.status)
   const result:Extraction=await response.json()
   if(token!==generation.current)return
   if(!Array.isArray(result.lines)||result.lines.length>12||result.lines.some(l=>typeof l.equation!=='string'||l.equation.length>160))throw Error()
   setLines(result.lines.length?result.lines.map(l=>({...l,op:'unknown',amount:''})):[blank()])
   setSelection(0)
   setNotice(result.note||say('Check every symbol before confirming.','Confirm se pehle har symbol check karo.'))
  }catch(error){
   if(token===generation.current&&!ctl.signal.aborted)setNotice(error instanceof Error?error.message:'Image unavailable')
  }finally{if(token===generation.current)setBusy(false)}
 }
 function edit(index:number,value:Partial<NoteLine>){
  invalidate()
  setLines(lines.map((l,i)=>i===index?{...l,...value}:l))
 }
 const results=checked?inspect(lines,en):[]
 const selected=results[selection]
 return <details className="nb" open>
  <summary>{say('Upload notebook or type working','Notebook upload karo ya steps likho')}</summary>
  <p>{say('Crop to one problem. The selected crop goes to Google when you choose Read image. Edit the reading before checking.','Ek sawaal crop karo. Read image par selected crop Google ko jayega. Reading check karke edit karo.')}</p>
  <input type="file" accept="image/jpeg,image/png,image/webp" aria-label="Notebook image" onChange={e=>void load(e.target.files?.[0])}/>
  {photo&&<>
   <div className="nb-photo">
    <img ref={image} src={photo} alt={say('Uploaded notebook','Uploaded notebook')}/>
    <div className="nb-crop" style={{left:crop.left+'%',top:crop.top+'%',width:(crop.right-crop.left)+'%',height:(crop.bottom-crop.top)+'%'}}/>
   </div>
   <div className="nb-sliders">{(['left','right','top','bottom'] as const).map(side=><label key={side}>{side}
    <input type="range" min="0" max="100" value={crop[side]} onChange={e=>{
     invalidate();setPreview('')
     const value=Number(e.target.value)
     setCrop({...crop,[side]:side==='left'?Math.min(value,crop.right-3):side==='right'?Math.max(value,crop.left+3):side==='top'?Math.min(value,crop.bottom-3):Math.max(value,crop.top+3)})
    }}/>
   </label>)}</div>
   <button type="button" disabled={busy} onClick={()=>void extract()}>{busy?say('Reading…','Read ho raha hai…'):say('Read image','Image padho')}</button>
   {busy&&<button type="button" onClick={invalidate}>{say('Cancel','Roko')}</button>}
   {preview&&<details><summary>{say('Crop sent','Bheja gaya crop')}</summary><img className="nb-preview" src={preview} alt="Selected crop"/></details>}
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
   <button type="button" disabled={!confirmed||busy} onClick={()=>setChecked(true)}>{say('Check working','Steps check karo')}</button>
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
