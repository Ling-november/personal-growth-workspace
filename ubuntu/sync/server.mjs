import {Store,merge} from './merge.mjs'
import {readFileSync} from 'node:fs'
import {createServer} from 'node:https'
import {timingSafeEqual} from 'node:crypto'
import {networkInterfaces,homedir} from 'node:os'
import {join} from 'node:path'
process.umask(0o077)
const pairing=JSON.parse(readFileSync('pair.json'))
const secret=Buffer.from('Bearer '+pairing.token)
const db=new Store(process.env.TEST_DB||join(homedir(),'.local/share/personal-growth-workspace'))
const service=createServer({key:readFileSync('key.pem'),cert:readFileSync('cert.pem'),minVersion:'TLSv1.2',requestTimeout:20000,headersTimeout:10000},async(req,res)=>{
 function fail(code){res.writeHead(code,{'Connection':'close'});res.end()}
 const auth=Buffer.from(req.headers.authorization||'')
 if(req.method!=='POST'||req.url!=='/sync'||auth.length!==secret.length||!timingSafeEqual(auth,secret))return fail(403)
 try{
  const chunks=[]
  let bytes=0
  for await(const part of req){bytes+=part.length;if(bytes>8000000)return fail(413);chunks.push(part)}
  const result=merge(db,JSON.parse(Buffer.concat(chunks).toString()))
  res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'})
  res.end(result)
 }catch(err){fail(err.message==='too large'?413:422)}
})
service.maxConnections=6
function listen(){
 const address=pairing.ip
 const ready=process.env.TEST_DB||Object.values(networkInterfaces()).flat().some(x=>x.address===address)
 if(ready&&!service.listening)service.listen(pairing.port,address)
 if(!ready&&service.listening)service.close()
}
listen()
setInterval(listen,10000)
