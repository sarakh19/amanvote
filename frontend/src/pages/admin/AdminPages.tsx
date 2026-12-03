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
  return (
    <div className="election-selector">
      <label htmlFor="election-select">الانتخابات الحالية</label>
      <select
        id="election-select"
        value={state.selected?.id ?? ''}
        onChange={(event) => state.choose(event.target.value)}
      >
        {!state.selected && <option value="">لا توجد انتخابات</option>}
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
          <span className="eyebrow">لوحة تحكم المؤسسة</span>
          <h1>نظرة عامة</h1>
          <p>كل ما تحتاجه لمتابعة انتخابات مؤسستك، في مكان واحد.</p>
        </div>
        <Link className="action" to="/admin/elections">
          <Plus size={19} /> إنشاء انتخابات
        </Link>
      </div>
      <ResourceState {...elections} />
      <ElectionSelect state={elections} />
      <ResourceState {...resource} />
      {!elections.loading && !elections.error && !id && (
        <Empty>ابدأ بإنشاء انتخابات جديدة لمؤسستك.</Empty>
      )}
      {data && (
        <>
          <div className="stats-grid">
            {[
              [Users, 'الناخبون المؤهلون', data.stats.eligibleVoters],
              [CheckCheck, 'أدلوا بأصواتهم', data.stats.votedCount],
              [Clock3, 'لم يصوّتوا بعد', data.stats.notVotedCount],
              [BarChart3, 'نسبة المشاركة', `${data.stats.participationRate}%`],
            ].map(([Icon, label, value], index) => {
              const Symbol = Icon as typeof Users;
              return (
                <article className="panel stat-card" key={index}>
                  <span className="icon-tile">
                    <Symbol size={22} />
                  </span>
                  <small>{String(label)}</small>
                  <strong>{String(value)}</strong>
                  <span className="stat-caption">للاقتخابات المحددة</span>
                </article>
              );
            })}
          </div>
          <div className="overview-grid">
            <section className="panel">
              <div className="panel-heading">
                <h2>مشاركة الناخبين</h2>
                <span className="muted">مشاركة إجمالية</span>
              </div>
              <div className="participation-body">
                <div
                  className="donut"
                  style={{
                    background: `conic-gradient(#367A60 ${data.stats.participationRate}%, #edf0ec 0)`,
                  }}
                  role="img"
                  aria-label={`نسبة المشاركة ${data.stats.participationRate}%`}
                >
                  <div>
                    <strong>{data.stats.participationRate}%</strong>
                    <small>نسبة المشاركة</small>
                  </div>
                </div>
                <div className="legend">
                  <p>
                    <i /> صوّتوا <strong>{data.stats.votedCount}</strong>
                  </p>
                  <p>
                    <i className="light" /> لم يصوّتوا <strong>{data.stats.notVotedCount}</strong>
                  </p>
                  <Notice>
                    تُعرض المشاركة فقط. تبقى نتائج المرشحين محجوبة حتى انتهاء الانتخابات.
                  </Notice>
                </div>
              </div>
            </section>
            <section className="panel election-summary">
              <h2>ملخص الانتخابات</h2>
              {data.election && (
                <>
                  <h3>{data.election.title}</h3>
                  <StatusBadge status={data.election.status} />
                  <dl>
                    <div>
                      <dt>البداية</dt>
                      <dd>{date(data.election.startAt, data.election.timezone)}</dd>
                    </div>
                    <div>
                      <dt>النهاية</dt>
                      <dd>{date(data.election.endAt, data.election.timezone)}</dd>
                    </div>
                    <div>
                      <dt>عدد المرشحين</dt>
                      <dd>{data.stats.candidateCount}</dd>
                    </div>
                    <div>
                      <dt>المنطقة الزمنية</dt>
                      <dd>
                        <bdi>{data.election.timezone}</bdi>
                      </dd>
                    </div>
                  </dl>
                  {data.election.status !== 'CLOSED' && (
                    <div className="countdown-box">
                      <small>
                        {data.election.status === 'UPCOMING' ? 'تبدأ بعد' : 'الوقت المتبقي'}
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
            <h2>إجراءات سريعة</h2>
            <div>
              <Link to={`/admin/candidates?electionId=${id}`}>
                <Users /> إدارة المرشحين
              </Link>
              <Link to={`/admin/voters?electionId=${id}`}>
                <Upload /> استيراد الناخبين
              </Link>
              <Link to={`/admin/results?electionId=${id}`}>
                <BarChart3 /> النتائج والتقارير
              </Link>
            </div>
          </section>
        </>
      )}
    </>
  );
}
export function ElectionsPage() {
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
          <span className="eyebrow">تنظيم وإدارة</span>
          <h1>إدارة الانتخابات</h1>
          <p>انتخابات مستقلة، وتجربة إدارة موحدة.</p>
        </div>
        <Button onClick={() => setEditing('new')}>
          <Plus size={20} /> إنشاء انتخابات
        </Button>
      </div>
      <div className="toolbar">
        <Field
          label="البحث عن انتخابات"
          placeholder="اسم الانتخابات…"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <label className="field">
          الحالة
          <select value={filter} onChange={(event) => setFilter(event.target.value)}>
            <option value="ALL">جميع الحالات</option>
            <option value="UPCOMING">قادمة</option>
            <option value="ACTIVE">جارية</option>
            <option value="CLOSED">منتهية</option>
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
            <p>البداية: {date(election.startAt, election.timezone)}</p>
            <p>النهاية: {date(election.endAt, election.timezone)}</p>
            <small>{election.timezone}</small>
            <div className="election-card-bottom">
              <Link className="action outline" to={`/admin/candidates?electionId=${election.id}`}>
                إدارة الانتخابات
              </Link>
              <button
                className="text-button"
                disabled={election.status !== 'UPCOMING'}
                onClick={() => setEditing(election)}
              >
                تعديل البيانات
              </button>
              {election.status !== 'UPCOMING' && (
                <small>تجمّدت المواعيد والمرشحون والأهلية عند البدء.</small>
              )}
            </div>
          </article>
        ))}
      </div>
      {resource.data && list.length === 0 && <Empty>لا توجد انتخابات تطابق البحث.</Empty>}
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
        setError('يجب أن تكون البداية في المستقبل والنهاية بعد البداية.');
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
      title={election ? 'تعديل الانتخابات' : 'إنشاء انتخابات'}
      close={() => {
        if (!busy) close();
      }}
    >
      <form onSubmit={submit}>
        <Field
          label="اسم الانتخابات"
          name="title"
          required
          minLength={2}
          maxLength={200}
          defaultValue={election?.title}
        />
        <label className="field">
          المنطقة الزمنية
          <select value={timezone} onChange={(event) => setTimezone(event.target.value)}>
            {['Asia/Riyadh', 'Europe/Istanbul', 'Asia/Dubai', 'UTC'].map((value) => (
              <option key={value}>{value}</option>
            ))}
          </select>
        </label>
        <Field
          label="تاريخ ووقت البداية"
          name="startAt"
          type="datetime-local"
          required
          defaultValue={election ? localTime(election.startAt, timezone) : ''}
        />
        <Field
          label="تاريخ ووقت النهاية"
          name="endAt"
          type="datetime-local"
          required
          defaultValue={election ? localTime(election.endAt, timezone) : ''}
        />
        <Notice>
          تُدخل المواعيد بحسب المنطقة المختارة وتُرسل بصيغة UTC. يتوقف تعديلها بعد البدء.
        </Notice>
        {error && <Notice error>{error}</Notice>}
        <div className="form-actions">
          <Button type="submit" disabled={busy}>
            {busy ? 'جارٍ الحفظ…' : 'حفظ الانتخابات'}
          </Button>
          <Button variant="outline" disabled={busy} onClick={close}>
            إلغاء
          </Button>
        </div>
      </form>
    </Modal>
  );
}
export function CandidatesAdminPage() {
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
          <h1>إدارة المرشحين</h1>
          <p>الوجوه والبرامج التي تصنع مستقبل المؤسسة.</p>
        </div>
        <Button disabled={!editable} onClick={() => setEditing('new')}>
          <Plus size={20} /> إضافة مرشح
        </Button>
      </div>
      <ResourceState {...elections} />
      <ElectionSelect state={elections} />
      {selected && !editable && (
        <Notice>لا يمكن إضافة المرشحين أو تعديلهم أو حذفهم بعد بدء الانتخابات.</Notice>
      )}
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
                تعديل المرشح
              </button>
              <button
                className="text-button danger"
                disabled={!editable}
                onClick={() => {
                  setError('');
                  setDeleting(candidate);
                }}
              >
                حذف
              </button>
            </div>
          </article>
        ))}
      </div>
      {resource.data?.candidates.length === 0 && <Empty>لا يوجد مرشحون لهذه الانتخابات.</Empty>}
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
          title="حذف المرشح"
          close={() => {
            if (!busy) setDeleting(null);
          }}
        >
          <p>هل تريد حذف {deleting.fullName}؟ لا يمكن التراجع عن الحذف.</p>
          {error && <Notice error>{error}</Notice>}
          <div className="form-actions">
            <Button disabled={busy} onClick={() => void remove()}>
              تأكيد الحذف
            </Button>
            <Button variant="outline" disabled={busy} onClick={() => setDeleting(null)}>
              إلغاء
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
  const [photo, setPhoto] = useState(candidate?.photoUrl ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    if (photo && !photo.startsWith('https://')) {
      setError('يجب أن يبدأ رابط الصورة بـ https://');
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
      title={candidate ? 'تعديل المرشح' : 'إضافة مرشح'}
      close={() => {
        if (!busy) close();
      }}
    >
      <form onSubmit={submit}>
        <Field
          label="الاسم الكامل"
          name="fullName"
          required
          minLength={2}
          maxLength={200}
          defaultValue={candidate?.fullName}
        />
        <Field
          label="رابط الصورة (اختياري)"
          type="url"
          value={photo}
          onChange={(event) => setPhoto(event.target.value)}
          dir="ltr"
        />
        <Avatar
          name={candidate?.fullName ?? 'مرشح جديد'}
          url={photo.startsWith('https://') ? photo : null}
        />
        <label className="field">
          النبذة والبرنامج الانتخابي
          <textarea name="description" maxLength={2000} defaultValue={candidate?.description} />
        </label>
        {error && <Notice error>{error}</Notice>}
        <div className="form-actions">
          <Button type="submit" disabled={busy}>
            {busy ? 'جارٍ الحفظ…' : 'حفظ المرشح'}
          </Button>
          <Button variant="outline" disabled={busy} onClick={close}>
            إلغاء
          </Button>
        </div>
      </form>
    </Modal>
  );
}
export function VotersAdminPage() {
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
      setError('اختر ملف Excel غير فارغ بصيغة .xlsx.');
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
      setError('تعذر تنزيل الملف. تحقق من الخدمة والصلاحيات ثم أعد المحاولة.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>إدارة الناخبين</h1>
          <p>الأهلية والمشاركة، دون الاطلاع على الاختيارات.</p>
        </div>
        <span className="badge">{resource.data?.voters.length ?? 0} ناخب مؤهل</span>
      </div>
      <ResourceState {...elections} />
      <ElectionSelect state={elections} />
      <div className="toolbar voter-tools">
        <div>
          <Button
            disabled={!id || elections.selected?.status !== 'UPCOMING' || importing}
            onClick={() => fileRef.current?.click()}
          >
            <Upload size={19} /> استيراد Excel
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept=".xlsx"
            className="sr-only"
            aria-label="ملف الناخبين"
            onChange={(event) => void upload(event.target.files?.[0])}
          />
          <Button
            variant="outline"
            disabled={!id || busy}
            onClick={() =>
              setAction({
                name: 'إرسال بيانات دخول جديدة لجميع الناخبين؟ سيُعاد توليد كلمات المرور وإبطال القديمة.',
                run: async () => {
                  const result = await request<SendCredentialsResult>(
                    'post',
                    `/admin/elections/${id}/voters/send-credentials`,
                    {},
                  );
                  setDelivery(result);
                  setNotice(`أُرسلت ${result.sentCount} رسالة، وتعذر إرسال ${result.failedCount}.`);
                },
              })
            }
          >
            <Send size={18} /> إرسال بيانات الدخول
          </Button>
        </div>
        <label className="field export-select">
          <span>
            <Download size={17} /> تصدير Excel
          </span>
          <select
            disabled={!id || busy}
            value=""
            onChange={(event) => {
              if (event.target.value) void download(event.target.value);
            }}
          >
            <option value="">اختر قائمة التصدير</option>
            <option value="all">جميع الناخبين</option>
            <option value="voted">الذين صوّتوا</option>
            <option value="not-voted">الذين لم يصوّتوا</option>
          </select>
        </label>
      </div>
      <p className="muted">
        أعمدة الملف المطلوبة: <bdi>national_id, full_name, phone_number</bdi>. تُحفظ الهوية والهاتف
        كنص. يراجع الخادم الصفوف والتكرار وحد الحجم المسموح.
      </p>
      {importing && (
        <Notice>
          <label>
            رفع الملف {progress}%<progress value={progress} max={100} />
          </label>
          {progress === 100 && 'جارٍ معالجة الصفوف…'}
        </Notice>
      )}
      {summary && (
        <Notice>
          تم استيراد {summary.importedCount}، وتخطي {summary.skippedCount}.
          {summary.errors.map((item, index) => (
            <p key={index}>
              الصف {item.row}: {item.message}
            </p>
          ))}
        </Notice>
      )}
      {notice && <Notice>{notice}</Notice>}
      {error && <Notice error>{error}</Notice>}
      <div className="toolbar">
        <Field
          label="البحث بالاسم"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="ابحث عن ناخب…"
        />
        <label className="field">
          المشاركة
          <select value={filter} onChange={(event) => setFilter(event.target.value)}>
            <option value="all">جميع الناخبين</option>
            <option value="voted">صوّتوا</option>
            <option value="not-voted">لم يصوّتوا</option>
          </select>
        </label>
      </div>
      <ResourceState {...resource} />
      <div className="panel table-scroll">
        <table>
          <caption className="sr-only">قائمة الناخبين المؤهلين</caption>
          <thead>
            <tr>
              <th>الاسم</th>
              <th>اسم المستخدم</th>
              <th>الهوية</th>
              <th>الهاتف</th>
              <th>المشاركة</th>
              <th>حالة الإرسال الحالية</th>
              <th>الإجراءات</th>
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
                  <span className="badge">{voter.hasVoted ? 'صوّت' : 'لم يصوّت'}</span>
                </td>
                <td>
                  {delivery
                    ? delivery.failures.some((v) => v.voterId === voter.id)
                      ? 'فشل الإرسال'
                      : 'أُرسل في هذه العملية'
                    : 'غير متاحة في بيانات القائمة'}
                </td>
                <td>
                  <button
                    className="text-button"
                    disabled={busy}
                    onClick={() =>
                      setAction({
                        name: `إعادة تعيين كلمة مرور ${voter.fullName} وإرسالها عبر SMS؟ ستنتهي جلساته الحالية دون تغيير مشاركته.`,
                        run: async () => {
                          await request<ResetPasswordResult>(
                            'post',
                            `/admin/voters/${voter.id}/reset-password`,
                          );
                          setNotice('تمت إعادة التعيين والإرسال.');
                        },
                      })
                    }
                  >
                    إعادة تعيين
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {resource.data && list.length === 0 && <Empty>لا يوجد ناخبون يطابقون البحث.</Empty>}
      </div>
      {action && (
        <Modal
          title="تأكيد الإجراء"
          close={() => {
            if (!busy) setAction(null);
          }}
        >
          <p>{action.name}</p>
          {error && <Notice error>{error}</Notice>}
          <div className="form-actions">
            <Button disabled={busy} onClick={() => void execute()}>
              {busy ? 'جارٍ التنفيذ…' : 'تأكيد'}
            </Button>
            <Button disabled={busy} variant="outline" onClick={() => setAction(null)}>
              إلغاء
            </Button>
          </div>
        </Modal>
      )}
    </>
  );
}
function mask(value: string | null) {
  return value ? `••••••${value.slice(-3)}` : 'غير متاح';
}
export function AdminResultsPage() {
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
            <h1>النتائج محجوبة حاليًا</h1>
            <p>تتاح النتائج الإجمالية بعد انتهاء الانتخابات.</p>
            <Countdown until={elections.selected.endAt} />
          </section>
        )
      ) : (
        !elections.loading && <Empty>اختر انتخابات لعرض النتائج.</Empty>
      )}
    </>
  );
}
