// 기능: 백엔드(backend/, FastAPI)에 저장된 병원/층/호실 구조를 주기적으로 폴링해
//       대시보드에 반영하는 훅 — 관리자 앱(admin/)에서 Floor Editor로 저장한 구조가
//       실제로 이 대시보드 화면에 뜨도록 하는 부분이다.
// 동작: GET /hospital을 폴링해서, 응답이 있으면 이미 존재하는
//       receiveHospitalStructureSync 액션(store/useDashboardStore.js)에 그대로
//       넘긴다 — 구조/실시간 상태 병합 로직은 그 액션이 이미 처리하므로 여기서는
//       손대지 않는다.
import { useEffect } from "react";

import { useDashboardStore } from "../store/useDashboardStore";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:8000";

export default function useHospitalStructurePolling(intervalMs = 3000) {
    useEffect(() => {
        let cancelled = false;

        async function poll() {
            try {
                const res = await fetch(`${API_URL}/hospital`);
                if (res.status === 204 || !res.ok) return; // 아직 관리자가 저장한 구조 없음
                const data = await res.json();
                if (!cancelled && data && Object.keys(data).length > 0) {
                    useDashboardStore.getState().receiveHospitalStructureSync(data);
                }
            } catch {
                // 백엔드 미기동 등 — 조용히 건너뛰고 다음 폴링에서 재시도
            }
        }

        poll();
        const timer = setInterval(poll, intervalMs);
        return () => {
            cancelled = true;
            clearInterval(timer);
        };
    }, [intervalMs]);
}
