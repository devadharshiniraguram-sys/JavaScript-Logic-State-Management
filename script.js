'use strict';

(() => {
  const STORAGE_KEY = 'smart_task_manager_tasks_v1';
  const VALID_FILTERS = new Set(['all', 'active', 'completed']);

  /** @type {{ id: string, title: string, description: string, completed: boolean, createdAt: string }[]} */
  let tasks = [];
  let currentFilter = 'all';
  let searchQuery = '';
  let pendingDeleteId = null;

  // DOM References
  const todayDateEl = document.getElementById('today-date');

  const statTotalEl = document.getElementById('stat-total');
  const statActiveEl = document.getElementById('stat-active');
  const statCompletedEl = document.getElementById('stat-completed');
  const statPercentageEl = document.getElementById('stat-percentage');
  const progressBarEl = document.getElementById('completion-progressbar');
  const progressFillEl = document.getElementById('completion-progress-fill');

  const navCountAllEl = document.getElementById('nav-count-all');
  const navCountActiveEl = document.getElementById('nav-count-active');
  const navCountCompletedEl = document.getElementById('nav-count-completed');

  const filterCountAllEl = document.getElementById('filter-count-all');
  const filterCountActiveEl = document.getElementById('filter-count-active');
  const filterCountCompletedEl = document.getElementById('filter-count-completed');

  const taskFormEl = document.getElementById('task-form');
  const titleInputEl = document.getElementById('task-title');
  const descriptionInputEl = document.getElementById('task-description');
  const titleErrorEl = document.getElementById('title-error');

  const sidebarNavEl = document.getElementById('sidebar-nav');
  const filterTabsEl = document.getElementById('filter-tabs');
  const searchInputEl = document.getElementById('task-search');
  const taskListEl = document.getElementById('task-list');

  const emptyStateEl = document.getElementById('empty-state');
  const emptyTitleEl = document.getElementById('empty-title');
  const emptyMessageEl = document.getElementById('empty-message');

  // Edit Modal Elements
  const editModalEl = document.getElementById('edit-modal');
  const editFormEl = document.getElementById('edit-task-form');
  const editIdEl = document.getElementById('edit-task-id');
  const editTitleEl = document.getElementById('edit-task-title');
  const editDescriptionEl = document.getElementById('edit-task-description');
  const editStatusEl = document.getElementById('edit-task-status');
  const editTitleErrorEl = document.getElementById('edit-title-error');
  const closeEditModalBtn = document.getElementById('close-edit-modal');
  const cancelEditBtn = document.getElementById('cancel-edit-btn');

  // Delete Modal Elements
  const deleteModalEl = document.getElementById('delete-modal');
  const deleteTaskNameEl = document.getElementById('delete-task-name');
  const closeDeleteModalBtn = document.getElementById('close-delete-modal');
  const cancelDeleteBtn = document.getElementById('cancel-delete-btn');
  const confirmDeleteBtn = document.getElementById('confirm-delete-btn');

  const toastContainerEl = document.getElementById('toast-container');

  /**
   * Generate a unique task identifier.
   * @returns {string}
   */
  function generateId() {
    if (typeof window.crypto !== 'undefined' && typeof window.crypto.randomUUID === 'function') {
      return window.crypto.randomUUID();
    }
    return `task_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
  }

  /**
   * Safely load and sanitize tasks from window.localStorage.
   * Handles missing, empty, or malformed JSON data gracefully.
   * @returns {{ id: string, title: string, description: string, completed: boolean, createdAt: string }[]}
   */
  function loadTasks() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw || raw.trim() === '') {
        return [];
      }
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) {
        window.localStorage.removeItem(STORAGE_KEY);
        return [];
      }
      return parsed
        .filter((item) => item && typeof item === 'object' && typeof item.title === 'string' && item.title.trim() !== '')
        .map((item) => ({
          id: typeof item.id === 'string' && item.id.trim() !== '' ? item.id : generateId(),
          title: item.title.trim(),
          description: typeof item.description === 'string' ? item.description.trim() : '',
          completed: Boolean(item.completed),
          createdAt: isValidDateString(item.createdAt) ? item.createdAt : new Date().toISOString(),
        }));
    } catch (error) {
      console.warn('Unable to read tasks from localStorage; resetting storage.', error);
      try {
        window.localStorage.removeItem(STORAGE_KEY);
      } catch (_ignored) {
        // Ignore storage errors in restricted environments
      }
      return [];
    }
  }

  /**
   * Save tasks array to window.localStorage.
   */
  function saveTasks() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
    } catch (error) {
      console.error('Failed to persist tasks to localStorage.', error);
      showToast('Could not save tasks locally (storage unavailable).', 'danger');
    }
  }

  /**
   * Check whether a string represents a valid date.
   * @param {unknown} value
   * @returns {boolean}
   */
  function isValidDateString(value) {
    if (typeof value !== 'string' || value.trim() === '') {
      return false;
    }
    const timestamp = Date.parse(value);
    return !Number.isNaN(timestamp);
  }

  /**
   * Format an ISO timestamp for display.
   * @param {string} isoString
   * @returns {string}
   */
  function formatDate(isoString) {
    const date = new Date(isoString);
    if (Number.isNaN(date.getTime())) {
      return 'Just now';
    }
    return date.toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  }

  /**
   * Create an inline SVG element from path definitions.
   * @param {string[]} paths
   * @param {string} [viewBox='0 0 24 24']
   * @returns {SVGSVGElement}
   */
  function createSvgIcon(paths, viewBox = '0 0 24 24') {
    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('viewBox', viewBox);
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');

    paths.forEach((d) => {
      const path = document.createElementNS(svgNS, 'path');
      path.setAttribute('d', d);
      svg.appendChild(path);
    });

    return svg;
  }

  /**
   * Display a brief toast notification.
   * @param {string} message
   * @param {'success' | 'danger'} [variant='success']
   */
  function showToast(message, variant = 'success') {
    const toast = document.createElement('div');
    toast.className = `toast ${variant === 'danger' ? 'toast-danger' : ''}`;

    const dot = document.createElement('span');
    dot.className = 'toast-dot';
    dot.setAttribute('aria-hidden', 'true');

    const text = document.createElement('span');
    text.textContent = message;

    toast.append(dot, text);
    toastContainerEl.appendChild(toast);

    window.setTimeout(() => {
      toast.remove();
    }, 2600);
  }

  /**
   * Show or clear an inline validation error on an input field.
   * @param {HTMLInputElement} inputEl
   * @param {HTMLElement} errorEl
   * @param {string} message
   */
  function setFieldError(inputEl, errorEl, message) {
    if (message) {
      inputEl.classList.add('input-invalid');
      inputEl.setAttribute('aria-invalid', 'true');
      errorEl.textContent = message;
      errorEl.hidden = false;
    } else {
      inputEl.classList.remove('input-invalid');
      inputEl.removeAttribute('aria-invalid');
      errorEl.textContent = '';
      errorEl.hidden = true;
    }
  }

  /**
   * Return tasks filtered by active status filter and search query.
   */
  function getFilteredTasks() {
    const query = searchQuery.trim().toLowerCase();
    return tasks.filter((task) => {
      if (currentFilter === 'active' && task.completed) {
        return false;
      }
      if (currentFilter === 'completed' && !task.completed) {
        return false;
      }
      if (query !== '') {
        const matchesTitle = task.title.toLowerCase().includes(query);
        const matchesDesc = task.description.toLowerCase().includes(query);
        return matchesTitle || matchesDesc;
      }
      return true;
    });
  }

  /**
   * Build a task card DOM element dynamically.
   * @param {{ id: string, title: string, description: string, completed: boolean, createdAt: string }} task
   * @returns {HTMLElement}
   */
  function createTaskCard(task) {
    const card = document.createElement('article');
    card.className = `task-card${task.completed ? ' is-completed' : ''}`;
    card.dataset.taskId = task.id;

    // Top bar: status badge + action icon buttons
    const top = document.createElement('div');
    top.className = 'task-card-top';

    const statusBadge = document.createElement('span');
    statusBadge.className = `status-badge ${task.completed ? 'status-badge-completed' : 'status-badge-active'}`;

    const statusDot = document.createElement('span');
    statusDot.className = 'status-dot';
    statusDot.setAttribute('aria-hidden', 'true');

    const statusText = document.createElement('span');
    statusText.textContent = task.completed ? 'Completed' : 'Active';
    statusBadge.append(statusDot, statusText);

    const actions = document.createElement('div');
    actions.className = 'task-actions';

    // Complete / Undo button
    const toggleBtn = document.createElement('button');
    toggleBtn.type = 'button';
    toggleBtn.className = 'icon-btn icon-btn-toggle';
    toggleBtn.dataset.action = 'toggle';
    toggleBtn.dataset.taskId = task.id;
    toggleBtn.title = task.completed ? 'Mark as Active' : 'Mark as Completed';
    toggleBtn.setAttribute('aria-label', `${task.completed ? 'Mark as active' : 'Mark as completed'}: ${task.title}`);
    toggleBtn.appendChild(createSvgIcon(['M20 6L9 17l-5-5']));

    // Edit button
    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = 'icon-btn icon-btn-edit';
    editBtn.dataset.action = 'edit';
    editBtn.dataset.taskId = task.id;
    editBtn.title = 'Edit Task';
    editBtn.setAttribute('aria-label', `Edit task: ${task.title}`);
    editBtn.appendChild(
      createSvgIcon([
        'M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7',
        'M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z',
      ])
    );

    // Delete button
    const deleteBtn = document.createElement('button');
    deleteBtn.type = 'button';
    deleteBtn.className = 'icon-btn icon-btn-delete';
    deleteBtn.dataset.action = 'delete';
    deleteBtn.dataset.taskId = task.id;
    deleteBtn.title = 'Delete Task';
    deleteBtn.setAttribute('aria-label', `Delete task: ${task.title}`);
    deleteBtn.appendChild(
      createSvgIcon([
        'M3 6h18',
        'M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2',
        'M10 11v6',
        'M14 11v6',
      ])
    );

    actions.append(toggleBtn, editBtn, deleteBtn);
    top.append(statusBadge, actions);

    // Card body: title & description
    const body = document.createElement('div');
    body.className = 'task-body';

    const titleEl = document.createElement('h4');
    titleEl.className = 'task-title';
    titleEl.textContent = task.title;

    const descEl = document.createElement('p');
    if (task.description) {
      descEl.className = 'task-description';
      descEl.textContent = task.description;
    } else {
      descEl.className = 'task-description is-empty';
      descEl.textContent = 'No description provided.';
    }

    body.append(titleEl, descEl);

    // Card footer: creation date
    const footer = document.createElement('div');
    footer.className = 'task-footer';

    const dateSpan = document.createElement('span');
    dateSpan.className = 'task-date';
    dateSpan.appendChild(
      createSvgIcon([
        'M8 2v4',
        'M16 2v4',
        'M3 10h18',
        'M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z',
      ])
    );

    const dateText = document.createElement('time');
    dateText.dateTime = task.createdAt;
    dateText.textContent = `Created ${formatDate(task.createdAt)}`;
    dateSpan.appendChild(dateText);

    footer.appendChild(dateSpan);

    card.append(top, body, footer);
    return card;
  }

  /**
   * Update dashboard counters, progress bar, and navigation/filter badges.
   */
  function renderDashboard() {
    const total = tasks.length;
    const completed = tasks.filter((task) => task.completed).length;
    const active = total - completed;
    const percentage = total === 0 ? 0 : Math.round((completed / total) * 100);

    statTotalEl.textContent = String(total);
    statActiveEl.textContent = String(active);
    statCompletedEl.textContent = String(completed);
    statPercentageEl.textContent = `${percentage}%`;

    progressBarEl.setAttribute('aria-valuenow', String(percentage));
    progressFillEl.style.width = `${percentage}%`;

    navCountAllEl.textContent = String(total);
    navCountActiveEl.textContent = String(active);
    navCountCompletedEl.textContent = String(completed);

    filterCountAllEl.textContent = String(total);
    filterCountActiveEl.textContent = String(active);
    filterCountCompletedEl.textContent = String(completed);
  }

  /**
   * Sync active states across sidebar navigation and filter tab buttons.
   */
  function syncFilterControls() {
    sidebarNavEl.querySelectorAll('[data-filter]').forEach((btn) => {
      const isActive = btn.dataset.filter === currentFilter;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-pressed', String(isActive));
    });

    filterTabsEl.querySelectorAll('[data-filter]').forEach((btn) => {
      const isActive = btn.dataset.filter === currentFilter;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-selected', String(isActive));
    });
  }

  /**
   * Render the filtered task cards or an appropriate empty state.
   */
  function renderTasks() {
    const filtered = getFilteredTasks();
    taskListEl.replaceChildren();

    if (filtered.length === 0) {
      taskListEl.hidden = true;
      emptyStateEl.hidden = false;

      if (tasks.length === 0) {
        emptyTitleEl.textContent = 'No tasks yet';
        emptyMessageEl.textContent = 'Create your first task above to start organizing your day.';
      } else if (searchQuery.trim() !== '') {
        emptyTitleEl.textContent = 'No matching tasks found';
        emptyMessageEl.textContent = 'Try adjusting your search query or switching the status filter.';
      } else if (currentFilter === 'active') {
        emptyTitleEl.textContent = 'All caught up!';
        emptyMessageEl.textContent = 'You have no active tasks remaining right now.';
      } else {
        emptyTitleEl.textContent = 'No completed tasks yet';
        emptyMessageEl.textContent = 'Mark a task as completed and it will appear here.';
      }
      return;
    }

    emptyStateEl.hidden = true;
    taskListEl.hidden = false;

    const fragment = document.createDocumentFragment();
    filtered.forEach((task) => {
      fragment.appendChild(createTaskCard(task));
    });
    taskListEl.appendChild(fragment);
  }

  /**
   * Full UI render pass.
   */
  function renderApp() {
    renderDashboard();
    syncFilterControls();
    renderTasks();
  }

  /**
   * Add a new task and persist it.
   * @param {string} title
   * @param {string} description
   */
  function addTask(title, description) {
    const newTask = {
      id: generateId(),
      title: title.trim(),
      description: description.trim(),
      completed: false,
      createdAt: new Date().toISOString(),
    };
    tasks.unshift(newTask);
    saveTasks();
    renderApp();
    showToast('Task added successfully.');
  }

  /**
   * Toggle a task's completion status.
   * @param {string} taskId
   */
  function toggleTaskStatus(taskId) {
    const target = tasks.find((task) => task.id === taskId);
    if (!target) {
      return;
    }
    target.completed = !target.completed;
    saveTasks();
    renderApp();
    showToast(target.completed ? 'Task marked as completed.' : 'Task moved back to active.');
  }

  /**
   * Open the Edit Task modal for a specific task.
   * @param {string} taskId
   */
  function openEditModal(taskId) {
    const target = tasks.find((task) => task.id === taskId);
    if (!target) {
      return;
    }
    editIdEl.value = target.id;
    editTitleEl.value = target.title;
    editDescriptionEl.value = target.description;
    editStatusEl.value = target.completed ? 'completed' : 'active';
    setFieldError(editTitleEl, editTitleErrorEl, '');

    editModalEl.hidden = false;
    editTitleEl.focus();
  }

  /**
   * Close the Edit Task modal.
   */
  function closeEditModal() {
    editModalEl.hidden = true;
    editFormEl.reset();
    setFieldError(editTitleEl, editTitleErrorEl, '');
  }

  /**
   * Open the Delete Confirmation modal for a specific task.
   * @param {string} taskId
   */
  function openDeleteModal(taskId) {
    const target = tasks.find((task) => task.id === taskId);
    if (!target) {
      return;
    }
    pendingDeleteId = target.id;
    deleteTaskNameEl.textContent = `"${target.title}"`;
    deleteModalEl.hidden = false;
    confirmDeleteBtn.focus();
  }

  /**
   * Close the Delete Confirmation modal.
   */
  function closeDeleteModal() {
    deleteModalEl.hidden = true;
    pendingDeleteId = null;
  }

  /**
   * Confirm and execute task deletion.
   */
  function confirmDeleteTask() {
    if (!pendingDeleteId) {
      return;
    }
    const nextTasks = tasks.filter((task) => task.id !== pendingDeleteId);
    if (nextTasks.length !== tasks.length) {
      tasks = nextTasks;
      saveTasks();
      renderApp();
      showToast('Task deleted.', 'danger');
    }
    closeDeleteModal();
  }

  /**
   * Set active filter and update view.
   * @param {string} nextFilter
   */
  function setFilter(nextFilter) {
    if (!VALID_FILTERS.has(nextFilter) || nextFilter === currentFilter) {
      return;
    }
    currentFilter = nextFilter;
    syncFilterControls();
    renderTasks();
  }

  // Event Listeners
  taskFormEl.addEventListener('submit', (event) => {
    event.preventDefault();
    const title = titleInputEl.value.trim();
    const description = descriptionInputEl.value.trim();

    if (!title) {
      setFieldError(titleInputEl, titleErrorEl, 'Please enter a task title before submitting.');
      titleInputEl.focus();
      return;
    }

    setFieldError(titleInputEl, titleErrorEl, '');
    addTask(title, description);
    taskFormEl.reset();
    titleInputEl.focus();
  });

  titleInputEl.addEventListener('input', () => {
    if (titleInputEl.value.trim() !== '') {
      setFieldError(titleInputEl, titleErrorEl, '');
    }
  });

  editTitleEl.addEventListener('input', () => {
    if (editTitleEl.value.trim() !== '') {
      setFieldError(editTitleEl, editTitleErrorEl, '');
    }
  });

  // Event delegation for task card actions (toggle, edit, delete)
  taskListEl.addEventListener('click', (event) => {
    const actionBtn = event.target.closest('[data-action]');
    if (!actionBtn || !taskListEl.contains(actionBtn)) {
      return;
    }

    const { action, taskId } = actionBtn.dataset;
    if (!taskId) {
      return;
    }

    if (action === 'toggle') {
      toggleTaskStatus(taskId);
    } else if (action === 'edit') {
      openEditModal(taskId);
    } else if (action === 'delete') {
      openDeleteModal(taskId);
    }
  });

  // Event delegation for filter tabs & sidebar navigation
  filterTabsEl.addEventListener('click', (event) => {
    const filterBtn = event.target.closest('[data-filter]');
    if (filterBtn && filterTabsEl.contains(filterBtn)) {
      setFilter(filterBtn.dataset.filter);
    }
  });

  sidebarNavEl.addEventListener('click', (event) => {
    const navBtn = event.target.closest('[data-filter]');
    if (navBtn && sidebarNavEl.contains(navBtn)) {
      setFilter(navBtn.dataset.filter);
    }
  });

  searchInputEl.addEventListener('input', (event) => {
    searchQuery = event.target.value;
    renderTasks();
  });

  // Edit Modal Events
  editFormEl.addEventListener('submit', (event) => {
    event.preventDefault();
    const id = editIdEl.value;
    const updatedTitle = editTitleEl.value.trim();
    const updatedDescription = editDescriptionEl.value.trim();
    const updatedCompleted = editStatusEl.value === 'completed';

    if (!updatedTitle) {
      setFieldError(editTitleEl, editTitleErrorEl, 'Task title cannot be empty.');
      editTitleEl.focus();
      return;
    }

    const target = tasks.find((task) => task.id === id);
    if (!target) {
      closeEditModal();
      return;
    }

    target.title = updatedTitle;
    target.description = updatedDescription;
    target.completed = updatedCompleted;

    saveTasks();
    closeEditModal();
    renderApp();
    showToast('Task updated successfully.');
  });

  closeEditModalBtn.addEventListener('click', closeEditModal);
  cancelEditBtn.addEventListener('click', closeEditModal);
  editModalEl.addEventListener('click', (event) => {
    if (event.target === editModalEl) {
      closeEditModal();
    }
  });

  // Delete Modal Events
  confirmDeleteBtn.addEventListener('click', confirmDeleteTask);
  closeDeleteModalBtn.addEventListener('click', closeDeleteModal);
  cancelDeleteBtn.addEventListener('click', closeDeleteModal);
  deleteModalEl.addEventListener('click', (event) => {
    if (event.target === deleteModalEl) {
      closeDeleteModal();
    }
  });

  // Close open modals with Escape key
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') {
      return;
    }
    if (!editModalEl.hidden) {
      closeEditModal();
    } else if (!deleteModalEl.hidden) {
      closeDeleteModal();
    }
  });

  // Initialize App
  function init() {
    if (todayDateEl) {
      todayDateEl.textContent = new Date().toLocaleDateString(undefined, {
        weekday: 'long',
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
    }
    tasks = loadTasks();
    renderApp();
  }

  init();
})();
