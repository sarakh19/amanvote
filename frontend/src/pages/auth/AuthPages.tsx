import { useI18n } from '../../i18n/I18nContext';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, LockKeyhole, UserRound } from 'lucide-react';
import { Brand, Field, Notice, PasswordInput } from '../../components/common/UI';
import { AuthBackdrop, LoginScene } from '../../components/LoginScene';
import { LanguageSwitch } from '../../components/LanguageSwitch';
import { formatNumber } from '../../i18n/I18nContext';
import { Button } from '../../components/common/Button';
import { home, useAuth } from '../../hooks/useAuth';
import { demoMode, message, PlatformError, request } from '../../services/platform';
import type { AuthTokenData, LoginData, OtpChallengeData } from '../../types/api';

// Challenges live only in memory. Reloading requires a fresh password login.
let challenge: (OtpChallengeData & { issuedAt: number }) | null = null;

function AuthIllustration() {
  const { t } = useI18n();
  return (
    <div className="auth-visual">
      <div className="auth-visual-brand">
        <Brand size="lg" />
      </div>
      <p className="auth-visual-slogan">{t('yourVoteIsATrustYourPrivacy')}</p>
      <LoginScene />
    </div>
  );
}

function AuthFooter() {
  return (
    <footer className="auth-card-footer">
      <span dir="ltr" lang="en">
        AmanVote © 2026
      </span>
    </footer>
  );
}

export function LoginPage() {
  const { t, dir } = useI18n();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const auth = useAuth();
  const navigate = useNavigate();
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    auth.logout();
    challenge = null;
    const data = new FormData(event.currentTarget);
    setError('');
    setBusy(true);
    try {
      const result = await request<LoginData>('post', '/auth/login', {
        username: String(data.get('username')).trim(),
        password: data.get('password'),
      });
      if (result.requiresOtp) {
        challenge = { ...result, issuedAt: Date.now() };
        navigate('/verify-otp');
      } else if (result.user.role === 'VOTER') {
        setError(t('verificationBySMSCodeIsRequiredBefore'));
      } else {
        auth.login(result);
        navigate(home(result.user.role));
      }
    } catch (error) {
      setError(message(error));
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="auth-scene premium-auth auth-fit auth-login" dir={dir}>
      <AuthBackdrop />
      <div className="auth-language">
        <LanguageSwitch />
      </div>
      <div className="auth-card">
        {auth.sessionMessage && <Notice error>{auth.sessionMessage}</Notice>}
        <div className="auth-intro">
          <h1>{t('login')}</h1>
        </div>
        {demoMode && <Notice>{t('demoModeUsernameAdminSuperOrVoter')}</Notice>}
        <form onSubmit={submit}>
          <div className="auth-input-icon">
            <UserRound size={20} aria-hidden="true" />
            <Field
              label={t('username')}
              placeholder={t('enterUsername')}
              name="username"
              autoComplete="username"
              required
              maxLength={64}
            />
          </div>
          <div className="auth-input-icon">
            <LockKeyhole size={20} aria-hidden="true" />
            <PasswordInput
              name="password"
              placeholder="••••••••"
              required
              maxLength={128}
              autoComplete="current-password"
            />
          </div>
          <div className="auth-form-links">
            <details className="auth-help">
              <summary>{t('needHelp')}</summary>
              <p>{t('needHelpContactYourOrganizationSAdministrator')}</p>
            </details>
            <Link className="text-button" to="/">
              {t('backToHome')}
            </Link>
          </div>
          {error && <Notice error>{error}</Notice>}
          <Button type="submit" disabled={busy}>
            {busy ? t('loggingIn') : t('login')}
          </Button>
        </form>
        <AuthFooter />
      </div>
      <AuthIllustration />
    </main>
  );
}
export function OtpPage() {
  const { t, dir } = useI18n();
  const [current, setCurrent] = useState(challenge);
  const [code, setCode] = useState('');
  const [now, setNow] = useState(Date.now());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [blocked, setBlocked] = useState(false);
  const [retryAt, setRetryAt] = useState(0);
  const auth = useAuth();
  const navigate = useNavigate();
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  if (!current)
    return (
      <main className="auth-scene premium-auth auth-fit auth-otp" dir={dir}>
        <AuthBackdrop />
        <div className="auth-language">
          <LanguageSwitch />
        </div>
        <div className="auth-card">
          <Notice>{t('startByLoggingInToReceiveA')}</Notice>
          <Link to="/login">{t('login')}</Link>
          <AuthFooter />
        </div>
        <AuthIllustration />
      </main>
    );
  const remaining = Math.max(
    0,
    Math.ceil((current.issuedAt + current.expiresIn * 1000 - now) / 1000),
  );
  const cooldown = Math.max(
    0,
    Math.ceil((Math.max(current.issuedAt + 60000, retryAt) - now) / 1000),
  );
  async function act(resend = false) {
    if (busy || !current) return;
    setBusy(true);
    setError('');
    try {
      if (resend) {
        const next = await request<OtpChallengeData>('post', '/auth/resend-otp', {
          challengeId: current.challengeId,
        });
        challenge = { ...next, issuedAt: Date.now() };
        setCurrent(challenge);
        setCode('');
        setBlocked(false);
      } else {
        const result = await request<AuthTokenData>('post', '/auth/verify-otp', {
          challengeId: current.challengeId,
          code,
        });
        challenge = null;
        setCode('');
        auth.login(result);
        navigate(home(result.user.role));
      }
    } catch (error) {
      setError(message(error));
      if (error instanceof PlatformError) {
        if (typeof error.details.attemptsRemaining === 'number')
          setCurrent({ ...current, attemptsRemaining: error.details.attemptsRemaining });
        if (error.code === 'OTP_EXPIRED' || error.code === 'OTP_ATTEMPTS_EXCEEDED') {
          setBlocked(true);
          challenge = null;
        }
        if (typeof error.details.retryAfterSeconds === 'number')
          setRetryAt(Date.now() + error.details.retryAfterSeconds * 1000);
      }
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="auth-scene premium-auth auth-fit auth-otp" dir={dir}>
      <AuthBackdrop />
      <div className="auth-language">
        <LanguageSwitch />
      </div>
      <div className="auth-card">
        <div className="auth-intro">
          <h1>{t('verifyYourPhone')}</h1>
          <p>{t('otpDestination', { phone: `\u2066${current.maskedPhone}\u2069` })}</p>
        </div>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void act();
          }}
        >
          <Field
            label={t('step6DigitVerificationCode')}
            className="otp"
            value={code}
            onChange={(event) => setCode(event.target.value.replace(/[^0-9]/g, '').slice(0, 6))}
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]{6}"
            required
            dir="ltr"
          />
          <p>
            {t('otpTiming', {
              time: `${formatNumber(Math.floor(remaining / 60))}:${formatNumber(remaining % 60, { minimumIntegerDigits: 2, useGrouping: false })}`,
              attempts: current.attemptsRemaining,
            })}
          </p>
          {remaining === 0 && <Notice>{t('theDisplayedTimeHasExpiredRequestA')}</Notice>}
          {error && <Notice error>{error}</Notice>}
          <Button type="submit" disabled={busy || blocked || remaining === 0 || code.length !== 6}>
            {busy ? t('verifying') : t('verifyAndContinue')}
          </Button>
        </form>
        <div className="auth-otp-actions">
          <button
            className="text-button"
            disabled={busy || blocked || cooldown > 0}
            onClick={() => void act(true)}
          >
            {cooldown > 0 ? t('resendIn0Seconds', { 0: cooldown }) : t('resendCode')}
          </button>
          <Link to="/login" className="text-button">
            <ArrowRight size={18} /> {t('backToLogin')}
          </Link>
        </div>
        <AuthFooter />
      </div>
      <AuthIllustration />
    </main>
  );
}
