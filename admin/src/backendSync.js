// 기능: 관리자 앱(admin/)의 병원/층/호실 구조를 실제 백엔드(FastAPI, backend/)와
//       동기화하는 모듈 — useAdminStore.js 상단 주석의 "백엔드 연동 담당자에게"
//       지침대로, 액션 이름/시그니처는 그대로 두고 저장소가 바뀔 때마다 백엔드로
//       전체 스냅샷을 PUT하는 방식으로 구현한다(컴포넌트 쪽 수정 없음).
// 동작: 앱 시작 시 GET /hospital로 저장된 구조를 먼저 불러오고(있다면 setHospital로
//       반영), 그 이후부터 useAdminStore.subscribe로 모든 변경을 감지해 800ms
//       디바운스 후 PUT /hospital로 전송한다. 대시보드(frontend/)는 같은 엔드포인트를
//       폴링해 이 구조를 읽어간다(frontend/src/hooks/useHospitalStructurePolling.js).
// ⚠ (지기석, 260730 재검토) 예전엔 postMessage 기반 admin/src/dashboardBridge.js가
//    같은 구조 동기화를 다시 구현해둔 죽은 코드로 함께 있었으나(어디서도 import되지
//    않음), 혼동을 없애기 위해 삭제했다 — 구조 동기화는 이 파일(백엔드 API)만
//    담당한다. "테스트 알람" postMessage 흐름(AdminPage.jsx)은 그대로 유지된다.
import { useAdminStore } from "./store/useAdminStore";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:8000";
const PUSH_DEBOUNCE_MS = 800;

let pushTimer = null;

async function pushHospitalToBackend() {
    const hospital = useAdminStore.getState().hospital;
    useAdminStore.getState().markBackendSyncing();
    try {
        const res = await fetch(`${API_URL}/hospital`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(hospital),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        useAdminStore.getState().markBackendSynced();
    } catch (err) {
        // 이전에는 여기서 console.warn만 하고 끝나서, 저장 버튼(SaveHospitalButton/
        // FloorEditor)이 이 실패를 전혀 몰랐다 — store에 실패를 반영해 버튼이 실제
        // 상태를 보여주도록 한다.
        console.warn("[backendSync] 병원 구조를 백엔드에 저장하지 못했습니다:", err);
        useAdminStore.getState().markBackendSyncFailed();
    }
}

function schedulePush() {
    if (pushTimer) clearTimeout(pushTimer);
    pushTimer = setTimeout(pushHospitalToBackend, PUSH_DEBOUNCE_MS);
}

async function loadHospitalFromBackend() {
    try {
        const res = await fetch(`${API_URL}/hospital`);
        if (res.status === 204 || !res.ok) return; // 아직 저장된 구조 없음 — 로컬 시드 유지
        const data = await res.json();
        if (data && Object.keys(data).length > 0) {
            useAdminStore.getState().setHospital(() => data);
        }
    } catch (err) {
        console.warn("[backendSync] 백엔드에서 병원 구조를 불러오지 못했습니다:", err);
    }
}

// 초기 로드가 끝난 뒤에만 구독을 시작해, 로드 자체가 곧바로 다시 PUT을 트리거하는
// 불필요한 왕복을 막는다.
loadHospitalFromBackend().then(() => {
    useAdminStore.subscribe(schedulePush);
});
