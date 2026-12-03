import { date, useResource } from '../../hooks/resources';
import { useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Check, CheckCheck, ShieldCheck, Vote } from 'lucide-react';
import { Button } from '../../components/common/Button';
import {
  Avatar,
  Countdown,
  Empty,
  Notice,
  ResourceState,
  StatusBadge,
} from '../../components/common/UI';
import { useAuth } from '../../hooks/useAuth';
import { message, PlatformError, request } from '../../services/platform';
import type { Candidate, Election, ElectionResults, VoteStatus } from '../../types/api';

export function VoterHome() {
  const { user } = useAuth();
  const resource = useResource(() =>
    request<{ elections: Election[] }>('get', '/elections/current'),
  );
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">مساحة الناخب</span>
          <h1>مرحبًا، {user?.fullName}</h1>
          <p>مشاركتك تصنع الفرق. اختر الانتخابات للمتابعة.</p>
        </div>
        <Vote className="heading-icon" size={46} />
      </div>
      <ResourceState {...resource} />
      {resource.data?.elections.length === 0 && <Empty>لا توجد انتخابات متاحة لحسابك حاليًا.</Empty>}
      <div className="election-grid">
        {resource.data?.elections.map((election) => (
          <ElectionCard key={election.id} election={election} />
        ))}
      </div>
    </>
  );
}
function ElectionCard({ election }: { election: Election }) {
  const status = useResource(
    () => request<VoteStatus>('get', `/elections/${election.id}/vote/status`),
    [election.id],
  );
  return (
    <article className="panel election-card">
      <div className="row-between">
        <span className="icon-tile">
          <Vote />
        </span>
        <StatusBadge status={election.status} />
      </div>
      <h2>{election.title}</h2>
      <p>البداية: {date(election.startAt, election.timezone)}</p>
      <p>النهاية: {date(election.endAt, election.timezone)}</p>
      <small>{election.timezone}</small>
      <div className="election-card-bottom">
        <ResourceState {...status} />
        {status.data?.hasVoted && <Notice>تم تسجيل مشاركتك في هذه الانتخابات.</Notice>}
        {election.status === 'UPCOMING' && (
          <>
            <Countdown until={election.startAt} />
            <p>يمكنك التصويت عند بدء الانتخابات.</p>
          </>
        )}
        {election.status === 'ACTIVE' && !status.data?.hasVoted && status.data && (
          <Link className="action" to={`/voter/elections/${election.id}`}>
            استعراض المرشحين والتصويت
          </Link>
        )}
        {election.status === 'CLOSED' && (
          <Link className="action outline" to={`/voter/elections/${election.id}/results`}>
            عرض النتائج
          </Link>
        )}
      </div>
    </article>
  );
}
export function VotingPage() {
  const { id = '' } = useParams();
  const { logout } = useAuth();
  const resource = useResource(async () => {
    const elections = await request<{ elections: Election[] }>('get', '/elections/current');
    const election = elections.elections.find((v) => v.id === id);
    if (!election) throw new PlatformError('NOT_ELIGIBLE', 'هذه الانتخابات غير متاحة لك.');
    const [candidates, status] = await Promise.all([
      request<{ candidates: Candidate[] }>('get', `/elections/${id}/candidates`),
      request<VoteStatus>('get', `/elections/${id}/vote/status`),
    ]);
    return { election, candidates: candidates.candidates, status };
  }, [id]);
  const [selected, setSelected] = useState<Candidate | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [success, setSuccess] = useState(false);
  const [pending, setPending] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [error, setError] = useState('');
  const lock = useRef(false);
  async function checkStatus() {
    setPending(true);
    try {
      const status = await request<VoteStatus>('get', `/elections/${id}/vote/status`);
      setUncertain(false);
      if (status.hasVoted) {
        setSuccess(true);
        setSelected(null);
      } else setError('لم يُسجّل صوتك. يمكنك تأكيد الاختيار مجددًا.');
    } catch (error) {
      setError(message(error));
    } finally {
      setPending(false);
    }
  }
  async function vote() {
    if (lock.current || !selected || uncertain) return;
    lock.current = true;
    setPending(true);
    setError('');
    try {
      const result = await request<VoteStatus>('post', `/elections/${id}/vote`, {
        candidateId: selected.id,
      });
      if (result.hasVoted) {
        setSuccess(true);
        setSelected(null);
      }
    } catch (error) {
      setError(message(error));
      if (
        !(error instanceof PlatformError) ||
        error.code === 'INTERNAL_ERROR' ||
        error.code === 'ALREADY_VOTED'
      ) {
        setUncertain(true);
        try {
          const status = await request<VoteStatus>('get', `/elections/${id}/vote/status`);
          if (status.hasVoted) {
            setSuccess(true);
            setSelected(null);
          }
          setUncertain(false);
        } catch {
          /* Keep submission blocked until status can be checked. */
        }
      } else if (
        ['ELECTION_NOT_ACTIVE', 'NOT_ELIGIBLE', 'INVALID_CANDIDATE'].includes(error.code)
      ) {
        setSelected(null);
        setConfirming(false);
        resource.reload();
      }
    } finally {
      setPending(false);
      lock.current = false;
    }
  }
  if (success)
    return (
      <section className="panel vote-success">
        <div className="success-emblem">
          <CheckCheck size={54} />
        </div>
        <span className="eyebrow">شكرًا لمشاركتك</span>
        <h1>تم تسجيل صوتك بنجاح</h1>
        <p>اكتملت مشاركتك في الانتخابات. ستتاح النتائج بعد انتهائها.</p>
        <Link className="action" to="/voter">
          العودة إلى انتخاباتي
        </Link>
        <button className="text-button" onClick={logout}>
          تسجيل الخروج
        </button>
      </section>
    );
  if (!resource.data)
    return (
      <>
        <h1>التصويت</h1>
        <ResourceState {...resource} />
      </>
    );
  const { election, candidates, status } = resource.data;
  if (status.hasVoted)
    return (
      <>
        <h1>تم تسجيل مشاركتك مسبقًا</h1>
        <Notice>يمكنك التصويت مرة واحدة فقط في كل انتخابات.</Notice>
        <Link to="/voter">العودة إلى انتخاباتي</Link>
      </>
    );
  if (election.status !== 'ACTIVE')
    return (
      <>
        <h1>{election.title}</h1>
        <Notice>التصويت غير متاح لهذه الانتخابات حاليًا.</Notice>
        <Link to="/voter">العودة</Link>
      </>
    );
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">
            {confirming ? 'الخطوة ٢ من ٢ · مراجعة الاختيار' : 'الخطوة ١ من ٢ · اختيار المرشح'}
          </span>
          <h1>{election.title}</h1>
          <p>
            {confirming
              ? 'راجع اختيارك بعناية قبل تأكيد التصويت.'
              : 'تعرّف على البرامج الانتخابية واختر مرشحًا واحدًا.'}
          </p>
        </div>
        <StatusBadge status={election.status} />
      </div>
      {error && <Notice error>{error}</Notice>}
      {uncertain && (
        <Notice error>
          نتيجة الإرسال غير مؤكدة. تحقق من حالة صوتك قبل إعادة المحاولة.
          <Button disabled={pending} onClick={() => void checkStatus()}>
            التحقق من حالة التصويت
          </Button>
        </Notice>
      )}
      {confirming && selected ? (
        <section className="panel confirmation">
          <Avatar name={selected.fullName} url={selected.photoUrl} />
          <span className="eyebrow">المرشح المختار</span>
          <h2>{selected.fullName}</h2>
          <Notice>بعد تأكيد التصويت، لا يمكن تغيير الاختيار أو التصويت مجددًا.</Notice>
          <Button disabled={pending || uncertain} onClick={() => void vote()}>
            {pending ? 'جارٍ تأكيد التصويت…' : 'تأكيد التصويت'}
          </Button>
          <button
            className="text-button"
            disabled={pending || uncertain}
            onClick={() => setConfirming(false)}
          >
            العودة وتغيير الاختيار
          </button>
        </section>
      ) : (
        <>
          <div className="candidate-grid" role="group" aria-label="اختيار مرشح واحد">
            {candidates.map((candidate) => (
              <article
                className={`panel candidate-card ${selected?.id === candidate.id ? 'selected' : ''}`}
                key={candidate.id}
              >
                <Avatar name={candidate.fullName} url={candidate.photoUrl} />
                <h2>{candidate.fullName}</h2>
                <p>{candidate.description}</p>
                <Button
                  variant="outline"
                  aria-pressed={selected?.id === candidate.id}
                  onClick={() => setSelected(candidate)}
                >
                  {selected?.id === candidate.id ? (
                    <>
                      <Check size={20} /> تم الاختيار
                    </>
                  ) : (
                    'اختيار المرشح'
                  )}
                </Button>
              </article>
            ))}
          </div>
          {candidates.length === 0 && <Empty>لم تتم إضافة مرشحين لهذه الانتخابات.</Empty>}
          <div className="vote-action">
            <span>
              <ShieldCheck size={20} /> اختيارك يبقى خاصًا بك
            </span>
            <Button disabled={!selected} onClick={() => setConfirming(true)}>
              متابعة لمراجعة الاختيار
            </Button>
          </div>
        </>
      )}
    </>
  );
}
export function ResultsPage({ adminId }: { adminId?: string }) {
  const { id = '' } = useParams();
  const key = adminId ?? id;
  const resource = useResource(
    () => request<ElectionResults>('get', `${adminId ? '/admin' : ''}/elections/${key}/results`),
    [key, adminId],
  );
  const data = resource.data;
  const max = Math.max(0, ...(data?.candidates.map((v) => v.voteCount) ?? []));
  const winners = data?.candidates.filter((v) => v.voteCount === max) ?? [];
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">شفافية المشاركة</span>
          <h1>نتائج الانتخابات</h1>
          <p>نتائج إجمالية لا تكشف اختيارات الناخبين الفردية.</p>
        </div>
      </div>
      <ResourceState {...resource} />
      {data && (
        <>
          <div className="results-summary panel">
            <span className="icon-tile">
              <Vote />
            </span>
            <div>
              <small>إجمالي الأصوات</small>
              <strong>{data.totalVotes.toLocaleString('ar-SA')}</strong>
            </div>
          </div>
          {data.totalVotes === 0 ? (
            <Empty>لم تُسجّل أصوات في هذه الانتخابات.</Empty>
          ) : (
            <>
              <div className="winner-banner">
                <ShieldCheck size={34} />
                <div>
                  <small>
                    {winners.length > 1 ? 'تعادل في أعلى عدد من الأصوات' : 'المرشح الفائز'}
                  </small>
                  <h2>{winners.map((v) => v.fullName).join('، ')}</h2>
                </div>
              </div>
              <div className="panel results-list">
                {[...data.candidates]
                  .sort((a, b) => b.voteCount - a.voteCount)
                  .map((candidate) => (
                    <div
                      className={`result-row ${candidate.voteCount === max ? 'winner' : ''}`}
                      key={candidate.id}
                    >
                      <div className="row-between">
                        <strong>{candidate.fullName}</strong>
                        <span>
                          {candidate.voteCount} صوت · {candidate.percentage}%
                        </span>
                      </div>
                      <div className="result-track">
                        <div
                          style={{ width: `${Math.min(100, Math.max(0, candidate.percentage))}%` }}
                        />
                      </div>
                    </div>
                  ))}
              </div>
            </>
          )}
        </>
      )}
    </>
  );
}
