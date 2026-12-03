import type { Address, PersonalInformations } from "@/types/isen";

export interface NormalizedAddress {
  title: string;
  name: string;
  streetAddressLine1: string;
  streetAddressLine2: string;
  streetAddressLine3: string;
  postalCodeCity: string;
  country: string;
}

export interface NormalizedPersonalInfo {
  identity: {
    title: string;
    name: string;
    firstName: string;
    middleNames: string;
    sex: string;
    birthDate: string;
    birthPlace: string;
    nationality: string;
    birthCountry: string;
  };
  addresses: {
    personal: NormalizedAddress;
    parents: NormalizedAddress;
    reportSending: NormalizedAddress;
    billing: NormalizedAddress;
  };
  contacts: {
    personalPhones: string[];
    parentsPhones: string[];
    reportSendingEmails: string[];
    parentsEmails: string[];
    personalEmails: string[];
  };
  bac: {
    year: string;
    type: string;
    otherTypeDetail: string;
    spe1: string;
    spe2: string;
    abandonedSpe: string;
    note: string;
    merit: string;
    academy: string;
    school: string;
    schoolCode: string;
  };
  lastDiploma: {
    type: string;
    school: string;
    schoolCode: string;
  };
  parents: {
    father: { name: string; firstName: string; occupation: string };
    mother: { name: string; firstName: string; occupation: string };
  };
  authorizations: {
    globalRules: boolean | null;
    studentLifeCharter: boolean | null;
    personalImage: boolean | null;
  };
  isComplementTruncatedByApi: boolean;
}

const EMPTY_ADDRESS: NormalizedAddress = {
  title: "",
  name: "",
  streetAddressLine1: "",
  streetAddressLine2: "",
  streetAddressLine3: "",
  postalCodeCity: "",
  country: "",
};

const ADDRESS_BLOB_PATTERN = /\bTitre\b[\s\S]*Rue\s*\(ligne\s*1\)/i;
const CONTACT_BLOB_PATTERN =
  /^(?:Téléphone\s+(?:personnel|parents)|Email\s+(?:pour\s+l['’]envoi\s+des\s+bulletins|parents|personnel))\b/i;

/** Removes WebAurion PrimeFaces widget scripts and collapses whitespace. */
export function cleanWebAurionText(value?: string | null): string {
  if (typeof value !== "string") return "";
  return value
    .replace(/PrimeFaces\.cw\([\s\S]*?\);?/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Ensures a space separates a 5-digit French postal code and city name. */
export function formatPostalCodeCity(value?: string | null): string {
  const cleaned = cleanWebAurionText(value);
  if (!cleaned) return "";
  return cleaned.replace(/^(\d{5})([A-Za-zÀ-ÖØ-öø-ÿ])/, "$1 $2");
}

function emptyAddress(): NormalizedAddress {
  return { ...EMPTY_ADDRESS };
}

function cleanAddress(addr?: Partial<Address> | null): NormalizedAddress {
  if (!addr) return emptyAddress();
  return {
    title: cleanWebAurionText(addr.title),
    name: cleanWebAurionText(addr.name),
    streetAddressLine1: cleanWebAurionText(addr.streetAddressLine1),
    streetAddressLine2: cleanWebAurionText(addr.streetAddressLine2),
    streetAddressLine3: cleanWebAurionText(addr.streetAddressLine3),
    postalCodeCity: formatPostalCodeCity(addr.postalCodeCity),
    country: cleanWebAurionText(addr.country),
  };
}

function splitContactValues(value?: string | null): string[] {
  const cleaned = cleanWebAurionText(value);
  if (!cleaned) return [];
  return cleaned
    .split(/[;,]+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function parseAddressBlob(rawText: string): NormalizedAddress {
  const text = cleanWebAurionText(rawText);
  if (!text) return emptyAddress();

  const markers: Array<{ key: keyof NormalizedAddress; regex: RegExp }> = [
    { key: "title", regex: /^Titre\s*/i },
    { key: "name", regex: /Nom\s+(?:et\s+)?[Pp]rénom\s*/i },
    {
      key: "streetAddressLine1",
      regex: /Rue\s*\(ligne\s*1\)(?:\s*Adresse)?\s*/i,
    },
    {
      key: "streetAddressLine2",
      regex: /Rue\s*\(ligne\s*2\)(?:\s*Adresse)?\s*/i,
    },
    {
      key: "streetAddressLine3",
      regex: /Rue\s*\(ligne\s*3\)(?:\s*Adresse)?\s*/i,
    },
    { key: "postalCodeCity", regex: /Code\s+postal\s+ville\s*/i },
    { key: "country", regex: /\s+Pays\b\s*/i },
  ];

  const found: Array<{
    key: keyof NormalizedAddress;
    start: number;
    contentStart: number;
  }> = [];
  let cursor = 0;

  for (const marker of markers) {
    const slice = text.slice(cursor);
    const match = marker.regex.exec(slice);
    if (!match) continue;
    const start = cursor + match.index;
    const contentStart = start + match[0].length;
    found.push({ key: marker.key, start, contentStart });
    cursor = contentStart;
  }

  if (found.length === 0) return emptyAddress();

  const result = emptyAddress();
  for (let i = 0; i < found.length; i++) {
    const current = found[i];
    const nextStart = i + 1 < found.length ? found[i + 1].start : text.length;
    const extracted = text
      .slice(current.contentStart, nextStart)
      .replace(/\s+/g, " ")
      .trim();
    result[current.key] =
      current.key === "postalCodeCity"
        ? formatPostalCodeCity(extracted)
        : extracted;
  }

  return result;
}

function parseLabeledContactBlob(rawText: string, labelRegex: RegExp): string[] {
  const text = cleanWebAurionText(rawText);
  if (!text) return [];
  return text
    .split(labelRegex)
    .map((part) => part.replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

function flattenRawCells(raw: PersonalInformations): string[] {
  const cells: string[] = [
    raw.title ?? "",
    raw.name ?? "",
    raw.firstName ?? "",
    raw.middleNames ?? "",
    raw.sex ?? "",
    raw.birthDate ?? "",
    raw.birthPlace ?? "",
    raw.nationality ?? "",
  ];

  const addresses: Array<Partial<Address> | undefined> = [
    raw.personalAddress,
    raw.parentsAddress,
    raw.reportSendingAddress,
    raw.billingAddress,
  ];

  for (const addr of addresses) {
    if (!addr) continue;
    if (addr.title !== undefined) cells.push(addr.title);
    if (addr.name !== undefined) cells.push(addr.name);
    if (addr.streetAddressLine1 !== undefined) cells.push(addr.streetAddressLine1);
    if (addr.streetAddressLine2 !== undefined) cells.push(addr.streetAddressLine2);
    if (addr.streetAddressLine3 !== undefined) cells.push(addr.streetAddressLine3);
    if (addr.postalCodeCity !== undefined) cells.push(addr.postalCodeCity);
    if (addr.country !== undefined) cells.push(addr.country);
  }

  cells.push(
    raw.personalPhone ?? "",
    raw.parentsPhone ?? "",
    raw.reportSendingEmail ?? "",
    raw.parentsEmail ?? "",
    raw.personalEmail ?? "",
    raw.lastCertificate ?? ""
  );

  if (raw.bac) {
    cells.push(
      raw.bac.academy ?? "",
      raw.bac.year ?? "",
      raw.bac.type ?? "",
      raw.bac.note ?? "",
      raw.bac.merit ?? "",
      raw.bac.school ?? "",
      raw.bac.schoolCode ?? ""
    );
  }

  if (raw.father) {
    cells.push(
      raw.father.name ?? "",
      raw.father.firstName ?? "",
      raw.father.occupation ?? ""
    );
  }

  if (raw.mother) {
    cells.push(
      raw.mother.name ?? "",
      raw.mother.firstName ?? "",
      raw.mother.occupation ?? ""
    );
  }

  return cells;
}

function resolveContactList(
  arr: string[] | undefined,
  fallbackRaw: string | undefined
): string[] {
  if (Array.isArray(arr) && arr.length > 0) {
    const cleaned = arr.map((v) => cleanWebAurionText(v)).filter(Boolean);
    if (cleaned.length > 0) return cleaned;
  }
  return splitContactValues(fallbackRaw);
}

/**
 * Normalizes both clean Swagger responses (e.g. demo mode / fixed APIs) and
 * offset-shifted live WebAurion scraper payloads into structured profile tabs.
 */
export function normalizePersonalInformations(
  raw: PersonalInformations
): NormalizedPersonalInfo {
  const flatCells = flattenRawCells(raw);

  const isShifted = flatCells.some((cell) => {
    if (typeof cell !== "string" || !cell.trim()) return false;
    const cleaned = cleanWebAurionText(cell);
    return (
      cell.includes("PrimeFaces.cw(") ||
      ADDRESS_BLOB_PATTERN.test(cleaned) ||
      CONTACT_BLOB_PATTERN.test(cleaned)
    );
  });

  if (!isShifted) {
    return {
      identity: {
        title: cleanWebAurionText(raw.title),
        name: cleanWebAurionText(raw.name),
        firstName: cleanWebAurionText(raw.firstName),
        middleNames: cleanWebAurionText(raw.middleNames),
        sex: cleanWebAurionText(raw.sex),
        birthDate: cleanWebAurionText(raw.birthDate),
        birthPlace: formatPostalCodeCity(raw.birthPlace),
        nationality: cleanWebAurionText(raw.nationality),
        birthCountry: cleanWebAurionText(raw.birthCountry),
      },
      addresses: {
        personal: cleanAddress(raw.personalAddress),
        parents: cleanAddress(raw.parentsAddress),
        reportSending: cleanAddress(raw.reportSendingAddress),
        billing: cleanAddress(raw.billingAddress),
      },
      contacts: {
        personalPhones: resolveContactList(raw.personalPhones, raw.personalPhone),
        parentsPhones: resolveContactList(raw.parentsPhones, raw.parentsPhone),
        reportSendingEmails: resolveContactList(
          raw.reportSendingEmails,
          raw.reportSendingEmail
        ),
        parentsEmails: resolveContactList(raw.parentsEmails, raw.parentsEmail),
        personalEmails: resolveContactList(raw.personalEmails, raw.personalEmail),
      },
      bac: {
        year: cleanWebAurionText(raw.bac?.year),
        type: cleanWebAurionText(raw.bac?.type),
        otherTypeDetail: cleanWebAurionText(raw.bac?.otherTypeDetail),
        spe1: cleanWebAurionText(raw.bac?.spe1),
        spe2: cleanWebAurionText(raw.bac?.spe2),
        abandonedSpe: cleanWebAurionText(raw.bac?.abandonedSpe),
        note: cleanWebAurionText(raw.bac?.note),
        merit: cleanWebAurionText(raw.bac?.merit),
        academy: cleanWebAurionText(raw.bac?.academy),
        school: cleanWebAurionText(raw.bac?.school),
        schoolCode: cleanWebAurionText(raw.bac?.schoolCode),
      },
      lastDiploma: {
        type:
          cleanWebAurionText(raw.lastDiploma?.type) ||
          cleanWebAurionText(raw.lastCertificate),
        school: cleanWebAurionText(raw.lastDiploma?.school),
        schoolCode: cleanWebAurionText(raw.lastDiploma?.schoolCode),
      },
      parents: {
        father: {
          name: cleanWebAurionText(raw.father?.name),
          firstName: cleanWebAurionText(raw.father?.firstName),
          occupation: cleanWebAurionText(raw.father?.occupation),
        },
        mother: {
          name: cleanWebAurionText(raw.mother?.name),
          firstName: cleanWebAurionText(raw.mother?.firstName),
          occupation: cleanWebAurionText(raw.mother?.occupation),
        },
      },
      authorizations: {
        globalRules:
          typeof raw.haveAcknowledgeGlobalRules === "boolean"
            ? raw.haveAcknowledgeGlobalRules
            : null,
        studentLifeCharter:
          typeof raw.haveAcknowledgeStudentLifeCharter === "boolean"
            ? raw.haveAcknowledgeStudentLifeCharter
            : null,
        personalImage:
          typeof raw.canIsenUsePersonalImage === "boolean"
            ? raw.canIsenUsePersonalImage
            : null,
      },
      isComplementTruncatedByApi: false,
    };
  }

  // Extract birthCountry from the cell immediately after nationality (personalAddress.title)
  const rawAfterNationality = cleanWebAurionText(raw.personalAddress?.title);
  const birthCountry =
    rawAfterNationality &&
    !ADDRESS_BLOB_PATTERN.test(rawAfterNationality) &&
    !CONTACT_BLOB_PATTERN.test(rawAfterNationality)
      ? rawAfterNationality
      : "";

  // Locate the 4 composite address blobs in order
  const addressBlobs: NormalizedAddress[] = [];
  let lastStructuralIdx = 7;

  for (let i = 0; i < flatCells.length; i++) {
    const cleaned = cleanWebAurionText(flatCells[i]);
    if (ADDRESS_BLOB_PATTERN.test(cleaned)) {
      addressBlobs.push(parseAddressBlob(flatCells[i]));
      lastStructuralIdx = Math.max(lastStructuralIdx, i);
    }
  }

  // Locate each labeled contact blob dynamically
  let personalPhones: string[] = [];
  let parentsPhones: string[] = [];
  let reportSendingEmails: string[] = [];
  let parentsEmails: string[] = [];
  let personalEmails: string[] = [];
  let lastContactBlobIdx = -1;
  let lastContactValues: string[] = [];

  for (let i = 0; i < flatCells.length; i++) {
    const cleaned = cleanWebAurionText(flatCells[i]);
    if (!cleaned) continue;

    if (/^Téléphone\s+personnel\b/i.test(cleaned)) {
      personalPhones = parseLabeledContactBlob(
        cleaned,
        /Téléphone\s+personnel\s*/gi
      );
      lastContactBlobIdx = i;
      lastContactValues = personalPhones;
    } else if (/^Téléphone\s+parents\b/i.test(cleaned)) {
      parentsPhones = parseLabeledContactBlob(
        cleaned,
        /Téléphone\s+parents\s*/gi
      );
      lastContactBlobIdx = i;
      lastContactValues = parentsPhones;
    } else if (/^Email\s+pour\s+l['’]envoi\s+des\s+bulletins\b/i.test(cleaned)) {
      reportSendingEmails = parseLabeledContactBlob(
        cleaned,
        /Email\s+pour\s+l['’]envoi\s+des\s+bulletins\s*/gi
      );
      lastContactBlobIdx = i;
      lastContactValues = reportSendingEmails;
    } else if (/^Email\s+parents\b/i.test(cleaned)) {
      parentsEmails = parseLabeledContactBlob(cleaned, /Email\s+parents\s*/gi);
      lastContactBlobIdx = i;
      lastContactValues = parentsEmails;
    } else if (/^Email\s+personnel\b/i.test(cleaned)) {
      personalEmails = parseLabeledContactBlob(
        cleaned,
        /Email\s+personnel\s*/gi
      );
      lastContactBlobIdx = i;
      lastContactValues = personalEmails;
    }
  }

  // Remaining cells after the last contact blob represent Complément fields in order
  let remStart =
    lastContactBlobIdx >= 0 ? lastContactBlobIdx + 1 : lastStructuralIdx + 1;
  const duplicateSet = new Set(lastContactValues.map((v) => v.toLowerCase()));
  while (
    remStart < flatCells.length &&
    duplicateSet.has(cleanWebAurionText(flatCells[remStart]).toLowerCase())
  ) {
    remStart += 1;
  }

  const rem = flatCells
    .slice(remStart)
    .map((cell) => cleanWebAurionText(cell));

  const isComplementTruncatedByApi = rem.length < 11;

  return {
    identity: {
      title: cleanWebAurionText(raw.title),
      name: cleanWebAurionText(raw.name),
      firstName: cleanWebAurionText(raw.firstName),
      middleNames: cleanWebAurionText(raw.middleNames),
      sex: cleanWebAurionText(raw.sex),
      birthDate: cleanWebAurionText(raw.birthDate),
      birthPlace: formatPostalCodeCity(raw.birthPlace),
      nationality: cleanWebAurionText(raw.nationality),
      birthCountry,
    },
    addresses: {
      personal: addressBlobs[0] ?? emptyAddress(),
      parents: addressBlobs[1] ?? emptyAddress(),
      reportSending: addressBlobs[2] ?? emptyAddress(),
      billing: addressBlobs[3] ?? emptyAddress(),
    },
    contacts: {
      personalPhones,
      parentsPhones,
      reportSendingEmails,
      parentsEmails,
      personalEmails,
    },
    bac: {
      year: rem[0] ?? "",
      type: rem[1] ?? "",
      otherTypeDetail: rem[2] ?? "",
      spe1: rem[3] ?? "",
      spe2: rem[4] ?? "",
      abandonedSpe: rem[5] ?? "",
      note: rem[6] ?? "",
      merit: rem[7] ?? "",
      academy: rem[8] ?? "",
      school: rem[9] ?? "",
      schoolCode: rem[10] ?? "",
    },
    lastDiploma: {
      type: rem[11] ?? "",
      school: rem[12] ?? "",
      schoolCode: rem[13] ?? "",
    },
    parents: {
      father: {
        name: rem[14] ?? "",
        firstName: rem[15] ?? "",
        occupation: rem[16] ?? "",
      },
      mother: {
        name: rem[17] ?? "",
        firstName: rem[18] ?? "",
        occupation: rem[19] ?? "",
      },
    },
    authorizations: {
      globalRules: isComplementTruncatedByApi
        ? null
        : Boolean(raw.haveAcknowledgeGlobalRules),
      studentLifeCharter: isComplementTruncatedByApi
        ? null
        : Boolean(raw.haveAcknowledgeStudentLifeCharter),
      personalImage: isComplementTruncatedByApi
        ? null
        : Boolean(raw.canIsenUsePersonalImage),
    },
    isComplementTruncatedByApi,
  };
}
