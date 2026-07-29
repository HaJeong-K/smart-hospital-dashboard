// (작성자: 지기석) 260713
// 기능: 앱의 최상위 컴포넌트. 실제 화면 구성은 전부 AppRouter.jsx가 담당하므로,
//       여기서는 그것을 한 번 감싸서 내보내는 역할만 한다(추후 최상위에 전역 Provider를
//       추가해야 할 때 손댈 자리를 미리 마련해 둔 껍데기).
// 출력: 화면 출력은 AppRouter가 렌더링하는 내용을 그대로 위임한다.
// 사용: router/AppRouter.jsx의 <AppRouter />를 그대로 렌더링.
import AppRouter from "./router/AppRouter";

function App() {
    return <AppRouter />;
}

export default App;
