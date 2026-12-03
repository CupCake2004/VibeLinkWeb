// Buffer-to-SSE adaptation only. Does not edit provider text or tool arguments.
export function sseMessage(message){
 const events=[],push=(type,v)=>events.push('event: '+type+'\ndata: '+JSON.stringify({type,...v})+'\n\n');
 push('message_start',{message:{...message,content:[],stop_reason:null,stop_sequence:null,usage:{input_tokens:message.usage?.input_tokens??1,output_tokens:0}}});
 for(const [index,b]of message.content.entries()){
  push('content_block_start',{index,content_block:b.type==='text'?{type:'text',text:''}:{type:'tool_use',id:b.id,name:b.name,input:{}}});
  push('content_block_delta',{index,delta:b.type==='text'?{type:'text_delta',text:b.text}:{type:'input_json_delta',partial_json:JSON.stringify(b.input)}});push('content_block_stop',{index});
 }push('message_delta',{delta:{stop_reason:message.stop_reason,stop_sequence:null},usage:{output_tokens:message.usage?.output_tokens??1}});push('message_stop',{});return events.join('');
}
