import { useRef, useState } from 'react';

export default function UploadZone({ onFiles }) {
  const inputRef = useRef(null);
  const [dragging, setDragging] = useState(false);

  const handleFiles = (fileList) => {
    const valid = Array.from(fileList).filter(
      (f) => f.type === 'application/pdf' || f.type === 'text/plain' || f.name.endsWith('.txt')
    );
    if (valid.length > 0) onFiles(valid);
  };

  const onDrop = (e) => {
    e.preventDefault();
    setDragging(false);
    handleFiles(e.dataTransfer.files);
  };

  return (
    <div
      className={`upload-zone${dragging ? ' drag-over' : ''}`}
      onClick={() => inputRef.current?.click()}
      onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
      onDragLeave={() => setDragging(false)}
      onDrop={onDrop}
      id="upload-zone"
    >
      <div className="upload-zone-icon">📄</div>
      <h3>Drop resumes here</h3>
      <p>PDF or .txt — up to 10 files · 10 MB each</p>
      <input
        ref={inputRef}
        type="file"
        multiple
        accept=".pdf,.txt,text/plain,application/pdf"
        style={{ display: 'none' }}
        onChange={(e) => handleFiles(e.target.files)}
        id="resume-file-input"
      />
    </div>
  );
}
