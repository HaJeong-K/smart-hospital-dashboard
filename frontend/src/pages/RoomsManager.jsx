import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
    Search,
    BedDouble,
    ChevronDown,
    ChevronUp,
    ShieldAlert,
    SquarePen,
    Plus,
    Pencil,
    X,
    ArrowRightLeft,
    Clock3,
    Flag,
} from "lucide-react";

import { useDashboardStore } from "../store/useDashboardStore";
import { ROOM_TYPES, STATUS_META, ZONE_KINDS, RESOLUTION_LABEL, bedCode } from "../data/floorsData";
import { topHighRiskRooms, formatDateTime } from "../utils/stats";
import BedEditForm from "../components/patient/BedEditForm";

// 호실별 관리 화면.
// - 1인실/다인실을 포함한 병실뿐 아니라 화장실/복도/공용공간/대기실/처치실 등
//   모든 구역(zone)을 층별로 그룹핑해서 보여준다 ("1층 로비", "1층 공용화장실", "1층 101호" ...).
// - 병실을 펼치면 배정된 모든 환자의 상세(누적 낙상/호흡이상 횟수, 과거 병력, 현재 증상)를
//   확인할 수 있고, 누적 횟수가 높은 환자가 위쪽에 오도록 정렬한다.
// - 시드 데이터에 가상의 낙상/호흡이상 누적 횟수를 미리 채워 두어(virtual mock data),
//   랭킹이 실제로 동작하는 것을 바로 확인할 수 있다.
// - 층 추가, 호실 생성/수정/삭제(위치·크기 편집 포함), 센서 등록은 실제로는 이미
//   Floor Editor(/editor/:floorId)에 구현되어 있었지만 사이드바 어디에서도 연결되지
//   않아 접근할 방법이 없었다. 여기서 층별로 "구조 편집" 버튼을 눌러 바로 진입할 수 있게 한다.
// 다른 병실/층을 포함해 현재 공석인 모든 병상을 이동 대상 후보로 모은다 (같은 병실
// 안의 공석은 이동 의미가 없어 제외). 환자 관리 화면(구 PatientDetailModal)에서
// 쓰던 로직을 그대로 가져왔다 (2026-07-26 피드백 — 호실별 관리로 완전 통합).
function emptyBedOptionsFor(floors, floor, room) {
    const options = [];
    for (const f of floors) {
        for (const r of f.rooms) {
            if (r.type !== "patient") continue;
            for (const b of r.beds || []) {
                if (b.patient) continue;
                if (r.id === room?.id && f.id === floor?.id) continue;
                options.push({
                    key: `${f.id}::${r.id}::${b.id}`,
                    floorId: f.id,
                    floorName: f.name,
                    roomId: r.id,
                    roomNo: r.roomNo,
                    bedId: b.id,
                    bedLabel: b.label,
                });
            }
        }
    }
    return options;
}

function RoomsManager() {
    const navigate = useNavigate();
    const floors = useDashboardStore((s) => s.hospital.floors);
    const eventLog = useDashboardStore((s) => s.eventLog);
    const resolveAllForRoom = useDashboardStore((s) => s.resolveAllForRoom);
    const movePatient = useDashboardStore((s) => s.movePatient);
    const toggleRoomHighRisk = useDashboardStore((s) => s.toggleRoomHighRisk);
    const alarms = useDashboardStore((s) => s.alarms);
    const addFloor = useDashboardStore((s) => s.addFloor);
    const addZoneToRoom = useDashboardStore((s) => s.addZoneToRoom);
    const removeZoneFromRoom = useDashboardStore((s) => s.removeZoneFromRoom);

    const [keyword, setKeyword] = useState("");
    // 예전에는 병실 유형(병실/공용화장실/복도 등)으로 필터링했는데, 화면 자체가 이미
    // 층별로 그룹핑되어 보여지는 구조라 유형 필터의 실효성이 낮았다. 층별로 바로 골라볼 수
    // 있도록 필터 기준을 층으로 변경한다 (T54).
    const [floorFilter, setFloorFilter] = useState("all");
    const [expandedId, setExpandedId] = useState(null);
    // 환자 배정/수정/퇴실 — 모니터링(관제)이 아니라 여기(호실별 관리)가 담당한다
    // (2026-07-25 피드백 — 모니터링은 실시간 조회/알람 대응만, 행정 작업은 여기로).
    const [editingBedId, setEditingBedId] = useState(null);
    // 다른 병상으로 이동 — 예전에는 별도 "환자 관리" 화면에만 있었지만, 화면이 통합되며
    // 여기로 옮겨왔다 (2026-07-26 피드백).
    const [movingBedId, setMovingBedId] = useState(null);
    const [moveTarget, setMoveTarget] = useState("");

    const handleAddFloor = () => {
        const id = addFloor();
        navigate(`/editor/${id}`);
    };

    const startMove = (floor, room, bedId) => {
        const options = emptyBedOptionsFor(floors, floor, room);
        setMovingBedId(bedId);
        setMoveTarget(options[0]?.key || "");
    };

    const confirmMove = (floor, room, bedId) => {
        const options = emptyBedOptionsFor(floors, floor, room);
        const target = options.find((o) => o.key === moveTarget);
        if (!target) return;
        movePatient(floor.id, room.id, bedId, target.floorId, target.roomId, target.bedId);
        setMovingBedId(null);
    };

    const highRiskRooms = useMemo(() => topHighRiskRooms(floors, 5), [floors]);

    // 환자 실명은 다루지 않으므로(2026-07-26 피드백), 검색은 호실 번호 기준으로만 동작한다.
    const groups = useMemo(() => {
        const q = keyword.trim().toLowerCase();
        return floors
            .filter((floor) => floorFilter === "all" || floor.id === floorFilter)
            .map((floor) => {
                const rooms = floor.rooms.filter((room) => {
                    if (!q) return true;
                    return String(room.roomNo || "").toLowerCase().includes(q);
                });
                return { floor, rooms };
            }).filter((g) => g.rooms.length > 0);
    }, [floors, keyword, floorFilter]);

    return (
        <div className="page-wrap">
            <div className="page-title">
                <div>
                    <h1>호실별 관리</h1>
                    <p>층별로 모든 병실/공용구역을 확인하고, 병실은 환자별 누적 낙상·호흡이상 횟수 순으로 정렬됩니다. 병상을 펼쳐 환자를 배정·수정·퇴실 처리할 수 있습니다.</p>
                </div>
                <button className="toolbar-btn primary" onClick={handleAddFloor}>
                    <Plus size={16} /> 층 추가
                </button>
            </div>

            {/* 담당자가 직접 "이 병실은 주의 관찰이 필요하다"고 지정한 병실만 모아 보여준다.
                병실 목록에서 깃발 아이콘으로 지정/해제한다 (2026-07-26 피드백 — 환자 개인
                단위 고위험 TOP 패널은 요청에 따라 제거하고 병실 단위 지정만 남겼다). */}
            {highRiskRooms.length > 0 && (
                <div className="top-risk-panel">
                    <h3><Flag size={16} /> 고위험 병실 {highRiskRooms.length}</h3>
                    <p className="top-risk-panel__desc">담당자가 직접 지정한 고위험 병실을 누적 낙상·호흡이상 점수 순으로 보여줍니다.</p>

                    <div className="top-risk-grid">
                        {highRiskRooms.map((r, index) => (
                            <div key={r.roomId} className={`top-risk-card rank-${index + 1}`}>
                                <div className="top-risk-card__top">
                                    <span className="top-risk-rank">{index + 1}</span>
                                    <div className="top-risk-card__name">
                                        <strong>{r.floorName} {r.roomNo}</strong>
                                        <span>입실 {r.occupied}/{r.bedCount}</span>
                                    </div>
                                </div>

                                <div className="top-risk-counts">
                                    <span className="top-risk-count danger">
                                        <span className="legend danger" /> 누적 위험 점수 <strong>{r.score}</strong>
                                    </span>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            <div className="filter-row">
                <div className="search-bar toolbar-search">
                    <Search size={16} />
                    <input
                        placeholder="호실 검색"
                        value={keyword}
                        onChange={(e) => setKeyword(e.target.value)}
                    />
                </div>

                <div className="chip-group">
                    <button
                        className={`chip ${floorFilter === "all" ? "active" : ""}`}
                        onClick={() => setFloorFilter("all")}
                    >
                        전체
                    </button>
                    {floors.map((floor) => (
                        <button
                            key={floor.id}
                            className={`chip ${floorFilter === floor.id ? "active" : ""}`}
                            onClick={() => setFloorFilter(floor.id)}
                        >
                            {floor.name}
                        </button>
                    ))}
                </div>
            </div>

            {groups.length === 0 && <div className="room-empty">조건에 맞는 호실/구역이 없습니다.</div>}

            {groups.map(({ floor, rooms }) => (
                <div className="floor-group" key={floor.id}>
                    <h3 className="floor-group__title">
                        {floor.name} <span>· {rooms.length}개 구역</span>
                        <button
                            className="toolbar-btn floor-group__edit-btn"
                            onClick={() => navigate(`/editor/${floor.id}`)}
                            title="이 층의 호실 생성/수정/삭제, 위치·크기 편집"
                        >
                            <SquarePen size={14} /> 구조 편집
                        </button>
                    </h3>

                    <div className="room-manage-list">
                        {rooms.map((room) => {
                            const status = room.status.room;
                            const isOpen = expandedId === room.id;
                            const isPatientRoom = room.type === "patient";
                            const hasAlarm = alarms.some((a) => a.roomId === room.id && a.floorId === floor.id);
                            // "대표 상태"를 센서 없음으로 지정하면, 개별 존의 status 값(알람
                            // 이벤트로만 바뀌는 별개 필드)과 무관하게 이 방 안의 모든 존/침대는
                            // 상태 색을 표시하지 않는다 (2026-07-25 피드백).
                            const roomUnmonitored = status === "unmonitored";

                            // 누적 낙상*2 + 호흡이상 점수가 높은 환자가 위쪽에 오도록 정렬 (공석은 맨 뒤)
                            const rankedBeds = isPatientRoom
                                ? [...room.beds].sort((a, b) => {
                                      if (!a.patient && !b.patient) return 0;
                                      if (!a.patient) return 1;
                                      if (!b.patient) return -1;
                                      const scoreA = (a.patient.fallCount || 0) * 2 + (a.patient.breathCount || 0);
                                      const scoreB = (b.patient.fallCount || 0) * 2 + (b.patient.breathCount || 0);
                                      return scoreB - scoreA;
                                  })
                                : [];

                            return (
                                <div key={room.id} className={`room-manage-item ${status} ${room.isHighRiskRoom ? "high-risk" : ""}`}>
                                    <div
                                        className="room-manage-summary"
                                        onClick={() => {
                                            setExpandedId(isOpen ? null : room.id);
                                            setEditingBedId(null);
                                            setMovingBedId(null);
                                        }}
                                    >
                                        <span className="room-status" style={{ background: STATUS_META[status]?.color }} />
                                        <BedDouble size={16} />
                                        <strong>{floor.name} {room.roomNo}</strong>
                                        {ROOM_TYPES[room.type]?.label && ROOM_TYPES[room.type].label !== room.roomNo && (
                                            <span className="room-manage-type">{ROOM_TYPES[room.type].label}</span>
                                        )}
                                        {isPatientRoom && (
                                            <span className="room-manage-patient">
                                                {room.beds.length}인실 · 입실 {room.beds.filter((b) => b.patient).length}/{room.beds.length}
                                            </span>
                                        )}
                                        {room.isHighRiskRoom && <span className="badge-tag danger">고위험 병실</span>}
                                        {hasAlarm && <ShieldAlert size={16} color="var(--danger)" />}
                                        <span className="room-manage-status-badge">
                                            <span className={`legend ${status}`} /> {STATUS_META[status]?.label}
                                        </span>
                                        {isPatientRoom && (
                                            <button
                                                className={`icon-button-sm room-high-risk-btn ${room.isHighRiskRoom ? "active" : ""}`}
                                                title={room.isHighRiskRoom ? "고위험 병실 해제" : "고위험 병실로 지정"}
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    toggleRoomHighRisk(floor.id, room.id);
                                                }}
                                            >
                                                <Flag size={14} />
                                            </button>
                                        )}
                                        {isOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                                    </div>

                                    {isOpen && (
                                        <div className="room-manage-detail">
                                            {/* 병실은 침대를 아래 병상 목록에서 따로 보여주므로, 여기서는 화장실/
                                                샤워장 등 침대 외 설비만 보여준다 — 병실이 아닌 공용 구역은 원래대로
                                                zones 전체(보통 1개)를 그대로 보여준다. */}
                                            <div className="zone-grid">
                                                {(isPatientRoom ? room.zones.filter((z) => z.kind !== "bed") : room.zones).map((zone) => (
                                                    <div key={zone.id} className={`zone-tile ${roomUnmonitored ? "unmonitored" : zone.status}`}>
                                                        <div className="zone-tile-info">
                                                            <span>{zone.label}</span>
                                                            {roomUnmonitored ? (
                                                                <strong>센서 없음</strong>
                                                            ) : (
                                                                <strong><span className={`legend ${zone.status}`} /> {STATUS_META[zone.status]?.label}</strong>
                                                            )}
                                                        </div>
                                                        {isPatientRoom && (
                                                            <button
                                                                className="icon-button-sm zone-tile-remove-btn"
                                                                title="이 구역 삭제"
                                                                onClick={() => removeZoneFromRoom(floor.id, room.id, zone.id)}
                                                            >
                                                                <X size={12} />
                                                            </button>
                                                        )}
                                                    </div>
                                                ))}
                                                {isPatientRoom && room.zones.every((z) => z.kind === "bed") && (
                                                    <div className="zone-grid-empty">화장실/샤워장 등 침대 외 설비가 없습니다.</div>
                                                )}
                                            </div>

                                            {hasAlarm && (
                                                <div className="patient-actions">
                                                    <button
                                                        className="alarm-resolve-btn confirm"
                                                        onClick={() => resolveAllForRoom(floor.id, room.id, "confirmed")}
                                                    >
                                                        이 구역 전체 {RESOLUTION_LABEL.confirmed}
                                                    </button>
                                                    <button
                                                        className="alarm-resolve-btn false"
                                                        onClick={() => resolveAllForRoom(floor.id, room.id, "false_alarm")}
                                                    >
                                                        오탐 처리
                                                    </button>
                                                </div>
                                            )}

                                            {isPatientRoom && (
                                                <div className="bed-rank-list">
                                                    {rankedBeds.map((bed) => {
                                                        const zone = room.zones.find((z) => z.id === bed.zoneId);
                                                        const isEditing = editingBedId === bed.id;
                                                        const isMoving = movingBedId === bed.id;
                                                        const recentEvents = bed.patient
                                                            ? eventLog.filter((e) => e.zoneId === bed.zoneId).slice(0, 5)
                                                            : [];
                                                        return (
                                                            <div key={bed.id} className="bed-rank-row">
                                                                {!roomUnmonitored && (
                                                                    <span
                                                                        className="bed-status-dot"
                                                                        style={{ background: STATUS_META[zone?.status || "normal"]?.color }}
                                                                    />
                                                                )}
                                                                <strong>{bed.label}</strong>
                                                                {bed.patient ? (
                                                                    <>
                                                                        <span>{bedCode(floor.id, room.roomNo, bed.label)} ({bed.patient.age}세)</span>
                                                                        <div className="bed-rank-counts">
                                                                            <span><span className="legend danger" /> 낙상 <strong>{bed.patient.fallCount || 0}</strong></span>
                                                                            <span><span className="legend warning" /> 호흡이상 <strong>{bed.patient.breathCount || 0}</strong></span>
                                                                        </div>
                                                                        {(bed.patient.history || bed.patient.currentSymptom) && (
                                                                            <div className="bed-history-line">
                                                                                {bed.patient.history && <>과거 병력: {bed.patient.history}. </>}
                                                                                {bed.patient.currentSymptom && <>특이사항: {bed.patient.currentSymptom}</>}
                                                                            </div>
                                                                        )}
                                                                    </>
                                                                ) : (
                                                                    <span className="bed-vacant">공석</span>
                                                                )}

                                                                <button
                                                                    className="icon-button-sm bed-rank-edit-btn"
                                                                    title={bed.patient ? "환자 정보 수정" : "환자 배정"}
                                                                    onClick={() => {
                                                                        setEditingBedId(isEditing ? null : bed.id);
                                                                        setMovingBedId(null);
                                                                    }}
                                                                >
                                                                    <Pencil size={13} />
                                                                </button>

                                                                {bed.patient && (
                                                                    <button
                                                                        className="icon-button-sm bed-rank-move-btn"
                                                                        title="다른 병상으로 이동"
                                                                        onClick={() => {
                                                                            setEditingBedId(null);
                                                                            if (isMoving) setMovingBedId(null);
                                                                            else startMove(floor, room, bed.id);
                                                                        }}
                                                                    >
                                                                        <ArrowRightLeft size={13} />
                                                                    </button>
                                                                )}

                                                                {/* 공석이고 병실에 남는 침대가 하나뿐이 아닐 때만 삭제 가능
                                                                    — 환자 데이터 유실/빈 병실 방지 (removeZoneFromRoom 내부에도
                                                                    같은 방어 로직이 있음, 2026-07-25 피드백). */}
                                                                {!bed.patient && room.beds.length > 1 && (
                                                                    <button
                                                                        className="icon-button-sm bed-rank-remove-btn"
                                                                        title="이 침대 삭제"
                                                                        onClick={() => removeZoneFromRoom(floor.id, room.id, bed.zoneId)}
                                                                    >
                                                                        <X size={13} />
                                                                    </button>
                                                                )}

                                                                {isEditing && (
                                                                    <BedEditForm
                                                                        floorId={floor.id}
                                                                        roomId={room.id}
                                                                        bed={bed}
                                                                        onDone={() => setEditingBedId(null)}
                                                                    />
                                                                )}

                                                                {isMoving && (() => {
                                                                    const options = emptyBedOptionsFor(floors, floor, room);
                                                                    return (
                                                                        <div className="patient-move-row">
                                                                            {options.length === 0 ? (
                                                                                <span className="settings-tab-desc" style={{ margin: 0 }}>
                                                                                    이동 가능한 공석 병상이 없습니다.
                                                                                </span>
                                                                            ) : (
                                                                                <>
                                                                                    <select value={moveTarget} onChange={(e) => setMoveTarget(e.target.value)}>
                                                                                        {options.map((o) => (
                                                                                            <option key={o.key} value={o.key}>
                                                                                                {o.floorName} {o.roomNo} · {o.bedLabel}
                                                                                            </option>
                                                                                        ))}
                                                                                    </select>
                                                                                    <button
                                                                                        className="toolbar-btn primary"
                                                                                        onClick={() => confirmMove(floor, room, bed.id)}
                                                                                    >
                                                                                        이동
                                                                                    </button>
                                                                                </>
                                                                            )}
                                                                        </div>
                                                                    );
                                                                })()}

                                                                {recentEvents.length > 0 && (
                                                                    <div className="patient-recent-events">
                                                                        <div className="patient-recent-events__title">
                                                                            <Clock3 size={13} /> 최근 이벤트
                                                                        </div>
                                                                        {recentEvents.map((e) => (
                                                                            <div key={`${e.id}-${e.action}`} className="patient-recent-events__row">
                                                                                <span>{formatDateTime(e.time)}</span>
                                                                                <span>
                                                                                    {e.action === "occurred" ? e.typeLabel : RESOLUTION_LABEL[e.resolution]}
                                                                                </span>
                                                                            </div>
                                                                        ))}
                                                                    </div>
                                                                )}
                                                            </div>
                                                        );
                                                    })}

                                                    {/* 이 병실이 실제로 갖춘 설비만큼만 직접 구성 — 침대/화장실/샤워장 등
                                                        (ZONE_KINDS) 종류별로 추가 버튼을 보여준다. 화장실이 병실마다
                                                        자동으로 끼워지던 걸 없애고 사용자가 선택하게 한다 (2026-07-25 피드백). */}
                                                    <div className="zone-add-row">
                                                        {Object.entries(ZONE_KINDS).map(([kind, meta]) => (
                                                            <button
                                                                key={kind}
                                                                type="button"
                                                                className="toolbar-btn zone-add-btn"
                                                                onClick={() => addZoneToRoom(floor.id, room.id, kind)}
                                                            >
                                                                <Plus size={14} /> {meta.label} 추가
                                                            </button>
                                                        ))}
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                </div>
            ))}
        </div>
    );
}

export default RoomsManager;
