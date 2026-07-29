// (작성자: 지기석) 260726 신규 작성(알람관리+과거이력+통계 3개 화면 통합), 이후
// 260726~260729 통계 항목 확장 및 표 정렬 버그 수정
// 기능: 사이드바 "로그 분석" 메뉴("/logs")의 화면 — 서브탭 3개(실시간 알람/이력 조회/
//       통계·분석)로 알람 관련 화면을 전부 모았다. 예전에는 "알람관리"·"과거이력"·
//       "통계"가 각각 별도 메뉴였는데, 전부 알람/이벤트 데이터를 다루는 화면이라는
//       공통 목적이 있어 하나로 통합했다.
// 출력:
//   - 실시간 알람 탭: 지금 발생 중인 알람 목록 표(확인/확인완료/오탐 버튼 포함).
//   - 이력 조회 탭: 발생+해제 이력을 전부 모은 표(기간/키워드/상태로 필터링).
//   - 통계·분석 탭: 시설 현황, 위험 추이 그래프, 호실별/유형별/요일별/시간대별 발생
//     빈도, 이상탐지 위치, 센서 오류 통계, CSV 내보내기.
// 사용 함수/컴포넌트/라이브러리:
//   - react의 useState/useMemo: 탭 전환, 필터 조건, 필터링된 목록 캐싱.
//   - store/useDashboardStore.js: alarms(활성 알람)/eventLog(이력) 구독,
//     resolveAlarm/ackAlarm 액션.
//   - utils/stats.js의 여러 get*Stats 함수: 원본 데이터를 화면에 바로 그릴 수 있는
//     집계 결과로 변환(자세한 설명은 stats.js 파일 헤더 참고).
//   - data/floorsData.js: 알람 유형 이름표/상태 색/침대 코드 등 표시용 상수.
//   - components/stats/TrendBarChart.jsx: 막대그래프 렌더링.
import { useMemo, useState } from "react";
import {
    Search,
    History,
    ShieldAlert,
    HeartPulse,
    MoonStar,
    Radar,
    CheckCircle2,
    XCircle,
    TriangleAlert,
    Eye,
    EyeOff,
    BedDouble,
    Wrench,
    Download,
    Clock3,
    MapPin,
    UserRound,
    PieChart,
    CalendarDays,
    ScanSearch,
} from "lucide-react";

import { useDashboardStore } from "../store/useDashboardStore";
import {
    formatDateTime,
    getFacilityStats,
    getMonitoringStats,
    getEventTrend,
    getRoomFrequency,
    getRoomFrequencyByType,
    getTimeOfDayStats,
    getZoneTypeStats,
    topRiskPatients,
    getSensorErrorStats,
    getEventTypeBreakdown,
    getDayOfWeekStats,
    getAnomalyLocations,
} from "../utils/stats";
import { ALARM_TYPE_TO_STATUS, ALARM_TYPE_LABEL, STATUS_META, RESOLUTION_LABEL, bedCode, ANOMALY_LABEL } from "../data/floorsData";
import TrendBarChart from "../components/stats/TrendBarChart";

const TYPE_ICON = { fall: ShieldAlert, breath: HeartPulse, inactivity: MoonStar, sensor: Radar };

// "이벤트 유형별 발생 비율" 타일에서 쓰는 라벨→아이콘 매핑 — getEventTypeBreakdown이
// typeLabel(사람이 읽는 문구) 기준으로 집계하므로 여기도 라벨을 키로 맞춘다.
const EVENT_TYPE_ICON = {
    [ALARM_TYPE_LABEL.fall]: ShieldAlert,
    [ALARM_TYPE_LABEL.breath]: HeartPulse,
    [ALARM_TYPE_LABEL.inactivity]: MoonStar,
    [ALARM_TYPE_LABEL.sensor]: Radar,
    [ANOMALY_LABEL]: ScanSearch,
};

// 알람 심각도 분류 — 낙상(danger)=Critical, 호흡이상(warning)=Warning,
// 움직임없음/센서오류(inactive/sensor)=Info. 기존 5단계 상태 색상 규칙은 그대로 두고
// 그 위에 심각도 라벨만 추가로 매핑한다.
const SEVERITY_LABEL = { danger: "Critical", warning: "Warning", inactive: "Info", sensor: "Info" };
const SEVERITY_CSS = { danger: "danger", warning: "warning", inactive: "info", sensor: "info" };

// 실시간 알람 서브탭 — 활성 알람 목록 + Critical/Warning/Info 심각도 분류 + 확인(ACK) +
// 처리완료 상태 관리. "지금 활성 알람을 처리"하는 실시간 대응용이라, 사후 조회
// 용도인 이력 조회 서브탭과는 데이터 소스(store.alarms vs store.eventLog)가 다르다.
function AlarmsTab() {
    const alarms = useDashboardStore((s) => s.alarms);
    const resolveAlarm = useDashboardStore((s) => s.resolveAlarm);
    const ackAlarm = useDashboardStore((s) => s.ackAlarm);

    return (
        <>
            {/* 테스트 알람을 직접 발생시키는 버튼은 여기 있었으나, 실제 병원에서는 쓰지 않는
                개발/점검용 기능이라 별도 관리자 페이지(/admin, "테스트 알람" 탭)로 옮겼다
                (작성자: 지기석, 260726 피드백 반영 6번). */}
            <div className="page-title" style={{ marginBottom: 12 }}>
                <p style={{ margin: 0 }}>위치(호실/구역) 상세와 함께 알람을 확인하고, {RESOLUTION_LABEL.confirmed} / 오탐으로 분류합니다.</p>
            </div>

            <div className="stat-tile-row">
                <div className="stat-tile">
                    <span className="stat-tile__label"><TriangleAlert size={14} /> 활성 알람</span>
                    <div className="stat-tile__value">{alarms.length}</div>
                </div>
                <div className="stat-tile">
                    <span className="stat-tile__label"><span className="legend danger" /> 낙상</span>
                    <div className="stat-tile__value">{alarms.filter((a) => a.type === "fall").length}</div>
                </div>
                <div className="stat-tile">
                    <span className="stat-tile__label"><span className="legend warning" /> 호흡 이상</span>
                    <div className="stat-tile__value">{alarms.filter((a) => a.type === "breath").length}</div>
                </div>
                <div className="stat-tile">
                    <span className="stat-tile__label"><span className="legend inactive" /> 움직임 없음</span>
                    <div className="stat-tile__value">{alarms.filter((a) => a.type === "inactivity").length}</div>
                </div>
                <div className="stat-tile">
                    <span className="stat-tile__label"><span className="legend sensor" /> 센서 오류</span>
                    <div className="stat-tile__value">{alarms.filter((a) => a.type === "sensor").length}</div>
                </div>
            </div>

            <div className="panel-section">
                <h3>활성 알람</h3>
                <div className="table-wrap">
                    <table className="data-table">
                        <thead>
                            <tr>
                                <th>발생 시각</th>
                                <th>위치</th>
                                <th>유형</th>
                                <th>심각도</th>
                                <th>확인</th>
                                <th>처리</th>
                            </tr>
                        </thead>
                        <tbody>
                            {alarms.length === 0 && (
                                <tr><td colSpan={6} className="room-empty">활성 알람이 없습니다.</td></tr>
                            )}
                            {alarms.map((a) => {
                                const Icon = TYPE_ICON[a.type] || TriangleAlert;
                                const statusKey = ALARM_TYPE_TO_STATUS[a.type] || "warning";
                                return (
                                    <tr key={a.id}>
                                        <td>{formatDateTime(a.time)}</td>
                                        <td>{a.floorName} {a.roomNo} · {a.zoneLabel}</td>
                                        <td><Icon size={14} /> <span className={`legend ${statusKey}`} /> {a.typeLabel}</td>
                                        <td>
                                            <span className={`badge-tag ${SEVERITY_CSS[statusKey]}`}>
                                                {SEVERITY_LABEL[statusKey]}
                                            </span>
                                        </td>
                                        <td>
                                            {a.acked ? (
                                                <span className="badge-tag success"><Eye size={12} /> 확인됨</span>
                                            ) : (
                                                <button className="toolbar-btn ack-btn" onClick={() => ackAlarm(a.id)}>
                                                    <EyeOff size={13} /> 확인
                                                </button>
                                            )}
                                        </td>
                                        <td>
                                            <div className="patient-actions">
                                                <button
                                                    className="alarm-resolve-btn confirm"
                                                    onClick={() => resolveAlarm(a.id, "confirmed")}
                                                >
                                                    <CheckCircle2 size={14} /> {RESOLUTION_LABEL.confirmed}
                                                </button>
                                                <button
                                                    className="alarm-resolve-btn false"
                                                    onClick={() => resolveAlarm(a.id, "false_alarm")}
                                                >
                                                    <XCircle size={14} /> 오탐
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            </div>
        </>
    );
}

const RESOLUTION_BADGE = { confirmed: "success", false_alarm: "neutral" };

// 이력 조회 서브탭 — 과거 특정 시점의 이벤트 이력을 날짜로 조회한다.
// Monitoring(관제)은 "현재 시점"만 보여주는 것이 목적이라 날짜 선택 패널을 그쪽에서
// 완전히 빼고, "과거를 조회"하는 용도는 여기로 모았다(실시간 알람 서브탭은 활성
// 알람의 실시간 확인/처리가 핵심이라 사후 조회 용도와 목적이 달라 구분함).
function HistoryTab() {
    const eventLog = useDashboardStore((s) => s.eventLog);

    const [historyFilter, setHistoryFilter] = useState("all");
    const [historyKeyword, setHistoryKeyword] = useState("");
    const [dateFrom, setDateFrom] = useState("");
    const [dateTo, setDateTo] = useState("");

    const filteredLog = useMemo(() => {
        let list = eventLog;

        if (historyFilter === "occurred") list = list.filter((e) => e.action === "occurred");
        else if (historyFilter !== "all") list = list.filter((e) => e.action === "resolved" && e.resolution === historyFilter);

        if (dateFrom) {
            const fromTime = new Date(`${dateFrom}T00:00:00`).getTime();
            list = list.filter((e) => new Date(e.time).getTime() >= fromTime);
        }
        if (dateTo) {
            const toTime = new Date(`${dateTo}T23:59:59`).getTime();
            list = list.filter((e) => new Date(e.time).getTime() <= toTime);
        }

        const q = historyKeyword.trim().toLowerCase();
        if (q) {
            list = list.filter((e) => {
                const haystack = `${e.floorName} ${e.roomNo} ${e.zoneLabel} ${e.typeLabel}`.toLowerCase();
                return haystack.includes(q);
            });
        }

        // Event Timeline과 동일하게, 확인/오탐 처리 여부와 무관하게 항상 최신 시각이
        // 먼저 오도록 명시적으로 정렬한다 (작성자: 지기석, 260729 피드백 반영).
        return [...list].sort((a, b) => new Date(b.time).getTime() - new Date(a.time).getTime());
    }, [eventLog, historyFilter, historyKeyword, dateFrom, dateTo]);

    const clearDateRange = () => {
        setDateFrom("");
        setDateTo("");
    };

    return (
        <div className="panel-section">
            <div className="page-title" style={{ marginBottom: 12 }}>
                <h3 style={{ margin: 0 }}><History size={16} /> 이벤트 이력</h3>
                <div className="chip-group">
                    {[
                        ["all", "전체"],
                        ["occurred", "발생"],
                        ["confirmed", RESOLUTION_LABEL.confirmed],
                        ["false_alarm", "오탐"],
                    ].map(([key, label]) => (
                        <button
                            key={key}
                            className={`chip ${historyFilter === key ? "active" : ""}`}
                            onClick={() => setHistoryFilter(key)}
                        >
                            {label}
                        </button>
                    ))}
                </div>
            </div>

            <div className="log-filter-row">
                <div className="date-range-field">
                    <span>기간</span>
                    <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
                    <span>~</span>
                    <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
                    {(dateFrom || dateTo) && (
                        <button className="chip" onClick={clearDateRange}>기간 초기화</button>
                    )}
                </div>

                <div className="search-bar toolbar-search" style={{ width: 320 }}>
                    <Search size={16} />
                    <input
                        placeholder="호실 / 구역 / 이벤트 유형 검색"
                        value={historyKeyword}
                        onChange={(e) => setHistoryKeyword(e.target.value)}
                    />
                </div>
            </div>

            {/* 전체/발생/확인 완료/오탐 필터를 바꿔도 시각/위치/내용/구분 열의 위치와 폭이
                흔들리지 않도록 열 너비를 고정한다 — 기본(auto) 표 레이아웃은 그 순간 화면에
                보이는 글자 길이에 맞춰 열 폭을 다시 계산하기 때문에, 필터를 바꿔 "구분" 열의
                내용(발생/확인 완료/오탐, 글자 수가 서로 다름)이 달라질 때마다 표 전체가 들썩여
                보이는 문제가 있었다 (작성자: 지기석, 260729 피드백 반영). */}
            <div className="table-wrap">
                <table className="data-table history-table">
                    <colgroup>
                        <col style={{ width: "20%" }} />
                        <col style={{ width: "32%" }} />
                        <col style={{ width: "30%" }} />
                        <col style={{ width: "18%" }} />
                    </colgroup>
                    <thead>
                        <tr>
                            <th>시각</th>
                            <th>위치</th>
                            <th>내용</th>
                            <th>구분</th>
                        </tr>
                    </thead>
                    <tbody>
                        {filteredLog.length === 0 && (
                            <tr><td colSpan={4} className="room-empty">이력이 없습니다.</td></tr>
                        )}
                        {filteredLog.slice(0, 150).map((e) => (
                            <tr key={`${e.id}-${e.action}`}>
                                <td>{formatDateTime(e.time)}</td>
                                <td>{e.floorName} {e.roomNo} · {e.zoneLabel}</td>
                                <td>{e.typeLabel}</td>
                                <td>
                                    {e.action === "occurred" ? (
                                        <span className="badge-tag danger">발생</span>
                                    ) : (
                                        <span className={`badge-tag ${RESOLUTION_BADGE[e.resolution] || "success"}`}>
                                            {RESOLUTION_LABEL[e.resolution]}
                                        </span>
                                    )}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </div>
    );
}

function Bar({ value, total, color }) {
    const pct = total > 0 ? Math.round((value / total) * 100) : 0;
    return (
        <div className="stat-bar-track">
            <div className="stat-bar-fill" style={{ width: `${pct}%`, background: color }} />
        </div>
    );
}

const PERIODS = [
    ["day", "일별", 7],
    ["week", "주별", 6],
    ["month", "월별", 6],
];

// 통계·분석 서브탭 — 시설 전체/층별 현황 + 기간별(일/주/월) 위험 발생 추이 + 호실별
// 위험 발생 빈도 + 센서 연결률 + 이벤트 유형별/요일별 통계 + 평균 처리 시간 + 이상탐지
// 발생 현황. (실제 데이터 기반, 하드코딩 없음. 평균 호흡수 관련 지표는 실제 활력징후
// 시계열 로그가 없어 의미 없는 시뮬레이션 수치였기 때문에 제거함 — 작성자: 지기석, 260726 피드백 반영.
// 유형별/요일별 분포, 평균 처리 시간, 이상탐지 현황은 분석을 더 다양하게 활용할 수
// 있게 해달라는 작성자: 지기석, 260726 피드백 반영으로 추가했다.)
function StatsTab() {
    const floors = useDashboardStore((s) => s.hospital.floors);
    const eventLog = useDashboardStore((s) => s.eventLog);
    const alarms = useDashboardStore((s) => s.alarms);
    const connectionStatus = useDashboardStore((s) => s.connectionStatus);
    const stats = getFacilityStats(floors);
    const monitoring = getMonitoringStats(floors, eventLog, connectionStatus);

    const [period, setPeriod] = useState("day");
    const periodCount = PERIODS.find(([key]) => key === period)?.[2] || 7;

    const trend = useMemo(() => getEventTrend(eventLog, period, periodCount), [eventLog, period, periodCount]);
    const roomFrequency = useMemo(() => getRoomFrequency(eventLog, 8), [eventLog]);
    const fallFrequency = useMemo(() => getRoomFrequencyByType(eventLog, "fall", 6), [eventLog]);
    const breathFrequency = useMemo(() => getRoomFrequencyByType(eventLog, "breath", 6), [eventLog]);
    const timeOfDay = useMemo(() => getTimeOfDayStats(eventLog), [eventLog]);
    const dayOfWeek = useMemo(() => getDayOfWeekStats(eventLog), [eventLog]);
    const eventTypeBreakdown = useMemo(() => getEventTypeBreakdown(eventLog), [eventLog]);
    const zoneTypeStats = useMemo(() => getZoneTypeStats(eventLog), [eventLog]);
    const topPatients = useMemo(() => topRiskPatients(floors, 5), [floors]);
    const sensorErrorStats = useMemo(() => getSensorErrorStats(floors, 8), [floors]);
    const anomalyLocations = useMemo(() => getAnomalyLocations(eventLog, 8), [eventLog]);

    const resolvedConfirmed = eventLog.filter((e) => e.action === "resolved" && e.resolution === "confirmed").length;
    const resolvedFalse = eventLog.filter((e) => e.action === "resolved" && e.resolution === "false_alarm").length;
    const totalResolved = resolvedConfirmed + resolvedFalse;
    const unackedCount = alarms.filter((a) => !a.acked).length;

    const maxRoomFreq = Math.max(1, ...roomFrequency.map((r) => r.count));
    const maxFallFreq = Math.max(1, ...fallFrequency.map((r) => r.count));
    const maxBreathFreq = Math.max(1, ...breathFrequency.map((r) => r.count));
    const maxZoneType = Math.max(1, ...zoneTypeStats.map((z) => z.count));
    const maxSensorError = Math.max(1, ...sensorErrorStats.rows.map((r) => r.count));
    const maxAnomaly = Math.max(1, ...anomalyLocations.map((r) => r.count));

    // 현재 시설 전체 병실/구역/환자 현황을 CSV로 내보낸다.
    const downloadReport = () => {
        const rows = [["층", "호실/구역", "유형", "병상", "환자 코드", "상태", "누적낙상", "누적호흡이상"]];
        for (const floor of floors) {
            for (const room of floor.rooms) {
                if (room.type === "patient" && room.beds.length > 0) {
                    for (const bed of room.beds) {
                        rows.push([
                            floor.name,
                            room.roomNo,
                            room.type,
                            bed.label,
                            bed.patient ? bedCode(floor.id, room.roomNo, bed.label) : "공석",
                            room.status.room,
                            bed.patient?.fallCount || 0,
                            bed.patient?.breathCount || 0,
                        ]);
                    }
                } else {
                    rows.push([floor.name, room.roomNo, room.type, "-", "-", room.status.room, "-", "-"]);
                }
            }
        }
        const csv = rows.map((row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(",")).join("\n");
        const blob = new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `현황리포트_${new Date().toISOString().slice(0, 10)}.csv`;
        a.click();
        URL.revokeObjectURL(url);
    };

    return (
        <>
            <div className="page-title" style={{ marginBottom: 12 }}>
                <p style={{ margin: 0 }}>현재 시설 데이터 기준 실시간 집계입니다.</p>

                <button className="toolbar-btn danger" onClick={downloadReport}>
                    <Download size={18} />
                    Report
                </button>
            </div>

            <div className="stat-tile-row">
                <div className="stat-tile">
                    <span className="stat-tile__label"><BedDouble size={14} /> 총 병실</span>
                    <div className="stat-tile__value">{stats.totalPatientRooms}</div>
                </div>
                <div className="stat-tile">
                    <span className="stat-tile__label"><HeartPulse size={14} /> 입원 환자</span>
                    <div className="stat-tile__value">{stats.totalPatients}</div>
                </div>
                <div className="stat-tile">
                    <span className="stat-tile__label"><Radar size={14} /> 총 센서</span>
                    <div className="stat-tile__value">{stats.sensorTotal}</div>
                </div>
                <div className="stat-tile">
                    <span className="stat-tile__label"><TriangleAlert size={14} /> 전체 구역</span>
                    <div className="stat-tile__value">{stats.totalRooms}</div>
                </div>
                <div className="stat-tile">
                    <span className="stat-tile__label"><Radar size={14} /> 센서 연결률</span>
                    <div className="stat-tile__value">{monitoring.sensorConnectionRate.toFixed(0)}%</div>
                </div>
                <div className="stat-tile">
                    <span className="stat-tile__label"><EyeOff size={14} /> 미확인 알람</span>
                    <div className="stat-tile__value">{unackedCount}</div>
                </div>
            </div>

            <div className="panel-section">
                <div className="page-title" style={{ marginBottom: 12 }}>
                    <h3 style={{ margin: 0 }}>기간별 위험 발생 추이</h3>
                    <div className="chip-group">
                        {PERIODS.map(([key, label]) => (
                            <button
                                key={key}
                                className={`chip ${period === key ? "active" : ""}`}
                                onClick={() => setPeriod(key)}
                            >
                                {label}
                            </button>
                        ))}
                    </div>
                </div>
                <TrendBarChart data={trend} unit="건" color="var(--primary)" />
            </div>

            <div className="panel-section">
                <h3><PieChart size={16} /> 이벤트 유형별 발생 비율</h3>
                <p className="settings-tab-desc">
                    낙상/호흡이상/움직임없음/센서오류와, 공석에서 감지돼 "{ANOMALY_LABEL}"로 표시된
                    이벤트까지 5가지 유형 전부를 항상 함께 보여줍니다(아직 한 번도 발생하지 않은
                    유형은 0건으로 표시).
                </p>
                <div className="stat-tile-row">
                    {eventTypeBreakdown.map((t) => {
                        const Icon = EVENT_TYPE_ICON[t.label] || TriangleAlert;
                        return (
                            <div className="stat-tile" key={t.label}>
                                <span className="stat-tile__label"><Icon size={14} /> {t.label}</span>
                                <div className="stat-tile__value">{t.count}</div>
                            </div>
                        );
                    })}
                </div>
            </div>

            <div className="panel-section">
                <h3><Clock3 size={16} /> 시간대별 발생 분포</h3>
                <p className="settings-tab-desc">
                    하루 중 어느 시간대에 위험 이벤트가 몰리는지 확인합니다(야간 근무 배치 참고용).
                </p>
                <TrendBarChart
                    data={timeOfDay.map((slot) => ({ label: slot.label, value: slot.total }))}
                    unit="건"
                    color="var(--room-danger)"
                />
                {timeOfDay.some((slot) => slot.total > 0) && (
                    <div className="time-slot-summary">
                        {timeOfDay.map((slot) => (
                            <div
                                className="time-slot-summary__row"
                                key={slot.key}
                                style={{ gridTemplateColumns: `150px repeat(${eventTypeBreakdown.length}, 1fr)` }}
                            >
                                <span className="time-slot-summary__label">{slot.label}</span>
                                {eventTypeBreakdown.map((t) => (
                                    <span className="time-slot-summary__stat" key={t.label}>
                                        {t.label} {slot.counts[t.label] || 0}
                                    </span>
                                ))}
                            </div>
                        ))}
                    </div>
                )}
            </div>

            <div className="panel-section">
                <h3><CalendarDays size={16} /> 요일별 발생 분포</h3>
                <p className="settings-tab-desc">
                    시간대별 분포와 다른 축으로, 특정 요일에 이벤트가 몰리는 패턴이 있는지 확인합니다.
                </p>
                <TrendBarChart
                    data={dayOfWeek.map((d) => ({ label: d.label, value: d.count }))}
                    unit="건"
                    color="var(--room-warning)"
                />
            </div>

            <div className="panel-section">
                <h3>호실별 위험 발생 빈도 TOP {roomFrequency.length}</h3>
                {roomFrequency.length === 0 ? (
                    <div className="room-empty">아직 발생한 이벤트가 없습니다.</div>
                ) : (
                    roomFrequency.map((r) => (
                        <div className="stat-bar-row" key={r.key}>
                            <span className="stat-bar-label">
                                {r.floorName} {r.roomNo} {r.count}건
                            </span>
                            <Bar value={r.count} total={maxRoomFreq} color="var(--room-warning)" />
                        </div>
                    ))
                )}
            </div>

            <div className="panel-section">
                <h3><ShieldAlert size={16} /> 낙상 다발 구역 TOP {fallFrequency.length}</h3>
                {fallFrequency.length === 0 ? (
                    <div className="room-empty">아직 발생한 낙상 이벤트가 없습니다.</div>
                ) : (
                    fallFrequency.map((r) => (
                        <div className="stat-bar-row" key={r.key}>
                            <span className="stat-bar-label">
                                {r.floorName} {r.roomNo} {r.count}건
                            </span>
                            <Bar value={r.count} total={maxFallFreq} color="var(--room-danger)" />
                        </div>
                    ))
                )}
            </div>

            <div className="panel-section">
                <h3><HeartPulse size={16} /> 호흡이상 다발 구역 TOP {breathFrequency.length}</h3>
                {breathFrequency.length === 0 ? (
                    <div className="room-empty">아직 발생한 호흡이상 이벤트가 없습니다.</div>
                ) : (
                    breathFrequency.map((r) => (
                        <div className="stat-bar-row" key={r.key}>
                            <span className="stat-bar-label">
                                {r.floorName} {r.roomNo} {r.count}건
                            </span>
                            <Bar value={r.count} total={maxBreathFreq} color="var(--room-warning)" />
                        </div>
                    ))
                )}
            </div>

            <div className="panel-section">
                <h3><MapPin size={16} /> 구역 유형별 발생 비교</h3>
                <p className="settings-tab-desc">
                    개별 호실 순위 대신 병실/화장실/복도 등 구역 유형 단위로 묶어, 특정 유형에
                    이벤트가 몰리는 패턴이 있는지 확인합니다.
                </p>
                {zoneTypeStats.length === 0 ? (
                    <div className="room-empty">아직 발생한 이벤트가 없습니다.</div>
                ) : (
                    zoneTypeStats.map((z) => (
                        <div className="stat-bar-row" key={z.type}>
                            <span className="stat-bar-label">{z.label} {z.count}건</span>
                            <Bar value={z.count} total={maxZoneType} color="var(--primary)" />
                        </div>
                    ))
                )}
            </div>

            <div className="panel-section">
                <h3>상태 분포 (전체 {stats.totalRooms}개 구역)</h3>
                {["normal", "inactive", "warning", "danger", "sensor", "unmonitored"].map((key) => (
                    <div className="stat-bar-row" key={key}>
                        <span className="stat-bar-label">
                            <span className={`legend ${key}`} /> {STATUS_META[key].label} {stats.counts[key]}
                        </span>
                        <Bar value={stats.counts[key]} total={stats.totalRooms} color={STATUS_META[key].color} />
                    </div>
                ))}
            </div>

            <div className="panel-section">
                <h3>알람 처리 통계 (누적 {totalResolved}건)</h3>
                <p className="settings-tab-desc">
                    처리는 "{RESOLUTION_LABEL.confirmed}"와 "오탐" 2가지로만 분류합니다. (센서 이상 확인은 별도 처리 항목에서 제외되었습니다.)
                </p>
                <div className="stat-bar-row">
                    <span className="stat-bar-label">
                        <CheckCircle2 size={13} /> {RESOLUTION_LABEL.confirmed} {resolvedConfirmed}
                    </span>
                    <Bar value={resolvedConfirmed} total={totalResolved} color="var(--success)" />
                </div>
                <div className="stat-bar-row">
                    <span className="stat-bar-label">
                        <XCircle size={13} /> 오탐(거짓 알람) {resolvedFalse}
                    </span>
                    <Bar value={resolvedFalse} total={totalResolved} color="var(--text-secondary)" />
                </div>
            </div>

            <div className="panel-section">
                <h3>센서 점검 필요 구역 — 오탐 누적 기준 (전체 {sensorErrorStats.total}건)</h3>
                <p className="settings-tab-desc">
                    오탐으로 처리될 때마다 해당 구역에 누적됩니다. 특정 구역의 누적 건수가 유독 높다면
                    레이더 센서 자체의 오작동을 의심하고 점검이 필요합니다.
                </p>
                {sensorErrorStats.rows.length === 0 ? (
                    <div className="room-empty">아직 오탐으로 처리된 이력이 없습니다.</div>
                ) : (
                    sensorErrorStats.rows.map((r) => (
                        <div className="stat-bar-row" key={r.key}>
                            <span className="stat-bar-label">
                                <Wrench size={13} /> {r.floorName} {r.roomNo} · {r.zoneLabel} {r.count}건
                            </span>
                            <Bar value={r.count} total={maxSensorError} color="var(--room-sensor)" />
                        </div>
                    ))
                )}
            </div>

            <div className="panel-section">
                <h3><ScanSearch size={16} /> {ANOMALY_LABEL} 발생 현황 — 공석 침대 기준</h3>
                <p className="settings-tab-desc">
                    환자가 배정되지 않은 침대에서 감지된 이벤트만 모은 목록입니다. 특정 구역에서
                    반복된다면 센서 오작동이나 미승인 출입 가능성을 점검해야 합니다.
                </p>
                {anomalyLocations.length === 0 ? (
                    <div className="room-empty">아직 발생한 이상탐지 이력이 없습니다.</div>
                ) : (
                    anomalyLocations.map((r) => (
                        <div className="stat-bar-row" key={r.key}>
                            <span className="stat-bar-label">
                                <ScanSearch size={13} /> {r.floorName} {r.roomNo} · {r.zoneLabel} {r.count}건
                            </span>
                            <Bar value={r.count} total={maxAnomaly} color="var(--danger)" />
                        </div>
                    ))
                )}
            </div>

            <div className="panel-section">
                <h3><UserRound size={16} /> 환자별 고위험군 요약 TOP {topPatients.length}</h3>
                <p className="settings-tab-desc">
                    누적 낙상×2 + 호흡이상 점수가 높은 환자 순입니다(호실별 관리 화면과 동일한 기준).
                </p>
                {topPatients.length === 0 ? (
                    <div className="room-empty">아직 누적된 낙상/호흡이상 이력이 없습니다.</div>
                ) : (
                    <div className="table-wrap">
                        <table className="data-table">
                            <thead>
                                <tr>
                                    <th>환자</th>
                                    <th>위치</th>
                                    <th><span className="legend danger" /> 누적 낙상</th>
                                    <th><span className="legend warning" /> 누적 호흡이상</th>
                                </tr>
                            </thead>
                            <tbody>
                                {topPatients.map((p) => (
                                    <tr key={`${p.roomId}-${p.bed.id}`}>
                                        <td>{bedCode(p.floorId, p.roomNo, p.bed.label)} ({p.patient.age}세)</td>
                                        <td>{p.floorName} {p.roomNo} · {p.bed.label}</td>
                                        <td>{p.patient.fallCount || 0}</td>
                                        <td>{p.patient.breathCount || 0}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>

            <div className="panel-section">
                <h3>층별 현황</h3>
                <div className="table-wrap">
                    <table className="data-table">
                        <thead>
                            <tr>
                                <th>층</th>
                                <th>구역 수</th>
                                <th>병실 수</th>
                                <th>센서 수</th>
                                <th><span className="legend normal" /> 정상</th>
                                <th><span className="legend inactive" /> 움직임 없음</th>
                                <th><span className="legend warning" /> 호흡 이상</th>
                                <th><span className="legend danger" /> 낙상</th>
                                <th><span className="legend sensor" /> 센서 오류</th>
                                <th><span className="legend unmonitored" /> 센서 없음</th>
                            </tr>
                        </thead>
                        <tbody>
                            {floors.map((floor) => {
                                const s = getFacilityStats([floor]);
                                return (
                                    <tr key={floor.id}>
                                        <td>{floor.name}</td>
                                        <td>{s.totalRooms}</td>
                                        <td>{s.totalPatientRooms}</td>
                                        <td>{s.sensorTotal}</td>
                                        <td>{s.counts.normal}</td>
                                        <td>{s.counts.inactive}</td>
                                        <td>{s.counts.warning}</td>
                                        <td>{s.counts.danger}</td>
                                        <td>{s.counts.sensor}</td>
                                        <td>{s.counts.unmonitored}</td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            </div>
        </>
    );
}

const SUBTABS = [
    ["alarms", "실시간 알람"],
    ["history", "이력 조회"],
    ["stats", "통계·분석"],
];

// 로그 분석 화면 — 실시간 알람(활성 알람 확인/처리) + 이력 조회(날짜별 과거 이력) +
// 통계·분석(집계/추이/리포트 다운로드)을 서브탭 하나로 통합했다. 예전에는 "알람 관리"
// "과거 이력" "통계"가 각각 별도 사이드바 메뉴였지만, 셋 다 "알람/이벤트 데이터를 다루는
// 화면"이라는 목적이 같아 사이드바 항목 수를 줄이고 하나로 모았다 (작성자: 지기석, 260726 피드백 반영).
function LogAnalysis() {
    const [tab, setTab] = useState("alarms");

    return (
        <div className="page-wrap">
            <div className="page-title">
                <div>
                    <h1>로그 분석</h1>
                    <p>실시간 알람 확인/처리, 과거 이력 조회, 통계·분석을 한 화면에서 다룹니다.</p>
                </div>
            </div>

            <div className="chip-group log-subtabs">
                {SUBTABS.map(([key, label]) => (
                    <button
                        key={key}
                        className={`chip ${tab === key ? "active" : ""}`}
                        onClick={() => setTab(key)}
                    >
                        {label}
                    </button>
                ))}
            </div>

            {tab === "alarms" && <AlarmsTab />}
            {tab === "history" && <HistoryTab />}
            {tab === "stats" && <StatsTab />}
        </div>
    );
}

export default LogAnalysis;
