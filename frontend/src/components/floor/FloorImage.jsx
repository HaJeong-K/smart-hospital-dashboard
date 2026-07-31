// (작성자: 김하정) 260713 최초 작성, 260722 격자 배경 placeholder 추가
// 기능: 층의 평면도 배경 이미지를 그리거나, 이미지가 없을 때 대체 배경을 그린다.
// 출력: 업로드된 평면도 이미지, 또는 격자무늬/단색 배경(Floor Editor는 격자 켬,
//       모니터링 화면은 격자 끔).
// 사용: react의 useState(이미지 로드 실패 감지), utils/structureGeometry.js의
//       CANVAS_W/CANVAS_H(캔버스 크기 기준값).
import { useState } from "react";
import { CANVAS_W, CANVAS_H } from "../../utils/structureGeometry";

// 평면도 이미지가 없거나 로드에 실패하면(404 등) 깨진 이미지 아이콘 대신
// 은은한 격자 placeholder를 대신 표시한다.
// showGrid=false로 두면 격자 무늬 없이 배경색만 표시한다 — Monitoring(관제) 화면은
// 평면도를 "그릴 때"와 달리 격자가 시야를 어지럽히기만 해서 꺼둔다 (작성자: 김하정, 260722 피드백 반영).
function FloorImage({ floor, showGrid = true }) {
    const src = floor.floorMap?.src;
    const [error, setError] = useState(false);

    if (!src || error) {
        return (
            <g>
                <rect x="0" y="0" width={CANVAS_W} height={CANVAS_H} fill="var(--map-background)" />
                {showGrid && (
                    <>
                        <pattern id="floor-grid" width="40" height="40" patternUnits="userSpaceOnUse">
                            <path d="M 40 0 L 0 0 0 40" fill="none" stroke="var(--border)" strokeWidth="1" />
                        </pattern>
                        <rect x="0" y="0" width={CANVAS_W} height={CANVAS_H} fill="url(#floor-grid)" />
                    </>
                )}
            </g>
        );
    }

    return (
        // (지기석, 260730 재검토) preserveAspectRatio="none"은 캔버스 비율(10:7)에
        // 안 맞는 실제 도면 스캔본을 강제로 늘려서, 알람 위치를 찾는 기준이 되는
        // 평면도 자체가 실제와 어긋나 보이게 만들었다 — admin/EditorCanvas.jsx와
        // 동일하게 "xMidYMid meet"으로 바꿔 원본 비율을 유지한다.
        <image
            href={src}
            x="0"
            y="0"
            width={CANVAS_W}
            height={CANVAS_H}
            preserveAspectRatio="xMidYMid meet"
            onError={() => setError(true)}
        />
    );
}

export default FloorImage;
