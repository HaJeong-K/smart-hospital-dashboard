// 기능: 백엔드(backend/, FastAPI)에 저장된 병원/층/호실 구조를 주기적으로 폴링해
//       대시보드에 반영하는 훅 — 관리자 앱(admin/)에서 Floor Editor로 저장한 구조가
//       실제로 이 대시보드 화면에 뜨도록 하는 부분이다.
// 동작: GET /hospital을 폴링해서, 응답이 있으면 이미 존재하는
//       receiveHospitalStructureSync 액션(store/useDashboardStore.js)에 그대로
//       넘긴다 — 구조/실시간 상태 병합 로직은 그 액션이 이미 처리하므로 여기서는
//       손대지 않는다.
// ⚠ 백엔드에 불완전한 데이터(예: 테스트용으로 수동 PUT한 값)가 들어와도, 그
//    반영 여부 판단은 여기서 하지 않는다 — store/useDashboardStore.js의
//    receiveHospitalStructureSync(isValidHospitalStructure)가 진입점에서 이미
//    구조를 검증해 불완전하면 조용히 무시하므로, 검증 로직을 이 훅에도 중복으로
//    두면 두 곳의 기준이 어긋날 위험만 생긴다(실제로 겪은 사고 — 2026-07-30).
// (2차 수정) 이 훅도 useSensorEventPolling.js와 같은 이유로 폴링 실패를 완전히
// 조용히 삼켜서, connectionStatus가 실제 연결 상태와 무관하게 항상 "connected"로
// 남아 있었다. 여기서도 성공/연속 실패를 store에 반영해 두 폴링 훅 중 하나라도
// 살아있으면 "connected", 이 훅까지 연속 실패하면 "disconnected"로 이중 확인한다.
import { useEffect, useRef } from "react";

import { useDashboardStore } from "../store/useDashboardStore";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:8000";
const FAIL_THRESHOLD = 3;

export default function useHospitalStructurePolling(intervalMs = 3000) {
    const failCountRef = useRef(0);

    useEffect(() => {
        let cancelled = false;

        async function poll() {
            try {
                const res = await fetch(`${API_URL}/hospital`);
                if (!res.ok && res.status !== 204) throw new Error(`HTTP ${res.status}`);

                failCountRef.current = 0;
                useDashboardStore.getState().markBackendReachable();

                if (res.status === 204) return; // 아직 관리자가 저장한 구조 없음(정상)
                const data = await res.json();
                if (cancelled || !data || Object.keys(data).length === 0) return;
                useDashboardStore.getState().receiveHospitalStructureSync(data);
            } catch {
                failCountRef.current += 1;
                if (failCountRef.current >= FAIL_THRESHOLD) {
                    useDashboardStore.getState().markBackendUnreachable();
                }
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
