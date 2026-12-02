// Swagger v0.0.6 models for https://api-ent.isenengineering.fr/v1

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
  isPaper: boolean;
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

export interface ClassNotation extends Notation {
  min?: string | number;
  average?: string | number;
  avg?: string | number;
  max?: string | number;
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
  note: string;
  merit: string;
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
  personalAddress: Address;
  parentsAddress: Address;
  reportSendingAddress: Address;
  billingAddress: Address;
  personalPhone: string;
  parentsPhone: string;
  reportSendingEmail: string;
  parentsEmail: string;
  personalEmail: string;
  lastCertificate: string;
  bac: BacType;
  father: Parent;
  mother: Parent;
  haveAcknowledgeGlobalRules: boolean;
  haveAcknowledgeStudentLifeCharter: boolean;
  canIsenUsePersonalImage: boolean;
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
