// (작성자: 지기석) 260713 최초 작성(메인 대시보드), 260726 구역 유형 클릭 생성 방식으로
// 재설계, 260730 관리자 앱으로 이관하며 라우팅 없이 props(floorId/onExit)로 동작하도록 수정
// 기능: 층 하나의 평면도를 CAD 도구처럼 직접 그리는 화면. 병실/공용화장실/공용공간/
//       처치실/복도/대기실/기타 중 유형을 고르고 캔버스에 드래그하면 그 유형의 방이
//       만들어진다. 기존에 그려둔 벽/문/구조물(계단·엘리베이터)의 위치·크기 조정,
//       평면도 배경 이미지 위에 겹쳐 보기도 지원한다.
// 출력: 상단 헤더(층 이름, 방/센서/병상/벽/문/구조물 개수 요약, 저장 버튼), 구역 유형
//       선택 툴바, 좌측 병실 목록(RoomEditor), 중앙 SVG 캔버스(EditorCanvas), 우측
//       선택한 방의 속성 편집 패널(RoomProperty)을 그린다.
// 사용 함수/컴포넌트/라이브러리:
//   - react의 useState/useMemo: 편집 중인 rooms/walls/doors/structures를 로컬
//     상태(초안)로 들고 있다가 "저장" 버튼을 눌러야 store에 반영(saveFloorRooms) —
//     그 전까지는 되돌리기(취소)가 가능하도록 초안 개념을 둔다.
//   - store/useAdminStore.js의 saveFloorRooms: 캔버스에서 그린 결과를 실제
//     데이터(hospital.floors)에 반영하는 유일한 통로.
//   - components/editor/*: 구역 유형 툴바(EditorToolbar), 실제 그리기 캔버스
//     (EditorCanvas), 병실 목록(RoomEditor), 속성 패널(RoomProperty).
//   - 이 앱은 별도 라우터가 없으므로, 어느 층을 편집 중인지(floorId)와 목록 화면으로
//     돌아가는 방법(onExit)을 상위(App.jsx)로부터 props로 전달받는다.
import { useMemo, useState } from "react";

import {
    ArrowLeft,
    Save,
    Building2,
    Layers3,
    BedDouble,
    Radar,
    Image,
    Minus,
    DoorOpen,
    Footprints,
    Loader2,
    CheckCircle2,
    AlertTriangle,
} from "lucide-react";

import EditorToolbar from "../components/editor/EditorToolbar";
import EditorCanvas from "../components/editor/EditorCanvas";
import RoomEditor from "../components/editor/RoomEditor";
import RoomProperty from "../components/editor/RoomProperty";

import { useAdminStore } from "../store/useAdminStore";

function FloorEditor({ floorId, onExit }) {

    const floors = useAdminStore((s) => s.hospital.floors);
    const saveFloorRooms = useAdminStore((s) => s.saveFloorRooms);
    const setHospital = useAdminStore((s) => s.setHospital);
    const backendSyncStatus = useAdminStore((s) => s.backendSyncStatus);

    // store에 이미 존재하는 층이면 그 데이터가 최신 정본(正本)이다.
    const floor =
        floors.find((f) => f.id === floorId) || {
            id: floorId,
            name: "Floor",
            floorMap: { type: "image", src: null, width: 1000, height: 700 },
            rooms: [],
            walls: [],
            doors: [],
            structures: [],
        };

    // 평면도 업로드/제거는 관리자 메인 화면(층/호실 구조 관리)에서만 가능하다 —
    // Floor Editor는 store에 저장된 배경 이미지를 그대로 읽어서 그 위에 그리기만 한다(읽기 전용).
    const background = floor.floorMap?.src || floor.image || null;

    const [rooms, setRooms] = useState(floor.rooms);
    const [selectedRoom, setSelectedRoom] = useState(null);

    const [walls, setWalls] = useState(floor.walls || []);
    const [doors, setDoors] = useState(floor.doors || []);
    const [selectedWall, setSelectedWall] = useState(null);
    const [selectedDoor, setSelectedDoor] = useState(null);

    const [structures, setStructures] = useState(floor.structures || []);
    const [selectedStructure, setSelectedStructure] = useState(null);

    const [zoom, setZoom] = useState(100);
    const [grid, setGrid] = useState(true);
    const [snap, setSnap] = useState(false);
    const [drawMode, setDrawMode] = useState("patient");
    const [groupSelect, setGroupSelect] = useState(false);

    const roomCount = rooms.length;

    const sensorCount = useMemo(
        () => rooms.reduce((sum, room) => sum + (room.sensors?.length || 0), 0),
        [rooms],
    );

    // 병실 개수가 아니라 실제 배치된 병상 수를 세야 한다 — 예전에는 type이
    // "patient"인 방의 개수를 세고 있어, 한 병실에 침대가 여러 개(또는 0개)일 때
    // 헤더에 표시되는 병상 수가 실제와 어긋났다(260730 2차 검토, 지기석).
    const bedCount = useMemo(
        () => rooms.reduce((sum, room) => sum + (room.beds?.length || 0), 0),
        [rooms],
    );

    // RoomProperty에 넘길 "살아있는" 선택 방 — selectedRoom은 선택/생성된 시점의 스냅샷이라,
    // 그 이후 RoomProperty에서 값을 바꿔도(호실 번호 입력, 병상 수 +/- 등) rooms 배열은
    // 정상적으로 갱신되지만 selectedRoom 자체는 갱신되지 않아 입력창에 반영되지 않는(입력이
    // 안 먹는 것처럼 보이는) 버그가 있었다. rooms에서 매번 다시 찾아 최신 값을 넘긴다.
    const selectedRoomLive = useMemo(
        () => rooms.find((r) => r.id === selectedRoom?.id) || null,
        [rooms, selectedRoom],
    );

    // (지기석, 260730 재검토) 이전에는 store에 반영하자마자 "관리자 앱에 즉시
    // 반영됩니다"라고 alert()로 단정했는데, 실제 backendSync.js의 PUT /hospital은
    // 800ms 디바운스 후에야 나가고 그마저 실패할 수 있다 — 헤더의 동기화 상태
    // 배지(backendSyncStatus)로 실제 결과를 보여주는 방식으로 바꿨다.
    const saveFloor = () => {
        saveFloorRooms(floorId, rooms, { src: background }, walls, doors, structures);
    };

    // 층 이름은 방 배치(rooms/walls/doors)와 달리 "저장" 버튼을 눌러야 반영되는 초안이
    // 아니라, 관리자 메인 화면(FloorManager)의 이름 변경과 동일하게 즉시 store에
    // 반영한다 — 단순 메타데이터라 draft 개념을 둘 이유가 없다.
    const renameFloor = (value) => {
        setHospital((prev) => ({
            ...prev,
            floors: prev.floors.map((f) =>
                f.id === floorId ? { ...f, name: value } : f
            ),
        }));
    };

    return (
        <div className="editor-page">

            <div className="editor-header">

                <div className="editor-header-left">

                    <button className="toolbar-btn" onClick={onExit}>
                        <ArrowLeft size={18} />
                        관리자
                    </button>

                    <div>
                        <h1>Floor Editor</h1>
                        <span>Floor ID : {floorId}</span>
                    </div>

                </div>

                <div className="editor-header-right">

                    <div className="editor-summary">
                        <span><Layers3 size={16} /> {roomCount} Rooms</span>
                        <span><Radar size={16} /> {sensorCount} Sensors</span>
                        <span><BedDouble size={16} /> {bedCount} Beds</span>
                        <span><Minus size={16} /> {walls.length} Walls</span>
                        <span><DoorOpen size={16} /> {doors.length} Doors</span>
                        <span><Footprints size={16} /> {structures.length} Structures</span>
                    </div>

                    <button className="toolbar-btn primary" onClick={saveFloor}>
                        <Save size={18} />
                        저장
                    </button>

                    {backendSyncStatus === "syncing" && (
                        <span className="sync-status sync-status--syncing">
                            <Loader2 size={14} className="spin" /> 서버 저장 중...
                        </span>
                    )}
                    {backendSyncStatus === "synced" && (
                        <span className="sync-status sync-status--synced">
                            <CheckCircle2 size={14} /> 서버에 저장됨
                        </span>
                    )}
                    {backendSyncStatus === "error" && (
                        <span className="sync-status sync-status--error">
                            <AlertTriangle size={14} /> 서버 저장 실패
                        </span>
                    )}

                </div>

            </div>

            <div className="editor-floor-card">

                <div>
                    <Building2 size={18} />
                    <input
                        className="editor-floor-name-input"
                        value={floor.name}
                        onChange={(e) => renameFloor(e.target.value)}
                        placeholder="층 이름"
                    />
                </div>

                <div>
                    <Image size={18} />
                    {background ? "평면도 등록 완료" : "평면도 없음"}
                </div>

            </div>

            <EditorToolbar
                rooms={rooms}
                setRooms={setRooms}
                walls={walls}
                setWalls={setWalls}
                doors={doors}
                setDoors={setDoors}
                structures={structures}
                setStructures={setStructures}
                zoom={zoom}
                setZoom={setZoom}
                grid={grid}
                setGrid={setGrid}
                snap={snap}
                setSnap={setSnap}
                drawMode={drawMode}
                setDrawMode={setDrawMode}
                groupSelect={groupSelect}
                setGroupSelect={setGroupSelect}
            />

            <div className="editor-main">

                <RoomEditor
                    rooms={rooms}
                    selectedRoom={selectedRoom}
                    setSelectedRoom={setSelectedRoom}
                    setRooms={setRooms}
                />

                <EditorCanvas
                    background={background}
                    rooms={rooms}
                    setRooms={setRooms}
                    selectedRoom={selectedRoom}
                    setSelectedRoom={setSelectedRoom}
                    zoom={zoom}
                    onZoomChange={setZoom}
                    grid={grid}
                    snap={snap}
                    drawMode={drawMode}
                    walls={walls}
                    setWalls={setWalls}
                    doors={doors}
                    setDoors={setDoors}
                    selectedWall={selectedWall}
                    setSelectedWall={setSelectedWall}
                    selectedDoor={selectedDoor}
                    setSelectedDoor={setSelectedDoor}
                    structures={structures}
                    setStructures={setStructures}
                    selectedStructure={selectedStructure}
                    setSelectedStructure={setSelectedStructure}
                    groupSelect={groupSelect}
                />

                <RoomProperty
                    room={selectedRoomLive}
                    setRooms={setRooms}
                    rooms={rooms}
                    background={background}
                />

            </div>

            {rooms.length === 0 && (
                <div className="editor-empty-banner">
                    병실이 없습니다.
                    캔버스를 클릭+드래그해서 병실을 생성하세요.
                </div>
            )}

            <div className="editor-footer">

                <div className="editor-footer-left">
                    <span>Floor : {floor.name}</span>
                    <span>Rooms : {roomCount}</span>
                    <span>Sensors : {sensorCount}</span>
                    <span>Beds : {bedCount}</span>
                    <span>Walls : {walls.length}</span>
                    <span>Doors : {doors.length}</span>
                    <span>Structures : {structures.length}</span>
                </div>

                <div className="editor-footer-right">
                    <span>Ready</span>
                </div>

            </div>

        </div>
    );
}

export default FloorEditor;
