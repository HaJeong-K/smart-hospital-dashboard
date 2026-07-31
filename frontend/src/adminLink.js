// (작성자: 김하정) 260730 신규 작성 — window.opener 방식이 최신 브라우저에서
// 기본적으로 막히는 문제를 발견하고 event.source 핸드셰이크 방식으로 재설계
// (작성자: 김하정, 260731 반영) 관리자 앱의 "테스트 알람"이 postMessage 대신 실제
// backend(POST /events/ingest)로 직접 전송하는 방식으로 바뀌면서, 이 대시보드와
// 관리자 탭 사이에 신뢰할 수 있는 메시지 채널(HELLO 핑 + event.source 핸드셰이크)을
// 유지할 이유가 없어졌다 — 관리자 탭이 이 대시보드로 postMessage를 보낼 일 자체가
// 없기 때문이다. 그래서 이 파일은 이제 "관리자 앱을 새 탭으로 연다"는 본래의 단순한
// 역할만 남기고, HELLO 핑/창 참조 관리 코드는 전부 제거했다.
// 기능: 사이드바 "관리자" 버튼을 누르면 관리자 앱을 새 탭으로 연다. 이름 있는 탭
//       (window.open의 두 번째 인자)을 써서, 이미 열려 있으면 같은 탭이 재사용된다.
// 사용: components/layout/Sidebar/Sidebar.jsx의 "관리자" 버튼 클릭 핸들러.
export const ADMIN_APP_URL = import.meta.env.VITE_ADMIN_URL || "http://localhost:5174";

export function openAdminApp() {
    window.open(ADMIN_APP_URL, "shcd-admin");
}
