// (작성자: 지기석) 260713 최초 작성, 260726 병원/층 관리 탭 + 테스트 알람 기능을
// 관리자 페이지로 이관
// (작성자: 김하정, 260731 반영) "지금 재확인" 버튼 클릭 후 응답이 올 때까지 아무
// 표시가 없어 눌렸는지 알기 어렵다는 지적에 따라, 확인 중에는 버튼 문구를 "확인
// 중..."으로 바꾸고 그 버튼을 비활성화하며, 아래에 "확인 중입니다..." 문구를 보여준다.
// (작성자: 김하정, 260731 반영) "데이터" 탭(레이더 센서 서버 연동 설정 + 구역별 기기
// ID 매핑)을 통째로 관리자 앱(admin/src/pages/AdminPage.jsx)으로 이관하고 이 화면에서는
// 제거했다 — 실제 병원 운영진이 아니라 설치·구성 담당자만 쓰는 설정이라, 같은 성격의
// 다른 기능(층/호실 구조 관리 등)과 마찬가지로 관리자 전용 화면에 두는 게 맞다는 판단.
// 기능: 사이드바 "설정" 메뉴("/settings")의 화면 — 화면 테마, 서버 연결 상태,
//       사용자 및 권한(mock), 알림(팝업/소리)을 탭으로 묶어 관리한다.
// 출력: 탭 3개 — 일반(다크모드/서버연결/시스템 상태), 사용자 및 권한(담당자 목록
//       추가/수정/삭제), 알림(팝업·소리 on/off).
// 사용 함수/컴포넌트/라이브러리:
//   - react의 useState: 현재 탭, 사용자 입력 폼, 연결 재확인 진행 상태.
//   - hooks/useTheme.js: 다크/라이트 테마 값 읽기·전환.
//   - store/useDashboardStore.js: connectionStatus/users/notificationSettings
//     구독 및 해당 액션들.
//   - components/dashboard/SystemStatus.jsx: FastAPI/Radar/Database/Security
//     상태 카드(일반 탭 하단).
import { useState } from "react";
import {
    Wifi,
    WifiOff,
    SlidersHorizontal,
    Users as UsersIcon,
    Bell,
    UserPlus,
    Trash2,
    Volume2,
    VolumeX,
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
];

const ROLE_OPTIONS = ["관리자", "수간호사", "간호사", "요양보호사"];

// 설정 화면 — 테마/연동 상태, 사용자 및 권한 관리, 알림(소리/팝업) 설정을 탭으로 묶어
// 관리한다.
// 병원·층/병동 관리, 테스트 알람 발생, 레이더 센서 서버 연동은 전부 실제 병원 운영진이
// 일상적으로 쓰는 기능이 아니라 개발/설치 단계에서만 필요한 관리자 전용 기능이라, 별도
// 관리자 페이지(admin/)로 옮겼다 (작성자: 지기석, 260726 피드백 반영 6번 — "완전 별도
// 서버"까지는 아니더라도 최소한 화면/경로는 분리해달라는 요청. 작성자: 김하정, 260731
// 반영 — 데이터 탭도 같은 이유로 이관).
const API_URL = import.meta.env.VITE_API_URL || "http://localhost:8000";

function SettingsPage() {
    const { theme, toggleTheme } = useTheme();
    const connectionStatus = useDashboardStore((s) => s.connectionStatus);
    const markBackendReachable = useDashboardStore((s) => s.markBackendReachable);
    const markBackendUnreachable = useDashboardStore((s) => s.markBackendUnreachable);
    const hospitalName = useDashboardStore((s) => s.hospital.name);

    const users = useDashboardStore((s) => s.users);
    const addUser = useDashboardStore((s) => s.addUser);
    const updateUser = useDashboardStore((s) => s.updateUser);
    const removeUser = useDashboardStore((s) => s.removeUser);

    const notificationSettings = useDashboardStore((s) => s.notificationSettings);
    const updateNotificationSettings = useDashboardStore((s) => s.updateNotificationSettings);

    const [tab, setTab] = useState("general");
    const [newUser, setNewUser] = useState({ name: "", role: "간호사", email: "" });
    // (작성자: 김하정, 260731 반영) "지금 재확인" 버튼을 눌러도 fetch가 끝날 때까지
    // 아무 표시가 없어 버튼을 눌렀는지조차 알기 어려웠다 — 진행 중임을 바로 알 수 있도록
    // 버튼 아래에 "확인 중입니다" 문구를 잠깐 보여준다.
    const [rechecking, setRechecking] = useState(false);

    // (지기석, 260730 재검토) connectionStatus는 이제 폴링 훅이 실제 통신 성공/연속
    // 실패로 갱신하는 진짜 값이라, 여기서 수동으로 뒤집을 수 있게 두면 다음 폴링
    // 성공 시 바로 덮어써져 혼란만 준다 — 즉시 재확인 버튼으로 바꿨다.
    const handleRecheckConnection = async () => {
        setRechecking(true);
        try {
            const res = await fetch(`${API_URL}/health`);
            if (res.ok) markBackendReachable();
            else markBackendUnreachable();
        } catch {
            markBackendUnreachable();
        } finally {
            setRechecking(false);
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
                                {/* (작성자: 김하정, 260731 반영) 클릭 후 응답이 올 때까지 아무 표시가
                                    없어 버튼이 눌렸는지 알기 어렵다는 지적에 따라 진행 중 문구 추가. */}
                                {rechecking && <div className="toggle-row__desc recheck-progress">확인 중입니다...</div>}
                            </div>
                            <button className="toolbar-btn" onClick={handleRecheckConnection} disabled={rechecking}>
                                <Wifi size={14} /> {rechecking ? "확인 중..." : "지금 재확인"}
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
        </div>
    );
}

export default SettingsPage;
