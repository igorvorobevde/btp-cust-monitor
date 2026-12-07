# 03 – Service-Vertrag (CAP, OData V4)

Dieser Vertrag gilt für Phase 1 (Mock) **und** Phase 2 (Persistenz in HANA Cloud, S/4 nur über `API_BUSINESS_PARTNER`, E-15) unverändert. Änderungen nur nach Abstimmung (siehe CLAUDE.md). Der Eingang aus Magento ist ein eigener Service (`IntakeService`, [10](10_s4_schnittstelle.md) §2) und nicht Teil dieses Vertrags.

- Service: `CustomerMonitorService`, Pfad `/odata/v4/monitor`
- Sprache der Texte: über `Accept-Language` (CAP `localized`), Fallback EN

---

## 1. Glossar ABAP → CDS

| ABAP (ZEC_CUSTOMER / Payload) | CDS-Element | Bemerkung |
|---|---|---|
| GUID | `ID` | UUID |
| PROC_TYPE | `processType` | |
| STATUS | `status_code` (Assoziation `status`) | |
| SOURCE | `source` | |
| KUNNR | `customer` | Debitor |
| PARTNER | `businessPartner` | Geschäftspartner |
| KUNNR_WE | `shipToCustomer` | Warenempfänger |
| PARNR | `contactPersonNumber` | Ansprechpartner (KNVK) |
| MAGENTO_COMPANY / _CUSTOMER / _ADDRESS | `magentoCompany` / `magentoCustomer` / `magentoAddress` | |
| VKORG / VTWEG / SPART | `salesOrganization` / `distributionChannel` / `division` | |
| VKGRP / VKBUR / KDGRP / BZIRK | `salesGroup` / `salesOffice` / `customerGroup` / `salesDistrict` | |
| ORDER_EXISTS / ORDER_VOLUME / CURRENCY | `orderExists` / `orderVolume` / `currency` | |
| CREDITCARD | `creditCardPayment` | |
| RELEASED / RELPROC / RELUSR / RELDAT+RELTIM | `released` / `releaseProcedure` / `releasedBy` / `releasedAt` | |
| IN_CLARIFICATION / CLARI_COMMEND | `inClarification` / `clarificationComment` | |
| CRUSR/CRDAT/CRTIM, CHUSR/CHDAT/CHTIM | `createdBy`/`createdAt`, `modifiedBy`/`modifiedAt` | `modifiedAt` = ETag |
| STCEG / STCD2 / SEARCHTERM2 / BRSCH / DUNS | `vatNumber` / `taxNumber2` / `searchTerm2` / `industrySector` / `duns` | |
| PARH4 | `shopRole` | Webshop-Rolle des Ansprechpartners |
| Schritt (STEP) | `step` | Codes unverändert (`CREATE`, `AP_MODIFY`, …) |

## 2. Datenmodell (`db/schema.cds`, Entwurf)

> Feldlisten basieren auf den Entitäten von `ZEC_CUSTOMER_CREATE_SRV` und der ABAP-Analyse. Die exakten Bildschirmfelder der Altstrukturen `ZECSTR_CUSTOMER_MAIN_DYN`, `_ADMIN_DYN`, `_SALES_DYN`, `ZECSTR_CUSTOMER_SHIPTO` sind noch per SE11-Export abzugleichen (Backlog F-01).

```cds
namespace hydac.custmon;
using { managed, cuid } from '@sap/cds/common';

type ProcessType : String(6)  enum { CR_DEB; CH_DEB; CR_AP; CH_AP; CR_WE; };
type StatusCode  : String(3);
type StepCode    : String(10);
type ReleaseProc : String(10) enum { NOT_REL; AUTOMATIC; MANUAL; };
type StepInput   : String(20) enum { NONE; CONFIRM; BUSINESS_PARTNER; TEXT; };

entity Requests : cuid, managed {            // managed: createdAt/By, modifiedAt/By
  processType          : ProcessType;
  source               : String(10);
  status               : Association to Statuses;
  // Zuordnung (read-only für die UI)
  customer             : String(10);
  businessPartner      : String(10);
  shipToCustomer       : String(10);
  contactPersonNumber  : String(10);
  magentoCompany       : String(10);
  magentoCustomer      : String(10);
  magentoAddress       : String(10);
  // Listen-/Steuerfelder (read-only)
  salesOrganization    : String(4);
  orderExists          : Boolean;
  orderVolume          : Decimal(15,2);
  currency             : String(5);
  creditCardPayment    : Boolean;
  released             : Boolean;
  releaseProcedure     : ReleaseProc;
  releasedBy           : String(255);
  releasedAt           : Timestamp;
  // Ergebnis der Freigabeprüfung (F-25, W-7/W-8; §5.2, §8): Grund-Code und angewandtes Limit der Regel (null ohne Limit)
  releaseReason        : String(20);
  releaseLimit         : Decimal(15,2);   // Währung = currency des Vorgangs
  inClarification      : Boolean;
  clarificationComment : String(100);
  // Hauptdaten (editierbar)
  title                : String(4);
  name                 : String(40);
  name2                : String(40);
  name3                : String(40);
  name4                : String(40);
  street               : String(60);
  houseNumber          : String(10);
  street4              : String(40);
  street5              : String(40);
  postalCode           : String(10);
  city                 : String(40);
  country              : String(3);
  language             : String(2);
  telephone            : String(30);
  email                : String(241);
  vatNumber            : String(20);
  taxNumber2           : String(18);
  searchTerm2          : String(20);
  industrySector       : String(4);
  duns                 : String(11);
  // Kompositionen
  salesData            : Composition of one SalesData      on salesData.request = $self;
  admin                : Composition of one ContactPersons on admin.request     = $self;
  shipTo               : Composition of one ShipToParties  on shipTo.request    = $self;
  log                  : Association to many LogEntries    on log.request       = $self;   // Assoziation: kein Draft-Zustand (E-12)
  // Codelisten-Navigation (unmanaged, keine neuen Spalten) – F-11
  processTypeRef       : Association to ProcessTypes  on processTypeRef.code  = processType;
  releaseStateRef      : Association to ReleaseStates on releaseStateRef.code = releaseState;
  releaseReasonRef     : Association to ReleaseReasons on releaseReasonRef.code = releaseReason;   // F-25
  titleRef             : Association to Titles    on titleRef.code    = title;      // F-31
  countryRef           : Association to Countries on countryRef.code  = country;    // F-31
  languageRef          : Association to Languages on languageRef.code = language;   // F-31
  // berechnet on-read, read-only, filter-/sortierbar – F-11 (siehe §8)
  statusGroup          : String(10) = status.group;
  statusCriticality    : Integer    = status.criticality;
  // Zeilen-Highlight: Fehler rot (1), sonst Bestellung blau (5), sonst neutral – F-24
  rowCriticality       : Integer    = case when status.group = 'ERROR' then 1 when orderExists = true then 5 else 0 end;
  // Arbeitsvorrat-Priorität (Standardsortierung): Fehler 1, offen 2, abgelehnt 3, erledigt 4 – F-24
  priority             : Integer    = case when status.group = 'ERROR' then 1 when status.group = 'OPEN' then 2 when status.group = 'REJECTED' then 3 else 4 end;
  releaseCriticality   : Integer    = case when released = true then 3 else 2 end;
  releaseState         : String(12) = (case when released = true then releaseProcedure else 'NOT_RELEASED' end) stored;
  // Wartezeit (F-24): letzte Zustandsänderung (Status, Klärung, Freigabe), read-only, sortierbar; gesetzt von den Schrittaktionen (§5.2)
  waitingSince         : Timestamp @cds.on.insert: $now;
  // berechnet
  virtual waitingText  : String(40);         // relative Zeit seit waitingSince, lokalisiert („3 Tage“); weder filter- noch sortierbar (`Capabilities` `NonSortableProperties`/`NonFilterableProperties` mit nextStep, nextStepText; §8)
  virtual nextStep     : StepCode;           // empfohlener nächster Schritt (§4.1), null ohne Empfehlung
  virtual nextStepText : String(60);         // lokalisierter Text des Schritts aus Steps (§4.1)
  virtual isEditable   : Boolean;            // Status offen (0xx/1xx), freigegeben und Rolle MonitorEditor; auf eigenem Entwurf true
  virtual editHidden   : Boolean;            // = !isEditable → UI.UpdateHidden (Sichtbarkeit „Bearbeiten“, E-12)
}

entity SalesData : cuid {
  request              : Association to Requests;
  salesOrganization    : String(4);
  distributionChannel  : String(2);
  division             : String(2);
  salesGroup           : String(3);
  salesOffice          : String(4);
  customerGroup        : String(2);
  salesDistrict        : String(6);
  incoterms1           : String(3);
  incoterms2           : String(28);
}

entity ContactPersons : cuid {
  request              : Association to Requests;
  contactPersonNumber  : String(10);        // read-only
  businessPartner      : String(10);        // read-only
  magentoCustomer      : String(10);        // read-only
  shopRole             : String(2);
  title                : String(4);
  firstName            : String(40);
  lastName             : String(40);
  function             : String(2);
  department           : String(4);
  language             : String(2);
  telephone            : String(30);
  email                : String(241);
  titleRef             : Association to Titles    on titleRef.code    = title;      // F-31
  languageRef          : Association to Languages on languageRef.code = language;   // F-31
}

entity ShipToParties : cuid {
  request              : Association to Requests;
  shipToCustomer       : String(10);        // read-only
  businessPartner      : String(10);        // read-only
  magentoAddress       : String(10);        // read-only
  addressUsedInOrder   : Boolean;           // read-only
  name                 : String(40);
  name2                : String(40);
  name3                : String(40);
  name4                : String(40);
  street               : String(60);
  houseNumber          : String(10);
  street4              : String(40);
  street5              : String(40);
  postalCode           : String(10);
  city                 : String(40);
  country              : String(3);
  vatNumber            : String(20);
  countryRef           : Association to Countries on countryRef.code = country;     // F-31
}

entity LogEntries {
  key request          : Association to Requests;
  key line             : Integer;
  messageType          : String(1);         // S I W E A
  messageClass         : String(20);
  messageNumber        : String(3);
  messageText          : String(255);       // serverseitig aufgelöst
  step                 : StepCode;
  fieldName            : String(30);
  oldValue             : String(255);
  newValue             : String(255);
  createdBy            : String(255);
  createdAt            : Timestamp;
  criticality          : Integer;           // berechnet aus messageType: S 3, W 2, E/A 1, I 5 – F-11
}

// Customizing (read-only, Texte sprachabhängig)
entity Statuses     { key code : StatusCode;  text : localized String(60); icon : String(30); group : String(10); /* OPEN|ERROR|REJECTED|DONE */
                      criticality : Integer; /* UI.CriticalityType: 5 Information (OPEN), 1 Negative (ERROR), 0 Neutral (REJECTED), 3 Positive (DONE) – F-11 */
                      groupRef : Association to StatusGroups on groupRef.code = group; /* Text der Statusgruppe (Common.Text) */ }
entity StatusGroups  { key code : String(10); text : localized String(60); }   // OPEN|ERROR|REJECTED|DONE – Codeliste für den Filter „Statusgruppe“ (F-11)
entity ReleaseStates { key code : String(12); text : localized String(60); }   // NOT_RELEASED|NOT_REL|AUTOMATIC|MANUAL – Codeliste für die Kopfanzeige „Freigabe“ (F-11)
entity ReleaseReasons { key code : String(20); text : localized String(60); }  // Freigabegrund, 9 Codes (§8) – F-25
entity Titles        { key code : String(4);  text : localized String(60); }   // Anrede (0001 Herr, 0002 Frau, 0003 Firma, 0004 Herr und Frau) – F-31
entity Countries     { key code : String(3);  text : localized String(60); }   // Land (ISO, Beispielwerte) – F-31
entity Languages     { key code : String(2);  text : localized String(60); }   // Sprache (2-stelliger ISO-Code wie in S/4, z. B. DE, SV) – F-31
entity ProcessTypes { key code : ProcessType; text : localized String(60); }
entity Steps        { key code : StepCode;    text : localized String(60); successStatus : StatusCode; errorStatus : StatusCode; input : StepInput; }
entity ProcessSteps { key source : String(10); key processType : ProcessType; key status : StatusCode; key step : StepCode; }   // nur Mock, nicht exponiert
entity ApprovalRules { key processType : ProcessType; key source : String(10); key salesOrganization : String(4);
                       limit : Decimal(15,2); currency : String(5); creditCard : Boolean; notRequired : Boolean; }       // nur Mock, nicht exponiert
```

## 3. Service (`srv/monitor-service.cds`, Entwurf)

```cds
using hydac.custmon as db from '../db/schema';

service CustomerMonitorService @(path: '/odata/v4/monitor') {

  @odata.draft.enabled                       // E-12
  @UI.UpdateHidden: editHidden               // „Bearbeiten“ nur sichtbar, wenn bearbeitbar
  @(Capabilities: { InsertRestrictions.Insertable: false, DeleteRestrictions.Deletable: false })
  @restrict: [ { grant: 'READ', to: 'MonitorViewer' },
               { grant: ['UPDATE', 'release', 'rejectRequest', 'clarify', 'reset', 'createCustomer', 'createShipTo',
                         'modifyContact', 'convertToNewCustomer', 'completeManually',
                         'assignExistingCustomer', 'changeCustomerAssignment'], to: 'MonitorEditor' } ]
  entity Requests as projection on db.Requests actions {        // eine gebundene Aktion je Schritt (E-04)
    @Common.IsActionCritical @Core.OperationAvailable: ( :in.canRelease )
    action release(in : $self) returns Requests;                                                        // RELEASE
    @Core.OperationAvailable: ( :in.canReject )
    action rejectRequest(in : $self, @mandatory @UI.MultiLineText reason : String(100)) returns Requests; // REJECT
    @Core.OperationAvailable: ( :in.canClarify )
    action clarify(in : $self, @mandatory @UI.MultiLineText comment : String(100)) returns Requests;      // CLARIFY
    @Common.IsActionCritical @Core.OperationAvailable: ( :in.canReset )
    action reset(in : $self) returns Requests;                                                          // RESET
    @Common.IsActionCritical @Core.OperationAvailable: ( :in.canCreateCustomer )
    action createCustomer(in : $self) returns Requests;                                                 // CREATE
    @Common.IsActionCritical @Core.OperationAvailable: ( :in.canCreateShipTo )
    action createShipTo(in : $self) returns Requests;                                                   // CREATE_WE
    @Common.IsActionCritical @Core.OperationAvailable: ( :in.canModifyContact )
    action modifyContact(in : $self) returns Requests;                                                  // AP_MODIFY
    @Common.IsActionCritical @Core.OperationAvailable: ( :in.canConvertToNewCustomer )
    action convertToNewCustomer(in : $self) returns Requests;                                           // CNG_NEW
    @Common.IsActionCritical @Core.OperationAvailable: ( :in.canCompleteManually )
    action completeManually(in : $self, @UI.MultiLineText comment : String(100)) returns Requests;       // MANUAL_OK (comment optional, F-28)
    @Core.OperationAvailable: ( :in.canAssignExistingCustomer )
    action assignExistingCustomer(in : $self, @mandatory businessPartner : String(10)) returns Requests;  // CHNG_OLD
    @Core.OperationAvailable: ( :in.canChangeCustomerAssignment )
    action changeCustomerAssignment(in : $self, @mandatory businessPartner : String(10)) returns Requests; // CNG_DEBI
  };
  // Jede Aktion trägt @Common.SideEffects (Status, Flags, Zuordnung, modifiedAt, waitingSince/waitingText, nextStep/nextStepText, priority/rowCriticality; log, admin, shipTo, salesData)

  entity SalesData      as projection on db.SalesData;
  entity ContactPersons as projection on db.ContactPersons;
  entity ShipToParties  as projection on db.ShipToParties;
  @readonly entity LogEntries   as projection on db.LogEntries;
  @readonly entity Statuses     as projection on db.Statuses;
  @readonly entity ProcessTypes as projection on db.ProcessTypes;
  @readonly entity Steps        as projection on db.Steps;
  @readonly entity StatusGroups  as projection on db.StatusGroups;   // F-11
  @readonly entity ReleaseStates as projection on db.ReleaseStates;  // F-11
  @readonly entity ReleaseReasons as projection on db.ReleaseReasons; // F-25
  @readonly entity Titles         as projection on db.Titles;         // F-31
  @readonly entity Countries      as projection on db.Countries;      // F-31
  @readonly entity Languages      as projection on db.Languages;      // F-31
  @readonly entity BusinessPartners as projection on db.MockBusinessPartners { key businessPartner, name, customer, hasCustomerRole, magentoCompany }; // B-05, Wertehilfe Geschäftspartner

  // Wertehilfen (Distinct-Werte, nur Codes) – F-11
  @readonly @cds.redirection.target: false
  @restrict: [{ grant: 'READ', to: 'MonitorViewer', where: 'salesOrganization = $user.SalesOrg' }]
  entity SalesOrganizations as select from db.Requests distinct { key salesOrganization };
  @readonly @cds.redirection.target: false
  entity Sources            as select from db.Requests distinct { key source };
}
```

- `Requests`: kein CREATE/DELETE (Eingang kommt nur aus Magento). Muss serverseitig mit 405 abgelehnt werden, unabhängig von der Annotation; mit Draft ist `POST /Requests` das Ereignis `NEW` auf dem Entwurf und wird ebenfalls mit 405 abgelehnt.
- **Draft (E-12, entschieden 22.10.2026):** `Requests` ist `@odata.draft.enabled`. Schlüssel `Requests(ID=…,IsActiveEntity=true|false)`, Felder `HasActiveEntity`, `HasDraftEntity`, Navigation `DraftAdministrativeData`, Aktionen `draftEdit` / `draftPrepare` / `draftActivate` (CAP-generisch). `SalesData`, `ContactPersons`, `ShipToParties` sind Draft-Knoten; `log` ist eine Assoziation ohne Draft (wird nicht in den Entwurf kopiert).
- `@odata.etag` auf `modifiedAt` (Requests und Kind-Entitäten). Pflicht-`If-Match`: bei `draftEdit` (ETag des aktiven Vorgangs), bei PATCH auf Entwurf/Kind-Entwurf (ETag des Entwurfs) und bei jeder Schrittaktion am aktiven Vorgang. Fehlendes oder veraltetes `If-Match` → 412 (CAPs generisches 428 wird auf 412 abgebildet); `If-Match: *` wird bei Schrittaktionen und bei `draftEdit` nicht akzeptiert (412). `draftActivate` schreibt den aktiven Vorgang ohne erneute ETag-Prüfung – die Nebenläufigkeit sichert die Draft-Sperre.
- Read-only-Felder per `@readonly` / `@Core.Computed` annotieren (siehe Kommentare im Modell).
- Bearbeiten nur, wenn `isEditable = true`: `draftEdit` wird sonst mit 409 `NOT_EDITABLE` abgelehnt (E-11); dieselbe Prüfung läuft bei der Aktivierung. `admin` darf nur bei Prozessart ≠ CR_WE, `shipTo` nur bei CR_WE geändert oder per deep UPDATE angelegt werden (sonst 409 `NOT_EDITABLE` bei der Aktivierung bzw. beim UPDATE).
- **`isEditable` berücksichtigt die Rolle (entschieden 19.10.2026):** `true` nur bei offenem Status, freigegebenem Vorgang **und** Rolle `MonitorEditor`. Die UI blendet „Bearbeiten“ über `editHidden` (= `!isEditable`, `@UI.UpdateHidden`) ein – kein separater User-Info-Endpunkt.
- Sichtbarkeit: VKORG aus Benutzerattribut `SalesOrg` (Liste; leer = nichts sichtbar), nicht freigegebene Vorgänge nur mit `MonitorReleaser` – deklarativ per `@restrict … where` in `srv/monitor-service.cds` (02 §5; seit 06.11.2026 statt eines Handler-Filters). Dieselbe Bedingung gilt über den Pfad `request.*` für `SalesData`, `ContactPersons`, `ShipToParties` und `LogEntries` – direkt, per Navigation (`Requests(…)/log`) und per `$expand`; zu einem unsichtbaren Vorgang liefern sie 404 bzw. eine leere Menge (F-23). Schrittaktionen und `draftEdit` lesen den Vorgang über den Service und erben die Regel (unsichtbar = 404).
- Wertehilfen `SalesOrganizations` / `Sources` (F-11): Distinct-Werte aus `Requests`, nur Codes. `SalesOrganizations` ist deklarativ auf `$user.SalesOrg` eingeschränkt; die `released`-Einschränkung für Nicht-Freigeber gilt hier bewusst nicht (keine Vorgangsdaten).

## 4. Aktionsverfügbarkeit (`can*`-Flags)

Das Backend liefert je Vorgang und Benutzer ein virtuelles Flag pro Schrittaktion (`canRelease`, `canReject`, …, siehe Tabelle in §5). Fiori Elements bindet die Flags über `Core.OperationAvailable`; die UI rechnet nichts (CLAUDE.md Regel 5). Logik wie Altsystem `get_functions`, Abweichung in Punkt 3 (W-01):

0. Ohne Rolle `MonitorEditor` → alle Flags `false`.
1. Status 8xx/9xx → nur `canReset`.
2. Nicht freigegeben → nur `canRelease` (nur mit Rolle `MonitorReleaser`), `canReject`.
3. Status 000, 110, 120 oder 130 (offen ohne Fehler) und nicht in Klärung → `canClarify` (F-27; Altsystem nur 000).
4. Plus alle `ProcessSteps` für (source, processType, status).
5. Entwürfe und aktive Vorgänge, für die ein Entwurf existiert → alle Flags `false` (Schritte und Bearbeitung schließen sich aus, §6).

Die Flags sind nie `null` und werden auch bei engem `$select` berechnet (fehlende Eingaben lädt der Service nach). Texte der Schritte stehen weiterhin in `Steps` (Protokoll, Phase 2); die Beschriftung der Aktionen kommt aus den Labels der Aktionen (`_i18n`, F-15).

### 4.1 Empfohlener nächster Schritt (F-24)

Der Service liefert je Vorgang und Benutzer `nextStep` (Schrittcode) und `nextStepText` (Text des Schritts aus `Steps`, lokalisiert je `Accept-Language`); berechnet beim Lesen und in der Antwort jeder Schrittaktion, die UI rechnet nichts.

- **W-1:** Empfohlen wird der erste Schritt der Prioritätsliste `RELEASE`, `CREATE`, `CREATE_WE`, `AP_MODIFY`, `CHNG_OLD`, `CNG_DEBI`, `CNG_NEW`, der nach §4 erlaubt ist. `REJECT`, `MANUAL_OK`, `CLARIFY` und `RESET` werden nie empfohlen.
- **W-2:** Ist kein empfehlbarer Schritt erlaubt, sind beide Felder `null`. Einen Text „Wartet auf Freigabe“ gibt es nicht: in Phase 1 sehen nur Freigeber nicht freigegebene Vorgänge.

Die Tabelle nennt Beispiele; maßgeblich ist die Prioritätsliste W-1 gegen die erlaubten Schritte aus `ProcessSteps` (z. B. auch CR_DEB 120 → `CREATE`, CH_DEB 110/130/140 je nach Customizing).

| Fall | `nextStep` | `nextStepText` (EN) |
|---|---|---|
| Nicht freigegeben, Benutzer ist Freigeber (z. B. #2) | `RELEASE` | Release |
| CR_DEB 000 oder 150 (z. B. #1) | `CREATE` | Create Customer and Admin |
| CR_WE 010 oder 160 | `CREATE_WE` | Create Ship-To Party |
| z. B. CH_DEB 000, CR_AP 000 (#6) | `AP_MODIFY` | Create/Change Contact Person |
| Nur Dublettenauflösung erlaubt | `CHNG_OLD` / `CNG_DEBI` / `CNG_NEW` | Text aus `Steps` |
| Nur Korrekturschritte erlaubt (REJECT, MANUAL_OK, CLARIFY) | `null` | `null` |
| Ohne Rolle `MonitorEditor` (bob), Status 8xx/9xx (z. B. #12) | `null` | `null` |
| Entwurf oder aktiver Vorgang mit gültiger Entwurfssperre | `null` | `null` |

## 5. Schrittaktionen

Je Schritt eine gebundene Aktion am **aktiven** Vorgang (`Requests(ID=…,IsActiveEntity=true)`), ETag Pflicht (`If-Match`, kein `*`). Rückgabe: aktualisierter Vorgang inkl. Flags; Fiori Elements lädt per Side Effects Protokoll und Kinder nach.

| Schritt (Customizing) | Aktion | Flag | Eingabe | Bestätigung |
|---|---|---|---|---|
| RELEASE | `release()` | `canRelease` | – | `Common.IsActionCritical` |
| REJECT | `rejectRequest(reason)` | `canReject` | `reason` Pflicht, max. 100 | Parameterdialog |
| CLARIFY | `clarify(comment)` | `canClarify` | `comment` Pflicht, max. 100 | Parameterdialog |
| RESET | `reset()` | `canReset` | – | IsActionCritical |
| CREATE | `createCustomer()` | `canCreateCustomer` | – | IsActionCritical (E-09) |
| CREATE_WE | `createShipTo()` | `canCreateShipTo` | – | IsActionCritical (E-09) |
| AP_MODIFY | `modifyContact()` | `canModifyContact` | – | IsActionCritical (E-09) |
| CNG_NEW | `convertToNewCustomer()` | `canConvertToNewCustomer` | – | IsActionCritical |
| MANUAL_OK | `completeManually(comment)` | `canCompleteManually` | `comment` optional, max. 100; steht im Protokolleintrag (F-28) | Parameterdialog (ersetzt die Bestätigung) |
| CHNG_OLD | `assignExistingCustomer(businessPartner)` | `canAssignExistingCustomer` | `businessPartner` Pflicht, 1–10 Ziffern | Parameterdialog; Rückfrage §5.3 |
| CNG_DEBI | `changeCustomerAssignment(businessPartner)` | `canChangeCustomerAssignment` | `businessPartner` Pflicht, 1–10 Ziffern | Parameterdialog; Rückfrage §5.3 |

Aktionen auf einem Entwurf (`IsActiveEntity=false`) → 400 `STEP_NOT_ALLOWED`; auf einem aktiven Vorgang mit vorhandenem Entwurf → 409 `DRAFT_ALREADY_EXISTS`. Phase 2: die Schrittlogik läuft in CAP; nur `createCustomer`, `createShipTo` und `modifyContact` rufen zusätzlich die Geschäftspartner-API des Backends ([10](10_s4_schnittstelle.md) §3), nicht erreichbar → 503 `BACKEND_UNAVAILABLE`.

### 5.1 Ergebnisse

| Fall | HTTP | Fehlercode (`error.code`) | Wirkung |
|---|---|---|---|
| Erfolg | 200 | – | Erfolgsstatus, Log; `sap-messages`: genau **eine** Erfolgsmeldung (`numericSeverity` 1 → FE zeigt Toast, Text `ACTION_DONE[_STATUS]`) plus etwaige Warnungen (§5.2) |
| Schritt ausgeführt, fachlicher Fehler mit Fehlerstatus (CREATE→150, CREATE_WE→160, AP_MODIFY→140) | **200** | – | Fehlerstatus gesetzt, Meldungen als `sap-messages` Typ warning (FE zeigt Dialog) |
| Schritt nicht erlaubt | 400 | `STEP_NOT_ALLOWED` | keine Änderung |
| Pflichtparameter fehlt (`reason`, `comment`, `businessPartner`) | 400 | `ASSERT_MANDATORY` (CAP-generisch), `target` = Parametername | keine Änderung |
| Eingabe zu lang | 400 | `INPUT_TOO_LONG`, `target` = Parametername | keine Änderung |
| BP unbekannt | 400 | `BP_NOT_FOUND`, `target` = `businessPartner` | keine Änderung |
| BP ohne Debitorrolle | 400 | `BP_NOT_CUSTOMER`, `target` = `businessPartner` | keine Änderung (Altsystem ließ das zu, siehe 07 R-06) |
| Rückfrage nötig (CHNG_OLD/CNG_DEBI: Debitor gehört anderer Magento-Company) | **412** | `CONFIRM_REQUIRED` + Header `Preference-Applied: handling=strict` | nur bei `Prefer: handling=strict`; Frage in `error.details[0]` (`@Common.numericSeverity` 3); Wiederholung ohne `Prefer` gilt als bestätigt (§5.3) |
| Aktion auf Entwurf / aktiver Vorgang mit Entwurf | 400 / 409 | `STEP_NOT_ALLOWED` / `DRAFT_ALREADY_EXISTS` | keine Änderung (§6) |
| Harte Vorbedingung (z. B. VKORG 2000 ohne CRM-Nummer) | 422 | `STEP_ABORTED` | keine Änderung, Meldung im Log **und** in der Antwort (07 R-04) |
| ETag fehlt, veraltet oder `*` | 412 | `412` (**ohne** `Preference-Applied`) | UI: „Vorgang wurde zwischenzeitlich geändert“ → neu laden |
| Keine Berechtigung | 403 | – | |
| `$filter`/`$orderby` auf ein virtuelles Feld (`can*`, `isEditable`, `editHidden`, `waitingText`, `nextStep`, `nextStepText`) | 400 | `VIRTUAL_NOT_QUERYABLE` | Lesen abgelehnt; sortiert wird über die gespeicherten Felder (z. B. `waitingSince`) |

Hinweis Mock/CAP: Bei HTTP 200 können `sap-messages` nur bis Schweregrad *warning* transportiert werden; Meldungen eines Fehlerstatus (140/150/160) kommen daher als Warnung. Die UI wertet zusätzlich die Statusgruppe `ERROR` bzw. `statusCriticality` aus.

Fehlerantworten enthalten `error.message` (übersetzt), optional `error.target` (Parametername → Dialogfeld) und `error.details[]` (weitere Meldungen).

### 5.3 Rückfragen (OData Strict Handling)

Fiori Elements sendet bei jedem Aktionsaufruf `Prefer: handling=strict`. Erfordert ein Schritt eine Bestätigung (heute nur CHNG_OLD/CNG_DEBI bei fremder Magento-Company), antwortet der Service mit **412**, Header `Preference-Applied: handling=strict`, `error.code = CONFIRM_REQUIRED` und der Frage in `error.details[0].message` (z. B. „Debitor 4711 ist bereits Magento-Company 999 zugeordnet. Trotzdem übernehmen?“, `@Common.numericSeverity` 3). Fiori Elements zeigt die Frage als Bestätigungsdialog und wiederholt den Aufruf nach *Bestätigen* **ohne** `Prefer`-Header – ein Aufruf ohne `handling=strict` gilt serverseitig als bestätigt (ersetzt den früheren Parameter `force`). Ein ETag-412 trägt keinen `Preference-Applied`-Header und wird daher als Konflikt, nicht als Rückfrage angezeigt.

### 5.2 Wirkung je Schritt

Siehe [01_fachkonzept.md §6](01_fachkonzept.md#6-schritte). Zusätzlich im Mock und als Ziel für Phase 2:

- **CNG_NEW** führt die Freigabeprüfung erneut aus (07 R-02). Ergebnis kann `released = false` sein; `releaseReason` und `releaseLimit` werden mit dem Ergebnis der Prüfung überschrieben (F-25).
- **RELEASE** setzt `released = true`, `releaseProcedure = MANUAL`, `releaseReason = MANUAL`, `releasedBy/At`; `releaseLimit` bleibt unverändert (zeigt weiter das Limit, das die manuelle Freigabe erforderte). Eine Änderung nur von `releaseReason` zählt nicht als Zustandsänderung für `waitingSince`.
- **RESET** setzt zusätzlich `inClarification = false` und `clarificationComment = null`; danach ist `canClarify` wieder möglich (F-27, W-01).
- **CHNG_OLD** prüft wie CNG_DEBI die bestehende Magento-Zuordnung (07 R-06).
- Jeder Schritt schreibt mindestens einen Logeintrag und aktualisiert `modifiedAt/By`.
- Jeder Schritt, der Status, Klärung oder Freigabe ändert (`status_code`, `inClarification`, `released`), setzt `waitingSince` auf den Ausführungszeitpunkt (= neues `modifiedAt`). Ein Schritt ohne Zustandsänderung (z. B. CREATE 150 → 150 bei erneutem Fehler) und die Draft-Aktivierung lassen `waitingSince` unverändert (F-24).
- Meldungen: Bei Erfolg genau eine Erfolgsmeldung in `sap-messages` (`ACTION_DONE_STATUS` „{Schritt}: neuer Status „{Status}““ bzw. `ACTION_DONE` „{Schritt} ausgeführt“, Texte aus `Steps`/`Statuses` je `Accept-Language`); Warnungen des Schritts (z. B. „Vorgang muss manuell freigegeben werden“ nach CNG_NEW) zusätzlich als Warnung. Alle Einzelmeldungen stehen im Protokoll.

## 6. Bearbeiten (Draft, E-12)

- Bearbeitbar: Hauptdaten (Requests), `salesData`, `admin` (nicht bei CR_WE), `shipTo` (nur bei CR_WE).
- Ablauf (Fiori Elements): `draftEdit` (mit `If-Match` des aktiven Vorgangs, 409 `NOT_EDITABLE` wenn nicht bearbeitbar) → PATCH auf `Requests(ID,IsActiveEntity=false)` bzw. `…/salesData`, `…/admin`, `…/shipTo` (jeweils mit ETag des Entwurfs; jede Änderung erhöht `modifiedAt` des Entwurfs) → `draftActivate` (mit ETag des Entwurfs) → aktiver Vorgang wird deep aktualisiert, Entwurf gelöscht, `modifiedAt` von Vorgang und Kindern erhöht. Abbrechen = Entwurf löschen (`DELETE` auf dem Entwurf, CAP-generisch).
- Server protokolliert **bei der Aktivierung** je geändertem Feld einen Logeintrag (`fieldName` mit Präfix `salesData.` / `admin.` / `shipTo.`, `oldValue`, `newValue`); unveränderte Felder (auch leer ↔ null) erzeugen keinen Eintrag.
- Sperre: Solange die Draft-Sperre gilt (letzte Änderung des Entwurfs jünger als `draft_lock_timeout` = 15 min, verlängert bei jeder Änderung), ist der Vorgang für andere Benutzer gesperrt – `draftEdit` → 409 `DRAFT_ALREADY_EXISTS`, PATCH auf fremden Entwurf → 403 `DRAFT_LOCKED_BY_ANOTHER_USER` – und die Schrittaktionen am aktiven Vorgang sind für alle gesperrt (Flags `false`, Aufruf → 409 `DRAFT_ALREADY_EXISTS`, siehe §5). **Nach Ablauf der Sperre** sind Schritte wieder erlaubt (ein verwaister Entwurf blockiert Kollegen nicht länger als 15 min); der Entwurf bleibt bestehen und kann vom Besitzer fortgesetzt werden – seine Aktivierung schreibt nur editierbare Felder, ein zwischenzeitliches Schrittergebnis (Status, Zuordnung) bleibt erhalten. Hat ein Schritt den aktiven Vorgang nach dem Anlegen des Entwurfs geändert (`modifiedAt` jünger als `DraftAdministrativeData.CreationDateTime`), trägt die Antwort der Aktivierung die Warnung `DRAFT_CHANGED_MEANWHILE` in `sap-messages`. Verwaiste Entwürfe werden nach `draft_deletion_timeout` = 7 Tage beim nächsten `draftEdit` entfernt (Konfiguration in `.cdsrc.json` → `fiori`).
- Aktivierung schreibt nur editierbare Felder: read-only/berechnete Werte im Draft-Payload (Kopie vom `draftEdit`) werden verworfen, damit sie zwischenzeitliche Änderungen des aktiven Vorgangs nicht überschreiben.
- Texte der Draft-Fehler (`DRAFT_*`, `ENTITY_LOCKED`) kommen aus `_i18n/messages*.properties` (EN/DE).

## 7. Mock-Verhalten (Phase 1)

Implementiert in `srv/monitor-service.js` + `srv/lib/status-machine.js`; der Service erreicht die Schrittlogik nur über die Backend-Schnittstelle `srv/backend/` (B-04: `loadCustomizing`, `executeStep`, `saveChanges`; Phase 1 `mock.js`, Auswahl über `cds.requires.backend.kind`). Mit E-15 wird diese Mock-Logik die Produktivlogik (B-02); nur die Stammdatenanlage kommt als Adapter auf `API_BUSINESS_PARTNER` hinzu (B-03).

Das Customizing (`ProcessSteps`, `ApprovalRules`, `Steps` je Sprache) liest der Service einmal und hält es im Speicher; Änderungen an den CSVs wirken erst nach einem Neustart (Phase 2: Tabellen in HANA je `backendSystem`, Pflege-App, Cache mit Invalidierung beim Sichern, B-06).

**Testdaten** (`test/data/*.csv`, nur Development-Profil; Customizing in `db/data`): mindestens ein Vorgang je Kombination

| # | processType | status | Besonderheit |
|---|---|---|---|
| 1 | CR_DEB | 000 | freigegeben, VKORG 2000 |
| 2 | CR_DEB | 000 | **nicht** freigegeben, VKORG 7050 |
| 3 | CR_DEB | 150 | Name enthält „FEHLER“ (CREATE schlägt erneut fehl) |
| 4 | CH_DEB | 000 | VKORG 2000, Debitor **ohne** CRM-Nummer (AP_MODIFY → STEP_ABORTED) |
| 5 | CH_DEB | 130 | |
| 6 | CR_AP | 000 | |
| 7 | CR_AP | 140 | |
| 8 | CR_WE | 010 | VKORG 7050, nicht freigegeben |
| 9 | CR_WE | 160 | |
| 10 | CH_AP | 997 | |
| 11 | CR_DEB | 899 | ohne Debitor (RESET → CR_DEB/120) |
| 12 | CH_DEB | 999 | Bestellung vorhanden, Volumen 12.500 EUR |
| 13 | CH_DEB | 000 | in Klärung, mit Kommentar |
| 14 | CR_DEB | 000 | VKORG 0001, Kreditkarte → automatisch freigegeben, Bestellung 3.400 EUR |
| 15 | CR_DEB | 120 | nach CNG_NEW, manuell freigegeben |
| 16 | CH_DEB | 110 | Zuordnung geändert, Feldänderungen im Protokoll |
| 17 | CH_DEB | 140 | Admin-Nachname „Fehlermann“ (AP_MODIFY schlägt erneut fehl) |
| 18 | CR_DEB | 000 | VKORG 7050, **nicht** freigegeben, 25.000 EUR, in Klärung |
| 19 | CR_AP | 000 | VKORG 7050, **nicht** freigegeben |
| 20 | CR_WE | 010 | VKORG 0001, freigegeben, Adresse in Auftrag verwendet |
| 21 | CR_WE | 999 | Warenempfänger 4200021 angelegt (RESET → 010) |
| 22 | CR_DEB | 998 | manuell erledigt, ohne Debitor (RESET → CR_DEB/120, R-17) |
| 23 | CH_DEB | 899 | abgelehnt, mit Debitor (RESET → CH_DEB/000) |
| 24 | CR_DEB | 999 | Debitor angelegt (RESET → CH_DEB/000) |
| 25 | CH_AP | 997 | VKORG 2000 |
| 26 | CH_DEB | 000 | für CNG_DEBI: BP 1000030 frei, 1000002 Rückfrage, 1000031 ohne Debitorrolle |

#1–#13 sind die Pflicht-Kombinationen (Tests referenzieren sie), #14–#26 Demo-Daten; Drehbuch: [08_demo_szenarien.md](08_demo_szenarien.md).

Customizing-CSV = Kopie der Systemtabellen (Stand 19.10.2026, siehe 01).

`waitingSince` in den Testdaten = `modifiedAt` des Vorgangs (#10 wartet am längsten).

`releaseReason` / `releaseLimit` in den Testdaten = Ergebnis der Freigabeprüfung gegen `ApprovalRules.csv` (manuell freigegebene Vorgänge: `MANUAL`, Limit der Regel bleibt) – F-25:

| # | releaseReason | releaseLimit | # | releaseReason | releaseLimit |
|---|---|---|---|---|---|
| 1 | NOT_REQUIRED | | 14 | CREDIT_CARD | 5000.00 |
| 2 | MANUAL_REQUIRED | | 15 | MANUAL | 5000.00 |
| 3 | CREDIT_CARD | 5000.00 | 16 | NOT_REQUIRED | |
| 4 | NOT_REQUIRED | | 17 | NOT_REQUIRED | |
| 5 | NOT_REQUIRED | | 18 | MANUAL_REQUIRED | |
| 6 | NOT_REQUIRED | | 19 | MANUAL_REQUIRED | |
| 7 | NOT_REQUIRED | | 20 | NOT_REQUIRED | |
| 8 | MANUAL_REQUIRED | | 21 | NOT_REQUIRED | |
| 9 | NOT_REQUIRED | | 22 | NOT_REQUIRED | |
| 10 | ALWAYS | | 23 | NOT_REQUIRED | |
| 11 | UNDER_LIMIT | 5000.00 | 24 | UNDER_LIMIT | 5000.00 |
| 12 | NOT_REQUIRED | | 25 | ALWAYS | |
| 13 | NOT_REQUIRED | | 26 | NOT_REQUIRED | |

Customizing-Währung = EUR; `releaseLimit` wird in der Währung des Vorgangs (`currency`) angezeigt. Phase 2 muss die Regelwährung mitführen.

**Mock-Stammdaten** (`test/data/hydac.custmon-MockBusinessPartners.csv`, nicht exponiert): BP-Nummer, Debitor, `hasCustomerRole`, `crmNumber`, `magentoCompany` – für BP-Prüfungen.
Wichtige BPs für Schritte mit BP-Eingabe: `1000030` (Debitor 4000030, frei → keine Rückfrage), `1000002` (Debitor 4000002, Magento-Company 999 → `CONFIRM_REQUIRED`), `1000003` / `1000031` (keine Debitorrolle → `BP_NOT_CUSTOMER`), jede andere Nummer → `BP_NOT_FOUND`.

**Simulation:**
- CREATE / CREATE_WE: Name enthält „FEHLER“ → Fehlerstatus + Meldung; sonst neue Nummern (Debitor 4xxxxxxx, BP 1xxxxxxx, AP 0xxxxxxxxx) und 999.
- AP_MODIFY: VKORG 2000 und Debitor ohne `crmNumber` → 422 `STEP_ABORTED`.
- `MOCK_LATENCY_MS` (env) verzögert jede Action, um Busy-Zustände zu testen.
- BP-Nummern werden ohne führende Nullen verglichen (`0001000002` = `1000002`).
- `Prefer: handling=strict` → Rückfrage als 412 (§5.3); ohne Header gilt die Rückfrage als bestätigt. Im Mock wie in Phase 2.
- Meldungstexte (Fehler, `sap-messages`, Protokoll) aus `_i18n/messages*.properties` (EN/DE), Sprache aus `Accept-Language`.
- `STEP_ABORTED` schreibt den Protokolleintrag (Typ `A`) in einer eigenen Transaktion nach dem Rollback.
- Profil `opa` (`npm run start:test`): Auth `dummy` (privilegierter Benutzer, alle Rollen, alle VKORG) für Headless-Browsertests.
- Entwürfe liegen in Phase 1 in der In-Memory-Datenbank und gehen bei jedem Neustart von `cds watch` verloren; ab Phase 2 ist HANA Cloud die persistente, führende Datenbank für Entwürfe und Vorgänge (02 §2, E-15).
- Mock-User für Sperrtests: `carol` (MonitorViewer + MonitorEditor, VKORG 0001/2000/7050).

## 8. Codelisten, Texte, Kritikalität (F-11, siehe [09](09_migration_fiori_elements.md) §4.5)

Fiori Elements leitet Farben/Icons aus Kritikalitätswerten (`UI.CriticalityType`) und Texte aus Codelisten ab. Die UI rechnet nichts mehr um (CLAUDE.md Regel 7); alle Werte kommen aus dem Service.

| Element | Quelle | Werte |
|---|---|---|
| `Statuses.criticality` | Customizing-CSV | 5 Information (Gruppe OPEN), 1 Negative (ERROR), 0 Neutral (REJECTED), 3 Positive (DONE) |
| `Requests.statusGroup` | `status.group` (on-read) | OPEN, ERROR, REJECTED, DONE – filterbar (`$filter=statusGroup eq 'OPEN'`), Wertehilfe `StatusGroups` |
| `Requests.statusCriticality` | `status.criticality` (on-read) | wie `Statuses.criticality`; sortierbar |
| `Requests.rowCriticality` | `status.group`, `orderExists` (on-read) | Zeilen-Highlight: 1 bei Fehler (rot, hat Vorrang auch bei Bestellung), sonst 5 bei Bestellung (blau), sonst 0 |
| `Requests.priority` | `status.group` (on-read) | Arbeitsvorrat-Priorität: ERROR 1, OPEN 2, REJECTED 3, DONE 4; Standardsortierung `priority asc, waitingSince asc` |
| `Requests.releaseState` | `released` + `releaseProcedure` (stored, neu berechnet bei UPDATE) | NOT_RELEASED (nicht freigegeben), NOT_REL / AUTOMATIC / MANUAL (freigegeben); Text über `releaseStateRef` aus `ReleaseStates` |
| `Requests.releaseCriticality` | `released` (on-read) | 3 freigegeben, 2 nicht freigegeben |
| `Requests.releaseReason` | gespeichert, gesetzt von der Freigabeprüfung (Statusmaschine `checkRelease`), RELEASE und CNG_NEW (§5.2) | Grund-Code (Tabelle unten); filterbar, Wertehilfe `ReleaseReasons`; read-only |
| `Requests.releaseReasonRef` | unmanaged Assoziation auf `ReleaseReasons` | Text des Freigabegrunds (`$expand=releaseReasonRef`), `Common.Text` auf `releaseReason` |
| `Requests.releaseLimit` | gespeichert, Limit der angewandten Regel (nur wenn > 0, sonst `null`; RELEASE lässt es unverändert) | `Decimal(15,2)`, `@Measures.ISOCurrency: currency`; read-only |
| `Requests.waitingSince` | gespeichert, beim Anlegen `$now` (`@cds.on.insert`), danach gesetzt von Schritten mit Zustandsänderung (§5.2) | Zeitpunkt der letzten Zustandsänderung; nie leer, ein neuer Vorgang sortiert also nicht vor alle anderen; sortierbar (`$orderby=waitingSince`), read-only |
| `Requests.waitingText` | `waitingSince` (virtuell, beim Lesen und in der Aktionsantwort berechnet) | Texte `WAITING_NOW` (< 1 min, auch Zeitpunkt in der Zukunft), `WAITING_MINUTES` `{0} min`, `WAITING_HOURS` `{0} h`, `WAITING_DAY` „1 Tag“, `WAITING_DAYS` `{0} Tage` (abgerundet) aus `_i18n/messages*.properties` je `Accept-Language`; `null` ohne gültiges `waitingSince`. `@UI.HiddenFilter`; `$filter`/`$orderby` auf virtuelle Felder → 400 |
| `Requests.nextStep` | Statusmaschine (virtuell, beim Lesen und in der Aktionsantwort berechnet, §4.1) | Schrittcode nach W-1 oder `null` (W-2); `@UI.Hidden`; `$filter`/`$orderby` → 400 |
| `Requests.nextStepText` | `nextStep` + `Steps.text` (virtuell) | lokalisierter Schritttext je `Accept-Language`, `null` ohne Empfehlung; `@UI.HiddenFilter`; `$filter`/`$orderby` → 400 |
| `Requests.processTypeRef` | unmanaged Assoziation auf `ProcessTypes` | Text der Prozessart (`$expand=processTypeRef`), `processType` bleibt Enum |
| `titleRef`, `countryRef`, `languageRef` an `Requests`, `ContactPersons` (Anrede, Sprache), `ShipToParties` (Land) | unmanaged Assoziationen auf `Titles`, `Countries`, `Languages` (F-31, W-09) | Text zum Schlüssel (`$expand=titleRef`), auch im Entwurf; die Felder bleiben `String` und editierbar, ein unbekannter Schlüssel wird gespeichert und ohne Text angezeigt (keine Integritätsprüfung) |
| `LogEntries.criticality` | `messageType` (on-read) | S 3, W 2, E/A 1, I 5 |

Alle Elemente sind read-only; Texte folgen `Accept-Language` wie bei den übrigen Codelisten.

**Sprachabdeckung (Phase 1):** Feldbezeichner (`_i18n/i18n*`), Meldungen und `waitingText` (`_i18n/messages*`) sowie die Codelisten `ProcessTypes`, `StatusGroups`, `ReleaseStates`, `ReleaseReasons`, `Titles`, `Countries` und `Languages` gibt es nur in EN und DE. `Statuses` ist zusätzlich in FR/IT, `Steps` in FR/IT/NL/SV gepflegt (übernommen aus dem Customizing). Für jede andere Sprache fällt jeder Text einzeln auf EN zurück; eine Antwort mit `Accept-Language: fr` mischt daher z. B. einen französischen `nextStepText` mit englischem `waitingText` und englischem `releaseReason`-Text. Das ist bekannt: die App ist zweisprachig EN/DE angelegt (CLAUDE.md Regel 4); weitere Sprachen sind ein Backlog-Thema.

**Anrede, Land, Sprache (F-31, W-09):** Phase 1 mit Beispielwerten in `db/data` (alle Schlüssel der Testdaten plus gängige Werte). Phase 2: die Werte je Backend-System kommen aus HANA-Codelisten, die mit B-06 gepflegt werden – nicht zur Laufzeit aus S/4. Die Codelisten der Vertriebsdaten (Kundengruppe, Verkaufsbüro, Verkäufergruppe, Verkaufsbezirk …) folgen, sobald HYDAC die Werte liefert (F12).

**Freigabegründe (`ReleaseReasons`, W-7)** – je ein Code pro Zweig der Freigabeprüfung (01 §4) plus manuelle Freigabe:

| Code | Bedingung | `released` / `releaseProcedure` | `releaseLimit` | Text (DE) |
|---|---|---|---|---|
| `ALWAYS` | Prozessart CH_AP | true / NOT_REL | null | Keine Freigabe nötig (Ansprechpartner-Änderung) |
| `NO_RULE` | kein Customizing-Eintrag zu Prozessart/Quelle/VKORG | false / null | null | Kein Customizing-Eintrag |
| `NOT_REQUIRED` | Regel mit `notRequired` | true / NOT_REL | null | Nicht erforderlich (Customizing) |
| `CREDIT_CARD` | Regel mit `creditCard` und Kreditkartenzahlung | true / AUTOMATIC | Limit (> 0) | Kreditkartenzahlung |
| `UNDER_LIMIT` | 0 < Volumen ≤ Limit | true / AUTOMATIC | Limit | Bestellvolumen innerhalb des Limits |
| `OVER_LIMIT` | Limit > 0, Volumen > Limit | false / null | Limit | Bestellvolumen über Limit |
| `NO_VOLUME` | Limit > 0, kein Bestellvolumen | false / null | Limit | Kein Bestellvolumen |
| `MANUAL_REQUIRED` | Regel ohne Limit und ohne passende Kreditkarte (z. B. VKORG 7050) | false / null | null | Manuelle Freigabe vorgeschrieben (Customizing) |
| `MANUAL` | im Monitor freigegeben (RELEASE) | true / MANUAL | unverändert | Manuell freigegeben |

**Labels, Texte, Wertehilfen, Suche (F-15, `srv/monitor-annotations.cds` – Vertragsbestandteil, E-13):**

| Was | Annotation | Quelle |
|---|---|---|
| Feldbezeichner (`Common.Label`) aller Elemente und Aktionsparameter | `@title: '{i18n>field.*}'` / `'{i18n>param.*}'` | `_i18n/i18n.properties` (EN), `_i18n/i18n_de.properties`; `$metadata` folgt `Accept-Language` |
| Aktionsbezeichner | `{i18n>action.*}` (Layout-Annotation in der App referenziert sie) | dieselben Bundles |
| Status-/Statusgruppen-/Prozessart-/Freigabetext | `Common.Text` + `TextArrangement #TextOnly` auf `status_code`, `statusGroup`, `processType`, `releaseState`, `releaseReason` | `Statuses.text`, `StatusGroups.text` (über `status/groupRef`, unmanaged Assoziation `Statuses.groupRef`), `ProcessTypes.text` (über `processTypeRef`), `ReleaseStates.text` (über `releaseStateRef`), `ReleaseReasons.text` (über `releaseReasonRef`) |
| Anrede-/Land-/Sprachtext | `Common.Text` + `TextArrangement #TextFirst` („Firma (0003)“) auf `title`, `country`, `language` (Vorgang), `title`, `language` (Ansprechpartner), `country` (Warenempfänger) | `Titles.text`, `Countries.text`, `Languages.text` (über `titleRef`, `countryRef`, `languageRef`) – F-31 |
| Wertehilfen mit festen Werten | `Common.ValueListWithFixedValues` + `Common.ValueList` auf `status_code`, `processType`, `statusGroup`, `releaseReason`, `title`, `country`, `language` | `Statuses`, `ProcessTypes`, `StatusGroups`, `ReleaseReasons`, `Titles`, `Countries`, `Languages` |
| Wertehilfen VKORG / Quelle | `Common.ValueList` auf `salesOrganization`, `source` | `SalesOrganizations`, `Sources` (§3) |
| Wertehilfe Geschäftspartner (B-05) | `Common.ValueList` auf dem Parameter `businessPartner` von `assignExistingCustomer` und `changeCustomerAssignment` (InOut `businessPartner`, Anzeige Name, Debitor, Debitorrolle, Magento-Company); `BusinessPartners` mit `@cds.search` auf Nummer, Name, Debitor | `BusinessPartners` (Phase 1: Mock-BPs; Phase 2: Abfrage über `API_BUSINESS_PARTNER` des Backends des Vorgangs plus lokale Magento-Zuordnung, gleiche Elemente, [10](10_s4_schnittstelle.md) §3.1). Alle Benutzer dürfen lesen (Stammdaten, keine VKORG-Einschränkung); Prüfung der Eingabe bleibt im Schritt (`BP_NOT_FOUND`, `BP_NOT_CUSTOMER`) |
| Volltextsuche | `@cds.search: { name, name2, magentoCompany }` | `$search` der Liste |
| Hilfsfelder | `@UI.Hidden` auf `statusCriticality`, `rowCriticality`, `releaseCriticality`, `editHidden`, `LogEntries.criticality` | nur für Kritikalität/Sichtbarkeit, nicht als Feld sichtbar |

`_i18n/messages*.properties` bleibt das Bundle für Fehler-, `sap-messages`- und Protokolltexte.
