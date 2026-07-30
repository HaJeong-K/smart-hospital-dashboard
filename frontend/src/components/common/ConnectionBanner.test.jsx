// (작성자: 지기석) 260730
// 기능: 브라우저를 직접 열어 확인하지 못하는 대신, ConnectionBanner가
//       connectionStatus에 따라 실제로 렌더링/미렌더링되는지 jsdom으로 검증한다
//       (해결1의 시각적 요소 — 이전에는 이 컴포넌트 자체에 테스트가 전혀 없었다).
// 출력: 테스트 통과/실패 결과 — `npx vitest run`으로 실행.
import { describe, it, expect, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";

import ConnectionBanner from "./ConnectionBanner";
import { useDashboardStore } from "../../store/useDashboardStore";

beforeEach(() => {
    useDashboardStore.getState().resetDemoData();
});

describe("ConnectionBanner", () => {
    it("연결된 상태에서는 아무것도 렌더링하지 않는다", () => {
        const { container } = render(<ConnectionBanner />);
        expect(container.firstChild).toBeNull();
    });

    it("연결이 끊기면 눈에 띄는 경고 배너를 보여준다", () => {
        useDashboardStore.getState().markBackendUnreachable();

        render(<ConnectionBanner />);

        expect(screen.getByRole("alert")).toBeInTheDocument();
        expect(screen.getByText(/서버와 연결이 끊겼습니다/)).toBeInTheDocument();
    });

    it("끊긴 뒤 다시 연결되면 배너가 사라진다", () => {
        useDashboardStore.getState().markBackendUnreachable();
        const { rerender, container } = render(<ConnectionBanner />);
        expect(screen.getByRole("alert")).toBeInTheDocument();

        useDashboardStore.getState().markBackendReachable();
        rerender(<ConnectionBanner />);

        expect(container.firstChild).toBeNull();
    });
});
