// (작성자: 김하정) 260713 최초 작성, 260729 항상 최신순 정렬되도록 버그 수정,
// 260730 확인완료/오탐 처리 기록 숨김
// 기능: 모니터링 화면 하단에 있는 이벤트 이력 목록 — "지금까지 어디서 무슨 일이
//       발생했는지"만 보여주는 발생(occurred) 전용 피드다. 알람 탭(AlarmPanel)의
//       확인완료/오탐 처리와는 완전히 독립적으로 동작해서, 처리해도 여기서 발생 기록이
//       사라지지 않는다 — 대신 "확인 완료/오탐" 처리 자체가 별도 줄로 늘어나 보이면
//       발생 이력만 훑어보기 번거롭다는 피드백에 따라, 처리 기록은 이 목록에서는
//       보이지 않도록 했다(처리 이력까지 함께 보려면 로그 분석 > 이력 조회 탭 참고 —
//       거기서는 eventLog 전체를 필터와 함께 보여준다).
// 출력: 최근 40건까지, 항상 최신 시각이 맨 위에 오도록 정렬된 "발생" 이벤트 목록.
// 사용: store/useDashboardStore.js의 eventLog 구독, utils/stats.js의 formatTime,
//       data/floorsData.js의 ALARM_TYPE_TO_STATUS.
import {
    ShieldAlert,
    HeartPulse,
    MoonStar,
    Radar,
} from "lucide-react";

import { useDashboardStore } from "../../store/useDashboardStore";
import { formatTime } from "../../utils/stats";
import { ALARM_TYPE_TO_STATUS } from "../../data/floorsData";

const TYPE_ICON = { fall: ShieldAlert, breath: HeartPulse, inactivity: MoonStar, sensor: Radar };

function EventTimeline() {
    const eventLog = useDashboardStore((s) => s.eventLog);

    // 확인완료/오탐 등 "해제(resolved)" 기록은 이 목록에서 제외하고 "발생(occurred)"만
    // 남긴다 — 그 다음 항상 가장 최근에 발생한 이벤트가 맨 위에 오도록 시각(time)
    // 기준 내림차순으로 정렬한다(store의 eventLog는 보통 추가 순서라 이미 최신순이지만,
    // 여기서 한 번 더 명시적으로 보장한다 — 260729 피드백 반영).
    const occurredLog = eventLog
        .filter((event) => event.action === "occurred")
        .sort((a, b) => new Date(b.time).getTime() - new Date(a.time).getTime());

    return (
        <div className="event-panel">

            <div className="event-title">

                <h3>Event Timeline</h3>

            </div>

            <div className="event-list">

                {occurredLog.length === 0 && (
                    <div className="room-empty">이벤트 이력이 없습니다.</div>
                )}

                {occurredLog.slice(0, 40).map((event) => {

                    const Icon = TYPE_ICON[event.type] || ShieldAlert;

                    // ALARM_TYPE_TO_STATUS를 그대로 쓴다 — 예전엔 danger/sensor만 따로
                    // 챙기고 나머지(inactivity 포함)를 전부 warning으로 뭉뚱그려서
                    // "움직임 없음"도 주황으로 잘못 표시됐다 (작성자: 김하정, 260725 피드백 반영, 심각 #4).
                    const cssType = ALARM_TYPE_TO_STATUS[event.type] || "warning";
                    const title = `${event.floorName} ${event.roomNo} ${event.zoneLabel} ${event.typeLabel}`;

                    return (

                        <div
                            key={event.id}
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
