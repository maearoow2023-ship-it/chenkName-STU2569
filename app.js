/**
 * ระบบเช็คชื่อเข้าเรียนอัจฉริยะ - Frontend System Controller
 * เชื่อมต่อฐานข้อมูลระยะไกลผ่าน API Google Apps Script (Web App)
 */

const WEB_APP_URL = "https://script.google.com/macros/s/AKfycbz6S-eU6qlLDd888D_tM28GBm0IZNCkdRHKkWrr_EphX5hlW-rZp_SCMgRp4npw1Ifb/exec";

// จัดการ State ของระบบแอปพลิเคชัน
window.appState = {
    user: null, // เก็บข้อมูลสิทธิ์ { role: 'admin' } หรือ { role: 'teacher', classroomId: 'xxx' }
    loginRole: 'teacher', // สิทธิ์ปัจจุบันที่ใช้บนหน้าจอ Login
    classrooms: [],
    subjects: [],
    academicYears: [],
    attendance: [],
    activeTeacherTab: 'checkin',
    activeAdminTab: 'classrooms'
};

// ตัวแปรเก็บประวัติการฟิลเตอร์ตัวกรอง
window.selectedYear = "";
window.selectedSubject = "";
window.selectedDate = new Date().toISOString().split('T')[0];

/**
 * ฟังก์ชันกลางสำหรับเชื่อมต่อ API (ปลอดภัยและเลี่ยง CORS OPTIONS Preflight)
 */
async function callApi(action, data = null) {
    document.getElementById('global-loader').classList.remove('hidden');
    try {
        if (action === 'getData') {
            const response = await fetch(`${WEB_APP_URL}?action=getData`);
            const result = await response.json();
            return result;
        } else {
            // ใช้ text/plain ส่ง POST เพื่อเลี่ยง preflight CORS blocking กับเซิร์ฟเวอร์ GAS
            const response = await fetch(WEB_APP_URL, {
                method: "POST",
                mode: "cors",
                headers: {
                    "Content-Type": "text/plain;charset=utf-8"
                },
                body: JSON.stringify({ action, data })
            });
            const result = await response.json();
            if (!result.success) {
                throw new Error(result.message || "การประมวลผลฐานข้อมูลล้มเหลว");
            }
            return result;
        }
    } catch (error) {
        console.error("API Error: ", error);
        showToast("เกิดข้อผิดพลาด: " + error.message, "error");
        throw error;
    } finally {
        document.getElementById('global-loader').classList.add('hidden');
    }
}

/**
 * เริ่มต้นดึงข้อมูลระบบเข้าทำงานครั้งแรก
 */
async function bootstrap() {
    try {
        const data = await callApi('getData');
        window.appState.classrooms = data.classrooms || [];
        window.appState.subjects = data.subjects || [];
        window.appState.academicYears = data.academicYears || [];
        window.appState.attendance = data.attendance || [];
        
        document.getElementById('global-loader').classList.add('hidden');
        processRouting();
    } catch (err) {
        console.error(err);
        showToast("ไม่สามารถเรียกดูฐานข้อมูล Google Sheets ได้", "error");
    }
}

/**
 * จัดเส้นทางการเข้าสู่หน้าต่างทำงาน (Routing Panel)
 */
function processRouting() {
    if (!window.appState.user) {
        showView('view-login');
        document.getElementById('header-user-area').classList.add('hidden');
    } else {
        document.getElementById('header-user-area').classList.remove('hidden');
        const userDisplayName = document.getElementById('user-display-name');
        const userBadge = document.getElementById('user-badge');

        if (window.appState.user.role === 'admin') {
            userBadge.textContent = "ผู้ดูแลระบบ (Admin)";
            userBadge.className = "inline-block bg-amber-400 text-indigo-950 text-xs px-2.5 py-1 rounded-full font-bold mb-1";
            userDisplayName.textContent = "Administrator Workspace";
            showView('view-admin');
            updateActiveView();
        } else if (window.appState.user.role === 'teacher') {
            userBadge.textContent = "คุณครูประจำชั้น";
            userBadge.className = "inline-block bg-indigo-800 text-indigo-200 text-xs px-2.5 py-1 rounded-full font-medium mb-1";
            
            const classId = window.appState.user.classroomId;
            const classData = window.appState.classrooms.find(c => c.id === classId);
            if (classData) {
                userDisplayName.textContent = `${classData.teacherName} (${classData.className})`;
            } else {
                userDisplayName.textContent = "ครูผู้มีเกียรติ";
            }
            showView('view-teacher-dashboard');
            updateActiveView();
        }
    }
}

function updateActiveView() {
    if (!window.appState.user) return;
    if (window.appState.user.role === 'admin') {
        renderAdminView();
    } else if (window.appState.user.role === 'teacher') {
        renderTeacherView();
    }
}

/**
 * ระบบล็อกอิน (Login Controller)
 * *ข้อกำหนดพิเศษ: แอดมินล็อกอินด้วยบัญชี TTT / 666 (ไม่บันทึกค้างในฟิลด์)
 */
window.handleLogin = function(event) {
    event.preventDefault();
    const usernameInput = document.getElementById('login-username').value.trim();
    const passwordInput = document.getElementById('login-password').value.trim();

    if (window.appState.loginRole === 'admin') {
        if (usernameInput === 'TTT' && passwordInput === '666') {
            window.appState.user = { role: 'admin' };
            showToast("เข้าสู่ระบบหลังบ้านแอดมินสำเร็จ", "success");
            processRouting();
        } else {
            showToast("ชื่อผู้ใช้หรือรหัสผ่านแอดมินไม่ถูกต้อง", "error");
        }
    } else {
        const matchedClass = window.appState.classrooms.find(c => c.username === usernameInput && c.password === passwordInput);
        if (matchedClass) {
            window.appState.user = {
                role: 'teacher',
                classroomId: matchedClass.id
            };
            showToast(`ยินดีต้อนรับห้องเรียนชั้น ${matchedClass.className}`, "success");
            
            if (window.appState.subjects.length > 0) {
                window.selectedSubject = window.appState.subjects[0].id;
            }
            if (window.appState.academicYears.length > 0) {
                window.selectedYear = window.appState.academicYears[0].year;
            }
            window.selectedDate = new Date().toISOString().split('T')[0];
            processRouting();
        } else {
            showToast("ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง", "error");
        }
    }
};

window.logout = function() {
    window.appState.user = null;
    document.getElementById('login-username').value = "";
    document.getElementById('login-password').value = "";
    showToast("ออกจากระบบและปิดฐานข้อมูลชั่วคราวเรียบร้อย", "success");
    processRouting();
};

window.switchLoginTab = function(role) {
    window.appState.loginRole = role;
    const btnTeacher = document.getElementById('tab-login-teacher');
    const btnAdmin = document.getElementById('tab-login-admin');

    if (role === 'teacher') {
        btnTeacher.className = "w-1/2 py-3.5 text-center font-bold text-sm transition-colors duration-200 border-b-2 border-indigo-600 text-indigo-600";
        btnAdmin.className = "w-1/2 py-3.5 text-center font-medium text-sm transition-colors duration-200 border-b-2 border-transparent text-slate-500 hover:text-slate-800";
    } else {
        btnAdmin.className = "w-1/2 py-3.5 text-center font-bold text-sm transition-colors duration-200 border-b-2 border-indigo-600 text-indigo-600";
        btnTeacher.className = "w-1/2 py-3.5 text-center font-medium text-sm transition-colors duration-200 border-b-2 border-transparent text-slate-500 hover:text-slate-800";
    }
};

/**
 * จัดการหน้าทำงานฝั่งคุณครู (Teacher Views)
 */
function renderTeacherView() {
    const classId = window.appState.user.classroomId;
    const classData = window.appState.classrooms.find(c => c.id === classId);
    if (!classData) return;

    document.getElementById('t-info-class').textContent = classData.className || '-';
    document.getElementById('t-info-teacher').textContent = classData.teacherName || '-';
    const studentList = classData.students || [];
    document.getElementById('t-info-students').textContent = `${studentList.length} คน`;

    // ตั้งค่า dropdown ตัวกรอง
    const yearSelect = document.getElementById('checkin-year');
    const subSelect = document.getElementById('checkin-subject');
    const checkinDateInput = document.getElementById('checkin-date');
    const repYearSelect = document.getElementById('report-year');
    const repSubSelect = document.getElementById('report-subject');

    const prevYear = yearSelect.value || window.selectedYear || "";
    const prevSub = subSelect.value || window.selectedSubject || "";
    const prevDate = checkinDateInput.value || window.selectedDate;

    let yearOptions = '';
    [...window.appState.academicYears].sort((a, b) => b.year.localeCompare(a.year)).forEach(y => {
        yearOptions += `<option value="${y.year}">${y.year}</option>`;
    });
    yearSelect.innerHTML = yearOptions || '<option value="">ไม่มีปีการศึกษา</option>';
    repYearSelect.innerHTML = yearOptions || '<option value="">ไม่มีปีการศึกษา</option>';

    let subOptions = '';
    window.appState.subjects.forEach(s => {
        subOptions += `<option value="${s.id}">${s.name}</option>`;
    });
    subSelect.innerHTML = subOptions || '<option value="">ไม่มีรายวิชา</option>';
    repSubSelect.innerHTML = subOptions || '<option value="">ไม่มีรายวิชา</option>';

    if (prevYear && Array.from(yearSelect.options).some(o => o.value === prevYear)) yearSelect.value = prevYear;
    if (prevSub && Array.from(subSelect.options).some(o => o.value === prevSub)) subSelect.value = prevSub;
    checkinDateInput.value = prevDate;

    window.selectedYear = yearSelect.value;
    window.selectedSubject = subSelect.value;
    window.selectedDate = checkinDateInput.value;

    renderAttendanceCheckinTable(classData);
    renderStudentsManagerTable(classData);
}

window.onCheckInFilterChange = function() {
    window.selectedYear = document.getElementById('checkin-year').value;
    window.selectedSubject = document.getElementById('checkin-subject').value;
    window.selectedDate = document.getElementById('checkin-date').value;
    updateActiveView();
};

function renderAttendanceCheckinTable(classData) {
    const tbody = document.getElementById('checkin-list-tbody');
    const students = classData.students || [];

    if (students.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="3" class="text-center py-8 text-slate-400">
                    <i class="fa-solid fa-users-slash text-3xl mb-2 block"></i>
                    ยังไม่มีรายชื่อนักเรียนในห้องเรียนนี้ สามารถเริ่มเพิ่มได้ที่เมนู "จัดการข้อมูลนักเรียน"
                </td>
            </tr>
        `;
        return;
    }

    const attLog = window.appState.attendance.find(a => 
        a.classId === classData.id &&
        a.subjectId === window.selectedSubject &&
        a.academicYear === window.selectedYear &&
        a.date === window.selectedDate
    );

    const recordState = attLog ? (attLog.records || {}) : {};
    let html = '';
    const sorted = [...students].sort((a, b) => Number(a.number) - Number(b.number));

    sorted.forEach(st => {
        const status = recordState[st.id] || 'มา';
        html += `
            <tr class="hover:bg-slate-50">
                <td class="py-3 px-4 text-center font-bold text-slate-500">${st.number}</td>
                <td class="py-3 px-4 font-semibold text-slate-700">${st.name}</td>
                <td class="py-3 px-4 text-center">
                    <div class="flex justify-center gap-2">
                        ${['มา', 'สาย', 'ลา', 'ขาด'].map(opt => `
                            <label class="flex items-center gap-1 bg-slate-50 px-3 py-1.5 rounded-lg border cursor-pointer hover:bg-slate-100">
                                <input type="radio" name="status-${st.id}" value="${opt}" ${status === opt ? 'checked' : ''}>
                                <span class="text-xs font-bold ${opt === 'มา' ? 'text-emerald-600' : opt === 'สาย' ? 'text-amber-600' : opt === 'ลา' ? 'text-blue-600' : 'text-rose-600'}">${opt}</span>
                            </label>
                        `).join('')}
                    </div>
                </td>
            </tr>
        `;
    });
    tbody.innerHTML = html;
}

window.bulkMark = function(status) {
    const classId = window.appState.user.classroomId;
    const classData = window.appState.classrooms.find(c => c.id === classId);
    if (!classData || !classData.students) return;

    classData.students.forEach(st => {
        const radios = document.getElementsByName(`status-${st.id}`);
        for (let r of radios) {
            if (r.value === status) r.checked = true;
        }
    });
    showToast(`เลือก "${status}" สำหรับทุกคนเรียบร้อยแล้ว`, "info");
};

window.saveAttendanceData = async function() {
    const classId = window.appState.user.classroomId;
    const classData = window.appState.classrooms.find(c => c.id === classId);
    if (!classData) return;

    const records = {};
    classData.students.forEach(st => {
        const radios = document.getElementsByName(`status-${st.id}`);
        let value = 'มา';
        for (let r of radios) {
            if (r.checked) value = r.value;
        }
        records[st.id] = value;
    });

    try {
        await callApi('saveAttendance', {
            classId: classId,
            subjectId: window.selectedSubject,
            academicYear: window.selectedYear,
            date: window.selectedDate,
            records: records
        });
        showToast("บันทึกการเช็คเข้าเรียนลง Google Sheet สำเร็จ!", "success");
        // รีเฟรชฐานข้อมูล
        const updated = await callApi('getData');
        window.appState.attendance = updated.attendance || [];
        updateActiveView();
    } catch (err) {
        console.error(err);
    }
};

/**
 * การจัดการข้อมูลนักเรียนในห้องเรียน
 */
function renderStudentsManagerTable(classData) {
    const tbody = document.getElementById('student-list-tbody');
    const students = classData.students || [];

    if (students.length === 0) {
        tbody.innerHTML = `<tr><td colspan="3" class="text-center py-6 text-slate-400">ไม่มีข้อมูลนักเรียน</td></tr>`;
        return;
    }

    let html = '';
    const sorted = [...students].sort((a, b) => Number(a.number) - Number(b.number));
    sorted.forEach(st => {
        html += `
            <tr class="hover:bg-slate-50">
                <td class="py-2 px-4 text-center font-bold text-slate-500">${st.number}</td>
                <td class="py-2 px-4 font-semibold text-slate-700">${st.name}</td>
                <td class="py-2 px-4 text-right space-x-1.5">
                    <button onclick="editStudent('${st.id}')" class="text-indigo-600 hover:text-indigo-800 text-xs font-semibold"><i class="fa-solid fa-pen"></i> แก้ไข</button>
                    <button onclick="deleteStudent('${st.id}')" class="text-rose-600 hover:text-rose-800 text-xs font-semibold"><i class="fa-solid fa-trash"></i> ลบ</button>
                </td>
            </tr>
        `;
    });
    tbody.innerHTML = html;
}

window.handleStudentSubmit = async function(event) {
    event.preventDefault();
    const classId = window.appState.user.classroomId;
    const studentId = document.getElementById('student-id-field').value;
    const number = document.getElementById('student-no-field').value;
    const name = document.getElementById('student-name-field').value.trim();

    try {
        await callApi('saveStudent', { classId, studentId, number, name });
        showToast("บันทึกข้อมูลนักเรียนสำเร็จ", "success");
        resetStudentForm();
        
        // โหลดข้อมูลล่าสุด
        const updated = await callApi('getData');
        window.appState.classrooms = updated.classrooms || [];
        updateActiveView();
    } catch (err) {
        console.error(err);
    }
};

window.editStudent = function(id) {
    const classId = window.appState.user.classroomId;
    const classData = window.appState.classrooms.find(c => c.id === classId);
    const student = classData.students.find(s => s.id === id);
    if (!student) return;

    document.getElementById('student-id-field').value = student.id;
    document.getElementById('student-no-field').value = student.number;
    document.getElementById('student-name-field').value = student.name;
    document.getElementById('student-form-title').textContent = "แก้ไขข้อมูลนักเรียน";
    document.getElementById('student-btn-text').textContent = "บันทึกการแก้ไข";
};

window.deleteStudent = async function(id) {
    if (!confirm("คุณมั่นใจที่จะลบนักเรียนรายนี้ใช่หรือไม่?")) return;
    try {
        await callApi('deleteStudent', { studentId: id });
        showToast("ลบข้อมูลนักเรียนแล้ว", "success");
        
        const updated = await callApi('getData');
        window.appState.classrooms = updated.classrooms || [];
        updateActiveView();
    } catch (err) {
        console.error(err);
    }
};

window.resetStudentForm = function() {
    document.getElementById('student-id-field').value = "";
    document.getElementById('student-no-field').value = "";
    document.getElementById('student-name-field').value = "";
    document.getElementById('student-form-title').textContent = "เพิ่มนักเรียนใหม่";
    document.getElementById('student-btn-text').textContent = "บันทึกข้อมูลนักเรียน";
};

/**
 * รายงานสถิติเวลาเรียน (คุณครูประจำชั้น)
 */
window.renderTeacherReport = function() {
    const classId = window.appState.user.classroomId;
    const classData = window.appState.classrooms.find(c => c.id === classId);
    if (!classData) return;

    const repYear = document.getElementById('report-year').value;
    const repSub = document.getElementById('report-subject').value;

    if (!repYear || !repSub) return;

    const matchedSubject = window.appState.subjects.find(s => s.id === repSub);
    const maxHours = matchedSubject ? matchedSubject.hours : 40;

    const matchedLogs = window.appState.attendance.filter(a => 
        a.classId === classId &&
        a.subjectId === repSub &&
        a.academicYear === repYear
    );

    const totalSessions = matchedLogs.length;
    document.getElementById('rep-stat-total').textContent = `${totalSessions} ครั้ง`;
    document.getElementById('rep-stat-hours').textContent = `${totalSessions} / ${maxHours} ชม.`;

    const tbody = document.getElementById('report-table-tbody');
    const students = classData.students || [];

    if (students.length === 0) {
        tbody.innerHTML = `<tr><td colspan="7" class="text-center py-6 text-slate-400">ไม่มีข้อมูลนักเรียน</td></tr>`;
        return;
    }

    let totalLate = 0;
    let rateSum = 0;
    let html = '';

    const sorted = [...students].sort((a, b) => Number(a.number) - Number(b.number));
    sorted.forEach(st => {
        let p = 0; let s = 0; let l = 0; let k = 0;
        matchedLogs.forEach(log => {
            const status = log.records[st.id] || 'มา';
            if (status === 'มา') p++;
            else if (status === 'สาย') s++;
            else if (status === 'ลา') l++;
            else if (status === 'ขาด') k++;
        });

        totalLate += s;
        const attended = p + s + l;
        const rate = totalSessions > 0 ? Math.round((attended / totalSessions) * 100) : 100;
        rateSum += rate;

        html += `
            <tr class="hover:bg-slate-50">
                <td class="py-3 px-4 text-center font-bold text-slate-400">${st.number}</td>
                <td class="py-3 px-4 font-semibold text-slate-800">${st.name}</td>
                <td class="py-3 px-4 text-center text-emerald-600 font-bold">${p}</td>
                <td class="py-3 px-4 text-center text-amber-500 font-bold">${s}</td>
                <td class="py-3 px-4 text-center text-blue-500 font-bold">${l}</td>
                <td class="py-3 px-4 text-center text-rose-500 font-bold">${k}</td>
                <td class="py-3 px-4 text-center font-bold text-indigo-900">${rate}%</td>
            </tr>
        `;
    });
    tbody.innerHTML = html;

    document.getElementById('rep-stat-late').textContent = `${totalSessions > 0 ? Math.round(totalLate / students.length) : 0} ครั้ง`;
    document.getElementById('rep-stat-percent').textContent = `${students.length > 0 ? Math.round(rateSum / students.length) : 100}%`;
};

// สลับหน้าใน Tab ครู
window.switchTeacherTab = function(tabName) {
    window.appState.activeTeacherTab = tabName;
    const tabs = ['checkin', 'students', 'reports'];
    tabs.forEach(t => {
        const btn = document.getElementById(`tab-btn-${t}`);
        const view = document.getElementById(`teacher-tab-${t}`);
        if (t === tabName) {
            btn.className = "px-5 py-3 font-semibold text-sm rounded-t-xl border-b-2 transition-all flex items-center gap-2 text-indigo-600 border-indigo-600";
            view.classList.remove('hidden');
        } else {
            btn.className = "px-5 py-3 font-semibold text-sm rounded-t-xl border-b-2 transition-all flex items-center gap-2 text-slate-500 border-transparent hover:text-indigo-600 hover:border-slate-300";
            view.classList.add('hidden');
        }
    });
    if (tabName === 'reports') renderTeacherReport();
};


/**
 * คุณสมบัติผู้ดูแลระบบ (Admin Control Logics)
 */
function renderAdminView() {
    renderAdminClassroomsTable();
    renderAdminSubjectsTable();
    renderAdminYearsTable();

    const adminRepYear = document.getElementById('overview-year');
    const adminRepClass = document.getElementById('overview-class');
    const adminRepSub = document.getElementById('overview-subject');

    const prevYr = adminRepYear.value || "";
    const prevCls = adminRepClass.value || "";
    const prevSub = adminRepSub.value || "";

    let yrHtml = '';
    [...window.appState.academicYears].sort((a,b)=>b.year.localeCompare(a.year)).forEach(y => {
        yrHtml += `<option value="${y.year}">${y.year}</option>`;
    });
    adminRepYear.innerHTML = yrHtml || '<option value="">ไม่มีปีการศึกษา</option>';

    let clsHtml = '';
    window.appState.classrooms.forEach(c => {
        clsHtml += `<option value="${c.id}">${c.className}</option>`;
    });
    adminRepClass.innerHTML = clsHtml || '<option value="">ไม่มีชั้นเรียน</option>';

    let subHtml = '';
    window.appState.subjects.forEach(s => {
        subHtml += `<option value="${s.id}">${s.name}</option>`;
    });
    adminRepSub.innerHTML = subHtml || '<option value="">ไม่มีวิชาเรียน</option>';

    if (prevYr && Array.from(adminRepYear.options).some(o => o.value === prevYr)) adminRepYear.value = prevYr;
    if (prevCls && Array.from(adminRepClass.options).some(o => o.value === prevCls)) adminRepClass.value = prevCls;
    if (prevSub && Array.from(adminRepSub.options).some(o => o.value === prevSub)) adminRepSub.value = prevSub;
}

// แอดมิน: จัดการห้องเรียน
function renderAdminClassroomsTable() {
    const tbody = document.getElementById('classroom-list-tbody');
    if (window.appState.classrooms.length === 0) {
        tbody.innerHTML = `<tr><td colspan="5" class="text-center py-6 text-slate-400">ยังไม่มีชั้นเรียนในระบบ</td></tr>`;
        return;
    }

    let html = '';
    window.appState.classrooms.forEach(c => {
        const stdCount = c.students ? c.students.length : 0;
        html += `
            <tr class="hover:bg-slate-50">
                <td class="py-2.5 px-4 font-bold text-indigo-900">${c.className}</td>
                <td class="py-2.5 px-4 text-slate-700">${c.teacherName}</td>
                <td class="py-2.5 px-4 font-mono text-xs"><span class="bg-indigo-50 text-indigo-700 px-1.5 py-0.5 rounded border border-indigo-100 mr-1">${c.username}</span> / <span class="bg-slate-100 text-slate-700 px-1.5 py-0.5 rounded border border-slate-200">${c.password}</span></td>
                <td class="py-2.5 px-4 text-center font-bold text-slate-600">${stdCount} คน</td>
                <td class="py-2.5 px-4 text-right space-x-1">
                    <button onclick="editClassroom('${c.id}')" class="text-indigo-600 hover:text-indigo-800 text-xs font-semibold"><i class="fa-solid fa-pen"></i> แก้ไข</button>
                    <button onclick="deleteClassroom('${c.id}')" class="text-rose-600 hover:text-rose-800 text-xs font-semibold"><i class="fa-solid fa-trash"></i> ลบ</button>
                </td>
            </tr>
        `;
    });
    tbody.innerHTML = html;
}

window.handleClassroomSubmit = async function(event) {
    event.preventDefault();
    const id = document.getElementById('classroom-id-field').value;
    const className = document.getElementById('classroom-name-field').value.trim();
    const teacherName = document.getElementById('classroom-teacher-field').value.trim();
    const username = document.getElementById('classroom-user-field').value.trim();
    const password = document.getElementById('classroom-pass-field').value.trim();

    try {
        await callApi('saveClassroom', { id, className, teacherName, username, password });
        showToast("บันทึกข้อมูลครูประจำชั้นเสร็จสิ้น", "success");
        resetClassroomForm();
        
        const updated = await callApi('getData');
        window.appState.classrooms = updated.classrooms || [];
        updateActiveView();
    } catch (err) {
        console.error(err);
    }
};

window.editClassroom = function(id) {
    const classroom = window.appState.classrooms.find(c => c.id === id);
    if (!classroom) return;

    document.getElementById('classroom-id-field').value = classroom.id;
    document.getElementById('classroom-name-field').value = classroom.className;
    document.getElementById('classroom-teacher-field').value = classroom.teacherName;
    document.getElementById('classroom-user-field').value = classroom.username;
    document.getElementById('classroom-pass-field').value = classroom.password;
    document.getElementById('classroom-form-title').textContent = "แก้ไขข้อมูลชั้นเรียน";
};

window.deleteClassroom = async function(id) {
    if (!confirm("ลบห้องเรียนจะส่งผลให้ลบนักเรียนในระบบของห้องนี้ทั้งหมดด้วย ต้องการดำเนินการหรือไม่?")) return;
    try {
        await callApi('deleteClassroom', { id });
        showToast("ลบข้อมูลชั้นเรียนและรายชื่อนักเรียนในห้องแล้ว", "success");
        const updated = await callApi('getData');
        window.appState.classrooms = updated.classrooms || [];
        updateActiveView();
    } catch (err) {
        console.error(err);
    }
};

window.resetClassroomForm = function() {
    document.getElementById('classroom-id-field').value = "";
    document.getElementById('classroom-name-field').value = "";
    document.getElementById('classroom-teacher-field').value = "";
    document.getElementById('classroom-user-field').value = "";
    document.getElementById('classroom-pass-field').value = "";
    document.getElementById('classroom-form-title').textContent = "เพิ่ม/แก้ไขข้อมูลห้องเรียน";
};

// แอดมิน: จัดการรายวิชา
function renderAdminSubjectsTable() {
    const tbody = document.getElementById('subject-list-tbody');
    if (window.appState.subjects.length === 0) {
        tbody.innerHTML = `<tr><td colspan="3" class="text-center py-6 text-slate-400">ยังไม่มีข้อมูลวิชา</td></tr>`;
        return;
    }

    let html = '';
    window.appState.subjects.forEach(s => {
        html += `
            <tr class="hover:bg-slate-50">
                <td class="py-2 px-4 font-semibold text-slate-800">${s.name}</td>
                <td class="py-2 px-4 text-center font-bold text-indigo-600">${s.hours} ชม.</td>
                <td class="py-2 px-4 text-right space-x-1">
                    <button onclick="editSubject('${s.id}')" class="text-indigo-600 hover:text-indigo-800 text-xs font-semibold"><i class="fa-solid fa-pen"></i> แก้ไข</button>
                    <button onclick="deleteSubject('${s.id}')" class="text-rose-600 hover:text-rose-800 text-xs font-semibold"><i class="fa-solid fa-trash"></i> ลบ</button>
                </td>
            </tr>
        `;
    });
    tbody.innerHTML = html;
}

window.handleSubjectSubmit = async function(event) {
    event.preventDefault();
    const id = document.getElementById('subject-id-field').value;
    const name = document.getElementById('subject-name-field').value.trim();
    const hours = document.getElementById('subject-hours-field').value;

    try {
        await callApi('saveSubject', { id, name, hours });
        showToast("บันทึกวิชาเรียนสำเร็จ", "success");
        resetSubjectForm();
        const updated = await callApi('getData');
        window.appState.subjects = updated.subjects || [];
        updateActiveView();
    } catch (err) {
        console.error(err);
    }
};

window.editSubject = function(id) {
    const s = window.appState.subjects.find(item => item.id === id);
    if (!s) return;
    document.getElementById('subject-id-field').value = s.id;
    document.getElementById('subject-name-field').value = s.name;
    document.getElementById('subject-hours-field').value = s.hours;
    document.getElementById('subject-form-title').textContent = "แก้ไขวิชาเรียน";
};

window.deleteSubject = async function(id) {
    if (!confirm("คุณต้องการลบรายวิชานี้ใช่หรือไม่?")) return;
    try {
        await callApi('deleteSubject', { id });
        showToast("ลบวิชาเรียนออกจากชีตสำเร็จ", "success");
        const updated = await callApi('getData');
        window.appState.subjects = updated.subjects || [];
        updateActiveView();
    } catch (err) {
        console.error(err);
    }
};

window.resetSubjectForm = function() {
    document.getElementById('subject-id-field').value = "";
    document.getElementById('subject-name-field').value = "";
    document.getElementById('subject-hours-field').value = "";
    document.getElementById('subject-form-title').textContent = "เพิ่ม/แก้ไขรายวิชา";
};

// แอดมิน: จัดการปีการศึกษา
function renderAdminYearsTable() {
    const tbody = document.getElementById('year-list-tbody');
    if (window.appState.academicYears.length === 0) {
        tbody.innerHTML = `<tr><td colspan="2" class="text-center py-6 text-slate-400">ไม่มีปีการศึกษา</td></tr>`;
        return;
    }

    let html = '';
    window.appState.academicYears.sort((a,b)=>b.year.localeCompare(a.year)).forEach(y => {
        html += `
            <tr class="hover:bg-slate-50">
                <td class="py-2 px-4 font-bold text-slate-700">ปีการศึกษา ${y.year}</td>
                <td class="py-2 px-4 text-right">
                    <button onclick="deleteYear('${y.id}')" class="text-rose-600 hover:text-rose-800 text-xs font-semibold"><i class="fa-solid fa-trash"></i> ลบ</button>
                </td>
            </tr>
        `;
    });
    tbody.innerHTML = html;
}

window.handleYearSubmit = async function(event) {
    event.preventDefault();
    const year = document.getElementById('year-name-field').value.trim();
    try {
        await callApi('saveYear', { year });
        showToast("บันทึกปีการศึกษาสำเร็จ", "success");
        resetYearForm();
        const updated = await callApi('getData');
        window.appState.academicYears = updated.academicYears || [];
        updateActiveView();
    } catch (err) {
        console.error(err);
    }
};

window.deleteYear = async function(id) {
    if (!confirm("คุณต้องการลบปีการศึกษานี้ใช่หรือไม่?")) return;
    try {
        await callApi('deleteYear', { id });
        showToast("ลบปีการศึกษาเสร็จสิ้น", "success");
        const updated = await callApi('getData');
        window.appState.academicYears = updated.academicYears || [];
        updateActiveView();
    } catch (err) {
        console.error(err);
    }
};

window.resetYearForm = function() {
    document.getElementById('year-id-field').value = "";
    document.getElementById('year-name-field').value = "";
};

// สลับหน้าใน Tab แอดมิน
window.switchAdminTab = function(tabName) {
    window.appState.activeAdminTab = tabName;
    const tabs = ['classrooms', 'subjects', 'years', 'overview'];
    tabs.forEach(t => {
        const btn = document.getElementById(`adm-tab-${t}`);
        const view = document.getElementById(`admin-view-${t}`);
        if (t === tabName) {
            btn.className = "px-5 py-3 font-semibold text-sm rounded-t-xl border-b-2 transition-all flex items-center gap-2 text-indigo-600 border-indigo-600";
            view.classList.remove('hidden');
        } else {
            btn.className = "px-5 py-3 font-semibold text-sm rounded-t-xl border-b-2 transition-all flex items-center gap-2 text-slate-500 border-transparent hover:text-indigo-600 hover:border-slate-300";
            view.classList.add('hidden');
        }
    });
    if (tabName === 'overview') renderCentralOverview();
};

/**
 * สถิติสรุปรายงานผู้บริหารส่วนกลาง (Admin Central Reports)
 */
window.renderCentralOverview = function() {
    const year = document.getElementById('overview-year').value;
    const classId = document.getElementById('overview-class').value;
    const subId = document.getElementById('overview-subject').value;

    if (!year || !classId || !subId) return;

    const selectedClass = window.appState.classrooms.find(c => c.id === classId);
    const matchedSubject = window.appState.subjects.find(s => s.id === subId);

    if (!selectedClass) return;

    const maxHours = matchedSubject ? matchedSubject.hours : 40;
    const matchedLogs = window.appState.attendance.filter(a => 
        a.classId === classId &&
        a.subjectId === subId &&
        a.academicYear === year
    );

    const totalSessions = matchedLogs.length;
    document.getElementById('central-stat-hours').textContent = `${totalSessions} / ${maxHours} ชม.`;

    const tbody = document.getElementById('overview-table-tbody');
    const students = selectedClass.students || [];

    if (students.length === 0) {
        tbody.innerHTML = `<tr><td colspan="7" class="text-center py-6 text-slate-400">ไม่มีข้อมูลนักเรียน</td></tr>`;
        document.getElementById('central-stat-attendance').textContent = `-`;
        document.getElementById('central-stat-absent').textContent = `-`;
        return;
    }

    let totalAbsent = 0;
    let rateSum = 0;
    let html = '';

    const sorted = [...students].sort((a,b)=> Number(a.number) - Number(b.number));
    sorted.forEach(st => {
        let p = 0; let s = 0; let l = 0; let k = 0;
        matchedLogs.forEach(log => {
            const status = log.records[st.id] || 'มา';
            if (status === 'มา') p++;
            else if (status === 'สาย') s++;
            else if (status === 'ลา') l++;
            else if (status === 'ขาด') k++;
        });

        totalAbsent += k;
        const attended = p + s + l;
        const rate = totalSessions > 0 ? Math.round((attended / totalSessions) * 100) : 100;
        rateSum += rate;

        html += `
            <tr class="hover:bg-slate-50">
                <td class="py-3 px-4 text-center font-bold text-slate-500">${st.number}</td>
                <td class="py-3 px-4 font-semibold text-slate-800">${st.name}</td>
                <td class="py-3 px-4 text-center text-emerald-600 font-semibold">${p}</td>
                <td class="py-3 px-4 text-center text-amber-500 font-semibold">${s}</td>
                <td class="py-3 px-4 text-center text-blue-500 font-semibold">${l}</td>
                <td class="py-3 px-4 text-center text-rose-500 font-semibold">${k}</td>
                <td class="py-3 px-4 text-center font-bold text-indigo-900">${rate}%</td>
            </tr>
        `;
    });
    tbody.innerHTML = html;

    document.getElementById('central-stat-attendance').textContent = `${Math.round(rateSum / students.length)}%`;
    document.getElementById('central-stat-absent').textContent = `${totalAbsent} ครั้ง`;
};


/**
 * คุณลักษณะ: พิมพ์และส่งออกรายงาน PDF แยกในแท็บใหม่ (PDF Export View Engine)
 */
window.exportTeacherPDF = function() {
    const classId = window.appState.user.classroomId;
    const classData = window.appState.classrooms.find(c => c.id === classId);
    if (!classData) return;

    const repYear = document.getElementById('report-year').value;
    const repSub = document.getElementById('report-subject').value;
    const matchedSubject = window.appState.subjects.find(s => s.id === repSub);
    const subName = matchedSubject ? matchedSubject.name : '-';

    const matchedLogs = window.appState.attendance.filter(a => 
        a.classId === classId &&
        a.subjectId === repSub &&
        a.academicYear === repYear
    );
    const totalPeriods = matchedLogs.length;
    const students = classData.students || [];

    let rowsHtml = '';
    const sorted = [...students].sort((a,b)=> Number(a.number) - Number(b.number));
    sorted.forEach(st => {
        let p = 0; let s = 0; let l = 0; let k = 0;
        matchedLogs.forEach(log => {
            const status = log.records[st.id] || 'มา';
            if (status === 'มา') p++;
            else if (status === 'สาย') s++;
            else if (status === 'ลา') l++;
            else if (status === 'ขาด') k++;
        });
        const attended = p + s + l;
        const rate = totalPeriods > 0 ? Math.round((attended / totalPeriods) * 100) : 100;

        rowsHtml += `
            <tr>
                <td style="text-align: center; border: 1px solid #cbd5e1; padding: 8px;">${st.number}</td>
                <td style="border: 1px solid #cbd5e1; padding: 8px; font-weight: bold;">${st.name}</td>
                <td style="text-align: center; border: 1px solid #cbd5e1; padding: 8px; color: #10b981;">${p}</td>
                <td style="text-align: center; border: 1px solid #cbd5e1; padding: 8px; color: #f59e0b;">${s}</td>
                <td style="text-align: center; border: 1px solid #cbd5e1; padding: 8px; color: #3b82f6;">${l}</td>
                <td style="text-align: center; border: 1px solid #cbd5e1; padding: 8px; color: #ef4444;">${k}</td>
                <td style="text-align: center; border: 1px solid #cbd5e1; padding: 8px; font-weight: bold;">${rate}%</td>
            </tr>
        `;
    });

    openPrintWindow("รายงานวิเคราะห์สถิติเวลาเรียนประจำชั้น", classData.className, classData.teacherName, repYear, subName, totalPeriods, rowsHtml);
};

window.exportCentralPDF = function() {
    const year = document.getElementById('overview-year').value;
    const classId = document.getElementById('overview-class').value;
    const subId = document.getElementById('overview-subject').value;

    if (!year || !classId || !subId) return;

    const selectedClass = window.appState.classrooms.find(c => c.id === classId);
    const matchedSubject = window.appState.subjects.find(s => s.id === subId);
    const subName = matchedSubject ? matchedSubject.name : '-';

    const matchedLogs = window.appState.attendance.filter(a => 
        a.classId === classId &&
        a.subjectId === subId &&
        a.academicYear === year
    );
    const totalSessions = matchedLogs.length;
    const students = selectedClass.students || [];

    let rowsHtml = '';
    const sorted = [...students].sort((a,b)=> Number(a.number) - Number(b.number));
    sorted.forEach(st => {
        let p = 0; let s = 0; let l = 0; let k = 0;
        matchedLogs.forEach(log => {
            const status = log.records[st.id] || 'มา';
            if (status === 'มา') p++;
            else if (status === 'สาย') s++;
            else if (status === 'ลา') l++;
            else if (status === 'ขาด') k++;
        });
        const attended = p + s + l;
        const rate = totalSessions > 0 ? Math.round((attended / totalSessions) * 100) : 100;

        rowsHtml += `
            <tr>
                <td style="text-align: center; border: 1px solid #cbd5e1; padding: 8px;">${st.number}</td>
                <td style="border: 1px solid #cbd5e1; padding: 8px; font-weight: bold;">${st.name}</td>
                <td style="text-align: center; border: 1px solid #cbd5e1; padding: 8px; color: #10b981;">${p}</td>
                <td style="text-align: center; border: 1px solid #cbd5e1; padding: 8px; color: #f59e0b;">${s}</td>
                <td style="text-align: center; border: 1px solid #cbd5e1; padding: 8px; color: #3b82f6;">${l}</td>
                <td style="text-align: center; border: 1px solid #cbd5e1; padding: 8px; color: #ef4444;">${k}</td>
                <td style="text-align: center; border: 1px solid #cbd5e1; padding: 8px; font-weight: bold; color: #1e3a8a;">${rate}%</td>
            </tr>
        `;
    });

    openPrintWindow("รายงานสรุปกิจกรรมและเวลาเข้าเรียนส่วนกลาง (ฝ่ายทะเบียน)", selectedClass.className, selectedClass.teacherName, year, subName, totalSessions, rowsHtml);
};

function openPrintWindow(title, className, teacherName, year, subName, totalPeriods, rowsHtml) {
    const printHtml = `
        <!DOCTYPE html>
        <html lang="th">
        <head>
            <meta charset="UTF-8">
            <title>${title}</title>
            <link href="https://fonts.googleapis.com/css2?family=Sarabun:wght@300;400;600;700&display=swap" rel="stylesheet">
            <style>
                body { font-family: 'Sarabun', sans-serif; color: #1e293b; margin: 30px; }
                .header { text-align: center; margin-bottom: 25px; }
                .header h1 { font-size: 20px; margin: 0; color: #1e3a8a; }
                .header p { font-size: 13px; margin: 5px 0 0 0; }
                .meta-info { display: flex; justify-content: space-between; margin-bottom: 15px; font-size: 13px; border-bottom: 2px solid #e2e8f0; padding-bottom: 10px; }
                table { width: 100%; border-collapse: collapse; font-size: 12px; margin-bottom: 30px; }
                th { background-color: #f1f5f9; border: 1px solid #cbd5e1; padding: 10px 8px; font-weight: bold; }
                .footer-signatures { margin-top: 50px; display: flex; justify-content: space-between; }
                .sig-block { text-align: center; width: 40%; font-size: 13px; }
                @media print { .no-print { display: none; } body { margin: 0; } }
            </style>
        </head>
        <body>
            <div class="no-print" style="margin-bottom: 20px; text-align: right;">
                <button onclick="window.print()" style="padding: 10px 20px; background-color: #1d4ed8; color: white; border: none; border-radius: 5px; font-weight: bold; cursor: pointer;">พิมพ์รายงาน / บันทึกเป็น PDF</button>
            </div>
            <div class="header">
                <h1>${title}</h1>
                <p>โรงเรียนระบบอัจฉริยะประมวลผลคลาวด์</p>
            </div>
            <div class="meta-info">
                <div><strong>ชั้นเรียน:</strong> ${className} &nbsp;&nbsp;&nbsp; <strong>ครูประจำชั้น:</strong> ${teacherName}</div>
                <div><strong>ปีการศึกษา:</strong> ${year} &nbsp;&nbsp;&nbsp; <strong>รายวิชา:</strong> ${subName}</div>
            </div>
            <p style="font-size: 13px;">สรุปผลการประเมิน: ทำการตรวจเช็คชื่อทั้งหมด <strong>${totalPeriods} ครั้ง</strong></p>
            <table>
                <thead>
                    <tr>
                        <th style="width: 50px;">เลขที่</th>
                        <th>ชื่อ - นามสกุล นักเรียน</th>
                        <th style="width: 80px;">มาเรียน (ครั้ง)</th>
                        <th style="width: 80px;">สาย (ครั้ง)</th>
                        <th style="width: 80px;">ลา (ครั้ง)</th>
                        <th style="width: 80px;">ขาด (ครั้ง)</th>
                        <th style="width: 110px;">สัดส่วนเข้าเรียน (%)</th>
                    </tr>
                </thead>
                <tbody>${rowsHtml}</tbody>
            </table>
            <div class="footer-signatures">
                <div class="sig-block">
                    <p>ลงชื่อ..........................................................ผู้ประเมิน</p>
                    <p>( ${teacherName} )</p>
                </div>
                <div class="sig-block">
                    <p>ลงชื่อ..........................................................ผู้รับรอง</p>
                    <p>( .......................................................... )</p>
                </div>
            </div>
            <script>window.onload = function() { setTimeout(() => { window.print(); }, 500); }</script>
        </body>
        </html>
    `;
    const pdfWindow = window.open();
    pdfWindow.document.write(printHtml);
    pdfWindow.document.close();
}


/**
 * ระบบแสดงผลหน้าต่างและการแจ้งเตือน (UI Utilities)
 */
window.showToast = function(message, type = 'success') {
    const container = document.getElementById('toast-container');
    const toast = document.createElement('div');
    
    let icon = '<i class="fa-solid fa-circle-check"></i>';
    let bgClass = 'bg-emerald-600';
    if (type === 'error') {
        icon = '<i class="fa-solid fa-triangle-exclamation"></i>';
        bgClass = 'bg-rose-600';
    } else if (type === 'info') {
        icon = '<i class="fa-solid fa-circle-info"></i>';
        bgClass = 'bg-indigo-600';
    }

    toast.className = `${bgClass} text-white px-5 py-3.5 rounded-xl shadow-lg flex items-center gap-3 transition-all duration-300 transform translate-y-2 opacity-0 pointer-events-auto text-sm font-medium`;
    toast.innerHTML = `${icon} <span>${message}</span>`;
    container.appendChild(toast);

    setTimeout(() => toast.classList.remove('translate-y-2', 'opacity-0'), 10);
    setTimeout(() => {
        toast.classList.add('translate-y-[-10px]', 'opacity-0');
        setTimeout(() => toast.remove(), 300);
    }, 4000);
};

function showView(viewId) {
    const views = ['view-login', 'view-teacher-dashboard', 'view-admin'];
    views.forEach(id => {
        const el = document.getElementById(id);
        if (id === viewId) el.classList.remove('hidden');
        else el.classList.add('hidden');
    });
}

// โหลดฐานข้อมูลทั้งหมดทันทีที่หน้าเว็บพร้อมทำงาน
window.addEventListener('DOMContentLoaded', bootstrap);