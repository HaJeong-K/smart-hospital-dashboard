// (작성자: 지기석) 260726
// 기능: 로그 분석 > 통계·분석 탭에서 쓰는 세로 막대그래프 — Chart.js 같은 외부 차트
//       라이브러리 없이 순수 CSS(막대 높이를 %로 계산해 div 높이에 적용)만으로 그린다.
// 출력: 막대 여러 개 + 각 막대 위 수치, 아래 라벨.
// 사용: data prop으로 [{ label, value }] 배열을 받는다 — 값 자체는 utils/stats.js의
//       집계 함수(getEventTrend 등)가 미리 계산해서 넘겨준다.
// 통계 화면 전용 — 외부 차트 라이브러리 없이 순수 CSS만으로 그리는 세로 막대 추이 그래프.
// data: [{ label, value }]
function TrendBarChart({ data, unit = "", color = "var(--primary)" }) {
    if (!data || data.length === 0) {
        return <div className="room-empty">표시할 데이터가 없습니다.</div>;
    }

    const max = Math.max(1, ...data.map((d) => d.value));

    return (
        <div className="trend-chart">
            {data.map((d, index) => {
                // (작성자: 지기석, 2차 검토 260730) 값이 0이어도 막대를 최소 3% 높이로 그린다 —
                // 0%면 막대 칸 자체가 안 보여서 "그 구간에 데이터가 없다"와 "그 칸이 원래 없다"를
                // 구분할 수 없기 때문에, 라벨/칸이 항상 눈에 보이도록 최소 높이를 강제한다.
                const pct = Math.max(3, Math.round((d.value / max) * 100));
                return (
                    <div className="trend-chart__col" key={index}>
                        <span className="trend-chart__value">{d.value}{unit}</span>
                        <div className="trend-chart__bar-wrap">
                            <div className="trend-chart__bar" style={{ height: `${pct}%`, background: color }} />
                        </div>
                        <span className="trend-chart__label">{d.label}</span>
                    </div>
                );
            })}
        </div>
    );
}

export default TrendBarChart;
