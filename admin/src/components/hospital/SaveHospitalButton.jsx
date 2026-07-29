// (작성자: 지기석) 260713
// 기능: "저장" 버튼 — 실제로는 데이터가 이미 자동 저장되고 있지만(store의 persist),
//       사용자에게 "지금 확정 저장했다"는 명시적 피드백을 주기 위한 버튼.
// 출력: 저장 버튼(누르면 잠시 "저장됨"으로 바뀜) + 마지막 저장 시각 안내 문구.
// 사용: store/useAdminStore.js의 setHospital(updatedAt 타임스탬프만 갱신).
import { useState } from "react";
import { Save, CheckCircle2 } from "lucide-react";

import { useAdminStore } from "../../store/useAdminStore";

// store는 모든 변경 사항을 즉시 localStorage에 persist하므로(자동 저장),
// 이 버튼은 "지금 시점 스냅샷을 확정 저장했다"는 사용자 피드백을 주는 역할을 한다.
function SaveHospitalButton({ hospital }) {
    const setHospital = useAdminStore((s) => s.setHospital);
    const [saved, setSaved] = useState(false);

    const save = () => {
        setHospital((prev) => ({ ...prev, updatedAt: new Date().toISOString() }));
        setSaved(true);
        setTimeout(() => setSaved(false), 2000);
    };

    return (
        <div style={{
            marginTop: 24,
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
        }}>
            <span style={{ color: "var(--text-secondary)", fontSize: 12.5 }}>
                {hospital.updatedAt
                    ? `마지막 저장: ${new Date(hospital.updatedAt).toLocaleString("ko-KR")}`
                    : "변경 사항은 자동으로 저장됩니다."}
            </span>

            <button
                className="toolbar-btn primary"
                onClick={save}
            >
                {saved ? <CheckCircle2 size={18} /> : <Save size={18} />}
                {saved ? "저장됨" : "저장"}
            </button>
        </div>
    );
}

export default SaveHospitalButton;
