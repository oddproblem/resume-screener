import mongoose from 'mongoose';
import { initGridFS } from './gridfs.js';

export const connectDB = async () => {
  try {
    const conn = await mongoose.connect(process.env.MONGO_URI);
    initGridFS();
    console.log(`[db] MongoDB connected: ${conn.connection.host}`);
    return conn;
  } catch (err) {
    console.error('[db] Connection error:', err.message);
  }
};
