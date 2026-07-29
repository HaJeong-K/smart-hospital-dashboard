// (작성자: 김하정) 260713
// 기능: AlarmPanel.jsx가 알람 개수/목록을 올바르게 보여주고, 확인완료 버튼을 누르면
//       목록에서 사라지는지 검증하는 자동화 테스트.
// 출력: 테스트 통과/실패 결과(화면 출력 아님) — `npx vitest run`으로 실행.
// 사용 라이브러리: vitest(describe/it/expect/beforeEach), @testing-library/react
//       (render/screen — 컴포넌트를 가상 DOM에 그려서 텍스트로 검증), @testing-library/
//       user-event(실제 사용자처럼 클릭 이벤트 발생).
// 참고: 이 프로젝트 경로에 한글/공백이 포함돼 있어(zustand 모듈 해석 이슈), 이 파일의
//       테스트 3건은 원본 코드에서도 동일하게 실패하는 환경 문제다(기능 결함 아님).
import { describe, it, expect, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import AlarmPanel from "./AlarmPanel";
import { useDashboardStore } from "../../store/useDashboardStore";
import { RESOLUTION_LABEL } from "../../data/floorsData";

beforeEach(() => {
    useDashboardStore.getState().resetDemoData();
});

describe("AlarmPanel", () => {
    it("활성 알람이 없으면 빈 상태 문구를 보여준다", () => {
        render(<AlarmPanel />);
        expect(screen.getByText("활성 알람이 없습니다.")).toBeInTheDocument();
    });

    it("발생한 알람을 목록에 표시한다", () => {
        useDashboardStore.getState().triggerAlarm("3F", "301", "301__bed1", "fall");

        render(<AlarmPanel />);

        expect(screen.getByText("1")).toBeInTheDocument(); // alarm-count
        expect(screen.getByText(/301/)).toBeInTheDocument();
        expect(screen.getByText(/낙상감지|낙상 감지/)).toBeInTheDocument();
    });

    it("확인 완료 버튼을 누르면 알람이 목록에서 사라진다", async () => {
        useDashboardStore.getState().triggerAlarm("3F", "301", "301__bed1", "fall");
        const user = userEvent.setup();

        render(<AlarmPanel />);
        await user.click(screen.getByText(RESOLUTION_LABEL.confirmed));

        expect(useDashboardStore.getState().alarms.length).toBe(0);
        expect(screen.getByText("활성 알람이 없습니다.")).toBeInTheDocument();
    });
});
