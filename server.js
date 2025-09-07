const express = require("express");
const session = require("express-session");
const bcrypt = require("bcrypt");
const Database = require("better-sqlite3");
const helmet = require("helmet");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;
const SESSION_SECRET = process.env.SESSION_SECRET || "change-this-secret";

// --- DB ---
const db = new Database("db.sqlite");
db.pragma("journal_mode = wal");
db.prepare(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    role TEXT CHECK(role in ('admin','teacher','student')) NOT NULL,
    passwordHash TEXT NOT NULL,
    mosaics INTEGER DEFAULT 0
  );
`).run();
db.prepare(`
  CREATE TABLE IF NOT EXISTS classes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    teacher_id INTEGER NOT NULL,
    classPasswordHash TEXT,
    FOREIGN KEY(teacher_id) REFERENCES users(id)
  );
`).run();
db.prepare(`
  CREATE TABLE IF NOT EXISTS enrollments (
    class_id INTEGER NOT NULL,
    student_id INTEGER NOT NULL,
    PRIMARY KEY (class_id, student_id),
    FOREIGN KEY(class_id) REFERENCES classes(id),
    FOREIGN KEY(student_id) REFERENCES users(id)
  );
`).run();

// bootstrap: no default demo users.
const count = db.prepare("SELECT COUNT(*) AS c FROM users").get().c;
if (count === 0) {
  const adminPass = cryptoRandomString(14);
  const hash = bcrypt.hashSync(adminPass, 10);
  db.prepare("INSERT INTO users (username, role, passwordHash) VALUES (?,?,?)")
    .run("admin", "admin", hash);
  console.log("=== פסיפסים – חשבון אדמין ראשוני נוצר ===");
  console.log("שם משתמש: admin");
  console.log("סיסמה חד-פעמית:", adminPass);
  console.log("נא להתחבר ולשנות סיסמה מיד.");
}
function cryptoRandomString(len){
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%^&*";
  let out = "";
  for (let i=0;i<len;i++){
    out += chars[Math.floor(Math.random()*chars.length)];
  }
  return out;
}

// --- app & security ---
app.use(helmet());
app.use(express.urlencoded({extended:true}));
app.use(express.json());
app.use(session({
  secret: SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: "lax" }
}));
app.use(express.static(path.join(__dirname, "public")));

// helpers
function requireLogin(req,res,next){
  if(!req.session.user) return res.status(401).json({error:"לא מחובר"});
  next();
}
function requireRole(role){
  return (req,res,next)=>{
    if(!req.session.user) return res.status(401).json({error:"לא מחובר"});
    if(req.session.user.role !== role) return res.status(403).json({error:"גישה אסורה"});
    next();
  }
}
function isUsernameValid(u){ return /^[a-zA-Z0-9_.-]{3,32}$/.test(u); }

// --- Auth ---
app.post("/api/login", (req,res)=>{
  const {username,password} = req.body;
  const u = db.prepare("SELECT * FROM users WHERE username=?").get(username);
  if(!u) return res.status(401).json({error:"שם משתמש או סיסמה שגויים"});
  if(!bcrypt.compareSync(password, u.passwordHash)){
    return res.status(401).json({error:"שם משתמש או סיסמה שגויים"});
  }
  req.session.user = {id:u.id, username:u.username, role:u.role};
  res.json({ok:true, role:u.role, username:u.username});
});
app.post("/api/logout", (req,res)=>{
  req.session.destroy(()=>res.json({ok:true}));
});
app.get("/api/me", requireLogin, (req,res)=>{
  const u = db.prepare("SELECT id, username, role, mosaics FROM users WHERE id=?").get(req.session.user.id);
  res.json(u);
});
app.post("/api/change-password", requireLogin, (req,res)=>{
  const {oldPass, newPass} = req.body;
  if(!newPass || newPass.length<6) return res.status(400).json({error:"סיסמה חדשה חייבת לפחות 6 תווים"});
  const u = db.prepare("SELECT * FROM users WHERE id=?").get(req.session.user.id);
  if(!bcrypt.compareSync(oldPass, u.passwordHash)) return res.status(400).json({error:"סיסמה נוכחית שגויה"});
  const hash = bcrypt.hashSync(newPass,10);
  db.prepare("UPDATE users SET passwordHash=? WHERE id=?").run(hash, u.id);
  res.json({ok:true});
});

// --- Admin APIs ---
app.get("/api/admin/users", requireRole("admin"), (req,res)=>{
  const role = req.query.role;
  let rows;
  if (role) rows = db.prepare("SELECT id, username, role, mosaics FROM users WHERE role=? ORDER BY username").all(role);
  else rows = db.prepare("SELECT id, username, role, mosaics FROM users ORDER BY role, username").all();
  res.json(rows);
});
app.post("/api/admin/users", requireRole("admin"), (req,res)=>{
  const {username, role, password, mosaics} = req.body;
  if(!isUsernameValid(username)) return res.status(400).json({error:"שם משתמש לא תקין"});
  if(!["teacher","student","admin"].includes(role)) return res.status(400).json({error:"role לא תקין"});
  if(!password || password.length<6) return res.status(400).json({error:"סיסמה חייבת לפחות 6 תווים"});
  const hash = bcrypt.hashSync(password,10);
  try{
    const info = db.prepare("INSERT INTO users (username, role, passwordHash, mosaics) VALUES (?,?,?,?)")
      .run(username, role, hash, mosaics||0);
    res.json({ok:true, id:info.lastInsertRowid});
  }catch(e){
    res.status(400).json({error:"שם משתמש כבר קיים"});
  }
});
app.patch("/api/admin/users/:id", requireRole("admin"), (req,res)=>{
  const {id} = req.params;
  const {username, role, mosaics, password} = req.body;
  const cur = db.prepare("SELECT * FROM users WHERE id=?").get(id);
  if(!cur) return res.status(404).json({error:"לא נמצא"});
  const nextUsername = username ?? cur.username;
  if(!isUsernameValid(nextUsername)) return res.status(400).json({error:"שם משתמש לא תקין"});
  const nextRole = role ?? cur.role;
  const nextMosaics = mosaics ?? cur.mosaics;
  let setPwd = cur.passwordHash;
  if(password){
    if(password.length<6) return res.status(400).json({error:"סיסמה חייבת לפחות 6 תווים"});
    setPwd = bcrypt.hashSync(password,10);
  }
  try{
    db.prepare("UPDATE users SET username=?, role=?, mosaics=?, passwordHash=? WHERE id=?")
      .run(nextUsername, nextRole, nextMosaics, setPwd, id);
    res.json({ok:true});
  }catch(e){
    res.status(400).json({error:"שם משתמש כבר בשימוש"});
  }
});
app.delete("/api/admin/users/:id", requireRole("admin"), (req,res)=>{
  const {id} = req.params;
  db.prepare("DELETE FROM enrollments WHERE student_id=?").run(id);
  db.prepare("DELETE FROM classes WHERE teacher_id=?").run(id);
  const info = db.prepare("DELETE FROM users WHERE id=?").run(id);
  res.json({ok:true, deleted: info.changes});
});

// Classes (admin)
app.get("/api/admin/classes", requireRole("admin"), (req,res)=>{
  const rows = db.prepare(`
    SELECT c.id, c.name, c.teacher_id, u.username AS teacher
    FROM classes c JOIN users u ON u.id=c.teacher_id
    ORDER BY c.id DESC
  `).all();
  res.json(rows);
});
app.post("/api/admin/classes", requireRole("admin"), (req,res)=>{
  const {name, teacher_id} = req.body;
  if(!name || !teacher_id) return res.status(400).json({error:"חסרים שדות"});
  const info = db.prepare("INSERT INTO classes (name, teacher_id) VALUES (?,?)").run(name, teacher_id);
  res.json({ok:true, id:info.lastInsertRowid});
});
app.patch("/api/admin/classes/:id", requireRole("admin"), (req,res)=>{
  const {id} = req.params;
  const {name, teacher_id} = req.body;
  const cur = db.prepare("SELECT * FROM classes WHERE id=?").get(id);
  if(!cur) return res.status(404).json({error:"לא נמצא"});
  db.prepare("UPDATE classes SET name=?, teacher_id=? WHERE id=?")
    .run(name ?? cur.name, teacher_id ?? cur.teacher_id, id);
  res.json({ok:true});
});
app.delete("/api/admin/classes/:id", requireRole("admin"), (req,res)=>{
  const {id} = req.params;
  db.prepare("DELETE FROM enrollments WHERE class_id=?").run(id);
  db.prepare("DELETE FROM classes WHERE id=?").run(id);
  res.json({ok:true});
});
app.post("/api/admin/classes/:id/enroll", requireRole("admin"), (req,res)=>{
  const {id} = req.params; const {student_id} = req.body;
  try{
    db.prepare("INSERT INTO enrollments (class_id, student_id) VALUES (?,?)").run(id, student_id);
    res.json({ok:true});
  }catch(e){ res.status(400).json({error:"כבר משויך או נתונים שגויים"}); }
});
app.delete("/api/admin/classes/:cid/enroll/:sid", requireRole("admin"), (req,res)=>{
  const {cid,sid} = req.params;
  db.prepare("DELETE FROM enrollments WHERE class_id=? AND student_id=?").run(cid,sid);
  res.json({ok:true});
});

// --- Teacher APIs ---
app.get("/api/teacher/classes", requireRole("teacher"), (req,res)=>{
  const rows = db.prepare("SELECT id, name FROM classes WHERE teacher_id=? ORDER BY id DESC").all(req.session.user.id);
  res.json(rows);
});
app.patch("/api/teacher/classes/:id/password", requireRole("teacher"), (req,res)=>{
  const {id} = req.params; const {password} = req.body;
  const cls = db.prepare("SELECT * FROM classes WHERE id=? AND teacher_id=?").get(id, req.session.user.id);
  if(!cls) return res.status(404).json({error:"כיתה לא נמצאה"});
  if(!password || password.length<4) return res.status(400).json({error:"סיסמת כיתה חייבת 4+ תווים"});
  const hash = bcrypt.hashSync(password, 10);
  db.prepare("UPDATE classes SET classPasswordHash=? WHERE id=?").run(hash, id);
  res.json({ok:true});
});
app.post("/api/teacher/classes/:id/enter", requireRole("teacher"), (req,res)=>{
  const {id} = req.params; const {password} = req.body;
  const cls = db.prepare("SELECT * FROM classes WHERE id=? AND teacher_id=?").get(id, req.session.user.id);
  if(!cls) return res.status(404).json({error:"כיתה לא נמצאה"});
  if(!cls.classPasswordHash) return res.status(400).json({error:"לא הוגדרה סיסמת כיתה"});
  if(!bcrypt.compareSync(password, cls.classPasswordHash)) return res.status(400).json({error:"סיסמת כיתה שגויה"});
  res.json({ok:true, class_id: cls.id, name: cls.name});
});

// --- Student ---
app.get("/api/student/summary", requireRole("student"), (req,res)=>{
  const u = db.prepare("SELECT username, mosaics FROM users WHERE id=?").get(req.session.user.id);
  res.json({username: u.username, mosaics: u.mosaics});
});

// Protect static dashboards by role
app.get("/dashboard-admin.html", (req,res,next)=> requireRole("admin")(req,res,next));
app.get("/dashboard-teacher.html", (req,res,next)=> requireRole("teacher")(req,res,next));
app.get("/dashboard-student.html", (req,res,next)=> requireRole("student")(req,res,next));

// root
app.get("/", (req,res)=> res.redirect("/login.html"));

app.listen(PORT, ()=> console.log(`פסיפסים רץ על פורט ${PORT}`));
