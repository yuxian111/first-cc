// ===== 番茄钟核心逻辑 =====

// 常量定义
const WORK_DURATION = 25 * 60;       // 25分钟
const SHORT_BREAK_DURATION = 5 * 60;  // 5分钟
const LONG_BREAK_DURATION = 15 * 60;  // 15分钟
const POMODOROS_PER_CYCLE = 4;        // 每4个番茄一次长休息
const RING_CIRCUMFERENCE = 2 * Math.PI * 85; // 圆环周长 ≈ 534.07

// 状态
const state = {
  mode: 'work',              // 'work' | 'shortBreak' | 'longBreak'
  timeLeft: WORK_DURATION,
  totalDuration: WORK_DURATION,
  isRunning: false,
  pomodorosCompleted: 0,     // 今日完成的番茄数
  currentPomodoroInCycle: 0, // 当前周期内的番茄数 (0-3)
  alwaysOnTop: false,
  timerInterval: null,
};

// DOM 元素
const elements = {
  timerDisplay: document.getElementById('timer-display'),
  ringProgress: document.getElementById('ring-progress'),
  modeLabel: document.getElementById('mode-label'),
  btnStartPause: document.getElementById('btn-start-pause'),
  btnReset: document.getElementById('btn-reset'),
  countDisplay: document.getElementById('count-display'),
  checkboxOnTop: document.getElementById('checkbox-ontop'),
  btnMinimize: document.getElementById('btn-minimize'),
  btnClose: document.getElementById('btn-close'),
};

// ===== 音频系统（Web Audio API） =====
let audioCtx = null;

function getAudioContext() {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }
  return audioCtx;
}

function playBeep(frequency = 880, duration = 200, type = 'sine') {
  try {
    const ctx = getAudioContext();
    const oscillator = ctx.createOscillator();
    const gainNode = ctx.createGain();

    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, ctx.currentTime);

    gainNode.gain.setValueAtTime(0.3, ctx.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + duration / 1000);

    oscillator.connect(gainNode);
    gainNode.connect(ctx.destination);

    oscillator.start(ctx.currentTime);
    oscillator.stop(ctx.currentTime + duration / 1000);
  } catch (e) {
    // 静默处理音频错误
  }
}

function playNotificationSound() {
  // 播放三段上升音调作为提醒
  playBeep(660, 150, 'sine');
  setTimeout(() => playBeep(880, 150, 'sine'), 150);
  setTimeout(() => playBeep(1100, 250, 'sine'), 300);
}

function playClickSound() {
  playBeep(600, 60, 'square');
}

// ===== 计时器逻辑 =====
function startTimer() {
  if (state.isRunning) return;

  state.isRunning = true;
  updateStartPauseButton();

  state.timerInterval = setInterval(() => {
    state.timeLeft--;

    if (state.timeLeft <= 0) {
      handleSessionEnd();
    }

    updateDisplay();
  }, 1000);
}

function pauseTimer() {
  if (!state.isRunning) return;

  state.isRunning = false;
  if (state.timerInterval) {
    clearInterval(state.timerInterval);
    state.timerInterval = null;
  }
  updateStartPauseButton();
}

function resetTimer() {
  pauseTimer();
  state.timeLeft = state.totalDuration;
  updateDisplay();
}

function handleSessionEnd() {
  pauseTimer();
  playNotificationSound();

  if (state.mode === 'work') {
    // 完成一个番茄
    state.pomodorosCompleted++;
    state.currentPomodoroInCycle++;
    updatePomodoroCount();

    if (state.currentPomodoroInCycle >= POMODOROS_PER_CYCLE) {
      // 进入长休息
      state.currentPomodoroInCycle = 0;
      switchMode('longBreak');
    } else {
      // 进入短休息
      switchMode('shortBreak');
    }

    // 发送通知
    window.electronAPI.showNotification(
      '🍅 番茄完成！',
      `太棒了！已完成 ${state.pomodorosCompleted} 个番茄。休息一下吧～`
    );
  } else {
    // 休息结束，开始新的工作时间
    switchMode('work');
    window.electronAPI.showNotification(
      '⏰ 休息结束',
      '休息时间到，开始新的番茄吧！'
    );
  }

  // 自动开始下一阶段
  startTimer();
}

function switchMode(newMode) {
  state.mode = newMode;

  switch (newMode) {
    case 'work':
      state.totalDuration = WORK_DURATION;
      break;
    case 'shortBreak':
      state.totalDuration = SHORT_BREAK_DURATION;
      break;
    case 'longBreak':
      state.totalDuration = LONG_BREAK_DURATION;
      break;
  }

  state.timeLeft = state.totalDuration;
  updateModeLabel();
  updateRingColor();
  updateDisplay();
  updateTrayTooltip();
}

// ===== UI 更新 =====
function updateDisplay() {
  // 更新时间文字
  const minutes = Math.floor(state.timeLeft / 60);
  const seconds = state.timeLeft % 60;
  elements.timerDisplay.textContent =
    `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;

  // 紧急状态（最后60秒）
  if (state.timeLeft <= 60 && state.timeLeft > 0 && state.mode === 'work') {
    elements.timerDisplay.classList.add('urgent');
  } else {
    elements.timerDisplay.classList.remove('urgent');
  }

  // 更新进度环
  const progress = state.timeLeft / state.totalDuration;
  const offset = RING_CIRCUMFERENCE * (1 - progress);
  elements.ringProgress.setAttribute('stroke-dashoffset', offset);

  // 更新托盘提示
  updateTrayTooltip();
}

function updateModeLabel() {
  elements.modeLabel.classList.remove('active', 'break-active');

  switch (state.mode) {
    case 'work':
      elements.modeLabel.textContent = '工作时间';
      elements.modeLabel.classList.add('active');
      break;
    case 'shortBreak':
      elements.modeLabel.textContent = '☕ 短休息';
      elements.modeLabel.classList.add('break-active');
      break;
    case 'longBreak':
      elements.modeLabel.textContent = '🎉 长休息';
      elements.modeLabel.classList.add('break-active');
      break;
  }
}

function updateRingColor() {
  if (state.mode === 'work') {
    elements.ringProgress.classList.remove('break-mode');
  } else {
    elements.ringProgress.classList.add('break-mode');
  }
}

function updateStartPauseButton() {
  const btn = elements.btnStartPause;
  if (state.isRunning) {
    btn.innerHTML = '<span class="btn-icon">⏸</span><span>暂停</span>';
    btn.classList.add('pause-mode');
  } else {
    btn.innerHTML = '<span class="btn-icon">▶</span><span>开始</span>';
    btn.classList.remove('pause-mode');
  }
}

function updatePomodoroCount() {
  elements.countDisplay.textContent = state.pomodorosCompleted;
  // 添加动画效果
  elements.countDisplay.classList.remove('pulse');
  void elements.countDisplay.offsetWidth; // 强制回流
  elements.countDisplay.classList.add('pulse');

  // 保存到 localStorage
  saveTodayCount();
}

function updateTrayTooltip() {
  const minutes = Math.floor(state.timeLeft / 60);
  const seconds = state.timeLeft % 60;
  const time = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;

  const modeText = state.mode === 'work' ? '工作中' :
    state.mode === 'shortBreak' ? '短休息' : '长休息';

  const status = state.isRunning ? '▶' : '⏸';

  window.electronAPI.updateTrayTooltip(`番茄钟 - ${modeText} ${status} ${time}`);
}

// ===== 今日计数持久化 =====
function getTodayKey() {
  const now = new Date();
  return `pomodoro-${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
}

function saveTodayCount() {
  localStorage.setItem(getTodayKey(), state.pomodorosCompleted);
}

function loadTodayCount() {
  const saved = localStorage.getItem(getTodayKey());
  if (saved !== null) {
    state.pomodorosCompleted = parseInt(saved, 10);
  }
  elements.countDisplay.textContent = state.pomodorosCompleted;
}

// ===== 事件处理 =====
elements.btnStartPause.addEventListener('click', () => {
  playClickSound();
  if (state.isRunning) {
    pauseTimer();
  } else {
    startTimer();
  }
});

elements.btnReset.addEventListener('click', () => {
  playClickSound();
  resetTimer();
});

elements.checkboxOnTop.addEventListener('change', (e) => {
  state.alwaysOnTop = e.target.checked;
  window.electronAPI.toggleAlwaysOnTop(state.alwaysOnTop);
});

// 窗口控制
elements.btnMinimize.addEventListener('click', () => {
  window.electronAPI.minimizeWindow();
});

elements.btnClose.addEventListener('click', () => {
  window.electronAPI.closeWindow();
});

// 托盘重置
window.electronAPI.onResetTimer(() => {
  pauseTimer();
  state.mode = 'work';
  state.totalDuration = WORK_DURATION;
  state.timeLeft = WORK_DURATION;
  state.currentPomodoroInCycle = 0;
  updateModeLabel();
  updateRingColor();
  updateDisplay();
});

// 键盘快捷键
document.addEventListener('keydown', (e) => {
  switch (e.code) {
    case 'Space':
      e.preventDefault();
      if (state.isRunning) {
        pauseTimer();
      } else {
        startTimer();
      }
      break;
    case 'KeyR':
      if (!e.ctrlKey && !e.metaKey) {
        resetTimer();
      }
      break;
    case 'Escape':
      window.electronAPI.minimizeWindow();
      break;
  }
});

// ===== 初始化 =====
function init() {
  // 设置 SVG 圆环
  elements.ringProgress.setAttribute('stroke-dasharray', RING_CIRCUMFERENCE);
  elements.ringProgress.setAttribute('stroke-dashoffset', '0');

  // 加载今日计数
  loadTodayCount();

  // 初始显示
  updateModeLabel();
  updateDisplay();
  updateStartPauseButton();
  updateTrayTooltip();
}

init();
