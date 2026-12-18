import dotenv from 'dotenv';
import mongoose from 'mongoose';
import User from '../models/User.js';

dotenv.config();

const seedSuperAdmin = async () => {
  const { MONGO_URI, SUPER_ADMIN_NAME, SUPER_ADMIN_EMAIL, SUPER_ADMIN_PASSWORD } = process.env;
  if (!SUPER_ADMIN_EMAIL) throw new Error('SUPER_ADMIN_EMAIL must be configured.');
  if (!MONGO_URI) throw new Error('MONGO_URI must be configured.');

  await mongoose.connect(MONGO_URI);
  const email = SUPER_ADMIN_EMAIL.trim().toLowerCase();
  const existingUser = await User.findOne({ email });
  if (existingUser) {
    existingUser.role = 'super_admin';
    existingUser.organizationId = null;
    existingUser.branchId = null;
    await existingUser.save();
    console.log(`Promoted ${email} to Super Admin.`);
    return;
  }
  if (!SUPER_ADMIN_NAME || !SUPER_ADMIN_PASSWORD || SUPER_ADMIN_PASSWORD.length < 8) {
    throw new Error('A Super Admin name and password of at least 8 characters are required.');
  }
  await User.create({
    name: SUPER_ADMIN_NAME,
    email,
    password: SUPER_ADMIN_PASSWORD,
    role: 'super_admin'
  });
  console.log(`Created Super Admin account ${email}.`);
};

seedSuperAdmin()
  .catch((error) => {
    console.error(`Unable to seed Super Admin: ${error.message}`);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
