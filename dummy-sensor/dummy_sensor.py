# (작성자: 배창현) 260730 최초 작성, 260730 알람 id 불일치 수정(FALLBACK_ZONES를
#       프론트 시드 데이터의 실제 room/zone id에 맞춤) 및 시연용 발생 주기 조정
#       (TICK_SECONDS 1→3)
# 기능: 건물 전체(1~3층) 더미 mmWave 센서 시뮬레이터 — 실제 센서 장비 없이 병원
#       전체 구역(화장실뿐 아니라 병실/공용구역 포함)에서 무작위로 낙상/호흡이상/
#       움직임없음/센서오류 이벤트를 발생시켜 백엔드 POST /events/ingest로
#       전송한다. 대시보드(frontend/)는 이를 폴링해 기존 triggerAlarm 액션으로
#       그대로 반영하므로, 방 종류를 가리지 않고 어디서든 알람이 뜬다.
#       구역 목록은 매번 새로 만들지 않고 GET /hospital로 "지금 실제 저장된"
#       층/호실/구역 구조를 가져와 사용한다 — 관리자 앱에서 층/방을 추가하면
#       자동으로 후보에 포함된다. 아직 admin이 한 번도 저장하지 않았다면(백엔드가
#       빈 값을 돌려주면) 1F/2F/3F에 대한 최소한의 기본 구역 목록(FALLBACK_ZONES)
#       으로 대체한다.
# 출력: 화면 출력 없음 — 콘솔에 전송한 이벤트를 로그로 찍고, 백엔드로 HTTP
#       요청(GET /hospital, POST /events/ingest)을 보낼 뿐이다.
# 사용 라이브러리: requests(HTTP 통신), random/time(표준 라이브러리 — 무작위
#       구역 선택과 발생 주기 제어).
import random
import time

import requests

API_URL = "http://localhost:8000"
TICK_SECONDS = 3  # 시연 시 알람이 너무 빨리 몰아쳐서 보기 어렵다는 피드백으로 기존(1초)의 3배로 늘림
STRUCTURE_REFRESH_SECONDS = 10
EVENT_PROBABILITY = 0.3  # 매 tick마다 이벤트가 발생할 확률

ALARM_TYPES = ["fall", "breath", "inactivity", "sensor"]

# 백엔드에 아직 저장된 구조가 없을 때 쓰는 최소 기본값. admin이 한 번도 저장하지
# 않은 상태에서는 프론트엔드(frontend/src/data/floorsData.js의 buildSeedRooms)가
# 만드는 시드 데이터가 곧 "실제로 화면에 있는 방/구역"이므로, room_id/zone_id가
# 그 시드 데이터와 정확히 일치해야 triggerAlarm이 방을 찾아 알람을 띄울 수 있다
# (예전엔 임의의 "{floor_id}-room-{kind}" 형식을 썼는데, 시드 데이터의 실제 id
# (예: "101", "201__bed1")와 달라 대시보드가 매번 조용히 무시하는 문제가 있었다).
FALLBACK_ZONES = [
    {"floor_id": "1F", "room_id": "101", "zone_id": "101__area"},
    {"floor_id": "1F", "room_id": "toilet-1f", "zone_id": "toilet-1f__area"},
    {"floor_id": "1F", "room_id": "corridor-1f", "zone_id": "corridor-1f__area"},
    {"floor_id": "2F", "room_id": "201", "zone_id": "201__bed1"},
    {"floor_id": "2F", "room_id": "201", "zone_id": "201__toilet1"},
    {"floor_id": "2F", "room_id": "toilet-2f", "zone_id": "toilet-2f__area"},
    {"floor_id": "3F", "room_id": "301", "zone_id": "301__bed1"},
    {"floor_id": "3F", "room_id": "toilet-3f", "zone_id": "toilet-3f__area"},
]


def flatten_zones(hospital):
    zones = []
    for floor in hospital.get("floors", []):
        floor_id = floor.get("id")
        for room in floor.get("rooms", []):
            room_id = room.get("id")
            for zone in room.get("zones", []):
                zones.append({"floor_id": floor_id, "room_id": room_id, "zone_id": zone.get("id")})
    return zones


def fetch_zones():
    try:
        res = requests.get(f"{API_URL}/hospital", timeout=3)
        if res.status_code == 200 and res.json():
            zones = flatten_zones(res.json())
            if zones:
                return zones
    except requests.RequestException as exc:
        print(f"[dummy-sensor] GET /hospital 실패, 기본 구역 목록 사용: {exc}")
    return FALLBACK_ZONES


def send_event(zone):
    payload = {**zone, "alarm_type": random.choice(ALARM_TYPES)}
    try:
        requests.post(f"{API_URL}/events/ingest", json=payload, timeout=3)
        print(f"[dummy-sensor] event -> {payload}")
    except requests.RequestException as exc:
        print(f"[dummy-sensor] POST /events/ingest 실패: {exc}")


def main():
    zones = fetch_zones()
    last_refresh = time.monotonic()
    print(f"[dummy-sensor] 시작 — 구역 {len(zones)}개 대상으로 1~3층 전체에 무작위 이벤트 발생")

    while True:
        now = time.monotonic()
        if now - last_refresh >= STRUCTURE_REFRESH_SECONDS:
            zones = fetch_zones()
            last_refresh = now

        if zones and random.random() < EVENT_PROBABILITY:
            send_event(random.choice(zones))

        time.sleep(TICK_SECONDS)


if __name__ == "__main__":
    main()
