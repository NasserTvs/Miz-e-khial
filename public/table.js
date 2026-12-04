const $=s=>document.querySelector(s), fa=n=>Number(n).toLocaleString('fa-IR',{useGrouping:false})
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const digits=s=>s.replace(/[۰-۹]/g,c=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(c))).replace(/[٠-٩]/g,c=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(c)))
let state=null,session=null,chosen=null,busy=false,polling=false,seq=0,signature='',noticeTimer
const modal=$('#modal'),content=$('#content')
function notify(s){$('#status').textContent=s;clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>$('#status').textContent='',4500)}
function openModal(html,wide=false){content.innerHTML=html;modal.classList.toggle('wide',wide);if(!modal.open)modal.showModal()}
$('#close').onclick=()=>modal.close()
modal.addEventListener('click',e=>{if(e.target===modal&&e.offsetX<0)modal.close()})
function classic(){return state && state.phase!=='lobby' && state.edition!==2}
function asset(id,thumbnail=false){
  const directory=classic()?'./cards/':thumbnail?'./paintings/thumb/':'./paintings/'
  return directory+id+'.webp'
}
const lens='<svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"><circle cx="10" cy="10" r="6.5"/><path d="m15 15 6 6M7 10h6m-3-3v6"/></svg>'
function tile(id,attr='',priority=false){
  const label='کارت '+fa(id+1)
  return '<div class="cardframe"><button type="button" class="art" data-card="'+id+'" aria-label="'+label+'" '+attr+'><img loading="'+(priority?'eager':'lazy')+'" fetchpriority="'+(priority?'high':'auto')+'" decoding="async" src="'+asset(id,true)+'" alt=""></button><button class="lens" type="button" data-zoom="'+id+'" aria-label="بزرگ‌نمایی '+label+'">'+lens+'</button></div>'
}
const viewer=$('#viewer')
function showArt(id){
  $('#viewTitle').textContent='تصویر کارت';$('#viewImage').alt='تصویر کارت';$('#viewImage').src=asset(id)
  if(!viewer.open)viewer.showModal()
}
document.addEventListener('error',event=>{
  const image=event.target
  if(!(image instanceof HTMLImageElement)||!image.closest('#room, #viewer'))return
  const tries=Number(image.dataset.retries||0)
  if(tries>=2)return
  image.dataset.retries=String(tries+1)
  const src=image.src
  setTimeout(()=>{if(image.isConnected&&image.src===src)image.src=src},800*(tries+1))
},true)
$('#closeView').onclick=()=>viewer.close()
viewer.onclick=e=>{if(e.target===viewer)viewer.close()}
document.addEventListener('click',e=>{
  const zoom=e.target.closest('[data-zoom]')
  if(zoom){e.stopPropagation();showArt(+zoom.dataset.zoom)}
},true)
function gallery(){openModal('<h2>نگارخانهٔ کارت‌ها</h2><div class="grid">'+Array.from({length:104},(_,i)=>tile(i)).join('')+'</div>',true)}
$('#gallery').onclick=gallery
content.addEventListener('click',e=>{const b=e.target.closest('[data-card]');if(b)showArt(+b.dataset.card)})
$('#samples').onclick=e=>{const b=e.target.closest('[data-card]');if(b)showArt(+b.dataset.card)}
function samples(){$('#samples').innerHTML=[80,88,92,98,79].map(id=>tile(id)).join('')}
samples()
$('#rules').onclick=()=>openModal('<h2>راهنمای بازی</h2><p><b>آماده شدن</b> — میزبان میز می‌سازد و لینک دعوت را برای دوستانش می‌فرستد. هر نفر پنج کارت خصوصی دارد و دو بار قصه‌گو می‌شود.</p><p><b>سه تا هشت نفر</b> — قصه‌گو یک کارت و یک سرنخ انتخاب می‌کند. دیگران هر کدام یک کارت هم‌خوان می‌گذارند. کارت‌ها بُر می‌خورند و همه به‌جز قصه‌گو، کارت او را حدس می‌زنند. رأی به کارت خودت مجاز نیست.</p><p><b>امتیاز</b> — اگر بعضی درست حدس بزنند، قصه‌گو و هر حدس‌زنِ درست سه امتیاز می‌گیرند. اگر همه یا هیچ‌کس درست نگویند، هر حدس‌زن دو امتیاز می‌گیرد. هر رأی به کارت گمراه‌کننده هم یک امتیاز برای صاحب آن دارد.</p><p><b>بازی دونفره</b> — با هم یک تیم هستید. دو کارت تصادفی کنار کارت قصه‌گو می‌آید. هر حدس درست برای هر دو نفر دو امتیاز دارد. هدف چهار حدس درست از چهار دور است.</p>')
async function api(body){if(playMode==='local')return (await nearby()).action(body);return serverApi(body)}
class RoomConnectionError extends Error {}
async function serverApi(body){
  const controller=new AbortController()
  const timer=setTimeout(()=>controller.abort(),15000)
  try{
    const response=await fetch(onlineEndpoint,{
      method:'POST',credentials:'omit',headers:{'Content-Type':'text/plain;charset=UTF-8'},
      body:JSON.stringify(body),signal:controller.signal
    })
    const data=await response.json()
    if(data.error)throw new Error(data.error)
    if(!response.ok||!data.state)throw new RoomConnectionError('سرور بازی پاسخ قابل استفاده نداد.')
    return data
  }catch(error){
    if(error instanceof TypeError||error instanceof SyntaxError||controller.signal.aborted){
      throw new RoomConnectionError('مرورگر نتوانست پاسخ سرور بازی را دریافت کند.')
    }
    throw error
  }finally{clearTimeout(timer)}
}
function showEntryError(form,error,join){
  const box=form.querySelector('.error')
  box.textContent=error.message||'ارتباط برقرار نشد.'
  if(!(error instanceof RoomConnectionError)||location.origin===new URL(onlineEndpoint,location.href).origin)return
  const url=new URL('https://stozhit-mah-khial.leapingknack64.chatgpt.site/game')
  url.searchParams.set('online',join?'join':'create')
  if(join){const code=digits(form.elements.code.value.trim());if(/^\d{6}$/.test(code))url.searchParams.set('room',code)}
  const link=document.createElement('a')
  link.href=url.href;link.textContent=join?'ورود از مسیر مستقیم بازی':'ساخت میز از مسیر مستقیم بازی'
  box.append(document.createElement('br'),link)
}
const invited=new URL(location.href).searchParams.get('room')
function entry(join=false){
  playMode='online'
  openModal('<h2>'+(join?'ورود به میز':'ساخت میز جدید')+'</h2><form id="entry"><label>نام بازیکن<input name="name" maxlength="20" autocomplete="nickname" placeholder="نام شما" required></label>'+(join?'<label>کد شش‌رقمی میز<input name="code" inputmode="numeric" dir="ltr" maxlength="6" required value="'+esc(invited&&/^\d{6}$/.test(invited)?invited:'')+'"></label>':'')+'<p role="alert" class="error"></p><button class="primary">'+(join?'ورود به بازی':'ساخت میز')+'</button></form>')
  $('#entry').onsubmit=async e=>{e.preventDefault();const f=e.target,b=f.querySelector('button');b.disabled=true
    try{const d=await api({action:join?'join':'create',name:f.elements.name.value,code:join?digits(f.elements.code.value.trim()):undefined})
      session={code:d.code,token:d.token};rememberSeat();history.replaceState(null,'',location.pathname);localStorage.setItem('khial.session',JSON.stringify(session));modal.close();receive(d.state)
    }catch(err){showEntryError(f,err,join)}finally{b.disabled=false}}
}
$('#make').onclick=()=>chooseLocal().catch(e=>notify(e.message));$('#enter').onclick=chooseOnline
modal.addEventListener('close',endPair)
const warmed=new Set()
function warmCards(ids){
  for(const id of ids){
    const src=asset(id,true)
    if(warmed.has(src))continue
    warmed.add(src)
    const image=new Image()
    image.onerror=()=>warmed.delete(src)
    image.src=src
  }
}
function rememberSeat(){
  sessionStorage.setItem('khial.activeSeat',JSON.stringify(session))
  sessionStorage.removeItem('khial.atHome')
}
let clockOffset=0,nextTick=0
function receive(s){
  const {clockNow,...snapshot}=s
  if(clockNow)clockOffset=clockNow-Date.now()
  const timedOut=state&&state.round===s.round&&((!state.autoPicked&&s.autoPicked)||(!state.autoVoted&&s.autoVoted))
  const sig=JSON.stringify(snapshot);if(signature===sig)return
  const fresh=!state||state.round!==s.round||state.phase!==s.phase
  if(timedOut&&!document.hidden)announceTimeout()
  if(fresh && state && !timedOut && !document.hidden)playCue(s.phase)
  const expanded=fresh?[]:[...document.querySelectorAll('#room details[open] summary')].map(x=>x.textContent)
  state=s;signature=sig;warmCards([...(s.hand||[]),...(s.board||[])]);if(fresh)chosen=null
  const draft=$('#clue')?.value,focus=document.activeElement?.id==='clue'
  render();for(const summary of document.querySelectorAll('#room details summary')){if(expanded.includes(summary.textContent))summary.parentElement.open=true}
  if(!fresh&&draft&&$('#clue')){$('#clue').value=draft;if(focus)$('#clue').focus()}
}
const actionButton=(a,t,disabled=false)=>'<button class="primary" data-action="'+a+'" '+(disabled?'disabled':'')+'>'+t+'</button>'
function render(){
  const local=playMode==='local'
  $('#home').hidden=true;const room=$('#room');room.hidden=false
  const s=state,host=s.me===0,story=s.me===s.narrator,n=s.players.length,duo=n===2
  const chips=s.players.map((p,i)=>'<span class="chip">'+esc(p.name)+(i===s.me?' · شما':'')+(s.phase==='lobby'?(i===0?' · میزبان':''):' · '+fa(p.score)+' امتیاز')+(['vote','submit'].includes(s.phase)&&p.ready?' ✓':'')+'</span>').join('')
  let inner='',cards=[],canPick=false,action=''
  if(s.phase==='lobby')inner='<h2>انتظار برای بازیکنان</h2><p>'+(local?'برای هر مهمان، دعوت تصویری جدا بساز. همه به یک وای‌فای وصل باشید.':'لینک دعوت یا کد میز را برای دوستانت بفرست.')+'</p>'+(host?actionButton('start','شروع بازی',n<2):'منتظر شروع بازی توسط میزبان باشید.')
  if(s.phase==='clue'){inner='<h2>'+(story?'نوبت قصه‌گویی توست':'قصه‌گو در حال انتخاب کارت است')+'</h2>'
    if(story){inner+='<p>یک کارت انتخاب کن و سرنخت را بنویس.</p><label><input aria-label="سرنخ" id="clue" maxlength="100" placeholder="یک واژه یا یک جمله…"></label>';cards=s.hand;canPick=true;action='clue'}}
  if(s.phase==='submit'){inner='<h2>یک کارت انتخاب کن</h2>'+(s.clue?'<p>«'+esc(s.clue)+'»</p>':'');if(!story&&s.own===undefined){cards=s.hand;canPick=true;action='submit'}else inner+='<p>منتظر انتخاب بقیهٔ بازیکنان هستیم.</p>'}
  if(s.phase==='vote'){inner='<h2>کدام کارت مال قصه‌گوست؟</h2>'+(s.clue?'<p>«'+esc(s.clue)+'»</p>':'');cards=s.board;canPick=!story&&!s.voted
    if(canPick)action='vote';else inner+='<p>'+(s.voted?'رأی شما ثبت شد. ':'')+'منتظر پایان رأی‌گیری هستیم.</p>'}
  if(s.phase==='result'){inner='<h2>نتیجهٔ این دور</h2><p>کارت قصه‌گو'+(s.clue?' برای «'+esc(s.clue)+'»':'')+'</p><div class="answer">'+tile(s.answer,'disabled')+'</div><p>'+s.players.map(p=>esc(p.name)+' ‌'+fa(p.gain)+' امتیاز').join('، ')+'</p>'+(host?actionButton('next',s.round===2*n?'دیدن نتیجهٔ نهایی':'دور بعد'):'میزبان بازی را ادامه می‌دهد.')}
  if(s.phase==='result'&&s.reveal){
    const revealed=s.reveal.map(({card,owner,voters})=>{
      const ownerName=owner===-1?'از دستهٔ کارت‌ها':esc(s.players[owner].name)
      const caption=(card===s.answer?'✦ کارت قصه‌گو · ':'')+ownerName
      const votes=voters.length?'رأی '+voters.map(i=>esc(s.players[i].name)).join('، '):'بدون رأی'
      return '<div class="revealcard">'+tile(card,'disabled')+'<strong>'+caption+'</strong><small>'+votes+'</small></div>'
    })
    inner+='<details class="help"><summary>کارت‌ها و رأی‌های این دور</summary><div class="grid">'+revealed.join('')+'</div></details>'
  }
  if(s.phase==='end'){const best=Math.max(...s.players.map(p=>p.score));inner='<h2>پایان بازی</h2><p>'+(duo?'با هم '+fa(best/2)+' بار از چهار دور درست حدس زدید.':'برنده'+(s.players.filter(p=>p.score===best).length>1?'‌های مشترک':'')+' با '+fa(best)+' امتیاز '+s.players.filter(p=>p.score===best).map(p=>esc(p.name)).join(' و '))+'</p>'+(host?actionButton('replay','بازی دوباره'):'منتظر شروع دوباره توسط میزبان باشید.')}
  if(s.deadline)inner+='<p id="turnClock" role="timer" dir="rtl"></p>'
  if(s.autoVoted)inner+='<p>پایان زمان · رأی شما به‌صورت تصادفی ثبت شد.</p>'
  else if(s.autoPicked)inner+='<p>پایان زمان · کارت شما به‌صورت تصادفی انتخاب شد.</p>'
  if(cards.length)inner+='<div class="grid">'+cards.map(id=>tile(id,(!canPick||s.phase==='vote'&&id===s.own?'disabled':'')+(id===chosen?' aria-pressed="true"':''),true)).join('')+'</div>'
  if(action)inner+='<div class="actions">'+actionButton(action,{clue:'ثبت کارت و سرنخ',submit:'ثبت کارت',vote:'ثبت رأی'}[action],chosen===null)+'</div>'
  if(['vote','result','submit','clue'].includes(s.phase)&&!(canPick&&s.phase!=='vote'))inner+='<details class="help"><summary>کارت‌های دست من</summary><div class="grid">'+s.hand.map(id=>tile(id,'disabled')).join('')+'</div></details>'
  if(['submit','vote'].includes(s.phase)&&s.own!==undefined&&!cards.includes(s.own)){
    inner+='<details class="help"><summary>کارت انتخاب‌شدهٔ من</summary><div class="answer">'+tile(s.own,'disabled')+'</div></details>'
  }
  room.innerHTML='<div class="panel"><div class="roomhead"><h2>میز <b class="code">'+(local?'حضوری':fa(session.code))+'</b></h2><button class="secondary" id="invite" '+(local&&!host?'hidden':'')+'>'+(local?'دعوت با کد تصویری':'کپی لینک دعوت')+'</button>'+(!local?'<button class="secondary" id="showQR">نمایش کد تصویری</button>':'')+'</div><p>'+(s.phase==='lobby'?fa(n)+' نفر از ۸ نفر حاضرند':'دور '+fa(s.round)+' از '+fa(n*2)+' · قصه‌گو '+esc(s.players[s.narrator].name))+'</p><div class="players">'+chips+'</div></div><div class="panel">'+inner+'</div><button class="textbutton" id="leave">بازگشت به صفحهٔ میزها</button>'
  updateClock();
  const stageTitles={clue:'قصه‌گویی',submit:'انتخاب کارت',vote:'رأی‌گیری',result:'نتیجهٔ دور'}
  if(stageTitles[s.phase]){
    const stages=Object.keys(stageTitles).filter(key=>!duo||key!=='submit')
    const marker=document.createElement('ol');marker.className='stages';marker.setAttribute('aria-label','مراحل دور')
    marker.innerHTML=stages.map((key,i)=>'<li '+(key===s.phase?'aria-current="step"':i<stages.indexOf(s.phase)?'class="done"':'')+'>'+stageTitles[key]+'</li>').join('')
    room.querySelectorAll('.panel')[1].prepend(marker)
  }
  room.querySelector('[aria-pressed="true"]')?.classList.add('selected')
  if($('#showQR'))$('#showQR').onclick=onlineInvitation
  $('#invite').onclick=async()=>{if(local){await hostPair();return}const u=new URL('game.html',location.href);u.searchParams.set('room',session.code);try{await navigator.clipboard.writeText(u.href);notify('لینک دعوت کپی شد.')}catch{openModal('<h2>لینک دعوت</h2><input readonly dir="ltr" value="'+esc(u.href)+'">');content.querySelector('input').select()}}
  $('#leave').onclick=()=>{openModal('<h2>بازگشت به میزها؟</h2><p>جای شما روی میز حفظ می‌شود. با گزینهٔ «ادامهٔ بازی» برمی‌گردید.</p><button class="primary" id="confirm">بازگشت</button>');$('#confirm').onclick=()=>{sessionStorage.setItem('khial.atHome','1');seq++;state=null;signature='';room.hidden=true;$('#home').hidden=false;modal.close();resumeButton()}}
}
$('#room').onclick=async e=>{const card=e.target.closest('[data-card]');if(card&&!card.disabled){chosen=+card.dataset.card;$('#room').querySelectorAll('[data-card]').forEach(x=>{x.classList.toggle('selected',x===card);x.setAttribute('aria-pressed',String(x===card))});const confirm=$('#room [data-action]');if(confirm)confirm.disabled=false;return}
  const btn=e.target.closest('[data-action]');if(!btn||busy)return;busy=true;seq++;btn.disabled=true
  try{const d=await api({...session,action:btn.dataset.action,round:state.round,card:chosen,clue:$('#clue')?.value});receive(d.state)}
  catch(err){notify(err.message);btn.disabled=false}finally{busy=false}}
function resumeButton(){if(!session||$('#resume'))return;const b=document.createElement('button');b.id='resume';b.className='secondary';b.textContent='ادامهٔ بازی';$('#home .actions').append(b);b.onclick=restore}
async function restore(){
  playMode=session?.local?'local':'online'
  try{
    if(session.local){
      const lan=await nearby()
      if(session.host){enterLocal(lan.resume());return}
      if(!lan.connected()){
        guestPair(session.name,'')
        return
      }
    }
    const result=await api({...session,action:'state'})
    rememberSeat()
    receive(result.state)
  }catch(error){notify(error.message);resumeButton()}
}
try{
  session=JSON.parse(sessionStorage.getItem('khial.activeSeat'))
  if(!session){
    const host=JSON.parse(sessionStorage.getItem('khial.nearby.host.v1'))
    session=host?{code:host.table,local:true,host:true}:JSON.parse(localStorage.getItem('khial.session'))
  }
}catch{}
const intent=new URL(location.href).searchParams.get('online')
if(location.hash.startsWith('#local='))chooseLocal(location.hash.slice(7)).catch(e=>notify(e.message))
else if(invited&&invited!==session?.code)entry(true)
else if(intent==='create'&&!sessionStorage.getItem('khial.activeSeat'))entry(false)
else if(intent==='join'&&!sessionStorage.getItem('khial.activeSeat'))entry(true)
else if(session){
  if(sessionStorage.getItem('khial.atHome'))resumeButton()
  else restore()
}
setInterval(async()=>{if(playMode==='local'||!state||!session||busy||polling||document.hidden)return;polling=true;const id=seq;try{const d=await api({...session,action:'state'});if(id===seq&&!busy)receive(d.state)}catch{if(state)notify('ارتباط با میز قطع است. در حال اتصال دوباره…')}finally{polling=false}},1850)

// صداهای کوتاه با ساز مجازی روی دستگاه بازیکن پخش می‌شوند.
function updateClock(){
  const el=document.getElementById('turnClock')
  if(!state?.deadline||!el)return
  const left=Math.max(0,state.deadline-Date.now()-clockOffset)
  const warning={clue:20000,submit:15000,vote:30000}[state.phase]
  const regular=left>warning
  const seconds=Math.ceil((regular?left-warning:left)/1000)
  const time=fa(Math.floor(seconds/60))+'٫'+String(seconds%60).padStart(2,'0').replace(/\d/g,n=>'۰۱۲۳۴۵۶۷۸۹'[n])
  el.textContent=(regular?'زمان باقی‌مانده':'فرصت نهایی')+' · '+time.replace('٫',':')
  const picking=state.phase==='clue'?state.narrator===state.me:state.narrator!==state.me&&(state.phase==='vote'?!state.voted:state.own===undefined)
  if(!regular&&left>0&&picking&&!document.hidden&&performance.now()>=nextTick){
    nextTick=performance.now()+(left>7000?1000:left>3000?500:250)
    playCue('tick')
  }
}
setInterval(updateClock,120)
let finishClip
function loadFinishClip(){
  if(!audioContext||finishClip)return
  const bytes=Uint8Array.from(atob('SUQzBAAAAAAAIlRTU0UAAAAOAAADTGF2ZjYxLjcuMTAzAAAAAAAAAAAAAAD/82jAAAAAAAAAAAAASW5mbwAAAA8AAAAkAAAfOAANDRQUFBsbGyIiIikpMDAwNzc3Pj4+RUVMTExTU1NZWVlgYGBnZ25ubnV1dXx8fIODioqKkZGRmJiYn5+fpqasrKyzs7O6urrBwcjIyM/Pz9bW1t3d3eTk6+vr8vLy+fn5//8AAAAATGF2YzYxLjE5AAAAAAAAAAAAAAAAJAOwAAAAAAAAHzjO3ScnAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD/82jEACmMFgQIM8wMcMoStC2G6S9++aS2K1RtSsNAawceCEEMMQtR64hyafPT55PYy4zmEMPT3/mIHpmEDyd2YQQez0/bSDgNM/fbHp/WIIGIGIPt0QCJJ3pgWnd3bRF/sgeTC08u7u9jGiIiIhyEPevdEAGuHJ3Gf47YTJp7sY2fD078RBgAVcRGPrGIc8mn4iI1iGHk7u3u2h72E4iIjD07cmVl+ENhydmIHp3sYeTYhiowHEa8hRMO8XVTOircljRVQ+NReIQmOTkCR67F8Inaj+EqHaz/82jEJC78DiAIyZL1byoUYb7Oe49+nNnd5SBQm9p3EQ27JOAUUqLPRHnAodUXslmW6bdSdisSU9TehqakqqE29J5JmG+kyyRyWTdaToVsH62pijM1Y3deajSSzSO4NtR2CA8jpCfVH255FGFGSTxRpZjekM9r/N1Jy6hhZT0vu7NWNfUDIrkuTsNqa03qWdAy0ozyYcqZ/Che1z9BdBJepozGnEMiOX2LeFwHMQ2VsUxUFwZS1W1Had+8rUORm1bj0vrzN5CUcwCtufsajc13y7SN+4XcbLv/82jEMyysCiQAwZL9V5KXPaJVOTnZcmyQPs9FHahJUvhBTmYaXRwPgkmkRnkmmW2XnUK6l2zSHll2VMh43JQ9K4tsp/p3A+3FaJC+EaWRNLaspcVaUXIGaf0yLZz2nwSyn1Wys2lXkqu9RijZGhe3GjCpKuiTE58kLdZSkCC/np+yawmLHbGfOGLlbEIL1BJII4u00jQl4+WVVH3HOVgivYkOyCM3rli1QPQ8fKWf7H58q47/uJTxa5JCvgZJjA6sSB8+uiYlFBFO5WTrshdtICCEh4t91Kj/82jESyqj7jAyeky9/hiFMibKWCke60gLEC0ztf4TPbLbHcHq/iJML0gM54yTybMg/iu68fMi8T1kH2UXXvad++UefW1TFy9N8ybembTm3xck9c9OEENJr+p1D2n2JpwYEH2YVERjIumM5AD6RlLylCRLykmprFanD+1RaiLMblZ9o3RS6Lzvc7Ums4As0KX0Rn1142lVlbeSZe+TbKWz95nPVXlyWkqy7uawiBJcERTyWoat3LCtkhPwlqFDaJFaLDciaaZVGwrFsmFTKFEoWNFYw8ZsohX/82jEazBcEiQSwZLwPihTiKdLiJdJPY3hYEtKkvhfgImtySFE0mZ/JmsW3ybxOsyDCNqeVFhqMYZU57K5FtQxhAVCpW1ag1QqJrIh46CIGR0PsrAMLzThhFdHEe8i6xMjq2I1ClMFzFQcGN1kyOjUohL39h6GXKoNwU/dPdjMqpg/B5xj7od3sbNpI2yBKhZzUsLE2NY/O5rhlPuIGiYYMcs90Icg2qoUmBMWeFOiTBc3yDyxZiEuyAwmZFJn4xQQtccCPzD2JMguV/DFNpsHwOPPTJI45Dn/82jEdC4MFiQywgzc0IH1CNFw5jQDnhyMDNLVpTsaEXMmkqcpOE2pA3plHGJyURNWTmcN0tGkaMQLMUmaDEXDChoQFFj37C6RWVoA8GY0MecqFmq+yWxtIDpYGI9MChMikRmmIYuiYhl2js2YjmDENmECK9jJEDBEmFQimzpqN80O81V4GEQw8EIYsS48ehiWvhsICECAjukpu7BGgEILGsAUGhYyQYnkcmfDUVSgszDiXKRz6zwXNuxkFU4cBXKUm9es2n43+2tKU1mpkZxiNUv0j1XJUYX/82jEhiHj+kmeYEb03ooCkCACFwo1b7aCMSK6xphdbHIoo22KGrjnyh47Tu3pHHoaeumbE8kdpeWLH5rp6ywzXbOML2sZ7YThqNFHl3I/ta32jMtmC0uX2C04dtCcS3WyaUoLRUSHUEBJtewkiSoYTvH8dBmaJH3awu9WBpqcmEsqYyxAdHtbJLF0cjV8rFkssFYybLOmp2WFC13jCFejOCUqUbVDblDLiEnbSoY4PIaE5UTj9iyeMvL0TuMUtd95zmE2XJq9pDSLDNhNVGYni9xerc7k6G7/82jEyTgkFhgTWGAAL9sZuuHbkB3ax0w8fOE4+Q44BFNo4236BAJAKscQBwyyE2fLPvzxIHdtWtiJw4abxNRl+47dOKjjeC6OT8Qjb+3T73zu7Tupb1azqku2dmucHYvHKLHXn2MMr36w5nfOK3NOHNkYAwwuxzX9wqWsN3u4mTBtTiit6dcXw3r//HPd6cq9nDGkzNnTOhTaJDKCEKGUdt7/ueWqlm39+Mbv0eKYi9DFkTMnTMgzQCkNG0nvnq1W9Y7vmXLditc1fzwnMa/asYhxuRcBJAz/82jEs010FjTJm9AAaTM2lNKLOUwNAWAxwMN7ytVM7md27LMr0zeypK1em5hu5ep7c9hjsQAgwIY0KBgaSZaxqyRYcMdBdBEPAAgHFDRm+WKLtq12rUu6z5zl67Vlnbv42MtYd3bsYVs/vYWruBmTIGTmYEIKNMZe5bzl4C0COBiwpgwZfNCBrcLQSGABF6IAECAIIYRJkMBABMyBQ4YIZCXxSnOS0al0CY0zgQoXqhaskuCWCAyRFp72ILAAo5ZBrLBSIBZmtSgTaY1mmOoo1V5E2pkctnD/82jESD2jboo/mMgBesA7m+gd+IabkzJNRzYlXONceIYbCZp2X1fGPRqNQPM0ku+kjTcozEsKXHPd+V4Q7S8v1vpJ3nMOVPgiIzN/CW1p6/2Adao91edpHBlH3M6a3Vp8pVulu7pZblav67fn6uGWXMce2pTBlmVVamPL3MsMcdZZbxpa0upvxxys5dpbVbP8dZ953Kfofq571l3LHfP3/P1l/6//3jS6pqbgL/uhlaKnHzpj55sXClBg2oALgK0s5jJFS7f0VPc+Or4dOKV1U6KAV8q4ZQv/82jEHC675p1X2WgBvR7V4k+KXmCEwEtMACkawDSGwQxKRzATxRAoo6DBAQwAMhJyoHGTBKgmgwgc0OIWgW8aBgS6ThLDQuj4OEcaRLF8wJAzckEaBgplLztCmpBbJmDoKJFI0QNqOgg6DoWug7qZSzBUyOsyS6Rrsjo0WdltRZ7KTW3/6mVs3Uu3eqqp///Qut6k1IIM6btdDWmtR+o0rL6CzqSCjSqQwdOrgAABiSmD+1gOFk65lbka7jBcYBfr2S/OTgtCSHAicRrgokiNIn0CKIsRMIX/82jELDFqeoHmy9jwUYfEa908I8njmTbtmN4vVVMXIlx1HyGCrz8AXgAUEiFuLchxzLjb1fQ44lOVo5jhTBrIQxnE6DgMRxEszXnZ2VI1YkGBhozaWGjRRPiuSZDr0cZ6sOiO6ycPQJlrrpeouZKLuAf10qIs1FWsdfz5teZztreaM7LXUccz4ewDjHprUSv/+o82hR4qNBUGgqGkAJSgidERtuHRAsAANXL12FUMa0cVvjM6CKn4T1LRhD4KENsUHriJQZlElDQBXOCiCJJUJaqVTLhHVLj/82jEMTA6aoVGy9j0bWGQ7XC8d7Au1M3hXn0xRvHVtnuXsBSvG1SI6Lg6ifHkLa1KaUYxiuC6eQUOOVGyv58CSZFqhaI0Yqc/BagWHA2iK5+fEgcxmIBKWaV7B4Q1zWUYNiAe+cLC2cEknsMvv48s209X2Mi35yc54mfv5wwYJBI6gcJi4oG/ddzURjGjAeaeQs088ROkYLBJws89wAACliwruJpIA7dIKxNM3wadgSjHAwSITFFsRRIUCBo4oQWtBQ5VMORwIMVwmJjDD+QimgufrymL0/X/82jEOyqCepXmyldswH4sRN++QBFMILYnJ4NV2yuAo7Wv0waaZ8iqGlUDMlyXKQ3BRaottTUWgiK2km5kE2yIjCZtsigs0ZikQuJATOqCkck4UQ2N0yY9x5aEu4iqr+672bLiYf6QZ/WHyl3//8/1F1izUkBGcOWrFRUVqAAJAT7M1jCjo4CXzrF0oZG+ChEozYRFrsEqtmJKWxjjcwRwe8ZAofgYr4Q4ptJpxfbqZTDNKkva81CC3ZVHWfZ56laNwNLpTTc3dQLcd+VD3H9/9T87eV/41rT/82jEXCgy6p32wY9se4SSgkjRF62J7zPCZwG2gOJkRCQ8FWVDNW3/1N1/63O9rJEYdB6IwCQoOiMec6mFzCTFZ3/nLrBC5CmIFBSAQFK9iCg1kAYnHJymVsCg5ewMdq2aXpaK20cstyCVum6uGkvooxsEgpIyKvAHcTJQC+IqnDUQvaXhrB6x4sg3qCyR6LIrxbIoN0oMZmCcx1lRNZ6tzyazXPNszGuk23/oVpUE7GKFT60FHTzoENNFEypBRqqXatqP1Vbf7VKTZkD9k3Mzp1FJM1OvRTX/82jEhikzsplPWJgDst9Vr6v/tazIsyaSkVMiitd9l0WN3MZ0J+ughiiWlYAYFEBqFqmDDmZHPhho9mD0Ya6cxpEnnsGeYwFh+U8mUiGYTKBiYEGBSqIhgYcMRgcUiIhRhZZtiDRMFmMaFDQyNia6G4tq4zEV1MfDH1zCwAOYEIIyGTBzQsAX9BBbHhEAXjiaq4yCKBL7hpTz4tZzYQgSIi0rE9E524ETiC5rgmaChguxrSyFfoatjUGgdJZea9haYtgCTxgkQGBQNkwKGEJopEIUmfKCQWP/82jErFB7/lADnMgBwj3O47dq2PBBBDIlyv040CR+bEUZKEnU2V+MGvyJScYuSCft9xqV8565rOzLrFi3hh+5KyiKqte6HIYlsDxuX707cxF452Y5LaXVXW+/AbQlvr2dmvDefMMP7vuDAHliLLpfQaqbzz/+Ydsz9NPcuY5bjURsXcvyx1+Grdj7F/nKeDa2vz/XO6/HlPHdXsMO01iGhxMWSB7Q9phVVaUcssZXTUU8nYYAMCYkTBVVQ6gowshRVJ1nJCogYkBSQu9Bwk+N8KG2FcB/LuX/82jENTp8Dq2XmHgD/BLAVBzF4LQiVS0rliXauC/XlMq2Zac37xsYgQYNA9DkP5I1Wn8sPK7ydScpCkZYVI0vmVMjqaSWVlg+8sDN4//1AbHk8ad/aM1tS9i242pqMafQAsJ/FvNdGwr29kNiKmvzTOL522tcOWvzu2L+kz1uYLT1vXGrZ+6wmV1/////9QI8fW9b///iP4ytXS4W4iEtMNZcrxfe1cf/N8w87q6q8tu/pr7+GdnfNVWuWJJW3pqOA9AA9Z2Cl9IH0sWHHPNGoBHoTMNqZwH/82jEFigyup1H2HgAypIxMxdaPaR6u3YQGp7PtLgJWHANNW5UkWtGS2Ic+NRNZkYHjA7u3qlkmKtUSsZ4xs+byT6zj+WbeHvw3R/WN/Jv2rSA9pp/G+be9I1LV9NxcxouJWLe4E+KRcQK5vf/O/8f5xTWs338a36a///+/nEaFv0lCf//xVwMzQke2gYD5k2TeCagwLh/qYACAuKGZDE1kcsqbJMU62FixqUAREiU7M8xMsAjBy1kbkLlr9pJ9+e7fSjxp5zXv7zKa7v5Bvjk4RoZI8kxWa7/82jEQCb79pVOwYtz8pprGLQ/V+d/at865VT7/z9s/E5oFZ9kt0zXdX827Y2w1Nsug3JVoqpdvhVS6voMsS1TdyqORjNRkVCCio0URU//6r6XymdL33b7tE6qyq7Vu6KUalWNokwsv3aAAhYAWOEU9lRWzgSJRF9eSV2SgSbbKGLgwKgs+0ldNivKYd5VJDo1rIy1Ety88y7ElyChknr9zYk1Ea6v9b2b+6ma/+/5GC1yKtLN8ztf3/+17Nw1wVfzw1/81zf/9wKGVLvabuWecDdgBwFwA4f/82jEbyeblpF2wZDtQNBQRCxHmELZR6OrCgoKSfEln8ChnIvSIhhbvYu/MJilVApXX31E8WfUA5pZjd51wAQqdCvbF76N1JHSAbtySNL/kcMK2SyJyt87Ocvrctz+rGedfL+KOIHCVOd52Ue8KIJiZyVF9ZFkldXcjHxeLqMJ+dNoo6X6pW9Xz0Okmg6PFWKJKYrzoRRmwWmy9zXHkJaqhfUo1yR22HhcuLgpUjqWTlfHQntq6lg4PbJ/bx9azQ61c6ihla+5j/7S8FV98+b2zKOTlO+mzlL/82jEmytUBomSwVkddqxNKrJ67GS5/QRIV0943LQlFYoIaKQhreXQFqsWEYB5pQ2S3KfYaeLkDVcBWEMlkVm9NjNjtkXsuIVlffjIqiqLK4Aba9BxQai4gjA3cGdKvQZnupt+fQzQCUQjPqfSzzKtonCfZhFxflYr/vAZotp8EcwW9CmzbC6Mai2pdVM2VkGIxdanmruNRrVRiuPTmAx6CubSndt6QU6k/MMdcdWcy1l9+J9rvrF1vratZW9NtpkLnZ/tfOPdZyOTKkxBTUVVVeSnaA4aypH/82jEuCrEAomQeNk539butdEeeiQUUX5TJoA5iWwCVIxZtOmnN6w5QXjM1s0TYaSEbSvGwCLbF8/kqCIhlgQHX1ZmXkRaLxQb7yQBjmTikX3aOb3QlbzpeQvZv03t3OTqzb3+aU5hyl7KNuvpXcyQrP1+l0yDJscqr59Y6X3t/z401/UsMKF0ttU9qA6p63PnknRFIFhYtrO/2JAohMuh0VBUPExBTUUzLjEwMKqqqqqqqqqqqqqAACAAka/J9k70dKtQuMTEP0VSkrF6OWlo1+EKomsWgsb/82jE0id6kp5cywb4aIeGZgsMCMMgBYkxaA1BHBLzlpIxGmspXMyhSYraQB+uF8xJ0KEleniEeGK5i0Bwo90eivfKgsEXCa3ARDhRxOjcqdQuMdjg8enOn1e9R9l5K0dlW5PSiVcZ6clkMCfZHvAu3aTdQMXNUnUDzOwLT8p1BgYTCEpTggcPqhMVIiUaVKrsJBzt/uuhm05P6iaTqwmBcrEpGkxBTUUzLjEwMKqqqsBC/exG+2ItzUjozWlzAxUOR3ilPA9es0tilheQ0NFoAL7J7LDCi4D/82jE7C3iFpI0y9MUyk8mDCpcFQ+oqzntM1eHoedfWcbeWmuONKJWr+AqzD4GsvEqZIp1nhfl2X2YlD2V+m6mSrEwmFRMiUa79oNIpIkRFEikiGg01TL7IiKSJaoyWRNNVKvSJ2DweFlFXh4PGNabNS2ZDGMlTCxkN/4gJKJiuhptTaX///pckWRXF0cyGdHUzId3A4IUoObmuVk0aUYYxhIwykxBTUUzLjEwMCo2RNW45KZwkJZ1MpqzIOLGfxHBMFz0oVdqsRKMIXBxEEBVmM9WwNAzNMT/82jE8y+kDo1GykuJHMDUkjMYTmpDAGwIUNauHi7BRwG2seLnGPAM7WKz5+0EqRK5S5xZpH5gSEpofV3PG5eDlNaFTYZZ0iJmLIZzIR2IVMzbCokEQyRDBsDJVvoDIhAUyCIlaOgiYj6nZCxZ6RKKalasJf6lypKVStqxVT/a3oVymWBghkWLkdiWfb/+///VnrZSk3akySzKo4gUugfyb1/J00xBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVgAg81kVcaFzpE8e2CjCWDJgnYXP/82jE9jB7tmQC0kVtF35hxC0rO43XVjjLD1r2omz5FBVNZyYb0PWl2mgmoIwK31cSmP0zsPpP00pnO57QcSPcUVsUZVjZ039FbsuXFM1jckAu8NzhvZO3N3mWrFxz4Q4vclMqFQ3Exe7EchUsZKrdV+zXysrENuo4aKoLI2OKOv/tszq6zo6j61b3q+psc1F0dnIyjRcKK4uHwowmL6GoHX9+lYAAdWCY9sMZY3iHgCD4feAqHSKk4+6AJwtXn7ni+6HIAFZYPTNwowUQMsNDcv44YlMCcTX/82jE3yqTxnV20YtRdCNKTDBxMkATGFxFYwYJGCcx0GUfDgcYAQ4fjJgo6XSAAUYQAI4UDd2rwCUEIVEN+lMZfs8isRltahKxWSv771mHamtfxqUxne74vf0pTEDPVhoMLezmO9fvUGrz/MKEhgkitLYcAxFwPgkiLHrJ2pU+5s7er3bxwY95gPNXBulVmJknZ+yHIVXe1Gr13+nuUqf//fbX81UsQZwJmeDNnXo/rQAqTEGAAAgG26VvJMquk97+mBIlAyOKqg45KJ9TKxHUCMJqwyRDIYf/82jE/zYLuoJW28VV3M2eRJMKQMTIDxKdT+EI9sz1RQeLSCAy1Td1MTADxIMp5bhMJmHAX52w9EraHFpCYLvYrq1HH2bM5lx7PL5zW3cPvH////+sTs252qDSGt3cFN4LfWEyMdlyn1APUGYnZUEfmIyIhMLe46xSkG+sWPpwv55fxY4cMYxJsJoikGraQFqrP0iAXLPDIAFg7IKch6A67qlpWoAGo/rUgEAMYVT7JQZguoczIgIIGh1VGlYgYIQnuquFkcNyxZS+TDFTPER4aFRxpWAOQxL/82jE7y6iwo4u08dURuQ2p1giyyvrzSVBYOUqLlN9EH6a9SukuYCgVFnoiFZiIqQaOGdSJpLoHTVQpl0iTXGJpEai5396Sqq77uCF54+QqoUBsVyIiVlbzRBYTTReNpItVj//4//1//////fhP7D1D1eT3VGKQrB4JIGyQlVnFV5mkq85eZvuV/r0r97ddiGNyHr5DarbFebadxY3NaQxrE648M0g/uBOJQeCGVD0ns+sO2ol9LznXzn6QxkYxwjJgO+Y0yDdyA8RvYmcUb1J0RmkGrgzYDj/82jE/zi8Fnim0llY1DHCMcgMCf1+Zhyp+UNah7tv7LWOly7mnrWsVi0VXzGJc80uXCEewXMYtouuu9kQR1YetaSqIqlKJLpyIqdTZKY1h7zo+2WXWQlA68ytPYDJKTXctZd9aNNLYm4Zm7i4+f4bqG/+GdYtp7yhYWOKOkVBqaowAYFsByJgbD0OJH036/K8xcNPtNWTTevtdZQ9ZWnUqLFUHqMsVuCwFTRppQ/QVlFNvFUYXRDyEFER3iChb/qVSqollQWPQ8P2C2VhmIyWg1WQZcRFcxv/82jE5zCjzlQAyxD9+xrOEORmzB7EWG4WzCkTvkczMTk1c5Ysp86SqaVotllXiM7aFpER5I4xJNx6YBUM4TdNyHSEmIpduTZ9J8ll3kKlplUKFVERTaiuxNd+qkKj1kDR+Aknij9hByPEh501G4NMNMzJSoqHY4KXo13ISNSBWBdaRMmihI8haTZNtylAUps0dZGZIiNiaG15TQSTSMUwmZVPT7BJa93yRpt0YiQq6awqNfWOYSppJ5NxUBTPYLNrtbyAbj+OFf3Dk9B/wzYlZlOQJ/2bTHb/82jE7zH8FhwIyxJwXt90+Upd3EvCduf5W92VrK84QZKzyRvbA+boPQZFAwgEK2KHhwJAo9PD5gPJo19avhSZQuYRLsiq8jBFrcpJpOQPUOFBiDCAgJ4nCPJNQMEeokM3rpwTioeySrBeCpEHGxAmrjJPiZ9XJBBDhlKCqxsWi48lByNIxEUkrWIFn7L+ysGDXOOUFE0FSIjE0TOlHtJFCYud0SuNwVYQqQixKizISCPAAYLpQh/AJxtnSdpCUJMAVyxKKcijRYBAKX9aCkcetnvh14Cos5H/82jE8jF8FiAywZLcx5yTSKNJoWY+88v/+qzUlWc6uLaqzarNSuDQhAyUJiJGGVGyUaA03sSxohMkT0NuWmKWfSKAqbZWehpsLAaNLNKpAkaTFLNhUSiINTtCzQqehg9E+MFkSLY6qoKmpbVyuiJF8tCqSxisTbGKrKzSrK00N4RE0pb6pFKkSLcrFmlSWpe0WwImxS5EVJtlsfFDHrItjBFNlVchpzH6fxfRzCKh9BtB9jAIOZB5pRadRbSyXpfGYOM2q+bW5rbWx/EnixoMJua4EfV8Zpr/82jE9zCkFhg0eZJ83rerQYTa2ySwLySySyyXpv5xvet6jPWJtamx+4OSpQ4/TeMEoQsHMmH6xesXv9PzM9ZcyldKlipQougbZaQkRCIRouomsVDw2dKLqThuSlNh7KJUsVKnF1J0mkunV1FJNJNOp5v/lK4PZRKrHTqjbmorKkQiD5RHBMsdKHE0l1Jw3M2Mo1OooVr8UQhGhsuouojc0hWWVWTSTSTOKkxBTUUzLjEwMKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqr/82jE/zQMFWgAexPAqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqo='),c=>c.charCodeAt(0))
  finishClip=audioContext.decodeAudioData(bytes.buffer).catch(()=>null)
}
async function announceTimeout(){
  if(!soundOn||audioContext?.state!=='running')return
  const buffer=await finishClip
  if(!buffer){playCue('result');return}
  const source=audioContext.createBufferSource()
  source.buffer=buffer;source.connect(audioContext.destination);source.onended=()=>source.disconnect();source.start()
}
const motifs={tick:[880],clue:[392,523.25,659.25],submit:[523.25,440],vote:[440,554.37,440],result:[392,493.88,587.33],end:[392,493.88,587.33,783.99]}
let audioContext, soundOn=localStorage.getItem('khial.sound')!=='off'
function unlockSound(){
  if(!soundOn)return
  const AudioEngine=window.AudioContext||window.webkitAudioContext
  if(!AudioEngine)return
  try{audioContext??=new AudioEngine();loadFinishClip();if(audioContext.state==='suspended')audioContext.resume().catch(()=>{})}catch{}
}
function playCue(phase){
  const notes=motifs[phase]
  if(!soundOn||!notes||audioContext?.state!=='running')return
  notes.forEach((frequency,i)=>{
    const start=audioContext.currentTime+i*.13,osc=audioContext.createOscillator(),gain=audioContext.createGain()
    osc.type='sine';osc.frequency.value=frequency
    gain.gain.setValueAtTime(.0001,start);gain.gain.exponentialRampToValueAtTime(.075,start+.018);gain.gain.exponentialRampToValueAtTime(.0001,start+.36)
    osc.connect(gain);gain.connect(audioContext.destination);osc.start(start);osc.stop(start+.38)
    osc.onended=()=>{osc.disconnect();gain.disconnect()}
  })
}
function soundLabel(){
  const btn=$('#sound');btn.textContent=soundOn?'♫  صدا روشن':'♫  صدا خاموش';btn.setAttribute('aria-pressed',String(soundOn))
}
soundLabel()
document.addEventListener('click',unlockSound,true)
$('#sound').onclick=async()=>{soundOn=!soundOn;soundLabel();localStorage.setItem('khial.sound',soundOn?'on':'off')
  if(soundOn){unlockSound();try{await audioContext?.resume();playCue('submit')}catch{}}
  else if(audioContext?.state==='running')audioContext.suspend().catch(()=>{})
}
