// (작성자: 김하정) 260713 최초 작성, 260713 하드코딩 제거(연결 상태와 실제 연동)
// (지기석, 260730 재검토) connectionStatus가 useSensorEventPolling/
// useHospitalStructurePolling의 실제 폴링 성공/연속 실패로 갱신되도록 바뀌면서,
// 클릭으로 수동 토글하던 기존 동작은 의미가 없어졌다(다음 폴링 성공 시 최대
// intervalMs 안에 바로 덮어써짐) — 클릭 시 상태를 뒤집는 대신 "지금 바로 한 번
// 재확인"하도록 동작을 바꿨다.
// 기능: 서버/센서/DB/보안 상태 카드 4개 — 설정 > 일반 탭 하단에 표시된다.
// 출력: FastAPI(서버 연결)/Radar(센서 연결 개수)/Database/Security 카드. FastAPI
//       카드를 클릭하면 백엔드에 즉시 재확인 요청을 보낸다.
// 사용: store/useDashboardStore.js의 connectionStatus/markBackendReachable/
//       markBackendUnreachable, utils/stats.js의 getFacilityStats(전체 센서 개수 집계).
import {
    Server,
    Wifi,
    Database,
    ShieldCheck,
} from "lucide-react";

import { useDashboardStore } from "../../store/useDashboardStore";
import { getFacilityStats } from "../../utils/stats";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:8000";

function SystemStatus() {
    const floors = useDashboardStore((s) => s.hospital.floors);
    const connectionStatus = useDashboardStore((s) => s.connectionStatus);
    const markBackendReachable = useDashboardStore((s) => s.markBackendReachable);
    const markBackendUnreachable = useDashboardStore((s) => s.markBackendUnreachable);
    const stats = getFacilityStats(floors);
    const online = connectionStatus === "connected";
    const onlineSensors = online ? stats.sensorTotal : 0;

    // 다음 정기 폴링(최대 수 초)을 기다리지 않고 클릭한 즉시 서버 상태를 재확인한다.
    async function recheckConnection() {
        try {
            const res = await fetch(`${API_URL}/health`);
            if (res.ok) markBackendReachable();
            else markBackendUnreachable();
        } catch {
            markBackendUnreachable();
        }
    }

    const systems = [
        {
            title: "FastAPI",
            status: online ? "ONLINE" : "OFFLINE",
            icon: Server,
            danger: !online,
            onClick: recheckConnection,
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
                        title={item.onClick ? "클릭하여 서버 연결 상태 재확인" : undefined}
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
