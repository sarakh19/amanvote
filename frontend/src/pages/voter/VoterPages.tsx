import { formatNumber } from '../../i18n/I18nContext';
import { useI18n } from '../../i18n/I18nContext';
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
  const { t } = useI18n();
  const { user } = useAuth();
  const resource = useResource(() =>
    request<{ elections: Election[] }>('get', '/elections/current'),
  );
  return (
    <>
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
      <div className="election-grid">
        {resource.data?.elections.map((election) => (
          <ElectionCard key={election.id} election={election} />
        ))}
      </div>
    </>
  );
}
function ElectionCard({ election }: { election: Election }) {
  const { t } = useI18n();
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
      <p>{t('startsAt', { date: date(election.startAt, election.timezone) })}</p>
      <p>{t('endsAt', { date: date(election.endAt, election.timezone) })}</p>
      <small>{election.timezone}</small>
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
  if (success)
    return (
      <section className="panel vote-success">
        <div className="success-emblem">
          <CheckCheck size={54} />
        </div>
        <span className="eyebrow">{t('thankYouForParticipating')}</span>
        <h1>{t('yourVoteWasRecordedSuccessfully')}</h1>
        <p>{t('yourParticipationIsCompleteResultsWillBe')}</p>
        <Link className="action" to="/voter">
          {t('backToMyElections')}
        </Link>
        <button className="text-button" onClick={logout}>
          {t('logout')}
        </button>
      </section>
    );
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
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">
            {confirming ? t('step2Of2ReviewYourSelection') : t('step1Of2ChooseACandidate')}
          </span>
          <h1>{election.title}</h1>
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
        <section className="panel confirmation">
          <Avatar name={selected.fullName} url={selected.photoUrl} />
          <span className="eyebrow">{t('selectedCandidate')}</span>
          <h2>{selected.fullName}</h2>
          <Notice>{t('onceYourVoteIsConfirmedYouCannot')}</Notice>
          <Button disabled={pending || uncertain} onClick={() => void vote()}>
            {pending ? t('confirmingYourVote') : t('confirmVote')}
          </Button>
          <button
            className="text-button"
            disabled={pending || uncertain}
            onClick={() => setConfirming(false)}
          >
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
            <span>
              <ShieldCheck size={20} /> {t('yourChoiceStaysPrivate')}
            </span>
            <Button disabled={!selected} onClick={() => setConfirming(true)}>
              {t('continueToReviewSelection')}
            </Button>
          </div>
        </>
      )}
    </>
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
