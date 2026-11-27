import '../styles/app.css';
import type { Role } from '../../shared/constants';
import { ROLE_LABELS } from '../../shared/constants';
import { api } from './api';
import { $, confirmDialog, html, initials, raw, setHtml, showError, toast } from './dom';

export interface CurrentUser {
  id: number;
  name: string;
  email: string;
  role: Role;
}

interface NavItem {
  key: string;
  label: string;
  icon: string;
  href: string;
  roles: Role[];
  section: string;
}

const NAV: NavItem[] = [
  { key: 'dashboard', label: 'Dasbor', icon: 'grid-1x2', href: '/app/dashboard.html', roles: ['admin', 'walidata', 'produsen'], section: 'Utama' },
  { key: 'datasets', label: 'Kelola Dataset', icon: 'database', href: '/app/datasets.html', roles: ['admin', 'walidata', 'produsen'], section: 'Data' },
  { key: 'portal', label: 'Lihat Portal Publik', icon: 'box-arrow-up-right', href: '/katalog.html', roles: ['admin', 'walidata', 'produsen'], section: 'Data' },
  { key: 'topics', label: 'Topik', icon: 'tags', href: '/app/topics.html', roles: ['admin', 'walidata'], section: 'Data Master' },
  { key: 'organizations', label: 'Produsen Data', icon: 'building', href: '/app/organizations.html', roles: ['admin', 'walidata'], section: 'Data Master' },
  { key: 'users', label: 'Manajemen Akun', icon: 'person-gear', href: '/app/users.html', roles: ['admin'], section: 'Administrasi' },
  { key: 'activity', label: 'Log Aktivitas', icon: 'clock-history', href: '/app/activity.html', roles: ['admin'], section: 'Administrasi' },
  { key: 'account', label: 'Akun & Kata Sandi', icon: 'shield-lock', href: '/app/account.html', roles: ['admin', 'walidata', 'produsen'], section: 'Akun' },
];

export const DEMO_NOTICE = 'Demo portofolio independen — bukan sistem resmi pemerintah. Seluruh data bersifat sintetis.';

/**
 * Renders the authenticated app shell (banner, sidebar, top bar) and returns the signed-in user.
 * Pages pass the roles allowed to view them; others are sent to the dashboard (the API enforces this too).
 */
export async function mountApp(activeKey: string, allowed: Role[] = ['admin', 'walidata', 'produsen']): Promise<{ user: CurrentUser; content: HTMLElement }> {
  let user: CurrentUser;
  try {
    user = (await api<{ user: CurrentUser }>('/auth/me')).user;
  } catch (error) {
    showError(error);
    throw error;
  }
  if (!allowed.includes(user.role)) {
    location.replace('/app/dashboard.html');
    throw new Error('forbidden');
  }

  const pageContent = $('#page')!;
  pageContent.remove();
  // Keep page-level siblings such as modal dialogs; they are re-attached after the shell is rendered.
  const keep = [...document.body.children].filter((el) => el.tagName !== 'SCRIPT');
  const items = NAV.filter((item) => item.roles.includes(user.role));
  const sections = [...new Set(items.map((i) => i.section))];

  setHtml(
    document.body,
    html`<a class="visually-hidden-focusable btn btn-light position-absolute m-2" href="#main">Lewati ke konten</a>
    <div class="demo-banner" role="note"><i class="bi bi-info-circle me-1" aria-hidden="true"></i>${DEMO_NOTICE}</div>
    <div class="app-shell">
      <aside class="sidebar" id="sidebar" aria-label="Navigasi utama">
        <a class="brand" href="/app/dashboard.html"><img src="/brand/icon.svg" class="brand-icon" width="38" height="38" alt="" />
          <span><span class="brand-name d-block">SatuData Daerah</span><span class="brand-sub">Ruang Kerja Data</span></span></a>
        <nav>
          ${sections.map(
            (section) => html`<div class="nav-section">${section}</div>
              ${items
                .filter((i) => i.section === section)
                .map(
                  (i) => html`<a class="nav-link ${i.key === activeKey ? 'active' : ''}" href="${i.href}" ${i.key === activeKey ? raw('aria-current="page"') : ''}>
                    <i class="bi bi-${i.icon}" aria-hidden="true"></i>${i.label}</a>`,
                )}`,
          )}
        </nav>
        <div class="sidebar-footer">Portofolio · data sintetis<br />v0.1</div>
      </aside>
      <div class="main">
        <header class="topbar">
          <button class="btn btn-light d-lg-none" id="menu-toggle" aria-controls="sidebar" aria-expanded="false" aria-label="Buka menu"><i class="bi bi-list fs-5"></i></button>
          <div class="ms-auto d-flex align-items-center gap-2">
            <div class="text-end d-none d-sm-block lh-sm">
              <div class="fw-semibold small">${user.name}</div>
              <div class="text-muted" style="font-size:.75rem">${ROLE_LABELS[user.role]}</div>
            </div>
            <span class="avatar" aria-hidden="true">${initials(user.name)}</span>
            <button class="btn btn-outline-secondary btn-sm ms-1" id="logout"><i class="bi bi-box-arrow-right" aria-hidden="true"></i><span class="d-none d-md-inline ms-1">Keluar</span></button>
          </div>
        </header>
        <main class="content" id="main" tabindex="-1"></main>
      </div>
    </div>`,
  );
  const main = $('#main')!;
  main.append(pageContent);
  pageContent.hidden = false;
  document.body.append(...keep);

  // Mobile drawer
  const sidebar = $('#sidebar')!;
  const toggle = $<HTMLButtonElement>('#menu-toggle')!;
  const close = () => {
    sidebar.classList.remove('open');
    toggle.setAttribute('aria-expanded', 'false');
    $('.sidebar-backdrop')?.remove();
  };
  toggle.addEventListener('click', () => {
    sidebar.classList.add('open');
    toggle.setAttribute('aria-expanded', 'true');
    const backdrop = document.createElement('div');
    backdrop.className = 'sidebar-backdrop';
    backdrop.addEventListener('click', close);
    document.body.append(backdrop);
  });
  document.addEventListener('keydown', (e) => e.key === 'Escape' && close());

  $('#logout')!.addEventListener('click', async () => {
    if (!(await confirmDialog({ title: 'Keluar', message: 'Akhiri sesi Anda sekarang?', confirmText: 'Keluar', danger: false }))) return;
    try {
      await api('/auth/logout', { method: 'POST' });
      location.href = '/masuk.html?logout=1';
    } catch (error) {
      showError(error);
    }
  });

  const flash = sessionStorage.getItem('flash');
  if (flash) {
    sessionStorage.removeItem('flash');
    toast(flash);
  }
  return { user, content: pageContent };
}

/** Show a success toast on the next page (used after redirects). */
export function flashNext(message: string) {
  sessionStorage.setItem('flash', message);
}

/** Header + footer for the public pages (landing, report form, tracking, statistics, login, registration). */
export function mountPublic(activeKey: string) {
  const page = $('#page')!;
  page.remove();
  const keep = [...document.body.children].filter((el) => el.tagName !== 'SCRIPT');
  const links = [
    ['katalog', '/katalog.html', 'Katalog Data'],
    ['api', '/api.html', 'API'],
    ['masuk', '/masuk.html', 'Masuk'],
  ];
  setHtml(
    document.body,
    html`<a class="visually-hidden-focusable btn btn-light position-absolute m-2" href="#main">Lewati ke konten</a>
    <div class="demo-banner" role="note"><i class="bi bi-info-circle me-1" aria-hidden="true"></i>${DEMO_NOTICE}</div>
    <header class="site-header"><div class="container">
      <a class="logo" href="/" aria-label="SatuData Daerah — beranda"><img src="/brand/logo.svg" alt="SatuData Daerah" width="200" height="40" /></a>
      <nav class="site-nav" aria-label="Navigasi publik">
        ${links.map(([key, href, label]) => html`<a href="${href}" class="${key === activeKey ? 'active' : ''}" ${key === activeKey ? raw('aria-current="page"') : ''}>${label}</a>`)}
      </nav>
    </div></header>
    <main id="main" tabindex="-1"></main>
    <footer class="site-footer"><div class="container d-flex flex-wrap justify-content-between gap-2">
      <span>SatuData Daerah · proyek portofolio independen · data sintetis untuk "Kabupaten Contoh"</span>
      <span>Tidak terhubung dengan portal Satu Data Indonesia atau instansi pemerintah mana pun.</span>
    </div></footer>`,
  );
  $('#main')!.append(page);
  page.hidden = false;
  document.body.append(...keep);
  // Show "Dasbor" instead of "Masuk" when already signed in.
  api<{ user: CurrentUser }>('/auth/me', { redirectOn401: false })
    .then(() => {
      const login = document.querySelector<HTMLAnchorElement>('.site-nav a[href="/masuk.html"]');
      if (login) {
        login.href = '/app/dashboard.html';
        login.textContent = 'Dasbor';
      }
    })
    .catch(() => undefined);
}
