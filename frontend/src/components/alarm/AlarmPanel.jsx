import {
    TriangleAlert,
    ShieldAlert,
    HeartPulse,
    MoonStar,
    Radar,
    CheckCircle2,
    XCircle,
} from "lucide-react";

import { useDashboardStore } from "../../store/useDashboardStore";
import { formatTime } from "../../utils/stats";
import { ALARM_TYPE_TO_STATUS, RESOLUTION_LABEL } from "../../data/floorsData";

const ICONS = { fall: ShieldAlert, breath: HeartPulse, inactivity: MoonStar, sensor: Radar };

function AlarmPanel() {
    const alarms = useDashboardStore((s) => s.alarms);
    const resolveAlarm = useDashboardStore((s) => s.resolveAlarm);

    return (
        <aside className="alarm-panel">

            <div className="alarm-header">

                <TriangleAlert size={22} />
                <h2>Alarm</h2>
                <span className="alarm-count">{alarms.length}</span>

            </div>

            <div className="alarm-list">

                {alarms.length === 0 && (
                    <div className="room-empty">활성 알람이 없습니다.</div>
                )}

                {alarms.map((alarm) => {

                    const Icon = ICONS[alarm.type] || TriangleAlert;
                    const statusKey = ALARM_TYPE_TO_STATUS[alarm.type] || "warning";
                    // statusKey를 그대로 카드 색상 클래스로 쓴다 — 예전엔 danger/sensor만 따로
                    // 챙기고 나머지는 전부 warning(주황)으로 뭉뚱그려서, "움직임 없음"(inactive,
                    // 원래 파랑)도 주황으로 잘못 표시됐다 (2026-07-25 피드백, 심각 #4).
                    const level = statusKey;

                    return (

                        <div
                            key={alarm.id}
                            className={`alarm-card ${level}`}
                        >

                            <Icon size={20} />

                            <div className="alarm-info">

                                <strong>
                                    {alarm.floorName} {alarm.roomNo}
                                    {" "}· {alarm.zoneLabel}
                                </strong>

                                <span>
                                    <span className={`legend ${statusKey}`} /> {alarm.typeLabel}
                                    {alarm.patientCode ? ` · ${alarm.patientCode}` : ""}
                                </span>

                                <small>
                                    {formatTime(alarm.time)}
                                </small>

                                <div className="alarm-actions">
                                    <button
                                        className="alarm-resolve-btn confirm"
                                        onClick={() => resolveAlarm(alarm.id, "confirmed")}
                                    >
                                        <CheckCircle2 size={14} /> {RESOLUTION_LABEL.confirmed}
                                    </button>
                                    <button
                                        className="alarm-resolve-btn false"
                                        onClick={() => resolveAlarm(alarm.id, "false_alarm")}
                                    >
                                        <XCircle size={14} /> 오탐
                                    </button>
                                </div>

                            </div>

                        </div>

                    );

                })}

            </div>

        </aside>
    );
}

export default AlarmPanel;
