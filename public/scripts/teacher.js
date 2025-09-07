async function loadMyClasses(){
  const r = await fetch('/api/teacher/classes'); const rows = await r.json();
  const wrap = document.getElementById('classes');
  wrap.innerHTML = rows.length ? rows.map(c => `<div class="stat"><div><div class="badge">כיתה</div><div>${c.name}</div></div><div>#${c.id}</div></div>`).join('') : '<small>אין כיתות משוייכות.</small>';
}
document.getElementById('setBtn')?.addEventListener('click', async ()=>{
  const data = {password: setPwd.value};
  const r = await fetch(`/api/teacher/classes/${setId.value}/password`, {method:'PATCH', headers:{'Content-Type':'application/json'}, body: JSON.stringify(data)});
  const j = await r.json(); setMsg.textContent = r.ok ? 'עודכן ✔' : (j.error||'שגיאה');
});
document.getElementById('enterBtn')?.addEventListener('click', async ()=>{
  const data = {password: enterPwd.value};
  const r = await fetch(`/api/teacher/classes/${enterId.value}/enter`, {method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(data)});
  const j = await r.json(); enterMsg.textContent = r.ok ? ('נכנסת לכיתה "'+j.name+'" ✔') : (j.error||'שגיאה');
});
loadMyClasses();
