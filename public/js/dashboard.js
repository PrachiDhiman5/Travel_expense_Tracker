/* ===== DASHBOARD APPLICATION ===== */

// Currency rates (USD base)
const RATES = { USD:1, EUR:0.92, GBP:0.79, JPY:149.5, INR:83.2, CAD:1.36, AUD:1.53, CHF:0.90, CNY:7.24, SGD:1.34 };

const CAT_LABELS = {
  food: '🍽️ Food & Dining', transport: '🚗 Transport', accommodation: '🏨 Accommodation',
  entertainment: '🎭 Entertainment', shopping: '🛍️ Shopping', health: '💊 Health',
  communication: '📱 Communication', other: '🔧 Other'
};
const CAT_COLORS = {
  food: '#fbbf24', transport: '#22d3ee', accommodation: '#60a5fa',
  entertainment: '#a78bfa', shopping: '#f472b6', health: '#34d399',
  communication: '#f87171', other: '#94a3b8'
};

// App State
const State = {
  expenses: [], trips: [], currentUser: null,
  activePage: 'overview', expenseFilter: { search:'', category:'', sortBy:'date', order:'desc' },
  editingExpense: null, editingTrip: null,
  charts: {}
};

/* ===== INIT ===== */
document.addEventListener('DOMContentLoaded', async () => {
  // Auth guard
  if (!Auth.isLoggedIn()) { window.location.href = '/'; return; }

  State.currentUser = Auth.getUser();
  renderUserInfo();

  try {
    Spinner.show();
    await Promise.all([loadExpenses(), loadTrips()]);
    renderOverview();
  } catch (err) {
    Toast.error('Failed to load data. Please refresh.');
    console.error(err);
  } finally {
    Spinner.hide();
  }

  bindSidebar();
  bindExpensePanel();
  bindTripPanel();
  bindProfilePage();
  bindDSAPage();
  bindSearch();
});

/* ===== USER INFO ===== */
function renderUserInfo() {
  const u = State.currentUser;
  if (!u) return;
  const initials = u.name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0,2);
  document.querySelectorAll('.js-avatar').forEach(el => el.textContent = initials);
  document.querySelectorAll('.js-username').forEach(el => el.textContent = u.name);
  document.querySelectorAll('.js-useremail').forEach(el => el.textContent = u.email);
}

/* ===== DATA LOAD ===== */
async function loadExpenses() {
  const data = await API.get('/expenses?limit=200');
  State.expenses = data.expenses || [];
}

async function loadTrips() {
  const data = await API.get('/trips');
  State.trips = data.trips || [];
}

/* ===== SIDEBAR NAVIGATION ===== */
function bindSidebar() {
  document.querySelectorAll('.sidebar-item[data-page]').forEach(item => {
    item.addEventListener('click', () => {
      const page = item.dataset.page;
      navigateTo(page);
    });
  });

  // Mobile hamburger
  const hamburger = document.getElementById('sidebarToggle');
  const sidebar = document.getElementById('sidebar');
  if (hamburger && sidebar) {
    hamburger.addEventListener('click', () => sidebar.classList.toggle('open'));
    document.addEventListener('click', (e) => {
      if (!sidebar.contains(e.target) && !hamburger.contains(e.target)) sidebar.classList.remove('open');
    });
  }

  // Logout
  document.getElementById('logoutBtn')?.addEventListener('click', () => {
    Auth.clearSession();
    Toast.info('Logged out.');
    setTimeout(() => { window.location.href = '/'; }, 600);
  });
}

function navigateTo(page) {
  State.activePage = page;
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.getElementById('page-' + page)?.classList.add('active');
  document.querySelectorAll('.sidebar-item').forEach(i => i.classList.toggle('active', i.dataset.page === page));

  if (page === 'overview') renderOverview();
  else if (page === 'expenses') renderExpensesPage();
  else if (page === 'trips') renderTripsPage();
  else if (page === 'analytics') renderAnalyticsPage();
  else if (page === 'profile') renderProfilePage();
  else if (page === 'dsa') renderDSAPage();
}

/* ===== OVERVIEW PAGE ===== */
function renderOverview() {
  const expenses = State.expenses;
  const totalUSD = expenses.reduce((s, e) => s + e.amountUSD, 0);
  const count = expenses.length;
  const avg = count > 0 ? totalUSD / count : 0;

  // This month
  const now = new Date();
  const thisMonth = expenses.filter(e => {
    const d = new Date(e.date);
    return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
  });
  const monthTotal = thisMonth.reduce((s, e) => s + e.amountUSD, 0);

  // Budget usage
  const budget = State.currentUser?.totalBudget || 0;

  setEl('stat-total', '$' + fmt(totalUSD));
  setEl('stat-count', count);
  setEl('stat-avg', '$' + fmt(avg));
  setEl('stat-month', '$' + fmt(monthTotal));

  // Budget progress
  if (budget > 0) {
    const pct = Math.min((totalUSD / budget) * 100, 100).toFixed(0);
    const bar = document.getElementById('budgetBar');
    const label = document.getElementById('budgetLabel');
    if (bar) { bar.style.width = pct + '%'; bar.style.background = pct > 80 ? '#ef4444' : pct > 60 ? '#f59e0b' : '#10b981'; }
    if (label) label.textContent = `$${fmt(totalUSD)} / $${fmt(budget)} (${pct}% used)`;
  }

  // Recent expenses
  renderRecentExpenses(expenses.slice(0, 5));

  // Charts
  renderSpendingChart();
  renderCategoryDonut();
}

function renderRecentExpenses(expenses) {
  const container = document.getElementById('recentExpenses');
  if (!container) return;

  if (expenses.length === 0) {
    container.innerHTML = `<div class="table-empty"><div class="empty-icon">💸</div><p>No expenses yet. Add your first one!</p></div>`;
    return;
  }

  container.innerHTML = `
    <table class="expense-table">
      <thead><tr>
        <th>Description</th><th>Category</th><th>Date</th><th>Amount</th>
      </tr></thead>
      <tbody>
        ${expenses.map(e => `
          <tr>
            <td class="expense-desc">${escHtml(e.description)}</td>
            <td><span class="cat-chip cat-${e.category}">${CAT_LABELS[e.category] || e.category}</span></td>
            <td>${fmtDate(e.date)}</td>
            <td class="expense-amount">-$${fmt(e.amountUSD)}</td>
          </tr>`).join('')}
      </tbody>
    </table>`;
}

function renderSpendingChart() {
  const canvas = document.getElementById('spendingChart');
  if (!canvas) return;
  if (State.charts.spending) { State.charts.spending.destroy(); }

  // Group by month
  const monthMap = {};
  State.expenses.forEach(e => {
    const d = new Date(e.date);
    const key = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;
    monthMap[key] = (monthMap[key] || 0) + e.amountUSD;
  });

  const sorted = Object.keys(monthMap).sort().slice(-6);
  const labels = sorted.map(k => { const [y,m] = k.split('-'); return new Date(y,m-1).toLocaleString('default',{month:'short',year:'2-digit'}); });
  const values = sorted.map(k => parseFloat(monthMap[k].toFixed(2)));

  State.charts.spending = new Chart(canvas, {
    type: 'bar',
    data: {
      labels,
      datasets: [{
        label: 'Spending (USD)',
        data: values,
        backgroundColor: 'rgba(59,130,246,0.3)',
        borderColor: '#3b82f6',
        borderWidth: 2,
        borderRadius: 6,
        borderSkipped: false,
      }]
    },
    options: {
      responsive: true, maintainAspectRatio: true,
      plugins: { legend: { display: false }, tooltip: { callbacks: { label: ctx => ` $${fmt(ctx.parsed.y)}` } } },
      scales: {
        x: { grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { color: '#94a3b8', font: { size: 11 } } },
        y: { grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { color: '#94a3b8', font: { size: 11 }, callback: v => '$' + v } }
      }
    }
  });
}

function renderCategoryDonut() {
  const canvas = document.getElementById('categoryChart');
  if (!canvas) return;
  if (State.charts.category) State.charts.category.destroy();

  const catMap = {};
  State.expenses.forEach(e => { catMap[e.category] = (catMap[e.category] || 0) + e.amountUSD; });
  const cats = Object.keys(catMap);
  const vals = cats.map(c => parseFloat(catMap[c].toFixed(2)));
  const colors = cats.map(c => CAT_COLORS[c] || '#94a3b8');

  State.charts.category = new Chart(canvas, {
    type: 'doughnut',
    data: { labels: cats.map(c => CAT_LABELS[c] || c), datasets: [{ data: vals, backgroundColor: colors, borderWidth: 0, hoverOffset: 8 }] },
    options: {
      responsive: true, maintainAspectRatio: true, cutout: '72%',
      plugins: {
        legend: { display: false },
        tooltip: { callbacks: { label: ctx => { const total = vals.reduce((a,b)=>a+b,0); return ` $${fmt(ctx.parsed)} (${total > 0 ? ((ctx.parsed/total)*100).toFixed(1) : 0}%)`; } } }
      }
    }
  });

  // Legend
  const legend = document.getElementById('catLegend');
  if (legend) {
    legend.innerHTML = cats.map((c,i) => `
      <div class="legend-item">
        <span class="legend-dot" style="background:${colors[i]}"></span>
        <span>${CAT_LABELS[c] || c}</span>
        <span style="margin-left:auto;font-weight:700;color:var(--text-primary)">$${fmt(vals[i])}</span>
      </div>`).join('');
  }
}

/* ===== EXPENSES PAGE ===== */
function renderExpensesPage() {
  renderExpenseTable();
}

function renderExpenseTable() {
  const { search, category, sortBy, order } = State.expenseFilter;
  let expenses = [...State.expenses];

  if (search) expenses = expenses.filter(e => e.description.toLowerCase().includes(search.toLowerCase()) || (e.location||'').toLowerCase().includes(search.toLowerCase()));
  if (category) expenses = expenses.filter(e => e.category === category);

  expenses.sort((a, b) => {
    let va, vb;
    if (sortBy === 'amount') { va = a.amountUSD; vb = b.amountUSD; }
    else if (sortBy === 'category') { va = a.category; vb = b.category; }
    else if (sortBy === 'description') { va = a.description.toLowerCase(); vb = b.description.toLowerCase(); }
    else { va = new Date(a.date); vb = new Date(b.date); }
    return order === 'asc' ? (va > vb ? 1 : -1) : (va < vb ? 1 : -1);
  });

  const tbody = document.getElementById('expenseTbody');
  const countEl = document.getElementById('expenseTableCount');
  if (countEl) countEl.textContent = `${expenses.length} expense${expenses.length !== 1 ? 's' : ''}`;

  if (!tbody) return;
  if (expenses.length === 0) {
    tbody.innerHTML = `<tr><td colspan="7"><div class="table-empty"><div class="empty-icon">🔍</div><p>No expenses found.</p></div></td></tr>`;
    return;
  }

  tbody.innerHTML = expenses.map(e => `
    <tr>
      <td><div class="expense-desc">${escHtml(e.description)}</div>${e.location ? `<div style="font-size:0.75rem;color:var(--text-muted);margin-top:2px">📍 ${escHtml(e.location)}</div>` : ''}</td>
      <td><span class="cat-chip cat-${e.category}">${CAT_LABELS[e.category] || e.category}</span></td>
      <td>${fmtDate(e.date)}</td>
      <td>${e.currency} ${fmt(e.amount)}</td>
      <td class="expense-amount">-$${fmt(e.amountUSD)}</td>
      <td>${e.trip ? `<span class="badge badge-blue">${escHtml(e.trip.name||'Trip')}</span>` : '<span style="color:var(--text-muted)">—</span>'}</td>
      <td>
        <div class="table-actions">
          <button class="btn btn-sm btn-secondary btn-icon" title="Edit" onclick="openEditExpense('${e._id}')">✏️</button>
          <button class="btn btn-sm btn-danger btn-icon" title="Delete" onclick="deleteExpense('${e._id}')">🗑️</button>
        </div>
      </td>
    </tr>`).join('');
}

function bindSearch() {
  const searchEl = document.getElementById('expenseSearch');
  if (searchEl) {
    searchEl.addEventListener('input', (e) => {
      State.expenseFilter.search = e.target.value;
      renderExpenseTable();
    });
  }
  const catFilter = document.getElementById('categoryFilter');
  if (catFilter) {
    catFilter.addEventListener('change', (e) => {
      State.expenseFilter.category = e.target.value;
      renderExpenseTable();
    });
  }

  // Sort headers
  document.querySelectorAll('.expense-table th[data-sort]').forEach(th => {
    th.addEventListener('click', () => {
      const sort = th.dataset.sort;
      if (State.expenseFilter.sortBy === sort) State.expenseFilter.order = State.expenseFilter.order === 'asc' ? 'desc' : 'asc';
      else { State.expenseFilter.sortBy = sort; State.expenseFilter.order = 'desc'; }
      document.querySelectorAll('.expense-table th').forEach(t => t.classList.remove('sort-active'));
      th.classList.add('sort-active');
      renderExpenseTable();
    });
  });
}

/* ===== EXPENSE PANEL ===== */
function bindExpensePanel() {
  const overlay = document.getElementById('expensePanelOverlay');
  document.getElementById('addExpenseBtn')?.addEventListener('click', () => openAddExpense());
  document.getElementById('addExpenseBtnPage')?.addEventListener('click', () => openAddExpense());
  document.getElementById('closeExpensePanel')?.addEventListener('click', () => closeExpensePanel());
  overlay?.addEventListener('click', (e) => { if (e.target === overlay) closeExpensePanel(); });

  // Set today date
  const dateEl = document.getElementById('expDate');
  if (dateEl) dateEl.value = new Date().toISOString().split('T')[0];

  document.getElementById('expenseForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = e.target.querySelector('button[type="submit"]');
    const payload = {
      amount: document.getElementById('expAmount').value,
      currency: document.getElementById('expCurrency').value,
      category: document.getElementById('expCategory').value,
      description: document.getElementById('expDesc').value,
      date: document.getElementById('expDate').value,
      location: document.getElementById('expLocation').value,
      notes: document.getElementById('expNotes').value,
      trip: document.getElementById('expTrip').value || null,
    };

    try {
      btn.disabled = true;
      btn.textContent = State.editingExpense ? 'Updating…' : 'Adding…';
      Spinner.show();

      if (State.editingExpense) {
        await API.patch('/expenses/' + State.editingExpense, payload);
        Toast.success('Expense updated!');
      } else {
        await API.post('/expenses', payload);
        Toast.success('Expense added!');
      }

      await loadExpenses();
      closeExpensePanel();
      if (State.activePage === 'overview') renderOverview();
      else renderExpensesPage();
    } catch (err) {
      Toast.error(err.message);
    } finally {
      Spinner.hide();
      btn.disabled = false;
      btn.textContent = State.editingExpense ? 'Update Expense' : 'Add Expense';
    }
  });
}

function openAddExpense() {
  State.editingExpense = null;
  document.getElementById('expensePanelTitle').textContent = 'Add Expense';
  document.getElementById('expensePanelSubmit').textContent = 'Add Expense';
  document.getElementById('expenseForm').reset();
  document.getElementById('expDate').value = new Date().toISOString().split('T')[0];
  populateTripDropdown();
  document.getElementById('expensePanelOverlay').classList.add('open');
  document.body.style.overflow = 'hidden';
}

function openEditExpense(id) {
  const e = State.expenses.find(ex => ex._id === id);
  if (!e) return;
  State.editingExpense = id;
  document.getElementById('expensePanelTitle').textContent = 'Edit Expense';
  document.getElementById('expensePanelSubmit').textContent = 'Update Expense';
  document.getElementById('expAmount').value = e.amount;
  document.getElementById('expCurrency').value = e.currency;
  document.getElementById('expCategory').value = e.category;
  document.getElementById('expDesc').value = e.description;
  document.getElementById('expDate').value = new Date(e.date).toISOString().split('T')[0];
  document.getElementById('expLocation').value = e.location || '';
  document.getElementById('expNotes').value = e.notes || '';
  populateTripDropdown(e.trip?._id || e.trip);
  document.getElementById('expensePanelOverlay').classList.add('open');
  document.body.style.overflow = 'hidden';
}

function closeExpensePanel() {
  document.getElementById('expensePanelOverlay').classList.remove('open');
  document.body.style.overflow = '';
  State.editingExpense = null;
}

function populateTripDropdown(selected = '') {
  const sel = document.getElementById('expTrip');
  if (!sel) return;
  sel.innerHTML = '<option value="">— No Trip —</option>' +
    State.trips.map(t => `<option value="${t._id}" ${t._id === selected ? 'selected' : ''}>${escHtml(t.name)}</option>`).join('');
}

async function deleteExpense(id) {
  if (!confirm('Delete this expense?')) return;
  try {
    Spinner.show();
    await API.delete('/expenses/' + id);
    await loadExpenses();
    Toast.success('Expense deleted.');
    if (State.activePage === 'overview') renderOverview();
    else renderExpensesPage();
  } catch (err) {
    Toast.error(err.message);
  } finally {
    Spinner.hide();
  }
}

/* ===== TRIPS PAGE ===== */
function renderTripsPage() {
  const container = document.getElementById('tripsGrid');
  if (!container) return;

  if (State.trips.length === 0) {
    container.innerHTML = `<div class="table-empty" style="grid-column:1/-1"><div class="empty-icon">✈️</div><p>No trips yet. Create your first trip!</p></div>`;
    return;
  }

  container.innerHTML = State.trips.map(t => {
    const pct = t.budget > 0 ? Math.min((t.totalSpentUSD / t.budget) * 100, 100).toFixed(0) : 0;
    const statusColors = { upcoming: 'badge-blue', active: 'badge-green', completed: 'badge-amber' };
    const barColor = pct > 80 ? '#ef4444' : pct > 60 ? '#f59e0b' : '#10b981';

    return `
      <div class="trip-card">
        <div class="trip-card-header">
          <div class="trip-destination">📍 ${escHtml(t.destination)}</div>
          <div class="trip-name">${escHtml(t.name)}</div>
          <div class="trip-dates">📅 ${fmtDate(t.startDate)} → ${fmtDate(t.endDate)}</div>
          <span class="badge ${statusColors[t.status] || 'badge-blue'}" style="margin-top:8px;display:inline-flex">${t.status}</span>
        </div>
        <div class="trip-card-body">
          <div class="trip-budget-row">
            <div>
              <div class="trip-spent">$${fmt(t.totalSpentUSD)} spent</div>
              <div class="trip-budget-label">${t.budget > 0 ? `of $${fmt(t.budget)} budget` : 'No budget set'}</div>
            </div>
            <div style="text-align:right">
              <div style="font-size:0.85rem;font-weight:700;color:var(--text-primary)">${t.expenseCount} expense${t.expenseCount !== 1 ? 's' : ''}</div>
            </div>
          </div>
          ${t.budget > 0 ? `
            <div class="progress-bar-wrap">
              <div class="progress-bar" style="width:${pct}%;background:${barColor}"></div>
            </div>
            <div style="font-size:0.75rem;color:var(--text-muted);margin-top:4px">${pct}% of budget used</div>
          ` : ''}
        </div>
        <div class="trip-card-footer">
          <button class="btn btn-sm btn-secondary" onclick="openEditTrip('${t._id}')">✏️ Edit</button>
          <button class="btn btn-sm btn-danger" onclick="deleteTrip('${t._id}')">🗑️ Delete</button>
        </div>
      </div>`;
  }).join('');
}

function bindTripPanel() {
  document.getElementById('addTripBtn')?.addEventListener('click', openAddTrip);
  document.getElementById('closeTripPanel')?.addEventListener('click', closeTripPanel);
  document.getElementById('tripPanelOverlay')?.addEventListener('click', (e) => { if (e.target.id === 'tripPanelOverlay') closeTripPanel(); });

  document.getElementById('tripForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = e.target.querySelector('button[type="submit"]');
    const payload = {
      name: document.getElementById('tripName').value,
      destination: document.getElementById('tripDest').value,
      startDate: document.getElementById('tripStart').value,
      endDate: document.getElementById('tripEnd').value,
      budget: document.getElementById('tripBudget').value || 0,
      currency: document.getElementById('tripCurrency').value,
      description: document.getElementById('tripDesc').value,
      status: document.getElementById('tripStatus').value,
    };

    try {
      btn.disabled = true;
      btn.textContent = State.editingTrip ? 'Updating…' : 'Creating…';
      Spinner.show();
      if (State.editingTrip) {
        await API.patch('/trips/' + State.editingTrip, payload);
        Toast.success('Trip updated!');
      } else {
        await API.post('/trips', payload);
        Toast.success('Trip created!');
      }
      await loadTrips();
      closeTripPanel();
      renderTripsPage();
    } catch (err) {
      Toast.error(err.message);
    } finally {
      Spinner.hide();
      btn.disabled = false;
      btn.textContent = State.editingTrip ? 'Update Trip' : 'Create Trip';
    }
  });
}

function openAddTrip() {
  State.editingTrip = null;
  document.getElementById('tripPanelTitle').textContent = 'New Trip';
  document.getElementById('tripPanelSubmit').textContent = 'Create Trip';
  document.getElementById('tripForm').reset();
  document.getElementById('tripPanelOverlay').classList.add('open');
  document.body.style.overflow = 'hidden';
}

function openEditTrip(id) {
  const t = State.trips.find(tr => tr._id === id);
  if (!t) return;
  State.editingTrip = id;
  document.getElementById('tripPanelTitle').textContent = 'Edit Trip';
  document.getElementById('tripPanelSubmit').textContent = 'Update Trip';
  document.getElementById('tripName').value = t.name;
  document.getElementById('tripDest').value = t.destination;
  document.getElementById('tripStart').value = t.startDate?.split('T')[0] || '';
  document.getElementById('tripEnd').value = t.endDate?.split('T')[0] || '';
  document.getElementById('tripBudget').value = t.budget || '';
  document.getElementById('tripCurrency').value = t.currency || 'USD';
  document.getElementById('tripDesc').value = t.description || '';
  document.getElementById('tripStatus').value = t.status || 'upcoming';
  document.getElementById('tripPanelOverlay').classList.add('open');
  document.body.style.overflow = 'hidden';
}

function closeTripPanel() {
  document.getElementById('tripPanelOverlay').classList.remove('open');
  document.body.style.overflow = '';
  State.editingTrip = null;
}

async function deleteTrip(id) {
  if (!confirm('Delete this trip and all its expenses?')) return;
  try {
    Spinner.show();
    await API.delete('/trips/' + id);
    await Promise.all([loadTrips(), loadExpenses()]);
    Toast.success('Trip deleted.');
    renderTripsPage();
  } catch (err) {
    Toast.error(err.message);
  } finally {
    Spinner.hide();
  }
}

/* ===== ANALYTICS PAGE ===== */
function renderAnalyticsPage() {
  const expenses = State.expenses;

  // Category breakdown
  const catMap = {};
  expenses.forEach(e => { catMap[e.category] = (catMap[e.category] || 0) + e.amountUSD; });
  const totalUSD = Object.values(catMap).reduce((a,b) => a+b, 0);
  const sorted = Object.entries(catMap).sort((a,b) => b[1]-a[1]);

  const breakdown = document.getElementById('catBreakdown');
  if (breakdown) {
    breakdown.innerHTML = sorted.map(([cat, amount]) => {
      const pct = totalUSD > 0 ? ((amount/totalUSD)*100).toFixed(1) : 0;
      return `
        <div class="cat-row">
          <div class="cat-row-label"><span class="cat-chip cat-${cat}" style="font-size:0.72rem">${CAT_LABELS[cat]||cat}</span></div>
          <div class="cat-row-bar">
            <div class="progress-bar-wrap">
              <div class="progress-bar" style="width:${pct}%;background:${CAT_COLORS[cat]||'#94a3b8'}"></div>
            </div>
          </div>
          <div class="cat-row-amount">$${fmt(amount)}</div>
        </div>`;
    }).join('');
  }

  // Monthly trend chart
  renderMonthlyTrend();
  // Top expenses
  renderTopExpenses();
}

function renderMonthlyTrend() {
  const canvas = document.getElementById('monthlyChart');
  if (!canvas) return;
  if (State.charts.monthly) State.charts.monthly.destroy();

  const monthMap = {};
  State.expenses.forEach(e => {
    const d = new Date(e.date);
    const key = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;
    monthMap[key] = (monthMap[key] || 0) + e.amountUSD;
  });

  const sorted = Object.keys(monthMap).sort().slice(-12);
  const labels = sorted.map(k => { const [y,m] = k.split('-'); return new Date(y,m-1).toLocaleString('default',{month:'short',year:'2-digit'}); });
  const values = sorted.map(k => parseFloat(monthMap[k].toFixed(2)));

  State.charts.monthly = new Chart(canvas, {
    type: 'line',
    data: {
      labels,
      datasets: [{
        label: 'Monthly Spend',
        data: values,
        borderColor: '#3b82f6',
        backgroundColor: 'rgba(59,130,246,0.1)',
        borderWidth: 2.5,
        pointBackgroundColor: '#3b82f6',
        pointRadius: 5,
        pointHoverRadius: 7,
        fill: true,
        tension: 0.4
      }]
    },
    options: {
      responsive: true, maintainAspectRatio: true,
      plugins: { legend: { display: false }, tooltip: { callbacks: { label: ctx => ` $${fmt(ctx.parsed.y)}` } } },
      scales: {
        x: { grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { color: '#94a3b8', font: { size: 11 } } },
        y: { grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { color: '#94a3b8', font: { size: 11 }, callback: v => '$' + v } }
      }
    }
  });
}

function renderTopExpenses() {
  const top = [...State.expenses].sort((a,b) => b.amountUSD - a.amountUSD).slice(0,5);
  const el = document.getElementById('topExpensesList');
  if (!el) return;
  if (top.length === 0) {
    el.innerHTML = '<div style="text-align:center;color:var(--text-muted);padding:20px;">No expenses logged yet.</div>';
    return;
  }
  el.innerHTML = top.map((e,i) => `
    <div style="display:flex;align-items:center;gap:12px;padding:12px 0;border-bottom:1px solid var(--border-light)">
      <div style="width:28px;height:28px;border-radius:50%;background:var(--bg-surface2);display:flex;align-items:center;justify-content:center;font-size:0.8rem;font-weight:700;color:var(--text-muted);flex-shrink:0">${i+1}</div>
      <div style="flex:1">
        <div style="font-size:0.875rem;font-weight:600;color:var(--text-primary)">${escHtml(e.description)}</div>
        <div style="font-size:0.75rem;color:var(--text-muted)">${fmtDate(e.date)} • ${CAT_LABELS[e.category]||e.category}</div>
      </div>
      <div style="font-weight:700;color:#f87171;font-size:0.95rem">$${fmt(e.amountUSD)}</div>
    </div>`).join('');
}

/* ===== PROFILE PAGE ===== */
function renderProfilePage() {
  const u = State.currentUser;
  if (!u) return;
  const nameInput = document.getElementById('profileName');
  if (nameInput) nameInput.value = u.name || '';
  const currencyInput = document.getElementById('profileCurrency');
  if (currencyInput) currencyInput.value = u.currency || 'USD';
  const budgetInput = document.getElementById('profileBudget');
  if (budgetInput) budgetInput.value = u.totalBudget || 0;

  const initials = u.name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0,2);
  const avatarEl = document.getElementById('profileAvatar');
  if (avatarEl) avatarEl.textContent = initials;

  document.getElementById('profileDisplayName').textContent = u.name || '';
  document.getElementById('profileDisplayEmail').textContent = u.email || '';
  document.getElementById('profileExpCount').textContent = State.expenses.length;
  document.getElementById('profileTripCount').textContent = State.trips.length;
  document.getElementById('profileTotalSpent').textContent = '$' + fmt(State.expenses.reduce((s,e) => s+e.amountUSD, 0));
}

function bindProfilePage() {
  document.getElementById('profileForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = e.target.querySelector('button[type="submit"]');
    const payload = {
      name: document.getElementById('profileName').value,
      currency: document.getElementById('profileCurrency').value,
      totalBudget: parseFloat(document.getElementById('profileBudget').value) || 0
    };
    try {
      btn.disabled = true; btn.textContent = 'Saving…'; Spinner.show();
      const data = await API.patch('/auth/profile', payload);
      Auth.setSession(Auth.getToken(), data.user);
      State.currentUser = data.user;
      renderUserInfo();
      Toast.success('Profile updated!');
    } catch (err) { Toast.error(err.message); }
    finally { Spinner.hide(); btn.disabled = false; btn.textContent = 'Save Changes'; }
  });

  document.getElementById('passwordForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = e.target.querySelector('button[type="submit"]');
    const newPwd = document.getElementById('newPassword').value;
    const confirm = document.getElementById('confirmNewPassword').value;
    if (newPwd !== confirm) { Toast.error('Passwords do not match!'); return; }
    try {
      btn.disabled = true; btn.textContent = 'Changing…'; Spinner.show();
      await API.patch('/auth/change-password', {
        currentPassword: document.getElementById('currentPassword').value,
        newPassword: newPwd
      });
      Toast.success('Password changed!');
      e.target.reset();
    } catch (err) { Toast.error(err.message); }
    finally { Spinner.hide(); btn.disabled = false; btn.textContent = 'Change Password'; }
  });
}

/* ===== DSA PAGE ===== */
function renderDSAPage() { /* static, already in HTML */ }
function bindDSAPage() {
  document.querySelectorAll('.dsa-tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.dsa-tab-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      document.querySelectorAll('.dsa-content').forEach(c => c.classList.add('hidden'));
      document.getElementById('dsa-' + btn.dataset.dsa)?.classList.remove('hidden');
    });
  });
}

/* ===== HELPERS ===== */
const fmt = (n) => parseFloat(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmtDate = (d) => d ? new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '—';
const setEl = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
const escHtml = (str) => String(str || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
