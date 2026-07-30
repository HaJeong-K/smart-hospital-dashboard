// (작성자: 지기석) 260730
// 기능: 브라우저를 직접 열어 픽셀 단위로 확인하지 못하는 대신, 실제 <image> 엘리먼트에
//       preserveAspectRatio="xMidYMid meet"이 적용되는지(해결9 — 예전엔 "none"이라
//       평면도 이미지가 원본 비율 무시하고 캔버스 비율로 강제로 늘어났다) jsdom으로
//       검증한다. SVG 렌더 결과 자체는 이렇게 확인하고, 실제 화면에서 시각적으로
//       왜곡 없이 보이는지는 브라우저에서 눈으로 보는 게 가장 정확하다.
// 출력: 테스트 통과/실패 결과 — `npx vitest run`으로 실행.
import { describe, it, expect } from "vitest";
import { render } from "@testing-library/react";

import FloorImage from "./FloorImage";

describe("FloorImage", () => {
    it("floorMap.src가 있으면 원본 비율을 유지하는 preserveAspectRatio로 이미지를 그린다", () => {
        const floor = { floorMap: { src: "http://localhost:8000/uploads/test.png" } };
        const { container } = render(
            <svg>
                <FloorImage floor={floor} />
            </svg>,
        );

        const image = container.querySelector("image");
        expect(image).not.toBeNull();
        expect(image.getAttribute("href")).toBe(floor.floorMap.src);
        // 예전 값("none")으로 되돌아가는 회귀를 잡기 위한 테스트 — 이 값이 다시 "none"이
        // 되면 평면도가 원본 비율 무시하고 늘어나는 문제가 재발한다.
        expect(image.getAttribute("preserveAspectRatio")).toBe("xMidYMid meet");
    });

    it("src가 없으면 이미지 대신 격자 placeholder를 그린다", () => {
        const { container } = render(
            <svg>
                <FloorImage floor={{ floorMap: { src: null } }} />
            </svg>,
        );

        expect(container.querySelector("image")).toBeNull();
        expect(container.querySelector("pattern#floor-grid")).not.toBeNull();
    });

    it("showGrid=false면 격자 없이 배경색만 그린다(모니터링 화면용)", () => {
        const { container } = render(
            <svg>
                <FloorImage floor={{ floorMap: { src: null } }} showGrid={false} />
            </svg>,
        );

        expect(container.querySelector("pattern#floor-grid")).toBeNull();
        expect(container.querySelector("rect")).not.toBeNull();
    });
});
