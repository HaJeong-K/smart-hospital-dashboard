// (작성자: 지기석) 260713 최초 작성
// (지기석, 260730 재검토) 이전에는 클릭하면 무조건 2초간 "저장됨"을 보여주는
// 로컬 애니메이션이라, backendSync.js의 실제 PUT /hospital 성공/실패와 무관했다 —
// 백엔드가 죽어 있어도 관리자는 "반영됐다"고 믿을 수 있었다. 이제 store의
// backendSyncStatus(backendSync.js가 실제 fetch 결과로 갱신)를 그대로 보여준다.
// 기능: "저장" 버튼 — store는 모든 변경을 이미 즉시 localStorage에 persist하므로
//       (자동 저장), 이 버튼은 "지금 스냅샷을 확정하고 백엔드로도 보낸다"는 트리거이자
//       그 백엔드 저장이 실제로 성공했는지 보여주는 상태 표시 역할을 한다.
// 출력: 저장 버튼(idle/syncing/synced/error에 따라 아이콘·문구 변경) + 마지막 저장
//       시각 또는 실패 안내 문구.
// 사용: store/useAdminStore.js의 setHospital(updatedAt 갱신)과 backendSyncStatus.
import { Save, CheckCircle2, Loader2, AlertTriangle } from "lucide-react";

import { useAdminStore } from "../../store/useAdminStore";

const STATUS_META = {
    syncing: { label: "저장 중...", Icon: Loader2, spin: true },
    synced: { label: "저장됨", Icon: CheckCircle2 },
    error: { label: "저장 실패 — 다시 시도", Icon: AlertTriangle },
    idle: { label: "저장", Icon: Save },
};

function SaveHospitalButton({ hospital }) {
    const setHospital = useAdminStore((s) => s.setHospital);
    const backendSyncStatus = useAdminStore((s) => s.backendSyncStatus);

    const save = () => {
        // updatedAt만 바꿔도 store 구독(backendSync.js)이 감지해 800ms 후 PUT /hospital을 보낸다.
        setHospital((prev) => ({ ...prev, updatedAt: new Date().toISOString() }));
    };

    const { label, Icon, spin } = STATUS_META[backendSyncStatus] || STATUS_META.idle;

    return (
        <div style={{
            marginTop: 24,
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
        }}>
            <span style={{ color: backendSyncStatus === "error" ? "var(--danger)" : "var(--text-secondary)", fontSize: 12.5 }}>
                {backendSyncStatus === "error"
                    ? "서버에 저장하지 못했습니다 — 네트워크/백엔드 상태를 확인해 주세요."
                    : hospital.updatedAt
                        ? `마지막 저장: ${new Date(hospital.updatedAt).toLocaleString("ko-KR")}`
                        : "변경 사항은 자동으로 저장됩니다."}
            </span>

            <button
                className={`toolbar-btn ${backendSyncStatus === "error" ? "danger" : "primary"}`}
                onClick={save}
            >
                <Icon size={18} className={spin ? "spin" : undefined} />
                {label}
            </button>
        </div>
    );
}

export default SaveHospitalButton;
