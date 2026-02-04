// --- CONSTANTS & STATE ---
const YT_API = "https://www.youtube.com/iframe_api";
let player = null;
let timerInterval = null;
let isPaused = false;
let currentTask = null;
let timeLeft = 0; // seconds
let totalTime = 0; // seconds

// --- DOM ELEMENTS ---
const els = {
    // Inputs
    taskName: document.getElementById('taskName'),
    taskDuration: document.getElementById('taskDuration'),
    youtubeLink: document.getElementById('youtubeLink'),
    // Focus Controls
    btnStart: document.getElementById('btnStart'),
    btnPause: document.getElementById('btnPause'),
    btnComplete: document.getElementById('btnComplete'),
    btnAbort: document.getElementById('btnAbort'),
    // Displays
    displayTitle: document.getElementById('displayTitle'),
    displayTimer: document.getElementById('displayTimer'),
    activeDisplay: document.getElementById('activeDisplay'),
    activeControls: document.getElementById('activeControls'),
    videoLayer: document.getElementById('videoClickLayer'),
    // Overlays
    securityOverlay: document.getElementById('security-overlay'),
    // Logs
    logList: document.getElementById('logList'),
    btnExport: document.getElementById('btnExport'),
    notepadArea: document.getElementById('notepadArea'),
    // Routine
    routineList: document.getElementById('routineList'),
    routineTime: document.getElementById('routineTime'),
    routineName: document.getElementById('routineName'),
    btnAddRoutine: document.getElementById('btnAddRoutine'),
    // Navigation
    tabFocus: document.getElementById('tabFocus'),
    tabSchedule: document.getElementById('tabSchedule'),
    viewFocus: document.getElementById('viewFocus'),
    viewSchedule: document.getElementById('viewSchedule')
};

// --- TAB MANAGER ---
const TabManager = {
    init: () => {
        els.tabFocus.addEventListener('click', () => TabManager.switch('focus'));
        els.tabSchedule.addEventListener('click', () => TabManager.switch('schedule'));
    },
    switch: (tab) => {
        // Reset all
        document.querySelectorAll('.nav-tab').forEach(t => t.classList.remove('active'));
        document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));

        if (tab === 'focus') {
            els.tabFocus.classList.add('active');
            els.viewFocus.classList.add('active');
        } else if (tab === 'schedule') {
            els.tabSchedule.classList.add('active');
            els.viewSchedule.classList.add('active');
        } else if (tab === 'neural') {
            document.getElementById('tabNeural').classList.add('active');
            document.getElementById('viewNeural').classList.add('active');
        }
    },
    loadTask: (taskName) => {
        TabManager.switch('focus');
        els.taskName.value = taskName;
        els.taskName.focus();
    }
};

// --- THEME MANAGER ---
const ThemeManager = {
    init: () => {
        const savedTheme = localStorage.getItem('cyberfocus_theme') || 'green';
        ThemeManager.set(savedTheme);

        document.querySelectorAll('.theme-dot').forEach(dot => {
            dot.addEventListener('click', (e) => {
                const theme = e.target.getAttribute('data-theme');
                ThemeManager.set(theme);
            });
        });
    },
    set: (theme) => {
        document.documentElement.setAttribute('data-theme', theme);
        localStorage.setItem('cyberfocus_theme', theme);
    }
};
ThemeManager.init();

// --- ROUTINE MANAGER ---
const RoutineManager = {
    key: 'cyberfocus_routine',
    dateKey: 'cyberfocus_last_date',

    init: () => {
        els.btnAddRoutine.addEventListener('click', RoutineManager.add);
        RoutineManager.checkDailyReset();
        RoutineManager.render();
    },

    get: () => JSON.parse(localStorage.getItem(RoutineManager.key) || '[]'),

    save: (data) => {
        localStorage.setItem(RoutineManager.key, JSON.stringify(data));
        RoutineManager.render();
    },

    checkDailyReset: () => {
        const today = new Date().toDateString();
        const lastDate = localStorage.getItem(RoutineManager.dateKey);

        if (lastDate !== today) {
            // New Day: Uncheck all items
            const data = RoutineManager.get();
            const resetData = data.map(item => ({ ...item, completed: false }));
            localStorage.setItem(RoutineManager.key, JSON.stringify(resetData));
            localStorage.setItem(RoutineManager.dateKey, today);
        }
    },

    add: () => {
        const time = els.routineTime.value;
        const name = els.routineName.value.trim();
        if (!time || !name) return alert("ENTER TIME AND ACTIVITY");

        const data = RoutineManager.get();
        data.push({ id: Date.now(), time, name, completed: false });
        // Sort by time
        data.sort((a, b) => a.time.localeCompare(b.time));

        RoutineManager.save(data);
        els.routineName.value = "";
    },

    toggle: (id) => {
        const data = RoutineManager.get();
        const item = data.find(i => i.id === id);
        if (item) {
            item.completed = !item.completed;
            RoutineManager.save(data);
        }
    },

    delete: (id) => {
        if (!confirm("DELETE ENTRY?")) return;
        const data = RoutineManager.get();
        const newData = data.filter(i => i.id !== id);
        RoutineManager.save(newData);
    },

    render: () => {
        const data = RoutineManager.get();
        els.routineList.innerHTML = data.map(item => `
            <div class="routine-row ${item.completed ? 'checked' : ''}">
                <input type="checkbox" class="checkbox-cyber" 
                    ${item.completed ? 'checked' : ''} 
                    onchange="RoutineManager.toggle(${item.id})">
                <div class="routine-time">${item.time}</div>
                <div class="routine-desc" title="${item.name}">${item.name}</div>
                <div class="routine-actions">
                    <button class="btn-small" onclick="TabManager.loadTask('${item.name.replace(/'/g, "\\'")}')">LOAD</button>
                    <button class="btn-small btn-danger" onclick="RoutineManager.delete(${item.id})">X</button>
                </div>
            </div>
        `).join('');
    }
};

// --- STORAGE MANAGER (LOGS & GAMIFICATION) ---
const LogStorage = {
    save: (task) => {
        const history = JSON.parse(localStorage.getItem('cyberfocus_history') || '[]');
        history.push(task);
        localStorage.setItem('cyberfocus_history', JSON.stringify(history));

        // Trigger Updates
        RenderLog.log();
        GamificationManager.awardXP(task.duration / 60);
        AnalyticsManager.update();
    },
    get: () => JSON.parse(localStorage.getItem('cyberfocus_history') || '[]'),
};

// --- GAMIFICATION MANAGER ---
const GamificationManager = {
    key: 'cyberfocus_xp',
    ranks: [
        "SCRIPT KIDDIE", "DEBUGGER", "HACKER", "NETRUNNER",
        "CYBER PUNK", "SYSTEM ARCHITECT", "TECH PRIEST", "DIGITAL GOD"
    ],

    init: () => {
        GamificationManager.render();
    },

    getXP: () => parseInt(localStorage.getItem(GamificationManager.key) || 0),

    awardXP: (mins) => {
        const gained = Math.round(mins * 10); // 10 XP per minute
        const current = GamificationManager.getXP();
        const total = current + gained;
        localStorage.setItem(GamificationManager.key, total);
        GamificationManager.render();

        showToast(`+${gained} XP ACQUIRED`, "SYSTEM");
    },

    getLevel: (xp) => Math.floor(Math.sqrt(xp) / 10) + 1, // Sqrt curve

    render: () => {
        const xp = GamificationManager.getXP();
        const level = GamificationManager.getLevel(xp);

        // Calculate progress to next level
        const currentLevelBaseXP = 100 * Math.pow(level - 1, 2);
        const nextLevelBaseXP = 100 * Math.pow(level, 2);
        const range = nextLevelBaseXP - currentLevelBaseXP;
        const progress = xp - currentLevelBaseXP;
        const percent = Math.min(100, Math.max(0, (progress / range) * 100));

        const rankIndex = Math.min(GamificationManager.ranks.length - 1, Math.floor((level - 1) / 5));

        document.getElementById('displayRank').innerText = `${GamificationManager.ranks[rankIndex]} // LVL ${level}`;
        document.getElementById('xpFill').style.width = `${percent}%`;
        document.getElementById('xpText').innerText = `${xp} XP / ${nextLevelBaseXP} NEXT`;
    }
};

// --- AUDIO MANAGER (WEB AUDIO API) ---
const AudioManager = {
    ctx: null,
    source: null,
    gainNode: null,
    type: null,
    volume: 0.2,

    init: () => {
        // Modal Controls
        const modal = document.getElementById('audioModal');
        const btnSettings = document.getElementById('btnAudioSettings');
        if (btnSettings && modal) {
            btnSettings.addEventListener('click', () => {
                modal.classList.remove('hidden');
                modal.style.display = 'flex';
            });
            document.getElementById('btnCloseAudio').addEventListener('click', () => {
                modal.classList.add('hidden');
                modal.style.display = 'none';
            });
        }

        // Sound Controls
        const bind = (id, type, param) => {
            const el = document.getElementById(id);
            if (el) el.addEventListener('click', () => AudioManager.toggle(type, param));
        };
        bind('btnNoiseBrown', 'brown');
        bind('btnNoisePink', 'pink');
        bind('btnNoiseWhite', 'white');
        bind('btnBinaural', 'binaural', 40); // Gamma
        bind('btnRain', 'rain');
        bind('btnDrone', 'drone');
        bind('btnAlpha', 'binaural', 10); // Alpha

        // Volume
        const volSlider = document.getElementById('volumeSlider');
        if (volSlider) {
            volSlider.addEventListener('input', (e) => {
                AudioManager.volume = e.target.value / 100;
                if (AudioManager.gainNode) {
                    AudioManager.gainNode.gain.setTargetAtTime(AudioManager.volume, AudioManager.ctx.currentTime, 0.1);
                }
            });
        }
    },

    createContext: () => {
        if (!AudioManager.ctx) {
            const AudioContext = window.AudioContext || window.webkitAudioContext;
            AudioManager.ctx = new AudioContext();
        }
    },

    toggle: (type, param = null) => {
        AudioManager.createContext();
        if (AudioManager.ctx.state === 'suspended') AudioManager.ctx.resume();

        // If playing same type (and param if applicable), stop
        if (AudioManager.source || AudioManager.type) {
            AudioManager.stop();
            if (AudioManager.type === type && AudioManager.param === param) {
                AudioManager.type = null;
                AudioManager.param = null;
                return; // Just stop
            }
        }

        // Start new
        AudioManager.type = type;
        AudioManager.param = param;

        // UI Update
        document.querySelectorAll('.btn-audio').forEach(b => b.classList.remove('active'));
        const btnMap = {
            'brown': 'btnNoiseBrown', 'pink': 'btnNoisePink',
            'white': 'btnNoiseWhite', 'binaural_40': 'btnBinaural',
            'rain': 'btnRain', 'drone': 'btnDrone', 'binaural_10': 'btnAlpha'
        };

        // Construct key for map
        let key = type;
        if (type === 'binaural') key += `_${param}`;

        if (document.getElementById(btnMap[key])) {
            document.getElementById(btnMap[key]).classList.add('active');
        }

        // Master Gain
        AudioManager.gainNode = AudioManager.ctx.createGain();
        AudioManager.gainNode.gain.value = AudioManager.volume;
        AudioManager.gainNode.connect(AudioManager.ctx.destination);

        if (type === 'binaural') {
            AudioManager.playBinaural(param);
        } else if (type === 'rain') {
            AudioManager.playRain();
        } else if (type === 'drone') {
            AudioManager.playDrone();
        } else {
            AudioManager.playNoise(type);
        }
    },

    playNoise: (type) => {
        const bufferSize = 2 * AudioManager.ctx.sampleRate;
        const buffer = AudioManager.ctx.createBuffer(1, bufferSize, AudioManager.ctx.sampleRate);
        const data = buffer.getChannelData(0);

        for (let i = 0; i < bufferSize; i++) {
            const white = Math.random() * 2 - 1;
            data[i] = white;
        }

        const noise = AudioManager.ctx.createBufferSource();
        noise.buffer = buffer;
        noise.loop = true;

        // Filter based on color
        const filter = AudioManager.ctx.createBiquadFilter();
        if (type === 'brown') {
            filter.type = 'lowpass';
            filter.frequency.value = 150;
        } else if (type === 'pink') {
            filter.type = 'lowpass';
            filter.frequency.value = 1000;
            filter.Q.value = 0.5;
        } else {
            // White - no filter (or highpass slightly to remove DC)
            filter.type = 'highpass';
            filter.frequency.value = 20;
        }

        noise.connect(filter);
        filter.connect(AudioManager.gainNode);
        noise.start(0);
        AudioManager.source = noise;
    },

    playRain: () => {
        // Pink noise + specific filtering
        const bufferSize = 2 * AudioManager.ctx.sampleRate;
        const buffer = AudioManager.ctx.createBuffer(1, bufferSize, AudioManager.ctx.sampleRate);
        const data = buffer.getChannelData(0);
        let b0, b1, b2, b3, b4, b5, b6;
        b0 = b1 = b2 = b3 = b4 = b5 = b6 = 0.0;
        for (let i = 0; i < bufferSize; i++) {
            const white = Math.random() * 2 - 1;
            b0 = 0.99886 * b0 + white * 0.0555179;
            b1 = 0.99332 * b1 + white * 0.0750759;
            b2 = 0.96900 * b2 + white * 0.1538520;
            b3 = 0.86650 * b3 + white * 0.3104856;
            b4 = 0.55000 * b4 + white * 0.5329522;
            b5 = -0.7616 * b5 - white * 0.0168980;
            data[i] = b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362;
            data[i] *= 0.11;
            b6 = white * 0.115926;
        }

        const noise = AudioManager.ctx.createBufferSource();
        noise.buffer = buffer;
        noise.loop = true;

        const filter = AudioManager.ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 800;

        // Need modulation for "rain" irregularity? Keeping it simple steady rain for now
        noise.connect(filter);
        filter.connect(AudioManager.gainNode);
        noise.start(0);
        AudioManager.source = noise;
    },

    playDrone: () => {
        // Deep Space Drone: Low Saws/Sines
        const osc1 = AudioManager.ctx.createOscillator();
        const osc2 = AudioManager.ctx.createOscillator();
        const lfo = AudioManager.ctx.createOscillator();
        const lfoGain = AudioManager.ctx.createGain();

        osc1.type = 'sawtooth';
        osc1.frequency.value = 55; // A1

        osc2.type = 'sine';
        osc2.frequency.value = 110; // A2
        osc2.detune.value = 5; // slight detune

        lfo.frequency.value = 0.1; // Slow modulation
        lfoGain.gain.value = 50;

        const filter = AudioManager.ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 200;

        lfo.connect(lfoGain);
        lfoGain.connect(filter.frequency);

        osc1.connect(filter);
        osc2.connect(filter);
        filter.connect(AudioManager.gainNode);

        osc1.start(0);
        osc2.start(0);
        lfo.start(0);

        AudioManager.source = [osc1, osc2, lfo];
    },

    playBinaural: (diff) => {
        // diff Hz Beats (Gamma=40, Alpha=10)
        const baseFreq = 200;
        const oscLeft = AudioManager.ctx.createOscillator();
        const oscRight = AudioManager.ctx.createOscillator();
        const merger = AudioManager.ctx.createChannelMerger(2);

        oscLeft.type = 'sine';
        oscLeft.frequency.value = baseFreq;
        oscRight.type = 'sine';
        oscRight.frequency.value = baseFreq + diff;

        oscLeft.connect(merger, 0, 0);
        oscRight.connect(merger, 0, 1);

        merger.connect(AudioManager.gainNode);

        oscLeft.start(0);
        oscRight.start(0);

        AudioManager.source = [oscLeft, oscRight];
    },

    stop: () => {
        if (AudioManager.source) {
            if (Array.isArray(AudioManager.source)) {
                AudioManager.source.forEach(s => s.stop());
            } else {
                AudioManager.source.stop();
            }
            AudioManager.source = null;
        }
        document.querySelectorAll('.btn-audio').forEach(b => b.classList.remove('active'));
    }
};


// --- ANALYTICS MANAGER ---
const AnalyticsManager = {
    init: () => {
        document.getElementById('tabNeural').addEventListener('click', () => {
            TabManager.switch('neural');
            AnalyticsManager.update();
        });
        AnalyticsManager.update();
    },

    update: () => {
        const history = LogStorage.get();

        // 1. Total Focus Time
        const totalSecs = history.reduce((acc, t) => acc + (t.duration || 0), 0);
        const totalHrs = (totalSecs / 3600).toFixed(1);
        document.getElementById('statTotalTime').innerText = totalHrs + ' HRS';

        // 2. Weekly Activity Chart
        // Group by day (last 7 days)
        const days = [];
        const now = new Date();
        for (let i = 6; i >= 0; i--) {
            const d = new Date(now);
            d.setDate(d.getDate() - i);
            days.push(d.toDateString()); // Key
        }

        const activityMap = {};
        history.forEach(t => {
            const dStr = new Date(t.endTime).toDateString();
            activityMap[dStr] = (activityMap[dStr] || 0) + (t.duration || 0);
        });

        // Find max for scaling
        let maxVal = 1;
        days.forEach(d => {
            if (activityMap[d] > maxVal) maxVal = activityMap[d];
        });

        // Render Bars
        const barsHTML = days.map(dayKey => {
            const val = activityMap[dayKey] || 0;
            const h = (val / maxVal) * 100;
            const dayLabel = dayKey.split(' ')[0]; // "Mon"
            return `
                <div class="bar-group">
                    <div class="bar" style="height: ${h}%" title="${Math.round(val / 60)} mins"></div>
                    <div class="bar-label">${dayLabel}</div>
                </div>
            `;
        }).join('');

        document.getElementById('chartBars').innerHTML = barsHTML;

        // Streak (Simple check: consecutive days ending today)
        // ... (omitted for brevity, can add if needed)
    }
};

const RenderLog = {
    log: () => {
        const history = LogStorage.get();
        const recent = history.slice(-10).reverse();
        els.logList.innerHTML = recent.map(task => `
            <li class="task-item completed">
                <span>
                    <span class="tag-badge tag-${task.tag || 'OTHER'}">${task.tag || 'OTHER'}</span>
                    ${task.name}
                </span>
                <span>${task.video ? 'VIDEO' : Math.round(task.duration / 60) + 'm'}</span>
            </li>
        `).join('');
    }
};

// --- YOUTUBE MANAGER ---
// Load API
const tag = document.createElement('script');
tag.src = YT_API;
const firstScriptTag = document.getElementsByTagName('script')[0];
firstScriptTag.parentNode.insertBefore(tag, firstScriptTag);

window.onYouTubeIframeAPIReady = function () {
    console.log("CYBERFOCUS: YT API READY");
};

function extractVideoID(url) {
    const regExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|&v=)([^#&?]*).*/;
    const match = url.match(regExp);
    return (match && match[2].length === 11) ? match[2] : null;
}

// --- FOCUS LOGIC ---

function startTask() {
    const name = els.taskName.value.trim() || "UNNAMED_TASK";
    const durationMins = parseInt(els.taskDuration.value) || 0;
    const ytUrl = els.youtubeLink.value.trim();
    const tag = document.getElementById('taskTag').value; // Get Tag
    const videoId = ytUrl ? extractVideoID(ytUrl) : null;

    if (!videoId && durationMins <= 0) {
        alert("ERROR: INPUT DURATION OR VALID VIDEO URL");
        return;
    }

    if (videoId && (typeof YT === 'undefined' || !YT.Player)) {
        alert("SYSTEM INITIALIZING... PLEASE WAIT 2 SECONDS");
        return;
    }

    // Check Pomodoro
    const pomoCheck = document.getElementById('checkPomodoro');
    isPomodoro = pomoCheck && pomoCheck.checked;

    if (isPomodoro && !videoId) {
        durationMins = 25;
        pomoCycle = 'FOCUS';
        document.getElementById('taskDuration').value = 25; // Visual feedback
    }

    // Setup State
    currentTask = {
        name,
        duration: durationMins * 60,
        video: videoId,
        tag: tag,
        subTasks: [], // Init subtasks
        startTime: new Date().toISOString()
    };

    // UI Updates
    els.displayTitle.innerHTML = `${currentTask.name} <span class="tag-badge tag-${currentTask.tag}">${currentTask.tag}</span>`;
    els.activeControls.classList.remove('hidden');
    els.btnComplete.disabled = true;
    els.btnStart.disabled = true;

    // Show Subtasks
    document.getElementById('subTaskContainer').classList.remove('hidden');
    renderSubTasks();

    // ...


    // Fullscreen attempt (Zen mode auto-trigger optional, but we stick to manual for now unless user asked)
    // ...
    if (document.body.classList.contains('zen-mode')) {
        // Already zen
    }

    // ...
    if (videoId) {
        els.displayTimer.classList.add('hidden');
        els.activeDisplay.classList.add('playing'); // Auto-hide initially for video
        initVideo(videoId);
    } else {
        els.activeDisplay.classList.remove('playing');
        if (player) {
            player.destroy();
            player = null;
        }
        els.displayTimer.classList.remove('hidden');
        startTimer();
    }
}

// ... (Existing Functions) ...

// --- SUBTASK MANAGER ---
function renderSubTasks() {
    const list = document.getElementById('activeSubTasks');
    list.innerHTML = currentTask.subTasks.map((st, i) => `
        <li style="display: flex; align-items: center; gap: 10px; margin-bottom: 5px; padding: 5px; border-bottom: 1px solid var(--glass-border);">
            <input type="checkbox" class="checkbox-cyber" ${st.done ? 'checked' : ''} onchange="toggleSubTask(${i})">
            <span style="flex: 1; text-decoration: ${st.done ? 'line-through' : 'none'}; color: ${st.done ? 'var(--dim-text)' : 'var(--text-color)'}">${st.text}</span>
            <button class="btn-small btn-danger" onclick="deleteSubTask(${i})" style="padding: 2px 5px;">x</button>
        </li>
    `).join('');
}

function addSubTask() {
    const input = document.getElementById('subTaskInput');
    const text = input.value.trim();
    if (text) {
        currentTask.subTasks.push({ text, done: false });
        input.value = '';
        renderSubTasks();
    }
}

function toggleSubTask(index) {
    currentTask.subTasks[index].done = !currentTask.subTasks[index].done;
    renderSubTasks();
}

function deleteSubTask(index) {
    currentTask.subTasks.splice(index, 1);
    renderSubTasks();
}

// Bind Subtask Button
document.getElementById('btnAddSubTask').addEventListener('click', addSubTask);
document.getElementById('subTaskInput').addEventListener('keypress', (e) => {
    if (e.key === 'Enter') addSubTask();
});

// --- ZEN MODE MANAGER ---
const ZenManager = {
    active: false,
    init: () => {
        document.getElementById('btnZenMode').addEventListener('click', ZenManager.toggle);

        document.addEventListener('keydown', (e) => {
            if (e.key === 'z' && !document.querySelector('input:focus') && !document.querySelector('textarea:focus')) {
                ZenManager.toggle();
            }
            if (e.key === 'Escape' && ZenManager.active) {
                ZenManager.toggle();
            }
        });
    },
    toggle: () => {
        ZenManager.active = !ZenManager.active;
        if (ZenManager.active) {
            document.body.classList.add('zen-mode');
            // Try full screen
            try { document.documentElement.requestFullscreen(); } catch (e) { }
        } else {
            document.body.classList.remove('zen-mode');
            try { document.exitFullscreen(); } catch (e) { }
        }
    }
};

// --- DATA BACKUP MANAGER ---
const BackupManager = {
    init: () => {
        document.getElementById('btnBackupExport').addEventListener('click', BackupManager.export);
        document.getElementById('btnBackupImport').addEventListener('click', () => document.getElementById('fileInputImport').click());
        document.getElementById('fileInputImport').addEventListener('change', BackupManager.import);
    },
    export: () => {
        const data = {
            history: LogStorage.get(),
            routine: RoutineManager.get(),
            notes: localStorage.getItem(NotepadManager.key),
            xp: GamificationManager.getXP(),
            date: new Date().toISOString()
        };
        const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `cyberfocus_backup_${new Date().toISOString().slice(0, 10)}.json`;
        a.click();
    },
    import: (e) => {
        const file = e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (event) => {
            try {
                const data = JSON.parse(event.target.result);
                if (confirm("OVERWRITE CURRENT DATA WITH BACKUP?")) {
                    localStorage.setItem('cyberfocus_history', JSON.stringify(data.history || []));
                    localStorage.setItem(RoutineManager.key, JSON.stringify(data.routine || []));
                    localStorage.setItem(NotepadManager.key, data.notes || "");
                    localStorage.setItem(GamificationManager.key, data.xp || 0);
                    alert("SYSTEM RESTORED. RELOADING...");
                    location.reload();
                }
            } catch (err) {
                alert("CORRUPT DATA ARCHIVE");
            }
        };
        reader.readAsText(file);
    }
};

// --- INIT ---
// ... existing listeners ...
// Update Analytics for Pie Chart
AnalyticsManager.update = function () {
    const history = LogStorage.get();

    // 1. Total Focus Time
    const totalSecs = history.reduce((acc, t) => acc + (t.duration || 0), 0);
    const totalHrs = (totalSecs / 3600).toFixed(1);
    document.getElementById('statTotalTime').innerText = totalHrs + ' HRS';

    // 2. Weekly Activity Chart
    const days = [];
    const now = new Date();
    for (let i = 6; i >= 0; i--) {
        const d = new Date(now);
        d.setDate(d.getDate() - i);
        days.push(d.toDateString());
    }

    const activityMap = {};
    history.forEach(t => {
        const dStr = new Date(t.endTime).toDateString();
        activityMap[dStr] = (activityMap[dStr] || 0) + (t.duration || 0);
    });

    let maxVal = 1;
    days.forEach(d => {
        if (activityMap[d] > maxVal) maxVal = activityMap[d];
    });

    const barsHTML = days.map(dayKey => {
        const val = activityMap[dayKey] || 0;
        const h = (val / maxVal) * 100;
        const dayLabel = dayKey.split(' ')[0];
        return `
            <div class="bar-group">
                <div class="bar" style="height: ${h}%" title="${Math.round(val / 60)} mins"></div>
                <div class="bar-label">${dayLabel}</div>
            </div>
        `;
    }).join('');

    document.getElementById('chartBars').innerHTML = barsHTML;

    // 3. PIE CHART (TAG MATRIX)
    const tagMap = { 'CODING': 0, 'STUDY': 0, 'DESIGN': 0, 'OTHER': 0 };
    let totalTags = 0;
    history.forEach(t => {
        const tag = t.tag || 'OTHER';
        tagMap[tag] = (tagMap[tag] || 0) + 1;
        totalTags++;
    });

    if (totalTags === 0) return;

    // Colors: Coding(Blue), Study(Red), Design(Purple), Other(White)
    const colors = { 'CODING': '#00e5ff', 'STUDY': '#ff003c', 'DESIGN': '#d600ff', 'OTHER': '#444' };

    let conicStr = '';
    let currentDeg = 0;

    for (const [tag, count] of Object.entries(tagMap)) {
        if (count === 0) continue;
        const deg = (count / totalTags) * 360;
        conicStr += `${colors[tag]} ${currentDeg}deg ${currentDeg + deg}deg, `;
        currentDeg += deg;
    }
    conicStr = conicStr.slice(0, -2); // remove last comma

    document.getElementById('pieChart').style.background = `conic-gradient(${conicStr})`;
};


els.btnStart.addEventListener('click', startTask);
// ...
// Add new Inits
ZenManager.init();
BackupManager.init();

function initVideo(videoId) {
    if (player) {
        player.loadVideoById(videoId);
    } else {
        player = new YT.Player('player', {
            height: '100%',
            width: '100%',
            videoId: videoId,
            playerVars: {
                'playsinline': 1,
                'controls': 0,
                'disablekb': 1,
                'rel': 0
            },
            events: {
                'onReady': (e) => e.target.playVideo(),
                'onStateChange': onPlayerStateChange
            }
        });
    }
}

function onPlayerStateChange(event) {
    if (event.data == YT.PlayerState.ENDED) {
        completeTaskReady();
    }
}

// --- POMODORO STATE ---
let isPomodoro = false;
let pomoCycle = 'FOCUS'; // FOCUS, BREAK

function startTimer() {
    clearInterval(timerInterval);
    timerInterval = setInterval(() => {
        if (!isPaused) {
            timeLeft--;
            updateDisplay();

            if (timeLeft <= 0) {
                clearInterval(timerInterval);
                if (isPomodoro) {
                    handlePomodoroCycle();
                } else {
                    completeTaskReady();
                }
            }
        }
    }, 1000);
}

function handlePomodoroCycle() {
    // Play sound
    const audio = new Audio('https://actions.google.com/sounds/v1/alarms/beep_short.ogg');
    audio.play();

    if (pomoCycle === 'FOCUS') {
        // Switch to Break
        pomoCycle = 'BREAK';
        timeLeft = 5 * 60; // 5 mins
        totalTime = 5 * 60;
        els.displayTitle.innerText = "Protocol: RECHARGE (5m)";
        els.activeDisplay.classList.add('warning'); // Visual cue
        startTimer();
    } else {
        // Switch back to Focus
        pomoCycle = 'FOCUS';
        timeLeft = 25 * 60; // 25 mins
        totalTime = 25 * 60;
        els.displayTitle.innerText = "Protocol: FOCUS (25m)";
        els.activeDisplay.classList.remove('warning');
        startTimer();
    }
}

function updateDisplay() {
    const m = Math.floor(timeLeft / 60).toString().padStart(2, '0');
    const s = (timeLeft % 60).toString().padStart(2, '0');
    els.displayTimer.innerText = `${m}:${s}`;
    document.title = `${m}:${s} | CYBERFOCUS`;

    // Visual Progress
    if (totalTime > 0) {
        const percent = timeLeft / totalTime;
        if (percent < 0.2) {
            els.activeDisplay.classList.add('warning');
            els.displayTimer.style.color = "var(--neon-red)";
        } else {
            // Only remove warning if not in BREAK cycle (which force adds it)
            if (pomoCycle !== 'BREAK') {
                els.activeDisplay.classList.remove('warning');
                els.displayTimer.style.color = "var(--neon-main)";
            }
        }
    }
}



function togglePause(forced = false) {
    if (!currentTask) return;

    if (isPaused && !forced) {
        if (!document.fullscreenElement) { // Corrected: If NOT fullscreen, show overlay
            showOverlay("FULLSCREEN REQUIRED", "CANNOT RESUME WITHOUT FULLSCREEN");
            return;
        }
        isPaused = false;
        els.btnPause.innerText = "PAUSE [SPACE]";
        els.displayTitle.innerHTML = `${currentTask.name} <span class="tag-badge tag-${currentTask.tag}">${currentTask.tag}</span>`;
        if (currentTask.video) els.activeDisplay.classList.add('playing'); // Hide text
        if (player && player.playVideo) player.playVideo();

    } else if (!isPaused) {
        isPaused = true;
        els.btnPause.innerText = "RESUME [SPACE]";
        els.displayTitle.innerText = "PAUSED - TAKE A BREAK";
        els.activeDisplay.classList.remove('playing'); // Show text
        if (player && player.pauseVideo) player.pauseVideo();
    }
}

function completeTaskReady() {
    els.btnComplete.disabled = false;
    els.displayTimer.innerText = "OBJECTIVE MET";
    els.activeDisplay.style.borderColor = "var(--neon-main)";
    els.btnComplete.style.boxShadow = "0 0 20px #fff";

    // Play completion sound
    const audio = new Audio('https://actions.google.com/sounds/v1/science_fiction/scifi_laser_gun.ogg');
    audio.play();
}

function finishTask() {
    if (!currentTask) return;
    const completed = {
        ...currentTask,
        endTime: new Date().toISOString()
    };
    LogStorage.save(completed);
    resetApp();
}

function abortTask() {
    if (confirm("ABORT MISSION? PROGRESS WILL BE LOST.")) {
        resetApp();
    }
}

function resetApp() {
    clearInterval(timerInterval);
    if (player) {
        player.stopVideo();
        player.destroy();
        player = null;
        const newDiv = document.createElement('div');
        newDiv.id = 'player';
        newDiv.className = 'active-task-display video-container';
        els.activeDisplay.insertBefore(newDiv, els.videoLayer);
    }

    try {
        document.exitFullscreen();
    } catch (e) { }

    currentTask = null;
    isPaused = false;

    els.taskName.value = "";
    els.taskDuration.value = "";
    els.youtubeLink.value = "";
    els.displayTitle.innerText = "SYSTEM_IDLE";
    els.displayTimer.innerText = "00:00";
    els.displayTimer.classList.remove('hidden');
    els.displayTimer.style.color = "var(--neon-green)";
    els.activeDisplay.classList.remove('warning');
    els.activeControls.classList.add('hidden');
    els.btnStart.disabled = false;
    els.btnComplete.disabled = true;
    els.btnComplete.style.boxShadow = "none";
    els.btnPause.innerText = "PAUSE [SPACE]";
    els.activeDisplay.classList.remove('playing'); // Ensure 'playing' class is removed on reset
}

function exportLog() {
    const history = LogStorage.get();
    if (history.length === 0) {
        alert("NO DATA TO EXPORT");
        return;
    }

    let txt = "CYBERFOCUS DAILY LOG\n====================\n\n";
    history.forEach(t => {
        txt += `[${new Date(t.endTime).toLocaleTimeString()}] ${t.name} - ${t.video ? 'Watched Video' : Math.round(t.duration / 60) + ' min'}\n`;
    });

    const blob = new Blob([txt], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cyberfocus_log_${new Date().toISOString().slice(0, 10)}.txt`;
    a.click();
}

// --- CHEAT DETECTION & OVERALYS ---

function showOverlay(title, subtitle) {
    const ol = els.securityOverlay;
    ol.querySelector('.alert-big').innerText = title;
    ol.querySelector('p').innerText = subtitle;

    let btn = ol.querySelector('#btnResolve');
    if (!btn) {
        btn = document.createElement('button');
        btn.id = 'btnResolve';
        btn.innerText = "RESUME FOCUS [ENTER]";
        btn.style.marginTop = "20px";
        btn.onclick = requestFullscreenAndResume;
        ol.appendChild(btn);
    }
    ol.classList.remove('hidden');
}

function hideOverlay() {
    els.securityOverlay.classList.add('hidden');
}

function requestFullscreenAndResume() {
    try {
        document.documentElement.requestFullscreen().then(() => {
            hideOverlay();
            if (isPaused) togglePause();
        }).catch(e => {
            hideOverlay();
            if (isPaused) togglePause();
        });
    } catch (e) {
        hideOverlay();
    }
}

document.addEventListener('visibilitychange', () => {
    if (currentTask && document.hidden) {
        if (!isPaused) togglePause(true);
        showOverlay("FOCUS LOST", "TAB SWITCH DETECTED");
    }
});

document.addEventListener('fullscreenchange', () => {
    if (currentTask && !document.fullscreenElement) {
        if (!isPaused) togglePause(true);
        showOverlay("FOCUS BROKEN", "FULLSCREEN REQUIRED TO PROCEED");
    } else if (currentTask && document.fullscreenElement) {
        hideOverlay();
    }
});

window.onbeforeunload = (e) => {
    if (currentTask) {
        e.preventDefault();
        e.returnValue = '';
    }
};

document.addEventListener('keydown', (e) => {
    if (e.code === 'Space') {
        if (currentTask && document.activeElement.tagName !== 'INPUT') { // Don't pause if typing in input
            e.preventDefault();
            togglePause();
        }
    }
    if (e.code === 'Enter') {
        if (!currentTask && document.activeElement !== els.btnStart) {
            // If in Routine Tab, maybe add routine?
            if (els.tabSchedule.classList.contains('active')) {
                // Optional: shortcut for adding routine
            } else {
                startTask();
            }
        } else if (currentTask && !els.securityOverlay.classList.contains('hidden')) {
            requestFullscreenAndResume();
        }
    }
});

// --- NOTEPAD MANAGER (FILE SYSTEM) ---
const NotepadManager = {
    key: 'cyberfocus_notes',
    dirHandle: null,

    init: () => {
        const saved = localStorage.getItem(NotepadManager.key) || "";
        els.notepadArea.value = saved;

        // Auto-save on input
        els.notepadArea.addEventListener('input', () => {
            localStorage.setItem(NotepadManager.key, els.notepadArea.value);
        });

        // Manual buttons
        document.getElementById('btnSaveNotes').innerText = "SAVE TO DISK";
        document.getElementById('btnSaveNotes').addEventListener('click', NotepadManager.saveToDisk);

        // "Download" button repurposed to "Set Folder" if using FS API, but let's keep it simple
        const btnDL = document.getElementById('btnDownloadNotes');
        btnDL.innerText = "SET NOTES FOLDER";
        btnDL.addEventListener('click', NotepadManager.setFolder);
    },

    setFolder: async () => {
        try {
            NotepadManager.dirHandle = await window.showDirectoryPicker();
            showToast("DIRECTORY LINKED", "NOTES WILL SAVE HERE");
        } catch (e) {
            console.error(e); // Cancelled
        }
    },

    saveToDisk: async () => {
        const content = els.notepadArea.value;
        const taskName = currentTask ? currentTask.name : "MISSION_NOTES";
        const sanitizedName = taskName.replace(/[^a-z0-9]/gi, '_').toLowerCase();

        let fileContent = content;
        // Append Context if active task
        if (currentTask) {
            const header = `MISSION: ${currentTask.name}\nLINK: ${currentTask.video ? `https://youtu.be/${currentTask.video}` : 'N/A'}\nTAG: ${currentTask.tag}\nTIME: ${new Date().toLocaleString()}\n----------------------------------------\n`;
            fileContent = header + content;
        }

        try {
            if (NotepadManager.dirHandle) {
                // Save to linked folder
                const fileHandle = await NotepadManager.dirHandle.getFileHandle(`${sanitizedName}_${Date.now()}.txt`, { create: true });
                const writable = await fileHandle.createWritable();
                await writable.write(fileContent);
                await writable.close();
                showToast("NOTE ARCHIVED", "SAVED TO NOTES FOLDER");
            } else {
                // Fallback to Save File Picker
                const options = {
                    suggestedName: `${sanitizedName}.txt`,
                    types: [{ description: 'Text File', accept: { 'text/plain': ['.txt'] } }],
                };
                const handle = await window.showSaveFilePicker(options);
                const writable = await handle.createWritable();
                await writable.write(fileContent);
                await writable.close();
                showToast("NOTE SAVED", "FILE WRITTEN");
            }
        } catch (e) {
            // Fallback to Blob
            const blob = new Blob([fileContent], { type: 'text/plain' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `${sanitizedName}.txt`;
            a.click();
        }
    }
};

// --- TOAST NOTIFICATION ---
function showToast(title, subtitle) {
    // Re-use security overlay? No, create ephemeral toast
    let toast = document.getElementById('cyberToast');
    if (!toast) {
        toast = document.createElement('div');
        toast.id = 'cyberToast';
        toast.style.position = 'fixed';
        toast.style.bottom = '20px';
        toast.style.right = '20px';
        toast.style.background = '#000';
        toast.style.border = '1px solid var(--neon-green)';
        toast.style.padding = '15px';
        toast.style.zIndex = '10000';
        toast.style.transition = 'opacity 0.5s';
        toast.innerHTML = `
            <div style="color:var(--neon-green); font-weight:bold; margin-bottom:5px" id="toastTitle"></div>
            <div style="color:var(--dim-text); font-size:0.8rem" id="toastSub"></div>
        `;
        document.body.appendChild(toast);
    }

    toast.querySelector('#toastTitle').innerText = title;
    toast.querySelector('#toastSub').innerText = subtitle;
    toast.style.opacity = '1';

    setTimeout(() => {
        toast.style.opacity = '0';
    }, 3000);
}

// --- INIT ---
els.btnStart.addEventListener('click', startTask);
els.btnPause.addEventListener('click', () => togglePause());
els.btnExport.addEventListener('click', exportLog);

TabManager.init();
RoutineManager.init();
GamificationManager.init();
AudioManager.init();
AnalyticsManager.init();
NotepadManager.init();
RenderLog.log();
