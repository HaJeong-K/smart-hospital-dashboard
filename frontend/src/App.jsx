// (작성자: 지기석) 260713 최초 작성, 260730 관리자 앱 연동 훅 추가
// 기능: 앱의 최상위 컴포넌트. 실제 화면 구성은 전부 AppRouter.jsx가 담당하고,
//       여기서는 그것을 감싸면서 화면 전체에 걸쳐 항상 켜져 있어야 하는 전역 동작
//       (관리자 앱과의 테스트 알람 연동)을 함께 실행한다.
// 출력: 화면 출력은 AppRouter가 렌더링하는 내용을 그대로 위임한다.
// 사용: router/AppRouter.jsx의 <AppRouter />, hooks/useAdminBridge.js(관리자 앱이
//       새 탭에서 보내는 테스트 알람 요청을 받아 처리).
import AppRouter from "./router/AppRouter";
import useAdminBridge from "./hooks/useAdminBridge";

function App() {
    useAdminBridge();
    return <AppRouter />;
}

export default App;
