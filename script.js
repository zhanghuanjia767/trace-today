const STORAGE_KEY = "trace-today-v2";
const LEGACY_STORAGE_KEY = "trace-today-v1";

registerServiceWorker();

const state = loadState();

const taskForm = document.getElementById("taskForm");
const taskInput = document.getElementById("taskInput");
const taskList = document.getElementById("taskList");
const growthSummary = document.getElementById("growthSummary");
const growthTraceList = document.getElementById("growthTraceList");
const focusMinutesRing = document.getElementById("focusMinutesRing");
const focusSegmentsRing = document.getElementById("focusSegmentsRing");
const focusRingMinutes = document.getElementById("focusRingMinutes");
const focusRingSegments = document.getElementById("focusRingSegments");
const focusOverviewList = document.getElementById("focusOverviewList");
const completedCount = document.getElementById("completedCount");
const focusMinutesTotal = document.getElementById("focusMinutesTotal");
const averageMood = document.getElementById("averageMood");
const subtaskProgress = document.getElementById("subtaskProgress");
const todayLabel = document.getElementById("todayLabel");
const activeFocusCard = document.getElementById("activeFocusCard");
const seedDemo = document.getElementById("seedDemo");

const focusDialog = document.getElementById("focusDialog");
const focusForm = document.getElementById("focusForm");
const focusTaskTitle = document.getElementById("focusTaskTitle");
const focusTargetHint = document.getElementById("focusTargetHint");
const focusMinutes = document.getElementById("focusMinutes");
const cancelFocus = document.getElementById("cancelFocus");

const focusReviewDialog = document.getElementById("focusReviewDialog");
const focusReviewForm = document.getElementById("focusReviewForm");
const focusReviewTitle = document.getElementById("focusReviewTitle");
const focusReviewDuration = document.getElementById("focusReviewDuration");
const cancelFocusReview = document.getElementById("cancelFocusReview");

const reflectionDialog = document.getElementById("reflectionDialog");
const reflectionForm = document.getElementById("reflectionForm");
const dialogTaskTitle = document.getElementById("dialogTaskTitle");
const detailToggle = document.getElementById("detailToggle");
const detailField = document.getElementById("detailField");
const detailInput = document.getElementById("detailInput");
const cancelReflection = document.getElementById("cancelReflection");
const focusMode = document.getElementById("focusMode");
const focusModeTitle = document.getElementById("focusModeTitle");
const focusModeClock = document.getElementById("focusModeClock");
const focusModePlan = document.getElementById("focusModePlan");
const focusModeEnd = document.getElementById("focusModeEnd");
const focusModeExit = document.getElementById("focusModeExit");
const ambientToggle = document.getElementById("ambientToggle");
const growthView = document.getElementById("growthView");
const todayView = document.getElementById("todayView");
const growthViewButton = document.getElementById("growthViewButton");
const todayViewButton = document.getElementById("todayViewButton");
const goTodayFromGrowth = document.getElementById("goTodayFromGrowth");

let pendingFocusId = null;
let reviewingFocusId = null;
let pendingCompletionId = null;
let audioContext = null;
let ambientNodes = null;
let expandedTaskId = null;

todayLabel.textContent = new Intl.DateTimeFormat("zh-CN", {
  month: "long",
  day: "numeric",
  weekday: "long"
}).format(new Date());

taskForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const title = taskInput.value.trim();
  if (!title) return;

  state.tasks.unshift({
    id: crypto.randomUUID(),
    title,
    createdAt: now(),
    activeFocus: null,
    focusSessions: [],
    subtasks: []
  });

  taskInput.value = "";
  expandedTaskId = state.tasks[0].id;
  persistAndRender();
});

taskList.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-action]");
  if (!button) return;

  const { action, id } = button.dataset;

  if (action === "toggle-subtask") {
    const target = findTarget(id);
    if (!target || target.kind !== "subtask") return;
    target.node.done = !target.node.done;
    persistAndRender();
  }

  if (action === "toggle-task") {
    expandedTaskId = expandedTaskId === id ? null : id;
    persistAndRender();
  }

  if (action === "remove") {
    state.tasks = state.tasks.filter((task) => task.id !== id);
    persistAndRender();
  }

  if (action === "start-focus") {
    const target = findTarget(id);
    if (!target) return;
    const activeTarget = findAnyActiveFocus();
    if (activeTarget && activeTarget.id !== id) {
      window.alert("先结束当前专注，再开始下一段。");
      return;
    }
    pendingFocusId = id;
    focusTaskTitle.textContent = `专注：${target.label}`;
    focusTargetHint.textContent = target.kind === "subtask"
      ? "这会作为子任务专注记录下来。"
      : "这会作为任务级专注记录下来。";
    focusMinutes.value = "25";
    focusDialog.showModal();
  }

  if (action === "end-focus") {
    const target = findTarget(id);
    if (!target?.node.activeFocus) return;
    reviewingFocusId = id;
    focusReviewTitle.textContent = `结束：${target.label}`;
    focusReviewDuration.textContent = `${elapsedMinutes(target.node.activeFocus.startedAt)} 分钟`;
    focusReviewForm.querySelector('input[name="focusMood"][value="好"]').checked = true;
    focusReviewDialog.showModal();
  }

  if (action === "complete") {
    const task = state.tasks.find((item) => item.id === id);
    if (!task) return;
    if (hasActiveFocus(task)) {
      window.alert("这个任务还有进行中的专注，先结束它再完成任务。");
      return;
    }
    pendingCompletionId = id;
    dialogTaskTitle.textContent = `完成：${task.title}`;
    detailToggle.checked = false;
    detailField.classList.add("hidden");
    detailInput.value = "";
    reflectionForm.querySelector('input[name="mood"][value="好"]').checked = true;
    reflectionDialog.showModal();
  }
});

taskList.addEventListener("submit", (event) => {
  const form = event.target.closest("[data-subtask-form]");
  if (!form) return;
  event.preventDefault();

  const task = state.tasks.find((item) => item.id === form.dataset.subtaskForm);
  const input = form.querySelector("input");
  const title = input.value.trim();
  if (!task || !title) return;

  task.subtasks.push(createSubtask(title));
  input.value = "";
  expandedTaskId = task.id;
  persistAndRender();
});

focusForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const target = findTarget(pendingFocusId);
  if (!target) return;

  target.node.activeFocus = {
    startedAt: now(),
    plannedMinutes: Number(focusMinutes.value) || 25
  };
  pendingFocusId = null;
  focusDialog.close();
  persistAndRender();
  enterFocusMode();
});

focusReviewForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const target = findTarget(reviewingFocusId);
  if (!target?.node.activeFocus) return;

  const endedAt = now();
  const actualMinutes = elapsedMinutes(target.node.activeFocus.startedAt, endedAt);
  const mood = new FormData(focusReviewForm).get("focusMood");

  target.node.focusSessions.unshift({
    id: crypto.randomUUID(),
    mood,
    startedAt: target.node.activeFocus.startedAt,
    endedAt,
    plannedMinutes: target.node.activeFocus.plannedMinutes,
    actualMinutes
  });

  target.node.activeFocus = null;
  reviewingFocusId = null;
  focusReviewDialog.close();
  persistAndRender();
});

reflectionForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const task = state.tasks.find((item) => item.id === pendingCompletionId);
  if (!task) return;

  const mood = new FormData(reflectionForm).get("mood");
  const note = detailToggle.checked ? detailInput.value.trim() : "";
  const allFocus = collectTaskFocus(task);
  const doneSubtasks = task.subtasks.filter((subtask) => subtask.done).length;

  state.growth.unshift({
    id: crypto.randomUUID(),
    title: task.title,
    mood,
    note,
    completedAt: now(),
    focusMinutes: sumMinutes(allFocus),
    doneSubtasks,
    totalSubtasks: task.subtasks.length,
    subtasks: task.subtasks.map((subtask) => ({
      title: subtask.title,
      done: subtask.done
    }))
  });

  state.tasks = state.tasks.filter((item) => item.id !== task.id);
  pendingCompletionId = null;
  reflectionDialog.close();
  persistAndRender();
  switchView("growth");
});

detailToggle.addEventListener("change", () => {
  detailField.classList.toggle("hidden", !detailToggle.checked);
  if (!detailToggle.checked) detailInput.value = "";
});

cancelFocus.addEventListener("click", () => {
  pendingFocusId = null;
  focusDialog.close();
});

cancelFocusReview.addEventListener("click", () => {
  reviewingFocusId = null;
  focusReviewDialog.close();
});

cancelReflection.addEventListener("click", () => {
  pendingCompletionId = null;
  reflectionDialog.close();
});

focusModeExit.addEventListener("click", () => {
  document.body.classList.remove("in-focus");
  focusMode.classList.add("hidden");
});

focusModeEnd.addEventListener("click", () => {
  const active = findAnyActiveFocus();
  if (!active) return;
  reviewingFocusId = active.id;
  focusReviewTitle.textContent = `结束：${active.label}`;
  focusReviewDuration.textContent = `${elapsedMinutes(active.node.activeFocus.startedAt)} 分钟`;
  focusReviewForm.querySelector('input[name="focusMood"][value="好"]').checked = true;
  stopAmbient();
  document.body.classList.remove("in-focus");
  focusMode.classList.add("hidden");
  focusReviewDialog.showModal();
});

ambientToggle.addEventListener("click", async () => {
  if (ambientNodes) {
    stopAmbient();
    return;
  }
  await startAmbient();
});

growthViewButton.addEventListener("click", () => switchView("growth"));
todayViewButton.addEventListener("click", () => switchView("today"));
goTodayFromGrowth.addEventListener("click", () => switchView("today"));

seedDemo.addEventListener("click", () => {
  if (state.tasks.length || state.growth.length) return;

  state.tasks = [
    createTask("整理今天真正要推进的事", ["挑出最重要的一件", "写下最小下一步"]),
    createTask("做一段安静学习", ["打开资料", "专注 25 分钟", "结束后标一下状态"])
  ];
  state.tasks[1].subtasks[1].done = true;
  state.tasks[1].subtasks[1].focusSessions.push({
    id: crypto.randomUUID(),
    mood: "好",
    startedAt: new Date(Date.now() - 1000 * 60 * 42).toISOString(),
    endedAt: new Date(Date.now() - 1000 * 60 * 17).toISOString(),
    plannedMinutes: 25,
    actualMinutes: 25
  });
  state.growth = [
    {
      id: crypto.randomUUID(),
      title: "把桌面收干净",
      mood: "好",
      note: "开始前顺手清了一下，后面轻很多。",
      completedAt: new Date(Date.now() - 1000 * 60 * 52).toISOString(),
      focusMinutes: 12,
      doneSubtasks: 1,
      totalSubtasks: 1,
      subtasks: [{ title: "把桌面收干净", done: true }]
    }
  ];
  persistAndRender();
});

setInterval(renderActiveFocus, 1000);
setInterval(renderFocusMode, 1000);
persistAndRender();

function persistAndRender() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  renderTasks();
  renderFocusTable();
  renderGrowth();
  renderStats();
  renderActiveFocus();
}

function switchView(view) {
  const showGrowth = view === "growth";
  growthView.classList.toggle("hidden", !showGrowth);
  todayView.classList.toggle("hidden", showGrowth);
  growthViewButton.classList.toggle("is-active", showGrowth);
  todayViewButton.classList.toggle("is-active", !showGrowth);
}

function renderTasks() {
  if (!state.tasks.length) {
    taskList.innerHTML = `
      <li class="task-item">
        <div class="task-title">
          <strong>今天还没有任务</strong>
          <small>先写一个足够小、能开始的动作。</small>
        </div>
      </li>
    `;
    return;
  }

  taskList.innerHTML = state.tasks.map((task) => {
    const active = hasActiveFocus(task);
    const expanded = expandedTaskId === task.id;
    return `
      <li class="task-item ${active ? "is-active" : ""}">
        <div class="task-row-main">
          <div class="task-title-row">
            <span class="check-button" aria-hidden="true"></span>
            <div class="task-title">
              <strong><button class="task-title-button" type="button" data-action="toggle-task" data-id="${task.id}">${escapeHtml(task.title)}</button></strong>
              <small>${formatTime(task.createdAt)} · ${task.subtasks.filter((item) => item.done).length}/${task.subtasks.length || 0} 子任务</small>
            </div>
          </div>
          <div class="task-actions">
            ${task.activeFocus
              ? actionButton("end-focus", task.id, "■", "结束专注", "focus-action is-active")
              : actionButton("start-focus", task.id, "▶", "开始专注", "focus-action")
            }
            ${actionButton("complete", task.id, "✓", "完成任务", "complete-action")}
            ${actionButton("remove", task.id, "×", "删除任务", "delete-action")}
          </div>
        </div>
        ${expanded ? renderSubtasks(task) + renderSubtaskEntry(task) + renderTaskFocus(task) : renderCollapsedFocus(task)}
      </li>
    `;
  }).join("");
}

function renderSubtasks(task) {
  if (!task.subtasks.length) return "";
  return `
    <ul class="subtask-list">
      ${task.subtasks.map((subtask) => `
        <li class="subtask-item ${subtask.done ? "is-done" : ""}">
          <button class="check-button ${subtask.done ? "is-done" : ""}" type="button" data-action="toggle-subtask" data-id="${subtask.id}" title="切换完成"></button>
          <span class="subtask-title">${escapeHtml(subtask.title)}</span>
          ${subtask.activeFocus
            ? `<button class="subtask-focus-button is-active" type="button" data-action="end-focus" data-id="${subtask.id}" title="结束子任务专注">■</button>`
            : `<button class="subtask-focus-button" type="button" data-action="start-focus" data-id="${subtask.id}" title="开始子任务专注">▶</button>`
          }
        </li>
      `).join("")}
    </ul>
  `;
}

function renderSubtaskEntry(task) {
  return `
    <form class="subtask-entry" data-subtask-form="${task.id}">
      <span class="quick-plus">+</span>
      <input type="text" maxlength="60" placeholder="Add Checklist Item">
    </form>
  `;
}

function renderCollapsedFocus(task) {
  const activeTarget = task.activeFocus ? { label: task.title, activeFocus: task.activeFocus } : findActiveSubtask(task);
  if (!activeTarget) return "";
  return `<div class="active-focus">正在专注：${escapeHtml(activeTarget.label)} · ${formatDuration(elapsedMinutes(activeTarget.activeFocus.startedAt))}</div>`;
}

function renderTaskFocus(task) {
  const activeTarget = task.activeFocus ? { label: task.title, activeFocus: task.activeFocus } : findActiveSubtask(task);
  const sessions = collectTaskFocus(task).slice(0, 2);
  return `
    ${activeTarget ? `
      <div class="active-focus">正在专注：${escapeHtml(activeTarget.label)} · ${formatDuration(elapsedMinutes(activeTarget.activeFocus.startedAt))}</div>
    ` : ""}
    ${sessions.length ? `
      <div class="focus-log-inline">最近专注：${sessions.map((session) => `${session.actualMinutes || session.plannedMinutes}分/${session.mood}`).join(" · ")}</div>
    ` : ""}
  `;
}

function renderFocusTable() {
  const active = findAnyActiveFocus();
  const entries = collectAllFocus();
  const minutes = sumMinutes(entries);
  const segments = entries.length;
  const minuteTarget = 90;
  const segmentTarget = 4;

  focusMinutesRing.style.setProperty("--progress", Math.min(100, Math.round((minutes / minuteTarget) * 100)));
  focusSegmentsRing.style.setProperty("--progress", Math.min(100, Math.round((segments / segmentTarget) * 100)));
  focusRingMinutes.textContent = String(minutes);
  focusRingSegments.textContent = String(segments);

  focusOverviewList.innerHTML = `
    <div><span>当前对象</span><strong>${active ? escapeHtml(active.label) : "无"}</strong></div>
    <div><span>进行时间</span><strong>${active ? formatClock(active.node.activeFocus.startedAt) : "00:00"}</strong></div>
    <div><span>今日目标</span><strong>${minuteTarget} 分钟 · ${segmentTarget} 段</strong></div>
  `;
}

function renderGrowth() {
  if (!state.growth.length) {
    growthSummary.textContent = "今天还没有留下痕迹。";
    growthTraceList.innerHTML = `<p class="empty-trace">完成任务后会留在这里。</p>`;
    return;
  }

  const mood = computeAverageMood(state.growth);
  const doneSubtasks = state.growth.reduce((sum, entry) => sum + (entry.doneSubtasks || 0), 0);
  const totalSubtasks = state.growth.reduce((sum, entry) => sum + (entry.totalSubtasks || 0), 0);
  growthSummary.textContent = `今天完成了 ${state.growth.length} 个任务，子任务 ${doneSubtasks}/${totalSubtasks}，完成状态${mood === "-" ? "还在形成中" : mood}。`;

  growthTraceList.innerHTML = state.growth.slice(0, 8).map((entry) => `
    <article class="trace-card">
      <header>
        <h3>✓ ${escapeHtml(entry.title)}</h3>
        <span class="badge ${badgeClass(entry.mood)}">${entry.mood}</span>
      </header>
      <p class="trace-meta">${formatTime(entry.completedAt)} · ${entry.doneSubtasks || 0}/${entry.totalSubtasks || 0} 子任务</p>
      ${entry.note ? `<p class="trace-note">${escapeHtml(entry.note)}</p>` : ""}
      ${renderCompletedSubtasks(entry)}
    </article>
  `).join("");
}

function renderStats() {
  const focusEntries = collectAllFocus();
  const subtaskTotal = state.tasks.reduce((sum, task) => sum + task.subtasks.length, 0);
  const subtaskDone = state.tasks.reduce((sum, task) => sum + task.subtasks.filter((item) => item.done).length, 0);

  completedCount.textContent = String(state.growth.length);
  focusMinutesTotal.textContent = String(sumMinutes(focusEntries) + state.growth.reduce((sum, item) => sum + (item.focusMinutes || 0), 0));
  averageMood.textContent = computeAverageMood([...state.growth, ...focusEntries]);
  subtaskProgress.textContent = `${subtaskDone}/${subtaskTotal}`;
}

function renderActiveFocus() {
  const active = findAnyActiveFocus();
  if (!active) {
    activeFocusCard.innerHTML = `
      <p class="kicker">Focus</p>
      <h2>当前没有专注</h2>
      <p>开始任务或子任务后，这里会显示计时。</p>
    `;
    return;
  }

  activeFocusCard.innerHTML = `
    <p class="kicker">Focus</p>
    <h2>${escapeHtml(active.label)}</h2>
    <div class="focus-clock">${formatClock(active.node.activeFocus.startedAt)}</div>
    <p>计划 ${active.node.activeFocus.plannedMinutes} 分钟 · 从 ${formatTime(active.node.activeFocus.startedAt)} 开始</p>
    <div class="active-focus-actions">
      <button class="secondary-button" type="button" data-active-focus-end="${active.id}">结束专注</button>
    </div>
  `;
  const endButton = activeFocusCard.querySelector("[data-active-focus-end]");
  endButton.addEventListener("click", () => {
    const target = findTarget(endButton.dataset.activeFocusEnd);
    if (!target?.node.activeFocus) return;
    reviewingFocusId = target.node.id;
    focusReviewTitle.textContent = `结束：${target.label}`;
    focusReviewDuration.textContent = `${elapsedMinutes(target.node.activeFocus.startedAt)} 分钟`;
    focusReviewForm.querySelector('input[name="focusMood"][value="好"]').checked = true;
    focusReviewDialog.showModal();
  });
}

function enterFocusMode() {
  const active = findAnyActiveFocus();
  if (!active) return;
  renderFocusMode();
  document.body.classList.add("in-focus");
  focusMode.classList.remove("hidden");
}

function renderFocusMode() {
  const active = findAnyActiveFocus();
  if (!active) {
    document.body.classList.remove("in-focus");
    focusMode.classList.add("hidden");
    stopAmbient();
    return;
  }

  focusModeTitle.textContent = active.label;
  focusModeClock.textContent = formatClock(active.node.activeFocus.startedAt);
  focusModePlan.textContent = `计划 ${active.node.activeFocus.plannedMinutes} 分钟 · 从 ${formatTime(active.node.activeFocus.startedAt)} 开始`;
}

async function startAmbient() {
  audioContext ||= new AudioContext();
  if (audioContext.state === "suspended") await audioContext.resume();

  const master = audioContext.createGain();
  const low = audioContext.createOscillator();
  const high = audioContext.createOscillator();
  const lowGain = audioContext.createGain();
  const highGain = audioContext.createGain();

  low.type = "sine";
  high.type = "triangle";
  low.frequency.value = 174;
  high.frequency.value = 329.63;
  lowGain.gain.value = 0.035;
  highGain.gain.value = 0.012;
  master.gain.value = 0.65;

  low.connect(lowGain).connect(master);
  high.connect(highGain).connect(master);
  master.connect(audioContext.destination);
  low.start();
  high.start();

  ambientNodes = { master, low, high };
  ambientToggle.textContent = "关闭音乐";
}

function stopAmbient() {
  if (!ambientNodes) return;
  ambientNodes.master.gain.setTargetAtTime(0, audioContext.currentTime, 0.05);
  setTimeout(() => {
    ambientNodes?.low.stop();
    ambientNodes?.high.stop();
    ambientNodes = null;
    ambientToggle.textContent = "开启音乐";
  }, 120);
}

function actionButton(action, id, label, title, extraClass) {
  return `<button class="icon-button ${extraClass}" type="button" data-action="${action}" data-id="${id}" title="${title}" aria-label="${title}">${label}</button>`;
}

function parseSubtasks(value) {
  return value
    .split(/\r?\n/)
    .map((item) => item.trim())
    .filter(Boolean)
    .map(createSubtask);
}

function createTask(title, subtasks = []) {
  return {
    id: crypto.randomUUID(),
    title,
    createdAt: now(),
    activeFocus: null,
    focusSessions: [],
    subtasks: subtasks.map(createSubtask)
  };
}

function createSubtask(title) {
  return {
    id: crypto.randomUUID(),
    title,
    done: false,
    activeFocus: null,
    focusSessions: []
  };
}

function findTarget(id) {
  if (!id) return null;
  for (const task of state.tasks) {
    if (task.id === id) return { kind: "task", node: task, label: task.title };
    for (const subtask of task.subtasks) {
      if (subtask.id === id) return { kind: "subtask", node: subtask, label: `${task.title} / ${subtask.title}` };
    }
  }
  return null;
}

function findActiveSubtask(task) {
  const subtask = task.subtasks.find((item) => item.activeFocus);
  if (!subtask) return null;
  return { label: subtask.title, activeFocus: subtask.activeFocus };
}

function findAnyActiveFocus() {
  for (const task of state.tasks) {
    if (task.activeFocus) return { id: task.id, node: task, label: task.title };
    for (const subtask of task.subtasks) {
      if (subtask.activeFocus) return { id: subtask.id, node: subtask, label: `${task.title} / ${subtask.title}` };
    }
  }
  return null;
}

function hasActiveFocus(task) {
  return Boolean(task.activeFocus || task.subtasks.some((subtask) => subtask.activeFocus));
}

function collectTaskFocus(task) {
  const entries = task.focusSessions.map((session) => ({ ...session, label: task.title }));
  for (const subtask of task.subtasks) {
    for (const session of subtask.focusSessions) {
      entries.push({ ...session, label: `${task.title} / ${subtask.title}` });
    }
  }
  return entries.sort((a, b) => new Date(b.endedAt) - new Date(a.endedAt));
}

function collectAllFocus() {
  return state.tasks
    .flatMap(collectTaskFocus)
    .sort((a, b) => new Date(b.endedAt) - new Date(a.endedAt));
}

function sumMinutes(entries) {
  return entries.reduce((sum, entry) => sum + (entry.actualMinutes || entry.plannedMinutes || 0), 0);
}

function computeAverageMood(entries) {
  const map = { 好: 3, 中: 2, 坏: 1 };
  const moods = entries.map((entry) => map[entry.mood]).filter(Boolean);
  if (!moods.length) return "-";
  const score = moods.reduce((sum, item) => sum + item, 0) / moods.length;
  if (score >= 2.5) return "偏好";
  if (score >= 1.5) return "一般";
  return "偏低";
}

function badgeClass(mood) {
  if (mood === "好") return "good";
  if (mood === "中") return "mid";
  return "bad";
}

function now() {
  return new Date().toISOString();
}

function elapsedMinutes(startedAt, endedAt = now()) {
  return Math.max(1, Math.round((new Date(endedAt) - new Date(startedAt)) / 60000));
}

function formatClock(startedAt) {
  const seconds = Math.max(0, Math.floor((Date.now() - new Date(startedAt).getTime()) / 1000));
  const minutes = String(Math.floor(seconds / 60)).padStart(2, "0");
  const rest = String(seconds % 60).padStart(2, "0");
  return `${minutes}:${rest}`;
}

function formatDuration(minutes) {
  return `${minutes} 分钟`;
}

function formatTime(isoString) {
  return new Intl.DateTimeFormat("zh-CN", {
    hour: "2-digit",
    minute: "2-digit"
  }).format(new Date(isoString));
}

function loadState() {
  const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem(LEGACY_STORAGE_KEY);
  if (!raw) return { tasks: [], growth: [] };

  try {
    const parsed = JSON.parse(raw);
    return {
      tasks: Array.isArray(parsed.tasks) ? parsed.tasks.map(normalizeTask) : [],
      growth: Array.isArray(parsed.growth) ? parsed.growth.map(normalizeGrowth) : []
    };
  } catch {
    return { tasks: [], growth: [] };
  }
}

function normalizeTask(task) {
  return {
    id: task.id || crypto.randomUUID(),
    title: task.title || "未命名任务",
    createdAt: task.createdAt || now(),
    activeFocus: task.activeFocus || null,
    focusSessions: Array.isArray(task.focusSessions) ? task.focusSessions.map(normalizeSession) : [],
    subtasks: Array.isArray(task.subtasks) ? task.subtasks.map(normalizeSubtask) : []
  };
}

function normalizeSubtask(subtask) {
  if (typeof subtask === "string") return createSubtask(subtask);
  return {
    id: subtask.id || crypto.randomUUID(),
    title: subtask.title || "未命名子任务",
    done: Boolean(subtask.done),
    activeFocus: subtask.activeFocus || null,
    focusSessions: Array.isArray(subtask.focusSessions) ? subtask.focusSessions.map(normalizeSession) : []
  };
}

function normalizeSession(session) {
  return {
    id: session.id || crypto.randomUUID(),
    mood: session.mood || "中",
    startedAt: session.startedAt || now(),
    endedAt: session.endedAt || now(),
    plannedMinutes: Number(session.plannedMinutes) || 25,
    actualMinutes: Number(session.actualMinutes) || Number(session.plannedMinutes) || 25
  };
}

function normalizeGrowth(entry) {
  return {
    id: entry.id || crypto.randomUUID(),
    title: entry.title || "未命名任务",
    mood: entry.mood || "中",
    note: entry.note || "",
    completedAt: entry.completedAt || now(),
    focusMinutes: Number(entry.focusMinutes) || 0,
    doneSubtasks: Number(entry.doneSubtasks) || 0,
    totalSubtasks: Number(entry.totalSubtasks) || 0,
    subtasks: Array.isArray(entry.subtasks)
      ? entry.subtasks.map((subtask) => ({
          title: subtask.title || "未命名子任务",
          done: Boolean(subtask.done)
        }))
      : []
  };
}

function renderCompletedSubtasks(entry) {
  if (!entry.subtasks?.length) return "";
  return `
    <div class="trace-focus-box">
      <strong>子任务</strong>
      <ul>
        ${entry.subtasks.map((subtask) => `
          <li>
            <span>${subtask.done ? "✓" : "○"} ${escapeHtml(subtask.title)}</span>
            <span>${subtask.done ? "完成" : "未完成"}</span>
          </li>
        `).join("")}
      </ul>
    </div>
  `;
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) return;
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./service-worker.js").catch(() => {
      // Local file previews and some private browsing modes do not allow service workers.
    });
  });
}
