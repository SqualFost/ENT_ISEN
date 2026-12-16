// API_ISEN / WebAurion v1 models

export interface HTTPError {
  error: string;
}

export interface LoginRequest {
  username: string;
  password: string;
}

export interface ScheduleEvent {
  id: string;
  title: string;
  start: string;
  end: string;
  allDay: boolean;
  editable: boolean;
  className: string;
}

export interface ScheduleEventDetails {
  id: string;
  start: string;
  end: string;
  status: string;
  subject: string;
  type: string;
  description: string;
  isPaper: boolean | null;
  rooms: string[];
  teachers: string[];
  students: string[];
  groups: string[];
  courseName: string;
  module: string;
}

export interface Notation {
  date: string;
  code: string;
  name: string;
  note: string;
  absenceReason: string;
  comments: string;
  teachers: string[];
}

export interface ClassNotation {
  code: string;
  name: string;
  date?: string;
  note?: string;
  notePersonal?: string;
  absenceReason?: string;
  comments?: string;
  teachers?: string[];
  presence?: string;
  min?: string | number;
  average?: string | number;
  avg?: string | number;
  max?: string | number;
  noteMin?: string | number;
  noteAverage?: string | number;
  noteMax?: string | number;
  classMin?: string | number;
  classAverage?: string | number;
  classMax?: string | number;
}

export interface Absence {
  date: string;
  reason: string;
  duration: string;
  hours: string;
  course: string;
  teachers: string[];
  subject: string;
}

export interface Address {
  title: string;
  name: string;
  streetAddressLine1: string;
  streetAddressLine2: string;
  streetAddressLine3: string;
  postalCodeCity: string;
  country: string;
}

export interface BacType {
  academy: string;
  year: string;
  type: string;
  otherTypeDetail?: string;
  spe1?: string;
  spe2?: string;
  abandonedSpe?: string;
  note: string;
  merit: string;
  school: string;
  schoolCode: string;
}

export interface LastDiploma {
  type: string;
  school: string;
  schoolCode: string;
}

export interface Parent {
  name: string;
  firstName: string;
  occupation: string;
}

export interface PersonalInformations {
  title: string;
  name: string;
  firstName: string;
  middleNames: string;
  sex: string;
  birthDate: string;
  birthPlace: string;
  nationality: string;
  birthCountry?: string;
  personalAddress: Address;
  parentsAddress: Address;
  reportSendingAddress: Address;
  billingAddress: Address;
  personalPhone: string;
  parentsPhone: string;
  reportSendingEmail: string;
  parentsEmail: string;
  personalEmail: string;
  personalPhones?: string[];
  parentsPhones?: string[];
  reportSendingEmails?: string[];
  parentsEmails?: string[];
  personalEmails?: string[];
  lastCertificate: string;
  lastDiploma?: LastDiploma;
  bac: BacType;
  father: Parent;
  mother: Parent;
  haveAcknowledgeGlobalRules: boolean | null;
  haveAcknowledgeStudentLifeCharter: boolean | null;
  canIsenUsePersonalImage: boolean | null;
  /** Optional profile photo data URI (data:image/...;base64,...) returned by API_ISEN */
  photo?: string | null;
}

// structures_notes types (from Tony83400/CalculNotesIsen)

export interface EvaluationConfig {
  name: string;
  code: string;
  coeff: number;
}

export interface MatiereConfig {
  name: string;
  coeff_matiere: number;
  code_rattrapage?: string;
  evaluations: EvaluationConfig[];
}

export interface UeConfig {
  ue: string;
  ects: number;
  matieres: MatiereConfig[];
}

export interface CurriculumCatalog {
  annee: Record<string, Record<string, Record<string, string>>>;
}

// Client & Cache types

export type IsenApiErrorCode =
  | "UNAUTHORIZED"
  | "SESSION_EXPIRED"
  | "TIMEOUT"
  | "BAD_REQUEST"
  | "NETWORK";

export interface CacheEntry<T> {
  data: T;
  updatedAt: number;
  expiresAt: number;
}
