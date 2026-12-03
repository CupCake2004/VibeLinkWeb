import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const root=new URL('../../../../',import.meta.url);
export const pageRoot='/tools/qa/deepinfra-postanalysis/v1-indicators/';
const paths=new Set([
  ...['preview.html','qa.html','styles.css','screen.mjs','fixtures.mjs','diagnostic.mjs','preview-state.mjs'].map(x=>pageRoot+x),
  ...['indicators/calculator.mjs','indicators/presentation.mjs','indicators/window.mjs','indicators/synapse.mjs','structural-observations.mjs','dialogue-observations.mjs','revealed-game-events.mjs'].map(x=>'/frontend/analysis/'+x),
  ...['index.js','config.js','generate.js','materials.js','renderer.js','animation.js','quality.js','viewport.js','geometry.js','vendor/dependencies.js','poster.svg','neural.css'].map(x=>'/frontend/analytics/neural/'+x),
  '/frontend/analytics/analytics.model.mjs',
]);
export async function startPreview(port=5531){
  const server=createServer(async(req,res)=>{
    const path=(req.url??'').split('?')[0];
    if(req.method!=='GET'||!paths.has(path)){res.writeHead(404).end();return;}
    try{
      const body=await readFile(new URL(path.slice(1),root));
      res.writeHead(200,{'Content-Type':path.endsWith('.html')?'text/html; charset=utf-8':path.endsWith('.css')?'text/css; charset=utf-8':path.endsWith('.svg')?'image/svg+xml':'text/javascript; charset=utf-8',
        'Content-Security-Policy':"default-src 'self'; connect-src 'none'; object-src 'none'; frame-ancestors 'none'",'X-Content-Type-Options':'nosniff','Cache-Control':'no-store'}).end(body);
    }catch{res.writeHead(500).end();}
  });
  await new Promise((yes,no)=>{server.once('error',no);server.listen(port,'127.0.0.1',yes);});
  return {server,origin:'http://127.0.0.1:'+server.address().port};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const {origin}=await startPreview();for(const page of ['preview.html','qa.html'])console.log(origin+pageRoot+page);
}
