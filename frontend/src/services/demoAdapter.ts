import { AxiosError, type AxiosAdapter } from 'axios';
import type {
  AuthUser,
  Candidate,
  Election,
  Organization,
  OtpChallengeData,
  Role,
  Voter,
  ErrorCode,
} from '../types/api';

export function createDemoAdapter(): AxiosAdapter {
  const id = () => crypto.randomUUID();
  const orgId = id();
  const organizations: Organization[] = [
    {
      id: orgId,
      name: 'اتحاد آفاق المهني',
      type: 'ASSOCIATION',
      billingModel: 'FREE',
      status: 'ACTIVE',
      createdAt: new Date().toISOString(),
    },
  ];
  const elections: Election[] = [
    {
      id: id(),
      title: 'انتخابات مجلس الإدارة ٢٠٢٦',
      startAt: new Date(Date.now() - 86400000).toISOString(),
      endAt: new Date(Date.now() + 172800000).toISOString(),
      timezone: 'Asia/Riyadh',
      status: 'ACTIVE',
    },
    {
      id: id(),
      title: 'انتخابات اللجنة الاستشارية',
      startAt: new Date(Date.now() + 259200000).toISOString(),
      endAt: new Date(Date.now() + 432000000).toISOString(),
      timezone: 'Asia/Riyadh',
      status: 'UPCOMING',
    },
    {
      id: id(),
      title: 'انتخابات لجنة التطوير',
      startAt: new Date(Date.now() - 604800000).toISOString(),
      endAt: new Date(Date.now() - 86400000).toISOString(),
      timezone: 'Asia/Riyadh',
      status: 'CLOSED',
    },
  ];
  const candidates = new Map<string, Candidate[]>(
    elections.map((election) => [
      election.id,
      ['سارة العبدالله', 'خالد المنصور', 'نورة السالم', 'أحمد الراشد'].map((fullName) => ({
        id: id(),
        fullName,
        description:
          'نعمل معًا لتعزيز المشاركة وتطوير الخدمات وبناء قنوات تواصل واضحة تخدم جميع أعضاء المؤسسة.',
        photoUrl: null,
      })),
    ]),
  );
  const voters = new Map<string, Voter[]>(
    elections.map((election) => [
      election.id,
      ['محمد العتيبي', 'ريم الحسن', 'عمر الخطيب', 'ليلى الناصر'].map((fullName, index) => ({
        id: id(),
        fullName,
        username: `demo_voter_${index}`,
        nationalId: `000000000${index}`,
        phoneNumber: `+96650000000${index}`,
        hasVoted: index < 2,
      })),
    ]),
  );
  const participation = new Set<string>();
  let user: AuthUser | null = null;
  let challenge: (OtpChallengeData & { issuedAt: number; consumed: boolean }) | null = null;
  const makeUser = (role: Role): AuthUser => ({
    id: '00000000-0000-4000-8000-000000000001',
    fullName: role === 'VOTER' ? 'محمد العتيبي' : role === 'ADMIN' ? 'سارة أحمد' : 'مسؤول المنصة',
    role,
    organizationId: role === 'SUPER_ADMIN' ? null : orgId,
  });
  const newChallenge = (): OtpChallengeData => {
    const value: OtpChallengeData = {
      requiresOtp: true,
      challengeId: id(),
      expiresIn: 120,
      attemptsRemaining: 2,
      maskedPhone: '+9665*****123',
    };
    challenge = { ...value, issuedAt: Date.now(), consumed: false };
    return value;
  };
  return async (config) => {
    await new Promise((resolve) => setTimeout(resolve, 250));
    const url = config.url ?? '';
    const method = config.method ?? 'get';
    const body =
      typeof config.data === 'string'
        ? (JSON.parse(config.data) as Record<string, unknown>)
        : (config.data as Record<string, unknown> | undefined);
    const respond = (data: unknown) => ({
      data: { success: true, data },
      status: 200,
      statusText: 'OK',
      headers: {},
      config,
    });
    const fail = (
      code: ErrorCode,
      message: string,
      status = 403,
      details: Record<string, unknown> = {},
    ): never => {
      throw new AxiosError(message, undefined, config, undefined, {
        data: { success: false, error: { code, message, details } },
        status,
        statusText: 'Error',
        headers: {},
        config,
      });
    };
    if (url === '/auth/login') {
      user = null;
      if (
        body?.password !== 'DemoPassword123!' ||
        !['admin', 'super', 'voter'].includes(String(body?.username))
      )
        return fail('INVALID_CREDENTIALS', 'اسم المستخدم أو كلمة المرور غير صحيحة.', 401);
      if (body?.username === 'voter') return respond(newChallenge());
      user = makeUser(body?.username === 'super' ? 'SUPER_ADMIN' : 'ADMIN');
      return respond({ requiresOtp: false, token: 'development-only-token', user });
    }
    if (url.startsWith('/auth/') && (url.endsWith('verify-otp') || url.endsWith('resend-otp'))) {
      if (!challenge || challenge.consumed || body?.challengeId !== challenge.challengeId)
        return fail('OTP_EXPIRED', 'الرمز غير صالح. سجّل الدخول مجددًا.', 401);
      if (url.endsWith('resend-otp')) {
        const wait = 60 - Math.floor((Date.now() - challenge.issuedAt) / 1000);
        if (wait > 0)
          return fail('OTP_RATE_LIMITED', 'انتظر قبل إعادة الإرسال.', 429, {
            retryAfterSeconds: wait,
          });
        return respond(newChallenge());
      }
      if (challenge.attemptsRemaining === 0)
        return fail('OTP_ATTEMPTS_EXCEEDED', 'نفدت المحاولات. سجّل الدخول مجددًا.', 401);
      if (Date.now() - challenge.issuedAt >= 120000)
        return fail('OTP_EXPIRED', 'انتهت صلاحية الرمز.', 401);
      if (body?.code !== '123456') {
        challenge.attemptsRemaining--;
        return fail(
          challenge.attemptsRemaining ? 'OTP_INVALID' : 'OTP_ATTEMPTS_EXCEEDED',
          'رمز التحقق غير صحيح.',
          401,
          { attemptsRemaining: challenge.attemptsRemaining },
        );
      }
      challenge.consumed = true;
      user = makeUser('VOTER');
      return respond({ token: 'development-only-token', user });
    }
    if (!user || !config.headers.get('Authorization'))
      return fail('UNAUTHORIZED', 'انتهت الجلسة. سجّل الدخول.', 401);
    if (url === '/auth/me') return respond({ user });
    if (
      (url.startsWith('/super-admin/') && user.role !== 'SUPER_ADMIN') ||
      (url.startsWith('/admin/') && user.role !== 'ADMIN') ||
      (url.startsWith('/elections/') && user.role !== 'VOTER')
    )
      return fail('FORBIDDEN', 'لا تملك صلاحية الوصول.');
    if (url === '/super-admin/dashboard')
      return respond({
        organizationCount: organizations.length,
        activeOrganizationCount: organizations.filter((v) => v.status === 'ACTIVE').length,
        suspendedOrganizationCount: organizations.filter((v) => v.status === 'SUSPENDED').length,
        adminCount: 1,
        organizationsByType: {
          COMPANY: organizations.filter((v) => v.type === 'COMPANY').length,
          COMMUNITY: organizations.filter((v) => v.type === 'COMMUNITY').length,
          ASSOCIATION: organizations.filter((v) => v.type === 'ASSOCIATION').length,
        },
      });
    if (url === '/super-admin/organizations') {
      if (method === 'get') return respond({ organizations });
      const organization: Organization = {
        ...(body as unknown as Organization),
        id: id(),
        createdAt: new Date().toISOString(),
        status: 'ACTIVE',
      };
      organizations.push(organization);
      return respond({ organization });
    }
    if (url.startsWith('/super-admin/organizations/')) {
      const organization = organizations.find((v) => v.id === url.split('/')[3]);
      if (!organization) return fail('NOT_FOUND', 'المؤسسة غير موجودة.', 404);
      if (url.endsWith('/admins')) {
        const { fullName, username, phoneNumber } = body ?? {};
        return respond({
          admin: {
            id: id(),
            fullName,
            username,
            phoneNumber,
            role: 'ADMIN',
            organizationId: organization.id,
          },
        });
      }
      Object.assign(organization, body);
      return respond({ organization });
    }
    if (url === '/admin/elections' || url === '/elections/current') {
      if (method === 'get') return respond({ elections });
      const election = { ...(body as unknown as Election), id: id(), status: 'UPCOMING' as const };
      elections.push(election);
      candidates.set(election.id, []);
      voters.set(election.id, []);
      return respond({ election });
    }
    const eid = url.split('/')[url.startsWith('/admin/') ? 3 : 2];
    const election = elections.find((v) => v.id === eid);
    if (url === '/admin/dashboard') {
      const selected = elections.find((v) => v.id === config.params?.electionId) ?? elections[0];
      const list = voters.get(selected?.id ?? '') ?? [];
      const voted = list.filter((v) => v.hasVoted).length;
      return respond({
        election: selected ?? null,
        stats: {
          eligibleVoters: list.length,
          votedCount: voted,
          notVotedCount: list.length - voted,
          participationRate: list.length ? (voted / list.length) * 100 : 0,
          candidateCount: candidates.get(selected?.id ?? '')?.length ?? 0,
        },
      });
    }
    if (url.startsWith('/admin/candidates/')) {
      for (const [key, list] of candidates) {
        const candidate = list.find((v) => v.id === url.split('/')[3]);
        if (candidate) {
          if (elections.find((v) => v.id === key)?.status !== 'UPCOMING')
            return fail('VALIDATION_ERROR', 'تجمّدت بيانات الانتخابات بعد بدئها.', 409);
          if (method === 'delete') {
            candidates.set(
              key,
              list.filter((v) => v.id !== candidate.id),
            );
            return respond({ deleted: true });
          }
          Object.assign(candidate, body);
          return respond({ candidate });
        }
      }
    }
    if (url.startsWith('/admin/voters/') && url.endsWith('/reset-password'))
      return respond({ voterId: url.split('/')[3], smsStatus: 'SENT' });
    if (!election) return fail('NOT_FOUND', 'الانتخابات غير موجودة.', 404);
    if (method === 'patch') {
      if (election.status !== 'UPCOMING')
        return fail('VALIDATION_ERROR', 'لا يمكن تعديل انتخابات بدأت.', 409);
      Object.assign(election, body);
      return respond({ election });
    }
    if (url.endsWith('/candidates')) {
      const list = candidates.get(election.id) ?? [];
      if (method === 'get') return respond({ candidates: list });
      if (election.status !== 'UPCOMING')
        return fail('VALIDATION_ERROR', 'لا يمكن إضافة مرشح بعد البدء.', 409);
      const candidate = {
        ...(body as unknown as Candidate),
        id: id(),
        photoUrl: (body?.photoUrl as string) ?? null,
      };
      list.push(candidate);
      return respond({ candidate });
    }
    if (url.endsWith('/vote/status')) return respond({ hasVoted: participation.has(election.id) });
    if (url.endsWith('/vote')) {
      if (election.status !== 'ACTIVE')
        return fail('ELECTION_NOT_ACTIVE', 'الانتخابات غير جارية.', 409);
      if (participation.has(election.id)) return fail('ALREADY_VOTED', 'سبق تسجيل صوتك.', 409);
      if (!candidates.get(election.id)?.some((v) => v.id === body?.candidateId))
        return fail('INVALID_CANDIDATE', 'المرشح غير صالح.', 400);
      participation.add(election.id);
      return respond({ hasVoted: true });
    }
    if (url.endsWith('/voters')) return respond({ voters: voters.get(election.id) ?? [] });
    if (url.endsWith('/import'))
      return fail(
        'VALIDATION_ERROR',
        'معالجة Excel تتطلب الخادم الحقيقي؛ لم يتم استيراد أي صف.',
        400,
      );
    if (url.endsWith('/send-credentials')) {
      const selected =
        voters
          .get(election.id)
          ?.filter((v) => !body?.voterIds || (body.voterIds as string[]).includes(v.id)) ?? [];
      return respond({
        requestedCount: selected.length,
        sentCount: selected.length,
        failedCount: 0,
        failures: [],
      });
    }
    if (url.includes('/export/'))
      return fail('VALIDATION_ERROR', 'تنزيل Excel متاح عبر الخادم الحقيقي فقط.', 400);
    if (url.endsWith('/results')) {
      if (election.status !== 'CLOSED')
        return fail('RESULTS_NOT_AVAILABLE', 'تتاح النتائج بعد انتهاء الانتخابات.');
      const list = candidates.get(election.id) ?? [];
      const counts = [46, 30, 18, 6];
      return respond({
        electionId: election.id,
        totalVotes: 100,
        candidates: list.map((v, i) => ({
          id: v.id,
          fullName: v.fullName,
          voteCount: counts[i] ?? 0,
          percentage: counts[i] ?? 0,
        })),
      });
    }
    return fail('NOT_FOUND', 'هذه العملية غير متاحة في الوضع التجريبي.', 404);
  };
}
