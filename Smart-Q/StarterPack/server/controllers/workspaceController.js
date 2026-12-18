import mongoose from 'mongoose';
import User from '../models/User.js';
import Organization from '../models/Organization.js';
import Branch from '../models/Branch.js';
import Queue from '../models/Queue.js';
import Ticket from '../models/Ticket.js';
import Appointment from '../models/Appointment.js';
import Notification from '../models/Notification.js';

const fail = (status, message) => Object.assign(new Error(message), { status });

const notify = (userId, title, message) =>
  Notification.create({ userId, title, message });

const getBranchForUser = async (branchId, user) => {
  if (!mongoose.isValidObjectId(branchId)) throw fail(400, 'Invalid branch ID.');
  const branch = await Branch.findById(branchId);
  if (!branch) throw fail(404, 'Branch not found.');

  if (user.role === 'super_admin') return branch;
  if (user.role === 'organization_admin' && String(branch.organizationId) === String(user.organizationId)) {
    return branch;
  }
  if (
    user.role === 'branch_admin' &&
    String(branch._id) === String(user.branchId) &&
    String(branch.managerId) === String(user._id)
  ) {
    return branch;
  }
  throw fail(403, 'You do not have access to this branch.');
};

const getQueueForUser = async (queueId, user) => {
  if (!mongoose.isValidObjectId(queueId)) throw fail(400, 'Invalid queue ID.');
  const queue = await Queue.findById(queueId);
  if (!queue) throw fail(404, 'Queue not found.');
  await getBranchForUser(queue.branchId, user);
  return queue;
};

const branchesVisibleTo = async (user) => {
  if (user.role === 'super_admin') return Branch.find().select('_id');
  if (user.role === 'organization_admin') {
    return Branch.find({ organizationId: user.organizationId }).select('_id');
  }
  if (user.role === 'branch_admin' && user.branchId) {
    const branch = await Branch.findOne({ _id: user.branchId, managerId: user._id }).select('_id');
    return branch ? [branch] : [];
  }
  return [];
};

export const getOverview = async (req, res) => {
  const visibleBranches = await branchesVisibleTo(req.user);
  const branchIds = visibleBranches.map((branch) => branch._id);
  const [organizations, branches, queues, tickets, appointments, notifications, myOrganization] =
    await Promise.all([
      Organization.find({ status: 'approved' }).select('name description category address phone status'),
      Branch.find(req.user.role === 'customer' ? { isActive: true } : { _id: { $in: branchIds } })
        .populate('organizationId', 'name category')
        .populate('managerId', 'name email'),
      Queue.find(req.user.role === 'customer'
        ? { isOpen: true }
        : { branchId: { $in: branchIds } })
        .populate('branchId', 'name address organizationId isActive'),
      Ticket.find(req.user.role === 'customer'
        ? { customerId: req.user._id }
        : { branchId: { $in: branchIds }, status: { $in: ['waiting', 'serving'] } })
        .populate('queueId', 'name averageServiceMinutes')
        .populate('branchId', 'name')
        .populate('customerId', 'name email')
        .sort({ createdAt: -1 })
        .limit(100),
      Appointment.find(req.user.role === 'customer'
        ? { customerId: req.user._id }
        : { branchId: { $in: branchIds } })
        .populate('branchId', 'name')
        .populate('customerId', 'name email')
        .sort({ scheduledAt: 1 })
        .limit(100),
      Notification.find({ userId: req.user._id }).sort({ createdAt: -1 }).limit(30),
      req.user.organizationId
        ? Organization.findById(req.user.organizationId)
        : Promise.resolve(null)
    ]);
  const visibleQueues = req.user.role === 'customer'
    ? queues.filter((queue) => queue.branchId?.isActive)
    : queues;
  const queueStats = await Ticket.aggregate([
    { $match: { queueId: { $in: visibleQueues.map((queue) => queue._id) }, status: { $in: ['waiting', 'serving'] } } },
    {
      $group: {
        _id: '$queueId',
        waitingCount: { $sum: { $cond: [{ $eq: ['$status', 'waiting'] }, 1, 0] } },
        servingTicket: {
          $max: { $cond: [{ $eq: ['$status', 'serving'] }, '$number', null] }
        }
      }
    }
  ]);
  const statsByQueueId = new Map(queueStats.map((stats) => [String(stats._id), stats]));
  const queuesWithStats = visibleQueues.map((queue) => {
    const stats = statsByQueueId.get(String(queue._id));
    return {
      ...queue.toObject(),
      waitingCount: stats?.waitingCount || 0,
      servingTicket: stats?.servingTicket || null
    };
  });

  const pendingOrganizations = req.user.role === 'super_admin'
    ? await Organization.find({ status: 'pending' })
      .populate('ownerId', 'name email')
      .sort({ createdAt: 1 })
    : [];

  res.json({
    success: true,
    data: {
      organizations,
      pendingOrganizations,
      myOrganization,
      branches,
      queues: queuesWithStats,
      tickets,
      appointments,
      notifications
    }
  });
};

export const applyOrganization = async (req, res) => {
  if (req.user.role !== 'customer') throw fail(403, 'Only customer accounts can apply for an organization.');
  const { name, description, category, address, phone } = req.body;
  if (!name || !address) throw fail(400, 'Organization name and address are required.');

  const organization = await Organization.create({
    name,
    description,
    category,
    address,
    phone,
    ownerId: req.user._id
  });
  await User.updateOne(
    { _id: req.user._id },
    { $set: { role: 'organization_admin', organizationId: organization._id } }
  );
  res.status(201).json({
    success: true,
    message: 'Organization submitted for review.',
    data: { organization }
  });
};

export const reviewOrganization = async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.organizationId)) throw fail(400, 'Invalid organization ID.');
  const { status, reviewNote = '' } = req.body;
  if (!['approved', 'rejected'].includes(status)) throw fail(400, 'Status must be approved or rejected.');

  const organization = await Organization.findOneAndUpdate(
    { _id: req.params.organizationId, status: 'pending' },
    { $set: { status, reviewNote, reviewedAt: new Date() } },
    { new: true, runValidators: true }
  );
  if (!organization) throw fail(409, 'Organization not found or this application has already been reviewed.');
  await notify(
    organization.ownerId,
    `Organization ${status}`,
    status === 'approved'
      ? `${organization.name} has been approved. You can now configure branches and queues.`
      : `The application for ${organization.name} was not approved. ${reviewNote}`.trim()
  );
  res.json({ success: true, data: { organization } });
};

export const resubmitOrganization = async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.organizationId)) throw fail(400, 'Invalid organization ID.');
  if (String(req.user.organizationId) !== req.params.organizationId) {
    throw fail(403, 'You can only resubmit your own organization.');
  }
  const organization = await Organization.findOneAndUpdate(
    { _id: req.params.organizationId, ownerId: req.user._id, status: 'rejected' },
    { $set: { status: 'pending', reviewNote: '', reviewedAt: null } },
    { new: true, runValidators: true }
  );
  if (!organization) throw fail(404, 'A rejected application was not found.');
  res.json({ success: true, message: 'Organization application resubmitted.', data: { organization } });
};

export const createBranch = async (req, res) => {
  const { organizationId } = req.params;
  if (req.user.role === 'organization_admin' && String(req.user.organizationId) !== organizationId) {
    throw fail(403, 'You can only manage branches in your organization.');
  }
  if (!mongoose.isValidObjectId(organizationId)) throw fail(400, 'Invalid organization ID.');
  const organization = await Organization.findById(organizationId);
  if (!organization) throw fail(404, 'Organization not found.');
  if (organization.status !== 'approved') throw fail(409, 'The organization must be approved before adding branches.');
  const { name, address, phone = '' } = req.body;
  if (!name || !address) throw fail(400, 'Branch name and address are required.');

  const branch = await Branch.create({ organizationId, name, address, phone });
  res.status(201).json({ success: true, data: { branch } });
};

export const updateBranch = async (req, res) => {
  const branch = await getBranchForUser(req.params.branchId, req.user);
  if (req.user.role === 'branch_admin') throw fail(403, 'Branch admins cannot change branch settings.');
  const { name, address, phone, isActive } = req.body;
  if (name !== undefined) branch.name = name;
  if (address !== undefined) branch.address = address;
  if (phone !== undefined) branch.phone = phone;
  if (isActive !== undefined) {
    if (typeof isActive !== 'boolean') throw fail(400, 'Branch active status must be true or false.');
    branch.isActive = isActive;
  }
  await branch.save();
  res.json({ success: true, data: { branch } });
};

export const assignBranchManager = async (req, res) => {
  const branch = await getBranchForUser(req.params.branchId, req.user);
  if (req.user.role === 'branch_admin') throw fail(403, 'Branch admins cannot assign staff.');
  const email = String(req.body.email || '').trim().toLowerCase();
  if (!email) throw fail(400, 'A registered staff email is required.');

  const manager = await User.findOne({ email });
  if (!manager || manager.role !== 'customer') {
    throw fail(400, 'Enter the email of an existing customer account that is not already staff.');
  }
  const previousManagerId = branch.managerId;
  branch.managerId = manager._id;
  await branch.save();
  await User.updateOne(
    { _id: manager._id },
    { $set: { role: 'branch_admin', organizationId: branch.organizationId, branchId: branch._id } }
  );
  if (previousManagerId && String(previousManagerId) !== String(manager._id)) {
    await User.updateOne(
      { _id: previousManagerId, role: 'branch_admin', branchId: branch._id },
      { $set: { role: 'customer', organizationId: null, branchId: null } }
    );
  }
  await notify(manager._id, 'Branch administrator access', `You are now managing ${branch.name}.`);
  res.json({ success: true, message: 'Branch manager assigned.' });
};

export const createQueue = async (req, res) => {
  const branch = await getBranchForUser(req.params.branchId, req.user);
  if (!branch.isActive) throw fail(409, 'This branch is inactive.');
  const { name, description = '', averageServiceMinutes = 10 } = req.body;
  if (!name) throw fail(400, 'Queue name is required.');
  const duration = Number(averageServiceMinutes);
  if (!Number.isInteger(duration) || duration < 1 || duration > 240) {
    throw fail(400, 'Average service time must be between 1 and 240 minutes.');
  }
  const queue = await Queue.create({
    branchId: branch._id,
    name,
    description,
    averageServiceMinutes: duration
  });
  res.status(201).json({ success: true, data: { queue } });
};

export const updateQueue = async (req, res) => {
  const queue = await getQueueForUser(req.params.queueId, req.user);
  const { isOpen, name, description, averageServiceMinutes } = req.body;
  if (typeof isOpen === 'boolean') queue.isOpen = isOpen;
  if (name !== undefined) queue.name = name;
  if (description !== undefined) queue.description = description;
  if (averageServiceMinutes !== undefined) {
    const duration = Number(averageServiceMinutes);
    if (!Number.isInteger(duration) || duration < 1 || duration > 240) {
      throw fail(400, 'Average service time must be between 1 and 240 minutes.');
    }
    queue.averageServiceMinutes = duration;
  }
  await queue.save();
  res.json({ success: true, data: { queue } });
};

export const joinQueue = async (req, res) => {
  const queue = await Queue.findById(req.params.queueId).populate('branchId');
  if (!queue) throw fail(404, 'Queue not found.');
  if (!queue.isOpen || !queue.branchId.isActive) throw fail(409, 'This queue is currently closed.');
  const existing = await Ticket.findOne({
    queueId: queue._id,
    customerId: req.user._id,
    status: { $in: ['waiting', 'serving'] }
  });
  if (existing) throw fail(409, 'You already have an active ticket in this queue.');

  const updatedQueue = await Queue.findOneAndUpdate(
    { _id: queue._id, isOpen: true },
    { $inc: { nextTicketNumber: 1 } },
    { new: true }
  );
  if (!updatedQueue) throw fail(409, 'This queue is currently closed.');
  let ticket;
  try {
    ticket = await Ticket.create({
      queueId: queue._id,
      branchId: queue.branchId._id,
      customerId: req.user._id,
      number: updatedQueue.nextTicketNumber
    });
  } catch (error) {
    if (error.code === 11000) throw fail(409, 'You already have an active ticket in this queue.');
    throw error;
  }
  res.status(201).json({ success: true, data: { ticket } });
};

export const callNextTicket = async (req, res) => {
  const queue = await getQueueForUser(req.params.queueId, req.user);
  if (queue.currentTicketId) throw fail(409, 'Complete or skip the ticket being served first.');
  const nextTicket = await Ticket.findOne({ queueId: queue._id, status: 'waiting' }).sort({ createdAt: 1 });
  if (!nextTicket) throw fail(404, 'There are no waiting customers.');
  const lockedQueue = await Queue.findOneAndUpdate(
    { _id: queue._id, currentTicketId: null },
    { $set: { currentTicketId: nextTicket._id } },
    { new: true }
  );
  if (!lockedQueue) throw fail(409, 'Another staff member is currently serving this queue.');
  const ticket = await Ticket.findOneAndUpdate(
    { _id: nextTicket._id, status: 'waiting' },
    { $set: { status: 'serving', calledAt: new Date() } },
    { new: true }
  ).populate('customerId', 'name');
  if (!ticket) {
    await Queue.updateOne({ _id: queue._id, currentTicketId: nextTicket._id }, { $set: { currentTicketId: null } });
    throw fail(409, 'That waiting ticket was updated by another staff member.');
  }
  await notify(
    ticket.customerId._id,
    'It is your turn',
    `Ticket ${ticket.number} is being called at ${queue.name}.`
  );
  res.json({ success: true, data: { ticket } });
};

export const updateTicketStatus = async (req, res) => {
  const { status } = req.body;
  if (!['completed', 'skipped'].includes(status)) {
    throw fail(400, 'Ticket status must be completed or skipped.');
  }
  if (!mongoose.isValidObjectId(req.params.ticketId)) throw fail(400, 'Invalid ticket ID.');
  const ticket = await Ticket.findById(req.params.ticketId);
  if (!ticket) throw fail(404, 'Ticket not found.');
  await getBranchForUser(ticket.branchId, req.user);
  if (ticket.status !== 'serving' && !(status === 'skipped' && ticket.status === 'waiting')) {
    throw fail(409, 'Only waiting or serving tickets can be updated.');
  }
  ticket.status = status;
  if (status === 'completed') ticket.completedAt = new Date();
  await ticket.save();
  if (ticket.status !== 'waiting') {
    await Queue.updateOne(
      { _id: ticket.queueId, currentTicketId: ticket._id },
      { $set: { currentTicketId: null } }
    );
  }
  await notify(
    ticket.customerId,
    status === 'completed' ? 'Queue visit completed' : 'Queue ticket skipped',
    `Your ticket ${ticket.number} was marked ${status}.`
  );
  res.json({ success: true, data: { ticket } });
};

export const cancelTicket = async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.ticketId)) throw fail(400, 'Invalid ticket ID.');
  const ticket = await Ticket.findOne({
    _id: req.params.ticketId,
    customerId: req.user._id,
    status: 'waiting'
  });
  if (!ticket) throw fail(404, 'A waiting ticket with that ID was not found.');
  ticket.status = 'cancelled';
  await ticket.save();
  res.json({ success: true, data: { ticket } });
};

export const bookAppointment = async (req, res) => {
  const { branchId, service, scheduledAt, notes = '' } = req.body;
  if (!mongoose.isValidObjectId(branchId)) throw fail(400, 'A valid branch is required.');
  if (!service || !scheduledAt) throw fail(400, 'Service and appointment time are required.');
  const date = new Date(scheduledAt);
  if (Number.isNaN(date.getTime()) || date <= new Date() || date.getTime() > Date.now() + 60 * 24 * 60 * 60 * 1000) {
    throw fail(400, 'Choose an appointment time within the next 60 days.');
  }
  if (date.getUTCSeconds() !== 0 || date.getUTCMilliseconds() !== 0 || date.getUTCMinutes() % 15 !== 0) {
    throw fail(400, 'Appointments must start on a 15-minute interval.');
  }
  const branch = await Branch.findOne({ _id: branchId, isActive: true });
  if (!branch) throw fail(404, 'Active branch not found.');
  let appointment;
  try {
    appointment = await Appointment.create({
      branchId,
      customerId: req.user._id,
      service,
      scheduledAt: date,
      notes
    });
  } catch (error) {
    if (error.code === 11000) throw fail(409, 'That appointment time is already booked. Choose another slot.');
    throw error;
  }
  if (branch.managerId) {
    await notify(
      branch.managerId,
      'New appointment booked',
      `${service} has been booked for ${date.toLocaleString()}.`
    );
  }
  res.status(201).json({ success: true, data: { appointment } });
};

export const updateAppointment = async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.appointmentId)) throw fail(400, 'Invalid appointment ID.');
  const appointment = await Appointment.findById(req.params.appointmentId);
  if (!appointment) throw fail(404, 'Appointment not found.');
  const branch = await Branch.findById(appointment.branchId);
  const isCustomer = String(appointment.customerId) === String(req.user._id);
  const isStaff = req.user.role === 'super_admin' ||
    (req.user.role === 'organization_admin' && String(branch.organizationId) === String(req.user.organizationId)) ||
    (req.user.role === 'branch_admin' && String(branch._id) === String(req.user.branchId) &&
      String(branch.managerId) === String(req.user._id));
  if (!isCustomer && !isStaff) throw fail(403, 'You do not have access to this appointment.');
  const { status } = req.body;
  const allowed = isCustomer ? ['cancelled'] : ['confirmed', 'completed', 'cancelled'];
  if (!allowed.includes(status)) throw fail(400, 'Invalid appointment status for your account.');
  if (!['booked', 'confirmed'].includes(appointment.status)) throw fail(409, 'This appointment is already closed.');
  appointment.status = status;
  await appointment.save();
  if (!isCustomer) {
    await notify(appointment.customerId, 'Appointment updated', `Your appointment status is now ${status}.`);
  }
  res.json({ success: true, data: { appointment } });
};

export const markNotificationRead = async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.notificationId)) throw fail(400, 'Invalid notification ID.');
  const notification = await Notification.findOneAndUpdate(
    { _id: req.params.notificationId, userId: req.user._id },
    { $set: { readAt: new Date() } },
    { new: true }
  );
  if (!notification) throw fail(404, 'Notification not found.');
  res.json({ success: true, data: { notification } });
};
