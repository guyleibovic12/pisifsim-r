async function loadSummary(){
  const r = await fetch('/api/student/summary'); const j = await r.json();
  document.getElementById('mosaics').textContent = j.mosaics ?? 0;
  document.getElementById('whoami').textContent = j.username;
}
loadSummary();
