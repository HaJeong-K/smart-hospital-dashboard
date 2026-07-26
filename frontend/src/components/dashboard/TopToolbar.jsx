import { RefreshCw } from "lucide-react";

import FullscreenButton from "./FullscreenButton";

// children으로 넘어오는 내용(병실/환자 검색, 층 선택, 상태 필터)은 왼쪽에 배치한다 —
// 예전엔 이 셋이 층 선택 줄로 따로 빠져 두 줄을 차지했는데, 공간이 남는다는 피드백에
// 따라 한 줄에 왼쪽/오른쪽으로 나눠 담아 세로 공간을 절약한다.
// (테스트 이벤트 발생 드롭다운은 실제 관제 화면에는 불필요하다는 2026-07-26 피드백으로
// 제거함 — 알림 파이프라인 점검용 테스트 트리거는 로그 분석 > 실시간 알람 탭에 남아있다.)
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
