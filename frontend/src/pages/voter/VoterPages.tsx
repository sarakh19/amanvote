import { formatNumber } from '../../i18n/I18nContext';
import { useI18n } from '../../i18n/I18nContext';
import { date, useResource } from '../../hooks/resources';
import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Check, ShieldCheck, Vote, LoaderCircle, AlertTriangle } from 'lucide-react';
import { VoteSuccess } from '../../components/VoteSuccess';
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

function VoterCountdown({ until }: { until: string }) {
  const { t } = useI18n();
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const seconds = Math.max(0, Math.floor((Date.parse(until) - now) / 1000));
  const units = [
    { label: 'countdownDays', value: Math.floor(seconds / 86400) },
    { label: 'countdownHours', value: Math.floor(seconds / 3600) % 24 },
    { label: 'countdownMinutes', value: Math.floor(seconds / 60) % 60 },
    { label: 'countdownSeconds', value: seconds % 60 },
  ] as const;
  return (
    <div className="voter-clock" aria-label={t('votingEndsIn')}>
      {units.map((unit) => (
        <div key={unit.label}>
          <strong>
            {formatNumber(unit.value, { minimumIntegerDigits: 2, useGrouping: false })}
          </strong>
          <span>{t(unit.label)}</span>
        </div>
      ))}
    </div>
  );
}

function VotingSteps({ step }: { step: 0 | 1 | 2 }) {
  const { t } = useI18n();
  return (
    <ol className="voter-steps" aria-label={t('votingProgress')}>
      {(['votingStepChoose', 'votingStepReview', 'votingStepConfirm'] as const).map(
        (label, index) => (
          <li
            key={label}
            className={index < step ? 'complete' : index === step ? 'current' : ''}
            aria-current={index === step ? 'step' : undefined}
          >
            <span>
              {index < step ? <Check size={15} aria-hidden="true" /> : formatNumber(index + 1)}
            </span>
            {t(label)}
          </li>
        ),
      )}
    </ol>
  );
}

export function VoterHome() {
  const { t } = useI18n();
  const { user } = useAuth();
  const resource = useResource(() =>
    request<{ elections: Election[] }>('get', '/elections/current'),
  );
  return (
    <div className="voter-home">
      <div className="page-heading">
        <div>
          <span className="eyebrow">{t('voterWorkspace')}</span>
          <h1>{t('helloName', { name: user?.fullName })}</h1>
          <p>{t('yourParticipationMakesADifferenceChooseAn')}</p>
        </div>
        <Vote className="heading-icon" size={46} />
      </div>
      <ResourceState {...resource} />
      {resource.data?.elections.length === 0 && (
        <Empty>{t('noElectionsAreCurrentlyAvailableForYour')}</Empty>
      )}
      <div className="election-grid voter-election-grid">
        {resource.data?.elections.map((election) => (
          <ElectionCard key={election.id} election={election} />
        ))}
      </div>
    </div>
  );
}
function ElectionCard({ election }: { election: Election }) {
  const { t } = useI18n();
  const status = useResource(
    () => request<VoteStatus>('get', `/elections/${election.id}/vote/status`),
    [election.id],
  );
  return (
    <article className="panel election-card" data-status={election.status}>
      <div className="row-between voter-election-top">
        <span className="icon-tile">
          <Vote />
        </span>
        <StatusBadge status={election.status} />
      </div>
      <h2>{election.title}</h2>
      {election.status === 'ACTIVE' && !status.data?.hasVoted && (
        <div className="voter-clock-section">
          <p>{t('votingEndsIn')}</p>
          <VoterCountdown until={election.endAt} />
        </div>
      )}
      <div className="voter-election-dates">
        <p>{t('startsAt', { date: date(election.startAt, election.timezone) })}</p>
        <p>{t('endsAt', { date: date(election.endAt, election.timezone) })}</p>
        <small>{election.timezone}</small>
      </div>
      <div className="election-card-bottom">
        <ResourceState {...status} />
        {status.data?.hasVoted && <Notice>{t('yourParticipationInThisElectionHasBeen')}</Notice>}
        {election.status === 'UPCOMING' && (
          <>
            <Countdown until={election.startAt} />
            <p>{t('youCanVoteWhenTheElectionStarts')}</p>
          </>
        )}
        {election.status === 'ACTIVE' && !status.data?.hasVoted && status.data && (
          <Link className="action" to={`/voter/elections/${election.id}`}>
            {t('viewCandidatesAndVote')}
          </Link>
        )}
        {election.status === 'CLOSED' && (
          <Link className="action outline" to={`/voter/elections/${election.id}/results`}>
            {t('viewResults')}
          </Link>
        )}
      </div>
    </article>
  );
}
export function VotingPage() {
  const { t } = useI18n();
  const { id = '' } = useParams();
  const { logout } = useAuth();
  const resource = useResource(async () => {
    const elections = await request<{ elections: Election[] }>('get', '/elections/current');
    const election = elections.elections.find((v) => v.id === id);
    if (!election) throw new PlatformError('NOT_ELIGIBLE', t('thisElectionIsNotAvailableToYou'));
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
      } else setError(t('yourVoteWasNotRecordedYouMay'));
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
  if (success) return <VoteSuccess onLogout={logout} />;
  if (!resource.data)
    return (
      <>
        <h1>{t('voting')}</h1>
        <ResourceState {...resource} />
      </>
    );
  const { election, candidates, status } = resource.data;
  if (status.hasVoted)
    return (
      <>
        <h1>{t('yourParticipationHasAlreadyBeenRecorded')}</h1>
        <Notice>{t('youCanVoteOnlyOnceInEach')}</Notice>
        <Link to="/voter">{t('backToMyElections')}</Link>
      </>
    );
  if (election.status !== 'ACTIVE')
    return (
      <>
        <h1>{election.title}</h1>
        <Notice>{t('votingIsCurrentlyUnavailableForThisElection')}</Notice>
        <Link to="/voter">{t('back')}</Link>
      </>
    );
  return (
    <div className="voter-flow">
      <VotingSteps step={pending ? 2 : confirming ? 1 : 0} />
      <div className="page-heading voter-flow-heading">
        <div>
          <span className="eyebrow">{election.title}</span>
          <h1>{confirming ? t('reviewYourChoice') : t('chooseYourCandidate')}</h1>
          <p>
            {confirming
              ? t('reviewYourSelectionCarefullyBeforeConfirmingYour')
              : t('readTheCandidatesProgramsAndChooseOne')}
          </p>
        </div>
        <StatusBadge status={election.status} />
      </div>
      {error && <Notice error>{error}</Notice>}
      {uncertain && (
        <Notice error>
          {t('theSubmissionOutcomeIsUncertainCheckYour')}
          <Button disabled={pending} onClick={() => void checkStatus()}>
            {t('checkVoteStatus')}
          </Button>
        </Notice>
      )}
      {confirming && selected ? (
        <section className="panel confirmation" aria-busy={pending}>
          <div className="voter-review-profile">
            <Avatar name={selected.fullName} url={selected.photoUrl} />
            <span className="eyebrow">{t('selectedCandidate')}</span>
            <h2>{selected.fullName}</h2>
            <p>{selected.description}</p>
          </div>
          <div className="voter-review-warning" role="note">
            <AlertTriangle size={21} aria-hidden="true" />
            <p>{t('onceYourVoteIsConfirmedYouCannot')}</p>
          </div>
          <Button disabled={pending || uncertain} onClick={() => void vote()}>
            {pending && (
              <LoaderCircle className="voter-submit-spinner" size={20} aria-hidden="true" />
            )}
            {pending ? t('confirmingYourVote') : t('confirmVote')}
          </Button>
          <button
            className="text-button voter-change-selection"
            disabled={pending || uncertain}
            onClick={() => setConfirming(false)}
          >
            <ArrowLeft size={18} aria-hidden="true" />
            {t('goBackAndChangeSelection')}
          </button>
        </section>
      ) : (
        <>
          <div className="candidate-grid" role="group" aria-label={t('selectOneCandidate')}>
            {candidates.map((candidate) => (
              <article
                className={`panel candidate-card ${selected?.id === candidate.id ? 'selected' : ''}`}
                key={candidate.id}
              >
                {selected?.id === candidate.id && (
                  <span className="voter-selected-check" aria-hidden="true">
                    <Check size={16} />
                  </span>
                )}
                <Avatar name={candidate.fullName} url={candidate.photoUrl} />
                <h2>{candidate.fullName}</h2>
                <p className="voter-candidate-preview">{candidate.description}</p>
                <details className="voter-candidate-details">
                  <summary>{t('candidateDetails')}</summary>
                  <p>{candidate.description}</p>
                </details>
                <Button
                  className="voter-candidate-select"
                  variant="outline"
                  aria-pressed={selected?.id === candidate.id}
                  onClick={() => setSelected(candidate)}
                >
                  {selected?.id === candidate.id ? (
                    <>
                      <Check size={20} /> {t('selected')}
                    </>
                  ) : (
                    t('selectCandidate')
                  )}
                </Button>
              </article>
            ))}
          </div>
          {candidates.length === 0 && <Empty>{t('noCandidatesHaveBeenAddedToThis')}</Empty>}
          <div className="vote-action">
            <div className="voter-action-choice">
              <small>{selected ? t('selectedCandidate') : t('selectOneCandidate')}</small>
              <strong>{selected?.fullName ?? t('noCandidateSelected')}</strong>
              <span>
                <ShieldCheck size={15} aria-hidden="true" />
                {t('yourChoiceStaysPrivate')}
              </span>
            </div>
            <Button disabled={!selected} onClick={() => setConfirming(true)}>
              {t('continueToReviewSelection')}
              <ArrowLeft size={18} className="voter-forward-arrow" aria-hidden="true" />
            </Button>
          </div>
          <Link className="voter-back-link" to="/voter">
            <ArrowLeft size={17} aria-hidden="true" />
            {t('backToMyElections')}
          </Link>
        </>
      )}
    </div>
  );
}
export function ResultsPage({ adminId }: { adminId?: string }) {
  const { t } = useI18n();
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
          <span className="eyebrow">{t('participationTransparency')}</span>
          <h1>{t('electionResults')}</h1>
          <p>{t('aggregateResultsThatDoNotRevealIndividual')}</p>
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
              <small>{t('totalVotes')}</small>
              <strong>{formatNumber(data.totalVotes)}</strong>
            </div>
          </div>
          {data.totalVotes === 0 ? (
            <Empty>{t('noVotesWereRecordedInThisElection')}</Empty>
          ) : (
            <>
              <div className="winner-banner">
                <ShieldCheck size={34} />
                <div>
                  <small>
                    {winners.length > 1
                      ? t('tieForTheHighestNumberOfVotes')
                      : t('winningCandidate')}
                  </small>
                  <h2>{winners.map((v) => v.fullName).join(t('step'))}</h2>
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
                          {t('voteTotals', {
                            count: candidate.voteCount,
                            percentage: candidate.percentage,
                          })}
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
