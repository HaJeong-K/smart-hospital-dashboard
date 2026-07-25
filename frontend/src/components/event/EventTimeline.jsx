import {
    ShieldAlert,
    HeartPulse,
    MoonStar,
    Radar,
    CircleCheckBig,
    XCircle,
} from "lucide-react";

import { useDashboardStore } from "../../store/useDashboardStore";
import { formatTime } from "../../utils/stats";
import { RESOLUTION_LABEL, ALARM_TYPE_TO_STATUS } from "../../data/floorsData";

const TYPE_ICON = { fall: ShieldAlert, breath: HeartPulse, inactivity: MoonStar, sensor: Radar };
const RESOLUTION_ICON = { confirmed: CircleCheckBig, false_alarm: XCircle };
const RESOLUTION_CSS = { confirmed: "success", false_alarm: "normal" };

function EventTimeline() {
    const eventLog = useDashboardStore((s) => s.eventLog);

    return (
        <div className="event-panel">

            <div className="event-title">

                <h3>Event Timeline</h3>

            </div>

            <div className="event-list">

                {eventLog.length === 0 && (
                    <div className="room-empty">이벤트 이력이 없습니다.</div>
                )}

                {eventLog.slice(0, 40).map((event) => {

                    const isResolved = event.action === "resolved";
                    const Icon = isResolved
                        ? (RESOLUTION_ICON[event.resolution] || CircleCheckBig)
                        : (TYPE_ICON[event.type] || ShieldAlert);

                    // 발생(occurred) 이벤트는 ALARM_TYPE_TO_STATUS를 그대로 쓴다 — 예전엔
                    // danger/sensor만 따로 챙기고 나머지(inactivity 포함)를 전부 warning으로
                    // 뭉뚱그려서 "움직임 없음"도 주황으로 잘못 표시됐다 (2026-07-25 피드백, 심각 #4).
                    const cssType = isResolved
                        ? (RESOLUTION_CSS[event.resolution] || "success")
                        : (ALARM_TYPE_TO_STATUS[event.type] || "warning");

                    const title = isResolved
                        ? `${event.floorName} ${event.roomNo} ${event.zoneLabel} — ${RESOLUTION_LABEL[event.resolution]}`
                        : `${event.floorName} ${event.roomNo} ${event.zoneLabel} ${event.typeLabel}`;

                    return (

                        <div
                            key={`${event.id}-${event.action}`}
                            className={`event-item ${cssType}`}
                        >

                            <Icon size={18} />

                            <div className="event-content">

                                <strong>
                                    {title}
                                </strong>

                                <span>
                                    {formatTime(event.time)}
                                </span>

                            </div>

                        </div>

                    );

                })}

            </div>

        </div>
    );
}

export default EventTimeline;
