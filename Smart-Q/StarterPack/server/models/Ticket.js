import mongoose from 'mongoose';

const TicketSchema = new mongoose.Schema(
  {
    queueId: { type: mongoose.Schema.Types.ObjectId, ref: 'Queue', required: true, index: true },
    branchId: { type: mongoose.Schema.Types.ObjectId, ref: 'Branch', required: true, index: true },
    customerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    number: { type: Number, required: true },
    status: {
      type: String,
      enum: ['waiting', 'serving', 'completed', 'skipped', 'cancelled'],
      default: 'waiting',
      index: true
    },
    calledAt: { type: Date, default: null },
    completedAt: { type: Date, default: null }
  },
  { timestamps: true }
);

TicketSchema.index({ queueId: 1, number: 1 }, { unique: true });
TicketSchema.index(
  { queueId: 1, customerId: 1 },
  { unique: true, partialFilterExpression: { status: { $in: ['waiting', 'serving'] } } }
);

export default mongoose.model('Ticket', TicketSchema);
