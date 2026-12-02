import Candidate from '../models/Candidate.js';
import Job from '../models/Job.js';
import ScreeningResult from '../models/ScreeningResult.js';
import BackgroundCheck from '../models/BackgroundCheck.js';
import MailLog from '../models/MailLog.js';
import { deleteFromGridFS } from '../config/gridfs.js';

/**
 * Delete one candidate together with its GridFS resume file and screening results.
 */
export async function deleteCandidateCascade(candidate) {
  if (candidate.fileId) await deleteFromGridFS(candidate.fileId);
  await ScreeningResult.deleteMany({ candidateId: candidate._id });
  await BackgroundCheck.deleteMany({ candidateId: candidate._id });
  await Candidate.deleteOne({ _id: candidate._id });
}

/**
 * Move everything one owner created to another, e.g. a guest's candidates into the account
 * they just signed in to. IDs don't change, so screening results and mail logs stay linked.
 */
export async function transferOwnerData(fromOwnerId, toOwnerId) {
  const from = String(fromOwnerId);
  const to = String(toOwnerId);
  const [cands, jobs] = await Promise.all([
    Candidate.updateMany({ userId: from }, { $set: { userId: to } }),
    Job.updateMany({ userId: from }, { $set: { userId: to } }),
    BackgroundCheck.updateMany({ ownerId: from }, { $set: { ownerId: to } }),
    MailLog.updateMany({ ownerId: from }, { $set: { ownerId: to } }),
  ]);
  return { candidates: cands.modifiedCount, jobs: jobs.modifiedCount };
}

/**
 * Delete everything owned by one visitor: candidates, their GridFS files, jobs and screening results.
 * @param {string} ownerId - visitor ID (stored in the `userId` field of Candidate/Job)
 */
export async function deleteOwnerData(ownerId) {
  const [candidates, jobs] = await Promise.all([
    Candidate.find({ userId: ownerId }).select('_id fileId').lean(),
    Job.find({ userId: ownerId }).select('_id').lean(),
  ]);

  await Promise.all(candidates.filter((c) => c.fileId).map((c) => deleteFromGridFS(c.fileId)));

  const [cands, jobsDeleted, results] = await Promise.all([
    Candidate.deleteMany({ userId: ownerId }),
    Job.deleteMany({ userId: ownerId }),
    ScreeningResult.deleteMany({
      $or: [
        { candidateId: { $in: candidates.map((c) => c._id) } },
        { jobId: { $in: jobs.map((j) => j._id) } },
      ],
    }),
  ]);

  // Mail logs are kept (they back the daily send cap) but lose their candidate link on purge
  await Promise.all([
    BackgroundCheck.deleteMany({ ownerId: String(ownerId) }),
    MailLog.updateMany({ ownerId: String(ownerId) }, { $set: { email: '[deleted]' } }),
  ]);

  return {
    candidates: cands.deletedCount,
    jobs: jobsDeleted.deletedCount,
    screeningResults: results.deletedCount,
  };
}
