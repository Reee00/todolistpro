/* ---------- Persistence & State ---------- */
const STORAGE_KEY = 'taskflow_data_v1';
let state = {
  tasks: [],
  categories: [
    { id: 1, name: 'Work', color: '#3b82f6' },
    { id: 2, name: 'Personal', color: '#10b981' },
    { id: 3, name: 'Shopping', color: '#f59e0b' }
  ],
  currentView: 'all',
  currentPriorityFilter: 'all',
  searchQuery: '',
  sortBy: 'priority',
  currentCategory: null,
  currentTags: [],
  currentSubtasks: []
};

function loadFromStorage() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed) {
        state.tasks = Array.isArray(parsed.tasks) ? parsed.tasks : state.tasks;
        state.categories = Array.isArray(parsed.categories) ? parsed.categories : state.categories;
      }
    }
  } catch (e) {
    console.warn('Gagal membaca dari localStorage:', e);
  }
}

function saveToStorage() {
  try {
    const snapshot = { tasks: state.tasks, categories: state.categories };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
  } catch (e) {
    console.warn('Gagal menyimpan ke localStorage:', e);
  }
}

/* ---------- Theme: toggle + persistence + init ---------- */
const THEME_KEY = 'taskflow_theme';

function toggleTheme() {
  const root = document.documentElement;
  const body = document.body;
  const current = body.getAttribute('data-theme') || root.getAttribute('data-theme') || 'dark';
  const next = current === 'dark' ? 'light' : 'dark';
  root.setAttribute('data-theme', next);
  body.setAttribute('data-theme', next);
  localStorage.setItem(THEME_KEY, next);
  const icon = document.getElementById('themeIcon');
  const btn = document.getElementById('themeBtn');
  if (icon) icon.textContent = next === 'dark' ? '🌙' : '☀️';
  if (btn) btn.setAttribute('aria-pressed', next === 'light' ? 'true' : 'false');
}

(function initTheme() {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    const initial = saved || document.body.getAttribute('data-theme') || document.documentElement.getAttribute('data-theme') || 'dark';
    document.documentElement.setAttribute('data-theme', initial);
    document.body.setAttribute('data-theme', initial);
    const icon = document.getElementById('themeIcon');
    const btn = document.getElementById('themeBtn');
    if (icon) icon.textContent = initial === 'dark' ? '🌙' : '☀️';
    if (btn) btn.setAttribute('aria-pressed', initial === 'light' ? 'true' : 'false');
  } catch (e) {
    console.warn('Gagal inisialisasi theme:', e);
  }
})();

/* ---------- Utilities ---------- */
function uid() { return Date.now() + Math.floor(Math.random()*1000); }
function escapeHtml(s) { return String(s).replace(/[&<>"']/g, function(m){return ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[m];}); }
function randomColor() {
  const palette = ['#3b82f6','#10b981','#f59e0b','#ef4444','#7c3aed','#06b6d4','#ef6aa8','#f97316'];
  return palette[Math.floor(Math.random()*palette.length)];
}
function isOverdue(task) {
  if (!task.dueDate) return false;
  const d = new Date(task.dueDate + (task.dueTime ? 'T' + task.dueTime : ''));
  const now = new Date();
  return !task.completed && d < now;
}

/* ---------- Rendering ---------- */
function render() {
  renderCategories();
  renderTasks();
  updateCounts();
  updateViewTitle();
}

function renderCategories() {
  const el = document.getElementById('categoryList');
  el.innerHTML = '';
  state.categories.forEach(cat => {
    const row = document.createElement('div');
    row.className = 'category-item' + (state.currentCategory === cat.id ? ' active' : '');
    row.innerHTML = `<div class="category-dot" style="background:${cat.color}"></div><div>${escapeHtml(cat.name)}</div>`;
    row.onclick = () => {
      if (state.currentCategory === cat.id) state.currentCategory = null;
      else state.currentCategory = cat.id;
      renderCategories();
      renderTasks();
    };
    el.appendChild(row);
  });

  // populate modal category select
  const sel = document.getElementById('modalCategory');
  sel.innerHTML = '';
  state.categories.forEach(c => {
    const opt = document.createElement('option');
    opt.value = c.id;
    opt.textContent = c.name;
    sel.appendChild(opt);
  });
}

function getFilteredSortedTasks() {
  const q = document.getElementById('searchInput').value.trim().toLowerCase();
  const view = state.currentView;
  const priorityFilter = state.currentPriorityFilter;

  let list = state.tasks.slice();

  // search
  if (q) {
    list = list.filter(t => {
      const hay = (t.title + ' ' + (t.description||'') + ' ' + (t.tags||[]).join(' ') + ' ' + (t.category||'') ).toLowerCase();
      return hay.includes(q);
    });
  }

  // view filter
  const now = new Date();
  if (view === 'today') {
    list = list.filter(t => {
      if (!t.dueDate) return false;
      const d = new Date(t.dueDate);
      return d.toDateString() === now.toDateString();
    });
  } else if (view === 'upcoming') {
    list = list.filter(t => t.dueDate && new Date(t.dueDate) > now);
  } else if (view === 'completed') {
    list = list.filter(t => !!t.completed);
  }

  // priority
  if (priorityFilter && priorityFilter !== 'all') {
    list = list.filter(t => (t.priority || 'medium') === priorityFilter);
  }

  // category
  if (state.currentCategory) {
    list = list.filter(t => t.category == state.currentCategory);
  }

  // sort
  if (state.sortBy === 'priority') {
    const rank = { high: 0, medium: 1, low: 2 };
    list.sort((a,b) => (rank[a.priority||'medium'] - rank[b.priority||'medium']));
  } else if (state.sortBy === 'dueDate') {
    list.sort((a,b) => {
      if (!a.dueDate && !b.dueDate) return 0;
      if (!a.dueDate) return 1;
      if (!b.dueDate) return -1;
      return new Date(a.dueDate) - new Date(b.dueDate);
    });
  } else if (state.sortBy === 'created') {
    list.sort((a,b) => (b.createdAt||0) - (a.createdAt||0));
  } else if (state.sortBy === 'name') {
    list.sort((a,b) => (a.title||'').localeCompare(b.title||''));
  }

  return list;
}

function renderTasks() {
  const list = getFilteredSortedTasks();
  const container = document.getElementById('tasksList');
  const empty = document.getElementById('emptyState');
  container.innerHTML = '';

  if (!list.length) {
    empty.style.display = 'block';
  } else {
    empty.style.display = 'none';
  }

  list.forEach(task => {
    const item = document.createElement('div');
    item.className = 'task-item' + (task.completed ? ' completed' : '') + (isOverdue(task) ? ' overdue' : '');
    item.dataset.id = task.id;

    // Left: checkbox
    const chkWrap = document.createElement('div');
    chkWrap.style.display = 'flex';
    chkWrap.style.alignItems = 'center';
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.className = 'task-checkbox';
    cb.checked = !!task.completed;
    cb.onchange = () => {
      task.completed = cb.checked;
      saveToStorage();
      renderTasks();
      updateCounts();
    };
    chkWrap.appendChild(cb);

    // Content
    const content = document.createElement('div');
    content.className = 'task-content';
    const header = document.createElement('div');
    header.className = 'task-header';
    const title = document.createElement('div');
    title.className = 'task-title';
    title.textContent = task.title || '(no title)';
    header.appendChild(title);

    const badges = document.createElement('div');
    badges.style.marginLeft = 'auto';
    badges.style.display = 'flex';
    badges.style.gap = '8px';
    badges.style.alignItems = 'center';

    // priority badge
    const pb = document.createElement('div');
    pb.className = 'priority-badge ' + (task.priority || 'medium');
    pb.textContent = (task.priority || 'medium').toUpperCase();
    badges.appendChild(pb);

    header.appendChild(badges);

    const meta = document.createElement('div');
    meta.className = 'task-meta';
    if (task.dueDate) {
      const mi = document.createElement('div');
      mi.className = 'meta-item';
      mi.textContent = 'Due: ' + task.dueDate + (task.dueTime ? ' ' + task.dueTime : '');
      meta.appendChild(mi);
    }
    if (task.tags && task.tags.length) {
      const tagWrap = document.createElement('div');
      tagWrap.className = 'task-tags';
      task.tags.forEach(tg => {
        const tgEl = document.createElement('div');
        tgEl.className = 'tag';
        tgEl.textContent = tg;
        tagWrap.appendChild(tgEl);
      });
      meta.appendChild(tagWrap);
    }
    if (task.category) {
      const cat = state.categories.find(c => c.id == task.category);
      if (cat) {
        const catEl = document.createElement('div');
        catEl.className = 'meta-item';
        catEl.innerHTML = `<span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${cat.color};margin-right:8px;"></span>${escapeHtml(cat.name)}`;
        meta.appendChild(catEl);
      }
    }

    // Subtasks progress
    if (task.subtasks && task.subtasks.length) {
      const completed = task.subtasks.filter(s => s.completed).length;
      const total = task.subtasks.length;
      const progress = document.createElement('div');
      progress.className = 'progress-bar';
      const fill = document.createElement('div');
      fill.className = 'progress-fill';
      fill.style.width = Math.round((completed/total)*100) + '%';
      progress.appendChild(fill);
      content.appendChild(progress);
    }

    content.appendChild(header);
    content.appendChild(meta);

    // Actions
    const actions = document.createElement('div');
    actions.className = 'task-actions';
    actions.style.marginLeft = '12px';

    const editBtn = document.createElement('button');
    editBtn.className = 'action-btn';
    editBtn.title = 'Edit';
    editBtn.innerHTML = '✏️';
    editBtn.onclick = () => openTaskModal(task.id);

    const deleteBtn = document.createElement('button');
    deleteBtn.className = 'action-btn delete';
    deleteBtn.title = 'Delete';
    deleteBtn.innerHTML = '🗑️';
    deleteBtn.onclick = () => {
      if (!confirm('Hapus tugas ini?')) return;
      state.tasks = state.tasks.filter(t => t.id !== task.id);
      saveToStorage();
      render();
    };

    actions.appendChild(editBtn);
    actions.appendChild(deleteBtn);

    // Assemble
    item.appendChild(chkWrap);
    item.appendChild(content);
    item.appendChild(actions);

    container.appendChild(item);
  });
}

/* ---------- Counts & UI helpers ---------- */
function updateCounts() {
  const total = state.tasks.length;
  const today = state.tasks.filter(t => {
    if (!t.dueDate) return false;
    const d = new Date(t.dueDate);
    const now = new Date();
    return d.toDateString() === now.toDateString();
  }).length;
  const upcoming = state.tasks.filter(t => t.dueDate && new Date(t.dueDate) > new Date()).length;
  const completed = state.tasks.filter(t => t.completed).length;

  document.getElementById('countAll').textContent = total;
  document.getElementById('countToday').textContent = today;
  document.getElementById('countUpcoming').textContent = upcoming;
  document.getElementById('countCompleted').textContent = completed;

  document.getElementById('statCompleted').textContent = completed;
  document.getElementById('statStreak').textContent = Math.min(7, completed);
}

/* ---------- Actions & Controls ---------- */
function updateViewTitle() {
  const title = {
    all: 'All Tasks',
    today: 'Today',
    upcoming: 'Upcoming',
    completed: 'Completed'
  }[state.currentView] || 'All Tasks';
  document.getElementById('viewTitle').textContent = title;
  document.getElementById('viewSubtitle').textContent = {
    all: 'Manage your tasks efficiently',
    today: 'Tasks due today',
    upcoming: 'Upcoming tasks',
    completed: 'Completed tasks'
  }[state.currentView] || '';
}

function filterByPriority(p) {
  state.currentPriorityFilter = p;
  document.querySelectorAll('.filter-chip').forEach(ch => ch.classList.toggle('active', ch.dataset.priority === p));
  renderTasks();
}

function sortTasks(val) {
  state.sortBy = val;
  renderTasks();
}

function exportData() {
  try {
    const payload = { tasks: state.tasks, categories: state.categories };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'taskflow-export.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  } catch (e) {
    alert('Gagal mengekspor data: ' + e.message);
  }
}

/* ---------- Modal / Task CRUD ---------- */
function openTaskModal(taskId = null) {
  const modal = document.getElementById('taskModal');
  modal.classList.add('show');
  modal.setAttribute('aria-hidden', 'false');

  const titleInput = document.getElementById('modalTaskTitle');
  const descInput = document.getElementById('modalDescription');
  const prio = document.getElementById('modalPriority');
  const cat = document.getElementById('modalCategory');
  const dueDate = document.getElementById('modalDueDate');
  const dueTime = document.getElementById('modalDueTime');
  const editId = document.getElementById('editTaskId');

  if (taskId) {
    const task = state.tasks.find(t => t.id === taskId);
    if (task) {
      editId.value = task.id;
      titleInput.value = task.title || '';
      descInput.value = task.description || '';
      prio.value = task.priority || 'medium';
      cat.value = task.category || (state.categories[0] && state.categories[0].id) || '';
      dueDate.value = task.dueDate || '';
      dueTime.value = task.dueTime || '';
      state.currentTags = task.tags ? [...task.tags] : [];
      state.currentSubtasks = task.subtasks ? task.subtasks.map(s => ({...s})) : [];
    } else {
      editId.value = '';
      titleInput.value = '';
    }
  } else {
    editId.value = '';
    titleInput.value = '';
    descInput.value = '';
    prio.value = 'medium';
    cat.value = state.categories[0] ? state.categories[0].id : '';
    dueDate.value = '';
    dueTime.value = '';
    state.currentTags = [];
    state.currentSubtasks = [];
  }

  renderModalTags();
  renderModalSubtasks();

  setTimeout(()=> titleInput.focus(), 120);
}

function closeModal() {
  const modal = document.getElementById('taskModal');
  modal.classList.remove('show');
  modal.setAttribute('aria-hidden', 'true');
}

function saveTask() {
  const editId = document.getElementById('editTaskId').value;
  const title = document.getElementById('modalTaskTitle').value.trim();
  const description = document.getElementById('modalDescription').value.trim();
  const priority = document.getElementById('modalPriority').value;
  const category = document.getElementById('modalCategory').value;
  const dueDate = document.getElementById('modalDueDate').value;
  const dueTime = document.getElementById('modalDueTime').value;

  if (!title) {
    alert('Judul tugas harus diisi.');
    return;
  }

  if (editId) {
    const idx = state.tasks.findIndex(t => t.id == Number(editId));
    if (idx > -1) {
      state.tasks[idx] = Object.assign({}, state.tasks[idx], {
        title, description, priority, category, dueDate, dueTime,
        tags: state.currentTags || [], subtasks: state.currentSubtasks || []
      });
    }
  } else {
    const task = {
      id: uid(),
      title,
      description,
      priority,
      category,
      dueDate,
      dueTime,
      tags: state.currentTags || [],
      subtasks: state.currentSubtasks || [],
      completed: false,
      createdAt: Date.now()
    };
    state.tasks.push(task);
  }

  saveToStorage();
  render();
  closeModal();
}

/* ---------- Tags & Subtasks UI ---------- */
function renderModalTags() {
  const wrap = document.getElementById('modalTagsContainer');
  wrap.innerHTML = '';
  (state.currentTags || []).forEach((tg, i) => {
    const t = document.createElement('div');
    t.className = 'tag';
    t.textContent = tg;
    const rem = document.createElement('span');
    rem.className = 'tag-remove';
    rem.style.marginLeft = '8px';
    rem.style.cursor = 'pointer';
    rem.textContent = '×';
    rem.onclick = () => {
      state.currentTags.splice(i,1);
      renderModalTags();
    };
    t.appendChild(rem);
    wrap.appendChild(t);
  });
  // input
  const input = document.createElement('input');
  input.id = 'modalTagInput';
  input.type = 'text';
  input.placeholder = 'Add tags...';
  input.style.flex = '1';
  input.style.background = 'transparent';
  input.style.border = 'none';
  input.style.color = 'inherit';
  input.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const v = input.value.trim();
      if (v && !state.currentTags.includes(v)) {
        state.currentTags.push(v);
        renderModalTags();
      }
      input.value = '';
    }
  });
  wrap.appendChild(input);
  input.focus();
}

function addSubtask() {
  const v = document.getElementById('subtaskInput').value.trim();
  if (!v) return;
  state.currentSubtasks = state.currentSubtasks || [];
  state.currentSubtasks.push({ id: uid(), title: v, completed: false });
  document.getElementById('subtaskInput').value = '';
  renderModalSubtasks();
}

function renderModalSubtasks() {
  const list = document.getElementById('modalSubtasks');
  list.innerHTML = '';
  (state.currentSubtasks || []).forEach((s,i) => {
    const row = document.createElement('div');
    row.className = 'subtask-item';
    row.innerHTML = `
      <input type="checkbox" ${s.completed ? 'checked' : ''} style="width:16px;height:16px;margin-right:8px;">
      <div style="flex:1">${escapeHtml(s.title)}</div>
      <button class="btn btn-secondary" style="padding:6px 8px;">Delete</button>
    `;
    const cb = row.querySelector('input[type=checkbox]');
    cb.addEventListener('change', () => {
      s.completed = cb.checked;
      renderModalSubtasks();
    });
    const del = row.querySelector('button');
    del.addEventListener('click', () => {
      state.currentSubtasks.splice(i,1);
      renderModalSubtasks();
    });
    list.appendChild(row);
  });
}

/* ---------- Category management ---------- */
function addCategory() {
  const name = prompt('Nama kategori baru:');
  if (!name) return;
  const color = randomColor();
  const newCat = { id: uid(), name: name.trim(), color };
  state.categories.push(newCat);
  saveToStorage();
  renderCategories();
}

/* ---------- Event wiring & helpers ---------- */
function initEventListeners() {
  // Quick add
  document.getElementById('taskInput').addEventListener('keypress', (e) => {
    if (e.key === 'Enter') quickAddTask();
  });

  // Search
  document.getElementById('searchInput').addEventListener('input', (e) => {
    state.searchQuery = e.target.value.toLowerCase();
    renderTasks();
  });

  // Nav items
  document.querySelectorAll('.nav-item').forEach(item => {
    item.addEventListener('click', () => {
      document.querySelectorAll('.nav-item').forEach(i => i.classList.remove('active'));
      item.classList.add('active');
      state.currentView = item.dataset.view;
      updateViewTitle();
      renderTasks();
    });
  });

  // Tag input in modal (initially present but replaced by renderModalTags)
  document.getElementById('modalTagInput')?.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const value = e.target.value.trim();
      if (value && !state.currentTags.includes(value)) {
        state.currentTags.push(value);
        renderModalTags();
        e.target.value = '';
      }
    }
  });

  // Subtask input
  document.getElementById('subtaskInput')?.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      addSubtask();
    }
  });

  // modal close on overlay click
  document.getElementById('taskModal').addEventListener('click', (e) => {
    if (e.target === document.getElementById('taskModal')) closeModal();
  });

  // Esc to close
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      const modal = document.getElementById('taskModal');
      if (modal.classList.contains('show')) closeModal();
    }
  });
}

function quickAddTask() {
  const input = document.getElementById('taskInput');
  const text = input.value.trim();
  if (!text) return;
  const task = {
    id: uid(),
    title: text,
    description: '',
    priority: 'medium',
    category: state.categories[0] ? state.categories[0].id : null,
    tags: [],
    subtasks: [],
    completed: false,
    createdAt: Date.now()
  };
  state.tasks.push(task);
  input.value = '';
  saveToStorage();
  render();
}

/* ---------- Boot ---------- */
loadFromStorage();
render();
initEventListeners();
