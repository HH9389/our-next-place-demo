
let token='',data=null,busy=false,filter='all',activeId=null,toastTimer;
const galleryPositions=Object.create(null);
const noteDrafts=Object.create(null);
const viewModes={all:'card',mutual:'card',reviewed:'card'};let cardFromList=false;
const $=id=>document.getElementById(id);
function factualCheck(p,pattern){try{const local=typeof p.local_checks==='string'?JSON.parse(p.local_checks):p.local_checks;return local?.checks?.find(c=>pattern.test(c.title||'')&&typeof c.text==='string'&&c.text&&['area_context','postcode_context','address_matched','checked'].includes(c.status));}catch{return null;}}
function knownParking(value){return typeof value==='string'&&value.trim().length>0&&!/not established|unknown|unconfirmed|unverified|not confirmed/i.test(value);}
function quickFacts(p){
 const facts=[];
 if(Number.isInteger(Number(p.bedrooms))&&Number(p.bedrooms)>0)facts.push({symbol:'bed',label:'Bedrooms',value:String(p.bedrooms)});
 const styles={'semi-detached':'Semi','detached':'Detached','end-terrace':'End terrace','cottage':'Cottage','bungalow':'Bungalow','terraced':'Terrace'};
 if(styles[p.type])facts.push({symbol:'home',label:'Home',value:styles[p.type]});
 if(knownParking(p.parking)){const value=/on[ -](?:road|street)/i.test(p.parking)?'On street':/garage/i.test(p.parking)?'Garage':/drive/i.test(p.parking)?'Driveway':/allocated/i.test(p.parking)?'Own space':'Listed';facts.push({symbol:'car',label:'Parking',value:value+(/likely|appears|estimated/i.test(p.parking)?'?':''),detail:p.parking,tone:value==='On street'?'watch':''});}
 if(/confirmed|explicit/i.test(p.downstairs_wc)&&!/unconfirmed|unknown|unverified|not /i.test(p.downstairs_wc))facts.push({symbol:'wc',label:'Downstairs loo',value:'Yes',detail:p.downstairs_wc});
 const epc=String(p.epc||'').match(/^(?:EPC(?: rating)?\s*[:\-]?\s*)?([A-G])\b/i);
 if(epc&&!/unknown|unconfirmed|unverified|not confirmed/i.test(p.epc))facts.push({symbol:'energy',label:'Energy',value:epc[1].toUpperCase(),detail:p.epc,tone:/[AB]/i.test(epc[1])?'good':/[CD]/i.test(epc[1])?'watch':'caution'});
 return facts;
}
// Summaries describe the evidence we actually have, never an inferred home guarantee.
function areaGlance(p){
 const result=[],add=(pattern,symbol,label,describe)=>{const check=factualCheck(p,pattern);if(!check)return;const [value,scope]=describe(check);result.push({symbol,label,value,scope,check});};
 add(/broadband/i,'wifi','Broadband',c=>{const m=c.text.match(/Gigabit:\s*([\d.]+%)/i);return [m?m[1]+' gigabit':'Local coverage','Nearby homes'];});
 add(/^Full fibre in the wider area$/i,'wifi','Full fibre',c=>{const m=c.text.match(/([\d.]+)% of homes/i);return [m?m[1]+'% covered':'Wider coverage','Council area'];});
 add(/mobile/i,'signal','Phone signal',c=>{const m=c.text.match(/([\d.]+)% of premises indoors/i);return [m?Math.round(Number(m[1]))+'% indoors':'Local coverage',c.scope==='local authority'?'Council area · 4G':'Local area'];});
 add(/^Crime in the local area$/i,'shield','Crime nearby',c=>{const m=c.text.match(/([\d,]+) recorded offences/i),months=c.text.match(/(\d+) returned months/i);return [m?m[1]+' offences':'Local figures',months?months[1]+' months · 1 mile':'See area and dates'];});
 add(/^Recent sales nearby$/i,'price','Nearby sold prices',c=>{const values=(c.sales||[]).map(r=>Number(r.price)).filter(x=>Number.isFinite(x)&&x>0),fmt=n=>'£'+Math.round(n/1000)+'k';return [values.length?(Math.min(...values)===Math.max(...values)?fmt(values[0]):fmt(Math.min(...values))+'–'+fmt(Math.max(...values))):'See nearby sales',values.length?values.length+' examples':'Completed sales'];});
 const band=String(p.council_tax||'').match(/\b(?:band\s*[:\-]?\s*|^)([A-H])\b/i);
 if(band&&!/unknown|unconfirmed|not (?:known|confirmed)|not established/i.test(p.council_tax))result.push({symbol:'tax',label:'Council tax',value:'Band '+band[1].toUpperCase(),scope:'Listing says',check:{text:p.council_tax,url:p.source}});
 return result;
}
const paths={home:'M3 10 12 3l9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1Z',heart:'M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z',thumb:'M17 3h4v11h-4M17 12l-4 9a3 3 0 0 1-3-3l1-4H5a2 2 0 0 1-2-2l1-7a2 2 0 0 1 2-2h11Z',bed:'M3 18v3m18-3v3M3 10V5h18v5M2 18v-6a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v6ZM7 10V7h4v3m2 0V7h4v3',car:'m5 6-2 6v7h3v-3h12v3h3v-7l-2-6Zm-2 6h18M6 13v1m12-1v1',pin:'M20 10c0 6-8 11-8 11S4 16 4 10a8 8 0 1 1 16 0Zm-5 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0',check:'m5 12 4 4L19 6',warning:'m12 3 10 18H2Zm0 6v5m0 3v.1',lock:'M6 10h12v11H6Zm3 0V6a3 3 0 0 1 6 0v4m-3 5v2',left:'m15 5-7 7 7 7',right:'m9 5 7 7-7 7',down:'m6 9 6 6 6-6',refresh:'M20 7v5h-5M4 17v-5h5m10-3A7 7 0 0 0 6 6L4 9m16 6-2 3a7 7 0 0 1-13-3',external:'M14 3h7v7m0-7L10 14m0-11H3v18h18v-7'};
function icon(name){const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('fill','none');svg.setAttribute('stroke','currentColor');svg.setAttribute('stroke-width','1.7');svg.setAttribute('stroke-linecap','round');svg.setAttribute('stroke-linejoin','round');svg.classList.add('icon');svg.setAttribute('aria-hidden','true');const p=document.createElementNS(svg.namespaceURI,'path');p.setAttribute('d',paths[name]||paths.home);svg.append(p);return svg;}
function el(tag,text,cls){const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;}
function link(url,text){const a=el('a',text);try{if(new URL(url).protocol!=='https:')return el('span','Source unavailable');a.href=url;a.target='_blank';a.rel='noopener noreferrer';a.referrerPolicy='no-referrer';}catch{return el('span','Source unavailable');}return a;}
function pill(text,tone,symbol){const p=el('span',undefined,'pill '+tone);if(symbol)p.append(icon(symbol));p.append(el('span',text));return p;}
function rpc(){return Promise.reject(Error('The demo has no server connection.'));}
function activeProperty(p){return p.active!==false&&p.active!=='false'&&!['sold','sstc','under_offer','withdrawn','rolled_back'].includes(p.listing_status)&&!/(?:\bsold\b|\bsstc\b|\bunder offer\b|\bwithdrawn\b|no longer on the market)/i.test(String(p.availability||''));}
function items(){return data.properties.filter(p=>filter==='mutual'?p.voting.mutual:filter==='reviewed'?!!p.voting.own:!p.voting.own&&activeProperty(p));}
function toast(text){clearTimeout(toastTimer);$('toast').textContent=text;$('toast').classList.add('visible');toastTimer=setTimeout(()=>$('toast').classList.remove('visible'),3200);}
async function load(action='list',extra={}){
 if(busy)return false;busy=true;document.querySelectorAll('.vote,.save-note').forEach(b=>b.disabled=true);$('status').textContent=action==='vote'?'Saving your vote…':action==='note'?'Saving your note…':'Refreshing…';
 try{data=await rpc(action,extra);$('identity').textContent=data.person;$('identity').title='Your private view';$('avatar').textContent=data.person.charAt(0);render();$('status').textContent=data.omitted_records?'A few homes couldn’t load. We’ll keep the rest here for you.':'';return true;}
 catch(e){if(e.status===401||e.status===403||/ONP_MAINTENANCE/.test(e.message))window.dispatchEvent(new Event('onp-opening-denied'));$('status').textContent=e.message;toast(e.message);return false;}
 finally{busy=false;document.querySelectorAll('.vote,.save-note').forEach(b=>b.disabled=false);}
}
function change(direction){if(!data||busy)return;const list=items(),index=list.findIndex(p=>p.id===activeId);if(index+direction<0||index+direction>=list.length)return;activeId=list[index+direction].id;render();}
async function vote(value){
 if(busy||!activeId)return;const current=activeId,list=items(),index=list.findIndex(p=>p.id===current),nextId=list[index+1]?.id;
 const property=data.properties.find(p=>p.id===current),note=noteDrafts[current]??property.own_note??'';
 if(!await load('vote',{id:current,value,note}))return;
 delete noteDrafts[current];
 const result=data.properties.find(p=>p.id===current).voting;
 toast(result.mutual?'♥ A mutual Love! Added to your shared shortlist.':value+' saved. Let’s see the next one.');
 if(nextId&&items().some(p=>p.id===nextId)){activeId=nextId;render();$('homes').querySelector('h2')?.focus({preventScroll:true});window.scrollTo({top:0,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});}
}
function galleryPhotos(p){
 const found=new Map();let entries=[];try{entries=typeof p.gallery==='string'?JSON.parse(p.gallery):p.gallery||[];}catch{}
 for(const entry of entries){try{const raw=typeof entry==='string'?entry:entry.url,u=new URL(raw);if(u.protocol==='https:')found.set(u.origin+u.pathname,raw);}catch{}}
 if(!found.size&&p.photo_url&&p.photo_rights){try{const u=new URL(p.photo_url);if(u.protocol==='https:')found.set(u.origin+u.pathname,p.photo_url);}catch{}}
 return [...found.values()];
}
function retryableGalleryImage(image,retry){
 retry.type='button';retry.hidden=true;
 image.onerror=()=>{image.hidden=true;retry.hidden=false;};
 image.onload=()=>{image.hidden=false;retry.hidden=true;};
 retry.onclick=event=>{event.stopPropagation();const url=image.getAttribute('src');if(!url)return;retry.hidden=true;image.removeAttribute('src');image.loading='eager';image.src=url;};
}
function photo(p){
 const box=el('div',undefined,'photo swipe-gallery'),photos=galleryPhotos(p);box.setAttribute('aria-label','Photo gallery for '+p.name);
 const viewport=el('div',undefined,'gallery-viewer');viewport.setAttribute('role','region');viewport.setAttribute('aria-label','Swipe left or right to browse property photos');viewport.tabIndex=0;
 let index=Math.min(galleryPositions[p.id]||0,Math.max(0,photos.length-1));
 const count=el('span',photos.length?(index+1)+' / '+photos.length:'No photos','gallery-count');count.setAttribute('aria-live','polite');
 const open=photos.length?link(photos[index],'⤢'):null;if(open){open.classList.add('gallery-expand');open.setAttribute('aria-label','Open current photo at full size');}
 const previous=el('button',undefined,'gallery-arrow gallery-previous'),next=el('button',undefined,'gallery-arrow gallery-next');previous.type=next.type='button';previous.append(icon('left'));next.append(icon('right'));previous.setAttribute('aria-label','Previous photo');next.setAttribute('aria-label','Next photo');
 const nearby=center=>{for(const n of [center-1,center,center+1]){const img=viewport.children[n]?.querySelector('img');if(img&&!img.getAttribute('src'))img.src=photos[n];}};
 const update=()=>{if(!box.isConnected||!viewport.clientWidth)return;index=Math.max(0,Math.min(photos.length-1,Math.round(viewport.scrollLeft/(viewport.clientWidth||1))));nearby(index);galleryPositions[p.id]=index;count.textContent=(index+1)+' / '+photos.length;if(open)open.href=photos[index];previous.disabled=index===0;next.disabled=index>=photos.length-1;};
 const move=step=>{const target=Math.max(0,Math.min(photos.length-1,index+step));nearby(target);viewport.scrollTo({left:target*viewport.clientWidth,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});};
 photos.forEach((url,n)=>{const slide=el('div',undefined,'gallery-slide');slide.setAttribute('role','group');slide.setAttribute('aria-label','Photo '+(n+1)+' of '+photos.length);const image=el('img');image.alt=p.name+' — photo '+(n+1)+' of '+photos.length;image.referrerPolicy='no-referrer';image.decoding='async';image.loading=n===index?'eager':'lazy';image.draggable=false;const retry=el('button','Retry photo','gallery-error');retry.setAttribute('aria-label','Retry photo '+(n+1));retryableGalleryImage(image,retry);slide.append(retry);slide.append(image);viewport.append(slide);});nearby(index);
 viewport.addEventListener('scroll',update,{passive:true});previous.onclick=()=>move(-1);next.onclick=()=>move(1);
 viewport.addEventListener('keydown',e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();e.stopPropagation();move(e.key==='ArrowRight'?1:-1);}});
 box.append(viewport);
 if(!photos.length){const f=el('div',undefined,'fallback photo-placeholder');f.append(icon('home'),el('strong','Picture the possibilities'),el('span','No photos here just yet. Try the original listing.'),link(p.source,'Open the source listing ↗'));box.append(f);}
 const top=el('div',undefined,'photo-top'),sold=/\bSOLD\b/i.test(p.availability),sstc=/\bSSTC\b/i.test(p.availability);top.append(pill(!activeProperty(p)?(p.listing_status||p.availability||'Unavailable').replace('_',' '):'Check availability with agent','availability '+(!activeProperty(p)?'bad':''),!activeProperty(p)?'warning':'home'));box.append(top);
 const controls=el('div',undefined,'gallery-controls');controls.append(count);if(open)controls.append(open);const original=link(p.source,'Original listing ↗');original.classList.add('gallery-original');controls.append(original);box.append(controls);
 if(photos.length>1){box.append(previous,next,el('span','Swipe to explore','gallery-swipe-hint'));}
 else if(photos.length===1)box.append(el('span','Only one photo is available on the original listing','gallery-swipe-hint'));
 box.resumeGallery=()=>{if(!box.isConnected||!viewport.clientWidth)return;viewport.scrollLeft=index*viewport.clientWidth;if(photos.length)update();};
 requestAnimationFrame(box.resumeGallery);
 return box;
}
function feature(symbol,text){const x=el('span',undefined,'feature');x.append(icon(symbol),el('span',text));return x;}
Object.assign(paths,{info:'M12 8h.1M11 12h1v5m0-15a10 10 0 1 0 0 20 10 10 0 0 0 0-20',wifi:'M2 8a17 17 0 0 1 20 0M5 12a12 12 0 0 1 14 0m-10 4a5 5 0 0 1 6 0m-3 4h.1',water:'M12 2C9 7 4 11 4 15a8 8 0 0 0 16 0c0-4-5-8-8-13Z',energy:'m13 2-9 12h7l-1 8 10-12h-8Z',planning:'M4 21V4h11v17M15 10h5v11M7 8h4m-4 4h4m-4 4h4M2 21h20',price:'M4 12V4h8l9 9-8 8ZM8 8h.1',road:'M7 2 3 22m14-20 4 20M12 3v4m0 3v4m0 3v4',train:'M5 16V6a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3Zm0-5h14M9 3v8m6-8v8M8 15h.1m7.9 0h.1M8 19l-3 3m11-3 3 3',station:'M3 21h18M5 21V8h14v13M3 8l9-5 9 5M9 12h6v5H9Z',sun:'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Zm0-6v2m0 16v2M2 12h2m16 0h2M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2',leaf:'M20 3C5 1 1 12 7 17s16-1 13-14ZM5 21 16 9',shield:'m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6ZM9 12l2 2 4-4',tools:'m14 6 4 4m-4-4 2-3 5 5-3 2M3 21l9-9m-5-7 12 14m-2 2 4-4M3 3l4 2-2 2Z',cat:'M4 11V3l5 4h6l5-4v8a8 8 0 0 1-16 0Zm4 1h.1m7.9 0h.1M10 16h4M1 14l5 1m12 0 5-1'});
function assessProximity(entry){
 const valid=x=>typeof x==='number'&&Number.isFinite(x)&&x>=0;
 const sourcePresent=entry&&typeof entry.source==='string'&&/^https:\/\//.test(entry.source);
 if(sourcePresent&&entry.estimate===true&&entry.basis==='street'&&valid(entry.distance_min_m)&&valid(entry.distance_max_m)&&entry.distance_max_m>=entry.distance_min_m){
  const min=entry.distance_min_m,max=entry.distance_max_m,tone=max<=300?'high':min>=500?'lower':min>300&&max<500?'medium':'variable';
  return {distance:null,walk:null,known:true,estimated:true,min,max,tone,includesStations:entry.includes_stations===true};
 }
 const sourced=entry&&entry.verified===true&&typeof entry.source==='string'&&/^https:\/\//.test(entry.source);
 const distance=sourced&&valid(entry.distance_m)?entry.distance_m:null,walk=sourced&&valid(entry.walk_min)?entry.walk_min:null;
 const known=distance!==null||walk!==null,within300=distance!==null&&distance<=300,withinWalk=walk!==null&&walk<=10;
 return {distance,walk,known:distance!==null,within300,withinWalk,tone:distance===null?'unmeasured':distance<=300?'high':distance<500?'medium':'lower'};
}
function nearestRailway(rail,station){
 if(rail.estimated&&rail.includesStations)return rail;
 let nearest=station.distance!==null&&(rail.distance===null||station.distance<rail.distance)?station:rail;
 if(rail.distance===null&&nearest.tone!=='high')return {...nearest,tone:'unmeasured',distance:null};
 return {...nearest,upperBound:rail.distance===null&&nearest.distance!==null};
}
function researchDashboard(p,missingInfo=[]){
 const panel=el('section',undefined,'research-dashboard');panel.setAttribute('aria-label','Property research dashboard');
 const metrics=el('div',undefined,'metric-grid');let pts=[],assessed=[];try{pts=JSON.parse(p.points);assessed=JSON.parse(p.assessed);}catch{}
 [['Privacy','shield',0,25],['Light','sun',2,15],['Garden','leaf',3,15],['Condition','tools',5,10]].forEach(([name,symbol,i,max])=>{
  const known=Number(assessed[i]||0),earned=Number(pts[i]||0);if(!known){missingInfo.push(name.toLowerCase()+' assessment');return;}const tile=el('div',undefined,'metric-tile');tile.title=name+': '+earned+'/'+max+' points; '+known+'/'+max+' assessed. Grey = unknown.';
  const head=el('div',undefined,'metric-head');head.append(icon(symbol),el('span',name),el('strong',known?Math.round(100*earned/known)+'%':'—'));tile.append(head);
  const bar=el('div',undefined,'evidence-bar');bar.setAttribute('role','img');bar.setAttribute('aria-label',tile.title);tile.append(el('small',Math.round(known/max*100)+'% checked','metric-coverage'));const good=el('span',undefined,'earned'),gap=el('span',undefined,'checked-gap');good.style.width=(earned/max*100)+'%';gap.style.width=(Math.max(0,known-earned)/max*100)+'%';bar.append(good,gap);tile.append(bar);metrics.append(tile);
 });let crimeInfo={};try{crimeInfo=JSON.parse(p.crime_assessment||'{}');}catch{}const areaCrime=factualCheck(p,/^Crime in the local area$/i);if(areaCrime)crimeInfo={tone:'unknown',label:(areaCrime.text.match(/^([\d,]+) recorded offences/)?.[1]||'Local')+' offences',text:areaCrime.text.split('. ')[0]+'.',basis:'Reported local figures · not a safety rating',method:areaCrime.text,observation:{source:areaCrime.url}};const crime=el('div',undefined,'metric-tile crime-tile '+(crimeInfo.tone||'unknown'));crime.append(icon('shield'),el('strong',areaCrime?'Crime in the local area':'Crime · AI view'),el('span',crimeInfo.label||'Not enough local data','crime-rating'),el('p',crimeInfo.text||'We need a local data sample before comparing this home.'),el('small',crimeInfo.basis||'No matching data yet'));if(crimeInfo.observation)crime.append(link(crimeInfo.observation.source,'Police data ↗'));crime.title=crimeInfo.method||'';if(crimeInfo.observation){metrics.append(crime);}else missingInfo.push('local crime information');if(metrics.children.length)panel.append(metrics);
 const cat=el('details',undefined,'cat-details cat-proximity');const heading=el('summary',undefined,'cat-summary');const catMark=el('span',undefined,'cat-mark');catMark.append(icon('cat'));const title=el('span',undefined,'cat-title');title.append(el('strong','Cat safety'),el('small','Nearby roads & railways'));heading.append(catMark,title);cat.append(heading);
 let proximity={};try{proximity=typeof p.proximity==='string'?JSON.parse(p.proximity):p.proximity||{};}catch{}
 const road=assessProximity(proximity.road||{}),rail=assessProximity(proximity.rail||{}),station=assessProximity(proximity.station||{});
 // A station can reveal a nearer railway hazard, but cannot prove the nearest track was checked.
 const railway=nearestRailway(rail,station);
 let stationReport={};try{stationReport=JSON.parse(p.station_report||'{}');}catch{}const reportedStops=(stationReport.stations||[]).filter(s=>typeof s.converted_m==='number'&&Number.isFinite(s.converted_m)&&s.converted_m>=0).sort((a,b)=>a.converted_m-b.converted_m),listedStop=reportedStops[0];
 const readings=[road,railway],missing=readings.filter(r=>!r.known).length,hasRed=readings.some(r=>r.tone==='high');const status=el('span',hasRed?'Within 300m':missing===2?'Not checked':missing?'Partly checked':'View distances','cat-status '+(hasRed?'high':missing?'unmeasured':'checked'));heading.append(status,icon('down'));
 const content=el('div',undefined,'cat-content');content.append(el('p','How close are the main road and railway to a 300m roaming area?','cat-intro'));
 const boxes=el('div',undefined,'cat-rows');
 [['Main road','road',road],['Railway & stations','train',railway]].forEach(([label,symbol,reading])=>{
  const box=el('div',undefined,'cat-row '+reading.tone),badge=el('span',undefined,'cat-row-icon');badge.append(icon(symbol));const copy=el('div',undefined,'cat-row-copy');copy.append(el('strong',label));
  const listingOnly=symbol==='train'&&!reading.known&&listedStop;if(!reading.known){missingInfo.push(symbol==='road'?'nearest main-road distance':'nearest railway-track distance');if(!listingOnly)return;}
  const detail=listingOnly?listedStop.name+' · tracks may be closer':!reading.known?'We don’t have a reliable distance yet.':reading.tone==='variable'?'The street crosses your distance zones.':reading.tone==='high'?'Within your 300m roaming area':reading.tone==='medium'?'Close to your roaming area':'Outside your 500m buffer';copy.append(el('small',detail));
  const value=el('div',undefined,'cat-row-value');value.append(el('strong',reading.estimated?'≈'+reading.min+'m':reading.distance===null?'Not measured':(reading.upperBound?'≤':'')+Math.round(reading.distance)+'m'));if(reading.estimated)value.append(el('small','Street estimate'));
  if(listingOnly){box.classList.add('listing-reported');value.replaceChildren(el('strong','≈'+listedStop.converted_m+'m'),el('small','Listed stop'));box.setAttribute('title',listedStop.value+' '+listedStop.unit+' as reported by listing; distance basis not established. Not a nearest-track measurement.');}
  box.append(badge,copy,value);if(reading.estimated){const range=el('small','Street range '+reading.min+'–'+reading.max+'m; the nearest end is shown.','cat-range');box.append(range);}box.setAttribute('aria-label',label+': '+(listingOnly?'listing reports '+listedStop.name+' at '+listedStop.value+' '+listedStop.unit+'; nearest track not measured':!reading.known?'not measured':reading.estimated?'street estimate '+reading.min+' to '+reading.max+' metres':reading.distance+' metres'));boxes.append(box);
 });content.append(boxes);if(reportedStops.length){const stops=el('details',undefined,'listed-stations');stops.append(el('summary',reportedStops.length+' listed station'+(reportedStops.length===1?'':'s')+' · details'));reportedStops.forEach(s=>stops.append(el('p',s.name+' · '+s.value+' '+s.unit+' (≈'+s.converted_m+'m)')));stops.append(link(stationReport.source,'Listing source ↗'),el('small',(stationReport.match_confidence==='likely'?'Likely matching listing; exact property match still needs confirmation. ':'')+'Listing-reported distances. Walking time and straight-line radius have not been confirmed.'));content.append(stops);if(missing===2&&!hasRed)status.textContent='Station info found';}content.append(el('p','Distance helps flag nearby hazards. It doesn’t confirm that a home is safe for cats.','cat-note'));cat.append(content);
 if(boxes.children.length)panel.append(cat);
 return panel;
}
function tidyInformation(card){
 const fold=(section,label)=>{if(!section)return;const paragraphs=[...section.children].filter(e=>e.tagName==='P');if(!paragraphs.length)return;const text=paragraphs[0].textContent;if(text.length<140&&paragraphs.length===1)return;const first=text.match(/^.*?[.!?](?:\s|$)/)?.[0]?.trim()||text;const preview=el('p',first,'short-preview'),details=el('details',undefined,'reading-details');details.append(el('summary',label));paragraphs.forEach(p=>details.append(p));const h=section.querySelector('h3,h4');if(h)h.after(preview);else section.prepend(preview);section.append(details);};
 fold(card.querySelector('.ai-summary'),'More about this home');fold(card.querySelector('.ai-opinion'),'A bit more about it');
 card.querySelectorAll('.community-item').forEach(item=>fold(item,'Read update'));
 const communityNote=card.querySelector('.community-note');if(communityNote){const d=el('details',undefined,'reading-details');d.append(el('summary','About these updates'));communityNote.before(d);d.append(communityNote);}
 card.querySelectorAll('.evidence-section:not(.concerns)').forEach(section=>{const h=section.querySelector('h3');if(!h)return;const details=el('details',undefined,'fact-disclosure'),summary=el('summary');while(h.firstChild)summary.append(h.firstChild);details.append(summary);[...section.children].filter(c=>c!==h).forEach(c=>details.append(c));section.replaceChildren(details);});
 card.querySelectorAll('.local-checks article').forEach(item=>{const title=item.querySelector('strong'),label=title?.textContent||'Local check',details=el('details',undefined,'local-disclosure'),summary=el('summary'),symbol=/flood/i.test(label)?'water':/EPC/i.test(label)?'energy':/broadband/i.test(label)?'wifi':'planning';summary.append(icon(symbol),el('strong',label),el('span',/EPC/i.test(label)?'Local records':/flood/i.test(label)?'Nearby':'See details','data-badge'),icon('down'));details.append(summary);[...item.children].filter(c=>c!==title).forEach(c=>details.append(c));item.replaceChildren(details);});
 const crime=card.querySelector('.crime-tile');if(crime){const p=crime.querySelector('p'),meta=crime.querySelector('small'),a=crime.querySelector('a'),details=el('details',undefined,'crime-reading');details.append(el('summary',crime.querySelector('strong')?.textContent==='Crime in the local area'?'About these figures':'Why this rating?'));if(p)details.append(p);if(meta)details.append(meta);if(a)details.append(a);crime.append(details);}
}
function personalNote(p){
 const section=el('section',undefined,'personal-note'),label=el('label','Just for you'),input=el('textarea'),status=el('small',p.own_note?'Saved privately':'Saves when you vote');
 input.id='note-'+p.id;label.htmlFor=input.id;input.rows=3;input.maxLength=2000;input.placeholder='What stands out? Anything to remember?';input.value=noteDrafts[p.id]??p.own_note??'';
 input.addEventListener('input',()=>{noteDrafts[p.id]=input.value;status.textContent='Save it below, or vote to keep it.';});
 const save=el('button','Save note','save-note');save.type='button';save.disabled=busy;save.onclick=async()=>{if(busy||save.disabled)return;const text=noteDrafts[p.id]??input.value;save.disabled=true;save.textContent='Saving…';status.textContent='Saving your note…';try{if(await load('note',{id:p.id,note:text})){if(noteDrafts[p.id]===text)delete noteDrafts[p.id];status.textContent=noteDrafts[p.id]!==undefined?'Your newer changes haven’t saved yet.':'Saved privately';toast('Your note is saved.');}}finally{save.disabled=false;save.textContent='Save note';}};
 const footer=el('div',undefined,'note-footer');footer.append(status,save);section.append(label,input,footer);return section;
}
function card(p){
 const missingInfo=[],c=el('article',undefined,'card');c.dataset.id=p.id;c.append(photo(p));if(!galleryPhotos(p).length)missingInfo.push('listing photographs');const body=el('div',undefined,'card-body');
 const row=el('div',undefined,'price-row'),price=el('div');price.append(el('div',new Intl.NumberFormat('en-GB',{style:'currency',currency:'GBP',maximumFractionDigits:0}).format(p.price),'price'),el('div',p.price_qualifier,'qualifier'));
 let context={};try{context=JSON.parse(p.remote_context||'{}');}catch{}const sold=context.sales;if(sold)price.append(el('div','Homes nearby sold for around £'+sold.mean.toLocaleString('en-GB')+' · '+sold.n+' sales','area-price'));else{const nearbySales=factualCheck(p,/^Recent sales nearby$/i);if(nearbySales)price.append(link(nearbySales.url,'Homes nearby sold for… ↗'));else missingInfo.push('a local sold-price comparison');}if(sold){price.append(el('small','Sizes and condition may differ','price-sample-note'));const source=link(sold.source,sold.postcode+' · '+sold.type+' ↗');source.title=sold.note+' '+sold.from+' to '+sold.to;price.append(source);}
 const score=el('div',undefined,'score');score.style.setProperty('--fit',String(p.score.remote||0));score.append(el('strong',(p.score.remote===null?'—':p.score.remote)+' / 100'),el('small','Match so far'),el('small',p.score.coverage+'% checked'));score.title='Available remote evidence only: '+p.score.earned+'/'+p.score.coverage+' assessed points. '+p.score.confidence+' evidence confidence. Missing evidence is excluded, not treated as failure.';row.append(price,score);
 const parts=p.name.split(','),heading=el('h2',parts[0],'address');heading.tabIndex=-1;body.append(row,heading);const location=el('div',undefined,'location');location.append(icon('pin'),el('span',parts.slice(1).join(',').trim()));body.append(location);
 if(p.match_classification)body.append(pill(({'Exact match':'Looks like a good fit','Promising — needs verification':'Worth a look','Exceptional stretch':'Budget stretch'}[p.match_classification]||p.match_classification),p.match_classification==='Exact match'?'good':'','check'));
 const features=el('div',undefined,'features'),bedFact=feature('bed',p.bedrooms+' beds'),typeFact=feature('home',p.type.includes('header')?'Type ?':p.type==='semi-detached'?'Semi':p.type==='detached'?'Detached':p.type==='cottage'?'Cottage':p.type==='bungalow'?'Bungalow':'Terrace'),parkingFact=feature('car',!knownParking(p.parking)?'Parking ?':/garage/i.test(p.parking)?'Garage':'Drive');
 typeFact.title=p.type;typeFact.setAttribute('aria-label','Property type: '+p.type);parkingFact.title=p.parking;parkingFact.setAttribute('aria-label','Parking: '+p.parking);features.append(bedFact);if(!p.type.includes('header'))features.append(typeFact);else missingInfo.push('confirmed house type');if(!!knownParking(p.parking))features.append(parkingFact);else missingInfo.push('parking details');body.append(features);
 const wcKnown=/confirmed|explicit/i.test(p.downstairs_wc)&&!/unconfirmed|unknown|unverified|not /i.test(p.downstairs_wc);
 const checks=el('div',undefined,'quick-checks');if(wcKnown)checks.append(pill('Downstairs WC','good','check'));else missingInfo.push('downstairs toilet confirmation');if(p.price>250000)checks.append(pill('Stretch budget','bad','warning'));body.append(checks);
 body.append(researchDashboard(p,missingInfo));
 const details=el('details',undefined,'details');details.dataset.id=p.id;const summary=el('summary');summary.append(el('span','Home Information'),icon('down'));details.append(summary);const more=el('div',undefined,'details-content');
 let copy={};try{copy=JSON.parse(p.evidence_copy||'{}');}catch{}
 const section=(title,symbol,lines,tone)=>{const block=el('section',undefined,'evidence-section '+(tone||'')),h=el('h3');h.append(icon(symbol),el('span',title));block.append(h);const list=el('ul');lines.filter(Boolean).forEach(t=>list.append(el('li',t)));block.append(list);more.append(block);};
 const intro=el('section',undefined,'ai-summary');intro.append(el('h3','Our take'),el('p',p.ai_summary||copy.overview||'Here’s what we know about this home so far.'),el('small','From what we’ve found so far'));more.append(intro);
 section('About the house','home',[p.bedrooms+' bedrooms. '+(p.type.includes('header')?'The listing gives conflicting house types.':p.type.charAt(0).toUpperCase()+p.type.slice(1)+' house.'),!!knownParking(p.parking)?'Parking: '+p.parking+'.':null,wcKnown?'The listing describes a downstairs toilet.':null]);
 section('A few things to watch out for','warning',copy.concerns||[p.warnings],'concerns');
 const needsChecks=['Match the listing address/map to the house.','Check a dated weekday morning route to work.','Retrieve mapped main-road and railway distances.','Match official flood, broadband, planning and EPC records.','Collect missing garden photographs, orientation and dimensions.'];
 if(!/explicit/i.test(p.second_toilet))needsChecks.push('Confirm that the upstairs bathroom has a toilet.');
 if(!knownParking(p.parking))needsChecks.push('Confirm that the property has suitable parking.');
 needsChecks.push('Match the EPC and council tax details to the exact property.');
 section('Good to know','shield',[copy.important||p.availability,p.price_qualifier+'.','A '+p.score.remote+'/100 match from the information available. We’ve covered '+p.score.coverage+'% of the original checklist; missing details don’t lower the score.','Research dated '+p.research_date+'. Listing details may have changed.']);
 const opinion=el('section',undefined,'ai-opinion');opinion.append(el('h3','Worth a look?'),el('p',p.ai_fit||'This could be worth a look, but I’d like a few more details before calling it a good match for you.'),el('small','My take, based on what we know · '+p.research_date));if(p.ai_value)opinion.insertBefore(el('p',p.ai_value),opinion.lastChild);more.append(opinion);
 let local={};try{local=JSON.parse(p.local_checks||'{}');}catch{}if(local.checks){const area=el('section',undefined,'local-checks');area.append(el('h3','Around the neighbourhood'),el('p',(local.postcode||parts.slice(1).join(',').trim())+' · Checked '+local.checked),el('small','This is about the local area, not this exact house.'));local.checks.forEach(check=>{if(['blocked','not_matched','not_searched'].includes(check.status)){missingInfo.push(check.title.toLowerCase()+' information');return;}const item=el('article');item.append(el('strong',({'Recent sales nearby':'Homes nearby sold for…','Crime in the local area':'Crime around here','Broadband coverage in the local area':'Broadband nearby','Mobile coverage in the local area':'Phone signal nearby','Planning':'Building work nearby','EPC':'Energy ratings nearby','Flood risk':'Flooding nearby'}[check.title]||check.title)),el('p',check.text),link(check.url,check.label+' ↗'));if(check.extra)item.append(link(check.extra.url,check.extra.label+' ↗'));area.append(item);});if(area.querySelector('article'))more.append(area);}
 const docs=el('div',undefined,'document-links');let documents=[];try{documents=typeof p.documents==='string'?JSON.parse(p.documents):p.documents||[];}catch{}documents.forEach(d=>docs.append(link(d.url,d.label+' ↗')));if(!documents.length)missingInfo.push('direct floor-plan / EPC document links');else more.insertBefore(docs,opinion);
 let community={};try{community=JSON.parse(p.community_highlights||'{}');}catch{}if(community.items?.length){const highlights=el('section',undefined,'community-highlights');const heading=el('h3');heading.append(icon('home'),el('span','Community highlights'));highlights.append(heading,el('small',community.area+' · Snapshot checked '+community.checked,'community-meta'));const today=new Date().toLocaleDateString('en-CA');community.items.forEach(item=>{const article=el('article',undefined,'community-item'),past=item.event_end&&item.event_end<today;const kind=item.kind==='event'?(past?'Past event':item.event_date>today?'Upcoming':'Happening now'):item.kind==='local_group'?'Local group':'Community update';article.append(el('span',kind,'community-kind'),el('h4',item.title),el('p',item.summary),el('small',item.scope,'community-meta'));if(item.event_date)article.append(el('small','Event: '+item.event_date+(item.event_end&&item.event_end!==item.event_date?' to '+item.event_end:''),'community-meta'));if(item.published)article.append(el('small','Published '+item.published,'community-meta'));else article.append(el('small','Publication date not shown','community-meta'));article.append(link(item.source,item.source_name+' ↗'));highlights.append(article);});highlights.append(el('p','Public updates, not a complete picture of the area. We haven’t verified private-group posts or popularity. Check the source for event changes.','community-note'));more.append(highlights);}
 if(p.alternate_source)more.append(link(p.alternate_source,'Another listing ↗'));section('What still needs checking','check',needsChecks.map(t=>({'Match the listing address/map to the house.':'Find the house on the map so we can check its surroundings.','Check a dated weekday morning route to work.':'See how the morning drive to work looks.','Retrieve mapped main-road and railway distances.':'Measure the nearest main road and railway.','Match official flood, broadband, planning and EPC records.':'Finish the house-specific checks; the neighbourhood findings are above.','Collect missing garden photographs, orientation and dimensions.':'Get a better look at the garden, its size and which way it faces.','Match the EPC and council tax details to the exact property.':'Confirm this home’s EPC and council tax band.'}[t]||t)),'needs-checking');details.append(more);
 const listing=link(p.source,'View original listing');listing.classList.add('listing-link');listing.append(icon('external'));body.append(listing);
 body.append(personalNote(p));const v=p.voting,state=el('p',undefined,'voting-state'+(v.mutual?' matched':''));state.append(icon(v.revealed?'heart':'lock'));
 state.append(el('span',v.revealed?(v.mutual?'You both love it!':Object.entries(v.results).map(([k,x])=>k+': '+x).join(' · ')):(v.own?'Vote saved · Waiting for your other half':'Votes stay private until you both choose')));body.append(state);c.append(body,details);if(missingInfo.length){const note=el('aside',undefined,'missing-info'),unique=[...new Set(missingInfo)];note.setAttribute('role','note');const head=el('div',undefined,'missing-head');head.append(icon('info'),el('strong','What we couldn’t find'),el('span',unique.length+' gaps','data-badge'));note.append(head);const chips=el('div',undefined,'missing-chips');unique.forEach(text=>{const rules=[[/main-road/,'road','Road'],[/railway/,'train','Tracks'],[/broadband/,'wifi','Broadband'],[/flood/,'water','Flood'],[/planning/,'planning','Planning'],[/epc information/i,'energy','Official EPC'],[/EPC|floor-plan/i,'energy','Plans / EPC'],[/parking/,'car','Parking'],[/photograph/,'home','Photos'],[/privacy/,'shield','Privacy'],[/light/,'sun','Light'],[/garden/,'leaf','Garden'],[/crime/,'shield','Crime'],[/sold-price/,'price','Area prices'],[/toilet/,'home','Toilet'],[/type/,'home','House type']];const rule=rules.find(r=>r[0].test(text)),chip=el('span',undefined,'missing-chip');chip.append(icon(rule?.[1]||'info'),el('span',rule?.[2]||text));chip.title=text;chip.setAttribute('aria-label','Missing: '+text);chips.append(chip);});note.append(chips);const explanation=el('details',undefined,'reading-details');explanation.append(el('summary','See what’s missing'),el('p',unique.join(' · ')+'. Missing details don’t reduce the score.'));note.append(explanation);c.append(note);}tidyInformation(c);mobileLayout(c,p);glanceLayout(c,p);return c;
}

// Presentation only: keep all source research and scoring unchanged.
function mobileLayout(card,p){
 const body=card.querySelector('.card-body'),more=card.querySelector('.details-content');
 const score=card.querySelector('.score');if(score){score.classList.add('plain-score');if(p.score.coverage<30)score.classList.add('limited');score.append(el('span',p.score.coverage<30?'Not much checked yet':'How much we’ve checked','score-context'));}
 const intro=card.querySelector('.ai-summary');if(intro){body.querySelector('.research-dashboard')?.after(intro);intro.querySelector('small')?.remove();}
 // Group detailed research rather than presenting a long report.
 const group=(label,symbol,nodes)=>{nodes=nodes.filter(Boolean);if(!nodes.length)return;const d=el('details',undefined,'home-fold'),h=el('summary');h.append(icon(symbol),el('span',label),icon('down'));d.append(h);const content=el('div',undefined,'fold-content');nodes.forEach(n=>content.append(n));d.append(content);more.append(d);};
 const area=card.querySelector('.local-checks'),community=card.querySelector('.community-highlights');
 group('Around here','pin',[area,community]);
 const facts=[...more.querySelectorAll(':scope > .evidence-section:not(.concerns):not(.needs-checking)')];
 group('About the house','home',facts);
 const concerns=card.querySelector('.concerns');if(concerns){const d=el('details',undefined,'home-fold concern-fold'),h=el('summary');h.append(icon('warning'),el('span','A few things to watch out for'),icon('down'));d.append(h);const list=concerns.querySelector('ul');if(list)d.append(list);concerns.replaceWith(d);}
 const opinion=card.querySelector('.ai-opinion');if(opinion)group('Worth a look?','heart',[opinion]);
 const sample=card.querySelector('.area-price');if(sample){const d=el('details',undefined,'sale-glance');d.append(el('summary','Homes nearby sold for…'));const priceBlock=sample.parentElement;[...priceBlock.children].filter(n=>n.classList.contains('area-price')||n.classList.contains('price-sample-note')||n.tagName==='A').forEach(n=>d.append(n));priceBlock.append(d);}
 const pending=card.querySelector('.needs-checking');if(pending){pending.querySelector('summary')?.replaceChildren(icon('info'),el('span','What still needs checking'));more.append(pending);}
 const details=card.querySelector('.card > .details');if(details){const heading=details.querySelector(':scope > summary');heading?.remove();const container=el('section',undefined,'home-information');container.setAttribute('aria-label','More about this home');while(details.firstChild)container.append(details.firstChild);details.replaceWith(container);}
 const note=card.querySelector('.personal-note');if(note){const d=el('details',undefined,'home-fold private-note-fold'),h=el('summary');h.append(icon('tools'),el('span',p.own_note?'Your thoughts · saved':'Your thoughts'),icon('down'));d.append(h);note.replaceWith(d);d.append(note);}
 const missing=card.querySelector('.missing-info');if(missing){const d=el('details',undefined,'home-fold missing-fold'),h=el('summary');h.append(icon('info'),el('span','What we couldn’t find'),el('span',String(missing.querySelectorAll('.missing-chip').length),'data-badge'),icon('down'));d.append(h);missing.querySelector('.missing-head')?.remove();missing.replaceWith(d);d.append(missing);}
 // Crime stays with area research, not a dominant full-width block on the card.
 const crime=card.querySelector('.crime-tile');if(crime){if(area&&factualCheck(p,/^Crime in the local area$/i))crime.remove();else more?.append(crime);}
 // A small overview points to the full, sourced findings below. Never infer home coverage from area data.
 const overview=el('div',undefined,'coverage-overview');
 for(const [pattern,symbol,label] of [[/broadband/i,'wifi','Broadband nearby'],[/mobile/i,'station','Phone signal nearby']]){
  const check=factualCheck(p,pattern);if(!check)continue;
  const d=el('details',undefined,'coverage-glance'),h=el('summary');h.append(icon(symbol),el('strong',label),el('span',symbol==='wifi'?(check.text.match(/Gigabit:\s*([\d.]+%)/i)?.[1]?'Gigabit at '+check.text.match(/Gigabit:\s*([\d.]+%)/i)[1]+' of nearby homes':'See local speeds'):'See local signal'),icon('down'));d.append(h,el('p',check.text),link(check.url,'Where we found this ↗'));overview.append(d);
 }
 if(overview.children.length)body.querySelector('.research-dashboard')?.after(overview);
 // Keep the main card short; full distance/source details remain in the fold.
 card.querySelectorAll('.cat-row-copy small,.cat-intro,.cat-note,.cat-range').forEach(n=>{const d=el('details',undefined,'distance-explanation');d.append(el('summary','About this distance'),n.cloneNode(true));if(n.classList.contains('cat-range'))n.replaceWith(d);});
}

function glanceLayout(card,p){
 const body=card.querySelector('.card-body'),dashboard=card.querySelector('.research-dashboard');
 card.dataset.interface='phone-dashboard-12';
 Object.assign(paths,{wc:'M7 3h10v6H7ZM6 11h12v3a6 6 0 0 1-12 0Zm3 9v2h6v-2M10 6h4'});
 const quick=el('section',undefined,'quick-facts');quick.setAttribute('aria-label','Home at a glance');
 quickFacts(p).forEach(f=>{const tile=el('div',undefined,'quick-fact '+(f.tone||'')),copy=el('div');tile.append(icon(f.symbol));copy.append(el('span',f.label),el('strong',f.value));tile.append(copy);tile.title=f.detail||f.label+': '+f.value;tile.setAttribute('aria-label',f.label+': '+f.value);quick.append(tile);});
 body.querySelector('.features')?.remove();const wc=body.querySelector('.quick-checks .pill.good');wc?.remove();if(quick.children.length)dashboard?.before(quick);
 const score=card.querySelector('.score');score?.querySelector('.score-context')?.remove();
 const points=typeof p.points==='string'?JSON.parse(p.points):p.points;card.querySelectorAll('.metric-tile:not(.crime-tile)').forEach(tile=>{const label=tile.querySelector('.metric-head span')?.textContent,i={Privacy:0,Light:2,Garden:3,Condition:5}[label],max={Privacy:25,Light:15,Garden:15,Condition:10}[label];if(points&&i!==undefined)tile.querySelector('.metric-head strong').textContent=points[i]+' / '+max;});
 if(score){const explain=el('details',undefined,'score-help'),h=el('summary');h.append(icon('info'));h.setAttribute('aria-label','About this score');h.title='About this score';explain.append(h,el('p','Based on the information we’ve found. Missing details don’t count against a home. '+p.score.coverage+'% checked · '+p.score.confidence+' confidence.'));score.append(explain);}
 card.querySelector('.coverage-overview')?.remove();
 Object.assign(paths,{signal:'M4 19v-3m5 3v-7m5 7V8m5 11V3',tax:'M5 3h14v19l-3-2-4 2-4-2-3 2ZM8 7h8M8 11h8M8 15h4'});
 const tiles=el('section',undefined,'area-tiles');tiles.setAttribute('aria-label','The area at a glance');
 areaGlance(p).forEach(item=>{const d=el('details',undefined,'area-tile'),h=el('summary');h.append(icon(item.symbol),el('span',item.label,'tile-label'),el('strong',item.value),el('small',item.scope),icon('down'));d.append(h);const full=el('div',undefined,'tile-detail');full.append(el('p',item.check.text));if(/^\d{4}-\d{2}$/.test(item.check.dataset_date||'')){const date=new Date(item.check.dataset_date+'-01T12:00:00Z');full.append(el('p','Figures from '+date.toLocaleDateString('en-GB',{month:'long',year:'numeric'})));}const sourceLabel=/ofcom\.org\.uk/.test(item.check.url)?'Ofcom figures':/police\.uk/.test(item.check.url)?'Police figures':/landregistry/.test(item.check.url)?'Land Registry sales':'See the source';full.append(link(item.check.url,sourceLabel+' ↗'));d.append(full);tiles.append(d);});
 if(tiles.children.length)dashboard?.after(tiles);
 // One short introduction; the full opinion is still available on tap.
 const intro=card.querySelector('.ai-summary');if(intro){intro.querySelector('h3').textContent='Our take';const preview=intro.querySelector('.short-preview')||intro.querySelector('p');if(preview&&preview.textContent==='Here’s what we know about this home so far.')intro.remove();}
 // Keep the detailed research together, with no repeated checklists on the main card.
 const more=card.querySelector('.home-information');if(more){const fold=el('details',undefined,'home-fold all-home-details'),h=el('summary');h.append(icon('info'),el('span','Details & sources'),icon('down'));fold.append(h);more.replaceWith(fold);if(intro?.parentElement)fold.append(intro);fold.append(more);}
 if(!tiles.children.length){const pending=el('div',undefined,'area-pending');pending.append(icon('info'),el('span','No area figures yet'));dashboard?.after(pending);}
 const availability=card.querySelector('.photo-top .availability:not(.bad) span');if(availability){availability.textContent='Advertised for sale';availability.title='Check current availability with the agent.';}
 const note=card.querySelector('.private-note-fold');if(note){note.querySelector('summary span').textContent=p.own_note?'Your note · saved':'Add a note';}
 const missingTitle=card.querySelector('.missing-fold>summary>span');if(missingTitle)missingTitle.textContent='Still to find';
 card.querySelectorAll('.cat-row-copy small,.cat-note').forEach(n=>{n.hidden=true;});
 // Research dates stay in the saved evidence; don't clutter the everyday view.
 card.querySelectorAll('.local-checks > p,.ai-opinion > small,.community-meta').forEach(n=>{if(/Checked|Snapshot checked|based on what we know/i.test(n.textContent))n.hidden=true;});
 const opinion=card.querySelector('.ai-opinion > small');if(opinion)opinion.remove();
 card.querySelectorAll('.local-checks > p').forEach(n=>n.remove());
 const generic=card.querySelector('.needs-checking');if(generic){generic.querySelector('summary')?.replaceChildren(icon('info'),el('span','Before you book a viewing'));}
}

function propertyList(list){
 const wrapper=el('div',undefined,'property-list');wrapper.setAttribute('aria-label','Property list');
 list.forEach(p=>{const row=el('button',undefined,'property-list-row');row.type='button';row.setAttribute('aria-label','Open '+p.name);const urls=galleryPhotos(p);if(urls.length){const img=el('img');img.src=urls[0];img.alt='';img.loading='lazy';img.referrerPolicy='no-referrer';img.onerror=()=>img.hidden=true;row.append(img);}else row.append(icon('home'));const text=el('div',undefined,'list-copy');text.append(el('strong',p.name),el('span','£'+Number(p.price).toLocaleString('en-GB')+' · '+p.bedrooms+' beds'),el('small',p.score.remote+'/100 match so far · '+p.score.coverage+'% checked'),el('small',/SOLD|SSTC/i.test(p.availability)?p.availability:p.voting.own?'Your vote: '+p.voting.own:'Not voted yet'));row.append(text,icon('right'));row.onclick=()=>openListProperty(p.id);wrapper.append(row);});return wrapper;
}
function render(){
 const openId=null;
 if(!data.opening){$('all-count').textContent=data.properties.filter(p=>!p.voting.own&&activeProperty(p)).length;$('mutual-count').textContent=data.properties.filter(p=>p.voting.mutual).length;$('reviewed-count').textContent=data.properties.filter(p=>p.voting.own).length;}
 document.querySelectorAll('.tab').forEach(b=>{b.classList.toggle('active',b.dataset.filter===filter);b.setAttribute('aria-pressed',String(b.dataset.filter===filter));});
 const list=items();if(!list.some(p=>p.id===activeId))activeId=list[0]?.id||null;const index=list.findIndex(p=>p.id===activeId),p=list[index];
 $('position').textContent=list.length?String(index+1).padStart(2,'0')+' / '+String(list.length).padStart(2,'0'):'0 / 0';
 $('deck-label').textContent=filter==='mutual'?'YOUR SHARED SHORTLIST':filter==='reviewed'?'YOUR PICKS SO FAR':'A PLACE TO CALL HOME';$('homes').replaceChildren();$('actions').replaceChildren();$('actions').hidden=!p;
 if(!p&&data.opening){$('homes').append(el('p','Loading the rest of your homes…','status'));return;}
 if(!p){const showingList=viewModes[filter]==='list'&&!cardFromList;$('view-list').setAttribute('aria-pressed',String(showingList));$('view-card').setAttribute('aria-pressed',String(!showingList));$('back-list').hidden=true;document.querySelector('.pagination').hidden=showingList;const empty=el('div',undefined,'empty');empty.append(icon(filter==='mutual'?'heart':'home'),el('h2',filter==='mutual'?'Your shared shortlist starts here.':filter==='all'?"You’re all caught up.":'No votes yet.'),el('p',filter==='mutual'?'When you both Love a home, it will appear here.':filter==='all'?'New homes will appear here. You can revisit your choices in My votes.':'Browse Discover and share your first impression.'));$('homes').append(empty);return;}
 const isList=viewModes[filter]==='list'&&!cardFromList;$('view-list').setAttribute('aria-pressed',String(isList));$('view-card').setAttribute('aria-pressed',String(!isList));$('back-list').hidden=!cardFromList;$('actions').hidden=isList;document.querySelector('.pagination').hidden=isList;if(isList){$('homes').append(propertyList(list));return;}
 const home=card(p);if(openId===p.id)home.querySelector('.details').open=true;$('homes').append(home);
 [['Love','heart','love'],["Don't Know",null,'think'],['Reject','thumb','reject']].forEach(([value,symbol,cls])=>{const b=el('button',undefined,'vote vote-'+cls),circle=el('span',undefined,'vote-circle');if(symbol)circle.append(icon(symbol));else{circle.textContent='🤔';circle.setAttribute('aria-hidden','true');}b.append(circle,el('span',value));b.setAttribute('aria-label',value+' — '+p.name);b.setAttribute('aria-pressed',String(p.voting.own===value));b.disabled=busy;b.onclick=()=>vote(value);$('actions').append(b);});
}
// Staging presentation only. The original API, vote enums and scoring are unchanged.
const viewState=new Map();
let viewer=null,viewerIndex=0,viewerPhotos=[],viewerProperty=null,viewerReturn=null,viewerScroll=0,fadeTimer;
const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
function currentViewKey(){
 return filter+':'+(filter==='reviewed'?voteTab+':':'')+(cardFromList?'detail:'+activeId:viewModes[filter]);
}
function openListProperty(id){
 activeId=id;
 cardFromList=true;
 const route={propertyId:id,filter,voteTab:filter==='reviewed'?voteTab:null};
 try{window.history.pushState({...window.history.state,onpDetail:route},'');}catch{}
 render();
 if(!viewState.has(currentViewKey()))window.scrollTo({top:0,behavior:'instant'});
}
function returnToPropertyList(){
 if(!cardFromList)return;
 captureView();
 viewModes[filter]='list';
 cardFromList=false;
 if(data)render();
}
window.addEventListener('popstate',event=>{
 if(!data)return;
 if(viewer?.open)viewer.close();
 const route=event.state?.onpDetail;
 if(route&&route.filter===filter&&(filter!=='reviewed'||route.voteTab===voteTab)&&items().some(p=>p.id===route.propertyId)){
  captureView();
  activeId=route.propertyId;
  cardFromList=true;
  render();
 }else returnToPropertyList();
});
function captureView(){
 const key=currentViewKey();
 viewState.set(key,{id:activeId,y:scrollY,open:[...document.querySelectorAll('#homes details[open]')].map(d=>d.dataset.fold).filter(Boolean)});
}
function fold(title,node,key){const d=el('details',undefined,'preview-fold'),s=el('summary',title);d.dataset.fold=key;d.append(s,node);return d;}
const oldCard=card;
card=function(p){
 const c=oldCard(p),body=c.querySelector('.card-body');c.classList.add('preview-card');
 const research=el('div',undefined,'preview-research');
 const dashboard=c.querySelector('.research-dashboard');if(dashboard)research.append(dashboard);
 const tiles=c.querySelector('.area-tiles');if(tiles)research.append(tiles);
 const details=c.querySelector('.all-home-details');if(details){const inner=details.querySelector('.home-information');if(inner)research.append(inner);details.remove();}
 const intro=research.querySelector('.ai-summary');
 const overview=el('p',p.ai_summary||'Take a look around. The details we’ve found are below.','home-overview');body.querySelector('.quick-facts')?.after(overview);
 if(intro)research.prepend(intro);
 const concerns=research.querySelector('.concern-fold');if(concerns){const text=concerns.querySelector('li')?.textContent;if(text){const warning=el('div',undefined,'preview-warning');warning.append(icon('warning'),el('span',text));overview.after(warning);}}
 const score=c.querySelector('.score');if(score){score.remove();const compact=el('p',(p.score.remote===null?'Not scored yet':p.score.remote+'/100 · '+(p.score.coverage<30?'Early score':'Home score'))+' · '+p.score.coverage+'% checked','preview-score');research.prepend(compact);research.prepend(el('p','Based on the details checked so far. Missing information doesn’t lower the score.'));}
 c.querySelector('.area-pending')?.remove();
 const more=fold('More about this home',research,'research');body.append(more);
 const missing=c.querySelector('.missing-fold');if(missing){missing.dataset.fold='missing';missing.querySelector('summary span').textContent='Still checking';body.append(missing);}
 c.querySelectorAll('details').forEach((d,i)=>{if(!d.dataset.fold)d.dataset.fold='section-'+i;});
 c.querySelectorAll('.cat-row-copy small,.cat-note').forEach(n=>n.hidden=false);
 const note=c.querySelector('.private-note-fold');if(note){note.dataset.fold='notes';body.insertBefore(note,more);note.querySelector('summary span').textContent='Your private notes';}
 body.querySelector('.listing-link')?.remove();const source=link(p.source,'See the original listing ↗');source.classList.add('preview-source');research.append(source);
 return c;
};
const oldPhoto=photo;
photo=function(p){
 const box=oldPhoto(p);box.querySelector('.photo-top')?.remove();box.querySelector('.gallery-original')?.remove();box.querySelector('.gallery-swipe-hint')?.remove();
 const viewport=box.querySelector('.gallery-viewer'),urls=galleryPhotos(p);let start=null,moved=false;
 const expand=box.querySelector('.gallery-expand');if(expand){expand.removeAttribute('href');expand.setAttribute('role','button');expand.tabIndex=0;expand.setAttribute('aria-label','Open photo gallery');expand.onclick=e=>{e.preventDefault();openViewer(p,urls);};expand.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();openViewer(p,urls);}};}
 viewport.addEventListener('pointerdown',e=>{start={x:e.clientX,y:e.clientY};moved=false;});
 viewport.addEventListener('pointermove',e=>{if(start&&Math.hypot(e.clientX-start.x,e.clientY-start.y)>10)moved=true;});
 viewport.addEventListener('pointercancel',()=>{moved=true;start=null;});
 viewport.addEventListener('click',()=>{if(!moved&&urls.length)openViewer(p,urls);start=null;});
 return box;
};
function openViewer(p,photos){
 if(viewer?.open)return;viewerReturn=document.activeElement;viewerScroll=scrollY;viewerPhotos=photos;viewerProperty=p;viewerIndex=galleryPositions[p.id]||0;
 viewer=document.createElement('dialog');viewer.className='photo-dialog';viewer.setAttribute('aria-label','Photos of '+p.name);
 const controls=el('div',undefined,'viewer-controls'),close=el('button','×','viewer-close');close.type='button';close.setAttribute('aria-label','Close gallery');close.onclick=()=>viewer.close();
 const counter=el('span',undefined,'viewer-counter');counter.setAttribute('aria-live','polite');controls.append(close,counter);
 const stage=el('div',undefined,'viewer-stage'),img=el('img');img.alt=p.name;img.draggable=false;img.referrerPolicy='no-referrer';const retry=el('button','Retry photo','gallery-error');retryableGalleryImage(img,retry);retry.onpointerdown=event=>event.stopPropagation();stage.append(img,retry);
 const bottom=el('div',undefined,'viewer-controls viewer-bottom');
 const button=(label,text,fn)=>{const b=el('button',text);b.type='button';b.setAttribute('aria-label',label);b.onclick=e=>{e.stopPropagation();fn();showControls();};bottom.append(b);return b;};
 let scale=1,x=0,y=0,pinch=null,drag=null,tapMoved=false;const pointers=new Map();
 const transform=()=>{const r=stage.getBoundingClientRect();x=Math.max(-r.width*(scale-1)/2,Math.min(r.width*(scale-1)/2,x));y=Math.max(-r.height*(scale-1)/2,Math.min(r.height*(scale-1)/2,y));img.style.transform=`translate(${x}px,${y}px) scale(${scale})`;};
 const zoom=n=>{scale=Math.max(1,Math.min(5,n));if(scale===1)x=y=0;transform();};
 const display=()=>{scale=1;x=y=0;transform();retry.hidden=true;img.hidden=false;img.src=photos[viewerIndex];counter.textContent=(viewerIndex+1)+' / '+photos.length;galleryPositions[p.id]=viewerIndex;const header=document.querySelector('.gallery-viewer');if(header)header.scrollTo({left:viewerIndex*header.clientWidth,behavior:'instant'});for(const n of [viewerIndex-1,viewerIndex+1])if(photos[n]){const preload=new Image();preload.referrerPolicy='no-referrer';preload.src=photos[n];}};
 const move=n=>{viewerIndex=Math.max(0,Math.min(photos.length-1,viewerIndex+n));display();};
 button('Previous photo','‹',()=>move(-1));button('Zoom out','−',()=>zoom(scale-.5));button('Reset zoom','Reset',()=>zoom(1));button('Zoom in','+',()=>zoom(scale+.5));button('Next photo','›',()=>move(1));
 let docs=[];try{docs=typeof p.documents==='string'?JSON.parse(p.documents):p.documents||[];}catch{}
 if(docs.length){const plans=el('details',undefined,'viewer-docs');plans.append(el('summary','Plans & EPC'));docs.forEach(d=>plans.append(link(d.url,d.label+' ↗')));controls.append(plans);}
 viewer.append(stage,controls,bottom);document.body.append(viewer);
 function showControls(){viewer.classList.remove('controls-hidden');clearTimeout(fadeTimer);fadeTimer=setTimeout(()=>{viewer?.classList.add('controls-hidden');},3000);}
 stage.onpointerdown=e=>{stage.setPointerCapture(e.pointerId);pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});tapMoved=false;if(pointers.size===1)drag={x:e.clientX,y:e.clientY,ox:x,oy:y};if(pointers.size===2){const a=[...pointers.values()];pinch={distance:Math.hypot(a[0].x-a[1].x,a[0].y-a[1].y),scale,x,y,cx:(a[0].x+a[1].x)/2,cy:(a[0].y+a[1].y)/2};tapMoved=true;}};
 stage.onpointermove=e=>{if(!pointers.has(e.pointerId))return;pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});if(pointers.size===2&&pinch){const a=[...pointers.values()];const nextScale=Math.max(1,Math.min(5,pinch.scale*Math.hypot(a[0].x-a[1].x,a[0].y-a[1].y)/pinch.distance)),r=stage.getBoundingClientRect(),ratio=nextScale/pinch.scale;x=pinch.x+(1-ratio)*(pinch.cx-r.left-r.width/2-pinch.x)+(a[0].x+a[1].x)/2-pinch.cx;y=pinch.y+(1-ratio)*(pinch.cy-r.top-r.height/2-pinch.y)+(a[0].y+a[1].y)/2-pinch.cy;scale=nextScale;transform();tapMoved=true;}else if(drag&&pointers.size===1){if(Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>10)tapMoved=true;if(scale>1){x=drag.ox+e.clientX-drag.x;y=drag.oy+e.clientY-drag.y;transform();}}};
 stage.onpointerup=e=>{const wasPinch=!!pinch;if(pointers.size===1&&drag&&!wasPinch&&scale===1){const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(Math.abs(dx)>50&&Math.abs(dx)>Math.abs(dy))move(dx<0?1:-1);}pointers.delete(e.pointerId);if(!pointers.size){if(!tapMoved&&!wasPinch){if(viewer.classList.contains('controls-hidden'))showControls();else viewer.classList.add('controls-hidden');}pinch=null;drag=null;}};
 stage.onpointercancel=()=>{pointers.clear();pinch=null;drag=null;};
 viewer.onkeydown=e=>{showControls();if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();move(e.key==='ArrowRight'?1:-1);}if(e.key==='+')zoom(scale+.5);if(e.key==='-')zoom(scale-.5);};
 const resize=()=>transform();window.addEventListener('resize',resize);
 viewer.addEventListener('close',()=>{clearTimeout(fadeTimer);window.removeEventListener('resize',resize);viewer.remove();viewer=null;galleryPositions[p.id]=viewerIndex;const header=document.querySelector('.gallery-viewer');if(header)header.scrollTo({left:viewerIndex*header.clientWidth,behavior:'instant'});window.scrollTo({top:viewerScroll,behavior:'instant'});viewerReturn?.focus({preventScroll:true});});
 viewer.showModal();close.focus();display();showControls();
}
const originalRender=render;let lastRenderedKey=null;
render=function(){
 const key=currentViewKey(),state=viewState.get(key);if(!cardFromList&&lastRenderedKey!==key&&state?.id&&items().some(p=>p.id===state.id))activeId=state.id;lastRenderedKey=key;originalRender();
 document.querySelectorAll('.vote').forEach(b=>{const label=b.lastChild;if(label?.textContent==="Don't Know")label.textContent='Unsure';});
 if(state?.id===activeId){document.querySelectorAll('#homes details').forEach(d=>d.open=state.open.includes(d.dataset.fold));requestAnimationFrame(()=>{if(currentViewKey()===key&&activeId===state.id)window.scrollTo({top:state.y,behavior:'instant'});});}
};
const originalLoad=load;
load=async function(action='list',extra={}){if(action==='list'&&(viewer?.open||document.activeElement?.tagName==='TEXTAREA'))return false;captureView();return originalLoad(action,extra);};
// Capture before existing handlers change the current tab/view or active property.
document.addEventListener('click',e=>{if(e.target.closest('.tab,.view-controls button,.property-list-row,.brand'))captureView();},true);
document.addEventListener('toggle',e=>{if(e.target.closest?.('#homes'))captureView();},true);

document.querySelector('main').append($('actions'));
// Presentation calculations only. Never changes stored measurements or scores.
const PropertyVisual=(()=>{
 const distance=m=>{if(typeof m!=='number'||!Number.isFinite(m)||m<0)return null;return m<1000?Math.round(m/(m<100?10:50))*(m<100?10:50)+' m':(Math.round(m/100)/10).toLocaleString('en-GB',{maximumFractionDigits:1})+' km';};
 const type=t=>({'D':'detached','S':'semi-detached','T':'terraced','F':'flat'}[t]||String(t||'').split('/').pop()).toLowerCase();
 function sales(p,checks,now=new Date()){
  const expected=type(p.type==='end-terrace'?'terraced':p.type),matchType=['detached','semi-detached','terraced','flat'].includes(expected);
  const cutoff=new Date(now);const year=now.getUTCFullYear()-10,month=now.getUTCMonth(),day=now.getUTCDate();cutoff.setUTCFullYear(year,month,Math.min(day,new Date(Date.UTC(year,month+1,0)).getUTCDate()));cutoff.setUTCHours(0,0,0,0);
  const sources=[];
  if(p.road_sold_examples)sources.push(p.road_sold_examples);
  for(const c of checks||[])if(/Recent sales nearby/i.test(c.title)&&Array.isArray(c.sales)&&/same named road|same postcode/i.test(c.scope||''))sources.push({sample:c.sales,scope:c.scope,source:c.url});
  if(p.sold_examples?.sample)sources.push(p.sold_examples);
  const groups=sources.map(s=>{const seen=new Set();const rows=(s.sample||[]).filter(r=>{
   const price=Number(r.price),date=new Date(r.date+'T12:00:00Z');
   if(!Number.isFinite(price)||price<=0||!/^\d{4}-\d{2}-\d{2}$/.test(r.date||'')||!Number.isFinite(+date)||date.toISOString().slice(0,10)!==r.date||date>now||date<cutoff)return false;
   const address=[r.paon||r.number,r.street,r.postcode||r.town].join('|').toLowerCase().replace(/\s+/g,' ').trim();
   if(!(r.paon||r.number)||!r.street)return false;
   const key=address+'|'+r.date;if(seen.has(key))return false;seen.add(key);return true;
  });return {...s,rows,nearby:/same postcode|same named road/i.test(s.scope||'')};});
  const chosen=groups.find(g=>/road/i.test(g.scope||'')&&g.rows.length)||groups.find(g=>g.nearby&&g.rows.length)||groups.find(g=>g.rows.length);
  if(!chosen||!chosen.rows.length)return {rows:[],mean:null};
  const rows=chosen.rows.sort((a,b)=>b.date.localeCompare(a.date)).slice(0,5);
  return {...chosen,rows,typeMatched:rows.every(r=>type(r.type)===expected),mean:rows.reduce((s,r)=>s+Number(r.price),0)/rows.length};
 }
 const planning=(seconds,settings)=>{const base=Math.ceil(seconds/60),allowance=settings?.use_planning_allowance?Math.max(0,Number(settings.planning_allowance_minutes)||0):0;return {base,allowance,total:base+allowance};};
 return {distance,sales,planning};
})();
if(typeof module!=='undefined')module.exports=PropertyVisual;

// Adapt existing public research formats for display. No scores or stored facts change.
const ResearchView=(()=>{
 const object=v=>{try{return typeof v==='string'?JSON.parse(v):v||{};}catch{return {};}};
 function checks(p){
  const result=new Map();
  for(const c of [...(Array.isArray(p.factual_findings)?p.factual_findings:[]),...(object(p.local_checks).checks||[])]){
   if(!c||typeof c.title!=='string')continue;
   const key=c.title+'|'+(c.url||''),previous=result.get(key);
   result.set(key,previous?{...previous,...c,values:{...previous.values,...c.values}}:c);
  }
  return [...result.values()];
 }
 function home(record){
  const p={...record,...object(record.remote_context).consumer_v1};p.factual_findings=checks(p);
  // Use explicit wording from the associated original description for display only.
  const description=String(p.agent_description||p.listing_description||''),unknown=v=>!v||/unknown|unverified|unconfirmed|not (?:known|confirmed|established)|needs? (?:checking|verification)/i.test(v);
  const loo=description.match(/\b(?:downstairs|ground[- ]floor)\s+(?:guest\s+)?(?:cloakroom|WC|W\.C\.|toilet)\b/i);
  if(unknown(p.downstairs_wc)&&loo&&!new RegExp('(?:no|without|not a)\\s+'+loo[0].replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'i').test(description))p.downstairs_wc='Explicitly advertised: '+loo[0];
  const band=description.match(/\bcouncil\s+tax(?:\s+band)?\s*[:\-]?\s*(?:band\s+)?([A-H])\b/i);
  if(unknown(p.council_tax)&&band)p.council_tax='Band '+band[1].toUpperCase()+' — agent description';
  const epc=description.match(/\bEPC(?:\s+rating)?\s*[:\-]?\s*([A-G])\b/i);
  if(unknown(p.epc)&&epc&&!/predicted\s+EPC/i.test(description))p.epc=epc[1].toUpperCase()+' — agent description';
  if(!p.crime_breakdown){const c=p.factual_findings.find(c=>/Crime in the local area/i.test(c.title));
   if(c&&Array.isArray(c.months)&&c.months.length&&c.months.every(m=>/^\d{4}-\d{2}$/.test(m.month)&&Number.isFinite(m.offences)&&m.offences>=0)){
    const months=[...new Map(c.months.map(m=>[m.month,m])).values()].sort((a,b)=>a.month.localeCompare(b.month));
    p.crime_breakdown={recorded_offences:months.reduce((s,m)=>s+m.offences,0),asb:months.reduce((s,m)=>s+(Number.isFinite(m.asb)?m.asb:0),0),categories:{},months:months.map(m=>m.month),radius_miles:1,source:c.url,location_basis:c.location_basis||'local reference point'};
   }
  }
  if(!p.agent_description&&!p.listing_description){p.listing_description=summary(p);p.description_is_summary=true;}
  return p;
 }
 function summary(p){
  const kinds={'detached':'detached home','semi-detached':'semi-detached home','end-terrace':'end-terrace home','terraced':'terraced home','cottage':'cottage','bungalow':'bungalow'},conflict=/conflicting (?:house|property) types?/i.test(JSON.stringify([p.warnings,p.evidence_copy])),kind=conflict?'home':kinds[p.type]||'home';
  const lines=[(Number(p.bedrooms)>0?p.bedrooms+'-bedroom ':'')+kind+' — '+p.name+'.'];
  if(Number.isFinite(Number(p.price))&&Number(p.price)>0)lines.push('Asking price: £'+Number(p.price).toLocaleString('en-GB')+'.');
  const parking=String(p.parking||'');if(!/unknown|unconfirmed|unverified|not established|not known|likely|assume/i.test(parking)){
   if(/driveway/i.test(parking))lines.push('The listing mentions a driveway.');else if(/garage/i.test(parking))lines.push('The listing mentions a garage.');else if(/off[- ](?:road|street)/i.test(parking)&&!/^no\b/i.test(parking))lines.push('Off-street parking is advertised.');
  }
  const wc=String(p.downstairs_wc||'');if(/confirmed|explicit|advertised/i.test(wc)&&!/unconfirmed|unverified|not |absent|without/i.test(wc))lines.push('A downstairs loo is advertised.');
  return lines.join(' ');
 }
 const heading=/^(?:About the Home|About the Development|Additional Information|Why Buy With Ashberry\??|Assisted Move|Low[- ]cost Mortgage|Entrance(?: Hall| Porch)?|Hallway|Reception(?: Hall| Room)?|Living Room|Lounge|Kitchen(?:\s*[/&-]\s*(?:Diner|Dining Room|Breakfast Room))?|Dining Room|Utility(?: Room)?|Cloakroom|(?:Downstairs |Ground Floor )?(?:WC|W\.C\.|Toilet)|(?:Master |Principal |Double |Single )?Bedroom(?:\s+(?:\d+|One|Two|Three|Four|Five|Six))?|(?:Family |Shower |Wet )?(?:Bathroom|Room)|En[- ]?Suite(?: Shower Room)?|(?:Front |Rear )?Garden|Outside|Garage|Parking|Driveway|(?:Ground|First|Second) Floor(?: Landing)?|Landing|Accommodation|Location|Tenure|Council Tax|Services|Viewing(?: Arrangements)?|Measurements|Agents?['’]? Notes?|Disclaimer|Important Information|Directions|Summary|Description|Key Features)$/i;
 function blocks(raw){
  let text=String(raw||'').replace(/\r\n?/g,'\n').replace(/<\s*br\s*\/?\s*>/gi,'\n').replace(/<\/(?:p|div|h[1-6]|li)>/gi,'\n\n');
  // Strip markup; only text nodes are ever rendered, including untrusted agent copy.
  text=text.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi,'').replace(/<[^>]*>/g,'').replace(/&nbsp;|\u00a0/g,' ').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>');
  text=text.replace(/(?:^|\n)\s*#{1,6}\s*/g,'\n').replace(/\*\*([^*\n]+)\*\*/g,'\n$1\n').replace(/\*{2,}/g,'');
  text=text.replace(/(?:^|\s+)(About the Home|About the Development|Additional information|Why Buy With Ashberry\?|Assisted Move|Low-cost mortgage)\s+/g,'\n$1\n');
  // Recover common room headings collapsed onto one line by a portal's text export.
  text=text.replace(/([.!?])\s+(?=(?:Entrance Hall|Living Room|Dining Room|Kitchen|Bedroom\s+(?:\d+|One|Two|Three|Four)|Bathroom|Rear Garden|Ground Floor|First Floor|Tenure|Council Tax)\s*(?::|\n|\d+\.\d+\s*m))/gi,'$1\n\n');
  const result=[];
  for(let line of text.split(/\n+/).map(s=>s.replace(/[\t ]+/g,' ').trim()).filter(Boolean)){
   const dimensions=line.match(/^(.{2,55}?)\s*[-–:(]?\s*((?:\d+[.'′"]*\s*(?:m|ft|['′"])|\d+\s*x\s*\d+).*)$/i);
   if(dimensions&&heading.test(dimensions[1].trim())&&line.length<=110){result.push({kind:'heading',text:line});continue;}
   const prefix=line.match(/^([^:]{2,65}):\s+(.+)$/);
   if(prefix&&heading.test(prefix[1])){result.push({kind:'heading',text:prefix[1]});line=prefix[2];}
   else if(line.length<=110&&(heading.test(line.replace(/:$/,''))||/^[A-Z\d ,/&().’'\-:]+$/.test(line)&&/[A-Z]{3}/.test(line))){result.push({kind:'heading',text:line.replace(/:$/,'')});continue;}
   const sentences=line.split(/(?<=[.!?])\s+(?=[A-Z“"‘])/u);
   if(line.length>450&&sentences.length>1){
    let paragraph='';for(const s of sentences){if(paragraph.length>230&&paragraph.length+s.length>380){result.push({kind:'paragraph',text:paragraph.trim()});paragraph='';}paragraph+=(paragraph?' ':'')+s;}if(paragraph.trim())result.push({kind:'paragraph',text:paragraph.trim()});
   }else result.push({kind:'paragraph',text:line});
  }
  return result;
 }
 return {checks,home,blocks,summary};
})();
if(typeof module!=='undefined')module.exports=ResearchView;

// Round 2 preview only. No backend, enum, pipeline or score changes.
let voteTab='Love';
const baseItems=items;
items=()=>baseItems().filter(p=>filter!=='reviewed'||p.voting.own===voteTab);
const parseObject=value=>{try{return typeof value==='string'?JSON.parse(value):value||{};}catch{return {};}};
const round1Card=card;
card=function(p){
 const c=round1Card(p),body=c.querySelector('.card-body');
 c.querySelectorAll('.score,.preview-score,.metric-grid,.home-overview,.preview-warning,.ai-summary,.ai-opinion,.quick-checks,.sale-glance,.area-price,.price-sample-note,.voting-state,.private-note-fold,.card-body>.pill,.crime-tile,.preview-source,.needs-checking').forEach(n=>n.remove());
 c.querySelector('.qualifier')?.remove();
 // No numerical scores anywhere, including list views; stored calculations remain unchanged.
 const research=c.querySelector('.preview-research');
 if(research){
  [...research.children].filter(n=>n.tagName==='P'&&/Missing information|Based on the details/.test(n.textContent)).forEach(n=>n.remove());
  research.querySelectorAll('.evidence-section').forEach(n=>{if(/About the house|Good to know/.test(n.querySelector('summary,h3')?.textContent||''))n.remove();});
  research.querySelectorAll('.area-tile').forEach(n=>{if(/Nearby sold prices/.test(n.querySelector('summary')?.textContent||''))n.remove();});
  research.querySelectorAll('.local-checks article').forEach(n=>{if(/Energy ratings nearby/.test(n.querySelector('summary')?.textContent||''))n.remove();});
  research.querySelectorAll('.community-highlights').forEach(n=>n.remove());
 }
 const location=c.querySelector('.location'),actions=el('div',undefined,'home-links');actions.append(link(p.source,'See original listing'));
 const local=parseObject(p.local_checks),loc=local.automatic_area?.location||local.location||{},lat=Number(loc.latitude),lon=Number(loc.longitude);
 // Only claim an exact point when source explicitly calls it address precision.
 let mapLabel='View area on map',query=p.name;
 if(Number.isFinite(lat)&&Number.isFinite(lon)&&loc.latitude!=null&&loc.longitude!=null){query=lat+','+lon;mapLabel=loc.precision==='address'?'View on map':'View approximate area';}
 const map=link('https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(query),mapLabel);map.prepend(icon('pin'));actions.append(map);location?.after(actions);
 const conflicts=el('div',undefined,'criteria-conflicts');
 if(p.price>250000)conflicts.append(pill('Over your preferred budget','bad','warning'));
 if(Number(p.bedrooms)>0&&Number(p.bedrooms)<3)conflicts.append(pill('Under 3 bedrooms','bad','bed'));
 if(/^(?:no off.street parking|on.street parking only|no parking)(?:\b|$)/i.test(p.parking||''))conflicts.append(pill('No off-road parking','bad','car'));
 if(conflicts.children.length)actions.after(conflicts);
 const facts=c.querySelector('.quick-facts');
 const band=(p.council_tax||'').match(/(?:\bBand\s+|^)([A-H])(?:\b|$)/i);if(band&&!facts?.textContent.includes('Council tax')){const tile=el('div',undefined,'quick-fact'),copy=el('div');copy.append(el('span','Council tax'),el('strong','Band '+band[1].toUpperCase()));tile.append(icon('tax'),copy);facts?.append(tile);}
 // Cat results are mapped ways only. Station-only reports never substitute for lines.
 c.querySelector('.cat-details')?.remove();
 const proximity=parseObject(p.proximity),cat=el('section',undefined,'round2-cat');cat.append(el('h3','Cat safety'));const boxes=el('div',undefined,'round2-cat-grid');
 for(const [key,label,symbol] of [['road','Busy roads','road'],['rail','Railway lines','train']]){
  const entry=key==='rail'?(p.mapped_railway_estimate||proximity[key]||{}):(proximity[key]||{}),reading=assessProximity(entry);
  if(!reading.known||(key==='rail'&&(entry.includes_stations||(!entry.geometry_only&&(!entry.verified||entry.estimate)))))continue;
  const tile=el('div',undefined,'distance-box '+reading.tone);tile.append(icon(symbol),el('span',label));
  const round=n=>Math.round(n/50)*50;
  const value=reading.estimated?'≈'+round(reading.min)+'–'+round(reading.max)+'m':(entry.location_basis&&entry.location_basis!=='address'?'≈':'')+(reading.distance<100?Math.round(reading.distance/10)*10:round(reading.distance))+'m';
  tile.append(el('strong',value));if(reading.estimated||entry.location_basis&&entry.location_basis!=='address')tile.append(el('small','Approx. location'));
  tile.title=entry.source||'';boxes.append(tile);
 }
 // Keep a paired layout when measured results exist; unknown measurements stay omitted.
 if(boxes.children.length){cat.append(boxes);facts?.after(cat);}
 const description=el('section',undefined,'agent-description');
 const original=p.agent_description||p.listing_description;
 if(original){description.append(el('h3','About this home'),el('p',original),link(p.source,'Agent’s description ↗'));}
 // Existing supported concerns remain; don't turn generated summaries into agent text.
 const copy=parseObject(p.evidence_copy),concerns=[...(Array.isArray(copy.concerns)?copy.concerns:[])];
 if(!concerns.length&&p.warnings)concerns.push(p.warnings);
 const seen=new Set();const clean=concerns.filter(t=>typeof t==='string'&&t.trim()&&!seen.has(t.trim())&&seen.add(t.trim())).filter(t=>!(/budget|£[\d,]+.*above|above.*£[\d,]+/i.test(t)&&p.price>250000));
 if(clean.length){description.append(el('h3','Worth checking'));const list=el('ul');clean.forEach(t=>list.append(el('li',t)));description.append(list);}
 if(description.children.length)(cat.parentNode?cat:facts||actions).after(description);
 c.querySelector('.concern-fold')?.remove();
 const more=c.querySelector('.preview-fold');if(more){const container=el('section',undefined,'round2-more');container.append(el('h3','More details'));while(research?.firstChild)container.append(research.firstChild);more.replaceWith(container);}
 // Remove group wrappers so each topic is reachable with one disclosure, never nested.
 for(const d of [...c.querySelectorAll('details')].reverse()){
  if(!d.parentElement?.closest('details'))continue;
  const group=el('section',undefined,'flat-topic'),s=d.querySelector(':scope>summary');if(s)group.append(el('h4',s.textContent));[...d.childNodes].filter(n=>n!==s).forEach(n=>group.append(n));d.replaceWith(group);
 }
 c.querySelectorAll('.home-fold').forEach(d=>{if(/Around here|Worth a look|About the house/.test(d.querySelector(':scope>summary')?.textContent||'')){const section=el('section');[...d.children].filter(n=>n.tagName!=='SUMMARY').forEach(n=>section.append(n));d.replaceWith(section);}});
 c.querySelectorAll('.flat-topic h4').forEach(h=>{if(/About the house|Worth a look|Energy ratings nearby/.test(h.textContent))h.parentElement.remove();});
 return c;
};
function notePanel(p){
 const d=el('dialog',undefined,'note-dialog'),head=el('div',undefined,'note-dialog-head'),close=el('button','Done');close.type='button';head.append(el('h2','Your private note'),close);d.append(head,personalNote(p));document.body.append(d);close.onclick=()=>d.close();d.addEventListener('close',()=>{d.remove();document.querySelector('.dock-note')?.focus();});d.showModal();d.querySelector('textarea').focus();
}
const previousRender=render;
render=function(){
 previousRender();document.querySelector('.view-controls').hidden=filter==='all';if(filter==='all'){$('view-list').hidden=true;$('view-card').hidden=true;}else{$('view-list').hidden=false;$('view-card').hidden=false;}
 document.querySelectorAll('.vote-subtabs').forEach(n=>n.remove());
 if(filter==='reviewed'){const nav=el('nav',undefined,'vote-subtabs');nav.setAttribute('aria-label','Your vote');for(const value of ['Love',"Don't Know",'Reject']){const b=el('button',value==="Don't Know"?'Unsure':value);b.type='button';b.setAttribute('aria-pressed',String(value===voteTab));b.onclick=()=>{captureView();voteTab=value;activeId=null;cardFromList=false;render();if(!viewState.has(currentViewKey()))scrollTo(0,0);};nav.append(b);}document.querySelector('.view-controls').before(nav);}
 document.querySelectorAll('.list-copy small').forEach(n=>{if(/\/100|checked/.test(n.textContent))n.remove();});
 const p=items().find(p=>p.id===activeId);if(p&&!$('actions').hidden){const button=el('button',undefined,'dock-note');button.type='button';button.append(icon('tools'),el('span',noteDrafts[p.id]?'Note •':'Note'));button.setAttribute('aria-label','Add or edit your private note');button.onclick=()=>notePanel(p);$('actions').prepend(button);}
 const refresh=$('refresh');if(!refresh.dataset.settingsControl)refresh.replaceChildren(icon('refresh'));
 const expand=document.querySelector('.gallery-expand');if(expand)expand.replaceChildren(icon('expand'));
};
Object.assign(paths,{refresh:'M20 7v5h-5M4 17v-5h5M6.1 8a7 7 0 0 1 11.6-2L20 9M4 15l2.3 3A7 7 0 0 0 18 16',expand:'M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5'});
const round2Load=load;
load=async function(action='list',extra={}){if(action==='list'&&document.querySelector('.note-dialog[open]'))return false;return round2Load(action,extra);};
viewModes.all='card';

// Direct factual views: no dependency on old nested report transformations.
const round2BaseCard=card;
const descriptionExpanded=new Map();
card=function(p){
 p={...p,...(parseObject(p.remote_context).consumer_v1||{})};
 const c=round2BaseCard(p),body=c.querySelector('.card-body'),old=c.querySelector('.round2-more');
 const agent=c.querySelector('.agent-description p');if(agent&&agent.textContent.length>600){agent.classList.add('agent-copy');const button=el('button',undefined,'description-toggle');button.type='button';const update=()=>{const expanded=descriptionExpanded.get(p.id)||false;agent.classList.toggle('short-agent-copy',!expanded);button.textContent=expanded?'Show less':'Read more';button.setAttribute('aria-expanded',String(expanded));};button.onclick=()=>{descriptionExpanded.set(p.id,!descriptionExpanded.get(p.id));update();};agent.after(button);update();}
 const research=el('section',undefined,'round2-more factual-panels');research.append(el('h3','More details'));
 const topic=(label,build)=>{const d=el('details',undefined,'factual-topic');d.dataset.fold='fact-'+label;d.append(el('summary',label));const inside=el('div',undefined,'factual-content');build(inside);d.append(inside);research.append(d);};
 const checks=ResearchView.checks(p);
 for(const check of checks){
  if(!check.text||!check.url||/Energy ratings nearby|Recent sales nearby|Crime in the local area/i.test(check.title))continue;
  const label=({'Broadband coverage in the local area':'Broadband nearby','Mobile coverage in the local area':'Phone signal nearby','Flood risk':'Flooding nearby','Planning':'Building work nearby','EPC':'Energy certificate'}[check.title]||check.title);
  topic(label,n=>{n.append(el('p',check.text),link(check.url,'See the source ↗'));if(check.extra)n.append(link(check.extra.url,check.extra.label+' ↗'));});
 }
 const crime=p.crime_breakdown,crimeCheck=checks.find(ch=>/Crime in the local area/i.test(ch.title));
 if(crime||crimeCheck){
  const total=crime?.recorded_offences;
  if(Number.isFinite(total)){const tile=el('div',undefined,'quick-fact'),copy=el('div');copy.append(el('span','Crime reported nearby'),el('strong',total.toLocaleString('en-GB')));tile.append(icon('shield'),copy);tile.title=crime.months.length+' months · within '+crime.radius_miles+' mile · recorded offences, not convictions';c.querySelector('.quick-facts')?.append(tile);}
  topic('Crime around here',n=>{
   if(crime){n.append(el('p',crime.recorded_offences.toLocaleString('en-GB')+' recorded offences · '+crime.months.length+' months ('+crime.months[0]+' to '+crime.months.at(-1)+') · within '+crime.radius_miles+' mile of the '+crime.location_basis));
    const names={'violent-crime':'Violence and sexual offences','anti-social-behaviour':'Antisocial behaviour','criminal-damage-arson':'Criminal damage and arson','vehicle-crime':'Vehicle crime','other-theft':'Other theft','possession-of-weapons':'Weapons offences','public-order':'Public order','theft-from-the-person':'Theft from a person','bicycle-theft':'Bicycle theft','other-crime':'Other crime'};
    const table=el('table',undefined,'crime-table'),cap=el('caption','Types of crime reported');table.append(cap);for(const [category,count] of Object.entries(crime.categories).sort((a,b)=>b[1]-a[1])){const row=el('tr'),heading=el('th',names[category]||category.replaceAll('-',' '));heading.scope='row';row.append(heading,el('td',count.toLocaleString('en-GB')));table.append(row);}n.append(table,el('p','Police locations are approximate. Reports aren’t convictions; antisocial behaviour is counted separately.'));if(crime.months.length<12)n.append(el('p','Fewer than 12 months of figures'));
   }else n.append(el('p',crimeCheck.text));
   n.append(link(crime?.source||crimeCheck.url,'Police data ↗'));
   if(p.crime_comparison){const comparison=p.crime_comparison;n.append(el('h4','How it compares with England'),el('p',comparison.text));if(comparison.categories?.length){const table=el('table',undefined,'crime-comparison-table'),head=el('tr');head.append(el('th','Per 1,000 residents'),el('th',comparison.area),el('th','England'));table.append(head);comparison.categories.filter(c=>!/household/i.test(c.label)).forEach(cat=>{const row=el('tr');row.append(el('td',cat.label),el('td',cat.area.toFixed(1)),el('td',cat.england.toFixed(1)));table.append(row);});n.append(table);}n.append(link(comparison.source,'ONS area comparison ↗'));if(comparison.peers){n.append(el('h4','Compared with similar areas'),el('p',comparison.peers.summary),link(comparison.peers.source,'Police.uk comparison ↗'));}}
  });
 }
 const sales=p.sold_examples;
 if(sales?.sample?.length){topic('Homes nearby sold for',n=>{n.append(el('p',sales.sample.length+' completed sales · '+sales.scope+' · mixed property types'));const table=el('table',undefined,'sales-table');for(const sale of sales.sample){const tr=el('tr');tr.append(el('td',[sale.paon||sale.number,sale.street,sale.town].filter(Boolean).join(' ')),el('td','£'+Number(sale.price).toLocaleString('en-GB')),el('td',sale.date));table.append(tr);}n.append(table,el('p','Sizes and condition may differ. These are completed sales, not an estimate of this home’s value.'),link(sales.source,'Land Registry sales ↗'));});}
 if(p.commute?.duration_seconds){const drive=p.commute,minutes=Math.round(drive.duration_seconds/60);const tile=el('div',undefined,'quick-fact'),copy=el('div');copy.append(el('span','Getting to work'),el('strong','≈'+minutes+' min'));tile.append(icon('car'),copy);tile.title='Baseline driving estimate · traffic not checked · '+drive.origin_basis;c.querySelector('.quick-facts')?.append(tile);topic('Getting to work',n=>n.append(el('p','Around '+minutes+' min by car from the '+drive.origin_basis+'. Rush-hour traffic hasn’t been checked.'),el('p',drive.destination),link(drive.source,'OSRM route source ↗'),link('https://www.openstreetmap.org/copyright','© OpenStreetMap contributors')));}
 if(p.council_charge){const charge=p.council_charge;const tile=[...c.querySelectorAll('.quick-fact')].find(n=>n.textContent.includes('Council tax'));if(tile){const amount=el('small','About £'+Math.round(charge.annual).toLocaleString('en-GB')+' a year');tile.querySelector('div')?.append(amount);tile.title='Published '+charge.parish+' Band '+charge.band+' charge, before discounts/premiums. Not a confirmed bill.';}topic('Council tax',n=>n.append(el('p','Published Band '+charge.band+' charge: £'+Number(charge.annual).toLocaleString('en-GB',{minimumFractionDigits:2})+' · '+charge.year+' · '+charge.parish),el('p','Published council charge before discounts or premiums. Your bill may differ.'),link(charge.source,'Council’s published charges ↗')));}
 if(p.amenities?.length){topic('Shops, cafés & useful places',n=>{p.amenities.forEach(a=>n.append(el('p',a.name+' · '+a.kind.replaceAll('_',' ')+' · '+(a.walk_minutes?'≈'+a.walk_minutes+' min walk':'≈'+Math.round(a.distance_m/50)*50+'m in a straight line'))));n.append(el('p','Distances use an approximate local starting point. Check opening times before visiting.'),link('https://www.openstreetmap.org/copyright','© OpenStreetMap contributors · Geofabrik extract'));});}
 if(p.mapped_railway_estimate)topic('Road & railway sources',n=>n.append(el('p','Railway distances use mapped line geometry, with station points excluded. The range covers the named street rather than the exact house. This export does not establish whether every mapped line is operating.'),link(p.mapped_railway_estimate.dataset_source,'Geofabrik map source ↗'),link('https://www.openstreetmap.org/copyright','© OpenStreetMap contributors')));
 if(p.local_news?.length){const news=el('section',undefined,'local-news');news.append(el('h3','In the news'));p.local_news.forEach(a=>news.append(link(a.url,a.title),el('small',a.publisher+' · '+new Date(a.date+'T12:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'}))));if(p.news_scope)news.append(link(p.news_scope.source,'Local headlines via InYourArea ↗'));research.append(news);}
 if(p.local_events?.length)topic('Coming up nearby',n=>p.local_events.forEach(a=>n.append(link(a.url,a.title),el('p',a.date+' · '+a.place))));
 let documents=p.documents;try{documents=typeof documents==='string'?JSON.parse(documents):documents;}catch{documents=[];}if(documents?.length)topic('Plans & energy certificate',n=>documents.forEach(d=>n.append(link(d.url,d.label+' ↗'))));
 if(old)old.replaceWith(research);else body.append(research);
 const pending=[];if(!p.agent_description)pending.push('Original agent description');if(!p.council_charge)pending.push('Annual council tax charge');if(!p.commute)pending.push('Getting to work');if(!p.crime_breakdown)pending.push('Local crime categories');if(!p.crime_comparison)pending.push('Comparison with England');
 if(pending.length){let missing=c.querySelector('.missing-fold');if(!missing){missing=el('details',undefined,'missing-fold');missing.append(el('summary','Still checking'));body.append(missing);}const list=el('ul',undefined,'pending-data');pending.forEach(label=>list.append(el('li',label)));missing.append(list);}
 return c;
};

// Round 3 staging presentation. Backend, scoring and discovery are unchanged.
Object.assign(paths,{
 refresh:'M20 7v5h-5M4 17v-5h5M6.1 8a7 7 0 0 1 11.6-2L20 9M4 15l2.3 3A7 7 0 0 0 18 16',
 expand:'M8 3H3v5M16 3h5v5M3 16v5h5M21 16v5h-5',
 flood:'M3 7c2-2 4 2 6 0s4 2 6 0 4 2 6 0M3 13c2-2 4 2 6 0s4 2 6 0 4 2 6 0M3 19c2-2 4 2 6 0s4 2 6 0 4 2 6 0',
 build:'M3 21h18M5 21V10h14v11M3 10l9-7 9 7M9 21v-6h6v6',
 pub:'M5 4h12v15H5ZM17 7h4v8h-4M9 7v9m4-9v9',
 shop:'M3 10h18L19 3H5ZM5 10v11h14V10M9 21v-7h6v7',
 pharmacy:'M8 3h8v5h5v8h-5v5H8v-5H3V8h5Z',
 supermarket:'M2 3h3l3 13h11l3-9H6M10 21h.01M18 21h.01',
 close:'m6 6 12 12M6 18 18 6',minus:'M5 12h14',plus:'M5 12h14M12 5v14'
});
function factTile(label,value,symbol,scope){const tile=el('div',undefined,'quick-fact'+(/Not confirmed|Not checked/.test(value)?' unconfirmed':'')),copy=el('div');copy.append(el('span',label),el('strong',value));if(scope)copy.append(el('small',scope));tile.append(icon(symbol),copy);return tile;}
const round3BaseCard=card;
card=function(p){
 p={...p,...(parseObject(p.remote_context).consumer_v1||{})};
 const c=round3BaseCard(p),body=c.querySelector('.card-body'),facts=c.querySelector('.quick-facts'),research=c.querySelector('.factual-panels');
 c.querySelectorAll('.price-row a').forEach(a=>{if(/Homes nearby sold for/.test(a.textContent))a.remove();});
 const checks=ResearchView.checks(p);
 const topic=(name,build)=>{const d=el('details',undefined,'factual-topic');d.dataset.fold='round3-'+name;d.append(el('summary',name));const inner=el('div',undefined,'factual-content');build(inner);d.append(inner);research.append(d);return d;};
 const topics=()=>[...research.querySelectorAll(':scope>details')];
 const removeTopics=pattern=>topics().filter(d=>pattern.test(d.querySelector('summary').textContent)).forEach(d=>d.remove());
 const addCheck=(n,ch)=>{n.append(el('p',ch.text));if(ch.url)n.append(link(ch.url,'See the source'));};
 // No other home's EPCs: postcode lists and comparable certificates are not subject documents.
 removeTopics(/Energy certificate|EPC|Energy ratings|Nearest sold home.*floor-area/i);
 facts.querySelectorAll('.quick-fact').forEach(t=>{if(t.querySelector('span')?.textContent==='Energy')t.remove();});
 const extra=el('section',undefined,'extra-information');extra.append(el('h3','Extra information'));const extraRows=el('div',undefined,'extra-facts');
 const epc=String(p.epc||'').match(/^(?:EPC(?: rating)?\s*[:\-]?\s*)?([A-G])\b/i);
 if(epc&&!/unknown|unverified|unconfirmed|not confirmed/i.test(p.epc)){extraRows.append(factTile('EPC',epc[1].toUpperCase(),'energy',/listing|agent/i.test(p.epc)?'Agent says':'This home'));}
 const tenure=p.tenure||String(p.agent_description||'').match(/\bTenure\s*[:\-]?\s*(Freehold|Leasehold|Commonhold)\b/i)?.[1];
 if(tenure&&/^(?:freehold|leasehold|commonhold)$/i.test(tenure.trim()))extraRows.append(factTile('Tenure',tenure,'home',p.tenure?'Listed':'Agent says'));
 const ownCertificates=checks.filter(ch=>/^(?:Official energy certificate|Subject property EPC|Property certificate)$/i.test(ch.title)&&['checked','address_matched'].includes(ch.status));
 let docs=p.documents;try{docs=typeof docs==='string'?JSON.parse(docs):docs;}catch{docs=[];}
 docs=(Array.isArray(docs)?docs:[]).filter(d=>d.url&&d.label&&!/nearby|neighbour|comparator|for the road/i.test(d.label));
 for(const ch of ownCertificates)extraRows.append(link(ch.url,/energy|EPC/i.test(ch.title)?'This home’s EPC':ch.title));
 for(const d of docs)extraRows.append(link(d.url,d.label));
 if(extraRows.children.length){extra.append(extraRows);facts.before(extra);}
 removeTopics(/^Plans & energy certificate$/);
 if(ownCertificates.length)topic('This home’s energy information',n=>ownCertificates.forEach(ch=>addCheck(n,ch)));
 // The sales headline is calculated only from recent completed, same-type local sales.
 removeTopics(/^Homes nearby sold for$/);
 const sold=PropertyVisual.sales(p,checks);
 if(sold.rows.length){const heading='Homes nearby sold for'+(sold.mean!==null?' £'+Math.round(sold.mean).toLocaleString('en-GB'):'');
  const d=topic(heading,n=>{n.append(el('p',sold.rows.length+' completed sales · '+sold.scope+' · mixed property types'));const table=el('table',undefined,'sales-table');for(const s of sold.rows){const row=el('tr');row.append(el('td',[s.paon||s.number,s.street,s.town].filter(Boolean).join(' ')),el('td','£'+Number(s.price).toLocaleString('en-GB')),el('td',s.date));table.append(row);}n.append(table,el('p','Sizes and condition may differ. This is a sample of completed sales, not asking prices or a valuation.'),link(sold.source,'Land Registry sales'));if(sold.mean===null)n.append(el('p','Not enough similar sales nearby to show a fair average.'));});
  d.classList.add('sold-headline');research.prepend(d);
  if(sold.mean!==null)c.querySelector('.price-row')?.after(d);
 }
 // Group flooding without presenting missing results as a safe property.
 const floods=checks.filter(ch=>/flood/i.test(ch.title));removeTopics(/flood/i);
 if(floods.length){const group=el('section',undefined,'flood-facts');group.append(el('span','Flooding'));const pair=el('div',undefined,'flood-pair');
  for(const [label,pattern] of [['Rivers / sea',/River and sea/],['Surface water',/Surface.water/]]){
   const ch=floods.find(ch=>pattern.test(ch.title));let value='Not confirmed',scope='This home';
   if(ch){const counts=ch.values?.residential_counts;const bands=counts&&['High','Medium','Low','VeryLow'].filter(k=>counts[k]>0);if(bands?.length){value=bands[0]==='VeryLow'?'Very low':bands[0];scope='Local area';}
    const mappedBands=ch.text?.match(/^The local map query returned (.+) likelihood zones\./i);if(mappedBands){const band=['high','medium','low','very low'].find(b=>new RegExp('(?:^|,\\s*)'+b+'(?:,|$)','i').test(mappedBands[1]));if(band){value=band[0].toUpperCase()+band.slice(1);scope='Local map zones';}}
    if(ch.status==='address_matched'&&typeof ch.values?.flood_exposure==='boolean'){value=ch.values.flood_exposure?'Yes':'No';scope='Property result';}
   }pair.append(factTile(label,value,'flood',scope));
  }group.append(pair);facts.append(group);topic('Flooding',n=>floods.forEach(ch=>{n.append(el('h4',ch.title));addCheck(n,ch);}));
 }
 const plan=checks.filter(ch=>/planning|building work/i.test(ch.title));removeTopics(/planning|building work/i);
 if(plan.length){const known=plan.find(ch=>['checked','address_matched'].includes(ch.status)&&typeof ch.values?.building_work_nearby==='boolean');facts.append(factTile('Building work nearby',known?(known.values.building_work_nearby?'Yes':'No'):'Not confirmed','build',known?'See details':'Local check needed'));topic('Building work nearby',n=>plan.forEach(ch=>addCheck(n,ch)));}
 // Supported technology, with the level of the evidence always visible.
 const broadband=checks.filter(ch=>/broadband|full fibre/i.test(ch.title));removeTopics(/broadband|full fibre/i);
 if(broadband.length){let technology=null;for(const ch of broadband){const v=ch.values||{};if(v.gigabit_percent>0||/gigabit\s*:?\s*(?!0(?:\D|$))\d/i.test(ch.text))technology='Gigabit';else if(v.full_fibre===true&&!technology)technology='Full Fibre';else if(v.superfast_30mbps_percent>0&&!technology)technology='Superfast';}
  if(!technology&&broadband.some(ch=>/superfast(?: coverage)?\s*:?\s*(?:[1-9]\d*(?:\.\d+)?|0\.\d*[1-9])/.test(ch.text)))technology='Superfast';
  if(technology)facts.append(factTile('Broadband',technology,'wifi','Local-area coverage'));topic('Broadband nearby',n=>broadband.forEach(ch=>addCheck(n,ch)));
 }
 const mobile=checks.filter(ch=>/mobile|phone signal/i.test(ch.title));removeTopics(/phone signal|^Mobile$/i);
 if(mobile.length){const technologies=[...new Set(mobile.flatMap(ch=>ch.text.match(/\b[45]G\b/g)||[]))];if(technologies.length)facts.append(factTile('Phone signal',technologies.join(' / '),'signal','Area prediction'));topic('Phone signal nearby',n=>mobile.forEach(ch=>addCheck(n,ch)));}
 // Planning allowance is display-only: never used for eligibility or scoring.
 removeTopics(/^Getting to work|^Getting to work|Weekday morning driv/i);
 [...facts.querySelectorAll('.quick-fact')].filter(t=>/Getting to work/.test(t.textContent)).forEach(t=>t.remove());
 if(Number.isFinite(p.commute?.duration_seconds)&&p.commute.duration_seconds>0){const settings=data?.previewSettings||{},time=PropertyVisual.planning(p.commute.duration_seconds,settings),value=time.allowance?'Up to '+time.total+' minutes':'About '+time.base+' minutes';facts.append(factTile('Getting to work',value,'car',time.allowance?'Planning estimate':'Baseline drive'));
  topic('Getting to work',n=>{n.append(el('p',value+(time.allowance?' (planning estimate)':'')),el('p',time.allowance?'A '+time.base+'-minute baseline route plus a '+time.allowance+'-minute planning allowance. This is not a verified weekday 8am rush-hour prediction, and it isn’t used to rule a home out.':'A baseline route, without live traffic or a checked weekday 8am arrival.'),el('p','From the '+p.commute.origin_basis+' to '+p.commute.destination+'.'),link(p.commute.source,'See the baseline route'));});
 }
 // Nearest mapped result for each requested category, not the nearest six overall.
 removeTopics(/^Shops, cafés & useful places$/);
 const categories=[['pub','Pub'],['convenience','Shop'],['pharmacy','Pharmacy'],['supermarket','Supermarket']];
 const amenities=el('section',undefined,'amenities-section');amenities.append(el('h3','Amenities'));const boxes=el('div',undefined,'amenities-grid');
 const chosen=categories.map(([kind,label])=>({kind,label,a:(p.amenities||[]).filter(a=>a.kind===kind&&Number.isFinite(a.distance_m)).sort((a,b)=>a.distance_m-b.distance_m)[0]})).filter(x=>x.a);
 for(const {kind,label,a} of chosen){const walk=Number.isFinite(a.walk_distance_m),tile=factTile(label,PropertyVisual.distance(walk?a.walk_distance_m:a.distance_m),kind==='convenience'?'shop':kind,walk?'Walking route':'Straight line');tile.title=a.name;boxes.append(tile);}
 if(chosen.length){amenities.append(boxes);facts.after(amenities);topic('Amenities',n=>{for(const {label,a} of chosen){const walk=Number.isFinite(a.walk_distance_m);n.append(el('h4',label+' · '+a.name),el('p',PropertyVisual.distance(walk?a.walk_distance_m:a.distance_m)+(walk?' by a walking route':' in a straight line')+' from the approximate '+a.basis+' reference point.'),link(a.walk_source||a.source,'Map source'));}n.append(el('p','Nearby places come from map data. Each distance says whether it’s a walking route or a straight line.'),link('https://www.openstreetmap.org/copyright','© OpenStreetMap contributors'));});}
 // All displayed measured distances go through one formatter; stored data is untouched.
 const proximity=parseObject(p.proximity);[...c.querySelectorAll('.distance-box')].forEach(t=>{const rail=/Railway/.test(t.textContent),entry=rail?(p.mapped_railway_estimate||proximity.rail):proximity.road,reading=assessProximity(entry||{});if(reading.known)t.querySelector('strong').textContent=reading.estimated?'≈'+PropertyVisual.distance(reading.min)+'–'+PropertyVisual.distance(reading.max):'≈'+PropertyVisual.distance(reading.distance);});
 // Research gaps stay research gaps. Only explicit agent-confirmed missing major docs are flagged.
 c.querySelectorAll('.missing-fold').forEach(n=>n.remove());
 const missingDocs=(p.document_availability||[]).filter(d=>d.status==='confirmed_absent'&&d.source&&/floor.?plan|EPC|certificate/i.test(d.label));
 if(missingDocs.length)topic('Documents not provided',n=>missingDocs.forEach(d=>n.append(el('p',d.label),link(d.source,'Agent’s information'))));
 const pending=[];if(!p.agent_description&&!p.listing_description)pending.push('The estate agent’s full description');if(!epc)pending.push('This home’s EPC');if(!p.commute)pending.push('Getting to work');if(!p.crime_breakdown)pending.push('Local crime figures');if(!broadband.length)pending.push('Broadband nearby');if(chosen.length<4)pending.push('Some nearby amenities');if(plan.length&&!plan.some(ch=>typeof ch.values?.building_work_nearby==='boolean'))pending.push('Building work nearby');
 if(pending.length){const d=el('details',undefined,'missing-fold');d.dataset.fold='round3-still-checking';d.append(el('summary','Still checking a few things'));const list=el('ul');pending.forEach(s=>list.append(el('li',s)));d.append(list);if(!p.agent_description&&!p.listing_description)d.append(link(p.source,'Try the description on the original listing'));body.append(d);}
 const news=research.querySelector('.local-news');if(news)research.append(news);
 const subjects={'Crime reported nearby':'Crime around here','Council tax':'Council tax','Building work nearby':'Building work nearby','Broadband':'Broadband nearby','Phone signal':'Phone signal nearby','Getting to work':'Getting to work','Rivers / sea':'Flooding','Surface water':'Flooding','Pub':'Amenities','Shop':'Amenities','Pharmacy':'Amenities','Supermarket':'Amenities'};
 for(const tile of c.querySelectorAll('.quick-facts .quick-fact,.amenities-grid .quick-fact')){const name=subjects[tile.querySelector('span')?.textContent],detail=name&&topics().find(d=>d.querySelector('summary').textContent===name);if(!detail)continue;tile.setAttribute('role','button');tile.tabIndex=0;tile.setAttribute('aria-label',tile.textContent+' — more information');const open=()=>{detail.open=true;detail.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});};tile.onclick=open;tile.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();open();}};}
 return c;
};
const round3Render=render;
render=function(){round3Render();const refresh=$('refresh');if(!refresh.dataset.settingsControl){refresh.setAttribute('aria-label','Refresh homes');refresh.title='Refresh homes';}
 // Convert the old text-anchor control into a real button, retaining its gallery handler.
 document.querySelectorAll('a.gallery-expand').forEach(old=>{const button=el('button',undefined,old.className);button.type='button';button.setAttribute('aria-label','Open full-screen gallery');button.onclick=old.onclick;button.append(icon('expand'));old.replaceWith(button);});
 for(const [id,symbol] of [['view-card','home'],['view-list','down']]){const b=$(id);if(b){const text=id==='view-card'?'Cards':'List';b.replaceChildren(icon(symbol),document.createTextNode(text));}}
 const back=$('back-list');if(back)back.replaceChildren(icon('left'),document.createTextNode('Back to list'));
};
const round3OpenViewer=openViewer;
openViewer=function(p,photos){round3OpenViewer(p,photos);const names={'Close gallery':'close','Previous photo':'left','Next photo':'right','Zoom out':'minus','Zoom in':'plus'};document.querySelectorAll('.photo-dialog button').forEach(b=>{const symbol=names[b.getAttribute('aria-label')];if(symbol)b.replaceChildren(icon(symbol));});};

// Latest staging feedback. All colour/labels here are presentation, not stored scores.
const homeTabState=new Map();
function colourBubble(tile,tone){tile.classList.remove('good','watch','bad');if(tone)tile.classList.add('bubble-'+tone);}
function articlePreview(article){
 const dialog=el('dialog',undefined,'article-preview'),close=el('button','Close','article-close');close.type='button';close.onclick=()=>dialog.close();dialog.setAttribute('aria-label',article.title);dialog.append(close);
 if(article.image){const img=el('img');img.src=article.image;img.alt='';img.referrerPolicy='no-referrer';img.onerror=()=>img.remove();dialog.append(img);}
 dialog.append(el('h2',article.title),el('p',article.publisher+' · '+article.date));if(article.excerpt)dialog.append(el('p',article.excerpt));dialog.append(link(article.url,'Read the full story'));dialog.append(el('small','Read the full story on the publisher’s site.'));document.body.append(dialog);const focus=document.activeElement;dialog.addEventListener('close',()=>{dialog.remove();focus?.focus();});dialog.showModal();
}
const round4BaseCard=card;
card=function(p){
 p={...p,...(parseObject(p.remote_context).consumer_v1||{})};
 const c=round4BaseCard(p),body=c.querySelector('.card-body'),facts=c.querySelector('.quick-facts'),checks=ResearchView.checks(p),research=c.querySelector('.factual-panels');
 const label=t=>t.querySelector('span')?.textContent||'';
 // Unsupported main facts disappear; remaining research gaps become neutral chips below.
 const unconfirmed=[...facts.querySelectorAll('.quick-fact.unconfirmed')].map(t=>label(t));
 facts.querySelectorAll('.unconfirmed').forEach(t=>t.remove());
 [...facts.querySelectorAll('.flood-facts')].filter(g=>!g.querySelector('.quick-fact')).forEach(g=>g.remove());
 const extra=c.querySelector('.extra-information')||el('section',undefined,'extra-information');extra.querySelector('h3')?.remove();extra.prepend(el('h3','More details'));
 const extraGrid=extra.querySelector('.extra-facts')||el('div',undefined,'extra-facts');if(!extraGrid.parentNode)extra.append(extraGrid);
 for(const t of [...facts.children]){if(t.classList.contains('flood-facts')||['Building work nearby','Phone signal'].includes(label(t)))extraGrid.append(t);}
 facts.before(el('h3','At a glance','quick-look-heading'));
 if(extraGrid.children.length)facts.after(extra);else extra.remove();
 const warnings=c.querySelector('.criteria-conflicts')||el('div',undefined,'criteria-conflicts');
 const addWarning=(text,tone='bad',symbol='warning')=>{if(!warnings.textContent.includes(text))warnings.append(pill(text,tone,symbol));};
 let docs=p.documents;try{docs=typeof docs==='string'?JSON.parse(docs):docs||[];}catch{docs=[];}
 if(!docs.some(d=>/floor.?plan/i.test(d.label||'')))addWarning('Floor plan not found','caution','home');
 // No invented crime grade: only a matching-period official wider-area comparison.
 const comp=p.crime_comparison;if(comp&&Number.isFinite(comp.rate)&&Number.isFinite(comp.england_rate)&&comp.rate>comp.england_rate)addWarning('Wider-area crime above average','caution','shield');
 for(const tile of [...facts.querySelectorAll('.quick-fact'),...extraGrid.querySelectorAll('.quick-fact')]){
  const name=label(tile),value=tile.querySelector('strong')?.textContent||'';let tone=null;
  if(name==='Bedrooms')tone=Number(p.bedrooms)>=3?'good':'bad';
  if(name==='Home')tone=['detached','semi-detached','end-terrace','cottage','bungalow'].includes(p.type)?'good':'watch';
  if(name==='Parking'){if(/likely|appears|estimated|unconfirmed|unverified/i.test(p.parking||'')){tile.remove();unconfirmed.push('Parking');continue;}tone=/on street/i.test(value)?'bad':'good';}
  if(name==='Downstairs loo')tone=value==='Yes'?'good':'bad';
  if(name==='Broadband')tone=/Gigabit|Full Fibre/i.test(value)?'good':/Superfast/i.test(value)?'watch':null;
  if(name==='Phone signal')tone=/5G/.test(value)?'good':/4G/.test(value)?'watch':null;
  if(name==='EPC')tone=/^[ABC]$/.test(value)?'good':value==='D'?'watch':/^[EFG]$/.test(value)?'bad':null;
  if(name==='Getting to work'&&p.commute){const t=PropertyVisual.planning(p.commute.duration_seconds,data?.previewSettings||{});tone=t.total<=90?'good':'watch';}
  if(name==='Crime reported nearby'&&comp){tone=comp.rate<comp.england_rate?'good':'watch';const small=tile.querySelector('small')||el('small');small.textContent='Wider area: '+(comp.rate<comp.england_rate?'lower than':'at or above')+' England overall';tile.querySelector('div').append(small);}
  if(name==='Building work nearby'){tone=value==='Yes'?'watch':value==='No'?'good':null;if(value==='Yes')addWarning('Building work nearby','caution','build');}
  if(name==='Rivers / sea'||name==='Surface water'){tone=/High|Yes/.test(value)?'bad':/Medium/.test(value)?'watch':/Low|low|No/.test(value)?'good':null;if(tone==='bad')addWarning(tile.querySelector('small')?.textContent==='Property result'?'High risk of flooding':'High flood risk nearby','bad','flood');}
  colourBubble(tile,tone);
 }
 // Explicit poor-broadband evidence only, never a failed lookup.
 const poor=checks.find(ch=>/broadband/i.test(ch.title)&&ch.values?.superfast_30mbps_percent===0&&ch.values?.gigabit_percent===0);
 if(poor){addWarning('Poor broadband nearby','bad','wifi');if(![...facts.querySelectorAll('.quick-fact')].some(t=>label(t)==='Broadband')){const t=factTile('Broadband','Below superfast','wifi','Local-area coverage');colourBubble(t,'bad');facts.append(t);}}
 if(warnings.children.length&&!warnings.parentNode)c.querySelector('.home-links')?.after(warnings);
 // Requested average of the last five available completed sales (or fewer).
 c.querySelectorAll('.sold-headline').forEach(n=>n.remove());
 const sold=PropertyVisual.sales(p,checks);
 if(sold.rows.length){
  const scope=/neighbouring roads/i.test(sold.scope)?'This road + nearby roads':/same(?: named)? road/i.test(sold.scope)?'Same road':/same postcode/i.test(sold.scope)?'Same postcode':'Town / village';
  const near=el('div',undefined,'recent-sales-headline'),a=link(sold.source,'Homes recently sold for £'+Math.round(sold.mean).toLocaleString('en-GB'));a.prepend(icon('price'));near.append(a,el('small','From '+sold.rows.length+' completed sale'+(sold.rows.length===1?'':'s')+' nearby'));c.querySelector('.price-row')?.after(near);
  const details=el('details',undefined,'factual-topic sales-detail');details.dataset.fold='round4-sales';details.append(el('summary','Recent sales nearby'));const inside=el('div',undefined,'factual-content');inside.append(el('p','Average £'+Math.round(sold.mean).toLocaleString('en-GB')+' · latest '+sold.rows.length+' available completed sale'+(sold.rows.length===1?'':'s')+' · '+sold.scope));
  const table=el('table',undefined,'sales-table');for(const sale of sold.rows){const tr=el('tr');tr.append(el('td',[sale.paon||sale.number,sale.street,sale.town].filter(Boolean).join(' ')),el('td','£'+Number(sale.price).toLocaleString('en-GB')),el('td',sale.date));table.append(tr);}inside.append(table,el('p',(sold.typeMatched?'Similar house types. ':'House types may differ. ')+'These are sold prices, not a valuation of this home.'),link(sold.source,'See sold prices'));details.append(inside);research.prepend(details);
 }
 // Compact distance screen. Ranges use the closest possible distance conservatively.
 const cat=c.querySelector('.round2-cat');if(cat){cat.classList.add('compact-cat');const proximity=parseObject(p.proximity);for(const t of cat.querySelectorAll('.distance-box')){const rail=/Railway/.test(t.textContent),entry=rail?(p.mapped_railway_estimate||proximity.rail):proximity.road,r=assessProximity(entry||{}),nearest=r.estimated?r.min:r.distance;if(!r.known){t.remove();continue;}const state=nearest>=300?'Further away':nearest>200?'Nearby':'Very close';t.className='distance-box '+(state==='Further away'?'bubble-good':state==='Nearby'?'bubble-watch':'bubble-bad');const value=t.querySelector('strong')?.textContent;t.replaceChildren(icon(rail?'train':'road'),el('span',rail?'Railway lines':'Busy roads'),el('b',state),el('strong',value));if(r.estimated||entry.location_basis!=='address')t.append(el('small','Approx. location'));t.title=(r.estimated?'Approximate mapped range; closest end shown. ':'Mapped distance. ')+'Check the garden and surroundings too.';}}
 // Preserve original text, but present actual short section headings clearly.
 const description=c.querySelector('.agent-description'),copy=description?.querySelector(':scope>p');if(copy){
  const text=copy.textContent,formatted=el('div',undefined,'formatted-description');const lines=text.split(/\n+/).map(s=>s.trim()).filter(Boolean);
  for(const line of lines){const heading=line.length<=110&&(/^[A-Z\d ,/&().’'\-:]+$/.test(line)||/:$/.test(line)||/^(?:Entrance(?: hall| porch)?|Lounge|Living room|Kitchen(?:\/diner| diner)?|Dining room|(?:Principal |Master |Double |Single )?Bedroom(?:\s+(?:\d+|One|Two|Three|Four|Five))?|(?:En[- ]?suite|Family |Shower )?Bathroom|En[- ]?suite|Downstairs WC|(?:Rear |Front )?Garden|Outside|(?:Ground|First|Second) Floor(?: Landing)?|Accommodation|Location|Tenure|Council tax)(?:\s*[:\-(]|\s+\d|$)/i.test(line));formatted.append(el(heading?'h4':'p',line));}
  copy.replaceWith(formatted);description.querySelector('.description-toggle')?.remove();if(text.length>650){const button=el('button','Read more','description-toggle');button.type='button';const update=()=>{const open=descriptionExpanded.get(p.id)||false;formatted.classList.toggle('description-clipped',!open);button.textContent=open?'Show less':'Read more';button.setAttribute('aria-expanded',String(open));};button.onclick=()=>{descriptionExpanded.set(p.id,!descriptionExpanded.get(p.id));update();};formatted.after(button);update();}
 }
 const amenities=c.querySelector('.amenities-section');if(description||amenities){const tabs=el('section',undefined,'home-content-tabs'),nav=el('div',undefined,'home-content-nav');nav.setAttribute('role','tablist');nav.setAttribute('aria-label','About this home');tabs.append(nav);const panels=[];
  for(const [name,node] of [['Description',description],['Amenities',amenities]]){if(!node)continue;const button=el('button',name),panel=el('div',undefined,'home-content-panel'),id='home-'+p.id+'-'+name.toLowerCase();button.type='button';button.id=id+'-tab';button.setAttribute('role','tab');button.setAttribute('aria-controls',id);panel.id=id;panel.setAttribute('role','tabpanel');panel.setAttribute('aria-labelledby',button.id);panel.append(node);tabs.append(panel);nav.append(button);panels.push({name,button,panel});}
  const select=name=>{homeTabState.set(p.id,name);for(const entry of panels){const active=entry.name===name;entry.panel.hidden=!active;entry.button.setAttribute('aria-selected',String(active));entry.button.tabIndex=active?0:-1;}};panels.forEach((entry,i)=>{entry.button.onclick=()=>select(entry.name);entry.button.onkeydown=e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();const target=panels[(i+(e.key==='ArrowRight'?1:panels.length-1))%panels.length];select(target.name);target.button.focus();}};});select(panels.some(x=>x.name===homeTabState.get(p.id))?homeTabState.get(p.id):panels[0].name);(cat||extra.parentNode&&extra||facts).after(tabs);
 }
 const pending=c.querySelector('.missing-fold');if(pending||unconfirmed.length){const labels=[...(pending?.querySelectorAll('li')||[])].map(n=>n.textContent);labels.push(...unconfirmed);const section=el('section',undefined,'pending-bubbles');section.append(el('h3','Still checking'));const grid=el('div',undefined,'pending-grid');for(const text of [...new Set(labels)]){const chip=el('span',undefined,'pending-chip');chip.append(icon(/crime/i.test(text)?'shield':/broadband/i.test(text)?'wifi':/work/i.test(text)?'car':/flood|Rivers|Surface/i.test(text)?'flood':'tools'),el('span',text));grid.append(chip);}section.append(grid);if(pending)pending.replaceWith(section);else body.append(section);}
 const news=c.querySelector('.local-news');if(news){news.replaceChildren(el('h3','Local news'));const grid=el('div',undefined,'news-grid');for(const article of p.local_news||[]){const button=el('button',undefined,'news-card');button.type='button';if(article.image){const img=el('img');img.src=article.image;img.alt='';img.loading='lazy';img.referrerPolicy='no-referrer';img.onerror=()=>{img.remove();button.prepend(icon('home'));};button.append(img);}else button.append(icon('home'));button.append(el('strong',article.title),el('small',article.publisher+' · '+new Date(article.date+'T12:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short'})));button.onclick=()=>articlePreview(article);grid.append(button);}news.append(grid);if(p.news_scope)news.append(link(p.news_scope.source,'Local stories via InYourArea'));}
 return c;
};

// Latest wording and report-presence presentation. Data and scores stay unchanged.
const round5BaseCard=card;
card=function(p){
 p={...p,...(parseObject(p.remote_context).consumer_v1||{})};
 const c=round5BaseCard(p),checks=p.factual_findings||parseObject(p.local_checks).checks||[],research=c.querySelector('.factual-panels'),body=c.querySelector('.card-body');
 // Keep More details as the actual first heading, above every subject.
 const heading=research.querySelector(':scope>h3');if(heading)research.prepend(heading);
 research.querySelectorAll(':scope>details').forEach(d=>{const name=d.querySelector('summary')?.textContent;if(['Road & railway sources','Getting to work','Getting to work'].includes(name))d.remove();});
 for(const small of c.querySelectorAll('.quick-fact small'))if(small.textContent==='Planning estimate')small.textContent='Driving time';
 for(const tile of c.querySelectorAll('.quick-fact'))if(tile.querySelector('span')?.textContent==='Getting to work'){tile.removeAttribute('role');tile.removeAttribute('tabindex');tile.removeAttribute('aria-label');tile.onclick=null;tile.onkeydown=null;}
 const road=c.querySelector('.round2-cat .distance-box'),info=p.main_road_info;
 if(road&&/Busy roads/.test(road.textContent)&&info){const labels={motorway:'Motorway',trunk:'Main road',primary:'Main road',secondary:'Main road'};const kind=labels[String(info.fclass).replace('_link','')]||'Main road';const detail=el('small',[info.ref||info.name,kind].filter(Boolean).join(' · '));detail.className='road-kind';road.querySelector('span')?.after(detail);}
 // EPC not found means no subject EPC rating/certificate was collected, not an
 // assertion that the agent lacks one. A listing rating counts as EPC information.
 const ownEpc=/^(?:EPC(?: rating)?\s*[:\-]?\s*)?[A-G]\b/i.test(String(p.epc||''))||checks.some(ch=>/^(?:Official energy certificate|Subject property EPC)$/i.test(ch.title)&&['checked','address_matched'].includes(ch.status));
 if(!ownEpc){let pills=c.querySelector('.criteria-conflicts');if(!pills){pills=el('div',undefined,'criteria-conflicts');c.querySelector('.home-links')?.after(pills);}pills.append(pill('EPC not found','caution','energy'));}
 // Report flags deliberately describe collected reports, not a flood clearance or
 // proof of no construction. Unknown/failed lookup cannot create a positive report.
 let extra=c.querySelector('.extra-information');if(!extra){extra=el('section',undefined,'extra-information');extra.append(el('h3','More details'),el('div',undefined,'extra-facts'));c.querySelector('.quick-facts').after(extra);}
 const grid=extra.querySelector('.extra-facts');grid.querySelectorAll('.flood-facts').forEach(n=>n.remove());[...grid.querySelectorAll('.quick-fact')].filter(t=>/Building work nearby/.test(t.querySelector('span')?.textContent||'')).forEach(t=>t.remove());
 const floods=checks.filter(ch=>/flood/i.test(ch.title)),plans=checks.filter(ch=>/planning|building work/i.test(ch.title));
 const floodFound=floods.some(ch=>ch.values?.flood_exposure===true||Object.values(ch.values?.residential_counts||{}).some(n=>n>0)||/^The local map query returned .+ likelihood zones\./.test(ch.text||''));
 const buildingFound=plans.some(ch=>['checked','address_matched'].includes(ch.status)&&ch.values?.building_work_nearby===true);
 for(const [label,found,symbol] of [['Flood reports',floodFound,'flood'],['Building-work reports',buildingFound,'build']]){const tile=factTile(label,found?'Yes':'No reports collected',symbol);if(found)colourBubble(tile,'watch');tile.dataset.reportPresence='true';grid.append(tile);}
 // Pending bubbles focus on records we can still retrieve, not report flags.
 c.querySelectorAll('.pending-chip').forEach(chip=>{if(/Rivers \/ sea|Surface water|Building work nearby|Flood/i.test(chip.textContent))chip.remove();});
 const nextSteps={"This home’s EPC":'Match the listing address to the official EPC register.',"The estate agent’s full description":'Read the agent page or another advert for this same home.',"Annual council tax charge":'Match its council-tax band and parish to this year’s council charges.',"Getting to work":'Use the closest mapped address or road to calculate the drive.',"Local crime figures":'Match a postcode or mapped road to the police data.',"Broadband nearby":'Match the postcode to Ofcom’s coverage data.',"Some nearby amenities":'Find named places in the cached OpenStreetMap data.',"Comparison with England":'Match the council area to the official crime-rate tables.'};
 for(const chip of c.querySelectorAll('.pending-chip')){const text=chip.querySelector('span')?.textContent||chip.textContent;chip.title=nextSteps[text]||'Check the original listing and its linked records.';}
 const pending=c.querySelector('.pending-bubbles');if(pending&&!pending.querySelector('.pending-chip'))pending.remove();
 c.querySelectorAll('.agent-description>ul>li').forEach(li=>{li.textContent=li.textContent.replace(/\s*We (?:have not|haven’t|haven't) established.*$/i,'').trim();});
 // Retain the evidence records and links; make the consumer-facing explanations short.
 const replacements=[
  [/Recorded reports by category|Types of reported crime/g,'Types of crime reported'],
  [/The wider area compared with England|How the wider area compares/g,'How it compares with England'],
  [/Per 1,000 residents/g,'For every 1,000 people'],
  [/Baseline drive/g,'Driving time'],
  [/Local-area coverage/g,'Coverage nearby'],
  [/Area prediction/g,'Coverage nearby']
 ];
 const walker=document.createTreeWalker(c,NodeFilter.SHOW_TEXT);let node;while(node=walker.nextNode()){if(node.parentElement.closest('.formatted-description,.criteria-conflicts,.recent-sales-headline'))continue;for(const [pattern,value] of replacements)node.nodeValue=node.nodeValue.replace(pattern,value);}
 for(const para of research.querySelectorAll('p')){
  const text=para.textContent;
  if(/Sizes and condition may differ\.|This is a sale-price sample|Measured from an approximate|Nearest mapped places by straight-line|These are reports recorded|Antisocial-behaviour reports are listed|This is an incomplete year\./.test(text)){para.remove();continue;}
  if(/Locations are approximate|not a house|not house|not this (?:exact )?house|not an? (?:exact.house|house.specific)|not a house-specific|not a confirmed bill|Before any discounts, premiums|house-specific flood|This is not a|not a risk rating for this house/i.test(text)){
   if(para.closest('details')?.querySelector('summary')?.textContent==='Council tax'){para.remove();continue;}
  }
 }
 for(const d of research.querySelectorAll(':scope>details')){
  const title=d.querySelector('summary')?.textContent;
  if(title==='Crime around here'&&p.crime_comparison){const comparison=p.crime_comparison;for(const para of d.querySelectorAll('p'))if(para.textContent===comparison.text)para.textContent=comparison.area+': '+comparison.rate.toFixed(1)+' crimes reported per 1,000 people; England: '+comparison.england_rate.toFixed(1)+' ('+comparison.period+').';}
  if(title==='Recent sales nearby'){
   const inside=d.querySelector('.factual-content'),intro=inside.querySelector('p');if(intro)intro.textContent=intro.textContent.replace('same road and mapped neighbouring roads','this road and neighbouring roads').replace('same named road and town','this road');
  }
  if(title==='Broadband nearby'||title==='Phone signal nearby')for(const para of d.querySelectorAll('.factual-content>p'))para.textContent=para.textContent.split(/Availability at this home|This is (?:a|wider)|This home|This home's|Gigabit is not proof/)[0].trim();
  if(title==='Flooding'||title==='Building work nearby'){
   const inside=d.querySelector('.factual-content');const links=[...inside.querySelectorAll('a')];inside.replaceChildren(el('p',title==='Flooding'?(floodFound?'Flood information found nearby':'No flood reports collected'):(buildingFound?'Nearby building work reported':'No building-work reports collected')));
   if(title==='Flooding'&&floodFound){for(const check of floods){const counts=check.values?.residential_counts;if(counts){const text=Object.entries(counts).filter(([,n])=>n>0).map(([k,n])=>n+' '+k.replace('VeryLow','very low').toLowerCase()).join(', ');if(text)inside.append(el('p','River / sea: '+text));}const match=check.text?.match(/^The local map query returned (.+) likelihood zones\./);if(match)inside.append(el('p','Surface water: '+match[1]));}}
   links.forEach(a=>inside.append(a));
  }
 }
 // Attribution stays in the source records; remove the requested promotional line.
 c.querySelectorAll('.local-news>a').forEach(a=>a.remove());
 for(const chip of c.querySelectorAll('.pending-chip')){const explanation=chip.title;chip.setAttribute('role','button');chip.tabIndex=0;const show=()=>{const d=el('dialog',undefined,'article-preview'),close=el('button','Close','article-close');close.type='button';close.onclick=()=>d.close();d.append(close,el('h2',chip.querySelector('span')?.textContent||'Still checking'),el('p',explanation),link(p.source,'Open the original listing'));document.body.append(d);d.addEventListener('close',()=>{d.remove();chip.focus();});d.showModal();};chip.onclick=show;chip.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();show();}};}
 return c;
};

// Staging polish: aligned Cat Safety cards, appropriate icons and list-first saved views.
Object.assign(paths,{
 note:'M12 20H4V4h10M15 3l6 6M10 14l-1 4 4-1 8-8-3-3Z',
 fetchHomes:'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5'
});
const repairPublicText=(()=>{
const reverse=new Map();for(let i=0;i<256;i++)reverse.set(new TextDecoder('windows-1252').decode(Uint8Array.of(i)),i);
const decoder=new TextDecoder('utf-8',{fatal:true});
function text(value){return value.replace(/[\u00c2-\u00f4][\u0080-\u00bf\u0152\u0153\u0160\u0161\u0178\u017d\u017e\u0192\u02c6\u02dc\u2013-\u2022\u2026\u2030\u2039\u203a\u20ac\u2122]{1,3}/g,part=>{try{const bytes=[...part].map(c=>reverse.get(c));if(bytes.some(b=>b===undefined))return part;const repaired=decoder.decode(Uint8Array.from(bytes));return repaired.includes('\ufffd')?part:repaired;}catch{return part;}});}
function publicRecord(value){if(typeof value==='string')return text(value);if(Array.isArray(value))return value.map(publicRecord);if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,['id','source','url','own_note','voting'].includes(k)?v:publicRecord(v)]));return value;}

return publicRecord;
})();
const round6BaseCard=card;
card=function(p){
 if(data&&!data.previewSettings)data.previewSettings={use_planning_allowance:true,planning_allowance_minutes:30};
 p=repairPublicText(p);
 const c=round6BaseCard(p);
 for(const box of c.querySelectorAll('.compact-cat .distance-box')){
  const symbol=box.querySelector('svg'),label=box.querySelector(':scope>span'),status=box.querySelector(':scope>b'),distance=box.querySelector(':scope>strong'),kind=box.querySelector('.road-kind'),area=[...box.querySelectorAll(':scope>small')].find(n=>!n.classList.contains('road-kind'));
  const head=el('div',undefined,'cat-tile-heading'),text=el('div',undefined,'cat-tile-title');if(symbol)head.append(symbol);if(label)text.append(label);if(kind)text.append(kind);head.append(text);
  box.replaceChildren(head);if(status)box.append(status);if(distance)box.append(distance);if(area)box.append(area);
 }
 // Put available property documents beside the listing/map actions, once per URL.
 const actions=c.querySelector('.home-links'),seen=new Set([...actions.querySelectorAll('a')].map(a=>a.href)),labels=new Map();
 c.querySelectorAll('.criteria-conflicts .pill').forEach(n=>{if(/Floor plan not found|EPC not found/i.test(n.textContent))n.remove();});
 c.querySelectorAll('.criteria-conflicts').forEach(n=>{if(!n.children.length)n.remove();});
 for(const a of [...c.querySelectorAll('.extra-facts>a')]){
  if(!a.href||seen.has(a.href)){a.remove();continue;}seen.add(a.href);const original=a.textContent;
  let label=/EPC.*plan/i.test(original)?'EPC / plan':/ground.*floor/i.test(original)?'Ground floor plan':/first.*floor/i.test(original)?'First floor plan':/floor.?plan/i.test(original)?'Floor plan':/EPC|energy/i.test(original)?'EPC':/brochure|particulars/i.test(original)?'Brochure':'Document';
  const count=(labels.get(label)||0)+1;labels.set(label,count);a.title=original;a.textContent=label+(count>1?' '+count:'');a.classList.add('document-link');a.prepend(icon(/EPC/.test(label)?'energy':'external'));actions.append(a);
 }
 const description=c.querySelector('.agent-description'),source=description?.querySelector(':scope>a'),toggle=description?.querySelector('.description-toggle');
 if(source||toggle){const controls=el('div',undefined,'description-controls');if(toggle)controls.append(toggle);if(source){source.textContent='Agent’s description';source.classList.add('description-source');controls.append(source);}const formatted=description.querySelector('.formatted-description');if(formatted)formatted.after(controls);else description.append(controls);}
 return c;
};
const round6Render=render;
render=function(){
 viewModes.mutual='list';viewModes.reviewed='list';round6Render();
 const controls=document.querySelector('.view-controls');$('view-card').hidden=true;$('view-list').hidden=true;controls.hidden=filter==='all'||!cardFromList;
 if(filter!=='all')$('back-list').hidden=!cardFromList;
 const note=document.querySelector('.dock-note');if(note){note.querySelector('svg')?.replaceWith(icon('note'));}
 const refresh=$('refresh');if(!refresh.dataset.settingsControl){refresh.replaceChildren(icon('fetchHomes'));refresh.setAttribute('aria-label','Check for new homes');refresh.title='Check for new homes';}
};
viewModes.mutual='list';viewModes.reviewed='list';

// Reconcile all saved public research formats and make imported descriptions readable.
const round7BaseCard=card;
card=function(record){
 const p=ResearchView.home(record),c=round7BaseCard(p);
 const copy=c.querySelector('.formatted-description');
 if(copy&&p.agent_description){
  copy.replaceChildren();for(const block of ResearchView.blocks(p.agent_description))copy.append(el(block.kind==='heading'?'h4':'p',block.text));
 }
 if(p.description_is_summary&&copy){
  const label=el('p',undefined,'summary-origin');label.append(el('strong','Summary'),document.createTextNode(' · from the listing'));copy.before(label);
  const source=c.querySelector('.description-source');if(source)source.textContent='See original listing';
 }
 // Amenities remain beside Description, with a clear count rather than a hidden second menu.
 const tab=c.querySelector('[role="tab"][id$="-amenities-tab"]');
 if(tab){const count=c.querySelectorAll('.amenities-grid .quick-fact').length;tab.replaceChildren(icon('pin'),document.createTextNode('Amenities'+(count?' · '+count:'')));}
 return c;
};

// Roads and railway checks are mandatory presentation, even after a source failure.
const CatSafetyView=(()=>{
 const object=v=>{try{return typeof v==='string'?JSON.parse(v):v||{};}catch{return {};}};
 function reading(entry,rail=false){
  const valid=n=>typeof n==='number'&&Number.isFinite(n)&&n>=0;
  if(!entry||!/^https:\/\//.test(entry.source||'')||rail&&(entry.includes_stations||!entry.geometry_only&&entry.verified!==true))return null;
  if(entry.area_context===true&&entry.estimate===true&&valid(entry.distance_m))return {area:true,distance:entry.distance_m};
  if(entry.estimate===true&&entry.basis==='street'&&valid(entry.distance_min_m)&&valid(entry.distance_max_m)&&entry.distance_max_m>=entry.distance_min_m)return {min:entry.distance_min_m,max:entry.distance_max_m};
  if(entry.verified===true&&valid(entry.distance_m))return {distance:entry.distance_m};
  return null;
 }
 function entry(p,key){
  const saved=object(p.proximity)[key],other=key==='rail'?p.mapped_railway_estimate:null;
  // Prefer a saved stronger reading to an old area-only overlay.
  return [saved,other,object(p.area_proximity)[key]].filter(Boolean).sort((a,b)=>Number(!!a.area_context)-Number(!!b.area_context)).find(e=>reading(e,key==='rail'))||saved||other||{};
 }
 function render(p,c){
  let cat=c.querySelector('.round2-cat');
  if(!cat){cat=el('section',undefined,'round2-cat');const anchor=c.querySelector('.home-content-tabs,.agent-description,.round2-more');if(anchor)anchor.before(cat);else c.querySelector('.card-body').append(cat);}
  cat.classList.add('compact-cat','mandatory-cat');cat.replaceChildren(el('h3','Cat safety'));
  const grid=el('div',undefined,'round2-cat-grid');cat.append(grid);
  const local=object(p.local_checks),topics=local.research_coverage?.topics||{};
  for(const [key,label,symbol,topic] of [['road','Busy roads','road','busy_roads'],['rail','Railway lines','train','railways']]){
   const source=entry(p,key),r=reading(source,key==='rail'),box=el('div',undefined,'distance-box');box.dataset.check=key;
   const header=el('div',undefined,'cat-tile-heading'),text=el('div',undefined,'cat-tile-title');text.append(el('span',label));header.append(icon(symbol),text);box.append(header);
   if(key==='road'&&p.main_road_info){const info=p.main_road_info,kinds={motorway:'Motorway',trunk:'Main road',primary:'Main road',secondary:'Main road'};text.append(el('small',[info.name,kinds[String(info.fclass).replace('_link','')]].filter(Boolean).join(' · '),'road-kind'));}
   if(r){
    const nearest=r.min??r.distance,state=r.area?'Area estimate':nearest>=300?'Further away':nearest>200?'Nearby':'Very close';
    box.classList.add(r.area?'cat-area-estimate':state==='Further away'?'bubble-good':state==='Nearby'?'bubble-watch':'bubble-bad');
    box.append(el('b',state),el('strong',(r.area||r.min!==undefined?'≈':'')+(r.min!==undefined?PropertyVisual.distance(r.min)+'–'+PropertyVisual.distance(r.max):PropertyVisual.distance(r.distance))));
    box.append(el('small',r.area?(source.basis==='postcode'?'Postcode area':source.basis==='road'?'Road area':'Local area'):r.min!==undefined?'Approx. location':source.location_basis==='address'||source.basis==='address'?'Mapped distance':'Approx. location'));
    box.title=r.area?'Distance from the available area reference, rather than the exact home.':source.method||'';
   }else{
    box.classList.add('cat-check-pending');box.append(el('b','Not checked yet'),el('strong','Distance not checked'),el('small','Map check needed'));
    box.title=topics[topic]?.reason||source.reason||'A usable mapped distance has not been collected yet.';
    let pending=c.querySelector('.pending-bubbles');if(!pending){pending=el('section',undefined,'pending-bubbles');pending.append(el('h3','Still checking'),el('div',undefined,'pending-grid'));c.querySelector('.card-body').append(pending);}
    const id='cat-'+key,container=pending.querySelector('.pending-grid');
    if(container&&!container.querySelector('[data-check="'+id+'"]')){const chip=el('span',undefined,'pending-chip');chip.dataset.check=id;chip.title=box.title;chip.append(icon(symbol),el('span',label+' distance'));container.append(chip);}
   }
   grid.append(box);
  }
  return c;
 }
 return {reading,entry,render};
})();
const beforeMandatoryCat=card;
card=function(record){const p=ResearchView.home(record);return CatSafetyView.render(p,beforeMandatoryCat(p));};

// Demo interactions are kept in memory only; the server demo grant is read-only.
const nonDemoRpc=rpc;
rpc=async function(action,extra={}){
 if(!data?.demo)return nonDemoRpc(action,extra);
 const p=data.properties[0];
 if(action==='list')return data;
 if(extra.id!==p.id)throw Error('This demo only opens one home.');
 if(action==='vote'){
  if(!['Love',"Don't Know",'Reject'].includes(extra.value))throw Error('Choose one of the three options.');
  p.voting={own:extra.value,revealed:false};
 }else if(action!=='note')throw Error('This is a one-home demo.');
 if(action==='note'||Object.hasOwn(extra,'note')){
  if(typeof extra.note!=='string'||extra.note.length>2000)throw Error('Please keep your note under 2,000 characters.');
  p.own_note=extra.note;
 }
 return data;
};
const nonDemoItems=items;
items=()=>data?.demo?data.properties:nonDemoItems();
const nonDemoRender=render;
render=function(){
 if(data?.demo)viewModes.all='card';
 nonDemoRender();
 if(!data?.demo)return;
 for(const selector of ['.pagination']){const n=document.querySelector(selector);n.hidden=true;n.style.setProperty('display','none','important');}
 $('identity').textContent='Property demo';$('identity').title='Demo — no access to private homes, votes or notes';$('avatar').textContent='D';
 let notice=document.querySelector('.demo-notice');if(!notice){notice=el('p','Try the photos, buttons and notes. Your choices stay here for this visit only.','demo-notice');notice.style.cssText='font-size:13px;line-height:1.6;padding:12px 16px;background:#e8f2ed;border-radius:12px;color:#275a4b';$('homes').before(notice);}
 // Workplace routing is personal configuration, so it is excluded from this public demo.
 for(const n of document.querySelectorAll('.pending-chip'))if(/Getting to work/i.test(n.textContent))n.remove();
 document.querySelectorAll('.pending-bubbles').forEach(n=>{if(!n.querySelector('.pending-chip'))n.remove();});
};

// Settings is a light overlay: the home, gallery position and note drafts stay put.
Object.assign(paths,{
 settings:'M10.5 2h3l.6 2.4 1.8.8 1.8-1 2.1 2.1-1 1.8.8 1.8 2.4.6v3l-2.4.6-.8 1.8 1 1.8-2.1 2.1-1.8-1-1.8.8-.6 2.4h-3l-.6-2.4-1.8-.8-1.8 1-2.1-2.1 1-1.8-.8-1.8-2.4-.6v-3l2.4-.6.8-1.8-1-1.8 2.1-2.1 1.8 1 1.8-.8ZM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
 bell:'M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4',
 deviceForget:'M15 16H5V3h14v9M8 6h8M9 19h2m6-3 5 5m0-5-5 5'
});
const AppSettings=(()=>{
 let panel,content;
 function ensure(){
  if(panel)return;panel=el('dialog',undefined,'settings-panel');panel.setAttribute('aria-label','Settings');
  const header=el('header',undefined,'settings-heading'),back=el('button',undefined,'settings-back');back.type='button';back.setAttribute('aria-label','Back to homes');back.append(icon('left'));back.onclick=()=>panel.close();header.append(back,el('h2','Settings'));
  content=el('div',undefined,'settings-content');panel.append(header,content);document.body.append(panel);
 }
 function addControl(button,label,symbol,detail){
  ensure();if(button.dataset.settingsControl)return;button.dataset.settingsControl='true';button.classList.add('settings-row');
  const copy=el('span',undefined,'settings-copy');copy.append(el('strong',label));if(detail)copy.append(el('small',detail));button.replaceChildren(icon(symbol),copy,icon('right'));if(symbol==='bell')content.prepend(button);else content.append(button);
 }
 function open(){ensure();mount();if(!panel.open)panel.showModal();}
 function close(){if(panel?.open)panel.close();}
 function mount(){
  if(!data||data.demo)return;ensure();let button=$('avatar');if(!button)return;
  if(!button.classList.contains('settings-toggle')){const next=el('button',undefined,'avatar settings-toggle');next.id='avatar';next.type='button';next.setAttribute('aria-label','Settings');next.title='Settings';next.onclick=open;button.replaceWith(next);button=next;}
  button.replaceChildren(icon('settings'));
  const sync=$('refresh');if(sync&&!sync.dataset.settingsControl){sync.classList.remove('icon-button');sync.setAttribute('aria-label','Sync Ratings');sync.title='Sync Ratings';addControl(sync,'Sync Ratings','refresh','Bring your ratings and new homes up to date.');sync.hidden=false;sync.onclick=async()=>{const ok=await load();sync.querySelector('small').textContent=ok?'All up to date.':'Couldn’t update just now. Try again.';};}
  const remember=document.getElementById('pwa-remember');if(remember)addControl(remember,'Remember this device','lock','Open straight into your homes next time.');
  const forget=document.getElementById('pwa-forget');if(forget)addControl(forget,'Forget this device','deviceForget','Stop remembering your private link here.');
  window.dispatchEvent(new window.Event('onp-device-controls-mounted'));
 }
 return {mount,addControl,open,close,isOpen:()=>!!panel?.open};
})();
const beforeSettingsRender=render;
render=function(){beforeSettingsRender();AppSettings.mount();};

// Session-only save queue: immediate browsing, server-confirmed matches, no private cache.
const FastSaves=(()=>{
 const jobs=[],deferredHomes=new Set();let running=false,failed=false,lastTap=-Infinity,notice,revision=0,conflict=null;
 const pending=()=>jobs.length;
 function resumeOpening(){if(!jobs.length&&data?.opening)setTimeout(()=>{if(!jobs.length&&data?.opening)void load('list',{silent:true});},0);}
 function counts(){if(!data||data.opening)return;$('all-count').textContent=data.properties.filter(p=>!p.voting.own&&activeProperty(p)).length;$('mutual-count').textContent=data.properties.filter(p=>p.voting.mutual).length;$('reviewed-count').textContent=data.properties.filter(p=>p.voting.own).length;}
 function show(){
  if(!notice){notice=el('div',undefined,'save-progress');notice.setAttribute('role','status');notice.setAttribute('aria-live','polite');document.querySelector('.toolbar').after(notice);}
  notice.replaceChildren();notice.hidden=!failed||!jobs.length;
  if(window.onpDecisionOutbox&&jobs.length&&!failed&&jobs[0].durable&&!navigator.onLine){
   notice.hidden=false;notice.classList.remove('save-failed');
   notice.append(el('span','Saved on this device. Waiting to sync.'));
  }
  if(failed&&jobs.length){notice.classList.add('save-failed');notice.append(icon('warning'),el('span',jobs.length===1?'One change hasn’t saved yet.':jobs.length+' changes haven’t saved yet.'));
   if(failed){const retry=el('button',conflict?'Review changes':'Try again');retry.type='button';retry.onclick=retryAll;notice.append(retry);}}
  const dialog=document.querySelector('.note-dialog');dialog?.querySelector('.retry-save')?.remove();if(failed&&dialog){const footer=dialog.querySelector('.note-footer');if(footer){footer.querySelector('small').textContent='Your note hasn’t saved yet.';const retry=el('button','Try again','retry-save');retry.type='button';retry.onclick=retryAll;footer.append(retry);}}
  $('refresh').disabled=!!jobs.length;counts();if(typeof TopPicks!=='undefined')TopPicks.count();
 }
 function optimistic(job){
  const p=data?.properties.find(p=>p.id===job.extra.id);if(!p)return;
  if(job.action==='vote'){p.voting={own:job.extra.value,revealed:false};if(typeof TopPicks!=='undefined')TopPicks.optimistic(job);}
  if(Object.hasOwn(job.extra,'note'))p.own_note=job.extra.note;
 }
 function merge(response,id){
  if(!response||response.person!==data.person||!Array.isArray(response.properties))throw Error('Could not confirm the save.');
  const matches=response.properties.filter(p=>p.id===id);if(matches.length!==1)throw Error('Could not confirm the save.');
  const index=data.properties.findIndex(p=>p.id===id);if(index<0)throw Error('Could not confirm the home.');
  return response.decision_patch===true?{...data.properties[index],...matches[0]}:matches[0];
 }
 function reviewConflict(){
  const job=jobs[0],saved=conflict;
  if(!job||!saved||document.querySelector('.save-conflict[open]'))return;
  const dialog=el('dialog',undefined,'note-dialog save-conflict');
  const pendingText=[job.extra.value,job.extra.note,job.action.startsWith('top_pick_')?(job.action.endsWith('create')?'Make it a Top Pick':'Remove Top Pick'):null].filter(v=>v!=null);
  const currentText=[saved.voting?.own||'No vote',saved.own_note||'No note',saved.top_pick?.own?.state||'No active Top Pick'];
  function version(label,values){
   const section=el('section');
   section.append(el('h3',label),...values.map(value=>el('p',value===''?'Empty note':String(value))));
   return section;
  }
  const keep=el('button','Keep saved version'),apply=el('button','Save my pending change'),later=el('button','Decide later');
  for(const button of [keep,apply,later])button.type='button';
  dialog.append(el('h2','This home changed on another device'),version('Saved now',currentText),version('Your pending change',pendingText),keep,apply,later);
  later.onclick=()=>dialog.close();
  apply.onclick=async()=>{
   const extra={...job.extra,expected_version:saved.save_version};
   try{
    if(window.onpDecisionOutbox){extra.operation=crypto.randomUUID();await window.onpDecisionOutbox.replace(job.action,job.extra,extra);}
   }catch{toast('Couldn’t update the pending change.');return;}
   job.extra=extra;conflict=null;dialog.close();retryAll();
  };
  keep.onclick=async()=>{
   try{if(window.onpDecisionOutbox)await window.onpDecisionOutbox.remove(job.extra);}
   catch{toast('Couldn’t clear the pending change.');return;}
   const index=data.properties.findIndex(p=>p.id===job.extra.id);
   if(index>=0)data.properties[index]=saved;
   if(noteDrafts[job.extra.id]===job.extra.note)delete noteDrafts[job.extra.id];
   jobs.shift();job.resolve(false);conflict=null;failed=false;revision++;
   for(const next of jobs)optimistic(next);
   dialog.close();render();show();void drain();resumeOpening();
  };
  dialog.addEventListener('close',()=>dialog.remove());
  document.body.append(dialog);dialog.showModal();later.focus();
 }
 async function drain(){
  if(running||failed||!jobs.length)return;running=true;
  try{while(jobs.length){const job=jobs[0];try{
    if(job.blocked)break;
    if(window.onpDecisionOutbox){
     await window.onpDecisionOutbox.put(job.action,job.extra);
     job.durable=true;
     if(!navigator.onLine){show();break;}
    }
    const response=await rpc(job.action,job.extra);
    // Never merge a full response into the current deck: it may predate later choices.
    const saved=merge(response,job.extra.id);
    const alreadySaved=(job.action==='vote'||job.action==='note')&&!job.extra.top_pick_request_id
     &&(job.action!=='vote'||saved.voting?.own===job.extra.value)
     &&(!Object.hasOwn(job.extra,'note')||(saved.own_note??'')===job.extra.note);
    if(response.save_conflict&&!alreadySaved){conflict=saved;failed=true;show();break;}
    if(window.onpDecisionOutbox)await window.onpDecisionOutbox.remove(job.extra);
    jobs.shift();deferredHomes.delete(job.extra.id);if(typeof TopPicks!=='undefined')TopPicks.afterSave(job);
    // Remove the current optimistic overlay only after the confirmed response.
    const index=data.properties.findIndex(p=>p.id===job.extra.id);data.properties[index]={...saved};
    delete data.cursor;delete data.buckets;
    for(const remaining of jobs)optimistic(remaining);
    if(Object.hasOwn(job.extra,'note')&&noteDrafts[job.extra.id]===job.extra.note)delete noteDrafts[job.extra.id];
    job.resolve(true);show();
    if((filter!=='all'||activeId===job.extra.id)&&!viewer?.open&&!document.querySelector('.note-dialog[open]')&&document.activeElement?.tagName!=='TEXTAREA'){captureView();render();}
    if(job.action==='vote'&&saved.voting?.mutual&&!jobs.some(j=>j.extra.id===job.extra.id))toast('You both love this one — it’s on your shortlist.');
   }catch(error){
    if(jobs[0]!==job)continue;
    if(window.onpDecisionOutbox&&(error.status===401||error.status===403)){
     job.blocked=true;failed=true;
     await window.onpDecisionOutbox.block(job.action,job.extra).catch(()=>{});
     show();break;
    }
    if(job.returnToDiscover&&data?.person===job.person&&error.status!==401&&error.status!==403&&error.message!=='ONP_MAINTENANCE'){
     const property=data.properties.find(p=>p.id===job.extra.id);
     if(property){
      property.voting=job.previousVote;
      deferredHomes.delete(property.id);
      deferredHomes.add(property.id);
     }
     jobs.shift();for(const remaining of jobs)optimistic(remaining);
     job.resolve(false);show();
     if(!viewer?.open&&!document.querySelector('.note-dialog[open]')&&document.activeElement?.tagName!=='TEXTAREA'){captureView();render();}
     continue;
    }
    if(/^top_pick_/.test(job.action)&&error.retryable===false){
     jobs.shift();job.resolve(false);show();toast(error.message);continue;
    }
    failed=true;show();break;
   }}
  }finally{running=false;resumeOpening();}
 }
 function enqueue(action,extra,returnToDiscover=false){
  const previous=jobs[jobs.length-1];if(previous&&previous.action===action&&JSON.stringify(previous.extra)===JSON.stringify(extra))return previous.promise;
  const property=data?.properties.find(p=>p.id===extra.id);
  const version=property?.save_version??'legacy';
  const job={action,extra:{...extra,expected_version:version,...(window.onpDecisionRequest?{operation:crypto.randomUUID(),queuedAccount:data?.decisionAccount,queuedSearch:data?.decisionSearch}:{})},returnToDiscover:!window.onpDecisionRequest&&returnToDiscover,person:data?.person,previousVote:property?.voting};job.promise=new Promise(resolve=>job.resolve=resolve);jobs.push(job);revision++;optimistic(job);show();
  if(window.onpDecisionOutbox){
   void window.onpDecisionOutbox.put(job.action,job.extra).then(()=>{
    job.durable=true;
    if(!navigator.onLine&&job.action==='note'&&document.querySelector('.note-dialog[open]')){
     const status=document.querySelector('.note-dialog[open] .note-footer small');
     if(status)status.textContent='Saved on this device. Waiting to sync.';
    }
    show();void drain();
   }).catch(()=>{failed=true;show();});
  }else void drain();
  return job.promise;
 }
 function retryAll(){if(jobs[0]?.blocked)return;if(conflict){reviewConflict();return;}failed=false;show();void drain();}
 let restoring=false;
 async function restore(){
  const outbox=window.onpDecisionOutbox,account=data?.decisionAccount,search=data?.decisionSearch;
  if(!outbox||!account||restoring)return;
  restoring=true;
  try{
   const records=await outbox.read(account);
   if(data?.decisionAccount!==account||data?.decisionSearch!==search)return;
   for(const record of records){
    if(record.extra.queuedSearch&&record.extra.queuedSearch!==search)continue;
    if(jobs.some(job=>job.extra.operation===record.extra.operation))continue;
    // A reviewed home's queued edit may not be in the five-card opening. Fetch
    // that exact authorised home before draining; never block the full index
    // while repeatedly trying to merge a receipt into an absent property.
    if(!data.properties.some(home=>home.id===record.extra.id)){
     const response=await rpc('list',{detail_id:record.extra.id});
     if(data?.decisionAccount!==account||data?.decisionSearch!==search||response.decisionAccount!==account||
      response.decisionSearch!==search)return;
     if(response.properties?.length!==1||response.properties[0].id!==record.extra.id)throw Error('Could not reopen this pending home.');
     if(!data.properties.some(home=>home.id===record.extra.id))data.properties.push(response.properties[0]);
    }
    const job={...record,person:data.person,resolve:()=>{}};
    jobs.push(job);optimistic(job);
   }
   if(jobs.length){if(jobs[0].blocked)failed=true;show();void drain();}
  }finally{restoring=false;}
 }
 function choose(value){
  if(!data||busy||!activeId||!['Love',"Don't Know",'Reject'].includes(value)||Date.now()-lastTap<350)return;
  lastTap=Date.now();const current=activeId,list=items(),index=list.findIndex(p=>p.id===current),p=data.properties.find(p=>p.id===current);if(!p)return;
  const requestId=typeof TopPicks!=='undefined'?TopPicks.incoming(p)?.request_id:null;const next=typeof TopPicks!=='undefined'?TopPicks.next(current,list):list[index+1]?.id,note=noteDrafts[current]??p.own_note??'';
  captureView();if(typeof OwnReview!=='undefined')OwnReview.consume(current);
  const noteChanged=note!==(p.own_note||'');
  if(requestId||p.voting.own!==value||noteChanged)void enqueue('vote',{id:current,value,...(noteChanged?{note}:{}),...(requestId?{top_pick_request_id:requestId}:{})},filter==='all'&&!p.voting.own&&!requestId&&!noteChanged);
  if(!noteChanged&&noteDrafts[current]===note)delete noteDrafts[current];
  activeId=next||null;render();window.scrollTo({top:0,behavior:'instant'});
 }
 window.addEventListener('beforeunload',e=>{if(jobs.length){e.preventDefault();e.returnValue='';}});
 window.addEventListener('online',()=>{if(failed)retryAll();else void drain();});
 function discoverOrder(homes){
  if(!deferredHomes.size)return homes;
  const byId=new Map(homes.map(home=>[home.id,home]));
  return [...homes.filter(home=>!deferredHomes.has(home.id)),...[...deferredHomes].map(id=>byId.get(id)).filter(Boolean)];
 }
 return {pending,enqueue,choose,discoverOrder,restore,retry:retryAll,state:()=>({pending:jobs.length,running,failed,revision})};
})();
vote=value=>FastSaves.choose(value);
const beforeFastLoad=load;
let listRefresh=null;
load=async function(action='list',extra={}){
 if(['vote','note','top_pick_create','top_pick_remove'].includes(action))return FastSaves.enqueue(action,extra);
 if(FastSaves.pending())return false;
 if(!data||data.demo)return beforeFastLoad(action,extra);
 if(listRefresh)return listRefresh;
 const editing=()=>viewer?.open||document.querySelector('.note-dialog[open]')||document.activeElement?.tagName==='TEXTAREA';
 if(editing())return false;
 const started=FastSaves.state().revision,access=token,person=data.person,button=$('refresh');
 button.disabled=true;button.setAttribute('aria-busy','true');
 listRefresh=(async()=>{
  await Promise.resolve();
  try{
   // Keep the existing deck usable during Google's slow catalogue read.
   const {silent,...request}=extra;let incoming=await rpc('list',request);
   // A read started before a choice must never undo that choice, even if its
   // save has already finished by the time this older read reaches the phone.
   if(access!==token||person!==data?.person||started!==FastSaves.state().revision||FastSaves.pending()||editing())return false;
   if(incoming?.unchanged===true&&incoming.person===person&&incoming.cursor===data.cursor)return true;
   if(incoming?.person!==person||!Array.isArray(incoming.properties))throw Error('Could not refresh your homes.');
   if(incoming.delta){
    const rows=new Map(data.properties.map(p=>[p.id,p]));
    for(const row of incoming.properties)rows.set(row.id,row);
    const merged=incoming.order.map(id=>rows.get(id));
    if(merged.some(p=>!p)||new Set(incoming.order).size!==merged.length){
     delete data.cursor;delete data.buckets;
     throw Error('Your homes will refresh again shortly.');
    }
    const {delta,changed,order,...meta}=incoming;
    incoming={...meta,properties:merged};
   }
   captureView();
   const loaded=new Map(data.properties.filter(p=>!p._summary_only&&p.updated_at).map(p=>[p.id,p]));
   incoming.properties=incoming.properties.map(p=>{
    const prior=loaded.get(p.id);
    if(!p._summary_only||!prior||p.updated_at!==prior.updated_at)return p;
    const {_summary_only,...summary}=p;
    return {...prior,...summary};
   });
   data=incoming;render();$('status').textContent=data.omitted_records?'A few homes couldn’t load. We’ll keep the rest here for you.':'';return true;
  }catch(e){$('status').textContent=e.message;toast(e.message);return false;}
  finally{listRefresh=null;button.removeAttribute('aria-busy');button.disabled=!!FastSaves.pending();}
 })();
 return listRefresh;
};

// Unchanged refreshes keep the existing DOM, scroll, gallery and open sections.
const beforeStableRender=render;let paintedFingerprint='';
render=function(){
 const list=items(),current=list.find(p=>p.id===activeId)||list[0];
 const key=JSON.stringify([filter,viewModes[filter],cardFromList,filter==='reviewed'?voteTab:null,current?.id,
  viewModes[filter]==='list'&&!cardFromList?list.map(p=>[p.id,p.price,p.name,p.photo_url,p.voting,p.own_note]):current,
  data.properties.map(p=>[p.id,p.voting.own,p.voting.mutual,activeProperty(p),p.top_pick]),noteDrafts[current?.id]]);
 if(key===paintedFingerprint&&$('homes').children.length){AppSettings.mount();return;}
 beforeStableRender();paintedFingerprint=key;
};

// One card ahead, in page memory only. Never submits a vote or changes the deck order.
const beforePreparedCard=card;
const DeckPreload=(()=>{
 let ready=null,idle=null,generation=0,scope='',prepared=0,used=0,renderDepth=0;
 const loaded=new WeakSet(),watching=new WeakSet();
 const fingerprint=p=>JSON.stringify([token,data?.person,p,noteDrafts[p.id],galleryPositions[p.id]||0,
  homeTabState.get(p.id)||'Description',descriptionExpanded.get(p.id)||false,data?.previewSettings]);
 const allowed=()=>data&&!data.demo&&filter==='all'&&!document.hidden&&!navigator.connection?.saveData&&!/^(?:slow-)?2g$/.test(navigator.connection?.effectiveType||'');
 const interacting=()=>viewer?.open||document.querySelector('.note-dialog[open]')||document.activeElement?.tagName==='TEXTAREA';
 function cancel(){generation++;if(idle){if(idle.kind==='idle')window.cancelIdleCallback?.(idle.id);else clearTimeout(idle.id);idle=null;}}
 function next(){const list=items(),index=list.findIndex(p=>p.id===activeId);return index>=0?list[index+1]:null;}
 function schedule(){
  // Replacing the pressed dock button emits focusout during render. Keep the
  // prepared current card until take() consumes it, then schedule the next one.
  if(renderDepth)return;
  cancel();const currentScope=token+':'+data?.person;if(currentScope!==scope){ready=null;scope=currentScope;}
  if(!allowed()){ready=null;return;}
  const target=next();if(!target||target._summary_only){ready=null;return;}
  if(ready?.id===target.id&&ready.key===fingerprint(target))return;
  ready=null;
  // Give the visible photo first use of the connection.
  const hero=document.querySelector('#homes .gallery-slide img[src]');
  if(hero&&!hero.complete&&!loaded.has(hero)){
   if(!watching.has(hero)){watching.add(hero);const wake=()=>{loaded.add(hero);schedule();};hero.addEventListener('load',wake,{once:true});hero.addEventListener('error',wake,{once:true});}
   return;
  }
  const expected=generation;
  const prepare=deadline=>{
   idle=null;if(expected!==generation||!allowed()||interacting())return;
   if(navigator.scheduling?.isInputPending?.()||deadline&&!deadline.didTimeout&&deadline.timeRemaining()<8){schedule();return;}
   const p=next();if(!p)return;
   try{
    const node=beforePreparedCard(p);
    // Detached galleries must not change a saved image position before mounting.
    for(const image of node.querySelectorAll('img'))image.fetchPriority='low';
    let cover=null;const urls=galleryPhotos(p),url=urls[Math.min(galleryPositions[p.id]||0,Math.max(0,urls.length-1))];
    if(url){cover=new Image();cover.referrerPolicy='no-referrer';cover.decoding='async';cover.fetchPriority='low';cover.onerror=()=>{if(ready?.node===node)ready=null;};cover.src=url;cover.decode?.().catch(()=>{});}
    ready={id:p.id,key:fingerprint(p),node,cover};prepared++;
   }catch{ready=null;} // A preparation failure falls back to ordinary rendering.
  };
  if(window.requestIdleCallback)idle={kind:'idle',id:window.requestIdleCallback(prepare,{timeout:1500})};
  else idle={kind:'timer',id:setTimeout(()=>prepare(null),120)};
 }
 function take(p){
  if(filter!=='all'||!ready||ready.id!==p.id||ready.key!==fingerprint(p)||ready.node.isConnected)return null;
  if(ready.node.querySelector('.gallery-slide img[hidden]')||ready.cover?.complete&&ready.cover.naturalWidth===0){ready=null;return null;}
  const node=ready.node;ready=null;used++;
  requestAnimationFrame(()=>{for(const gallery of node.querySelectorAll('.swipe-gallery'))gallery.resumeGallery?.();});
  return node;
 }
 document.addEventListener('visibilitychange',()=>document.hidden?cancel():schedule());
 document.addEventListener('close',schedule,true);
 document.addEventListener('focusout',()=>{if(data)schedule();},true);
 return {schedule,take,beginRender:()=>renderDepth++,endRender:()=>{renderDepth=Math.max(0,renderDepth-1);if(!renderDepth)schedule();},state:()=>({readyId:ready?.id||null,prepared,used,cachedCards:ready?1:0})};
})();
card=function(p){return DeckPreload.take(p)||beforePreparedCard(p);};
const beforeDeckRender=render;
render=function(){DeckPreload.beginRender();try{beforeDeckRender();}finally{DeckPreload.endRender();}};

const HomeAlerts=(()=>{
 let button,lastSummary='',dialog=null;
 const supported=()=>!!window.Notification&&'serviceWorker'in navigator&&!!window.PushManager;
 const text=s=>s.added_today+' dream '+(s.added_today===1?'home':'homes')+' added today · '+s.still_to_review+' still to review';
 function activity(){const s=data?.activity;if(!s?.complete||!Number.isInteger(s.added_today)||s.added_today<0)return null;return {...s,still_to_review:data.properties.filter(p=>activeProperty(p)&&!p.voting.own).length};}
 function maybeToast(){if(!data||data.demo||FastSaves.pending()||viewer?.open||document.querySelector('.note-dialog[open]')||document.activeElement?.tagName==='TEXTAREA')return;const s=activity();if(!s)return;const key=data.person+'|'+s.day+'|'+s.added_today;if(key!==lastSummary){lastSummary=key;toast(text(s));}}
 const bytes=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
 const bounded=(promise,ms)=>new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Timed out')),ms);promise.then(value=>{clearTimeout(timer);resolve(value);},error=>{clearTimeout(timer);reject(error);});});
 async function askWorker(registration,type,counts){
  if(!registration.active)throw Error('No active alert worker');const channel=new MessageChannel();
  try{return await bounded(new Promise(resolve=>{channel.port1.onmessage=e=>resolve(e.data);registration.active.postMessage({type,counts},[channel.port2]);}),3000);}finally{channel.port1.close();channel.port2.close();}
 }
 async function workerReady(){
  const registration=await navigator.serviceWorker.register('/sw.js',{updateViaCache:'none'});try{await bounded(registration.update(),8000);}catch{}
  const next=registration.installing||registration.waiting;
  if(next&&next.state!=='activated')await bounded(new Promise((resolve,reject)=>{const check=()=>{if(next.state==='activated'||next.state==='redundant'){next.removeEventListener('statechange',check);next.state==='activated'?resolve():reject(Error('Update changed'));}};next.addEventListener('statechange',check);check();}),8000);
  const status=await askWorker(registration,'onp-alert-status');if(status.version!==2)throw Error('Alert update is not active');return registration;
 }
 async function open(returnToSettings=false){
  if(dialog?.open)return;dialog=el('dialog',undefined,'pwa-dialog home-alert-dialog');dialog.setAttribute('aria-label','Home alerts');const heading=el('h2','Home alerts'),preview=el('p',activity()?text(activity()):'Your new homes and the ones still to review.'),explain=el('p','Choose what to hear about. Alerts can show the home and price on your lock screen.'),state=el('p','Checking this phone…'),toggle=el('button','Enable phone alerts'),test=el('button','Send a test alert'),phone=el('button','Check this phone'),close=el('button','Close');state.setAttribute('role','status');toggle.type=test.type=phone.type=close.type='button';toggle.disabled=true;test.hidden=phone.hidden=true;close.onclick=()=>dialog.close();dialog.append(heading,preview,explain,state,toggle,test,phone,close);document.body.append(dialog);const received=event=>{if(event.data?.type==='onp-push-received')state.textContent='Test alert received. Check your notifications.';};navigator.serviceWorker?.addEventListener('message',received);dialog.addEventListener('close',()=>{navigator.serviceWorker?.removeEventListener('message',received);dialog.remove();dialog=null;if(returnToSettings&&typeof AppSettings!=='undefined')AppSettings.open();button?.focus();});dialog.showModal();
  if(!supported()){state.textContent='This browser can’t receive phone alerts. Try the installed app on your phone.';return;}
  let registration,subscription,cfg;
  const preferences=el('fieldset');preferences.hidden=true;preferences.append(el('legend','Alerts for your account'));dialog.insertBefore(preferences,toggle);
  const update=()=>{toggle.textContent=cfg?.subscribed?'Turn off phone alerts':'Enable phone alerts';toggle.disabled=!cfg?.enabled;test.hidden=phone.hidden=!cfg?.subscribed;state.textContent=!cfg?.enabled?'Phone alerts are being set up. Try again shortly.':cfg.subscribed?'Phone alerts are on for this private link.':'Off for this phone. Turn them on only if you want them.';};
  try{registration=await bounded(workerReady(),15000);subscription=await registration.pushManager.getSubscription();cfg=await rpc('notification_config',subscription?{endpoint:subscription.endpoint}:{});if(cfg.person!==data.person)throw Error('Private view changed');update();if(cfg.preferences)renderPreferences();}catch{state.textContent='Couldn’t change your alerts. Check your connection and try again.';return;}
  function renderPreferences(){
   const choices={};
   for(const [key,label] of [['new_property','Daily home reminders'],['super_like','Partner Top Picks']]){
    const option=el('input'),row=el('label');option.type='checkbox';option.checked=cfg.preferences[key];
    row.append(option,document.createTextNode(' '+label));preferences.append(row,el('br'));choices[key]=option;
    option.onchange=async()=>{
     for(const input of Object.values(choices))input.disabled=true;
     try{const result=await rpc('notification_preferences',Object.fromEntries(Object.entries(choices).map(([id,input])=>[id,input.checked])));
      if(result.person!==cfg.person)throw Error('Private view changed');cfg.preferences=result.preferences;state.textContent='Alert preferences saved.';
     }catch{state.textContent='Couldn’t save your alert preferences. Please try again.';}
     finally{for(const [id,input] of Object.entries(choices)){input.checked=cfg.preferences[id];input.disabled=false;}}
    };
   }
   preferences.hidden=false;
  }
  toggle.onclick=async()=>{
   toggle.disabled=true;test.disabled=true;
   try{if(cfg.subscribed){await rpc('notification_unsubscribe',{endpoint:subscription.endpoint});await subscription.unsubscribe();subscription=null;cfg.subscribed=false;}
    else{const permission=await Notification.requestPermission();if(permission!=='granted'){state.textContent='Notifications weren’t allowed. You can change that in your phone’s browser settings.';return;}subscription=await registration.pushManager.getSubscription()||await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:bytes(cfg.publicKey)});const result=await rpc('notification_subscribe',{subscription:subscription.toJSON()});cfg.subscribed=result.subscribed===true;}
    update();
   }catch{state.textContent='Couldn’t save your alert setting. Please try again.';}finally{toggle.disabled=false;test.disabled=false;}
  };
  test.onclick=async()=>{test.disabled=phone.disabled=true;state.textContent='Sending a test alert…';try{const result=await rpc('notification_test',{endpoint:subscription.endpoint});if(!state.textContent.includes('Test alert received.'))state.textContent=result.sent?'Sent to your browser. If nothing appears, tap Check this phone.':'The test didn’t go through. Please try again.';}catch{state.textContent='Couldn’t send a test alert. Please try again.';}finally{test.disabled=phone.disabled=false;}};
  phone.onclick=async()=>{phone.disabled=test.disabled=true;try{const result=await askWorker(registration,'onp-phone-check',{version:1,...activity()});state.textContent=result.shown?'Look for “Our Next Place · phone check” in your notifications. If it’s missing, check your browser’s phone notification settings. This checks display only; use Send a test alert to check delivery.':'Your browser couldn’t show the phone check. Check its notification settings on this phone.';}catch{state.textContent='The phone check didn’t finish. Close this window and try again.';}finally{phone.disabled=test.disabled=false;}};
 }
 function mount(){if(!data||data.demo)return;if(!button){button=el('button','Home alerts','home-alert-settings');button.type='button';button.onclick=()=>{const returnToSettings=typeof AppSettings!=='undefined'&&AppSettings.isOpen();if(returnToSettings)AppSettings.close();open(returnToSettings);};if(typeof AppSettings!=='undefined')AppSettings.addControl(button,'Home alerts','bell','New homes and phone notifications.');else (document.querySelector('.pwa-install-bar')||document.querySelector('.toolbar')).append(button);}}
 return {mount,maybeToast,text,activity,workerReady};
})();
const beforeHomeAlertLoad=load;
load=async function(action='list',extra={}){const result=await beforeHomeAlertLoad(action,extra);if(result&&action==='list'){HomeAlerts.mount();HomeAlerts.maybeToast();}return result;};

// This queue uses only this person's own Unsure votes. Partner votes, reveal
// flags and mutual status never select, order or trigger a review suggestion.
const OwnReview=(()=>{
 let person='',reviewing=false,queue=[],total=0,dismissed=false,summaryCaptured=false,summaryIds='',summaryPercent=null;
 const eligible=()=>data&&!data.demo?data.properties.filter(p=>activeProperty(p)&&p.voting.own==="Don't Know"):[];
 // Uses only already-revealed results. It never changes who gets prompted,
 // the review list or its order. Coarse mixed-group summaries are hints,
 // not a guarantee that nobody could infer a preference from other context.
 function percentage(homes,viewer){
  if(homes.length<10||new Set(homes.map(p=>p.id)).size!==homes.length||!['DemoUser','DemoPartner'].includes(viewer))return null;
  const partner=viewer==='DemoUser'?'DemoPartner':'DemoUser',valid=['Love',"Don't Know",'Reject'];let loved=0;
  for(const p of homes){const v=p.voting;if(v?.own!=="Don't Know"||v.revealed!==true)return null;const results=v.results;if(results?.[viewer]!=="Don't Know"||!valid.includes(results?.[partner]))return null;if(results[partner]==='Love')loved++;}
  if(loved<3||homes.length-loved<3)return null;
  const rounded=10*Math.round(10*loved/homes.length);return rounded>0&&rounded<100?rounded:null;
 }
 function summary(){
  const homes=eligible(),ids=homes.map(p=>p.id).sort().join('|');
  if(!summaryCaptured){summaryCaptured=true;summaryIds=ids;summaryPercent=percentage(homes,data.person);}
  // Do not recompute a new percentage after changing/removing one vote.
  return ids===summaryIds?summaryPercent:null;
 }
 function prepare(){
  if(!data)return;if(person!==data.person){person=data.person;reviewing=false;queue=[];dismissed=false;summaryCaptured=false;summaryIds='';summaryPercent=null;}
  if(data.properties.some(p=>activeProperty(p)&&!p.voting.own))dismissed=false;
  if(filter!=='all'){reviewing=false;queue=[];}
  if(reviewing){const allowed=new Set(eligible().map(p=>p.id));queue=queue.filter(id=>allowed.has(id));if(!queue.length){reviewing=false;dismissed=true;}}
 }
 function homes(){const byId=new Map(eligible().map(p=>[p.id,p]));return queue.map(id=>byId.get(id)).filter(Boolean);}
 function start(){prepare();queue=eligible().map(p=>p.id);if(!queue.length)return;reviewing=true;dismissed=true;total=queue.length;filter='all';viewModes.all='card';cardFromList=false;activeId=queue[0];viewState.delete('all:card');render();window.scrollTo({top:0,behavior:'instant'});}
 function stop(){reviewing=false;queue=[];dismissed=true;activeId=null;viewState.delete('all:card');render();}
 function consume(id){if(reviewing)queue=queue.filter(value=>value!==id);}
 function paint(){
  document.querySelector('.own-review-banner')?.remove();if(!data||data.demo||filter!=='all')return;
  if(reviewing){const banner=el('div',undefined,'own-review-banner'),copy=el('div');copy.append(el('strong','Homes you were unsure about'),el('span',(total-queue.length+1)+' of '+total));const exit=el('button','Back to new homes');exit.type='button';exit.onclick=stop;banner.append(copy,exit);$('homes').before(banner);return;}
  const empty=$('homes').querySelector('.empty');if(!empty||!eligible().length)return;
  empty.replaceChildren(icon('home'));
  if(!dismissed){const percent=summary();empty.append(el('h2','Fancy another look at your unsure homes?'),el('p',percent===null?'Take another look whenever you fancy. Your votes won’t change unless you change them.':'Your partner loved around '+percent+'% of your 50/50 homes. Your choices stay put unless you change them.'));const actions=el('div',undefined,'own-review-actions'),yes=el('button','Review unsure homes'),no=el('button','Not now');yes.type=no.type='button';yes.onclick=start;no.onclick=()=>{dismissed=true;render();};actions.append(yes,no);empty.append(actions);}
  else{empty.append(el('h2','You’re up to date.'));const link=el('button','Review unsure homes','own-review-link');link.type='button';link.onclick=start;empty.append(link);}
 }
 return {prepare,homes,start,stop,consume,paint,percentage,summary,active:()=>reviewing,state:()=>({reviewing,remaining:queue.length,dismissed})};
})();
const beforeOwnReviewItems=items;
items=()=>filter==='all'&&OwnReview.active()?OwnReview.homes():beforeOwnReviewItems();
const beforeOwnReviewRender=render;
render=function(){OwnReview.prepare();beforeOwnReviewRender();OwnReview.paint();};

// Only a successful authenticated list allows the PWA to remember its chosen link.
const beforeDeviceMemoryLoad=load;
load=async function(action='list',extra={}){
 const result=await beforeDeviceMemoryLoad(action,extra);
 if(result&&action==='list'&&!data?.demo&&['DemoUser','DemoPartner'].includes(data?.person)){
  const home=data.properties.find(p=>p.id===activeId&&activeProperty(p)&&!p.voting?.own);
  const preview=home?{name:home.name,price:home.price,photo:home.photo_url}:null;
  const totals=data.opening?data.totals||null:['all-count','mutual-count','reviewed-count'].map(id=>Number($(id).textContent));
  if(data.opening&&totals)paintOpeningTotals(totals);
  const screen=data.opening?null:openingScreen(totals);
  window.dispatchEvent(new window.CustomEvent('onp-device-authenticated',{detail:{person:data.person,preview,totals,screen}}));
 }
 return result;
};

// Public agent details. Visibility uses confirmed voting from the server record.
// data-contact-method is a future analytics hook only; no tracking is sent or stored.
Object.assign(paths,{
 phone:'M22 16.9v3a2 2 0 0 1-2.2 2A19.8 19.8 0 0 1 3.1 5.2 2 2 0 0 1 5.1 3h3a2 2 0 0 1 2 1.7c.1 1 .4 2 .7 2.9a2 2 0 0 1-.5 2.1L9 11a16 16 0 0 0 4 4l1.3-1.3a2 2 0 0 1 2.1-.5c.9.3 1.9.6 2.9.7a2 2 0 0 1 1.7 2Z',
 mail:'M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm-2 2 10 7L22 6',
 globe:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM3 12h18M12 3c5 5 5 13 0 18-5-5-5-13 0-18Z'
});
const AgentContact=(()=>{
 const object=v=>{try{return typeof v==='string'?JSON.parse(v):v||{};}catch{return {};}};
 function publicUrl(value){
  if(typeof value!=='string'||value.length>1800)return null;
  try{const u=new URL(value);if(u.protocol!=='https:'||u.username||u.password||!u.hostname.includes('.')||/^[\d.]+$/.test(u.hostname)||/^(?:localhost|127\.)|\.(?:local|internal|localhost)$/.test(u.hostname)||u.hostname.includes(':'))return null;return u.href;}catch{return null;}
 }
 function details(record){
  const p=ResearchView.home(record),info=object(p.agent_contact),source=publicUrl(info.source_url);
  if(!source)return {listing:publicUrl(record.source)};
  const rawPhone=typeof info.phone==='string'?info.phone.trim():'';
  const phone=rawPhone.replace(/^\+44\s*\(0\)/,'+44').replace(/[\s().-]/g,'');
  const email=typeof info.email==='string'?info.email.trim():'';
  return {name:typeof info.name==='string'?info.name.trim().slice(0,150):'',source,
   phone:/^(?:0\d{9,10}|\+[1-9]\d{9,14})$/.test(phone)?{text:rawPhone,href:'tel:'+phone}:null,
   email:email.length<=254&&/^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9.-]*[A-Za-z0-9])?\.[A-Za-z]{2,}$/.test(email)?email:null,
   website:publicUrl(info.website),listing:publicUrl(record.source)};
 }
 function eligible(record){
  const v=record.voting;
  return !data?.demo&&['DemoUser','DemoPartner'].includes(data?.person)&&v?.revealed===true&&v.mutual===true&&v.results?.DemoUser==='Love'&&v.results?.DemoPartner==='Love';
 }
 function render(record,c){
  if(!eligible(record))return c;
  const info=details(record),panel=el('details',undefined,'agent-contact');panel.dataset.fold='agent-contact';panel.dataset.propertyId=record.id;
  const heading=el('summary');heading.append(icon('phone'),el('span','Contact the agent'),icon('down'));panel.append(heading);
  const body=el('div',undefined,'agent-contact-content');if(info.name)body.append(el('h3',info.name));
  const actions=el('div',undefined,'agent-contact-actions');
  function action(href,title,value,symbol,method){
   const a=el('a',undefined,'agent-contact-link');a.href=href;a.dataset.contactMethod=method;a.setAttribute('aria-label',title+(info.name?' — '+info.name:''));
   if(method==='website'||method==='listing'){a.target='_blank';a.rel='noopener noreferrer';a.referrerPolicy='no-referrer';}
   const copy=el('span',undefined,'agent-contact-copy');copy.append(el('strong',title));if(value)copy.append(el('small',value));a.append(icon(symbol),copy,icon('external'));actions.append(a);
  }
  if(info.phone)action(info.phone.href,'Call the agent',info.phone.text,'phone','phone');
  if(info.email)action('mailto:'+info.email,'Email the agent',info.email,'mail','email');
  if(info.website)action(info.website,'Agent’s website',new URL(info.website).hostname.replace(/^www\./,''),'globe','website');
  if(info.listing)action(info.listing,'Contact via listing',null,'external','listing');
  body.append(actions);
  if(info.listing&&!info.phone&&!info.email&&!info.website)body.append(el('p','Get in touch with the agent through the original listing.'));
  if(info.source&&info.source!==info.listing){const source=link(info.source,'Where these details came from');source.classList.add('agent-contact-source');body.append(source);}
  if(!actions.children.length)body.append(el('p','The agent’s contact details aren’t available yet.'));
  panel.append(body);c.querySelector('.card-body').append(panel);return c;
 }
 return {details,eligible,render};
})();
const beforeAgentContactCard=card;
card=function(record){return AgentContact.render(record,beforeAgentContactCard(record));};

// Staging-only Top Pick UI. Server receipts remain the source of truth.
Object.assign(paths,{star:'m12 3 2.8 5.7 6.3.9-4.5 4.4 1.1 6.2-5.7-3-5.7 3 1.1-6.2L3 9.6l6.2-.9Z'});
const TopPicks=(()=>{
 const responding=new Set(),seen=new Set(),sending=new Set(),nonces=new Map();
 const incoming=p=>p?.top_pick?.incoming&&!responding.has(p.top_pick.incoming.request_id)?p.top_pick.incoming:null;
 const priority=()=>data&&!data.demo?data.properties.filter(p=>activeProperty(p)&&incoming(p)).sort((a,b)=>b.top_pick.incoming.created_at.localeCompare(a.top_pick.incoming.created_at)):[];
 function next(current,list){return priority().find(p=>p.id!==current)?.id||list[list.findIndex(p=>p.id===current)+1]?.id||null;}
 function afterSave(job){if(job.extra.top_pick_request_id)responding.delete(job.extra.top_pick_request_id);}
 function optimistic(job){if(job.extra.top_pick_request_id)responding.add(job.extra.top_pick_request_id);}
 function count(){if(data&&!data.demo&&!data.opening){const ids=new Set([...priority(),...data.properties.filter(p=>activeProperty(p)&&!p.voting.own)].map(p=>p.id));$('all-count').textContent=ids.size;}}
 async function action(p,kind,button,message){
  if(FastSaves.pending()||sending.has(p.id))return;
  sending.add(p.id);button.disabled=true;message.textContent='Saving…';
  const request={id:p.id};
  if(kind==='top_pick_create'){
   // Keep a nonce after an uncertain network failure; retries use the same one.
   if(!nonces.has(p.id))nonces.set(p.id,crypto.randomUUID().replace(/-/g,''));
   request.client_nonce=nonces.get(p.id);
  }else request.request_id=p.top_pick.own.request_id;
  try{
   const saved=await FastSaves.enqueue(kind,request);
   if(!saved){nonces.delete(p.id);message.textContent='Couldn’t save that Top Pick. Sync Ratings and try again.';return;}
   nonces.delete(p.id);message.textContent=kind==='top_pick_create'?'Top Pick saved.':'Top Pick removed.';
   toast(message.textContent);
  }finally{sending.delete(p.id);button.disabled=false;}
 }
 function cardPanel(p,c){
  c.querySelector('.top-pick-panel')?.remove();
  if(data?.demo)return c;
  const info=p.top_pick,request=incoming(p),own=info?.own;
  if(!request&&!info?.eligible)return c;
  const panel=el('section',undefined,'top-pick-panel');panel.setAttribute('aria-label',request?"Your partner's Top Pick":'Top Pick');
  const heading=el('h3');heading.append(icon('star'),el('span',request?"Your partner's Top Pick":own?.active?'Your Top Pick':'Really keen on this one?'));
  panel.append(heading,el('p',request?(request.previously_voted?"They'd really like you to have another look.":'They really like this one.'):
   own?.active?(own.state==='pending'?'You’ve asked your partner to take another look.':'Your partner has had another look.'):
   "Make it a Top Pick so your partner knows you'd like them to take another look."));
  if(request){c.classList.add('incoming-top-pick');c.dataset.topPickRequest=request.request_id;}
  if(info?.eligible){
   const actions=el('div',undefined,'top-pick-actions'),message=el('small',undefined,'top-pick-status');message.setAttribute('role','status');
   function button(label,kind,cls){const b=el('button',undefined,cls);b.type='button';b.append(icon('star'),el('span',label));b.disabled=!!FastSaves.pending();b.onclick=()=>void action(p,kind,b,message);actions.append(b);return b;}
   if(own?.active){
    const remove=button('Remove Top Pick','top_pick_remove','top-pick-remove');remove.setAttribute('aria-label','Remove Top Pick');
    if(own.state!=='pending'&&info.can_send)button('Send another nudge','top_pick_create','top-pick-send');
   }else if(info.can_send)button('Make it a Top Pick','top_pick_create','top-pick-send');
   if(!info.can_send&&own&&own.state!=='pending')message.textContent='Another nudge from '+new Date(own.cooldown_until).toLocaleDateString('en-GB',{day:'numeric',month:'short'})+'.';
   panel.append(actions,message);
  }
  c.querySelector('.photo')?.after(panel);return c;
 }
 function paint(){
  count();const card=document.querySelector('#homes .incoming-top-pick');
  if(card&&!seen.has(card.dataset.topPickRequest)){seen.add(card.dataset.topPickRequest);card.classList.add('top-pick-enter');}
 }
 document.addEventListener('click',e=>{
  if(e.target.closest('.tab[data-filter="all"],.brand')&&priority().length){viewState.delete('all:card');viewState.delete('all:detail');}
 },true);
 // Background updates never replace an open note. A deliberate page refresh
 // warns about remaining edits rather than silently dropping private text.
 window.addEventListener('beforeunload',e=>{
  if(data&&Object.entries(noteDrafts).some(([id,text])=>text!==(data.properties.find(p=>p.id===id)?.own_note||''))){e.preventDefault();e.returnValue='';}
 });
 return {incoming,priority,next,optimistic,afterSave,count,cardPanel,paint};
})();
const beforeTopPickItems=items;
items=function(){const base=beforeTopPickItems();if(filter!=='all'||data?.demo)return base;const picks=TopPicks.priority(),ids=new Set(picks.map(p=>p.id));return [...picks,...FastSaves.discoverOrder(base.filter(p=>!ids.has(p.id)))];};
const beforeTopPickCard=card;
card=p=>TopPicks.cardPanel(p,beforeTopPickCard(p));
const beforeTopPickList=propertyList;
propertyList=function(list){const node=beforeTopPickList(list);[...node.querySelectorAll('.property-list-row')].forEach((row,i)=>{const p=list[i];if(TopPicks.incoming(p)||p.top_pick?.own?.active){const badge=el('span',undefined,'top-pick-list-badge');badge.append(icon('star'),el('span',TopPicks.incoming(p)?"Partner’s Top Pick":'Top Pick'));row.querySelector('.list-copy')?.append(badge);}});return node;};
const beforeTopPickRender=render;
render=function(){beforeTopPickRender();TopPicks.paint();};

// Display the same sourced public-record fields on every home, without turning
// area context or planning permission into a guarantee about the house.
const publicRecordsBaseCard=card;
card=function(record){
 const p={...record,...(parseObject(record.remote_context).consumer_v1||{})},c=publicRecordsBaseCard(record);
 const checks=ResearchView.checks(p),research=c.querySelector('.factual-panels'),extra=c.querySelector('.extra-information'),grid=extra?.querySelector('.extra-facts');
 if(!research||!grid)return c;
 const direct=[...research.querySelectorAll(':scope>details')];
 const section=(labels,title)=>{
  let d=direct.find(d=>labels.includes(d.querySelector('summary')?.textContent));
  if(!d){d=el('details',undefined,'factual-topic');d.dataset.fold='fact-'+title;d.append(el('summary',title),el('div',undefined,'factual-content'));research.append(d);}
  d.querySelector('summary').textContent=title;return d;
 };
 grid.querySelectorAll('[data-report-presence]').forEach(n=>n.remove());
 const mapped=checks.filter(ch=>/flood/i.test(ch.title)&&['Very low','Low','Medium','High'].includes(ch.values?.risk_band));
 const floodChecks=checks.filter(ch=>/flood/i.test(ch.title)&&ch.text&&ch.url);
 if(mapped.length){
  const d=section(['Flooding'],'Flooding'),inside=d.querySelector('.factual-content');inside.replaceChildren();
  const current=floodChecks.filter(ch=>['Surface-water flood risk','River and sea flood risk','Flood risk around the postcode'].includes(ch.title)||ch.status==='address_matched'||ch.values?.flood_exposure===true);
  for(const check of current){inside.append(el('h4',check.title),el('p',check.text),link(check.url,check.label||'See the source'));}
  for(const [pattern,label] of [[/river|sea/i,'Rivers / sea'],[/surface/i,'Surface water']]){
   const check=mapped.find(ch=>pattern.test(ch.title));if(!check)continue;
   const band=check.values.risk_band,tile=factTile(label,band,'flood',check.values.address_matched?'This home':'Nearby');
   colourBubble(tile,band==='High'?'bad':band==='Medium'?'watch':'good');tile.dataset.publicRecord='flood';tile.setAttribute('role','button');tile.tabIndex=0;
   const show=()=>{d.open=true;d.scrollIntoView({behavior:'smooth',block:'start'});};tile.onclick=show;tile.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();show();}};grid.append(tile);
  }
  if(mapped.some(ch=>ch.values.risk_band==='High')){
   let pills=c.querySelector('.criteria-conflicts');if(!pills){pills=el('div',undefined,'criteria-conflicts');c.querySelector('.home-links')?.after(pills);}if(!/Higher flood risk nearby/.test(pills.textContent))pills.append(pill('Higher flood risk nearby','caution','flood'));
  }
 }else{
  // Older sourced findings remain readable even without the new map fields.
  const existing=direct.find(d=>d.querySelector('summary')?.textContent==='Flooding');
  if(existing&&floodChecks.length){const inside=existing.querySelector('.factual-content');inside.replaceChildren();for(const ch of floodChecks)inside.append(el('h4',ch.title),el('p',ch.text),link(ch.url,ch.label||'See the source'));}
 }
 const plan=checks.find(ch=>ch.title==='Planning applications nearby'&&Number.isFinite(ch.values?.applications_found));
 if(plan){
  const d=section(['Building work nearby','Planning nearby'],'Planning nearby'),inside=d.querySelector('.factual-content');inside.replaceChildren(el('p',plan.text));
  for(const row of plan.values.sample||[]){const item=el('div',undefined,'planning-example');item.append(el('p',row.description||row.address||'Planning application'),el('small',[row.app_state,row.start_date].filter(Boolean).join(' · ')),link(row.url,'View the application'));inside.append(item);}
  inside.append(link(plan.url,'See planning records'));
  const n=plan.values.applications_found,tile=factTile('Plans nearby',String(n),'build',plan.values.complete?'Within about 500 m':'Partial search');
  if(n>0)colourBubble(tile,'watch');tile.dataset.publicRecord='planning';grid.append(tile);
  tile.setAttribute('role','button');tile.tabIndex=0;const show=()=>{d.open=true;d.scrollIntoView({behavior:'smooth',block:'start'});};tile.onclick=show;tile.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();show();}};
 }
 if(/^(?:EPC(?: rating)?\s*[:\-]?\s*)?[A-G](?=\b|\d)/i.test(String(p.epc||''))){
  for(const item of c.querySelectorAll('.criteria-conflicts .pill,.pending-chip'))if(/^(?:EPC not found|This home’s EPC)$/.test(item.textContent.trim()))item.remove();
 }
 const pending=c.querySelector('.pending-bubbles');if(pending&&!pending.querySelector('.pending-chip'))pending.remove();
 if(!grid.children.length)extra.remove();
 return c;
};

// Session-only progressive startup. Never persists catalogue, votes or notes.
const ProgressiveStartup=(()=>{
 const details=new Map();
 const editing=()=>viewer?.open||document.querySelector('.note-dialog[open]')||document.activeElement?.tagName==='TEXTAREA';

 async function hydrate(id){
  const p=data?.properties.find(p=>p.id===id);if(!p?._summary_only)return true;if(details.has(id))return details.get(id);
  const access=token,person=data.person,revision=FastSaves.state().revision;
  const task=(async()=>{try{
   const response=await rpc('list',{detail_id:id});if(access!==token||person!==data?.person||response.person!==person||response.properties?.length!==1||response.properties[0].id!==id)throw Error('Could not open this home.');
   const index=data.properties.findIndex(p=>p.id===id);if(index<0)return false;const current=data.properties[index];let home=response.properties[0];
   if(FastSaves.pending()||revision!==FastSaves.state().revision)home={...home,voting:current.voting,own_note:current.own_note,top_pick:current.top_pick};
   data.properties[index]=home;if(activeId===id&&!editing()){captureView();render();}return true;
  }catch(e){if(activeId===id){$('status').textContent='This home is taking a moment. Please try again.';const button=document.querySelector('.startup-retry');if(button)button.hidden=false;}return false;}finally{details.delete(id);}})();
  details.set(id,task);return task;
 }
 function loadingCard(p){const c=el('article',undefined,'card startup-loading');c.setAttribute('aria-busy','true');const cover=el('div',undefined,'photo');if(/^https:\/\//.test(p.photo_url||'')){const image=el('img');image.src=p.photo_url;image.alt=p.name;image.referrerPolicy='no-referrer';image.decoding='async';cover.append(image);}c.append(cover);const body=el('div',undefined,'card-body');body.append(el('h2','£'+Number(p.price).toLocaleString('en-GB')),el('p',p.name,'location'),el('p','Opening this home…'));const retry=el('button','Try again','startup-retry');retry.type='button';retry.hidden=true;retry.onclick=()=>void hydrate(p.id);body.append(retry);c.append(body);return c;}
 return {hydrate,loadingCard};
})();
const beforeStartupRpc=rpc;
rpc=(action,extra={})=>beforeStartupRpc(action,action==='list'&&extra.detail_id===undefined?{...extra,bootstrap:true,sync:true,...(data?.cursor?{cursor:data.cursor,buckets:data.buckets}:{}),...(!data&&!notificationHome?{opening:true}:{})}:extra);
const beforeStartupCard=card;
card=p=>p._summary_only?ProgressiveStartup.loadingCard(p):beforeStartupCard(p);
const beforeStartupVote=vote;
vote=value=>{if(data?.properties.find(p=>p.id===activeId)?._summary_only){void ProgressiveStartup.hydrate(activeId);return;}return beforeStartupVote(value);};
const beforeStartupRender=render;
render=function(){beforeStartupRender();const p=data?.properties.find(p=>p.id===activeId);if(p?._summary_only){document.querySelectorAll('.vote').forEach(b=>b.disabled=true);void ProgressiveStartup.hydrate(p.id);}};
const beforeStartupLoad=load;
let notificationHome=new URLSearchParams(window.location.search||'').get('home');
if(!/^[A-Za-z0-9_-]{1,64}$/.test(notificationHome||''))notificationHome=null;
function openNotificationHome(){
 if(!notificationHome||!data||data.demo)return;
 const home=data.properties.find(p=>p.id===notificationHome);
 if(!home&&data.opening)return;

 notificationHome=null;
 try{const url=new URL(window.location.href);url.searchParams.delete('home');window.history.replaceState(window.history.state,'',url);}catch{}
 if(!home||!activeProperty(home)&&!home.voting.own){toast('This home is no longer available.');return;}
 captureView();
 filter=home.voting.mutual?'mutual':home.voting.own?'reviewed':'all';
 if(filter==='reviewed')voteTab=home.voting.own;
 if(filter==='all'&&OwnReview.active())OwnReview.stop();
 openListProperty(home.id);
}
let restTimer;
let restAttempts=0;
function scheduleRest(){
 if(restTimer||!data?.opening||restAttempts>=4)return;
 restTimer=setTimeout(async()=>{
  restTimer=null;
  if(!data?.opening)return;
  restAttempts++;
  await load('list',{silent:true});
  if(data?.opening)scheduleRest();
 },restAttempts?Math.min(30000,2000*2**restAttempts):50);
}
load=async function(action='list',extra={}){
 const result=await beforeStartupLoad(action,extra);
 if(result&&action==='list'){
  if(data?.opening){$('status').textContent='Loading the rest of your homes…';scheduleRest();}
  else openNotificationHome();
 }
 return result;
};

document.addEventListener('close',()=>setTimeout(()=>{const p=data?.properties.find(p=>p.id===activeId);if(document.querySelector('#homes .startup-loading')&&p&&!p._summary_only&&!viewer?.open&&!document.querySelector('.note-dialog[open]')){captureView();render();}},0),true);

$('brand-icon').append(icon('home'));$('refresh').append(icon('refresh'));
document.querySelectorAll('.tab').forEach(b=>b.onclick=()=>{if(busy)return;filter=b.dataset.filter;activeId=null;cardFromList=false;if(data)render();});
$('refresh').onclick=()=>load();
$('view-list').onclick=()=>{viewModes[filter]='list';cardFromList=false;if(data)render();};$('view-card').onclick=()=>{viewModes[filter]='card';cardFromList=false;if(data)render();};$('back-list').onclick=()=>{
 const route=window.history.state?.onpDetail;
 if(route?.propertyId===activeId&&route.filter===filter)window.history.back();
 else returnToPropertyList();
};
document.querySelector('.brand').onclick=e=>{e.preventDefault();filter='all';activeId=null;cardFromList=false;if(data)render();};
const beforeMaintenanceRpc=rpc;
function clearRevokedView(){
 viewer?.close();
 document.querySelectorAll('dialog[open]').forEach(dialog=>dialog.close());
 data=null;
 activeId=null;
 $('homes').replaceChildren();
 $('identity').textContent='';
 $('avatar').textContent='';
 for(const id of ['all-count','mutual-count','reviewed-count']) $(id).textContent='—';
 window.dispatchEvent(new Event('onp-opening-denied'));
}
rpc=async function(action,extra){
 try{
  const result=await beforeMaintenanceRpc(action,extra);
  const page=$('maintenance-page');
  if(action==='list'&&!page.hidden){
   page.hidden=true;
   document.querySelector('.topbar').hidden=false;
   document.querySelector('body > main').hidden=false;
  }
  return result;
 }
 catch(error){
  if(error?.status===401||error?.status===403||/Access denied/i.test(String(error?.message||'')))clearRevokedView();
  if(String(error?.message||error).includes('ONP_MAINTENANCE')){
   error.retryable=true;
   const page=$('maintenance-page');
   if(page.hidden){
    viewer?.close();
    document.querySelectorAll('dialog[open]').forEach(dialog=>dialog.close());
    document.querySelector('.topbar').hidden=true;
    document.querySelector('body > main').hidden=true;
    page.hidden=false;
    page.focus();
   }
  }
  throw error;
 }
};
const maintenanceCheck=$('maintenance-check');
maintenanceCheck.hidden=false;
maintenanceCheck.onclick=async()=>{
 maintenanceCheck.disabled=true;
 try{
  await rpc('list',{bootstrap:true});
  if(!data)await load('list');
 }catch{
  $('maintenance-check-status').textContent='We’re still getting things ready. Please try again in a moment.';
 }finally{maintenanceCheck.disabled=false;}
};
function paintOpeningTotals(totals){
 if(Array.isArray(totals)&&totals.length===3&&totals.every(n=>Number.isSafeInteger(n)&&n>=0))
  ['all-count','mutual-count','reviewed-count'].forEach((id,i)=>$(id).textContent=String(totals[i]));
}
function openingScreen(totals){
 const keep=new Map();
 const groups=[
  data.properties.filter(p=>activeProperty(p)&&(!p.voting.own||p.top_pick?.incoming)),
  data.properties.filter(p=>p.voting.mutual),
  ...['Love',"Don't Know",'Reject'].map(choice=>data.properties.filter(p=>p.voting.own===choice))
 ];
 const current=data.properties.find(p=>p.id===activeId);
 if(current)keep.set(current.id,current);
 for(const group of groups)for(const p of group.slice(0,12)){
  if(keep.has(p.id))continue;
  if(!p._summary_only&&keep.size<6)keep.set(p.id,p);
  else{
   const {id,name,price,bedrooms,type,score,voting,top_pick,active,availability,listing_status,photo_url,photo_rights,photo_source,updated_at,added_at}=p;
   keep.set(id,{id,name,price,bedrooms,type,score,voting,top_pick,active,availability,listing_status,photo_url,photo_rights,photo_source,updated_at,added_at,_summary_only:true});
  }
 }
 return {person:data.person,decisionAccount:data.decisionAccount,decisionSearch:data.decisionSearch,properties:[...keep.values()],activeId,filter,voteTab,cardFromList,totals};
}
async function start(hash){
 token=new URLSearchParams(hash.replace(/^#/, '')).get('access')||'';
 if(!token){$('status').textContent='Open your personal private access link.';return;}
 const access=token;
 const screen=await window.onpRestoreScreen?.(access);
 if(token!==access)return;
 if(screen&&['DemoUser','DemoPartner'].includes(screen.person)&&Array.isArray(screen.properties)&&screen.properties.length){
  data={person:screen.person,decisionAccount:screen.decisionAccount,decisionSearch:screen.decisionSearch,properties:screen.properties,opening:true,cachedOpening:true};
  if(!notificationHome){
   filter=['all','mutual','reviewed'].includes(screen.filter)?screen.filter:'all';
   activeId=screen.activeId;voteTab=screen.voteTab||voteTab;cardFromList=!!screen.cardFromList;
  }else if(data.properties.some(p=>p.id===notificationHome))openNotificationHome();
  $('identity').textContent=data.person;
  paintOpeningTotals(screen.totals);
  document.getElementById('opening-preview')?.remove();
  render();
  $('status').textContent='';
  scheduleRest();
 }else void load();
 setInterval(()=>{if(!document.hidden&&document.activeElement?.tagName!=='TEXTAREA')void load('list',{silent:true});},60000);
 window.addEventListener('online',()=>{if(!document.hidden)void rpc('list',{opening:true}).catch(()=>{});});
}
// Account startup is deliberately disabled in the standalone public demo.

window.addEventListener("onp-decisions-loaded",()=>{const identity=window.onpDecisionIdentity?.(data?.person);if(data&&identity){data.decisionAccount=identity.account;data.decisionSearch=identity.search;}void FastSaves.restore().catch(()=>{});});
// Updated presentation only; saved research remains untouched.
const roadContextBaseCard=card;
card=function(record){
 const p={...record,...(parseObject(record.remote_context).consumer_v1||{})},c=roadContextBaseCard(record);
 c.querySelectorAll('.flood-facts,[data-public-record="flood"]').forEach(n=>n.remove());
 c.querySelectorAll('.quick-fact').forEach(n=>{if(/^(?:Rivers \/ sea|Surface water|Flooding)$/.test(n.querySelector('span')?.textContent||''))n.remove();});
 c.querySelectorAll('details').forEach(n=>{if(/flood/i.test(n.querySelector(':scope>summary')?.textContent||''))n.remove();});
 c.querySelectorAll('.pill,.pending-chip').forEach(n=>{if(/flood|^(?:EPC not found|EPC check|This home’s EPC|Building work nearby|Local news)$/i.test(n.textContent.trim()))n.remove();});
 c.querySelectorAll('.pending-bubbles,.criteria-conflicts').forEach(n=>{if(!n.children.length)n.remove();});
 const avg=p.council_road_average;
 if(!p.council_charge&&avg&&Number.isFinite(avg.annual)&&avg.annual>0&&avg.sample_size>=2){
  const facts=c.querySelector('.quick-look .quick-facts')||c.querySelector('.quick-facts');
  let tile=[...c.querySelectorAll('.quick-fact')].find(n=>n.querySelector('span')?.textContent==='Council tax');
  if(!tile&&facts){tile=factTile('Council tax','≈£'+Math.round(avg.annual).toLocaleString('en-GB')+'/year','price','Road average');facts.append(tile);}
  else if(tile){tile.querySelector('strong').textContent='≈£'+Math.round(avg.annual).toLocaleString('en-GB')+'/year';let scope=tile.querySelector('small');if(!scope){scope=el('small');tile.querySelector('div').append(scope);}scope.textContent='Road average';}
  const research=c.querySelector('.factual-panels');if(research){let d=[...research.querySelectorAll(':scope>details')].find(n=>n.querySelector('summary')?.textContent==='Council tax');if(!d){d=el('details',undefined,'factual-topic');d.append(el('summary','Council tax'));research.append(d);}const old=d.querySelector('.factual-content');old?.remove();const content=el('div',undefined,'factual-content');content.append(el('p','Homes on '+avg.road+' average £'+Math.round(avg.annual).toLocaleString('en-GB')+' a year.'),el('p','Based on '+avg.sample_size+' matched homes · '+avg.year+' · £'+Math.round(avg.minimum).toLocaleString('en-GB')+'–£'+Math.round(avg.maximum).toLocaleString('en-GB')+' a year.'),link(avg.source,'See council tax records'));d.append(content);}
 }
 c.querySelectorAll('.extra-information').forEach(n=>{if(!n.querySelector('.quick-fact'))n.remove();});
 return c;
};

const DEMO_HOMES=[{"id":"DEMO1","score":{"remote":null,"coverage":0},"own_note":"","voting":{"own":null,"revealed":false},"save_version":0,"top_pick":{"own":null,"incoming":null},"name":"Azalea Close, Burbage, Hinckley","type":"bungalow","price":250000,"price_qualifier":"Offers in excess of","bedrooms":3,"epc":"","parking":"Off-street parking explicitly advertised; Ample Off Road Parking","council_tax":"","downstairs_wc":"","second_toilet":"","availability":"Advertised for sale; checked 2026-11-12T01:57:05.314475Z","active":true,"listing_status":"available","photo_rights":"User-stated image licensing; source access rules still apply","photo_source":"https://www.onthemarket.com/details/19127108/","research_date":"2026-11-12","source":"https://www.onthemarket.com/details/19127108/","photo_url":"https://media.onthemarket.com/properties/19127108/1653886192/image-0-1024x1024.jpg","gallery":["https://media.onthemarket.com/properties/19127108/1653886192/image-0-1024x1024.jpg","https://media.onthemarket.com/properties/19127108/1653886192/image-1-1024x1024.jpg","https://media.onthemarket.com/properties/19127108/1653886192/image-2-1024x1024.jpg","https://media.onthemarket.com/properties/19127108/1653886192/image-3-1024x1024.jpg","https://media.onthemarket.com/properties/19127108/1653886192/image-4-1024x1024.jpg","https://media.onthemarket.com/properties/19127108/1653886192/image-5-1024x1024.jpg","https://media.onthemarket.com/properties/19127108/1653886192/image-6-1024x1024.jpg","https://media.onthemarket.com/properties/19127108/1653886192/image-7-1024x1024.jpg","https://media.onthemarket.com/properties/19127108/1653886192/image-8-1024x1024.jpg","https://media.onthemarket.com/properties/19127108/1653886192/image-9-1024x1024.jpg","https://media.onthemarket.com/properties/19127108/1653886192/image-10-1024x1024.jpg","https://media.onthemarket.com/properties/19127108/1653886192/image-11-1024x1024.jpg","https://media.onthemarket.com/properties/19127108/1653886192/image-12-1024x1024.jpg","https://media.onthemarket.com/properties/19127108/1653886192/image-13-1024x1024.jpg","https://media.onthemarket.com/properties/19127108/1653886192/image-14-1024x1024.jpg"],"documents":[{"label":"CAM02833 G0-PR0693-BUILD01-FLOOR00.png","url":"https://media.onthemarket.com/properties/19127108/1653886192/floor-plan-0-1024x1024.png"},{"label":"Azalea Close, Burbage, Hinckley","url":"https://alto-live.s3.amazonaws.com/jTlvkEd1S5HmjZkpILUhKAzZ01E/5ByP2NbadKkfyWAIKAuup3cltac/Brochure/[0]/PGD2Kk9TT0SL3FRBmEsOXA.pdf"},{"label":"Listing EPC / plan — not independently matched","url":"https://media.onthemarket.com/properties/19127108/1653886192/epc-graph-0-1024x1024.png"}],"local_checks":{"checks":[{"title":"Broadband coverage in the local area","text":"Superfast: 100% of local homes. Gigabit: 100%. This is postcode coverage, not a confirmed service for this house. Gigabit does not necessarily mean full fibre.","url":"https://www.ofcom.org.uk/phones-and-broadband/coverage-and-speeds/connected-nations-update-spring-2026","label":"See the source","status":"area_context","scope":"residential postcode","checked_at":"2026-11-12T02:05:13.154054+00:00","dataset_date":"2026-01","coverage_postcode":"LE102SQ","location_precision":"postcode","location_label":"LE10 2SQ","location_source":"https://api.postcodes.io/postcodes/LE102SQ"},{"title":"Mobile coverage in the local area","text":"Across HINCKLEY AND BOSWORTH, all four networks predict 4G coverage at 80.1% of premises indoors and 99.17% outdoors. This is council-area coverage, not a signal check at this house or a prediction for your chosen network.","url":"https://www.ofcom.org.uk/phones-and-broadband/coverage-and-speeds/connected-nations-update-spring-2026","label":"See the source","status":"area_context","scope":"local authority","checked_at":"2026-11-12T02:05:13.154054+00:00","dataset_date":"2026-01","location_precision":"postcode","location_label":"LE10 2SQ","location_source":"https://api.postcodes.io/postcodes/LE102SQ"},{"title":"Full fibre in the wider area","text":"Full fibre is available to 77.9% of homes across HINCKLEY AND BOSWORTH. The postcode dataset does not publish full-fibre availability, so this wider figure does not confirm it at this house.","url":"https://www.ofcom.org.uk/phones-and-broadband/coverage-and-speeds/connected-nations-update-spring-2026","label":"See the source","status":"area_context","scope":"local authority","checked_at":"2026-11-12T02:05:13.154054+00:00","dataset_date":"2026-01","location_precision":"postcode","location_label":"LE10 2SQ","location_source":"https://api.postcodes.io/postcodes/LE102SQ"},{"title":"Crime in the local area","text":"1,251 recorded offences and 188 antisocial-behaviour reports across 12 returned months (2025-10 to 2026-09), within one mile of the postcode centre at LE10 2SQ. Locations are approximate. These counts are not adjusted for population and are not a safety rating.","url":"https://data.police.uk/docs/method/crime-street/","label":"See the source","status":"area_context","scope":"one mile around postcode centre","checked_at":"2026-11-12T02:05:13.154054+00:00","months":[{"month":"2026-09","offences":88,"asb":13,"categories":{"burglary":6,"criminal-damage-arson":6,"drugs":4,"other-theft":5,"public-order":10,"robbery":1,"shoplifting":15,"vehicle-crime":4,"violent-crime":36,"other-crime":1}},{"month":"2026-08","offences":106,"asb":22,"categories":{"bicycle-theft":1,"burglary":3,"criminal-damage-arson":12,"drugs":6,"other-theft":12,"possession-of-weapons":2,"public-order":12,"robbery":1,"shoplifting":12,"theft-from-the-person":1,"vehicle-crime":7,"violent-crime":35,"other-crime":2}},{"month":"2026-07","offences":109,"asb":15,"categories":{"burglary":8,"criminal-damage-arson":13,"drugs":3,"other-theft":8,"public-order":10,"robbery":2,"shoplifting":6,"vehicle-crime":7,"violent-crime":50,"other-crime":2}},{"month":"2026-06","offences":101,"asb":12,"categories":{"burglary":7,"criminal-damage-arson":8,"drugs":5,"other-theft":9,"public-order":12,"shoplifting":8,"vehicle-crime":7,"violent-crime":43,"other-crime":2}},{"month":"2026-05","offences":109,"asb":24,"categories":{"burglary":4,"criminal-damage-arson":18,"drugs":10,"other-theft":6,"possession-of-weapons":1,"public-order":8,"shoplifting":4,"theft-from-the-person":1,"vehicle-crime":3,"violent-crime":51,"other-crime":3}},{"month":"2026-04","offences":78,"asb":16,"categories":{"bicycle-theft":3,"burglary":9,"criminal-damage-arson":6,"drugs":1,"other-theft":5,"public-order":7,"robbery":2,"shoplifting":6,"vehicle-crime":3,"violent-crime":35,"other-crime":1}},{"month":"2026-03","offences":111,"asb":8,"categories":{"burglary":8,"criminal-damage-arson":12,"drugs":9,"other-theft":8,"possession-of-weapons":5,"public-order":2,"robbery":1,"shoplifting":13,"theft-from-the-person":1,"vehicle-crime":6,"violent-crime":41,"other-crime":5}},{"month":"2026-02","offences":100,"asb":10,"categories":{"bicycle-theft":1,"burglary":10,"criminal-damage-arson":16,"other-theft":6,"public-order":6,"shoplifting":14,"theft-from-the-person":1,"vehicle-crime":8,"violent-crime":37,"other-crime":1}},{"month":"2026-01","offences":107,"asb":14,"categories":{"bicycle-theft":2,"burglary":12,"criminal-damage-arson":23,"drugs":3,"other-theft":6,"public-order":7,"shoplifting":7,"theft-from-the-person":1,"vehicle-crime":2,"violent-crime":43,"other-crime":1}},{"month":"2025-12","offences":97,"asb":16,"categories":{"bicycle-theft":3,"burglary":12,"criminal-damage-arson":9,"drugs":3,"other-theft":9,"possession-of-weapons":1,"public-order":10,"robbery":1,"shoplifting":3,"vehicle-crime":8,"violent-crime":36,"other-crime":2}},{"month":"2025-11","offences":123,"asb":22,"categories":{"bicycle-theft":1,"burglary":14,"criminal-damage-arson":5,"drugs":4,"other-theft":11,"public-order":8,"robbery":2,"shoplifting":7,"theft-from-the-person":2,"vehicle-crime":19,"violent-crime":47,"other-crime":3}},{"month":"2025-10","offences":122,"asb":16,"categories":{"burglary":8,"criminal-damage-arson":9,"drugs":4,"other-theft":12,"possession-of-weapons":1,"public-order":10,"robbery":2,"shoplifting":8,"theft-from-the-person":4,"vehicle-crime":4,"violent-crime":60}}],"location_basis":"postcode centre","research_postcode":"LE102SQ","research_centre":[52.52689,-1.36765],"location_precision":"postcode","location_label":"LE10 2SQ","location_source":"https://api.postcodes.io/postcodes/LE102SQ"}]},"amenities":[{"osm_id":"1567079309","kind":"convenience","name":"Premier Stores","distance_m":612,"basis":"postcode reference point","source":"https://www.openstreetmap.org/copyright","dataset_date":"2026-10-27"}],"mapped_railway_estimate":{"verified":false,"estimate":true,"basis":"street","geometry_only":true,"includes_stations":false,"distance_min_m":820,"distance_max_m":1030,"source":"https://www.openstreetmap.org/copyright","measured_at":"2026-10-27T08:35:29.909084+00:00","method":"Whole mapped street sampled every 10m, plus the existing 55m allowance; extract boundary limits applied."},"main_road_info":{"name":"Rugby Road","fclass":"secondary","source":"https://www.openstreetmap.org/copyright"},"crime_breakdown":{"recorded_offences":1251,"asb":188,"categories":{"burglary":101,"criminal-damage-arson":137,"drugs":52,"other-theft":97,"public-order":102,"robbery":12,"shoplifting":103,"vehicle-crime":78,"violent-crime":514,"other-crime":23,"bicycle-theft":11,"possession-of-weapons":10,"theft-from-the-person":11},"months":["2026-09","2026-08","2026-07","2026-06","2026-05","2026-04","2026-03","2026-02","2026-01","2025-12","2025-11","2025-10"],"radius_miles":1,"source":"https://data.police.uk/docs/method/crime-street/","location_basis":"postcode centre"},"proximity":{"road":{"verified":false,"estimate":true,"basis":"street","geometry_only":true,"includes_stations":false,"distance_min_m":30,"distance_max_m":260,"source":"https://www.openstreetmap.org/copyright","measured_at":"2026-10-27T08:35:29.909084+00:00","method":"Whole mapped street sampled every 10m, plus the existing 55m allowance; extract boundary limits applied."},"rail":{"verified":false,"estimate":true,"basis":"street","geometry_only":true,"includes_stations":false,"distance_min_m":820,"distance_max_m":1030,"source":"https://www.openstreetmap.org/copyright","measured_at":"2026-10-27T08:35:29.909084+00:00","method":"Whole mapped street sampled every 10m, plus the existing 55m allowance; extract boundary limits applied."}},"agent_description":"A 3-bedroom bungalow in Burbage,  Hinckley. Browse the photos and floor plan, or open the original listing for the full details.","description_source":"https://www.onthemarket.com/details/19127108/"},{"id":"DEMO2","score":{"remote":null,"coverage":0},"own_note":"","voting":{"own":null,"revealed":false},"save_version":0,"top_pick":{"own":null,"incoming":null},"name":"Southey Crescent, Maltby, Rotherham","type":"semi-detached","price":150000,"price_qualifier":"Asking price","bedrooms":3,"epc":"","parking":"","council_tax":"","downstairs_wc":"","second_toilet":"","availability":"Advertised for sale; checked 2026-11-11T17:50:00.820533Z","active":true,"listing_status":"available","photo_rights":"User-stated image licensing; source access rules still apply","photo_source":"https://www.rightmove.co.uk/properties/94844556","research_date":"2026-11-11","source":"https://www.rightmove.co.uk/properties/94844556","photo_url":"https://media.rightmove.co.uk/property-photo/ef7e85171/94844556/ef7e85171a03aaab95bf4b67e8270463.jpeg","gallery":["https://media.rightmove.co.uk/property-photo/ef7e85171/94844556/ef7e85171a03aaab95bf4b67e8270463.jpeg","https://media.rightmove.co.uk/property-photo/417863b5a/94844556/417863b5a4d43839476615288186110d.jpeg","https://media.rightmove.co.uk/property-photo/93b7e2004/94844556/93b7e20045a37fecb585970042422e7e.jpeg","https://media.rightmove.co.uk/property-photo/0513a706f/94844556/0513a706f56845c2a3df9542e51e5091.jpeg","https://media.rightmove.co.uk/property-photo/51db5a567/94844556/51db5a5676a6f9f7c2a5f6880353c340.jpeg","https://media.rightmove.co.uk/property-photo/3fbcdef89/94844556/3fbcdef890e30fd61c4c1ec90355c252.jpeg","https://media.rightmove.co.uk/property-photo/373cda4bc/94844556/373cda4bcc014da9d4f33dcba56df04e.jpeg","https://media.rightmove.co.uk/property-photo/d48b78cb5/94844556/d48b78cb5dfba0d0d53d2e71d97768c3.jpeg","https://media.rightmove.co.uk/property-photo/a10845558/94844556/a10845558714361db54875613931510b.jpeg","https://media.rightmove.co.uk/property-photo/281b6f555/94844556/281b6f5551b527a44bc9cfc3f3667a9a.jpeg","https://media.rightmove.co.uk/property-photo/d82b513e5/94844556/d82b513e554d16d7da7d12b197f19575.jpeg","https://media.rightmove.co.uk/property-photo/7edd70dae/94844556/7edd70daee1e445b17aaba7a637394a2.jpeg","https://media.rightmove.co.uk/property-photo/3b9c54eab/94844556/3b9c54eab39697c87ee8833f1413b177.jpeg","https://media.rightmove.co.uk/property-photo/badb1722e/94844556/badb1722e77d0f50906fa51c1ee72e52.jpeg","https://media.rightmove.co.uk/property-photo/255981d10/94844556/255981d10f9c09da19b1ce201345fac6.jpeg","https://media.rightmove.co.uk/property-photo/32643d469/94844556/32643d4690d6e212d1da3a158655e820.jpeg","https://media.rightmove.co.uk/property-photo/ecc7191f5/94844556/ecc7191f5751f804eda7c3b0168d6bbd.jpeg","https://media.rightmove.co.uk/property-photo/d87c77eda/94844556/d87c77eda06dee02d313e6c2404505d1.jpeg"],"documents":[{"label":"Floorplan 1","url":"https://media.rightmove.co.uk/property-floorplan/8c1da64a0/94844556/8c1da64a0e87454e4462817a6e1b68ea.jpeg"},{"label":"EPC","url":"https://media.rightmove.co.uk/property-epc/0e29fc40a/94844556/0e29fc40a9041ae60bdde3cd42db13cf.gif"},{"label":"PDF Property Particulars","url":"https://media.rightmove.co.uk/property-brochure/4bdda93ff/94844556/4bdda93ff589be6689f07a24db094a80.pdf"},{"label":"Full Details","url":"https://www.williamhbrown.co.uk/property/MBY106568"}],"local_checks":{"checks":[{"title":"Broadband coverage in the local area","text":"Superfast: 100% of local homes. Gigabit: 100%. This is postcode coverage, not a confirmed service for this house. Gigabit does not necessarily mean full fibre.","url":"https://www.ofcom.org.uk/phones-and-broadband/coverage-and-speeds/connected-nations-update-spring-2026","label":"See the source","status":"area_context","scope":"residential postcode","checked_at":"2026-11-11T18:26:02.635280+00:00","dataset_date":"2026-01","coverage_postcode":"S667LY","location_precision":"postcode","location_label":"S66 7LY","location_source":"https://api.postcodes.io/postcodes/S667LY"},{"title":"Mobile coverage in the local area","text":"Across ROTHERHAM, all four networks predict 4G coverage at 90.44% of premises indoors and 99.8% outdoors. This is council-area coverage, not a signal check at this house or a prediction for your chosen network.","url":"https://www.ofcom.org.uk/phones-and-broadband/coverage-and-speeds/connected-nations-update-spring-2026","label":"See the source","status":"area_context","scope":"local authority","checked_at":"2026-11-11T18:26:02.635280+00:00","dataset_date":"2026-01","location_precision":"postcode","location_label":"S66 7LY","location_source":"https://api.postcodes.io/postcodes/S667LY"},{"title":"Full fibre in the wider area","text":"Full fibre is available to 95.4% of homes across ROTHERHAM. The postcode dataset does not publish full-fibre availability, so this wider figure does not confirm it at this house.","url":"https://www.ofcom.org.uk/phones-and-broadband/coverage-and-speeds/connected-nations-update-spring-2026","label":"See the source","status":"area_context","scope":"local authority","checked_at":"2026-11-11T18:26:02.635280+00:00","dataset_date":"2026-01","location_precision":"postcode","location_label":"S66 7LY","location_source":"https://api.postcodes.io/postcodes/S667LY"},{"title":"Recent sales nearby","text":"20 West Moor Croft: £148,000 (2026-08-21); 72 Laughton Road: £196,500 (2026-08-17); 59 Robinets Road: £120,000 (2026-08-14); 34 Oak Tree Close: £240,000 (2026-08-13); 4 Brookside: £237,500 (2026-08-12) — same broad house type, sold within the last two years. Size and condition may differ. This is a small sample, not a valuation. Official sales snapshot collected 2026-10-24. Registration data can lag behind sales. Contains HM Land Registry data © Crown copyright and database right 2021. This data is licensed under the Open Government Licence v3.0.","url":"https://www.gov.uk/government/statistical-data-sets/price-paid-data-yearly-file","label":"See the source","status":"area_context","scope":"same named town or village","checked_at":"2026-11-11T18:26:02.635280+00:00","sales":[{"price":"148000","date":"2026-08-21","postcode":"S63 9FL","type":"S","number":"20","street":"WEST MOOR CROFT","locality":"GOLDTHORPE","town":"ROTHERHAM"},{"price":"196500","date":"2026-08-17","postcode":"S66 9DN","type":"S","number":"72","street":"LAUGHTON ROAD","locality":"THURCROFT","town":"ROTHERHAM"},{"price":"120000","date":"2026-08-14","postcode":"S61 4AP","type":"S","number":"59","street":"ROBINETS ROAD","locality":"","town":"ROTHERHAM"},{"price":"240000","date":"2026-08-13","postcode":"S66 2NY","type":"S","number":"34","street":"OAK TREE CLOSE","locality":"WICKERSLEY","town":"ROTHERHAM"},{"price":"237500","date":"2026-08-12","postcode":"S65 3DL","type":"S","number":"4","street":"BROOKSIDE","locality":"","town":"ROTHERHAM"}],"dataset_date":"2026-10-24","attribution":"Contains HM Land Registry data © Crown copyright and database right 2021. This data is licensed under the Open Government Licence v3.0.","location_precision":"postcode","location_label":"S66 7LY","location_source":"https://api.postcodes.io/postcodes/S667LY"},{"title":"Crime in the local area","text":"1,292 recorded offences and 271 antisocial-behaviour reports across 12 returned months (2025-10 to 2026-09), within one mile of the postcode centre at S66 7LY. Locations are approximate. These counts are not adjusted for population and are not a safety rating.","url":"https://data.police.uk/docs/method/crime-street/","label":"See the source","status":"area_context","scope":"one mile around postcode centre","checked_at":"2026-11-11T18:26:02.635280+00:00","months":[{"month":"2026-09","offences":121,"asb":27,"categories":{"burglary":3,"criminal-damage-arson":27,"drugs":2,"other-theft":11,"public-order":12,"robbery":1,"shoplifting":3,"vehicle-crime":6,"violent-crime":51,"other-crime":5}},{"month":"2026-08","offences":116,"asb":21,"categories":{"burglary":3,"criminal-damage-arson":11,"other-theft":2,"possession-of-weapons":2,"public-order":9,"robbery":1,"shoplifting":13,"theft-from-the-person":1,"vehicle-crime":10,"violent-crime":60,"other-crime":4}},{"month":"2026-07","offences":145,"asb":22,"categories":{"bicycle-theft":1,"burglary":1,"criminal-damage-arson":15,"drugs":1,"other-theft":7,"possession-of-weapons":3,"public-order":10,"robbery":1,"shoplifting":28,"theft-from-the-person":1,"vehicle-crime":7,"violent-crime":69,"other-crime":1}},{"month":"2026-06","offences":133,"asb":16,"categories":{"burglary":3,"criminal-damage-arson":16,"drugs":1,"other-theft":7,"possession-of-weapons":2,"public-order":7,"robbery":1,"shoplifting":35,"theft-from-the-person":1,"vehicle-crime":3,"violent-crime":52,"other-crime":5}},{"month":"2026-05","offences":112,"asb":17,"categories":{"burglary":3,"criminal-damage-arson":19,"drugs":1,"other-theft":3,"possession-of-weapons":2,"public-order":7,"shoplifting":14,"vehicle-crime":7,"violent-crime":55,"other-crime":1}},{"month":"2026-04","offences":113,"asb":20,"categories":{"bicycle-theft":1,"burglary":9,"criminal-damage-arson":3,"drugs":1,"other-theft":6,"possession-of-weapons":1,"public-order":6,"robbery":3,"shoplifting":25,"theft-from-the-person":1,"vehicle-crime":9,"violent-crime":44,"other-crime":4}},{"month":"2026-03","offences":110,"asb":32,"categories":{"burglary":6,"criminal-damage-arson":14,"drugs":2,"other-theft":5,"possession-of-weapons":3,"public-order":7,"robbery":3,"shoplifting":12,"vehicle-crime":4,"violent-crime":46,"other-crime":8}},{"month":"2026-02","offences":81,"asb":12,"categories":{"criminal-damage-arson":4,"drugs":2,"other-theft":6,"possession-of-weapons":2,"public-order":4,"robbery":1,"shoplifting":5,"vehicle-crime":11,"violent-crime":46}},{"month":"2026-01","offences":84,"asb":13,"categories":{"burglary":3,"criminal-damage-arson":13,"drugs":3,"other-theft":5,"public-order":2,"shoplifting":2,"vehicle-crime":9,"violent-crime":46,"other-crime":1}},{"month":"2025-12","offences":76,"asb":13,"categories":{"bicycle-theft":1,"burglary":2,"criminal-damage-arson":13,"drugs":2,"other-theft":8,"public-order":3,"theft-from-the-person":1,"vehicle-crime":8,"violent-crime":35,"other-crime":3}},{"month":"2025-11","offences":103,"asb":35,"categories":{"burglary":4,"criminal-damage-arson":11,"drugs":3,"other-theft":2,"public-order":6,"robbery":1,"shoplifting":5,"vehicle-crime":6,"violent-crime":60,"other-crime":5}},{"month":"2025-10","offences":98,"asb":43,"categories":{"burglary":7,"criminal-damage-arson":11,"drugs":3,"other-theft":9,"possession-of-weapons":1,"public-order":5,"shoplifting":6,"vehicle-crime":10,"violent-crime":44,"other-crime":2}}],"location_basis":"postcode centre","research_postcode":"S667LY","research_centre":[53.42282,-1.19929],"location_precision":"postcode","location_label":"S66 7LY","location_source":"https://api.postcodes.io/postcodes/S667LY"}]},"amenities":[{"osm_id":"496127646","kind":"pub","name":"Brooklands Club","distance_m":1584,"basis":"postcode reference point","source":"https://www.openstreetmap.org/copyright","dataset_date":"2026-10-27"},{"osm_id":"343630507","kind":"convenience","name":"Fiveways","distance_m":451,"basis":"postcode reference point","source":"https://www.openstreetmap.org/copyright","dataset_date":"2026-10-27"},{"osm_id":"449773452","kind":"pharmacy","name":"Weldricks Pharmacy","distance_m":398,"basis":"postcode reference point","source":"https://www.openstreetmap.org/copyright","dataset_date":"2026-10-27"},{"osm_id":"3635375798","kind":"supermarket","name":"Co-op Food","distance_m":5382,"basis":"postcode reference point","source":"https://www.openstreetmap.org/copyright","dataset_date":"2026-10-27"}],"mapped_railway_estimate":{"verified":false,"estimate":true,"basis":"street","geometry_only":true,"includes_stations":false,"distance_min_m":960,"distance_max_m":1110,"source":"https://www.openstreetmap.org/copyright","measured_at":"2026-10-27T08:35:29.909084+00:00","method":"Whole mapped street sampled every 10m, plus the existing 55m allowance; extract boundary limits applied."},"main_road_info":{"name":"High Street","fclass":"trunk","source":"https://www.openstreetmap.org/copyright"},"crime_breakdown":{"recorded_offences":1292,"asb":271,"categories":{"burglary":44,"criminal-damage-arson":157,"drugs":21,"other-theft":71,"public-order":78,"robbery":12,"shoplifting":148,"vehicle-crime":90,"violent-crime":608,"other-crime":39,"possession-of-weapons":16,"theft-from-the-person":5,"bicycle-theft":3},"months":["2026-09","2026-08","2026-07","2026-06","2026-05","2026-04","2026-03","2026-02","2026-01","2025-12","2025-11","2025-10"],"radius_miles":1,"source":"https://data.police.uk/docs/method/crime-street/","location_basis":"postcode centre"},"proximity":{"road":{"verified":false,"estimate":true,"basis":"street","geometry_only":true,"includes_stations":false,"distance_min_m":10,"distance_max_m":170,"source":"https://www.openstreetmap.org/copyright","measured_at":"2026-10-27T08:35:29.909084+00:00","method":"Whole mapped street sampled every 10m, plus the existing 55m allowance; extract boundary limits applied."},"rail":{"verified":false,"estimate":true,"basis":"street","geometry_only":true,"includes_stations":false,"distance_min_m":960,"distance_max_m":1110,"source":"https://www.openstreetmap.org/copyright","measured_at":"2026-10-27T08:35:29.909084+00:00","method":"Whole mapped street sampled every 10m, plus the existing 55m allowance; extract boundary limits applied."}},"agent_description":"A 3-bedroom semi detached in Maltby,  Rotherham. Browse the photos and floor plan, or open the original listing for the full details.","description_source":"https://www.rightmove.co.uk/properties/94844556"},{"id":"DEMO3","score":{"remote":null,"coverage":0},"own_note":"","voting":{"own":null,"revealed":false},"save_version":0,"top_pick":{"own":null,"incoming":null},"name":"The Delphinium at Daedalus Park at Handley Chase, London Road NG34","type":"semi-detached","price":249950,"price_qualifier":"Asking price","bedrooms":4,"epc":"","parking":"Off-street parking explicitly advertised; Additional information Estate Management Charge: £100.00 Parking: Driveway Total internal floor area: 1228 sq ft Annual service charge: None Council tax band: TBC Tenure: Freehold Predicted EPC rating: B Predicted completion window: TBC The additional information provided for council tax, service ch","council_tax":"","downstairs_wc":"","second_toilet":"","availability":"Advertised for sale; checked 2026-11-12T14:52:14.403627Z","active":true,"listing_status":"available","photo_rights":"User-stated image licensing; source access rules still apply","photo_source":"https://www.onthemarket.com/details/18610041/","research_date":"2026-11-12","source":"https://www.onthemarket.com/details/18610041/","photo_url":"https://media.onthemarket.com/properties/18610041/1628559968/image-0-1024x1024.jpg","gallery":["https://media.onthemarket.com/properties/18610041/1628559968/image-0-1024x1024.jpg","https://media.onthemarket.com/properties/18610041/1628559968/image-1-1024x1024.jpg","https://media.onthemarket.com/properties/18610041/1628559968/image-2-1024x1024.jpg","https://media.onthemarket.com/properties/18610041/1628559968/image-3-1024x1024.jpg","https://media.onthemarket.com/properties/18610041/1628559968/image-4-1024x1024.jpg","https://media.onthemarket.com/properties/18610041/1628559968/image-5-1024x1024.jpg","https://media.onthemarket.com/properties/18610041/1628559968/image-6-1024x1024.jpg","https://media.onthemarket.com/properties/18610041/1628559968/image-7-1024x1024.jpg","https://media.onthemarket.com/properties/18610041/1628559968/image-8-1024x1024.jpg","https://media.onthemarket.com/properties/18610041/1628559968/image-9-1024x1024.jpg","https://media.onthemarket.com/properties/18610041/1628559968/image-10-1024x1024.jpg","https://media.onthemarket.com/properties/18610041/1628559968/image-11-1024x1024.jpg","https://media.onthemarket.com/developments/71139/1415574/image-0-1024x1024.jpg"],"documents":[{"label":"Ground Floor","url":"https://media.onthemarket.com/properties/18610041/1628559968/floor-plan-0-1024x1024.jpg"},{"label":"First Floor","url":"https://media.onthemarket.com/properties/18610041/1628559968/floor-plan-1-1024x1024.jpg"},{"label":"Second Floor","url":"https://media.onthemarket.com/properties/18610041/1628559968/floor-plan-2-1024x1024.jpg"},{"label":"Site Plan","url":"https://listmate.bellwayapps.co.uk/assets/62596.pdf"}],"local_checks":{"checks":[{"title":"Broadband coverage in the local area","text":"Superfast: 0% of local homes. Gigabit: 0%. This is postcode coverage, not a confirmed service for this house. Gigabit does not necessarily mean full fibre.","url":"https://www.ofcom.org.uk/phones-and-broadband/coverage-and-speeds/connected-nations-update-spring-2026","label":"See the source","status":"area_context","scope":"residential postcode","checked_at":"2026-11-11T16:37:31.510318+00:00","dataset_date":"2026-01","coverage_postcode":"NG348NX","location_precision":"postcode","location_label":"NG34 8NX","location_source":"https://api.postcodes.io/postcodes/NG348NX"},{"title":"Mobile coverage in the local area","text":"Across NORTH KESTEVEN, all four networks predict 4G coverage at 70.33% of premises indoors and 99.03% outdoors. This is council-area coverage, not a signal check at this house or a prediction for your chosen network.","url":"https://www.ofcom.org.uk/phones-and-broadband/coverage-and-speeds/connected-nations-update-spring-2026","label":"See the source","status":"area_context","scope":"local authority","checked_at":"2026-11-11T16:37:31.510318+00:00","dataset_date":"2026-01","location_precision":"postcode","location_label":"NG34 8NX","location_source":"https://api.postcodes.io/postcodes/NG348NX"},{"title":"Full fibre in the wider area","text":"Full fibre is available to 70.4% of homes across NORTH KESTEVEN. The postcode dataset does not publish full-fibre availability, so this wider figure does not confirm it at this house.","url":"https://www.ofcom.org.uk/phones-and-broadband/coverage-and-speeds/connected-nations-update-spring-2026","label":"See the source","status":"area_context","scope":"local authority","checked_at":"2026-11-11T16:37:31.510318+00:00","dataset_date":"2026-01","location_precision":"postcode","location_label":"NG34 8NX","location_source":"https://api.postcodes.io/postcodes/NG348NX"},{"title":"Crime in the local area","text":"302 recorded offences and 92 antisocial-behaviour reports across 12 returned months (2025-10 to 2026-09), within one mile of the postcode centre at NG34 8NX. Locations are approximate. These counts are not adjusted for population and are not a safety rating.","url":"https://data.police.uk/docs/method/crime-street/","label":"See the source","status":"area_context","scope":"one mile around postcode centre","checked_at":"2026-11-11T16:37:31.510318+00:00","months":[{"month":"2026-09","offences":25,"asb":2,"categories":{"burglary":1,"criminal-damage-arson":2,"drugs":1,"other-theft":1,"public-order":2,"shoplifting":2,"violent-crime":15,"other-crime":1}},{"month":"2026-08","offences":33,"asb":7,"categories":{"bicycle-theft":1,"burglary":1,"criminal-damage-arson":3,"drugs":1,"other-theft":1,"possession-of-weapons":1,"public-order":3,"shoplifting":1,"violent-crime":17,"other-crime":4}},{"month":"2026-07","offences":28,"asb":13,"categories":{"burglary":1,"criminal-damage-arson":2,"other-theft":2,"possession-of-weapons":1,"public-order":6,"violent-crime":15,"other-crime":1}},{"month":"2026-06","offences":19,"asb":17,"categories":{"burglary":1,"criminal-damage-arson":1,"public-order":4,"robbery":1,"shoplifting":2,"violent-crime":9,"other-crime":1}},{"month":"2026-05","offences":13,"asb":5,"categories":{"public-order":1,"shoplifting":1,"violent-crime":10,"other-crime":1}},{"month":"2026-04","offences":32,"asb":11,"categories":{"burglary":1,"criminal-damage-arson":5,"other-theft":2,"public-order":4,"shoplifting":4,"theft-from-the-person":1,"vehicle-crime":3,"violent-crime":11,"other-crime":1}},{"month":"2026-03","offences":23,"asb":5,"categories":{"burglary":2,"other-theft":1,"public-order":4,"shoplifting":2,"vehicle-crime":1,"violent-crime":9,"other-crime":4}},{"month":"2026-02","offences":18,"asb":5,"categories":{"burglary":2,"other-theft":2,"public-order":2,"shoplifting":3,"vehicle-crime":1,"violent-crime":8}},{"month":"2026-01","offences":36,"asb":8,"categories":{"bicycle-theft":1,"criminal-damage-arson":2,"other-theft":3,"possession-of-weapons":1,"public-order":2,"shoplifting":3,"violent-crime":22,"other-crime":2}},{"month":"2025-12","offences":27,"asb":8,"categories":{"bicycle-theft":1,"criminal-damage-arson":2,"other-theft":2,"public-order":2,"shoplifting":5,"vehicle-crime":3,"violent-crime":10,"other-crime":2}},{"month":"2025-11","offences":24,"asb":3,"categories":{"burglary":2,"criminal-damage-arson":1,"other-theft":1,"shoplifting":5,"vehicle-crime":1,"violent-crime":11,"other-crime":3}},{"month":"2025-10","offences":24,"asb":8,"categories":{"criminal-damage-arson":2,"drugs":1,"possession-of-weapons":1,"public-order":4,"shoplifting":5,"violent-crime":11}}],"location_basis":"postcode centre","research_postcode":"NG348NX","research_centre":[52.98298,-0.42541],"location_precision":"postcode","location_label":"NG34 8NX","location_source":"https://api.postcodes.io/postcodes/NG348NX"}]},"amenities":[{"osm_id":"14098672578","kind":"pub","name":"Electra Club","distance_m":1805,"basis":"postcode reference point","source":"https://www.openstreetmap.org/copyright","dataset_date":"2026-10-27"},{"osm_id":"3935784051","kind":"convenience","name":"Greylees Convenience Store","distance_m":1532,"basis":"postcode reference point","source":"https://www.openstreetmap.org/copyright","dataset_date":"2026-10-27"},{"osm_id":"1901138288","kind":"pharmacy","name":"Lincolnshire Co-op Pharmacy","distance_m":7555,"basis":"postcode reference point","source":"https://www.openstreetmap.org/copyright","dataset_date":"2026-10-27"},{"osm_id":"68329604","kind":"supermarket","name":"Ancaster Stores","distance_m":7445,"basis":"postcode reference point","source":"https://www.openstreetmap.org/copyright","dataset_date":"2026-10-27"}],"mapped_railway_estimate":{"verified":false,"estimate":true,"basis":"street","geometry_only":true,"includes_stations":false,"distance_min_m":0,"distance_max_m":2310,"source":"https://www.openstreetmap.org/copyright","measured_at":"2026-10-27T08:35:29.909084+00:00","method":"Whole mapped street sampled every 10m, plus the existing 55m allowance; extract boundary limits applied."},"main_road_info":{"name":"Sleaford Bypass","fclass":"trunk","source":"https://www.openstreetmap.org/copyright"},"crime_breakdown":{"recorded_offences":302,"asb":92,"categories":{"burglary":11,"criminal-damage-arson":20,"drugs":3,"other-theft":15,"public-order":34,"shoplifting":33,"violent-crime":148,"other-crime":20,"bicycle-theft":3,"possession-of-weapons":4,"robbery":1,"theft-from-the-person":1,"vehicle-crime":9},"months":["2026-09","2026-08","2026-07","2026-06","2026-05","2026-04","2026-03","2026-02","2026-01","2025-12","2025-11","2025-10"],"radius_miles":1,"source":"https://data.police.uk/docs/method/crime-street/","location_basis":"postcode centre"},"proximity":{"road":{"verified":false,"estimate":true,"basis":"street","geometry_only":true,"includes_stations":false,"distance_min_m":0,"distance_max_m":1040,"source":"https://www.openstreetmap.org/copyright","measured_at":"2026-10-27T08:35:29.909084+00:00","method":"Whole mapped street sampled every 10m, plus the existing 55m allowance; extract boundary limits applied."},"rail":{"verified":false,"estimate":true,"basis":"street","geometry_only":true,"includes_stations":false,"distance_min_m":0,"distance_max_m":2310,"source":"https://www.openstreetmap.org/copyright","measured_at":"2026-10-27T08:35:29.909084+00:00","method":"Whole mapped street sampled every 10m, plus the existing 55m allowance; extract boundary limits applied."}},"agent_description":"A 4-bedroom semi detached in London Road NG34. Browse the photos and floor plan, or open the original listing for the full details.","description_source":"https://www.onthemarket.com/details/18610041/"},{"id":"DEMO4","score":{"remote":null,"coverage":0},"own_note":"","voting":{"own":null,"revealed":false},"save_version":0,"top_pick":{"own":null,"incoming":null},"name":"Cadeby Lane, Denaby Main","type":"semi-detached","price":170000,"price_qualifier":"Guide price","bedrooms":3,"epc":"","parking":"Off-street parking explicitly advertised; Driveway Providing Convenient Off-Road Parking","council_tax":"","downstairs_wc":"","second_toilet":"","availability":"Advertised for sale; checked 2026-11-11T19:25:49.778916Z","active":true,"listing_status":"available","photo_rights":"User-stated image licensing; source access rules still apply","photo_source":"https://www.onthemarket.com/details/19906277/","research_date":"2026-11-11","source":"https://www.onthemarket.com/details/19906277/","photo_url":"https://media.onthemarket.com/properties/19906277/1628456156/image-0-1024x1024.jpg","gallery":["https://media.onthemarket.com/properties/19906277/1628456156/image-0-1024x1024.jpg","https://media.onthemarket.com/properties/19906277/1628456156/image-1-1024x1024.jpg","https://media.onthemarket.com/properties/19906277/1628456156/image-2-1024x1024.jpg","https://media.onthemarket.com/properties/19906277/1628456156/image-3-1024x1024.jpg","https://media.onthemarket.com/properties/19906277/1628456156/image-4-1024x1024.jpg","https://media.onthemarket.com/properties/19906277/1628456156/image-5-1024x1024.jpg","https://media.onthemarket.com/properties/19906277/1628456156/image-6-1024x1024.jpg","https://media.onthemarket.com/properties/19906277/1628456156/image-7-1024x1024.jpg","https://media.onthemarket.com/properties/19906277/1628456156/image-8-1024x1024.jpg","https://media.onthemarket.com/properties/19906277/1628456156/image-9-1024x1024.jpg","https://media.onthemarket.com/properties/19906277/1628456156/image-10-1024x1024.jpg","https://media.onthemarket.com/properties/19906277/1628456156/image-11-1024x1024.jpg","https://media.onthemarket.com/properties/19906277/1628456156/image-12-1024x1024.jpg","https://media.onthemarket.com/properties/19906277/1628456156/image-13-1024x1024.jpg","https://media.onthemarket.com/properties/19906277/1628456156/image-14-1024x1024.jpg"],"documents":[{"label":"Floor plan","url":"https://media.onthemarket.com/properties/19906277/1629760738/floor-plan-0-1024x1024.jpg"},{"label":"Material Information","url":"https://reports.sprift.com/property-report/?access_report_id=5438964"},{"label":"Listing EPC / plan — not independently matched","url":"https://media.onthemarket.com/properties/19906277/1628456156/epc-graph-0-1024x1024.png"}],"local_checks":{"checks":[{"title":"Broadband coverage in the local area","text":"Superfast: 100% of local homes. Gigabit: 100%. This is postcode coverage, not a confirmed service for this house. Gigabit does not necessarily mean full fibre.","url":"https://www.ofcom.org.uk/phones-and-broadband/coverage-and-speeds/connected-nations-update-spring-2026","label":"See the source","status":"area_context","scope":"residential postcode","checked_at":"2026-11-11T19:36:24.631862+00:00","dataset_date":"2026-01","coverage_postcode":"DN124EH","location_precision":"postcode","location_label":"DN12 4EH","location_source":"https://api.postcodes.io/postcodes/DN124EH"},{"title":"Mobile coverage in the local area","text":"Across DONCASTER, all four networks predict 4G coverage at 89.15% of premises indoors and 99.88% outdoors. This is council-area coverage, not a signal check at this house or a prediction for your chosen network.","url":"https://www.ofcom.org.uk/phones-and-broadband/coverage-and-speeds/connected-nations-update-spring-2026","label":"See the source","status":"area_context","scope":"local authority","checked_at":"2026-11-11T19:36:24.631862+00:00","dataset_date":"2026-01","location_precision":"postcode","location_label":"DN12 4EH","location_source":"https://api.postcodes.io/postcodes/DN124EH"},{"title":"Full fibre in the wider area","text":"Full fibre is available to 95.2% of homes across DONCASTER. The postcode dataset does not publish full-fibre availability, so this wider figure does not confirm it at this house.","url":"https://www.ofcom.org.uk/phones-and-broadband/coverage-and-speeds/connected-nations-update-spring-2026","label":"See the source","status":"area_context","scope":"local authority","checked_at":"2026-11-11T19:36:24.631862+00:00","dataset_date":"2026-01","location_precision":"postcode","location_label":"DN12 4EH","location_source":"https://api.postcodes.io/postcodes/DN124EH"},{"title":"Recent sales nearby","text":"58 Sidings Drive: £170,000 (2026-06-19); 3 Church Walk: £165,000 (2026-05-29); 11 Colliery Road: £150,000 (2026-03-30); 102 Jenkin Way: £147,500 (2026-03-06); 41 Jenkin Way: £167,000 (2026-02-16) — same broad house type, sold within the last two years. Size and condition may differ. This is a small sample, not a valuation. Official sales snapshot collected 2026-10-24. Registration data can lag behind sales. Contains HM Land Registry data © Crown copyright and database right 2021. This data is licensed under the Open Government Licence v3.0.","url":"https://www.gov.uk/government/statistical-data-sets/price-paid-data-yearly-file","label":"See the source","status":"area_context","scope":"same named town or village","checked_at":"2026-11-11T19:36:24.631862+00:00","sales":[{"price":"170000","date":"2026-06-19","postcode":"DN12 4BF","type":"S","number":"58","street":"SIDINGS DRIVE","locality":"DENABY MAIN","town":"DONCASTER"},{"price":"165000","date":"2026-05-29","postcode":"DN12 4AJ","type":"S","number":"3","street":"CHURCH WALK","locality":"DENABY MAIN","town":"DONCASTER"},{"price":"150000","date":"2026-03-30","postcode":"DN12 4EA","type":"S","number":"11","street":"COLLIERY ROAD","locality":"DENABY MAIN","town":"DONCASTER"},{"price":"147500","date":"2026-03-06","postcode":"DN12 4BG","type":"S","number":"102","street":"JENKIN WAY","locality":"DENABY MAIN","town":"DONCASTER"},{"price":"167000","date":"2026-02-16","postcode":"DN12 4BG","type":"S","number":"41","street":"JENKIN WAY","locality":"DENABY MAIN","town":"DONCASTER"}],"dataset_date":"2026-10-24","attribution":"Contains HM Land Registry data © Crown copyright and database right 2021. This data is licensed under the Open Government Licence v3.0.","location_precision":"postcode","location_label":"DN12 4EH","location_source":"https://api.postcodes.io/postcodes/DN124EH"},{"title":"Crime in the local area","text":"1,355 recorded offences and 344 antisocial-behaviour reports across 12 returned months (2025-10 to 2026-09), within one mile of the postcode centre at DN12 4EH. Locations are approximate. These counts are not adjusted for population and are not a safety rating.","url":"https://data.police.uk/docs/method/crime-street/","label":"See the source","status":"area_context","scope":"one mile around postcode centre","checked_at":"2026-11-11T19:36:24.631862+00:00","months":[{"month":"2026-09","offences":152,"asb":30,"categories":{"bicycle-theft":1,"burglary":3,"criminal-damage-arson":17,"drugs":1,"other-theft":8,"possession-of-weapons":1,"public-order":10,"robbery":3,"shoplifting":23,"vehicle-crime":6,"violent-crime":76,"other-crime":3}},{"month":"2026-08","offences":122,"asb":22,"categories":{"burglary":8,"criminal-damage-arson":15,"drugs":3,"other-theft":7,"possession-of-weapons":3,"public-order":12,"robbery":2,"shoplifting":1,"vehicle-crime":8,"violent-crime":59,"other-crime":4}},{"month":"2026-07","offences":119,"asb":26,"categories":{"bicycle-theft":2,"burglary":2,"criminal-damage-arson":14,"drugs":3,"other-theft":5,"possession-of-weapons":1,"public-order":11,"robbery":3,"shoplifting":5,"vehicle-crime":13,"violent-crime":58,"other-crime":2}},{"month":"2026-06","offences":108,"asb":19,"categories":{"burglary":7,"criminal-damage-arson":5,"other-theft":7,"possession-of-weapons":3,"public-order":8,"shoplifting":6,"vehicle-crime":6,"violent-crime":54,"other-crime":12}},{"month":"2026-05","offences":104,"asb":29,"categories":{"burglary":2,"criminal-damage-arson":5,"drugs":3,"other-theft":12,"public-order":5,"robbery":1,"shoplifting":21,"vehicle-crime":5,"violent-crime":49,"other-crime":1}},{"month":"2026-04","offences":101,"asb":21,"categories":{"burglary":4,"criminal-damage-arson":8,"drugs":5,"other-theft":7,"public-order":7,"robbery":3,"shoplifting":12,"vehicle-crime":6,"violent-crime":46,"other-crime":3}},{"month":"2026-03","offences":119,"asb":23,"categories":{"burglary":2,"criminal-damage-arson":12,"other-theft":6,"public-order":15,"shoplifting":11,"theft-from-the-person":1,"vehicle-crime":4,"violent-crime":63,"other-crime":5}},{"month":"2026-02","offences":94,"asb":39,"categories":{"bicycle-theft":1,"burglary":1,"criminal-damage-arson":10,"other-theft":6,"possession-of-weapons":1,"public-order":6,"robbery":1,"shoplifting":3,"vehicle-crime":6,"violent-crime":48,"other-crime":11}},{"month":"2026-01","offences":87,"asb":35,"categories":{"burglary":4,"criminal-damage-arson":9,"drugs":1,"other-theft":4,"possession-of-weapons":2,"public-order":6,"shoplifting":5,"vehicle-crime":8,"violent-crime":45,"other-crime":3}},{"month":"2025-12","offences":102,"asb":22,"categories":{"burglary":3,"criminal-damage-arson":13,"drugs":3,"other-theft":11,"possession-of-weapons":1,"public-order":8,"robbery":2,"shoplifting":6,"vehicle-crime":5,"violent-crime":49,"other-crime":1}},{"month":"2025-11","offences":122,"asb":41,"categories":{"burglary":8,"criminal-damage-arson":15,"other-theft":7,"public-order":4,"robbery":2,"shoplifting":14,"vehicle-crime":6,"violent-crime":58,"other-crime":8}},{"month":"2025-10","offences":125,"asb":37,"categories":{"burglary":1,"criminal-damage-arson":16,"drugs":2,"other-theft":7,"possession-of-weapons":1,"public-order":6,"robbery":1,"shoplifting":7,"vehicle-crime":6,"violent-crime":75,"other-crime":3}}],"location_basis":"postcode centre","research_postcode":"DN124EH","research_centre":[53.49195,-1.24193],"location_precision":"postcode","location_label":"DN12 4EH","location_source":"https://api.postcodes.io/postcodes/DN124EH"},{"title":"River and sea flood risk","text":"The postcode flood register includes homes in these bands: VeryLow.","url":"https://www.data.gov.uk/dataset/5a98b0a1-2741-4b2f-a51b-5b42f13219f2/risk-of-flooding-from-rivers-and-sea-postcodes-in-areas-at-risk2","label":"See the source","status":"postcode_context","scope":"postcode area","checked_at":"2026-11-11T19:36:24.631862+00:00","values":{"residential_counts":{"High":0,"Medium":0,"Low":0,"VeryLow":3}},"dataset_date":"2026-06-18"}]},"amenities":[{"osm_id":"7816852702","kind":"pub","name":"The Lord Conyers Hotel","distance_m":1170,"basis":"postcode reference point","source":"https://www.openstreetmap.org/copyright","dataset_date":"2026-10-27"},{"osm_id":"12178693811","kind":"convenience","name":"Morrisons Daily","distance_m":1882,"basis":"postcode reference point","source":"https://www.openstreetmap.org/copyright","dataset_date":"2026-10-27"},{"osm_id":"13987680432","kind":"pharmacy","name":"Weldricks Pharmacy","distance_m":312,"basis":"postcode reference point","source":"https://www.openstreetmap.org/copyright","dataset_date":"2026-10-27"},{"osm_id":"7447273463","kind":"supermarket","name":"Asda","distance_m":6693,"basis":"postcode reference point","source":"https://www.openstreetmap.org/copyright","dataset_date":"2026-10-27"}],"mapped_railway_estimate":{"status":"found","verified":false,"estimate":true,"basis":"postcode","area_context":true,"location_label":"DN12 4EH","distance_m":41,"geometry_only":true,"includes_stations":false,"source":"https://www.openstreetmap.org/copyright","measured_at":"2026-10-27T08:35:29.909084+00:00","method":"Straight-line distance from the available location reference to mapped geometry; home distance and location extent are not established."},"main_road_info":{"name":"Doncaster Road","fclass":"primary","source":"https://www.openstreetmap.org/copyright"},"crime_breakdown":{"recorded_offences":1355,"asb":344,"categories":{"bicycle-theft":4,"burglary":45,"criminal-damage-arson":139,"drugs":21,"other-theft":87,"possession-of-weapons":13,"public-order":98,"robbery":18,"shoplifting":114,"vehicle-crime":79,"violent-crime":680,"other-crime":56,"theft-from-the-person":1},"months":["2026-09","2026-08","2026-07","2026-06","2026-05","2026-04","2026-03","2026-02","2026-01","2025-12","2025-11","2025-10"],"radius_miles":1,"source":"https://data.police.uk/docs/method/crime-street/","location_basis":"postcode centre"},"proximity":{"road":{"status":"area_reference","reason":"A local-area estimate is available","source":"https://www.openstreetmap.org/copyright"},"rail":{"status":"area_reference","reason":"A local-area estimate is available","source":"https://www.openstreetmap.org/copyright"}},"agent_description":"A 3-bedroom semi detached in Denaby Main. Browse the photos and floor plan, or open the original listing for the full details.","description_source":"https://www.onthemarket.com/details/19906277/"},{"id":"DEMO5","score":{"remote":null,"coverage":0},"own_note":"","voting":{"own":null,"revealed":false},"save_version":0,"top_pick":{"own":null,"incoming":null},"name":"Belton Road, Leicester","type":"semi-detached","price":230000,"price_qualifier":"Offers in region of","bedrooms":3,"epc":"","parking":"Off-street parking explicitly advertised; Off Road Parking","council_tax":"","downstairs_wc":"","second_toilet":"","availability":"Advertised for sale; checked 2026-11-11T19:40:54.616611Z","active":true,"listing_status":"available","photo_rights":"User-stated image licensing; source access rules still apply","photo_source":"https://www.onthemarket.com/details/18806088/","research_date":"2026-11-11","source":"https://www.onthemarket.com/details/18806088/","photo_url":"https://media.onthemarket.com/properties/18806088/1651111145/image-0-1024x1024.jpg","gallery":["https://media.onthemarket.com/properties/18806088/1651111145/image-0-1024x1024.jpg","https://media.onthemarket.com/properties/18806088/1651111145/image-1-1024x1024.jpg","https://media.onthemarket.com/properties/18806088/1651111145/image-2-1024x1024.jpg","https://media.onthemarket.com/properties/18806088/1651111145/image-3-1024x1024.jpg","https://media.onthemarket.com/properties/18806088/1651111145/image-4-1024x1024.jpg","https://media.onthemarket.com/properties/18806088/1651111145/image-5-1024x1024.jpg","https://media.onthemarket.com/properties/18806088/1651111145/image-6-1024x1024.jpg","https://media.onthemarket.com/properties/18806088/1651111145/image-7-1024x1024.jpg","https://media.onthemarket.com/properties/18806088/1651111145/image-8-1024x1024.jpg","https://media.onthemarket.com/properties/18806088/1651111145/image-9-1024x1024.jpg","https://media.onthemarket.com/properties/18806088/1651111145/image-10-1024x1024.jpg","https://media.onthemarket.com/properties/18806088/1651111145/image-11-1024x1024.jpg","https://media.onthemarket.com/properties/18806088/1651111145/image-12-1024x1024.jpg","https://media.onthemarket.com/properties/18806088/1651111145/image-13-1024x1024.jpg","https://media.onthemarket.com/properties/18806088/1651111145/image-14-1024x1024.jpg"],"documents":[{"label":"Floor plan","url":"https://media.onthemarket.com/properties/18806088/1651111145/floor-plan-0-1024x1024.jpg"},{"label":"PDF Property Particulars","url":"https://media.onthemarket.com/properties/18806088/1651111145/document-0.pdf"},{"label":"Listing EPC / plan — not independently matched","url":"https://media.onthemarket.com/properties/18806088/1651111145/epc-graph-0-1024x1024.gif"}],"local_checks":{"checks":[{"title":"Broadband coverage in the local area","text":"Superfast: 100% of local homes. Gigabit: 100%. This is postcode coverage, not a confirmed service for this house. Gigabit does not necessarily mean full fibre.","url":"https://www.ofcom.org.uk/phones-and-broadband/coverage-and-speeds/connected-nations-update-spring-2026","label":"See the source","status":"area_context","scope":"residential postcode","checked_at":"2026-11-11T19:50:18.105865+00:00","dataset_date":"2026-01","coverage_postcode":"LE32GD","location_precision":"postcode","location_label":"LE3 2GD","location_source":"https://api.postcodes.io/postcodes/LE32GD"},{"title":"Mobile coverage in the local area","text":"Across BLABY, all four networks predict 4G coverage at 91.69% of premises indoors and 100% outdoors. This is council-area coverage, not a signal check at this house or a prediction for your chosen network.","url":"https://www.ofcom.org.uk/phones-and-broadband/coverage-and-speeds/connected-nations-update-spring-2026","label":"See the source","status":"area_context","scope":"local authority","checked_at":"2026-11-11T19:50:18.105865+00:00","dataset_date":"2026-01","location_precision":"postcode","location_label":"LE3 2GD","location_source":"https://api.postcodes.io/postcodes/LE32GD"},{"title":"Full fibre in the wider area","text":"Full fibre is available to 91.9% of homes across BLABY. The postcode dataset does not publish full-fibre availability, so this wider figure does not confirm it at this house.","url":"https://www.ofcom.org.uk/phones-and-broadband/coverage-and-speeds/connected-nations-update-spring-2026","label":"See the source","status":"area_context","scope":"local authority","checked_at":"2026-11-11T19:50:18.105865+00:00","dataset_date":"2026-01","location_precision":"postcode","location_label":"LE3 2GD","location_source":"https://api.postcodes.io/postcodes/LE32GD"},{"title":"Recent sales nearby","text":"9 Iris Avenue: £222,000 (2026-08-27); 22 Ashlyns Rise: £232,000 (2026-08-26); 22 Keswick Close: £260,000 (2026-08-24); 2 Anthony Street: £225,000 (2026-08-24); 35 Fairhaven Road: £368,000 (2026-08-24) — same broad house type, sold within the last two years. Size and condition may differ. This is a small sample, not a valuation. Official sales snapshot collected 2026-10-24. Registration data can lag behind sales. Contains HM Land Registry data © Crown copyright and database right 2021. This data is licensed under the Open Government Licence v3.0.","url":"https://www.gov.uk/government/statistical-data-sets/price-paid-data-yearly-file","label":"See the source","status":"area_context","scope":"same named town or village","checked_at":"2026-11-11T19:50:18.105865+00:00","sales":[{"price":"222000","date":"2026-08-27","postcode":"LE4 4HP","type":"S","number":"9","street":"IRIS AVENUE","locality":"BIRSTALL","town":"LEICESTER"},{"price":"232000","date":"2026-08-26","postcode":"LE3 6SA","type":"S","number":"22","street":"ASHLYNS RISE","locality":"","town":"LEICESTER"},{"price":"260000","date":"2026-08-24","postcode":"LE4 4FS","type":"S","number":"22","street":"KESWICK CLOSE","locality":"BIRSTALL","town":"LEICESTER"},{"price":"225000","date":"2026-08-24","postcode":"LE7 7PA","type":"S","number":"2","street":"ANTHONY STREET","locality":"ROTHLEY","town":"LEICESTER"},{"price":"368000","date":"2026-08-24","postcode":"LE7 7TF","type":"S","number":"35","street":"FAIRHAVEN ROAD","locality":"ANSTEY","town":"LEICESTER"}],"dataset_date":"2026-10-24","attribution":"Contains HM Land Registry data © Crown copyright and database right 2021. This data is licensed under the Open Government Licence v3.0.","location_precision":"postcode","location_label":"LE3 2GD","location_source":"https://api.postcodes.io/postcodes/LE32GD"},{"title":"Crime in the local area","text":"2,632 recorded offences and 475 antisocial-behaviour reports across 12 returned months (2025-10 to 2026-09), within one mile of the postcode centre at LE3 2GD. Locations are approximate. These counts are not adjusted for population and are not a safety rating.","url":"https://data.police.uk/docs/method/crime-street/","label":"See the source","status":"area_context","scope":"one mile around postcode centre","checked_at":"2026-11-11T19:50:18.105865+00:00","months":[{"month":"2026-09","offences":202,"asb":34,"categories":{"bicycle-theft":5,"burglary":5,"criminal-damage-arson":29,"drugs":7,"other-theft":18,"possession-of-weapons":1,"public-order":24,"robbery":2,"shoplifting":12,"theft-from-the-person":2,"vehicle-crime":16,"violent-crime":75,"other-crime":6}},{"month":"2026-08","offences":268,"asb":62,"categories":{"bicycle-theft":7,"burglary":11,"criminal-damage-arson":41,"drugs":7,"other-theft":19,"possession-of-weapons":3,"public-order":18,"robbery":6,"shoplifting":15,"vehicle-crime":15,"violent-crime":119,"other-crime":7}},{"month":"2026-07","offences":260,"asb":50,"categories":{"bicycle-theft":6,"burglary":7,"criminal-damage-arson":29,"drugs":15,"other-theft":20,"possession-of-weapons":6,"public-order":31,"robbery":2,"shoplifting":13,"theft-from-the-person":1,"vehicle-crime":29,"violent-crime":89,"other-crime":12}},{"month":"2026-06","offences":199,"asb":47,"categories":{"bicycle-theft":1,"burglary":6,"criminal-damage-arson":29,"drugs":2,"other-theft":18,"possession-of-weapons":2,"public-order":20,"robbery":1,"shoplifting":14,"vehicle-crime":20,"violent-crime":80,"other-crime":6}},{"month":"2026-05","offences":204,"asb":34,"categories":{"bicycle-theft":4,"burglary":7,"criminal-damage-arson":24,"drugs":8,"other-theft":12,"possession-of-weapons":1,"public-order":24,"robbery":2,"shoplifting":14,"theft-from-the-person":2,"vehicle-crime":20,"violent-crime":80,"other-crime":6}},{"month":"2026-04","offences":216,"asb":34,"categories":{"bicycle-theft":2,"burglary":8,"criminal-damage-arson":27,"drugs":12,"other-theft":10,"possession-of-weapons":4,"public-order":20,"robbery":7,"shoplifting":14,"theft-from-the-person":2,"vehicle-crime":16,"violent-crime":91,"other-crime":3}},{"month":"2026-03","offences":225,"asb":32,"categories":{"burglary":6,"criminal-damage-arson":45,"drugs":16,"other-theft":9,"possession-of-weapons":5,"public-order":19,"shoplifting":12,"theft-from-the-person":1,"vehicle-crime":14,"violent-crime":94,"other-crime":4}},{"month":"2026-02","offences":203,"asb":23,"categories":{"bicycle-theft":1,"burglary":9,"criminal-damage-arson":16,"drugs":11,"other-theft":8,"possession-of-weapons":5,"public-order":23,"robbery":3,"shoplifting":20,"vehicle-crime":24,"violent-crime":77,"other-crime":6}},{"month":"2026-01","offences":215,"asb":39,"categories":{"bicycle-theft":2,"burglary":15,"criminal-damage-arson":22,"drugs":10,"other-theft":21,"possession-of-weapons":4,"public-order":14,"robbery":5,"shoplifting":10,"theft-from-the-person":4,"vehicle-crime":17,"violent-crime":87,"other-crime":4}},{"month":"2025-12","offences":188,"asb":40,"categories":{"bicycle-theft":1,"burglary":8,"criminal-damage-arson":30,"drugs":3,"other-theft":12,"possession-of-weapons":1,"public-order":22,"robbery":1,"shoplifting":17,"theft-from-the-person":2,"vehicle-crime":15,"violent-crime":73,"other-crime":3}},{"month":"2025-11","offences":191,"asb":34,"categories":{"burglary":11,"criminal-damage-arson":22,"drugs":7,"other-theft":13,"possession-of-weapons":4,"public-order":18,"shoplifting":11,"vehicle-crime":13,"violent-crime":89,"other-crime":3}},{"month":"2025-10","offences":261,"asb":46,"categories":{"bicycle-theft":3,"burglary":12,"criminal-damage-arson":24,"drugs":12,"other-theft":16,"possession-of-weapons":2,"public-order":30,"robbery":3,"shoplifting":19,"vehicle-crime":25,"violent-crime":112,"other-crime":3}}],"location_basis":"postcode centre","research_postcode":"LE32GD","research_centre":[52.61308,-1.17038],"location_precision":"postcode","location_label":"LE3 2GD","location_source":"https://api.postcodes.io/postcodes/LE32GD"}]},"amenities":[{"osm_id":"1674992764","kind":"pub","name":"The Lost Bar","distance_m":1950,"basis":"postcode reference point","source":"https://www.openstreetmap.org/copyright","dataset_date":"2026-10-27"},{"osm_id":"559299006","kind":"convenience","name":"Londis Ayston Road","distance_m":144,"basis":"postcode reference point","source":"https://www.openstreetmap.org/copyright","dataset_date":"2026-10-27"},{"osm_id":"581076131","kind":"pharmacy","name":"Newell Chemist","distance_m":630,"basis":"postcode reference point","source":"https://www.openstreetmap.org/copyright","dataset_date":"2026-10-27"},{"osm_id":"7707330019","kind":"supermarket","name":"Euro Market (U Grubego)","distance_m":1549,"basis":"postcode reference point","source":"https://www.openstreetmap.org/copyright","dataset_date":"2026-10-27"}],"mapped_railway_estimate":{"verified":false,"estimate":true,"basis":"street","geometry_only":true,"includes_stations":false,"distance_min_m":1460,"distance_max_m":1700,"source":"https://www.openstreetmap.org/copyright","measured_at":"2026-10-27T08:35:29.909084+00:00","method":"Whole mapped street sampled every 10m, plus the existing 55m allowance; extract boundary limits applied."},"main_road_info":{"name":"Narborough Road South","fclass":"primary","source":"https://www.openstreetmap.org/copyright"},"crime_breakdown":{"recorded_offences":2632,"asb":475,"categories":{"bicycle-theft":32,"burglary":105,"criminal-damage-arson":338,"drugs":110,"other-theft":176,"possession-of-weapons":38,"public-order":263,"robbery":32,"shoplifting":171,"theft-from-the-person":14,"vehicle-crime":224,"violent-crime":1066,"other-crime":63},"months":["2026-09","2026-08","2026-07","2026-06","2026-05","2026-04","2026-03","2026-02","2026-01","2025-12","2025-11","2025-10"],"radius_miles":1,"source":"https://data.police.uk/docs/method/crime-street/","location_basis":"postcode centre"},"proximity":{"road":{"verified":false,"estimate":true,"basis":"street","geometry_only":true,"includes_stations":false,"distance_min_m":170,"distance_max_m":290,"source":"https://www.openstreetmap.org/copyright","measured_at":"2026-10-27T08:35:29.909084+00:00","method":"Whole mapped street sampled every 10m, plus the existing 55m allowance; extract boundary limits applied."},"rail":{"verified":false,"estimate":true,"basis":"street","geometry_only":true,"includes_stations":false,"distance_min_m":1460,"distance_max_m":1700,"source":"https://www.openstreetmap.org/copyright","measured_at":"2026-10-27T08:35:29.909084+00:00","method":"Whole mapped street sampled every 10m, plus the existing 55m allowance; extract boundary limits applied."}},"agent_description":"A 3-bedroom semi detached in Leicester. Browse the photos and floor plan, or open the original listing for the full details.","description_source":"https://www.onthemarket.com/details/18806088/"}];
// Public static demo: every interaction below is page memory only.
data={demo:true,person:'Demo',properties:structuredClone(DEMO_HOMES)};
token='';filter='all';activeId=data.properties[0]?.id||null;
rpc=async function(action,extra={}){
 if(action==='list')return data;
 const p=data.properties.find(p=>p.id===extra.id);if(!p)throw Error('This home is not in the demo.');
 if(action==='vote'&&['Love',"Don't Know",'Reject'].includes(extra.value))p.voting={own:extra.value,revealed:false};
 else if(action!=='note')throw Error('That action isn’t part of this demo.');
 if(Object.hasOwn(extra,'note'))p.own_note=String(extra.note).slice(0,2000);
 return data;
};
load=async function(action='list',extra={}){await rpc(action,extra);render();return true;};
items=()=>data.properties.filter(p=>filter==='reviewed'?p.voting.own===voteTab:!p.voting.own);
personalNote=function(p){
 const panel=el('div',undefined,'personal-note'),label=el('label','Try a note'),input=el('textarea'),hint=el('small','This stays on screen for this visit only.');
 input.id='demo-note-'+p.id;input.rows=3;input.maxLength=2000;input.value=noteDrafts[p.id]??p.own_note??'';input.placeholder='What do you think of this one?';label.htmlFor=input.id;
 input.oninput=()=>{noteDrafts[p.id]=input.value;};
 const save=el('button','Try note','save-note');save.type='button';save.onclick=()=>{p.own_note=input.value;delete noteDrafts[p.id];hint.textContent='Demo note added. Refreshing will clear it.';toast('Demo only — nothing is saved.');};
 panel.append(label,input,save,hint);return panel;
};
vote=async function(value){
 const p=data.properties.find(p=>p.id===activeId);if(!p)return;
 await rpc('vote',{id:p.id,value,note:noteDrafts[p.id]??p.own_note??''});delete noteDrafts[p.id];activeId=null;cardFromList=false;paintedFingerprint='';render();toast('Demo choice only — nothing is saved.');window.scrollTo({top:0,behavior:'instant'});
};
function resetDemo(){data.properties=structuredClone(DEMO_HOMES);for(const key of Object.keys(noteDrafts))delete noteDrafts[key];filter='all';activeId=data.properties[0]?.id;cardFromList=false;paintedFingerprint='';render();window.scrollTo({top:0,behavior:'instant'});}
const demoBaseRender=render;
render=function(){
 demoBaseRender();$('status').textContent='';$('identity').textContent='Demo';$('identity').title='No sign-in. Nothing is saved.';$('avatar').textContent='D';$('refresh').hidden=true;
 document.querySelector('[data-filter="mutual"]').hidden=true;document.querySelector('.toolbar').hidden=false;document.querySelector('.toolbar').style.removeProperty('display');document.querySelector('.pagination').hidden=true;
 const notice=document.querySelector('.demo-notice');if(notice){notice.className='demo-notice';notice.replaceChildren(el('strong','Have a look around'),el('span','Try the photos, notes and choices. Nothing is saved.'));}
 let nav=document.querySelector('.demo-browse-nav');if(!nav){nav=el('div',undefined,'demo-browse-nav');document.querySelector('.deck-heading').before(nav);}nav.replaceChildren();nav.hidden=filter!=='all';
 const list=items(),index=list.findIndex(p=>p.id===activeId),previous=el('button','Previous'),count=el('span',list.length?(index+1)+' of '+list.length+' homes':'You’ve seen the sample homes'),next=el('button','Next home');
 previous.type=next.type='button';previous.disabled=index<=0;next.disabled=index<0||index>=list.length-1;previous.onclick=()=>change(-1);next.onclick=()=>change(1);nav.append(previous,count,next);
 let restart=document.querySelector('.demo-restart');if(!restart){restart=el('button','Start again','demo-restart');restart.type='button';restart.onclick=resetDemo;document.querySelector('main').append(restart);}
 if(!list.length&&filter==='all'){const empty=$('homes').querySelector('.empty');if(empty){empty.replaceChildren(el('h2','That’s the demo!'),el('p','Your choices and notes disappear when you refresh. You can start again whenever you like.'));}}
};
render();
