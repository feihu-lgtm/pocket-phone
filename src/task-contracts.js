// Business-specific envelopes for SillyTavern's existing json_schema channel.
// Non-strict schemas leave semantic validity to the original App validators.
// Gemini response_schema requires scalar types, non-empty OBJECT properties,
// and rejects `{type:'null'}` unions or unstripped `additionalProperties`.
const str={type:'string'}, num={type:'number'}, integer={type:'integer'}, bool={type:'boolean'};
const obj=(required,properties)=>({type:'object',required,properties});
const list=items=>({type:'array',items});
const arr=(items,minItems=0,maxItems)=>({type:'array',items,minItems,...(maxItems===undefined?{}:{maxItems})});
const schema=(name,value)=>({name:'phone_'+name,strict:false,value});
const commItem=obj(['id','category'],{id:str,category:str});
const commFields={comm_classifications:list(commItem)};
const article=obj(['headline','body','summary','section','placement','subject'],{
    headline:str,body:str,summary:str,section:str,placement:{type:'string',enum:['lead','feature','brief']},
    subject:{type:'string',enum:['world','character']},publicBasis:obj(['access','summary'],{access:str,summary:str,sourceIndex:integer}),
});
const assetRights=obj([],{sharePercent:num,expiresOn:str});
const residence=obj(['region','currency'],{region:str,currency:str,place:str,inferred:bool});
const holding=obj(['name','category'],{name:str,category:str,value:num,details:str,rights:assetRights});
const job=obj(['name'],{name:str,monthlySalary:num});
const residenceChange=obj(['sourceIndex','subject','status','region','currency'],{
    sourceIndex:integer,subject:str,status:str,region:str,currency:str,place:str,
});
const assetEvent=obj([],{
    id:str,ref:str,sourceIndex:integer,kind:str,name:str,amount:num,currency:str,date:str,
    category:str,marketValue:num,action:str,holdingId:str,details:str,rights:assetRights,
    jobId:str,monthlySalary:num,salary:bool,salaryMode:str,salaryEmployer:str,payDate:str,evidence:str,
});
const recoveredAsset=obj(['sourceIndex','name','category','owner'],{
    sourceIndex:integer,name:str,category:str,owner:str,marketValue:num,details:str,
});
const product=obj(['name','brand','luxury','description','image','price','currency','variants','reviews'],{
    name:str,brand:str,luxury:bool,description:str,image:str,price:num,currency:str,
    variants:arr(str),reviews:arr(obj(['name','rating','text'],{name:str,rating:integer,text:str})),
});
const foodDish=obj(['name','category','description','price'],{name:str,category:str,description:str,price:num});
const foodShop=obj(['name','cuisine','description','menu'],{name:str,branch:str,cuisine:str,description:str,menu:list(foodDish)});
const contactCandidate=obj(['name'],{
    name:str,source_name:str,aliases:list(str),relationship:str,established:bool,incidental:bool,
    evidence_refs:list(str),number:str,contact_kind:str,endpoint_name:str,endpoint_kind:str,
    target_name:str,supports_sms:bool,source:str,sourceIndex:integer,
    user_has_number:bool,can_use_phone:bool,status_reason:str,evidence:str,
});
const xMetrics=obj([],{likes:integer,reposts:integer,replies:integer});
const xCommentSample=obj(['text'],{
    key:str,accountId:str,name:str,aliases:list(str),handle:str,has_account:bool,
    text:str,replyTo:str,isAuthor:bool,category:str,
});
const xPublicBasis=obj(['access','summary'],{access:str,summary:str,sourceIndex:integer,involvesCharacters:bool});
const xAccountItem=obj(['name','handle'],{
    id:str,accountId:str,name:str,aliases:list(str),handle:str,bio:str,
    followers:integer,has_account:bool,dm_policy:str,authorKind:str,
});
const xDeal=obj(['id','kind'],{id:str,kind:{type:'string',enum:['accept','reject']},terms:str});
// The provider schema only describes field shapes; either/or is checked locally.
const xFeedShape=obj([],{
    posts:arr(obj(['text'],{
        text:str,accountId:str,name:str,aliases:list(str),handle:str,bio:str,followers:integer,
        dm_policy:str,authorKind:str,category:str,imageDescription:str,mentionsUser:bool,
        publicBasis:xPublicBasis,metrics:xMetrics,comments:list(xCommentSample),
    })),
    replies:arr(obj(['postId','text'],{postId:str,accountId:str,name:str,aliases:list(str),handle:str,has_account:bool,text:str,category:str})),
    accounts:arr(xAccountItem),
    activityReactions:arr(obj(['eventId','accountId','text'],{eventId:str,accountId:str,text:str,category:str})),
    engagementUpdates:arr(obj(['postId'],{postId:str,metrics:xMetrics,comments:list(xCommentSample)})),
    audience:obj([],{initialFollowers:integer}),
});
export const TASK_SCHEMAS={
    calendar:schema('calendar',obj(['region','timezone','years','holidays'],{
        region:str,timezone:str,years:arr(integer,2,2),
        // Avoid constrained-decoder state explosion from a 240-element array
        // containing nested anyOf alternatives. Output tuples are guided by
        // the calendar prompt; the local validator still enforces the 240 cap,
        // exact year range, real dates and names before saving anything.
        holidays:{type:'array',items:{type:'array',items:str}},
    })),
    xInitial:schema('x_initial_followers',obj(['initialFollowers'],{initialFollowers:{type:'integer',minimum:0}})),
    assetsInitial:schema('assets_initial',obj(['initial'],{
        date:str,currency:str,residence,
        initial:obj(['balance','holdings','jobs'],{balance:num,holdings:list(holding),jobs:list(job)}),note:str,
    })),
    assetsUpdate:schema('assets_update',{
        ...obj(['events','living','business'],{
        date:str,currency:str,residenceChange,
        events:list(assetEvent),
        salaries:list(obj(['id','monthlySalary'],{id:str,monthlySalary:num})),
        valuations:list(obj(['id','value'],{id:str,value:num})),
        living:obj(['total','bookedIds'],{total:num,bookedIds:list(str)}),
        business:list(obj(['id','netIncome'],{id:str,from:str,to:str,netIncome:num,bookedIds:list(str)})),
        ownership:list(obj(['category'],{eventId:str,orderId:str,itemId:str,category:str,value:num})),
        classifications:list(obj(['id','category'],{id:str,category:str})),
        recoveredAssets:list(recoveredAsset),
        note:str,
        }),
        // For provider compatibility require a normal envelope, including empty
        // placeholders on migration. The local early return still accepts old
        // migration-only replies; no provider-incompatible required-only anyOf.
    }),
    assetsRecovery:schema('assets_recovery',obj(['recoveredAssets'],{recoveredAssets:list(recoveredAsset)})),
    assetsResidence:schema('assets_residence_repair',obj([],{residence,date:str,currency:str})),
    daily:schema('daily',obj(['publication','location','articles'],{publication:str,location:str,articles:arr(article,9,9)})),
    amazon:schema('amazon_search',obj(['products'],{products:arr(product,4,6)})),
    sms:schema('sms_reply',obj(['status','text'],{
        status:{type:'string',enum:['reply','no_reply']},text:str,
        sms_reply_category:str,category:str,event_action:str,event_requires_response:bool,...commFields,
    })),
    call:schema('call_reply',obj(['status','text'],{
        status:{type:'string',enum:['answered','no_answer','declined']},text:str,
        category:str,event_action:str,event_requires_response:bool,...commFields,
    })),
    payment:schema('npc_payment',obj(['accept'],{accept:bool})),
    snapComment:schema('social_comment_reply',obj(['text'],{text:str,...commFields})),
    wechatMoments:schema('wechat_moments',obj(['moments','interactions'],{
        moments:arr(obj(['authorId','text'],{authorId:str,text:str,imageDescription:str,images:list(str)})),
        interactions:arr(obj(['momentId','authorId','kind'],{momentId:str,authorId:str,kind:{type:'string',enum:['like','comment']},text:str,replyTo:str})),
    })),
    xDm:schema('x_dm',obj(['status'],{status:{type:'string',enum:['reply','no_reply','request']},text:str,category:str,deal:xDeal,...commFields})),
    xFeed:schema('x_feed',xFeedShape),
    // Home/Square must supply posts; followed feeds still accept accounts-only.
    xFeedPosts:schema('x_feed_posts',{...xFeedShape,required:['posts']}),
    xComments:schema('x_comments',obj(['comments'],{comments:arr(xCommentSample)})),
    xPublic:schema('x_public_comment',obj(['text'],{
        text:str,reactions:arr(obj(['key','accountId','text'],{key:str,accountId:str,text:str,replyTo:str})),...commFields,
    })),
    xTrends:schema('x_trends',obj(['topics','evaluations'],{
        topics:arr(obj(['title','summary','sourcePostIds'],{title:str,summary:str,scope:str,sourcePostIds:list(str)})),
        evaluations:arr(obj(['postId','eligible'],{postId:str,eligible:bool,reason:str})),
    })),
    xStats:schema('x_post_impact',obj(['stats'],{stats:arr(obj(['postId','likes','reposts','replies','gained','lost'],{
        postId:str,likes:{type:'integer',minimum:0},reposts:{type:'integer',minimum:0},
        replies:{type:'integer',minimum:0},gained:{type:'integer',minimum:0},lost:{type:'integer',minimum:0},
    })),initialFollowers:integer})),
    xFloor:schema('x_floor_impact',obj(['effects'],{
        effects:arr(obj(['postId','gained','lost'],{postId:str,gained:{type:'integer',minimum:0},lost:{type:'integer',minimum:0}})),
        noGrowthReview:arr(obj(['sourceIndex','classification','reason'],{
            sourceIndex:integer,classification:{type:'string',enum:['unrelated','already_counted','no_new_audience']},reason:str,
        })),
    })),
    xPrivilege:schema('x_privilege',obj(['stance'],{stance:{type:'string',enum:['none','praise','attack']},target:str,identity:str,targetId:str})),
    snapChat:schema('social_chat',obj(['status'],{
        status:{type:'string',enum:['reply','no_reply']},
        messages:arr(obj(['text'],{kind:str,text:str})),
        text:str,kind:str,category:str,
        transfer:obj(['amount','currency'],{amount:str,currency:str,memo:str}),
        ...commFields,
    })),
    snapInvite:schema('social_invite',obj(['status'],{status:{type:'string',enum:['friends','pending','declined']},...commFields})),
    snapBatch:schema('social_invites_batch',obj(['results'],{
        results:arr(obj(['id','status'],{id:str,status:{type:'string',enum:['friends','pending','declined']}})),
    })),
    snapSearch:schema('social_accounts',obj(['accounts'],{
        accounts:arr(obj(['name','handle'],{name:str,aliases:list(str),handle:str,has_account:bool,invitation:str})),
    })),
    snapFeed:schema('social_feed',obj(['items'],{
        items:arr(obj(['text'],{accountId:str,name:str,kind:str,place:str,text:str,shared:bool})),
        reactions:arr(obj(['storyId','accountId','liked','text'],{storyId:str,accountId:str,liked:bool,text:str,category:str})),
    })),
    snapCall:schema('social_call',obj(['status'],{status:{type:'string',enum:['answered','no_answer']},text:str,category:str,...commFields})),
    snapTransfer:schema('social_transfer',obj(['status'],{status:{type:'string',enum:['accepted','declined','pending']},...commFields})),
    textRewrite:schema('message_rewrite',obj(['text'],{text:str,...commFields})),
    friends:schema('friends_response',obj([],{accepted:bool,name:str,aliases:arr(str),ambiguous:bool})),
    contacts:schema('contacts',obj(['contacts'],{contacts:arr(contactCandidate)})),
    food:schema('food_search',obj(['currency','shops'],{currency:str,shops:list(foodShop)})),
    accounts:schema('accounts_search',obj(['accounts'],{accounts:arr(xAccountItem)})),
};
export function modelProtocolError(task,fields,reason='模型未返回完整任务数据') {
    const missing=Array.isArray(fields)?fields.filter(x=>typeof x==='string').slice(0,30):[];
    return Object.assign(new Error(reason+(missing.length?'（缺少 '+missing.join('、')+'）':'')+'，本次未保存。'),{
        code:'PHONE_DATA_MISSING',retryable:true,missingFields:missing,
        diagnostic:'错误分类：模型任务协议缺字段；任务：'+task+'；缺少字段：'+(missing.join('、')||'无'),
    });
}
export function assertTaskResponse(data,contract,{optionalMissing=[],currentCurrency=null}={}) {
    if(!contract?.value)return data;
    const migration=contract.name==='phone_assets_update' && data?.residenceChange?.status==='completed' &&
        data.residenceChange.subject==='user' && !!currentCurrency && !!data.residenceChange.currency &&
        currentCurrency!==data.residenceChange.currency;
    const required=contract.name==='phone_assets_update' && !migration
        ? ['events','living','business'] : migration ? ['residenceChange']
        : contract.name==='phone_assets_initial' ? ['residence','initial'] : (contract.value.required||[]);
    if(contract.name==='phone_x_feed'&&!Object.hasOwn(data||{},'posts')&&!Object.hasOwn(data||{},'accounts'))
        throw modelProtocolError(contract.name,['posts 或 accounts'],'字段 posts 缺失');
    if(contract.name==='phone_friends_response'&&typeof data?.accepted!=='boolean'&&data?.ambiguous!==true)
        throw modelProtocolError(contract.name,['accepted 或 ambiguous']);
    const missing=required.filter(key=>!optionalMissing.includes(key)&&
        (!data||typeof data!=='object'||Array.isArray(data)||!Object.hasOwn(data,key)||data[key]===undefined));
    if(contract.name==='phone_assets_update'&&!migration&&data&&typeof data==='object'){
        for(const key of ['events','business'])if(!missing.includes(key)&&!Array.isArray(data[key]))missing.push(key);
        if(!missing.includes('living')){
            if(!data.living||typeof data.living!=='object'||Array.isArray(data.living))missing.push('living');
            else {
                if(data.living.total==null)missing.push('living.total');
                if(!Array.isArray(data.living.bookedIds))missing.push('living.bookedIds');
            }
        }
    }
    if(missing.length) {
        const specific={
            phone_calendar:'模型未返回完整日历资料',
            phone_x_initial_followers:'X 初始粉丝数据未交付',
            phone_assets_initial:'首次建账结果不完整',
            phone_daily:'模型未返回完整日报资料',
            phone_amazon_search:'Amazon 商品资料未交付',
            phone_contacts:'模型未返回完整联系人资料',
        };
        const reason=contract.name==='phone_assets_update' && missing.some(key=>key==='living'||key.startsWith('living.'))
            ? '缺少本期生活开销' : specific[contract.name] || '模型未返回完整任务数据';
        throw modelProtocolError(contract.name,missing,reason);
    }
    return data;
}
export function commonTaskSchema(app,prompt) {
    if(String(prompt).includes('当前任务：NPC 代付判断。'))return TASK_SCHEMAS.payment;
    if(app==='messages') {
        if(prompt.includes('仅基于此前交流重写'))return TASK_SCHEMAS.textRewrite;
        if(/只输出 JSON：[\s\S]*?\{"status":"reply 或 no_reply"/.test(prompt))return TASK_SCHEMAS.sms;
    }
    if((app==='phone'||app==='incoming')&&/只输出 JSON：[\s\S]*?\{"status":"answered 或 no_answer 或 declined"/.test(prompt))return TASK_SCHEMAS.call;
    if(app==='x') {
        if(prompt.includes('当前任务：X 私信。'))return TASK_SCHEMAS.xDm;
        if(prompt.includes('当前任务：X 公开评论区互动。'))return TASK_SCHEMAS.xPublic;
        if(prompt.includes('当前任务：X 未结算剧情楼层'))return TASK_SCHEMAS.xFloor;
        if(prompt.includes('stats 数组必须恰好覆盖列出的每个 postId'))return TASK_SCHEMAS.xStats;
        if(prompt.includes('当前任务：补齐此帖已有公开评论。'))return TASK_SCHEMAS.xComments;
        if(prompt.includes('趋势评估资料（人设用于判断身份'))return TASK_SCHEMAS.xTrends;
        if(prompt.includes('识别这一条公开推文本身'))return TASK_SCHEMAS.xPrivilege;
        if(prompt.includes('输出 {"posts":[{'))return TASK_SCHEMAS.xFeed;
    }
    if(['snapchat','whatsapp','wechat'].includes(app)) {
        const name={snapchat:'Snapchat',whatsapp:'WhatsApp',wechat:'微信'}[app];
        if(prompt.includes('当前任务：'+name+' stories 刷新。')||
            prompt.includes('当前任务：'+name+' spotlight 刷新。')||
            prompt.includes('当前任务：'+name+' map 刷新。'))return TASK_SCHEMAS.snapFeed;
        if(prompt.includes('当前任务：'+name+' 动态评论。'))return TASK_SCHEMAS.snapComment;
        if(prompt.includes('当前任务：仅重写选中的一条 '+name+' 消息。'))return TASK_SCHEMAS.textRewrite;
        if(prompt.includes('当前任务：'+name+' 新增联系人。'))return TASK_SCHEMAS.snapSearch;
        if(prompt.includes('当前任务：批量 '+name+' 好友邀请。'))return TASK_SCHEMAS.snapBatch;
        if(prompt.includes('当前任务：'+name+' 好友邀请。'))return TASK_SCHEMAS.snapInvite;
        if(prompt.includes('当前任务：'+name+' 聊天。'))return TASK_SCHEMAS.snapChat;
        if(prompt.includes('当前任务：'+name+' 语音通话')||prompt.includes('当前任务：'+name+' 视频通话'))return TASK_SCHEMAS.snapCall;
        if(prompt.includes('当前任务：'+(app==='snapchat'?'Snapcash':name+' 转账')+' 收款判断。'))return TASK_SCHEMAS.snapTransfer;
    }
    return null;
}
