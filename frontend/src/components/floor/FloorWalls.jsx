// (작성자: 김하정) 260722
// 기능: 모니터링 화면에서 저장된 벽(wall) 데이터를 SVG 선으로 그리는 읽기 전용
//       레이어(편집은 components/editor/WallLayer.jsx가 담당).
// 출력: 벽 폴리라인 목록.
// 사용: utils/structureGeometry.js의 pointsToString(정규화 좌표 → SVG points 문자열).
import { CANVAS_W, pointsToString } from "../../utils/structureGeometry";

// 관제 화면(Monitoring)에서 벽을 그대로 보여주는 읽기 전용 레이어 — 편집 기능은
// components/editor/WallLayer.jsx(Floor Editor 전용)에 있다.
function FloorWalls({ walls }) {
    if (!walls || walls.length === 0) return null;

    return (
        <g>
            {walls.map((wall) => (
                <polyline
                    key={wall.id}
                    points={pointsToString(wall.points)}
                    fill="none"
                    stroke="var(--wall-color, #6b7280)"
                    strokeWidth={Math.max(4, (wall.thickness || 0.006) * CANVAS_W)}
                    strokeLinecap="square"
                    strokeLinejoin="round"
                />
            ))}
        </g>
    );
}

export default FloorWalls;
