'use strict';
const KEY='runa-reading-library-v1', DAY=86400000, app=document.querySelector('#app'), nav=document.querySelector('#nav');
const defaults=()=>({version:1,read:{},saved:{},last:null});
let state=defaults(),storageOK=true, archive=false, level='All',category='All',query='',sort='course',selected=null,translation=false,rate=.9,voiceList=[],audioMessage='',flashMode='due',revealed=false,flashIndex=0,quizDraft={},submitted={},toastTimer;
try{let s=JSON.parse(localStorage.getItem(KEY)||'null');if(s?.version===1&&s.read&&s.saved)state=s}catch{storageOK=false}
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const story=id=>STORIES.find(s=>s.id===Number(id)), segments=s=>s?.paragraphs?.flat()||[], getSeg=(id,i)=>i<0?state.saved[keyFor(id,i)]:segments(story(id))[i], words=s=>s.paragraphs.map(p=>p.map(v=>v.n).join(' ')).join('\n\n'), currentRead=id=>state.read[id]??{};

const CONTENT_REVISION=13, EDITORIAL_QUIZZES=[35,50,58,61], REVISED_QUIZZES=new Set([17,46,47,48,49,50,51,52,53,54,55]);
function normalizeContent(target){
 const prior=Number(target.contentRevision)||0, rebuilt={};
 for(const v of Object.values(target.saved||{})){
  if(!v||!story(v.id)||typeof v.n!=='string'||typeof v.e!=='string'||!v.n.trim()||!v.e.trim())continue;
  const list=segments(story(v.id)), same=list.findIndex(t=>t.n===v.n&&t.e===v.e);
  let index=same;
  if(index<0){index=-1;while(rebuilt[keyFor(v.id,index)])index--;}
  const k=keyFor(v.id,index);
  if(rebuilt[k])continue;
  rebuilt[k]={id:Number(v.id),i:index,n:v.n,e:v.e,streak:Math.max(0,Math.min(5,Number(v.streak)||0)),due:Math.max(0,Number(v.due)||0)};
 }
 target.saved=rebuilt;
 // Preserve credit from successfully submitted quizzes in older browser backups.
 for(const [id,r] of Object.entries(target.read||{})){if(story(id)&&r?.quizSubmitted===true&&Number.isInteger(r.score)&&r.score>=0&&r.score<=(r.quizCount??3))r.completed=true;}
 if(prior<12){
  for(const id of new Set([...EDITORIAL_QUIZZES,...(prior<9?REVISED_QUIZZES:prior<10?[46,47,48,49,50,51,52,53,54,55]:[])])){const r=target.read[id];if(r){delete r.answers;delete r.score;delete r.quizCount;r.quizSubmitted=false;}}
 }
 if(prior<13){for(const id of [46,16,17,18,22]){const r=target.read[id];if(r){delete r.answers;delete r.score;delete r.quizCount;r.quizSubmitted=false;}}}
 target.contentRevision=CONTENT_REVISION;return target;
}
normalizeContent(state);

const persist=()=>{try{localStorage.setItem(KEY,JSON.stringify(state))}catch{storageOK=false;toast('Storage unavailable. Export a backup to retain your work.')}};
function toast(msg){const el=document.querySelector('#toast');el.textContent=msg;el.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('show'),3000)}
const activeStories=()=>STORIES.filter(s=>!s.archived);
const accessibleStories=()=>activeStories().filter(s=>!s.locked);
const completed=()=>accessibleStories().filter(s=>state.read[s.id]?.completed).length;
const saved=()=>Object.values(state.saved);
const due=()=>saved().filter(v=>!v.due||v.due<=Date.now());
const pct=(a,b)=>b?Math.round(a/b*100):0;
const LEVELS=['A1','A2','B1','B2','C1','C2'], LEVEL_LABELS={All:'All levels',A1:'A1 · Beginner',A2:'A2 · Elementary',B1:'B1 · Intermediate',B2:'B2 · Upper intermediate',C1:'C1 · Advanced',C2:'C2 · Proficient'};
const ordered=(archived=false)=>STORIES.filter(s=>!!s.archived===archived).sort((a,b)=>LEVELS.indexOf(a.level)-LEVELS.indexOf(b.level)||a.id-b.id);
const levelCount=(l,archived=false)=>STORIES.filter(s=>!!s.archived===archived&&(l==='All'||s.level===l)).length;
const nextStory=s=>{const list=ordered(!!s.archived).filter(t=>!t.locked);return list[list.findIndex(a=>a.id===s.id)+1]};
const THEMES=['Norwegian Everyday Life','Traditions & Celebrations','History & Heritage','Art & Music','Nature & Outdoor Life','Mystery & Humor','Places & Travel'];
const img=(s,badge=true)=>{
 let asset,cols,rows,offset,ratio;
 if(s.id>=56){asset='traditions-sheet.png';cols=4;rows=2;offset=s.id-56;ratio=1;}
 else if(s.id>=46){asset='a1-story-sheet.png';cols=5;rows=2;offset=s.id-46;ratio=1;}
 else if(s.id>=31){asset='culture-sheet.png';cols=5;rows=3;offset=s.id-31;ratio=1;}
 else if(s.id>=21){asset='upper-sheet.png';cols=5;rows=2;offset=s.id-21;ratio=1;}
 else{asset='story-sheet.png';cols=4;rows=5;offset=s.id-1;ratio=1.56;}
 const x=(offset%cols)*100/(cols-1),y=Math.floor(offset/cols)*100/(rows-1);
 return '<div class="thumb illustrated" role="img" aria-label="'+esc(s.title)+' illustration"><div class="thumb-art" style="aspect-ratio:'+ratio+';background-image:url(assets/'+asset+');background-size:'+(cols*100)+'% '+(rows*100)+'%;background-position:'+x+'% '+y+'%"></div>'+(badge?'<span class="tag '+s.level.toLowerCase()+'">'+s.level+'</span>':'')+'</div>';
};
function go(hash){if(location.hash==='#'+hash)render();else location.hash=hash}
function route(){const [page,id]=location.hash.slice(1).split('/');return {page:['library','read','vocabulary','review','progress'].includes(page)?page:'library',id}}
function render(){
 document.getElementById('story-audio')?.pause();
 const {page,id}=route();nav.innerHTML=[['library','Library'],['vocabulary','My words'],['review','Review'],['progress','Progress']].map(([key,label])=>'<a href="#'+key+'" class="'+((page===key||page==='read'&&key==='library')?'active':'')+'">'+label+'</a>').join('');
 if(page==='read'&&story(id)){const item=story(id);app.innerHTML=item.locked?lockedReader(item):reader(item);if(!item.locked)drawDictionary();}else if(page==='vocabulary'){app.innerHTML=vocabPage()}else if(page==='review'){app.innerHTML=reviewPage()}else if(page==='progress'){app.innerHTML=progressPage()}else{app.innerHTML=libraryPage()}
 if(!storageOK)app.insertAdjacentHTML('afterbegin','<p class="error">Local storage is unavailable. Progress may not persist.</p>');
}
function libraryPage(){
 const last=story(state.last); const sample=last&&!last.locked?last:ordered().find(s=>!s.locked);
 return '<section class="hero"><div class="hero-copy"><div class="eyebrow">Read · Listen · Learn</div><h1>Learn Norwegian. Discover Norway.</h1><p>Illustrated Norwegian readings with contextual English meanings, audio and vocabulary you can make your own.</p><button class="primary" onclick="go(\'read/'+sample.id+'\')">'+(last&&!last.locked?'Continue reading':'Start reading')+' · '+esc(sample.title)+'</button></div><div class="hero-img" role="img" aria-label="A woman reading in a cozy Norwegian bookstore"></div></section><section class="stats"><div class="stat"><strong>'+completed()+'/'+accessibleStories().length+'</strong><span>Stories completed</span></div><div class="stat"><strong>'+saved().length+'</strong><span>Saved words & phrases</span></div><div class="stat"><strong>'+due().length+'</strong><span>Ready for review</span></div></section><section><div class="row between section-heading"><h2>Explore the library</h2><div class="row"><span class="tag free">12 free sample stories (2 per level)</span><span class="meta" id="count"></span></div></div><div class="filters" aria-label="Filter stories">'+['All',...LEVELS].map(x=>'<button class="filter '+(level===x?'active':'')+'" aria-pressed="'+(level===x)+'" onclick="filterLevel(\''+x+'\')">'+LEVEL_LABELS[x]+' ('+levelCount(x,archive)+' '+(levelCount(x,archive)===1?'story':'stories')+')</button>').join('')+'<select id="theme-filter" aria-label="Theme" onchange="filterTheme(this.value)">'+themeOptions()+'</select><input class="search" type="search" aria-label="Search stories" placeholder="Search stories..." value="'+esc(query)+'" oninput="query=this.value;updateCards()"><button id="clear-filters" type="button" class="filter" onclick="clearFilters()"'+(filtersActive()?'':' hidden')+'>Clear filters</button></div><p id="filter-summary" class="filter-summary" role="status">'+esc(filterSummary())+'</p><div id="story-grid" class="grid">'+cards()+'</div><p class="hint" style="margin-top:18px">'+activeStories().length+' original stories across A1–C2. Two complete stories at each level are free to explore. Get all 25 A1–A2 stories as a PDF + EPUB in the Beginner Pack, plus interactive access with your purchase code. <a class="pack-bottom-link" href="https://payhip.com/b/pc5wP" target="_blank" rel="noopener noreferrer">Get the Beginner Pack · $9.99</a></p></section>';
}
const mainTheme=s=>s.themes?.[0]||s.category;
function levelAndSearchMatches(){return ordered(archive).filter(s=>(level==='All'||s.level===level)&&(!query.trim()||(s.title+' '+s.desc+' '+s.category+' '+(s.themes||[]).join(' ')).toLowerCase().includes(query.trim().toLowerCase())))}
function filtered(){return levelAndSearchMatches().filter(s=>category==='All'||mainTheme(s)===category)}
function themeOptions(){const list=levelAndSearchMatches();return ['All',...THEMES].map(t=>{const count=t==='All'?list.length:list.filter(s=>mainTheme(s)===t).length;return '<option value="'+esc(t)+'"'+(category===t?' selected':'')+'>'+esc(t==='All'?'All themes':t)+' ('+count+')</option>'}).join('')}
function filtersActive(){return level!=='All'||category!=='All'||!!query.trim()}
function filterSummary(){if(!filtersActive())return '';const parts=[level==='All'?'All levels':level,category==='All'?'All themes':category];if(query.trim())parts.push('Search: '+query.trim());return 'Showing '+filtered().length+' of '+ordered(archive).length+' stories · '+parts.join(' · ')}
function cardTheme(s){const t=mainTheme(s);return '<div class="card-themes" aria-label="Main theme"><span class="story-theme'+(t===category?' matching-theme':'')+'">'+esc(t)+'</span></div>'}

const beginnerPackURL='https://payhip.com/b/pc5wP';
const isBeginner=s=>s.level==='A1'||s.level==='A2';
const packLink=(cls='primary action-link')=>'<a class="'+cls+'" href="'+beginnerPackURL+'" target="_blank" rel="noopener noreferrer">Get the Beginner Pack · $9.99</a>';
const PACK_KEY='runa-beginner-code-v1';
const beginnerLockedIds=new Set(STORIES.filter(s=>s.locked&&!s.archived&&isBeginner(s)).map(s=>s.id));
let beginnerUnlocked=false, unlockBusy=false, packEnvelopePromise;
const decodeBase64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
function unlockForm(){return '<details class="unlock-code"><summary>Already bought it? Unlock with your code</summary><form onsubmit="unlockBeginner(event)"><label>Access code<input type="password" name="code" required autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="Enter your code"></label><button class="primary" type="submit">Unlock</button><p class="unlock-feedback" role="status" aria-live="polite"></p></form></details>'}
async function decryptBeginner(code){
 if(!globalThis.crypto?.subtle)throw new Error('Secure browser context unavailable');
 if(!packEnvelopePromise)packEnvelopePromise=fetch('packs/beginner.enc.json?v=8').then(r=>{if(!r.ok)throw new Error('Pack unavailable');return r.json()}).catch(e=>{packEnvelopePromise=null;throw e});
 const p=await packEnvelopePromise;
 if(p.version!==1||p.algorithm!=='AES-GCM'||p.kdf!=='PBKDF2'||p.hash!=='SHA-256'||p.iterations!==200000)throw new Error('Invalid pack');
 const salt=decodeBase64(p.salt),iv=decodeBase64(p.iv);
 if(salt.length!==16||iv.length!==12)throw new Error('Invalid pack');
 const material=await crypto.subtle.importKey('raw',new TextEncoder().encode(code),'PBKDF2',false,['deriveKey']);
 const key=await crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:200000,hash:'SHA-256'},material,{name:'AES-GCM',length:256},false,['decrypt']);
 let bytes;
 try{bytes=await crypto.subtle.decrypt({name:'AES-GCM',iv,tagLength:128},key,decodeBase64(p.ciphertext))}catch(e){if(e.name==='OperationError'){const err=new Error("This code doesn't match. Check the email from Payhip.");err.badCode=true;throw err}throw e}
 const data=JSON.parse(new TextDecoder().decode(bytes)), items=data.stories;
 if(data.version!==1||!Array.isArray(items)||items.length!==beginnerLockedIds.size||new Set(items.map(s=>s.id)).size!==items.length||items.some(s=>!beginnerLockedIds.has(s.id)||!Array.isArray(s.paragraphs)||!Array.isArray(s.translations)||!Array.isArray(s.quiz)||!s.vocabularyPdf))throw new Error('Invalid pack contents');
 for(const s of items){const item=story(s.id);if(s.audioBase64){if(item.audio?.startsWith("blob:"))URL.revokeObjectURL(item.audio);s.audio=URL.createObjectURL(new Blob([decodeBase64(s.audioBase64)],{type:"audio/mpeg"}));delete s.audioBase64;}Object.assign(item,s,{themes:item.themes,locked:false});}
 beginnerUnlocked=true;normalizeContent(state);
}
async function unlockBeginner(event){
 event.preventDefault();if(unlockBusy)return;
 const form=event.currentTarget,code=form.elements.code.value.trim(),button=form.querySelector('button'),feedback=form.querySelector('.unlock-feedback');
 if(!code)return;unlockBusy=true;button.disabled=true;feedback.textContent='Unlocking…';
 try{
  await decryptBeginner(code);
  let savedCode=true;try{localStorage.setItem(PACK_KEY,code)}catch{savedCode=false}
  persist();render();updateCards();toast(savedCode?'Beginner Pack unlocked on this device.':'Beginner Pack unlocked for this session. Browser storage is unavailable.');
 }catch(e){feedback.textContent=e.badCode?e.message:'Could not load the Beginner Pack. Please try again.'}
 finally{unlockBusy=false;button.disabled=false}
}
async function restoreBeginner(){
 let code;try{code=localStorage.getItem(PACK_KEY)}catch{return}
 if(!code)return;
 try{await decryptBeginner(code);persist();render();updateCards()}catch(e){if(e.badCode){try{localStorage.removeItem(PACK_KEY)}catch{}}}
}
function downloadPackPDF(id){const s=story(id);if(s&&!s.locked&&s.vocabularyPdf)download('story-'+s.id+'-vocabulary.pdf',decodeBase64(s.vocabularyPdf),'application/pdf')}
function cards(){const list=filtered();return list.length?list.map(s=>{const paid=s.locked&&isBeginner(s);const details='<a class="story-card-content" href="#read/'+s.id+'">'+img(s)+'<div class="card-body"><div class="row between">'+cardTheme(s)+(s.locked?'<span class="tag locked">🔒 Locked</span>':'<span class="tag free">'+(beginnerLockedIds.has(s.id)?'Unlocked':'Free sample')+'</span>')+'</div><h3>'+esc(s.title)+'</h3><p>'+esc(s.desc)+'</p><span class="meta">'+s.words+' words · '+Math.max(2,Math.ceil(s.words/35))+' min</span>'+(!paid?'<span class="read-link">'+(s.locked?'Coming soon':beginnerLockedIds.has(s.id)?'Read story':'Read sample')+'</span>':'')+'</div></a>';return '<article class="story-card">'+details+(paid?'<div class="card-cta">'+packLink()+unlockForm()+'</div>':'')+'</article>'}).join(''):'<div class="empty" style="grid-column:1/-1"><h3>No stories found</h3><p>No stories match this combination of level, theme, and search. Try another filter or clear all filters.</p><button class="secondary" onclick="clearFilters()">Clear filters</button></div>'}
function filterLevel(x){level=x;render();updateCards()}
function filterTheme(x){category=THEMES.includes(x)?x:'All';updateCards()}
function clearFilters(){level='All';category='All';query='';render();updateCards()}
function toggleArchive(){archive=!archive;level='All';category='All';query='';render();updateCards()}
function updateCards(){const grid=document.querySelector('#story-grid');if(grid)grid.innerHTML=cards();let c=document.querySelector('#count');if(c)c.textContent=filtered().length+' readings';const theme=document.querySelector('#theme-filter');if(theme){theme.innerHTML=themeOptions();theme.value=category}const clear=document.querySelector('#clear-filters');if(clear)clear.hidden=!filtersActive();const summary=document.querySelector('#filter-summary');if(summary)summary.textContent=filterSummary()}
function phraseButton(s,i,seg){const active=selected?.id===s.id&&selected?.i===i;return '<span role="button" tabindex="0" class="word '+(seg.focus?'focusword ':'')+(active?'selected':'')+'" lang="nb" data-i="'+i+'" onclick="selectPhrase('+s.id+','+i+')" onkeydown="phraseKey(event,'+s.id+','+i+')" aria-label="Meaning of '+esc(seg.n)+'">'+esc(seg.n)+'</span>'}
function phraseKey(e,id,i){if(e.key==='Enter'||e.key===' '){e.preventDefault();selectPhrase(id,i)}}
function culturalNote(s){return s.fiction?'<section class="panel culture-note"><h2>Culture & context</h2><p>This is an original fictional reading. Characters, dialogues and story events are imagined. Real cultural and historical references provide its setting.</p>'+(s.sources?.length?'<h3>Further reading</h3><ul>'+s.sources.map(a=>'<li><a href="'+esc(a.url)+'" target="_blank" rel="noopener noreferrer">'+esc(a.title)+'</a></li>').join('')+'</ul>':'')+'</section>':''}
function lockedReader(s){
 return '<a href="#library" class="reader-back">‹ All stories</a><section class="reader-header"><div><div class="row"><span class="tag '+s.level.toLowerCase()+'">'+s.level+'</span><span class="tag locked">🔒 Locked</span><span class="meta">'+esc(mainTheme(s))+' · '+s.words+' words</span></div><h1 lang="nb">'+esc(s.title)+'</h1><p>'+esc(s.desc)+'</p></div>'+img(s,false)+'</section><section class="panel locked-panel"><h2>'+ (isBeginner(s)?'Part of the Beginner Pack':'Coming soon') +'</h2><p>'+(isBeginner(s)?'Get all 25 A1–A2 stories with English translations, key words and questions as a PDF + EPUB. Your purchase also includes an access code to unlock the interactive A1–A2 library.':'This story is not yet available.')+'</p>'+(isBeginner(s)?'<div class="pack-access">'+packLink()+unlockForm()+'</div>':'')+'<section class="free-samples" aria-labelledby="free-samples-title"><h3 id="free-samples-title">Read two free sample stories</h3><p>No access code or purchase needed. Choose either story below to read it in full for free.</p><div class="row">'+ordered().filter(t=>t.level===s.level&&!t.locked&&!beginnerLockedIds.has(t.id)).map(t=>'<a class="secondary action-link" href="#read/'+t.id+'"><span lang="nb">'+esc(t.title)+'</span></a>').join('')+'</div></section><p class="hint" style="margin-top:18px">Questions about access? <a href="https://runabergson.com/contact.html">Contact Runa</a>.</p></section>';
}
const pendingStoryAudio=new Set([16,17,18,22]);
function recordedAudio(s){
 return '<div class="audio"><div class="row"><button id="recorded-listen" class="primary" onclick="playStory('+s.id+')">▶ Listen to story</button><button onclick="stopAudio()">■ Stop</button><label for="speed" class="meta">Speed</label><select id="speed" onchange="setRecordedRate(this.value)"><option value=".7" '+(rate===.7?'selected':'')+'>Slow</option><option value=".9" '+(rate===.9?'selected':'')+'>Natural</option><option value="1.05" '+(rate===1.05?'selected':'')+'>Faster</option></select></div><audio id="story-audio" controls preload="metadata" src="'+esc(s.audio)+'" style="display:block;width:100%;margin-top:10px" onloadedmetadata="setRecordedRate(rate)" onplay="recordedPlaying()" onpause="recordedPaused()" onended="recordedEnded()" onerror="recordedError()" aria-label="Story audio"></audio><small id="audio-status" role="status">Recorded Norwegian audio</small></div>'
}
function setRecordedRate(value){rate=Number(value);const a=document.getElementById('story-audio');if(a){a.preservesPitch=true;a.playbackRate=rate}}
function recordedPlaying(){speechRun++;if('speechSynthesis'in window)speechSynthesis.cancel();setRecordedRate(rate);const b=document.getElementById('recorded-listen');if(b)b.textContent='Ⅱ Pause';audioStatus('Playing story…')}
function recordedPaused(){const b=document.getElementById('recorded-listen');if(b)b.textContent='▶ Listen to story';const a=document.getElementById('story-audio');if(a&&!a.ended&&a.currentTime>0)audioStatus('Audio paused.')}
function recordedEnded(){recordedPaused();audioStatus('Audio finished.')}
function recordedError(){audioStatus('Audio could not load. Please try again.')}
function reader(s){
 state.last=s.id;persist();const r=currentRead(s.id);let i=0;
 const choices=quizDraft[s.id]??(quizDraft[s.id]=Array.isArray(r.answers)?r.answers.slice():[]);if(submitted[s.id]===undefined)submitted[s.id]=!!r.quizSubmitted&&(r.quizCount??3)===s.quiz.length;
 return '<a href="#library" class="reader-back">‹ All stories</a><section class="reader-header"><div><div class="row"><span class="tag '+s.level.toLowerCase()+'">'+s.level+'</span><span class="meta">'+esc(mainTheme(s))+' · '+s.words+' words</span>'+(r.completed?'<span class="tag done">Completed ✓</span>':'')+'</div><h1 lang="nb">'+esc(s.title)+'</h1><p>'+esc(s.desc)+'</p><div class="row">'+(s.vocabularyPdf?'<button class="download" onclick="downloadPackPDF('+s.id+')">Download vocabulary PDF</button>':'<a class="download" href="notes/story-'+s.id+'.pdf?v='+ (s.id===46?3:2)+'" download>Download vocabulary PDF</a>')+'<button id="translation-toggle" class="secondary" aria-pressed="'+translation+'" aria-controls="story-reading" onclick="toggleTranslation()">'+(translation?'Hide':'Show')+' English translation</button></div></div>'+img(s,false)+'</section><div class="reader-grid"><div><section class="panel reader-panel"><div class="row between"><h2 style="margin:0">'+(!s.audio&&pendingStoryAudio.has(s.id)?'Read':'Read & listen')+'</h2><span class="meta">Tap any word group for its meaning</span></div>'+(s.audio?recordedAudio(s):pendingStoryAudio.has(s.id)?'':'<div class="audio"><div class="row"><button class="primary" onclick="playStory('+s.id+')">▶ Listen to story</button><button onclick="stopAudio()">■ Stop</button><label for="speed" class="meta">Speed</label><select id="speed" onchange="rate=Number(this.value)"><option value=".7" '+(rate===.7?'selected':'')+'>Slow</option><option value=".9" '+(rate===.9?'selected':'')+'>Natural</option><option value="1.05" '+(rate===1.05?'selected':'')+'>Faster</option></select></div><small id="audio-status" role="status">'+esc(audioMessage||'Audio uses a Norwegian voice on your device, if installed.')+'</small></div>')+'<div id="story-reading" class="reading-text">'+s.paragraphs.map((p,pi)=>'<section class="reading-paragraph"><p lang="nb">'+p.map(seg=>phraseButton(s,i++,seg)).join(' ')+'</p><div class="paragraph-translation" lang="en"'+(translation?'':' hidden')+'><span class="translation-label">English</span><p>'+esc(s.translations?.[pi]||p.map(x=>x.e).join(' '))+'</p></div></section>').join('')+'</div><div class="row between"><button class="secondary" onclick="markRead('+s.id+')">'+(r.completed?'✓ Marked as read':'Mark as read')+'</button><span class="hint">Use the dictionary for unfamiliar expressions.</span></div></section><section class="panel quiz" id="quiz"><h2>Do you understand?</h2><p>Choose the best answer in Norwegian.</p>'+(r.quizSubmitted&&(r.quizCount??3)<s.quiz.length?'<p class="hint">Your earlier '+r.score+'/'+(r.quizCount??3)+' result is saved. Two new questions have been added.</p>':'')+s.quiz.map((q,j)=>'<fieldset><legend lang="nb">'+(j+1)+'. '+esc(q.q)+'</legend>'+q.options.map((o,k)=>'<label lang="nb" class="choice '+(submitted[s.id]?(q.correct===k?'correct':choices[j]===k?'incorrect':''):'')+'"><input type="radio" name="q'+j+'" '+(choices[j]===k?'checked':'')+' onchange="choose('+s.id+','+j+','+k+')"><span>'+esc(o)+'</span></label>').join('')+'</fieldset>').join('')+'<button class="primary" onclick="grade('+s.id+')">Submit answers</button>'+(submitted[s.id]?'<div class="result" aria-live="polite"><strong>'+s.quiz.filter((q,j)=>choices[j]===q.correct).length+'/'+s.quiz.length+' correct</strong><p>Story completed. Correct answers are highlighted in green. Try again whenever you like.</p></div>':'')+'</section>'+culturalNote(s)+'<div class="row between" style="margin-top:20px"><a class="download" href="#library">Back to library</a>'+(nextStory(s)?'<button class="primary" onclick="go(\'read/'+nextStory(s).id+'\')">Next story</button>':'')+'</div></div><aside id="dictionary" class="panel dict"></aside></div><div id="mobile-dict"></div>';
}
function toggleTranslation(){
 translation=!translation;
 const btn=document.getElementById('translation-toggle'), boxes=document.querySelectorAll('.paragraph-translation');
 if(btn){btn.textContent=(translation?'Hide':'Show')+' English translation';btn.setAttribute('aria-pressed',String(translation))}
 boxes.forEach(box=>box.hidden=!translation);
 if(translation&&boxes.length)boxes[0].scrollIntoView({block:'nearest',behavior:'smooth'});
}
function selectPhrase(id,i){selected={id,i};let buttons=document.querySelectorAll('.word');buttons.forEach(b=>b.classList.toggle('selected',Number(b.dataset.i)===i));drawDictionary()}
function drawDictionary(){
 const d=document.querySelector('#dictionary'), m=document.querySelector('#mobile-dict');if(!d)return;const s=story(route().id);let seg=selected?.id===s.id?getSeg(s.id,selected.i):null;
 const focus=segments(s).map((x,i)=>({x,i})).filter(({x})=>x.focus).slice(0,15);
 const content=seg?'<div class="definition"><div class="term" lang="nb">'+esc(seg.n)+'</div><p>'+esc(seg.e)+'</p>'+(seg.note?'<p class="hint">'+esc(seg.note)+'</p>':'')+'</div><div class="dict-actions"><button onclick="speakPhrase('+s.id+','+selected.i+')">▶ Pronounce phrase</button><button class="primary" onclick="savePhrase('+s.id+','+selected.i+')">'+(state.saved[keyFor(s.id,selected.i)]?'✓ Saved to my words':'+ Save to my words')+'</button></div>':'<p>Click a word or phrase in the story to reveal its English meaning in context.</p>';
 d.innerHTML='<h2>Reading dictionary</h2>'+content+'<hr style="border:0;border-top:1px solid var(--line);margin:20px 0"><h3>Key expressions</h3><div class="focus-list">'+focus.map(({x,i})=>'<button lang="nb" onclick="selectPhrase('+s.id+','+i+')">'+esc(x.n)+'</button>').join('')+'</div><p class="hint" style="margin-top:14px">Related words are grouped when a phrase is more useful than a literal translation.</p>';
 m.innerHTML=seg?'<div class="mobile-dict"><div class="row between"><b>Meaning in context</b><button class="small-button" onclick="closeDictionary()">Close</button></div>'+content+'</div>':'';
}
function closeDictionary(){selected=null;document.querySelectorAll('.word').forEach(b=>b.classList.remove('selected'));drawDictionary()}
function keyFor(id,i){return id+':'+i}
function savePhrase(id,i){const x=getSeg(id,i),k=keyFor(id,i);if(!state.saved[k])state.saved[k]={id,i,n:x.n,e:x.e,streak:0,due:Date.now()};persist();drawDictionary();toast('Saved to your vocabulary notebook.')}
function markRead(id){if(!story(id)||story(id).locked)return;state.read[id]={...currentRead(id),completed:true};persist();render();toast('Story marked as read.')}
function choose(id,j,k){quizDraft[id][j]=k;submitted[id]=false;state.read[id]={...currentRead(id),answers:quizDraft[id].slice(),quizSubmitted:false};persist();document.querySelectorAll('.choice').forEach(e=>e.classList.remove('correct','incorrect'));document.querySelector('#quiz .result')?.remove()}
function grade(id){const s=story(id),a=quizDraft[id]||[];if(!s||s.locked||!s.quiz?.length)return;if(!s.quiz.every((q,i)=>Number.isInteger(a[i])&&a[i]>=0&&a[i]<q.options.length)){toast('Choose an answer for all '+s.quiz.length+' questions.');return}const score=s.quiz.filter((q,j)=>a[j]===q.correct).length;state.read[id]={...currentRead(id),answers:a.slice(),quizSubmitted:true,score,quizCount:s.quiz.length,completed:true};submitted[id]=true;persist();render();document.querySelector('#quiz .result')?.scrollIntoView({block:'nearest',behavior:'smooth'});toast('Answers saved. Story completed!')}
function voices(){if('speechSynthesis'in window)voiceList=speechSynthesis.getVoices()}
voices();if('speechSynthesis'in window)speechSynthesis.onvoiceschanged=voices;
function audioStatus(msg){audioMessage=msg;const area=document.querySelector('#audio-status');if(area)area.textContent=msg;else toast(msg)}
function speakText(text,speed){if(!('speechSynthesis'in window)||!('SpeechSynthesisUtterance'in window)){audioStatus('Speech synthesis is unavailable in this browser.');return}voices();const v=voiceList.find(v=>/^nb[-_]/i.test(v.lang)||/^nb$/i.test(v.lang))||voiceList.find(v=>/^no[-_]/i.test(v.lang)||/^no$/i.test(v.lang));if(!v){audioStatus('No Norwegian voice found. Install a Norwegian Bokmål voice on your device.');return}speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(text);u.lang='nb-NO';u.voice=v;u.rate=speed;u.onstart=()=>audioStatus('Playing Norwegian audio…');u.onend=()=>audioStatus('Audio finished.');u.onerror=e=>{if(e.error!=='interrupted'&&e.error!=='canceled')audioStatus('Audio could not play. Try a different browser or device voice.')};speechSynthesis.speak(u)}
let speechRun=0;
function playStory(id){
 const s=story(id);if(s.audio){const a=document.getElementById('story-audio');if(!a)return;setRecordedRate(rate);if(a.paused){a.play().catch(()=>audioStatus('Audio could not play. Please try again.'))}else a.pause();return}
 const chunks=s.paragraphs.map(p=>p.map(t=>t.n).join(' '));
 if(!('speechSynthesis'in window)||!('SpeechSynthesisUtterance'in window)){audioStatus('Speech synthesis is unavailable in this browser.');return}
 voices();const v=voiceList.find(v=>/^(nb|no)([-_]|$)/i.test(v.lang));if(!v){audioStatus('No Norwegian voice found. Install a Norwegian Bokmål voice on your device.');return}
 const run=++speechRun;speechSynthesis.cancel();let i=0;
 function advance(){if(run!==speechRun)return;if(i>=chunks.length){audioStatus('Audio finished.');return}
 const u=new SpeechSynthesisUtterance(chunks[i]);u.lang='nb-NO';u.voice=v;u.rate=rate;u.onstart=()=>audioStatus('Playing paragraph '+(i+1)+' of '+chunks.length+'…');u.onend=()=>{i++;advance()};u.onerror=e=>{if(run===speechRun&&e.error!=='interrupted'&&e.error!=='canceled')audioStatus('Audio could not play. Try a different browser or device voice.')};speechSynthesis.speak(u)}
 advance()
}
function speakPhrase(id,i){document.getElementById('story-audio')?.pause();speechRun++;speakText(getSeg(id,i).n,.82)}
function stopAudio(){const a=document.getElementById('story-audio');if(a){a.pause();a.currentTime=0}speechRun++;if('speechSynthesis'in window)speechSynthesis.cancel();audioStatus('Audio stopped.')}
function vocabPage(){let list=saved();return '<div class="eyebrow">Your vocabulary</div><h1>My words & phrases</h1><p>Everything you save while reading appears here with its contextual meaning and source story.</p><div class="row between" style="margin-bottom:20px"><span class="meta">'+list.length+' saved · '+due().length+' due for review</span><div class="row"><button onclick="exportVocab()" '+(!list.length?'disabled':'')+'>Download CSV</button><button class="primary" onclick="go(\'review\')">Review flashcards</button></div></div>'+(list.length?'<div class="vocab-grid">'+list.map(v=>'<article class="vocab-card"><div class="row between"><span class="tag">'+story(v.id).level+'</span><button class="small-button" onclick="removeSaved('+v.id+','+v.i+')">Remove</button></div><h3 lang="nb">'+esc(v.n)+'</h3><p>'+esc(v.e)+'</p><div class="row"><button class="small-button" onclick="speakPhrase('+v.id+','+v.i+')">▶ Listen</button><a class="read-link" href="#read/'+v.id+'">'+esc(story(v.id).title)+'</a></div><p class="hint" style="margin:10px 0 0;min-height:auto">'+(v.due>Date.now()?'Next review '+new Date(v.due).toLocaleDateString():'Ready to review')+'</p></article>').join('')+'</div>':'<div class="empty"><h2>Your notebook is empty</h2><p>Open a story, tap a word or phrase, and select Save to my words.</p><button class="primary" onclick="go(\'library\')">Explore stories</button></div>')}
function removeSaved(id,i){delete state.saved[keyFor(id,i)];persist();render();toast('Removed from notebook.')}
function download(name,content,mime){const u=URL.createObjectURL(new Blob([content],{type:mime})),a=document.createElement('a');a.href=u;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),5000)}
function exportVocab(){const csv=x=>'"'+String(x).replace(/"/g,'""')+'"';download('my-norwegian-vocabulary.csv','\uFEFF'+[['Norwegian','English','Story'],...saved().map(v=>[v.n,v.e,story(v.id).title])].map(row=>row.map(csv).join(',')).join('\r\n'),'text/csv;charset=utf-8')}
function reviewPage(){let list=flashMode==='due'?due():saved(),v=list[flashIndex%Math.max(1,list.length)];return '<div class="eyebrow">Spaced repetition</div><h1>Flashcard review</h1><p>Recall the English meaning before revealing it. Familiar cards return at gradually longer intervals.</p><div class="row"><button class="filter '+(flashMode==='due'?'active':'')+'" onclick="setFlashMode(\'due\')">Due today ('+due().length+')</button><button class="filter '+(flashMode==='all'?'active':'')+'" onclick="setFlashMode(\'all\')">All cards ('+saved().length+')</button></div>'+(v?'<section class="panel review"><span class="meta">'+((flashIndex%list.length)+1)+' of '+list.length+' · '+esc(story(v.id).title)+'</span><div class="term" lang="nb">'+esc(v.n)+'</div><button onclick="speakPhrase('+v.id+','+v.i+')">▶ Listen</button>'+(revealed?'<div class="definition"><p>'+esc(v.e)+'</p></div><div class="row" style="justify-content:center"><button onclick="rateCard('+v.id+','+v.i+',false)">Review again</button><button class="primary" onclick="rateCard('+v.id+','+v.i+',true)">I knew it</button></div>':'<p style="margin:20px 0">What does it mean?</p><button class="primary" onclick="revealed=true;render()">Reveal meaning</button>')+'</section>':'<div class="empty" style="margin-top:20px"><h2>'+ (saved().length?'All reviews complete today':'Save your first word')+'</h2><p>'+ (saved().length?'You can review all cards anytime or discover a new story.':'You need saved vocabulary before reviewing.')+'</p><button onclick="go(\'library\')">Explore stories</button></div>')}
function setFlashMode(mode){flashMode=mode;flashIndex=0;revealed=false;render()}
function rateCard(id,i,ok){let v=state.saved[keyFor(id,i)];if(!v)return;v.streak=ok?(v.streak||0)+1:0;v.due=Date.now()+(ok?[0,1,3,7,14,30][Math.min(v.streak,5)]*DAY:10*60000);persist();if(flashMode==='all')flashIndex++;revealed=false;render();toast(ok?'Scheduled for a later review.':'Scheduled in 10 minutes.')}
function progressPage(){const accessibleIds=new Set(accessibleStories().map(s=>s.id));let marks=Object.entries(state.read).filter(([id,r])=>accessibleIds.has(Number(id))&&r.quizSubmitted&&Number.isInteger(r.score));let average=pct(marks.reduce((t,[,r])=>t+r.score,0),marks.reduce((t,[,r])=>t+(r.quizCount??3),0));return '<div class="eyebrow">Your reading journey</div><h1>Reading progress</h1><div class="stats"><div class="stat"><strong>'+completed()+'/'+accessibleStories().length+'</strong><span>Completed stories</span></div><div class="stat"><strong>'+ (marks.length?average+'%':'—')+'</strong><span>Average comprehension</span></div><div class="stat"><strong>'+saved().length+'</strong><span>Saved words & phrases</span></div></div><div class="split"><section class="panel"><h2>By level</h2><p class="hint">Progress counts the stories you can currently access. Mark a story as read or submit all comprehension answers to complete it.</p>'+LEVELS.map(l=>{const all=accessibleStories().filter(s=>s.level===l),done=all.filter(s=>state.read[s.id]?.completed).length;return '<div class="progress-row"><b>'+l+'</b><div class="progressbar"><i style="width:'+pct(done,all.length)+'%"></i></div><span class="meta">'+done+' / '+all.length+'</span></div>'}).join('')+'<p class="hint">'+STORIES.filter(s=>s.archived&&state.read[s.id]?.completed).length+' archived A1 readings completed (kept separately).</p><h3>Comprehension results</h3>'+(marks.length?marks.map(([id,r])=>'<div class="row between" style="margin:10px 0"><a href="#read/'+id+'">'+esc(story(id).title)+'</a><b>'+r.score+'/'+(r.quizCount??3)+'</b></div>').join(''):'<p>No quizzes checked yet.</p>')+'</section><section class="panel"><h2>Back up your progress</h2><p>Your vocabulary and reading progress are stored in this browser. There is no account sync; clearing browser data can remove them.</p><div class="row"><button class="primary" onclick="backup()">Export backup</button><button onclick="document.querySelector(\'#restore\').click()">Restore backup</button></div><p class="hint" style="margin-top:20px">Six graded reading collections are available, from A1 to C2. The library is independent of Astrid i Norge and the language academy. AI or a paid API is not used during reading.</p></section></div>'}
function backup(){download('runa-reading-backup.json',JSON.stringify(state,null,2),'application/json');toast('Backup downloaded.')}
document.querySelector('#restore').addEventListener('change',async e=>{try{let f=e.target.files[0];if(!f)return;let x=JSON.parse(await f.text());if(x.version!==1||!x.saved||!x.read||Array.isArray(x.saved)||Array.isArray(x.read))throw Error();const clean=defaults();for(const [id,r] of Object.entries(x.read)){if(!story(id)||typeof r!=='object'||!r)continue;clean.read[id]={completed:r.completed===true,quizSubmitted:r.quizSubmitted===true,quizCount:r.quizCount===(story(id).quiz?.length??r.quizCount??3)?r.quizCount:3,score:Number.isInteger(r.score)&&r.score>=0&&r.score<=(r.quizCount===(story(id).quiz?.length??r.quizCount??3)?r.quizCount:3)?r.score:undefined,answers:Array.isArray(r.answers)?r.answers.slice(0,(story(id).quiz?.length??r.quizCount??3)).map(v=>Number.isInteger(v)&&v>=0&&v<=2?v:null):[]}}clean.saved=x.saved;clean.contentRevision=x.contentRevision;normalizeContent(clean);clean.last=story(x.last)?.id||null;if(!confirm('Replace current reading progress and vocabulary with this backup?'))return;state=clean;quizDraft={};submitted={};persist();render();toast('Backup restored.')}catch{toast('Please choose a valid reading library backup.')}finally{e.target.value=''}})
window.addEventListener('hashchange',()=>{if('speechSynthesis'in window)speechSynthesis.cancel();selected=null;translation=false;audioMessage='';flashIndex=0;revealed=false;render();updateCards();window.scrollTo(0,0);app.focus({preventScroll:true})});
render();updateCards();restoreBeginner();
