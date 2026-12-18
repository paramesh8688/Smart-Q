import mongoose from 'mongoose';

const AppointmentSchema = new mongoose.Schema(
  {
    branchId: { type: mongoose.Schema.Types.ObjectId, ref: 'Branch', required: true, index: true },
    customerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    service: { type: String, required: true, trim: true, maxlength: 120 },
    scheduledAt: { type: Date, required: true },
    notes: { type: String, trim: true, maxlength: 500, default: '' },
    status: {
      type: String,
      enum: ['booked', 'confirmed', 'completed', 'cancelled'],
      default: 'booked',
      index: true
    }
  },
  { timestamps: true }
);

AppointmentSchema.index(
  { branchId: 1, scheduledAt: 1 },
  { unique: true, partialFilterExpression: { status: { $in: ['booked', 'confirmed'] } } }
);

export default mongoose.model('Appointment', AppointmentSchema);
