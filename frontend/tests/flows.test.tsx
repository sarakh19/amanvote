import type * as PlatformModule from '../src/services/platform';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AppRoutes } from '../src/routes/AppRoutes';
import { PlatformError, request } from '../src/services/platform';
import { setAuthToken } from '../src/services/apiClient';
import { zonedToUtc } from '../src/utils/electionTime';
import type { Role } from '../src/types/api';

vi.mock('../src/services/platform', async (importOriginal) => ({
  ...(await importOriginal<typeof PlatformModule>()),
  request: vi.fn(),
}));
const api = vi.mocked(request);
const election = {
  id: 'e1',
  title: 'انتخابات الاختبار',
  status: 'ACTIVE',
  timezone: 'Asia/Riyadh',
  startAt: new Date(Date.now() - 10000).toISOString(),
  endAt: new Date(Date.now() + 100000).toISOString(),
};
const candidate = {
  id: 'c1',
  fullName: 'سارة الاختبار',
  description: 'برنامج انتخابي تجريبي',
  photoUrl: null,
};
function mount(path = '/login') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AppRoutes />
    </MemoryRouter>,
  );
}
function credentials() {
  fireEvent.change(screen.getByLabelText('اسم المستخدم'), { target: { value: 'demo' } });
  fireEvent.change(screen.getByLabelText('كلمة المرور'), { target: { value: 'test-password' } });
  fireEvent.click(screen.getByRole('button', { name: 'تسجيل الدخول' }));
}
function authenticated(role: Role = 'VOTER') {
  return {
    requiresOtp: false,
    token: 'test',
    user: { id: 'u1', fullName: 'ناخب الاختبار', role, organizationId: 'o1' },
  };
}
beforeEach(() => {
  api.mockReset();
});
afterEach(() => {
  cleanup();
  setAuthToken(null);
  vi.useRealTimers();
});

describe('authentication and routing', () => {
  it('protects private routes without a session', () => {
    mount('/admin');
    expect(screen.getByLabelText('اسم المستخدم')).toBeInTheDocument();
    expect(screen.queryByText('الناخبون المؤهلون')).not.toBeInTheDocument();
  });
  it('uses required fields and reveals password only on request', () => {
    mount();
    expect(screen.getByLabelText('اسم المستخدم')).toBeRequired();
    expect(screen.getByLabelText('كلمة المرور')).toHaveAttribute('type', 'password');
    fireEvent.click(screen.getByRole('button', { name: 'إظهار كلمة المرور' }));
    expect(screen.getByLabelText('كلمة المرور')).toHaveAttribute('type', 'text');
    expect(api).not.toHaveBeenCalled();
  });
  it('shows rejected login feedback without opening protected content', async () => {
    api.mockRejectedValue(new PlatformError('INVALID_CREDENTIALS', 'بيانات الدخول غير صحيحة'));
    mount();
    credentials();
    expect(await screen.findByRole('alert')).toHaveTextContent('بيانات الدخول غير صحيحة');
    expect(screen.getByLabelText('اسم المستخدم')).toBeInTheDocument();
  });
  it('does not grant voter access from a password response without OTP', async () => {
    api.mockResolvedValue(authenticated());
    mount();
    credentials();
    expect(await screen.findByRole('alert')).toHaveTextContent('يلزم التحقق');
    expect(screen.queryByText('انتخاباتي')).not.toBeInTheDocument();
  });
  it('redirects Super Admin only to organization-level pages', async () => {
    api.mockImplementation(async (_method, url) =>
      url === '/auth/login'
        ? authenticated('SUPER_ADMIN')
        : {
            organizationCount: 0,
            activeOrganizationCount: 0,
            suspendedOrganizationCount: 0,
            adminCount: 0,
            organizationsByType: { COMPANY: 0, COMMUNITY: 0, ASSOCIATION: 0 },
          },
    );
    mount();
    credentials();
    expect(
      await screen.findByRole('heading', { name: 'نظرة عامة على المؤسسات' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /إدارة الانتخابات/ })).not.toBeInTheDocument();
    expect(
      api.mock.calls.some(([, url]) => url.startsWith('/admin/') || url.startsWith('/elections/')),
    ).toBe(false);
  });
  it('keeps invalid OTP feedback and remaining attempts visible', async () => {
    api.mockResolvedValueOnce({
      requiresOtp: true,
      challengeId: 'challenge',
      expiresIn: 120,
      attemptsRemaining: 2,
      maskedPhone: '+9665*****123',
    });
    mount();
    credentials();
    const input = await screen.findByLabelText('رمز التحقق المكون من ٦ أرقام');
    expect(screen.getByRole('button', { name: /إعادة الإرسال بعد/ })).toBeDisabled();
    api.mockRejectedValueOnce(
      new PlatformError('OTP_INVALID', 'رمز غير صحيح', { attemptsRemaining: 1 }),
    );
    fireEvent.change(input, { target: { value: '000000' } });
    fireEvent.click(screen.getByRole('button', { name: 'تحقق وتابع' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('رمز غير صحيح');
    expect(screen.getByText(/المحاولات المتبقية: 1/)).toBeInTheDocument();
  });
});

async function openVote(status = 'ACTIVE', voted = false) {
  api.mockImplementation(async (_method, url) => {
    if (url === '/auth/login')
      return {
        requiresOtp: true,
        challengeId: 'challenge',
        expiresIn: 120,
        attemptsRemaining: 2,
        maskedPhone: '+9665*****123',
      };
    if (url === '/auth/verify-otp') return authenticated();
    if (url === '/elections/current') return { elections: [{ ...election, status }] };
    if (url.endsWith('/candidates')) return { candidates: [candidate] };
    if (url.endsWith('/vote/status')) return { hasVoted: voted };
    return { hasVoted: true };
  });
  mount();
  credentials();
  fireEvent.change(await screen.findByLabelText('رمز التحقق المكون من ٦ أرقام'), {
    target: { value: '123456' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'تحقق وتابع' }));
  await screen.findByRole('heading', { name: 'مرحبًا، ناخب الاختبار' });
  if (status === 'ACTIVE' && !voted)
    fireEvent.click(await screen.findByRole('link', { name: 'استعراض المرشحين والتصويت' }));
}
describe('voting journey', () => {
  it('requires candidate selection and a separate confirmation; blocks repeated submissions', async () => {
    await openVote();
    const next = await screen.findByRole('button', { name: 'متابعة لمراجعة الاختيار' });
    expect(next).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'اختيار المرشح' }));
    expect(api.mock.calls.filter(([, url]) => url.endsWith('/vote'))).toHaveLength(0);
    fireEvent.click(next);
    let resolveVote!: (value: unknown) => void;
    api.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveVote = resolve;
        }),
    );
    const confirm = screen.getByRole('button', { name: 'تأكيد التصويت' });
    fireEvent.click(confirm);
    fireEvent.click(confirm);
    expect(api.mock.calls.filter(([, url]) => url.endsWith('/vote'))).toHaveLength(1);
    expect(confirm).toBeDisabled();
    expect(document.querySelector('.vote-celebration')).toBeNull();
    resolveVote({ hasVoted: true });
    expect(await screen.findByRole('heading', { name: 'صوتك مختوم ومحفوظ' })).toBeInTheDocument();
    const scene = document.querySelector('.vs-svg');
    expect(document.querySelector('.vote-celebration')).not.toHaveTextContent(candidate.fullName);
    fireEvent.click(screen.getByRole('button', { name: 'تغيير اللغة' }));
    expect(
      screen.getByRole('heading', { name: 'Your vote is sealed and secure' }),
    ).toBeInTheDocument();
    expect(document.querySelector('.vs-svg')).toBe(scene);
    expect(api.mock.calls.filter(([, url]) => url.endsWith('/vote'))).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Change language' }));
  });
  it('blocks retries after ambiguous failure until participation can be checked', async () => {
    await openVote();
    fireEvent.click(await screen.findByRole('button', { name: 'اختيار المرشح' }));
    fireEvent.click(screen.getByRole('button', { name: 'متابعة لمراجعة الاختيار' }));
    api
      .mockRejectedValueOnce(new Error('Network failure'))
      .mockRejectedValueOnce(new Error('Status unavailable'));
    fireEvent.click(screen.getByRole('button', { name: 'تأكيد التصويت' }));
    const check = await screen.findByRole('button', { name: 'التحقق من حالة التصويت' });
    expect(document.querySelector('.vote-celebration')).toBeNull();
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'تأكيد التصويت' })).toBeDisabled(),
    );
    api.mockResolvedValueOnce({ hasVoted: true });
    fireEvent.click(check);
    expect(await screen.findByRole('heading', { name: 'صوتك مختوم ومحفوظ' })).toBeInTheDocument();
    expect(api.mock.calls.filter(([, url]) => url.endsWith('/vote'))).toHaveLength(1);
  });
  it('hides voting for upcoming elections and does not request results', async () => {
    await openVote('UPCOMING');
    expect(await screen.findByText('يمكنك التصويت عند بدء الانتخابات.')).toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: 'استعراض المرشحين والتصويت' }),
    ).not.toBeInTheDocument();
    expect(api.mock.calls.some(([, url]) => url.endsWith('/results'))).toBe(false);
  });
  it('shows previously voted state and no vote entry', async () => {
    await openVote('ACTIVE', true);
    expect(await screen.findByText('تم تسجيل مشاركتك في هذه الانتخابات.')).toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: 'استعراض المرشحين والتصويت' }),
    ).not.toBeInTheDocument();
  });
  it('shows a retryable load error', async () => {
    api.mockResolvedValueOnce(authenticated('SUPER_ADMIN')).mockRejectedValue(new Error('offline'));
    mount();
    credentials();
    expect(
      await screen.findByText('تعذر الاتصال بالخدمة. تحقق من اتصالك ثم أعد المحاولة.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'إعادة المحاولة' })).toBeInTheDocument();
  });
});
describe('timezone conversion', () => {
  it('converts Riyadh wall time without using the host timezone', () => {
    expect(zonedToUtc('2027-01-10T12:30', 'Asia/Riyadh')).toBe('2027-01-10T09:30:00.000Z');
  });
  it('rejects nonexistent daylight-saving wall time', () => {
    expect(() => zonedToUtc('2027-03-14T02:30', 'America/New_York')).toThrow();
  });
});
