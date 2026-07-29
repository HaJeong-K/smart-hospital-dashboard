// (작성자: 김하정) 260713 최초 작성, 260726 pointer-events:none 추가(호버 깜빡임 버그 수정)
// 기능: 방 위에 마우스를 올렸을 때 뜨는 상세 팝업(호실 정보 + 상태 요약).
// 출력: 호실 이름·유형, 입실 현황, 상태가 이상한 구역 목록(전부 정상이면 대표 상태만).
// 사용: data/floorsData.js의 ROOM_TYPES/STATUS_META. pointerEvents:"none"을 줘서
//       툴팁 자신이 마우스 이벤트를 가로채 호버가 깜빡이는 문제를 방지한다(자세한
//       이유는 클래스명 .room-tooltip의 CSS 주석 참고).
import { ROOM_TYPES, STATUS_META } from "../../data/floorsData";

const DEFAULT_VIEW = { x: 0, y: 0, w: 1000, h: 700 };
const BOX_W = 236;
const EDGE_MARGIN = 4;

// 호실 위에 마우스를 올렸을 때 뜨는 상세 팝업.
// 항상 호버한 방의 정중앙(centerX, centerY)에 표시한다 — 가로/세로 모두 방 중심에
// 맞추고, 현재 화면에 보이는 영역(viewBox — 방이 일부에만 몰려 있는 층은 그 영역만큼
// 확대되어 있음, FloorCanvas 참고) 밖으로 넘치는 경우에만 안쪽으로 클램프한다.
// 높이는 실제 표시할 내용(줄 수)만큼만 그려서 필요한 만큼의 영역만 차지한다.
function RoomTooltip({ room, x, y, viewBox = DEFAULT_VIEW }) {
    if (!room) return null;

    const isPatientRoom = room.type === "patient";
    const occupied = isPatientRoom ? room.beds.filter((b) => b.patient).length : 0;
    // "대표 상태"가 센서 없음이면, 알람 이벤트로만 바뀌는 개별 존 status(이 지정과 무관하게
    // 옛 상태로 남아있을 수 있음)는 무시하고 항상 "센서 없음" 한 줄만 보여준다 — 아래
    // else 분기가 room.status.room을 그대로 쓰므로 zoneLines를 비우기만 하면 된다
    // (작성자: 김하정, 260725 피드백 반영).
    const roomUnmonitored = room.status.room === "unmonitored";
    const zoneLines = roomUnmonitored ? [] : (room.zones?.filter((z) => z.status !== "normal") || []);
    const lineCount = Math.max(zoneLines.length, 1);

    // 헤더(제목+부제) 높이 + 패딩을 넉넉히 확보하고, 줄마다 실제 렌더링 높이(약 25px)를 반영해
    // 필요한 만큼의 높이만 사용한다.
    const height = Math.min(96 + lineCount * 25, viewBox.h - EDGE_MARGIN * 2);

    // 방의 중심(x, y)에 팝업 중심이 오도록 배치하되, 현재 보이는 영역 밖으로 나가지 않도록 클램프한다.
    const boxX = Math.max(viewBox.x + EDGE_MARGIN, Math.min(x - BOX_W / 2, viewBox.x + viewBox.w - BOX_W - EDGE_MARGIN));
    const boxY = Math.max(viewBox.y + EDGE_MARGIN, Math.min(y - height / 2, viewBox.y + viewBox.h - height - EDGE_MARGIN));

    return (
        <foreignObject
            x={boxX}
            y={boxY}
            width={BOX_W}
            height={height}
            style={{ pointerEvents: "none" }}
        >
            <div className="room-tooltip">

                <strong>
                    {room.roomNo}
                    {!isPatientRoom && ROOM_TYPES[room.type]?.label && ROOM_TYPES[room.type].label !== room.roomNo
                        ? ` · ${ROOM_TYPES[room.type].label}`
                        : ""}
                </strong>

                <div>
                    {isPatientRoom
                        ? `${room.beds.length}인실 · 입실 ${occupied}/${room.beds.length}`
                        : "공용 구역"}
                </div>

                {zoneLines.length > 0 ? (
                    zoneLines.map((z) => (
                        <small key={z.id}>
                            <span className={`legend ${z.status}`} /> {z.label} · {STATUS_META[z.status]?.label}
                        </small>
                    ))
                ) : (
                    <small>
                        <span className={`legend ${room.status.room}`} /> {STATUS_META[room.status.room]?.label}
                    </small>
                )}

            </div>
        </foreignObject>
    );
}

export default RoomTooltip;
