"use strict";

const sm = require("../srv/lib/status-machine");
const { StepError } = require("../srv/lib/errors");

const processSteps = [
	["CR_DEB", "000", ["CREATE", "CHNG_OLD", "MANUAL_OK", "REJECT"]],
	["CR_DEB", "150", ["CREATE", "MANUAL_OK", "REJECT"]],
	["CH_DEB", "000", ["AP_MODIFY", "CNG_DEBI", "CNG_NEW", "MANUAL_OK", "REJECT"]],
	["CR_WE", "010", ["CREATE_WE", "MANUAL_OK"]]
].flatMap(([processType, status, steps]) => steps.map((step) => ({ source: "SHOP", processType, status, step })));

const steps = [
	{ code: "CREATE", successStatus: "999", errorStatus: "150", input: "CONFIRM", text: "Create" },
	{ code: "REJECT", successStatus: "899", input: "TEXT", text: "Reject" },
	{ code: "RESET", input: "CONFIRM", text: "Reset" },
	{ code: "CLARIFY", input: "TEXT", text: "Clarify" },
	{ code: "CNG_NEW", successStatus: "120", input: "CONFIRM", text: "New" },
	{ code: "CNG_DEBI", successStatus: "110", input: "BUSINESS_PARTNER", text: "Change" },
	{ code: "CHNG_OLD", successStatus: "130", input: "BUSINESS_PARTNER", text: "Duplicate" }
];

const approvalRules = [
	{ processType: "CR_DEB", source: "SHOP", salesOrganization: "0001", limit: 5000, creditCard: true, notRequired: false },
	{ processType: "CR_DEB", source: "SHOP", salesOrganization: "2000", notRequired: true },
	{ processType: "CR_DEB", source: "SHOP", salesOrganization: "7050", limit: 0, creditCard: false, notRequired: false }
];

const editor = { isEditor: true, isReleaser: true };
const ctx = (overrides = {}) => ({
	processSteps,
	steps,
	approvalRules,
	findBusinessPartner: () => undefined,
	findBusinessPartnerByCustomer: () => undefined,
	newNumber: (kind) => ({ customer: "41000001", businessPartner: "11000001", contactPerson: "0100000001", shipTo: "42000001" })[kind],
	roles: editor,
	user: "alice",
	now: "2026-10-19T10:00:00.000Z",
	...overrides
});
const request = (o = {}) => ({ source: "SHOP", processType: "CR_DEB", status_code: "000", released: true, inClarification: false, name: "ACME", ...o });

describe("availableStepCodes", () => {
	test("closed status offers only RESET", () => {
		expect(sm.availableStepCodes(request({ status_code: "999" }), processSteps, editor)).toEqual(["RESET"]);
		expect(sm.availableStepCodes(request({ status_code: "899" }), processSteps, editor)).toEqual(["RESET"]);
	});

	test("not released offers RELEASE + REJECT, RELEASE only for releaser", () => {
		expect(sm.availableStepCodes(request({ released: false }), processSteps, editor)).toEqual(["RELEASE", "REJECT"]);
		expect(sm.availableStepCodes(request({ released: false }), processSteps, { isEditor: true, isReleaser: false })).toEqual(["REJECT"]);
	});

	test("status 000 adds CLARIFY unless already in clarification", () => {
		expect(sm.availableStepCodes(request(), processSteps, editor)).toEqual(["CLARIFY", "CREATE", "CHNG_OLD", "MANUAL_OK", "REJECT"]);
		expect(sm.availableStepCodes(request({ inClarification: true }), processSteps, editor)).not.toContain("CLARIFY");
	});

	test("CLARIFY in all open statuses without error (000, 110, 120, 130), not in 010/140/150/160 (F-27)", () => {
		for (const status_code of ["110", "120", "130"]) {
			expect(sm.availableStepCodes(request({ status_code }), processSteps, editor)).toContain("CLARIFY");
			expect(sm.availableStepCodes(request({ status_code, inClarification: true }), processSteps, editor)).not.toContain("CLARIFY");
		}
		for (const status_code of ["010", "140", "150", "160"]) {
			expect(sm.availableStepCodes(request({ status_code }), processSteps, editor)).not.toContain("CLARIFY");
		}
	});

	test("viewer gets no steps", () => {
		expect(sm.availableStepCodes(request(), processSteps, { isEditor: false, isReleaser: false })).toEqual([]);
	});
});

describe("toStepOptions", () => {
	test("destructive steps last, TEXT has max length", () => {
		const options = sm.toStepOptions(["REJECT", "CREATE", "CLARIFY"], steps);
		expect(options.map((o) => o.step)).toEqual(["CREATE", "CLARIFY", "REJECT"]);
		expect(options[2]).toMatchObject({ destructive: true, input: "TEXT", textMaxLength: 100 });
		expect(options[0]).toMatchObject({ destructive: false, input: "CONFIRM", textMaxLength: null });
	});
});

describe("checkRelease reasons (01 §4)", () => {
	const base = { processType: "CR_DEB", source: "SHOP", salesOrganization: "0001" };
	test.each([
		["ALWAYS", { processType: "CH_AP" }, { released: true, releaseProcedure: "NOT_REL", releaseLimit: null }],
		["NO_RULE", { ...base, salesOrganization: "7020" }, { released: false, releaseProcedure: null, releaseLimit: null }],
		["NOT_REQUIRED", { ...base, salesOrganization: "2000" }, { released: true, releaseProcedure: "NOT_REL", releaseLimit: null }],
		["CREDIT_CARD", { ...base, creditCardPayment: true, orderVolume: 9000 }, { released: true, releaseProcedure: "AUTOMATIC", releaseLimit: 5000 }],
		["UNDER_LIMIT", { ...base, orderVolume: 5000 }, { released: true, releaseProcedure: "AUTOMATIC", releaseLimit: 5000 }],
		["OVER_LIMIT", { ...base, orderVolume: 5000.01 }, { released: false, releaseProcedure: null, releaseLimit: 5000 }],
		["NO_VOLUME", { ...base, orderVolume: 0 }, { released: false, releaseProcedure: null, releaseLimit: 5000 }],
		["MANUAL_REQUIRED", { ...base, salesOrganization: "7050", orderVolume: 8200 }, { released: false, releaseProcedure: null, releaseLimit: null }]
	])("%s", (releaseReason, req, expected) => expect(sm.checkRelease(req, approvalRules)).toEqual({ ...expected, releaseReason }));
	test("RELEASE sets MANUAL and leaves the limit alone; CNG_NEW overwrites reason and limit", () => {
		const released = sm.executeStep("RELEASE", request({ released: false }), {}, ctx()).requestChanges;
		expect(released).toMatchObject({ released: true, releaseProcedure: "MANUAL", releaseReason: "MANUAL" });
		expect(released).not.toHaveProperty("releaseLimit");
		const converted = sm.executeStep("CNG_NEW", request({ processType: "CH_DEB", salesOrganization: "0001", orderVolume: 9000 }), {}, ctx()).requestChanges;
		expect(converted).toMatchObject({ released: false, releaseReason: "OVER_LIMIT", releaseLimit: 5000 });
	});
});

describe("executeStep", () => {
	test("step not allowed → 400 STEP_NOT_ALLOWED", () => {
		expect(() => sm.executeStep("CREATE_WE", request(), {}, ctx())).toThrow(expect.objectContaining({ status: 400, code: "STEP_NOT_ALLOWED" }));
	});

	test("TEXT input required and limited", () => {
		expect(() => sm.executeStep("REJECT", request(), { text: "  " }, ctx())).toThrow(expect.objectContaining({ code: "INPUT_REQUIRED" }));
		expect(() => sm.executeStep("REJECT", request(), { text: "x".repeat(101) }, ctx())).toThrow(expect.objectContaining({ code: "INPUT_TOO_LONG" }));
	});

	test("CREATE with FEHLER sets error status and flags failure", () => {
		const result = sm.executeStep("CREATE", request({ name: "FEHLER GmbH" }), {}, ctx());
		expect(result.failed).toBe(true);
		expect(result.requestChanges.status_code).toBe("150");
	});

	test("CREATE assigns new numbers and completes", () => {
		const result = sm.executeStep("CREATE", request(), {}, ctx());
		expect(result.requestChanges).toMatchObject({ customer: "41000001", businessPartner: "11000001", status_code: "999" });
	});

	const unclarified = { inClarification: false, clarificationComment: null };

	test("RESET clears the clarification; CLARIFY is offered again (F-27)", () => {
		const closed = request({ processType: "CH_DEB", status_code: "899", customer: "4711", inClarification: true, clarificationComment: "x" });
		const rc = sm.executeStep("RESET", closed, {}, ctx()).requestChanges;
		expect(rc).toMatchObject({ status_code: "000", ...unclarified });
		expect(sm.availableStepCodes({ ...closed, ...rc }, processSteps, editor)).toContain("CLARIFY");
	});

	test("RESET of rejected CR_DEB without customer → CR_DEB/120", () => {
		const result = sm.executeStep("RESET", request({ status_code: "899", customer: null }), {}, ctx());
		expect(result.requestChanges).toEqual({ processType: "CR_DEB", status_code: "120", ...unclarified, waitingSince: "2026-10-19T10:00:00.000Z" });
	});

	test("RESET of completed CR_DEB → CH_DEB/000, CR_WE → 010", () => {
		expect(sm.executeStep("RESET", request({ status_code: "999", customer: "4711" }), {}, ctx()).requestChanges)
			.toEqual({ processType: "CH_DEB", status_code: "000", ...unclarified, waitingSince: "2026-10-19T10:00:00.000Z" });
		expect(sm.executeStep("RESET", request({ processType: "CR_WE", status_code: "999" }), {}, ctx()).requestChanges)
			.toEqual({ status_code: "010", ...unclarified, waitingSince: "2026-10-19T10:00:00.000Z" });
	});

	test("RESET of a CR_DEB without Debitor → CR_DEB/120, whether rejected or manually completed (R-17)", () => {
		for (const status_code of ["899", "998"]) {
			expect(sm.executeStep("RESET", request({ status_code, customer: null }), {}, ctx()).requestChanges)
				.toEqual({ processType: "CR_DEB", status_code: "120", ...unclarified, waitingSince: "2026-10-19T10:00:00.000Z" });
		}
	});

	test("CNG_NEW re-checks release (R-02)", () => {
		const result = sm.executeStep("CNG_NEW", request({ processType: "CH_DEB", salesOrganization: "0001", orderVolume: 9000 }), {}, ctx());
		expect(result.requestChanges).toMatchObject({ processType: "CR_DEB", status_code: "120", released: false, releasedBy: null, releasedAt: null });
	});

	test("CNG_NEW with automatic release stamps SYSTEM/now, not the earlier decision", () => {
		const earlier = request({ processType: "CH_DEB", salesOrganization: "0001", orderVolume: 100, released: true, releaseProcedure: "NOT_REL",
			releasedBy: "SYSTEM", releasedAt: "2026-10-15T08:00:00.000Z" });
		const result = sm.executeStep("CNG_NEW", earlier, {}, ctx());
		expect(result.requestChanges).toMatchObject({ released: true, releaseProcedure: "AUTOMATIC", releasedBy: "SYSTEM", releasedAt: "2026-10-19T10:00:00.000Z" });
	});

	test("CNG_DEBI: BP checks and CONFIRM_REQUIRED (R-06)", () => {
		const partners = {
			"1": { businessPartner: "1", customer: "4001", hasCustomerRole: true, magentoCompany: "999" },
			"2": { businessPartner: "2", customer: "", hasCustomerRole: false }
		};
		const c = ctx({ findBusinessPartner: (bp) => partners[bp] });
		const ch = request({ processType: "CH_DEB", magentoCompany: "MC1" });
		expect(() => sm.executeStep("CNG_DEBI", ch, { businessPartner: "77" }, c)).toThrow(expect.objectContaining({ code: "BP_NOT_FOUND" }));
		expect(() => sm.executeStep("CNG_DEBI", ch, { businessPartner: "0000000002" }, c)).toThrow(expect.objectContaining({ code: "BP_NOT_CUSTOMER" }));
		expect(() => sm.executeStep("CNG_DEBI", ch, { businessPartner: "1" }, c)).toThrow(expect.objectContaining({ status: 409, code: "CONFIRM_REQUIRED" }));
		expect(() => sm.executeStep("CHNG_OLD", request({ magentoCompany: "MC1" }), { businessPartner: "1" }, c)).toThrow(expect.objectContaining({ code: "CONFIRM_REQUIRED" }));
		const forced = sm.executeStep("CNG_DEBI", ch, { businessPartner: "1", force: true }, c);
		expect(forced.requestChanges).toMatchObject({ customer: "4001", processType: "CH_DEB", status_code: "110", contactPersonNumber: null });
	});

	test("AP_MODIFY in VKORG 2000 without CRM number → 422 STEP_ABORTED with log flag", () => {
		const c = ctx({ findBusinessPartnerByCustomer: () => ({ crmNumber: "" }) });
		let error;
		try {
			sm.executeStep("AP_MODIFY", request({ processType: "CH_DEB", salesOrganization: "2000", customer: "4000004" }), {}, c);
		} catch (e) {
			error = e;
		}
		expect(error).toBeInstanceOf(StepError);
		expect(error).toMatchObject({ status: 422, code: "STEP_ABORTED", logEntry: true });
	});
});

describe("waitingSince", () => {
	test("RELEASE and CLARIFY set waitingSince to now", () => {
		expect(sm.executeStep("RELEASE", request({ released: false }), {}, ctx()).requestChanges.waitingSince).toBe("2026-10-19T10:00:00.000Z");
		expect(sm.executeStep("CLARIFY", request(), { text: "x" }, ctx()).requestChanges.waitingSince).toBe("2026-10-19T10:00:00.000Z");
	});
	test("a failing CREATE on status 150 keeps waitingSince (no state change)", () => {
		const result = sm.executeStep("CREATE", request({ status_code: "150", name: "FEHLER AG" }), {}, ctx());
		expect(result.failed).toBe(true);
		expect(result.requestChanges.waitingSince).toBeUndefined();
	});
	test("stateChanged compares only status, clarification and release", () => {
		expect(sm.stateChanged(request(), { customer: "1" })).toBe(false);
		expect(sm.stateChanged(request(), { status_code: "000" })).toBe(false);
		expect(sm.stateChanged(request(), { status_code: "999" })).toBe(true);
	});
});

describe("recommendedStep", () => {
	test("happy path first: CREATE for CR_DEB 000, AP_MODIFY for CH_DEB 000, CREATE_WE for CR_WE 010, CREATE again on 150", () => {
		expect(sm.recommendedStep(request(), processSteps, editor)).toBe("CREATE");
		expect(sm.recommendedStep(request({ processType: "CH_DEB" }), processSteps, editor)).toBe("AP_MODIFY");
		expect(sm.recommendedStep(request({ processType: "CR_WE", status_code: "010" }), processSteps, editor)).toBe("CREATE_WE");
		expect(sm.recommendedStep(request({ status_code: "150" }), processSteps, editor)).toBe("CREATE");
	});
	test("release first; nothing for non-releasers, viewers, closed requests or correction-only customizing", () => {
		expect(sm.recommendedStep(request({ released: false }), processSteps, editor)).toBe("RELEASE");
		expect(sm.recommendedStep(request({ released: false }), processSteps, { isEditor: true, isReleaser: false })).toBeNull();
		expect(sm.recommendedStep(request(), processSteps, { isEditor: false, isReleaser: false })).toBeNull();
		expect(sm.recommendedStep(request({ status_code: "999" }), processSteps, editor)).toBeNull();
		const onlyCorrections = [{ source: "SHOP", processType: "CR_DEB", status: "000", step: "MANUAL_OK" }, { source: "SHOP", processType: "CR_DEB", status: "000", step: "REJECT" }];
		expect(sm.recommendedStep(request({ inClarification: true }), onlyCorrections, editor)).toBeNull();
		expect(sm.availableStepCodes(request(), onlyCorrections, editor)).toContain("CLARIFY");
		expect(sm.recommendedStep(request(), onlyCorrections, editor)).toBeNull(); // CLARIFY erlaubt, aber nie empfohlen
		const duplicateOnly = [{ source: "SHOP", processType: "CR_DEB", status: "000", step: "CHNG_OLD" }, ...onlyCorrections];
		expect(sm.recommendedStep(request(), duplicateOnly, editor)).toBe("CHNG_OLD");
	});
});
