// (작성자: 지기석) 260730
// 기능: useSensorEventPolling 훅이 실제로 fetch 성공/실패에 따라 connectionStatus를
//       바꾸는지(해결1), 백엔드 max_id가 로컬 커서보다 작을 때 커서를 리셋하는지
//       (해결4) 검증한다. fetch를 흉내 낸 뒤 실제 훅 코드를 렌더링해 동작시킨다 —
//       "이럴 것이다"가 아니라 실제로 실행해서 확인하는 테스트다.
// 출력: 테스트 통과/실패 결과 — `npx vitest run`으로 실행.
// 사용 라이브러리: vitest(describe/it/expect/vi), @testing-library/react(renderHook/waitFor).
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";

import useSensorEventPolling from "./useSensorEventPolling";
import { useDashboardStore } from "../store/useDashboardStore";
import { LAST_EVENT_ID_KEY } from "../constants/storageKeys";

function jsonRes(body, ok = true) {
    return Promise.resolve({ ok, status: ok ? 200 : 500, json: () => Promise.resolve(body) });
}

beforeEach(() => {
    useDashboardStore.getState().resetDemoData();
});

afterEach(() => {
    vi.unstubAllGlobals();
});

describe("useSensorEventPolling — 연결 상태 반영 (해결1)", () => {
    it("연속 폴링 실패가 이어지면 connectionStatus가 disconnected로 바뀐다", async () => {
        vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new Error("network down"))));

        const { unmount } = renderHook(() => useSensorEventPolling(20));

        await waitFor(
            () => expect(useDashboardStore.getState().connectionStatus).toBe("disconnected"),
            { timeout: 2000 },
        );

        unmount();
    });

    it("끊긴 상태에서 폴링이 성공하면 connectionStatus가 connected로 돌아온다", async () => {
        useDashboardStore.getState().markBackendUnreachable();
        vi.stubGlobal(
            "fetch",
            vi.fn((url) => (String(url).includes("max-id") ? jsonRes({ max_id: 0 }) : jsonRes([]))),
        );

        const { unmount } = renderHook(() => useSensorEventPolling(20));

        await waitFor(
            () => expect(useDashboardStore.getState().connectionStatus).toBe("connected"),
            { timeout: 2000 },
        );

        unmount();
    });
});

describe("useSensorEventPolling — since_id 커서 리셋 (해결4)", () => {
    it("백엔드 max_id가 로컬 캐시보다 작으면 커서를 리셋하고 이후 이벤트를 정상 반영한다", async () => {
        // 이전 세션에서 이미 49번까지 봤다고 캐시된 상태를 흉내낸다.
        localStorage.setItem(LAST_EVENT_ID_KEY, "49");

        vi.stubGlobal(
            "fetch",
            vi.fn((url) => {
                const u = String(url);
                if (u.includes("max-id")) return jsonRes({ max_id: 2 }); // DB가 재구성되어 최대 id가 2로 줄어듦
                if (u.includes("since_id=0")) {
                    return jsonRes([
                        { id: 1, floor_id: "3F", room_id: "301", zone_id: "301__bed1", alarm_type: "fall" },
                    ]);
                }
                // 커서가 리셋되지 않았다면 since_id=49로 요청이 갈 것이다 — 빈 배열을 줘서
                // 리셋 실패 시 아래 alarms 검증이 실패하도록 한다.
                return jsonRes([]);
            }),
        );

        const { unmount } = renderHook(() => useSensorEventPolling(20));

        await waitFor(
            () => {
                const state = useDashboardStore.getState();
                expect(state.alarms.some((a) => a.zoneId === "301__bed1")).toBe(true);
            },
            { timeout: 2000 },
        );

        expect(localStorage.getItem(LAST_EVENT_ID_KEY)).toBe("1");

        unmount();
    });
});
