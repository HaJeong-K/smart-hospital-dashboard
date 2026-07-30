import axios from "axios";

// FastAPI 백엔드 — 질의응답.txt 스펙의 /ingest/status, /stalls/status는 /api 접두사 없이
// 루트 경로로 노출되므로(실제 mmWave 센서 펌웨어가 호출하는 고정 경로), 기존 services/axios.js
// (baseURL이 /api인 스텁)와는 별도의 인스턴스를 둔다.
const backendApi = axios.create({
    baseURL: import.meta.env.VITE_BACKEND_URL || "http://localhost:8000",
    timeout: 5000,
});

export default backendApi;
