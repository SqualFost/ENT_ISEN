"""Swagger doc.json (v0.0.6) compliant mock payloads & live-observed error responses."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any

TOKEN_SUCCESS = "mock-webaurion-token-isen4-e2e"

# ---------------------------------------------------------------------------
# Live-observed error payloads (Survey 1)
# ---------------------------------------------------------------------------
ERROR_400_MISSING_TOKEN: dict[str, Any] = {
    "status": 400,
    "content_type": "application/json; charset=utf-8",
    "body": '{"error":"missing token header"}',
}

ERROR_400_SYNTAX: dict[str, Any] = {
    "status": 400,
    "content_type": "text/plain; charset=utf-8",
    "body": '{"error":"syntax error, please see documentation /v1/"}',
}

ERROR_401_INVALID_CREDS: dict[str, Any] = {
    "status": 401,
    "content_type": "application/json; charset=utf-8",
    "body": '{"error":"login ou mot de passe invalide"}',
}

ERROR_500_EMPTY: dict[str, Any] = {
    "status": 500,
    "content_type": "text/plain; charset=utf-8",
    "body": "",
}

ERROR_504_TIMEOUT: dict[str, Any] = {
    "status": 504,
    "content_type": "application/json; charset=utf-8",
    "body": (
        '{"error":"Get \\"https://ent.isen-mediterranee.fr/faces/MainMenuPage.xhtml\\": '
        'context deadline exceeded (Client.Timeout exceeded while awaiting headers)"}'
    ),
}


# ---------------------------------------------------------------------------
# ScheduleEvent[] & ScheduleEventDetails (Swagger /v1/agenda)
# ---------------------------------------------------------------------------
def build_current_week_agenda(reference: datetime | None = None) -> list[dict[str, Any]]:
    """Build dynamic ScheduleEvent[] for the current week so Dashboard & Agenda always have courses."""
    now = reference or datetime.now(timezone.utc).astimezone()
    monday = (now - timedelta(days=now.weekday())).replace(
        hour=0, minute=0, second=0, microsecond=0
    )
    tz_str = now.strftime("%z") or "+0100"

    def iso(day_offset: int, hour: int, minute: int = 0) -> str:
        dt = monday + timedelta(days=day_offset, hours=hour, minutes=minute)
        return dt.strftime("%Y-%m-%dT%H:%M:%S") + tz_str

    today_offset = min(now.weekday(), 4)
    return [
        {
            "id": "1001",
            "title": "08:00 - 10:00 - Architecture Logicielle - Prof - Martin - B204 - CM - (02h00) -  - 1001",
            "start": iso(0, 8),
            "end": iso(0, 10),
            "allDay": False,
            "editable": False,
            "className": "CM",
        },
        {
            "id": "1002",
            "title": "10:15 - 12:15 - Intelligence Artificielle - Prof - Bernard - C102 - TD - (02h00) -  - 1002",
            "start": iso(1, 10, 15),
            "end": iso(1, 12, 15),
            "allDay": False,
            "editable": False,
            "className": "TD",
        },
        {
            "id": "1003",
            "title": "14:00 - 17:00 - Developpement Web & Mobile - Prof - Dupont - Labo Info 3 - TP - (03h00) -  - 1003",
            "start": iso(today_offset, 14),
            "end": iso(today_offset, 17),
            "allDay": False,
            "editable": False,
            "className": "TP",
        },
        {
            "id": "1004",
            "title": "09:00 - 11:00 - Partiel Systemes Distribues - Prof - Leroy - Amphi A - EXAM - (02h00) -  - 1004",
            "start": iso(3, 9),
            "end": iso(3, 11),
            "allDay": False,
            "editable": False,
            "className": "EXAM",
        },
        {
            "id": "1005",
            "title": "13:30 - 16:30 - Projet Dev Logiciel - Prof - Morel - Salle Projet 1 - PROJET - (03h00) -  - 1005",
            "start": iso(4, 13, 30),
            "end": iso(4, 16, 30),
            "allDay": False,
            "editable": False,
            "className": "PROJET",
        },
    ]


def build_long_title_agenda(reference: datetime | None = None) -> list[dict[str, Any]]:
    """Agenda with extra-long course/room/teacher strings for 375px overflow tests."""
    now = reference or datetime.now(timezone.utc).astimezone()
    monday = (now - timedelta(days=now.weekday())).replace(
        hour=0, minute=0, second=0, microsecond=0
    )
    tz_str = now.strftime("%z") or "+0100"
    today_offset = min(now.weekday(), 4)
    start_dt = monday + timedelta(days=today_offset, hours=10)
    end_dt = monday + timedelta(days=today_offset, hours=12)
    return [
        {
            "id": "9001",
            "title": (
                "10:00 - 12:00 - Architecture Microservices Cloud Native et Orchestration "
                "Kubernetes Haute Disponibilite - Prof - Jean-Baptiste De La Fontaine - "
                "Batiment Innovation Salle Conference 402 - CM - (02h00) -  - 9001"
            ),
            "start": start_dt.strftime("%Y-%m-%dT%H:%M:%S") + tz_str,
            "end": end_dt.strftime("%Y-%m-%dT%H:%M:%S") + tz_str,
            "allDay": False,
            "editable": False,
            "className": "CM",
        }
    ]


EVENT_DETAILS_MAP: dict[str, dict[str, Any]] = {
    "1001": {
        "id": "1001",
        "start": "Du lundi à 08:00",
        "end": "Au lundi à 10:00",
        "status": "CONFIRME",
        "subject": "Architecture Logicielle",
        "type": "Cours magistral",
        "description": "Patterns d'architecture hexagonale et microservices",
        "isPaper": False,
        "rooms": ["B204 - Toulon"],
        "teachers": ["Jean Martin"],
        "students": ["Lucas Moreau", "Camille Laurent"],
        "groups": ["ISEN4-DEV-G1"],
        "courseName": "Architecture Logicielle",
        "module": "UE2 DEVELOPPEMENT SYSTEME",
    },
    "1002": {
        "id": "1002",
        "start": "Du mardi à 10:15",
        "end": "Au mardi à 12:15",
        "status": "REALISE",
        "subject": "Intelligence Artificielle",
        "type": "Travaux diriges",
        "description": "Reseaux de neurones et LLM",
        "isPaper": False,
        "rooms": ["C102"],
        "teachers": ["Sophie Bernard"],
        "students": ["Lucas Moreau"],
        "groups": ["ISEN4-DEV-G1", "ISEN4-IA"],
        "courseName": "Intelligence Artificielle",
        "module": "UE1 IA",
    },
    "1003": {
        "id": "1003",
        "start": "Du jour à 14:00",
        "end": "Au jour à 17:00",
        "status": "CONFIRME",
        "subject": "Developpement Web & Mobile",
        "type": "Travaux pratiques",
        "description": "Next.js App Router & PWA",
        "isPaper": False,
        "rooms": ["Labo Info 3"],
        "teachers": ["Marc Dupont"],
        "students": ["Lucas Moreau"],
        "groups": ["ISEN4-DEV-TP2"],
        "courseName": "Developpement Web & Mobile",
        "module": "UE4 Deploiement Cloud",
    },
    "1004": {
        "id": "1004",
        "start": "Du jeudi à 09:00",
        "end": "Au jeudi à 11:00",
        "status": "PLANIFIE",
        "subject": "Systemes Distribues",
        "type": "Examen",
        "description": "Evaluation ecrite sans documents",
        "isPaper": True,
        "rooms": ["Amphi A"],
        "teachers": ["Claire Leroy"],
        "students": ["Lucas Moreau"],
        "groups": ["ISEN4-PROMO"],
        "courseName": "Partiel Systemes Distribues",
        "module": "UE2 DEVELOPPEMENT SYSTEME",
    },
    "1005": {
        "id": "1005",
        "start": "Du vendredi à 13:30",
        "end": "Au vendredi à 16:30",
        "status": "CONFIRME",
        "subject": "Projet Dev Logiciel",
        "type": "Projet",
        "description": "Suivi sprint 3",
        "isPaper": False,
        "rooms": ["Salle Projet 1"],
        "teachers": ["Antoine Morel"],
        "students": ["Lucas Moreau"],
        "groups": ["ISEN4-DEV-P4"],
        "courseName": "Projet Dev Logiciel",
        "module": "UE5 Projet",
    },
}


# ---------------------------------------------------------------------------
# Notations (Swagger /v1/notations & /v1/notations/class)
# ---------------------------------------------------------------------------
NOTATIONS_S7_DEV_LOGICIEL: list[dict[str, Any]] = [
    {
        "date": "18/11/2025",
        "code": "26_ISEN_MED_ISEN4_S7_GENERATIVE_IA_EXAMEN",
        "name": "Generative IA",
        "note": "15.5",
        "absenceReason": "",
        "comments": "Tres bon travail",
        "teachers": ["Sophie Bernard"],
    },
    {
        "date": "22/11/2025",
        "code": "26_ISEN_MED_ISEN4_S7_PF_DEV_EXAMEN",
        "name": "Plateforme de DEV",
        "note": "8.5",
        "absenceReason": "",
        "comments": "",
        "teachers": ["Jean Martin"],
    },
    {
        "date": "25/11/2025",
        "code": "26_ISEN_MED_ISEN4_S7_TOOLS_IA_LVL1_EXAMEN",
        "name": "TOOLS IA level 1",
        "note": "13.0",
        "absenceReason": "",
        "comments": "",
        "teachers": ["Sophie Bernard"],
    },
    {
        "date": "28/11/2025",
        "code": "26_ISEN_MED_ISEN4_S7_ARCHI_SYSTEMES_EXAMEN",
        "name": "Architecture Systeme",
        "note": "14.0",
        "absenceReason": "",
        "comments": "",
        "teachers": ["Claire Leroy"],
    },
    {
        "date": "30/11/2025",
        "code": "26_ISEN_MED_ISEN4_S7_LINUX_EXAMEN",
        "name": "Linux Shell",
        "note": "12.5",
        "absenceReason": "",
        "comments": "",
        "teachers": ["Marc Dupont"],
    },
    {
        "date": "01/12/2025",
        "code": "26_ISEN_MED_ISEN4_S7_PF_DEV_RATTRAPAGE",
        "name": "Rattrapage Plateforme de DEV",
        "note": "14.5",
        "absenceReason": "",
        "comments": "Session 2",
        "teachers": ["Jean Martin"],
    },
    {
        "date": "02/12/2025",
        "code": "26_ISEN_MED_ISEN4_S7_CONFERENCE_ETHIQUE_BONUS",
        "name": "Conference Ethique Numerique",
        "note": "16.0",
        "absenceReason": "",
        "comments": "Hors maquette",
        "teachers": ["Antoine Morel"],
    },
]

# Year-prefix tolerance test: 25_ API codes matched against 26_ structure codes
NOTATIONS_S7_YEAR_PREFIX_25: list[dict[str, Any]] = [
    {
        "date": "18/11/2024",
        "code": "25_ISEN_MED_ISEN4_S7_GENERATIVE_IA_EXAMEN",
        "name": "Generative IA",
        "note": "16.5",
        "absenceReason": "",
        "comments": "",
        "teachers": ["Sophie Bernard"],
    },
    {
        "date": "25/11/2024",
        "code": "25_ISEN_MED_ISEN4_S7_TOOLS_IA_LVL1_EXAMEN",
        "name": "TOOLS IA level 1",
        "note": "14.0",
        "absenceReason": "",
        "comments": "",
        "teachers": ["Sophie Bernard"],
    },
]

# S5_CIN_UI: includes < 6 eliminatory note on UE2 (Logique=5.99, Archi=18 -> UE avg > 10 but eliminatory)
# and UE1 retake that pushes raw average > 10 so 10.00 UE cap can be verified.
NOTATIONS_S5_CIN_UI: list[dict[str, Any]] = [
    {
        "date": "10/11/2025",
        "code": "26_ISEN_MED_ISEN3_S5_ELEC_ANALOG_EX_mi-parcours",
        "name": "Examen mi parcours",
        "note": "7.0",
        "absenceReason": "",
        "comments": "",
        "teachers": ["P. Rossi"],
    },
    {
        "date": "14/11/2025",
        "code": "26_ISEN_MED_ISEN3_S5_ELEC_ANALOG_QCM_interm",
        "name": "QCM educ",
        "note": "8.0",
        "absenceReason": "",
        "comments": "",
        "teachers": ["P. Rossi"],
    },
    {
        "date": "20/11/2025",
        "code": "26_ISEN_MED_ISEN3_S5_ELEC_ANALOG_EX_FINAL",
        "name": "Partiel",
        "note": "6.5",
        "absenceReason": "",
        "comments": "",
        "teachers": ["P. Rossi"],
    },
    {
        "date": "21/11/2025",
        "code": "26_ISEN_MED_ISEN3_S5_ELEC_ANALOG_TP_note",
        "name": "TP Note",
        "note": "12.0",
        "absenceReason": "",
        "comments": "",
        "teachers": ["P. Rossi"],
    },
    {
        "date": "02/12/2025",
        "code": "26_ISEN_MED_ISEN3_S5_RATTRAPAGE_ELEC_ANALOG",
        "name": "Rattrapage Elec Analog",
        "note": "15.0",
        "absenceReason": "",
        "comments": "Rattrapage valide",
        "teachers": ["P. Rossi"],
    },
    {
        "date": "15/11/2025",
        "code": "26_ISEN_MED_ISEN3_S5_LOGIQUE",
        "name": "Partiel Logique",
        "note": "5.99",
        "absenceReason": "",
        "comments": "Note eliminatoire",
        "teachers": ["L. Blanc"],
    },
    {
        "date": "16/11/2025",
        "code": "26_ISEN_MED_ISEN3_S5_ARCHITECTURE_ORDIS",
        "name": "Partiel Architecture",
        "note": "19.0",
        "absenceReason": "",
        "comments": "",
        "teachers": ["L. Blanc"],
    },
]

# S1_CIN: includes 0-ECTS anticipated S2 UE + float coefficients (17.5)
NOTATIONS_S1_CIN: list[dict[str, Any]] = [
    {
        "date": "10/10/2025",
        "code": "25_ISEN_MED_ISEN1_S1_MATHS_EX",
        "name": "Examen Maths",
        "note": "12.0",
        "absenceReason": "",
        "comments": "",
        "teachers": ["M. Euler"],
    },
    {
        "date": "15/10/2025",
        "code": "25_ISEN_MED_ISEN1_S1_MATHS_DS_1",
        "name": "Devoir - 1",
        "note": "14.0",
        "absenceReason": "",
        "comments": "",
        "teachers": ["M. Euler"],
    },
    {
        "date": "20/10/2025",
        "code": "25_ISEN_MED_ISEN1_S1_MATHS_DS_2",
        "name": "Devoir - 2",
        "note": "10.0",
        "absenceReason": "",
        "comments": "",
        "teachers": ["M. Euler"],
    },
    {
        "date": "25/10/2025",
        "code": "25_ISEN_MED_ISEN1_S1_MATHS_CC",
        "name": "Controle continu",
        "note": "16.0",
        "absenceReason": "",
        "comments": "",
        "teachers": ["M. Euler"],
    },
    {
        "date": "28/10/2025",
        "code": "25_ISEN_MED_ISEN1_S1_MATHS_IE_1",
        "name": "Evaluation - 1",
        "note": "14.0",
        "absenceReason": "",
        "comments": "",
        "teachers": ["M. Euler"],
    },
    {
        "date": "30/10/2025",
        "code": "25_ISEN_MED_ISEN1_S1_MATHS_IE_2",
        "name": "Evaluation - 2",
        "note": "12.0",
        "absenceReason": "",
        "comments": "",
        "teachers": ["M. Euler"],
    },
    # 0-ECTS anticipated S2 UE grade: should NOT pull down/up S1 semester average
    {
        "date": "01/12/2025",
        "code": "25_ISEN_MED_ISEN1_S2_MATHS_IE_1",
        "name": "Evaluation - 1 (Anticipee)",
        "note": "2.0",
        "absenceReason": "",
        "comments": "",
        "teachers": ["M. Euler"],
    },
]

CLASS_NOTATIONS_SAMPLE: list[dict[str, Any]] = [
    {
        "date": "18/11/2025",
        "code": "26_ISEN_MED_ISEN4_S7_GENERATIVE_IA_EXAMEN",
        "name": "Generative IA",
        "note": "08.50 / 13.20 / 18.75",
        "absenceReason": "",
        "comments": "min: 8.50, avg: 13.20, max: 18.75",
        "teachers": ["Sophie Bernard"],
    },
    {
        "date": "22/11/2025",
        "code": "26_ISEN_MED_ISEN4_S7_PF_DEV_EXAMEN",
        "name": "Plateforme de DEV",
        "note": "05.00 / 11.40 / 17.50",
        "absenceReason": "",
        "comments": "min: 5.00, avg: 11.40, max: 17.50",
        "teachers": ["Jean Martin"],
    },
]


# ---------------------------------------------------------------------------
# Absences (Swagger /v1/absences)
# ---------------------------------------------------------------------------
ABSENCES_SAMPLE: list[dict[str, Any]] = [
    {
        "date": "12/11/2025",
        "reason": "Absence injustifiee",
        "duration": "2:00",
        "hours": "08:00 - 10:00",
        "course": "Architecture Logicielle",
        "teachers": ["Jean Martin"],
        "subject": "Architecture Logicielle",
    },
    {
        "date": "19/11/2025",
        "reason": "Certificat medical",
        "duration": "1:30",
        "hours": "10:15 - 11:45",
        "course": "Intelligence Artificielle",
        "teachers": ["Sophie Bernard"],
        "subject": "Intelligence Artificielle",
    },
    {
        "date": "26/11/2025",
        "reason": "Unexcused absence",
        "duration": "2:00",
        "hours": "14:00 - 16:00",
        "course": "Linux Shell",
        "teachers": ["Marc Dupont"],
        "subject": "Linux Shell",
    },
]


# ---------------------------------------------------------------------------
# PersonalInformations (Swagger /v1/personal-informations)
# ---------------------------------------------------------------------------
PERSONAL_INFORMATIONS_SAMPLE: dict[str, Any] = {
    "title": "M.",
    "name": "Moreau",
    "firstName": "Lucas",
    "middleNames": "Alexandre",
    "sex": "M",
    "birthDate": "14/05/2003",
    "birthPlace": "Toulon",
    "nationality": "Francaise",
    "personalAddress": {
        "title": "Domicile etudiant",
        "name": "Lucas Moreau",
        "streetAddressLine1": "12 Avenue de la Republique",
        "streetAddressLine2": "Residence Campus",
        "streetAddressLine3": "",
        "postalCodeCity": "83000 Toulon",
        "country": "France",
    },
    "parentsAddress": {
        "title": "Domicile familial",
        "name": "M. et Mme Moreau",
        "streetAddressLine1": "45 Rue des Oliviers",
        "streetAddressLine2": "",
        "streetAddressLine3": "",
        "postalCodeCity": "83100 Toulon",
        "country": "France",
    },
    "reportSendingAddress": {
        "title": "Envoi bulletins",
        "name": "M. et Mme Moreau",
        "streetAddressLine1": "45 Rue des Oliviers",
        "streetAddressLine2": "",
        "streetAddressLine3": "",
        "postalCodeCity": "83100 Toulon",
        "country": "France",
    },
    "billingAddress": {
        "title": "Facturation",
        "name": "M. et Mme Moreau",
        "streetAddressLine1": "45 Rue des Oliviers",
        "streetAddressLine2": "",
        "streetAddressLine3": "",
        "postalCodeCity": "83100 Toulon",
        "country": "France",
    },
    "personalPhone": "06 12 34 56 78",
    "parentsPhone": "04 94 00 11 22",
    "reportSendingEmail": "parents.moreau@example.fr",
    "parentsEmail": "parents.moreau@example.fr",
    "personalEmail": "lucas.moreau@isen.yncrea.fr",
    "lastCertificate": "Baccalaureat General",
    "bac": {
        "academy": "Nice",
        "year": "2021",
        "type": "General (Maths / NSI)",
        "note": "16.42",
        "merit": "Tres Bien",
        "school": "Lycee Bonaparte",
        "schoolCode": "0830053G",
    },
    "father": {
        "name": "Moreau",
        "firstName": "Pierre",
        "occupation": "Ingenieur naval",
    },
    "mother": {
        "name": "Moreau",
        "firstName": "Claire",
        "occupation": "Professeure",
    },
    "haveAcknowledgeGlobalRules": True,
    "haveAcknowledgeStudentLifeCharter": True,
    "canIsenUsePersonalImage": False,
}
