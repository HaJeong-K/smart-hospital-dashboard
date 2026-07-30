// (작성자: 김하정) 260713 최초 작성, 지속 확장
// 기능: store/useDashboardStore.js의 알람 발생/해제(triggerRandomAlarm 등) 동작이
//       올바른지 검증하는 자동화 테스트 — "센서 없음" 방 제외 규칙 등도 함께 검증한다.
// 출력: 테스트 통과/실패 결과 — `npx vitest run`으로 실행.
// 사용 라이브러리: vitest(describe/it/expect/beforeEach).
import { describe, it, expect, beforeEach } from "vitest";
import { useDashboardStore } from "./useDashboardStore";

// 시드 데이터(3F/301)에 실제로 배정된 환자 1명을 기준으로 결정적(non-random) 테스트를 구성한다.
// (data/floorsData.js: buildSeedRooms("3F") 참고 — "301"은 1인실, 환자 1명 배정됨)

beforeEach(() => {
    useDashboardStore.getState().resetDemoData();
});

describe("triggerRandomAlarm", () => {
    it("활성 알람과 이벤트 로그를 하나씩 추가한다", () => {
        useDashboardStore.getState().triggerRandomAlarm("fall");

        const state = useDashboardStore.getState();
        expect(state.alarms.length).toBe(1);
        expect(state.eventLog.length).toBe(1);
        expect(state.eventLog[0].action).toBe("occurred");
        expect(state.eventLog[0].type).toBe("fall");
        expect(state.alarms[0].acked).toBe(false);
    });
});

describe("triggerAlarm", () => {
    it("낙상 알람 발생 시 해당 병상 환자의 누적 낙상 횟수가 1 증가한다", () => {
        const before = useDashboardStore
            .getState()
            .hospital.floors.find((f) => f.id === "3F")
            .rooms.find((r) => r.id === "301").beds[0].patient.fallCount;

        useDashboardStore.getState().triggerAlarm("3F", "301", "301__bed1", "fall");

        const after = useDashboardStore
            .getState()
            .hospital.floors.find((f) => f.id === "3F")
            .rooms.find((r) => r.id === "301").beds[0].patient.fallCount;

        expect(after).toBe(before + 1);
    });

    it("room.status.room이 발생한 알람의 심각도로 갱신된다", () => {
        useDashboardStore.getState().triggerAlarm("3F", "301", "301__bed1", "fall");

        const room = useDashboardStore
            .getState()
            .hospital.floors.find((f) => f.id === "3F")
            .rooms.find((r) => r.id === "301");

        expect(room.status.room).toBe("danger");
    });

    it("이미 처리 중(미해제)인 구역에 같은 zoneId로 다시 발생시켜도 알람이 중복 생성되지 않는다", () => {
        useDashboardStore.getState().triggerAlarm("3F", "301", "301__bed1", "fall");
        useDashboardStore.getState().triggerAlarm("3F", "301", "301__bed1", "inactivity");

        const state = useDashboardStore.getState();
        expect(state.alarms.length).toBe(1);
        expect(state.eventLog.length).toBe(1);
    });

    it("해제된 뒤에는 같은 구역에서 다시 알람이 발생할 수 있다", () => {
        useDashboardStore.getState().triggerAlarm("3F", "301", "301__bed1", "fall");
        const alarmId = useDashboardStore.getState().alarms[0].id;
        useDashboardStore.getState().resolveAlarm(alarmId, "confirmed");

        useDashboardStore.getState().triggerAlarm("3F", "301", "301__bed1", "fall");

        const state = useDashboardStore.getState();
        expect(state.alarms.length).toBe(1);
    });

    it("'센서 없음'으로 수동 지정된 방은 알람이 발생해도 대표 상태가 유지된다", () => {
        useDashboardStore.setState((s) => {
            const hospital = structuredClone(s.hospital);
            const room = hospital.floors.find((f) => f.id === "3F").rooms.find((r) => r.id === "301");
            room.status.room = "unmonitored";
            return { hospital };
        });

        useDashboardStore.getState().triggerAlarm("3F", "301", "301__bed1", "fall");

        const room = useDashboardStore
            .getState()
            .hospital.floors.find((f) => f.id === "3F")
            .rooms.find((r) => r.id === "301");

        expect(room.status.room).toBe("unmonitored");
    });
});

describe("ackAlarm", () => {
    it("확인 처리해도 활성 알람 목록에서는 사라지지 않고 acked만 true가 된다", () => {
        useDashboardStore.getState().triggerRandomAlarm("fall");
        const alarmId = useDashboardStore.getState().alarms[0].id;

        useDashboardStore.getState().ackAlarm(alarmId);

        const state = useDashboardStore.getState();
        expect(state.alarms.length).toBe(1);
        expect(state.alarms[0].acked).toBe(true);
    });
});

describe("resolveAlarm", () => {
    it("정상 해제 시 알람 목록에서 제거되고 zone 상태가 normal로 돌아간다", () => {
        useDashboardStore.getState().triggerAlarm("3F", "301", "301__bed1", "fall");
        const alarmId = useDashboardStore.getState().alarms[0].id;

        useDashboardStore.getState().resolveAlarm(alarmId, "confirmed");

        const state = useDashboardStore.getState();
        expect(state.alarms.length).toBe(0);
        expect(state.eventLog[0].action).toBe("resolved");
        expect(state.eventLog[0].resolution).toBe("confirmed");

        const room = state.hospital.floors.find((f) => f.id === "3F").rooms.find((r) => r.id === "301");
        expect(room.status.room).toBe("normal");
    });

    it("오탐 처리 시 해당 zone의 sensorErrorCount가 누적된다", () => {
        useDashboardStore.getState().triggerAlarm("3F", "301", "301__bed1", "fall");
        const alarmId = useDashboardStore.getState().alarms[0].id;

        useDashboardStore.getState().resolveAlarm(alarmId, "false_alarm");

        const room = useDashboardStore
            .getState()
            .hospital.floors.find((f) => f.id === "3F")
            .rooms.find((r) => r.id === "301");
        const zone = room.zones.find((z) => z.id === "301__bed1");

        expect(zone.sensorErrorCount).toBe(1);
        expect(zone.status).toBe("normal");
    });

    it("해제 시에도 '센서 없음' 수동 지정은 유지된다", () => {
        useDashboardStore.getState().triggerAlarm("3F", "301", "301__bed1", "fall");
        const alarmId = useDashboardStore.getState().alarms[0].id;

        // 알람이 활성 상태인 도중, 관리자가 Room Property에서 이 방을 "센서 없음"으로
        // 수동 지정했다고 가정한다.
        useDashboardStore.setState((s) => {
            const hospital = structuredClone(s.hospital);
            const room = hospital.floors.find((f) => f.id === "3F").rooms.find((r) => r.id === "301");
            room.status.room = "unmonitored";
            return { hospital };
        });

        useDashboardStore.getState().resolveAlarm(alarmId, "confirmed");

        const room = useDashboardStore
            .getState()
            .hospital.floors.find((f) => f.id === "3F")
            .rooms.find((r) => r.id === "301");

        expect(room.status.room).toBe("unmonitored");
    });
});

// addZoneToRoom은 관리자 앱이 완전히 분리되며 admin/src/store/useAdminStore.js로
// 옮겨갔다(260730) — 이 스토어에는 더 이상 없으므로 관련 테스트도 함께 옮겨졌다.
describe("removeZoneFromRoom", () => {
    it("bed가 아닌 존(화장실)을 제거하면 zones에서 사라진다", () => {
        useDashboardStore.getState().removeZoneFromRoom("3F", "301", "301__toilet");

        const room = useDashboardStore
            .getState()
            .hospital.floors.find((f) => f.id === "3F")
            .rooms.find((r) => r.id === "301");

        expect(room.zones.some((z) => z.id === "301__toilet")).toBe(false);
    });

    it("환자가 배정된 침상(bed) 존은 제거되지 않는다", () => {
        const before = useDashboardStore
            .getState()
            .hospital.floors.find((f) => f.id === "3F")
            .rooms.find((r) => r.id === "301").zones.length;

        useDashboardStore.getState().removeZoneFromRoom("3F", "301", "301__bed1");

        const room = useDashboardStore
            .getState()
            .hospital.floors.find((f) => f.id === "3F")
            .rooms.find((r) => r.id === "301");

        expect(room.zones.length).toBe(before);
    });
});

describe("triggerRandomAlarm - 센서 없음(unmonitored) 방 제외", () => {
    it("모든 방이 unmonitored면 알람 후보가 없어 아무 알람도 발생하지 않는다", () => {
        useDashboardStore.setState((s) => ({
            hospital: {
                ...s.hospital,
                floors: [
                    {
                        id: "TEST",
                        name: "TEST",
                        rooms: [
                            {
                                id: "t1",
                                roomNo: "t1",
                                type: "other",
                                beds: [],
                                sensors: [],
                                zones: [{ id: "t1__area", kind: "area", status: "normal", alarmType: null }],
                                status: { room: "unmonitored" },
                            },
                        ],
                    },
                ],
            },
        }));

        useDashboardStore.getState().triggerRandomAlarm("fall");

        const state = useDashboardStore.getState();
        expect(state.alarms.length).toBe(0);
        expect(state.eventLog.length).toBe(0);
    });
});

describe("movePatient", () => {
    it("환자를 공석 병상으로 이동시키고 원래 병상은 공석이 된다", () => {
        // 3F/304는 3인실이고 세 번째 침상(304__bed3)이 시드 데이터상 공석이다.
        const store = useDashboardStore.getState();
        const sourceBed = store.hospital.floors.find((f) => f.id === "3F").rooms.find((r) => r.id === "301").beds[0];
        const patientId = sourceBed.patient.id;

        store.movePatient("3F", "301", sourceBed.id, "3F", "304", "304__bed3");

        const state = useDashboardStore.getState();
        const sourceRoom = state.hospital.floors.find((f) => f.id === "3F").rooms.find((r) => r.id === "301");
        const targetRoom = state.hospital.floors.find((f) => f.id === "3F").rooms.find((r) => r.id === "304");

        expect(sourceRoom.beds[0].patient).toBeNull();
        expect(targetRoom.beds[2].patient.id).toBe(patientId);
    });

    it("대상 병상이 이미 차 있으면 이동하지 않는다", () => {
        const store = useDashboardStore.getState();
        // 301(공석 아님) -> 302(이미 환자가 있는 1인실 bed1)로 이동 시도
        store.movePatient("3F", "301", "301__bed1", "3F", "302", "302__bed1");

        const state = useDashboardStore.getState();
        const sourceRoom = state.hospital.floors.find((f) => f.id === "3F").rooms.find((r) => r.id === "301");
        // 이동이 거부되었으므로 원래 환자가 그대로 남아있어야 한다
        expect(sourceRoom.beds[0].patient).not.toBeNull();
    });
});
