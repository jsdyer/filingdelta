import { matches } from './directory.mjs';
import { periodsFor, difference, compactNumber, durationDays, csv, safeSourceURL, metricLabel, orderedMetrics } from './model.mjs';
const $ = id => document.getElementById(id);
const typeLabels = { annual:'Annual (~12 months)',quarter:'About 3 months',half:'About 6 months',nine:'About 9 months',instant:'Point in time',other:'Other duration' };
let data, manifest, company, metric, periods=[], shownPeriods=12, shownFilings=9, shownChanges=6;
let requestSequence = 0, activeCapturePath = '';

const el = (tag, text, cls) => { const n=document.createElement(tag); if(text!==undefined)n.textContent=text; if(cls)n.className=cls; return n; };
const date = value => value ? new Intl.DateTimeFormat('en-CA',{year:'numeric',month:'short',day:'numeric',timeZone:'UTC'}).format(new Date(value.length===10 ? value+'T00:00:00Z' : value)) : 'Not supplied';
const exact = (value,unit) => value===null ? 'Ambiguous source values' : `${unit} ${new Intl.NumberFormat('en-CA',{maximumFractionDigits:4}).format(value)}`;
const periodLabel = p => p.start ? `${p.start} → ${p.end}` : `At ${p.end}`;
const periodDescription = p => p.start ? `${durationDays(p.start,p.end)} days · ${p.start} to ${p.end}` : `Balance at ${p.end}`;
function link(text,url,cls='') { const a=el('a',text,cls); const safe=safeSourceURL(url); if(safe){a.href=safe;a.target='_blank';a.rel='noopener noreferrer';} return a; }
function setSource(id,point){ const a=$(id),url=point&&safeSourceURL(point.url); a.hidden=!url; if(url){a.href=url;a.target='_blank';a.rel='noopener noreferrer';} }
function options(id,values,selected){const s=$(id);s.replaceChildren();for(const [value,label] of values){const o=el('option',label);o.value=value;s.append(o);}if(values.some(v=>v[0]===selected))s.value=selected;}
function download(name,content,type){const a=el('a');const url=URL.createObjectURL(new Blob([content],{type}));a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);}
function notify(message,error=false){$('status').textContent=message;$('status').classList.toggle('error',error);}
async function getJSON(path){
  const response=await fetch('./data/'+path);
  if(!response.ok)throw new Error('Data unavailable (HTTP '+response.status+').');
  return response.json();
}
async function detail(snapshot,entry){
  if(snapshot.schemaVersion===1)return entry;
  if(!/^[a-f0-9]{64}$/.test(entry.digest))throw new Error('Invalid company reference.');
  const response=await fetch('./data/companies/'+entry.digest+'.bin');
  if(!response.ok)throw new Error('Company file unavailable (HTTP '+response.status+').');
  const stream=response.body.pipeThrough(new DecompressionStream('gzip'));
  const record=await new Response(stream).json();
  if(record.cik!==entry.cik||!record.metrics?.length||record.filings?.length!==entry.filingCount)throw new Error('Incomplete company record.');
  return {...record,sources:entry.sources,capturedAt:snapshot.capturedAt};
}
function loading(message){
  $('loadNote').textContent=message;
  $('loadNote').classList.remove('error');
}
function failed(sequence,error){
  if(sequence!==requestSequence)return;
  $('capture').value=activeCapturePath;
  $('loadNote').textContent='Could not open this selection. '+error.message+(company?' Still showing '+company.displayName+'.':' Try reloading the page.');
  $('loadNote').classList.add('error');
  if(!company)$('companyName').textContent='Collection unavailable';
}
async function loadCapture(path,requested=company?.cik){
  const sequence=++requestSequence;
  loading('Loading SEC records…');
  try{
    if(!/^history\/[0-9T\-Z]+\.json$/.test(path))throw new Error('Unexpected capture path.');
    const next=await getJSON(path);
    if(![1,2].includes(next.schemaVersion)||!next.companies?.length)throw new Error('Unsupported capture format.');
    if(sequence!==requestSequence)return;
    const match=next.companies.find(c=>c.cik===requested);
    const record=await detail(next,match||next.companies[0]);
    if(sequence!==requestSequence)return;
    activeCapturePath=path;
    data=next;
    $('capture').value=path;
    $('companyCount').textContent=data.companies.length;
    $('filingCount').textContent=data.companies.reduce((a,c)=>a+(c.filingCount??c.filings.length),0).toLocaleString();
    $('captureCount').textContent=manifest.captures.length;
    $('snapshotNote').textContent='Earlier collections retain the companies covered on that date. The collection timestamp marks the start of the download run.';
    $('companySearch').value='';
    $('country').value='';
    showCompany(record);
    renderCompanies();
    loading(requested&&!match?'That company is absent from this collection. Showing '+record.displayName+'.':'');
    notify('SEC collection started '+date(data.capturedAt)+' at '+data.capturedAt.slice(11,16)+' UTC.');
  }catch(error){failed(sequence,error);}
}
function renderCompanies(){
  if(!data)return;
  const results=matches(data.companies,$('companySearch').value,$('country').value);
  $('resultCount').textContent=results.length+' of '+data.companies.length+' companies';
  const container=$('companies');
  container.replaceChildren();
  for(const c of results){
    const button=el('button',undefined,'company-button');
    button.type='button';
    button.dataset.cik=c.cik;
    button.setAttribute('aria-pressed',String(c.cik===company.cik));
    button.append(el('strong',c.displayName),el('span',(c.tickers.slice(0,2).join(' / ')||'SEC FILER')+' · '+c.country));
    button.addEventListener('click',()=>selectCompany(c));
    container.append(button);
  }
  if(!results.length)container.append(el('p','No match in this collection. Try a shorter name, both countries or a newer date.','small-note'));
  container.scrollTop=0;
}
async function selectCompany(entry){
  const sequence=++requestSequence;
  $('capture').value=activeCapturePath;
  loading('Opening '+entry.displayName+'…');
  try{
    const record=await detail(data,entry);
    if(sequence!==requestSequence)return;
    showCompany(record);
    loading('');
    $('companyName').focus({preventScroll:true});
    if(matchMedia('(max-width:800px)').matches)$('companyName').scrollIntoView({block:'start'});
  }catch(error){failed(sequence,error);}
}
function showCompany(record){
  const firstLoad=!company;
  company=record;
  shownFilings=9;
  for(const button of $('companies').querySelectorAll('button'))button.setAttribute('aria-pressed',String(button.dataset.cik===company.cik));
  const url=new URL(location.href);
  const shared=firstLoad && url.searchParams.has('fdMetric') ? new URLSearchParams(url.search) : null;
  url.searchParams.set('cik',company.cik);
  url.searchParams.set('capture',activeCapturePath.slice(8,-5));
  for(const key of pairKeys)url.searchParams.delete(key);
  $('companyLink').href=url.pathname+url.search+'#workspace';
  // Ordinary bookmarks follow the newest data. Explicit dated links stay pinned.
  if(activeCapturePath===manifest.latest&&!new URL(location.href).searchParams.has('capture'))url.searchParams.delete('capture');
  history.replaceState(null,'',url);
  $('previousPeriod').replaceChildren();
  $('companyName').textContent=company.displayName;$('companyMeta').textContent=company.country+' / SEC REPORTING COMPANY';
  const banks = {
    "0001000275": "Royal Bank of Canada",
    "0000947263": "TD Bank Group",
    "0000927971": "Bank of Montreal",
    "0001045520": "Canadian Imperial Bank of Commerce",
    "0000009631": "Bank of Nova Scotia (The)"
};
  const bank=banks[company.cik];
  $('bankContext').hidden=!bank;
  if(bank){
    $('bankLink').href='https://coolcode.ca/obsiledger/#'+new URLSearchParams({firm:bank,metric:'1'});
    $('bankLink').textContent='See '+bank+' in OBSI Ledger';
  }else $('bankLink').removeAttribute('href');
  $('companyIdentity').textContent=`${company.name} · CIK ${company.cik}`;
  $('companySource').href=`https://www.sec.gov/edgar/browse/?CIK=${company.cik}&owner=exclude`;
  const ordered=orderedMetrics(company.metrics);
  options('metric',ordered.map(m=>[m.id,metricLabel(m)]));
  options('filingForm',[['all','All selected forms'],...[...new Set(company.filings.map(f=>f.form))].sort().map(f=>[f,f])]);
  selectMetric();renderFilings();renderProvenance();
  if(shared){
    const restored=restorePair(shared);
    if(!restored){
      $('metric').selectedIndex=0;
      $('previousPeriod').replaceChildren();
      selectMetric();
      $('copyResult').textContent='The linked comparison is unavailable in this collection. Showing the default periods.';
    }
    if(location.hash==='#comparison')$('comparison').scrollIntoView({block:'start',behavior:'instant'});
  }
}
// Only the explicit comparison link pins the measure and pair. Search text stays local.
const pairKeys=['fdMetric','fdUnit','fdBasis','fdPeriod','fdBase'];
const pairFields=['metric','unit','periodType','currentPeriod','previousPeriod'];
function pairURL(){
  const url=new URL(location.pathname,location.origin);
  url.searchParams.set('capture',activeCapturePath.slice(8,-5));
  url.searchParams.set('cik',company.cik);
  pairFields.forEach((id,i)=>url.searchParams.set(pairKeys[i],$(id).value));
  url.hash='comparison';
  return url;
}
function restorePair(params){
  if(params.get('capture')!==activeCapturePath.slice(8,-5)||params.get('cik')!==company.cik)return false;
  const actions=[selectMetric,selectUnit,selectType,selectCurrent,renderComparison];
  for(const [i,id] of pairFields.entries()){
    const value=params.get(pairKeys[i]);
    if(![...$(id).options].some(o=>o.value===value))return false;
    $(id).value=value;
    actions[i]();
  }
  history.replaceState(null,'',pairURL());
  return true;
}

function selectMetric(){metric=company.metrics.find(m=>m.id===$('metric').value);options('unit',[...new Set(metric.facts.map(f=>f.unit))].sort().map(v=>[v,v]));$('conceptDescription').textContent=metric.id;$('conceptDescription').title=metric.description||'';selectUnit();}
function selectUnit(){const all=periodsFor(metric,$('unit').value);const available=new Set(all.map(p=>p.type));options('periodType',Object.keys(typeLabels).filter(k=>available.has(k)).map(k=>[k,typeLabels[k]]));selectType();}
function selectType(){shownPeriods=12;shownChanges=6;periods=periodsFor(metric,$('unit').value).filter(p=>p.type===$('periodType').value);options('currentPeriod',periods.map(p=>[p.key,periodLabel(p)]));selectCurrent();renderHistory();renderChanges();}
function selectCurrent(){const old=$('previousPeriod').value;const choices=periods.filter(p=>p.key!==$('currentPeriod').value);options('previousPeriod',choices.map(p=>[p.key,periodLabel(p)]),old);if(!choices.length)options('previousPeriod',[['','No other comparable period']]);renderComparison();}
function renderComparison(){
  const current=periods.find(p=>p.key===$('currentPeriod').value),previous=periods.find(p=>p.key===$('previousPeriod').value);
  for(const [prefix,point] of [['current',current],['previous',previous]]){
    $(prefix+'Value').textContent=point?compactNumber(point.value,point.unit):'Unavailable';
    $(prefix+'Value').title=point?exact(point.value,point.unit):'';
    $(prefix+'Details').textContent=point?`${periodDescription(point)}. Latest report: ${point.last.form}, filed ${date(point.last.filed)}.`:'No second period on this basis.';
    setSource(prefix+'Source',point?.last);
  }
  $('swap').disabled=!previous;
  $('copyPair').disabled=!current;
  $('copyResult').replaceChildren();
  if(new URL(location.href).searchParams.has('fdMetric')){
    const url=pairURL();
    url.hash=location.hash;
    history.replaceState(null,'',url);
  }
  updateHighlights();
  const delta=difference(current,previous);
  $('deltaValue').textContent=delta?`${delta.amount>0?'+':''}${compactNumber(delta.amount,current.unit)}`:'Not comparable';
  $('chartPair').textContent=current&&previous?
    `A (${current.end}) − B (${previous.end}) = ${$('deltaValue').textContent}`:'No second period on this basis.';
  $('deltaDetails').textContent=delta?(delta.percent===null?'No percentage: the comparison value is zero.':`${delta.percent>0?'+':''}${delta.percent.toFixed(2)}% of the absolute comparison value.`):'Choose two unambiguous periods of similar duration in the same currency.';
  const ambiguous=current?.value===null||previous?.value===null;
  $('comparisonNote').textContent=ambiguous?
    'The latest filing for one or both periods reports multiple values for this exact period. Inspect the source. The difference is withheld.':
    current?.ambiguous||previous?.ambiguous?
      'An earlier filing reported multiple values for this period. The comparison uses the latest reported values. Check the original filings for context.':
      'Values come from the latest filing in this capture for each period, which may differ from what was first reported. Compare the exact dates and accounting context before interpreting a change.';
}
function updateHighlights(){
  for(const item of document.querySelectorAll('[data-period]')){
    const state=item.dataset.period===$('currentPeriod').value?'selected':
      item.dataset.period===$('previousPeriod').value?'relative':'';
    item.dataset.role=state;
    if(item.classList.contains('bar-row')){
      item.setAttribute('aria-pressed',String(state==='selected'));
      item.querySelector('.point-flag').textContent=state==='selected'?'A':state==='relative'?'B':'';
    }
  }
}
function choosePoint(point){
  const old=$('currentPeriod').value;
  const reverse=point.key===$('previousPeriod').value;
  $('currentPeriod').value=point.key;
  selectCurrent();
  if(reverse){
    $('previousPeriod').value=old;
    renderComparison();
  }
}
function showChanged(period){
  const index=periods.filter(p=>p.changed).findIndex(p=>p.key===period.key);
  if(index<0)return;
  if(index>=shownChanges){shownChanges=Infinity;renderChanges();}
  const item=$('changes').querySelectorAll('details')[index];
  item.open=true;
  item.querySelector('summary').focus({preventScroll:true});
  item.parentElement.scrollIntoView({block:'start'});
}
function renderHistory(){
  const chart=$('chart');chart.replaceChildren();
  const points=periods.filter(p=>p.value!==null).slice(0,10);
  $('chartScope').textContent=points.length ?
    'Latest reported values · '+$('unit').value+' · '+points.length+(points.length===1?' period':' most recent periods with a single latest value') : '';
  $('chartKey').hidden=!points.length;
  if(!points.length)chart.append(el('p','No unambiguous figures for this selection.'));
  const min=Math.min(0,...points.map(p=>p.value)),max=Math.max(0,...points.map(p=>p.value));
  const range=max-min||1;
  chart.style.setProperty('--zero',(-min/range*100)+'%');
  for(const point of points){
    const row=el('button',undefined,'bar-row');
    row.type='button';row.dataset.period=point.key;
    const label=periodLabel(point)+' · '+exact(point.value,point.unit);
    row.title=label;
    row.setAttribute('aria-label','Select '+label);
    const track=el('span',undefined,'plot');
    const bar=el('span',undefined,'bar');
    bar.style.width=(100*Math.abs(point.value)/range)+'%';
    bar.style.left=(100*(Math.min(0,point.value)-min)/range)+'%';
    track.append(bar);
    row.append(el('span','','point-flag'),el('span',point.end,'point-end'),track,el('span',compactNumber(point.value),'point-value'));
    row.addEventListener('click',()=>choosePoint(point));
    chart.append(row);
  }
  const body=$('periodRows');body.replaceChildren();
  for(const p of periods.slice(0,shownPeriods)){
    const row=el('tr'),pCell=el('td',p.end);pCell.append(el('small',p.start?`${p.start} · ${durationDays(p.start,p.end)} days`:'Point in time'));
    row.dataset.period=p.key;
    const value=el('td',exact(p.value,p.unit));const filed=el('td',p.last.filed);filed.append(el('small',p.last.form));
    const evidence=el('td');evidence.append(link('Source',p.last.url));if(p.changed){
      const inspect=el('button',p.ambiguous?'Review ambiguity ↓':'Inspect changes ↓','change-badge');
      inspect.type='button';
      inspect.setAttribute('aria-label','Inspect reported values for '+periodLabel(p));
      inspect.addEventListener('click',()=>showChanged(p));
      evidence.append(inspect);
    }else evidence.append(el('small',`${p.filingCount} filing${p.filingCount===1?'':'s'}`));row.append(pCell,value,filed,evidence);body.append(row);
  }
  updateHighlights();
  $('morePeriods').hidden=periods.length<=shownPeriods;$('morePeriods').textContent=`Show all ${periods.length} periods ↓`;
}
function renderChanges(){
  const changed=periods.filter(p=>p.changed),container=$('changes');container.replaceChildren();$('changesCount').textContent=`${changed.length} changed period${changed.length===1?'':'s'}`;
  $('trace').textContent=changed.length ? $('changesCount').textContent+' ↓' : 'See recent filings ↓';
  $('trace').href=changed.length ? '#changesTitle' : '#filingsTitle';
  if(!changed.length){container.append(el('div','No differing values found for this concept, currency and period basis in the retained SEC records. This does not establish that no restatements occurred.','empty'));return;}
  for(const p of changed.slice(0,shownChanges)){
    const card=el('article',undefined,'change-card');card.append(el('span',p.ambiguous?'CONTEXT NEEDS REVIEW':'EXACT PERIOD / DIFFERENT VALUES','eyebrow'),el('h3',periodLabel(p)));
    const values=el('div',undefined,'change-values');values.append(el('span',compactNumber(p.firstValue)),el('span','→'),el('span',compactNumber(p.value)));card.append(values,el('p',`${p.unit} · ${p.filingCount} filings · First: ${p.first.filed} · Latest: ${p.last.filed}`));
    const details=el('details');details.append(el('summary','Inspect reported values & filings'));const list=el('ul');for(const r of p.records){const item=el('li',`${r.filed} · ${exact(r.value,r.unit)} · `);item.append(link(r.form,r.url));list.append(item);}details.append(list);card.append(details);container.append(card);
  }
  if(changed.length>shownChanges){const more=el('button',`Show all ${changed.length} changed periods ↓`,'text-button');more.type='button';more.addEventListener('click',()=>{shownChanges=Infinity;renderChanges();});container.append(more);}
}
function renderFilings(){const all=company.filings.filter(f=>$('filingForm').value==='all'||f.form===$('filingForm').value),container=$('filings');container.replaceChildren();for(const f of all.slice(0,shownFilings)){const card=el('article',undefined,'filing-card'),top=el('div',undefined,'filing-card-top');top.append(el('span',f.form,'filing-form'),el('time',date(f.filed)));card.append(top,el('p',f.period?`Report period: ${f.period}`:'Report period not supplied'),el('small',f.accession),link('Read original filing',f.url));container.append(card);}if(!all.length)container.append(el('p','No filings of this form in the recent submission window.','empty'));$('moreFilings').hidden=all.length<=shownFilings;$('moreFilings').textContent=`Show more (${Math.max(0,all.length-shownFilings)} remaining) ↓`;}
function renderProvenance(){const box=$('provenance');box.replaceChildren(el('p',`Selected company source receipts · Collection started ${company.capturedAt}`));for(const source of company.sources){const p=el('p');p.append(link(source.url.includes('companyfacts')?'Company Facts JSON':'Submissions JSON',source.url),el('br'),el('code',`SHA-256 ${source.sha256}`));box.append(p);}}
$('swap').addEventListener('click',()=>{
  const previous=periods.find(p=>p.key===$('previousPeriod').value);
  if(previous)choosePoint(previous);
});
$('copyPair').addEventListener('click',async()=>{
  const url=pairURL().href;
  try{
    await navigator.clipboard.writeText(url);
    if(pairURL().href===url)$('copyResult').textContent='Comparison link copied.';
  }catch{
    if(pairURL().href!==url)return;
    const a=el('a','Open or copy this comparison');
    a.href=url;
    $('copyResult').replaceChildren(a);
  }
});
$('companySearch').addEventListener('input',renderCompanies);
$('country').addEventListener('change',renderCompanies);
$('companySearch').addEventListener('keydown',event=>{
  if(event.key==='Enter'&&!event.isComposing)$('companies').querySelector('button')?.click();
});
$('reset').addEventListener('click',()=>{
  $('companySearch').value='';
  $('country').value='';
  renderCompanies();
  $('companySearch').focus();
});
for(const button of document.querySelectorAll('[data-example]')){
  button.addEventListener('click',()=>{
    $('companySearch').value=button.dataset.example;
    $('country').value='';
    renderCompanies();
    $('companies').querySelector('button')?.click();
  });
}
$('metric').addEventListener('change',selectMetric);$('unit').addEventListener('change',selectUnit);$('periodType').addEventListener('change',selectType);$('currentPeriod').addEventListener('change',selectCurrent);$('previousPeriod').addEventListener('change',renderComparison);
$('filingForm').addEventListener('change',()=>{shownFilings=9;renderFilings();});$('moreFilings').addEventListener('click',()=>{shownFilings+=18;renderFilings();});$('morePeriods').addEventListener('click',()=>{shownPeriods=Infinity;renderHistory();});
$('capture').addEventListener('change',()=>loadCapture($('capture').value));
$('exportCSV').addEventListener('click',()=>{if(!company)return;const rows=[['Company','CIK','Concept','Unit','Start','End','Value','Filed','Form','Accession','Source','Captured at']];for(const p of periods)for(const f of p.records)rows.push([company.name,company.cik,metric.id,f.unit,f.start,f.end,f.value,f.filed,f.form,f.accession,f.url,data.capturedAt]);download(`filingdelta-${company.cik}-${$('unit').value}.csv`,csv(rows),'text/csv;charset=utf-8');notify(`Downloaded ${rows.length-1} source fact records for the selected concept, currency and period basis.`);});
$('exportJSON').addEventListener('click',()=>{if(company)download(`filingdelta-${company.cik}-${data.capturedAt.slice(0,10)}.json`,JSON.stringify({schemaVersion:1,capturedAt:data.capturedAt,company},null,2),'application/json');});
try{const response=await fetch('./data/index.json');if(!response.ok)throw new Error(`Collection index unavailable (${response.status})`);manifest=await response.json();options('capture',manifest.captures.map(c=>[c.path,c.label.replace('T',' · ').replace(/(\d{2})(\d{2})(\d{2})Z$/,'$1:$2 UTC')] ),manifest.latest);const params=new URLSearchParams(location.search);
const requested='history/'+params.get('capture')+'.json';
const available=manifest.captures.some(c=>c.path===requested);
await loadCapture(available?requested:manifest.latest,params.get('cik')?.padStart(10,'0'));
if(data&&params.has('capture')&&!available)notify('The linked collection has expired. Showing the latest collection from '+date(data.capturedAt)+'.',true);
}catch(e){notify('The retained collection could not be loaded. Reload this page, or inspect the data files on GitHub. '+e.message,true);$('companyName').textContent='Collection unavailable';}
