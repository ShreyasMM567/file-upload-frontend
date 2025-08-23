// hooks/useFileUpload.ts
import { useState } from "react";
import axios from "axios";
import { computeSHA256 } from "../utils/computeHash";
import { createChunks, queryUploadedBytes } from "../utils/createChunks";

interface UploadSessionResponse {
  sessionId: string;
  uploadUrl: string;
}

export function useFileUpload() {
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState("");

  const uploadFile = async (file: File, chunkSize = 5 * 1024 * 1024, concurrency = 4) => {
    setStatus("Starting upload...");
    // Start session
    const response = await axios.post<UploadSessionResponse>("http://localhost:8080/start", {
      filename: file.name,
      totalSize: file.size,
    });
    const sessionId = response.data.sessionId;

    // Resume support
    const uploadedBytes = await queryUploadedBytes(sessionId);

    // Create chunks
    const chunks = createChunks(file, chunkSize, uploadedBytes);

    let completed = uploadedBytes;

    const uploadChunk = async (chunk: { start: number; end: number; blob: Blob }) => {
      await axios.put(`http://localhost:8080/upload/${sessionId}`, chunk.blob, {
        headers: {
          "Content-Range": `bytes ${chunk.start}-${chunk.end - 1}/${file.size}`,
          "Content-Type": "application/octet-stream",
        },
      });
      completed += chunk.end - chunk.start;
      setProgress(Math.floor((completed / file.size) * 100));
    };

    // Parallel upload with concurrency
    let index = 0;
    const workers = Array.from({ length: concurrency }, async () => {
      while (index < chunks.length) {
        const i = index;
        index++;
        try {
          await uploadChunk(chunks[i]);
        } catch (err) {
          console.error("Chunk upload failed, retrying...", err);
          index--; // retry
        }
      }
    });
    await Promise.all(workers);

    setProgress(100);
    setStatus("Upload complete. Verifying file integrity...");

    // SHA-256 Validation
    const fileHash = await computeSHA256(file);
    const verifyResponse = await axios.post(`http://localhost:8080/complete/${sessionId}`, {
      fileHash,
    });

    if (verifyResponse.data.status === "complete") {
      setStatus("File verified successfully!");
    } else {
      setStatus(`Integrity check failed! Server hash: ${verifyResponse.data.serverHash}`);
    }
  };

  return { progress, status, uploadFile };
}
