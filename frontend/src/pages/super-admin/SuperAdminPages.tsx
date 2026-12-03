import { formatNumber, localizeText } from '../../i18n/I18nContext';
import { useI18n } from '../../i18n/I18nContext';
import { ar } from '../../i18n/ar';
import { date, useResource } from '../../hooks/resources';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Building2, Plus, ShieldCheck, Users, Building, PauseCircle } from 'lucide-react';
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
  COMPANY: ar.company,
  COMMUNITY: ar.community,
  ASSOCIATION: ar.association,
};
export function SuperOverview() {
  const { t } = useI18n();
  const resource = useResource(() => request<SuperAdminDashboard>('get', '/super-admin/dashboard'));
  const data = resource.data;
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">{t('platformAdministration')}</span>
          <h1>{t('organizationOverview')}</h1>
          <p>{t('manageOrganizationsAndTheirAdministratorsAccountsFrom')}</p>
        </div>
        <Link className="action" to="/super-admin/organizations">
          <Plus size={19} /> {t('addOrganization')}
        </Link>
      </div>
      <ResourceState {...resource} />
      {data && (
        <>
          <div className="stats-grid">
            {[
              { label: t('totalOrganizations'), value: data.organizationCount, Icon: Building2 },
              {
                label: t('activeOrganizations'),
                value: data.activeOrganizationCount,
                Icon: Building,
              },
              {
                label: t('suspendedOrganizations'),
                value: data.suspendedOrganizationCount,
                Icon: PauseCircle,
              },
              { label: t('organizationAdministrators'), value: data.adminCount, Icon: Users },
            ].map(({ label, value, Icon }) => (
              <article className="panel stat-card" key={label}>
                <span className="icon-tile">
                  <Icon size={22} />
                </span>
                <small>{label}</small>
                <strong>{typeof value === 'number' ? formatNumber(value) : value}</strong>
                <span className="stat-caption">{t('acrossThePlatform')}</span>
              </article>
            ))}
          </div>
          <div className="overview-grid">
            <section className="panel">
              <h2>{t('organizationDistribution')}</h2>
              {(Object.keys(typeLabels) as OrganizationType[]).map((type) => (
                <div className="result-row" key={type}>
                  <div className="row-between">
                    <strong>{localizeText(typeLabels[type])}</strong>
                    <span>{formatNumber(data.organizationsByType[type])}</span>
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
              {!data.organizationCount && <Empty>{t('noOrganizationsHaveBeenAddedYet')}</Empty>}
            </section>
            <section className="panel">
              <h2>{t('serviceModel')}</h2>
              <div className="billing-row">
                <span>{t('paidOrganizationsCompanies')}</span>
                <strong>{formatNumber(data.organizationsByType.COMPANY)}</strong>
              </div>
              <div className="billing-row">
                <span>{t('freeOrganizationsCommunitiesAndAssociations')}</span>
                <strong>
                  {formatNumber(
                    data.organizationsByType.COMMUNITY + data.organizationsByType.ASSOCIATION,
                  )}
                </strong>
              </div>
              <p className="muted">{t('countsAreBasedOnOrganizationTypesUnder')}</p>
            </section>
          </div>
          <div className="privacy-banner">
            <ShieldCheck size={30} />
            <div>
              <strong>{t('clearPermissionsProtectedPrivacy')}</strong>
              <p>{t('thisWorkspaceManagesOrganizationsAndAdministratorsIt')}</p>
            </div>
          </div>
        </>
      )}
    </>
  );
}
export function OrganizationsPage() {
  const { t } = useI18n();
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
      setSuccess(t('organizationStatusUpdated'));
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
          <span className="eyebrow">{t('platformPartners')}</span>
          <h1>{t('manageOrganizations')}</h1>
          <p>{t('monitorOrganizationDetailsServiceModelsAndAccess')}</p>
        </div>
        <Button onClick={() => setEditing('new')}>
          <Plus size={20} /> {t('addOrganization')}
        </Button>
      </div>
      <div className="toolbar">
        <Field
          label={t('searchByOrganizationName')}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder={t('searchForAnOrganization')}
        />
        <label className="field">
          {t('status')}
          <select value={filter} onChange={(event) => setFilter(event.target.value)}>
            <option value="ALL">{t('allOrganizations')}</option>
            <option value="ACTIVE">{t('active2')}</option>
            <option value="SUSPENDED">{t('suspended')}</option>
          </select>
        </label>
      </div>
      {success && <Notice>{success}</Notice>}
      <ResourceState {...resource} />
      <div className="panel table-scroll">
        <table>
          <caption className="sr-only">{t('registeredOrganizations')}</caption>
          <thead>
            <tr>
              <th>{t('organization')}</th>
              <th>{t('type')}</th>
              <th>{t('service')}</th>
              <th>{t('status')}</th>
              <th>{t('createdOn')}</th>
              <th>{t('actions')}</th>
            </tr>
          </thead>
          <tbody>
            {list.map((organization) => (
              <tr key={organization.id}>
                <td>
                  <strong>{organization.name}</strong>
                </td>
                <td>{localizeText(typeLabels[organization.type])}</td>
                <td>{organization.billingModel === 'PAID' ? t('paid2') : t('free2')}</td>
                <td>
                  <StatusBadge status={organization.status} organization />
                </td>
                <td>{date(organization.createdAt)}</td>
                <td>
                  <div className="inline-actions">
                    <button className="text-button" onClick={() => setEditing(organization)}>
                      {t('edit')}
                    </button>
                    <button
                      className="text-button"
                      onClick={() => {
                        setError('');
                        setChanging(organization);
                      }}
                    >
                      {organization.status === 'ACTIVE' ? t('suspend') : t('activate')}
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {resource.data && list.length === 0 && <Empty>{t('noOrganizationsMatchYourSearch')}</Empty>}
      </div>
      {editing && (
        <OrganizationForm
          organization={editing === 'new' ? undefined : editing}
          close={() => setEditing(null)}
          saved={() => {
            setEditing(null);
            setSuccess(t('organizationDetailsSaved'));
            resource.reload();
          }}
        />
      )}
      {changing && (
        <Modal
          title={
            changing.status === 'ACTIVE' ? t('suspendOrganization') : t('activateOrganization')
          }
          close={() => {
            if (!busy) setChanging(null);
          }}
        >
          <p>
            {changing.status === 'ACTIVE'
              ? t('accessForAccountsIn0WillBe', { 0: changing.name })
              : t('doYouWantToReactivate0', { 0: changing.name })}
          </p>
          {error && <Notice error>{error}</Notice>}
          <div className="form-actions">
            <Button disabled={busy} onClick={() => void changeStatus()}>
              {busy ? t('updating') : t('confirm')}
            </Button>
            <Button variant="outline" disabled={busy} onClick={() => setChanging(null)}>
              {t('cancel')}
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
  const { t } = useI18n();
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
      title={organization ? t('editOrganization') : t('addOrganization')}
      close={() => {
        if (!busy) close();
      }}
    >
      <form onSubmit={submit}>
        <Field
          label={t('organizationName')}
          name="name"
          defaultValue={organization?.name}
          required
          minLength={2}
          maxLength={200}
        />
        <label className="field">
          {t('organizationType')}
          <select
            value={type}
            onChange={(event) => setType(event.target.value as OrganizationType)}
          >
            {(Object.keys(typeLabels) as OrganizationType[]).map((value) => (
              <option value={value} key={value}>
                {localizeText(typeLabels[value])}
              </option>
            ))}
          </select>
        </label>
        <Notice>
          {t('serviceModelDescription', {
            model:
              type === 'COMPANY' ? t('paidForCompanies') : t('freeForCommunitiesAndAssociations'),
          })}
        </Notice>
        {error && <Notice error>{error}</Notice>}
        <div className="form-actions">
          <Button type="submit" disabled={busy}>
            {busy ? t('saving') : t('saveOrganization')}
          </Button>
          <Button variant="outline" disabled={busy} onClick={close}>
            {t('cancel')}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
export function AdministratorsPage() {
  const { t } = useI18n();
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
      setSuccess(t('organizationAdministratorAccountCreatedShareTheLogin'));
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
          <span className="eyebrow">{t('accountManagement')}</span>
          <h1>{t('createOrganizationAdministrator')}</h1>
          <p>{t('linkTheAdministratorSAccountToTheir')}</p>
        </div>
        <Users size={42} className="heading-icon" />
      </div>
      <ResourceState {...resource} />
      {success && <Notice>{success}</Notice>}
      {error && <Notice error>{error}</Notice>}
      {resource.data?.organizations.length === 0 ? (
        <Empty>{t('addAnOrganizationBeforeCreatingAnAdministrator')}</Empty>
      ) : (
        resource.data && (
          <section className="panel form-panel">
            <form onSubmit={submit}>
              <label className="field">
                {t('organization')}
                <select name="organization" required defaultValue="">
                  <option value="" disabled>
                    {t('chooseAnOrganization')}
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
                  label={t('fullName')}
                  name="fullName"
                  minLength={2}
                  maxLength={200}
                  required
                  autoComplete="off"
                />
                <Field
                  label={t('username')}
                  name="username"
                  minLength={3}
                  maxLength={64}
                  required
                  autoComplete="off"
                />
                <Field
                  label={t('phoneNumberInInternationalFormat')}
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
              <Notice>{t('useAPasswordOfAtLeast12')}</Notice>
              <Button type="submit" disabled={busy}>
                {busy ? t('creatingAccount') : t('createAdministratorAccount')}
              </Button>
            </form>
          </section>
        )
      )}
    </>
  );
}
