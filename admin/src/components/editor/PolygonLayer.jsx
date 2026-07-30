// (작성자: 지기석) 260713 최초 작성, 260722 정렬 안내선 추가
// 기능: Floor Editor 캔버스에서 방(room) 폴리곤을 선택·통째로 이동·꼭짓점 드래그로
//       모양 변형·변(edge) 드래그로 크기조절하는 상호작용 전부를 담당.
// 출력: 방 폴리곤 목록(선택된 방은 꼭짓점 핸들 표시) + 다른 방과 줄이 맞을 때
//       나타나는 정렬 안내선.
// 사용: react의 useState/useRef/useEffect(드래그 상태, 좌표 변환 기준 DOM 참조),
//       utils/alignmentGuides.js의 findAlignmentGuide/findSizeMatchGuide(다른 방과
//       가까워지면 안내선 좌표를 계산해준다).
import { useEffect, useRef, useState } from "react";

import {
    SVG_WIDTH,
    SVG_HEIGHT,
    findAlignmentGuide,
    findSizeMatchGuide,
    oppositeEdgeCoord,
    clampEdgeCoord,
} from "../../utils/alignmentGuides";

// 방을 통째로 옮길 때, 다른 방/구조물과 경계(좌우상하)나 중심이 가까워지면 안내선만
// 표시한다(위치를 강제로 붙이지는 않음) — 같은 크기의 방을 나란히 배치할 때 자연스럽게
// 줄이 맞도록 도와준다 (작성자: 지기석, 260722 피드백 반영).
function PolygonLayer({ rooms, structures = [], selectedRoom, setRooms, setSelectedRoom }) {
    const [dragVertex, setDragVertex] = useState(null); // { roomId, index }
    const [dragRoom, setDragRoom] = useState(null); // { roomId }
    const [dragEdge, setDragEdge] = useState(null); // { roomId, edgeIndex, axis }
    const [guide, setGuide] = useState(null); // { x, y }

    // 좌표 변환 기준이 되는 <g> 참조.
    // 이 <g>는 EditorCanvas의 zoom/pan <g> 안쪽에 위치하므로,
    // 이 요소의 getScreenCTM()을 이용하면 zoom/pan 상태와 무관하게
    // 정확한 로컬(캔버스) 좌표를 얻을 수 있다.
    const groupRef = useRef(null);

    // 폴리곤 이동(drag) 시 이전 프레임의 로컬 좌표를 저장해
    // 델타(dx, dy)를 계산하기 위한 ref.
    const lastPointRef = useRef({ x: 0, y: 0 });

    /* ===========================
       화면 좌표 -> 캔버스 로컬 좌표 변환
    =========================== */
    const toLocalPoint = (clientX, clientY) => {
        const ctm = groupRef.current?.getScreenCTM();
        if (!ctm) return { x: 0, y: 0 };

        const point = new DOMPoint(clientX, clientY).matrixTransform(
            ctm.inverse()
        );
        return { x: point.x, y: point.y };
    };

    /* ===========================
       Room / Vertex 업데이트
    =========================== */
    const updateVertex = (roomId, index, x, y) => {
        setRooms((prev) =>
            prev.map((room) => {
                if (room.id !== roomId) return room;
                const polygon = [...room.polygon];
                polygon[index] = [
                    Math.max(0, Math.min(1, x / SVG_WIDTH)),
                    Math.max(0, Math.min(1, y / SVG_HEIGHT)),
                ];
                return { ...room, polygon };
            })
        );
    };

    // 변(edge) 중점 핸들을 드래그하면, 그 변을 이루는 두 꼭짓점만 "변에 수직인 축"으로
    // 함께 움직인다 — 가로 변(위/아래쪽)이면 세로(y)로, 세로 변(좌/우쪽)이면 가로(x)로만
    // 움직여서 해당 면(폭 또는 높이)만 늘어나거나 줄어든다. 반대쪽 변은 그대로 고정된다.
    // 이렇게 조정된 폭/높이가 다른 방·구조물과 같아지면 안내선을 띄운다(작성자: 지기석, 260722 피드백 반영).
    const updateEdge = (roomId, edgeIndex, axis, delta) => {
        setRooms((prev) => {
            const current = prev.find((r) => r.id === roomId);
            if (!current) return prev;

            const n = current.polygon.length;
            const i1 = edgeIndex;
            const i2 = (edgeIndex + 1) % n;
            // 반대쪽(고정된) 변을 넘어가면 폴리곤이 꼬이므로(자기교차), 그 좌표를
            // 최소 간격 이상 넘지 못하게 막는다.
            const axisIdx = axis === "y" ? 1 : 0;
            const opposite = oppositeEdgeCoord(current.polygon, i1, i2, axisIdx);
            const wasBelow = opposite === null ? null : current.polygon[i1][axisIdx] < opposite;
            const polygon = current.polygon.map(([x, y], idx) => {
                if (idx !== i1 && idx !== i2) return [x, y];
                if (axis === "y") {
                    return [x, clampEdgeCoord(y + delta / SVG_HEIGHT, opposite, wasBelow)];
                }
                return [clampEdgeCoord(x + delta / SVG_WIDTH, opposite, wasBelow), y];
            });

            const targets = [
                ...prev.filter((r) => r.id !== roomId).map((r) => r.polygon),
                ...structures.map((s) => s.polygon),
            ];
            const movingCoord = axis === "x" ? polygon[i1][0] * SVG_WIDTH : polygon[i1][1] * SVG_HEIGHT;
            setGuide(findSizeMatchGuide(polygon, targets, axis, movingCoord));

            return prev.map((r) => (r.id === roomId ? { ...r, polygon } : r));
        });
    };

    const moveRoom = (roomId, dx, dy) => {
        setRooms((prev) => {
            const current = prev.find((r) => r.id === roomId);
            if (!current) return prev;

            // 위치는 항상 마우스를 그대로 따라간다 — 스냅으로 억지로 당기지 않는다.
            const polygon = current.polygon.map(([x, y]) => [
                Math.max(0, Math.min(1, x + dx / SVG_WIDTH)),
                Math.max(0, Math.min(1, y + dy / SVG_HEIGHT)),
            ]);

            const targets = [
                ...prev.filter((r) => r.id !== roomId).map((r) => r.polygon),
                ...structures.map((s) => s.polygon),
            ];
            setGuide(findAlignmentGuide(polygon, targets));

            return prev.map((r) => (r.id === roomId ? { ...r, polygon } : r));
        });
    };

    /* ===========================
       드래그 시작
       - 드래그 시작 시점의 로컬 좌표를 lastPointRef에 저장해두고,
         이후 window mousemove에서 그 지점 대비 델타를 계산한다.
    =========================== */
    const startVertexDrag = (e, roomId, index) => {
        e.stopPropagation();
        lastPointRef.current = toLocalPoint(e.clientX, e.clientY);
        setDragVertex({ roomId, index });
    };

    const startRoomDrag = (e, roomId) => {
        e.stopPropagation();
        lastPointRef.current = toLocalPoint(e.clientX, e.clientY);
        setDragRoom({ roomId });
    };

    const startEdgeDrag = (e, roomId, edgeIndex, axis) => {
        e.stopPropagation();
        lastPointRef.current = toLocalPoint(e.clientX, e.clientY);
        setDragEdge({ roomId, edgeIndex, axis });
    };

    /* ===========================
       드래그 중 (window 레벨에서 처리)
       - 개별 polygon/circle에만 mousemove를 걸면 커서가 그 영역을
         벗어나는 순간 드래그가 끊기므로, 드래그가 시작된 동안에는
         window 전체에서 이동/해제를 감지한다.
    =========================== */
    useEffect(() => {
        if (!dragVertex && !dragRoom && !dragEdge) return;

        const handleMove = (e) => {
            const point = toLocalPoint(e.clientX, e.clientY);

            if (dragVertex) {
                updateVertex(dragVertex.roomId, dragVertex.index, point.x, point.y);
            }

            if (dragRoom) {
                const dx = point.x - lastPointRef.current.x;
                const dy = point.y - lastPointRef.current.y;
                moveRoom(dragRoom.roomId, dx, dy);
            }

            if (dragEdge) {
                const delta = dragEdge.axis === "y"
                    ? point.y - lastPointRef.current.y
                    : point.x - lastPointRef.current.x;
                updateEdge(dragEdge.roomId, dragEdge.edgeIndex, dragEdge.axis, delta);
            }

            lastPointRef.current = point;
        };

        const handleUp = () => {
            setDragVertex(null);
            setDragRoom(null);
            setDragEdge(null);
            setGuide(null);
        };

        window.addEventListener("mousemove", handleMove);
        window.addEventListener("mouseup", handleUp);

        return () => {
            window.removeEventListener("mousemove", handleMove);
            window.removeEventListener("mouseup", handleUp);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [dragVertex, dragRoom, dragEdge]);

    return (
        <g ref={groupRef}>
            {rooms.map((room) => {
                const points = room.polygon
                    .map(([x, y]) => `${x * SVG_WIDTH},${y * SVG_HEIGHT}`)
                    .join(" ");
                const active = selectedRoom?.id === room.id;

                return (
                    <g
                        key={room.id}
                        onClick={(e) => {
                            e.stopPropagation();
                            setSelectedRoom(room);
                        }}
                    >
                        <polygon
                            points={points}
                            fill={active ? "rgba(59,130,246,.35)" : "rgba(34,197,94,.25)"}
                            stroke={active ? "#3b82f6" : "#22c55e"}
                            strokeWidth={active ? 4 : 2}
                            onMouseDown={(e) => startRoomDrag(e, room.id)}
                        />

                        {active &&
                            room.polygon.map(([x, y], index) => (
                                <circle
                                    key={index}
                                    cx={x * SVG_WIDTH}
                                    cy={y * SVG_HEIGHT}
                                    r="6"
                                    fill="#ffffff"
                                    stroke="#2563eb"
                                    strokeWidth="3"
                                    onMouseDown={(e) =>
                                        startVertexDrag(e, room.id, index)
                                    }
                                />
                            ))}

                        {/* 변(edge) 중점 핸들 — 꼭짓점 대신 이걸 잡고 드래그하면 그 변만
                            늘어나거나 줄어든다(폭 또는 높이만 조정, 반대쪽 변은 고정). */}
                        {active &&
                            room.polygon.map(([x1, y1], index) => {
                                const [x2, y2] = room.polygon[(index + 1) % room.polygon.length];
                                const mx = ((x1 + x2) / 2) * SVG_WIDTH;
                                const my = ((y1 + y2) / 2) * SVG_HEIGHT;
                                const horizontal = Math.abs(x2 - x1) >= Math.abs(y2 - y1);
                                const axis = horizontal ? "y" : "x";
                                const cursor = horizontal ? "ns-resize" : "ew-resize";

                                return (
                                    <rect
                                        key={`edge-${index}`}
                                        x={mx - (horizontal ? 9 : 5)}
                                        y={my - (horizontal ? 5 : 9)}
                                        width={horizontal ? 18 : 10}
                                        height={horizontal ? 10 : 18}
                                        rx="3"
                                        fill="#ffffff"
                                        stroke="#2563eb"
                                        strokeWidth="2"
                                        style={{ cursor }}
                                        onMouseDown={(e) => startEdgeDrag(e, room.id, index, axis)}
                                    />
                                );
                            })}
                    </g>
                );
            })}

            {/* 정렬 안내선 — 방을 드래그(이동)하는 동안엔 다른 방/구조물의 경계·중심과
                가까워지면, 변 핸들로 크기를 조정(dragEdge)하는 동안엔 폭/높이가 같아지면
                캔버스 전체 폭/높이로 표시된다(위치를 강제로 옮기지는 않음). */}
            {(dragRoom || dragEdge) && guide?.x !== null && guide?.x !== undefined && (
                <line x1={guide.x} y1="0" x2={guide.x} y2={SVG_HEIGHT} stroke="var(--align-guide)" strokeWidth="1.5" strokeDasharray="5 4" pointerEvents="none" />
            )}
            {(dragRoom || dragEdge) && guide?.y !== null && guide?.y !== undefined && (
                <line x1="0" y1={guide.y} x2={SVG_WIDTH} y2={guide.y} stroke="var(--align-guide)" strokeWidth="1.5" strokeDasharray="5 4" pointerEvents="none" />
            )}
        </g>
    );
}

export default PolygonLayer;
