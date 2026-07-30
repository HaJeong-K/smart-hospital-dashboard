// (작성자: 김하정) 260730 신규 작성
// 기능: 이 관리자 앱과 메인 대시보드(frontend/, 별도 origin) 사이의 연결을
//       관리하는 모듈. AdminPage.jsx 컴포넌트 안에만 있던 "대시보드 창에 대한
//       참조"를 이 모듈로 옮겨, useAdminStore의 hospital이 바뀔 때마다(층 추가,
//       Floor Editor 저장, 병원 정보 수정 등) 컴포넌트와 무관하게 항상 최신
//       구조를 대시보드로 즉시 전송할 수 있게 한다 — 그래야 관리자가 "층/호실
//       구조 관리" 탭에 머무는 동안 저장한 내용이 "테스트 알람" 탭을 거치지
//       않아도 대시보드에 자동으로 반영된다.
// 동작 원리: 대시보드가 window.open()으로 이 앱을 직접 열고 그 창 참조로 주기적
//       "HELLO" 신호를 보낸다 — 그 신호의 event.source(신호를 보낸 창에 대한
//       참조)를 여기 저장해두면, window.opener와 달리 브라우저의 창 격리 정책과
//       무관하게 항상 정확하게 대시보드 창을 가리킬 수 있다(자세한 배경은
//       admin/src/pages/AdminPage.jsx 상단 주석 참고).
// ⚠ 백엔드 연동 담당자에게: 정식 API/웹소켓이 생기면 이 파일 전체를 그 호출로
//    바꾸고, useAdminStore.subscribe 부분은 제거하면 된다.
import { useAdminStore } from "./store/useAdminStore";

const DASHBOARD_ORIGIN = import.meta.env.VITE_DASHBOARD_URL || "http://localhost:5173";

let dashboardWindow = null;
let lastHelloAt = null;
const connectionListeners = new Set();

function notifyConnectionListeners() {
    connectionListeners.forEach((cb) => cb({ connected: !!dashboardWindow, lastHelloAt }));
}

// AdminPage.jsx 등에서 연결 상태(뱃지 표시용)를 구독할 때 사용한다.
export function subscribeDashboardConnection(cb) {
    connectionListeners.add(cb);
    cb({ connected: !!dashboardWindow, lastHelloAt });
    return () => connectionListeners.delete(cb);
}

export function isDashboardConnected() {
    return !!dashboardWindow;
}

export function sendToDashboard(message) {
    if (!dashboardWindow) return false;
    dashboardWindow.postMessage(message, DASHBOARD_ORIGIN);
    return true;
}

// 지금 store에 있는 hospital 구조 스냅샷 전체를 대시보드로 보낸다 — 관리자가
// 구조를 바꿀 때마다(아래 subscribe) 자동으로 호출되며, 대시보드는 이걸 받아
// mergeHospitalFromAdmin으로 자기 쪽 실시간 상태(활성 알람/환자 배정 등)는
// 유지한 채 구조만 반영한다(frontend/src/store/useDashboardStore.js 참고).
function syncHospitalNow() {
    if (!dashboardWindow) return;
    sendToDashboard({
        source: "shcd-admin",
        type: "SYNC_HOSPITAL",
        hospital: useAdminStore.getState().hospital,
    });
}

window.addEventListener("message", (event) => {
    if (event.origin !== DASHBOARD_ORIGIN) return;
    if (event.data?.source !== "shcd-dashboard") return;
    if (event.data.type === "HELLO") {
        dashboardWindow = event.source;
        lastHelloAt = Date.now();
        notifyConnectionListeners();
        // 방금 연결됐거나 재연결됐을 때, 그 사이 관리자 쪽에서 바뀌었을 수 있는
        // 최신 구조를 한 번 보내 둔다.
        syncHospitalNow();
    }
});

// hospital이 바뀔 때마다(추가/삭제/구조 편집 저장 등) 연결된 대시보드에 즉시
// 동기화한다.
useAdminStore.subscribe(() => {
    syncHospitalNow();
});

export const DASHBOARD_ORIGIN_FOR_DISPLAY = DASHBOARD_ORIGIN;
