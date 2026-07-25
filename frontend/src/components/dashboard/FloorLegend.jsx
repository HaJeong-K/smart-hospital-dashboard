import { STATUS_META } from "../../data/floorsData";

// 상태 범례 — 색상 규칙: 정상(초록)/움직임 없음(파랑)/호흡 이상(주황)/낙상(빨강)/센서 오류(검정)
// + 센서 없음(회색, 2026-07-25 피드백으로 추가 — 창고 등 애초에 센서가 없는 구역용)
const LEGEND_ORDER = ["normal", "inactive", "warning", "danger", "sensor", "unmonitored"];

function FloorLegend() {

    return (

        <div className="floor-legend">

            {LEGEND_ORDER.map((key) => (
                <div key={key}>
                    <span className={`legend ${key}`} />
                    {STATUS_META[key].label}
                </div>
            ))}

        </div>

    );

}

export default FloorLegend;
