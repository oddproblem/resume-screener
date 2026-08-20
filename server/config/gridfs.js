import mongoose from 'mongoose';

let bucket = null;

/**
 * Call once after mongoose.connect() resolves.
 */
export function initGridFS() {
  bucket = new mongoose.mongo.GridFSBucket(mongoose.connection.db, {
    bucketName: 'resumes',
  });
}

export function getBucket() {
  if (!bucket) throw new Error('GridFS not initialised — call initGridFS() after DB connect');
  return bucket;
}

/**
 * Store a buffer in GridFS and return the new file _id.
 */
export async function uploadToGridFS(buffer, filename, metadata = {}) {
  const b = getBucket();
  return new Promise((resolve, reject) => {
    const stream = b.openUploadStream(filename, { metadata });
    stream.on('finish', () => resolve(stream.id));
    stream.on('error', reject);
    stream.end(buffer);
  });
}

/**
 * Delete a GridFS file by its ObjectId.
 */
export async function deleteFromGridFS(fileId) {
  try {
    await getBucket().delete(new mongoose.Types.ObjectId(fileId));
  } catch (e) {
    console.warn('[gridfs] delete failed:', e.message);
  }
}
