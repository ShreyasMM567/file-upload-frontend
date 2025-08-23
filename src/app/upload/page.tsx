"use client";
import axios from "axios";
import { useState } from "react";

interface UploadSessionResponse {
  sessionId: string;
  uploadUrl: string;
}

async function computeSHA256(file: File): Promise<string> {
  const arrayBuffer = await file.arrayBuffer();
  const hashBuffer = await crypto.subtle.digest("SHA-256", arrayBuffer);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, "0")).join("");
}

export default function FileUploader() {
  const [progress, setProgress] = useState<number>(0);
  const [status, setStatus] = useState<string>("");

  const CHUNK_SIZE = 5 * 1024 * 1024; // 5 MB
  const CONCURRENCY = 4; // parallel chunks

  const startSession = async (file: File): Promise<UploadSessionResponse> => {
    const response = await axios.post<UploadSessionResponse>(
      "http://localhost:8080/start",
      { filename: file.name, totalSize: file.size }
    );
    return response.data;
  };

  const queryUploadedBytes = async (sessionId: string): Promise<number> => {
    const response = await axios.head(`http://localhost:8080/upload/${sessionId}`);
    const rangeHeader = response.headers["range"];
    if (!rangeHeader) return 0;
    // Range format: bytes=0-<lastUploadedByte>
    const match = rangeHeader.match(/bytes=0-(\d+)/);
    return match ? parseInt(match[1]) + 1 : 0;
  };

  const uploadFile = async (file: File) => {
    const session = await startSession(file);
    const totalSize = file.size;

    // Resume support
    const uploadedBytes = await queryUploadedBytes(session.sessionId);

    // Create chunks
    const chunks: { start: number; end: number; blob: Blob }[] = [];
    for (let start = uploadedBytes; start < totalSize; start += CHUNK_SIZE) {
      const end = Math.min(start + CHUNK_SIZE, totalSize);
      chunks.push({ start, end, blob: file.slice(start, end) });
    }

    let completed = uploadedBytes;

    // Helper to upload a single chunk
    const uploadChunk = async (chunk: { start: number; end: number; blob: Blob }) => {
      const headers = {
        "Content-Range": `bytes ${chunk.start}-${chunk.end - 1}/${totalSize}`,
        "Content-Type": "application/octet-stream",
      };
      await axios.put(
        `http://localhost:8080/upload/${session.sessionId}`,
        chunk.blob,
        { headers }
      );
      completed += chunk.end - chunk.start;
      setProgress(Math.floor((completed / totalSize) * 100));
    };

    // Parallel upload using concurrency limit
    const parallelUpload = async () => {
      let index = 0;

      const workers = Array.from({ length: CONCURRENCY }, async () => {
        while (index < chunks.length) {
          var i = index;
          index++;
          try {
            await uploadChunk(chunks[i]);
          } catch (err) {
            console.error("Chunk upload failed, retrying...", err);
            i--; // retry this chunk
          }
        }
      });

      await Promise.all(workers);
    };

    await parallelUpload();
    setProgress(100);
    setStatus("Upload complete. Verifying file integrity...");
    console.log("Upload complete!");

    try {
      const fileHash = await computeSHA256(file);

      const response = await axios.post(`http://localhost:8080/complete/${session.sessionId}`, {
        fileHash,
      });

      if (response.data.status === "complete") {
        setStatus("File verified successfully!");
      } else {
        setStatus(`Integrity check failed! Server hash: ${response.data.serverHash}`);
      }
    } catch (err) {
      console.error("Integrity validation failed", err);
      setStatus("Integrity validation failed!");
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files) return;
    const file = e.target.files[0];
    await uploadFile(file);
  };

  return (
    <div className="p-4 border rounded-xl shadow-lg">
      <input type="file" onChange={handleFileUpload} />
      <p className="mt-2">Progress: {progress}%</p>
      <p className="mt-2 font-medium">{status}</p>
    </div>
  );
}
