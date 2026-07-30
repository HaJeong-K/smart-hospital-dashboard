// (작성자: 지기석) 260730 신규 작성
// 기능: store의 connectionStatus(useSensorEventPolling/useHospitalStructurePolling이
//       실제 폴링 성공/연속 실패에 따라 갱신)가 "disconnected"일 때 화면 최상단에
//       눈에 띄는 경고 배너를 띄운다 — 이전에는 백엔드가 죽어도 화면이 계속
//       "정상 연결"처럼 보여서 스태프가 알람 유실을 알아챌 방법이 없었다.
// 출력: 연결이 끊겼을 때만 보이는 고정(sticky) 경고 배너. 정상 연결 중에는 아무것도
//       렌더링하지 않는다.
// 사용: store/useDashboardStore.js의 connectionStatus.
import { WifiOff } from "lucide-react";

import { useDashboardStore } from "../../store/useDashboardStore";

function ConnectionBanner() {
    const connectionStatus = useDashboardStore((s) => s.connectionStatus);
    if (connectionStatus === "connected") return null;

    return (
        <div className="connection-banner" role="alert">
            <WifiOff size={16} />
            서버와 연결이 끊겼습니다 — 새 알람이 화면에 반영되지 않을 수 있습니다. 네트워크/백엔드 상태를 확인해 주세요.
        </div>
    );
}

export default ConnectionBanner;
