import { useState } from "react";

import RoomLabel from "./RoomLabel";
import RoomTooltip from "./RoomTooltip";
import { STATUS_META } from "../../data/floorsData";

function RoomPolygon({

    room,

    dimmed,

    onClick,

    viewBox,

}) {

    const [hover,setHover]=useState(false);

    const points = room.polygon
        .map(([x,y])=>`${x*1000},${y*700}`)
        .join(" ");

    // 색은 STATUS_META를 그대로 따른다 — "센서 없음"을 직접 고른 경우에만 회색이고,
    // 병실인지 아닌지는 색과 무관하다(2026-07-25 피드백: 병실/병실아님 구분과 색상은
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

    return(

        <g

            className={`room ${room.status.room} ${dimmed ? "dimmed" : ""}`}

            onMouseEnter={()=>setHover(true)}

            onMouseLeave={()=>setHover(false)}

            onClick={onClick}

            style={{

                cursor:"pointer",

            }}

        >

            <polygon

                points={points}

                fill={fillColor}

                stroke="var(--room-border)"

                strokeWidth={hover?5:2}

                opacity={hover?1:0.85}

            />

            <RoomLabel room={room}/>

            {

                hover&&(

                    <RoomTooltip

                        room={room}

                        x={centerX*1000}

                        y={centerY*700}

                        viewBox={viewBox}

                    />

                )

            }

        </g>

    );

}

export default RoomPolygon;
