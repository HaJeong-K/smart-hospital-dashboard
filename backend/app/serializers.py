from .models import StallStatus


def serialize_stall(row: StallStatus) -> dict:
    return {
        "id": row.id,
        "name": row.name,
        "targetPresent": row.target_present,
        "fallDetected": row.fall_detected,
        "breathStatus": row.breath_status,
        "updatedAt": row.updated_at.strftime("%Y-%m-%d %H:%M:%S") if row.updated_at else None,
    }
