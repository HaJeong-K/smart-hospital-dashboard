// (작성자: 김하정 · 지기석 공동) 260713
// 기능: data/floorsData.js의 rebuildRoomStructure(방 유형 변경 시 구조 재계산)가
//       공용공간을 병실로 바꿀 때 옛 구역 데이터를 남기지 않는지 검증하는 테스트.
// 출력: 테스트 통과/실패 결과 — `npx vitest run`으로 실행.
// 사용 라이브러리: vitest(describe/it/expect).
import { describe, it, expect } from "vitest";
import { rebuildRoomStructure } from "./floorsData";

describe("rebuildRoomStructure", () => {
    it("공용공간(area)을 병실(patient)로 바꾸면 옛 area 존이 남지 않는다", () => {
        const commonRoom = {
            id: "r1",
            roomNo: "창고",
            type: "patient", // RoomProperty가 select onChange 시점에 이미 type을 바꿔서 넘긴다
            polygon: [[0, 0], [0.1, 0], [0.1, 0.1], [0, 0.1]],
            beds: [],
            zones: [{ id: "r1__area", label: "공용공간", kind: "area", status: "normal", alarmType: null }],
            sensors: [{ id: "r1__area" }],
            status: { room: "normal" },
        };

        const result = rebuildRoomStructure(commonRoom);

        expect(result.zones.some((z) => z.kind === "area")).toBe(false);
        expect(result.zones.some((z) => z.kind === "bed")).toBe(true);
    });

    it("화장실/샤워장 같은 유효한 침대 외 존은 병실 전환 후에도 유지된다", () => {
        const room = {
            id: "r2",
            roomNo: "201",
            type: "patient",
            polygon: [[0, 0], [0.1, 0], [0.1, 0.1], [0, 0.1]],
            beds: [{ id: "r2__bed1", label: "1번 침대", zoneId: "r2__bed1", patient: null }],
            zones: [
                { id: "r2__bed1", label: "1번 침대", kind: "bed", status: "normal", alarmType: null },
                { id: "r2__toilet", label: "화장실", kind: "toilet", status: "normal", alarmType: null },
            ],
            sensors: [],
            status: { room: "normal" },
        };

        const result = rebuildRoomStructure(room);

        expect(result.zones.some((z) => z.kind === "toilet")).toBe(true);
    });
});
