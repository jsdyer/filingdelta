// Search aids only. Filing identities and displayed tickers come from the SEC.
const aliases = {
  '0001000275':['RBC','Royal Bank'],
  '0000009631':['Scotiabank'],
  '0001045520':['CIBC'],
  '0000718940':['Bell Canada'],
  '0000016868':['CNR','CN Rail'],
  '0000016875':['CP Rail','CPKC'],
  '0001618756':['Tim Hortons','Burger King'],
  '0001652044':['Google','YouTube'],
  '0001326801':['Facebook','Instagram'],
  '0000868675':['T.TO'],
  '0000733099':['RCI.B'],
  '0001067983':['Warren Buffett']
};
const fold = text => text.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]/g, '');
export function matches(companies, query, country=''){
  const raw=query.trim(), q=fold(raw);
  const found=[];
  for(const company of companies){
    if(country && company.country!==country)continue;
    const names=[company.displayName,company.name,...company.tickers,...(aliases[company.cik]||[])].map(fold);
    const exact=names.includes(q)||(/^\d{1,10}$/.test(raw)&&raw.padStart(10,'0')===company.cik);
    if(!raw || exact || (q && (names.some(name=>name.includes(q))||company.cik.includes(q)))){
      found.push({company,rank:exact?0:names.some(name=>name.startsWith(q))?1:2});
    }
  }
  return found.sort((a,b)=>a.rank-b.rank||a.company.displayName.localeCompare(b.company.displayName,'en')).map(row=>row.company);
}
