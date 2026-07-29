// (작성자: 김하정) 260713 최초 작성, 260726 평균 호흡수 카드 제거
// 기능: 모니터링 화면 맨 위에 항상 떠 있는 핵심 지표 3종 카드.
// 출력: 현재 관제 중 환자 수, 센서 연결률(%), 오늘 위험 발생 건수.
// 사용: utils/stats.js의 getMonitoringStats로 store 원본 데이터를 집계한 값을 그대로
//       카드에 표시한다.
import { Users, Radar, ShieldAlert } from "lucide-react";

import { useDashboardStore } from "../../store/useDashboardStore";
import { getMonitoringStats } from "../../utils/stats";

function MonitoringKpiCard({ icon: Icon, tone, title, value, unit, desc }) {
    return (
        <div className="kpi-card monitoring-kpi-card">
            <div>
                <span>{title}</span>
                <h2>
                    {value}
                    {unit && <small className="kpi-unit">{unit}</small>}
                </h2>
                {desc && <p className="kpi-desc">{desc}</p>}
            </div>
            <div className={`kpi-icon ${tone}`}>
                <Icon size={22} />
            </div>
        </div>
    );
}

// "Monitoring" 탭(구 대시보드+모니터링 통합)의 핵심 KPI 3종.
// 병원 전체의 실시간 상태를 한눈에 관제한다는 목적에 맞춰, 층별 배치도 위쪽에
// 항상 고정으로 노출된다. (평균 호흡수 카드는 실제 활력징후 시계열이 없어 의미 없는
// 시뮬레이션 수치였기 때문에 제거함 — 작성자: 김하정, 260726 피드백 반영)
function MonitoringKpiPanel() {
    const floors = useDashboardStore((s) => s.hospital.floors);
    const eventLog = useDashboardStore((s) => s.eventLog);
    const connectionStatus = useDashboardStore((s) => s.connectionStatus);

    const stats = getMonitoringStats(floors, eventLog, connectionStatus);

    return (
        <div className="monitoring-kpi-grid">
            <MonitoringKpiCard
                icon={Users}
                tone="primary"
                title="현재 관제 중 환자 수"
                value={stats.monitoredPatients}
                unit="명"
            />

            <MonitoringKpiCard
                icon={Radar}
                tone="primary"
                title="센서 연결률"
                value={stats.sensorConnectionRate.toFixed(0)}
                unit="%"
                desc={connectionStatus === "connected" ? "서버 연결됨" : "서버 연결 끊김"}
            />

            <MonitoringKpiCard
                icon={ShieldAlert}
                tone="danger"
                title="오늘 위험 발생 건수"
                value={stats.todayAlertCount}
                unit="건"
            />
        </div>
    );
}

export default MonitoringKpiPanel;
