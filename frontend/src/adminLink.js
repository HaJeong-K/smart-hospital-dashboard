// (작성자: 김하정) 260730 신규 작성 — window.opener 방식이 최신 브라우저에서
// 기본적으로 막히는 문제를 발견하고 event.source 핸드셰이크 방식으로 재설계
// 기능: 관리자 앱을 새 탭으로 열고, 그 탭과 신뢰할 수 있는 메시지 채널을 만든다.
// 배경: 처음에는 사이드바 "관리자" 링크가 target="_blank"으로 새 탭을 열면 그 탭의
// window.opener가 이 대시보드를 가리킬 거라고 가정했다. 그런데 실제 브라우저(최신
// Chrome/Edge 등)에서 확인해보니, 교차 출처(cross-origin) target="_blank" 탐색에는
// rel 속성과 무관하게 기본적으로 window.opener가 비워진다(반면 document.referrer는
// 그대로 남는다) — 이건 최근 브라우저들이 기본으로 적용하는 창 격리 정책이라 rel
// 속성으로 되돌릴 수 없다.
// 그래서 대신, 이 대시보드가 window.open()으로 직접 관리자 탭을 열어 그 반환값
// (관리자 창에 대한 참조)을 들고 있다가, 주기적으로 "HELLO" 신호를 그 창에 보낸다.
// 관리자 쪽이 그 메시지를 받으면 event.source(이 메시지를 보낸 창에 대한 참조)로
// 이 대시보드 창을 정확히 찾아낼 수 있다 — event.source는 window.opener와 달리
// 브라우저의 창 격리 정책과 무관하게 항상 정확하다(수신된 postMessage라면 반드시
// 채워지는 표준 필드). 이후 관리자는 그 참조로 이 대시보드에 알람 발생 요청을
// 다시 보낼 수 있다(admin/src/pages/AdminPage.jsx 참고).
// 사용: components/layout/Sidebar/Sidebar.jsx의 "관리자" 버튼 클릭 핸들러.
export const ADMIN_APP_URL = import.meta.env.VITE_ADMIN_URL || "http://localhost:5174";

let adminWindow = null;
let pingTimer = null;

function pingAdminWindow() {
    if (!adminWindow || adminWindow.closed) {
        if (pingTimer) clearInterval(pingTimer);
        pingTimer = null;
        adminWindow = null;
        return;
    }
    adminWindow.postMessage({ source: "shcd-dashboard", type: "HELLO" }, ADMIN_APP_URL);
}

export function openAdminApp() {
    if (adminWindow && !adminWindow.closed) {
        adminWindow.focus();
        pingAdminWindow();
        return;
    }

    adminWindow = window.open(ADMIN_APP_URL, "shcd-admin");
    if (pingTimer) clearInterval(pingTimer);
    // 관리자 탭이 열려서 메시지 리스너를 등록하기까지 시간이 걸릴 수 있으므로,
    // 탭이 닫힐 때까지 계속 주기적으로(1초마다) 신호를 보낸다 — 그중 하나만
    // 리스너 등록 이후에 도착하면 연결이 성립된다.
    pingTimer = setInterval(pingAdminWindow, 1000);
    pingAdminWindow();
}
