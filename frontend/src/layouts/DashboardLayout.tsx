import { useI18n } from '../i18n/I18nContext';
import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  Building2,
  ChartNoAxesCombined,
  CheckCheck,
  ChevronLeft,
  CircleHelp,
  LayoutDashboard,
  LogOut,
  Menu,
  ShieldCheck,
  Users,
  Vote,
  X,
} from 'lucide-react';
import { Brand } from '../components/common/UI';
import { AmanVoteLogo } from '../components/AmanVoteLogo';
import { LanguageSwitch } from '../components/LanguageSwitch';
import { home, useAuth } from '../hooks/useAuth';
import { demoMode } from '../services/platform';

export function DashboardLayout() {
  const { t, dir } = useI18n();
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const [large, setLarge] = useState(false);
  useEffect(() => {
    const previous = document.documentElement.style.fontSize;
    if (large) document.documentElement.style.fontSize = '125%';
    return () => {
      document.documentElement.style.fontSize = previous;
    };
  }, [large]);
  const [mobile, setMobile] = useState(
    () => window.matchMedia?.('(max-width: 900px)').matches ?? false,
  );
  const drawer = useRef<HTMLElement>(null);
  useEffect(() => {
    const media = window.matchMedia?.('(max-width: 900px)');
    if (!media) return;
    const update = () => setMobile(media.matches);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  useEffect(() => {
    if (!open || !mobile) return;
    const prior = document.activeElement as HTMLElement;
    const elements = () =>
      Array.from(drawer.current?.querySelectorAll<HTMLElement>('a,button:not(:disabled)') ?? []);
    elements()[0]?.focus();
    const keyboard = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
      if (event.key !== 'Tab') return;
      const list = elements();
      const first = list[0];
      const last = list[list.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      }
      if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    };
    document.addEventListener('keydown', keyboard);
    return () => {
      document.removeEventListener('keydown', keyboard);
      prior?.focus();
    };
  }, [open, mobile]);
  const root = user ? home(user.role) : '/login';
  const { pathname } = useLocation();
  const links =
    user?.role === 'SUPER_ADMIN'
      ? ([
          [root, t('overview'), LayoutDashboard],
          [`${root}/organizations`, t('manageOrganizations'), Building2],
          [`${root}/administrators`, t('createOrganizationAdministrator'), Users],
        ] as const)
      : user?.role === 'ADMIN'
        ? ([
            [root, t('overview'), LayoutDashboard],
            [`${root}/elections`, t('manageElections'), Vote],
            [`${root}/candidates`, t('manageCandidates'), Users],
            [`${root}/voters`, t('manageVoters'), CheckCheck],
            [`${root}/results`, t('resultsAndReports'), ChartNoAxesCombined],
          ] as const)
        : ([[root, t('myElections'), Vote]] as const);
  return (
    <div
      className={`dashboard ${large ? 'large-text' : ''} ${user?.role === 'VOTER' ? 'voter-layout' : ''}`}
      dir={dir}
    >
      <a className="skip-link" href="#content">
        {t('skipToContent')}
      </a>
      {open && (
        <button
          className="drawer-overlay"
          aria-label={t('closeMenu')}
          onClick={() => setOpen(false)}
        />
      )}
      <aside
        ref={drawer}
        className={`sidebar ${open ? 'open' : ''}`}
        inert={mobile && !open}
        role={mobile && open ? 'dialog' : undefined}
        aria-modal={mobile && open ? true : undefined}
        aria-label={t('workspaceMenu')}
      >
        <div className="sidebar-brand">
          <Brand variant="light" />
          <button
            className="icon-button mobile-only"
            onClick={() => setOpen(false)}
            aria-label={t('closeMenu')}
          >
            <X />
          </button>
        </div>
        <div className="role-tag">
          {user?.role === 'SUPER_ADMIN'
            ? t('platformAdministration')
            : user?.role === 'ADMIN'
              ? t('organizationAdministration')
              : t('voterWorkspace')}
        </div>
        <nav aria-label={t('mainNavigation')}>
          {links.map(([path, label, Icon]) => (
            <NavLink end={path === root} key={path} to={path} onClick={() => setOpen(false)}>
              <Icon size={21} />
              {label}
              <ChevronLeft size={16} className="nav-chevron" />
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-user">
            <span className="profile-avatar">{user?.fullName[0]}</span>
            <strong>
              {user?.fullName} ·{' '}
              {user?.role === 'VOTER'
                ? t('voter')
                : user?.role === 'SUPER_ADMIN'
                  ? t('platformAdministrator')
                  : t('organizationAdministrator')}
            </strong>
          </div>
          <div className="privacy-note">
            <ShieldCheck size={25} />
            <p>
              {t('yourVoteIsATrust')}
              <br />
              {t('yourPrivacyIsARight')}
            </p>
          </div>
          <button onClick={logout}>
            <LogOut size={20} /> {t('logout')}
          </button>
        </div>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <div className="topbar-context">
            <button
              className="icon-button mobile-only"
              onClick={() => setOpen(true)}
              aria-label={t('openMenu')}
              aria-expanded={open}
            >
              <Menu />
            </button>
            <span>
              {t('workspace')} <ChevronLeft size={14} />{' '}
              {links.find(([path]) => path === pathname)?.[1] ??
                (user?.role === 'SUPER_ADMIN' ? t('platform') : t('organization'))}
            </span>
          </div>
          <div className="topbar-actions">
            <LanguageSwitch />
            <button className="text-button" onClick={() => setLarge(!large)} aria-pressed={large}>
              A<span>+</span>
              <span className="sr-only">{t('increaseTextSize')}</span>
            </button>
            <details className="help-menu">
              <summary aria-label={t('help')}>
                <CircleHelp size={21} />
              </summary>
              <p>{t('forHelpContactYourOrganizationSAdministrator')}</p>
            </details>
            <span className="profile-avatar">{user?.fullName[0]}</span>
            <div>
              <strong>{user?.fullName}</strong>
              <small>
                {user?.role === 'SUPER_ADMIN'
                  ? t('platformAdministrator')
                  : user?.role === 'ADMIN'
                    ? t('organizationAdministrator')
                    : t('voter')}
              </small>
            </div>
          </div>
        </header>
        {demoMode && (
          <div className="demo-banner">{t('demoEnvironmentSyntheticDataNoRealMessages')}</div>
        )}
        <main id="content" className="page-content" tabIndex={-1}>
          <Outlet />
        </main>
        <footer className="workspace-footer">
          <span>
            <AmanVoteLogo size="sm" variant="light" /> © {new Date().getFullYear()}
          </span>
          <span>
            <ShieldCheck size={15} /> {t('yourVoteIsATrustYourPrivacy')}
          </span>
        </footer>
      </div>
    </div>
  );
}
