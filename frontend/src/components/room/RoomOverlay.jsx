// (작성자: 김하정) 260713 최초 작성, 260726 호버 툴팁을 여기서 한 번만 그리도록 개선,
// 260726 클릭 기능 제거(환자 정보 패널 삭제에 따라)
// 기능: 층 하나의 모든 방(room)을 SVG로 그리고, 마우스 호버 상태를 관리해 툴팁을
//       띄우는 컴포넌트. 상태 필터가 켜져 있으면 조건에 안 맞는 방은 흐리게(dimmed)
//       표시한다.
// 출력: 방 폴리곤 목록 + 호버 중인 방의 툴팁(항상 최상단에 보이도록 마지막에 그림).
// 사용: react의 useState(호버 상태), components/room/{RoomPolygon,RoomTooltip}.jsx.
import { useState } from "react";

import RoomPolygon from "./RoomPolygon";
import RoomTooltip from "./RoomTooltip";

function RoomOverlay({

    rooms,

    statusFilter,

    viewBox,

}) {

    // 필터가 선택된 상태에서는 방을 화면에서 아예 지우지 않고, 선택한 상태와
    // 일치하지 않는 방만 회색으로 흐리게 표시한다 — 배치도 전체 구조는 그대로 유지한 채
    // 원하는 상태만 눈에 띄도록 하기 위함 (필터 없음 = 전부 정상 표시).
    const hasFilter = statusFilter && statusFilter.size > 0;

    // 호버 팝업을 여기서 딱 하나만(마지막 자식으로) 그린다 — 개별 방(RoomPolygon)이
    // 각자 그리면 SVG 문서 순서상 뒤에 그려지는 다른 방에 가려질 수 있었다
    // (작성자: 김하정, 260726 피드백 반영: 어떤 방을 호버해도 항상 맨 위에 보이도록 수정).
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
