// (작성자: 김하정) 260713 최초 작성, 260726 테스트 이벤트 드롭다운 제거
// 기능: 모니터링 화면 상단 툴바 — 왼쪽에는 검색/층선택/필터(children으로 전달받음),
//       오른쪽에는 새로고침/전체화면 버튼을 배치한다.
// 출력: 한 줄짜리 툴바(좌: children, 우: 새로고침 아이콘 + 전체화면 버튼).
// 사용: components/dashboard/FullscreenButton.jsx.
import { RefreshCw } from "lucide-react";

import FullscreenButton from "./FullscreenButton";

// children으로 넘어오는 내용(병실/환자 검색, 층 선택, 상태 필터)은 왼쪽에 배치한다 —
// 예전엔 이 셋이 층 선택 줄로 따로 빠져 두 줄을 차지했는데, 공간이 남는다는 피드백에
// 따라 한 줄에 왼쪽/오른쪽으로 나눠 담아 세로 공간을 절약한다.
// (테스트 이벤트 발생 드롭다운은 실제 관제 화면에는 불필요하다는 작성자: 김하정, 260726 피드백 반영으로
// 제거함 — 알림 파이프라인 점검용 테스트 트리거는 관리자(/admin) > 테스트 알람 탭으로 이관됨.)
function TopToolbar({ children }) {
    const refresh = () => {
        window.location.reload();
    };

    return (
        <div className="top-toolbar">

            <div className="toolbar-left">
                {children}
            </div>

            <div className="toolbar-right">

                <button
                    className="toolbar-button icon-only"
                    onClick={refresh}
                    title="새로고침"
                >
                    <RefreshCw size={18} />
                </button>

                <FullscreenButton />

            </div>

        </div>
    );
}

export default TopToolbar;
