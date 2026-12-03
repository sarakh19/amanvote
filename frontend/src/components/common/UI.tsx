import { useEffect, useRef, useState, type ReactNode, type InputHTMLAttributes } from 'react';
import { AlertCircle, Check, Eye, EyeOff, ShieldCheck, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { AmanVoteLogo, type AmanVoteLogoProps } from '../AmanVoteLogo';

export function Brand({ size = 'sm', variant = 'default', showText = true }: AmanVoteLogoProps) {
  return (
    <Link className="amanvote-brand-link" to="/" aria-label="AmanVote الرئيسية" dir="ltr">
      <AmanVoteLogo size={size} variant={variant} showText={showText} />
    </Link>
  );
}
export function Field({
  label,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  return (
    <label className="field">
      <span>{label}</span>
      <input {...props} />
    </label>
  );
}
export function PasswordInput({
  label = 'كلمة المرور',
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label?: string }) {
  const [visible, setVisible] = useState(false);
  return (
    <label className="field">
      <span>{label}</span>
      <span className="password">
        <input {...props} type={visible ? 'text' : 'password'} />
        <button
          type="button"
          aria-label={visible ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
          onClick={() => setVisible(!visible)}
        >
          {visible ? <EyeOff size={20} /> : <Eye size={20} />}
        </button>
      </span>
    </label>
  );
}
export function Notice({ children, error = false }: { children: ReactNode; error?: boolean }) {
  return (
    <div className={`notice ${error ? 'error' : ''}`} role={error ? 'alert' : 'status'}>
      <AlertCircle size={20} />
      <div>{children}</div>
    </div>
  );
}
export function Busy() {
  return (
    <div className="loading" role="status">
      <span className="spinner" /> جارٍ تحميل البيانات…
    </div>
  );
}
export function Empty({ children = 'لا توجد بيانات لعرضها حاليًا.' }: { children?: ReactNode }) {
  return (
    <div className="empty">
      <ShieldCheck size={36} />
      <p>{children}</p>
    </div>
  );
}
export function StatusBadge({
  status,
  organization = false,
}: {
  status: string;
  organization?: boolean;
}) {
  const labels: Record<string, string> = {
    UPCOMING: 'قادمة',
    ACTIVE: 'جارية',
    CLOSED: 'منتهية',
    SUSPENDED: 'موقوفة',
  };
  return (
    <span className={`badge ${status.toLowerCase()}`}>
      {status === 'ACTIVE' && <Check size={14} />}
      {organization && status === 'ACTIVE' ? 'نشطة' : (labels[status] ?? status)}
    </span>
  );
}
export function Avatar({ name, url }: { name: string; url?: string | null }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [url]);
  return url && !failed ? (
    <img
      className="avatar"
      src={url}
      alt={name}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
    />
  ) : (
    <div className="avatar fallback" aria-label={`صورة بديلة: ${name}`}>
      {name
        .split(' ')
        .map((v) => v[0])
        .slice(0, 2)
        .join(' ')}
    </div>
  );
}
export function Countdown({ until }: { until: string }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const seconds = Math.max(0, Math.floor((Date.parse(until) - now) / 1000));
  return (
    <span className="countdown">
      <bdi>{Math.floor(seconds / 86400)}</bdi> يوم ·{' '}
      <bdi>
        {String(Math.floor(seconds / 3600) % 24).padStart(2, '0')}:
        {String(Math.floor(seconds / 60) % 60).padStart(2, '0')}:
        {String(seconds % 60).padStart(2, '0')}
      </bdi>
    </span>
  );
}
export function Modal({
  title,
  children,
  close,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const prior = document.activeElement as HTMLElement;
    ref.current?.showModal();
    return () => {
      prior?.focus();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      aria-label={title}
    >
      <div className="modal-heading">
        <h2>{title}</h2>
        <button className="icon-button" aria-label="إغلاق" onClick={close}>
          <X />
        </button>
      </div>
      {children}
    </dialog>
  );
}
export function ResourceState({
  loading,
  error,
  reload,
}: {
  loading: boolean;
  error: string;
  reload: () => void;
}) {
  return loading ? (
    <Busy />
  ) : error ? (
    <Notice error>
      {error}{' '}
      <button className="text-button" onClick={reload}>
        إعادة المحاولة
      </button>
    </Notice>
  ) : null;
}
