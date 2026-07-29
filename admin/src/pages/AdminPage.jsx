// (작성자: 지기석) 260726 메인 대시보드 안의 /admin 경로로 최초 작성,
// 260730 완전히 별도 서버(admin 앱)로 이관
// 기능: 관리자 앱의 메인 화면 — 시스템을 처음 설치·구성하는 담당자만 쓰는 화면이다.
//       예전에는 메인 대시보드(frontend/) 안의 /admin 경로였지만, "실제 병원에서는
//       거의 안 쓰는 기능이니 완전히 별도 서버로 분리해달라"는 요청에 따라 이 앱
//       자체를 별도 프로젝트(admin/, 포트 5174)로 떼어냈다.
// 출력: 탭 2개 — "층/호실 구조 관리"(병원 기본정보/로고/층·병동 추가삭제/층별 구조
//       편집 진입 버튼), "테스트 알람"(현재는 백엔드 미연동 안내만 표시 — 아래 참고).
// 사용 함수/컴포넌트/라이브러리:
//   - react의 useState: 현재 탭.
//   - store/useAdminStore.js: 이 앱 전용 로컬 상태(자세한 원리는 store 파일 참고).
//   - components/hospital/*: 병원 정보·로고·층·건물 관리 컴포넌트.
// ⚠ 백엔드 연동 담당자에게: "테스트 알람" 탭은 원래 메인 대시보드의 알람/이벤트
//    상태를 실시간으로 건드리는 기능이었다. 지금은 이 앱과 메인 대시보드가 서로
//    다른 origin이라 브라우저 localStorage를 공유할 수 없어서, 실제로 알람을
//    발생시키는 버튼 자체를 만들지 않고 "백엔드 연동 후 사용 가능" 안내만 두었다 —
//    백엔드 API가 준비되면 이 자리에 실제 트리거 버튼(POST /api/alarms/test 같은
//    호출)을 붙이면 된다.
import { useState } from "react";
import { Layers3, FlaskConical, SquarePen, Construction } from "lucide-react";

import { useAdminStore } from "../store/useAdminStore";

import HospitalInfoCard from "../components/hospital/HospitalInfoCard";
import LogoUploader from "../components/hospital/LogoUploader";
import FloorManager from "../components/hospital/FloorManager";
import BuildingManager from "../components/hospital/BuildingManager";
import SaveHospitalButton from "../components/hospital/SaveHospitalButton";

const TABS = [
    { key: "structure", label: "층/호실 구조 관리", icon: Layers3 },
    { key: "test-alarm", label: "테스트 알람", icon: FlaskConical },
];

function AdminPage({ onOpenEditor }) {
    const [tab, setTab] = useState("structure");

    const hospital = useAdminStore((s) => s.hospital);
    const setHospital = useAdminStore((s) => s.setHospital);
    const floors = useAdminStore((s) => s.hospital.floors);

    return (
        <div className="page-wrap">
            <div className="page-title">
                <div>
                    <h1>관리자</h1>
                    <p>{hospital.name} · 시스템 초기 설치/구성 전용 화면 (메인 대시보드와 별도 서버로 분리됨)</p>
                </div>
            </div>

            <div className="chip-group settings-tabs">
                {TABS.map(({ key, label, icon: Icon }) => (
                    <button
                        key={key}
                        className={`chip ${tab === key ? "active" : ""}`}
                        onClick={() => setTab(key)}
                    >
                        <Icon size={14} /> {label}
                    </button>
                ))}
            </div>

            {tab === "structure" && (
                <>
                    <div className="hospital-grid">
                        <HospitalInfoCard hospital={hospital} setHospital={setHospital} />
                        <LogoUploader hospital={hospital} setHospital={setHospital} />
                    </div>

                    <FloorManager hospital={hospital} setHospital={setHospital} onOpenEditor={onOpenEditor} />
                    <BuildingManager hospital={hospital} setHospital={setHospital} />

                    <div className="panel-section">
                        <h3><SquarePen size={16} /> 층별 호실/구역 구조 편집</h3>
                        {floors.length === 0 && (
                            <div className="floor-empty">등록된 층이 없습니다. 위에서 층을 먼저 추가하세요.</div>
                        )}
                        <div className="room-manage-list">
                            {floors.map((floor) => (
                                <div className="room-manage-item" key={floor.id}>
                                    <div className="room-manage-summary">
                                        <strong>{floor.name}</strong>
                                        <span className="room-manage-type">{floor.rooms.length}개 구역 · 병상 {floor.beds}개</span>
                                        <button
                                            className="toolbar-btn primary"
                                            style={{ marginLeft: "auto" }}
                                            onClick={() => onOpenEditor(floor.id)}
                                        >
                                            <SquarePen size={16} /> 구조 편집
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>

                    <SaveHospitalButton hospital={hospital} />
                </>
            )}

            {tab === "test-alarm" && (
                <div className="panel-section">
                    <h3><FlaskConical size={16} /> 테스트 알람 발생</h3>
                    <div className="floor-empty" style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10, padding: "32px 24px" }}>
                        <Construction size={30} />
                        <strong>백엔드 연동 후 사용 가능합니다.</strong>
                        <span style={{ textAlign: "center", maxWidth: 420 }}>
                            이 앱은 메인 대시보드와 완전히 분리된 별도 서버라, 지금은 브라우저 저장소를
                            공유하지 않습니다. 백엔드 API가 연결되면 이 자리에서 낙상/호흡이상/움직임없음/
                            센서오류 알람을 실제 대시보드에 즉시 발생시킬 수 있게 됩니다.
                        </span>
                    </div>
                </div>
            )}
        </div>
    );
}

export default AdminPage;
