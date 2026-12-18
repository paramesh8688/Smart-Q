import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Bell,
  Building2,
  CalendarDays,
  Check,
  Clock3,
  MapPin,
  Plus,
  RefreshCw,
  Users
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import DashboardLayout from '../layouts/DashboardLayout';
import Badge from '../components/Badge';
import Button from '../components/Button';
import Card from '../components/Card';
import EmptyState from '../components/EmptyState';
import Input from '../components/Input';
import Select from '../components/Select';
import Textarea from '../components/Textarea';
import api from '../services/api';

const emptyOverview = {
  organizations: [],
  pendingOrganizations: [],
  myOrganization: null,
  branches: [],
  queues: [],
  tickets: [],
  appointments: [],
  notifications: []
};

const roleLabels = {
  super_admin: 'Super Admin',
  organization_admin: 'Organization Admin',
  branch_admin: 'Branch Admin',
  customer: 'Customer'
};

const dateTime = (value) => new Date(value).toLocaleString([], {
  dateStyle: 'medium',
  timeStyle: 'short'
});

const statusVariant = (status) => {
  if (['approved', 'completed', 'serving', 'confirmed'].includes(status)) return 'success';
  if (['pending', 'waiting', 'booked'].includes(status)) return 'warning';
  if (['rejected', 'cancelled', 'skipped'].includes(status)) return 'danger';
  return 'info';
};

const SectionTitle = ({ icon: Icon, title, detail, action }) => (
  <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
    <div>
      <h2 className="flex items-center gap-2 text-lg font-bold text-slate-100">
        <Icon size={19} className="text-indigo-400" />
        {title}
      </h2>
      {detail && <p className="mt-1 text-sm text-slate-400">{detail}</p>}
    </div>
    {action}
  </div>
);

const Dashboard = () => {
  const { user, refreshUser } = useAuth();
  const [overview, setOverview] = useState(emptyOverview);
  const [isLoading, setIsLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [organizationForm, setOrganizationForm] = useState({
    name: '',
    category: '',
    address: '',
    phone: '',
    description: ''
  });
  const [selectedOrganizationId, setSelectedOrganizationId] = useState('');
  const [branchForm, setBranchForm] = useState({ name: '', address: '', phone: '' });
  const [managerForm, setManagerForm] = useState({ branchId: '', email: '' });
  const [queueForm, setQueueForm] = useState({
    branchId: '',
    name: '',
    description: '',
    averageServiceMinutes: 10
  });
  const [appointmentForm, setAppointmentForm] = useState({
    branchId: '',
    service: '',
    scheduledAt: '',
    notes: ''
  });

  const loadOverview = useCallback(async () => {
    setError('');
    try {
      const response = await api.get('/workspace/overview');
      setOverview({ ...emptyOverview, ...response.data.data });
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Unable to load your workspace.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    const timer = window.setInterval(loadOverview, 30000);
    return () => window.clearInterval(timer);
  }, [loadOverview]);

  const runAction = async (action, successMessage) => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await action();
      setNotice(successMessage);
      await loadOverview();
      return true;
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'The request could not be completed.');
      return false;
    } finally {
      setBusy(false);
    }
  };

  const submitOrganization = async (event) => {
    event.preventDefault();
    const success = await runAction(
      async () => {
        await api.post('/workspace/organizations', organizationForm);
        await refreshUser();
      },
      'Your organization application is now waiting for review.'
    );
    if (success) {
      setOrganizationForm({ name: '', category: '', address: '', phone: '', description: '' });
    }
  };

  const submitBranch = async (event) => {
    event.preventDefault();
    const organizationId = isSuperAdmin ? selectedOrganizationId : overview.myOrganization?._id;
    const success = await runAction(
      () => api.post(`/workspace/organizations/${organizationId}/branches`, branchForm),
      'Branch created successfully.'
    );
    if (success) setBranchForm({ name: '', address: '', phone: '' });
  };

  const submitManager = async (event) => {
    event.preventDefault();
    const success = await runAction(
      () => api.patch(`/workspace/branches/${managerForm.branchId}/manager`, { email: managerForm.email }),
      'Branch manager assigned successfully.'
    );
    if (success) setManagerForm({ branchId: '', email: '' });
  };

  const submitQueue = async (event) => {
    event.preventDefault();
    const { branchId, ...queue } = queueForm;
    const success = await runAction(
      () => api.post(`/workspace/branches/${branchId}/queues`, queue),
      'Digital queue created successfully.'
    );
    if (success) setQueueForm({ branchId: '', name: '', description: '', averageServiceMinutes: 10 });
  };

  const submitAppointment = async (event) => {
    event.preventDefault();
    const success = await runAction(
      () => api.post('/workspace/appointments', {
        ...appointmentForm,
        scheduledAt: new Date(appointmentForm.scheduledAt).toISOString()
      }),
      'Appointment booked successfully.'
    );
    if (success) setAppointmentForm({ branchId: '', service: '', scheduledAt: '', notes: '' });
  };

  const isCustomer = user?.role === 'customer';
  const isSuperAdmin = user?.role === 'super_admin';
  const canManageBranches = ['super_admin', 'organization_admin'].includes(user?.role);
  const canManageQueues = ['super_admin', 'organization_admin', 'branch_admin'].includes(user?.role);
  const hasApprovedOrganization = overview.myOrganization?.status === 'approved';
  const branchOptions = overview.branches.map((branch) => ({
    value: branch._id,
    label: branch.name
  }));
  const managedBranches = canManageBranches
    ? overview.branches.filter((branch) => isSuperAdmin || String(branch.organizationId?._id || branch.organizationId) === String(organizationBranchId))
    : overview.branches;

  return (
    <DashboardLayout>
      <div className="space-y-8">
        <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="text-sm font-semibold text-indigo-400">{roleLabels[user?.role] || 'Smart-Q'}</p>
            <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-slate-100">
              Welcome, {user?.name?.split(' ')[0]}
            </h1>
            <p className="mt-2 text-sm text-slate-400">
              {isCustomer
                ? 'Find a nearby service, join a live queue, or plan your next visit.'
                : 'Manage service operations and keep every visit moving.'}
            </p>
          </div>
          <Button variant="outline" onClick={loadOverview} disabled={isLoading} className="gap-2">
            <RefreshCw size={15} className={isLoading ? 'animate-spin' : ''} />
            Refresh
          </Button>
        </header>

        {error && (
          <div role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
            {error}
          </div>
        )}
        {notice && (
          <div role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300">
            {notice}
          </div>
        )}

        {isSuperAdmin && (
          <section>
            <SectionTitle
              icon={Check}
              title="Organization review"
              detail="Review applications before organizations can open branches."
            />
            {overview.pendingOrganizations.length ? (
              <div className="grid gap-4 lg:grid-cols-2">
                {overview.pendingOrganizations.map((organization) => (
                  <Card key={organization._id} className="h-full">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <h3 className="font-bold text-slate-100">{organization.name}</h3>
                        <p className="mt-1 text-sm text-slate-400">{organization.category} · {organization.address}</p>
                        <p className="mt-2 text-sm text-slate-300">{organization.description || 'No description provided.'}</p>
                        <p className="mt-3 text-xs text-slate-500">
                          Submitted by {organization.ownerId?.name} ({organization.ownerId?.email})
                        </p>
                      </div>
                      <Badge variant="warning">Pending</Badge>
                    </div>
                    <div className="mt-5 flex gap-2">
                      <Button
                        size="sm"
                        disabled={busy}
                        onClick={() => runAction(
                          () => api.patch(`/workspace/organizations/${organization._id}/review`, { status: 'approved' }),
                          `${organization.name} approved.`
                        )}
                      >
                        Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        disabled={busy}
                        onClick={() => runAction(
                          () => api.patch(`/workspace/organizations/${organization._id}/review`, {
                            status: 'rejected',
                            reviewNote: 'Please contact Smart-Q support for more information.'
                          }),
                          `${organization.name} rejected.`
                        )}
                      >
                        Reject
                      </Button>
                    </div>
                  </Card>
                ))}
              </div>
            ) : <EmptyState title="All caught up" description="There are no organization applications to review." />}
          </section>
        )}

        {isCustomer && (
          <section>
            <SectionTitle
              icon={Building2}
              title="Organization application"
              detail="Run a service location? Submit your organization for Super Admin approval."
            />
            {overview.myOrganization ? (
              <Card>
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h3 className="font-bold text-slate-100">{overview.myOrganization.name}</h3>
                    <p className="mt-1 text-sm text-slate-400">{overview.myOrganization.address}</p>
                    {overview.myOrganization.reviewNote && (
                      <p className="mt-2 text-sm text-amber-300">{overview.myOrganization.reviewNote}</p>
                    )}
                  </div>
                  <Badge variant={statusVariant(overview.myOrganization.status)}>{overview.myOrganization.status}</Badge>
                </div>
                {overview.myOrganization.status === 'rejected' && (
                  <Button
                    className="mt-4"
                    disabled={busy}
                    onClick={() => runAction(
                      () => api.patch(`/workspace/organizations/${overview.myOrganization._id}/resubmit`),
                      'Your organization application has been resubmitted.'
                    )}
                  >
                    Resubmit for review
                  </Button>
                )}
              </Card>
            ) : (
              <Card title="Apply to manage an organization" subtitle="Your account will receive Organization Admin access after review.">
                <form onSubmit={submitOrganization} className="grid gap-4 sm:grid-cols-2">
                  <Input label="Organization name" name="name" value={organizationForm.name} onChange={(event) => setOrganizationForm({ ...organizationForm, name: event.target.value })} required maxLength={120} />
                  <Input label="Category" name="category" value={organizationForm.category} onChange={(event) => setOrganizationForm({ ...organizationForm, category: event.target.value })} placeholder="Healthcare, public services..." maxLength={80} />
                  <Input label="Address" name="address" value={organizationForm.address} onChange={(event) => setOrganizationForm({ ...organizationForm, address: event.target.value })} required maxLength={240} />
                  <Input label="Contact phone" name="phone" value={organizationForm.phone} onChange={(event) => setOrganizationForm({ ...organizationForm, phone: event.target.value })} maxLength={40} />
                  <Textarea label="Description" name="description" value={organizationForm.description} onChange={(event) => setOrganizationForm({ ...organizationForm, description: event.target.value })} className="sm:col-span-2" rows={3} maxLength={1000} />
                  <div className="sm:col-span-2">
                    <Button type="submit" disabled={busy} className="gap-2"><Plus size={15} /> Submit application</Button>
                  </div>
                </form>
              </Card>
            )}
          </section>
        )}

        {canManageBranches && (
          <section className="space-y-4">
            {user?.role === 'organization_admin' && overview.myOrganization?.status !== 'approved' ? (
              <Card>
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h3 className="font-semibold text-slate-100">Organization approval required</h3>
                    <p className="mt-1 text-sm text-slate-400">Branch management becomes available after your application is approved.</p>
                  </div>
                  <Badge variant={statusVariant(overview.myOrganization?.status || 'pending')}>
                    {overview.myOrganization?.status || 'pending'}
                  </Badge>
                </div>
              </Card>
            ) : (hasApprovedOrganization || isSuperAdmin) && (
              <div className="grid gap-4 xl:grid-cols-2">
                <Card title="Add a branch" subtitle="Create a staffed service location.">
                  <form onSubmit={submitBranch} className="space-y-4">
                    {isSuperAdmin && (
                      <Select
                        label="Organization"
                        name="organizationId"
                        value={selectedOrganizationId}
                        onChange={(event) => setSelectedOrganizationId(event.target.value)}
                        options={overview.organizations.map((organization) => ({ value: organization._id, label: organization.name }))}
                        required
                      />
                    )}
                    <Input label="Branch name" name="name" value={branchForm.name} onChange={(event) => setBranchForm({ ...branchForm, name: event.target.value })} required maxLength={120} />
                    <Input label="Address" name="address" value={branchForm.address} onChange={(event) => setBranchForm({ ...branchForm, address: event.target.value })} required maxLength={240} />
                    <Input label="Contact phone" name="phone" value={branchForm.phone} onChange={(event) => setBranchForm({ ...branchForm, phone: event.target.value })} maxLength={40} />
                    <Button type="submit" disabled={busy || (isSuperAdmin && !selectedOrganizationId)} className="gap-2"><Plus size={15} /> Add branch</Button>
                  </form>
                </Card>
                <Card title="Assign a branch admin" subtitle="The staff member must already have a customer account.">
                  <form onSubmit={submitManager} className="space-y-4">
                    <Select label="Branch" name="branchId" value={managerForm.branchId} onChange={(event) => setManagerForm({ ...managerForm, branchId: event.target.value })} options={managedBranches.map((branch) => ({ value: branch._id, label: branch.name }))} required />
                    <Input label="Staff account email" name="email" type="email" value={managerForm.email} onChange={(event) => setManagerForm({ ...managerForm, email: event.target.value })} required />
                    <Button type="submit" disabled={busy || !managedBranches.length}>Assign administrator</Button>
                  </form>
                </Card>
              </div>
            )}
            {(hasApprovedOrganization || isSuperAdmin) && overview.branches.length > 0 && (
              <Card title="Branch directory" subtitle="Activate or pause a branch without deleting its records.">
                <div className="divide-y divide-slate-800">
                  {managedBranches.map((branch) => (
                    <div key={branch._id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                      <div>
                        <p className="font-semibold text-slate-100">{branch.name}</p>
                        <p className="text-xs text-slate-500">{branch.address} · {branch.managerId?.name || 'No branch admin assigned'}</p>
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        onClick={() => runAction(
                          () => api.patch(`/workspace/branches/${branch._id}`, { isActive: !branch.isActive }),
                          `${branch.name} ${branch.isActive ? 'paused' : 'activated'}.`
                        )}
                      >
                        {branch.isActive ? 'Pause branch' : 'Activate branch'}
                      </Button>
                    </div>
                  ))}
                </div>
              </Card>
            )}
          </section>
        )}

        {canManageQueues && (
          <section className="grid gap-5 xl:grid-cols-[minmax(280px,0.8fr)_minmax(0,1.2fr)]">
            <Card title="Create a digital queue" subtitle="Add a service queue to one of your branches.">
              <form onSubmit={submitQueue} className="space-y-4">
                <Select label="Branch" name="branchId" value={queueForm.branchId} onChange={(event) => setQueueForm({ ...queueForm, branchId: event.target.value })} options={branchOptions} required />
                <Input label="Queue name" name="name" value={queueForm.name} onChange={(event) => setQueueForm({ ...queueForm, name: event.target.value })} required maxLength={120} />
                <Textarea label="Description" name="description" value={queueForm.description} onChange={(event) => setQueueForm({ ...queueForm, description: event.target.value })} rows={2} maxLength={500} />
                <Input label="Average service (minutes)" name="averageServiceMinutes" type="number" min="1" max="240" value={queueForm.averageServiceMinutes} onChange={(event) => setQueueForm({ ...queueForm, averageServiceMinutes: event.target.value })} required />
                <Button type="submit" disabled={busy || !branchOptions.length} className="gap-2"><Plus size={15} /> Create queue</Button>
              </form>
            </Card>

            <div>
              <SectionTitle icon={Activity} title="Live queue operations" detail="Open or close queues and call the next waiting ticket." />
              {overview.queues.length ? (
                <div className="space-y-3">
                  {overview.queues.map((queue) => (
                    <Card key={queue._id}>
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <h3 className="font-semibold text-slate-100">{queue.name}</h3>
                          <p className="mt-1 text-sm text-slate-400">{queue.branchId?.name} · ~{queue.averageServiceMinutes} min/service</p>
                          {queue.description && <p className="mt-1 text-xs text-slate-500">{queue.description}</p>}
                        </div>
                        <div className="flex items-center gap-2">
                          <Badge variant={queue.isOpen ? 'success' : 'danger'}>{queue.isOpen ? 'Open' : 'Closed'}</Badge>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={busy}
                            onClick={() => runAction(
                              () => api.patch(`/workspace/queues/${queue._id}`, { isOpen: !queue.isOpen }),
                              `${queue.name} ${queue.isOpen ? 'closed' : 'opened'}.`
                            )}
                          >
                            {queue.isOpen ? 'Close' : 'Open'}
                          </Button>
                          <Button
                            size="sm"
                            disabled={busy}
                            onClick={() => runAction(
                              () => api.post(`/workspace/queues/${queue._id}/next`),
                              'Next waiting ticket called.'
                            )}
                          >
                            Call next
                          </Button>
                        </div>
                      </div>
                    </Card>
                  ))}
                </div>
              ) : <EmptyState title="No queues yet" description="Create a queue to start serving customers." />}
            </div>
          </section>
        )}

        {isCustomer && (
          <section>
            <SectionTitle icon={Building2} title="Find a service" detail="Browse approved organizations and join an open queue." />
            {overview.organizations.length ? (
              <div className="grid gap-4 lg:grid-cols-2">
                {overview.organizations.map((organization) => {
                  const branches = overview.branches.filter((branch) => String(branch.organizationId?._id || branch.organizationId) === String(organization._id));
                  return (
                    <Card key={organization._id} title={organization.name} subtitle={`${organization.category || 'General'} · ${organization.address}`}>
                      <p className="mb-4 text-sm text-slate-400">{organization.description || 'Services available at participating branches.'}</p>
                      <div className="space-y-4">
                        {branches.length ? branches.map((branch) => {
                          const queues = overview.queues.filter((queue) => String(queue.branchId?._id || queue.branchId) === String(branch._id));
                          return (
                            <div key={branch._id} className="rounded-lg border border-slate-700/70 bg-slate-900/40 p-4">
                              <div className="flex items-start gap-2">
                                <MapPin size={16} className="mt-0.5 shrink-0 text-indigo-400" />
                                <div>
                                  <h4 className="font-semibold text-slate-200">{branch.name}</h4>
                                  <p className="text-xs text-slate-500">{branch.address}</p>
                                </div>
                              </div>
                              {queues.length ? (
                                <div className="mt-3 space-y-2">
                                  {queues.map((queue) => (
                                    <div key={queue._id} className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-3">
                                      <div>
                                        <p className="text-sm font-medium text-slate-200">{queue.name}</p>
                                        <p className="text-xs text-slate-500">
                                          {queue.waitingCount} waiting{queue.servingTicket ? ` · Now serving #${queue.servingTicket}` : ''}
                                          {' · '}about {queue.averageServiceMinutes} minutes per visit
                                        </p>
                                      </div>
                                      <Button
                                        size="sm"
                                        disabled={busy || !queue.isOpen}
                                        onClick={() => runAction(
                                          () => api.post(`/workspace/queues/${queue._id}/tickets`),
                                          `You joined ${queue.name}. Check My queue for your ticket.`
                                        )}
                                      >
                                        {queue.isOpen ? 'Join queue' : 'Closed'}
                                      </Button>
                                    </div>
                                  ))}
                                </div>
                              ) : (
                                <p className="mt-3 text-xs text-slate-500">No live queues at this branch yet.</p>
                              )}
                            </div>
                          );
                        }) : <p className="text-sm text-slate-500">No active branches are listed yet.</p>}
                      </div>
                    </Card>
                  );
                })}
              </div>
            ) : <EmptyState title="No approved organizations yet" description="Approved service providers will appear here." />}
          </section>
        )}

        {isCustomer && (
          <section className="grid gap-5 xl:grid-cols-2">
            <Card title="Book an appointment" subtitle="Appointments use 15-minute time slots and are subject to availability.">
              <form onSubmit={submitAppointment} className="space-y-4">
                <Select label="Branch" name="branchId" value={appointmentForm.branchId} onChange={(event) => setAppointmentForm({ ...appointmentForm, branchId: event.target.value })} options={overview.branches.map((branch) => ({ value: branch._id, label: `${branch.name} — ${branch.organizationId?.name || 'Service branch'}` }))} required />
                <Input label="Service" name="service" value={appointmentForm.service} onChange={(event) => setAppointmentForm({ ...appointmentForm, service: event.target.value })} required maxLength={120} />
                <Input label="Date and time" name="scheduledAt" type="datetime-local" value={appointmentForm.scheduledAt} onChange={(event) => setAppointmentForm({ ...appointmentForm, scheduledAt: event.target.value })} required step="900" />
                <Textarea label="Notes (optional)" name="notes" value={appointmentForm.notes} onChange={(event) => setAppointmentForm({ ...appointmentForm, notes: event.target.value })} rows={2} maxLength={500} />
                <Button type="submit" disabled={busy || !overview.branches.length} className="gap-2"><CalendarDays size={15} /> Book appointment</Button>
              </form>
            </Card>
            <div className="space-y-5">
              <Card title="My queue tickets">
                {overview.tickets.length ? (
                  <div className="space-y-3">
                    {overview.tickets.map((ticket) => (
                      <div key={ticket._id} className="flex items-center justify-between gap-3 rounded-lg border border-slate-800 p-3">
                        <div>
                          <p className="font-semibold text-slate-100">{ticket.queueId?.name} · #{ticket.number}</p>
                          <p className="mt-1 text-xs text-slate-500">{ticket.branchId?.name} · {dateTime(ticket.createdAt)}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          <Badge variant={statusVariant(ticket.status)}>{ticket.status}</Badge>
                          {ticket.status === 'waiting' && (
                            <Button size="sm" variant="outline" disabled={busy} onClick={() => runAction(
                              () => api.patch(`/workspace/tickets/${ticket._id}/cancel`),
                              'Ticket cancelled.'
                            )}>Cancel</Button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : <EmptyState title="No tickets yet" description="Join a queue to see your live ticket here." />}
              </Card>
              <Card title="My appointments">
                {overview.appointments.length ? (
                  <div className="space-y-3">
                    {overview.appointments.map((appointment) => (
                      <div key={appointment._id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-800 p-3">
                        <div>
                          <p className="font-semibold text-slate-100">{appointment.service}</p>
                          <p className="mt-1 text-xs text-slate-500">{appointment.branchId?.name} · {dateTime(appointment.scheduledAt)}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          <Badge variant={statusVariant(appointment.status)}>{appointment.status}</Badge>
                          {['booked', 'confirmed'].includes(appointment.status) && (
                            <Button size="sm" variant="outline" disabled={busy} onClick={() => runAction(
                              () => api.patch(`/workspace/appointments/${appointment._id}`, { status: 'cancelled' }),
                              'Appointment cancelled.'
                            )}>Cancel</Button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : <EmptyState title="No appointments yet" description="Book a service time to see it here." />}
              </Card>
            </div>
          </section>
        )}

        {canManageQueues && (
          <section>
            <SectionTitle icon={Users} title="Customers and appointments" detail="View branch activity and update appointment status." />
            <Card>
              {overview.appointments.length ? (
                <div className="divide-y divide-slate-800">
                  {overview.appointments.map((appointment) => (
                    <div key={appointment._id} className="flex flex-wrap items-center justify-between gap-3 py-4 first:pt-0 last:pb-0">
                      <div>
                        <p className="font-semibold text-slate-100">{appointment.service}</p>
                        <p className="mt-1 text-sm text-slate-400">{appointment.customerId?.name} · {appointment.branchId?.name}</p>
                        <p className="mt-1 text-xs text-slate-500">{dateTime(appointment.scheduledAt)}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge variant={statusVariant(appointment.status)}>{appointment.status}</Badge>
                        {appointment.status === 'booked' && (
                          <Button size="sm" disabled={busy} onClick={() => runAction(
                            () => api.patch(`/workspace/appointments/${appointment._id}`, { status: 'confirmed' }),
                            'Appointment confirmed.'
                          )}>Confirm</Button>
                        )}
                        {['booked', 'confirmed'].includes(appointment.status) && (
                          <Button size="sm" variant="outline" disabled={busy} onClick={() => runAction(
                            () => api.patch(`/workspace/appointments/${appointment._id}`, { status: 'completed' }),
                            'Appointment marked complete.'
                          )}>Complete</Button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : <EmptyState title="No appointments scheduled" description="Customer bookings for your branches appear here." />}
            </Card>
          </section>
        )}

        {canManageQueues && (
          <section>
            <SectionTitle icon={Clock3} title="Waiting room" detail="Complete or skip the ticket currently being served." />
            <Card>
              {overview.tickets.length ? (
                <div className="divide-y divide-slate-800">
                  {overview.tickets.map((ticket) => (
                    <div key={ticket._id} className="flex flex-wrap items-center justify-between gap-3 py-4 first:pt-0 last:pb-0">
                      <div>
                        <p className="font-semibold text-slate-100">{ticket.queueId?.name} · Ticket #{ticket.number}</p>
                        <p className="mt-1 text-sm text-slate-400">{ticket.customerId?.name} · {ticket.branchId?.name}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge variant={statusVariant(ticket.status)}>{ticket.status}</Badge>
                        {ticket.status === 'serving' && (
                          <Button size="sm" disabled={busy} onClick={() => runAction(
                            () => api.patch(`/workspace/tickets/${ticket._id}/status`, { status: 'completed' }),
                            'Ticket completed.'
                          )}>Complete</Button>
                        )}
                        {['serving', 'waiting'].includes(ticket.status) && (
                          <Button size="sm" variant="outline" disabled={busy} onClick={() => runAction(
                            () => api.patch(`/workspace/tickets/${ticket._id}/status`, { status: 'skipped' }),
                            'Ticket skipped.'
                          )}>Skip</Button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : <EmptyState title="No customers waiting" description="Active tickets will appear here." />}
            </Card>
          </section>
        )}

        <section>
          <SectionTitle icon={Bell} title="Notifications" detail="Updates about your queues, organization, and appointments." />
          {overview.notifications.length ? (
            <div className="grid gap-3 md:grid-cols-2">
              {overview.notifications.map((notification) => (
                <Card key={notification._id} className={notification.readAt ? 'opacity-70' : ''}>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="font-semibold text-slate-100">{notification.title}</h3>
                      <p className="mt-1 text-sm text-slate-400">{notification.message}</p>
                      <p className="mt-2 text-xs text-slate-500">{dateTime(notification.createdAt)}</p>
                    </div>
                    {!notification.readAt && (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        onClick={() => runAction(
                          () => api.patch(`/workspace/notifications/${notification._id}/read`),
                          'Notification marked as read.'
                        )}
                      >
                        <Check size={14} />
                      </Button>
                    )}
                  </div>
                </Card>
              ))}
            </div>
          ) : <EmptyState title="You're all caught up" description="New updates will appear here." />}
        </section>

        {!isLoading && user?.role === 'branch_admin' && !overview.branches.length && (
          <Card className="border-amber-500/20">
            <p className="text-sm text-amber-200">This account is not assigned to a branch. Ask your organization admin to assign branch access.</p>
          </Card>
        )}

        {isLoading && (
          <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-400">
            <RefreshCw size={16} className="animate-spin" /> Loading your Smart-Q workspace…
          </div>
        )}

        <div className="flex justify-end">
          <a href="/profile" className="inline-flex items-center gap-1 text-sm text-indigo-400 hover:text-indigo-300">
            Manage your account <ArrowRight size={14} />
          </a>
        </div>
      </div>
    </DashboardLayout>
  );
};

export default Dashboard;
