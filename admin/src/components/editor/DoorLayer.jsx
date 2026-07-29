// (작성자: 지기석) 260722
// 기능: Floor Editor에서 기존에 그려둔 문(door)을 표시하고 선택/삭제할 수 있게 하는
//       레이어(새 문 생성 자체는 EditorCanvas.jsx가 처리).
// 출력: 문 기호(SVG path) 목록 — 선택된 문은 파란색으로 강조.
// 사용: utils/structureGeometry.js의 getDoorGeometry.
import { getDoorGeometry } from "../../utils/structureGeometry";

// 모니터링 화면(FloorDoors.jsx)과 동일하게 --wall-color CSS 변수를 쓴다(벽/사각형 벽과
// 통일, 작성자: 지기석, 260725 피드백 반영 — 예전엔 하드코딩된 헥스값이라 다크 모드에서 안 밝아졌다).
// 선택 시에만 파란색으로 바뀐다.
const DOOR_COLOR = "var(--wall-color, #6b7280)";
const DOOR_COLOR_ACTIVE = "#3b82f6";

// 문은 항상 벽 위에 스냅되어 생성되므로(EditorCanvas의 door 모드 참고), 방/벽과 달리
// 자유롭게 드래그 이동시키지 않는다 — 위치를 바꾸려면 삭제 후 원하는 지점에 다시 찍는다.
// 선택(클릭) + 삭제(Delete 키, EditorCanvas에서 처리)만 지원한다.
function DoorLayer({ doors, selectedDoor, setSelectedDoor }) {
    return (
        <g>
            {doors.map((door) => {
                const { hinge, glyphPath } = getDoorGeometry(door);
                const active = selectedDoor?.id === door.id;
                const color = active ? DOOR_COLOR_ACTIVE : DOOR_COLOR;

                return (
                    <g
                        key={door.id}
                        onClick={(e) => {
                            e.stopPropagation();
                            setSelectedDoor(door);
                        }}
                        style={{ cursor: "pointer" }}
                    >
                        {/* 경첩→문짝→열림 궤적을 하나의 매끄러운 선(hook 모양)으로 표현
                            (참고 이미지 door.png와 동일한 형태) */}
                        <path
                            d={glyphPath}
                            fill="none"
                            stroke={color}
                            strokeWidth={active ? 5.5 : 5}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                        />
                        {/* 클릭 판정 영역(선이 얇아 선택하기 어려운 문제 보완) */}
                        <circle cx={hinge.x} cy={hinge.y} r="9" fill="transparent" />
                    </g>
                );
            })}
        </g>
    );
}

export default DoorLayer;
