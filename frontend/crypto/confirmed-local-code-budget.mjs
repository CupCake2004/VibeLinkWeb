// Rules are local and synchronous in the application. The input bound limits
// synchronous work. The timeout also handles failing/slow async adapters.
export async function resolveWithinLocalCodeBudget(resolveCodes,messages,{maxMessages=128,maxCharacters=16384,timeoutMs=250}={}){
  if(typeof resolveCodes!=='function'||!Array.isArray(messages)||!messages.length||messages.length>maxMessages||
      messages.some(row=>typeof row?.body!=='string')||
      messages.reduce((total,row)=>total+row.body.length,0)>maxCharacters)return null;
  const abort=new AbortController(),started=performance.now();
  let timer;
  try{
    const snapshot=structuredClone(messages);
    const result=await Promise.race([
      new Promise(resolve=>{timer=setTimeout(()=>{abort.abort();resolve(null);},timeoutMs);}),
      Promise.resolve().then(()=>resolveCodes(snapshot,abort.signal)),
    ]);
    return abort.signal.aborted||performance.now()-started>=timeoutMs?null:result??null;
  }catch{return null;}
  finally{clearTimeout(timer);abort.abort();}
}
