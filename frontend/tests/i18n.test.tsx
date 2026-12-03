import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { AppRoutes } from '../src/routes/AppRoutes';
import { I18nProvider, useI18n, formatNumber, localizeText } from '../src/i18n/I18nContext';
import { LanguageSwitch } from '../src/components/LanguageSwitch';
import { Notice } from '../src/components/common/UI';
import { PlatformError, message, request } from '../src/services/platform';
import type * as PlatformModule from '../src/services/platform';
import { ar } from '../src/i18n/ar';
import { en } from '../src/i18n/en';

vi.mock('../src/services/platform', async (original) => ({
  ...(await original<typeof PlatformModule>()),
  request: vi.fn(),
}));
const api = vi.mocked(request);

function RouteProbe() {
  return <output data-testid="route">{useLocation().pathname}</output>;
}
function mount(path = '/login') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AppRoutes />
      <RouteProbe />
    </MemoryRouter>,
  );
}
function toggle() {
  fireEvent.click(screen.getByRole('button', { name: /Change language|تغيير اللغة/ }));
}
function PresentationProbe() {
  const { t, dir } = useI18n();
  return (
    <div dir={dir}>
      <LanguageSwitch />
      <p>{t('yourVoteIsATrustYourPrivacy')}</p>
      <output>{formatNumber(1234)}</output>
      <Notice>{ar.errorAlreadyVoted}</Notice>
    </div>
  );
}

beforeEach(() => {
  localStorage.clear();
  api.mockReset();
});
afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe('language state and persistence', () => {
  it('defaults to Arabic and RTL without a stored preference', () => {
    mount();
    expect(document.documentElement).toHaveAttribute('lang', 'ar');
    expect(document.documentElement).toHaveAttribute('dir', 'rtl');
    expect(screen.getByLabelText('اسم المستخدم')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'تغيير اللغة' })).toHaveTextContent('English');
  });
  it('switches HTML language, direction, visible text and back without navigating', () => {
    mount('/');
    toggle();
    expect(document.documentElement).toHaveAttribute('lang', 'en');
    expect(document.documentElement).toHaveAttribute('dir', 'ltr');
    expect(screen.getByRole('heading', { name: 'Who is it for?' })).toBeInTheDocument();
    expect(screen.getByText('Your vote is a trust, your privacy is a right.')).toBeInTheDocument();
    expect(screen.getByTestId('route')).toHaveTextContent(/^\/$/);
    expect(screen.getByRole('button', { name: 'Change language' })).toHaveTextContent('العربية');
    toggle();
    expect(document.documentElement).toHaveAttribute('lang', 'ar');
    expect(document.documentElement).toHaveAttribute('dir', 'rtl');
    expect(screen.getByRole('heading', { name: 'لمن المنصة؟' })).toBeInTheDocument();
  });
  it('restores the selected language after remounting', () => {
    const first = mount();
    toggle();
    expect(localStorage.getItem('amanvote_lang')).toBe('en');
    first.unmount();
    mount();
    expect(screen.getByLabelText('Username')).toBeInTheDocument();
    expect(document.documentElement).toHaveAttribute('dir', 'ltr');
    expect(Object.keys(localStorage)).toEqual(['amanvote_lang']);
  });
  it('falls back to Arabic for invalid stored values', () => {
    localStorage.setItem('amanvote_lang', 'fr');
    mount();
    expect(document.documentElement).toHaveAttribute('lang', 'ar');
    expect(screen.getByLabelText('اسم المستخدم')).toBeInTheDocument();
  });
  it('continues to switch if localStorage is unavailable', () => {
    const read = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const write = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    try {
      mount();
      toggle();
      expect(screen.getByLabelText('Username')).toBeInTheDocument();
    } finally {
      read.mockRestore();
      write.mockRestore();
    }
  });
});

describe('preserving forms, sessions and animations', () => {
  it('retains input values and password visibility with no API request', () => {
    mount();
    fireEvent.change(screen.getByLabelText('اسم المستخدم'), {
      target: { value: 'unchanged-user' },
    });
    fireEvent.change(screen.getByLabelText('كلمة المرور'), {
      target: { value: 'unchanged-password' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'إظهار كلمة المرور' }));
    const username = screen.getByLabelText('اسم المستخدم');
    toggle();
    expect(screen.getByLabelText('Username')).toBe(username);
    expect(username).toHaveValue('unchanged-user');
    expect(screen.getByLabelText('Password')).toHaveValue('unchanged-password');
    expect(screen.getByLabelText('Password')).toHaveAttribute('type', 'text');
    expect(screen.getByTestId('route')).toHaveTextContent('/login');
    expect(api).not.toHaveBeenCalled();
  });
  it('retains an OTP challenge and entered code without resending or navigating', async () => {
    api.mockResolvedValue({
      requiresOtp: true,
      challengeId: 'challenge',
      expiresIn: 120,
      attemptsRemaining: 2,
      maskedPhone: '+966***123',
    });
    mount();
    fireEvent.change(screen.getByLabelText('اسم المستخدم'), { target: { value: 'voter' } });
    fireEvent.change(screen.getByLabelText('كلمة المرور'), { target: { value: 'password' } });
    fireEvent.click(screen.getByRole('button', { name: 'تسجيل الدخول' }));
    const input = await screen.findByLabelText('رمز التحقق المكون من ٦ أرقام');
    fireEvent.change(input, { target: { value: '123' } });
    toggle();
    expect(screen.getByLabelText('6-digit verification code')).toBe(input);
    expect(input).toHaveValue('123');
    expect(screen.getByTestId('route')).toHaveTextContent('/verify-otp');
    expect(api).toHaveBeenCalledTimes(1);
    expect(screen.getByText(/\+966\*\*\*123/)).toBeInTheDocument();
  });
  it('updates an existing error in place after switching language', async () => {
    api.mockRejectedValue(new PlatformError('INVALID_CREDENTIALS', 'sensitive server detail'));
    mount();
    fireEvent.change(screen.getByLabelText('اسم المستخدم'), { target: { value: 'voter' } });
    fireEvent.change(screen.getByLabelText('كلمة المرور'), { target: { value: 'password' } });
    fireEvent.click(screen.getByRole('button', { name: 'تسجيل الدخول' }));
    await screen.findByRole('alert');
    toggle();
    expect(screen.getByRole('alert')).toHaveTextContent('Invalid login credentials');
    expect(screen.getByRole('alert')).not.toHaveTextContent('sensitive server detail');
    expect(api).toHaveBeenCalledTimes(1);
  });
  it('keeps the existing SVG nodes and animation classes mounted', () => {
    const { container } = mount('/');
    const paper = container.querySelector('.av-paper');
    const ring = container.querySelector('.av-ring');
    const fingerprint = container.querySelector('.amanvote-ridge');
    const gradient = container.querySelector('linearGradient')?.id;
    toggle();
    expect(container.querySelector('.av-paper')).toBe(paper);
    expect(container.querySelector('.av-ring')).toBe(ring);
    expect(container.querySelector('.amanvote-ridge')).toBe(fingerprint);
    expect(container.querySelector('linearGradient')?.id).toBe(gradient);
  });
});

describe('catalog and message presentation', () => {
  it.each([
    ['ADMIN', '/admin', 'نظرة عامة', 'Overview'],
    ['SUPER_ADMIN', '/super-admin', 'نظرة عامة على المؤسسات', 'Organization overview'],
  ] as const)(
    'preserves the %s dashboard session and request count',
    async (role, route, arabicHeading, englishHeading) => {
      api.mockImplementation(async (_method, url) => {
        if (url === '/auth/login')
          return {
            requiresOtp: false,
            token: 'synthetic-token',
            user: {
              id: 'u1',
              fullName: 'API Name',
              role,
              organizationId: role === 'ADMIN' ? 'o1' : null,
            },
          };
        if (url === '/admin/elections') return { elections: [] };
        return {
          organizationCount: 0,
          activeOrganizationCount: 0,
          suspendedOrganizationCount: 0,
          adminCount: 0,
          organizationsByType: { COMPANY: 0, COMMUNITY: 0, ASSOCIATION: 0 },
        };
      });
      mount();
      fireEvent.change(screen.getByLabelText('اسم المستخدم'), { target: { value: 'admin' } });
      fireEvent.change(screen.getByLabelText('كلمة المرور'), { target: { value: 'password' } });
      fireEvent.click(screen.getByRole('button', { name: 'تسجيل الدخول' }));
      await screen.findByRole('heading', { name: arabicHeading });
      await waitFor(() => expect(api).toHaveBeenCalledTimes(2));
      toggle();
      expect(screen.getByRole('heading', { name: englishHeading })).toBeInTheDocument();
      expect(screen.getByTestId('route')).toHaveTextContent(route);
      expect(screen.getByText('API Name')).toBeInTheDocument();
      expect(api).toHaveBeenCalledTimes(2);
      expect(screen.getAllByRole('button', { name: 'Change language' })).toHaveLength(1);
    },
  );
  it('has matching English keys and interpolation parameters', () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(ar).sort());
    for (const key of Object.keys(ar) as (keyof typeof ar)[]) {
      expect(en[key].match(/\{\w+\}/g)?.sort() ?? []).toEqual(
        ar[key].match(/\{\w+\}/g)?.sort() ?? [],
      );
    }
  });
  it('relocalizes saved notices while preserving dynamic names', () => {
    render(
      <I18nProvider>
        <PresentationProbe />
      </I18nProvider>,
    );
    expect(localizeText('هل تريد حذف Example Name؟ لا يمكن التراجع عن الحذف.')).toBe(
      'هل تريد حذف Example Name؟ لا يمكن التراجع عن الحذف.',
    );
    toggle();
    expect(screen.getByText('Your vote has already been recorded.')).toBeInTheDocument();
    expect(localizeText('هل تريد حذف Example Name؟ لا يمكن التراجع عن الحذف.')).toBe(
      'Do you want to delete Example Name? This deletion cannot be undone.',
    );
  });
  it('uses a safe translated fallback for unknown backend errors', () => {
    render(
      <I18nProvider>
        <PresentationProbe />
      </I18nProvider>,
    );
    toggle();
    const error = new PlatformError('INTERNAL_ERROR', 'private internal details');
    expect(localizeText(message(error))).toBe(en.errorUnexpected);
    expect(localizeText(message(new Error('network details')))).toBe(
      en.unableToConnectToTheServiceCheck,
    );
  });
  it('translates the not-found page without changing the route', () => {
    mount('/missing');
    toggle();
    expect(screen.getByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
    expect(screen.getByTestId('route')).toHaveTextContent('/missing');
  });
  it('preserves an active voter session and fetch count while switching', async () => {
    api.mockImplementation(async (_method, url) => {
      if (url === '/auth/login')
        return {
          requiresOtp: true,
          challengeId: 'challenge',
          expiresIn: 120,
          attemptsRemaining: 2,
          maskedPhone: '+966***123',
        };
      if (url === '/auth/verify-otp')
        return {
          token: 'synthetic-token',
          user: { id: 'u1', fullName: 'API Name', role: 'VOTER', organizationId: 'o1' },
        };
      return { elections: [] };
    });
    mount();
    fireEvent.change(screen.getByLabelText('اسم المستخدم'), { target: { value: 'voter' } });
    fireEvent.change(screen.getByLabelText('كلمة المرور'), { target: { value: 'password' } });
    fireEvent.click(screen.getByRole('button', { name: 'تسجيل الدخول' }));
    fireEvent.change(await screen.findByLabelText('رمز التحقق المكون من ٦ أرقام'), {
      target: { value: '123456' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'تحقق وتابع' }));
    await screen.findByRole('heading', { name: 'مرحبًا، API Name' });
    await waitFor(() => expect(api).toHaveBeenCalledTimes(3));
    toggle();
    expect(screen.getByRole('heading', { name: 'Welcome, API Name' })).toBeInTheDocument();
    expect(screen.getByTestId('route')).toHaveTextContent('/voter');
    expect(api).toHaveBeenCalledTimes(3);
  });
});
