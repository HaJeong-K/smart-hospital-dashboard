// 벽(wall)/문(door) — 방(room)과 달리 센서·환자와 무관한 순수 "건물 구조" 요소.
// 방 폴리곤과 동일하게 좌표는 0~1 정규화 값으로 저장하고, 렌더링 시점(에디터/모니터링)에
// 캔버스 크기(1000x700)로 환산한다. 이 파일은 그 환산·문 기호(door glyph) 계산을
// 에디터(WallLayer/DoorLayer)와 모니터링 표시(FloorWalls/FloorDoors)가 공통으로 쓰도록 모아둔다.

export const CANVAS_W = 1000;
export const CANVAS_H = 700;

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
