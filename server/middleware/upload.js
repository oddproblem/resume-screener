import multer from 'multer';

const storage = multer.memoryStorage();

const fileFilter = (_req, file, cb) => {
  const isPDF = file.mimetype === 'application/pdf';
  const isTxt = file.mimetype === 'text/plain' || file.originalname.endsWith('.txt');
  if (isPDF || isTxt) {
    cb(null, true);
  } else {
    cb(new Error('Only PDF and plain-text (.txt) files are accepted'), false);
  }
};

export const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10 MB per file
});
