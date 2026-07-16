/* ===== API UTILITY ===== */
const API = (() => {
  const BASE = '/api';

  const getToken = () => localStorage.getItem('tt_token');

  const headers = (extra = {}) => ({
    'Content-Type': 'application/json',
    ...(getToken() ? { Authorization: `Bearer ${getToken()}` } : {}),
    ...extra
  });

  const request = async (method, path, body = null) => {
    const opts = { method, headers: headers() };
    if (body) opts.body = JSON.stringify(body);
    const res = await fetch(BASE + path, opts);
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Request failed');
    return data;
  };

  return {
    get: (path) => request('GET', path),
    post: (path, body) => request('POST', path, body),
    patch: (path, body) => request('PATCH', path, body),
    delete: (path) => request('DELETE', path),
  };
})();

/* ===== TOAST ===== */
const Toast = (() => {
  let container;
  const init = () => {
    container = document.createElement('div');
    container.className = 'toast-container';
    document.body.appendChild(container);
  };
  const show = (message, type = 'info', duration = 4000) => {
    if (!container) init();
    const icons = { success: '✅', error: '❌', info: 'ℹ️', warning: '⚠️' };
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.innerHTML = `<span class="toast-icon">${icons[type]}</span><span>${message}</span>`;
    container.appendChild(toast);
    toast.addEventListener('click', () => remove(toast));
    setTimeout(() => remove(toast), duration);
    return toast;
  };
  const remove = (toast) => {
    toast.classList.add('removing');
    toast.addEventListener('animationend', () => toast.remove());
  };
  return { show, success: (m) => show(m, 'success'), error: (m) => show(m, 'error'), info: (m) => show(m, 'info') };
})();

/* ===== SPINNER ===== */
const Spinner = (() => {
  let overlay;
  const init = () => {
    overlay = document.createElement('div');
    overlay.className = 'spinner-overlay';
    overlay.innerHTML = '<div class="spinner"></div>';
    document.body.appendChild(overlay);
  };
  return {
    show: () => { if (!overlay) init(); overlay.classList.add('show'); },
    hide: () => { if (overlay) overlay.classList.remove('show'); }
  };
})();

/* ===== AUTH STORE ===== */
const Auth = (() => {
  const TOKEN_KEY = 'tt_token';
  const USER_KEY = 'tt_user';

  return {
    setSession: (token, user) => {
      localStorage.setItem(TOKEN_KEY, token);
      localStorage.setItem(USER_KEY, JSON.stringify(user));
    },
    clearSession: () => {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(USER_KEY);
    },
    getToken: () => localStorage.getItem(TOKEN_KEY),
    getUser: () => {
      const u = localStorage.getItem(USER_KEY);
      return u ? JSON.parse(u) : null;
    },
    isLoggedIn: () => !!localStorage.getItem(TOKEN_KEY)
  };
})();

/* ===== MODAL ===== */
const Modal = (() => {
  const open = (id) => {
    const el = document.getElementById(id);
    if (el) { el.classList.add('open'); document.body.style.overflow = 'hidden'; }
  };
  const close = (id) => {
    const el = document.getElementById(id);
    if (el) { el.classList.remove('open'); document.body.style.overflow = ''; }
  };
  const closeAll = () => {
    document.querySelectorAll('.modal-overlay.open').forEach(m => {
      m.classList.remove('open');
    });
    document.body.style.overflow = '';
  };
  return { open, close, closeAll };
})();

/* ===== AUTH MODAL LOGIC ===== */
document.addEventListener('DOMContentLoaded', () => {
  // Navbar scroll effect
  const navbar = document.querySelector('.navbar');
  if (navbar) {
    window.addEventListener('scroll', () => {
      navbar.classList.toggle('scrolled', window.scrollY > 40);
    });
  }

  // Auth tabs
  document.querySelectorAll('.auth-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      const target = tab.dataset.tab;
      document.querySelectorAll('.auth-tab').forEach(t => t.classList.toggle('active', t.dataset.tab === target));
      document.querySelectorAll('.auth-form').forEach(f => f.classList.toggle('active', f.id === target + 'Form'));
    });
  });

  // Toggle password visibility
  document.querySelectorAll('.toggle-pass').forEach(btn => {
    btn.addEventListener('click', () => {
      const input = btn.previousElementSibling;
      if (input.type === 'password') { input.type = 'text'; btn.textContent = '🙈'; }
      else { input.type = 'password'; btn.textContent = '👁'; }
    });
  });

  // Close modal on overlay click
  document.querySelectorAll('.modal-overlay').forEach(overlay => {
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) Modal.closeAll();
    });
  });

  // LOGIN form
  const loginForm = document.getElementById('loginForm');
  if (loginForm) {
    loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = document.getElementById('loginEmail').value.trim();
      const password = document.getElementById('loginPassword').value;
      const btn = loginForm.querySelector('button[type="submit"]');

      try {
        btn.disabled = true;
        btn.textContent = 'Signing in…';
        Spinner.show();
        const data = await API.post('/auth/login', { email, password });
        Auth.setSession(data.token, data.user);
        Toast.success(`Welcome back, ${data.user.name}! 🎉`);
        Modal.closeAll();
        window.location.href = '/dashboard';
      } catch (err) {
        Toast.error(err.message);
        btn.disabled = false;
        btn.textContent = 'Sign In';
      } finally {
        Spinner.hide();
      }
    });
  }

  // REGISTER form
  const registerForm = document.getElementById('registerForm');
  if (registerForm) {
    registerForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const name = document.getElementById('regName').value.trim();
      const email = document.getElementById('regEmail').value.trim();
      const password = document.getElementById('regPassword').value;
      const confirm = document.getElementById('regConfirm').value;
      const btn = registerForm.querySelector('button[type="submit"]');

      if (password !== confirm) { Toast.error('Passwords do not match!'); return; }
      if (password.length < 6) { Toast.error('Password must be at least 6 characters.'); return; }

      try {
        btn.disabled = true;
        btn.textContent = 'Creating account…';
        Spinner.show();
        const data = await API.post('/auth/register', { name, email, password });
        Auth.setSession(data.token, data.user);
        Toast.success('Account created! Redirecting…');
        Modal.closeAll();
        window.location.href = '/dashboard';
      } catch (err) {
        Toast.error(err.message);
        btn.disabled = false;
        btn.textContent = 'Create Account';
      } finally {
        Spinner.hide();
      }
    });
  }

  // Smooth scroll
  document.querySelectorAll('a[href^="#"]').forEach(a => {
    a.addEventListener('click', (e) => {
      const target = document.querySelector(a.getAttribute('href'));
      if (target) { e.preventDefault(); target.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
    });
  });

  // Intersection Observer for animations
  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) { entry.target.style.opacity = '1'; entry.target.style.transform = 'translateY(0)'; }
    });
  }, { threshold: 0.1, rootMargin: '0px 0px -40px 0px' });

  document.querySelectorAll('.feature-card, .dsa-card').forEach(el => {
    el.style.opacity = '0';
    el.style.transform = 'translateY(24px)';
    el.style.transition = 'opacity 0.5s ease, transform 0.5s ease';
    observer.observe(el);
  });

  // If user is already logged in, update nav
  if (Auth.isLoggedIn()) {
    const user = Auth.getUser();
    const loginBtn = document.getElementById('navLoginBtn');
    if (loginBtn && user) {
      loginBtn.textContent = `Go to Dashboard →`;
      loginBtn.onclick = () => { window.location.href = '/dashboard'; };
    }
  }
});
