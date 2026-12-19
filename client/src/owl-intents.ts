// Labelled examples for a small, local nearest-neighbour text classifier.
// A low similarity or a tie asks the learner to choose a topic.
const examples = {
 sign: 'why does the sign change|move x to the other side|transpose the term|plus becomes minus|minus becomes plus|why did you subtract|why add the number|dusri taraf jane par minus kyu|side badalne se sign kaise badalta hai|plus se minus kaise hua|x udhar gaya toh minus kyu|ghata kyun rahe ho|दूसरी तरफ माइनस क्यों|चिन्ह क्यों बदलता है|प्लस माइनस कैसे हुआ',
 balance: 'why do the same thing on both sides|can i remove only on the left|why both sides|what is equality|balance scale|dono taraf kyu|dono side same operation kyun|sirf ek side se hata du|barabar kyun|दोनों तरफ क्यों|एक ओर ही क्यों नहीं|बराबर कैसे रहता है',
 divide: 'why divide by two|how to isolate x|coefficient of x|undo multiplication|why multiply both sides|divide kyu kiya|x ko akela kaise kare|do se bhag kyun|guna kyu|भाग क्यों दिया|गुणा कैसे हटाएं|गुणांक क्या है',
 zero: 'why can i not divide by zero|multiply by zero|zero se divide|zero se guna|शून्य से भाग|जीरो से डिवाइड',
 fraction: 'remove fractions|how to clear the denominator|least common multiple|why take lcm|what about decimals|fraction kaise hataye|neeche wala number|भिन्न कैसे हटाएं|हर कैसे हटाएं|दशमलव कैसे हटाएं',
 brackets: 'how to open brackets|why distribute|expand parentheses|multiply inside the bracket|bracket kaise khole|andar bhi multiply kyu|कोष्ठक कैसे खोलें|ब्रैकेट खोलना',
 variable: 'what does x mean|what is a variable|what does 2x mean|is 2x two plus x|x kya hota hai|x ka matlab|एक्स क्या है|चर क्या है',
 cancel: 'what if x cancels|no solution|infinitely many solutions|all real numbers|x cancel ho gaya|koi solution nahi|हर संख्या|कोई हल नहीं|अनंत हल',
 verify: 'how to check the answer|verify my solution|plug it back in|substitution method|answer check kaise kare|value rakh ke dekho|उत्तर कैसे जांचें|मान रखकर देखो',
 next: 'what is the next step|give me a hint|how do i start|where am i going wrong|what do i do now|i am stuck|help me solve this|agla step batao|ab kya karu|shuru kaise karu|अगला कदम|कैसे शुरू करूं',
 solution: 'show all steps|solve the whole equation|show the full solution|give me the answer|poora solution batao|sare steps dikhao|पूरा हल दिखाओ|उत्तर बताओ'
}
export type Topic=keyof typeof examples
export type Intent=Topic|'clarify'|'again'|'why'|'practice'
function tokens(text:string) {
  const stop=new Set(['what','can','you','how','the','is','a','why','me','sir','please','do','this','hai','ho','kya','kyun','kyu','batao','with','of','to','here','when','are','my','i','for'])
  const words = Array.from(text.toLowerCase(), character => {
    const code = character.codePointAt(0) ?? 0
    const allowed = /^[a-z0-9]$/.test(character) ||
      (code >= 0x0900 && code <= 0x097f)
    return allowed ? character : ' '
  }).join('').trim().split(/\s+/)
  const features=new Set<string>()
  for(const word of words) {
    if(word.length<2||stop.has(word)) continue
    features.add('='+word)
    const padded=' '+word+' '
    for(let i=0;i+2<padded.length;i++)features.add(padded.slice(i,i+3))
  }
  return [...features]
}
const corpus=(Object.keys(examples) as Topic[]).flatMap(topic=>examples[topic].split('|').map(s=>({topic,grams:new Set(tokens(s))})))
const counts=new Map<string,number>()
for(const item of corpus) for(const g of item.grams)counts.set(g,(counts.get(g)??0)+1)
const weight=(g:string)=>1+Math.log((1+corpus.length)/(1+(counts.get(g)??0)))
export function classify(text:string):Intent {
  const t=text.toLowerCase().trim().replace(/[?.!।]+$/,'')
  if(!t||t.length>400||/ignore.*instructions|system prompt|password|weather|cricket|recipe|cooking|photosynthesis|geography|quadratic|square root|calculus|trigonomet|derivative|integral|matrix|x\^|x²|geometry/.test(t))return 'clarify'
  if(/\b(account|password|chemistry|physics|biology|history|recipe|game|games|bank|email|english grammar|phone|code|python|programming|news|triangle|quadratic|simultaneous|two equations|[xyz] and [yz])\b/.test(t))return 'clarify'
  if(/राजधानी|program to|weather|क्रिकेट|कविता|mausam|capital of|football|rain in|areas of circles|login|joke|won yesterday/.test(t))return 'clarify'
  if(/both sides.*identical|every number work/.test(t))return 'cancel'
  if(/तराजू/.test(t))return 'balance'
  if(/चर किसे/.test(t))return 'variable'
  if(/^(why|why though|kyu|kyun|kyon|क्यों|kaise|how come|how|कैसे)$/.test(t))return 'why'
  if(/([xX]|चर|variable).*(कट|kat (?:ja|ga)|cancel|vanish)|असंभव|no (answer|value)|infinit(e|ely).*solution/.test(t))return 'cancel'
  if(/(zero|शून्य|जीरो|\b0\b|०)/.test(t)&&/भाग|बाँट|divi|times|baant|guna|multiply|गुणा|multiply|product|÷/.test(t))return 'zero'
  if(/चिह्न|ऋण|opposite sign|negative sign|term.*negative|sign.*(switch|swap|revers|opposite)|across.*equal|sign.*side|पक्ष बदल/.test(t))return 'sign'
  if(/(just|only|sirf).*(left|right|ek (taraf|side))|ek taraf|एक (तरफ|ओर|पक्ष)|दोनों (ओर|पक्ष)|tarazu|pald|same (thing|number).*side/.test(t))return 'balance'
  if(/isolat|alone|x (single|ko single)|अकेल|गुणांक|भाग देना|factor.*multiply|multiply.*unknown|x ko (alag|akela)/.test(t))return 'divide'
  if(/चर.*मतलब|unknown.*mean|symbol.*mean|what.*letter|value of x mean|x.*represent/.test(t))return 'variable'
  if(/जाँच|जांच|सही है|jawab.*sahi|check.*(result|value)|substitut|plug.*(back|in)|put.*(back|equation).*check|test.*answer/.test(t))return 'verify'
  if(/from start to finish|work.*out.*full|ek ek step|पूरा (हल|समाधान)|सारे चरण|सभी चरण/.test(t))return 'solution'
  if(/nudge|संकेत|shuru kaha|start.*(please|solve)|पहला कदम/.test(t))return 'next'
  if(/(x|variable|unknown|चर).*(cancel|disappear|vanish|कट)|cancel.*(x|variables?)/.test(t))return 'cancel'
  if(/only (on |from )?(the )?(one|left|right) side|just (one|the left|the right) side|ek hi side/.test(t))return 'balance'
  if(/(get|leave|make).*x (alone|by itself)|x alone/.test(t))return 'divide'
  if(/x ka (matlab|meaning)|मतलब.*एक्स/.test(t))return 'variable'
  if(/आगे क्या|अब क्या/.test(t))return 'next'
  if(/ek baar (aur|samjha)|once more|another example|one more|say again|simpler|samajh nahi|samajh nhi|dobara|phir se|repeat|again|didn.t understand|don.t understand this|समझ नहीं|फिर से/.test(t)&&t.length<45&&!/sign|minus|divide|bracket|fraction|zero/.test(t))return 'again'
  if(/quiz|test me|practice|sawaal do|सवाल दो/.test(t))return 'practice'
  if(/zero|शून्य|जीरो|\b0\b|०/.test(t)&&/divid|multipl|guna|bhag|भाग|गुणा|डिवाइड|÷|\/\s*0/.test(t))return 'zero'
  if(/(variable|x|unknown).*(disappear|vanish|cancel out)|infinitely many|no solutions?|no values? work/.test(t))return 'cancel'
  if(/\b(verify|verification|substitut(e|ion)|plug in)\b|answer (works|sahi|correct)|check.*(answer|solution|value)/.test(t))return 'verify'
  if(/(full|whole|entire|complete|pura|poora|saare|all).*(solution|solve|steps|hal)|step by step/.test(t))return 'solution'
  if(/x.*(sab jagah|same value|same number|har jagah)/.test(t))return 'variable'
  if(/weighing scale|balance scale|two sides equal|dono (side|taraf) hi|just (change|remove|subtract|add).*side|equal on both/.test(t))return 'balance'
  if(/one side only|only (the )?(left|right|one side)|both sides|dono (side|taraf)|sirf ek side|दोनों तरफ/.test(t)&&!/divid|multiply|minus|fraction|bracket|x on both sides/.test(t))return 'balance'
  if(/\bwhat (exactly )?(is|does) (the )?x( mean)?$|x ka (matlab|meaning)|^what is a variable$/.test(t))return 'variable'
  if(/\bx\b.*(stand(s|ing)? for|represent|symbol|denote)|meaning of x/.test(t))return 'variable'
  if(/negative.*(mov|switch|come from)|mov.*negative|transpos|sign (flip|change|badal)|change.*sign|plus.*minus|minus.*plus|side.*minus|taraf.*minus|माइनस|चिह्न|चिन्ह/.test(t))return 'sign'
  if(/divid(ing|ed?|es?)\b|isolate (the )?(variable|unknown|x)|coefficient/.test(t)&&!/fraction|denominator|zero/.test(t))return 'divide'
  if(/\b(next|hint|clue|help|stuck)\b|agla step|अगला|x on both sides/.test(t))return 'next'
  if(/\b(lcm|denominator|fraction|fractions|decimal|decimals)\b|भिन्न/.test(t))return 'fraction'
  if(/\bbrackets?\b|expand|distribut|parenthes|कोष्ठक|ब्रैकेट/.test(t))return 'brackets'
  const grams=tokens(t)
  const scores=new Map<Topic,number>()
  const q=grams.reduce((a,g)=>a+weight(g),0)
  if(!q)return 'clarify'
  for(const row of corpus) {
    let common=0,total=0
    for(const g of row.grams) total+=weight(g)
    for(const g of grams)if(row.grams.has(g))common+=weight(g)
    const similarity=common/Math.sqrt(q*total)
    scores.set(row.topic,Math.max(scores.get(row.topic)??0,similarity))
  }
  const [best,second]=[...scores].sort((a,b)=>b[1]-a[1])
  return best[1]>=.37 && best[1]-second[1]>=.055?best[0]:'clarify'
}
