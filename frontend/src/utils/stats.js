// (작성자: 지기석) 260713 최초 작성, 260726 통계 항목 대폭 확장(이벤트 유형별/요일별/
// 이상탐지 위치별 집계 추가)
// 기능: store에 쌓인 원본 데이터(병실 목록/이벤트 이력 eventLog)를 화면에 바로 보여줄
//       수 있는 "집계된 통계"로 가공하는 함수 모음. 컴포넌트는 이 함수들을 호출해서
//       나온 결과만 그대로 그린다 — 집계 로직 자체는 화면 코드에 섞여있지 않다.
// 출력: 화면 출력은 없다 — 각 함수가 반환하는 배열/객체(예: getEventTypeBreakdown은
//       [{label:"낙상 감지", count:3}, ...])를 pages/LogAnalysis.jsx, pages/RoomsManager.jsx,
//       components/dashboard/MonitoringKpiPanel.jsx 등이 받아서 표/그래프/카드로 그린다.
// 사용 함수/라이브러리:
//   - 순수 자바스크립트 배열 메서드(map/filter/reduce/sort)와 Map/Set만 사용(외부
//     통계 라이브러리 없음).
//   - Date/toLocaleString/toLocaleDateString/toLocaleTimeString: 이벤트의 ISO 시각
//     문자열(예: triggerAlarm이 만드는 new Date().toISOString())을 "2026. 7. 29.
//     23시 27분" 같은 한국어 형식으로 변환(formatTime/formatDateTime), 또는 요일/시간대
//     버킷으로 나누는 데 사용.
//   - data/floorsData.js의 ROOM_TYPES/ALARM_TYPE_LABEL/ANOMALY_LABEL: 구역 유형·알람
//     유형 이름표를 이 파일에서 다시 만들지 않고 그대로 재사용.
import { ROOM_TYPES, ALARM_TYPE_LABEL, ANOMALY_LABEL } from "../data/floorsData";

// 알람으로 뜰 수 있는 모든 표시 라벨(낙상 감지/호흡 이상/움직임 없음/센서 오류/이상탐지) —
// getEventTypeBreakdown과 getTimeOfDayStats가 "발생한 적 없는 유형도 0건으로 항상 함께
// 보여준다"는 규칙을 공유하기 위한 단일 목록이다. 알람 유형이 늘어나도 이 한 곳만
// 늘리면 두 통계에 자동으로 반영된다.
const EVENT_TYPE_LABELS = [...Object.values(ALARM_TYPE_LABEL), ANOMALY_LABEL];

// hospital.floors 전체를 순회하며 {floor, room} 평탄화 배열로
export function flattenRooms(floors) {
    const out = [];
    for (const floor of floors) {
        for (const room of floor.rooms) {
            out.push({ floor, room });
        }
    }
    return out;
}

// 배정된 환자만 평탄화 — {floorId, floorName, roomId, roomNo, bed, patient}
export function flattenPatients(floors) {
    const out = [];
    for (const floor of floors) {
        for (const room of floor.rooms) {
            if (room.type !== "patient") continue;
            for (const bed of room.beds || []) {
                if (bed.patient) {
                    out.push({
                        floorId: floor.id,
                        floorName: floor.name,
                        roomId: room.id,
                        roomNo: room.roomNo,
                        bed,
                        patient: bed.patient,
                    });
                }
            }
        }
    }
    return out;
}

// 낙상 + 호흡이상 누적 횟수가 높은 환자 순으로 정렬 (고위험 환자 상위 노출)
export function topRiskPatients(floors, limit = 10) {
    return flattenPatients(floors)
        .filter((p) => (p.patient.fallCount || 0) + (p.patient.breathCount || 0) > 0)
        .sort((a, b) => {
            const scoreA = (a.patient.fallCount || 0) * 2 + (a.patient.breathCount || 0);
            const scoreB = (b.patient.fallCount || 0) * 2 + (b.patient.breathCount || 0);
            return scoreB - scoreA;
        })
        .slice(0, limit);
}

// 담당자가 "고위험 병실"로 직접 지정한 병실만 모아, 그 안의 환자 누적 낙상×2+호흡이상
// 합산 점수가 높은 순으로 정렬한다(topRiskPatients와 동일한 점수 기준을 병실 단위로
// 합산 — 작성자: 지기석, 260726 피드백 반영).
export function topHighRiskRooms(floors, limit = 10) {
    return flattenRooms(floors)
        .filter(({ room }) => room.type === "patient" && room.isHighRiskRoom)
        .map(({ floor, room }) => {
            const score = (room.beds || []).reduce((sum, bed) => {
                if (!bed.patient) return sum;
                return sum + (bed.patient.fallCount || 0) * 2 + (bed.patient.breathCount || 0);
            }, 0);
            const occupied = (room.beds || []).filter((b) => b.patient).length;
            return { floorId: floor.id, floorName: floor.name, roomId: room.id, roomNo: room.roomNo, bedCount: room.beds?.length || 0, occupied, score };
        })
        .sort((a, b) => b.score - a.score)
        .slice(0, limit);
}

export function getFacilityStats(floors) {
    const all = flattenRooms(floors);
    const patientRooms = all.filter(({ room }) => room.type === "patient");
    // "센서 없음"(unmonitored)은 개별 존(zone) status가 아니라 room.status.room에만
    // 수동으로 지정되는 값이라, worstStatus(room.zones)로 재계산하면 절대 잡히지 않는다
    // — room.status.room을 그대로 쓴다. triggerAlarm/resolveAlarm이 알람 발생/해제 때마다
    // room.status.room = worstStatus(zones)로 계속 동기화해주므로, 수동으로 "센서 없음"을
    // 지정하지 않은 이상 두 값은 항상 같다 (작성자: 지기석, 260725 피드백 반영).
    const counts = { normal: 0, inactive: 0, sensor: 0, warning: 0, danger: 0, unmonitored: 0 };
    let sensorTotal = 0;
    let totalBeds = 0;
    let occupiedBeds = 0;
    for (const { room } of all) {
        const status = room.status.room;
        counts[status] += 1;
        sensorTotal += room.sensors?.length || 0;
        if (room.type === "patient") {
            totalBeds += room.beds?.length || 0;
            occupiedBeds += room.beds?.filter((b) => b.patient).length || 0;
        }
    }
    return {
        totalRooms: all.length,
        totalPatientRooms: patientRooms.length,
        totalBeds,
        totalPatients: occupiedBeds,
        counts,
        sensorTotal,
        activeAlarmRoomCount: counts.inactive + counts.sensor + counts.warning + counts.danger,
    };
}

function isSameDay(iso, reference) {
    const d = new Date(iso);
    return (
        d.getFullYear() === reference.getFullYear() &&
        d.getMonth() === reference.getMonth() &&
        d.getDate() === reference.getDate()
    );
}

// "모니터링" 탭 전용 집계 — 대시보드(층별 배치도)와는 별개로, 시스템 전체의
// 관제 지표(관제 중 환자 수/센서 연결률/오늘 위험 발생 건수)를 계산한다.
export function getMonitoringStats(floors, eventLog, connectionStatus) {
    let monitoredPatients = 0;
    let totalZones = 0;
    let sensorErrorZones = 0;

    for (const floor of floors) {
        for (const room of floor.rooms) {
            // "센서 없음"으로 지정한 방은 실제로 센서가 없다는 뜻이므로, 관제 지표(관제 중
            // 환자 수/센서 연결률)에도 집계하지 않는다 — 안 그러면 실제보다
            // 관제되는 환자 수가 부풀려 보인다 (작성자: 지기석, 260725 피드백 반영, 심각 #3).
            if (room.status.room === "unmonitored") continue;

            const zones = room.zones || [];
            totalZones += zones.length;
            sensorErrorZones += zones.filter((z) => z.status === "sensor").length;

            if (room.type !== "patient") continue;
            for (const bed of room.beds || []) {
                if (bed.patient) monitoredPatients += 1;
            }
        }
    }

    // 센서 연결률: 서버 연결이 끊기면 전체 센서가 오프라인으로 간주되고,
    // 연결된 상태에서는 "센서 오류(sensor)" 상태인 존을 제외한 비율로 계산한다.
    const sensorConnectionRate =
        totalZones === 0
            ? 0
            : connectionStatus === "connected"
              ? ((totalZones - sensorErrorZones) / totalZones) * 100
              : 0;

    // "오늘 위험 발생 건수"는 오늘 발생한 전체 이벤트(낙상/호흡이상/움직임없음/센서오류) 건수다.
    const now = new Date();
    const todayOccurred = eventLog.filter((e) => e.action === "occurred" && isSameDay(e.time, now));
    const todayAlertCount = todayOccurred.length;

    return {
        monitoredPatients,
        sensorConnectionRate,
        todayAlertCount,
    };
}

function bucketKeyAndLabel(date, period) {
    if (period === "week") {
        const d = new Date(date);
        const dow = (d.getDay() + 6) % 7; // 월요일=0
        d.setDate(d.getDate() - dow);
        return {
            key: d.toISOString().slice(0, 10),
            label: `${d.toLocaleDateString("ko-KR", { month: "numeric", day: "numeric" })}주`,
        };
    }
    if (period === "month") {
        return {
            key: `${date.getFullYear()}-${date.getMonth()}`,
            label: date.toLocaleDateString("ko-KR", { year: "2-digit", month: "short" }),
        };
    }
    return {
        key: date.toISOString().slice(0, 10),
        label: date.toLocaleDateString("ko-KR", { month: "numeric", day: "numeric" }),
    };
}

// 일/주/월 단위 위험(알람) 발생 추이 — eventLog의 "occurred" 액션을 기간 버킷으로 집계한다.
export function getEventTrend(eventLog, period = "day", count = 7) {
    const now = new Date();
    const buckets = [];
    for (let i = count - 1; i >= 0; i--) {
        const d = new Date(now);
        if (period === "day") d.setDate(d.getDate() - i);
        else if (period === "week") d.setDate(d.getDate() - i * 7);
        else d.setMonth(d.getMonth() - i);
        buckets.push(bucketKeyAndLabel(d, period));
    }

    const counts = new Map(buckets.map((b) => [b.key, 0]));
    for (const e of eventLog) {
        if (e.action !== "occurred") continue;
        const { key } = bucketKeyAndLabel(new Date(e.time), period);
        if (counts.has(key)) counts.set(key, counts.get(key) + 1);
    }

    return buckets.map((b) => ({ label: b.label, value: counts.get(b.key) || 0 }));
}

// 호실 단위로 이벤트를 묶어 많이 발생한 순으로 정렬하는 공용 집계 로직 —
// getRoomFrequency(전체 유형 합산)과 getRoomFrequencyByType(유형별로 따로) 둘 다 이걸 쓴다.
function aggregateRoomFrequency(events, limit) {
    const map = new Map();
    for (const e of events) {
        const key = `${e.floorId}::${e.roomId}`;
        if (!map.has(key)) {
            map.set(key, {
                key,
                floorName: e.floorName,
                roomNo: e.roomNo,
                roomType: e.roomType,
                count: 0,
            });
        }
        map.get(key).count += 1;
    }
    return [...map.values()].sort((a, b) => b.count - a.count).slice(0, limit);
}

// 호실별 위험 발생 빈도(전체 유형 합산) — eventLog의 "occurred" 이벤트를 호실 단위로 묶어 많이 발생한 순으로 정렬한다.
export function getRoomFrequency(eventLog, limit = 8) {
    return aggregateRoomFrequency(eventLog.filter((e) => e.action === "occurred"), limit);
}

// 특정 이벤트 유형(낙상=fall, 호흡이상=breath 등)만 따로 골라 호실별 발생 빈도를 집계한다.
// "낙상은 유독 어디서 많이 발생하나", "호흡이상은 유독 어디서 많이 발생하나"를
// 따로 확인하기 위함 — getRoomFrequency(전체 합산)만으로는 유형별 원인 파악이 어렵다.
export function getRoomFrequencyByType(eventLog, type, limit = 8) {
    return aggregateRoomFrequency(
        eventLog.filter((e) => e.action === "occurred" && e.type === type),
        limit,
    );
}

// 하루를 4개 시간대(심야 0-6시/오전 6-12시/오후 12-18시/저녁 18-24시)로 나눠 각 시간대에
// 유형별(낙상/호흡이상/움직임없음/센서오류/이상탐지) 이벤트가 몇 건 발생했는지 집계한다 —
// "야간에 특히 낙상이 몰린다" 같은 패턴을 하루 중 시각 기준으로 보여준다(일/주/월 추이는
// "언제 날짜"인지만 보여줘서 겹치지 않음). 예전에는 낙상/호흡이상 두 유형만 세었는데,
// 움직임없음/센서오류/이상탐지도 시간대별로 몇 건인지 보고 싶다는 작성자: 지기석, 260726 피드백 반영에
// 따라 5가지 유형을 전부 counts에 담는다(발생한 적 없는 유형은 0으로 채워짐).
const TIME_SLOTS = [
    { key: "dawn", label: "심야 (0-6시)", from: 0, to: 6 },
    { key: "morning", label: "오전 (6-12시)", from: 6, to: 12 },
    { key: "afternoon", label: "오후 (12-18시)", from: 12, to: 18 },
    { key: "evening", label: "저녁 (18-24시)", from: 18, to: 24 },
];

export function getTimeOfDayStats(eventLog) {
    const buckets = TIME_SLOTS.map((slot) => ({
        ...slot,
        total: 0,
        counts: Object.fromEntries(EVENT_TYPE_LABELS.map((label) => [label, 0])),
    }));
    for (const e of eventLog) {
        if (e.action !== "occurred") continue;
        const hour = new Date(e.time).getHours();
        const bucket = buckets.find((b) => hour >= b.from && hour < b.to);
        if (!bucket) continue;
        bucket.total += 1;
        bucket.counts[e.typeLabel] = (bucket.counts[e.typeLabel] || 0) + 1;
    }
    return buckets;
}

// 구역 유형(병실/공용화장실/복도/공용공간/처치실/대기실)별 이벤트 발생 건수 —
// "화장실에서 낙상이 압도적으로 많다" 같은 패턴은 개별 호실 순위보다 유형별 집계에서
// 더 잘 드러난다.
export function getZoneTypeStats(eventLog) {
    const counts = new Map();
    for (const e of eventLog) {
        if (e.action !== "occurred") continue;
        const type = e.roomType || "patient";
        counts.set(type, (counts.get(type) || 0) + 1);
    }
    return [...counts.entries()]
        .map(([type, count]) => ({ type, label: ROOM_TYPES[type]?.label || type, count }))
        .sort((a, b) => b.count - a.count);
}

// 이벤트 유형별(낙상/호흡이상/움직임없음/센서오류/이상탐지) 발생 건수 — typeLabel
// 기준으로 집계하므로, 공석 침대에서 발생해 "이상탐지"로 표시되는 이벤트도 낙상/호흡이상
// 등과 뒤섞이지 않고 별도 항목으로 자연스럽게 잡힌다 (작성자: 지기석, 260726 피드백 반영). 아직 한 번도
// 발생하지 않은 유형(예: 센서 오류)도 0건으로 항상 함께 보여준다 — 그래야 "그 유형은
// 아직 하나도 없다"는 것 자체가 하나의 정보로 눈에 들어온다(작성자: 지기석, 260726 피드백 반영: 모든
// 통계치를 다 볼 수 있어야 한다는 요청). 항상 같은 순서로 나열해 여러 번 봐도 같은
// 위치에서 같은 유형을 찾을 수 있게 한다.
export function getEventTypeBreakdown(eventLog) {
    const counts = new Map(EVENT_TYPE_LABELS.map((label) => [label, 0]));
    for (const e of eventLog) {
        if (e.action !== "occurred") continue;
        counts.set(e.typeLabel, (counts.get(e.typeLabel) || 0) + 1);
    }
    return EVENT_TYPE_LABELS.map((label) => ({ label, count: counts.get(label) || 0 }));
}

const WEEKDAY_LABELS = ["일", "월", "화", "수", "목", "금", "토"];

// 요일별 발생 분포 — 시간대별(getTimeOfDayStats, 하루 중 몇 시)과는 다른 축으로,
// 특정 요일에 이벤트가 몰리는 패턴(주말 인력 배치 참고용 등)이 있는지 확인한다.
export function getDayOfWeekStats(eventLog) {
    const counts = WEEKDAY_LABELS.map((label) => ({ label, count: 0 }));
    for (const e of eventLog) {
        if (e.action !== "occurred") continue;
        counts[new Date(e.time).getDay()].count += 1;
    }
    return counts;
}

// 공석 침대에서 발생해 "이상탐지"로 표시된 이벤트만 모아 위치별로 집계한다 — 특정 구역에서
// 반복된다면 센서 오작동이나 미승인 출입 가능성을 점검해야 한다는 신호다 (작성자: 지기석, 260726 피드백 반영,
// "이상탐지" 원칙 도입과 함께 추가된 전용 분석 항목).
export function getAnomalyLocations(eventLog, limit = 8) {
    const counts = new Map();
    for (const e of eventLog) {
        if (e.action !== "occurred" || e.typeLabel !== ANOMALY_LABEL) continue;
        const key = `${e.floorId}::${e.roomId}::${e.zoneId}`;
        const row = counts.get(key) || { key, floorName: e.floorName, roomNo: e.roomNo, zoneLabel: e.zoneLabel, count: 0 };
        row.count += 1;
        counts.set(key, row);
    }
    return [...counts.values()].sort((a, b) => b.count - a.count).slice(0, limit);
}

// 오탐(false_alarm) 처리 시 해당 구역(zone)에 누적되는 "센서 오류 의심 횟수"를 집계한다.
// 특정 구역에서 오탐이 반복된다는 것은 그 레이더 센서 장비 자체의 오작동 가능성이 높다는
// 뜻이므로, 알람을 개별적으로 몇 번 "오탐 처리"했는지와는 별개로 구역 단위 누적치를 보여줘
// 유지보수 우선순위를 판단할 수 있게 한다.
export function getSensorErrorStats(floors, limit = 8) {
    let total = 0;
    const rows = [];
    for (const floor of floors) {
        for (const room of floor.rooms) {
            for (const zone of room.zones || []) {
                const count = zone.sensorErrorCount || 0;
                if (count <= 0) continue;
                total += count;
                rows.push({
                    key: zone.id,
                    floorName: floor.name,
                    roomNo: room.roomNo,
                    roomType: room.type,
                    zoneLabel: zone.label,
                    count,
                });
            }
        }
    }
    rows.sort((a, b) => b.count - a.count);
    return { total, rows: rows.slice(0, limit) };
}

export function formatTime(iso) {
    return new Date(iso).toLocaleTimeString("ko-KR", { hour12: false });
}

export function formatDateTime(iso) {
    return new Date(iso).toLocaleString("ko-KR", { hour12: false });
}
