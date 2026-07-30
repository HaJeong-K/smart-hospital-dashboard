// (작성자: 김하정 · 지기석 공동) 260713 최초 작성, 이후 매 피드백마다 지속 확장
// (가장 최근: 260730 관리자 앱(admin/)에서 편집한 층/호실 구조를 postMessage로
// 받아 반영하는 receiveHospitalStructureSync/mergeHospitalFromAdmin 추가 — 작성자:
// 김하정. 이전: 260730 관리자 앱 완전 분리에 따라 setHospital/addFloor/removeFloor/
// saveFloorRooms/addZoneToRoom 제거 — 이제 admin/src/store/useAdminStore.js가
// 별도로 관리한다. 이전: 260729 이벤트 타임라인 정렬 버그 수정 — resolveAlarm의 time 필드)
// 기능: 이 앱 전체의 "상태(state)"와 "그 상태를 바꾸는 방법(액션)"을 한 곳에 모아둔
//       중앙 저장소(store)다. React 컴포넌트는 화면을 그리는 역할만 하고, 실제 데이터
//       (병원/층/병실/알람/이벤트 이력/사용자 등)와 그 데이터를 바꾸는 로직은 전부
//       여기 있다 — 그래서 예를 들어 모니터링 화면에서 알람을 발생시키면, 같은 데이터를
//       구독하는 로그 분석·호실별 관리 화면도 자동으로 갱신된다(같은 store를 보고 있으므로).
// 출력: 화면을 직접 그리지 않는다 — useDashboardStore(state => state.무언가) 형태로
//       구독하는 모든 컴포넌트에 최신 데이터를 공급하는 "데이터 공급원" 역할만 한다.
// 사용 라이브러리:
//   - zustand의 create(): 리액트 상태관리 라이브러리 — Redux보다 훨씬 적은 코드로
//     전역 상태(하나의 큰 객체)와 그걸 변경하는 함수들을 만든다. 아래 create(persist(...))
//     안의 큰 객체 하나가 "지금 앱이 가진 모든 데이터 + 그 데이터를 바꾸는 함수 전부"다.
//   - zustand/middleware의 persist(): create가 만든 상태를 브라우저 localStorage에
//     자동으로 저장하고, 새로고침/재방문 시 그 저장값을 그대로 복원해준다 — 이 앱은
//     별도 서버/DB 없이 이 persist 하나로 "데이터가 안 사라지는" 효과를 낸다
//     (자세한 저장 위치는 data/floorsData.js 관련 질문 답변 및 개발환경 문서 참고).
// 담당 구분(기능을 반으로 나눠 작업):
//   - 김하정 담당: 알람 발생/해제(triggerAlarm/resolveAlarm/resolveAllForRoom/ackAlarm),
//     이벤트 이력(eventLog), 공석 침대 알람 재라벨링(relabelAlarmsForVacatedZone),
//     테스트 알람 시뮬레이터(triggerRandomAlarm) — 전부 "실시간으로 무슨 일이
//     일어나고 있는가"를 다루는 로직이다.
//   - 지기석 담당: 병실 구조 변경(removeZoneFromRoom/toggleRoomHighRisk),
//     환자 배정/이동(updateBedPatient/movePatient), 사용자·알림·센서 연동 설정,
//     localStorage 마이그레이션(persist의 migrate) — 전부 "구조를 어떻게 설정/
//     관리하는가"를 다루는 관리자용 로직이다. (병원/층/건물 CRUD와 addZoneToRoom은
//     관리자 앱이 완전히 분리되며 admin/src/store/useAdminStore.js로 옮겨갔다 —
//     260730.)
import { create } from "zustand";
import { persist } from "zustand/middleware";
import hospitalConfig from "../config/hospital.config";
import { LAST_EVENT_ID_KEY } from "../constants/storageKeys";
import {
    worstStatus,
    ALARM_TYPE_TO_STATUS,
    removeZoneFromRoom as applyRemoveZone,
    resolveAlarmTypeLabel,
    isPatientVitalAlarmType,
    ANOMALY_LABEL,
} from "../data/floorsData";

function uid(prefix = "id") {
    return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

const MAX_LOG = 300;

function countBeds(rooms) {
    return rooms.reduce((sum, r) => sum + (r.beds?.length || 0), 0);
}

function cloneHospital(hospital) {
    return {
        ...hospital,
        buildings: hospital.buildings?.map((b) => ({ ...b })) || [],
        floors: hospital.floors.map((floor) => ({
            ...floor,
            floorMap: floor.floorMap ? { ...floor.floorMap } : floor.floorMap,
            sensors: floor.sensors ? [...floor.sensors] : [],
            walls: floor.walls ? floor.walls.map((w) => ({ ...w, points: w.points.map((p) => [...p]) })) : [],
            doors: floor.doors ? floor.doors.map((d) => ({ ...d })) : [],
            structures: floor.structures ? floor.structures.map((s) => ({ ...s, polygon: s.polygon.map((p) => [...p]) })) : [],
            rooms: floor.rooms.map((room) => ({
                ...room,
                beds: room.beds ? room.beds.map((bed) => ({ ...bed, patient: bed.patient ? { ...bed.patient } : null })) : [],
                sensors: room.sensors ? room.sensors.map((s) => ({ ...s })) : [],
                zones: room.zones ? room.zones.map((z) => ({ ...z })) : [],
                status: { ...room.status },
            })),
        })),
    };
}

function findRoom(hospital, floorId, roomId) {
    const floor = hospital.floors.find((f) => f.id === floorId);
    if (!floor) return null;
    const room = floor.rooms.find((r) => r.id === roomId);
    if (!room) return null;
    return { floor, room };
}

function findBedByZone(room, zoneId) {
    return room.beds?.find((b) => b.zoneId === zoneId) || null;
}

// (작성자: 김하정) 260730 신규 작성 — 구조 동기화(receiveHospitalStructureSync)는
// admin 앱의 postMessage(같은 프론트 코드가 만든 값이라 항상 온전함)뿐 아니라, 이제
// 백엔드 폴링(hooks/useHospitalStructurePolling.js)을 통해서도 호출된다. 백엔드
// 응답은 수동 테스트 PUT 등으로 형식이 깨진 채 들어올 수 있고, 여기서 걸러내지
// 않으면 mergeHospitalFromAdmin이 그 값을 그대로 hospital.floors에 반영해버려
// (예: floors가 빈 배열이면 층 선택 UI가 통째로 사라지고, room.polygon이 배열이
// 아니면 평면도가 깨져 그려진다) 그 상태가 persist에 의해 localStorage에 그대로
// 굳어버린다(실제로 2026-07-30에 겪은 사고). 그래서 반영 전에 최소 형태를 검증한다.
function isValidPolygon(polygon) {
    return (
        Array.isArray(polygon) &&
        polygon.length >= 3 &&
        polygon.every((p) => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]))
    );
}

function isValidHospitalStructure(hospital) {
    if (!hospital || !Array.isArray(hospital.floors) || hospital.floors.length === 0) return false;
    return hospital.floors.every(
        (floor) => Array.isArray(floor.rooms) && floor.rooms.every((room) => isValidPolygon(room.polygon)),
    );
}

// (작성자: 김하정) 260730 신규 작성 — 관리자 앱(admin/)이 postMessage로 보내온
// 병원/층/병실 "구조" 스냅샷을 이 대시보드의 hospital과 합친다. 단순히 통째로
// 덮어쓰면 안 되는 이유: 관리자 앱은 구조(호실 번호/유형/평면도/벽/문/구역/침대
// 배치)만 편집할 뿐, 지금 이 대시보드에서만 살아있는 "실시간 상태"(활성 알람에
// 따른 zone.status, 방의 고위험 지정, 침대별 환자 배정)는 전혀 모른다 — 그걸
// 그대로 덮어쓰면 관리자 앱을 열기만 해도 활성 알람이 화면에서 조용히 사라지거나
// 배정된 환자가 지워지는 사고가 난다. 그래서 "구조" 필드는 admin 쪽 값을 따르고,
// "상태" 필드는 기존(dashboard) 값을 그대로 유지하는 방식으로 합친다.
function mergeHospitalFromAdmin(current, incoming) {
    const currentFloorsById = new Map(current.floors.map((f) => [f.id, f]));

    const mergedFloors = incoming.floors.map((incomingFloor) => {
        const existingFloor = currentFloorsById.get(incomingFloor.id);
        if (!existingFloor) {
            // 관리자 쪽에서 새로 추가한 층 — 구조 그대로 채택(상태는 처음이라 없음).
            return {
                ...incomingFloor,
                rooms: incomingFloor.rooms.map((room) => ({ ...room, status: room.status || { room: "normal" } })),
            };
        }

        const existingRoomsById = new Map(existingFloor.rooms.map((r) => [r.id, r]));
        const mergedRooms = incomingFloor.rooms.map((incomingRoom) => {
            const existingRoom = existingRoomsById.get(incomingRoom.id);
            if (!existingRoom) {
                return { ...incomingRoom, status: incomingRoom.status || { room: "normal" } };
            }

            const existingZonesById = new Map((existingRoom.zones || []).map((z) => [z.id, z]));
            const mergedZones = (incomingRoom.zones || []).map((incomingZone) => {
                const existingZone = existingZonesById.get(incomingZone.id);
                if (!existingZone) return incomingZone;
                // zone의 위치/이름/종류는 admin 값을, 실시간 상태(활성 알람 여부/유형/
                // 누적 오탐 횟수/센서 기기ID)는 기존 값을 유지한다.
                return {
                    ...incomingZone,
                    status: existingZone.status,
                    alarmType: existingZone.alarmType,
                    sensorErrorCount: existingZone.sensorErrorCount,
                    deviceId: existingZone.deviceId,
                };
            });

            const existingBedsByZoneId = new Map((existingRoom.beds || []).map((b) => [b.zoneId, b]));
            const mergedBeds = (incomingRoom.beds || []).map((incomingBed) => {
                const existingBed = existingBedsByZoneId.get(incomingBed.zoneId);
                // 침대 배치(라벨 등)는 admin 값을, 배정된 환자는 대시보드 값을 유지한다.
                return existingBed ? { ...incomingBed, patient: existingBed.patient } : incomingBed;
            });

            return {
                ...incomingRoom,
                zones: mergedZones,
                beds: mergedBeds,
                status: existingRoom.status,
                isHighRiskRoom: existingRoom.isHighRiskRoom ?? incomingRoom.isHighRiskRoom,
            };
        });

        return {
            ...incomingFloor,
            rooms: mergedRooms,
            sensors: mergedRooms.flatMap((r) => r.sensors || []),
            beds: countBeds(mergedRooms),
        };
    });

    return {
        ...current,
        name: incoming.name,
        address: incoming.address,
        phone: incoming.phone,
        email: incoming.email,
        manager: incoming.manager,
        logo: incoming.logo,
        buildings: incoming.buildings,
        floors: mergedFloors,
        beds: countBeds(mergedFloors.flatMap((f) => f.rooms)),
    };
}

// (작성자: 지기석) 260730 신규 작성 — "활성 알람 목록"과 "발생/해제 이력"은 지금은 같은
// store 안에서 같이 움직이지만, 성격이 다른 별개의 데이터다(활성 알람=지금 대응해야
// 할 것, 이력=지난 일 조회용). triggerAlarm/resolveAlarm 안에 두 배열 갱신 코드가
// 뒤섞여 있으면 나중에 백엔드가 붙어 각각 다른 API(활성 알람=실시간 스트림, 이력=조회
// API)로 나뉠 때 손댈 코드가 뒤섞여 찾기 어려워진다 — 그래서 "활성 알람 배열 갱신"과
// "이력 배열 갱신"을 각각 별도의 순수 함수로 분리해, triggerAlarm/resolveAlarm은 이
// 함수들을 조합하기만 하도록 정리했다.
// ---- 활성 알람(alarms) 배열만 다루는 함수 ----
// 새 알람 항목을 활성 알람 목록 맨 앞에 추가한다 — eventLog는 건드리지 않는다.
function addAlarm(alarms, entry) {
    return [entry, ...alarms];
}

// 해제된 알람을 활성 알람 목록에서 제거한다 — eventLog는 건드리지 않는다.
function removeAlarm(alarms, alarmId) {
    return alarms.filter((a) => a.id !== alarmId);
}

// ---- 이력(eventLog) 배열만 다루는 함수 ----
// 알람이 "발생"했다는 기록을 이력 맨 앞에 남긴다 — alarms(활성 목록)는 건드리지 않는다.
// 최대 MAX_LOG건까지만 보관하고 그 이전 기록은 잘라낸다.
function logOccurredEvent(eventLog, entry) {
    return [{ ...entry, action: "occurred", resolution: null }, ...eventLog].slice(0, MAX_LOG);
}

// 알람이 "해제"됐다는 기록을 이력 맨 앞에 남긴다 — alarms(활성 목록)는 건드리지 않는다.
function logResolvedEvent(eventLog, alarm, resolution) {
    // "발생" 이벤트는 그때의 시각을 그대로 남기지만, "해제" 이벤트는 별개의 사건이므로
    // 반드시 지금 이 순간(해제 시각)을 새로 기록해야 한다 — alarm.time(원래 발생 시각)을
    // 그대로 복사해 쓰면 화면(Event Timeline)에서 최신순 정렬이 어긋나 보이는 문제가
    // 있었다 (작성자: 김하정 · 지기석, 260729 피드백 반영).
    return [{ ...alarm, action: "resolved", resolution, time: new Date().toISOString() }, ...eventLog].slice(0, MAX_LOG);
}

// 침대가 퇴실/이동으로 공석이 됐을 때, 그 침대에 걸려 있던 진행 중인 알람(낙상/호흡이상/
// 움직임없음)이 있다면 더 이상 특정 환자 상태를 나타내지 않으므로 "이상탐지"로 다시
// 표시한다 — 알람 자체를 지우지는 않는다(triggerAlarm의 공석 판정과 동일한 원칙,
// 작성자: 김하정 · 지기석, 260726 피드백 반영). 과거 이력(eventLog)의 "발생" 기록도 같은 사건이므로 함께 갱신한다.
// (alarms/eventLog를 동시에 relabel하는 건 위 addAlarm류와 달리 "같은 사건의 두 기록을
// 같은 규칙으로 고친다"는 하나의 관심사라 분리하지 않았다.)
function relabelAlarmsForVacatedZone(zoneId, alarms, eventLog) {
    const relabel = (entry) =>
        entry.zoneId === zoneId && isPatientVitalAlarmType(entry.type) && entry.typeLabel !== ANOMALY_LABEL
            ? { ...entry, typeLabel: ANOMALY_LABEL }
            : entry;
    return {
        alarms: alarms.map(relabel),
        eventLog: eventLog.map(relabel),
    };
}

// 초기 시드 데이터: config/hospital.config.js 의 hospital 메타 + floors 를
// 스토어가 다루는 평평한(단일) hospital 오브젝트로 병합한다.
function buildInitialHospital() {
    return {
        id: hospitalConfig.hospital.id,
        name: hospitalConfig.hospital.name,
        address: "",
        phone: "",
        email: "",
        manager: "",
        beds: countBeds(hospitalConfig.floors.flatMap((f) => f.rooms)),
        logo: null,
        buildings: [],
        floors: hospitalConfig.floors.map((floor) => ({
            id: floor.id,
            name: floor.name,
            floorMap: floor.floorMap,
            rooms: floor.rooms,
            sensors: floor.rooms.flatMap((r) => r.sensors || []),
            walls: floor.walls || [],
            doors: floor.doors || [],
            structures: floor.structures || [],
            beds: countBeds(floor.rooms),
        })),
    };
}

// 초기 mock 사용자 목록 — 실제 인증/백엔드 연동 전까지 프론트 단독으로 권한 개념만 시연한다.
// (지기석, 260730 재검토) 원래 첫 항목이 실제 팀원 이름 + 실제로 보이는 개인 Gmail
// 주소로 채워져 있었다 — 데모용 목업 데이터에 실제 개인정보가 그대로 커밋되어 있던
// 것이라, 다른 두 항목과 같은 "역할 말장난" 스타일의 가상 이름으로 바꾸고 이메일도 비웠다.
function buildInitialUsers() {
    return [
        { id: "user-1", name: "김관리", role: "관리자", email: "" },
        { id: "user-2", name: "박수간", role: "수간호사", email: "" },
        { id: "user-3", name: "이당직", role: "간호사", email: "" },
    ];
}

export const useDashboardStore = create(
    persist(
        (set, get) => ({
            hospital: buildInitialHospital(),
            selectedFloorId: "3F",
            // Monitoring 화면에서 primary 옆에 나란히 보여줄 층. null이면 화면(Dashboard.jsx)이
            // primary의 다음 층(없으면 이전 층)을 자동으로 고른다. 사용자가 직접 고르거나
            // triggerAlarm이 알람 우선순위로 층을 바꿀 때 명시적으로 채워진다.
            secondaryFloorId: null,
            connectionStatus: "connected",
            alarms: [], // 활성(미해제) 알람
            eventLog: [], // 발생/해제 이력 (알람 관리 화면용)
            users: buildInitialUsers(), // 사용자 및 권한 관리 (mock)
            notificationSettings: { popup: true, sound: true }, // 알림 팝업/소리 on-off

            // 실제 60GHz mmWave 레이더 센서 서버와 연동하기 위한 연결 설정 (설정 > 데이터 탭).
            // 아직 실제 하드웨어에는 연결하지 않지만(버추얼 인터페이스 단계), 병원 IT 담당자가
            // 미리 서버 주소/프로토콜/인증키를 입력해두고 실제 장비 설치 시 바로 사용할 수 있도록 함.
            sensorIntegration: {
                protocol: "mqtt", // mqtt | websocket | rest
                host: "",
                port: "",
                apiKey: "",
                autoReconnect: true,
            },

            setSelectedFloorId: (floorId) => set({ selectedFloorId: floorId }),
            setSecondaryFloorId: (floorId) => set({ secondaryFloorId: floorId }),

            // 폴링 훅(useSensorEventPolling/useHospitalStructurePolling)이 실제 fetch
            // 성공/연속 실패에 따라 호출하는 액션 — "진짜" 연결 상태를 반영한다.
            // (지기석, 260730 재검토) 원래 있던 toggleConnection은 수동 클릭(데모/진단용)만
            // 바꾸고 폴링 성공/실패와는 무관해서, 백엔드가 죽어도 화면은 계속 "연결됨"으로
            // 보이는 문제가 있었다 — 실제 상태를 반영하는 이 액션들로 교체하고 toggleConnection은
            // 제거했다(SystemStatus.jsx/SettingsPage.jsx도 즉시 재확인 방식으로 함께 수정).
            markBackendReachable: () => set({ connectionStatus: "connected" }),
            markBackendUnreachable: () => set({ connectionStatus: "disconnected" }),

            // ---- 침상(bed)별 환자 정보 (F6, 1인실/다인실 공통) ----
            // patch가 null이면 퇴실(공석) 처리, 아니면 기존 환자 정보에 병합(신규면 새로 생성)
            updateBedPatient: (floorId, roomId, bedId, patch) => {
                set((s) => {
                    const hospital = cloneHospital(s.hospital);
                    const found = findRoom(hospital, floorId, roomId);
                    if (!found) return {};
                    const bed = found.room.beds.find((b) => b.id === bedId);
                    if (!bed) return {};

                    if (patch === null) {
                        bed.patient = null;
                        // 퇴실로 침대가 공석이 되면, 거기 걸려 있던 진행 중인 알람은 더 이상
                        // 특정 환자 상태를 나타내지 않으므로 "이상탐지"로 다시 표시한다
                        // (작성자: 김하정 · 지기석, 260726 피드백 반영).
                        const { alarms, eventLog } = relabelAlarmsForVacatedZone(bed.zoneId, s.alarms, s.eventLog);
                        return { hospital, alarms, eventLog };
                    }

                    bed.patient = bed.patient
                        ? { ...bed.patient, ...patch }
                        : {
                              id: uid("patient"),
                              age: 0,
                              history: "",
                              currentSymptom: "",
                              fallCount: 0,
                              breathCount: 0,
                              ...patch,
                          };
                    return { hospital };
                });
            },

            // 병실 단위 고위험군 지정 토글 — 환자 개별 누적 점수(topRiskPatients)와
            // 별개로, 담당자가 "이 병실은 특히 주의 관찰이 필요하다"고 수동으로 표시한다
            // (작성자: 김하정 · 지기석, 260726 피드백 반영).
            toggleRoomHighRisk: (floorId, roomId) => {
                set((s) => {
                    const hospital = cloneHospital(s.hospital);
                    const found = findRoom(hospital, floorId, roomId);
                    if (!found || found.room.type !== "patient") return {};
                    found.room.isHighRiskRoom = !found.room.isHighRiskRoom;
                    return { hospital };
                });
            },

            // 존을 하나 제거한다 — 침대는 공석이고 그 방의 마지막 침대가 아닐 때만 제거된다
            // (removeZoneFromRoom 내부 방어 로직 참고).
            removeZoneFromRoom: (floorId, roomId, zoneId) => {
                set((s) => {
                    const hospital = cloneHospital(s.hospital);
                    const found = findRoom(hospital, floorId, roomId);
                    if (!found) return {};
                    const updated = applyRemoveZone(found.room, zoneId);
                    Object.assign(found.room, updated);
                    return { hospital };
                });
            },

            // (작성자: 김하정) 260730 신규 작성 — 관리자 앱(admin/)에서 층/호실 구조가
            // 바뀐 hospital 스냅샷을 반영한다(hooks/useHospitalStructurePolling.js가
            // GET /hospital 폴링 결과로 호출). (지기석, 260730 재검토) 원래는
            // postMessage(SYNC_HOSPITAL)로도 호출되도록 되어 있었으나, 그 발신처인
            // admin/src/dashboardBridge.js가 죽은 코드로 확인되어 삭제되면서 지금은
            // 백엔드 폴링만이 유일한 호출 경로다.
            // mergeHospitalFromAdmin이 "구조는 admin 값, 실시간 상태는 기존 값 유지"
            // 원칙으로 안전하게 합쳐주지만, 관리자 쪽에서 층/호실 자체를 삭제한
            // 경우에는 그 자리에 걸려 있던 활성 알람이 가리키는 곳이 없어지므로
            // 함께 정리한다(그대로 두면 이미 없는 방을 가리키는 알람이 알람 패널에
            // 남아 클릭 시 오류가 난다).
            receiveHospitalStructureSync: (adminHospital) => {
                if (!isValidHospitalStructure(adminHospital)) {
                    console.warn("[receiveHospitalStructureSync] 불완전한 구조 데이터를 무시했습니다:", adminHospital);
                    return;
                }
                set((s) => {
                    const hospital = mergeHospitalFromAdmin(s.hospital, adminHospital);
                    const validRoomKeys = new Set();
                    for (const floor of hospital.floors) {
                        for (const room of floor.rooms) {
                            validRoomKeys.add(`${floor.id}::${room.id}`);
                        }
                    }
                    const alarms = s.alarms.filter((a) => validRoomKeys.has(`${a.floorId}::${a.roomId}`));
                    return { hospital, alarms };
                });
            },

            // ---- 알람/이벤트 (F7~F10 + 위치상세/정상해제·오탐·센서이상 분류) ----
            triggerAlarm: (floorId, roomId, zoneId, type) => {
                const hospital = get().hospital;
                const found = findRoom(hospital, floorId, roomId);
                if (!found) return;
                const zone = found.room.zones.find((z) => z.id === zoneId);
                if (!zone) return;
                // 이미 처리 중(미해제)인 알람이 있는 구역이면 중복 알람 카드를 만들지
                // 않는다 — 이전에는 이 가드가 없어 모뎀/센서가 같은 상황을 여러 번
                // 감지·전송하면 같은 구역에 알람 카드가 계속 중복으로 쌓였다.
                // resolveAlarm이 해제 시 zone.status를 "normal"로 되돌리므로, 알람이
                // 실제로 해제된 뒤에는 자동으로 다시 새 알람을 받을 수 있다. ACK만 하고
                // 아직 해제 안 한 상태는 zone.status가 그대로라 계속 가드가 유지된다
                // (이미 인지된 알람에 중복 카드가 더 쌓이지 않는 게 의도된 동작).
                if (zone.status !== "normal") return;

                const status = ALARM_TYPE_TO_STATUS[type] || "warning";
                const bed = findBedByZone(found.room, zoneId);

                const entry = {
                    id: uid("alarm"),
                    floorId,
                    floorName: found.floor.name,
                    roomId,
                    roomNo: found.room.roomNo,
                    roomType: found.room.type,
                    zoneId,
                    zoneLabel: zone.label,
                    type,
                    // 공석(환자가 배정되지 않은 침대)에는 원칙적으로 "낙상 감지"·"호흡 이상"·
                    // "움직임 없음" 같은 특정 환자 상태가 발생할 수 없다 — 그래도 센서가 뭔가
                    // 감지하면(예: 미배정 상태에서 사람이 지나가는 등) 실제 환자 상태로 오인시키지
                    // 않도록 "이상탐지"로 표시한다 (작성자: 김하정 · 지기석, 260726 피드백 반영). 화장실/복도 등 침대가
                    // 아닌 공용 구역은 이 규칙과 무관하다(bed가 null이라 그대로 통과함).
                    typeLabel: resolveAlarmTypeLabel(type, bed),
                    time: new Date().toISOString(),
                    // 알람/이벤트에는 "누가"(어떤 환자) 겪은 일인지 담지 않는다 — 실제로는 다른
                    // 환자가 잠시 다른 침대에 앉아 있는 등 배정된 환자와 실제로 감지된 대상이
                    // 다를 수 있어, 센서가 감지한 걸 특정 환자에게 자동으로 귀속시키면 오히려
                    // 잘못된 정보가 될 수 있다 — "이 호실/구역에서 감지됨"까지만 알린다
                    // (작성자: 김하정 · 지기석, 260726 피드백 반영).
                    acked: false, // 확인(ACK) 여부 — 처리 완료(해제)와는 별개 개념
                };

                set((s) => {
                    const h = cloneHospital(s.hospital);
                    const f = findRoom(h, floorId, roomId);
                    const z = f.room.zones.find((zz) => zz.id === zoneId);
                    z.status = status;
                    z.alarmType = type;
                    // "센서 없음"으로 수동 지정된 방은 애초에 센서가 없다는 뜻이라, zone 상태를
                    // 기준으로 대표 상태를 다시 계산해서 덮어쓰면 안 된다 — 그렇지 않으면 Room
                    // Property의 "저장 시 유지됨" 안내와 달리 알람이 한 번만 발생해도 수동
                    // 지정이 조용히 풀려버린다 (작성자: 김하정 · 지기석, 260725 피드백 반영, 심각 #2).
                    if (f.room.status.room !== "unmonitored") {
                        f.room.status.room = worstStatus(f.room.zones);
                    }

                    // 낙상/호흡이상은 해당 침상에 배정된 환자의 누적 횟수를 증가시킨다
                    // (화장실 등 공용 존은 특정 환자에게 귀속시킬 수 없으므로 카운트하지 않음)
                    if (type === "fall" || type === "breath") {
                        const zBed = findBedByZone(f.room, zoneId);
                        if (zBed?.patient) {
                            if (type === "fall") zBed.patient.fallCount = (zBed.patient.fallCount || 0) + 1;
                            if (type === "breath") zBed.patient.breathCount = (zBed.patient.breathCount || 0) + 1;
                        }
                    }

                    // 알람 발생 시 해당 층의 평면도를 우선순위(primary/왼쪽 큰 쪽)로 올린다
                    // (작성자: 김하정 · 지기석, 260725 피드백 반영 1번) — Monitoring 화면은 층을 최대 2개만 보여주므로,
                    // 이미 보고 있던 층은 밀려나지 않고 secondary로 옮겨 계속 보이게 한다.
                    const currentPrimaryId = s.selectedFloorId || h.floors[0]?.id || null;
                    const floorPatch =
                        floorId !== currentPrimaryId
                            ? { selectedFloorId: floorId, secondaryFloorId: currentPrimaryId }
                            : {};

                    return {
                        hospital: h,
                        alarms: addAlarm(s.alarms, entry),
                        eventLog: logOccurredEvent(s.eventLog, entry),
                        ...floorPatch,
                    };
                });
            },

            // Mock 이벤트 시뮬레이터 (F9) — 병실뿐 아니라 화장실/복도/공용공간/대기실 등
            // 모든 구역(zone)을 대상으로 무작위 발생시킨다 (센서 커버리지 확장 반영)
            // type: 'fall' | 'breath' | 'inactivity' | 'sensor'
            triggerRandomAlarm: (type) => {
                const hospital = get().hospital;
                const candidates = [];
                for (const floor of hospital.floors) {
                    for (const room of floor.rooms) {
                        // "센서 없음"으로 지정한 방(센서 0개)에는 애초에 센서가 없다는
                        // 뜻이므로 테스트 알람 대상에서도 제외한다 (작성자: 김하정 · 지기석, 260725 피드백 반영).
                        if (room.status.room === "unmonitored") continue;
                        for (const zone of room.zones) {
                            if (zone.status !== "normal") continue;
                            // 공석 침대도 후보에서 제외하지 않는다 — triggerAlarm이 공석에서는
                            // 자동으로 "이상탐지"로 표시해주므로, 테스트 버튼으로도 그 동작을
                            // 그대로 확인할 수 있어야 한다 (작성자: 김하정 · 지기석, 260726 피드백 반영).
                            candidates.push({ floorId: floor.id, roomId: room.id, zoneId: zone.id });
                        }
                    }
                }
                if (candidates.length === 0) return;
                const pick = candidates[Math.floor(Math.random() * candidates.length)];
                get().triggerAlarm(pick.floorId, pick.roomId, pick.zoneId, type);
            },

            // resolution: 'confirmed'(정상 해제) | 'false_alarm'(오탐) — 2단계로 단순화됨.
            // "센서 이상 확인"은 더 이상 별도의 처리 액션이 아니지만, 오탐은 실제로 레이더
            // 센서 자체의 오작동/오검지일 가능성이 높으므로, 오탐으로 처리될 때마다 해당
            // 구역(zone)의 "누적 오탐(센서 오류 의심) 횟수"를 함께 적립해 둔다. 특정 존에서
            // 이 수치가 유독 높다면 그 센서 장비를 점검해야 한다는 신호로 활용할 수 있다.
            resolveAlarm: (alarmId, resolution = "confirmed") => {
                set((s) => {
                    const alarm = s.alarms.find((a) => a.id === alarmId);
                    if (!alarm) return {};
                    const hospital = cloneHospital(s.hospital);
                    const found = findRoom(hospital, alarm.floorId, alarm.roomId);
                    if (found) {
                        const zone = found.room.zones.find((z) => z.id === alarm.zoneId);
                        if (zone) {
                            zone.status = "normal";
                            zone.alarmType = null;
                            if (resolution === "false_alarm") {
                                zone.sensorErrorCount = (zone.sensorErrorCount || 0) + 1;
                            }
                        }
                        // triggerAlarm과 동일한 이유로 "센서 없음" 수동 지정은 유지한다.
                        if (found.room.status.room !== "unmonitored") {
                            found.room.status.room = worstStatus(found.room.zones);
                        }
                    }
                    return {
                        hospital,
                        alarms: removeAlarm(s.alarms, alarmId),
                        eventLog: logResolvedEvent(s.eventLog, alarm, resolution),
                    };
                });
            },

            resolveAllForRoom: (floorId, roomId, resolution = "confirmed") => {
                const targets = get().alarms.filter((a) => a.floorId === floorId && a.roomId === roomId);
                targets.forEach((a) => get().resolveAlarm(a.id, resolution));
            },

            // 알람 "확인(ACK)" — 처리 완료(정상해제/오탐/센서이상)와는 별개로,
            // 담당자가 알람을 인지했다는 표시만 남긴다. (알람 관리 요구사항: 실시간 알람 목록 + ACK)
            ackAlarm: (alarmId) => {
                set((s) => ({
                    alarms: s.alarms.map((a) => (a.id === alarmId ? { ...a, acked: true } : a)),
                }));
            },

            // ---- 환자 병실/병상 이동 (환자 관리: 호실 배정) ----
            // 대상 병상이 이미 다른 환자로 차 있으면 이동하지 않는다.
            movePatient: (fromFloorId, fromRoomId, fromBedId, toFloorId, toRoomId, toBedId) => {
                set((s) => {
                    const hospital = cloneHospital(s.hospital);
                    const from = findRoom(hospital, fromFloorId, fromRoomId);
                    const to = findRoom(hospital, toFloorId, toRoomId);
                    if (!from || !to) return {};

                    const fromBed = from.room.beds.find((b) => b.id === fromBedId);
                    const toBed = to.room.beds.find((b) => b.id === toBedId);
                    if (!fromBed || !toBed || !fromBed.patient || toBed.patient) return {};

                    toBed.patient = fromBed.patient;
                    fromBed.patient = null;

                    // updateBedPatient(퇴실)와 동일한 원칙 — 환자가 빠져나가 공석이 된 원래
                    // 침대에 진행 중인 알람이 있었다면 "이상탐지"로 다시 표시한다
                    // (작성자: 김하정 · 지기석, 260726 피드백 반영).
                    const { alarms, eventLog } = relabelAlarmsForVacatedZone(fromBed.zoneId, s.alarms, s.eventLog);

                    return { hospital, alarms, eventLog };
                });
            },

            // ---- 사용자 및 권한 관리 (설정: mock CRUD, 실제 인증 연동 전) ----
            addUser: (user) => {
                set((s) => ({
                    users: [...s.users, { id: uid("user"), name: user.name || "", role: user.role || "간호사", email: user.email || "" }],
                }));
            },

            updateUser: (userId, patch) => {
                set((s) => ({
                    users: s.users.map((u) => (u.id === userId ? { ...u, ...patch } : u)),
                }));
            },

            removeUser: (userId) => {
                set((s) => ({ users: s.users.filter((u) => u.id !== userId) }));
            },

            // ---- 알림(소리/팝업) 설정 ----
            updateNotificationSettings: (patch) => {
                set((s) => ({ notificationSettings: { ...s.notificationSettings, ...patch } }));
            },

            // ---- 레이더 센서 연동 설정 (설정 > 데이터) ----
            updateSensorIntegration: (patch) => {
                set((s) => ({ sensorIntegration: { ...s.sensorIntegration, ...patch } }));
            },

            // 구역(zone)을 실제 물리 센서 장비의 고유 ID(시리얼/MAC 등)와 매핑한다.
            // deviceId가 비어 있으면 "미연동", 채워져 있으면 "연동됨"으로 표시된다.
            updateZoneDeviceId: (floorId, roomId, zoneId, deviceId) => {
                set((s) => {
                    const hospital = cloneHospital(s.hospital);
                    const found = findRoom(hospital, floorId, roomId);
                    if (!found) return {};
                    const zone = found.room.zones.find((z) => z.id === zoneId);
                    if (!zone) return {};
                    zone.deviceId = deviceId;
                    return { hospital };
                });
            },

            resetDemoData: () => {
                // 이전에는 이 키를 안 지워서, 데모 초기화를 눌러도 이벤트 폴링 커서가
                // 예전 값 그대로 남아 새 이벤트를 못 받는 문제가 있었다.
                localStorage.removeItem(LAST_EVENT_ID_KEY);
                set({
                    hospital: buildInitialHospital(),
                    selectedFloorId: "3F",
                    secondaryFloorId: null,
                    connectionStatus: "connected",
                    alarms: [],
                    eventLog: [],
                    users: buildInitialUsers(),
                    notificationSettings: { popup: true, sound: true },
                    sensorIntegration: { protocol: "mqtt", host: "", port: "", apiKey: "", autoReconnect: true },
                });
            },
        }),
        {
            name: "shcd-dashboard-v2",
            version: 6,
            // 브라우저에 이미 저장된 옛 데이터를 지금 규칙에 맞게 정리한다.
            migrate: (persisted) => {
                // 260730: 검증 없이 백엔드 구조 동기화를 반영하던 구간에서 불완전한 구조가
                // 한 번 저장되면(층이 비거나 방 polygon이 깨짐) 새로고침해도 계속 깨진 채로
                // 남아있던 사고가 있었다 — floors/roomPolygon이 유효하지 않으면 초기 시드로
                // 되돌려 자동 복구한다(활성 알람/이력 등 나머지 데이터는 그대로 유지).
                if (persisted?.hospital && !isValidHospitalStructure(persisted.hospital)) {
                    console.warn("[migrate] 저장된 병원 구조가 손상되어 초기 데이터로 복구합니다.");
                    persisted.hospital = buildInitialHospital();
                }

                const floors = persisted?.hospital?.floors;
                const emptyBedZoneIds = new Set();

                if (Array.isArray(floors)) {
                    for (const floor of floors) {
                        for (const room of floor.rooms || []) {
                            // 존(zone)에 kind("bed"/"toilet"/"shower" 등) 필드가 없는 옛 데이터를
                            // 채운다 (작성자: 김하정 · 지기석, 260725 피드백 반영 — 화장실이 병실마다 자동으로 끼워지던 걸
                            // 없앰). 침대 zoneId와 일치하면 "bed", 그 외에는 병실이면 "toilet"
                            // (예전엔 항상 정확히 1개였음), 공용 구역이면 "area"로 채운다.
                            const bedZoneIds = new Set((room.beds || []).map((b) => b.zoneId));
                            for (const zone of room.zones || []) {
                                if (!zone.kind) {
                                    zone.kind = bedZoneIds.has(zone.id) ? "bed" : room.type === "patient" ? "toilet" : "area";
                                }
                            }

                            // 환자 실명은 다루지 않는다는 원칙(작성자: 김하정 · 지기석, 260726 피드백 반영) 이전에 저장된
                            // 데이터에 남아있는 실명 필드를 지운다.
                            for (const bed of room.beds || []) {
                                if (bed.patient && "name" in bed.patient) delete bed.patient.name;
                                if (!bed.patient) emptyBedZoneIds.add(bed.zoneId);
                            }
                        }
                    }
                }

                // 알람/이력에는 "누가 겪은 일인지"를 담지 않는다는 원칙(작성자: 김하정 · 지기석, 260726 피드백 반영)
                // 이전에 저장된 데이터에 남아있는 patientName(실명)/patientCode(위치기반 코드)
                // 필드를 전부 지운다 — 실제 감지 대상과 배정된 환자가 다를 수 있어 알람을
                // 특정 환자에게 자동으로 귀속시키지 않기로 했다. 공석 침대를 가리키는
                // 낙상/호흡이상/움직임없음 알람은 "이상탐지"로 다시 표시한다.
                for (const list of [persisted?.alarms, persisted?.eventLog]) {
                    if (!Array.isArray(list)) continue;
                    for (const entry of list) {
                        delete entry.patientName;
                        delete entry.patientCode;
                        if (
                            isPatientVitalAlarmType(entry.type) &&
                            emptyBedZoneIds.has(entry.zoneId) &&
                            entry.typeLabel !== ANOMALY_LABEL
                        ) {
                            entry.typeLabel = ANOMALY_LABEL;
                        }
                    }
                }
                return persisted;
            },
            partialize: (s) => ({
                hospital: s.hospital,
                selectedFloorId: s.selectedFloorId,
                secondaryFloorId: s.secondaryFloorId,
                alarms: s.alarms,
                eventLog: s.eventLog,
                users: s.users,
                notificationSettings: s.notificationSettings,
                sensorIntegration: s.sensorIntegration,
            }),
        },
    ),
);
