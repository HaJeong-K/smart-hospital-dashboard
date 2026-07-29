// (작성자: 김하정) 260722
// 기능: 모니터링 화면에서 저장된 문(door) 데이터를 SVG 선으로 그리는 읽기 전용
//       레이어(편집은 components/editor/DoorLayer.jsx가 담당).
// 출력: 문 기호(경첩+문짝+열림궤적) SVG path 목록.
// 사용: utils/structureGeometry.js의 getDoorGeometry로 좌표 계산.
import { getDoorGeometry } from "../../utils/structureGeometry";

// 관제 화면(Monitoring)에서 문을 그대로 보여주는 읽기 전용 레이어 — 편집 기능은
// components/editor/DoorLayer.jsx(Floor Editor 전용)에 있다. 색은 벽(FloorWalls.jsx)과
// 같은 CSS 변수(--wall-color)를 써서 테마 전환 시 같이 바뀐다 — 예전에는 여기만
// 하드코딩된 헥스값이라 다크 모드에서 벽만 밝아지고 문은 그대로였다 (작성자: 김하정, 260725 피드백 반영).
function FloorDoors({ doors }) {
    if (!doors || doors.length === 0) return null;

    return (
        <g>
            {doors.map((door) => {
                const { glyphPath } = getDoorGeometry(door);
                return (
                    <path
                        key={door.id}
                        d={glyphPath}
                        fill="none"
                        stroke="var(--wall-color, #6b7280)"
                        strokeWidth="5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                    />
                );
            })}
        </g>
    );
}

export default FloorDoors;
