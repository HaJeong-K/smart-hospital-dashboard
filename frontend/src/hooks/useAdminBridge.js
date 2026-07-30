// (작성자: 김하정) 260730 신규 작성
// 기능: 관리자 앱(admin/, 별도 origin)이 새 탭에서 보내는 "테스트 알람 발생" 요청을
//       받아 이 대시보드의 실제 알람 상태를 바꾸는 다리 역할을 하는 훅.
// 출력: 화면 출력 없음 — window의 "message" 이벤트를 구독했다가, 관리자 탭에서
//       보낸 메시지가 오면 store/useDashboardStore.js의 triggerRandomAlarm을 호출한다.
// 사용 함수/라이브러리:
//   - react의 useEffect: 컴포넌트가 살아있는 동안만 메시지 리스너를 등록/해제.
//   - 브라우저 내장 window.postMessage/message 이벤트: 서로 다른 origin(포트가 달라
//     같은 브라우저에서도 별개 취급됨)에 떠 있는 두 창이 안전하게 데이터를 주고받는
//     표준 API. 관리자 앱이 사이드바 "관리자" 링크로 열린 탭이라면 그 탭의
//     window.opener가 이 창을 가리키므로, 관리자 탭 → (opener) → 이 탭으로 메시지를
//     보낼 수 있다(admin/src/pages/AdminPage.jsx 참고).
// ⚠ 백엔드 연동 담당자에게: 이건 정식 API가 생기기 전까지 쓰는 임시 다리다. 실제
//    서비스에서는 관리자 앱이 백엔드에 "테스트 알람 발생" API를 호출하고, 그 이벤트가
//    웹소켓 등을 통해 이 대시보드에도 전달되는 구조로 바뀌어야 한다 — 이 파일과
//    admin/src/pages/AdminPage.jsx의 postMessage 코드는 그때 제거하면 된다.
import { useEffect } from "react";

import { useDashboardStore } from "../store/useDashboardStore";

// 관리자 앱의 실제 주소(개발 기본값: 5174 포트) — Sidebar.jsx의 ADMIN_APP_URL과
// 같은 값을 가리켜야 한다. postMessage의 event.origin이 이 값과 정확히 일치할
// 때만 메시지를 신뢰한다(다른 탭/사이트가 흉내 내는 메시지를 걸러내기 위함).
const ADMIN_APP_ORIGIN = import.meta.env.VITE_ADMIN_URL || "http://localhost:5174";

export default function useAdminBridge() {
    useEffect(() => {
        function handleMessage(event) {
            if (event.origin !== ADMIN_APP_ORIGIN) return;
            if (event.data?.source !== "shcd-admin") return;

            if (event.data.type === "TRIGGER_TEST_ALARM") {
                useDashboardStore.getState().triggerRandomAlarm(event.data.alarmType);
            }
        }

        window.addEventListener("message", handleMessage);
        return () => window.removeEventListener("message", handleMessage);
    }, []);
}
