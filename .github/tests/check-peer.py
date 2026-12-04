from playwright.sync_api import sync_playwright
from pathlib import Path
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from threading import Thread
import os
os.chdir('public')
server=ThreadingHTTPServer(('127.0.0.1',0),SimpleHTTPRequestHandler)
Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
 host,guest=[b.new_page() for i in range(2)]
 for page in [host,guest]:
  page.goto(f'http://127.0.0.1:{server.server_port}/game.html')
  page.evaluate("""async()=>{window.peer=await import('./nearby.mjs?v=13');peer.configure(()=>{},()=>{})}""")
 host.evaluate("peer.start('میزبان')")
 for legacy in [False,True]:
  offer=host.evaluate('l=>peer.invite(l)',legacy)
  answer=guest.evaluate("s=>peer.connect(s,'مهمان',m=>{window.joined=m})",offer)
  host.evaluate("s=>peer.accept(s)",answer)
  guest.wait_for_function('window.joined && peer.connected()')
  print('legacy' if legacy else 'compact',len(offer),len(answer),guest.evaluate('joined.state.players.length'),flush=True)
  guest.evaluate('window.joined=null;peer.shutdown()')
 host.clock.install()
 host.evaluate("""async()=>{
   let local=await import('./nearby.mjs?v=13')
   local.configure(s=>window.observed=s,()=>{})
   const d=await local.action({action:'start'})
   window.observed=d.state
   if(d.state.deadline-d.state.clockNow>170000)throw Error('wrong storyteller deadline')
 }""")
 host.clock.fast_forward(170010)
 assert host.evaluate("observed.phase==='vote' && observed.autoPicked && observed.clue===''")
 host.clock.fast_forward(60000)
 assert host.evaluate("observed.phase==='vote'")
 host.clock.fast_forward(30010)
 assert host.evaluate("observed.phase==='result' && !observed.autoVoted && observed.deadline===null")
 host.locator('#sound').click()
 host.locator('#sound').click()
 assert host.evaluate("async()=> (await finishClip).duration > 0.6")
 b.close()
server.shutdown()
