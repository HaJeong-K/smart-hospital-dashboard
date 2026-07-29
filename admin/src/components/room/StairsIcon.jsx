// (작성자: 김하정) 260722
// 기능: 계단 구조물을 평면도 위에 그리는 아이콘 컴포넌트.
// 출력: 구조물의 바운딩 박스 중앙에 정사각형으로 맞춘 계단 이미지.
// 사용: assets/icons/stairs.png(직접 그린 SVG 대신 제공받은 이미지 원본 사용),
//       utils/structureGeometry.js의 CANVAS_W/CANVAS_H.
import stairsIconSrc from "../../assets/icons/stairs.png";
import { CANVAS_W, CANVAS_H } from "../../utils/structureGeometry";

// room.type === "stairs"인 방 위에 겹쳐 그리는 계단 기호 — 사용자가 제공한 참고
// 아이콘(계단.png)을 그대로 사용한다(직접 그린 SVG 대체 없이 이미지 원본을 씀).
// 방 폴리곤의 바운딩 박스 중심에 정사각형으로 맞춰 배치하고, 라이트 모드에서는
// 원본(검정 선) 그대로, 다크 모드에서는 CSS(.raster-structure-icon)에서
// filter:invert(1)로 흰 선으로 반전해서 보이도록 한다.
function StairsIcon({ room }) {
    const xs = room.polygon.map(([x]) => x * CANVAS_W);
    const ys = room.polygon.map(([, y]) => y * CANVAS_H);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    const width = maxX - minX;
    const height = maxY - minY;
    if (width <= 0 || height <= 0) return null;

    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    const size = Math.min(width, height) * 0.75;

    return (
        <image
            className="raster-structure-icon"
            href={stairsIconSrc}
            x={cx - size / 2}
            y={cy - size / 2}
            width={size}
            height={size}
            preserveAspectRatio="xMidYMid meet"
            pointerEvents="none"
        />
    );
}

export default StairsIcon;
