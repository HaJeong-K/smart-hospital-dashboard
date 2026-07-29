// (작성자: 김하정) 260713 최초 작성, 260726 클릭 기능 제거(환자 정보 패널 삭제에 따라)
// 기능: 방 하나를 SVG 다각형(polygon)으로 그리고, 상태 색·호버 시 강조 표시를 담당.
// 출력: 상태색이 채워진 다각형 + 호실 이름 라벨(RoomLabel). 클릭 기능은 없다 —
//       예전에는 클릭하면 환자 정보 패널에 상세가 떴지만, 그 패널이 삭제되면서
//       클릭이 아무 동작도 하지 않게 돼 커서 모양(cursor:pointer)도 함께 없앴다
//       (2026-07-30 피드백).
// 사용: react의 useState(호버 여부), data/floorsData.js의 STATUS_META(상태별 색),
//       components/room/RoomLabel.jsx.
import { useState } from "react";

import RoomLabel from "./RoomLabel";
import { STATUS_META } from "../../data/floorsData";

// 호버 팝업(RoomTooltip)은 여기서 직접 그리지 않고, 부모(RoomOverlay)에 위치만
// 알려주고 그쪽에서 대신 그리게 한다 — SVG는 나중에 그려진 요소가 위에 쌓이는 문서
// 순서 기반 스태킹이라, 각 방의 <g> 안에서 그리면 리스트 뒤쪽에 있는 다른 방 폴리곤에
// 가려질 수 있었다(작성자: 김하정, 260726 피드백 반영). RoomOverlay가 모든 방을 그린 다음 마지막에
// 툴팁 하나만 그리면 어떤 방을 호버해도 항상 맨 위에 보인다.
function RoomPolygon({

    room,

    dimmed,

    onHoverStart,

    onHoverEnd,

}) {

    const [hover,setHover]=useState(false);

    const points = room.polygon
        .map(([x,y])=>`${x*1000},${y*700}`)
        .join(" ");

    // 색은 STATUS_META를 그대로 따른다 — "센서 없음"을 직접 고른 경우에만 회색이고,
    // 병실인지 아닌지는 색과 무관하다(작성자: 김하정, 260725 피드백 반영: 병실/병실아님 구분과 색상은
    // 분리). fill은 SVG 프레젠테이션 속성이라 클래스 기반 CSS(.room.normal polygon 등)가
    // 있으면 그쪽이 항상 이긴다 — layout.css에서 그 하드코딩된 규칙을 제거해서 여기
    // 로직이 실제로 적용되게 했다.
    const fillColor = dimmed ? "var(--room-dimmed)" : STATUS_META[room.status.room]?.color;

    const centerX=
        room.polygon.reduce((a,b)=>a+b[0],0)
        /room.polygon.length;

    const centerY=
        room.polygon.reduce((a,b)=>a+b[1],0)
        /room.polygon.length;

    const handleEnter = () => {
        setHover(true);
        onHoverStart?.(room, centerX * 1000, centerY * 700);
    };

    const handleLeave = () => {
        setHover(false);
        onHoverEnd?.(room.id);
    };

    return(

        <g

            className={`room ${room.status.room} ${dimmed ? "dimmed" : ""}`}

            onMouseEnter={handleEnter}

            onMouseLeave={handleLeave}

        >

            <polygon

                points={points}

                fill={fillColor}

                stroke="var(--room-border)"

                strokeWidth={hover?5:2}

                opacity={hover?1:0.85}

            />

            <RoomLabel room={room}/>

        </g>

    );

}

export default RoomPolygon;
