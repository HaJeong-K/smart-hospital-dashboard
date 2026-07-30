// (작성자: 지기석) 260713 최초 작성, 260730 관리자 앱 분리에 따라 라우팅 없이
// onOpenEditor 콜백으로 화면 전환하도록 수정
// 기능: 관리자 앱의 "층/호실 구조 관리" 탭에서 쓰는 층 목록 카드 — 층 추가/삭제,
//       평면도 이미지 업로드/제거, 층 이름 변경, Floor Editor(구조 편집)로 진입하는
//       버튼을 제공한다.
// 출력: 층 카드 목록(썸네일, 방/센서/병상 개수, 평면도/제거/Floor Editor/삭제 버튼)
//       + 하단 합계 요약(총 층수/병실/센서/병상).
// 사용: react의 useRef(파일 입력창 참조), store/useAdminStore.js의 addFloor/removeFloor,
//       브라우저 내장 URL.createObjectURL(업로드한 이미지 파일을 미리보기 가능한 임시
//       URL로 변환). 이 앱은 별도 라우터 없이 화면이 2개뿐이라, Floor Editor로 이동은
//       상위(App.jsx)에서 내려주는 onOpenEditor(floorId) 콜백으로 처리한다.
import { useRef, useState } from "react";

import {
    Plus,
    Trash2,
    Upload,
    Building2,
    Radar,
    BedDouble,
    SquarePen,
    Image,
    ImageOff,
    ChevronRight,
    Loader2,
} from "lucide-react";

import { useAdminStore } from "../../store/useAdminStore";
import { uploadImageToBackend } from "../../utils/uploadImage";

function FloorManager({

    hospital,

    setHospital,

    onOpenEditor,

}) {

    const removeFloorFromStore = useAdminStore((s) => s.removeFloor);
    // 예전에는 이 화면이 층 생성 로직을 자체 구현(`floor-${Date.now()}` id, Floor Editor로
    // 자동 이동 없음)해서, "호실별 관리"에서 층을 추가할 때(스토어의 addFloor 액션 재사용,
    // uid("floor") id, 생성 후 바로 Floor Editor로 이동)와 동작이 서로 달랐다 — 스토어
    // 액션 하나로 통일한다 (작성자: 지기석, 260725 피드백 반영).
    const addFloorToStore = useAdminStore((s) => s.addFloor);

    const fileRefs = useRef({});
    const [uploadingFloorId, setUploadingFloorId] = useState(null);

    const addFloor = () => {
        const id = addFloorToStore();
        onOpenEditor(id);
    };

    const removeFloor = (id) => {

        if (!window.confirm("층을 삭제하시겠습니까? 해당 층의 활성 알람도 함께 정리됩니다.")) return;

        removeFloorFromStore(id);

    };

    const renameFloor = (id, value) => {

        setHospital(prev => ({

            ...prev,

            floors: prev.floors.map(floor =>

                floor.id === id

                    ? {

                        ...floor,

                        name: value,

                    }

                    : floor

            ),

        }));

    };

    // (지기석, 260730 재검토) URL.createObjectURL(file)로 만든 blob: URL은 이 탭의
    // 세션에서만 유효해서, 새로고침하면 admin 자기 화면도 깨지고 다른 origin인
    // 대시보드(frontend/)에서는 애초에 열리지 않았다 — 실제로 백엔드에 업로드하고
    // 그 응답 URL을 저장하도록 바꿔, 어느 화면에서 열어도 동일하게 보이게 한다.
    const uploadFloor = async (id, file) => {

        if (!file) return;

        setUploadingFloorId(id);

        try {

            const src = await uploadImageToBackend(file);

            setHospital(prev => ({

                ...prev,

                floors: prev.floors.map(floor =>

                    floor.id === id

                        ? {

                            ...floor,

                            floorMap: { ...(floor.floorMap || { type: "image", width: 1000, height: 700 }), src },

                        }

                        : floor

                ),

            }));

        } catch (err) {

            alert(`평면도 업로드에 실패했습니다: ${err.message}`);

        } finally {

            setUploadingFloorId(null);

        }

    };

    // 평면도 이미지를 넣고 Floor Editor에서 방/벽/문을 다 그린 뒤에는, 배경 이미지만
    // 떼어내고 싶을 때가 있다(예: 저작권/보안상 원본 도면을 최종 화면에 남기지 않으려는
    // 경우) — floorMap.src만 비우고 rooms/walls/doors/structures는 건드리지 않는다.
    const removeFloorImage = (id) => {

        if (!window.confirm("평면도 이미지를 제거하시겠습니까? 그려둔 방/벽/문은 그대로 유지됩니다.")) return;

        setHospital(prev => ({

            ...prev,

            floors: prev.floors.map(floor =>

                floor.id === id

                    ? {

                        ...floor,

                        floorMap: { ...(floor.floorMap || { type: "image", width: 1000, height: 700 }), src: null },

                    }

                    : floor

            ),

        }));

    };

    const openEditor = (floor) => {
        onOpenEditor(floor.id);
    };

    return (

        <div className="hospital-card">

            <div className="hospital-card-header">

                <div className="header-title">

                    <Building2 size={22}/>

                    <h2>

                        층 관리

                    </h2>

                </div>

                <button

                    className="toolbar-btn"

                    onClick={addFloor}

                >

                    <Plus size={18}/>

                    층 추가

                </button>

            </div>

            {

                hospital.floors.length===0 && (

                    <div className="floor-empty">

                        등록된 층이 없습니다.

                    </div>

                )

            }

            <div className="floor-list">

                {

                    hospital.floors.map(floor=>(

                        <div

                            className="floor-card"

                            key={floor.id}

                        >

                            <div className="floor-thumbnail-wrapper">

                                {

                                    floor.floorMap?.src ? (

                                        <img

                                            src={floor.floorMap.src}

                                            className="floor-thumbnail"

                                            alt="floor"

                                        />

                                    ) : (

                                        <div className="floor-thumbnail empty">

                                            <Image

                                                size={34}

                                            />

                                        </div>

                                    )

                                }

                            </div>

                            <div className="floor-content">

                                <div className="floor-top">

                                    <input

                                        className="floor-name"

                                        value={floor.name}

                                        onChange={(e)=>

                                            renameFloor(

                                                floor.id,

                                                e.target.value

                                            )

                                        }

                                    />

                                </div>

                                <div className="floor-info">

                                    <span>

                                        <BedDouble size={15}/>

                                        {floor.rooms.length}

                                        &nbsp;Rooms

                                    </span>

                                    <span>

                                        <Radar size={15}/>

                                        {floor.sensors.length}

                                        &nbsp;Sensors

                                    </span>

                                    <span>

                                        <ChevronRight size={15}/>

                                        {floor.beds}

                                        &nbsp;Beds

                                    </span>

                                </div>
                                                                <div className="floor-actions">

                                    <button
                                        className="toolbar-btn"
                                        disabled={uploadingFloorId === floor.id}
                                        onClick={() =>
                                            fileRefs.current[floor.id]?.click()
                                        }
                                    >
                                        {uploadingFloorId === floor.id
                                            ? <Loader2 size={16} className="spin" />
                                            : <Upload size={16} />}
                                        {uploadingFloorId === floor.id ? "업로드 중..." : "평면도"}
                                    </button>

                                    <button
                                        className="toolbar-btn"
                                        onClick={() => removeFloorImage(floor.id)}
                                        disabled={!floor.floorMap?.src}
                                        title="평면도 이미지만 제거합니다 (그려둔 방/벽/문은 유지됩니다)"
                                    >
                                        <ImageOff size={16} />
                                        평면도 제거
                                    </button>

                                    <button
                                        className="toolbar-btn primary"
                                        onClick={() => openEditor(floor)}
                                    >
                                        <SquarePen size={16} />
                                        Floor Editor
                                    </button>

                                    <button
                                        className="toolbar-btn danger"
                                        onClick={() => removeFloor(floor.id)}
                                    >
                                        <Trash2 size={16} />
                                    </button>

                                    <input
                                        hidden
                                        type="file"
                                        accept="image/*"
                                        ref={(el) => {
                                            fileRefs.current[floor.id] = el;
                                        }}
                                        onChange={(e) =>
                                            uploadFloor(
                                                floor.id,
                                                e.target.files[0]
                                            )
                                        }
                                    />

                                </div>

                            </div>

                        </div>

                    ))

                }

            </div>

            <div className="floor-summary">

                <div className="summary-card">

                    <span>총 층수</span>

                    <strong>

                        {hospital.floors.length}

                    </strong>

                </div>

                <div className="summary-card">

                    <span>총 병실</span>

                    <strong>

                        {

                            hospital.floors.reduce(

                                (sum, floor) =>

                                    sum + floor.rooms.length,

                                0

                            )

                        }

                    </strong>

                </div>

                <div className="summary-card">

                    <span>총 센서</span>

                    <strong>

                        {

                            hospital.floors.reduce(

                                (sum, floor) =>

                                    sum + floor.sensors.length,

                                0

                            )

                        }

                    </strong>

                </div>

                <div className="summary-card">

                    <span>총 병상</span>

                    <strong>

                        {

                            hospital.floors.reduce(

                                (sum, floor) =>

                                    sum + floor.beds,

                                0

                            )

                        }

                    </strong>

                </div>

            </div>

        </div>

    );

}

export default FloorManager;