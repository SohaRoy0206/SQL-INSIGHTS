const open_=sql=>{put('draft',sql);location.href='playground.html'};
const sel=()=>DB[get('sel')]?get('sel'):'STUDENTS';
const qbtn=(sql,label='Open in playground')=>`<button class="btn btn-sm btn-outline-light" data-q="${esc(sql)}">${label}</button>`;
const tableOpts=()=>TABLES.map(t=>`<option value="${t.table_name}">${dsName(t.dataset_id)}: ${t.table_name}</option>`).join('');
const nums=(t,i)=>DB[t].rows.map(r=>r[i]).filter(x=>x!==null);
const numeric=t=>DB[t].cols.flatMap((c,i)=>!/_id$/.test(c)&&nums(t,i).every(x=>typeof x==='number')?[i]:[]);
const avg=a=>a.length?+(a.reduce((p,q)=>p+q,0)/a.length).toFixed(2):0;
const rel=l=>table(Object.keys(l[0]),l.map(Object.values));
const stat=(l,n,col)=>panel('',`<div class="stat">${l}<b>${n}</b></div>`,col);
const when=s=>new Date(s).toLocaleString('en-IN');
// rich table: cells are trusted HTML, so escape values before passing them in
const html=(cols,rows)=>`<div class="table-responsive"><table class="table table-hover align-middle"><thead><tr>${cols.map(c=>`<th>${c}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map(c=>`<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
const histTable=list=>html(['execution_id','query_name','sql_text','execution_status','rows_returned','execution_time_ms','executed_at','Actions'],list.map(h=>[h.execution_id,esc(qName(h)),`<code title="${esc(h.demo_sql_text)}">${esc(h.demo_sql_text.slice(0,45))}${h.demo_sql_text.length>45?'…':''}</code>`,`<span class="badge text-bg-${h.execution_status==='Success'?'success':'danger'}">${h.execution_status}</span>`,h.rows_returned,h.execution_time_ms,when(h.executed_at),`<button class="btn btn-sm btn-link" data-view="${h.execution_id}">Details</button>`+qbtn(h.demo_sql_text,'View query')]));
const apiErrorMessage=(error,operation='load')=>{
 if(error.status===401)return 'Sign in to access this feature. No demo records were treated as authenticated data.';
 if(error.status===503)return `Oracle integration is pending. The backend did not ${operation==='save'?'save':operation==='delete'?'delete':'return'} any records.`;
 if(error.code==='network_error')return 'Flask could not be reached. No backend data was changed.';
 return error.message||'The backend request failed.';
};
const invalidAPIResponse=()=>new window.SQLInsightsAPI.APIError('The Flask API returned data in an unexpected format.',{code:'invalid_response'});
const positiveId=value=>(typeof value==='number'&&Number.isSafeInteger(value)&&value>0)||(typeof value==='string'&&/^[1-9]\d*$/.test(value));
const optionalText=value=>typeof value==='string'&&value.trim()?value.trim():null;
const historySQL=(entry,demo)=>demo?optionalText(entry.demo_sql_text):(optionalText(entry.sql_text)||optionalText(entry.query_text)||optionalText(entry.sql));
const historyDate=value=>{
 if(value===undefined||value===null||value==='')return '—';
 const date=new Date(value);
 return Number.isNaN(date.getTime())?String(value):when(value);
};
const historyValue=(value,suffix='')=>value!==undefined&&value!==null&&value!==''&&Number.isFinite(Number(value))?`${value}${suffix}`:'—';

function addBackendStatus(){
 const header=document.querySelector('main header'),demoBadge=header.querySelector('.badge');
 const badge=(id,label)=>{const el=document.createElement('span');el.id=id;el.className='badge text-bg-secondary';el.textContent=label;el.setAttribute('role','status');header.insertBefore(el,demoBadge);return el};
 const flask=badge('flask-status','Flask: checking'),oracle=badge('oracle-status','Oracle: checking');
 const update=(el,label,variant,title)=>{el.textContent=label;el.className=`badge text-bg-${variant}`;el.title=title||''};
 window.SQLInsightsAPI.get('/api/status').then(status=>{
  update(flask,'Flask: online','success','Flask responded to the status request.');
  const connection=status&&status.oracle;
  if(connection&&connection.connected===true)update(oracle,'Oracle: connected','success','Oracle reports an active connection.');
  else if(connection&&connection.status==='pending')update(oracle,'Oracle: pending','warning','Oracle integration has not been configured.');
  else if(connection&&connection.connected===false)update(oracle,'Oracle: disconnected','danger','Oracle is configured but not connected.');
  else update(oracle,'Oracle: unknown','secondary','The status response did not include Oracle connection state.');
 }).catch(error=>{
  const responded=Number.isInteger(error.status);
  update(flask,responded?'Flask: reachable':'Flask: offline',responded?'warning':'danger',error.message);
  update(oracle,'Oracle: unknown','secondary','Oracle state is unavailable because the API status could not be read.');
 });
}

const PAGES={
dashboard(v){
 let mode='api',requestId=0,charts=[];
 v.innerHTML=panel('Dashboard <span class="badge text-bg-info ms-2">Flask API</span>',`<div class="d-flex flex-wrap gap-2"><button id="dashboard-refresh" class="btn btn-sm btn-outline-light">Refresh backend dashboard</button><button id="dashboard-demo" class="btn btn-sm btn-outline-warning">Use demo dashboard</button><button id="dashboard-api" class="btn btn-sm btn-outline-info d-none">Return to backend dashboard</button></div><div id="dashboard-message" class="small mt-3" role="status" aria-live="polite"></div>`)+`<div id="dashboard-results" class="col-12"><p class="text-secondary">Loading dashboard data…</p></div>`;
 addBackendStatus();
 const headerBadges=document.querySelectorAll('main header .badge'),headerMode=headerBadges[headerBadges.length-1];
 const setHeaderMode=label=>{if(headerMode)headerMode.textContent=label};
 const setMessage=(text,kind='secondary')=>{$('#dashboard-message').className=`small mt-3 text-${kind}`;$('#dashboard-message').textContent=text};
 const clearCharts=()=>{charts.forEach(instance=>instance.destroy());charts=[]};
 const showDemo=()=>{
  mode='demo';requestId++;$('#dashboard-refresh').disabled=false;$('#dashboard-demo').classList.add('d-none');$('#dashboard-api').classList.remove('d-none');setHeaderMode('Demo data');clearCharts();
  const executions=hist(),rows=executions.reduce((sum,entry)=>sum+entry.rows_returned,0),elapsed=avg(executions.map(entry=>entry.execution_time_ms));
  $('#dashboard-results').innerHTML=[['Datasets',DATASETS.length,'datasets'],['Database tables',TABLES.length,'datasets'],['SQL queries saved',saved().length,'saved'],['Query executions',executions.length,'history']].map(([label,value,href])=>`<div class="col-sm-6 col-xl-3"><a href="${href}.html" class="panel lift stat d-block text-reset">${label}<b>${value}</b></a></div>`).join('')+stat('Average execution time (ms)',elapsed,'col-sm-6')+stat('Total rows returned',rows,'col-sm-6')+panel('Tables in each dataset (demo)',canvas('dashboard-demo-tables'),'col-xl-8')+panel('Execution status (demo)',canvas('dashboard-demo-status'),'col-xl-4')+panel('Recent queries (demo)',histTable(executions.slice(0,5)));
  charts.push(chart('dashboard-demo-tables','bar',DATASETS.map(dataset=>dataset.dataset_name),DATASETS.map(dataset=>TABLES.filter(item=>item.dataset_id===dataset.dataset_id).length),'Tables'));
  charts.push(chart('dashboard-demo-status','doughnut',['Success','Error'],['Success','Error'].map(status=>executions.filter(entry=>entry.execution_status===status).length),'Executions'));
  setMessage('Demo mode: dashboard values and charts use browser sample data only.','warning');
 };
 const numericMetric=(value,integer=false)=>typeof value==='number'&&Number.isFinite(value)&&value>=0&&(!integer||Number.isSafeInteger(value));
 const validateArray=(value,predicate)=>Array.isArray(value)&&value.every(predicate);
 const renderBackend=(datasets,tablesByDataset,queries,stats,recent)=>{
  const tableCount=tablesByDataset.reduce((sum,entry)=>sum+entry.tables.length,0);
  const metric=value=>numericMetric(value)?value:'Not available';
  const averageTime=stats.average_execution_time_ms;
  const cards=[
   ['Datasets',datasets.length,'datasets'],
   ['Database tables',tableCount,'datasets'],
   ['SQL queries saved',queries.length,'saved'],
   ['Query executions',metric(stats.total_executions),'history']
  ].map(([label,value,href])=>`<div class="col-sm-6 col-xl-3"><a href="${href}.html" class="panel lift stat d-block text-reset">${esc(label)}<b>${esc(value)}</b></a></div>`).join('')+
   stat('Average execution time (ms)',numericMetric(averageTime)?averageTime:'Not available','col-sm-6')+
   stat('Total rows returned',metric(stats.total_rows_returned),'col-sm-6');
  const tableChart=datasets.length?panel('Tables in each dataset',canvas('dashboard-tables'),'col-xl-8'):panel('Tables in each dataset','<p class="text-secondary mb-0">No datasets were returned by the backend.</p>','col-xl-8');
  const statusChart=numericMetric(stats.successful_executions,true)&&numericMetric(stats.failed_executions,true)?panel('Execution status',canvas('dashboard-status'),'col-xl-4'):panel('Execution status','<p class="text-secondary mb-0">Execution status totals were not supplied by the backend.</p>','col-xl-4');
  const recentRows=recent.map(entry=>{
   const sql=optionalText(entry.sql_text)||optionalText(entry.query_text);
   return[esc(entry.execution_id??'—'),sql?`<code title="${esc(sql)}">${esc(sql.length>60?`${sql.slice(0,60)}…`:sql)}</code>`:'<span class="text-secondary">Query text unavailable</span>',esc(entry.execution_status??'—'),esc(historyDate(entry.executed_at))];
  });
  const recentContent=recent.length?html(['Execution','Query','Status','Executed at'],recentRows):'<p class="text-secondary mb-0">No query history was returned.</p>';
  $('#dashboard-results').innerHTML=cards+tableChart+statusChart+panel('Recent queries',recentContent);
  clearCharts();
  if(!window.Chart){setMessage('Dashboard statistics loaded, but Chart.js did not load.','warning');return}
  if(datasets.length)charts.push(chart('dashboard-tables','bar',tablesByDataset.map(entry=>entry.dataset.dataset_name),tablesByDataset.map(entry=>entry.tables.length),'Tables'));
  if(statusChart.includes('dashboard-status'))charts.push(chart('dashboard-status','doughnut',['Success','Error'],[stats.successful_executions,stats.failed_executions],'Executions'));
  setMessage('Dashboard statistics loaded from authenticated backend endpoints.','success');
 };
 const loadBackend=async()=>{
  mode='api';const current=++requestId;$('#dashboard-demo').classList.remove('d-none');$('#dashboard-api').classList.add('d-none');$('#dashboard-refresh').disabled=true;setHeaderMode('Backend API');
  $('#dashboard-results').innerHTML='<p class="text-secondary" role="status">Loading datasets, tables, saved queries and execution statistics…</p>';setMessage('Loading authenticated dashboard data...','info');clearCharts();
  try{
   const [datasets,queries,stats,recent]=await Promise.all([
    window.SQLInsightsAPI.get('/api/datasets'),
    window.SQLInsightsAPI.get('/api/queries'),
    window.SQLInsightsAPI.get('/api/history/stats'),
    window.SQLInsightsAPI.get('/api/history?limit=5&offset=0')
   ]);
   const validDataset=item=>item&&typeof item==='object'&&!Array.isArray(item)&&positiveId(item.dataset_id)&&typeof item.dataset_name==='string';
   const validRecord=item=>item&&typeof item==='object'&&!Array.isArray(item);
   if(!validateArray(datasets,validDataset)||!validateArray(queries,validRecord)||!stats||typeof stats!=='object'||Array.isArray(stats)||!validateArray(recent,validRecord))throw invalidAPIResponse();
   const integerStats=['total_executions','total_rows_returned','successful_executions','failed_executions'];
   if(integerStats.some(key=>stats[key]!==undefined&&stats[key]!==null&&!numericMetric(stats[key],true))||(stats.average_execution_time_ms!==undefined&&stats.average_execution_time_ms!==null&&!numericMetric(stats.average_execution_time_ms)))throw invalidAPIResponse();
   const tablesByDataset=await Promise.all(datasets.map(async dataset=>{
    const tables=await window.SQLInsightsAPI.get(`/api/datasets/${encodeURIComponent(dataset.dataset_id)}/tables`);
    if(!validateArray(tables,table=>validRecord(table)&&typeof table.table_name==='string'))throw invalidAPIResponse();
    return{dataset,tables};
   }));
   if(current!==requestId||mode!=='api')return;
   renderBackend(datasets,tablesByDataset,queries,stats,recent);
  }catch(error){
   if(current===requestId&&mode==='api'){setMessage(apiErrorMessage(error),'warning');$('#dashboard-results').textContent='Backend dashboard data is unavailable. Choose demo mode to view browser-only sample statistics.'}
  }finally{if(current===requestId)$('#dashboard-refresh').disabled=false}
 };
 $('#dashboard-refresh').onclick=loadBackend;
 $('#dashboard-demo').onclick=showDemo;
 $('#dashboard-api').onclick=loadBackend;
 loadBackend();
},
datasets(v){
 v.innerHTML=panel('Backend datasets','<p id="api-datasets-status" role="status" aria-live="polite">Checking sign-in status...</p><div id="api-datasets" class="row g-3"></div><p id="api-tables-status" class="mt-3" role="status" aria-live="polite">Select a backend dataset to inspect its tables.</p><div id="api-tables"></div>')+panel('Upload a CSV','<input type="file" id="file" class="form-control" accept=".csv"><div class="form-text">CSV only, up to 2 MB. Preview stays in your browser; uploading requires sign-in and Oracle storage.</div><div id="csv" class="mt-3"></div><button class="btn btn-outline-light btn-sm mt-3" id="upload-csv" type="button" disabled>Upload CSV to backend</button><p id="upload-status" class="mt-2 mb-0" role="status" aria-live="polite"></p>')+DATASETS.map(d=>panel(d.dataset_name,`<small class="text-secondary d-block mb-2">dataset_id: ${d.dataset_id}<br>source_type: ${d.source_type}<br>created_at: ${d.created_at}</small>`+TABLES.filter(t=>t.dataset_id===d.dataset_id).map(t=>`<button class="btn btn-sm btn-outline-light me-2 mb-2" data-t="${t.table_name}">${t.table_name}</button>`).join(''),'col-md-4')).join('')+panel('DATABASE_TABLES records',rel(TABLES))+panel('<span id="name"></span>','<div id="preview"></div>');
 const show=n=>{put('sel',n);$('#name').textContent=n+' preview';$('#preview').innerHTML=table(DB[n].cols,DB[n].rows)+qbtn(`SELECT * FROM ${n.toLowerCase()};`,'Explore in playground')};
 show(sel());
 let authenticated=false,uploadFile=null,backendDatasets=[];
 const apiDatasetStatus=$('#api-datasets-status'),apiTablesStatus=$('#api-tables-status'),apiDatasets=$('#api-datasets'),apiTables=$('#api-tables'),uploadButton=$('#upload-csv'),uploadStatus=$('#upload-status');
 const setUploadStatus=(message,kind='secondary')=>{uploadStatus.textContent=message;uploadStatus.className=`mt-2 mb-0 text-${kind}`};
 const unavailableMessage=error=>error.status===503?'Oracle integration is pending. Backend datasets are unavailable; the demo datasets below remain usable.':error.status===401?'Sign in to load backend datasets. The demo datasets below remain usable.':`Could not load backend datasets: ${error.message} Demo datasets below remain usable.`;
 const validId=value=>/^\d+$/.test(String(value))&&Number(value)>0;
 const renderBackendDatasets=items=>{
  apiDatasets.replaceChildren();
  items.forEach(dataset=>{
   const column=document.createElement('div');column.className='col-md-4';
   const card=document.createElement('section');card.className='panel';
   const title=document.createElement('h5');title.className='mb-2';title.textContent=dataset.dataset_name;
   const details=document.createElement('small');details.className='text-secondary d-block mb-3';
   details.textContent=`dataset_id: ${dataset.dataset_id} · source_type: ${dataset.source_type||'Not provided'} · created_at: ${dataset.created_at||'Not provided'}`;
   const select=document.createElement('button');select.type='button';select.className='btn btn-sm btn-outline-light';select.textContent='View tables';select.dataset.apiDataset=dataset.dataset_id;
   card.append(title,details,select);
   const act=(label,style,run)=>{const b=document.createElement('button');b.type='button';b.className=`btn btn-sm ${style} ms-2`;b.textContent=label;b.onclick=async()=>{try{if(await run()){apiTables.replaceChildren();await loadBackendDatasets()}}catch(error){apiDatasetStatus.textContent=error.message}};card.append(b)};
   act('Rename','btn-outline-light',async()=>{const name=(prompt('New dataset name',dataset.dataset_name)||'').trim();if(!name)return false;await window.SQLInsightsAPI.post(`/api/datasets/${dataset.dataset_id}/rename`,{name});return true});
   act('Delete','btn-outline-danger',async()=>{if(!confirm(`Delete ${dataset.dataset_name}?`))return false;await window.SQLInsightsAPI.post(`/api/datasets/${dataset.dataset_id}/delete`,{});return true});
   column.append(card);apiDatasets.append(column);
  });
 };
 const loadBackendDatasets=async()=>{
  apiDatasetStatus.textContent='Checking sign-in status...';
  try{
   const auth=await window.SQLInsightsAPI.get('/api/auth/session');
   if(!auth||auth.authenticated!==true||!auth.user||auth.user.id==null){
    authenticated=false;uploadButton.disabled=true;
    apiDatasetStatus.textContent='Sign in to load backend datasets. The demo datasets below remain usable.';
    return;
   }
   authenticated=true;
   uploadButton.disabled=!uploadFile;
   apiDatasetStatus.textContent='Loading backend datasets...';
   const datasets=await window.SQLInsightsAPI.get('/api/datasets');
   if(!Array.isArray(datasets)||datasets.some(item=>!item||!validId(item.dataset_id)||typeof item.dataset_name!=='string')){
    throw new window.SQLInsightsAPI.APIError('The datasets endpoint returned an unexpected data format.',{code:'invalid_dataset_response'});
   }
   backendDatasets=datasets;
   renderBackendDatasets(backendDatasets);
   apiDatasetStatus.textContent=datasets.length?`Loaded ${datasets.length} backend dataset${datasets.length===1?'':'s'}. Select one to view its tables.`:'No backend datasets are available. The demo datasets below remain usable.';
  }catch(error){
   authenticated=false;uploadButton.disabled=true;
   apiDatasetStatus.textContent=unavailableMessage(error);
  }
 };
 const loadBackendTables=async id=>{
  const dataset=backendDatasets.find(item=>String(item.dataset_id)===String(id));
  if(!dataset)return;
  apiTables.replaceChildren();
  apiTablesStatus.textContent=`Loading tables for ${dataset.dataset_name}...`;
  try{
   const tables=await window.SQLInsightsAPI.get(`/api/datasets/${encodeURIComponent(dataset.dataset_id)}/tables`);
   if(!Array.isArray(tables)||tables.some(item=>!item||typeof item.table_name!=='string')){
    throw new window.SQLInsightsAPI.APIError('The tables endpoint returned an unexpected data format.',{code:'invalid_table_response'});
   }
   if(!tables.length){
    apiTablesStatus.textContent=`No tables are available in ${dataset.dataset_name}.`;
    return;
   }
   apiTablesStatus.textContent=`Tables in ${dataset.dataset_name}`;
   apiTables.innerHTML=table(['table_id','table_name','row_count'],tables.map(item=>[item.table_id??'Not provided',item.table_name,item.row_count??'Not provided']));
  }catch(error){
   apiTablesStatus.textContent=unavailableMessage(error);
  }
 };
 const showUploadError=error=>error.status===503?'Oracle integration is pending; the CSV was not uploaded. The browser preview remains available.':error.status===401?'Sign in before uploading. The browser preview remains available.':`CSV upload failed: ${error.message} The browser preview remains available.`;
 $('#upload-csv').onclick=async()=>{
  if(!authenticated||!uploadFile)return;
  const form=new FormData();form.append('file',uploadFile);
  uploadButton.disabled=true;setUploadStatus('Uploading CSV...');
  try{
   await window.SQLInsightsAPI.post('/api/datasets/upload',form);
   setUploadStatus('The upload endpoint returned a successful response. Refreshing the backend dataset list.','success');
   uploadFile=null;$('#file').value='';
   await loadBackendDatasets();
  }catch(error){
   setUploadStatus(showUploadError(error),'danger');
  }finally{
   uploadButton.disabled=!authenticated||!uploadFile;
  }
 };
 $('#file').onchange=async e=>{
  const f=e.target.files[0];uploadFile=null;uploadButton.disabled=true;setUploadStatus('');
  if(!f)return;
  const fail=m=>{$('#csv').innerHTML=`<div class="alert alert-danger mb-0">${esc(m)}</div>`;uploadStatus.textContent=''};
  if(!/\.csv$/i.test(f.name))return fail('Choose a file ending in .csv.');
  if(f.size>2097152)return fail('File is larger than 2 MB.');
  let contents;
  try{contents=await f.text()}catch{return fail('The CSV file could not be read in this browser.')}
  const s=contents.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n')+'\n',rows=[];let row=[],cell='',q=false;
  if(s.includes('\0'))return fail('This is not a text CSV file.');
  for(let i=0;i<s.length;i++){const ch=s[i];
   if(ch==='"'){if(q&&s[i+1]==='"'){cell+='"';i++}else q=!q}
   else if(!q&&(ch===','||ch==='\n')){row.push(cell);cell='';if(ch==='\n'){if(row.some(x=>x))rows.push(row);row=[]}}
   else cell+=ch}
  if(q||!rows.length)return fail(q?'A quoted value is never closed.':'The file is empty.');
  const bad=rows.findIndex(r=>r.length!==rows[0].length);
  if(bad>0)return fail(`Record ${bad+1} has a different number of columns from the header.`);
  $('#csv').innerHTML=`<p>${rows.length-1} rows, ${rows[0].length} columns. First 5 rows (not saved to Oracle):</p>`+table(rows[0],rows.slice(1,6));
  uploadFile=f;uploadButton.disabled=!authenticated;
  if(!authenticated)setUploadStatus('Sign in before uploading. The local preview is available.','secondary');
 };
 v.addEventListener('click',e=>{
  const backendDataset=e.target.closest('[data-api-dataset]');
  if(backendDataset){loadBackendTables(backendDataset.dataset.apiDataset);return}
  const demoTable=e.target.dataset.t;if(demoTable)show(demoTable);
 });
 loadBackendDatasets();
},
playground(v){
 v.innerHTML=panel('Editor <span class="badge text-bg-info ms-2">Flask API</span>',`<textarea id="sql"></textarea><small id="query-context" class="form-text d-block mt-2"></small><div class="d-flex flex-wrap gap-2 mt-3"><button class="btn btn-primary px-4" id="run"><i class="bi bi-play-fill"></i> Run query</button><button class="btn btn-outline-light" id="run-demo" type="button">Run in demo mode</button><button class="btn btn-outline-light" id="save"><i class="bi bi-bookmark"></i> Save to backend</button><button class="btn btn-outline-light" id="save-demo" type="button">Save in demo mode</button><small class="text-secondary ms-auto align-self-center">Ctrl+Enter runs against Flask</small></div><div id="save-feedback" class="small mt-2" role="status"></div>`) + panel('Results','<div class="d-flex flex-wrap gap-3 mb-3" role="status"><span id="status" class="badge text-bg-secondary">Ready</span><small id="time" class="text-secondary"></small></div><div id="out">Run a query or choose demo mode.</div>');
 let ed;
 const backendRun=async()=>{
  const sql=ed.getValue().trim();
  if(!sql){$('#status').className='badge text-bg-warning';$('#status').textContent='Query required';$('#out').textContent='Enter a SELECT statement before running the query.';return}
  const tableName=tablesIn(sql).find(x=>DB[x]);
  if(tableName)put('sel',tableName);
  $('#status').className='badge text-bg-info';$('#status').textContent='Running on Flask...';
  $('#time').textContent='Waiting for the backend response.';
  $('#out').textContent='Query is being sent to the Flask API.';
  $('#run').disabled=$('#run-demo').disabled=true;
  put('draft',sql);
  try{
   const result=await window.SQLInsightsAPI.post('/api/query',{sql});
   if(!result||!Array.isArray(result.cols)||!result.cols.every(column=>typeof column==='string')||!Array.isArray(result.rows)||result.rows.some(row=>!Array.isArray(row)||row.length!==result.cols.length)){
    throw new window.SQLInsightsAPI.APIError('The query endpoint returned an unexpected result format.',{code:'invalid_query_response'});
   }
   const count=Number.isInteger(result.rows_returned)&&result.rows_returned>=0?result.rows_returned:result.rows.length;
   const elapsed=Number.isFinite(result.execution_time_ms)&&result.execution_time_ms>=0?`Server execution time: ${result.execution_time_ms} ms`:'Server execution time was not supplied.';
   $('#status').className='badge text-bg-success';$('#status').textContent=`API success, ${count} rows`;
   $('#time').textContent=elapsed;
   $('#out').innerHTML=result.rows.length?table(result.cols,result.rows):'The API query succeeded and returned no rows.';
  }catch(error){
   $('#status').className=`badge text-bg-${error.status===401||error.status===503?'warning':'danger'}`;
   $('#status').textContent=error.status===401?'Sign-in required':error.status===503?'Oracle pending':error.code==='network_error'?'Backend unavailable':'Query error';
   const explanation=error.status===401?'Sign in before running a backend query. No demo query was run.':error.status===503?'Oracle integration is pending; the backend did not execute the query. Use “Run in demo mode” for local sample data.':error.code==='network_error'?'The backend could not be reached; no remote query was executed. Use “Run in demo mode” for local sample data.':error.message;
   $('#time').textContent='';
   $('#out').innerHTML=`<div class="alert alert-danger mb-0">${esc(explanation)}</div>`;
  }finally{
   $('#run').disabled=$('#run-demo').disabled=false;
  }
 };
 const demoRunQuery=()=>{
  const sql=ed.getValue().trim(),start=performance.now();let r,err;
  try{r=demoRun(sql)}catch(e){err=e.message}
  const ms=+(performance.now()-start).toFixed(2),h=hist(),t=tablesIn(sql).find(x=>DB[x]);
  if(t)put('sel',t);
  $('#time').textContent=`Local demo time: ${ms} ms`;
  $('#status').className='badge text-bg-'+(r?'success':'danger');
  $('#status').textContent=r?`Demo only: ${r.rows.length} rows`:'Demo query error';
  $('#out').innerHTML=r?(r.rows.length?table(r.cols,r.rows):'The query ran and returned no rows.'):`<div class="alert alert-danger mb-0">${esc(err)}</div>`;
  put('v2_history',[{execution_id:Math.max(0,...h.map(x=>x.execution_id))+1,query_id:saved().find(q=>q.sql_text===sql)?.query_id??null,user_id:1,dataset_id:dsOf(t??sel()),execution_time_ms:ms,rows_returned:r?r.rows.length:0,execution_status:r?'Success':'Error',executed_at:new Date().toISOString(),demo_sql_text:sql},...h]);
  put('draft',sql);
 };
 ed=CodeMirror.fromTextArea($('#sql'),{mode:'text/x-plsql',theme:'dracula',lineNumbers:true,lineWrapping:true,extraKeys:{'Ctrl-Enter':backendRun,'Cmd-Enter':backendRun}});
 ed.setValue(get('draft',`SELECT * FROM ${sel().toLowerCase()};`));
 const contextTable=sel(),contextDataset=dsName(dsOf(contextTable));
 $('#query-context').textContent=`Selected demo context: ${contextDataset||'Unknown dataset'} / ${contextTable}. The backend accepts the SQL statement only; its table context comes from the SQL text.`;
 $('#run').onclick=backendRun;
 $('#run-demo').onclick=demoRunQuery;
 $('#save').onclick=async()=>{
  const sql=ed.getValue().trim();
  if(!sql){$('#save-feedback').textContent='Enter a query before saving.';return}
  const query_name=window.prompt('Name this saved query:', 'Saved query');
  if(query_name===null)return;
  $('#save').disabled=true;$('#save-feedback').textContent='Saving query to Flask...';
  try{
   await window.SQLInsightsAPI.post('/api/queries',{query_name,sql});
   $('#save-feedback').className='small mt-2 text-success';$('#save-feedback').textContent='Saved to the backend.';
  }catch(error){
   $('#save-feedback').className='small mt-2 text-warning';$('#save-feedback').textContent=apiErrorMessage(error,'save');
  }finally{$('#save').disabled=false}
 };
 $('#save-demo').onclick=()=>{
  const sql=ed.getValue().trim();
  if(!sql){$('#save-feedback').textContent='Enter a query before saving.';return}
  if(!saved().some(q=>q.sql_text===sql))addQuery(sql);
  $('#save-feedback').className='small mt-2 text-warning';$('#save-feedback').textContent='Saved in browser demo mode only.';
 };
 ed.on('change',()=>{
  $('#save').textContent='Save to backend';
  $('#save-demo').textContent='Save in demo mode';
  const selected=tablesIn(ed.getValue()).find(x=>DB[x]);
  if(selected)$('#query-context').textContent=`Selected demo context: ${dsName(dsOf(selected))||'Unknown dataset'} / ${selected}. The backend accepts the SQL statement only; its table context comes from the SQL text.`;
 });
},
insights(v){
 let mode='api',requestId=0;
 const options=Object.keys(DB).map(name=>`<option value="${esc(name)}"></option>`).join('');
 v.innerHTML=panel('Smart insights <span class="badge text-bg-info ms-2">Flask API</span>',`<label class="form-label" for="insight-table">Table name</label><input id="insight-table" class="form-control" list="insight-table-options" value="${esc(sel())}" maxlength="128" autocomplete="off"><datalist id="insight-table-options">${options}</datalist><small class="form-text d-block mt-2">Suggestions are browser demo table names. The backend uses the signed-in account and must verify table access.</small><div class="d-flex flex-wrap gap-2 mt-3"><button id="insight-load" class="btn btn-primary">Get insights from Flask</button><button id="insight-demo" class="btn btn-outline-warning">Use demo insights</button><button id="insight-api" class="btn btn-outline-info d-none">Return to backend insights</button></div><div id="insight-message" class="alert alert-secondary py-2 mt-3 mb-0" role="status" aria-live="polite"></div>`)+`<div class="col-12"><div class="row g-3" id="insight-results"></div></div>`;
 const showMessage=(text,kind='secondary')=>{$('#insight-message').className=`alert alert-${kind} py-2 mt-3 mb-0`;$('#insight-message').textContent=text};
 const renderDemo=()=>{
  const n=$('#insight-table').value.trim().toUpperCase(),t=DB[n];
  if(!t){$('#insight-results').textContent='This table is not in the browser demo data.';showMessage('Demo mode: choose one of the listed demo tables.','warning');return}
  mode='demo';requestId++;$('#insight-load').disabled=false;$('#insight-demo').classList.add('d-none');$('#insight-api').classList.remove('d-none');put('sel',n);
  const duplicateCount=t.rows.length-new Set(t.rows.map(row=>JSON.stringify(row.slice(1)))).size;
  const suggestions={
   STUDENTS:[['Average CGPA','SELECT AVG(cgpa) AS avg_cgpa FROM students;'],['Highest CGPA','SELECT * FROM students ORDER BY cgpa DESC FETCH FIRST 1 ROWS ONLY;']],
   MARKS:[['Highest marks','SELECT MAX(marks) AS highest FROM marks;'],['Lowest marks','SELECT MIN(marks) AS lowest FROM marks;']],
   PRODUCTS:[['Products to restock (stock below 10)','SELECT * FROM products WHERE stock < 10;']],
   EMPLOYEES:[['Average salary','SELECT AVG(salary) AS avg_salary FROM employees;']]
  }[n];
  const recommendations=suggestions.map(([title,sql])=>{
   let value;
   if(n==='MARKS'){const values=nums(n,3);value=title.startsWith('Highest')?Math.max(...values):Math.min(...values)}
   else if(n==='STUDENTS')value=title.startsWith('Average')?avg(nums(n,3)):Math.max(...nums(n,3));
   else if(n==='PRODUCTS')value=t.rows.filter(row=>row[4]<10).map(row=>row[1]).join(', ');
   else value=inr(avg(nums(n,3)));
   return panel(esc(title),`<p class="fs-4">${esc(value)}</p>${qbtn(sql,'Open query')}`,'col-md-6');
  }).join('');
  const numericRows=numeric(n).map(index=>{
   const values=nums(n,index);
   return[t.cols[index],Math.max(...values),Math.min(...values),avg(values)];
  });
  $('#insight-results').innerHTML=panel('Demo summary',`<p class="mb-0">${esc(dsName(dsOf(n))||'Browser sample')} / ${esc(n)}: ${esc(t.cols.join(', '))}. Duplicates ignore the ID column.</p>`)+
   [['Total records',t.rows.length],['Total columns',t.cols.length],['Missing values',t.rows.flat().filter(value=>value===null).length],['Duplicate records',duplicateCount]].map(([label,value])=>panel(esc(label),`<p class="fs-4 mb-0">${esc(value)}</p>`,'col-6 col-lg-3')).join('')+
   panel('Maximum, minimum and average',table(['Column','Maximum','Minimum','Average'],numericRows))+recommendations;
  showMessage('Demo mode: these insights are calculated from browser sample rows only.','warning');
 };
 const numericValue=value=>typeof value==='number'&&Number.isFinite(value);
 const validateResult=result=>{
  if(!result||typeof result!=='object'||Array.isArray(result))throw invalidAPIResponse();
  if(result.table!==undefined&&result.table!==null&&typeof result.table!=='string')throw invalidAPIResponse();
  const countFields=['total_rows','total_columns','missing_values','duplicate_rows'];
  if(countFields.some(key=>result[key]!==undefined&&result[key]!==null&&(!Number.isSafeInteger(result[key])||result[key]<0)))throw invalidAPIResponse();
  if(result.columns!==undefined&&(!Array.isArray(result.columns)||result.columns.some(column=>!column||typeof column!=='object'||Array.isArray(column)||typeof column.column_name!=='string')))throw invalidAPIResponse();
  const columnFields=['missing_values','distinct_values','average','minimum','maximum'];
  if((result.columns||[]).some(column=>(column.data_type!==undefined&&column.data_type!==null&&typeof column.data_type!=='string')||columnFields.some(key=>column[key]!==undefined&&column[key]!==null&&(!numericValue(column[key])||(['missing_values','distinct_values'].includes(key)&&(!Number.isSafeInteger(column[key])||column[key]<0))))))throw invalidAPIResponse();
  return result;
 };
 const renderBackend=result=>{
  const labels=[['Total records','total_rows'],['Total columns','total_columns'],['Missing values','missing_values'],['Duplicate records','duplicate_rows']];
  const cards=labels.filter(([,key])=>result[key]!==undefined&&result[key]!==null).map(([label,key])=>panel(esc(label),`<p class="fs-4 mb-0">${esc(result[key])}</p>`,'col-6 col-lg-3')).join('');
  const columnRows=(result.columns||[]).map(column=>[
   column.column_name,column.data_type??'—',column.missing_values??'—',column.distinct_values??'—',
   column.average??'—',column.minimum??'—',column.maximum??'—'
  ]);
  const columns=columnRows.length?panel('Column metrics',table(['Column','Type','Missing','Distinct','Average','Minimum','Maximum'],columnRows)):'';
  $('#insight-results').innerHTML=(result.table?panel('Table',`<p class="mb-0">${esc(result.table)}</p>`):'')+cards+columns;
  if(!cards&&!columns){showMessage('No metrics were supplied by the backend.','secondary')}
  else showMessage('Insights received from the Flask API.','success');
 };
 const loadBackend=async()=>{
  const tableName=$('#insight-table').value.trim();
  if(!tableName){showMessage('Enter a table name.','warning');return}
  mode='api';const current=++requestId;$('#insight-api').classList.add('d-none');$('#insight-demo').classList.remove('d-none');$('#insight-load').disabled=true;
  $('#insight-results').textContent='Loading insights…';showMessage('Requesting insights from Flask...','info');
  try{
   const result=validateResult(await window.SQLInsightsAPI.post('/api/insights',{table:tableName}));
   if(current!==requestId||mode!=='api')return;
   renderBackend(result);
  }catch(error){
   if(current===requestId&&mode==='api'){showMessage(apiErrorMessage(error),'warning');$('#insight-results').textContent='Backend insights are unavailable. Use demo insights to view browser-only sample calculations.'}
  }finally{if(current===requestId)$('#insight-load').disabled=false}
 };
 $('#insight-load').onclick=loadBackend;
 $('#insight-demo').onclick=renderDemo;
 $('#insight-api').onclick=loadBackend;
 $('#insight-table').addEventListener('keydown',event=>{if(event.key==='Enter')loadBackend()});
 loadBackend();
},
visualize(v){
 const tableOptions=Object.keys(DB).map(name=>`<option value="${esc(name)}"></option>`).join('');
 v.innerHTML=panel('Build a chart <span class="badge text-bg-info ms-2">Flask API</span>',`<div class="row g-2 mb-3"><div class="col-sm-6 col-lg-3"><label class="form-label" for="ds">Demo dataset</label><select id="ds" class="form-select">${DATASETS.map(dataset=>`<option value="${dataset.dataset_id}">${esc(dataset.dataset_name)}</option>`).join('')}</select></div><div class="col-sm-6 col-lg-3"><label class="form-label" for="tb">Table</label><input id="tb" class="form-control" list="visual-table-options" maxlength="128" autocomplete="off"><datalist id="visual-table-options">${tableOptions}</datalist></div><div class="col-sm-6 col-lg-3"><label class="form-label" for="x">X-axis column</label><input id="x" class="form-control" list="visual-x-options" maxlength="128" autocomplete="off"><datalist id="visual-x-options"></datalist></div><div class="col-sm-6 col-lg-3"><label class="form-label" for="y">Y-axis column</label><input id="y" class="form-control" list="visual-y-options" maxlength="128" autocomplete="off"><datalist id="visual-y-options"></datalist></div><div class="col-sm-6 col-lg-3"><label class="form-label" for="agg">Aggregation</label><select id="agg" class="form-select"><option value="none">None</option><option value="sum">Sum</option><option value="average">Average</option><option value="count">Count</option><option value="minimum">Minimum</option><option value="maximum">Maximum</option></select></div><div class="col-sm-6 col-lg-3"><label class="form-label" for="type">Chart type</label><select id="type" class="form-select"><option value="bar">Bar</option><option value="line">Line</option><option value="pie">Pie</option><option value="doughnut">Doughnut</option></select></div></div><p class="small text-secondary">Table and column suggestions come from browser demo metadata. The API receives only the selected names and aggregation; the backend must verify your account's access. You can enter other schema names directly.</p><div class="d-flex flex-wrap gap-2"><button id="visual-load" class="btn btn-primary">Generate with Flask</button><button id="visual-demo" class="btn btn-outline-warning">Preview demo data</button><button id="visual-api" class="btn btn-outline-info d-none">Return to backend chart</button></div><div id="visual-message" class="alert alert-secondary py-2 mt-3 mb-0" role="status" aria-live="polite"></div>`)+panel('Backend chart',canvas('main'),'col-12')+`<div class="row g-3 d-none" id="demo-previews">${panel('Demo chart: CGPA by student',canvas('s'),'col-lg-6')}${panel('Demo chart: Salary by employee',canvas('e'),'col-lg-6')}</div>`;
 let mode='api',requestId=0,charts=[];
 const palette=['#8b5cf6','#3b82f6','#22d3ee','#f472b6','#fbbf24','#34d399'];
 const message=(text,kind='secondary')=>{$('#visual-message').className=`alert alert-${kind} py-2 mt-3 mb-0`;$('#visual-message').textContent=text};
 const destroyCharts=()=>{charts.forEach(instance=>instance.destroy());charts=[]};
 const selectedTable=()=>$('#tb').value.trim().toUpperCase();
 const fillColumnHints=()=>{
  const tableName=selectedTable(),data=DB[tableName];
  $('#visual-x-options').innerHTML=(data?data.cols:[]).map(column=>`<option value="${esc(column)}"></option>`).join('');
  const numericColumns=data?numeric(tableName).map(index=>data.cols[index]):[];
  const countColumns=data?data.cols:[];
  const options=$('#agg').value==='count'?countColumns:numericColumns;
  $('#visual-y-options').innerHTML=options.map(column=>`<option value="${esc(column)}"></option>`).join('');
 };
 const setDemoDefaults=tableName=>{
  const data=DB[tableName];
  if(!data)return;
  const xIndex=tableName==='MARKS'?1:tableName==='PRODUCTS'?2:1;
  const yIndex=numeric(tableName).at(-1);
  $('#tb').value=tableName;$('#x').value=data.cols[xIndex]??data.cols[0];$('#y').value=yIndex===undefined?'':data.cols[yIndex];
  const datasetId=dsOf(tableName);
  if(datasetId!==undefined)$('#ds').value=datasetId;
  fillColumnHints();
 };
 const chartResponse=result=>{
  if(!result||typeof result!=='object'||Array.isArray(result)||!Array.isArray(result.labels)||!Array.isArray(result.datasets))throw invalidAPIResponse();
  const primitive=value=>value===null||typeof value==='string'||typeof value==='boolean'||(typeof value==='number'&&Number.isFinite(value));
  if(result.labels.some(label=>!primitive(label))||result.datasets.some(dataset=>!dataset||typeof dataset!=='object'||Array.isArray(dataset)||!Array.isArray(dataset.data)||(dataset.label!==undefined&&typeof dataset.label!=='string')||dataset.data.length!==result.labels.length||dataset.data.some(value=>value!==null&&(typeof value!=='number'||!Number.isFinite(value)))))throw invalidAPIResponse();
  return result;
 };
 const renderBackendChart=result=>{
  if(!result.labels.length||!result.datasets.length||result.datasets.every(dataset=>dataset.data.every(value=>value===null))){message('The backend returned no chart data for this selection.','secondary');return}
  if(!window.Chart)throw new window.SQLInsightsAPI.APIError('Chart.js did not load, so the returned data cannot be drawn.',{code:'chart_library_unavailable'});
  const type=$('#type').value,isRadial=type==='pie'||type==='doughnut';
  const datasets=result.datasets.map((dataset,index)=>{
   const base=palette[index%palette.length],colors=isRadial?result.labels.map((_,colorIndex)=>palette[colorIndex%palette.length]):base;
   return{label:dataset.label||$('#y').value,data:dataset.data,backgroundColor:colors,borderColor:isRadial?colors:base,borderWidth:1,fill:false,tension:.3};
  });
  charts.push(new Chart($('#main'),{type,data:{labels:result.labels.map(label=>String(label??'')),datasets},options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:isRadial||datasets.length>1}}}}));
  message('Chart rendered from the Flask API response.','success');
 };
 const loadBackend=async()=>{
  const tableName=$('#tb').value.trim(),xColumn=$('#x').value.trim(),yColumn=$('#y').value.trim();
  if(!tableName||!xColumn||!yColumn){message('Enter a table and both axis columns before requesting a chart.','warning');return}
  mode='api';const current=++requestId;destroyCharts();$('#demo-previews').classList.add('d-none');$('#visual-api').classList.add('d-none');$('#visual-demo').classList.remove('d-none');$('#visual-load').disabled=true;
  message('Requesting chart data from Flask...','info');
  try{
   const result=chartResponse(await window.SQLInsightsAPI.post('/api/visualizations',{table:tableName,x_column:xColumn,y_column:yColumn,aggregation:$('#agg').value}));
   if(current!==requestId||mode!=='api')return;
   renderBackendChart(result);
  }catch(error){if(current===requestId&&mode==='api'){destroyCharts();message(apiErrorMessage(error),'warning')}}
  finally{if(current===requestId)$('#visual-load').disabled=false}
 };
 const renderDemo=()=>{
  const tableName=selectedTable(),data=DB[tableName];
  if(!data){message('This table is not in the browser demo data. Choose one of the listed tables to preview a demo chart.','warning');return}
  const xIndex=data.cols.findIndex(column=>column.toLowerCase()===$('#x').value.trim().toLowerCase()),yIndex=data.cols.findIndex(column=>column.toLowerCase()===$('#y').value.trim().toLowerCase());
  if(xIndex<0||yIndex<0||xIndex===yIndex){message('Choose two different columns available in the selected demo table.','warning');return}
  const aggregation=$('#agg').value,raw=data.rows.filter(row=>row[xIndex]!==null&&row[yIndex]!==null&&(aggregation==='count'||(typeof row[yIndex]==='number'&&Number.isFinite(row[yIndex]))));
  if(!raw.length){message('The selected demo columns contain no usable numeric data.','warning');return}
  const labels=[],values=[];
  if(aggregation==='none'){
   raw.forEach(row=>{labels.push(String(row[xIndex]));values.push(Number(row[yIndex]))});
  }else{
   const groups=new Map();
   raw.forEach(row=>{const key=row[xIndex];groups.set(key,[...(groups.get(key)||[]),aggregation==='count'?1:Number(row[yIndex])])});
   for(const [label,group] of groups){
    labels.push(String(label));
    values.push(aggregation==='sum'?group.reduce((sum,value)=>sum+value,0):aggregation==='average'?avg(group):aggregation==='count'?group.length:aggregation==='minimum'?Math.min(...group):Math.max(...group));
   }
  }
  const type=$('#type').value;
  if(['pie','doughnut'].includes(type)&&values.some(value=>value<0)){message('Pie and doughnut charts require non-negative demo values.','warning');return}
  if(!window.Chart){message('Chart.js did not load, so the demo chart cannot be drawn.','danger');return}
  destroyCharts();$('#demo-previews').classList.remove('d-none');
  try{
   charts.push(chart('main',type,labels,values,`${aggregation==='none'?'':`${aggregation} `}${$('#y').value}`));
   const students=DB.STUDENTS,employees=DB.EMPLOYEES;
   charts.push(chart('s','bar',students.rows.map(row=>row[1]),students.rows.map(row=>row[3]),'CGPA'));
   charts.push(chart('e','bar',employees.rows.map(row=>row[1]),employees.rows.map(row=>row[3]),'Salary'));
  }catch(error){destroyCharts();message(`Demo chart could not be rendered: ${error.message}`,'danger');return}
  $('#visual-load').disabled=false;
  mode='demo';requestId++;$('#visual-demo').classList.add('d-none');$('#visual-api').classList.remove('d-none');put('sel',tableName);
  message('Demo mode: charts use browser sample rows only; no API or Oracle data was used.','warning');
 };
 const firstTableForDataset=datasetId=>TABLES.find(table=>table.dataset_id===Number(datasetId))?.table_name;
 $('#agg').onchange=fillColumnHints;
 $('#tb').addEventListener('input',fillColumnHints);
 $('#ds').onchange=()=>{const tableName=firstTableForDataset($('#ds').value);if(tableName)setDemoDefaults(tableName)};
 $('#visual-demo').onclick=renderDemo;
 $('#visual-api').onclick=loadBackend;
 $('#tb').value=sel();
 setDemoDefaults(sel());
 $('#visual-load').onclick=loadBackend;
 loadBackend();
},
history(v){
 let mode='api',entries=[],visible=[];
 v.innerHTML=panel('History <span class="badge text-bg-info ms-2">Flask API</span>',`<div class="row g-2 mb-3"><div class="col-md-5"><input id="q" class="form-control" placeholder="Search name or SQL" aria-label="Search queries"></div><div class="col-md-3"><select id="f" class="form-select" aria-label="Status"><option value="">All statuses</option><option>Success</option><option>Error</option></select></div><div class="col-md-4"><select id="o" class="form-select" aria-label="Sort"><option value="-1">Newest first</option><option value="1">Oldest first</option></select></div></div><div class="d-flex gap-2 mb-3"><button id="history-refresh" class="btn btn-sm btn-outline-light">Refresh backend history</button><button id="history-demo" class="btn btn-sm btn-outline-warning">Use demo history</button><button id="history-api" class="btn btn-sm btn-outline-info d-none">Return to backend history</button></div><div id="history-message" class="small mb-3" role="status" aria-live="polite"></div><div id="list"></div><div id="detail"></div>`);
 const message=(text,kind='secondary')=>{const el=$('#history-message');el.className=`small mb-3 text-${kind}`;el.textContent=text};
 const draw=()=>{
  const search=$('#q').value.trim().toLowerCase(),status=$('#f').value.toLowerCase(),direction=Number($('#o').value);
  visible=entries.filter(entry=>{
   const text=historySQL(entry,mode==='demo')||'';
   const name=mode==='demo'?qName(entry):(optionalText(entry.query_name)||String(entry.query_id??''));
   const state=String(entry.execution_status??entry.status??'').toLowerCase();
   return `${name} ${text}`.toLowerCase().includes(search)&&(!status||state===status);
  }).sort((a,b)=>{
   const aDate=new Date(a.executed_at??a.execution_date??0).getTime(),bDate=new Date(b.executed_at??b.execution_date??0).getTime();
   return direction*((Number.isNaN(aDate)?0:aDate)-(Number.isNaN(bDate)?0:bDate));
  });
  if(!visible.length){$('#list').textContent=mode==='demo'?'No demo history matches.':'No backend history matches, or no executions are available.';return}
  $('#list').innerHTML=html(
   ['execution_id','query','query_text','execution_status','rows_returned','execution_time_ms','executed_at','Actions'],
   visible.map((entry,index)=>{
    const sql=historySQL(entry,mode==='demo'),state=optionalText(entry.execution_status??entry.status),variant=state?.toLowerCase()==='success'?'success':state&&['error','failed'].includes(state.toLowerCase())?'danger':'secondary';
    const name=mode==='demo'?qName(entry):(optionalText(entry.query_name)|| (entry.query_id!==undefined&&entry.query_id!==null?`Query ${entry.query_id}`:'Query'));
    const excerpt=sql?`<code title="${esc(sql)}">${esc(sql.length>60?`${sql.slice(0,60)}…`:sql)}</code>`:'<span class="text-secondary">Query text unavailable from the API</span>';
    const actions=`<button class="btn btn-sm btn-link" data-history-details="${index}">Details</button>${sql?qbtn(sql,'Load in SQL Playground'):''}`;
    return [esc(entry.execution_id??'—'),esc(name),excerpt,state?`<span class="badge text-bg-${variant}">${esc(state)}</span>`:'—',esc(historyValue(entry.rows_returned)),esc(historyValue(entry.execution_time_ms,' ms')),esc(historyDate(entry.executed_at??entry.execution_date)),actions];
   })
  );
 };
 const loadBackend=async()=>{
  mode='api';entries=[];$('#history-api').classList.add('d-none');$('#history-demo').classList.remove('d-none');$('#history-refresh').disabled=true;
  message('Loading authenticated query history from Flask...','info');$('#list').innerHTML='<div class="text-secondary" role="status">Loading query history…</div>';$('#detail').textContent='';
  try{
   const result=await window.SQLInsightsAPI.get('/api/history?limit=200&offset=0');
   if(!Array.isArray(result)||result.some(entry=>!entry||typeof entry!=='object'||Array.isArray(entry)))throw invalidAPIResponse();
   entries=result;message(`Backend history loaded: ${entries.length} record(s).`,'success');draw();
  }catch(error){message(apiErrorMessage(error),'warning');$('#list').textContent='Backend history is unavailable. Choose demo history to view browser-only sample entries.'}
  finally{$('#history-refresh').disabled=false}
 };
 $('#history-refresh').onclick=loadBackend;
 $('#history-demo').onclick=()=>{
  mode='demo';entries=hist();$('#history-demo').classList.add('d-none');$('#history-api').classList.remove('d-none');
  message('Demo mode: these sample executions are browser-only and are not Flask or Oracle history.','warning');$('#detail').textContent='';draw();
 };
 $('#history-api').onclick=loadBackend;
 $('#q').oninput=$('#f').onchange=$('#o').onchange=draw;
 $('#list').addEventListener('click',event=>{
  const button=event.target.closest('[data-history-details]');
  if(!button)return;
  const entry=visible[Number(button.dataset.historyDetails)];
  if(!entry)return;
  const sql=historySQL(entry,mode==='demo');
  $('#detail').innerHTML=panel('Execution details',`<dl class="row mb-0">${[['Execution ID',entry.execution_id],['Query ID',entry.query_id],['Status',entry.execution_status??entry.status],['Rows returned',entry.rows_returned],['Execution time',entry.execution_time_ms===undefined?null:`${entry.execution_time_ms} ms`],['Executed at',entry.executed_at??entry.execution_date]].filter(([,value])=>value!==undefined&&value!==null).map(([label,value])=>`<dt class="col-sm-4">${esc(label)}</dt><dd class="col-sm-8">${esc(value)}</dd>`).join('')}</dl>${sql?`<pre class="text-info text-wrap mt-3">${esc(sql)}</pre>`:'<p class="text-secondary mt-3 mb-0">Query text was not included in this history response.</p>'}`);
 });
 loadBackend();
},
schema(v){
 let mode='api',requestId=0;
 v.innerHTML=panel('Schema Explorer <span class="badge text-bg-info ms-2">Flask API</span>',`<div class="d-flex flex-wrap gap-2"><button id="schema-refresh" class="btn btn-sm btn-outline-light">Refresh backend schema</button><button id="schema-demo" class="btn btn-sm btn-outline-warning">Use demo schema</button><button id="schema-api" class="btn btn-sm btn-outline-info d-none">Return to backend schema</button></div><div id="schema-message" class="small mt-3" role="status" aria-live="polite"></div>`)+`<div id="schema-content" class="col-12"><p class="text-secondary">Loading schema metadata…</p></div>`;
 const badges=document.querySelectorAll('main header .badge'),headerMode=badges[badges.length-1];
 const setHeaderMode=label=>{if(headerMode)headerMode.textContent=label};
 const message=(text,kind='secondary')=>{$('#schema-message').className=`small mt-3 text-${kind}`;$('#schema-message').textContent=text};
 const renderDemo=()=>{
  const text=(x,y,value,fill='#e2e8f0',extra='')=>`<text x="${x}" y="${y}" fill="${fill}" ${extra}>${esc(value)}</text>`,mid='text-anchor="middle"';
  const boxes=Object.entries(SCHEMA).map(([name,{x,y,cols}])=>`<rect x="${x}" y="${y}" width="220" height="${44+cols.length*22}" rx="10" fill="#0d1430" stroke="#8b5cf6"/>${text(x+12,y+24,name,'#fff','font-weight="700"')}<path d="M${x} ${y+36}h220" stroke="#263158"/>`+cols.map((column,index)=>{const[columnName,key='',nullable='']=column.split(' ');return text(x+12,y+58+index*22,`${columnName}${nullable?' (nullable)':''}`,'#e2e8f0',key==='PK'?'text-decoration="underline"':'')+text(x+188,y+58+index*22,key,'#22d3ee')}).join('')).join('');
  const lines=LINKS.map(([, ,name,path,x,y,oneX,oneY,manyX,manyY])=>`<path d="${path}" stroke="#3b82f6" stroke-width="2" fill="none"/>`+text(x,y,name,'#c4b5fd',mid)+text(oneX,oneY,'1','#fff',mid)+text(manyX,manyY,'N','#fff',mid)).join('');
  mode='demo';requestId++;$('#schema-refresh').disabled=false;$('#schema-demo').classList.add('d-none');$('#schema-api').classList.remove('d-none');setHeaderMode('Demo data');
  $('#schema-content').innerHTML=panel('Demo ER diagram (browser-only sample schema)',`<div class="overflow-auto"><svg viewBox="0 0 1000 590" style="min-width:760px;width:100%" font-size="13" role="img" aria-label="Demo ER diagram of sample tables and relationships.">${lines}${boxes}</svg></div>`)+panel('Demo relationships',table(['One','Relationship','Many'],LINKS.map(link=>[link[0],link[2],link[1]])));
  message('Demo mode: this schema and its relationships are static browser samples, not backend or Oracle metadata.','warning');
 };
 const validDataset=item=>item&&typeof item==='object'&&!Array.isArray(item)&&positiveId(item.dataset_id)&&typeof item.dataset_name==='string';
 const validRecord=item=>item&&typeof item==='object'&&!Array.isArray(item);
 const validateSchema=data=>{
  if(!data||typeof data!=='object'||Array.isArray(data)||!Array.isArray(data.tables))throw invalidAPIResponse();
  if(data.tables.some(item=>!validRecord(item)||typeof item.table_name!=='string'||!Array.isArray(item.columns)||item.columns.some(column=>!validRecord(column)||typeof column.column_name!=='string'||(column.data_type!==undefined&&column.data_type!==null&&typeof column.data_type!=='string')||(column.nullable!==undefined&&column.nullable!==null&&typeof column.nullable!=='boolean')||(column.is_primary_key!==undefined&&column.is_primary_key!==null&&typeof column.is_primary_key!=='boolean')||(column.is_foreign_key!==undefined&&column.is_foreign_key!==null&&typeof column.is_foreign_key!=='boolean'))))throw invalidAPIResponse();
  if(data.relationships!==undefined&&(!Array.isArray(data.relationships)||data.relationships.some(relation=>!validRecord(relation)||['from_table','from_column','to_table','to_column'].some(key=>typeof relation[key]!=='string')||(relation.constraint_name!==undefined&&relation.constraint_name!==null&&typeof relation.constraint_name!=='string'))))throw invalidAPIResponse();
  return data;
 };
 const renderBackend=(datasets,tablesByDataset,schemaData)=>{
  const datasetPanels=datasets.length?datasets.map((dataset,index)=>{
   const listed=tablesByDataset[index].tables;
   const tableRows=listed.map(item=>[item.table_name,item.row_count??'Not supplied',item.table_id??'Not supplied']);
   return panel(esc(dataset.dataset_name),`<small class="text-secondary d-block mb-3">Dataset ${esc(dataset.dataset_id)}${dataset.created_at?` · Created ${esc(historyDate(dataset.created_at))}`:''}</small>${tableRows.length?table(['Table','Rows','Table ID'],tableRows):'<p class="text-secondary mb-0">No tables returned for this dataset.</p>'}`,'col-md-6 col-xl-4');
  }).join(''):'<div class="col-12"><p class="text-secondary">No datasets were returned by the backend.</p></div>';
  const schemaPanels=schemaData.tables.length?schemaData.tables.map(tableSchema=>{
   const columns=tableSchema.columns.map(column=>[
    column.column_name,column.data_type??'Not supplied',
    column.nullable===true?'Yes':column.nullable===false?'No':'Not supplied',
    column.is_primary_key===true?'Yes':column.is_primary_key===false?'No':'Not supplied',
    column.is_foreign_key===true?'Yes':column.is_foreign_key===false?'No':'Not supplied'
   ]);
   return panel(esc(tableSchema.table_name),table(['Column','Type','Nullable','Primary key','Foreign key'],columns),'col-md-6 col-xl-4');
  }).join(''):'<div class="col-12"><p class="text-secondary">The schema endpoint returned no table structures.</p></div>';
  let relationshipContent;
  if(schemaData.relationships===undefined)relationshipContent='<p class="text-secondary mb-0">The API did not supply relationship metadata.</p>';
  else if(!schemaData.relationships.length)relationshipContent='<p class="text-secondary mb-0">The API reported no relationships.</p>';
  else relationshipContent=table(['From table','Column','To table','Column','Constraint'],schemaData.relationships.map(relation=>[
   relation.from_table,relation.from_column,relation.to_table,relation.to_column,relation.constraint_name??'Not supplied'
  ]));
  $('#schema-content').innerHTML=`<h5 class="mb-3">Datasets and tables</h5><div class="row g-3 mb-4">${datasetPanels}</div><h5 class="mb-3">Table structures</h5><div class="row g-3 mb-4">${schemaPanels}</div>${panel('Relationships reported by the API',relationshipContent)}`;
 };
 const loadBackend=async()=>{
  mode='api';const current=++requestId;$('#schema-demo').classList.remove('d-none');$('#schema-api').classList.add('d-none');$('#schema-refresh').disabled=true;setHeaderMode('Backend API');
  $('#schema-content').innerHTML='<p class="text-secondary" role="status">Loading datasets, tables, columns and relationships…</p>';message('Loading authenticated schema metadata...','info');
  try{
   const [datasets,rawSchema]=await Promise.all([
    window.SQLInsightsAPI.get('/api/datasets'),
    window.SQLInsightsAPI.get('/api/schema')
   ]);
   if(!Array.isArray(datasets)||datasets.some(dataset=>!validDataset(dataset)))throw invalidAPIResponse();
   const schemaData=validateSchema(rawSchema);
   const tablesByDataset=await Promise.all(datasets.map(async dataset=>{
    const items=await window.SQLInsightsAPI.get(`/api/datasets/${encodeURIComponent(dataset.dataset_id)}/tables`);
    if(!Array.isArray(items)||items.some(item=>!validRecord(item)||typeof item.table_name!=='string'))throw invalidAPIResponse();
    return{dataset,tables:items};
   }));
   if(current!==requestId||mode!=='api')return;
   renderBackend(datasets,tablesByDataset,schemaData);message('Schema metadata loaded from authenticated backend endpoints.','success');
  }catch(error){
   if(current===requestId&&mode==='api'){message(apiErrorMessage(error),'warning');$('#schema-content').textContent='Backend schema metadata is unavailable. Choose demo schema to view the clearly labeled browser sample.'}
  }finally{if(current===requestId)$('#schema-refresh').disabled=false}
 };
 $('#schema-refresh').onclick=loadBackend;
 $('#schema-demo').onclick=renderDemo;
 $('#schema-api').onclick=loadBackend;
 loadBackend();
},
saved(v){
 let mode='api',queries=[];
 v.innerHTML=panel('Saved queries <span class="badge text-bg-info ms-2">Flask API</span>',`<div class="d-flex flex-wrap gap-2 mb-3"><button id="saved-refresh" class="btn btn-sm btn-outline-light">Refresh backend queries</button><button id="saved-demo" class="btn btn-sm btn-outline-warning">Use demo saved queries</button><button id="saved-api" class="btn btn-sm btn-outline-info d-none">Return to backend queries</button></div><div id="saved-message" class="small mb-3" role="status" aria-live="polite"></div><div id="saved-list"></div>`);
 const message=(text,kind='secondary')=>{const el=$('#saved-message');el.className=`small mb-3 text-${kind}`;el.textContent=text};
 const normalize=query=>{
  if(!query||typeof query!=='object'||Array.isArray(query)||!positiveId(query.query_id)||typeof query.query_name!=='string')return null;
  const sql=optionalText(query.sql_text)||optionalText(query.sql);
  if(!sql)return null;
  return {...query,sql_text:sql};
 };
 const draw=()=>{
  if(!queries.length){$('#saved-list').textContent=mode==='demo'?'No demo saved queries yet.':'No saved queries are available for this account.';return}
  $('#saved-list').innerHTML=`<div class="row g-3">${queries.map(query=>{
   const id=esc(query.query_id),dataset=query.dataset_id===undefined?'':`Dataset ${esc(query.dataset_id)}`,created=query.created_at?`Created ${esc(historyDate(query.created_at))}`:'Creation date unavailable';
   return `<div class="col-md-6 col-xl-4"><section class="panel h-100"><h5 class="mb-2">${esc(query.query_name)}</h5><small class="text-secondary">Query ${id}${dataset?` · ${dataset}`:''}<br>${created}</small><div class="d-flex flex-wrap gap-2 mt-3"><button class="btn btn-sm btn-outline-light" data-saved-view="${id}">View SQL</button>${qbtn(query.sql_text,'Load in SQL Playground')}<button class="btn btn-sm btn-outline-danger" data-saved-delete="${id}">Delete</button></div><pre id="saved-sql-${id}" class="text-info text-wrap mt-3 d-none">${esc(query.sql_text)}</pre></section></div>`;
  }).join('')}</div>`;
 };
 const loadBackend=async()=>{
  mode='api';queries=[];$('#saved-api').classList.add('d-none');$('#saved-demo').classList.remove('d-none');$('#saved-refresh').disabled=true;
  message('Loading authenticated saved queries from Flask...','info');$('#saved-list').innerHTML='<div class="text-secondary" role="status">Loading saved queries…</div>';
  try{
   const result=await window.SQLInsightsAPI.get('/api/queries');
   if(!Array.isArray(result))throw invalidAPIResponse();
   queries=result.map(normalize);
   if(queries.some(query=>!query))throw invalidAPIResponse();
   message(`Backend saved queries loaded: ${queries.length} record(s).`,'success');draw();
  }catch(error){message(apiErrorMessage(error),'warning');$('#saved-list').textContent='Backend saved queries are unavailable. Choose demo mode to view browser-only sample queries.'}
  finally{$('#saved-refresh').disabled=false}
 };
 $('#saved-refresh').onclick=loadBackend;
 $('#saved-demo').onclick=()=>{
  mode='demo';queries=saved().map(normalize).filter(Boolean);$('#saved-demo').classList.add('d-none');$('#saved-api').classList.remove('d-none');
  message('Demo mode: saved queries are stored only in this browser and are not backend records.','warning');draw();
 };
 $('#saved-api').onclick=loadBackend;
 $('#saved-list').addEventListener('click',async event=>{
  const view=event.target.closest('[data-saved-view]');
  if(view){
   const sql=$(`#saved-sql-${view.dataset.savedView}`);
   if(sql){sql.classList.toggle('d-none');view.textContent=sql.classList.contains('d-none')?'View SQL':'Hide SQL'}
   return;
  }
  const remove=event.target.closest('[data-saved-delete]');
  if(!remove||!window.confirm('Delete this saved query?'))return;
  const id=remove.dataset.savedDelete;
  if(mode==='demo'){
   removeQuery(Number(id));queries=saved().map(normalize).filter(Boolean);message('Deleted from browser demo mode only.','warning');draw();return;
  }
  remove.disabled=true;message('Deleting saved query...','info');
  try{
   await window.SQLInsightsAPI.delete(`/api/queries/${encodeURIComponent(id)}`);
   queries=queries.filter(query=>String(query.query_id)!==id);
   draw();
   message('Saved query deleted from the backend.','success');
  }catch(error){remove.disabled=false;message(apiErrorMessage(error,'delete'),'warning')}
 });
 loadBackend();
}
};
const page=document.body.dataset.page;
shell(page);
if(window.Chart){Chart.defaults.color='#97a3c6';Chart.defaults.borderColor='#263158'}
$('#view').addEventListener('click',e=>{
 const{q,view}=e.target.dataset;
 if(q)open_(q);
 if(view){const h=hist().find(h=>h.execution_id==view);$('#detail').innerHTML=`<pre class="text-info text-wrap mt-3">execution_id ${h.execution_id}, query_id ${h.query_id??'NULL'}, user_id ${h.user_id}, dataset_id ${h.dataset_id}\n${esc(h.demo_sql_text)}</pre>`}
});
PAGES[page]($('#view'));
