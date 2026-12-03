"""Offline APK Signature Scheme v2, one RSA/SHA-256 signer, classic ZIP/ZIP32."""
import argparse
import base64
import hashlib
import json
from pathlib import Path
import struct
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parent
ALG = 0x0103  # RSASSA-PKCS1-v1_5 with SHA-256
def u32(value):
    return struct.pack('<I', value)
def lp(data):
    return u32(len(data)) + data
def sections(apk):
    eocd = apk.rfind(b'PK\x05\x06', max(0,len(apk)-65557))
    if eocd < 0 or len(apk) != eocd+22+int.from_bytes(apk[eocd+20:eocd+22],'little'):
        raise ValueError('Invalid ZIP end')
    cd = struct.unpack_from('<I',apk,eocd+16)[0]
    if apk[cd:cd+4]!=b'PK\x01\x02' or apk[cd-16:cd]==b'APK Sig Block 42':
        raise ValueError('Expected unsigned ZIP32 APK')
    return apk[:cd],apk[cd:eocd],apk[eocd:]
def digest(parts):
    chunks=[]
    for part in parts:
        for i in range(0,len(part),1048576):
            chunk=part[i:i+1048576]
            chunks.append(hashlib.sha256(b'\xa5'+lp(chunk)).digest())
    return hashlib.sha256(b'\x5a'+u32(len(chunks))+b''.join(chunks)).digest()
def certificate():
    return (ROOT/'android/release-cert.der').read_bytes()
def signed_data(content_digest):
    record=lp(u32(ALG)+lp(content_digest))
    return lp(record)+lp(lp(certificate()))+lp(b'')
def approve(content_digest,key,run_id,commit):
    sig=subprocess.run(['openssl','dgst','-sha256','-sign',key],input=signed_data(content_digest),stdout=subprocess.PIPE,check=True).stdout
    return dict(digest=content_digest.hex(),signature=base64.b64encode(sig).decode(),run_id=run_id,commit=commit)
def assemble(parts, approval):
    actual=digest(parts)
    if actual.hex()!=approval['digest']:
        raise ValueError('Approval belongs to a different APK')
    pub=subprocess.run(['openssl','x509','-inform','DER','-pubkey','-noout'],input=certificate(),capture_output=True,check=True).stdout
    spki=subprocess.run(['openssl','pkey','-pubin','-outform','DER'],input=pub,capture_output=True,check=True).stdout
    signature=base64.b64decode(approval['signature'],validate=True)
    data=signed_data(actual)
    with tempfile.TemporaryDirectory() as d:
        path=Path(d)
        (path/'pub').write_bytes(pub)
        (path/'sig').write_bytes(signature)
        subprocess.run(['openssl','dgst','-sha256','-verify',str(path/'pub'),'-signature',str(path/'sig')],input=data,check=True)
    signer=lp(data)+lp(lp(u32(ALG)+lp(signature)))+lp(spki)
    value=lp(lp(signer))
    pair=struct.pack('<Q',4+len(value))+u32(0x7109871a)+value
    size=struct.pack('<Q',len(pair)+24)
    block=size+pair+size+b'APK Sig Block 42'
    body,cd,end=parts
    return body+block+cd+end[:16]+u32(len(body)+len(block))+end[20:]
if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('action',choices=['digest','approve','assemble'])
    parser.add_argument('input')
    parser.add_argument('extra',nargs='*')
    args=parser.parse_args()
    if args.action=='approve':
        key,run_id,commit=args.extra
        print(json.dumps(approve(bytes.fromhex(args.input),key,run_id,commit),indent=2))
    else:
        parts=sections(Path(args.input).read_bytes())
        if args.action=='digest':
            print(digest(parts).hex())
        else:
            approval,output=args.extra
            Path(output).write_bytes(assemble(parts,json.loads(Path(approval).read_text())))
