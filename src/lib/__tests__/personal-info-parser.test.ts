import { describe, expect, it } from "vitest";
import { DEMO_PERSONAL_INFORMATIONS } from "../demo-data";
import {
  cleanWebAurionText,
  formatPostalCodeCity,
  normalizePersonalInformations,
} from "../personal-info-parser";
import type { PersonalInformations } from "@/types/isen";

const LIVE_SHIFTED_PAYLOAD = {
  title: "Monsieur",
  name: "DUPONT",
  firstName: "Alex",
  middleNames: "Louis",
  sex: "Masculin",
  birthDate: "15/03/2005",
  birthPlace: "97400SAINT-DENIS",
  nationality: "Française - FR",
  personalAddress: {
    title: "FRANCE",
    name: 'Titre Monsieur Nom et prénom DUPONT  AlexRue (ligne 1) 12 Avenue des Lilas Rue (ligne 2) Résidence Horizon, BAT 2Rue (ligne 3) -Code postal ville 83100TOULON EST Pays FRANCE PrimeFaces.cw("DataGrid","widget_form_tabPanelPrincipalFormulaireSupport_j_id60_z",{id:"form:tabPanelPrincipalFormulaireSupport:j_id60_z"});',
    streetAddressLine1: "Monsieur",
    streetAddressLine2: "DUPONT  Alex",
    streetAddressLine3: "12 Avenue des Lilas",
    postalCodeCity: "Résidence Horizon, BAT 2",
    country: "-",
  },
  parentsAddress: {
    title: "83100TOULON EST",
    name: "FRANCE",
    streetAddressLine1:
      'Titre Monsieur et Madame Nom Prénom DUPONTRue (ligne 1) 12 Avenue des Lilas Rue (ligne 2) Résidence Horizon, BAT 2Rue (ligne 3) -Code postal ville 83100TOULON EST Pays  FRANCE PrimeFaces.cw("DataGrid","widget_form_tabPanelPrincipalFormulaireSupport_j_id111_z",{id:"form:tabPanelPrincipalFormulaireSupport:j_id111_z"});',
    streetAddressLine2: "Monsieur et Madame",
    streetAddressLine3: "DUPONT",
    postalCodeCity: "12 Avenue des Lilas",
    country: "Résidence Horizon, BAT 2",
  },
  reportSendingAddress: {
    title: "-",
    name: "83100TOULON EST",
    streetAddressLine1: "FRANCE",
    streetAddressLine2:
      'Titre Monsieur Nom et prénom DUPONT  MarcRue (ligne 1) Adresse 12 Avenue des Lilas Rue (ligne 2) Adresse Résidence Horizon, BAT 2Rue (ligne 3) Adresse -Code postal ville 83100TOULON EST Pays FRANCE PrimeFaces.cw("DataGrid","widget_form_tabPanelPrincipalFormulaireSupport_j_id167_z",{id:"form:tabPanelPrincipalFormulaireSupport:j_id167_z"});',
    streetAddressLine3: "Monsieur",
    postalCodeCity: "DUPONT  Marc",
    country: "12 Avenue des Lilas",
  },
  billingAddress: {
    title: "Résidence Horizon, BAT 2",
    name: "-",
    streetAddressLine1: "83100TOULON EST",
    streetAddressLine2: "FRANCE",
    postalCodeCity:
      'Titre Monsieur Nom et prénom DUPONT MarcRue (ligne 1) Adresse 12 Avenue des Lilas Rue (ligne 2) Adresse Résidence Horizon, BAT 2Code postal ville 83100TOULON EST Pays FRANCE PrimeFaces.cw("DataGrid","widget_form_tabPanelPrincipalFormulaireSupport_j_id219_z",{id:"form:tabPanelPrincipalFormulaireSupport:j_id219_z"});',
    country: "Monsieur",
  },
  personalPhone: "DUPONT Marc",
  parentsPhone: "12 Avenue des Lilas",
  reportSendingEmail: "Résidence Horizon, BAT 2",
  parentsEmail: "83100TOULON EST",
  personalEmail: "FRANCE",
  lastCertificate:
    'Téléphone personnel 0700000001PrimeFaces.cw("DataGrid","widget_form_tabPanelPrincipalFormulaireSupport_j_id267_z",{id:"form:tabPanelPrincipalFormulaireSupport:j_id267_z"});',
  bac: {
    academy: "0700000001",
    year: 'Téléphone parents 0600000001Téléphone parents 0600000002PrimeFaces.cw("DataGrid","widget_form_tabPanelPrincipalFormulaireSupport_j_id288_z",{id:"form:tabPanelPrincipalFormulaireSupport:j_id288_z"});',
    type: "0600000001",
    note: "0600000002",
    merit:
      'Email pour l\'envoi des bulletins alex.dupont@example.frPrimeFaces.cw("DataGrid","widget_form_tabPanelPrincipalFormulaireSupport_j_id313_z",{id:"form:tabPanelPrincipalFormulaireSupport:j_id313_z"});',
    school: "alex.dupont@example.fr",
    schoolCode:
      'Email parents marc.dupont@example.frEmail parents claire.dupont@example.frPrimeFaces.cw("DataGrid","widget_form_tabPanelPrincipalFormulaireSupport_j_id333_z",{id:"form:tabPanelPrincipalFormulaireSupport:j_id333_z"});',
  },
  father: {
    name: "marc.dupont@example.fr",
    firstName: "claire.dupont@example.fr",
    occupation:
      'Email personnel alex.dupont@example.frPrimeFaces.cw("DataGrid","widget_form_tabPanelPrincipalFormulaireSupport_j_id359_z",{id:"form:tabPanelPrincipalFormulaireSupport:j_id359_z"});',
  },
  mother: {
    name: "alex.dupont@example.fr",
    firstName: "2023",
    occupation: "Général",
  },
  haveAcknowledgeGlobalRules: false,
  haveAcknowledgeStudentLifeCharter: false,
  canIsenUsePersonalImage: false,
} as PersonalInformations;

describe("personal-info-parser", () => {
  it("cleans PrimeFaces scripts and separates French postal codes from city names", () => {
    expect(
      cleanWebAurionText(
        'Test PrimeFaces.cw("DataGrid","widget",{id:"1"});  value '
      )
    ).toBe("Test value");
    expect(formatPostalCodeCity("97400SAINT-DENIS")).toBe("97400 SAINT-DENIS");
    expect(formatPostalCodeCity("83100TOULON EST")).toBe("83100 TOULON EST");
    expect(formatPostalCodeCity("83000 Toulon")).toBe("83000 Toulon");
  });

  it("unscrambles shifted WebAurion API payloads into structured sections", () => {
    const normalized = normalizePersonalInformations(LIVE_SHIFTED_PAYLOAD);

    expect(normalized.identity).toEqual({
      title: "Monsieur",
      name: "DUPONT",
      firstName: "Alex",
      middleNames: "Louis",
      sex: "Masculin",
      birthDate: "15/03/2005",
      birthPlace: "97400 SAINT-DENIS",
      nationality: "Française - FR",
      birthCountry: "FRANCE",
    });

    expect(normalized.addresses.personal).toEqual({
      title: "Monsieur",
      name: "DUPONT Alex",
      streetAddressLine1: "12 Avenue des Lilas",
      streetAddressLine2: "Résidence Horizon, BAT 2",
      streetAddressLine3: "-",
      postalCodeCity: "83100 TOULON EST",
      country: "FRANCE",
    });

    expect(normalized.addresses.parents).toEqual({
      title: "Monsieur et Madame",
      name: "DUPONT",
      streetAddressLine1: "12 Avenue des Lilas",
      streetAddressLine2: "Résidence Horizon, BAT 2",
      streetAddressLine3: "-",
      postalCodeCity: "83100 TOULON EST",
      country: "FRANCE",
    });

    expect(normalized.addresses.reportSending).toEqual({
      title: "Monsieur",
      name: "DUPONT Marc",
      streetAddressLine1: "12 Avenue des Lilas",
      streetAddressLine2: "Résidence Horizon, BAT 2",
      streetAddressLine3: "-",
      postalCodeCity: "83100 TOULON EST",
      country: "FRANCE",
    });

    expect(normalized.addresses.billing).toEqual({
      title: "Monsieur",
      name: "DUPONT Marc",
      streetAddressLine1: "12 Avenue des Lilas",
      streetAddressLine2: "Résidence Horizon, BAT 2",
      streetAddressLine3: "",
      postalCodeCity: "83100 TOULON EST",
      country: "FRANCE",
    });

    expect(normalized.contacts).toEqual({
      personalPhones: ["0700000001"],
      parentsPhones: ["0600000001", "0600000002"],
      reportSendingEmails: ["alex.dupont@example.fr"],
      parentsEmails: ["marc.dupont@example.fr", "claire.dupont@example.fr"],
      personalEmails: ["alex.dupont@example.fr"],
    });

    expect(normalized.bac.year).toBe("2023");
    expect(normalized.bac.type).toBe("Général");
    expect(normalized.parents.father).toEqual({
      name: "",
      firstName: "",
      occupation: "",
    });
    expect(normalized.isComplementTruncatedByApi).toBe(true);
    expect(normalized.authorizations).toEqual({
      globalRules: null,
      studentLifeCharter: null,
      personalImage: null,
    });
  });

  it("preserves clean unshifted payloads such as DEMO_PERSONAL_INFORMATIONS", () => {
    const normalized = normalizePersonalInformations(DEMO_PERSONAL_INFORMATIONS);

    expect(normalized.isComplementTruncatedByApi).toBe(false);
    expect(normalized.identity.firstName).toBe("Lucas");
    expect(normalized.identity.name).toBe("Martin");
    expect(normalized.identity.birthPlace).toBe("Toulon");
    expect(normalized.contacts.personalPhones).toEqual(["06 12 34 56 78"]);
    expect(normalized.contacts.parentsEmails).toEqual([
      "parents.martin@example.fr",
    ]);
    expect(normalized.contacts.personalEmails).toEqual([
      "lucas.martin@isen.yncrea.fr",
    ]);
    expect(normalized.addresses.personal.postalCodeCity).toBe("83000 Toulon");
    expect(normalized.bac.school).toBe("Lycée Dumont d'Urville");
    expect(normalized.bac.note).toBe("16.80");
    expect(normalized.parents.father.occupation).toBe("Ingénieur systèmes");
    expect(normalized.authorizations).toEqual({
      globalRules: true,
      studentLifeCharter: true,
      personalImage: true,
    });
  });

  it("maps all enriched Rust API_ISEN fields cleanly without truncation", () => {
    const rustPayload: PersonalInformations = {
      ...DEMO_PERSONAL_INFORMATIONS,
      birthCountry: "FRANCE",
      personalPhones: ["0701020304"],
      parentsPhones: ["0601020304", "0605060708"],
      reportSendingEmails: ["student@example.fr"],
      parentsEmails: ["parent1@example.fr", "parent2@example.fr"],
      personalEmails: ["student@example.fr"],
      lastDiploma: {
        type: "Baccalauréat",
        school: "Lycée Beaussier",
        schoolCode: "0830050D",
      },
      bac: {
        ...DEMO_PERSONAL_INFORMATIONS.bac,
        otherTypeDetail: "-",
        spe1: "Spécialité mathématiques",
        spe2: "Numérique et sciences informatiques",
        abandonedSpe: "Physique - Chimie",
      },
      haveAcknowledgeGlobalRules: null,
      haveAcknowledgeStudentLifeCharter: null,
      canIsenUsePersonalImage: true,
    };

    const normalized = normalizePersonalInformations(rustPayload);

    expect(normalized.isComplementTruncatedByApi).toBe(false);
    expect(normalized.identity.birthCountry).toBe("FRANCE");
    expect(normalized.contacts.parentsPhones).toEqual([
      "0601020304",
      "0605060708",
    ]);
    expect(normalized.contacts.parentsEmails).toEqual([
      "parent1@example.fr",
      "parent2@example.fr",
    ]);
    expect(normalized.bac.spe1).toBe("Spécialité mathématiques");
    expect(normalized.bac.spe2).toBe("Numérique et sciences informatiques");
    expect(normalized.bac.abandonedSpe).toBe("Physique - Chimie");
    expect(normalized.lastDiploma).toEqual({
      type: "Baccalauréat",
      school: "Lycée Beaussier",
      schoolCode: "0830050D",
    });
    expect(normalized.authorizations).toEqual({
      globalRules: null,
      studentLifeCharter: null,
      personalImage: true,
    });
  });
});
