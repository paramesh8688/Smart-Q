import mongoose from 'mongoose';

const QueueSchema = new mongoose.Schema(
  {
    branchId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Branch',
      required: true,
      index: true
    },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, trim: true, maxlength: 500, default: '' },
    averageServiceMinutes: { type: Number, min: 1, max: 240, default: 10 },
    isOpen: { type: Boolean, default: true },
    nextTicketNumber: { type: Number, default: 0, min: 0 },
    currentTicketId: { type: mongoose.Schema.Types.ObjectId, ref: 'Ticket', default: null }
  },
  { timestamps: true }
);

export default mongoose.model('Queue', QueueSchema);
