// (작성자: 김하정 · 지기석 공동) 260713 최초 작성, 이후 지속 확장
// 기능: 이 앱 전체가 공유하는 "데이터 모델" 정의 파일 — 병실 종류, 구역(zone) 종류,
//       5색 상태 규칙, 알람 종류, 환자/침대 자료구조와 이를 다루는 헬퍼 함수들을
//       한 곳에 모아둔다. 여기 있는 함수를 store(useDashboardStore.js)와 거의 모든
//       화면 컴포넌트가 가져다 쓴다.
// 출력: 이 파일 자체는 화면을 그리지 않는다 — 상수(ROOM_TYPES, STATUS_META 등)와
//       함수(bedCode, resolveAlarmTypeLabel, buildSeedRooms 등)를 내보내는 "도구 상자".
// 담당 구분(기능을 반으로 나눠 작업):
//   - 김하정 담당: 알람/상태 판정 로직 — STATUS_META, ALARM_TYPE_TO_STATUS,
//     ALARM_TYPE_LABEL, isPatientVitalAlarmType, ANOMALY_LABEL, resolveAlarmTypeLabel,
//     worstStatus, RESOLUTION_LABEL — 전부 "지금 이 구역/침대가 어떤 색으로, 어떤
//     알람 문구로 보여야 하는가"를 결정하는 실시간 관제용 로직이다.
//   - 지기석 담당: 병실/구역 구조 생성·수정 로직 — ROOM_TYPES, ZONE_KINDS, makePatient,
//     bedCode, makeBeds, patientRoom/sharedRoom, createDrawnRoom, rebuildRoomStructure,
//     setBedCount, addZoneToRoom/removeZoneFromRoom, buildSeedRooms — 전부 "병실이
//     어떻게 만들어지고 편집되는가"를 다루는 관리자(Floor Editor/호실별 관리)용 로직이다.
// 사용 라이브러리: 순수 자바스크립트만 사용(외부 라이브러리 없음) — 값 객체와 배열
//       메서드(map/filter/find 등)만으로 구현되어 있어, 실제 DB/백엔드로 교체할 때도
//       이 파일의 함수 시그니처(입력→출력)만 유지하면 호출부(store/컴포넌트)는
//       그대로 재사용할 수 있다.
//
// 병실은 1인실일 수도, 다인실(여러 병상)일 수도 있다. 병실(room)은 침상(bed) 배열을 가지며,
// 각 침상은 별도의 센서 존(zone)으로 관리되고 환자(patient)가 배정되거나 공석일 수 있다.
// 화장실은 병실 전체가 공유하는 하나의 존으로 별도 관리한다.
// → "몇 호 몇 번 침상/화장실에서 낙상" 처럼 위치를 정확히 식별할 수 있도록 함.
// 공용공간/화장실/복도/대기실/처치실 등 병실 외 구역도 각각 하나의 zone으로 센서 커버리지를 갖는다.
// (간호사 스테이션은 운영상 불필요하여 구역 종류에서 제외함)
//
// 실제 60GHz mmWave 레이더가 서버로 전송하는 원본 이벤트 페이로드는 대략 아래와 같은 형태를
// 가정한다 (백엔드 연동 시 이 스키마를 alarms 배열로 매핑하면 됨, 프론트는 실제 하드웨어에
// 연결하지 않고 버추얼 인터페이스로 동작):
//   { deviceId, floorId, roomId, zoneId, eventType: 'fall'|'breath_abnormal'|'inactivity'|'sensor_error', confidence, ts }

// 계단/엘리베이터는 여기(방 유형)에 없다 — 방이 아니라 문(door)과 동일하게 순수 구조
// 심볼이라 floor.structures에 별도로 저장되고, Floor Editor 전용 도구로 바로 놓는다
// (utils/structureGeometry.js의 createStructure 참고, 작성자: 김하정 · 지기석, 260722 피드백 반영).
export const ROOM_TYPES = {
    patient: { label: "병실" },
    toilet: { label: "공용화장실" },
    common: { label: "공용공간" },
    treatment: { label: "처치실" },
    corridor: { label: "복도" },
    waiting: { label: "대기실" },
    other: { label: "기타" },
};

// 병실(patient room) 안에 있을 수 있는 존(zone) 종류. "침대"는 환자가 배정되는 특수한
// 존이고, 그 외(화장실/샤워장 등)는 그 병실이 실제로 갖춘 설비만큼만 호실별 관리에서
// 사용자가 직접 추가/삭제한다 — 예전에는 병실을 만들면 화장실이 무조건 자동으로 1개
// 딸려왔는데, 실제 병원은 화장실이 없는 병실도 있고 샤워장처럼 다른 설비도 있어서
// 실제 배치와 다르게 강제되는 문제가 있었다 (작성자: 김하정 · 지기석, 260725 피드백 반영). 종류를 늘리려면
// 여기 항목만 추가하면 된다.
export const ZONE_KINDS = {
    bed: { label: "침대" },
    toilet: { label: "화장실" },
    shower: { label: "샤워장" },
};

// 병실 상태 색상 규칙 (요청 반영)
// 정상 🟢 / 움직임 없음 🔵 / 호흡 이상 🟠 / 낙상 🔴 / 센서 오류 ⚫ (5색 고객 색상 규칙,
// 변경 금지) / 센서 없음 ⚪ (작성자: 김하정 · 지기석, 260725 피드백 반영으로 추가 — 창고 등 애초에 센서가
// 설치되지 않은 구역임을 나타내는 회색. "센서 오류"(센서는 있는데 고장/오작동)와는
// 다른 개념이라 별도 상태로 분리했다.)
// priority가 높을수록 더 위급하게 취급되어 방/카드의 대표 상태로 노출된다.
export const STATUS_META = {
    normal: { label: "정상", emoji: "🟢", color: "var(--room-normal)", priority: 0 },
    inactive: { label: "움직임 없음", emoji: "🔵", color: "var(--room-inactive)", priority: 1 },
    sensor: { label: "센서 오류", emoji: "⚫", color: "var(--room-sensor)", priority: 2 },
    warning: { label: "호흡 이상", emoji: "🟠", color: "var(--room-warning)", priority: 3 },
    danger: { label: "낙상", emoji: "🔴", color: "var(--room-danger)", priority: 4 },
    unmonitored: { label: "센서 없음", emoji: "⚪", color: "var(--room-neutral)", priority: 0 },
};

// 알람 종류 → 해당 종류가 발생했을 때 존(zone)에 적용할 상태 키
export const ALARM_TYPE_TO_STATUS = {
    fall: "danger",
    breath: "warning",
    inactivity: "inactive",
    sensor: "sensor",
};

export const ALARM_TYPE_LABEL = {
    fall: "낙상 감지",
    breath: "호흡 이상",
    inactivity: "움직임 없음",
    sensor: "센서 오류",
};

// 낙상/호흡이상/움직임없음은 "환자"의 생체 신호 감지를 전제로 하는 알람 유형이다 —
// 센서 오류는 장비 자체의 문제라 환자 유무와 무관해서 이 판정에서 제외한다.
export function isPatientVitalAlarmType(type) {
    return type === "fall" || type === "breath" || type === "inactivity";
}

// 공석(환자가 배정되지 않은 침대)에서는 원칙적으로 "낙상 감지"·"호흡 이상"·"움직임 없음"
// 같은 특정 환자 상태를 알람으로 띄울 수 없다 — 감지할 환자 자체가 없기 때문이다. 그래도
// 센서가 뭔가를 감지해 알람이 발생하면(예: 미배정 상태에서 사람이 지나가거나 장비가
// 움직이는 등), 실제 환자 상태인 것처럼 오인시키지 않도록 "이상탐지"로 표시한다
// (작성자: 김하정 · 지기석, 260726 피드백 반영).
export const ANOMALY_LABEL = "이상탐지";

export function resolveAlarmTypeLabel(type, bed) {
    if (isPatientVitalAlarmType(type) && bed && !bed.patient) return ANOMALY_LABEL;
    return ALARM_TYPE_LABEL[type] || type;
}

// 상황 해제 시 분류 — 실제 상황이었는지, 오탐이었는지 이력에 남긴다.
// ("센서 이상 확인"은 별도 처리 액션에서 제외됨 — 오탐 처리 시 해당 구역에 누적되는
// sensorErrorCount로 대체되었다. utils/stats.js의 getSensorErrorStats 참고.)
export const RESOLUTION_LABEL = {
    confirmed: "확인 완료",
    false_alarm: "오탐(거짓 알람)",
};

export function worstStatus(zones) {
    let worst = "normal";
    for (const zone of zones || []) {
        if ((STATUS_META[zone.status]?.priority ?? 0) > STATUS_META[worst].priority) worst = zone.status;
    }
    return worst;
}

// 환자 실명은 다루지 않는다 — 화면 어디에도 출력하지 않고, 데이터 모델에도 담지 않는다
// (작성자: 김하정 · 지기석, 260726 피드백 반영). 대신 bedCode()가 만드는 위치기반 코드로 환자를 식별한다.
let patientSeq = 0;
function makePatient(data) {
    patientSeq += 1;
    return {
        id: `patient-${patientSeq}`,
        age: data.age || 0,
        history: data.history || "", // 과거 병력
        currentSymptom: data.currentSymptom || "", // 현재 증상
        fallCount: data.fallCount || 0, // 누적 낙상 횟수
        breathCount: data.breathCount || 0, // 누적 호흡이상 횟수
    };
}

// 환자 실명 대신 화면에 노출하는 위치기반 식별 코드 — 층/호실/침대 순번을 조합한다.
// 환자 개인에게 고정으로 귀속된 코드가 아니라 "지금 이 침대"를 가리키는 코드라서,
// 환자가 다른 병상으로 이동하면(movePatient) 코드도 자연히 새 위치를 가리키도록
// 바뀐다 — 별도 저장 없이 항상 floorId/roomNo/bedLabel로부터 계산한다.
export function bedCode(floorId, roomNo, bedLabel) {
    const bedNo = String(bedLabel || "").match(/\d+/)?.[0] || "1";
    return `${floorId}-${roomNo}-B${bedNo}`;
}

function makeBeds(roomId, patientsData = []) {
    return patientsData.map((data, index) => {
        const bedId = `${roomId}__bed${index + 1}`;
        return {
            id: bedId,
            label: `${index + 1}번 침대`,
            zoneId: bedId,
            patient: data ? makePatient(data) : null,
        };
    });
}

// 구역(zone)마다 센서 1개씩 자동 배정 — Room Property에서 "대표 상태"를 "센서 없음"으로
// 바꾸면 이 방의 센서를 전부 비우고(0개), 반대로 다른 상태로 바꾸면 다시 이걸로 복원한다
// (작성자: 김하정 · 지기석, 260725 피드백 반영).
export function autoSensors(zones) {
    return zones.map((zone) => ({ id: `${zone.id}__snr`, type: "MMWAVE" }));
}

// 병실 하나에 화장실/샤워장처럼 침대가 아닌 존(zone)을 만든다 — 시드 데이터용으로
// id를 결정적으로(roomId+kind+순번) 만든다. addZoneToRoom(런타임 추가용)은 충돌을
// 피하려고 별도로 랜덤 접미사를 쓴다.
function extraZone(roomId, kind, index = 1) {
    const meta = ZONE_KINDS[kind] || { label: kind };
    const suffix = index > 1 ? ` ${index}` : "";
    return { id: `${roomId}__${kind}${index}`, label: `${meta.label}${suffix}`, kind, status: "normal", alarmType: null };
}

// 다인실을 포함한 병실(patient) 생성. patientsData 배열 길이 = 병상 수 (null이면 공석).
// extraZones(화장실/샤워장 등 침대 외 설비)는 그 병실이 실제로 갖춘 것만 명시적으로 넘긴다
// — 예전처럼 화장실이 자동으로 끼워지지 않는다 (작성자: 김하정 · 지기석, 260725 피드백 반영).
function patientRoom(id, roomNo, polygon, patientsData, extraZones = []) {
    const beds = makeBeds(id, patientsData);
    const zones = [
        ...beds.map((bed) => ({ id: bed.zoneId, label: bed.label, kind: "bed", status: "normal", alarmType: null })),
        ...extraZones,
    ];
    return {
        id,
        roomNo,
        type: "patient",
        polygon,
        beds,
        zones,
        sensors: autoSensors(zones),
        status: { room: "normal" },
        // 병실 단위로 담당자가 직접 지정하는 고위험군 표시 — 환자 개인의 누적 낙상/호흡이상
        // 점수(topRiskPatients)와는 별개로, "이 병실 자체를 주의 깊게 살펴야 한다"는 운영
        // 판단을 반영하는 수동 플래그다 (작성자: 김하정 · 지기석, 260726 피드백 반영).
        isHighRiskRoom: false,
    };
}

// 병실 외 공용 구역(화장실/복도/공용공간/대기실/처치실) 생성 — 단일 존
function sharedRoom(id, roomNo, type, polygon) {
    const zones = [{ id: `${id}__area`, label: ROOM_TYPES[type]?.label || "구역", kind: "area", status: "normal", alarmType: null }];
    return {
        id,
        roomNo,
        type,
        polygon,
        beds: [],
        zones,
        sensors: autoSensors(zones),
        status: { room: "normal" },
    };
}

// 캔버스에 사각형을 그렸을 때 사용하는 방 생성 팩토리 (EditorCanvas에서 사용).
// Floor Editor 툴바에서 먼저 "구역 유형"(병실/공용화장실/공용공간/처치실/복도/대기실/
// 기타)을 고른 다음 드래그하므로, 그 유형 그대로 생성한다 — 예전처럼 일단 "병실 아님"
// (공용공간)으로 만든 뒤 Room Property에서 유형을 다시 바꾸는 별도 단계가 필요 없다
// (작성자: 김하정 · 지기석, 260726 피드백 반영). 병실이면 침대 1개가 있는 병실로 시작하고, 그 외 유형은 기존과
// 동일하게 단일 구역의 비(非)병실 공간으로 생성한다.
export function createDrawnRoom(id, roomNo, polygon, type = "common") {
    if (type === "patient") {
        return patientRoom(id, roomNo, polygon, [null]);
    }
    return sharedRoom(id, roomNo, type, polygon);
}

// 층 편집기(Room Property)에서 방 유형/병상 수를 바꿀 때 zones/sensors를 재계산한다.
// 기존 침상의 환자 배정과, 사용자가 직접 추가해둔 침대 외 존(화장실/샤워장 등)은
// 그대로 유지한다.
export function rebuildRoomStructure(room) {
    if (room.type === "patient") {
        const beds = room.beds && room.beds.length ? room.beds : [{ id: `${room.id}__bed1`, label: "1번 침대", zoneId: `${room.id}__bed1`, patient: null }];
        // "area"는 병실이 아닌 공용 구역(공용공간 등)에만 쓰는 kind라, 공용공간을 병실로
        // 바꿀 때는 버려야 한다 — ZONE_KINDS(침대/화장실/샤워장)에 있는 kind만 살린다.
        // 예전엔 area까지 살아남아서 병실 안에 정체불명 유령 구역으로 남는 버그가 있었다
        // (작성자: 김하정 · 지기석, 260725 피드백 반영, 심각 #1).
        const keptExtraZones = (room.zones || []).filter((z) => ZONE_KINDS[z.kind] && z.kind !== "bed");
        const zones = [
            ...beds.map((bed) => ({ id: bed.zoneId, label: bed.label, kind: "bed", status: "normal", alarmType: null })),
            ...keptExtraZones,
        ];
        return { ...room, beds, zones, sensors: autoSensors(zones), status: { room: "normal" } };
    }
    const zones = [{ id: `${room.id}__area`, label: ROOM_TYPES[room.type]?.label || "구역", kind: "area", status: "normal", alarmType: null }];
    return { ...room, beds: [], zones, sensors: autoSensors(zones), status: { room: "normal" } };
}

// 병상 수 조절 (1개 미만으로는 줄일 수 없음). 기존 침상 순서/환자 배정은 유지된다.
export function setBedCount(room, count) {
    if (room.type !== "patient") return room;
    const target = Math.max(1, count);
    const current = room.beds || [];
    let beds;
    if (target > current.length) {
        beds = [...current];
        for (let i = current.length; i < target; i++) {
            const bedId = `${room.id}__bed${i + 1}`;
            beds.push({ id: bedId, label: `${i + 1}번 침대`, zoneId: bedId, patient: null });
        }
    } else {
        beds = current.slice(0, target);
    }
    return rebuildRoomStructure({ ...room, beds });
}

// 병실에 존(침대/화장실/샤워장 등)을 하나 추가한다 — 호실별 관리에서 실제로 그 병실에
// 있는 설비만큼만 사용자가 직접 구성할 수 있게 한다 (작성자: 김하정 · 지기석, 260725 피드백 반영). kind가
// "bed"면 다음 번호 침대를 추가한다(setBedCount 재사용). 그 외 종류는 새 존을
// 하나 만들어 붙인다 — 같은 방/같은 종류라도 id가 겹치지 않도록 랜덤 접미사를 쓴다.
export function addZoneToRoom(room, kind) {
    if (kind === "bed") {
        return setBedCount(room, (room.beds?.length || 0) + 1);
    }
    const meta = ZONE_KINDS[kind] || { label: kind };
    const zone = {
        id: `${room.id}__${kind}-${Math.random().toString(36).slice(2, 8)}`,
        label: meta.label,
        kind,
        status: "normal",
        alarmType: null,
    };
    const zones = [...(room.zones || []), zone];
    return { ...room, zones, sensors: autoSensors(zones) };
}

// 존을 하나 제거한다. 침대는 (1) 환자가 배정돼 있거나 (2) 그 방의 마지막 남은 침대면
// 데이터 유실/빈 병실 방지를 위해 제거하지 않는다(조용히 원래 room을 그대로 반환) —
// 호출하는 쪽(RoomsManager)에서도 이 조건일 때는 삭제 버튼 자체를 숨긴다.
export function removeZoneFromRoom(room, zoneId) {
    const zone = (room.zones || []).find((z) => z.id === zoneId);
    if (!zone) return room;

    if (zone.kind === "bed") {
        const beds = room.beds || [];
        if (beds.length <= 1) return room;
        const bed = beds.find((b) => b.zoneId === zoneId);
        if (bed?.patient) return room;
        const nextBeds = beds.filter((b) => b.zoneId !== zoneId);
        const zones = (room.zones || []).filter((z) => z.id !== zoneId);
        return { ...room, beds: nextBeds, zones, sensors: autoSensors(zones) };
    }

    const zones = (room.zones || []).filter((z) => z.id !== zoneId);
    return { ...room, zones, sensors: autoSensors(zones) };
}

// 초기(시드) 층별 병실/구역 데이터 — 1인실과 다인실이 섞여 있고,
// 정렬/색상 규칙 데모를 위해 환자별 누적 낙상/호흡이상 횟수를 미리 채워둔다.
export function buildSeedRooms(floorId) {
    if (floorId === "1F") {
        return [
            sharedRoom("lobby-1f", "로비", "common", [[0.03, 0.06], [0.28, 0.06], [0.28, 0.22], [0.03, 0.22]]),
            sharedRoom("waiting-1f", "대기실", "waiting", [[0.30, 0.06], [0.48, 0.06], [0.48, 0.22], [0.30, 0.22]]),
            sharedRoom("101", "101", "treatment", [[0.50, 0.06], [0.68, 0.06], [0.68, 0.22], [0.50, 0.22]]),
            sharedRoom("102", "102", "treatment", [[0.70, 0.06], [0.88, 0.06], [0.88, 0.22], [0.70, 0.22]]),
            sharedRoom("toilet-1f", "공용화장실", "toilet", [[0.03, 0.28], [0.20, 0.28], [0.20, 0.40], [0.03, 0.40]]),
            sharedRoom("corridor-1f", "복도", "corridor", [[0.22, 0.28], [0.88, 0.28], [0.88, 0.36], [0.22, 0.36]]),
        ];
    }
    if (floorId === "2F") {
        return [
            patientRoom("201", "201", [[0.04, 0.06], [0.18, 0.06], [0.18, 0.20], [0.04, 0.20]], [
                { age: 85, history: "고혈압, 경도 인지저하", currentSymptom: "장시간 미활동 관찰 필요", fallCount: 3, breathCount: 0 },
            ], [extraZone("201", "toilet")]),
            patientRoom("202", "202", [[0.20, 0.06], [0.34, 0.06], [0.34, 0.20], [0.20, 0.20]], [null], [extraZone("202", "toilet")]),
            patientRoom("203", "203", [[0.36, 0.06], [0.50, 0.06], [0.50, 0.20], [0.36, 0.20]], [null], [extraZone("203", "toilet")]),
            patientRoom("204", "204", [[0.52, 0.06], [0.66, 0.06], [0.66, 0.20], [0.52, 0.20]], [null], [extraZone("204", "toilet")]),
            // 4인실 데모
            patientRoom("205", "205", [[0.04, 0.24], [0.22, 0.24], [0.22, 0.44], [0.04, 0.44]], [
                { age: 82, history: "당뇨", currentSymptom: "특이사항 없음", fallCount: 0, breathCount: 0 },
                null,
                { age: 88, history: "만성폐쇄성폐질환(COPD)", currentSymptom: "산소포화도 저하 관찰중", fallCount: 0, breathCount: 2 },
                null,
            ], [extraZone("205", "toilet")]),
            patientRoom("206", "206", [[0.24, 0.24], [0.38, 0.24], [0.38, 0.38], [0.24, 0.38]], [null], [extraZone("206", "toilet")]),
            sharedRoom("common-2f", "공용공간", "common", [[0.40, 0.24], [0.58, 0.24], [0.58, 0.38], [0.40, 0.38]]),
            sharedRoom("toilet-2f", "공용화장실", "toilet", [[0.60, 0.24], [0.73, 0.24], [0.73, 0.38], [0.60, 0.38]]),
        ];
    }
    if (floorId === "3F") {
        return [
            patientRoom("301", "301", [[0.05, 0.06], [0.18, 0.06], [0.18, 0.18], [0.05, 0.18]], [
                { age: 78, history: "고혈압, 경증 인지저하", currentSymptom: "야간 배회 주의 관찰", fallCount: 1, breathCount: 0 },
            ], [extraZone("301", "toilet")]),
            patientRoom("302", "302", [[0.20, 0.06], [0.33, 0.06], [0.33, 0.18], [0.20, 0.18]], [
                { age: 80, history: "고혈압", currentSymptom: "특이사항 없음", fallCount: 0, breathCount: 0 },
            ], [extraZone("302", "toilet")]),
            patientRoom("303", "303", [[0.35, 0.06], [0.48, 0.06], [0.48, 0.18], [0.35, 0.18]], [
                { age: 84, history: "낙상 이력 다수, 보행 보조 필요", currentSymptom: "우측 고관절 통증 호소", fallCount: 6, breathCount: 2 },
            ], [extraZone("303", "toilet")]),
            // 3인실 데모
            patientRoom("304", "304", [[0.50, 0.06], [0.66, 0.06], [0.66, 0.20], [0.50, 0.20]], [
                { age: 73, history: "만성 호흡기 질환", currentSymptom: "산소포화도 저하 관찰중", fallCount: 0, breathCount: 3 },
                { age: 76, history: "당뇨, 고지혈증", currentSymptom: "특이사항 없음", fallCount: 2, breathCount: 1 },
                null,
            ], [extraZone("304", "toilet")]),
            sharedRoom("toilet-3f", "공용화장실", "toilet", [[0.05, 0.24], [0.20, 0.24], [0.20, 0.36], [0.05, 0.36]]),
            sharedRoom("corridor-3f", "복도", "corridor", [[0.22, 0.24], [0.66, 0.24], [0.66, 0.32], [0.22, 0.32]]),
            // 8인실 다인실 병동 데모 — 화장실 1개 + 샤워장 1개(여러 종류의 존이 섞일 수 있음을 보여줌)
            patientRoom("310", "310", [[0.68, 0.06], [0.94, 0.06], [0.94, 0.44], [0.68, 0.44]], [
                { age: 79, history: "무릎 관절염", currentSymptom: "보행 시 통증", fallCount: 1, breathCount: 0 },
                { age: 84, history: "고혈압", currentSymptom: "특이사항 없음", fallCount: 0, breathCount: 0 },
                { age: 75, history: "당뇨", currentSymptom: "특이사항 없음", fallCount: 0, breathCount: 0 },
                { age: 81, history: "만성 기관지염", currentSymptom: "가래 증가", fallCount: 0, breathCount: 4 },
                { age: 80, history: "고지혈증", currentSymptom: "특이사항 없음", fallCount: 0, breathCount: 0 },
                { age: 76, history: "경증 인지저하", currentSymptom: "야간 배회 주의", fallCount: 2, breathCount: 0 },
                null,
                null,
            ], [extraZone("310", "toilet"), extraZone("310", "shower")]),
        ];
    }
    return [];
}
