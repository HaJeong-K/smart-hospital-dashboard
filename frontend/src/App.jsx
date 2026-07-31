// (작성자: 지기석) 260713 최초 작성, 260730 관리자 앱 연동 훅 추가, 260730 백엔드
// 구조/센서 이벤트 폴링 훅 추가
// (작성자: 김하정, 260731 반영) 관리자 앱의 "테스트 알람"이 postMessage 대신 실제
// backend로 직접 전송하는 방식으로 통합되며 useAdminBridge 훅(관리자 탭이 보내는
// postMessage를 받던 다리)이 필요 없어져 제거 — 이제 대시보드는 backend 폴링
// 훅 두 개만으로 관리자 앱과 간접적으로(backend를 거쳐) 동기화된다.
// 기능: 앱의 최상위 컴포넌트. 실제 화면 구성은 전부 AppRouter.jsx가 담당하고,
//       여기서는 그것을 감싸면서 화면 전체에 걸쳐 항상 켜져 있어야 하는 전역 동작
//       (백엔드로부터의 구조/센서 이벤트 폴링)을 함께 실행한다.
// 출력: 화면 출력은 AppRouter가 렌더링하는 내용을 그대로 위임한다.
// 사용: router/AppRouter.jsx의 <AppRouter />, hooks/useHospitalStructurePolling.js
//       (백엔드에 저장된 층/호실 구조 반영), hooks/useSensorEventPolling.js(백엔드에
//       쌓인 센서 이벤트를 실제 알람으로 반영 — 화장실뿐 아니라 모든 방/구역 대상).
import AppRouter from "./router/AppRouter";
import useHospitalStructurePolling from "./hooks/useHospitalStructurePolling";
import useSensorEventPolling from "./hooks/useSensorEventPolling";

function App() {
    useHospitalStructurePolling();
    useSensorEventPolling();
    return <AppRouter />;
}

export default App;
