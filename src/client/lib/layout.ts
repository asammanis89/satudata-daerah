import '../styles/app.css';
import type { Role } from '../../shared/constants';
import { ROLE_LABELS } from '../../shared/constants';
import { api } from './api';
import { $, confirmDialog, html, raw, setHtml, showError, toast } from './dom';

export interface CurrentUser {
  id: number;
  name: string;
  email: string;
  role: Role;
}

interface NavItem {
  key: string;
  label: string;
  href: string;
  roles: Role[];
}

const ALL: Role[] = ['admin', 'walidata', 'produsen'];
const NAV: NavItem[] = [
  { key: 'dashboard', label: 'Dasbor', href: '/app/dashboard.html', roles: ALL },
  { key: 'datasets', label: 'Kelola dataset', href: '/app/datasets.html', roles: ALL },
  { key: 'topics', label: 'Topik', href: '/app/topics.html', roles: ['admin', 'walidata'] },
  { key: 'organizations', label: 'Produsen data', href: '/app/organizations.html', roles: ['admin', 'walidata'] },
  { key: 'users', label: 'Manajemen akun', href: '/app/users.html', roles: ['admin'] },
  { key: 'activity', label: 'Log aktivitas', href: '/app/activity.html', roles: ['admin'] },
  { key: 'account', label: 'Akun & kata sandi', href: '/app/account.html', roles: ALL },
  { key: 'portal', label: 'Portal publik ↗', href: '/katalog.html', roles: ALL },
];

export const DEMO_NOTICE = 'Demo portofolio independen — bukan sistem resmi pemerintah. Seluruh data bersifat sintetis.';

/**
 * Renders the authenticated app shell (banner, masthead, task tabs) and returns the signed-in user.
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

  // Same masthead as the public portal (one publication, two rooms); tasks sit in a tab row under it.
  setHtml(
    document.body,
    html`<a class="visually-hidden-focusable btn btn-light position-absolute m-2" href="#main">Lewati ke konten</a>
    <div class="demo-banner" role="note">${DEMO_NOTICE}</div>
    <header class="masthead"><div class="container">
      <a class="logo" href="/app/dashboard.html" aria-label="Ruang kerja SatuData Daerah — dasbor"><img src="/brand/logo.svg" alt="SatuData Daerah" width="180" height="36" /></a>
      <span class="kicker d-none d-md-inline">Ruang kerja data</span>
      <div class="workspace-user">
        <span class="text-end lh-sm d-none d-sm-block"><span class="fw-semibold d-block">${user.name}</span><span class="text-muted">${ROLE_LABELS[user.role]}</span></span>
        <button class="btn btn-light btn-sm" id="logout">Keluar</button>
      </div>
    </div></header>
    <nav class="workspace-nav" aria-label="Navigasi ruang kerja"><div class="container">
      ${items.map((i) => html`<a class="${i.key === activeKey ? 'active' : ''}" href="${i.href}" ${i.key === activeKey ? raw('aria-current="page"') : ''}>${i.label}</a>`)}
    </div></nav>
    <main class="container workspace-main" id="main" tabindex="-1"></main>`,
  );
  const main = $('#main')!;
  main.append(pageContent);
  pageContent.hidden = false;
  document.body.append(...keep);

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

/** Masthead + footer for the public pages (home, catalogue, dataset, API reference, sign-in). API sits in the footer, not the main nav. */
export function mountPublic(activeKey: string) {
  const page = $('#page')!;
  page.remove();
  const keep = [...document.body.children].filter((el) => el.tagName !== 'SCRIPT');
  const links = [
    ['katalog', '/katalog.html', 'Katalog data'],
    ['topik', '/#topik', 'Topik'],
  ];
  const year = new Date().getFullYear();
  setHtml(
    document.body,
    html`<a class="visually-hidden-focusable btn btn-light position-absolute m-2" href="#main">Lewati ke konten</a>
    <div class="demo-banner" role="note">${DEMO_NOTICE}</div>
    <header class="masthead"><div class="container">
      <a class="logo" href="/" aria-label="SatuData Daerah — beranda"><img src="/brand/logo.svg" alt="SatuData Daerah" width="180" height="36" /></a>
      <nav aria-label="Navigasi publik">
        ${links.map(([key, href, label]) => html`<a href="${href}" class="${key === activeKey ? 'active' : ''}" ${key === activeKey ? raw('aria-current="page"') : ''}>${label}</a>`)}
        <a href="/masuk.html" class="signin ${activeKey === 'masuk' ? 'active' : ''}" id="signin-link">Masuk</a>
      </nav>
    </div></header>
    <main id="main" tabindex="-1"></main>
    <footer class="site-footer"><div class="container"><div class="row g-4">
      <div class="col-md-5"><img src="/brand/logo.svg" alt="SatuData Daerah" width="160" height="32" class="mb-2" />
        <p class="mb-0">Proyek portofolio independen. Semua dataset adalah data sintetis untuk wilayah fiktif "Kabupaten Contoh".
        Tidak terhubung dengan portal Satu Data Indonesia atau instansi pemerintah mana pun.</p></div>
      <div class="col-6 col-md-3"><h2>Data</h2><ul><li><a href="/katalog.html">Katalog data</a></li><li><a href="/katalog.html?sort=popular">Paling banyak diunduh</a></li><li><a href="/#topik">Indeks topik</a></li></ul></div>
      <div class="col-6 col-md-4"><h2>Untuk pengembang</h2><ul><li><a href="/api.html">API data terbuka</a></li><li><a href="/api/v1/datasets" class="mono">/api/v1/datasets</a></li><li><a href="/masuk.html">Ruang kerja produsen data</a></li></ul></div>
    </div><p class="small text-muted mt-4 mb-0">© ${year} · demo portofolio · data sintetis</p></div></footer>`,
  );
  $('#main')!.append(page);
  page.hidden = false;
  document.body.append(...keep);
  // Show "Dasbor" instead of "Masuk" when already signed in.
  api<{ user: CurrentUser }>('/auth/me', { redirectOn401: false })
    .then(() => {
      const login = document.querySelector<HTMLAnchorElement>('#signin-link');
      if (login) {
        login.href = '/app/dashboard.html';
        login.textContent = 'Ruang kerja';
      }
    })
    .catch(() => undefined);
}
