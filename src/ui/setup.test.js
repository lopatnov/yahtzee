import { afterEach, describe, expect, it, vi } from "vitest";
import { renderSetup } from "./setup.js";

function createRoot() {
	const listeners = new Map();
	const button = {
		disabled: false,
		classList: { add: vi.fn(), remove: vi.fn() },
		setAttribute: vi.fn(),
		removeAttribute: vi.fn(),
	};
	return {
		button,
		classList: { add: vi.fn() },
		addEventListener: (type, listener) => listeners.set(type, listener),
		querySelector: (selector) => (selector === "#start-btn" ? button : null),
		dispatch: (type, event) => listeners.get(type)?.(event),
	};
}

function clickTarget(selector, button = {}) {
	return { closest: (candidate) => (candidate === selector ? button : null) };
}

describe("setup startup state", () => {
	afterEach(() => vi.restoreAllMocks());

	it("blocks setup edits and repeated starts while startup is pending", async () => {
		const root = createRoot();
		let finishStartup;
		const onStart = vi.fn(
			() =>
				new Promise((resolve) => {
					finishStartup = resolve;
				}),
		);
		const { state, slots } = renderSetup(root, { onStart });
		const originalName = slots[0].name;

		root.dispatch("click", { target: clickTarget("#start-btn") });
		expect(state.startupPending).toBe(true);

		root.dispatch("click", {
			target: clickTarget(".count-btn", { dataset: { count: "2" } }),
		});
		root.dispatch("click", { target: clickTarget("#start-btn") });
		root.dispatch("input", {
			target: {
				classList: { contains: (name) => name === "slot-name" },
				dataset: { slot: "0" },
				value: "Changed",
			},
		});

		expect(state.count).toBe(1);
		expect(slots[0].name).toBe(originalName);
		expect(onStart).toHaveBeenCalledTimes(1);

		finishStartup();
		await vi.waitFor(() =>
			expect(root.classList.add).toHaveBeenCalledWith("leaving"),
		);
	});

	it("clears pending state after startup failure so the user can retry", async () => {
		const root = createRoot();
		const onStart = vi
			.fn()
			.mockRejectedValueOnce(new Error("startup failed"))
			.mockResolvedValueOnce();
		vi.spyOn(console, "error").mockImplementation(() => {});
		const { state } = renderSetup(root, { onStart });

		root.dispatch("click", { target: clickTarget("#start-btn") });
		await vi.waitFor(() => expect(state.startupPending).toBe(false));
		expect(root.button.disabled).toBe(false);

		root.dispatch("click", { target: clickTarget("#start-btn") });
		expect(state.startupPending).toBe(true);
		expect(onStart).toHaveBeenCalledTimes(2);
		await vi.waitFor(() =>
			expect(root.classList.add).toHaveBeenCalledWith("leaving"),
		);
	});
});
