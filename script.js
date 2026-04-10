/* Final script.js
   - Keeps your login/dashboard flow
   - Adds Performance Analytics, Smart Notifications, Prediction
   - Uses localStorage keys:
     - students_v3  (array of student objects)
     - notices_v3   (array of notices)
     - loggedUser   (object saved by login page)
*/

/* ---------- Storage helpers & small utilities ---------- */
const KEY_STUDENTS = "students_v3";
const KEY_NOTICES  = "notices_v3";
const KEY_LOGGED   = "loggedUser";

function loadStudents(){ return JSON.parse(localStorage.getItem(KEY_STUDENTS)) || []; }
function saveStudents(list){ localStorage.setItem(KEY_STUDENTS, JSON.stringify(list)); }
function loadNotices(){ return JSON.parse(localStorage.getItem(KEY_NOTICES)) || []; }
function saveNotices(list){ localStorage.setItem(KEY_NOTICES, JSON.stringify(list)); }
function now(){ return new Date().toLocaleString(); }
function escapeHtml(s){ if(typeof s!=="string") return s; return s.replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;'}[m])); }

/* ---------- Seed demo students if empty ---------- */
let students = loadStudents();
if (!students || students.length === 0){
  students = [
    { name:"Nethra", roll:"24BIT040", marks:82, attendance:92, pastMarks:[72,78,82] },
    { name:"Naveen", roll:"24BIT038", marks:76, attendance:88, pastMarks:[70,74,76] },
    { name:"Nithiyasri", roll:"24BIT041", marks:69, attendance:85, pastMarks:[60,65,69] },
    { name:"Nandhini", roll:"24BIT037", marks:58, attendance:79, pastMarks:[50,55,58] },
    { name:"Preethi", roll:"24BIT042", marks:91, attendance:95, pastMarks:[88,90,91] }
  ];
  saveStudents(students);
}
let notices = loadNotices();

/* ---------- DOM references ---------- */
const loggedUser = JSON.parse(localStorage.getItem(KEY_LOGGED));
const userInfoEl = document.getElementById("userInfo");
const adminPanel  = document.getElementById("adminPanel");
const studentTableBody = document.querySelector("#studentTable tbody");
const studentForm = document.getElementById("studentForm");
const searchInput = document.getElementById("search");
const noticesEl = document.getElementById("notices");
const postNoticeArea = document.getElementById("postNoticeArea");
const noticeInput = document.getElementById("noticeInput");
const postNoticeBtn = document.getElementById("postNoticeBtn");
const toast = document.getElementById("toast");
const themeToggle = document.getElementById("themeToggle");
const logoutBtn = document.getElementById("logoutBtn");

const marksCtx = document.getElementById("marksChart")?.getContext("2d");
const attCtx   = document.getElementById("attChart")?.getContext("2d");
let marksChart = null, attChart = null;

/* ---------- Boot & Access control ---------- */
(function init(){
  if (!loggedUser){
    alert("Please login (index.html).");
    window.location.href = "index.html";
    return;
  }

  userInfoEl.innerText = loggedUser.role === "admin" ? "Role: Admin" : `Student: ${loggedUser.roll}`;

  if (loggedUser.role !== "admin"){
    // hide admin parts for students
    if (adminPanel) adminPanel.style.display = "none";
    if (postNoticeArea) postNoticeArea.style.display = "none";
  }

  renderNotices();
  renderTable();
  initCharts();
})();

/* ---------- Toast helper ---------- */
function showToast(msg, t=2200){
  if(!toast) return;
  toast.innerText = msg;
  toast.classList.remove("hidden");
  setTimeout(()=> toast.classList.add("hidden"), t);
}

/* ---------- Prediction: grade + trend ---------- */
function predict(marks, attendance, pastMarks=[]){
  const m = Number(marks||0), a = Number(attendance||0);
  let grade="D", color="#d9534f", note="At Risk";
  if (m>=85 && a>=90){ grade="A+"; color="#0f9d58"; note="Excellent"; }
  else if (m>=70 && a>=75){ grade="A"; color="#34a853"; note="Very Good"; }
  else if (m>=60){ grade="B"; color="#fbbc05"; note="Good"; }
  else if (m>=45){ grade="C"; color="#f2994a"; note="Needs Improvement"; }

  // trend from last pastMarks entry
  let trend="Stable";
  if (Array.isArray(pastMarks) && pastMarks.length >= 1){
    const last = pastMarks[pastMarks.length-1];
    if (m > last + 3) trend = "Improving";
    else if (m < last - 3) trend = "Declining";
  }
  return { grade, color, note, trend };
}

/* ---------- Render table with prediction & role control ---------- */
function renderTable(){
  const q = (searchInput?.value || "").trim().toLowerCase();
  let list = students.slice();
  if (q) list = list.filter(s => s.name.toLowerCase().includes(q) || s.roll.toLowerCase().includes(q));
  if (loggedUser.role === "student") list = list.filter(s => s.roll === loggedUser.roll);

  studentTableBody.innerHTML = "";
  list.forEach(s=>{
    const p = predict(s.marks, s.attendance, s.pastMarks||[]);
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${escapeHtml(s.name)}</td>
      <td>${escapeHtml(s.roll)}</td>
      <td>${s.marks}</td>
      <td>${s.attendance}%</td>
      <td><span style="background:${p.color};color:#fff;padding:6px;border-radius:6px">${p.grade} / ${p.trend}</span></td>
      <td>
        ${ loggedUser.role === "admin"
          ? `<button onclick="editStudent('${s.roll}')">Edit</button>
             <button onclick="removeStudent('${s.roll}')">Delete</button>`
          : `<span style="color:var(--muted)">View Only</span>`
        }
      </td>
    `;
    studentTableBody.appendChild(tr);
  });

  updateCharts();
}

/* ---------- Add / Edit student logic ---------- */
studentForm?.addEventListener("submit", function(e){
  e.preventDefault();
  const idx = document.getElementById("editIndex").value;
  const name = document.getElementById("name").value.trim();
  const roll = document.getElementById("roll").value.trim();
  const marks = Number(document.getElementById("marks").value || 0);
  const attendance = Number(document.getElementById("attendance").value || 0);
  if (!name || !roll) { alert("Name & Roll required"); return; }

  if (idx === ""){
    if (students.some(s=>s.roll===roll)) { alert("Roll already exists"); return; }
    students.push({ name, roll, marks, attendance, pastMarks:[marks] });
    saveStudents(students);
    showToast("Student added");
    autoNotice(`New student added: ${name} (${roll})`);
  } else {
    const i = Number(idx);
    if (students[i]){
      students[i].pastMarks = students[i].pastMarks || [];
      students[i].pastMarks.push(marks);
      students[i].name = name; students[i].roll = roll; students[i].marks = marks; students[i].attendance = attendance;
      saveStudents(students);
      showToast("Student updated");
      autoNotice(`Student updated: ${name} (${roll})`);
    }
    document.getElementById("editIndex").value = "";
  }
  studentForm.reset();
  renderTable();
});

/* ---------- Edit / Remove helpers (global) ---------- */
window.editStudent = function(roll){
  const i = students.findIndex(s=>s.roll===roll);
  if (i === -1) return alert("Not found");
  const s = students[i];
  document.getElementById("name").value = s.name;
  document.getElementById("roll").value = s.roll;
  document.getElementById("marks").value = s.marks;
  document.getElementById("attendance").value = s.attendance;
  document.getElementById("editIndex").value = i;
  window.scrollTo({ top: 0, behavior: "smooth" });
};

window.removeStudent = function(roll){
  if (!confirm("Delete student?")) return;
  students = students.filter(s=>s.roll!==roll);
  saveStudents(students);
  renderTable();
  autoNotice(`Student removed: ${roll}`);
  showToast("Student deleted");
};

/* ---------- Notices system ---------- */
function renderNotices(){
  notices = loadNotices();
  noticesEl.innerHTML = "";
  if (!notices || notices.length === 0){ noticesEl.innerHTML = `<div class="muted">No notices</div>`; return; }
  notices.forEach((n,i)=>{
    const div = document.createElement("div");
    div.className = "notice";
    div.innerHTML = `<div><strong>${escapeHtml(n.text)}</strong><div class="time">${escapeHtml(n.time)}</div></div>
                     ${ loggedUser.role === "admin" ? `<button onclick="deleteNotice(${i})">Delete</button>` : "" }`;
    noticesEl.appendChild(div);
  });
}
postNoticeBtn?.addEventListener("click", ()=>{
  if (loggedUser.role !== "admin") return;
  const text = (noticeInput.value || "").trim();
  if (!text) return alert("Write notice");
  notices.unshift({ text, time: now() });
  saveNotices(notices);
  noticeInput.value = "";
  renderNotices();
  autoNotice("New notice posted");
  showToast("Notice posted");
});
window.deleteNotice = function(i){
  if (!confirm("Delete notice?")) return;
  notices.splice(i,1); saveNotices(notices); renderNotices(); showToast("Notice deleted");
};

/* ---------- Smart notifications (auto) ---------- */
function autoNotice(message){
  notices.unshift({ text: message, time: now(), auto:true });
  saveNotices(notices);
  renderNotices();
  showToast(message);
}

/* ---------- Charts: init & update ---------- */
function initCharts(){
  try {
    marksChart = new Chart(marksCtx, { type:"bar", data:{ labels:[], datasets:[{ label:"Marks", data:[], backgroundColor:"#0e62d0" }] }, options:{ responsive:true, scales:{ y:{ beginAtZero:true, max:100 } } }});
    attChart = new Chart(attCtx, { type:"bar", data:{ labels:[], datasets:[{ label:"Attendance %", data:[], backgroundColor:"#34a853" }] }, options:{ responsive:true, scales:{ y:{ beginAtZero:true, max:100 } } }});
  } catch(e){ console.warn("Chart init", e); }
  updateCharts();
}

function updateCharts(){
  const list = (loggedUser.role === "student") ? students.filter(s=>s.roll===loggedUser.roll) : students;
  const labels = list.map(s=>s.roll);
  const marksData = list.map(s=>s.marks);
  const attData   = list.map(s=>s.attendance);

  const marksAvg = marksData.length ? (marksData.reduce((a,b)=>a+b,0)/marksData.length).toFixed(2) : "N/A";
  const attAvg   = attData.length ? (attData.reduce((a,b)=>a+b,0)/attData.length).toFixed(2) : "N/A";

  document.getElementById("marksAvg").innerText = `Avg Marks: ${marksAvg}`;
  document.getElementById("attAvg").innerText = `Avg Attendance: ${attAvg}%`;

  if (marksChart){ marksChart.data.labels = labels; marksChart.data.datasets[0].data = marksData; marksChart.update(); }
  if (attChart){ attChart.data.labels = labels; attChart.data.datasets[0].data = attData; attChart.update(); }
}

/* ---------- Theme toggle ---------- */
themeToggle?.addEventListener("click", ()=>{
  document.body.classList.toggle("dark");
  themeToggle.textContent = document.body.classList.contains("dark") ? "☀️ Light" : "🌙 Dark";
});

/* ---------- Search ---------- */
searchInput?.addEventListener("input", renderTable);

/* ---------- Logout ---------- */
logoutBtn?.addEventListener("click", ()=>{
  localStorage.removeItem(KEY_LOGGED);
  window.location.href = "index.html";
});

/* ---------- Finalize UI ---------- */
renderNotices();
renderTable();
initCharts();