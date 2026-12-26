const $=s=>document.querySelector(s);
const esc=v=>String(v).replace(/[&<>"']/g,c=>`&#${c.charCodeAt(0)};`);
const inr=n=>'₹'+n.toLocaleString('en-IN');
const table=(cols,rows)=>`<div class="table-responsive"><table class="table table-hover"><thead><tr>${cols.map(c=>`<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map(v=>`<td>${esc(v??'NULL')}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
const panel=(title,body,col='col-12')=>`<div class="${col}"><section class="panel">${title?`<h5 class="mb-3">${title}</h5>`:''}${body}</section></div>`;
const NAV=[['dashboard','Dashboard','grid-1x2'],['datasets','Datasets','folder2'],['playground','SQL playground','terminal'],['insights','Smart insights','lightbulb'],['visualize','Visualizations','bar-chart'],['history','Query history','clock-history'],['schema','Schema explorer','diagram-3'],['saved','Saved queries','bookmark']];
const BRAND='<span class="brand"><i class="bi bi-database-fill-gear"></i> SQL Insights</span>';
function shell(page){
 const title=NAV.find(n=>n[0]===page)[1];
 document.body.innerHTML=`<aside class="side offcanvas-lg offcanvas-start" id="side"><div class="p-3 d-flex flex-column h-100 w-100">${BRAND}<nav class="nav flex-column gap-1 mt-4">${NAV.map(([id,t,i])=>`<a class="nav-link ${id===page?'active':''}" href="${id}.html"><i class="bi bi-${i} me-2"></i>${t}</a>`).join('')}</nav><a class="nav-link text-secondary mt-auto" href="../login.html"><i class="bi bi-box-arrow-left me-2"></i>Log out</a></div></aside>
 <main class="p-3 p-md-4"><header class="d-flex align-items-center gap-3 mb-4"><button class="btn btn-outline-light d-lg-none" data-bs-toggle="offcanvas" data-bs-target="#side" aria-label="Open menu"><i class="bi bi-list"></i></button><h2 class="m-0">${title}</h2><span class="badge text-bg-secondary ms-auto">Demo data${get('username','')?', '+esc(get('username','')):''}</span></header><div class="row g-3" id="view"></div></main>`;
}
function chart(id,type,labels,data,label){
 const c=['#8b5cf6','#3b82f6','#22d3ee','#f472b6','#fbbf24','#34d399'],round=['pie','doughnut'].includes(type);
 return new Chart($('#'+id),{type,data:{labels,datasets:[{label,data,backgroundColor:type==='line'?'#8b5cf633':c,borderColor:type==='line'?c[0]:'#121a35',fill:true,tension:.35}]},options:{maintainAspectRatio:false,plugins:{legend:{display:round}}}});
}
const canvas=id=>`<div class="chart"><canvas id="${id}"></canvas></div>`;
function auth(){
 const f=$('#auth');
 const message=$('#auth-message'),demo=$('#demo-mode'),submit=f.querySelector('[type="submit"]');
 const registration=Boolean(f.elements.namedItem('username'));
 const showMessage=(text,kind='danger')=>{message.textContent=text;message.className=`alert alert-${kind}`};
 demo.addEventListener('click',()=>{location.href='pages/dashboard.html'});
 f.addEventListener('submit',async e=>{
  e.preventDefault();
  const password=f.elements.namedItem('password'),confirm=f.elements.namedItem('confirm');
  if(confirm)confirm.setCustomValidity(confirm.value===password.value?'':'Passwords do not match');
  f.classList.add('was-validated');
  if(!f.checkValidity())return;
  message.classList.add('d-none');
  submit.disabled=true;
  try{
   const body={email:f.elements.namedItem('email').value,password:password.value};
   if(registration){
    body.username=f.elements.namedItem('username').value;
    await window.SQLInsightsAPI.post('/api/auth/register',body);
    showMessage('Account created. You can now log in.','success');
    f.reset();
    f.classList.remove('was-validated');
    return;
   }
   await window.SQLInsightsAPI.post('/api/auth/login',body);
   const state=await window.SQLInsightsAPI.get('/api/auth/session');
   if(!state.authenticated)throw new window.SQLInsightsAPI.APIError('The backend did not establish an authenticated session.',{code:'session_not_established',status:200});
   location.href='pages/dashboard.html';
  }catch(error){
   showMessage(error.message||'The authentication request failed.');
  }finally{
   submit.disabled=false;
  }
 });
 f.addEventListener('input',()=>{
  if(message)message.classList.add('d-none');
  const password=f.elements.namedItem('password'),confirm=f.elements.namedItem('confirm');
  if(confirm)confirm.setCustomValidity(confirm.value===password.value?'':'Passwords do not match');
 });
}
