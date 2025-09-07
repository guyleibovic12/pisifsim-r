async function api(url, data, method){
  const res = await fetch(url, {
    method: method || "POST",
    headers: {"Content-Type":"application/json"},
    body: data ? JSON.stringify(data) : undefined
  });
  const json = await res.json().catch(()=>({}));
  return {ok: res.ok, status:res.status, ...json};
}
async function logout(){ await api("/api/logout",{}); location.href="login.html"; }

// login
const form = document.getElementById("loginForm");
if(form){
  form.onsubmit = async e => {
    e.preventDefault();
    const {ok, error, role} = await api("/api/login", {username: form.username.value, password: form.password.value});
    if(!ok) document.getElementById("msg").textContent = error || "שגיאה";
    else {
      if(role==="admin") location="dashboard-admin.html";
      else if(role==="teacher") location="dashboard-teacher.html";
      else location="dashboard-student.html";
    }
  };
}

// change password
const pwForm = document.getElementById("pwForm");
if(pwForm){
  pwForm.onsubmit = async e => {
    e.preventDefault();
    const {ok, error} = await api("/api/change-password", {oldPass: pwForm.oldPass.value, newPass: pwForm.newPass.value});
    const msg = document.getElementById("msg");
    if(!ok) msg.textContent = error || "שגיאה";
    else { alert("עודכן ✔"); location.href="login.html"; }
  };
}
