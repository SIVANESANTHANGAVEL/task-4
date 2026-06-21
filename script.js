/* ==========================================
   TaskFlow — To-Do App Logic
   ========================================== */

(function () {
    'use strict';

    // ---- Default Lists ----
    const DEFAULT_LISTS = [
        { id: 'personal', name: 'Personal', color: '#6c63ff' },
        { id: 'work',     name: 'Work',     color: '#3b82f6' },
        { id: 'shopping', name: 'Shopping',  color: '#10b981' },
    ];

    const LIST_COLORS = [
        '#6c63ff', '#3b82f6', '#10b981', '#f59e0b',
        '#ef4444', '#ec4899', '#8b5cf6', '#14b8a6',
    ];

    // ---- State ----
    let tasks = [];
    let lists = [];
    let currentFilter = 'all';   // 'all' | 'active' | 'completed'
    let currentList = null;       // null = show all lists
    let searchQuery = '';
    let deleteTargetId = null;

    // ---- DOM refs ----
    const $ = (sel) => document.querySelector(sel);
    const $$ = (sel) => document.querySelectorAll(sel);

    const sidebar       = $('#sidebar');
    const sidebarOverlay= $('#sidebarOverlay');
    const hamburgerBtn  = $('#hamburgerBtn');
    const sidebarClose  = $('#sidebarClose');

    const filterList    = $('#filterList');
    const listsContainer= $('#listsContainer');
    const addListBtn    = $('#addListBtn');
    const addListForm   = $('#addListForm');
    const newListInput  = $('#newListInput');
    const confirmAddList= $('#confirmAddList');
    const cancelAddList = $('#cancelAddList');

    const pageTitle     = $('#pageTitle');
    const searchInput   = $('#searchInput');
    const openAddTask   = $('#openAddTask');

    const tasksContainer= $('#tasksContainer');
    const emptyState    = $('#emptyState');

    const taskModal     = $('#taskModal');
    const modalTitle    = $('#modalTitle');
    const taskForm      = $('#taskForm');
    const taskIdInput   = $('#taskId');
    const taskTitleInput= $('#taskTitleInput');
    const taskDescInput = $('#taskDescInput');
    const taskDateInput = $('#taskDateInput');
    const taskTimeInput = $('#taskTimeInput');
    const taskPriority  = $('#taskPriority');
    const taskListSel   = $('#taskList');
    const closeModal    = $('#closeModal');
    const cancelTask    = $('#cancelTask');

    const deleteModal   = $('#deleteModal');
    const confirmDelete = $('#confirmDelete');

    // Stats
    const statTotal   = $('#statTotal');
    const statActive  = $('#statActive');
    const statDone    = $('#statDone');
    const statOverdue = $('#statOverdue');
    const badgeAll    = $('#badgeAll');
    const badgeActive = $('#badgeActive');
    const badgeCompleted = $('#badgeCompleted');

    // ---- LocalStorage helpers ----
    function save() {
        localStorage.setItem('taskflow_tasks', JSON.stringify(tasks));
        localStorage.setItem('taskflow_lists', JSON.stringify(lists));
    }

    function load() {
        try {
            const t = localStorage.getItem('taskflow_tasks');
            const l = localStorage.getItem('taskflow_lists');
            tasks = t ? JSON.parse(t) : [];
            lists = l ? JSON.parse(l) : [...DEFAULT_LISTS];
        } catch {
            tasks = [];
            lists = [...DEFAULT_LISTS];
        }
    }

    // ---- Utility ----
    function uuid() {
        return Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
    }

    function formatDate(dateStr) {
        if (!dateStr) return '';
        const d = new Date(dateStr + 'T00:00:00');
        return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    }

    function formatTime(timeStr) {
        if (!timeStr) return '';
        const [h, m] = timeStr.split(':').map(Number);
        const ampm = h >= 12 ? 'PM' : 'AM';
        const h12 = h % 12 || 12;
        return `${h12}:${m.toString().padStart(2, '0')} ${ampm}`;
    }

    function isOverdue(task) {
        if (task.completed || !task.date) return false;
        const now = new Date();
        const due = task.time
            ? new Date(task.date + 'T' + task.time)
            : new Date(task.date + 'T23:59:59');
        return due < now;
    }

    // ---- Rendering ----
    function getFilteredTasks() {
        let filtered = [...tasks];

        // List filter
        if (currentList) {
            filtered = filtered.filter(t => t.listId === currentList);
        }

        // Status filter
        if (currentFilter === 'active') {
            filtered = filtered.filter(t => !t.completed);
        } else if (currentFilter === 'completed') {
            filtered = filtered.filter(t => t.completed);
        }

        // Search
        if (searchQuery) {
            const q = searchQuery.toLowerCase();
            filtered = filtered.filter(t =>
                t.title.toLowerCase().includes(q) ||
                (t.description && t.description.toLowerCase().includes(q))
            );
        }

        // Sort: incomplete first, then by created desc
        filtered.sort((a, b) => {
            if (a.completed !== b.completed) return a.completed ? 1 : -1;
            return b.createdAt - a.createdAt;
        });

        return filtered;
    }

    function renderTasks() {
        const filtered = getFilteredTasks();

        // Remove existing task cards (keep empty state)
        tasksContainer.querySelectorAll('.task-card').forEach(el => el.remove());

        if (filtered.length === 0) {
            emptyState.classList.remove('hidden');
        } else {
            emptyState.classList.add('hidden');
            filtered.forEach(task => {
                tasksContainer.appendChild(createTaskCard(task));
            });
        }

        updateStats();
    }

    function createTaskCard(task) {
        const card = document.createElement('div');
        card.className = `task-card${task.completed ? ' completed' : ''}`;
        card.dataset.id = task.id;

        const listObj = lists.find(l => l.id === task.listId);
        const overdueClass = isOverdue(task) ? ' overdue' : '';

        let metaHTML = '';
        if (task.date) {
            metaHTML += `<span class="task-meta-item${overdueClass}">
                <i class="fa-regular fa-calendar"></i> ${formatDate(task.date)}
            </span>`;
        }
        if (task.time) {
            metaHTML += `<span class="task-meta-item${overdueClass}">
                <i class="fa-regular fa-clock"></i> ${formatTime(task.time)}
            </span>`;
        }
        metaHTML += `<span class="task-meta-item">
            <span class="priority-dot ${task.priority}"></span> ${task.priority.charAt(0).toUpperCase() + task.priority.slice(1)}
        </span>`;
        if (listObj) {
            metaHTML += `<span class="task-list-tag">${escapeHTML(listObj.name)}</span>`;
        }

        card.innerHTML = `
            <label class="task-checkbox">
                <input type="checkbox" ${task.completed ? 'checked' : ''} aria-label="Mark as ${task.completed ? 'incomplete' : 'complete'}">
                <span class="checkmark"><i class="fa-solid fa-check"></i></span>
            </label>
            <div class="task-content">
                <div class="task-title">${escapeHTML(task.title)}</div>
                ${task.description ? `<div class="task-desc">${escapeHTML(task.description)}</div>` : ''}
                <div class="task-meta">${metaHTML}</div>
            </div>
            <div class="task-actions">
                <button class="btn-icon edit-btn" aria-label="Edit task"><i class="fa-solid fa-pen"></i></button>
                <button class="btn-icon delete-btn" aria-label="Delete task"><i class="fa-solid fa-trash-can"></i></button>
            </div>
        `;

        // Events
        card.querySelector('input[type="checkbox"]').addEventListener('change', () => toggleComplete(task.id));
        card.querySelector('.edit-btn').addEventListener('click', () => openEditModal(task.id));
        card.querySelector('.delete-btn').addEventListener('click', () => openDeleteModal(task.id));

        return card;
    }

    function escapeHTML(str) {
        const div = document.createElement('div');
        div.textContent = str;
        return div.innerHTML;
    }

    function updateStats() {
        const allTasks = currentList ? tasks.filter(t => t.listId === currentList) : tasks;
        const active = allTasks.filter(t => !t.completed).length;
        const completed = allTasks.filter(t => t.completed).length;
        const overdue = allTasks.filter(t => isOverdue(t)).length;

        statTotal.textContent = allTasks.length;
        statActive.textContent = active;
        statDone.textContent = completed;
        statOverdue.textContent = overdue;

        // Sidebar badges (always global)
        badgeAll.textContent = tasks.length;
        badgeActive.textContent = tasks.filter(t => !t.completed).length;
        badgeCompleted.textContent = tasks.filter(t => t.completed).length;
    }

    // ---- Lists rendering ----
    function renderLists() {
        listsContainer.innerHTML = '';
        lists.forEach(list => {
            const li = document.createElement('li');
            li.className = `list-item${currentList === list.id ? ' active' : ''}`;
            li.dataset.id = list.id;

            const count = tasks.filter(t => t.listId === list.id).length;

            li.innerHTML = `
                <span class="list-color" style="background:${list.color}"></span>
                <span class="list-name">${escapeHTML(list.name)}</span>
                <span class="badge">${count}</span>
                <button class="list-delete btn-icon" aria-label="Delete list"><i class="fa-solid fa-xmark"></i></button>
            `;

            li.addEventListener('click', (e) => {
                if (e.target.closest('.list-delete')) return;
                selectList(list.id);
            });

            li.querySelector('.list-delete').addEventListener('click', () => {
                deleteList(list.id);
            });

            listsContainer.appendChild(li);
        });

        populateListSelect();
    }

    function populateListSelect() {
        const currentVal = taskListSel.value;
        taskListSel.innerHTML = '';
        lists.forEach(list => {
            const opt = document.createElement('option');
            opt.value = list.id;
            opt.textContent = list.name;
            taskListSel.appendChild(opt);
        });
        if (currentVal && lists.find(l => l.id === currentVal)) {
            taskListSel.value = currentVal;
        }
    }

    // ---- Task CRUD ----
    function addTask(data) {
        const task = {
            id: uuid(),
            title: data.title.trim(),
            description: data.description.trim(),
            date: data.date,
            time: data.time,
            priority: data.priority,
            listId: data.listId,
            completed: false,
            createdAt: Date.now(),
        };
        tasks.unshift(task);
        save();
        renderTasks();
        renderLists();
    }

    function updateTask(id, data) {
        const idx = tasks.findIndex(t => t.id === id);
        if (idx === -1) return;
        tasks[idx] = { ...tasks[idx], ...data };
        save();
        renderTasks();
        renderLists();
    }

    function deleteTask(id) {
        const card = tasksContainer.querySelector(`.task-card[data-id="${id}"]`);
        if (card) {
            card.classList.add('removing');
            setTimeout(() => {
                tasks = tasks.filter(t => t.id !== id);
                save();
                renderTasks();
                renderLists();
            }, 300);
        } else {
            tasks = tasks.filter(t => t.id !== id);
            save();
            renderTasks();
            renderLists();
        }
    }

    function toggleComplete(id) {
        const task = tasks.find(t => t.id === id);
        if (!task) return;
        task.completed = !task.completed;
        save();
        // Re-render after a short delay for visual effect
        setTimeout(() => {
            renderTasks();
            renderLists();
        }, 250);
    }

    // ---- List CRUD ----
    function addList(name) {
        if (!name.trim()) return;
        const color = LIST_COLORS[lists.length % LIST_COLORS.length];
        lists.push({ id: uuid(), name: name.trim(), color });
        save();
        renderLists();
    }

    function deleteList(id) {
        lists = lists.filter(l => l.id !== id);
        // Remove tasks in that list
        tasks = tasks.filter(t => t.listId !== id);
        if (currentList === id) {
            currentList = null;
            setPageTitle();
        }
        save();
        renderLists();
        renderTasks();
    }

    // ---- Filters ----
    function selectFilter(filter) {
        currentFilter = filter;
        currentList = null;

        // UI
        filterList.querySelectorAll('.filter-item').forEach(el => el.classList.remove('active'));
        filterList.querySelector(`[data-filter="${filter}"]`).classList.add('active');
        listsContainer.querySelectorAll('.list-item').forEach(el => el.classList.remove('active'));

        setPageTitle();
        renderTasks();
    }

    function selectList(listId) {
        currentList = listId;
        currentFilter = 'all';

        // UI
        filterList.querySelectorAll('.filter-item').forEach(el => el.classList.remove('active'));
        listsContainer.querySelectorAll('.list-item').forEach(el => el.classList.remove('active'));
        const li = listsContainer.querySelector(`[data-id="${listId}"]`);
        if (li) li.classList.add('active');

        setPageTitle();
        renderTasks();
    }

    function setPageTitle() {
        if (currentList) {
            const list = lists.find(l => l.id === currentList);
            pageTitle.textContent = list ? list.name : 'Tasks';
        } else {
            const labels = { all: 'All Tasks', active: 'Active Tasks', completed: 'Completed Tasks' };
            pageTitle.textContent = labels[currentFilter] || 'All Tasks';
        }
    }

    // ---- Modals ----
    function openAddModal() {
        modalTitle.textContent = 'Add New Task';
        taskForm.reset();
        taskIdInput.value = '';
        // Set default list
        if (currentList) {
            taskListSel.value = currentList;
        } else if (lists.length > 0) {
            taskListSel.value = lists[0].id;
        }
        taskModal.classList.add('active');
        taskTitleInput.focus();
    }

    function openEditModal(id) {
        const task = tasks.find(t => t.id === id);
        if (!task) return;
        modalTitle.textContent = 'Edit Task';
        taskIdInput.value = task.id;
        taskTitleInput.value = task.title;
        taskDescInput.value = task.description || '';
        taskDateInput.value = task.date || '';
        taskTimeInput.value = task.time || '';
        taskPriority.value = task.priority;
        taskListSel.value = task.listId;
        taskModal.classList.add('active');
        taskTitleInput.focus();
    }

    function closeTaskModal() {
        taskModal.classList.remove('active');
    }

    function openDeleteModal(id) {
        deleteTargetId = id;
        deleteModal.classList.add('active');
    }

    function closeDeleteModalFn() {
        deleteModal.classList.remove('active');
        deleteTargetId = null;
    }

    // ---- Sidebar mobile ----
    function openSidebar() {
        sidebar.classList.add('open');
        sidebarOverlay.classList.add('active');
    }

    function closeSidebar() {
        sidebar.classList.remove('open');
        sidebarOverlay.classList.remove('active');
    }

    // ---- Event listeners ----
    function bindEvents() {
        // Sidebar mobile
        hamburgerBtn.addEventListener('click', openSidebar);
        sidebarClose.addEventListener('click', closeSidebar);
        sidebarOverlay.addEventListener('click', closeSidebar);

        // Filters
        filterList.querySelectorAll('.filter-item').forEach(el => {
            el.addEventListener('click', () => {
                selectFilter(el.dataset.filter);
                closeSidebar();
            });
        });

        // Add list
        addListBtn.addEventListener('click', () => {
            addListForm.classList.remove('hidden');
            newListInput.value = '';
            newListInput.focus();
        });

        confirmAddList.addEventListener('click', () => {
            addList(newListInput.value);
            addListForm.classList.add('hidden');
        });

        cancelAddList.addEventListener('click', () => {
            addListForm.classList.add('hidden');
        });

        newListInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                addList(newListInput.value);
                addListForm.classList.add('hidden');
            }
            if (e.key === 'Escape') {
                addListForm.classList.add('hidden');
            }
        });

        // Search
        searchInput.addEventListener('input', (e) => {
            searchQuery = e.target.value;
            renderTasks();
        });

        // Add task button
        openAddTask.addEventListener('click', openAddModal);

        // Modal close
        closeModal.addEventListener('click', closeTaskModal);
        cancelTask.addEventListener('click', closeTaskModal);
        taskModal.addEventListener('click', (e) => {
            if (e.target === taskModal) closeTaskModal();
        });

        // Task form submit
        taskForm.addEventListener('submit', (e) => {
            e.preventDefault();
            const data = {
                title: taskTitleInput.value,
                description: taskDescInput.value,
                date: taskDateInput.value,
                time: taskTimeInput.value,
                priority: taskPriority.value,
                listId: taskListSel.value,
            };

            if (taskIdInput.value) {
                updateTask(taskIdInput.value, data);
            } else {
                addTask(data);
            }
            closeTaskModal();
        });

        // Delete modal
        confirmDelete.addEventListener('click', () => {
            if (deleteTargetId) {
                deleteTask(deleteTargetId);
            }
            closeDeleteModalFn();
        });

        deleteModal.querySelectorAll('.close-delete-modal').forEach(btn => {
            btn.addEventListener('click', closeDeleteModalFn);
        });

        deleteModal.addEventListener('click', (e) => {
            if (e.target === deleteModal) closeDeleteModalFn();
        });

        // Keyboard shortcuts
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                closeTaskModal();
                closeDeleteModalFn();
            }
        });
    }

    // ---- Init ----
    function init() {
        load();
        renderLists();
        renderTasks();
        setPageTitle();
        bindEvents();
    }

    // Run on DOM ready
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
