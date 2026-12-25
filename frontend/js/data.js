// Shared demo data layer (not Oracle). Names match the five Oracle tables.
const make=(c,r)=>({cols:c.split(','),rows:r.split(';').map(r=>r.split(',').map(v=>v===''?null:isNaN(v)?v:+v))});
const DB={
STUDENTS:make('student_id,name,semester,cgpa','101,Aarav Sharma,5,8.7;102,Diya Nair,5,9.1;103,Rohan Gupta,3,7.4;104,Sneha Reddy,7,8.9;105,Kabir Khan,3,6.8;106,Meera Iyer,5,9.4'),
MARKS:make('mark_id,student_id,subject,marks','1,101,DBMS,88;2,102,DBMS,94;3,103,DBMS,71;4,104,DBMS,86;5,105,DBMS,;6,106,DBMS,97;7,106,DBMS,97'),
PRODUCTS:make('product_id,product_name,category,price,stock','1,Laptop,Electronics,55000,24;2,Headphones,Accessories,2500,130;3,Monitor,Electronics,14000,8;4,Keyboard,Accessories,1200,95;5,Desk Chair,Furniture,7500,6'),
EMPLOYEES:make('emp_id,name,job_title,salary','1,Ananya Rao,Manager,92000;2,Vikram Singh,Developer,78000;3,Priya Das,Executive,48000;4,Arjun Menon,Engineer,66000;5,Neha Joshi,Analyst,61000')};
const USER={user_id:1,username:'demo_user',email:'demo@example.com'};
const DATASETS=[['Student Performance','2026-12-01'],['Sales Data','2026-12-05'],['Employee Details','2026-12-08']].map(([dataset_name,created_at],i)=>({dataset_id:i+1,owner_user_id:1,dataset_name,source_type:'CSV',created_at}));
const TABLES=[['STUDENTS',1],['MARKS',1],['PRODUCTS',2],['EMPLOYEES',3]].map(([table_name,dataset_id],i)=>({table_id:i+1,dataset_id,table_name,row_count:DB[table_name].rows.length}));
const dsOf=t=>TABLES.find(x=>x.table_name===t)?.dataset_id;
const dsName=id=>DATASETS.find(d=>d.dataset_id===id)?.dataset_name;
const get=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))??d}catch{return d}};
const put=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch{}};
const SEED_Q=[['Top students','SELECT * FROM students ORDER BY cgpa DESC;',1],['Low stock check','SELECT * FROM products WHERE stock < 10;',2],['Average salary','SELECT AVG(salary) AS avg_salary FROM employees;',3]].map(([query_name,sql_text,dataset_id],i)=>({query_id:i+1,user_id:1,dataset_id,query_name,sql_text,created_at:'2026-12-1'+i}));
// demo_sql_text is demo-only: QUERY_HISTORY has no SQL column.
const SEED_H=[[4,3,3,.5,1,'Success','2026-12-22T16:10',SEED_Q[2].sql_text],[3,null,3,.2,0,'Error','2026-12-21T11:32','SELECT salry FROM employees;'],[2,2,2,.4,2,'Success','2026-12-20T14:05',SEED_Q[1].sql_text],[1,1,1,.6,6,'Success','2026-12-19T10:15',SEED_Q[0].sql_text]].map(([execution_id,query_id,dataset_id,execution_time_ms,rows_returned,execution_status,executed_at,demo_sql_text])=>({execution_id,query_id,user_id:1,dataset_id,execution_time_ms,rows_returned,execution_status,executed_at,demo_sql_text}));
const saved=()=>get('v2_queries',SEED_Q);
const hist=()=>get('v2_history',SEED_H);
const qName=h=>saved().find(q=>q.query_id===h.query_id)?.query_name??'Unsaved query';
const tablesIn=sql=>[...sql.replace(/'[^']*'/g,"''").matchAll(/\b(?:from|join)\s+([a-z_]\w*)/gi)].map(m=>m[1].toUpperCase());
function addQuery(sql_text){const all=saved(),query_id=Math.max(0,...all.map(q=>q.query_id))+1;put('v2_queries',[...all,{query_id,user_id:1,dataset_id:dsOf(tablesIn(sql_text)[0])??dsOf(get('sel','STUDENTS')),query_name:'Query '+query_id,sql_text,created_at:new Date().toISOString().slice(0,10)}])}
function removeQuery(id){put('v2_queries',saved().filter(q=>q.query_id!==id));put('v2_history',hist().map(h=>h.query_id===id?{...h,query_id:null}:h))}
// Browser-only SELECT engine (AlaSQL). Replace with a fetch() to PHP later.
function demoRun(sql){
 const s=sql.trim().replace(/;$/,''),bare=s.replace(/'[^']*'/g,"''");
 if(!/^select\b/i.test(bare)||/;|->|@|\binto\b|\b(from|join)\s+\w+\s*\(/i.test(bare))throw new Error('Demo mode runs one read-only SELECT statement.');
 const used=tablesIn(s),bad=used.find(t=>!DB[t]);
 if(!used.length||bad)throw new Error('Table not found: '+(bad??'add a FROM clause')+'. Available: '+Object.keys(DB).join(', '));
 if(new Set(used.map(dsOf)).size>1)throw new Error('Use tables from one dataset per query.');
 const known=new Set('select distinct from where and or not in is null like between exists as join inner left right outer full on group by having order asc desc count sum avg min max round upper lower fetch first next rows only limit union all case when then else end any'.split(' '));
 used.forEach(t=>[t,...DB[t].cols].forEach(w=>known.add(w.toLowerCase())));
 for(const m of bare.matchAll(/(?:\bas\s+|\b(?:from|join)\s+\w+\s+|\)\s*)([a-z_]\w*)/gi))known.add(m[1].toLowerCase());
 const unknown=(bare.replace(/''/g,' ').match(/\b[a-z_]\w*/gi)||[]).find(w=>!known.has(w.toLowerCase()));
 if(unknown)throw new Error('Unknown column or keyword: '+unknown);
 alasql.options.casesensitive=false;
 for(const[n,t]of Object.entries(DB)){const k=n.toLowerCase();alasql(`CREATE TABLE IF NOT EXISTS ${k}`);alasql.tables[k].data=t.rows.map(r=>Object.fromEntries(t.cols.flatMap((c,i)=>r[i]===null?[]:[[c,r[i]]])))}
 const res=alasql(s.replace(/fetch\s+(first|next)\s+(\d+)\s+rows\s+only/i,'LIMIT $2'));
 const cols=res.length?Object.keys(Object.assign({},...res)):[];
 return{cols,rows:res.map(r=>cols.map(c=>r[c]??null))};
}
