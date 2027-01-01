import json,os,subprocess,secrets,ssl,base64
from pathlib import Path
os.umask(0o077)
import sys,ipaddress
ip=str(ipaddress.IPv4Address(sys.argv[1]))
if Path('pair.json').exists():raise SystemExit('Already configured')
subprocess.run(['openssl','req','-x509','-newkey','rsa:3072','-nodes','-keyout','key.pem','-out','cert.pem','-days','730','-subj','/CN=GrowthLocal','-addext','subjectAltName=IP:'+ip,'-addext','basicConstraints=critical,CA:FALSE'],check=True,stderr=subprocess.DEVNULL)
cert=ssl.PEM_cert_to_DER_cert(Path('cert.pem').read_text())
Path('pair.json').write_text(json.dumps(dict(format='growth-pair-1',ip=ip,port=38451,token=secrets.token_urlsafe(32),cert=base64.b64encode(cert).decode())))
