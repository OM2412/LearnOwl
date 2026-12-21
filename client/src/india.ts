const words:Record<string,string>={}
for(const pair of 'har हर ki की ek एक hi ही hai है hain हैं dono दोनों taraf तरफ ke के dekho देखो pehle पहले karo करो kaun कौन se से jod जोड़ sakte सकते ho हो kholo खोलो aur और jodo जोड़ो hatane हटाने liye लिए ko को taaki ताकि ka का ghatao घटाओ isse इससे barabari बराबरी bani बनी rahegi रहेगी ulta उल्टा padho पढ़ो mein में aaye आए ab अब par पर barabar बराबर alag अलग koi कोई bhi भी kaam काम nahi नहीं karega करेगा shuru शुरू rakho रखो karti करती tumhari तुम्हारी baari बारी kaunsi कौनसी banegi बनेगी kya क्या nayi नई sahi सही galat गलत sawaal सवाल samjho समझो agar अगर toh तो kyun क्यों hoga होगा'.match(/\S+ \S+/g)??[]){
 const [k,v]=pair.split(' ');words[k]=v
}
export function speakText(text:string,en:boolean){
 const s=text.replace(/(\d)\s*\*?x\b/gi,en?'$1 times x':'$1 गुणा एक्स')
 .replace(/\bx\b/gi,en?' x ':' एक्स ').replace(/≠/g,en?' is not equal to ':' बराबर नहीं है ')
 .replace(/=/g,en?' equals ':' बराबर ').replace(/[−-]/g,en?' minus ':' माइनस ')
 .replace(/\+/g,en?' plus ':' प्लस ').replace(/[×*]/g,en?' times ':' गुणा ')
 .replace(/[÷/]/g,en?' divided by ':' बटा ').replace(/→/g,en?' gives ':' यानी ')
 .replace(/\(/g,en?' open bracket ':' ब्रैकेट खोलो ').replace(/\)/g,en?' close bracket ':' ब्रैकेट बंद ')
 return en?s:s.replace(/[a-z]+/gi,w=>words[w.toLowerCase()]??w)
}
export function candidates(en:boolean){
 const lang=en?'en-in':'hi-in'
 return (window.speechSynthesis?.getVoices()??[]).filter(v=>v.lang.toLowerCase().replace('_','-')===lang)
}
const prefs=new Map<string,string>()
export function setting(k:string,v?:string){
 if(v!==undefined)prefs.set(k,v)
 try{if(v!==undefined)localStorage.setItem('owl-audio-'+k,v)
 return prefs.get(k)??localStorage.getItem('owl-audio-'+k)??''}catch{return prefs.get(k)??''}
}
export function configure(u:SpeechSynthesisUtterance,en:boolean){
 u.lang=en?'en-IN':'hi-IN'
 const voices=candidates(en)
 const v=voices.find(i=>i.voiceURI===setting(u.lang))??voices[0]
 if(v)u.voice=v
 const rate=Number(setting('pace'))
 u.rate=[.8,.95,1,1.1].includes(rate)?rate:.95
}
