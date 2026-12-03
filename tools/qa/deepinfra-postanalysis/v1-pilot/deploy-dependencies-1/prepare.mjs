// Explicit offline preparation; never installs dependencies or deploys automatically.
import {prepare} from './ops.mjs';
try {console.log(JSON.stringify(await prepare()));}
catch (e) {console.error(e.message); process.exitCode = 1;}
