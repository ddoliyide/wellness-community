import { createClient } from '@supabase/supabase-js';
import './style.css';

const $=i=>document.getElementById(i);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad=n=>String(n).padStart(2,'0');
const ymd=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const parse=s=>{const[y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d)};
const addD=(d,n)=>{const x=new Date(d);x.setDate(x.getDate()+n);return x};
const today=new Date();today.setHours(0,0,0,0);
const nextDow=w=>{let d=new Date(today);while(d.getDay()!==w)d=addD(d,1);return d};
const ico=(n,c='')=>`<svg class="${c}" aria-hidden="true"><use href="#i-${n}"/></svg>`;
const toast=t=>{const e=$('toast');e.textContent=t;e.classList.add('on');clearTimeout(toast.t);toast.t=setTimeout(()=>e.classList.remove('on'),2600)};

const GROUPS=[
 {id:'all',name:'Whole community',c:'#e0782f'},
 {id:'act',name:'Wellness Activities',c:'#3f9a5c'},
 {id:'one',name:'ONE Events',c:'#c2477a'},
 {id:'called',name:'The Called 2026',c:'#3b6fb6'},
 {id:'prayer',name:'Prayer & Encouragement',c:'#7a5bc7'},
 {id:'jobs',name:'Jobs & Opportunities',c:'#6b7570'},
 {id:'promo',name:'Support & Promotion',c:'#b08a1f'}];
const COLORS=['#1d5c4f','#c2477a','#3f9a5c','#3b6fb6','#7a5bc7','#b06a1f','#0f7a8a','#9b3b5a'];

/* ---------- backend ---------- */
const SB_URL=import.meta.env.VITE_SUPABASE_URL,SB_KEY=import.meta.env.VITE_SUPABASE_ANON_KEY;
const sb=createClient(SB_URL,SB_KEY,{auth:{persistSession:false}});
const photoUrl=path=>sb.storage.from('photos').getPublicUrl(path).data.publicUrl;

/* ---------- state ---------- */
const KEY='wc-v1';
let L;try{L=JSON.parse(localStorage.getItem(KEY)||'null')}catch(e){}
L=L||{};
if(!L.token){const a=new Uint8Array(24);crypto.getRandomValues(a);L.token=[...a].map(b=>b.toString(16).padStart(2,'0')).join('')}
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(L))}catch(e){}};save();
const S={members:[],events:[],ann:[],photos:[],loaded:false};
async function load(){
  const [m,e,r,a,p]=await Promise.all([
    sb.from('members').select('id,name'),
    sb.from('events').select('id,title,grp,date,start_time,end_time,mode,location,description,repeat,skip,host'),
    sb.from('rsvps').select('event_id,member_id,created_at').order('created_at'),
    sb.from('announcements').select('id,member_id,text,created_at').order('created_at',{ascending:false}).limit(20),
    sb.from('photos').select('id,member_id,path,caption,created_at').order('created_at',{ascending:false}).limit(200)]);
  const err=[m,e,r,a,p].find(x=>x.error);if(err)throw err.error;
  const going={};for(const x of r.data)(going[x.event_id]??=[]).push(x.member_id);
  S.members=m.data;
  S.events=e.data.map(x=>({id:x.id,title:x.title,grp:x.grp,date:x.date,start:x.start_time.slice(0,5),end:x.end_time?x.end_time.slice(0,5):'',mode:x.mode,where:x.location,desc:x.description,rep:x.repeat,skip:x.skip||[],host:x.host,going:going[x.id]||[]}));
  S.ann=a.data.map(x=>({id:x.id,by:x.member_id,at:Date.parse(x.created_at),text:x.text}));
  S.photos=p.data.map(x=>({id:x.id,url:photoUrl(x.path),name:x.caption,by:x.member_id}));
  S.loaded=true;
}
const rpc=async(fn,args)=>{const{data,error}=await sb.rpc(fn,args);if(error)throw error;return data};
const who=()=>({p_member:ME,p_token:L.token});
const mgr=()=>({...who(),p_passcode:L.passcode||null});
const fail=e=>{console.error(e);toast(/attempts/i.test(e?.message||'')?e.message:'Something went wrong. Check your connection and try again.')};
const denied=()=>{if(L.passcode){delete L.passcode;save()}toast('Only the person who posted it or an organizer can do that.')};
let ME=L.meId||null;
const mem=id=>S.members.find(m=>m.id===id);
const me=()=>mem(ME);
const grp=id=>GROUPS.find(g=>g.id===id)||GROUPS[0];
const colorOf=id=>COLORS[[...id].reduce((a,c)=>a+c.charCodeAt(0),0)%COLORS.length];
const initials=n=>n.split(/\s+/).map(w=>w[0]).slice(0,2).join('').toUpperCase();
const av=(id,c='')=>{const m=mem(id);return m?`<span class="av ${c}" style="background:${colorOf(id)}" title="${esc(m.name)}">${esc(initials(m.name))}</span>`:''};
const isOrg=()=>!!L.passcode;
const canManage=e=>isOrg()||e.host===ME;

/* ---------- time helpers ---------- */
const fmtT=t=>{if(!t)return'';let[h,m]=t.split(':').map(Number);const ap=h<12?'AM':'PM';h=h%12||12;return m?`${h}:${pad(m)} ${ap}`:`${h} ${ap}`};
const dayName=s=>{const d=parse(s);if(s===ymd(today))return'Today';if(s===ymd(addD(today,1)))return'Tomorrow';return d.toLocaleDateString(undefined,{weekday:'long',month:'short',day:'numeric'})};
const at=(on,t)=>{const[h,m]=t.split(':').map(Number);const d=parse(on);d.setHours(h,m);return d};
function occ(from,to){
  const out=[];
  for(const e of S.events){let d=parse(e.date);
    if(e.rep==='weekly'){while(d<from)d=addD(d,7);for(;d<=to;d=addD(d,7))if(!(e.skip||[]).includes(ymd(d)))out.push({...e,on:ymd(d)})}
    else if(d>=from&&d<=to)out.push({...e,on:ymd(d)})}
  return out.sort((a,b)=>(a.on+a.start).localeCompare(b.on+b.start));
}
const upcoming=(days=45)=>occ(today,addD(today,days)).filter(e=>at(e.on,e.end||e.start)>=new Date());
function status(e){
  const now=new Date(),s=at(e.on,e.start),en=e.end?at(e.on,e.end):new Date(+s+36e5);
  if(now>=new Date(+s-15*6e4)&&now<=en)return{live:true,txt:now>=s?'Happening now':'Starting soon'};
  const h=(s-now)/36e5;
  if(h<24)return{txt:`Starts in ${h<1?Math.max(1,Math.round(h*60))+' min':Math.round(h)+' h'}`};
  const d=Math.round((parse(e.on)-today)/864e5);return{txt:`In ${d} day${d>1?'s':''}`};
}
const going=e=>e.going.includes(ME);
const stamp=(on,t)=>on.replace(/-/g,'')+'T'+t.replace(':','')+'00';
const endT=e=>e.end||(()=>{let[h,m]=e.start.split(':').map(Number);return pad(Math.min(h+1,23))+':'+pad(m)})();
const gcal=e=>{const p=new URLSearchParams({action:'TEMPLATE',text:e.title,dates:stamp(e.on,e.start)+'/'+stamp(e.on,endT(e)),details:[e.desc,e.mode==='online'?e.where:''].filter(Boolean).join('\n\n'),location:e.where});if(e.rep)p.set('recur','RRULE:FREQ=WEEKLY');return'https://calendar.google.com/calendar/render?'+p};
const ocal=e=>'https://outlook.live.com/calendar/0/action/compose?'+new URLSearchParams({subject:e.title,startdt:`${e.on}T${e.start}:00`,enddt:`${e.on}T${endT(e)}:00`,body:e.desc||'',location:e.where,path:'/calendar/action/compose',rru:'addevent'});
const maps=e=>'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(e.where);
const waText=e=>`${e.title} · ${grp(e.grp).name}\n${dayName(e.on)}, ${fmtT(e.start)}\n${e.where}`;
const safeUrl=u=>/^https:\/\//i.test(u||'')?u:'';

/* ---------- shell ---------- */
const NAV=[['home','Home','home'],['events','Events','cal'],['gallery','Gallery','photo']];
let view='home',evTab='upcoming',evGroup=L.evGroup||'',evQ='',memQ='',memG='',openEv=null;
function shell(){
  $('nav').innerHTML=NAV.map(([id,l,i])=>`<a href="#${id}" ${view===id?'aria-current="page"':''}>${ico(i)}${l}</a>`).join('');
  $('mtab').innerHTML=NAV.map(([id,l,i])=>`<a href="#${id}" ${view===id?'aria-current="page"':''}>${ico(i)}${l}</a>`).join('');
  $('meBox').innerHTML=`${av(ME)}<div style="flex:1"><b>${esc(me().name)}</b><br><button class="linkb" data-notme>Not you?</button></div>`;
  $('mMe').innerHTML=av(ME);
  $('orgBtn').textContent=isOrg()?'Organizer mode on · Turn off':'Organizer? Unlock tools';$('orgTag').hidden=!isOrg();
}

/* ---------- event list row ---------- */
function evRow(e,i){
  const g=grp(e.grp),d=parse(e.on),st=status(e);
  return `<button class="ev" data-ev="${i}"><div class="cal"><small style="background:${g.c}">${d.toLocaleDateString(undefined,{month:'short'}).toUpperCase()}</small><b>${d.getDate()}</b></div>
  <div><h4>${esc(e.title)}</h4><div class="m"><span>${fmtT(e.start)}</span><span>${e.mode==='online'?'Online':esc(e.where.split(',')[0])}</span><span style="display:inline-flex;align-items:center;gap:6px"><span class="dot" style="background:${g.c}"></span>${esc(g.name)}</span>${e.rep?'<span>Weekly</span>':''}</div></div>
  <div class="r">${st.live?`<span class="badge ok">● ${st.txt}</span>`:''}${going(e)?'<span class="badge ok">Going</span>':''}<span class="stack">${e.going.slice(0,3).map(id=>av(id)).join('')}</span><span class="mute" style="font-size:13px">${e.going.length}</span></div></button>`;
}
let listed=[];
const rows=arr=>{const start=listed.length;listed.push(...arr);return arr.map((e,k)=>evRow(e,start+k)).join('')};

/* ---------- views ---------- */
function vHome(){
  const up=upcoming();
  const next=up.find(e=>going(e))||up[0];
  const once=a=>{const seen=new Set(next?[next.id]:[]);return a.filter(e=>!seen.has(e.id)&&seen.add(e.id))};
  const yours=once(up.filter(e=>going(e))).slice(0,4);
  const fromGroups=once(up.filter(e=>!going(e))).slice(0,5);
  const h=new Date().getHours();
  let html=`<div class="ph"><div><h1>Good ${h<12?'morning':h<18?'afternoon':'evening'}, ${esc(L.firstName||me().name)}</h1><p>Here's what's happening in the community.</p></div></div><div class="hgrid"><div>`;
  if(next){const st=status(next),g=grp(next.grp);listed.push(next);
    html+=`<section class="next" aria-label="Next up"><div class="k"><span class="badge">${st.live?'● ':''}${st.txt}</span><span>${going(next)?'You’re going':'Next in the community'} · ${esc(g.name)}</span></div>
    <h2>${esc(next.title)}</h2><div class="w"><span>${dayName(next.on)}, ${fmtT(next.start)}${next.end?' – '+fmtT(next.end):''}</span><span>${next.mode==='online'?'Online':esc(next.where)}</span></div>
    <div class="row">${next.mode==='online'&&safeUrl(next.where)?`<a class="btn lg white" href="${esc(safeUrl(next.where))}" target="_blank" rel="noopener">${ico('video')}${st.live?'Join now':'Join link'}</a>`:`<a class="btn lg white" href="${esc(maps(next))}" target="_blank" rel="noopener">${ico('pin')}Directions</a>`}
    ${going(next)?'':`<button class="btn lg secondary" data-rsvp="${next.id}">I’m going</button>`}<button class="btn lg secondary" data-ev="${listed.length-1}">Details</button>
    <span class="going"><span class="stack">${next.going.slice(0,4).map(id=>av(id)).join('')}</span>${next.going.length} going</span></div></section>`}
  html+=`<div class="sec"><div class="sech"><h3>Your plans</h3><a href="#events" data-evtab="going">See all</a></div>${yours.length?`<div class="list">${rows(yours)}</div>`:'<div class="list"><p class="empty">Tap “I’m going” on an event and it shows up here.</p></div>'}</div>
  <div class="sec"><div class="sech"><h3>Also coming up</h3><a href="#events">All events</a></div>${fromGroups.length?`<div class="list">${rows(fromGroups)}</div>`:'<div class="list"><p class="empty">Nothing else on the calendar this month.</p></div>'}</div></div><div>`;
  html+=`<section class="card panel"><div class="sech"><h3>Announcements</h3></div>${S.ann.map(a=>`<div class="ann"><div class="by">${av(a.by)}<b>${esc(mem(a.by)?.name||'Organizer')}</b><span class="mute">${ago(a.at)}</span>${isOrg()||a.by===ME?`<button class="linkb" style="margin-left:auto" data-delann="${a.id}">Remove</button>`:''}</div><p>${esc(a.text)}</p></div>`).join('')}
   <form class="compose" id="annF"><input id="annIn" placeholder="Share an announcement" aria-label="Announcement"><button class="btn primary sm">Post</button></form><button class="btn secondary" style="width:100%;margin-top:12px" data-round>Weekly roundup for WhatsApp</button></section>`;
  const wk=upcoming(7);
  html+=`<section class="card panel"><div class="sech"><h3>This week at a glance</h3></div>${[...Array(7)].map((_,i)=>{const k=ymd(addD(today,i)),a=wk.filter(e=>e.on===k);return `<div class="req"><div class="t"><b style="font-weight:500">${i===0?'Today':i===1?'Tomorrow':addD(today,i).toLocaleDateString(undefined,{weekday:'long'})}</b><small>${a.length?a.map(e=>esc(e.title)).join(' · '):'Nothing planned'}</small></div><span>${[...new Set(a.map(e=>grp(e.grp).c))].map(c=>`<span class="dot" style="background:${c};margin-left:3px"></span>`).join('')}</span></div>`}).join('')}</section></div></div>`;
  return html;
}
const ago=t=>{const m=Math.round((Date.now()-t)/6e4);return m<60?`${Math.max(1,m)} min ago`:m<1440?`${Math.round(m/60)} h ago`:`${Math.round(m/1440)} d ago`};

function vEvents(){
  let list=upcoming(60);
  const counts={upcoming:list.length,going:list.filter(going).length};
  if(evTab==='going')list=list.filter(going);
  if(evGroup)list=list.filter(e=>e.grp===evGroup);
  if(evQ)list=list.filter(e=>(e.title+' '+e.desc+' '+e.where).toLowerCase().includes(evQ.toLowerCase()));
  const by={};list.forEach(e=>(by[e.on]??=[]).push(e));
  return `<div class="ph"><div><h1>Events</h1><p>Everything coming up across the community.</p></div><div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn secondary" data-round>Weekly roundup</button><button class="btn primary" data-act="post">${ico('plus')}Post an event</button></div></div>
  <div class="tabs">${[['upcoming','All upcoming'],['going','Going']].map(([k,l])=>`<button data-evtab="${k}" aria-pressed="${evTab===k}">${l}<span class="n">${counts[k]}</span></button>`).join('')}</div>
  <div class="tools"><label class="search">${ico('search','mute')}<input id="evQ" placeholder="Search events" value="${esc(evQ)}" aria-label="Search events" style="font-size:15px"></label>
  <select class="sel" id="evG" aria-label="Group"><option value="">All groups</option>${GROUPS.map(g=>`<option value="${g.id}" ${evGroup===g.id?'selected':''}>${esc(g.name)}</option>`).join('')}</select></div>
  ${Object.keys(by).length?Object.entries(by).map(([k,a])=>`<div class="dayh">${dayName(k)}</div><div class="list">${rows(a)}</div>`).join(''):`<div class="list"><p class="empty">${evTab==='going'?'You haven’t RSVP’d to anything yet.':'No events match.'}</p></div>`}`;
}



function vGallery(){
  return `<div class="ph"><div><h1>Gallery</h1><p>Photos from our gatherings. Add yours after an event.</p></div><label class="btn primary" for="upl" style="cursor:pointer">${ico('plus')}Add photos</label><input type="file" id="upl" accept="image/*" multiple hidden></div>
  <p class="note" style="margin:-12px 0 16px">Only share photos the people in them are happy to have shared. Organizers can remove any photo.</p>
  <div class="pgrid">${S.photos.map(p=>`<div style="position:relative"><a class="phl" href="${esc(p.url)}" target="_blank" rel="noopener"><img src="${esc(p.url)}" alt="${esc(p.name||'Photo')}" loading="lazy">${p.name?`<span>${esc(p.name)}</span>`:''}</a>${isOrg()||p.by===ME?`<button class="btn secondary sm" style="position:absolute;top:8px;right:8px" data-delph="${p.id}">Remove</button>`:''}</div>`).join('')}</div>
  ${S.photos.length?'':'<div class="list"><p class="empty">No photos yet. Add some from your last gathering.</p></div>'}`;
}


function render(){
  if(!S.loaded){$('main').innerHTML='<p class="empty" style="padding:40px 0">Loading…</p>';return}
  if(ME&&!mem(ME)){ME=null;delete L.meId;save()}
  if(!ME){$('welcome').hidden=false;wRender();return}
  $('welcome').hidden=true;
  listed=[];
  $('main').innerHTML=installTip()+({home:vHome,events:vEvents,gallery:vGallery}[view]||vHome)();
  shell();
}
function route(){view=NAV.some(n=>n[0]===location.hash.slice(1))?location.hash.slice(1):'home';render();scrollTo(0,0)}
addEventListener('hashchange',route);

/* ---------- event drawer ---------- */
function showEv(e){
  openEv=e;const g=grp(e.grp),st=status(e),host=mem(e.host),url=safeUrl(e.where);
  $('evGroup').innerHTML=`<span class="dot" style="background:${g.c}"></span>${esc(g.name)}`;
  $('evBody').innerHTML=`${st.live?`<span class="badge ok">● ${st.txt}</span>`:`<span class="badge">${st.txt}</span>`}<h2 id="evTitle">${esc(e.title)}</h2>
  <div class="facts"><div class="fact">${ico('clock')}<div>${dayName(e.on)}<small>${fmtT(e.start)}${e.end?' – '+fmtT(e.end):''}</small></div></div>
   <div class="fact">${ico(e.mode==='online'?'video':'pin')}<div>${e.mode==='online'?'Online meeting':esc(e.where)}<small>${e.mode==='online'?(url?esc(new URL(url).host):''):'In person'}</small></div></div>
   ${e.rep?`<div class="fact">${ico('repeat')}<div>Every week</div></div>`:''}
   <div class="fact">${ico('user')}<div>Hosted by ${esc(host?.name||'a member')}</div></div></div>
  <div class="rsvp"><button class="y" data-rsvp="${e.id}" aria-pressed="${going(e)}">${going(e)?'✓ Going':'I’m going'}</button><button class="n" data-unrsvp="${e.id}" aria-pressed="${!going(e)}">Can’t make it</button></div>
  <div class="dacts">${e.mode==='online'&&url?`<a class="btn ${st.live?'go':'primary'}" href="${esc(url)}" target="_blank" rel="noopener">${ico('video')}${st.live?'Join now':'Open meeting link'}</a>`:`<a class="btn primary" href="${esc(maps(e))}" target="_blank" rel="noopener">${ico('pin')}Get directions</a>`}
   <span class="mwrap"><button class="btn secondary" data-calmenu>${ico('cal')}Add to calendar</button></span>
   <a class="btn secondary" href="https://wa.me/?text=${encodeURIComponent(waText(e))}" target="_blank" rel="noopener">${ico('share')}Share</a></div>
  ${e.desc?`<div class="dl">About</div><p class="desc">${esc(e.desc)}</p>`:''}
  <div class="dl">${e.going.length} going</div><div class="att">${e.going.map(id=>mem(id)?`<span class="p">${av(id)}${esc(mem(id).name)}</span>`:'').join('')||'<span class="mute">Be the first.</span>'}</div>
  ${canManage(e)?`<div class="dl">Manage${isOrg()&&e.host!==ME?' (organizer)':''}</div><div style="display:flex;flex-wrap:wrap;gap:8px"><button class="btn secondary sm" data-editev="${e.id}">Edit event</button>${e.rep?`<button class="btn secondary sm" data-skip="${e.id}" data-on="${e.on}">Cancel ${esc(parse(e.on).toLocaleDateString(undefined,{month:'short',day:'numeric'}))} only</button>`:''}<button class="btn secondary sm" data-delev="${e.id}">${e.rep?'Delete whole series':'Delete event'}</button></div>`:''}`;
  if(!$('evd').open)$('evd').showModal();
}

/* ---------- post dialog ---------- */
let mode='online';
function setMode(m){mode=m;document.querySelectorAll('#modeSeg button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.mode===m));$('linkF').hidden=m!=='online';$('placeF').hidden=m==='online'}
$('fGroup').innerHTML=GROUPS.map(g=>`<option value="${g.id}">${esc(g.name)}</option>`).join('');
let editing=null;
function openPost(e){$('pf').reset();editing=e||null;setMode(e?e.mode:'online');$('postTitle').textContent=e?'Edit event':'Post an event';$('pf').querySelector('[type=submit]').textContent=e?'Save changes':'Post event';$('pf').querySelector('.paste').hidden=!!e;
  if(e){$('fTitle').value=e.title;$('fGroup').value=e.grp;$('fRep').value=e.rep||'';$('fDate').value=e.date;$('fStart').value=e.start;$('fEnd').value=e.end||'';$('fDesc').value=e.desc||'';if(e.mode==='online')$('fLink').value=e.where;else $('fPlace').value=e.where}
  else $('fDate').value=ymd(today);
  $('postd').showModal()}
$('fillB').onclick=()=>{
  const s=$('pasteBox').value;if(!s.trim()){toast('Paste a message first');return}let n=0;
  const u=s.match(/https?:\/\/\S+/);if(u){$('fLink').value=u[0].replace(/[).,]+$/,'');setMode('online');n++}
  const dm=s.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/);
  if(dm){let y=dm[3]?+dm[3]:today.getFullYear();if(y<100)y+=2000;let d=new Date(y,+dm[1]-1,+dm[2]);if(!dm[3]&&d<addD(today,-60))d.setFullYear(y+1);$('fDate').value=ymd(d);n++}
  else if(/\btomorrow\b/i.test(s)){$('fDate').value=ymd(addD(today,1));n++}
  else if(/\btoday\b/i.test(s)){$('fDate').value=ymd(today);n++}
  const tm=s.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)/i);if(tm){let h=+tm[1]%12;if(/p/i.test(tm[3]))h+=12;$('fStart').value=pad(h)+':'+(tm[2]||'00');n++}
  const kw=[['pray','prayer'],['devotion','prayer'],['hike','act'],['walk','act'],['stretch','act'],['yoga','act'],['worship','one'],['job','jobs'],['résumé','jobs'],['resume','jobs']];
  const k=kw.find(([w])=>s.toLowerCase().includes(w));if(k){$('fGroup').value=k[1];n++}
  if(!$('fTitle').value){const w=(s.match(/\b([A-Za-z]+)\s+(?:happening|starts|is happening)\b/i)||[])[1];if(w){$('fTitle').value=w[0].toUpperCase()+w.slice(1)+(/pray/i.test(w)?' call':'');n++}}
  if(/every\s+(week|mon|tue|wed|thu|fri|sat|sun)/i.test(s))$('fRep').value='weekly';
  toast(n?'Filled in what we found. Check it over.':'Couldn’t find details in that message.');
};
$('pf').addEventListener('submit',ev=>{
  if(!ev.target.checkValidity())return;
  ev.preventDefault();
  const where=mode==='online'?$('fLink').value.trim():$('fPlace').value.trim();
  if(!where){toast(mode==='online'?'Add the meeting link':'Add the place');return}
  const f={title:$('fTitle').value.trim(),grp:$('fGroup').value,date:$('fDate').value,start:$('fStart').value,end:$('fEnd').value,mode,where,desc:$('fDesc').value.trim(),rep:$('fRep').value};
  const btn=$('pf').querySelector('[type=submit]');btn.disabled=true;
  rpc('save_event',{p_id:editing?editing.id:null,p:f,...mgr()}).then(async id=>{
    if(!id){denied();return}
    await load();$('postd').close();
    if(editing){$('evd').close();render();const e=S.events.find(x=>x.id===id);toast(`Saved. ${e?.going.length||0} people who RSVP’d keep their spot.`);editing=null;return}
    $('pasteBox').value='';evTab='upcoming';if(location.hash!=='#events')location.hash='events';else render();toast('Posted. Everyone in the community can see it.');
  }).catch(fail).finally(()=>{btn.disabled=false});
});

function roundup(){
  const by={};upcoming(6).forEach(e=>(by[e.on]??=[]).push(e));
  let t=`*Wellness Community: this week* 🌅\n`;
  for(const[k,a]of Object.entries(by))t+=`\n*${dayName(k)}*\n`+a.map(e=>`• ${fmtT(e.start)} ${e.title} (${grp(e.grp).name})${e.mode==='online'?'\n  '+e.where:'\n  📍 '+e.where}`).join('\n')+'\n';
  return t+(Object.keys(by).length?'':'\nNothing on the calendar this week.\n')+'\nRSVP and add to your calendar in the app.';
}
/* ---------- interactions ---------- */
function closeMenus(){document.querySelectorAll('.menu').forEach(m=>m.remove())}
document.addEventListener('click',ev=>{
  const t=ev.target.closest('button,a,[data-close]');
  if(!t?.closest('.mwrap'))closeMenus();
  if(!t)return;
  const d=t.dataset;
  if('close' in d){t.closest('dialog').close()}
  else if(d.act==='post'){openPost()}
  else if(d.editev){openPost(S.events.find(x=>x.id===d.editev))}
  else if(d.skip){if(!confirmTap(t))return;rpc('skip_week',{p_id:d.skip,p_on:d.on,...mgr()}).then(async ok=>{if(!ok)return denied();await load();$('evd').close();render();toast(`Cancelled for ${parse(d.on).toLocaleDateString(undefined,{weekday:'long',month:'short',day:'numeric'})}. Other weeks are unchanged.`)}).catch(fail)}
  else if(d.delann){if(!confirmTap(t))return;rpc('delete_announcement',{p_id:d.delann,...mgr()}).then(async ok=>{if(!ok)return denied();await load();render();toast('Announcement removed')}).catch(fail)}
  else if('round' in d){const t=roundup();$('rText').value=t;$('rWa').href='https://wa.me/?text='+encodeURIComponent(t);$('rdlg').showModal()}
  else if('copyround' in d){navigator.clipboard?.writeText($('rText').value).then(()=>toast('Copied. Paste it into Announcements.'),()=>toast('Copy isn’t allowed here. Select the text instead.'))}
  else if('org' in d){if(isOrg()){delete L.passcode;save();render();toast('Organizer mode off')}else{$('of').reset();$('orgd').showModal()}}
  else if(d.delph){if(!confirmTap(t))return;fetch('/api/photo-delete',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({id:d.delph,member:ME,token:L.token,passcode:L.passcode||null})}).then(async r=>{if(r.status===403)return denied();if(!r.ok)throw new Error(await r.text());await load();render();toast('Photo removed')}).catch(fail)}
  else if('tipx' in d){L.tipDone=true;save();render()}
  else if('install' in d){deferredInstall?.prompt();deferredInstall=null}
  else if(d.ev!==undefined){showEv(listed[+d.ev])}
  else if(d.rsvp||d.unrsvp){const id=d.rsvp||d.unrsvp,yes=!!d.rsvp,e=S.events.find(x=>x.id===id);if(!e)return;
    const before=e.going;e.going=yes?[...new Set([...e.going,ME])]:e.going.filter(x=>x!==ME);render();if(openEv)showEv({...openEv,going:e.going});
    rpc('set_rsvp',{p_event:id,...who(),p_going:yes}).then(()=>{if(yes)toast('You’re going. Add it to your calendar so you don’t miss it.')}).catch(err=>{e.going=before;render();if(openEv)showEv({...openEv,going:before});fail(err)})}
  else if('calmenu' in d){const open=t.parentElement.querySelector('.menu');closeMenus();if(open)return;const e=openEv;
    t.insertAdjacentHTML('afterend',`<div class="menu" style="top:46px;left:0"><a href="${esc(gcal(e))}" target="_blank" rel="noopener">Google Calendar</a><a href="/api/ics?id=${encodeURIComponent(e.id)}&on=${e.on}">Apple Calendar</a><a href="${esc(ocal(e))}" target="_blank" rel="noopener">Outlook</a><button data-copyev>Copy details</button></div>`)}
  else if('copyev' in d){navigator.clipboard?.writeText(waText(openEv)).then(()=>toast('Copied'),()=>toast('Copy isn’t allowed here'));closeMenus()}
  else if(d.delev){if(!confirmTap(t))return;rpc('delete_event',{p_id:d.delev,...mgr()}).then(async ok=>{if(!ok)return denied();await load();$('evd').close();render();toast('Event deleted')}).catch(fail)}
  else if(d.evtab){evTab=d.evtab;if(view!=='events'){location.hash='events'}else render()}
});
document.addEventListener('submit',ev=>{
  if(ev.target.id==='of'){ev.preventDefault();const code=$('oCode').value.trim();if(!code)return;
    rpc('check_organizer',{p_passcode:code}).then(ok=>{if(!ok){toast('That passcode didn’t work.');return}L.passcode=code;save();$('orgd').close();render();toast('Organizer tools unlocked on this phone')}).catch(fail)}
  if(ev.target.id==='annF'){ev.preventDefault();const v=$('annIn').value.trim();if(!v)return;
    rpc('post_announcement',{p_text:v,...who()}).then(async()=>{await load();render();toast('Announcement posted')}).catch(fail)}
});
document.addEventListener('input',ev=>{
  if(ev.target.id==='evQ'){evQ=ev.target.value;const p=ev.target.selectionStart;render();const i=$('evQ');i.focus();i.setSelectionRange(p,p)}
});
document.addEventListener('change',ev=>{
  const t=ev.target;
  if(t.id==='evG'){evGroup=t.value;L.evGroup=evGroup;save();render()}
  if(t.id==='upl'){const files=[...t.files].filter(f=>f.type.startsWith('image/')).slice(0,10);t.value='';if(files.length)uploadPhotos(files)}
});
document.querySelectorAll('#modeSeg button').forEach(b=>b.onclick=()=>setMode(b.dataset.mode));
$('evd').addEventListener('close',()=>{openEv=null});
document.querySelectorAll('dialog').forEach(dl=>dl.addEventListener('click',e=>{if(e.target===dl)dl.close()}));
/* ---------- name-only identity ---------- */
const disp=()=>{const f=$('wFirst').value.trim(),l=$('wName').value.trim().replace(/\s+/g,' ');return f&&l?f[0].toUpperCase()+'. '+l[0].toUpperCase()+l.slice(1):''};
function wRender(){
  const d=disp();$('wShow').textContent=d||'F. Lastname';
  const q=$('wName').value.trim().toLowerCase(),fi=($('wFirst').value.trim()[0]||'').toLowerCase();
  const hits=q.length>=2?S.members.filter(m=>{const w=m.name.toLowerCase();return w.split(' ').slice(1).join(' ').startsWith(q)&&(!fi||w[0]===fi)}).slice(0,3):[];
  $('wSug').innerHTML=hits.length?`<div class="sug"><p>Already been here, maybe on another phone?</p>${hits.map(m=>`<button type="button" data-iam="${m.id}">${av(m.id)}<span>${esc(m.name)}</span><span>That's me</span></button>`).join('')}</div>`:'';
  $('wGo').textContent=hits.some(m=>m.name.toLowerCase()===d.toLowerCase())?'Continue as new person':'Continue';
}
function signIn(id){ME=id;L.meId=id;L.firstName=$('wFirst').value.trim()||L.firstName||'';save();render();toast(`Welcome, ${L.firstName||me().name}`)}
$('wName').addEventListener('input',wRender);$('wFirst').addEventListener('input',wRender);
$('wf').addEventListener('submit',ev=>{
  ev.preventDefault();const name=disp();if(!name)return;
  rpc('join_community',{p_name:name,p_token:L.token}).then(async id=>{await load();signIn(id)}).catch(fail);
});
document.addEventListener('click',ev=>{
  const t=ev.target.closest('[data-iam],[data-notme]');if(!t)return;
  if(t.dataset.iam){const id=t.dataset.iam;rpc('claim_member',{p_member:id,p_token:L.token}).then(()=>signIn(id)).catch(fail)}
  else{ME=null;delete L.meId;delete L.firstName;delete L.passcode;save();$('wName').value='';$('wFirst').value='';render();setTimeout(()=>$('wFirst').focus(),50)}
});
/* ---------- photos ---------- */
async function shrink(f){
  const img=await createImageBitmap(f,{imageOrientation:'from-image'}).catch(()=>null);
  if(!img)throw new Error('unreadable image');
  const k=Math.min(1,1600/Math.max(img.width,img.height)),c=document.createElement('canvas');
  c.width=Math.round(img.width*k);c.height=Math.round(img.height*k);c.getContext('2d').drawImage(img,0,0,c.width,c.height);
  return await new Promise(res=>c.toBlob(res,'image/jpeg',.85));
}
async function uploadPhotos(files){
  toast(`Uploading ${files.length} photo${files.length>1?'s':''}…`);let done=0;
  for(const f of files){
    try{const blob=await shrink(f),path=crypto.randomUUID()+'.jpg';
      const up=await sb.storage.from('photos').upload(path,blob,{contentType:'image/jpeg'});if(up.error)throw up.error;
      await rpc('add_photo',{p_path:path,p_caption:'',...who()});done++}
    catch(e){console.error(e)}
  }
  await load().catch(()=>{});render();
  toast(done===files.length?'Photos added. Thanks for sharing!':`${done} of ${files.length} photos added. Try the others again.`);
}
/* ---------- small helpers ---------- */
function confirmTap(b){if(b.dataset.armed)return true;const t=b.textContent;b.dataset.armed=1;b.textContent='Tap again to confirm';setTimeout(()=>{if(b.isConnected){delete b.dataset.armed;b.textContent=t}},3000);return false}
let deferredInstall=null;
addEventListener('beforeinstallprompt',e=>{e.preventDefault();deferredInstall=e;render()});
const standalone=()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone;
function installTip(){
  if(L.tipDone||standalone()||view!=='home'||!matchMedia('(max-width: 900px)').matches)return'';
  const ios=/iphone|ipad|ipod/i.test(navigator.userAgent);
  return `<section class="card panel" style="margin-bottom:16px;display:flex;gap:12px;align-items:center"><svg class="logo" style="width:40px;height:40px;flex:none"><use href="#logo"/></svg><div style="flex:1;font-size:14px"><b>Keep it on your home screen</b><br><span class="mute">${deferredInstall?'Open it like an app, one tap away.':ios?'Tap the Share button, then “Add to Home Screen”.':'Open your browser menu, then “Add to Home screen”.'}</span></div>${deferredInstall?'<button class="btn primary sm" data-install>Add</button>':''}<button class="btn ghost sm" data-tipx aria-label="Dismiss">Done</button></section>`;
}
/* ---------- start ---------- */
let lastLoad=0;
async function refresh(){if(document.querySelector('dialog[open]')||document.activeElement?.matches('input,textarea,select'))return;try{await load();lastLoad=Date.now();render()}catch(e){console.error(e)}}
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&Date.now()-lastLoad>30e3)refresh()});
setInterval(()=>{if(document.visibilityState==='visible')refresh()},120e3);
route();
load().then(()=>{lastLoad=Date.now();render()}).catch(e=>{console.error(e);$('main').innerHTML='<p class="empty" style="padding:40px 0">Couldn’t load the community right now. Check your connection and refresh.</p>'});
