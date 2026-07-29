// (작성자: 김하정) 260713
// 기능: 평면도 위 색상이 무슨 뜻인지 알려주는 범례 한 줄(정상/움직임없음/호흡이상/
//       낙상/센서오류/센서없음).
// 출력: 색상 점 + 라벨 6개를 가로로 나열.
// 사용: data/floorsData.js의 STATUS_META에서 각 상태의 색/이름을 그대로 읽어와
//       그린다 — 색상 규칙을 여기서 다시 정의하지 않고 한 곳(STATUS_META)만 참조한다.
import { STATUS_META } from "../../data/floorsData";

// 상태 범례 — 색상 규칙: 정상(초록)/움직임 없음(파랑)/호흡 이상(주황)/낙상(빨강)/센서 오류(검정)
// + 센서 없음(회색, 작성자: 김하정, 260725 피드백 반영으로 추가 — 창고 등 애초에 센서가 없는 구역용)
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
