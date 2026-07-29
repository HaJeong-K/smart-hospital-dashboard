// (작성자: 지기석) 260730
// 기능: 관리자 앱의 최상위 컴포넌트 — 화면이 2개뿐이라(구조 관리 메인 화면 / 층별
//       Floor Editor) 별도 라우팅 라이브러리 없이 간단한 화면 전환 상태만으로 구현한다.
// 출력: editingFloorId가 없으면 AdminPage(층/호실 구조 관리 + 테스트 알람 탭),
//       있으면 그 층의 FloorEditor를 보여준다.
// 사용: react의 useState(화면 전환 상태), pages/{AdminPage,FloorEditor}.jsx.
import { useState } from "react";

import AdminPage from "./pages/AdminPage";
import FloorEditor from "./pages/FloorEditor";

function App() {
    const [editingFloorId, setEditingFloorId] = useState(null);

    if (editingFloorId) {
        return (
            <FloorEditor
                floorId={editingFloorId}
                onExit={() => setEditingFloorId(null)}
            />
        );
    }

    return <AdminPage onOpenEditor={setEditingFloorId} />;
}

export default App;
