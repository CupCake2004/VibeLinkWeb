// Ciphertext-only personal delivery. Shared wire format with the existing IDB adapter.
import {randomBytes,createPublicKey,publicEncrypt,createCipheriv,constants} from 'node:crypto';
export function sealPersonal(value,room,uid,spki){
 const recipient=createPublicKey({key:Buffer.from(spki,'base64'),format:'der',type:'spki'});if(recipient.asymmetricKeyType!=='rsa'||recipient.asymmetricKeyDetails?.modulusLength!==2048)throw Error('direct-delivery-key-invalid');
 const aad=JSON.stringify({version:'direct-app-emulator-1',roomId:room,audience:uid}),key=randomBytes(32),iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,iv);cipher.setAAD(Buffer.from(aad));
 try{return{aad,iv:iv.toString('base64'),ciphertext:Buffer.concat([cipher.update(JSON.stringify(value)),cipher.final(),cipher.getAuthTag()]).toString('base64'),wrappedKey:publicEncrypt({key:recipient,padding:constants.RSA_PKCS1_OAEP_PADDING,oaepHash:'sha256'},key).toString('base64')};}finally{key.fill(0);}
}
