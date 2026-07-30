// (작성자: 지기석) 260713 최초 작성, 260722 정렬 안내선/그룹 리사이즈 추가,
// 260726 구역 유형 클릭+드래그 생성 방식으로 재설계(순수 구조물 도구 제거)
// 기능: Floor Editor의 핵심 — 마우스로 클릭+드래그해서 방을 그리고, 기존 방/벽/문/
//       구조물을 선택·이동·크기조절·삭제하는 실제 캔버스(SVG) 로직 전부를 담당한다.
// 출력: 배경 이미지(FloorImage) 위에 격자, 벽/구조물/문, 방 폴리곤, 드래그 중 미리보기
//       사각형, 정렬 안내선, Undo/Redo·Auto Fit 버튼을 그린다.
// 사용 함수/컴포넌트/라이브러리:
//   - react의 useState/useRef/useMemo/useEffect: 드래그 상태, 확대/이동(pan/zoom)
//     오프셋, 되돌리기 기록(undo/redo 스택), 키보드 이벤트(Delete로 선택 요소 삭제,
//     Space+드래그로 화면 이동) 등 캔버스의 모든 상호작용 상태.
//   - data/floorsData.js의 createDrawnRoom(드래그로 만든 사각형을 실제 방 데이터로 변환).
//   - utils/structureGeometry.js의 CANVAS_W/CANVAS_H(좌표 환산 기준).
//   - components/editor/{PolygonLayer,WallLayer,DoorLayer,StructureLayer,
//     GroupResizeHandles}.jsx: 각각 방/벽/문/구조물/전체선택 리사이즈 핸들 렌더링을
//     담당하는 하위 레이어 — 이 파일은 그 레이어들에 좌표/이벤트를 계산해 넘겨주는
//     "지휘자" 역할이다.
import { useEffect, useMemo, useRef, useState } from "react";
import { Undo2, Redo2 } from "lucide-react";

import PolygonLayer from "./PolygonLayer";
import WallLayer from "./WallLayer";
import DoorLayer from "./DoorLayer";
import StructureLayer from "./StructureLayer";
import GroupResizeHandles from "./GroupResizeHandles";
import { createDrawnRoom, ROOM_TYPES } from "../../data/floorsData";
import { CANVAS_W, CANVAS_H, EDITOR_GRID_SIZE, MIN_DRAWN_ROOM_SIZE } from "../../utils/structureGeometry";

// (지기석, 260730 재검토) GRID/MIN_RECT_SIZE는 utils/structureGeometry.js로 옮겼다
// (CANVAS_W/CANVAS_H와 같은 이유 — 캔버스 관련 상수를 한 곳에 모아둠). 이 파일
// 안에서는 짧은 이름을 그대로 쓰기 위해 별칭만 둔다.
const GRID = EDITOR_GRID_SIZE;

// 드래그 중 미리보기 색상 — 어떤 유형을 그리고 있는지는 툴바의 활성 버튼으로 이미
// 보이므로, 미리보기는 하나의 색으로 충분하다(작성자: 지기석, 260726 피드백 반영으로 벽/문/계단/
// 엘리베이터/에스컬레이터 도구가 없어지면서 유형별 미리보기 색상 구분도 함께 정리했다).
const RECT_PREVIEW_COLOR = { fill: "rgba(37,99,235,.18)", stroke: "#2563eb" };

// zoom(%), grid(표시 여부), snap(격자 스냅 여부)는 상위(FloorEditor)의 툴바 상태와 동기화되는
// "제어(controlled)" 값이다.
// (이전에는 zoom/grid/snap props가 이 컴포넌트에서 아예 구독되지 않아 툴바 버튼이 캔버스에
//  아무 영향을 주지 못했다.) undo/redo는 이 캔버스 내부(Auto Fit 왼쪽)에서만 트리거되므로
// 더 이상 ref로 상위에 노출할 필요가 없다 — 헤더/툴바에 있던 중복 Undo/Redo를 정리하면서
// forwardRef + useImperativeHandle도 함께 제거했다 (작성자: 지기석, 260725 피드백 반영).
// 벽/문/계단/엘리베이터/에스컬레이터는 이제 새로 그릴 수 없지만(작성자: 지기석, 260726 피드백 반영 — 순수
// 구조물 도구 제거), JSON으로 이미 불러온 기존 데이터는 계속 표시·선택·이동·삭제할 수 있게
// walls/doors/structures 관련 레이어와 props는 그대로 남겨둔다.
function EditorCanvas(
    {
        background,
        rooms,
        setRooms,
        selectedRoom,
        setSelectedRoom,
        zoom = 100,
        onZoomChange,
        grid = true,
        snap = false,
        drawMode = "patient",
        walls = [],
        setWalls,
        doors = [],
        setDoors,
        selectedWall = null,
        setSelectedWall,
        selectedDoor = null,
        setSelectedDoor,
        structures = [],
        setStructures,
        selectedStructure = null,
        setSelectedStructure,
        groupSelect = false,
    },
) {
    const svgRef = useRef(null);
    const contentRef = useRef(null); // 좌표 변환 기준 — 아래 getSvgPoint 참고
    const wrapperRef = useRef(null);

    const [offset, setOffset] = useState({ x: 0, y: 0 });
    const [spacePressed, setSpacePressed] = useState(false);
    const [ctrlPressed, setCtrlPressed] = useState(false);
    const [panning, setPanning] = useState(false);
    const [mouse, setMouse] = useState({ x: 0, y: 0 });

    // 사각형 드래그 모드(draw.io 스타일) — 클릭한 지점(rectStartRef)에서 드래그해서
    // 놓은 지점까지를 사각형 미리보기(rectPreview)로 보여주다가, 마우스를 놓는 순간
    // 그대로 방(선택된 구역 유형)을 생성한다.
    const rectStartRef = useRef(null);
    const [rectPreview, setRectPreview] = useState(null);
    const MIN_RECT_SIZE = MIN_DRAWN_ROOM_SIZE;

    // 그리던 중간에 다른 유형으로 바꾸면(완료/취소하지 않고) 이전 미리보기가 새 유형
    // 화면 위에 유령처럼 계속 남아있던 문제 — drawMode가 바뀐 걸 감지해서 렌더 중에
    // 관련 상태를 비운다. useEffect 대신 React가 권장하는 "prop이 바뀌면 렌더 중 state
    // 조정" 패턴을 쓴다(이 프로젝트의 react-hooks/set-state-in-effect 규칙이 useEffect
    // 안의 setState 호출을 막기 때문 — 작성자: 지기석, 260725 피드백 반영).
    const [prevDrawMode, setPrevDrawMode] = useState(drawMode);
    if (drawMode !== prevDrawMode) {
        setPrevDrawMode(drawMode);
        setRectPreview(null);
    }

    // rectStartRef는 state가 아니라 ref라 렌더 중에는 못 건드린다(react-hooks/refs) —
    // 여기만 effect로 따로 뺀다. 이걸 안 지우면, 드래그를 끝내지 않고 다른 유형으로
    // 바꿨을 때 mouseMove가 옛 시작점 기준으로 바로 미리보기 사각형을 띄우는 문제가 있었다.
    useEffect(() => {
        rectStartRef.current = null;
    }, [drawMode]);

    const scale = zoom / 100;
    const setScalePercent = (percent) => onZoomChange(Math.max(20, Math.min(500, Math.round(percent))));

    const last = useRef({ x: 0, y: 0 });

    /* ===========================
       SPACE / CTRL KEY (팬 모드 토글)
    =========================== */
    // 스페이스바를 누른 상태의 드래그로만 화면 이동(pan)이 가능했는데, 확대된 상태에서는
    // 그리기 도구를 켜둔 채로도 바로 이동하고 싶다는 요청에 따라 Ctrl+좌클릭 드래그로도
    // 동일하게 이동할 수 있도록 Ctrl 키 상태를 함께 추적한다.
    useEffect(() => {
        const keyDown = (e) => {
            if (e.code === "Space") {
                e.preventDefault();
                setSpacePressed(true);
            }
            if (e.key === "Control") {
                setCtrlPressed(true);
            }
        };
        const keyUp = (e) => {
            if (e.code === "Space") {
                setSpacePressed(false);
            }
            if (e.key === "Control") {
                setCtrlPressed(false);
            }
        };
        window.addEventListener("keydown", keyDown);
        window.addEventListener("keyup", keyUp);
        return () => {
            window.removeEventListener("keydown", keyDown);
            window.removeEventListener("keyup", keyUp);
        };
    }, []);

    /* ===========================
       좌표 변환
    =========================== */
    // 기존에는 "화면 픽셀 - 오프셋 → 나누기 scale"로 직접 계산했는데, 이 계산은 <svg>가
    // 실제로 화면에 렌더링된 픽셀 크기(예: 762x533)가 viewBox(1000x700)와 다르다는 점을
    // 반영하지 못해서, 화면 크기에 따라 클릭 지점과 실제 찍히는 위치가 어긋났다. getScreenCTM()은
    // viewBox 스케일링까지 포함해 정확히 역변환해준다 — PolygonLayer가 이미 이 방식으로
    // 정확하게 동작하고 있어 동일하게 맞췄다.
    const getSvgPoint = (event) => {
        const ctm = contentRef.current?.getScreenCTM();
        if (!ctm) return { x: 0, y: 0 };
        const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(ctm.inverse());
        return { x: point.x, y: point.y };
    };

    /* ===========================
       GRID SNAP (snap prop이 켜져 있을 때만 격자에 맞춘다)
    =========================== */
    const snapPoint = (point) => {
        if (!snap) return point;
        return {
            x: Math.round(point.x / GRID) * GRID,
            y: Math.round(point.y / GRID) * GRID,
        };
    };

    /* ===========================
       마우스 이벤트
    =========================== */
    /* ===========================
       선택(SELECTION) — 방/벽/문/구조물 중 하나를 선택하면 나머지 셋은 항상 선택 해제한다.
       전에는 각 레이어가 자기 setSelectedX만 불러서, 방을 클릭한 뒤 벽을 클릭해도 방
       선택이 안 풀려 여러 종류가 동시에 "선택됨" 상태가 될 수 있었다 — 이 상태에서 Delete를
       누르면(우선순위상 room > wall > door > structure) 지우려던 게 아니라 엉뚱한 걸
       지우는 사고로 이어졌다 (작성자: 지기석, 260725 피드백 반영, 심각 #6).
    =========================== */
    const selectRoom = (room) => {
        setSelectedRoom(room);
        setSelectedWall(null);
        setSelectedDoor(null);
        setSelectedStructure(null);
    };
    const selectWall = (wall) => {
        setSelectedWall(wall);
        setSelectedRoom(null);
        setSelectedDoor(null);
        setSelectedStructure(null);
    };
    const selectDoor = (door) => {
        setSelectedDoor(door);
        setSelectedRoom(null);
        setSelectedWall(null);
        setSelectedStructure(null);
    };
    const selectStructure = (structure) => {
        setSelectedStructure(structure);
        setSelectedRoom(null);
        setSelectedWall(null);
        setSelectedDoor(null);
    };

    const mouseDown = (e) => {
        // 스페이스바 드래그와 동일하게, Ctrl을 누른 채 좌클릭 드래그로도 화면을 이동할 수
        // 있다 — 확대된 상태에서 그리기 도구를 계속 켜둔 채로 바로 이동하고 싶다는 요청 반영.
        if (spacePressed || (e.ctrlKey && e.button === 0)) {
            setPanning(true);
            last.current = { x: e.clientX, y: e.clientY };
            return;
        }
        if (e.button !== 0) return;
        if (e.detail > 1) return;
        if (!ROOM_TYPES[drawMode]) return;

        const p = snapPoint(getSvgPoint(e));
        rectStartRef.current = p;
        setRectPreview({ x: p.x, y: p.y, w: 0, h: 0 });
    };

    const mouseMove = (e) => {
        const p = getSvgPoint(e);
        setMouse({ x: p.x, y: p.y });

        if (rectStartRef.current) {
            const sp = snapPoint(p);
            const start = rectStartRef.current;
            setRectPreview({
                x: Math.min(start.x, sp.x),
                y: Math.min(start.y, sp.y),
                w: Math.abs(sp.x - start.x),
                h: Math.abs(sp.y - start.y),
            });
        }

        if (!panning) return;

        const dx = e.clientX - last.current.x;
        const dy = e.clientY - last.current.y;

        setOffset((prev) => ({
            x: prev.x + dx,
            y: prev.y + dy,
        }));

        last.current = { x: e.clientX, y: e.clientY };
    };

    // 사각형 드래그를 마치는 순간(mouseup) 미리보기 크기 그대로, 툴바에서 고른 구역
    // 유형(drawMode) 그대로 방을 생성한다.
    // (mouseUp에 직접 인라인한다 — 별도 헬퍼로 분리하면 이벤트 핸들러에서만 호출되는
    // 함수라는 걸 정적 분석기가 추적하지 못해, 내부의 Date.now() 호출을 "렌더 중 호출될
    // 수도 있는 불순 함수"로 오탐하는 문제가 있었다.)
    const mouseUp = () => {
        setPanning(false);
        if (!ROOM_TYPES[drawMode]) return;

        const start = rectStartRef.current;
        const preview = rectPreview;
        rectStartRef.current = null;
        setRectPreview(null);

        if (!start || !preview) return;
        if (preview.w < MIN_RECT_SIZE || preview.h < MIN_RECT_SIZE) return;

        const { x, y, w, h } = preview;
        const corners = [
            [x, y],
            [x + w, y],
            [x + w, y + h],
            [x, y + h],
        ].map(([px, py]) => [
            Math.max(0, Math.min(1, px / CANVAS_W)),
            Math.max(0, Math.min(1, py / CANVAS_H)),
        ]);

        // mouseUp은 실제 마우스 이벤트에서만 호출되는 이벤트 핸들러라 렌더 중에는 절대
        // 실행되지 않는다 — forwardRef를 걷어내면서(Undo/Redo를 ref로 노출할 필요가
        // 없어짐, 작성자: 지기석, 260725 피드백 반영) 정적 분석기가 이 함수를 컴포넌트 본문으로 다시
        // 오탐하기 시작해 아래 줄에만 예외 처리한다.
        // eslint-disable-next-line react-hooks/purity
        const id = `room-${Date.now()}`;
        const room = createDrawnRoom(id, `${rooms.length + 101}`, corners, drawMode);

        pushHistory();
        setRooms((prev) => [...prev, room]);
        selectRoom(room);
    };

    const wheel = (e) => {
        e.preventDefault();
        if (!e.ctrlKey) return;

        const delta = e.deltaY < 0 ? 8 : -8;
        setScalePercent(zoom + delta);
    };

    /* ===========================
       HISTORY (UNDO / REDO)
    =========================== */
    const undoStack = useRef([]);
    const redoStack = useRef([]);

    const pushHistory = () => {
        undoStack.current.push(JSON.parse(JSON.stringify(rooms)));
        if (undoStack.current.length > 50) {
            undoStack.current.shift();
        }
    };

    const undo = () => {
        if (undoStack.current.length === 0) return;
        redoStack.current.push(JSON.parse(JSON.stringify(rooms)));
        setRooms(undoStack.current.pop());
    };

    const redo = () => {
        if (redoStack.current.length === 0) return;
        undoStack.current.push(JSON.parse(JSON.stringify(rooms)));
        setRooms(redoStack.current.pop());
    };

    const cancelDraw = () => {
        rectStartRef.current = null;
        setRectPreview(null);
    };

    /* ===========================
       그리드
    =========================== */
    const gridLines = useMemo(() => {
        const lines = [];
        for (let x = 0; x <= CANVAS_W; x += GRID) {
            lines.push(
                <line
                    key={`v-${x}`}
                    x1={x}
                    y1="0"
                    x2={x}
                    y2={CANVAS_H}
                    stroke="#d1d5db"
                    strokeOpacity=".2"
                />
            );
        }
        for (let y = 0; y <= CANVAS_H; y += GRID) {
            lines.push(
                <line
                    key={`h-${y}`}
                    x1="0"
                    y1={y}
                    x2={CANVAS_W}
                    y2={y}
                    stroke="#d1d5db"
                    strokeOpacity=".2"
                />
            );
        }
        return lines;
    }, []);

    /* ===========================
       KEYBOARD SHORTCUT
    =========================== */
    useEffect(() => {
        const keyDown = (e) => {
            if (e.ctrlKey && e.key === "z") {
                e.preventDefault();
                undo();
            }
            if (e.ctrlKey && e.key === "y") {
                e.preventDefault();
                redo();
            }
            if (e.key === "Delete") {
                if (selectedRoom) {
                    pushHistory();
                    setRooms((prev) =>
                        prev.filter((room) => room.id !== selectedRoom.id)
                    );
                    setSelectedRoom(null);
                } else if (selectedWall) {
                    // 벽/문 삭제는 현재 Undo/Redo 히스토리(rooms만 추적) 대상이 아니다.
                    setWalls((prev) => prev.filter((w) => w.id !== selectedWall.id));
                    setSelectedWall(null);
                } else if (selectedDoor) {
                    setDoors((prev) => prev.filter((d) => d.id !== selectedDoor.id));
                    setSelectedDoor(null);
                } else if (selectedStructure) {
                    setStructures((prev) => prev.filter((s) => s.id !== selectedStructure.id));
                    setSelectedStructure(null);
                }
            }
        };
        window.addEventListener("keydown", keyDown);
        return () => {
            window.removeEventListener("keydown", keyDown);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [rooms, selectedRoom, walls, selectedWall, doors, selectedDoor, structures, selectedStructure]);

    /* ===========================
       AUTO FIT
    =========================== */
    const fitScreen = () => {
        setScalePercent(100);
        setOffset({ x: 0, y: 0 });
    };

    /* ===========================
       RENDER
    =========================== */
    return (
        <div className="editor-canvas-wrapper" ref={wrapperRef}>
            <div className="editor-topbar">
                <div className="editor-info">
                    <span>
                        {ROOM_TYPES[drawMode] && `드래그하여 ${ROOM_TYPES[drawMode].label} 생성`}
                        {groupSelect && " · 모서리를 드래그하면 전체가 비율대로 확대/축소됩니다"}
                    </span>
                    <span>Zoom {zoom}%</span>
                    <span>Rooms {rooms.length}</span>
                    <span>Grid {grid ? "ON" : "OFF"}</span>
                    <span>Snap {snap ? "ON" : "OFF"}</span>
                    <span>X {mouse.x.toFixed(0)}</span>
                    <span>Y {mouse.y.toFixed(0)}</span>
                </div>

                <div className="editor-buttons">
                    {/* Undo/Redo — 헤더/툴바 세 곳에 중복돼 있던 걸 여기 하나(원래 있던 자리,
                        Auto Fit 왼쪽)로 정리했다. 텍스트 없이 아이콘(심볼)만 (작성자: 지기석, 260725 피드백 반영). */}
                    <button className="toolbar-btn" onClick={undo} title="실행 취소">
                        <Undo2 size={16} />
                    </button>
                    <button className="toolbar-btn" onClick={redo} title="다시 실행">
                        <Redo2 size={16} />
                    </button>
                    <button className="toolbar-btn" onClick={fitScreen}>
                        Auto Fit
                    </button>
                    <button className="toolbar-btn" onClick={cancelDraw}>
                        취소
                    </button>
                </div>
            </div>

            <div className="editor-stage">
                <svg
                    ref={svgRef}
                    viewBox={`0 0 ${CANVAS_W} ${CANVAS_H}`}
                    className={`editor-svg ${
                        panning
                            ? "editor-svg--panning"
                            : spacePressed || ctrlPressed
                              ? "editor-svg--pan"
                              : ""
                    }`}
                    onMouseDown={mouseDown}
                    onMouseMove={mouseMove}
                    onMouseUp={mouseUp}
                    onWheel={wheel}
                >
                    <g ref={contentRef} transform={`translate(${offset.x},${offset.y}) scale(${scale})`}>
                        {/* GRID */}
                        {grid && <g>{gridLines}</g>}

                        {/* FLOOR IMAGE */}
                        {/* (지기석, 260730 재검토) preserveAspectRatio="none"은 캔버스
                            비율(CANVAS_W:CANVAS_H, 10:7)에 안 맞는 실제 도면 스캔본을
                            강제로 늘려서 방 위치가 실제와 어긋나 보이게 만들었다.
                            "xMidYMid meet"으로 바꿔 이미지 원본 비율을 유지한 채
                            캔버스 안에 맞춰 넣는다(잘리지 않고 여백이 생기는 방식). */}
                        {background && (
                            <image
                                href={background}
                                width={CANVAS_W}
                                height={CANVAS_H}
                                preserveAspectRatio="xMidYMid meet"
                            />
                        )}

                        {/* WALLS/DOORS/STRUCTURES — 새로 그리는 도구는 없지만, JSON으로 이미
                            불러온 기존 데이터는 계속 표시·선택·이동·삭제할 수 있다
                            (작성자: 지기석, 260726 피드백 반영). */}
                        <WallLayer
                            walls={walls}
                            selectedWall={selectedWall}
                            setWalls={setWalls}
                            setSelectedWall={selectWall}
                        />

                        <DoorLayer
                            doors={doors}
                            selectedDoor={selectedDoor}
                            setSelectedDoor={selectDoor}
                        />

                        <StructureLayer
                            structures={structures}
                            rooms={rooms}
                            selectedStructure={selectedStructure}
                            setStructures={setStructures}
                            setSelectedStructure={selectStructure}
                        />

                        {/* ROOM POLYGON */}
                        <PolygonLayer
                            rooms={rooms}
                            structures={structures}
                            selectedRoom={selectedRoom}
                            setRooms={setRooms}
                            setSelectedRoom={selectRoom}
                        />

                        {/* 사각형 드래그 미리보기 — 놓는 순간 이 크기 그대로 방이 생성된다 */}
                        {rectPreview && (
                            <rect
                                x={rectPreview.x}
                                y={rectPreview.y}
                                width={rectPreview.w}
                                height={rectPreview.h}
                                fill={RECT_PREVIEW_COLOR.fill}
                                stroke={RECT_PREVIEW_COLOR.stroke}
                                strokeWidth="2"
                                strokeDasharray="6"
                            />
                        )}

                        {/* 전체 선택 — 배치도 전체(방+벽+문)를 감싸는 모서리 핸들. 드래그하면
                            반대쪽 모서리를 고정점 삼아 전체가 비율대로 확대/축소된다. */}
                        {groupSelect && (
                            <GroupResizeHandles
                                rooms={rooms}
                                walls={walls}
                                doors={doors}
                                structures={structures}
                                setRooms={setRooms}
                                setWalls={setWalls}
                                setDoors={setDoors}
                                setStructures={setStructures}
                            />
                        )}
                    </g>
                </svg>
            </div>

            <div className="editor-footer">
                <input
                    type="range"
                    min="40"
                    max="500"
                    value={zoom}
                    onChange={(e) => setScalePercent(Number(e.target.value))}
                />
                <span>{zoom}%</span>
            </div>
        </div>
    );
}

export default EditorCanvas;
