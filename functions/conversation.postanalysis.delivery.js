'use strict';
const {createPublicKey,publicEncrypt,constants,randomBytes,createCipheriv,createHash}=require('node:crypto');
const VERSION='postanalysis-flow-2';
function publicKey(value){
 if(typeof value!=='string'||value.length>800||!/^[A-Za-z0-9+/]+=*$/.test(value))throw new Error('invalid-delivery-key');
 const key=createPublicKey({key:Buffer.from(value,'base64'),format:'der',type:'spki'});
 if(key.asymmetricKeyType!=='rsa'||key.asymmetricKeyDetails?.modulusLength!==2048)throw new Error('invalid-delivery-key');return key;
}
function snapshotDigest(roomId,messages){
 const ordered=[...messages].sort((a,b)=>a.sentAtMs-b.sentAtMs||(a.id<b.id?-1:a.id>b.id?1:0));
 return createHash('sha256').update(JSON.stringify({version:VERSION,roomId,messages:ordered.map(m=>({id:m.id,author:m.author,text:m.text,sentAtMs:m.sentAtMs}))})).digest('hex');
}
function sealOne(record,roomId,revision,uid,recipientKey){
 const plain=Buffer.from(JSON.stringify(record));if(plain.length>524288)throw new Error('delivery-result-too-large');
 const aad=JSON.stringify({version:VERSION,roomId,revision,audience:uid}),key=randomBytes(32),iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,iv);cipher.setAAD(Buffer.from(aad));
 try{return{version:VERSION,aad,iv:iv.toString('base64'),ciphertext:Buffer.concat([cipher.update(plain),cipher.final()]).toString('base64'),tag:cipher.getAuthTag().toString('base64'),wrappedKeys:{[uid]:publicEncrypt({key:publicKey(recipientKey),padding:constants.RSA_PKCS1_OAEP_PADDING,oaepHash:'sha256'},key).toString('base64')}};}
 finally{plain.fill(0);key.fill(0);}
}
function sealDelivery(record,roomId,revision,keys){
 const recipients=Object.fromEntries(Object.entries(keys).map(([uid,key])=>[uid,sealOne({...record,audience:uid,analysis:{...record.analysis,cells:record.analysis.cells.filter(c=>c.author===record.participantRoles[uid])}},roomId,revision,uid,key)]));
 const sealed={version:VERSION,recipients};if(Buffer.byteLength(JSON.stringify(sealed))>900000)throw new Error('delivery-result-too-large');return sealed;
}
module.exports={VERSION,publicKey,snapshotDigest,sealDelivery};
