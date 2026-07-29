// (작성자: 김하정) 260713 최초 작성, 260722 층 선택 줄로 위치 통합
// 기능: 상태(정상/움직임없음/호흡이상/낙상/센서오류/센서없음)별로 방을 필터링하는
//       팝오버 버튼.
// 출력: "필터" 아이콘 버튼(선택된 개수 배지) + 클릭 시 체크박스 목록 팝오버.
// 사용: react의 useState/useRef/useEffect(팝오버 바깥 클릭 시 자동 닫힘),
//       data/floorsData.js의 STATUS_META(상태 라벨/색). 실제 필터링 로직은 부모
//       (Dashboard.jsx)가 selected(Set)를 받아서 처리하고, 이 컴포넌트는 선택 UI만 담당.
import { useEffect, useRef, useState } from "react";
import { Filter, RotateCcw } from "lucide-react";

import { STATUS_META } from "../../data/floorsData";

// 이모지 대신 범례(FloorLegend)와 동일한 단색 원(.legend)으로 상태를 표시해
// 화면 전체에서 상태 표기 방식을 하나로 통일한다. 라벨은 FloorLegend.jsx와 동일하게
// STATUS_META에서 직접 가져온다 — 예전에는 라벨을 여기 따로 손으로 적어놔서, STATUS_META가
// 바뀌어도 이 필터 목록만 안 바뀌는 문제가 있었다(작성자: 김하정, 260725 피드백 반영). "센서 없음"이 빠져
// 있으면 필터를 하나라도 켜는 순간 센서 없음 방은 선택할 방법이 없어 항상 회색 처리
// (dimmed)되어 버리는 문제도 있었다 — 순서만 이 목록으로 정하고 나머지는 STATUS_META를 따른다.
const FILTER_ORDER = ["normal", "inactive", "warning", "danger", "sensor", "unmonitored"];

// 층 선택 줄 우측 끝에 놓이는 아이콘 버튼 — 클릭하면 상태별 체크박스 목록이 팝오버로
// 뜬다. 여러 상태를 동시에 선택(다중 선택)할 수 있고, 아무것도 선택하지 않으면(기본값)
// 필터링 없이 전체가 표시된다 (작성자: 김하정, 260722 피드백 반영 — 필터를 층 선택 줄에 통합).
function RoomFilter({

    selected,

    onToggle,

    onClear,

}) {

    const [open, setOpen] = useState(false);
    const wrapperRef = useRef(null);

    useEffect(() => {
        if (!open) return;
        const handleClickOutside = (e) => {
            if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
                setOpen(false);
            }
        };
        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, [open]);

    const activeCount = selected.size;

    return (

        <div className="status-filter" ref={wrapperRef}>

            <button
                className={`status-filter-btn ${activeCount > 0 ? "active" : ""}`}
                onClick={() => setOpen((v) => !v)}
                title="상태별로 필터링"
            >
                <Filter size={16} />
                필터
                {activeCount > 0 && <span className="status-filter-count">{activeCount}</span>}
            </button>

            {open && (
                <div className="status-filter-popover">
                    <div className="status-filter-popover__header">
                        <span>상태 필터</span>
                        <button
                            className="status-filter-clear"
                            onClick={onClear}
                            disabled={activeCount === 0}
                        >
                            <RotateCcw size={12} /> 초기화
                        </button>
                    </div>

                    {FILTER_ORDER.map((key) => (
                        <label key={key} className="status-filter-option">
                            <input
                                type="checkbox"
                                checked={selected.has(key)}
                                onChange={() => onToggle(key)}
                            />
                            <span className={`legend ${key}`} />
                            {STATUS_META[key].label}
                        </label>
                    ))}
                </div>
            )}

        </div>

    );

}

export default RoomFilter;
