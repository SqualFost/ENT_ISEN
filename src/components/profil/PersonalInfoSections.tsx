"use client";

import React from "react";
import { Info, Monitor, Moon, RefreshCw, Sun } from "lucide-react";
import { useShellActions } from "@/components/layout/AppShell";
import { useTheme, type Theme } from "@/context/ThemeContext";
import type {
  NormalizedAddress,
  NormalizedPersonalInfo,
} from "@/lib/personal-info-parser";

function BooleanBadge({
  value,
  trueLabel = "Oui",
  falseLabel = "Non",
}: {
  value: boolean | null;
  trueLabel?: string;
  falseLabel?: string;
}) {
  if (value === null) {
    return (
      <span className="inline-flex items-center rounded-full bg-[var(--bg-fill)] px-2.5 py-0.5 text-xs font-medium text-[var(--text-secondary)]">
        Non transmis
      </span>
    );
  }
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${
        value
          ? "bg-[var(--status-success-soft)] text-[var(--status-success)]"
          : "bg-[var(--status-danger-soft)] text-[var(--tint-text)]"
      }`}
    >
      {value ? trueLabel : falseLabel}
    </span>
  );
}

function KeyValueRow({
  label,
  value,
  mono = false,
  isFirst = false,
}: {
  label: string;
  value?: string | null;
  mono?: boolean;
  isFirst?: boolean;
}) {
  const display = value && value.trim() ? value.trim() : "—";
  return (
    <div
      className={`flex flex-col gap-0.5 px-4 py-3 text-sm sm:flex-row sm:items-baseline sm:justify-between sm:gap-4 ${
        isFirst ? "" : "border-t border-[var(--border-subtle)]/70"
      }`}
    >
      <dt className="shrink-0 text-[0.8125rem] text-[var(--text-secondary)] sm:w-[210px] sm:text-sm">
        {label}
      </dt>
      <dd
        className={`font-medium text-[var(--text-primary)] [overflow-wrap:anywhere] sm:text-right ${
          mono ? "tabular-nums" : ""
        }`}
      >
        {display}
      </dd>
    </div>
  );
}

function MultiValueRow({
  label,
  values,
  mono = false,
  isFirst = false,
}: {
  label: string;
  values: string[];
  mono?: boolean;
  isFirst?: boolean;
}) {
  const cleanValues = values.map((v) => v.trim()).filter(Boolean);
  return (
    <div
      className={`flex flex-col gap-0.5 px-4 py-3 text-sm sm:flex-row sm:items-start sm:justify-between sm:gap-4 ${
        isFirst ? "" : "border-t border-[var(--border-subtle)]/70"
      }`}
    >
      <dt className="shrink-0 text-[0.8125rem] text-[var(--text-secondary)] sm:w-[210px] sm:text-sm">
        {label}
      </dt>
      <dd
        className={`space-y-0.5 font-medium text-[var(--text-primary)] [overflow-wrap:anywhere] sm:text-right ${
          mono ? "tabular-nums" : ""
        }`}
      >
        {cleanValues.length > 0 ? (
          cleanValues.map((val, idx) => <div key={`${val}-${idx}`}>{val}</div>)
        ) : (
          <span className="text-[var(--text-tertiary)]">—</span>
        )}
      </dd>
    </div>
  );
}

function AddressListCard({
  title,
  address,
}: {
  title: string;
  address: NormalizedAddress;
}) {
  return (
    <div className="overflow-hidden rounded-[12px] bg-[var(--bg-surface)] md:border md:border-[var(--border-desktop)]">
      <div className="border-b border-[var(--border-subtle)]/70 px-4 py-2.5 text-[0.8125rem] font-semibold text-[var(--text-secondary)] md:bg-[var(--bg-elevated)]">
        {title}
      </div>
      <dl>
        <KeyValueRow label="Titre" value={address.title} isFirst />
        <KeyValueRow label="Nom et prénom" value={address.name} />
        <KeyValueRow label="Rue (ligne 1)" value={address.streetAddressLine1} />
        <KeyValueRow label="Rue (ligne 2)" value={address.streetAddressLine2} />
        {address.streetAddressLine3 && (
          <KeyValueRow
            label="Rue (ligne 3)"
            value={address.streetAddressLine3}
          />
        )}
        <KeyValueRow
          label="Code postal ville"
          value={address.postalCodeCity}
          mono
        />
        <KeyValueRow label="Pays" value={address.country} />
      </dl>
    </div>
  );
}

export function GeneralInfoCards({
  normalized,
}: {
  normalized: NormalizedPersonalInfo;
}) {
  return (
    <div className="space-y-4">
      <div className="overflow-hidden rounded-[12px] bg-[var(--bg-surface)] md:border md:border-[var(--border-desktop)]">
        <div className="border-b border-[var(--border-subtle)]/70 px-4 py-2.5 text-[0.8125rem] font-semibold text-[var(--text-secondary)] md:bg-[var(--bg-elevated)]">
          Identité
        </div>
        <dl>
          <KeyValueRow
            label="Titre"
            value={normalized.identity.title}
            isFirst
          />
          <KeyValueRow label="Nom" value={normalized.identity.name} />
          <KeyValueRow label="Prénom" value={normalized.identity.firstName} />
          <KeyValueRow
            label="Autres prénoms"
            value={normalized.identity.middleNames}
          />
          <KeyValueRow label="Sexe" value={normalized.identity.sex} />
          <KeyValueRow
            label="Date de naissance"
            value={normalized.identity.birthDate}
            mono
          />
          <KeyValueRow
            label="Code postal ville naissance"
            value={normalized.identity.birthPlace}
            mono
          />
          <KeyValueRow
            label="Nationalité"
            value={normalized.identity.nationality}
          />
          {normalized.identity.birthCountry && (
            <KeyValueRow
              label="Pays de naissance"
              value={normalized.identity.birthCountry}
            />
          )}
        </dl>
      </div>

      <div className="overflow-hidden rounded-[12px] bg-[var(--bg-surface)] md:border md:border-[var(--border-desktop)]">
        <div className="border-b border-[var(--border-subtle)]/70 px-4 py-2.5 text-[0.8125rem] font-semibold text-[var(--text-secondary)] md:bg-[var(--bg-elevated)]">
          Coordonnées
        </div>
        <dl>
          <MultiValueRow
            label="Téléphone personnel"
            values={normalized.contacts.personalPhones}
            mono
            isFirst
          />
          <MultiValueRow
            label="Téléphone parents"
            values={normalized.contacts.parentsPhones}
            mono
          />
          <MultiValueRow
            label="Email pour les bulletins"
            values={normalized.contacts.reportSendingEmails}
          />
          <MultiValueRow
            label="Email parents"
            values={normalized.contacts.parentsEmails}
          />
          <MultiValueRow
            label="Email personnel"
            values={normalized.contacts.personalEmails}
          />
        </dl>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <AddressListCard
          title="Adresse personnelle"
          address={normalized.addresses.personal}
        />
        <AddressListCard
          title="Adresse parents"
          address={normalized.addresses.parents}
        />
        <AddressListCard
          title="Adresse d'envoi du bulletin"
          address={normalized.addresses.reportSending}
        />
        <AddressListCard
          title="Adresse de facturation"
          address={normalized.addresses.billing}
        />
      </div>
    </div>
  );
}

export function ComplementInfoCards({
  normalized,
}: {
  normalized: NormalizedPersonalInfo;
}) {
  return (
    <div className="space-y-4">
      {normalized.isComplementTruncatedByApi && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-[12px] bg-[var(--isen-sky-soft)] px-4 py-3 text-[0.8125rem] text-[var(--text-primary)]"
        >
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[var(--isen-sky)]" />
          <span>
            L&apos;API WebAurion ne transmet actuellement qu&apos;une partie des
            champs de l&apos;onglet Complément. Seuls les champs reçus sont
            affichés.
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="overflow-hidden rounded-[12px] bg-[var(--bg-surface)] md:border md:border-[var(--border-desktop)]">
          <div className="border-b border-[var(--border-subtle)]/70 px-4 py-2.5 text-[0.8125rem] font-semibold text-[var(--text-secondary)] md:bg-[var(--bg-elevated)]">
            Baccalauréat
          </div>
          <dl>
            <KeyValueRow
              label="Année d'obtention"
              value={normalized.bac.year}
              mono
              isFirst
            />
            <KeyValueRow label="Série du BAC" value={normalized.bac.type} />
            {normalized.bac.otherTypeDetail && (
              <KeyValueRow
                label="Détail autre série"
                value={normalized.bac.otherTypeDetail}
              />
            )}
            {normalized.bac.spe1 && (
              <KeyValueRow label="Spécialité 1" value={normalized.bac.spe1} />
            )}
            {normalized.bac.spe2 && (
              <KeyValueRow label="Spécialité 2" value={normalized.bac.spe2} />
            )}
            {normalized.bac.abandonedSpe && (
              <KeyValueRow
                label="Spécialité abandonnée"
                value={normalized.bac.abandonedSpe}
              />
            )}
            {normalized.bac.note && (
              <KeyValueRow
                label="Moyenne du BAC"
                value={normalized.bac.note}
                mono
              />
            )}
            {normalized.bac.merit && (
              <KeyValueRow label="Mention" value={normalized.bac.merit} />
            )}
            {normalized.bac.academy && (
              <KeyValueRow label="Académie" value={normalized.bac.academy} />
            )}
            {normalized.bac.school && (
              <KeyValueRow
                label="Établissement"
                value={normalized.bac.school}
              />
            )}
            {normalized.bac.schoolCode && (
              <KeyValueRow
                label="Code établissement"
                value={normalized.bac.schoolCode}
                mono
              />
            )}
          </dl>
        </div>

        <div className="overflow-hidden rounded-[12px] bg-[var(--bg-surface)] md:border md:border-[var(--border-desktop)]">
          <div className="border-b border-[var(--border-subtle)]/70 px-4 py-2.5 text-[0.8125rem] font-semibold text-[var(--text-secondary)] md:bg-[var(--bg-elevated)]">
            Dernier diplôme obtenu
          </div>
          <dl>
            <KeyValueRow
              label="Type du dernier diplôme"
              value={normalized.lastDiploma.type}
              isFirst
            />
            {(normalized.lastDiploma.school ||
              !normalized.isComplementTruncatedByApi) && (
              <KeyValueRow
                label="Établissement"
                value={normalized.lastDiploma.school}
              />
            )}
            {(normalized.lastDiploma.schoolCode ||
              !normalized.isComplementTruncatedByApi) && (
              <KeyValueRow
                label="Code établissement"
                value={normalized.lastDiploma.schoolCode}
                mono
              />
            )}
          </dl>
        </div>

        <div className="overflow-hidden rounded-[12px] bg-[var(--bg-surface)] md:border md:border-[var(--border-desktop)]">
          <div className="border-b border-[var(--border-subtle)]/70 px-4 py-2.5 text-[0.8125rem] font-semibold text-[var(--text-secondary)] md:bg-[var(--bg-elevated)]">
            Responsables légaux
          </div>
          <dl>
            <KeyValueRow
              label="NOM du père"
              value={normalized.parents.father.name}
              isFirst
            />
            <KeyValueRow
              label="Prénom du père"
              value={normalized.parents.father.firstName}
            />
            <KeyValueRow
              label="Profession du père"
              value={normalized.parents.father.occupation}
            />
            <KeyValueRow
              label="NOM de la mère"
              value={normalized.parents.mother.name}
            />
            <KeyValueRow
              label="Prénom de la mère"
              value={normalized.parents.mother.firstName}
            />
            <KeyValueRow
              label="Profession de la mère"
              value={normalized.parents.mother.occupation}
            />
          </dl>
        </div>

        <div className="overflow-hidden rounded-[12px] bg-[var(--bg-surface)] md:border md:border-[var(--border-desktop)]">
          <div className="border-b border-[var(--border-subtle)]/70 px-4 py-2.5 text-[0.8125rem] font-semibold text-[var(--text-secondary)] md:bg-[var(--bg-elevated)]">
            Autorisations &amp; Chartes
          </div>
          <div className="divide-y divide-[var(--border-subtle)]/70">
            <div className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
              <span className="text-[0.8125rem] text-[var(--text-secondary)]">
                Droit à l&apos;image (promotion de l&apos;école)
              </span>
              <BooleanBadge
                value={normalized.authorizations.personalImage}
                trueLabel="Accepte"
                falseLabel="Refuse"
              />
            </div>
            <div className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
              <span className="text-[0.8125rem] text-[var(--text-secondary)]">
                Règlement intérieur
              </span>
              <BooleanBadge value={normalized.authorizations.globalRules} />
            </div>
            <div className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
              <span className="text-[0.8125rem] text-[var(--text-secondary)]">
                Charte vie étudiante
              </span>
              <BooleanBadge
                value={normalized.authorizations.studentLifeCharter}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function ThemeSegmentedButtons({
  theme,
  onSelect,
}: {
  theme: Theme;
  onSelect: (t: Theme) => void;
}) {
  const { resolvedTheme } = useTheme();
  const resolvedLabel = resolvedTheme === "dark" ? "sombre" : "clair";
  const options = [
    { value: "light" as const, label: "Clair", icon: Sun },
    { value: "dark" as const, label: "Sombre", icon: Moon },
    { value: "system" as const, label: "Système", icon: Monitor },
  ];
  const activeIdx = Math.max(
    0,
    options.findIndex((o) => o.value === theme)
  );

  return (
    <div className="relative grid w-full grid-cols-3 rounded-[9px] bg-[var(--bg-fill)] p-[2px] sm:w-[276px]">
      <span
        aria-hidden="true"
        style={{
          width: "calc((100% - 4px) / 3)",
          transform: `translateX(${activeIdx * 100}%)`,
          transition: "transform 0.28s cubic-bezier(0.32, 0.72, 0, 1)",
        }}
        className="pointer-events-none absolute top-[2px] bottom-[2px] left-[2px] rounded-[7px] bg-white shadow-[0_3px_8px_rgba(0,0,0,0.12),0_1px_1px_rgba(0,0,0,0.04)] dark:bg-[#636366] forced-colors:border forced-colors:border-[Highlight]"
      />
      {options.map((opt) => {
        const Icon = opt.icon;
        const active = theme === opt.value;
        const isSystem = opt.value === "system";
        return (
          <button
            key={opt.value}
            type="button"
            aria-pressed={active}
            title={
              isSystem
                ? `Système (actuellement : mode ${resolvedLabel})`
                : undefined
            }
            onClick={() => onSelect(opt.value)}
            className={`relative z-10 flex min-h-8 items-center justify-center gap-1.5 rounded-[7px] px-2 py-1 text-[0.8125rem] transition-colors cursor-pointer ${
              active
                ? "font-semibold text-[var(--text-primary)]"
                : "font-medium text-[var(--text-primary)]/80 hover:text-[var(--text-primary)]"
            }`}
          >
            <Icon className="h-3.5 w-3.5 shrink-0" />
            <span>{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export function ProfilSyncRow() {
  const { triggerRefresh, isRefreshing, lastSyncLabel } = useShellActions();
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)]/70 px-4 py-3.5">
      <div className="min-w-0 flex-1">
        <div className="text-sm font-medium text-[var(--text-primary)]">
          Sync WebAurion
        </div>
        <div className="mt-0.5 text-[0.8125rem] text-[var(--text-secondary)]">
          {lastSyncLabel}
        </div>
      </div>
      <div className="flex items-center gap-3">
        <span className="inline-flex items-center gap-1.5 text-[0.8125rem] font-medium text-[var(--status-success)]">
          <span className="h-[7px] w-[7px] rounded-full bg-[var(--status-success-fill)]" />
          OK
        </span>
        <button
          type="button"
          onClick={() => void triggerRefresh()}
          disabled={isRefreshing}
          className="inline-flex min-h-[34px] items-center gap-1.5 rounded-[8px] border border-[var(--border-desktop)] bg-[var(--bg-surface)] px-3 py-1 text-[0.8125rem] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] disabled:opacity-50 cursor-pointer"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin" : ""}`}
          />
          <span>Synchroniser</span>
        </button>
      </div>
    </div>
  );
}
