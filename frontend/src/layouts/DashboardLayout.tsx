import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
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
import { home, useAuth } from '../hooks/useAuth';
import { demoMode } from '../services/platform';

export function DashboardLayout() {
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
  const links =
    user?.role === 'SUPER_ADMIN'
      ? ([
          [root, 'نظرة عامة', LayoutDashboard],
          [`${root}/organizations`, 'إدارة المؤسسات', Building2],
          [`${root}/administrators`, 'إنشاء مسؤول مؤسسة', Users],
        ] as const)
      : user?.role === 'ADMIN'
        ? ([
            [root, 'نظرة عامة', LayoutDashboard],
            [`${root}/elections`, 'إدارة الانتخابات', Vote],
            [`${root}/candidates`, 'إدارة المرشحين', Users],
            [`${root}/voters`, 'إدارة الناخبين', CheckCheck],
            [`${root}/results`, 'النتائج والتقارير', ChartNoAxesCombined],
          ] as const)
        : ([[root, 'انتخاباتي', Vote]] as const);
  return (
    <div
      className={`dashboard ${large ? 'large-text' : ''} ${user?.role === 'VOTER' ? 'voter-layout' : ''}`}
      dir="rtl"
    >
      <a className="skip-link" href="#content">
        تجاوز إلى المحتوى
      </a>
      {open && (
        <button
          className="drawer-overlay"
          aria-label="إغلاق القائمة"
          onClick={() => setOpen(false)}
        />
      )}
      <aside
        ref={drawer}
        className={`sidebar ${open ? 'open' : ''}`}
        inert={mobile && !open}
        role={mobile && open ? 'dialog' : undefined}
        aria-modal={mobile && open ? true : undefined}
        aria-label="قائمة مساحة العمل"
      >
        <div className="sidebar-brand">
          <Brand />
          <button
            className="icon-button mobile-only"
            onClick={() => setOpen(false)}
            aria-label="إغلاق القائمة"
          >
            <X />
          </button>
        </div>
        <div className="role-tag">
          {user?.role === 'SUPER_ADMIN'
            ? 'إدارة المنصة'
            : user?.role === 'ADMIN'
              ? 'إدارة المؤسسة'
              : 'مساحة الناخب'}
        </div>
        <nav aria-label="التنقل الرئيسي">
          {links.map(([path, label, Icon]) => (
            <NavLink end={path === root} key={path} to={path} onClick={() => setOpen(false)}>
              <Icon size={21} />
              {label}
              <ChevronLeft size={16} className="nav-chevron" />
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="privacy-note">
            <ShieldCheck size={25} />
            <p>
              صوتك أمانة،
              <br />
              وخصوصيتك حق.
            </p>
          </div>
          <button onClick={logout}>
            <LogOut size={20} /> تسجيل الخروج
          </button>
        </div>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <div className="topbar-context">
            <AmanVoteLogo size="sm" showText={false} />
            <button
              className="icon-button mobile-only"
              onClick={() => setOpen(true)}
              aria-label="فتح القائمة"
              aria-expanded={open}
            >
              <Menu />
            </button>
            <span>
              مساحة العمل <ChevronLeft size={14} />{' '}
              {user?.role === 'SUPER_ADMIN' ? 'المنصة' : 'المؤسسة'}
            </span>
          </div>
          <div className="topbar-actions">
            <button className="text-button" onClick={() => setLarge(!large)} aria-pressed={large}>
              A<span>+</span>
              <span className="sr-only">تكبير الخط</span>
            </button>
            <details className="help-menu">
              <summary aria-label="المساعدة">
                <CircleHelp size={21} />
              </summary>
              <p>للمساعدة تواصل مع مسؤول مؤسستك. لا تشارك كلمة المرور أو رمز التحقق.</p>
            </details>
            <span className="profile-avatar">{user?.fullName[0]}</span>
            <div>
              <strong>{user?.fullName}</strong>
              <small>
                {user?.role === 'SUPER_ADMIN'
                  ? 'مسؤول المنصة'
                  : user?.role === 'ADMIN'
                    ? 'مسؤول المؤسسة'
                    : 'ناخب'}
              </small>
            </div>
          </div>
        </header>
        {demoMode && (
          <div className="demo-banner">
            بيئة تجريبية · بيانات اصطناعية · لا تُرسل رسائل أو أصوات حقيقية
          </div>
        )}
        <main id="content" className="page-content" tabIndex={-1}>
          <Outlet />
        </main>
        <footer className="workspace-footer">
          <span>
            <AmanVoteLogo size="sm" variant="light" /> © {new Date().getFullYear()}
          </span>
          <span>
            <ShieldCheck size={15} /> صوتك أمانة، وخصوصيتك حق.
          </span>
        </footer>
      </div>
    </div>
  );
}
