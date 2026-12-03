'use strict';
// Explicit local registration; importing this file never registers/deploys a function.
function registerPostanalysisQa(target,{emulator=false,enabled=false,projectId=''}={}){
 if(!enabled)return false;
 if(!emulator||!projectId.startsWith('demo-'))throw new Error('postanalysis-registration-test-only');
 target.postanalyseConversationPrepared=require('./conversation.postanalysis.functions').postanalyseConversationPrepared;return true;
}
module.exports={registerPostanalysisQa};
