"""Generate deterministic, synthetic BloodLink seed fixtures."""

import argparse
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from hashlib import sha256
import json
from math import degrees
from pathlib import Path
import random

from faker import Faker


SEED = 42
DEFAULT_AS_OF = "2026-12-13T19:00:00Z"
DEMO_PASSWORD = "BloodLink-Demo-42! (SYNTHETIC ONLY)"
EARTH_RADIUS_KM = 6378.1

# Area-level city centers in GeoJSON order. The core clusters total 800 donors.
CITIES = {
    "Karachi": (67.0011, 24.8607, 240),
    "Lahore": (74.3587, 31.5204, 180),
    "Islamabad": (73.0479, 33.6844, 110),
    "Faisalabad": (73.1350, 31.4504, 100),
    "Peshawar": (71.5249, 34.0151, 95),
    "Quetta": (67.0016, 30.1798, 75),
}
# Area-level centers for the additional hospital locations.
ADDITIONAL_HOSPITAL_CITIES = {
    "Hyderabad": (68.3737, 25.3960),
    "Sukkur": (68.8574, 27.7052),
    "Multan": (71.5249, 30.1575),
    "Bahawalpur": (71.6911, 29.3956),
    "Rawalpindi": (73.0479, 33.5651),
    "Abbottabad": (73.2215, 34.1688),
    "Mardan": (72.0404, 34.1989),
    "Turbat": (63.0497, 26.0038),
    "Gilgit": (74.3080, 35.9208),
    "Skardu": (75.6333, 35.2971),
    "Muzaffarabad": (73.4711, 34.3700),
    "Gwadar": (62.3225, 25.1264),
}
# Add 25 donors in each of eight new cities while preserving the original clusters.
NEW_DONOR_CITIES = (
    "Hyderabad", "Sukkur", "Multan", "Bahawalpur",
    "Rawalpindi", "Abbottabad", "Gilgit", "Muzaffarabad",
)
DONOR_CITIES = {
    **CITIES,
    **{city: (*ADDITIONAL_HOSPITAL_CITIES[city], 25) for city in NEW_DONOR_CITIES},
}
# Real facility names. Accounts, locations and workflow events are demo fixtures.
HOSPITAL_NAMES = {
    "Abbottabad": (
        "Ayub Teaching Hospital",
        "Combined Military Hospital Abbottabad",
        "DHQ Hospital Abbottabad",
    ),
    "Bahawalpur": (
        "Bahawal Victoria Hospital",
        "Combined Military Hospital Bahawalpur",
        "New Civil Hospital Bahawalpur",
    ),
    "Faisalabad": (
        "Allied Hospital",
        "DHQ Hospital Faisalabad",
        "Aziz Fatimah Hospital",
        "Shifa International Hospital Faisalabad",
    ),
    "Gilgit": (
        "DHQ Hospital Gilgit",
        "Aga Khan Medical Centre Gilgit",
    ),
    "Gwadar": (
        "Pak-China Friendship Hospital",
    ),
    "Hyderabad": (
        "Liaquat University Hospital Hyderabad",
        "Isra University Hospital",
        "St. Elizabeth’s Hospital",
    ),
    "Islamabad": (
        "Pakistan Institute of Medical Sciences",
        "Shifa International Hospital Islamabad",
        "Federal Government Services Hospital (Polyclinic)",
        "Maroof International Hospital",
    ),
    "Karachi": (
        "Aga Khan University Hospital",
        "Jinnah Postgraduate Medical Centre",
        "Dr. Ruth K. M. Pfau Civil Hospital Karachi",
        "Liaquat National Hospital",
    ),
    "Lahore": (
        "Mayo Hospital",
        "Services Hospital",
        "Jinnah Hospital Lahore",
        "Lahore General Hospital",
    ),
    "Mardan": (
        "Mardan Medical Complex",
    ),
    "Multan": (
        "Nishtar Hospital",
        "Combined Military Hospital Multan",
        "South Punjab Hospital",
    ),
    "Muzaffarabad": (
        "Abbas Institute of Medical Sciences",
        "Combined Military Hospital Muzaffarabad",
    ),
    "Peshawar": (
        "Lady Reading Hospital",
        "Khyber Teaching Hospital",
        "Hayatabad Medical Complex",
        "Rehman Medical Institute",
    ),
    "Quetta": (
        "Sandeman Provincial Hospital",
        "Bolan Medical Complex Hospital",
        "Sheikh Khalifa Bin Zayed Hospital",
        "Combined Military Hospital Quetta",
    ),
    "Rawalpindi": (
        "Holy Family Hospital",
        "Benazir Bhutto Hospital",
        "Combined Military Hospital Rawalpindi",
    ),
    "Skardu": (
        "Regional Headquarters Hospital Skardu",
    ),
    "Sukkur": (
        "Ghulam Muhammad Mahar Medical College Teaching Hospital",
        "NICVD Sukkur",
        "SIUT Chablani Medical Centre",
    ),
    "Turbat": (
        "Teaching Hospital Kech",
    ),
}
BLOOD_GROUPS = ("O+", "B+", "A+", "AB+", "O-", "B-", "A-", "AB-")
# Illustrative skew for testing. These weights are not clinical statistics.
BLOOD_GROUP_WEIGHTS = (33, 31, 23, 6, 3, 2, 1.5, 0.5)
NEIGHBORHOOD_OFFSETS = ((-0.06, 0.01), (0, 0), (0.05, -0.03), (0.03, 0.06))
STATUS_COUNTS = {"draft": 10, "open": 190, "matched": 90, "fulfilled": 125, "cancelled": 40, "expired": 45}


def object_id(collection, index):
    """Stable ObjectId text, independent of system time or machine."""
    return sha256(f"BloodLink:{SEED}:{collection}:{index}".encode()).hexdigest()[:24]


def iso(moment):
    return moment.astimezone(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def record(collection, index, created, updated=None, **fields):
    return {
        "_id": object_id(collection, index),
        "createdAt": iso(created),
        "updatedAt": iso(updated or created),
        **fields,
    }


def point(lng, lat):
    return {"type": "Point", "coordinates": [lng, lat]}


def cluster_point(city, precision):
    lng, lat, _ = DONOR_CITIES[city]
    lng_offset, lat_offset = random.choice(NEIGHBORHOOD_OFFSETS)
    return point(
        round(lng + lng_offset + random.gauss(0, 0.015), precision),
        round(lat + lat_offset + random.gauss(0, 0.015), precision),
    )


def make_user(fake, index, email, role, status, created):
    # The Node importer replaces demoPassword with passwordHash before insertion.
    return record(
        "users", index, created, email=email, name=fake.name(),
        role=role, accountStatus=status, demoPassword=DEMO_PASSWORD,
    )


def generate_people(fake, as_of):
    users, donors, hospitals = [], [], []
    onboarding = as_of - timedelta(days=365)
    for city, (lng, lat, count) in DONOR_CITIES.items():
        for city_index in range(count):
            index = len(donors)
            created = onboarding + timedelta(hours=index)
            status = "suspended" if random.random() < 0.07 else "active"
            user = make_user(fake, len(users), f"donor{index + 1:04}@example.test", "donor", status, created)
            users.append(user)
            donor = record(
                "donors", index, created, userId=user["_id"], city=city,
                bloodGroup=random.choices(BLOOD_GROUPS, BLOOD_GROUP_WEIGHTS)[0],
                availability=random.random() < 0.7, locationVisible=random.random() < 0.82,
                location=cluster_point(city, 2), consentUpdatedAt=iso(created),
                contactPreference="inApp", phone=f"+92 000-{index + 1:07}",
            )
            if city in NEW_DONOR_CITIES and city_index == 0:
                user["accountStatus"] = "active"
                donor.update(
                    bloodGroup="O+", availability=True, locationVisible=True,
                    location=point(round(lng, 2), round(lat, 2)),
                )
            donors.append(donor)

    donors[0].update(bloodGroup="O+", availability=True, locationVisible=True, location=point(67.0, 24.86))
    users[0]["accountStatus"] = "active"
    # A known no-coordinate profile must also have consent off.
    donors[1].update(locationVisible=False)
    donors[1].pop("location")
    # Guarantee all eight groups without relying on the low-weight tail.
    for donor, group in zip(donors[2:10], BLOOD_GROUPS):
        donor["bloodGroup"] = group

    # Use one remote approved hospital to guarantee zero matches within 50 km.
    hospital_cities = [city for city in CITIES for _ in range(5)]
    additional = iter(ADDITIONAL_HOSPITAL_CITIES)
    for index in range(len(hospital_cities)):
        if index % 5 >= 3:
            hospital_cities[index] = next(additional)
    hospital_cities.extend(NEW_DONOR_CITIES)
    hospital_cities.extend(list(DONOR_CITIES)[:12])
    names_by_city = {city: iter(names) for city, names in HOSPITAL_NAMES.items()}
    for index, city in enumerate(hospital_cities):
        position = index % 5
        approval = "approved" if city == "Gwadar" or 30 <= index < 38 or position < 3 else (
            "pending" if position == 3 else "rejected"
        )
        account_status = {"approved": "active", "pending": "pending", "rejected": "suspended"}[approval]
        created = onboarding + timedelta(days=index)
        staff = make_user(fake, len(users), f"staff{index + 1:02}@example.test", "hospital", account_status, created)
        users.append(staff)
        # Keep the random sequence stable for existing matching fixtures.
        if city in CITIES:
            original_location = cluster_point(city, 4)
        location = (
            point(*ADDITIONAL_HOSPITAL_CITIES[city])
            if city in ADDITIONAL_HOSPITAL_CITIES else original_location
        )
        if index == 0:
            # The donor stays on the coarse grid. Offset the public site by 10 km.
            lng, lat = donors[0]["location"]["coordinates"]
            location = point(lng, lat + degrees(10 / EARTH_RADIUS_KM))
        hospitals.append(record(
            "hospitals", index, created, staffUserIds=[staff["_id"]], city=city,
            name=next(names_by_city[city]),
            contactEmail=f"facility{index + 1:02}@example.test", approvalStatus=approval,
            location=location,
        ))
    users.append(make_user(fake, len(users), "admin@example.test", "admin", "active", onboarding))
    return users, donors, hospitals


def transition(previous, current, actor_id, moment):
    return {"from": previous, "to": current, "changedBy": actor_id, "changedAt": iso(moment)}


def generate_requests(as_of, users, donors, hospitals):
    requests, responses, donations = [], [], []
    users_by_id = {user["_id"]: user for user in users}
    pool = defaultdict(list)
    for donor in donors:
        if (
            donor["availability"] and donor["locationVisible"]
            and users_by_id[donor["userId"]]["accountStatus"] == "active"
        ):
            pool[donor["city"], donor["bloodGroup"]].append(donor)

    approved = [hospital for hospital in hospitals if hospital["approvalStatus"] == "approved"]
    # Gwadar is reserved for the no-match demonstration.
    routine_hospitals = [hospital for hospital in approved if hospital["city"] != "Gwadar"]
    by_city = {hospital["city"]: hospital for hospital in reversed(routine_hospitals)}
    showcase = [by_city[city] for city in DONOR_CITIES]
    # Keep the first three special request IDs and guarantee one open request per donor city.
    open_fixtures = 3 + len(showcase)
    states = [
        state for state, count in STATUS_COUNTS.items()
        for _ in range(count - (open_fixtures if state == "open" else 0))
    ]
    random.shuffle(states)
    contribution_counts = [1, 2, 3] * 41 + [1, 3]
    random.shuffle(contribution_counts)

    for index, status in enumerate(["open"] * open_fixtures + states):
        if index == 0:
            hospital = hospitals[0]
        elif index == 1:
            hospital = next(hospital for hospital in approved if hospital["city"] == "Gwadar")
        elif 3 <= index < open_fixtures:
            hospital = showcase[index - 3]
        else:
            hospital = random.choice(routine_hospitals)
        actor_id = hospital["staffUserIds"][0]
        num_confirmations = contribution_counts.pop() if status == "fulfilled" else 0
        min_donors = max(num_confirmations, 1) if status in {"fulfilled", "matched"} else 0
        groups = [group for group in BLOOD_GROUPS if len(pool[hospital["city"], group]) >= min_donors]
        group = "O+" if index in (0, 1) or (3 <= index < open_fixtures and hospital["city"] in NEW_DONOR_CITIES) else random.choices(
            groups, [BLOOD_GROUP_WEIGHTS[BLOOD_GROUPS.index(g)] for g in groups]
        )[0]
        candidate_donors = pool[hospital["city"], group]
        if status in {"open", "matched", "draft"}:
            created = as_of - timedelta(hours=random.randint(8, 60))
            expires = as_of + timedelta(hours=random.randint(6, 96))
        else:
            created = as_of - timedelta(days=random.randint(3, 60), hours=random.randint(0, 20))
            expires = created + timedelta(days=random.randint(1, 2))
        if index == 2:
            expires = as_of + timedelta(seconds=45)

        initial = "draft" if status == "draft" else "open"
        history = [transition(None, initial, actor_id, created)]
        updated = created
        if status in {"matched", "fulfilled"}:
            updated = created + timedelta(hours=2)
            history.append(transition("open", "matched", actor_id, updated))
        if status == "fulfilled":
            updated = created + timedelta(hours=6)
            history.append(transition("matched", "fulfilled", actor_id, updated))
        if status == "cancelled":
            updated = created + timedelta(hours=5)
            history.append(transition("open", "cancelled", actor_id, updated))
        if status == "expired":
            updated = expires
            history.append(transition("open", "expired", None, updated))

        request = record(
            "bloodRequests", index, created, updated, hospitalId=hospital["_id"],
            createdBy=actor_id, bloodGroup=group, units=num_confirmations or random.randint(1, 5),
            urgency=random.choices(("routine", "urgent", "critical"), (45, 40, 15))[0],
            city=hospital["city"], location=hospital["location"], status=status,
            expiresAt=iso(expires), statusHistory=history, hidden=False,
        )
        requests.append(request)
        if index < 3 or status == "draft":
            continue

        count = min(len(candidate_donors), min_donors + random.randint(0, 3))
        selected = random.sample(candidate_donors, count)
        for rank, donor in enumerate(selected):
            # The first accepted response coincides with the matched transition.
            responded = created + timedelta(hours=2, minutes=rank * 10)
            confirmed = rank < num_confirmations
            if rank < min_donors:
                response_status = "accepted"
            else:
                response_status = random.choices(("declined", "withdrawn"), (4, 1))[0]
            responses.append(record(
                "donorResponses", len(responses), responded,
                responded + timedelta(minutes=15) if response_status == "withdrawn" else responded,
                requestId=request["_id"], donorId=donor["_id"], status=response_status,
                respondedAt=iso(responded),
            ))
            if confirmed:
                donations.append(record(
                    "donations", len(donations), updated, donorId=donor["_id"],
                    requestId=request["_id"], units=1, confirmedAt=iso(updated), recordedBy=actor_id,
                ))
                latest_donation = max(donor.get("lastDonationDate", ""), iso(updated))
                donor.update(lastDonationDate=latest_donation, updatedAt=latest_donation)
    return requests, responses, donations


def generate_events(requests, as_of):
    notifications, audit_logs = [], []
    types = {
        "matched": "requestMatched", "fulfilled": "requestFulfilled",
        "cancelled": "requestCancelled", "expired": "requestExpired",
    }
    for index, request in enumerate(requests):
        if index % 3 != 0 or request["status"] not in types:
            continue
        event = request["statusHistory"][-1]
        timestamp = parse_as_of(event["changedAt"])
        read_at = timestamp + timedelta(minutes=20)
        is_read = read_at <= as_of and index % 2 == 0
        notifications.append(record(
            "notifications", len(notifications), timestamp, read_at if is_read else timestamp,
            recipientUserId=request["createdBy"], type=types[event["to"]],
            message=f"Synthetic request status changed to {event['to']}.",
            relatedRequestId=request["_id"], isRead=is_read, readAt=iso(read_at) if is_read else None,
        ))
        audit_logs.append(record(
            "auditLogs", len(audit_logs), timestamp, actorId=event["changedBy"],
            action=f"request.{event['to']}", entityType="bloodRequest", entityId=request["_id"],
            before={"status": event["from"]}, after={"status": event["to"]}, timestamp=iso(timestamp),
        ))
    return notifications, audit_logs


def parse_as_of(text):
    value = datetime.fromisoformat(text.replace("Z", "+00:00"))
    if value.utcoffset() is None:
        raise ValueError("Use an ISO 8601 timestamp with a UTC offset or Z")
    return value.astimezone(timezone.utc)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--as-of", default=DEFAULT_AS_OF,
        help="Fixed ISO 8601 clock for deadlines. Keep it unchanged to reproduce checksums.",
    )
    args = parser.parse_args()
    try:
        as_of = parse_as_of(args.as_of)
    except ValueError as error:
        parser.error(str(error))

    Faker.seed(42)
    random.seed(42)
    fake = Faker("en_PK")
    users, donors, hospitals = generate_people(fake, as_of)
    requests, responses, donations = generate_requests(as_of, users, donors, hospitals)
    notifications, audit_logs = generate_events(requests, as_of)
    dataset = {
        "users": users, "donors": donors, "hospitals": hospitals, "bloodRequests": requests,
        "donorResponses": responses, "donations": donations, "notifications": notifications,
        "auditLogs": audit_logs,
    }
    fixtures = {
        "notice": "SYNTHETIC ONLY. Never import this metadata or duplicateEmailAttempt.json.",
        "seed": SEED,
        "asOf": iso(as_of),
        "counts": {collection: len(records) for collection, records in dataset.items()},
        "noCoordinatesDonorId": donors[1]["_id"],
        "radiusEdge": {"donorId": donors[0]["_id"], "requestId": requests[0]["_id"], "radiusKm": 10},
        "zeroMatchesRequestId": requests[1]["_id"],
        "expiresSoonRequestId": requests[2]["_id"],
    }
    duplicate = {
        "notice": "SYNTHETIC ONLY: registration test fixture",
        "expectedStatus": 409,
        "existingUserId": users[0]["_id"],
        "requestBody": {
            "email": users[0]["email"], "password": DEMO_PASSWORD, "role": "donor",
            "donorProfile": {"bloodGroup": donors[0]["bloodGroup"], "city": donors[0]["city"]},
        },
    }
    files = {**dataset, "fixtures": fixtures, "duplicateEmailAttempt": duplicate}
    output = Path(__file__).resolve().parent / "data"
    output.mkdir(exist_ok=True)
    for name, payload in files.items():
        (output / f"{name}.json").write_text(
            json.dumps(payload, ensure_ascii=False, indent=2, sort_keys=True) + "\n",
            encoding="utf-8", newline="\n",
        )
    for collection, records in dataset.items():
        print(f"{collection}: {len(records)}")


if __name__ == "__main__":
    main()
