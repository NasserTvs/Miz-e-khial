let nearbyGame=null,playMode=null,scanStream=null,scanGeneration=0,pairGeneration=0
const onlineEndpoint=location.hostname==='nassertvs.github.io'?'https://stozhit-mah-khial.leapingknack64.chatgpt.site/api/game':'/api/game'
async function nearby(){
  if(!nearbyGame){
    nearbyGame=await import('./nearby.mjs?v=12')
    nearbyGame.configure(s=>{if(playMode==='local'&&state)receive(s)},notify)
  }
  return nearbyGame
}
function chooseOnline(){
  playMode='online'
  openModal('<h2>بازی آنلاین</h2><p>با دوستانت از هر اینترنتی بازی کن.</p><div class="actions"><button class="primary" id="netCreate">ساخت میز آنلاین</button><button class="secondary" id="netJoin">ورود با کد میز</button></div>')
  $('#netCreate').onclick=()=>entry(false);$('#netJoin').onclick=()=>entry(true)
}
async function chooseLocal(offer=''){
  playMode='local'
  const lan=await nearby()
  openModal('<h2>بازی حضوری</h2><p>به یک وای‌فای یا هات‌اسپات میزبان وصل شوید. بعد از ذخیرهٔ بازی روی هر گوشی، اینترنت لازم نیست. میزبان صفحه را باز و گوشی را روشن نگه دارد؛ بازی کارت‌ها، نوبت‌ها و امتیازها را مدیریت می‌کند.</p><label>نام بازیکن<input id="nearName" maxlength="20" autocomplete="nickname"></label><div class="actions">'+(offer?'':'<button class="primary" id="nearCreate">ساخت میز حضوری</button>')+'<button class="secondary" id="nearJoin">'+(offer?'پاسخ به دعوت میزبان':'پیوستن به میز')+'</button></div>'+(lan.canResume()&&!offer?'<button class="textbutton" id="nearResume">ادامهٔ میز حضوری قبلی</button>':''))
  function name(){const el=$('#nearName');const v=el.value.trim();if(!v){el.focus();notify('نامت را وارد کن.')}return v}
  if($('#nearCreate'))$('#nearCreate').onclick=()=>{const v=name();if(v)enterLocal(lan.start(v))}
  if($('#nearResume'))$('#nearResume').onclick=()=>enterLocal(lan.resume())
  $('#nearJoin').onclick=()=>{const v=name();if(v)guestPair(v,offer)}
}
function enterLocal(d){playMode='local';session={code:d.code,local:true,host:d.state.me===0,name:d.state.players[d.state.me].name};rememberSeat();signature='';modal.close();receive(d.state)}
function stopScan(){scanGeneration++;scanStream?.getTracks().forEach(t=>t.stop());scanStream=null}
let shortInvite='',exchangeID=0
const exchanges=new Map()
function exchange(code,answer=''){
  return new Promise((resolve,reject)=>{
    const id=++exchangeID
    const timer=setTimeout(()=>{exchanges.delete(id);reject(Error('مهلت اتصال تمام شد. دعوت تازه بگیر.'))},9000)
    exchanges.set(id,result=>{clearTimeout(timer);result?resolve(result):reject(Error('میزبان پیدا نشد. هر دو گوشی را به یک وای‌فای یا هات‌اسپات وصل کن و دعوت تازه بگیر.'))})
    KhialLAN.exchange(code,answer,id)
  })
}
window.localExchangeResult=(id,result)=>{exchanges.get(id)?.(result);exchanges.delete(id)}
window.receiveLocalAnswer=(code,answer)=>{
  if(code===shortInvite && modal.open)nearby().then(lan=>lan.accept(answer)).then(()=>{
    shortInvite='';modal.close()
  }).catch(e=>notify(e.message))
}
function endPair(){pairGeneration++;shortInvite='';globalThis.KhialLAN?.cancel();stopScan()}
const loadedScripts=new Map()
function loadScript(file){
  if(!loadedScripts.has(file))loadedScripts.set(file,new Promise((resolve,reject)=>{
    const el=document.createElement('script');el.src=file;el.onload=resolve
    el.onerror=()=>{loadedScripts.delete(file);reject(Error('بارگذاری ابزار کد تصویری انجام نشد.'))};document.head.append(el)
  }))
  return loadedScripts.get(file)
}
async function drawQR(payload,canvas){
  try{
    await loadScript('./qr-writer.js')
    const qr=new KhialQR(-1,1);qr.addData(payload);qr.make()
    const n=qr.getModuleCount(),scale=Math.max(4,Math.floor(800/(n+8)))
    canvas.width=canvas.height=(n+8)*scale
    const c=canvas.getContext('2d');c.fillStyle='white';c.fillRect(0,0,canvas.width,canvas.height);c.fillStyle='#111'
    for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(qr.isDark(y,x))c.fillRect((x+4)*scale,(y+4)*scale,scale,scale)
  }catch{canvas.hidden=true;notify('برای این دعوت از گزینهٔ کپی استفاده کن.')}
}
function codePanel(label){return '<canvas class="pairQR" aria-label="'+label+'"></canvas><button class="secondary" id="copyPair">'+label+'</button><textarea class="pairText" id="copyFallback" dir="ltr" readonly hidden></textarea>'}
async function displayCode(payload){
  const copy=$('#copyPair'),canvas=content.querySelector('.pairQR'),fallback=$('#copyFallback')
  copy.onclick=async()=>{try{await navigator.clipboard.writeText(payload);notify('کپی شد.')}catch{fallback.hidden=false;fallback.value=payload;fallback.select()}}
  const framed=payload.startsWith('K3.') && payload.length>100
  if(!framed){await drawQR(payload,canvas);return}
  const parts=payload.match(/.{1,96}/g),group=crypto.randomUUID().slice(0,8)
  const status=document.createElement('p');canvas.after(status)
  let index=0
  async function show(){
    if(!canvas.isConnected||!modal.open)return
    await drawQR('F3.'+group+'.'+index+'.'+parts.length+'.'+parts[index],canvas)
    status.textContent='بخش '+(index+1).toLocaleString('fa-IR')+' از '+parts.length.toLocaleString('fa-IR')+' · دوربین را ثابت نگه دار'
    index=(index+1)%parts.length
    setTimeout(show,750)
  }
  await show()
}
function readerPanel(label){return '<div class="actions"><button id="camera" class="secondary">اسکن با دوربین</button></div><video id="scanVideo" playsinline autoplay muted hidden></video><details><summary>ورود دستی</summary><textarea class="pairText" id="scanText" dir="ltr" placeholder="کد یا لینک را جای‌گذاری کن"></textarea><button class="secondary" id="useText">'+label+'</button></details><p class="error" id="pairError" role="status"></p>'}
function bindReader(handle){
  const err=$('#pairError'),video=$('#scanVideo'),button=$('#camera')
  const submit=async raw=>{stopScan();video.hidden=true;button.disabled=false;try{await handle(raw)}catch(e){err.textContent=e.message||'اتصال برقرار نشد.'}}
  $('#useText').onclick=()=>submit($('#scanText').value)
  button.onclick=async()=>{
    let batch='',parts=new Map()
    stopScan();const generation=scanGeneration;button.disabled=true
    try{
      await loadScript('./qr-reader.js')
      if(generation!==scanGeneration)return
      const stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false})
      if(generation!==scanGeneration){stream.getTracks().forEach(t=>t.stop());return}
      scanStream=stream;video.srcObject=stream;video.hidden=false;await video.play()
      const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{willReadFrequently:true})
      function frame(){
        if(generation!==scanGeneration||!modal.open)return
        if(video.readyState>=2&&video.videoWidth){
          const scale=Math.min(1,920/video.videoWidth);canvas.width=Math.round(video.videoWidth*scale);canvas.height=Math.round(video.videoHeight*scale)
          ctx.drawImage(video,0,0,canvas.width,canvas.height)
          const data=ctx.getImageData(0,0,canvas.width,canvas.height),qr=jsQR(data.data,data.width,data.height)
          if(qr){
            const part=/^F3\.([a-f0-9]{8})\.(\d+)\.(\d+)\.(.{1,96})$/.exec(qr.data)
            if(!part){submit(qr.data);return}
            const [,group,index,count,value]=part,total=Number(count)
            if(total>=2 && total<=180 && Number(index)<total){
              const key=group+':'+count
              if(batch!==key){batch=key;parts.clear()}
              parts.set(Number(index),value)
              err.textContent=parts.size.toLocaleString('fa-IR')+' از '+total.toLocaleString('fa-IR')+' بخش خوانده شد؛ دوربین را ثابت نگه دار.'
              if(parts.size===total){submit(Array.from({length:total},(_,i)=>parts.get(i)).join(''));return}
            }
          }
        }
        setTimeout(frame,130)
      }frame()
    }catch{stopScan();video.hidden=true;button.disabled=false;err.textContent='دوربین در دسترس نیست. مجوز دوربین را بده یا از ورود دستی استفاده کن.'}
  }
}
async function hostPair(legacy=false){
  legacy=legacy===true
  endPair();const generation=pairGeneration
  openModal('<h2>دعوت حضوری</h2><p>در حال آماده کردن کد اتصال… این کار ممکن است چند ثانیه طول بکشد.</p>')
  try{
    const lan=await nearby(),link=await lan.invite(legacy)
    if(generation!==pairGeneration||!modal.open)return
    shortInvite=!legacy && globalThis.KhialLAN?KhialLAN.host(link):''
    if(shortInvite){
      openModal('<h2>دعوت یک بازیکن</h2><p>مهمان در برنامهٔ اندروید، «پیوستن به میز» را بزند و این کد را اسکن کند. پاسخ خودکار ارسال می‌شود.</p>'+codePanel('کپی کد کوتاه')+'<button class="textbutton" id="classicPair">دعوت مرورگر یا نسخهٔ قدیمی</button>')
      $('#classicPair').onclick=()=>hostPair(true)
      await displayCode(shortInvite);return
    }
    openModal('<h2>دعوت یک بازیکن</h2><p>۱. مهمان در صفحهٔ بازی خودش، «بازی حضوری» و «پیوستن به میز» را بزند و کد را اسکن کند.</p>'+codePanel('کپی کد دعوت')+(legacy?'':'<button class="textbutton" id="classicPair">دعوت نسخهٔ قدیمی</button>')+'<p>۲. پاسخ روی گوشی مهمان را با دوربین میزبان اسکن کن.</p>'+readerPanel('ثبت پاسخ مهمان'))
    if($('#classicPair'))$('#classicPair').onclick=()=>hostPair(true)
    bindReader(async text=>{await lan.accept(text);openModal('<h2>اتصال مهمان</h2><p>پس از اتصال، نام مهمان در میز دیده می‌شود. برای نفر بعد دعوت تازه بساز.</p><button class="primary" id="returnTable">بازگشت به میز</button>');$('#returnTable').onclick=()=>modal.close()})
    await displayCode(link)
  }catch(e){
    if(generation!==pairGeneration)return
    const emptyLobby=state?.phase==='lobby'&&state.players.length===1
    openModal('<h2>اتصال حضوری</h2><p>'+esc(e.message)+'</p><button class="secondary" id="retryPair">تلاش دوباره</button>'+(emptyLobby?'<p>اگر شبکه اتصال مستقیم را نمی‌پذیرد، یک میز آنلاین بساز و دوستانت را با یک اسکن دعوت کن.</p><button class="primary" id="onlineQR">ساخت میز آنلاین با دعوت تصویری</button>':''))
    $('#retryPair').onclick=hostPair
    if(emptyLobby)$('#onlineQR').onclick=async ev=>{
      const button=ev.currentTarget;button.disabled=true
      try{
        const d=await serverApi({action:'create',name:state.players[0].name})
        playMode='online';session={code:d.code,token:d.token};rememberSeat();localStorage.setItem('khial.session',JSON.stringify(session))
        signature='';receive(d.state);await onlineInvitation()
      }catch{notify('اتصال به سرور ممکن نشد. دوباره تلاش کن.');button.disabled=false}
    }
  }
}
function guestPair(name,offer){
  endPair();const gen=pairGeneration
  openModal('<h2>دعوت میزبان</h2><p>کد روی دستگاه میزبان را اسکن کن یا لینک دعوت او را وارد کن.</p>'+readerPanel('استفاده از دعوت'))
  const read=async text=>{
    const lan=await nearby()
    const code=text.trim(),short=/^M[0-9A-Za-z_-]{30}$/.test(code)
    if(short && !globalThis.KhialLAN)throw Error('میزبان گزینهٔ «دعوت مرورگر یا نسخهٔ قدیمی» را بزند.')
    if(short){
      const reply=await exchange(code)
      if(!reply.startsWith('offer:'))throw Error('دعوت معتبر نیست.')
      text=reply.slice(6)
    }
    const answer=await lan.connect(text,name,d=>{if(gen===pairGeneration){history.replaceState(null,'',location.pathname);enterLocal(d)}})
    if(gen!==pairGeneration||!modal.open)return
    if(short){
      if(await exchange(code,answer)!=='ok')throw Error('پاسخ به میزبان نرسید. دعوت تازه بگیر.')
      if(gen===pairGeneration && modal.open)openModal('<h2>اتصال به میز</h2><p>پاسخ ارسال شد. در انتظار اتصال به میزبان…</p>')
      return
    }
    openModal('<h2>پاسخ اتصال شما</h2><p>میزبان این کد را اسکن کند. این صفحه تا ورود به میز باز بماند.</p>'+codePanel('کپی پاسخ اتصال'))
    await displayCode(answer)
    setTimeout(()=>{if(gen===pairGeneration&&modal.open&&$('#copyPair'))notify('اتصال هنوز تأیید نشده است. هر دو گوشی باید در یک شبکه باشند. اگر میزبان هات‌اسپات است، یک‌بار با وای‌فای مشترک یا هات‌اسپات گوشی دیگری امتحان کنید.')},45000)
  }
  bindReader(read);if(offer)read(offer).catch(e=>{if($('#pairError'))$('#pairError').textContent=e.message})
}

async function onlineInvitation(){
  const url=new URL('game.html',location.href);url.searchParams.set('room',session.code)
  openModal('<h2>دعوت به میز آنلاین</h2><p>هر بازیکن این کد را با دوربین گوشی اسکن کند و نامش را وارد کند.</p>'+codePanel('کپی لینک دعوت'))
  await displayCode(url.href)
}
