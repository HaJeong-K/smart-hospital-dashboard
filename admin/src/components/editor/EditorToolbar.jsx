// (작성자: 지기석) 260713 최초 작성, 260726 구역 유형 버튼 방식으로 전면 재작성
// 기능: Floor Editor 상단 툴바 — 어떤 구역 유형(병실/화장실/공용공간/처치실/복도/
//       대기실/기타)을 그릴지 고르는 버튼들, 확대/축소, Grid/Snap 켜기, JSON 저장/
//       불러오기, SVG 내보내기, 초기화 버튼을 제공한다.
// 출력: 구역 유형 버튼 줄 + 확대축소/그리드/전체선택 줄.
// 사용: react의 useRef(파일 선택 input 참조 — JSON 불러오기), lucide-react 아이콘,
//       data/floorsData.js의 ROOM_TYPES(구역 유형 라벨). JSON 저장/불러오기·SVG
//       내보내기는 브라우저 내장 Blob/URL.createObjectURL로 파일 다운로드를 구현한다.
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
    BedDouble,
    Bath,
    Sofa,
    Stethoscope,
    MoveHorizontal,
    Armchair,
    Square,
    Expand,
} from "lucide-react";

import { ROOM_TYPES } from "../../data/floorsData";

// 구역 유형별 아이콘 — ROOM_TYPES(floorsData.js)에는 라벨만 있고 아이콘은 없어서 여기서만
// 매핑한다. 클릭하면 그 유형 그대로 드래그해서 바로 생성된다(작성자: 지기석, 260726 피드백 반영 — 문/계단/
// 엘리베이터/에스컬레이터·벽 그리기 도구는 필요 없고, 대신 "호실/로비/화장실 등 공간을
// 누르면 추가"할 수 있어야 한다는 요청 반영. "로비"는 별도 유형이 아니라 공용공간 유형으로
// 만든 뒤 호실 번호를 "로비"로 입력하면 된다).
const ROOM_TYPE_ICONS = {
    patient: BedDouble,
    toilet: Bath,
    common: Sofa,
    treatment: Stethoscope,
    corridor: MoveHorizontal,
    waiting: Armchair,
    other: Square,
};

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
    // (작성자: 지기석, 260725 피드백 반영). 벽/문/구조물을 새로 그리는 도구는 없어졌지만, 예전 JSON을
    // 불러왔을 때 이미 들어있는 데이터까지 잃어버리면 안 되므로 내보내기/불러오기
    // 자체는 계속 지원한다.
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
    // 있어서 실제로는 초기화가 아니었다 — 이 캔버스에 그려진 모든 것을 전부 지우도록 수정
    // (작성자: 지기석, 260725 피드백 반영).
    const resetAll = () => {

        if (

            !window.confirm(

                "이 층의 모든 구역을 전부 삭제하시겠습니까? 되돌릴 수 없습니다."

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

            {/* 구역 유형 팔레트 — 유형을 먼저 고르고 캔버스에서 클릭+드래그하면 그 유형
                그대로 바로 생성된다. 벽/문/계단/엘리베이터/에스컬레이터 같은 순수 구조물
                도구는 필요 없다는 피드백에 따라 없앴다(작성자: 지기석, 260726 피드백 반영) — "공간"만
                다룬다. 생성 후 크기/위치는 기존과 동일하게 캔버스에서 드래그로 조절한다. */}
            <div className="toolbar-group">

                {Object.entries(ROOM_TYPES).map(([type, meta]) => {

                    const Icon = ROOM_TYPE_ICONS[type] || Square;

                    return (
                        <button

                            key={type}

                            className={`toolbar-btn ${drawMode === type ? "active" : ""}`}

                            onClick={() => setDrawMode(type)}

                            title={`클릭+드래그로 ${meta.label}을(를) 바로 생성합니다`}

                        >

                            <Icon size={18} />

                            {meta.label}

                        </button>
                    );

                })}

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
                (작성자: 지기석, 260725 피드백 반영). */}

            {/* "초기화"(전체 삭제, 위험한 동작)를 확대/축소 버튼 바로 옆에 두면 오조작
                위험이 있다는 피드백에 따라, Grid/Snap/전체 선택 자리와 서로 위치를
                맞바꿨다 — 이제 혼자 떨어진 그룹이라 확대/축소를 조작하다 실수로 누를
                가능성이 줄어든다 (작성자: 지기석, 260725 피드백 반영). */}
            <div className="toolbar-group">

                <button

                    className="toolbar-btn danger"

                    onClick={resetAll}

                    title="이 층의 모든 구역을 전부 삭제합니다"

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

                    title="배치도 전체를 감싸는 모서리 핸들을 표시합니다 — 드래그하면 전체가 비율대로 확대/축소됩니다"

                >

                    <Expand size={18} />

                    전체 선택

                </button>

            </div>

        </div>

    );

}

export default EditorToolbar;
