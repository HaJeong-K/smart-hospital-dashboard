import { useState } from "react";

import RoomPolygon from "./RoomPolygon";
import RoomTooltip from "./RoomTooltip";

function RoomOverlay({

    rooms,

    statusFilter,

    onRoomClick,

    viewBox,

}) {

    // 필터가 선택된 상태에서는 방을 화면에서 아예 지우지 않고, 선택한 상태와
    // 일치하지 않는 방만 회색으로 흐리게 표시한다 — 배치도 전체 구조는 그대로 유지한 채
    // 원하는 상태만 눈에 띄도록 하기 위함 (필터 없음 = 전부 정상 표시).
    const hasFilter = statusFilter && statusFilter.size > 0;

    // 호버 팝업을 여기서 딱 하나만(마지막 자식으로) 그린다 — 개별 방(RoomPolygon)이
    // 각자 그리면 SVG 문서 순서상 뒤에 그려지는 다른 방에 가려질 수 있었다
    // (2026-07-26 피드백: 어떤 방을 호버해도 항상 맨 위에 보이도록 수정).
    const [hovered, setHovered] = useState(null);

    return (

        <>

            {

                rooms.map(room=>{

                    const dimmed = hasFilter && !statusFilter.has(room.status.room);

                    return (

                        <RoomPolygon

                            key={room.id}

                            room={room}

                            dimmed={dimmed}

                            onClick={()=>

                                onRoomClick(room)

                            }

                            onHoverStart={(r, x, y) => setHovered({ room: r, x, y })}

                            onHoverEnd={(id) => setHovered((prev) => (prev?.room.id === id ? null : prev))}

                        />

                    );

                })

            }

            {hovered && (
                <RoomTooltip room={hovered.room} x={hovered.x} y={hovered.y} viewBox={viewBox} />
            )}

        </>

    );

}

export default RoomOverlay;
