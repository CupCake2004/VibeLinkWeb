import {openLocalConversationFactsStore} from './local-conversation-facts-store.mjs';
import {readDemonstratedSummary} from '../analysis/indicators/demonstrated-observations-v1.mjs';

// Same encrypted database/keys as Analytics; no experiment vault or model.
export function openLocalConversationStore(uid) {
  return openLocalConversationFactsStore(uid,{
    acceptedObservation:readDemonstratedSummary,
    enrichFacts({facts,demonstrated,roomId}) {
      const summary=readDemonstratedSummary(demonstrated,{roomId,owner:uid});
      if(summary)facts.demonstrated=summary;
    },
  });
}
