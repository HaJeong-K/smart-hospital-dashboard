// (작성자: 지기석) 260726 메인 대시보드 안의 /admin 경로로 최초 작성,
// 260730 완전히 별도 서버(admin 앱)로 이관 — "층/호실 구조 관리" 탭 담당.
// (작성자: 김하정) 260730 "테스트 알람" 탭의 postMessage 연동 구현 및 재설계
// (window.opener 방식 → event.source 핸드셰이크 방식).
// (작성자: 김하정, 260731 반영) frontend "설정 > 데이터" 탭(레이더 센서 서버 연동
// 설정 + 구역별 기기 ID 매핑)을 통째로 이 화면의 "데이터" 탭으로 이관. 상단 타이틀에
// 층/병상/건물 수 요약 통계 스트립을 추가하고 "층/호실 구조 관리" 탭 안의 병원 기본
// 정보 영역에 소제목을 달았다.
// (작성자: 김하정, 260731 재검토) "테스트 알람" 기능이 두 곳으로 나뉘어 있어(이 탭의
// postMessage 방식 + "층/호실 구조 관리" 탭 안 "알람 테스트 툴" 버튼 → 별도 페이지
// AlarmTester.jsx의 backend 방식) 왜 나뉘어 있는지 알기 어렵고 UI도 정돈되지 않았다는
// 피드백에 따라 하나로 통합했다. backend 연동이 이미 검증된 지금은 postMessage
// 방식(대시보드 탭이 열려 있어야만 동작하고, 무작위 구역에만 쏠 수 있던 임시 다리)을
// 쓸 이유가 없어, AlarmTester의 "실제 층/방/구역을 골라 backend로 직접 전송"하는
// 방식을 이 탭 하나로 흡수하고 postMessage 코드와 별도 페이지(AlarmTester.jsx,
// admin/src/App.jsx의 showTester 분기)는 제거했다. 이제 관리자 앱은 대시보드 탭을
// 열어둘 필요 없이 이 화면만으로 테스트 알람을 보낼 수 있다.
// 기능: 관리자 앱의 메인 화면 — 시스템을 처음 설치·구성하는 담당자만 쓰는 화면이다.
//       예전에는 메인 대시보드(frontend/) 안의 /admin 경로였지만, "실제 병원에서는
//       거의 안 쓰는 기능이니 완전히 별도 서버로 분리해달라"는 요청에 따라 이 앱
//       자체를 별도 프로젝트(admin/, 포트 5174)로 떼어냈다.
// 출력: 탭 3개 — "층/호실 구조 관리"(병원 기본정보/로고/층·병동 추가삭제/층별 구조
//       편집 진입 버튼), "테스트 알람"(실제 저장된 층/방/구역을 골라 backend로 알람
//       이벤트를 직접 전송), "데이터"(레이더 센서 게이트웨이 서버 연동 설정 + 구역별
//       기기 ID 매핑).
// 사용 함수/컴포넌트/라이브러리:
//   - react의 useState/useMemo: 현재 탭, 테스트 알람 대상(층/방/구역) 선택, 전송
//     결과, 센서 연결 테스트 상태.
//   - store/useAdminStore.js: 이 앱 전용 로컬 상태(자세한 원리는 store 파일 참고).
//   - components/hospital/*: 병원 정보·로고·층·건물 관리 컴포넌트.
//   - data/floorsData.js의 ALARM_TYPE_LABEL: 낙상/호흡이상/움직임없음/센서오류
//     4종 버튼을 하드코딩 없이 자동 생성.
//   - fetch(POST /events/ingest): "테스트 알람" 탭이 실제 backend(FastAPI)에 이벤트를
//     직접 전송한다 — 대시보드는 hooks/useSensorEventPolling.js(1초 폴링)로 이를
//     그대로 읽어가므로, 대시보드 탭을 열어둘 필요가 없다. 보내는 이벤트에는 위치
//     (층/방/구역)와 알람 유형만 담고 환자 식별 정보는 필드 자체가 없다 — "누구에게
//     일어난 일인지는 감지하지 않는다"는 원칙(백엔드 스키마 SensorEventIn 설계)을
//     테스트 화면에서도 그대로 지킨다.
import { useMemo, useState } from "react";
import {
    ShieldAlert,
    HeartPulse,
    MoonStar,
    Radar,
    Layers3,
    FlaskConical,
    SquarePen,
    CheckCircle2,
    XCircle,
    Database,
    PlugZap,
    WifiOff,
    BedDouble,
    Building2,
} from "lucide-react";

import { useAdminStore } from "../store/useAdminStore";
import { ALARM_TYPE_LABEL } from "../data/floorsData";

import HospitalInfoCard from "../components/hospital/HospitalInfoCard";
import LogoUploader from "../components/hospital/LogoUploader";
import FloorManager from "../components/hospital/FloorManager";
import BuildingManager from "../components/hospital/BuildingManager";
import SaveHospitalButton from "../components/hospital/SaveHospitalButton";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:8000";
const TYPE_ICON = { fall: ShieldAlert, breath: HeartPulse, inactivity: MoonStar, sensor: Radar };

const TABS = [
    { key: "structure", label: "층/호실 구조 관리", icon: Layers3 },
    { key: "test-alarm", label: "테스트 알람", icon: FlaskConical },
    { key: "data", label: "데이터", icon: Database },
];

function AdminPage({ onOpenEditor }) {
    const [tab, setTab] = useState("structure");

    const hospital = useAdminStore((s) => s.hospital);
    const setHospital = useAdminStore((s) => s.setHospital);
    const floors = useAdminStore((s) => s.hospital.floors);

    // (작성자: 김하정, 260731 반영) frontend "설정 > 데이터"에서 이관.
    const sensorIntegration = useAdminStore((s) => s.sensorIntegration);
    const updateSensorIntegration = useAdminStore((s) => s.updateSensorIntegration);
    const updateZoneDeviceId = useAdminStore((s) => s.updateZoneDeviceId);
    const [testStatus, setTestStatus] = useState(null); // null | "testing" | "success" | "fail"

    // (작성자: 김하정, 260731 반영) "테스트 알람" 탭 — 옛 AlarmTester.jsx 페이지를
    // 흡수. alarmFloorId 등은 사용자가 직접 고른 "마지막 선택"만 기억하고, 실제
    // 화면/전송에는 항상 아래 effectiveAlarm* 값을 쓴다 — 그래야 그 선택이 지금
    // floors 안에 더 이상 없어져도(예: admin/src/backendSync.js가 앱을 켜자마자
    // backend에 저장된 구조로 hospital을 통째로 교체하면서 층/방/구역 id가
    // 바뀌는 경우, 혹은 다른 층/방을 편집하다 지금 고른 대상을 지운 경우) 매
    // 렌더마다 자동으로 "그 안의 첫 번째 값"으로 대체된다 — 예전에는 마운트 시
    // 한 번만 초기값을 고르고 이후로는 동기화하지 않아, floors가 바뀐 뒤에도
    // 이제 없는 id가 그대로 남아 "테스트 알람"이 조용히 아무 데도 전송되지
    // 않는(zoneId가 빈 문자열이라 sendTestAlarm이 그냥 return) 문제가 있었다.
    const [alarmFloorId, setAlarmFloorId] = useState(floors[0]?.id || "");
    const effectiveFloorId = floors.some((f) => f.id === alarmFloorId) ? alarmFloorId : (floors[0]?.id || "");
    const alarmFloor = useMemo(() => floors.find((f) => f.id === effectiveFloorId) || null, [floors, effectiveFloorId]);

    const [alarmRoomId, setAlarmRoomId] = useState("");
    const effectiveRoomId = (alarmFloor?.rooms || []).some((r) => r.id === alarmRoomId)
        ? alarmRoomId
        : (alarmFloor?.rooms[0]?.id || "");
    const alarmRoom = useMemo(() => alarmFloor?.rooms.find((r) => r.id === effectiveRoomId) || null, [alarmFloor, effectiveRoomId]);

    const [alarmZoneId, setAlarmZoneId] = useState("");
    const effectiveZoneId = (alarmRoom?.zones || []).some((z) => z.id === alarmZoneId)
        ? alarmZoneId
        : (alarmRoom?.zones?.[0]?.id || "");

    const [alarmResult, setAlarmResult] = useState(null); // { ok, type, message } | null
    const [alarmSending, setAlarmSending] = useState(false);

    // 사용자가 층/방을 직접 바꾸면, 그 밑의 방/구역 선택은 일단 비워둔다 — 위
    // effectiveRoomId/effectiveZoneId 계산이 새 층/방의 첫 번째 값으로 알아서
    // 채워준다.
    function handleAlarmFloorChange(nextFloorId) {
        setAlarmFloorId(nextFloorId);
        setAlarmRoomId("");
        setAlarmZoneId("");
    }

    function handleAlarmRoomChange(nextRoomId) {
        setAlarmRoomId(nextRoomId);
        setAlarmZoneId("");
    }

    async function sendTestAlarm(alarmType) {
        if (!effectiveFloorId || !effectiveRoomId || !effectiveZoneId) return;
        setAlarmSending(true);
        setAlarmResult(null);
        try {
            const res = await fetch(`${API_URL}/events/ingest`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ floor_id: effectiveFloorId, room_id: effectiveRoomId, zone_id: effectiveZoneId, alarm_type: alarmType }),
            });
            if (!res.ok) throw new Error(`status ${res.status}`);
            setAlarmResult({ ok: true, type: alarmType, message: "backend에 전송되었습니다. 대시보드가 1초 안에 반영합니다." });
        } catch (err) {
            setAlarmResult({ ok: false, type: alarmType, message: `전송 실패 — backend(${API_URL})가 켜져 있는지 확인하세요. (${err.message})` });
        } finally {
            setAlarmSending(false);
        }
    }

    // (작성자: 김하정, 260731 반영) frontend "설정 > 데이터"에서 이관 — 아직 실제
    // 레이더 서버에 연결하지는 않으므로(버추얼 인터페이스 단계), 입력값이 채워져
    // 있는지만 확인하는 수준의 연결 테스트다. 실제 하드웨어 연동 시 이 함수를 실제
    // 핸드셰이크 요청으로 교체하면 된다.
    const handleTestConnection = () => {
        setTestStatus("testing");
        setTimeout(() => {
            const filled = sensorIntegration.host.trim() && sensorIntegration.port.trim();
            setTestStatus(filled ? "success" : "fail");
        }, 700);
    };

    return (
        <div className="page-wrap">
            <div className="page-title">
                <div>
                    <h1>관리자</h1>
                    <p>{hospital.name} · 시스템 초기 설치/구성 전용 화면 (메인 대시보드와 별도 서버로 분리됨)</p>
                </div>
            </div>

            {/* (작성자: 김하정, 260731 반영) 지금 병원 구조가 대략 어느 규모인지 탭을
                옮기지 않고도 한눈에 볼 수 있도록 상단에 요약 통계를 추가했다. 처음에는
                일반 배지(chip) 스타일로 넣었는데, 아래 탭 버튼과 시각적으로 구분되지
                않고 여백도 없어 붙어 보인다는 지적에 따라 별도 카드 형태(아이콘 +
                숫자를 강조하는 통계 스트립)로 바꾸고 탭 버튼과의 간격도 넉넉히 줬다. */}
            <div className="admin-stats-strip">
                <div className="admin-stat">
                    <div className="admin-stat__icon"><Layers3 size={16} /></div>
                    <div className="admin-stat__text">
                        <span className="admin-stat__value">{floors.length}</span>
                        <span className="admin-stat__label">층</span>
                    </div>
                </div>
                <div className="admin-stat">
                    <div className="admin-stat__icon"><BedDouble size={16} /></div>
                    <div className="admin-stat__text">
                        <span className="admin-stat__value">{hospital.beds ?? 0}</span>
                        <span className="admin-stat__label">병상</span>
                    </div>
                </div>
                <div className="admin-stat">
                    <div className="admin-stat__icon"><Building2 size={16} /></div>
                    <div className="admin-stat__text">
                        <span className="admin-stat__value">{(hospital.buildings || []).length}</span>
                        <span className="admin-stat__label">건물</span>
                    </div>
                </div>
            </div>

            <div className="chip-group settings-tabs admin-tabs">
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
                    {/* (작성자: 김하정, 260731 반영) 아래로 이어지는 여러 섹션(기본 정보/층·건물
                        관리/구조 편집/저장)의 경계가 헤더 크기만으로는 잘 구분되지 않아, 첫
                        섹션에 소제목을 달아 "지금 무엇을 보고 있는지"를 더 분명히 했다. */}
                    <h2 className="admin-section-heading">기본 정보</h2>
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

            {/* (작성자: 김하정, 260731 재검토) 예전엔 이 탭이 postMessage(대시보드 탭이
                열려 있어야만 동작, 무작위 구역에만 발생 가능)로 동작했는데, "층/호실
                구조 관리" 탭에 있던 별도의 "알람 테스트 툴"(backend 연동, 층/방/구역을
                직접 골라 전송) 버튼과 기능이 겹쳐 두 곳으로 나뉘어 보이는 문제가 있었다.
                backend 연동이 검증된 지금은 postMessage 방식을 쓸 이유가 없어 이 탭
                하나로 통합했다 — 대시보드 탭을 열어둘 필요 없이 여기서 바로 실제 층/방/
                구역을 골라 backend(POST /events/ingest)로 이벤트를 전송한다. */}
            {tab === "test-alarm" && (
                <div className="panel-section">
                    <h3><FlaskConical size={16} /> 테스트 알람 발생</h3>
                    <p className="settings-tab-desc">
                        실제 저장된 층/방/구역을 대상으로 backend에 알람 이벤트를 직접 전송해,
                        대시보드의 모니터링·알람·이벤트 타임라인 화면이 올바르게 동작하는지
                        확인할 수 있습니다. 대시보드 탭을 열어둘 필요 없이, 대시보드가 1초
                        간격으로 스스로 폴링해 반영합니다.
                    </p>

                    {floors.length === 0 ? (
                        <div className="floor-empty">등록된 층이 없습니다. "층/호실 구조 관리" 탭에서 층을 먼저 추가하세요.</div>
                    ) : (
                        <>
                            <div className="chip-group" style={{ marginBottom: 14 }}>
                                <select value={effectiveFloorId} onChange={(e) => handleAlarmFloorChange(e.target.value)}>
                                    {floors.map((f) => (
                                        <option key={f.id} value={f.id}>{f.name}</option>
                                    ))}
                                </select>

                                <select value={effectiveRoomId} onChange={(e) => handleAlarmRoomChange(e.target.value)} disabled={!alarmFloor}>
                                    {(alarmFloor?.rooms || []).map((r) => (
                                        <option key={r.id} value={r.id}>{r.roomNo}</option>
                                    ))}
                                </select>

                                <select value={effectiveZoneId} onChange={(e) => setAlarmZoneId(e.target.value)} disabled={!alarmRoom}>
                                    {(alarmRoom?.zones || []).map((z) => (
                                        <option key={z.id} value={z.id}>{z.label}</option>
                                    ))}
                                </select>
                            </div>

                            <div className="chip-group">
                                {Object.entries(ALARM_TYPE_LABEL).map(([type, label]) => {
                                    const Icon = TYPE_ICON[type] || ShieldAlert;
                                    return (
                                        <button
                                            key={type}
                                            className="chip"
                                            disabled={alarmSending || !effectiveZoneId}
                                            onClick={() => sendTestAlarm(type)}
                                        >
                                            <Icon size={14} /> {label}
                                        </button>
                                    );
                                })}
                            </div>

                            {alarmResult && (
                                <div className={`badge-tag ${alarmResult.ok ? "success" : "danger"}`} style={{ marginTop: 14 }}>
                                    {alarmResult.ok ? <CheckCircle2 size={13} /> : <XCircle size={13} />}
                                    {" "}{ALARM_TYPE_LABEL[alarmResult.type]} — {alarmResult.message}
                                </div>
                            )}
                        </>
                    )}
                </div>
            )}

            {/* (작성자: 김하정, 260731 신규 작성) frontend "설정 > 데이터" 탭을 통째로
                이관 — 실제 병원 운영진이 아니라 설치·구성 담당자만 쓰는 설정이라 이
                관리자 화면 쪽이 더 맞는 위치라는 판단. 내용/동작은 이관 전과 동일하고,
                store만 useDashboardStore → useAdminStore로 바뀌었다. */}
            {tab === "data" && (
                <>
                    <div className="panel-section">
                        <h3><Radar size={16} /> 레이더 센서 서버 연동</h3>
                        <p className="settings-tab-desc">
                            실제 60GHz mmWave 레이더 센서 게이트웨이 서버 정보를 입력해두면, 장비 설치 후
                            바로 실시간 데이터 수신으로 전환할 수 있습니다.
                        </p>

                        <div className="sensor-integration-form">
                            <label>
                                <span>통신 방식</span>
                                <select
                                    value={sensorIntegration.protocol}
                                    onChange={(e) => updateSensorIntegration({ protocol: e.target.value })}
                                >
                                    <option value="mqtt">MQTT</option>
                                    <option value="websocket">WebSocket</option>
                                    <option value="rest">REST (폴링)</option>
                                </select>
                            </label>

                            <label>
                                <span>서버 주소</span>
                                <input
                                    placeholder="예: radar-gateway.hospital.local"
                                    value={sensorIntegration.host}
                                    onChange={(e) => updateSensorIntegration({ host: e.target.value })}
                                />
                            </label>

                            <label>
                                <span>포트</span>
                                <input
                                    placeholder="예: 8883"
                                    value={sensorIntegration.port}
                                    onChange={(e) => updateSensorIntegration({ port: e.target.value })}
                                />
                            </label>

                            <label>
                                <span>API 키 / 토큰</span>
                                <input
                                    placeholder="게이트웨이 인증 키 (선택)"
                                    value={sensorIntegration.apiKey}
                                    onChange={(e) => updateSensorIntegration({ apiKey: e.target.value })}
                                />
                            </label>
                        </div>

                        <div className="toggle-row">
                            <div>
                                <div className="toggle-row__label">연결 끊김 시 자동 재연결</div>
                                <div className="toggle-row__desc">
                                    네트워크가 일시적으로 끊겼다가 복구되면 자동으로 재연결을 시도합니다.
                                </div>
                            </div>
                            <button
                                className={`switch ${sensorIntegration.autoReconnect ? "on" : ""}`}
                                onClick={() => updateSensorIntegration({ autoReconnect: !sensorIntegration.autoReconnect })}
                            >
                                <span className="switch__knob" />
                            </button>
                        </div>

                        <div className="patient-actions" style={{ marginTop: 6, alignItems: "center" }}>
                            <button className="toolbar-btn primary" onClick={handleTestConnection} disabled={testStatus === "testing"}>
                                <PlugZap size={14} /> {testStatus === "testing" ? "연결 확인 중..." : "연결 테스트"}
                            </button>
                            {testStatus === "success" && (
                                <span className="badge-tag success"><CheckCircle2 size={12} /> 설정값 확인됨</span>
                            )}
                            {testStatus === "fail" && (
                                <span className="badge-tag danger"><WifiOff size={12} /> 서버 주소/포트를 입력하세요</span>
                            )}
                        </div>
                    </div>

                    <div className="panel-section">
                        <h3>구역별 센서 기기 매핑</h3>
                        <p className="settings-tab-desc">
                            각 구역(병상/화장실/공용공간 등)을 실제 센서 장비의 고유 ID(시리얼 번호 등)와
                            연결합니다. 기기 ID를 입력하면 "연동됨"으로 표시됩니다.
                        </p>

                        {floors.length === 0 ? (
                            <div className="floor-empty">등록된 층이 없습니다. "층/호실 구조 관리" 탭에서 층을 먼저 추가하세요.</div>
                        ) : (
                            <div className="table-wrap">
                                <table className="data-table">
                                    <thead>
                                        <tr>
                                            <th>위치</th>
                                            <th>구역</th>
                                            <th>기기 ID</th>
                                            <th>상태</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {floors.flatMap((floor) =>
                                            floor.rooms.flatMap((room) =>
                                                (room.zones || []).map((zone) => (
                                                    <tr key={zone.id}>
                                                        <td>{floor.name} {room.roomNo}</td>
                                                        <td>{zone.label}</td>
                                                        <td>
                                                            <input
                                                                className="device-id-input"
                                                                placeholder="예: RS-2400-001"
                                                                value={zone.deviceId || ""}
                                                                onChange={(e) => updateZoneDeviceId(floor.id, room.id, zone.id, e.target.value)}
                                                            />
                                                        </td>
                                                        <td>
                                                            {zone.deviceId ? (
                                                                <span className="badge-tag success">연동됨</span>
                                                            ) : (
                                                                <span className="badge-tag neutral">미연동</span>
                                                            )}
                                                        </td>
                                                    </tr>
                                                )),
                                            ),
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>
                </>
            )}
        </div>
    );
}

export default AdminPage;
