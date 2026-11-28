# Classic Byte — Architecture Decision Register

**Document status:** Approved by Joe; authoritative architecture register  
**Version:** 1.0.1  
**Prepared:** 28 November 2026  
**Project:** Classic Byte  
**Repository:** night-joe/classic-byte  
**Branch:** docs/architecture-decision-register-draft  
**Canonical filename:** classic-byte-architecture-decision-register.md

> **Authority note:** Joe approved this register on 28 November 2026. It consolidates the decisions approved in Phase 1.1–1.6 and the 74 recommendations approved across the seven Phase 1.7 architecture reviews. It records architectural commitments and implementation constraints; it is not, by itself, an implementation specification or permission to change application code. The implementation specification and any application changes remain separately gated.

---

## 1. Document control

### 1.1 Purpose

This document is the architectural source of truth for Classic Byte. It preserves what was decided, why it was decided, what implementation must respect, and which questions remain open.

It exists to prevent architectural decisions from being lost across long conversations, implementation batches, repository changes, or agent hand-offs.

### 1.2 Scope

The register covers:

- Phase 1.1 — Core Literary Entities.
- Phase 1.2 — Relationship Architecture.
- Phase 1.3 — Literary Taxonomy.
- Phase 1.4 — Dates & Chronology.
- Phase 1.5 — Sources, Provenance & Copyright.
- Phase 1.6 — Consolidated Schema & Validation.
- Phase 1.7 — Seven architecture reviews and their 74 approved recommendations.
- Cross-cutting constraints, migration requirements, implementation dependencies, and deferred decisions.

It does not define every physical JSON field, database table, API endpoint, frontend component, or deployment change. Those belong in a separately reviewed implementation specification.

### 1.3 Approval status

| Area | Status |
|---|---|
| Phase 1.1–1.6 architecture batches | Approved |
| Phase 1.7 Review 1 — Entity Consistency | Approved |
| Phase 1.7 Review 2 — Relationships & Cardinality | Approved |
| Phase 1.7 Review 3 — Taxonomy Consistency | Approved |
| Phase 1.7 Review 4 — Dates & Chronology | Approved |
| Phase 1.7 Review 5 — Provenance, Sources & Evidence | Approved |
| Phase 1.7 Review 6 — Copyright, Rights & Licensing | Approved |
| Phase 1.7 Review 7 — Validation, Integrity & Migration Readiness | Approved |
| This consolidated register | Approved by Joe on 28 November 2026; authoritative architecture register |
| Physical implementation specification | Not started / separately gated |

### 1.4 Decision-state vocabulary

- **Approved:** Explicitly accepted by the project owner. Implementation must respect it unless it is formally amended.
- **Draft:** Proposed in this register but not yet approved as a new architectural decision.
- **Deferred:** Deliberately left for a later design or implementation phase.
- **Rejected:** Considered and not accepted.
- **Superseded:** Replaced by a later approved decision. The earlier record remains in the history.

### 1.5 Distinguish architecture from implementation

Three categories must not be conflated:

1. **Approved architectural decision:** A model rule, invariant, constraint, or principle explicitly accepted.
2. **Implementation recommendation:** A suggested technical approach to satisfy an approved decision. It may require technical review before adoption.
3. **Deferred technical choice:** A detail intentionally left open, such as a specific library, storage layout, or code-level implementation.

A recommendation to use a central reference resolver, for example, does not approve a particular JavaScript package or database design.

### 1.6 Change control

- Preserve original decision IDs.
- Never silently delete or rewrite an approved decision.
- Amendments must identify the affected decision IDs, explain the reason, and record the new approval state.
- If two decisions appear to conflict, record the conflict and resolve it explicitly; do not silently choose one.
- Implementation changes that affect an architectural invariant must be checked against this register.
- This register must be updated when an approved architectural decision changes, not merely when code changes.

---

## 2. Executive architecture overview

### 2.1 Architectural intent

Classic Byte is an interactive digital library for literary works, with a public-facing reading experience and a richer underlying model capable of supporting works across periods, languages, cultures, forms, publication histories, translations, and editions.

The architecture should preserve literary and bibliographic distinctions without forcing the public website to expose the full complexity of the research model.

### 2.2 Core principles

1. **Separate the literary creation from its textual realisations and published embodiments.** Work, Expression, Manifestation, and Item are distinct conceptual entities.
2. **Model people and organisations explicitly.** Agents connect to literary entities through Contributions and controlled roles.
3. **Treat relationships as first-class data.** Direction, cardinality, role compatibility, and cycle rules matter.
4. **Use controlled taxonomy where consistency matters, and flexible tags where discovery benefits from editorial freedom.**
5. **Represent dates as claims with precision and uncertainty.** Do not fabricate exact dates from vague historical descriptions.
6. **Keep evidence and claims connected.** Source identity, provenance, verification, confidence, and contradiction are separate concerns.
7. **Assess rights at the correct scope and jurisdiction.** Public-domain status is not a universal property inherited automatically by every translation, edition, scan, or image.
8. **Validate in layers.** Structural validity, factual verification, editorial readiness, rights clearance, and publication eligibility are not interchangeable.
9. **Migrate incrementally and reversibly.** Preserve existing content, identifiers, URLs, and the working site.
10. **Keep the internal model richer than the frontend contract.** The public application should receive a stable, publishable representation rather than needing to understand every internal assertion.

### 2.3 Conceptual entity map

The central literary chain is:

- Work — abstract literary creation.
- Expression — a particular textual or otherwise intellectual realisation of a Work.
- Manifestation — a published or issued embodiment of one or more Expressions.
- Item — an individual physical or digital copy of a Manifestation.

Supporting entities include Agent, Contribution, TaxonomyScheme, ClassificationConcept, EntityClassification, Source, ProvenanceAssertion, RightsAssertion, RightsInstrument, RightsClearance, DateAssertion, Asset, EntityRelation, ExpressionManifestation, ExpressionComponent, TransformationActivity, and VerificationEvent.

This is a conceptual model. It does not require every concept to become a separate physical file or database table in the first implementation.

---

## 3. Phase 1.1 — Core Literary Entities

**Status: Approved**

### 3.1 Work

A Work represents the abstract literary creation, independent of any particular translation, revision, edition, scan, or copy.

Examples include a poem as a literary creation, a sonnet, or an anthology considered as an independent compilation.

### 3.2 Expression

An Expression represents a particular intellectual or textual realisation of a Work.

Examples:

- The original-language text.
- A translation.
- A meaningful authorial revision.
- A substantially revised textual version.
- A transcription where the transcription represents a meaningful distinct textual realisation.

A translation or meaningful revision is a distinct Expression of the same Work. An unchanged reprint is not a new Expression.

### 3.3 Manifestation

A Manifestation represents a published embodiment or edition of one or more Expressions.

A distinct bibliographic edition receives its own Manifestation record. A reprint or reissue that does not have a distinct bibliographic identity is recorded as a publication event rather than automatically creating a new Manifestation.

### 3.4 Item

An Item represents an individual copy of a Manifestation, physical or digital.

Item is a valid conceptual entity but is not mandatory for every poem, edition, or digital text in the initial implementation.

### 3.5 Agent

An Agent represents an individual, group, collective, institution, or organisation that participates in the creation, translation, editing, publication, preservation, or transmission of literary material.

Pseudonyms are names associated with an Agent; they do not automatically create duplicate Agent identities.

Anonymous or unknown contributors must not be represented by fabricated people.

### 3.6 Contribution

A Contribution connects one Agent to one target entity through a role.

Conceptual fields include:

- agentId
- targetType
- targetId
- role
- sequence
- attributionStatus
- creditText
- notes

Attribution states include confirmed, traditional, disputed, and uncertain.

Contribution roles must be compatible with the target entity type. Examples include author/co-author/traditional attribution at Work level; translator or revising translator at Expression level; editor at Expression or edition level; compiler/anthologist; publisher; digitiser; and transcriber.

### 3.7 Source

A Source is a reusable record for a bibliographic publication, archival resource, digital text, digital object, scholarly work, institutional reference, official record, or oral source.

Source identity must be independent of a particular access URL. A changed or dead URL must not erase the identity of the source.

### 3.8 ProvenanceAssertion

A ProvenanceAssertion records the evidential basis for a claim about an entity or another assertion.

It connects a subject and property/claim to a Source and, where possible, a precise locator, method, agent or process, confidence, verification state, and notes.

### 3.9 RightsAssertion

A RightsAssertion records a rights-related claim about a specific Work, Expression, Manifestation, Item where relevant, Asset, or collection/compilation.

Rights assertions are scoped. Rights status does not propagate automatically from a Work to every translation, edition, scan, image, or digital asset.

### 3.10 Asset

An Asset is a digital resource that may represent, reproduce, or derive from an Item, Expression, Manifestation, or other entity. Examples include scans, photographs, cover images, audio, and generated share images.

An Asset is distinct from an Item. An Item is a copy of a Manifestation; an Asset is a digital resource that may represent or derive from an Item or other entity.

### 3.11 Conceptual richness versus implementation weight

The conceptual model may contain entities and distinctions that are not all implemented as separate physical records in the first release. The implementation must preserve the distinctions and avoid irreversible modelling shortcuts, while using a proportionate physical representation.

---

## 4. Phase 1.2 — Relationship Architecture

**Status: Approved**

### 4.1 Work–Expression

- Work to Expression: one-to-many.
- Every Expression belongs to exactly one Work.
- A Work may temporarily have zero known Expressions while in draft or research state.
- A published text-bearing Work should have at least one Expression.

### 4.2 Expression–Manifestation

Expression and Manifestation have a many-to-many conceptual relationship.

The association is represented by ExpressionManifestation and may include:

- expressionId
- manifestationId
- inclusionRole
- pageStart
- pageEnd
- notes

This permits one edition to contain multiple Expressions and one Expression to appear in multiple editions.

### 4.3 Manifestation–Item

A Manifestation may have many Items. Each Item belongs to its corresponding Manifestation.

An Item denotes a particular copy of a Manifestation; an Asset denotes a managed digital resource that represents or derives from an entity. For example, a scan may be represented as an Item, with its image or PDF file recorded as an Asset; a generated cover image is an Asset, not an Item. When a digital resource also has copy identity, represent both roles and their relationship instead of collapsing the concepts.

### 4.4 Anthologies and component texts

An anthology may be modelled as an independent Work when it has its own identity as a compilation. It may have its own Expressions and Manifestations.

ExpressionComponent records the inclusion of component Expressions within an anthology Expression. Conceptual fields include component Expression, containing Expression, sequence, section, page reference, component role, and notes.

Use Work-level `partOf` only when asserting an intellectual relationship between a component Work and the compilation Work. Use ExpressionComponent for actual textual inclusion in a particular anthology Expression. Do not create both automatically; neither relationship substitutes for the other.
This avoids pretending that the anthology's text is simply one undifferentiated poem.

### 4.5 Expression-to-Expression relationships
Expression relationships are directed. The subject is the newer or derived Expression; the object is its source Expression.

Controlled relationship types include:

- translationOf
- revisedFrom
- derivedFrom
- abridgedFrom
- transcribedFrom

Translations remain Expressions of the same Work. Substantial adaptations may instead be separate Works, linked through a Work-level adaptationOf or basedOn relationship.

### 4.6 Work-to-Work relationships

Use a controlled vocabulary for Work relationships, including:

- adaptationOf
- basedOn
- inspiredBy
- partOf
- sequelTo
- prequelTo

Store a canonical direction. Inverse display labels should be derived rather than independently stored as duplicate facts.

### 4.7 Agent–Contribution

Each Contribution has one Agent, one target, and one role. Role compatibility is constrained by target type.

Unknown contributor attribution is represented as unresolved or unknown attribution, not as an invented Agent record.

### 4.8 Taxonomy relationships

Taxonomy hierarchy is distinct from entity classification assignment. A concept may have broader/narrower relationships; an entity receives one or more assignments through EntityClassification.

### 4.9 Relationship integrity

Relationship validation must check:

- Endpoint entity types.
- Required cardinality.
- Direction.
- Role compatibility.
- Duplicate relationships.
- Permitted and prohibited cycles.
- Required references.
- Correction and supersession history.

Cycle prohibition is relationship-specific. Translation, revision, and derivation chains require cycle checks; the system must not prohibit all graph cycles indiscriminately.

### 4.10 Relationship correction history

Corrections and supersession must preserve history. A corrected relationship should not erase the fact that an earlier assertion existed.

---

## 5. Phase 1.3 — Literary Taxonomy

**Status: Approved**

### 5.1 Seven formal classification schemes

1. Literary Genres.
2. Literary Forms.
3. Literary Movements.
4. Historical Periods.
5. Themes & Motifs.
6. Literary Techniques.
7. Cultural & Geographical Traditions.

Hashtags are a separate discovery mechanism, not an eighth formal taxonomy scheme.

### 5.2 Genre and form

Genre and form are distinct classification dimensions. Definitions and scope notes should explain boundaries. Some concepts are contested and should be documented as such rather than presented as universally settled.

### 5.3 Movements and historical periods

Literary movements and historical periods remain separate schemes.

Movement assignments may be multiple, interpretive, and evidence-supported. Historical periodisation must be culturally and geographically contextualised; no single Eurocentric chronology should be imposed globally.

### 5.4 Themes and motifs

- Theme: an abstract idea or concern explored in a work.
- Motif: a recurring image, object, pattern, or element.

They must not be collapsed into one undifferentiated category.

### 5.5 Literary techniques

Techniques should be grouped by function, including rhetorical, sound/prosodic, structural, and narrative techniques. Language applicability should be recorded where a technique depends on a particular linguistic system.

### 5.6 Cultural and geographical traditions

Scheme 7 supports both literary tradition and geographical context as distinct internal concept kinds. They must not be conflated merely because both concern culture or place.

Multiple traditions and cultural contexts may apply to one Work.

### 5.7 ClassificationConcept and EntityClassification

A ClassificationConcept has a stable ID, preferred label, alternative labels, translated labels where applicable, definition, scope note, primary scheme, broader/narrower relationships, sources, and editorial notes.

EntityClassification connects a Work, Expression, or other appropriate entity to a concept. Interpretive assignments may include evidence and confidence.

### 5.8 One primary scheme and cross-scheme mappings

Each concept belongs to one primary scheme. Where a concept relates to another scheme, use explicit cross-scheme mappings rather than duplicating the concept.

Concept hierarchy may be polyhierarchical where justified.

### 5.9 Labels and multilingual taxonomy

Distinguish preferred labels, alternative labels, translated labels, and related concepts. A translated label is not automatically an equivalent concept.

### 5.10 Hashtags

- Hashtags remain separate from controlled taxonomy.
- Public tags are editorially curated initially.
- Tags are normalised; the display layer adds the # prefix.
- Tags do not substitute for author, language, date, genre, or form metadata.
- Recurrent tags may be promoted to controlled concepts.
- Personal user tags, if introduced, remain separate from global editorial tags.

### 5.11 Standards reference

SKOS may inform concept organisation and mapping vocabulary. The approval does not commit Classic Byte to implementing RDF or a full SKOS stack.

---

## 6. Phase 1.4 — Dates & Chronology

**Status: Approved**

### 6.1 Date model

Dates are represented as assertions about events, not as one ambiguous year field attached to an entire literary record.

Composition, first publication, edition publication, translation, revision, digitisation, and source access are distinct events.

### 6.2 Controlled event vocabulary

Examples by entity:

- Work: composition began, composition completed, first performance, earliest attestation.
- Expression: translation completed, revision completed, first documented, transcription/editorial preparation.
- Manifestation: publication, first printing, reprint/reissue.
- Item/Source: document created, digitised, digital publication, accession.
- Agent: birth, death, career events.
- Movement/Period: emergence, flourishing, decline, end.

### 6.3 DateAssertion

Conceptual fields include:

- assertionId
- subjectType and subjectId
- eventType
- dateValue
- calendarSystem
- originalDateText
- normalizedDate
- evidenceConfidence
- assertionStatus
- sourceReferences
- editorialNotes

Date precision and evidence confidence are separate dimensions.

### 6.4 EDTF profile

Use a documented **custom EDTF Level 1 subset**, not a claim of full EDTF Level 1 conformance.

Initial supported forms:

- Year, month, and day precision.
- Approximate and uncertain qualifiers.
- Intervals.
- Negative years.
- Unspecified digits.
- Open-ended intervals.

Defer seasons, extended years, and Level 2 date sets or complex qualifiers.

Preserve original source wording and calendar information. Store a canonical date representation and an internal chronological sort value where required.

### 6.5 BCE/CE and year numbering

Historical display uses BCE/CE and does not display a year zero. Internal sorting may use astronomical year numbering, where year zero corresponds to 1 BCE, to maintain correct chronology.

Conversion rules must be explicit and tested.

### 6.6 Calendar handling

Preserve the original calendar date when known. Store a normalised Gregorian date only when the conversion is reliable and its method/certainty can be recorded.

Do not build a comprehensive global calendar conversion engine in the initial implementation.

### 6.7 Competing date claims

Preserve competing date assertions. A preferred editorial claim may be designated, but alternatives and their evidence remain available.

Do not merge distinct claims into a single range unless that is justified by the evidence.

### 6.8 Historical period descriptions

Descriptions such as “early nineteenth century” remain textual or use a documented editorial convention. Do not invent an exact year or interval simply to make a timeline render.

Historical period descriptions are distinct from exact date ranges.

### 6.9 Timeline behaviour

- Exact dates may use point placement.
- Approximate and uncertain dates must be visibly qualified.
- Intervals may be represented as spans.
- Broad periods may be grouped.
- Unknown dates remain unpositioned.
- Do not use the midpoint of a wide or uncertain interval as if it were a known date.
- Overlapping uncertain ranges must not be presented as definitively ordered.
- Composition and publication chronologies should be distinguishable.

---

## 7. Phase 1.5 — Sources, Provenance & Copyright

**Status: Approved**

### 7.1 Central Source registry

Maintain a shared Source registry. Distinguish source creators, publishers, repositories, and hosting platforms.

Source categories include bibliographic publication, archival resource, digital text, digital object, scholarly research, institutional reference, official record, and oral source.

A Source is not merely a URL. Preserve source identity independently of access location.

### 7.2 Claim-level provenance

Provenance should attach to a specific claim or assertion, not merely to an entire literary record.

A ProvenanceAssertion may include subject type/ID, property, claim value or structured claim reference, Source ID, locator, method, agent/process, confidence, verification status, and notes. It must identify the specific claim it supports, contradicts, qualifies, or contextualises. When a claim has its own assertion record, such as a DateAssertion or RightsAssertion, reference that assertion; otherwise identify the subject and property/claim. Provenance records evidence about a claim; they do not themselves establish its truth. Keep current review status with the claim and record review history through VerificationEvent.

### 7.3 Evidence relationships

Support evidence relationships such as:

- supports
- contradicts
- qualifies
- providesContextFor
- derivedFrom

Contradictory evidence does not automatically prove the opposite claim. Supporting and contradictory evidence must both be preservable.

### 7.4 Source suitability

Source evaluation is claim-category specific, not a single global reliability score. Descriptive source categories such as primary, scholarly secondary, institutional, general, and informational/unverified are not absolute rankings.

A source may be strong for an edition's publication details but unsuitable for an author's biography, for example.

### 7.5 TransformationActivity

Record meaningful textual transformations, including:

- digitisation
- OCR
- transcription
- OCR correction
- spelling/punctuation normalisation
- line-break restoration
- editorial revision
- translation
- text comparison

Conceptual fields include activityId, type, input, output, performedBy, performedAt, method, changesSummary, reviewStatus, and notes.

Distinguish mechanical correction from editorial normalisation and substantive textual alteration. Each transformation must remain traceable to its exact input and output text versions; later edits must not overwrite the only record of prior text. Quote and line locators must identify the Expression version they refer to and be rechecked when that version changes.

### 7.6 Structured locators

Support page, page range, chapter, section, line, stanza, paragraph, manuscript folio, image sequence, timestamp, URL fragment, and archival reference locators as appropriate.

Keep bibliographic citation, evidence locator, attribution, and access URL distinct.

### 7.7 Source availability and URL history

Preserve canonical IDs, canonical/access URLs, alternate URLs, repository IDs, archive snapshots, last-checked date, and availability status where useful.

A dead URL does not erase the Source record.

### 7.8 Verification, confidence, and source evaluation

These are separate concepts:

- Verification status describes the review state of a claim.
- Evidence confidence describes confidence in the claim.
- Source evaluation describes the source's suitability for a particular claim category.

A claim may be verified as disputed. Verification does not mean that a disputed claim becomes true.

### 7.9 Rights are jurisdiction-specific

Copyright and related rights are territorial. A rights determination must identify its jurisdiction and legal basis. Do not assume that a work is public domain worldwide because it is public domain in one country.

General treaty minimums and national term rules are not a substitute for claim-specific analysis. Special categories, publication dates, joint authorship, anonymous/pseudonymous works, and other statutory rules may affect the result.

### 7.10 RightsAssertion scope

Rights assertions may apply to Work, Expression, Manifestation, Item where relevant, Asset, or Collection/compilation.

Rights must not automatically propagate from a Work to its translations, revisions, editions, scans, illustrations, cover images, or other assets.

### 7.11 Public-domain legal basis

Record the basis for a public-domain determination, such as:

- termExpired
- notProtectedUnderApplicableLaw
- officialWorkExclusion
- publicDomainDedication
- otherLegalBasis
- unknown

A Public Domain Mark is a label, not a licence or dedication. CC0 is a dedication/waiver tool; it is not interchangeable with a Public Domain Mark.

### 7.12 Copyright-term facts and assumptions

Where relevant, preserve facts used in a term assessment:

- author death date
- last surviving joint author's death date
- first lawful publication
- creation date
- anonymous/pseudonymous status
- identity disclosure
- employment/commissioning facts
- legal category
- applicable term rule
- calculation method and notes

Do not build a global automated copyright calculator in the initial implementation.

### 7.13 Separate assessment of translations, revisions, editions, and assets

Original works, translations, meaningful revisions, editorial contributions, anthology compilations, illustrations, scans, and other assets may have distinct rights positions.

A faithful reproduction of a public-domain text may or may not attract separate protection depending on jurisdiction and originality. Repository terms or access conditions are not automatically copyright ownership.

### 7.14 RightsInstrument

Introduce a structured RightsInstrument for licences, permissions, dedications, or waivers.

Conceptual fields include instrumentId, type, name, version, licence URI, grantor, grantee, scope, territories, start/end dates, conditions, evidence, and notes.

Record permitted acts such as display, reproduction, distribution, and adaptation.

For Creative Commons, record the exact licence version and legal code. Do not assume that a NonCommercial condition is satisfied merely because the project is personally operated or not monetised; intended use and licence wording matter.

### 7.15 Moral rights

Record moral rights and attribution obligations separately from economic copyright. Their existence, waiver, and enforceability may vary by jurisdiction.

### 7.16 RightsClearance and publication eligibility

Rights clearance is distinct from legal protection status.

Clearance states:

- cleared
- conditionallyCleared
- pendingReview
- blocked
- withdrawn

Unknown must never silently mean cleared.

At publication time, assess every included component—such as the main text, third-party excerpts or quotations, annotations, images, and other Assets—against its rights scope, territory, and intended use. Clearance of a parent Work or page does not automatically clear separately sourced material. For excerpts, retain the source text or edition and locator where available, and assess the authorization or applicable exception for that use. The policy and physical representation for these checks remain subject to later design.

### 7.17 Corrected rights dimensions

Do not mix unlike concepts in one enum. Separate:

- **Protection status:** protected, publicDomain, disputed, unknown.
- **Rights category:** economic copyright, moral rights, related rights, database rights.
- **Rights-holder status:** identified, unknown, unlocatable, disputed.
- **Authorisation:** licence, permission, dedication, none recorded.
- **Access restrictions:** restricted, conditional, unrestricted.
- **Publication clearance:** cleared, pending, blocked, withdrawn.

An orphan work is not automatically public domain.

### 7.18 Rights-review history

Preserve rights-review events and reassessment history. A later change in law, evidence, territory, asset, or intended use must not silently overwrite the previous assessment.

### 7.19 Current Classic Byte content implication

The existing project records public-domain jurisdiction and source/edition information. The Frost poems are currently labelled public domain in the US and India, not worldwide; their life-plus-70 jurisdiction status is separately noted. The architecture must preserve this jurisdiction-specific approach.

Existing legacy rights flags are evidence to review, not automatic proof of clearance under the new model.

---

## 8. Phase 1.6 — Consolidated Schema & Validation

**Status: Approved**

### 8.1 Separate entity schemas

Use separate schemas for each entity type with shared conventions. Do not create one enormous universal schema for every record.

### 8.2 Stable identifiers and slugs

- Entity IDs are stable and immutable.
- IDs are independent of titles and slugs.
- Slugs are URL identifiers and may be preserved for compatibility.
- A title change must not require an entity ID change.

### 8.3 Schema versioning

Use a top-level schema version, initially proposed as 1.0.0, with semantic versioning and documented migration rules.

Schema version, validator version, migration version, and publication profile are separate versioned concepts.

### 8.4 Validation outcomes

Three severities are approved:

- **Error:** Invalid or structurally inconsistent data; blocks the relevant operation.
- **Warning:** Potential issue requiring editorial attention.
- **Info:** Non-blocking observation or recommendation.

Only errors block by default. Publication-specific gates may impose additional requirements.

### 8.5 Explicit unknown and uncertain states

Use explicit unknown, uncertain, disputed, or unresolved states where appropriate. Do not fabricate placeholder facts to satisfy required fields.

### 8.6 Conceptual entity registry

The conceptual registry includes:

- Work
- Expression
- Manifestation
- Item
- Agent
- Contribution
- TaxonomyScheme
- ClassificationConcept
- EntityClassification
- Source
- ProvenanceAssertion
- RightsAssertion
- DateAssertion
- Asset
- EntityRelation
- ExpressionManifestation
- ExpressionComponent
- VerificationEvent

Review 6 additionally introduces RightsInstrument and RightsClearance. Review 5 introduces TransformationActivity as a conceptual activity record.

### 8.7 Gradual migration

Migrate the existing 11 records incrementally. Preserve existing slugs, URLs, text, and user-facing behaviour. Map legacy metadata, enrich evidence and rights information, update extraction/validation tooling as required, and migrate in batches with compatibility checks.

The conceptual model may be richer than the physical JSON implementation. The implementation should avoid unnecessary complexity while retaining the approved distinctions.

---

## 9. Phase 1.7 — Architecture review action register

All 74 recommendations below were explicitly approved. Original IDs and priorities are preserved.

### 9.1 Review 1 — Entity Consistency

**Status: Approved · 7/7 recommendations**

| ID | Priority | Approved recommendation |
|---|---|---|
| R1-01 | As recorded | Clarify reprint versus new Manifestation. A reprint/reissue with unchanged bibliographic identity is a publication event; a distinct edition is a new Manifestation. |
| R1-02 | As recorded | Model anthologies as independent compilations where appropriate, with their own Work/Expression/Manifestation structure and links to component poems. |
| R1-03 | As recorded | Define Agent types and anonymous attribution. Anonymous attribution is a Contribution state, not a fabricated Agent. Unknown contributors remain unresolved. |
| R1-04 | As recorded | Separate taxonomy concepts from assignments through TaxonomyScheme, ClassificationConcept, and EntityClassification. |
| R1-05 | As recorded | Establish shared assertion conventions. DateAssertion and RightsAssertion hold claims; ProvenanceAssertion links evidence to claims and may reference another assertion. |
| R1-06 | As recorded | Define Asset versus Item. Item is a copy of a Manifestation; Asset is a digital resource that may represent or derive from an Item, Expression, or Manifestation. |
| R1-07 | As recorded | Separate current verification status from review history. Assertions hold current status; VerificationEvent records historical reviews. |

### 9.2 Review 2 — Relationships & Cardinality

**Status: Approved · 10/10 recommendations**

| ID | Priority | Approved recommendation |
|---|---|---|
| R2-01 | As recorded | Define Work–Expression minimum cardinality and draft-state exceptions. A draft/research Work may have zero known Expressions; a published text-bearing Work should have at least one. Every Expression has exactly one Work. |
| R2-02 | As recorded | Extend ExpressionManifestation with inclusion metadata, including inclusion role, page range, and notes. |
| R2-03 | As recorded | Introduce ExpressionComponent for anthology contents, with sequence, section, page reference, component role, and notes. |
| R2-04 | As recorded | Standardise Expression relationship direction: the newer/derived Expression is the subject; the source Expression is the object. |
| R2-05 | As recorded | Establish a controlled Work–Work relationship vocabulary, including adaptationOf, basedOn, inspiredBy, partOf, sequelTo, and prequelTo. |
| R2-06 | As recorded | Enforce Agent–Contribution role compatibility with target entity types. |
| R2-07 | As recorded | Separate taxonomy hierarchy from entity classification assignments. |
| R2-08 | As recorded | Define evidence, date, rights, and asset relationship constraints explicitly. |
| R2-09 | As recorded | Introduce relationship-specific cycle and duplicate checks. Do not ban all graph cycles. |
| R2-10 | As recorded | Preserve relationship correction and supersession history. |

### 9.3 Review 3 — Taxonomy Consistency

**Status: Approved · 13/13 recommendations**

| ID | Priority | Approved recommendation |
|---|---|---|
| R3-01 | As recorded | Retain seven formal taxonomy schemes with clearer definitions. |
| R3-02 | As recorded | Document genre/form boundaries and disputed concepts. |
| R3-03 | As recorded | Contextualise literary movements culturally and geographically. |
| R3-04 | As recorded | Keep historical periods separate from literary movements. |
| R3-05 | As recorded | Distinguish themes from motifs. |
| R3-06 | As recorded | Group literary techniques by function and record language applicability. |
| R3-07 | As recorded | Support multiple cultural and literary traditions. |
| R3-08 | As recorded | Support polyhierarchical concept relationships where justified. |
| R3-09 | As recorded | Distinguish preferred, alternative, and translated labels. |
| R3-10 | As recorded | Attach evidence and confidence to interpretive classification assignments. |
| R3-11 | As recorded | Keep editorial hashtags separate from controlled taxonomy. |
| R3-12 | As recorded | Separate literary tradition from geographical context within scheme 7. |
| R3-13 | As recorded | Give each concept one primary scheme and use explicit cross-scheme mappings. |

### 9.4 Review 4 — Dates & Chronology

**Status: Approved · 10/10 recommendations**

| ID | Priority | Approved recommendation |
|---|---|---|
| R4-01 | As recorded | Define a controlled date-event vocabulary. |
| R4-02 | As recorded | Separate date precision from evidence confidence. |
| R4-03 | As recorded | Publish an explicit Classic Byte custom EDTF subset profile; do not claim full Level 1 conformance. |
| R4-04 | As recorded | Implement BCE/CE and astronomical-year conversion rules. |
| R4-05 | As recorded | Preserve original dates and optional calendar normalisation with conversion information. |
| R4-06 | As recorded | Preserve competing date assertions and identify a preferred claim where justified. |
| R4-07 | As recorded | Distinguish historical period descriptions from exact date ranges. |
| R4-08 | As recorded | Define chronological display and sorting behaviour, including uncertainty. |
| R4-09 | As recorded | Support entity-specific historical events. |
| R4-10 | As recorded | Validate calendar conversion and chronology boundaries. |

### 9.5 Review 5 — Provenance, Sources & Evidence

**Status: Approved · 9/9 recommendations**

| ID | Priority | Approved recommendation |
|---|---|---|
| R5-01 | As recorded | Distinguish source types, editions, digital objects, repositories, and hosting platforms. |
| R5-02 | As recorded | Evaluate source suitability for specific claim categories, not through one universal reliability score. |
| R5-03 | As recorded | Maintain claim-level provenance and explicit evidence relationships. |
| R5-04 | As recorded | Preserve both supporting and contradictory evidence. |
| R5-05 | As recorded | Record meaningful transcription and transformation activities. |
| R5-06 | As recorded | Support precise structured source locators. |
| R5-07 | As recorded | Preserve source identity independently of access URLs. |
| R5-08 | As recorded | Separate verification status, evidence confidence, and source evaluation. |
| R5-09 | As recorded | Extend validation to provenance and evidence integrity. |

### 9.6 Review 6 — Copyright, Rights & Licensing

**Status: Approved · 11/11 recommendations**

| ID | Priority | Approved recommendation |
|---|---|---|
| R6-01 | Critical | Make rights determinations jurisdiction-specific. |
| R6-02 | Critical | Attach rights assertions to the precise literary entity or asset. |
| R6-03 | Critical | Record the legal basis for public-domain determinations. |
| R6-04 | High | Preserve facts and assumptions behind copyright-term calculations. |
| R6-05 | Critical | Assess original works, translations, revisions, and editions independently. |
| R6-06 | Critical | Give images, scans, and digital assets independent rights assessments. |
| R6-07 | High | Introduce structured licence and permission instruments. |
| R6-08 | High | Record moral rights and attribution obligations separately. |
| R6-09 | Critical | Introduce intended-use publication clearance. |
| R6-10 | High | Preserve rights-review history and reassessment. |
| R6-11 | Critical | Separate protection status, rights category, rights-holder status, authorisation, access restrictions, and publication clearance. |

### 9.7 Review 7 — Validation, Integrity & Migration Readiness

**Status: Approved · 14/14 recommendations**

| ID | Priority | Approved recommendation |
|---|---|---|
| R7-01 | Critical | Establish layered validation: schema, entity, reference, relationship, semantic, evidence, rights, chronology, and publication. |
| R7-02 | Critical | Standardise validation results with rule ID, severity, entity type/ID, field, message, related entities, and suggested action. |
| R7-03 | Critical | Introduce a central reference-integrity audit. |
| R7-04 | Critical | Validate graph consistency, including endpoint types, direction, cardinality, duplicates, cycles, and correction history. |
| R7-05 | Critical | Establish cross-entity semantic consistency rules. |
| R7-06 | Critical | Define publication gates separately from data validity and editorial readiness. |
| R7-07 | High | Introduce collection-wide data-quality checks, including duplicate detection and incomplete metadata reports. |
| R7-08 | High | Preserve evidence, contradiction, uncertainty, and disputed states during validation. |
| R7-09 | Critical | Establish an explicit legacy-to-new-schema mapping. |
| R7-10 | Critical | Use staged, repeatable, idempotent migration. |
| R7-11 | Critical | Preserve backward compatibility and existing public URLs. |
| R7-12 | Critical | Establish migration rollback and recovery safeguards. |
| R7-13 | Critical | Establish unit, integration, graph, migration, and regression tests. |
| R7-14 | High | Version validation rules, migration rules, schema, and publication profiles separately. |

### 9.8 Approval count

| Review | Approved actions |
|---|---:|
| Review 1 | 7 |
| Review 2 | 10 |
| Review 3 | 13 |
| Review 4 | 10 |
| Review 5 | 9 |
| Review 6 | 11 |
| Review 7 | 14 |
| **Total** | **74 / 74** |

The original recommendation IDs are the permanent traceability keys. Joe approved these 74 recommendations during the Phase 1.7 architecture-review conversations with an AI agent; Joe is the approval authority, and the agent assisted with review and drafting. The phrase “as recorded” in Reviews 1–5 indicates that the source conversation confirms approval and substance but does not preserve an independently restated priority for each individual action. Do not invent a priority during implementation.

---

## 10. Cross-cutting architectural invariants

These rules span multiple phases and should be treated as architecture-wide constraints.

### 10.1 Identity and attribution

- Entity identity must not depend on display title or slug.
- A pseudonym is a name associated with an Agent, not automatically a second Agent.
- Anonymous, traditional, disputed, and uncertain attribution must remain expressible.
- Unknown contributors must not be fabricated.

### 10.2 Textual identity

- Translation and meaningful revision create distinct Expressions.
- Unchanged reprints do not create new Expressions.
- Distinct bibliographic editions create Manifestations.
- A new scan of the same edition does not automatically create a new Expression.
- Anthologies may have independent Work identity and explicit component Expressions.

### 10.3 Claims and evidence

- DateAssertion and RightsAssertion hold claims.
- ProvenanceAssertion links evidence to claims.
- Verification status, confidence, and source suitability are distinct.
- Contradictory evidence must remain visible.
- A claim may be verified as disputed.
- Uncertainty must not be silently converted to certainty.

### 10.4 Classification

- Controlled taxonomy and editorial hashtags remain separate.
- Concepts and assignments remain separate.
- Each concept has one primary scheme.
- Cross-scheme relationships are explicit.
- Interpretive classifications may have evidence and confidence.
- Literary movements and historical periods remain distinct.

### 10.5 Rights and publication

- Rights are jurisdiction-specific and scope-specific.
- A Work's rights status does not automatically determine the rights status of every Expression, Manifestation, Item, or Asset.
- Orphan work does not mean public domain.
- Unknown rights status does not mean cleared.
- Publication clearance depends on intended use and relevant material, not merely on whether a Work is old.
- Moral rights and attribution obligations are not collapsed into economic copyright.
- Third-party excerpts and other separately sourced components receive their own publication-use assessment; clearance of a containing Work or page does not imply clearance of those components.

### 10.6 Validation and release

- Structural validity is not factual verification.
- Factual verification is not editorial readiness.
- Editorial readiness is not legal clearance.
- Legal clearance is not automatically publication eligibility in every territory or use.
- Validation identifies problems; it does not silently repair records.
- Publication rules may vary by content type and intended use.

### 10.7 Compatibility and migration

- Preserve current slugs and public URLs wherever possible.
- Preserve existing text and content provenance.
- Do not require the frontend to consume the full internal research model.
- Migrations must be staged, repeatable, testable, and recoverable.
- Never destructively overwrite the only legacy copy.

---

## 11. Legacy data mapping and migration requirements

### 11.1 Existing data context

The current Classic Byte repository contains 11 extracted literary pieces. Existing data is stored in per-piece JSON files and a catalog manifest. The current project uses Vanilla JavaScript ES modules, CSS custom properties, SVG, a Python standard-library extraction pipeline, Cloudflare Workers with Static Assets, and optional Cloudflare D1 for reader-state functionality.

The current site and data pipeline are working. The architecture programme must not be treated as a reason to rewrite them wholesale.

### 11.2 Legacy field mapping

| Legacy field | Proposed destination | Migration caution |
|---|---|---|
| slug | Stable public route/slug mapping | Preserve existing URLs; do not use slug as immutable entity ID. |
| title | Work title and, where needed, Expression-specific title | Do not assume all titles belong at only one entity level. |
| author | Agent + Contribution | Preserve attribution uncertainty; do not fabricate Agent identities. |
| year | DateAssertion(s) | Determine what the year means before mapping; do not assume exact composition date. |
| type | Editorial content type or taxonomy assignment | Review semantics before assigning a controlled concept. |
| tags | Editorial hashtags and, where justified, taxonomy assignments | Do not automatically promote every tag to a controlled concept. |
| form | Literary Forms classification | Map only after confirming concept equivalence. |
| meter | Prosodic/form metadata or an appropriate technique/form classification | Preserve existing value and meaning; do not force a false taxonomy mapping. |
| era | Historical Period classification | Contextualise by culture and region; avoid false universal periodisation. |
| themes | Themes classification | Preserve distinction between themes and motifs. |
| first_line | Expression-level text metadata | Preserve exact text and punctuation. |
| remark | Editorial commentary | Preserve editorial voice and distinguish it from sourced factual claims. |
| remark_source | Source + ProvenanceAssertion | Recover source identity and locator where available. |
| text | Expression text or linked content asset | Preserve exact source text and transformation history. |
| quotes | Structured quotations/extracted text references | Preserve exact line matching and line-number integrity. |
| pd | Rights evidence requiring reassessment | Never convert a legacy boolean directly into universal clearance. |
| ogImage | Asset record/reference | Assess image rights independently. |

### 11.3 Migration stages

1. **Legacy snapshot:** Preserve an immutable snapshot of all existing records and their original values.
2. **Mapping:** Transform legacy fields into the new conceptual structure.
3. **Enrichment:** Add entity records, relationships, source/provenance, dates, and rights assertions where supported by evidence.
4. **Validation:** Run schema, reference, relationship, semantic, evidence, rights, and chronology checks.
5. **Editorial review:** Resolve ambiguities or preserve them explicitly.
6. **Staging:** Test migrated records without replacing the live collection.
7. **Release:** Publish only after integrity, compatibility, and publication checks pass.

### 11.4 Idempotence

A migration must be repeatable. Running the same migration again must not create duplicate entities, duplicate relationships, or repeated transformation records.

### 11.5 Rollback and recovery

- Keep immutable legacy snapshots.
- Version migration scripts.
- Assign migration run identifiers.
- Record before/after counts.
- Compare entity and relationship counts.
- Preserve validation reports.
- Record migrated, skipped, failed, and manually reviewed records.
- Maintain an explicit backup and rollback procedure.
- Stop when critical integrity checks fail.
- Never silently leave a partially corrupted collection as the new source of truth.

### 11.6 Backward compatibility

- Preserve existing slugs and public URLs wherever possible.
- Maintain the frontend's ability to retrieve published poem content.
- Use a stable published-data representation or compatibility layer.
- Do not force a frontend rewrite solely because the internal data model becomes richer.
- Keep legacy fields available through a compatibility layer where required during transition.

---
## 12. Validation, quality, and publication framework

### 12.1 Validation layers

The approved validation architecture has nine layers:
1. Schema.
2. Entity-specific rules.
3. Referential integrity.
4. Relationship integrity.
5. Semantic consistency.
6. Evidence/provenance integrity.
7. Rights integrity.
8. Chronology integrity.
9. Publication eligibility.

Validation modules should be separable and share a standard reporting format.

### 12.2 Validation result format

A standard result should include:

- ruleId
- severity
- entityType
- entityId
- field, when applicable
- human-readable message
- relatedEntities
- suggestedAction

Illustrative example (not a mandated code implementation):

    ruleId: REL-EXPR-001
    severity: error
    entityType: Expression
    entityId: expr-example-01
    field: workId
    message: Referenced Work does not exist.
    suggestedAction: Verify the workId reference.

### 12.3 No silent repair

The validator identifies issues. It must not silently invent missing values, rewrite claims, merge records, or change rights status. Any automated repair must be a separate explicit operation with a recorded result.

### 12.4 Data-quality reporting

Collection-wide checks should detect:

- Duplicate or near-duplicate Works.
- Duplicate Agent records.
- Conflicting titles without explanation.
- Missing preferred taxonomy labels.
- Expressions without known source/edition information where that is expected.
- Incomplete bibliographic records.
- Conflicting dates without review.
- Rights assertions due for reassessment.

Duplicate-looking records must not be automatically merged. Similar titles may refer to distinct works.

### 12.5 Publication states

Keep separate:

- **Valid:** Conforms to schema and structural rules.
- **Editorially ready:** Required research, attribution, metadata, and content checks have been addressed.
- **Publishable:** Permitted to appear in the public-facing library for the intended use and territory.

A record can be structurally valid but not publishable because rights clearance is pending or blocked.

### 12.6 Publication gate examples

| Condition | Default treatment |
|---|---|
| Schema errors | Block relevant publication |
| Broken required references | Block |
| Required text missing | Block |
| Rights clearance blocked | Block affected material |
| Rights clearance pending | Do not publish affected material until resolved |
| Disputed authorship | May publish with appropriate disclosure if other gates pass |
| Approximate composition date | May publish with uncertainty shown |
| Missing optional metadata | Usually warning |
| Unverified non-essential historical claim | Editorial review or disclosure, according to content policy |
| Third-party excerpt or separately protected component | Assess the specific use, territory, and applicable authorization or exception before publication |

Publication rules should be configurable by content type and intended use. They should not be indiscriminately embedded in every core entity schema.

### 12.7 Test strategy

Required test categories:

- Unit tests for individual validation rules.
- Integration tests for registries and relationships.
- Graph tests for cardinality, direction, and cycle rules.
- Migration tests for legacy mapping.
- Regression tests for existing website functionality.

Test edge cases should include anonymous medieval poetry, traditional attribution, multiple translations, revised Expressions, anthologies, disputed dates, co-authorship, jurisdictionally divergent copyright terms, separately protected translations, uncertain scan rights, third-party excerpts and quotations, text-version changes that affect quote locators, and works without known publication dates.

### 12.8 Versioned validation

Version separately:

- Schema version.
- Validator version.
- Migration version.
- Publication profile.

Historical validation results must not be silently rewritten when rules change.

---

## 13. Implementation implications and dependency map

This section translates approved architecture into implementation areas. It does not choose a particular library, database schema, or code structure.

### 13.1 Implementation work areas

1. **Core entity representation:** Work, Expression, Manifestation, Item, Agent, Contribution, Asset.
2. **Relationship layer:** EntityRelation, ExpressionManifestation, ExpressionComponent, direction and cardinality rules.
3. **Taxonomy:** schemes, concepts, hierarchy, labels, mappings, assignments, editorial tags.
4. **Chronology:** date assertions, custom EDTF profile, calendar handling, sorting and display.
5. **Evidence:** Source registry, provenance assertions, locators, evidence relationships, transformation history, verification events.
6. **Rights:** rights assertions, instruments, clearance, territory and intended-use logic, review history.
7. **Validation:** layered modules, reference resolver, graph checks, semantic rules, quality reporting.
8. **Migration:** legacy mapping, snapshot, idempotent transformation, staging, rollback.
9. **Publication interface:** stable published-data representation, gates, compatibility with the existing frontend.
10. **Testing and operations:** unit/integration/graph/migration/regression tests, versioning, audit reports.

### 13.2 Dependency overview

This is an architectural dependency map, not a mandatory serial delivery plan:

- Core entity and relationship contracts anchor the other work areas.
- Taxonomy, chronology, sources/provenance, and rights can be designed in parallel once shared identity and reference conventions are agreed.
- Layered validation depends on those conceptual contracts.
- Migration depends on an agreed legacy mapping and validation rules.
- The published-data representation and frontend integration depend on the publication gates and compatibility contract.

Implementation work may overlap where these prerequisites are satisfied; migration and release must still pass the stated integrity, recovery, and publication checks.

### 13.3 Architectural constraints for the current stack

The current repository documents a Vanilla JavaScript ES-module frontend, CSS custom properties, SVG visualisations, a Python 3 standard-library extraction pipeline, Cloudflare Workers with Static Assets, and optional Cloudflare D1 for reader-state functionality.

The approved literary architecture does not require:

- A frontend framework rewrite.
- A mandatory build system.
- A mandatory relational database for every literary entity.
- Moving all existing JSON content into D1.
- Replacing the current extraction pipeline before the migration design is approved.

The implementation specification must decide how the richer model maps to the current static-first application without assuming that the conceptual model dictates one physical storage technology.

---

## 14. Deferred decisions and open questions

The following matters are not fully settled by the approved architecture and must remain open until a later design decision is explicitly approved.

### 14.1 Physical schema and storage

- Exact JSON schema documents and physical field names for every entity.
- Which concepts become separate JSON files, embedded objects, registries, or database records.
- Whether and how D1 participates in the literary catalogue model; current D1 use for reader-state functionality does not decide this.
- Exact registry layout and lookup/index strategy.
- Whether some assertion types share a physical representation while retaining distinct conceptual types.
- Identifier format, allocation/generation, collision handling, and the mechanism for keeping stable IDs unique across registries.

### 14.2 Language and multilingual support

- Final language metadata fields and language-code policy.
- Work-level original-language versus Expression-level language representation.
- Multilingual title and label storage.
- Transliteration conventions.
- Language-aware tokenisation and word-cloud behaviour.
- Search and display behaviour for scripts and languages beyond the current English catalogue.

These are identified global-literature requirements, but the exact physical design is not fixed by this register.

### 14.3 Taxonomy governance

- Initial concept inventory and editorial governance workflow.
- External authority identifiers and reconciliation policy.
- Exact mapping vocabulary and user interface for polyhierarchical concepts.
- When a recurring hashtag is promoted to a controlled concept.

### 14.4 Chronology implementation

- Exact parser/library or custom parser for the approved EDTF subset.
- Calendar conversion coverage and supported calendars in the first implementation.
- Exact visual design for uncertain and interval timeline markers.

### 14.5 Rights operations

- Exact rights-review workflow and who may approve a clearance.
- Whether external legal review is needed for specific territories or edge cases.
- Exact supported licence/permission document formats.
- Whether automated term calculations are introduced later; no global calculator is approved initially.
- Intended-use profiles and territory policy for public release.
- The policy and approval workflow for quotations/excerpts, including how applicable permissions or statutory exceptions are assessed by territory and use.

### 14.6 Evidence and citations

- Exact physical representation of source locators.
- Citation-style generation details and formatting rules.
- Source identifier authority policy.
- Archive snapshot and URL availability checking workflow.
- Exact editorial confidence vocabulary and thresholds, if any.
- Physical representation of text versions and fragments, including stable quote/line anchors across transformations.

### 14.7 Migration and release

- Exact migration script structure and execution environment.
- Exact staging environment and deployment procedure.
- Exact rollback mechanics for each physical storage target.
- Final published-data contract and compatibility-layer implementation, including how per-component publication eligibility is represented or enforced.
- Detailed test framework and CI integration.

### 14.8 Content and product scope

- How the model expands from the current English-language poetry collection to multilingual poetry, short fiction, anthologies, manuscripts, and other literary material.
- Which conceptual entities are required for the first migrated release versus later enrichment.
- Whether Item-level cataloguing is needed for the initial collection.

No deferred item should be treated as approved merely because it appears in this list.

---

## 15. Current repository context and compatibility baseline

This section records the repository state observed during register preparation. It is contextual baseline information, not a new architecture approval.

### 15.1 Repository

- Repository: night-joe/classic-byte
- Default branch at review: main
- Current application is already live at the project's Cloudflare Workers URL.
- Existing site and content pipeline should be preserved during architecture implementation.

### 15.2 Existing documented stack

- Vanilla JavaScript ES modules.
- CSS custom properties.
- SVG word cloud visualisation.
- Fuse.js lazy-loaded search.
- Python 3 standard-library extraction pipeline.
- Cloudflare Workers with Static Assets.
- Optional Cloudflare D1 for reader-state and readership functionality.
### 15.3 Existing content and provenance

The repository documents 11 extracted pieces, per-piece sources and editions, quote selection and line matching, and jurisdiction-specific public-domain notes. Existing source and public-domain records are documented in docs/sources.md and in per-piece JSON data.

The current records include legacy fields such as slug, title, author, year, type, tags, form, meter, era, themes, first_line, remark, remark_source, text, quotes, pd, and ogImage.

### 15.4 Compatibility rule

The architecture migration must preserve existing poem slugs, text, sources, and working public URLs wherever possible. The current frontend must continue to display published literary content through a stable representation while the richer internal model is introduced incrementally.

---

## 16. Reference material and standards

The following references informed or are relevant to the approved architecture. They are references, not a substitute for jurisdiction-specific legal advice or claim-level verification.

### 16.1 Rights and copyright references

- WIPO, Berne Convention summary: https://www.wipo.int/en/web/treaties/ip/berne/summary_berne
- WIPO, Copyright FAQ: https://www.wipo.int/en/web/copyright/faq-copyright
- US Copyright Office, Circular 15A: https://www.copyright.gov/circs/circ15a.pdf
- EU Copyright Term Directive: https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32006L0116
- India Copyright Act, Section 22: https://ipindia.gov.in/acts/copyright-act-1957/section-22
- Creative Commons licences: https://creativecommons.org/cc-licenses/

### 16.2 Standards and conceptual references

- IFLA Library Reference Model / WEMI-like Work–Expression–Manifestation–Item distinction: conceptual inspiration for literary entity separation.
- EDTF: date-expression reference; Classic Byte adopts only its explicitly documented custom subset.
- SKOS: conceptual reference for taxonomy schemes, concept labels, hierarchy, and mappings; no RDF implementation commitment is made.

---

## 17. Final architecture assessment

The approved architecture is conceptually mature enough to move into a separately controlled implementation-specification phase.

The seven reviews did not require a fundamental redesign. They added precision around entity identity, relationship integrity, taxonomy semantics, chronology, evidence, rights, validation, and migration.

The central implementation challenge is to preserve those distinctions without overengineering the current application.

The recommended direction is:

1. Retain the approved conceptual model.
2. Keep the internal model richer than the frontend representation.
3. Implement validation and reference integrity before migrating the full collection.
4. Treat rights clearance and evidence as first-class publication concerns.
5. Migrate the existing 11 records incrementally and reversibly.
6. Preserve the current static-first architecture unless a separately approved technical decision demonstrates a need to change it.
7. Do not begin broad implementation until the implementation specification is reviewed and approved.

**Assessment:** Phase 1 architecture reviews complete; Joe approved this register as authoritative on 28 November 2026. The implementation specification remains a separate approval gate.

---

## 18. Approval record and revision history

### 18.1 Architecture approval record

| Scope | Approval record |
|---|---|
| Phase 1.1–1.6 | Approved in prior project discussions |
| Review 1 | 7 recommendations approved |
| Review 2 | 10 recommendations approved |
| Review 3 | 13 recommendations approved |
| Review 4 | 10 recommendations approved |
| Review 5 | 9 recommendations approved |
| Review 6 | 11 recommendations approved |
| Review 7 | 14 recommendations approved |
| Total review recommendations | 74 / 74 approved by Joe in the Phase 1.7 review conversations |
| Consolidated register | Approved by Joe on 28 November 2026; authoritative architecture register |

### 18.2 Revision history

| Version | Date | Change | Status |
|---|---|---|---|
| 1.0.0-draft | 28 Nov 2026 | Initial consolidation of Phase 1.1–1.7 decisions and review actions | Awaiting review |
| 1.0.1 | 28 Nov 2026 | Clarified approval provenance, conceptual boundaries, publication-use checks, and implementation dependencies; approved by Joe as authoritative | Approved |

### 18.3 Owner approval

Joe approved this document as the authoritative Architecture Decision Register on 28 November 2026.

Approval of this register does not automatically approve the later implementation specification, a database migration, application-code changes, deployment, or any additional scope.

---

**End of draft.**