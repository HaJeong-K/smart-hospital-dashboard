// (작성자: 지기석) 260730
// 기능: useHospitalStructurePolling도 useSensorEventPolling과 같은 이유로 실패를
//       조용히 삼켰던 훅이라, 같은 패턴(연속 실패 시 disconnected)이 실제로
//       동작하는지 확인한다(해결1의 두 번째 축).
// 출력: 테스트 통과/실패 결과 — `npx vitest run`으로 실행.
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";

import useHospitalStructurePolling from "./useHospitalStructurePolling";
import { useDashboardStore } from "../store/useDashboardStore";

beforeEach(() => {
    useDashboardStore.getState().resetDemoData();
});

afterEach(() => {
    vi.unstubAllGlobals();
});

describe("useHospitalStructurePolling — 연결 상태 반영 (해결1)", () => {
    it("연속 폴링 실패가 이어지면 connectionStatus가 disconnected로 바뀐다", async () => {
        vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new Error("network down"))));

        const { unmount } = renderHook(() => useHospitalStructurePolling(20));

        await waitFor(
            () => expect(useDashboardStore.getState().connectionStatus).toBe("disconnected"),
            { timeout: 2000 },
        );

        unmount();
    });

    it("204(저장된 구조 없음)는 정상 응답으로 취급해 connected를 유지한다", async () => {
        useDashboardStore.getState().markBackendUnreachable();
        vi.stubGlobal("fetch", vi.fn(() => Promise.resolve({ ok: false, status: 204 })));

        const { unmount } = renderHook(() => useHospitalStructurePolling(20));

        await waitFor(
            () => expect(useDashboardStore.getState().connectionStatus).toBe("connected"),
            { timeout: 2000 },
        );

        unmount();
    });
});
