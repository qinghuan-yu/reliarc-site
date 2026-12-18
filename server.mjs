import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { resolve, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
const base=fileURLToPath(new URL('./site/',import.meta.url));
const types={html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',css:'text/css; charset=utf-8',mp4:'video/mp4',jpg:'image/jpeg',webp:'image/webp',png:'image/png',svg:'image/svg+xml',ico:'image/x-icon',json:'application/json',vtt:'text/vtt; charset=utf-8',woff2:'font/woff2',txt:'text/plain; charset=utf-8'};
export const server=createServer(async(req,res)=>{
  try {
    if(!['HEAD','GET'].includes(req.method)) return res.writeHead(405).end();
    const path=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
    const file=resolve(base,'.'+(extname(path) ? path : '/index.html'));
    if(!file.startsWith(base)||file.includes('\0')) return res.writeHead(403).end();
    const {size}=await stat(file);
    const headers={'Content-Type':types[extname(file).slice(1)]||'application/octet-stream','Cache-Control':'no-cache','Accept-Ranges':'bytes'};
    let start=0,end=size-1;
    const part=req.headers.range?.match(/^bytes=(\d+)-(\d*)$/);
    if(part){
      start=Number(part[1]); if(part[2]) end=Math.min(end,Number(part[2]));
      if(start>end)return res.writeHead(416,{'Content-Range':'bytes */'+size}).end();
      headers['Content-Range']='bytes '+start+'-'+end+'/'+size;
    }
    res.writeHead(part?206:200,{...headers,'Content-Length':end-start+1});
    if (req.method==='HEAD') return res.end();
    const stream=createReadStream(file,{start,end});
    res.once('close',()=>stream.destroy());
    stream.on('error',()=>res.destroy()).pipe(res);
  } catch {res.writeHead(404).end();}
});
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  server.listen(Number(process.env.PORT||50228),'127.0.0.1',()=>console.log('http://127.0.0.1:'+server.address().port+'/'));
}
