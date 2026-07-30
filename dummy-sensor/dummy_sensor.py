"""
더미 mmWave 센서 시뮬레이터.

질의응답.txt에 정의된 실제 센서 프로그램의 전송 스펙(POST /ingest/status, 1초 주기,
{stall_id, targetPresent, fallDetected, breathStatus} JSON)을 그대로 흉내 내서 백엔드로
쏘아 보낸다.

실제 mmWave 하드웨어 연동 코드와는 완전히 분리된 독립 스크립트다 — 실제 센서가 준비되면
이 스크립트를 끄고 실제 센서 프로그램을 그 자리에 대신 돌리면 된다(둘 다 같은
POST /ingest/status API를 호출할 뿐, 서로 코드를 공유하지 않는다).

사용법:
    pip install -r requirements.txt
    python dummy_sensor.py

환경변수:
    BACKEND_URL   기본값 http://localhost:8000
    INTERVAL_SEC  전송 주기(초), 기본값 1
    STALL_COUNT   화장실 칸 수, 기본값 8
"""

import os
import random
import time
from datetime import datetime

import requests

BACKEND_URL = os.environ.get("BACKEND_URL", "http://localhost:8000").rstrip("/")
INTERVAL_SEC = float(os.environ.get("INTERVAL_SEC", "1"))
STALL_COUNT = int(os.environ.get("STALL_COUNT", "8"))
INGEST_URL = f"{BACKEND_URL}/ingest/status"

# 상태별 payload (targetPresent, fallDetected, breathStatus)
STATE_PAYLOAD = {
    "empty": (False, False, "na"),
    "occupied": (True, False, "normal"),
    "breath_abnormal": (True, False, "abnormal"),
    "fall": (True, True, "normal"),
}

# 초(1틱)당 상태 전이 확률 — 자주 깜빡이지 않고 어느 정도 지속되도록 낮은 확률로 설계
TRANSITIONS = {
    "empty": {"occupied": 0.03},
    "occupied": {"empty": 0.02, "breath_abnormal": 0.01, "fall": 0.005},
    "breath_abnormal": {"occupied": 0.05, "empty": 0.01},
    "fall": {"occupied": 0.03},  # 낙상은 "구조/정상 확인"으로만 해제된다고 가정
}


def next_state(state: str) -> str:
    roll = random.random()
    cumulative = 0.0
    for target, prob in TRANSITIONS.get(state, {}).items():
        cumulative += prob
        if roll < cumulative:
            return target
    return state


def main():
    states = {stall_id: "empty" for stall_id in range(1, STALL_COUNT + 1)}
    print(f"[dummy-sensor] {INGEST_URL} 로 {STALL_COUNT}개 칸 상태를 {INTERVAL_SEC}초마다 전송합니다. (Ctrl+C 종료)")

    with requests.Session() as session:
        while True:
            for stall_id in states:
                states[stall_id] = next_state(states[stall_id])
                target_present, fall_detected, breath_status = STATE_PAYLOAD[states[stall_id]]
                payload = {
                    "stall_id": stall_id,
                    "targetPresent": target_present,
                    "fallDetected": fall_detected,
                    "breathStatus": breath_status,
                }
                try:
                    session.post(INGEST_URL, json=payload, timeout=3)
                except requests.RequestException as exc:
                    print(f"[dummy-sensor] 전송 실패(stall {stall_id}): {exc}")
                    continue

                if states[stall_id] in ("fall", "breath_abnormal"):
                    ts = datetime.now().strftime("%H:%M:%S")
                    print(f"[dummy-sensor] {ts} stall {stall_id} -> {states[stall_id]} {payload}")

            time.sleep(INTERVAL_SEC)


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        print("\n[dummy-sensor] 종료합니다.")
