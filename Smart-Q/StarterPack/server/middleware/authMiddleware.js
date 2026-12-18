import jwt from 'jsonwebtoken';
import User from '../models/User.js';

export const protect = async (req, res, next) => {
  const authorization = req.headers.authorization || '';
  const [scheme, token] = authorization.split(' ');
  if (scheme !== 'Bearer' || !token) {
    return res.status(401).json({
      success: false,
      message: 'Not authorized, no token provided'
    });
  }

  if (!process.env.JWT_SECRET) return next(new Error('JWT_SECRET is not configured.'));
  let decoded;
  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    return res.status(401).json({
      success: false,
      message: 'Not authorized, token is invalid or expired'
    });
  }

  try {
    req.user = await User.findById(decoded.id);
  } catch (error) {
    return next(error);
  }
  if (!req.user) {
    return res.status(401).json({
      success: false,
      message: 'Not authorized, user not found'
    });
  }
  next();
};
