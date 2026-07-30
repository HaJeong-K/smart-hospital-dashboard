// (작성자: 지기석) 260713 최초 작성, 260730 관리자 앱 연동 훅 추가, 260730 백엔드
// 구조/센서 이벤트 폴링 훅 추가
// 기능: 앱의 최상위 컴포넌트. 실제 화면 구성은 전부 AppRouter.jsx가 담당하고,
//       여기서는 그것을 감싸면서 화면 전체에 걸쳐 항상 켜져 있어야 하는 전역 동작
//       (관리자 앱과의 테스트 알람 연동, 백엔드로부터의 구조/센서 이벤트 폴링)을
//       함께 실행한다.
// 출력: 화면 출력은 AppRouter가 렌더링하는 내용을 그대로 위임한다.
// 사용: router/AppRouter.jsx의 <AppRouter />, hooks/useAdminBridge.js(관리자 앱이
//       새 탭에서 보내는 테스트 알람 요청을 받아 처리), hooks/useHospitalStructurePolling.js
//       (백엔드에 저장된 층/호실 구조 반영), hooks/useSensorEventPolling.js(백엔드에
//       쌓인 센서 이벤트를 실제 알람으로 반영 — 화장실뿐 아니라 모든 방/구역 대상).
import AppRouter from "./router/AppRouter";
import useAdminBridge from "./hooks/useAdminBridge";
import useHospitalStructurePolling from "./hooks/useHospitalStructurePolling";
import useSensorEventPolling from "./hooks/useSensorEventPolling";

function App() {
    useAdminBridge();
    useHospitalStructurePolling();
    useSensorEventPolling();
    return <AppRouter />;
}

export default App;
