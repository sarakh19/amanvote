import { createApiClient, setAuthToken } from '../src/services/apiClient';
import { createDemoAdapter } from '../src/services/demoAdapter';
import type { ApiSuccess, LoginData, Election, OtpChallengeData } from '../src/types/api';

afterEach(() => {
  setAuthToken(null);
  vi.useRealTimers();
  vi.unstubAllEnvs();
});
function client() {
  return createApiClient({ adapter: createDemoAdapter() });
}
describe('explicit development adapter', () => {
  it('refuses a mock adapter in production', () => {
    vi.stubEnv('PROD', true);
    expect(() => client()).toThrow('Mock API adapter is not allowed in production builds.');
  });
  it('rejects invalid credentials and never silently authenticates', async () => {
    await expect(
      client().post('/auth/login', { username: 'admin', password: 'wrong' }),
    ).rejects.toMatchObject({ response: { data: { error: { code: 'INVALID_CREDENTIALS' } } } });
  });
  it('requires an authenticated session for organization data', async () => {
    await expect(client().get('/super-admin/organizations')).rejects.toMatchObject({
      response: { data: { error: { code: 'UNAUTHORIZED' } } },
    });
  });
  it('denies Super Admin access to election resources', async () => {
    const api = client();
    await api.post('/auth/login', { username: 'super', password: 'DemoPassword123!' });
    setAuthToken('demo');
    await expect(api.get('/admin/elections')).rejects.toMatchObject({
      response: { data: { error: { code: 'FORBIDDEN' } } },
    });
  });
  it('enforces OTP attempts and prevents reusing exhausted challenges', async () => {
    const api = client();
    const response = await api.post<ApiSuccess<OtpChallengeData>>('/auth/login', {
      username: 'voter',
      password: 'DemoPassword123!',
    });
    const challengeId = response.data.data.challengeId;
    await expect(
      api.post('/auth/verify-otp', { challengeId, code: '000000' }),
    ).rejects.toMatchObject({
      response: { data: { error: { code: 'OTP_INVALID', details: { attemptsRemaining: 1 } } } },
    });
    await expect(
      api.post('/auth/verify-otp', { challengeId, code: '000000' }),
    ).rejects.toMatchObject({ response: { data: { error: { code: 'OTP_ATTEMPTS_EXCEEDED' } } } });
    await expect(
      api.post('/auth/verify-otp', { challengeId, code: '123456' }),
    ).rejects.toMatchObject({ response: { data: { error: { code: 'OTP_ATTEMPTS_EXCEEDED' } } } });
  });
  it('rejects resend before cooldown and never reveals active election results', async () => {
    const api = client();
    const challenge = (
      await api.post<ApiSuccess<LoginData>>('/auth/login', {
        username: 'voter',
        password: 'DemoPassword123!',
      })
    ).data.data as OtpChallengeData;
    await expect(
      api.post('/auth/resend-otp', { challengeId: challenge.challengeId }),
    ).rejects.toMatchObject({ response: { status: 429 } });
    await api.post('/auth/verify-otp', { challengeId: challenge.challengeId, code: '123456' });
    setAuthToken('demo');
    const elections = (await api.get<ApiSuccess<{ elections: Election[] }>>('/elections/current'))
      .data.data.elections;
    await expect(api.get(`/elections/${elections[0]?.id}/results`)).rejects.toMatchObject({
      response: { data: { error: { code: 'RESULTS_NOT_AVAILABLE' } } },
    });
  });
});
