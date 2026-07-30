// (작성자: 김하정) 260730 신규 작성, 260730 SYNC_HOSPITAL(층/호실 구조 동기화) 처리 추가
// (지기석, 260730 재검토 — 죽은 코드 정리) SYNC_HOSPITAL을 보내던 유일한 발신처인
// admin/src/dashboardBridge.js가 어디서도 import되지 않는 죽은 코드였다(대신
// AdminPage.jsx가 같은 핸드셰이크를 자체적으로 재구현해 TRIGGER_TEST_ALARM만
// 보냄). dashboardBridge.js를 삭제하면서, 발신처가 없어 영구적으로 도달할 수 없던
// SYNC_HOSPITAL 처리 분기도 함께 제거했다 — 구조 동기화는 이제 전적으로 백엔드
// 폴링(hooks/useHospitalStructurePolling.js)이 담당한다.
// 기능: 관리자 앱(admin/, 별도 origin)이 새 탭에서 보내는 "테스트 알람 발생" 요청을
//       받아 이 대시보드에 실시간 알람을 하나 즉시 발생시키는 다리 역할을 하는 훅.
// 출력: 화면 출력 없음 — window의 "message" 이벤트를 구독했다가, 관리자 탭에서
//       보낸 메시지가 오면 store/useDashboardStore.js의 triggerRandomAlarm을 호출한다.
// 사용 함수/라이브러리:
//   - react의 useEffect: 컴포넌트가 살아있는 동안만 메시지 리스너를 등록/해제.
//   - 브라우저 내장 window.postMessage/message 이벤트: 서로 다른 origin(포트가 달라
//     같은 브라우저에서도 별개 취급됨)에 떠 있는 두 창이 안전하게 데이터를 주고받는
//     표준 API. 관리자 탭은 대시보드가 window.open()으로 직접 열고 그 창 참조로
//     주기적으로 "HELLO" 신호를 보내며, 관리자 탭은 그 신호의 event.source로
//     대시보드 창을 정확히 찾아 응답을 보낸다(자세한 원리는 frontend/src/adminLink.js 참고).
// ⚠ 백엔드 연동 담당자에게: 이건 정식 API가 생기기 전까지 쓰는 임시 다리다. 실제
//    서비스에서는 관리자 앱이 백엔드에 API를 호출하고, 그 변경 사항이 웹소켓 등을
//    통해 이 대시보드에도 전달되는 구조로 바뀌어야 한다 — 이 파일과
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
