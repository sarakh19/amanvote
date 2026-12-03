import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, LockKeyhole } from 'lucide-react';
import { Brand, Field, Notice, PasswordInput } from '../../components/common/UI';
import { AmanVoteLogo } from '../../components/AmanVoteLogo';
import { Button } from '../../components/common/Button';
import { home, useAuth } from '../../hooks/useAuth';
import { demoMode, message, PlatformError, request } from '../../services/platform';
import type { AuthTokenData, LoginData, OtpChallengeData } from '../../types/api';

// Challenges live only in memory. Reloading requires a fresh password login.
let challenge: (OtpChallengeData & { issuedAt: number }) | null = null;
export function LoginPage() {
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
        setError('يلزم التحقق برمز الرسالة قبل الدخول.');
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
    <main className="auth-scene">
      <div className="auth-card">
        <Brand size="lg" />
        {auth.sessionMessage && <Notice error>{auth.sessionMessage}</Notice>}
        <div className="auth-intro">
          <span className="eyebrow">أهلًا بعودتك</span>
          <h1>صوتك يبدأ من هنا.</h1>
          <p>سجّل الدخول إلى منصة أمان فوت</p>
        </div>
        {demoMode && (
          <Notice>
            وضع تجريبي: المستخدم admin أو super أو voter، وكلمة المرور DemoPassword123!، ورمز التحقق
            123456. بيانات اصطناعية فقط.
          </Notice>
        )}
        <form onSubmit={submit}>
          <Field
            label="اسم المستخدم"
            name="username"
            autoComplete="username"
            required
            maxLength={64}
          />
          <PasswordInput name="password" required maxLength={128} autoComplete="current-password" />
          {error && <Notice error>{error}</Notice>}
          <Button type="submit" disabled={busy}>
            {busy ? 'جارٍ تسجيل الدخول…' : 'تسجيل الدخول'}
          </Button>
        </form>
        <p className="help">تحتاج مساعدة؟ تواصل مع مسؤول مؤسستك للحصول على بيانات الدخول.</p>
        <Link className="text-button" to="/">
          العودة للرئيسية
        </Link>
      </div>
      <div className="amanvote-auth-scene">
        <AmanVoteLogo size="lg" />
      </div>
      <div className="auth-caption">
        <LockKeyhole />
        <span>صوتك أمانة، وخصوصيتك حق.</span>
      </div>
    </main>
  );
}
export function OtpPage() {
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
      <main className="auth-scene">
        <div className="auth-card">
          <Brand size="lg" />
          <Notice>ابدأ بتسجيل الدخول للحصول على رمز تحقق جديد.</Notice>
          <Link to="/login">تسجيل الدخول</Link>
        </div>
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
    <main className="auth-scene">
      <div className="auth-card">
        <Brand size="lg" />
        <div className="auth-intro">
          <h1>تحقق من هاتفك</h1>
          <p>
            أدخل رمز التحقق المرسل إلى <bdi>{current.maskedPhone}</bdi>
          </p>
        </div>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void act();
          }}
        >
          <Field
            label="رمز التحقق المكون من ٦ أرقام"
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
            صلاحية الرمز:{' '}
            <bdi>
              {Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, '0')}
            </bdi>{' '}
            · المحاولات المتبقية: {current.attemptsRemaining}
          </p>
          {remaining === 0 && (
            <Notice>انتهت المدة المعروضة. اطلب رمزًا جديدًا؛ الخادم يتحقق من الصلاحية.</Notice>
          )}
          {error && <Notice error>{error}</Notice>}
          <Button type="submit" disabled={busy || blocked || remaining === 0 || code.length !== 6}>
            {busy ? 'جارٍ التحقق…' : 'تحقق وتابع'}
          </Button>
        </form>
        <button
          className="text-button"
          disabled={busy || blocked || cooldown > 0}
          onClick={() => void act(true)}
        >
          {cooldown > 0 ? `إعادة الإرسال بعد ${cooldown} ثانية` : 'إعادة إرسال الرمز'}
        </button>
        <Link to="/login" className="text-button">
          <ArrowRight size={18} /> العودة لتسجيل الدخول
        </Link>
      </div>
      <div className="amanvote-auth-scene">
        <AmanVoteLogo size="lg" />
      </div>
    </main>
  );
}
