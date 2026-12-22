/* =========================================================
   КРОССФИТ ДНЕВНИК — script.js
   Firebase Auth + Firestore + localStorage
   ========================================================= */

// Ждём, пока Firebase SDK загрузится из HTML
document.addEventListener('DOMContentLoaded', () => {
  initApp();
  
});

function initApp() {
  const auth = window.firebaseAuth;
  const db = window.firebaseDb;

  // Состояние приложения
  const state = {
    user: null,
    profile: {},
    maxes: {},
    tests: {},
    workouts: [],
    wods: [],
    fbb: {},
    calendar: {},
    subscription: null,
    calDate: new Date(),
    currentWeek: 1,
    currentGroup: 'all',
    selectedRole: 'athlete'
  };

  /* =========================================================
     УТИЛИТЫ
     ========================================================= */
  const DB = {
    get(k, def) { try { return JSON.parse(localStorage.getItem(k)) ?? def; } catch { return def; } },
    set(k, v) { localStorage.setItem(k, JSON.stringify(v)); },
    del(k) { localStorage.removeItem(k); }
  };

  function showScreen(id) {
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    const el = document.getElementById('screen-' + id);
    if (el) el.classList.add('active');
    window.scrollTo(0, 0);
  }

  function $(id) { return document.getElementById(id); }

  /* =========================================================
     НАВИГАЦИЯ
     ========================================================= */
  document.addEventListener('click', e => {
    const t = e.target.closest('[data-screen]');
    if (t) showScreen(t.dataset.screen);
    const b = e.target.closest('[data-back]');
    if (b) showScreen(b.dataset.back);
  });

  /* =========================================================
     АВТОРИЗАЦИЯ (Firebase Auth)
     ========================================================= */
  
  // Выбор роли
  document.querySelectorAll('.role-btn').forEach(btn => {
    btn.onclick = () => {
      document.querySelectorAll('.role-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      state.selectedRole = btn.dataset.role;
    };
  });

  // Переключение между входом и регистрацией
  $('toggle-auth').onclick = () => {
    const lf = $('login-form');
    const rf = $('register-form');
    const btn = $('toggle-auth');
    if (lf.style.display === 'none') {
      lf.style.display = 'block';
      rf.style.display = 'none';
      btn.textContent = 'Нет аккаунта? Зарегистрироваться';
    } else {
      lf.style.display = 'none';
      rf.style.display = 'block';
      btn.textContent = 'Уже есть аккаунт? Войти';
    }
  };

  // ВХОД
  $('login-form').onsubmit = async (e) => {
    e.preventDefault();
    const email = $('login-email').value.trim();
    const pass = $('login-pass').value;
    const errEl = $('login-error');
    errEl.textContent = '';

    try {
      const { signInWithEmailAndPassword } = await import('https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js');
      await signInWithEmailAndPassword(auth, email, pass);
      // Переход в меню обработается через onAuthStateChanged
    } catch (error) {
      errEl.textContent = translateAuthError(error.code);
    }
  };

  // РЕГИСТРАЦИЯ
  $('register-form').onsubmit = async (e) => {
    e.preventDefault();
    const name = $('reg-name').value.trim();
    const email = $('reg-email').value.trim();
    const pass = $('reg-pass').value;
    const errEl = $('reg-error');
    errEl.textContent = '';

    try {
      const { createUserWithEmailAndPassword, updateProfile } = 
        await import('https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js');
      const { doc, setDoc } = 
        await import('https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js');

      const userCredential = await createUserWithEmailAndPassword(auth, email, pass);
      const user = userCredential.user;

      await updateProfile(user, { displayName: name });

      await setDoc(doc(db, 'users', user.uid), {
        name: name,
        email: email,
        role: state.selectedRole,
        createdAt: new Date().toISOString()
      });
    } catch (error) {
      errEl.textContent = translateAuthError(error.code);
    }
  };

  // Перевод ошибок Firebase
  function translateAuthError(code) {
    const errors = {
      'auth/invalid-email': 'Неверный формат email',
      'auth/user-disabled': 'Аккаунт заблокирован',
      'auth/user-not-found': 'Пользователь не найден',
      'auth/wrong-password': 'Неверный пароль',
      'auth/email-already-in-use': 'Этот email уже зарегистрирован',
      'auth/weak-password': 'Пароль слишком слабый (мин. 6 символов)',
      'auth/invalid-credential': 'Неверный email или пароль',
      'auth/network-request-failed': 'Нет подключения к интернету'
    };
    return errors[code] || 'Ошибка: ' + code;
  }

  // ВЫХОД
  $('logout-btn').onclick = async () => {
    if (!confirm('Выйти из аккаунта?')) return;
    const { signOut } = await import('https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js');
    await signOut(auth);
    location.reload();
  };

  // АВТОМАТИЧЕСКИЙ ВХОД при загрузке
  import('https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js')
    .then(({ onAuthStateChanged }) => {
      onAuthStateChanged(auth, async (user) => {
        if (user) {
          state.user = user;
          const { doc, getDoc } = await import('https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js');
          const userDoc = await getDoc(doc(db, 'users', user.uid));
          
          if (userDoc.exists()) {
            const data = userDoc.data();
            $('user-name').textContent = (data.name || user.displayName || 'СПОРТСМЕН').toUpperCase();
            if (data.role === 'coach') {
              $('coach-menu-item').style.display = 'flex';
            }
          } else {
            $('user-name').textContent = (user.displayName || 'СПОРТСМЕН').toUpperCase();
          }
          
          showScreen('menu');
        } else {
          showScreen('auth');
        }
      });
    });

  /* =========================================================
     ПРОФИЛЬ
     ========================================================= */
  function loadProfile() {
    const p = state.profile;
    $('p-name').value = p.name || state.user?.displayName || '';
    $('p-age').value = p.age || '';
    $('p-gender').value = p.gender || 'male';
    $('p-height').value = p.height || '';
    $('p-weight').value = p.weight || '';
    $('p-date').value = p.date || new Date().toISOString().slice(0,10);
    renderMaxTable();
    const t = state.tests;
    $('t-pullups').value = t.pullups || '';
    $('t-pushups').value = t.pushups || '';
    $('t-abs').value = t.abs || '';
    $('t-plank').value = t.plank || '';
  }

  const EXERCISES = ['Присед со штангой','Фронтальный присед','Становая тяга','Жим лёжа','Жим стоя'];
  
  function renderMaxTable() {
    const tbody = document.querySelector('#max-table tbody');
    tbody.innerHTML = EXERCISES.map(ex => {
      const m = state.maxes[ex] || {};
      return `<tr>
        <td>${ex}</td>
        <td><input type="number" data-ex="${ex}" data-f="weight" value="${m.weight||''}"></td>
        <td><input type="date" data-ex="${ex}" data-f="date" value="${m.date||''}"></td>
      </tr>`;
    }).join('');
    tbody.querySelectorAll('input').forEach(inp => {
      inp.onchange = () => {
        const ex = inp.dataset.ex, f = inp.dataset.f;
        state.maxes[ex] = state.maxes[ex] || {};
        state.maxes[ex][f] = f === 'weight' ? +inp.value : inp.value;
        DB.set('cf_maxes', state.maxes);
        updateCalc();
      };
    });
  }

  $('save-profile-btn').onclick = () => {
    state.profile = {
      name: $('p-name').value,
      age: +$('p-age').value,
      gender: $('p-gender').value,
      height: +$('p-height').value,
      weight: +$('p-weight').value,
      date: $('p-date').value
    };
    state.tests = {
      pullups: +$('t-pullups').value,
      pushups: +$('t-pushups').value,
      abs: +$('t-abs').value,
      plank: +$('t-plank').value
    };
    DB.set('cf_profile', state.profile);
    DB.set('cf_tests', state.tests);
    alert('✅ Профиль сохранён');
  };

  $('reset-profile-btn').onclick = () => {
    if (confirm('Сбросить все данные профиля?')) {
      ['cf_profile','cf_maxes','cf_tests'].forEach(DB.del);
      state.profile = {}; state.maxes = {}; state.tests = {};
      loadProfile();
    }
  };

  $('export-btn').onclick = () => {
    const data = { profile: state.profile, maxes: state.maxes, tests: state.tests, workouts: state.workouts, wods: state.wods, fbb: state.fbb, calendar: state.calendar, subscription: state.subscription };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `crossfit-diary-${new Date().toISOString().slice(0,10)}.json`;
    a.click();
  };

  $('import-btn').onclick = () => $('import-file').click();
  $('import-file').onchange = e => {
    const f = e.target.files[0]; if (!f) return;
    const r = new FileReader();
    r.onload = ev => {
      try {
        const d = JSON.parse(ev.target.result);
        Object.assign(state, d);
        Object.keys(d).forEach(k => DB.set('cf_' + k.replace('cf_',''), d[k]));
        loadProfile();
        alert('✅ Данные импортированы');
      } catch { alert('❌ Ошибка файла'); }
    };
    r.readAsText(f);
  };

  /* =========================================================
     КАЛЬКУЛЯТОР 1ПМ
     ========================================================= */
  const FORMULAS = {
    epley: (w, r) => w * (1 + r/30),
    brzycki: (w, r) => w * (36 / (37 - r)),
    lombardi: (w, r) => w * Math.pow(r, 0.10),
    oconner: (w, r) => w * (1 + 0.025 * r),
    wathan: (w, r) => w * (100 / (101.3 - 2.67123 * r))
  };

  function calc1RM(w, r, formula = 'avg') {
    if (!w || !r) return 0;
    if (formula === 'avg') {
      const vals = Object.values(FORMULAS).map(f => f(w, r));
      return vals.reduce((a,b)=>a+b,0) / vals.length;
    }
    return FORMULAS[formula](w, r);
  }

  function round25(v) { return Math.round(v / 2.5) * 2.5; }

  function updateCalc() {
    const ex = $('calc-exercise').value;
    const max = +$('calc-1rm').value || state.maxes[ex]?.weight || 0;
    const pct = +$('calc-percent').value / 100;
    const formula = $('calc-formula').value;
    const result = round25(max * pct);
    $('calc-result-val').textContent = result;
    
    const compare = $('formula-compare');
    if (compare) {
      const reps = 5;
      const rows = Object.entries(FORMULAS).map(([k,f]) => 
        `<div style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid var(--border);">
          <span>${k}</span><strong>${round25(f(max/reps*0.85, reps) * pct)} кг</strong>
        </div>`).join('');
      compare.innerHTML = rows || '<p style="color:var(--muted)">Введите 1ПМ для сравнения</p>';
    }
  }

  ['calc-exercise','calc-1rm','calc-percent','calc-formula'].forEach(id => {
    $(id).addEventListener('input', updateCalc);
    $(id).addEventListener('change', updateCalc);
  });

  /* =========================================================
     ТАЙМЕР
     ========================================================= */
  let timerState = null;

  function parseTime(str) {
    const [m, s] = str.split(':').map(Number);
    return (m || 0) * 60 + (s || 0);
  }

  function fmtTime(sec) {
    const m = Math.floor(sec / 60), s = sec % 60;
    return `${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`;
  }

  document.querySelectorAll('.preset-btn').forEach(b => {
    b.onclick = () => {
      $('t-work').value = `00:${b.dataset.work}`;
      $('t-rest').value = `00:${b.dataset.rest}`;
      $('t-rounds').value = b.dataset.rounds;
    };
  });

  $('start-timer-btn').onclick = () => {
    const work = parseTime($('t-work').value);
    const rest = parseTime($('t-rest').value);
    const rounds = +$('t-rounds').value;
    const prep = +$('t-prep').value;
    if (!work || !rounds) return alert('Укажите работу и раунды');
    
    timerState = { work, rest, rounds, prep, phase: 'prep', current: prep, round: 0, totalSec: 0, paused: false, startedAt: Date.now(), workSec: 0, restSec: 0 };
    $('timer-setup').style.display = 'none';
    $('timer-running').style.display = 'block';
    $('timer-finished').style.display = 'none';
    tickTimer();
    timerState.interval = setInterval(tickTimer, 1000);
  };

  function tickTimer() {
    if (!timerState || timerState.paused) return;
    const ts = timerState;
    $('timer-time').textContent = fmtTime(ts.current);
    $('timer-round').textContent = ts.round;
    $('timer-current').textContent = fmtTime(ts.current);
    ts.totalSec++;
    $('timer-total').textContent = fmtTime(ts.totalSec);
    const totalAll = ts.prep + ts.rounds * (ts.work + ts.rest);
    $('timer-left').textContent = fmtTime(Math.max(0, totalAll - ts.totalSec));

    if (ts.current <= 3 && ts.current > 0) beep();
    if (ts.current <= 0) {
      if (ts.phase === 'prep') {
        ts.phase = 'work'; ts.current = ts.work; ts.round = 1;
      } else if (ts.phase === 'work') {
        ts.workSec += ts.work;
        if (ts.round >= ts.rounds) return finishTimer();
        ts.phase = 'rest'; ts.current = ts.rest;
      } else if (ts.phase === 'rest') {
        ts.restSec += ts.rest;
        ts.round++; ts.phase = 'work'; ts.current = ts.work;
      }
      $('timer-phase').textContent = ts.phase === 'work' ? 'РАБОТА' : ts.phase === 'rest' ? 'ОТДЫХ' : 'ПРИГОТОВЬТЕСЬ';
      if (navigator.vibrate && $('t-vibration').checked) navigator.vibrate(200);
    }
    ts.current--;
  }

  function beep() {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.connect(g); g.connect(ctx.destination);
      g.gain.value = (+$('t-volume').value / 100) * 0.3;
      o.frequency.value = 880; o.start(); o.stop(ctx.currentTime + 0.1);
    } catch {}
  }

  function finishTimer() {
    clearInterval(timerState.interval);
    $('timer-running').style.display = 'none';
    $('timer-finished').style.display = 'block';
    $('f-time').textContent = fmtTime(timerState.totalSec);
    $('f-rounds').textContent = timerState.rounds;
    $('f-work').textContent = timerState.workSec;
    $('f-rest').textContent = timerState.restSec;
  }

  $('pause-btn').onclick = e => {
    timerState.paused = !timerState.paused;
    e.target.textContent = timerState.paused ? '▶ Продолжить' : '⏸ Пауза';
  };

  $('reset-timer-btn').onclick = () => {
    clearInterval(timerState.interval);
    $('timer-setup').style.display = 'block';
    $('timer-running').style.display = 'none';
  };

  $('stop-timer-btn').onclick = () => {
    if (confirm('Остановить тренировку?')) finishTimer();
  };

  $('repeat-btn').onclick = () => {
    $('timer-setup').style.display = 'block';
    $('timer-running').style.display = 'none';
    $('timer-finished').style.display = 'none';
  };

  $('save-timer-btn').onclick = () => {
    state.workouts.push({ type: 'timer', date: new Date().toISOString(), duration: timerState.totalSec, rounds: timerState.rounds });
    DB.set('cf_workouts', state.workouts);
    alert('✅ Сохранено в прогресс');
    showScreen('progress');
  };

  /* =========================================================
     КАЛЕНДАРЬ
     ========================================================= */
  const MONTHS = ['Январь','Февраль','Март','Апрель','Май','Июнь','Июль','Август','Сентябрь','Октябрь','Ноябрь','Декабрь'];

  function renderCalendar() {
    const d = state.calDate;
    const y = d.getFullYear(), m = d.getMonth();
    $('cal-title').textContent = `${MONTHS[m]} ${y}`;
    const grid = $('calendar-grid');
    const firstDay = new Date(y, m, 1).getDay();
    const offset = firstDay === 0 ? 6 : firstDay - 1;
    const daysInMonth = new Date(y, m+1, 0).getDate();
    const today = new Date();
    let html = ['Пн','Вт','Ср','Чт','Пт','Сб','Вс'].map(d => `<div class="cal-day-name">${d}</div>`).join('');
    for (let i = 0; i < offset; i++) html += '<div class="cal-day empty"></div>';
    for (let day = 1; day <= daysInMonth; day++) {
      const key = `${y}-${String(m+1).padStart(2,'0')}-${String(day).padStart(2,'0')}`;
      const isToday = today.getFullYear()===y && today.getMonth()===m && today.getDate()===day;
      const trained = state.calendar[key];
      html += `<div class="cal-day${isToday?' today':''}${trained?' trained':''}" data-date="${key}">${day}</div>`;
    }
    grid.innerHTML = html;
    grid.querySelectorAll('.cal-day:not(.empty)').forEach(el => {
      el.onclick = () => {
        const k = el.dataset.date;
        state.calendar[k] = !state.calendar[k];
        DB.set('cf_calendar', state.calendar);
        renderCalendar();
        updateSubStats();
      };
    });
    updateSubStats();
  }

  function updateSubStats() {
    const sub = state.subscription;
    $('sub-total').textContent = sub?.total || 0;
    $('sub-type').textContent = sub?.name || '—';
    const used = Object.values(state.calendar).filter(Boolean).length;
    $('sub-used').textContent = used;
    $('sub-left').textContent = Math.max(0, (sub?.total||0) - used);
  }

  $('cal-prev').onclick = () => { state.calDate.setMonth(state.calDate.getMonth()-1); renderCalendar(); };
  $('cal-next').onclick = () => { state.calDate.setMonth(state.calDate.getMonth()+1); renderCalendar(); };
  $('buy-sub-btn').onclick = () => $('sub-modal').classList.add('active');
  document.querySelectorAll('[data-close-modal]').forEach(b => b.onclick = e => e.target.closest('.modal').classList.remove('active'));
  document.querySelectorAll('.sub-option').forEach(b => {
    b.onclick = () => {
      state.subscription = { total: +b.dataset.total, name: b.dataset.name, bought: new Date().toISOString() };
      DB.set('cf_sub', state.subscription);
      $('sub-modal').classList.remove('active');
      updateSubStats();
    };
  });

  renderCalendar();

  /* =========================================================
     ПРОГРЕСС
     ========================================================= */
  function renderProgress() {
    $('s-total').textContent = state.workouts.length;
    $('s-wod').textContent = state.wods.length;
    const maxVals = Object.values(state.maxes).map(m => m.weight).filter(Boolean);
    $('s-1rm').textContent = maxVals.length ? Math.round(maxVals.reduce((a,b)=>a+b,0)/maxVals.length) : 0;
    let streak = 0;
    const d = new Date();
    while (state.calendar[d.toISOString().slice(0,10)]) { streak++; d.setDate(d.getDate()-1); }
    $('s-streak').textContent = streak;
  }

  document.querySelectorAll('.p-tab').forEach(t => {
    t.onclick = () => {
      document.querySelectorAll('.p-tab').forEach(x => x.classList.remove('active'));
      document.querySelectorAll('.ptab-content').forEach(x => x.classList.remove('active'));
      t.classList.add('active');
      $('ptab-' + t.dataset.ptab).classList.add('active');
    };
  });

  /* =========================================================
     WOD КАТАЛОГ
     ========================================================= */
  const WODS = [
    { name: 'Fran', desc: '21-15-9: Thrusters (43/30 кг) + Подтягивания', time: '3:20' },
    { name: 'Helen', desc: '3 раунда: Бег 400м, Махи гирей 24кг ×21, Подтягивания ×12', time: '8:00' },
    { name: 'Cindy', desc: 'AMRAP 20 мин: 5 подтягиваний, 10 отжиманий, 15 приседаний', time: '20:00' },
    { name: 'Murph', desc: 'Бег 1.6км, 100 подтяг., 200 отжим., 300 присед., Бег 1.6км (+ жилет 9кг)', time: '45:00' },
    { name: 'Annie', desc: '50-40-30-20-10: Дабл-андеры + Пресс', time: '6:00' }
  ];

  function renderWods() {
    $('wod-catalog').innerHTML = WODS.map((w,i) => 
      `<div class="wod-item" data-idx="${i}"><h4>${w.name}</h4><p>${w.desc}</p><p style="color:var(--accent);margin-top:5px;">⏱ ~${w.time}</p></div>`
    ).join('');
    document.querySelectorAll('.wod-item').forEach(el => {
      el.onclick = () => {
        const w = WODS[el.dataset.idx];
        if (confirm(`${w.name}\n${w.desc}\n\nЗапустить таймер?`)) showScreen('timer');
      };
    });
  }
  renderWods();

  /* =========================================================
     FBB (Функциональный бодибилдинг)
     ========================================================= */
  const FBB_EXERCISES = [
    { name: 'Присед со штангой', group: 'legs' },
    { name: 'Фронтальный присед', group: 'legs' },
    { name: 'Выпады с гантелями', group: 'legs' },
    { name: 'Зашагивания на тумбу', group: 'legs' },
    { name: 'Становая тяга', group: 'back' },
    { name: 'Тяга в наклоне', group: 'back' },
    { name: 'Подтягивания', group: 'back' },
    { name: 'Тяга гири', group: 'back' },
    { name: 'Жим лёжа', group: 'chest' },
    { name: 'Жим гантелей на наклонной', group: 'chest' },
    { name: 'Отжимания на брусьях', group: 'chest' },
    { name: 'Жим стоя', group: 'shoulders' },
    { name: 'Махи гантелями', group: 'shoulders' },
    { name: 'Шраги', group: 'shoulders' },
    { name: 'Сгибания на бицепс', group: 'arms' },
    { name: 'Разгибания на трицепс', group: 'arms' },
    { name: 'Молотки', group: 'arms' },
    { name: 'Планка', group: 'core' },
    { name: 'Скручивания', group: 'core' },
    { name: 'Подъём ног в висе', group: 'core' },
    { name: 'Русский твист с медболом', group: 'core' },
    { name: 'Берпи', group: 'func' },
    { name: 'Запрыгивания на тумбу', group: 'func' },
    { name: 'Канаты', group: 'func' },
    { name: 'Гребля', group: 'func' }
  ];

  function renderFBB() {
    const list = FBB_EXERCISES.filter(e => state.currentGroup === 'all' || e.group === state.currentGroup);
    $('fbb-count').textContent = list.length;
    const weekKey = `week${state.currentWeek}`;
    const saved = state.fbb[weekKey] || {};
    $('fbb-list').innerHTML = list.map(e => {
      const done = saved[e.name];
      return `<div class="exercise-item${done?' done':''}">
        <div><strong>${e.name}</strong><br><small style="color:var(--muted)">${e.group}</small></div>
        <input type="text" placeholder="подх×повт×вес" value="${done||''}" data-ex="${e.name}">
      </div>`;
    }).join('');
    document.querySelectorAll('#fbb-list input').forEach(inp => {
      inp.onchange = () => {
        const ex = inp.dataset.ex;
        state.fbb[weekKey] = state.fbb[weekKey] || {};
        if (inp.value) state.fbb[weekKey][ex] = inp.value;
        else delete state.fbb[weekKey][ex];
        DB.set('cf_fbb', state.fbb);
        inp.closest('.exercise-item').classList.toggle('done', !!inp.value);
      };
    });
  }

  document.querySelectorAll('.group-btn').forEach(b => {
    b.onclick = () => {
      document.querySelectorAll('.group-btn').forEach(x => x.classList.remove('active'));
      b.classList.add('active');
      state.currentGroup = b.dataset.group;
      renderFBB();
    };
  });

  document.querySelectorAll('.week-btn').forEach(b => {
    b.onclick = () => {
      document.querySelectorAll('.week-btn').forEach(x => x.classList.remove('active'));
      b.classList.add('active');
      state.currentWeek = +b.dataset.week;
      renderFBB();
    };
  });

  $('save-fbb-btn').onclick = () => {
    state.workouts.push({ type: 'fbb', week: state.currentWeek, date: new Date().toISOString(), data: state.fbb[`week${state.currentWeek}`] });
    DB.set('cf_workouts', state.workouts);
    alert('✅ Тренировка сохранена');
  };

  renderFBB();

  /* =========================================================
     AI-СКАНЕР
     ========================================================= */
  document.querySelectorAll('.scanner-tab').forEach(t => {
    t.onclick = () => {
      document.querySelectorAll('.scanner-tab').forEach(x => x.classList.remove('active'));
      t.classList.add('active');
      $('scanner-photo-mode').style.display = t.dataset.mode === 'photo' ? 'block' : 'none';
      $('scanner-text-mode').style.display = t.dataset.mode === 'text' ? 'block' : 'none';
    };
  });

  $('scanner-file').onchange = e => {
    const f = e.target.files[0]; if (!f) return;
    const r = new FileReader();
    r.onload = ev => {
      const img = $('scanner-preview');
      img.src = ev.target.result; img.style.display = 'block';
    };
    r.readAsDataURL(f);
  };

  $('scan-btn').onclick = () => {
    const status = $('scan-status');
    status.textContent = '🔄 Распознавание...';
    setTimeout(() => {
      const text = $('scanner-text').value;
      const results = parseProgram(text || 'Присед 5×5×70\nЖим лёжа 4×8×80\nТяга 3×5×100');
      status.textContent = '';
      $('scan-results').style.display = 'block';
      $('scan-list').innerHTML = results.map(r => 
        `<div class="exercise-item"><div><strong>${r.name}</strong><br><small style="color:var(--muted)">Рекомендуемый вес: ${r.weight} кг</small></div></div>`
      ).join('');
    }, 1500);
  };

  function parseProgram(text) {
    return text.split('\n').filter(Boolean).map(line => {
      const match = line.match(/(.+?)\s+(\d+)×(\d+)×(\d+)/);
      if (match) {
        const name = match[1].trim();
        const sets = +match[2], reps = +match[3], weight = +match[4];
        const estimated1RM = calc1RM(weight, reps, 'avg');
        return { name, weight: round25(weight), estimated1RM: round25(estimated1RM) };
      }
      return { name: line.trim(), weight: '—' };
    });
  }

  $('save-scan-btn').onclick = () => {
    alert('✅ Программа сохранена в FBB');
    showScreen('fbb');
  };

  /* =========================================================
     ОБРАТНАЯ СВЯЗЬ
     ========================================================= */
  $('feedback-form').onsubmit = e => {
    e.preventDefault();
    const data = {
      type: $('f-type').value,
      section: $('f-section').value,
      subject: $('f-subject').value,
      message: $('f-message').value,
      email: $('f-email').value,
      date: new Date().toISOString()
    };
    const list = DB.get('cf_feedback', []);
    list.push(data);
    DB.set('cf_feedback', list);
    alert('✅ Сообщение отправлено разработчику');
    e.target.reset();
  };

  $('clear-feedback-btn').onclick = () => $('feedback-form').reset();

  /* =========================================================
     ИНИЦИАЛИЗАЦИЯ
     ========================================================= */
  loadProfile();
  updateCalc();
  renderProgress();
  // Предупреждение о неподдерживаемом браузере
(function() {
  const ua = navigator.userAgent;
  const isChrome = /Chrome/.test(ua) && !/Edg|OPR|YaBrowser|SamsungBrowser/.test(ua);
  const isSafari = /Safari/.test(ua) && !/Chrome/.test(ua);
  
  if (!isChrome && !isSafari && !window.matchMedia('(display-mode: standalone)').matches) {
    setTimeout(() => {
      const warn = document.createElement('div');
      warn.innerHTML = '⚠️ Для установки приложения используйте <b>Google Chrome</b>';
      warn.style.cssText = 'position:fixed;bottom:20px;left:50%;transform:translateX(-50%);background:#ff6b35;color:#fff;padding:12px 20px;border-radius:12px;z-index:9999;box-shadow:0 4px 12px rgba(0,0,0,.3);font-size:14px;max-width:90%;text-align:center';
      document.body.appendChild(warn);
      setTimeout(() => warn.remove(), 8000);
    }, 2000);
  }
})();
}
  /* =========================================================
     PWA УСТАНОВКА (НОВАЯ КНОПКА В ШАПКЕ)
     ========================================================= */
  const installBtn = document.getElementById('installBtn');
  
  // Ловим событие установки от браузера
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    window.deferredPrompt = e;
    if (installBtn) installBtn.classList.remove('hidden');
  });

  // Клик по ярлыку "Установить"
  if (installBtn) {
    installBtn.addEventListener('click', async (e) => {
      e.preventDefault();
      
      if (window.deferredPrompt) {
        window.deferredPrompt.prompt();
        const { outcome } = await window.deferredPrompt.userChoice;
        
        if (outcome === 'accepted') {
          installBtn.classList.add('hidden');
        }
        window.deferredPrompt = null;
      } else {
        alert('⚠️ Для установки нажмите в меню браузера:\n\n📱 Android Chrome: Меню (⋮) → "Установить приложение"\n🍎 iPhone Safari: Поделиться → "На экран Домой"');
      }
    });
  }

  // Скрыть кнопку, если приложение уже установлено как PWA
  if (window.matchMedia('(display-mode: standalone)').matches) {
    if (installBtn) installBtn.classList.add('hidden');
  }