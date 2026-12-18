import express from 'express';
import { protect } from '../middleware/authMiddleware.js';
import { requireRole } from '../middleware/requireRole.js';
import {
  applyOrganization,
  assignBranchManager,
  bookAppointment,
  callNextTicket,
  cancelTicket,
  createBranch,
  createQueue,
  getOverview,
  joinQueue,
  markNotificationRead,
  reviewOrganization,
  resubmitOrganization,
  updateAppointment,
  updateBranch,
  updateQueue,
  updateTicketStatus
} from '../controllers/workspaceController.js';

const router = express.Router();
const asyncRoute = (handler) => (req, res, next) =>
  Promise.resolve(handler(req, res, next)).catch(next);

router.use(protect);
router.get('/overview', asyncRoute(getOverview));
router.post('/organizations', requireRole('customer'), asyncRoute(applyOrganization));
router.patch(
  '/organizations/:organizationId/review',
  requireRole('super_admin'),
  asyncRoute(reviewOrganization)
);
router.patch(
  '/organizations/:organizationId/resubmit',
  requireRole('organization_admin'),
  asyncRoute(resubmitOrganization)
);
router.post(
  '/organizations/:organizationId/branches',
  requireRole('super_admin', 'organization_admin'),
  asyncRoute(createBranch)
);
router.patch(
  '/branches/:branchId',
  requireRole('super_admin', 'organization_admin'),
  asyncRoute(updateBranch)
);
router.patch(
  '/branches/:branchId/manager',
  requireRole('super_admin', 'organization_admin'),
  asyncRoute(assignBranchManager)
);
router.post(
  '/branches/:branchId/queues',
  requireRole('super_admin', 'organization_admin', 'branch_admin'),
  asyncRoute(createQueue)
);
router.patch(
  '/queues/:queueId',
  requireRole('super_admin', 'organization_admin', 'branch_admin'),
  asyncRoute(updateQueue)
);
router.post('/queues/:queueId/tickets', requireRole('customer'), asyncRoute(joinQueue));
router.post(
  '/queues/:queueId/next',
  requireRole('super_admin', 'organization_admin', 'branch_admin'),
  asyncRoute(callNextTicket)
);
router.patch(
  '/tickets/:ticketId/status',
  requireRole('super_admin', 'organization_admin', 'branch_admin'),
  asyncRoute(updateTicketStatus)
);
router.patch('/tickets/:ticketId/cancel', requireRole('customer'), asyncRoute(cancelTicket));
router.post('/appointments', requireRole('customer'), asyncRoute(bookAppointment));
router.patch(
  '/appointments/:appointmentId',
  requireRole('super_admin', 'organization_admin', 'branch_admin', 'customer'),
  asyncRoute(updateAppointment)
);
router.patch('/notifications/:notificationId/read', asyncRoute(markNotificationRead));

export default router;
