import { describe, expect, it } from "vitest";
import { buildWebAurionIcsUrls } from "@/lib/ics-export";

describe("buildWebAurionIcsUrls", () => {
  it("uses login username directly (stripping email domain if present)", () => {
    const res = buildWebAurionIcsUrls({
      username: "matteo.alerte@isen.yncrea.fr",
      firstName: "Mattéo",
      lastName: "Alerte",
    });

    expect(res).not.toBeNull();
    expect(res?.slug).toBe("matteo.alerte");
    expect(res?.httpsUrl).toBe(
      "https://ent.isen-mediterranee.fr/webaurion/ICS/matteo.alerte.ics"
    );
    expect(res?.webcalUrl).toBe(
      "webcal://ent.isen-mediterranee.fr/webaurion/ICS/matteo.alerte.ics"
    );
    expect(res?.googleCalendarUrl).toContain("calendar.google.com/calendar/r?cid=");
  });

  it("falls back to normalized firstName.lastName when username is missing", () => {
    const res = buildWebAurionIcsUrls({
      firstName: "Élodie",
      lastName: "De La Fontaine",
    });

    expect(res?.slug).toBe("elodie.de-la-fontaine");
    expect(res?.httpsUrl).toBe(
      "https://ent.isen-mediterranee.fr/webaurion/ICS/elodie.de-la-fontaine.ics"
    );
  });

  it("returns null when no identity is available", () => {
    expect(buildWebAurionIcsUrls({})).toBeNull();
  });
});
