// (작성자: 지기석) 260722
// 기능: 벽(wall)/문(door) — 방(room)과 달리 센서·환자와 무관한 순수 "건물 구조" 요소를
//       화면에 그리기 위한 좌표 계산만 모아둔 순수 함수 파일(화면을 직접 그리지 않음).
//       방 폴리곤과 동일하게 좌표는 0~1 정규화 값으로 저장하고, 렌더링 시점(에디터/모니터링)에
//       캔버스 크기(1000x700)로 환산한다.
// 출력: 화면 출력 없음 — 좌표 배열/SVG path 문자열을 계산해서 반환하면, 그걸 실제
//       <svg><polyline>/<path>로 그리는 건 호출하는 컴포넌트가 한다.
// 사용처: 에디터(components/editor/WallLayer.jsx, DoorLayer.jsx)와 실시간 모니터링
//       화면(components/floor/FloorWalls.jsx, FloorDoors.jsx)이 이 파일의 함수를
//       공통으로 불러다 쓴다 — 벽/문의 좌표 계산 로직이 두 곳에 중복되지 않도록 통일.
// 사용 함수: toCanvasPoints/pointsToString(0~1 정규화 좌표 → 실제 픽셀 좌표 변환),
//       getDoorGeometry(문 하나의 경첩·문짝·열림궤적을 건축 도면 스타일 SVG path로 계산 —
//       삼각함수(Math.cos/Math.sin)로 경첩을 중심으로 문짝이 90도 열린 위치를 구한다).

export const CANVAS_W = 1000;
export const CANVAS_H = 700;

// (지기석, 260730 재검토) 캔버스 관련 상수(격자 크기, 드래그로 방을 만들 때의 최소
// 크기)를 EditorCanvas.jsx에 따로 하드코딩해뒀었다 — CANVAS_W/CANVAS_H를 여러 파일에
// 흩어두다 겪었던 것과 같은 유형의 문제(260725 피드백)라, 같은 원칙으로 이 파일
// 하나로 모은다. SNAP_THRESHOLD(정렬 안내선 민감도)는 이미 utils/alignmentGuides.js
// 하나에 모여 있어 그대로 둔다.
export const EDITOR_GRID_SIZE = 20; // 캔버스 단위(1000x700 기준) — 격자 표시/스냅 간격
export const MIN_DRAWN_ROOM_SIZE = 8; // 캔버스 단위 — 실수로 클릭만 해도 방이 생기지 않도록 하는 최소 크기

export function toCanvasPoints(points) {
    return (points || []).map(([x, y]) => [x * CANVAS_W, y * CANVAS_H]);
}

export function pointsToString(points) {
    return toCanvasPoints(points)
        .map(([x, y]) => `${x},${y}`)
        .join(" ");
}

const DEFAULT_DOOR_WIDTH = 0.03; // 캔버스 폭(1000) 대비 비율 — 약 30 유닛(사람 한 명 지나갈 정도)

// 문 기호(door glyph) — 경첩(hinge)에서 벽과 수직 방향으로 뻗은 문짝(leaf) 직선과,
// 문짝이 닫힌 위치(벽을 따라)까지 이어지는 열림 궤적(호, arc)을 계산한다.
// 건축 도면에서 흔히 쓰는 표준 문 기호와 동일한 형태.
export function getDoorGeometry(door) {
    const hx = door.x * CANVAS_W;
    const hy = door.y * CANVAS_H;
    const w = (door.width || DEFAULT_DOOR_WIDTH) * CANVAS_W;
    const wallRad = (door.angle * Math.PI) / 180;
    const leafRad = wallRad + Math.PI / 2;

    const leafX = hx + Math.cos(leafRad) * w;
    const leafY = hy + Math.sin(leafRad) * w;

    const closedX = hx + Math.cos(wallRad) * w;
    const closedY = hy + Math.sin(wallRad) * w;

    return {
        hinge: { x: hx, y: hy },
        leafEnd: { x: leafX, y: leafY },
        closedEnd: { x: closedX, y: closedY },
        radius: w,
        // 경첩 → 문짝 끝 → 닫힘 위치를 잇는 부채꼴 호(quarter arc)
        arcPath: `M ${leafX} ${leafY} A ${w} ${w} 0 0 0 ${closedX} ${closedY}`,
        // 경첩→문짝→열림 궤적을 하나의 연속된 선(hook 모양)으로 그리기 위한 path.
        // 참고 이미지(door.png)처럼 점/파선 없이 매끄러운 단일 선으로 표현한다.
        glyphPath: `M ${hx} ${hy} L ${leafX} ${leafY} A ${w} ${w} 0 0 0 ${closedX} ${closedY}`,
    };
}
