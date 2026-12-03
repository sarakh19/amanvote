import { useI18n } from '../../i18n/I18nContext';
import { ar } from '../../i18n/ar';
import {
  Children,
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type InputHTMLAttributes,
} from 'react';
import { localizeText, formatNumber } from '../../i18n/I18nContext';
import { AlertCircle, Check, Eye, EyeOff, ShieldCheck, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { AmanVoteLogo, type AmanVoteLogoProps } from '../AmanVoteLogo';

export function Brand({ size = 'sm', variant = 'default', showText = true }: AmanVoteLogoProps) {
  const { t } = useI18n();
  return (
    <Link className="amanvote-brand-link" to="/" aria-label={t('amanvoteHome')} dir="ltr">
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
  label = ar.password,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label?: string }) {
  const { t } = useI18n();
  const [visible, setVisible] = useState(false);
  return (
    <label className="field">
      <span>{localizeText(label)}</span>
      <span className="password">
        <input {...props} type={visible ? 'text' : 'password'} />
        <button
          type="button"
          aria-label={visible ? t('hidePassword') : t('showPassword')}
          onClick={() => setVisible(!visible)}
        >
          {visible ? <EyeOff size={20} /> : <Eye size={20} />}
        </button>
      </span>
    </label>
  );
}
export function Notice({ children, error = false }: { children: ReactNode; error?: boolean }) {
  useI18n();
  return (
    <div className={`notice ${error ? 'error' : ''}`} role={error ? 'alert' : 'status'}>
      <AlertCircle size={20} />
      <div>
        {Children.map(children, (child) =>
          typeof child === 'string' ? localizeText(child) : child,
        )}
      </div>
    </div>
  );
}
export function Busy() {
  const { t } = useI18n();
  return (
    <div className="loading" role="status">
      <span className="spinner" /> {t('loadingData')}
    </div>
  );
}
export function Empty({ children = ar.noDataToDisplayAtTheMoment }: { children?: ReactNode }) {
  useI18n();
  return (
    <div className="empty">
      <ShieldCheck size={36} />
      <p>{typeof children === 'string' ? localizeText(children) : children}</p>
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
  const { t } = useI18n();
  const labels: Record<string, string> = {
    UPCOMING: t('upcoming'),
    ACTIVE: t('active'),
    CLOSED: t('closed'),
    SUSPENDED: t('suspended'),
  };
  return (
    <span className={`badge ${status.toLowerCase()}`}>
      {status === 'ACTIVE' && <Check size={14} />}
      {organization && status === 'ACTIVE' ? t('active2') : (labels[status] ?? status)}
    </span>
  );
}
export function Avatar({ name, url }: { name: string; url?: string | null }) {
  const { t } = useI18n();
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
    <div className="avatar fallback" aria-label={t('fallbackImage0', { 0: name })}>
      {name
        .split(' ')
        .map((v) => v[0])
        .slice(0, 2)
        .join(' ')}
    </div>
  );
}
export function Countdown({ until }: { until: string }) {
  const { t } = useI18n();
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const seconds = Math.max(0, Math.floor((Date.parse(until) - now) / 1000));
  return (
    <span className="countdown">
      <bdi>
        {t('remainingDays', {
          days: Math.floor(seconds / 86400),
          time: [Math.floor(seconds / 3600) % 24, Math.floor(seconds / 60) % 60, seconds % 60]
            .map((value) => formatNumber(value, { minimumIntegerDigits: 2, useGrouping: false }))
            .join(':'),
        })}
      </bdi>
    </span>
  );
}
/** Authorized aggregate data only; never renders individual choices. */
export function ParticipationRing({ rate }: { rate: number }) {
  const { t } = useI18n();
  const progress = Math.min(100, Math.max(0, rate));
  return (
    <div
      className="participation-ring"
      role="img"
      aria-label={t('participationRate0', { 0: rate })}
    >
      <svg viewBox="0 0 200 200" aria-hidden="true">
        <circle cx="100" cy="100" r="84" fill="none" stroke="#EDE6FC" strokeWidth="13" />
        <circle
          className="participation-arc"
          cx="100"
          cy="100"
          r="84"
          fill="none"
          stroke="#E9B949"
          strokeWidth="13"
          strokeLinecap="round"
          pathLength="100"
          strokeDasharray="100"
          strokeDashoffset={100 - progress}
          transform="rotate(-90 100 100)"
        />
      </svg>
      <div>
        <strong>{formatNumber(rate)}%</strong>
        <small>{t('participationRate')}</small>
      </div>
    </div>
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
  const { t } = useI18n();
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
        <button className="icon-button" aria-label={t('close')} onClick={close}>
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
  const { t } = useI18n();
  return loading ? (
    <Busy />
  ) : error ? (
    <Notice error>
      {error}{' '}
      <button className="text-button" onClick={reload}>
        {t('tryAgain')}
      </button>
    </Notice>
  ) : null;
}
