"""Bundle the existing web game for local browsers and the Android wrapper."""
from pathlib import Path
import base64
import json
import re
import sys

public = Path(__file__).resolve().parents[1] / "public"
out = Path(sys.argv[1])
out.parent.mkdir(parents=True, exist_ok=True)
def read(name):
    return (public / name).read_text()
def uri(name):
    mime = "image/webp" if name.endswith(".webp") else "font/ttf"
    return "data:" + mime + ";base64," + base64.b64encode((public / name).read_bytes()).decode()
def script(text):
    return "<script>" + re.sub(r"</script", r"<\\/script", text, flags=re.I) + "</script>"
def replace_once(text, old, new):
    assert text.count(old) == 1, old
    return text.replace(old, new)

html = read("game.html")
css = re.sub(r"url\('\./([^']+)'\)", lambda m:"url('" + uri(m[1]) + "')", read("table.css"))
html = re.sub(r'<link rel="stylesheet"[^>]+>', lambda _: "<style>"+css+"</style>", html)
html = re.sub(r'<script[^>]+src="[^"]+"[^>]*></script>', '', html)
html = re.sub(r'<button[^>]+id="prepareOffline".*?</p>', '', html)
html = re.sub(r'src="\./(paintings/\d+\.webp)"', lambda m:'src="'+uri(m[1])+'"',html)
html = html.replace('href="./game.html"', 'href="#"')

rules = read("local-rules.mjs").replace("export function", "function")
peer = read("nearby.mjs").split("\n",1)[1]
exports = re.findall(r'export (?:async )?function (\w+)',peer)
peer = peer.replace("export ", "")
# Offers carry a portable ticket. The receiving game reads this in its own scanner.
peer = re.sub(r"  const url=new URL\('game.html'.*?\n  return url.href", "  return ticket({kind:'offer',id,table,sdp})",peer)
modes = re.sub(r"await import\('./nearby.mjs[^']*'\)", "portablePeer", read("modes.js"))
modes = re.sub(r"function chooseOnline\(\)\{.*?\n\}", """function chooseOnline(){
  location.href='https://nassertvs.github.io/Miz-e-khial/public/game.html?online=create'
}""", modes, flags=re.S)
# Keep both create and join available when entering the web edition.
modes = modes.replace("public/game.html?online=create","public/game.html")
modes = re.sub(r"async function drawQR", "async function drawQR",modes)
modes = modes.replace("await loadScript('./qr-writer.js')","").replace("await loadScript('./qr-reader.js')","")
art = {str(p.relative_to(public)):uri(str(p.relative_to(public))) for folder in ['cards','paintings'] for p in (public/folder).rglob('*.webp')}
table = replace_once(read("table.js"),"return directory+id+'.webp'","return portableArt[directory.slice(2)+id+'.webp']")
parts = [read('qr-reader.js'), read('qr-writer.js'), "const portableArt="+json.dumps(art,separators=(',',':'))+";",
         "const portablePeer=(()=>{"+rules+"\n"+peer+"\nreturn {"+",".join(exports)+"}})();",modes,table]
licenses = "\n".join(read(n) for n in ['fonts/LICENSE.txt','qr-reader-LICENSE.txt','qr-writer-LICENSE.txt'])
html=html.replace('</body>', ''.join(script(x) for x in parts)+"<!--"+licenses.replace('--','—')+"--></body>")
out.write_text(html)
