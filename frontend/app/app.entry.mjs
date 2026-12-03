import {directEmulatorRequested} from '../analysis/direct-base/main-app/gate.mjs';
if(directEmulatorRequested()){
 const response=await fetch('/__direct/config');if(!response.ok)throw Error('direct-emulator-server-required');
 const c=await response.json();if(c.qaOnly!==true||c.projectId!=='demo-vibelink-direct-v1'||c.externalCallable!==false)throw Error('direct-emulator-config-denied');
 globalThis.__VIBELINK_DIRECT_EMULATOR__=Object.freeze(c);
 await import('../analysis/direct-base/main-app/boot.mjs');
}else await import('./app.script.js?v=20261018-assisted-head1');
