"""Recuperación local de capturas individuales sin depender de la entrega de alarmas."""
from collections import defaultdict
from datetime import datetime, timedelta
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert

from ...domain import LIMA
from ...pilot_automatic import register_if_eligible
from ...pilot_models import last_reset, PilotProtectLink, PilotProtectSuggestion as Suggestion
from .identity_probe import HISTORY, exact_id, rows


def candidates(events, camera, catalog, earliest, now):
    # La marca temporal pertenece al rostro, no al comienzo del vídeo compartido.
    first = {}
    for event in events:
        if event.get("camera") != camera:
            continue
        try:
            eid = UUID(event["id"])
        except (KeyError, ValueError, TypeError, AttributeError):
            continue
        start, end = event.get("start"), event.get("end")
        if type(start) is not int or type(end) is not int or not start <= end <= int(now.timestamp()*1000):
            continue  # esperar a que Protect cierre la escena
        metadata = event.get("metadata") or {}
        thumbs = metadata.get("detectedThumbnails") if isinstance(metadata, dict) else None
        if not isinstance(thumbs, list):
            continue
        objects = defaultdict(set)
        captures = []
        tracks = defaultdict(set)
        for face in thumbs:
            if not isinstance(face, dict) or face.get("type") != "face":
                continue
            obj = face.get("objectId")
            if not isinstance(obj, str) or not obj.strip():
                continue
            group = exact_id(face.get("group"))
            objects[obj].add(group)
            tracks[group].add(obj)
            stamp = face.get("clockBestWall")
            if (group and catalog.get(group) == 1 and type(stamp) is int
                    and start <= stamp <= end and earliest.timestamp()*1000 < stamp <= now.timestamp()*1000):
                captures.append((obj, group, stamp))
        for obj, group, stamp in captures:
            if len(objects[obj]) != 1 or len(tracks[group]) != 1:
                continue
            key = (eid, group)
            first[key] = min(first.get(key, stamp), stamp)
    return sorted(((datetime.fromtimestamp(ms/1000, LIMA), eid, group)
                   for (eid, group), ms in first.items()))


def recover(db, events, console, camera, catalog, since, enabled, now):
    lower = max(since, now - timedelta(minutes=2), now.replace(hour=0, minute=0, second=0, microsecond=0))
    cutoff = last_reset(db, now.date())
    if cutoff:
        lower = max(lower, cutoff)
        # Una escena que cruza el reinicio pertenece a la ronda anterior.
        events = [e for e in events if type(e.get("start")) is int and e["start"] > cutoff.timestamp()*1000]
    linked = set(db.scalars(select(PilotProtectLink.group_id).where(PilotProtectLink.console == console)))
    added = marked = 0
    for detected, eid, group in candidates(events, camera, catalog, lower, now):
        if group not in linked:
            continue
        item = db.scalar(insert(Suggestion).values(
            console=console, event_id=eid, detected_at=detected, school_date=detected.date(),
            group_id=group, receipt_id=None, review_reason=None,
        ).on_conflict_do_nothing().returning(Suggestion))
        if item is not None:
            added += 1
            marked += int(register_if_eligible(db, item, enabled, now))
    db.commit()
    return {"added": added, "marked": marked, "checked_at": now.isoformat()}


def recent(session, now):
    data = session.request(HISTORY, query={
        "labels": "smartDetectType:face", "excludeMotion": "true", "orderDirection": "DESC",
        "start": int((now - timedelta(minutes=5)).timestamp()*1000), "end": int(now.timestamp()*1000),
    })
    return rows(data, "events", "historial")
