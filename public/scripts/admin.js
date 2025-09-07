async function refreshUsers(){
  const r = await fetch('/api/admin/users'); const users = await r.json();
  const tbody = document.getElementById('uTable');
  tbody.innerHTML = users.map(u => `
    <tr>
      <td>${u.id}</td><td>${u.username}</td><td>${u.role}</td><td>${u.mosaics||0}</td>
      <td><button onclick="delUser(${u.id})">מחק</button></td>
    </tr>
  `).join('');
}
async function delUser(id){
  if(!confirm('למחוק משתמש?')) return;
  await fetch('/api/admin/users/'+id, {method:'DELETE'});
  await refreshUsers();
}
document.getElementById('uAdd')?.addEventListener('click', async ()=>{
  const data = {username: uUser.value.trim(), role: uRole.value, password: uPass.value, mosaics: +uMos.value || 0};
  const r = await fetch('/api/admin/users', {method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(data)});
  const j = await r.json(); if(!r.ok) uMsg.textContent = j.error || 'שגיאה'; else { uMsg.textContent=''; await refreshUsers(); }
});

async function refreshClasses(){
  const r = await fetch('/api/admin/classes'); const rows = await r.json();
  const tbody = document.getElementById('cTable');
  tbody.innerHTML = rows.map(c => `
    <tr><td>${c.id}</td><td>${c.name}</td><td>${c.teacher} (#${c.teacher_id})</td>
      <td><button onclick="delClass(${c.id})">מחק</button></td></tr>`).join('');
}
async function delClass(id){
  if(!confirm('למחוק כיתה?')) return;
  await fetch('/api/admin/classes/'+id, {method:'DELETE'});
  await refreshClasses();
}
document.getElementById('cAdd')?.addEventListener('click', async ()=>{
  const data = {name: cName.value.trim(), teacher_id: +cTeacher.value};
  const r = await fetch('/api/admin/classes', {method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(data)});
  const j = await r.json(); if(!r.ok) cMsg.textContent = j.error || 'שגיאה'; else { cMsg.textContent=''; await refreshClasses(); }
});

document.getElementById('eEnroll')?.addEventListener('click', async ()=>{
  const data = {student_id: +eSid.value};
  const r = await fetch(`/api/admin/classes/${eCid.value}/enroll`, {method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(data)});
  const j = await r.json(); eMsg.textContent = r.ok ? 'שויך ✔' : (j.error||'שגיאה');
});
document.getElementById('eRemove')?.addEventListener('click', async ()=>{
  const r = await fetch(`/api/admin/classes/${eCid.value}/enroll/${eSid.value}`, {method:'DELETE'});
  eMsg.textContent = r.ok ? 'הוסר ✔' : 'שגיאה';
});

refreshUsers(); refreshClasses();
