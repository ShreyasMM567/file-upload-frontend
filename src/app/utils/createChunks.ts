
import axios from "axios";

export function createChunks(file: File, chunkSize: number, offset = 0) {
  const chunks: { start: number; end: number; blob: Blob }[] = [];
  for (let start = offset; start < file.size; start += chunkSize) {
    const end = Math.min(start + chunkSize, file.size);
    chunks.push({ start, end, blob: file.slice(start, end) });
  }
  return chunks;
}

export async function queryUploadedBytes(sessionId: string): Promise<number> {
  const response = await axios.head(`http://localhost:8080/upload/${sessionId}`);
  const rangeHeader = response.headers["range"];
  if (!rangeHeader) return 0;
  const match = rangeHeader.match(/bytes=0-(\d+)/);
  return match ? parseInt(match[1]) + 1 : 0;
}