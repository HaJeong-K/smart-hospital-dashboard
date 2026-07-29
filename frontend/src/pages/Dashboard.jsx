// (작성자: 김하정) 260713 최초 작성, 260726 환자 정보 패널 삭제 + 레이아웃 재배치
// 기능: 사이드바 "모니터링" 메뉴("/" 경로)를 눌렀을 때 보이는 화면 — 병원의 실시간
//       상태를 한눈에 보는 관제 화면이다. 층별 평면도, 발생 중인 알람, 이벤트 이력을
//       한 화면에서 동시에 보여준다.
// 출력: 상단 KPI 카드(현재 관제 중 환자 수/센서 연결률/오늘 위험 발생 건수), 검색·
//       층선택·상태필터 툴바, 층별 평면도(최대 2개 나란히), 이벤트 타임라인, 우측
//       Alarm 패널을 화면에 그린다.
// 사용 함수/컴포넌트/라이브러리:
//   - react의 useState/useMemo: 선택한 층·검색어·상태필터 같은 화면 전용 상태 보관,
//     검색으로 걸러진 층 데이터 재계산 캐싱.
//   - store/useDashboardStore.js: 층 목록, 선택된 층 id 등 실제 데이터를 구독.
//   - components/floor/FloorCanvas.jsx: 평면도(SVG) 렌더링.
//   - components/alarm/AlarmPanel.jsx / components/event/EventTimeline.jsx: 우측
//     알람 목록 / 하단 이벤트 이력 목록.
//   - components/dashboard/*: KPI 카드, 툴바, 층 선택, 상태 필터, 범례 등 이 화면
//     전용 하위 컴포넌트.
import { useMemo, useState } from "react";
import { MapPinned } from "lucide-react";

import { useDashboardStore } from "../store/useDashboardStore";

import FloorCanvas from "../components/floor/FloorCanvas";
import FloorLegend from "../components/dashboard/FloorLegend";

import AlarmPanel from "../components/alarm/AlarmPanel";

import EventTimeline from "../components/event/EventTimeline";

import MonitoringKpiPanel from "../components/dashboard/MonitoringKpiPanel";
import TopToolbar from "../components/dashboard/TopToolbar";
import RoomFilter from "../components/dashboard/RoomFilter";
import FloorPicker from "../components/dashboard/FloorPicker";
import SearchBar from "../components/layout/Header/SearchBar";

// 병실 번호 검색어로 방을 걸러낸 floor 객체를 새로 만든다 — 상태 필터(RoomFilter)와 달리
// 검색은 "찾고 있는 특정 방"을 좁히는 용도라 일치하지 않는 방을 화면에서 제외한다.
// 환자 실명은 다루지 않으므로(작성자: 김하정, 260726 피드백 반영) 검색은 호실 번호 기준으로만 동작한다.
function applySearch(floor, keyword) {
    if (!floor) return floor;
    const q = keyword.trim().toLowerCase();
    if (!q) return floor;
    return {
        ...floor,
        rooms: floor.rooms.filter((room) => String(room.roomNo || "").toLowerCase().includes(q)),
    };
}

// "Monitoring" 화면 — 병원 전체 실시간 관제(핵심 기능 정리 기준).
// 예전에는 사이드바의 "대시보드"와 "모니터링"이 둘 다 이 화면을 가리켜 사실상 중복이었고,
// 이후 "모니터링" 전용 KPI 화면을 별도로 만들었다가, 최종 정리안에서는 별도 "대시보드" 메뉴 없이
// KPI + 층별 실시간 상태 + 이벤트 로그 + 환자 상세 + 실시간 알림이 전부 "Monitoring" 하나로
// 합쳐지는 것이 맞다고 확인되어, 이 화면(구 Dashboard.jsx)이 그 통합 화면 역할을 한다.
function Dashboard() {
    const floors = useDashboardStore((s) => s.hospital.floors);
    const selectedFloorId = useDashboardStore((s) => s.selectedFloorId);
    const setSelectedFloorId = useDashboardStore((s) => s.setSelectedFloorId);
    // 오른쪽에 보여줄 층 — 사용자가 직접 고르거나, 알람 발생 시 우선순위로 밀려난 이전
    // primary 층이 여기 채워진다(triggerAlarm, 작성자: 김하정, 260725 피드백 반영 1번). null이면 선택한
    // 층의 다음 층(없으면 이전 층)을 기본값으로 자동 계산한다.
    const secondaryFloorId = useDashboardStore((s) => s.secondaryFloorId);
    const setSecondaryFloorId = useDashboardStore((s) => s.setSecondaryFloorId);

    // 상태 필터 — 다중 선택(체크박스). 빈 Set이면 필터링 없이 전체 표시.
    const [filters, setFilters] = useState(() => new Set());
    const [keyword, setKeyword] = useState("");

    const toggleFilter = (key) => {
        setFilters((prev) => {
            const next = new Set(prev);
            if (next.has(key)) next.delete(key);
            else next.add(key);
            return next;
        });
    };

    const clearFilters = () => setFilters(new Set());

    const primaryFloor = useMemo(
        () => floors.find((f) => f.id === selectedFloorId) || floors[0] || null,
        [floors, selectedFloorId],
    );

    // 선택한 층 옆에 함께 보여줄 인접 층 — 배치도 영역이 한 층만 보여줄 때 남는 공간이
    // 많다는 피드백에 따라, 층 목록에서 선택한 층의 다음 층(없으면 이전 층)을 나란히
    // 표시한다. 층이 1개뿐이면 예전처럼 단일 배치도만 보여준다. 사용자가 오른쪽 배치도의
    // 드롭다운으로 직접 고르거나 알람 우선순위로 채워진 값(secondaryFloorId)이 있으면
    // 자동 계산 대신 그 선택을 따른다.
    const secondaryFloor = useMemo(() => {
        if (!primaryFloor || floors.length < 2) return null;

        if (secondaryFloorId) {
            const manual = floors.find((f) => f.id === secondaryFloorId && f.id !== primaryFloor.id);
            if (manual) return manual;
        }

        const index = floors.findIndex((f) => f.id === primaryFloor.id);
        return floors[index + 1] || floors[index - 1] || null;
    }, [floors, primaryFloor, secondaryFloorId]);

    const displayPrimary = useMemo(() => applySearch(primaryFloor, keyword), [primaryFloor, keyword]);
    const displaySecondary = useMemo(() => applySearch(secondaryFloor, keyword), [secondaryFloor, keyword]);

    if (!primaryFloor) {
        return (
            <div className="floor-empty" style={{ margin: 40 }}>
                등록된 층이 없습니다. 병원관리 화면에서 층을 먼저 추가해주세요.
            </div>
        );
    }

    return (
        <>
            <MonitoringKpiPanel />

            {/* 예전에는 검색/층선택/필터(왼쪽에 둘 내용)와 테스트 이벤트/새로고침/확대(오른쪽에
                둘 내용)가 각각 다른 줄을 차지해 세로 공간을 두 줄이나 썼다 — 공간이 남는다는
                피드백에 따라 한 줄로 합쳐 왼쪽엔 검색/층선택/필터, 오른쪽엔 테스트 이벤트/
                새로고침/확대를 배치했다(TopToolbar의 toolbar-left에 전달). */}
            <TopToolbar>
                <SearchBar
                    className="toolbar-search"
                    placeholder="병실 검색"
                    value={keyword}
                    onChange={setKeyword}
                />

                <FloorPicker
                    floors={floors}
                    leftFloorId={primaryFloor.id}
                    rightFloorId={secondaryFloor?.id}
                    onLeftChange={setSelectedFloorId}
                    onRightChange={setSecondaryFloorId}
                />

                <RoomFilter selected={filters} onToggle={toggleFilter} onClear={clearFilters} />
            </TopToolbar>

            <div className="dashboard">
                {/* 평면도(1~2개) + 이벤트 타임라인을 하나의 카드로 합친다 — 예전에는 평면도가
                    카드 두 개로 따로 떨어져 있어 층마다 범례(색상 안내)가 중복 표시됐다. 범례는
                    이 카드의 공용 헤더에서 한 번만 보여주고, 층 이름은 각 평면도 위 작은 라벨로
                    구분한다 (작성자: 김하정, 260725 피드백 반영). 환자 정보 패널(Patient Information)은 "누구에게
                    일어난 일인지는 감지하지 않는다"는 원칙에 따라 완전히 삭제되었고(작성자: 김하정, 260726
                    피드백 반영), 그 자리를 이벤트 타임라인이 전체 폭으로 차지해 평면도와 함께 가장
                    먼저 눈에 띄도록 배치했다. */}
                <div className="floor-plans-card">
                    <div className="floor-header">
                        <h2>
                            <MapPinned size={15} />
                            스마트요양병원 평면도
                        </h2>

                        <FloorLegend />
                    </div>

                    {displaySecondary ? (
                        <div className="floor-canvas-row">
                            <FloorCanvas
                                floor={displayPrimary}
                                statusFilter={filters}
                            />

                            <FloorCanvas
                                floor={displaySecondary}
                                statusFilter={filters}
                            />
                        </div>
                    ) : (
                        <FloorCanvas
                            floor={displayPrimary}
                            statusFilter={filters}
                        />
                    )}

                    <div className="floor-plans-card__detail">
                        <EventTimeline />
                    </div>
                </div>

                {/* 우측 세로 패널 — 이제 Alarm 하나만 남아 세로 공간 전체를 차지한다
                    (작성자: 김하정, 260725 피드백 반영). */}
                <div className="bottom-panels">
                    <AlarmPanel />
                </div>
            </div>
        </>
    );
}

export default Dashboard;
