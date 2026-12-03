// Same existing IndexedDB vault and AES key; no network or automatic invocation.
const VERSION='postanalysis-flow-2';
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{8,128}$/.test(x);
const result=r=>new Promise((resolve,reject)=>{r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(new Error('postanalysis-vault-read-failed'));});
const done=tx=>new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onabort=tx.onerror=()=>reject(new Error('postanalysis-vault-write-failed'));});
const b64=b=>btoa(String.fromCharCode(...new Uint8Array(b))),bytes=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
export function createPreparedPostanalysisVault({database,key,uid,webCrypto=globalThis.crypto}){
 if(!uid||key?.extractable!==false||key.algorithm?.name!=='AES-GCM'||key.algorithm.length!==256)throw new Error('invalid-postanalysis-vault');
 const names=room=>{if(!id(room))throw new Error('invalid-postanalysis-room');const p=VERSION+':'+room;return{grant:p+':grant',value:p+':result',pair:p+':delivery',snapshot:p+':snapshot'};};
 const aad=room=>new TextEncoder().encode(VERSION+'\0'+uid+'\0'+room);
 const read=k=>result(database.transaction('meta').objectStore('meta').get(k));
 async function grant(room,revision,allowed){const n=names(room);if(!Number.isSafeInteger(revision)||revision<1)throw new Error('invalid-consent-revision');
  const tx=database.transaction('meta','readwrite'),finished=done(tx),s=tx.objectStore('meta'),r=s.get(n.grant);
  r.onsuccess=()=>{s.put({epoch:(r.result?.epoch||0)+1,revision,allowed},n.grant);if(!allowed){s.delete(n.value);s.delete(n.pair);s.delete(n.snapshot);}};await finished;
 }
 return{
  allowPostanalysis:(room,revision)=>grant(room,revision,true),
  revokePostanalysis:(room,revision)=>grant(room,revision,false),
  async rememberPostanalysisSnapshot(room,digest){if(!/^[a-f0-9]{64}$/.test(digest))throw new Error('invalid-snapshot-digest');const tx=database.transaction('meta','readwrite'),finished=done(tx);tx.objectStore('meta').put(digest,names(room).snapshot);await finished;},
  getPostanalysisSnapshot:room=>read(names(room).snapshot),
  async postanalysisDeliveryKey(room){const n=names(room);let pair=await read(n.pair);
   if(!pair){const candidate=await webCrypto.subtle.generateKey({name:'RSA-OAEP',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},false,['encrypt','decrypt']);
    const tx=database.transaction('meta','readwrite'),finished=done(tx),s=tx.objectStore('meta'),r=s.get(n.pair);r.onsuccess=()=>{pair=r.result||candidate;if(!r.result)s.put(candidate,n.pair);};await finished;}
   if(pair.privateKey.extractable||pair.privateKey.algorithm.name!=='RSA-OAEP')throw new Error('invalid-delivery-private-key');
   return b64(await webCrypto.subtle.exportKey('spki',pair.publicKey));
  },
  async openPostanalysisDelivery(room,envelope,revision){const pair=await read(names(room).pair),expected=JSON.stringify({version:VERSION,roomId:room,revision,audience:uid});
   if(!pair||envelope?.version!==VERSION||envelope.aad!==expected||!envelope.wrappedKeys?.[uid])throw new Error('delivery-unavailable-or-unbound');
   const raw=new Uint8Array(await webCrypto.subtle.decrypt({name:'RSA-OAEP'},pair.privateKey,bytes(envelope.wrappedKeys[uid])));
   try{const aes=await webCrypto.subtle.importKey('raw',raw,'AES-GCM',false,['decrypt']),cipher=bytes(envelope.ciphertext),tag=bytes(envelope.tag),joined=new Uint8Array(cipher.length+tag.length);joined.set(cipher);joined.set(tag,cipher.length);
    const plain=await webCrypto.subtle.decrypt({name:'AES-GCM',iv:bytes(envelope.iv),additionalData:new TextEncoder().encode(expected),tagLength:128},aes,joined);
    return JSON.parse(new TextDecoder().decode(plain));}finally{raw.fill(0);}
  },
  async savePostanalysis(room,record,isCurrent=()=>false){const n=names(room),g=await read(n.grant);
   if(!g?.allowed||g.revision!==record?.consentRevision||record.version!==VERSION||record.analysis?.status!=='complete'||record.productScoresEnabled!==false||!isCurrent())throw new Error('postanalysis-save-not-authorized');
   const iv=webCrypto.getRandomValues(new Uint8Array(12)),ciphertext=new Uint8Array(await webCrypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad(room)},key,new TextEncoder().encode(JSON.stringify(record))));
   const tx=database.transaction('meta','readwrite'),finished=done(tx),s=tx.objectStore('meta'),r=s.get(n.grant);let saved=false;
   r.onsuccess=()=>{if(r.result?.allowed&&r.result.epoch===g.epoch&&r.result.revision===g.revision&&isCurrent()){s.put({iv,ciphertext},n.value);saved=true;}};await finished;if(!saved)throw new Error('postanalysis-revoked-before-save');
  },
  async getPostanalysis(room){const n=names(room),tx=database.transaction('meta'),s=tx.objectStore('meta'),[g,v]=await Promise.all([result(s.get(n.grant)),result(s.get(n.value))]);if(!g?.allowed||!v)return null;
   const plain=await webCrypto.subtle.decrypt({name:'AES-GCM',iv:v.iv,additionalData:aad(room)},key,v.ciphertext),record=JSON.parse(new TextDecoder().decode(plain)),current=await read(n.grant);
   if(record.version!==VERSION||record.consentRevision!==g.revision)throw new Error('postanalysis-vault-binding-mismatch');return current?.allowed&&current.epoch===g.epoch?record:null;
  }
 };
}
