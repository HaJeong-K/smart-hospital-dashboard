import { useRef } from "react";

import {
    Save,
    FolderOpen,
    Grid2X2,
    Magnet,
    ZoomIn,
    ZoomOut,
    Download,
    Trash2,
    Square,
    PenTool,
    Minus,
    DoorOpen,
    RectangleHorizontal,
    Footprints,
    Expand,
    ArrowUpDown,
    MoveUpRight,
    Waypoints,
} from "lucide-react";

function EditorToolbar({

    rooms,

    setRooms,

    walls,

    setWalls,

    doors,

    setDoors,

    structures,

    setStructures,

    zoom,

    setZoom,

    grid,

    setGrid,

    snap,

    setSnap,

    drawMode,

    setDrawMode,

    groupSelect,

    setGroupSelect,

}) {

    const jsonInputRef = useRef(null);

    // 예전에는 방(rooms)만 내보내고 벽/문/구조물은 빠뜨려서, 이 JSON을 다시 불러오면
    // 벽/문/계단 등이 전부 사라지는 반쪽짜리 백업이었다 — 전부 포함하도록 수정
    // (2026-07-25 피드백).
    const saveJson = () => {

        const blob = new Blob(

            [

                JSON.stringify({

                    version: "1.0",

                    width: 1000,

                    height: 700,

                    rooms,

                    walls,

                    doors,

                    structures,

                }, null, 4),

            ],

            {

                type: "application/json",

            }

        );

        const url = URL.createObjectURL(blob);

        const a = document.createElement("a");

        a.href = url;

        a.download = "hospital.config.json";

        a.click();

        URL.revokeObjectURL(url);

    };

    const loadJson = (e) => {

        const file = e.target.files?.[0];

        if (!file) return;

        const reader = new FileReader();

        reader.onload = () => {

            try {

                const json = JSON.parse(reader.result);

                setRooms(json.rooms ?? []);
                setWalls(json.walls ?? []);
                setDoors(json.doors ?? []);
                setStructures(json.structures ?? []);

            }

            catch {

                alert("올바른 JSON 파일이 아닙니다.");

            }

        };

        reader.readAsText(file);

    };

    const exportSvg = () => {

        const svg = document.querySelector(

            ".editor-svg"

        );

        if (!svg) return;

        const blob = new Blob(

            [svg.outerHTML],

            {

                type: "image/svg+xml",

            }

        );

        const url = URL.createObjectURL(blob);

        const a = document.createElement("a");

        a.href = url;

        a.download = "floor.svg";

        a.click();

        URL.revokeObjectURL(url);

    };

    // "초기화"라는 이름과 달리 예전에는 방(rooms)만 지우고 벽/문/구조물은 그대로 남아
    // 있어서 실제로는 초기화가 아니었다 — 이 캔버스에 그려진 모든 것(방/벽/문/계단·
    // 엘리베이터·에스컬레이터)을 전부 지우도록 수정 (2026-07-25 피드백).
    const resetAll = () => {

        if (

            !window.confirm(

                "이 층의 방/벽/문/구조물을 전부 삭제하시겠습니까? 되돌릴 수 없습니다."

            )

        ) {

            return;

        }

        setRooms([]);
        setWalls([]);
        setDoors([]);
        setStructures([]);

    };

    return (

        <div className="editor-toolbar">

            {/* 방 생성 모드 — "사각형"이 기본값. 클릭+드래그 한 번으로 방을 즉시 만든다(draw.io
                스타일). 기존처럼 점을 하나씩 찍어 자유 형태로 그리고 싶을 때는 "다각형"으로
                전환한다 (2026-07-22 피드백 — 더 간편한 평면도 편집). */}
            <div className="toolbar-group">

                <button

                    className={`toolbar-btn ${drawMode === "rect" ? "active" : ""}`}

                    onClick={() => setDrawMode("rect")}

                    title="클릭+드래그로 사각형 방을 바로 생성합니다"

                >

                    <Square size={18} />

                    사각형

                </button>

                <button

                    className={`toolbar-btn ${drawMode === "polygon" ? "active" : ""}`}

                    onClick={() => setDrawMode("polygon")}

                    title="점을 하나씩 찍어 자유 형태의 방을 그립니다"

                >

                    <PenTool size={18} />

                    다각형

                </button>

                <button

                    className={`toolbar-btn ${drawMode === "wall" ? "active" : ""}`}

                    onClick={() => setDrawMode("wall")}

                    title="점을 찍어 벽을 그립니다 (더블클릭으로 완료, 45도 자동 정렬)"

                >

                    <Minus size={18} />

                    벽

                </button>

                <button

                    className={`toolbar-btn ${drawMode === "wallRect" ? "active" : ""}`}

                    onClick={() => setDrawMode("wallRect")}

                    title="클릭+드래그로 사각형 벽(4변)을 한 번에 생성합니다"

                >

                    <RectangleHorizontal size={18} />

                    사각형 벽

                </button>

                <button

                    className={`toolbar-btn ${drawMode === "wallPolygon" ? "active" : ""}`}

                    onClick={() => setDrawMode("wallPolygon")}

                    title="점을 하나씩 찍어 자유 형태의 벽을 그립니다 (더블클릭하면 첫 점과 자동으로 이어져 닫힙니다)"

                >

                    <Waypoints size={18} />

                    다각형 벽

                </button>

                <button

                    className={`toolbar-btn ${drawMode === "door" ? "active" : ""}`}

                    onClick={() => setDrawMode("door")}

                    title="벽 위를 클릭하면 그 지점에 문이 생성됩니다"

                >

                    <DoorOpen size={18} />

                    문

                </button>

                <button

                    className={`toolbar-btn ${drawMode === "stairs" ? "active" : ""}`}

                    onClick={() => setDrawMode("stairs")}

                    title="클릭+드래그로 계단 심볼을 바로 놓습니다 (문처럼 방과 무관한 구조 심볼)"

                >

                    <Footprints size={18} />

                    계단

                </button>

                <button

                    className={`toolbar-btn ${drawMode === "elevator" ? "active" : ""}`}

                    onClick={() => setDrawMode("elevator")}

                    title="클릭+드래그로 엘리베이터 심볼을 바로 놓습니다 (문처럼 방과 무관한 구조 심볼)"

                >

                    <ArrowUpDown size={18} />

                    엘리베이터

                </button>

                <button

                    className={`toolbar-btn ${drawMode === "escalator" ? "active" : ""}`}

                    onClick={() => setDrawMode("escalator")}

                    title="클릭+드래그로 에스컬레이터 심볼을 바로 놓습니다 (문처럼 방과 무관한 구조 심볼)"

                >

                    <MoveUpRight size={18} />

                    에스컬레이터

                </button>

            </div>

            <div className="toolbar-group">

                <button

                    className="toolbar-btn"

                    onClick={() => jsonInputRef.current.click()}

                >

                    <FolderOpen size={18} />

                    JSON

                </button>

                <input

                    hidden

                    ref={jsonInputRef}

                    type="file"

                    accept=".json"

                    onChange={loadJson}

                />

                <button

                    className="toolbar-btn"

                    onClick={saveJson}

                >

                    <Save size={18} />

                    저장

                </button>

                <button

                    className="toolbar-btn"

                    onClick={exportSvg}

                >

                    <Download size={18} />

                    SVG

                </button>

            </div>

            {/* Undo/Redo는 상단 헤더(FloorEditor.jsx)에 아이콘 하나로 통합돼 있다 — 예전에는
                여기(아이콘만)와 헤더(텍스트 포함) 두 곳에 완전히 같은 기능이 중복돼 있었다
                (2026-07-25 피드백). */}

            {/* "초기화"(전체 삭제, 위험한 동작)를 확대/축소 버튼 바로 옆에 두면 오조작
                위험이 있다는 피드백에 따라, Grid/Snap/전체 선택 자리와 서로 위치를
                맞바꿨다 — 이제 혼자 떨어진 그룹이라 확대/축소를 조작하다 실수로 누를
                가능성이 줄어든다 (2026-07-25 피드백). */}
            <div className="toolbar-group">

                <button

                    className="toolbar-btn danger"

                    onClick={resetAll}

                    title="이 층의 방/벽/문/구조물을 전부 삭제합니다"

                >

                    <Trash2 size={18} />

                    초기화

                </button>

            </div>

            <div className="toolbar-group">

                <button

                    className="toolbar-btn"

                    onClick={() =>

                        setZoom(

                            Math.max(

                                20,

                                zoom - 10

                            )

                        )

                    }

                >

                    <ZoomOut size={18} />

                </button>

                <span className="zoom-text">

                    {zoom}%

                </span>

                <button

                    className="toolbar-btn"

                    onClick={() =>

                        setZoom(

                            Math.min(

                                500,

                                zoom + 10

                            )

                        )

                    }

                >

                    <ZoomIn size={18} />

                </button>

                <button

                    className={`toolbar-btn ${grid ? "active" : ""}`}

                    onClick={() => setGrid(!grid)}

                >

                    <Grid2X2 size={18} />

                    Grid

                </button>

                <button

                    className={`toolbar-btn ${snap ? "active" : ""}`}

                    onClick={() => setSnap(!snap)}

                >

                    <Magnet size={18} />

                    Snap

                </button>

                <button

                    className={`toolbar-btn ${groupSelect ? "active" : ""}`}

                    onClick={() => setGroupSelect(!groupSelect)}

                    title="배치도 전체(방+벽+문)를 감싸는 모서리 핸들을 표시합니다 — 드래그하면 전체가 비율대로 확대/축소됩니다"

                >

                    <Expand size={18} />

                    전체 선택

                </button>

            </div>

        </div>

    );

}

export default EditorToolbar;