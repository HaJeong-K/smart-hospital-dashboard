import { Radar } from "lucide-react";

import { useDashboardStore } from "../../store/useDashboardStore";
import { formatTime } from "../../utils/stats";
import useStallStatusPolling from "../../hooks/useStallStatusPolling";

// 화장실 칸(stall)별 실시간 mmWave 센서 상태 — 백엔드 GET /stalls/status를 1초마다 폴링해서
// 그대로 보여주는 테스트/확인용 패널. (dummy-sensor 스크립트 또는 실제 센서가 보낸 값이
// 반영되는지 눈으로 바로 확인할 수 있도록 함)
function stallLevel(stall) {
    if (stall.fallDetected) return "danger";
    if (stall.breathStatus === "abnormal") return "warning";
    if (stall.targetPresent) return "occupied";
    return "empty";
}

const LEVEL_LABEL = {
    danger: "낙상 감지",
    warning: "호흡 이상",
    occupied: "재실중",
    empty: "빈 칸",
};

function StallStatusPanel() {

    useStallStatusPolling(1000);

    const stalls = useDashboardStore((s) => s.stallStatus);

    return (
        <aside className="alarm-panel stall-panel">

            <div className="alarm-header">

                <Radar size={22} />
                <h2>화장실 센서 (실시간)</h2>
                <span className="alarm-count">{stalls.length}</span>

            </div>

            <div className="stall-grid">

                {stalls.length === 0 && (
                    <div className="room-empty">백엔드로부터 아직 데이터를 받지 못했습니다.</div>
                )}

                {stalls.map((stall) => {

                    const level = stallLevel(stall);

                    return (
                        <div key={stall.id} className={`stall-card ${level}`}>

                            <div className="stall-card-head">
                                <span className={`stall-dot ${level}`} />
                                <strong>{stall.name || `화장실 ${stall.id}칸`}</strong>
                            </div>

                            <span className="stall-card-status">{LEVEL_LABEL[level]}</span>

                            <small>{stall.updatedAt ? formatTime(stall.updatedAt) : "-"}</small>

                        </div>
                    );

                })}

            </div>

        </aside>
    );
}

export default StallStatusPanel;
