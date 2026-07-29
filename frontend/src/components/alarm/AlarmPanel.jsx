// (작성자: 김하정) 260713 최초 작성, 260726 환자 정보 완전 제거 + 카드 레이아웃 개편
// 기능: 모니터링 화면 우측에 항상 떠 있는 "지금 발생 중인 알람" 목록 패널.
// 출력: 알람 개수 배지, 알람 카드 목록(위치·유형·발생 시각·확인완료/오탐 버튼).
//       알람에는 "누가"(어떤 환자) 겪은 일인지 표시하지 않는다 — 위치(호실/구역)까지만
//       보여준다(작성자: 김하정, 260726 피드백 반영, 이유는 아래 렌더링 부분 주석 참고).
// 사용 함수/라이브러리:
//   - store/useDashboardStore.js의 alarms(활성 알람 배열)/resolveAlarm(확인완료·
//     오탐 처리 액션)을 구독.
//   - utils/stats.js의 formatTime: ISO 시각 문자열을 "23시 27분" 형식으로 변환.
//   - data/floorsData.js의 ALARM_TYPE_TO_STATUS/RESOLUTION_LABEL: 알람 유형→색상
//     매핑, 버튼 문구.
//   - lucide-react 아이콘: 알람 유형별 아이콘(낙상/호흡이상/움직임없음/센서오류).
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
                    // 원래 파랑)도 주황으로 잘못 표시됐다 (작성자: 김하정, 260725 피드백 반영, 심각 #4).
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

                                {/* 알람에는 "누가"(어떤 환자) 겪은 일인지 표시하지 않는다 — 배정된
                                    환자와 실제 감지 대상이 다를 수 있어 특정 환자에게 자동으로
                                    귀속시키면 오히려 잘못된 정보가 된다. 위치(호실/구역)까지만
                                    알린다 (작성자: 김하정, 260726 피드백 반영). */}
                                <span>
                                    <span className={`legend ${statusKey}`} /> {alarm.typeLabel}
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
