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
  page.evaluate("""async()=>{window.peer=await import('./nearby.mjs?v=11');peer.configure(()=>{},()=>{})}""")
 host.evaluate("peer.start('میزبان')")
 for legacy in [False,True]:
  offer=host.evaluate('l=>peer.invite(l)',legacy)
  answer=guest.evaluate("s=>peer.connect(s,'مهمان',m=>{window.joined=m})",offer)
  host.evaluate("s=>peer.accept(s)",answer)
  guest.wait_for_function('window.joined && peer.connected()')
  print('legacy' if legacy else 'compact',len(offer),len(answer),guest.evaluate('joined.state.players.length'),flush=True)
  guest.evaluate('window.joined=null;peer.shutdown()')
 b.close()
server.shutdown()
