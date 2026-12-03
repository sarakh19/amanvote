import { date, useResource } from '../../hooks/resources';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Building2, Plus, ShieldCheck, Users } from 'lucide-react';
import { Button } from '../../components/common/Button';
import {
  Empty,
  Field,
  Modal,
  Notice,
  PasswordInput,
  ResourceState,
  StatusBadge,
} from '../../components/common/UI';
import { message, request } from '../../services/platform';
import type { Organization, OrganizationType, SuperAdminDashboard } from '../../types/api';

const typeLabels: Record<OrganizationType, string> = {
  COMPANY: 'شركة',
  COMMUNITY: 'جالية',
  ASSOCIATION: 'اتحاد',
};
export function SuperOverview() {
  const resource = useResource(() => request<SuperAdminDashboard>('get', '/super-admin/dashboard'));
  const data = resource.data;
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">إدارة المنصة</span>
          <h1>نظرة عامة على المؤسسات</h1>
          <p>إدارة المؤسسات وحسابات مسؤوليها من مساحة واحدة.</p>
        </div>
        <Link className="action" to="/super-admin/organizations">
          <Plus size={19} /> إضافة مؤسسة
        </Link>
      </div>
      <ResourceState {...resource} />
      {data && (
        <>
          <div className="stats-grid">
            {[
              ['إجمالي المؤسسات', data.organizationCount],
              ['المؤسسات النشطة', data.activeOrganizationCount],
              ['المؤسسات الموقوفة', data.suspendedOrganizationCount],
              ['مسؤولو المؤسسات', data.adminCount],
            ].map(([label, value]) => (
              <article className="panel stat-card" key={label}>
                <span className="icon-tile">
                  <Building2 size={22} />
                </span>
                <small>{label}</small>
                <strong>{value}</strong>
                <span className="stat-caption">على مستوى المنصة</span>
              </article>
            ))}
          </div>
          <div className="overview-grid">
            <section className="panel">
              <h2>توزيع المؤسسات</h2>
              {(Object.keys(typeLabels) as OrganizationType[]).map((type) => (
                <div className="result-row" key={type}>
                  <div className="row-between">
                    <strong>{typeLabels[type]}</strong>
                    <span>{data.organizationsByType[type]}</span>
                  </div>
                  <div className="result-track">
                    <div
                      style={{
                        width: `${data.organizationCount ? (data.organizationsByType[type] / data.organizationCount) * 100 : 0}%`,
                      }}
                    />
                  </div>
                </div>
              ))}
              {!data.organizationCount && <Empty>لم تتم إضافة مؤسسات بعد.</Empty>}
            </section>
            <section className="panel">
              <h2>نموذج الخدمة</h2>
              <div className="billing-row">
                <span>المؤسسات المدفوعة · الشركات</span>
                <strong>{data.organizationsByType.COMPANY}</strong>
              </div>
              <div className="billing-row">
                <span>المؤسسات المجانية · الجاليات والاتحادات</span>
                <strong>
                  {data.organizationsByType.COMMUNITY + data.organizationsByType.ASSOCIATION}
                </strong>
              </div>
              <p className="muted">
                الأعداد محسوبة من أنواع المؤسسات وفق نموذج الخدمة المعتمد. التصويت مجاني دائمًا
                للناخبين.
              </p>
            </section>
          </div>
          <div className="privacy-banner">
            <ShieldCheck size={30} />
            <div>
              <strong>صلاحيات واضحة، وخصوصية محفوظة</strong>
              <p>
                هذه المساحة مخصصة لإدارة المؤسسات والمسؤولين. لا تتيح الوصول إلى انتخابات المؤسسات
                أو ناخبيها أو نتائجها.
              </p>
            </div>
          </div>
        </>
      )}
    </>
  );
}
export function OrganizationsPage() {
  const resource = useResource(() =>
    request<{ organizations: Organization[] }>('get', '/super-admin/organizations'),
  );
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('ALL');
  const [editing, setEditing] = useState<Organization | 'new' | null>(null);
  const [changing, setChanging] = useState<Organization | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const list =
    resource.data?.organizations.filter(
      (value) => value.name.includes(search) && (filter === 'ALL' || value.status === filter),
    ) ?? [];
  async function changeStatus() {
    if (!changing || busy) return;
    setBusy(true);
    setError('');
    try {
      await request('patch', `/super-admin/organizations/${changing.id}`, {
        status: changing.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE',
      });
      setChanging(null);
      setSuccess('تم تحديث حالة المؤسسة.');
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
          <span className="eyebrow">شركاء المنصة</span>
          <h1>إدارة المؤسسات</h1>
          <p>تابع بيانات المؤسسات ونوع الخدمة وحالة الوصول.</p>
        </div>
        <Button onClick={() => setEditing('new')}>
          <Plus size={20} /> إضافة مؤسسة
        </Button>
      </div>
      <div className="toolbar">
        <Field
          label="البحث باسم المؤسسة"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="ابحث عن مؤسسة…"
        />
        <label className="field">
          الحالة
          <select value={filter} onChange={(event) => setFilter(event.target.value)}>
            <option value="ALL">جميع المؤسسات</option>
            <option value="ACTIVE">نشطة</option>
            <option value="SUSPENDED">موقوفة</option>
          </select>
        </label>
      </div>
      {success && <Notice>{success}</Notice>}
      <ResourceState {...resource} />
      <div className="panel table-scroll">
        <table>
          <caption className="sr-only">المؤسسات المسجلة</caption>
          <thead>
            <tr>
              <th>المؤسسة</th>
              <th>النوع</th>
              <th>الخدمة</th>
              <th>الحالة</th>
              <th>تاريخ الإنشاء</th>
              <th>الإجراءات</th>
            </tr>
          </thead>
          <tbody>
            {list.map((organization) => (
              <tr key={organization.id}>
                <td>
                  <strong>{organization.name}</strong>
                </td>
                <td>{typeLabels[organization.type]}</td>
                <td>{organization.billingModel === 'PAID' ? 'مدفوعة' : 'مجانية'}</td>
                <td>
                  <StatusBadge status={organization.status} organization />
                </td>
                <td>{date(organization.createdAt)}</td>
                <td>
                  <div className="inline-actions">
                    <button className="text-button" onClick={() => setEditing(organization)}>
                      تعديل
                    </button>
                    <button
                      className="text-button"
                      onClick={() => {
                        setError('');
                        setChanging(organization);
                      }}
                    >
                      {organization.status === 'ACTIVE' ? 'إيقاف' : 'تفعيل'}
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {resource.data && list.length === 0 && <Empty>لا توجد مؤسسات تطابق البحث.</Empty>}
      </div>
      {editing && (
        <OrganizationForm
          organization={editing === 'new' ? undefined : editing}
          close={() => setEditing(null)}
          saved={() => {
            setEditing(null);
            setSuccess('تم حفظ بيانات المؤسسة.');
            resource.reload();
          }}
        />
      )}
      {changing && (
        <Modal
          title={changing.status === 'ACTIVE' ? 'إيقاف المؤسسة' : 'تفعيل المؤسسة'}
          close={() => {
            if (!busy) setChanging(null);
          }}
        >
          <p>
            {changing.status === 'ACTIVE'
              ? `سيتم إيقاف وصول حسابات مؤسسة «${changing.name}». هل تريد المتابعة؟`
              : `هل تريد إعادة تفعيل مؤسسة «${changing.name}»؟`}
          </p>
          {error && <Notice error>{error}</Notice>}
          <div className="form-actions">
            <Button disabled={busy} onClick={() => void changeStatus()}>
              {busy ? 'جارٍ التحديث…' : 'تأكيد'}
            </Button>
            <Button variant="outline" disabled={busy} onClick={() => setChanging(null)}>
              إلغاء
            </Button>
          </div>
        </Modal>
      )}
    </>
  );
}
function OrganizationForm({
  organization,
  close,
  saved,
}: {
  organization?: Organization;
  close: () => void;
  saved: () => void;
}) {
  const [type, setType] = useState<OrganizationType>(organization?.type ?? 'COMPANY');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(event.currentTarget);
    setBusy(true);
    try {
      await request(
        organization ? 'patch' : 'post',
        organization
          ? `/super-admin/organizations/${organization.id}`
          : '/super-admin/organizations',
        {
          name: String(data.get('name')).trim(),
          type,
          billingModel: type === 'COMPANY' ? 'PAID' : 'FREE',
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
      title={organization ? 'تعديل المؤسسة' : 'إضافة مؤسسة'}
      close={() => {
        if (!busy) close();
      }}
    >
      <form onSubmit={submit}>
        <Field
          label="اسم المؤسسة"
          name="name"
          defaultValue={organization?.name}
          required
          minLength={2}
          maxLength={200}
        />
        <label className="field">
          نوع المؤسسة
          <select
            value={type}
            onChange={(event) => setType(event.target.value as OrganizationType)}
          >
            {(Object.keys(typeLabels) as OrganizationType[]).map((value) => (
              <option value={value} key={value}>
                {typeLabels[value]}
              </option>
            ))}
          </select>
        </label>
        <Notice>
          نموذج الخدمة: {type === 'COMPANY' ? 'مدفوع للشركات' : 'مجاني للجاليات والاتحادات'}. معالجة
          الدفع خارج النطاق الحالي.
        </Notice>
        {error && <Notice error>{error}</Notice>}
        <div className="form-actions">
          <Button type="submit" disabled={busy}>
            {busy ? 'جارٍ الحفظ…' : 'حفظ المؤسسة'}
          </Button>
          <Button variant="outline" disabled={busy} onClick={close}>
            إلغاء
          </Button>
        </div>
      </form>
    </Modal>
  );
}
export function AdministratorsPage() {
  const resource = useResource(() =>
    request<{ organizations: Organization[] }>('get', '/super-admin/organizations'),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    setError('');
    setSuccess('');
    setBusy(true);
    try {
      await request('post', `/super-admin/organizations/${data.get('organization')}/admins`, {
        fullName: String(data.get('fullName')).trim(),
        username: String(data.get('username')).trim(),
        phoneNumber: data.get('phoneNumber'),
        password: data.get('password'),
      });
      form.reset();
      setSuccess('تم إنشاء حساب مسؤول المؤسسة. سلّم بيانات الدخول عبر قناة معتمدة.');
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
          <span className="eyebrow">إدارة الحسابات</span>
          <h1>إنشاء مسؤول مؤسسة</h1>
          <p>اربط حساب المسؤول بمؤسسته ليتمكن من إدارة انتخاباتها.</p>
        </div>
        <Users size={42} className="heading-icon" />
      </div>
      <ResourceState {...resource} />
      {success && <Notice>{success}</Notice>}
      {error && <Notice error>{error}</Notice>}
      {resource.data?.organizations.length === 0 ? (
        <Empty>أضف مؤسسة أولًا قبل إنشاء حساب مسؤول لها.</Empty>
      ) : (
        resource.data && (
          <section className="panel form-panel">
            <form onSubmit={submit}>
              <label className="field">
                المؤسسة
                <select name="organization" required defaultValue="">
                  <option value="" disabled>
                    اختر المؤسسة
                  </option>
                  {resource.data.organizations
                    .filter((v) => v.status === 'ACTIVE')
                    .map((organization) => (
                      <option value={organization.id} key={organization.id}>
                        {organization.name}
                      </option>
                    ))}
                </select>
              </label>
              <div className="form-grid">
                <Field
                  label="الاسم الكامل"
                  name="fullName"
                  minLength={2}
                  maxLength={200}
                  required
                  autoComplete="off"
                />
                <Field
                  label="اسم المستخدم"
                  name="username"
                  minLength={3}
                  maxLength={64}
                  required
                  autoComplete="off"
                />
                <Field
                  label="رقم الهاتف بالصيغة الدولية"
                  name="phoneNumber"
                  type="tel"
                  dir="ltr"
                  placeholder="+9665…"
                  pattern="\+[1-9][0-9]{7,14}"
                  required
                />
                <PasswordInput
                  name="password"
                  minLength={12}
                  maxLength={128}
                  required
                  autoComplete="new-password"
                />
              </div>
              <Notice>
                استخدم كلمة مرور لا تقل عن ١٢ محرفًا. لا تُعرض كلمة المرور بعد إنشاء الحساب.
              </Notice>
              <Button type="submit" disabled={busy}>
                {busy ? 'جارٍ إنشاء الحساب…' : 'إنشاء حساب المسؤول'}
              </Button>
            </form>
          </section>
        )
      )}
    </>
  );
}
