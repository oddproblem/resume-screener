import multer from 'multer';

const storage = multer.memoryStorage();

const fileFilter = (_req, file, cb) => {
  const isPDF = file.mimetype === 'application/pdf';
  const isTxt = file.mimetype === 'text/plain' || /\.txt$/i.test(file.originalname);
  if (isPDF || isTxt) {
    cb(null, true);
  } else {
    const err = new Error('Only PDF and plain-text (.txt) files are accepted');
    err.status = 400;
    cb(err, false);
  }
};

export const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10 MB per file
});
