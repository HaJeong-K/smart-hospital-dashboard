// (작성자: 김하정) 260725 최초 작성, 260726 환자 실명 입력란 제거
// 기능: 병상 하나를 펼쳤을 때 나오는 환자 배정/정보 수정/퇴실 폼.
// 출력: 나이 입력칸, 과거 병력·특이사항 입력칸, 저장/퇴실/취소 버튼.
// 사용: store/useDashboardStore.js의 updateBedPatient(환자 정보 저장, patch가
//       null이면 퇴실 처리)를 호출한다. pages/RoomsManager.jsx에서 사용.
import { useState } from "react";

import { useDashboardStore } from "../../store/useDashboardStore";

// 환자 배정/정보 수정 폼 — 공석이면 새 환자 배정, 이미 배정돼 있으면 나이/병력/
// 현재 증상 수정 및 퇴실 처리. 관제(모니터링)가 아니라 호실별 관리에서 쓴다 —
// 환자 배정/수정은 실시간 대응이 아니라 행정 작업이라 성격이 다르다 (작성자: 김하정, 260725 피드백 반영).
// 환자 실명은 다루지 않는다 — 침대는 위치기반 코드(bedCode)로만 식별한다
// (작성자: 김하정, 260726 피드백 반영).
function BedEditForm({ floorId, roomId, bed, onDone }) {
    const updateBedPatient = useDashboardStore((s) => s.updateBedPatient);
    const [age, setAge] = useState(bed.patient?.age || "");
    const [history, setHistory] = useState(bed.patient?.history || "");
    const [currentSymptom, setCurrentSymptom] = useState(bed.patient?.currentSymptom || "");

    const save = () => {
        updateBedPatient(floorId, roomId, bed.id, {
            age: Number(age) || 0,
            history,
            currentSymptom,
        });
        onDone();
    };

    const discharge = () => {
        if (!window.confirm(`${bed.label} 환자를 퇴실 처리하시겠습니까?`)) return;
        updateBedPatient(floorId, roomId, bed.id, null);
        onDone();
    };

    return (
        <div className="patient-card">
            <div className="patient-edit-row">
                <input
                    placeholder="나이"
                    type="number"
                    style={{ width: 60 }}
                    value={age}
                    onChange={(e) => setAge(e.target.value)}
                />
            </div>
            <textarea
                className="patient-note-input"
                rows={2}
                placeholder="과거 병력"
                value={history}
                onChange={(e) => setHistory(e.target.value)}
                style={{ marginTop: 8 }}
            />
            <textarea
                className="patient-note-input"
                rows={2}
                placeholder="특이사항"
                value={currentSymptom}
                onChange={(e) => setCurrentSymptom(e.target.value)}
                style={{ marginTop: 8 }}
            />
            <div className="patient-actions">
                <button className="toolbar-btn primary" onClick={save}>저장</button>
                {bed.patient && <button className="toolbar-btn danger" onClick={discharge}>퇴실</button>}
                <button className="toolbar-btn" onClick={onDone}>취소</button>
            </div>
        </div>
    );
}

export default BedEditForm;
