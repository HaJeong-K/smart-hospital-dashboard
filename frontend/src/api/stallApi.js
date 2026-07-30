import backendApi from "../services/backendApi";

// GET /stalls/status — 화장실 칸(stall)별 최신 mmWave 센서 상태 (질의응답.txt 2-2)
export async function getStallStatus() {

    const { data } = await backendApi.get("/stalls/status");

    return data;

}
