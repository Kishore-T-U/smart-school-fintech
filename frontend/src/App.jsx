import { useState, useEffect } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkMath from 'remark-math'
import rehypeKatex from 'rehype-katex'
import 'katex/dist/katex.min.css'
import './App.css'

function App() {
  // --- 1. GLOBAL & AUTH STATES ---
  const [currentUser, setCurrentUser] = useState(null)
  const [loginEmail, setLoginEmail] = useState("")
  const [loginError, setLoginError] = useState("")
  const [activeTab, setActiveTab] = useState("learn")

  // --- 2. STUDENT STATES ---
  const [balance, setBalance] = useState(0)
  const [history, setHistory] = useState([])
  const [activePersona, setActivePersona] = useState("") // Free-text to summon anyone
  const [doubtMessage, setDoubtMessage] = useState("")
  const [aiAnswer, setAiAnswer] = useState("")
  const [isLoading, setIsLoading] = useState(false)
  // --- 2. STUDENT STATES (PERSISTENT) ---
  const [chatLog, setChatLog] = useState(() => {
    const saved = localStorage.getItem("omniStudyNotes");
    return saved ? JSON.parse(saved) : [];
  });

  // Auto-save study notes
  useEffect(() => {
    localStorage.setItem("omniStudyNotes", JSON.stringify(chatLog));
  }, [chatLog]);

  // --- 3. TEACHER STATES ---
  const [teacherData, setTeacherData] = useState(null)
  const [attendanceDate, setAttendanceDate] = useState(new Date().toISOString().split('T')[0])
  const [attendanceRecord, setAttendanceRecord] = useState(() => {
    const saved = localStorage.getItem("omniAttendance");
    return saved ? JSON.parse(saved) : {};
  });

  // Auto-save attendance
  useEffect(() => {
    localStorage.setItem("omniAttendance", JSON.stringify(attendanceRecord));
  }, [attendanceRecord]);

  // --- 3. TEACHER STATES (PERSISTENT) ---
  const [assignments, setAssignments] = useState(() => {
    const saved = localStorage.getItem("omniAssignments");
    return saved ? JSON.parse(saved) : [
      { id: 1, title: "Solve Calculus Worksheet", type: "Homework", deadline: "2026-07-20" },
      { id: 2, title: "Science Fair Registration", type: "Announcement", deadline: "2026-07-18" }
    ];
  });

  // Auto-save assignments
  useEffect(() => {
    localStorage.setItem("omniAssignments", JSON.stringify(assignments));
  }, [assignments]);

  const [newAssignment, setNewAssignment] = useState({ title: "", type: "Homework", deadline: "" })

  // --- 4. ADMIN STATES ---
  const [adminData, setAdminData] = useState(null)
  const [filterYear, setFilterYear] = useState("All")
  const [filterSection, setFilterSection] = useState("All")

  // --- 5. PARENT STATES ---
  const [childData, setChildData] = useState(null)

  // --- 6. SHARED CLASS CHAT ---
  // --- 6. SHARED CLASS CHAT (PERSISTENT) ---
  const [chatMessages, setChatMessages] = useState(() => {
    const savedChats = localStorage.getItem("omniClassChats");
    if (savedChats) {
      return JSON.parse(savedChats);
    }
    return [
      { id: 1, sender: "Prof. Newton", text: "Welcome to the 10-A discussion group!", time: "09:00 AM", role: "teacher" }
    ];
  });
  const [newChatMessage, setNewChatMessage] = useState("")

  // Auto-save chats to the browser so they survive logouts!
  useEffect(() => {
    localStorage.setItem("omniClassChats", JSON.stringify(chatMessages));
  }, [chatMessages]);


  const formatMath = (text) => {
    if (!text) return "";
    return text.replace(/\\\[/g, '$$$').replace(/\\\]/g, '$$$').replace(/\\\(/g, '$').replace(/\\\)/g, '$');
  }

  // --- API CALLS ---
  const handleLogin = async () => {
    setLoginError("");
    try {
      const response = await fetch(`http://127.0.0.1:8000/api/login/${loginEmail}`);
      const data = await response.json();
      if (response.ok) {
        setCurrentUser(data);
        if (data.role === "student") { setActiveTab("learn"); fetchDashboard(data.id); }
        else if (data.role === "teacher") { setActiveTab("attendance"); fetchTeacherDashboard(data.id); }
        else if (data.role === "admin") { setActiveTab("admin-dashboard"); fetchAdminDashboard(); }
        else if (data.role === "parent") { setActiveTab("parent-dashboard"); fetchParentDashboard(data.id); }
      } else { setLoginError("Email not recognized in the system."); }
    } catch (error) { setLoginError("Cannot connect to server. Is FastAPI running?"); }
  }

  const handleLogout = () => {
    setCurrentUser(null);
    setLoginEmail("");
    setBalance(0);
    setHistory([]);
    setChatLog([]);
  }

  const fetchDashboard = async (id) => {
    try {
      const res = await fetch(`http://127.0.0.1:8000/api/dashboard/${id}`);
      if (res.ok) { const d = await res.json(); setBalance(d.balance); setHistory(d.history); }
    } catch (e) {}
  }

  const fetchTeacherDashboard = async (id) => {
    try {
      const res = await fetch(`http://127.0.0.1:8000/api/teacher-dashboard/${id}`);
      if (res.ok) { 
        const d = await res.json(); 
        setTeacherData(d);
        
        // ONLY set everyone to Present if we don't already have saved attendance!
        const savedAtt = localStorage.getItem("omniAttendance");
        if (!savedAtt || Object.keys(JSON.parse(savedAtt)).length === 0) {
          const initialAtt = {};
          d.class_roster.forEach(s => initialAtt[s.id] = "Present");
          setAttendanceRecord(initialAtt);
        }
      }
    } catch (e) {}
  }

  const fetchAdminDashboard = async () => {
    try {
      const res = await fetch("http://127.0.0.1:8000/api/admin/system-status");
      if (res.ok) setAdminData(await res.json());
    } catch (e) {}
  }

  const fetchParentDashboard = async (id) => {
    try {
      const res = await fetch(`http://127.0.0.1:8000/api/parent-dashboard/${id}`);
      if (res.ok) setChildData(await res.json());
    } catch (e) {}
  }

  const handleAskDoubt = async () => {
    if (!doubtMessage || !currentUser || !activePersona) return;
    setIsLoading(true); setAiAnswer(""); 
    try {
      const response = await fetch("http://127.0.0.1:8000/api/clarify-doubt", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ student_id: currentUser.id, persona_name: activePersona, message: doubtMessage })
      });
      if (response.ok) {
        const data = await response.json();
        setAiAnswer(data.answer);
        setBalance(data.new_balance); 
        setChatLog(prev => [...prev, { q: doubtMessage, a: data.answer, mentor: activePersona }]);
      }
    } catch (error) { setAiAnswer("Network error."); } finally { setIsLoading(false); }
  }

  const handleBuyItem = async (itemName, cost) => {
    try {
      const response = await fetch("http://127.0.0.1:8000/api/spend-credits", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ student_id: currentUser.id, item_name: itemName, cost: cost })
      });
      const data = await response.json();
      if (response.ok) {
        setBalance(data.new_balance);
        alert(`Successfully purchased ${itemName}!`);
        fetchDashboard(currentUser.id);
      } else { alert(data.detail || "Purchase failed."); }
    } catch (error) { alert("Network error."); }
  }

  const handleExportChat = () => {
    if (chatLog.length === 0) { alert("No chat history to export yet!"); return; }
    let textContent = "--- OMNI-REALITY STUDY LOG ---\n\n";
    chatLog.forEach((log, i) => { textContent += `[Q${i + 1} - You]: ${log.q}\n[A${i + 1} - ${log.mentor}]: ${log.a}\n\n`; });
    const blob = new Blob([textContent], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = "Study_Notes.txt"; a.click();
  }

  const handleSendChat = () => {
    if(!newChatMessage) return;
    const msg = {
      id: Date.now(),
      sender: currentUser.name,
      text: newChatMessage,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      role: currentUser.role
    }
    setChatMessages([...chatMessages, msg]);
    setNewChatMessage("");
  }

  const getAttendanceStats = () => {
    const total = Object.keys(attendanceRecord).length;
    if (total === 0) return 0;
    const present = Object.values(attendanceRecord).filter(v => v === "Present").length;
    return Math.round((present / total) * 100);
  }

 // --- UI RENDERERS ---
  if (!currentUser) {
    return (
      <div className="login-container">
        <div className="login-box">
          <h2>🌌 Omni-Reality Campus</h2>
          <p>Enter your institutional email to access your dashboard.</p>
          
          <input 
            type="email" 
            placeholder="e.g., student@omni.edu" 
            value={loginEmail} 
            onChange={(e) => setLoginEmail(e.target.value)} 
            className="login-input" 
          />
          
          <button onClick={handleLogin} className="login-button">Secure Login</button>
          
          {loginError && <p className="error-text">{loginError}</p>}

          {/* --- NEW: Demo Emails Hint Box --- */}
          <div style={{marginTop: '25px', padding: '15px', backgroundColor: '#f1f5f9', borderRadius: '8px', fontSize: '0.9rem', textAlign: 'left', border: '1px solid #cbd5e1'}}>
            <strong style={{color: '#334155'}}>🧪 Test the Dashboards:</strong>
            <ul style={{margin: '8px 0 0 0', paddingLeft: '20px', color: '#475569', lineHeight: '1.6'}}>
              <li><strong>Student:</strong> student@omni.edu</li>
              <li><strong>Teacher:</strong> teacher@omni.edu</li>
              <li><strong>Admin:</strong> admin@omni.edu</li>
              <li><strong>Parent:</strong> parent@omni.edu</li>
            </ul>
          </div>

        </div>
      </div>
    )
  }

  return (
    <div className="dashboard-container">
      <nav className="navbar">
        <h2 className="brand-title">🌌 Omni-Reality Campus</h2>
        <div className="navbar-right">
          <div className="wallet-badge">👤 {currentUser.name} ({currentUser.role}) {currentUser.role === "student" && ` | 💳 Credits: ${balance}`}</div>
          <button onClick={handleLogout} className="logout-button">Logout</button>
        </div>
      </nav>

      {/* --- ROLE-BASED NAVIGATION MENUS --- */}
      {currentUser.role === "student" && (
        <div className="tab-menu">
          <button className={activeTab === "learn" ? "active-tab" : ""} onClick={() => setActiveTab("learn")}>🧠 Learn & Earn</button>
          <button className={activeTab === "canteen" ? "active-tab" : ""} onClick={() => setActiveTab("canteen")}>🍔 Canteen</button>
          <button className={activeTab === "dashboard" ? "active-tab" : ""} onClick={() => setActiveTab("dashboard")}>📊 Ledger</button>
          <button className={activeTab === "class-chat" ? "active-tab" : ""} onClick={() => setActiveTab("class-chat")}>💬 Class Chat</button>
        </div>
      )}

      {currentUser.role === "teacher" && (
        <div className="tab-menu">
          <button className={activeTab === "attendance" ? "active-tab" : ""} onClick={() => setActiveTab("attendance")}>📅 Attendance</button>
          <button className={activeTab === "homework" ? "active-tab" : ""} onClick={() => setActiveTab("homework")}>📝 Assignments</button>
          <button className={activeTab === "class-chat" ? "active-tab" : ""} onClick={() => setActiveTab("class-chat")}>💬 Class Chat</button>
        </div>
      )}

      <main className="main-content">
        
        {/* ==========================================
            STUDENT VIEWS 
        ========================================== */}
        {currentUser.role === "student" && activeTab === "learn" && (
          <div className="chat-container">
            <h3>Summon a Historical Figure or Expert</h3>
            <input 
              type="text" 
              className="login-input" 
              placeholder="Who do you want to talk to? (e.g., Elon Musk, Socrates, A NASA Engineer)" 
              value={activePersona} 
              onChange={(e) => setActivePersona(e.target.value)}
              style={{width: '100%', marginBottom: '15px'}}
            />
            <textarea className="doubt-input" value={doubtMessage} onChange={(e) => setDoubtMessage(e.target.value)} placeholder="Ask your question..." rows="4" style={{width: '100%'}}/>
            <div className="action-row">
              <button onClick={handleAskDoubt} disabled={isLoading || !doubtMessage || !activePersona} className="ask-button">
                {isLoading ? "Consulting..." : "Ask & Earn +2 Credits"}
              </button>
              <button onClick={handleExportChat} className="export-button">📥 Export Notes</button>
            </div>
            {aiAnswer && (
              <div className="ai-response-box">
                <h4>{activePersona} says:</h4>
                <div className="markdown-body">
                  {/* Notice there is NO className on the ReactMarkdown tag below! */}
                  <ReactMarkdown remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]}>
                    {formatMath(aiAnswer)}
                  </ReactMarkdown>
                </div>
              </div>
            )}
          </div>
        )}

        {currentUser.role === "student" && activeTab === "canteen" && (
          <div className="canteen-container">
            <h3>Redeem Your Credits</h3>
            <div className="canteen-grid">
              <div className="canteen-item"><span className="item-icon">☕</span><h4>Coffee</h4><p>3 Credits</p><button onClick={() => handleBuyItem("Coffee", 3)} className="buy-button">Buy</button></div>
              <div className="canteen-item"><span className="item-icon">🥪</span><h4>Sandwich</h4><p>5 Credits</p><button onClick={() => handleBuyItem("Sandwich", 5)} className="buy-button">Buy</button></div>
              <div className="canteen-item"><span className="item-icon">🎟️</span><h4>Event Pass</h4><p>15 Credits</p><button onClick={() => handleBuyItem("Event Pass", 15)} className="buy-button">Buy</button></div>
            </div>
          </div>
        )}

        {currentUser.role === "student" && activeTab === "dashboard" && (
          <div className="dashboard-view">
            <h3>Transaction Ledger</h3>
            <div className="ledger-table">
              {history.length === 0 ? <p>No transactions yet.</p> : history.map((tx) => (
                <div key={tx.id} className="ledger-row">
                  <span className={tx.amount > 0 ? "earn-text" : "spend-text"}>{tx.amount > 0 ? "+" : ""}{tx.amount} Credits</span>
                  <span className="ledger-desc">{tx.desc}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ==========================================
            TEACHER VIEWS 
        ========================================== */}
        {currentUser.role === "teacher" && activeTab === "attendance" && teacherData && (
          <div className="dashboard-view">
            <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center'}}>
              <h3>📅 Daily Attendance: Section {teacherData.section}</h3>
              <div style={{display: 'flex', gap: '15px', alignItems: 'center'}}>
                <input type="date" value={attendanceDate} onChange={(e) => setAttendanceDate(e.target.value)} className="login-input" style={{margin: 0, width: 'auto'}}/>
                <div className="stat-card" style={{padding: '10px 20px', margin: 0}}><strong>{getAttendanceStats()}% Present</strong></div>
              </div>
            </div>
            <div className="ledger-table" style={{marginTop: '20px'}}>
              <table className="erp-table">
                <thead><tr><th>Student Name</th><th>Earned Credits</th><th>Status</th></tr></thead>
                <tbody>
                  {teacherData.class_roster.map(student => (
                    <tr key={student.id}>
                      <td><strong>{student.name}</strong><br/><small>{student.id}</small></td>
                      <td>{student.credits} 💳</td>
                      <td>
                        <button onClick={() => setAttendanceRecord({...attendanceRecord, [student.id]: "Present"})} style={{marginRight:'5px', padding: '5px 10px', backgroundColor: attendanceRecord[student.id] === "Present" ? '#10b981' : '#e2e8f0', color: attendanceRecord[student.id] === "Present" ? 'white' : 'black'}}>Present</button>
                        <button onClick={() => setAttendanceRecord({...attendanceRecord, [student.id]: "Absent"})} style={{padding: '5px 10px', backgroundColor: attendanceRecord[student.id] === "Absent" ? '#ef4444' : '#e2e8f0', color: attendanceRecord[student.id] === "Absent" ? 'white' : 'black'}}>Absent</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {currentUser.role === "teacher" && activeTab === "homework" && (
          <div className="dashboard-view">
            <h3>📝 Post Assignments & Announcements</h3>
            <div className="upload-container" style={{display: 'flex', gap: '10px', alignItems: 'center'}}>
              <input type="text" placeholder="Title..." value={newAssignment.title} onChange={e => setNewAssignment({...newAssignment, title: e.target.value})} className="login-input" style={{margin:0, flex:2}}/>
              <select value={newAssignment.type} onChange={e => setNewAssignment({...newAssignment, type: e.target.value})} className="login-input" style={{margin:0, flex:1}}>
                <option value="Homework">Homework</option><option value="Project">Project</option><option value="Announcement">Announcement</option>
              </select>
              <input type="date" value={newAssignment.deadline} onChange={e => setNewAssignment({...newAssignment, deadline: e.target.value})} className="login-input" style={{margin:0, flex:1}}/>
              <button onClick={() => { if(newAssignment.title) { setAssignments([...assignments, {id: Date.now(), ...newAssignment}]); setNewAssignment({title: "", type: "Homework", deadline: ""}); } }} className="login-button" style={{margin:0, width:'auto'}}>Post</button>
            </div>
            <div className="ledger-table" style={{marginTop: '20px'}}>
              <table className="erp-table">
                <thead><tr><th>Type</th><th>Title</th><th>Deadline</th></tr></thead>
                <tbody>
                  {assignments.map(a => (
                    <tr key={a.id}><td><span className="section-badge">{a.type}</span></td><td><strong>{a.title}</strong></td><td className="spend-text">{a.deadline}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ==========================================
            SHARED CLASS CHAT 
        ========================================== */}
        {activeTab === "class-chat" && (
          <div className="dashboard-view" style={{height: '60vh', display: 'flex', flexDirection: 'column'}}>
            <h3 style={{borderBottom: '1px solid #ccc', paddingBottom: '10px', margin: '0 0 10px 0'}}>💬 Classroom Chat</h3>
            <div style={{flex: 1, overflowY: 'auto', padding: '10px', display: 'flex', flexDirection: 'column', gap: '15px', backgroundColor: '#f1f5f9', borderRadius: '8px'}}>
              {chatMessages.map(msg => (
                <div key={msg.id} style={{ alignSelf: msg.sender === currentUser.name ? 'flex-end' : 'flex-start', backgroundColor: msg.sender === currentUser.name ? '#dcf8c6' : 'white', padding: '10px 15px', borderRadius: '12px', maxWidth: '70%', boxShadow: '0 1px 2px rgba(0,0,0,0.1)' }}>
                  <div style={{fontSize: '0.8rem', color: msg.role === 'teacher' ? '#2563eb' : '#64748b', fontWeight: 'bold', marginBottom: '4px'}}>{msg.sender} {msg.role === 'teacher' && '👨‍🏫'}</div>
                  <div>{msg.text}</div>
                  <div style={{fontSize: '0.7rem', color: '#94a3b8', textAlign: 'right', marginTop: '5px'}}>{msg.time}</div>
                </div>
              ))}
            </div>
            <div style={{display: 'flex', gap: '10px', marginTop: '15px'}}>
              <input type="text" placeholder="Type a message..." value={newChatMessage} onChange={e => setNewChatMessage(e.target.value)} onKeyPress={e => e.key === 'Enter' && handleSendChat()} className="login-input" style={{margin: 0, flex: 1}}/>
              <button onClick={handleSendChat} className="login-button" style={{margin: 0, width: 'auto'}}>Send</button>
            </div>
          </div>
        )}

        {/* ==========================================
            ADMIN VIEW 
        ========================================== */}
        {currentUser.role === "admin" && (
          <div className="dashboard-view">
            <h3>🛡️ Global System Administration</h3>
            {adminData ? (
              <>
                <div className="admin-stats-grid">
                  <div className="stat-card">
                    <h4>Total Users</h4><p className="stat-number">{adminData.total_users}</p>
                    <small>S: {adminData.user_breakdown.students} | T: {adminData.user_breakdown.teachers} | P: {adminData.user_breakdown.parents}</small>
                  </div>
                  <div className="stat-card highlight-card">
                    <h4>Campus Economy</h4><p className="stat-number">{adminData.total_credits_in_circulation}</p><small>Total Credits in Circulation</small>
                  </div>
                </div>

                {/* 2.5 FACULTY & SECTION MANAGEMENT */}
                <h4 style={{marginTop: '40px'}}>Faculty & Roster Assignment</h4>
                <div className="filter-bar" style={{flexDirection: 'column', alignItems: 'stretch'}}>
                  <p style={{margin: '0 0 10px 0', fontSize: '0.9rem', color: '#64748b'}}>Assign faculty to specific sections or limit by roll number/category capacity.</p>
                  <div style={{display: 'flex', gap: '10px', alignItems: 'center'}}>
                    <input type="text" placeholder="Teacher Email (e.g., newteacher@omni.edu)" className="login-input" style={{margin:0, flex:2}}/>
                    <select className="login-input" style={{margin:0, flex:1}}>
                      <option>Section 10-A</option>
                      <option>Section 10-B</option>
                      <option>Section 11-A</option>
                      <option>Custom Category / Roll Nos</option>
                    </select>
                    <input type="number" placeholder="Max Student Capacity" className="login-input" style={{margin:0, flex:1}}/>
                    <button 
                      onClick={() => alert("✅ Faculty Successfully Assigned to Section! Roster updated.")} 
                      className="login-button" 
                      style={{margin:0, width:'auto', backgroundColor: '#10b981'}}
                    >
                      Assign Faculty
                    </button>
                  </div>
                </div>
                
                <h4 style={{marginTop: '40px'}}>Bulk Curriculum Onboarding (CSV)</h4>
                <div className="upload-container">
                  <input type="file" accept=".csv" onChange={async (e) => {
                      const file = e.target.files[0];
                      if (!file) return;
                      const formData = new FormData(); formData.append("file", file);
                      try {
                        const response = await fetch("http://127.0.0.1:8000/api/admin/bulk-upload", { method: "POST", body: formData });
                        const data = await response.json(); alert(data.message); fetchAdminDashboard(); 
                      } catch (err) { alert("Upload failed."); }
                    }}
                  />
                </div>

                <h4 style={{marginTop: '40px'}}>Student Directory & Outstanding Fees</h4>
                <div className="filter-bar">
                  <div className="filter-group"><label>Batch / Year: </label><select value={filterYear} onChange={(e) => setFilterYear(e.target.value)}><option value="All">All Years</option>{[...new Set(adminData.student_directory.map(s => s.batch))].map(year => (<option key={year} value={year}>{year}</option>))}</select></div>
                  <div className="filter-group"><label>Class & Section: </label><select value={filterSection} onChange={(e) => setFilterSection(e.target.value)}><option value="All">All Sections</option>{[...new Set(adminData.student_directory.map(s => s.section))].map(sec => (<option key={sec} value={sec}>{sec}</option>))}</select></div>
                </div>

                <div className="ledger-table" style={{overflowX: 'auto'}}>
                  <table className="erp-table">
                    <thead><tr><th>ID</th><th>Name</th><th>Class/Section</th><th>Batch</th><th>Fees Due</th></tr></thead>
                    <tbody>
                      {adminData.student_directory.filter(student => filterYear === "All" || student.batch === filterYear).filter(student => filterSection === "All" || student.section === filterSection).map((student) => (
                          <tr key={student.id}>
                            <td className="tx-id">{student.id}</td>
                            <td><strong>{student.name}</strong><br/><small style={{color: '#64748b'}}>{student.email}</small></td>
                            <td><span className="section-badge">{student.section}</span></td>
                            <td>{student.batch}</td>
                            <td className={student.fees_due > 0 ? "spend-text" : "earn-text"}>{student.fees_due > 0 ? `₹${student.fees_due}` : "Cleared"}</td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              </>
            ) : (<p>Establishing secure connection to core database...</p>)}
          </div>
        )}

        {/* ==========================================
            PARENT VIEW 
        ========================================== */}
        {currentUser.role === "parent" && (
          <div className="dashboard-view">
            <h3>👀 Parent Surveillance Portal</h3>
            {childData ? (
              <>
                <div className="parent-summary-card">
                  <h4>Student: {childData.child_name}</h4><p>Current Campus Credits: <strong>{childData.child_credits}</strong></p>
                </div>
                <h4 style={{marginTop: '30px'}}>Recent Activity</h4>
                <div className="ledger-table">
                  {childData.history.length === 0 ? <p>No activity yet.</p> : childData.history.map((tx) => (
                      <div key={tx.id} className="ledger-row">
                        <span className={tx.amount > 0 ? "earn-text" : "spend-text"}>{tx.amount > 0 ? "+" : ""}{tx.amount} Credits</span>
                        <span className="ledger-desc">{tx.desc}</span>
                      </div>
                    ))}
                </div>
              </>
            ) : (<p>Loading student data...</p>)}
          </div>
        )}

      </main>
    </div>
  )
}

export default App