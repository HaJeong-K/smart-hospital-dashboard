// (작성자: 지기석) 260713 최초 작성, 260726 병원/층 관리 탭 + 테스트 알람 기능을
// 관리자 페이지로 이관
// 기능: 사이드바 "설정" 메뉴("/settings")의 화면 — 화면 테마, 서버 연결 시뮬레이션,
//       사용자 및 권한(mock), 알림(팝업/소리), 실제 레이더 센서 서버 연동 설정을
//       탭으로 묶어 관리한다.
// 출력: 탭 4개 — 일반(다크모드/서버연결/시스템 상태), 사용자 및 권한(담당자 목록
//       추가/수정/삭제), 알림(팝업·소리 on/off), 데이터(레이더 센서 게이트웨이 서버
//       주소/프로토콜 설정 + 구역별 기기 ID 매핑 표).
// 사용 함수/컴포넌트/라이브러리:
//   - react의 useState: 현재 탭, 사용자 입력 폼, 연결 테스트 상태.
//   - hooks/useTheme.js: 다크/라이트 테마 값 읽기·전환.
//   - store/useDashboardStore.js: connectionStatus/users/notificationSettings/
//     sensorIntegration 구독 및 해당 액션들.
//   - components/dashboard/SystemStatus.jsx: FastAPI/Radar/Database/Security
//     상태 카드(일반 탭 하단).
import { useState } from "react";
import {
    Wifi,
    WifiOff,
    SlidersHorizontal,
    Users as UsersIcon,
    Bell,
    Database,
    UserPlus,
    Trash2,
    Volume2,
    VolumeX,
    Radar,
    PlugZap,
    CheckCircle2,
} from "lucide-react";

import useTheme from "../hooks/useTheme";
import { useDashboardStore } from "../store/useDashboardStore";

import SystemStatus from "../components/dashboard/SystemStatus";

function ToggleRow({ label, desc, on, onToggle }) {
    return (
        <div className="toggle-row">
            <div>
                <div className="toggle-row__label">{label}</div>
                {desc && <div className="toggle-row__desc">{desc}</div>}
            </div>
            <button className={`switch ${on ? "on" : ""}`} onClick={onToggle}>
                <span className="switch__knob" />
            </button>
        </div>
    );
}

const TABS = [
    { key: "general", label: "일반", icon: SlidersHorizontal },
    { key: "users", label: "사용자 및 권한", icon: UsersIcon },
    { key: "notifications", label: "알림", icon: Bell },
    { key: "data", label: "데이터", icon: Database },
];

const ROLE_OPTIONS = ["관리자", "수간호사", "간호사", "요양보호사"];

// 설정 화면 — 테마/연동 시뮬레이션, 사용자 및 권한 관리, 알림(소리/팝업) 설정,
// 레이더 센서 서버 연동을 탭으로 묶어 관리한다.
// 병원·층/병동 관리와 테스트 알람 발생 기능은 실제 병원 운영진이 일상적으로 쓰는 기능이
// 아니라 개발/설치 단계에서만 필요한 관리자 전용 기능이라, 별도 관리자 페이지(/admin)로
// 옮겼다 (작성자: 지기석, 260726 피드백 반영 6번 — "완전 별도 서버"까지는 아니더라도 최소한 화면/경로는
// 분리해달라는 요청).
// "데이터" 탭은 예전에 데모 데이터 초기화 버튼만 있었는데, 실제 병원 납품 시에는 필요
// 없는 기능이라 제거하고 실제 레이더 센서 게이트웨이와 연동하기 위한 서버 설정 +
// 구역별 기기 ID 매핑 화면으로 교체했다 (작성자: 지기석, 260718 피드백 반영, T57).
const API_URL = import.meta.env.VITE_API_URL || "http://localhost:8000";

function SettingsPage() {
    const { theme, toggleTheme } = useTheme();
    const connectionStatus = useDashboardStore((s) => s.connectionStatus);
    const markBackendReachable = useDashboardStore((s) => s.markBackendReachable);
    const markBackendUnreachable = useDashboardStore((s) => s.markBackendUnreachable);
    const hospitalName = useDashboardStore((s) => s.hospital.name);
    const floors = useDashboardStore((s) => s.hospital.floors);

    const sensorIntegration = useDashboardStore((s) => s.sensorIntegration);
    const updateSensorIntegration = useDashboardStore((s) => s.updateSensorIntegration);
    const updateZoneDeviceId = useDashboardStore((s) => s.updateZoneDeviceId);

    const users = useDashboardStore((s) => s.users);
    const addUser = useDashboardStore((s) => s.addUser);
    const updateUser = useDashboardStore((s) => s.updateUser);
    const removeUser = useDashboardStore((s) => s.removeUser);

    const notificationSettings = useDashboardStore((s) => s.notificationSettings);
    const updateNotificationSettings = useDashboardStore((s) => s.updateNotificationSettings);

    const [tab, setTab] = useState("general");
    const [newUser, setNewUser] = useState({ name: "", role: "간호사", email: "" });
    const [testStatus, setTestStatus] = useState(null); // null | "testing" | "success" | "fail"

    // 아직 실제 레이더 서버에 연결하지는 않으므로(버추얼 인터페이스 단계), 입력값이
    // 채워져 있는지만 확인하는 수준의 연결 테스트다. 실제 하드웨어 연동 시 이 함수를
    // 실제 핸드셰이크 요청으로 교체하면 된다.
    const handleTestConnection = () => {
        setTestStatus("testing");
        setTimeout(() => {
            const filled = sensorIntegration.host.trim() && sensorIntegration.port.trim();
            setTestStatus(filled ? "success" : "fail");
        }, 700);
    };

    // (지기석, 260730 재검토) connectionStatus는 이제 폴링 훅이 실제 통신 성공/연속
    // 실패로 갱신하는 진짜 값이라, 여기서 수동으로 뒤집을 수 있게 두면 다음 폴링
    // 성공 시 바로 덮어써져 혼란만 준다 — 즉시 재확인 버튼으로 바꿨다.
    const handleRecheckConnection = async () => {
        try {
            const res = await fetch(`${API_URL}/health`);
            if (res.ok) markBackendReachable();
            else markBackendUnreachable();
        } catch {
            markBackendUnreachable();
        }
    };

    const handleAddUser = () => {
        if (!newUser.name.trim()) return;
        addUser(newUser);
        setNewUser({ name: "", role: "간호사", email: "" });
    };

    return (
        <div className="page-wrap">
            <div className="page-title">
                <div>
                    <h1>설정</h1>
                    <p>{hospitalName} · 시스템 및 운영 환경설정</p>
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

            {tab === "general" && (
                <>
                    <div className="panel-section">
                        <h3>화면</h3>
                        <ToggleRow
                            label={theme === "dark" ? "다크 모드" : "라이트 모드"}
                            desc="야간 관제 환경에서는 다크 모드, 주간/일반 사무 환경에서는 라이트 모드를 권장합니다."
                            on={theme === "dark"}
                            onToggle={toggleTheme}
                        />
                    </div>

                    <div className="panel-section">
                        <h3>연동</h3>
                        <div className="toggle-row">
                            <div>
                                <div className="toggle-row__label">
                                    {connectionStatus === "connected" ? <Wifi size={15} /> : <WifiOff size={15} />}
                                    {" "}서버 연결 상태 — {connectionStatus === "connected" ? "연결됨" : "연결 끊김"}
                                </div>
                                <div className="toggle-row__desc">
                                    백엔드(FastAPI) 폴링 성공/연속 실패를 그대로 반영하는 실제 상태입니다.
                                </div>
                            </div>
                            <button className="toolbar-btn" onClick={handleRecheckConnection}>
                                <Wifi size={14} /> 지금 재확인
                            </button>
                        </div>
                    </div>

                    {/* 원래 Monitoring(관제) 화면 최상단에 있던 시스템 상태 카드(FastAPI/Radar/
                        Database/Security)를 설정 > 일반 탭 최하단으로 이동 — 관제 화면은 배치도/
                        알람 확인에 집중하고, 시스템 상태 점검은 설정에서 확인하도록 역할을 분리했다
                        (작성자: 지기석, 260722 피드백 반영). */}
                    <div className="panel-section">
                        <h3>시스템 상태</h3>
                        <SystemStatus />
                    </div>
                </>
            )}

            {tab === "users" && (
                <div className="panel-section">
                    <h3>사용자 및 권한 관리</h3>
                    <p className="settings-tab-desc">
                        실제 로그인/인증 연동 전까지는 담당자 목록과 역할(권한)만 기록하는 용도로 사용합니다.
                    </p>

                    <div className="user-add-row">
                        <input
                            placeholder="이름"
                            value={newUser.name}
                            onChange={(e) => setNewUser((u) => ({ ...u, name: e.target.value }))}
                        />
                        <select
                            value={newUser.role}
                            onChange={(e) => setNewUser((u) => ({ ...u, role: e.target.value }))}
                        >
                            {ROLE_OPTIONS.map((role) => (
                                <option key={role} value={role}>{role}</option>
                            ))}
                        </select>
                        <input
                            placeholder="이메일 (선택)"
                            value={newUser.email}
                            onChange={(e) => setNewUser((u) => ({ ...u, email: e.target.value }))}
                        />
                        <button className="toolbar-btn primary" onClick={handleAddUser}>
                            <UserPlus size={14} /> 추가
                        </button>
                    </div>

                    <div className="user-list">
                        {users.length === 0 && <div className="room-empty">등록된 사용자가 없습니다.</div>}
                        {users.map((u) => (
                            <div className="user-row" key={u.id}>
                                <input
                                    className="user-row__name"
                                    value={u.name}
                                    onChange={(e) => updateUser(u.id, { name: e.target.value })}
                                />
                                <select
                                    value={u.role}
                                    onChange={(e) => updateUser(u.id, { role: e.target.value })}
                                >
                                    {ROLE_OPTIONS.map((role) => (
                                        <option key={role} value={role}>{role}</option>
                                    ))}
                                </select>
                                <span className="user-row__email">{u.email || "-"}</span>
                                <button className="icon-button-sm" onClick={() => removeUser(u.id)} title="삭제">
                                    <Trash2 size={14} />
                                </button>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {tab === "notifications" && (
                <div className="panel-section">
                    <h3>알림 설정</h3>
                    <ToggleRow
                        label={<><Bell size={15} /> 팝업 알림</>}
                        desc="새 알람 발생 시 화면 우측 하단에 토스트 팝업을 표시합니다."
                        on={notificationSettings.popup}
                        onToggle={() => updateNotificationSettings({ popup: !notificationSettings.popup })}
                    />
                    <ToggleRow
                        label={notificationSettings.sound ? <><Volume2 size={15} /> 소리 알림</> : <><VolumeX size={15} /> 소리 알림</>}
                        desc="새 알람 발생 시 알림음을 재생합니다."
                        on={notificationSettings.sound}
                        onToggle={() => updateNotificationSettings({ sound: !notificationSettings.sound })}
                    />
                </div>
            )}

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

                        <ToggleRow
                            label="연결 끊김 시 자동 재연결"
                            desc="네트워크가 일시적으로 끊겼다가 복구되면 자동으로 재연결을 시도합니다."
                            on={sensorIntegration.autoReconnect}
                            onToggle={() => updateSensorIntegration({ autoReconnect: !sensorIntegration.autoReconnect })}
                        />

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
                    </div>
                </>
            )}
        </div>
    );
}

export default SettingsPage;
