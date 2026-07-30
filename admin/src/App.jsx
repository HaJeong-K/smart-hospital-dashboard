// (작성자: 지기석) 260730 최초 작성, 260730 2차 검토 — 알람 테스트 툴(AlarmTester)
// 화면 추가
// 기능: 관리자 앱의 최상위 컴포넌트 — 화면이 3개뿐이라(구조 관리 메인 화면 / 층별
//       Floor Editor / 알람 테스트 툴) 별도 라우팅 라이브러리 없이 간단한 화면 전환
//       상태만으로 구현한다.
// 출력: showTester가 true면 AlarmTester, editingFloorId가 있으면 그 층의
//       FloorEditor, 둘 다 아니면 AdminPage(층/호실 구조 관리 + 테스트 알람 탭)를
//       보여준다.
// 사용: react의 useState(화면 전환 상태), pages/{AdminPage,FloorEditor,AlarmTester}.jsx.
import { useState } from "react";

import AdminPage from "./pages/AdminPage";
import FloorEditor from "./pages/FloorEditor";
import AlarmTester from "./pages/AlarmTester";

function App() {
    const [editingFloorId, setEditingFloorId] = useState(null);
    const [showTester, setShowTester] = useState(false);

    if (showTester) {
        return <AlarmTester onExit={() => setShowTester(false)} />;
    }

    if (editingFloorId) {
        return (
            <FloorEditor
                floorId={editingFloorId}
                onExit={() => setEditingFloorId(null)}
            />
        );
    }

    return <AdminPage onOpenEditor={setEditingFloorId} onOpenTester={() => setShowTester(true)} />;
}

export default App;
