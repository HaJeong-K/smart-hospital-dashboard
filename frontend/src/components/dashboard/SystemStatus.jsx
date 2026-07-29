// (작성자: 김하정) 260713 최초 작성, 260713 하드코딩 제거(연결 상태와 실제 연동)
// 기능: 서버/센서/DB/보안 상태 카드 4개 — 설정 > 일반 탭 하단에 표시된다.
// 출력: FastAPI(서버 연결)/Radar(센서 연결 개수)/Database/Security 카드. FastAPI
//       카드를 클릭하면 connectionStatus를 토글해 "연결 끊김" 상태를 흉내낼 수 있다
//       (실제 서버가 없으므로 시뮬레이션 목적).
// 사용: store/useDashboardStore.js의 connectionStatus/toggleConnection,
//       utils/stats.js의 getFacilityStats(전체 센서 개수 집계).
import {
    Server,
    Wifi,
    Database,
    ShieldCheck,
} from "lucide-react";

import { useDashboardStore } from "../../store/useDashboardStore";
import { getFacilityStats } from "../../utils/stats";

function SystemStatus() {
    const floors = useDashboardStore((s) => s.hospital.floors);
    const connectionStatus = useDashboardStore((s) => s.connectionStatus);
    const toggleConnection = useDashboardStore((s) => s.toggleConnection);
    const stats = getFacilityStats(floors);
    const online = connectionStatus === "connected";
    const onlineSensors = online ? stats.sensorTotal : 0;

    const systems = [
        {
            title: "FastAPI",
            status: online ? "ONLINE" : "OFFLINE",
            icon: Server,
            danger: !online,
            onClick: toggleConnection,
        },
        {
            title: "Radar",
            status: `${onlineSensors} / ${stats.sensorTotal}`,
            icon: Wifi,
            danger: !online,
        },
        {
            title: "Database",
            status: online ? "Connected" : "Disconnected",
            icon: Database,
            danger: !online,
        },
        {
            title: "Security",
            status: online ? "Secure" : "Unknown",
            icon: ShieldCheck,
            danger: !online,
        },
    ];

    return (
        <div className="system-status">

            {systems.map((item) => {

                const Icon = item.icon;

                return (

                    <div
                        key={item.title}
                        className={`system-card ${item.danger ? "danger" : ""}`}
                        onClick={item.onClick}
                        style={item.onClick ? { cursor: "pointer" } : undefined}
                        title={item.onClick ? "클릭하여 서버 연결 상태 시뮬레이션" : undefined}
                    >

                        <div className={`kpi-icon ${item.danger ? "danger" : "primary"}`}>
                            <Icon size={20} />
                        </div>

                        <div>

                            <span>

                                {item.title}

                            </span>

                            <strong>

                                {item.status}

                            </strong>

                        </div>

                    </div>

                );

            })}

        </div>
    );
}

export default SystemStatus;
