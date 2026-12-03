import { formatNumber, localizeText, localizeError } from '../../i18n/I18nContext';
import { useI18n, translate as t } from '../../i18n/I18nContext';
import { zonedToUtc, localTime } from '../../utils/electionTime';
import { date, useResource } from '../../hooks/resources';
import { useRef, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  BarChart3,
  CheckCheck,
  Clock3,
  Download,
  Plus,
  FileSpreadsheet,
  Search,
  Send,
  Upload,
  Users,
  Vote,
} from 'lucide-react';
import { Button } from '../../components/common/Button';
import {
  Avatar,
  Countdown,
  Empty,
  Field,
  Modal,
  Notice,
  ResourceState,
  ParticipationRing,
  StatusBadge,
} from '../../components/common/UI';
import { message, platformClient, request } from '../../services/platform';
import type {
  AdminDashboard,
  Candidate,
  Election,
  ImportResult,
  ResetPasswordResult,
  SendCredentialsResult,
  Voter,
} from '../../types/api';
import { ResultsPage } from '../voter/VoterPages';

function useElections() {
  const resource = useResource(() => request<{ elections: Election[] }>('get', '/admin/elections'));
  const [params, setParams] = useSearchParams();
  const elections = resource.data?.elections ?? [];
  const selected =
    elections.find((v) => v.id === params.get('electionId')) ??
    elections.find((v) => v.status === 'ACTIVE') ??
    elections[0];
  return {
    ...resource,
    elections,
    selected,
    choose: (id: string) => setParams({ electionId: id }),
  };
}
function ElectionSelect({ state }: { state: ReturnType<typeof useElections> }) {
  const { t } = useI18n();
  return (
    <div className="election-selector">
      <label htmlFor="election-select">{t('currentElections')}</label>
      <select
        id="election-select"
        value={state.selected?.id ?? ''}
        onChange={(event) => state.choose(event.target.value)}
      >
        {!state.selected && <option value="">{t('noElections')}</option>}
        {state.elections.map((election) => (
          <option key={election.id} value={election.id}>
            {election.title}
          </option>
        ))}
      </select>
      {state.selected && <StatusBadge status={state.selected.status} />}
    </div>
  );
}
export function AdminOverview() {
  const { t } = useI18n();
  const elections = useElections();
  const id = elections.selected?.id;
  const resource = useResource(
    () =>
      id
        ? platformClient
            .get<{ success: true; data: AdminDashboard }>('/admin/dashboard', {
              params: { electionId: id },
            })
            .then((v) => v.data.data)
        : Promise.resolve(null),
    [id],
  );
  const data = resource.data;
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">{t('organizationDashboard')}</span>
          <h1>{t('overview')}</h1>
          <p>{t('everythingYouNeedToMonitorYourOrganization')}</p>
        </div>
        <Link className="action" to="/admin/elections">
          <Plus size={19} /> {t('createElection')}
        </Link>
      </div>
      <ResourceState {...elections} />
      <ElectionSelect state={elections} />
      <ResourceState {...resource} />
      {!elections.loading && !elections.error && !id && (
        <Empty>{t('startByCreatingANewElectionFor')}</Empty>
      )}
      {data && (
        <>
          <div className="stats-grid">
            {[
              [Users, t('eligibleVoters'), data.stats.eligibleVoters],
              [CheckCheck, t('haveVoted'), data.stats.votedCount],
              [Clock3, t('haveNotVotedYet'), data.stats.notVotedCount],
              [BarChart3, t('candidateCount'), data.stats.candidateCount],
            ].map(([Icon, label, value], index) => {
              const Symbol = Icon as typeof Users;
              return (
                <article className="panel stat-card" key={index}>
                  <span className="icon-tile">
                    <Symbol size={22} />
                  </span>
                  <small>{String(label)}</small>
                  <strong>{typeof value === 'number' ? formatNumber(value) : String(value)}</strong>
                  <span className="stat-caption">{t('forTheSelectedElection')}</span>
                </article>
              );
            })}
          </div>
          <div className="overview-grid">
            <section className="panel">
              <div className="panel-heading">
                <h2>{t('voterParticipation')}</h2>
                <span className="muted">{t('aggregateParticipation')}</span>
              </div>
              <div className="participation-body">
                <ParticipationRing rate={data.stats.participationRate} />
                <div className="legend">
                  <p>
                    <i /> {t('voted')} <strong>{formatNumber(data.stats.votedCount)}</strong>
                  </p>
                  <p className="participation-total">
                    {t('participationFraction', {
                      voted: data.stats.votedCount,
                      eligible: data.stats.eligibleVoters,
                    })}
                  </p>
                  {data.election && <StatusBadge status={data.election.status} />}
                  {data.election?.status === 'ACTIVE' && <Countdown until={data.election.endAt} />}
                  <p>
                    <i className="light" /> {t('notVoted')}{' '}
                    <strong>{formatNumber(data.stats.notVotedCount)}</strong>
                  </p>
                  <Notice>{t('onlyParticipationIsShownCandidateResultsRemain')}</Notice>
                </div>
              </div>
            </section>
            <section className="panel election-summary">
              <h2>{t('electionSummary')}</h2>
              {data.election && (
                <>
                  <h3>{data.election.title}</h3>
                  <StatusBadge status={data.election.status} />
                  <dl>
                    <div>
                      <dt>{t('start2')}</dt>
                      <dd>{date(data.election.startAt, data.election.timezone)}</dd>
                    </div>
                    <div>
                      <dt>{t('end2')}</dt>
                      <dd>{date(data.election.endAt, data.election.timezone)}</dd>
                    </div>
                    <div>
                      <dt>{t('candidateCount')}</dt>
                      <dd>{formatNumber(data.stats.candidateCount)}</dd>
                    </div>
                    <div>
                      <dt>{t('timeZone')}</dt>
                      <dd>
                        <bdi>{data.election.timezone}</bdi>
                      </dd>
                    </div>
                  </dl>
                  {data.election.status !== 'CLOSED' && (
                    <div className="countdown-box">
                      <small>
                        {data.election.status === 'UPCOMING' ? t('startsIn') : t('timeRemaining')}
                      </small>
                      <Countdown
                        until={
                          data.election.status === 'UPCOMING'
                            ? data.election.startAt
                            : data.election.endAt
                        }
                      />
                    </div>
                  )}
                </>
              )}
            </section>
          </div>
          <section className="panel quick-actions">
            <h2>{t('quickActions')}</h2>
            <div>
              <Link to={`/admin/candidates?electionId=${id}`}>
                <Users /> {t('manageCandidates')}
              </Link>
              <Link to={`/admin/voters?electionId=${id}`}>
                <Upload /> {t('importVoters')}
              </Link>
              <Link to={`/admin/results?electionId=${id}`}>
                <BarChart3 /> {t('resultsAndReports')}
              </Link>
            </div>
          </section>
        </>
      )}
    </>
  );
}
export function ElectionsPage() {
  const { t } = useI18n();
  const resource = useElections();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('ALL');
  const [editing, setEditing] = useState<Election | 'new' | null>(null);
  const list = resource.elections.filter(
    (v) => v.title.includes(search) && (filter === 'ALL' || v.status === filter),
  );
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">{t('organizationAndManagement')}</span>
          <h1>{t('manageElections')}</h1>
          <p>{t('independentElectionsOneConsistentManagementExperience')}</p>
        </div>
        <Button onClick={() => setEditing('new')}>
          <Plus size={20} /> {t('createElection')}
        </Button>
      </div>
      <div className="toolbar">
        <Field
          label={t('searchElections')}
          placeholder={t('electionName')}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <label className="field">
          {t('status')}
          <select value={filter} onChange={(event) => setFilter(event.target.value)}>
            <option value="ALL">{t('allStatuses')}</option>
            <option value="UPCOMING">{t('upcoming')}</option>
            <option value="ACTIVE">{t('active')}</option>
            <option value="CLOSED">{t('closed')}</option>
          </select>
        </label>
      </div>
      <ResourceState {...resource} />
      <div className="election-grid">
        {list.map((election) => (
          <article className="panel election-card" key={election.id}>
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
              <Link className="action outline" to={`/admin/candidates?electionId=${election.id}`}>
                {t('manageElections')}
              </Link>
              <button
                className="text-button"
                disabled={election.status !== 'UPCOMING'}
                onClick={() => setEditing(election)}
              >
                {t('editDetails')}
              </button>
              {election.status !== 'UPCOMING' && (
                <small>{t('schedulesCandidatesAndEligibilityWereFrozenWhen')}</small>
              )}
            </div>
          </article>
        ))}
      </div>
      {resource.data && list.length === 0 && <Empty>{t('noElectionsMatchYourSearch')}</Empty>}
      {editing && (
        <ElectionForm
          election={editing === 'new' ? undefined : editing}
          close={() => setEditing(null)}
          saved={() => {
            setEditing(null);
            resource.reload();
          }}
        />
      )}
    </>
  );
}
function ElectionForm({
  election,
  close,
  saved,
}: {
  election?: Election;
  close: () => void;
  saved: () => void;
}) {
  const { t } = useI18n();
  const [timezone, setTimezone] = useState(election?.timezone ?? 'Asia/Riyadh');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    try {
      const startAt = zonedToUtc(String(form.get('startAt')), timezone);
      const endAt = zonedToUtc(String(form.get('endAt')), timezone);
      if (endAt <= startAt || Date.parse(startAt) <= Date.now()) {
        setError(t('theStartMustBeInTheFuture'));
        return;
      }
      setBusy(true);
      setError('');
      await request(
        election ? 'patch' : 'post',
        election ? `/admin/elections/${election.id}` : '/admin/elections',
        { title: String(form.get('title')).trim(), startAt, endAt, timezone },
      );
      saved();
    } catch (error) {
      setError(
        error instanceof Error && !(error.name === 'PlatformError')
          ? error.message
          : message(error),
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal
      title={election ? t('editElection') : t('createElection')}
      close={() => {
        if (!busy) close();
      }}
    >
      <form onSubmit={submit}>
        <Field
          label={t('electionName2')}
          name="title"
          required
          minLength={2}
          maxLength={200}
          defaultValue={election?.title}
        />
        <label className="field">
          {t('timeZone')}
          <select value={timezone} onChange={(event) => setTimezone(event.target.value)}>
            {['Asia/Riyadh', 'Europe/Istanbul', 'Asia/Dubai', 'UTC'].map((value) => (
              <option key={value}>{value}</option>
            ))}
          </select>
        </label>
        <Field
          label={t('startDateAndTime')}
          name="startAt"
          type="datetime-local"
          required
          defaultValue={election ? localTime(election.startAt, timezone) : ''}
        />
        <Field
          label={t('endDateAndTime')}
          name="endAt"
          type="datetime-local"
          required
          defaultValue={election ? localTime(election.endAt, timezone) : ''}
        />
        <Notice>{t('timesAreEnteredInTheSelectedTime')}</Notice>
        {error && <Notice error>{error}</Notice>}
        <div className="form-actions">
          <Button type="submit" disabled={busy}>
            {busy ? t('saving') : t('saveElection')}
          </Button>
          <Button variant="outline" disabled={busy} onClick={close}>
            {t('cancel')}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
export function CandidatesAdminPage() {
  const { t } = useI18n();
  const elections = useElections();
  const selected = elections.selected;
  const resource = useResource(
    () =>
      selected
        ? request<{ candidates: Candidate[] }>('get', `/admin/elections/${selected.id}/candidates`)
        : Promise.resolve({ candidates: [] }),
    [selected?.id],
  );
  const [editing, setEditing] = useState<Candidate | 'new' | null>(null);
  const [deleting, setDeleting] = useState<Candidate | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const editable = selected?.status === 'UPCOMING';
  async function remove() {
    if (!deleting || busy) return;
    setBusy(true);
    try {
      await request('delete', `/admin/candidates/${deleting.id}`);
      setDeleting(null);
      resource.reload();
    } catch (error) {
      setError(message(error));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>{t('manageCandidates')}</h1>
          <p>{t('thePeopleAndProgramsShapingYourOrganization')}</p>
        </div>
        <Button disabled={!editable} onClick={() => setEditing('new')}>
          <Plus size={20} /> {t('addCandidate')}
        </Button>
      </div>
      <ResourceState {...elections} />
      <ElectionSelect state={elections} />
      {selected && !editable && <Notice>{t('candidatesCannotBeAddedEditedOrDeleted')}</Notice>}
      <ResourceState {...resource} />
      <div className="candidate-grid">
        {resource.data?.candidates.map((candidate) => (
          <article className="panel candidate-card" key={candidate.id}>
            <Avatar name={candidate.fullName} url={candidate.photoUrl} />
            <h2>{candidate.fullName}</h2>
            <p>{candidate.description}</p>
            <div className="row-between">
              <button
                className="text-button"
                disabled={!editable}
                onClick={() => setEditing(candidate)}
              >
                {t('editCandidate')}
              </button>
              <button
                className="text-button danger"
                disabled={!editable}
                onClick={() => {
                  setError('');
                  setDeleting(candidate);
                }}
              >
                {t('delete')}
              </button>
            </div>
          </article>
        ))}
      </div>
      {resource.data?.candidates.length === 0 && <Empty>{t('noCandidatesForThisElection')}</Empty>}
      {editing && selected && (
        <CandidateForm
          electionId={selected.id}
          candidate={editing === 'new' ? undefined : editing}
          close={() => setEditing(null)}
          saved={() => {
            setEditing(null);
            resource.reload();
          }}
        />
      )}
      {deleting && (
        <Modal
          title={t('deleteCandidate')}
          close={() => {
            if (!busy) setDeleting(null);
          }}
        >
          <p>{t('deleteCandidatePrompt', { name: deleting.fullName })}</p>
          {error && <Notice error>{error}</Notice>}
          <div className="form-actions">
            <Button disabled={busy} onClick={() => void remove()}>
              {t('confirmDeletion')}
            </Button>
            <Button variant="outline" disabled={busy} onClick={() => setDeleting(null)}>
              {t('cancel')}
            </Button>
          </div>
        </Modal>
      )}
    </>
  );
}
function CandidateForm({
  electionId,
  candidate,
  close,
  saved,
}: {
  electionId: string;
  candidate?: Candidate;
  close: () => void;
  saved: () => void;
}) {
  const { t } = useI18n();
  const [photo, setPhoto] = useState(candidate?.photoUrl ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    if (photo && !photo.startsWith('https://')) {
      setError(t('thePhotoURLMustStartWithHttps'));
      return;
    }
    setBusy(true);
    try {
      await request(
        candidate ? 'patch' : 'post',
        candidate
          ? `/admin/candidates/${candidate.id}`
          : `/admin/elections/${electionId}/candidates`,
        {
          fullName: String(form.get('fullName')).trim(),
          description: form.get('description'),
          photoUrl: photo || null,
        },
      );
      saved();
    } catch (error) {
      setError(message(error));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal
      title={candidate ? t('editCandidate') : t('addCandidate')}
      close={() => {
        if (!busy) close();
      }}
    >
      <form onSubmit={submit}>
        <Field
          label={t('fullName')}
          name="fullName"
          required
          minLength={2}
          maxLength={200}
          defaultValue={candidate?.fullName}
        />
        <Field
          label={t('photoURLOptional')}
          type="url"
          value={photo}
          onChange={(event) => setPhoto(event.target.value)}
          dir="ltr"
        />
        <Avatar
          name={candidate?.fullName ?? t('newCandidate')}
          url={photo.startsWith('https://') ? photo : null}
        />
        <label className="field">
          {t('biographyAndElectionProgram')}
          <textarea name="description" maxLength={2000} defaultValue={candidate?.description} />
        </label>
        {error && <Notice error>{error}</Notice>}
        <div className="form-actions">
          <Button type="submit" disabled={busy}>
            {busy ? t('saving') : t('saveCandidate')}
          </Button>
          <Button variant="outline" disabled={busy} onClick={close}>
            {t('cancel')}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
export function VotersAdminPage() {
  const { t } = useI18n();
  const elections = useElections();
  const id = elections.selected?.id;
  const resource = useResource(
    () =>
      id
        ? request<{ voters: Voter[] }>('get', `/admin/elections/${id}/voters`)
        : Promise.resolve({ voters: [] }),
    [id],
  );
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [action, setAction] = useState<{ name: string; run: () => Promise<unknown> } | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [importing, setImporting] = useState(false);
  const [summary, setSummary] = useState<ImportResult>();
  const [progress, setProgress] = useState(0);
  const [delivery, setDelivery] = useState<SendCredentialsResult>();
  const fileRef = useRef<HTMLInputElement>(null);
  const list =
    resource.data?.voters.filter(
      (v) =>
        v.fullName.includes(search) && (filter === 'all' || v.hasVoted === (filter === 'voted')),
    ) ?? [];
  async function execute() {
    if (!action || busy) return;
    setBusy(true);
    setError('');
    try {
      await action.run();
      setAction(null);
      resource.reload();
    } catch (error) {
      setError(message(error));
    } finally {
      setBusy(false);
    }
  }
  async function upload(file?: File) {
    if (!file || !id || importing) return;
    setError('');
    setSummary(undefined);
    if (!file.name.toLowerCase().endsWith('.xlsx') || !file.size) {
      setError(t('chooseANonemptyExcelFileInXlsx'));
      return;
    }
    setImporting(true);
    setProgress(0);
    const body = new FormData();
    body.append('file', file);
    try {
      const result = await platformClient.post<{ success: true; data: ImportResult }>(
        `/admin/elections/${id}/voters/import`,
        body,
        {
          headers: { 'Content-Type': undefined },
          onUploadProgress: (event) =>
            setProgress(event.total ? Math.round((event.loaded / event.total) * 100) : 0),
        },
      );
      setSummary(result.data.data);
      resource.reload();
    } catch (error) {
      setError(message(error));
    } finally {
      setImporting(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }
  async function download(kind: string) {
    if (!id || busy) return;
    setBusy(true);
    setError('');
    try {
      const result = await platformClient.get(`/admin/elections/${id}/export/${kind}`, {
        responseType: 'blob',
      });
      const url = URL.createObjectURL(result.data);
      const link = document.createElement('a');
      link.href = url;
      link.download = `voters-${kind}.xlsx`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setError(t('unableToDownloadTheFileCheckThe'));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>{t('manageVoters')}</h1>
          <p>{t('eligibilityAndParticipationWithoutAccessToIndividual')}</p>
        </div>
        <span className="badge">
          {t('eligibleVoterCount', { count: resource.data?.voters.length ?? 0 })}
        </span>
      </div>
      <ResourceState {...elections} />
      <ElectionSelect state={elections} />
      <div className="voter-overview-grid">
        <section className="panel voter-participation">
          <div className="panel-heading">
            <h2>{t('voterParticipation')}</h2>
            {elections.selected && <StatusBadge status={elections.selected.status} />}
          </div>
          <ResourceState {...resource} />
          {!resource.loading && resource.data && (
            <div className="participation-body">
              <ParticipationRing
                rate={
                  resource.data?.voters.length
                    ? Math.round(
                        (resource.data.voters.filter((v) => v.hasVoted).length /
                          resource.data.voters.length) *
                          100,
                      )
                    : 0
                }
              />
              <div className="legend">
                <p>
                  <i />
                  {t('voted')}
                  <strong>
                    {formatNumber(resource.data?.voters.filter((v) => v.hasVoted).length ?? 0)}
                  </strong>
                </p>
                <p>
                  <i className="light" />
                  {t('notVoted')}
                  <strong>
                    {formatNumber(resource.data?.voters.filter((v) => !v.hasVoted).length ?? 0)}
                  </strong>
                </p>
                {elections.selected?.status === 'ACTIVE' && (
                  <Countdown until={elections.selected.endAt} />
                )}
                <p className="muted">{t('aggregateParticipation')}</p>
              </div>
            </div>
          )}
        </section>
        <section className="panel voter-import-card">
          <h2>
            <FileSpreadsheet size={22} />
            {t('importExcel')}
          </h2>
          <div className="toolbar voter-tools">
            <div>
              <Button
                className="excel-upload"
                disabled={!id || elections.selected?.status !== 'UPCOMING' || importing}
                onClick={() => fileRef.current?.click()}
              >
                <Upload size={30} /> {t('importExcel')}
              </Button>
              <input
                ref={fileRef}
                type="file"
                accept=".xlsx"
                className="sr-only"
                aria-label={t('voterFile')}
                onChange={(event) => void upload(event.target.files?.[0])}
              />
              <Button
                variant="outline"
                disabled={!id || busy}
                onClick={() =>
                  setAction({
                    name: t('sendNewLoginCredentialsToAllVoters'),
                    run: async () => {
                      const result = await request<SendCredentialsResult>(
                        'post',
                        `/admin/elections/${id}/voters/send-credentials`,
                        {},
                      );
                      setDelivery(result);
                      setNotice(
                        t('sent0Messages1CouldNotBe', {
                          0: result.sentCount,
                          1: result.failedCount,
                        }),
                      );
                    },
                  })
                }
              >
                <Send size={18} /> {t('sendLoginCredentials')}
              </Button>
            </div>
          </div>
          <p className="muted">
            {t('importColumns', { columns: 'national_id, full_name, phone_number' })}
          </p>
        </section>
      </div>
      {importing && (
        <Notice>
          <label>
            {t('uploadProgress', { progress })}
            <progress value={progress} max={100} />
          </label>
          {progress === 100 && t('processingRows')}
        </Notice>
      )}
      {summary && (
        <Notice>
          {t('importSummary', { imported: summary.importedCount, skipped: summary.skippedCount })}
          {summary.errors.map((item, index) => (
            <p key={index}>
              {t('importRow', { row: item.row, message: localizeError(item.message) })}
            </p>
          ))}
        </Notice>
      )}
      {notice && <Notice>{notice}</Notice>}
      {error && <Notice error>{error}</Notice>}
      <div className="toolbar voter-table-toolbar">
        <h2>{t('manageVoters')}</h2>
        <div className="search-with-icon">
          <Search size={18} aria-hidden="true" />
          <Field
            label={t('searchByName')}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t('searchForAVoter')}
          />
        </div>
        <label className="field">
          {t('participation')}
          <select value={filter} onChange={(event) => setFilter(event.target.value)}>
            <option value="all">{t('allVoters')}</option>
            <option value="voted">{t('voted')}</option>
            <option value="not-voted">{t('notVoted')}</option>
          </select>
        </label>
        <label className="field export-select">
          <span>
            <Download size={17} /> {t('exportExcel')}
          </span>
          <select
            disabled={!id || busy}
            value=""
            onChange={(event) => {
              if (event.target.value) void download(event.target.value);
            }}
          >
            <option value="">{t('chooseAnExportList')}</option>
            <option value="all">{t('allVoters')}</option>
            <option value="voted">{t('votersWhoVoted')}</option>
            <option value="not-voted">{t('votersWhoHaveNotVoted')}</option>
          </select>
        </label>
      </div>
      <ResourceState {...resource} />
      <div className="panel table-scroll">
        <table>
          <caption className="sr-only">{t('eligibleVoterList')}</caption>
          <thead>
            <tr>
              <th>{t('name')}</th>
              <th>{t('username')}</th>
              <th>{t('id')}</th>
              <th>{t('phone')}</th>
              <th>{t('participation')}</th>
              <th>{t('currentDeliveryStatus')}</th>
              <th>{t('actions')}</th>
            </tr>
          </thead>
          <tbody>
            {list.map((voter) => (
              <tr key={voter.id}>
                <td>
                  <strong>{voter.fullName}</strong>
                </td>
                <td>
                  <bdi>{voter.username}</bdi>
                </td>
                <td>
                  <bdi>{mask(voter.nationalId)}</bdi>
                </td>
                <td>
                  <bdi>{mask(voter.phoneNumber)}</bdi>
                </td>
                <td>
                  <span className={`badge ${voter.hasVoted ? 'voted' : 'not-voted'}`}>
                    {voter.hasVoted ? t('hasVoted') : t('hasNotVoted')}
                  </span>
                </td>
                <td>
                  {delivery
                    ? delivery.failures.some((v) => v.voterId === voter.id)
                      ? t('deliveryFailed')
                      : t('sentInThisOperation')
                    : t('notAvailableInTheListData')}
                </td>
                <td>
                  <button
                    className="text-button"
                    title={t('reset')}
                    disabled={busy}
                    onClick={() =>
                      setAction({
                        name: t('resetThePasswordFor0AndSend', { 0: voter.fullName }),
                        run: async () => {
                          await request<ResetPasswordResult>(
                            'post',
                            `/admin/voters/${voter.id}/reset-password`,
                          );
                          setNotice(t('passwordResetAndMessageSent'));
                        },
                      })
                    }
                  >
                    {t('reset')}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {resource.data && list.length === 0 && <Empty>{t('noVotersMatchYourSearch')}</Empty>}
      </div>
      {action && (
        <Modal
          title={t('confirmAction')}
          close={() => {
            if (!busy) setAction(null);
          }}
        >
          <p>{localizeText(action.name)}</p>
          {error && <Notice error>{error}</Notice>}
          <div className="form-actions">
            <Button disabled={busy} onClick={() => void execute()}>
              {busy ? t('processing') : t('confirm')}
            </Button>
            <Button disabled={busy} variant="outline" onClick={() => setAction(null)}>
              {t('cancel')}
            </Button>
          </div>
        </Modal>
      )}
    </>
  );
}
function mask(value: string | null) {
  return value ? `••••••${value.slice(-3)}` : t('notAvailable');
}
export function AdminResultsPage() {
  const { t } = useI18n();
  const elections = useElections();
  return (
    <>
      <ResourceState {...elections} />
      <ElectionSelect state={elections} />
      {elections.selected ? (
        elections.selected.status === 'CLOSED' ? (
          <ResultsPage adminId={elections.selected.id} />
        ) : (
          <section className="panel locked-results">
            <Clock3 size={44} />
            <h1>{t('resultsAreCurrentlyHidden')}</h1>
            <p>{t('aggregateResultsBecomeAvailableAfterTheElection')}</p>
            <Countdown until={elections.selected.endAt} />
          </section>
        )
      ) : (
        !elections.loading && <Empty>{t('chooseAnElectionToViewResults')}</Empty>
      )}
    </>
  );
}
