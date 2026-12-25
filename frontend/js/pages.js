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

const PAGES={
dashboard(v){
 const h=hist();
 v.innerHTML=[['Datasets',DATASETS.length,'datasets'],['Database tables',TABLES.length,'datasets'],['SQL queries saved',saved().length,'saved'],['Query executions',h.length,'history']].map(([l,n,p])=>`<div class="col-sm-6 col-xl-3"><a href="${p}.html" class="panel lift stat d-block text-reset">${l}<b>${n}</b></a></div>`).join('')+stat('Average execution time (ms)',avg(h.map(x=>x.execution_time_ms)),'col-sm-6')+stat('Total rows returned',h.reduce((a,x)=>a+x.rows_returned,0),'col-sm-6')+panel('Tables in each dataset',canvas('a'),'col-xl-8')+panel('Execution status',canvas('b'),'col-xl-4')+panel('Recent queries',histTable(h.slice(0,5))+'<div id="detail"></div>');
 chart('a','bar',DATASETS.map(d=>d.dataset_name),DATASETS.map(d=>TABLES.filter(t=>t.dataset_id===d.dataset_id).length),'Tables');
 chart('b','doughnut',['Success','Error'],['Success','Error'].map(x=>h.filter(r=>r.execution_status===x).length),'Executions');
},
datasets(v){
 v.innerHTML=panel('Upload a CSV','<input type="file" id="file" class="form-control" accept=".csv"><div class="form-text">CSV only, up to 2 MB. Preview happens in your browser; nothing is stored in Oracle.</div><div id="csv" class="mt-3"></div>')+DATASETS.map(d=>panel(d.dataset_name,`<small class="text-secondary d-block mb-2">dataset_id: ${d.dataset_id}<br>source_type: ${d.source_type}<br>created_at: ${d.created_at}</small>`+TABLES.filter(t=>t.dataset_id===d.dataset_id).map(t=>`<button class="btn btn-sm btn-outline-light me-2 mb-2" data-t="${t.table_name}">${t.table_name}</button>`).join(''),'col-md-4')).join('')+panel('DATABASE_TABLES records',rel(TABLES))+panel('<span id="name"></span>','<div id="preview"></div>');
 const show=n=>{put('sel',n);$('#name').textContent=n+' preview';$('#preview').innerHTML=table(DB[n].cols,DB[n].rows)+qbtn(`SELECT * FROM ${n.toLowerCase()};`,'Explore in playground')};
 show(sel());
 $('#file').onchange=async e=>{
  const f=e.target.files[0];if(!f)return;
  const fail=m=>$('#csv').innerHTML=`<div class="alert alert-danger mb-0">${esc(m)}</div>`;
  if(!/\.csv$/i.test(f.name))return fail('Choose a file ending in .csv.');
  if(f.size>2097152)return fail('File is larger than 2 MB.');
  const s=(await f.text()).replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n')+'\n',rows=[];let row=[],cell='',q=false;
  if(s.includes('\0'))return fail('This is not a text CSV file.');
  for(let i=0;i<s.length;i++){const ch=s[i];
   if(ch==='"'){if(q&&s[i+1]==='"'){cell+='"';i++}else q=!q}
   else if(!q&&(ch===','||ch==='\n')){row.push(cell);cell='';if(ch==='\n'){if(row.some(x=>x))rows.push(row);row=[]}}
   else cell+=ch}
  if(q||!rows.length)return fail(q?'A quoted value is never closed.':'The file is empty.');
  const bad=rows.findIndex(r=>r.length!==rows[0].length);
  if(bad>0)return fail(`Record ${bad+1} has a different number of columns from the header.`);
  $('#csv').innerHTML=`<p>${rows.length-1} rows, ${rows[0].length} columns. First 5 rows (not saved to Oracle):</p>`+table(rows[0],rows.slice(1,6));
 };
 v.onclick=e=>{const n=e.target.dataset.t;if(n)show(n)};
},
playground(v){
 v.innerHTML=panel('Editor <span class="badge text-bg-warning ms-2">Demo mode, not Oracle</span>',`<textarea id="sql"></textarea><div class="d-flex flex-wrap gap-2 mt-3"><button class="btn btn-primary px-4" id="run"><i class="bi bi-play-fill"></i> Run query</button><button class="btn btn-outline-light" id="save"><i class="bi bi-bookmark"></i> Save query</button><small class="text-secondary ms-auto align-self-center">Ctrl+Enter runs</small></div>`)+panel('Results','<div class="d-flex flex-wrap gap-3 mb-3" role="status"><span id="status" class="badge text-bg-secondary">Ready</span><small id="time" class="text-secondary"></small></div><div id="out">Run a query to see results.</div>');
 let ed;
 const run=()=>{
  const sql=ed.getValue().trim(),start=performance.now();let r,err;
  try{r=demoRun(sql)}catch(e){err=e.message}
  const ms=+(performance.now()-start).toFixed(2),h=hist(),t=tablesIn(sql).find(x=>DB[x]);
  if(t)put('sel',t);
  $('#time').textContent=`Browser demo time: ${ms} ms`;
  $('#status').className='badge text-bg-'+(r?'success':'danger');
  $('#status').textContent=r?`Success, ${r.rows.length} rows`:'Error';
  $('#out').innerHTML=r?(r.rows.length?table(r.cols,r.rows):'The query ran and returned no rows.'):`<div class="alert alert-danger mb-0">${esc(err)}</div>`;
  put('v2_history',[{execution_id:Math.max(0,...h.map(x=>x.execution_id))+1,query_id:saved().find(q=>q.sql_text===sql)?.query_id??null,user_id:1,dataset_id:dsOf(t??sel()),execution_time_ms:ms,rows_returned:r?r.rows.length:0,execution_status:r?'Success':'Error',executed_at:new Date().toISOString(),demo_sql_text:sql},...h]);
  put('draft',sql);
 };
 ed=CodeMirror.fromTextArea($('#sql'),{mode:'text/x-plsql',theme:'dracula',lineNumbers:true,lineWrapping:true,extraKeys:{'Ctrl-Enter':run,'Cmd-Enter':run}});
 ed.setValue(get('draft',`SELECT * FROM ${sel().toLowerCase()};`));
 $('#run').onclick=run;
 $('#save').onclick=()=>{const s=ed.getValue().trim();if(!s)return;if(!saved().some(q=>q.sql_text===s))addQuery(s);$('#save').textContent='Saved'};
 ed.on('change',()=>$('#save').textContent='Save query');
},
insights(v){
 v.innerHTML=panel('Dataset summary',`<select id="ds" class="form-select mb-3" aria-label="Table">${tableOpts()}</select><p id="sum" class="mb-0"></p>`)+'<div class="col-12"><div class="row g-3" id="kpi"></div></div>';
 const draw=()=>{
  const n=$('#ds').value,t=DB[n],l=n.toLowerCase();put('sel',n);
  const dup=t.rows.length-new Set(t.rows.map(r=>JSON.stringify(r.slice(1)))).size;
  $('#sum').textContent=`${dsName(dsOf(n))} / ${n}: ${t.cols.join(', ')}. Duplicates ignore the ID column.`;
  const x={STUDENTS:[['Average CGPA','SELECT AVG(cgpa) AS avg_cgpa FROM students;'],['Highest CGPA','SELECT * FROM students ORDER BY cgpa DESC FETCH FIRST 1 ROWS ONLY;']],MARKS:[['Highest marks','SELECT MAX(marks) AS highest FROM marks;'],['Lowest marks','SELECT MIN(marks) AS lowest FROM marks;']],PRODUCTS:[['Products to restock (stock below 10)','SELECT * FROM products WHERE stock < 10;']],EMPLOYEES:[['Average salary','SELECT AVG(salary) AS avg_salary FROM employees;']]}[n];
  $('#kpi').innerHTML=[['Total records',t.rows.length],['Total columns',t.cols.length],['Missing values',t.rows.flat().filter(a=>a===null).length],['Duplicate records',dup]].map(([a,b])=>stat(a,b,'col-6 col-lg-3')).join('')+panel('Maximum, minimum and average',table(['Column','Maximum','Minimum','Average'],numeric(n).map(i=>{const a=nums(n,i);return[t.cols[i],Math.max(...a),Math.min(...a),avg(a)]})))+x.map(([a,q])=>{let out='';if(n==='MARKS'){const m=nums(n,3);out=a[0]==='H'?Math.max(...m):Math.min(...m)}else if(n==='STUDENTS')out=a[0]==='A'?avg(nums(n,3)):Math.max(...nums(n,3));else if(n==='PRODUCTS')out=t.rows.filter(r=>r[4]<10).map(r=>r[1]).join(', ');else out=inr(avg(nums(n,3)));return panel(a,`<p class="fs-4">${out}</p>`+qbtn(q,'Open query'),'col-md-6')}).join('');
 };
 $('#ds').value=sel();$('#ds').onchange=draw;draw();
},
visualize(v){
 const pick=(id,label)=>`<div class="col-sm-6 col-lg"><label class="form-label" for="${id}">${label}</label><select id="${id}" class="form-select"></select></div>`;
 v.innerHTML=panel('Build a chart',`<div class="row g-2 mb-3">${pick('ds','Dataset')+pick('tb','Table')+pick('x','X-axis')+pick('y','Y-axis')+pick('agg','Repeated labels')+pick('type','Chart type')}</div><p id="msg" class="text-warning"></p>${canvas('main')}`)+panel('CGPA by student',canvas('s'),'col-lg-6')+panel('Salary by employee',canvas('e'),'col-lg-6');
 const fill=(id,a)=>$('#'+id).innerHTML=a.map(([val,t])=>`<option value="${val}">${t}</option>`).join('');
 fill('ds',DATASETS.map(d=>[d.dataset_id,d.dataset_name]));fill('agg',[['avg','Average'],['sum','Sum']]);fill('type',['bar','line','pie','doughnut'].map(t=>[t,t]));
 let c;
 const draw=()=>{
  c?.destroy();c=null;
  const t=$('#tb').value,x=+$('#x').value,y=+$('#y').value,g=new Map();
  DB[t].rows.forEach(r=>{if(r[x]!==null&&r[y]!==null)g.set(r[x],[...g.get(r[x])??[],r[y]])});
  const bad=$('#y').value===''||x===y||!g.size;
  $('#msg').textContent=bad?'Choose two different columns, with a numeric Y-axis.':'';
  if(bad)return;
  const grouped=[...g.values()].some(a=>a.length>1),a=$('#agg').value,type=$('#type').value;
  const name=(grouped?(a==='avg'?'Average ':'Total '):'')+DB[t].cols[y],title=`${name} by ${DB[t].cols[x]} (${t})`;
  c=chart('main',type,[...g.keys()].map(String),[...g.values()].map(n=>a==='avg'?avg(n):n.reduce((p,q)=>p+q,0)),name);
  c.options.plugins.title={display:true,text:title};
  if(['bar','line'].includes(type))c.options.scales={x:{title:{display:true,text:DB[t].cols[x]}},y:{beginAtZero:true,title:{display:true,text:name}}};
  c.update();
 };
 const cols=()=>{const t=$('#tb').value,n=numeric(t);put('sel',t);fill('x',DB[t].cols.map((a,i)=>[i,a]));fill('y',n.map(i=>[i,DB[t].cols[i]]));$('#x').value=t==='MARKS'?1:t==='PRODUCTS'?2:1;$('#y').value=n.at(-1);draw()};
 const tabs=t=>{fill('tb',TABLES.filter(a=>a.dataset_id==$('#ds').value).map(a=>[a.table_name,a.table_name]));if(t)$('#tb').value=t;cols()};
 $('#ds').value=dsOf(sel());tabs(sel());
 $('#ds').onchange=()=>tabs();$('#tb').onchange=cols;['x','y','agg','type'].forEach(i=>$('#'+i).onchange=draw);
 const by=(t,i)=>DB[t].rows.map(r=>r[i]);
 chart('s','bar',by('STUDENTS',1),by('STUDENTS',3),'CGPA');chart('e','bar',by('EMPLOYEES',1),by('EMPLOYEES',3),'Salary');
},
history(v){
 v.innerHTML=panel('',`<div class="row g-2 mb-3"><div class="col-md-6"><input id="q" class="form-control" placeholder="Search name or SQL" aria-label="Search queries"></div><div class="col-md-3"><select id="f" class="form-select" aria-label="Status"><option value="">All statuses</option><option>Success</option><option>Error</option></select></div><div class="col-md-3"><select id="o" class="form-select" aria-label="Sort"><option value="-1">Newest first</option><option value="1">Oldest first</option></select></div></div><div id="list"></div><div id="detail"></div>`);
 const draw=()=>{const s=$('#q').value.toLowerCase(),r=hist().filter(h=>(qName(h)+' '+h.demo_sql_text).toLowerCase().includes(s)&&(!$('#f').value||h.execution_status===$('#f').value)).sort((a,b)=>$('#o').value*(new Date(a.executed_at)-new Date(b.executed_at)));$('#list').innerHTML=r.length?histTable(r):'No queries match. Try a different search or status.'};
 $('#q').oninput=$('#f').onchange=$('#o').onchange=draw;draw();
},
schema(v){
 const text=(x,y,t,fill='#e2e8f0',extra='')=>`<text x="${x}" y="${y}" fill="${fill}" ${extra}>${t}</text>`,mid='text-anchor="middle"';
 const boxes=Object.entries(SCHEMA).map(([n,{x,y,cols}])=>`<rect x="${x}" y="${y}" width="220" height="${44+cols.length*22}" rx="10" fill="#0d1430" stroke="#8b5cf6"/>${text(x+12,y+24,n,'#fff','font-weight="700"')}<path d="M${x} ${y+36}h220" stroke="#263158"/>`+cols.map((c,i)=>{const[name,key='',nul='']=c.split(' ');return text(x+12,y+58+i*22,name+(nul?' (nullable)':''),'#e2e8f0',key==='PK'?'text-decoration="underline"':'')+text(x+188,y+58+i*22,key,'#22d3ee')}).join('')).join('');
 const lines=LINKS.map(([,,n,d,x,y,ax,ay,bx,by])=>`<path d="${d}" stroke="#3b82f6" stroke-width="2" fill="none"/>`+text(x,y,n,'#c4b5fd',mid)+text(ax,ay,'1','#fff',mid)+text(bx,by,'N','#fff',mid)).join('');
 v.innerHTML=panel('ER diagram',`<div class="overflow-auto"><svg viewBox="0 0 1000 590" style="min-width:760px;width:100%" font-size="13" role="img" aria-label="ER diagram of five tables. Relationships are listed below.">${lines}${boxes}</svg></div>`)+panel('Relationships',table(['One','Relationship','Many'],LINKS.map(l=>[l[0],l[2],l[1]])));
},
saved(v){
 const draw=()=>{v.innerHTML=saved().map(q=>panel(esc(q.query_name),`<small class="text-secondary">query_id ${q.query_id}<br>${dsName(q.dataset_id)}, created ${q.created_at}</small><pre class="text-info text-wrap mt-2">${esc(q.sql_text)}</pre>${qbtn(q.sql_text,'Open')} <button class="btn btn-sm btn-outline-danger" data-del="${q.query_id}">Delete</button>`,'col-md-6 col-xl-4')).join('')||panel('','No saved queries yet. <a href="playground.html">Write one in the playground</a>.')};
 v.addEventListener('click',e=>{const id=+e.target.dataset.del;if(id&&confirm('Delete this saved query? Its history records are kept.')){removeQuery(id);draw()}});
 draw();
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
