import {createStudio} from './server.mjs';
import {timingSafeEqual} from 'node:crypto';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {mkdir,mkdtemp,rmdir} from 'node:fs/promises';
import {join} from 'node:path';

export function createWorker({origin,secret,storage,...options}){
 if(!origin||new URL(origin).origin!==origin||!origin.startsWith('https://'))throw Error('Set SAUXI_WEB_ORIGIN to the exact HTTPS frontend origin without a trailing slash.');
 if(!/^[A-Za-z0-9_-]{43,128}$/.test(secret||''))throw Error('Set SAUXI_ACCESS_TOKEN to a random 32-byte base64url value.');
 if(!storage)throw Error('Set SAUXI_DATA_DIR to a persistent directory.');
 const expected=Buffer.from('Bearer '+secret);
 function authorize(req,res){
  res.setHeader('Vary','Origin');
  if(req.url==='/health'&&req.method==='GET'&&!req.headers.origin)return true;
  if(req.headers.origin!==origin)return false;
  res.setHeader('Access-Control-Allow-Origin',origin);
  if(req.method==='OPTIONS'){
   res.writeHead(204,{'Access-Control-Allow-Methods':'GET,POST','Access-Control-Allow-Headers':'Authorization,Content-Type','Access-Control-Max-Age':'600'});
   res.end();return false
  }
  const auth=Buffer.from(req.headers.authorization||'');
  return auth.length===expected.length&&timingSafeEqual(auth,expected)
 }
 return createStudio({...options,storage,authorize});
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const data=process.env.SAUXI_DATA_DIR;
 if(process.env.RAILWAY_SERVICE_ID&&(!data||process.env.RAILWAY_VOLUME_MOUNT_PATH!==data))
  throw Error('Attach a persistent Railway volume at SAUXI_DATA_DIR before starting Studio.');
 const server=createWorker({origin:process.env.SAUXI_WEB_ORIGIN,secret:process.env.SAUXI_ACCESS_TOKEN,storage:process.env.SAUXI_DATA_DIR});
 await mkdir(data,{recursive:true});
 await rmdir(await mkdtemp(join(data,'.storage-check-')));
 server.listen(Number(process.env.PORT||8080),process.env.SAUXI_BIND||'127.0.0.1',()=>console.log('Sauxi private API ready.'));
}
