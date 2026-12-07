"""Exercise the notification UX contract against a fresh, disposable CI stack."""
from datetime import date, timedelta
from hashlib import sha256
import json
import os
import re
import secrets
import subprocess
import sys
import urllib.error
import urllib.request

if (len(sys.argv) != 3 or os.environ.get("GITHUB_ACTIONS") != "true"
        or not re.fullmatch(r"campus-ci-[0-9]+-[0-9]+", os.environ.get("COMPOSE_PROJECT_NAME", ""))
        or not re.fullmatch(r"[1-9][0-9]{0,4}", os.environ.get("CAMPUS_WEB_PORT", ""))):
    raise SystemExit("Notifications smoke may run only against a disposable CI Compose project.")

base = "http://127.0.0.1:" + os.environ["CAMPUS_WEB_PORT"] + "/api"
compose = ["docker", "compose", "--env-file", sys.argv[1], "--env-file", sys.argv[2],
           "-f", "compose.production.yml", "-f", "compose.release.yml"]

def require(condition, message):
    if not condition:
        raise SystemExit(message)

def api(method, path, token=None, data=None, expected=(200,)):
    headers = {"Accept": "application/json", "Content-Type": "application/json"}
    if token:
        headers["Authorization"] = "Bearer " + token
    req = urllib.request.Request(base + path, json.dumps(data).encode() if data is not None else None,
                                 headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=15) as result:
            status, body = result.status, result.read()
    except urllib.error.HTTPError as error:
        status, body = error.code, b""
    require(status in expected, f"{method} {path.split('?')[0]} returned {status}; expected {expected}")
    return json.loads(body) if body else None

credentials = {}
statements = []
for username in ("organizer", "confirmed", "waitlisted"):
    email = f"{username}@example.test"
    code = secrets.token_hex(32)
    digest = sha256(code.encode()).hexdigest()
    credentials[username] = {"username": username, "email": email,
                             "password": secrets.token_hex(24), "invitationCode": code}
    # Both literals are constructed above from fixed ASCII fixture names and local hex.
    statements.append(
        "INSERT INTO signup_invitations (token_hash, email, expires_at) "
        f"VALUES ('{digest}', '{email}', CURRENT_TIMESTAMP + INTERVAL '1 hour');"
    )
subprocess.run(compose + ["exec", "-T", "postgres", "psql", "-U", "clubhub", "-d", "clubhub",
                         "-v", "ON_ERROR_STOP=1", "-q"],
               input="\n".join(statements), text=True, check=True, stdout=subprocess.DEVNULL, timeout=20)
tokens = {name: api("POST", "/auth/register", data=body, expected=(200, 201))["token"]
          for name, body in credentials.items()}
owner, confirmed, waitlisted = [tokens[n] for n in ("organizer", "confirmed", "waitlisted")]
club = api("POST", "/clubs", owner, {"name": "CI Notice Club", "description": "Fixture",
                                      "category": "Academic", "subject": "COMPUTER_SCIENCE",
                                      "interest": "PROGRAMMING", "location": "Test campus"}, (201,))["id"]
club_events = f"/clubs/{club}/events"
draft = {"title": "CI Notice Event", "description": "Disposable event fixture",
         "date": (date.today() + timedelta(days=8)).isoformat(),
         "time": "18:00", "location": "Room A", "status": "SCHEDULED", "visibility": "PUBLIC", "capacity": 1}
event = api("POST", club_events, owner, draft, (201,))["id"]
attendance = f"/events/{event}/attendance"
admin_event = f"{club_events}/{event}"
require(api("POST", attendance, confirmed).get("joined") is True, "First RSVP was not confirmed.")
require(api("POST", attendance, waitlisted).get("waitlisted") is True, "Second RSVP did not queue.")
require(api("GET", "/notifications/unread", confirmed) == {"hasUnread": False}, "Unexpected unread notices.")

draft["location"] = "Room B"
api("PUT", admin_event, owner, draft)
draft["time"] = "19:00"
api("PUT", admin_event, owner, draft)
api("DELETE", admin_event, owner, expected=(400,))
draft["status"] = "CANCELLED"
api("PUT", admin_event, owner, draft)
for token in (confirmed, waitlisted):
    require(api("GET", "/notifications/unread", token) == {"hasUnread": True}, "Unread indicator missing.")
    notices = api("GET", "/notifications", token)
    kinds = {n["kind"]: n for n in notices}
    require(len(notices) == 3 and set(kinds) == {"CANCELLED", "RESCHEDULED", "LOCATION_CHANGED"},
            "Wrong notification audience or change kinds.")
    require(all(n["eventId"] == event and n["clubId"] == club and n["publicEvent"] is True for n in notices),
            "Wrong notification navigation target.")
    require(kinds["LOCATION_CHANGED"]["location"] == "Room B", "Missing venue snapshot.")
    for item in notices:
        api("POST", f"/notifications/{item['id']}/read", token, expected=(204,))
    require(api("GET", "/notifications/unread", token) == {"hasUnread": False}, "Read state did not update.")
require(api("GET", "/notifications", owner) == [], "Organizer received their own changes.")
print("Real API notification smoke passed: confirmed and waitlisted, venue, time, cancellation and unread/read.")
