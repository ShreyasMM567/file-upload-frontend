"use client";
import axios from "axios";
import { useState } from "react";

export default function FileUploader(){

    const [progress, setProgress] = useState<number>(0);

    const uploadFile = async (file : File) => {
        if (!file) {
            console.error("No file provided to uploadFile");
            return;
        }
        const totalSize = file.size;
        const maxChunks = 10;
        const chunkSize = Math.ceil(totalSize / maxChunks);

        let start = 0;
        let chunkIndex = 0;

        while (start < totalSize) {
            const end = Math.min(start + chunkSize, totalSize);
            const chunk = file.slice(start, end)

            const formData = new FormData();
            formData.append("file", chunk);
            formData.append("fileName", file.name);
            formData.append("chunkIndex", chunkIndex.toString());
            formData.append("totalChunks", maxChunks.toString());

            try{
                const response = await axios.post("http://localhost:8080/upload", formData, {
                headers: { "Content-Type": "multipart/form-data"},
                });
                console.log(response.data);
            }catch(err){
                console.log(err);
            }
            start = end;
            chunkIndex++;
        }
        try{
            const response = await axios.post("http://localhost:8080/complete", {totalChunks: maxChunks, fileName: file.name});
            console.log(response);
        }catch(err){
            console.log(err);
        }
    }

    const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        if (!e.target.files) return;
        const file = e.target.files[0];
        await uploadFile(file);
        setProgress(100);
    }

    return (
    <div className="p-4 border rounded-xl shadow-lg">
      <input type="file" onChange={handleFileUpload} />
      <p className="mt-2">Progress: {progress}%</p>
    </div>
  );
}