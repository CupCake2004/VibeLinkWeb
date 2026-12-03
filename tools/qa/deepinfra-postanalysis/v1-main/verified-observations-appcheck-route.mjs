// Firebase Web SDK 10.11.1 targets Google's content host when exchanging
// an Enterprise assessment. This is an allowlist for the network runner,
// not an alternate provider, a token override, or a relaxed server check.
const project='vibelink-structural-qa-7c92';
const projectNumber='825874147388';
const app='1:825874147388:web:8e188b7cae94b7fbf27b39';
const origin='https://content-firebaseappcheck.googleapis.com';
const paths=new Set([project,projectNumber].map(p=>`/v1/projects/${p}/apps/${app}:exchangeRecaptchaEnterpriseToken`));

export function allowQaEnterpriseAppCheckExchange(url,method){
 if(method!=='POST'&&method!=='OPTIONS')return false;
 try{const u=new URL(url);return u.origin===origin&&!u.username&&!u.password&&paths.has(decodeURIComponent(u.pathname));}
 catch{return false;}
}
