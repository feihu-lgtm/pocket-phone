import { JOURNAL_KEY, messageSignatures, revisionsFor, reconcileJournal, replayJournal, isMemoryHidden } from './journal.js';
import { createNarrativePrompt, bindStoryBridgeEvents, effectiveStoryChat } from './narrative-prompt.js';
export const OPINION_KEY='durian_phone_public_opinion';
// Keep legacy imports compatible; old automatic opinions and narrative square
// tags no longer create or inject records. Existing journal data is preserved.
export const opinionFromPost = () => null;
export const importStorySquare = raw => ({journal:raw,changed:false});
// Historical square/trend selections remain saved for compatibility, but
// no X square post, trend, or derived opinion enters narrative generation.
// Only the user's own X posts are provided by xStoryPrompt.
export const buildOpinionPrompt=(_state,_chat,_instruction)=>'';
export function createOpinionBridge({getContext,getSettings,onError=()=>{}}){
    let token=0,disposed=false;
    const output=createNarrativePrompt({getContext,key:OPINION_KEY,depth:1});
    const clear=()=>{token++;output.clear();};
    async function prepare(type='normal',_o,dry){
        if(dry)return;clear();if(disposed||['quiet','impersonate'].includes(type)||!getSettings().apps.x)return;
        const c=getContext(),metadata=c?.chatMetadata;if(!metadata||!c.chat?.length)return;
        const chat=effectiveStoryChat(c.chat,type);
        const signatures=messageSignatures(chat),turn=token;
        const current=()=>!disposed&&turn===token&&getSettings().apps.x&&getContext()?.chatMetadata===metadata&&JSON.stringify(messageSignatures(getContext()?.chat||[]).slice(0,signatures.length))===JSON.stringify(signatures);
        try{
            const rev=await revisionsFor(signatures),legacy=chat.some(isMemoryHidden)?await revisionsFor(messageSignatures(chat,true)):null;
            const state=replayJournal(reconcileJournal(metadata[JOURNAL_KEY],rev,legacy).journal);
            if(!current())return;
            const prompt=buildOpinionPrompt(state,chat,getSettings().prompts.xOpinion);
            output.set(prompt,current);
        }catch(e){onError(e);}
    }
    const unbind=bindStoryBridgeEvents({context:getContext(),onPrepare:prepare,onClear:clear});
    return {prepare,destroy(){clear();disposed=true;output.destroy();unbind();}};
}
