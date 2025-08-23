"use client";
import { useFileUpload } from "../hooks/useFileUpload";

export default function FileUploader() {
  const { progress, status, uploadFile } = useFileUpload();

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files) return;
    const file = e.target.files[0];
    await uploadFile(file);
  };

  return (
    <div className="p-4 border rounded-xl shadow-lg">
      <input type="file" onChange={handleFileChange} />
      <p className="mt-2">Progress: {progress}%</p>
      <p className="mt-2 font-medium">{status}</p>
    </div>
  );
}