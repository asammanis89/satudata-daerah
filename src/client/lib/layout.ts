import '../styles/app.css';
import type { Role } from '../../shared/constants';
import { ROLE_LABELS } from '../../shared/constants';
import { api } from './api';
import { startMotion } from './motion';
import { startOverflowMenus } from './overflow';
import { initTheme, themeToggleButton } from './theme';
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
}

const ALL: Role[] = ['admin', 'walidata', 'produsen'];
const NAV: NavItem[] = [
  { key: 'dashboard', label: 'Dasbor', icon: 'grid-1x2-fill', href: '/app/dashboard.html', roles: ALL },
  { key: 'datasets', label: 'Kelola Dataset', icon: 'database-fill', href: '/app/datasets.html', roles: ALL },
  { key: 'topics', label: 'Topik', icon: 'tags-fill', href: '/app/topics.html', roles: ['admin', 'walidata'] },
  { key: 'organizations', label: 'Produsen Data', icon: 'building-fill', href: '/app/organizations.html', roles: ['admin', 'walidata'] },
  { key: 'users', label: 'Akun', icon: 'people-fill', href: '/app/users.html', roles: ['admin'] },
  { key: 'activity', label: 'Log Aktivitas', icon: 'clock-history', href: '/app/activity.html', roles: ['admin'] },
  { key: 'site', label: 'Tampilan Situs', icon: 'palette-fill', href: '/app/site.html', roles: ['admin'] },
  { key: 'account', label: 'Kata Sandi', icon: 'shield-lock-fill', href: '/app/account.html', roles: ALL },
  { key: 'portal', label: 'Portal Publik', icon: 'globe2', href: '/', roles: ALL },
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

  // Same header + blue pill bar as the public portal; the pill bar carries the workspace tasks.
  setHtml(
    document.body,
    html`<a class="visually-hidden-focusable btn btn-light position-absolute m-2" href="#main">Lewati ke konten</a>
    <div class="demo-banner" role="note">${DEMO_NOTICE}</div>
    <header class="site-top"><div class="container">
      <a class="logo" href="/app/dashboard.html" aria-label="Ruang kerja SatuData Daerah — dasbor"><img class="logo-light" src="/brand/logo.svg" alt="SatuData Daerah" width="200" height="40" /><img class="logo-dark" src="/brand/logo-on-dark.svg" alt="" width="200" height="40" /></a>
      <span class="badge-soft d-none d-md-inline">Ruang Kerja Data</span>
      <div class="actions workspace-user">
        ${themeToggleButton()}
        <span class="text-end lh-sm d-none d-sm-block"><span class="fw-semibold d-block">${user.name}</span><span class="text-muted small">${ROLE_LABELS[user.role]}</span></span>
        <span class="avatar" aria-hidden="true">${initials(user.name)}</span>
        <button class="btn btn-light btn-sm" id="logout"><i class="bi bi-box-arrow-right me-1" aria-hidden="true"></i>Keluar</button>
      </div>
    </div></header>
    <div class="pillbar-wrap"><div class="container"><nav class="pillbar" aria-label="Navigasi ruang kerja">
      ${items.map((i) => html`<a class="${i.key === activeKey ? 'active' : ''}" href="${i.href}" ${i.key === activeKey ? raw('aria-current="page"') : ''}><i class="bi bi-${i.icon}" aria-hidden="true"></i>${i.label}</a>`)}
    </nav></div></div>
    <main class="container workspace-main" id="main" tabindex="-1"></main>`,
  );
  const main = $('#main')!;
  main.append(pageContent);
  pageContent.hidden = false;
  document.body.append(...keep);
  initTheme();
  startMotion();
  startOverflowMenus();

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
    ['home', '/', 'house-door-fill', 'Beranda'],
    ['katalog', '/katalog.html', 'grid-3x3-gap-fill', 'Katalog Data'],
    ['topik', '/#topik', 'tags-fill', 'Topik'],
    ['populer', '/katalog.html?sort=popular', 'fire', 'Terpopuler'],
    ['tentang', '/tentang.html', 'info-circle-fill', 'Tentang'],
  ];
  const year = new Date().getFullYear();
  setHtml(
    document.body,
    html`<a class="visually-hidden-focusable btn btn-light position-absolute m-2" href="#main">Lewati ke konten</a>
    <div class="demo-banner" role="note">${DEMO_NOTICE}</div>
    <header class="site-top"><div class="container">
      <a class="logo" href="/" aria-label="SatuData Daerah — beranda"><img class="logo-light" src="/brand/logo.svg" alt="SatuData Daerah" width="200" height="40" /><img class="logo-dark" src="/brand/logo-on-dark.svg" alt="" width="200" height="40" /></a>
      <div class="actions">${themeToggleButton()}<a href="/masuk.html" class="btn btn-accent btn-sm px-3" id="signin-link"><i class="bi bi-person-circle me-1" aria-hidden="true"></i>Masuk</a></div>
    </div></header>
    <div class="pillbar-wrap"><div class="container"><nav class="pillbar" aria-label="Navigasi publik">
      ${links.map(([key, href, icon, label]) => html`<a href="${href}" class="${key === activeKey ? 'active' : ''}" ${key === activeKey ? raw('aria-current="page"') : ''}><i class="bi bi-${icon}" aria-hidden="true"></i>${label}</a>`)}
      <form action="/katalog.html" role="search"><i class="bi bi-search" aria-hidden="true"></i><label class="visually-hidden" for="nav-q">Cari dataset</label><input id="nav-q" name="q" type="search" placeholder="Cari dataset…" maxlength="100" /></form>
    </nav></div></div>
    <main id="main" tabindex="-1"></main>
    <footer class="site-footer"><div class="container"><div class="row g-4">
      <div class="col-md-5"><img src="/brand/logo-on-dark.svg" alt="SatuData Daerah" width="190" height="38" class="mb-3" />
        <p class="mb-0">Proyek portofolio independen. Semua dataset adalah data sintetis untuk wilayah fiktif "Kabupaten Contoh".
        Tidak terhubung dengan portal Satu Data Indonesia atau instansi pemerintah mana pun.</p></div>
      <div class="col-6 col-md-3"><h2>Jelajahi</h2><ul><li><a href="/katalog.html">Katalog data</a></li><li><a href="/katalog.html?sort=popular">Paling banyak diunduh</a></li><li><a href="/#topik">Topik</a></li></ul></div>
      <div class="col-6 col-md-4"><h2>Lainnya</h2><ul><li><a href="/tentang.html">Tentang aplikasi ini</a></li><li><a href="/masuk.html">Masuk untuk produsen data</a></li><li><a href="/api.html">Untuk pengembang aplikasi</a></li></ul></div>
    </div><div class="bottom d-flex flex-wrap justify-content-between gap-2"><span>© ${year} SatuData Daerah · demo portofolio</span><span>Foto banner: Silas Baisch / Unsplash</span></div></div></footer>`,
  );
  $('#main')!.append(page);
  page.hidden = false;
  document.body.append(...keep);
  initTheme();
  startMotion();
  startOverflowMenus();
  // Show "Dasbor" instead of "Masuk" when already signed in.
  api<{ user: CurrentUser }>('/auth/me', { redirectOn401: false })
    .then(() => {
      const login = document.querySelector<HTMLAnchorElement>('#signin-link');
      if (login) {
        login.href = '/app/dashboard.html';
        setHtml(login, html`<i class="bi bi-grid-1x2-fill me-1" aria-hidden="true"></i>Ruang Kerja`);
      }
    })
    .catch(() => undefined);
}
