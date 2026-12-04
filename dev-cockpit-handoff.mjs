// DEV-only client transport. The caller supplies a verified navigation adapter.
// Keep session credentials in this tab's memory; never use URL or localStorage.
const hex64=/^[a-f0-9]{64}$/;
const hex32=/^[a-f0-9]{32}$/;
const terminal=new Set(['started','needs_selection','failed']);

export function createDevCockpit({origin,endpoint,handleRequest,fetcher=fetch,
                                 pageOrigin=globalThis.location?.origin}){
  const url=new URL(endpoint);
  const canonicalSameOrigin=origin==='https://mevicar.mtankurt.synology.me'&&url.href===origin+'/dev/cockpit';
  if(new URL(origin).origin!==origin||!origin.startsWith('https://')||
     new URL(origin).hostname.endsWith('.github.io')||pageOrigin!==origin||(url.origin===origin&&!canonicalSameOrigin)||url.protocol!=='https:'||url.username||url.password||
     url.pathname!=='/dev/cockpit'||url.search||url.hash||
     typeof handleRequest!=='function')throw Error('Invalid DEV cockpit configuration');
  let token=null, running=false, generation=0;
  async function send(auth,body){
    const response=await fetcher(url.href,{method:'POST',mode:'cors',credentials:'omit',
      cache:'no-store',redirect:'error',referrerPolicy:canonicalSameOrigin?'strict-origin':'no-referrer',
      headers:{Authorization:'Bearer '+auth,'Content-Type':'application/json'},
      body:JSON.stringify(body),signal:AbortSignal.timeout(6000)});
    if(!response.ok){if(response.status===403)disconnect();throw Error('DEV cockpit request rejected');}
    return response.json();
  }
  function disconnect(){generation++;token=null;}
  async function pair(secret){
    if(!hex64.test(secret)||running)throw Error('Invalid pairing or busy');
    disconnect();const own=generation;running=true;
    try{
      const reply=await send(secret,{action:'pair'});
      if(own!==generation||!hex64.test(reply.session))throw Error('Pairing invalidated');
      token=reply.session;
    }finally{running=false;}
  }
  async function poll(){
    if(!token||running)return false;
    running=true;const own=generation,session=token;
    try{
      const sentAt=Date.now();
      const reply=await send(session,{action:'poll'});
      if(own!==generation||!reply.request)return false;
      const req=reply.request;
      if(!hex32.test(req.request_id)||typeof req.destination!=='string'||
         req.destination.length<1||req.destination.length>200||req.preference!=='fastest'||
         !Number.isInteger(req.remaining_ms)||req.remaining_ms<0||req.remaining_ms>90000)
        throw Error('Invalid DEV navigation payload');
      let result='failed';
      try{
        // Adapter must guard destination identity, freshness, route ownership and
        // actual live guidance. The transport alone never asserts that it started.
        const valid=()=>own===generation&&Date.now()>=sentAt&&Date.now()<sentAt+req.remaining_ms;
        const value=valid()?await handleRequest(Object.freeze({...req}),valid):'failed';
        if(terminal.has(value))result=value;
      }catch{}
      if(own!==generation)return false;
      await send(session,{action:'ack',request_id:req.request_id,state:result});
      return true;
    }finally{running=false;}
  }
  return Object.freeze({pair,poll,disconnect,paired:()=>token!==null});
}
