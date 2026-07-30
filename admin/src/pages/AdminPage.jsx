// (작성자: 지기석) 260726 메인 대시보드 안의 /admin 경로로 최초 작성,
// 260730 완전히 별도 서버(admin 앱)로 이관 — "층/호실 구조 관리" 탭 담당.
// (작성자: 김하정) 260730 "테스트 알람" 탭의 postMessage 연동 구현 및 재설계
// (window.opener 방식 → event.source 핸드셰이크 방식) — 대시보드와의 실시간
// 연동 로직은 store/useDashboardStore.js의 알람 로직과 마찬가지로 김하정 담당.
// 기능: 관리자 앱의 메인 화면 — 시스템을 처음 설치·구성하는 담당자만 쓰는 화면이다.
//       예전에는 메인 대시보드(frontend/) 안의 /admin 경로였지만, "실제 병원에서는
//       거의 안 쓰는 기능이니 완전히 별도 서버로 분리해달라"는 요청에 따라 이 앱
//       자체를 별도 프로젝트(admin/, 포트 5174)로 떼어냈다.
// 출력: 탭 2개 — "층/호실 구조 관리"(병원 기본정보/로고/층·병동 추가삭제/층별 구조
//       편집 진입 버튼), "테스트 알람"(알람 유형별 즉시 전송 버튼 + 자동 시뮬레이션 토글).
// 사용 함수/컴포넌트/라이브러리:
//   - react의 useState/useEffect/useRef: 현재 탭, 대시보드 연결 상태, 전송 상태 메시지,
//     자동 시뮬레이션 타이머, 연결된 대시보드 창에 대한 참조.
//   - store/useAdminStore.js: 이 앱 전용 로컬 상태(자세한 원리는 store 파일 참고).
//   - components/hospital/*: 병원 정보·로고·층·건물 관리 컴포넌트.
//   - data/floorsData.js의 ALARM_TYPE_LABEL: 낙상/호흡이상/움직임없음/센서오류
//     4종 버튼을 하드코딩 없이 자동 생성.
// ⚠ postMessage 연동 방식 (백엔드 연동 담당자에게 — 두 번째 시도, 첫 번째는 실패):
//    처음에는 이 탭을 여는 대시보드 쪽 링크가 target="_blank"으로 열리니 이 창의
//    window.opener가 그 대시보드를 가리킬 거라 가정하고 그걸 이용했는데, 실제
//    브라우저(최신 Chrome/Edge 등)에서 확인해보니 rel 속성과 무관하게 교차 출처
//    target="_blank" 탐색에는 기본적으로 window.opener가 비워지는 것으로 확인됐다
//    (2026-07-30 피드백 — 실 브라우저 테스트로 발견). 그래서 대신, 대시보드 쪽이
//    window.open()으로 이 창을 직접 열어 그 참조를 들고 있다가 주기적으로 "HELLO"
//    신호를 보내는 방식으로 바꿨다(frontend/src/adminLink.js 참고) — 그 신호를
//    받으면 event.source(신호를 보낸 창에 대한 참조)로 대시보드 창을 정확히
//    찾아낼 수 있다. event.source는 window.opener와 달리 브라우저의 창 격리
//    정책과 무관하게 항상 정확하다. 정식 백엔드 API가 생기면 이 postMessage
//    코드는 실제 API 호출로 바꾸면 된다.
import { useEffect, useRef, useState } from "react";
import {
    ShieldAlert,
    HeartPulse,
    MoonStar,
    Radar,
    Layers3,
    FlaskConical,
    PlayCircle,
    StopCircle,
    SquarePen,
    TriangleAlert,
    CheckCircle2,
} from "lucide-react";

import { useAdminStore } from "../store/useAdminStore";
import { ALARM_TYPE_LABEL } from "../data/floorsData";

import HospitalInfoCard from "../components/hospital/HospitalInfoCard";
import LogoUploader from "../components/hospital/LogoUploader";
import FloorManager from "../components/hospital/FloorManager";
import BuildingManager from "../components/hospital/BuildingManager";
import SaveHospitalButton from "../components/hospital/SaveHospitalButton";

const TYPE_ICON = { fall: ShieldAlert, breath: HeartPulse, inactivity: MoonStar, sensor: Radar };

const TABS = [
    { key: "structure", label: "층/호실 구조 관리", icon: Layers3 },
    { key: "test-alarm", label: "테스트 알람", icon: FlaskConical },
];

// frontend/src/adminLink.js의 ADMIN_APP_URL과 반대 방향 짝 — 이 값과 정확히
// 일치하는 origin에서 온 메시지만 신뢰한다.
const DASHBOARD_ORIGIN = import.meta.env.VITE_DASHBOARD_URL || "http://localhost:5173";

function AdminPage({ onOpenEditor, onOpenTester }) {
    const [tab, setTab] = useState("structure");

    const hospital = useAdminStore((s) => s.hospital);
    const setHospital = useAdminStore((s) => s.setHospital);
    const floors = useAdminStore((s) => s.hospital.floors);

    // 대시보드가 보낸 "HELLO" 신호를 받으면 event.source(그 대시보드 창에 대한
    // 참조)를 여기 저장해 둔다 — 이후 테스트 알람을 이 참조로 다시 보낸다.
    const dashboardWindowRef = useRef(null);
    const [connected, setConnected] = useState(false);
    const [lastHelloAt, setLastHelloAt] = useState(null);

    const [sentStatus, setSentStatus] = useState(null); // { type, at } | null
    const [autoSim, setAutoSim] = useState(false);

    useEffect(() => {
        function handleMessage(event) {
            if (event.origin !== DASHBOARD_ORIGIN) return;
            if (event.data?.source !== "shcd-dashboard") return;
            if (event.data.type === "HELLO") {
                dashboardWindowRef.current = event.source;
                setConnected(true);
                setLastHelloAt(Date.now());
            }
        }
        window.addEventListener("message", handleMessage);
        return () => window.removeEventListener("message", handleMessage);
    }, []);

    const sendTestAlarm = (type) => {
        if (!dashboardWindowRef.current) return;
        dashboardWindowRef.current.postMessage(
            { source: "shcd-admin", type: "TRIGGER_TEST_ALARM", alarmType: type },
            DASHBOARD_ORIGIN,
        );
        setSentStatus({ type, at: Date.now() });
    };

    // 자동 이벤트 시뮬레이션 — 실제 하드웨어 없이도 시스템이 살아있는 것처럼 대시보드를
    // 계속 테스트하고 싶을 때 사용. 20초마다 무작위 유형을 대시보드로 전송한다.
    useEffect(() => {
        if (!autoSim || !connected) return;
        const types = Object.keys(ALARM_TYPE_LABEL);
        const timer = setInterval(() => {
            sendTestAlarm(types[Math.floor(Math.random() * types.length)]);
        }, 20000);
        return () => clearInterval(timer);
    }, [autoSim, connected]);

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

                    {/* 실제 backend API로 알람 유형별 테스트 이벤트를 전송하는 별도 페이지 진입
                        버튼 — 위 "테스트 알람" 탭(postMessage 방식)과는 별개의 새 도구다
                        (작성자: 지기석, 260730 2차 검토, backend 연동 이후 추가). */}
                    <div className="panel-section">
                        <h3><FlaskConical size={16} /> 알람 테스트 툴 (backend 연동)</h3>
                        <p className="settings-tab-desc">
                            실제 저장된 층/방/구역을 대상으로 backend(POST /events/ingest)에 알람
                            이벤트를 직접 전송해 테스트할 수 있는 별도 페이지입니다.
                        </p>
                        <button className="toolbar-btn primary" onClick={onOpenTester}>
                            <FlaskConical size={16} /> 테스트 툴 열기
                        </button>
                    </div>

                    <SaveHospitalButton hospital={hospital} />
                </>
            )}

            {tab === "test-alarm" && (
                <div className="panel-section">
                    <h3><FlaskConical size={16} /> 테스트 알람 발생</h3>
                    <p className="settings-tab-desc">
                        실제 센서 장비 없이도 각 알람 유형을 개별적으로 발생시켜, 대시보드의
                        모니터링·알람·이벤트 타임라인 화면이 올바르게 동작하는지 확인할 수 있습니다.
                        무작위로 고른 구역에 알람을 즉시 발생시킵니다.
                    </p>

                    {connected ? (
                        <div className="badge-tag success" style={{ marginBottom: 14 }}>
                            <CheckCircle2 size={13} /> 대시보드 탭에 연결되었습니다.
                        </div>
                    ) : (
                        <>
                            <div className="badge-tag danger" style={{ marginBottom: 8 }}>
                                <TriangleAlert size={13} /> 아직 대시보드 탭과 연결되지 않았습니다 — 잠시
                                기다리거나, 대시보드 화면의 "관리자" 메뉴를 다시 눌러 이 창을 새로 열어보세요.
                            </div>
                            <div
                                style={{
                                    marginBottom: 14,
                                    padding: "10px 12px",
                                    background: "var(--surface2)",
                                    border: "1px solid var(--border)",
                                    borderRadius: 10,
                                    fontFamily: "monospace",
                                    fontSize: 12.5,
                                    color: "var(--text-secondary)",
                                    lineHeight: 1.7,
                                }}
                            >
                                <div>대시보드 예상 주소: {DASHBOARD_ORIGIN}</div>
                                <div>연결 상태: {connected ? "연결됨" : "연결 대기 중"}</div>
                                <div>마지막 신호 수신: {lastHelloAt ? new Date(lastHelloAt).toLocaleTimeString("ko-KR") : "(없음)"}</div>
                                <div>안내: 이 창이 대시보드의 "관리자" 버튼으로 열렸다면, 대시보드가 1초
                                    간격으로 신호를 보내고 있어야 합니다. 위 "마지막 신호 수신"이 계속
                                    "(없음)"이면 대시보드 탭이 열려 있는지, 대시보드 개발 서버가
                                    {" "}{DASHBOARD_ORIGIN}{" "}에서 실행 중인지 확인해주세요.</div>
                            </div>
                        </>
                    )}

                    <div className="chip-group">
                        {Object.entries(ALARM_TYPE_LABEL).map(([type, label]) => {
                            const Icon = TYPE_ICON[type] || ShieldAlert;
                            return (
                                <button
                                    key={type}
                                    className="chip"
                                    disabled={!connected}
                                    onClick={() => sendTestAlarm(type)}
                                >
                                    <Icon size={14} /> {label}
                                </button>
                            );
                        })}
                    </div>

                    {sentStatus && (
                        <div className="badge-tag success" style={{ marginTop: 10 }}>
                            <CheckCircle2 size={13} /> {ALARM_TYPE_LABEL[sentStatus.type]} 알람을 대시보드로 전송했습니다.
                        </div>
                    )}

                    <div className="toggle-row" style={{ marginTop: 18 }}>
                        <div>
                            <div className="toggle-row__label">
                                {autoSim ? <PlayCircle size={15} /> : <StopCircle size={15} />}
                                {" "}자동 이벤트 시뮬레이션
                            </div>
                            <div className="toggle-row__desc">
                                20초마다 무작위 유형의 알람을 대시보드로 전송합니다. 이 탭을 벗어나거나
                                대시보드 탭을 닫으면 자동으로 멈춥니다.
                            </div>
                        </div>
                        <button
                            className={`switch ${autoSim ? "on" : ""}`}
                            onClick={() => setAutoSim((v) => !v)}
                            disabled={!connected}
                        >
                            <span className="switch__knob" />
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}

export default AdminPage;
