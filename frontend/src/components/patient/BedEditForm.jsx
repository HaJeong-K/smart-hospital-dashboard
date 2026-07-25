import { useState } from "react";

import { useDashboardStore } from "../../store/useDashboardStore";

// 환자 배정/정보 수정 폼 — 공석이면 새 환자 배정, 이미 배정돼 있으면 이름/나이/병력/
// 현재 증상 수정 및 퇴실 처리. 관제(모니터링)가 아니라 호실별 관리에서 쓴다 —
// 환자 배정/수정은 실시간 대응이 아니라 행정 작업이라 성격이 다르다 (2026-07-25 피드백).
function BedEditForm({ floorId, roomId, bed, onDone }) {
    const updateBedPatient = useDashboardStore((s) => s.updateBedPatient);
    const [name, setName] = useState(bed.patient?.name || "");
    const [age, setAge] = useState(bed.patient?.age || "");
    const [history, setHistory] = useState(bed.patient?.history || "");
    const [currentSymptom, setCurrentSymptom] = useState(bed.patient?.currentSymptom || "");

    const save = () => {
        updateBedPatient(floorId, roomId, bed.id, {
            name,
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
                <input placeholder="환자명" value={name} onChange={(e) => setName(e.target.value)} />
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
