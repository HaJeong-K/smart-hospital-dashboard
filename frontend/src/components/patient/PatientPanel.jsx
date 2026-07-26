import { useState } from "react";
import {
    UserRound,
    CheckCircle2,
    XCircle,
    ShieldAlert,
    Maximize2,
    ChevronRight,
    ChevronDown,
} from "lucide-react";

import { useDashboardStore } from "../../store/useDashboardStore";
import { STATUS_META, RESOLUTION_LABEL, bedCode } from "../../data/floorsData";
import PatientDetailModal from "./PatientDetailModal";

function PatientPanel({ floorId, room }) {
    const resolveAllForRoom = useDashboardStore((s) => s.resolveAllForRoom);
    const alarms = useDashboardStore((s) => s.alarms);
    const floors = useDashboardStore((s) => s.hospital.floors);
    // 확대 아이콘 — 예전에는 "환자 관리" 탭으로 이동시켰지만, 대시보드를 벗어나지 않도록
    // 같은 상세 모달(PatientDetailModal)을 Monitoring 화면 위에 그대로 띄운다.
    const [showDetail, setShowDetail] = useState(false);
    // 병상 목록 — 침대 번호와 환자명이 서로 다른 줄에 떨어져 있어 침대와 환자 정보가
    // 분리돼 보인다는 피드백에 따라, 한 줄 요약(> 아이콘 + 침대 + 환자명)만 기본으로
    // 보여주고 클릭하면 그 아래에 상세(활력징후/누적 횟수/특이사항)가 펼쳐지도록 한다
    // (2026-07-25 피드백). 다인실일수록 항상 펼쳐진 상세가 너무 길어지는 문제도 같이 줄어든다.
    const [expandedBedId, setExpandedBedId] = useState(null);

    // 환자 배정/수정/퇴실은 실시간 대응이 아니라 행정 작업이라 호실별 관리로 옮겼다
    // (2026-07-25 피드백) — Monitoring은 조회 + 알람 확인/해제까지만 담당한다.
    // 방을 바꾸면 펼침/모달 상태를 초기화한다 — useEffect 대신 React가 권장하는 "prop이
    // 바뀌면 렌더 중 state 조정" 패턴을 쓴다(이 프로젝트의 react-hooks/set-state-in-effect
    // 규칙이 useEffect 안의 setState 호출을 막기 때문 — 2026-07-25 피드백).
    const [prevRoomId, setPrevRoomId] = useState(room?.id);
    if (room?.id !== prevRoomId) {
        setPrevRoomId(room?.id);
        setShowDetail(false);
        setExpandedBedId(null);
    }

    if (!room) {
        // 이전에는 이 빈 상태(.patient-empty 및 하위 클래스들)에 대한 CSS가 전혀 없어서
        // 아이콘/제목/구분선/안내문구가 스타일 없이 그대로 쌓여 "환자 정보 영역이 깨져
        // 보인다"는 원인이 되었다 — 하나의 중앙 정렬된 빈 상태로 다시 구성한다 (T52).
        return (
            <div className="patient-panel empty">
                <div className="patient-empty">
                    <div className="patient-empty-icon">
                        <UserRound size={30} />
                    </div>
                    <h2>Patient Information</h2>
                    <p>배치도에서 병실을 클릭하면<br />환자 정보가 여기에 표시됩니다.</p>
                </div>
            </div>
        );
    }

    const isPatientRoom = room.type === "patient";
    const roomAlarms = alarms.filter((a) => a.floorId === floorId && a.roomId === room.id);
    const occupied = isPatientRoom ? room.beds.filter((b) => b.patient).length : 0;
    const floor = floors.find((f) => f.id === floorId) || null;
    // "대표 상태"를 센서 없음으로 지정하면 방 전체에 센서가 없다는 뜻이라, 개별 존의
    // status 값(알람 이벤트로만 바뀌는 별개 필드라 이 지정과 무관하게 "정상"으로 남아있음)과
    // 상관없이 이 방 안의 모든 존은 상태 색 원을 아예 표시하지 않는다 (2026-07-25 피드백).
    const roomUnmonitored = room.status.room === "unmonitored";

    return (
        <div className="patient-panel">

            <div className="patient-header">

                <div className="patient-avatar">

                    <UserRound size={34} />

                </div>

                <div>

                    <h2>{room.roomNo}</h2>
                    <span>
                        {isPatientRoom ? `${room.beds.length}인실 · 입실 ${occupied}/${room.beds.length}` : room.roomNo}
                    </span>

                </div>

                <button
                    className="patient-panel-expand-btn"
                    onClick={() => setShowDetail(true)}
                    title="이 호실 상세 보기"
                >
                    <Maximize2 size={16} />
                </button>

            </div>

            {showDetail && (
                <PatientDetailModal room={room} floor={floor} onClose={() => setShowDetail(false)} />
            )}

            {/* 병상이 많은 다인실(최대 8인실)도 전부 스크롤로 확인할 수 있도록
                헤더 아래 내용 전체를 별도 스크롤 영역으로 감싼다. (기존에는 패널 높이가
                고정+overflow:hidden 이라 3번째 병상부터 화면에서 아예 잘려 보이지 않았음) */}
            <div className="patient-panel-body">

                {/* 병실이 아닌 공용 구역도 침대/화장실/샤워장과 완전히 같은 한 줄 요약
                    디자인(상태 색 원 + 이름)으로 보여준다 — 예전 긴 줄(.patient-row, 상태
                    텍스트까지 풀어서 표시) 디자인이 여기만 남아있던 것을 통일했다
                    (2026-07-25 피드백). */}
                {!isPatientRoom && (
                    <div className="patient-card patient-bed-card">
                        {room.zones.map((zone) => (
                            <div className="patient-bed-summary" key={zone.id}>
                                {/* zone.status는 "unmonitored"가 될 수 없다(그 값은 room.status.room
                                    에만 수동 지정됨) — roomUnmonitored 하나면 충분하다. */}
                                {!roomUnmonitored && (
                                    <span
                                        className="patient-bed-status-dot"
                                        title={STATUS_META[zone.status]?.label}
                                        style={{ background: STATUS_META[zone.status]?.color }}
                                    />
                                )}
                                <strong>{room.roomNo}</strong>
                            </div>
                        ))}
                    </div>
                )}

                {/* 발생 중인 알람 카드 — 예전에는 옅은 회색(text-secondary) 텍스트가 옅은
                    분홍 배경 위에 그대로 얹혀 있어 대비가 낮고, "지금 이게 알람 목록"이라는
                    맥락 설명 없이 구역명·유형만 바로 나열돼 가독성이 떨어졌다 (2026-07-26
                    피드백). 헤더로 맥락을 밝히고, 각 알람을 구역명(진한 텍스트)·유형(강조 색)
                    으로 분리해 대비를 높인 카드형 목록으로 바꿨다. */}
                {roomAlarms.length > 0 && (
                    <div className="patient-card alarm-active">
                        <div className="alarm-active__header">
                            <ShieldAlert size={16} />
                            <strong>발생 중인 알람 {roomAlarms.length}건</strong>
                        </div>
                        <div className="alarm-active__list">
                            {roomAlarms.map((a) => (
                                <div key={a.id} className="alarm-active__row">
                                    <span className="alarm-active__zone">{a.zoneLabel}</span>
                                    <span className="alarm-active__type">{a.typeLabel}</span>
                                </div>
                            ))}
                        </div>
                        <div className="patient-actions">
                            <button
                                className="alarm-resolve-btn confirm"
                                onClick={() => resolveAllForRoom(floorId, room.id, "confirmed")}
                            >
                                <CheckCircle2 size={14} /> {RESOLUTION_LABEL.confirmed}
                            </button>
                            <button
                                className="alarm-resolve-btn false"
                                onClick={() => resolveAllForRoom(floorId, room.id, "false_alarm")}
                            >
                                <XCircle size={14} /> 오탐
                            </button>
                        </div>
                    </div>
                )}

                {/* 침대/화장실/샤워장 등 이 병실의 모든 존을 하나의 목록으로, 전부 같은
                    한 줄 요약 디자인(라벨 + 오른쪽 상태 색 원)으로 보여준다 — 침대만
                    클릭하면 아래에 상세(누적 낙상/호흡이상 횟수, 특이사항)가 펼쳐지고,
                    그 외 존은 상세 정보가 없으므로 펼치는 화살표 없이 상태만 보여준다.
                    심박수/호흡수는 실제로 연동할 센서가 없고 수기로 입력하기도 애매한
                    수치라 표시하지 않는다 (2026-07-26 피드백). 상태가 "센서 없음"이면
                    애초에 센서가 없다는 뜻이라 색 원 자체를 붙이지 않는다 (2026-07-25 피드백). */}
                {isPatientRoom && room.zones.map((zone) => {
                    const bed = zone.kind === "bed" ? room.beds.find((b) => b.zoneId === zone.id) : null;
                    const isExpanded = Boolean(bed) && expandedBedId === zone.id;

                    return (
                        <div className="patient-card patient-bed-card" key={zone.id}>
                            <div
                                className="patient-bed-summary"
                                onClick={bed ? () => setExpandedBedId(isExpanded ? null : zone.id) : undefined}
                                style={{ cursor: bed ? "pointer" : "default" }}
                            >
                                {!roomUnmonitored && (
                                    <span
                                        className="patient-bed-status-dot"
                                        title={STATUS_META[zone.status]?.label}
                                        style={{ background: STATUS_META[zone.status]?.color }}
                                    />
                                )}
                                {bed && (isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />)}
                                <strong>{zone.label}</strong>
                                {bed && (
                                    bed.patient ? (
                                        <span>{bedCode(floorId, room.roomNo, bed.label)} ({bed.patient.age}세)</span>
                                    ) : (
                                        <span className="bed-vacant">공석</span>
                                    )
                                )}
                            </div>

                            {isExpanded && (
                                bed.patient ? (
                                    <div className="patient-bed-detail">
                                        <div className="patient-row">
                                            <span>누적 낙상 / 호흡이상</span>
                                            <strong>{bed.patient.fallCount || 0}회 / {bed.patient.breathCount || 0}회</strong>
                                        </div>
                                        {bed.patient.currentSymptom && (
                                            <div className="patient-row"><span>특이사항</span><strong>{bed.patient.currentSymptom}</strong></div>
                                        )}
                                    </div>
                                ) : (
                                    <div className="room-empty" style={{ padding: 10 }}>공석 · 환자 배정은 호실별 관리에서 할 수 있습니다</div>
                                )
                            )}
                        </div>
                    );
                })}

            </div>

        </div>
    );
}

export default PatientPanel;
