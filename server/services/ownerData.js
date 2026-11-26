import Candidate from '../models/Candidate.js';
import Job from '../models/Job.js';
import ScreeningResult from '../models/ScreeningResult.js';
import { deleteFromGridFS } from '../config/gridfs.js';

/**
 * Delete one candidate together with its GridFS resume file and screening results.
 */
export async function deleteCandidateCascade(candidate) {
  if (candidate.fileId) await deleteFromGridFS(candidate.fileId);
  await ScreeningResult.deleteMany({ candidateId: candidate._id });
  await Candidate.deleteOne({ _id: candidate._id });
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

  return {
    candidates: cands.deletedCount,
    jobs: jobsDeleted.deletedCount,
    screeningResults: results.deletedCount,
  };
}
