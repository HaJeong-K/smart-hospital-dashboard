// (작성자: 지기석) 260730 신규 작성
// 기능: 낙상/호흡이상/움직임없음/센서오류 4종 알람을 실제 backend(FastAPI,
//       backend/app/routers/events.py의 POST /events/ingest)로 직접 전송해보는
//       테스트 전용 페이지. "층/호실 구조 관리"(AdminPage)·"층별 구조 편집"
//       (FloorEditor)과는 목적이 완전히 달라(구조를 만드는 화면이 아니라 이미 만들어진
//       구조를 대상으로 이벤트만 흉내 내는 화면) 별도 페이지/파일로 분리했다.
// 배경: 기존 AdminPage.jsx의 "테스트 알람" 탭은 backend가 없던 시절 만든
//       postMessage 다리(대시보드 탭이 window.open으로 열려 있어야만 동작, 김하정
//       담당)로 동작한다 — 그 코드는 그대로 둔 채, 이 페이지는 실제 backend API를
//       통해 독립적으로 알람을 전송한다. 대시보드 탭을 열어둘 필요가 없고, 대시보드는
//       hooks/useSensorEventPolling.js(1초 폴링)로 backend에 쌓인 이벤트를 그대로
//       읽어가므로 이 페이지만으로 알람 유형별 테스트가 끝난다.
// 출력: 대상 층/방/구역 선택 드롭다운(실제 저장된 구조 기준) + 알람 유형별 버튼 4개,
//       마지막 전송 결과 표시.
// 사용 함수/라이브러리:
//   - react의 useState/useMemo: 선택된 층/방/구역, 마지막 전송 결과 보관.
//   - store/useAdminStore.js의 hospital: 실제 층/방/구역 목록(테스트 대상은 반드시
//     실재하는 id여야 대시보드에서 매칭되어 보인다 — 임의 문자열이면 대시보드가
//     조용히 무시한다. useDashboardStore.js의 triggerAlarm이 존재하지 않는 방/구역은
//     아무것도 하지 않기 때문).
//   - fetch(POST /events/ingest): 여기서 보낸 이벤트에는 위치(층/방/구역)와 알람
//     유형만 담고 환자 식별 정보는 아예 필드 자체가 없다 — "누구에게 일어난 일인지는
//     감지하지 않는다"는 원칙(백엔드 스키마 SensorEventIn 자체가 그렇게 설계됨)을
//     테스트 화면에서도 그대로 지킨다.
import { useMemo, useState } from "react";
import {
    ArrowLeft,
    ShieldAlert,
    HeartPulse,
    MoonStar,
    Radar,
    CheckCircle2,
    XCircle,
    FlaskConical,
} from "lucide-react";

import { useAdminStore } from "../store/useAdminStore";
import { ALARM_TYPE_LABEL } from "../data/floorsData";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:8000";
const TYPE_ICON = { fall: ShieldAlert, breath: HeartPulse, inactivity: MoonStar, sensor: Radar };

function AlarmTester({ onExit }) {
    const floors = useAdminStore((s) => s.hospital.floors);

    const [floorId, setFloorId] = useState(floors[0]?.id || "");
    const floor = useMemo(() => floors.find((f) => f.id === floorId) || null, [floors, floorId]);

    const [roomId, setRoomId] = useState(floor?.rooms[0]?.id || "");
    const room = useMemo(() => floor?.rooms.find((r) => r.id === roomId) || null, [floor, roomId]);

    const [zoneId, setZoneId] = useState(room?.zones?.[0]?.id || "");

    const [result, setResult] = useState(null); // { ok, type, message } | null
    const [sending, setSending] = useState(false);

    // 층을 바꾸면 그 층의 첫 방/구역으로, 방을 바꾸면 그 방의 첫 구역으로 다시
    // 맞춰준다 — 안 그러면 이전 층/방에서 고른 roomId/zoneId가 새 층/방에는 없는
    // 값으로 남아 잘못된 대상으로 전송될 수 있다.
    function handleFloorChange(nextFloorId) {
        setFloorId(nextFloorId);
        const nextFloor = floors.find((f) => f.id === nextFloorId);
        const nextRoom = nextFloor?.rooms[0] || null;
        setRoomId(nextRoom?.id || "");
        setZoneId(nextRoom?.zones?.[0]?.id || "");
    }

    function handleRoomChange(nextRoomId) {
        setRoomId(nextRoomId);
        const nextRoom = floor?.rooms.find((r) => r.id === nextRoomId);
        setZoneId(nextRoom?.zones?.[0]?.id || "");
    }

    async function sendTestEvent(alarmType) {
        if (!floorId || !roomId || !zoneId) return;
        setSending(true);
        setResult(null);
        try {
            const res = await fetch(`${API_URL}/events/ingest`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ floor_id: floorId, room_id: roomId, zone_id: zoneId, alarm_type: alarmType }),
            });
            if (!res.ok) throw new Error(`status ${res.status}`);
            setResult({ ok: true, type: alarmType, message: "backend에 전송되었습니다. 대시보드가 1초 안에 반영합니다." });
        } catch (err) {
            setResult({ ok: false, type: alarmType, message: `전송 실패 — backend(${API_URL})가 켜져 있는지 확인하세요. (${err.message})` });
        } finally {
            setSending(false);
        }
    }

    return (
        <div className="page-wrap">
            <div className="page-title">
                <button className="toolbar-btn" onClick={onExit}>
                    <ArrowLeft size={16} /> 뒤로
                </button>
                <div>
                    <h1><FlaskConical size={18} /> 알람 테스트 툴</h1>
                    <p>실제 backend API(POST /events/ingest)로 알람 유형별 테스트 이벤트를 직접 전송합니다. 대시보드 탭을 열어둘 필요 없이, 대시보드가 자체적으로 폴링해 반영합니다.</p>
                </div>
            </div>

            {floors.length === 0 ? (
                <div className="floor-empty">등록된 층이 없습니다. 먼저 층/호실 구조를 만들어주세요.</div>
            ) : (
                <div className="panel-section">
                    <h3>테스트 대상 선택</h3>
                    <div className="chip-group" style={{ marginBottom: 14 }}>
                        <select value={floorId} onChange={(e) => handleFloorChange(e.target.value)}>
                            {floors.map((f) => (
                                <option key={f.id} value={f.id}>{f.name}</option>
                            ))}
                        </select>

                        <select value={roomId} onChange={(e) => handleRoomChange(e.target.value)} disabled={!floor}>
                            {(floor?.rooms || []).map((r) => (
                                <option key={r.id} value={r.id}>{r.roomNo}</option>
                            ))}
                        </select>

                        <select value={zoneId} onChange={(e) => setZoneId(e.target.value)} disabled={!room}>
                            {(room?.zones || []).map((z) => (
                                <option key={z.id} value={z.id}>{z.label}</option>
                            ))}
                        </select>
                    </div>

                    <h3>알람 유형별 전송</h3>
                    <div className="chip-group">
                        {Object.entries(ALARM_TYPE_LABEL).map(([type, label]) => {
                            const Icon = TYPE_ICON[type] || ShieldAlert;
                            return (
                                <button
                                    key={type}
                                    className="chip"
                                    disabled={sending || !zoneId}
                                    onClick={() => sendTestEvent(type)}
                                >
                                    <Icon size={14} /> {label}
                                </button>
                            );
                        })}
                    </div>

                    {result && (
                        <div className={`badge-tag ${result.ok ? "success" : "danger"}`} style={{ marginTop: 14 }}>
                            {result.ok ? <CheckCircle2 size={13} /> : <XCircle size={13} />}
                            {" "}{ALARM_TYPE_LABEL[result.type]} — {result.message}
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}

export default AlarmTester;
